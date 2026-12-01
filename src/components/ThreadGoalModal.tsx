import React, { useState, useEffect } from "react";
import { TargetIcon, CloseIcon } from "./Icons";
import "./ThreadGoalModal.css";

export interface ThreadGoalModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialObjective?: string;
  isExistingGoal?: boolean;
  onSaveGoal: (objective: string) => void;
  onClearGoal?: () => void;
}

/**
 * Official 1:1 Thread Goal Editor Dialog (matches `composer.threadGoal.editDialog` in Codex App 26.1120)
 */
export const ThreadGoalModal: React.FC<ThreadGoalModalProps> = ({
  isOpen,
  onClose,
  initialObjective = "",
  isExistingGoal = false,
  onSaveGoal,
  onClearGoal,
}) => {
  const [objective, setObjective] = useState<string>(initialObjective);

  useEffect(() => {
    if (isOpen) {
      setObjective(initialObjective);
    }
  }, [isOpen, initialObjective]);

  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return;
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", handleGlobalKeyDown, true);
    return () => document.removeEventListener("keydown", handleGlobalKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = objective.trim();
    if (!trimmed) return;
    onSaveGoal(trimmed);
    onClose();
  };

  const handleClear = () => {
    onClearGoal?.();
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      handleSubmit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  const handleDialogKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  const showClear = Boolean(isExistingGoal && onClearGoal);

  return (
    <div className="thread-goal-backdrop" onClick={onClose}>
      <div
        className="thread-goal-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={isExistingGoal ? "编辑目标" : "目标"}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleDialogKeyDown}
      >
        <div className="thread-goal-header">
          <div className="thread-goal-title-row">
            <TargetIcon size={16} className="text-secondary" />
            <h3 className="thread-goal-title">
              {isExistingGoal ? "编辑目标" : "目标"}
            </h3>
          </div>
          <button
            type="button"
            className="thread-goal-close"
            onClick={onClose}
            title="关闭 (Esc)"
            aria-label="关闭"
          >
            <CloseIcon size={15} />
          </button>
        </div>

        <form className="thread-goal-form" onSubmit={handleSubmit}>
          <div className="thread-goal-input-container">
            <textarea
              className="thread-goal-textarea"
              rows={7}
              autoFocus
              aria-label="目标"
              placeholder="描述你的目标，并设定可衡量的预期成果，以取得最佳效果"
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              onKeyDown={handleKeyDown}
            />
          </div>

          <div className={`thread-goal-footer${showClear ? " has-clear" : ""}`}>
            {showClear && (
              <button
                type="button"
                className="thread-goal-btn secondary"
                onClick={handleClear}
              >
                清除目标
              </button>
            )}
            <div className="thread-goal-footer-right">
              <button
                type="button"
                className="thread-goal-btn secondary"
                onClick={onClose}
              >
                取消
              </button>
              <button
                type="submit"
                className="thread-goal-btn primary"
                disabled={!objective.trim()}
              >
                保存
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
