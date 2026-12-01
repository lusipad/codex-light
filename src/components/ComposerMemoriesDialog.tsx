import React, { useEffect, useState } from "react";
import { CloseIcon } from "./Icons";
import "./ComposerMemoriesDialog.css";

export interface ComposerMemoriesDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Existing thread ID, or `null` when configuring a new chat from Home. */
  threadId: string | null;
  useMemories: boolean;
  generateMemories: boolean;
  onToggleUseMemories?: (next: boolean) => Promise<void> | void;
  /** Calls `thread/memoryMode/set` when `threadId != null`. */
  onToggleGenerateMemories: (next: boolean) => Promise<void> | void;
  /** Optional ChatGPT memory import button (`composer.memoriesSlashCommand.importButton`). */
  showImportButton?: boolean;
  importSupported?: boolean;
  onImportFromChatGpt?: () => Promise<void> | void;
}

/**
 * Official Codex App `26.1120` `/memories` Dialog (`993845`):
 * toggles `使用记忆` (locked once thread has started) & `生成记忆` (`thread/memoryMode/set`).
 */
export const ComposerMemoriesDialog: React.FC<ComposerMemoriesDialogProps> = ({
  isOpen,
  onClose,
  threadId,
  useMemories,
  generateMemories,
  onToggleUseMemories,
  onToggleGenerateMemories,
  showImportButton = false,
  importSupported = false,
  onImportFromChatGpt,
}) => {
  const [pendingGenerate, setPendingGenerate] = useState(false);
  const [pendingImport, setPendingImport] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setErrorMessage(null);
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (!pendingImport) onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, onClose, pendingImport]);

  if (!isOpen) return null;

  const isExistingThread = threadId != null;
  const subtitle = isExistingThread
    ? "这些开关适用于当前聊天"
    : "这些开关适用于从此输入框发起的聊天";
  const useMemoriesDescription = isExistingThread
    ? "对话开始后无法更改"
    : "允许 ChatGPT 将现有记忆带入此聊天的上下文";

  const handleGenerateToggle = async () => {
    if (pendingGenerate) return;
    setErrorMessage(null);
    setPendingGenerate(true);
    try {
      await onToggleGenerateMemories(!generateMemories);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "未能更新聊天记忆模式，请重试。"
      );
    } finally {
      setPendingGenerate(false);
    }
  };

  const handleImport = async () => {
    if (!importSupported || !onImportFromChatGpt || pendingImport) return;
    setErrorMessage(null);
    setPendingImport(true);
    try {
      await onImportFromChatGpt();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "无法导入 ChatGPT 记忆"
      );
    } finally {
      setPendingImport(false);
    }
  };

  return (
    <div
      className="composer-memories-backdrop"
      onClick={() => {
        if (!pendingImport) onClose();
      }}
    >
      <div
        className="composer-memories-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="聊天记忆"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="composer-memories-header">
          <div className="composer-memories-title-group">
            <h3 className="composer-memories-title">聊天记忆</h3>
            <p className="composer-memories-subtitle">{subtitle}</p>
          </div>
          <button
            type="button"
            className="composer-memories-close"
            onClick={onClose}
            disabled={pendingImport}
            aria-label="关闭聊天记忆窗口"
            title="关闭 (Esc)"
          >
            <CloseIcon size={15} />
          </button>
        </div>

        <div className="composer-memories-list">
          <div className="composer-memories-item">
            <div className="composer-memories-item-copy">
              <span className="composer-memories-item-label">使用记忆</span>
              <span className="composer-memories-item-desc">
                {useMemoriesDescription}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={useMemories}
              aria-label="使用记忆"
              className="composer-memories-switch"
              disabled={isExistingThread || !onToggleUseMemories}
              title={isExistingThread ? "对话开始后无法更改" : undefined}
              onClick={() => {
                if (!isExistingThread && onToggleUseMemories) {
                  void onToggleUseMemories(!useMemories);
                }
              }}
            >
              <span className="composer-memories-switch-thumb" />
            </button>
          </div>

          <div className="composer-memories-item">
            <div className="composer-memories-item-copy">
              <span className="composer-memories-item-label">生成记忆</span>
              <span className="composer-memories-item-desc">
                允许 ChatGPT 日后创建新记忆时使用这次聊天
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={generateMemories}
              aria-label="生成记忆"
              className="composer-memories-switch"
              disabled={pendingGenerate}
              onClick={() => void handleGenerateToggle()}
            >
              <span className="composer-memories-switch-thumb" />
            </button>
          </div>
        </div>

        {errorMessage && (
          <div className="composer-memories-error" role="alert">
            {errorMessage}
          </div>
        )}

        <div className="composer-memories-footer">
          <button
            type="button"
            className="composer-memories-btn secondary"
            disabled={pendingImport}
            onClick={onClose}
          >
            完成
          </button>
          {showImportButton && (
            <button
              type="button"
              className="composer-memories-btn primary"
              disabled={!importSupported || pendingImport}
              aria-disabled={!importSupported || pendingImport || undefined}
              title={importSupported ? undefined : "从 ChatGPT 导入记忆暂未接入"}
              onClick={() => void handleImport()}
            >
              {pendingImport ? "正在导入…" : "从 ChatGPT 导入"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
