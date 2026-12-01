import React, { useEffect, useId, useRef, useState } from "react";
import { listHooks, type HookInfo, type HooksListResult } from "../hooksClient";
import { HookStateOverriddenError, writeHookState } from "../hookState";
import {
  HOOKS_CHANGED_EVENT,
  dispatchHooksChanged,
  filterUnreviewedComposerHooks,
  formatHookEventLabel,
  formatHookItemTitle,
  formatHookReviewSource,
} from "../hooksRuntime";
import "./ComposerHookReview.css";

function ComposerHookGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path
        d="M10 1.98828C11.748 1.98828 13.165 3.40534 13.165 5.15332C13.165 6.67309 12.0936 7.94146 10.665 8.24707V13.791C10.665 15.2611 11.8541 16.4549 13.3242 16.46C14.8014 16.465 16.002 15.2683 16.002 13.791V12.4561L14.7666 13.3555C14.4696 13.5714 14.053 13.5059 13.8369 13.209C13.6211 12.912 13.6866 12.4953 13.9834 12.2793L15.9102 10.8779C16.5014 10.4481 17.3315 10.8708 17.332 11.6016V13.791C17.332 16.0046 15.5329 17.7976 13.3193 17.79C11.9296 17.7852 10.7079 17.0715 9.99512 15.9922C9.27848 17.0674 8.05588 17.7763 6.66699 17.7764C4.45877 17.7764 2.66797 15.9856 2.66797 13.7773V11.6016C2.66819 10.9163 3.39736 10.5025 3.97559 10.8076L4.08887 10.8779L6.0166 12.2793C6.31341 12.4953 6.37889 12.912 6.16309 13.209C5.94703 13.5059 5.53036 13.5714 5.2334 13.3555L3.99805 12.4561V13.7773C3.99805 15.251 5.19331 16.4463 6.66699 16.4463C8.14052 16.4461 9.33496 15.2509 9.33496 13.7773V8.24707C7.90642 7.94146 6.83496 6.67309 6.83496 5.15332C6.83496 3.40534 8.25202 1.98828 10 1.98828ZM10 3.31836C8.98656 3.31836 8.16504 4.13988 8.16504 5.15332C8.16504 6.16676 8.98656 6.98828 10 6.98828C11.0134 6.98828 11.835 6.16676 11.835 5.15332C11.835 4.13988 11.0134 3.31836 10 3.31836Z"
        fillRule="evenodd"
        clipRule="evenodd"
        fill="currentColor"
      />
    </svg>
  );
}

function ChevronDown14({ className }: { className?: string }) {
  return (
    <svg width={14} height={14} viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <path
        d="M11.6289 6.29537C11.8339 6.09035 12.166 6.09035 12.3711 6.29537C12.5761 6.5004 12.5761 6.83253 12.3711 7.03756L8.60641 10.8022C8.27129 11.1369 7.72863 11.1369 7.39352 10.8022L3.62887 7.03756C3.42384 6.83253 3.42384 6.5004 3.62887 6.29537C3.83389 6.09035 4.16603 6.09035 4.37105 6.29537L7.99996 9.92428L11.6289 6.29537Z"
        fill="currentColor"
      />
    </svg>
  );
}

function isOverriddenHookError(cause: unknown): boolean {
  if (typeof HookStateOverriddenError === "function" && cause instanceof HookStateOverriddenError) return true;
  if (cause instanceof Error && cause.name === "HookStateOverriddenError") return true;
  const text = cause instanceof Error ? cause.message : String(cause ?? "");
  return /覆盖/.test(text) || /overridden/i.test(text);
}

export interface HookReviewDialogProps {
  hooks: HookInfo[];
  cwds: string[];
  onClose: () => void;
  onApproved?: (updated: HooksListResult) => void;
  onOpenHooksSettings?: () => void;
}

export function HookReviewDialog({
  hooks,
  cwds,
  onClose,
  onApproved,
  onOpenHooksSettings,
}: HookReviewDialogProps) {
  const baseId = useId();
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [submittingMode, setSubmittingMode] = useState<"selected" | "all" | null>(null);
  const [error, setError] = useState<unknown>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const activeRef = useRef(true);
  const composingRef = useRef(false);
  const lastMouseDownRef = useRef<{ key: string; checked: boolean } | null>(null);
  const pending = submittingMode !== null;

  useEffect(() => {
    activeRef.current = true;
    const el = dialogRef.current;
    if (el && !el.open && typeof el.showModal === "function") el.showModal();
    cancelBtnRef.current?.focus();
    return () => {
      activeRef.current = false;
      if (el && el.open && typeof el.close === "function") el.close();
    };
  }, []);

  const toggleSelected = (key: string, checked: boolean) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const toggleExpanded = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const submit = async (mode: "selected" | "all") => {
    const chosen = mode === "all" ? hooks : hooks.filter((item) => selectedKeys.has(item.id));
    if (pending || chosen.length === 0) return;
    setSubmittingMode(mode);
    setError(null);
    try {
      const updated = await writeHookState(cwds, chosen, "trust", {
        isCurrent: () => activeRef.current,
      });
      if (!activeRef.current) return;
      dispatchHooksChanged();
      onApproved?.(updated);
      onClose();
    } catch (cause) {
      if (activeRef.current) setError(cause);
    } finally {
      if (activeRef.current) setSubmittingMode(null);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="hook-review-dialog"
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
        if (pending || composingRef.current || native?.isComposing || native?.keyCode === 229) return;
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget || pending || composingRef.current) return;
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
      onKeyDown={(event) => {
        if (
          (composingRef.current || event.nativeEvent?.isComposing || event.keyCode === 229) &&
          (event.key === "Escape" || event.key === "Enter")
        ) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <form
        className="hook-review-dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit("selected");
        }}
      >
        <header className="hook-review-dialog-header">
          <h2 id={`${baseId}-title`}>审查钩子</h2>
        </header>

        <div className="hook-review-dialog-list">
          {hooks.map((hook, index) => {
            const checked = selectedKeys.has(hook.id);
            const expanded = expandedKeys.has(hook.id);
            const title = formatHookItemTitle(hook, index);
            const detailsId = `${baseId}-${index}-details`;
            const cmd = typeof hook.raw?.command === "string" ? hook.raw.command : hook.command;
            const server = typeof hook.raw?.server === "string" ? hook.raw.server : hook.server;
            const tool = typeof hook.raw?.tool === "string" ? hook.raw.tool : hook.tool;

            return (
              <div
                key={hook.id}
                className={`hook-review-item${checked ? " is-selected" : ""}`}
                role="presentation"
                onMouseDown={(event) => {
                  if (event.detail === 1) lastMouseDownRef.current = { key: hook.id, checked };
                }}
                onClick={(event) => {
                  if (pending) return;
                  const target = event.target as Element | null;
                  if (target && typeof target.closest === "function" && target.closest("button, input, label")) return;
                  const selection = event.currentTarget.ownerDocument?.getSelection?.();
                  if (selection && !selection.isCollapsed) {
                    if (event.detail > 1 && lastMouseDownRef.current?.key === hook.id) {
                      toggleSelected(hook.id, lastMouseDownRef.current.checked);
                    }
                    return;
                  }
                  toggleSelected(hook.id, !checked);
                }}
              >
                <div className="hook-review-item-row">
                  <input
                    id={`${baseId}-${index}`}
                    type="checkbox"
                    className="hook-review-checkbox"
                    data-hook-review-checkbox={hook.id}
                    checked={checked}
                    disabled={pending}
                    onChange={(event) => toggleSelected(hook.id, event.target.checked)}
                  />
                  <label htmlFor={`${baseId}-${index}`} className="hook-review-label">
                    <span className="hook-review-title" title={title}>
                      {title}
                    </span>
                    <span
                      className={`hook-review-badge ${
                        hook.trustStatus === "modified" ? "is-modified" : "is-new"
                      }`}
                    >
                      {hook.trustStatus === "modified" ? "已修改" : "新建"}
                    </span>
                  </label>
                  <button
                    type="button"
                    className="hook-review-details-btn"
                    data-hook-review-details={hook.id}
                    aria-label="详情"
                    title="详情"
                    aria-expanded={expanded}
                    aria-controls={detailsId}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleExpanded(hook.id);
                    }}
                  >
                    <ChevronDown14 className={`hook-review-chevron${expanded ? " is-open" : ""}`} />
                  </button>
                </div>

                {expanded && (
                  <div id={detailsId} className="hook-review-details">
                    <dl>
                      <dt>来源</dt>
                      <dd>{formatHookReviewSource(hook)}</dd>
                      <dt>Hook 类型</dt>
                      <dd>{formatHookEventLabel(hook.event)}</dd>
                      {(hook.handlerType === "prompt" || hook.handlerType === "agent") && (
                        <>
                          <dt>处理程序</dt>
                          <dd>{hook.handlerType === "prompt" ? "提示" : "智能体"}</dd>
                        </>
                      )}
                      {hook.handlerType === "command" && typeof cmd === "string" && (
                        <>
                          <dt>命令</dt>
                          <dd>
                            <code>{cmd}</code>
                          </dd>
                        </>
                      )}
                      {hook.handlerType === "mcpTool" && (
                        <>
                          {typeof server === "string" && (
                            <>
                              <dt>MCP 服务器</dt>
                              <dd>
                                <code>{server}</code>
                              </dd>
                            </>
                          )}
                          {typeof tool === "string" && (
                            <>
                              <dt>工具</dt>
                              <dd>
                                <code>{tool}</code>
                              </dd>
                            </>
                          )}
                        </>
                      )}
                      {hook.matcher != null && (
                        <>
                          <dt>匹配器</dt>
                          <dd>
                            <code>{hook.matcher}</code>
                          </dd>
                        </>
                      )}
                      {typeof hook.timeoutSec === "number" && (
                        <>
                          <dt>超时</dt>
                          <dd>{hook.timeoutSec} 秒</dd>
                        </>
                      )}
                    </dl>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {error != null && (
          <div className="hook-review-error-wrap">
            <p role="alert" className="hook-review-error">
              {isOverriddenHookError(error)
                ? "另一个配置层覆盖了这些钩子设置，必须先修改该配置层，批准才能生效"
                : "未能允许使用钩子"}
            </p>
          </div>
        )}

        <footer className="hook-review-dialog-footer">
          <p className="hook-review-persistence-note">
            你可以稍后在
            <button
              type="button"
              className="hook-review-settings-link"
              disabled={pending}
              onClick={() => {
                onClose();
                onOpenHooksSettings?.();
              }}
            >
              设置
            </button>
            中更改此选项
          </p>
          <div className="hook-review-footer-actions">
            <button
              ref={cancelBtnRef}
              type="button"
              className="hook-review-btn hook-review-btn-ghost"
              disabled={pending}
              onClick={onClose}
            >
              以后再说
            </button>
            <button
              type="submit"
              className="hook-review-btn hook-review-btn-outline"
              disabled={pending || selectedKeys.size === 0}
            >
              {submittingMode === "selected" ? "正在保存…" : "允许所选项"}
            </button>
            <button
              type="button"
              className="hook-review-btn hook-review-btn-primary"
              disabled={pending || hooks.length === 0}
              onClick={() => void submit("all")}
            >
              {submittingMode === "all" ? "正在保存…" : "全部允许"}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}

export interface ComposerHookReviewProps {
  cwd?: string | null;
  connectionIdentity?: string;
  disabled?: boolean;
  onOpenHooksSettings?: () => void;
}

export function ComposerHookReview({
  cwd,
  connectionIdentity = "local",
  disabled = false,
  onOpenHooksSettings,
}: ComposerHookReviewProps) {
  const [data, setData] = useState<HooksListResult | null>(null);
  const [dialogHooks, setDialogHooks] = useState<HookInfo[] | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const triggerBtnRef = useRef<HTMLButtonElement>(null);
  const generationRef = useRef(0);
  const trimmedCwd = cwd?.trim() || "";

  useEffect(() => {
    if (disabled || typeof window === "undefined") return;
    const handleChanged = () => setRefreshTick((value) => value + 1);
    window.addEventListener(HOOKS_CHANGED_EVENT, handleChanged);
    return () => window.removeEventListener(HOOKS_CHANGED_EVENT, handleChanged);
  }, [disabled]);

  useEffect(() => {
    if (disabled) {
      setData(null);
      setDialogHooks(null);
      return;
    }
    const version = ++generationRef.current;
    const cwds = trimmedCwd ? [trimmedCwd] : [];
    let cancelled = false;
    void listHooks(cwds)
      .then((result) => {
        if (!cancelled && generationRef.current === version) {
          setData(result);
        }
      })
      .catch(() => {
        if (!cancelled && generationRef.current === version) {
          setData(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [trimmedCwd, connectionIdentity, disabled, refreshTick]);

  const unreviewed = filterUnreviewedComposerHooks(data, trimmedCwd || null);
  if (disabled || (unreviewed.length === 0 && dialogHooks === null)) {
    return null;
  }

  const tooltip = `审查钩子 · ${unreviewed.length} 个待批准`;
  const cwds = trimmedCwd ? [trimmedCwd] : [];

  const handleClose = () => {
    setDialogHooks(null);
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => triggerBtnRef.current?.focus());
    }
  };

  return (
    <>
      <button
        ref={triggerBtnRef}
        type="button"
        data-testid="composer-hook-review-btn"
        className="composer-hook-review-btn"
        aria-label="审查钩子"
        title={tooltip}
        data-tooltip={tooltip}
        onClick={() => setDialogHooks(unreviewed)}
      >
        <ComposerHookGlyph size={17} />
        <span className="composer-hook-review-dot" aria-hidden="true" />
      </button>
      {dialogHooks !== null && (
        <HookReviewDialog
          hooks={dialogHooks}
          cwds={cwds}
          onClose={handleClose}
          onApproved={(updated) => setData(updated)}
          onOpenHooksSettings={onOpenHooksSettings}
        />
      )}
    </>
  );
}
