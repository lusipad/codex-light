import React, { useEffect, useRef, useState } from "react";
import { QueuedFollowupPrompt } from "../types";
import { isImeComposingEvent } from "../composerKeymap";
import "./ComposerQueuedTray.css";

export interface ComposerQueuedTrayProps {
  items: QueuedFollowupPrompt[];
  busy?: boolean;
  isStreaming: boolean;
  isCompacting?: boolean;
  pausedDueToInterrupt?: boolean;
  notice?: string | null;
  unconfirmedDeliveries?: ReadonlyMap<string, "accepted" | "unknown"> | null;
  editingItemId?: string | null;
  onCancelEdit?: () => void;
  onSteer: (item: QueuedFollowupPrompt) => void | Promise<void>;
  onStartNext?: (item?: QueuedFollowupPrompt) => void | Promise<void>;
  onResumeQueue?: () => void | Promise<void>;
  onUpdateItem?: (
    item: QueuedFollowupPrompt,
    nextText: string,
  ) => void | Promise<void>;
  onReorderItems?: (orderedIds: string[]) => void | Promise<void>;
  onDeleteItem: (item: QueuedFollowupPrompt) => void | Promise<void>;
  onUndoDelete?: (item: QueuedFollowupPrompt) => void | Promise<void>;
  onEditInComposer?: (item: QueuedFollowupPrompt) => void;
  onOpenSideChat?: (item: QueuedFollowupPrompt) => void | Promise<void>;
  /** Alias matching Official `composer.queuedMessage.openInSideChat`; receives the full queued item for atomic transfer. */
  onOpenInSideChat?: (item: QueuedFollowupPrompt) => void | Promise<void>;
  canOpenSideChat?: boolean;
}

export function reorderQueueIds(
  ids: readonly string[],
  fromIndex: number,
  toIndex: number,
): string[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= ids.length ||
    toIndex >= ids.length ||
    fromIndex === toIndex
  ) {
    return [...ids];
  }
  const next = [...ids];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

function countNonTextAttachments(item: QueuedFollowupPrompt): number {
  if (!Array.isArray(item.input)) return 0;
  return item.input.filter(
    (entry) => entry && typeof entry === "object" && entry.type !== "text",
  ).length;
}

function GripIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
    >
      <circle cx="5.5" cy="4" r="1.15" />
      <circle cx="10.5" cy="4" r="1.15" />
      <circle cx="5.5" cy="8" r="1.15" />
      <circle cx="10.5" cy="8" r="1.15" />
      <circle cx="5.5" cy="12" r="1.15" />
      <circle cx="10.5" cy="12" r="1.15" />
    </svg>
  );
}

function SteerIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 12.5V3.5" />
      <path d="m4.5 7 3.5-3.5L11.5 7" />
    </svg>
  );
}

function EditPencilIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M11.3 2.5a1.5 1.5 0 0 1 2.1 2.1l-7.5 7.5-3 .9.9-3 7.5-7.5Z" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.8 4.2h10.4" />
      <path d="M6.2 4.2V3a1 1 0 0 1 1-1h1.6a1 1 0 0 1 1 1v1.2" />
      <path d="M4.2 4.2 4.8 13a1.2 1.2 0 0 0 1.2 1.1h4a1.2 1.2 0 0 0 1.2-1.1l.6-8.8" />
    </svg>
  );
}

function ArrowUpSmallIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m4.5 9.5 3.5-3.5 3.5 3.5" />
    </svg>
  );
}

function ArrowDownSmallIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m4.5 6.5 3.5 3.5 3.5-3.5" />
    </svg>
  );
}

export const ComposerQueuedTray: React.FC<ComposerQueuedTrayProps> = ({
  items,
  busy = false,
  isStreaming,
  isCompacting = false,
  pausedDueToInterrupt = false,
  notice = null,
  unconfirmedDeliveries = null,
  editingItemId = null,
  onCancelEdit,
  onSteer,
  onStartNext,
  onResumeQueue,
  onUpdateItem,
  onReorderItems,
  onDeleteItem,
  onUndoDelete,
  onEditInComposer,
  onOpenSideChat,
  onOpenInSideChat,
  canOpenSideChat = true,
}) => {
  const openInSideChatHandler = onOpenInSideChat ?? onOpenSideChat;
  const [localEditingId, setLocalEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [deletedItem, setDeletedItem] = useState<QueuedFollowupPrompt | null>(null);
  const [restoredBanner, setRestoredBanner] = useState(false);
  const editInputRef = useRef<HTMLTextAreaElement | null>(null);
  const composingRef = useRef(false);

  const activeEditId = editingItemId ?? localEditingId;

  useEffect(() => {
    if (!activeEditId) return;
    const target = items.find((item) => item.id === activeEditId);
    if (!target) {
      setLocalEditingId(null);
      onCancelEdit?.();
      return;
    }
    setEditDraft(target.text);
    requestAnimationFrame(() => {
      const input = editInputRef.current;
      if (!input) return;
      input.focus({ preventScroll: true });
      input.setSelectionRange(input.value.length, input.value.length);
    });
  }, [activeEditId]);

  const startEdit = (item: QueuedFollowupPrompt) => {
    if (busy) return;
    if (onUpdateItem) {
      setLocalEditingId(item.id);
      setEditDraft(item.text);
      return;
    }
    onEditInComposer?.(item);
  };

  const cancelEdit = () => {
    setLocalEditingId(null);
    setEditDraft("");
    onCancelEdit?.();
  };

  const commitEdit = async (item: QueuedFollowupPrompt) => {
    const trimmed = editDraft.trim();
    if (!trimmed || busy) return;
    if (trimmed === item.text.trim()) {
      cancelEdit();
      return;
    }
    await onUpdateItem?.(item, trimmed);
    setLocalEditingId(null);
    onCancelEdit?.();
  };

  const handleMove = (fromIndex: number, toIndex: number) => {
    if (busy || !onReorderItems || fromIndex === toIndex) return;
    const orderedIds = reorderQueueIds(
      items.map((item) => item.id),
      fromIndex,
      toIndex,
    );
    void onReorderItems(orderedIds);
  };

  const handleDelete = async (item: QueuedFollowupPrompt) => {
    if (busy) return;
    setRestoredBanner(false);
    await onDeleteItem(item);
    if (onUndoDelete) {
      setDeletedItem(item);
    }
  };

  const handleUndo = async () => {
    if (!deletedItem || !onUndoDelete || busy) return;
    const target = deletedItem;
    setDeletedItem(null);
    await onUndoDelete(target);
    setRestoredBanner(true);
  };

  const unconfirmedEntries = items
    .map((item) => {
      const status = unconfirmedDeliveries?.get(item.id);
      return status ? { item, status } : null;
    })
    .filter((entry): entry is { item: QueuedFollowupPrompt; status: "accepted" | "unknown" } => entry !== null);

  if (
    items.length === 0 &&
    !notice &&
    !deletedItem &&
    !restoredBanner
  ) {
    return null;
  }

  return (
    <div
      className="composer-queued-tray"
      role="region"
      aria-label="排队消息队列"
      data-testid="composer-queued-tray"
    >
      {notice && (
        <div className="composer-queued-banner error" role="alert">
          <span>{notice}</span>
        </div>
      )}

      {unconfirmedEntries.map(({ item, status }) => (
        <div key={`warn:${item.id}`} className="composer-queued-banner warning" role="alert">
          <span>
            {status === "accepted"
              ? "此消息已发送，原队列清理未完成。请点击删除重试清理，勿重复发送。"
              : "此消息的引导结果未确认，已暂停重复发送。请核对运行结果，或删除原队列。"}
          </span>
        </div>
      ))}

      {pausedDueToInterrupt && items.length > 0 && (
        <div className="composer-queued-banner paused" role="status">
          <span>由于你中断了当前响应，队列已暂停</span>
          {(onResumeQueue || onStartNext) && (
            <button
              type="button"
              className="composer-queued-pill-btn primary"
              disabled={busy}
              onClick={() => void (onResumeQueue ? onResumeQueue() : onStartNext?.(items[0]))}
            >
              继续
            </button>
          )}
        </div>
      )}

      {isCompacting && items.length > 0 && (
        <div className="composer-queued-banner info" role="status">
          <span>正在压缩，暂时无法使用“引导”。压缩完成后，你的消息将自动运行。</span>
        </div>
      )}

      {deletedItem && onUndoDelete && (
        <div className="composer-queued-banner info" role="status">
          <span>已删除排队消息</span>
          <div className="composer-queued-banner-actions">
            <button
              type="button"
              className="composer-queued-pill-btn"
              disabled={busy}
              onClick={() => void handleUndo()}
            >
              撤销
            </button>
            <button
              type="button"
              className="composer-queued-icon-btn"
              aria-label="关闭提示"
              onClick={() => setDeletedItem(null)}
            >
              ×
            </button>
          </div>
        </div>
      )}

      {restoredBanner && (
        <div className="composer-queued-banner info" role="status">
          <span>已恢复队列中的消息</span>
          <button
            type="button"
            className="composer-queued-icon-btn"
            aria-label="关闭提示"
            onClick={() => setRestoredBanner(false)}
          >
            ×
          </button>
        </div>
      )}

      {items.length > 0 && (
        <div className="composer-queued-list" role="list">
          {items.map((item, idx) => {
            const isEditing = activeEditId === item.id;
            const isUnconfirmed = Boolean(unconfirmedDeliveries?.has(item.id));
            const attachmentCount = countNonTextAttachments(item);
            const canReorder = items.length > 1 && Boolean(onReorderItems) && !isEditing;

            return (
              <div
                key={item.id}
                role="listitem"
                className={`composer-queued-row ${isEditing ? "editing" : ""} ${
                  dragOverIndex === idx && dragIndex !== idx ? "drag-over" : ""
                }`}
                draggable={canReorder && !busy}
                onDragStart={() => {
                  if (!canReorder || busy) return;
                  setDragIndex(idx);
                }}
                onDragOver={(e) => {
                  if (!canReorder || dragIndex === null) return;
                  e.preventDefault();
                  setDragOverIndex(idx);
                }}
                onDragLeave={() => {
                  if (dragOverIndex === idx) setDragOverIndex(null);
                }}
                onDrop={(e) => {
                  if (!canReorder || dragIndex === null) return;
                  e.preventDefault();
                  const from = dragIndex;
                  setDragIndex(null);
                  setDragOverIndex(null);
                  if (from !== idx) handleMove(from, idx);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
              >
                {canReorder && (
                  <span
                    className="composer-queued-drag-handle"
                    title="拖动调整顺序"
                    aria-hidden="true"
                  >
                    <GripIcon />
                  </span>
                )}

                {isEditing ? (
                  <div className="composer-queued-edit-wrap">
                    <textarea
                      ref={editInputRef}
                      className="composer-queued-edit-input"
                      rows={2}
                      aria-label="编辑排队消息"
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      onCompositionStart={() => {
                        composingRef.current = true;
                      }}
                      onCompositionEnd={() => {
                        composingRef.current = false;
                      }}
                      onKeyDown={(e) => {
                        if (isImeComposingEvent(e, composingRef.current)) return;
                        if (e.key === "Escape") {
                          e.preventDefault();
                          e.stopPropagation();
                          cancelEdit();
                          return;
                        }
                        if (e.key === "Enter" && !e.shiftKey && !e.altKey) {
                          e.preventDefault();
                          e.stopPropagation();
                          void commitEdit(item);
                        }
                      }}
                    />
                    <div className="composer-queued-edit-actions">
                      <button
                        type="button"
                        className="composer-queued-pill-btn"
                        disabled={busy}
                        onClick={cancelEdit}
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        className="composer-queued-pill-btn primary"
                        disabled={busy || !editDraft.trim()}
                        onClick={() => void commitEdit(item)}
                      >
                        保存
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="composer-queued-content">
                      <span className="composer-queued-text" title={item.text}>
                        {item.text || (attachmentCount > 0 ? "仅附件消息" : "")}
                      </span>
                      {attachmentCount > 0 && (
                        <span className="composer-queued-meta">
                          含 {attachmentCount} 个附件
                        </span>
                      )}
                    </div>

                    <div className="composer-queued-actions">
                      {canReorder && (
                        <>
                          <button
                            type="button"
                            className="composer-queued-icon-btn"
                            disabled={busy || idx === 0}
                            aria-label="上移排队消息"
                            title="上移"
                            onClick={() => handleMove(idx, idx - 1)}
                          >
                            <ArrowUpSmallIcon />
                          </button>
                          <button
                            type="button"
                            className="composer-queued-icon-btn"
                            disabled={busy || idx === items.length - 1}
                            aria-label="下移排队消息"
                            title="下移"
                            onClick={() => handleMove(idx, idx + 1)}
                          >
                            <ArrowDownSmallIcon />
                          </button>
                        </>
                      )}

                      {isStreaming ? (
                        <button
                          type="button"
                          className="composer-queued-pill-btn steer"
                          disabled={busy || isCompacting || isUnconfirmed}
                          aria-label="引导"
                          title={
                            isCompacting
                              ? "正在压缩，暂时无法使用“引导”"
                              : "提交，但不中断模型运行"
                          }
                          onClick={() => void onSteer(item)}
                        >
                          <SteerIcon />
                          <span>引导</span>
                        </button>
                      ) : (
                        idx === 0 &&
                        onStartNext && (
                          <button
                            type="button"
                            className="composer-queued-pill-btn steer"
                            disabled={busy || isUnconfirmed}
                            aria-label="继续"
                            title="立即发送此排队消息"
                            onClick={() => void onStartNext(item)}
                          >
                            <SteerIcon />
                            <span>继续</span>
                          </button>
                        )
                      )}

                      {(onUpdateItem || onEditInComposer) && (
                        <button
                          type="button"
                          className="composer-queued-icon-btn"
                          disabled={busy || isUnconfirmed}
                          aria-label="编辑消息"
                          title="编辑消息"
                          onClick={() => startEdit(item)}
                        >
                          <EditPencilIcon />
                        </button>
                      )}

                      {openInSideChatHandler && (
                        <button
                          type="button"
                          className="composer-queued-pill-btn"
                          disabled={busy || isUnconfirmed || !canOpenSideChat}
                          aria-label="在侧边聊天中打开"
                          title={canOpenSideChat ? "在侧边聊天中打开" : "此处无法使用侧边聊天"}
                          onClick={() => {
                            const cloned: QueuedFollowupPrompt = {
                              ...item,
                              ...(Array.isArray(item.input)
                                ? {
                                    input: item.input.map((entry) =>
                                      entry && typeof entry === "object" ? { ...entry } : entry,
                                    ),
                                  }
                                : {}),
                            };
                            void openInSideChatHandler(cloned);
                          }}
                        >
                          在侧边聊天中打开
                        </button>
                      )}

                      <button
                        type="button"
                        className="composer-queued-icon-btn danger"
                        disabled={busy}
                        aria-label="删除排队的消息"
                        title="删除排队的消息"
                        onClick={() => void handleDelete(item)}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
