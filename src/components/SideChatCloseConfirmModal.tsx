import React, { useEffect, useId, useRef, useState } from "react";
import {
  SIDE_CHAT_COPY,
  writeSkipSideChatCloseConfirmation,
} from "../sideChatProtocol";

export interface SideChatCloseConfirmModalProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: (options: { dontAskAgain: boolean }) => void;
}

/**
 * Official 26.1120.6357.0 `117392 @14890` / `853771#er` compact ephemeral side-chat close dialog:
 * - `showDialogClose: false` (no top-right X button)
 * - `关闭侧边聊天？` / `这个侧边聊天将被删除，且无法恢复。你确定吗？`
 * - `不再询问` checkbox persisted to `skip-side-chat-close-confirmation`
 * - `取消` (secondary) + `关闭侧边聊天` (danger, autoFocus)
 */
export const SideChatCloseConfirmModal: React.FC<SideChatCloseConfirmModalProps> = ({
  open,
  onCancel,
  onConfirm,
}) => {
  const [dontAskAgain, setDontAskAgain] = useState(false);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) {
      setDontAskAgain(false);
      return;
    }
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusTimer = window.setTimeout(() => {
      confirmButtonRef.current?.focus();
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown, true);
      if (prevFocus && prevFocus.isConnected) {
        prevFocus.focus();
      }
    };
  }, [open, onCancel]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (dontAskAgain) {
      writeSkipSideChatCloseConfirmation(true);
    }
    onConfirm({ dontAskAgain });
  };

  return (
    <div
      className="side-chat-confirm-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onCancel();
        }
      }}
    >
      <form
        className="side-chat-confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        data-testid="side-chat-close-confirm-modal"
        onSubmit={handleSubmit}
      >
        <h2 id={titleId} className="side-chat-confirm-title">
          {SIDE_CHAT_COPY.closeConfirmTitle}
        </h2>
        <p id={descId} className="side-chat-confirm-description">
          {SIDE_CHAT_COPY.closeConfirmDescription}
        </p>

        <label className="side-chat-confirm-checkbox">
          <input
            type="checkbox"
            checked={dontAskAgain}
            onChange={(e) => setDontAskAgain(e.target.checked)}
          />
          <span>{SIDE_CHAT_COPY.closeConfirmDontAskAgain}</span>
        </label>

        <div className="side-chat-confirm-actions">
          <button
            type="button"
            className="side-chat-confirm-btn side-chat-confirm-btn--secondary"
            onClick={onCancel}
          >
            {SIDE_CHAT_COPY.closeConfirmCancel}
          </button>
          <button
            ref={confirmButtonRef}
            type="submit"
            className="side-chat-confirm-btn side-chat-confirm-btn--danger"
            autoFocus
          >
            {SIDE_CHAT_COPY.closeConfirmAction}
          </button>
        </div>
      </form>
    </div>
  );
};
