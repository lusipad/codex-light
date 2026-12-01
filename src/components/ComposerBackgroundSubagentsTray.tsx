import React, { useMemo, useState } from "react";
import type { SubagentRow } from "../subagents";
import { SubagentAvatar } from "./SubagentAvatar";
import "./ComposerBackgroundSubagentsTray.css";

/* ==========================================================================
   Official 26.1120 Composer Background Subagents Tray (Chunk 993845 aV / aX)
   Docked above ComposerBox in the Composer Rail.
   ========================================================================== */

export interface ComposerBackgroundSubagentsTrayProps {
  rows: ReadonlyArray<SubagentRow>;
  agentCount?: number;
  canStopAll?: boolean;
  isStopAllDisabled?: boolean;
  onOpenSubagent: (row: SubagentRow) => void;
  onStopAll?: () => void | Promise<void>;
  defaultExpanded?: boolean;
}

function formatRowStatusZh(status: SubagentRow["status"]): string {
  switch (status) {
    case "active":
      return "正在运行";
    case "waiting":
      return "正在等待指示";
    case "done":
    default:
      return "已完成";
  }
}

function buildRowTooltip(row: SubagentRow): string | undefined {
  const parts: string[] = [];
  if (row.agentRole) parts.push(row.agentRole);
  const model = row.spawnModel ?? row.model;
  if (model) parts.push(`使用 ${model}`);
  return parts.length > 0 ? parts.join("\n") : undefined;
}

function SubagentsTrayIcon() {
  return (
    <svg
      width={12}
      height={12}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="composer-subagents-leading-icon"
    >
      <circle cx="5.5" cy="5.5" r="2.2" />
      <path d="M2 12.8c0-1.9 1.6-3.2 3.5-3.2s3.5 1.3 3.5 3.2" />
      <circle cx="11.3" cy="6.2" r="1.8" />
      <path d="M9.7 12.6c.4-1.3 1.4-2.2 2.7-2.2 1.1 0 2 .6 2.3 1.8" />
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
      className={`composer-subagents-chevron${expanded ? " is-expanded" : ""}`}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function StopSquareSvg() {
  return (
    <svg
      width={10}
      height={10}
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="8" height="8" rx="1.6" />
    </svg>
  );
}

export const ComposerBackgroundSubagentsTray: React.FC<ComposerBackgroundSubagentsTrayProps> = ({
  rows,
  agentCount,
  canStopAll,
  isStopAllDisabled = false,
  onOpenSubagent,
  onStopAll,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const visibleRows = useMemo(
    () => rows.filter((row) => row.displayName.trim().length > 0),
    [rows]
  );

  const computedCanStopAll =
    canStopAll !== undefined
      ? canStopAll
      : visibleRows.some((row) => row.canInteract && row.status !== "done");

  const totals = useMemo(() => {
    let linesAdded = 0;
    let linesRemoved = 0;
    for (const row of rows) {
      linesAdded += row.diffStats?.linesAdded ?? 0;
      linesRemoved += row.diffStats?.linesRemoved ?? 0;
    }
    return { linesAdded, linesRemoved };
  }, [rows]);

  if (visibleRows.length === 0 && !computedCanStopAll) {
    return null;
  }

  const count = agentCount ?? visibleRows.length;
  const collapsedSummary = `${count} 个后台智能体`;
  const headerTitle = expanded
    ? `${collapsedSummary} （使用 @ 标记智能体）`
    : collapsedSummary;
  const toggleLabel = expanded ? "收起后台智能体的详情" : "展开后台智能体详情";
  const hasAggregateDiff = totals.linesAdded !== 0 || totals.linesRemoved !== 0;

  return (
    <section
      className="composer-subagents-tray"
      data-testid="composer-background-subagents-tray"
      data-expanded={expanded ? "true" : "false"}
      aria-label={collapsedSummary}
    >
      <div className="composer-subagents-header">
        <button
          type="button"
          className="composer-subagents-toggle"
          aria-expanded={expanded}
          aria-label={toggleLabel}
          onClick={() => setExpanded((prev) => !prev)}
        >
          <SubagentsTrayIcon />
          <span className="composer-subagents-title">{headerTitle}</span>
          <ChevronSvg expanded={expanded} />
        </button>

        <div className="composer-subagents-header-right">
          {hasAggregateDiff && (
            <span className="composer-subagents-diff composer-subagents-diff--mono">
              {totals.linesAdded > 0 && <span>+{totals.linesAdded}</span>}
              {totals.linesRemoved > 0 && <span>-{totals.linesRemoved}</span>}
            </span>
          )}
          {computedCanStopAll && onStopAll && (
            <button
              type="button"
              className={`composer-subagents-stop-btn${isStopAllDisabled ? " is-loading" : ""}`}
              aria-label="全部停止"
              title="停止此聊天中的所有子智能体"
              disabled={isStopAllDisabled}
              onClick={() => {
                void onStopAll();
              }}
            >
              <StopSquareSvg />
            </button>
          )}
        </div>
      </div>

      {expanded && visibleRows.length > 0 && (
        <ul className="composer-subagents-list" data-testid="composer-background-subagents-list">
          {visibleRows.map((row) => {
            const statusText = formatRowStatusZh(row.status);
            const tooltip = buildRowTooltip(row);
            const hasDiff =
              row.diffStats != null &&
              (row.diffStats.linesAdded > 0 || row.diffStats.linesRemoved > 0);
            return (
              <li key={row.conversationId} className="composer-subagents-item">
                <button
                  type="button"
                  className="composer-subagents-row-btn"
                  title={tooltip}
                  onClick={() => onOpenSubagent(row)}
                >
                  <span className="composer-subagents-row-agent">
                    <SubagentAvatar seed={row.conversationId} size={12} />
                    <span className="composer-subagents-row-name">{row.displayName}</span>
                  </span>
                  <span
                    className={`composer-subagents-row-status${
                      row.status === "active" ? " subagent-shimmer-text" : ""
                    }`}
                  >
                    {statusText}
                  </span>
                </button>
                {hasDiff && row.diffStats && (
                  <span className="composer-subagents-diff">
                    {row.diffStats.linesAdded > 0 && (
                      <span className="composer-subagents-diff-add">
                        +{row.diffStats.linesAdded}
                      </span>
                    )}
                    {row.diffStats.linesRemoved > 0 && (
                      <span className="composer-subagents-diff-del">
                        -{row.diffStats.linesRemoved}
                      </span>
                    )}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
