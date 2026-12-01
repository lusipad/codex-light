import React, { useEffect, useRef, useState } from "react";
import { MessagePlusIcon, SideChatBubbleIcon } from "./Icons";
import { SIDE_CHAT_COPY } from "../sideChatProtocol";
import "./TextSelectionToolbar.css";

export interface AskInSideChatOptions {
  /** `Ctrl+Click` (Windows) / `Cmd+Click` (macOS) forces opening a new side-chat tab. */
  forceNewTab?: boolean;
}

export interface TextSelectionToolbarProps {
  containerRef: React.RefObject<HTMLElement | null>;
  onAddToChat: (text: string) => void;
  onAskInSideChat?: (text: string, options?: AskInSideChatOptions) => void;
  /** Official 26.1120 `993845#canOpenTextSideChat`: hidden (`false`) inside side chats to prevent nesting. */
  allowAskInSideChat?: boolean;
  /** @deprecated Official 26.1120 SelectedTextOverlay does not render a Copy button; retained only for prop compatibility. */
  onCopy?: (text: string) => boolean | Promise<boolean>;
}

/**
 * Official 26.1120.6357.0 `SelectedTextOverlay` (`809359#JEFL` / `49792#jqmc`):
 * - Strictly 2 buttons in main chat: `添加到对话` (`selectedTextOverlay.addToCodex`) and
 *   `在侧边聊天中提问` (`selectedTextOverlay.askInSideChat`).
 * - Strictly 1 button (`添加到对话`) inside side chat (`allowAskInSideChat={false}`).
 * - Preserves text selection on `mousedown` via `preventDefault()`.
 */
export const TextSelectionToolbar: React.FC<TextSelectionToolbarProps> = ({
  containerRef,
  onAddToChat,
  onAskInSideChat,
  allowAskInSideChat = true,
}) => {
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [selectedText, setSelectedText] = useState<string>("");
  const toolbarRef = useRef<HTMLDivElement>(null);
  const openRef = useRef(false);
  openRef.current = Boolean(position && selectedText);

  const clampHorizontalX = (rawX: number, toolbarWidth = 260): number => {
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

      const container = containerRef.current;
      if (container && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        const commonAncestor = range.commonAncestorContainer;
        if (!container.contains(commonAncestor)) {
          hideToolbar();
          return;
        }

        const rect = range.getBoundingClientRect();
        const rawX = rect.left + rect.width / 2;
        const x = clampHorizontalX(rawX, toolbarRef.current?.offsetWidth || 260);
        const aboveY = rect.top - 42;
        const y = aboveY < 10 ? Math.min(window.innerHeight - 44, rect.bottom + 8) : aboveY;
        setPosition({ x, y });
        setSelectedText(text);
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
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

  const showAskInSideChat = allowAskInSideChat && Boolean(onAskInSideChat);

  return (
    <div
      ref={toolbarRef}
      className="text-selection-toolbar"
      role="presentation"
      data-testid="selected-text-overlay"
      style={{ left: `${position.x}px`, top: `${position.y}px` }}
      onMouseDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <button
        type="button"
        className="selection-tool-btn"
        data-selection-action="add-to-chat"
        onClick={() => {
          onAddToChat(selectedText);
          setPosition(null);
          setSelectedText("");
          window.getSelection()?.removeAllRanges();
        }}
        title={SIDE_CHAT_COPY.addToCodex}
      >
        <MessagePlusIcon size={14} />
        <span>{SIDE_CHAT_COPY.addToCodex}</span>
      </button>

      {showAskInSideChat && (
        <>
          <span className="selection-tool-divider" aria-hidden="true" />
          <button
            type="button"
            className="selection-tool-btn"
            data-selection-action="ask-in-side-chat"
            onClick={(e) => {
              onAskInSideChat?.(selectedText, {
                forceNewTab: Boolean(e.ctrlKey || e.metaKey),
              });
              setPosition(null);
              setSelectedText("");
              window.getSelection()?.removeAllRanges();
            }}
            title={`${SIDE_CHAT_COPY.askInSideChat}（按住 Ctrl 点击新建标签）`}
          >
            <SideChatBubbleIcon size={14} />
            <span>{SIDE_CHAT_COPY.askInSideChat}</span>
          </button>
        </>
      )}
    </div>
  );
};
