/**
 * Zero-dependency GFM Markdown recursive block & inline parser aligned with
 * Official Windows Codex App 26.1120.6357.0 (`XpUB`, `Tpzw`, `Rv71`, `nR4O`, `jxg1`).
 *
 * Key Official 26.1120 parity contracts:
 * - Nested unordered / ordered / task lists + `repairOrderedLists`
 * - Nested blockquotes (supports GitHub Alerts `[!NOTE|TIP|IMPORTANT|WARNING|CAUTION]`)
 * - `<details>` / `<details open>` + `<summary>` (ignoring fenced/inline code & HTML comments)
 * - `Rv71` Math: ONLY `\(...\)`, `\[...\]`, `$$...$$`, ```math (NEVER single `$...$`!)
 * - GFM bare `https://` & `codex://` autolinks, balanced-paren URLs, backslash escapes, multi-backtick code
 * - `【path†L1-L7】` file citations (`Tpzw`)
 * - Table cell parser respecting escaped `\|` and pipes inside inline code
 * - Whitelist basic inline HTML (`<br>`, `<b>`, `<del>`, `<em>`, `<i>`, `<kbd>`, `<s>`, `<strong>`, `<sub>`, `<sup>`, `<u>`)
 * - GitHub/Unicode heading slug generation
 * - `jxg1` `#RRGGBB` color swatches in prose & inline code (excluding `PR #123456` / `issue #123456`)
 */

export type MarkdownAlign = "left" | "center" | "right";
export type TableColSize = "sm" | "md" | "lg" | "xl";

export type InlineHtmlTag =
  | "b"
  | "del"
  | "em"
  | "i"
  | "kbd"
  | "s"
  | "strong"
  | "sub"
  | "sup"
  | "u";

export type MarkdownInlineNode =
  | { type: "text"; text: string }
  | { type: "br" }
  | { type: "code"; code: string; precedingText: string }
  | { type: "math"; text: string; raw: string; display: boolean }
  | { type: "strong"; children: MarkdownInlineNode[] }
  | { type: "em"; children: MarkdownInlineNode[] }
  | { type: "del"; children: MarkdownInlineNode[] }
  | { type: "htmlTag"; tag: InlineHtmlTag; children: MarkdownInlineNode[] }
  | { type: "link"; label: string; href: string; children: MarkdownInlineNode[]; isAutolink?: boolean }
  | { type: "image"; alt: string; src: string }
  | { type: "fileCitation"; path: string; line: number; endLine?: number; raw: string }
  | { type: "colorSwatch"; hex: string };

export interface MarkdownListItem {
  checked?: boolean;
  children: MarkdownBlockNode[];
}

export type MarkdownBlockNode =
  | { type: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; slug: string; children: MarkdownInlineNode[] }
  | { type: "paragraph"; raw: string; lines: string[]; children: MarkdownInlineNode[] }
  | { type: "code"; lang: string; code: string; raw: string }
  | { type: "math"; text: string; raw: string; display: true }
  | { type: "hr" }
  | { type: "blockquote"; alertType: string | null; children: MarkdownBlockNode[] }
  | { type: "list"; ordered: boolean; start: number; hasTasks: boolean; items: MarkdownListItem[] }
  | {
      type: "table";
      headers: MarkdownInlineNode[][];
      rows: MarkdownInlineNode[][][];
      alignments: MarkdownAlign[];
      colSizes: TableColSize[];
      rawMarkdown: string;
    }
  | { type: "details"; summary: string; open: boolean; children: MarkdownBlockNode[] };

export interface ParseMarkdownOptions {
  userMessage?: boolean;
  renderMath?: boolean;
  renderHtmlDetails?: boolean;
  allowBasicHtml?: boolean;
}

export interface ParsedBlock {
  kind: "text" | "code";
  lang: string;
  code: string;
}

export interface ParsedFileLinkTarget {
  path: string;
  line?: number;
  endLine?: number;
  lineRangeLabel?: string;
}

export function decodeFilePath(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseFileLinkTarget(rawHref: string): ParsedFileLinkTarget {
  let withoutScheme = rawHref;
  if (rawHref.startsWith("file://")) {
    const stripped = rawHref.replace(/^file:\/\//i, "");
    // Windows drive file:///D:/foo -> D:/foo ; POSIX file:///Users/a -> /Users/a
    if (/^\/[a-zA-Z]:[\\/]/.test(stripped)) {
      withoutScheme = stripped.slice(1);
    } else if (/^localhost\//i.test(stripped)) {
      const rest = stripped.slice("localhost".length);
      withoutScheme = /^\/[a-zA-Z]:[\\/]/.test(rest) ? rest.slice(1) : rest;
    } else {
      withoutScheme = stripped;
    }
  }

  // Match #L12-L34, #L12-34, #L12C4, #L12
  const hashMatch = withoutScheme.match(/^(.*?)#L(\d+)(?:C\d+)?(?:-L?(\d+)(?:C\d+)?)?$/i);
  if (hashMatch) {
    const path = decodeFilePath(hashMatch[1]);
    const line = Number.parseInt(hashMatch[2], 10);
    const endLine = hashMatch[3] ? Number.parseInt(hashMatch[3], 10) : undefined;
    const lineRangeLabel =
      endLine && endLine !== line ? `(lines ${line}-${endLine})` : `(line ${line})`;
    return { path, line, endLine, lineRangeLabel };
  }

  // Match trailing :12-34 or :12:4 or :12 (avoid stripping Windows drive C:\...)
  const colonMatch = withoutScheme.match(/^(.+?):(\d+)(?::\d+|-(\d+))?$/);
  if (colonMatch && !/^[a-zA-Z]$/.test(colonMatch[1])) {
    const path = decodeFilePath(colonMatch[1]);
    const line = Number.parseInt(colonMatch[2], 10);
    const endLine = colonMatch[3] ? Number.parseInt(colonMatch[3], 10) : undefined;
    const lineRangeLabel =
      endLine && endLine !== line ? `(lines ${line}-${endLine})` : `(line ${line})`;
    return { path, line, endLine, lineRangeLabel };
  }

  return { path: decodeFilePath(withoutScheme) };
}

export function splitMarkdownBlocks(raw: string): ParsedBlock[] {
  const blocks: ParsedBlock[] = [];
  let text: string[] = [];
  let code: string[] = [];
  let fence: { marker: string; length: number; indent: number; lang: string } | null = null;
  const flushText = () => {
    if (text.length) blocks.push({ kind: "text", lang: "", code: text.join("\n") });
    text = [];
  };
  for (const line of raw.split(/\r?\n/)) {
    if (fence) {
      if (new RegExp(`^ {0,3}${fence.marker}{${fence.length},}[ \\t]*$`).test(line)) {
        blocks.push({ kind: "code", lang: fence.lang, code: code.join("\n") });
        fence = null;
        code = [];
      } else {
        code.push(line.replace(new RegExp(`^ {0,${fence.indent}}`), ""));
      }
      continue;
    }
    const opening = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(line);
    if (opening && !(opening[2][0] === "`" && opening[3].includes("`"))) {
      flushText();
      fence = {
        marker: opening[2][0],
        length: opening[2].length,
        indent: opening[1].length,
        lang: opening[3].trim().split(/\s+/)[0].toLowerCase() || "text",
      };
    } else {
      text.push(line);
    }
  }
  if (fence) blocks.push({ kind: "code", lang: fence.lang, code: code.join("\n") });
  flushText();
  return blocks;
}

export function slugifyHeading(text: string): string {
  const cleaned = text
    .toLowerCase()
    .trim()
    .replace(/[`*_~[\]()]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || "section";
}

// Official `jxg1` hex color detection rules (49792 @5563718)
const HEX_PROSE_RE = /(^|\s)(#[\da-fA-F]{6})(?!\w)/g;
const ISSUE_PR_BEFORE_RE = /\b(?:issue|pr)\W*$/i;
const PR_CONTEXT_RE = /\bprs?\b/i;
const ALL_DIGITS_HEX_RE = /^#\d{6}$/;

export function findProseHexColorSwatches(
  text: string,
  precedingText = ""
): Array<{ hex: string; index: number }> {
  if (!text.includes("#")) return [];
  const results: Array<{ hex: string; index: number }> = [];
  HEX_PROSE_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = HEX_PROSE_RE.exec(text)) !== null) {
    const start = match.index + match[1].length;
    const hex = match[2];
    const before = `${precedingText}${text.slice(0, start)}`;
    if (before.length > 0 && !/\s$/.test(before)) continue;
    if (ISSUE_PR_BEFORE_RE.test(before)) continue;
    if (PR_CONTEXT_RE.test(before) && ALL_DIGITS_HEX_RE.test(hex)) continue;
    results.push({ hex, index: start });
  }
  return results;
}

/**
 * State-machine table row cell splitter that respects escaped `\|` and pipes inside backticks.
 */
export function parseTableCells(row: string): string[] {
  const trimmed = row.trim();
  let start = 0;
  let end = trimmed.length;
  if (trimmed.startsWith("|")) start = 1;
  if (end > start && trimmed[end - 1] === "|") {
    // Only strip trailing pipe if it is not escaped
    let backslashes = 0;
    for (let k = end - 2; k >= start && trimmed[k] === "\\"; k--) backslashes++;
    if (backslashes % 2 === 0) end -= 1;
  }

  const cells: string[] = [];
  let current = "";
  let inBackticks = 0;

  for (let i = start; i < end; i++) {
    const ch = trimmed[i];
    if (ch === "\\" && i + 1 < end && trimmed[i + 1] === "|") {
      current += "|";
      i++;
      continue;
    }
    if (ch === "`") {
      let ticks = 1;
      while (i + ticks < end && trimmed[i + ticks] === "`") ticks++;
      if (inBackticks === 0) inBackticks = ticks;
      else if (inBackticks === ticks) inBackticks = 0;
      current += trimmed.slice(i, i + ticks);
      i += ticks - 1;
      continue;
    }
    if (ch === "|" && inBackticks === 0) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

export function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|") && !trimmed.includes("-")) return false;
  const cells = parseTableCells(trimmed);
  if (cells.length === 0) return false;
  return cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function measureInlineTextLength(nodes: MarkdownInlineNode[]): number {
  let len = 0;
  for (const node of nodes) {
    switch (node.type) {
      case "text":
        len += node.text.length;
        break;
      case "code":
        len += node.code.length;
        break;
      case "math":
        len += node.text.length;
        break;
      case "fileCitation":
        len += node.path.length + 12;
        break;
      case "image":
        len += node.alt.length;
        break;
      case "link":
      case "strong":
      case "em":
      case "del":
      case "htmlTag":
        len += measureInlineTextLength(node.children);
        break;
      default:
        break;
    }
  }
  return len;
}

const BASIC_HTML_TAGS = new Set<InlineHtmlTag>([
  "b", "del", "em", "i", "kbd", "s", "strong", "sub", "sup", "u",
]);

function readBalancedParenUrl(text: string, openParenIdx: number): { url: string; endIdx: number } | null {
  if (text[openParenIdx] !== "(") return null;
  let depth = 1;
  let i = openParenIdx + 1;
  while (i < text.length && depth > 0) {
    const ch = text[i];
    if (ch === "\\" && i + 1 < text.length) {
      i += 2;
      continue;
    }
    if (ch === "\n") return null;
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    i++;
  }
  if (depth !== 0) return null;
  const inner = text.slice(openParenIdx + 1, i - 1).trim();
  // Strip optional angle brackets <url> and optional title "..."
  let url = inner;
  if (url.startsWith("<") && url.includes(">")) {
    url = url.slice(1, url.indexOf(">"));
  } else {
    const titleSplit = /^(\S+)\s+["'][^"']*["']$/.exec(url);
    if (titleSplit) url = titleSplit[1];
  }
  return { url, endIdx: i };
}

function findMatchingBracket(text: string, openBracketIdx: number): number {
  if (text[openBracketIdx] !== "[") return -1;
  let depth = 1;
  let i = openBracketIdx + 1;
  while (i < text.length && depth > 0) {
    const ch = text[i];
    if (ch === "\\" && i + 1 < text.length) {
      i += 2;
      continue;
    }
    if (ch === "\n") return -1;
    if (ch === "[") depth++;
    else if (ch === "]") depth--;
    i++;
  }
  return depth === 0 ? i - 1 : -1;
}

/**
 * Parse Official `Tpzw` file citation: `【path†L10】` or `【path†L10-L20】`.
 */
function matchFileCitation(text: string, idx: number): {
  path: string;
  line: number;
  endLine?: number;
  raw: string;
  endIdx: number;
} | null {
  if (text[idx] !== "【") return null;
  const dagger = text.indexOf("†L", idx + 1);
  if (dagger < 0) return null;
  const close = text.indexOf("】", dagger + 2);
  if (close < 0) return null;
  const rawPath = text.slice(idx + 1, dagger).trim();
  if (!rawPath || rawPath.includes("\n")) return null;
  const rangePart = text.slice(dagger + 2, close);
  const rangeMatch = /^(\d+)(?:-L?(\d+))?$/.exec(rangePart);
  if (!rangeMatch) return null;
  const line = Number.parseInt(rangeMatch[1], 10);
  const endLine = rangeMatch[2] ? Number.parseInt(rangeMatch[2], 10) : undefined;
  return {
    path: decodeFilePath(rawPath),
    line,
    endLine,
    raw: text.slice(idx, close + 1),
    endIdx: close + 1,
  };
}

/**
 * Official `Rv71` inline math matcher: ONLY `\(...\)`, `\[...\]`, `$$...$$` (NEVER single `$`).
 */
function matchInlineMath(text: string, idx: number): { text: string; raw: string; endIdx: number } | null {
  let open = "";
  let close = "";
  if (text.startsWith("\\(", idx)) {
    open = "\\(";
    close = "\\)";
  } else if (text.startsWith("\\[", idx)) {
    open = "\\[";
    close = "\\]";
  } else if (text.startsWith("$$", idx)) {
    let k = idx;
    while (text[k] === "$") k++;
    open = text.slice(idx, k);
    close = open;
  } else {
    return null;
  }

  let end = -1;
  if (open.startsWith("$")) {
    let search = idx + open.length;
    while (search < text.length) {
      const next = text.indexOf("$", search);
      if (next < 0) break;
      let runEnd = next;
      while (text[runEnd] === "$") runEnd++;
      if (runEnd - next === open.length) {
        end = next;
        break;
      }
      search = runEnd;
    }
  } else {
    end = text.indexOf(close, idx + open.length);
  }
  if (end < 0) return null;
  const body = text.slice(idx + open.length, end).trim();
  if (!body) return null;
  return {
    text: body,
    raw: text.slice(idx, end + close.length),
    endIdx: end + close.length,
  };
}

function appendTextWithColorSwatches(
  out: MarkdownInlineNode[],
  chunk: string,
  precedingText: string,
  enableColorSwatches: boolean
): void {
  if (!chunk) return;
  if (!enableColorSwatches || !chunk.includes("#")) {
    const prev = out[out.length - 1];
    if (prev && prev.type === "text") prev.text += chunk;
    else out.push({ type: "text", text: chunk });
    return;
  }
  const matches = findProseHexColorSwatches(chunk, precedingText);
  if (matches.length === 0) {
    const prev = out[out.length - 1];
    if (prev && prev.type === "text") prev.text += chunk;
    else out.push({ type: "text", text: chunk });
    return;
  }
  let cursor = 0;
  for (const m of matches) {
    if (m.index > cursor) {
      out.push({ type: "text", text: chunk.slice(cursor, m.index) });
    }
    out.push({ type: "text", text: m.hex });
    out.push({ type: "colorSwatch", hex: m.hex });
    cursor = m.index + m.hex.length;
  }
  if (cursor < chunk.length) {
    out.push({ type: "text", text: chunk.slice(cursor) });
  }
}

export function parseInlineMarkdown(
  text: string,
  options: {
    userMessage?: boolean;
    renderMath?: boolean;
    allowBasicHtml?: boolean;
    inLink?: boolean;
  } = {}
): MarkdownInlineNode[] {
  const {
    userMessage = false,
    renderMath = !userMessage,
    allowBasicHtml = !userMessage,
    inLink = false,
  } = options;
  const out: MarkdownInlineNode[] = [];
  let plainStart = 0;
  let i = 0;

  const flushPlain = (end: number) => {
    if (end <= plainStart) return;
    const chunk = text.slice(plainStart, end);
    const preceding = text.slice(Math.max(0, plainStart - 24), plainStart);
    appendTextWithColorSwatches(out, chunk, preceding, !inLink);
  };

  while (i < text.length) {
    const ch = text[i];

    // 1. Backslash escape (but check inline math `\(` / `\[` first!)
    if (ch === "\\") {
      if (renderMath && (text[i + 1] === "(" || text[i + 1] === "[")) {
        const math = matchInlineMath(text, i);
        if (math) {
          flushPlain(i);
          out.push({ type: "math", text: math.text, raw: math.raw, display: false });
          i = math.endIdx;
          plainStart = i;
          continue;
        }
      }
      if (i + 1 < text.length && /[\\`*_{}[\]()#+\-.!~|<>:$]/.test(text[i + 1])) {
        flushPlain(i);
        appendTextWithColorSwatches(out, text[i + 1], text.slice(0, i), false);
        i += 2;
        plainStart = i;
        continue;
      }
    }

    // 2. Inline math $$...$$ (2+ dollars ONLY; never single $)
    if (renderMath && ch === "$" && text[i + 1] === "$") {
      const math = matchInlineMath(text, i);
      if (math) {
        flushPlain(i);
        out.push({ type: "math", text: math.text, raw: math.raw, display: false });
        i = math.endIdx;
        plainStart = i;
        continue;
      }
    }

    // 3. Multi-backtick inline code
    if (ch === "`") {
      let tickCount = 1;
      while (text[i + tickCount] === "`") tickCount++;
      const fence = "`".repeat(tickCount);
      let search = i + tickCount;
      let closeIdx = -1;
      while (search < text.length) {
        const idx = text.indexOf(fence, search);
        if (idx < 0) break;
        const beforeOk = idx === 0 || text[idx - 1] !== "`";
        const afterOk = idx + tickCount >= text.length || text[idx + tickCount] !== "`";
        if (beforeOk && afterOk) {
          closeIdx = idx;
          break;
        }
        search = idx + 1;
      }
      if (closeIdx > i + tickCount) {
        flushPlain(i);
        let code = text.slice(i + tickCount, closeIdx);
        if (code.length >= 2 && code.startsWith(" ") && code.endsWith(" ") && code.trim().length > 0) {
          code = code.slice(1, -1);
        }
        out.push({
          type: "code",
          code,
          precedingText: text.slice(Math.max(0, i - 24), i),
        });
        i = closeIdx + tickCount;
        plainStart = i;
        continue;
      }
    }

    // 4. Official `Tpzw` file citation `【path†L10-L20】`
    if (ch === "【" && !inLink) {
      const cite = matchFileCitation(text, i);
      if (cite) {
        flushPlain(i);
        out.push({
          type: "fileCitation",
          path: cite.path,
          line: cite.line,
          endLine: cite.endLine,
          raw: cite.raw,
        });
        i = cite.endIdx;
        plainStart = i;
        continue;
      }
    }

    // 5. Image `![alt](url)`
    if (ch === "!" && text[i + 1] === "[") {
      const closeBracket = findMatchingBracket(text, i + 1);
      if (closeBracket > 0 && text[closeBracket + 1] === "(") {
        const parsedUrl = readBalancedParenUrl(text, closeBracket + 1);
        if (parsedUrl) {
          flushPlain(i);
          const alt = text.slice(i + 2, closeBracket);
          if (userMessage) {
            // Preserve Official RC03: user message markdown images render as `!<link>`
            out.push({ type: "text", text: "!" });
            out.push({
              type: "link",
              label: alt || parsedUrl.url,
              href: parsedUrl.url,
              children: parseInlineMarkdown(alt || parsedUrl.url, { ...options, inLink: true }),
            });
          } else {
            out.push({ type: "image", alt, src: parsedUrl.url });
          }
          i = parsedUrl.endIdx;
          plainStart = i;
          continue;
        }
      }
    }

    // 6. Link `[label](url)`
    if (ch === "[" && !inLink) {
      const closeBracket = findMatchingBracket(text, i);
      if (closeBracket > i + 1 && text[closeBracket + 1] === "(") {
        const parsedUrl = readBalancedParenUrl(text, closeBracket + 1);
        if (parsedUrl) {
          flushPlain(i);
          const label = text.slice(i + 1, closeBracket);
          out.push({
            type: "link",
            label,
            href: parsedUrl.url,
            children: parseInlineMarkdown(label, { ...options, inLink: true }),
          });
          i = parsedUrl.endIdx;
          plainStart = i;
          continue;
        }
      }
    }

    // 7. GFM bare autolinks (`https://...`, `http://...`, `codex://...`)
    if (
      !inLink &&
      (ch === "h" || ch === "H" || ch === "c" || ch === "C") &&
      (i === 0 || /[\s([{"'，。！？：；、]/.test(text[i - 1]))
    ) {
      const auto = /^(?:https?:\/\/|codex:\/\/)[^\s<>[\]{}"'，。！？；、]+/i.exec(text.slice(i));
      if (auto) {
        let rawUrl = auto[0];
        // Trim balanced trailing punctuation
        while (rawUrl.length > 0 && /[.,;:!?]/.test(rawUrl[rawUrl.length - 1])) {
          rawUrl = rawUrl.slice(0, -1);
        }
        while (
          rawUrl.endsWith(")") &&
          (rawUrl.match(/\)/g)?.length ?? 0) > (rawUrl.match(/\(/g)?.length ?? 0)
        ) {
          rawUrl = rawUrl.slice(0, -1);
        }
        if (rawUrl.length > 8) {
          flushPlain(i);
          out.push({
            type: "link",
            label: rawUrl,
            href: rawUrl,
            children: [{ type: "text", text: rawUrl }],
            isAutolink: true,
          });
          i += rawUrl.length;
          plainStart = i;
          continue;
        }
      }
    }

    // 8. Basic inline HTML whitelist (`<br>`, `<kbd>`, `<sub>`, `<sup>`, `<b>`, `<i>`, `<u>`, `<em>`, `<strong>`, `<del>`, `<s>`)
    if (ch === "<") {
      const brMatch = /^<br\s*\/?>/i.exec(text.slice(i));
      if (brMatch) {
        flushPlain(i);
        out.push({ type: "br" });
        i += brMatch[0].length;
        plainStart = i;
        continue;
      }
      if (allowBasicHtml) {
        const openTag = /^<([a-z]+)>/i.exec(text.slice(i));
        const tag = openTag?.[1]?.toLowerCase() as InlineHtmlTag | undefined;
        if (openTag && tag && BASIC_HTML_TAGS.has(tag)) {
          const closeSeq = `</${tag}>`;
          const closeIdx = text.toLowerCase().indexOf(closeSeq, i + openTag[0].length);
          if (closeIdx > i + openTag[0].length) {
            flushPlain(i);
            const inner = text.slice(i + openTag[0].length, closeIdx);
            out.push({
              type: "htmlTag",
              tag,
              children: parseInlineMarkdown(inner, options),
            });
            i = closeIdx + closeSeq.length;
            plainStart = i;
            continue;
          }
        }
      }
    }

    // 9. Emphasis & Strikethrough (`***`, `**`, `~~`, `*`, `_`)
    if (ch === "*" && text.startsWith("***", i)) {
      const end = text.indexOf("***", i + 3);
      if (end > i + 3 && !/\s/.test(text[i + 3])) {
        flushPlain(i);
        out.push({
          type: "strong",
          children: [{ type: "em", children: parseInlineMarkdown(text.slice(i + 3, end), options) }],
        });
        i = end + 3;
        plainStart = i;
        continue;
      }
    }
    if (ch === "*" && text.startsWith("**", i)) {
      const end = text.indexOf("**", i + 2);
      if (end > i + 2 && !/\s/.test(text[i + 2])) {
        flushPlain(i);
        out.push({ type: "strong", children: parseInlineMarkdown(text.slice(i + 2, end), options) });
        i = end + 2;
        plainStart = i;
        continue;
      }
    }
    if (ch === "~" && text.startsWith("~~", i)) {
      const end = text.indexOf("~~", i + 2);
      if (end > i + 2) {
        flushPlain(i);
        out.push({ type: "del", children: parseInlineMarkdown(text.slice(i + 2, end), options) });
        i = end + 2;
        plainStart = i;
        continue;
      }
    }
    if (ch === "*" && text[i + 1] !== "*" && text[i + 1] && !/\s/.test(text[i + 1])) {
      let end = i + 1;
      while (end < text.length) {
        if (text[end] === "\\" && end + 1 < text.length) { end += 2; continue; }
        if (text[end] === "*" && text[end - 1] !== "*" && text[end + 1] !== "*" && !/\s/.test(text[end - 1])) {
          break;
        }
        end++;
      }
      if (end < text.length && end > i + 1) {
        flushPlain(i);
        out.push({ type: "em", children: parseInlineMarkdown(text.slice(i + 1, end), options) });
        i = end + 1;
        plainStart = i;
        continue;
      }
    }
    if (
      ch === "_" &&
      (i === 0 || !/\w/.test(text[i - 1])) &&
      text[i + 1] &&
      !/\s/.test(text[i + 1]) &&
      text[i + 1] !== "_"
    ) {
      let end = i + 1;
      while (end < text.length) {
        if (text[end] === "\\" && end + 1 < text.length) { end += 2; continue; }
        if (
          text[end] === "_" &&
          text[end - 1] !== "_" &&
          !/\s/.test(text[end - 1]) &&
          (end + 1 >= text.length || !/\w/.test(text[end + 1]))
        ) {
          break;
        }
        end++;
      }
      if (end < text.length && end > i + 1) {
        flushPlain(i);
        out.push({ type: "em", children: parseInlineMarkdown(text.slice(i + 1, end), options) });
        i = end + 1;
        plainStart = i;
        continue;
      }
    }

    i++;
  }

  flushPlain(text.length);
  return out;
}

function measureIndent(line: string): number {
  let indent = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === " ") indent += 1;
    else if (line[i] === "\t") indent += 2;
    else break;
  }
  return indent;
}

function matchListMarker(line: string): {
  indent: number;
  ordered: boolean;
  start: number;
  checked?: boolean;
  content: string;
  contentIndent: number;
} | null {
  const indent = measureIndent(line);
  const rest = line.replace(/^[ \t]+/, "");
  const task = /^[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(rest);
  if (task) {
    return {
      indent,
      ordered: false,
      start: 1,
      checked: task[1].toLowerCase() === "x",
      content: task[2],
      contentIndent: indent + 2,
    };
  }
  const ul = /^[-*+]\s+(.+)$/.exec(rest);
  if (ul) {
    return {
      indent,
      ordered: false,
      start: 1,
      content: ul[1],
      contentIndent: indent + 2,
    };
  }
  const ol = /^(\d+)\.\s+(.+)$/.exec(rest);
  if (ol) {
    return {
      indent,
      ordered: true,
      start: Number.parseInt(ol[1], 10),
      content: ol[2],
      contentIndent: indent + ol[1].length + 2,
    };
  }
  return null;
}

function matchMathFenceOpen(line: string): string | null {
  const m = /^ {0,3}(\\\[|\${2,})(.*)$/.exec(line);
  if (!m) return null;
  const [, open, trailing] = m;
  if (trailing.includes(open === "\\[" ? "]" : "$")) return null;
  return open === "\\[" ? "\\]" : open;
}

function isMathFenceClose(expectedClose: string, line: string): boolean {
  const m = /^ {0,3}(\\\]|\${2,})[ \t]*$/.exec(line);
  if (!m) return false;
  const token = m[1];
  return expectedClose === "\\]"
    ? token === "\\]"
    : token.startsWith("$") && token.length >= expectedClose.length;
}

function stripTagsPlain(html: string): string {
  return html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

/**
 * Official `XpUB` `repairOrderedLists`: merges adjacent ordered list blocks separated by
 * a top-level unordered sublist into nested children of the preceding ordered item.
 */
function repairOrderedLists(blocks: MarkdownBlockNode[]): MarkdownBlockNode[] {
  const out = [...blocks];
  let idx = 0;
  while (idx + 1 < out.length) {
    const curr = out[idx];
    const next = out[idx + 1];
    if (curr.type === "list" && curr.ordered && next.type === "list" && !next.ordered) {
      const after = out[idx + 2];
      const nextIsOrdered = after?.type === "list" && after.ordered;
      const lastItem = curr.items[curr.items.length - 1];
      const lastPara = lastItem?.children[0];
      const endsWithColon =
        lastPara?.type === "paragraph" && lastPara.raw.trim().endsWith(":");
      if (lastItem && (nextIsOrdered || next.items.length >= 2 || endsWithColon)) {
        lastItem.children.push(next);
        if (nextIsOrdered && after.type === "list") {
          curr.items.push(...after.items);
          out.splice(idx + 1, 2);
        } else {
          out.splice(idx + 1, 1);
        }
        continue;
      }
    }
    idx++;
  }
  for (const block of out) {
    if (block.type === "list") {
      for (const item of block.items) {
        item.children = repairOrderedLists(item.children);
      }
    } else if (block.type === "blockquote" || block.type === "details") {
      block.children = repairOrderedLists(block.children);
    }
  }
  return out;
}

function parseLinesToBlocks(
  lines: string[],
  options: ParseMarkdownOptions,
  slugCounts: Map<string, number>
): MarkdownBlockNode[] {
  const blocks: MarkdownBlockNode[] = [];
  const userMessage = Boolean(options.userMessage);
  const renderMath = options.renderMath ?? !userMessage;
  const renderHtmlDetails = options.renderHtmlDetails ?? !userMessage;
  const inlineOpts = {
    userMessage,
    renderMath,
    allowBasicHtml: options.allowBasicHtml ?? !userMessage,
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // 1. Fenced code block (or ```math)
    const fenceOpen = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(line);
    if (fenceOpen && !(fenceOpen[2][0] === "`" && fenceOpen[3].includes("`"))) {
      const indent = fenceOpen[1].length;
      const marker = fenceOpen[2][0];
      const length = fenceOpen[2].length;
      const lang = fenceOpen[3].trim().split(/\s+/)[0].toLowerCase() || "text";
      const codeLines: string[] = [];
      const rawLines: string[] = [line];
      const closeRe = new RegExp(`^ {0,3}${marker}{${length},}[ \\t]*$`);
      const stripIndentRe = new RegExp(`^ {0,${indent}}`);
      i++;
      while (i < lines.length) {
        rawLines.push(lines[i]);
        if (closeRe.test(lines[i])) {
          i++;
          break;
        }
        codeLines.push(lines[i].replace(stripIndentRe, ""));
        i++;
      }
      const code = codeLines.join("\n");
      if (renderMath && lang === "math") {
        blocks.push({ type: "math", display: true, text: code.trim(), raw: rawLines.join("\n") });
      } else {
        blocks.push({ type: "code", lang, code, raw: rawLines.join("\n") });
      }
      continue;
    }

    // 2. Standalone block math (`$$` or `\[` on its own line, Official `Rv71`)
    if (renderMath) {
      const mathClose = matchMathFenceOpen(line);
      if (mathClose) {
        const openIndent = line.length - line.trimStart().length;
        const bodyLines: string[] = [];
        const rawLines: string[] = [line];
        let j = i + 1;
        let closed = false;
        while (j < lines.length) {
          rawLines.push(lines[j]);
          if (isMathFenceClose(mathClose, lines[j])) {
            closed = true;
            j++;
            break;
          }
          bodyLines.push(
            openIndent > 0 ? lines[j].replace(new RegExp(`^ {0,${openIndent}}`), "") : lines[j]
          );
          j++;
        }
        if (closed || bodyLines.length > 0) {
          blocks.push({
            type: "math",
            display: true,
            text: bodyLines.join("\n").trim(),
            raw: rawLines.join("\n"),
          });
          i = j;
          continue;
        }
      }
      // Single-line display math `$$expr$$` or `\[expr\]` occupying the entire line
      const singleDisplay = /^(?:\$\$(.+?)\$\$|\\\[(.+?)\\\])$/.exec(trimmed);
      if (singleDisplay) {
        const expr = (singleDisplay[1] ?? singleDisplay[2] ?? "").trim();
        if (expr) {
          blocks.push({ type: "math", display: true, text: expr, raw: line });
          i++;
          continue;
        }
      }
    }

    // 3. `<details>` / `<details open>` collapsible block (Official `252191::nR4O`)
    if (renderHtmlDetails && /^ {0,3}<details(\s+open)?>/i.test(line)) {
      const detailsLines: string[] = [];
      let j = i;
      let foundClose = false;
      let nestedDetails = false;
      let inFence: { marker: string; len: number } | null = null;
      while (j < lines.length) {
        const l = lines[j];
        detailsLines.push(l);
        if (inFence) {
          if (new RegExp(`^ {0,3}${inFence.marker}{${inFence.len},}[ \\t]*$`).test(l)) {
            inFence = null;
          }
        } else {
          const fo = /^( {0,3})(`{3,}|~{3,})/.exec(l);
          if (fo) inFence = { marker: fo[2][0], len: fo[2].length };
          else {
            if (j > i && /<details(?:\s+open)?>/i.test(l)) {
              nestedDetails = true;
              break;
            }
            if (/<\/details>\s*$/i.test(l)) {
              foundClose = true;
              j++;
              break;
            }
          }
        }
        j++;
      }
      if (foundClose && !nestedDetails) {
        const rawBlock = detailsLines.join("\n");
        const m = /^ {0,3}<details(\s+open)?>([\s\S]*?)<\/details>\s*$/i.exec(rawBlock);
        if (m) {
          const isOpen = Boolean(m[1]);
          const inner = m[2] ?? "";
          const sumMatch = /^\s*<summary>([\s\S]*?)<\/summary>([\s\S]*)$/i.exec(inner);
          if (sumMatch) {
            const summary = stripTagsPlain(sumMatch[1] ?? "");
            const bodyRaw = (sumMatch[2] ?? "").replace(/^(?:[ \t]*\r?\n)+|(?:\r?\n[ \t]*)+$/g, "");
            if (summary.length > 0) {
              blocks.push({
                type: "details",
                summary,
                open: isOpen,
                children: bodyRaw
                  ? parseLinesToBlocks(bodyRaw.split(/\r?\n/), options, slugCounts)
                  : [],
              });
              i = j;
              continue;
            }
          }
        }
      }
    }

    // 4. Table
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const rawTableLines = [lines[i], lines[i + 1]];
      const headerTexts = parseTableCells(trimmed);
      const alignments: MarkdownAlign[] = parseTableCells(lines[i + 1]).map((sep) => {
        if (sep.startsWith(":") && sep.endsWith(":")) return "center";
        if (sep.endsWith(":")) return "right";
        return "left";
      });
      i += 2;
      const bodyRawRows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        rawTableLines.push(lines[i]);
        bodyRawRows.push(parseTableCells(lines[i]));
        i++;
      }
      const headers = headerTexts.map((h) => parseInlineMarkdown(h, inlineOpts));
      const rows = bodyRawRows.map((row) =>
        headers.map((_, cIdx) => parseInlineMarkdown(row[cIdx] ?? "", inlineOpts))
      );
      const colSizes: TableColSize[] = headers.map((h, cIdx) => {
        let maxLen = measureInlineTextLength(h);
        for (const row of rows) {
          if (maxLen > 160) break;
          maxLen = Math.max(maxLen, measureInlineTextLength(row[cIdx] ?? []));
        }
        return maxLen <= 40 ? "sm" : maxLen <= 100 ? "md" : maxLen <= 160 ? "lg" : "xl";
      });
      blocks.push({
        type: "table",
        headers,
        rows,
        alignments,
        colSizes,
        rawMarkdown: rawTableLines.join("\n").trim(),
      });
      continue;
    }

    // 5. Horizontal rule
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    // 6. Blockquote (recursive! supports nested `> >`, lists, code blocks, GitHub Alerts)
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trimStart().replace(/^>[ \t]?/, ""));
        i++;
      }
      let alertType: string | null = null;
      const firstLine = quoteLines[0] ?? "";
      const alertMatch = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i.exec(firstLine);
      let bodyLines = quoteLines;
      if (alertMatch) {
        alertType = alertMatch[1].toLowerCase();
        bodyLines = alertMatch[2] ? [alertMatch[2], ...quoteLines.slice(1)] : quoteLines.slice(1);
      }
      blocks.push({
        type: "blockquote",
        alertType,
        children: parseLinesToBlocks(bodyLines, options, slugCounts),
      });
      continue;
    }

    // 7. Heading `#`..`######`
    const headingMatch = /^(#{1,6})\s+(.+?)\s*#*$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4 | 5 | 6;
      const rawHeading = headingMatch[2];
      const baseSlug = slugifyHeading(rawHeading);
      const count = slugCounts.get(baseSlug) ?? 0;
      slugCounts.set(baseSlug, count + 1);
      const slug = count === 0 ? baseSlug : `${baseSlug}-${count}`;
      blocks.push({
        type: "heading",
        level,
        slug,
        children: parseInlineMarkdown(rawHeading, inlineOpts),
      });
      i++;
      continue;
    }

    // 8. Nested Lists (unordered / ordered / task)
    const listStart = matchListMarker(line);
    if (listStart) {
      const baseIndent = listStart.indent;
      const ordered = listStart.ordered;
      const startNum = listStart.start;
      const items: MarkdownListItem[] = [];
      let hasTasks = false;

      while (i < lines.length) {
        const currLine = lines[i];
        const currTrimmed = currLine.trim();
        if (!currTrimmed) {
          // Check if next non-empty line continues this list at same or deeper indent
          let look = i + 1;
          while (look < lines.length && !lines[look].trim()) look++;
          if (look < lines.length) {
            const nextMarker = matchListMarker(lines[look]);
            const nextIndent = measureIndent(lines[look]);
            if (
              (nextMarker && nextMarker.indent === baseIndent && nextMarker.ordered === ordered) ||
              nextIndent > baseIndent
            ) {
              i++;
              continue;
            }
          }
          break;
        }
        const marker = matchListMarker(currLine);
        if (!marker || marker.indent !== baseIndent || marker.ordered !== ordered) {
          break;
        }
        if (typeof marker.checked === "boolean") hasTasks = true;

        const itemLines: string[] = [marker.content];
        const minChildIndent = Math.max(baseIndent + 1, Math.min(marker.contentIndent, baseIndent + 2));
        i++;
        while (i < lines.length) {
          const next = lines[i];
          if (!next.trim()) {
            let look = i + 1;
            while (look < lines.length && !lines[look].trim()) look++;
            if (look < lines.length && measureIndent(lines[look]) >= minChildIndent) {
              itemLines.push("");
              i++;
              continue;
            }
            break;
          }
          const nextIndent = measureIndent(next);
          if (nextIndent >= minChildIndent) {
            // Strip up to `minChildIndent` columns of leading indentation cleanly
            let stripped = next;
            let removed = 0;
            while (removed < minChildIndent && stripped.length > 0) {
              if (stripped[0] === " ") { stripped = stripped.slice(1); removed += 1; }
              else if (stripped[0] === "\t") { stripped = stripped.slice(1); removed += 2; }
              else break;
            }
            itemLines.push(stripped);
            i++;
            continue;
          }
          break;
        }

        const childBlocks = parseLinesToBlocks(itemLines, options, slugCounts);
        items.push({
          checked: marker.checked,
          children: childBlocks,
        });
      }

      blocks.push({
        type: "list",
        ordered,
        start: startNum,
        hasTasks,
        items,
      });
      continue;
    }

    // 9. Paragraph (merge soft lines until blank line or block boundary)
    const paraLines: string[] = [line];
    i++;
    while (i < lines.length) {
      const next = lines[i];
      const nextTrimmed = next.trim();
      if (!nextTrimmed) break;
      if (/^( {0,3})(`{3,}|~{3,})/.test(next)) break;
      if (/^(?:#{1,6}\s|>|(?:-{3,}|\*{3,}|_{3,})$)/.test(nextTrimmed)) break;
      if (matchListMarker(next)) break;
      if (renderMath && (matchMathFenceOpen(next) || /^(?:\$\$.+?\$\$|\\\[.+?\\\])$/.test(nextTrimmed))) break;
      if (renderHtmlDetails && /^ {0,3}<details(\s+open)?>/i.test(next)) break;
      if (nextTrimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) break;
      paraLines.push(next);
      i++;
    }

    const rawPara = paraLines.join("\n");
    if (userMessage) {
      // Preserve literal newlines for `variant === "user-message"` (`white-space: pre-wrap`)
      blocks.push({
        type: "paragraph",
        raw: rawPara,
        lines: paraLines,
        children: parseInlineMarkdown(rawPara, inlineOpts),
      });
    } else {
      // Official `Tpzw` `breaks: true`: single line breaks inside paragraphs become `<br />`
      const children: MarkdownInlineNode[] = [];
      paraLines.forEach((pLine, idx) => {
        if (idx > 0) children.push({ type: "br" });
        children.push(...parseInlineMarkdown(pLine, inlineOpts));
      });
      blocks.push({
        type: "paragraph",
        raw: rawPara,
        lines: paraLines,
        children,
      });
    }
  }

  return blocks;
}

/**
 * Parse a Markdown document into an AST aligned with Official Codex App 26.1120.6357.0.
 */
export function parseMarkdownDocument(
  raw: string,
  options: ParseMarkdownOptions = {}
): MarkdownBlockNode[] {
  const normalized = options.userMessage
    ? (raw || "").replaceAll("](codex-text-link://", "](")
    : raw || "";
  if (!normalized) return [];
  const slugCounts = new Map<string, number>();
  const blocks = parseLinesToBlocks(normalized.split(/\r?\n/), options, slugCounts);
  return repairOrderedLists(blocks);
}
