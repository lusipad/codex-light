import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const parse = path => {
  const source = fs.readFileSync(path, "utf8");
  return ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
};
const pageSource = fs.readFileSync("src/components/ProjectsIndexView.tsx", "utf8");
const dialogSource = fs.readFileSync("src/components/ProjectEditDialog.tsx", "utf8");
const page = ts.createSourceFile("src/components/ProjectsIndexView.tsx", pageSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const dialog = ts.createSourceFile("src/components/ProjectEditDialog.tsx", dialogSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const app = parse("src/App.tsx");

const callbacks = {};
let appStart, loadEffect, dialogKeyDown;
function walk(node, source) {
  if (source === page && ts.isVariableDeclaration(node) &&
      ["loadProjects", "handleStartChatInProject", "handleCreateProject"].includes(node.name.getText(source))) {
    const initial = node.initializer;
    callbacks[node.name.getText(source)] = ts.isCallExpression(initial) ? initial.arguments[0] : initial;
  }
  if (source === page && ts.isCallExpression(node) && node.expression.getText(source) === "useEffect" &&
      node.arguments[0]?.getText(source).includes("++projectLoadRequestRef.current")) loadEffect = node.arguments[0];
  if (ts.isJsxAttribute(node) && node.initializer && ts.isJsxExpression(node.initializer)) {
    if (source === app && node.name.getText(source) === "onStartNewChatInProject") appStart = node.initializer.expression;
    if (source === dialog && node.name.getText(source) === "onKeyDown" && !dialogKeyDown) {
      dialogKeyDown = node.initializer.expression;
    }
  }
  ts.forEachChild(node, child => walk(child, source));
}
walk(page, page);
walk(dialog, dialog);
walk(app, app);

const execute = (node, source, context) => {
  assert.ok(node, "production callback must exist");
  return vm.runInNewContext(ts.transpileModule(`(${node.getText(source)})`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText, context);
};
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};

const project = { id: "server-b", name: "B", roots: [{ path: "D:/shared" }, { path: "D:/second" }] };
const entities = [
  { id: "a", serverProjectId: "server-a", rootPaths: ["D:/shared"] },
  { id: "b", serverProjectId: "server-b", rootPaths: ["D:/shared", "D:/second"] },
];
const calls = [];
const start = execute(appStart, app, {
  sidebarProjectMembership: { localProjects: entities },
  startNewThread: (...args) => calls.push(args),
  showAppToast: (...args) => calls.push(["toast", ...args]),
});
const forward = execute(callbacks.handleStartChatInProject, page, {
  onStartNewChatInProject: start,
  notify() { throw Error("Unexpected missing roots"); },
});
forward(project);
assert.equal(calls[0][1], entities[1], "PI01: same root projects must retain the selected entity and all roots");
start("D:/shared", { ...project, id: "unknown" });
assert.equal(calls[1][0], "toast", "PI02: unknown identity must not fall back to a different project");
start("D:/legacy");
assert.deepEqual(calls[2], ["D:/legacy"]);

{
  // PI02b: newly created project missing from localProjects auto-registers via workspace_register_created_project
  const syncCalls = [];
  const registeredEntity = { id: "local-new", serverProjectId: "server-new", rootPaths: ["D:/new"] };
  const startWithSync = execute(appStart, app, {
    sidebarProjectMembership: { localProjects: entities },
    navigationRequestRef: { current: 0 },
    tauriInvoke: async (cmd, payload) => {
      syncCalls.push([cmd, payload]);
      return {
        workspaces: [{ path: "D:/new", label: "new", active: true }],
        projectMembership: { localProjects: [...entities, registeredEntity] },
      };
    },
    setWorkspaces: () => {},
    setSidebarProjectMembership: () => {},
    startNewThread: (...args) => syncCalls.push(["start", ...args]),
    showAppToast: (...args) => syncCalls.push(["toast", ...args]),
  });
  await startWithSync("D:/new", { id: "server-new", name: "New", roots: [{ path: "D:/new" }] });
  assert.equal(syncCalls[0][0], "workspace_register_created_project", "PI02b: missing local registration triggers sync");
  assert.equal(syncCalls[1][0], "start");
  assert.equal(syncCalls[1][2], registeredEntity, "PI02b: synced project starts chat with real registered entity");
}

{
  const first = deferred(), second = deferred(), updates = [];
  const pending = [first, second];
  const ref = { current: 0 };
  const load = execute(callbacks.loadProjects, page, {
    projectLoadRequestRef: ref,
    listProjects: () => pending.shift().promise,
    setProjects: value => updates.push(["projects", value]),
    setLoadState: value => updates.push(["state", value]),
    console: { warn() {} },
  });
  const older = load(), latest = load();
  second.resolve([project]); await latest;
  first.reject(Error("old error")); await older;
  assert.deepEqual(updates, [["projects", [project]], ["state", "ready"]], "PI03: stale failure cannot erase the latest project list");
  const third = deferred();
  pending.push(third);
  const unmounted = load();
  const cleanup = execute(loadEffect, page, { loadProjects() {}, projectLoadRequestRef: ref })();
  cleanup();
  third.resolve([]); await unmounted;
  assert.equal(updates.length, 2, "PI04: invalidated load cannot write page state");
  const olderSuccess = deferred(), latestSuccess = deferred();
  pending.push(olderSuccess, latestSuccess);
  const fourth = load(), fifth = load();
  latestSuccess.resolve([{ ...project, name: "latest" }]); await fifth;
  olderSuccess.resolve([{ ...project, name: "stale" }]); await fourth;
  assert.equal(updates.length, 4);
  assert.equal(updates[2][1][0].name, "latest", "PI03: stale success cannot overwrite the latest project");
}

{
  // PI05: unified ProjectEditDialog create callback is single-flight, retries cleanly after failure,
  // and persists draft appearance via onSetProjectAppearance upon creation.
  const pending = deferred(), events = [];
  const draftAppearance = { color: "blue", marker: { kind: "icon", icon: "terminal" } };
  const context = {
    createPendingRef: { current: false },
    draftCreateAppearanceRef: { current: draftAppearance },
    createProject: (...args) => { events.push(["create", ...args]); return pending.promise; },
    onSetProjectAppearance: async (...args) => { events.push(["appearance", ...args]); },
    loadProjects: async () => { events.push(["load"]); return [project]; },
    onProjectsChanged: created => events.push(["changed", created?.id]),
    notify: (...args) => events.push(["notify", ...args]),
    console: { warn() {} },
  };
  const create = execute(callbacks.handleCreateProject, page, context);
  const patch = { name: " B ", roots: [{ path: "D:/shared" }, { path: "D:/second" }] };
  const first = create(patch);
  await create(patch);
  assert.equal(events.filter(event => event[0] === "create").length, 1, "PI05: repeated create is single-flight");
  pending.reject(Error("rejected"));
  await assert.rejects(first, /rejected/, "PI05: failed create rejects so dialog retains form input and shows alert");
  assert.equal(context.createPendingRef.current, false, "PI05: single-flight lock releases after failure");
  assert.equal(context.draftCreateAppearanceRef.current, draftAppearance, "PI05: failed create retains draft appearance");

  context.createProject = async (...args) => { events.push(["create", ...args]); return project; };
  await create(patch);
  assert.deepEqual(
    events.find(event => event[0] === "appearance"),
    ["appearance", project.id, null, draftAppearance],
    "PI05: successful retry persists chosen project appearance"
  );
  assert.equal(context.draftCreateAppearanceRef.current, null);
  assert.ok(events.some(event => event[0] === "changed" && event[1] === project.id), "PI05: retry notifies parent with created project");
}

{
  // PI06: unified ProjectEditDialog blocks IME Enter/Escape and busy Escape, and has zero manual path input wheel.
  assert.ok(!pageSource.includes("draftManualRoot"), "PI06: ProjectsIndexView must not contain custom manual path input wheel");
  assert.ok(!pageSource.includes("或输入本地目录路径后回车"), "PI06: manual path placeholder must be removed");
  assert.ok(!dialogSource.includes("或输入本地目录路径后回车"), "PI06: ProjectEditDialog must not invent manual path input");
  const prevented = [];
  const keydown = execute(dialogKeyDown, dialog, {
    composing: { current: false },
    pending: { current: false },
    deviceMenuOpen: false,
    setDeviceMenuOpen() { throw Error("should not toggle menu"); },
  });
  for (const event of [
    { key: "Enter", nativeEvent: { isComposing: true } },
    { key: "Enter", nativeEvent: { keyCode: 229 } },
    { key: "Escape", nativeEvent: { isComposing: true } },
  ]) {
    let defaultPrevented = false;
    keydown({ ...event, stopPropagation() {}, preventDefault() { defaultPrevented = true; } });
    prevented.push(defaultPrevented);
  }
  assert.deepEqual(prevented, [true, true, true], "PI06: IME Enter/Escape must be intercepted without submitting or dismissing");

  const busyPrevented = [];
  const busyKeydown = execute(dialogKeyDown, dialog, {
    composing: { current: false },
    pending: { current: true },
    deviceMenuOpen: false,
    setDeviceMenuOpen() {},
  });
  busyKeydown({
    key: "Escape",
    nativeEvent: {},
    stopPropagation() {},
    preventDefault() { busyPrevented.push(true); },
  });
  assert.deepEqual(busyPrevented, [true], "PI06: busy Escape must not discard in-flight project creation/save");
}

console.log("PASS PI01–PI06 production project page: identity/all roots, auto-sync, latest-only loads, unified create single-flight/appearance retry, IME & busy Escape");
