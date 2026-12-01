import React, { useEffect, useState } from "react";
import { CloseIcon } from "./Icons";
import { callAppServer as defaultCallAppServer, tauriInvoke } from "../bridge";
import type { AppServerRpcCaller } from "../composerSlashController";
import "./ComposerFeedbackDialog.css";

export type FeedbackClassification =
  | "bug"
  | "bad_result"
  | "good_result"
  | "other";

export const FEEDBACK_CLASSIFICATION_OPTIONS: ReadonlyArray<{
  value: FeedbackClassification;
  label: string;
}> = [
  { value: "bug", label: "问题与错误" },
  { value: "bad_result", label: "回复效果不佳" },
  { value: "good_result", label: "好评与建议" },
  { value: "other", label: "其他" },
];

export interface ComposerFeedbackDialogProps {
  isOpen: boolean;
  onClose: () => void;
  threadId: string | null;
  callAppServer?: AppServerRpcCaller;
  onChooseSavePath?: (defaultFileName: string) => Promise<string | null>;
  onSuccessToast?: (message: string) => void;
}

export type FeedbackUploadErrorKind =
  | "permission_denied"
  | "unsupported"
  | "timeout"
  | "unknown";

/**
 * Classify `feedback/upload` RPC errors matching Official `239394` graceful degradation logic.
 */
export function classifyFeedbackUploadError(error: unknown): FeedbackUploadErrorKind {
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : typeof error === "object" && error !== null && "message" in error
          ? String((error as { message?: unknown }).message ?? "")
          : "";
  const lower = rawMessage.toLowerCase();
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? Number((error as { code?: unknown }).code)
      : NaN;

  if (code === -32601 || lower.includes("method not found")) {
    return "unsupported";
  }
  if (lower.includes("timeout") || lower.includes("timed out")) {
    return "timeout";
  }
  if (
    code === -32602 ||
    lower.includes("unauthorized") ||
    lower.includes("authenticated owner") ||
    lower.includes("account policy does not allow cloud feedback") ||
    lower.includes("permission")
  ) {
    return "permission_denied";
  }
  return "unknown";
}

export function formatFeedbackUploadErrorZh(kind: FeedbackUploadErrorKind): string {
  switch (kind) {
    case "permission_denied":
      return "当前账号或策略暂不支持云端上传反馈。请点击“保存本地诊断包”导出诊断压缩文件。";
    case "unsupported":
      return "当前 Codex 运行时暂不支持云端上传反馈。可使用“保存本地诊断包”导出本地诊断文件。";
    case "timeout":
      return "上传反馈超时。请稍后重试，或点击“保存本地诊断包”先保存诊断文件。";
    default:
      return "未能提交云端反馈。请稍后重试，或点击“保存本地诊断包”导出本地诊断文件。";
  }
}

/**
 * Official Codex App `26.1120` `/feedback` Dialog (`886197#dH`/`dW` + `239394`):
 * supports real `feedback/save` (local diagnostic `.zip`) and `feedback/upload`
 * with honest degradation when cloud upload is denied by auth/policy.
 */
export const ComposerFeedbackDialog: React.FC<ComposerFeedbackDialogProps> = ({
  isOpen,
  onClose,
  threadId,
  callAppServer = defaultCallAppServer,
  onChooseSavePath,
  onSuccessToast,
}) => {
  const [classification, setClassification] =
    useState<FeedbackClassification>("bug");
  const [reason, setReason] = useState<string>("");
  const [includeLogs, setIncludeLogs] = useState<boolean>(true);
  const [busyMode, setBusyMode] = useState<"idle" | "save" | "upload">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setErrorMessage(null);
      setSuccessMessage(null);
      setBusyMode("idle");
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape" && busyMode === "idle") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, onClose, busyMode]);

  if (!isOpen) return null;

  const trimmedReason = reason.trim();
  const isBusy = busyMode !== "idle";

  const handleSaveLocalDiagnostics = async () => {
    if (isBusy) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyMode("save");
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const defaultFileName = `codex-diagnostics-${stamp}.zip`;
      const savePath = onChooseSavePath
        ? await onChooseSavePath(defaultFileName)
        : await tauriInvoke<string | null>("pick_save_feedback_zip_dialog", {
            defaultFileName,
          });
      if (!savePath) {
        return;
      }
      await callAppServer("feedback/save", {
        classification,
        reason: trimmedReason || null,
        includeLogs,
        savePath,
        threadId: threadId ?? null,
      });
      const msg = `已保存本地诊断包：${savePath}`;
      setSuccessMessage(msg);
      onSuccessToast?.(msg);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? `保存本地诊断包失败：${error.message}`
          : "保存本地诊断包失败，请重试。"
      );
    } finally {
      setBusyMode("idle");
    }
  };

  const handleUploadFeedback = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyMode("upload");
    try {
      const res = await callAppServer<{ threadId?: string }>("feedback/upload", {
        classification,
        reason: trimmedReason || null,
        includeLogs,
        threadId: threadId ?? null,
      });
      const refId = res?.threadId ? `（编号：${res.threadId}）` : "";
      const msg = `反馈已提交${refId}`;
      setSuccessMessage(msg);
      onSuccessToast?.(msg);
    } catch (error) {
      const kind = classifyFeedbackUploadError(error);
      setErrorMessage(formatFeedbackUploadErrorZh(kind));
    } finally {
      setBusyMode("idle");
    }
  };

  return (
    <div
      className="composer-feedback-backdrop"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <div
        className="composer-feedback-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="发送反馈"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="composer-feedback-header">
          <div className="composer-feedback-title-group">
            <h3 className="composer-feedback-title">反馈</h3>
            <p className="composer-feedback-subtitle">
              发送有关此聊天的反馈，或导出本地诊断压缩包
            </p>
          </div>
          <button
            type="button"
            className="composer-feedback-close"
            onClick={onClose}
            disabled={isBusy}
            aria-label="关闭反馈窗口"
            title="关闭 (Esc)"
          >
            <CloseIcon size={15} />
          </button>
        </div>

        <form className="composer-feedback-form" onSubmit={handleUploadFeedback}>
          <div className="composer-feedback-field">
            <label
              className="composer-feedback-label"
              htmlFor="composer-feedback-classification"
            >
              反馈类型
            </label>
            <select
              id="composer-feedback-classification"
              className="composer-feedback-select"
              value={classification}
              disabled={isBusy}
              onChange={(e) =>
                setClassification(e.target.value as FeedbackClassification)
              }
            >
              {FEEDBACK_CLASSIFICATION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="composer-feedback-field">
            <label
              className="composer-feedback-label"
              htmlFor="composer-feedback-reason"
            >
              详细说明
            </label>
            <textarea
              id="composer-feedback-reason"
              className="composer-feedback-textarea"
              rows={5}
              disabled={isBusy}
              placeholder="描述遇到的问题、复现步骤或改进建议…"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          <label className="composer-feedback-checkbox-row">
            <input
              type="checkbox"
              checked={includeLogs}
              disabled={isBusy}
              onChange={(e) => setIncludeLogs(e.target.checked)}
            />
            <span>包含当前会话与运行时诊断日志</span>
          </label>

          {errorMessage && (
            <div className="composer-feedback-alert error" role="alert">
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div className="composer-feedback-alert success" role="status">
              {successMessage}
            </div>
          )}

          <div className="composer-feedback-footer">
            <button
              type="button"
              className="composer-feedback-btn secondary"
              disabled={isBusy}
              onClick={() => void handleSaveLocalDiagnostics()}
            >
              {busyMode === "save" ? "正在保存诊断包…" : "保存本地诊断包"}
            </button>
            <div className="composer-feedback-footer-right">
              <button
                type="button"
                className="composer-feedback-btn ghost"
                disabled={isBusy}
                onClick={onClose}
              >
                关闭
              </button>
              <button
                type="submit"
                className="composer-feedback-btn primary"
                disabled={isBusy}
              >
                {busyMode === "upload" ? "正在发送…" : "发送反馈"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
