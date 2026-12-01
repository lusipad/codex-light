import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Code2,
  Copy,
  ExternalLink as ExternalLinkIcon,
  Eye,
  Maximize2,
  WrapText,
  X,
} from "lucide-react";
import { copyRichToClipboard, copyTextToClipboard } from "../clipboard";
import { highlightCodeLines } from "../codeSyntaxHighlight";
import { handleMarkdownCopyEvent } from "../markdownCopy";
import {
  type MarkdownBlockNode,
  type MarkdownInlineNode,
  type ParsedBlock,
  type ParsedFileLinkTarget,
  parseFileLinkTarget,
  parseMarkdownDocument,
} from "../markdownParser";
import { compileTexToMathMl } from "../texToMathMl";
import { ImageLightbox } from "./ImageLightbox";
import "./MarkdownView.css";

export type { ParsedFileLinkTarget };
export { parseFileLinkTarget };

export interface MarkdownViewProps {
  content: string;
  variant?: "default" | "user-message";
  /** Retained optional for Phase 1 backward compatibility; Official 26.1120 code blocks do not render a Run button. */
  onRunCommand?: (cmd: string) => void;
  onOpenFile?: (filePath: string, line?: number, endLine?: number) => void;
  onOpenFileExternal?: (filePath: string, line?: number, endLine?: number) => void;
  onRevealInExplorer?: (filePath: string) => void;
  onReadFileContents?: (filePath: string) => Promise<string | null>;
  onOpenExternalUrl?: (url: string) => void;
  remoteContent?: boolean | "no-remote-images";
}

const LANGUAGE_DISPLAY_NAMES: Record<string, string> = {
  ts: "TypeScript",
  typescript: "TypeScript",
  tsx: "TSX",
  js: "JavaScript",
  javascript: "JavaScript",
  jsx: "JSX",
  rs: "Rust",
  rust: "Rust",
  py: "Python",
  python: "Python",
  go: "Go",
  golang: "Go",
  java: "Java",
  kt: "Kotlin",
  kotlin: "Kotlin",
  cs: "C#",
  csharp: "C#",
  cpp: "C++",
  cxx: "C++",
  c: "C",
  swift: "Swift",
  rb: "Ruby",
  ruby: "Ruby",
  php: "PHP",
  sh: "Shell",
  bash: "Bash",
  zsh: "Zsh",
  shell: "Shell",
  ps1: "PowerShell",
  pwsh: "PowerShell",
  powershell: "PowerShell",
  cmd: "Batch",
  bat: "Batch",
  json: "JSON",
  jsonc: "JSONC",
  yaml: "YAML",
  yml: "YAML",
  toml: "TOML",
  xml: "XML",
  svg: "SVG",
  html: "HTML",
  css: "CSS",
  scss: "SCSS",
  less: "Less",
  sql: "SQL",
  graphql: "GraphQL",
  md: "Markdown",
  markdown: "Markdown",
  mermaid: "Mermaid",
  diff: "Diff",
  patch: "Diff",
  dockerfile: "Dockerfile",
  text: "Text",
  txt: "Text",
  plaintext: "Text",
};

export function formatCodeLanguageLabel(lang: string): string {
  const normalized = (lang || "").trim().toLowerCase();
  if (!normalized) return "Text";
  return LANGUAGE_DISPLAY_NAMES[normalized] ?? normalized;
}

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const ISSUE_PR_PREFIX_RE = /\b(?:issue|pr)\W*$/i;
const ALL_DIGIT_HEX6_RE = /^#\d{6}$/;

export function isHexColorCode(value: string): boolean {
  return HEX_COLOR_RE.test(value.trim());
}

function shouldSuppressCodeHexSwatch(code: string, precedingText: string): boolean {
  const trimmed = code.trim();
  if (!ALL_DIGIT_HEX6_RE.test(trimmed)) return false;
  return ISSUE_PR_PREFIX_RE.test(precedingText);
}

export interface FileBadgeSpec {
  kind: string;
  label: string;
}

export function detectFileBadgeKind(filePath: string): FileBadgeSpec {
  const base = filePath.split(/[\\/]/).pop() || "";
  const dotIdx = base.lastIndexOf(".");
  const ext = dotIdx > 0 ? base.slice(dotIdx + 1).toLowerCase() : base.toLowerCase();
  switch (ext) {
    case "ts":
    case "tsx":
    case "mts":
    case "cts":
      return { kind: "ts", label: "TS" };
    case "js":
    case "jsx":
    case "mjs":
    case "cjs":
      return { kind: "js", label: "JS" };
    case "rs":
      return { kind: "rs", label: "RS" };
    case "py":
    case "pyi":
      return { kind: "py", label: "PY" };
    case "json":
    case "jsonc":
    case "jsonl":
      return { kind: "json", label: "{}" };
    case "md":
    case "mdx":
    case "markdown":
      return { kind: "md", label: "MD" };
    case "css":
    case "scss":
    case "less":
      return { kind: "css", label: "#" };
    case "html":
    case "htm":
    case "xml":
    case "svg":
      return { kind: "html", label: "<>" };
    case "sh":
    case "bash":
    case "zsh":
    case "ps1":
    case "bat":
    case "cmd":
      return { kind: "sh", label: "$_" };
    case "yml":
    case "yaml":
    case "toml":
      return { kind: "yml", label: "CFG" };
    default:
      return { kind: "file", label: "F" };
  }
}

export function decodeFilePath(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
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

/**
 * Sanitize an SVG snippet into a safe `data:image/svg+xml` URI for sandboxed `<img>` preview.
 * Strips active content (`<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`,
 * inline `on*` handlers, `javascript:`/`vbscript:`/external `href`, CSS `@import`/`url(...)`).
 */
export function sanitizeSvgForPreview(rawSvg: string): string | null {
  const trimmed = rawSvg.trim();
  if (!/<svg\b/i.test(trimmed) || !/<\/svg\s*>/i.test(trimmed)) return null;

  let clean = trimmed
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<script\b[^>]*\/\s*>/gi, "")
    .replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject\s*>/gi, "")
    .replace(/<foreignObject\b[^>]*\/\s*>/gi, "")
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe\s*>/gi, "")
    .replace(/<object\b[^>]*>[\s\S]*?<\/object\s*>/gi, "")
    .replace(/<embed\b[^>]*\/?>/gi, "")
    .replace(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi, (_m, css: string) => {
      const safeCss = css
        .replace(/@import[^;]*;?/gi, "")
        .replace(/expression\s*\([^)]*\)/gi, "")
        .replace(/url\s*\(\s*["']?(?:javascript:|vbscript:|https?:|\/\/)[^)]*\)/gi, "");
      return `<style>${safeCss}</style>`;
    })
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(
      /\s+(?:xlink:)?href\s*=\s*(?:"\s*(?:javascript:|vbscript:|https?:|\/\/|data:(?!image\/))[^"]*"|'\s*(?:javascript:|vbscript:|https?:|\/\/|data:(?!image\/))[^']*')/gi,
      ""
    );

  // Ensure xmlns is present so WebView2/Chromium renders standalone SVG inside <img>
  clean = clean.replace(/<svg\b([^>]*)>/i, (match, attrs: string) => {
    if (/\bxmlns\s*=/i.test(attrs)) return match;
    return `<svg xmlns="http://www.w3.org/2000/svg"${attrs}>`;
  });

  if (!/<svg\b/i.test(clean)) return null;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(clean)}`;
}

function isSvgPreviewCandidate(lang: string, code: string): boolean {
  const norm = (lang || "").trim().toLowerCase();
  if (norm === "svg") return /<svg\b/i.test(code);
  if (norm === "xml" || norm === "html") {
    return /^\s*(?:<\?xml[\s\S]*?\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg\b/i.test(code);
  }
  return false;
}

function hasUnsafeExternalProtocol(value: string): boolean {
  return /^(?:javascript|vbscript|data):/i.test(value.trim());
}

function hasUnsafeImageProtocol(value: string): boolean {
  return /^(?:javascript|vbscript|data:(?!image\/))/i.test(value.trim());
}

const KNOWN_FILE_EXTENSIONS = new Set([
  "ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs",
  "rs", "py", "pyi", "go", "java", "kt", "kts", "scala",
  "cc", "cpp", "cxx", "hh", "hpp", "hxx", "cs",
  "swift", "mm", "rb", "php", "lua", "zig", "nim", "ex", "exs", "erl", "hs", "ml", "mli", "clj", "cljs", "dart", "groovy", "pl", "pm",
  "sh", "bash", "zsh", "fish", "ps1", "psm1", "psd1", "bat", "cmd",
  "html", "htm", "xhtml", "css", "scss", "sass", "less", "styl",
  "svg", "vue", "svelte", "astro", "mdx", "md", "markdown", "rst", "adoc", "tex",
  "json", "jsonc", "json5", "jsonl", "ndjson",
  "yaml", "yml", "toml", "ini", "cfg", "conf", "properties",
  "xml", "plist", "xsd", "xsl", "csv", "tsv",
  "sql", "graphql", "gql", "proto", "thrift", "avsc", "prisma",
  "txt", "rtf", "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
  "lock", "sum", "mod", "gradle", "cmake", "mk", "nix", "tf", "tfvars", "hcl",
  "dockerfile", "gitignore", "gitattributes", "npmrc", "nvmrc", "editorconfig",
  "wasm", "wat", "map", "snap", "patch", "diff", "pem", "crt",
  "png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "avif", "tiff",
  "mp3", "wav", "ogg", "mp4", "webm", "mov", "zip", "tar", "gz", "tgz", "7z",
]);

const PATH_ONLY_EXTENSIONS = new Set(["c", "h", "m", "r", "log", "env", "key", "out", "bin", "so", "dll", "exe", "dylib"]);

const KNOWN_EXACT_FILENAMES = new Set([
  "Makefile", "Dockerfile", "Jenkinsfile", "Procfile", "Vagrantfile",
  "Gemfile", "Rakefile", "Brewfile", "Justfile", "Taskfile",
  "LICENSE", "README", "CHANGELOG", "CONTRIBUTING", "CODEOWNERS",
  ".env", ".env.local", ".env.development", ".env.production", ".env.test",
  ".gitignore", ".gitattributes", ".gitmodules", ".npmrc", ".nvmrc",
  ".eslintrc", ".prettierrc", ".editorconfig", ".babelrc", ".browserslistrc",
]);

function hasKnownFileEnding(pathValue: string, hasPathSeparator: boolean): boolean {
  const segments = pathValue.split(/[\\/]/);
  const base = segments[segments.length - 1] || "";
  if (!base) return false;
  if (KNOWN_EXACT_FILENAMES.has(base)) return true;
  const dotIdx = base.lastIndexOf(".");
  if (dotIdx <= 0 || dotIdx === base.length - 1) return false;
  const stem = base.slice(0, dotIdx);
  const ext = base.slice(dotIdx + 1).toLowerCase();
  if (/^\d+$/.test(ext)) return false;
  if (KNOWN_FILE_EXTENSIONS.has(ext)) return true;
  if (hasPathSeparator && PATH_ONLY_EXTENSIONS.has(ext)) return true;
  if (!hasPathSeparator && (ext === "c" || ext === "h") && stem.length >= 2 && /^[a-zA-Z0-9_-]+$/.test(stem)) {
    return true;
  }
  return false;
}

function looksLikeFilePath(cleanedPath: string, hasLineSuffix: boolean): boolean {
  if (!cleanedPath || cleanedPath !== cleanedPath.trim() || cleanedPath.length > 512) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(cleanedPath)) return false;
  if (/^(?:mailto|tel|javascript|vbscript|data):/i.test(cleanedPath)) return false;
  if (cleanedPath.startsWith("//")) return false;
  if (/^v?\d+(?:\.\d+)+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/i.test(cleanedPath)) return false;
  if (/[\r\n"'<>|;`$(){}[\]*?!=]/.test(cleanedPath)) return false;
  if (/\s[\\/]|[\\/]\s/.test(cleanedPath)) return false;

  const isWindowsDrive = /^[a-zA-Z]:[\\/].+/.test(cleanedPath);
  const isDotRelative = /^\.\.?[\\/].+/.test(cleanedPath);
  const isUnixAbsolute = /^\/[^/\s].*/.test(cleanedPath);
  const hasSlash = cleanedPath.includes("/") || cleanedPath.includes("\\");

  if (isWindowsDrive) return true;
  if (isDotRelative) return !/\s/.test(cleanedPath) || hasKnownFileEnding(cleanedPath, true);
  if (isUnixAbsolute) return !/\s/.test(cleanedPath) || hasKnownFileEnding(cleanedPath, true);

  if (hasSlash) {
    if (/^\d+(?:[\\/]\d+)+$/.test(cleanedPath)) return false;
    if (/^(?:application|audio|font|image|message|model|multipart|text|video)\/[a-zA-Z0-9.+_-]+$/i.test(cleanedPath)) {
      return false;
    }
    if (cleanedPath.endsWith("/") || cleanedPath.endsWith("\\")) return false;
    if (cleanedPath.includes("\\")) return true;
    if (hasLineSuffix || hasKnownFileEnding(cleanedPath, true)) return true;
    return false;
  }

  if (/\s/.test(cleanedPath)) return false;
  if (KNOWN_EXACT_FILENAMES.has(cleanedPath)) return true;
  return hasKnownFileEnding(cleanedPath, false);
}

function formatFileLinkDisplayLabel(label: string, target: ParsedFileLinkTarget): string {
  if (!target.lineRangeLabel) return label;
  if (/(?:\(lines?\s+\d+|#L\d+|:\d+$)/i.test(label.trim())) return label;
  return `${label} ${target.lineRangeLabel}`;
}

function formatChineseLineRange(line?: number, endLine?: number): string | null {
  if (line == null) return null;
  if (endLine != null && endLine !== line) return `第 ${line}-${endLine} 行`;
  return `第 ${line} 行`;
}

function renderHighlightedCode(code: string, lang: string): React.ReactNode {
  const lines = highlightCodeLines(code, lang);
  return lines.map((tokens, lIdx) => (
    <React.Fragment key={lIdx}>
      {tokens.map((tok, tIdx) =>
        tok.className ? (
          <span key={tIdx} className={tok.className}>
            {tok.text}
          </span>
        ) : (
          <React.Fragment key={tIdx}>{tok.text}</React.Fragment>
        )
      )}
      {lIdx < lines.length - 1 ? "\n" : ""}
    </React.Fragment>
  ));
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inlineNodesToPlain(nodes: MarkdownInlineNode[]): string {
  return nodes
    .map((n) => {
      switch (n.type) {
        case "text":
          return n.text;
        case "br":
          return "\n";
        case "code":
          return n.code;
        case "math":
          return n.raw;
        case "fileCitation":
          return n.raw;
        case "image":
          return n.alt;
        case "colorSwatch":
          return "";
        case "link":
        case "strong":
        case "em":
        case "del":
        case "htmlTag":
          return inlineNodesToPlain(n.children);
        default:
          return "";
      }
    })
    .join("");
}

function buildTableHtml(
  headers: MarkdownInlineNode[][],
  rows: MarkdownInlineNode[][][],
  alignments: Array<"left" | "center" | "right">
): string {
  const ths = headers
    .map((cell, i) => `<th align="${alignments[i] || "left"}">${escapeHtml(inlineNodesToPlain(cell))}</th>`)
    .join("");
  const trs = rows
    .map(
      (row) =>
        `<tr>${headers
          .map((_, cIdx) => `<td align="${alignments[cIdx] || "left"}">${escapeHtml(inlineNodesToPlain(row[cIdx] ?? []))}</td>`)
          .join("")}</tr>`
    )
    .join("");
  return `<table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`;
}

interface GalleryImageItem {
  src: string;
  alt: string;
}

function collectGalleryImages(
  blocks: MarkdownBlockNode[],
  remoteContent: boolean | "no-remote-images"
): GalleryImageItem[] {
  const items: GalleryImageItem[] = [];
  if (remoteContent === "no-remote-images") return items;

  const visitInlines = (nodes: MarkdownInlineNode[]) => {
    for (const node of nodes) {
      if (node.type === "image") {
        if (!hasUnsafeImageProtocol(node.src) && (!remoteContent || /^https:\/\//i.test(node.src))) {
          items.push({ src: node.src, alt: node.alt });
        }
      } else if (
        node.type === "strong" ||
        node.type === "em" ||
        node.type === "del" ||
        node.type === "htmlTag" ||
        node.type === "link"
      ) {
        visitInlines(node.children);
      }
    }
  };

  const visitBlocks = (list: MarkdownBlockNode[]) => {
    for (const block of list) {
      if (block.type === "paragraph" || block.type === "heading") {
        visitInlines(block.children);
      } else if (block.type === "blockquote" || block.type === "details") {
        visitBlocks(block.children);
      } else if (block.type === "list") {
        for (const item of block.items) visitBlocks(item.children);
      } else if (block.type === "table") {
        for (const h of block.headers) visitInlines(h);
        for (const r of block.rows) {
          for (const c of r) visitInlines(c);
        }
      }
    }
  };

  visitBlocks(blocks);
  return items;
}

interface FileContextMenuState {
  x: number;
  y: number;
  path: string;
  line?: number;
  endLine?: number;
}

interface RenderContext {
  userMessage: boolean;
  remoteContent: boolean | "no-remote-images";
  onOpenFile?: (filePath: string, line?: number, endLine?: number) => void;
  onOpenFileExternal?: (filePath: string, line?: number, endLine?: number) => void;
  onOpenExternalUrl?: (url: string) => void;
  onOpenFileContextMenu: (
    event: React.MouseEvent,
    path: string,
    line?: number,
    endLine?: number
  ) => void;
  onAnchorNavigate: (event: React.MouseEvent<HTMLAnchorElement>, href: string) => void;
  galleryImages: GalleryImageItem[];
  imageIndexCursor: { current: number };
  onOpenImageLightbox: (index: number) => void;
  onOpenSvgLightbox: (src: string, title: string) => void;
  copiedBlocks: Record<string, boolean>;
  copyingBlocks: Record<string, boolean>;
  wrappedBlocks: Record<string, boolean>;
  svgPreviewBlocks: Record<string, boolean>;
  onCopyCode: (code: string, key: string) => void;
  onToggleWrap: (key: string) => void;
  onToggleSvgPreview: (key: string) => void;
}

const ExternalLink: React.FC<{
  href: string;
  userMessage: boolean;
  onOpenExternalUrl?: (url: string) => void;
  children: React.ReactNode;
}> = ({ href, userMessage, onOpenExternalUrl, children }) => {
  const [hoverPos, setHoverPos] = useState<{ left: number; top: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const clearHide = () => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  const scheduleHide = () => {
    clearHide();
    hideTimerRef.current = setTimeout(() => setHoverPos(null), 160);
  };

  const handleOpen = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (onOpenExternalUrl) {
      event.preventDefault();
      onOpenExternalUrl(href);
    }
  };

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(href);
    if (!ok) return;
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 1200);
  };

  const hoverPopover =
    !userMessage && hoverPos ? (
      <div
        className="md-external-link-popover"
        data-markdown-copy="exclude"
        style={{ left: hoverPos.left, top: hoverPos.top }}
        onMouseEnter={clearHide}
        onMouseLeave={scheduleHide}
      >
        <span className="md-external-link-url" title={href}>
          {href}
        </span>
        <button
          type="button"
          className="md-external-link-btn"
          aria-label="打开链接"
          title="打开链接"
          onClick={() => {
            if (onOpenExternalUrl) {
              onOpenExternalUrl(href);
            } else if (typeof window !== "undefined") {
              window.open(href, "_blank", "noopener,noreferrer");
            }
            setHoverPos(null);
          }}
        >
          <ExternalLinkIcon size={12} aria-hidden="true" />
          <span>打开链接</span>
        </button>
        <button
          type="button"
          className="md-external-link-btn"
          aria-label={copied ? "已复制" : "复制链接"}
          title="复制链接"
          onClick={() => void handleCopy()}
        >
          {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
          <span>{copied ? "已复制" : "复制链接"}</span>
        </button>
      </div>
    ) : null;

  return (
    <>
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="inline-link"
        onClick={handleOpen}
        onMouseEnter={
          userMessage
            ? undefined
            : (event) => {
                clearHide();
                const rect = event.currentTarget.getBoundingClientRect?.();
                if (!rect) return;
                const maxLeft =
                  typeof window !== "undefined" ? Math.max(8, window.innerWidth - 320) : rect.left;
                setHoverPos({
                  left: Math.min(Math.max(8, rect.left), maxLeft),
                  top: Math.max(8, rect.bottom + 6),
                });
              }
        }
        onMouseLeave={userMessage ? undefined : scheduleHide}
      >
        {children}
      </a>
      {hoverPopover && typeof document !== "undefined" && document.body
        ? createPortal(hoverPopover, document.body)
        : hoverPopover}
    </>
  );
};

const MarkdownInlineImage: React.FC<{
  src: string;
  alt: string;
  galleryIndex: number;
  onOpenLightbox: (index: number) => void;
}> = ({ src, alt, galleryIndex, onOpenLightbox }) => {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">("loading");

  useEffect(() => {
    setStatus("loading");
  }, [src]);

  if (status === "error") {
    return (
      <span className="md-inline-image-error" role="status">
        图片不可用
      </span>
    );
  }

  return (
    <span className="md-inline-image-frame" data-image-state={status}>
      <button
        type="button"
        className="md-inline-image-trigger"
        aria-label="打开图片预览"
        title={alt || "打开图片预览"}
        onClick={() => onOpenLightbox(galleryIndex)}
      >
        <img
          src={src}
          alt={alt}
          className="md-inline-image"
          loading="lazy"
          onLoad={() => setStatus("loaded")}
          onError={() => setStatus("error")}
        />
      </button>
      {status === "loading" && (
        <span className="md-inline-image-loading" data-markdown-copy="exclude" aria-hidden="true">
          图像加载中
        </span>
      )}
    </span>
  );
};

const MarkdownTableBlock: React.FC<{
  block: Extract<MarkdownBlockNode, { type: "table" }>;
  renderInlines: (nodes: MarkdownInlineNode[], keyPrefix: string) => React.ReactNode[];
}> = ({ block, renderInlines }) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [fadeLeft, setFadeLeft] = useState(false);
  const [fadeRight, setFadeRight] = useState(false);
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const updateFade = () => {
      const overflow = el.scrollWidth > el.clientWidth + 1;
      setFadeLeft(overflow && el.scrollLeft > 2);
      setFadeRight(overflow && el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    };
    updateFade();
    el.addEventListener("scroll", updateFade, { passive: true });
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateFade) : null;
    observer?.observe(el);
    return () => {
      el.removeEventListener("scroll", updateFade);
      observer?.disconnect();
    };
  }, [block]);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setExpanded(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  const handleCopyTable = async () => {
    const htmlText = buildTableHtml(block.headers, block.rows, block.alignments);
    const ok = await copyRichToClipboard({ plainText: block.rawMarkdown, htmlText });
    if (!ok) return;
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 1500);
  };

  const renderTableElement = (keyScope: string) => (
    <table className="md-table">
      <caption className="sr-only">Markdown 数据表</caption>
      <thead>
        <tr>
          {block.headers.map((h, hIdx) => (
            <th
              scope="col"
              key={hIdx}
              data-col-size={block.colSizes[hIdx] || "sm"}
              style={{ textAlign: block.alignments[hIdx] || "left" }}
            >
              {renderInlines(h, `${keyScope}-th-${hIdx}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {block.rows.map((row, rIdx) => (
          <tr key={rIdx}>
            {block.headers.map((_, cIdx) => (
              <td
                key={cIdx}
                data-col-size={block.colSizes[cIdx] || "sm"}
                style={{ textAlign: block.alignments[cIdx] || "left" }}
              >
                {renderInlines(row[cIdx] ?? [], `${keyScope}-td-${rIdx}-${cIdx}`)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );

  const previewModal = expanded ? (
    <div
      className="md-table-modal-backdrop"
      data-markdown-copy="exclude"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) setExpanded(false);
      }}
    >
      <div
        className="md-table-modal"
        role="dialog"
        aria-modal="true"
        aria-label="表格预览"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="md-table-modal-header">
          <span className="md-table-modal-title">表格预览</span>
          <div className="md-table-modal-actions">
            <button
              type="button"
              className="code-action-btn"
              aria-label={copied ? "已复制" : "复制表格"}
              title="复制表格"
              onClick={() => void handleCopyTable()}
            >
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="code-action-btn"
              aria-label="关闭表格预览"
              title="关闭表格预览"
              onClick={() => setExpanded(false)}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="md-table-modal-body" aria-label="可滚动表格" tabIndex={0}>
          {renderTableElement("modal")}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className="md-table-block">
      <div className="md-table-toolbar" data-markdown-copy="exclude">
        <button
          type="button"
          className="md-table-tool-btn"
          data-table-action="copy"
          aria-label={copied ? "已复制" : "复制表格"}
          title="复制表格"
          onClick={(event) => {
            event.stopPropagation();
            void handleCopyTable();
          }}
        >
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="md-table-tool-btn"
          data-table-action="expand"
          aria-label="展开表格"
          title="展开表格"
          onClick={(event) => {
            event.stopPropagation();
            setExpanded(true);
          }}
        >
          <Maximize2 size={13} aria-hidden="true" />
        </button>
      </div>
      <div
        ref={scrollRef}
        className="md-table-wrapper"
        aria-label="可滚动表格"
        tabIndex={0}
        data-fade-left={fadeLeft ? "true" : undefined}
        data-fade-right={fadeRight ? "true" : undefined}
      >
        {renderTableElement("inline")}
      </div>
      {previewModal && typeof document !== "undefined" && document.body
        ? createPortal(previewModal, document.body)
        : previewModal}
    </div>
  );
};

function renderInlineNodes(
  nodes: MarkdownInlineNode[],
  ctx: RenderContext,
  keyPrefix: string
): React.ReactNode[] {
  const handleFileActivate = (
    event: React.MouseEvent | undefined,
    filePath: string,
    line?: number,
    endLine?: number
  ) => {
    if (event && (event.ctrlKey || event.metaKey) && ctx.onOpenFileExternal) {
      ctx.onOpenFileExternal(filePath, line, endLine);
      return;
    }
    ctx.onOpenFile?.(filePath, line, endLine);
  };

  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (node.type) {
      case "text":
        return <React.Fragment key={key}>{node.text}</React.Fragment>;

      case "br":
        return <br key={key} />;

      case "colorSwatch":
        return (
          <span
            key={key}
            className="md-color-swatch md-color-swatch-prose"
            data-color-swatch={node.hex}
            aria-hidden="true"
            style={{ backgroundColor: node.hex }}
          />
        );

      case "math": {
        const compiled = compileTexToMathMl(node.text, false);
        return (
          <span
            key={key}
            className="md-math-inline"
            data-math-source={node.text}
            data-math-display="false"
          >
            {compiled.ok && compiled.mathMl ? (
              <span
                className="md-math-rendered"
                dangerouslySetInnerHTML={{ __html: compiled.mathMl }}
              />
            ) : (
              <code className="md-math-fallback">{node.raw}</code>
            )}
          </span>
        );
      }

      case "code": {
        const inner = node.code;
        const candidate = inner.startsWith("@") && inner.length > 2 ? inner.slice(1) : inner;
        const parsed = parseFileLinkTarget(candidate);
        const looksLikePath = looksLikeFilePath(parsed.path, parsed.line !== undefined);
        if (looksLikePath && ctx.onOpenFile) {
          const rangeZh = formatChineseLineRange(parsed.line, parsed.endLine);
          const tooltip = rangeZh ? `${parsed.path}（${rangeZh}）` : "点击在右侧文件预览中打开";
          return (
            <button
              key={key}
              type="button"
              className="inline-code clickable-code"
              data-file-path={parsed.path}
              data-file-line={parsed.line ?? undefined}
              data-file-end-line={parsed.endLine ?? undefined}
              onClick={(event) => handleFileActivate(event, parsed.path, parsed.line, parsed.endLine)}
              onContextMenu={(event) =>
                ctx.onOpenFileContextMenu(event, parsed.path, parsed.line, parsed.endLine)
              }
              title={tooltip}
            >
              {inner}
            </button>
          );
        }
        if (isHexColorCode(inner) && !shouldSuppressCodeHexSwatch(inner, node.precedingText)) {
          const hex = inner.trim();
          return (
            <span key={key} className="md-color-token">
              <code className="inline-code">{inner}</code>
              <span
                className="md-color-swatch"
                data-color-swatch={hex}
                aria-hidden="true"
                style={{ backgroundColor: hex }}
              />
            </span>
          );
        }
        return (
          <code key={key} className="inline-code">
            {inner}
          </code>
        );
      }

      case "fileCitation": {
        const badge = detectFileBadgeKind(node.path);
        const baseName = node.path.split(/[\\/]/).pop() || node.path;
        const rangeZh = formatChineseLineRange(node.line, node.endLine) || "";
        const label = `${baseName} ${rangeZh}`.trim();
        if (!ctx.onOpenFile) {
          return (
            <span
              key={key}
              className="md-file-citation-static"
              data-file-path={node.path}
              data-file-line={node.line}
              data-file-end-line={node.endLine}
            >
              <span className="md-file-icon-badge" data-file-badge={badge.kind} aria-hidden="true">
                {badge.label}
              </span>
              <span>{label}</span>
            </span>
          );
        }
        return (
          <button
            key={key}
            type="button"
            className="inline-file-link md-file-citation"
            data-file-path={node.path}
            data-file-line={node.line}
            data-file-end-line={node.endLine}
            data-markdown-copy-text={`${node.path}#L${node.line}${node.endLine ? `-L${node.endLine}` : ""}`}
            title={`${node.path}（${rangeZh}）`}
            onClick={(event) => handleFileActivate(event, node.path, node.line, node.endLine)}
            onContextMenu={(event) =>
              ctx.onOpenFileContextMenu(event, node.path, node.line, node.endLine)
            }
          >
            <span className="md-file-icon-badge" data-file-badge={badge.kind} aria-hidden="true">
              {badge.label}
            </span>
            <span>{label}</span>
          </button>
        );
      }

      case "image": {
        if (ctx.remoteContent === "no-remote-images") {
          return (
            <span key={key} className="md-unsupported-media" title="远程图片">
              {node.alt || "图片"}
            </span>
          );
        }
        if (hasUnsafeImageProtocol(node.src) || (ctx.remoteContent && !/^https:\/\//i.test(node.src))) {
          return (
            <span key={key} className="md-unsupported-media">
              不支持的图片地址
            </span>
          );
        }
        const galleryIdx = ctx.imageIndexCursor.current++;
        return (
          <MarkdownInlineImage
            key={key}
            src={node.src}
            alt={node.alt}
            galleryIndex={galleryIdx}
            onOpenLightbox={ctx.onOpenImageLightbox}
          />
        );
      }

      case "link": {
        const href = node.href;
        if (hasUnsafeExternalProtocol(href) || (ctx.remoteContent && !/^(?:https:\/\/|#)/i.test(href))) {
          return (
            <span key={key} className="md-unsupported-media">
              不支持的链接地址
            </span>
          );
        }
        if (href.startsWith("#")) {
          return (
            <a
              key={key}
              href={href}
              className="inline-link md-anchor-link"
              onClick={(event) => ctx.onAnchorNavigate(event, href)}
            >
              {renderInlineNodes(node.children, ctx, `${key}-a`)}
            </a>
          );
        }
        const isLocalFileHref =
          ctx.onOpenFile &&
          (href.startsWith("file://") ||
            (!href.startsWith("http://") &&
              !href.startsWith("https://") &&
              !href.startsWith("mailto:") &&
              !href.startsWith("codex://") &&
              !href.startsWith("#")));
        if (isLocalFileHref) {
          const target = parseFileLinkTarget(href);
          const badge = detectFileBadgeKind(target.path);
          const displayLabel = formatFileLinkDisplayLabel(node.label, target);
          const rangeZh = formatChineseLineRange(target.line, target.endLine);
          const tooltip = rangeZh ? `${target.path}（${rangeZh}）` : target.path;
          return (
            <button
              key={key}
              type="button"
              className="inline-file-link"
              data-file-path={target.path}
              data-file-line={target.line ?? undefined}
              data-file-end-line={target.endLine ?? undefined}
              data-markdown-copy-text={displayLabel}
              title={tooltip}
              onClick={(event) => handleFileActivate(event, target.path, target.line, target.endLine)}
              onContextMenu={(event) =>
                ctx.onOpenFileContextMenu(event, target.path, target.line, target.endLine)
              }
            >
              <span
                className="md-file-icon-badge"
                data-file-badge={badge.kind}
                aria-hidden="true"
              >
                {badge.label}
              </span>
              <span>{displayLabel}</span>
            </button>
          );
        }
        return (
          <ExternalLink
            key={key}
            href={href}
            userMessage={ctx.userMessage}
            onOpenExternalUrl={ctx.onOpenExternalUrl}
          >
            {renderInlineNodes(node.children, ctx, `${key}-ext`)}
          </ExternalLink>
        );
      }

      case "strong":
        return <strong key={key}>{renderInlineNodes(node.children, ctx, `${key}-s`)}</strong>;

      case "em":
        return <em key={key}>{renderInlineNodes(node.children, ctx, `${key}-e`)}</em>;

      case "del":
        return <del key={key}>{renderInlineNodes(node.children, ctx, `${key}-d`)}</del>;

      case "htmlTag":
        return React.createElement(
          node.tag,
          { key, className: node.tag === "kbd" ? "md-kbd" : undefined },
          renderInlineNodes(node.children, ctx, `${key}-h`)
        );

      default:
        return null;
    }
  });
}

function renderBlocks(
  blocks: MarkdownBlockNode[],
  ctx: RenderContext,
  keyPrefix: string
): React.ReactNode[] {
  return blocks.map((block, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (block.type) {
      case "heading": {
        const contentNode = renderInlineNodes(block.children, ctx, `${key}-hd`);
        if (ctx.userMessage) {
          return React.createElement(
            `h${block.level}`,
            { key, id: block.slug, className: `md-h${block.level}` },
            contentNode
          );
        }
        if (block.level === 1) {
          return (
            <h2 key={key} id={block.slug} className="md-h1">
              {contentNode}
            </h2>
          );
        }
        if (block.level === 2) {
          return (
            <h3 key={key} id={block.slug} className="md-h2">
              {contentNode}
            </h3>
          );
        }
        if (block.level === 3) {
          return (
            <h4 key={key} id={block.slug} className="md-h3">
              {contentNode}
            </h4>
          );
        }
        return (
          <h5 key={key} id={block.slug} className={`md-h${block.level}`}>
            {contentNode}
          </h5>
        );
      }

      case "paragraph":
        return (
          <p key={key} className="md-p">
            {renderInlineNodes(block.children, ctx, `${key}-p`)}
          </p>
        );

      case "hr":
        return <hr key={key} className="md-hr" />;

      case "blockquote":
        return (
          <blockquote
            key={key}
            className={`md-blockquote${block.alertType ? ` md-alert-${block.alertType}` : ""}`}
          >
            {block.alertType && (
              <div className="md-alert-title">{block.alertType.toUpperCase()}</div>
            )}
            {renderBlocks(block.children, ctx, `${key}-bq`)}
          </blockquote>
        );

      case "details":
        return (
          <details key={key} className="md-details" open={block.open || undefined}>
            <summary className="md-details-summary">{block.summary}</summary>
            <div className="md-details-body">
              {renderBlocks(block.children, ctx, `${key}-det`)}
            </div>
          </details>
        );

      case "list": {
        const itemsNode = block.items.map((item, itemIdx) => {
          const isTask = typeof item.checked === "boolean";
          const singlePara =
            item.children.length === 1 && item.children[0].type === "paragraph"
              ? item.children[0]
              : null;
          const body = singlePara
            ? renderInlineNodes(singlePara.children, ctx, `${key}-li-${itemIdx}`)
            : renderBlocks(item.children, ctx, `${key}-li-${itemIdx}`);
          return (
            <li
              key={itemIdx}
              className={isTask ? "md-task-list-item" : undefined}
            >
              {isTask ? (
                <>
                  <input
                    type="checkbox"
                    checked={item.checked}
                    readOnly
                    className="md-task-checkbox"
                  />
                  <div className="md-task-list-content">{body}</div>
                </>
              ) : (
                body
              )}
            </li>
          );
        });
        if (block.ordered) {
          return (
            <ol
              key={key}
              start={block.start}
              className={`md-list md-ol-list${block.hasTasks ? " md-task-list" : ""}`}
            >
              {itemsNode}
            </ol>
          );
        }
        return (
          <ul
            key={key}
            className={`md-list${block.hasTasks ? " md-task-list" : ""}`}
          >
            {itemsNode}
          </ul>
        );
      }

      case "math": {
        const compiled = compileTexToMathMl(block.text, true);
        return (
          <div
            key={key}
            className="md-math-block"
            data-math-source={block.text}
            data-math-display="true"
          >
            {compiled.ok && compiled.mathMl ? (
              <div
                className="md-math-rendered"
                dangerouslySetInnerHTML={{ __html: compiled.mathMl }}
              />
            ) : (
              <code className="md-math-fallback">{block.raw}</code>
            )}
          </div>
        );
      }

      case "table":
        return (
          <MarkdownTableBlock
            key={key}
            block={block}
            renderInlines={(nodes, scope) => renderInlineNodes(nodes, ctx, `${key}-${scope}`)}
          />
        );

      case "code": {
        if (ctx.userMessage) {
          return (
            <pre
              key={key}
              className="md-user-code-pre"
              data-markdown-copy="code-block"
              data-language={block.lang}
              data-markdown-copy-text={block.code}
              tabIndex={0}
            >
              <code>{renderHighlightedCode(block.code, block.lang)}</code>
            </pre>
          );
        }

        const isWrapped = Boolean(ctx.wrappedBlocks[key]);
        const isCopied = Boolean(ctx.copiedBlocks[key]);
        const isCopying = Boolean(ctx.copyingBlocks[key]);
        const displayLang = formatCodeLanguageLabel(block.lang);
        const wrapLabel = isWrapped ? "禁用自动换行" : "启用自动换行";
        const copyLabel = isCopied ? "已复制" : "复制代码";

        const svgUri =
          ctx.remoteContent !== "no-remote-images" && isSvgPreviewCandidate(block.lang, block.code)
            ? sanitizeSvgForPreview(block.code)
            : null;
        const isPreviewingSvg = Boolean(svgUri && ctx.svgPreviewBlocks[key]);

        return (
          <div
            key={key}
            className="code-block-wrapper"
            data-markdown-copy="code-block"
            data-language={block.lang}
            data-markdown-copy-text={block.code}
          >
            <div className="code-block-header" data-markdown-copy="exclude">
              <div className="code-block-meta">
                <span className="code-lang-icon" aria-hidden="true">
                  <Code2 size={14} />
                </span>
                <span className="code-lang">{displayLang}</span>
              </div>
              <div className="code-block-actions">
                {svgUri && (
                  <button
                    type="button"
                    className={`code-action-btn${isPreviewingSvg ? " active" : ""}`}
                    onClick={() => ctx.onToggleSvgPreview(key)}
                    aria-label={isPreviewingSvg ? "查看源码" : "预览 SVG"}
                    aria-pressed={isPreviewingSvg}
                    title={isPreviewingSvg ? "查看源码" : "预览 SVG"}
                    data-code-action="svg-preview"
                  >
                    {isPreviewingSvg ? <Code2 size={14} /> : <Eye size={14} />}
                  </button>
                )}
                <button
                  type="button"
                  className={`code-action-btn${isWrapped ? " active" : ""}`}
                  onClick={() => ctx.onToggleWrap(key)}
                  aria-label={wrapLabel}
                  aria-pressed={isWrapped}
                  title={wrapLabel}
                  data-code-action="wrap"
                >
                  <WrapText size={14} />
                </button>
                <button
                  type="button"
                  className="code-action-btn"
                  aria-label={copyLabel}
                  title={copyLabel}
                  aria-busy={isCopying || undefined}
                  aria-disabled={isCopying || undefined}
                  data-code-action="copy"
                  onClick={(event) => {
                    event.stopPropagation();
                    if (!isCopied) ctx.onCopyCode(block.code, key);
                  }}
                >
                  {isCopied ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
            </div>
            {isPreviewingSvg && svgUri ? (
              <div className="md-svg-preview-box" data-markdown-copy="exclude">
                <button
                  type="button"
                  className="md-svg-preview-trigger"
                  aria-label="打开图片预览"
                  onClick={() => ctx.onOpenSvgLightbox(svgUri, "SVG 预览")}
                >
                  <img src={svgUri} alt="SVG 预览" className="md-svg-preview-img" />
                </button>
              </div>
            ) : (
              <pre
                className={`code-block-pre${isWrapped ? " wrapped" : ""}`}
                tabIndex={0}
                aria-label={`${displayLang} 代码块`}
              >
                <code>{renderHighlightedCode(block.code, block.lang)}</code>
              </pre>
            )}
          </div>
        );
      }

      default:
        return null;
    }
  });
}

export const MarkdownView: React.FC<MarkdownViewProps> = React.memo(
  ({
    content,
    variant = "default",
    onRunCommand: _deprecatedOnRunCommand,
    onOpenFile,
    onOpenFileExternal,
    onRevealInExplorer,
    onReadFileContents,
    onOpenExternalUrl,
    remoteContent = false,
  }) => {
    if (remoteContent) {
      onOpenFile = undefined;
      onOpenFileExternal = undefined;
      onRevealInExplorer = undefined;
      onReadFileContents = undefined;
    }

    const containerRef = useRef<HTMLDivElement>(null);
    const [copiedBlocks, setCopiedBlocks] = useState<Record<string, boolean>>({});
    const [copyingBlocks, setCopyingBlocks] = useState<Record<string, boolean>>({});
    const [wrappedBlocks, setWrappedBlocks] = useState<Record<string, boolean>>({});
    const [svgPreviewBlocks, setSvgPreviewBlocks] = useState<Record<string, boolean>>({});
    const [activeGalleryIdx, setActiveGalleryIdx] = useState<number | null>(null);
    const [activeSvgLightbox, setActiveSvgLightbox] = useState<{ src: string; title: string } | null>(null);
    const [fileMenu, setFileMenu] = useState<FileContextMenuState | null>(null);

    const copyingRef = useRef(new Set<string>());
    const mountedRef = useRef(true);
    const copyTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());

    useEffect(() => {
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
        for (const timer of copyTimersRef.current.values()) clearTimeout(timer);
        copyTimersRef.current.clear();
      };
    }, []);

    useEffect(() => {
      if (!fileMenu) return;
      const close = () => setFileMenu(null);
      const onKey = (event: KeyboardEvent) => {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.key === "Escape") {
          event.stopPropagation();
          close();
        }
      };
      document.addEventListener("pointerdown", close);
      document.addEventListener("keydown", onKey);
      window.addEventListener("scroll", close, true);
      return () => {
        document.removeEventListener("pointerdown", close);
        document.removeEventListener("keydown", onKey);
        window.removeEventListener("scroll", close, true);
      };
    }, [fileMenu]);

    const userMessage = variant === "user-message";
    const parsedBlocks = useMemo(
      () =>
        parseMarkdownDocument(content || "", {
          userMessage,
          renderMath: !userMessage,
          renderHtmlDetails: !userMessage,
          allowBasicHtml: !userMessage,
        }),
      [content, userMessage]
    );

    const galleryImages = useMemo(
      () => (userMessage ? [] : collectGalleryImages(parsedBlocks, remoteContent)),
      [parsedBlocks, userMessage, remoteContent]
    );

    const handleCopyCode = async (code: string, key: string) => {
      if (copyingRef.current.has(key)) return;
      copyingRef.current.add(key);
      setCopyingBlocks((prev) => ({ ...prev, [key]: true }));
      const copied = await copyTextToClipboard(code);
      copyingRef.current.delete(key);
      if (!mountedRef.current) return;
      setCopyingBlocks((prev) => ({ ...prev, [key]: false }));
      if (!copied) return;
      clearTimeout(copyTimersRef.current.get(key));
      setCopiedBlocks((prev) => ({ ...prev, [key]: true }));
      copyTimersRef.current.set(
        key,
        setTimeout(() => {
          copyTimersRef.current.delete(key);
          setCopiedBlocks((prev) => ({ ...prev, [key]: false }));
        }, 1500)
      );
    };

    const handleToggleWrap = (key: string) => {
      setWrappedBlocks((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const handleToggleSvgPreview = (key: string) => {
      setSvgPreviewBlocks((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const handleAnchorNavigate = (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
      event.preventDefault();
      const rawId = href.slice(1);
      if (!rawId) return;
      const decoded = decodeFilePath(rawId);
      const root = containerRef.current ?? document;
      const headings = root.querySelectorAll?.("[id]");
      if (headings) {
        for (const el of Array.from(headings)) {
          if (el.id === decoded || el.id === rawId) {
            el.scrollIntoView?.({ behavior: "smooth", block: "start" });
            return;
          }
        }
      }
      const fallback = document.getElementById?.(decoded) ?? document.getElementById?.(rawId);
      fallback?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    };

    const handleOpenFileContextMenu = (
      event: React.MouseEvent,
      filePath: string,
      line?: number,
      endLine?: number
    ) => {
      event.preventDefault();
      event.stopPropagation();
      const maxX = typeof window !== "undefined" ? Math.max(8, window.innerWidth - 210) : event.clientX;
      const maxY = typeof window !== "undefined" ? Math.max(8, window.innerHeight - 170) : event.clientY;
      setFileMenu({
        x: Math.min(Math.max(8, event.clientX), maxX),
        y: Math.min(Math.max(8, event.clientY), maxY),
        path: filePath,
        line,
        endLine,
      });
    };

    const imageIndexCursor = { current: 0 };
    const ctx: RenderContext = {
      userMessage,
      remoteContent,
      onOpenFile,
      onOpenFileExternal,
      onOpenExternalUrl,
      onOpenFileContextMenu: handleOpenFileContextMenu,
      onAnchorNavigate: handleAnchorNavigate,
      galleryImages,
      imageIndexCursor,
      onOpenImageLightbox: (index) => setActiveGalleryIdx(index),
      onOpenSvgLightbox: (src, title) => setActiveSvgLightbox({ src, title }),
      copiedBlocks,
      copyingBlocks,
      wrappedBlocks,
      svgPreviewBlocks,
      onCopyCode: (code, key) => void handleCopyCode(code, key),
      onToggleWrap: handleToggleWrap,
      onToggleSvgPreview: handleToggleSvgPreview,
    };

    const activeGalleryImage =
      activeGalleryIdx != null && activeGalleryIdx >= 0 && activeGalleryIdx < galleryImages.length
        ? galleryImages[activeGalleryIdx]
        : null;

    const contextMenuNode = fileMenu ? (
      <div
        className="md-file-context-menu"
        role="menu"
        data-markdown-copy="exclude"
        style={{ left: fileMenu.x, top: fileMenu.y }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          role="menuitem"
          className="md-file-context-item"
          disabled={!onOpenFile}
          onClick={() => {
            onOpenFile?.(fileMenu.path, fileMenu.line, fileMenu.endLine);
            setFileMenu(null);
          }}
        >
          打开文件
        </button>
        <button
          type="button"
          role="menuitem"
          className="md-file-context-item"
          onClick={() => {
            const pathWithLine =
              fileMenu.line != null
                ? `${fileMenu.path}:${fileMenu.line}${fileMenu.endLine && fileMenu.endLine !== fileMenu.line ? `-${fileMenu.endLine}` : ""}`
                : fileMenu.path;
            void copyTextToClipboard(pathWithLine);
            setFileMenu(null);
          }}
        >
          复制路径
        </button>
        <button
          type="button"
          role="menuitem"
          className="md-file-context-item"
          disabled={!onReadFileContents}
          onClick={() => {
            const targetPath = fileMenu.path;
            setFileMenu(null);
            if (!onReadFileContents) return;
            void onReadFileContents(targetPath).then((fileText) => {
              if (typeof fileText === "string") {
                void copyTextToClipboard(fileText);
              }
            });
          }}
        >
          复制文件内容
        </button>
        <button
          type="button"
          role="menuitem"
          className="md-file-context-item"
          disabled={!onRevealInExplorer}
          onClick={() => {
            onRevealInExplorer?.(fileMenu.path);
            setFileMenu(null);
          }}
        >
          在资源管理器中打开
        </button>
      </div>
    ) : null;

    return (
      <div
        ref={containerRef}
        className={`markdown-body${userMessage ? " markdown-body-user-message" : ""}`}
        onCopy={(event) => {
          handleMarkdownCopyEvent(event, containerRef.current);
        }}
      >
        {renderBlocks(parsedBlocks, ctx, "b")}

        {contextMenuNode && typeof document !== "undefined" && document.body
          ? createPortal(contextMenuNode, document.body)
          : contextMenuNode}

        {activeGalleryImage && activeGalleryIdx != null && (
          <ImageLightbox
            id={`md-img-${activeGalleryIdx}`}
            title={activeGalleryImage.alt || "图片预览"}
            src={activeGalleryImage.src}
            onClose={() => setActiveGalleryIdx(null)}
            onPrevious={
              galleryImages.length > 1
                ? () =>
                    setActiveGalleryIdx((prev) =>
                      prev == null ? 0 : (prev - 1 + galleryImages.length) % galleryImages.length
                    )
                : undefined
            }
            onNext={
              galleryImages.length > 1
                ? () =>
                    setActiveGalleryIdx((prev) =>
                      prev == null ? 0 : (prev + 1) % galleryImages.length
                    )
                : undefined
            }
          />
        )}

        {activeSvgLightbox && (
          <ImageLightbox
            id="md-svg-preview"
            title={activeSvgLightbox.title}
            src={activeSvgLightbox.src}
            onClose={() => setActiveSvgLightbox(null)}
          />
        )}
      </div>
    );
  }
);
