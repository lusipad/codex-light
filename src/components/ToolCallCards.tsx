import React, { useRef, useState } from "react";
import { TurnItem } from "../types";
import { SparklesIcon } from "./Icons";
import type { ImageLightboxProps } from "./ImageLightbox";
import {
  MultiAgentActionItem,
  SubagentActivityRow,
  type SubagentLookupMap,
} from "./SubagentActivityItems";
import "./ToolCallCards.css";
import "./OutputActivityCards.css";

interface ToolCallCardsProps {
  items: TurnItem[];
  onOpenThread?: (threadId: string) => void;
  onOpenSubagent?: (threadId: string, displayName?: string) => void;
  subagentLookup?: SubagentLookupMap;
  parentModel?: string | null;
}

function stringifyOutput(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value.map((entry) => stringifyOutput(entry)).filter(Boolean).join("\n");
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record.message === "string") return record.message;
    if (typeof record.text === "string") return record.text;
    if (record.output != null) return stringifyOutput(record.output);
    if (record.content != null) return stringifyOutput(record.content);
    return JSON.stringify(value, null, 2);
  }
  return String(value);
}

function statusLabel(status: unknown, success?: boolean | null): string {
  if (success === false) return "失败";
  const value = String(status || "completed");
  const labels: Record<string, string> = {
    inProgress: "调用中",
    completed: "完成",
    failed: "失败",
    interrupted: "已中断",
    running: "运行中",
    errored: "失败",
    pendingInit: "初始化中",
    shutdown: "已关闭",
    notFound: "未找到",
    started: "已启动",
    interacted: "已交互",
  };
  return labels[value] ?? value;
}

function formatCompactDurationInline(durationMs?: number | null): string | null {
  if (durationMs == null || !Number.isFinite(durationMs) || durationMs <= 0) return null;
  if (durationMs < 1000) return `${Math.round(durationMs)}ms`;
  const totalSeconds = Math.floor(durationMs / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

function ChevronRightSmallSvg() {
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
    >
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function GlobeSvg() {
  return (
    <svg
      width={13}
      height={13}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M3.6 9h16.8" />
      <path d="M3.6 15h16.8" />
      <path d="M12 3a13 13 0 0 0 0 18" />
      <path d="M12 3a13 13 0 0 1 0 18" />
    </svg>
  );
}

function SystemEventIconSvg({ type }: { type: string }) {
  if (type === "contextCompaction") {
    return (
      <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 14h6v6" />
        <path d="M20 10h-6V4" />
        <path d="m14 10 7-7" />
        <path d="m3 21 7-7" />
      </svg>
    );
  }
  if (type === "enteredReviewMode" || type === "exitedReviewMode") {
    return (
      <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <line x1="20" y1="20" x2="16.65" y2="16.65" />
      </svg>
    );
  }
  if (type === "sleep") {
    return (
      <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <polyline points="12 7 12 12 15 15" />
      </svg>
    );
  }
  if (type === "hookPrompt") {
    return (
      <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
      </svg>
    );
  }
  return (
    <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

function OutputDetails({ label, value }: { label: string; value: unknown }) {
  const text = stringifyOutput(value);
  if (!text) return null;
  return (
    <details className="tool-call-details">
      <summary>{label}</summary>
      <pre className="tool-call-output" tabIndex={0}>{text}</pre>
    </details>
  );
}

function ToolOutputImage({ src, id }: { src: string; id: string }) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [LightboxComponent, setLightboxComponent] = useState<React.ComponentType<ImageLightboxProps> | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const openLightbox = () => {
    setLightboxOpen(true);
    if (!LightboxComponent) {
      void import("./ImageLightbox")
        .then((mod) => {
          setLightboxComponent(() => mod.ImageLightbox);
        })
        .catch(() => {
          setLightboxOpen(false);
        });
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="tool-call-image-trigger"
        aria-label="放大查看工具输出图片"
        title="点击放大查看图片"
        onClick={openLightbox}
      >
        <img className="tool-call-image" src={src} alt="工具输出图片" loading="lazy" />
      </button>
      {lightboxOpen && LightboxComponent && (
        <LightboxComponent
          id={id}
          title="工具输出图片"
          src={src}
          trigger={triggerRef}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </>
  );
}

function ToolOutputContent({ item }: { item: TurnItem }) {
  const contentItems = Array.isArray(item.contentItems) ? item.contentItems : [];
  return (
    <>
      {contentItems.map((content: any, index: number) => {
        if (content?.type === "inputImage" && content.imageUrl) {
          return (
            <ToolOutputImage
              key={index}
              id={`${item.id || "tool"}-img-${index}`}
              src={content.imageUrl}
            />
          );
        }
        if (content?.type === "inputAudio" && content.audioUrl) {
          return <a key={index} href={content.audioUrl} target="_blank" rel="noreferrer">打开音频输出</a>;
        }
        return <OutputDetails key={index} label="输出" value={content} />;
      })}
    </>
  );
}

export const ToolCallCards: React.FC<ToolCallCardsProps> = ({
  items,
  onOpenThread,
  onOpenSubagent,
  subagentLookup,
  parentModel,
}) => {
  const handleOpenSubagent = onOpenSubagent ?? (onOpenThread ? (id: string) => onOpenThread(id) : undefined);

  return (
    <>
      {items.map((item, index) => {
        const status = statusLabel(item.status, item.success);
        const isFailed = item.status === "failed" || item.success === false;
        const isRunning = item.status === "inProgress" || item.status === "running";
        const statusClass = isFailed ? "failed" : isRunning ? "active" : "completed";

        if (item.type === "collabAgentToolCall") {
          return (
            <MultiAgentActionItem
              key={item.id || index}
              item={item}
              subagentLookup={subagentLookup}
              parentModel={parentModel}
              modelSourceItems={items}
              onOpenSubagent={handleOpenSubagent}
            />
          );
        }

        if (item.type === "subAgentActivity") {
          return (
            <SubagentActivityRow
              key={item.id || index}
              item={item}
              subagentLookup={subagentLookup}
              onOpenSubagent={handleOpenSubagent}
            />
          );
        }

        const title = item.tool || item.name || (item.type === "functionCallOutput" ? "函数输出" : "动态工具");
        const formattedDur = formatCompactDurationInline(item.durationMs);
        const hasBody = Boolean(
          item.arguments != null ||
          (item.type === "functionCallOutput" && stringifyOutput(item.output)) ||
          (Array.isArray(item.contentItems) && item.contentItems.length > 0) ||
          item.error
        );
        return (
          <article key={item.id || index} className="tool-call-card" data-tool-kind={item.type}>
            <details className="tool-call-disclosure" open={isFailed || isRunning ? true : undefined}>
              <summary className="tool-call-header">
                <SparklesIcon size={13} />
                <strong>{item.namespace ? `${item.namespace} · ${title}` : title}</strong>
                <span className="tool-call-meta-inline">
                  {item.type === "functionCallOutput" ? "函数调用输出" : "动态工具调用"}
                  {formattedDur ? ` · ${formattedDur}` : ""}
                </span>
                <span className={`tool-call-status ${statusClass}`}>{status}</span>
                {hasBody && (
                  <span className="tool-call-chevron" aria-hidden="true">
                    <ChevronRightSmallSvg />
                  </span>
                )}
              </summary>
              {hasBody && (
                <div className="tool-call-body">
                  {item.arguments != null && <OutputDetails label="参数" value={item.arguments} />}
                  {item.type === "functionCallOutput"
                    ? <OutputDetails label="输出" value={item.output} />
                    : <ToolOutputContent item={item} />}
                  {item.error && <pre className="tool-call-error" tabIndex={0}>{stringifyOutput(item.error)}</pre>}
                </div>
              )}
            </details>
          </article>
        );
      })}
    </>
  );
};

/**
 * Official 26.1120 borderless Web Search activity row (clean vector Globe SVG, zero raw emoji).
 */
export const WebSearchActivityRow: React.FC<{ item: TurnItem }> = ({ item }) => {
  const results: any[] = Array.isArray(item.results) ? item.results : [];
  const running = item.status === "inProgress" || item.status === "running";
  const query = typeof item.query === "string" ? item.query.trim() : "";
  const heading = running ? "正在搜索网页" : "已搜索网页";

  if (results.length === 0) {
    return (
      <div className="web-search-activity-row" data-web-search-row="true">
        <div className="web-search-header">
          <GlobeSvg />
          <span className={running ? "activity-shimmer" : undefined}>{heading}</span>
          {query && (
            <span className="web-search-query" title={query}>
              {query}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="web-search-activity-row" data-web-search-row="true">
      <details>
        <summary className="web-search-header">
          <GlobeSvg />
          <span className={running ? "activity-shimmer" : undefined}>{heading}</span>
          {query && (
            <span className="web-search-query" title={query}>
              {query}
            </span>
          )}
          <span className="tool-call-chevron" aria-hidden="true">
            <ChevronRightSmallSvg />
          </span>
        </summary>
        <div className="web-search-results">
          {results.slice(0, 5).map((r: any, rIdx: number) => (
            <div key={rIdx} className="web-search-result">
              {r?.title || r?.url || "结果"}
            </div>
          ))}
        </div>
      </details>
    </div>
  );
};

/**
 * Official 26.1120 borderless pure zh-CN system event label (zero raw emojis, zero bilingual parentheses).
 */
export function formatSystemEventText(evt: TurnItem, hookText?: string): string {
  if (evt.type === "contextCompaction") return "上下文已自动压缩";
  if (evt.type === "enteredReviewMode") return "已进入代码审查模式";
  if (evt.type === "exitedReviewMode") return "已退出代码审查模式";
  if (evt.type === "hookPrompt") {
    const clean = (hookText || "").trim();
    return clean ? `钩子提示：${clean}` : "触发钩子提示";
  }
  if (evt.type === "sleep") {
    const dur = formatCompactDurationInline(evt.durationMs);
    const active = evt.completedAtMs == null && evt.startedAtMs != null;
    if (active) return dur ? `休眠中 · ${dur}` : "休眠中";
    return dur ? `已完成休眠 · ${dur}` : "已完成休眠";
  }
  if (evt.type === "modelRerouted") {
    const model = typeof evt.toModel === "string" && evt.toModel.trim() ? evt.toModel.trim() : "";
    return model ? `已切换至模型 ${model}` : "已切换模型";
  }
  return "系统通知";
}

export const SystemEventActivityRow: React.FC<{ item: TurnItem; hookText?: string }> = ({
  item,
  hookText,
}) => {
  return (
    <div
      className="system-event-activity-row"
      data-system-event-type={item.type}
      role="status"
    >
      <SystemEventIconSvg type={item.type} />
      <span>{formatSystemEventText(item, hookText)}</span>
    </div>
  );
};
