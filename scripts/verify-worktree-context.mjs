import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { mountProjectContext } from "./verify-new-thread-project-context.mjs";

const appSource = fs.readFileSync("src/App.tsx", "utf8");
const settingsSource = fs.readFileSync("src/components/SettingsView.tsx", "utf8");
const navRailSource = fs.readFileSync("src/components/NavigationRail.tsx", "utf8");
const inventorySource = fs.readFileSync("src/components/WorktreeInventory.tsx", "utf8");

const app = ts.createSourceFile("App.tsx", appSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const settings = ts.createSourceFile("SettingsView.tsx", settingsSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

let newChatHandler, settingsViewProps, sendGuard, hasStandaloneWorktreesView = false;
function visitApp(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(app) === "handleNewChatInWorktree") {
    newChatHandler = node.initializer;
  }
  if (
    (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) &&
    node.tagName.getText(app) === "WorktreesView"
  ) {
    hasStandaloneWorktreesView = true;
  }
  if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(app) === "SettingsView") {
    settingsViewProps = Object.fromEntries(
      node.attributes.properties
        .filter(ts.isJsxAttribute)
        .map(attr => [attr.name.getText(app), attr.initializer?.expression])
    );
  }
  if (ts.isIfStatement(node) && node.expression.getText(app) === "!currentThreadId && useWorktree && targetCwd") {
    sendGuard = node.expression;
  }
  ts.forEachChild(node, visitApp);
}
visitApp(app);

let inventoryProps, storageProps;
function visitSettings(node) {
  if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(settings) === "WorktreeInventory") {
    inventoryProps = Object.fromEntries(
      node.attributes.properties
        .filter(ts.isJsxAttribute)
        .map(attr => [attr.name.getText(settings), attr.initializer?.expression])
    );
  }
  if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(settings) === "StorageSettings") {
    storageProps = Object.fromEntries(
      node.attributes.properties
        .filter(ts.isJsxAttribute)
        .map(attr => [attr.name.getText(settings), attr.initializer?.expression])
    );
  }
  ts.forEachChild(node, visitSettings);
}
visitSettings(settings);

assert.ok(newChatHandler, "App.tsx must define handleNewChatInWorktree");
assert.ok(settingsViewProps?.onNewChatInWorktree, "App.tsx must pass onNewChatInWorktree to SettingsView");
assert.equal(
  settingsViewProps.onNewChatInWorktree.getText(app),
  "handleNewChatInWorktree",
  "SettingsView onNewChatInWorktree must wire directly to handleNewChatInWorktree"
);
assert.ok(sendGuard, "App.tsx must guard first-send worktree creation with !currentThreadId && useWorktree && targetCwd");
assert.ok(inventoryProps, "SettingsView.tsx must mount WorktreeInventory");
assert.ok(storageProps?.onOpenWorktreesSettings, "SettingsView.tsx must wire StorageSettings onOpenWorktreesSettings");

const execute = (text, context) =>
  vm.runInNewContext(
    ts.transpileModule(text, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
    }).outputText,
    context
  );
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};
const flush = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};

// WC01: Starting a new chat from an existing managed worktree registers it without activating,
// disables useWorktree (no nested worktree creation), and sends in the selected existing directory.
{
  let enabled = true, cwd;
  const entryCalls = [], toasts = [];
  await execute(`(${newChatHandler.getText(app)})("W")`, {
    navigationRequestRef: { current: 0 },
    tauriInvoke: async (method, args) => {
      entryCalls.push([method, args]);
      return [{ path: args.path, active: false }];
    },
    setWorkspaces: value => { assert.equal(value[0].path, "W"); },
    setUseWorktree: value => { enabled = value; },
    startNewThread: value => { cwd = value; },
    showAppToast: (text, type) => { toasts.push([text, type]); },
  });
  assert.equal(entryCalls[0][0], "workspace_add");
  assert.equal(entryCalls[0][1].path, "W");
  assert.equal(entryCalls[0][1].setActive, false, "WC01: registration must not activate before navigation is rechecked");
  assert.equal(enabled, false, "WC01: existing worktree must explicitly turn off useWorktree");
  assert.equal(cwd, "W");
  assert.equal(
    execute(sendGuard.getText(app), { currentThreadId: null, useWorktree: enabled, targetCwd: cwd }),
    false,
    "WC01: existing worktree must not enter worktree creation on first send"
  );
  const sending = mountProjectContext({
    workspace: cwd,
    worktree: enabled,
    membership: {
      selectedProjectId: null,
      localProjects: [],
      threadProjectAssignments: {},
      projectlessThreadIds: [],
      workspaceProjectAssignments: {},
    },
  });
  await sending.send();
  assert.equal(sending.calls.some(call => call[0] === "git_worktree_create"), false);
  assert.equal(
    sending.calls.find(call => call[0] === "thread/start")?.[1].cwd,
    "W",
    "WC01: production send uses selected existing directory"
  );
  assert.ok(toasts.length === 1 && toasts[0][1] === "info");
}

// WC01b: Late workspace_add completion and failures must not hijack newer navigation.
{
  const navigationRequestRef = { current: 0 }, pending = deferred(), opened = [], notices = [];
  const context = {
    navigationRequestRef,
    tauriInvoke: () => pending.promise,
    setWorkspaces: value => opened.push(value),
    setUseWorktree: () => opened.push("useWorktree"),
    startNewThread: value => opened.push(value),
    showAppToast: text => notices.push(text),
  };
  const entry = execute(`(${newChatHandler.getText(app)})`, context);
  const opening = entry("W");
  ++navigationRequestRef.current;
  pending.resolve([{ path: "W" }]);
  await opening;
  assert.equal(opened.length, 0, "WC01: late registration must not navigate away from newer selection");

  context.tauriInvoke = async () => { throw Error("registration denied"); };
  await entry("W");
  assert.equal(opened.length, 0);
  assert.ok(notices.at(-1).includes("registration denied"), "WC01: registration failure preserves current view");
}

// WC02: SettingsView wires WorktreeInventory thread jump, new-chat callback, scope key and Storage jump.
{
  let selected;
  execute(`(${inventoryProps.onOpenThread.getText(settings)})("thread-W")`, {
    archiveViewProps: { onSelectThread: id => { selected = id; } },
  });
  assert.equal(selected, "thread-W", "WC02: bound chat must use complete selector");

  const keyA = execute(inventoryProps.key.getText(settings), { connectionIdentity: "c1", accountIdentity: "a1" });
  const keyB = execute(inventoryProps.key.getText(settings), { connectionIdentity: "c1", accountIdentity: "a2" });
  const keyC = execute(inventoryProps.key.getText(settings), { connectionIdentity: "c2", accountIdentity: "a1" });
  assert.notEqual(keyA, keyB, "WC02: account switch isolates WorktreeInventory mount");
  assert.notEqual(keyA, keyC, "WC02: connection switch isolates WorktreeInventory mount");

  let nextSection = null;
  execute(`(${storageProps.onOpenWorktreesSettings.getText(settings)})()`, {
    setActiveSection: slug => { nextSection = slug; },
  });
  assert.equal(nextSection, "worktrees", "WC02: Storage 管理工作树 jumps to Settings -> worktrees");
}

// WC03: Production WorktreeInventory unmount and late response isolation + direct new-chat/open-thread dispatch.
{
  function mountInventory(callbacks = {}) {
    const slots = [], effects = [], requests = [];
    let cursor = 0, mounted = true, tree;
    const react = {
      Fragment: "fragment",
      createElement: (tag, props, ...children) => ({ tag, props: props ?? {}, children: children.flat(Infinity) }),
      useState(initial) {
        const index = cursor++;
        if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
        return [
          slots[index],
          next => {
            slots[index] = typeof next === "function" ? next(slots[index]) : next;
            if (mounted) render();
          },
        ];
      },
      useRef(initial) { const index = cursor++; return (slots[index] ??= { current: initial }); },
      useEffect(callback) { cursor++; if (!mountedOnce) effects.push(callback); },
    };
    const invoke = (method, args) => {
      const p = deferred();
      requests.push({ method, args, ...p });
      return p.promise;
    };
    const convRequests = [];
    const context = {
      exports: {},
      AbortController,
      CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
      require(name) {
        if (name === "react") return { ...react, default: react };
        if (name.endsWith(".css")) return {};
        if (name === "../bridge") return { tauriInvoke: invoke, tauriListen: async () => () => {} };
        if (name === "../fsClient") return { baseNameFsPath: p => p.replace(/\\/g, "/").split("/").filter(Boolean).at(-1) || p };
        if (name === "./WorktreeSettings") return {
          WORKTREE_PREFERENCES_EVENT: "worktree-preferences-updated",
          WORKTREE_ROOT_UPDATED_EVENT: "worktree-root-updated",
        };
        if (name === "../worktreeRemoval") return {
          cwdInWorktree: (c, w) => c === w || c.startsWith(`${w}/`),
          loadWorktreeConversations: () => {
            const p = deferred();
            convRequests.push(p);
            return p.promise;
          },
          removeWorktreeWithConversations: async () => ({ warnings: [] }),
        };
        throw Error(`Unexpected import ${name}`);
      },
    };
    let mountedOnce = false;
    execute(inventorySource, context);
    function render() {
      cursor = 0;
      tree = context.exports.WorktreeInventory({
        workspaceRoots: ["C:/repo"],
        onOpenThread: callbacks.onOpenThread ?? (() => {}),
        onNewChatInWorktree: callbacks.onNewChatInWorktree ?? (() => {}),
      });
    }
    render();
    mountedOnce = true;
    const cleanups = effects.map(fn => fn());
    const find = (node, pred) => {
      if (!node || typeof node !== "object") return;
      if (pred(node)) return node;
      for (const child of node.children ?? []) {
        const hit = find(child, pred);
        if (hit) return hit;
      }
    };
    const textOf = node =>
      node == null || typeof node === "boolean"
        ? ""
        : typeof node === "object"
          ? (node.children ?? []).map(textOf).join("")
          : String(node);
    return {
      requests,
      convRequests,
      findButton: label => find(
        tree,
        n =>
          n.tag === "button" &&
          (n.props["aria-label"] === label || n.props.title === label || textOf(n).trim() === label)
      ),
      unmount() { mounted = false; cleanups.forEach(fn => fn?.()); },
    };
  }

  const stale = mountInventory();
  stale.unmount();
  stale.requests.find(r => r.method === "worktree_policy_inventory").resolve({
    records: [{ path: "C:/codex/worktrees/a1/repo", repoPath: "C:/repo" }],
    errors: [],
  });
  await flush();
  assert.equal(stale.convRequests.length, 0, "WC03: unmounted WorktreeInventory must not start conversation lookup");

  const openedThreads = [], startedWorktrees = [];
  const live = mountInventory({
    onOpenThread: id => openedThreads.push(id),
    onNewChatInWorktree: path => startedWorktrees.push(path),
  });
  live.requests.find(r => r.method === "worktree_preferences_read").resolve({
    hostId: "local",
    preferences: { confirmBeforeDelete: true },
  });
  live.requests.find(r => r.method === "worktree_policy_inventory").resolve({
    records: [{ path: "C:/codex/worktrees/b2/repo", repoPath: "C:/repo" }],
    errors: [],
  });
  await flush();
  live.convRequests[0].resolve([{ id: "thread-b2", cwd: "C:/codex/worktrees/b2/repo", title: "Bugfix", isPinned: false }]);
  await flush();
  const threadBtn = live.findButton("Bugfix");
  const newChatBtn = live.findButton("在此工作树中新建聊天");
  assert.ok(threadBtn, "WC03: renders linked chat button");
  assert.ok(newChatBtn, "WC03: renders new-chat button");
  threadBtn.props.onClick();
  newChatBtn.props.onClick();
  assert.deepEqual(openedThreads, ["thread-b2"]);
  assert.deepEqual(startedWorktrees, ["C:/codex/worktrees/b2/repo"]);
  live.unmount();
}

// WC04: Standalone /worktrees custom wheel is retired from App.tsx and NavigationRail.tsx.
{
  assert.equal(hasStandaloneWorktreesView, false, "WC04: App.tsx must never render standalone WorktreesView");
  assert.ok(!navRailSource.includes('"worktrees"'), "WC04: NavigationRail Explore must not expose standalone worktrees");
  assert.equal(
    execute(settingsViewProps.initialSection.getText(app), { activeRoute: "worktrees", settingsInitialSection: "general-settings" }),
    "worktrees",
    "WC04: activeRoute === worktrees resolves SettingsView initialSection to worktrees"
  );
  assert.equal(
    execute(settingsViewProps.initialSection.getText(app), { activeRoute: "settings", settingsInitialSection: "storage" }),
    "storage",
    "WC04: normal settings route preserves requested section"
  );
}

console.log("WC01–WC04 worktree context regressions passed");
