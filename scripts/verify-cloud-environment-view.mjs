import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const compile = file => ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React,
} }).outputText;
const walk = node => Array.isArray(node) ? node.flatMap(walk) : node && typeof node === "object" ? [node, ...(node.children ?? []).flatMap(walk)] : [];
const text = node => walk(node).flatMap(item => (item.children ?? []).filter(value => typeof value === "string" || typeof value === "number")).join(" ");
const plain = value => JSON.parse(JSON.stringify(value));
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const flush = async () => { for (let i = 0; i < 40; ++i) await Promise.resolve(); };
const identity = { accountId: "account", userId: "user", generation: 1 };
const access = { identity, available: true, canManage: true, rbacEnabled: false, gateEvidence: "personal-plan" };
const summary = (id = "one", extra = {}) => ({ id, name: `环境 ${id}`, version_id: "v1", share_settings: "private", repositories: [{ repository_id: "repo", ref: "main" }], ...extra });
const config = (id = "one", extra = {}) => ({ ...summary(id), status: "ready", network_policy: { type: "disabled" }, ...extra });

export function cloudEnvironmentHarness({ listenerError, deferredListener = false, embedded = false, onOpenDraft, pendingDraft = null, onCloseCreate } = {}) {
  const hooks = [], effects = [], layouts = [], calls = [], listeners = [], timers = new Map(), elements = new Map(), events = new Map();
  let cursor = 0, domIndex = 0, writes = 0, clock = 0, nextTimer = 0, tree, unlistened = 0;
  const document = { body: {}, activeElement: null,
    addEventListener(name, fn) { if (!events.has(name)) events.set(name, new Set()); events.get(name).add(fn); },
    removeEventListener(name, fn) { events.get(name)?.delete(fn); },
    getElementById(id) { return walk(tree).find(n => n.props?.id === id)?.element ?? null; },
  };
  const window = { innerWidth: 1280, innerHeight: 800, addEventListener() {}, removeEventListener() {} };
  const React = {
    Fragment: Symbol("fragment"),
    createElement(type, props, ...children) {
      if (type === React.Fragment) return children.flat(Infinity);
      if (typeof type === "function") return type({ ...props, children });
      const node = { type, props: props ?? {}, children: children.flat(Infinity) };
      const key = `${domIndex++}:${type}:${props?.key ?? ""}`;
      let element = elements.get(key);
      if (!element) { element = { focus() { document.activeElement = this; }, contains(value) { return value === this; },
        showModal() { this.open = true; }, close() { this.open = false; },
        getBoundingClientRect() { return { right: 900, bottom: 200, top: 172 }; },
        querySelector() { return walk(tree).find(n => n.props.role === "menuitem" && !n.props.disabled)?.element; },
        querySelectorAll() { return walk(tree).filter(n => n.props.role === "menuitem" && !n.props.disabled).map(n => n.element); },
      }; elements.set(key, element); }
      node.element = element; element.node = node;
      if (typeof props?.ref === "function") props.ref(element); else if (props?.ref) props.ref.current = element;
      return node;
    },
    useState(initial) { const i = cursor++; if (!(i in hooks)) hooks[i] = typeof initial === "function" ? initial() : initial;
      return [hooks[i], value => { writes++; hooks[i] = typeof value === "function" ? value(hooks[i]) : value; }]; },
    useRef(initial) { const i = cursor++; return hooks[i] ?? (hooks[i] = { current: initial }); },
    useId() { return `test-id-${cursor++}`; },
  };
  const effect = queue => (fn, deps) => { const i = cursor++, old = hooks[i];
    if (!old || !deps || deps.some((value, j) => !Object.is(value, old.deps?.[j]))) {
      hooks[i] = { deps, cleanup: old?.cleanup }; queue.push(() => { hooks[i].cleanup?.(); hooks[i].cleanup = fn(); });
    }
  };
  React.useEffect = effect(effects); React.useLayoutEffect = effect(layouts); React.default = React;
  const call = (operation, args, signal) => { const pending = deferred(); calls.push({ operation, args, signal, ...pending }); return pending.promise; };
  const data = {};
  vm.runInNewContext(compile("src/cloudEnvironmentService.ts"), { exports: data, require: () => ({ serviceErrorMessage: cause => cause.message || cause.code }) });
  const view = {};
  vm.runInNewContext(compile(process.env.CLOUD_ENVIRONMENT_VIEW_SOURCE ?? "src/components/CloudEnvironmentsView.tsx"), { exports: view, AbortController, document, window,
    localStorage: { getItem() { assert.fail("no fabricated cloud resources"); }, setItem() { assert.fail("no fabricated cloud persistence"); } },
    setTimeout(callback, delay) { const id = ++nextTimer; timers.set(id, { callback, due: clock + delay, delay }); return id; }, clearTimeout(id) { timers.delete(id); },
    require(name) {
      if (name === "react") return React;
      if (name === "react-dom") return { createPortal: node => node };
      if (name === "lucide-react") return new Proxy({}, { get: (_, key) => String(key) });
      if (name.endsWith(".css")) return {};
      if (name === "../bridge") return { tauriListen: (_event, callback) => {
        const pending = deferred(); listeners.push({ callback, ...pending });
        return listenerError ? Promise.reject(listenerError) : deferredListener ? pending.promise : Promise.resolve(() => unlistened++);
      } };
      if (name === "../cloudEnvironmentAccess") return { readCloudEnvironmentAccess: signal => call("access", [], signal) };
      if (name === "../cloudDraftSession") return { createCloudDraftSession: (environment, names, current, signal) => call("create", [environment, names, current], signal) };
      if (name === "../cloudDraftRepositoryApply") return { pendingRepositoryApplySession: () => pendingDraft };
      if (name === "../cloudEnvironmentReply") return { pendingCloudReplySession: () => null };
      if (name === "../cloudEnvironmentPublish") return { pendingCloudPublication: () => null };
      if (name === "../cloudManageClient") return {
        deleteCloudEnvironmentConfig: (id, current, signal) => call("deleteConfig", [id, current], signal),
        updateCloudEnvironmentConfig: (payload, current, signal) => call("updateConfig", [payload, current], signal),
      };
      if (name === "./CloudPersonalVault") return {
        CloudPersonalVault: ({ identity: vaultIdentity, environments, scope }) =>
          React.createElement("section", { "data-testid": "cloud-personal-vault", identity: vaultIdentity, environments, scope }, "个人保险库内容"),
      };
      if (name === "./CloudDraftRepositories") return { CloudRepositoryDialog: ({ onClose, onSave, onRestoreFocus, initial, original, create }) =>
        React.createElement("div", { role: "dialog", initial, original, create, onRestoreFocus },
          React.createElement("button", { onClick: () => { onClose(); onRestoreFocus?.(); } }, "取消选择"),
          React.createElement("button", { onClick: () => onSave([
            { id: "repo-a", name: "owner/full-a", repositoryName: "canonical-a", ref: "main" },
            { id: "repo-b", name: "owner/full-b", repositoryName: "canonical-b", ref: "release" },
          ]) }, "开始设置")) };
      if (name === "../cloudEnvironmentSetup") return {
        hasPendingCloudEnvironmentSetup: () => false,
        openCloudEnvironmentSetup: (selection, current, signal) => call("setup", [selection, current], signal),
      };
      if (name === "../chatgptService") return { readCloudService: (operation, params, current, signal) => call(operation, [params, current], signal), serviceErrorMessage: cause => cause.message || cause.code };
      if (name === "../cloudEnvironmentService") return { ...data, loadCloudCatalog: (current, signal) => call("catalog", [current], signal), loadRepositoryName: (id, current, signal) => call("repository", [id, current], signal) };
      assert.fail(name);
    },
  });
  return { calls, listeners, document, data,
    render() { cursor = 0; domIndex = 0; tree = view.CloudEnvironmentsView({ embedded, onOpenDraft, onCloseCreate }); while (layouts.length) layouts.shift()(); while (effects.length) effects.shift()(); return tree; },
    tick(ms) { clock += ms; for (const [id, timer] of [...timers]) if (timer.due <= clock) { timers.delete(id); timer.callback(); } },
    invalidate() { listeners.at(-1).callback(); },
    key(value) { for (const fn of events.get("keydown") ?? []) fn({ preventDefault() {}, stopPropagation() {}, ...value }); },
    unmount() { for (const hook of hooks) hook?.cleanup?.(); },
    get writes() { return writes; }, get unlistened() { return unlistened; }, get timers() { return [...timers.values()]; },
  };
}
const latest = (h, operation) => h.calls.filter(call => call.operation === operation).at(-1);
const count = (h, operation) => h.calls.filter(call => call.operation === operation).length;
const button = (h, label) => { const node = walk(h.render()).find(n => n.type === "button" && (n.props["aria-label"] === label || text(n) === label)); assert.ok(node, `button ${label}: ${text(h.render())}`); return node; };
const input = h => walk(h.render()).find(n => n.type === "input");
async function boot(h = cloudEnvironmentHarness(), raw = [summary()], overrides = {}, resolveNames = true) {
  h.render(); await flush(); latest(h, "access").resolve({ ...access, ...overrides }); await flush();
  if ({ ...access, ...overrides }.available) {
    latest(h, "catalog").resolve({ items: raw.map(h.data.parseCloudSummary), errors: {} }); await flush();
    if (resolveNames) { h.calls.filter(c => c.operation === "repository").forEach(c => c.resolve({ name: "owner/actual-repository", error: null })); await flush(); }
  }
  h.render(); return h;
}
function open(h, id = "one") { const trigger = button(h, `针对 环境 ${id} 的操作`); trigger.props.onClick({ currentTarget: trigger.element }); button(h, "查看").props.onClick(); h.render(); return trigger; }
let passed = 0;
async function check(name, run) { await run(); passed++; console.log(`PASS ${name}`); }

await check("listener confirmation, rejection and late unsubscribe", async () => {
  const h = cloudEnvironmentHarness({ deferredListener: true }); h.render(); await flush(); assert.equal(h.calls.length, 0);
  h.listeners[0].resolve(() => {}); await flush(); assert.equal(h.calls[0].operation, "access"); h.unmount();
  const failed = cloudEnvironmentHarness({ listenerError: Error("listener unavailable") }); failed.render(); await flush(); assert.equal(failed.calls.length, 0); assert.match(text(failed.render()), /listener unavailable/); failed.unmount();
  const late = cloudEnvironmentHarness({ deferredListener: true }); late.render(); late.unmount(); const writes = late.writes; let cleaned = 0;
  late.listeners[0].resolve(() => cleaned++); await flush(); assert.equal(cleaned, 1); assert.equal(late.calls.length, 0); assert.equal(late.writes, writes);
});
await check("access denied/error never exposes incomplete manual bypass; empty is separate from loading/error", async () => {
  const denied = await boot(undefined, [], { available: false, gateEvidence: "incomplete" }); assert.equal(count(denied, "catalog"), 0); assert.match(text(denied.render()), /无法设置云环境/); assert.doesNotMatch(text(denied.render()), /读取云环境|暂无已保存|没有匹配/); denied.unmount();
  const h = cloudEnvironmentHarness(); assert.match(text(h.render()), /正在加载/); await flush(); latest(h, "access").reject(Error("access unavailable")); await flush(); assert.match(text(h.render()), /access unavailable/); assert.doesNotMatch(text(h.render()), /暂无已保存|没有匹配/); h.unmount();
  const empty = await boot(undefined, []); assert.match(text(empty.render()), /暂无已保存的环境/); empty.unmount();
});
await check("scope failure is a visible catalog failure and retry resolves fresh access", async () => {
  const h = cloudEnvironmentHarness(); h.render(); await flush(); latest(h, "access").resolve(access); await flush(); latest(h, "catalog").reject(Error("workspace rejected")); await flush();
  assert.match(text(h.render()), /workspace rejected/); assert.doesNotMatch(text(h.render()), /暂无已保存|没有匹配/);
  button(h, "重试").props.onClick(); h.render(); await flush(); assert.equal(count(h, "access"), 2); latest(h, "access").resolve(access); await flush(); latest(h, "catalog").resolve({ items: [], errors: {} }); await flush(); assert.match(text(h.render()), /暂无已保存/); h.unmount();
});
await check("sharing states, description, revision-one badge, first repository plus count and repository skeleton", async () => {
  const h = await boot(undefined, [summary("one", { description: "真实说明", version_revision: 1, repositories: [{ repository_id: "repo", ref: "main" }, { repository_id: "repo2", ref: "next" }] }), summary("two", { share_settings: "workspace" }), summary("three", { share_settings: "workspace", is_owner: true }), summary("four", { share_settings: "workspace", is_owner: false })], {}, false);
  const rendered = text(h.render()); for (const label of ["真实说明", "未发布", "私有", "共享", "由你共享", "与你共享"]) assert.ok(rendered.includes(label), label);
  assert.match(rendered, /\+\s*1\s*个仓库/); assert.ok(walk(h.render()).some(n => n.props["aria-label"] === "正在加载代码仓库…")); h.calls.filter(c => c.operation === "repository").forEach(c => c.resolve({ name: null, error: "未知仓库" })); await flush(); assert.match(text(h.render()), /未知代码仓库/); h.unmount();
});
await check("repository search and stable 300ms no-match refresh happens once", async () => {
  const h = await boot(); input(h).props.onChange({ target: { value: " ACTUAL-repository " } }); assert.match(text(h.render()), /环境 one/); assert.equal(count(h, "catalog"), 1);
  input(h).props.onChange({ target: { value: "missing" } }); h.render(); assert.equal(h.timers.length, 1); assert.equal(h.timers[0].delay, 300); h.tick(299); assert.equal(count(h, "catalog"), 1);
  input(h).props.onChange({ target: { value: "other" } }); h.render(); h.tick(1); assert.equal(count(h, "catalog"), 1); h.tick(299); assert.equal(count(h, "catalog"), 2);
  latest(h, "catalog").resolve({ items: [h.data.parseCloudSummary(summary())], errors: {} }); await flush(); latest(h, "repository").resolve({ name: "owner/actual-repository", error: null }); await flush(); assert.match(text(h.render()), /没有匹配/); h.tick(1000); assert.equal(count(h, "catalog"), 2); h.unmount();
});
await check("pending old repository lookup cannot block a no-match refresh or overwrite refreshed names", async () => {
  const h = await boot(undefined, [summary()], {}, false); const oldName = latest(h, "repository");
  input(h).props.onChange({ target: { value: "current-repository" } }); h.render(); h.tick(300);
  assert.equal(count(h, "catalog"), 2, "repository lookup must not keep the catalog refresh busy");
  latest(h, "catalog").resolve({ items: [h.data.parseCloudSummary(summary())], errors: {} }); await flush(); const currentName = latest(h, "repository"); assert.notEqual(currentName, oldName);
  currentName.resolve({ name: "owner/current-repository", error: null }); await flush(); assert.match(text(h.render()), /owner\/current-repository/);
  const writes = h.writes; oldName.resolve({ name: "owner/stale-repository", error: null }); await flush(); assert.equal(h.writes, writes); assert.match(text(h.render()), /owner\/current-repository/); assert.doesNotMatch(text(h.render()), /stale-repository/); h.unmount();
});
await check("menu View opens same-page detail; wrong identity rejects and retry uses draft while omitting secret values", async () => {
  const h = await boot(); open(h); assert.equal(latest(h, "detail").args[0].id, "one"); assert.match(text(h.render()), /正在载入环境/); assert.equal(walk(h.render()).some(n => n.type === "dialog" || n.props.role === "dialog"), false);
  latest(h, "detail").resolve(config("wrong")); await flush(); assert.match(text(h.render()), /身份不匹配/); button(h, "重试").props.onClick();
  latest(h, "detail").resolve(config("one", { install_script: "published script", draft: { id: "draft", base_version_id: "v1", revision: 2, repositories: [{ repository_id: "draft-only", ref: "draft-branch" }], network_policy: { type: "restricted", presets: ["package_managers"], egress_rules: [{ host: "actual.example.invalid" }] }, install_script: "real draft script", cwd: "/workspace", secrets: [{ name: "API", source: "environment", value: "never-render", target: { environment_variable: "API", allowed_domains: ["allowed.invalid"] } }] } })); await flush();
  assert.equal(latest(h, "repository").args[0], "draft-only"); latest(h, "repository").resolve({ name: "owner/draft-repository", error: null }); await flush();
  const tree = h.render(); const rendered = text(tree);
  const allValues = walk(tree).filter(n => n.type === "input" || n.type === "textarea").map(n => String(n.props.value ?? "")).join(" ");
  const scriptArea = walk(tree).find(n => n.type === "textarea");
  const cwdInput = walk(tree).find(n => n.type === "input" && n.props.placeholder === "/workspace");
  assert.equal(scriptArea?.props.value, "real draft script"); assert.equal(cwdInput?.props.value, "/workspace");
  assert.match(rendered, /draft-branch/); assert.match(rendered, /owner\/draft-repository/); assert.match(rendered, /actual.example.invalid/);
  assert.doesNotMatch(`${rendered} ${allValues}`, /published script|never-render/);
  assert.equal(button(h, "保存更改").props.disabled, true);
  scriptArea.props.onChange({ target: { value: "real draft script\necho edited" } });
  assert.equal(button(h, "保存更改").props.disabled, false);
  walk(h.render()).find(n => n.type === "textarea").props.onChange({ target: { value: "real draft script" } });
  assert.equal(button(h, "保存更改").props.disabled, true);
  h.unmount();

  const ro = await boot(undefined, [summary("ro", { share_settings: "workspace" })], { rbacEnabled: true, canManage: false });
  open(ro, "ro");
  latest(ro, "detail").resolve(config("ro", { share_settings: "workspace", install_script: "readonly script" })); await flush();
  assert.match(text(ro.render()), /readonly script/);
  assert.equal(walk(ro.render()).some(n => n.type === "textarea"), false);
  assert.equal(button(ro, "保存更改").props.disabled, true);
  assert.match(button(ro, "保存更改").props.title, /只读权限/);
  ro.unmount();
});
await check("cancel aborts detail and returns focus to row menu trigger; late completion cannot write", async () => {
  const h = await boot(); open(h); const pending = latest(h, "detail"); button(h, "取消").props.onClick(); h.render(); assert.equal(pending.signal.aborted, true); assert.equal(h.document.activeElement?.node?.props["aria-label"], "针对 环境 one 的操作");
  const writes = h.writes; pending.resolve(config("one", { name: "closed detail" })); await flush(); assert.equal(h.writes, writes); assert.doesNotMatch(text(h.render()), /closed detail/); h.unmount();
});
await check("closing while a draft repository resolves prevents stale names; unmount prevents late access/detail writes", async () => {
  const h = await boot(); open(h); latest(h, "detail").resolve(config("one", { repositories: [{ repository_id: "draft-late", ref: "main" }] })); await flush(); const name = latest(h, "repository");
  button(h, "取消").props.onClick(); h.render(); assert.equal(name.signal.aborted, true); const writes = h.writes;
  name.resolve({ name: "owner/closed-detail", error: null }); await flush(); assert.equal(h.writes, writes); assert.doesNotMatch(text(h.render()), /closed-detail/);
  open(h); const detail = latest(h, "detail"); h.unmount(); assert.equal(detail.signal.aborted, true); const detailWrites = h.writes; detail.resolve(config("one", { name: "unmounted detail" })); await flush(); assert.equal(h.writes, detailWrites);
  const lateAccess = cloudEnvironmentHarness(); lateAccess.render(); await flush(); const pendingAccess = latest(lateAccess, "access"); lateAccess.unmount(); assert.equal(pendingAccess.signal.aborted, true); const accessWrites = lateAccess.writes;
  pendingAccess.resolve(access); await flush(); assert.equal(lateAccess.writes, accessWrites); assert.equal(count(lateAccess, "catalog"), 0);
});
await check("account invalidation/unmount abort details and repository names without stale writes", async () => {
  const h = await boot(); open(h); latest(h, "detail").resolve(config("one", { repositories: [{ repository_id: "detail-only", ref: "main" }] })); await flush(); const name = latest(h, "repository");
  h.invalidate(); assert.equal(name.signal.aborted, true); const writes = h.writes; name.resolve({ name: "owner/previous-account", error: null }); await flush(); assert.equal(h.writes, writes); h.render(); await flush(); assert.doesNotMatch(text(h.render()), /previous-account/);
  latest(h, "access").resolve({ ...access, identity: { ...identity, generation: 2 } }); await flush(); const catalog = latest(h, "catalog"); h.unmount(); const stoppedWrites = h.writes; catalog.resolve({ items: [h.data.parseCloudSummary(summary())], errors: {} }); await flush(); assert.equal(h.writes, stoppedWrites); assert.ok(h.unlistened >= 1);
});
await check("menu Escape restores focus while IME composition does not close menu", async () => {
  const h = await boot(); const trigger = button(h, "针对 环境 one 的操作"); trigger.props.onClick({ currentTarget: trigger.element }); h.render(); h.key({ key: "Escape", isComposing: true }); assert.ok(walk(h.render()).some(n => n.props.role === "menu")); h.key({ key: "Escape" }); assert.equal(walk(h.render()).some(n => n.props.role === "menu"), false); assert.equal(h.document.activeElement, trigger.element); h.unmount();
});
await check("readonly environment menus omit editing while keeping the real detail entry", async () => {
  for (const share of ["private", "workspace"]) for (const owner of [undefined, true, false]) for (const manages of [true, false]) {
    const h = await boot(undefined, [summary("one", { share_settings: share, ...(owner === undefined ? {} : { is_owner: owner }), version_revision: 1 })], { rbacEnabled: true, canManage: manages });
    const trigger = button(h, "针对 环境 one 的操作"); trigger.props.onClick({ currentTarget: trigger.element });
    const menu = walk(h.render()).find(node => node.props.role === "menu");
    const editable = share === "workspace" ? manages : owner !== false;
    assert.equal(walk(menu).some(node => node.props.role === "menuitem" && text(node) === "继续设置"), editable);
    const delItem = walk(menu).find(node => node.props.role === "menuitem" && text(node) === "删除环境");
    assert.equal(Boolean(delItem?.props.disabled), !editable);
    button(h, "查看").props.onClick(); await flush(); assert.equal(count(h, "detail"), 1); h.unmount();
  }
});
await check("edit and continue create once, then navigate with the confirmed session", async () => {
  for (const embedded of [false, true]) {
    const opened = [];
    const h = await boot(cloudEnvironmentHarness({ embedded, onOpenDraft: (...args) => opened.push(args) }), [summary("one", { version_revision: 1 })]);
    const trigger = button(h, "针对 环境 one 的操作");
    trigger.props.onClick({ currentTarget: trigger.element });
    const action = button(h, "继续设置");
    assert.equal(action.props.disabled, false);
    action.props.onClick(); action.props.onClick();
    assert.equal(count(h, "create"), 1);
    assert.match(text(h.render()), /正在创建环境草稿/);
    assert.equal(latest(h, "create").args[0].id, "one");
    assert.equal(latest(h, "create").args[1].repo, "owner/actual-repository");
    const session = { threadId: "thread-one", binding: { configId: "one" }, identity };
    latest(h, "create").resolve({ session, persisted: true }); await flush();
    assert.deepEqual(opened, [[session, true]]);
    h.unmount();
  }
});
await check("an invalidated edit request cannot open its late receipt", async () => {
  const h = await boot(cloudEnvironmentHarness({ onOpenDraft: () => assert.fail("stale navigation") }));
  const trigger = button(h, "针对 环境 one 的操作");
  trigger.props.onClick({ currentTarget: trigger.element });
  button(h, "编辑").props.onClick();
  const pending = latest(h, "create");
  h.invalidate(); assert.equal(pending.signal.aborted, true);
  pending.resolve({ session: { threadId: "previous-account" }, persisted: true }); await flush();
  h.unmount();
});
await check("a pending repository application reopens its existing draft instead of creating a new one", async () => {
  const pendingDraft = { threadId: "existing", binding: { configId: "one" }, identity };
  const opened = [];
  const h = await boot(cloudEnvironmentHarness({ pendingDraft, onOpenDraft: (...args) => opened.push(args) }));
  const trigger = button(h, "针对 环境 one 的操作");
  trigger.props.onClick({ currentTarget: trigger.element });
  button(h, "编辑").props.onClick();
  await flush();
  assert.deepEqual(opened, [[pendingDraft, true]]);
  assert.equal(count(h, "create"), 0);
  h.unmount();
});
await check("direct creation requires both gates and only opens the confirmed setup conversation", async () => {
  const opened = [];
  const h = await boot(cloudEnvironmentHarness({ onOpenDraft: (...args) => opened.push(args) }), undefined,
    { canCreate: true, directCreate: true });
  const action = button(h, "创建环境");
  assert.equal(action.props.disabled, false);
  action.props.onClick(); action.props.onClick();
  assert.equal(count(h, "setup"), 1);
  assert.equal(JSON.stringify(latest(h, "setup").args[0]), '{"name":"New environment","repositories":[]}');
  assert.equal(opened.length, 0);
  const session = { threadId: "new-thread", identity };
  latest(h, "setup").resolve({ status: "ready", session, persisted: true }); await flush();
  assert.deepEqual(opened, [[session, true]]);
  h.unmount();
  const picker = await boot(cloudEnvironmentHarness({ onOpenDraft: () => assert.fail("wrong gate branch") }), undefined,
    { canCreate: true, directCreate: false });
  assert.equal(button(picker, "创建环境").props.disabled, false);
  button(picker, "创建环境").props.onClick();
  assert.equal(count(picker, "setup"), 0);
  button(picker, "取消选择").props.onClick();
  assert.equal(count(picker, "setup"), 0);
  picker.unmount();
  const unknown = await boot(cloudEnvironmentHarness({ onOpenDraft: () => assert.fail("unconfirmed gate") }), undefined,
    { canCreate: true, directCreate: null });
  assert.equal(button(unknown, "创建环境").props.disabled, false);
  assert.equal(button(unknown, "创建环境").props["aria-haspopup"], "dialog");
  button(unknown, "创建环境").props.onClick();
  assert.ok(walk(unknown.render()).some(node => node.props.role === "dialog"));
  assert.equal(count(unknown, "setup"), 0);
  button(unknown, "取消选择").props.onClick();
  assert.equal(walk(unknown.render()).some(node => node.props.role === "dialog"), false);
  assert.equal(count(unknown, "setup"), 0);
  unknown.unmount();

  const unavailable = await boot(cloudEnvironmentHarness({ onOpenDraft: () => assert.fail("unavailable") }), [], { available: false });
  assert.equal(button(unavailable, "创建环境").props.disabled, true);
  unavailable.unmount();

  const noCallback = await boot(cloudEnvironmentHarness(), undefined, { canCreate: true, directCreate: true });
  assert.equal(button(noCallback, "创建环境").props.disabled, true);
  noCallback.unmount();
});
await check("picker creation uses the first repository short name and preserves selected branches", async () => {
  const h = await boot(cloudEnvironmentHarness({ onOpenDraft: () => assert.fail("unconfirmed setup") }), undefined,
    { canCreate: true, directCreate: false });
  button(h, "创建环境").props.onClick();
  button(h, "开始设置").props.onClick();
  assert.equal(count(h, "setup"), 1);
  assert.deepEqual(JSON.parse(JSON.stringify(latest(h, "setup").args[0])), {
    name: "canonical-a", repositories: [
      { repositoryId: "repo-a", name: "owner/full-a", ref: "main" },
      { repositoryId: "repo-b", name: "owner/full-b", ref: "release" },
    ],
  });
  latest(h, "setup").reject({ status: 403, message: "fixture refusal" }); await flush();
  button(h, "创建环境").props.onClick();
  assert.equal(walk(h.render()).find(node => node.props.role === "dialog").props.initial.length, 2);
  h.unmount();
});
await check("external creation waits for access, never reads the catalog and starts direct setup once", async () => {
  const opened = [];
  const h = cloudEnvironmentHarness({ onCloseCreate: () => assert.fail("unexpected close"), onOpenDraft: (...args) => opened.push(args) });
  assert.match(text(h.render()), /正在加载/); await flush();
  assert.equal(count(h, "setup"), 0);
  latest(h, "access").resolve({ ...access, canCreate: true, directCreate: true }); await flush();
  h.render(); h.render();
  assert.equal(count(h, "catalog"), 0); assert.equal(count(h, "setup"), 1);
  assert.equal(JSON.stringify(latest(h, "setup").args[0]), '{"name":"New environment","repositories":[]}');
  const session = { threadId: "link-setup", identity };
  latest(h, "setup").resolve({ status: "ready", session, persisted: true }); await flush();
  h.render(); assert.deepEqual(opened, [[session, true]]); assert.equal(count(h, "setup"), 1);
  h.unmount();
});
await check("external picker cancel and unavailable/unknown gates close without creating", async () => {
  for (const gate of [{ canCreate: true, directCreate: false }, { canCreate: true, directCreate: null }, { canCreate: false, directCreate: true }]) {
    let closes = 0;
    const h = cloudEnvironmentHarness({ onCloseCreate: () => closes++, onOpenDraft: () => assert.fail("unexpected draft") });
    h.render(); await flush(); latest(h, "access").resolve({ ...access, ...gate }); await flush();
    h.render(); button(h, gate.directCreate === false ? "取消选择" : "关闭").props.onClick();
    assert.equal(closes, 1); assert.equal(count(h, "catalog"), 0); assert.equal(count(h, "setup"), 0); h.unmount();
  }
});
await check("external identity invalidation closes and rejects a late setup receipt", async () => {
  let closes = 0;
  const h = cloudEnvironmentHarness({ onCloseCreate: () => closes++, onOpenDraft: () => assert.fail("old account opened a draft") });
  h.render(); await flush(); latest(h, "access").resolve({ ...access, canCreate: true, directCreate: true }); await flush();
  h.render(); const setup = latest(h, "setup"); h.invalidate();
  assert.equal(closes, 1); assert.equal(setup.signal.aborted, true);
  setup.resolve({ status: "ready", session: { threadId: "old-account", identity }, persisted: true }); await flush();
  h.render(); assert.equal(count(h, "access"), 1); assert.equal(count(h, "setup"), 1); h.unmount();
});

await check("direct detail edit validates inputs, saves diff payload via updateCloudEnvironmentConfig, and handles error/abort", async () => {
  const h = await boot(undefined, [summary("one", { description: "旧描述" })], { canManage: true });
  open(h);
  latest(h, "detail").resolve(config("one", {
    description: "旧描述",
    draft: {
      id: "draft-1", base_version_id: "v1", revision: 3,
      repositories: [{ repository_id: "repo", ref: "main" }],
      network_policy: { type: "disabled" },
      install_script: "npm ci", cwd: "/workspace", start_skill: "",
    },
  }));
  await flush();
  const findFieldInput = label => {
    const lbl = walk(h.render()).find(n => n.type === "label" && walk(n).some(c => c.type === "span" && text(c) === label));
    assert.ok(lbl, `label ${label}`);
    return walk(lbl).find(n => n.type === "input" || n.type === "select");
  };
  assert.equal(button(h, "保存更改").props.disabled, true);

  // Client validation: whitespace-only name
  findFieldInput("名称").props.onChange({ target: { value: "   " } });
  assert.equal(button(h, "保存更改").props.disabled, false);
  walk(h.render()).find(n => n.type === "form").props.onSubmit({ preventDefault() {} });
  assert.match(text(h.render()), /环境名称不能为空/);
  assert.equal(count(h, "updateConfig"), 0);

  // Client validation: cwd without leading slash
  findFieldInput("名称").props.onChange({ target: { value: " 新名称 " } });
  walk(h.render()).find(n => n.type === "input" && n.props.placeholder === "/workspace").props.onChange({ target: { value: "relative/dir" } });
  walk(h.render()).find(n => n.type === "form").props.onSubmit({ preventDefault() {} });
  assert.match(text(h.render()), /工作目录必须以 \/ 开头/);
  assert.equal(count(h, "updateConfig"), 0);

  // Edit all config + metadata fields + restricted network + repositories picker
  findFieldInput("描述").props.onChange({ target: { value: "新描述" } });
  findFieldInput("共享").props.onChange({ target: { value: "workspace" } });
  walk(h.render()).find(n => n.type === "input" && n.props.placeholder === "/workspace").props.onChange({ target: { value: "/app" } });
  walk(h.render()).find(n => n.type === "textarea").props.onChange({ target: { value: "pnpm install" } });
  walk(h.render()).find(n => n.type === "input" && n.props.placeholder === "可选").props.onChange({ target: { value: "lint" } });
  walk(h.render()).find(n => n.type === "select" && n.props["aria-label"] === "网络访问策略").props.onChange({ target: { value: "restricted" } });
  walk(h.render()).find(n => n.type === "input" && n.props.type === "checkbox").props.onChange({ target: { checked: true } });
  walk(h.render()).find(n => n.type === "input" && /api\.github\.com/.test(n.props.placeholder ?? "")).props.onChange({ target: { value: " API.GitHub.com " } });
  button(h, "添加").props.onClick();
  walk(h.render()).find(n => n.type === "input" && /api\.github\.com/.test(n.props.placeholder ?? "")).props.onChange({ target: { value: "temp.invalid" } });
  button(h, "添加").props.onClick();
  button(h, "移除域名 temp.invalid").props.onClick();
  // Edit repositories via CloudRepositoryDialog (also test cancel restores focus first)
  button(h, "编辑仓库").props.onClick();
  assert.ok(walk(h.render()).some(n => n.props.role === "dialog"));
  button(h, "取消选择").props.onClick();
  assert.equal(text(h.document.activeElement?.node), "编辑仓库");
  button(h, "编辑仓库").props.onClick();
  button(h, "开始设置").props.onClick();
  assert.equal(walk(h.render()).some(n => n.props.role === "dialog"), false);

  // Double submit sends only once while saving
  const form = walk(h.render()).find(n => n.type === "form");
  form.props.onSubmit({ preventDefault() {} });
  walk(h.render()).find(n => n.type === "form").props.onSubmit({ preventDefault() {} });
  assert.equal(count(h, "updateConfig"), 1);
  assert.equal(button(h, "正在保存…").props.disabled, true);
  const req = latest(h, "updateConfig").args[0];
  assert.deepEqual(plain(req), {
    configId: "one",
    draftId: "draft-1",
    expectedRevision: 3,
    baseVersionId: "v1",
    name: "新名称",
    description: "新描述",
    shareSettings: "workspace",
    cwd: "/app",
    installScript: "pnpm install",
    startSkill: "lint",
    network: { type: "restricted", packageManagers: true, hosts: ["api.github.com"] },
    repositories: [{ id: "repo-a", ref: "main" }, { id: "repo-b", ref: "release" }],
  });

  // Resolve save -> clean baseline, notice visible, catalog updated on close
  const updatedDetail = h.data.parseCloudDetail(config("one", {
    name: "新名称", description: "新描述", share_settings: "workspace",
    draft: {
      id: "draft-1", base_version_id: "v1", revision: 4,
      repositories: [{ repository_id: "repo-a", ref: "main" }, { repository_id: "repo-b", ref: "release" }],
      network_policy: { type: "restricted", presets: ["package_managers"], egress_rules: [{ host: "api.github.com" }] },
      install_script: "pnpm install", cwd: "/app", start_skill: "lint",
    },
  }), "one");
  latest(h, "updateConfig").resolve(updatedDetail); await flush();
  assert.match(text(h.render()), /已保存更改/);
  assert.equal(button(h, "保存更改").props.disabled, true);

  // Metadata-only edit omits baseVersionId; failure keeps dirty and retryable
  findFieldInput("描述").props.onChange({ target: { value: "二次描述" } });
  walk(h.render()).find(n => n.type === "form").props.onSubmit({ preventDefault() {} });
  assert.equal(count(h, "updateConfig"), 2);
  assert.equal("baseVersionId" in latest(h, "updateConfig").args[0], false);
  assert.equal(latest(h, "updateConfig").args[0].description, "二次描述");
  latest(h, "updateConfig").reject(Error("save conflict")); await flush();
  assert.match(text(h.render()), /save conflict/);
  assert.equal(button(h, "保存更改").props.disabled, false);

  // Aborting in-flight save by clicking breadcrumb prevents stale writes
  walk(h.render()).find(n => n.type === "form").props.onSubmit({ preventDefault() {} });
  const abortedSave = latest(h, "updateConfig");
  button(h, "环境").props.onClick(); h.render();
  assert.equal(abortedSave.signal.aborted, true);
  const writes = h.writes;
  abortedSave.resolve(updatedDetail); await flush();
  assert.equal(h.writes, writes);
  assert.match(text(h.render()), /新名称/);
  h.unmount();
});

await check("delete modal confirms removal, supports retry on transient error, enters terminal state on 403, and respects ownership/invalidation", async () => {
  // Non-owner with rbacEnabled: false disables delete menu item
  const nonOwner = await boot(undefined, [summary("shared", { is_owner: false })], { rbacEnabled: false });
  const nonOwnerTrigger = button(nonOwner, "针对 环境 shared 的操作");
  nonOwnerTrigger.props.onClick({ currentTarget: nonOwnerTrigger.element });
  assert.equal(button(nonOwner, "删除环境").props.disabled, true);
  nonOwner.unmount();

  // Delete modal cancel, 500 retry, 403 terminal state
  const h = await boot(undefined, [summary("one"), summary("two")]);
  const openDelete = (id = "one") => {
    const trigger = button(h, `针对 环境 ${id} 的操作`);
    trigger.props.onClick({ currentTarget: trigger.element });
    assert.equal(button(h, "删除环境").props.disabled, false);
    button(h, "删除环境").props.onClick();
    h.render();
  };
  openDelete("one");
  const dlg = walk(h.render()).find(n => n.type === "dialog");
  assert.ok(dlg); assert.equal(dlg.element.open, true);
  assert.match(text(dlg), /删除\s+环境 one\s*？/);
  button(h, "取消").props.onClick();
  assert.equal(walk(h.render()).some(n => n.type === "dialog"), false);
  assert.equal(count(h, "deleteConfig"), 0);

  openDelete("one");
  walk(h.render()).find(n => n.type === "form").props.onSubmit({ preventDefault() {} });
  assert.equal(count(h, "deleteConfig"), 1);
  assert.equal(latest(h, "deleteConfig").args[0], "one");
  assert.equal(button(h, "删除中…").props.disabled, true);
  latest(h, "deleteConfig").reject({ status: 500, message: "server boom" }); await flush();
  assert.match(text(h.render()), /server boom/);
  assert.equal(button(h, "重试").props.disabled, false);
  assert.ok(button(h, "取消"));

  // Retry returns 403 -> terminal state: hides submit, shows "关闭", blocks further submits
  walk(h.render()).find(n => n.type === "form").props.onSubmit({ preventDefault() {} });
  assert.equal(count(h, "deleteConfig"), 2);
  latest(h, "deleteConfig").reject({ status: 403, message: "forbidden" }); await flush();
  const after403 = h.render();
  assert.match(text(after403), /你没有权限删除此环境/);
  assert.equal(walk(after403).some(n => n.type === "button" && n.props.type === "submit"), false);
  assert.ok(button(h, "关闭"));
  walk(after403).find(n => n.type === "form").props.onSubmit({ preventDefault() {} });
  assert.equal(count(h, "deleteConfig"), 2);
  button(h, "关闭").props.onClick();
  assert.equal(walk(h.render()).some(n => n.type === "dialog"), false);

  // Successful delete removes item from catalog and keeps remaining items
  openDelete("one");
  walk(h.render()).find(n => n.type === "form").props.onSubmit({ preventDefault() {} });
  assert.equal(count(h, "deleteConfig"), 3);
  latest(h, "deleteConfig").resolve(); await flush();
  const remaining = text(h.render());
  assert.equal(walk(h.render()).some(n => n.type === "dialog"), false);
  assert.doesNotMatch(remaining, /环境 one/);
  assert.match(remaining, /环境 two/);

  // Account invalidation aborts in-flight delete without stale writes
  openDelete("two");
  walk(h.render()).find(n => n.type === "form").props.onSubmit({ preventDefault() {} });
  const inFlight = latest(h, "deleteConfig");
  h.invalidate();
  assert.equal(inFlight.signal.aborted, true);
  const writes = h.writes;
  inFlight.resolve(); await flush();
  assert.equal(h.writes, writes);
  h.unmount();
});

await check("Personal Vault tab switching, keyboard navigation, IME/modifier guards, disabled gate and invalidation reset", async () => {
  const h = await boot(undefined, [summary("one")]);
  const envTab = () => walk(h.render()).find(n => n.props.id === "cloud-tab-environments");
  const vaultTab = () => walk(h.render()).find(n => n.props.id === "cloud-tab-personal-vault");
  assert.equal(envTab().props["aria-selected"], true);
  assert.equal(vaultTab().props["aria-selected"], false);
  assert.equal(vaultTab().props.disabled, false);

  // Click switches to Personal Vault and passes identity, catalog items and scope
  vaultTab().props.onClick();
  const vaultTree = h.render();
  const vaultNode = walk(vaultTree).find(n => n.props["data-testid"] === "cloud-personal-vault");
  assert.ok(vaultNode);
  assert.deepEqual(plain(vaultNode.props.identity), identity);
  assert.equal(vaultNode.props.environments.length, 1);
  assert.equal(vaultNode.props.environments[0].id, "one");
  assert.equal(vaultNode.props.scope.aborted, false);
  assert.match(text(vaultTree), /保存你自己的环境变量和网络密钥/);
  assert.equal(walk(vaultTree).some(n => n.props["aria-label"] === "搜索环境"), false);

  // IME composing and modifier keys do not switch tabs
  let prevented = 0;
  vaultTab().props.onKeyDown({ key: "ArrowLeft", nativeEvent: { isComposing: true }, preventDefault() { prevented++; } });
  vaultTab().props.onKeyDown({ key: "ArrowLeft", keyCode: 229, nativeEvent: {}, preventDefault() { prevented++; } });
  vaultTab().props.onKeyDown({ key: "ArrowLeft", ctrlKey: true, nativeEvent: {}, preventDefault() { prevented++; } });
  assert.equal(prevented, 0);
  assert.equal(vaultTab().props["aria-selected"], true);

  // ArrowLeft / ArrowRight / Home / End switch tabs and move focus
  vaultTab().props.onKeyDown({ key: "ArrowLeft", nativeEvent: {}, preventDefault() { prevented++; } });
  assert.equal(prevented, 1);
  assert.equal(envTab().props["aria-selected"], true);
  assert.equal(h.document.activeElement?.node?.props.id, "cloud-tab-environments");

  envTab().props.onKeyDown({ key: "ArrowRight", nativeEvent: {}, preventDefault() { prevented++; } });
  assert.equal(vaultTab().props["aria-selected"], true);
  assert.equal(h.document.activeElement?.node?.props.id, "cloud-tab-personal-vault");

  vaultTab().props.onKeyDown({ key: "Home", nativeEvent: {}, preventDefault() { prevented++; } });
  assert.equal(envTab().props["aria-selected"], true);
  assert.equal(h.document.activeElement?.node?.props.id, "cloud-tab-environments");

  envTab().props.onKeyDown({ key: "End", nativeEvent: {}, preventDefault() { prevented++; } });
  assert.equal(vaultTab().props["aria-selected"], true);
  assert.equal(h.document.activeElement?.node?.props.id, "cloud-tab-personal-vault");

  // Account invalidation aborts vault scope and resets tab to environments
  const vaultScope = walk(h.render()).find(n => n.props["data-testid"] === "cloud-personal-vault").props.scope;
  h.invalidate();
  assert.equal(vaultScope.aborted, true);
  assert.equal(envTab().props["aria-selected"], true);
  h.unmount();

  // Unavailable workspace disables Personal Vault tab and blocks keyboard navigation to it
  const denied = await boot(undefined, [], { available: false });
  const deniedEnvTab = walk(denied.render()).find(n => n.props.id === "cloud-tab-environments");
  const deniedVaultTab = walk(denied.render()).find(n => n.props.id === "cloud-tab-personal-vault");
  assert.equal(deniedVaultTab.props.disabled, true);
  let deniedPrevented = 0;
  deniedEnvTab.props.onKeyDown({ key: "ArrowRight", nativeEvent: {}, preventDefault() { deniedPrevented++; } });
  deniedEnvTab.props.onKeyDown({ key: "End", nativeEvent: {}, preventDefault() { deniedPrevented++; } });
  assert.equal(deniedPrevented, 0);
  assert.equal(walk(denied.render()).find(n => n.props.id === "cloud-tab-environments").props["aria-selected"], true);
  denied.unmount();
});

await check("cloudManageClient unit tests: validatePersonalSecretKey, delete, update, and personal secrets CRUD", async () => {
  const invokes = [];
  let uuidSeq = 0;
  let currentIdentity = identity;
  let nextInvokeResult = null;
  const envService = {};
  vm.runInNewContext(compile("src/cloudEnvironmentService.ts"), {
    exports: envService,
    require: () => ({ serviceErrorMessage: cause => cause.message || cause.code }),
  });
  const client = {};
  vm.runInNewContext(compile("src/cloudManageClient.ts"), {
    exports: client,
    AbortController,
    crypto: { randomUUID: () => `req-${++uuidSeq}` },
    require(name) {
      if (name === "./bridge") {
        return {
          tauriInvoke: (cmd, payload) => {
            invokes.push({ cmd, payload });
            if (cmd === "chatgpt_service_cancel") return Promise.resolve();
            if (typeof nextInvokeResult === "function") return nextInvokeResult(cmd, payload);
            return Promise.resolve(nextInvokeResult);
          },
        };
      }
      if (name === "./chatgptService") {
        return { serviceIdentity: async () => currentIdentity };
      }
      if (name === "./cloudEnvironmentService") return envService;
      assert.fail(`unexpected require in cloudManageClient: ${name}`);
    },
  });

  // 1. validatePersonalSecretKey
  assert.equal(client.validatePersonalSecretKey(""), "missing-key");
  for (const invalid of ["1ABC", "BAD-KEY", "WITH SPACE", "A.B", "A".repeat(257)]) {
    assert.equal(client.validatePersonalSecretKey(invalid), "invalid-key", invalid);
  }
  for (const reserved of [
    "_", "PATH", "path", "HOME", "CODEX_ACCESS_TOKEN", "NODE_OPTIONS", "HTTP_PROXY", "RUST_LOG", "EPOCHSECONDS",
    "OAI_TOKEN", "oai_lower", "IDENTITY_ENDPOINT", "AZURE_TENANT_ID", "MSI_SECRET", "LD_PRELOAD",
    "DYLD_LIBRARY_PATH", "PYTHONPATH", "PYTHON", "SSL_CERT_FILE", "GIT_CONFIG_COUNT", "BASH_FUNC_x",
  ]) {
    assert.equal(client.validatePersonalSecretKey(reserved), "reserved-key", reserved);
  }
  for (const valid of ["API_KEY", "_my_var_1", "OPENAI_CUSTOM", "A".repeat(256)]) {
    assert.equal(client.validatePersonalSecretKey(valid), null, valid);
  }

  // 2. deleteCloudEnvironmentConfig: success, identity/requestId mismatch, post-call change, abort cancel
  nextInvokeResult = (_cmd, { request }) => Promise.resolve({ requestId: request.requestId, identity, body: { ok: true } });
  await client.deleteCloudEnvironmentConfig("cfg_1", identity, new AbortController().signal);
  assert.equal(invokes.at(-1).cmd, "cloud_service_delete_config");
  assert.equal(invokes.at(-1).payload.request.configId, "cfg_1");

  nextInvokeResult = () => Promise.resolve({ requestId: "wrong-id", identity, body: { ok: true } });
  await assert.rejects(client.deleteCloudEnvironmentConfig("cfg_1", identity, new AbortController().signal), /不匹配/);

  nextInvokeResult = (_cmd, { request }) => {
    currentIdentity = { ...identity, generation: 2 };
    return Promise.resolve({ requestId: request.requestId, identity, body: { ok: true } });
  };
  await assert.rejects(client.deleteCloudEnvironmentConfig("cfg_1", identity, new AbortController().signal), /账号发生变化/);
  currentIdentity = identity;

  const pendingAbort = deferred();
  nextInvokeResult = () => pendingAbort.promise;
  const ac = new AbortController();
  const deletePromise = client.deleteCloudEnvironmentConfig("cfg_2", identity, ac.signal);
  const sentReqId = invokes.at(-1).payload.request.requestId;
  ac.abort();
  pendingAbort.resolve({ requestId: sentReqId, identity, body: { ok: true } });
  await assert.rejects(deletePromise);
  assert.ok(invokes.some(call => call.cmd === "chatgpt_service_cancel" && call.payload.requestId === sentReqId));

  // 3. updateCloudEnvironmentConfig: restricted + disabled network encoding, repositories, parseCloudDetail
  nextInvokeResult = (_cmd, { request }) => Promise.resolve({
    requestId: request.requestId,
    identity,
    body: config("cfg_1", { name: "Updated", network_policy: { type: "restricted", presets: ["package_managers"], egress_rules: [{ host: "api.github.com" }] } }),
  });
  const updated = await client.updateCloudEnvironmentConfig({
    configId: "cfg_1",
    draftId: "draft_1",
    baseVersionId: "v1",
    expectedRevision: 2,
    name: "Updated",
    description: "Desc",
    shareSettings: "workspace",
    cwd: "/work",
    installScript: "npm ci",
    startSkill: "check",
    network: { type: "restricted", packageManagers: true, hosts: ["api.github.com"] },
    repositories: [{ id: "r1", ref: "main", depth: 1 }, { id: "r2", ref: "dev" }],
  }, identity, new AbortController().signal);
  assert.equal(updated.name, "Updated");
  const updateReq = invokes.at(-1).payload.request;
  assert.deepEqual(plain(updateReq.networkPolicy), {
    type: "restricted",
    presets: ["package_managers"],
    egress_rules: [{ host: "api.github.com" }],
  });
  assert.deepEqual(plain(updateReq.repositories), [
    { repository_id: "r1", ref: "main", depth: 1 },
    { repository_id: "r2", ref: "dev" },
  ]);

  nextInvokeResult = (_cmd, { request }) => Promise.resolve({ requestId: request.requestId, identity, body: config("wrong_id") });
  await assert.rejects(client.updateCloudEnvironmentConfig({
    configId: "cfg_1", baseVersionId: "v1", network: { type: "disabled", packageManagers: false, hosts: [] },
  }, identity, new AbortController().signal), /身份不匹配/);
  assert.deepEqual(plain(invokes.at(-1).payload.request.networkPolicy), { type: "disabled" });

  // 4. listPersonalVaultSecrets
  nextInvokeResult = (_cmd, { request }) => Promise.resolve({
    requestId: request.requestId,
    identity,
    body: {
      secrets: [
        { id: "assec_1", name: "FOO", env_var: "FOO", target: { type: "all_environment_configs" } },
        { id: "assec_2", name: "BAR", env_var: "BAR", target: { type: "environment_config_ids", ids: ["cfg_1"] } },
        { id: "assec_3", name: "LEGACY", env_var: null, target: null },
      ],
      next_cursor: "cur_2",
    },
  });
  const page = await client.listPersonalVaultSecrets("not_sensitive", "cur_1", identity, new AbortController().signal);
  assert.equal(invokes.at(-1).cmd, "cloud_service_personal_secrets");
  assert.equal(invokes.at(-1).payload.request.operation, "list");
  assert.equal(invokes.at(-1).payload.request.cursor, "cur_1");
  assert.equal(page.secrets.length, 3);
  assert.equal(page.next_cursor, "cur_2");
  assert.deepEqual(plain(page.secrets[1].target), { type: "environment_config_ids", ids: ["cfg_1"] });
  assert.equal(page.secrets[2].target, null);

  nextInvokeResult = (_cmd, { request }) => Promise.resolve({
    requestId: request.requestId, identity, body: { secrets: [{ id: "assec_1", name: "BAD", env_var: "BAD", target: { type: "unknown" } }] },
  });
  await assert.rejects(client.listPersonalVaultSecrets("sensitive", null, identity, new AbortController().signal), /目标范围格式无效/);
  assert.equal("cursor" in invokes.at(-1).payload.request, false);

  // 5. readPersonalVaultVariableValue
  nextInvokeResult = (_cmd, { request }) => Promise.resolve({ requestId: request.requestId, identity, body: { value: "plain-secret" } });
  assert.equal(await client.readPersonalVaultVariableValue("assec_1", identity, new AbortController().signal), "plain-secret");
  assert.equal(invokes.at(-1).payload.request.operation, "read_value");
  assert.equal(invokes.at(-1).payload.request.id, "assec_1");

  nextInvokeResult = (_cmd, { request }) => Promise.resolve({ requestId: request.requestId, identity, body: { value: 123 } });
  await assert.rejects(client.readPersonalVaultVariableValue("assec_1", identity, new AbortController().signal), /无法读取/);

  // 6. upsertPersonalVaultSecret: create, edit without value, edit with value, per-item error
  nextInvokeResult = (_cmd, { request }) => Promise.resolve({
    requestId: request.requestId, identity,
    body: { secrets: [{ id: "assec_new", name: "NEW_VAR", env_var: "NEW_VAR", target: { type: "all_environment_configs" } }] },
  });
  const created = await client.upsertPersonalVaultSecret({
    namespace: "not_sensitive", name: "ignored", envVar: "NEW_VAR", target: { type: "all_environment_configs" }, value: "v1",
  }, identity, new AbortController().signal);
  assert.equal(created.id, "assec_new");
  assert.deepEqual(plain(invokes.at(-1).payload.request.secrets[0]), {
    name: "NEW_VAR", env_var: "NEW_VAR", target: { type: "all_environment_configs" }, value: "v1",
  });

  await client.upsertPersonalVaultSecret({
    namespace: "sensitive", id: "assec_new", name: "OLD_NAME", envVar: "NEW_VAR", target: { type: "all_environment_configs" },
  }, identity, new AbortController().signal);
  assert.equal("value" in invokes.at(-1).payload.request.secrets[0], false);
  assert.equal(invokes.at(-1).payload.request.secrets[0].id, "assec_new");
  assert.equal(invokes.at(-1).payload.request.secrets[0].name, "OLD_NAME");

  await client.upsertPersonalVaultSecret({
    namespace: "sensitive", id: "assec_new", name: "OLD_NAME", envVar: "NEW_VAR", target: { type: "all_environment_configs" }, value: "rotated",
  }, identity, new AbortController().signal);
  assert.equal(invokes.at(-1).payload.request.secrets[0].value, "rotated");

  nextInvokeResult = (_cmd, { request }) => Promise.resolve({
    requestId: request.requestId, identity, body: { secrets: [{ error: { code: "duplicate_key" } }] },
  });
  await assert.rejects(client.upsertPersonalVaultSecret({
    namespace: "not_sensitive", name: "DUP", envVar: "DUP", target: { type: "all_environment_configs" }, value: "x",
  }, identity, new AbortController().signal), /duplicate_key/);

  // 7. deletePersonalVaultSecrets: success & per-item error
  nextInvokeResult = (_cmd, { request }) => Promise.resolve({ requestId: request.requestId, identity, body: { secrets: [{ id: "assec_1" }] } });
  await client.deletePersonalVaultSecrets("not_sensitive", ["assec_1"], identity, new AbortController().signal);
  assert.equal(invokes.at(-1).payload.request.operation, "delete");
  assert.deepEqual(plain(invokes.at(-1).payload.request.ids), ["assec_1"]);

  nextInvokeResult = (_cmd, { request }) => Promise.resolve({ requestId: request.requestId, identity, body: { secrets: [{ id: "assec_1", error: { code: "failed" } }] } });
  await assert.rejects(client.deletePersonalVaultSecrets("not_sensitive", ["assec_1"], identity, new AbortController().signal), /未能确认删除/);
});

await check("CloudPersonalVault keeps modal open when changing type, validates reserved keys, and executes edit/delete flows", async () => {
  const hooks = [], effects = [], layouts = [], calls = [];
  let cursor = 0, tree, modalOpens = 0, modalCloses = 0;
  const dialogEl = { open: false, showModal() { modalOpens++; this.open = true; }, close() { modalCloses++; this.open = false; } };
  const React = {
    Fragment: Symbol("fragment"),
    createElement(type, props, ...children) {
      if (type === React.Fragment) return children.flat(Infinity);
      if (typeof type === "function") return type({ ...props, children });
      const node = { type, props: props ?? {}, children: children.flat(Infinity) };
      if (type === "dialog" && props?.ref) props.ref.current = dialogEl;
      return node;
    },
    useState(initial) { const i = cursor++; if (!(i in hooks)) hooks[i] = typeof initial === "function" ? initial() : initial;
      return [hooks[i], value => { hooks[i] = typeof value === "function" ? value(hooks[i]) : value; }]; },
    useRef(initial) { const i = cursor++; return hooks[i] ?? (hooks[i] = { current: initial }); },
    useId() { return `vault-id-${cursor++}`; },
  };
  const effect = queue => (fn, deps) => { const i = cursor++, old = hooks[i];
    if (!old || !deps || deps.some((value, j) => !Object.is(value, old.deps?.[j]))) {
      hooks[i] = { deps, cleanup: old?.cleanup }; queue.push(() => { hooks[i].cleanup?.(); hooks[i].cleanup = fn(); });
    }
  };
  React.useEffect = effect(effects); React.useLayoutEffect = effect(layouts); React.default = React;
  const call = (op, args) => { const p = deferred(); calls.push({ op, args, ...p }); return p.promise; };
  const manage = {};
  vm.runInNewContext(compile("src/cloudManageClient.ts"), {
    exports: manage, AbortController, crypto,
    require: name => name === "./bridge" ? { tauriInvoke: () => Promise.reject(Error("unused")) }
      : name === "./chatgptService" ? { serviceIdentity: () => Promise.resolve(identity) }
      : {},
  });
  const mod = {};
  vm.runInNewContext(compile("src/components/CloudPersonalVault.tsx"), {
    exports: mod, AbortController,
    require(name) {
      if (name === "react") return React;
      if (name === "lucide-react") return new Proxy({}, { get: (_, k) => String(k) });
      if (name === "../chatgptService") return { serviceErrorMessage: cause => cause.message || cause.code };
      if (name === "../cloudManageClient") return {
        validatePersonalSecretKey: manage.validatePersonalSecretKey,
        listPersonalVaultSecrets: (...args) => call("list", args),
        readPersonalVaultVariableValue: (...args) => call("readValue", args),
        upsertPersonalVaultSecret: (...args) => call("upsert", args),
        deletePersonalVaultSecrets: (...args) => call("delete", args),
      };
      assert.fail(`unexpected require in CloudPersonalVault: ${name}`);
    },
  });
  const scope = new AbortController();
  const render = () => {
    cursor = 0;
    tree = mod.CloudPersonalVault({ identity, environments: [{ id: "env-1", name: "主环境" }], scope: scope.signal });
    while (layouts.length) layouts.shift()();
    while (effects.length) effects.shift()();
    return tree;
  };
  render(); await flush();
  assert.equal(calls.filter(c => c.op === "list").length, 2);
  calls[0].resolve({ secrets: [{ id: "assec_1", name: "ENV_ONE", env_var: "ENV_ONE", target: { type: "environment_config_ids", ids: ["env-1"] } }], next_cursor: null });
  calls[1].resolve({ secrets: [{ id: "assec_2", name: "API_SEC", env_var: "API_SEC", target: { type: "all_environment_configs" } }], next_cursor: null });
  await flush();
  assert.match(text(render()), /ENV_ONE/); assert.match(text(render()), /主环境/); assert.match(text(render()), /API_SEC/);

  // Open Add dialog, switch namespace without re-opening modal, verify reserved key warning
  walk(render()).find(n => n.type === "button" && text(n) === "添加").props.onClick();
  render();
  assert.equal(modalOpens, 1); assert.equal(modalCloses, 0);
  const typeSelect = walk(render()).find(n => n.type === "dialog" && walk(n).find(s => s.type === "select"));
  walk(typeSelect).find(s => s.type === "select").props.onChange({ target: { value: "sensitive" } });
  render();
  assert.equal(modalOpens, 1, "switching namespace in add dialog must not close/reopen dialog");
  assert.equal(modalCloses, 0);
  walk(render()).find(n => n.type === "input" && n.props.placeholder === "例如 API_TOKEN").props.onChange({ target: { value: "PATH" } });
  assert.match(text(render()), /系统保留名称/);
  walk(render()).find(n => n.type === "button" && text(n) === "取消").props.onClick();
  render();
  assert.equal(modalCloses, 1);

  // Edit not_sensitive reads value and keeps untouched value undefined on save
  const editButtons = walk(render()).filter(n => n.type === "button" && text(n) === "编辑");
  editButtons[1].props.onClick(); await flush(); // sorted: API_SEC first, ENV_ONE second
  const readCall = calls.filter(c => c.op === "readValue").at(-1);
  assert.equal(readCall.args[0], "assec_1");
  readCall.resolve("saved-plain-value"); await flush();
  walk(render()).find(n => n.type === "form").props.onSubmit({ preventDefault() {} });
  const upsertCall = calls.filter(c => c.op === "upsert").at(-1);
  assert.equal(upsertCall.args[0].id, "assec_1");
  assert.equal(upsertCall.args[0].value, undefined);
  upsertCall.resolve({ id: "assec_1", name: "ENV_ONE", env_var: "ENV_ONE", target: { type: "environment_config_ids", ids: ["env-1"] } });
  await flush();
  calls.filter(c => c.op === "list").at(-1).resolve({ secrets: [], next_cursor: null });
  await flush();

  // Delete sensitive secret opens modal, calls deletePersonalVaultSecrets, and reloads namespace
  walk(render()).find(n => n.type === "button" && text(n) === "删除").props.onClick();
  render();
  walk(render()).find(n => n.type === "form").props.onSubmit({ preventDefault() {} });
  const delCall = calls.filter(c => c.op === "delete").at(-1);
  assert.equal(delCall.args[0], "sensitive");
  assert.deepEqual(plain(delCall.args[1]), ["assec_2"]);
  delCall.resolve(); await flush();
  calls.filter(c => c.op === "list").at(-1).resolve({ secrets: [], next_cursor: null });
  await flush();
  assert.match(text(render()), /暂无条目/);
  scope.abort();
  for (const hook of hooks) hook?.cleanup?.();
});

await check("virtual asenvcfg_base (Default environment) is excluded from settings list, repository lookups, detail open, and Personal Vault environment selector", async () => {
  const virtualBase = summary("asenvcfg_base", {
    name: "Default environment",
    share_settings: "private",
    is_owner: false,
    version_revision: 2,
    repositories: [{ repository_id: "virtual-base-repo", ref: "main" }],
  });

  // Mixed catalog: virtual base is filtered out while real saved environments stay visible
  const h = await boot(undefined, [virtualBase, summary("one")]);
  const listText = text(h.render());
  assert.doesNotMatch(listText, /Default environment/);
  assert.match(listText, /环境 one/);
  assert.equal(h.calls.some(c => c.operation === "repository" && c.args[0] === "virtual-base-repo"), false);
  assert.equal(count(h, "detail"), 0);

  // Personal Vault receives only real saved environments, never asenvcfg_base
  walk(h.render()).find(n => n.props.id === "cloud-tab-personal-vault").props.onClick();
  const vaultNode = walk(h.render()).find(n => n.props["data-testid"] === "cloud-personal-vault");
  assert.deepEqual(plain(vaultNode.props.environments.map(env => env.id)), ["one"]);
  h.unmount();

  // Catalog containing ONLY virtual base renders empty saved-environments state and passes [] to Personal Vault
  const onlyBase = await boot(undefined, [virtualBase]);
  assert.match(text(onlyBase.render()), /暂无已保存的环境/);
  assert.doesNotMatch(text(onlyBase.render()), /Default environment/);
  assert.equal(onlyBase.calls.filter(c => c.operation === "repository").length, 0);
  walk(onlyBase.render()).find(n => n.props.id === "cloud-tab-personal-vault").props.onClick();
  const emptyVaultNode = walk(onlyBase.render()).find(n => n.props["data-testid"] === "cloud-personal-vault");
  assert.deepEqual(plain(emptyVaultNode.props.environments.map(env => env.id)), []);
  onlyBase.unmount();
});

console.log(`PASS ${passed} cloud environment production JSX/hook scenarios; ReactDOM, bridge/access/service transport and lucide are explicit offline boundaries. HTTP, native UI, physical IME and pixel parity remain unverified.`);
