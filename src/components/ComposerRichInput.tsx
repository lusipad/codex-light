import React, { useEffect, useMemo, useRef } from "react";
import { AppWindow, FileText, Puzzle, Sparkles } from "lucide-react";
import {
  LONG_PASTE_CHAR_THRESHOLD,
  type MentionDescriptor,
  applyAtomicBackspace,
  applyAtomicDelete,
  applyInlineFormatAction,
  convertHtmlToMarkdownLite,
  stepCaretAcrossMention,
  tokenizeComposerText,
  transformUrlPasteOverSelection,
} from "../composerInlineTokens";
import { findProseHexColorSwatches } from "../markdownParser";
import "./ComposerRichInput.css";

export interface ComposerRichInputProps {
  value: string;
  onChange: (nextValue: string, caret?: number) => void;
  mentions?: readonly MentionDescriptor[];
  /** When true, bypasses the inline chip visual layer and renders a standard `<textarea>`. */
  plainTextMode?: boolean;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  maxHeightPx?: number;
  onSubmit?: () => void;
  onLongPaste?: (pastedText: string) => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste?: (event: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  onCaretChange?: (caret: number) => void;
  onMentionClick?: (mention: MentionDescriptor) => void;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
}

function renderMentionIcon(kind: MentionDescriptor["kind"]): React.ReactNode {
  switch (kind) {
    case "file":
      return <FileText size={12} className="composer-mention-icon" aria-hidden="true" />;
    case "skill":
      return <Sparkles size={12} className="composer-mention-icon" aria-hidden="true" />;
    case "plugin":
      return <Puzzle size={12} className="composer-mention-icon" aria-hidden="true" />;
    case "app":
      return <AppWindow size={12} className="composer-mention-icon" aria-hidden="true" />;
  }
}

function renderTextWithHexSwatches(text: string, keyPrefix: string): React.ReactNode {
  const swatches = findProseHexColorSwatches(text);
  if (swatches.length === 0) return text;
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  for (let i = 0; i < swatches.length; i++) {
    const sw = swatches[i];
    if (sw.index > cursor) {
      nodes.push(text.slice(cursor, sw.index));
    }
    nodes.push(
      <span key={`${keyPrefix}-hex-${i}`} className="composer-inline-hex-token">
        {sw.hex}
        <span
          className="composer-inline-hex-swatch"
          data-color-swatch={sw.hex}
          style={{ backgroundColor: sw.hex }}
          aria-hidden="true"
        />
      </span>
    );
    cursor = sw.index + sw.hex.length;
  }
  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }
  return nodes;
}

function isImeComposingEvent(
  event: React.KeyboardEvent<HTMLElement>,
  composingFlag: boolean
): boolean {
  if (composingFlag) return true;
  const native = event.nativeEvent as KeyboardEvent | undefined;
  return Boolean(native?.isComposing || native?.keyCode === 229);
}

/**
 * Controlled hybrid Composer editor supporting Official 26.1120 inline atomic mention chips
 * (`@file`, `$skill`, `@plugin`, `@app`), single-keystroke atomic Backspace/Delete,
 * URL-over-selection link paste, HTML->Markdown paste, `>= 5000`-char long paste hook,
 * inline formatting shortcuts (`Ctrl+B/I/\``, list continuation, list `Tab`/`Shift+Tab`),
 * live `#RRGGBB` color swatch preview, full CJK IME safety, and plain-text fallback mode.
 *
 * Uses a synchronized transparent native `<textarea>` over a styled mirror layer so native
 * IME candidate positioning, OS undo/redo, drag-select, and accessibility remain 100% reliable
 * while visual atomic chips and color swatches render inline seamlessly.
 */
export const ComposerRichInput: React.FC<ComposerRichInputProps> = ({
  value,
  onChange,
  mentions = [],
  plainTextMode = false,
  placeholder = "",
  disabled = false,
  ariaLabel = "输入消息",
  maxHeightPx = 220,
  onSubmit,
  onLongPaste,
  onKeyDown,
  onPaste,
  onCaretChange,
  onMentionClick,
  inputRef,
}) => {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = inputRef ?? internalRef;
  const mirrorRef = useRef<HTMLDivElement | null>(null);
  const composingRef = useRef(false);
  const pendingSelectionRef = useRef<{ start: number; end: number } | null>(null);

  const segments = useMemo(
    () => (plainTextMode ? [] : tokenizeComposerText(value, mentions)),
    [plainTextMode, value, mentions]
  );

  const hasRichDecorations = useMemo(() => {
    if (plainTextMode) return false;
    if (segments.some((seg) => seg.type === "mention")) return true;
    return findProseHexColorSwatches(value).length > 0;
  }, [plainTextMode, segments, value]);

  // Restore exact caret/selection after programmatic formatting or atomic deletion
  useEffect(() => {
    const pending = pendingSelectionRef.current;
    const el = textareaRef.current;
    if (!pending || !el) return;
    pendingSelectionRef.current = null;
    if (typeof el.setSelectionRange === "function") {
      el.setSelectionRange(pending.start, pending.end);
    }
    onCaretChange?.(pending.end);
  }, [value, textareaRef, onCaretChange]);

  const applyControlledEdit = (
    nextText: string,
    selStart: number,
    selEnd: number
  ) => {
    pendingSelectionRef.current = { start: selStart, end: selEnd };
    onChange(nextText, selEnd);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    if (isImeComposingEvent(event, composingRef.current)) return;

    const el = event.currentTarget;
    const selStart = el?.selectionStart ?? value.length;
    const selEnd = el?.selectionEnd ?? value.length;
    const mod = event.ctrlKey || event.metaKey;

    if (!plainTextMode && mentions.length > 0 && !mod && !event.altKey) {
      if (event.key === "Backspace") {
        const res = applyAtomicBackspace(value, selStart, selEnd, mentions);
        if (res.handled) {
          event.preventDefault();
          applyControlledEdit(res.nextText, res.nextCaret, res.nextCaret);
          return;
        }
      }
      if (event.key === "Delete") {
        const res = applyAtomicDelete(value, selStart, selEnd, mentions);
        if (res.handled) {
          event.preventDefault();
          applyControlledEdit(res.nextText, res.nextCaret, res.nextCaret);
          return;
        }
      }
      if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && !event.shiftKey && selStart === selEnd) {
        const jumped = stepCaretAcrossMention(
          value,
          selStart,
          event.key === "ArrowLeft" ? "left" : "right",
          mentions
        );
        if (jumped != null && typeof el.setSelectionRange === "function") {
          event.preventDefault();
          el.setSelectionRange(jumped, jumped);
          onCaretChange?.(jumped);
          return;
        }
      }
    }

    // Inline Markdown shortcuts (Ctrl/Cmd+B, Ctrl/Cmd+I, Ctrl/Cmd+`, Ctrl/Cmd+Shift+X)
    if (!plainTextMode && mod && !event.altKey) {
      const lower = event.key.toLowerCase();
      if (lower === "b" && !event.shiftKey) {
        event.preventDefault();
        const res = applyInlineFormatAction(value, selStart, selEnd, "bold");
        applyControlledEdit(res.nextText, res.selectionStart, res.selectionEnd);
        return;
      }
      if (lower === "i" && !event.shiftKey) {
        event.preventDefault();
        const res = applyInlineFormatAction(value, selStart, selEnd, "italic");
        applyControlledEdit(res.nextText, res.selectionStart, res.selectionEnd);
        return;
      }
      if (event.key === "`" && !event.shiftKey) {
        event.preventDefault();
        const res = applyInlineFormatAction(value, selStart, selEnd, "code");
        applyControlledEdit(res.nextText, res.selectionStart, res.selectionEnd);
        return;
      }
      if (lower === "x" && event.shiftKey) {
        event.preventDefault();
        const res = applyInlineFormatAction(value, selStart, selEnd, "strikethrough");
        applyControlledEdit(res.nextText, res.selectionStart, res.selectionEnd);
        return;
      }
    }

    // List Tab / Shift+Tab indent & outdent
    if (!plainTextMode && event.key === "Tab" && !mod && !event.altKey) {
      const res = applyInlineFormatAction(
        value,
        selStart,
        selEnd,
        event.shiftKey ? "outdent" : "indent"
      );
      if (res.handled) {
        event.preventDefault();
        applyControlledEdit(res.nextText, res.selectionStart, res.selectionEnd);
        return;
      }
    }

    // Shift+Enter list auto-continuation; plain Enter submits
    if (event.key === "Enter" && !mod && !event.altKey) {
      if (event.shiftKey) {
        if (!plainTextMode) {
          const res = applyInlineFormatAction(value, selStart, selEnd, "listContinue");
          if (res.handled) {
            event.preventDefault();
            applyControlledEdit(res.nextText, res.selectionStart, res.selectionEnd);
            return;
          }
        }
        return;
      }
      if (onSubmit) {
        event.preventDefault();
        onSubmit();
      }
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    onPaste?.(event);
    if (event.defaultPrevented) return;
    const dt = event.clipboardData;
    if (!dt) return;

    const plain = dt.getData("text/plain") || "";
    const html = dt.getData("text/html") || "";
    const el = event.currentTarget;
    const selStart = el?.selectionStart ?? value.length;
    const selEnd = el?.selectionEnd ?? value.length;

    // 1. Long text threshold (>= 5000 chars -> paste chip callback)
    if (plain.length >= LONG_PASTE_CHAR_THRESHOLD && onLongPaste) {
      event.preventDefault();
      onLongPaste(plain);
      return;
    }

    // 2. URL paste over selected text -> [selected](url)
    if (!plainTextMode && plain) {
      const urlRes = transformUrlPasteOverSelection(value, selStart, selEnd, plain);
      if (urlRes.handled) {
        event.preventDefault();
        applyControlledEdit(urlRes.nextText, urlRes.nextCaret, urlRes.nextCaret);
        return;
      }
    }

    // 3. Rich HTML paste -> lightweight Markdown (only when structured markup exists)
    if (
      !plainTextMode &&
      html &&
      /<(?:ul|ol|li|a\s+href|strong|b\b|em\b|i\b|code|pre|h[1-6]|blockquote)\b/i.test(html)
    ) {
      const md = convertHtmlToMarkdownLite(html);
      if (md && md !== plain.trim()) {
        event.preventDefault();
        const nextText = value.slice(0, selStart) + md + value.slice(selEnd);
        const nextCaret = selStart + md.length;
        applyControlledEdit(nextText, nextCaret, nextCaret);
      }
    }
  };

  const syncScroll = (event: React.UIEvent<HTMLTextAreaElement>) => {
    if (mirrorRef.current) {
      mirrorRef.current.scrollTop = event.currentTarget.scrollTop;
      mirrorRef.current.scrollLeft = event.currentTarget.scrollLeft;
    }
  };

  if (plainTextMode) {
    return (
      <div className="composer-rich-input is-plain-text">
        <textarea
          ref={textareaRef}
          className="composer-rich-textarea"
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          aria-label={ariaLabel}
          style={{ maxHeight: maxHeightPx }}
          onChange={(event) => {
            onChange(event.target.value, event.target.selectionStart ?? undefined);
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onCompositionStart={() => {
            composingRef.current = true;
          }}
          onCompositionEnd={() => {
            composingRef.current = false;
          }}
          onSelect={(event) => {
            onCaretChange?.(event.currentTarget.selectionStart ?? value.length);
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`composer-rich-input${hasRichDecorations ? " has-rich-decorations" : ""}`}
      style={{ maxHeight: maxHeightPx }}
    >
      <div
        ref={mirrorRef}
        className="composer-rich-mirror"
        aria-hidden="true"
      >
        {value.length === 0 ? (
          <span className="composer-rich-placeholder">{placeholder}</span>
        ) : (
          <>
            {segments.map((seg, idx) => {
              if (seg.type === "mention") {
                const { descriptor } = seg;
                return (
                  <span
                    key={`m-${idx}`}
                    className={`composer-mention-chip Mention-hIgCkC mention-kind-${descriptor.kind}`}
                    data-mention-kind={descriptor.kind}
                    data-mention-token={descriptor.token}
                    contentEditable={false}
                    style={
                      descriptor.brandColor
                        ? ({ "--mention-brand-color": descriptor.brandColor } as React.CSSProperties)
                        : undefined
                    }
                    title={descriptor.description || descriptor.path || descriptor.token}
                    onClick={onMentionClick ? () => onMentionClick(descriptor) : undefined}
                  >
                    {renderMentionIcon(descriptor.kind)}
                    <span className="composer-mention-text">{descriptor.token}</span>
                  </span>
                );
              }
              return (
                <React.Fragment key={`t-${idx}`}>
                  {renderTextWithHexSwatches(seg.text, `s-${idx}`)}
                </React.Fragment>
              );
            })}
            {value.endsWith("\n") ? "\u200b" : null}
          </>
        )}
      </div>

      <textarea
        ref={textareaRef}
        className="composer-rich-textarea"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        aria-label={ariaLabel}
        style={{ maxHeight: maxHeightPx }}
        onScroll={syncScroll}
        onChange={(event) => {
          onChange(event.target.value, event.target.selectionStart ?? undefined);
        }}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onCompositionStart={() => {
          composingRef.current = true;
        }}
        onCompositionEnd={() => {
          composingRef.current = false;
        }}
        onSelect={(event) => {
          onCaretChange?.(event.currentTarget.selectionStart ?? value.length);
        }}
      />
    </div>
  );
};
