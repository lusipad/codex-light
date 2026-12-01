import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  classifyCommandHeuristic,
  expandCommandItem,
  formatCommandSummary,
  unwrapShellCommand,
} from "../commandDisplay";
import { extractTextFromItem } from "../threadText";
import type { TurnData, TurnItem } from "../types";
import { ChevronRightIcon } from "./Icons";
import {
  MultiAgentActionItem,
  SubagentActivityGroup,
  SubagentActivityRow,
  type SubagentLookupMap,
} from "./SubagentActivityItems";
import "./ThreadActivityTimeline.css";
import "./OutputActivityCards.css";

export const THREAD_TIMELINE_REVEAL_EVENT = "codex:timeline-reveal-item";

export function revealTimelineItem(turnId: string, itemId: string): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(THREAD_TIMELINE_REVEAL_EVENT, { detail: { turnId, itemId } })
    );
  }
}

export type TimelineItemCategory = "ignore" | "groupable" | "assistant-message" | "standalone";

export interface IndexedTurnItem {
  item: TurnItem;
  index: number;
}

export type ActivityTimelineUnit =
  | {
      kind: "activity-group";
      key: string;
      items: IndexedTurnItem[];
      isRunning: boolean;
    }
  | {
      kind: "subagent-group";
      key: string;
      items: IndexedTurnItem[];
      isRunning: boolean;
    }
  | {
      kind: "standalone";
      key: string;
      item: TurnItem;
      index: number;
      isAssistantMessage: boolean;
    };

export interface ActivityGroupCounts {
  readFiles: number;
  searches: number;
  listFiles: number;
  commands: number;
  editedFiles: number;
  webSearches: number;
  mcpTools: number;
  thoughts: number;
}

export interface ActivityGroupSummary {
  label: string;
  isRunning: boolean;
  counts: ActivityGroupCounts;
  activeDetail?: string;
}

export interface TurnTimelinePartition {
  shouldAllowCollapse: boolean;
  collapsedUnits: ActivityTimelineUnit[];
  visibleUnits: ActivityTimelineUnit[];
  disclosureLabel: string;
  stoppedLabel?: string | null;
}

export interface ThreadActivityTimelineProps {
  turn: TurnData;
  isStreaming?: boolean;
  /** Optional controlled expanded state for the completed-turn disclosure (`用时 {time} ▸`). */
  turnExpanded?: boolean;
  onTurnExpandedChange?: (expanded: boolean) => void;
  /** Render an individual TurnItem using the host's existing item renderer. */
  renderItem: (item: TurnItem, index: number) => React.ReactNode;
  /** Items currently waiting on user approval are never collapsed or hidden. */
  isPendingApproval?: (item: TurnItem) => boolean;
  /** Detail visibility mode aligned with Official 26.1120 (`commands` default vs `prose`). */
  detailMode?: "commands" | "prose";
  /** Prevent auto-collapsing the turn activity rail while subagents in this turn are active. */
  hasActiveSubagents?: boolean;
  /** Prevent auto-collapsing the turn activity rail while any subagent has a pending approval. */
  hasPendingSubagentApproval?: boolean;
  /** Optional subagent navigation & enrichment props passed to MultiAgentActionItem / SubagentActivityRow / SubagentActivityGroup. */
  onOpenSubagent?: (threadId: string, displayName?: string) => void;
  subagentLookup?: SubagentLookupMap;
  parentModel?: string | null;
}

const IGNORED_TYPES = new Set(["userMessage", "user", "patchAutoReviewDenial"]);

const COMMAND_TYPES = new Set(["commandExecution", "command", "execCommand", "toolCall"]);
const THOUGHT_TYPES = new Set(["reasoning", "thought"]);
const FILE_CHANGE_TYPES = new Set(["fileChange", "diff", "file_change"]);
const WEB_SEARCH_TYPES = new Set(["webSearch", "search"]);
const MCP_TOOL_TYPES = new Set([
  "mcpToolCall",
  "mcpCall",
  "mcp",
  "dynamicToolCall",
  "functionCallOutput",
]);

const GROUPABLE_TYPES = new Set([
  ...COMMAND_TYPES,
  ...THOUGHT_TYPES,
  ...FILE_CHANGE_TYPES,
  ...WEB_SEARCH_TYPES,
  ...MCP_TOOL_TYPES,
]);

const ASSISTANT_MESSAGE_TYPES = new Set(["agentMessage", "assistantMessage", "assistant"]);

const SUBAGENT_TYPES = new Set(["collabAgentToolCall", "subAgentActivity"]);

const STANDALONE_NON_MESSAGE_TYPES = new Set([
  "plan",
  "imageView",
  "imageGeneration",
  "image",
  "collabAgentToolCall",
  "subAgentActivity",
  "contextCompaction",
  "enteredReviewMode",
  "exitedReviewMode",
  "hookPrompt",
  "sleep",
]);

/** Standalone items that remain persistent outside the `用时 {time} ▸` collapsed work disclosure (Official `lAsD`). */
const PERSISTENT_STANDALONE_TYPES = new Set(["plan"]);

function truncateText(text: string, maxLength: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

function isItemInProgress(item: TurnItem, turnStatus?: string): boolean {
  if (turnStatus === "interrupted" || turnStatus === "cancelled" || turnStatus === "aborted") {
    return false;
  }
  return item.status === "inProgress" || item.status === "running";
}

function isSubagentItemInProgress(item: TurnItem, turnStatus?: string): boolean {
  if (turnStatus === "interrupted" || turnStatus === "cancelled" || turnStatus === "aborted") {
    return false;
  }
  if (isItemInProgress(item, turnStatus)) return true;
  if (item.type === "subAgentActivity") {
    return item.kind === "started" || item.displayStatus === "active";
  }
  if (item.type === "collabAgentToolCall" && item.agentsStates && typeof item.agentsStates === "object") {
    return Object.values(item.agentsStates).some((state: any) => {
      const st = state?.status;
      return st === "running" || st === "pendingInit";
    });
  }
  return false;
}

function hasMeaningfulReasoningText(item: TurnItem): boolean {
  if (!item) return false;
  if (Array.isArray(item.summary)) {
    for (const part of item.summary) {
      const text = typeof part === "string" ? part : part?.text;
      if (typeof text === "string" && text.trim()) return true;
    }
  }
  if (typeof item.text === "string" && item.text.trim()) return true;
  if (typeof item.reasoningText === "string" && item.reasoningText.trim()) return true;
  if (Array.isArray(item.reasoningText)) {
    for (const part of item.reasoningText) {
      const text = typeof part === "string" ? part : part?.text;
      if (typeof text === "string" && text.trim()) return true;
    }
  }
  if (Array.isArray(item.content)) {
    for (const part of item.content) {
      const text = typeof part === "string" ? part : part?.text;
      if (typeof text === "string" && text.trim()) return true;
    }
  }
  return extractTextFromItem(item).trim().length > 0;
}

/**
 * Classifies a TurnItem for grouping & disclosure matching Official 26.1120 `NQNw.c`.
 */
export function classifyTurnItem(
  item: TurnItem,
  options?: { hasPendingApproval?: boolean }
): TimelineItemCategory {
  if (!item || IGNORED_TYPES.has(item.type)) return "ignore";
  if (options?.hasPendingApproval) return "standalone";
  if (GROUPABLE_TYPES.has(item.type)) return "groupable";
  if (ASSISTANT_MESSAGE_TYPES.has(item.type)) return "assistant-message";
  if (STANDALONE_NON_MESSAGE_TYPES.has(item.type)) return "standalone";
  return "assistant-message";
}

/**
 * Groups consecutive groupable items (commands, reasoning, patches, web searches, MCP/tool calls)
 * into borderless `agent-activity-group` units while keeping approvals, plans, images, and
 * assistant prose in original order.
 */
export function buildActivityUnits(
  items: TurnItem[],
  options?: { turnStatus?: string; isPendingApproval?: (item: TurnItem) => boolean }
): ActivityTimelineUnit[] {
  const units: ActivityTimelineUnit[] = [];
  let pendingGroup: IndexedTurnItem[] = [];
  let pendingSubagents: IndexedTurnItem[] = [];

  const flushGroup = () => {
    if (pendingGroup.length === 0) return;
    const isRunning = pendingGroup.some(({ item }) => isItemInProgress(item, options?.turnStatus));
    const hasRenderableItem =
      isRunning ||
      pendingGroup.some(
        ({ item }) => !THOUGHT_TYPES.has(item.type) || hasMeaningfulReasoningText(item)
      );
    if (hasRenderableItem) {
      const first = pendingGroup[0];
      units.push({
        kind: "activity-group",
        key: `group-${first.item.id || first.index}`,
        items: pendingGroup,
        isRunning,
      });
    }
    pendingGroup = [];
  };

  const flushSubagents = () => {
    if (pendingSubagents.length === 0) return;
    if (pendingSubagents.length === 1) {
      const only = pendingSubagents[0];
      units.push({
        kind: "standalone",
        key: only.item.id || `item-${only.index}`,
        item: only.item,
        index: only.index,
        isAssistantMessage: false,
      });
    } else {
      const first = pendingSubagents[0];
      const isRunning = pendingSubagents.some(({ item }) =>
        isSubagentItemInProgress(item, options?.turnStatus)
      );
      units.push({
        kind: "subagent-group",
        key: `subagent-group-${first.item.id || first.index}`,
        items: pendingSubagents,
        isRunning,
      });
    }
    pendingSubagents = [];
  };

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const hasPendingApproval = Boolean(options?.isPendingApproval?.(item));
    const category = classifyTurnItem(item, { hasPendingApproval });

    if (category === "ignore") continue;
    if (category === "groupable") {
      flushSubagents();
      pendingGroup.push({ item, index });
      continue;
    }

    flushGroup();
    if (!hasPendingApproval && SUBAGENT_TYPES.has(item.type)) {
      pendingSubagents.push({ item, index });
      continue;
    }

    flushSubagents();
    units.push({
      kind: "standalone",
      key: item.id || `item-${index}`,
      item,
      index,
      isAssistantMessage: category === "assistant-message",
    });
  }

  flushGroup();
  flushSubagents();
  return units;
}

/**
 * Formats duration in Official 26.1120 compact elapsed wording (`12s`, `1m 15s`, `1h 2m`)
 * matching official `用时 12s` / `你已停止，已用时 12s` / `已思考 12s`.
 */
export function formatCompactElapsed(durationMs?: number | null): string | null {
  if (durationMs == null || !Number.isFinite(durationMs) || durationMs <= 0) return null;
  const totalSeconds = durationMs < 1000 ? 1 : Math.floor(durationMs / 1000);
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    const parts = [`${hours}h`];
    if (minutes > 0) parts.push(`${minutes}m`);
    if (seconds > 0) parts.push(`${seconds}s`);
    return parts.join(" ");
  }
  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

/**
 * Formats duration in Official 26.1120 zh-CN wording for `用时 {time}` (e.g. `12s`, `1m 15s`).
 */
export const formatWorkedDuration = formatCompactElapsed;

/**
 * Official 26.1120 `localConversation.userStopped` / `userStoppedAfter` wording.
 */
export function formatInterruptedTurnLabel(durationMs?: number | null): string {
  const worked = formatCompactElapsed(durationMs);
  return worked ? `你已停止，已用时 ${worked}` : "你已停止";
}

/**
 * Extracts the latest Markdown bold heading (`**Title**`) from streaming reasoning text,
 * matching Official 26.1120 `toTV` streaming title extraction.
 */
export function extractReasoningHeading(text: string): string | null {
  if (!text) return null;
  let match: RegExpExecArray | null;
  let lastHeading: string | null = null;
  const headingRe = /\*\*([^*\n]{2,120})\*\*/g;
  while ((match = headingRe.exec(text)) !== null) {
    const candidate = match[1].trim();
    if (candidate) lastHeading = candidate;
  }
  return lastHeading;
}

/**
 * Official 26.1120 `reasoningItem.thinking` / `thoughtWithElapsed` / `thought` label.
 */
export function formatReasoningLabel(options: {
  isThinking?: boolean;
  durationMs?: number | null;
  title?: string | null;
}): string {
  if (options.isThinking) {
    const cleanTitle = options.title?.trim();
    return cleanTitle || "正在思考";
  }
  const elapsed = formatCompactElapsed(options.durationMs);
  return elapsed ? `已思考 ${elapsed}` : "已完成思考";
}

export interface ReasoningActivityBlockProps {
  text: string;
  isThinking?: boolean;
  durationMs?: number | null;
  defaultExpanded?: boolean;
  renderContent?: (text: string) => React.ReactNode;
}

/**
 * Official 26.1120 borderless Reasoning/Thinking block (`toTV`):
 * - Streaming: shows active heading/shimmer + `max-h: 140px` fade preview auto-scrolled to bottom.
 * - Completed: shows `已思考 {elapsed}` / `已完成思考`, borderless toggle expand.
 */
export const ReasoningActivityBlock: React.FC<ReasoningActivityBlockProps> = ({
  text,
  isThinking = false,
  durationMs,
  defaultExpanded = false,
  renderContent,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const bodyId = useId();
  const previewRef = useRef<HTMLDivElement | null>(null);
  const trimmed = text.trim();
  const streamingHeading = isThinking ? extractReasoningHeading(trimmed) : null;
  const label = formatReasoningLabel({
    isThinking,
    durationMs,
    title: streamingHeading,
  });

  useEffect(() => {
    if (isThinking && previewRef.current) {
      previewRef.current.scrollTop = previewRef.current.scrollHeight;
    }
  }, [isThinking, trimmed]);

  if (!isThinking && !trimmed) {
    return null;
  }

  const showStreamingPreview = isThinking && trimmed.length > 0 && !expanded;
  const showExpandedBody = expanded && trimmed.length > 0;
  const canToggle = trimmed.length > 0;

  return (
    <div
      className="reasoning-activity-block"
      data-reasoning-block="true"
      data-reasoning-streaming={isThinking ? "true" : "false"}
      data-expanded={expanded ? "true" : "false"}
    >
      <button
        type="button"
        className="reasoning-activity-trigger"
        data-reasoning-toggle="true"
        aria-expanded={expanded}
        aria-controls={canToggle ? bodyId : undefined}
        disabled={!canToggle}
        onClick={() => {
          if (canToggle) setExpanded((prev) => !prev);
        }}
      >
        <span
          className={`reasoning-activity-label${isThinking ? " activity-shimmer" : ""}`}
        >
          {label}
        </span>
        {canToggle && (
          <span
            className={`reasoning-activity-chevron${expanded ? " expanded" : ""}`}
            aria-hidden="true"
          >
            <ChevronRightIcon size={12} />
          </span>
        )}
      </button>

      {showStreamingPreview && (
        <div
          id={bodyId}
          ref={previewRef}
          className="reasoning-activity-body is-streaming-preview"
          data-reasoning-streaming-preview="true"
        >
          {renderContent ? (
            renderContent(trimmed)
          ) : (
            <div className="reasoning-activity-prose">{trimmed}</div>
          )}
        </div>
      )}

      {showExpandedBody && (
        <div id={bodyId} className="reasoning-activity-body" data-reasoning-body="true">
          {renderContent ? (
            renderContent(trimmed)
          ) : (
            <div className="reasoning-activity-prose">{trimmed}</div>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * Pure zh-CN assistant turn status badge aligned with Official 26.1120 (no bilingual parentheses).
 */
export function formatTurnStatusLabel(
  turnStatus?: string,
  isStreaming?: boolean
): { text: string; tone: "running" | "paused" | "failed" } | null {
  if (turnStatus === "running" && isStreaming) {
    return { text: "处理中", tone: "running" };
  }
  if (turnStatus === "interrupted") {
    return { text: "已暂停", tone: "paused" };
  }
  if (turnStatus === "failed") {
    return { text: "未成功", tone: "failed" };
  }
  return null;
}

function countChangedFiles(item: TurnItem): number {
  if (Array.isArray(item.changes) && item.changes.length > 0) {
    const paths = new Set<string>();
    for (const change of item.changes) {
      if (typeof change?.path === "string" && change.path.trim()) {
        paths.add(change.path.trim());
      }
    }
    return paths.size || item.changes.length;
  }
  return 1;
}

function formatRunningItemSummary(
  item: TurnItem,
  detailMode: "commands" | "prose"
): { label: string; activeDetail?: string } {
  if (COMMAND_TYPES.has(item.type)) {
    const unwrapped = unwrapShellCommand(item.command);
    const actions = Array.isArray(item.commandActions) ? item.commandActions : [];
    const singleAction = actions.length === 1 ? actions[0] : null;

    if (singleAction?.type === "read") {
      return {
        label: singleAction.name ? `正在读取 ${singleAction.name}` : "正在读取文件",
        activeDetail: singleAction.name,
      };
    }
    if (singleAction?.type === "search") {
      return {
        label: singleAction.query
          ? `正在搜索“${truncateText(singleAction.query, 40)}”`
          : "正在搜索文件",
        activeDetail: singleAction.query,
      };
    }
    if (singleAction?.type === "listFiles") {
      return { label: "正在列出文件" };
    }

    const heuristic = classifyCommandHeuristic(unwrapped.displayCommand);
    if (heuristic.kind === "read") {
      return {
        label: heuristic.target ? `正在读取 ${heuristic.target}` : "正在读取文件",
        activeDetail: heuristic.target,
      };
    }
    if (heuristic.kind === "search") {
      return {
        label: heuristic.query
          ? `正在搜索“${truncateText(heuristic.query, 40)}”`
          : "正在搜索文件",
        activeDetail: heuristic.query,
      };
    }
    if (heuristic.kind === "listFiles") {
      return { label: "正在列出文件" };
    }

    if (detailMode === "prose") {
      return { label: "正在运行命令" };
    }
    const preview = formatCommandSummary(item.command, 64);
    return {
      label: `正在运行 ${preview}`,
      activeDetail: preview,
    };
  }

  if (FILE_CHANGE_TYPES.has(item.type)) {
    return { label: "正在编辑文件" };
  }

  if (WEB_SEARCH_TYPES.has(item.type)) {
    const query = typeof item.query === "string" ? item.query.trim() : "";
    return {
      label: query ? `正在搜索“${truncateText(query, 40)}”` : "正在搜索网页",
      activeDetail: query || undefined,
    };
  }

  if (MCP_TOOL_TYPES.has(item.type)) {
    const server = String(item.server ?? item.serverName ?? "").trim();
    return {
      label: server ? `正在使用 ${server}` : "正在调用工具",
      activeDetail: server || undefined,
    };
  }

  if (THOUGHT_TYPES.has(item.type)) {
    return { label: "正在思考" };
  }

  return { label: "处理中" };
}

/**
 * Aggregates counts and builds Official 26.1120 zh-CN summary wording for an activity group (`zUHW`).
 */
export function summarizeActivityGroup(
  items: TurnItem[],
  options?: {
    isRunning?: boolean;
    turnStatus?: string;
    detailMode?: "commands" | "prose";
    durationMs?: number | null;
  }
): ActivityGroupSummary {
  const counts: ActivityGroupCounts = {
    readFiles: 0,
    searches: 0,
    listFiles: 0,
    commands: 0,
    editedFiles: 0,
    webSearches: 0,
    mcpTools: 0,
    thoughts: 0,
  };

  let singleReadName: string | null = null;
  const mcpServers = new Set<string>();
  const detailMode = options?.detailMode ?? "commands";

  for (const item of items) {
    if (COMMAND_TYPES.has(item.type)) {
      const expanded = expandCommandItem(item);
      for (const entry of expanded) {
        if (entry.kind === "read") {
          counts.readFiles += 1;
          const name =
            entry.action?.name ||
            classifyCommandHeuristic(entry.unwrapped.displayCommand).target ||
            null;
          if (name && counts.readFiles === 1) singleReadName = name;
          else singleReadName = null;
        } else if (entry.kind === "search") {
          counts.searches += 1;
        } else if (entry.kind === "listFiles") {
          counts.listFiles += 1;
        } else {
          counts.commands += 1;
        }
      }
      continue;
    }

    if (FILE_CHANGE_TYPES.has(item.type)) {
      counts.editedFiles += countChangedFiles(item);
      continue;
    }

    if (WEB_SEARCH_TYPES.has(item.type)) {
      counts.webSearches += 1;
      continue;
    }

    if (MCP_TOOL_TYPES.has(item.type)) {
      counts.mcpTools += 1;
      const server = String(item.server ?? item.serverName ?? "").trim();
      if (server) mcpServers.add(server);
      continue;
    }

    if (THOUGHT_TYPES.has(item.type)) {
      counts.thoughts += 1;
    }
  }

  const runningItems = items.filter((item) => isItemInProgress(item, options?.turnStatus));
  const isRunning = Boolean(options?.isRunning ?? runningItems.length > 0);

  if (isRunning) {
    const activeItem = runningItems[runningItems.length - 1] ?? items[items.length - 1];
    if (activeItem) {
      const running = formatRunningItemSummary(activeItem, detailMode);
      return {
        label: running.label,
        isRunning: true,
        counts,
        activeDetail: running.activeDetail,
      };
    }
    return { label: "处理中", isRunning: true, counts };
  }

  // Single read shortcut (e.g. `已读取 CLAUDE.md`)
  if (
    counts.readFiles === 1 &&
    singleReadName &&
    counts.searches === 0 &&
    counts.listFiles === 0 &&
    counts.commands === 0 &&
    counts.editedFiles === 0 &&
    counts.webSearches === 0 &&
    counts.mcpTools === 0
  ) {
    return {
      label: `已读取 ${singleReadName}`,
      isRunning: false,
      counts,
    };
  }

  const segments: string[] = [];
  const explorationCount = counts.readFiles + counts.searches + counts.listFiles;
  if (explorationCount > 0) {
    segments.push(segments.length === 0 ? "已读取文件" : "读取文件");
  }
  if (counts.commands > 0) {
    segments.push("运行了命令");
  }
  if (counts.editedFiles > 0) {
    if (segments.length === 0) {
      segments.push(counts.editedFiles === 1 ? "编辑了一个文件" : "编辑了文件");
    } else {
      segments.push(counts.editedFiles === 1 ? "编辑了一个文件" : "编辑了多个文件");
    }
  }
  if (counts.webSearches > 0) {
    segments.push(segments.length === 0 ? "已搜索网页" : "搜索了网页");
  }
  if (counts.mcpTools > 0) {
    if (mcpServers.size === 1 && counts.mcpTools === 1) {
      const [server] = Array.from(mcpServers);
      segments.push(segments.length === 0 ? `已使用 ${server}` : `使用了 ${server}`);
    } else {
      segments.push(counts.mcpTools === 1 ? "调用了一个工具" : "调用了工具");
    }
  }

  if (segments.length > 0) {
    return {
      label: segments.join("、"),
      isRunning: false,
      counts,
    };
  }

  if (counts.thoughts > 0) {
    return {
      label: formatReasoningLabel({
        isThinking: false,
        durationMs: options?.durationMs,
      }),
      isRunning: false,
      counts,
    };
  }

  return {
    label: "已完成",
    isRunning: false,
    counts,
  };
}

function resolveTurnDurationMs(turn: TurnData): number | null {
  if (typeof turn.durationMs === "number" && Number.isFinite(turn.durationMs) && turn.durationMs > 0) {
    return turn.durationMs;
  }
  if (
    typeof turn.completedAt === "number" &&
    typeof turn.startedAt === "number" &&
    turn.completedAt > turn.startedAt
  ) {
    return turn.completedAt - turn.startedAt;
  }
  return null;
}

/**
 * Partitions a turn's timeline units into collapsible pre-final work (`用时 {time} ▸`) and
 * always-visible trailing content, matching Official 26.1120 `lAsD` + `SISf` + `getw`.
 */
export function partitionTurnTimeline(
  turn: TurnData,
  options?: {
    isStreaming?: boolean;
    isPendingApproval?: (item: TurnItem) => boolean;
    detailMode?: "commands" | "prose";
    hasActiveSubagents?: boolean;
    hasPendingSubagentApproval?: boolean;
  }
): TurnTimelinePartition {
  const units = buildActivityUnits(turn.items ?? [], {
    turnStatus: turn.status,
    isPendingApproval: options?.isPendingApproval,
  });

  const isTurnCancelled =
    turn.status === "interrupted" || turn.status === "cancelled" || turn.status === "aborted";
  const isTurnInProgress =
    Boolean(options?.isStreaming) || turn.status === "running" || turn.status === "inProgress";

  const hasPendingApproval =
    Boolean(options?.hasPendingSubagentApproval) ||
    units.some(
      (unit) => unit.kind === "standalone" && Boolean(options?.isPendingApproval?.(unit.item))
    );

  // Locate final non-empty assistant answer
  let lastFinalAnswerIndex = -1;
  for (let i = units.length - 1; i >= 0; i -= 1) {
    const unit = units[i];
    if (
      unit.kind === "standalone" &&
      unit.isAssistantMessage &&
      extractTextFromItem(unit.item).trim().length > 0
    ) {
      lastFinalAnswerIndex = i;
      break;
    }
  }

  const preFinalUnits = lastFinalAnswerIndex > 0 ? units.slice(0, lastFinalAnswerIndex) : [];
  const collapsiblePreFinal: ActivityTimelineUnit[] = [];
  const persistentPreFinal: ActivityTimelineUnit[] = [];
  for (const unit of preFinalUnits) {
    if (unit.kind === "standalone" && PERSISTENT_STANDALONE_TYPES.has(unit.item.type)) {
      persistentPreFinal.push(unit);
    } else {
      collapsiblePreFinal.push(unit);
    }
  }

  const preFinalHasRunning = collapsiblePreFinal.some(
    (unit) =>
      (unit.kind === "activity-group" && unit.isRunning) ||
      (unit.kind === "subagent-group" && unit.isRunning) ||
      (unit.kind === "standalone" &&
        SUBAGENT_TYPES.has(unit.item.type) &&
        isSubagentItemInProgress(unit.item, turn.status))
  );

  const hasRunningSubagent =
    Boolean(options?.hasActiveSubagents) ||
    units.some(
      (unit) =>
        (unit.kind === "subagent-group" && unit.isRunning) ||
        (unit.kind === "standalone" &&
          SUBAGENT_TYPES.has(unit.item.type) &&
          isSubagentItemInProgress(unit.item, turn.status))
    );

  const hasFinalAnswer =
    lastFinalAnswerIndex >= 0 &&
    (!isTurnInProgress || (lastFinalAnswerIndex === units.length - 1 && !preFinalHasRunning));

  const onlyContextCompaction =
    collapsiblePreFinal.length === 1 &&
    collapsiblePreFinal[0].kind === "standalone" &&
    collapsiblePreFinal[0].item.type === "contextCompaction";
  const hasCollapsibleWork = collapsiblePreFinal.length > 0 && !onlyContextCompaction;
  const shouldAllowCollapse =
    hasFinalAnswer &&
    !isTurnCancelled &&
    !hasPendingApproval &&
    !hasRunningSubagent &&
    hasCollapsibleWork;

  const durationMs = resolveTurnDurationMs(turn);
  const workedTime = formatWorkedDuration(durationMs);
  const stoppedLabel = isTurnCancelled ? formatInterruptedTurnLabel(durationMs) : null;

  if (!shouldAllowCollapse) {
    return {
      shouldAllowCollapse: false,
      collapsedUnits: [],
      visibleUnits: units,
      disclosureLabel: "",
      stoppedLabel,
    };
  }

  const collapsedUnits = collapsiblePreFinal;
  const visibleUnits = [...persistentPreFinal, ...units.slice(lastFinalAnswerIndex)];

  let disclosureLabel: string;
  if (workedTime) {
    disclosureLabel = `用时 ${workedTime}`;
  } else {
    const preFinalGroupItems = collapsedUnits.flatMap((unit) =>
      unit.kind === "activity-group" ? unit.items.map((entry) => entry.item) : []
    );
    disclosureLabel =
      preFinalGroupItems.length > 0
        ? summarizeActivityGroup(preFinalGroupItems, {
            isRunning: false,
            turnStatus: turn.status,
            detailMode: options?.detailMode,
            durationMs,
          }).label
        : "活动";
  }

  return {
    shouldAllowCollapse: true,
    collapsedUnits,
    visibleUnits,
    disclosureLabel,
    stoppedLabel,
  };
}

interface HiddenCommandAnchor {
  commandId: string;
  groupKey: string | null;
}

function collectCommandsFromUnit(unit: ActivityTimelineUnit): HiddenCommandAnchor[] {
  if (unit.kind === "activity-group") {
    const anchors: HiddenCommandAnchor[] = [];
    for (const { item } of unit.items) {
      if (COMMAND_TYPES.has(item.type) && item.id) {
        anchors.push({ commandId: item.id, groupKey: unit.key });
      }
    }
    return anchors;
  }
  if (unit.kind === "subagent-group") {
    return [];
  }
  if (COMMAND_TYPES.has(unit.item.type) && unit.item.id) {
    return [{ commandId: unit.item.id, groupKey: null }];
  }
  return [];
}

interface ActivityGroupBlockProps {
  group: Extract<ActivityTimelineUnit, { kind: "activity-group" }>;
  turnStatus?: string;
  durationMs?: number | null;
  detailMode: "commands" | "prose";
  expanded: boolean;
  onToggle: () => void;
  renderItem: (item: TurnItem, index: number) => React.ReactNode;
}

function ActivityGroupIcon({ counts }: { counts: ActivityGroupCounts }) {
  // Priority matches Official 26.1120 expanded-activity-dark: edit pencil > web globe > command terminal > read/search > mcp tool > thought
  if (counts.editedFiles > 0) {
    return (
      <svg
        width={13}
        height={13}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    );
  }
  if (counts.webSearches > 0) {
    return (
      <svg
        width={13}
        height={13}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M3.6 9h16.8" />
        <path d="M3.6 15h16.8" />
        <path d="M12 3a13 13 0 0 0 0 18" />
        <path d="M12 3a13 13 0 0 1 0 18" />
      </svg>
    );
  }
  if (counts.commands > 0) {
    return (
      <svg
        width={13}
        height={13}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <polyline points="4 17 10 11 4 5" />
        <line x1="12" y1="19" x2="20" y2="19" />
      </svg>
    );
  }
  if (counts.readFiles > 0 || counts.searches > 0 || counts.listFiles > 0) {
    return (
      <svg
        width={13}
        height={13}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <line x1="20" y1="20" x2="16.65" y2="16.65" />
      </svg>
    );
  }
  if (counts.mcpTools > 0) {
    return (
      <svg
        width={13}
        height={13}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z" />
      </svg>
    );
  }
  return null;
}

const ActivityGroupBlock: React.FC<ActivityGroupBlockProps> = ({
  group,
  turnStatus,
  durationMs,
  detailMode,
  expanded,
  onToggle,
  renderItem,
}) => {
  const stepsId = useId();
  const summary = useMemo(
    () =>
      summarizeActivityGroup(
        group.items.map((entry) => entry.item),
        {
          isRunning: group.isRunning,
          turnStatus,
          detailMode,
          durationMs,
        }
      ),
    [group.items, group.isRunning, turnStatus, detailMode, durationMs]
  );

  const leadingIcon = ActivityGroupIcon({ counts: summary.counts });

  return (
    <div
      className="activity-group-block"
      data-activity-group
      data-activity-running={summary.isRunning ? "true" : "false"}
      data-expanded={expanded ? "true" : "false"}
    >
      <button
        type="button"
        className="activity-group-trigger"
        data-activity-group-toggle
        aria-expanded={expanded}
        aria-controls={stepsId}
        onClick={onToggle}
      >
        {leadingIcon && (
          <span className="activity-group-icon" aria-hidden="true">
            {leadingIcon}
          </span>
        )}
        <span
          className={`activity-group-summary${summary.isRunning ? " activity-shimmer" : ""}`}
        >
          {summary.label}
        </span>
        <span
          className={`thread-disclosure-chevron${expanded ? " expanded" : ""}`}
          aria-hidden="true"
        >
          <ChevronRightIcon size={12} />
        </span>
      </button>
      {expanded && (
        <div id={stepsId} className="activity-steps-rail">
          {group.items.map(({ item, index }) => (
            <div key={item.id || index} className="activity-step-item">
              {renderItem(item, index)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const ThreadActivityTimeline: React.FC<ThreadActivityTimelineProps> = ({
  turn,
  isStreaming = false,
  turnExpanded,
  onTurnExpandedChange,
  renderItem,
  isPendingApproval,
  detailMode = "commands",
  hasActiveSubagents = false,
  hasPendingSubagentApproval = false,
  onOpenSubagent,
  subagentLookup,
  parentModel,
}) => {
  const [internalTurnExpanded, setInternalTurnExpanded] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [pendingRevealCommandId, setPendingRevealCommandId] = useState<string | null>(null);
  const turnBodyId = useId();

  const isTurnExpanded = turnExpanded !== undefined ? turnExpanded : internalTurnExpanded;
  const setTurnExpanded = (next: boolean) => {
    if (onTurnExpandedChange) {
      onTurnExpandedChange(next);
    } else {
      setInternalTurnExpanded(next);
    }
  };

  const durationMs = useMemo(() => resolveTurnDurationMs(turn), [turn]);

  const partition = useMemo(
    () =>
      partitionTurnTimeline(turn, {
        isStreaming,
        isPendingApproval,
        detailMode,
        hasActiveSubagents,
        hasPendingSubagentApproval,
      }),
    [turn, isStreaming, isPendingApproval, detailMode, hasActiveSubagents, hasPendingSubagentApproval]
  );

  // Single pre-final activity group renders steps directly inside the turn disclosure rail (1-click)
  const singleCollapsedGroup =
    partition.collapsedUnits.length === 1 && partition.collapsedUnits[0].kind === "activity-group"
      ? partition.collapsedUnits[0]
      : null;

  const isGroupExpanded = (groupKey: string, defaultExpanded: boolean): boolean => {
    if (Object.prototype.hasOwnProperty.call(expandedGroups, groupKey)) {
      return expandedGroups[groupKey];
    }
    return defaultExpanded;
  };

  const toggleGroup = (groupKey: string, defaultExpanded: boolean) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [groupKey]: !(Object.prototype.hasOwnProperty.call(prev, groupKey)
        ? prev[groupKey]
        : defaultExpanded),
    }));
  };

  const revealCommand = (commandId: string, groupKey: string | null) => {
    if (partition.shouldAllowCollapse && !isTurnExpanded) {
      setTurnExpanded(true);
    }
    if (groupKey) {
      setExpandedGroups((prev) => ({ ...prev, [groupKey]: true }));
    }
    setPendingRevealCommandId(commandId);
  };

  // Support programmatic reveal via CustomEvent for ThreadFindBar / deep-links
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleRevealEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ turnId?: string; itemId?: string }>).detail;
      if (!detail || detail.turnId !== turn.id || !detail.itemId) return;
      const allUnits = [...partition.collapsedUnits, ...partition.visibleUnits];
      for (const unit of allUnits) {
        if (
          unit.kind === "activity-group" &&
          unit.items.some(({ item }) => item.id === detail.itemId)
        ) {
          revealCommand(detail.itemId, unit.key);
          return;
        }
        if (unit.kind === "standalone" && unit.item.id === detail.itemId) {
          revealCommand(detail.itemId, null);
          return;
        }
      }
    };
    window.addEventListener(THREAD_TIMELINE_REVEAL_EVENT, handleRevealEvent);
    return () => window.removeEventListener(THREAD_TIMELINE_REVEAL_EVENT, handleRevealEvent);
  }, [turn.id, partition, isTurnExpanded]);

  // Once parent turn/group expands, auto-expand & scroll the revealed real CommandExecutionCard
  useEffect(() => {
    if (!pendingRevealCommandId || typeof document === "undefined") return;
    const el = document.getElementById(`command-${pendingRevealCommandId}`);
    if (!el || el.hasAttribute("data-timeline-find-anchor")) return;
    const expandBtn = el.querySelector<HTMLButtonElement>(
      "[data-command-expand][aria-expanded='false']"
    );
    expandBtn?.click();
    el.scrollIntoView?.({ behavior: "smooth", block: "center" });
    el.classList?.add("find-highlight-pulse");
    setPendingRevealCommandId(null);
  }, [pendingRevealCommandId, isTurnExpanded, expandedGroups]);

  // Collect hidden command anchors so ThreadFindBar (`document.getElementById("command-<id>")`)
  // can transparently wake collapsed turns and collapsed activity groups without duplicate DOM IDs.
  const hiddenCommandAnchors = useMemo<HiddenCommandAnchor[]>(() => {
    const anchors: HiddenCommandAnchor[] = [];
    const seen = new Set<string>();
    const pushUnique = (list: HiddenCommandAnchor[]) => {
      for (const entry of list) {
        if (seen.has(entry.commandId)) continue;
        seen.add(entry.commandId);
        anchors.push(entry);
      }
    };

    if (partition.shouldAllowCollapse && !isTurnExpanded) {
      for (const unit of partition.collapsedUnits) {
        pushUnique(collectCommandsFromUnit(unit));
      }
    } else if (partition.shouldAllowCollapse && isTurnExpanded && !singleCollapsedGroup) {
      for (const unit of partition.collapsedUnits) {
        if (
          unit.kind === "activity-group" &&
          unit.items.length >= 2 &&
          !isGroupExpanded(unit.key, true)
        ) {
          pushUnique(collectCommandsFromUnit(unit));
        }
      }
    }

    for (const unit of partition.visibleUnits) {
      if (
        unit.kind === "activity-group" &&
        unit.items.length >= 2 &&
        !isGroupExpanded(unit.key, false)
      ) {
        pushUnique(collectCommandsFromUnit(unit));
      }
    }
    return anchors;
  }, [partition, isTurnExpanded, singleCollapsedGroup, expandedGroups]);

  const hasSubagentProps =
    onOpenSubagent !== undefined || subagentLookup !== undefined || parentModel !== undefined;

  const renderUnit = (unit: ActivityTimelineUnit, insideTurnDisclosure: boolean) => {
    if (unit.kind === "subagent-group") {
      return (
        <div key={unit.key} className="timeline-subagent-group">
          <SubagentActivityGroup
            items={unit.items.map((entry) => entry.item)}
            subagentLookup={subagentLookup}
            parentModel={parentModel}
            onOpenSubagent={onOpenSubagent}
            defaultExpanded={insideTurnDisclosure || unit.isRunning}
          />
        </div>
      );
    }

    if (unit.kind === "standalone") {
      if (hasSubagentProps && unit.item.type === "collabAgentToolCall") {
        return (
          <div key={unit.key} className="timeline-standalone-item">
            <MultiAgentActionItem
              item={unit.item}
              subagentLookup={subagentLookup}
              parentModel={parentModel}
              onOpenSubagent={onOpenSubagent}
            />
          </div>
        );
      }
      if (hasSubagentProps && unit.item.type === "subAgentActivity") {
        return (
          <div key={unit.key} className="timeline-standalone-item">
            <SubagentActivityRow
              item={unit.item}
              subagentLookup={subagentLookup}
              onOpenSubagent={onOpenSubagent}
            />
          </div>
        );
      }
      const rendered = renderItem(unit.item, unit.index);
      if (rendered == null || rendered === false) return null;
      return (
        <div key={unit.key} className="timeline-standalone-item">
          {rendered}
        </div>
      );
    }

    // Single groupable item outside a multi-step cluster renders directly without redundant wrapper
    if (unit.items.length === 1) {
      const only = unit.items[0];
      const rendered = renderItem(only.item, only.index);
      if (rendered == null || rendered === false) return null;
      return (
        <div key={unit.key} className="timeline-single-activity">
          {rendered}
        </div>
      );
    }

    // Consecutive groupable items (2+) default to collapsed borderless single-line disclosure;
    // when already inside an explicitly expanded turn disclosure, default expanded for 1-click flow.
    const defaultExpanded = insideTurnDisclosure;
    const expanded = isGroupExpanded(unit.key, defaultExpanded);

    return (
      <ActivityGroupBlock
        key={unit.key}
        group={unit}
        turnStatus={turn.status}
        durationMs={durationMs}
        detailMode={detailMode}
        expanded={expanded}
        onToggle={() => toggleGroup(unit.key, defaultExpanded)}
        renderItem={renderItem}
      />
    );
  };

  return (
    <div
      className="thread-activity-timeline"
      data-turn-timeline={turn.id}
      data-turn-collapsible={partition.shouldAllowCollapse ? "true" : "false"}
    >
      {hiddenCommandAnchors.map((anchor) => (
        <span
          key={`anchor-${anchor.commandId}`}
          id={`command-${anchor.commandId}`}
          className="timeline-find-anchor"
          data-timeline-find-anchor="true"
          hidden
          aria-hidden="true"
        >
          <button
            type="button"
            tabIndex={-1}
            data-command-expand
            aria-expanded="false"
            onClick={() => revealCommand(anchor.commandId, anchor.groupKey)}
          />
        </span>
      ))}

      {partition.shouldAllowCollapse && (
        <div
          className="thread-turn-disclosure"
          data-turn-collapsed={isTurnExpanded ? "false" : "true"}
        >
          <button
            type="button"
            className="thread-turn-disclosure-btn"
            data-turn-disclosure-button
            aria-expanded={isTurnExpanded}
            aria-controls={turnBodyId}
            onClick={() => setTurnExpanded(!isTurnExpanded)}
          >
            <span className="thread-turn-disclosure-label">{partition.disclosureLabel}</span>
            <span
              className={`thread-disclosure-chevron${isTurnExpanded ? " expanded" : ""}`}
              aria-hidden="true"
            >
              <ChevronRightIcon size={12} />
            </span>
          </button>

          {isTurnExpanded && (
            <div id={turnBodyId} className="thread-turn-disclosure-body activity-steps-rail">
              {singleCollapsedGroup
                ? singleCollapsedGroup.items.map(({ item, index }) => (
                    <div key={item.id || index} className="activity-step-item">
                      {renderItem(item, index)}
                    </div>
                  ))
                : partition.collapsedUnits.map((unit) => renderUnit(unit, true))}
            </div>
          )}
        </div>
      )}

      {partition.visibleUnits.map((unit) => renderUnit(unit, false))}

      {partition.stoppedLabel && (
        <div
          className="thread-turn-stopped-status"
          data-turn-stopped-status="true"
          role="status"
        >
          {partition.stoppedLabel}
        </div>
      )}
    </div>
  );
};
