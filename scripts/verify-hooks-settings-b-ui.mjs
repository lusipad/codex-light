import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";
import ts from "typescript";

export const makeHook = (id, extra = {}) => ({
  id,
  cwd: "workspace",
  name: id,
  currentHash: `hash-${id}`,
  event: "preToolUse",
  source: "user",
  handlerType: "command",
  command: "echo normalized",
  enabled: true,
  trustStatus: "trusted",
  raw: { key: id, command: "  echo exact\nnext  " },
  ...extra,
});

export function hookData(hooks, diagnostics = []) {
  const groups = [...new Set(hooks.map(hook => hook.cwd))].map(cwd => ({
    cwd,
    hooks: hooks.filter(hook => hook.cwd === cwd),
    warnings: [],
    errors: [],
  }));
  groups.push(...diagnostics);
  return {
    hooks,
    groups,
    warnings: groups.flatMap(group => group.warnings.map(message => ({ cwd: group.cwd, message }))),
    errors: groups.flatMap(group => group.errors),
  };
}

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};

export function createHooksHarness(options = {}) {
  let slots = [], effects = [], scheduled = [], cursor = 0, changed = false, tree, focused = "", updates = 0;
  let fixture = options.data ?? hookData([]);
  let read = options.read ?? (async () => fixture);
  let write = options.write ?? (async (_, selected, change) => {
    fixture = hookData(
      fixture.hooks.map(hook =>
        selected.some(item => item.id === hook.id && item.cwd === hook.cwd)
          ? { ...hook, ...(change === "trust" ? { trustStatus: "trusted" } : { enabled: change }) }
          : hook,
      ),
    );
    return fixture;
  });
  let invokeHandler = options.invoke ?? (async () => null);

  const calls = [], frames = [], notifications = [], dispatchedEvents = [];
  const windowListeners = new Map();
  const mockWindow = {
    addEventListener(name, fn) {
      if (!windowListeners.has(name)) windowListeners.set(name, new Set());
      windowListeners.get(name).add(fn);
    },
    removeEventListener(name, fn) {
      windowListeners.get(name)?.delete(fn);
    },
    dispatchEvent(evt) {
      dispatchedEvents.push(evt?.type ?? String(evt));
      for (const fn of [...(windowListeners.get(evt?.type) ?? [])]) fn(evt);
      return true;
    },
  };
  class MockCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail ?? null;
    }
  }

  const props = {
    activeWorkspaceRoot: "workspace",
    connectionIdentity: "connected:A",
    onNotify: (msg, type) => notifications.push([msg, type]),
    ...(options.props ?? {}),
  };

  const react = {
    Fragment: "fragment",
    createElement: (type, propsObj, ...children) => ({ type, props: propsObj || {}, children: children.flat(Infinity) }),
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
      return [slots[index], value => {
        const next = typeof value === "function" ? value(slots[index]) : value;
        if (!Object.is(next, slots[index])) { changed = true; updates++; }
        slots[index] = next;
      }];
    },
    useRef(initial) { const index = cursor++; return slots[index] ||= { current: initial }; },
    useEffect(callback, deps) {
      const index = cursor++, old = effects[index];
      if (!old || !deps || deps.some((value, i) => !Object.is(value, old.deps[i]))) {
        scheduled.push(() => { old?.cleanup?.(); effects[index] = { deps, cleanup: callback() }; });
      }
    },
  };

  const load = (file, imports) => {
    const exports = {};
    vm.runInNewContext(
      ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.React,
          esModuleInterop: true,
        },
      }).outputText,
      {
        exports,
        window: mockWindow,
        CustomEvent: MockCustomEvent,
        Event: MockCustomEvent,
        require: name =>
          name === "react"
            ? react
            : name === "lucide-react"
              ? new Proxy({}, { get: (_, key) => String(key) })
              : name.endsWith(".css")
                ? {}
                : imports[name],
        requestAnimationFrame: callback => frames.push(callback),
      },
    );
    return exports;
  };

  const model = load("src/hooksSettingsModel.ts", {});
  const hookStateMod = load("src/hookState.ts", {
    "./hooksClient": { listHooks: async () => fixture },
    "./config": { configRead: async () => ({}), configBatchWrite: async () => ({ status: "ok" }) },
  });
  const hooksMod = load("src/components/HooksSettings.tsx", {
    "../hooksSettingsModel": model,
    "../hooksClient": { listHooks: roots => { calls.push(["read", roots]); return read(roots); } },
    "../hookState": {
      HOOK_STATE_OVERRIDDEN_MESSAGE: hookStateMod.HOOK_STATE_OVERRIDDEN_MESSAGE,
      HookStateOverriddenError: hookStateMod.HookStateOverriddenError,
      writeHookState: (...args) => { calls.push(["write", ...args]); return write(...args); },
    },
    "../bridge": {
      isTauriRuntime: () => options.tauriRuntime !== false,
      callAppServer: async (...args) => { calls.push(["app-server", ...args]); return {}; },
      tauriInvoke: async (command, args) => {
        calls.push(["invoke", command, args]);
        if (command === "open_path_external") calls.push(["open-file", command, args]);
        return invokeHandler(command, args);
      },
    },
  });
  const { HooksSettings } = hooksMod;

  const nodes = node => (node && typeof node === "object" ? [node, ...(node.children || []).flatMap(nodes)] : []);
  const text = node => (typeof node === "string" || typeof node === "number" ? String(node) : (node?.children || []).map(text).join(""));
  const modal = { open: false, showModal() { this.open = true; }, close() { this.open = false; } };

  const render = () => {
    let loops = 0;
    do {
      assert.ok(loops++ < 20);
      cursor = 0;
      changed = false;
      tree = HooksSettings(props);
      for (const node of nodes(tree)) {
        const element =
          node.type === "dialog"
            ? modal
            : { focus() { focused = node.props["aria-label"] || text(node); } };
        if (typeof node.props.ref === "function") node.props.ref(element);
        else if (node.props.ref) node.props.ref.current = element;
      }
      scheduled.splice(0).forEach(effect => effect());
    } while (changed);
    frames.splice(0).forEach(callback => callback());
    return tree;
  };

  return {
    props, calls, nodes, text, modal, render, notifications, dispatchedEvents, hooksMod,
    HookStateOverriddenError: hookStateMod.HookStateOverriddenError,
    get tree() { return tree; },
    get focused() { return focused; },
    get updates() { return updates; },
    async tick() { for (let index = 0; index < 30; index++) await Promise.resolve(); render(); },
    source(source, cwd = "", pluginId) {
      const key = JSON.stringify([source, cwd, pluginId]);
      const node = nodes(tree).find(node => node.props["data-hook-source"] === key);
      assert.ok(node, `source ${key}`);
      return node;
    },
    button(label) {
      const node = nodes(tree).find(node => node.type === "button" && (text(node).trim() === label || node.props["aria-label"] === label));
      assert.ok(node, `button ${label}`);
      return node;
    },
    trust(id) {
      const node = nodes(tree).find(node => node.props["data-hook-trust"] === id);
      assert.ok(node, `trust ${id}`);
      return node;
    },
    toggle(id) {
      const node = nodes(tree).find(node => node.props["data-hook-toggle"] === id);
      assert.ok(node, `toggle ${id}`);
      return node;
    },
    row(id) {
      const node = nodes(tree).find(node => node.props["data-hook-row"] === id);
      assert.ok(node, `row ${id}`);
      return node;
    },
    setData(value) { fixture = value; },
    setRead(value) { read = value; },
    setWrite(value) { write = value; },
    setInvoke(value) { invokeHandler = value; },
    unmount() { effects.forEach(effect => effect?.cleanup?.()); },
  };
}

export async function verifyHooksUI() {
  const user = [
    makeHook("untrusted", { trustStatus: "untrusted", statusMessage: "Review me" }),
    makeHook("trusted", { event: "stop", enabled: false }),
    makeHook("modified", { trustStatus: "modified", event: "stop", displayOrder: -1 }),
    makeHook("managed", { source: "system", trustStatus: "managed", isManaged: true, enabled: false, event: "sessionStart" }),
  ];
  const other = makeHook("other-plugin", { source: "plugin", pluginId: "other", trustStatus: "untrusted" });
  const h = createHooksHarness({ data: hookData([...user, other]) }); h.render(); await h.tick();
  assert.match(h.text(h.tree), /通过配置和已启用的插件管理生命周期钩子。/);
  assert.ok(h.nodes(h.tree).some(node => node.type === "a" && node.props.href === "https://developers.openai.com/codex/hooks"));
  assert.ok(!h.nodes(h.tree).some(node => node.props["data-hook-toggle"]), "index must not flatten all editable hooks");
  const source = h.source("user"); source.props.onClick({ currentTarget: { focus() {} } }); h.render();
  assert.equal(h.modal.open, true);
  assert.ok(h.trust("untrusted"), "collapsed row surfaces per-hook trust action");
  assert.equal(h.trust("untrusted").props.title, "新钩子");
  assert.equal(h.trust("modified").props.title, "钩子自上次标记为可信后已更改");
  const untrusted = h.toggle("untrusted"); assert.equal(untrusted.props["aria-checked"], false); assert.equal(untrusted.props.disabled, true);
  untrusted.props.onClick(); assert.equal(h.calls.filter(call => call[0] === "write").length, 0, "untrusted handler cannot bypass review even when invoked directly");
  const untrustedSwitch = h.nodes(h.tree).find(node => node.props.role === "switch" && node.props["aria-label"] === "1 - Review me");
  assert.equal(untrustedSwitch.type, "span"); assert.equal(untrustedSwitch.props.tabIndex, 0); assert.equal(untrusted.props["aria-hidden"], true); assert.equal(untrusted.props.role, undefined);
  const managedSource = h.source("admin");
  h.button("关闭").props.onClick(); h.render(); managedSource.props.onClick({ currentTarget: { focus() {} } }); h.render();
  const managed = h.toggle("managed"); assert.equal(managed.props["aria-checked"], true); assert.equal(managed.props.disabled, true);
  const managedSwitch = h.nodes(h.tree).find(node => node.props.role === "switch" && node.props["aria-checked"] === true); assert.equal(managedSwitch.type, "span"); assert.equal(managedSwitch.props.tabIndex, 0); assert.match(managedSwitch.props.title, /始终处于开启/);
  assert.ok(!h.text(h.tree).includes("信任此定义")); h.button("关闭").props.onClick(); h.render();
  h.source("user").props.onClick({ currentTarget: { focus() {} } }); h.render();
  assert.equal(h.row("untrusted").props["aria-expanded"], false); h.row("untrusted").props.onClick(); h.render();
  assert.equal(h.row("untrusted").props["aria-expanded"], true); assert.ok(h.text(h.tree).includes("  echo exact\nnext  "));
  assert.match(h.text(h.tree), /1 - Review me/); assert.match(h.text(h.tree), /Hook 在沙盒外运行，可能存在安全风险/);
  h.trust("untrusted").props.onClick(); await h.tick();
  const singleTrust = h.calls.find(call => call[0] === "write");
  assert.deepEqual(Array.from(singleTrust[2], hook => hook.id), ["untrusted"]);
  assert.equal(singleTrust[3], "trust");
  assert.equal(h.toggle("untrusted").props.disabled, false);
  assert.ok(h.dispatchedEvents.includes("codex:hooks-changed"), "trust write dispatches codex:hooks-changed");
  assert.ok(h.trust("modified"), "modified hook still requires its own review");
  h.button("全部信任").props.onClick(); await h.tick();
  const trustedWrite = h.calls.filter(call => call[0] === "write")[1];
  assert.deepEqual(Array.from(trustedWrite[2], hook => hook.id), ["modified"]);
  assert.equal(trustedWrite[3], "trust"); assert.equal(trustedWrite[4].isCurrent(), true);
  assert.equal(h.toggle("untrusted").props.disabled, false); assert.equal(h.toggle("untrusted").props["aria-checked"], true);
  h.button("关闭").props.onClick(); h.render(); assert.equal(h.modal.open, false);
  assert.match(h.focused, /用户配置/); h.unmount();
  console.log("PASS HB-UI01/02: source index/drawer, per-row trust, raw command, untrusted and managed switch invariants, current-source cross-event trust-all and returned focus");

  const later = deferred(), f = createHooksHarness({ data: hookData([makeHook("old"), other]), write: () => later.promise }); f.render(); await f.tick();
  f.source("user").props.onClick({ currentTarget: { focus() {} } }); f.render();
  f.toggle("old").props.onClick(); f.toggle("old").props.onClick(); f.render(); assert.equal(f.calls.filter(call => call[0] === "write").length, 1);
  const action = f.calls.find(call => call[0] === "write"); f.button("关闭").props.onClick(); f.render(); assert.equal(action[4].isCurrent(), false);
  f.source("plugin", "", "other").props.onClick({ currentTarget: { focus() {} } }); f.render();
  later.resolve(hookData([makeHook("WRONG_SOURCE")])); await f.tick(); assert.ok(!f.text(f.tree).includes("WRONG_SOURCE"));
  f.props.connectionIdentity = "connected:B"; f.setRead(async () => hookData([makeHook("new-source", { source: "project", cwd: "next" })])); f.props.activeWorkspaceRoot = "next"; f.render(); await f.tick();
  assert.equal(f.modal.open, false); assert.ok(f.source("project", "next")); assert.equal(f.calls.filter(c => c[0] === "read").at(-1)[1][0], "next"); f.unmount();
  console.log("PASS HB-UI03: mutation single-flight, close invalidates write continuation, source isolation and root/connection epochs close stale drawers");

  const stale = deferred(), lifetime = createHooksHarness({ read: () => stale.promise }); lifetime.render(); lifetime.unmount(); const before = lifetime.updates;
  stale.resolve(hookData([makeHook("late")])); await lifetime.tick(); assert.equal(lifetime.updates, before);
  const retry = createHooksHarness({ read: async () => { throw Error("disconnected"); } }); retry.render(); await retry.tick(); assert.match(retry.text(retry.tree), /disconnected/);
  retry.setRead(async () => hookData([])); retry.button("重新加载钩子").props.onClick(); await retry.tick();
  assert.ok(!retry.text(retry.tree).includes("disconnected"));
  assert.match(retry.text(retry.tree), /钩子已刷新/);
  assert.match(retry.text(retry.tree), /未找到钩子/);
  assert.deepEqual(retry.notifications.at(-1), ["钩子已刷新", "success"]);
  assert.ok(retry.dispatchedEvents.includes("codex:hooks-changed"));
  retry.unmount();
  console.log("PASS HB-UI04: unmount late-read isolation, visible load failure, real retry toast and cross-surface event");

  // HB-UI05: P0 root bugs — empty workspaceRoots fallback, empty roots still read user/plugin/admin while rejecting project leaks, Windows path normalization.
  const roots = createHooksHarness({
    data: hookData([
      makeHook("r1", { source: "project", cwd: "d:\\Repos\\RootOne" }),
      makeHook("r2", { source: "project", cwd: "D:\\Repos\\RootTwo\\" }),
      makeHook("not-a-root", { source: "project", cwd: "D:\\Repos\\Outside" }),
      makeHook("u-global", { source: "user", cwd: "D:\\Repos\\Outside" }),
      makeHook("p-global", { source: "plugin", pluginId: "plug@market", cwd: "D:\\Repos\\Outside" }),
      makeHook("a-global", { source: "mdm", trustStatus: "managed", isManaged: true, cwd: "D:\\Repos\\Outside" }),
    ]),
  });
  roots.props.workspaceRoots = ["D:/Repos/RootOne/", "d:/repos/roottwo"];
  roots.props.activeWorkspaceRoot = "D:/Repos/RootOne/";
  roots.render(); await roots.tick();
  assert.deepEqual([...roots.calls.find(c => c[0] === "read")[1]], ["D:/Repos/RootOne/", "d:/repos/roottwo"]);
  assert.ok(roots.source("project", "d:\\Repos\\RootOne"), "Windows slash/case/trailing-slash normalized project match");
  roots.source("project", "D:\\Repos\\RootTwo\\").props.onClick(); roots.render();
  assert.ok(!roots.nodes(roots.tree).some(node => node.props["data-hook-source"] === JSON.stringify(["project", "D:\\Repos\\Outside", undefined])));
  roots.toggle("r2").props.onClick(); await roots.tick();
  assert.deepEqual([...roots.calls.find(call => call[0] === "write")[1]], ["D:/Repos/RootOne/", "d:/repos/roottwo"]);

  // Empty workspaceRoots array falls back to activeWorkspaceRoot.
  roots.props.workspaceRoots = [];
  roots.props.activeWorkspaceRoot = "D:/Repos/RootOne/";
  roots.render(); await roots.tick();
  assert.equal(roots.modal.open, false);
  assert.deepEqual([...roots.calls.filter(c => c[0] === "read").at(-1)[1]], ["D:/Repos/RootOne/"]);

  // Completely empty workspaceRoots + empty activeWorkspaceRoot STILL calls listHooks([]) for user/plugin/admin and keeps refresh enabled!
  roots.props.workspaceRoots = [];
  roots.props.activeWorkspaceRoot = "";
  roots.render(); await roots.tick();
  assert.deepEqual([...roots.calls.filter(c => c[0] === "read").at(-1)[1]], []);
  assert.ok(roots.source("user"), "empty workspace still shows user hooks");
  assert.ok(roots.source("plugin", "", "plug@market"), "empty workspace still shows plugin hooks");
  assert.ok(roots.source("admin"), "empty workspace still shows admin hooks");
  assert.ok(!roots.nodes(roots.tree).some(node => node.props["data-hook-source"]?.startsWith('["project"')), "empty workspace never leaks fallback cwd project hooks");
  const readsBeforeEmptyRefresh = roots.calls.filter(call => call[0] === "read").length;
  assert.equal(roots.button("重新加载钩子").props.disabled, false, "refresh stays enabled when no workspace is open");
  roots.button("重新加载钩子").props.onClick(); await roots.tick();
  assert.equal(roots.calls.filter(call => call[0] === "read").length, readsBeforeEmptyRefresh + 1);
  roots.unmount();
  console.log("PASS HB-UI05: workspaceRoots fallback, empty-root user/plugin/admin loading without project leaks, Windows path normalization and enabled refresh");

  const details = createHooksHarness({
    data: hookData([
      makeHook("mcp", { handlerType: "mcpTool", matcher: "", timeoutSec: 0, raw: { key: "mcp", server: "server.with.dot", tool: "tool.with.dot" } }),
      makeHook("prompt", { handlerType: "prompt", raw: { key: "prompt", prompt: "PRIVATE_PROMPT_NOT_A_DETAIL_FIELD" } }),
      makeHook("agent", { handlerType: "agent", raw: { key: "agent", prompt: "PRIVATE_AGENT_NOT_A_DETAIL_FIELD" }, sourcePath: "C:/isolated/hooks.json" }),
      makeHook("pre-model", { event: "preModelRequest" }),
      makeHook("session-end", { event: "sessionEnd" }),
    ]),
  });
  details.render(); await details.tick(); details.source("user").props.onClick(); details.render();
  assert.match(details.text(details.tree), /PreModelRequest向模型发送请求之前/);
  assert.match(details.text(details.tree), /会话结束会话结束时/);
  details.row("mcp").props.onClick(); details.render();
  assert.match(details.text(details.tree), /MCP 服务器/); assert.match(details.text(details.tree), /server.with.dot/); assert.match(details.text(details.tree), /tool.with.dot/); assert.match(details.text(details.tree), /匹配器/); assert.match(details.text(details.tree), /0 秒/);
  details.row("prompt").props.onClick(); details.render(); assert.equal(details.row("mcp").props["aria-expanded"], false); assert.match(details.text(details.tree), /处理程序提示/); assert.ok(!details.text(details.tree).includes("PRIVATE_PROMPT"));
  details.row("agent").props.onClick(); details.render(); assert.match(details.text(details.tree), /处理程序智能体/); assert.ok(!details.text(details.tree).includes("PRIVATE_AGENT"));
  details.nodes(details.tree).find(node => node.props["aria-label"]?.startsWith("打开配置文件")).props.onClick(); await details.tick();
  assert.equal(details.calls.find(call => call[0] === "open-file")[1], "open_path_external");
  const modalNode = details.nodes(details.tree).find(node => node.type === "dialog"); let prevented = false; modalNode.props.onCancel({ preventDefault() { prevented = true; } }); details.render(); assert.equal(prevented, true); assert.equal(details.modal.open, false); details.unmount();
  console.log("PASS HB-UI06: event-local accordion, exact MCP fields/empty matcher/zero timeout, prompt/agent labels, explicit local file IPC and Escape closure");

  const diagnostics = createHooksHarness({
    data: hookData([], [{ cwd: "workspace", hooks: [], warnings: ["unsupported definition"], errors: [{ cwd: "workspace", path: "hooks.json", message: "bad format" }] }]),
  });
  diagnostics.render(); await diagnostics.tick(); diagnostics.source("unknown").props.onClick(); diagnostics.render();
  assert.equal(diagnostics.modal.open, true); assert.ok(!diagnostics.text(diagnostics.tree).includes("bad format"));
  diagnostics.button("此源有 2 个钩子加载问题").props.onClick(); diagnostics.render(); assert.match(diagnostics.text(diagnostics.tree), /unsupported definition/); assert.match(diagnostics.text(diagnostics.tree), /hooks.json：bad format/);
  assert.ok(!diagnostics.nodes(diagnostics.tree).some(node => node.type === "button" && diagnostics.text(node) === "全部信任")); diagnostics.unmount();

  const failure = createHooksHarness({ data: hookData([makeHook("conflict")]), write: async () => { throw Error("CAS conflict"); } });
  failure.render(); await failure.tick(); failure.source("user").props.onClick(); failure.render();
  failure.toggle("conflict").props.onClick(); await failure.tick();
  assert.match(failure.text(failure.tree), /CAS conflict/);
  assert.ok(!failure.text(failure.tree).includes("Error: CAS conflict"), "no raw Error: prefix");
  assert.equal(failure.toggle("conflict").props["aria-checked"], true); assert.ok(!failure.text(failure.tree).includes("已保存"));
  const inside = failure.nodes(failure.nodes(failure.tree).find(node => node.type === "dialog"));
  inside.find(node => node.type === "button" && failure.text(node) === "重新加载钩子").props.onClick(); await failure.tick();
  assert.ok(!failure.text(failure.tree).includes("CAS conflict")); failure.unmount();
  console.log("PASS HB-UI07: diagnostic-only sources remain inspectable, failed writes preserve real state without success and retry is reachable inside the modal");

  // HB-UI08: Official 26.1120 parity — deep-link auto-open, plugin metadata/logo/title click, project labels, exact trust/overridden errors, 16px drawer border CSS.
  const openedPlugins = [];
  let consumedSelection = 0;
  const deepLinkSelection = { source: "plugin", pluginId: "alpha@market" };
  const parity = createHooksHarness({
    data: hookData([
      makeHook("alpha-hook", { source: "plugin", pluginId: "alpha@market", trustStatus: "untrusted" }),
      makeHook("proj-hook", { source: "project", cwd: "d:\\Repos\\Friendly" }),
    ]),
    props: {
      activeWorkspaceRoot: "D:/Repos/Friendly/",
      workspaceRoots: ["D:/Repos/Friendly/"],
      initialSelection: deepLinkSelection,
      onConsumeInitialSelection: () => { consumedSelection++; parity.props.initialSelection = null; },
      installedPlugins: [{ id: "alpha@market", displayName: "Alpha Security Suite", logoPath: "https://cdn.example/alpha-light.png", logoDarkPath: "https://cdn.example/alpha-dark.png" }],
      projectRootLabels: { "D:/Repos/Friendly/": "My Friendly Repo" },
      onOpenPluginDetail: pluginId => openedPlugins.push(pluginId),
    },
  });
  parity.render(); await parity.tick();
  assert.equal(consumedSelection, 1, "initialSelection consumed once after data loads");
  assert.equal(parity.modal.open, true, "deep-link automatically opens matching plugin drawer");
  assert.match(parity.text(parity.tree), /Alpha Security Suite/, "renders real plugin displayName");
  assert.match(parity.text(parity.tree), /My Friendly Repo/, "renders friendly projectRootLabels name");
  const pluginLinkBtn = parity.nodes(parity.tree).find(node => node.props["data-hook-plugin-link"] === "alpha@market");
  assert.ok(pluginLinkBtn, "plugin drawer title is clickable");
  // Test HookStateOverriddenError vs generic trust error copy inside drawer.
  parity.setWrite(async () => { throw new parity.HookStateOverriddenError(); });
  parity.trust("alpha-hook").props.onClick(); await parity.tick();
  assert.match(parity.text(parity.tree), /另一个配置层覆盖了这些 Hook 设置，必须先修改该层配置，批准才能生效/);
  parity.setWrite(async () => { throw Error("permission denied"); });
  parity.trust("alpha-hook").props.onClick(); await parity.tick();
  assert.match(parity.text(parity.tree), /无法将 Hook 设为可信/);
  pluginLinkBtn.props.onClick(); parity.render();
  assert.deepEqual(openedPlugins, ["alpha@market"]);
  assert.equal(parity.modal.open, false);
  parity.unmount();

  const css = fs.readFileSync("src/components/HooksSettings.css", "utf8");
  assert.match(css, /\.hooks-source-drawer\s+\.hooks-event-groups[\s\S]*border-radius:\s*16px/, "drawer event groups restore 16px rounded card border");
  assert.match(css, /\.hooks-source-drawer\s+\.hooks-event-groups[\s\S]*border:\s*1px solid/, "drawer event groups restore 1px card border");
  console.log("PASS HB-UI08: deep-link auto-open, plugin metadata/title link, project labels, exact overridden/trust errors and 16px drawer border");

  // HB-UI09: Strict Official 26.1120 136096.945ae8d7dd.js 1:1 DOM — zero non-official buttons/modals/banners, remote openConfigFile gating.
  const emptyOfficial = createHooksHarness({
    data: hookData([]),
    props: {
      activeWorkspaceRoot: "D:\\Repos\\Demo",
      workspaceRoots: ["D:\\Repos\\Demo"],
      isLocalHost: true,
      onOpenImportSettings: () => { throw new Error("Official 136096 must not render an import button"); },
    },
  });
  emptyOfficial.render(); await emptyOfficial.tick();
  assert.equal(emptyOfficial.hooksMod.OFFICIAL_HOOK_CREATION_EVENTS, undefined, "no non-official hook creation events export");
  assert.match(emptyOfficial.text(emptyOfficial.tree), /未找到钩子/);
  assert.match(emptyOfficial.text(emptyOfficial.tree), /已配置的钩子将显示在此处/);
  assert.doesNotMatch(emptyOfficial.text(emptyOfficial.tree), /新建钩子|打开 hooks\.json|从 Claude Code 导入|钩子功能已在配置中停用|当前项目尚未信任/);
  const emptyAllButtons = emptyOfficial.nodes(emptyOfficial.tree).filter(node => node.type === "button");
  // Only header reload button + closed drawer's close button exist in the tree.
  const emptyHeaderNode = emptyOfficial.nodes(emptyOfficial.tree).find(node => node.props.className === "hooks-settings-header");
  assert.ok(emptyHeaderNode, "renders Official hooks-settings-header");
  const headerButtons = emptyOfficial.nodes(emptyHeaderNode).filter(node => node.type === "button");
  assert.equal(headerButtons.length, 1, "header has strictly 1 button (reload icon)");
  assert.equal(headerButtons[0].props["aria-label"], "重新加载钩子");
  const emptyCardNode = emptyOfficial.nodes(emptyOfficial.tree).find(node => node.props.className === "hooks-empty");
  assert.ok(emptyCardNode, "renders Official hooks-empty");
  assert.equal(emptyOfficial.nodes(emptyCardNode).filter(node => node.type === "button").length, 0, "Official empty state has zero buttons");
  assert.equal(emptyAllButtons.some(btn => /新建钩子|打开 hooks\.json|从 Claude Code 导入/.test(emptyOfficial.text(btn))), false, "zero non-official buttons anywhere");
  assert.equal(emptyOfficial.nodes(emptyOfficial.tree).some(node => node.type === "form"), false, "no non-official creation form");
  assert.equal(emptyOfficial.nodes(emptyOfficial.tree).filter(node => node.type === "dialog").length, 1, "only Official source drawer dialog exists");
  assert.equal(emptyOfficial.nodes(emptyOfficial.tree).some(node => node.props["data-hooks-diagnostic"]), false, "zero custom diagnostic banners");
  assert.equal(emptyOfficial.nodes(emptyOfficial.tree).some(node => node.props["data-hooks-action"]), false, "zero custom data-hooks-action controls");
  assert.equal(emptyOfficial.calls.some(call => call[0] === "invoke" && /^hooks_/.test(call[1])), false, "never invokes non-official hooks_* IPC commands");
  emptyOfficial.unmount();

  // Remote host hides per-hook openConfigFile button inside source drawer (matches Official 136096 `!isRemoteHost && !e.isManaged`).
  const remoteDrawer = createHooksHarness({
    data: hookData([makeHook("remote-h1", { sourcePath: "C:/isolated/hooks.json" })]),
    props: { isLocalHost: false },
  });
  remoteDrawer.render(); await remoteDrawer.tick();
  remoteDrawer.source("user").props.onClick(); remoteDrawer.render();
  assert.equal(remoteDrawer.modal.open, true);
  assert.equal(
    remoteDrawer.nodes(remoteDrawer.tree).some(node => node.props["aria-label"]?.startsWith("打开配置文件")),
    false,
    "remote host hides per-hook openConfigFile button in source drawer",
  );
  remoteDrawer.unmount();

  // CSS hygiene: strip unused custom wheel selectors while keeping Official 136096 styles.
  assert.doesNotMatch(css, /\.hooks-create-dialog|\.hooks-diagnostic-banner|\.hooks-empty-actions|\.hooks-settings-header-actions|\.hooks-btn-primary/);
  assert.doesNotMatch(css, /margin-top:\s*-29px/, "no stale negative-margin subtitle hack");
  console.log("PASS HB-UI09: strict Official 136096 1:1 DOM (zero non-official buttons/modals/banners, remote openConfigFile gating and clean CSS)");

  // HB-UI10: ImportSettings HOOKS banner + PluginDirectoryIncluded pluginId deep-link.
  let importSlots = [], importCursor = 0;
  const importReact = {
    Fragment: "fragment",
    createElement: (type, propsObj, ...children) => ({ type, props: propsObj || {}, children: children.flat(Infinity) }),
    useState: initial => { const i = importCursor++; if (!(i in importSlots)) importSlots[i] = initial; return [importSlots[i], v => { importSlots[i] = typeof v === "function" ? v(importSlots[i]) : v; }]; },
    useRef: initial => { const i = importCursor++; return importSlots[i] ??= { current: initial }; },
    useEffect: () => {},
  };
  const importExports = {};
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync("src/components/ImportSettings.tsx", "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
    }).outputText,
    {
      exports: importExports,
      require: name =>
        name === "react"
          ? importReact
          : name.endsWith(".css")
            ? {}
            : { IMPORT_PROVIDERS: ["claude-code", "cursor"], formatImportItemType: t => (t === "HOOKS" ? "钩子" : t), importChoiceId: c => `${c.provider}:${c.item.itemType}` },
    },
  );
  const walk = node => (node && typeof node === "object" ? [node, ...(node.children || []).flatMap(walk)] : []);
  const txt = node => (typeof node === "string" || typeof node === "number" ? String(node) : (node?.children || []).map(txt).join(""));
  let openedFromImport = 0;
  importCursor = 0;
  const withHooksImport = importExports.ImportSettings({
    cwd: "repo",
    onOpenHooksSettings: () => { openedFromImport++; },
    state: {
      phase: "finished", progress: 1, error: null, uncertain: false, scope: { cwd: "repo" }, choices: [], selected: [],
      detect() {}, start() {}, setSelected() {},
      reports: [{ provider: "claude-code", importId: "imp-hooks", successes: [{ itemType: "HOOKS", target: "hooks.json" }], failures: [] }],
    },
  });
  assert.match(txt(withHooksImport), /管理导入的钩子/);
  const openHooksBtn = walk(withHooksImport).find(n => n.type === "button" && txt(n).trim() === "打开钩子设置");
  assert.ok(openHooksBtn, "ImportSettings shows 打开钩子设置 when HOOKS were imported");
  openHooksBtn.props.onClick();
  assert.equal(openedFromImport, 1);

  importSlots = []; importCursor = 0;
  const withoutHooksImport = importExports.ImportSettings({
    cwd: "repo",
    onOpenHooksSettings: () => { openedFromImport++; },
    state: {
      phase: "finished", progress: 1, error: null, uncertain: false, scope: { cwd: "repo" }, choices: [], selected: [],
      detect() {}, start() {}, setSelected() {},
      reports: [{ provider: "claude-code", importId: "imp-md", successes: [{ itemType: "AGENTS_MD", target: "AGENTS.md" }], failures: [] }],
    },
  });
  assert.ok(!txt(withoutHooksImport).includes("打开钩子设置"), "ImportSettings hides 打开钩子设置 when no HOOKS were imported");

  // PluginDirectoryIncluded passes pluginId to onOpenHooksSettings.
  const includedExports = {};
  let incSlots = [], incCursor = 0;
  const incReact = {
    createElement: (type, propsObj, ...children) => ({ type, props: propsObj || {}, children: children.flat(Infinity) }),
    useState: initial => { const i = incCursor++; if (!(i in incSlots)) incSlots[i] = initial; return [incSlots[i], v => { incSlots[i] = v; }]; },
    useEffect: () => {},
  };
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync("src/components/PluginDirectoryIncluded.tsx", "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
    }).outputText,
    {
      exports: includedExports,
      require: name =>
        name === "react"
          ? incReact
          : name === "lucide-react"
            ? { BookOpen: "BookOpen", Plug: "Plug", Workflow: "Workflow", Boxes: "Boxes", ChevronRight: "ChevronRight" }
            : name.endsWith(".css")
              ? {}
              : new Proxy({}, { get: (_, k) => String(k) }),
    },
  );
  const deepLinkedPluginIds = [];
  const includedTree = includedExports.PluginDirectoryIncluded({
    presentation: "settings",
    detail: {
      marketplaceName: "market",
      summary: { id: "hooks-pack@market", name: "hooks-pack", installed: true, enabled: true, source: { type: "local" } },
      apps: [], mcpServers: [], skills: [], hooks: [{ key: "h1", eventName: "PreToolUse" }],
    },
    installedSkills: [],
    connectionIdentity: "local",
    workspaceRoot: "repo",
    onOpenHooksSettings: pluginId => deepLinkedPluginIds.push(pluginId),
  });
  const manageHooksBtn = walk(includedTree).find(n => n.type === "button" && txt(n).trim() === "在设置中管理");
  assert.ok(manageHooksBtn);
  manageHooksBtn.props.onClick();
  assert.deepEqual(deepLinkedPluginIds, ["hooks-pack@market"]);
  console.log("PASS HB-UI10: ImportSettings HOOKS manage action and PluginDirectoryIncluded pluginId deep-link");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await verifyHooksUI();
