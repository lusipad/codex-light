import React, { useEffect, useId, useRef } from "react";
import {
  formatHookEventLabel,
  formatHookNoOutputReason,
  formatHookOutputKind,
  formatHookRunStatus,
  formatHookStatsSource,
  type TurnHookStats,
} from "../hooksRuntime";
import "./HookStatsDialog.css";

export function HookIcon16({ className }: { className?: string }) {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M8 1.59766C9.39452 1.59766 10.5254 2.72853 10.5254 4.12305C10.5254 5.33728 9.66764 6.34981 8.52539 6.5918V11.0342C8.52556 12.2139 9.47942 13.1717 10.6592 13.1758C11.8447 13.1798 12.8084 12.2197 12.8086 11.0342V9.95215L11.8086 10.6797C11.5742 10.8498 11.2457 10.7977 11.0752 10.5635C10.9049 10.329 10.9571 10.0006 11.1914 9.83008L12.7324 8.70898C13.2008 8.36838 13.8581 8.70314 13.8584 9.28223V11.0342C13.8582 12.801 12.4221 14.2316 10.6553 14.2256C9.5416 14.2216 8.56418 13.6464 7.99609 12.7793C7.42476 13.6433 6.44623 14.2148 5.33301 14.2148C3.57068 14.2147 2.14197 12.7857 2.1416 11.0234V9.28223C2.1416 8.70306 2.79918 8.36833 3.26758 8.70898L4.80859 9.83008C5.04289 10.0006 5.09511 10.329 4.9248 10.5635C4.75431 10.7977 4.42581 10.8498 4.19141 10.6797L3.19141 9.95215V11.0234C3.19178 12.2058 4.15058 13.1649 5.33301 13.165C6.51559 13.165 7.47424 12.2059 7.47461 11.0234V6.5918C6.33236 6.34981 5.47461 5.33728 5.47461 4.12305C5.47461 2.72853 6.60548 1.59766 8 1.59766ZM8 2.64844C7.18538 2.64844 6.52539 3.30843 6.52539 4.12305C6.52539 4.93767 7.18538 5.59766 8 5.59766C8.81462 5.59766 9.47461 4.93767 9.47461 4.12305C9.47461 3.30843 8.81462 2.64844 8 2.64844Z"
        fillRule="evenodd"
        clipRule="evenodd"
        fill="currentColor"
      />
    </svg>
  );
}

function ChevronRunIcon() {
  return (
    <svg width={12} height={12} viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" className="hook-stats-chevron" aria-hidden="true">
      <path
        d="M11.6289 6.29537C11.8339 6.09035 12.166 6.09035 12.3711 6.29537C12.5761 6.5004 12.5761 6.83253 12.3711 7.03756L8.60641 10.8022C8.27129 11.1369 7.72863 11.1369 7.39352 10.8022L3.62887 7.03756C3.42384 6.83253 3.42384 6.5004 3.62887 6.29537C3.83389 6.09035 4.16603 6.09035 4.37105 6.29537L7.99996 9.92428L11.6289 6.29537Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function HookStatsTrigger({
  stats,
  onOpen,
}: {
  stats: TurnHookStats;
  onOpen: () => void;
}) {
  const hasAlert = stats.blockedCount > 0 || stats.errorCount > 0;
  return (
    <button
      type="button"
      data-testid="hook-stats-trigger"
      className={`turn-action-mini-btn hook-stats-trigger${hasAlert ? " has-warning" : ""}`}
      aria-label="钩子统计信息"
      title="钩子统计信息"
      onClick={onOpen}
    >
      <HookIcon16 className="hook-stats-trigger-icon" />
      <span>钩子统计信息 ({stats.count})</span>
    </button>
  );
}

export function HookStatsDialog({
  stats,
  onClose,
}: {
  stats: TurnHookStats | null;
  onClose: () => void;
}) {
  const baseId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const composingRef = useRef(false);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (stats) {
      if (!el.open && typeof el.showModal === "function") el.showModal();
      closeBtnRef.current?.focus();
    } else if (el.open && typeof el.close === "function") {
      el.close();
    }
    return () => {
      if (el.open && typeof el.close === "function") el.close();
    };
  }, [stats]);

  if (!stats) return null;

  return (
    <dialog
      ref={dialogRef}
      className="hook-stats-dialog"
      aria-labelledby={`${baseId}-title`}
      onCompositionStart={() => {
        composingRef.current = true;
      }}
      onCompositionEnd={() => {
        composingRef.current = false;
      }}
      onCancel={(event) => {
        event.preventDefault();
        const native = event.nativeEvent as { isComposing?: boolean; keyCode?: number } | undefined;
        if (composingRef.current || native?.isComposing || native?.keyCode === 229) return;
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget || composingRef.current) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        ) {
          onClose();
        }
      }}
    >
      <div className="hook-stats-content">
        <header className="hook-stats-header">
          <h2 id={`${baseId}-title`}>钩子统计信息</h2>
          <button
            ref={closeBtnRef}
            type="button"
            className="hook-stats-close-btn"
            onClick={onClose}
          >
            关闭
          </button>
        </header>

        <div className="hook-stats-body">
          <div className="hook-stats-metrics">
            <div className="hook-stats-metric-row">
              <span className="hook-stats-metric-label">运行次数</span>
              <span className="hook-stats-metric-value" data-hook-stat="count">
                {stats.count}
              </span>
            </div>
            <div className="hook-stats-metric-row">
              <span className="hook-stats-metric-label">已阻止</span>
              <span
                className={`hook-stats-metric-value${stats.blockedCount > 0 ? " is-warning" : ""}`}
                data-hook-stat="blocked"
              >
                {stats.blockedCount}
              </span>
            </div>
            <div className="hook-stats-metric-row">
              <span className="hook-stats-metric-label">未成功</span>
              <span
                className={`hook-stats-metric-value${stats.errorCount > 0 ? " is-warning" : ""}`}
                data-hook-stat="failed"
              >
                {stats.errorCount}
              </span>
            </div>
          </div>

          <section className="hook-stats-history" aria-labelledby={`${baseId}-history`}>
            <h3 id={`${baseId}-history`}>运行记录</h3>
            <ul className="hook-stats-run-list">
              {stats.runs.map((run) => {
                const isAlert = run.status === "blocked" || run.status === "failed";
                return (
                  <li key={run.id} className="hook-stats-run-item">
                    <details className="hook-stats-run-details">
                      <summary className="hook-stats-run-summary">
                        <span className={`hook-stats-run-status${isAlert ? " is-warning" : ""}`}>
                          <ChevronRunIcon />
                          <span>{formatHookRunStatus(run.status)}</span>
                        </span>
                        <span className="hook-stats-run-meta">
                          <span className="hook-stats-run-event">{formatHookEventLabel(run.eventName)}</span>
                          <span className="hook-stats-run-source">{formatHookStatsSource(run.source)}</span>
                        </span>
                      </summary>
                      <div className="hook-stats-run-body">
                        {run.statusMessage && (
                          <p className="hook-stats-run-note">{run.statusMessage}</p>
                        )}
                        {run.entries.map((entry, idx) => (
                          <div key={idx} className="hook-stats-entry">
                            <span className="hook-stats-entry-kind">
                              {formatHookOutputKind(entry.kind)}
                            </span>
                            <p
                              className={`hook-stats-entry-text${
                                entry.kind === "error" ? " is-warning" : ""
                              }`}
                            >
                              {entry.text}
                            </p>
                          </div>
                        ))}
                        {run.entries.length === 0 && run.status !== "completed" && (
                          <p className="hook-stats-run-note">
                            {formatHookNoOutputReason(run.status)}
                          </p>
                        )}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
    </dialog>
  );
}
