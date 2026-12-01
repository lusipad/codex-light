import React, { useEffect, useRef, useState } from "react";
import { MessageSquareQuote, TextQuote, X } from "lucide-react";
import "./ComposerContextQuoteChips.css";

export interface ComposerDiffCommentItem {
  id: string;
  filePath: string;
  startLine: number;
  endLine?: number;
  comment: string;
  codeExcerpt?: string;
}

export interface ComposerSelectedTextItem {
  id: string;
  selectedText: string;
  comment?: string;
  sourceLabel?: string;
}

export function formatQuoteLineRange(startLine: number, endLine?: number): string {
  if (endLine != null && endLine !== startLine) {
    return `第 ${startLine}–${endLine} 行`;
  }
  return `第 ${startLine} 行`;
}

export interface ComposerDiffCommentChipProps {
  comments: readonly ComposerDiffCommentItem[];
  onRemoveComment: (id: string) => void;
  onRemoveAll: () => void;
  onJumpToFile?: (filePath: string, startLine: number, endLine?: number) => void;
}

/**
 * Official 26.1120 Diff/Code Comment Chip (`{count} 个评论` / `移除评论附件`).
 */
export const ComposerDiffCommentChip: React.FC<ComposerDiffCommentChipProps> = ({
  comments,
  onRemoveComment,
  onRemoveAll,
  onJumpToFile,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && event.target instanceof Node && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (comments.length === 0) return null;

  const chipLabel = `${comments.length} 个评论`;

  return (
    <div ref={rootRef} className="composer-context-chip-wrap" data-context-chip="diff-comments">
      <div className="composer-context-chip">
        <button
          type="button"
          className="composer-context-chip-trigger"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <MessageSquareQuote size={13} aria-hidden="true" />
          <span>{chipLabel}</span>
        </button>
        <button
          type="button"
          className="composer-context-chip-remove"
          aria-label="移除评论附件"
          title="移除评论附件"
          onClick={(event) => {
            event.stopPropagation();
            setOpen(false);
            onRemoveAll();
          }}
        >
          <X size={12} aria-hidden="true" />
        </button>
      </div>

      {open && (
        <div className="composer-context-popover" role="dialog" aria-label={chipLabel}>
          <div className="composer-context-popover-list">
            {comments.map((item) => {
              const baseName = item.filePath.split(/[\\/]/).pop() || item.filePath;
              const rangeLabel = formatQuoteLineRange(item.startLine, item.endLine);
              return (
                <div key={item.id} className="composer-context-popover-item">
                  <div className="composer-context-item-head">
                    <button
                      type="button"
                      className="composer-context-file-btn"
                      title={item.filePath}
                      disabled={!onJumpToFile}
                      onClick={() => onJumpToFile?.(item.filePath, item.startLine, item.endLine)}
                    >
                      <span className="composer-context-file-name">{baseName}</span>
                      <span className="composer-context-line-range">{rangeLabel}</span>
                    </button>
                    <button
                      type="button"
                      className="composer-context-item-remove"
                      aria-label={`移除 ${baseName} ${rangeLabel} 评论`}
                      onClick={() => onRemoveComment(item.id)}
                    >
                      <X size={12} aria-hidden="true" />
                    </button>
                  </div>
                  {item.codeExcerpt && (
                    <pre className="composer-context-code-excerpt">
                      <code>{item.codeExcerpt}</code>
                    </pre>
                  )}
                  <div className="composer-context-comment-body">{item.comment}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export interface ComposerSelectedTextChipProps {
  items: readonly ComposerSelectedTextItem[];
  onRemoveItem: (id: string) => void;
  onRemoveAll: () => void;
  onUpdateComment?: (id: string, comment: string) => void;
}

/**
 * Official 26.1120 Selected Text Quote Chip (`选项` / `{count} 个已选文本片段` / `移除所选文本附件`).
 */
export const ComposerSelectedTextChip: React.FC<ComposerSelectedTextChipProps> = ({
  items,
  onRemoveItem,
  onRemoveAll,
  onUpdateComment,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && event.target instanceof Node && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (items.length === 0) return null;

  const chipLabel = items.length === 1 ? "选项" : `${items.length} 个已选文本片段`;

  return (
    <div ref={rootRef} className="composer-context-chip-wrap" data-context-chip="selected-text">
      <div className="composer-context-chip">
        <button
          type="button"
          className="composer-context-chip-trigger"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <TextQuote size={13} aria-hidden="true" />
          <span>{chipLabel}</span>
        </button>
        <button
          type="button"
          className="composer-context-chip-remove"
          aria-label="移除所选文本附件"
          title="移除所选文本附件"
          onClick={(event) => {
            event.stopPropagation();
            setOpen(false);
            onRemoveAll();
          }}
        >
          <X size={12} aria-hidden="true" />
        </button>
      </div>

      {open && (
        <div className="composer-context-popover" role="dialog" aria-label={chipLabel}>
          <div className="composer-context-popover-list">
            {items.map((item) => (
              <div key={item.id} className="composer-context-popover-item">
                <div className="composer-context-item-head">
                  <span className="composer-context-section-label">
                    所选文本：{item.sourceLabel ? ` (${item.sourceLabel})` : ""}
                  </span>
                  <button
                    type="button"
                    className="composer-context-item-remove"
                    aria-label="移除所选文本附件"
                    onClick={() => onRemoveItem(item.id)}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </div>
                <blockquote className="composer-context-quote-text">{item.selectedText}</blockquote>
                {(onUpdateComment || item.comment) && (
                  <div className="composer-context-user-comment">
                    <span className="composer-context-section-label">用户评论：</span>
                    {onUpdateComment ? (
                      <input
                        type="text"
                        className="composer-context-comment-input"
                        value={item.comment ?? ""}
                        placeholder="添加评论..."
                        onChange={(event) => onUpdateComment(item.id, event.target.value)}
                      />
                    ) : (
                      <span className="composer-context-comment-body">{item.comment}</span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export interface ComposerContextQuoteChipsProps {
  diffComments?: readonly ComposerDiffCommentItem[];
  onRemoveDiffComment?: (id: string) => void;
  onRemoveAllDiffComments?: () => void;
  onJumpToFile?: (filePath: string, startLine: number, endLine?: number) => void;
  selectedTexts?: readonly ComposerSelectedTextItem[];
  onRemoveSelectedText?: (id: string) => void;
  onRemoveAllSelectedTexts?: () => void;
  onUpdateSelectedTextComment?: (id: string, comment: string) => void;
}

export const ComposerContextQuoteChips: React.FC<ComposerContextQuoteChipsProps> = ({
  diffComments = [],
  onRemoveDiffComment,
  onRemoveAllDiffComments,
  onJumpToFile,
  selectedTexts = [],
  onRemoveSelectedText,
  onRemoveAllSelectedTexts,
  onUpdateSelectedTextComment,
}) => {
  if (diffComments.length === 0 && selectedTexts.length === 0) return null;

  return (
    <div className="composer-context-chips-row">
      {diffComments.length > 0 && onRemoveDiffComment && onRemoveAllDiffComments && (
        <ComposerDiffCommentChip
          comments={diffComments}
          onRemoveComment={onRemoveDiffComment}
          onRemoveAll={onRemoveAllDiffComments}
          onJumpToFile={onJumpToFile}
        />
      )}
      {selectedTexts.length > 0 && onRemoveSelectedText && onRemoveAllSelectedTexts && (
        <ComposerSelectedTextChip
          items={selectedTexts}
          onRemoveItem={onRemoveSelectedText}
          onRemoveAll={onRemoveAllSelectedTexts}
          onUpdateComment={onUpdateSelectedTextComment}
        />
      )}
    </div>
  );
};
