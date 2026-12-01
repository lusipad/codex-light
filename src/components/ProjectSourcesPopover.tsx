import React, { useEffect, useRef, useState } from "react";
import {
  ArchiveIcon,
  CloverCodexIcon,
  DiffIcon,
  EllipsisIcon,
  FolderIcon,
  PlusIcon,
  SideChatBubbleIcon,
  SideChatUnreadBadgeIcon,
} from "./Icons";
import { EnvironmentActions, type EnvironmentActionsProps } from "./EnvironmentActions";
import { sortSubagentRowsByRecency, type SubagentRow } from "../subagents";
import { SubagentAvatar } from "./SubagentAvatar";
import "./ProjectSourcesPopover.css";

export type ProjectSourcesEnvironmentProps = Omit<
  EnvironmentActionsProps,
  "mode" | "embedded" | "headless" | "onActionTriggered"
>;

export interface SummarySideChatItem {
  id: string;
  tabId?: string;
  threadId?: string | null;
  title: string;
  persistent?: boolean;
  isOpen?: boolean;
  isStreaming?: boolean;
  hasUnread?: boolean;
  updatedAt?: number;
}

export interface ProjectSourcesPopoverProps {
  workspaceName: string;
  workspacePath: string;
  onOpenChanges: () => void;
  onOpenSourcesHub?: () => void;
  onOpenWorkspaces?: () => void;
  onClose: () => void;
  triggerRef?: React.RefObject<HTMLElement | null>;
  /** Local environment actions embedded inside the Summary popover (Official 26.1120 `728869 @595473`). */
  environmentActions?: ProjectSourcesEnvironmentProps | null;
  /** Official 26.1120 `728869 tQ/tB/tF` Subagents section inside Summary popover. */
  subagents?: ReadonlyArray<SubagentRow>;
  onOpenBackgroundAgent?: (row: SubagentRow) => void;
  onOpenSubagentsPanel?: () => void;
  /** Official 26.1120 `728869 aJ/aY` & `107353 OMEl` Side Chats section inside Summary popover. */
  sideChats?: ReadonlyArray<SummarySideChatItem>;
  sideChatsLoading?: boolean;
  sideChatsError?: string | null;
  onRetrySideChats?: () => void;
  onOpenSideChatItem?: (item: SummarySideChatItem) => void;
  onArchiveSideChatItem?: (item: SummarySideChatItem) => void;
}

export const ProjectSourcesPopover: React.FC<ProjectSourcesPopoverProps> = ({
  workspaceName,
  workspacePath,
  onOpenChanges,
  onOpenSourcesHub,
  onOpenWorkspaces,
  onClose,
  triggerRef,
  environmentActions,
  subagents,
  onOpenBackgroundAgent,
  onOpenSubagentsPanel,
  sideChats,
  sideChatsLoading = false,
  sideChatsError = null,
  onRetrySideChats,
  onOpenSideChatItem,
  onArchiveSideChatItem,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const projectActionsTriggerRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const triggerElRef = useRef<HTMLElement | null>(null);
  const restoreFocusRef = useRef(false);
  const suppressRestoreFocusRef = useRef(false);
  const [showProjectActions, setShowProjectActions] = useState(false);
  const showProjectActionsRef = useRef(showProjectActions);
  showProjectActionsRef.current = showProjectActions;

  useEffect(() => {
    const resolvedTrigger =
      triggerRef?.current ??
      popoverRef.current?.parentElement?.querySelector<HTMLElement>(".project-sources-trigger, .thread-header-summary-btn") ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    triggerElRef.current = resolvedTrigger;

    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (popoverRef.current?.querySelector("dialog[open]")) return;
      const triggerEl =
        triggerRef?.current ??
        triggerElRef.current ??
        popoverRef.current?.parentElement?.querySelector<HTMLElement>(".project-sources-trigger, .thread-header-summary-btn") ??
        null;
      // Ignore mousedown on the trigger button so its own onClick cleanly toggles closed without double-toggling.
      if (
        (triggerEl && triggerEl.contains(target)) ||
        target.closest?.(".project-sources-trigger, .thread-header-summary-btn")
      ) {
        return;
      }
      if (target.closest?.("input, textarea, select, button, a, [tabindex]:not([tabindex='-1'])")) {
        suppressRestoreFocusRef.current = true;
      }
      onCloseRef.current();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape") {
        if (e.defaultPrevented) return;
        if (popoverRef.current?.querySelector("dialog[open]")) return;
        if (showProjectActionsRef.current) {
          e.preventDefault();
          e.stopPropagation();
          setShowProjectActions(false);
          projectActionsTriggerRef.current?.focus();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        restoreFocusRef.current = true;
        onCloseRef.current();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      if (!suppressRestoreFocusRef.current) {
        const active = document.activeElement;
        const focusWasInside = Boolean(active && popoverRef.current?.contains(active));
        if (restoreFocusRef.current || focusWasInside) {
          const triggerEl = triggerRef?.current ?? triggerElRef.current;
          if (triggerEl && triggerEl.isConnected) {
            triggerEl.focus();
          }
        }
      }
    };
  }, [triggerRef]);

  return (
    <div className="project-sources-popover" ref={popoverRef} role="dialog" aria-label="摘要">
      {/* Top Project Header */}
      <div className="project-sources-header">
        <span className="project-sources-title" title={workspacePath}>
          {workspaceName || "codex-project"}
        </span>
        {onOpenWorkspaces && (
          <>
            <button
              ref={projectActionsTriggerRef}
              type="button"
              className="project-sources-icon-btn"
              aria-label="项目操作"
              title="项目操作"
              aria-haspopup="menu"
              aria-expanded={showProjectActions}
              onClick={() => setShowProjectActions((v) => !v)}
            >
              <EllipsisIcon size={14} />
            </button>

            {showProjectActions && (
              <div className="project-actions-flyout" role="menu" aria-label="项目操作">
                <button
                  type="button"
                  role="menuitem"
                  className="project-action-row"
                  onClick={() => {
                    setShowProjectActions(false);
                    onClose();
                    onOpenWorkspaces();
                  }}
                >
                  <FolderIcon size={14} />
                  <span>切换项目/工作区...</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Changes Shortcut */}
      <button
        type="button"
        className="project-sources-item"
        onClick={() => {
          onClose();
          onOpenChanges();
        }}
      >
        <span className="project-sources-item-icon">
          <DiffIcon size={16} />
        </span>
        <span className="project-sources-item-label">更改</span>
      </button>

      {/* Embedded Local Environment Actions (Official 26.1120 728869 @595473) */}
      {environmentActions && (
        <div className="project-sources-environment-section">
          <EnvironmentActions
            {...environmentActions}
            mode="embedded"
            onActionTriggered={onClose}
          />
        </div>
      )}

      {/* Official 26.1120 Subagents Section (728869 tQ / tB / tF) */}
      {(() => {
        const visibleSubagents = (subagents ?? []).filter((row) => row.displayName.trim().length > 0);
        if (visibleSubagents.length === 0) return null;
        const inlineSubagents = sortSubagentRowsByRecency(
          visibleSubagents.filter((row) => row.showInlineActivity)
        );
        const interactiveSubagents = sortSubagentRowsByRecency(
          visibleSubagents.filter((row) => !row.showInlineActivity)
        );
        const inlineWorking = inlineSubagents.filter((r) => r.status !== "done");
        const inlineDone = inlineSubagents.filter((r) => r.status === "done");
        const inlineAvatarRows = (inlineWorking.length > 0 ? inlineWorking : inlineDone).slice(0, 4);
        const interactiveActiveCount = interactiveSubagents.filter((r) => r.status !== "done").length;

        return (
          <div className="project-sources-subagents-section" data-testid="summary-subagents-section">
            <div className="project-sources-divider" />
            <div className="project-sources-section-header">
              <span className="project-sources-section-title">子智能体</span>
              {inlineSubagents.length === 0 && interactiveActiveCount > 0 && (
                <span className="project-sources-section-count">{interactiveActiveCount}</span>
              )}
            </div>

            {inlineSubagents.length > 0 && (
              <button
                type="button"
                className="project-sources-item project-sources-subagent-summary-btn"
                aria-label="打开子代理"
                onClick={() => {
                  onClose();
                  onOpenSubagentsPanel?.();
                }}
              >
                <span className="project-sources-subagent-avatars">
                  {inlineAvatarRows.map((row) => (
                    <SubagentAvatar key={row.conversationId} seed={row.conversationId} size={14} />
                  ))}
                </span>
                <span className="project-sources-item-label">
                  {inlineWorking.length > 0
                    ? `${inlineWorking.length} 个运行中`
                    : `${inlineDone.length} 完成`}
                </span>
                {inlineWorking.length > 0 && inlineDone.length > 0 && (
                  <span className="project-sources-subagent-meta">{inlineDone.length} 完成</span>
                )}
              </button>
            )}

            {interactiveSubagents.map((row) => {
              const tooltipParts: string[] = [];
              if (row.agentRole) tooltipParts.push(row.agentRole);
              const model = row.spawnModel ?? row.model;
              if (model) tooltipParts.push(`使用 ${model}`);
              const hasDiff =
                row.diffStats != null &&
                (row.diffStats.linesAdded > 0 || row.diffStats.linesRemoved > 0);

              return (
                <button
                  key={row.conversationId}
                  type="button"
                  className="project-sources-item"
                  title={tooltipParts.length > 0 ? tooltipParts.join("\n") : undefined}
                  onClick={() => {
                    onClose();
                    if (onOpenBackgroundAgent) onOpenBackgroundAgent(row);
                    else onOpenSubagentsPanel?.();
                  }}
                >
                  <span className="project-sources-item-icon">
                    <SubagentAvatar seed={row.conversationId} size={16} />
                  </span>
                  <span className="project-sources-item-label">{row.displayName}</span>
                  {row.status === "active" && (
                    <span className="project-sources-subagent-active subagent-shimmer-text">
                      运行中
                    </span>
                  )}
                  {hasDiff && row.diffStats && (
                    <span className="project-sources-subagent-diff">
                      {row.diffStats.linesAdded > 0 && (
                        <span className="is-add">+{row.diffStats.linesAdded}</span>
                      )}
                      {row.diffStats.linesRemoved > 0 && (
                        <span className="is-del">-{row.diffStats.linesRemoved}</span>
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        );
      })()}

      {/* Official 26.1120 Side Chats Section (728869 aJ/aY & 107353 OMEl) */}
      {(() => {
        const mergedSideChats: SummarySideChatItem[] = [];
        const seen = new Set<string>();
        for (const item of sideChats ?? []) {
          const dedupeKey = item.threadId || item.id;
          if (!dedupeKey || seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);
          mergedSideChats.push(item);
        }
        if (mergedSideChats.length === 0 && !sideChatsLoading && !sideChatsError) {
          return null;
        }
        return (
          <div className="project-sources-sidechats-section" data-testid="summary-sidechats-section">
            <div className="project-sources-divider" />
            <div className="project-sources-section-header">
              <span className="project-sources-section-title">侧边聊天</span>
              {mergedSideChats.length > 0 && (
                <span className="project-sources-section-count">{mergedSideChats.length}</span>
              )}
            </div>

            {sideChatsError ? (
              <div className="project-sources-sidechat-error" role="alert">
                <span className="project-sources-sidechat-error-text">{sideChatsError}</span>
                {onRetrySideChats && (
                  <button
                    type="button"
                    className="project-sources-sidechat-retry-btn"
                    onClick={() => onRetrySideChats()}
                  >
                    重试加载侧边聊天
                  </button>
                )}
              </div>
            ) : sideChatsLoading && mergedSideChats.length === 0 ? (
              <div className="project-sources-sidechat-loading">正在加载…</div>
            ) : (
              mergedSideChats.map((item) => (
                <div
                  key={item.threadId || item.id}
                  className="project-sources-sidechat-row"
                  data-sidechat-id={item.threadId || item.id}
                >
                  <button
                    type="button"
                    className={`project-sources-item project-sources-sidechat-btn${item.isOpen ? " is-active" : ""}`}
                    onClick={() => {
                      onClose();
                      onOpenSideChatItem?.(item);
                    }}
                  >
                    <span className="project-sources-item-icon">
                      {item.isStreaming ? (
                        <span className="project-sources-sidechat-spinner" aria-label="运行中" />
                      ) : item.hasUnread ? (
                        <SideChatUnreadBadgeIcon size={16} unread />
                      ) : (
                        <SideChatBubbleIcon size={16} />
                      )}
                    </span>
                    <span className="project-sources-item-label">
                      {item.title || "侧边聊天"}
                    </span>
                  </button>
                  {item.persistent && onArchiveSideChatItem && (
                    <button
                      type="button"
                      className="project-sources-icon-btn project-sources-sidechat-archive-btn"
                      aria-label="归档侧边聊天"
                      title="归档"
                      onClick={(e) => {
                        e.stopPropagation();
                        onArchiveSideChatItem(item);
                      }}
                    >
                      <ArchiveIcon size={13} />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        );
      })()}

      <div className="project-sources-divider" />

      {/* Sources Section */}
      <div className="project-sources-section-header">
        <span className="project-sources-section-title">来源</span>
        <button
          type="button"
          className="project-sources-icon-btn"
          aria-label="添加来源"
          title="添加来源"
          onClick={() => {
            onClose();
            onOpenSourcesHub?.();
          }}
        >
          <PlusIcon size={14} />
        </button>
      </div>

      {/* Codex Source Item */}
      <div className="project-sources-item project-sources-item--static">
        <span className="project-sources-item-icon">
          <CloverCodexIcon size={16} />
        </span>
        <span className="project-sources-item-label">Codex</span>
        <span className="project-source-status-dot" title="Codex 代理已就绪" />
      </div>

      {/* View All Item */}
      <button
        type="button"
        className="project-sources-item"
        onClick={() => {
          onClose();
          onOpenSourcesHub?.();
        }}
      >
        <span className="project-sources-item-icon">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="6" cy="19" r="3" />
            <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
            <circle cx="18" cy="5" r="3" />
          </svg>
        </span>
        <span className="project-sources-item-label">查看全部</span>
      </button>
    </div>
  );
};
