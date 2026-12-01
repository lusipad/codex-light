import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const compile = source => ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
const model = {};
vm.runInNewContext(compile(fs.readFileSync("src/hooksSettingsModel.ts", "utf8")), { exports: model });
const hook = (id, source, extra = {}) => ({ id, source, cwd: "project-a", event: "preToolUse", displayOrder: 1, enabled: true, trustStatus: "trusted", currentHash: "hash-1", raw: { key: id }, ...extra });
const group = (cwd, hooks, warnings = [], errors = []) => ({ cwd, hooks: hooks.map(h => ({ ...h, cwd })), warnings, errors });
const data = groups => ({ groups, hooks: groups.flatMap(g => g.hooks), warnings: [], errors: [] });
assert.deepEqual(Array.from(model.mergeHookRoots(["z", "b", "a", "b"], ["b", "c", "b"])), ["b", "c", "a", "z"]);
assert.deepEqual(Array.from(model.mergeHookRoots([], [])), []);
{
  const first = hook("shared", "user"), duplicate = { ...first, enabled: false };
  const sections = model.buildHookSourceSections(data([
    group("project-a", [first, hook("p-a", "project"), hook("plug-one", "plugin", { pluginId: "one" }), hook("managed", "mdm", { enabled: false, trustStatus: "managed" }), hook("review", "user", { trustStatus: "modified" }), hook("session", "sessionFlags")], ["warning"]),
    group("project-b", [duplicate, hook("p-b", "project"), hook("plug-null", "plugin", { pluginId: null }), hook("plug-two", "plugin", { pluginId: "two" })], ["warning"]),
    group("diagnostics", [], ["warning", "diagnostic"], [{ path: "file", message: "broken" }, { path: "file", message: "broken" }]),
  ]));
  assert.deepEqual(Array.from(sections, s => s.id), ["plugin", "user", "admin", "project", "sessionFlags", "unknown"]);
  const user = sections.find(s => s.id === "user").entry;
  assert.equal(user.hooks.length, 2); assert.equal(user.hooks[0].enabled, true, "duplicate key retains first fact");
  assert.equal(user.active, 1); assert.equal(user.needsReview, 1); assert.equal(user.warnings.length, 1);
  const plugins = sections[0]; assert.equal(plugins.entry.installed, 3);
  assert.deepEqual(Array.from(plugins.entries, e => e.pluginId), ["one", "two", null]);
  assert.equal(new Set(plugins.entries.map(e => e.key)).size, 3);
  const projects = sections.find(s => s.id === "project");
  assert.equal(projects.entry, null); assert.deepEqual(Array.from(projects.entries, e => e.cwd), ["project-a", "project-b"]);
  assert.equal(sections.find(s => s.id === "admin").entry.active, 1, "managed is active even if raw enabled is false");
  const diagnostics = sections.at(-1).entry; assert.equal(diagnostics.installed, 0); assert.equal(diagnostics.errors.length, 1);
  assert.deepEqual(Array.from(diagnostics.warnings), ["warning", "diagnostic"]);
  const events = model.groupHookEvents({ hooks: [hook("last", "user", { event: "stop", displayOrder: 3 }), hook("first", "user", { event: "stop", displayOrder: 1 }), hook("other", "user", { event: "preToolUse" })] });
  assert.deepEqual(Array.from(events, e => e.event), ["stop", "preToolUse"]);
  assert.deepEqual(Array.from(events[0].hooks, h => h.id), ["first", "last"]);
}
{
  // Windows path normalization, filtering, deep-link resolution and project labels.
  assert.equal(model.normalizeHookPath("D:/Repos/App/"), "d:\\repos\\app");
  assert.equal(model.normalizeHookPath("\\\\?\\d:\\Repos\\App\\"), "d:\\repos\\app");
  assert.equal(model.normalizeHookPath("\\\\?\\UNC\\Server\\Share\\Dir\\"), "\\\\server\\share\\dir");
  assert.equal(model.normalizeHookPath("C:/"), "c:\\");
  assert.equal(model.hookPathMatches("D:/Repos/App/", "d:\\Repos\\app"), true);
  assert.equal(model.hookPathMatches("D:/Repos/App", "D:/Repos/Other"), false);

  const sections = model.buildHookSourceSections(data([
    group("d:\\Repos\\App", [
      hook("u1", "user"),
      hook("p1", "project"),
      hook("plug1", "plugin", { pluginId: "alpha@market" }),
      hook("adm1", "mdm", { trustStatus: "managed", isManaged: true }),
    ]),
    group("D:\\Repos\\Outside", [hook("p-out", "project")]),
  ]));
  const flat = sections.flatMap(section => section.entries.length ? section.entries : section.entry ? [section.entry] : []);
  const filteredWithRoot = model.filterRegisteredHookEntries(flat, ["D:/Repos/App/"]);
  assert.equal(filteredWithRoot.some(e => e.source === "project" && e.cwd === "d:\\Repos\\App"), true);
  assert.equal(filteredWithRoot.some(e => e.source === "project" && e.cwd === "D:\\Repos\\Outside"), false);
  const filteredEmptyRoots = model.filterRegisteredHookEntries(flat, []);
  assert.equal(filteredEmptyRoots.some(e => e.source === "project"), false, "empty roots reject session fallback project hooks");
  assert.deepEqual(
    Array.from(filteredEmptyRoots, e => e.source).sort(),
    ["admin", "plugin", "user"],
    "empty roots keep user/plugin/admin hooks",
  );
  assert.equal(model.resolveHookSourceEntry(filteredWithRoot, { source: "project", projectRoot: "D:/Repos/App/" })?.cwd, "d:\\Repos\\App");
  assert.equal(model.resolveHookSourceEntry(filteredWithRoot, { source: "plugin", pluginId: "alpha@market" })?.pluginId, "alpha@market");
  assert.equal(model.resolveHookSourceEntry(filteredWithRoot, { source: "plugin", pluginId: "alpha" })?.pluginId, "alpha@market");
  assert.equal(model.resolveHookSourceEntry(filteredWithRoot, { source: "user" })?.source, "user");
  assert.equal(model.resolveProjectRootLabel("d:\\Repos\\App", { "D:/Repos/App/": "Friendly App" }), "Friendly App");
  assert.equal(model.resolveProjectRootLabel("D:\\Repos\\App", {}), "App");
}
console.log("PASS HB01/HB02/HB03: source identity, first-key deduplication, diagnostics, counts, Windows path matching, deep-link resolution and project labels");

const state = {}, calls = [];
let listed, config, writeResult, onRead, onConfig, onWrite;
vm.runInNewContext(compile(fs.readFileSync(process.argv[2] ?? "src/hookState.ts", "utf8")), { exports: state, require: name => name === "./hooksClient" ? {
  listHooks: async () => { calls.push("read"); onRead?.(); return listed.shift(); },
} : {
  configRead: async () => { calls.push("config"); onConfig?.(); return config; },
  configBatchWrite: async (...args) => { calls.push(["write", ...args]); onWrite?.(); return writeResult; },
} });
const trusted = hook('literal."key"', "user");
function reset() {
  calls.length = 0; listed = [data([group("project-a", [trusted])]), data([group("project-a", [{ ...trusted, enabled: false }])])];
  config = { layers: [{ name: { type: "user", file: "private/config.toml" }, version: "v1" }] };
  writeResult = { status: "ok" }; onRead = onConfig = onWrite = null;
}
for (const status of ["untrusted", "modified", "managed", "future-trust"]) {
  reset(); const target = { ...trusted, trustStatus: status }; listed[0] = data([group("project-a", [target])]);
  await assert.rejects(() => state.writeHookState(["project-a"], [target], false), /信任|托管/);
  assert.equal(calls.some(c => Array.isArray(c) && c[0] === "write"), false, `no enabled write before trust: ${status}`);
}
for (const boundary of ["before", "read", "config", "write"]) {
  reset(); let current = boundary !== "before";
  if (boundary === "read") onRead = () => current = false;
  if (boundary === "config") onConfig = () => current = false;
  if (boundary === "write") onWrite = () => current = false;
  await assert.rejects(() => state.writeHookState(["project-a"], [trusted], false, { isCurrent: () => current }), /上下文/);
  assert.equal(calls.filter(c => Array.isArray(c) && c[0] === "write").length, boundary === "write" ? 1 : 0);
  if (boundary === "write") assert.equal(calls.filter(c => c === "read").length, 1, "do not accept late write/readback in another context");
}
reset(); const wrongKey = { ...trusted, raw: { key: "different" } }; listed[0] = data([group("project-a", [wrongKey])]);
await assert.rejects(() => state.writeHookState(["project-a"], [wrongKey], false));
assert.equal(calls.length, 1);
for (const changed of [{ source: "plugin", pluginId: "other" }, { sourcePath: "changed/hooks.json" }]) {
  reset(); listed[0] = data([group("project-a", [{ ...trusted, ...changed }])]);
  await assert.rejects(() => state.writeHookState(["project-a"], [trusted], "trust"), /来源/);
  assert.equal(calls.some(c => Array.isArray(c) && c[0] === "write"), false);
}
reset(); writeResult = { status: "okOverridden" };
await assert.rejects(
  () => state.writeHookState(["project-a"], [trusted], false),
  err => err instanceof state.HookStateOverriddenError && /另一个配置层覆盖了这些 Hook 设置/.test(err.message),
);
reset(); await state.writeHookState(["project-a"], [trusted], false);
const write = calls.find(c => Array.isArray(c)); assert.equal(write[1][0].keyPath, `hooks.state.${JSON.stringify(trusted.id)}.enabled`);
assert.equal(write[2].expectedVersion, "v1"); assert.equal(write[2].reloadUserConfig, true);
console.log("PASS HB04/HB06/HB07: trusted-only toggles, exact raw identity, CAS readback, HookStateOverriddenError and scope checks around each async boundary");
