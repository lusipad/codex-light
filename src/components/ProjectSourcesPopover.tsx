import React, { useEffect, useRef, useState } from "react";
import {
  CloverCodexIcon,
  DiffIcon,
  EllipsisIcon,
  FolderIcon,
  PlusIcon,
} from "./Icons";
import { EnvironmentActions, type EnvironmentActionsProps } from "./EnvironmentActions";
import "./ProjectSourcesPopover.css";

export type ProjectSourcesEnvironmentProps = Omit<
  EnvironmentActionsProps,
  "mode" | "embedded" | "headless" | "onActionTriggered"
>;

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
