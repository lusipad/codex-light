import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  BookOpen,
  Check,
  Copy,
  GitBranch,
  MoreHorizontal,
  RotateCcw,
  Share,
  ShieldCheck,
  Sparkles,
  Volume2,
} from "lucide-react";
import { copyTextToClipboard } from "../clipboard";
import { formatMessageClockTime } from "./UserMessageBubble";
import "./AssistantTurnFooter.css";

/** Compact combined thumbs-up/down outline glyph matching Official 26.1120 footer feedback icon. */
function FeedbackThumbPairIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 10V4.5a2 2 0 0 1 2-2l1.2 4.3a1 1 0 0 0 .96.7h3.34a1.5 1.5 0 0 1 1.46 1.84l-.8 3.6A1.5 1.5 0 0 1 13.7 14H7Z" />
      <path d="M4 10h3v4H4a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1Z" />
      <path d="M17 14v5.5a1.5 1.5 0 0 1-1.5 1.5l-.9-3.2a1 1 0 0 0-.96-.7H11.5" />
    </svg>
  );
}

export interface AssistantTurnFooterProps {
  text: string;
  isMostRecentTurn?: boolean;
  sentAtMs?: number | null;
  timestampLabel?: string | null;
  onCopy?: (text: string) => void | Promise<boolean | void>;
  onFork?: () => void | Promise<void>;
  onRollbackBeforeTurn?: () => void | Promise<void>;
  hookStatsSlot?: React.ReactNode;
  hookStatsCount?: number;
  onOpenHookStats?: () => void;
  autoReviewStatsCount?: number;
  autoReviewRejectedCount?: number;
  onOpenAutoReviewStats?: () => void;
  memoryCitationCount?: number;
  onOpenMemoryCitations?: () => void;
  usedSkillsCount?: number;
  onOpenUsedSkills?: () => void;
  goalAchievedTime?: string | null;
  disabled?: boolean;
}

export const AssistantTurnFooter: React.FC<AssistantTurnFooterProps> = ({
  text,
  isMostRecentTurn = false,
  sentAtMs,
  timestampLabel,
  onCopy,
  onFork,
  onRollbackBeforeTurn,
  hookStatsSlot,
  hookStatsCount = 0,
  onOpenHookStats,
  autoReviewStatsCount = 0,
  autoReviewRejectedCount = 0,
  onOpenAutoReviewStats,
  memoryCitationCount = 0,
  onOpenMemoryCitations,
  usedSkillsCount = 0,
  onOpenUsedSkills,
  goalAchievedTime,
  disabled = false,
}) => {
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);

  const formattedTime = timestampLabel ?? formatMessageClockTime(sentAtMs);
  const alwaysVisible = isMostRecentTurn || menuOpen;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setMenuOpen(false);
        moreBtnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const handleCopyText = async () => {
    let ok: boolean | void = true;
    if (onCopy) {
      ok = await onCopy(text);
    } else {
      ok = await copyTextToClipboard(text);
    }
    if (ok === false) return;
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    setCopied(true);
    copyTimerRef.current = setTimeout(() => {
      copyTimerRef.current = null;
      setCopied(false);
    }, 1500);
  };

  const hasAutoReviewItem = Boolean(
    onOpenAutoReviewStats && (autoReviewStatsCount > 0 || autoReviewRejectedCount > 0)
  );
  const hasHookStatsItem = Boolean(onOpenHookStats && hookStatsCount > 0);
  const hasMemoryItem = Boolean(onOpenMemoryCitations && memoryCitationCount > 0);
  const hasSkillsItem = Boolean(onOpenUsedSkills && usedSkillsCount > 0);
  const hasMetadataItems = hasAutoReviewItem || hasHookStatsItem || hasMemoryItem || hasSkillsItem;

  return (
    <div
      className="assistant-turn-footer turn-action-controls"
      data-assistant-turn-footer
      data-always-visible={alwaysVisible ? "true" : "false"}
      data-thread-find-skip
      data-markdown-copy="exclude"
    >
      <button
        type="button"
        className="assistant-footer-btn"
        aria-label={copied ? "已复制" : "复制"}
        title={copied ? "已复制" : "复制"}
        disabled={disabled}
        data-footer-action="copy"
        onClick={() => void handleCopyText()}
      >
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>

      <button
        type="button"
        className="assistant-footer-btn"
        aria-label="反馈"
        aria-disabled="true"
        disabled
        title="当前本地会话暂不支持提交云端反馈"
        data-footer-action="feedback"
      >
        <FeedbackThumbPairIcon size={14} />
      </button>

      <button
        type="button"
        className="assistant-footer-btn"
        aria-label="朗读"
        aria-disabled="true"
        disabled
        title="暂不支持语音朗读"
        data-footer-action="read-aloud"
      >
        <Volume2 size={14} />
      </button>

      <button
        type="button"
        className="assistant-footer-btn"
        aria-label="分享"
        aria-disabled="true"
        disabled
        title="本地会话暂不支持云端分享链接"
        data-footer-action="share"
      >
        <Share size={14} />
      </button>

      <div className="assistant-footer-more-wrap" ref={menuWrapRef}>
        <button
          ref={moreBtnRef}
          type="button"
          className="assistant-footer-btn"
          aria-label="更多操作"
          title="更多操作"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          disabled={disabled}
          data-footer-action="more"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <MoreHorizontal size={14} />
        </button>

        {menuOpen && (
          <div className="assistant-footer-menu" role="menu" aria-label="更多操作">
            {onFork && (
              <button
                type="button"
                role="menuitem"
                className="assistant-footer-menu-item"
                aria-label="在新聊天中创建分支"
                data-footer-menu-item="fork"
                onClick={() => {
                  setMenuOpen(false);
                  void onFork();
                }}
              >
                <GitBranch size={14} />
                <span>分支到新聊天</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              className="assistant-footer-menu-item"
              data-footer-menu-item="copy-markdown"
              onClick={() => {
                setMenuOpen(false);
                void handleCopyText();
              }}
            >
              <Copy size={14} />
              <span>复制 Markdown</span>
            </button>

            {onRollbackBeforeTurn && (
              <button
                type="button"
                role="menuitem"
                className="assistant-footer-menu-item danger"
                data-footer-menu-item="rollback"
                onClick={() => {
                  setMenuOpen(false);
                  void onRollbackBeforeTurn();
                }}
              >
                <RotateCcw size={14} />
                <span>回退到此消息前</span>
              </button>
            )}

            {hasMetadataItems && <div className="assistant-footer-menu-sep" role="separator" />}

            {hasAutoReviewItem && (
              <button
                type="button"
                role="menuitem"
                className="assistant-footer-menu-item"
                data-footer-menu-item="auto-review"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenAutoReviewStats?.();
                }}
              >
                <ShieldCheck size={14} />
                <span>
                  {autoReviewRejectedCount > 0
                    ? `自动审核统计（${autoReviewRejectedCount} 条被拒绝）`
                    : "自动审查统计信息"}
                </span>
              </button>
            )}

            {hasHookStatsItem && (
              <button
                type="button"
                role="menuitem"
                className="assistant-footer-menu-item"
                data-footer-menu-item="hook-stats"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenHookStats?.();
                }}
              >
                <Activity size={14} />
                <span>钩子统计信息</span>
              </button>
            )}

            {hasMemoryItem && (
              <button
                type="button"
                role="menuitem"
                className="assistant-footer-menu-item"
                data-footer-menu-item="memory-citations"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenMemoryCitations?.();
                }}
              >
                <BookOpen size={14} />
                <span>{memoryCitationCount} 条记忆引用</span>
              </button>
            )}

            {hasSkillsItem && (
              <button
                type="button"
                role="menuitem"
                className="assistant-footer-menu-item"
                data-footer-menu-item="used-skills"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenUsedSkills?.();
                }}
              >
                <Sparkles size={14} />
                <span>技能</span>
              </button>
            )}
          </div>
        )}
      </div>

      {hookStatsSlot && <span className="assistant-footer-slot">{hookStatsSlot}</span>}

      {goalAchievedTime && (
        <span className="assistant-footer-goal">已在 {goalAchievedTime} 内达成目标</span>
      )}

      {formattedTime && (
        <span className="assistant-footer-timestamp">{formattedTime}</span>
      )}
    </div>
  );
};
