import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import vm from "node:vm";

let slots = [], cursor = 0, effect, tree, invoke;
const requests = [], notifications = [], dispatched = [];
const react = {
  createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity) }),
  useState: initial => { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = typeof value === "function" ? value(slots[i]) : value; }]; },
  useRef: initial => { const i = cursor++; return slots[i] ??= { current: initial }; },
  useEffect: fn => { effect = fn; },
};
const module = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync("src/components/WorktreeSettings.tsx", "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
}).outputText, {
  exports: module.exports,
  CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
  window: {
    innerWidth: 1280,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: event => { dispatched.push(event); },
  },
  require: name => name === "react"
    ? react
    : name === "./GeneralPreferenceSelect"
      ? { GeneralPreferenceSelect: props => react.createElement("general-preference-select", props, props.options.find(o => o.value === props.value)?.label ?? "") }
      : name.endsWith(".css")
        ? {}
        : { tauriInvoke: (...args) => { requests.push(args); return invoke(...args); } },
});
const render = (props = { onNotify: (msg, type) => notifications.push({ msg, type }) }) => {
  cursor = 0;
  tree = module.exports.WorktreeSettings(props);
};
const nodes = node => node && typeof node === "object" ? [node, ...node.children.flatMap(nodes)] : [];
const text = node => node && typeof node === "object" ? node.children.map(text).join(" ") : typeof node === "string" ? node : "";
const input = () => nodes(tree).find(node => node.type === "input" && node.props.id === "worktree-root");
const section = () => nodes(tree).find(node => node.props["aria-labelledby"] === "worktree-preferences-title");
const key = (extra = {}) => ({ key: "s", ctrlKey: true, nativeEvent: {}, preventDefault() {}, stopPropagation() {}, ...extra });
const flush = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
let stored = null;
const defaultRootPath = "C:/Users/demo/.codex/worktrees";
invoke = async (command, args) => {
  if (command === "worktree_preferences_read") return { hostId: "local", preferences: { creationPreference: "ask", autoCleanupEnabled: true, keepCount: 15, upstreamRefreshMode: "never", confirmBeforeDelete: true }, expected: {} };
  if (command === "worktree_default_root") return defaultRootPath;
  if (command === "worktree_repository_rules_list") return { version: null, items: [] };
  assert.equal(args.key, "git-worktree-root");
  if (command === "desktop_state_set") stored = args.value;
  else return stored;
};
render(); const cleanup = effect(); await flush(); render();
assert.equal(input().props.value, "");
assert.equal(input().props.placeholder, defaultRootPath, "worktree-root renders real default root placeholder");
assert.equal(input().props["aria-label"], "工作树根目录");
assert.ok(nodes(section()).includes(input()), "root is inside creation and cleanup");
assert.equal(nodes(tree).some(node => node.type === "button" && text(node) === "保存"), false);
assert.equal(nodes(tree).some(node => node.props?.className === "worktree-page-overview"), false, "no fragile negative-margin overview inside WorktreeSettings");
const rendered = text(tree);
for (const expectedCopy of [
  "创建与清理",
  "创建工作树以进行编辑",
  "Codex 可根据需要创建工作树，将修改与你的修改分开。",
  "工作树根目录",
  "留空以使用默认位置",
  "创建工作树前获取远程更新",
  "创建工作树前，检查远程仓库是否有更新的提交",
  "自动删除旧工作树",
  "先保存一份恢复快照",
  "保留的工作树数量",
  "删除工作树前询问",
  "适用于你手动删除的工作树",
]) {
  assert.ok(rendered.includes(expectedCopy), `missing official copy: ${expectedCopy}`);
}
input().props.onBlur();
assert.equal(requests.filter(([command]) => command === "desktop_state_set").length, 0);
input().props.onChange({ target: { value: "  D:/isolated/trees  " } }); render();
section().props.onKeyDown(key({ nativeEvent: { isComposing: true } }));
assert.equal(requests.filter(([command]) => command === "desktop_state_set").length, 0);
section().props.onKeyDown(key()); await flush(); render();
assert.equal(stored, "D:/isolated/trees");
assert.equal(input().props.value, stored);
assert.match(text(tree), /已保存/);
assert.ok(notifications.some(n => n.msg === "已保存工作树根目录" && n.type === "success"), "saving root triggers toast callback");
assert.ok(dispatched.some(e => e.type === "worktree-root-updated" && e.detail?.worktreesRoot === "D:/isolated/trees"), "saving root dispatches inventory refresh event");
input().props.onChange({ target: { value: "" } }); render();
input().props.onBlur(); await flush(); render();
assert.equal(stored, "", "clearing the root restores the default through persistence");
input().props.onChange({ target: { value: "relative" } }); render();
invoke = async () => { throw Error("absolute path required"); };
input().props.onBlur(); await flush(); render();
assert.equal(input().props.value, "relative");
assert.match(text(tree), /absolute path required/);
invoke = async command => command === "desktop_state_get" ? "different" : undefined;
input().props.onBlur(); await flush(); render();
assert.equal(input().props.value, "relative");
assert.match(text(tree), /读回不一致/);
let release, calls = 0;
invoke = () => { calls++; return new Promise(resolve => { release = resolve; }); };
input().props.onBlur(); section().props.onKeyDown(key());
assert.equal(calls, 1, "duplicate clicks must not write twice");
cleanup(); const before = slots.slice(); release(); await flush();
assert.deepEqual(slots, before, "late response must not update unmounted settings");
assert.equal(calls, 1, "late write does not start a read after unmount");
console.log("PASS WT06: real settings component placeholder/root-event/trim/readback, failure draft retention, duplicate writes and late response isolation");
const parent = fs.readFileSync("src/components/SettingsView.tsx", "utf8");
assert.match(parent, /<WorktreeSettings\b/, "SettingsView mounts WorktreeSettings");
assert.ok(!parent.includes("闲置工作树自动清理保留天数"));
assert.ok(!parent.includes("自动共享 node_modules"));
assert.ok(!parent.includes("desktopPreferences"), "wrapper no longer rewrites or erases historical preference data");
console.log("PASS WT UI wiring: dedicated root editor replaces unsupported policy controls while retaining historical data");
