import type { ComposerEnterBehavior, FollowUpMode } from "./composerPreferences";
import { commandId, normalizeAccelerator, type KeyBinding } from "./shortcuts";

export interface ComposerKeyEventLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
  keyCode?: number;
  nativeEvent?: {
    isComposing?: boolean;
    keyCode?: number;
  };
}

export interface ComposerKeymapContext {
  isComposing?: boolean;
  isDictating: boolean;
  hasOpenPopover: boolean;
  hasAutocomplete: boolean;
  autocompleteInSubmenu?: boolean;
  autocompleteSelectedHasSubmenu?: boolean;
  isStreaming: boolean;
  cloudActive: boolean;
  submissionDisabled: boolean;
  composerEnterBehavior: ComposerEnterBehavior;
  followUpMode: FollowUpMode;
  promptInput: string;
  selectionStart: number | null;
  selectionEnd: number | null;
  planMode: boolean;
  queuedCount: number;
  hasActiveApproval?: boolean;
  keyBindings?: KeyBinding[];
  accelerator?: string | null;
}

export type ComposerKeyAction =
  | { type: "noop" }
  | { type: "stop_dictation" }
  | { type: "close_autocomplete" }
  | { type: "close_popover" }
  | { type: "interrupt_turn" }
  | { type: "blur_editor" }
  | { type: "exit_plan_mode" }
  | { type: "edit_last_queued" }
  | { type: "autocomplete_select" }
  | { type: "autocomplete_next" }
  | { type: "autocomplete_prev" }
  | { type: "autocomplete_enter_submenu" }
  | { type: "autocomplete_exit_submenu" }
  | { type: "submit_send" }
  | { type: "submit_queue" }
  | { type: "block_submit" };

export const LARGE_PASTE_CHAR_THRESHOLD = 4000;
export const LARGE_PASTE_LINE_THRESHOLD = 80;

export function isImeComposingEvent(
  event: ComposerKeyEventLike,
  composingRefCurrent = false,
): boolean {
  return Boolean(
    composingRefCurrent ||
      event.isComposing ||
      event.nativeEvent?.isComposing ||
      event.keyCode === 229 ||
      event.nativeEvent?.keyCode === 229,
  );
}

/**
 * Pure keyboard & Escape state machine matching Official Windows Codex App 26.1120.6357.0
 * (`993845 @483000..488500`, `eo.WO` Escape priority chain, `eo.Gk` Backspace plan exit).
 */
export function resolveComposerKeyAction(
  event: ComposerKeyEventLike,
  ctx: ComposerKeymapContext,
): ComposerKeyAction {
  if (isImeComposingEvent(event, Boolean(ctx.isComposing))) {
    return { type: "noop" };
  }

  const key = event.key;
  const ctrlKey = Boolean(event.ctrlKey);
  const metaKey = Boolean(event.metaKey);
  const altKey = Boolean(event.altKey);
  const shiftKey = Boolean(event.shiftKey);
  const repeat = Boolean(event.repeat);

  // 1. Official Escape priority chain (`eo.WO`):
  //    stop dictation -> close autocomplete -> close popover -> interrupt running turn -> blur editor
  if (key === "Escape") {
    if (ctx.isDictating) {
      return { type: "stop_dictation" };
    }
    if (ctx.hasAutocomplete) {
      return { type: "close_autocomplete" };
    }
    if (ctx.hasOpenPopover) {
      return { type: "close_popover" };
    }
    if (ctx.isStreaming && !ctx.hasActiveApproval) {
      return repeat ? { type: "block_submit" } : { type: "interrupt_turn" };
    }
    return { type: "blur_editor" };
  }

  // 2. Active autocomplete popover navigation
  if (ctx.hasAutocomplete) {
    if ((key === "Enter" || key === "Tab") && !shiftKey && !altKey) {
      return { type: "autocomplete_select" };
    }
    if (key === "ArrowDown") {
      return { type: "autocomplete_next" };
    }
    if (key === "ArrowUp") {
      return { type: "autocomplete_prev" };
    }
    if (
      key === "ArrowRight" &&
      !ctrlKey &&
      !metaKey &&
      !altKey &&
      !shiftKey &&
      ctx.autocompleteSelectedHasSubmenu &&
      (ctx.selectionStart === null || ctx.selectionStart === ctx.promptInput.length)
    ) {
      return { type: "autocomplete_enter_submenu" };
    }
    if (
      key === "ArrowLeft" &&
      !ctrlKey &&
      !metaKey &&
      !altKey &&
      !shiftKey &&
      ctx.autocompleteInSubmenu
    ) {
      return { type: "autocomplete_exit_submenu" };
    }
  }

  // 3. Official Backspace at empty-start exits Plan Mode (`eo.Gk` / IN-10)
  //    Must require `promptInput.length === 0` so non-empty drafts with cursor at 0 never exit Plan Mode.
  if (
    key === "Backspace" &&
    !ctrlKey &&
    !metaKey &&
    !altKey &&
    !shiftKey &&
    !ctx.hasOpenPopover &&
    !ctx.cloudActive &&
    ctx.planMode &&
    ctx.promptInput.length === 0 &&
    ctx.selectionStart === 0 &&
    ctx.selectionEnd === 0
  ) {
    return { type: "exit_plan_mode" };
  }

  // 4. ArrowUp on empty composer edits last queued message
  if (
    key === "ArrowUp" &&
    !ctrlKey &&
    !metaKey &&
    !altKey &&
    !shiftKey &&
    !ctx.hasOpenPopover &&
    !ctx.cloudActive &&
    ctx.promptInput.length === 0 &&
    ctx.queuedCount > 0
  ) {
    return { type: "edit_last_queued" };
  }

  // 5. Enter / Ctrl+Enter / Shift+Enter submission & follow-up inversion
  if (key !== "Enter" || altKey) {
    return { type: "noop" };
  }

  if (repeat || ctx.submissionDisabled) {
    return { type: "block_submit" };
  }

  const keyBindings = ctx.keyBindings ?? [];
  if (
    ctx.accelerator &&
    keyBindings.some(
      (binding) =>
        binding.key &&
        normalizeAccelerator(binding.key.split(/\s+/, 1)[0]) ===
          normalizeAccelerator(ctx.accelerator!),
    )
  ) {
    return { type: "noop" };
  }

  const modifier = metaKey || ctrlKey;
  const shouldInvertFollowUp =
    ctx.isStreaming &&
    !ctx.cloudActive &&
    modifier &&
    (ctx.composerEnterBehavior === "enter" ? !shiftKey : shiftKey);

  if (shouldInvertFollowUp) {
    const invertedCmd =
      ctx.followUpMode === "queue" ? "composer-steer" : "composer-queue";
    if (
      keyBindings.some((binding) => binding.command === commandId(invertedCmd))
    ) {
      return { type: "noop" };
    }
    return ctx.followUpMode === "queue"
      ? { type: "submit_send" }
      : { type: "submit_queue" };
  }

  const shouldSend =
    !shiftKey &&
    (modifier ||
      ctx.composerEnterBehavior === "enter" ||
      (ctx.composerEnterBehavior === "cmdIfMultiline" &&
        !ctx.promptInput.includes("\n")));

  if (!shouldSend) {
    return { type: "noop" };
  }

  const queue = ctx.isStreaming && !ctx.cloudActive && ctx.followUpMode === "queue";
  if (
    keyBindings.some(
      (binding) =>
        binding.command === commandId("composer-submit") ||
        (ctx.isStreaming &&
          !ctx.cloudActive &&
          binding.command === commandId(queue ? "composer-queue" : "composer-steer")),
    )
  ) {
    return { type: "noop" };
  }

  return queue ? { type: "submit_queue" } : { type: "submit_send" };
}

export function countTextLines(text: string): number {
  if (!text) return 0;
  let lines = 1;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) lines += 1;
  }
  return lines;
}

export function shouldConvertPasteToChip(text: string): boolean {
  if (!text) return false;
  return (
    text.length >= LARGE_PASTE_CHAR_THRESHOLD ||
    countTextLines(text) >= LARGE_PASTE_LINE_THRESHOLD
  );
}

export function summarizePastedText(text: string): {
  charCount: number;
  lineCount: number;
  preview: string;
} {
  const normalized = text.replace(/\r\n/g, "\n");
  const firstNonEmpty =
    normalized
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line.length > 0) || "";
  const preview =
    firstNonEmpty.length > 48
      ? `${firstNonEmpty.slice(0, 48)}…`
      : firstNonEmpty;
  return {
    charCount: text.length,
    lineCount: countTextLines(normalized),
    preview,
  };
}

export type ComposerInlineFormatCommand =
  | "bold"
  | "italic"
  | "code"
  | "list_continue"
  | "indent"
  | "outdent";

export interface ComposerInlineFormatContext {
  isComposing?: boolean;
  hasAutocomplete?: boolean;
  hasOpenPopover?: boolean;
  plainTextMode?: boolean;
  promptInput: string;
  selectionStart: number | null;
  selectionEnd: number | null;
}

export interface ComposerInlineFormatEdit {
  handled: boolean;
  nextText: string;
  selectionStart: number;
  selectionEnd: number;
  command?: ComposerInlineFormatCommand;
}

function toggleInlineWrap(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  marker: string,
  command: ComposerInlineFormatCommand,
): ComposerInlineFormatEdit {
  const before = text.slice(0, selectionStart);
  const selected = text.slice(selectionStart, selectionEnd);
  const after = text.slice(selectionEnd);
  const mLen = marker.length;

  if (selectionStart >= mLen && before.endsWith(marker) && after.startsWith(marker)) {
    return {
      handled: true,
      nextText: before.slice(0, -mLen) + selected + after.slice(mLen),
      selectionStart: selectionStart - mLen,
      selectionEnd: selectionEnd - mLen,
      command,
    };
  }
  if (selected.length >= mLen * 2 && selected.startsWith(marker) && selected.endsWith(marker)) {
    const inner = selected.slice(mLen, -mLen);
    return {
      handled: true,
      nextText: before + inner + after,
      selectionStart,
      selectionEnd: selectionStart + inner.length,
      command,
    };
  }
  return {
    handled: true,
    nextText: before + marker + selected + marker + after,
    selectionStart: selectionStart + mLen,
    selectionEnd: selectionEnd + mLen,
    command,
  };
}

/**
 * Pure IN-03 Composer inline formatting shortcuts aligned with Official 26.1120:
 * - `Ctrl/Cmd+B` bold, `Ctrl/Cmd+I` italic, `Ctrl/Cmd+\`` or `Ctrl/Cmd+E` inline code
 * - `Shift+Enter` list/quote continuation (`- `, `* `, `+ `, `1. `, `> `, `- [ ] `) with empty-item exit
 * - `Tab` / `Shift+Tab` 2-space indent/outdent on list/quote lines
 * Strictly guarded against CJK IME composition (`isComposing || keyCode === 229`).
 */
export function resolveComposerInlineFormatShortcut(
  event: ComposerKeyEventLike,
  ctx: ComposerInlineFormatContext,
): ComposerInlineFormatEdit {
  const text = ctx.promptInput;
  const selStart = ctx.selectionStart ?? text.length;
  const selEnd = ctx.selectionEnd ?? text.length;
  const noop: ComposerInlineFormatEdit = {
    handled: false,
    nextText: text,
    selectionStart: selStart,
    selectionEnd: selEnd,
  };

  if (
    isImeComposingEvent(event, Boolean(ctx.isComposing)) ||
    ctx.plainTextMode ||
    ctx.hasAutocomplete ||
    ctx.hasOpenPopover
  ) {
    return noop;
  }

  const key = event.key;
  const mod = Boolean(event.ctrlKey || event.metaKey);
  const alt = Boolean(event.altKey);
  const shift = Boolean(event.shiftKey);

  // Ctrl/Cmd+B / Ctrl/Cmd+I / Ctrl/Cmd+` / Ctrl/Cmd+E
  if (mod && !alt && !shift) {
    const lower = key.toLowerCase();
    if (lower === "b") return toggleInlineWrap(text, selStart, selEnd, "**", "bold");
    if (lower === "i") return toggleInlineWrap(text, selStart, selEnd, "*", "italic");
    if (key === "`" || lower === "e") return toggleInlineWrap(text, selStart, selEnd, "`", "code");
    return noop;
  }

  const lineStart = text.lastIndexOf("\n", Math.max(0, selStart - 1)) + 1;
  const lineEndRaw = text.indexOf("\n", selEnd);
  const lineEnd = lineEndRaw < 0 ? text.length : lineEndRaw;
  const currentLine = text.slice(lineStart, lineEnd);

  // Shift+Enter list/blockquote continuation + empty-item exit
  if (key === "Enter" && shift && !mod && !alt && selStart === selEnd) {
    const lineBeforeCaret = text.slice(lineStart, selStart);

    const taskMatch = /^([ \t]*)([-*+])\s+\[([ xX])\]\s*(.*)$/.exec(lineBeforeCaret);
    if (taskMatch) {
      const [, indent, bullet, , content] = taskMatch;
      if (!content.trim() && selStart === lineEnd) {
        return {
          handled: true,
          nextText: text.slice(0, lineStart) + text.slice(lineEnd),
          selectionStart: lineStart,
          selectionEnd: lineStart,
          command: "list_continue",
        };
      }
      const insert = `\n${indent}${bullet} [ ] `;
      const pos = selStart + insert.length;
      return {
        handled: true,
        nextText: text.slice(0, selStart) + insert + text.slice(selEnd),
        selectionStart: pos,
        selectionEnd: pos,
        command: "list_continue",
      };
    }

    const ulMatch = /^([ \t]*)([-*+])\s+(.*)$/.exec(lineBeforeCaret);
    if (ulMatch) {
      const [, indent, bullet, content] = ulMatch;
      if (!content.trim() && selStart === lineEnd) {
        return {
          handled: true,
          nextText: text.slice(0, lineStart) + text.slice(lineEnd),
          selectionStart: lineStart,
          selectionEnd: lineStart,
          command: "list_continue",
        };
      }
      const insert = `\n${indent}${bullet} `;
      const pos = selStart + insert.length;
      return {
        handled: true,
        nextText: text.slice(0, selStart) + insert + text.slice(selEnd),
        selectionStart: pos,
        selectionEnd: pos,
        command: "list_continue",
      };
    }

    const olMatch = /^([ \t]*)(\d+)\.\s+(.*)$/.exec(lineBeforeCaret);
    if (olMatch) {
      const [, indent, numStr, content] = olMatch;
      if (!content.trim() && selStart === lineEnd) {
        return {
          handled: true,
          nextText: text.slice(0, lineStart) + text.slice(lineEnd),
          selectionStart: lineStart,
          selectionEnd: lineStart,
          command: "list_continue",
        };
      }
      const insert = `\n${indent}${Number.parseInt(numStr, 10) + 1}. `;
      const pos = selStart + insert.length;
      return {
        handled: true,
        nextText: text.slice(0, selStart) + insert + text.slice(selEnd),
        selectionStart: pos,
        selectionEnd: pos,
        command: "list_continue",
      };
    }

    const quoteMatch = /^([ \t]*>+\s?)(.*)$/.exec(lineBeforeCaret);
    if (quoteMatch) {
      const [, prefix, content] = quoteMatch;
      if (!content.trim() && selStart === lineEnd) {
        return {
          handled: true,
          nextText: text.slice(0, lineStart) + text.slice(lineEnd),
          selectionStart: lineStart,
          selectionEnd: lineStart,
          command: "list_continue",
        };
      }
      const normalizedPrefix = prefix.endsWith(" ") ? prefix : `${prefix} `;
      const insert = `\n${normalizedPrefix}`;
      const pos = selStart + insert.length;
      return {
        handled: true,
        nextText: text.slice(0, selStart) + insert + text.slice(selEnd),
        selectionStart: pos,
        selectionEnd: pos,
        command: "list_continue",
      };
    }

    return noop;
  }

  // Tab / Shift+Tab 2-space indent/outdent on list or quote lines
  if (key === "Tab" && !mod && !alt) {
    const isStructuredLine = /^[ \t]*(?:[-*+]\s+|\d+\.\s+|>\s?)/.test(currentLine);
    if (!isStructuredLine) return noop;
    if (!shift) {
      return {
        handled: true,
        nextText: text.slice(0, lineStart) + "  " + text.slice(lineStart),
        selectionStart: selStart + 2,
        selectionEnd: selEnd + 2,
        command: "indent",
      };
    }
    const removeCount = currentLine.startsWith("  ")
      ? 2
      : currentLine.startsWith("\t") || currentLine.startsWith(" ")
        ? 1
        : 0;
    if (removeCount === 0) return noop;
    return {
      handled: true,
      nextText: text.slice(0, lineStart) + text.slice(lineStart + removeCount),
      selectionStart: Math.max(lineStart, selStart - removeCount),
      selectionEnd: Math.max(lineStart, selEnd - removeCount),
      command: "outdent",
    };
  }

  return noop;
}
