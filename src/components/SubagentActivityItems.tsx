import React, { useMemo, useState } from "react";
import type { TurnItem } from "../types";
import {
  extractAgentPathDisplayName,
  resolveSubagentDisplayName,
  resolveSubagentRole,
  type CollabAgentState,
  type CollabAgentStatus,
  type CollabAgentTool,
  type CollabAgentToolCallStatus,
  type SubagentThreadRecord,
  type ThreadSummaryLike,
} from "../subagents";
import { SubagentAvatar } from "./SubagentAvatar";
import "./SubagentActivityItems.css";

/* ==========================================================================
   Official 26.1120 Parent-Thread Subagent Activity Renderers
   Mirrors chunk 407859: MultiAgentActionItem (E/O), SubagentActivityRow (LjwQ),
   and SubagentActivityGroup (ZA). Borderless P10 activity styling.
   ========================================================================== */

export type SubagentLookupMap =
  | ReadonlyMap<string, Partial<SubagentThreadRecord> | ThreadSummaryLike>
  | Record<string, Partial<SubagentThreadRecord> | ThreadSummaryLike>;

export interface MultiAgentActionItemProps {
  item: TurnItem;
  subagentLookup?: SubagentLookupMap;
  parentModel?: string | null;
  modelSourceItems?: ReadonlyArray<TurnItem>;
  onOpenSubagent?: (threadId: string, displayName?: string) => void;
  defaultExpanded?: boolean;
}

export interface SubagentActivityRowProps {
  item: TurnItem;
  subagentLookup?: SubagentLookupMap;
  onOpenSubagent?: (threadId: string, displayName?: string) => void;
}

export interface SubagentActivityGroupProps {
  items: ReadonlyArray<TurnItem>;
  subagentLookup?: SubagentLookupMap;
  parentModel?: string | null;
  onOpenSubagent?: (threadId: string, displayName?: string) => void;
  defaultExpanded?: boolean;
}

function lookupThread(
  map: SubagentLookupMap | undefined,
  threadId: string
): Partial<SubagentThreadRecord> | ThreadSummaryLike | null {
  if (!map) return null;
  if (map instanceof Map) return map.get(threadId) ?? null;
  return (map as Record<string, Partial<SubagentThreadRecord> | ThreadSummaryLike>)[threadId] ?? null;
}

function normalizeCallStatus(raw: unknown): CollabAgentToolCallStatus {
  const s = String(raw || "completed");
  if (s === "inProgress" || s === "running") return "inProgress";
  if (s === "failed" || s === "errored") return "failed";
  if (s === "interrupted" || s === "cancelled") return "interrupted";
  return "completed";
}

function normalizeToolName(raw: unknown): CollabAgentTool {
  const value = String(raw || "spawnAgent");
  const valid: ReadonlySet<string> = new Set([
    "spawnAgent",
    "sendInput",
    "resumeAgent",
    "wait",
    "closeAgent",
    "sendMessage",
    "followupTask",
    "interruptAgent",
    "listAgents",
  ]);
  return (valid.has(value) ? value : "spawnAgent") as CollabAgentTool;
}

const TOOL_VERBS_ZH: Record<
  CollabAgentTool,
  { inProgress: string; completed: string; failed: string }
> = {
  spawnAgent: { inProgress: "创建中", completed: "已创建", failed: "创建失败" },
  sendInput: { inProgress: "正在发送消息", completed: "已发送消息", failed: "无法发送消息" },
  sendMessage: { inProgress: "正在发送消息", completed: "已发送消息", failed: "无法发送消息" },
  followupTask: { inProgress: "正在发送消息", completed: "已发送消息", failed: "无法发送消息" },
  resumeAgent: { inProgress: "正在恢复", completed: "已恢复", failed: "无法恢复" },
  closeAgent: { inProgress: "正在关闭", completed: "已关闭", failed: "无法关闭" },
  wait: { inProgress: "正在等待", completed: "已等待", failed: "等待未成功" },
  interruptAgent: { inProgress: "正在中断", completed: "已中断", failed: "中断未成功" },
  // Note: Official 26.1120 zh-CN locale mistranslates Listing/Listed as "房源"/"挂牌";
  // we intentionally use semantically accurate Chinese while documenting the delta in P14 spec.
  listAgents: { inProgress: "正在列出", completed: "已列出", failed: "列出未成功" },
};

export function formatMultiAgentActionVerb(
  tool: CollabAgentTool | string,
  status: CollabAgentToolCallStatus | string
): string {
  const normalizedStatus = normalizeCallStatus(status);
  if (normalizedStatus === "interrupted") return "已中断";
  const normalizedTool = normalizeToolName(tool);
  return TOOL_VERBS_ZH[normalizedTool][normalizedStatus];
}

const AGENT_STATE_LABELS_ZH: Record<CollabAgentStatus, string> = {
  pendingInit: "待定初始化",
  running: "正在运行",
  interrupted: "已中断",
  shutdown: "关闭",
  completed: "已完成",
  errored: "出错",
  notFound: "找不到",
};

export function formatCollabAgentStateZh(status: unknown): string {
  const key = String(status || "") as CollabAgentStatus;
  return AGENT_STATE_LABELS_ZH[key] ?? (key || "未知");
}

export function formatSubagentActivitySummaryZh(
  displayName: string,
  displayStatus: string
): string {
  const name = displayName.trim() || "智能体";
  switch (displayStatus) {
    case "active":
    case "started":
      return `${name} 开始工作`;
    case "updated":
    case "interacted":
      return `${name} 已更新`;
    case "interrupted":
      return `${name} 已中断`;
    case "failed":
    case "errored":
      return `${name} 未成功`;
    case "stopped":
    case "shutdown":
      return `${name} 已停止`;
    case "unavailable":
    case "notFound":
      return `${name} 不可用`;
    case "completed":
    case "done":
    default:
      return `${name} 已完成`;
  }
}

function collectTargetAgentIds(item: TurnItem): string[] {
  const receiverIds = Array.isArray(item.receiverThreadIds)
    ? item.receiverThreadIds.filter(
        (id: unknown): id is string => typeof id === "string" && id.trim().length > 0
      )
    : [];
  const stateKeys =
    item.agentsStates && typeof item.agentsStates === "object"
      ? Object.keys(item.agentsStates).filter((k) => k.trim().length > 0)
      : [];
  return Array.from(new Set([...receiverIds, ...stateKeys])).sort();
}

function buildSpawnModelMap(
  sourceItems: ReadonlyArray<TurnItem>,
  parentModel: string | null | undefined
): Map<string, string> {
  const map = new Map<string, string>();
  const fallbackModel = parentModel?.trim() || null;
  for (const entry of sourceItems) {
    if (entry.type !== "collabAgentToolCall" || entry.tool !== "spawnAgent") continue;
    const model =
      (typeof entry.model === "string" && entry.model.trim()) || fallbackModel;
    if (!model) continue;
    const receiverIds = Array.isArray(entry.receiverThreadIds) ? entry.receiverThreadIds : [];
    for (const id of receiverIds) {
      if (typeof id === "string" && id) map.set(id, model);
    }
  }
  return map;
}

function CollabAgentsIcon() {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="subagent-activity-icon"
    >
      <circle cx="5.5" cy="5.5" r="2.2" />
      <path d="M2 12.8c0-1.9 1.6-3.2 3.5-3.2s3.5 1.3 3.5 3.2" />
      <circle cx="11.2" cy="6.2" r="1.8" />
      <path d="M9.6 12.6c.4-1.3 1.4-2.2 2.7-2.2 1.1 0 2 .6 2.3 1.8" />
    </svg>
  );
}

function ChevronSvg({ expanded }: { expanded: boolean }) {
  return (
    <svg
      width={12}
      height={12}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`subagent-activity-chevron${expanded ? " is-expanded" : ""}`}
    >
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function SendMessageSvg() {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="subagent-activity-icon"
    >
      <path d="M14 2L7.2 8.8" />
      <path d="M14 2L9.6 14L7.2 8.8L2 6.4L14 2Z" />
    </svg>
  );
}

export const MultiAgentActionItem: React.FC<MultiAgentActionItemProps> = ({
  item,
  subagentLookup,
  parentModel,
  modelSourceItems,
  onOpenSubagent,
  defaultExpanded,
}) => {
  const tool = normalizeToolName(item.tool);
  const status = normalizeCallStatus(item.status);
  const isInProgress = status === "inProgress";
  const isFailed = status === "failed";
  const [expanded, setExpanded] = useState<boolean>(() =>
    defaultExpanded !== undefined ? defaultExpanded : isInProgress || isFailed
  );

  const targetIds = useMemo(() => collectTargetAgentIds(item), [item]);
  const spawnModelById = useMemo(
    () => buildSpawnModelMap(modelSourceItems ?? [item], parentModel),
    [modelSourceItems, item, parentModel]
  );

  const headerVerb = formatMultiAgentActionVerb(tool, status);
  const countLabel =
    targetIds.length === 0
      ? ""
      : targetIds.length === 1
        ? " 1 个智能体"
        : ` ${targetIds.length} 个智能体`;

  const prompt = typeof item.prompt === "string" ? item.prompt.trim() : "";
  const isSpawnWithPrompt = tool === "spawnAgent" && status === "completed" && prompt.length > 0;
  const isSendWithPrompt =
    (tool === "sendInput" || tool === "sendMessage" || tool === "followupTask") &&
    prompt.length > 0;
  const statesMap: Record<string, CollabAgentState> =
    item.agentsStates && typeof item.agentsStates === "object" ? item.agentsStates : {};

  const renderAgentRef = (agentId: string) => {
    const thread = lookupThread(subagentLookup, agentId);
    const displayName =
      resolveSubagentDisplayName({
        thread,
        conversationId: agentId,
        useGeneratedFallback: false,
      }) || "智能体";
    const role = resolveSubagentRole({ thread });
    const model =
      spawnModelById.get(agentId) ??
      (typeof thread?.model === "string" && thread.model.trim() ? thread.model.trim() : null) ??
      (typeof item.model === "string" && item.model.trim() ? item.model.trim() : null);
    const modelTooltip = model ? `使用 ${model}` : undefined;

    return (
      <span className="subagent-inline-agent" key={`agent-${agentId}`}>
        {onOpenSubagent ? (
          <button
            type="button"
            className="subagent-inline-agent-btn"
            title={modelTooltip ?? `打开子智能体 ${displayName}`}
            onClick={() => onOpenSubagent(agentId, displayName)}
          >
            {displayName}
          </button>
        ) : (
          <span className="subagent-inline-agent-name" title={modelTooltip}>
            {displayName}
          </span>
        )}
        {role && <span className="subagent-inline-agent-role"> ({role})</span>}
      </span>
    );
  };

  return (
    <div
      className="subagent-action-block"
      data-testid="multi-agent-action"
      data-collab-tool={tool}
      data-collab-status={status}
    >
      <button
        type="button"
        className="subagent-activity-trigger"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <CollabAgentsIcon />
        <span className={`subagent-activity-verb${isInProgress ? " subagent-shimmer-text" : ""}`}>
          {headerVerb}
        </span>
        {countLabel && <span className="subagent-activity-count">{countLabel}</span>}
        <ChevronSvg expanded={expanded} />
      </button>

      {expanded && (
        <div className="subagent-action-steps" data-testid="multi-agent-action-rows">
          {targetIds.length === 0 ? (
            <div className="subagent-action-row">{headerVerb}</div>
          ) : (
            targetIds.map((agentId) => {
              const agentNode = renderAgentRef(agentId);
              if (isSpawnWithPrompt) {
                return (
                  <div key={`row-${agentId}`} className="subagent-action-row subagent-action-row--flex">
                    <span className="subagent-action-prefix">
                      已使用以下指令创建 {agentNode}：
                    </span>
                    <span className="subagent-action-prompt" title={prompt}>
                      {prompt}
                    </span>
                  </div>
                );
              }
              if (isSendWithPrompt) {
                return (
                  <div key={`row-${agentId}`} className="subagent-action-row subagent-action-row--flex">
                    <span className="subagent-action-prefix">
                      {headerVerb} {agentNode}：
                    </span>
                    <span className="subagent-action-prompt" title={prompt}>
                      {prompt}
                    </span>
                  </div>
                );
              }

              const state = statesMap[agentId];
              let stateSuffix = "";
              if (tool !== "closeAgent" && tool !== "resumeAgent" && state?.status) {
                const stateZh = formatCollabAgentStateZh(state.status);
                const msg = typeof state.message === "string" ? state.message.trim() : "";
                stateSuffix = msg ? ` (${stateZh}: ${msg})` : ` (${stateZh})`;
              }

              return (
                <div key={`row-${agentId}`} className="subagent-action-row">
                  <span>{headerVerb} </span>
                  {agentNode}
                  {stateSuffix && <span className="subagent-action-state-suffix">{stateSuffix}</span>}
                </div>
              );
            })
          )}

          {!isSpawnWithPrompt && !isSendWithPrompt && prompt.length > 0 && (
            <div className="subagent-action-row subagent-action-meta-prompt">
              <span>输入：</span>
              <span className="subagent-action-meta-prompt-text">{prompt}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const SubagentActivityRow: React.FC<SubagentActivityRowProps> = ({
  item,
  subagentLookup,
  onOpenSubagent,
}) => {
  const agentThreadId = typeof item.agentThreadId === "string" ? item.agentThreadId : "";
  const thread = agentThreadId ? lookupThread(subagentLookup, agentThreadId) : null;
  const displayName =
    resolveSubagentDisplayName({
      thread,
      agentPath: typeof item.agentPath === "string" ? item.agentPath : null,
      fallbackName: typeof item.displayName === "string" ? item.displayName : null,
      conversationId: agentThreadId,
      useGeneratedFallback: false,
    }) || "智能体";

  if (item.isMessage) {
    const label =
      typeof item.displayName === "string" && item.displayName.trim()
        ? `已向 ${item.displayName.trim()} 发送消息`
        : "已向父代理发送消息";
    return (
      <div className="subagent-activity-row-wrap" data-testid="subagent-activity-row">
        <span className="subagent-activity-row-inner">
          <SendMessageSvg />
          <span className="subagent-activity-row-text">{label}</span>
        </span>
      </div>
    );
  }

  const displayStatus = String(item.displayStatus || item.kind || "started");
  const summaryText = formatSubagentActivitySummaryZh(displayName, displayStatus);
  const isRunning = displayStatus === "active" || displayStatus === "started";

  const content = (
    <span className="subagent-activity-row-inner">
      <SubagentAvatar seed={agentThreadId || displayName} size={16} />
      <span className={`subagent-activity-row-text${isRunning ? " subagent-shimmer-text" : ""}`}>
        {summaryText}
      </span>
    </span>
  );

  if (onOpenSubagent && agentThreadId) {
    return (
      <div className="subagent-activity-row-wrap">
        <button
          type="button"
          className="subagent-activity-row-btn"
          data-testid="subagent-activity-row"
          aria-label={`打开子智能体 ${displayName}`}
          onClick={() => onOpenSubagent(agentThreadId, displayName)}
        >
          {content}
        </button>
      </div>
    );
  }

  return (
    <div className="subagent-activity-row-wrap" data-testid="subagent-activity-row">
      {content}
    </div>
  );
};

function formatZhList(names: string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]}和${names[1]}`;
  return `${names.slice(0, -1).join("、")}和${names[names.length - 1]}`;
}

export const SubagentActivityGroup: React.FC<SubagentActivityGroupProps> = ({
  items,
  subagentLookup,
  parentModel,
  onOpenSubagent,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const summary = useMemo(() => {
    const agentNames = new Map<string, string | null>();
    const agentStatus = new Map<string, string>();

    for (const entry of items) {
      if (entry.type === "subAgentActivity" && typeof entry.agentThreadId === "string") {
        const id = entry.agentThreadId;
        const thread = lookupThread(subagentLookup, id);
        const name =
          resolveSubagentDisplayName({
            thread,
            agentPath: typeof entry.agentPath === "string" ? entry.agentPath : null,
            conversationId: id,
            useGeneratedFallback: false,
          }) ||
          extractAgentPathDisplayName(entry.agentPath) ||
          agentNames.get(id) ||
          null;
        agentNames.set(id, name);
        const kind = String(entry.displayStatus || entry.kind || "updated");
        agentStatus.set(id, kind === "started" ? "active" : kind === "interacted" ? "updated" : kind);
        continue;
      }

      if (entry.type === "collabAgentToolCall") {
        const ids = collectTargetAgentIds(entry);
        const states =
          entry.agentsStates && typeof entry.agentsStates === "object"
            ? (entry.agentsStates as Record<string, CollabAgentState>)
            : {};
        for (const id of ids) {
          const thread = lookupThread(subagentLookup, id);
          const name =
            resolveSubagentDisplayName({
              thread,
              conversationId: id,
              useGeneratedFallback: false,
            }) ||
            agentNames.get(id) ||
            null;
          agentNames.set(id, name);
          const st = states[id]?.status;
          if (st === "completed") agentStatus.set(id, "completed");
          else if (st === "interrupted") agentStatus.set(id, "interrupted");
          else if (st === "errored") agentStatus.set(id, "failed");
          else if (st === "shutdown") agentStatus.set(id, "stopped");
          else if (st === "running" || st === "pendingInit") agentStatus.set(id, "active");
          else if (!agentStatus.has(id)) {
            agentStatus.set(
              id,
              normalizeCallStatus(entry.status) === "inProgress" ? "active" : "updated"
            );
          }
        }
      }
    }

    const byStatus = new Map<string, Array<string | null>>();
    for (const [id, name] of agentNames.entries()) {
      const st = agentStatus.get(id) ?? "updated";
      const list = byStatus.get(st);
      if (list) list.push(name);
      else byStatus.set(st, [name]);
    }

    const parts: string[] = [];
    for (const [st, names] of byStatus.entries()) {
      const allNamed = names.every((n): n is string => typeof n === "string" && n.length > 0);
      const subject =
        names.length <= 3 && allNamed
          ? formatZhList(names)
          : `${names.length} 个智能体`;
      parts.push(formatSubagentActivitySummaryZh(subject, st));
    }

    const text = parts.length > 0 ? parts.join("、") : "智能体活动";
    const seeds = Array.from(agentNames.keys()).slice(0, 3);
    const hasActive = Array.from(agentStatus.values()).some((s) => s === "active");
    return { text, seeds, hasActive };
  }, [items, subagentLookup]);

  if (items.length === 0) return null;
  if (items.length === 1) {
    const only = items[0];
    if (only.type === "subAgentActivity") {
      return (
        <SubagentActivityRow
          item={only}
          subagentLookup={subagentLookup}
          onOpenSubagent={onOpenSubagent}
        />
      );
    }
    return (
      <MultiAgentActionItem
        item={only}
        subagentLookup={subagentLookup}
        parentModel={parentModel}
        onOpenSubagent={onOpenSubagent}
      />
    );
  }

  return (
    <div className="subagent-group-block" data-testid="subagent-activity-group">
      <button
        type="button"
        className="subagent-activity-trigger"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        {summary.seeds.length > 0 ? (
          <span className="subagent-group-avatars">
            {summary.seeds.map((seed) => (
              <SubagentAvatar key={seed} seed={seed} size={14} />
            ))}
          </span>
        ) : (
          <CollabAgentsIcon />
        )}
        <span
          className={`subagent-group-summary${summary.hasActive ? " subagent-shimmer-text" : ""}`}
          title={summary.text}
        >
          {summary.text}
        </span>
        <ChevronSvg expanded={expanded} />
      </button>

      {expanded && (
        <div className="subagent-action-steps" data-testid="turn-subagent-calls">
          {items.map((entry, idx) =>
            entry.type === "subAgentActivity" ? (
              <SubagentActivityRow
                key={entry.id || `sa-${idx}`}
                item={entry}
                subagentLookup={subagentLookup}
                onOpenSubagent={onOpenSubagent}
              />
            ) : (
              <MultiAgentActionItem
                key={entry.id || `ma-${idx}`}
                item={entry}
                subagentLookup={subagentLookup}
                parentModel={parentModel}
                modelSourceItems={items}
                onOpenSubagent={onOpenSubagent}
              />
            )
          )}
        </div>
      )}
    </div>
  );
};
