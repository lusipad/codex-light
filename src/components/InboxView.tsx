import React, { useState } from "react";
import { BellIcon, CheckIcon, AutomationIcon, ShieldIcon, CloseIcon } from "./Icons";
import { InboxNotificationItem } from "../types";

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

function formatInboxTime(createdAt: number): string {
  const date = new Date(createdAt);
  if (!Number.isFinite(date.getTime())) return "";
  const now = new Date();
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
  onClearAll,
  onDeleteItem,
  onToggleRead,
  onSelectNotification,
  onNavigateScheduled,
}) => {
  const [filter, setFilter] = useState<"all" | "unread" | "automation" | "approval">("all");

  const visibleItems = items.filter((i) => {
    if (filter === "unread") return !i.read;
    if (filter === "automation") return i.kind === "automation";
    if (filter === "approval") return i.kind === "approval";
    return true;
  });

  return (
    <div className="full-route-view" style={{ background: "var(--bg-main)", overflowX: "hidden" }}>
      <div className="full-route-container" style={{ maxWidth: 768 }}>
        <div className="full-route-header" style={{ flexWrap: "wrap", gap: "12px 16px" }}>
          <div style={{ minWidth: 0 }}>
            <h1
              className="full-route-title"
              style={{
                fontSize: "calc(24px * var(--font-ui-scale, 1))",
                fontWeight: 500,
                lineHeight: "28.8px",
              }}
            >
              动态与收件箱
            </h1>
            <p className="full-route-subtitle" style={{ fontSize: "calc(14px * var(--font-ui-scale, 1))", lineHeight: "22px" }}>
              查看计划任务运行报告、后台完成的会话以及待处理的审批提醒。
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, maxWidth: "100%" }}>
            <div
              className="effort-segmented-bar"
              style={{
                display: "inline-flex",
                flexWrap: "wrap",
                gap: 2,
                background: "var(--bg-pill)",
                border: "1px solid var(--border-subtle)",
                borderRadius: 10,
                padding: 2,
                margin: 0,
              }}
            >
              {([
                ["all", `全部 (${items.length})`],
                ["unread", `未读 (${items.filter((i) => !i.read).length})`],
                ["automation", "自动化"],
                ["approval", "审批"],
              ] as const).map(([key, label]) => {
                const active = filter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`effort-segment-btn ${active ? "active" : ""}`}
                    style={{
                      height: 26,
                      padding: "0 10px",
                      borderRadius: 8,
                      fontSize: "calc(12.5px * var(--font-ui-scale, 1))",
                      fontWeight: active ? 500 : 430,
                      background: active ? "var(--bg-card)" : "transparent",
                      color: active ? "var(--text-primary)" : "var(--text-secondary)",
                      boxShadow: active ? "var(--shadow-sm)" : "none",
                      whiteSpace: "nowrap",
                    }}
                    onClick={() => setFilter(key)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {onNavigateScheduled && (
              <button
                type="button"
                className="secondary-pill-action-btn"
                style={{ height: 28, padding: "0 12px", borderRadius: 10, background: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
                onClick={onNavigateScheduled}
                title="查看已排期自动化任务列表"
              >
                <AutomationIcon size={13} />
                <span>已排期任务 (Scheduled)</span>
              </button>
            )}
            {items.some((i) => !i.read) && (
              <button
                type="button"
                className="secondary-pill-action-btn"
                style={{ height: 28, padding: "0 12px", borderRadius: 10, background: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
                onClick={onMarkAllRead}
                title="将所有通知标记为已读"
              >
                <CheckIcon size={13} />
                <span>全部已读</span>
              </button>
            )}
            {onClearAll && items.length > 0 && (
              <button
                type="button"
                className="secondary-pill-action-btn"
                style={{ height: 28, padding: "0 12px", borderRadius: 10, background: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
                onClick={onClearAll}
                title="清空所有收件箱通知"
              >
                <CloseIcon size={13} />
                <span>清空通知</span>
              </button>
            )}
          </div>
        </div>

        {loadError && (
          <div
            role="alert"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              padding: "10px 14px",
              borderRadius: 10,
              border: "1px solid var(--border-subtle)",
              color: "var(--accent-red)",
            }}
          >
            <span>{loadError}</span>
            <button
              type="button"
              className="secondary-pill-action-btn"
              style={{ height: 28, padding: "0 12px", borderRadius: 10, background: "var(--bg-card)" }}
              onClick={onRetryLoad}
            >
              重试读取通知
            </button>
          </div>
        )}
        {visibleItems.length === 0 ? (
          <div className="route-empty-state" style={{ borderTop: "1px solid var(--border-subtle)" }}>
            <BellIcon size={28} />
            <h3 style={{ fontWeight: 500 }}>{filter === "unread" ? "没有未读通知" : "暂无相关通知"}</h3>
            <p>当计划任务完成运行或后台会话需要你批准时，你会在此收到通知。</p>
          </div>
        ) : (
          <div className="inbox-list" style={{ gap: 0, borderTop: "1px solid var(--border-subtle)" }}>
            {visibleItems.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                className={`inbox-item-row ${!item.read ? "unread" : ""}`}
                style={{
                  background: "transparent",
                  border: 0,
                  borderBottom: "1px solid var(--border-subtle)",
                  borderLeft: !item.read ? "2px solid var(--accent-blue)" : "2px solid transparent",
                  borderRadius: 0,
                  padding: "12px 10px",
                }}
                onClick={() => onSelectNotification(item)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                  if (e.target instanceof Element && e.target.closest("button,a,input,select,textarea")) return;
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectNotification(item);
                  }
                }}
              >
                <div className="inbox-item-icon">
                  {item.kind === "automation" ? (
                    <AutomationIcon size={16} />
                  ) : item.kind === "approval" ? (
                    <ShieldIcon size={16} />
                  ) : (
                    <BellIcon size={16} />
                  )}
                </div>
                <div className="inbox-item-body">
                  <div className="inbox-item-title-row">
                    <span className="inbox-item-title">{item.title}</span>
                    {!item.read && <span className="inbox-unread-pill">未读</span>}
                  </div>
                  <span className="inbox-item-subtitle">{item.subtitle}</span>
                </div>
                <div className="inbox-item-right" style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span
                    className="inbox-item-time"
                    title={Number.isFinite(item.createdAt) ? new Date(item.createdAt).toLocaleString() : undefined}
                  >
                    {formatInboxTime(item.createdAt)}
                  </span>
                  {onToggleRead && (
                    <button
                      type="button"
                      className="thread-icon-btn"
                      title={item.read ? "标为未读" : "标为已读"}
                      aria-label={item.read ? "标为未读" : "标为已读"}
                      onClick={(e) => onToggleRead(item.id, e)}
                    >
                      <CheckIcon size={12} />
                    </button>
                  )}
                  {onDeleteItem && (
                    <button
                      type="button"
                      className="thread-icon-btn danger"
                      title="删除此通知"
                      aria-label="删除此通知"
                      onClick={(e) => onDeleteItem(item.id, e)}
                    >
                      <CloseIcon size={12} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
