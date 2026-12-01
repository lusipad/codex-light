import React, { useEffect, useMemo, useRef, useState } from "react";
import type { PendingServerRequest, TurnData, TurnItem } from "../types";
import {
  CLOSED_SUBAGENT_ERROR_MESSAGE,
  extractObjectiveSnippet,
  formatReasoningEffortLabelZh,
  formatSubagentElapsed,
  formatSubagentRelativeTime,
  sortSubagentRowsByRecency,
  type SubagentRow,
  type SubagentThreadRecord,
} from "../subagents";
import { extractTextFromItem } from "../threadText";
import { SubagentAvatar } from "./SubagentAvatar";
import { ApprovalCenter } from "./ApprovalCenter";
import type { RequestResponseState } from "../approvalRequests";
import { CommandExecutionCard } from "./CommandExecutionCard";
import { FileChangeCard } from "./FileChangeCard";
import { MarkdownView } from "./MarkdownView";
import { McpCallCard } from "./McpCallCard";
import { PlanPanel } from "./PlanPanel";
import { ReasoningActivityBlock } from "./ThreadActivityTimeline";
import { ToolCallCards, WebSearchActivityRow } from "./ToolCallCards";
import {
  MultiAgentActionItem,
  SubagentActivityRow,
  type SubagentLookupMap,
} from "./SubagentActivityItems";
import "./SubagentsPanel.css";

/* ==========================================================================
   Official 26.1120 Right-Side Subagents Panel & Background Agent Tab View
   Mirrors chunks 268819 (JNYD / bw7M) and 728869 (UVLr.sS).
   ========================================================================== */

const ACTIVE_PAGE_LIMIT = 4;
const DONE_PAGE_LIMIT = 10;

export interface BackgroundAgentTranscriptViewProps {
  conversationId: string;
  displayName: string;
  record?: SubagentThreadRecord | null;
  row?: SubagentRow | null;
  canInteract: boolean;
  isClosed?: boolean;
  isLoading?: boolean;
  pendingRequests?: PendingServerRequest[];
  responseStates?: Record<string, RequestResponseState>;
  subagentLookup?: SubagentLookupMap;
  onRespondServerRequest?: (id: any, result: any, generation: number) => void;
  onRespondServerRequestError?: (id: any, message: string, generation: number) => void;
  onSendMessage?: (threadId: string, text: string) => void | Promise<void>;
  onInterrupt?: (threadId: string) => void | Promise<void>;
  onOpenFile?: (filePath: string, line?: number) => void;
  onOpenSubagent?: (threadId: string, displayName?: string) => void;
  onOpenInMainView?: (threadId: string) => void;
  showStandaloneHeader?: boolean;
}

export interface SubagentsPanelProps {
  subagents: ReadonlyArray<SubagentRow>;
  selectedConversationId: string | null;
  selectedDisplayName?: string | null;
  selectedRecord?: SubagentThreadRecord | null;
  isLoadingDetail?: boolean;
  pendingRequests?: PendingServerRequest[];
  responseStates?: Record<string, RequestResponseState>;
  subagentLookup?: SubagentLookupMap;
  onSelect: (conversationId: string | null, displayName?: string | null) => void;
  onRespondServerRequest?: (id: any, result: any, generation: number) => void;
  onRespondServerRequestError?: (id: any, message: string, generation: number) => void;
  onSendMessage?: (threadId: string, text: string) => void | Promise<void>;
  onInterrupt?: (threadId: string) => void | Promise<void>;
  onOpenFile?: (filePath: string, line?: number) => void;
  onOpenInMainView?: (threadId: string) => void;
}

function BackArrowSvg() {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

function formatModelAndReasoning(
  model: string | null | undefined,
  reasoningEffort: string | null | undefined
): string | null {
  const cleanModel = model?.trim();
  if (!cleanModel) return null;
  const effortZh = formatReasoningEffortLabelZh(reasoningEffort);
  return effortZh ? `${cleanModel} · ${effortZh}` : cleanModel;
}

function LiveElapsedTimer({ startedAtMs }: { startedAtMs: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="subagents-row-elapsed">{formatSubagentElapsed(now - startedAtMs)}</span>;
}

function isImeEvent(e: React.KeyboardEvent): boolean {
  return Boolean(
    e.nativeEvent?.isComposing ||
      (e as unknown as { isComposing?: boolean }).isComposing ||
      e.keyCode === 229
  );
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

function renderChildTurnItem(
  item: TurnItem,
  index: number,
  turn: TurnData,
  props: {
    cwd?: string | null;
    subagentLookup?: SubagentLookupMap;
    onOpenFile?: (filePath: string, line?: number) => void;
    onOpenSubagent?: (threadId: string, displayName?: string) => void;
  }
): React.ReactNode {
  const key = item.id || `${turn.id}-${index}`;
  switch (item.type) {
    case "userMessage":
    case "user": {
      const text = extractTextFromItem(item).trim();
      if (!text) return null;
      return (
        <div key={key} className="bg-agent-user-bubble">
          {text}
        </div>
      );
    }
    case "reasoning":
    case "thought": {
      const text = extractReasoningText(item);
      const turnRunning = turn.status === "inProgress" || turn.status === "running";
      const isThinking =
        turnRunning &&
        (item.status === "inProgress" || item.status === "running" || index === turn.items.length - 1);
      if (!text.trim() && !isThinking) return null;
      const durationMs =
        typeof item.durationMs === "number" && Number.isFinite(item.durationMs)
          ? item.durationMs
          : typeof item.completedAt === "number" && typeof item.startedAt === "number"
            ? Math.max(0, item.completedAt - item.startedAt)
            : undefined;
      return (
        <ReasoningActivityBlock
          key={key}
          text={text}
          isThinking={isThinking}
          durationMs={durationMs}
          renderContent={(content) => <MarkdownView content={content} onOpenFile={props.onOpenFile} />}
        />
      );
    }
    case "commandExecution":
    case "command":
    case "execCommand":
    case "toolCall":
      return (
        <CommandExecutionCard
          key={key}
          item={item}
          turnStatus={turn.status}
          onOpenFile={props.onOpenFile ? (p) => props.onOpenFile?.(p) : undefined}
        />
      );
    case "fileChange":
    case "diff":
    case "file_change":
      return (
        <FileChangeCard
          key={key}
          item={item}
          turnStatus={turn.status}
          cwd={item.cwd || props.cwd || undefined}
          onOpenFile={(p, line) => {
            props.onOpenFile?.(p, line);
          }}
        />
      );
    case "mcpToolCall":
    case "mcpCall":
    case "mcp":
      return <McpCallCard key={key} item={item} />;
    case "webSearch":
    case "search":
      return WebSearchActivityRow ? <WebSearchActivityRow key={key} item={item} /> : null;
    case "plan":
      if (Array.isArray((item as any).steps)) {
        return (
          <PlanPanel
            key={key}
            steps={(item as any).steps}
            explanation={(item as any).explanation ?? null}
            isComplete={item.status === "completed"}
          />
        );
      }
      {
        const text = extractTextFromItem(item).trim();
        if (!text) return null;
        return (
          <div key={key} className="bg-agent-assistant-msg">
            <MarkdownView content={text} onOpenFile={props.onOpenFile} />
          </div>
        );
      }
    case "collabAgentToolCall":
      return (
        <MultiAgentActionItem
          key={key}
          item={item}
          subagentLookup={props.subagentLookup}
          onOpenSubagent={props.onOpenSubagent}
        />
      );
    case "subAgentActivity":
      return (
        <SubagentActivityRow
          key={key}
          item={item}
          subagentLookup={props.subagentLookup}
          onOpenSubagent={props.onOpenSubagent}
        />
      );
    case "dynamicToolCall":
    case "functionCallOutput":
      return (
        <ToolCallCards
          key={key}
          items={[item]}
          subagentLookup={props.subagentLookup}
          onOpenSubagent={props.onOpenSubagent}
        />
      );
    case "agentMessage":
    case "assistantMessage":
    case "assistant":
    default: {
      const text = extractTextFromItem(item).trim();
      if (!text) return null;
      return (
        <div key={key} className="bg-agent-assistant-msg">
          <MarkdownView content={text} onOpenFile={props.onOpenFile} />
        </div>
      );
    }
  }
}

export const BackgroundAgentTranscriptView: React.FC<BackgroundAgentTranscriptViewProps> = ({
  conversationId,
  displayName,
  record,
  row,
  canInteract,
  isClosed = false,
  isLoading = false,
  pendingRequests = [],
  responseStates,
  subagentLookup,
  onRespondServerRequest,
  onRespondServerRequestError,
  onSendMessage,
  onInterrupt,
  onOpenFile,
  onOpenSubagent,
  onOpenInMainView,
  showStandaloneHeader = false,
}) => {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const followRef = useRef(true);

  const turns = record?.turns ?? [];
  const isRunning =
    row?.status === "active" ||
    record?.status?.type === "active" ||
    turns.some((t) => t.status === "inProgress" || t.status === "running");
  const modelMeta = formatModelAndReasoning(
    record?.model ?? row?.model ?? row?.spawnModel,
    record?.reasoningEffort ?? row?.reasoningEffort
  );
  const closedState = isClosed || row?.isClosed === true;

  useEffect(() => {
    followRef.current = true;
  }, [conversationId]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (el && followRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [turns, isRunning, pendingRequests.length]);

  const handleSubmit = async () => {
    const trimmed = draft.trim();
    if (!trimmed || !canInteract || sending) return;
    if (closedState) {
      setSendError(CLOSED_SUBAGENT_ERROR_MESSAGE);
      return;
    }
    if (!onSendMessage) return;
    followRef.current = true;
    setSending(true);
    setSendError(null);
    try {
      await onSendMessage(conversationId, trimmed);
      setDraft("");
    } catch (error) {
      const msg = String(error ?? "");
      setSendError(
        msg.includes("closed_agent_send_failed") ? CLOSED_SUBAGENT_ERROR_MESSAGE : msg
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="bg-agent-view"
      data-testid="background-agent-transcript-view"
      data-conversation-id={conversationId}
      data-can-interact={canInteract ? "true" : "false"}
      data-closed={closedState ? "true" : "false"}
    >
      {showStandaloneHeader && (
        <div className="bg-agent-standalone-header">
          <SubagentAvatar seed={conversationId} size={24} />
          <div className="bg-agent-standalone-meta">
            <span className="bg-agent-standalone-name">{displayName || "后台智能体"}</span>
            {modelMeta && <span className="bg-agent-standalone-model">{modelMeta}</span>}
          </div>
          {onOpenInMainView && (
            <button
              type="button"
              className="bg-agent-open-main-btn"
              onClick={() => onOpenInMainView(conversationId)}
            >
              在主视图打开
            </button>
          )}
        </div>
      )}

      <div
        className="bg-agent-transcript-scroll"
        ref={scrollContainerRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          followRef.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 64;
        }}
      >
        {isLoading && turns.length === 0 ? (
          <div className="bg-agent-empty-state" role="status">
            正在加载子智能体记录…
          </div>
        ) : turns.length === 0 ? (
          <div className="bg-agent-empty-state">
            {isRunning ? "子智能体正在启动…" : "暂无消息"}
          </div>
        ) : (
          <div className="bg-agent-turns">
            {turns.map((turn) => (
              <div key={turn.id} className="bg-agent-turn">
                {turn.items.map((item, idx) =>
                  renderChildTurnItem(item, idx, turn, {
                    cwd: record?.cwd,
                    subagentLookup,
                    onOpenFile,
                    onOpenSubagent,
                  })
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {pendingRequests.length > 0 && onRespondServerRequest && onRespondServerRequestError && (
        <div className="bg-agent-approvals-dock">
          <ApprovalCenter
            requests={pendingRequests}
            responseStates={responseStates}
            onRespond={onRespondServerRequest}
            onRespondError={onRespondServerRequestError}
            onInterruptTurn={onInterrupt ? () => void onInterrupt(conversationId) : undefined}
            actorName={displayName || "智能体"}
            actorThreadId={conversationId}
            docked
          />
        </div>
      )}

      {canInteract ? (
        <div className="bg-agent-composer-dock">
          {(closedState || sendError) && (
            <div className="bg-agent-closed-banner" role="alert">
              {closedState ? CLOSED_SUBAGENT_ERROR_MESSAGE : sendError}
            </div>
          )}
          <div className="bg-agent-composer-box">
            <textarea
              className="bg-agent-composer-input"
              rows={2}
              value={draft}
              disabled={closedState || sending}
              placeholder={
                closedState
                  ? CLOSED_SUBAGENT_ERROR_MESSAGE
                  : isRunning
                    ? `引导 ${displayName || "子智能体"}…`
                    : `向 ${displayName || "子智能体"} 发送追问…`
              }
              onChange={(e) => {
                setDraft(e.target.value);
                if (sendError) setSendError(null);
              }}
              onKeyDown={(e) => {
                if (isImeEvent(e)) return;
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
            />
            <div className="bg-agent-composer-actions">
              {isRunning && onInterrupt && !closedState && (
                <button
                  type="button"
                  className="bg-agent-stop-btn"
                  onClick={() => {
                    void onInterrupt(conversationId);
                  }}
                >
                  停止
                </button>
              )}
              <button
                type="button"
                className="bg-agent-send-btn"
                disabled={closedState || sending || draft.trim().length === 0}
                onClick={() => {
                  void handleSubmit();
                }}
              >
                发送
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-agent-readonly-footer" data-testid="bg-agent-readonly-footer">
          只读视图 · 该子智能体由父代理自动托管
        </div>
      )}
    </div>
  );
};

export const SubagentsPanel: React.FC<SubagentsPanelProps> = ({
  subagents,
  selectedConversationId,
  selectedDisplayName,
  selectedRecord,
  isLoadingDetail = false,
  pendingRequests = [],
  responseStates,
  subagentLookup,
  onSelect,
  onRespondServerRequest,
  onRespondServerRequestError,
  onSendMessage,
  onInterrupt,
  onOpenFile,
  onOpenInMainView,
}) => {
  const [activeLimit, setActiveLimit] = useState(ACTIVE_PAGE_LIMIT);
  const [doneLimit, setDoneLimit] = useState(DONE_PAGE_LIMIT);

  const sorted = useMemo(() => sortSubagentRowsByRecency(subagents), [subagents]);
  const activeRows = useMemo(() => sorted.filter((r) => r.status !== "done"), [sorted]);
  const doneRows = useMemo(() => sorted.filter((r) => r.status === "done"), [sorted]);
  const waitingCount = useMemo(
    () => activeRows.filter((r) => r.status === "waiting").length,
    [activeRows]
  );

  // Drill-down detail view (Official 268819 JNYD + bw7M.R)
  if (selectedConversationId) {
    const selectedRow =
      sorted.find((r) => r.conversationId === selectedConversationId) ?? null;
    const displayName =
      selectedRow?.displayName || selectedDisplayName || selectedRecord?.agentNickname || "后台智能体";
    const modelMeta = formatModelAndReasoning(
      selectedRecord?.model ?? selectedRow?.model ?? selectedRow?.spawnModel,
      selectedRecord?.reasoningEffort ?? selectedRow?.reasoningEffort
    );

    return (
      <div className="subagents-panel subagents-panel--detail" data-testid="subagents-panel-detail">
        <div className="subagents-detail-header">
          <button
            type="button"
            className="subagents-detail-back-btn"
            aria-label="返回子代理列表"
            title="返回子代理列表"
            onClick={() => onSelect(null, null)}
          >
            <BackArrowSvg />
          </button>
          <SubagentAvatar seed={selectedConversationId} size={24} />
          <span className="subagents-detail-title">{displayName}</span>
          {modelMeta && <span className="subagents-detail-model">{modelMeta}</span>}
          {onOpenInMainView && (
            <button
              type="button"
              className="bg-agent-open-main-btn"
              onClick={() => onOpenInMainView(selectedConversationId)}
            >
              主视图
            </button>
          )}
        </div>

        <BackgroundAgentTranscriptView
          conversationId={selectedConversationId}
          displayName={displayName}
          record={selectedRecord}
          row={selectedRow}
          canInteract={selectedRow?.canInteract === true}
          isClosed={selectedRow?.isClosed === true}
          isLoading={isLoadingDetail}
          pendingRequests={pendingRequests}
          responseStates={responseStates}
          subagentLookup={subagentLookup}
          onRespondServerRequest={onRespondServerRequest}
          onRespondServerRequestError={onRespondServerRequestError}
          onSendMessage={onSendMessage}
          onInterrupt={onInterrupt}
          onOpenFile={onOpenFile}
          onOpenSubagent={(id, name) => onSelect(id, name ?? null)}
        />
      </div>
    );
  }

  const renderRow = (row: SubagentRow) => {
    const preview =
      extractObjectiveSnippet(row.objective, 60) ??
      row.statusSummary ??
      (row.status === "done" ? null : "处理中");
    const doneTimestamp = row.lastAssistantMessageAtMs ?? row.recencyAtMs;

    return (
      <button
        key={row.conversationId}
        type="button"
        className="subagents-overview-row"
        data-testid="subagents-panel-row"
        onClick={() => onSelect(row.conversationId, row.displayName)}
      >
        <SubagentAvatar seed={row.conversationId} size={24} />
        <span className="subagents-overview-row-body">
          <span className="subagents-overview-row-top">
            <span className="subagents-overview-row-name">{row.displayName}</span>
            <span className="subagents-overview-row-trailing">
              {row.status === "waiting" && (
                <span className="subagents-overview-waiting-tag">等待中</span>
              )}
              {row.status !== "done" && row.startedAtMs != null && (
                <LiveElapsedTimer startedAtMs={row.startedAtMs} />
              )}
              {row.status === "done" && doneTimestamp != null && (
                <time dateTime={new Date(doneTimestamp).toISOString()}>
                  {formatSubagentRelativeTime(doneTimestamp)}
                </time>
              )}
            </span>
          </span>
          {preview && <span className="subagents-overview-row-preview">{preview}</span>}
        </span>
      </button>
    );
  };

  const visibleActive = activeRows.slice(0, activeLimit);
  const visibleDone = doneRows.slice(0, doneLimit);

  return (
    <div className="subagents-panel subagents-panel--overview" data-testid="subagents-panel-overview">
      <div className="subagents-panel-scroll">
        <div className="subagents-panel-inner">
          <section className="subagents-section" data-section="active">
            <h2 className="subagents-section-heading">
              <span className="subagents-section-title">已开启 · {activeRows.length}</span>
              {waitingCount > 0 && (
                <span className="subagents-section-trailing">{waitingCount} 个等待中</span>
              )}
            </h2>
            {activeRows.length === 0 ? (
              <div className="subagents-section-empty">没有已开启的子代理</div>
            ) : (
              <>
                <div className="subagents-section-list">{visibleActive.map(renderRow)}</div>
                {activeRows.length > activeLimit && (
                  <button
                    type="button"
                    className="subagents-pagination-btn"
                    onClick={() => setActiveLimit(activeRows.length)}
                  >
                    显示全部 {activeRows.length} 个
                  </button>
                )}
              </>
            )}
          </section>

          {doneRows.length > 0 && (
            <section className="subagents-section subagents-section--done" data-section="done">
              <h2 className="subagents-section-heading">
                <span className="subagents-section-title">完成 · {doneRows.length}</span>
              </h2>
              <div className="subagents-section-list">{visibleDone.map(renderRow)}</div>
              {doneRows.length > doneLimit && (
                <button
                  type="button"
                  className="subagents-pagination-btn"
                  onClick={() => setDoneLimit((prev) => prev + DONE_PAGE_LIMIT)}
                >
                  再显示更多（剩余 {doneRows.length - doneLimit} 个）
                </button>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
