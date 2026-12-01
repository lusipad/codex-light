import assert from "node:assert/strict";
import fs from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
for (const ext of [".ts", ".tsx"]) {
  Module._extensions[ext] = (module, filename) => {
    const result = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    module._compile(result.outputText, filename);
  };
}
Module._extensions[".css"] = () => {};

const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const {
  MarkdownView,
  formatCodeLanguageLabel,
  parseFileLinkTarget,
  isHexColorCode,
  detectFileBadgeKind,
} = require(fileURLToPath(new URL("../src/components/MarkdownView.tsx", import.meta.url)));
const {
  UserMessageBubble,
  formatMessageClockTime,
  isUserMessageEditable,
} = require(fileURLToPath(new URL("../src/components/UserMessageBubble.tsx", import.meta.url)));
const { AssistantTurnFooter } = require(fileURLToPath(
  new URL("../src/components/AssistantTurnFooter.tsx", import.meta.url)
));
const {
  ThreadScrollToBottomButton,
  SCROLL_TO_BOTTOM_THRESHOLD_PX,
  shouldShowScrollToBottom,
} = require(fileURLToPath(
  new URL("../src/components/ThreadScrollToBottomButton.tsx", import.meta.url)
));

const createElement = (type, props, ...children) => ({
  type,
  props: props ?? {},
  children: children.flat(Infinity),
});
const walk = (node) => (node && typeof node === "object" ? [node, ...(node.children ?? []).flatMap(walk)] : []);
const textOf = (node) =>
  node && typeof node === "object"
    ? (node.children ?? []).map(textOf).join("")
    : typeof node === "string" || typeof node === "number"
      ? String(node)
      : "";

function compileComponent(filePath, extraRequires = {}) {
  const source = fs.readFileSync(filePath, "utf8");
  const hooks = [];
  const effects = [];
  const cleanups = new Map();
  let cursor = 0;
  const docListeners = new Map();

  const stubReact = {
    createElement,
    Fragment: "fragment",
    memo: (fn) => fn,
    useId: () => "id-1",
    useRef(initial) {
      return (hooks[cursor++] ??= { current: initial });
    },
    useState(initial) {
      const idx = cursor++;
      if (!(idx in hooks)) hooks[idx] = typeof initial === "function" ? initial() : initial;
      return [
        hooks[idx],
        (next) => {
          hooks[idx] = typeof next === "function" ? next(hooks[idx]) : next;
        },
      ];
    },
    useEffect(cb, deps) {
      const idx = cursor++;
      if (!hooks[idx] || !deps || deps.some((v, i) => !Object.is(v, hooks[idx][i]))) {
        hooks[idx] = deps ?? [];
        effects.push(() => {
          cleanups.get(idx)?.();
          cleanups.set(idx, cb());
        });
      }
    },
    useMemo(factory, deps) {
      const idx = cursor++;
      const prev = hooks[idx];
      if (!prev || !deps || deps.some((v, i) => !Object.is(v, prev.deps[i]))) {
        hooks[idx] = { deps: deps ?? [], value: factory() };
      }
      return hooks[idx].value;
    },
    useLayoutEffect(cb, deps) {
      stubReact.useEffect(cb, deps);
    },
  };
  stubReact.default = stubReact;

  const localCache = new Map();
  const resolveLocalModule = (fromFile, specifier) => {
    const base = path.resolve(path.dirname(fromFile), specifier);
    for (const ext of ["", ".ts", ".tsx"]) {
      const candidate = base + ext;
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
    return null;
  };
  const runInSandbox = (targetFile) => {
    if (localCache.has(targetFile)) return localCache.get(targetFile).exports;
    const childMod = { exports: {} };
    localCache.set(targetFile, childMod);
    const targetSource = fs.readFileSync(targetFile, "utf8");
    vm.runInNewContext(
      ts.transpileModule(targetSource, {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.React,
          esModuleInterop: true,
        },
      }).outputText,
      {
        exports: childMod.exports,
        console,
        setTimeout,
        clearTimeout,
        document: {
          body: {},
          addEventListener(type, fn) {
            const list = docListeners.get(type) ?? new Set();
            list.add(fn);
            docListeners.set(type, list);
          },
          removeEventListener(type, fn) {
            docListeners.get(type)?.delete(fn);
          },
        },
        window: {
          innerWidth: 1280,
          innerHeight: 800,
          getComputedStyle: () => ({ lineHeight: "24px", fontSize: "16px" }),
          addEventListener() {},
          removeEventListener() {},
        },
        ResizeObserver: class {
          observe() {}
          disconnect() {}
        },
        MutationObserver: class {
          observe() {}
          disconnect() {}
        },
        require(name) {
          if (name === "react") return stubReact;
          if (name === "react-dom") return { flushSync: (fn) => fn(), createPortal: (c) => c };
          if (name.endsWith(".css")) return {};
          if (name === "lucide-react") return new Proxy({}, { get: (_, k) => String(k) });
          if (name in extraRequires) return extraRequires[name];
          if (name.startsWith(".")) {
            const resolved = resolveLocalModule(targetFile, name);
            if (resolved) {
              if (resolved.endsWith(".ts")) return require(resolved);
              return runInSandbox(resolved);
            }
          }
          throw new Error(`Unexpected require in ${targetFile}: ${name}`);
        },
      }
    );
    return childMod.exports;
  };

  const mod = { exports: runInSandbox(path.resolve(filePath)) };

  return {
    exports: mod.exports,
    render(fn, props) {
      cursor = 0;
      const tree = fn(props);
      while (effects.length) effects.shift()();
      return tree;
    },
    dispatchDoc(type, event) {
      for (const fn of docListeners.get(type) ?? []) fn(event);
    },
    unmount() {
      for (const c of cleanups.values()) c?.();
    },
  };
}

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

// =========================================================================
// 1. UserMessageBubble & Inline Edit (Official 26.1120)
// =========================================================================
await test("O1-UM01 CSS matches Official borderless 22px Dark/Light bubble tokens", () => {
  const css = fs.readFileSync("src/components/UserMessageBubble.css", "utf8");
  assert.match(css, /rgba\(50,\s*50,\s*50,\s*0\.85\)/);
  assert.match(css, /rgba\(233,\s*233,\s*233,\s*0\.5\)/);
  assert.match(css, /border:\s*none;/);
  assert.match(css, /border-radius:\s*22px;/);
});

await test("O1-UM02 hover bar shows ONLY HH:mm + 复制消息 + 编辑消息 (zero Bookmark/Fork)", () => {
  const html = renderToStaticMarkup(
    React.createElement(UserMessageBubble, {
      text: "请帮我检查 src/formatter.ts",
      timestampLabel: "14:11",
      onCopy() {},
      onCommitEdit() {},
    })
  );
  assert.match(html, /14:11/);
  assert.match(html, /aria-label="复制消息"/);
  assert.match(html, /aria-label="编辑消息"/);
  assert.doesNotMatch(html, /收藏|Bookmark|Fork|分叉/i);
});

await test("O1-UM03 edit button hidden while streaming or on plan-implementation prompt", () => {
  assert.equal(
    isUserMessageEditable({ text: "hello", isStreaming: true, hasCommitHandler: true }),
    false
  );
  assert.equal(
    isUserMessageEditable({ text: "Please implement the plan.", hasCommitHandler: true }),
    false
  );
  assert.equal(
    isUserMessageEditable({ text: "normal prompt", hasCommitHandler: true }),
    true
  );
  assert.equal(formatMessageClockTime(new Date(2026, 10, 20, 9, 5).getTime()), "09:05");
});

await test("O1-UM04 in-place inline edit form commits on Enter/Send, guards IME, restores on Escape", async () => {
  const copied = [];
  const committed = [];
  const host = compileComponent("src/components/UserMessageBubble.tsx", {
    "./Icons": { ChevronDownIcon: "ChevronDownIcon" },
    "./MarkdownView": { MarkdownView: "MarkdownView" },
    "../clipboard": {
      copyTextToClipboard: async (t) => {
        copied.push(t);
        return true;
      },
    },
  });
  const props = {
    text: "原始提示词",
    timestampLabel: "14:11",
    onCommitEdit: async (next) => {
      committed.push(next);
    },
  };
  let tree = host.render(host.exports.UserMessageBubble, props);
  const copyBtn = walk(tree).find((n) => n.props?.["data-user-action"] === "copy");
  const editBtn = walk(tree).find((n) => n.props?.["data-user-action"] === "edit");
  assert.ok(copyBtn && editBtn);

  await copyBtn.props.onClick();
  assert.deepEqual(copied, ["原始提示词"]);

  // Enter inline edit mode
  editBtn.props.onClick();
  tree = host.render(host.exports.UserMessageBubble, props);
  const editorNode = walk(tree).find((n) => n.type === host.exports.UserMessageInlineEditor);
  assert.ok(editorNode, "clicking 编辑消息 replaces bubble with UserMessageInlineEditor");

  // Render inline editor directly to verify IME guard, Escape restore, and Enter commit
  const editorHost = compileComponent("src/components/UserMessageBubble.tsx", {
    "./Icons": { ChevronDownIcon: "ChevronDownIcon" },
    "./MarkdownView": { MarkdownView: "MarkdownView" },
    "../clipboard": { copyTextToClipboard: async () => true },
  });
  let cancelled = 0;
  const editorProps = {
    initialText: "原始提示词",
    onCancel: () => {
      cancelled += 1;
    },
    onCommit: async (next) => {
      committed.push(next);
    },
  };
  let editorTree = editorHost.render(editorHost.exports.UserMessageInlineEditor, editorProps);
  const textarea = walk(editorTree).find((n) => n.type === "textarea");
  assert.equal(textarea.props["aria-label"], "编辑消息");
  assert.ok(walk(editorTree).some((n) => n.type === "button" && textOf(n) === "取消"));
  assert.ok(walk(editorTree).some((n) => n.type === "button" && textOf(n) === "发送"));

  // IME composing Enter/Escape must be ignored
  textarea.props.onCompositionStart();
  textarea.props.onKeyDown({
    key: "Enter",
    shiftKey: false,
    nativeEvent: { isComposing: true, keyCode: 229 },
    preventDefault() {},
    stopPropagation() {},
  });
  textarea.props.onKeyDown({
    key: "Escape",
    nativeEvent: { isComposing: true, keyCode: 229 },
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(committed.length, 0, "IME Enter must not submit");
  assert.equal(cancelled, 0, "IME Escape must not cancel");
  textarea.props.onCompositionEnd();

  // Plain Escape cancels and restores bubble
  textarea.props.onKeyDown({
    key: "Escape",
    nativeEvent: { isComposing: false, keyCode: 27 },
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(cancelled, 1, "Escape cancels inline edit");

  // Edit text & press Enter -> commits trimmed new text
  textarea.props.onChange({ target: { value: "  修改后的问题  " } });
  editorTree = editorHost.render(editorHost.exports.UserMessageInlineEditor, editorProps);
  const textarea2 = walk(editorTree).find((n) => n.type === "textarea");
  textarea2.props.onKeyDown({
    key: "Enter",
    shiftKey: false,
    nativeEvent: { isComposing: false, keyCode: 13 },
    preventDefault() {},
    stopPropagation() {},
  });
  await Promise.resolve();
  assert.deepEqual(committed, ["修改后的问题"]);
  host.unmount();
  editorHost.unmount();
});

// =========================================================================
// 2. MarkdownView (Code blocks, Tables, File links, Hex swatches)
// =========================================================================
await test("O1-MD01 code block has 20px radius, humanized language, ONLY 2 icon buttons (zero lines count & zero Run)", () => {
  const css = fs.readFileSync("src/components/MarkdownView.css", "utf8");
  assert.match(css, /border-radius:\s*20px;/);
  assert.match(css, /border-bottom:\s*none;/);
  assert.match(css, /border-right:\s*none;/);
  assert.match(css, /12\.25px/);

  assert.equal(formatCodeLanguageLabel("ts"), "TypeScript");
  assert.equal(formatCodeLanguageLabel("rs"), "Rust");
  assert.equal(formatCodeLanguageLabel("pwsh"), "PowerShell");

  const html = renderToStaticMarkup(
    React.createElement(MarkdownView, {
      content: "```sh\necho hi\necho bye\n```\n\n```ts\nexport const x = 1;\n```",
      onRunCommand() {},
    })
  );
  assert.match(html, />Shell</);
  assert.match(html, />TypeScript</);
  assert.match(html, /aria-label="启用自动换行"/);
  assert.match(html, /aria-label="复制代码"/);
  assert.doesNotMatch(html, /\b2 lines\b|\b1 line\b|code-line-count/);
  assert.doesNotMatch(html, />运行<|在内置终端中运行/);
  assert.doesNotMatch(html, />换行<|>复制</);
});

await test("O1-MD02 file path links preserve #L line ranges and render file-type badges", () => {
  assert.deepEqual(parseFileLinkTarget("src/formatter.ts#L1-L7"), {
    path: "src/formatter.ts",
    line: 1,
    endLine: 7,
    lineRangeLabel: "(lines 1-7)",
  });
  assert.deepEqual(parseFileLinkTarget("file:///D:/repo/src/App.tsx#L42"), {
    path: "D:/repo/src/App.tsx",
    line: 42,
    endLine: undefined,
    lineRangeLabel: "(line 42)",
  });
  assert.deepEqual(parseFileLinkTarget("src/main.rs:19:4"), {
    path: "src/main.rs",
    line: 19,
    endLine: undefined,
    lineRangeLabel: "(line 19)",
  });
  assert.equal(detectFileBadgeKind("src/formatter.ts").label, "TS");
  assert.equal(detectFileBadgeKind("src-tauri/src/main.rs").label, "RS");

  const opened = [];
  const host = compileComponent("src/components/MarkdownView.tsx", {
    "../clipboard": { copyTextToClipboard: async () => true },
  });
  const tree = host.render(host.exports.MarkdownView, {
    content: "查看 [src/formatter.ts](src/formatter.ts#L1-L7) 与 `src/main.rs:19`",
    onOpenFile: (path, line, endLine) => opened.push({ path, line, endLine }),
  });
  const fileBtn = walk(tree).find((n) => n.props?.className === "inline-file-link");
  const codeBtn = walk(tree).find((n) => n.props?.className === "inline-code clickable-code");
  assert.ok(fileBtn, "renders inline-file-link button");
  assert.equal(fileBtn.props["data-file-path"], "src/formatter.ts");
  assert.equal(fileBtn.props["data-file-line"], 1);
  assert.equal(fileBtn.props["data-file-end-line"], 7);
  assert.match(textOf(fileBtn), /TS/);
  assert.match(textOf(fileBtn), /src\/formatter\.ts \(lines 1-7\)/);
  fileBtn.props.onClick();
  codeBtn.props.onClick();
  assert.deepEqual(opened, [
    { path: "src/formatter.ts", line: 1, endLine: 7 },
    { path: "src/main.rs", line: 19, endLine: undefined },
  ]);
  host.unmount();
});

await test("O1-MD03 inline hex color swatches render for valid hex codes only", () => {
  assert.equal(isHexColorCode("#181818"), true);
  assert.equal(isHexColorCode("#fff"), true);
  assert.equal(isHexColorCode("#ffffff80"), true);
  assert.equal(isHexColorCode("#zzzzzz"), false);

  const html = renderToStaticMarkup(
    React.createElement(MarkdownView, {
      content: "深色 `#181818` 与浅色 `#ffffff`，非颜色 `#heading`",
    })
  );
  assert.match(html, /data-color-swatch="#181818"/);
  assert.match(html, /data-color-swatch="#ffffff"/);
  assert.doesNotMatch(html, /data-color-swatch="#heading"/);
});

// =========================================================================
// 3. AssistantTurnFooter (Official 5 ghost icons + honest grey-out + … menu)
// =========================================================================
await test("O1-FT01 renders 5 Official ghost buttons, honestly disables cloud ones, zero fake regenerate/emojis", () => {
  const html = renderToStaticMarkup(
    React.createElement(AssistantTurnFooter, {
      text: "最终回复正文",
      isMostRecentTurn: true,
      timestampLabel: "14:11",
      goalAchievedTime: "12s",
      onFork() {},
    })
  );
  assert.match(html, /data-always-visible="true"/);
  assert.match(html, /aria-label="复制"/);
  assert.match(html, /aria-label="反馈"[^>]*disabled=""/);
  assert.match(html, /aria-label="朗读"[^>]*disabled=""/);
  assert.match(html, /aria-label="分享"[^>]*disabled=""/);
  assert.match(html, /aria-label="更多操作"/);
  assert.match(html, /已在 12s 内达成目标/);
  assert.match(html, /14:11/);
  assert.doesNotMatch(html, /重新生成|📋|🔄|🌿|⏪/);

  const oldTurnHtml = renderToStaticMarkup(
    React.createElement(AssistantTurnFooter, {
      text: "历史轮次",
      isMostRecentTurn: false,
    })
  );
  assert.match(oldTurnHtml, /data-always-visible="false"/);
});

await test("O1-FT02 overflow menu opens, invokes fork/rollback/copy/stats, closes on Escape", async () => {
  const actions = [];
  const host = compileComponent("src/components/AssistantTurnFooter.tsx", {
    "../clipboard": {
      copyTextToClipboard: async (t) => {
        actions.push(`copy:${t}`);
        return true;
      },
    },
    "./UserMessageBubble": { formatMessageClockTime: () => "14:11" },
  });
  const props = {
    text: "# Markdown 内容",
    isMostRecentTurn: false,
    onFork: () => actions.push("fork"),
    onRollbackBeforeTurn: () => actions.push("rollback"),
    hookStatsCount: 2,
    onOpenHookStats: () => actions.push("hook-stats"),
    autoReviewRejectedCount: 1,
    onOpenAutoReviewStats: () => actions.push("auto-review"),
    memoryCitationCount: 3,
    onOpenMemoryCitations: () => actions.push("memory"),
    usedSkillsCount: 1,
    onOpenUsedSkills: () => actions.push("skills"),
  };
  let tree = host.render(host.exports.AssistantTurnFooter, props);
  const moreBtn = walk(tree).find((n) => n.props?.["data-footer-action"] === "more");
  assert.equal(moreBtn.props["aria-expanded"], false);

  moreBtn.props.onClick();
  tree = host.render(host.exports.AssistantTurnFooter, props);
  assert.equal(tree.props["data-always-visible"], "true", "opening menu pins footer visibility");

  const items = walk(tree).filter((n) => n.props?.role === "menuitem");
  const labels = items.map(textOf);
  assert.deepEqual(labels, [
    "分支到新聊天",
    "复制 Markdown",
    "回退到此消息前",
    "自动审核统计（1 条被拒绝）",
    "钩子统计信息",
    "3 条记忆引用",
    "技能",
  ]);

  // Trigger fork item
  items[0].props.onClick();
  assert.deepEqual(actions, ["fork"]);

  // Re-open & press Escape to close
  tree = host.render(host.exports.AssistantTurnFooter, props);
  walk(tree).find((n) => n.props?.["data-footer-action"] === "more").props.onClick();
  tree = host.render(host.exports.AssistantTurnFooter, props);
  assert.ok(walk(tree).some((n) => n.props?.role === "menu"));
  host.dispatchDoc("keydown", { key: "Escape", preventDefault() {}, stopPropagation() {} });
  tree = host.render(host.exports.AssistantTurnFooter, props);
  assert.equal(walk(tree).some((n) => n.props?.role === "menu"), false);
  host.unmount();
});

// =========================================================================
// 4. ThreadScrollToBottomButton (Official 32x32 / 40px working pill)
// =========================================================================
await test("O1-SB01 scroll threshold matches Official spacer + 112px and renders resting/working states", () => {
  assert.equal(SCROLL_TO_BOTTOM_THRESHOLD_PX, 112);
  assert.equal(
    shouldShowScrollToBottom({ scrollHeight: 2000, scrollTop: 1288, clientHeight: 600, responseSpacerHeight: 0 }),
    false
  );
  assert.equal(
    shouldShowScrollToBottom({ scrollHeight: 2000, scrollTop: 1287, clientHeight: 600, responseSpacerHeight: 0 }),
    true
  );
  assert.equal(
    shouldShowScrollToBottom({ scrollHeight: 2000, scrollTop: 1200, clientHeight: 600, responseSpacerHeight: 100 }),
    false
  );

  assert.equal(
    renderToStaticMarkup(
      React.createElement(ThreadScrollToBottomButton, { visible: false, onClick() {} })
    ),
    ""
  );
  const idleHtml = renderToStaticMarkup(
    React.createElement(ThreadScrollToBottomButton, { visible: true, isWorking: false, onClick() {} })
  );
  assert.match(idleHtml, /aria-label="滚动到底部"/);
  assert.match(idleHtml, /data-working="false"/);
  assert.doesNotMatch(idleHtml, /thread-scroll-to-bottom-dots/);

  const workingHtml = renderToStaticMarkup(
    React.createElement(ThreadScrollToBottomButton, { visible: true, isWorking: true, onClick() {} })
  );
  assert.match(workingHtml, /data-working="true"/);
  assert.equal((workingHtml.match(/thread-scroll-to-bottom-dot"/g) || []).length, 3);

  const css = fs.readFileSync("src/components/ThreadScrollToBottomButton.css", "utf8");
  assert.match(css, /width:\s*32px;/);
  assert.match(css, /height:\s*32px;/);
  assert.match(css, /width:\s*40px;/);
  assert.match(css, /--scroll-to-bottom-offset,\s*24px/);
});

// =========================================================================
// 5. Turn Plan Card Ordering (Official 26.1120: ProposedPlanCard AFTER AssistantTurnFooter)
// =========================================================================
await test("O1-PL01 App.tsx suppresses plan inside ThreadActivityTimeline and renders ProposedPlanCard below AssistantTurnFooter", () => {
  const appSource = fs.readFileSync("src/App.tsx", "utf8");
  const timelineRenderIdx = appSource.indexOf("<ThreadActivityTimeline");
  const footerIdx = appSource.indexOf("<AssistantTurnFooter", timelineRenderIdx);
  const planAfterFooterIdx = appSource.indexOf("planItems.map(renderPlan)", footerIdx);
  assert.ok(timelineRenderIdx > 0, "ThreadActivityTimeline present in App.tsx");
  assert.ok(footerIdx > timelineRenderIdx, "AssistantTurnFooter follows ThreadActivityTimeline");
  assert.ok(planAfterFooterIdx > footerIdx, "ProposedPlanCard renders below AssistantTurnFooter");
  const timelineSlice = appSource.slice(timelineRenderIdx, footerIdx);
  assert.match(
    timelineSlice,
    /case "plan":\s*return typeof deferPlansAfterFooter === "boolean" && deferPlansAfterFooter \? null : renderPlan\(item, index\);/,
    "plan item is suppressed inside ThreadActivityTimeline when deferred after AssistantTurnFooter"
  );
  assert.ok(
    appSource.slice(footerIdx).includes("deferPlansAfterFooter && planItems.map(renderPlan)"),
    "deferred plan cards render below AssistantTurnFooter"
  );
});

console.log(`\nALL P10 TRACK O1 OUTPUT MESSAGES CHECKS PASSED (${passed} cases)!`);
