import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AutomationIcon,
  BellIcon,
  CheckIcon,
  CloseIcon,
  FilterIcon,
  SearchIcon,
  ShieldIcon,
} from "./Icons";
import { InboxNotificationItem } from "../types";
import "./InboxView.css";

export interface InboxViewProps {
  items: InboxNotificationItem[];
  loadError?: string | null;
  onRetryLoad?: () => void;
  onMarkAllRead: () => void;
  onClearAll?: () => void;
  onDeleteItem?: (id: string, e: React.MouseEvent) => void;
  onToggleRead?: (id: string, e: React.MouseEvent) => void;
  onSelectNotification: (item: InboxNotificationItem) => void;
  onNavigateScheduled?: () => void;
}

function formatInboxTime(createdAt: number, nowMs: number): string {
  const date = new Date(createdAt);
  if (!Number.isFinite(date.getTime())) return "";
  const diffMs = nowMs - createdAt;
  if (Math.abs(diffMs) < 60_000) return "刚刚";
  if (diffMs > 0 && diffMs < 3_600_000) {
    return `${Math.floor(diffMs / 60_000)} 分钟前`;
  }
  const now = new Date(nowMs);
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (isToday) return `${hh}:${mm}`;
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${month}-${day} ${hh}:${mm}`;
}

export const InboxView: React.FC<InboxViewProps> = ({
  items,
  loadError,
  onRetryLoad,
  onMarkAllRead,
  onDeleteItem,
  onToggleRead,
  onSelectNotification,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const filterWrapperRef = useRef<HTMLDivElement | null>(null);
  const filterTriggerRef = useRef<HTMLButtonElement | null>(null);
  const filterMenuRef = useRef<HTMLDivElement | null>(null);
  const filterFocusLastRef = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!filterOpen) return;
    const controls = filterMenuRef.current?.querySelectorAll<HTMLButtonElement>(
      "button:not(:disabled)"
    );
    controls?.[filterFocusLastRef.current ? controls.length - 1 : 0]?.focus();
  }, [filterOpen]);

  useEffect(() => {
    if (!filterOpen) return;
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && filterWrapperRef.current?.contains(target)) return;
      setFilterOpen(false);
    };
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [filterOpen]);

  const unreadCount = useMemo(
    () => items.filter((item) => !item.read).length,
    [items]
  );

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();

  const visibleItems = useMemo(() => {
    return items.filter((item) => {
      if (unreadOnly && item.read) return false;
      if (!normalizedQuery) return true;
      return (
        item.title.toLocaleLowerCase().includes(normalizedQuery) ||
        item.subtitle.toLocaleLowerCase().includes(normalizedQuery)
      );
    });
  }, [items, unreadOnly, normalizedQuery]);

  const emptyState = useMemo(() => {
    if (normalizedQuery) {
      return {
        title: "未找到匹配的通知",
        description: "试试其他名称或关键词。",
      };
    }
    if (unreadOnly) {
      return {
        title: "你已查看所有通知",
        description: "新通知会显示在这里。",
      };
    }
    return {
      title: "暂无通知",
      description: "工作空间的新通知会显示在这里",
    };
  }, [normalizedQuery, unreadOnly]);

  const handleListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      (event.key !== "ArrowDown" && event.key !== "ArrowUp") ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229
    ) {
      return;
    }
    const rows = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>("[data-activity-id]")
    );
    const index = rows.findIndex((row) => row === event.target);
    if (rows.length === 0 || (index === -1 && event.target !== event.currentTarget)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const nextIndex =
      index === -1
        ? event.key === "ArrowDown"
          ? 0
          : rows.length - 1
        : index + (event.key === "ArrowDown" ? 1 : -1);
    rows[nextIndex]?.focus();
  };

  return (
    <section className="inbox-activity-view" aria-label="通知">
      <div className="inbox-activity-container">
        <header className="inbox-activity-header">
          <h1 className="inbox-activity-title">通知</h1>
          <div className="inbox-activity-toolbar">
            <label className="inbox-activity-search">
              <SearchIcon size={14} />
              <input
                type="text"
                aria-label="搜索通知"
                placeholder="搜索通知"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                  if (event.key === "Escape" && searchQuery) {
                    event.preventDefault();
                    event.stopPropagation();
                    setSearchQuery("");
                  }
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="inbox-activity-search-clear"
                  aria-label="清除搜索"
                  title="清除搜索"
                  onClick={() => setSearchQuery("")}
                >
                  <CloseIcon size={12} />
                </button>
              )}
            </label>

            <div
              ref={filterWrapperRef}
              className="inbox-activity-filter"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setFilterOpen(false);
                }
              }}
            >
              <button
                ref={filterTriggerRef}
                type="button"
                className={`inbox-activity-filter-trigger${unreadOnly ? " is-active" : ""}`}
                aria-label="筛选通知"
                aria-haspopup="menu"
                aria-expanded={filterOpen}
                title="筛选通知"
                onClick={() => {
                  filterFocusLastRef.current = false;
                  setFilterOpen((open) => !open);
                }}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                  event.preventDefault();
                  filterFocusLastRef.current = event.key === "ArrowUp";
                  setFilterOpen(true);
                }}
              >
                <FilterIcon size={14} />
                <span>筛选通知</span>
                {unreadOnly && <span className="inbox-activity-filter-dot" aria-hidden="true" />}
              </button>

              {filterOpen && (
                <div
                  ref={filterMenuRef}
                  className="inbox-activity-filter-menu"
                  role="menu"
                  aria-label="筛选通知"
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                    if (event.key === "Escape") {
                      event.preventDefault();
                      event.stopPropagation();
                      setFilterOpen(false);
                      filterTriggerRef.current?.focus();
                      return;
                    }
                    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
                      event.preventDefault();
                      const controls = Array.from(
                        event.currentTarget.querySelectorAll<HTMLButtonElement>(
                          "button:not(:disabled)"
                        )
                      );
                      if (controls.length === 0) return;
                      const currentIndex = controls.indexOf(
                        document.activeElement as HTMLButtonElement
                      );
                      const nextIndex =
                        event.key === "Home"
                          ? 0
                          : event.key === "End"
                            ? controls.length - 1
                            : currentIndex < 0
                              ? event.key === "ArrowDown"
                                ? 0
                                : controls.length - 1
                              : (currentIndex +
                                  (event.key === "ArrowDown" ? 1 : -1) +
                                  controls.length) %
                                controls.length;
                      controls[nextIndex]?.focus();
                    }
                  }}
                >
                  <span className="inbox-activity-menu-heading">通知类型</span>
                  <button
                    type="button"
                    className="inbox-activity-menu-item"
                    role="menuitemradio"
                    aria-checked={true}
                    onClick={() => {
                      setFilterOpen(false);
                      filterTriggerRef.current?.focus();
                    }}
                  >
                    <span>所有类型</span>
                    <span className="inbox-activity-menu-check" aria-hidden="true">
                      <CheckIcon size={13} />
                    </span>
                  </button>
                  <button
                    type="button"
                    className="inbox-activity-menu-item"
                    role="menuitemradio"
                    aria-checked={false}
                    disabled
                    title="需登录 ChatGPT 工作空间通知服务"
                  >
                    <span>提及</span>
                  </button>
                  <button
                    type="button"
                    className="inbox-activity-menu-item"
                    role="menuitemradio"
                    aria-checked={false}
                    disabled
                    title="需登录 ChatGPT 工作空间通知服务"
                  >
                    <span>与你共享</span>
                  </button>
                  <div className="inbox-activity-menu-separator" role="separator" />
                  <button
                    type="button"
                    className="inbox-activity-menu-item"
                    role="menuitemcheckbox"
                    aria-checked={unreadOnly}
                    onClick={() => {
                      setUnreadOnly((current) => !current);
                      setFilterOpen(false);
                      filterTriggerRef.current?.focus();
                    }}
                  >
                    <span>仅显示未读</span>
                    {unreadOnly && (
                      <span className="inbox-activity-menu-check" aria-hidden="true">
                        <CheckIcon size={13} />
                      </span>
                    )}
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className="inbox-activity-readall-btn"
              disabled={unreadCount === 0}
              onClick={onMarkAllRead}
              title={unreadCount > 0 ? "全部标为已读" : "暂无未读通知"}
            >
              <CheckIcon size={13} />
              <span>全部标为已读</span>
            </button>
          </div>
        </header>

        {loadError && (
          <div className="inbox-activity-error" role="alert">
            <span>{loadError}</span>
            {onRetryLoad && (
              <button
                type="button"
                className="inbox-activity-retry-btn"
                onClick={onRetryLoad}
              >
                重试
              </button>
            )}
          </div>
        )}

        {visibleItems.length === 0 ? (
          <div className="inbox-activity-empty">
            <div className="inbox-activity-empty-icon" aria-hidden="true">
              <BellIcon size={22} />
            </div>
            <h2>{emptyState.title}</h2>
            <p>{emptyState.description}</p>
          </div>
        ) : (
          <div
            className="inbox-activity-list"
            role="list"
            aria-label="通知列表"
            onKeyDown={handleListKeyDown}
          >
            {visibleItems.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                data-activity-id={item.id}
                data-state={!item.read ? "unread" : "read"}
                className="inbox-activity-row"
                onClick={() => onSelectNotification(item)}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                  if (
                    event.target instanceof Element &&
                    event.target.closest("button,a,input,select,textarea")
                  ) {
                    return;
                  }
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelectNotification(item);
                  }
                }}
              >
                <span className="inbox-activity-unread-slot">
                  {!item.read && (
                    <span
                      className="inbox-activity-unread-dot"
                      aria-label="未读"
                      title="未读"
                    />
                  )}
                </span>
                <div className="inbox-activity-row-icon" aria-hidden="true">
                  {item.kind === "automation" ? (
                    <AutomationIcon size={15} />
                  ) : item.kind === "approval" ? (
                    <ShieldIcon size={15} />
                  ) : (
                    <BellIcon size={15} />
                  )}
                </div>
                <div className="inbox-activity-row-body">
                  <span className="inbox-activity-row-title">{item.title}</span>
                  {item.subtitle && (
                    <span className="inbox-activity-row-subtitle">{item.subtitle}</span>
                  )}
                </div>
                <div className="inbox-activity-row-right">
                  <span
                    className="inbox-activity-row-time"
                    title={
                      Number.isFinite(item.createdAt)
                        ? new Date(item.createdAt).toLocaleString("zh-CN")
                        : undefined
                    }
                  >
                    {formatInboxTime(item.createdAt, nowMs)}
                  </span>
                  {(onToggleRead || onDeleteItem) && (
                    <div className="inbox-activity-row-actions">
                      {onToggleRead && (
                        <button
                          type="button"
                          className="inbox-activity-icon-btn"
                          title={item.read ? "标为未读" : "标为已读"}
                          aria-label={item.read ? "标为未读" : "标为已读"}
                          onClick={(event) => onToggleRead(item.id, event)}
                        >
                          <CheckIcon size={12} />
                        </button>
                      )}
                      {onDeleteItem && (
                        <button
                          type="button"
                          className="inbox-activity-icon-btn is-danger"
                          title="删除此通知"
                          aria-label="删除此通知"
                          onClick={(event) => onDeleteItem(item.id, event)}
                        >
                          <CloseIcon size={12} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
