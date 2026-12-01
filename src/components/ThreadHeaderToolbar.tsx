import React, { useEffect, useRef, useState } from "react";
import { EnvironmentActions } from "./EnvironmentActions";
import {
  ArrowLeftIcon,
  BottomPanelIcon,
  EllipsisIcon,
  ShareIcon,
  SummaryListCircleIcon,
  WorkspaceSplitToggleIcon,
} from "./Icons";
import {
  ProjectSourcesPopover,
  type ProjectSourcesEnvironmentProps,
  type SummarySideChatItem,
} from "./ProjectSourcesPopover";
import type { SubagentRow } from "../subagents";
import {
  ThreadActionsMenu,
  type ThreadActionItem,
} from "./ThreadActionsMenu";
import "./ThreadHeaderToolbar.css";

/** Standard uniform 28x28px class for the single top-right `…` ("聊天操作" / tooltip "更多") trigger button. */
export const THREAD_HEADER_MORE_BUTTON_CLASS = "thread-header-tool-btn thread-header-more-btn";

export interface ActiveSubagentHeaderMeta {
  threadId: string;
  displayName: string;
  role?: string | null;
  status?: string;
}

export interface ThreadHeaderToolbarProps {
  /** Active application route (`"thread"`, `"home"`, etc.). */
  route: string;
  /** Active thread ID; `[…]` and optional `[分享]` require an active thread on `"thread"` route. */
  activeThreadId: string | null;

  /** Thread `…` ("聊天操作" / tooltip "更多") menu items and callbacks. */
  threadMenuItems?: ThreadActionItem[];
  onThreadMenuAction?: (id: string) => void;
  onThreadMenuOpenChange?: (open: boolean) => void;
  /**
   * Optional pre-rendered `<ThreadActionsMenu />` node supplied by caller (e.g. `App.tsx`)
   * so caller-level AST tests inspecting `<ThreadActionsMenu />` continue to match directly.
   * When omitted, `ThreadHeaderToolbar` renders `<ThreadActionsMenu />` from `threadMenuItems`.
   */
  moreActionsSlot?: React.ReactNode;
  moreActionsAriaLabel?: string;
  moreActionsTooltip?: string;

  /** Optional Share button — rendered ONLY when `route === "thread" && activeThreadId && shareAvailable`. */
  shareAvailable?: boolean;
  onShare?: () => void;

  /** Summary (`摘要`) popover state & callbacks (rendered on `route === "thread"`). */
  summaryOpen?: boolean;
  onSummaryOpenChange?: (open: boolean) => void;
  workspaceName: string;
  workspacePath: string;
  onOpenChanges: () => void;
  onOpenSourcesHub?: () => void;
  onOpenWorkspaces?: () => void;
  /** Local environment actions embedded inside Summary popover and kept headless when closed for shortcuts. */
  environmentActions?: ProjectSourcesEnvironmentProps | null;

  /** Official 26.1120 Side Chat availability & Summary popover sections (P13 / P14). */
  canOpenSideChat?: boolean;
  sideChatUnavailableReason?: string;
  sideChats?: ReadonlyArray<SummarySideChatItem>;
  sideChatsLoading?: boolean;
  sideChatsError?: string | null;
  onRetrySideChats?: () => void;
  onOpenSideChatItem?: (item: SummarySideChatItem) => void;
  onArchiveSideChatItem?: (item: SummarySideChatItem) => void;
  subagents?: ReadonlyArray<SubagentRow>;
  onOpenBackgroundAgent?: (row: SubagentRow) => void;
  onOpenSubagentsPanel?: () => void;

  /** Official 26.1120 parent thread breadcrumb (`localConversation.parentThread`, `ELeC.j`) when viewing a subagent in main view. */
  parentThreadId?: string | null;
  parentThreadTitle?: string | null;
  onReturnToParentThread?: (parentId: string) => void;
  activeSubagentMeta?: ActiveSubagentHeaderMeta | null;

  /** Optional opt-in uniform `28x28px` bottom-panel toggle (default `false`, hidden unless explicitly enabled). */
  showBottomPanelToggle?: boolean;
  bottomPanelVisible?: boolean;
  bottomPanelShortcutHint?: string;
  onToggleBottomPanel?: () => void;

  /** Right workbench side-panel / tabs toggle (`显示标签页` / `隐藏标签页`). */
  showRightDrawer: boolean;
  onToggleRightDrawer: () => void;
  /** Whether the right-panel toggle also renders on `route === "home"` (default `true`, matching Official 26.1120). */
  showWorkspaceToggleOnHome?: boolean;
  rightDrawerShortcutHint?: string;
}

const noop = () => {};

function formatSubagentHeaderStatus(status?: string): { label: string; color: string } | null {
  if (!status) return null;
  if (status === "active" || status === "running") {
    return { label: "正在运行", color: "var(--accent-green, #22c55e)" };
  }
  if (status === "waiting") {
    return { label: "等待中", color: "var(--accent-amber, #f59e0b)" };
  }
  if (status === "done" || status === "completed") {
    return { label: "已完成", color: "var(--text-tertiary, #8e8e93)" };
  }
  if (status === "errored" || status === "failed") {
    return { label: "出错", color: "var(--accent-red, #ef4444)" };
  }
  if (status === "shutdown" || status === "closed") {
    return { label: "关闭", color: "var(--text-tertiary, #8e8e93)" };
  }
  return { label: status, color: "var(--text-tertiary, #8e8e93)" };
}

export const ThreadHeaderToolbar: React.FC<ThreadHeaderToolbarProps> = ({
  route,
  activeThreadId,
  threadMenuItems,
  onThreadMenuAction,
  onThreadMenuOpenChange,
  moreActionsSlot,
  moreActionsAriaLabel = "聊天操作",
  moreActionsTooltip = "更多",
  shareAvailable = false,
  onShare,
  summaryOpen,
  onSummaryOpenChange,
  workspaceName,
  workspacePath,
  onOpenChanges,
  onOpenSourcesHub,
  onOpenWorkspaces,
  environmentActions = null,
  canOpenSideChat,
  sideChatUnavailableReason,
  sideChats,
  sideChatsLoading,
  sideChatsError,
  onRetrySideChats,
  onOpenSideChatItem,
  onArchiveSideChatItem,
  subagents,
  onOpenBackgroundAgent,
  onOpenSubagentsPanel,
  parentThreadId,
  parentThreadTitle,
  onReturnToParentThread,
  activeSubagentMeta,
  showBottomPanelToggle = false,
  bottomPanelVisible = false,
  bottomPanelShortcutHint,
  onToggleBottomPanel,
  showRightDrawer,
  onToggleRightDrawer,
  showWorkspaceToggleOnHome = true,
  rightDrawerShortcutHint,
}) => {
  const [internalSummaryOpen, setInternalSummaryOpen] = useState(false);
  const summaryTriggerRef = useRef<HTMLButtonElement>(null);
  const moreSlotRef = useRef<HTMLDivElement>(null);

  const isThreadRoute = route === "thread";
  const isHomeRoute = route === "home";
  const isControlledSummary = summaryOpen !== undefined;
  const resolvedSummaryOpen = isThreadRoute && (isControlledSummary ? summaryOpen : internalSummaryOpen);

  const setSummaryOpen = (next: boolean) => {
    if (!isControlledSummary) {
      setInternalSummaryOpen(next);
    }
    onSummaryOpenChange?.(next);
  };

  useEffect(() => {
    if (!isThreadRoute && !isControlledSummary && internalSummaryOpen) {
      setInternalSummaryOpen(false);
    }
  }, [isThreadRoute, isControlledSummary, internalSummaryOpen]);

  const showMoreActions =
    isThreadRoute &&
    Boolean(activeThreadId) &&
    (moreActionsSlot !== undefined || (threadMenuItems !== undefined && onThreadMenuAction !== undefined));

  const syncMoreButtonTooltip = () => {
    const button = moreSlotRef.current?.querySelector<HTMLButtonElement>(".thread-actions-trigger");
    if (button && moreActionsTooltip) {
      button.setAttribute("title", moreActionsTooltip);
    }
  };

  useEffect(() => {
    if (!showMoreActions) return;
    syncMoreButtonTooltip();
  });

  const showShareButton = isThreadRoute && Boolean(activeThreadId) && Boolean(shareAvailable);
  const showSummaryButton = isThreadRoute;
  const showBottomPanelButton = showBottomPanelToggle === true && Boolean(onToggleBottomPanel);
  const showWorkspaceToggleButton = isThreadRoute || (isHomeRoute && showWorkspaceToggleOnHome);
  const mountHeadlessEnvironmentActions =
    (isThreadRoute || isHomeRoute) &&
    Boolean(environmentActions) &&
    !(showSummaryButton && resolvedSummaryOpen);

  const rightDrawerLabel = showRightDrawer ? "隐藏标签页" : "显示标签页";
  const rightDrawerTitle = [rightDrawerLabel, rightDrawerShortcutHint].filter(Boolean).join(" · ");
  const bottomPanelTitle = ["显示/隐藏底部面板", bottomPanelShortcutHint].filter(Boolean).join(" · ");

  const effectiveThreadMenuItems =
    canOpenSideChat === false && threadMenuItems
      ? threadMenuItems.map((item) =>
          item.id === "new_side_chat"
            ? {
                ...item,
                disabled: true,
                ...(sideChatUnavailableReason ? { hint: sideChatUnavailableReason } : {}),
              }
            : item
        )
      : threadMenuItems;

  const showParentBreadcrumb =
    isThreadRoute && Boolean(parentThreadId) && Boolean(onReturnToParentThread);
  const subagentDisplayName = activeSubagentMeta?.displayName
    ? activeSubagentMeta.displayName.replace(/^@+/, "").trim()
    : "";
  const subagentRole =
    activeSubagentMeta?.role && activeSubagentMeta.role.trim() !== "default"
      ? activeSubagentMeta.role.trim()
      : null;
  const subagentStatusInfo = formatSubagentHeaderStatus(activeSubagentMeta?.status);
  const parentReturnTitle = parentThreadTitle?.trim()
    ? `返回父级聊天：${parentThreadTitle.trim()}`
    : "返回父级聊天";

  return (
    <div
      className={`thread-header-toolbar${isHomeRoute ? " is-home" : ""}`}
      role="toolbar"
      aria-label="聊天工具栏"
    >
      {/* Keep local environment action keyboard shortcuts (e.g. Ctrl+Shift+D) registered with zero header DOM buttons. */}
      {mountHeadlessEnvironmentActions && environmentActions && (
        <EnvironmentActions {...environmentActions} mode="headless" />
      )}

      {/* 0. Official 26.1120 parent thread breadcrumb (`localConversation.parentThread`, `ELeC.j`) when inspecting a subagent */}
      {showParentBreadcrumb && parentThreadId && (
        <div
          className="thread-header-parent-breadcrumb"
          data-testid="parent-thread-breadcrumb"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            marginRight: 4,
            minWidth: 0,
            maxWidth: 320,
            WebkitAppRegion: "no-drag",
          } as React.CSSProperties}
        >
          <button
            type="button"
            className="thread-header-parent-chip"
            data-testid="parent-thread-return-btn"
            aria-label={parentReturnTitle}
            title={parentReturnTitle}
            onClick={() => onReturnToParentThread?.(parentThreadId)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              height: 26,
              padding: "0 10px 0 8px",
              borderRadius: 9999,
              border: "1px solid var(--border-color, rgba(128, 128, 128, 0.22))",
              background: "var(--bg-hover, rgba(128, 128, 128, 0.1))",
              color: "var(--text-primary)",
              fontSize: 12,
              fontWeight: 500,
              lineHeight: 1,
              cursor: "pointer",
              whiteSpace: "nowrap",
              flex: "0 0 auto",
            }}
          >
            <ArrowLeftIcon size={13} />
            <span>父级聊天</span>
          </button>
          {subagentDisplayName && (
            <span
              className="thread-header-subagent-meta"
              data-testid="active-subagent-header-meta"
              title={[
                subagentDisplayName,
                subagentRole ? `(${subagentRole})` : null,
                subagentStatusInfo?.label ?? null,
              ]
                .filter(Boolean)
                .join(" · ")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                fontSize: 12,
                color: "var(--text-secondary)",
                minWidth: 0,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {subagentStatusInfo && (
                <span
                  aria-hidden="true"
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: subagentStatusInfo.color,
                    flex: "0 0 auto",
                  }}
                />
              )}
              <span style={{ color: "var(--text-primary)", fontWeight: 500 }}>
                {subagentDisplayName}
              </span>
              {subagentRole && <span>({subagentRole})</span>}
            </span>
          )}
        </div>
      )}

      {/* 1. Single `…` chat actions menu (`aria-label="聊天操作"`, tooltip `更多`) */}
      {showMoreActions && (
        <div
          ref={moreSlotRef}
          className="thread-header-tool-slot thread-header-more-slot"
          data-header-action="more"
          title={moreActionsTooltip}
          data-tooltip={moreActionsTooltip}
          onPointerEnter={syncMoreButtonTooltip}
          onFocus={syncMoreButtonTooltip}
        >
          {moreActionsSlot !== undefined ? (
            moreActionsSlot
          ) : (
            <ThreadActionsMenu
              items={effectiveThreadMenuItems ?? []}
              onSelect={onThreadMenuAction ?? noop}
              onOpenChange={onThreadMenuOpenChange}
              align="right"
              buttonClassName={THREAD_HEADER_MORE_BUTTON_CLASS}
              label={<EllipsisIcon size={16} />}
              triggerAriaLabel={moreActionsAriaLabel}
            />
          )}
        </div>
      )}

      {/* 2. Optional Share button — strictly hidden when `shareAvailable` is falsy */}
      {showShareButton && (
        <button
          type="button"
          className="thread-header-tool-btn thread-header-share-btn"
          data-header-action="share"
          aria-label="分享"
          title="分享"
          onClick={onShare}
        >
          <ShareIcon size={16} />
        </button>
      )}

      {/* 3. Summary (`摘要`) popover trigger (`SummaryListCircleIcon`) hosting embedded `EnvironmentActions` */}
      {showSummaryButton && (
        <div className="thread-header-tool-slot thread-header-summary-slot" data-header-action="summary">
          <button
            ref={summaryTriggerRef}
            type="button"
            className={`thread-header-tool-btn project-sources-trigger thread-header-summary-btn${
              resolvedSummaryOpen ? " is-active" : ""
            }`}
            aria-label="摘要"
            title="摘要"
            aria-haspopup="dialog"
            aria-expanded={resolvedSummaryOpen}
            onClick={() => setSummaryOpen(!resolvedSummaryOpen)}
          >
            <SummaryListCircleIcon size={16} />
          </button>

          {resolvedSummaryOpen && (
            <ProjectSourcesPopover
              workspaceName={workspaceName}
              workspacePath={workspacePath}
              onOpenChanges={onOpenChanges}
              onOpenSourcesHub={onOpenSourcesHub}
              onOpenWorkspaces={onOpenWorkspaces}
              onClose={() => setSummaryOpen(false)}
              triggerRef={summaryTriggerRef}
              environmentActions={environmentActions}
              subagents={subagents}
              onOpenBackgroundAgent={onOpenBackgroundAgent}
              onOpenSubagentsPanel={onOpenSubagentsPanel}
              sideChats={sideChats}
              sideChatsLoading={sideChatsLoading}
              sideChatsError={sideChatsError}
              onRetrySideChats={onRetrySideChats}
              onOpenSideChatItem={onOpenSideChatItem}
              onArchiveSideChatItem={onArchiveSideChatItem}
            />
          )}
        </div>
      )}

      {/* 4. Optional opt-in bottom-panel toggle (uniform 28x28px ghost button; hidden by default) */}
      {showBottomPanelButton && (
        <button
          type="button"
          className={`thread-header-tool-btn thread-header-bottom-panel-btn${
            bottomPanelVisible ? " is-active" : ""
          }`}
          data-header-action="bottom-panel"
          aria-label="显示/隐藏底部面板"
          aria-pressed={bottomPanelVisible}
          title={bottomPanelTitle}
          onClick={onToggleBottomPanel}
        >
          <BottomPanelIcon size={16} />
        </button>
      )}

      {/* 5. Rightmost workspace side-panel / tabs toggle (`显示标签页` / `隐藏标签页`) */}
      {showWorkspaceToggleButton && (
        <button
          type="button"
          className={`thread-header-tool-btn thread-header-workspace-toggle-btn${
            showRightDrawer ? " is-active" : ""
          }`}
          data-header-action="workspace-tabs"
          aria-label={rightDrawerLabel}
          aria-pressed={showRightDrawer}
          title={rightDrawerTitle}
          onClick={onToggleRightDrawer}
        >
          <WorkspaceSplitToggleIcon size={16} open={showRightDrawer} />
        </button>
      )}
    </div>
  );
};
