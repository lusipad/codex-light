import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
import ts from "typescript";

const compile = (file) =>
  ts.transpileModule(fs.readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
  }).outputText;

function createMiniReactRuntime() {
  const instances = new Map();
  let currentPath = "";
  let cursor = 0;
  let scheduled = [];
  let changed = false;
  const listeners = new Map();
  const document = {
    activeElement: null,
    body: {},
    addEventListener(name, cb) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(cb);
    },
    removeEventListener(name, cb) {
      listeners.get(name)?.delete(cb);
    },
    dispatch(name, event) {
      for (const cb of [...(listeners.get(name) ?? [])]) cb(event);
    },
  };

  function getState(path) {
    if (!instances.has(path)) {
      instances.set(path, { slots: [], effects: [] });
    }
    return instances.get(path);
  }

  const react = {
    Fragment: Symbol.for("react.fragment"),
    createElement(type, props, ...children) {
      return {
        type,
        props: props || {},
        children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== true),
      };
    },
    useState(initial) {
      const state = getState(currentPath);
      const index = cursor++;
      if (!(index in state.slots)) {
        state.slots[index] = typeof initial === "function" ? initial() : initial;
      }
      const path = currentPath;
      return [
        state.slots[index],
        (value) => {
          const target = getState(path);
          const next = typeof value === "function" ? value(target.slots[index]) : value;
          if (!Object.is(next, target.slots[index])) changed = true;
          target.slots[index] = next;
        },
      ];
    },
    useRef(initial) {
      const state = getState(currentPath);
      const index = cursor++;
      if (!(index in state.slots)) state.slots[index] = { current: initial };
      return state.slots[index];
    },
    useEffect(callback, deps) {
      const state = getState(currentPath);
      const index = cursor++;
      const prev = state.effects[index];
      if (!prev || !deps || deps.some((v, i) => !Object.is(v, prev.deps[i]))) {
        const path = currentPath;
        scheduled.push(() => {
          prev?.cleanup?.();
          const target = instances.get(path);
          if (!target) return;
          target.effects[index] = { deps, cleanup: callback() };
        });
      }
    },
    useLayoutEffect(callback, deps) {
      return react.useEffect(callback, deps);
    },
    useCallback(fn, deps) {
      const state = getState(currentPath);
      const index = cursor++;
      const prev = state.slots[index];
      if (!prev || !deps || deps.some((v, i) => !Object.is(v, prev.deps[i]))) {
        state.slots[index] = { fn, deps };
      }
      return state.slots[index].fn;
    },
    useMemo(fn) {
      return fn();
    },
    useId() {
      return "id-mock";
    },
  };

  const mountedPaths = new Set();

  function expand(node, path = "root") {
    if (node == null || typeof node !== "object") return node;
    if (Array.isArray(node)) {
      return node.map((child, i) => expand(child, `${path}[${i}]`));
    }
    if (node.type === react.Fragment) {
      return {
        ...node,
        children: (node.children || []).map((child, i) => expand(child, `${path}.f${i}`)),
      };
    }
    if (typeof node.type === "function") {
      const fnName = node.type.name || "Component";
      const key = node.props?.key != null ? `:${node.props.key}` : "";
      const nextPath = `${path}/${fnName}${key}`;
      mountedPaths.add(nextPath);
      const prevPath = currentPath;
      const prevCursor = cursor;
      currentPath = nextPath;
      cursor = 0;
      const rendered = node.type({ ...node.props, children: node.children });
      currentPath = prevPath;
      cursor = prevCursor;
      return {
        type: fnName,
        isComponent: true,
        props: node.props,
        children: rendered == null ? [] : [expand(rendered, `${nextPath}>`)],
      };
    }
    return {
      ...node,
      children: (node.children || []).map((child, i) => expand(child, `${path}.${i}`)),
    };
  }

  function renderTree(elementFactory) {
    let tree = null;
    let passes = 0;
    do {
      assert.ok(passes++ < 25, "render loop exceeded 25 passes");
      changed = false;
      mountedPaths.clear();
      tree = expand(elementFactory());
      // Clean up unmounted component instances BEFORE running mount effects (matching React commit order)
      for (const existingPath of [...instances.keys()]) {
        if (!mountedPaths.has(existingPath)) {
          const inst = instances.get(existingPath);
          inst.effects.forEach((e) => e?.cleanup?.());
          instances.delete(existingPath);
        }
      }
      // Wire refs to lightweight mock DOM elements
      attachMockElements(tree);
      scheduled.splice(0).forEach((fn) => fn());
    } while (changed);
    return tree;
  }

  let focusedLabel = "";
  const modal = { open: false, showModal() { this.open = true; }, close() { this.open = false; } };
  const nodeToElement = new WeakMap();

  function attachMockElements(root) {
    const buildElement = (node) => {
      if (!node || typeof node !== "object") return null;
      if (node.type === "dialog") {
        if (node.props?.ref) node.props.ref.current = modal;
        return modal;
      }
      const label = node.props?.["aria-label"] || flattenText(node).trim() || String(node.type);
      const element = {
        isConnected: true,
        attrs: { ...(node.props || {}) },
        setAttribute(k, v) {
          this.attrs[k] = v;
        },
        getAttribute(k) {
          return this.attrs[k] ?? null;
        },
        getBoundingClientRect() {
          return { top: 40, bottom: 68, left: 1000, right: 1028, width: 28, height: 28 };
        },
        focus() {
          focusedLabel = label;
          document.activeElement = this;
        },
        contains(target) {
          if (target === this) return true;
          return allNodes(node).some((child) => nodeToElement.get(child) === target);
        },
        closest() {
          return null;
        },
        querySelector(sel) {
          if (sel === "dialog[open]") return modal.open ? modal : null;
          if (sel === ".thread-actions-trigger") {
            const btn = allNodes(node).find(
              (n) => n.type === "button" && String(n.props?.className || "").includes("thread-actions-trigger")
            );
            return btn ? nodeToElement.get(btn) ?? null : null;
          }
          return this.querySelectorAll(sel)[0] ?? null;
        },
        querySelectorAll(sel) {
          if (sel.includes("button:not(:disabled)")) {
            return allNodes(node)
              .filter((n) => n.type === "button" && !n.props?.disabled)
              .map((n) => nodeToElement.get(n))
              .filter(Boolean);
          }
          return [];
        },
      };
      nodeToElement.set(node, element);
      for (const child of node.children || []) buildElement(child);
      if (node.props?.ref) node.props.ref.current = element;
      return element;
    };
    buildElement(root);
  }

  function unmountAll() {
    for (const inst of instances.values()) {
      inst.effects.forEach((e) => e?.cleanup?.());
    }
    instances.clear();
  }

  return {
    react,
    document,
    listeners,
    modal,
    renderTree,
    unmountAll,
    nodeToElement,
    get focusedLabel() {
      return focusedLabel;
    },
    resetFocus() {
      focusedLabel = "";
      document.activeElement = null;
    },
  };
}

function allNodes(node) {
  if (!node || typeof node !== "object") return [];
  return [node, ...(node.children || []).flatMap(allNodes)];
}

function flattenText(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  return (node.children || []).map(flattenText).join("");
}

function loadComponents(rt, invoke) {
  const cache = new Map();
  const load = (file, extra = {}) => {
    if (cache.has(file)) return cache.get(file);
    const exports = {};
    cache.set(file, exports);
    const requireFn = (name) => {
      if (name === "react") return rt.react;
      if (name === "react-dom") return { createPortal: (node) => node };
      if (name === "lucide-react") return new Proxy({}, { get: (_, key) => String(key) });
      if (name.endsWith(".css")) return {};
      if (name in extra) return extra[name];
      throw new Error(`Unexpected import ${name} from ${file}`);
    };
    vm.runInNewContext(compile(file), {
      exports,
      module: { exports },
      require: requireFn,
      React: rt.react,
      document: rt.document,
      window: {
        innerWidth: 1280,
        innerHeight: 860,
        addEventListener() {},
        removeEventListener() {},
        requestAnimationFrame: (cb) => { cb(); return 1; },
        cancelAnimationFrame() {},
      },
      HTMLElement: Object,
      crypto: webcrypto,
    });
    return exports;
  };

  const icons = load("src/components/Icons.tsx");
  const envModel = load("src/environmentActions.ts", { "./bridge": { tauriInvoke: invoke } });
  const localEnv = load("src/localEnvironments.ts", { "./bridge": { tauriInvoke: invoke } });
  const shortcuts = load("src/shortcuts.ts");
  const envActions = load("src/components/EnvironmentActions.tsx", {
    "../environmentActions": envModel,
    "../localEnvironments": localEnv,
    "../shortcuts": shortcuts,
  });
  const threadActionsMenu = load("src/components/ThreadActionsMenu.tsx", {
    "./Icons": icons,
  });
  const subagents = {
    sortSubagentRowsByRecency: (rows) => [...rows],
  };
  const subagentAvatar = load("src/components/SubagentAvatar.tsx");
  const projectSourcesPopover = load("src/components/ProjectSourcesPopover.tsx", {
    "./Icons": icons,
    "./EnvironmentActions": envActions,
    "../subagents": subagents,
    "./SubagentAvatar": subagentAvatar,
    "../sideChatProtocol": {},
  });
  const threadHeaderToolbar = load("src/components/ThreadHeaderToolbar.tsx", {
    "./Icons": icons,
    "./EnvironmentActions": envActions,
    "./ProjectSourcesPopover": projectSourcesPopover,
    "./ThreadActionsMenu": threadActionsMenu,
    "../subagents": subagents,
    "../sideChatProtocol": {},
  });
  return {
    icons,
    envActions,
    threadActionsMenu,
    projectSourcesPopover,
    threadHeaderToolbar,
  };
}

function createEnvFixture() {
  const snapshot = {
    cwd: "C:/repo",
    workspaceRoot: "C:/repo",
    path: "C:/repo/.codex/environments/environment.toml",
    fileName: "environment.toml",
    exists: true,
    content: "rev-1",
    expectedContent: "rev-1",
    schemaError: null,
    environment: {
      version: 1,
      name: "本地开发",
      setup: { script: "", darwin: null, linux: null, win32: null },
      cleanup: null,
      actions: [
        { name: "First", command: "npm test", platform: null, icon: "run" },
        { name: "Second", command: "npm run dev", platform: "win32", icon: "test" },
      ],
    },
  };
  let recent = ["Second"];
  let selection = { configPath: snapshot.path, explicit: true };
  const calls = [];
  const runtime = () => ({
    list: { environments: [snapshot], defaultPath: snapshot.path, nextFileName: "environment-2.toml" },
    selected: selection.configPath ? snapshot : null,
    selection,
    isWorktree: false,
    platform: "win32",
  });
  const invoke = async (method, args) => {
    calls.push([method, args]);
    if (method === "local_environment_runtime") return runtime();
    if (method === "local_environment_runtime_select") {
      selection = { configPath: args.configPath, explicit: true };
      return runtime();
    }
    if (method === "local_environment_recent_actions_get") return recent;
    if (method === "local_environment_record_action") {
      const name = snapshot.environment.actions[args.index].name;
      recent = [name, ...recent.filter((v) => v !== name)];
      return recent;
    }
    if (method === "local_environment_read_config") return structuredClone(snapshot);
    throw new Error(`Unexpected invoke: ${method}`);
  };
  return { snapshot, calls, invoke };
}

const flush = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};

// ── PH01: Official 26.1120 Icons ──
{
  const rt = createMiniReactRuntime();
  const { icons } = loadComponents(rt, async () => null);

  assert.equal(typeof icons.SummaryListCircleIcon, "function");
  assert.equal(typeof icons.WorkspaceSplitToggleIcon, "function");
  // Existing icons preserved
  for (const name of ["EllipsisIcon", "ShareIcon", "BottomPanelIcon", "SlidersIcon", "DiffIcon"]) {
    assert.equal(typeof icons[name], "function", `Existing icon ${name} must stay exported`);
  }

  const summarySvg = icons.SummaryListCircleIcon({});
  assert.equal(summarySvg.type, "svg");
  assert.equal(summarySvg.props.width, 16);
  assert.equal(summarySvg.props.height, 16);
  assert.equal(summarySvg.props.viewBox, "0 0 20 20");
  assert.equal(summarySvg.props["aria-hidden"], "true");
  assert.equal(allNodes(summarySvg).filter((n) => n.type === "path").length, 4);

  const splitClosed = icons.WorkspaceSplitToggleIcon({ open: false });
  assert.equal(splitClosed.props.width, 16);
  assert.equal(splitClosed.props.height, 16);
  assert.equal(splitClosed.props.viewBox, "0 0 16 16");
  assert.equal(allNodes(splitClosed).find((n) => n.type === "g")?.props.transform, "rotate(180 8 8)");
  assert.equal(allNodes(splitClosed).filter((n) => n.type === "path").length, 2, "closed uses sidebar-hidden-light-16");

  const splitOpen = icons.WorkspaceSplitToggleIcon({ open: true });
  assert.equal(allNodes(splitOpen).filter((n) => n.type === "path").length, 1, "open uses sidebar-light-16");
  console.log("PASS PH01: Official 26.1120 SummaryListCircleIcon & WorkspaceSplitToggleIcon specs verified");
}

// ── PH02 & PH03: Exact Official Order, Single `…`, Optional Share & Bottom Panel, Zero Forbidden Elements ──
{
  const rt = createMiniReactRuntime();
  const fixture = createEnvFixture();
  const { threadHeaderToolbar } = loadComponents(rt, fixture.invoke);
  const { ThreadHeaderToolbar } = threadHeaderToolbar;

  const events = [];
  let registeredRunner = null;
  const baseProps = {
    route: "thread",
    activeThreadId: "thread-1",
    threadMenuItems: [{ id: "rename", label: "重命名" }, { id: "archive", label: "归档" }],
    onThreadMenuAction: (id) => events.push(["menu", id]),
    shareAvailable: false,
    onShare: () => events.push(["share"]),
    workspaceName: "codex-desktop-native",
    workspacePath: "C:/repo",
    onOpenChanges: () => events.push(["changes"]),
    onOpenSourcesHub: () => events.push(["sources"]),
    onOpenWorkspaces: () => events.push(["workspaces"]),
    environmentActions: {
      cwd: "C:/repo",
      conversationId: "thread-1",
      connectionIdentity: "conn-1",
      onRun: async (req) => { events.push(["env-run", req]); },
      onOpenSettings: (target) => events.push(["env-settings", target]),
      onRegisterRun: (fn) => { registeredRunner = fn; },
    },
    showBottomPanelToggle: false,
    bottomPanelVisible: false,
    onToggleBottomPanel: () => events.push(["bottom-panel"]),
    showRightDrawer: false,
    onToggleRightDrawer: () => events.push(["right-drawer"]),
  };

  let props = { ...baseProps };
  let tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));
  await flush();
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));

  const actionNodes = allNodes(tree).filter((n) => n.props?.["data-header-action"]);
  assert.deepEqual(
    actionNodes.map((n) => n.props["data-header-action"]),
    ["more", "summary", "workspace-tabs"],
    "Default thread toolbar order must be [...] -> [摘要] -> [显示标签页]"
  );

  // Single `…` button only — zero duplicate `…` from EnvironmentActions!
  const headerButtons = allNodes(tree).filter((n) => n.type === "button");
  assert.equal(headerButtons.length, 3, "Default thread toolbar has exactly 3 buttons");
  assert.deepEqual(
    headerButtons.map((b) => b.props["aria-label"]),
    ["聊天操作", "摘要", "显示标签页"],
    "Exact Official 26.1120 zh-CN aria-labels"
  );
  // Tooltip on more button synced to "更多" while aria-label remains "聊天操作"
  const moreSlot = allNodes(tree).find((n) => n.props?.["data-header-action"] === "more");
  assert.equal(moreSlot.props.title, "更多");
  assert.equal(moreSlot.props["data-tooltip"], "更多");
  const moreBtnEl = rt.nodeToElement.get(headerButtons[0]);
  assert.equal(moreBtnEl.getAttribute("title"), "更多", "Native button title synced to 更多");

  // Every header button uses uniform 28x28 class and 16x16 icon
  for (const btn of headerButtons) {
    assert.match(btn.props.className, /\bthread-header-tool-btn\b/, "Uniform toolbar button class required");
    const svg = allNodes(btn).find((n) => n.type === "svg");
    assert.ok(svg, "Each toolbar button must render an icon svg");
    assert.equal(svg.props.width, 16);
    assert.equal(svg.props.height, 16);
  }

  // Zero forbidden legacy elements
  assert.equal(allNodes(tree).some((n) => String(n.props?.className || "").includes("header-action-divider")), false, "No | divider");
  assert.equal(allNodes(tree).some((n) => String(n.props?.className || "").includes("new-tab-trigger")), false, "No standalone [+]");
  assert.equal(allNodes(tree).some((n) => String(n.props?.className || "").includes("token-meter-trigger")), false, "No header 59% pill");
  assert.equal(allNodes(tree).some((n) => n.type === "SlidersIcon"), false, "No SlidersIcon in header");
  assert.equal(allNodes(tree).some((n) => n.type === "SummaryListCircleIcon"), true, "Summary button uses SummaryListCircleIcon");
  assert.equal(allNodes(tree).some((n) => n.type === "WorkspaceSplitToggleIcon"), true, "Right toggle uses WorkspaceSplitToggleIcon");

  // Headless EnvironmentActions shortcut runner works with ZERO header buttons!
  assert.equal(typeof registeredRunner, "function", "Headless EnvironmentActions must keep shortcut runner registered");
  assert.equal(registeredRunner(0), true, "Ctrl+Shift+D shortcut runner executes while Summary popover is closed");
  await flush();
  assert.equal(events.filter((e) => e[0] === "env-run").length, 1);

  // PH03: Enable shareAvailable + opt-in bottom panel + open right drawer
  props = {
    ...baseProps,
    shareAvailable: true,
    showBottomPanelToggle: true,
    bottomPanelVisible: true,
    bottomPanelShortcutHint: "Ctrl+J",
    showRightDrawer: true,
  };
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));
  const fullActions = allNodes(tree).filter((n) => n.props?.["data-header-action"]);
  assert.deepEqual(
    fullActions.map((n) => n.props["data-header-action"]),
    ["more", "share", "summary", "bottom-panel", "workspace-tabs"],
    "Full optional order must keep workspace-tabs rightmost"
  );
  const fullButtons = allNodes(tree).filter((n) => n.type === "button");
  assert.deepEqual(
    fullButtons.map((b) => b.props["aria-label"]),
    ["聊天操作", "分享", "摘要", "显示/隐藏底部面板", "隐藏标签页"]
  );
  assert.equal(fullButtons[1].props.title, "分享");
  assert.equal(fullButtons[3].props["aria-pressed"], true);
  assert.equal(fullButtons[3].props.title, "显示/隐藏底部面板 · Ctrl+J");
  assert.equal(fullButtons[4].props["aria-pressed"], true);
  assert.equal(fullButtons[4].props.title, "隐藏标签页");
  assert.match(fullButtons[3].props.className, /\bthread-header-tool-btn\b/, "Bottom panel toggle uses uniform 28x28 toolbar button class");

  fullButtons[1].props.onClick();
  fullButtons[3].props.onClick();
  fullButtons[4].props.onClick();
  assert.deepEqual(
    events.filter((e) => ["share", "bottom-panel", "right-drawer"].includes(e[0])).map((e) => e[0]),
    ["share", "bottom-panel", "right-drawer"]
  );

  // Without an active thread on thread route, `[…]` and `[分享]` stay hidden
  props = { ...baseProps, activeThreadId: null, shareAvailable: true };
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));
  assert.deepEqual(
    allNodes(tree).filter((n) => n.props?.["data-header-action"]).map((n) => n.props["data-header-action"]),
    ["summary", "workspace-tabs"],
    "Without activeThreadId, [...] and [分享] are hidden"
  );

  // Caller-supplied `moreActionsSlot` renders cleanly in slot 1 (Phase 2 App.tsx AST wiring compatibility)
  props = {
    ...baseProps,
    threadMenuItems: undefined,
    onThreadMenuAction: undefined,
    moreActionsSlot: rt.react.createElement(
      "button",
      { type: "button", className: `thread-actions-trigger ${threadHeaderToolbar.THREAD_HEADER_MORE_BUTTON_CLASS}`, "aria-label": "聊天操作" },
      "…"
    ),
  };
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));
  assert.deepEqual(
    allNodes(tree).filter((n) => n.props?.["data-header-action"]).map((n) => n.props["data-header-action"]),
    ["more", "summary", "workspace-tabs"]
  );
  const slottedMoreBtn = allNodes(tree).find((n) => n.type === "button" && n.props["aria-label"] === "聊天操作");
  assert.equal(rt.nodeToElement.get(slottedMoreBtn).getAttribute("title"), "更多");

  // PH04: Home route compatibility (P01 parity)
  props = { ...baseProps, route: "home", activeThreadId: null };
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));
  assert.deepEqual(
    allNodes(tree).filter((n) => n.props?.["data-header-action"]).map((n) => n.props["data-header-action"]),
    ["workspace-tabs"],
    "Home route shows only workspace toggle (no ..., share, summary, or [+])"
  );
  assert.equal(typeof registeredRunner, "function", "Home route keeps headless EnvironmentActions shortcut active");

  props = { ...baseProps, route: "home", activeThreadId: null, showWorkspaceToggleOnHome: false };
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));
  assert.equal(allNodes(tree).filter((n) => n.type === "button").length, 0);

  // PH05: Embedded EnvironmentActions inside Summary Popover + Escape Focus Return
  props = { ...baseProps, route: "thread", activeThreadId: "thread-1" };
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));
  await flush();
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));

  const summaryBtn = allNodes(tree).find((n) => n.type === "button" && n.props["aria-label"] === "摘要");
  assert.equal(summaryBtn.props["aria-expanded"], false);
  summaryBtn.props.onClick();
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));
  await flush();
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));

  const dialog = allNodes(tree).find((n) => n.props?.role === "dialog" && n.props["aria-label"] === "摘要");
  assert.ok(dialog, "Summary popover dialog opens with aria-label=摘要");
  assert.ok(
    allNodes(dialog).some((n) => n.type === "button" && flattenText(n).includes("更改")),
    "Summary popover uses Official 26.1120 zh-CN label 更改"
  );
  const embeddedEnv = allNodes(dialog).find((n) => n.props?.["data-environment-actions-mode"] === "embedded");
  assert.ok(embeddedEnv, "EnvironmentActions renders embedded inside Summary popover");
  // Still only ONE top-level `…` ("聊天操作") in the header!
  assert.equal(
    allNodes(tree).filter((n) => n.type === "button" && n.props["aria-label"] === "聊天操作").length,
    1,
    "Header still has only 1 chat-actions ellipsis button when Summary popover is open"
  );
  assert.equal(
    allNodes(tree).filter((n) => n.type === "button" && n.props["aria-label"] === "操作").length,
    0,
    "Embedded EnvironmentActions must NOT render standalone '操作' header ellipsis button"
  );

  // Expand embedded `环境` menu inside Summary popover
  const envTrigger = allNodes(embeddedEnv).find((n) => n.type === "button" && n.props["aria-label"] === "环境");
  assert.ok(envTrigger, "Embedded EnvironmentActions exposes '环境' trigger");
  assert.ok(flattenText(envTrigger).includes("本地开发"), "Shows active environment name inside Summary popover");
  envTrigger.props.onClick();
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));

  const envMenu = allNodes(tree).find((n) => n.props?.role === "menu" && n.props["aria-label"] === "环境");
  assert.ok(envMenu, "Embedded environment menu expands inside Summary popover");
  assert.deepEqual(
    allNodes(envMenu).filter((n) => n.props?.["data-environment-action-index"] !== undefined).map((n) => n.props["data-environment-action-index"]),
    [0, 1],
    "Embedded menu lists sorted environment actions"
  );

  // Escape inside embedded `环境` menu closes ONLY submenu and keeps Summary popover open
  let escapedDefault = false;
  envMenu.props.onKeyDown({
    key: "Escape",
    nativeEvent: {},
    preventDefault() { escapedDefault = true; },
    stopPropagation() {},
  });
  rt.document.dispatch("keydown", {
    key: "Escape",
    defaultPrevented: escapedDefault,
    isComposing: false,
    preventDefault() {},
    stopPropagation() {},
  });
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));
  assert.equal(escapedDefault, true);
  assert.equal(allNodes(tree).some((n) => n.props?.role === "menu" && n.props["aria-label"] === "环境"), false, "Submenu closed on first Escape");
  assert.equal(allNodes(tree).some((n) => n.props?.role === "dialog" && n.props["aria-label"] === "摘要"), true, "Summary popover stays open after submenu Escape");

  // IME composing Escape does NOT close Summary popover
  rt.document.dispatch("keydown", {
    key: "Escape",
    defaultPrevented: false,
    isComposing: true,
    preventDefault() {},
    stopPropagation() {},
  });
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));
  assert.equal(allNodes(tree).some((n) => n.props?.role === "dialog" && n.props["aria-label"] === "摘要"), true, "IME Escape must not close Summary popover");

  // Second Escape closes Summary popover and restores focus to `摘要` button
  rt.resetFocus();
  rt.document.dispatch("keydown", {
    key: "Escape",
    defaultPrevented: false,
    isComposing: false,
    preventDefault() {},
    stopPropagation() {},
  });
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));
  assert.equal(allNodes(tree).some((n) => n.props?.role === "dialog" && n.props["aria-label"] === "摘要"), false, "Second Escape closes Summary popover");
  assert.equal(rt.focusedLabel, "摘要", "Escape restores focus to Summary trigger button");

  // Re-open Summary popover and run primary embedded action -> runs IPC and closes Summary popover
  allNodes(tree).find((n) => n.type === "button" && n.props["aria-label"] === "摘要").props.onClick();
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));
  await flush();
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));
  const quickRunBtn = allNodes(tree).find((n) => n.type === "button" && n.props["aria-label"]?.startsWith("运行："));
  assert.ok(quickRunBtn, "Embedded primary quick-run button is available inside Summary popover");
  quickRunBtn.props.onClick();
  await flush();
  tree = rt.renderTree(() => rt.react.createElement(ThreadHeaderToolbar, props));
  assert.equal(events.filter((e) => e[0] === "env-run").length, 2);
  assert.equal(allNodes(tree).some((n) => n.props?.role === "dialog" && n.props["aria-label"] === "摘要"), false, "Running an embedded action closes Summary popover after recording");

  rt.unmountAll();
  console.log("PASS PH02–PH05: button order, single …, optional share/bottom-panel, Home parity, embedded EnvironmentActions & Escape focus return");
}

// ── PH06: CSS Geometry, Dual-Theme Tokens & Composer Context Usage Specs ──
{
  const toolbarCss = fs.readFileSync("src/components/ThreadHeaderToolbar.css", "utf8");
  assert.match(toolbarCss, /--thread-header-toolbar-height:\s*46px/);
  assert.match(toolbarCss, /--thread-header-btn-size:\s*28px/);
  assert.match(toolbarCss, /--thread-header-icon-size:\s*16px/);
  assert.match(toolbarCss, /--thread-header-action-gap:\s*6px/);
  assert.match(toolbarCss, /border-radius:\s*9999px/);
  assert.match(toolbarCss, /\[data-theme="light"\]/);
  assert.match(toolbarCss, /:focus:not\(:focus-visible\)\s*\{\s*outline:\s*none;/);
  assert.match(toolbarCss, /:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--accent-blue\)/);

  const popoverCss = fs.readFileSync("src/components/ProjectSourcesPopover.css", "utf8");
  assert.match(popoverCss, /background:\s*var\(--bg-primary\)/);
  assert.doesNotMatch(popoverCss, /#212121/, "Summary popover must use theme tokens rather than hardcoded dark hex");
  assert.match(popoverCss, /\.environment-actions--embedded/);
  assert.match(popoverCss, /\.environment-actions-menu--embedded/);

  const tokenCss = fs.readFileSync("src/components/TokenUsageMeter.css", "utf8");
  assert.match(tokenCss, /\.composer-context-usage\s*\{[^}]*width:\s*20px/s);
  assert.match(tokenCss, /\.composer-context-tooltip\s*\{[^}]*bottom:\s*calc\(100% \+ 6px\)/s);
  assert.match(tokenCss, /\.composer-context-tooltip\s*\{[^}]*width:\s*152px/s);
  console.log("PASS PH06: 46px/28x28px/16px/6px CSS tokens, dual-theme Summary popover, and ComposerContextUsage styling verified");
}

// ── PH07: ThreadActionsMenu Dual-Theme CSS & Windows `Ctrl` Shortcut Hint Formatting ──
{
  const rt = createMiniReactRuntime();
  const { threadActionsMenu } = loadComponents(rt, async () => null);
  const { ThreadActionsMenu, formatMenuShortcutHint } = threadActionsMenu;

  assert.equal(formatMenuShortcutHint("CmdOrCtrl+Alt+R", "Win32"), "Ctrl+Alt+R");
  assert.equal(formatMenuShortcutHint("CmdOrCtrl+Alt+P", "Win32"), "Ctrl+Alt+P");
  assert.equal(formatMenuShortcutHint("CmdOrCtrl+Alt+S", "Win32"), "Ctrl+Alt+S");
  assert.equal(formatMenuShortcutHint("CmdOrCtrl+Shift+A", "Win32"), "Ctrl+Shift+A");
  assert.equal(formatMenuShortcutHint("Control+`", "Win32"), "Ctrl+`");
  assert.equal(formatMenuShortcutHint("CmdOrCtrl+K / CmdOrCtrl+Shift+P", "Win32"), "Ctrl+K / Ctrl+Shift+P");
  assert.equal(formatMenuShortcutHint("CmdOrCtrl+Alt+R", "MacIntel"), "Cmd+Alt+R");

  const menuProps = {
    triggerAriaLabel: "聊天操作",
    items: [
      { id: "rename", label: "重命名", hint: "CmdOrCtrl+Alt+R" },
      { id: "pin", label: "置顶", hint: "CmdOrCtrl+Alt+P" },
      { id: "side_chat", label: "新建侧边聊天", hint: "CmdOrCtrl+Alt+S" },
      { id: "archive", label: "归档", hint: "CmdOrCtrl+Shift+A" },
    ],
    onSelect: () => {},
  };
  let tree = rt.renderTree(() => rt.react.createElement(ThreadActionsMenu, menuProps));
  const trigger = allNodes(tree).find((n) => n.type === "button" && n.props["aria-label"] === "聊天操作");
  assert.ok(trigger);
  trigger.props.onClick();
  tree = rt.renderTree(() => rt.react.createElement(ThreadActionsMenu, menuProps));

  const hints = allNodes(tree)
    .filter((n) => n.props?.className === "thread-actions-item-hint")
    .map((n) => flattenText(n));
  assert.deepEqual(hints, ["Ctrl+Alt+R", "Ctrl+Alt+P", "Ctrl+Alt+S", "Ctrl+Shift+A"]);
  assert.equal(flattenText(tree).includes("CmdOrCtrl"), false, "Rendered menu must never leak raw CmdOrCtrl");
  const itemButtons = allNodes(tree).filter((n) => n.type === "button" && n.props.role === "menuitem");
  assert.deepEqual(
    itemButtons.map((b) => b.props.title),
    ["Ctrl+Alt+R", "Ctrl+Alt+P", "Ctrl+Alt+S", "Ctrl+Shift+A"]
  );
  rt.unmountAll();

  const menuCss = fs.readFileSync("src/components/ThreadActionsMenu.css", "utf8");
  assert.match(menuCss, /\.thread-actions-menu\s*\{[^}]*background:\s*var\(--bg-primary\)/s);
  assert.match(menuCss, /\.thread-actions-submenu\s*\{[^}]*background:\s*var\(--bg-primary\)/s);
  assert.match(menuCss, /\.thread-actions-item\s*\{[^}]*color:\s*var\(--text-primary\)/s);
  assert.match(menuCss, /\.thread-actions-item:hover:not\(:disabled\)[^{]*\{[^}]*background:\s*var\(--bg-hover\)/s);
  assert.doesNotMatch(menuCss, /#212121|#242424|#e5e5e5|#ffffff/i, "ThreadActionsMenu.css must use theme tokens for light & dark mode parity");
  console.log("PASS PH07: ThreadActionsMenu dual-theme CSS tokens and Windows Ctrl shortcut hint formatting verified");
}
