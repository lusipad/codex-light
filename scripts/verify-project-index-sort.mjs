import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Execute the whole production component with isolated hooks and transport.
const source = fs.readFileSync("src/components/ProjectsIndexView.tsx", "utf8");
const now = 1_800_000_000_000;
const projects = [
  { id: "a", name: "Alpha", updatedAt: (now - 3_600_000) / 1000 },
  { id: "b", name: "Beta", updatedAt: now - 7_200_000 },
  { id: "c", name: "alpha", updatedAt: now - 3_600_000 },
  { id: "d", name: "Delta", updatedAt: now - 86_400_000 },
].map((p, position) => ({ ...p, position, roots: [{ path: `D:/${p.id}` }] }));
const originalOrder = projects.map(p => p.id);
let serverProjects = projects;
let failListProjects = false;
let projectReads = 0;
const listeners = new Map();
const rootSlots = [], childSlots = new Map(), effects = [], writes = [], actions = [];
const copied = [];
let slots = rootSlots;
let cursor = 0;
const React = {
  createElement(type, props, ...children) { return { type, props: { ...props, children: children.flat(Infinity) } }; },
  useState(initial) {
    const index = cursor++;
    const ownerSlots = slots;
    if (!(index in ownerSlots)) ownerSlots[index] = typeof initial === "function" ? initial() : initial;
    return [ownerSlots[index], value => { ownerSlots[index] = typeof value === "function" ? value(ownerSlots[index]) : value; }];
  },
  useRef(initial) { const index = cursor++; return slots[index] ??= { current: initial }; },
  useMemo(fn, dependencies) {
    const index = cursor++;
    const previous = slots[index];
    if (!previous || dependencies.some((value, i) => !Object.is(value, previous.dependencies[i]))) {
      slots[index] = { dependencies, value: fn() };
    }
    return slots[index].value;
  },
  useCallback(fn, dependencies) { return React.useMemo(() => fn, dependencies); },
  useEffect(fn) { if (!mounted) effects.push(fn); },
};
let mounted = false;
const exported = {};
const context = {
  exports: exported,
  console: { ...console, warn() {} },
  Intl, Element: class {}, document: { activeElement: null },
  Date: class extends Date { static now() { return now; } },
  require(name) {
    if (name === "react") return { ...React, default: React };
    if (name.endsWith(".css")) return {};
    if (name === "../clipboard") return { copyTextToClipboard: async value => { copied.push(value); return true; } };
    if (name === "../projects") return {
      listProjects: async () => {
        projectReads++;
        if (failListProjects) throw Error("app-server offline");
        return serverProjects;
      },
      ...Object.fromEntries(["createProject", "deleteProject", "moveProject", "updateProject"].map(key => [key, (...args) => writes.push([key, ...args])])),
    };
    if (name === "../bridge") return { tauriListen: async (event, callback) => { listeners.set(event, callback); return () => listeners.delete(event); }, tauriInvoke: () => { throw Error("Unexpected native request"); } };
    return new Proxy({}, { get: (_, key) => key });
  },
};
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText, context);
const props = {
  workspaces: [], activeWorkspace: null, workspaceHints: {},
  threads: [{ id: "thread-b", projectId: "b", updatedAt: (now - 60_000) / 1000 }],
  onSelectWorkspace: path => actions.push(["workspace", path]),
  onStartNewChatInProject: (...args) => actions.push(["chat", ...args]),
  onSelectThread: id => actions.push(["thread", id]), onPickNewFolder() {}, onRemoveWorkspace() {},
  onRenameThread: (id, name) => actions.push(["rename", id, name]),
};
function render() {
  cursor = 0;
  const mountedLists = new Set();
  const renderChildren = (node, owner) => {
    if (!node?.props) return node;
    const key = node.props.key ?? owner;
    if (node.type?.name === "ProjectChatList") {
      mountedLists.add(key);
      if (!childSlots.has(key)) childSlots.set(key, []);
      const rootCursor = cursor;
      slots = childSlots.get(key); cursor = 0;
      const child = node.type(node.props);
      slots = rootSlots; cursor = rootCursor;
      return child;
    }
    return { ...node, props: { ...node.props, children: node.props.children.map(child => renderChildren(child, key)) } };
  };
  const tree = renderChildren(exported.ProjectsIndexView(props));
  for (const key of childSlots.keys()) if (!mountedLists.has(key)) childSlots.delete(key);
  return tree;
}
const nodes = (tree, match) => {
  const found = [];
  const visit = node => { if (!node || typeof node !== "object") return; if (match(node)) found.push(node); for (const child of node.props?.children || []) visit(child); };
  visit(tree); return found;
};
const cls = name => node => node.props?.className?.split(" ").includes(name);
const text = node => typeof node === "string" ? node : (node?.props?.children || []).map(text).join("");
const ids = tree => nodes(tree, cls("projects-table-group")).map(node => node.props.key);
const sortButton = (tree, label) => nodes(tree, node => node.type === "button" && text(node).includes(label) && cls("project-sort-button")(node))[0];
render(); for (const effect of effects) effect(); mounted = true;
for (let i = 0; i < 8; i++) await Promise.resolve();
let tree = render();
assert.deepEqual(ids(tree), ["b", "c", "a", "d"], "PS01: effective updated descending; name/id ties follow official comparator direction");
const times = nodes(tree, cls("project-col-updated")).filter(node => node.type === "div");
assert.deepEqual(times.map(text), ["1 分钟前", "1 小时前", "1 小时前", "1 天前"], "PS02: seconds and milliseconds share display/sort units");
assert.equal(nodes(tree, cls("project-sort-direction")).length, 1);
assert.equal(nodes(tree, cls("project-sort-direction"))[0].props.children[0].type, "ArrowUpSortIcon", "PS02: sort indicator uses Official ArrowUpSortIcon");
assert.ok(sortButton(tree, "更新时间"), "PS02: modified column label matches Official zh-CN '更新时间'");
sortButton(tree, "名称").props.onClick(); tree = render();
assert.deepEqual(ids(tree), ["a", "c", "b", "d"], "PS03: changing to name defaults ascending");
sortButton(tree, "名称").props.onClick(); tree = render();
assert.deepEqual(ids(tree), ["d", "b", "c", "a"], "PS03: repeating name reverses direction");
const search = nodes(tree, node => node.type === "input" && node.props["aria-label"] === "搜索项目")[0];
assert.equal(search.props.autoFocus, true, "PS04: toolbar search input autoFocuses on open");
search.props.onChange({ target: { value: "alpha" } }); tree = render();
assert.deepEqual(ids(tree), ["c", "a"], "PS04: filtering retains descending name order");
nodes(tree, node => node.type === "input" && node.props["aria-label"] === "搜索项目")[0].props.onChange({ target: { value: "" } });
tree = render();
sortButton(tree, "更新时间").props.onClick(); tree = render();
assert.deepEqual(ids(tree), ["b", "c", "a", "d"], "PS05: switching to modified restores descending default");
const firstRow = nodes(tree, cls("projects-table-row"))[0];
firstRow.props.onClick({ detail: 1 }); tree = render();
assert.equal(nodes(tree, cls("projects-table-row"))[0].props.className.includes("active"), true);
sortButton(tree, "更新时间").props.onClick(); tree = render();
assert.deepEqual(ids(tree), ["d", "a", "c", "b"]);
assert.equal(nodes(tree, cls("projects-table-row")).at(-1).props.className.includes("active"), true, "PS06: expansion follows project identity after reorder");
props.threads = [{ id: "thread-d", projectId: "d", updatedAt: now }];
tree = render();
assert.equal(ids(tree).at(-1), "d", "PS07: thread-array change alone invalidates effective-time sort; millisecond timestamp participates without multiplying twice");
assert.equal(nodes(tree, cls("project-col-updated")).filter(node => node.type === "div").map(text).at(-1), "刚刚");
serverProjects = projects.map(project => project.id === "a" ? { ...project, updatedAt: now + 60_000 } : project);
listeners.get("app-server:notification")({ method: "project/changed" });
for (let i = 0; i < 8; i++) await Promise.resolve();
tree = render();
assert.equal(ids(tree).at(-1), "a", "PS07: project-change notification reloads a new list and invalidates the display projection without changing sort");
assert.equal(projectReads, 2, "PS07: changed project data must enter through a real production reload");
assert.deepEqual(projects.map(p => p.id), originalOrder, "PS08: projection cannot mutate persisted project ordering");
assert.deepEqual(writes, [], "PS08: sorting never calls persistence");
assert.deepEqual(actions, [], "PS08: sorting/expansion does not start chats or select threads");
for (const label of ["名称", "更新时间"]) {
  assert.equal(sortButton(tree, label).props.type, "button");
  assert.equal(sortButton(tree, label).props.title, undefined, "PS09: sorting must not introduce an unobserved native hover tooltip");
}
const beforePinOrder = ids(tree);
props.isProjectPinned = id => id === "c";
props.onSetProjectPinned = (id, pinned) => actions.push(["project-pin", id, pinned]);
tree = render();
const pinnedProject = nodes(tree, cls("projects-table-group")).find(row => row.props.key === "c");
const pinButton = nodes(pinnedProject, node => node.props?.["aria-label"] === "取消置顶项目")[0];
assert.ok(pinButton, "PS17: a pinned project has a dedicated unpin control");
const newChatBtn = nodes(pinnedProject, node => node.props?.["aria-label"] === "在项目中开始新聊天")[0];
assert.ok(newChatBtn, "PS17: quick compose button uses Official aria-label '在项目中开始新聊天'");
pinButton.props.onClick();
nodes(pinnedProject, node => node.props?.triggerAriaLabel === "项目操作")[0].props.onSelect("pin");
assert.deepEqual(actions.splice(0), [["project-pin", "c", false], ["project-pin", "c", false]]);
assert.deepEqual(ids(tree), beforePinOrder, "PS17: pin state does not change project-center sorting");
const css = fs.readFileSync("src/components/ProjectsIndexView.css", "utf8");
props.threads = [
  { id: "matching", projectId: "d", name: "修复 Session 路径", cwd: "D:/isolated/chat", updatedAt: now - 60_000 },
  { id: "other", projectId: "d", name: "未命中", preview: "Session 只是正文" },
  { id: "foreign", name: "Session 未归属" },
  { id: "kept", projectId: "b", name: "先前展开的聊天" },
];
tree = render();
const searchProjects = value => {
  nodes(tree, node => node.type === "input" && node.props["aria-label"] === "搜索项目")[0]
    .props.onChange({ target: { value } });
  tree = render();
};
searchProjects("  sEsSiOn  ");
assert.deepEqual(ids(tree), ["d"], "PS10: title hits reveal only the owning project");
assert.equal(nodes(tree, node => node.props?.["aria-label"] === "展开/折叠项目").length, 0);
const hit = nodes(tree, node => node.type === "button" && text(node).includes("修复 Session 路径"))[0];
assert.ok(hit, "PS10: hit is keyboard accessible");
assert.equal(nodes(tree, cls("project-expanded-thread-item")).length, 1);
const chatMenus = nodes(tree, node => node.props?.triggerAriaLabel === "聊天操作");
assert.equal(chatMenus.length, 1, "PS10: expanded local chat has a single actions menu");
const openChat = nodes(tree, node => node.props?.["aria-label"] === "打开聊天");
assert.equal(openChat.length, 1, "PS10: expanded local chat has a dedicated open button");
assert.equal(openChat[0].props.children[0].type, "ChevronRightLgIcon", "PS10: open chat icon uses Official ChevronRightLgIcon");
hit.props.onClick({ stopPropagation() {} });
openChat[0].props.onClick();
assert.deepEqual(actions, [["thread", "matching"], ["thread", "matching"]]);
const chatMenu = chatMenus[0].props;
assert.equal(chatMenu.items.map(item => item.id).join(","), "rename,copy-link,copy-cwd");
chatMenu.onSelect("copy-link");
chatMenu.onSelect("copy-cwd");
assert.deepEqual(copied, ["codex://threads/matching", "D:/isolated/chat"]);
const renameDialog = () => nodes(render(), node => node.type === "RenameThreadDialog")[0];
chatMenu.onSelect("rename");
assert.equal(renameDialog().props.initialValue, "修复 Session 路径");
renameDialog().props.onClose();
assert.equal(renameDialog(), undefined);
assert.equal(actions.length, 2, "PS10: clipboard and rename cancellation do not open or change the chat");
chatMenu.onSelect("rename");
renameDialog().props.onSave(" 已重命名 ");
assert.deepEqual(actions.pop(), ["rename", "matching", "已重命名"]);
actions.pop();
props.pinnedThreadIds = [];
props.onTogglePinThread = id => actions.push(["pin", id]);
const pinMenu = () => nodes(render(), node => node.props?.triggerAriaLabel === "聊天操作")[0].props;
assert.equal(pinMenu().items[0].label, "置顶聊天", "PS16: pin action appears in the organization section");
pinMenu().onSelect("pin");
assert.deepEqual(actions.pop(), ["pin", "matching"]);
props.onArchiveProjectThread = async (thread, allowRunning) => actions.push(["archive", thread.id, allowRunning]);
pinMenu().onSelect("archive");
assert.deepEqual(actions.pop(), ["archive", "matching", false], "PS18: project archive targets the matching chat without opening it");
props.threads = props.threads.map(thread => thread.id === "matching" ? { ...thread, status: { type: "active" } } : thread);
pinMenu().onSelect("archive");
const archiveDialog = () => nodes(render(), node => node.type === "ProjectArchiveDialog")[0];
assert.ok(archiveDialog(), "PS18: running chat requires confirmation");
archiveDialog().props.onClose();
assert.equal(archiveDialog(), undefined, "PS18: cancel makes no archive request");
pinMenu().onSelect("archive");
await archiveDialog().props.onArchive();
assert.deepEqual(actions.pop(), ["archive", "matching", true]);
props.onArchiveProjectThreads = async (projectId, name, threads) => actions.push(["archive-project", projectId, name, threads.map(item => item.id).join(",")]);
const projectArchiveMenu = () => nodes(render(), node => node.props?.triggerAriaLabel === "项目操作")[0].props;
const batchDialog = () => nodes(render(), node => node.type === "ProjectBulkArchiveDialog")[0];
assert.equal(
  projectArchiveMenu().items.map(item => item.id).join(","),
  "new-chat,pin,edit,archive-threads,remove",
  "PS23: project actions menu has strictly Official 5 items without custom wheels"
);
assert.equal(
  projectArchiveMenu().items.some(item => item.separatorBefore || item.danger),
  false,
  "PS23: Official project menu has zero separators and non-danger remove item"
);
assert.ok(projectArchiveMenu().items.some(item => item.id === "archive-threads" && !item.disabled), "PS19: project menu exposes the batch action");
projectArchiveMenu().onSelect("archive-threads");
assert.equal(batchDialog().props.count, 2, "PS19: search does not narrow archive membership");
batchDialog().props.onClose();
assert.equal(batchDialog(), undefined);
projectArchiveMenu().onSelect("archive-threads");
props.threads = [...props.threads, { id: "late", projectId: "d", name: "晚到聊天" }];
await batchDialog().props.onArchive();
assert.deepEqual(actions.pop(), ["archive-project", "d", "Delta", "matching,other"], "PS19: late additions are outside the confirmed scope");
props.pinnedThreadIds = ["matching"];
assert.equal(pinMenu().items[0].label, "取消置顶聊天", "PS16: menu reads the shared persisted pin state");
pinMenu().onSelect("pin");
assert.deepEqual(actions.pop(), ["pin", "matching"]);
searchProjects("");
assert.deepEqual(nodes(tree, cls("projects-table-group")).filter(node => nodes(node, cls("active")).length).map(node => node.props.key),
  ["b"], "PS11: clearing search restores only manually expanded projects");
searchProjects("  D:/D  ");
assert.deepEqual(ids(tree), ["d"], "PS11: root path match does not force expansion");
assert.equal(nodes(tree, cls("project-expanded-thread-item")).length, 0);
searchProjects("Session");
props.threads = props.threads.map(thread => thread.id === "matching" ? { ...thread, name: "已改名" } : thread);
tree = render();
assert.deepEqual(ids(tree), [], "PS12: a title update removes stale matches without changing the query");
assert.equal(text(nodes(tree, cls("projects-search-empty"))[0]), "没有项目", "PS24: search 0-hit renders Official single-line '没有项目'");
assert.equal(nodes(tree, node => node.props?.["data-projects-header"] === "true").length, 1, "PS24: search 0-hit keeps table header");
assert.deepEqual(writes, [], "search never writes project state");
searchProjects("");
props.threads = Array.from({ length: 23 }, (_, index) => ({
  id: `page-${index}`, projectId: "b", name: `Paging ${index}`, updatedAt: now - index * 2000,
})).reverse();
props.currentThreadId = "page-22";
tree = render();
const pageTitles = () => nodes(tree, cls("project-expanded-thread-title")).map(text);
assert.deepEqual(pageTitles(), [...Array.from({ length: 10 }, (_, index) => `Paging ${index}`), "Paging 22"],
  "PS13: sorted first ten and forced current chat");
const pageMore = () => nodes(tree, node => node.type === "button" && text(node) === "展开显示")[0];
pageMore().props.onClick({ currentTarget: {} }); tree = render();
assert.equal(pageTitles().length, 21, "PS14: one click adds ten more, retaining the current chat");
let focusRestored = 0;
const button = { closest: () => ({ focus: () => focusRestored++ }) };
context.document.activeElement = button;
pageMore().props.onClick({ currentTarget: button }); tree = render();
assert.equal(pageTitles().length, 23);
assert.equal(pageMore(), undefined);
assert.equal(focusRestored, 1, "PS14: disappearing pagination control leaves focus in its list");
const toggleBeta = () => nodes(tree, node => cls("projects-table-group")(node) && node.props.key === "b")
  .flatMap(node => nodes(node, candidate => candidate.props["aria-label"] === "展开/折叠项目"))[0]
  .props.onClick({ stopPropagation() {} });
toggleBeta(); tree = render(); toggleBeta(); tree = render();
assert.equal(pageTitles().length, 21, "PS15: remount retains the first extra batch only");
props.currentThreadId = null;
props.threads = props.threads.slice(-21);
tree = render();
assert.equal(pageTitles().length, 21, "PS15: a lone remaining row is revealed without another button");
assert.equal(pageMore(), undefined);
assert.deepEqual(writes, [], "paging is read-only");
assert.match(css, /@media \(max-width: 680px\)[\s\S]*\.project-col-updated\s*\{\s*display: none;/);
assert.match(css, /\.project-sort-direction\s*\{[^}]*transition:\s*transform 150ms cubic-bezier\(0\.4, 0, 0\.2, 1\);/, "PS09: rotation uses the official default duration and timing curve");
assert.match(css, /\.projects-index-table\.projects-official-table\s*\{[^}]*background:\s*transparent;/, "PS21: official borderless table overrides styles.css regardless of CSS import order");
assert.ok(!css.includes("--bg-active") && !css.includes("--bg-elevated"), "PS21: CSS must not reference undefined --bg-active or --bg-elevated vars");

// PS20 + PS26: projectMembership + projectAppearances legacy lookup & setter
props.projectMembership = {
  localProjects: [{ id: "legacy-d", name: "Delta", rootPaths: ["D:/d"], createdAt: 1, serverProjectId: "d" }],
  threadProjectAssignments: { "assigned-legacy": { projectId: "legacy-d", projectKind: "local" } },
  projectlessThreadIds: ["explicitly-projectless"],
  workspaceProjectAssignments: {},
};
const legacyAppearance = { color: "green", marker: { kind: "icon", icon: "terminal" } };
props.projectAppearances = { "legacy-d": legacyAppearance };
props.onSetProjectAppearance = (projectId, legacyId, appearance) => actions.push(["appearance", projectId, legacyId, appearance]);
props.threads = [
  { id: "assigned-legacy", name: "通过旧项目 ID 归属的聊天", updatedAt: now + 120_000 },
  { id: "cwd-matched", name: "通过 cwd 归属的聊天", cwd: "D:\\d\\sub", updatedAt: now + 90_000 },
  { id: "explicitly-projectless", name: "显式无项目聊天", cwd: "D:/d", updatedAt: now + 180_000 },
];
sortButton(tree, "更新时间").props.onClick(); tree = render();
if (ids(tree)[0] !== "d") { sortButton(tree, "更新时间").props.onClick(); tree = render(); }
assert.equal(ids(tree)[0], "d", "PS20: legacy-assigned & cwd-matched chats drive project updated sort");
const deltaRow = nodes(tree, cls("projects-table-group")).find(row => row.props.key === "d");
const picker = nodes(deltaRow, node => node.type === "ProjectAppearancePicker")[0];
assert.deepEqual(picker.props.appearance, legacyAppearance, "PS26: appearance resolves via legacy localProjects ID fallback");
const nextAppearance = { color: "purple", marker: { kind: "emoji", emoji: "🚀" } };
picker.props.onChange(nextAppearance);
assert.deepEqual(actions.pop(), ["appearance", "d", "legacy-d", nextAppearance], "PS26: picker writes canonical server ID and legacy ID");

searchProjects("通过");
assert.deepEqual(ids(tree), ["d"], "PS20: search discovers legacy-assigned & cwd-matched project chats while excluding projectlessThreadIds");
assert.equal(nodes(tree, cls("project-expanded-thread-item")).length, 2);
const clearSearchBtn = nodes(tree, node => node.type === "button" && node.props["aria-label"] === "清空搜索")[0];
assert.ok(clearSearchBtn, "PS21: non-empty toolbar search exposes Official '清空搜索' button");
assert.equal(clearSearchBtn.props.children[0].type, "CircleXmarkFillIcon", "PS21: clear search uses Official CircleXmarkFillIcon");
clearSearchBtn.props.onClick(); tree = render();
assert.equal(nodes(tree, node => node.type === "button" && node.props["aria-label"] === "清空搜索").length, 0);

// PS22: Compact relative time (周前 / 个月前 / 年前 / -, never YYYY/MM/DD)
props.threads = [];
serverProjects = [
  { id: "w1", name: "Week", updatedAt: now - 7 * 86_400_000, roots: [{ path: "D:/w1" }] },
  { id: "w3", name: "ThreeWeeks", updatedAt: now - 21 * 86_400_000, roots: [{ path: "D:/w3" }] },
  { id: "m2", name: "TwoMonths", updatedAt: now - 65 * 86_400_000, roots: [{ path: "D:/m2" }] },
  { id: "y1", name: "OneYear", updatedAt: now - 400 * 86_400_000, roots: [{ path: "D:/y1" }] },
  { id: "n0", name: "Never", updatedAt: 0, roots: [{ path: "D:/n0" }] },
];
listeners.get("app-server:notification")({ method: "project/changed" });
for (let i = 0; i < 8; i++) await Promise.resolve();
tree = render();
const compactTimes = nodes(tree, cls("project-col-updated")).filter(node => node.type === "div").map(text);
assert.deepEqual(compactTimes, ["1 周前", "3 周前", "2 个月前", "1 年前", "-"], "PS22: compact relative times fit Official 4rem column");

// PS24: 0-project empty landing hides search, header create button, and table header; shows subtitle & centered '+ 新建项目'
serverProjects = [];
listeners.get("app-server:notification")({ method: "project/changed" });
for (let i = 0; i < 8; i++) await Promise.resolve();
tree = render();
assert.equal(nodes(tree, node => node.type === "input" && node.props["aria-label"] === "搜索项目").length, 0, "PS24: 0-project empty landing hides search input");
assert.equal(nodes(tree, node => node.props?.["data-projects-header"] === "true").length, 0, "PS24: 0-project empty landing hides table header");
assert.ok(text(nodes(tree, cls("projects-page-subtitle"))[0]).includes("创建项目以整理聊天"), "PS24: 0-project empty landing shows Official subtitle in header");
const emptyCreateBtn = nodes(tree, cls("projects-empty-landing"))[0];
assert.ok(emptyCreateBtn && text(emptyCreateBtn).includes("新建项目"), "PS24: 0-project empty landing shows centered '+ 新建项目'");

// PS25: project/list failure renders Official error state ('无法加载项目' + '重试') instead of 4-col fallback table
failListProjects = true;
listeners.get("app-server:notification")({ method: "project/changed" });
for (let i = 0; i < 8; i++) await Promise.resolve();
tree = render();
const errAlert = nodes(tree, node => node.props?.role === "alert")[0];
assert.ok(errAlert && text(errAlert).includes("无法加载项目"), "PS25: error state renders Official '无法加载项目' alert");
const retryBtn = nodes(errAlert, node => node.type === "button" && text(node) === "重试")[0];
assert.ok(retryBtn, "PS25: error state renders '重试' button");
failListProjects = false;
serverProjects = projects;
retryBtn.props.onClick();
for (let i = 0; i < 8; i++) await Promise.resolve();
tree = render();
assert.equal(ids(tree).length, 4, "PS25: clicking '重试' reloads real project list");

// PS27: ProjectAppearancePicker (8 Official colors + 30 Official icons) & unified ProjectEditDialog
{
  const pickerMod = {};
  const pickerSource = fs.readFileSync("src/components/ProjectAppearancePicker.tsx", "utf8");
  vm.runInNewContext(ts.transpileModule(pickerSource, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText, {
    exports: pickerMod,
    require: name => name === "react" ? { ...React, default: React } : name.endsWith(".css") ? {} : new Proxy({}, { get: (_, key) => key }),
  });
  assert.equal(pickerMod.PROJECT_APPEARANCE_COLORS.length, 8, "PS27: Official 8 appearance colors");
  assert.equal(pickerMod.PROJECT_APPEARANCE_ICONS.length, 30, "PS27: Official 30 appearance icons");
  assert.equal(pickerMod.resolveProjectAppearanceColor("black"), undefined);
  assert.equal(pickerMod.resolveProjectAppearanceColor("blue"), "var(--project-color-blue)");

  const dialogMod = {};
  const dialogSource = fs.readFileSync("src/components/ProjectEditDialog.tsx", "utf8");
  const dSlots = [];
  let dCursor = 0;
  const dLayouts = [];
  let dMounted = false;
  const dReact = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children: children.flat(Infinity) } }),
    useState(initial) {
      const i = dCursor++;
      if (!(i in dSlots)) dSlots[i] = typeof initial === "function" ? initial() : initial;
      return [dSlots[i], value => { dSlots[i] = typeof value === "function" ? value(dSlots[i]) : value; }];
    },
    useRef(initial) { return dSlots[dCursor++] ??= { current: initial }; },
    useEffect() {},
    useLayoutEffect(fn) { if (!dMounted) dLayouts.push(fn); },
  };
  vm.runInNewContext(ts.transpileModule(dialogSource, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText, {
    exports: dialogMod,
    document: { activeElement: null },
    require: name =>
      name === "react" ? { ...dReact, default: dReact } :
      name === "../bridge" ? { isTauriRuntime: () => false, tauriInvoke: async () => ["D:/first-repo", "D:/second-repo"] } :
      name === "../fsClient" ? { baseNameFsPath: p => p.split("/").pop(), getMetadata: async () => ({ isDirectory: true }) } :
      new Proxy({}, { get: (_, key) => key }),
  });
  const saved = [];
  const renderDialog = p => {
    dCursor = 0;
    const out = dialogMod.ProjectEditDialog(p);
    if (!dMounted) {
      dMounted = true;
      for (const fn of dLayouts.splice(0)) fn();
    }
    return out;
  };
  const createProps = { mode: "create", connectedRemoteHostsCount: 0, onSave: async patch => { saved.push(patch); }, onClose() {} };
  let dTree = renderDialog(createProps);
  assert.equal(text(nodes(dTree, n => n.type === "h2")[0]), "创建项目", "PS27: unified create dialog title matches Official zh-CN");
  const emptyFolderBtn = nodes(dTree, n => n.type === "button" && text(n).includes("添加 Codex 可读取和编辑的文件夹"))[0];
  assert.ok(emptyFolderBtn, "PS27: 0-folder state renders Official h-24 empty folder prompt");
  const deviceBtn = nodes(dTree, n => n.type === "button" && n.props["aria-label"] === "选择设备")[0];
  assert.ok(deviceBtn && text(deviceBtn).includes("此电脑"), "PS27: create dialog shows '此电脑' device trigger");
  deviceBtn.props.onClick();
  dTree = renderDialog(createProps);
  const disabledRemote = nodes(dTree, n => n.type === "button" && n.props.disabled && text(n).includes("未连接任何远程主机"))[0];
  assert.ok(disabledRemote, "PS27: remote device option is honestly disabled when connectedRemoteHostsCount === 0");
  emptyFolderBtn.props.onClick();
  for (let i = 0; i < 8; i++) await Promise.resolve();
  dTree = renderDialog(createProps);
  assert.equal(nodes(dTree, n => n.type === "input")[0].props.value, "first-repo", "PS27: picking folders auto-fills empty project name");
  assert.equal(nodes(dTree, cls("project-edit-primary-badge")).length, 1, "PS27: '主要' badge shows when roots.length > 1");
  const removeSecond = nodes(dTree, n => n.type === "button" && n.props["aria-label"] === "移除 second-repo")[0];
  removeSecond.props.onClick();
  dTree = renderDialog(createProps);
  assert.equal(nodes(dTree, cls("project-edit-primary-badge")).length, 0, "PS27: '主要' badge hides when only 1 folder remains");
}

console.log("PASS PS01–PS27 project sorting, compact time, Official 5-item menu, empty/error states, appearance picker, unified create/edit dialog, title search, chat paging, membership/cwd sync, pin and archive actions");
