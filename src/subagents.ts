import type { PendingServerRequest, ThreadSummary, TurnData, TurnItem } from "./types";
import { requestThreadId } from "./approvalRequests";

/* ==========================================================================
   Unit P14: Subagents Protocol Types, State Derivation & Live Event Reducer
   1:1 aligned with Official Windows Codex App 26.1120.6357.0
   (chunks 42601 I9iv/KaEG, 49792, 993845 mJ, 268819 JNYD) & codex-cli 0.165.0
   ========================================================================== */

export type CollabAgentTool =
  | "spawnAgent"
  | "sendInput"
  | "resumeAgent"
  | "wait"
  | "closeAgent"
  | "sendMessage"
  | "followupTask"
  | "interruptAgent"
  | "listAgents";

export type CollabAgentStatus =
  | "pendingInit"
  | "running"
  | "interrupted"
  | "completed"
  | "errored"
  | "shutdown"
  | "notFound";

export interface CollabAgentState {
  status: CollabAgentStatus;
  message?: string | null;
}

export type CollabAgentToolCallStatus =
  | "inProgress"
  | "completed"
  | "failed"
  | "interrupted";

export type SubAgentActivityKind =
  | "started"
  | "interacted"
  | "interrupted"
  | "completed";

export interface ThreadSpawnSubAgentSource {
  parent_thread_id: string;
  depth: number;
  agent_path?: string | null;
  agent_nickname?: string | null;
  agent_role?: string | null;
}

export type SubAgentSource =
  | "review"
  | "compact"
  | "memory_consolidation"
  | { thread_spawn: ThreadSpawnSubAgentSource }
  | { other: string };

export type SessionSource =
  | "cli"
  | "vscode"
  | "exec"
  | "appServer"
  | "unknown"
  | { custom: string }
  | { subAgent: SubAgentSource };

export interface SubagentThreadMetadata {
  source?: SessionSource | null;
  agentNickname?: string | null;
  agentRole?: string | null;
  forkedFromId?: string | null;
  ephemeral?: boolean | null;
  parentThreadId?: string | null;
}

export type ThreadSummaryLike = ThreadSummary & Partial<SubagentThreadMetadata>;

export interface SubagentDiffStats {
  linesAdded: number;
  linesRemoved: number;
}

export type SubagentRuntimeStatus =
  | { type: "active"; activeFlags?: string[] }
  | { type: "idle" }
  | { type: "systemError" }
  | { type: "notLoaded" };

export interface SubagentThreadRecord {
  id: string;
  parentThreadId: string | null;
  source?: SessionSource | null;
  agentNickname?: string | null;
  agentRole?: string | null;
  agentPath?: string | null;
  name?: string | null;
  preview?: string | null;
  cwd?: string | null;
  model?: string | null;
  reasoningEffort?: string | null;
  status: SubagentRuntimeStatus | null;
  createdAtMs: number | null;
  updatedAtMs: number | null;
  recencyAtMs: number | null;
  turns: TurnData[];
  activeTurnId: string | null;
  diffText: string | null;
  diffStats: SubagentDiffStats | null;
  loadedHistory: boolean;
  resumed: boolean;
}

export type SubagentStore = Record<string, SubagentThreadRecord>;

export type SubagentStatus = "active" | "waiting" | "done";

export interface SubagentRow {
  conversationId: string;
  parentConversationId: string | null;
  parentTurnKey: string;
  startedAtMs: number | null;
  objective: string | null;
  isCurrentParentTurn: boolean;
  canInteract: boolean;
  isClosed: boolean;
  displayName: string;
  agentRole: string | null;
  spawnModel: string | null;
  model: string | null;
  reasoningEffort: string | null;
  status: SubagentStatus;
  statusSummary: string | null;
  lastAssistantMessageAtMs: number | null;
  recencyAtMs: number | null;
  showInlineActivity: boolean;
  diffStats: SubagentDiffStats | null;
  hasPendingApproval: boolean;
}

export interface RoutedSubagentApproval {
  conversationId: string;
  mentionLabel: string;
  request: PendingServerRequest;
}

export const CLOSED_SUBAGENT_ERROR_CODE = "closed_agent_send_failed";
export const CLOSED_SUBAGENT_ERROR_MESSAGE =
  "请让上级智能体继续运行子智能体，以继续对话";

/* --------------------------------------------------------------------------
   Source / Metadata Extractors
   -------------------------------------------------------------------------- */

export interface ExtractedThreadSpawnInfo {
  parentThreadId: string;
  depth: number;
  agentPath: string | null;
  agentNickname: string | null;
  agentRole: string | null;
}

export function isSubagentSource(source: unknown): source is { subAgent: SubAgentSource } {
  return (
    typeof source === "object" &&
    source !== null &&
    "subAgent" in source &&
    (source as { subAgent?: unknown }).subAgent != null
  );
}

export function extractThreadSpawnInfo(source: unknown): ExtractedThreadSpawnInfo | null {
  if (!isSubagentSource(source)) return null;
  const sub = source.subAgent;
  if (typeof sub !== "object" || sub === null || !("thread_spawn" in sub)) {
    return null;
  }
  const spawn = (sub as { thread_spawn?: unknown }).thread_spawn;
  if (typeof spawn !== "object" || spawn === null) return null;
  const rec = spawn as Record<string, unknown>;
  const parentThreadId =
    typeof rec.parent_thread_id === "string"
      ? rec.parent_thread_id
      : typeof rec.parentThreadId === "string"
        ? rec.parentThreadId
        : "";
  if (!parentThreadId) return null;
  return {
    parentThreadId,
    depth: typeof rec.depth === "number" ? rec.depth : 1,
    agentPath:
      typeof rec.agent_path === "string"
        ? rec.agent_path
        : typeof rec.agentPath === "string"
          ? rec.agentPath
          : null,
    agentNickname:
      typeof rec.agent_nickname === "string"
        ? rec.agent_nickname
        : typeof rec.agentNickname === "string"
          ? rec.agentNickname
          : null,
    agentRole:
      typeof rec.agent_role === "string"
        ? rec.agent_role
        : typeof rec.agentRole === "string"
          ? rec.agentRole
          : null,
  };
}

export function isSubagentThread(thread: unknown): boolean {
  if (!thread || typeof thread !== "object") return false;
  const rec = thread as Record<string, unknown>;
  if (isSubagentSource(rec.source)) return true;
  if (typeof rec.parentThreadId === "string" && rec.parentThreadId.trim().length > 0) {
    return true;
  }
  return false;
}

export function extractSubagentParentId(threadOrSource: unknown): string | null {
  if (!threadOrSource || typeof threadOrSource !== "object") return null;
  if (isSubagentSource(threadOrSource)) {
    return extractThreadSpawnInfo(threadOrSource)?.parentThreadId ?? null;
  }
  const rec = threadOrSource as Record<string, unknown>;
  if (typeof rec.parentThreadId === "string" && rec.parentThreadId.trim().length > 0) {
    return rec.parentThreadId.trim();
  }
  return extractThreadSpawnInfo(rec.source)?.parentThreadId ?? null;
}

export function stripLeadingAt(value: string | null | undefined): string {
  if (!value) return "";
  const trimmed = value.trim();
  return trimmed.startsWith("@") ? trimmed.slice(1).trim() : trimmed;
}

/**
 * Matches Official `ZpsE.oE` agentPath display extraction (leaf segment of `/root/explorer` or `explorer`).
 */
export function extractAgentPathDisplayName(agentPath: string | null | undefined): string | null {
  if (!agentPath || typeof agentPath !== "string") return null;
  const trimmed = agentPath.trim().replace(/^\/+|\/+$/g, "");
  if (!trimmed) return null;
  const segments = trimmed.split("/").filter(Boolean);
  const last = segments[segments.length - 1] ?? trimmed;
  const cleaned = stripLeadingAt(last);
  return cleaned.length > 0 ? cleaned : null;
}

export function resolveSubagentDisplayName(options: {
  thread?: Partial<SubagentThreadRecord> | ThreadSummaryLike | null;
  fallbackName?: string | null;
  agentPath?: string | null;
  conversationId?: string | null;
  useGeneratedFallback?: boolean;
}): string {
  const { thread, fallbackName, agentPath, conversationId, useGeneratedFallback = false } = options;
  const spawnInfo = extractThreadSpawnInfo((thread as SubagentThreadMetadata | null | undefined)?.source);
  const candidates: Array<string | null | undefined> = [
    extractAgentPathDisplayName(agentPath),
    extractAgentPathDisplayName((thread as SubagentThreadRecord | null | undefined)?.agentPath),
    extractAgentPathDisplayName(spawnInfo?.agentPath),
    (thread as SubagentThreadMetadata | null | undefined)?.agentNickname,
    spawnInfo?.agentNickname,
    fallbackName,
    (thread as ThreadSummary | null | undefined)?.name,
  ];
  for (const candidate of candidates) {
    const cleaned = stripLeadingAt(candidate);
    if (cleaned.length > 0 && cleaned !== conversationId) {
      return cleaned;
    }
  }
  if (useGeneratedFallback && conversationId) {
    return `agent-${conversationId.slice(0, 8)}`;
  }
  return "";
}

/**
 * Matches Official `407859` & `42601 I9iv` role normalization: hides empty and `"default"`.
 */
export function resolveSubagentRole(options: {
  thread?: Partial<SubagentThreadRecord> | ThreadSummaryLike | null;
  source?: unknown;
  fallbackRole?: string | null;
}): string | null {
  const { thread, source, fallbackRole } = options;
  const spawnInfo = extractThreadSpawnInfo(
    source ?? (thread as SubagentThreadMetadata | null | undefined)?.source
  );
  const candidates = [
    (thread as SubagentThreadMetadata | null | undefined)?.agentRole,
    spawnInfo?.agentRole,
    fallbackRole,
  ];
  for (const raw of candidates) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (trimmed.length > 0 && trimmed !== "default") {
      return trimmed;
    }
  }
  return null;
}

/* --------------------------------------------------------------------------
   Diff Stats, Reasoning Summary & Formatting Helpers
   -------------------------------------------------------------------------- */

export function parseUnifiedDiffStats(diff: string | null | undefined): SubagentDiffStats | null {
  if (!diff || typeof diff !== "string" || diff.trim().length === 0) return null;
  let linesAdded = 0;
  let linesRemoved = 0;
  for (const line of diff.split(/\r?\n/)) {
    if (
      line.startsWith("+++") ||
      line.startsWith("---") ||
      line.startsWith("@@") ||
      line.startsWith("diff --git")
    ) {
      continue;
    }
    if (line.startsWith("+")) linesAdded += 1;
    else if (line.startsWith("-")) linesRemoved += 1;
  }
  return linesAdded === 0 && linesRemoved === 0 ? null : { linesAdded, linesRemoved };
}

function normalizeRuntimeStatus(status: unknown): SubagentRuntimeStatus | null {
  if (!status) return null;
  if (typeof status === "string") {
    if (status === "active" || status === "running" || status === "inProgress") {
      return { type: "active" };
    }
    if (status === "idle" || status === "completed") return { type: "idle" };
    if (status === "systemError" || status === "failed" || status === "errored") {
      return { type: "systemError" };
    }
    if (status === "notLoaded") return { type: "notLoaded" };
    return null;
  }
  if (typeof status === "object") {
    const rec = status as Record<string, unknown>;
    const type = typeof rec.type === "string" ? rec.type : "";
    if (type === "active") {
      return {
        type: "active",
        activeFlags: Array.isArray(rec.activeFlags)
          ? rec.activeFlags.filter((v): v is string => typeof v === "string")
          : undefined,
      };
    }
    if (type === "idle" || type === "systemError" || type === "notLoaded") {
      return { type };
    }
  }
  return null;
}

function toTimestampMs(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  // Protocol timestamps on Thread are Unix seconds; Turn timestamps are ms.
  return value < 1e11 ? Math.round(value * 1000) : Math.round(value);
}

/**
 * Matches Official `42601 I9iv.JE`: cleans markdown wrappers and leading "I'm "/"I am "
 * from reasoning summaries to display as live 1-line status summary.
 */
export function cleanReasoningStatusSummary(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  let text = raw
    .replace(/^\s*(?:>\s*|#{1,6}\s+|(?:[-*+]|\d+\.)\s+)*/u, "")
    .replace(/\r?\n.*/s, "")
    .replace(/\s+/gu, " ")
    .trim();

  for (;;) {
    const unwrapped = text
      .replace(/^\*\*(.+)\*\*$/u, "$1")
      .replace(/^__(.+)__$/u, "$1")
      .replace(/^\*(.+)\*$/u, "$1")
      .replace(/^_(.+)_$/u, "$1")
      .replace(/^`(.+)`$/u, "$1")
      .trim();
    if (unwrapped === text) break;
    text = unwrapped;
  }

  text = text
    .replace(/^(?:i['’]m|i am)\s+/iu, "")
    .replace(/[.!?;,:]+$/u, "")
    .replace(/[*_`]/gu, "")
    .trim();

  if (text.length === 0) return null;
  if (/^\p{Lu}\p{Ll}/u.test(text)) {
    text = `${text[0].toLowerCase()}${text.slice(1)}`;
  }
  return text;
}

function extractReasoningCandidatesFromItem(item: TurnItem): string[] {
  const candidates: string[] = [];
  if (Array.isArray(item.summary)) {
    for (let i = item.summary.length - 1; i >= 0; i -= 1) {
      const part = item.summary[i];
      const text = typeof part === "string" ? part : part?.text;
      if (typeof text === "string" && text.trim()) candidates.push(text);
    }
  }
  if (typeof item.text === "string" && item.text.trim()) {
    const headings = Array.from(item.text.matchAll(/\*\*([^*\n]{2,120})\*\*/g));
    for (let i = headings.length - 1; i >= 0; i -= 1) {
      if (headings[i][1]) candidates.push(headings[i][1]);
    }
    candidates.push(item.text);
  }
  if (typeof item.reasoningText === "string" && item.reasoningText.trim()) {
    candidates.push(item.reasoningText);
  }
  return candidates;
}

export function extractReasoningStatusSummary(turns: ReadonlyArray<TurnData>): string | null {
  for (let t = turns.length - 1; t >= 0; t -= 1) {
    const turn = turns[t];
    if (!turn) continue;
    for (let i = turn.items.length - 1; i >= 0; i -= 1) {
      const item = turn.items[i];
      if (!item || (item.type !== "reasoning" && item.type !== "thought")) continue;
      for (const candidate of extractReasoningCandidatesFromItem(item)) {
        const cleaned = cleanReasoningStatusSummary(candidate);
        if (cleaned) return cleaned;
      }
    }
    // Only inspect the most recent turn
    break;
  }
  return null;
}

/**
 * Strips basic markdown and truncates to 60 chars for SubagentsPanel row preview (Official `268819 JNYD.k`).
 */
export function extractObjectiveSnippet(text: string | null | undefined, maxLen = 60): string | null {
  if (!text || typeof text !== "string") return null;
  const plain = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return null;
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

export function formatReasoningEffortLabelZh(effort: string | null | undefined): string | null {
  if (!effort) return null;
  const map: Record<string, string> = {
    none: "无",
    minimal: "最低",
    low: "轻度",
    medium: "中",
    high: "高",
    xhigh: "极高",
    max: "Max",
    ultra: "Ultra",
    persistent: "持续",
  };
  return map[effort] ?? null;
}

export function formatSubagentElapsed(elapsedMs: number): string {
  const safe = Math.max(0, Math.floor(elapsedMs / 1000));
  if (safe < 60) return `${safe}s`;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m ${seconds}s`;
}

export function formatSubagentRelativeTime(timestampMs: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return "1m";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo`;
  return `${Math.floor(days / 365)}y`;
}

/* --------------------------------------------------------------------------
   Closed Subagent Detection (Official 49792 @826197)
   -------------------------------------------------------------------------- */

export function isClosedSubagentThread(
  parentTurns: ReadonlyArray<TurnData>,
  childThreadId: string
): boolean {
  let closed = false;
  for (const turn of parentTurns) {
    for (const item of turn.items) {
      if (item.type !== "collabAgentToolCall") continue;
      const receiverIds = Array.isArray(item.receiverThreadIds) ? item.receiverThreadIds : [];
      if (!receiverIds.includes(childThreadId)) continue;
      if (item.tool === "wait") continue;
      closed = item.tool === "closeAgent";
    }
  }
  return closed;
}

/* --------------------------------------------------------------------------
   Subagent Row Derivation Engine (1:1 Official 42601 I9iv.pA + JE)
   -------------------------------------------------------------------------- */

function getTurnKey(turn: TurnData | null | undefined, index: number): string {
  return turn?.id ? turn.id : `turn-index-${index}`;
}

function getLatestTurnKey(turns: ReadonlyArray<TurnData>): string {
  if (turns.length === 0) return "0";
  return getTurnKey(turns[turns.length - 1], turns.length - 1);
}

function mapAgentStateToBucket(
  status: CollabAgentStatus | string | null | undefined
): "waiting" | "active" | "done" | "hidden" | "unknown" {
  switch (status) {
    case "pendingInit":
      return "waiting";
    case "running":
      return "active";
    case "completed":
      return "done";
    case "interrupted":
    case "errored":
    case "shutdown":
    case "notFound":
      return "hidden";
    default:
      return "unknown";
  }
}

function isTurnInProgress(status: string | null | undefined): boolean {
  return status === "inProgress" || status === "running";
}

function getLastAssistantMessageAtMs(turns: ReadonlyArray<TurnData>): number | null {
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    const turn = turns[i];
    if (!turn) continue;
    const hasAssistant = turn.items.some(
      (item) =>
        item.type === "agentMessage" ||
        item.type === "assistantMessage" ||
        item.type === "assistant"
    );
    if (hasAssistant) {
      return turn.completedAt ?? turn.startedAt ?? null;
    }
  }
  return null;
}

export interface DeriveSubagentRowsOptions {
  parentConversationId: string;
  parentTurns: ReadonlyArray<TurnData>;
  childRecords: SubagentStore | ReadonlyMap<string, SubagentThreadRecord>;
  pendingRequests?: ReadonlyArray<PendingServerRequest>;
  parentModel?: string | null;
  discoveryComplete?: boolean;
  includeClosed?: boolean;
}

interface InternalMembership {
  conversationId: string;
  parentConversationId: string | null;
  createdAtMs: number | null;
  displayName: string | null;
  showInlineActivity: boolean;
}

interface InternalReference {
  tool: string;
  parentTurnKey: string;
  startedInActiveParentTurn: boolean;
  canInteract: boolean;
  objective: string | null;
  agentState: CollabAgentState | null;
  spawnModel: string | null;
  spawnReasoningEffort: string | null;
}

function getChildRecord(
  childRecords: SubagentStore | ReadonlyMap<string, SubagentThreadRecord>,
  id: string
): SubagentThreadRecord | undefined {
  return childRecords instanceof Map ? childRecords.get(id) : (childRecords as SubagentStore)[id];
}

function listChildRecords(
  childRecords: SubagentStore | ReadonlyMap<string, SubagentThreadRecord>
): SubagentThreadRecord[] {
  return childRecords instanceof Map
    ? Array.from(childRecords.values())
    : Object.values(childRecords);
}

function isDescendantOf(
  record: SubagentThreadRecord,
  ancestorId: string,
  childRecords: SubagentStore | ReadonlyMap<string, SubagentThreadRecord>
): boolean {
  let cursor: string | null = record.parentThreadId ?? extractSubagentParentId(record.source);
  const visited = new Set<string>([record.id]);
  while (cursor) {
    if (cursor === ancestorId) return true;
    if (visited.has(cursor)) return false;
    visited.add(cursor);
    const parent = getChildRecord(childRecords, cursor);
    cursor = parent ? parent.parentThreadId ?? extractSubagentParentId(parent.source) : null;
  }
  return false;
}

/**
 * Derives sorted `SubagentRow[]` for a parent conversation, 1:1 with Official `42601 I9iv.pA` + `JE`.
 */
export function deriveSubagentRows(options: DeriveSubagentRowsOptions): SubagentRow[] {
  const {
    parentConversationId,
    parentTurns,
    childRecords,
    pendingRequests = [],
    parentModel = null,
    discoveryComplete = false,
    includeClosed = false,
  } = options;

  const memberships = new Map<string, InternalMembership>();
  const references = new Map<string, InternalReference>();

  // 1. Scan parent turns for collabAgentToolCall and subAgentActivity
  for (let turnIndex = 0; turnIndex < parentTurns.length; turnIndex += 1) {
    const turn = parentTurns[turnIndex];
    if (!turn) continue;
    const turnKey = getTurnKey(turn, turnIndex);
    const turnRunning = isTurnInProgress(turn.status);

    for (const item of turn.items) {
      if (item.type === "subAgentActivity" && typeof item.agentThreadId === "string" && item.agentThreadId) {
        const childId = item.agentThreadId;
        const kind = item.kind as SubAgentActivityKind | undefined;
        const existingMem = memberships.get(childId);
        const rec = getChildRecord(childRecords, childId);
        if (kind !== "interacted" || !existingMem) {
          memberships.set(childId, {
            conversationId: childId,
            parentConversationId,
            createdAtMs: existingMem?.createdAtMs ?? rec?.createdAtMs ?? turn.startedAt ?? null,
            displayName: extractAgentPathDisplayName(item.agentPath) ?? existingMem?.displayName ?? null,
            showInlineActivity: true,
          });
        }
        const prevRef = references.get(childId);
        const sameTurnPrev = prevRef?.parentTurnKey === turnKey ? prevRef : null;
        const nextStatus: CollabAgentStatus =
          kind === "completed" ||
          kind === "interrupted" ||
          (kind === "interacted" &&
            (prevRef?.agentState?.status === "completed" ||
              prevRef?.agentState?.status === "interrupted"))
            ? kind === "interrupted"
              ? "interrupted"
              : "completed"
            : "running";

        references.set(childId, {
          tool: "spawnAgent",
          parentTurnKey: turnKey,
          startedInActiveParentTurn:
            kind === "started" && turnRunning && turnIndex === parentTurns.length - 1,
          canInteract: sameTurnPrev?.canInteract ?? prevRef?.canInteract ?? false,
          objective: prevRef?.objective ?? null,
          agentState: { status: nextStatus, message: null },
          spawnModel:
            typeof item.model === "string" && item.model.trim()
              ? item.model.trim()
              : prevRef?.spawnModel ?? null,
          spawnReasoningEffort:
            typeof item.reasoningEffort === "string" && item.reasoningEffort.trim()
              ? item.reasoningEffort.trim()
              : prevRef?.spawnReasoningEffort ?? null,
        });
        continue;
      }

      if (item.type !== "collabAgentToolCall") continue;
      const tool = String(item.tool || "spawnAgent");
      const receiverIds: string[] = Array.isArray(item.receiverThreadIds)
        ? item.receiverThreadIds.filter((id: unknown): id is string => typeof id === "string" && id.length > 0)
        : [];
      const statesMap: Record<string, CollabAgentState> =
        item.agentsStates && typeof item.agentsStates === "object" ? item.agentsStates : {};
      const allIds = Array.from(new Set([...receiverIds, ...Object.keys(statesMap)]));

      for (const childId of allIds) {
        const rec = getChildRecord(childRecords, childId);
        if (!memberships.has(childId)) {
          memberships.set(childId, {
            conversationId: childId,
            parentConversationId,
            createdAtMs: rec?.createdAtMs ?? turn.startedAt ?? null,
            displayName: null,
            showInlineActivity: false,
          });
        }
        const prevRef = references.get(childId);
        const prompt =
          typeof item.prompt === "string" && item.prompt.trim().length > 0
            ? item.prompt.trim()
            : prevRef?.objective ?? null;
        const effectiveTool =
          tool === "wait" ||
          tool === "sendInput" ||
          tool === "sendMessage" ||
          tool === "followupTask" ||
          (tool === "resumeAgent" && prevRef?.tool !== "closeAgent")
            ? prevRef?.tool ?? tool
            : tool;

        references.set(childId, {
          tool: effectiveTool,
          parentTurnKey: turnKey,
          startedInActiveParentTurn:
            tool === "spawnAgent" && turnRunning && turnIndex === parentTurns.length - 1,
          canInteract: tool === "spawnAgent" || prevRef?.canInteract === true,
          objective: prompt,
          agentState: statesMap[childId] ?? prevRef?.agentState ?? null,
          spawnModel:
            tool === "spawnAgent"
              ? (typeof item.model === "string" && item.model.trim() ? item.model.trim() : null) ??
                prevRef?.spawnModel ??
                null
              : prevRef?.spawnModel ?? null,
          spawnReasoningEffort:
            tool === "spawnAgent"
              ? (typeof item.reasoningEffort === "string" && item.reasoningEffort.trim()
                  ? item.reasoningEffort.trim()
                  : null) ??
                prevRef?.spawnReasoningEffort ??
                null
              : prevRef?.spawnReasoningEffort ?? null,
        });
      }
    }
  }

  // 2. Include source-linked descendant threads discovered via thread/list or thread/started
  const hasAnyInlineActivity = Array.from(memberships.values()).some((m) => m.showInlineActivity);
  for (const rec of listChildRecords(childRecords)) {
    if (memberships.has(rec.id)) continue;
    if (!isDescendantOf(rec, parentConversationId, childRecords)) continue;
    const spawnInfo = extractThreadSpawnInfo(rec.source);
    const pathName = extractAgentPathDisplayName(rec.agentPath ?? spawnInfo?.agentPath);
    memberships.set(rec.id, {
      conversationId: rec.id,
      parentConversationId: rec.parentThreadId ?? spawnInfo?.parentThreadId ?? parentConversationId,
      createdAtMs: rec.createdAtMs,
      displayName: pathName,
      showInlineActivity: pathName != null ? true : hasAnyInlineActivity,
    });
    const runtimeStatus = rec.status;
    references.set(rec.id, {
      tool: "spawnAgent",
      parentTurnKey: getLatestTurnKey(parentTurns),
      startedInActiveParentTurn: false,
      canInteract: pathName == null,
      objective: rec.preview?.trim() || null,
      agentState:
        runtimeStatus && runtimeStatus.type !== "notLoaded"
          ? {
              status:
                runtimeStatus.type === "active"
                  ? "running"
                  : runtimeStatus.type === "idle"
                    ? "completed"
                    : "errored",
              message: null,
            }
          : null,
      spawnModel: rec.model ?? null,
      spawnReasoningEffort: rec.reasoningEffort ?? null,
    });
  }

  const pendingThreadIds = new Set<string>();
  for (const req of pendingRequests) {
    const tid = requestThreadId(req);
    if (tid) pendingThreadIds.add(tid);
  }

  const currentParentTurnKey = getLatestTurnKey(parentTurns);
  const rows: SubagentRow[] = [];

  for (const mem of memberships.values()) {
    const ref = references.get(mem.conversationId);
    if (!ref) continue;
    const rec = getChildRecord(childRecords, mem.conversationId);
    const runtimeStatus = rec?.status ?? null;
    const lastChildTurn = rec?.turns.length ? rec.turns[rec.turns.length - 1] : null;
    const lastTurnStatus = lastChildTurn?.status ?? null;
    const stateBucket = mapAgentStateToBucket(ref.agentState?.status);
    const closed = ref.tool === "closeAgent" || isClosedSubagentThread(parentTurns, mem.conversationId);
    const hasPendingApproval = pendingThreadIds.has(mem.conversationId);

    // Official I9iv.pA visibility filter
    const isHidden =
      closed ||
      (stateBucket === "hidden" && runtimeStatus?.type !== "active") ||
      runtimeStatus?.type === "systemError" ||
      ((lastTurnStatus === "failed" || lastTurnStatus === "interrupted") &&
        runtimeStatus?.type !== "active");

    if (isHidden && !includeClosed && !hasPendingApproval) {
      continue;
    }

    const childTurnProgress: "inProgress" | "notInProgress" | "unknown" =
      runtimeStatus?.type === "active"
        ? "inProgress"
        : runtimeStatus != null && runtimeStatus.type !== "notLoaded"
          ? "notInProgress"
          : !rec || rec.turns.length === 0
            ? "unknown"
            : isTurnInProgress(lastTurnStatus)
              ? "inProgress"
              : "notInProgress";

    let status: SubagentStatus;
    if (hasPendingApproval) {
      status = "waiting";
    } else if (runtimeStatus != null && runtimeStatus.type !== "notLoaded") {
      status = runtimeStatus.type === "active" ? "active" : "done";
    } else if (discoveryComplete && !ref.startedInActiveParentTurn && childTurnProgress === "unknown") {
      status = "done";
    } else if (childTurnProgress === "inProgress") {
      status = "active";
    } else if (childTurnProgress === "notInProgress") {
      status = "done";
    } else if (stateBucket === "waiting") {
      status = "waiting";
    } else if (stateBucket === "done") {
      status = "done";
    } else {
      status = "active";
    }

    const displayName = resolveSubagentDisplayName({
      thread: rec ?? null,
      fallbackName: mem.displayName,
      conversationId: mem.conversationId,
      useGeneratedFallback: true,
    });
    const agentRole = resolveSubagentRole({ thread: rec ?? null });
    const statusSummary =
      status === "active" && rec?.turns.length
        ? extractReasoningStatusSummary(rec.turns)
        : null;
    const lastAssistantMessageAtMs = rec?.turns.length
      ? getLastAssistantMessageAtMs(rec.turns)
      : null;
    const diffStats = rec?.diffStats ?? parseUnifiedDiffStats(rec?.diffText) ?? null;

    const recencyAtMs =
      Math.max(
        lastAssistantMessageAtMs ?? 0,
        lastChildTurn?.completedAt ?? 0,
        lastChildTurn?.startedAt ?? 0,
        rec?.recencyAtMs ?? 0,
        rec?.updatedAtMs ?? 0,
        mem.createdAtMs ?? 0
      ) || null;
    const startedAtMs = lastChildTurn?.startedAt ?? mem.createdAtMs ?? null;
    const effectiveModel = rec?.model ?? ref.spawnModel ?? parentModel ?? null;

    rows.push({
      conversationId: mem.conversationId,
      parentConversationId: mem.parentConversationId,
      parentTurnKey: ref.parentTurnKey,
      startedAtMs,
      objective: ref.objective ?? (rec?.preview?.trim() || null),
      isCurrentParentTurn: ref.parentTurnKey === currentParentTurnKey,
      canInteract: ref.canInteract,
      isClosed: closed,
      displayName,
      agentRole,
      spawnModel: ref.spawnModel ?? effectiveModel,
      model: effectiveModel,
      reasoningEffort: rec?.reasoningEffort ?? ref.spawnReasoningEffort ?? null,
      status,
      statusSummary,
      lastAssistantMessageAtMs,
      recencyAtMs,
      showInlineActivity: mem.showInlineActivity,
      diffStats,
      hasPendingApproval,
    });
  }

  return sortSubagentRowsByRecency(rows);
}

export function sortSubagentRowsByRecency(rows: ReadonlyArray<SubagentRow>): SubagentRow[] {
  return [...rows].sort((a, b) => (b.recencyAtMs ?? 0) - (a.recencyAtMs ?? 0));
}

/* --------------------------------------------------------------------------
   Child Approval Surfacing (1:1 Official 993845 mJ)
   -------------------------------------------------------------------------- */

export function selectFirstBackgroundSubagentApproval(
  rows: ReadonlyArray<SubagentRow>,
  pendingRequests: ReadonlyArray<PendingServerRequest>
): RoutedSubagentApproval | null {
  if (rows.length === 0 || pendingRequests.length === 0) return null;
  for (const row of rows) {
    const match = pendingRequests.find(
      (req) => requestThreadId(req) === row.conversationId
    );
    if (match) {
      const mentionLabel =
        row.displayName && row.displayName !== row.conversationId
          ? row.displayName
          : "智能体";
      return {
        conversationId: row.conversationId,
        mentionLabel,
        request: match,
      };
    }
  }
  return null;
}

/* --------------------------------------------------------------------------
   Child Thread Store Hydration & Pure Notification Reducer
   -------------------------------------------------------------------------- */

function createEmptySubagentRecord(id: string): SubagentThreadRecord {
  return {
    id,
    parentThreadId: null,
    source: null,
    agentNickname: null,
    agentRole: null,
    agentPath: null,
    name: null,
    preview: null,
    cwd: null,
    model: null,
    reasoningEffort: null,
    status: null,
    createdAtMs: null,
    updatedAtMs: null,
    recencyAtMs: null,
    turns: [],
    activeTurnId: null,
    diffText: null,
    diffStats: null,
    loadedHistory: false,
    resumed: false,
  };
}

export function upsertSubagentThreadMetadata(
  store: SubagentStore,
  thread: Record<string, unknown> | ThreadSummaryLike
): SubagentStore {
  const rec = thread as Record<string, unknown>;
  const id = typeof rec.id === "string" ? rec.id : "";
  if (!id) return store;
  const existing = store[id] ?? createEmptySubagentRecord(id);
  const source = (rec.source as SessionSource | null | undefined) ?? existing.source ?? null;
  const spawnInfo = extractThreadSpawnInfo(source);
  const parentThreadId =
    (typeof rec.parentThreadId === "string" && rec.parentThreadId) ||
    spawnInfo?.parentThreadId ||
    existing.parentThreadId;
  const createdAtMs = toTimestampMs(rec.createdAt) ?? existing.createdAtMs;
  const updatedAtMs = toTimestampMs(rec.updatedAt) ?? existing.updatedAtMs;
  const recencyAtMs = toTimestampMs(rec.recencyAt) ?? updatedAtMs ?? existing.recencyAtMs;
  const next: SubagentThreadRecord = {
    ...existing,
    parentThreadId,
    source,
    agentNickname:
      (typeof rec.agentNickname === "string" && rec.agentNickname) ||
      spawnInfo?.agentNickname ||
      existing.agentNickname,
    agentRole:
      (typeof rec.agentRole === "string" && rec.agentRole) ||
      spawnInfo?.agentRole ||
      existing.agentRole,
    agentPath: spawnInfo?.agentPath ?? existing.agentPath,
    name: typeof rec.name === "string" ? rec.name : existing.name,
    preview: typeof rec.preview === "string" ? rec.preview : existing.preview,
    cwd: typeof rec.cwd === "string" ? rec.cwd : existing.cwd,
    model: typeof rec.model === "string" ? rec.model : existing.model,
    reasoningEffort:
      typeof rec.reasoningEffort === "string" ? rec.reasoningEffort : existing.reasoningEffort,
    status: normalizeRuntimeStatus(rec.status) ?? existing.status,
    createdAtMs,
    updatedAtMs,
    recencyAtMs,
  };
  return { ...store, [id]: next };
}

export function setSubagentThreadHistory(
  store: SubagentStore,
  threadId: string,
  turns: TurnData[],
  options?: { resumed?: boolean; model?: string | null; reasoningEffort?: string | null }
): SubagentStore {
  const existing = store[threadId] ?? createEmptySubagentRecord(threadId);
  const runningTurn = turns.find((t) => isTurnInProgress(t.status));
  return {
    ...store,
    [threadId]: {
      ...existing,
      turns,
      activeTurnId: runningTurn?.id ?? null,
      loadedHistory: true,
      resumed: options?.resumed ?? existing.resumed,
      model: options?.model ?? existing.model,
      reasoningEffort: options?.reasoningEffort ?? existing.reasoningEffort,
    },
  };
}

function mergeTurnItems(existingItems: TurnItem[], incomingItems: TurnItem[]): TurnItem[] {
  const result = [...existingItems];
  for (const incoming of incomingItems) {
    if (!incoming) continue;
    if (incoming.id) {
      const idx = result.findIndex((it) => it.id === incoming.id);
      if (idx >= 0) {
        result[idx] = { ...result[idx], ...incoming };
        continue;
      }
    }
    result.push(incoming);
  }
  return result;
}

function upsertItemInTurns(
  turns: TurnData[],
  turnId: string | null,
  item: TurnItem,
  nowMs: number
): TurnData[] {
  const next = [...turns];
  let targetIdx = turnId ? next.findIndex((t) => t.id === turnId) : -1;
  if (targetIdx < 0 && next.length > 0) {
    targetIdx = next.length - 1;
  }
  if (targetIdx < 0) {
    next.push({
      id: turnId || `turn-${nowMs}`,
      status: "inProgress",
      startedAt: nowMs,
      items: [item],
    });
    return next;
  }
  const target = next[targetIdx];
  const merged = mergeTurnItems(target.items, [item]);
  next[targetIdx] = { ...target, items: merged };
  return next;
}

function appendDeltaToTurnItem(
  turns: TurnData[],
  turnId: string | null,
  itemId: string,
  fallbackType: string,
  updater: (prev: TurnItem) => TurnItem,
  nowMs: number
): TurnData[] {
  const next = [...turns];
  let targetIdx = turnId ? next.findIndex((t) => t.id === turnId) : -1;
  if (targetIdx < 0 && next.length > 0) {
    targetIdx = next.length - 1;
  }
  if (targetIdx < 0) {
    const created = updater({ id: itemId, type: fallbackType, status: "inProgress" });
    next.push({
      id: turnId || `turn-${nowMs}`,
      status: "inProgress",
      startedAt: nowMs,
      items: [created],
    });
    return next;
  }
  const target = next[targetIdx];
  const items = [...target.items];
  const itemIdx = items.findIndex((it) => it.id === itemId);
  if (itemIdx >= 0) {
    items[itemIdx] = updater(items[itemIdx]);
  } else {
    items.push(updater({ id: itemId, type: fallbackType, status: "inProgress" }));
  }
  next[targetIdx] = { ...target, items };
  return next;
}

export interface SubagentNotificationPayload {
  method: string;
  params?: Record<string, any>;
}

export interface ApplySubagentNotificationOptions {
  /** Only ingest scoped turn/item events for threads already tracked or in this watch set. */
  watchedThreadIds?: ReadonlySet<string>;
  /** Current timestamp override for deterministic replay testing. */
  nowMs?: number;
}

/**
 * Pure reducer handling all live app-server notifications for child subagent threads.
 * Guarantees zero cross-thread pollution and deterministic replay.
 */
export function applySubagentNotification(
  store: SubagentStore,
  payload: SubagentNotificationPayload,
  options?: ApplySubagentNotificationOptions
): SubagentStore {
  const method = payload?.method;
  const params = payload?.params ?? {};
  const nowMs = options?.nowMs ?? Date.now();
  const watched = options?.watchedThreadIds;

  if (method === "thread/started") {
    const thread = params.thread;
    if (!thread || typeof thread !== "object" || typeof thread.id !== "string") return store;
    const isWatched = Boolean(watched?.has(thread.id) || store[thread.id]);
    if (!isSubagentThread(thread) && !isWatched) return store;
    return upsertSubagentThreadMetadata(store, thread);
  }

  const threadId: string =
    (typeof params.threadId === "string" && params.threadId) ||
    (typeof params.thread_id === "string" && params.thread_id) ||
    (typeof params.thread?.id === "string" && params.thread.id) ||
    "";

  if (!threadId) return store;

  const isTracked = Boolean(store[threadId] || watched?.has(threadId));
  if (!isTracked) return store;

  if (method === "thread/archived" || method === "thread/deleted") {
    if (!store[threadId]) return store;
    const next = { ...store };
    delete next[threadId];
    return next;
  }

  const current = store[threadId] ?? createEmptySubagentRecord(threadId);
  const turnId: string | null =
    (typeof params.turnId === "string" && params.turnId) ||
    (typeof params.turn_id === "string" && params.turn_id) ||
    (typeof params.turn?.id === "string" && params.turn.id) ||
    current.activeTurnId;

  if (method === "thread/status/changed") {
    const status = normalizeRuntimeStatus(params.status);
    if (!status) return store;
    return {
      ...store,
      [threadId]: {
        ...current,
        status,
        updatedAtMs: nowMs,
        recencyAtMs: nowMs,
      },
    };
  }

  if (method === "thread/name/updated") {
    const name = params.name ?? params.threadName ?? null;
    return {
      ...store,
      [threadId]: {
        ...current,
        name: typeof name === "string" ? name : current.name,
      },
    };
  }

  if (method === "turn/started") {
    const nextTurnId = turnId || `turn-${nowMs}`;
    const exists = current.turns.some((t) => t.id === nextTurnId);
    const turns = exists
      ? current.turns.map((t) => (t.id === nextTurnId ? { ...t, status: "inProgress" } : t))
      : [
          ...current.turns,
          { id: nextTurnId, status: "inProgress", startedAt: nowMs, items: [] },
        ];
    return {
      ...store,
      [threadId]: {
        ...current,
        status: { type: "active" },
        activeTurnId: nextTurnId,
        turns,
        updatedAtMs: nowMs,
        recencyAtMs: nowMs,
      },
    };
  }

  if (method === "turn/completed") {
    const completedStatus = String(params.turn?.status ?? "completed");
    const completedItems: TurnItem[] = Array.isArray(params.turn?.items)
      ? params.turn.items
      : [];
    const durationMs =
      typeof params.turn?.durationMs === "number"
        ? params.turn.durationMs
        : typeof params.turnDurationMs === "number"
          ? params.turnDurationMs
          : null;

    let matched = false;
    let turns = current.turns.map((t) => {
      if (t.id === turnId || (!turnId && isTurnInProgress(t.status))) {
        matched = true;
        return {
          ...t,
          status: completedStatus,
          completedAt: nowMs,
          durationMs: durationMs ?? (t.startedAt ? Math.max(0, nowMs - t.startedAt) : null),
          items:
            completedItems.length > 0 ? mergeTurnItems(t.items, completedItems) : t.items,
        };
      }
      return t;
    });

    if (!matched && (turnId || completedItems.length > 0)) {
      turns = [
        ...turns,
        {
          id: turnId || `turn-${nowMs}`,
          status: completedStatus,
          startedAt: durationMs ? nowMs - durationMs : nowMs,
          completedAt: nowMs,
          durationMs,
          items: completedItems,
        },
      ];
    }

    return {
      ...store,
      [threadId]: {
        ...current,
        status: completedStatus === "failed" ? { type: "systemError" } : { type: "idle" },
        activeTurnId: current.activeTurnId === turnId ? null : current.activeTurnId,
        turns,
        updatedAtMs: nowMs,
        recencyAtMs: nowMs,
      },
    };
  }

  if (method === "turn/diff/updated") {
    const diffText =
      typeof params.diff === "string"
        ? params.diff
        : typeof params.unifiedDiff === "string"
          ? params.unifiedDiff
          : null;
    if (diffText == null) return store;
    return {
      ...store,
      [threadId]: {
        ...current,
        diffText,
        diffStats: parseUnifiedDiffStats(diffText),
        updatedAtMs: nowMs,
        recencyAtMs: nowMs,
      },
    };
  }

  if (method === "item/started" || method === "item/completed") {
    const item = params.item as TurnItem | undefined;
    if (!item || typeof item !== "object" || typeof item.type !== "string") return store;
    const normalizedItem: TurnItem =
      method === "item/completed" && !item.status
        ? { ...item, status: "completed" }
        : item;
    return {
      ...store,
      [threadId]: {
        ...current,
        turns: upsertItemInTurns(current.turns, turnId, normalizedItem, nowMs),
        updatedAtMs: nowMs,
        recencyAtMs: nowMs,
      },
    };
  }

  if (
    method === "item/agentMessage/delta" ||
    method === "codex/event/agent_message_delta"
  ) {
    const delta = typeof params.delta === "string" ? params.delta : "";
    if (!delta) return store;
    const itemId =
      (typeof params.itemId === "string" && params.itemId) ||
      (typeof params.id === "string" && params.id) ||
      `agent-msg-${turnId ?? "latest"}`;
    return {
      ...store,
      [threadId]: {
        ...current,
        turns: appendDeltaToTurnItem(
          current.turns,
          turnId,
          itemId,
          "agentMessage",
          (prev) => ({ ...prev, text: `${prev.text ?? ""}${delta}` }),
          nowMs
        ),
        updatedAtMs: nowMs,
        recencyAtMs: nowMs,
      },
    };
  }

  if (
    method === "item/reasoning/summaryTextDelta" ||
    method === "item/reasoning/textDelta"
  ) {
    const delta = typeof params.delta === "string" ? params.delta : "";
    if (!delta) return store;
    const itemId =
      (typeof params.itemId === "string" && params.itemId) ||
      `reasoning-${turnId ?? "latest"}`;
    const isSummary = method === "item/reasoning/summaryTextDelta";
    const summaryIndex = typeof params.summaryIndex === "number" ? params.summaryIndex : 0;
    return {
      ...store,
      [threadId]: {
        ...current,
        turns: appendDeltaToTurnItem(
          current.turns,
          turnId,
          itemId,
          "reasoning",
          (prev) => {
            if (!isSummary) {
              return { ...prev, text: `${prev.text ?? ""}${delta}` };
            }
            const summaryArr = Array.isArray(prev.summary) ? [...prev.summary] : [];
            while (summaryArr.length <= summaryIndex) summaryArr.push("");
            const existingPart = summaryArr[summaryIndex];
            const prevText =
              typeof existingPart === "string"
                ? existingPart
                : typeof existingPart?.text === "string"
                  ? existingPart.text
                  : "";
            summaryArr[summaryIndex] = `${prevText}${delta}`;
            return { ...prev, summary: summaryArr };
          },
          nowMs
        ),
        updatedAtMs: nowMs,
        recencyAtMs: nowMs,
      },
    };
  }

  if (method === "item/reasoning/summaryPartAdded") {
    const itemId =
      (typeof params.itemId === "string" && params.itemId) ||
      `reasoning-${turnId ?? "latest"}`;
    const summaryIndex = typeof params.summaryIndex === "number" ? params.summaryIndex : 0;
    return {
      ...store,
      [threadId]: {
        ...current,
        turns: appendDeltaToTurnItem(
          current.turns,
          turnId,
          itemId,
          "reasoning",
          (prev) => {
            const summaryArr = Array.isArray(prev.summary) ? [...prev.summary] : [];
            while (summaryArr.length <= summaryIndex) summaryArr.push("");
            return { ...prev, summary: summaryArr };
          },
          nowMs
        ),
      },
    };
  }

  if (method === "item/commandExecution/outputDelta") {
    const delta = typeof params.delta === "string" ? params.delta : "";
    if (!delta) return store;
    const itemId =
      (typeof params.itemId === "string" && params.itemId) ||
      `cmd-${turnId ?? "latest"}`;
    return {
      ...store,
      [threadId]: {
        ...current,
        turns: appendDeltaToTurnItem(
          current.turns,
          turnId,
          itemId,
          "commandExecution",
          (prev) => ({
            ...prev,
            aggregatedOutput: `${prev.aggregatedOutput ?? ""}${delta}`,
          }),
          nowMs
        ),
        updatedAtMs: nowMs,
        recencyAtMs: nowMs,
      },
    };
  }

  if (method === "item/fileChange/outputDelta") {
    const delta = typeof params.delta === "string" ? params.delta : "";
    if (!delta) return store;
    const itemId =
      (typeof params.itemId === "string" && params.itemId) ||
      `fc-${turnId ?? "latest"}`;
    return {
      ...store,
      [threadId]: {
        ...current,
        turns: appendDeltaToTurnItem(
          current.turns,
          turnId,
          itemId,
          "fileChange",
          (prev) => ({
            ...prev,
            aggregatedOutput: `${prev.aggregatedOutput ?? ""}${delta}`,
          }),
          nowMs
        ),
        updatedAtMs: nowMs,
        recencyAtMs: nowMs,
      },
    };
  }

  return store;
}
