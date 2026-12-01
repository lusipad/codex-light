import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const all = (node) =>
  node && typeof node === "object"
    ? [node, ...(node.children || []).flatMap(all)]
    : [];
const text = (node) =>
  typeof node === "string" || typeof node === "number"
    ? String(node)
    : (node?.children || []).map(text).join("");
const plain = (value) => JSON.parse(JSON.stringify(value));

function createLoader(react) {
  const cache = new Map();
  const listeners = new Set();
  const frames = [];
  const doc = {
    activeElement: null,
    hasFocus: () => true,
    addEventListener() {},
    removeEventListener() {},
  };
  const win = {
    innerWidth: 1280,
    innerHeight: 860,
    devicePixelRatio: 1,
    addEventListener(type, fn) {
      if (type === "codex:keyboard-command") listeners.add(fn);
    },
    removeEventListener(type, fn) {
      listeners.delete(fn);
    },
  };

  function resolveTsFile(baseDir, spec) {
    const raw = path.resolve(baseDir, spec);
    for (const candidate of [
      raw,
      `${raw}.ts`,
      `${raw}.tsx`,
      path.join(raw, "index.ts"),
      path.join(raw, "index.tsx"),
    ]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
    return null;
  }

  function load(filePath) {
    const abs = path.resolve(filePath);
    if (cache.has(abs)) return cache.get(abs);
    const exports = {};
    cache.set(abs, exports);
    const src = fs.readFileSync(abs, "utf8");
    const transpiled = ts.transpileModule(src, {
      fileName: abs,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.React,
        esModuleInterop: true,
      },
    }).outputText;
    const baseDir = path.dirname(abs);
    vm.runInNewContext(
      transpiled,
      {
        exports,
        module: { exports },
        document: doc,
        window: win,
        navigator: { language: "zh-CN" },
        console,
        Promise,
        ResizeObserver: class {
          observe() {}
          disconnect() {}
        },
        requestAnimationFrame(fn) {
          frames.push(fn);
          return frames.length;
        },
        cancelAnimationFrame() {},
        require(spec) {
          if (spec === "react") return react;
          if (spec === "lucide-react") {
            return new Proxy({}, { get: (_, key) => `Lucide:${String(key)}` });
          }
          if (spec === "@tauri-apps/api/core") {
            return { invoke: async () => ({}) };
          }
          if (spec.endsWith(".css")) return {};
          if (spec.endsWith("/Icons") || spec === "./Icons") {
            return new Proxy({}, { get: (_, key) => `Icon:${String(key)}` });
          }
          if (spec.endsWith("/bridge")) {
            return { isTauriRuntime: () => false, tauriInvoke: async () => ({}) };
          }
          if (spec.endsWith("/fsClient")) {
            return {
              baseNameFsPath: (p) => p.replace(/\\/g, "/").split("/").pop() || p,
              getMetadata: async () => null,
            };
          }
          if (spec.includes("AppshotAttachment")) {
            return { AppshotAttachment: () => null };
          }
          if (spec.includes("WorkModelPicker")) {
            return { WorkModelPicker: () => null };
          }
          const resolved = resolveTsFile(baseDir, spec);
          if (resolved) return load(resolved);
          return new Proxy({}, { get: (_, key) => String(key) });
        },
      },
      { filename: abs },
    );
    return cache.get(abs);
  }

  return { load, doc, win, frames, listeners };
}

function mountComponent(filePath, exportName, initialProps) {
  const hooks = [];
  const effects = [];
  let cursor = 0;
  let tree = null;
  const react = {
    Fragment: "fragment",
    createElement: (tag, props, ...children) => ({
      tag,
      props: props || {},
      children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false),
    }),
    useState(initial) {
      const i = cursor++;
      if (!(i in hooks)) {
        hooks[i] = typeof initial === "function" ? initial() : initial;
      }
      return [
        hooks[i],
        (next) => {
          hooks[i] = typeof next === "function" ? next(hooks[i]) : next;
        },
      ];
    },
    useRef(initial) {
      const i = cursor++;
      return (hooks[i] ??= { current: initial });
    },
    useMemo(fn) {
      cursor++;
      return fn();
    },
    useId() {
      cursor++;
      return "p09-test-id";
    },
    useLayoutEffect() {
      cursor++;
    },
    useEffect(fn, deps) {
      const i = cursor++;
      const prev = hooks[i];
      if (!prev || !deps || deps.some((v, idx) => v !== prev.deps?.[idx])) {
        prev?.cleanup?.();
        hooks[i] = { deps };
        effects.push(() => {
          hooks[i].cleanup = fn();
        });
      }
    },
  };

  const loader = createLoader(react);
  const mod = loader.load(filePath);
  const Component = mod[exportName];
  assert.equal(typeof Component, "function", `${exportName} must be exported from ${filePath}`);
  const props = { ...initialProps };

  const makeEl = (node) => ({
    node,
    style: {},
    value: node.props.value ?? "",
    focus() {
      loader.doc.activeElement = this;
    },
    blur() {
      if (loader.doc.activeElement === this) loader.doc.activeElement = null;
    },
    setSelectionRange() {},
    scrollIntoView() {},
    getBoundingClientRect: () => ({ top: 500, bottom: 528, left: 100, right: 400, width: 300, height: 28 }),
    contains: (target) => target === this || all(node).some((n) => n === target?.node),
    matches: (sel) => node.tag === "input" && sel.includes("input"),
    querySelectorAll: () => [],
    querySelector: () => null,
  });

  function render() {
    cursor = 0;
    tree = Component(props);
    for (const n of all(tree)) {
      if (n.props?.ref) {
        const el = makeEl(n);
        if (typeof n.props.ref === "function") n.props.ref(el);
        else n.props.ref.current = el;
      }
    }
    effects.splice(0).forEach((fn) => fn());
    loader.frames.splice(0).forEach((fn) => fn());
    return tree;
  }

  render();
  return {
    props,
    render,
    tree: () => tree,
    all: () => all(tree),
    find: (pred) => all(tree).find(pred),
    filter: (pred) => all(tree).filter(pred),
    doc: loader.doc,
  };
}

// ============================================================================
// 1. Verify composerKeymap.ts (IME, Escape priority chain, Backspace, ArrowUp, Enter, Paste)
// ============================================================================
{
  const reactStub = {};
  const { load } = createLoader(reactStub);
  const keymap = load("src/composerKeymap.ts");

  const baseCtx = {
    isComposing: false,
    isDictating: false,
    hasOpenPopover: false,
    hasAutocomplete: false,
    autocompleteInSubmenu: false,
    autocompleteSelectedHasSubmenu: false,
    isStreaming: false,
    cloudActive: false,
    submissionDisabled: false,
    composerEnterBehavior: "enter",
    followUpMode: "steer",
    promptInput: "hello",
    selectionStart: 5,
    selectionEnd: 5,
    planMode: false,
    queuedCount: 0,
    hasActiveApproval: false,
    keyBindings: [],
    accelerator: null,
  };

  // IME guard blocks ALL keys
  for (const key of ["Enter", "Escape", "Backspace", "ArrowUp", "Tab"]) {
    assert.deepEqual(
      plain(keymap.resolveComposerKeyAction({ key, nativeEvent: { isComposing: true } }, { ...baseCtx, isStreaming: true, planMode: true, queuedCount: 2 })),
      { type: "noop" },
      `IME isComposing must guard ${key}`,
    );
    assert.deepEqual(
      plain(keymap.resolveComposerKeyAction({ key, nativeEvent: { keyCode: 229 } }, { ...baseCtx, isStreaming: true, planMode: true, queuedCount: 2 })),
      { type: "noop" },
      `IME keyCode=229 must guard ${key}`,
    );
  }

  // Official Escape priority chain (`eo.WO`)
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "Escape" }, { ...baseCtx, isDictating: true, hasAutocomplete: true, hasOpenPopover: true, isStreaming: true })),
    { type: "stop_dictation" },
    "Escape #1: dictation has highest priority",
  );
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "Escape" }, { ...baseCtx, hasAutocomplete: true, hasOpenPopover: true, isStreaming: true })),
    { type: "close_autocomplete" },
    "Escape #2a: autocomplete closes before popover/turn",
  );
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "Escape" }, { ...baseCtx, hasOpenPopover: true, isStreaming: true })),
    { type: "close_popover" },
    "Escape #2b: popover closes before interrupting turn",
  );
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "Escape" }, { ...baseCtx, isStreaming: true })),
    { type: "interrupt_turn" },
    "Escape #3: interrupts running turn when nothing else is open",
  );
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "Escape", repeat: true }, { ...baseCtx, isStreaming: true })),
    { type: "block_submit" },
    "Escape #3: held Escape (repeat) must not repeatedly fire interrupt",
  );
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "Escape" }, { ...baseCtx, isStreaming: true, hasActiveApproval: true })),
    { type: "blur_editor" },
    "Escape #3: does not interrupt turn while an active approval card owns Escape",
  );
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "Escape" }, baseCtx)),
    { type: "blur_editor" },
    "Escape #4: blurs idle editor",
  );

  // Official Backspace at start exits Plan mode (`eo.Gk`)
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "Backspace" }, { ...baseCtx, planMode: true, promptInput: "", selectionStart: 0, selectionEnd: 0 })),
    { type: "exit_plan_mode" },
  );
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "Backspace" }, { ...baseCtx, planMode: true, promptInput: "abc", selectionStart: 1, selectionEnd: 1 })),
    { type: "noop" },
  );

  // ArrowUp on empty composer edits last queued message
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "ArrowUp" }, { ...baseCtx, promptInput: "", queuedCount: 2 })),
    { type: "edit_last_queued" },
  );
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "ArrowUp" }, { ...baseCtx, promptInput: "x", queuedCount: 2 })),
    { type: "noop" },
  );

  // Submenu navigation in autocomplete
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "ArrowRight" }, { ...baseCtx, hasAutocomplete: true, autocompleteSelectedHasSubmenu: true })),
    { type: "autocomplete_enter_submenu" },
  );
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "ArrowLeft" }, { ...baseCtx, hasAutocomplete: true, autocompleteInSubmenu: true })),
    { type: "autocomplete_exit_submenu" },
  );

  // Enter / Ctrl+Enter / followUp inversion
  assert.deepEqual(plain(keymap.resolveComposerKeyAction({ key: "Enter" }, baseCtx)), { type: "submit_send" });
  assert.deepEqual(plain(keymap.resolveComposerKeyAction({ key: "Enter", shiftKey: true }, baseCtx)), { type: "noop" });
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "Enter", ctrlKey: true }, { ...baseCtx, isStreaming: true, followUpMode: "steer" })),
    { type: "submit_queue" },
  );
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "Enter", ctrlKey: true }, { ...baseCtx, isStreaming: true, followUpMode: "queue" })),
    { type: "submit_send" },
  );
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "Enter" }, { ...baseCtx, composerEnterBehavior: "cmdAlways" })),
    { type: "noop" },
  );
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "Enter", ctrlKey: true }, { ...baseCtx, composerEnterBehavior: "cmdAlways" })),
    { type: "submit_send" },
  );
  assert.deepEqual(
    plain(keymap.resolveComposerKeyAction({ key: "Enter", ctrlKey: true, shiftKey: true }, { ...baseCtx, isStreaming: true, composerEnterBehavior: "cmdAlways", followUpMode: "steer" })),
    { type: "submit_queue" },
  );

  // Large paste threshold
  assert.equal(keymap.shouldConvertPasteToChip("short text"), false);
  assert.equal(keymap.shouldConvertPasteToChip("a".repeat(4000)), true);
  assert.equal(keymap.shouldConvertPasteToChip("line\n".repeat(80)), true);
  console.log("PASS 1/4: composerKeymap IME, Escape priority chain, Backspace plan exit, ArrowUp queue edit, Enter rules & large paste");
}

// ============================================================================
// 2. Verify ModelSelector.tsx & ModelSelector.css (4 fixed effort labels, Reset-to-Default, 256px, fast bolt)
// ============================================================================
{
  const { load } = createLoader({});
  const mod = load("src/components/ModelSelector.tsx");
  assert.deepEqual(
    {
      none: mod.EFFORT_LABELS.none,
      minimal: mod.EFFORT_LABELS.minimal,
      low: mod.EFFORT_LABELS.low,
      medium: mod.EFFORT_LABELS.medium,
      high: mod.EFFORT_LABELS.high,
      xhigh: mod.EFFORT_LABELS.xhigh,
      max: mod.EFFORT_LABELS.max,
      ultra: mod.EFFORT_LABELS.ultra,
      persistent: mod.EFFORT_LABELS.persistent,
    },
    {
      none: "无",
      minimal: "极低",
      low: "轻度",
      medium: "中",
      high: "高",
      xhigh: "极高",
      max: "Max",
      ultra: "Ultra",
      persistent: "持续",
    },
    "EFFORT_LABELS must match Official 26.1120 zh-CN exactly",
  );

  const models = [
    {
      id: "default-m",
      model: "default-m",
      displayName: "6.2 Sol",
      isDefault: true,
      defaultReasoningEffort: "low",
      supportedReasoningEfforts: ["minimal", "low", "medium", "high", "max", "ultra"],
      serviceTiers: [{ id: "fast", name: "快速" }],
    },
    {
      id: "other-m",
      model: "other-m",
      displayName: "GPT-5.3",
      defaultReasoningEffort: "medium",
      supportedReasoningEfforts: ["low", "medium", "high"],
    },
  ];
  const commits = [];
  const picker = mountComponent("src/components/ModelSelector.tsx", "ModelSelector", {
    models,
    selectedModelId: "other-m",
    defaultModelSelected: false,
    reasoningEffort: "high",
    fastMode: true,
    serviceTier: "fast",
    serviceTierAccess: { fast: true, ultrafast: false },
    open: false,
    onOpenChange(v) {
      picker.props.open = v;
    },
    onSelectModel() {},
    onSelectReasoningEffort() {},
    onToggleFastMode() {},
    onSelectConfiguration(cfg, useDefault) {
      commits.push({ cfg, useDefault });
    },
  });

  // Closed trigger shows inline fast bolt + model + effort
  const trigger = picker.find((n) => n.tag === "button" && n.props["aria-haspopup"] === "menu");
  assert.ok(trigger);
  assert.ok(all(trigger).some((n) => n.props?.className === "model-selector-fast-icon"), "active fast tier embeds lightning icon inside trigger");
  assert.equal(text(trigger), "GPT-5.3高");

  // Open compact card flips trigger to "选择推理强度" and exposes "重置为默认" (NOT "最近模型配置")
  picker.props.open = true;
  picker.render();
  const openTrigger = picker.find((n) => n.tag === "button" && n.props["aria-haspopup"] === "menu");
  assert.equal(text(openTrigger), "选择推理强度");
  assert.equal(picker.find((n) => n.props["aria-label"] === "最近模型配置"), undefined, "top-right button must NOT be 最近模型配置");
  const resetBtn = picker.find((n) => n.props["aria-label"] === "重置为默认");
  assert.ok(resetBtn, "top-right button must be 重置为默认");
  assert.equal(resetBtn.props.disabled, false, "reset button enabled when non-default configuration is active");
  resetBtn.props.onClick();
  assert.deepEqual(plain(commits.at(-1)), {
    cfg: { model: "default-m", reasoningEffort: "low", serviceTier: null },
    useDefault: true,
  });

  // When already at default configuration, reset button disables cleanly
  picker.props.selectedModelId = "default-m";
  picker.props.defaultModelSelected = true;
  picker.props.reasoningEffort = "low";
  picker.props.serviceTier = null;
  picker.props.fastMode = false;
  picker.render();
  assert.equal(picker.find((n) => n.props["aria-label"] === "重置为默认").props.disabled, true);
  assert.equal(text(picker.find((n) => n.props.className === "model-compact-effort-badge")), "轻度");

  // CSS contract checks
  const modelCss = fs.readFileSync("src/components/ModelSelector.css", "utf8");
  assert.ok(modelCss.includes("256px"), "ModelSelector.css must calibrate compact width to 256px");
  assert.ok(modelCss.includes("min-height: 98px"), "ModelSelector.css compact card min-height 98px");
  assert.ok(modelCss.includes("height: 32px"), "ModelSelector.css slider track height 32px");
  console.log("PASS 2/4: ModelSelector 9 zh-CN effort labels, Reset-to-Default button, inline fast bolt, trigger flip & 256×98 CSS");
}

// ============================================================================
// 3. Verify ComposerQueuedTray.tsx & .css (Multi-row pure Chinese, steer, inline edit, reorder, delete+undo, pause/resume)
// ============================================================================
{
  const { load } = createLoader({});
  const trayMod = load("src/components/ComposerQueuedTray.tsx");
  assert.deepEqual(plain(trayMod.reorderQueueIds(["a", "b", "c"], 2, 0)), ["c", "a", "b"]);
  assert.deepEqual(plain(trayMod.reorderQueueIds(["a", "b", "c"], 0, 1)), ["b", "a", "c"]);

  const events = [];
  const queueItems = [
    { id: "q1", clientUserMessageId: "c1", input: [{ type: "text", text: "第一条排队消息" }], text: "第一条排队消息", mode: "queue", createdAt: 1 },
    { id: "q2", clientUserMessageId: "c2", input: [{ type: "text", text: "第二条排队消息" }, { type: "mention", name: "App.tsx", path: "src/App.tsx" }], text: "第二条排队消息", mode: "queue", createdAt: 2 },
  ];

  const tray = mountComponent("src/components/ComposerQueuedTray.tsx", "ComposerQueuedTray", {
    items: queueItems,
    isStreaming: true,
    pausedDueToInterrupt: false,
    isCompacting: false,
    onSteer: (item) => events.push(["steer", item.id]),
    onUpdateItem: (item, nextText) => events.push(["update", item.id, nextText]),
    onReorderItems: (ids) => events.push(["reorder", ids]),
    onDeleteItem: (item) => events.push(["delete", item.id]),
    onUndoDelete: (item) => events.push(["undo", item.id]),
    onResumeQueue: () => events.push(["resume"]),
  });

  const fullText = text(tray.tree());
  assert.ok(!fullText.includes("Up next") && !fullText.includes("(Steer)"), "queued tray must be pure Chinese with zero Up next/(Steer) mixing");
  assert.ok(fullText.includes("第一条排队消息") && fullText.includes("第二条排队消息"), "multi-row tray must display ALL queued messages");
  assert.ok(fullText.includes("含 1 个附件"), "non-text attachment count badge rendered");

  // Steer button
  const steerBtns = tray.filter((n) => n.tag === "button" && n.props["aria-label"] === "引导");
  assert.equal(steerBtns.length, 2);
  assert.equal(steerBtns[0].props.title, "提交，但不中断模型运行");
  steerBtns[0].props.onClick();
  assert.deepEqual(events.at(-1), ["steer", "q1"]);

  // Move down first item -> thread/queue/reorder
  const moveDownBtns = tray.filter((n) => n.tag === "button" && n.props["aria-label"] === "下移排队消息");
  moveDownBtns[0].props.onClick();
  assert.deepEqual(plain(events.at(-1)), ["reorder", ["q2", "q1"]]);

  // Inline edit + IME guard + Enter save -> thread/queue/update
  const editBtns = tray.filter((n) => n.tag === "button" && n.props["aria-label"] === "编辑消息");
  editBtns[1].props.onClick();
  tray.render();
  const editTextarea = tray.find((n) => n.tag === "textarea" && n.props["aria-label"] === "编辑排队消息");
  assert.ok(editTextarea);
  editTextarea.props.onChange({ target: { value: "修改后的第二条" } });
  tray.render();
  const updatedTextarea = tray.find((n) => n.tag === "textarea" && n.props["aria-label"] === "编辑排队消息");
  updatedTextarea.props.onKeyDown({ key: "Enter", nativeEvent: { isComposing: true }, preventDefault() {}, stopPropagation() {} });
  assert.equal(events.filter((e) => e[0] === "update").length, 0, "IME Enter must not commit queued edit");
  updatedTextarea.props.onKeyDown({ key: "Enter", nativeEvent: {}, preventDefault() {}, stopPropagation() {} });
  tray.render();
  assert.deepEqual(events.at(-1), ["update", "q2", "修改后的第二条"]);

  // Delete + Undo restore banner
  const deleteBtns = tray.filter((n) => n.tag === "button" && n.props["aria-label"] === "删除排队的消息");
  await deleteBtns[0].props.onClick();
  tray.render();
  assert.deepEqual(events.at(-1), ["delete", "q1"]);
  const undoBtn = tray.find((n) => n.tag === "button" && text(n) === "撤销");
  assert.ok(undoBtn, "delete exposes undo affordance when onUndoDelete is provided");
  await undoBtn.props.onClick();
  tray.render();
  assert.deepEqual(events.at(-1), ["undo", "q1"]);
  assert.ok(text(tray.tree()).includes("已恢复队列中的消息"));

  // Interrupted pause banner + compacting steer block
  tray.props.pausedDueToInterrupt = true;
  tray.props.isCompacting = true;
  tray.render();
  assert.ok(text(tray.tree()).includes("由于你中断了当前响应，队列已暂停"));
  assert.ok(text(tray.tree()).includes("正在压缩，暂时无法使用“引导”"));
  assert.equal(tray.filter((n) => n.tag === "button" && n.props["aria-label"] === "引导")[0].props.disabled, true);
  tray.find((n) => n.tag === "button" && text(n) === "继续").props.onClick();
  assert.deepEqual(events.at(-1), ["resume"]);
  console.log("PASS 3/4: ComposerQueuedTray pure Chinese multi-row list, steer, inline edit+IME, reorder, delete+undo & pause/compacting banners");
}

// ============================================================================
// 4. Verify ComposerBox.tsx & ComposerBox.css (Home vs Thread topology, labels, honest disabled voice, unified +/@/$, paste chip)
// ============================================================================
{
  const baseComposerProps = {
    dictationSessionKey: "s1",
    composerEnterBehavior: "enter",
    followUpMode: "steer",
    variant: "home",
    promptInput: "",
    onPromptInputChange() {},
    onSendMessage() {},
    onQueueMessage() {},
    onInterruptTurn() {},
    isStreaming: false,
    workspaces: [
      { id: "w1", label: "demo-repo", path: "D:/work/a/demo-repo", active: true, hasAgentsMd: false },
      { id: "w2", label: "demo-repo", path: "D:/work/b/demo-repo", active: false, hasAgentsMd: false },
      { id: "w3", label: "unique-app", path: "D:/work/unique-app", active: false, hasAgentsMd: false },
    ],
    activeWorkspace: { id: "w1", label: "demo-repo", path: "D:/work/a/demo-repo", active: true, hasAgentsMd: false },
    onSelectWorkspace() {},
    onClearWorkspace() {},
    onPickNewFolder() {},
    gitStatus: { isGitRepo: true, branch: "main", root: "D:/work/a/demo-repo", defaultBranch: "main", upstreamRef: null, commitsAhead: 0, clean: true, additions: 0, deletions: 0, filesChanged: 0, entries: [] },
    gitBranches: ["main", "feat/p09"],
    onSwitchBranch() {},
    onCreateBranch() {},
    useWorktree: false,
    onSetUseWorktree() {},
    permissionMode: "auto",
    onSelectPermissionMode() {},
    models: [],
    selectedModelId: "",
    defaultModelSelected: true,
    onSelectModel() {},
    reasoningEffort: "low",
    onSelectReasoningEffort() {},
    fastMode: true,
    onToggleFastMode() {},
    planMode: false,
    onTogglePlanMode() {},
    attachedFiles: [],
    onAttachFiles() {},
    onRemoveAttachedFile() {},
    workspaceFiles: ["src/App.tsx"],
    workspaceFileHits: [],
    skills: [{ id: "pdf", name: "pdf", description: "PDF 工具", path: "C:/skills/pdf/SKILL.md", dirPath: "C:/skills/pdf", installed: true, content: "" }],
  };

  // 4a. Home topology: UtilityBarSlot ABOVE card, NO bottom inline bar, NO yellow Fast pill, 此计算机, honest disabled Realtime Voice
  let clearCalls = 0;
  let pickFolderCalls = 0;
  const home = mountComponent("src/components/ComposerBox.tsx", "ComposerBox", {
    ...baseComposerProps,
    variant: "home",
    onClearWorkspace: () => clearCalls++,
    onPickNewFolder: () => pickFolderCalls++,
  });
  const homeChildren = home.tree().children;
  const topSlotIdx = homeChildren.findIndex((n) => n.props?.["data-testid"] === "composer-utility-bar-slot");
  const cardIdx = homeChildren.findIndex((n) => n.props?.className === "composer-inner-surface");
  const bottomInlineIdx = homeChildren.findIndex((n) => n.props?.["data-testid"] === "composer-utility-bar-inline");
  assert.ok(topSlotIdx >= 0 && cardIdx > topSlotIdx, "Home must render UtilityBarSlot ABOVE composer-inner-surface");
  assert.equal(bottomInlineIdx, -1, "Home must NOT render bottom inline UtilityBar");
  assert.equal(home.find((n) => n.props?.className?.includes("composer-mode-badge")), undefined, "Custom yellow ⚡ Fast pill must be completely removed");

  // Location chip = 此计算机 + hover clear button 不在项目中工作
  const envTrigger = home.find((n) => n.tag === "button" && n.props["aria-label"] === "位置");
  assert.equal(text(envTrigger), "此计算机");
  envTrigger.props.onClick();
  home.render();
  const remoteItem = home.find((n) => n.tag === "button" && text(n).includes("远程"));
  assert.ok(remoteItem && remoteItem.props.disabled === true && remoteItem.props.title === "未连接任何远程主机", "Remote location must be honestly disabled when no remote hosts exist");
  envTrigger.props.onClick();
  home.render();

  // Project clear button works
  const clearProjectBtn = home.find((n) => n.tag === "button" && n.props["aria-label"] === "不在项目中工作");
  assert.ok(clearProjectBtn, "Selected project exposes hover clear button 不在项目中工作");
  clearProjectBtn.props.onClick({ stopPropagation() {} });
  assert.equal(clearCalls, 1);

  // Project popover shows path ONLY on duplicate labels + 新建项目 footer
  const projectTrigger = home.find((n) => n.tag === "button" && n.props["data-composer-navigation-target"] === "workspace-project");
  projectTrigger.props.onClick();
  home.render();
  const projectMenu = home.find((n) => n.props?.id === "composer-project-menu");
  const menuText = text(projectMenu);
  assert.ok(menuText.includes("D:/work/a/demo-repo") && menuText.includes("D:/work/b/demo-repo"), "Duplicate project labels show path disambiguation");
  assert.ok(!menuText.includes("D:/work/unique-app"), "Unique project labels must NOT render cluttered path subtitle");
  assert.ok(menuText.includes("新建项目") && !menuText.includes("添加本地项目文件夹"), "Project menu uses official 新建项目 copy");

  // 0 projects click goes straight to onPickNewFolder()
  home.props.workspaces = [];
  home.props.activeWorkspace = null;
  home.render();
  const emptyProjectTrigger = home.find((n) => n.tag === "button" && n.props["data-composer-navigation-target"] === "workspace-project");
  emptyProjectTrigger.props.onClick();
  assert.equal(pickFolderCalls, 1, "0 projects click invokes onPickNewFolder directly");

  // Honest disabled Realtime Voice button when empty & idle
  const voiceBtn = home.find((n) => n.tag === "button" && n.props.className === "composer-voice-mode-btn");
  assert.ok(voiceBtn, "Empty idle composer renders Realtime Voice slot");
  assert.equal(voiceBtn.props.disabled, true);
  assert.equal(voiceBtn.props["aria-disabled"], "true");
  assert.equal(voiceBtn.props.title, "实时语音聊天暂不支持");
  assert.equal(voiceBtn.props.onClick, undefined, "Disabled Realtime Voice must NEVER bind fake dictation onClick");
  assert.equal(home.find((n) => n.tag === "textarea").props.placeholder, "随心输入");

  // Large paste converts to PastedTextChip and enables Send button
  let pastePrevented = false;
  const textarea = home.find((n) => n.tag === "textarea");
  textarea.props.onPaste({
    preventDefault() {
      pastePrevented = true;
    },
    clipboardData: {
      items: [],
      files: [],
      getData: (type) => (type === "text/plain" ? "x".repeat(5200) : ""),
    },
  });
  home.render();
  assert.equal(pastePrevented, true, "Large pasted text must convert into PastedTextChip");
  assert.ok(home.find((n) => n.props?.className === "send-action-btn" && n.props.disabled === false), "Pasted text chip activates Send button");

  // Clicking + opens unified ComposerAutocomplete (NO @电脑, NO recentThreads)
  const plusBtn = home.find((n) => n.tag === "button" && n.props["data-composer-navigation-target"] === "add-context");
  assert.equal(plusBtn.props["aria-label"], "添加文件等内容");
  plusBtn.props.onClick();
  home.render();
  const plusAutocomplete = home.find((n) => n.props?.mode === "plus");
  assert.ok(plusAutocomplete, "+ button opens unified ComposerAutocomplete in mode=plus");
  const plusTitles = plusAutocomplete.props.items.map((it) => it.title);
  assert.ok(plusTitles.includes("文件和文件夹") && plusTitles.includes("计划模式") && plusTitles.includes("绘图"));
  assert.ok(!plusTitles.some((t) => t.includes("@电脑") || t.includes("操控桌面应用")), "+ menu must NOT contain custom @电脑 wheel");
  const sketchItem = plusAutocomplete.props.items.find((it) => it.id === "ctx:sketch");
  assert.equal(sketchItem.disabled, true, "Unsupported 绘图 must be honestly disabled");

  // Typing $ opens dedicated skill popover
  textarea.props.onChange({ target: { value: "$pd", selectionStart: 3 } });
  home.render();
  const skillAutocomplete = home.find((n) => n.props?.mode === "skill");
  assert.ok(skillAutocomplete && skillAutocomplete.props.items.some((it) => it.id === "skill:pdf"), "$ trigger opens skills popover");

  // 4b. Thread topology: NO top slot above card, single clean card, frameless UtilityBar BELOW card with pure Chinese branch picker
  const thread = mountComponent("src/components/ComposerBox.tsx", "ComposerBox", {
    ...baseComposerProps,
    variant: "thread",
  });
  const threadChildren = thread.tree().children;
  const threadTopSlotIdx = threadChildren.findIndex((n) => n.props?.["data-testid"] === "composer-utility-bar-slot");
  const threadCardIdx = threadChildren.findIndex((n) => n.props?.className === "composer-inner-surface");
  const threadBottomInlineIdx = threadChildren.findIndex((n) => n.props?.["data-testid"] === "composer-utility-bar-inline");
  assert.equal(threadTopSlotIdx, -1, "Thread MUST NOT render top canopy box above card");
  assert.ok(threadCardIdx >= 0 && threadBottomInlineIdx > threadCardIdx, "Thread MUST render frameless ComposerUtilityBar BELOW composer-inner-surface");
  assert.equal(thread.find((n) => n.tag === "textarea").props.placeholder, "提出后续变更要求");

  // Thread branch switcher sits in bottom inline bar and uses pure Chinese "切换分支"
  const bottomBar = threadChildren[threadBottomInlineIdx];
  const branchBtn = all(bottomBar).find((n) => n.tag === "button" && n.props.title === "切换或新建 Git 分支");
  assert.ok(branchBtn, "Git branch selector must live inside bottom inline ComposerUtilityBar");
  branchBtn.props.onClick();
  thread.render();
  const branchMenuText = text(thread.find((n) => n.props?.id === "composer-branch-menu"));
  assert.ok(branchMenuText.includes("切换分支") && !branchMenuText.includes("Switch branch"), "Branch menu header must be pure Chinese 切换分支");

  // Streaming placeholder & Plan placeholder
  thread.props.isStreaming = true;
  thread.render();
  assert.equal(thread.find((n) => n.tag === "textarea").props.placeholder, "处理中…");
  assert.equal(thread.find((n) => n.props?.className === "stop-action-btn").props["aria-label"], "停止");
  thread.props.planMode = true;
  thread.render();
  assert.equal(thread.find((n) => n.tag === "textarea").props.placeholder, "描述你的任务以制定计划…");

  // CSS pixel geometry contract checks (`ComposerBox.css`)
  const boxCss = fs.readFileSync("src/components/ComposerBox.css", "utf8");
  assert.ok(boxCss.includes("max-width: 736px"), "ComposerBox.css max-width 736px");
  assert.ok(boxCss.includes("min-height: 98px"), "ComposerBox.css card min-height 98px");
  assert.ok(boxCss.includes("border-radius: 22px"), "ComposerBox.css card radius 22px");
  assert.ok(boxCss.includes("background: #363636"), "ComposerBox.css dark card bg #363636");
  assert.ok(boxCss.includes("inset 0 0 1px 0 rgba(255, 255, 255, 0.2)"), "ComposerBox.css dark inner hairline shadow");
  assert.ok(boxCss.includes("width: 278px"), "ComposerBox.css permission popover width 278px");
  assert.ok(boxCss.includes("width: 262px"), "ComposerBox.css location popover width 262px");
  assert.ok(boxCss.includes("width: 260px"), "ComposerBox.css project/branch popover width 260px");
  assert.ok(boxCss.includes("height: 28px"), "ComposerBox.css unified 28px footer controls");
  console.log("PASS 4/4: ComposerBox Home-above/Thread-below topology, official labels, disabled Realtime Voice, unified +/@/$, paste chips & pixel CSS");
}

console.log("\nALL P09 COMPOSER SHELL (TRACK I1 + I4) CHECKS PASSED!");
