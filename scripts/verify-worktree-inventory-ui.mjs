import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const compiled = ts.transpileModule(fs.readFileSync("src/components/WorktreeInventory.tsx", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
}).outputText;
const removal = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync("src/worktreeRemoval.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: removal, require: () => ({}) });

function mount(options = {}) {
  const slots = [], effects = [], calls = [], opened = [], removals = [], newChats = [], frames = [], docListeners = new Map(), winListeners = new Map(), tauriListeners = new Map();
  let cursor = 0, tree, changes = 0, focused = "";
  let prefState = options.preferences ?? { hostId: "local", preferences: { autoCleanupEnabled: true, keepCount: 15, upstreamRefreshMode: "never", confirmBeforeDelete: true }, expected: { rev: 1 } };
  let gitStatusFn = options.gitStatus ?? (async () => ({ entries: [] }));
  let removeFn = options.remove ?? (async wt => { removals.push(wt); return { worktreePath: wt.path, snapshotRef: null, warnings: [] }; });
  const modal = { open: false, showModal() { this.open = true; }, close() { this.open = false; } };
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat(Infinity) }),
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], value => { slots[index] = typeof value === "function" ? value(slots[index]) : value; changes++; }];
    },
    useRef(initial) { const index = cursor++; return slots[index] ??= { current: initial }; },
    useEffect(callback) { effects.push(callback); },
  };
  const request = (kind, signal) => {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    calls.push({ kind, signal, resolve, reject });
    return promise;
  };
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    AbortController,
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    window: {
      addEventListener: (name, cb) => winListeners.set(name, cb),
      removeEventListener: name => winListeners.delete(name),
      dispatchEvent: event => winListeners.get(event.type)?.(event),
    },
    document: {
      addEventListener: (name, cb) => docListeners.set(name, cb),
      removeEventListener: name => docListeners.delete(name),
    },
    requestAnimationFrame: cb => frames.push(cb),
    require(name) {
      if (name === "react") return react;
      if (name === "./WorktreeSettings") return {
        WORKTREE_PREFERENCES_EVENT: "worktree-preferences-updated",
        WORKTREE_ROOT_UPDATED_EVENT: "worktree-root-updated",
      };
      if (name === "../bridge") return {
        tauriInvoke: async (command, args) => {
          calls.push({ kind: command, args });
          if (command === "worktree_policy_inventory") return request("inventory");
          if (command === "worktree_preferences_read") return structuredClone(prefState);
          if (command === "worktree_preferences_write") {
            if (options.failPrefWrite) throw Error("pref write denied");
            prefState = { hostId: "local", preferences: structuredClone(args.preferences), expected: { rev: (prefState.expected.rev ?? 1) + 1 } };
            return structuredClone(prefState);
          }
          if (command === "git_status") return gitStatusFn(args);
          throw Error(command);
        },
        tauriListen: async (eventName, cb) => {
          tauriListeners.set(eventName, cb);
          return () => tauriListeners.delete(eventName);
        },
      };
      if (name === "../fsClient") return { baseNameFsPath: path => path.replace(/\\/g, "/").split("/").filter(Boolean).at(-1) ?? "" };
      if (name === "../worktreeRemoval") return {
        ...removal,
        loadWorktreeConversations: signal => request("chats", signal),
        removeWorktreeWithConversations: (wt, signal) => removeFn(wt, signal),
      };
      if (name.endsWith(".css")) return {};
      throw Error(name);
    },
  });
  const props = {
    workspaceRoots: ["c:/managed/registered/subfolder"],
    hostId: options.hostId ?? "local",
    onOpenThread: id => opened.push(id),
    ...(options.withNewChat ? { onNewChatInWorktree: p => newChats.push(p) } : {}),
  };
  const walk = node => node && typeof node === "object" ? [node, ...node.children.flatMap(walk)] : [];
  const text = node => typeof node === "string" || typeof node === "number" ? String(node) : (node?.children ?? []).map(text).join("");
  function render() {
    cursor = 0;
    tree = exports.WorktreeInventory(props);
    for (const node of walk(tree)) {
      if (node.props.ref) {
        node.props.ref.current = node.type === "dialog"
          ? modal
          : {
              focus() { focused = node.props.id || node.props["aria-label"] || text(node); },
              closest: () => null,
              querySelectorAll: () => [],
              querySelector: () => null,
            };
      }
    }
    frames.splice(0).forEach(cb => cb());
    return tree;
  }
  render();
  const cleanup = effects[0]();
  return {
    calls, props, opened, removals, newChats, modal, render, docListeners, winListeners, tauriListeners,
    unmount: cleanup,
    get changes() { return changes; },
    get focused() { return focused; },
    setRemove: fn => { removeFn = fn; },
    setGitStatus: fn => { gitStatusFn = fn; },
    nodes: predicate => walk(render()).filter(predicate),
    text: () => text(render()),
    nodeText: text,
    refresh: () => walk(render()).find(node => node.props["aria-label"] === "刷新").props.onClick(),
    inventoryCalls: () => calls.filter(c => c.kind === "inventory"),
    chatCalls: () => calls.filter(c => c.kind === "chats"),
    prefWrites: () => calls.filter(c => c.kind === "worktree_preferences_write"),
  };
}

const tick = async () => { for (let index = 0; index < 16; index++) await Promise.resolve(); };
const records = [
  { path: "C:/managed/a", gitDir: "C:/repos/first/.git/worktrees/a", repoPath: "C:/repos/first" },
  { path: "C:/managed/b", gitDir: "C:/repos/second/.git/worktrees/b", repoPath: "C:/repos/second" },
  { path: "C:/managed/orphan", gitDir: "", repoPath: "" },
  { path: "C:/managed/registered", gitDir: "C:/repos/first/.git/worktrees/registered", repoPath: "C:/repos/first" },
];
const chat = (id, cwd, recency = 0, isPinned = false) => ({ id, cwd, recency, isPinned, title: id === "untitled" ? "" : id });

{
  const page = mount();
  assert.match(page.text(), /正在获取工作树详细信息/);
  assert.ok(page.nodes(n => n.type?.name === "SpinnerIcon" || n.props.className === "worktree-inline-spinner").length >= 1, "loading state includes 16px spinner");
  page.refresh();
  assert.equal(page.inventoryCalls().length, 1, "singleflight refresh");
  page.inventoryCalls()[0].resolve({ records, errors: [{ path: "C:/blocked", message: "denied" }] });
  await tick();
  page.chatCalls()[0].resolve([
    chat("first-chat", "C:/managed/a/child", 3),
    chat("untitled", "C:/managed/b", 7, true),
    chat("other", "C:/managed/b/child", 5),
    chat("orphan-recent", "C:/managed/orphan", 999),
    chat("unrelated", "C:/managed/ab", 99),
  ]);
  await tick();

  const groups = page.nodes(node => node.props.className === "worktree-inventory-group");
  assert.equal(groups.length, 3);
  assert.match(page.nodeText(groups[0]), /second/);
  assert.match(page.nodeText(groups[1]), /first/);
  assert.match(page.nodeText(groups[2]), /未知代码仓库/, "unknown repository group always sorts last even if more recent");
  assert.doesNotMatch(page.text(), /registered|unrelated/);
  assert.match(page.text(), /无标题对话.*另有 1 个聊天/);
  assert.ok(page.nodes(n => n.props.className === "worktree-more-chats-label-short" && page.nodeText(n) === "+1").length === 1, "@container narrow +1 label present");
  assert.match(page.text(), /关联的聊天已置顶，因此无法删除此工作树/);
  assert.match(page.text(), /部分工作树无法读取.*denied/);
  assert.equal(page.nodes(node => node.props["aria-label"] === "在此工作树中新建聊天").length, 0, "no unbacked new-chat button when callback omitted");

  // Open primary chat directly
  page.nodes(node => node.type === "button" && page.nodeText(node) === "无标题对话")[0].props.onClick();
  assert.deepEqual(page.opened, ["untitled"]);

  // Open secondary chats menu and open "other"
  const moreBtn = page.nodes(node => node.props.className === "worktree-more-chats-btn")[0];
  moreBtn.props.onClick();
  assert.match(page.text(), /other.*已置顶|已置顶.*other|other/);
  const otherBtn = page.nodes(node => node.props.role === "menuitem" && page.nodeText(node).includes("other"))[0];
  otherBtn.props.onClick();
  assert.deepEqual(page.opened, ["untitled", "other"]);

  // Group collapse & re-expand
  const firstGroupToggle = page.nodes(node => node.props.className === "worktree-inventory-group-toggle")[0];
  assert.equal(firstGroupToggle.props["aria-expanded"], true);
  firstGroupToggle.props.onClick();
  assert.equal(page.nodes(node => node.props.className === "worktree-inventory-group-toggle")[0].props["aria-expanded"], false);
  page.nodes(node => node.props.className === "worktree-inventory-group-toggle")[0].props.onClick();

  // Pinned row delete button uses aria-disabled="true" (NOT hard disabled) so hover tooltip remains readable, and clicking does nothing
  const deleteButtons = page.nodes(node => node.props["aria-label"] === "删除");
  assert.equal(deleteButtons.length, 3);
  assert.equal(deleteButtons[0].props["aria-disabled"], true, "pinned worktree delete uses aria-disabled");
  assert.equal(deleteButtons[0].props.disabled, undefined, "pinned delete button stays hoverable without native disabled");
  assert.equal(deleteButtons[0].props.title, "关联的聊天已置顶，因此无法删除此工作树。");
  deleteButtons[0].props.onClick({ currentTarget: null });
  assert.equal(page.modal.open, false, "clicking aria-disabled pinned delete opens no dialog");
  assert.equal(page.removals.length, 0, "clicking aria-disabled pinned delete removes nothing");
  assert.equal(deleteButtons[1].props["aria-disabled"], undefined, "unpinned worktree delete enabled");

  page.setGitStatus(async () => ({ entries: [{ status: "M", path: "file.txt", staged: false, unstaged: true, untracked: false }] }));
  let triggerFocused = false;
  const triggerBtn = { focus() { triggerFocused = true; }, closest: () => null };
  deleteButtons[1].props.onClick({ currentTarget: triggerBtn });
  await tick();
  assert.equal(page.modal.open, true);
  assert.match(page.text(), /要删除此工作树吗？/);
  assert.match(page.text(), /此工作树中有尚未提交的更改，删除后可能会丢失/);
  assert.match(page.text(), /C:\/managed\/a/);
  const confirmDeleteBtn = page.nodes(node => node.type === "button" && page.nodeText(node) === "删除工作树")[0];
  assert.equal(confirmDeleteBtn.props.className, "worktree-dialog-btn is-danger", "delete confirm uses Official soft-red danger class");

  // Toggle "不再询问" then cancel -> ZERO writes and ZERO deletions!
  const dontAskCheckbox = page.nodes(node => node.props.id === "worktree-delete-dont-ask-again")[0];
  dontAskCheckbox.props.onChange({ target: { checked: true } });
  const cancelBtn = page.nodes(node => node.type === "button" && page.nodeText(node) === "取消")[0];
  cancelBtn.props.onClick();
  await tick();
  page.render();
  assert.equal(page.modal.open, false);
  assert.equal(triggerFocused, true, "cancel restores focus to delete trigger");
  assert.equal(page.prefWrites().length, 0, "cancel after checking dontAskAgain must not persist preference");
  assert.equal(page.removals.length, 0, "cancel must not delete worktree");

  // Reopen, check "不再询问", confirm delete -> writes confirmBeforeDelete:false and removes worktree + refreshes
  page.setGitStatus(async () => ({ entries: [] }));
  page.nodes(node => node.props["aria-label"] === "删除")[1].props.onClick({ currentTarget: triggerBtn });
  await tick();
  assert.match(page.text(), /此操作将删除工作树中的文件，并归档以该工作树为工作空间的聊天/);
  page.nodes(node => node.props.id === "worktree-delete-dont-ask-again")[0].props.onChange({ target: { checked: true } });
  const deleteForm = page.nodes(node => node.type === "form")[0];
  deleteForm.props.onSubmit({ preventDefault() {} });
  await tick();
  assert.equal(page.modal.open, false);
  assert.equal(page.prefWrites().length, 1);
  assert.equal(page.prefWrites()[0].args.preferences.confirmBeforeDelete, false);
  assert.equal(page.removals.length, 1);
  assert.equal(page.removals[0].path, "C:/managed/a");

  // Resolve post-delete refresh
  page.inventoryCalls().at(-1).resolve({ records: [records[1]], errors: [] });
  await tick();
  page.chatCalls().at(-1).resolve([chat("untitled", "C:/managed/b", 7, true)]);
  await tick();

  // Listening to worktree-root-updated & Tauri worktrees-reload-requested triggers refresh
  const invCountBefore = page.inventoryCalls().length;
  page.winListeners.get("worktree-root-updated")({ detail: { hostId: "local", worktreesRoot: "D:/trees" } });
  assert.equal(page.inventoryCalls().length, invCountBefore + 1, "worktree-root-updated triggers inventory reload");
  page.inventoryCalls().at(-1).resolve({ records: [records[1]], errors: [] });
  await tick();
  page.chatCalls().at(-1).resolve([chat("untitled", "C:/managed/b", 7, true)]);
  await tick();
  page.tauriListeners.get("worktrees-reload-requested")?.();
  assert.equal(page.inventoryCalls().length, invCountBefore + 2, "Tauri worktrees-reload-requested triggers inventory reload");
  page.inventoryCalls().at(-1).resolve({ records: [records[1]], errors: [] });
  await tick();
  page.chatCalls().at(-1).resolve([chat("untitled", "C:/managed/b", 7, true)]);
  await tick();

  // Refresh error preserves previous inventory while clearing stale chats and renders Official flat error row
  page.refresh();
  assert.doesNotMatch(page.text(), /first-chat|无标题对话/, "refresh withdraws old chat metadata");
  page.inventoryCalls().at(-1).reject(Error("inventory offline"));
  await tick();
  assert.ok(page.nodes(n => n.props.className === "worktree-inventory-error-row").length === 1, "error renders flat Official 2-line row");
  assert.match(page.text(), /无法加载工作树.*inventory offline/);
  assert.equal(page.nodes(node => node.props.className === "worktree-inventory-row").length, 1, "previous inventory remains available");

  // Chat load error blocks delete via aria-disabled and surfaces error
  page.refresh();
  page.inventoryCalls().at(-1).resolve({ records: [records[0]], errors: [] });
  await tick();
  page.chatCalls().at(-1).reject(Error("chat offline"));
  await tick();
  assert.match(page.text(), /无法读取关联聊天.*chat offline/);
  assert.match(page.text(), /C:\/managed\/a/);
  assert.equal(page.nodes(node => node.props["aria-label"] === "删除")[0].props["aria-disabled"], true, "chat load error blocks deletion via aria-disabled");

  // Empty state
  page.refresh();
  page.inventoryCalls().at(-1).resolve({ records: [], errors: [] });
  await tick();
  assert.match(page.text(), /尚无工作树/);
  page.unmount();
  assert.equal(page.tauriListeners.size, 0, "worktrees-reload-requested listener released on unmount");
  assert.equal(page.winListeners.size, 0, "window listeners released on unmount");
}

// Remote host honest disabled state
{
  const remote = mount({ hostId: "ssh:prod", withNewChat: true });
  await tick();
  assert.match(remote.text(), /暂不支持管理远程主机工作树/);
  assert.equal(remote.inventoryCalls().length, 0, "remote host does not call local inventory");
  assert.equal(remote.nodes(n => n.props["aria-label"] === "刷新")[0].props.disabled, true);
  remote.unmount();
}

// Direct deletion when confirmBeforeDelete === false + deletion failure message
{
  const page = mount({
    withNewChat: true,
    preferences: { hostId: "local", preferences: { autoCleanupEnabled: true, keepCount: 15, upstreamRefreshMode: "never", confirmBeforeDelete: false }, expected: { rev: 1 } },
    remove: async () => { throw Error("请先取消置顶此工作树中的会话"); },
  });
  await tick();
  page.inventoryCalls()[0].resolve({ records: [records[0]], errors: [] });
  await tick();
  page.chatCalls()[0].resolve([]);
  await tick();
  const newChatBtn = page.nodes(node => node.props["aria-label"] === "在此工作树中新建聊天")[0];
  newChatBtn.props.onClick();
  assert.deepEqual(page.newChats, ["C:/managed/a"]);
  page.nodes(node => node.props["aria-label"] === "删除")[0].props.onClick({ currentTarget: null });
  await tick();
  assert.equal(page.modal.open, false, "confirmBeforeDelete=false skips modal");
  assert.match(page.text(), /请先取消置顶此工作树中的聊天，再删除工作树/);
  page.unmount();
}

// Unmount isolation
for (const stage of ["inventory", "chats"]) {
  const page = mount();
  if (stage === "chats") {
    page.inventoryCalls()[0].resolve({ records, errors: [] });
    await tick();
  }
  const current = page.chatCalls().at(-1) ?? page.inventoryCalls().at(-1);
  page.unmount();
  const before = page.changes;
  current.resolve(stage === "inventory" ? { records, errors: [] } : []);
  await tick();
  assert.equal(page.changes, before);
  if (stage === "inventory") assert.equal(page.chatCalls().length, 0, "late inventory cannot start chat reads");
  else assert.equal(current.signal.aborted, true);
}

console.log("PASS managed inventory production JSX: groups, unknown-last sort, +N collapse, aria-disabled pinned tooltip, root/reload listeners, remote disabled, flat errors, delete dialog/cancel/confirm, singleflight and unmount");
