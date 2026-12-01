import React, { useEffect, useState } from "react";
import { CheckIcon, CloseIcon, CopyIcon } from "./Icons";
import { formatReasoningEffortZh } from "../slashCommands";
import "./ComposerStatusDialog.css";

export interface StatusContextUsageInfo {
  percent: number | null;
  usedTokens: number | null;
  contextWindow: number | null;
}

export interface StatusRateLimitRow {
  key: string;
  limitName?: string | null;
  windowDurationMins?: number | null;
  usedPercent?: number | null;
  resetsAt?: string | number | null;
}

export interface ComposerStatusDialogProps {
  isOpen: boolean;
  onClose: () => void;
  sessionId?: string | null;
  threadIds?: ReadonlyArray<string>;
  relatedThreadIds?: ReadonlyArray<string>;
  modelName?: string | null;
  reasoningEffort?: string | null;
  connected?: boolean;
  contextUsage?: StatusContextUsageInfo | null;
  rateLimitRows?: ReadonlyArray<StatusRateLimitRow>;
  alertMessage?: string | null;
  onCopyId?: (id: string) => Promise<void> | void;
}

/**
 * Official `993845#lx` 10-block ASCII progress bar (`████░░░░░░`) representing remaining capacity.
 */
export function formatStatusProgressBar(
  remainingPercent: number,
  segments: number = 10
): string {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(remainingPercent) ? remainingPercent : 0));
  const filled = Math.round((clamped / 100) * segments);
  return `${"█".repeat(filled)}${"░".repeat(Math.max(0, segments - filled))}`;
}

export function formatStatusWindowLabel(mins?: number | null): string {
  if (typeof mins !== "number" || !Number.isFinite(mins) || mins <= 0) {
    return "额度：";
  }
  if (mins >= 60 * 24 * 365) {
    return `${Math.round(mins / (60 * 24 * 365))} 年限制`;
  }
  if (mins >= 60 * 24 * 30) {
    return `${Math.round(mins / (60 * 24 * 30))} 个月限制`;
  }
  if (mins >= 60 * 24) {
    return `${Math.round(mins / (60 * 24))} 天限额`;
  }
  if (mins >= 60) {
    return `${Math.round(mins / 60)} 小时限额`;
  }
  return `${Math.round(mins)} 分钟限额`;
}

export function formatStatusResetTime(resetsAt?: string | number | null): string {
  if (resetsAt == null || resetsAt === "") return "重置时间不可用";
  const date =
    typeof resetsAt === "number"
      ? new Date(resetsAt > 1e12 ? resetsAt : resetsAt * 1000)
      : new Date(resetsAt);
  if (Number.isNaN(date.getTime())) {
    return `重置时间：${String(resetsAt)}`;
  }
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return `重置时间：${month}月${day}日 ${hh}:${mm}`;
}

export function formatStatusContextSummary(
  usage?: StatusContextUsageInfo | null
): { remainingPercent: number; barText: string; remainingText: string; metadataText: string } | null {
  if (!usage || usage.percent == null || !Number.isFinite(usage.percent)) {
    return null;
  }
  const remaining = Math.max(0, Math.min(100, Math.round(100 - usage.percent)));
  const used = Math.max(0, Math.round(usage.usedTokens ?? 0)).toLocaleString();
  const cap = usage.contextWindow ?? 0;
  const totalK = Math.round(cap / 1000);
  const totalText = totalK > 0 ? `${totalK.toLocaleString()}K` : cap.toLocaleString();
  return {
    remainingPercent: remaining,
    barText: formatStatusProgressBar(remaining),
    remainingText: `剩余 ${remaining}%`,
    metadataText: `（已使用 ${used}/共 ${totalText}）`,
  };
}

/**
 * Official Codex App `26.1120` `/status` Dialog (`993845#lf`):
 * displays Chat/Session ID (with copy), collapsible related threads, model,
 * visual `████░░░░` context window bar, and rate limits.
 */
export const ComposerStatusDialog: React.FC<ComposerStatusDialogProps> = ({
  isOpen,
  onClose,
  sessionId,
  threadIds = [],
  relatedThreadIds = [],
  modelName,
  reasoningEffort,
  connected,
  contextUsage,
  rateLimitRows = [],
  alertMessage,
  onCopyId,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [threadsExpanded, setThreadsExpanded] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const mergedThreadIds = Array.from(
    new Set([...threadIds, ...relatedThreadIds].filter((id) => Boolean(id && id.trim())))
  );
  const visibleThreadIds =
    threadsExpanded || mergedThreadIds.length <= 2
      ? mergedThreadIds
      : mergedThreadIds.slice(0, 1);
  const hiddenThreadCount = Math.max(0, mergedThreadIds.length - visibleThreadIds.length);

  const handleCopy = async (id: string) => {
    try {
      if (onCopyId) {
        await onCopyId(id);
      } else if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(id);
      }
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 1500);
    } catch {
      // Clipboard write failures stay silent instead of claiming copy succeeded.
    }
  };

  const contextSummary = formatStatusContextSummary(contextUsage);
  const effortLabel = formatReasoningEffortZh(reasoningEffort);
  const primaryIdLabel = mergedThreadIds.length === 0 ? "会话/聊天：" : "会话：";
  const seenModelSections = new Set<string>();

  return (
    <div className="composer-status-backdrop" onClick={onClose}>
      <div
        className="composer-status-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="状态"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="composer-status-header">
          <h3 className="composer-status-title">状态</h3>
          <button
            type="button"
            className="composer-status-close"
            onClick={onClose}
            aria-label="关闭状态窗口"
            title="关闭 (Esc)"
          >
            <CloseIcon size={15} />
          </button>
        </div>

        <div className="composer-status-body">
          {alertMessage && (
            <div className="composer-status-alert" role="alert">
              警报：{alertMessage}
            </div>
          )}

          {sessionId ? (
            <div className="composer-status-row">
              <span className="composer-status-label">{primaryIdLabel}</span>
              <div className="composer-status-id-row">
                <code className="composer-status-id-code" title={sessionId}>
                  {sessionId}
                </code>
                <button
                  type="button"
                  className="composer-status-copy-btn"
                  aria-label="复制聊天 ID"
                  onClick={() => void handleCopy(sessionId)}
                >
                  {copiedId === sessionId ? (
                    <>
                      <CheckIcon size={12} />
                      <span>已复制</span>
                    </>
                  ) : (
                    <>
                      <CopyIcon size={12} />
                      <span>复制</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="composer-status-row">
              <span className="composer-status-label">会话/聊天：</span>
              <span className="composer-status-muted">尚未开始会话</span>
            </div>
          )}

          {mergedThreadIds.length > 0 && (
            <div className="composer-status-row">
              <span className="composer-status-label">聊天：</span>
              <div className="composer-status-value composer-status-thread-list">
                {visibleThreadIds.map((id) => (
                  <div key={id} className="composer-status-id-row">
                    <code className="composer-status-id-code">{id}</code>
                    <button
                      type="button"
                      className="composer-status-copy-btn"
                      aria-label={`复制聊天 ID ${id}`}
                      onClick={() => void handleCopy(id)}
                    >
                      {copiedId === id ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
                    </button>
                  </div>
                ))}
                {mergedThreadIds.length > 2 && (
                  <button
                    type="button"
                    className="composer-status-thread-toggle"
                    onClick={() => setThreadsExpanded((prev) => !prev)}
                  >
                    {threadsExpanded
                      ? "折叠聊天列表"
                      : `显示另外 ${hiddenThreadCount} 个聊天`}
                  </button>
                )}
              </div>
            </div>
          )}

          {modelName && (
            <div className="composer-status-row">
              <span className="composer-status-label">模型：</span>
              <span className="composer-status-value">
                {modelName}
                {effortLabel ? (
                  <span className="composer-status-muted"> · {effortLabel}</span>
                ) : null}
              </span>
            </div>
          )}

          {typeof connected === "boolean" && (
            <div className="composer-status-row">
              <span className="composer-status-label">连接状态：</span>
              <span className="composer-status-value">
                {connected ? "已连接" : "未连接"}
              </span>
            </div>
          )}

          {contextSummary && (
            <div className="composer-status-row">
              <span className="composer-status-label">背景信息：</span>
              <span className="composer-status-value composer-status-metric">
                <code className="composer-status-bar" aria-hidden="true">
                  {contextSummary.barText}
                </code>{" "}
                {contextSummary.remainingText}{" "}
                <span className="composer-status-muted">
                  {contextSummary.metadataText}
                </span>
              </span>
            </div>
          )}

          {rateLimitRows.length > 0 ? (
            rateLimitRows.map((row) => {
              const remaining = Math.max(
                0,
                Math.min(100, Math.round(100 - (row.usedPercent ?? 0)))
              );
              const barText = formatStatusProgressBar(remaining);
              const modelSection = row.limitName
                ? `${row.limitName.replace(/_/g, "-")} 限额：`
                : null;
              const showSection =
                Boolean(modelSection) && !seenModelSections.has(modelSection!);
              if (modelSection) seenModelSections.add(modelSection);

              return (
                <React.Fragment key={row.key}>
                  {showSection && (
                    <div className="composer-status-section-heading">
                      {modelSection}
                    </div>
                  )}
                  <div className="composer-status-row">
                    <span className="composer-status-label">
                      {formatStatusWindowLabel(row.windowDurationMins)}
                    </span>
                    <span className="composer-status-value composer-status-metric">
                      <code className="composer-status-bar" aria-hidden="true">
                        {barText}
                      </code>{" "}
                      剩余 {remaining}%{" "}
                      <span className="composer-status-muted">
                        ({formatStatusResetTime(row.resetsAt)})
                      </span>
                    </span>
                  </div>
                </React.Fragment>
              );
            })
          ) : (
            <div className="composer-status-row">
              <span className="composer-status-label">额度：</span>
              <span className="composer-status-muted">不可用</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
