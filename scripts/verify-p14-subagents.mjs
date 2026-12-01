import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const COMPILER_OPTIONS = {
  module: ts.ModuleKind.CommonJS,
  target: ts.ScriptTarget.ES2022,
  jsx: ts.JsxEmit.React,
  esModuleInterop: true,
};

function createReactHarness() {
  const instanceHooks = new Map();
  let currentPath = "";
  let hookCursor = 0;
  let idSeq = 0;
  const pendingEffects = [];

  function runComponent(Component, props, pathKey) {
    const prevPath = currentPath;
    const prevCursor = hookCursor;
    currentPath = pathKey;
    hookCursor = 0;
    if (!instanceHooks.has(pathKey)) instanceHooks.set(pathKey, []);
    try {
      const result = Component(props);
      return materialize(result, pathKey);
    } finally {
      currentPath = prevPath;
      hookCursor = prevCursor;
    }
  }

  function materialize(node, parentPath) {
    if (
      node == null ||
      typeof node === "boolean" ||
      typeof node === "string" ||
      typeof node === "number"
    ) {
      return node;
    }
    if (Array.isArray(node)) {
      return node.flat(Infinity).map((child, i) => materialize(child, `${parentPath}[${i}]`));
    }
    if (typeof node === "object" && node.$$typeof === "vnode") {
      if (typeof node.type === "function") {
        const keyPart = node.key != null ? `k:${node.key}` : node.type.name || "fn";
        return runComponent(node.type, node.props, `${parentPath}/${keyPart}`);
      }
      const renderedChildren = node.children
        .flat(Infinity)
        .map((child, i) => materialize(child, `${parentPath}/${String(node.type)}[${i}]`));
      return { type: node.type, props: node.props, children: renderedChildren };
    }
    return node;
  }

  const React = {
    Fragment: ({ children }) => children,
    createElement(type, props, ...children) {
      const safeProps = props ? { ...props } : {};
      const key = safeProps.key;
      delete safeProps.key;
      if (children.length > 0 && safeProps.children === undefined) {
        safeProps.children = children.length === 1 ? children[0] : children;
      }
      return { $$typeof: "vnode", type, key, props: safeProps, children };
    },
    useId() {
      const store = instanceHooks.get(currentPath);
      const idx = hookCursor++;
      if (!(idx in store)) store[idx] = `rid-${++idSeq}`;
      return store[idx];
    },
    useRef(initial) {
      const store = instanceHooks.get(currentPath);
      const idx = hookCursor++;
      if (!(idx in store)) store[idx] = { current: initial };
      return store[idx];
    },
    useState(initial) {
      const store = instanceHooks.get(currentPath);
      const idx = hookCursor++;
      if (!(idx in store)) {
        store[idx] = typeof initial === "function" ? initial() : initial;
      }
      const setState = (update) => {
        store[idx] = typeof update === "function" ? update(store[idx]) : update;
      };
      return [store[idx], setState];
    },
    useCallback(fn) {
      return fn;
    },
    useMemo(factory, deps) {
      const store = instanceHooks.get(currentPath);
      const idx = hookCursor++;
      const prev = store[idx];
      const changed =
        !prev ||
        !deps ||
        !prev.deps ||
        deps.length !== prev.deps.length ||
        deps.some((d, i) => !Object.is(d, prev.deps[i]));
      if (changed) {
        const value = factory();
        store[idx] = { value, deps };
        return value;
      }
      return prev.value;
    },
    useEffect(effect, deps) {
      const store = instanceHooks.get(currentPath);
      const idx = hookCursor++;
      const prev = store[idx];
      const changed =
        !prev ||
        !deps ||
        !prev.deps ||
        deps.length !== prev.deps.length ||
        deps.some((d, i) => !Object.is(d, prev.deps[i]));
      if (changed) {
        store[idx] = { deps, cleanup: prev?.cleanup };
        pendingEffects.push({ store, idx, effect });
      }
    },
    useLayoutEffect(effect, deps) {
      return React.useEffect(effect, deps);
    },
  };

  function flushEffects() {
    while (pendingEffects.length > 0) {
      const next = pendingEffects.shift();
      next.store[next.idx].cleanup?.();
      const cleanup = next.effect();
      if (typeof cleanup === "function") next.store[next.idx].cleanup = cleanup;
    }
  }

  return {
    React,
    render(Component, props) {
      const tree = runComponent(Component, props, "root");
      flushEffects();
      return tree;
    },
  };
}

function loadTsModule(filePath, overrides = {}) {
  const cache = new Map();
  function resolveTs(fromFile, specifier) {
    if (specifier in overrides) return { virtual: specifier };
    if (specifier.endsWith(".css")) return { css: specifier };
    const base = path.resolve(path.dirname(fromFile), specifier);
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return { file: candidate };
    }
    throw new Error(`Cannot resolve "${specifier}" from "${fromFile}"`);
  }
  function load(targetFile) {
    const abs = path.resolve(targetFile);
    if (cache.has(abs)) return cache.get(abs).exports;
    const mod = { exports: {} };
    cache.set(abs, mod);
    const source = fs.readFileSync(abs, "utf8");
    const js = ts.transpileModule(source, { compilerOptions: COMPILER_OPTIONS }).outputText;
    const sandbox = {
      module: mod,
      exports: mod.exports,
      require: (specifier) => {
        const resolved = resolveTs(abs, specifier);
        if (resolved.virtual) return overrides[resolved.virtual];
        if (resolved.css) return {};
        return load(resolved.file);
      },
      console,
      window: {
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => true,
      },
      document: {
        addEventListener: () => {},
        removeEventListener: () => {},
        hasFocus: () => false,
        activeElement: null,
      },
      HTMLElement: class HTMLElement {},
      setTimeout,
      clearTimeout,
      setInterval: () => 0,
      clearInterval: () => {},
      Date,
      Math,
      Map,
      Set,
      Object,
      Array,
      Number,
      String,
      Boolean,
      JSON,
      RegExp,
      Error,
      Promise,
    };
    vm.runInNewContext(js, sandbox, { filename: abs });
    return mod.exports;
  }
  return load(filePath);
}

function textOf(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (typeof node === "object" && Array.isArray(node.children)) {
    return node.children.map(textOf).join("");
  }
  return "";
}

function allNodes(node, out = []) {
  if (node == null || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const item of node) allNodes(item, out);
    return out;
  }
  out.push(node);
  if (Array.isArray(node.children)) {
    for (const child of node.children) allNodes(child, out);
  }
  return out;
}

const iconStubs = new Proxy(
  {},
  {
    get: (_target, prop) => {
      if (prop === "__esModule") return true;
      return ({ size }) => ({
        $$typeof: "vnode",
        type: "svg",
        props: { "data-icon": String(prop), width: size ?? 14 },
        children: [],
      });
    },
  }
);

const stubComponent = (tag) => (props) => ({
  $$typeof: "vnode",
  type: "div",
  props: { "data-stub": tag, ...(props?.content ? { "data-content": props.content } : {}) },
  children: props?.content ? [props.content] : [],
});

// ============================================================================
// Scenario 1: Subagent pure logic, state derivation, closed guard & avatar hash
// ============================================================================
{
  const subagents = loadTsModule("src/subagents.ts");
  const avatarMod = loadTsModule("src/components/SubagentAvatar.tsx", {
    react: createReactHarness().React,
  });

  // Deterministic 28-palette avatar index matches Official `yP7T.B`
  const idxA = avatarMod.computeSubagentAvatarIndex("019a0000-0000-7000-8000-000000000001");
  const idxB = avatarMod.computeSubagentAvatarIndex("019a0000-0000-7000-8000-000000000001");
  assert.equal(idxA, idxB, "Avatar hash must be deterministic");
  assert.ok(idxA >= 0 && idxA < 28, "Avatar index must stay in [0, 27]");

  // isSubagentThread / extractSubagentParentId
  assert.equal(subagents.isSubagentThread({ id: "t-main", source: "appServer" }), false);
  assert.equal(
    subagents.isSubagentThread({
      id: "t-child-1",
      source: {
        subAgent: {
          thread_spawn: {
            parent_thread_id: "t-main",
            depth: 1,
            agent_nickname: "@Explorer",
            agent_role: "explorer",
          },
        },
      },
    }),
    true
  );
  assert.equal(
    subagents.extractSubagentParentId({
      id: "t-child-1",
      source: { subAgent: { thread_spawn: { parent_thread_id: "t-main", depth: 1 } } },
    }),
    "t-main"
  );
  // Role hides "default"
  assert.equal(subagents.resolveSubagentRole({ fallbackRole: "default" }), null);
  assert.equal(subagents.resolveSubagentRole({ fallbackRole: "explorer" }), "explorer");

  // Closed subagent lifecycle: spawn -> close -> resume
  const closedTurns = [
    {
      id: "turn-1",
      status: "completed",
      items: [
        {
          id: "c1",
          type: "collabAgentToolCall",
          tool: "spawnAgent",
          status: "completed",
          senderThreadId: "parent-1",
          receiverThreadIds: ["child-1"],
          prompt: "Inspect ToolCallCards.tsx",
          model: "gpt-5.4",
          agentsStates: { "child-1": { status: "running", message: null } },
        },
        {
          id: "c2",
          type: "collabAgentToolCall",
          tool: "closeAgent",
          status: "completed",
          senderThreadId: "parent-1",
          receiverThreadIds: ["child-1"],
          agentsStates: { "child-1": { status: "shutdown", message: null } },
        },
        {
          id: "c3",
          type: "collabAgentToolCall",
          tool: "wait",
          status: "completed",
          senderThreadId: "parent-1",
          receiverThreadIds: ["child-1"],
          agentsStates: { "child-1": { status: "shutdown", message: null } },
        },
      ],
    },
  ];
  assert.equal(subagents.isClosedSubagentThread(closedTurns, "child-1"), true);

  // Resume reverses closed status
  const resumedTurns = [
    ...closedTurns,
    {
      id: "turn-2",
      status: "inProgress",
      items: [
        {
          id: "c4",
          type: "collabAgentToolCall",
          tool: "resumeAgent",
          status: "completed",
          senderThreadId: "parent-1",
          receiverThreadIds: ["child-1"],
          agentsStates: { "child-1": { status: "running", message: null } },
        },
      ],
    },
  ];
  assert.equal(subagents.isClosedSubagentThread(resumedTurns, "child-1"), false);

  // Closed agent is hidden from default deriveSubagentRows, visible when includeClosed=true
  const rowsHiddenClosed = subagents.deriveSubagentRows({
    parentConversationId: "parent-1",
    parentTurns: closedTurns,
    childRecords: {},
  });
  assert.equal(rowsHiddenClosed.length, 0, "Closed subagent must be hidden from active tray");
  const rowsWithClosed = subagents.deriveSubagentRows({
    parentConversationId: "parent-1",
    parentTurns: closedTurns,
    childRecords: {},
    includeClosed: true,
  });
  assert.equal(rowsWithClosed.length, 1);
  assert.equal(rowsWithClosed[0].isClosed, true);

  // Reasoning summary extraction (Official `42601 I9iv.JE`)
  assert.equal(
    subagents.cleanReasoningStatusSummary("**I'm Auditing App.tsx.**"),
    "auditing App.tsx"
  );
  assert.equal(
    subagents.extractObjectiveSnippet("Check **src/App.tsx** and `ToolCallCards.tsx` for gaps", 32),
    "Check src/App.tsx and ToolCallC…"
  );
}

// ============================================================================
// Scenario 2: Live Child Notification Streaming & Zero Cross-Thread Pollution
// ============================================================================
{
  const subagents = loadTsModule("src/subagents.ts");
  let store = {};
  const watched = new Set(["child-live-1"]);

  // 1. thread/started for a child subagent thread
  store = subagents.applySubagentNotification(
    store,
    {
      method: "thread/started",
      params: {
        thread: {
          id: "child-live-1",
          source: {
            subAgent: {
              thread_spawn: {
                parent_thread_id: "parent-main",
                depth: 1,
                agent_nickname: "@Explorer",
                agent_role: "explorer",
              },
            },
          },
          agentNickname: "Explorer",
          agentRole: "explorer",
          model: "gpt-5.4",
          reasoningEffort: "high",
          status: { type: "active" },
          createdAt: 1700000000,
        },
      },
    },
    { nowMs: 1700000001000, watchedThreadIds: watched }
  );
  assert.ok(store["child-live-1"], "Child subagent thread must enter store on thread/started");
  assert.equal(store["child-live-1"].parentThreadId, "parent-main");

  // Unrelated non-subagent thread/started must be ignored
  store = subagents.applySubagentNotification(store, {
    method: "thread/started",
    params: { thread: { id: "other-main-thread", source: "appServer", status: { type: "active" } } },
  });
  assert.equal(store["other-main-thread"], undefined, "Must not pollute store with unrelated main threads");

  // 2. turn/started + reasoning summary delta + command outputDelta + agentMessage delta + turn/diff/updated
  store = subagents.applySubagentNotification(
    store,
    { method: "turn/started", params: { threadId: "child-live-1", turn: { id: "ct-1" } } },
    { nowMs: 1700000002000 }
  );
  store = subagents.applySubagentNotification(
    store,
    {
      method: "item/reasoning/summaryTextDelta",
      params: {
        threadId: "child-live-1",
        turnId: "ct-1",
        itemId: "r-1",
        summaryIndex: 0,
        delta: "**Inspecting approval routing**",
      },
    },
    { nowMs: 1700000003000 }
  );
  store = subagents.applySubagentNotification(
    store,
    {
      method: "item/started",
      params: {
        threadId: "child-live-1",
        turnId: "ct-1",
        item: { id: "cmd-1", type: "commandExecution", command: "rg approval src/", status: "inProgress" },
      },
    },
    { nowMs: 1700000004000 }
  );
  store = subagents.applySubagentNotification(
    store,
    {
      method: "item/commandExecution/outputDelta",
      params: { threadId: "child-live-1", turnId: "ct-1", itemId: "cmd-1", delta: "src/App.tsx:1296\n" },
    },
    { nowMs: 1700000005000 }
  );
  store = subagents.applySubagentNotification(
    store,
    {
      method: "item/agentMessage/delta",
      params: { threadId: "child-live-1", turnId: "ct-1", itemId: "msg-1", delta: "Found deadlock " },
    },
    { nowMs: 1700000006000 }
  );
  store = subagents.applySubagentNotification(
    store,
    {
      method: "item/agentMessage/delta",
      params: { threadId: "child-live-1", turnId: "ct-1", itemId: "msg-1", delta: "at line 1296." },
    },
    { nowMs: 1700000007000 }
  );
  store = subagents.applySubagentNotification(
    store,
    {
      method: "turn/diff/updated",
      params: {
        threadId: "child-live-1",
        diff: "--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1 +1,3 @@\n-old\n+new1\n+new2\n+new3\n",
      },
    },
    { nowMs: 1700000008000 }
  );

  // Unrelated thread's item delta must NOT leak into child-live-1
  store = subagents.applySubagentNotification(store, {
    method: "item/agentMessage/delta",
    params: { threadId: "parent-main", turnId: "pt-1", itemId: "pmsg-1", delta: "PARENT TEXT" },
  });
  assert.equal(store["parent-main"], undefined);

  const rec = store["child-live-1"];
  assert.equal(rec.turns.length, 1);
  assert.equal(rec.turns[0].items.find((i) => i.id === "cmd-1").aggregatedOutput, "src/App.tsx:1296\n");
  assert.equal(rec.turns[0].items.find((i) => i.id === "msg-1").text, "Found deadlock at line 1296.");
  assert.deepEqual({ ...rec.diffStats }, { linesAdded: 3, linesRemoved: 1 });

  // Derive live SubagentRow while active -> extracts reasoning statusSummary + diffStats
  const liveRows = subagents.deriveSubagentRows({
    parentConversationId: "parent-main",
    parentTurns: [
      {
        id: "pt-1",
        status: "running",
        startedAt: 1700000000000,
        items: [
          {
            id: "spawn-1",
            type: "collabAgentToolCall",
            tool: "spawnAgent",
            status: "completed",
            senderThreadId: "parent-main",
            receiverThreadIds: ["child-live-1"],
            prompt: "Audit approval routing",
            model: "gpt-5.4",
            agentsStates: { "child-live-1": { status: "running", message: null } },
          },
        ],
      },
    ],
    childRecords: store,
  });
  assert.equal(liveRows.length, 1);
  assert.equal(liveRows[0].displayName, "Explorer");
  assert.equal(liveRows[0].agentRole, "explorer");
  assert.equal(liveRows[0].status, "active");
  assert.equal(liveRows[0].statusSummary, "inspecting approval routing");
  assert.deepEqual({ ...liveRows[0].diffStats }, { linesAdded: 3, linesRemoved: 1 });

  // Complete turn -> status becomes done
  store = subagents.applySubagentNotification(
    store,
    { method: "turn/completed", params: { threadId: "child-live-1", turn: { id: "ct-1", status: "completed" } } },
    { nowMs: 1700000010000 }
  );
  assert.equal(store["child-live-1"].status.type, "idle");
}

// ============================================================================
// Scenario 3: Parent Stream Rendering & Grouping (MultiAgentAction / Group)
// ============================================================================
{
  const harness = createReactHarness();
  const subagents = loadTsModule("src/subagents.ts");
  const activityMod = loadTsModule("src/components/SubagentActivityItems.tsx", {
    react: harness.React,
    "../subagents": subagents,
  });
  const toolCardsMod = loadTsModule("src/components/ToolCallCards.tsx", {
    react: harness.React,
    "./Icons": iconStubs,
    "../subagents": subagents,
    "./SubagentActivityItems": activityMod,
  });

  // Verify all 9 tool verbs in zh-CN (no raw English tool enums, no房产 mistranslation)
  assert.equal(activityMod.formatMultiAgentActionVerb("spawnAgent", "completed"), "已创建");
  assert.equal(activityMod.formatMultiAgentActionVerb("sendInput", "inProgress"), "正在发送消息");
  assert.equal(activityMod.formatMultiAgentActionVerb("sendMessage", "completed"), "已发送消息");
  assert.equal(activityMod.formatMultiAgentActionVerb("followupTask", "failed"), "无法发送消息");
  assert.equal(activityMod.formatMultiAgentActionVerb("wait", "inProgress"), "正在等待");
  assert.equal(activityMod.formatMultiAgentActionVerb("closeAgent", "completed"), "已关闭");
  assert.equal(activityMod.formatMultiAgentActionVerb("resumeAgent", "completed"), "已恢复");
  assert.equal(activityMod.formatMultiAgentActionVerb("interruptAgent", "completed"), "已中断");
  assert.equal(activityMod.formatMultiAgentActionVerb("listAgents", "completed"), "已列出");
  assert.equal(activityMod.formatMultiAgentActionVerb("spawnAgent", "interrupted"), "已中断");

  // Verify all 7 agent states in zh-CN
  assert.equal(activityMod.formatCollabAgentStateZh("pendingInit"), "待定初始化");
  assert.equal(activityMod.formatCollabAgentStateZh("running"), "正在运行");
  assert.equal(activityMod.formatCollabAgentStateZh("interrupted"), "已中断");
  assert.equal(activityMod.formatCollabAgentStateZh("shutdown"), "关闭");
  assert.equal(activityMod.formatCollabAgentStateZh("completed"), "已完成");
  assert.equal(activityMod.formatCollabAgentStateZh("errored"), "出错");
  assert.equal(activityMod.formatCollabAgentStateZh("notFound"), "找不到");

  const opened = [];
  const lookup = {
    "019a-child-explorer": { agentNickname: "@Explorer", agentRole: "explorer", model: "gpt-5.4" },
    "019a-child-default": { agentNickname: "Worker", agentRole: "default", model: "gpt-5.4" },
  };
  const spawnItem = {
    id: "m1",
    type: "collabAgentToolCall",
    tool: "spawnAgent",
    status: "completed",
    senderThreadId: "parent-1",
    receiverThreadIds: ["019a-child-explorer"],
    prompt: "Inspect src/App.tsx notification loop",
    model: "gpt-5.4",
    agentsStates: { "019a-child-explorer": { status: "running", message: null } },
  };
  const waitItem = {
    id: "m2",
    type: "collabAgentToolCall",
    tool: "wait",
    status: "inProgress",
    senderThreadId: "parent-1",
    receiverThreadIds: ["019a-child-explorer", "019a-child-default"],
    agentsStates: {
      "019a-child-explorer": { status: "running", message: "scanning" },
      "019a-child-default": { status: "pendingInit", message: null },
    },
  };
  const saItem = {
    id: "sa1",
    type: "subAgentActivity",
    agentThreadId: "019a-child-explorer",
    agentPath: "/root/Explorer",
    kind: "started",
  };

  // Render via ToolCallCards delegation -> must NOT dump raw UUID or raw English `spawnAgent`
  const tcTree = harness.render(toolCardsMod.ToolCallCards, {
    items: [waitItem, saItem],
    subagentLookup: lookup,
    onOpenSubagent: (id, name) => opened.push({ id, name }),
  });
  const tcText = textOf(tcTree);
  assert.match(tcText, /正在等待 2 个智能体/);
  assert.match(tcText, /Explorer \(explorer\)/);
  assert.match(tcText, /Worker \(待定初始化\)/);
  assert.doesNotMatch(tcText, /Worker \(default\)/, 'Role "default" must be hidden');
  assert.doesNotMatch(tcText, /019a-chi/, "Must never display raw truncated UUID");
  assert.doesNotMatch(tcText, /\bspawnAgent\b|\bwait\b/, "Must never display raw English tool names");
  assert.match(tcText, /Explorer 开始工作/);

  // Click agent button triggers onOpenSubagent
  const explorerBtn = allNodes(tcTree).find(
    (n) => n.type === "button" && textOf(n).trim() === "Explorer"
  );
  assert.ok(explorerBtn, "Explorer agent name must be a clickable button");
  assert.equal(explorerBtn.props.title, "使用 gpt-5.4");
  explorerBtn.props.onClick();
  assert.deepEqual(opened[0], { id: "019a-child-explorer", name: "Explorer" });

  // Group disclosure (`turn-subagent-calls`)
  const grpHarness = createReactHarness();
  const grpMod = loadTsModule("src/components/SubagentActivityItems.tsx", {
    react: grpHarness.React,
    "../subagents": subagents,
  });
  let grpTree = grpHarness.render(grpMod.SubagentActivityGroup, {
    items: [spawnItem, waitItem, saItem],
    subagentLookup: lookup,
    onOpenSubagent: (id, name) => opened.push({ id, name }),
  });
  assert.match(textOf(grpTree), /Explorer.*Worker|Worker.*Explorer/);
  const toggleBtn = allNodes(grpTree).find((n) => n.type === "button" && n.props["aria-expanded"] === false);
  assert.ok(toggleBtn);
  toggleBtn.props.onClick();
  grpTree = grpHarness.render(grpMod.SubagentActivityGroup, {
    items: [spawnItem, waitItem, saItem],
    subagentLookup: lookup,
  });
  const callsList = allNodes(grpTree).find((n) => n.props?.["data-testid"] === "turn-subagent-calls");
  assert.ok(callsList, "Expanding SubagentActivityGroup must render turn-subagent-calls");
}

// ============================================================================
// Scenario 4: Child Approval Surfacing, Actor Prompts, Tray, Panel, Popover & Sidebar
// ============================================================================
{
  const subagents = loadTsModule("src/subagents.ts");

  const rows = [
    {
      conversationId: "child-1",
      parentConversationId: "parent-1",
      parentTurnKey: "pt-1",
      startedAtMs: Date.now() - 25000,
      objective: "Run verification suite",
      isCurrentParentTurn: true,
      canInteract: true,
      isClosed: false,
      displayName: "Explorer",
      agentRole: "explorer",
      spawnModel: "gpt-5.4",
      model: "gpt-5.4",
      reasoningEffort: "high",
      status: "waiting",
      statusSummary: null,
      lastAssistantMessageAtMs: null,
      recencyAtMs: Date.now() - 1000,
      showInlineActivity: false,
      diffStats: { linesAdded: 18, linesRemoved: 4 },
      hasPendingApproval: true,
    },
    {
      conversationId: "child-2",
      parentConversationId: "parent-1",
      parentTurnKey: "pt-1",
      startedAtMs: Date.now() - 90000,
      objective: "Read-only trace audit",
      isCurrentParentTurn: true,
      canInteract: false,
      isClosed: false,
      displayName: "Auditor",
      agentRole: null,
      spawnModel: "gpt-5.4",
      model: "gpt-5.4",
      reasoningEffort: "medium",
      status: "done",
      statusSummary: null,
      lastAssistantMessageAtMs: Date.now() - 120000,
      recencyAtMs: Date.now() - 120000,
      showInlineActivity: true,
      diffStats: null,
      hasPendingApproval: false,
    },
  ];

  const childCmdReq = {
    id: 42,
    method: "item/commandExecution/requestApproval",
    params: { threadId: "child-1", turnId: "ct-1", itemId: "cmd-9", command: "git status" },
    generation: 1,
    responseDeliveryUnknown: false,
  };
  const routed = subagents.selectFirstBackgroundSubagentApproval(rows, [childCmdReq]);
  assert.ok(routed, "Child approval must surface on parent thread");
  assert.equal(routed.conversationId, "child-1");
  assert.equal(routed.mentionLabel, "Explorer");
  assert.equal(routed.request.id, 42);

  // ApprovalCenter renders exact Official 26.1120 zh-CN `{actor}` prompts for all 4 kinds
  const apHarness = createReactHarness();
  const apMod = loadTsModule("src/components/ApprovalCenter.tsx", {
    react: apHarness.React,
    "./Icons": iconStubs,
    "../bridge": { isTauriRuntime: () => false, tauriInvoke: async () => null },
  });

  const clickedActors = [];
  const cmdApprovalTree = apHarness.render(apMod.ApprovalCenter, {
    requests: [childCmdReq],
    onRespond: () => {},
    onRespondError: () => {},
    actorName: "Explorer",
    actorThreadId: "child-1",
    onOpenActorThread: (id) => clickedActors.push(id),
  });
  assert.match(textOf(cmdApprovalTree), /是否要让 Explorer 运行此命令？/);
  const actorBtn = allNodes(cmdApprovalTree).find(
    (n) => n.type === "button" && n.props?.className === "approval-actor-link"
  );
  assert.ok(actorBtn, "Actor name should be clickable when actorThreadId + onOpenActorThread passed");
  actorBtn.props.onClick();
  assert.deepEqual(clickedActors, ["child-1"]);

  // File change actor prompt
  const fcTree = apHarness.render(apMod.ApprovalCenter, {
    requests: [
      {
        id: 43,
        method: "item/fileChange/requestApproval",
        params: { threadId: "child-1", turnId: "ct-1", itemId: "fc-1" },
        generation: 1,
        responseDeliveryUnknown: false,
      },
    ],
    onRespond: () => {},
    onRespondError: () => {},
    actorName: "Explorer",
  });
  assert.match(textOf(fcTree), /允许 Explorer 编辑以下文件吗？/);

  // Network actor prompt
  const netTree = apHarness.render(apMod.ApprovalCenter, {
    requests: [
      {
        id: 44,
        method: "item/commandExecution/requestApproval",
        params: {
          threadId: "child-1",
          turnId: "ct-1",
          itemId: "net-1",
          networkApprovalContext: { protocol: "https", host: "api.example.com" },
        },
        generation: 1,
        responseDeliveryUnknown: false,
      },
    ],
    onRespond: () => {},
    onRespondError: () => {},
    actorName: "Explorer",
  });
  assert.match(textOf(netTree), /允许 Explorer 与 https:\/\/api\.example\.com 建立连接？/);

  // Permissions actor prompt (view/edit/viewAndEdit/network)
  const permNetTree = apHarness.render(apMod.ApprovalCenter, {
    requests: [
      {
        id: 45,
        method: "item/permissions/requestApproval",
        params: { threadId: "child-1", turnId: "ct-1", itemId: "p-1", permissions: { network: { enabled: true } } },
        generation: 1,
        responseDeliveryUnknown: false,
      },
    ],
    onRespond: () => {},
    onRespondError: () => {},
    actorName: "Explorer",
  });
  assert.match(textOf(permNetTree), /允许 Explorer 连接互联网？/);

  // Backward compatibility: omitting actorName keeps exact ChatGPT copy
  const defaultCmdTree = apHarness.render(apMod.ApprovalCenter, {
    requests: [childCmdReq],
    onRespond: () => {},
    onRespondError: () => {},
  });
  assert.match(textOf(defaultCmdTree), /允许 ChatGPT 运行此命令？/);

  // ComposerBackgroundSubagentsTray: collapsed -> expanded -> stopAll
  const trayHarness = createReactHarness();
  const trayMod = loadTsModule("src/components/ComposerBackgroundSubagentsTray.tsx", {
    react: trayHarness.React,
    "../subagents": subagents,
  });
  let stopAllCount = 0;
  const openedRows = [];
  let trayTree = trayHarness.render(trayMod.ComposerBackgroundSubagentsTray, {
    rows,
    onOpenSubagent: (row) => openedRows.push(row.conversationId),
    onStopAll: () => {
      stopAllCount += 1;
    },
  });
  assert.match(textOf(trayTree), /2 个后台智能体/);
  assert.match(textOf(trayTree), /\+18/);
  assert.match(textOf(trayTree), /-4/);
  const stopBtn = allNodes(trayTree).find((n) => n.type === "button" && n.props?.["aria-label"] === "全部停止");
  assert.ok(stopBtn, "Tray must render 全部停止 button when active interactive subagents exist");
  stopBtn.props.onClick();
  assert.equal(stopAllCount, 1);

  const expandBtn = allNodes(trayTree).find(
    (n) => n.type === "button" && n.props?.["aria-label"] === "展开后台智能体详情"
  );
  expandBtn.props.onClick();
  trayTree = trayHarness.render(trayMod.ComposerBackgroundSubagentsTray, {
    rows,
    onOpenSubagent: (row) => openedRows.push(row.conversationId),
    onStopAll: () => {},
  });
  assert.match(textOf(trayTree), /（使用 @ 标记智能体）/);
  assert.match(textOf(trayTree), /Explorer/);
  assert.match(textOf(trayTree), /正在等待指示/);
  assert.match(textOf(trayTree), /Auditor/);
  assert.match(textOf(trayTree), /已完成/);

  // SubagentsPanel: overview + drill-down + closed guard + read-only
  const panelHarness = createReactHarness();
  const panelMod = loadTsModule("src/components/SubagentsPanel.tsx", {
    react: panelHarness.React,
    "../subagents": subagents,
    "./ApprovalCenter": apMod,
    "./CommandExecutionCard": { CommandExecutionCard: stubComponent("CommandExecutionCard") },
    "./FileChangeCard": { FileChangeCard: stubComponent("FileChangeCard") },
    "./MarkdownView": { MarkdownView: stubComponent("MarkdownView") },
    "./ToolCallCards": { ToolCallCards: stubComponent("ToolCallCards") },
  });
  const selectedCalls = [];
  const overviewTree = panelHarness.render(panelMod.SubagentsPanel, {
    subagents: rows,
    selectedConversationId: null,
    onSelect: (id, name) => selectedCalls.push({ id, name }),
  });
  const ovText = textOf(overviewTree);
  assert.match(ovText, /已开启 · 1/);
  assert.match(ovText, /1 个等待中/);
  assert.match(ovText, /完成 · 1/);
  assert.match(ovText, /Explorer/);
  assert.match(ovText, /Auditor/);

  // Drill-down interactive closed subagent shows closed guard message
  const closedDetailTree = panelHarness.render(panelMod.BackgroundAgentTranscriptView, {
    conversationId: "child-1",
    displayName: "Explorer",
    canInteract: true,
    isClosed: true,
    record: null,
  });
  assert.match(textOf(closedDetailTree), /请让上级智能体继续运行子智能体，以继续对话/);

  // Read-only subagent hides composer and renders readonly footer
  const readonlyTree = panelHarness.render(panelMod.BackgroundAgentTranscriptView, {
    conversationId: "child-2",
    displayName: "Auditor",
    canInteract: false,
    record: null,
  });
  assert.ok(
    allNodes(readonlyTree).some((n) => n.props?.["data-testid"] === "bg-agent-readonly-footer"),
    "Non-interactive subagent must show read-only footer instead of composer"
  );
  assert.equal(
    allNodes(readonlyTree).some((n) => n.type === "textarea"),
    false,
    "Non-interactive subagent must not render composer textarea"
  );

  // ProjectSourcesPopover renders 子智能体 section cleanly
  const popHarness = createReactHarness();
  const popMod = loadTsModule("src/components/ProjectSourcesPopover.tsx", {
    react: popHarness.React,
    "./Icons": iconStubs,
    "./EnvironmentActions": { EnvironmentActions: stubComponent("EnvironmentActions") },
    "../subagents": subagents,
    "@tauri-apps/api/core": { invoke: async () => null },
    "@tauri-apps/api/event": { listen: async () => () => {} },
  });
  let openedPanel = false;
  const popTree = popHarness.render(popMod.ProjectSourcesPopover, {
    workspaceName: "codex-desktop-native",
    workspacePath: "D:/Repos/codex-desktop-native",
    onOpenChanges: () => {},
    onClose: () => {},
    subagents: rows,
    onOpenSubagentsPanel: () => {
      openedPanel = true;
    },
  });
  assert.match(textOf(popTree), /子智能体/);
  assert.match(textOf(popTree), /Explorer/);
  assert.match(textOf(popTree), /1 完成/);
  const summaryBtn = allNodes(popTree).find(
    (n) => n.type === "button" && n.props?.["aria-label"] === "打开子代理"
  );
  assert.ok(summaryBtn);
  summaryBtn.props.onClick();
  assert.equal(openedPanel, true);

  // Static check: CodexSidebar filters threads & activityRecentGroups through isSubagentThread
  const sidebarSrc = fs.readFileSync("src/components/CodexSidebar.tsx", "utf8");
  assert.match(sidebarSrc, /import\s*\{\s*isSubagentThread\s*\}\s*from\s*"\.\.\/subagents"/);
  assert.match(sidebarSrc, /rawThreads\.filter\(\(thread\)\s*=>\s*!isSubagentThread\(thread\)\)/);
  assert.match(sidebarSrc, /group\.threads\.filter\(\(thread\)\s*=>\s*!isSubagentThread\(thread\)\)/);
}

// ============================================================================
// Scenario 5 (Phase 1B): ThreadActivityTimeline subagent grouping & collapse guard
// ============================================================================
{
  const tlHarness = createReactHarness();
  const subagents = loadTsModule("src/subagents.ts");
  const tlMod = loadTsModule("src/components/ThreadActivityTimeline.tsx", {
    react: tlHarness.React,
    "./Icons": iconStubs,
    "../subagents": subagents,
  });

  const lookup = {
    "sub-a": { agentNickname: "Explorer", agentRole: "explorer", model: "gpt-5.4" },
    "sub-b": { agentNickname: "Reviewer", agentRole: "default", model: "gpt-5.4" },
  };

  const completedSubagentTurn = {
    id: "turn-sub-done",
    status: "completed",
    durationMs: 12000,
    items: [
      {
        id: "ca-1",
        type: "collabAgentToolCall",
        tool: "spawnAgent",
        status: "completed",
        senderThreadId: "p-1",
        receiverThreadIds: ["sub-a"],
        prompt: "Audit src/App.tsx",
        agentsStates: { "sub-a": { status: "completed", message: null } },
      },
      {
        id: "sa-2",
        type: "subAgentActivity",
        agentThreadId: "sub-b",
        agentPath: "/root/Reviewer",
        kind: "completed",
      },
      {
        id: "msg-final",
        type: "agentMessage",
        text: "All subagents finished.",
      },
    ],
  };

  // 1. Consecutive collabAgentToolCall + subAgentActivity group into one `subagent-group`
  const units = tlMod.buildActivityUnits(completedSubagentTurn.items, { turnStatus: "completed" });
  assert.equal(units.length, 2, "2 consecutive subagent items + 1 assistant message -> 2 units");
  assert.equal(units[0].kind, "subagent-group");
  assert.equal(units[0].items.length, 2);
  assert.equal(units[0].isRunning, false);

  // Single subagent item stays standalone (not wrapped as subagent-group)
  const singleUnits = tlMod.buildActivityUnits([completedSubagentTurn.items[0], completedSubagentTurn.items[2]], {
    turnStatus: "completed",
  });
  assert.equal(singleUnits[0].kind, "standalone");

  // 2. Completed subagents allow `用时 12s` collapse; active subagent or pending approval blocks collapse
  const partDone = tlMod.partitionTurnTimeline(completedSubagentTurn);
  assert.equal(partDone.shouldAllowCollapse, true);
  assert.equal(partDone.disclosureLabel, "用时 12s");

  const partActiveProp = tlMod.partitionTurnTimeline(completedSubagentTurn, {
    hasActiveSubagents: true,
  });
  assert.equal(partActiveProp.shouldAllowCollapse, false, "hasActiveSubagents must prevent auto-collapse");

  const partPendingProp = tlMod.partitionTurnTimeline(completedSubagentTurn, {
    hasPendingSubagentApproval: true,
  });
  assert.equal(
    partPendingProp.shouldAllowCollapse,
    false,
    "hasPendingSubagentApproval must prevent auto-collapse"
  );

  // Inline running subagent item prevents collapse even without external flags
  const runningSubagentTurn = {
    id: "turn-sub-run",
    status: "completed",
    durationMs: 9000,
    items: [
      {
        id: "ca-run-1",
        type: "collabAgentToolCall",
        tool: "wait",
        status: "inProgress",
        senderThreadId: "p-1",
        receiverThreadIds: ["sub-a"],
        agentsStates: { "sub-a": { status: "running", message: null } },
      },
      {
        id: "sa-run-2",
        type: "subAgentActivity",
        agentThreadId: "sub-b",
        agentPath: "/root/Reviewer",
        kind: "started",
      },
      { id: "msg-mid", type: "agentMessage", text: "Waiting on subagents…" },
    ],
  };
  const partInlineRunning = tlMod.partitionTurnTimeline(runningSubagentTurn);
  assert.equal(
    partInlineRunning.shouldAllowCollapse,
    false,
    "Running subagent items inside turn must prevent auto-collapse"
  );

  // 3. Mounted ThreadActivityTimeline renders SubagentActivityGroup (`turn-subagent-calls`) and forwards onOpenSubagent
  const openedIds = [];
  const tree = tlHarness.render(tlMod.ThreadActivityTimeline, {
    turn: runningSubagentTurn,
    subagentLookup: lookup,
    parentModel: "gpt-5.4",
    onOpenSubagent: (id, name) => openedIds.push({ id, name }),
    renderItem: (item) => ({ $$typeof: "vnode", type: "div", props: {}, children: [item.text || item.type] }),
  });
  const groupNode = allNodes(tree).find((n) => n.props?.["data-testid"] === "turn-subagent-calls");
  assert.ok(groupNode, "Running consecutive subagent group should render expanded turn-subagent-calls");
  const explorerBtn = allNodes(tree).find(
    (n) => n.type === "button" && textOf(n).trim() === "Explorer"
  );
  assert.ok(explorerBtn, "Forwarded subagentLookup & onOpenSubagent must render clickable Explorer button");
  explorerBtn.props.onClick();
  assert.deepEqual(openedIds, [{ id: "sub-a", name: "Explorer" }]);
}

// ============================================================================
// Scenario 6 (Phase 1C): ThreadSummary subagent fields + `@`/`+` 在线智能体 & 自定义智能体
// ============================================================================
{
  // 1. Static check: src/types.ts ThreadSummary exposes optional subagent metadata
  const typesSrc = fs.readFileSync("src/types.ts", "utf8");
  const summaryMatch = typesSrc.match(/export interface ThreadSummary\s*\{[\s\S]*?\n\}/);
  assert.ok(summaryMatch, "ThreadSummary interface must exist in src/types.ts");
  for (const field of [
    "source?: unknown;",
    "agentNickname?: string | null;",
    "agentRole?: string | null;",
    "forkedFromId?: string | null;",
    "ephemeral?: boolean;",
  ]) {
    assert.ok(
      summaryMatch[0].includes(field),
      `ThreadSummary must include optional field: ${field}`
    );
  }

  // 2. Load ComposerAutocomplete with real SubagentAvatar & slashCommands
  const acHarness = createReactHarness();
  const acMod = loadTsModule("src/components/ComposerAutocomplete.tsx", {
    react: acHarness.React,
    "./Icons": iconStubs,
  });

  const liveAgents = [
    {
      id: "sub-live-1",
      conversationId: "conv-sub-live-1",
      name: "@Hume",
      role: "explorer",
      description: "Inspecting approval routing",
      status: "active",
      kind: "live",
    },
    {
      id: "sub-live-2",
      conversationId: "conv-sub-live-2",
      name: "Worker",
      role: "default",
      status: "waiting",
      kind: "live",
    },
    {
      id: "sub-live-3",
      conversationId: "conv-sub-live-3",
      name: "Verifier",
      role: "reviewer",
      status: "done",
      kind: "live",
    },
  ];

  // 2a. Empty/omitted customAgents must completely omit 自定义智能体 (zero fake roles)
  const mentionItemsNoCustom = acMod.getAutocompleteItems(
    "mention",
    "",
    [],
    [],
    [],
    { liveAgents, customAgents: [] }
  );
  const liveSectionItems = mentionItemsNoCustom.filter((i) => i.section === "在线智能体");
  const customSectionItemsEmpty = mentionItemsNoCustom.filter((i) => i.section === "自定义智能体");
  assert.equal(liveSectionItems.length, 3, "All 3 live agents must appear under 在线智能体");
  assert.equal(
    customSectionItemsEmpty.length,
    0,
    "自定义智能体 must be completely omitted when no configured customAgents exist"
  );

  const humeItem = liveSectionItems.find((i) => i.id === "agent-live:sub-live-1");
  assert.ok(humeItem, "Live agent Hume must be present");
  assert.equal(humeItem.title, "Hume", "Leading @ must be stripped from displayName");
  assert.equal(humeItem.insertText, "@Hume ", "insertText must insert @Name with trailing space");
  assert.equal(humeItem.subtitle, "(explorer) · Inspecting approval routing");
  assert.equal(humeItem.rightLabel, "正在运行");
  assert.equal(humeItem.icon, "subagent");
  assert.equal(humeItem.payload.conversationId, "conv-sub-live-1");

  const workerItem = liveSectionItems.find((i) => i.id === "agent-live:sub-live-2");
  assert.ok(workerItem);
  assert.equal(workerItem.subtitle, undefined, 'Role "default" must be hidden');
  assert.equal(workerItem.rightLabel, "等待中");

  const verifierItem = liveSectionItems.find((i) => i.id === "agent-live:sub-live-3");
  assert.ok(verifierItem);
  assert.equal(verifierItem.subtitle, "(reviewer)");
  assert.equal(verifierItem.rightLabel, "已完成");

  // Also verify "+" mode shares the exact same unified context popover with 在线智能体
  const plusItems = acMod.getAutocompleteItems("plus", "", [], [], [], { liveAgents });
  assert.equal(
    plusItems.filter((i) => i.section === "在线智能体").length,
    3,
    "+ menu must also include 在线智能体"
  );
  assert.equal(
    plusItems.filter((i) => i.section === "自定义智能体").length,
    0,
    "+ menu must omit 自定义智能体 when undefined"
  );

  // 2b. Searchable by role and by @name
  const byRole = acMod
    .getAutocompleteItems("mention", "explorer", [], [], [], { liveAgents })
    .filter((i) => i.type === "agent");
  assert.equal(byRole.length, 1);
  assert.equal(byRole[0].title, "Hume", "Searching by role 'explorer' must find Hume");

  const byAtName = acMod
    .getAutocompleteItems("mention", "@hume", [], [], [], { liveAgents })
    .filter((i) => i.type === "agent");
  assert.equal(byAtName.length, 1);
  assert.equal(byAtName[0].title, "Hume", "Searching '@hume' must match Hume");

  const byMiss = acMod
    .getAutocompleteItems("mention", "zzzz-no-match", [], [], [], { liveAgents })
    .filter((i) => i.type === "agent");
  assert.equal(byMiss.length, 0);

  // 2c. Configured customAgents renders under 自定义智能体 & deduplicates roles active in liveAgents
  const customAgents = [
    {
      id: "cfg-explorer",
      name: "explorer",
      role: "explorer",
      description: "Read-only codebase explorer",
      kind: "custom",
    },
    {
      id: "cfg-researcher",
      name: "Researcher",
      role: "researcher",
      description: "Deep documentation analyst",
      kind: "custom",
      nicknameCandidates: ["Scholar", "Archivist"],
    },
  ];
  const withCustom = acMod.getAutocompleteItems("mention", "", [], [], [], {
    liveAgents,
    customAgents,
  });
  const customRows = withCustom.filter((i) => i.section === "自定义智能体");
  assert.equal(
    customRows.length,
    1,
    "Custom agent role 'explorer' already active in liveAgents must be deduplicated"
  );
  assert.equal(customRows[0].title, "Researcher");
  assert.equal(customRows[0].subtitle, "(researcher) · Deep documentation analyst");
  assert.equal(customRows[0].insertText, "@Researcher ");

  const byCandidate = acMod
    .getAutocompleteItems("mention", "archivist", [], [], [], { liveAgents, customAgents })
    .filter((i) => i.section === "自定义智能体");
  assert.equal(byCandidate.length, 1, "Custom agent must be searchable via nicknameCandidates");
  assert.equal(byCandidate[0].title, "Researcher");

  // 3. Mounted ComposerAutocomplete renders SubagentAvatar (16px) and dispatches onSelect
  const selectedItems = [];
  const acTree = acHarness.render(acMod.ComposerAutocomplete, {
    items: withCustom.filter((i) => i.type === "agent"),
    selectedIndex: 0,
    mode: "mention",
    query: "",
    onSelect: (item) => selectedItems.push(item),
    onClose: () => {},
  });
  const acText = textOf(acTree);
  assert.match(acText, /在线智能体/);
  assert.match(acText, /自定义智能体/);
  assert.match(acText, /Hume/);
  assert.match(acText, /\(explorer\)/);
  assert.match(acText, /Researcher/);
  assert.match(acText, /\(researcher\)/);

  const avatarSvgs = allNodes(acTree).filter(
    (n) => n.type === "svg" && n.props?.["data-subagent-avatar-index"] !== undefined
  );
  assert.equal(avatarSvgs.length, 4, "Every rendered agent row (3 live + 1 custom) must render SubagentAvatar");
  for (const svg of avatarSvgs) {
    assert.equal(svg.props.width, 16, "Autocomplete SubagentAvatar must be 16px");
    assert.equal(svg.props.height, 16, "Autocomplete SubagentAvatar must be 16px");
  }

  const humeRowBtn = allNodes(acTree).find(
    (n) => n.type === "button" && n.props?.["data-autocomplete-id"] === "agent-live:sub-live-1"
  );
  assert.ok(humeRowBtn, "Hume autocomplete row button must exist");
  humeRowBtn.props.onMouseDown({ preventDefault() {} });
  assert.equal(selectedItems.length, 1);
  assert.equal(selectedItems[0].insertText, "@Hume ");
}

// ============================================================================
// Scenario 7 (Phase 2A): ThreadHeaderToolbar Parent Breadcrumb & DiffDrawer Subagent Tabs
// ============================================================================
{
  const subagents = loadTsModule("src/subagents.ts");

  // 1. ThreadHeaderToolbar: default thread has zero breadcrumb; subagent view renders ← 父级聊天
  const hdrHarness = createReactHarness();
  const hdrMod = loadTsModule("src/components/ThreadHeaderToolbar.tsx", {
    react: hdrHarness.React,
    "./Icons": iconStubs,
    "./EnvironmentActions": { EnvironmentActions: stubComponent("EnvironmentActions") },
    "./ProjectSourcesPopover": { ProjectSourcesPopover: stubComponent("ProjectSourcesPopover") },
    "./ThreadActionsMenu": {
      ThreadActionsMenu: (props) =>
        hdrHarness.React.createElement(
          "button",
          { type: "button", "aria-label": props.triggerAriaLabel, className: props.buttonClassName },
          props.label
        ),
    },
  });

  const normalHeaderTree = hdrHarness.render(hdrMod.ThreadHeaderToolbar, {
    route: "thread",
    activeThreadId: "main-thread-1",
    threadMenuItems: [
      { id: "rename", label: "重命名" },
      { id: "new_side_chat", label: "新建侧边聊天" },
    ],
    onThreadMenuAction: () => {},
    canOpenSideChat: false,
    sideChatUnavailableReason: "先发送第一条消息",
    workspaceName: "repo",
    workspacePath: "D:/repo",
    onOpenChanges: () => {},
    showRightDrawer: false,
    onToggleRightDrawer: () => {},
  });
  assert.equal(
    allNodes(normalHeaderTree).some((n) => n.props?.["data-testid"] === "parent-thread-breadcrumb"),
    false,
    "Normal parent thread must NOT render parent-thread-breadcrumb"
  );
  const normalBtns = allNodes(normalHeaderTree).filter((n) => n.type === "button");
  assert.deepEqual(
    normalBtns.map((b) => b.props["aria-label"]),
    ["聊天操作", "摘要", "显示标签页"],
    "Normal thread toolbar must preserve exact 3 default buttons"
  );

  const returnedParents = [];
  const subagentHeaderTree = hdrHarness.render(hdrMod.ThreadHeaderToolbar, {
    route: "thread",
    activeThreadId: "child-sub-1",
    threadMenuItems: [{ id: "rename", label: "重命名" }],
    onThreadMenuAction: () => {},
    workspaceName: "repo",
    workspacePath: "D:/repo",
    onOpenChanges: () => {},
    showRightDrawer: true,
    onToggleRightDrawer: () => {},
    parentThreadId: "main-thread-1",
    parentThreadTitle: "修复审批路由",
    onReturnToParentThread: (pid) => returnedParents.push(pid),
    activeSubagentMeta: {
      threadId: "child-sub-1",
      displayName: "@Explorer",
      role: "explorer",
      status: "active",
    },
  });
  const returnBtn = allNodes(subagentHeaderTree).find(
    (n) => n.type === "button" && n.props?.["data-testid"] === "parent-thread-return-btn"
  );
  assert.ok(returnBtn, "Subagent thread header must render clickable parent-thread-return-btn");
  assert.equal(textOf(returnBtn).trim(), "父级聊天", "Official zh-CN breadcrumb copy must be 父级聊天");
  assert.equal(returnBtn.props["aria-label"], "返回父级聊天：修复审批路由");
  returnBtn.props.onClick();
  assert.deepEqual(returnedParents, ["main-thread-1"]);

  const metaSpan = allNodes(subagentHeaderTree).find(
    (n) => n.props?.["data-testid"] === "active-subagent-header-meta"
  );
  assert.ok(metaSpan, "activeSubagentMeta should render compact subagent indicator");
  assert.match(textOf(metaSpan), /Explorer/);
  assert.match(textOf(metaSpan), /\(explorer\)/);
  assert.doesNotMatch(textOf(metaSpan), /@Explorer/, "Leading @ must be stripped in header meta");

  // Home route must never render parent-thread-breadcrumb
  const homeHeaderTree = hdrHarness.render(hdrMod.ThreadHeaderToolbar, {
    route: "home",
    activeThreadId: null,
    workspaceName: "repo",
    workspacePath: "D:/repo",
    onOpenChanges: () => {},
    showRightDrawer: false,
    onToggleRightDrawer: () => {},
    parentThreadId: "main-thread-1",
    onReturnToParentThread: () => {},
  });
  assert.equal(
    allNodes(homeHeaderTree).some((n) => n.props?.["data-testid"] === "parent-thread-breadcrumb"),
    false,
    "Home route must never render parent-thread-breadcrumb"
  );

  // 2. DiffDrawer: singleton "subagents" tab + per-subagent "backgroundAgent" closeable tabs
  const ddHarness = createReactHarness();
  const avatarMod = loadTsModule("src/components/SubagentAvatar.tsx", { react: ddHarness.React });
  const apMod = loadTsModule("src/components/ApprovalCenter.tsx", {
    react: ddHarness.React,
    "./Icons": iconStubs,
    "../bridge": { isTauriRuntime: () => false, tauriInvoke: async () => null },
  });
  const panelMod = loadTsModule("src/components/SubagentsPanel.tsx", {
    react: ddHarness.React,
    "../subagents": subagents,
    "./SubagentAvatar": avatarMod,
    "./ApprovalCenter": apMod,
    "./CommandExecutionCard": { CommandExecutionCard: stubComponent("CommandExecutionCard") },
    "./FileChangeCard": { FileChangeCard: stubComponent("FileChangeCard") },
    "./MarkdownView": { MarkdownView: stubComponent("MarkdownView") },
    "./ToolCallCards": { ToolCallCards: stubComponent("ToolCallCards") },
  });
  const ddMod = loadTsModule("src/components/DiffDrawer.tsx", {
    react: ddHarness.React,
    "@tauri-apps/api/core": { invoke: async () => null },
    "@tauri-apps/api/event": { listen: async () => () => {} },
    "./Icons": iconStubs,
    "./MarkdownView": { MarkdownView: stubComponent("MarkdownView") },
    "./FileDiscardDialog": { FileDiscardDialog: stubComponent("FileDiscardDialog") },
    "./NewTabPage": { NewTabPage: stubComponent("NewTabPage") },
    "./BrowserToolbar": { BrowserToolbar: stubComponent("BrowserToolbar") },
    "./SideChatPanel": { SideChatPanel: stubComponent("SideChatPanel") },
    "./SideChatCloseConfirmModal": { SideChatCloseConfirmModal: stubComponent("SideChatCloseConfirmModal") },
    "./SubagentAvatar": avatarMod,
    "./SubagentsPanel": panelMod,
    "../subagents": subagents,
    "../bridge": {
      isTauriRuntime: () => false,
      tauriInvoke: async () => null,
      tauriListen: async () => () => {},
      callAppServer: async () => ({}),
    },
    "../clipboard": { copyTextToClipboard: async () => true },
    "../gitMessageGeneration": { generateGitMessage: async () => "" },
    "../fileEditorSave": { saveFileEditorSnapshot: async () => ({}) },
    "../fsClient": {
      baseNameFsPath: (p) => String(p).split(/[\\/]/).pop() || "",
      createDirectory: async () => {},
      isBinaryBytes: () => false,
      joinFsPath: (...a) => a.join("/"),
      parentFsPath: (p) => String(p),
      readDirectory: async () => [],
      readFileBytes: async () => new Uint8Array(),
      removePath: async () => {},
      renamePath: async () => {},
      watchPath: async () => async () => {},
      writeFileText: async () => {},
    },
  });

  assert.equal(ddMod.backgroundAgentTabId("child-1"), "bg-agent:child-1");

  const subagentRows = [
    {
      conversationId: "child-1",
      parentConversationId: "parent-1",
      parentTurnKey: "pt-1",
      startedAtMs: Date.now() - 12000,
      objective: "Inspect approval deadlock",
      isCurrentParentTurn: true,
      canInteract: true,
      isClosed: false,
      displayName: "Explorer",
      agentRole: "explorer",
      spawnModel: "gpt-5.4",
      model: "gpt-5.4",
      reasoningEffort: "high",
      status: "waiting",
      statusSummary: null,
      lastAssistantMessageAtMs: null,
      recencyAtMs: Date.now() - 1000,
      showInlineActivity: false,
      diffStats: { linesAdded: 12, linesRemoved: 2 },
      hasPendingApproval: true,
    },
    {
      conversationId: "child-2",
      parentConversationId: "parent-1",
      parentTurnKey: "pt-1",
      startedAtMs: Date.now() - 60000,
      objective: "Read-only verification",
      isCurrentParentTurn: true,
      canInteract: false,
      isClosed: false,
      displayName: "Auditor",
      agentRole: null,
      spawnModel: "gpt-5.4",
      model: "gpt-5.4",
      reasoningEffort: "medium",
      status: "done",
      statusSummary: null,
      lastAssistantMessageAtMs: Date.now() - 40000,
      recencyAtMs: Date.now() - 40000,
      showInlineActivity: true,
      diffStats: null,
      hasPendingApproval: false,
    },
  ];
  const childApprovalReq = {
    id: 99,
    method: "item/commandExecution/requestApproval",
    params: { threadId: "child-1", turnId: "ct-1", itemId: "cmd-1", command: "rg approval src/" },
    generation: 1,
    responseDeliveryUnknown: false,
  };

  // 2a. Singleton "subagents" tab renders overview with active badge count
  const selectedLog = [];
  const subagentsTabTree = ddHarness.render(ddMod.DiffDrawer, {
    open: true,
    threadId: "parent-1",
    cwd: "D:/repo",
    gitStatus: null,
    onRefreshGit: () => {},
    onClose: () => {},
    initialTab: "subagents",
    subagents: subagentRows,
    subagentPendingRequests: [childApprovalReq],
    onSelectSubagent: (id, name) => selectedLog.push({ id, name }),
  });
  const subagentsTabPill = allNodes(subagentsTabTree).find(
    (n) => n.props?.role === "tab" && n.props?.["data-tab-kind"] === "subagents"
  );
  assert.ok(subagentsTabPill, "DiffDrawer must render singleton subagents tab pill");
  assert.match(textOf(subagentsTabPill), /子智能体/);
  assert.match(textOf(subagentsTabPill), /1/, "Singleton subagents tab badge shows 1 active subagent");

  const subagentsBody = allNodes(subagentsTabTree).find(
    (n) => n.props?.["data-testid"] === "diff-drawer-subagents-tab"
  );
  assert.ok(subagentsBody, "DiffDrawer must render SubagentsPanel body when activeKind === 'subagents'");
  assert.match(textOf(subagentsBody), /已开启 · 1/);
  assert.match(textOf(subagentsBody), /完成 · 1/);
  assert.match(textOf(subagentsBody), /Explorer/);

  // 2b. Per-subagent closeable "backgroundAgent" tabs with 14px SubagentAvatar, fallback title, approval & close
  const bgHarness = createReactHarness();
  const bgAvatarMod = loadTsModule("src/components/SubagentAvatar.tsx", { react: bgHarness.React });
  const bgApMod = loadTsModule("src/components/ApprovalCenter.tsx", {
    react: bgHarness.React,
    "./Icons": iconStubs,
    "../bridge": { isTauriRuntime: () => false, tauriInvoke: async () => null },
  });
  const bgPanelMod = loadTsModule("src/components/SubagentsPanel.tsx", {
    react: bgHarness.React,
    "../subagents": subagents,
    "./SubagentAvatar": bgAvatarMod,
    "./ApprovalCenter": bgApMod,
    "./CommandExecutionCard": { CommandExecutionCard: stubComponent("CommandExecutionCard") },
    "./FileChangeCard": { FileChangeCard: stubComponent("FileChangeCard") },
    "./MarkdownView": { MarkdownView: stubComponent("MarkdownView") },
    "./ToolCallCards": { ToolCallCards: stubComponent("ToolCallCards") },
  });
  const bgDdMod = loadTsModule("src/components/DiffDrawer.tsx", {
    react: bgHarness.React,
    "@tauri-apps/api/core": { invoke: async () => null },
    "@tauri-apps/api/event": { listen: async () => () => {} },
    "./Icons": iconStubs,
    "./MarkdownView": { MarkdownView: stubComponent("MarkdownView") },
    "./FileDiscardDialog": { FileDiscardDialog: stubComponent("FileDiscardDialog") },
    "./NewTabPage": { NewTabPage: stubComponent("NewTabPage") },
    "./BrowserToolbar": { BrowserToolbar: stubComponent("BrowserToolbar") },
    "./SideChatPanel": { SideChatPanel: stubComponent("SideChatPanel") },
    "./SideChatCloseConfirmModal": { SideChatCloseConfirmModal: stubComponent("SideChatCloseConfirmModal") },
    "./SubagentAvatar": bgAvatarMod,
    "./SubagentsPanel": bgPanelMod,
    "../subagents": subagents,
    "../bridge": {
      isTauriRuntime: () => false,
      tauriInvoke: async () => null,
      tauriListen: async () => () => {},
      callAppServer: async () => ({}),
    },
    "../clipboard": { copyTextToClipboard: async () => true },
    "../gitMessageGeneration": { generateGitMessage: async () => "" },
    "../fileEditorSave": { saveFileEditorSnapshot: async () => ({}) },
    "../fsClient": {
      baseNameFsPath: (p) => String(p).split(/[\\/]/).pop() || "",
      createDirectory: async () => {},
      isBinaryBytes: () => false,
      joinFsPath: (...a) => a.join("/"),
      parentFsPath: (p) => String(p),
      readDirectory: async () => [],
      readFileBytes: async () => new Uint8Array(),
      removePath: async () => {},
      renamePath: async () => {},
      watchPath: async () => async () => {},
      writeFileText: async () => {},
    },
  });

  const closedBgIds = [];
  const openedMainIds = [];
  const bgTree = bgHarness.render(bgDdMod.DiffDrawer, {
    open: true,
    threadId: "parent-1",
    cwd: "D:/repo",
    gitStatus: null,
    onRefreshGit: () => {},
    onClose: () => {},
    initialTab: "backgroundAgent",
    activeBackgroundAgentId: "child-1",
    backgroundAgentTabs: [
      { conversationId: "child-1", displayName: "Explorer" },
      { conversationId: "child-untitled" },
    ],
    subagents: subagentRows,
    subagentPendingRequests: [childApprovalReq],
    onRespondSubagentRequest: () => {},
    onRespondSubagentRequestError: () => {},
    onCloseBackgroundAgentTab: (id) => closedBgIds.push(id),
    onOpenSubagentInMainView: (id) => openedMainIds.push(id),
  });

  const bgTab1 = allNodes(bgTree).find(
    (n) =>
      n.props?.role === "tab" &&
      n.props?.["data-tab-kind"] === "backgroundAgent" &&
      n.props?.["data-background-agent-id"] === "child-1"
  );
  const bgTabUntitled = allNodes(bgTree).find(
    (n) =>
      n.props?.role === "tab" &&
      n.props?.["data-tab-kind"] === "backgroundAgent" &&
      n.props?.["data-background-agent-id"] === "child-untitled"
  );
  assert.ok(bgTab1, "backgroundAgent tab pill for child-1 must exist");
  assert.match(textOf(bgTab1), /Explorer/);
  const tab1Avatar = allNodes(bgTab1).find(
    (n) => n.type === "svg" && n.props?.["data-subagent-avatar-index"] !== undefined
  );
  assert.ok(tab1Avatar, "backgroundAgent tab pill must use SubagentAvatar");
  assert.equal(tab1Avatar.props.width, 14, "backgroundAgent tab SubagentAvatar must be 14px");

  assert.ok(bgTabUntitled, "backgroundAgent tab pill for untitled agent must exist");
  assert.match(
    textOf(bgTabUntitled),
    /后台智能体/,
    "Untitled backgroundAgent tab must fall back to Official 后台智能体"
  );

  const bgBody = allNodes(bgTree).find(
    (n) => n.props?.["data-testid"] === "diff-drawer-background-agent-tab"
  );
  assert.ok(bgBody, "Active backgroundAgent tab must render BackgroundAgentTranscriptView");
  assert.match(
    textOf(bgBody),
    /是否要让 Explorer 运行此命令？/,
    "Child approval must render inside BackgroundAgentTranscriptView with actor prompt"
  );
  assert.ok(
    allNodes(bgBody).some((n) => n.type === "textarea"),
    "Interactive open background agent must render controlled composer textarea"
  );

  // Clicking 在主视图打开 triggers onOpenSubagentInMainView("child-1")
  const openMainBtn = allNodes(bgBody).find(
    (n) => n.type === "button" && textOf(n).includes("主视图")
  );
  assert.ok(openMainBtn, "Standalone background agent header must expose 在主视图打开 button");
  openMainBtn.props.onClick();
  assert.deepEqual(openedMainIds, ["child-1"]);

  // Clicking tab close button invokes onCloseBackgroundAgentTab("child-1")
  const closeSpan = allNodes(bgTab1).find((n) => n.props?.className === "diff-tab-close");
  assert.ok(closeSpan, "backgroundAgent tab must be closable");
  closeSpan.props.onClick({ stopPropagation() {} });
  assert.deepEqual(closedBgIds, ["child-1"]);

  // 2c. Read-only subagent tab hides composer; closed interactive subagent shows closed guard
  // Re-render twice to flush the activeBackgroundAgentId useEffect state update on the mounted DiffDrawer
  const readonlyProps = {
    open: true,
    threadId: "parent-1",
    cwd: "D:/repo",
    gitStatus: null,
    onRefreshGit: () => {},
    onClose: () => {},
    initialTab: "backgroundAgent",
    activeBackgroundAgentId: "child-2",
    backgroundAgentTabs: [{ conversationId: "child-2", displayName: "Auditor" }],
    subagents: subagentRows,
  };
  bgHarness.render(bgDdMod.DiffDrawer, readonlyProps);
  const readonlyBgTree = bgHarness.render(bgDdMod.DiffDrawer, readonlyProps);
  const readonlyBody = allNodes(readonlyBgTree).find(
    (n) => n.props?.["data-testid"] === "diff-drawer-background-agent-tab"
  );
  assert.ok(readonlyBody, "Read-only background agent tab must mount");
  assert.ok(
    allNodes(readonlyBody).some((n) => n.props?.["data-testid"] === "bg-agent-readonly-footer"),
    "Read-only background agent tab must show readonly footer"
  );
  assert.equal(
    allNodes(readonlyBody).some((n) => n.type === "textarea"),
    false,
    "Read-only background agent tab must not render composer textarea"
  );

  const closedProps = {
    open: true,
    threadId: "parent-1",
    cwd: "D:/repo",
    gitStatus: null,
    onRefreshGit: () => {},
    onClose: () => {},
    initialTab: "backgroundAgent",
    activeBackgroundAgentId: "child-1",
    backgroundAgentTabs: [{ conversationId: "child-1", displayName: "Explorer" }],
    subagents: [{ ...subagentRows[0], isClosed: true }],
  };
  bgHarness.render(bgDdMod.DiffDrawer, closedProps);
  const closedBgTree = bgHarness.render(bgDdMod.DiffDrawer, closedProps);
  assert.match(
    textOf(closedBgTree),
    /请让上级智能体继续运行子智能体，以继续对话/,
    "Closed interactive background agent tab must surface Official closedAgentError guard"
  );
}

// ============================================================================
// Scenario 8 (Phase 2 Step 2): App.tsx Full P14 Subagents Wiring Invariants
// ============================================================================
{
  const appSrc = fs.readFileSync("src/App.tsx", "utf8");

  // 1. G04: Descendant discovery (`ancestorThreadId` + `subAgentThreadSpawn` + `parentThreadId` fallback) & sidebar filter
  assert.match(appSrc, /ancestorThreadId:\s*targetParentId/);
  assert.match(appSrc, /sourceKinds:\s*\["subAgentThreadSpawn"\]/);
  assert.match(appSrc, /parentThreadId:\s*current\.id/);
  assert.match(appSrc, /if\s*\(isSubagentThread\(thread\)\)\s*continue;/);

  // 2. G01: Live non-active child notification routing + THREAD_STARTED handling
  assert.match(appSrc, /method === NOTIFICATION\.THREAD_STARTED/);
  assert.match(appSrc, /isSubagentThread\(startedThread\)/);
  assert.match(appSrc, /applySubagentNotification\(prev,\s*payload,\s*\{\s*watchedThreadIds:\s*new Set\(\[eventThreadId\]\)/);
  assert.match(appSrc, /\[P13 Step 3 hook\]/);

  // 3. G02 & G03: Child approval surfacing, submitServerResponse descendant guard & child turn/interrupt
  assert.match(appSrc, /selectFirstBackgroundSubagentApproval\(derivedSubagentRows,\s*pendingRequests\)/);
  assert.match(appSrc, /isActiveOrDescendantSubagent/);
  assert.match(appSrc, /const handleInterruptActiveApprovalTurn = useCallback/);
  assert.match(appSrc, /await handleInterruptSubagent\(childTid,\s*childTurnId\)/);
  assert.match(appSrc, /actorName=\{activeApprovalActorName\}/);
  assert.match(appSrc, /actorThreadId=\{activeApprovalActorThreadId\}/);
  assert.match(appSrc, /onOpenActorThread=\{handleOpenSubagentTab\}/);

  // 4. G05/G08/G09/G10/G12: Tray, DiffDrawer, ThreadHeaderToolbar, Timeline, Live Agents, StatusDialog & Main-view Guards
  assert.match(appSrc, /<ComposerBackgroundSubagentsTray[\s\S]*?rows=\{derivedSubagentRows\}[\s\S]*?onOpenSubagent=\{handleOpenSubagentTab\}[\s\S]*?onStopAll=\{handleStopAllSubagents\}/);
  assert.match(appSrc, /liveAgents=\{composerLiveAgents\}/);
  assert.match(appSrc, /for\s*\(const row of derivedSubagentRows\)/);
  assert.match(appSrc, /parentThreadId=\{activeThreadSubagentParentId\}/);
  assert.match(appSrc, /parentThreadTitle=\{activeSubagentParentTitle\}/);
  assert.match(appSrc, /onReturnToParentThread=\{selectThread\}/);
  assert.match(appSrc, /activeSubagentMeta=\{activeSubagentHeaderMeta\}/);
  assert.match(appSrc, /hasActiveSubagents=\{hasActiveSubagents\}/);
  assert.match(appSrc, /hasPendingSubagentApproval=\{hasPendingSubagentApproval\}/);
  assert.match(appSrc, /backgroundAgentTabs=\{activeBackgroundAgentTabs\}/);
  assert.match(appSrc, /onSendSubagentMessage=\{handleSendSubagentMessage\}/);
  assert.match(appSrc, /onInterruptSubagent=\{handleInterruptSubagent\}/);
  assert.match(appSrc, /onOpenSubagentInMainView=\{\(cid\)\s*=>/);
  assert.match(appSrc, /if\s*\(activeSubagentIsClosed\)\s*\{\s*showAppToast\(CLOSED_SUBAGENT_ERROR_MESSAGE/);
  assert.match(appSrc, /data-testid="main-subagent-readonly-footer"/);
  assert.match(appSrc, /!showPopoutModal && renderThreadComposer\(\)/);
  assert.match(appSrc, /!showPopoutModal && renderApprovals\(\)/);

  // 5. Verify ComposerBackgroundSubagentsTray mounts between renderApprovals() and renderThreadComposer()
  const dockStart = appSrc.indexOf('<div className="floating-composer-inner">');
  const dockSlice = appSrc.slice(dockStart, dockStart + 1400);
  const idxApprovals = dockSlice.indexOf("renderApprovals()");
  const idxTray = dockSlice.indexOf("<ComposerBackgroundSubagentsTray");
  const idxComposer = dockSlice.indexOf("renderThreadComposer()");
  assert.ok(idxApprovals > 0 && idxTray > idxApprovals && idxComposer > idxTray,
    "ComposerBackgroundSubagentsTray must be mounted below ApprovalCenter and above ComposerBox");
}

console.log(
  "PASS P14 Phase 1A+1B+1C+2A+2B Subagents verification: pure store & live notification routing, zero cross-thread pollution, 9-tool zh-CN activity items & grouping, ThreadActivityTimeline subagent grouping & collapse guards, child approval actor surfacing, Composer background subagents tray, SubagentsPanel overview/detail/closed/readonly, ProjectSourcesPopover subagents section, CodexSidebar subAgent exclusion, ThreadSummary subagent fields, @/+ 在线智能体/自定义智能体 autocomplete, ThreadHeaderToolbar ← 父级聊天 breadcrumb, DiffDrawer subagents/backgroundAgent workbench tabs, and full App.tsx P14 runtime wiring"
);
