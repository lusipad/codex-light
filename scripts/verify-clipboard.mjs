import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const js = ts.transpileModule(readFileSync(new URL("../src/clipboard.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ES2022 },
}).outputText;
const { copyTextToClipboard } = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);
const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, "document");
let attached = new Set();
let selected;
let fallbackResult;
const fallback = {
  createElement: () => ({ style: {}, select() { selected = this.value; }, remove() { attached.delete(this); } }),
  body: { appendChild: element => attached.add(element) },
  execCommand: command => { assert.equal(command, "copy"); return fallbackResult(); },
};
const setup = clipboard => {
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { clipboard } });
  Object.defineProperty(globalThis, "document", { configurable: true, value: fallback });
};
try {
  let release;
  let finished = false;
  setup({ writeText: text => { assert.equal(text, "中文\ncode"); return new Promise(resolve => { release = resolve; }); } });
  const pending = copyTextToClipboard("中文\ncode").then(value => { finished = true; return value; });
  await Promise.resolve();
  assert.equal(finished, false, "must await actual clipboard completion");
  release();
  assert.equal(await pending, true);
  assert.equal(attached.size, 0);
  console.log("PASS clipboard pending waits for actual success");

  setup({ writeText: async () => { throw new Error("denied"); } });
  fallbackResult = () => true;
  assert.equal(await copyTextToClipboard("fallback 中文"), true);
  assert.equal(selected, "fallback 中文");
  assert.equal(attached.size, 0);
  console.log("PASS rejected Clipboard API falls back and removes textarea");

  fallbackResult = () => false;
  assert.equal(await copyTextToClipboard("denied"), false);
  assert.equal(attached.size, 0);
  console.log("PASS rejected fallback never reports success");

  fallbackResult = () => { throw new Error("unavailable"); };
  assert.equal(await copyTextToClipboard("throws"), false);
  assert.equal(attached.size, 0);
  console.log("PASS throwing fallback removes textarea and permits retry");

  setup(undefined);
  fallbackResult = () => true;
  assert.equal(await copyTextToClipboard("no Clipboard API"), true);
  assert.equal(attached.size, 0);
  console.log("PASS absent Clipboard API can use fallback");

  // Execute the real message copy callbacks wired on UserMessageBubble & AssistantTurnFooter; no duplicated UI implementation.
  const appSource = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  const appAst = ts.createSourceFile("App.tsx", appSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const callbacks = new Map();
  let copyThreadText, copyAll;
  const visit = node => {
    if (ts.isVariableDeclaration(node) && node.name.getText(appAst) === "copyThreadText") copyThreadText = node.initializer.arguments[0].getText(appAst);
    if (ts.isVariableDeclaration(node) && node.name.getText(appAst) === "handleCopyAllConversation") copyAll = node.initializer.arguments[0].getText(appAst);
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(appAst);
      if (tag === "UserMessageBubble" || tag === "AssistantTurnFooter") {
        const onCopyAttr = node.attributes.properties.find(attr => attr.name?.getText(appAst) === "onCopy");
        const onCopyExpr = onCopyAttr?.initializer?.expression;
        if (onCopyExpr) {
          callbacks.set(tag === "UserMessageBubble" ? "复制提问内容" : "复制回答内容", onCopyExpr.getText(appAst));
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(appAst);
  assert.equal(callbacks.size, 2, "UserMessageBubble and AssistantTurnFooter must wire real onCopy callbacks in App.tsx");
  const compile = (names, expression) => new Function(...names, ts.transpileModule(`return (${expression});`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText);
  for (const [title, callback] of callbacks) {
    let release;
    const notifications = [], copiedTexts = [];
    const write = text => { copiedTexts.push(text); return new Promise(resolve => { release = resolve; }); };
    const toast = (...args) => notifications.push(args);
    const copy = copyThreadText ? compile(["copyTextToClipboard", "showAppToast"], copyThreadText)(write, toast) : undefined;
    const onCopy = compile(["copyThreadText"], callback)(copy);
    const payload = title === "复制提问内容" ? "结构化用户消息" : "回答 Markdown";
    const pending = onCopy(payload);
    assert.equal(notifications.length, 0, `${title} must not announce success before clipboard completion`);
    release(false);
    const failedResult = await pending;
    assert.equal(failedResult, false, `${title} must propagate clipboard failure boolean to caller`);
    assert.equal(notifications.some(([, kind]) => kind === "success"), false, `${title} must not report failed copies as success`);
    assert.equal(copiedTexts[0], payload);
    notifications.length = 0;
    const success = onCopy(payload);
    release(true);
    const okResult = await success;
    assert.equal(okResult, true, `${title} must propagate clipboard success boolean to caller`);
    assert.equal(notifications[0][1], "success");
    console.log(`PASS actual App ${title} awaits clipboard, handles failure, and propagates result`);
  }

  const textJs = ts.transpileModule(readFileSync(new URL("../src/threadText.ts", import.meta.url), "utf8"), {compilerOptions:{module:ts.ModuleKind.ES2022}}).outputText;
  const {extractTextFromItem} = await import(`data:text/javascript;base64,${Buffer.from(textJs).toString("base64")}`);
  let exported = true;
  let allText;
  const copyAllClick = compile(["turns","showAppToast","copyThreadText","setShowExportPopover","extractTextFromItem"],copyAll)(
    [{items:[{type:"userMessage",content:[{type:"text",text:"结构化提问"}]},{type:"agentMessage",text:"完整回答"}]}],
    ()=>{}, async text=>{allText=text;return false}, value=>{exported=value}, extractTextFromItem,
  );
  await copyAllClick();
  assert.match(allText,/\[用户\]:\n结构化提问/);assert.match(allText,/\[Codex\]:\n完整回答/);
  assert.equal(exported,true,"failed whole-chat copy must keep the export popover available");
  console.log("PASS actual whole-chat copy preserves structured messages and failure recovery");

  // Verify real AssistantTurnFooter & UserMessageBubble copy handlers gate copied state on actual clipboard success.
  for (const [label, filePath, fnName] of [
    ["AssistantTurnFooter", "../src/components/AssistantTurnFooter.tsx", "handleCopyText"],
    ["UserMessageBubble", "../src/components/UserMessageBubble.tsx", "handleCopyClick"],
  ]) {
    const compSource = readFileSync(new URL(filePath, import.meta.url), "utf8");
    const compAst = ts.createSourceFile(label, compSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let copyHandler;
    const findHandler = node => {
      if (ts.isVariableDeclaration(node) && node.name.getText(compAst) === fnName) {
        copyHandler = node.initializer.getText(compAst);
      }
      ts.forEachChild(node, findHandler);
    };
    findHandler(compAst);
    assert.ok(copyHandler, `${label} must define ${fnName}`);
    for (const outcome of [false, true]) {
      let release, copied = false, timers = 0;
      const onCopy = value => { assert.equal(value, "示例内容"); return new Promise(resolve => { release = () => resolve(outcome); }); };
      const run = compile(
        ["onCopy", "copyTextToClipboard", "text", "copyTimerRef", "clearTimeout", "setCopied", "setTimeout"],
        copyHandler
      )(onCopy, onCopy, "示例内容", { current: null }, () => {}, value => { copied = value; }, () => { timers++; return 1; });
      const task = run();
      assert.equal(copied, false);
      assert.equal(timers, 0);
      release();
      await task;
      assert.equal(copied, outcome === true, `${label} copied state must match clipboard outcome (${outcome})`);
      assert.equal(timers, outcome === true ? 1 : 0);
    }
    console.log(`PASS actual ${label} copy handler awaits clipboard and rejects false success`);
  }

  // Official 26.1120 parity (P13): TextSelectionToolbar strictly omits the non-official Copy button.
  const selectionSource = readFileSync(new URL("../src/components/TextSelectionToolbar.tsx", import.meta.url), "utf8");
  assert.ok(!selectionSource.includes('title="复制选中文本"'), "TextSelectionToolbar matches Official 26.1120 two-button overlay without non-official copy button");
  console.log("PASS TextSelectionToolbar omits non-official Copy button per Official 26.1120");
} finally {
  for (const [key, descriptor] of [["navigator", navigatorDescriptor], ["document", documentDescriptor]]) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
}
