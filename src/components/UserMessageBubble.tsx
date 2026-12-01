import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Check, Copy, Pencil } from "lucide-react";
import { copyTextToClipboard } from "../clipboard";
import { ChevronDownIcon } from "./Icons";
import { MarkdownView } from "./MarkdownView";
import "./UserMessageBubble.css";

const PLAN_IMPLEMENTATION_PROMPT = "Please implement the plan.";

export interface UserMessageBubbleProps {
  text: string;
  onOpenFile?: (path: string, line?: number, endLine?: number) => void;
  remoteContent?: boolean | "no-remote-images";
  sentAtMs?: number | null;
  timestampLabel?: string | null;
  canEdit?: boolean;
  isStreaming?: boolean;
  onCopy?: (text: string) => void | Promise<boolean | void>;
  onCommitEdit?: (nextText: string) => void | Promise<void>;
  showActions?: boolean;
  hookBlockedLabel?: string | null;
}

export function formatMessageClockTime(sentAtMs?: number | null): string | null {
  if (typeof sentAtMs !== "number" || !Number.isFinite(sentAtMs) || sentAtMs <= 0) return null;
  const date = new Date(sentAtMs);
  if (Number.isNaN(date.getTime())) return null;
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function isUserMessageEditable(options: {
  text: string;
  canEdit?: boolean;
  isStreaming?: boolean;
  hasCommitHandler?: boolean;
}): boolean {
  if (!options.hasCommitHandler) return false;
  if (options.canEdit === false) return false;
  if (options.isStreaming) return false;
  if (options.text.trim() === PLAN_IMPLEMENTATION_PROMPT) return false;
  return true;
}

export interface UserMessageInlineEditorProps {
  initialText: string;
  onCancel: () => void;
  onCommit: (nextText: string) => void | Promise<void>;
}

export const UserMessageInlineEditor: React.FC<UserMessageInlineEditorProps> = ({
  initialText,
  onCancel,
  onCommit,
}) => {
  const [draft, setDraft] = useState(initialText);
  const [submitting, setSubmitting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const composingRef = useRef(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    const len = el.value.length;
    el.setSelectionRange?.(len, len);
  }, []);

  const trimmed = draft.trim();
  const canSubmit = trimmed.length > 0 && !submitting;

  const submitEdit = async () => {
    if (!trimmed || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onCommit(trimmed);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <form
      className="user-message-edit-form"
      data-user-message-edit-form
      onSubmit={(event) => {
        event.preventDefault();
        void submitEdit();
      }}
    >
      <textarea
        ref={textareaRef}
        className="user-message-edit-textarea"
        aria-label="编辑消息"
        placeholder="编辑消息"
        value={draft}
        disabled={submitting}
        rows={Math.min(10, Math.max(2, draft.split(/\r?\n/).length))}
        onChange={(event) => setDraft(event.target.value)}
        onCompositionStart={() => {
          composingRef.current = true;
        }}
        onCompositionEnd={() => {
          composingRef.current = false;
        }}
        onKeyDown={(event) => {
          const native = event.nativeEvent as KeyboardEvent | undefined;
          const isComposing =
            composingRef.current ||
            Boolean(native?.isComposing) ||
            (native as { keyCode?: number } | undefined)?.keyCode === 229;
          if (isComposing) return;
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            if (!submitting) onCancel();
            return;
          }
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            event.stopPropagation();
            void submitEdit();
          }
        }}
      />
      <div className="user-message-edit-footer">
        <button
          type="button"
          className="user-message-edit-cancel"
          disabled={submitting}
          onClick={onCancel}
        >
          取消
        </button>
        <button
          type="submit"
          className="user-message-edit-submit"
          disabled={!canSubmit}
        >
          发送
        </button>
      </div>
    </form>
  );
};

export const UserMessageBubble: React.FC<UserMessageBubbleProps> = ({
  text,
  onOpenFile,
  remoteContent,
  sentAtMs,
  timestampLabel,
  canEdit,
  isStreaming = false,
  onCopy,
  onCommitEdit,
  showActions,
  hookBlockedLabel,
}) => {
  const contentId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const clipRef = useRef<HTMLDivElement>(null);
  const [measurement, setMeasurement] = useState({ collapsible: false, clipHeight: 456 });
  const [expandedText, setExpandedText] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const collapsed = !printing && measurement.collapsible && expandedText !== text;

  const hasActionsRow = Boolean(
    showActions || onCopy || onCommitEdit || sentAtMs != null || timestampLabel || hookBlockedLabel
  );
  const editable = isUserMessageEditable({
    text,
    canEdit,
    isStreaming,
    hasCommitHandler: Boolean(onCommitEdit),
  });
  const formattedTime = timestampLabel ?? formatMessageClockTime(sentAtMs);

  useLayoutEffect(() => {
    const beforePrint = () => flushSync(() => setPrinting(true));
    const afterPrint = () => setPrinting(false);
    window.addEventListener("beforeprint", beforePrint);
    window.addEventListener("afterprint", afterPrint);
    return () => {
      window.removeEventListener("beforeprint", beforePrint);
      window.removeEventListener("afterprint", afterPrint);
    };
  }, []);

  useLayoutEffect(() => {
    if (editing) return;
    const content = contentRef.current;
    if (!content) return;
    const measure = () => {
      if (content.clientWidth <= 0) return;
      const style = window.getComputedStyle(content);
      const fontSize = Number.parseFloat(style.fontSize) || 13;
      const lineHeight = Number.parseFloat(style.lineHeight) || fontSize * 1.5;
      const collapsible = Math.ceil(content.scrollHeight) > Math.ceil(lineHeight * 20) + 1;
      let clipHeight = Math.ceil(lineHeight * 19);
      const rect = content.getBoundingClientRect();
      const clipTop = clipRef.current?.getBoundingClientRect().top ?? rect.top;
      const scale = content.offsetHeight === 0 ? 1 : rect.height / content.offsetHeight;
      for (const block of content.querySelectorAll<HTMLElement>('[data-markdown-copy="code-block"]')) {
        const bounds = block.getBoundingClientRect();
        const top = (bounds.top - clipTop) / scale;
        const bottom = (bounds.bottom - clipTop) / scale;
        if (top < clipHeight && bottom > clipHeight) clipHeight = Math.ceil(bottom);
      }
      setMeasurement(current => current.collapsible === collapsible && current.clipHeight === clipHeight
        ? current : { collapsible, clipHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  }, [text, editing]);

  useLayoutEffect(() => {
    if (editing) return;
    const root = clipRef.current;
    if (!collapsed || !root) return;
    const tracked = new Map<HTMLElement, string | null>();
    const restore = (element: HTMLElement, visible: boolean, previous: string | null) => {
      element.toggleAttribute("inert", !visible);
      if (!visible) element.setAttribute("aria-hidden", "true");
      else if (previous === null) element.removeAttribute("aria-hidden");
      else element.setAttribute("aria-hidden", previous);
    };
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
      for (const entry of entries) {
        const element = entry.target as HTMLElement;
        if (tracked.has(element)) {
          const visible = entry.isIntersecting && (element.matches("a[href], area[href]")
            ? entry.intersectionRatio > 0 : entry.intersectionRatio >= 1);
          restore(element, visible, tracked.get(element)!);
        }
      }
    }, { root, threshold: [Number.EPSILON, 1] });
    const scan = () => {
      for (const [element, previous] of tracked) {
        if (root.contains(element)) continue;
        observer?.unobserve(element);
        restore(element, true, previous);
        tracked.delete(element);
      }
      const clip = root.getBoundingClientRect();
      for (const element of root.querySelectorAll<HTMLElement>(
        'a[href], area[href], button, input, select, textarea, summary, audio[controls], video[controls], iframe, [contenteditable]:not([contenteditable="false"]), [tabindex]:not([tabindex="-1"])'
      )) {
        if (tracked.has(element) || element.hasAttribute("inert")) continue;
        const previous = element.getAttribute("aria-hidden");
        const bounds = element.getBoundingClientRect();
        const visible = element.matches("a[href], area[href]")
          ? Math.min(bounds.right, clip.right) > Math.max(bounds.left, clip.left) &&
            Math.min(bounds.bottom, clip.bottom) > Math.max(bounds.top, clip.top)
          : bounds.top >= clip.top && bounds.bottom <= clip.bottom &&
            bounds.left >= clip.left && bounds.right <= clip.right;
        tracked.set(element, previous);
        restore(element, visible, previous);
        observer?.observe(element);
      }
    };
    scan();
    const mutations = new MutationObserver(scan);
    mutations.observe(root, { childList: true, subtree: true });
    return () => {
      observer?.disconnect();
      mutations.disconnect();
      for (const [element, previous] of tracked) restore(element, true, previous);
    };
  }, [collapsed, text, measurement.clipHeight, editing]);

  useLayoutEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopyClick = async () => {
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

  if (editing && onCommitEdit) {
    return (
      <div className="user-message-group" data-user-message-editing="true">
        <UserMessageInlineEditor
          initialText={text}
          onCancel={() => setEditing(false)}
          onCommit={async (nextText) => {
            try {
              await onCommitEdit(nextText);
              setEditing(false);
            } catch (err) {
              console.error("Failed to commit edited user message:", err);
            }
          }}
        />
      </div>
    );
  }

  const bubble = (
    <div className="user-bubble" data-user-message-bubble>
      <div
        id={contentId}
        ref={clipRef}
        className="user-message-content"
        style={collapsed ? { maxHeight: `${measurement.clipHeight}px`, overflow: "hidden" } : undefined}
      >
        <div ref={contentRef}><MarkdownView content={text} variant="user-message" onOpenFile={onOpenFile} remoteContent={remoteContent} /></div>
      </div>
      {collapsed && <span className="user-message-ellipsis" aria-hidden="true">…</span>}
      {!printing && measurement.collapsible && (
        <button
          type="button"
          className="user-message-expand"
          aria-expanded={!collapsed}
          aria-controls={contentId}
          data-user-message-expand
          data-thread-find-skip
          data-markdown-copy="exclude"
          onClick={() => setExpandedText(current => current === text ? null : text)}
        >
          {collapsed ? "显示更多" : "收起"}
          <ChevronDownIcon size={12} className={collapsed ? "" : "expanded"} />
        </button>
      )}
    </div>
  );

  if (!hasActionsRow) {
    return bubble;
  }

  return (
    <div className="user-message-group" data-user-message-group>
      {bubble}
      {!printing && (
        <div
          className="user-message-actions"
          data-user-message-actions
          data-thread-find-skip
          data-markdown-copy="exclude"
        >
          {hookBlockedLabel && (
            <span className="user-message-hook-blocked">{hookBlockedLabel}</span>
          )}
          {formattedTime && (
            <span className="user-message-timestamp">{formattedTime}</span>
          )}
          <button
            type="button"
            className="user-message-action-btn"
            aria-label={copied ? "已复制" : "复制消息"}
            title={copied ? "已复制" : "复制消息"}
            data-user-action="copy"
            onClick={() => void handleCopyClick()}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </button>
          {editable && (
            <button
              type="button"
              className="user-message-action-btn"
              aria-label="编辑消息"
              title="编辑消息"
              data-user-action="edit"
              onClick={() => setEditing(true)}
            >
              <Pencil size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
