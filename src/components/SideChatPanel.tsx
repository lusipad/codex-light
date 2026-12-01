import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { callAppServer, tauriListen } from "../bridge";
import { copyTextToClipboard } from "../clipboard";
import { extractTextFromItem } from "../threadText";
import type { PendingServerRequest, TurnData, TurnItem } from "../types";
import {
  createSelectedTextAttachment,
  parseSelectedTextPrompt,
  serializeSelectedTextPrompt,
  summarizeSelectedTextPreview,
  type SelectedTextAttachment,
} from "../selectedTextSerialization";
import {
  applySideChatNotification,
  createEmptySideChatStore,
  openSideChatSession,
  SIDE_CHAT_COPY,
  sideChatTabIdForThread,
  upsertSideChatTab,
  type SideChatTabRecord,
  type SideChatTabStatus,
} from "../sideChatProtocol";
import { formatReasoningEffortLabelZh } from "../subagents";
import { ApprovalCenter } from "./ApprovalCenter";
import { CommandExecutionCard } from "./CommandExecutionCard";
import { FileChangeCard } from "./FileChangeCard";
import { GeneratedImageCard } from "./GeneratedImageCard";
import {
  ArchiveIcon,
  CloseIcon,
  CopyIcon,
  EllipsisIcon,
  PencilIcon,
  SideChatEmptyIcon,
  TrashIcon,
} from "./Icons";
import { MarkdownView } from "./MarkdownView";
import { McpCallCard } from "./McpCallCard";
import { PlanPanel } from "./PlanPanel";
import { TextSelectionToolbar } from "./TextSelectionToolbar";
import { ReasoningActivityBlock, ThreadActivityTimeline } from "./ThreadActivityTimeline";
import {
  shouldShowScrollToBottom,
  ThreadScrollToBottomButton,
} from "./ThreadScrollToBottomButton";
import { ToolCallCards, WebSearchActivityRow } from "./ToolCallCards";
import { UserMessageBubble } from "./UserMessageBubble";
import "./SideChatPanel.css";

export interface SideChatSendPayload {
  prompt: string;
  serializedText: string;
  selectedTextAttachments: SelectedTextAttachment[];
}

export interface SideChatPanelProps {
  /** Controlled Phase 2 tab record from App multi-tab side-chat store. */
  tab?: SideChatTabRecord | null;
  /** Parent main thread ID (used in standalone fallback mode or for recreate eligibility). */
  parentThreadId?: string | null;
  /** Inherited workspace CWD. */
  workspacePath?: string;
  /** Inherited session settings for standalone fork fallback (never hardcoded to `never`). */
  model?: string | null;
  reasoningEffort?: string | null;
  serviceTier?: string | null;
  approvalPolicy?: string | null;
  sandbox?: string | null;
  /** Whether recreating an expired ephemeral side chat from the parent thread is possible. */
  canRecreate?: boolean;
  /** Increment to imperatively focus the side-chat composer textarea. */
  focusToken?: number;
  /** Controlled lifecycle & messaging handlers (Phase 2). */
  onSend?: (payload: SideChatSendPayload) => void | Promise<void>;
  onInterrupt?: () => void | Promise<void>;
  onRetryOpen?: () => void | Promise<void>;
  onRecreate?: () => void | Promise<void>;
  onDraftChange?: (draft: string) => void;
  onAddSelectedText?: (attachment: SelectedTextAttachment) => void;
  onRemoveSelectedText?: (id: string) => void;
  onRename?: () => void;
  onArchive?: () => void;
  onDelete?: () => void;
  onOpenFile?: (path: string, line?: number, endLine?: number) => void;
  onRevealInExplorer?: (filePath: string) => void;
  onReadFileContents?: (filePath: string) => Promise<string | null>;
  onOpenExternalUrl?: (url: string) => void;
  onRespondApproval?: (id: any, result: any, generation: number) => void;
  onRespondApprovalError?: (id: any, message: string, generation: number) => void;
  /** Legacy / Phase 1 backward-compatible props (kept so DiffDrawer.tsx type-checks unchanged until Phase 2). */
  initialPrompt?: string;
  onClose?: () => void;
  onFocusMainChat?: () => void;
  /** @deprecated Official 26.1120 has NO "Insert into main chat" button; ignored by design. */
  onInsertToMainChat?: (content: string) => void;
}

function extractReasoningText(item: TurnItem): string {
  if (!item) return "";
  if (Array.isArray(item.summary) && item.summary.length > 0) {
    const sum = item.summary
      .map((v: any) => (typeof v === "string" ? v : v?.text || ""))
      .filter((v: string) => Boolean(v && v.trim()))
      .join("\n");
    if (sum.trim()) return sum;
  }
  const parts: string[] = [];
  const push = (v: any) => {
    if (typeof v === "string" && v.trim()) parts.push(v);
    else if (v && typeof v.text === "string" && v.text.trim()) parts.push(v.text);
  };
  if (typeof item.text === "string" && item.text.trim()) parts.push(item.text);
  if (Array.isArray(item.content)) item.content.forEach(push);
  if (Array.isArray(item.reasoningText)) item.reasoningText.forEach(push);
  else if (typeof item.reasoningText === "string" && item.reasoningText.trim()) {
    parts.push(item.reasoningText);
  }
  if (!parts.length) {
    const fallback = extractTextFromItem(item);
    return fallback ? fallback.trim() : "";
  }
  return Array.from(new Set(parts)).join("\n");
}

function isUserItem(item: TurnItem): boolean {
  return item.type === "userMessage" || item.type === "user";
}

function isAssistantItem(item: TurnItem): boolean {
  return (
    item.type === "agentMessage" ||
    item.type === "assistantMessage" ||
    item.type === "assistant"
  );
}

function isSideSlashInput(text: string): boolean {
  return /^\/side(?:\s|$)/i.test(text.trim());
}

/**
 * Official 26.1120.6357.0 `LocalConversationSideChatTab` (`728869` / `853771`):
 * - Zero custom sub-header (`headerRows: []`)
 * - Zero fake welcome bubble
 * - Zero invented insert-to-main button
 * - Zero raw `thread/start` with hardcoded approval bypass
 * - Full 5 states: Empty (`QJyU`), Optimistic Loading, Failed, Expired, Active Thread
 * - Reuses main thread output stream renderers + top-right floating `…` action cluster +
 *   streamlined side composer (`showUtilityBar: false`, `placement: "side"`).
 */
export const SideChatPanel: React.FC<SideChatPanelProps> = ({
  tab,
  parentThreadId,
  workspacePath,
  model,
  reasoningEffort,
  serviceTier,
  approvalPolicy,
  sandbox,
  canRecreate = true,
  focusToken = 0,
  onSend,
  onInterrupt,
  onRetryOpen,
  onRecreate,
  onDraftChange,
  onAddSelectedText,
  onRemoveSelectedText,
  onRename,
  onArchive,
  onDelete,
  onOpenFile,
  onRevealInExplorer,
  onReadFileContents,
  onOpenExternalUrl,
  onRespondApproval,
  onRespondApprovalError,
  initialPrompt = "",
  onClose,
}) => {
  const isControlled = Boolean(tab);

  // Standalone fallback state (used only when mounted directly without Phase 2 controlled `tab`)
  const [localStore, setLocalStore] = useState(createEmptySideChatStore);
  const [localDraft, setLocalDraft] = useState<string>("");
  const [localSelectedTexts, setLocalSelectedTexts] = useState<SelectedTextAttachment[]>([]);
  const [localStatus, setLocalStatus] = useState<SideChatTabStatus>("active");
  const [localThreadId, setLocalThreadId] = useState<string | null>(null);
  const [localPersistent, setLocalPersistent] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const [floatingMenuOpen, setFloatingMenuOpen] = useState(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const followRef = useRef(true);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const floatingMenuRef = useRef<HTMLDivElement>(null);
  const floatingTriggerRef = useRef<HTMLButtonElement>(null);
  const composingRef = useRef(false);
  const lastAppliedInitialPromptRef = useRef<string>("");
  const localThreadIdRef = useRef<string | null>(null);
  localThreadIdRef.current = localThreadId;

  const effectiveParentId = tab?.parentThreadId ?? parentThreadId ?? null;
  const standaloneRecord: SideChatTabRecord | null = useMemo(() => {
    if (isControlled || !effectiveParentId || !localThreadId) return null;
    const list = localStore.byParentId[effectiveParentId] ?? [];
    return list.find((entry) => entry.threadId === localThreadId) ?? null;
  }, [isControlled, effectiveParentId, localThreadId, localStore]);

  const status: SideChatTabStatus = tab?.status ?? localStatus;
  const threadId: string | null = tab?.threadId ?? localThreadId;
  const persistent: boolean = tab?.persistent ?? localPersistent;
  const turns: TurnData[] = tab?.turns ?? standaloneRecord?.turns ?? [];
  const isStreaming: boolean = tab?.isStreaming ?? standaloneRecord?.isStreaming ?? false;
  const errorMessage: string | null =
    tab?.errorMessage ?? tab?.latestTurnError ?? localError ?? standaloneRecord?.latestTurnError ?? null;
  const selectedTextAttachments: SelectedTextAttachment[] =
    tab?.selectedTextAttachments ?? localSelectedTexts;
  const draft: string = tab?.composerDraft ?? localDraft;
  const pendingRequests: PendingServerRequest[] = tab?.pendingRequests ?? [];
  const optimisticInitialPrompt = tab?.initialPrompt ?? (status === "loading" ? initialPrompt : null);

  // Sync legacy initialPrompt in standalone mode into draft without auto-sending
  useEffect(() => {
    if (isControlled) return;
    if (initialPrompt && initialPrompt !== lastAppliedInitialPromptRef.current) {
      lastAppliedInitialPromptRef.current = initialPrompt;
      setLocalDraft(initialPrompt);
      setTimeout(() => composerRef.current?.focus(), 0);
    }
  }, [isControlled, initialPrompt]);

  // Listen to app-server notifications in standalone fallback mode ONLY for our own forked `localThreadId`
  useEffect(() => {
    if (isControlled) return;
    let disposed = false;
    let unlisten: (() => void) | null = null;
    tauriListen<{ method: string; params?: any }>("app-server:notification", (payload) => {
      if (disposed || !payload?.method) return;
      const tid = localThreadIdRef.current;
      if (!tid) return;
      setLocalStore((prev) => {
        const res = applySideChatNotification(prev, payload, {
          activeParentThreadId: effectiveParentId,
          visibleTabId: sideChatTabIdForThread(tid),
          rightDrawerOpen: true,
        });
        return res.handled ? res.store : prev;
      });
    })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [isControlled, effectiveParentId]);

  // Focus composer when requested via focusToken or when transitioning into active state
  useEffect(() => {
    if (focusToken > 0 && status !== "expired" && status !== "failed") {
      composerRef.current?.focus();
    }
  }, [focusToken, status]);

  // Reset stick-to-bottom when switching to a different side-chat tab/thread
  useEffect(() => {
    followRef.current = true;
    setShowScrollToBottom(false);
  }, [tab?.tabId, threadId]);

  // Stick-to-bottom auto-scroll when turns update (never hijack user scroll-up)
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (followRef.current) {
      el.scrollTop = el.scrollHeight;
      setShowScrollToBottom(false);
    } else {
      const nextShow = shouldShowScrollToBottom({
        scrollHeight: el.scrollHeight,
        scrollTop: el.scrollTop,
        clientHeight: el.clientHeight,
      });
      setShowScrollToBottom((prev) => (prev === nextShow ? prev : nextShow));
    }
  }, [turns, isStreaming, pendingRequests.length]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    followRef.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 64;
    const nextShow = shouldShowScrollToBottom({
      scrollHeight: el.scrollHeight,
      scrollTop: el.scrollTop,
      clientHeight: el.clientHeight,
    });
    setShowScrollToBottom((prev) => (prev === nextShow ? prev : nextShow));
  }, []);

  const handleScrollToBottom = useCallback(() => {
    followRef.current = true;
    setShowScrollToBottom(false);
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  // Close floating menu on outside click / Escape
  useEffect(() => {
    if (!floatingMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (floatingMenuRef.current?.contains(target)) return;
      if (floatingTriggerRef.current?.contains(target)) return;
      setFloatingMenuOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setFloatingMenuOpen(false);
        floatingTriggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey, true);
    };
  }, [floatingMenuOpen]);

  const setDraftValue = useCallback(
    (next: string) => {
      setInlineNotice(null);
      if (onDraftChange) {
        onDraftChange(next);
      } else {
        setLocalDraft(next);
      }
    },
    [onDraftChange]
  );

  const handleAddSelectionToSideChat = useCallback(
    (text: string) => {
      const attachment = createSelectedTextAttachment(text, { kind: "response" });
      if (onAddSelectedText) {
        onAddSelectedText(attachment);
      } else {
        setLocalSelectedTexts((prev) => [...prev, attachment]);
      }
      composerRef.current?.focus();
    },
    [onAddSelectedText]
  );

  const handleRemoveSelectionChip = useCallback(
    (id: string) => {
      if (onRemoveSelectedText) {
        onRemoveSelectedText(id);
      } else {
        setLocalSelectedTexts((prev) => prev.filter((item) => item.id !== id));
      }
    },
    [onRemoveSelectedText]
  );

  const ensureStandaloneForkedThread = useCallback(async (): Promise<string> => {
    if (localThreadIdRef.current) return localThreadIdRef.current;
    if (!effectiveParentId) {
      throw new Error(SIDE_CHAT_COPY.parentContextUnavailable);
    }
    setLocalStatus("loading");
    setLocalError(null);
    const forked = await openSideChatSession({
      parentThreadId: effectiveParentId,
      cwd: workspacePath,
      model,
      reasoningEffort,
      serviceTier,
      approvalPolicy,
      sandbox,
      preferPersistent: true,
    });
    localThreadIdRef.current = forked.threadId;
    setLocalThreadId(forked.threadId);
    setLocalPersistent(forked.persistent);
    setLocalStatus("active");
    setLocalStore((prev) =>
      upsertSideChatTab(
        prev,
        {
          tabId: sideChatTabIdForThread(forked.threadId),
          parentThreadId: effectiveParentId,
          threadId: forked.threadId,
          status: "active",
          persistent: forked.persistent,
          index: 1,
          title: SIDE_CHAT_COPY.title,
          turns: [],
          activeTurnId: null,
          isStreaming: false,
          hasUnread: false,
          latestTurnStatus: null,
          latestTurnError: null,
          selectedTextAttachments: [],
          composerDraft: "",
          pendingRequests: [],
          createdAt: Date.now(),
        },
        { activate: true }
      )
    );
    return forked.threadId;
  }, [effectiveParentId, workspacePath, model, reasoningEffort, serviceTier, approvalPolicy, sandbox]);

  const handleSubmit = useCallback(async () => {
    const trimmed = draft.trim();
    if (!trimmed && selectedTextAttachments.length === 0) return;
    if (status === "loading" || status === "expired" || status === "failed") return;

    // Official `composer.sideSlashCommand.unavailableInSideChat`
    if (isSideSlashInput(trimmed)) {
      setInlineNotice(SIDE_CHAT_COPY.slashUnavailableInSideChat);
      return;
    }

    const serializedText = serializeSelectedTextPrompt(trimmed, selectedTextAttachments);
    const attachmentsCopy = [...selectedTextAttachments];
    followRef.current = true;
    setShowScrollToBottom(false);

    if (onSend) {
      setInlineNotice(null);
      await onSend({
        prompt: trimmed,
        serializedText,
        selectedTextAttachments: attachmentsCopy,
      });
      return;
    }

    // Standalone fallback path (uses real Official `thread/fork` + `thread/inject_items` — NEVER bare `thread/start`)
    if (!effectiveParentId) {
      setInlineNotice(SIDE_CHAT_COPY.parentContextUnavailable);
      return;
    }
    setLocalDraft("");
    setLocalSelectedTexts([]);
    setInlineNotice(null);

    try {
      const sideTid = await ensureStandaloneForkedThread();
      const optimisticTurnId = `turn-local-${Date.now()}`;
      setLocalStore((prev) =>
        applySideChatNotification(prev, {
          method: "turn/started",
          params: {
            threadId: sideTid,
            turn: {
              id: optimisticTurnId,
              status: "inProgress",
              items: [{ id: `user-${Date.now()}`, type: "userMessage", text: serializedText }],
            },
          },
        }).store
      );
      await callAppServer("turn/start", {
        threadId: sideTid,
        input: [{ type: "text", text: serializedText }],
        ...(workspacePath ? { cwd: workspacePath } : {}),
      });
    } catch (err: any) {
      setLocalDraft(trimmed);
      setLocalSelectedTexts(attachmentsCopy);
      setLocalError(err?.message || SIDE_CHAT_COPY.failedToOpen);
      if (!localThreadIdRef.current) {
        setLocalStatus("failed");
      } else {
        setInlineNotice(err?.message || SIDE_CHAT_COPY.openError);
      }
    }
  }, [
    draft,
    selectedTextAttachments,
    status,
    onSend,
    effectiveParentId,
    ensureStandaloneForkedThread,
    workspacePath,
  ]);

  const handleInterruptClick = useCallback(async () => {
    if (onInterrupt) {
      await onInterrupt();
      return;
    }
    const tid = localThreadIdRef.current;
    if (!tid) return;
    await callAppServer("turn/interrupt", { threadId: tid }).catch(() => {});
  }, [onInterrupt]);

  const handleCopyConversation = useCallback(async () => {
    const markdown = turns
      .map((t) =>
        t.items
          .map((item) => extractTextFromItem(item))
          .filter(Boolean)
          .join("\n\n")
      )
      .filter(Boolean)
      .join("\n\n---\n\n");
    if (markdown) {
      await copyTextToClipboard(markdown);
    }
    setFloatingMenuOpen(false);
  }, [turns]);

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (composingRef.current || e.nativeEvent.isComposing || e.keyCode === 229) {
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming) {
        void handleSubmit();
      }
    }
  };

  const renderTurnItem = useCallback(
    (item: TurnItem, index: number, turn: TurnData, turnIsStreaming: boolean) => {
      const turnStatus = turn.status;
      if (isAssistantItem(item)) {
        const text = extractTextFromItem(item);
        if (!text) return null;
        return (
          <div key={item.id ?? `assistant-${index}`} className="side-chat-assistant-message">
            <MarkdownView
              content={text}
              onOpenFile={onOpenFile}
              onRevealInExplorer={onRevealInExplorer}
              onReadFileContents={onReadFileContents}
              onOpenExternalUrl={onOpenExternalUrl}
            />
          </div>
        );
      }
      if (item.type === "reasoning" || item.type === "thought") {
        const reasoningText = extractReasoningText(item);
        const isLastItem = index === turn.items.length - 1;
        const itemIsThinking =
          turnIsStreaming &&
          (item.status === "inProgress" || item.status === "running" || isLastItem);
        if (!reasoningText.trim() && !itemIsThinking) return null;
        const itemDurationMs =
          typeof item.durationMs === "number" && Number.isFinite(item.durationMs)
            ? item.durationMs
            : typeof item.completedAt === "number" && typeof item.startedAt === "number"
              ? Math.max(0, item.completedAt - item.startedAt)
              : undefined;
        return (
          <ReasoningActivityBlock
            key={item.id ?? `reasoning-${index}`}
            text={reasoningText}
            isThinking={itemIsThinking}
            durationMs={itemDurationMs}
            renderContent={(content) => (
              <MarkdownView
                content={content}
                onOpenFile={onOpenFile}
                onRevealInExplorer={onRevealInExplorer}
                onReadFileContents={onReadFileContents}
                onOpenExternalUrl={onOpenExternalUrl}
              />
            )}
          />
        );
      }
      if (item.type === "webSearch" || item.type === "search") {
        return <WebSearchActivityRow key={item.id ?? `ws-${index}`} item={item} />;
      }
      if (item.type === "imageGeneration" || item.type === "imageView") {
        if (item.type === "imageView" && !item.result && (item.path || item.savedPath)) {
          const imgPath = item.path || item.savedPath || "";
          return (
            <button
              key={item.id ?? `img-${index}`}
              type="button"
              className="image-item-activity-row"
              onClick={() => {
                if (imgPath) onOpenFile?.(imgPath);
              }}
            >
              <span>已查看图片</span>
              <span className="mono ellipsis" title={imgPath}>
                {imgPath.split(/[/\\]/).pop() || ""}
              </span>
            </button>
          );
        }
        return (
          <GeneratedImageCard
            key={item.id ?? `img-${index}`}
            item={item}
            turnStatus={turnStatus}
            onOpenFile={(path) => onOpenFile?.(path)}
          />
        );
      }
      if (
        item.type === "commandExecution" ||
        item.type === "command" ||
        item.type === "execCommand" ||
        item.type === "toolCall"
      ) {
        return (
          <CommandExecutionCard
            key={item.id ?? `cmd-${index}`}
            item={item}
            turnStatus={turnStatus}
            onOpenFile={onOpenFile}
          />
        );
      }
      if (item.type === "fileChange" || item.type === "diff" || item.type === "file_change") {
        return (
          <FileChangeCard
            key={item.id ?? `fc-${index}`}
            item={item}
            cwd={workspacePath}
            turnStatus={turnStatus}
            onOpenFile={onOpenFile ?? (() => {})}
          />
        );
      }
      if (item.type === "plan" && Array.isArray((item as any).steps)) {
        return (
          <PlanPanel
            key={item.id ?? `plan-${index}`}
            steps={(item as any).steps}
            explanation={(item as any).explanation ?? null}
            isComplete={item.status === "completed"}
          />
        );
      }
      if (
        item.type === "mcpToolCall" ||
        item.type === "mcpCall" ||
        item.type === "mcp" ||
        item.type === "dynamicToolCall"
      ) {
        return <McpCallCard key={item.id ?? `mcp-${index}`} item={item} />;
      }
      return <ToolCallCards key={item.id ?? `tool-${index}`} items={[item]} />;
    },
    [onOpenFile, onRevealInExplorer, onReadFileContents, onOpenExternalUrl, workspacePath]
  );

  const renderUserBubbleWithSelections = (rawText: string, key: string) => {
    const parsed = parseSelectedTextPrompt(rawText);
    if (!parsed) {
      return (
        <div key={key} className="side-chat-user-row">
          <UserMessageBubble text={rawText} onOpenFile={onOpenFile} isStreaming={isStreaming} />
        </div>
      );
    }
    return (
      <div key={key} className="side-chat-user-row side-chat-user-row--with-selections">
        <div className="side-chat-user-selections" aria-label="引用选区">
          {parsed.selections.map((sel, idx) => {
            const label = typeof sel === "string" ? sel : sel.text || sel.path;
            return (
              <span key={idx} className="side-chat-user-selection-chip" title={label}>
                {summarizeSelectedTextPreview(label, 64)}
              </span>
            );
          })}
        </div>
        {parsed.request.trim().length > 0 && (
          <UserMessageBubble
            text={parsed.request}
            onOpenFile={onOpenFile}
            isStreaming={isStreaming}
          />
        )}
      </div>
    );
  };

  const hasTurns = turns.length > 0;
  const showFloatingActions = Boolean(threadId) && (status === "active" || (status === "expired" && hasTurns));
  const submitDisabled =
    status === "loading" ||
    status === "failed" ||
    status === "expired" ||
    (!draft.trim() && selectedTextAttachments.length === 0);

  return (
    <div
      className="side-chat-panel"
      data-testid="side-chat-panel"
      data-side-chat-status={status}
      data-side-chat-persistent={persistent ? "true" : "false"}
      data-side-chat-thread-id={threadId ?? ""}
    >
      {/* Official `headerRows: []`: NO custom sub-header bar. Only top-right transparent floating actions (`vAII`/`GHTa`). */}
      {showFloatingActions && (
        <div
          className="side-chat-floating-actions"
          data-thread-floating-chat-actions="true"
        >
          <button
            ref={floatingTriggerRef}
            type="button"
            className="side-chat-floating-btn"
            aria-label="更多操作"
            title="更多操作"
            aria-haspopup="menu"
            aria-expanded={floatingMenuOpen}
            onClick={() => setFloatingMenuOpen((prev) => !prev)}
          >
            <EllipsisIcon size={15} />
          </button>

          {floatingMenuOpen && (
            <div
              ref={floatingMenuRef}
              className="side-chat-floating-menu"
              role="menu"
              aria-label="侧边聊天操作"
            >
              {hasTurns && (
                <button
                  type="button"
                  role="menuitem"
                  className="side-chat-floating-menu-item"
                  onClick={() => void handleCopyConversation()}
                >
                  <CopyIcon size={14} />
                  <span>复制对话</span>
                </button>
              )}

              {persistent && onRename && (
                <button
                  type="button"
                  role="menuitem"
                  className="side-chat-floating-menu-item"
                  onClick={() => {
                    setFloatingMenuOpen(false);
                    onRename();
                  }}
                >
                  <PencilIcon size={14} />
                  <span>重命名</span>
                </button>
              )}

              {persistent && (onArchive || onDelete) && (
                <div className="side-chat-floating-menu-sep" role="separator" />
              )}

              {persistent && onArchive && (
                <button
                  type="button"
                  role="menuitem"
                  className="side-chat-floating-menu-item"
                  onClick={() => {
                    setFloatingMenuOpen(false);
                    onArchive();
                  }}
                >
                  <ArchiveIcon size={14} />
                  <span>归档</span>
                </button>
              )}

              {persistent && onDelete && (
                <button
                  type="button"
                  role="menuitem"
                  className="side-chat-floating-menu-item side-chat-floating-menu-item--danger"
                  onClick={() => {
                    setFloatingMenuOpen(false);
                    onDelete();
                  }}
                >
                  <TrashIcon size={14} />
                  <span>删除</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main scroll area */}
      <div className="side-chat-scroll" ref={scrollContainerRef} onScroll={handleScroll}>
        {/* State 1: Failed */}
        {status === "failed" && !hasTurns && (
          <div className="side-chat-centered-state" data-testid="side-chat-failed-state">
            <SideChatEmptyIcon size={20} className="side-chat-state-icon" />
            <h3 className="side-chat-state-title">{SIDE_CHAT_COPY.failedToOpen}</h3>
            {errorMessage && errorMessage !== SIDE_CHAT_COPY.failedToOpen && (
              <p className="side-chat-state-desc">{errorMessage}</p>
            )}
            <div className="side-chat-state-actions">
              {onRetryOpen && (
                <button
                  type="button"
                  className="side-chat-action-btn side-chat-action-btn--primary"
                  onClick={() => void onRetryOpen()}
                >
                  重试
                </button>
              )}
              {onClose && (
                <button
                  type="button"
                  className="side-chat-action-btn"
                  onClick={onClose}
                >
                  关闭
                </button>
              )}
            </div>
          </div>
        )}

        {/* State 2: Expired without cached turns */}
        {status === "expired" && !hasTurns && (
          <div className="side-chat-centered-state" data-testid="side-chat-expired-state">
            <SideChatEmptyIcon size={20} className="side-chat-state-icon" />
            <h3 className="side-chat-state-title">{SIDE_CHAT_COPY.expiredTitle}</h3>
            <p className="side-chat-state-desc">
              {canRecreate
                ? SIDE_CHAT_COPY.expiredDescription
                : SIDE_CHAT_COPY.expiredUnavailableDescription}
            </p>
            {canRecreate && onRecreate && (
              <div className="side-chat-state-actions">
                <button
                  type="button"
                  className="side-chat-action-btn side-chat-action-btn--primary"
                  onClick={() => void onRecreate()}
                >
                  {SIDE_CHAT_COPY.expiredAction}
                </button>
              </div>
            )}
          </div>
        )}

        {/* State 3: Empty (active or loading without initial prompt) */}
        {(status === "active" || status === "loading") && !hasTurns && !optimisticInitialPrompt && (
          <div className="side-chat-centered-state" data-testid="side-chat-empty-state">
            <SideChatEmptyIcon size={20} className="side-chat-state-icon" />
            <h3 className="side-chat-state-title">{SIDE_CHAT_COPY.emptyTitle}</h3>
            <p className="side-chat-state-desc">{SIDE_CHAT_COPY.emptyDescription}</p>
          </div>
        )}

        {/* State 4: Optimistic loading WITH initial prompt (e.g. /side <prompt> or queued transfer) */}
        {status === "loading" && !hasTurns && optimisticInitialPrompt && (
          <div className="side-chat-stream" data-testid="side-chat-loading-stream">
            {renderUserBubbleWithSelections(optimisticInitialPrompt, "optimistic-initial-prompt")}
            <div className="side-chat-loading-indicator" role="status" aria-live="polite">
              <span className="side-chat-spinner" aria-hidden="true" />
              <span>正在发起侧边聊天…</span>
            </div>
          </div>
        )}

        {/* State 5: Active thread (or expired with cached turns kept read-only) */}
        {hasTurns && (
          <div className="side-chat-stream" data-testid="side-chat-stream">
            {turns.map((turn, turnIndex) => {
              const userItems = turn.items.filter(isUserItem);
              const turnIsStreaming =
                isStreaming && turnIndex === turns.length - 1 && turn.status !== "completed";
              return (
                <div key={turn.id || `turn-${turnIndex}`} className="side-chat-turn">
                  {userItems.map((uItem, uIdx) =>
                    renderUserBubbleWithSelections(
                      extractTextFromItem(uItem),
                      uItem.id ?? `user-${turnIndex}-${uIdx}`
                    )
                  )}
                  <ThreadActivityTimeline
                    turn={turn}
                    isStreaming={turnIsStreaming}
                    renderItem={(item, idx) => renderTurnItem(item, idx, turn, turnIsStreaming)}
                  />
                  {turn.error && (
                    <div className="side-chat-turn-error" role="alert">
                      {typeof turn.error === "string"
                        ? turn.error
                        : turn.error?.message || "请求失败"}
                    </div>
                  )}
                </div>
              );
            })}
            {isStreaming && (
              <div className="side-chat-loading-indicator" role="status" aria-live="polite">
                <span className="side-chat-spinner" aria-hidden="true" />
              </div>
            )}
          </div>
        )}

        {/* Inside side chat, selection overlay ONLY shows `添加到对话` (`allowAskInSideChat={false}`). */}
        <TextSelectionToolbar
          containerRef={scrollContainerRef}
          onAddToChat={handleAddSelectionToSideChat}
          allowAskInSideChat={false}
        />
      </div>

      {/* Floating scroll-to-bottom pill above composer/approvals */}
      {hasTurns && (
        <div className="side-chat-scroll-to-bottom-anchor">
          <ThreadScrollToBottomButton
            visible={showScrollToBottom}
            isWorking={isStreaming}
            bottomOffsetPx={12}
            onClick={handleScrollToBottom}
          />
        </div>
      )}

      {/* Docked approvals specific to this side chat thread */}
      {pendingRequests.length > 0 && onRespondApproval && onRespondApprovalError && (
        <div className="side-chat-approvals-dock">
          <ApprovalCenter
            requests={pendingRequests}
            onRespond={onRespondApproval}
            onRespondError={onRespondApprovalError}
            onInterruptTurn={handleInterruptClick}
            docked
          />
        </div>
      )}

      {/* Footer: Expired banner (when cached turns exist) OR streamlined Side Composer (showUtilityBar: false) */}
      {status === "expired" && hasTurns ? (
        <div className="side-chat-expired-footer" data-testid="side-chat-expired-footer">
          <div className="side-chat-expired-footer-text">
            <strong>{SIDE_CHAT_COPY.expiredTitle}</strong>
            <span>
              {canRecreate
                ? SIDE_CHAT_COPY.expiredDescription
                : SIDE_CHAT_COPY.expiredUnavailableDescription}
            </span>
          </div>
          {canRecreate && onRecreate && (
            <button
              type="button"
              className="side-chat-action-btn side-chat-action-btn--primary"
              onClick={() => void onRecreate()}
            >
              {SIDE_CHAT_COPY.expiredAction}
            </button>
          )}
        </div>
      ) : status !== "expired" ? (
        <div
          className="side-chat-composer-wrap"
          data-composer-placement="side"
          data-show-utility-bar="false"
        >
          {inlineNotice && (
            <div className="side-chat-inline-notice" role="alert">
              <span>{inlineNotice}</span>
              <button
                type="button"
                className="side-chat-inline-notice-close"
                aria-label="关闭提示"
                onClick={() => setInlineNotice(null)}
              >
                <CloseIcon size={12} />
              </button>
            </div>
          )}

          <div className="side-chat-composer-surface">
            {selectedTextAttachments.length > 0 && (
              <div
                className="side-chat-selection-chips"
                data-testid="side-chat-selection-chips"
                aria-label="已附加的选中文本"
              >
                {selectedTextAttachments.map((att) => (
                  <span key={att.id} className="side-chat-selection-chip" title={att.text}>
                    <span className="side-chat-selection-chip-text">
                      {summarizeSelectedTextPreview(att.text, 56)}
                    </span>
                    <button
                      type="button"
                      className="side-chat-selection-chip-remove"
                      aria-label="移除选中文本"
                      onClick={() => handleRemoveSelectionChip(att.id)}
                    >
                      <CloseIcon size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <textarea
              ref={composerRef}
              className="side-chat-textarea"
              placeholder="继续提问…"
              value={draft}
              onChange={(e) => setDraftValue(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              onCompositionStart={() => {
                composingRef.current = true;
              }}
              onCompositionEnd={() => {
                composingRef.current = false;
              }}
              rows={2}
              disabled={status === "failed"}
              aria-label="侧边聊天输入框"
            />

            <div className="side-chat-composer-footer">
              <div className="side-chat-composer-meta">
                {model && <span className="side-chat-model-indicator">{model}</span>}
                {reasoningEffort && (
                  <span className="side-chat-effort-indicator">
                    {formatReasoningEffortLabelZh(reasoningEffort) ?? reasoningEffort}
                  </span>
                )}
              </div>

              <div className="side-chat-composer-actions">
                {isStreaming ? (
                  <button
                    type="button"
                    className="side-chat-stop-btn"
                    onClick={() => void handleInterruptClick()}
                    aria-label="停止"
                    title="停止"
                  >
                    <span className="side-chat-stop-square" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="side-chat-send-btn"
                    onClick={() => void handleSubmit()}
                    disabled={submitDisabled}
                    aria-label="发送消息"
                    title="发送消息 (Enter)"
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M8 12.5V3.5M8 3.5L4 7.5M8 3.5L12 7.5"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
