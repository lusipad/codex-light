import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function loadTsModule(relPath, replacements = []) {
  let source = readFileSync(new URL(relPath, import.meta.url), "utf8");
  for (const [pattern, replacement] of replacements) {
    source = source.replace(pattern, replacement);
  }
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}

const selMod = await loadTsModule("../src/selectedTextSerialization.ts");
const protoMod = await loadTsModule("../src/sideChatProtocol.ts", [
  [
    /import\s*\{\s*callAppServer\s*\}\s*from\s*["']\.\/bridge["'];/,
    "const callAppServer = async () => { throw new Error('unexpected default bridge call in unit test'); };",
  ],
  [/import\s+type\s+\{[^}]*\}\s+from\s+["'][^"']+["'];?/g, ""],
]);
const shortcutsMod = await loadTsModule("../src/shortcuts.ts");
const slashMod = await loadTsModule("../src/slashCommands.ts");
const slashCtrlMod = await loadTsModule("../src/composerSlashController.ts", [
  [
    /import\s*\{[\s\S]*?\}\s*from\s*["']\.\/composerInputSerialization["'];/,
    "const buildCollaborationModePayload = (v) => v;",
  ],
  [
    /import\s*\{[\s\S]*?\}\s*from\s*["']\.\/slashCommands["'];/,
    'const OFFICIAL_INIT_AGENTS_MD_PROMPT = "";',
  ],
]);

// ============================================================================
// 1. P13-TC-05: Official `selectedTextSerialization` roundtrip
// ============================================================================
{
  const plainPrompt = selMod.serializeSelectedTextPrompt("解释这个函数", [
    { id: "s1", text: "const x = compute(42);", source: { kind: "response" } },
  ]);
  assert.equal(
    plainPrompt,
    "# Selected text:\n\n## Selection 1\nconst x = compute(42);\n\n## My request:\n解释这个函数"
  );
  const parsedPlain = selMod.parseSelectedTextPrompt(plainPrompt);
  assert.deepEqual(parsedPlain, {
    selections: ["const x = compute(42);"],
    request: "解释这个函数",
  });

  // Tricky cases: heading starting with `#`, leading/trailing whitespace, `## My request:` inside selection
  const trickyA = "# Title line\nbody with ## My request: inside";
  const trickyB = "  indented line  ";
  const trickyPrompt = selMod.serializeSelectedTextPrompt("如何重构？", [
    { id: "t1", text: trickyA },
    { id: "t2", text: trickyB },
    { id: "t3", text: "ignored pr action", source: { kind: "pull-request-action" } },
  ]);
  assert.ok(trickyPrompt.includes("## Selection 1 (text)\n"), "heading/marker triggers JSON text encoding");
  assert.ok(trickyPrompt.includes("\\u0023"), "hash inside JSON encoded selection is escaped as \\u0023");
  assert.ok(!trickyPrompt.includes("ignored pr action"), "pull-request-action excluded from # Selected text:");
  const parsedTricky = selMod.parseSelectedTextPrompt(trickyPrompt);
  assert.deepEqual(parsedTricky, {
    selections: [trickyA, trickyB],
    request: "如何重构？",
  });

  // File selection roundtrip
  const filePrompt = selMod.serializeSelectedTextPrompt("检查边界", [
    {
      id: "f1",
      text: "return a + b;",
      source: { kind: "file", path: "src/math.ts", startLine: 10, endLine: 12 },
    },
  ]);
  assert.ok(filePrompt.includes("## Selection 1 (file)\n"));
  const parsedFile = selMod.parseSelectedTextPrompt(filePrompt);
  assert.deepEqual(parsedFile, {
    selections: [{ path: "src/math.ts", startLine: 10, endLine: 12, text: "return a + b;" }],
    request: "检查边界",
  });

  // Non-selection plain text returns null
  assert.equal(selMod.parseSelectedTextPrompt("普通用户问题"), null);
}

// ============================================================================
// 2. P13-TC-01..03: `sideChatProtocol` RPC payloads, fallback, cascade delete
// ============================================================================
{
  // 2a. Preferred persistent fork + immediate boundary injection (NEVER hardcoded approvalPolicy: "never")
  const calls = [];
  const rpcAttached = async (method, params) => {
    calls.push({ method, params });
    if (method === "thread/fork") {
      return { thread: { id: "side-attached-1", ephemeral: false, forkedFromId: params.threadId } };
    }
    if (method === "thread/inject_items") {
      return {};
    }
    throw new Error(`Unexpected RPC ${method}`);
  };

  const session = await protoMod.openSideChatSession(
    {
      parentThreadId: "parent-1",
      cwd: "D:\\repo",
      model: "gpt-6.1-sol",
      reasoningEffort: "high",
      approvalPolicy: "on-demand",
      sandbox: "workspace-write",
    },
    rpcAttached
  );
  assert.equal(session.threadId, "side-attached-1");
  assert.equal(session.persistent, true);
  assert.equal(session.ephemeral, false);
  assert.equal(session.fallbackFromAttachToSource, false);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].method, "thread/fork");
  assert.equal(calls[0].params.threadId, "parent-1");
  assert.equal(calls[0].params.excludeTurns, true);
  assert.equal(calls[0].params.attachToSource, true);
  assert.equal(calls[0].params.ephemeral, undefined);
  assert.equal(calls[0].params.approvalPolicy, "on-demand");
  assert.equal(calls[0].params.config.model_reasoning_effort, "high");
  assert.ok(calls[0].params.developerInstructions.includes("You are in a side conversation, not the main thread."));
  assert.ok(!calls[0].params.developerInstructions.includes("Scheduled updates can’t run in temporary side chats."));

  assert.equal(calls[1].method, "thread/inject_items");
  assert.equal(calls[1].params.threadId, "side-attached-1");
  const injectedText = calls[1].params.items[0].content[0].text;
  assert.ok(injectedText.startsWith("Side conversation boundary."));
  assert.ok(injectedText.includes('Parent chat: {"threadId":"parent-1","hostId":"local"}'));

  // 2b. Graceful fallback from `attachToSource` unsupported -> `ephemeral: true`
  const fallbackCalls = [];
  const rpcFallback = async (method, params) => {
    fallbackCalls.push({ method, params });
    if (method === "thread/fork" && params.attachToSource) {
      throw new Error("invalid params: unknown field `attachToSource`");
    }
    if (method === "thread/fork" && params.ephemeral) {
      return { thread: { id: "side-eph-1", ephemeral: true, forkedFromId: params.threadId } };
    }
    if (method === "thread/inject_items") return {};
    throw new Error(`Unexpected RPC ${method}`);
  };
  const fallbackRes = await protoMod.openSideChatSession(
    { parentThreadId: "parent-2", cwd: "D:\\repo" },
    rpcFallback
  );
  assert.equal(fallbackRes.threadId, "side-eph-1");
  assert.equal(fallbackRes.persistent, false);
  assert.equal(fallbackRes.ephemeral, true);
  assert.equal(fallbackRes.fallbackFromAttachToSource, true);
  assert.equal(fallbackCalls[1].params.approvalPolicy, undefined, "never fabricates approvalPolicy: never");
  assert.ok(
    fallbackCalls[1].params.developerInstructions.includes("Scheduled updates can\u2019t run in temporary side chats.")
  );

  // 2c. Unmaterialized 0-turn parent (`no rollout found`) must NOT fallback — raises `parent_context_unavailable`
  await assert.rejects(
    () =>
      protoMod.forkSideChat({ parentThreadId: "empty-parent" }, async () => {
        throw new Error("no rollout found for thread id empty-parent");
      }),
    (err) =>
      err.code === "parent_context_unavailable" &&
      err.message === protoMod.SIDE_CHAT_COPY.parentContextUnavailable
  );

  // 2d. `resumeSideChat` passes `excludeTurns: true` and returns `expired: true` on `no rollout found`
  let resumeParams = null;
  const resumed = await protoMod.resumeSideChat("side-1", async (method, params) => {
    assert.equal(method, "thread/resume");
    resumeParams = params;
    return { thread: { id: "side-1", turns: [{ id: "t1", items: [] }] } };
  });
  assert.deepEqual(resumeParams, { threadId: "side-1", excludeTurns: true });
  assert.equal(resumed.expired, false);
  assert.equal(resumed.turns.length, 1);

  const expiredRes = await protoMod.resumeSideChat("side-expired", async () => {
    throw new Error("no rollout found for thread id side-expired");
  });
  assert.equal(expiredRes.expired, true);

  // 2e. Cascade delete (`P13-TC-03`): deletes BOTH active & archived attached threads BEFORE parent
  const deleteOrder = [];
  const cascadeOk = await protoMod.deleteThreadWithAttachedSideChats(
    "parent-del",
    async (method, params) => {
      if (method === "thread/list") {
        assert.equal(params.attachedToThreadId, "parent-del");
        return params.archived
          ? { data: [{ id: "side-archived" }] }
          : { data: [{ id: "side-active" }] };
      }
      if (method === "thread/delete") {
        deleteOrder.push(params.threadId);
        return {};
      }
      throw new Error(`Unexpected ${method}`);
    }
  );
  assert.equal(cascadeOk.deletedParent, true);
  assert.deepEqual(cascadeOk.deletedAttachedIds, ["side-active", "side-archived"]);
  assert.deepEqual(deleteOrder, ["side-active", "side-archived", "parent-del"]);

  // 2f. Partial attached delete failure ABORTS parent deletion and returns Official error message
  const partialDeleteOrder = [];
  const cascadeFail = await protoMod.deleteThreadWithAttachedSideChats(
    "parent-del-2",
    async (method, params) => {
      if (method === "thread/list") {
        return params.archived ? { data: [] } : { data: [{ id: "side-ok" }, { id: "side-fail" }] };
      }
      if (method === "thread/delete") {
        partialDeleteOrder.push(params.threadId);
        if (params.threadId === "side-fail") throw new Error("locked");
        return {};
      }
      return {};
    }
  );
  assert.equal(cascadeFail.deletedParent, false);
  assert.deepEqual(cascadeFail.deletedAttachedIds, ["side-ok"]);
  assert.deepEqual(cascadeFail.failedAttachedIds, ["side-fail"]);
  assert.equal(cascadeFail.errorMessage, protoMod.SIDE_CHAT_COPY.attachedDeletionIncomplete);
  assert.ok(!partialDeleteOrder.includes("parent-del-2"), "parent MUST NOT be deleted when an attached side chat failed");
}

// ============================================================================
// 3. Naming, Reuse, Close Confirm, Event Isolation & Parent Rollup (`Ioto`/`LATD`)
// ============================================================================
{
  assert.equal(protoMod.deriveSideChatTabTitle({ index: 1 }), "侧边聊天");
  assert.equal(protoMod.deriveSideChatTabTitle({ index: 2 }), "侧边聊天 2");
  assert.equal(
    protoMod.deriveSideChatTabTitle({ index: 1, initialPrompt: "  解释   这段代码  " }),
    "解释 这段代码"
  );
  assert.equal(
    protoMod.deriveSideChatTabTitle({ index: 1, initialPrompt: "a".repeat(95) }).length,
    80
  );
  assert.equal(
    protoMod.deriveSideChatTabTitle({ index: 2, customName: "自定义标题", initialPrompt: "ignored" }),
    "自定义标题"
  );

  // Close confirmation gate: ONLY non-persistent with turns > 0 and !skip
  assert.equal(protoMod.shouldConfirmSideChatClose({ persistent: false, turns: [{ id: "1", items: [] }] }, false), true);
  assert.equal(protoMod.shouldConfirmSideChatClose({ persistent: false, turns: [{ id: "1", items: [] }] }, true), false);
  assert.equal(protoMod.shouldConfirmSideChatClose({ persistent: false, turns: [] }, false), false);
  assert.equal(protoMod.shouldConfirmSideChatClose({ persistent: true, turns: [{ id: "1", items: [] }] }, false), false);

  // Store isolation, reuse rule, notification routing & parent rollup
  let store = protoMod.createEmptySideChatStore();
  store = protoMod.upsertSideChatTab(
    store,
    {
      tabId: "sidechat:s1",
      parentThreadId: "main-A",
      threadId: "s1",
      status: "active",
      persistent: true,
      index: 1,
      title: "侧边聊天",
      turns: [],
      activeTurnId: null,
      isStreaming: false,
      hasUnread: false,
      latestTurnStatus: null,
      latestTurnError: null,
      selectedTextAttachments: [],
      composerDraft: "",
      pendingRequests: [],
      createdAt: 1,
    },
    { activate: true }
  );
  store = protoMod.upsertSideChatTab(store, {
    tabId: "sidechat:s2",
    parentThreadId: "main-A",
    threadId: "s2",
    status: "expired",
    persistent: false,
    index: 2,
    title: "侧边聊天 2",
    turns: [],
    activeTurnId: null,
    isStreaming: false,
    hasUnread: false,
    latestTurnStatus: null,
    latestTurnError: null,
    selectedTextAttachments: [],
    composerDraft: "",
    pendingRequests: [],
    createdAt: 2,
  });

  // Normal click reuses active non-expired tab; Ctrl+Click (`forceNewTab`) returns null
  assert.equal(protoMod.selectReusableSideChatTab(store, "main-A")?.tabId, "sidechat:s1");
  assert.equal(protoMod.selectReusableSideChatTab(store, "main-A", { forceNewTab: true }), null);
  assert.equal(protoMod.selectReusableSideChatTab(store, "main-B"), null);

  // Main thread notifications are NOT claimed by side-chat router
  const mainEvt = protoMod.applySideChatNotification(store, {
    method: "item/agentMessage/delta",
    params: { threadId: "main-A", delta: "main delta" },
  });
  assert.equal(mainEvt.handled, false);

  // Side-chat streaming & completion while tab is hidden marks unread and updates parent rollup
  let routed = protoMod.applySideChatNotification(
    store,
    { method: "turn/started", params: { threadId: "s1", turn: { id: "st-1", items: [] } } },
    { activeParentThreadId: "main-A", visibleTabId: "changes", rightDrawerOpen: true }
  );
  assert.equal(routed.handled, true);
  store = routed.store;
  assert.equal(protoMod.aggregateParentSideChatRollup(store, "main-A").hasRunning, true);

  routed = protoMod.applySideChatNotification(
    store,
    { method: "item/agentMessage/delta", params: { threadId: "s1", turnId: "st-1", itemId: "m1", delta: "答复" } },
    { activeParentThreadId: "main-A", visibleTabId: "changes", rightDrawerOpen: true }
  );
  store = routed.store;

  routed = protoMod.applySideChatNotification(
    store,
    { method: "turn/completed", params: { threadId: "s1", turn: { id: "st-1", status: "completed" } } },
    { activeParentThreadId: "main-A", visibleTabId: "changes", rightDrawerOpen: true }
  );
  store = routed.store;

  const rollup = protoMod.aggregateParentSideChatRollup(store, "main-A");
  assert.equal(rollup.hasRunning, false);
  assert.equal(rollup.hasUnread, true);
  assert.deepEqual(rollup.unreadSideThreadIds, ["s1"]);

  store = protoMod.markSideChatTabRead(store, "main-A", "sidechat:s1");
  assert.equal(protoMod.aggregateParentSideChatRollup(store, "main-A").hasUnread, false);
}

// ============================================================================
// 4. Zero-Invented-Wheel Static Invariants across P13 UI Components
// ============================================================================
{
  const sidePanelSrc = readFileSync(new URL("../src/components/SideChatPanel.tsx", import.meta.url), "utf8");
  const sidePanelCss = readFileSync(new URL("../src/components/SideChatPanel.css", import.meta.url), "utf8");
  const toolbarSrc = readFileSync(new URL("../src/components/TextSelectionToolbar.tsx", import.meta.url), "utf8");
  const confirmSrc = readFileSync(new URL("../src/components/SideChatCloseConfirmModal.tsx", import.meta.url), "utf8");
  const newTabSrc = readFileSync(new URL("../src/components/NewTabPage.tsx", import.meta.url), "utf8");
  const iconsSrc = readFileSync(new URL("../src/components/Icons.tsx", import.meta.url), "utf8");

  // Stripped all 4 invented wheels from SideChatPanel
  assert.ok(!sidePanelSrc.includes("引入主聊天"), "invented '引入主聊天' button must be removed");
  assert.ok(!sidePanelSrc.includes("这是你的独立侧边对话"), "fake assistant welcome bubble must be removed");
  assert.ok(!sidePanelSrc.includes("side-chat-header"), "invented custom sub-header must be removed");
  assert.ok(!sidePanelSrc.includes('approvalPolicy: "never"'), "hardcoded approvalPolicy:'never' must be removed");
  assert.ok(!sidePanelSrc.includes('"thread/start"'), "bare thread/start must be removed from SideChatPanel");
  assert.ok(!sidePanelCss.includes("#10a37f"), "non-official green send button must be removed");

  // Official structural markers present in SideChatPanel
  assert.ok(sidePanelSrc.includes('data-thread-floating-chat-actions="true"'));
  assert.ok(sidePanelSrc.includes('data-show-utility-bar="false"'));
  assert.ok(sidePanelSrc.includes("allowAskInSideChat={false}"));
  assert.ok(sidePanelSrc.includes("SideChatEmptyIcon"));
  assert.ok(sidePanelSrc.includes("SIDE_CHAT_COPY.slashUnavailableInSideChat"));

  // TextSelectionToolbar: strictly 2 Official buttons (no invented Copy button or old labels)
  assert.ok(!toolbarSrc.includes("引用到主聊天"), "non-official label must be removed");
  assert.ok(!toolbarSrc.includes("侧边深入提问"), "non-official label must be removed");
  assert.ok(!toolbarSrc.includes("copyTextToClipboard"), "invented 3rd Copy button must be removed");
  assert.ok(toolbarSrc.includes("SIDE_CHAT_COPY.addToCodex"));
  assert.ok(toolbarSrc.includes("SIDE_CHAT_COPY.askInSideChat"));
  assert.ok(toolbarSrc.includes("allowAskInSideChat"));
  assert.ok(toolbarSrc.includes("forceNewTab"));
  assert.ok(toolbarSrc.includes("e.preventDefault()"));

  // SideChatCloseConfirmModal: exact Official copy + persistence + autoFocus, no close X
  assert.ok(confirmSrc.includes("SIDE_CHAT_COPY.closeConfirmTitle"));
  assert.ok(confirmSrc.includes("SIDE_CHAT_COPY.closeConfirmDescription"));
  assert.ok(confirmSrc.includes("SIDE_CHAT_COPY.closeConfirmDontAskAgain"));
  assert.ok(confirmSrc.includes("SIDE_CHAT_COPY.closeConfirmAction"));
  assert.ok(confirmSrc.includes("writeSkipSideChatCloseConfirmation"));
  assert.ok(confirmSrc.includes("autoFocus"));

  // NewTabPage: `侧边聊天` first with SideChatBubbleIcon & Ctrl+Alt+S
  assert.ok(newTabSrc.includes("SideChatBubbleIcon"));
  assert.ok(
    newTabSrc.indexOf('title: "侧边聊天"') < newTabSrc.indexOf('title: "变更"'),
    "侧边聊天 must be the first quick action on NewTabPage"
  );

  // Icons: official oKy / QJyU / xMba icons exported
  assert.ok(iconsSrc.includes("export function SideChatBubbleIcon"));
  assert.ok(iconsSrc.includes("export function SideChatEmptyIcon"));
  assert.ok(iconsSrc.includes("export function SideChatUnreadBadgeIcon"));
  assert.ok(iconsSrc.includes('cx="12.6" cy="3.2" r="2.6"'));

  // Phase 1B: DiffDrawer multi-tab side chat, keep-alive, tri-state icon, context menu & close confirm
  const diffDrawerSrc = readFileSync(new URL("../src/components/DiffDrawer.tsx", import.meta.url), "utf8");
  assert.ok(!diffDrawerSrc.includes('"侧边对话"'), "non-official '侧边对话' tab label must be removed from DiffDrawer");
  assert.ok(!diffDrawerSrc.includes("onInsertToMainChat={"), "DiffDrawer must NOT forward invented onInsertToMainChat to SideChatPanel");
  assert.ok(diffDrawerSrc.includes("side-chat-tab-keepalive"), "DiffDrawer must keep side-chat tabs mounted while inactive");
  assert.ok(diffDrawerSrc.includes("side-chat-tab-spinner"), "DiffDrawer must render streaming spinner on side-chat tab");
  assert.ok(diffDrawerSrc.includes("SideChatUnreadBadgeIcon"), "DiffDrawer must render unread badge dot on inactive side-chat tab");
  assert.ok(diffDrawerSrc.includes("side-chat-tab-context-menu"), "DiffDrawer must render persistent side-chat right-click menu");
  assert.ok(diffDrawerSrc.includes("SideChatCloseConfirmModal"), "DiffDrawer must wire ephemeral close confirmation modal");
  assert.ok(diffDrawerSrc.includes("shouldConfirmSideChatClose"), "DiffDrawer must gate close confirmation on !persistent && turns>0");

  // Phase 1B: ProjectSourcesPopover preserves P14 Subagents AND adds Official Side Chats section
  const popoverSrc = readFileSync(new URL("../src/components/ProjectSourcesPopover.tsx", import.meta.url), "utf8");
  assert.ok(popoverSrc.includes('data-testid="summary-subagents-section"'), "P14 subagents section must stay intact");
  assert.ok(popoverSrc.includes('data-testid="summary-sidechats-section"'), "P13 sidechats section must be rendered in Summary popover");
  assert.ok(popoverSrc.includes("重试加载侧边聊天"), "Summary sidechats section must expose retry button");
  assert.ok(popoverSrc.includes("onArchiveSideChatItem"), "Summary sidechats section must support hover archive for persistent side chats");

  // Phase 1B: ThreadHeaderToolbar disables new_side_chat when unavailable and forwards sideChats & subagents
  const headerToolbarSrc = readFileSync(new URL("../src/components/ThreadHeaderToolbar.tsx", import.meta.url), "utf8");
  assert.ok(headerToolbarSrc.includes("canOpenSideChat"));
  assert.ok(headerToolbarSrc.includes('item.id === "new_side_chat"'));
  assert.ok(headerToolbarSrc.includes("sideChats={sideChats}"));
  assert.ok(headerToolbarSrc.includes("subagents={subagents}"));

  // Phase 1B: ComposerQueuedTray uses Official label & passes full queued item
  const queuedTraySrc = readFileSync(new URL("../src/components/ComposerQueuedTray.tsx", import.meta.url), "utf8");
  assert.ok(queuedTraySrc.includes("onOpenInSideChat"));
  assert.ok(queuedTraySrc.includes("在侧边聊天中打开"));
  assert.ok(!queuedTraySrc.includes(">\n                          侧聊\n"), "non-official '侧聊' button text replaced with '在侧边聊天中打开'");
}

// ============================================================================
// 5. Shortcuts Registry: `open-side-chat`, `focus-main-chat` (`Alt+L`), `focus-side-chat`
// ============================================================================
{
  const makeEvt = (key, opts = {}) => ({
    key,
    code: "",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    isComposing: false,
    defaultPrevented: false,
    ...opts,
  });
  assert.equal(shortcutsMod.commandId("open-side-chat"), "openSideChat");
  assert.equal(shortcutsMod.commandId("focus-main-chat"), "focusMainChat");
  assert.equal(shortcutsMod.commandId("focus-side-chat"), "focusSideChat");
  assert.deepEqual(shortcutsMod.defaultBindings("focus-main-chat"), ["Alt+L"]);
  assert.deepEqual(shortcutsMod.defaultBindings("focus-side-chat"), []);
  assert.equal(shortcutsMod.matchShortcut(makeEvt("l", { altKey: true })), "focus-main-chat");
  assert.equal(shortcutsMod.matchShortcut(makeEvt("s", { ctrlKey: true, altKey: true })), "open-side-chat");
  assert.equal(
    shortcutsMod.matchShortcut(makeEvt("k", { altKey: true }), [
      { command: "focusSideChat", key: "Alt+K" },
    ]),
    "focus-side-chat"
  );
}

// ============================================================================
// 6. Phase 1C: Official Side-Chat Slash Gating & Main-Chat `/side` Reasons
// ============================================================================
{
  // 6a. `getSideSlashUnavailableReason` exact Official zh-CN reasons
  assert.equal(
    slashMod.getSideSlashUnavailableReason({ placement: "side", hasActiveThread: true }),
    "侧边聊天中无法使用 /side。请先返回主聊天"
  );
  assert.equal(
    slashMod.getSideSlashUnavailableReason({ variant: "home", hasActiveThread: false }),
    "/side 在当前聊天开始前不可用"
  );
  assert.equal(
    slashMod.getSideSlashUnavailableReason({
      variant: "thread",
      hasActiveThread: true,
      hasMaterializedTurns: false,
    }),
    "/side 在当前聊天开始前不可用"
  );
  assert.equal(
    slashMod.getSideSlashUnavailableReason({
      variant: "thread",
      hasActiveThread: true,
      isArchivedThread: true,
    }),
    "此处无法使用侧边聊天"
  );
  assert.equal(
    slashMod.getSideSlashUnavailableReason({
      variant: "thread",
      hasActiveThread: true,
      cloudActive: true,
    }),
    "此处无法使用侧边聊天"
  );
  assert.equal(
    slashMod.getSideSlashUnavailableReason({
      variant: "thread",
      hasActiveThread: true,
      hasMaterializedTurns: true,
    }),
    null
  );

  // 6b. Ephemeral side chat (`placement: "side"`, `sideChatPersistent: false`) hides /side, /pin, /review, /archive, /delete
  const ephemeralSideCmds = slashMod.getContextualSlashCommands({
    variant: "thread",
    hasActiveThread: true,
    hasProject: true,
    hasGitRepo: true,
    composerEmpty: true,
    placement: "side",
    sideChatPersistent: false,
  });
  for (const hiddenId of ["side", "pin", "review-mode", "archive", "delete"]) {
    assert.equal(
      ephemeralSideCmds.some((c) => c.id === hiddenId),
      false,
      `${hiddenId} must be hidden in ephemeral side chat`
    );
  }

  // 6c. Persistent side chat (`sideChatPersistent: true`) hides /side, /pin, /review, keeps /archive & /delete
  const persistentSideCmds = slashMod.getContextualSlashCommands({
    variant: "thread",
    hasActiveThread: true,
    hasProject: true,
    hasGitRepo: true,
    composerEmpty: true,
    placement: "side",
    sideChatPersistent: true,
  });
  for (const hiddenId of ["side", "pin", "review-mode"]) {
    assert.equal(persistentSideCmds.some((c) => c.id === hiddenId), false);
  }
  assert.ok(persistentSideCmds.some((c) => c.id === "archive"), "/archive available on persistent side chat");
  assert.ok(persistentSideCmds.some((c) => c.id === "delete"), "/delete available on persistent side chat");

  // 6d. Main chat 0-turn draft & archived thread disable `/side` with exact Official disabledReason
  const unmaterializedMain = slashMod.getContextualSlashCommands({
    variant: "thread",
    hasActiveThread: true,
    hasMaterializedTurns: false,
    composerEmpty: true,
  });
  const unmatSide = unmaterializedMain.find((c) => c.id === "side");
  assert.equal(unmatSide?.disabled, true);
  assert.equal(unmatSide?.disabledReason, "/side 在当前聊天开始前不可用");

  const archivedMain = slashMod.getContextualSlashCommands({
    variant: "thread",
    hasActiveThread: true,
    isArchivedThread: true,
    composerEmpty: true,
  });
  const archSide = archivedMain.find((c) => c.id === "side");
  assert.equal(archSide?.disabled, true);
  assert.equal(archSide?.disabledReason, "此处无法使用侧边聊天");

  // 6e. Controller enforcement (`executeSlashCommand`)
  const toasts = [];
  const openedPrompts = [];
  const deps = {
    callAppServer: async () => ({}),
    showToast: (msg) => toasts.push(msg),
    openSideChat: (p) => openedPrompts.push(p ?? ""),
  };
  const inSideRes = await slashCtrlMod.executeSlashCommand(
    "side",
    { threadId: "s1", workspaceRoot: "D:\\repo", hasGitRepo: true, isStreaming: false, planMode: false, placement: "side" },
    deps
  );
  assert.equal(inSideRes.ok, false);
  assert.equal(inSideRes.disabled, true);
  assert.equal(inSideRes.reason, "侧边聊天中无法使用 /side。请先返回主聊天");

  const ephemArchive = await slashCtrlMod.executeSlashCommand(
    "archive",
    { threadId: "s1", workspaceRoot: "D:\\repo", hasGitRepo: true, isStreaming: false, planMode: false, placement: "side", sideChatPersistent: false },
    deps
  );
  assert.equal(ephemArchive.ok, false);
  assert.equal(ephemArchive.disabled, true);

  const ephemDelete = await slashCtrlMod.executeSlashCommand(
    "delete",
    { threadId: "s1", workspaceRoot: "D:\\repo", hasGitRepo: true, isStreaming: false, planMode: false, placement: "side", sideChatPersistent: false },
    deps
  );
  assert.equal(ephemDelete.ok, false);
  assert.equal(ephemDelete.disabled, true);

  const sidePin = await slashCtrlMod.executeSlashCommand(
    "pin",
    { threadId: "s1", workspaceRoot: "D:\\repo", hasGitRepo: true, isStreaming: false, planMode: false, placement: "side" },
    deps
  );
  assert.equal(sidePin.ok, false);
  assert.equal(sidePin.disabled, true);

  const sideReview = await slashCtrlMod.executeSlashCommand(
    "review-mode",
    { threadId: "s1", workspaceRoot: "D:\\repo", hasGitRepo: true, isStreaming: false, planMode: false, placement: "side" },
    deps
  );
  assert.equal(sideReview.ok, false);
  assert.equal(sideReview.disabled, true);

  const zeroTurnSide = await slashCtrlMod.executeSlashCommand(
    "side",
    { threadId: "m0", workspaceRoot: "D:\\repo", hasGitRepo: true, isStreaming: false, planMode: false, hasMaterializedTurns: false },
    deps
  );
  assert.equal(zeroTurnSide.ok, false);
  assert.equal(zeroTurnSide.reason, "/side 在当前聊天开始前不可用");

  const archivedSide = await slashCtrlMod.executeSlashCommand(
    "side",
    { threadId: "m-arch", workspaceRoot: "D:\\repo", hasGitRepo: true, isStreaming: false, planMode: false, isArchivedThread: true },
    deps
  );
  assert.equal(archivedSide.ok, false);
  assert.equal(archivedSide.reason, "此处无法使用侧边聊天");

  const validSide = await slashCtrlMod.executeSlashCommand(
    "side",
    { threadId: "m1", workspaceRoot: "D:\\repo", hasGitRepo: true, isStreaming: false, planMode: false, hasMaterializedTurns: true },
    deps,
    { prompt: "帮我看下这个报错" }
  );
  assert.equal(validSide.ok, true);
  assert.deepEqual(openedPrompts, ["帮我看下这个报错"]);
}

// ============================================================================
// 7. Phase 2 Step 3: `src/App.tsx` End-to-End P13 Side Chat Integration
// ============================================================================
{
  const appSrc = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");

  // 7a. Zero invented-wheel remnants in App.tsx
  assert.equal(appSrc.includes("onInsertToMainChat"), false, "App.tsx must not wire invented onInsertToMainChat");
  assert.equal(appSrc.includes("sideChatPrompt"), false, "App.tsx must not retain legacy sideChatPrompt stub");
  assert.equal(
    appSrc.includes("请针对以下代码/内容进行深入分析"),
    false,
    "App.tsx must not prepend invented hardcoded analysis prompt on selection"
  );

  // 7b. Official protocol & lifecycle helpers wired
  for (const symbol of [
    "openSideChatSession",
    "listAttachedSideChats",
    "resumeSideChat",
    "unsubscribeSideChat",
    "renameSideChat",
    "archiveSideChat",
    "unarchiveSideChat",
    "deleteThreadWithAttachedSideChats",
    "applySideChatNotification",
    "aggregateParentSideChatRollup",
    "selectReusableSideChatTab",
    "getSideSlashUnavailableReason",
    "createSelectedTextAttachment",
  ]) {
    assert.ok(appSrc.includes(symbol), `App.tsx wires ${symbol}`);
  }

  // 7c. Notification isolation & server approval support
  assert.match(
    appSrc,
    /const sideMatch = findSideChatTabByThreadId\(sideChatStoreRef\.current, eventThreadId\);[\s\S]*?applySideChatNotification\([\s\S]*?return;/,
    "App.tsx isolates side-chat notifications via applySideChatNotification and returns early"
  );
  assert.match(
    appSrc,
    /submitServerResponse[\s\S]*?findSideChatTabByThreadId\(sideChatStoreRef\.current, reqTid\)/,
    "submitServerResponse permits approval responses for tracked side chats"
  );
  assert.match(
    appSrc,
    /sidechat=\(\[\^&\]\+\)/,
    "App.tsx restores #sidechat=<threadId> hash deep-link"
  );

  // 7d. Parent sidebar rollup (`49792#Ioto`/`#LATD`)
  assert.match(
    appSrc,
    /const sidebarThreadsWithSideChatRollup = useMemo[\s\S]*?aggregateParentSideChatRollup\(sideChatStore, thread\.id\)/,
    "App.tsx computes sidebar parent rollup via aggregateParentSideChatRollup"
  );
  assert.ok(
    appSrc.includes("threads={sidebarThreadsWithSideChatRollup}"),
    "CodexSidebar receives rolled-up sidebarThreadsWithSideChatRollup"
  );

  // 7e. Selection toolbar 2-button wiring + structured main composer chips
  assert.match(
    appSrc,
    /<TextSelectionToolbar[\s\S]*?allowAskInSideChat=\{canOpenSideChat\}[\s\S]*?handleAddMainSelectedText\(createSelectedTextAttachment\(text, \{ kind: "response" \}\)\)[\s\S]*?reuseExisting: true,[\s\S]*?forceNewTab: opts\?\.forceNewTab/,
    "TextSelectionToolbar wires structured 添加到对话 & reuse/Ctrl+Click 在侧边聊天中提问"
  );
  const toolbarMatch = appSrc.match(/<TextSelectionToolbar[\s\S]*?\/>/);
  assert.ok(toolbarMatch, "TextSelectionToolbar JSX found");
  assert.equal(toolbarMatch[0].includes("onCopy="), false, "TextSelectionToolbar does not pass invented onCopy");
  assert.ok(
    appSrc.includes("selectedTextAttachments={composerSelectedTextItems}"),
    "renderThreadComposer passes structured selectedTextAttachments single-identifier prop"
  );
  assert.ok(
    appSrc.includes("onRemoveSelectedTextAttachment={handleRemoveMainSelectedText}"),
    "renderThreadComposer passes onRemoveSelectedTextAttachment single-identifier prop"
  );

  // 7f. Inline `/side` rollback & atomic queued message transfer rollback
  assert.match(
    appSrc,
    /if \(inlineSlash\.kind === "side"\)[\s\S]*?sideChatUnavailableReasonRef\.current[\s\S]*?handleOpenSideChat\([\s\S]*?allowRollback: true[\s\S]*?if \(!opened\)/,
    "Inline /side checks sideChatUnavailableReason, submits via handleOpenSideChat, and rolls back on failure"
  );
  assert.match(
    appSrc,
    /const handleOpenQueuedInSideChat = useCallback[\s\S]*?"thread\/queue\/delete"[\s\S]*?handleOpenSideChat\(item\.text,[\s\S]*?autoSubmit: true,[\s\S]*?submittedInputs: clonedInputs[\s\S]*?"thread\/queue\/add"/,
    "Queued message transfer atomically removes from server queue and rolls back via thread/queue/add on failure"
  );
  assert.match(
    appSrc,
    /<ComposerQueuedTray[\s\S]*?canOpenSideChat=\{canOpenSideChat\}[\s\S]*?onOpenInSideChat=/,
    "ComposerQueuedTray receives canOpenSideChat and onOpenInSideChat"
  );

  // 7g. Cascade parent deletion & Official delete dialog copy
  assert.match(
    appSrc,
    /const handleDeleteThread = useCallback[\s\S]*?SIDE_CHAT_COPY\.deleteParentDialogDescription[\s\S]*?deleteThreadWithAttachedSideChats\(thread\.id\)[\s\S]*?if \(!cascade\.deletedParent\)/,
    "handleDeleteThread uses Official cascade delete copy and aborts parent removal on partial attached failure"
  );

  // 7h. Focus shortcuts (`open-side-chat`, `focus-main-chat`, `focus-side-chat`)
  assert.match(
    appSrc,
    /"open-side-chat":[\s\S]*?handleOpenSideChat\(\)/,
    "open-side-chat shortcut calls handleOpenSideChat"
  );
  assert.match(
    appSrc,
    /"focus-main-chat":\s*\(\)\s*=>\s*focusMainChatOrApproval\(\)/,
    "focus-main-chat shortcut wired to focusMainChatOrApproval"
  );
  assert.match(
    appSrc,
    /"focus-side-chat":\s*\(\)\s*=>\s*focusActiveSideChat\(\)/,
    "focus-side-chat shortcut wired to focusActiveSideChat"
  );

  // 7i. Multi-tab DiffDrawer & ThreadHeaderToolbar Summary wiring
  for (const prop of [
    "sideChatTabs={activeSideChatTabs}",
    "activeSideChatTabId={activeSideChatTabId}",
    "sideChatFocusToken={sideChatFocusToken}",
    "canOpenSideChat={canOpenSideChat}",
    "sideChatDisabledReason={sideChatUnavailableReason ?? undefined}",
    "onSelectSideChatTab={handleSelectSideChatTab}",
    "onCloseSideChatTab={handleCloseSideChatTab}",
    "onSendSideChatMessage={handleSendSideChatMessage}",
    "onInterruptSideChat={handleInterruptSideChat}",
    "onRetrySideChatOpen={handleRetrySideChatOpen}",
    "onRecreateSideChat={handleRecreateSideChat}",
    "onRenameSideChatTab={handleRenameSideChatTab}",
    "onArchiveSideChatTab={handleArchiveSideChatTab}",
    "onDeleteSideChatTab={handleDeleteSideChatTab}",
    "onRespondSideChatApproval=",
    "onRespondSideChatApprovalError=",
    "onOpenSideChatFile=",
    "sideChats={summarySideChats}",
    "onRetrySideChats=",
    "onOpenSideChatItem={handleOpenSummarySideChatItem}",
    "onArchiveSideChatItem=",
  ]) {
    assert.ok(appSrc.includes(prop), `App.tsx wires ${prop}`);
  }
}

console.log("P13 side chat protocol, selectedTextSerialization, zero-invented-wheel invariants, shortcuts, slash gating, and Phase 2 App.tsx integration verification passed");
