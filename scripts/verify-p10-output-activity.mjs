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
    if (node == null || typeof node === "boolean" || typeof node === "string" || typeof node === "number") {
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
    const context = {
      exports: mod.exports,
      module: mod,
      console,
      setTimeout,
      clearTimeout,
      URL: globalThis.URL,
      Blob: globalThis.Blob,
      CustomEvent: globalThis.CustomEvent,
      require(specifier) {
        const resolved = resolveTs(abs, specifier);
        if (resolved.virtual) return overrides[resolved.virtual];
        if (resolved.css) return {};
        return load(resolved.file);
      },
    };
    vm.runInNewContext(js, context, { filename: abs });
    return mod.exports;
  }
  return load(filePath);
}

const allNodes = (node) => {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(allNodes);
  return [node, ...(Array.isArray(node.children) ? node.children.flatMap(allNodes) : [])];
};

const textOf = (node) => {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (typeof node === "object" && Array.isArray(node.children)) return node.children.map(textOf).join("");
  return "";
};

const hasClass = (node, cls) =>
  typeof node?.props?.className === "string" && node.props.className.split(/\s+/).includes(cls);

const iconStubs = new Proxy(
  {},
  { get: (_, name) => () => ({ type: `icon-${String(name)}`, props: {}, children: [] }) }
);

// ============================================================================
// 1. ThreadActivityTimeline: compact elapsed, interrupted turns, Reasoning block
// ============================================================================
{
  const harness = createReactHarness();
  const timelineMod = loadTsModule("src/components/ThreadActivityTimeline.tsx", {
    react: harness.React,
    "./Icons": iconStubs,
  });
  const {
    formatCompactElapsed,
    formatInterruptedTurnLabel,
    formatReasoningLabel,
    extractReasoningHeading,
    summarizeActivityGroup,
    partitionTurnTimeline,
    ReasoningActivityBlock,
    ThreadActivityTimeline,
  } = timelineMod;

  // Plan items NEVER trigger turn disclosure or get swallowed into collapsedUnits (Official Turn 2 parity)
  {
    const planOnlyPreFinalTurn = {
      id: "turn-plan-only",
      status: "completed",
      durationMs: 3000,
      items: [
        { id: "item-p2", type: "plan", text: "# 输出区像素对齐计划\n1. 移除标题栏" },
        { id: "item-a2", type: "agentMessage", text: "已核对全部 24 项检查清单。" },
      ],
    };
    const partPlanOnly = partitionTurnTimeline(planOnlyPreFinalTurn);
    assert.equal(partPlanOnly.shouldAllowCollapse, false, "plan-only pre-final turn must NOT collapse under 用时 disclosure");
    assert.equal(partPlanOnly.collapsedUnits.length, 0);
    assert.equal(partPlanOnly.visibleUnits.length, 2);

    // Mounted check: no `用时 3s` button, and null-rendered plan leaves no phantom wrapper div
    const planHarness = createReactHarness();
    const { ThreadActivityTimeline: PlanTimeline } = loadTsModule(
      "src/components/ThreadActivityTimeline.tsx",
      { react: planHarness.React, "./Icons": iconStubs }
    );
    const treePlan = planHarness.render(PlanTimeline, {
      turn: planOnlyPreFinalTurn,
      renderItem: (item) =>
        item.type === "plan"
          ? null
          : planHarness.React.createElement("div", { className: "final-msg" }, item.text),
    });
    assert.equal(
      allNodes(treePlan).find((n) => Object.hasOwn(n.props ?? {}, "data-turn-disclosure-button")),
      undefined,
      "no spurious 用时 disclosure when only plan precedes agentMessage"
    );
    assert.equal(
      allNodes(treePlan).filter((n) => hasClass(n, "timeline-standalone-item")).length,
      1,
      "null-rendered plan must not emit an empty .timeline-standalone-item wrapper div"
    );

    // Turn with real commands AND a plan before final answer: commands collapse, plan stays visible
    const mixedPlanTurn = {
      id: "turn-cmd-and-plan",
      status: "completed",
      durationMs: 12_000,
      items: [
        { id: "c1", type: "commandExecution", status: "completed", command: "git status" },
        { id: "c2", type: "commandExecution", status: "completed", command: "npm test" },
        { id: "item-p3", type: "plan", text: "# 实施计划" },
        { id: "item-a3", type: "agentMessage", text: "计划已就绪。" },
      ],
    };
    const partMixed = partitionTurnTimeline(mixedPlanTurn);
    assert.equal(partMixed.shouldAllowCollapse, true);
    assert.equal(partMixed.disclosureLabel, "用时 12s");
    assert.equal(
      partMixed.collapsedUnits.some((u) => u.kind === "standalone" && u.item.type === "plan"),
      false,
      "plan item must never enter collapsedUnits"
    );
    assert.equal(
      partMixed.visibleUnits.some((u) => u.kind === "standalone" && u.item.type === "plan"),
      true,
      "plan item remains visible outside collapsedUnits"
    );
  }

  // Compact elapsed matches Official 26.1120 (`12s`, `1m 15s`, `1h 2m`)
  assert.equal(formatCompactElapsed(12_000), "12s");
  assert.equal(formatCompactElapsed(75_000), "1m 15s");
  assert.equal(formatCompactElapsed(3_720_000), "1h 2m");
  assert.equal(formatInterruptedTurnLabel(12_000), "你已停止，已用时 12s");
  assert.equal(formatInterruptedTurnLabel(null), "你已停止");

  // Interrupted turn renders `你已停止，已用时 {time}` in the timeline DOM
  const interruptedTree = harness.render(ThreadActivityTimeline, {
    turn: {
      id: "turn-stop",
      status: "interrupted",
      durationMs: 12_400,
      items: [
        { id: "c1", type: "commandExecution", status: "interrupted", command: "npm test" },
      ],
    },
    renderItem: (item) => harness.React.createElement("div", { key: item.id }, item.command),
  });
  const stoppedNode = allNodes(interruptedTree).find(
    (n) => n.props?.["data-turn-stopped-status"] === "true"
  );
  assert.ok(stoppedNode, "interrupted turn mounts stopped status row");
  assert.equal(textOf(stoppedNode), "你已停止，已用时 12s");

  // Thought-only activity group uses Official `已思考 {elapsed}` / `已完成思考`
  assert.equal(
    summarizeActivityGroup([{ id: "r1", type: "reasoning", text: "分析代码" }], { durationMs: 12_000 }).label,
    "已思考 12s"
  );
  assert.equal(
    summarizeActivityGroup([{ id: "r1", type: "reasoning", text: "分析代码" }]).label,
    "已完成思考"
  );

  // ReasoningActivityBlock: streaming heading + 140px fade preview -> completed borderless toggle
  assert.equal(extractReasoningHeading("先看结构\n**检查格式化函数**\n继续分析"), "检查格式化函数");
  assert.equal(formatReasoningLabel({ isThinking: true, title: "检查格式化函数" }), "检查格式化函数");
  assert.equal(formatReasoningLabel({ isThinking: true }), "正在思考");
  assert.equal(formatReasoningLabel({ isThinking: false, durationMs: 12_000 }), "已思考 12s");
  assert.equal(formatReasoningLabel({ isThinking: false }), "已完成思考");

  const rHarness = createReactHarness();
  const { ReasoningActivityBlock: ReasoningComp } = loadTsModule(
    "src/components/ThreadActivityTimeline.tsx",
    { react: rHarness.React, "./Icons": iconStubs }
  );

  // Empty completed reasoning renders nothing
  assert.equal(
    rHarness.render(ReasoningComp, { text: "   ", isThinking: false }),
    null,
    "empty completed reasoning renders null"
  );

  // Streaming reasoning displays extracted heading + shimmer + streaming fade preview
  const rLiveHarness = createReactHarness();
  const { ReasoningActivityBlock: LiveReasoning } = loadTsModule(
    "src/components/ThreadActivityTimeline.tsx",
    { react: rLiveHarness.React, "./Icons": iconStubs }
  );
  let rTree = rLiveHarness.render(LiveReasoning, {
    text: "**核对时间格式**\n检查 src/formatter.ts 第 1-7 行",
    isThinking: true,
  });
  assert.equal(textOf(allNodes(rTree).find((n) => hasClass(n, "reasoning-activity-label"))), "核对时间格式");
  assert.ok(
    allNodes(rTree).some((n) => n.props?.["data-reasoning-streaming-preview"] === "true"),
    "streaming reasoning renders 140px fade preview"
  );

  // Completed reasoning collapses by default with `已思考 12s`, expands cleanly on click
  rTree = rLiveHarness.render(LiveReasoning, {
    text: "**核对时间格式**\n检查 src/formatter.ts 第 1-7 行",
    isThinking: false,
    durationMs: 12_000,
  });
  const toggleBtn = allNodes(rTree).find((n) => n.props?.["data-reasoning-toggle"] === "true");
  assert.equal(textOf(toggleBtn), "已思考 12s");
  assert.equal(toggleBtn.props["aria-expanded"], false);
  assert.equal(allNodes(rTree).find((n) => n.props?.["data-reasoning-body"] === "true"), undefined);
  toggleBtn.props.onClick();
  rTree = rLiveHarness.render(LiveReasoning, {
    text: "**核对时间格式**\n检查 src/formatter.ts 第 1-7 行",
    isThinking: false,
    durationMs: 12_000,
  });
  assert.ok(
    allNodes(rTree).some((n) => n.props?.["data-reasoning-body"] === "true"),
    "clicking reasoning trigger expands full reasoning prose"
  );
}

// ============================================================================
// 2. CommandExecutionCard: live terminalInteraction buffering & display
// ============================================================================
{
  const harness = createReactHarness();
  const { CommandExecutionCard, parseTerminalInteractionStdin } = loadTsModule(
    "src/components/CommandExecutionCard.tsx",
    { react: harness.React, "./Icons": iconStubs }
  );

  // Official stdin line-buffering behavior (\r/\n commit, \b backspace, \x03 Ctrl+C clear)
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const step1 = parseTerminalInteractionStdin("", "npm te");
  assert.deepEqual(clone(step1), { commands: [], inputBuffer: "npm te" });
  const step2 = parseTerminalInteractionStdin(step1.inputBuffer, "sx\bt\r\n");
  assert.deepEqual(clone(step2), { commands: ["npm test"], inputBuffer: "" });
  const step3 = parseTerminalInteractionStdin("aborted cmd", "\x03git status\n");
  assert.deepEqual(clone(step3), { commands: ["git status"], inputBuffer: "" });

  const props = {
    item: {
      id: "cmd-pty-1",
      type: "commandExecution",
      status: "inProgress",
      command: "python3",
      aggregatedOutput: ">>> ",
      terminalInteractions: [{ stdin: "print(1 + 1)\n" }],
    },
    turnStatus: "running",
  };
  let tree = harness.render(CommandExecutionCard, props);
  const expandBtn = allNodes(tree).find((n) => Object.hasOwn(n.props ?? {}, "data-command-expand"));
  expandBtn.props.onClick();
  tree = harness.render(CommandExecutionCard, props);
  assert.ok(
    allNodes(tree).some((n) => n.props?.["data-terminal-interaction-active"] === "true"),
    "running interactive command shows live terminal interaction badge"
  );
  const interactionBox = allNodes(tree).find(
    (n) => n.props?.["data-terminal-interactions"] === "true"
  );
  assert.ok(interactionBox, "expanded command mounts terminal interaction history");
  assert.match(textOf(interactionBox), /print\(1 \+ 1\)/);
}

// ============================================================================
// 3. TurnDiffPanel (Official AoaQ): compact 3-file cap, no refresh, revert & view changes
// ============================================================================
{
  const harness = createReactHarness();
  const { TurnDiffPanel } = loadTsModule("src/components/TurnDiffPanel.tsx", {
    react: harness.React,
    "./Icons": iconStubs,
    "../fsClient": {
      baseNameFsPath: (p) => String(p || "").split(/[\\/]/).at(-1) || "",
    },
  });

  const viewed = [];
  const opened = [];
  let revertedCount = 0;

  const fiveFiles = [1, 2, 3, 4, 5].map((n) => ({
    path: `src/file-${n}.ts`,
    kind: n === 5 ? "add" : "update",
    diff: `@@ -1,1 +1,2 @@\n-old ${n}\n+new ${n}\n+extra ${n}\n`,
  }));

  const props = {
    files: fiveFiles,
    onOpenFile: (p) => opened.push(p),
    onViewChanges: (p) => viewed.push(p ?? "__all__"),
    onRevert: () => {
      revertedCount += 1;
    },
  };

  let tree = harness.render(TurnDiffPanel, props);
  assert.equal(
    allNodes(tree).find((n) => n.props?.["aria-label"] === "刷新变更"),
    undefined,
    "Official TurnDiffPanel removes non-official refresh button"
  );
  assert.equal(
    allNodes(tree).filter((n) => hasClass(n, "turn-diff-file")).length,
    3,
    "TurnDiffPanel displays at most 3 files before expanding"
  );
  const showMoreBtn = allNodes(tree).find((n) => Object.hasOwn(n.props ?? {}, "data-turn-diff-show-more"));
  assert.equal(textOf(showMoreBtn), "再显示 2 个文件");
  showMoreBtn.props.onClick();
  tree = harness.render(TurnDiffPanel, props);
  assert.equal(allNodes(tree).filter((n) => hasClass(n, "turn-diff-file")).length, 5);
  assert.equal(
    textOf(allNodes(tree).find((n) => Object.hasOwn(n.props ?? {}, "data-turn-diff-show-more"))),
    "收起文件"
  );

  // Header `查看更改`, row plain click -> onViewChanges, row Ctrl+Click -> onOpenFile, `撤销` -> onRevert
  allNodes(tree)
    .find((n) => Object.hasOwn(n.props ?? {}, "data-turn-diff-view-changes"))
    .props.onClick();
  assert.deepEqual(viewed, ["__all__"]);

  const firstRowBtn = allNodes(tree).find((n) => hasClass(n, "turn-diff-file-toggle"));
  firstRowBtn.props.onClick({ ctrlKey: false, metaKey: false });
  assert.deepEqual(viewed, ["__all__", "src/file-1.ts"]);
  firstRowBtn.props.onClick({ ctrlKey: true, metaKey: false });
  assert.deepEqual(opened, ["src/file-1.ts"]);

  const revertBtn = allNodes(tree).find((n) => Object.hasOwn(n.props ?? {}, "data-turn-diff-revert"));
  assert.equal(textOf(revertBtn), "撤销");
  revertBtn.props.onClick();
  assert.equal(revertedCount, 1);

  // When onRevert is omitted, button is honestly omitted
  const noRevertTree = harness.render(TurnDiffPanel, { files: fiveFiles.slice(0, 1) });
  assert.equal(
    allNodes(noRevertTree).find((n) => Object.hasOwn(n.props ?? {}, "data-turn-diff-revert")),
    undefined
  );
  assert.equal(
    textOf(allNodes(noRevertTree).find((n) => hasClass(n, "turn-diff-title"))),
    "已编辑 file-1.ts"
  );
}

// ============================================================================
// 4. PlanPanel (nB1X) & ProposedPlanCard (CQTg)
// ============================================================================
{
  const copiedValues = [];
  const downloadedValues = [];
  const harness = createReactHarness();
  const { PlanPanel, ProposedPlanCard } = loadTsModule("src/components/PlanPanel.tsx", {
    react: harness.React,
    "./Icons": iconStubs,
    "../clipboard": {
      copyTextToClipboard: async (val) => {
        copiedValues.push(val);
        return true;
      },
    },
    "./MarkdownView": {
      MarkdownView: ({ content }) =>
        harness.React.createElement("div", { className: "mock-markdown" }, content),
    },
  });

  // PlanPanel: Official `第 X / Y 步` blue-donut compact pill
  const todoTree = harness.render(PlanPanel, {
    steps: [
      { id: "s1", step: "梳理规格", status: "completed" },
      { id: "s2", step: "实现活动流", status: "in_progress" },
      { id: "s3", step: "运行验收", status: "pending" },
    ],
    defaultCollapsed: true,
  });
  const counterNode = allNodes(todoTree).find(
    (n) => n.props?.["data-plan-step-counter"] === "true"
  );
  assert.equal(textOf(counterNode), "第 2 / 3 步");
  assert.ok(allNodes(todoTree).some((n) => hasClass(n, "plan-donut-icon")));

  // ProposedPlanCard: Official CQTg rounded card, 4 icons, honest disabled feedback, collapse fade toggle
  const planMd = "# 输出区像素对齐计划\n\n1. 移除非官方标题栏\n2. 统一消息流宽度";
  const planProps = {
    content: planMd,
    completed: true,
    onDownload: (md) => downloadedValues.push(md),
  };
  let planTree = harness.render(ProposedPlanCard, planProps);
  assert.equal(planTree.props["data-collapsed"], "true");
  assert.equal(
    textOf(allNodes(planTree).find((n) => hasClass(n, "proposed-plan-title"))),
    "计划"
  );

  const downloadBtn = allNodes(planTree).find((n) => n.props?.["data-plan-action"] === "download");
  const copyBtn = allNodes(planTree).find((n) => n.props?.["data-plan-action"] === "copy");
  const feedbackBtn = allNodes(planTree).find((n) => n.props?.["data-plan-action"] === "feedback");
  const expandBtn = allNodes(planTree).find((n) => n.props?.["data-plan-action"] === "expand");

  assert.equal(downloadBtn.props.disabled, false);
  assert.equal(copyBtn.props.disabled, false);
  assert.equal(feedbackBtn.props.disabled, true, "unsupported feedback icon must be honestly disabled");
  assert.match(feedbackBtn.props.title, /暂不支持/);
  assert.equal(expandBtn.props["aria-expanded"], false);

  downloadBtn.props.onClick();
  assert.deepEqual(downloadedValues, [planMd]);
  await copyBtn.props.onClick();
  assert.deepEqual(copiedValues, [planMd]);

  // Body starts collapsed with fade class; clicking expand opens full preview
  const bodyBefore = allNodes(planTree).find((n) => n.props?.["data-proposed-plan-body"] === "true");
  assert.ok(hasClass(bodyBefore, "is-collapsed"));
  expandBtn.props.onClick();
  planTree = harness.render(ProposedPlanCard, planProps);
  assert.equal(planTree.props["data-collapsed"], "false");
  const bodyAfter = allNodes(planTree).find((n) => n.props?.["data-proposed-plan-body"] === "true");
  assert.equal(hasClass(bodyAfter, "is-collapsed"), false);
}

// ============================================================================
// 5. WebSearchActivityRow, SystemEventActivityRow & Zero-Emoji / Zero-Bilingual Audit
// ============================================================================
{
  const harness = createReactHarness();
  const { WebSearchActivityRow, SystemEventActivityRow, formatSystemEventText } = loadTsModule(
    "src/components/ToolCallCards.tsx",
    { react: harness.React, "./Icons": iconStubs }
  );

  const wsTree = harness.render(WebSearchActivityRow, {
    item: {
      id: "ws1",
      type: "webSearch",
      status: "completed",
      query: "tauri v2 window",
      results: [{ title: "Tauri v2 Docs" }],
    },
  });
  assert.match(textOf(wsTree), /已搜索网页/);
  assert.match(textOf(wsTree), /tauri v2 window/);
  assert.doesNotMatch(textOf(wsTree), /🔎/);

  assert.equal(formatSystemEventText({ type: "contextCompaction" }), "上下文已自动压缩");
  assert.equal(formatSystemEventText({ type: "enteredReviewMode" }), "已进入代码审查模式");
  assert.equal(formatSystemEventText({ type: "exitedReviewMode" }), "已退出代码审查模式");
  assert.equal(formatSystemEventText({ type: "sleep", durationMs: 5000 }), "等待操作完成 · 5s");

  const sysTree = harness.render(SystemEventActivityRow, {
    item: { id: "s1", type: "contextCompaction" },
  });
  assert.equal(textOf(sysTree), "上下文已自动压缩");
}

// Audit all Track O2 owned TSX files: zero raw emojis, zero Chinese+English mixed parentheses
const OWNED_TSX = [
  "src/components/ThreadActivityTimeline.tsx",
  "src/components/CommandExecutionCard.tsx",
  "src/components/FileChangeCard.tsx",
  "src/components/TurnDiffPanel.tsx",
  "src/components/PlanPanel.tsx",
  "src/components/McpCallCard.tsx",
  "src/components/ToolCallCards.tsx",
  "src/components/GeneratedImageCard.tsx",
];

const FORBIDDEN_EMOJIS = /[🔎🖼️🗜️🔍🪝💤⚡📋🔄🌿⏪]/u;
const FORBIDDEN_BILINGUAL = /\((?:Context compacted|Entered review mode|Exited review mode|Goal achieved|Bookmark|Fork)\)/;

for (const relPath of OWNED_TSX) {
  const src = fs.readFileSync(relPath, "utf8");
  assert.equal(FORBIDDEN_EMOJIS.test(src), false, `${relPath} must not contain raw UI emojis`);
  assert.equal(FORBIDDEN_BILINGUAL.test(src), false, `${relPath} must not contain bilingual English parentheses`);
}

// CSS parity checks for OutputActivityCards.css & CommandExecutionCard.css
const outputCss = fs.readFileSync("src/components/OutputActivityCards.css", "utf8");
assert.match(outputCss, /\.reasoning-activity-body\.is-streaming-preview\s*\{[\s\S]*?max-height:\s*140px;/);
assert.match(outputCss, /\.proposed-plan-card\s*\{[\s\S]*?border-radius:\s*16px;/);
assert.match(outputCss, /\.proposed-plan-body\.is-collapsed\s*\{[\s\S]*?mask-image:\s*linear-gradient/);
assert.match(outputCss, /section\.turn-diff-panel\s*\{[\s\S]*?border-radius:\s*16px;/);
assert.match(
  outputCss,
  /section\.file-change-card,\s*section\.file-change-card\[data-expanded\]\s*\{[\s\S]*?background:\s*transparent;[\s\S]*?border:\s*0;/
);
assert.match(outputCss, /div\.mcp-call-card\s*\{[\s\S]*?border:\s*0;[\s\S]*?background:\s*transparent;/);
assert.match(outputCss, /\[data-theme="light"\]\s*\{/);

const turnDiffCss = fs.readFileSync("src/components/TurnDiffPanel.css", "utf8");
assert.doesNotMatch(
  turnDiffCss,
  /section\.file-change-card\s*\{[^}]*border:\s*1px solid/,
  "TurnDiffPanel.css must not override FileChangeCard with a heavy bordered box"
);

const cmdCss = fs.readFileSync("src/components/CommandExecutionCard.css", "utf8");
assert.match(cmdCss, /\[data-theme="light"\]\s+div\.command-exec-card\s*\{[\s\S]*?--cmd-bg:\s*#ffffff;/);

console.log(
  "PASS P10 Track O2 output activity parity: compact elapsed (12s / 1m 15s), interrupted status, reasoning 140px fade preview, CommandExecution terminalInteraction & light mode, borderless FileChange/MCP/Tool/WebSearch/SystemEvent/Image rows, compact AoaQ TurnDiff, nB1X Todo pill, CQTg ProposedPlanCard, and zero-emoji audit"
);
