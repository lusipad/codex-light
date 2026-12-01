import type { HookInfo, HooksListResult } from "./hooksClient";
import type { HookSourceId } from "./hooksSettingsModel";

export interface HookOutputEntryItem {
  kind: string;
  text: string;
}

export interface HookRunSummary {
  id: string;
  eventName: string;
  handlerType?: string;
  executionMode?: string;
  scope?: string;
  source: string;
  sourcePath?: string;
  displayOrder?: number;
  status: string;
  statusMessage?: string | null;
  startedAt?: number | null;
  completedAt?: number | null;
  durationMs?: number | null;
  entries: HookOutputEntryItem[];
}

export interface TurnHookRunRecord {
  id: string;
  run: HookRunSummary;
}

export interface TurnHookStatsRun {
  id: string;
  eventName: string;
  source: string;
  status: string;
  statusMessage: string | null;
  entries: HookOutputEntryItem[];
}

export interface TurnHookStats {
  count: number;
  blockedCount: number;
  blockedMessages: string[];
  blockedSources: string[];
  errorCount: number;
  entries: HookOutputEntryItem[];
  feedbackMessages: Array<{ source: string; text: string }>;
  runs: TurnHookStatsRun[];
}

export interface HookRuntimeSourceSelection {
  source: HookSourceId;
  projectRoot?: string;
  pluginId?: string | null;
}

export const HOOKS_CHANGED_EVENT = "codex:hooks-changed";

export function dispatchHooksChanged(): void {
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new CustomEvent(HOOKS_CHANGED_EVENT));
  }
}

export const HOOK_EVENT_LABELS: Record<string, string> = {
  preModelRequest: "PreModelRequest",
  postModelRequest: "PostModelRequest",
  preToolUse: "PreToolUse",
  permissionRequest: "PermissionRequest",
  postToolUse: "PostToolUse",
  preCompact: "PreCompact",
  postCompact: "PostCompact",
  sessionStart: "SessionStart",
  sessionEnd: "会话结束",
  userPromptSubmit: "UserPromptSubmit",
  subagentStart: "子智能体启动",
  subagentStop: "子智能体停止",
  stop: "Stop",
  interrupt: "中断",
};

export function formatHookEventLabel(eventName: string): string {
  return HOOK_EVENT_LABELS[eventName] ?? eventName;
}

export function normalizeHookSourceCategory(source?: string | null): HookSourceId {
  switch (source) {
    case "plugin":
    case "user":
    case "project":
    case "sessionFlags":
    case "unknown":
      return source;
    case "admin":
    case "system":
    case "mdm":
    case "cloudRequirements":
    case "cloudManagedConfig":
    case "legacyManagedConfigFile":
    case "legacyManagedConfigMdm":
      return "admin";
    default:
      return "unknown";
  }
}

export function formatHookRunStatus(status: string): string {
  switch (status) {
    case "running":
      return "运行中";
    case "completed":
      return "已完成";
    case "blocked":
      return "已阻止";
    case "failed":
      return "未成功";
    case "stopped":
      return "已停止";
    default:
      return "未知";
  }
}

export function formatHookStatsSource(source?: string | null): string {
  switch (normalizeHookSourceCategory(source)) {
    case "admin":
      return "管理员";
    case "user":
      return "用户";
    case "project":
      return "项目";
    case "plugin":
      return "插件";
    case "sessionFlags":
      return "会话";
    default:
      return "未知";
  }
}

export function formatHookReviewSource(hook: Pick<HookInfo, "source" | "pluginId">): string {
  const category = normalizeHookSourceCategory(hook.source);
  if (category === "plugin") {
    const shortName = hook.pluginId?.split("@")[0]?.trim();
    return shortName || "插件";
  }
  if (category === "project") return "当前项目";
  if (category === "user") return "用户配置";
  if (category === "admin") return "管理员配置";
  if (category === "sessionFlags") return "会话标记";
  return "未知来源";
}

export function formatHookOutputKind(kind: string): string {
  switch (kind) {
    case "warning":
      return "消息";
    case "feedback":
      return "反馈";
    case "error":
      return "错误";
    case "stop":
      return "停止原因";
    default:
      return "输出";
  }
}

export function formatHookNoOutputReason(status: string): string {
  switch (status) {
    case "blocked":
      return "钩子未提供原因";
    case "failed":
      return "钩子未提供错误详情";
    default:
      return "钩子未提供停止原因";
  }
}

export function formatHookItemTitle(hook: { statusMessage?: string | null }, index: number): string {
  const msg = hook.statusMessage?.trim();
  return msg ? `${index + 1} - ${msg}` : `钩子 ${index + 1}`;
}

export function normalizeComparableHookPath(value: string): string {
  let normalized = value.trim().replace(/\//g, "\\");
  if (normalized.startsWith("\\\\?\\")) normalized = normalized.slice(4);
  while (normalized.length > 1 && normalized.endsWith("\\") && !/^[A-Za-z]:\\$/.test(normalized)) {
    normalized = normalized.slice(0, -1);
  }
  return /^[A-Za-z]:/.test(normalized) || normalized.startsWith("\\\\")
    ? normalized.toLowerCase()
    : normalized;
}

export function normalizeHookRunNotification(
  params: unknown
): { threadId?: string; turnId?: string | null; run: HookRunSummary } | null {
  if (!params || typeof params !== "object") return null;
  const record = params as Record<string, unknown>;
  const rawRun = record.run;
  if (!rawRun || typeof rawRun !== "object") return null;
  const runObj = rawRun as Record<string, unknown>;
  const id = typeof runObj.id === "string" && runObj.id ? runObj.id : "";
  const eventName = typeof runObj.eventName === "string" ? runObj.eventName : "";
  if (!id || !eventName) return null;

  const entries: HookOutputEntryItem[] = Array.isArray(runObj.entries)
    ? runObj.entries
        .map((entry) => {
          if (!entry || typeof entry !== "object") return null;
          const item = entry as Record<string, unknown>;
          if (typeof item.text !== "string") return null;
          return { kind: typeof item.kind === "string" ? item.kind : "context", text: item.text };
        })
        .filter((entry): entry is HookOutputEntryItem => entry !== null)
    : [];

  return {
    threadId: typeof record.threadId === "string" ? record.threadId : undefined,
    turnId:
      typeof record.turnId === "string"
        ? record.turnId
        : record.turnId === null
          ? null
          : undefined,
    run: {
      id,
      eventName,
      handlerType: typeof runObj.handlerType === "string" ? runObj.handlerType : undefined,
      executionMode: typeof runObj.executionMode === "string" ? runObj.executionMode : undefined,
      scope: typeof runObj.scope === "string" ? runObj.scope : undefined,
      source: typeof runObj.source === "string" ? runObj.source : "unknown",
      sourcePath: typeof runObj.sourcePath === "string" ? runObj.sourcePath : undefined,
      displayOrder: typeof runObj.displayOrder === "number" ? runObj.displayOrder : undefined,
      status: typeof runObj.status === "string" ? runObj.status : "running",
      statusMessage: typeof runObj.statusMessage === "string" ? runObj.statusMessage : null,
      startedAt: typeof runObj.startedAt === "number" ? runObj.startedAt : null,
      completedAt: typeof runObj.completedAt === "number" ? runObj.completedAt : null,
      durationMs: typeof runObj.durationMs === "number" ? runObj.durationMs : null,
      entries,
    },
  };
}

function findLastIndex<T>(items: ReadonlyArray<T>, predicate: (item: T) => boolean): number {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (predicate(items[index])) return index;
  }
  return -1;
}

/**
 * Official 49792.d8d33ace73.js (offset 1458930) merge semantics for `hook/started` and `hook/completed`.
 */
export function upsertTurnHookRun(
  existing: ReadonlyArray<TurnHookRunRecord> | undefined,
  incoming: HookRunSummary
): TurnHookRunRecord[] {
  const list = existing ? [...existing] : [];
  const runningIdx = findLastIndex(
    list,
    (entry) => entry.run.id === incoming.id && entry.run.status === "running"
  );
  const matchIdx =
    runningIdx >= 0
      ? runningIdx
      : incoming.completedAt != null
        ? findLastIndex(
            list,
            (entry) => entry.run.id === incoming.id && entry.run.completedAt === incoming.completedAt
          )
        : -1;

  if (matchIdx >= 0) {
    list[matchIdx] = { id: list[matchIdx].id, run: incoming };
    return list;
  }

  const sameIdCount = list.filter((entry) => entry.run.id === incoming.id).length;
  const recordId = sameIdCount === 0 ? incoming.id : `${incoming.id}:${String(sameIdCount)}`;
  list.push({ id: recordId, run: incoming });
  return list;
}

/**
 * Official 761057.71d417d957.js (offset 86867) hook run stats aggregation.
 */
export function computeTurnHookStats(
  runs: ReadonlyArray<TurnHookRunRecord> | undefined
): TurnHookStats | null {
  if (!runs || runs.length === 0) return null;
  const entries: HookOutputEntryItem[] = [];
  const blockedMessages: string[] = [];
  const blockedSources: string[] = [];
  const feedbackMessages: Array<{ source: string; text: string }> = [];
  const completedRuns: TurnHookStatsRun[] = [];
  let blockedCount = 0;
  let errorCount = 0;

  for (const { id, run } of runs) {
    if (run.status === "running") continue;
    const runEntries: HookOutputEntryItem[] = [];
    const feedbackTexts: string[] = [];

    for (const entry of run.entries) {
      if (entry.kind === "error" || entry.kind === "feedback" || entry.kind === "stop") {
        const item = { kind: entry.kind, text: entry.text };
        entries.push(item);
        runEntries.push(item);
        if (entry.kind === "feedback") {
          const trimmed = entry.text.trim();
          if (trimmed.length > 0) feedbackTexts.push(trimmed);
        }
      } else if (entry.kind === "warning") {
        entries.push({ kind: entry.kind, text: entry.text });
        runEntries.push({ kind: "warning", text: entry.text });
      }
    }

    if (run.status === "blocked") {
      blockedCount += 1;
      if (run.eventName === "userPromptSubmit") {
        blockedSources.push(run.source);
        blockedMessages.push(...feedbackTexts);
      }
    } else if (run.status === "failed") {
      errorCount += 1;
    }

    if (run.eventName === "stop") {
      feedbackMessages.push(...feedbackTexts.map((text) => ({ source: run.source, text })));
    }

    completedRuns.push({
      id,
      eventName: run.eventName,
      source: run.source,
      status: run.status,
      statusMessage: run.statusMessage?.trim() || null,
      entries: runEntries,
    });
  }

  if (completedRuns.length === 0) return null;
  return {
    count: completedRuns.length,
    blockedCount,
    blockedMessages,
    blockedSources,
    errorCount,
    entries,
    feedbackMessages,
    runs: completedRuns,
  };
}

export function hasRunningHooks(runs: ReadonlyArray<TurnHookRunRecord> | undefined): boolean {
  return Boolean(runs?.some((entry) => entry.run.status === "running"));
}

export function getRunningHookLabel(runs: ReadonlyArray<TurnHookRunRecord> | undefined): string | null {
  if (!runs || runs.length === 0) return null;
  const active = runs.filter((entry) => entry.run.status === "running");
  if (active.length === 0) return null;
  const latest = active[active.length - 1].run;
  const msg = latest.statusMessage?.trim();
  if (msg) return msg;
  return formatHookEventLabel(latest.eventName);
}

/**
 * Official 407859.bb57f12697.js#n0 + 136096#vNmV.LX deep-link resolver.
 */
export function resolveHookSourceDeepLink(
  sources: ReadonlyArray<string> | undefined,
  cwd?: string | null
): HookRuntimeSourceSelection | null {
  if (!sources || sources.length === 0) return null;
  const categories = new Set<HookSourceId>(sources.map((src) => normalizeHookSourceCategory(src)));
  if (categories.size !== 1) return null;
  const only = categories.values().next().value;
  if (!only) return null;
  if (only === "project") {
    const trimmed = cwd?.trim();
    return trimmed ? { source: "project", projectRoot: trimmed } : null;
  }
  return { source: only };
}

/**
 * Official `HookPromptThreadItem` uses `fragments: [{ hookRunId, text }]` (no `hookName`).
 */
export function formatHookPromptItemText(
  item:
    | {
        fragments?: Array<{ hookRunId?: string; text?: string } | null>;
        text?: string;
        hookName?: string;
      }
    | null
    | undefined
): string {
  if (!item) return "";
  if (Array.isArray(item.fragments)) {
    const joined = item.fragments
      .map((fragment) => (typeof fragment?.text === "string" ? fragment.text.trim() : ""))
      .filter(Boolean)
      .join("\n");
    if (joined) return joined;
  }
  if (typeof item.text === "string" && item.text.trim()) {
    return item.text.trim();
  }
  if (typeof item.hookName === "string" && item.hookName.trim()) {
    return item.hookName.trim();
  }
  return "";
}

/**
 * Official 383534.b917b415e1.js#W3Gk filter for Composer unreviewed hook badge:
 * enabled && !isManaged && (untrusted || modified), scoped to active cwd and deduped by key.
 */
export function filterUnreviewedComposerHooks(
  data: HooksListResult | null | undefined,
  cwd: string | null | undefined
): HookInfo[] {
  if (!data || !Array.isArray(data.groups)) return [];
  const trimmedCwd = cwd?.trim() || "";
  const targetCwd = trimmedCwd ? normalizeComparableHookPath(trimmedCwd) : null;
  const seen = new Set<string>();
  const result: HookInfo[] = [];

  for (const group of data.groups) {
    if (targetCwd && normalizeComparableHookPath(group.cwd) !== targetCwd) continue;
    for (const hook of group.hooks) {
      if (!targetCwd && normalizeHookSourceCategory(hook.source) === "project") continue;
      const needsReview = hook.trustStatus === "untrusted" || hook.trustStatus === "modified";
      const isManaged = hook.isManaged === true || hook.trustStatus === "managed";
      if (!hook.enabled || isManaged || !needsReview) continue;
      if (seen.has(hook.id)) continue;
      seen.add(hook.id);
      result.push(hook);
    }
  }
  return result;
}
