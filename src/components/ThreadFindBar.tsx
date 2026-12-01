import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TurnData, TurnItem } from "../types";
import { extractTextFromItem } from "../threadText";
import { ChevronDownIcon, ChevronUpIcon, CloseIcon, SearchIcon } from "./Icons";
import "./ThreadFindBar.css";

export const THREAD_FIND_REFOCUS_EVENT = "codex:thread-find-refocus";

export function refocusThreadFindBar(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(THREAD_FIND_REFOCUS_EVENT));
  }
}

export interface ThreadFindBarProps {
  open: boolean;
  onClose: () => void;
  turns: TurnData[];
  scope?: "chat" | "diff";
  onScopeChange?: (scope: "chat" | "diff") => void;
  onOpenDiff?: () => void;
  focusToken?: number;
  threadId?: string | null;
}

interface MatchItem {
  turnId: string;
  elementId: string;
  kind: "user" | "assistant" | "diff";
  preview: string;
  element?: HTMLElement | null;
}

function collectNestedStrings(value: unknown, out: string[], depth = 0): void {
  if (value == null || depth > 4 || out.length >= 64) return;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed) out.push(trimmed);
    return;
  }
  if (Array.isArray(value)) {
    for (const entry of value) collectNestedStrings(entry, out, depth + 1);
    return;
  }
  if (typeof value === "object") {
    for (const val of Object.values(value as Record<string, unknown>)) {
      collectNestedStrings(val, out, depth + 1);
    }
  }
}

const SEARCHABLE_ASSISTANT_TYPES = new Set([
  "agentMessage",
  "assistantMessage",
  "assistant",
  "reasoning",
  "thought",
  "commandExecution",
  "command",
  "execCommand",
  "toolCall",
  "fileChange",
  "diff",
  "file_change",
  "mcpToolCall",
  "mcpCall",
  "mcp",
  "plan",
  "dynamicToolCall",
  "functionCallOutput",
  "collabAgentToolCall",
  "subAgentActivity",
  "webSearch",
  "search",
]);

function extractSearchableAssistantText(item: TurnItem): string {
  const parts: string[] = [];
  const base = extractTextFromItem(item);
  if (base) parts.push(base);

  if (typeof item.reasoningText === "string" && item.reasoningText) {
    parts.push(item.reasoningText);
  }

  const command = Array.isArray(item.command) ? item.command.join(" ") : item.command;
  for (const field of [command, item.aggregatedOutput, item.stdout, item.stderr, item.output]) {
    if (typeof field === "string" && field.length > 0) parts.push(field);
  }

  switch (item.type) {
    case "fileChange":
    case "diff":
    case "file_change": {
      if (Array.isArray(item.changes)) {
        for (const change of item.changes) {
          if (typeof change?.path === "string") parts.push(change.path);
          if (typeof change?.kind?.move_path === "string") parts.push(change.kind.move_path);
          if (typeof change?.diff === "string") parts.push(change.diff);
        }
      }
      break;
    }
    case "mcpToolCall":
    case "mcpCall":
    case "mcp": {
      for (const field of [item.server, item.serverName, item.tool, item.toolName, item.progressMessage]) {
        if (typeof field === "string" && field) parts.push(field);
      }
      if (typeof item.error === "string") parts.push(item.error);
      else if (item.error && typeof item.error.message === "string") parts.push(item.error.message);
      collectNestedStrings(item.arguments, parts);
      collectNestedStrings(item.result, parts);
      break;
    }
    case "plan": {
      if (Array.isArray(item.plan)) {
        for (const step of item.plan) {
          if (typeof step?.step === "string") parts.push(step.step);
          if (typeof step?.title === "string") parts.push(step.title);
        }
      }
      break;
    }
    case "dynamicToolCall":
    case "functionCallOutput": {
      for (const field of [item.tool, item.toolName, item.name, item.callId]) {
        if (typeof field === "string" && field) parts.push(field);
      }
      collectNestedStrings(item.arguments, parts);
      collectNestedStrings(item.contentItems, parts);
      collectNestedStrings(item.result, parts);
      break;
    }
    case "collabAgentToolCall":
    case "subAgentActivity": {
      for (const field of [item.tool, item.toolName, item.prompt, item.message, item.agentThreadId]) {
        if (typeof field === "string" && field) parts.push(field);
      }
      collectNestedStrings(item.receiverThreadIds, parts);
      collectNestedStrings(item.agentsStates, parts);
      break;
    }
    case "webSearch":
    case "search": {
      if (typeof item.query === "string" && item.query) parts.push(item.query);
      if (Array.isArray(item.results)) {
        for (const entry of item.results) {
          if (typeof entry?.title === "string") parts.push(entry.title);
          if (typeof entry?.url === "string") parts.push(entry.url);
          if (typeof entry?.snippet === "string") parts.push(entry.snippet);
        }
      }
      break;
    }
    default:
      break;
  }

  return parts.join("\n");
}

export function findThreadMatches(turns: TurnData[], query: string): MatchItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const result: MatchItem[] = [];

  for (const turn of turns) {
    // 1. Check all user items
    const userItems = turn.items.filter(
      (i) => i.type === "userMessage" || i.type === "user"
    );
    for (const item of userItems) {
      const text = extractTextFromItem(item);
      if (text.toLowerCase().includes(q)) {
        result.push({
          turnId: turn.id,
          elementId: `turn-user-${turn.id}`,
          kind: "user",
          preview: text.slice(0, 60),
        });
      }
    }

    // 2. Check all assistant & execution items
    const asstItems = turn.items.filter((i) => SEARCHABLE_ASSISTANT_TYPES.has(i.type));
    for (const item of asstItems) {
      const text = extractSearchableAssistantText(item);
      if (text.toLowerCase().includes(q)) {
        const isCommandItem =
          item.type === "commandExecution" ||
          item.type === "command" ||
          item.type === "execCommand" ||
          item.type === "toolCall";
        result.push({
          turnId: turn.id,
          elementId: isCommandItem && item.id ? `command-${item.id}` : `turn-${turn.id}`,
          kind: "assistant",
          preview: text.slice(0, 60),
        });
      }
    }
  }

  return result;
}

function findRenderedDiffMatches(query: string): { drawerOpen: boolean; matches: MatchItem[] } {
  if (typeof document === "undefined") return { drawerOpen: false, matches: [] };
  const diffDrawer = document.querySelector<HTMLElement>(".diff-drawer");
  if (!diffDrawer) return { drawerOpen: false, matches: [] };

  const q = query.trim().toLowerCase();
  if (!q) return { drawerOpen: true, matches: [] };

  const codeNodes = diffDrawer.querySelectorAll<HTMLElement>(
    ".diff-line .diff-tx, .diff-line-code, .diff-split-code"
  );
  const candidates =
    codeNodes.length > 0
      ? Array.from(codeNodes)
      : Array.from(diffDrawer.querySelectorAll<HTMLElement>(".diff-line"));

  const matches: MatchItem[] = [];
  const seenTargets = new Set<HTMLElement>();
  for (let idx = 0; idx < candidates.length; idx++) {
    const node = candidates[idx];
    const text = node.textContent || "";
    if (!text.toLowerCase().includes(q)) continue;
    const target = node.closest<HTMLElement>(".diff-line") ?? node;
    if (seenTargets.has(target)) continue;
    seenTargets.add(target);
    matches.push({
      turnId: "diff",
      elementId: `diff-match-${idx}`,
      kind: "diff",
      preview: text.trim().slice(0, 60),
      element: target,
    });
  }

  return { drawerOpen: true, matches };
}

export const ThreadFindBar: React.FC<ThreadFindBarProps> = ({
  open,
  onClose,
  turns,
  scope = "chat",
  onScopeChange,
  onOpenDiff,
  focusToken,
  threadId,
}) => {
  const [query, setQuery] = useState("");
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [diffScanTick, setDiffScanTick] = useState(0);
  const findBarRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastHighlightedElementRef = useRef<HTMLElement | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastThreadKeyRef = useRef<string | null | undefined>(undefined);
  const lastTurnIdsRef = useRef<Set<string>>(new Set());

  const focusInput = useCallback(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  // When find bar opens or focusToken updates, focus and select input text
  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => {
        focusInput();
      }, 30);
      return () => {
        clearTimeout(timer);
        if (highlightTimerRef.current !== null) clearTimeout(highlightTimerRef.current);
        lastHighlightedElementRef.current?.classList.remove("find-highlight-pulse");
      };
    } else {
      if (lastHighlightedElementRef.current) {
        lastHighlightedElementRef.current.classList.remove("find-highlight-pulse");
        lastHighlightedElementRef.current = null;
      }
    }
  }, [open, focusToken, focusInput]);

  // Imperative refocus hook via exported refocusThreadFindBar() helper
  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const handleRefocus = () => focusInput();
    window.addEventListener(THREAD_FIND_REFOCUS_EVENT, handleRefocus);
    return () => window.removeEventListener(THREAD_FIND_REFOCUS_EVENT, handleRefocus);
  }, [open, focusInput]);

  // Reset search query cleanly when switching to a different thread
  useEffect(() => {
    const resolvedThreadId =
      threadId !== undefined
        ? threadId
        : findBarRef.current?.closest<HTMLElement>("[data-active-thread-id]")?.dataset.activeThreadId ??
          (typeof document !== "undefined"
            ? document.querySelector<HTMLElement>("[data-active-thread-id]")?.dataset.activeThreadId ?? null
            : null);

    let threadChanged = false;
    if (resolvedThreadId !== null) {
      if (lastThreadKeyRef.current !== undefined && lastThreadKeyRef.current !== resolvedThreadId) {
        threadChanged = true;
      }
      lastThreadKeyRef.current = resolvedThreadId;
    } else {
      const stableIds = new Set(
        turns
          .map((t) => t.id)
          .filter((id) => id && !id.startsWith("pending-") && !id.startsWith("user-"))
      );
      const prevIds = lastTurnIdsRef.current;
      if (prevIds.size > 0 && stableIds.size > 0) {
        let overlap = false;
        for (const id of stableIds) {
          if (prevIds.has(id)) {
            overlap = true;
            break;
          }
        }
        if (!overlap) threadChanged = true;
      }
      if (stableIds.size > 0) lastTurnIdsRef.current = stableIds;
    }

    if (threadChanged) {
      setQuery("");
      setActiveMatchIndex(0);
      if (highlightTimerRef.current !== null) clearTimeout(highlightTimerRef.current);
      lastHighlightedElementRef.current?.classList.remove("find-highlight-pulse");
      lastHighlightedElementRef.current = null;
    }
  }, [threadId, turns, open]);

  // Re-scan rendered diff lines when diff drawer mounts or updates
  useEffect(() => {
    if (!open || scope !== "diff" || typeof document === "undefined" || typeof MutationObserver === "undefined") {
      return;
    }
    setDiffScanTick((tick) => tick + 1);
    const observer = new MutationObserver((mutations) => {
      const relevant = mutations.some((m) => {
        const target = m.target instanceof Element ? m.target : m.target.parentElement;
        if (target?.closest(".thread-find-bar")) return false;
        if (target?.closest(".diff-drawer")) return true;
        for (const node of [...Array.from(m.addedNodes), ...Array.from(m.removedNodes)]) {
          if (node instanceof Element && (node.matches(".diff-drawer") || node.querySelector(".diff-drawer"))) {
            return true;
          }
        }
        return false;
      });
      if (relevant) setDiffScanTick((tick) => tick + 1);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [open, scope]);

  const diffSearch = useMemo(() => {
    if (!open || scope !== "diff") return { drawerOpen: true, matches: [] as MatchItem[] };
    return findRenderedDiffMatches(query);
  }, [open, scope, query, diffScanTick]);

  const matches = useMemo(() => {
    if (!open) return [];
    if (scope === "diff") return diffSearch.matches;
    return findThreadMatches(turns, query);
  }, [query, open, turns, scope, diffSearch.matches]);

  const matchesRef = useRef(matches);
  matchesRef.current = matches;
  const selectedIndex = Math.min(activeMatchIndex, Math.max(0, matches.length - 1));

  // Jump to active match
  const scrollToMatch = useCallback((index: number) => {
    const targetMatch = matchesRef.current[index];
    if (!targetMatch) return;

    if (highlightTimerRef.current !== null) clearTimeout(highlightTimerRef.current);
    if (lastHighlightedElementRef.current) {
      lastHighlightedElementRef.current.classList.remove("find-highlight-pulse");
    }

    const targetEl =
      (targetMatch.element && targetMatch.element.isConnected !== false ? targetMatch.element : null) ??
      document.getElementById(targetMatch.elementId);
    if (targetEl) {
      if (targetMatch.elementId.startsWith("turn-user-")) {
        targetEl.querySelector<HTMLButtonElement>("[data-user-message-expand][aria-expanded='false']")?.click();
      }
      if (targetMatch.elementId.startsWith("command-")) {
        targetEl.querySelector<HTMLButtonElement>("[data-command-expand][aria-expanded='false']")?.click();
      }
      targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      targetEl.classList.add("find-highlight-pulse");
      lastHighlightedElementRef.current = targetEl;

      highlightTimerRef.current = setTimeout(() => {
        targetEl.classList.remove("find-highlight-pulse");
      }, 1600);
    }
  }, []);

  const firstMatchId = matches[0]?.elementId;
  useEffect(() => {
    setActiveMatchIndex(0);
    if (open) scrollToMatch(0);
  }, [query, open, scope, firstMatchId, scrollToMatch]);

  const handleNext = useCallback(() => {
    if (matches.length === 0) return;
    const nextIdx = (selectedIndex + 1) % matches.length;
    setActiveMatchIndex(nextIdx);
    scrollToMatch(nextIdx);
  }, [matches, selectedIndex, scrollToMatch]);

  const handlePrevious = useCallback(() => {
    if (matches.length === 0) return;
    const prevIdx = (selectedIndex - 1 + matches.length) % matches.length;
    setActiveMatchIndex(prevIdx);
    scrollToMatch(prevIdx);
  }, [matches, selectedIndex, scrollToMatch]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if (e.shiftKey) {
        handlePrevious();
      } else {
        handleNext();
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  if (!open) return null;

  const hasQuery = query.trim().length > 0;
  const diffPanelClosed = scope === "diff" && !diffSearch.drawerOpen;
  const matchCountText = diffPanelClosed
    ? "变更面板未打开"
    : hasQuery
      ? matches.length > 0
        ? `${selectedIndex + 1} / ${matches.length}`
        : "0 结果"
      : "";

  return (
    <div
      ref={findBarRef}
      className="thread-find-bar"
      role="search"
      aria-label="在会话中查找"
      onKeyDown={handleKeyDown}
    >
      <div className="find-scope-pills">
        <button
          type="button"
          className={`find-scope-btn ${scope === "chat" ? "active" : ""}`}
          onClick={() => onScopeChange?.("chat")}
          title="在会话中搜索"
        >
          会话
        </button>
        <button
          type="button"
          className={`find-scope-btn ${scope === "diff" ? "active" : ""}`}
          onClick={() => {
            onScopeChange?.("diff");
            onOpenDiff?.();
          }}
          title="在代码改动中搜索"
        >
          改动
        </button>
      </div>

      <div className="find-input-wrapper">
        <span style={{ color: "var(--text-tertiary)", display: "flex", alignItems: "center", marginRight: 4 }}>
          <SearchIcon size={13} />
        </span>
        <input
          ref={inputRef}
          type="text"
          className="find-input"
          aria-label={scope === "diff" ? "在代码改动中搜索" : "在会话中搜索"}
          placeholder={scope === "diff" ? "在代码改动中搜索…" : "在会话中搜索…"}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {(hasQuery || diffPanelClosed) && (
        <span
          className={`find-match-count ${matches.length === 0 ? "no-results" : ""}`}
          role="status"
          aria-live="polite"
        >
          {matchCountText}
        </span>
      )}

      <div className="find-divider" />

      <button
        type="button"
        className="find-action-btn"
        disabled={matches.length === 0}
        onClick={handlePrevious}
        aria-label="上一处 (Shift+Enter)"
        data-tooltip="上一处"
        data-tooltip-shortcut="Shift+Enter"
        title="上一处 (Shift+Enter)"
      >
        <ChevronUpIcon size={13} />
      </button>

      <button
        type="button"
        className="find-action-btn"
        disabled={matches.length === 0}
        onClick={handleNext}
        aria-label="下一处 (Enter)"
        data-tooltip="下一处"
        data-tooltip-shortcut="Enter"
        title="下一处 (Enter)"
      >
        <ChevronDownIcon size={13} />
      </button>

      <div className="find-divider" />

      <button
        type="button"
        className="find-action-btn"
        onClick={onClose}
        aria-label="关闭 (Esc)"
        data-tooltip="关闭"
        data-tooltip-shortcut="Esc"
        title="关闭 (Esc)"
      >
        <CloseIcon size={12} />
      </button>
    </div>
  );
};
