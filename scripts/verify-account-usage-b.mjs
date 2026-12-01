import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

let slots = [], cursor = 0, effects = [], pendingEffects = [], changed = false;
const listeners = new Map();
const react = {
  useState(initial) { const index = cursor++; if (!(index in slots)) slots[index] = initial;
    return [slots[index], value => { const next = typeof value === "function" ? value(slots[index]) : value; changed ||= !Object.is(next, slots[index]); slots[index] = next; }]; },
  useRef(initial) { const index = cursor++; return slots[index] ||= { current: initial }; },
  useEffect(callback, deps) { const index = cursor++, previous = effects[index];
    if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) pendingEffects.push(() => {
      previous?.cleanup?.(); effects[index] = { deps, cleanup: callback() };
    }); },
};
const account = id => ({ account: { type: "chatgpt", email: `${id}@example.invalid`, planType: "pro" }, workspaceRouting: { chatgptAccountId: id } });
let read, rates, service;
let accountCalls = 0, serviceCalls = 0, rateCalls = 0;
const exports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync("src/accountUsage.ts", "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText, { exports, AbortController, require: name => {
  if (name === "react") return react;
  if (name === "./config") return { accountRead: () => { accountCalls++; return read(); }, accountRateLimitsRead: () => { rateCalls++; return rates(); } };
  if (name === "./bridge") return { tauriListen: async (name, listener) => {
    const set = listeners.get(name) || new Set(); listeners.set(name, set); set.add(listener); return () => set.delete(listener);
  } };
  if (name === "./chatgptService") return { serviceIdentity: async () => ({ accountId: "a", userId: "u", generation: 1 }),
    readChatgptService: (...args) => { serviceCalls++; assert.equal(args[0], "wham_usage"); assert.deepEqual(Object.keys(args[1]), []); return service(...args); }, serviceErrorMessage: () => "服务暂不可用" };
  throw Error(`Unexpected module ${name}`);
} });
const { normalizeServiceUsage, normalizeConnectionUsage, defaultUsageGroups, loadUsageSnapshot, useAccountUsage } = exports;
const rawWindow = (used, seconds = 18000, resetAt = 1800000000) => ({ used_percent: used, limit_window_seconds: seconds, reset_at: resetAt });
const raw = (used, extra = {}) => ({ plan_type: "pro", rate_limit: { primary_window: rawWindow(used, 604800), secondary_window: rawWindow(0) },
  additional_rate_limits: [{ limit_name: " GPT_5.3 Codex Spark ", rate_limit: { primary_window: rawWindow(25) } },
    { limit_name: "other", rate_limit: { primary_window: rawWindow(35) } }, { limit_name: "other", rate_limit: { primary_window: rawWindow(45) } },
    { limit_name: " ", rate_limit: {} }], credits: { has_credits: true, unlimited: false, balance: "0.012345" }, ...extra });
let data = normalizeServiceUsage(raw(80));
assert.equal(data.groups.length, 4); assert.equal(new Set(data.groups.map(group => group.key)).size, 4);
assert.equal(data.groups[0].windows[0].minutes, 300); assert.equal(data.groups[0].windows[0].remaining, 100);
assert.equal(data.groups[0].windows[1].remaining, 20); assert.equal(data.groups[0].windows[0].resetsAt, 1800000000);
assert.equal(defaultUsageGroups(data.groups).length, 2); assert.equal(data.credits.balance, "0.012345");
assert.equal(data.unifiedMeter, false);
assert.equal(normalizeServiceUsage(raw(10, { show_unified_usage_in_settings: true })).unifiedMeter, true);
for (const unknown of [null, undefined, "0", NaN, Infinity, -1]) {
  assert.equal(normalizeServiceUsage({ rate_limit: { primary_window: rawWindow(unknown) } }).groups[0].windows[0].remaining, null);
}
assert.equal(normalizeServiceUsage({ rate_limit: { primary_window: rawWindow(150) } }).groups[0].windows[0].remaining, 0);
assert.equal(normalizeServiceUsage({ rate_limit: { primary_window: rawWindow(0, 0) } }).groups[0].windows.length, 0);
assert.equal(normalizeServiceUsage({ credits: { has_credits: true } }).credits.balance, null);
assert.throws(() => normalizeServiceUsage(null)); assert.throws(() => normalizeServiceUsage([]));
data = normalizeConnectionUsage({ rateLimits: { primary: { usedPercent: 99 } }, rateLimitsByLimitId: {
  first: { limitName: "first", primary: { usedPercent: 0, windowDurationMins: 300 } },
  second: { limitName: "second", primary: { windowDurationMins: 10080 }, secondary: { usedPercent: 100, windowDurationMins: 10080 } },
} });
assert.equal(data.groups.length, 2); assert.equal(data.groups[0].windows[0].minutes, 300);
assert.equal(data.groups[1].windows[0].remaining, null); assert.equal(data.groups[1].windows[1].remaining, 0);
console.log("PASS AC08-U01: all groups retained; default core/Spark; sorted independent windows; missing differs from known zero; credits and seconds retain units");

read = async () => ({ account: null }); rates = async () => ({}); service = async () => raw(80);
data = await loadUsageSnapshot(new AbortController().signal);
assert.equal(data.mode, "signed-out"); assert.equal(serviceCalls, 0); assert.equal(rateCalls, 0);
read = async () => account("a"); rates = async () => ({ accountId: "a", rateLimitsByLimitId: { a: { primary: { usedPercent: 0, windowDurationMins: 300 } }, b: { primary: { windowDurationMins: 300 } } } });
service = async () => null;
data = await loadUsageSnapshot(new AbortController().signal);
assert.equal(data.source, "connection"); assert.equal(data.groups.length, 2); assert.ok(data.warning);
service = async () => { throw Error("restricted"); }; rates = async () => { throw Error("unavailable"); };
data = await loadUsageSnapshot(new AbortController().signal);
assert.equal(data.source, null); assert.equal(data.groups.length, 0); assert.equal(data.credits, null);
let reads = 0; read = async () => account(++reads === 1 ? "a" : "b");
await assert.rejects(() => loadUsageSnapshot(new AbortController().signal), /账号发生变化/);
read = async () => account("a"); rates = async () => ({ accountId: "b" }); service = async () => null;
await assert.rejects(() => loadUsageSnapshot(new AbortController().signal), /所属账号/);
const aborted = new AbortController(); aborted.abort(); const previous = serviceCalls;
await assert.rejects(() => loadUsageSnapshot(aborted.signal), /取消/); assert.equal(serviceCalls, previous);
console.log("PASS AC08-U02: signed-out never fetches protected data; null/error fallback explicit; identity mismatch and cancellation reject without inventing history");

let view, identity = "account-a", connection = "server-1";
function render() { cursor = 0; pendingEffects = []; changed = false; view = useAccountUsage(identity, connection); pendingEffects.splice(0).forEach(effect => effect()); }
const settle = async () => { for (let i = 0; i < 30; i++) { await Promise.resolve(); if (changed) render(); } };
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const emit = (name, event) => [...(listeners.get(name) || [])].forEach(listener => listener(event));
rates = async () => ({}); let old = deferred(), newer = deferred();
service = () => old.promise; render(); await settle(); assert.equal(view.loading, true);
service = () => newer.promise; emit("app-server:notification", { method: "account/rateLimits/updated" }); await settle();
newer.resolve(raw(90)); await settle(); assert.equal(view.data.groups[0].windows[1].remaining, 10);
old.resolve(raw(10)); await settle(); assert.equal(view.data.groups[0].windows[1].remaining, 10);
let late = deferred(); service = () => late.promise; void view.refresh(); await settle(); assert.equal(view.data, null);
service = async () => raw(40); identity = "account-b"; render(); assert.equal(view.data, null); await settle();
assert.equal(view.data.groups[0].windows[1].remaining, 60);
late.resolve(raw(1)); await settle(); assert.equal(view.data.groups[0].windows[1].remaining, 60);
emit("app-server:status", { connected: false }); await settle(); assert.equal(view.data, null); assert.match(view.error, /断开/);
emit("app-server:status", { connected: true }); await settle(); assert.equal(view.data.groups[0].windows[1].remaining, 60);
late = deferred(); service = () => late.promise; void view.refresh(); await settle(); effects.forEach(effect => effect?.cleanup?.());
assert.equal([...listeners.values()].reduce((sum, set) => sum + set.size, 0), 0);
const frozen = slots.slice(); late.resolve(raw(0)); await settle(); assert.deepEqual(slots, frozen);
console.log("PASS AC08-U03: production hook clears old data; notification invalidates pre-push GET; identity/restart/unmount reject late results and release subscriptions");

const source = fs.readFileSync("src/components/SettingsView.tsx", "utf8");
assert.ok(source.includes('<UsageSettings accountIdentity={accountIdentity} connectionIdentity={connectionIdentity} />'));
assert.ok(source.includes('slug: "usage"')); assert.ok(!source.includes("handleSaveVisual"), "dedicated settings must not expose generic configuration writes");
assert.ok(!source.includes("usageLast14Days")); assert.ok(!source.includes("accountRateSnapshot"));
const app = fs.readFileSync("src/App.tsx", "utf8");
assert.match(app, /onOpenUsage=\{\(\) => \{\s*setSettingsInitialSection\("usage"\)/);
console.log("PASS AC08-U04: separate account/usage routes; profile menu opens usage; old first-limit and synthetic 14-day chart removed");

let uiData = { mode: "chatgpt", source: "service", unifiedMeter: false, ...normalizeServiceUsage(raw(null)), warning: null };
let uiLoading = false, uiError = null, refreshCount = 0;
const uiSlots = [];
let uiCursor = 0;
const ui = {}, uiReact = {
  Fragment: "fragment",
  createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity) }),
  useState(initial) { const index = uiCursor++; if (!(index in uiSlots)) uiSlots[index] = initial;
    return [uiSlots[index], value => { uiSlots[index] = typeof value === "function" ? value(uiSlots[index]) : value; }]; },
};
vm.runInNewContext(ts.transpileModule(fs.readFileSync("src/components/UsageSettings.tsx", "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
}).outputText, { exports: ui, Intl, Date, require: name => {
  if (name === "react") return uiReact;
  if (name.endsWith(".css")) return {};
  if (name === "../bridge") return { isTauriRuntime: () => false, tauriInvoke: async () => null };
  return {
    defaultUsageGroups,
    useAccountUsage: () => ({ data: uiData, loading: uiLoading, error: uiError, refresh() { refreshCount++; } }),
  };
} });
function expand(node) {
  if (!node || typeof node !== "object") return node;
  if (typeof node.type === "function") return expand(node.type(node.props));
  return { ...node, children: (node.children || []).map(expand) };
}
const renderUi = () => { uiCursor = 0; return expand(ui.UsageSettings({ connectionIdentity: "server" })); };
const nodes = node => !node || typeof node !== "object" ? [] : [node, ...(node.children || []).flatMap(nodes)];
const textOf = node => typeof node === "string" || typeof node === "number" ? String(node) : (node?.children || []).map(textOf).join("") || "";

let tree = renderUi();
assert.equal(nodes(tree).filter(node => node.type === "progress").length, 2, "unknown core weekly must not draw 100% remaining");
const initialText = textOf(tree);
assert.ok(!initialText.includes("当前套餐"), "strips custom 当前套餐 card");
assert.ok(!nodes(tree).some(node => node.type === "button" && textOf(node) === "刷新"), "strips custom top-right refresh pill");
assert.ok(initialText.includes("套餐限额"));
assert.ok(initialText.includes("Codex、Work、工作空间智能体和 ChatGPT for Excel 共享使用额度"));
assert.ok(initialText.includes("GPT-5.3-Codex-Spark 使用限额"));
assert.ok(initialText.includes("暂不可用"));
assert.ok(initialText.includes("剩余额度：0.012345"));
assert.ok(initialText.includes("当前余额"));
assert.ok(!initialText.includes("other"));
assert.ok(initialText.includes("剩余 100%"));
assert.ok(!initialText.includes("ChatGPT 全部功能共用一个用量统计"), "unified meter notice stays hidden when false");
assert.ok(nodes(tree).some(node => node.type === "button" && textOf(node) === "购买更多额度" && node.props.disabled === true), "honestly greys out 购买更多额度");
assert.ok(nodes(tree).some(node => node.type === "button" && textOf(node) === "升级套餐" && node.props.disabled === true), "honestly greys out 升级套餐");
for (const unbacked of ["购买即时重置", "查看套餐", "自动充值", "使用重置额度", "允许助手使用用量重置次数", "最近的套餐用量"]) {
  assert.ok(!initialText.includes(unbacked), `must not render unbacked control: ${unbacked}`);
}

uiData = { mode: "signed-out", unifiedMeter: false, groups: [] };
tree = renderUi();
assert.equal(nodes(tree).filter(node => node.type === "progress").length, 0);
assert.match(textOf(tree), /先登录/);
console.log("PASS AC08-U05: actual TSX renders known zero as 100% remaining, unknown without a bar, no fabricated credits/history or extra default groups");

// AC08-U06: 26.1120.6357.0 parity details (unified meter, plan tiers, reset formatting, low threshold, credits, loading/error/retry)
assert.equal(ui.formatPlanLabel("free"), "ChatGPT 免费版");
assert.equal(ui.formatPlanLabel("go"), "ChatGPT Go");
assert.equal(ui.formatPlanLabel("plus"), "ChatGPT Plus");
assert.equal(ui.formatPlanLabel("prolite"), "ChatGPT Pro 100");
assert.equal(ui.formatPlanLabel("pro"), "ChatGPT Pro 200");
assert.equal(ui.formatPlanLabel("promax"), "ChatGPT Pro 500");
assert.equal(ui.formatPlanLabel(null), "暂不可用");

assert.equal(ui.usageWindowLabel(300), "5 小时限额");
assert.equal(ui.usageWindowLabel(10080), "每周限额");
assert.equal(ui.usageWindowLabel(43200), "每月使用限额");
assert.equal(ui.usageWindowLabel(1440), "每日使用限额");
assert.match(ui.usageWindowLabel(120), /2 小时 用量上限/);

const nowMs = 1_700_000_000_000;
assert.equal(ui.formatResetAt(null, nowMs), null);
assert.equal(ui.formatResetAt(1_700_000_000, nowMs)?.text, "立即重置");
const futureReset = ui.formatResetAt(1_700_000_000 + 3600 * 2 + 60 * 15, nowMs);
assert.ok(futureReset?.text.endsWith("后重置") && futureReset.title.length > 0);

uiData = {
  mode: "chatgpt",
  source: "service",
  unifiedMeter: true,
  ...normalizeServiceUsage(raw(95, { plan_type: "plus", show_unified_usage_in_settings: true, credits: { has_credits: true, unlimited: true } })),
  warning: null,
};
tree = renderUi();
const unifiedText = textOf(tree);
assert.ok(unifiedText.includes("ChatGPT 全部功能共用一个用量统计"));
assert.ok(unifiedText.includes("ChatGPT 和 Codex 的所有功能共用此额度。"));
assert.ok(unifiedText.includes("无限额度"));
assert.ok(nodes(tree).some(node => node.type === "progress" && node.props.className === "usage-limit-low"), "remaining <= 10 uses warning bar class");

uiData = {
  mode: "chatgpt",
  source: "service",
  unifiedMeter: false,
  ...normalizeServiceUsage({ plan_type: "free", rate_limit: {}, credits: { has_credits: false, unlimited: false } }),
  warning: null,
};
tree = renderUi();
assert.ok(textOf(tree).includes("无可用额度"));
assert.ok(textOf(tree).includes("用量限制暂不可用。"));

uiData = null; uiLoading = true; uiError = null;
tree = renderUi();
assert.ok(textOf(tree).includes("正在加载使用情况设置…"));
assert.equal(tree.props["aria-busy"], true);
assert.equal(nodes(tree).some(node => node.type === "button" && textOf(node) === "刷新"), false);

uiLoading = false; uiError = "使用情况读取失败，请重试。";
tree = renderUi();
const retryBtn = nodes(tree).find(node => node.type === "button" && textOf(node) === "重试");
assert.ok(retryBtn, "error state renders retry button");
retryBtn.props.onClick();
assert.equal(refreshCount, 1);
console.log("PASS AC08-U06: 26.1120.6357.0 parity UI states, plan tiers, unified meter, reset format, low bar, credits, and retry verified");
