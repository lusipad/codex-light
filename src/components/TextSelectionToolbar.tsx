import React, { useEffect, useRef, useState } from "react";
import { copyTextToClipboard } from "../clipboard";
import { CopyIcon, MessagePlusIcon, SparklesIcon } from "./Icons";
import "./TextSelectionToolbar.css";

export interface TextSelectionToolbarProps {
  containerRef: React.RefObject<HTMLElement | null>;
  onAddToChat: (text: string) => void;
  onAskInSideChat: (text: string) => void;
  onCopy?: (text: string) => boolean | Promise<boolean>;
}

export const TextSelectionToolbar: React.FC<TextSelectionToolbarProps> = ({
  containerRef,
  onAddToChat,
  onAskInSideChat,
  onCopy,
}) => {
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [selectedText, setSelectedText] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);
  const [copying, setCopying] = useState(false);
  const copyingRef = useRef(false);
  const selectedTextRef = useRef(selectedText);
  selectedTextRef.current = selectedText;
  const mountedRef = useRef(true);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const openRef = useRef(false);
  openRef.current = Boolean(position && selectedText);

  const clampHorizontalX = (rawX: number, toolbarWidth = 300): number => {
    const margin = 12;
    const vw = typeof window !== "undefined" ? window.innerWidth : 0;
    if (vw <= 0) return rawX;
    const half = toolbarWidth / 2;
    const minX = half + margin;
    const maxX = vw - half - margin;
    if (minX > maxX) return vw / 2;
    return Math.min(Math.max(rawX, minX), maxX);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!position || !toolbarRef.current) return;
    const measuredWidth = toolbarRef.current.offsetWidth;
    if (!measuredWidth) return;
    const clampedX = clampHorizontalX(position.x, measuredWidth);
    if (Math.abs(clampedX - position.x) > 0.5) {
      setPosition((prev) => (prev ? { ...prev, x: clampedX } : prev));
    }
  }, [position]);

  useEffect(() => {
    const hideToolbar = () => {
      setPosition(null);
      setSelectedText("");
    };

    const handleMouseUp = () => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) {
        hideToolbar();
        return;
      }

      const text = selection.toString().trim();
      if (!text || text.length < 2) {
        hideToolbar();
        return;
      }
      // Ensure the selection is within our container
      const container = containerRef.current;
      if (container && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        const commonAncestor = range.commonAncestorContainer;
        if (!container.contains(commonAncestor)) {
          hideToolbar();
          return;
        }

        const rect = range.getBoundingClientRect();
        // Position toolbar centered above selection, clamped within horizontal viewport bounds
        const rawX = rect.left + rect.width / 2;
        const x = clampHorizontalX(rawX, toolbarRef.current?.offsetWidth || 300);
        const y = Math.max(10, rect.top - 42);
        setPosition({ x, y });
        setSelectedText(text);
        setCopied(false);
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      // If clicking inside our toolbar, don't clear immediately
      const target = e.target as HTMLElement | null;
      if (target?.closest?.(".text-selection-toolbar")) {
        return;
      }
      hideToolbar();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape" && openRef.current) {
        hideToolbar();
      }
    };

    const container = containerRef.current;
    document.addEventListener("mouseup", handleMouseUp);
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", hideToolbar);
    container?.addEventListener("scroll", hideToolbar, { passive: true, capture: true });
    return () => {
      document.removeEventListener("mouseup", handleMouseUp);
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", hideToolbar);
      container?.removeEventListener("scroll", hideToolbar, true);
    };
  }, [containerRef]);

  if (!position || !selectedText) return null;

  return (
    <div
      ref={toolbarRef}
      className="text-selection-toolbar"
      style={{ left: `${position.x}px`, top: `${position.y}px` }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className="selection-tool-btn"
        onClick={() => {
          onAddToChat(selectedText);
          setPosition(null);
          window.getSelection()?.removeAllRanges();
        }}
        title="将选区内容作为引用插入主聊天输入框"
      >
        <MessagePlusIcon size={13} />
        <span>引用到主聊天</span>
      </button>

      <button
        type="button"
        className="selection-tool-btn"
        onClick={() => {
          onAskInSideChat(selectedText);
          setPosition(null);
          window.getSelection()?.removeAllRanges();
        }}
        title="在侧边独立对话中对此选区深入提问"
      >
        <SparklesIcon size={13} />
        <span>侧边深入提问</span>
      </button>

      <button
        type="button"
        className="selection-tool-btn"
        onClick={async () => {
          if (copyingRef.current || copied) return;
          copyingRef.current = true;
          setCopying(true);
          const text = selectedText;
          let success = false;
          try {
            success = await (onCopy ? onCopy(text) : copyTextToClipboard(text));
          } catch {
            // Keep the selection available for retry when a custom writer rejects.
          } finally {
            copyingRef.current = false;
            if (mountedRef.current) setCopying(false);
          }
          if (!success || !mountedRef.current || selectedTextRef.current !== text) return;
          setCopied(true);
          if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
          copyTimerRef.current = setTimeout(() => {
            if (selectedTextRef.current !== text) return;
            setPosition(null);
            window.getSelection()?.removeAllRanges();
          }, 800);
        }}
        aria-busy={copying || undefined}
        aria-disabled={copying || undefined}
        title="复制选中文本"
      >
        <CopyIcon size={13} />
        <span>{copied ? "已复制" : "复制"}</span>
      </button>
    </div>
  );
};
