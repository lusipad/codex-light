import React from "react";
import { ThreadGoal, ThreadGoalStatus, formatGoalTokens } from "../threadGoal";
import { TargetIcon, PlayIcon, PauseIcon, PencilIcon, CloseIcon } from "./Icons";

export interface ThreadGoalBannerProps {
  goal: ThreadGoal;
  onEdit: () => void;
  onTogglePause: () => void;
  onClear: () => void;
}

/**
 * Official 26.1120.6357.0 zh-CN goal status labels (`zh-CN.keys.4f006d52a0676d42`).
 */
export function getGoalSummaryLabel(status: ThreadGoalStatus): string {
  switch (status) {
    case "active":
      return "进行中的目标";
    case "paused":
      return "已暂停的目标";
    case "blocked":
      return "目标已停滞";
    case "usageLimited":
      return "目标使用受限";
    case "budgetLimited":
      return "目标受限";
    case "complete":
      return "已达成目标";
    default:
      return "目标";
  }
}

/**
 * Official 1:1 Thread Goal Banner (matches `bKe` above-composer row in Codex App)
 */
export const ThreadGoalBanner: React.FC<ThreadGoalBannerProps> = ({
  goal,
  onEdit,
  onTogglePause,
  onClear,
}) => {
  const isPaused = goal.status === "paused";
  const statusLabel = getGoalSummaryLabel(goal.status);
  const hasTokenBudget =
    typeof goal.tokenBudget === "number" &&
    Number.isFinite(goal.tokenBudget) &&
    goal.tokenBudget > 0;
  const tokenProgressText = hasTokenBudget
    ? `${formatGoalTokens(goal.tokensUsed)} / ${formatGoalTokens(goal.tokenBudget)}`
    : null;

  return (
    <div className={`composer-thread-goal-banner status-${goal.status}`}>
      <div className="goal-banner-content" onClick={onEdit} title="编辑目标">
        <TargetIcon className="goal-banner-leading-icon" size={15} />
        <span className={`goal-status-badge badge-${goal.status}`}>
          <span className="goal-status-dot" />
          {statusLabel}
        </span>
        <span className="goal-objective-text" title={goal.objective}>
          {goal.objective}
        </span>
        {tokenProgressText && (
          <span className="goal-token-progress" title={`Token 进度：${tokenProgressText}`}>
            {tokenProgressText}
          </span>
        )}
      </div>

      <div className="goal-banner-actions">
        <button
          type="button"
          className="goal-action-btn"
          onClick={onEdit}
          title="编辑目标"
          aria-label="编辑目标"
        >
          <PencilIcon size={13} />
        </button>
        <button
          type="button"
          className="goal-action-btn"
          onClick={onTogglePause}
          title={isPaused ? "恢复目标" : "暂停目标"}
          aria-label={isPaused ? "恢复目标" : "暂停目标"}
        >
          {isPaused ? <PlayIcon size={13} /> : <PauseIcon size={13} />}
        </button>
        <button
          type="button"
          className="goal-action-btn close-action"
          onClick={onClear}
          title="清除目标"
          aria-label="清除目标"
        >
          <CloseIcon size={13} />
        </button>
      </div>
    </div>
  );
};
