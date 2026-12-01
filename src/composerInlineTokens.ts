/**
 * Pure input-format & atomic-mention helpers aligned with Official Windows Codex App 26.1120.6357.0
 * (`976185::huD / by7x`, ProseMirror/TipTap mention nodes, URL paste over selection, HTML->MD paste,
 * and inline Markdown keyboard shortcuts).
 */

export const LONG_PASTE_CHAR_THRESHOLD = 5000;
export const PASTE_INLINE_RESTORE_MAX_CHARS = 25000;

export function shouldCollapseLongPaste(text: string): boolean {
  return text.length >= LONG_PASTE_CHAR_THRESHOLD;
}

export function canRestorePasteInline(text: string): boolean {
  return (
    text.length >= LONG_PASTE_CHAR_THRESHOLD &&
    text.length <= PASTE_INLINE_RESTORE_MAX_CHARS
  );
}

export type MentionKind = "file" | "skill" | "plugin" | "app";

export interface MentionDescriptor {
  kind: MentionKind;
  /** Exact serialized token text in the prompt, e.g. `@src/App.tsx`, `$verify`, `@plugin:github`. */
  token: string;
  /** Human display label shown inside the chip, e.g. `App.tsx`, `verify`, `GitHub`. */
  label: string;
  /** Optional full path or identifier for hover tooltip / click navigation. */
  path?: string;
  description?: string;
  /** Optional brand accent color for plugin/app mention chips. */
  brandColor?: string;
}

export interface MentionRange {
  start: number;
  end: number;
  descriptor: MentionDescriptor;
}

export type ComposerInlineSegment =
  | { type: "text"; text: string; start: number; end: number }
  | { type: "mention"; start: number; end: number; descriptor: MentionDescriptor };

function isBoundaryBefore(text: string, idx: number): boolean {
  if (idx <= 0) return true;
  return /[\s([{"'，。！？：；、\n\r\t]/.test(text[idx - 1]);
}

function isBoundaryAfter(text: string, endIdx: number): boolean {
  if (endIdx >= text.length) return true;
  return /[\s)\]}",.!?:;，。！？：；、\n\r\t]/.test(text[endIdx]);
}

/**
 * Locate non-overlapping atomic mention token ranges in prompt text.
 * Longer tokens take precedence when two descriptors share a prefix.
 */
export function findMentionRangesInText(
  text: string,
  mentions: readonly MentionDescriptor[]
): MentionRange[] {
  if (!text || !mentions.length) return [];
  const sorted = [...mentions]
    .filter((m) => m.token.length > 0)
    .sort((a, b) => b.token.length - a.token.length);
  if (!sorted.length) return [];

  const ranges: MentionRange[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    let matched: MentionRange | null = null;
    if (isBoundaryBefore(text, cursor)) {
      for (const desc of sorted) {
        if (
          text.startsWith(desc.token, cursor) &&
          isBoundaryAfter(text, cursor + desc.token.length)
        ) {
          matched = {
            start: cursor,
            end: cursor + desc.token.length,
            descriptor: desc,
          };
          break;
        }
      }
    }
    if (matched) {
      ranges.push(matched);
      cursor = matched.end;
    } else {
      cursor += 1;
    }
  }
  return ranges;
}

/**
 * Split prompt text into ordered plain-text and atomic mention chip segments.
 */
export function tokenizeComposerText(
  text: string,
  mentions: readonly MentionDescriptor[]
): ComposerInlineSegment[] {
  const ranges = findMentionRangesInText(text, mentions);
  if (ranges.length === 0) {
    return text ? [{ type: "text", text, start: 0, end: text.length }] : [];
  }
  const segments: ComposerInlineSegment[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start > cursor) {
      segments.push({
        type: "text",
        text: text.slice(cursor, range.start),
        start: cursor,
        end: range.start,
      });
    }
    segments.push({
      type: "mention",
      start: range.start,
      end: range.end,
      descriptor: range.descriptor,
    });
    cursor = range.end;
  }
  if (cursor < text.length) {
    segments.push({
      type: "text",
      text: text.slice(cursor),
      start: cursor,
      end: text.length,
    });
  }
  return segments;
}

export interface AtomicDeletionResult {
  handled: boolean;
  nextText: string;
  nextCaret: number;
  removedMention?: MentionDescriptor;
}

/**
 * Single-keystroke atomic Backspace deletion when caret sits at the end of (or inside) a mention chip.
 */
export function applyAtomicBackspace(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  mentions: readonly MentionDescriptor[]
): AtomicDeletionResult {
  if (selectionStart !== selectionEnd || selectionStart <= 0) {
    return { handled: false, nextText: text, nextCaret: selectionStart };
  }
  const ranges = findMentionRangesInText(text, mentions);
  const hit = ranges.find((r) => selectionStart > r.start && selectionStart <= r.end);
  if (!hit) {
    return { handled: false, nextText: text, nextCaret: selectionStart };
  }
  return {
    handled: true,
    nextText: text.slice(0, hit.start) + text.slice(hit.end),
    nextCaret: hit.start,
    removedMention: hit.descriptor,
  };
}

/**
 * Single-keystroke atomic Delete key when caret sits at the start of (or inside) a mention chip.
 */
export function applyAtomicDelete(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  mentions: readonly MentionDescriptor[]
): AtomicDeletionResult {
  if (selectionStart !== selectionEnd || selectionStart >= text.length) {
    return { handled: false, nextText: text, nextCaret: selectionStart };
  }
  const ranges = findMentionRangesInText(text, mentions);
  const hit = ranges.find((r) => selectionStart >= r.start && selectionStart < r.end);
  if (!hit) {
    return { handled: false, nextText: text, nextCaret: selectionStart };
  }
  return {
    handled: true,
    nextText: text.slice(0, hit.start) + text.slice(hit.end),
    nextCaret: hit.start,
    removedMention: hit.descriptor,
  };
}

/**
 * Jump caret cleanly over an atomic mention chip on ArrowLeft / ArrowRight.
 * Returns `null` when normal single-character movement applies.
 */
export function stepCaretAcrossMention(
  text: string,
  caret: number,
  direction: "left" | "right",
  mentions: readonly MentionDescriptor[]
): number | null {
  const ranges = findMentionRangesInText(text, mentions);
  if (direction === "left") {
    const hit = ranges.find((r) => caret > r.start && caret <= r.end);
    return hit ? hit.start : null;
  }
  const hit = ranges.find((r) => caret >= r.start && caret < r.end);
  return hit ? hit.end : null;
}

export function isPasteableHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  return /^https?:\/\/[^\s<>]+$/i.test(trimmed);
}

/**
 * Official Composer URL-over-selection paste: pasting `https://...` while text is selected
 * wraps the selection as `[selected](url)`.
 */
export function transformUrlPasteOverSelection(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  pastedText: string
): { handled: boolean; nextText: string; nextCaret: number } {
  const url = pastedText.trim();
  if (selectionEnd <= selectionStart || !isPasteableHttpUrl(url)) {
    return { handled: false, nextText: text, nextCaret: selectionEnd };
  }
  const selected = text.slice(selectionStart, selectionEnd);
  if (!selected.trim() || selected.includes("\n") || isPasteableHttpUrl(selected)) {
    return { handled: false, nextText: text, nextCaret: selectionEnd };
  }
  if (/^\[[^\]]+\]\([^)]+\)$/.test(selected.trim())) {
    return { handled: false, nextText: text, nextCaret: selectionEnd };
  }
  const safeLabel = selected.replace(/([[\]])/g, "\\$1");
  const inserted = `[${safeLabel}](${url})`;
  const nextText = text.slice(0, selectionStart) + inserted + text.slice(selectionEnd);
  return {
    handled: true,
    nextText,
    nextCaret: selectionStart + inserted.length,
  };
}

function decodeBasicHtmlEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_m, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10))
    );
}

/**
 * Zero-dependency lightweight HTML -> Markdown converter for rich clipboard paste
 * (`<ul>`, `<ol>`, `<li>`, `<a>`, `<strong>`/`<b>`, `<em>`/`<i>`, `<code>`, `<pre>`, `<h1..h6>`, `<br>`, `<p>`).
 */
export function convertHtmlToMarkdownLite(html: string): string {
  if (!html || !html.trim()) return "";

  let s = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|head|meta|link|title)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(meta|link)\b[^>]*\/?>/gi, "");

  // Fenced pre/code blocks first using placeholder tokens so inner tags aren't mangled
  const codePlaceholders: string[] = [];
  s = s.replace(
    /<pre\b[^>]*>\s*<code\b([^>]*)>([\s\S]*?)<\/code>\s*<\/pre>/gi,
    (_m, attrs: string, inner: string) => {
      const langMatch = /(?:data-language|class)\s*=\s*["'](?:language-)?([a-z0-9_+-]+)["']/i.exec(attrs);
      const lang = langMatch?.[1] ?? "";
      const body = decodeBasicHtmlEntities(inner.replace(/<[^>]+>/g, "")).replace(/\n$/, "");
      const idx = codePlaceholders.length;
      codePlaceholders.push(`\n\`\`\`${lang}\n${body}\n\`\`\`\n`);
      return `__CODEX_CODE_BLOCK_${idx}__`;
    }
  );

  // Headings
  s = s.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, lvl: string, inner: string) => {
    return `\n${"#".repeat(Number(lvl))} ${inner.trim()}\n`;
  });

  // Lists (handle ordered and unordered cleanly)
  s = s.replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (_m, inner: string) => {
    let n = 1;
    const items = inner.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_li, body: string) => {
      return `${n++}. ${body.trim().replace(/\n+/g, " ")}\n`;
    });
    return `\n${items}\n`;
  });
  s = s.replace(/<ul\b[^>]*>([\s\S]*?)<\/ul>/gi, (_m, inner: string) => {
    const items = inner.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_li, body: string) => {
      return `- ${body.trim().replace(/\n+/g, " ")}\n`;
    });
    return `\n${items}\n`;
  });

  // Blockquotes
  s = s.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, inner: string) => {
    const lines = inner
      .replace(/<\/?p\b[^>]*>/gi, "\n")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => `> ${l}`)
      .join("\n");
    return `\n${lines}\n`;
  });

  // Links (block unsafe protocols)
  s = s.replace(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi, (_m, dHref: string, sHref: string, label: string) => {
    const href = decodeBasicHtmlEntities((dHref || sHref || "").trim());
    const cleanLabel = label.replace(/<[^>]+>/g, "").trim();
    if (!href || /^(?:javascript|vbscript|data):/i.test(href)) {
      return cleanLabel;
    }
    return `[${cleanLabel || href}](${href})`;
  });

  // Inline formatting
  s = s
    .replace(/<(?:strong|b)\b[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, (_m, inner: string) =>
      inner.trim() ? `**${inner}**` : ""
    )
    .replace(/<(?:em|i)\b[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, (_m, inner: string) =>
      inner.trim() ? `*${inner}*` : ""
    )
    .replace(/<(?:del|s|strike)\b[^>]*>([\s\S]*?)<\/(?:del|s|strike)>/gi, (_m, inner: string) =>
      inner.trim() ? `~~${inner}~~` : ""
    )
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_m, inner: string) =>
      inner ? `\`${inner}\`` : ""
    )
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|tr)>/gi, "\n")
    .replace(/<(?:p|div)\b[^>]*>/gi, "\n")
    .replace(/<hr\s*\/?>/gi, "\n---\n")
    .replace(/<[^>]+>/g, "");

  s = decodeBasicHtmlEntities(s);

  for (let i = 0; i < codePlaceholders.length; i++) {
    s = s.replace(`__CODEX_CODE_BLOCK_${i}__`, codePlaceholders[i]);
  }

  return s
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type InlineFormatAction =
  | "bold"
  | "italic"
  | "code"
  | "strikethrough"
  | "listContinue"
  | "indent"
  | "outdent";

export interface InlineFormatResult {
  handled: boolean;
  nextText: string;
  selectionStart: number;
  selectionEnd: number;
}

function wrapSelection(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  marker: string
): InlineFormatResult {
  const before = text.slice(0, selectionStart);
  const selected = text.slice(selectionStart, selectionEnd);
  const after = text.slice(selectionEnd);
  const mLen = marker.length;

  // Toggle off if already wrapped
  if (
    selectionStart >= mLen &&
    before.endsWith(marker) &&
    after.startsWith(marker)
  ) {
    return {
      handled: true,
      nextText: before.slice(0, -mLen) + selected + after.slice(mLen),
      selectionStart: selectionStart - mLen,
      selectionEnd: selectionEnd - mLen,
    };
  }
  if (
    selected.length >= mLen * 2 &&
    selected.startsWith(marker) &&
    selected.endsWith(marker)
  ) {
    const inner = selected.slice(mLen, -mLen);
    return {
      handled: true,
      nextText: before + inner + after,
      selectionStart,
      selectionEnd: selectionStart + inner.length,
    };
  }

  return {
    handled: true,
    nextText: before + marker + selected + marker + after,
    selectionStart: selectionStart + mLen,
    selectionEnd: selectionEnd + mLen,
  };
}

/**
 * Pure Markdown inline formatting & list-editing helper for the Composer editor:
 * - `bold` (`Ctrl+B`), `italic` (`Ctrl+I`), `code` (`Ctrl+\``), `strikethrough` (`Ctrl+Shift+X`)
 * - `listContinue`: auto-continues `- `, `* `, `+ `, `1. `, `- [ ] ` on newline, or exits empty list item
 * - `indent` / `outdent`: adjusts 2-space indentation on list lines (`Tab` / `Shift+Tab`)
 */
export function applyInlineFormatAction(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  action: InlineFormatAction
): InlineFormatResult {
  if (action === "bold") return wrapSelection(text, selectionStart, selectionEnd, "**");
  if (action === "italic") return wrapSelection(text, selectionStart, selectionEnd, "*");
  if (action === "code") return wrapSelection(text, selectionStart, selectionEnd, "`");
  if (action === "strikethrough") return wrapSelection(text, selectionStart, selectionEnd, "~~");

  const lineStart = text.lastIndexOf("\n", Math.max(0, selectionStart - 1)) + 1;
  const lineEndRaw = text.indexOf("\n", selectionEnd);
  const lineEnd = lineEndRaw < 0 ? text.length : lineEndRaw;
  const currentLine = text.slice(lineStart, lineEnd);

  if (action === "listContinue") {
    if (selectionStart !== selectionEnd) {
      return { handled: false, nextText: text, selectionStart, selectionEnd };
    }
    const lineBeforeCaret = text.slice(lineStart, selectionStart);
    const taskMatch = /^([ \t]*)([-*+])\s+\[([ xX])\]\s*(.*)$/.exec(lineBeforeCaret);
    if (taskMatch) {
      const [, indent, bullet, , content] = taskMatch;
      if (!content.trim() && selectionStart === lineEnd) {
        const nextText = text.slice(0, lineStart) + text.slice(lineEnd);
        return { handled: true, nextText, selectionStart: lineStart, selectionEnd: lineStart };
      }
      const insert = `\n${indent}${bullet} [ ] `;
      const nextText = text.slice(0, selectionStart) + insert + text.slice(selectionEnd);
      const nextPos = selectionStart + insert.length;
      return { handled: true, nextText, selectionStart: nextPos, selectionEnd: nextPos };
    }

    const ulMatch = /^([ \t]*)([-*+])\s+(.*)$/.exec(lineBeforeCaret);
    if (ulMatch) {
      const [, indent, bullet, content] = ulMatch;
      if (!content.trim() && selectionStart === lineEnd) {
        const nextText = text.slice(0, lineStart) + text.slice(lineEnd);
        return { handled: true, nextText, selectionStart: lineStart, selectionEnd: lineStart };
      }
      const insert = `\n${indent}${bullet} `;
      const nextText = text.slice(0, selectionStart) + insert + text.slice(selectionEnd);
      const nextPos = selectionStart + insert.length;
      return { handled: true, nextText, selectionStart: nextPos, selectionEnd: nextPos };
    }

    const olMatch = /^([ \t]*)(\d+)\.\s+(.*)$/.exec(lineBeforeCaret);
    if (olMatch) {
      const [, indent, numStr, content] = olMatch;
      if (!content.trim() && selectionStart === lineEnd) {
        const nextText = text.slice(0, lineStart) + text.slice(lineEnd);
        return { handled: true, nextText, selectionStart: lineStart, selectionEnd: lineStart };
      }
      const nextNum = Number.parseInt(numStr, 10) + 1;
      const insert = `\n${indent}${nextNum}. `;
      const nextText = text.slice(0, selectionStart) + insert + text.slice(selectionEnd);
      const nextPos = selectionStart + insert.length;
      return { handled: true, nextText, selectionStart: nextPos, selectionEnd: nextPos };
    }

    return { handled: false, nextText: text, selectionStart, selectionEnd };
  }

  const isListLine = /^[ \t]*(?:[-*+]\s+|\d+\.\s+)/.test(currentLine);
  if (!isListLine) {
    return { handled: false, nextText: text, selectionStart, selectionEnd };
  }

  if (action === "indent") {
    const nextText = text.slice(0, lineStart) + "  " + text.slice(lineStart);
    return {
      handled: true,
      nextText,
      selectionStart: selectionStart + 2,
      selectionEnd: selectionEnd + 2,
    };
  }

  if (action === "outdent") {
    const removeCount = currentLine.startsWith("  ")
      ? 2
      : currentLine.startsWith("\t") || currentLine.startsWith(" ")
        ? 1
        : 0;
    if (removeCount === 0) {
      return { handled: false, nextText: text, selectionStart, selectionEnd };
    }
    const nextText = text.slice(0, lineStart) + text.slice(lineStart + removeCount);
    return {
      handled: true,
      nextText,
      selectionStart: Math.max(lineStart, selectionStart - removeCount),
      selectionEnd: Math.max(lineStart, selectionEnd - removeCount),
    };
  }

  return { handled: false, nextText: text, selectionStart, selectionEnd };
}
