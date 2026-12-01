import {
  CollaborationModeName,
  CollaborationModePayload,
  REQUEST_METHOD,
  ThreadRollbackParams,
  ThreadRevertParams,
  TurnStartParams,
  TurnUserInputItem,
} from "./protocol";

export type RpcRequestFn = <T = any>(
  method: string,
  params: Record<string, unknown>
) => Promise<T>;

export type TurnDescriptor =
  | string
  | {
      id?: string | null;
      turnId?: string | null;
    };

/** Official Codex 26.1120 `388269 :: ycOY` plan implementation prompt constants. */
export const IMPLEMENT_PLAN_DEFAULT_PROMPT = "Please implement the plan.";
export const IMPLEMENT_PLAN_EDITED_PREFIX = "PLEASE IMPLEMENT THIS PLAN:";

export function isImplementPlanPrompt(text: string): boolean {
  return text === IMPLEMENT_PLAN_DEFAULT_PROMPT || text.startsWith(IMPLEMENT_PLAN_EDITED_PREFIX);
}

function resolveTurnId(turn: TurnDescriptor | undefined): string | null {
  if (!turn) return null;
  if (typeof turn === "string") return turn;
  return turn.id ?? turn.turnId ?? null;
}

/* ------------------------------------------------------------------ */
/* Compact elapsed duration formatting (Official 26.1120 `waM8`/`F9dY`) */
/* ------------------------------------------------------------------ */

/**
 * Format elapsed duration in Official `26.1120` compact format (`"12s"`, `"1m 15s"`,
 * `"1h 2m 5s"`, `"1d 3h"`), matching live `zh-CN` capture `用时 12s`.
 * Uses floor-to-second with `underOneSecond: "zero"` and `trimZeroUnits: true`.
 */
export function formatCompactElapsed(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0s";
  const totalSeconds = Math.floor(Math.max(ms, 0) / 1000);
  if (totalSeconds < 1) return "0s";
  if (totalSeconds < 60) return `${totalSeconds}s`;

  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor(totalSeconds / 3600) % 24;
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0 || hours > 0) {
    const parts: string[] = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0) parts.push(`${minutes}m`);
    if (seconds > 0) parts.push(`${seconds}s`);
    return parts.join(" ");
  }

  return seconds === 0 ? `${minutes}m` : `${minutes}m ${seconds}s`;
}

export function formatWorkedForLabel(
  ms: number | null | undefined,
  status: "working" | "worked" | "stopped" = "worked"
): string {
  const hasElapsed = typeof ms === "number" && Number.isFinite(ms) && ms >= 0;
  const compact = hasElapsed ? formatCompactElapsed(ms) : null;
  if (status === "working") {
    return hasElapsed && ms >= 1000 ? `处理中，已用时 ${compact}` : "处理中";
  }
  if (status === "stopped") {
    return compact != null ? `你已停止，已用时 ${compact}` : "你已停止";
  }
  return compact != null ? `用时 ${compact}` : "已完成";
}

/* ------------------------------------------------------------------ */
/* Fork from turn (Official 49792 @1423112: thread/fork + thread/rollback) */
/* ------------------------------------------------------------------ */

export interface ForkFromTurnOptions {
  request: RpcRequestFn;
  threadId: string;
  /** Ordered turns in the source thread. */
  turns?: ReadonlyArray<TurnDescriptor>;
  /** Target turn ID to branch from (kept by default when `excludeTargetTurn` is false). */
  targetTurnId?: string | null;
  /** Optional 0-based index of the target turn (used if `targetTurnId` is not supplied). */
  targetTurnIndex?: number;
  /** Optional total turn count (used with `targetTurnIndex` when `turns` is omitted). */
  totalTurns?: number;
  /** When true, rolls back the target turn itself too (default false: keeps target turn). */
  excludeTargetTurn?: boolean;
  /** Extra valid `thread/fork` fields (e.g. `cwd`, `model`). `lastTurnId` is strictly stripped. */
  forkParams?: Record<string, unknown>;
}

export interface ForkFromTurnResult {
  threadId: string;
  numTurnsRolledBack: number;
  forkResponse: any;
  rollbackResponse: any | null;
  thread: any | null;
}

export async function forkFromTurn(options: ForkFromTurnOptions): Promise<ForkFromTurnResult> {
  const {
    request,
    threadId,
    turns,
    targetTurnId,
    targetTurnIndex,
    totalTurns,
    excludeTargetTurn = false,
    forkParams,
  } = options;

  if (!threadId) {
    throw new Error("threadId is required to fork a thread.");
  }

  let numTurns = 0;
  if (targetTurnId != null && turns) {
    const idx = turns.findIndex((turn) => resolveTurnId(turn) === targetTurnId);
    if (idx === -1) {
      throw new Error(`Target turn not found: ${targetTurnId}`);
    }
    numTurns = excludeTargetTurn ? turns.length - idx : turns.length - 1 - idx;
  } else if (typeof targetTurnIndex === "number") {
    const count = totalTurns ?? turns?.length ?? targetTurnIndex + 1;
    if (targetTurnIndex < 0 || targetTurnIndex >= count) {
      throw new Error(`Target turn index out of range: ${targetTurnIndex}`);
    }
    numTurns = excludeTargetTurn ? count - targetTurnIndex : count - 1 - targetTurnIndex;
  }
  numTurns = Math.max(0, numTurns);

  // Strictly forbid the non-existent `lastTurnId` field on `thread/fork`.
  const sanitizedForkPayload: Record<string, unknown> = {
    ...(forkParams ?? {}),
    threadId,
  };
  delete sanitizedForkPayload.lastTurnId;

  const forkResponse = await request(REQUEST_METHOD.THREAD_FORK, sanitizedForkPayload);
  const forkedThreadId: string | undefined =
    forkResponse?.thread?.id ?? forkResponse?.threadId ?? forkResponse?.id;
  if (!forkedThreadId) {
    throw new Error("thread/fork response did not include a forked thread id.");
  }

  let rollbackResponse: any | null = null;
  if (numTurns > 0) {
    const rollbackParams: ThreadRollbackParams = {
      threadId: forkedThreadId,
      numTurns,
    };
    rollbackResponse = await request(
      REQUEST_METHOD.THREAD_ROLLBACK,
      rollbackParams as unknown as Record<string, unknown>
    );
  }

  return {
    threadId: forkedThreadId,
    numTurnsRolledBack: numTurns,
    forkResponse,
    rollbackResponse,
    thread: rollbackResponse?.thread ?? forkResponse?.thread ?? null,
  };
}

/* ------------------------------------------------------------------ */
/* Edit user message turn (Official 49792 @1363110 / @1386436)         */
/* ------------------------------------------------------------------ */

export interface EditUserMessageTurnOptions {
  request: RpcRequestFn;
  threadId: string;
  /** Edited prompt text submitted for the rewritten turn. */
  editedText: string;
  /** Original non-text attachments (images / file mentions) to preserve on resubmission. */
  attachments?: ReadonlyArray<TurnUserInputItem>;
  /** Ordered turns currently loaded in the thread. */
  turns?: ReadonlyArray<TurnDescriptor>;
  /** Target turn ID being edited. */
  targetTurnId?: string | null;
  /** Optional 0-based index of the target turn. */
  targetTurnIndex?: number;
  /** Optional explicit rollback count when `turns` is omitted. */
  numTurns?: number;
  /** Use `thread/revert({ threadId, beforeTurnId })` for paginated history threads. */
  useRevert?: boolean;
  /** Guard: rejects edit while a turn is currently streaming. */
  isStreaming?: boolean;
  cwd?: string | null;
  clientUserMessageId?: string;
  /** Additional valid `turn/start` fields (model, effort, permissions, serviceTier, etc.). */
  turnStartExtras?: Partial<TurnStartParams>;
}

export interface EditUserMessageTurnResult {
  strategy: "revert" | "rollback";
  numTurnsRolledBack: number;
  beforeTurnId: string | null;
  revertResponse: any | null;
  rollbackResponse: any | null;
  turnStartResponse: any;
  input: TurnUserInputItem[];
}

export async function editUserMessageTurn(
  options: EditUserMessageTurnOptions
): Promise<EditUserMessageTurnResult> {
  const {
    request,
    threadId,
    editedText,
    attachments = [],
    turns,
    targetTurnId,
    targetTurnIndex,
    numTurns: explicitNumTurns,
    useRevert = false,
    isStreaming = false,
    cwd,
    clientUserMessageId,
    turnStartExtras,
  } = options;

  if (!threadId) {
    throw new Error("threadId is required to edit a user message.");
  }
  if (isStreaming) {
    throw new Error("Cannot edit a message while a turn is in progress.");
  }

  const preservedAttachments = attachments.filter(
    (item) => item && typeof item === "object" && item.type !== "text"
  );
  const trimmedText = editedText.trim();
  if (!trimmedText && preservedAttachments.length === 0) {
    throw new Error("Edited message cannot be empty.");
  }

  let resolvedTargetTurnId: string | null = targetTurnId ?? null;
  let resolvedIndex = -1;
  if (turns) {
    if (resolvedTargetTurnId != null) {
      resolvedIndex = turns.findIndex((turn) => resolveTurnId(turn) === resolvedTargetTurnId);
    } else if (typeof targetTurnIndex === "number" && targetTurnIndex >= 0 && targetTurnIndex < turns.length) {
      resolvedIndex = targetTurnIndex;
      resolvedTargetTurnId = resolveTurnId(turns[targetTurnIndex]);
    }
  } else if (typeof targetTurnIndex === "number") {
    resolvedIndex = targetTurnIndex;
  }

  let strategy: "revert" | "rollback" = "rollback";
  let numTurnsRolledBack = 0;
  let beforeTurnId: string | null = null;
  let revertResponse: any | null = null;
  let rollbackResponse: any | null = null;

  if (useRevert) {
    if (!resolvedTargetTurnId) {
      throw new Error("beforeTurnId is required when editing in paginated revert mode.");
    }
    strategy = "revert";
    beforeTurnId = resolvedTargetTurnId;
    const revertParams: ThreadRevertParams = {
      threadId,
      beforeTurnId: resolvedTargetTurnId,
    };
    revertResponse = await request(
      REQUEST_METHOD.THREAD_REVERT,
      revertParams as unknown as Record<string, unknown>
    );
  } else {
    if (typeof explicitNumTurns === "number") {
      numTurnsRolledBack = Math.max(0, explicitNumTurns);
    } else if (turns) {
      if (resolvedIndex === -1) {
        throw new Error("Target turn not found for rollback.");
      }
      const tail = turns.slice(resolvedIndex);
      const persistedCount = tail.filter((turn) => resolveTurnId(turn) != null).length;
      numTurnsRolledBack = persistedCount > 0 ? persistedCount : tail.length;
    } else {
      throw new Error("Either turns or numTurns is required for thread/rollback.");
    }

    if (numTurnsRolledBack > 0) {
      const rollbackParams: ThreadRollbackParams = {
        threadId,
        numTurns: numTurnsRolledBack,
      };
      rollbackResponse = await request(
        REQUEST_METHOD.THREAD_ROLLBACK,
        rollbackParams as unknown as Record<string, unknown>
      );
    }
  }

  const input: TurnUserInputItem[] = [];
  if (trimmedText) {
    input.push({ type: "text", text: editedText, text_elements: [] });
  }
  for (const attachment of preservedAttachments) {
    input.push(attachment);
  }

  const resolvedCwd =
    revertResponse?.thread?.cwd ?? rollbackResponse?.thread?.cwd ?? cwd ?? undefined;

  const turnPayload: TurnStartParams = {
    ...(turnStartExtras ?? {}),
    threadId,
    input,
    ...(resolvedCwd ? { cwd: resolvedCwd } : {}),
    ...(clientUserMessageId ? { clientUserMessageId } : {}),
    turnTrigger: "edit_user_message",
  };

  const turnStartResponse = await request(
    REQUEST_METHOD.TURN_START,
    turnPayload as unknown as Record<string, unknown>
  );

  return {
    strategy,
    numTurnsRolledBack,
    beforeTurnId,
    revertResponse,
    rollbackResponse,
    turnStartResponse,
    input,
  };
}

/* ------------------------------------------------------------------ */
/* Plan Implementation Confirmation (Official 388269 `IpGh.ta`)        */
/* ------------------------------------------------------------------ */

export function buildCollaborationModePayload(
  mode: CollaborationModeName,
  options?: {
    model?: string | null;
    reasoningEffort?: string | null;
    developerInstructions?: string | null;
  }
): CollaborationModePayload {
  return {
    mode,
    settings: {
      model: options?.model ?? null,
      reasoning_effort: options?.reasoningEffort ?? null,
      developer_instructions: options?.developerInstructions ?? null,
    },
  };
}

export interface ImplementPlanTurnOptions {
  request: RpcRequestFn;
  threadId: string;
  cwd?: string | null;
  model?: string | null;
  reasoningEffort?: string | null;
  developerInstructions?: string | null;
  serviceTier?: string | null;
  /** Original plan content emitted by the model. */
  originalPlanContent?: string | null;
  /** Optional user-edited plan content; if modified, sends `PLEASE IMPLEMENT THIS PLAN:\n...`. */
  editedPlanContent?: string | null;
  /** Whether to issue `thread/settings/update` switching `collaborationMode` to `"default"` first (default true). */
  updateThreadSettings?: boolean;
  /** Optional local state callback invoked when collaboration mode switches to `"default"`. */
  onCollaborationModeChange?: (mode: CollaborationModeName) => void;
  /** Additional valid `turn/start` fields (permissions, sandboxPolicy, etc.). */
  turnStartExtras?: Partial<TurnStartParams>;
}

export interface ImplementPlanTurnResult {
  promptText: string;
  collaborationMode: CollaborationModePayload;
  settingsResponse: any | null;
  turnStartResponse: any;
}

export async function implementPlanTurn(
  options: ImplementPlanTurnOptions
): Promise<ImplementPlanTurnResult> {
  const {
    request,
    threadId,
    cwd,
    model,
    reasoningEffort,
    developerInstructions,
    serviceTier,
    originalPlanContent,
    editedPlanContent,
    updateThreadSettings = true,
    onCollaborationModeChange,
    turnStartExtras,
  } = options;

  if (!threadId) {
    throw new Error("threadId is required to implement a plan.");
  }

  const hasEditedPlan =
    typeof editedPlanContent === "string" &&
    editedPlanContent.trim().length > 0 &&
    editedPlanContent !== (originalPlanContent ?? "");

  const promptText = hasEditedPlan
    ? `${IMPLEMENT_PLAN_EDITED_PREFIX}\n${editedPlanContent}`
    : IMPLEMENT_PLAN_DEFAULT_PROMPT;

  const collaborationMode = buildCollaborationModePayload("default", {
    model,
    reasoningEffort,
    developerInstructions,
  });

  let settingsResponse: any | null = null;
  if (updateThreadSettings) {
    settingsResponse = await request(REQUEST_METHOD.THREAD_SETTINGS_UPDATE, {
      threadId,
      collaborationMode,
    });
  }
  onCollaborationModeChange?.("default");

  const turnPayload: TurnStartParams = {
    ...(turnStartExtras ?? {}),
    threadId,
    ...(cwd ? { cwd } : {}),
    ...(model ? { model } : {}),
    ...(reasoningEffort !== undefined ? { effort: reasoningEffort } : {}),
    ...(serviceTier !== undefined ? { serviceTier } : {}),
    collaborationMode,
    turnTrigger: "plan_implementation",
    input: [{ type: "text", text: promptText, text_elements: [] }],
  };

  const turnStartResponse = await request(
    REQUEST_METHOD.TURN_START,
    turnPayload as unknown as Record<string, unknown>
  );

  return {
    promptText,
    collaborationMode,
    settingsResponse,
    turnStartResponse,
  };
}

export interface PlanFeedbackTurnOptions {
  request: RpcRequestFn;
  threadId: string;
  feedbackText: string;
  cwd?: string | null;
  model?: string | null;
  reasoningEffort?: string | null;
  developerInstructions?: string | null;
  serviceTier?: string | null;
  turnStartExtras?: Partial<TurnStartParams>;
}

export async function submitPlanFeedbackTurn(
  options: PlanFeedbackTurnOptions
): Promise<{ collaborationMode: CollaborationModePayload; turnStartResponse: any }> {
  const {
    request,
    threadId,
    feedbackText,
    cwd,
    model,
    reasoningEffort,
    developerInstructions,
    serviceTier,
    turnStartExtras,
  } = options;

  const trimmed = feedbackText.trim();
  if (!trimmed) {
    throw new Error("Plan feedback cannot be empty.");
  }

  const collaborationMode = buildCollaborationModePayload("plan", {
    model,
    reasoningEffort,
    developerInstructions,
  });

  const turnPayload: TurnStartParams = {
    ...(turnStartExtras ?? {}),
    threadId,
    ...(cwd ? { cwd } : {}),
    ...(model ? { model } : {}),
    ...(reasoningEffort !== undefined ? { effort: reasoningEffort } : {}),
    ...(serviceTier !== undefined ? { serviceTier } : {}),
    collaborationMode,
    turnTrigger: "plan_feedback",
    input: [{ type: "text", text: trimmed, text_elements: [] }],
  };

  const turnStartResponse = await request(
    REQUEST_METHOD.TURN_START,
    turnPayload as unknown as Record<string, unknown>
  );

  return { collaborationMode, turnStartResponse };
}

export async function dismissPlanConfirmation(options: {
  request: RpcRequestFn;
  threadId: string;
  model?: string | null;
  reasoningEffort?: string | null;
  developerInstructions?: string | null;
  onCollaborationModeChange?: (mode: CollaborationModeName) => void;
}): Promise<{ collaborationMode: CollaborationModePayload; settingsResponse: any }> {
  const {
    request,
    threadId,
    model,
    reasoningEffort,
    developerInstructions,
    onCollaborationModeChange,
  } = options;

  const collaborationMode = buildCollaborationModePayload("default", {
    model,
    reasoningEffort,
    developerInstructions,
  });

  const settingsResponse = await request(REQUEST_METHOD.THREAD_SETTINGS_UPDATE, {
    threadId,
    collaborationMode,
  });
  onCollaborationModeChange?.("default");
  return { collaborationMode, settingsResponse };
}
