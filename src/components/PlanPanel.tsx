import React, { useEffect, useRef, useState } from "react";
import { copyTextToClipboard } from "../clipboard";
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, CopyIcon, DownloadIcon, XIcon } from "./Icons";
import { MarkdownView } from "./MarkdownView";
import "./PlanPanel.css";
import "./OutputActivityCards.css";

export interface PlanStep {
  id?: string;
  step?: string;
  title?: string;
  status?: string;
}

export interface PlanPanelProps {
  steps: PlanStep[];
  title?: string;
  explanation?: string | null;
  defaultCollapsed?: boolean;
  isComplete?: boolean;
}

type PlanStepStatus = "pending" | "inProgress" | "completed" | "failed";

const STATUS_LABELS: Record<PlanStepStatus, string> = {
  pending: "待处理",
  inProgress: "进行中",
  completed: "已完成",
  failed: "失败",
};

function normalizeStepStatus(status?: string): PlanStepStatus {
  const value = (status || "").trim().toLowerCase();
  if (
    value === "inprogress" ||
    value === "in_progress" ||
    value === "in-progress" ||
    value === "running" ||
    value === "active" ||
    value === "started" ||
    value === "working"
  ) {
    return "inProgress";
  }
  if (
    value === "completed" ||
    value === "complete" ||
    value === "done" ||
    value === "success" ||
    value === "succeeded" ||
    value === "finished"
  ) {
    return "completed";
  }
  if (
    value === "failed" ||
    value === "failure" ||
    value === "error" ||
    value === "cancelled" ||
    value === "canceled" ||
    value === "aborted"
  ) {
    return "failed";
  }
  return "pending";
}

function stepText(step: PlanStep): string {
  const text = (step.step || step.title || "").trim();
  return text || "未命名步骤";
}

function PlanDonutRing({ percent, complete }: { percent: number; complete: boolean }) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const radius = 6;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);
  return (
    <span
      className={`plan-donut-icon${complete ? " is-complete" : ""}`}
      aria-hidden="true"
    >
      <svg width={16} height={16} viewBox="0 0 16 16" fill="none">
        <circle
          cx="8"
          cy="8"
          r={radius}
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeWidth="1.8"
        />
        <circle
          cx="8"
          cy="8"
          r={radius}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 8 8)"
        />
      </svg>
    </span>
  );
}

function StepStatusIcon({ status }: { status: PlanStepStatus }) {
  if (status === "completed") {
    return (
      <span className="plan-step-icon plan-step-icon--completed" aria-hidden="true">
        <CheckIcon size={11} />
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="plan-step-icon plan-step-icon--failed" aria-hidden="true">
        <XIcon size={11} />
      </span>
    );
  }
  if (status === "inProgress") {
    return (
      <span className="plan-step-icon plan-step-icon--in-progress" aria-hidden="true">
        <span className="plan-step-spinner" />
      </span>
    );
  }
  return <span className="plan-step-icon plan-step-icon--pending" aria-hidden="true" />;
}

/**
 * Official 26.1120 `nB1X` Todo progress capsule (`第 X / Y 步` + blue donut ring) with expandable step list.
 */
export const PlanPanel: React.FC<PlanPanelProps> = ({
  steps,
  title = "计划进度",
  explanation,
  defaultCollapsed = true,
  isComplete = false,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(defaultCollapsed);

  const items = Array.isArray(steps) ? steps : [];
  const totalCount = items.length;
  const completedCount = items.filter(
    (step) => normalizeStepStatus(step.status) === "completed"
  ).length;
  const activeIdx = items.findIndex((step) => normalizeStepStatus(step.status) === "inProgress");
  const nextIncompleteIdx = items.findIndex(
    (step) => normalizeStepStatus(step.status) !== "completed"
  );
  const focusIdx =
    activeIdx >= 0 ? activeIdx : nextIncompleteIdx >= 0 ? nextIncompleteIdx : totalCount - 1;
  const currentStepNumber = totalCount > 0 ? Math.max(1, focusIdx + 1) : 0;
  const allComplete = isComplete || (totalCount > 0 && completedCount >= totalCount);
  const progressPercent = allComplete
    ? 100
    : totalCount > 0
      ? Math.round((completedCount / totalCount) * 100)
      : 0;
  const focusStepLabel = focusIdx >= 0 && items[focusIdx] ? stepText(items[focusIdx]) : "";
  const counterLabel =
    totalCount > 0
      ? allComplete
        ? `已完成 ${completedCount} / ${totalCount} 步`
        : `第 ${currentStepNumber} / ${totalCount} 步`
      : title;

  return (
    <section
      className={`plan-panel${collapsed ? " is-collapsed" : ""}`}
      aria-label={title}
      data-plan-todo-panel="true"
    >
      <div className="plan-panel-header">
        <button
          type="button"
          className="plan-panel-header-btn"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((prev) => !prev)}
          title={collapsed ? "展开计划步骤" : "收起计划步骤"}
        >
          <PlanDonutRing percent={progressPercent} complete={allComplete} />
          <span className="plan-panel-step-counter" data-plan-step-counter="true">
            {counterLabel}
          </span>
          {collapsed && focusStepLabel && (
            <span className="plan-panel-active-step" title={focusStepLabel}>
              {focusStepLabel}
            </span>
          )}
          <span className="plan-panel-chevron" aria-hidden="true">
            {collapsed ? <ChevronRightIcon size={12} /> : <ChevronDownIcon size={12} />}
          </span>
        </button>
      </div>

      {!collapsed && (
        <div className="plan-panel-body">
          {explanation && <div className="plan-panel-explanation">{explanation}</div>}
          <div
            className="plan-panel-progress"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={totalCount}
            aria-valuenow={completedCount}
            aria-label={`计划进度：已完成 ${completedCount} / ${totalCount} 步`}
          >
            <div
              className={`plan-panel-progress-fill${allComplete ? " is-complete" : ""}`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {totalCount === 0 ? (
            <div className="plan-panel-empty">暂无执行步骤</div>
          ) : (
            <ol className="plan-panel-steps">
              {items.map((step, index) => {
                const status = normalizeStepStatus(step.status);
                const key = step.id || `plan-step-${index}`;
                return (
                  <li className={`plan-step plan-step--${status}`} key={key}>
                    <StepStatusIcon status={status} />
                    <span className="plan-step-text">{stepText(step)}</span>
                    <span className="plan-panel-sr-only">{`（${STATUS_LABELS[status]}）`}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </section>
  );
};

/* --------------------------------------------------------------------------
   ProposedPlanCard — Official 26.1120 `895612 :: CQTg`
   Matches output-turn2-bottom-dark-1280x860.png:
   rounded card (r=16px), header with lightbulb + title + 4 ghost icons
   (Download PLAN.md, Copy, Feedback [honestly disabled when unsupported],
   Expand/Collapse), Markdown preview body with bottom gradient fade when collapsed.
   -------------------------------------------------------------------------- */

export interface ProposedPlanCardProps {
  content: string;
  title?: string;
  completed?: boolean;
  defaultCollapsed?: boolean;
  onDownload?: (content: string) => void | Promise<void>;
  onCopy?: (content: string) => void | Promise<void>;
  /** When omitted, the feedback icon remains honestly disabled with a tooltip. */
  onFeedback?: () => void;
  /** Optional side-panel expand handler; when omitted, toggles inline full-height preview. */
  onOpenInSidePanel?: () => void;
  onOpenFile?: (path: string) => void;
  /** Optional custom Markdown renderer (defaults to MarkdownView). */
  renderMarkdown?: (content: string) => React.ReactNode;
}

function LightbulbIconSvg() {
  return (
    <svg
      width={15}
      height={15}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
      <path d="M9 18h6" />
      <path d="M10 22h4" />
    </svg>
  );
}

function FeedbackIconSvg() {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 10v12" />
      <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
    </svg>
  );
}

function ExpandDiagonalIconSvg() {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12.5 3.5h4v4a.65.65 0 0 1-1.3 0V5.72l-3.24 3.24a.65.65 0 1 1-.92-.92l3.24-3.24H12.5a.65.65 0 0 1 0-1.3ZM7.5 16.5h-4v-4a.65.65 0 0 1 1.3 0v1.78l3.24-3.24a.65.65 0 1 1 .92.92L5.72 15.2H7.5a.65.65 0 0 1 0 1.3Z" />
    </svg>
  );
}

function CollapseDiagonalIconSvg() {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M7.335 16v-3.335H4a.665.665 0 1 1 0-1.33h4c.367 0 .665.298.665.665v4a.665.665 0 1 1-1.33 0Zm4-12a.665.665 0 1 1 1.33 0v3.335H16a.665.665 0 1 1 0 1.33h-4a.665.665 0 0 1-.665-.665V4Z" />
    </svg>
  );
}

function downloadPlanMarkdown(content: string): boolean {
  if (typeof document === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined") {
    return false;
  }
  if (typeof URL.createObjectURL !== "function") return false;
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "PLAN.md";
    anchor.click();
    return true;
  } finally {
    URL.revokeObjectURL?.(url);
  }
}

export const ProposedPlanCard: React.FC<ProposedPlanCardProps> = ({
  content,
  title,
  completed = true,
  defaultCollapsed = true,
  onDownload,
  onCopy,
  onFeedback,
  onOpenInSidePanel,
  onOpenFile,
  renderMarkdown,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(defaultCollapsed);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const trimmed = (content || "").trim();
  const hasContent = trimmed.length > 0;
  const actionsReady = completed && hasContent;
  const resolvedTitle = title?.trim() || (completed ? "计划" : "正在编写计划");
  const canFeedback = typeof onFeedback === "function";

  const handleDownload = () => {
    if (!actionsReady) return;
    if (onDownload) {
      void onDownload(content);
      return;
    }
    downloadPlanMarkdown(content);
  };

  const handleCopy = async () => {
    if (!actionsReady) return;
    if (onCopy) {
      await onCopy(content);
      setCopied(true);
    } else {
      const ok = await copyTextToClipboard(content);
      if (!ok) return;
      setCopied(true);
    }
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    if (typeof setTimeout === "function") {
      copyTimerRef.current = setTimeout(() => setCopied(false), 1500);
    }
  };

  const handleExpandToggle = () => {
    if (onOpenInSidePanel) {
      onOpenInSidePanel();
      return;
    }
    setCollapsed((prev) => !prev);
  };

  const expandLabel = onOpenInSidePanel
    ? "在侧栏中打开计划"
    : collapsed
      ? "展开计划"
      : "收起计划";

  return (
    <section
      className="proposed-plan-card"
      aria-label={resolvedTitle}
      data-proposed-plan-card="true"
      data-collapsed={collapsed ? "true" : "false"}
      data-completed={completed ? "true" : "false"}
    >
      <div className="proposed-plan-header">
        <span className="proposed-plan-title-wrap">
          <span className="proposed-plan-title-icon" aria-hidden="true">
            <LightbulbIconSvg />
          </span>
          <span className={`proposed-plan-title${!completed ? " activity-shimmer" : ""}`}>
            {resolvedTitle}
          </span>
        </span>

        <div className="proposed-plan-actions">
          <button
            type="button"
            className="proposed-plan-icon-btn"
            data-plan-action="download"
            aria-label="下载计划"
            title={actionsReady ? "下载计划 (PLAN.md)" : "计划生成完成后可下载"}
            disabled={!actionsReady}
            onClick={handleDownload}
          >
            <DownloadIcon size={14} />
          </button>

          <button
            type="button"
            className="proposed-plan-icon-btn"
            data-plan-action="copy"
            aria-label={copied ? "已复制" : "复制计划"}
            title={actionsReady ? (copied ? "已复制" : "复制计划") : "计划生成完成后可复制"}
            disabled={!actionsReady}
            onClick={() => void handleCopy()}
          >
            {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
          </button>

          <button
            type="button"
            className="proposed-plan-icon-btn"
            data-plan-action="feedback"
            aria-label="反馈"
            title={canFeedback ? "提交计划反馈" : "当前本地会话暂不支持提交云端反馈"}
            disabled={!canFeedback || !actionsReady}
            onClick={() => {
              if (canFeedback && actionsReady) onFeedback();
            }}
          >
            <FeedbackIconSvg />
          </button>

          <button
            type="button"
            className="proposed-plan-icon-btn"
            data-plan-action="expand"
            aria-label={expandLabel}
            aria-expanded={onOpenInSidePanel ? undefined : !collapsed}
            title={expandLabel}
            disabled={!hasContent}
            onClick={handleExpandToggle}
          >
            {collapsed || onOpenInSidePanel ? (
              <ExpandDiagonalIconSvg />
            ) : (
              <CollapseDiagonalIconSvg />
            )}
          </button>
        </div>
      </div>

      <div
        className={`proposed-plan-body${collapsed ? " is-collapsed" : ""}`}
        data-proposed-plan-body="true"
        onClick={collapsed && hasContent ? handleExpandToggle : undefined}
      >
        {hasContent ? (
          renderMarkdown ? (
            renderMarkdown(content)
          ) : (
            <MarkdownView content={content} onOpenFile={onOpenFile} />
          )
        ) : (
          <div className="proposed-plan-empty">
            {completed ? "暂无计划内容" : "正在生成计划内容…"}
          </div>
        )}
      </div>
    </section>
  );
};
