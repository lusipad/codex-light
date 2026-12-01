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

// Lightweight stateful React harness supporting nested function components with isolated hook state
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

// ============================================================================
// 1. src/commandDisplay.ts — Shell wrapper unwrapping, shell detection & heuristics
// ============================================================================
const commandDisplay = loadTsModule("src/commandDisplay.ts");
const {
  detectShellLabel,
  unwrapShellCommand,
  formatCommandSummary,
  classifyCommandHeuristic,
  expandCommandItem,
} = commandDisplay;

const UNWRAP_MATRIX = [
  {
    raw: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'git status --short --branch'`,
    display: "git status --short --branch",
    shell: "PowerShell",
    unwrapped: true,
    heuristic: "command",
  },
  {
    raw: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command "rg -n -i 'plcopen|validation'"`,
    display: "rg -n -i 'plcopen|validation'",
    shell: "PowerShell",
    unwrapped: true,
    heuristic: "search",
  },
  {
    raw: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'Get-Content -LiteralPath CLAUDE.md -TotalCount 80'`,
    display: "Get-Content -LiteralPath CLAUDE.md -TotalCount 80",
    shell: "PowerShell",
    unwrapped: true,
    heuristic: "read",
  },
  {
    raw: `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "Get-ChildItem src"`,
    display: "Get-ChildItem src",
    shell: "PowerShell",
    unwrapped: true,
    heuristic: "listFiles",
  },
  {
    raw: `C:\\Program Files\\PowerShell\\7\\pwsh.exe -NoLogo -c 'npm run build'`,
    display: "npm run build",
    shell: "PowerShell",
    unwrapped: true,
    heuristic: "command",
  },
  {
    raw: ["C:\\Program Files\\PowerShell\\7\\pwsh.exe", "-NoProfile", "-Command", "git diff --stat"],
    display: "git diff --stat",
    shell: "PowerShell",
    unwrapped: true,
    heuristic: "command",
  },
  {
    raw: `cmd.exe /d /s /c "dir /b src"`,
    display: "dir /b src",
    shell: "cmd",
    unwrapped: true,
    heuristic: "listFiles",
  },
  {
    raw: `/bin/bash -lc 'npm test'`,
    display: "npm test",
    shell: "bash",
    unwrapped: true,
    heuristic: "command",
  },
  {
    raw: `zsh -lc "echo \\"hello world\\""`,
    display: `echo "hello world"`,
    shell: "zsh",
    unwrapped: true,
    heuristic: "command",
  },
  {
    raw: `cmd /c "pwsh -Command 'git status'"`,
    display: "git status",
    shell: "PowerShell",
    unwrapped: true,
    heuristic: "command",
  },
  {
    raw: `pwsh -Command "'foo' && 'bar'"`,
    display: `'foo' && 'bar'`,
    shell: "PowerShell",
    unwrapped: true,
    heuristic: "command",
  },
  {
    raw: "raw command",
    display: "raw command",
    shell: "Shell",
    unwrapped: false,
    heuristic: "command",
  },
  {
    raw: "npm test",
    display: "npm test",
    shell: "Shell",
    unwrapped: false,
    heuristic: "command",
  },
  {
    raw: "rg needle src",
    display: "rg needle src",
    shell: "Shell",
    unwrapped: false,
    heuristic: "search",
  },
];

for (const tc of UNWRAP_MATRIX) {
  const result = unwrapShellCommand(tc.raw);
  assert.equal(result.displayCommand, tc.display, `unwrap displayCommand for ${JSON.stringify(tc.raw)}`);
  assert.equal(result.shellLabel, tc.shell, `unwrap shellLabel for ${JSON.stringify(tc.raw)}`);
  assert.equal(result.wasUnwrapped, tc.unwrapped, `unwrap wasUnwrapped for ${JSON.stringify(tc.raw)}`);
  assert.equal(
    classifyCommandHeuristic(result.displayCommand).kind,
    tc.heuristic,
    `heuristic kind for ${result.displayCommand}`
  );
}

assert.equal(detectShellLabel(`"C:\\Windows\\System32\\cmd.exe" /c echo hi`), "cmd");
assert.equal(detectShellLabel("/usr/bin/zsh -lc true"), "zsh");
assert.equal(
  classifyCommandHeuristic("Get-Content -LiteralPath docs/CLAUDE.md -TotalCount 80").target,
  "CLAUDE.md"
);
assert.equal(classifyCommandHeuristic("rg --files src").kind, "listFiles");
assert.equal(
  formatCommandSummary(`"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'git status\ngit diff'`, 40),
  "git status …"
);
assert.equal(formatCommandSummary("a".repeat(80), 20).length, 20);

const expandedMulti = expandCommandItem({
  id: "cmd-multi",
  type: "commandExecution",
  status: "completed",
  command: "cat a.md && rg foo src",
  commandActions: [
    { type: "read", name: "a.md", path: "a.md" },
    { type: "search", query: "foo", path: "src" },
  ],
});
assert.equal(expandedMulti.length, 2);
assert.deepEqual(
  expandedMulti.map((e) => [e.key, e.kind]),
  [
    ["cmd-multi:0", "read"],
    ["cmd-multi:1", "search"],
  ]
);

const expandedDeclined = expandCommandItem({
  id: "cmd-dec",
  type: "commandExecution",
  status: "declined",
  command: "cat secret.env",
  commandActions: [{ type: "read", name: "secret.env" }],
});
assert.equal(expandedDeclined.length, 1);
assert.equal(expandedDeclined[0].kind, "command", "declined commands never classify as read");

// ============================================================================
// 2. CommandExecutionCard.tsx + CSS — Borderless collapsed & expanded PuGl shell box
// ============================================================================
const cardIcons = {
  TerminalIcon: () => ({ type: "icon-terminal", props: {}, children: [] }),
  ChevronDownIcon: ({ className }) => ({ type: "icon-chevron", props: { className }, children: [] }),
  CheckIcon: () => ({ type: "icon-check", props: {}, children: [] }),
};

// Verify CommandExecutionCard inline unwrapper matches commandDisplay on full matrix
for (const tc of UNWRAP_MATRIX) {
  const harness = createReactHarness();
  const { CommandExecutionCard } = loadTsModule("src/components/CommandExecutionCard.tsx", {
    react: harness.React,
    "./Icons": cardIcons,
  });
  const props = {
    item: {
      id: "sync-1",
      type: "commandExecution",
      status: "completed",
      exitCode: 0,
      command: tc.raw,
      aggregatedOutput: "ok",
    },
    turnStatus: "completed",
  };
  let tree = harness.render(CommandExecutionCard, props);
  const titleNode = allNodes(tree).find((n) => hasClass(n, "command-exec-title"));
  assert.equal(textOf(titleNode), tc.display, `CommandExecutionCard title sync for ${JSON.stringify(tc.raw)}`);
  assert.equal(
    allNodes(tree).find((n) => hasClass(n, "command-exec-details")),
    undefined,
    "collapsed command card must not mount bordered shell details"
  );

  // Expand and verify shell label + unwrapped command inside bordered shell box
  const expandBtn = allNodes(tree).find((n) => n.type === "button" && Object.hasOwn(n.props, "data-command-expand"));
  assert.equal(expandBtn.props["aria-expanded"], false);
  expandBtn.props.onClick();
  tree = harness.render(CommandExecutionCard, props);

  const shellName = allNodes(tree).find((n) => hasClass(n, "command-exec-shell-name"));
  const promptNode = allNodes(tree).find((n) => hasClass(n, "command-exec-prompt"));
  const cmdNode = allNodes(tree).find((n) => hasClass(n, "command-exec-command"));
  const copyCmdBtn = allNodes(tree).find((n) => Object.hasOwn(n.props ?? {}, "data-copy-command"));
  const copyOutBtn = allNodes(tree).find((n) => Object.hasOwn(n.props ?? {}, "data-copy-output"));
  assert.equal(textOf(shellName), tc.shell, `expanded shell bar shows ${tc.shell}`);
  assert.equal(textOf(promptNode), "$", "expanded shell box shows $ prompt");
  assert.equal(textOf(cmdNode), tc.display, "expanded shell box shows unwrapped command");
  assert.equal(copyCmdBtn.props["aria-label"], "复制命令");
  assert.equal(copyOutBtn.props["aria-label"], "复制输出");
}

// Verify empty completed output shows official zh-CN `无输出`, prose mode hides raw command
{
  const harness = createReactHarness();
  const { CommandExecutionCard } = loadTsModule("src/components/CommandExecutionCard.tsx", {
    react: harness.React,
    "./Icons": cardIcons,
  });
  const props = {
    item: {
      id: "empty-1",
      type: "commandExecution",
      status: "completed",
      exitCode: 0,
      command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'git status'`,
      aggregatedOutput: "",
    },
    detailMode: "prose",
  };
  let tree = harness.render(CommandExecutionCard, props);
  assert.equal(
    allNodes(tree).find((n) => hasClass(n, "command-exec-title")),
    undefined,
    "prose detailMode hides raw command on summary row"
  );
  const expandBtn = allNodes(tree).find((n) => n.type === "button" && Object.hasOwn(n.props, "data-command-expand"));
  expandBtn.props.onClick();
  tree = harness.render(CommandExecutionCard, props);
  const emptyNode = allNodes(tree).find((n) => hasClass(n, "command-exec-empty"));
  assert.equal(textOf(emptyNode), "无输出");
  assert.equal(
    allNodes(tree).find((n) => Object.hasOwn(n.props ?? {}, "data-copy-output")),
    undefined,
    "copy output button hidden when there is no output"
  );
}

// Verify CommandExecutionCard.css enforces borderless collapsed state & bordered expanded box
const cardCss = fs.readFileSync("src/components/CommandExecutionCard.css", "utf8");
assert.match(cardCss, /div\.command-exec-card\s*\{[\s\S]*?background:\s*transparent;[\s\S]*?border:\s*0;/);
assert.match(cardCss, /div\.command-exec-card\s+\.command-exec-details\s*\{[\s\S]*?border:\s*1px solid var\(--cmd-border\);/);
assert.match(cardCss, /:focus:not\(:focus-visible\)\s*\{[\s\S]*?outline:\s*none;/);
assert.match(cardCss, /\[data-theme="light"\]\s+div\.command-exec-card/);

// ============================================================================
// 3. ThreadActivityTimeline.tsx + CSS — Grouping, zh-CN wording, rail & turn collapse
// ============================================================================
const timelineIcons = {
  ChevronRightIcon: () => ({ type: "icon-chevron-right", props: {}, children: [] }),
};

const pureTimeline = loadTsModule("src/components/ThreadActivityTimeline.tsx", {
  react: createReactHarness().React,
  "./Icons": timelineIcons,
});

const {
  classifyTurnItem,
  buildActivityUnits,
  summarizeActivityGroup,
  formatWorkedDuration,
  formatTurnStatusLabel,
  partitionTurnTimeline,
} = pureTimeline;

// Duration formatting (Official 26.1120 compact elapsed format: `12s`, `1m 15s`)
assert.equal(formatWorkedDuration(null), null);
assert.equal(formatWorkedDuration(0), null);
assert.equal(formatWorkedDuration(450), "1s");
assert.equal(formatWorkedDuration(8400), "8s");
assert.equal(formatWorkedDuration(60_000), "1m");
assert.equal(formatWorkedDuration(72_000), "1m 12s");
assert.equal(formatWorkedDuration(3_600_000), "1h");
assert.equal(formatWorkedDuration(3_665_000), "1h 1m 5s");

// Assistant turn status labels (pure zh-CN, no bilingual parentheses)
assert.deepEqual({ ...formatTurnStatusLabel("running", true) }, { text: "处理中", tone: "running" });
assert.deepEqual({ ...formatTurnStatusLabel("interrupted", false) }, { text: "已暂停", tone: "paused" });
assert.deepEqual({ ...formatTurnStatusLabel("failed", false) }, { text: "未成功", tone: "failed" });
assert.equal(formatTurnStatusLabel("completed", false), null);

// Classification & approval safety invariant
assert.equal(classifyTurnItem({ type: "commandExecution" }), "groupable");
assert.equal(classifyTurnItem({ type: "fileChange" }), "groupable");
assert.equal(classifyTurnItem({ type: "fileChange" }, { hasPendingApproval: true }), "standalone");
assert.equal(classifyTurnItem({ type: "webSearch" }), "groupable");
assert.equal(classifyTurnItem({ type: "mcpToolCall" }), "groupable");
assert.equal(classifyTurnItem({ type: "reasoning" }), "groupable");
assert.equal(classifyTurnItem({ type: "agentMessage" }), "assistant-message");
assert.equal(classifyTurnItem({ type: "userMessage" }), "ignore");

// Activity summary zh-CN wording matrix
const sixPwshCommands = [
  { id: "c1", type: "commandExecution", status: "completed", exitCode: 0, command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'git status --short --branch'` },
  { id: "c2", type: "commandExecution", status: "completed", exitCode: 0, command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'git log -n 5 --oneline'` },
  { id: "c3", type: "commandExecution", status: "completed", exitCode: 0, command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'npm run build'` },
  { id: "c4", type: "commandExecution", status: "completed", exitCode: 0, command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'cargo check'` },
  { id: "c5", type: "commandExecution", status: "completed", exitCode: 0, command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'git diff --stat'` },
  { id: "c6", type: "commandExecution", status: "completed", exitCode: 0, command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'npm test'` },
];
assert.equal(summarizeActivityGroup(sixPwshCommands).label, "运行了命令");

assert.equal(
  summarizeActivityGroup([
    { id: "r1", type: "commandExecution", status: "completed", command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'Get-Content -LiteralPath CLAUDE.md -TotalCount 80'` },
  ]).label,
  "已读取 CLAUDE.md"
);

assert.equal(
  summarizeActivityGroup([
    { id: "r1", type: "commandExecution", status: "completed", command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'Get-Content -LiteralPath CLAUDE.md -TotalCount 80'` },
    { id: "s1", type: "commandExecution", status: "completed", command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command "rg -n -i 'plcopen|validation'"` },
    { id: "c1", type: "commandExecution", status: "completed", command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'git status --short --branch'` },
  ]).label,
  "已读取文件、运行了命令"
);

assert.equal(
  summarizeActivityGroup([
    { id: "r1", type: "commandExecution", status: "completed", command: "cat a.ts", commandActions: [{ type: "read", name: "a.ts" }] },
    { id: "c1", type: "commandExecution", status: "completed", command: "npm test" },
    { id: "f1", type: "fileChange", status: "completed", changes: [{ path: "src/a.ts" }] },
  ]).label,
  "已读取文件、运行了命令、编辑了一个文件"
);

assert.equal(
  summarizeActivityGroup([
    { id: "f1", type: "fileChange", status: "completed", changes: [{ path: "src/a.ts" }, { path: "src/b.ts" }] },
  ]).label,
  "编辑了文件"
);

assert.equal(
  summarizeActivityGroup([
    { id: "c1", type: "commandExecution", status: "completed", command: "npm test" },
    { id: "f1", type: "fileChange", status: "completed", changes: [{ path: "src/a.ts" }, { path: "src/b.ts" }] },
  ]).label,
  "运行了命令、编辑了多个文件"
);

assert.equal(
  summarizeActivityGroup([{ id: "w1", type: "webSearch", status: "completed", query: "tauri v2" }]).label,
  "已搜索网页"
);

assert.equal(
  summarizeActivityGroup([{ id: "m1", type: "mcpToolCall", status: "completed", server: "github", tool: "list_prs" }]).label,
  "已使用 github"
);

assert.equal(
  summarizeActivityGroup([
    sixPwshCommands[0],
    {
      id: "c-live",
      type: "commandExecution",
      status: "inProgress",
      command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'git status --short --branch'`,
    },
  ]).label,
  "正在运行 git status --short --branch"
);

assert.equal(
  summarizeActivityGroup(
    [
      sixPwshCommands[0],
      {
        id: "c-live",
        type: "commandExecution",
        status: "inProgress",
        command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'git status --short --branch'`,
      },
    ],
    { detailMode: "prose" }
  ).label,
  "正在运行命令"
);

// ============================================================================
// 4. Mounted ThreadActivityTimeline component end-to-end state tests
// ============================================================================
function mountTimeline(turn, extraProps = {}) {
  const harness = createReactHarness();
  const { CommandExecutionCard } = loadTsModule("src/components/CommandExecutionCard.tsx", {
    react: harness.React,
    "./Icons": cardIcons,
  });
  const { ThreadActivityTimeline } = loadTsModule("src/components/ThreadActivityTimeline.tsx", {
    react: harness.React,
    "./Icons": timelineIcons,
  });

  const renderItem = (item, idx) => {
    if (["commandExecution", "command", "execCommand", "toolCall"].includes(item.type)) {
      return harness.React.createElement(CommandExecutionCard, {
        key: item.id || idx,
        item,
        turnStatus: turn.status,
      });
    }
    if (item.type === "fileChange") {
      return harness.React.createElement(
        "div",
        { key: item.id || idx, className: "mock-file-change", "data-item-id": item.id },
        `file:${item.id}`
      );
    }
    return harness.React.createElement(
      "div",
      { key: item.id || idx, className: "mock-assistant-message", "data-item-id": item.id },
      item.text || ""
    );
  };

  return {
    render(overrideProps = {}) {
      return harness.render(ThreadActivityTimeline, {
        turn,
        renderItem,
        ...extraProps,
        ...overrideProps,
      });
    },
  };
}

// A-AC1 & A-AC2: Completed turn with 6 PowerShell commands + final answer
{
  const turn = {
    id: "turn-completed-6",
    status: "completed",
    durationMs: 8400,
    items: [
      ...sixPwshCommands,
      { id: "msg-final", type: "agentMessage", text: "全部检查已完成。" },
    ],
  };
  const mounted = mountTimeline(turn);
  let tree = mounted.render();

  // Default collapsed: 1 turn disclosure `用时 8s`, 0 rendered CommandExecutionCard, final answer visible
  const turnBtn = allNodes(tree).find((n) => Object.hasOwn(n.props ?? {}, "data-turn-disclosure-button"));
  assert.ok(turnBtn, "A-AC1: completed turn renders data-turn-disclosure-button");
  assert.equal(turnBtn.props["aria-expanded"], false, "A-AC1: completed turn collapses by default");
  assert.equal(textOf(turnBtn), "用时 8s", "A-AC1: displays official compact `用时 {time}` wording");
  assert.equal(
    allNodes(tree).filter((n) => hasClass(n, "command-exec-card")).length,
    0,
    "A-AC1: 0 command cards visible while turn is collapsed"
  );
  const finalMsg = allNodes(tree).find((n) => hasClass(n, "mock-assistant-message"));
  assert.equal(textOf(finalMsg), "全部检查已完成。", "A-AC1: final answer remains directly visible");

  // Hidden find anchor exists for ThreadFindBar without polluting visible cards
  const anchorC3 = allNodes(tree).find(
    (n) => n.props?.id === "command-c3" && n.props?.["data-timeline-find-anchor"] === "true"
  );
  assert.ok(anchorC3, "A-AC5: hidden find anchor exists for collapsed command c3");
  assert.equal(anchorC3.props.hidden, true);

  // Click turn disclosure -> expands `.activity-steps-rail` with 6 borderless unwrapped CommandExecutionCards
  turnBtn.props.onClick();
  tree = mounted.render();
  const expandedBtn = allNodes(tree).find((n) => Object.hasOwn(n.props ?? {}, "data-turn-disclosure-button"));
  assert.equal(expandedBtn.props["aria-expanded"], true);
  assert.ok(
    allNodes(tree).some((n) => hasClass(n, "activity-steps-rail")),
    "A-AC2: expanded turn renders .activity-steps-rail"
  );
  const cards = allNodes(tree).filter((n) => hasClass(n, "command-exec-card"));
  assert.equal(cards.length, 6, "A-AC2: all 6 commands render inside expanded steps rail");
  assert.equal(
    allNodes(tree).filter((n) => n.props?.["data-timeline-find-anchor"] === "true").length,
    0,
    "A-AC5: hidden anchors unmount once real cards mount (zero duplicate IDs)"
  );
  // None of the 6 commands leak pwsh.exe -Command in collapsed step titles
  for (const card of cards) {
    const title = textOf(allNodes(card).find((n) => hasClass(n, "command-exec-title")));
    assert.doesNotMatch(title, /pwsh\.exe|-Command/i, "A-AC3: PowerShell wrapper stripped on step row");
  }
  assert.equal(
    allNodes(tree).filter((n) => hasClass(n, "command-exec-details")).length,
    0,
    "A-AC2: individual commands remain borderless collapsed until clicked"
  );

  // Click first command -> expands bordered shell box for only that command
  const firstCmdBtn = allNodes(cards[0]).find(
    (n) => n.type === "button" && Object.hasOwn(n.props, "data-command-expand")
  );
  firstCmdBtn.props.onClick();
  tree = mounted.render();
  const openBoxes = allNodes(tree).filter((n) => hasClass(n, "command-exec-details"));
  assert.equal(openBoxes.length, 1, "A-AC2: clicking single command mounts 1 bordered shell box");
  assert.equal(textOf(allNodes(openBoxes[0]).find((n) => hasClass(n, "command-exec-shell-name"))), "PowerShell");
  assert.equal(
    textOf(allNodes(openBoxes[0]).find((n) => hasClass(n, "command-exec-command"))),
    "git status --short --branch"
  );
}

// Completed turn without durationMs falls back to zh-CN activity summary on disclosure trigger
{
  const turn = {
    id: "turn-no-dur",
    status: "completed",
    items: [
      { id: "r1", type: "commandExecution", status: "completed", command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'Get-Content -LiteralPath CLAUDE.md -TotalCount 80'` },
      { id: "c1", type: "commandExecution", status: "completed", command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'git status --short --branch'` },
      { id: "m1", type: "agentMessage", text: "完成。" },
    ],
  };
  const part = partitionTurnTimeline(turn);
  assert.equal(part.shouldAllowCollapse, true);
  assert.equal(part.disclosureLabel, "已读取文件、运行了命令");
}

// A-AC4: Live streaming turn merges 5 finished + 1 running command into 1 borderless shimmer group
{
  const turn = {
    id: "turn-streaming",
    status: "running",
    items: [
      ...sixPwshCommands.slice(0, 5),
      {
        id: "c-live",
        type: "commandExecution",
        status: "inProgress",
        command: `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'git status --short --branch'`,
      },
    ],
  };
  const mounted = mountTimeline(turn, { isStreaming: true });
  let tree = mounted.render();

  assert.equal(
    allNodes(tree).find((n) => Object.hasOwn(n.props ?? {}, "data-turn-disclosure-button")),
    undefined,
    "A-AC4: streaming turn without final answer does not wrap in turn-level worked-for"
  );
  const groupBtn = allNodes(tree).find((n) => Object.hasOwn(n.props ?? {}, "data-activity-group-toggle"));
  assert.ok(groupBtn, "A-AC4: consecutive commands merge into single borderless activity group");
  assert.equal(groupBtn.props["aria-expanded"], false, "A-AC4: activity group defaults collapsed");
  assert.equal(textOf(groupBtn), "正在运行 git status --short --branch");
  assert.ok(allNodes(groupBtn).some((n) => hasClass(n, "activity-shimmer")), "A-AC4: live step shimmers");
  assert.equal(
    allNodes(tree).filter((n) => hasClass(n, "command-exec-card")).length,
    0,
    "A-AC4: 0 stacked cards while streaming group is collapsed"
  );

  // Expanding live group shows steps rail with all 6 borderless items
  groupBtn.props.onClick();
  tree = mounted.render();
  assert.ok(allNodes(tree).some((n) => hasClass(n, "activity-steps-rail")));
  assert.equal(allNodes(tree).filter((n) => hasClass(n, "command-exec-card")).length, 6);
}

// A-AC4: Pending approval item is NEVER hidden inside collapsed group or turn disclosure
{
  const turn = {
    id: "turn-approval",
    status: "running",
    items: [
      sixPwshCommands[0],
      sixPwshCommands[1],
      { id: "fc-approve", type: "fileChange", status: "inProgress", changes: [{ path: "src/App.tsx" }] },
    ],
  };
  const isPendingApproval = (item) => item.id === "fc-approve";
  const units = buildActivityUnits(turn.items, { turnStatus: turn.status, isPendingApproval });
  assert.equal(units.length, 2);
  assert.equal(units[0].kind, "activity-group");
  assert.equal(units[1].kind, "standalone");

  const mounted = mountTimeline(turn, { isStreaming: true, isPendingApproval });
  const tree = mounted.render();
  const fcNode = allNodes(tree).find((n) => n.props?.["data-item-id"] === "fc-approve");
  assert.ok(fcNode, "A-AC4: pending approval card stays immediately visible and uncollapsed");
  const groupBtn = allNodes(tree).find((n) => Object.hasOwn(n.props ?? {}, "data-activity-group-toggle"));
  assert.equal(textOf(groupBtn), "运行了命令");
}

// Plan-only pre-final turn must NOT collapse under `用时` disclosure (Official 26.1120 lAsD)
{
  const turn = {
    id: "turn-plan-persistent",
    status: "completed",
    durationMs: 3000,
    items: [
      { id: "p1", type: "plan", text: "1. 核对布局" },
      { id: "m-plan", type: "agentMessage", text: "计划已生成。" },
    ],
  };
  const part = partitionTurnTimeline(turn);
  assert.equal(part.shouldAllowCollapse, false, "plan item alone must not create turn disclosure");
  assert.equal(part.collapsedUnits.length, 0);
  assert.equal(part.visibleUnits.length, 2);
}

// Interrupted turn keeps shouldAllowCollapse = false (Official SISf) while grouping commands cleanly
{
  const turn = {
    id: "turn-interrupted",
    status: "interrupted",
    durationMs: 4000,
    items: [sixPwshCommands[0], sixPwshCommands[1], { id: "m-stop", type: "agentMessage", text: "已中断。" }],
  };
  const part = partitionTurnTimeline(turn);
  assert.equal(part.shouldAllowCollapse, false, "cancelled/interrupted turn does not auto-collapse");
  assert.equal(part.stoppedLabel, "你已停止，已用时 4s", "interrupted turn displays Official userStoppedAfter label");
  assert.equal(part.visibleUnits.length, 2);
  assert.equal(part.visibleUnits[0].kind, "activity-group");
}

// A-AC5: Clicking hidden find anchor opens collapsed turn & reveals real command card
{
  const turn = {
    id: "turn-find",
    status: "completed",
    durationMs: 5000,
    items: [sixPwshCommands[0], sixPwshCommands[1], { id: "m-done", type: "agentMessage", text: "完成。" }],
  };
  const mounted = mountTimeline(turn);
  let tree = mounted.render();
  const anchor = allNodes(tree).find((n) => n.props?.id === "command-c2");
  assert.ok(anchor && anchor.props["data-timeline-find-anchor"] === "true");
  const anchorBtn = allNodes(anchor).find((n) => Object.hasOwn(n.props ?? {}, "data-command-expand"));
  anchorBtn.props.onClick();
  tree = mounted.render();
  const realCard = allNodes(tree).find(
    (n) => n.props?.id === "command-c2" && hasClass(n, "command-exec-card")
  );
  assert.ok(realCard, "A-AC5: ThreadFindBar anchor click expands parent turn and mounts real command card");
}

// Verify ThreadActivityTimeline.css has 1px vertical rail, nested rail suppression, borderless triggers & focus isolation
const timelineCss = fs.readFileSync("src/components/ThreadActivityTimeline.css", "utf8");
assert.match(timelineCss, /\.activity-steps-rail::before\s*\{[\s\S]*?border-inline-start:\s*1px solid var\(--timeline-rail-color\);/);
assert.match(timelineCss, /\.activity-steps-rail\s+\.activity-steps-rail::before\s*\{[\s\S]*?display:\s*none;/);
assert.match(timelineCss, /\.thread-turn-disclosure-btn,\s*\.activity-group-trigger\s*\{[\s\S]*?background:\s*transparent;[\s\S]*?border:\s*0;/);
assert.match(timelineCss, /:focus:not\(:focus-visible\)\s*\{[\s\S]*?outline:\s*none;/);
assert.match(timelineCss, /\[data-reduced-motion="true"\]\s+\.activity-shimmer/);

console.log(
  "PASS P02 Track A timeline & command display: shell wrapper unwrapping, borderless disclosure, expanded PuGl shell box, activity grouping, 1px steps rail, completed-turn collapse, pending-approval safety, ThreadFindBar reveal, and zh-CN wording"
);
