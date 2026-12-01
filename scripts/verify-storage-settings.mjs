import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import vm from "node:vm";
import { randomUUID } from "node:crypto";

const view = fs.readFileSync("src/components/SettingsView.tsx", "utf8");
const storageComponentSource = fs.readFileSync("src/components/StorageSettings.tsx", "utf8");
const native = fs.readFileSync("src-tauri/src/lib.rs", "utf8");
const backend = fs.readFileSync("src-tauri/src/config_skills.rs", "utf8");
assert.ok(!native.includes("storage_clean_cache"), "STG02: destructive Tauri command stays removed");
assert.ok(!backend.includes("pub fn clean_storage_cache"), "STG02: rollout-deleting implementation stays removed");
assert.ok(!view.includes('"storage_clean_cache"'));
assert.ok(!storageComponentSource.includes("storage_clean_cache"), "STG02: StorageSettings never calls destructive cleanup command");
assert.ok(native.includes("storage_stats_get"), "STG04: local-stat backend command remains supported");
assert.ok(
  /activeSection === "storage" &&[\s\S]*?<StorageSettings\b[\s\S]*?scope=\{JSON\.stringify\(\[connectionIdentity, accountIdentity\]\)\}[\s\S]*?onOpenWorktreesSettings=/.test(view),
  "SettingsView must wire StorageSettings with scope and onOpenWorktreesSettings",
);
assert.ok(!view.includes("setStorageStats") && !view.includes("const formatBytes"), "STG01: SettingsView delegates storage formatting and state");
assert.ok(!view.includes("handleSaveVisual") && !view.includes("saveBanner"), "STG03: no generic storage save/refresh/banner");

const transpile = source => ts.transpileModule(source, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true,
} }).outputText;
const flush = async () => { for (let i = 0; i < 50; ++i) await Promise.resolve(); };
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const identity = { accountId: "account-fixture", userId: "user-fixture", generation: 0 };
const body = { used_bytes: 943718400, allowed_bytes: 1048576000, remaining_bytes: 104857600,
  is_over_limit: false, limit_tier: "plus", plan_type: "plus" };

function load(file, dependencies, requestId) {
  const exports = {};
  vm.runInNewContext(transpile(fs.readFileSync(file, "utf8")), { exports, AbortController, URL, Intl,
    crypto: { randomUUID: requestId ? () => requestId : randomUUID },
    navigator: { userAgent: "Mozilla/5.0 Chrome/140.0.0.0", userAgentData: { platform: "Windows", brands: [{ brand: "Chromium", version: "140" }] } },
    localStorage: { getItem: () => "fixture-device" }, require: dependencies });
  return exports;
}

function client(requestId) {
  const calls = [], cancelled = [], events = {};
  const control = { identity, read: async request => ({ requestId: request.requestId, identity: request.expectedIdentity, body }),
    listen: async (name, handler) => { events[name] = handler; return () => { delete events[name]; }; } };
  const bridge = { tauriInvoke: async (command, args) => {
    if (command === "chatgpt_service_identity") return control.identity;
    if (command === "chatgpt_service_cancel") { cancelled.push(args.requestId); return; }
    assert.equal(command, "chatgpt_service_read");
    calls.push(args.request); return control.read(args.request);
  }, tauriListen: (...args) => control.listen(...args) };
  const service = load("src/chatgptService.ts", name => name === "./bridge" ? bridge : {}, requestId);
  const storage = load("src/storageUsage.ts", name => { assert.equal(name, "./chatgptService"); return service; });
  return { calls, cancelled, events, control, bridge, service, storage };
}

// Keep all src/storageUsage.ts parser & chatgptService transport unit tests intact
const parser = client().storage;
assert.equal(parser.parseStorageUsage(body).usedBytes, body.used_bytes);
assert.equal(parser.storageFullness(parser.parseStorageUsage(body)), "almostFull", "10% boundary is inclusive");
assert.equal(parser.storageFullness(parser.parseStorageUsage({ ...body, remaining_bytes: 104857601 })), "normal");
for (const change of [{ remaining_bytes: 0 }, { remaining_bytes: -1 }, { is_over_limit: true }]) {
  assert.equal(parser.storageFullness(parser.parseStorageUsage({ ...body, ...change })), "full");
}
assert.equal(parser.storageFullness(parser.parseStorageUsage({ ...body, allowed_bytes: 0, remaining_bytes: 0 })), "full");
assert.equal(parser.storageFullness(parser.parseStorageUsage({ ...body, allowed_bytes: 0, remaining_bytes: 1 })), "normal");
assert.equal(parser.parseStorageUsage({ ...body, plan_type: null, limit_tier: undefined }).limitTier, null);
for (const invalid of [null, [], {}, { ...body, used_bytes: -1 }, { ...body, allowed_bytes: -1 },
  { ...body, used_bytes: "0" }, { ...body, remaining_bytes: NaN }, { ...body, remaining_bytes: Infinity },
  { ...body, is_over_limit: null }, { ...body, allowed_bytes: undefined }, { ...body, plan_type: 1 }]) {
  assert.throws(() => parser.parseStorageUsage(invalid));
}
const fixtureIndex = process.argv.indexOf("--native-fixture");
if (fixtureIndex >= 0) {
  const fixture = JSON.parse(fs.readFileSync(process.argv[fixtureIndex + 1], "utf8"));
  const c = client(fixture.requestId); c.control.read = async () => fixture;
  const actual = await c.storage.readStorageUsage(fixture.identity, new AbortController().signal);
  assert.equal(actual.usedBytes, body.used_bytes);
  assert.equal(c.calls[0].operation, "storage_usage");
  console.log("PASS actual Rust service envelope -> production client identity/request guard -> storage parser");
}
{
  const c = client(); const signal = new AbortController().signal;
  await c.storage.readStorageUsage(identity, signal);
  assert.equal(c.calls[0].operation, "storage_usage"); assert.equal(JSON.stringify(c.calls[0].params), "{}");
  assert.equal(c.calls[0].expectedIdentity, identity);
  assert.equal(c.calls[0].profile.deviceId, "fixture-device");
  for (const change of [{ identity: { ...identity, generation: 1 } }, { identity: { ...identity, accountId: "other" } }, { requestId: "wrong" }]) {
    c.control.read = async request => ({ requestId: request.requestId, identity, body, ...change });
    await assert.rejects(c.storage.readStorageUsage(identity, signal), /账号发生变化/);
  }
  const late = deferred(); c.control.read = () => late.promise;
  const controller = new AbortController(); const reading = c.storage.readStorageUsage(identity, controller.signal);
  controller.abort(); assert.equal(c.cancelled.length, 1);
  const request = c.calls.at(-1); late.resolve({ requestId: request.requestId, identity, body });
  await assert.rejects(reading, /取消/);
}

// DeviceStorageSettings (463215) UI component verification
const sampleLocalStats = {
  codexHome: "C:/Users/fixture/.codex",
  totalBytes: 157286400, // 150 MB
  sessionsBytes: 104857600, // 100 MB
  worktreesBytes: 41943040, // 40 MB
  skillsBytes: 5242880, // 5 MB
  automationsBytes: 3145728, // 3 MB
  configBytes: 2097152, // 2 MB
  worktreeCount: 2,
  skillCount: 4,
  automationCount: 1,
};

function surface(initialProps = {}) {
  const c = client();
  const invokes = [];
  const control = {
    native: true,
    stats: async () => sampleLocalStats,
    reveal: async () => {},
  };
  let slots = [], cursor = 0, pending = [], props = { scope: "a", ...initialProps }, tree;
  const react = {
    Fragment: "fragment",
    createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity) }),
    useState: initial => { const i = cursor++; if (!(i in slots)) slots[i] = initial;
      return [slots[i], value => { slots[i] = typeof value === "function" ? value(slots[i]) : value; }]; },
    useRef: initial => { const i = cursor++; return slots[i] ??= { current: initial }; },
    useEffect: (fn, deps) => { const i = cursor++, old = slots[i];
      if (!old || deps.some((value, index) => value !== old.deps[index])) pending.push(() => { old?.stop?.(); slots[i] = { deps, stop: fn() }; }); },
  };
  const bridge = {
    isTauriRuntime: () => control.native,
    tauriInvoke: async (command, args) => {
      invokes.push([command, args]);
      if (command === "storage_stats_get") return control.stats();
      if (command === "reveal_path_in_explorer") return control.reveal(args);
      throw Error(`unexpected command: ${command}`);
    },
  };
  const component = load("src/components/StorageSettings.tsx", name => {
    if (name === "react") return react;
    if (name.endsWith(".css")) return {};
    if (name === "../bridge") return bridge;
    assert.equal(name, "../storageUsage"); return c.storage;
  });
  const render = next => { if (next) props = { ...props, ...next }; cursor = 0; tree = component.StorageSettings(props); return tree; };
  const effects = () => { const queue = pending; pending = []; queue.forEach(fn => fn()); };
  const walk = node => !node || typeof node !== "object" ? [] : [node, ...node.children.flatMap(walk)];
  const content = node => node == null || typeof node === "boolean" ? "" : typeof node === "object" ? node.children.map(content).join(" ") : String(node);
  return {
    invokes,
    control,
    render,
    effects,
    nodes: () => walk(tree),
    text: () => content(tree),
    buttons: name => walk(tree).filter(node => node.type === "button" && content(node).trim() === name),
    button: name => walk(tree).find(node => node.type === "button" && content(node).trim() === name),
    start: async () => { render(); effects(); await flush(); render(); effects(); },
    settle: async () => { await flush(); render(); effects(); },
    unmount: () => slots.forEach(slot => slot?.stop?.()),
  };
}

// 1. Official DeviceStorageSettings primary view, actions, disabled cleanup, local breakdown & Browse folder
let worktreeClicks = 0, archiveClicks = 0;
let h = surface({
  onOpenWorktreesSettings: () => { worktreeClicks++; },
  onOpenArchivedChats: () => { archiveClicks++; },
});
h.render();
assert.match(h.text(), /此设备/);
assert.match(h.text(), /管理存储在此电脑上的聊天和工作树/);
assert.match(h.text(), /正在统计存储空间用量/);
assert.doesNotMatch(h.text(), /查看你的 ChatGPT 存储空间使用情况|无法加载存储空间使用情况|请先登录 ChatGPT|重新读取/);
h.effects(); await h.settle();

const txt = h.text();
assert.match(txt, /管理工作树/);
assert.match(txt, /查看工作副本，并选择要保留的旧工作树数量/);
assert.match(txt, /已归档的聊天/);
assert.match(txt, /恢复或删除单个已归档的聊天/);
assert.match(txt, /清理旧聊天/);
assert.match(txt, /永久删除前，请先查看聊天及其子智能体/);
assert.match(txt, /Codex 占用\s*150 MB/);
assert.match(txt, /聊天.*100 MB/);
assert.match(txt, /工作树.*40 MB/);
assert.match(txt, /其他.*10 MB/);
assert.match(txt, /各文件夹的存储用量/);
assert.match(txt, /应用数据文件夹/);
assert.match(txt, /C:\/Users\/fixture\/\.codex/);
assert.ok(h.nodes().some(n => n.props?.className === "storage-usage-bar"), "renders segmented usage bar");

// Action rows: 管理工作树 & 已归档的聊天 wire callbacks; 清理旧聊天 is honestly disabled
const manageButtons = h.buttons("管理");
assert.equal(manageButtons.length, 2);
manageButtons[0].props.onClick();
manageButtons[1].props.onClick();
assert.equal(worktreeClicks, 1);
assert.equal(archiveClicks, 1);

const cleanupReviewBtn = h.button("查看");
assert.ok(cleanupReviewBtn);
assert.equal(cleanupReviewBtn.props.disabled, true, "STG02: 清理旧聊天 button is honestly disabled");
assert.equal(cleanupReviewBtn.props["aria-disabled"], "true");

// Browse folder calls reveal_path_in_explorer; Refresh re-invokes storage_stats_get
await h.button("浏览").props.onClick();
assert.deepEqual(JSON.parse(JSON.stringify(h.invokes.at(-1))), ["reveal_path_in_explorer", { path: "C:/Users/fixture/.codex" }]);

h.control.reveal = async () => { throw Error("explorer unavailable"); };
await h.button("浏览").props.onClick();
await h.settle();
assert.match(h.text(), /无法打开此文件夹/);

const beforeRefresh = h.invokes.filter(([cmd]) => cmd === "storage_stats_get").length;
h.button("刷新").props.onClick();
h.render(); h.effects(); await h.settle();
assert.equal(h.invokes.filter(([cmd]) => cmd === "storage_stats_get").length, beforeRefresh + 1);
h.unmount();

// 2. Local stats error & Retry recovery + no cloud quota error when offline
h = surface();
h.control.stats = async () => { throw Error("disk read failed"); };
await h.start();
assert.match(h.text(), /无法统计存储空间用量/);
assert.match(h.text(), /disk read failed/);
assert.doesNotMatch(h.text(), /请先登录 ChatGPT|云端配额/);
h.control.stats = async () => sampleLocalStats;
h.button("重试").props.onClick();
h.render(); h.effects(); await h.settle();
assert.match(h.text(), /150 MB/);
assert.doesNotMatch(h.text(), /disk read failed/);
h.unmount();

// 3. Stale response after scope change / unmount is discarded
h = surface({ scope: "a" });
const slowFirst = deferred();
h.control.stats = () => slowFirst.promise;
await h.start();
h.control.stats = async () => ({ ...sampleLocalStats, totalBytes: 20971520, sessionsBytes: 20971520, worktreesBytes: 0, skillsBytes: 0, automationsBytes: 0, configBytes: 0 });
h.render({ scope: "b" }); h.effects(); await h.settle();
assert.match(h.text(), /20 MB/);
slowFirst.resolve(sampleLocalStats);
await h.settle();
assert.doesNotMatch(h.text(), /150 MB/);
h.unmount();

console.log("PASS STG01-STG04 safety regressions, storageUsage parser/client contracts, and 26.1120 DeviceStorageSettings (此设备, worktrees/archive actions, disabled cleanup, local breakdown, folder browse & refresh)");
console.log("NOT TESTED: real authenticated HTTP, official pixel parity, native GUI/IME, bulk old-chat cleanup backend");
