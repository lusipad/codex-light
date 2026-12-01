import React from "react";
import { ArrowDown } from "lucide-react";
import "./ThreadScrollToBottomButton.css";

/** Official 26.1120 scroll threshold (`632620 :: vFsk` / `113287 :: wqAy @15971`). */
export const SCROLL_TO_BOTTOM_THRESHOLD_PX = 112;

export interface ScrollDistanceMetrics {
  scrollHeight: number;
  scrollTop: number;
  clientHeight: number;
  responseSpacerHeight?: number;
}

export function shouldShowScrollToBottom(metrics: ScrollDistanceMetrics): boolean {
  const distanceFromBottom = metrics.scrollHeight - (metrics.scrollTop + metrics.clientHeight);
  return distanceFromBottom > (metrics.responseSpacerHeight ?? 0) + SCROLL_TO_BOTTOM_THRESHOLD_PX;
}

export interface ThreadScrollToBottomButtonProps {
  visible: boolean;
  isWorking?: boolean;
  onClick: () => void;
  bottomOffsetPx?: number;
  className?: string;
}

export const ThreadScrollToBottomButton: React.FC<ThreadScrollToBottomButtonProps> = ({
  visible,
  isWorking = false,
  onClick,
  bottomOffsetPx = 24,
  className = "",
}) => {
  if (!visible) return null;

  return (
    <button
      type="button"
      className={`thread-scroll-to-bottom-btn${className ? ` ${className}` : ""}`}
      aria-label="滚动到底部"
      title="滚动到底部"
      data-scroll-to-bottom-button
      data-working={isWorking ? "true" : "false"}
      style={{ ["--scroll-to-bottom-offset" as string]: `${bottomOffsetPx}px` }}
      onClick={onClick}
    >
      <span className="thread-scroll-to-bottom-arrow" aria-hidden="true">
        <ArrowDown size={16} />
      </span>
      {isWorking && (
        <span className="thread-scroll-to-bottom-dots" aria-hidden="true">
          <span className="thread-scroll-to-bottom-dot" />
          <span className="thread-scroll-to-bottom-dot" />
          <span className="thread-scroll-to-bottom-dot" />
        </span>
      )}
    </button>
  );
};
