import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Executes production React callbacks/effects with controlled native IPC, not pixel/native evidence.
const source = ts.transpileModule(fs.readFileSync("src/components/WorktreeSettings.tsx", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
}).outputText;
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const flush = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
const defaults = () => ({ hostId: "local", preferences: { creationPreference: "ask", autoCleanupEnabled: true, keepCount: 15, upstreamRefreshMode: "never", confirmBeforeDelete: true }, expected: {} });
function mount(options = {}) {
  const hooks = [], effects = [], calls = [], frames = [], dispatched = [], notifications = [];
  const listeners = new Map(), winListeners = new Map(), timers = new Map();
  let cursor = 0, tree, changes = 0, focused = "", root = "", data = defaults(), read = options.read ?? (async () => structuredClone(data));
  let write = async args => (data = { hostId: "local", preferences: structuredClone(args.preferences), expected: { revision: calls.length } });
  let repoRulesState = options.repoRules ?? { version: null, items: [] };
  let repoRuleSet = options.repoRuleSet ?? (async args => {
    repoRulesState = {
      version: `rev-${calls.length}`,
      items: repoRulesState.items.map(item =>
        item.commonDir === args.commonDir ? { ...item, preference: args.preference } : item
      ),
    };
    return structuredClone(repoRulesState);
  });
  const modal = { open: false, showModal() { this.open = true; }, close() { this.open = false; } };
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat(Infinity) }),
    useState(initial) { const i = cursor++; if (!(i in hooks)) hooks[i] = initial; return [hooks[i], value => { hooks[i] = typeof value === "function" ? value(hooks[i]) : value; changes++; }]; },
    useRef(initial) { const i = cursor++; return hooks[i] ??= { current: initial }; },
    useEffect(callback) { effects.push(callback); },
  };
  const module = { exports: {} };
  vm.runInNewContext(source, {
    exports: module.exports,
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    window: {
      innerWidth: options.innerWidth ?? 1280,
      addEventListener: (name, callback) => winListeners.set(name, callback),
      removeEventListener: name => winListeners.delete(name),
      dispatchEvent: event => { dispatched.push(event); winListeners.get(event.type)?.(event); },
    },
    document: { addEventListener: (name, callback) => listeners.set(name, callback), removeEventListener: name => listeners.delete(name) },
    requestAnimationFrame: callback => frames.push(callback),
    setTimeout: (callback, delay) => { const id = Symbol(); timers.set(id, { callback, delay }); return id; }, clearTimeout: id => timers.delete(id),
    require(name) {
      if (name === "react") return react;
      if (name === "./GeneralPreferenceSelect") return {
        GeneralPreferenceSelect: props => react.createElement("general-preference-select", props, props.options.find(o => o.value === props.value)?.label ?? ""),
      };
      if (name.endsWith(".css")) return {};
      if (name === "../bridge") return { tauriInvoke: async (command, args) => {
        calls.push({ command, args: structuredClone(args) });
        if (command === "desktop_state_get") return root;
        if (command === "desktop_state_set") { root = args.value; return; }
        if (command === "worktree_default_root") return options.defaultRoot ?? "C:/Users/demo/.codex/worktrees";
        if (command === "worktree_preferences_read") return read(args);
        if (command === "worktree_preferences_write") return write(args);
        if (command === "worktree_repository_rules_list") return structuredClone(repoRulesState);
        if (command === "worktree_repository_rule_set") return repoRuleSet(args);
        throw Error(command);
      } };
      throw Error(name);
    }
  });
  const props = {
    workspaceRoots: options.workspaceRoots,
    hostId: options.hostId ?? "local",
    onNotify: (msg, type) => notifications.push({ msg, type }),
  };
  const walk = node => node && typeof node === "object" ? [node, ...node.children.flatMap(walk)] : [];
  const text = node => typeof node === "string" ? node : node && typeof node === "object" ? node.children.map(text).join("") : "";
  function render() {
    cursor = 0; tree = module.exports.WorktreeSettings(props);
    for (const node of walk(tree)) if (node.props.ref) node.props.ref.current = node.type === "dialog" ? modal : {
      focus() { focused = node.props.id || text(node); },
      contains: target => target === "inside",
      getBoundingClientRect: () => ({ left: 560, right: 576, top: 460, bottom: 476 }),
    };
    frames.splice(0).forEach(callback => callback()); return tree;
  }
  render(); const cleanup = effects[0]();
  return { calls, modal, render, listeners, winListeners, dispatched, notifications, timers, exports: module.exports, text: () => text(render()), get changes() { return changes; }, get focused() { return focused; },
    walk: () => walk(render()),
    find: id => walk(render()).find(node => node.props.id === id),
    button: label => walk(render()).find(node => node.type === "button" && text(node) === label),
    writes: () => calls.filter(call => call.command === "worktree_preferences_write"),
    repoWrites: () => calls.filter(call => call.command === "worktree_repository_rule_set"),
    setRead: callback => read = callback, setWrite: callback => write = callback,
    setRepoRuleSet: callback => repoRuleSet = callback,
    unmount: () => cleanup(),
  };
}
const enter = (isComposing = false) => ({ key: "Enter", keyCode: isComposing ? 229 : 13, nativeEvent: { isComposing }, preventDefault() {}, stopPropagation() {} });
const page = mount(); await flush(); page.render();
const creationSelect = page.find("worktree-creation-preference");
assert.ok(creationSelect, "worktree-creation-preference select rendered");
assert.equal(creationSelect.props.label, "创建工作树以进行编辑");
assert.equal(creationSelect.props.value, "ask");
assert.deepEqual(structuredClone(creationSelect.props.options), [
  { value: "ask", label: "需要时询问" },
  { value: "always", label: "始终允许" },
  { value: "dirty", label: "检出目录存在未提交的更改或未跟踪文件时允许" },
  { value: "never", label: "从不创建" },
]);
assert.equal(page.find("worktree-repository-rules"), undefined, "empty repository list hides repository rules disclosure");
const controlOrder = page.walk().map(n => n.props?.id).filter(id => [
  "worktree-creation-preference",
  "worktree-root",
  "worktree-upstream-refresh",
  "worktree-auto-cleanup",
  "worktree-keep-count",
  "worktree-confirm-delete",
].includes(id));
assert.deepEqual(controlOrder, [
  "worktree-creation-preference",
  "worktree-root",
  "worktree-upstream-refresh",
  "worktree-auto-cleanup",
  "worktree-keep-count",
  "worktree-confirm-delete",
], "exact official 26.1120 worktrees row order");
assert.match(page.text(), /创建工作树以进行编辑.*Codex 可根据需要创建工作树，将修改与你的修改分开。/);
assert.equal(page.exports.shouldCreateWorktreeForEdits("ask", false), "ask");
assert.equal(page.exports.shouldCreateWorktreeForEdits("always", false), true);
assert.equal(page.exports.shouldCreateWorktreeForEdits("dirty", false), false);
assert.equal(page.exports.shouldCreateWorktreeForEdits("dirty", true), true);
assert.equal(page.exports.shouldCreateWorktreeForEdits("never", true), false);
assert.equal(page.find("worktree-auto-cleanup").props["aria-checked"], true);
assert.equal(page.find("worktree-keep-count").props.value, "15");
assert.equal(page.find("worktree-upstream-refresh").props["aria-label"], "创建工作树前获取远程更新");
assert.match(page.text(), /创建工作树前，检查远程仓库是否有更新的提交/);
assert.match(page.text(), /适用于你手动删除的工作树/);
assert.equal(page.find("worktree-snapshot-info").props["aria-label"], "关于恢复快照");
page.find("worktree-snapshot-info").props.onFocus({ currentTarget: { matches: selector => selector === ":focus-visible" } });
assert.match(page.text(), /未被 Git 忽略的未跟踪文件/);
page.find("worktree-snapshot-info-container").props.onBlur({ currentTarget: { contains: () => false } });
assert.equal(page.find("worktree-snapshot-details"), undefined);
page.find("worktree-snapshot-info").props.onPointerEnter({ pointerType: "mouse" });
const [[timerId, hover]] = page.timers;
assert.equal(hover.delay, 150);
assert.equal(page.find("worktree-snapshot-details"), undefined);
page.timers.delete(timerId); hover.callback();
assert.ok(page.find("worktree-snapshot-details"));
page.find("worktree-snapshot-info").props.onPointerLeave();
assert.equal(page.find("worktree-snapshot-details"), undefined);
page.find("worktree-snapshot-info").props.onClick(); assert.ok(page.find("worktree-snapshot-details"));
page.listeners.get("pointerdown")({ target: "inside" }); assert.ok(page.find("worktree-snapshot-details"));
page.listeners.get("pointerdown")({ target: "outside" }); assert.equal(page.find("worktree-snapshot-details"), undefined);
page.find("worktree-snapshot-info").props.onClick();
page.find("worktree-snapshot-info-container").props.onKeyDown({ key: "Escape", preventDefault() {}, stopPropagation() {} });
assert.equal(page.find("worktree-snapshot-details"), undefined);
const edit = value => page.find("worktree-keep-count").props.onChange({ target: { value } });
edit("21"); page.find("worktree-auto-cleanup").props.onClick();
assert.equal(page.modal.open, true); assert.equal(page.focused, "取消");
assert.match(page.text(), /关闭工作树自动删除功能？.*旧工作树会一直保留在磁盘上/);
assert.equal(page.button("关闭").props.className, "worktree-dialog-btn is-primary", "disable confirm uses Official monochrome primary button");
assert.equal(page.writes().length, 0, "opening confirmation must not disable cleanup");
page.button("取消").props.onClick(); page.render();
assert.equal(page.modal.open, false); assert.equal(page.focused, "worktree-auto-cleanup");
assert.equal(page.find("worktree-keep-count").props.value, "21", "cancel retains count draft and enabled preference");
page.find("worktree-auto-cleanup").props.onClick(); page.button("关闭").props.onClick(); await flush(); page.render();
assert.equal(page.writes().at(-1).args.preferences.autoCleanupEnabled, false);
assert.equal(page.find("worktree-auto-cleanup").props["aria-checked"], false);
assert.equal(page.find("worktree-keep-count").props.disabled, true); assert.equal(page.find("worktree-keep-count").props.value, "15");
assert.match(page.text(), /自动删除功能已禁用/);
assert.ok(page.notifications.some(n => n.msg === "自动删除功能已禁用" && n.type === "success"));
page.find("worktree-auto-cleanup").props.onClick(); await flush();
assert.equal(page.find("worktree-auto-cleanup").props["aria-checked"], true, "enable writes directly without dialog");
for (const [input, normalized] of [[" -3.9 ", 1], ["19.9", 19]]) {
  edit(input); page.find("worktree-keep-count").props.onBlur(); await flush();
  assert.equal(page.writes().at(-1).args.preferences.keepCount, normalized);
  assert.equal(page.find("worktree-keep-count").props.value, String(normalized));
}
const count = page.writes().length;
for (const input of ["", "  ", "NaN", "Infinity", "19.9"]) {
  edit(input); page.find("worktree-keep-count").props.onBlur(); await flush();
  assert.equal(page.writes().length, count, "invalid or normalized unchanged count must not write");
  assert.equal(page.find("worktree-keep-count").props.value, "19");
}
edit("23"); page.find("worktree-keep-count").props.onKeyDown(enter(true)); await flush();
assert.equal(page.writes().length, count, "IME confirmation must not submit count");
page.find("worktree-keep-count").props.onKeyDown(enter()); await flush();
assert.equal(page.writes().at(-1).args.preferences.keepCount, 23);
page.find("worktree-creation-preference").props.onChange("dirty"); await flush();
assert.equal(page.writes().at(-1).args.preferences.creationPreference, "dirty");
assert.equal(page.find("worktree-creation-preference").props.value, "dirty");
assert.equal(await page.exports.readWorktreeCreationPreference("local"), "dirty");
page.find("worktree-upstream-refresh").props.onClick(); await flush();
assert.equal(page.writes().at(-1).args.preferences.upstreamRefreshMode, "best-effort");
page.find("worktree-confirm-delete").props.onClick(); await flush();
assert.equal(page.writes().at(-1).args.preferences.confirmBeforeDelete, false);
assert.equal(page.find("worktree-upstream-refresh").props["aria-checked"], true);
assert.ok(page.dispatched.some(e => e.type === "worktree-preferences-updated" && e.detail.preferences.confirmBeforeDelete === false), "writes broadcast updated preference snapshot");
page.winListeners.get("worktree-preferences-updated")({ detail: { hostId: "local", preferences: { creationPreference: "never", autoCleanupEnabled: true, keepCount: 15, upstreamRefreshMode: "best-effort", confirmBeforeDelete: true }, expected: { external: 9 } } });
assert.equal(page.find("worktree-creation-preference").props.value, "never", "external preference update syncs creationPreference");
assert.equal(page.find("worktree-confirm-delete").props["aria-checked"], true, "external preference update syncs confirmBeforeDelete");
assert.equal(page.calls.filter(call => call.command === "worktree_preferences_read").length, page.writes().length + 2, "every accepted write must reread native persisted preferences (+1 direct read helper)");
page.setWrite(async () => { throw Error("CAS conflict"); });
edit("41"); page.find("worktree-keep-count").props.onBlur(); await flush();
assert.equal(page.find("worktree-keep-count").props.value, "41"); assert.match(page.text(), /无法保存自动删除限制.*CAS conflict/);
const reread = defaults(); reread.preferences.keepCount = 31; reread.expected = { external: 2 };
page.setRead(async () => structuredClone(reread)); page.button("重新读取").props.onClick(); await flush();
assert.equal(page.find("worktree-keep-count").props.value, "41", "explicit reread retains failed numeric draft");
page.setWrite(async args => ({ ...reread, preferences: args.preferences, expected: { saved: 3 } }));
page.find("worktree-keep-count").props.onBlur(); await flush();
assert.deepEqual(page.writes().at(-1).args.expected, { external: 2 }, "retry uses refreshed CAS identity");
assert.match(page.text(), /读回不一致/); assert.equal(page.find("worktree-keep-count").props.value, "41");
page.find("worktree-snapshot-info").props.onPointerEnter({ pointerType: "mouse" });
page.unmount();
assert.equal(page.timers.size, 0);
assert.equal(page.listeners.size, 0, "snapshot info outside-interaction listener must be released");
assert.equal(page.winListeners.size, 0, "window preference sync listener must be released");

// Collapsible Repository Rules (`代码仓库规则` / `代码仓库规则 · 已保存 N 条`, override & Reset)
{
  const repoPage = mount({
    workspaceRoots: ["D:/repos/alpha", "D:/other/alpha"],
    repoRules: {
      version: "v1",
      items: [
        { hostId: "local", commonDir: "D:/repos/alpha/.git", root: "D:/repos/alpha", name: "alpha", preference: null },
        { hostId: "local", commonDir: "D:/other/alpha/.git", root: "D:/other/alpha", name: "alpha", preference: "always" },
      ],
    },
  });
  await flush(); repoPage.render();
  const toggle = repoPage.find("worktree-repository-rules");
  assert.ok(toggle, "repository rules toggle rendered when repos exist");
  assert.equal(toggle.props["aria-expanded"], false, "repository rules collapsed by default");
  assert.match(repoPage.text(), /代码仓库规则 · 已保存 1 条/);
  toggle.props.onClick(); repoPage.render();
  assert.equal(repoPage.find("worktree-repository-rules").props["aria-expanded"], true);
  assert.match(repoPage.text(), /D:\/repos\/alpha.*D:\/other\/alpha/, "duplicate repo basenames show full root path descriptions");
  const firstSelect = repoPage.find("worktree-repo-rule-D:/repos/alpha/.git");
  assert.equal(firstSelect.props.value, "inherit");
  assert.equal(firstSelect.props.options[0].label, "使用默认设置");
  firstSelect.props.onChange("never"); await flush(); repoPage.render();
  assert.equal(repoPage.repoWrites().at(-1).args.preference, "never");
  assert.equal(repoPage.repoWrites().at(-1).args.expectedVersion, "v1");
  assert.match(repoPage.text(), /代码仓库规则 · 已保存 2 条/);
  const resetBtn = repoPage.walk().find(n => n.type === "button" && n.props["aria-label"] === "将 D:/other/alpha 重置为默认设置");
  assert.ok(resetBtn, "saved repository rule displays Reset button");
  resetBtn.props.onClick(); await flush(); repoPage.render();
  assert.equal(repoPage.repoWrites().at(-1).args.preference, null);
  assert.match(repoPage.text(), /代码仓库规则 · 已保存 1 条/);
  repoPage.setRepoRuleSet(async () => { throw Error("disk locked"); });
  repoPage.find("worktree-repo-rule-D:/repos/alpha/.git").props.onChange("dirty"); await flush(); repoPage.render();
  assert.match(repoPage.text(), /无法加载或保存此代码仓库的工作树偏好设置/);
  repoPage.unmount();
}

// Remote host honest disabled/greyed-out state
{
  const remote = mount({ hostId: "ssh:prod" });
  await flush(); remote.render();
  assert.match(remote.text(), /暂不支持管理远程主机工作树/);
  assert.equal(remote.find("worktree-root").props.disabled, true);
  assert.equal(remote.find("worktree-auto-cleanup").props.disabled, true);
  assert.equal(remote.find("worktree-creation-preference").props.disabled, true);
  assert.equal(remote.calls.length, 0, "remote host must not invoke local-only worktree commands");
  remote.unmount();
}

const busy = mount(); await flush();
const pending = deferred(); busy.setWrite(() => pending.promise);
busy.find("worktree-keep-count").props.onChange({ target: { value: "32" } });
const input = busy.find("worktree-keep-count"); input.props.onBlur(); input.props.onKeyDown(enter());
busy.find("worktree-upstream-refresh").props.onClick();
assert.equal(busy.writes().length, 1, "blur/Enter/different control share single write guard");
assert.equal(busy.find("worktree-keep-count").props.disabled, true);
busy.unmount(); const before = busy.changes; pending.resolve({ ...defaults(), preferences: { ...defaults().preferences, keepCount: 32 } }); await flush();
assert.equal(busy.changes, before, "late write must not update unmounted state");
assert.equal(busy.calls.filter(call => call.command === "worktree_preferences_read").length, 1, "unmounted write must not dispatch reread");
const failed = mount(); await flush();
failed.setRead(async () => { throw Error("read denied"); }); failed.setWrite(async () => { throw Error("save denied"); });
failed.find("worktree-creation-preference").props.onChange("always"); await flush();
assert.equal(failed.find("worktree-creation-preference").props.value, "ask");
assert.match(failed.text(), /无法保存工作树偏好设置.*save denied/);
failed.find("worktree-upstream-refresh").props.onClick(); await flush();
assert.equal(failed.find("worktree-upstream-refresh").props["aria-checked"], false);
assert.match(failed.text(), /save denied/); failed.button("重新读取").props.onClick(); await flush(); assert.match(failed.text(), /read denied/);
failed.unmount();
const denied = mount({ read: async () => { throw Error("initial denied"); } }); await flush();
assert.match(denied.text(), /initial denied/); assert.equal(denied.find("worktree-auto-cleanup").props.disabled, true);
denied.find("worktree-auto-cleanup").props.onClick(); assert.equal(denied.writes().length, 0);
denied.unmount();
const lateRead = deferred(), loading = mount({ read: () => lateRead.promise });
loading.unmount(); const loadingBefore = loading.changes; lateRead.resolve(defaults()); await flush();
assert.equal(loading.changes, loadingBefore, "late initial read must not update unmounted state");
console.log("PASS worktree preferences production React callbacks: repo rules, remote disabled, confirmation/cancel, normalization/IME, native CAS/reread, failure drafts, singleflight and unmount isolation");
