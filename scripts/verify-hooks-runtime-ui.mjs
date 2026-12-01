import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function loadTsModule(filePath, requireMap) {
  const source = fs.readFileSync(filePath, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
  }).outputText;
  const module = { exports: {} };
  const listeners = new Map();
  const dispatched = [];
  const win = requireMap.__window ?? {
    addEventListener(name, fn) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(fn);
    },
    removeEventListener(name, fn) {
      listeners.get(name)?.delete(fn);
    },
    dispatchEvent(event) {
      dispatched.push(event);
      for (const fn of listeners.get(event.type) ?? []) fn(event);
      return true;
    },
  };
  vm.runInNewContext(compiled, {
    exports: module.exports,
    module,
    window: win,
    CustomEvent: class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    },
    requestAnimationFrame: (cb) => cb(),
    require: (name) => {
      if (name.endsWith(".css")) return {};
      if (name in requireMap) return requireMap[name];
      throw new Error(`Unexpected require(${name}) from ${filePath}`);
    },
  });
  return { exports: module.exports, win, dispatched, listeners };
}

// 1. Test src/hooksRuntime.ts pure functions
const sharedListeners = new Map();
const sharedDispatched = [];
const sharedWin = {
  addEventListener(name, fn) {
    if (!sharedListeners.has(name)) sharedListeners.set(name, new Set());
    sharedListeners.get(name).add(fn);
  },
  removeEventListener(name, fn) {
    sharedListeners.get(name)?.delete(fn);
  },
  dispatchEvent(event) {
    sharedDispatched.push(event);
    for (const fn of sharedListeners.get(event.type) ?? []) fn(event);
    return true;
  },
};
const { exports: runtime } = loadTsModule("src/hooksRuntime.ts", { __window: sharedWin });

{
  // normalizeHookRunNotification + upsertTurnHookRun
  const started = runtime.normalizeHookRunNotification({
    threadId: "t-1",
    turnId: "turn-1",
    run: {
      id: "run-1",
      eventName: "preToolUse",
      source: "user",
      status: "running",
      statusMessage: "Running lint",
      startedAt: 1000,
      entries: [],
    },
  });
  assert.equal(started.threadId, "t-1");
  assert.equal(started.turnId, "turn-1");
  assert.equal(started.run.status, "running");

  let runs = runtime.upsertTurnHookRun(undefined, started.run);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].id, "run-1");
  assert.equal(runtime.hasRunningHooks(runs), true);
  assert.equal(runtime.getRunningHookLabel(runs), "Running lint");
  assert.equal(runtime.computeTurnHookStats(runs), null, "running-only runs produce null stats");

  const completed = runtime.normalizeHookRunNotification({
    threadId: "t-1",
    turnId: "turn-1",
    run: {
      id: "run-1",
      eventName: "preToolUse",
      source: "user",
      status: "completed",
      statusMessage: "Running lint",
      startedAt: 1000,
      completedAt: 1050,
      entries: [
        { kind: "context", text: "ignored in stats" },
        { kind: "warning", text: "Lint warning" },
      ],
    },
  });
  runs = runtime.upsertTurnHookRun(runs, completed.run);
  assert.equal(runs.length, 1, "completed merges into matching running run in place");
  assert.equal(runs[0].run.status, "completed");
  assert.equal(runtime.hasRunningHooks(runs), false);

  // Replay idempotency on same completedAt
  runs = runtime.upsertTurnHookRun(runs, completed.run);
  assert.equal(runs.length, 1, "replayed completed run is idempotent");

  // Second run with same id gets :1 suffix
  runs = runtime.upsertTurnHookRun(runs, {
    ...completed.run,
    completedAt: 2000,
    eventName: "userPromptSubmit",
    source: "project",
    status: "blocked",
    entries: [{ kind: "feedback", text: "Prompt blocked by policy" }],
  });
  assert.equal(runs.length, 2);
  assert.equal(runs[1].id, "run-1:1");

  // Third run failed + stop feedback
  runs = runtime.upsertTurnHookRun(runs, {
    id: "run-stop",
    eventName: "stop",
    source: "mdm",
    status: "failed",
    statusMessage: null,
    completedAt: 3000,
    entries: [
      { kind: "feedback", text: "Need unit tests" },
      { kind: "error", text: "Exit code 2" },
    ],
  });

  const stats = runtime.computeTurnHookStats(runs);
  assert.equal(stats.count, 3);
  assert.equal(stats.blockedCount, 1);
  assert.equal(stats.errorCount, 1);
  assert.deepEqual(Array.from(stats.blockedSources), ["project"]);
  assert.deepEqual(Array.from(stats.blockedMessages), ["Prompt blocked by policy"]);
  assert.equal(stats.feedbackMessages.length, 1);
  assert.equal(stats.feedbackMessages[0].source, "mdm");
  assert.equal(stats.feedbackMessages[0].text, "Need unit tests");
  assert.equal(stats.runs[0].entries.length, 1, "context entry excluded from stats entries");
  assert.equal(stats.runs[0].entries[0].kind, "warning");

  // resolveHookSourceDeepLink
  assert.deepEqual({ ...runtime.resolveHookSourceDeepLink(["project"], "D:\\Repo") }, {
    source: "project",
    projectRoot: "D:\\Repo",
  });
  assert.equal(runtime.resolveHookSourceDeepLink(["project"], ""), null);
  assert.deepEqual({ ...runtime.resolveHookSourceDeepLink(["mdm", "system"]) }, { source: "admin" });
  assert.equal(runtime.resolveHookSourceDeepLink(["user", "project"], "D:\\Repo"), null);

  // formatHookPromptItemText
  assert.equal(
    runtime.formatHookPromptItemText({
      type: "hookPrompt",
      id: "hp-1",
      fragments: [
        { hookRunId: "r1", text: "  First fragment  " },
        { hookRunId: "r2", text: "" },
        { hookRunId: "r3", text: "Second fragment" },
      ],
    }),
    "First fragment\nSecond fragment"
  );
  assert.equal(runtime.formatHookPromptItemText({ type: "hookPrompt", id: "hp-2", fragments: [] }), "");

  // filterUnreviewedComposerHooks (Windows path case/slash normalization & empty cwd project filtering)
  const listResult = {
    groups: [
      {
        cwd: "D:\\Repos\\App",
        hooks: [
          { id: "h1", cwd: "D:\\Repos\\App", source: "user", enabled: true, isManaged: false, trustStatus: "untrusted" },
          { id: "h2", cwd: "D:\\Repos\\App", source: "project", enabled: true, isManaged: false, trustStatus: "modified" },
          { id: "h3", cwd: "D:\\Repos\\App", source: "user", enabled: false, isManaged: false, trustStatus: "untrusted" },
          { id: "h4", cwd: "D:\\Repos\\App", source: "mdm", enabled: true, isManaged: true, trustStatus: "managed" },
          { id: "h5", cwd: "D:\\Repos\\App", source: "user", enabled: true, isManaged: false, trustStatus: "trusted" },
          { id: "h1", cwd: "D:\\Repos\\App", source: "user", enabled: true, isManaged: false, trustStatus: "untrusted" },
        ],
        warnings: [],
        errors: [],
      },
      {
        cwd: "D:\\Repos\\Other",
        hooks: [
          { id: "h-other", cwd: "D:\\Repos\\Other", source: "project", enabled: true, isManaged: false, trustStatus: "untrusted" },
        ],
        warnings: [],
        errors: [],
      },
    ],
    hooks: [],
    warnings: [],
    errors: [],
  };
  const filteredWin = runtime.filterUnreviewedComposerHooks(listResult, "d:/repos/app/");
  assert.deepEqual(
    Array.from(filteredWin, (h) => h.id),
    ["h1", "h2"]
  );
  const filteredEmptyCwd = runtime.filterUnreviewedComposerHooks(listResult, null);
  assert.deepEqual(
    Array.from(filteredEmptyCwd, (h) => h.id),
    ["h1"],
    "empty cwd keeps user/plugin/admin unreviewed hooks and drops project hooks"
  );
  console.log("PASS HR01: hooksRuntime normalization, upsert, stats aggregation, deep-link, hookPrompt fragments, and Windows path filtering");
}

// Minimal React harness (same pattern as verify-hooks-settings-b-ui.mjs)
function createReactHarness() {
  let slots = [];
  let effects = [];
  let scheduled = [];
  let cursor = 0;
  let changed = false;
  let idSeq = 0;
  const react = {
    Fragment: Symbol.for("react.fragment"),
    createElement: (type, props, ...children) => ({
      type,
      props: props || {},
      children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== true),
    }),
    useId() {
      const idx = cursor++;
      if (!(idx in slots)) slots[idx] = `id-${++idSeq}`;
      return slots[idx];
    },
    useState(initial) {
      const idx = cursor++;
      if (!(idx in slots)) slots[idx] = typeof initial === "function" ? initial() : initial;
      return [
        slots[idx],
        (value) => {
          const next = typeof value === "function" ? value(slots[idx]) : value;
          if (!Object.is(next, slots[idx])) changed = true;
          slots[idx] = next;
        },
      ];
    },
    useRef(initial) {
      const idx = cursor++;
      if (!(idx in slots)) slots[idx] = { current: initial };
      return slots[idx];
    },
    useEffect(cb, deps) {
      const idx = cursor++;
      const old = effects[idx];
      if (!old || !deps || deps.some((v, i) => !Object.is(v, old.deps[i]))) {
        scheduled.push(() => {
          old?.cleanup?.();
          effects[idx] = { deps, cleanup: cb() };
        });
      }
    },
  };
  const nodes = (node) =>
    node && typeof node === "object"
      ? [node, ...(node.children || []).flatMap(nodes)]
      : [];
  const text = (node) =>
    typeof node === "string" || typeof node === "number"
      ? String(node)
      : (node?.children || []).map(text).join("");

  const renderTree = (renderFn, modalObj) => {
    let tree;
    let loops = 0;
    const expand = (el) => {
      if (!el || typeof el !== "object") return el;
      if (typeof el.type === "function") {
        return expand(el.type({ ...el.props, children: el.children }));
      }
      return { ...el, children: (el.children || []).map(expand) };
    };
    do {
      assert.ok(loops++ < 20, "render must converge");
      cursor = 0;
      changed = false;
      tree = expand(renderFn());
      for (const n of nodes(tree)) {
        const element = n.type === "dialog" ? modalObj : { focus() {} };
        if (typeof n.props?.ref === "function") n.props.ref(element);
        else if (n.props?.ref) n.props.ref.current = element;
      }
      scheduled.splice(0).forEach((fn) => fn());
    } while (changed);
    return tree;
  };

  return {
    react,
    nodes,
    text,
    renderTree,
    unmount() {
      effects.forEach((e) => e?.cleanup?.());
    },
  };
}

// 2. Test ComposerHookReview + HookReviewDialog
{
  const h = createReactHarness();
  const modal = { open: false, showModal() { this.open = true; }, close() { this.open = false; } };
  const calls = [];
  let fixture = {
    groups: [
      {
        cwd: "D:\\Work",
        hooks: [
          {
            id: "k1",
            cwd: "D:\\Work",
            name: "Lint",
            event: "preToolUse",
            source: "user",
            handlerType: "command",
            command: "npm run lint",
            enabled: true,
            isManaged: false,
            trustStatus: "untrusted",
            currentHash: "sha256:1",
            statusMessage: "Lint check",
            matcher: "Bash",
            timeoutSec: 30,
            raw: { key: "k1", command: "npm run lint" },
          },
          {
            id: "k2",
            cwd: "D:\\Work",
            name: "PromptGuard",
            event: "userPromptSubmit",
            source: "project",
            handlerType: "prompt",
            enabled: true,
            isManaged: false,
            trustStatus: "modified",
            currentHash: "sha256:2",
            statusMessage: null,
            timeoutSec: 60,
            raw: { key: "k2", prompt: "SECRET_SHOULD_NOT_RENDER" },
          },
        ],
        warnings: [],
        errors: [],
      },
    ],
    hooks: [],
    warnings: [],
    errors: [],
  };
  let writeImpl = async (cwds, selected, change) => {
    calls.push(["write", cwds, selected.map((x) => x.id), change]);
    const approvedIds = new Set(selected.map((x) => x.id));
    fixture = {
      ...fixture,
      groups: fixture.groups.map((g) => ({
        ...g,
        hooks: g.hooks.map((item) => (approvedIds.has(item.id) ? { ...item, trustStatus: "trusted" } : item)),
      })),
    };
    return fixture;
  };
  let settingsOpened = 0;

  const { exports: reviewMod, win } = loadTsModule("src/components/ComposerHookReview.tsx", {
    __window: sharedWin,
    react: h.react,
    "../hooksRuntime": runtime,
    "../hooksClient": {
      listHooks: async (cwds) => {
        calls.push(["list", cwds]);
        return fixture;
      },
    },
    "../hookState": {
      writeHookState: (...args) => writeImpl(...args),
    },
  });

  const render = () =>
    h.renderTree(
      () =>
        h.react.createElement(reviewMod.ComposerHookReview, {
          cwd: "D:\\Work",
          connectionIdentity: "local:1",
          onOpenHooksSettings: () => {
            settingsOpened += 1;
          },
        }),
      modal
    );

  let tree = render();
  for (let i = 0; i < 15; i += 1) await Promise.resolve();
  tree = render();

  const trigger = h.nodes(tree).find((n) => n.props?.["data-testid"] === "composer-hook-review-btn");
  assert.ok(trigger, "ComposerHookReview button renders when unreviewed hooks exist");
  assert.equal(trigger.props["aria-label"], "审查钩子");
  assert.equal(trigger.props.title, "审查钩子 · 2 个待批准");

  // Open dialog
  trigger.props.onClick();
  tree = render();
  assert.equal(modal.open, true);
  assert.match(h.text(tree), /审查钩子/);
  assert.match(h.text(tree), /1 - Lint check/);
  assert.match(h.text(tree), /新建/);
  assert.match(h.text(tree), /已修改/);

  // Expand details on prompt hook — verify handler label and NO secret prompt leak
  const detailsBtn = h.nodes(tree).find((n) => n.props?.["data-hook-review-details"] === "k2");
  detailsBtn.props.onClick({ stopPropagation() {} });
  tree = render();
  assert.match(h.text(tree), /当前项目/);
  assert.match(h.text(tree), /处理程序提示/);
  assert.ok(!h.text(tree).includes("SECRET_SHOULD_NOT_RENDER"));

  // Allow selected is disabled before checking
  const allowSelectedBtn = h.nodes(tree).find((n) => n.type === "button" && h.text(n) === "允许所选项");
  assert.equal(allowSelectedBtn.props.disabled, true);

  // Select k1 and test overridden error first
  const checkbox1 = h.nodes(tree).find((n) => n.props?.["data-hook-review-checkbox"] === "k1");
  checkbox1.props.onChange({ target: { checked: true } });
  tree = render();
  const prevWrite = writeImpl;
  writeImpl = async () => {
    const err = new Error("另一个配置层覆盖了这些 Hook 设置");
    err.name = "HookStateOverriddenError";
    throw err;
  };
  const form = h.nodes(tree).find((n) => n.type === "form");
  form.props.onSubmit({ preventDefault() {} });
  for (let i = 0; i < 15; i += 1) await Promise.resolve();
  tree = render();
  assert.match(h.text(tree), /另一个配置层覆盖了这些钩子设置，必须先修改该配置层，批准才能生效/);

  // Now allow selected k1 cleanly
  writeImpl = prevWrite;
  form.props.onSubmit({ preventDefault() {} });
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
  tree = render();
  assert.equal(calls.some((c) => c[0] === "write" && c[2].length === 1 && c[2][0] === "k1" && c[3] === "trust"), true);
  assert.equal(sharedDispatched.some((ev) => ev.type === runtime.HOOKS_CHANGED_EVENT), true);

  // One unreviewed hook (k2) remains -> open dialog and click 全部允许
  const trigger2 = h.nodes(tree).find((n) => n.props?.["data-testid"] === "composer-hook-review-btn");
  assert.equal(trigger2.props.title, "审查钩子 · 1 个待批准");
  trigger2.props.onClick();
  tree = render();

  // Click 设置 link
  const settingsLink = h.nodes(tree).find((n) => n.type === "button" && h.text(n) === "设置");
  settingsLink.props.onClick();
  tree = render();
  assert.equal(settingsOpened, 1);

  // Reopen and approve all remaining
  h.nodes(tree).find((n) => n.props?.["data-testid"] === "composer-hook-review-btn").props.onClick();
  tree = render();
  const allowAllBtn = h.nodes(tree).find((n) => n.type === "button" && h.text(n) === "全部允许");
  allowAllBtn.props.onClick();
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
  tree = render();
  assert.equal(tree, null, "ComposerHookReview hides completely once all hooks are trusted");

  // External codex:hooks-changed triggers fresh listHooks
  const listCountBefore = calls.filter((c) => c[0] === "list").length;
  win.dispatchEvent({ type: runtime.HOOKS_CHANGED_EVENT });
  tree = render();
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  assert.ok(calls.filter((c) => c[0] === "list").length > listCountBefore);
  h.unmount();
  console.log("PASS HR02: ComposerHookReview badge, HookReviewDialog details/selection/overridden error/allow-all/settings-link/event-sync");
}

// 3. Test HookStatsTrigger + HookStatsDialog
{
  const h = createReactHarness();
  const modal = { open: false, showModal() { this.open = true; }, close() { this.open = false; } };
  const { exports: statsMod } = loadTsModule("src/components/HookStatsDialog.tsx", {
    react: h.react,
    "../hooksRuntime": runtime,
  });

  const stats = {
    count: 3,
    blockedCount: 1,
    errorCount: 1,
    blockedMessages: ["Blocked reason"],
    blockedSources: ["project"],
    entries: [],
    feedbackMessages: [],
    runs: [
      { id: "r1", eventName: "preToolUse", source: "user", status: "completed", statusMessage: "Checked", entries: [{ kind: "warning", text: "Heads up" }] },
      { id: "r2", eventName: "userPromptSubmit", source: "project", status: "blocked", statusMessage: null, entries: [] },
      { id: "r3", eventName: "stop", source: "mdm", status: "failed", statusMessage: null, entries: [{ kind: "error", text: "Boom" }] },
    ],
  };

  let opened = false;
  const triggerTree = h.renderTree(
    () => h.react.createElement(statsMod.HookStatsTrigger, { stats, onOpen: () => { opened = true; } }),
    modal
  );
  const triggerBtn = h.nodes(triggerTree).find((n) => n.props?.["data-testid"] === "hook-stats-trigger");
  assert.ok(triggerBtn.props.className.includes("has-warning"));
  assert.match(h.text(triggerBtn), /钩子统计信息 \(3\)/);
  triggerBtn.props.onClick();
  assert.equal(opened, true);

  let closed = false;
  const dialogTree = h.renderTree(
    () => h.react.createElement(statsMod.HookStatsDialog, { stats, onClose: () => { closed = true; } }),
    modal
  );
  const allText = h.text(dialogTree);
  assert.equal(modal.open, true);
  assert.match(allText, /钩子统计信息/);
  assert.match(allText, /运行次数3/);
  assert.match(allText, /已阻止1/);
  assert.match(allText, /未成功1/);
  assert.match(allText, /运行记录/);
  assert.match(allText, /已完成PreToolUse用户/);
  assert.match(allText, /已阻止UserPromptSubmit项目/);
  assert.match(allText, /钩子未提供原因/);
  assert.match(allText, /未成功Stop管理员/);
  assert.match(allText, /错误Boom/);

  const closeBtn = h.nodes(dialogTree).find((n) => n.type === "button" && h.text(n) === "关闭");
  closeBtn.props.onClick();
  assert.equal(closed, true);
  h.unmount();
  console.log("PASS HR03: HookStatsTrigger warning state and HookStatsDialog metrics/runs/noOutput fallbacks");
}

// 4. Wiring checks across ComposerBox.tsx, types.ts, App.tsx
{
  const composerSrc = fs.readFileSync("src/components/ComposerBox.tsx", "utf8");
  assert.ok(composerSrc.includes("hookReviewIndicator?: React.ReactNode"), "ComposerBox exposes hookReviewIndicator");
  assert.ok(composerSrc.includes("!cloudActive && !chatgptMode && !isDictating && hookReviewIndicator"));

  const typesSrc = fs.readFileSync("src/types.ts", "utf8");
  assert.ok(typesSrc.includes("hookRuns?: TurnHookRunRecord[]"), "TurnData includes hookRuns");

  const appSrc = fs.readFileSync("src/App.tsx", "utf8");
  assert.ok(appSrc.includes("NOTIFICATION.HOOK_STARTED") && appSrc.includes("NOTIFICATION.HOOK_COMPLETED"), "App subscribes hook/started and hook/completed");
  assert.ok(appSrc.includes("formatHookPromptItemText(evt)"), "App formats hookPrompt using fragments");
  assert.ok(!appSrc.includes("(evt as any).hookName"), "App no longer reads nonexistent evt.hookName");
  assert.ok(appSrc.includes("<ComposerHookReview"), "App mounts ComposerHookReview");
  assert.ok(appSrc.includes("<HookStatsTrigger") && appSrc.includes("<HookStatsDialog"), "App mounts HookStatsTrigger and HookStatsDialog");
  assert.ok(appSrc.includes("Hook 已阻止此消息") && appSrc.includes("钩子反馈"), "App renders official user hook badges");
  assert.ok(appSrc.includes("hooksInitialSelection={hooksInitialSelection}"), "App passes hooksInitialSelection to SettingsView");
  assert.ok(appSrc.includes("projectRootLabels="), "App passes projectRootLabels to SettingsView");
  assert.ok(appSrc.includes("installedPluginsSummary={installedPluginsSummary}"), "App passes installedPluginsSummary to SettingsView");
  console.log("PASS HR04: production ComposerBox, types.ts, and App.tsx hook runtime wiring verified");
}
