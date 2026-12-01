import { GIT_DEFAULTS, type GitPreferences } from "../gitPreferences";
import type { ModelReviewComment } from "../reviewFindings";
import { MarkdownView } from "./MarkdownView";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { copyTextToClipboard } from "../clipboard";
import { highlightCodeLines } from "../codeSyntaxHighlight";
import type { ComposerDiffCommentAttachment } from "../composerInputSerialization";
import { isTauriRuntime, tauriInvoke, tauriListen } from "../bridge";

function inferCodeLanguageFromPath(filePath: string): string {
  const base = (filePath.split(/[\\/]/).pop() || "").toLowerCase();
  if (base === "dockerfile") return "dockerfile";
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1) : "text";
}
import { generateGitMessage, type GitGenerationMode } from "../gitMessageGeneration";
import { saveFileEditorSnapshot } from "../fileEditorSave";
import { FileDiscardDialog } from "./FileDiscardDialog";
import {
  DirectoryEntryItem,
  FilePreviewResult,
  GitCommitInfo,
  GitStatusInfo,
  PendingServerRequest,
  TurnData,
  WorkspaceFileHit,
} from "../types";
import {
  baseNameFsPath,
  createDirectory as fsCreateDirectory,
  isBinaryBytes,
  joinFsPath,
  parentFsPath,
  readDirectory as fsReadDirectory,
  readFileBytes,
  removePath as fsRemovePath,
  renamePath as fsRenamePath,
  watchPath as fsWatchPath,
  writeFileText as fsWriteFileText,
  type FsDirectoryEntry,
  type FsUnwatch,
} from "../fsClient";
import {
  ArchiveIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  CopyIcon,
  DiffIcon,
  DownloadIcon,
  EllipsisIcon,
  FileCodeIcon,
  FolderIcon,
  FullscreenIcon,
  GitBranchIcon,
  GlobeIcon,
  PencilIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  SideChatBubbleIcon,
  SideChatUnreadBadgeIcon,
  SparklesIcon,
  SplitViewIcon,
  TrashIcon,
  XIcon,
} from "./Icons";
import { NewTabPage } from "./NewTabPage";
import { BrowserToolbar } from "./BrowserToolbar";
import { SideChatPanel, type SideChatSendPayload } from "./SideChatPanel";
import { SideChatCloseConfirmModal } from "./SideChatCloseConfirmModal";
import {
  deriveSideChatTabTitle,
  nextSideChatIndex,
  readSkipSideChatCloseConfirmation,
  shouldConfirmSideChatClose,
  sideChatLoadingTabId,
  type SideChatTabRecord,
} from "../sideChatProtocol";
import type { SelectedTextAttachment } from "../selectedTextSerialization";
import type { RequestResponseState } from "../approvalRequests";
import {
  isClosedSubagentThread,
  type SubagentRow,
  type SubagentThreadRecord,
} from "../subagents";
import { SubagentAvatar } from "./SubagentAvatar";
import type { SubagentLookupMap } from "./SubagentActivityItems";
import { BackgroundAgentTranscriptView, SubagentsPanel } from "./SubagentsPanel";
import "./FileExplorer.css";
import "./DiffDrawer.css";
import "./DiffDrawerWorkspace.css";

function WorkspaceFileTree({ width, onResize, children }: {
  width: number;
  onResize: (width: number) => void;
  children: React.ReactNode;
}) {
  const drag = useRef<{ x: number; width: number } | null>(null);
  const resize = (value: number, parentWidth: number) => {
    onResize(value < 100 ? 0 : Math.min(Math.max(200, value), Math.max(200, parentWidth * .6)));
  };
  return <aside className="workspace-file-tree" style={{ width }} aria-label="文件树">
    <div className="workspace-file-tree-resize" role="separator" tabIndex={0}
      aria-label="调整文件树宽度" aria-orientation="vertical" aria-valuemin={200} aria-valuenow={width}
      onPointerDown={event => {
        drag.current = { x: event.clientX, width };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
      }}
      onPointerMove={event => {
        if (!drag.current) return;
        const parentWidth = event.currentTarget.parentElement?.parentElement?.clientWidth ?? 0;
        resize(drag.current.width + drag.current.x - event.clientX, parentWidth);
      }}
      onPointerUp={event => { drag.current = null; event.currentTarget.releasePointerCapture(event.pointerId); }}
      onLostPointerCapture={() => { drag.current = null; }}
      onKeyDown={event => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const parentWidth = event.currentTarget.parentElement?.parentElement?.clientWidth ?? 0;
        resize(width + (event.key === "ArrowLeft" ? 16 : -16), parentWidth);
      }} />
    {children}
  </aside>;
}

type WorkspaceEntryRenderer = (item: DirectoryEntryItem, depth: number, expanded: boolean, toggle: (value?: boolean) => void, groupId: string) => React.ReactNode;

function WorkspaceDirectoryEntry({ item, depth, refreshToken, renderRow, reveal }: {
  item: DirectoryEntryItem;
  depth: number;
  refreshToken: DirectoryEntryItem[];
  renderRow: WorkspaceEntryRenderer;
  reveal?: { path: string };
}) {
  const [expanded, setExpanded] = useState(false);
  const [entries, setEntries] = useState<DirectoryEntryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const groupId = React.useId();
  useEffect(() => {
    if (!reveal || !item.isDirectory) return;
    const target = reviewPathKey(reveal.path);
    const branch = reviewPathKey(item.path);
    if (target === branch || target.startsWith(branch + "/")) setExpanded(true);
  }, [reveal, item.path, item.isDirectory]);
  useEffect(() => {
    if (!expanded || !item.isDirectory) return;
    let disposed = false;
    let sequence = 0;
    let stopWatch: FsUnwatch | null = null;
    const refresh = async () => {
      const request = ++sequence;
      setLoading(true);
      try {
        let children: DirectoryEntryItem[];
        try { children = toDirectoryEntryItems(item.path, await fsReadDirectory(item.path)); }
        catch { if (disposed || request !== sequence) return; children = (await invoke<DirectoryEntryItem[]>("fs_list_dir", { path: item.path, showHidden: true })).sort(compareDirectoryEntries); }
        if (disposed || request !== sequence) return;
        setEntries(children);
        setError(null);
      } catch (reason) {
        if (!disposed && request === sequence) setError(String(reason));
      } finally {
        if (!disposed && request === sequence) setLoading(false);
      }
    };
    void refresh();
    fsWatchPath(item.path, () => { if (!disposed) void refresh(); })
      .then(unwatch => { if (disposed) void unwatch(); else stopWatch = unwatch; })
      .catch(() => {});
    return () => { disposed = true; if (stopWatch) void stopWatch(); };
  }, [expanded, item.path, item.isDirectory, refreshToken, retry]);
  const toggle = (value?: boolean) => setExpanded(previous => value ?? !previous);
  return <React.Fragment>
    {renderRow(item, depth, expanded, toggle, groupId)}
    {expanded && item.isDirectory && <div role="group" id={groupId}>
      {loading && <div className="workspace-tree-status" role="status" style={{ paddingLeft: (depth + 1) * 16 + 8 }}>正在加载目录…</div>}
      {error ? <div className="workspace-tree-status" role="alert" title={error} style={{ paddingLeft: (depth + 1) * 16 + 8 }}>
        目录无法访问 <button type="button" onClick={() => setRetry(value => value + 1)}>重试</button>
      </div> : !loading && entries.length === 0 ? <div className="workspace-tree-status" style={{ paddingLeft: (depth + 1) * 16 + 8 }}>目录为空</div> :
        entries.map(child => <WorkspaceDirectoryEntry key={child.path} item={child} depth={depth + 1} refreshToken={refreshToken} renderRow={renderRow} reveal={reveal} />)}
    </div>}
  </React.Fragment>;
}

function SubagentsTabIcon() {
  return (
    <svg
      width={13}
      height={13}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="5.5" r="2.5" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="17.5" cy="18" r="2.5" />
      <path d="M12 8v3.5M12 11.5 7.8 15.8M12 11.5l4.2 4.3" />
    </svg>
  );
}

export function backgroundAgentTabId(conversationId: string): string {
  return `bg-agent:${conversationId}`;
}

export interface BackgroundAgentTabRecord {
  tabId?: string;
  conversationId: string;
  displayName?: string | null;
}

export interface WorkbenchTabItem {
  id: string;
  kind: "newTab" | "changes" | "files" | "summary" | "browser" | "sideChat" | "subagents" | "backgroundAgent";
  title: string;
  icon: React.ReactNode;
  url?: string;
  history?: string[];
  historyIndex?: number;
  loading?: boolean;
  canGoBack?: boolean;
  canGoForward?: boolean;
  browserError?: string | null;
  closable?: boolean;
  badge?: number;
  sideChatRecord?: SideChatTabRecord;
  backgroundAgentId?: string;
}

export interface DiffDrawerProps {
  open?: boolean;
  gitPreferences?: GitPreferences;
  gitPreferencesReady?: boolean;
  connectionIdentity?: string;
  threadId?: string | null;
  cwd: string;
  workspaceRoots?: string[];
  gitStatus: GitStatusInfo | null;
  branches?: string[];
  turns?: TurnData[];
  recordedTurnDiff?: string;
  onRefreshGit: () => void;
  onClose: () => void;
  selectedPreviewFile?: string | null;
  previewRequestId?: number;
  previewLine?: number;
  previewLineRange?: { start: number; end?: number } | null;
  directoryReveal?: { cwd: string; root?: string; path: string } | null;
  onSelectPreviewFile?: (file: string | null) => void;
  onFilePreviewHandlerChange?: (handler: ((path: string) => Promise<boolean>) | null) => void;
  onFileAccess?: (workspace: string, path: string) => void;
  onSendReviewComment?: (commentPrompt: string) => void;
  onAddCommentAttachment?: (comment: ComposerDiffCommentAttachment) => void;
  modelReviewComments?: ModelReviewComment[];
  selectedReviewFinding?: ModelReviewComment | null;
  initialTab?:
    | "newTab"
    | "changes"
    | "files"
    | "summary"
    | "browser"
    | "sideChat"
    | "subagents"
    | "backgroundAgent";
  initialTabRequestKey?: number;
  initialSidePrompt?: string;
  reviewTarget?: { cwd: string; baseBranch: string | null; mergeBase: string | null } | null;
  onOpenTerminal?: () => void;
  onOpenSideChat?: () => void;
  onOpenBrowserSettings?: () => void;
  onFocusMainChat?: () => void;
  /** @deprecated Official 26.1120 has no insert-to-main button; kept temporarily optional until App.tsx Phase 2 cleanup. */
  onInsertToMainChat?: (content: string) => void;
  /** Controlled multi-tab Side Chats for the active parent thread (Official 26.1120 Phase 2). */
  sideChatTabs?: ReadonlyArray<SideChatTabRecord>;
  activeSideChatTabId?: string | null;
  sideChatFocusToken?: number;
  canOpenSideChat?: boolean;
  sideChatDisabledReason?: string;
  sideChatModel?: string | null;
  sideChatReasoningEffort?: string | null;
  sideChatServiceTier?: string | null;
  sideChatApprovalPolicy?: string | null;
  sideChatSandbox?: string | null;
  onSelectSideChatTab?: (tabId: string) => void;
  onCloseSideChatTab?: (tabId: string, options?: { skipConfirmation?: boolean }) => void | Promise<void>;
  onSendSideChatMessage?: (tabId: string, payload: SideChatSendPayload) => void | Promise<void>;
  onInterruptSideChat?: (tabId: string) => void | Promise<void>;
  onRetrySideChatOpen?: (tabId: string) => void | Promise<void>;
  onRecreateSideChat?: (tabId: string) => void | Promise<void>;
  onSideChatDraftChange?: (tabId: string, draft: string) => void;
  onAddSideChatSelection?: (tabId: string, attachment: SelectedTextAttachment) => void;
  onRemoveSideChatSelection?: (tabId: string, attachmentId: string) => void;
  onRenameSideChatTab?: (tabId: string) => void;
  onArchiveSideChatTab?: (tabId: string) => void;
  onDeleteSideChatTab?: (tabId: string) => void;
  onRespondSideChatApproval?: (tabId: string, id: any, result: any, generation: number) => void;
  onRespondSideChatApprovalError?: (tabId: string, id: any, message: string, generation: number) => void;
  onOpenSideChatFile?: (path: string, line?: number, endLine?: number) => void;
  onRevealInExplorer?: (filePath: string) => void;
  onReadFileContents?: (filePath: string) => Promise<string | null>;
  onOpenExternalUrl?: (url: string) => void;
  /** Official 26.1120 Subagents singleton panel & per-subagent closeable tabs (P14). */
  subagents?: ReadonlyArray<SubagentRow>;
  subagentRecords?: Record<string, SubagentThreadRecord>;
  subagentLookup?: SubagentLookupMap;
  subagentLoadingIds?: ReadonlySet<string> | ReadonlyArray<string>;
  subagentPendingRequests?: PendingServerRequest[];
  subagentResponseStates?: Record<string, RequestResponseState>;
  selectedSubagentId?: string | null;
  selectedSubagentDisplayName?: string | null;
  onSelectSubagent?: (conversationId: string | null, displayName?: string | null) => void;
  backgroundAgentTabs?: ReadonlyArray<BackgroundAgentTabRecord>;
  activeBackgroundAgentId?: string | null;
  backgroundAgentFocusToken?: number;
  onOpenBackgroundAgentTab?: (conversationId: string, displayName?: string | null) => void;
  onCloseBackgroundAgentTab?: (conversationId: string) => void;
  onRespondSubagentRequest?: (id: any, result: any, generation: number) => void;
  onRespondSubagentRequestError?: (id: any, message: string, generation: number) => void;
  onSendSubagentMessage?: (threadId: string, text: string) => void | Promise<void>;
  onInterruptSubagent?: (threadId: string) => void | Promise<void>;
  onOpenSubagentInMainView?: (threadId: string) => void;
  shortcutRequest?: { id: string; requestId: number; cwd: string; wasOpen?: boolean };
  onShortcutHandled?: (requestId: number) => void;
}

interface ParsedDiffLine {
  file: string | null;
  type: "add" | "del" | "hunk" | "meta" | "ctx";
  raw: string;
  oldLine: number | null;
  newLine: number | null;
}

function alignSplitDiff(lines: ParsedDiffLine[]): [number | null, number | null][] {
  const rows: [number | null, number | null][] = [];
  for (let index = 0; index < lines.length;) {
    if (lines[index].type !== "add" && lines[index].type !== "del") {
      rows.push([index, index]);
      index++;
      continue;
    }
    const deleted: number[] = [];
    const added: number[] = [];
    while (lines[index]?.type === "add" || lines[index]?.type === "del") {
      (lines[index].type === "del" ? deleted : added).push(index++);
    }
    for (let offset = 0; offset < Math.max(deleted.length, added.length); offset++) {
      rows.push([deleted[offset] ?? null, added[offset] ?? null]);
    }
  }
  return rows;
}

function decodeGitDiffPath(path: string): string {
  if (!path.startsWith('"')) return path;
  if (!path.endsWith('"')) return "";
  const bytes: number[] = [];
  const encoder = new TextEncoder();
  const escapes: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\\": "\\", '"': '"' };
  for (let i = 1; i < path.length - 1; i++) {
    if (path[i] === "\\") {
      const octal = /^[0-7]{1,3}/.exec(path.slice(i + 1, -1));
      if (octal) { bytes.push(parseInt(octal[0], 8)); i += octal[0].length; continue; }
      const value = escapes[path[++i]];
      if (value === undefined) return "";
      bytes.push(...encoder.encode(value));
    } else {
      const value = String.fromCodePoint(path.codePointAt(i)!);
      bytes.push(...encoder.encode(value));
      i += value.length - 1;
    }
  }
  try { return new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes)); }
  catch { return ""; }
}

function parseUnifiedDiff(diffText: string): ParsedDiffLine[] {
  if (!diffText.trim()) return [];
  const lines = diffText.split("\n");
  const out: ParsedDiffLine[] = [];
  let oldLn = 0;
  let newLn = 0;
  let file: string | null = null;
  let oldRemaining = 0;
  let newRemaining = 0;

  for (const raw of lines) {
    if (raw.startsWith("diff --git")) { file = null; oldLn = 0; newLn = 0; oldRemaining = 0; newRemaining = 0; }
    const inHunk = oldRemaining > 0 || newRemaining > 0;
    if (!inHunk && raw.startsWith("+++ ")) {
      let path = raw.slice(4).split("\t")[0];
      path = decodeGitDiffPath(path);
      file = path.startsWith("b/") ? path.slice(2) : path === "/dev/null" ? null : path || null;
    }
    if (!inHunk && (
      raw.startsWith("diff --git") ||
      raw.startsWith("index ") ||
      raw.startsWith("--- ") ||
      raw.startsWith("+++ ") ||
      raw.startsWith("new file mode") ||
      raw.startsWith("deleted file mode")
    )) {
      out.push({ file, type: "meta", raw, oldLine: null, newLine: null });
      continue;
    }
    if (raw.startsWith("@@")) {
      const m = raw.match(/@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
      if (m) {
        oldLn = parseInt(m[1], 10);
        newLn = parseInt(m[3], 10);
        oldRemaining = m[2] === undefined ? 1 : parseInt(m[2], 10);
        newRemaining = m[4] === undefined ? 1 : parseInt(m[4], 10);
      }
      out.push({ file, type: "hunk", raw, oldLine: null, newLine: null });
      continue;
    }
    if (!inHunk || (!raw.startsWith("+") && !raw.startsWith("-") && !raw.startsWith(" "))) {
      out.push({ file, type: "meta", raw, oldLine: null, newLine: null });
    } else if (raw.startsWith("+")) {
      out.push({ file, type: "add", raw, oldLine: null, newLine: newLn });
      newLn++;
      newRemaining--;
    } else if (raw.startsWith("-")) {
      out.push({ file, type: "del", raw, oldLine: oldLn, newLine: null });
      oldLn++;
      oldRemaining--;
    } else {
      out.push({
        file,
        type: "ctx",
        raw,
        oldLine: oldLn > 0 ? oldLn : null,
        newLine: newLn > 0 ? newLn : null,
      });
      if (oldLn > 0) oldLn++;
      if (newLn > 0) newLn++;
      oldRemaining--;
      newRemaining--;
    }
  }
  return out;
}

function reviewPathKey(path: string): string {
  const normalized = path.replace(/\\/g, "/").replace(/\/$/, "");
  return /^(?:[a-z]:|\/\/)/i.test(normalized) ? normalized.toLowerCase() : normalized;
}

function findingMatchesLine(comment: ModelReviewComment, line: ParsedDiffLine, cwd: string): boolean {
  return reviewPathKey(comment.rootPath) === reviewPathKey(cwd)
    && line.file !== null && reviewPathKey(`${cwd}/${line.file}`) === reviewPathKey(comment.absolutePath)
    && line.newLine === comment.endLine && comment.side === "right";
}

function reviewSelectionRange(content: string, startLine: number, endLine: number): [number, number] | null {
  if (!content) return null;
  const lines = content.split("\n");
  if (content.endsWith("\n")) lines.pop();
  if (startLine < 1 || endLine < startLine || endLine > lines.length) return null;
  const start = lines.slice(0, startLine - 1).reduce((offset, line) => offset + line.length + 1, 0);
  const end = start + lines.slice(startLine - 1, endLine).join("\n").length;
  return [start, end];
}

function ModelFinding({ comment }: { comment: ModelReviewComment }) {
  return <article className="diff-model-finding" data-review-finding={comment.id}>
    <strong>{comment.title}</strong>
    <span className="diff-model-finding-location">{comment.file}:{comment.startLine}{comment.endLine !== comment.startLine ? `–${comment.endLine}` : ""}</span>
    <MarkdownView content={comment.body} />
  </article>;
}

/* ------------------------------------------------------------------ */
/* Files tab: app-server `fs/*` helpers                                */
/* ------------------------------------------------------------------ */

/** Same editable-preview cap as the legacy `fs_read_preview` command. */
const MAX_TEXT_PREVIEW_BYTES = 256 * 1024;

/** Extensions the legacy command renders as `<img>` data URLs. */
const IMAGE_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "svg",
  "bmp",
  "ico",
]);

/**
 * Known binary/media formats are previewed through the legacy command.
 * `fs/readFile` has no size guard (verified: a 60 MB file returns in ~9 s as a
 * huge base64 JSON line), so routing obvious large binaries around it keeps
 * the app-server IPC and browser memory usage bounded.
 */
const BINARY_EXTENSIONS = new Set([
  // video / audio
  "mp4", "mov", "avi", "mkv", "webm", "wmv", "flv", "m4v",
  "mp3", "wav", "flac", "ogg", "m4a", "aac",
  // archives / packages
  "zip", "7z", "rar", "gz", "tar", "bz2", "xz", "zst",
  "jar", "war", "whl", "egg", "apk", "dmg", "iso", "cab",
  // executables / object files
  "exe", "dll", "so", "dylib", "bin", "obj", "o", "a", "lib",
  "pdb", "class", "wasm", "node", "pyd", "pyc",
  // office / documents
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "rtf",
  // fonts
  "ttf", "otf", "woff", "woff2", "eot",
  // databases / model & columnar data
  "db", "sqlite", "sqlite3", "mdb", "realm",
  "gguf", "safetensors", "pt", "pth", "onnx", "h5", "npy", "npz",
  "parquet", "arrow", "feather", "pkl", "pickle",
]);

type ExplorerDraftMode = "createFile" | "createDir" | "rename";

interface ExplorerDraft {
  mode: ExplorerDraftMode;
  value: string;
  targetPath?: string;
  targetName?: string;
}

/** Marker error: `fs/readFile` cannot serve this preview, fall back silently. */
function previewFallbackError(reason: string): Error {
  const error = new Error(reason);
  error.name = "PreviewFallbackError";
  return error;
}

function isPreviewFallbackError(error: unknown): boolean {
  return (error as Error | null)?.name === "PreviewFallbackError";
}

function fileExtension(pathValue: string): string {
  const base = baseNameFsPath(pathValue);
  const dot = base.lastIndexOf(".");
  return dot >= 0 ? base.slice(dot + 1).toLowerCase() : "";
}

function compareDirectoryEntries(
  a: DirectoryEntryItem,
  b: DirectoryEntryItem
): number {
  if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
  return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
}

function toDirectoryEntryItems(
  dir: string,
  entries: FsDirectoryEntry[]
): DirectoryEntryItem[] {
  return entries
    .map((entry) => ({
      name: entry.fileName,
      path: joinFsPath(dir, entry.fileName),
      isDirectory: entry.isDirectory,
      // fs/readDirectory does not report size/mtime; the UI hides unknown sizes.
      size: 0,
      mtimeMs: 0,
    }))
    .sort(compareDirectoryEntries);
}

/**
 * Read an editable text preview through `fs/readFile`.
 * Throws `PreviewFallbackError` for images / binary / oversized files so the
 * caller can fall back to `fs_read_preview`, and a normal error when the
 * protocol itself is unavailable.
 */
async function readTextPreviewViaProtocol(
  pathValue: string
): Promise<FilePreviewResult> {
  const extension = fileExtension(pathValue);
  if (IMAGE_EXTENSIONS.has(extension) || BINARY_EXTENSIONS.has(extension)) {
    throw previewFallbackError("image/binary preview needs fs_read_preview");
  }
  const bytes = await readFileBytes(pathValue);
  if (bytes.length > MAX_TEXT_PREVIEW_BYTES) {
    throw previewFallbackError("file exceeds editable preview limit");
  }
  if (isBinaryBytes(bytes)) {
    throw previewFallbackError("file looks binary");
  }
  // Keep a UTF-8 BOM in the text so an edit/save round-trips the bytes.
  const content = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
  return {
    path: pathValue,
    isBinary: false,
    isImage: false,
    content,
    base64DataUrl: null,
    sizeBytes: bytes.length,
    mtimeMs: 0,
  };
}

function validateEntryName(rawName: string): string | null {
  const name = rawName.trim();
  if (!name) return "名称不能为空";
  if (name === "." || name === "..") return "名称不合法";
  if (/[\\/:*?"<>|]/.test(name)) return '名称不能包含 \\ / : * ? " < > | 字符';
  if (/[. ]$/.test(name)) return "名称不能以空格或点结尾";
  if (name.length > 200) return "名称过长";
  return null;
}

function isWindowsLikePath(pathValue: string): boolean {
  return /^(?:[a-z]:|\\\\|\/\/)/i.test(pathValue) || pathValue.includes("\\");
}

/** True when `childPath` is `parentPath` itself or inside it. */
function isPathWithin(childPath: string, parentPath: string): boolean {
  const trimmedChild = childPath.replace(/[\\/]+$/, "");
  const trimmedParent = parentPath.replace(/[\\/]+$/, "");
  if (!trimmedParent) return false;
  const normChild = trimmedChild.replace(/\\/g, "/");
  const normParent = trimmedParent.replace(/\\/g, "/");
  const caseInsensitive = isWindowsLikePath(childPath) || isWindowsLikePath(parentPath);
  const cmpChild = caseInsensitive ? normChild.toLowerCase() : normChild;
  const cmpParent = caseInsensitive ? normParent.toLowerCase() : normParent;
  return cmpChild === cmpParent || cmpChild.startsWith(`${cmpParent}/`);
}

function replacePathPrefix(
  pathValue: string,
  oldPrefix: string,
  newPrefix: string
): string {
  if (!isPathWithin(pathValue, oldPrefix)) return pathValue;
  const trimmedOld = oldPrefix.replace(/[\\/]+$/, "");
  const trimmedNew = newPrefix.replace(/[\\/]+$/, "");
  return `${trimmedNew}${pathValue.slice(trimmedOld.length)}`;
}

/**
 * Check whether `dir` already contains `name`: `fs/readDirectory` first,
 * legacy `fs_list_dir` when the protocol is unavailable. `null` = unknown.
 */
async function entryExistsInDir(
  dir: string,
  name: string
): Promise<boolean | null> {
  const wanted = name.toLowerCase();
  try {
    const entries = await fsReadDirectory(dir);
    return entries.some((entry) => entry.fileName.toLowerCase() === wanted);
  } catch (protocolError) {
    console.warn(
      "fs/readDirectory unavailable for existence check, falling back to fs_list_dir:",
      protocolError
    );
  }
  try {
    const entries = await invoke<DirectoryEntryItem[]>("fs_list_dir", {
      path: dir,
      showHidden: true,
    });
    return entries.some((entry) => entry.name.toLowerCase() === wanted);
  } catch (fallbackError) {
    console.warn("fs_list_dir failed for existence check:", fallbackError);
    return null;
  }
}

export const DiffDrawer: React.FC<DiffDrawerProps> = ({
  open = true,
  gitPreferences = GIT_DEFAULTS,
  gitPreferencesReady = true,
  connectionIdentity = "local",
  threadId,
  cwd,
  workspaceRoots,
  gitStatus,
  branches = [],
  turns = [],
  recordedTurnDiff = "",
  onRefreshGit,
  onClose,
  selectedPreviewFile,
  previewRequestId,
  previewLine,
  previewLineRange,
  directoryReveal,
  onSelectPreviewFile,
  onFilePreviewHandlerChange,
  onFileAccess,
  onSendReviewComment,
  onAddCommentAttachment,
  modelReviewComments = [],
  selectedReviewFinding,
  initialTab = "changes",
  initialTabRequestKey,
  reviewTarget,
  initialSidePrompt,
  onOpenTerminal,
  onOpenSideChat,
  onOpenBrowserSettings,
  onFocusMainChat,
  sideChatTabs,
  activeSideChatTabId,
  sideChatFocusToken = 0,
  canOpenSideChat = true,
  sideChatDisabledReason,
  sideChatModel,
  sideChatReasoningEffort,
  sideChatServiceTier,
  sideChatApprovalPolicy,
  sideChatSandbox,
  onSelectSideChatTab,
  onCloseSideChatTab,
  onSendSideChatMessage,
  onInterruptSideChat,
  onRetrySideChatOpen,
  onRecreateSideChat,
  onSideChatDraftChange,
  onAddSideChatSelection,
  onRemoveSideChatSelection,
  onRenameSideChatTab,
  onArchiveSideChatTab,
  onDeleteSideChatTab,
  onRespondSideChatApproval,
  onRespondSideChatApprovalError,
  onOpenSideChatFile,
  onRevealInExplorer,
  onReadFileContents,
  onOpenExternalUrl,
  subagents,
  subagentRecords,
  subagentLookup,
  subagentLoadingIds,
  subagentPendingRequests,
  subagentResponseStates,
  selectedSubagentId,
  selectedSubagentDisplayName,
  onSelectSubagent,
  backgroundAgentTabs,
  activeBackgroundAgentId,
  backgroundAgentFocusToken = 0,
  onOpenBackgroundAgentTab,
  onCloseBackgroundAgentTab,
  onRespondSubagentRequest,
  onRespondSubagentRequestError,
  onSendSubagentMessage,
  onInterruptSubagent,
  onOpenSubagentInMainView,
  shortcutRequest,
  onShortcutHandled,
}) => {
  const [isFullWidth, setIsFullWidth] = useState(false);
  const DRAWER_WIDTH_STORAGE_KEY = "codex-diff-drawer-width";
  const DRAWER_MIN_WIDTH = 320;
  const clampDrawerWidth = (value: number): number => {
    const maxW =
      typeof window !== "undefined" && window.innerWidth > 0
        ? Math.max(DRAWER_MIN_WIDTH, Math.round(window.innerWidth * 0.72))
        : 960;
    return Math.min(Math.max(DRAWER_MIN_WIDTH, Math.round(value)), maxW);
  };
  const [drawerWidth, setDrawerWidth] = useState<number | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage?.getItem(DRAWER_WIDTH_STORAGE_KEY);
      const parsed = raw ? Number(raw) : NaN;
      return Number.isFinite(parsed) && parsed >= DRAWER_MIN_WIDTH
        ? clampDrawerWidth(parsed)
        : null;
    } catch {
      return null;
    }
  });
  const drawerDragRef = useRef<{ x: number; width: number } | null>(null);
  const updateDrawerWidth = (next: number) => {
    const clamped = clampDrawerWidth(next);
    setDrawerWidth(clamped);
    try {
      window.localStorage?.setItem(DRAWER_WIDTH_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage failures in restricted contexts
    }
  };
  const [actionConfirmRequest, setActionConfirmRequest] = useState<{
    title: string;
    description: string;
    detail?: string;
    confirmLabel: string;
    danger?: boolean;
  } | null>(null);
  const actionConfirmResolverRef = useRef<((confirmed: boolean) => void) | null>(null);
  const resolveActionConfirm = useCallback((confirmed: boolean) => {
    const resolve = actionConfirmResolverRef.current;
    actionConfirmResolverRef.current = null;
    setActionConfirmRequest(null);
    resolve?.(confirmed);
  }, []);
  const actionConfirm = useMemo(
    () => ({
      confirm: (request: {
        title: string;
        description: string;
        detail?: string;
        confirmLabel: string;
        danger?: boolean;
      }) =>
        new Promise<boolean>((resolve) => {
          actionConfirmResolverRef.current?.(false);
          actionConfirmResolverRef.current = resolve;
          setActionConfirmRequest(request);
        }),
    }),
    []
  );
  useEffect(() => {
    return () => {
      actionConfirmResolverRef.current?.(false);
      actionConfirmResolverRef.current = null;
    };
  }, []);
  const [fileTreeWidth, setFileTreeWidth] = useState(250);
  const [selectedTreePath, setSelectedTreePath] = useState<string | null>(null);
  const [openTabs, setOpenTabs] = useState<WorkbenchTabItem[]>(() => {
    const base: WorkbenchTabItem[] = [
      { id: "changes", kind: "changes", title: "变更", icon: <DiffIcon size={13} />, closable: false },
      { id: "files", kind: "files", title: "文件", icon: <FolderIcon size={13} />, closable: false },
    ];
    if (initialTab === "newTab") {
      base.unshift({ id: "newTab", kind: "newTab", title: "新标签页", icon: <GlobeIcon size={13} />, closable: true });
    }
    if (initialTab === "subagents") {
      base.push({
        id: "subagents",
        kind: "subagents",
        title: "子智能体",
        icon: <SubagentsTabIcon />,
        closable: true,
      });
    }
    return base;
  });
  const [activeTabId, setActiveTabId] = useState<string>(() =>
    initialTab === "backgroundAgent" && activeBackgroundAgentId
      ? backgroundAgentTabId(activeBackgroundAgentId)
      : initialTab === "summary"
        ? "changes"
        : initialTab
  );
  const isControlledSideChats = sideChatTabs !== undefined;
  const parentScopeKey = threadId || "__default__";
  const [localSideChatsByParent, setLocalSideChatsByParent] = useState<Record<string, SideChatTabRecord[]>>({});
  const [pendingCloseSideChatTabId, setPendingCloseSideChatTabId] = useState<string | null>(null);
  const [sideChatContextMenu, setSideChatContextMenu] = useState<{ tabId: string; x: number; y: number } | null>(null);
  const sideChatContextMenuRef = useRef<HTMLDivElement>(null);
  const sideChatSeqRef = useRef(0);
  const [browserReloadTokens, setBrowserReloadTokens] = useState<Record<string, number>>({});
  const nativeBrowserSupported = typeof isTauriRuntime === "function" && isTauriRuntime();
  const browserHostRef = useRef<HTMLDivElement>(null);
  const openedNativeTabsRef = useRef<Set<string>>(new Set());
  const openingNativeTabsRef = useRef<Set<string>>(new Set());
  const [browserToolbarPopoverOpen, setBrowserToolbarPopoverOpen] = useState(false);
  const [browserDomOccluded, setBrowserDomOccluded] = useState(false);
  const browserMountedRef = useRef(true);
  const resolvedSideChatTabs = useMemo<ReadonlyArray<SideChatTabRecord>>(
    () => (isControlledSideChats ? (sideChatTabs ?? []) : (localSideChatsByParent[parentScopeKey] ?? [])),
    [isControlledSideChats, sideChatTabs, localSideChatsByParent, parentScopeKey]
  );
  const isControlledBgAgents = backgroundAgentTabs !== undefined;
  const [localBgAgentsByParent, setLocalBgAgentsByParent] = useState<
    Record<string, BackgroundAgentTabRecord[]>
  >({});
  const [internalSelectedSubagent, setInternalSelectedSubagent] = useState<{
    id: string | null;
    name: string | null;
  }>({ id: null, name: null });
  const resolvedSelectedSubagentId =
    selectedSubagentId !== undefined ? selectedSubagentId : internalSelectedSubagent.id;
  const resolvedSelectedSubagentName =
    selectedSubagentDisplayName !== undefined
      ? selectedSubagentDisplayName
      : internalSelectedSubagent.name;
  useEffect(() => {
    setInternalSelectedSubagent({ id: null, name: null });
  }, [parentScopeKey]);
  const resolvedBackgroundAgentTabs = useMemo<ReadonlyArray<BackgroundAgentTabRecord>>(
    () =>
      isControlledBgAgents
        ? (backgroundAgentTabs ?? [])
        : (localBgAgentsByParent[parentScopeKey] ?? []),
    [isControlledBgAgents, backgroundAgentTabs, localBgAgentsByParent, parentScopeKey]
  );
  const resolveBgAgentTitle = useCallback(
    (conversationId: string, explicitName?: string | null): string => {
      const lookupEntry = subagentLookup
        ? subagentLookup instanceof Map
          ? subagentLookup.get(conversationId)
          : (
              subagentLookup as Record<
                string,
                Partial<SubagentThreadRecord> | { agentNickname?: string | null }
              >
            )[conversationId]
        : undefined;
      const candidates = [
        explicitName,
        subagents?.find((r) => r.conversationId === conversationId)?.displayName,
        subagentRecords?.[conversationId]?.agentNickname,
        lookupEntry?.agentNickname,
      ];
      for (const raw of candidates) {
        const cleaned = raw?.replace(/^@+/, "").trim();
        if (cleaned) return cleaned;
      }
      return "后台智能体";
    },
    [subagents, subagentRecords, subagentLookup]
  );
  const isSubagentLoading = useCallback(
    (conversationId: string): boolean => {
      if (!subagentLoadingIds) return false;
      return Array.isArray(subagentLoadingIds)
        ? subagentLoadingIds.includes(conversationId)
        : (subagentLoadingIds as ReadonlySet<string>).has(conversationId);
    },
    [subagentLoadingIds]
  );
  const activeSubagentCount = useMemo(
    () => (subagents ?? []).filter((r) => r.status !== "done").length,
    [subagents]
  );
  const visibleTabs = useMemo<WorkbenchTabItem[]>(() => {
    const baseTabs = openTabs.filter((t) => t.kind !== "sideChat" && t.kind !== "backgroundAgent");
    const mappedSideTabs: WorkbenchTabItem[] = resolvedSideChatTabs.map((sc) => ({
      id: sc.tabId,
      kind: "sideChat",
      title: sc.title,
      icon: <SideChatBubbleIcon size={14} />,
      closable: true,
      sideChatRecord: sc,
    }));
    const mappedBgAgentTabs: WorkbenchTabItem[] = resolvedBackgroundAgentTabs.map((bg) => {
      const tabId = bg.tabId || backgroundAgentTabId(bg.conversationId);
      const row = subagents?.find((r) => r.conversationId === bg.conversationId);
      return {
        id: tabId,
        kind: "backgroundAgent",
        title: resolveBgAgentTitle(bg.conversationId, bg.displayName),
        icon: <SubagentAvatar seed={bg.conversationId} size={14} />,
        closable: true,
        badge: row?.hasPendingApproval ? 1 : undefined,
        backgroundAgentId: bg.conversationId,
      };
    });
    return [...baseTabs, ...mappedSideTabs, ...mappedBgAgentTabs];
  }, [openTabs, resolvedSideChatTabs, resolvedBackgroundAgentTabs, subagents, resolveBgAgentTitle]);
  const openTabsRef = useRef(visibleTabs);
  openTabsRef.current = visibleTabs;
  const openRef = useRef(open);
  openRef.current = open;
  const activeTabIdRef = useRef(activeTabId);
  activeTabIdRef.current = activeTabId;

  const createLocalSideChatTab = useCallback(
    (parentKey: string, existing: ReadonlyArray<SideChatTabRecord>): SideChatTabRecord => {
      sideChatSeqRef.current += 1;
      const index = nextSideChatIndex(existing);
      const tabId = sideChatLoadingTabId(`${parentKey}-${sideChatSeqRef.current}`);
      return {
        tabId,
        parentThreadId: threadId ?? "",
        threadId: null,
        status: "active",
        persistent: false,
        index,
        title: deriveSideChatTabTitle({ index }),
        turns: [],
        activeTurnId: null,
        isStreaming: false,
        hasUnread: false,
        latestTurnStatus: null,
        latestTurnError: null,
        selectedTextAttachments: [],
        composerDraft: "",
        pendingRequests: [],
        createdAt: Date.now(),
      };
    },
    [threadId]
  );

  useEffect(() => {
    if (
      isControlledSideChats &&
      activeSideChatTabId &&
      resolvedSideChatTabs.some((t) => t.tabId === activeSideChatTabId)
    ) {
      setActiveTabId(activeSideChatTabId);
    }
  }, [isControlledSideChats, activeSideChatTabId, resolvedSideChatTabs]);

  useEffect(() => {
    if (!activeBackgroundAgentId) return;
    const targetTabId = backgroundAgentTabId(activeBackgroundAgentId);
    if (isControlledBgAgents) {
      if (
        resolvedBackgroundAgentTabs.some(
          (t) => (t.tabId || backgroundAgentTabId(t.conversationId)) === targetTabId
        )
      ) {
        setActiveTabId(targetTabId);
      }
      return;
    }
    if (initialTab === "backgroundAgent" || backgroundAgentFocusToken > 0) {
      setLocalBgAgentsByParent((prev) => {
        const existing = prev[parentScopeKey] ?? [];
        if (existing.some((t) => t.conversationId === activeBackgroundAgentId)) return prev;
        return {
          ...prev,
          [parentScopeKey]: [
            ...existing,
            { tabId: targetTabId, conversationId: activeBackgroundAgentId },
          ],
        };
      });
      setActiveTabId(targetTabId);
    }
  }, [
    isControlledBgAgents,
    activeBackgroundAgentId,
    backgroundAgentFocusToken,
    resolvedBackgroundAgentTabs,
    initialTab,
    parentScopeKey,
  ]);

  useEffect(() => {
    if (!sideChatContextMenu) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (sideChatContextMenuRef.current?.contains(target)) return;
      setSideChatContextMenu(null);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setSideChatContextMenu(null);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey, true);
    };
  }, [sideChatContextMenu]);

  useEffect(() => {
    if (initialTab) {
      if (initialTab === "sideChat") {
        if (isControlledSideChats) {
          const targetId =
            (activeSideChatTabId && resolvedSideChatTabs.some((t) => t.tabId === activeSideChatTabId)
              ? activeSideChatTabId
              : resolvedSideChatTabs[resolvedSideChatTabs.length - 1]?.tabId) ?? null;
          if (targetId) {
            setActiveTabId(targetId);
          }
          return;
        }
        setLocalSideChatsByParent((prev) => {
          const existing = prev[parentScopeKey] ?? [];
          if (existing.length > 0) {
            setActiveTabId(existing[existing.length - 1].tabId);
            return prev;
          }
          const created = createLocalSideChatTab(parentScopeKey, existing);
          setActiveTabId(created.tabId);
          return { ...prev, [parentScopeKey]: [created] };
        });
        return;
      }
      if (initialTab === "backgroundAgent") {
        if (activeBackgroundAgentId) {
          const targetTabId = backgroundAgentTabId(activeBackgroundAgentId);
          if (!isControlledBgAgents) {
            setLocalBgAgentsByParent((prev) => {
              const existing = prev[parentScopeKey] ?? [];
              if (existing.some((t) => t.conversationId === activeBackgroundAgentId)) return prev;
              return {
                ...prev,
                [parentScopeKey]: [
                  ...existing,
                  { tabId: targetTabId, conversationId: activeBackgroundAgentId },
                ],
              };
            });
          }
          setActiveTabId(targetTabId);
          return;
        }
        const lastBg = resolvedBackgroundAgentTabs[resolvedBackgroundAgentTabs.length - 1];
        if (lastBg) {
          setActiveTabId(lastBg.tabId || backgroundAgentTabId(lastBg.conversationId));
        }
        return;
      }
      const resolvedInitialTab = initialTab === "summary" ? "changes" : initialTab;
      setActiveTabId(resolvedInitialTab);
      setOpenTabs((prev) => {
        if (prev.some((t) => t.id === resolvedInitialTab)) return prev;
        if (resolvedInitialTab === "newTab") {
          return [
            { id: "newTab", kind: "newTab", title: "新标签页", icon: <GlobeIcon size={13} />, closable: true },
            ...prev,
          ];
        }
        if (resolvedInitialTab === "subagents") {
          return [
            ...prev,
            {
              id: "subagents",
              kind: "subagents",
              title: "子智能体",
              icon: <SubagentsTabIcon />,
              closable: true,
            },
          ];
        }
        return prev;
      });
    }
  }, [initialTab, initialTabRequestKey]);

  const activeTabObj = visibleTabs.find((t) => t.id === activeTabId) || visibleTabs[0];
  const activeKind = activeTabObj?.kind || "changes";
  const activeTab = activeKind === "files" ? "files" : "changes";
  const setActiveTab = (tab: "changes" | "files" | "summary") => {
    setActiveTabId(tab === "summary" ? "changes" : tab);
  };

  const handleAddNewTab = () => {
    const id = `newTab-${Date.now()}`;
    const newTab: WorkbenchTabItem = {
      id,
      kind: "newTab",
      title: "新标签页",
      icon: <GlobeIcon size={13} />,
      closable: true,
    };
    setOpenTabs((prev) => [newTab, ...prev]);
    setActiveTabId(id);
  };

  const handleOpenSideChatTab = () => {
    if (isControlledSideChats) {
      onOpenSideChat?.();
      return;
    }
    setLocalSideChatsByParent((prev) => {
      const existing = prev[parentScopeKey] ?? [];
      const created = createLocalSideChatTab(parentScopeKey, existing);
      setActiveTabId(created.tabId);
      return { ...prev, [parentScopeKey]: [...existing, created] };
    });
    onOpenSideChat?.();
  };

  const selectFallbackTabAfterClose = (closingId: string) => {
    if (activeTabId !== closingId) return;
    const idx = visibleTabs.findIndex((t) => t.id === closingId);
    const remaining = visibleTabs.filter((t) => t.id !== closingId);
    const fallback = remaining[Math.max(0, idx - 1)] || remaining[0];
    setActiveTabId(fallback?.id || "changes");
  };

  const performCloseSideChatTab = (tabId: string, options?: { skipConfirmation?: boolean }) => {
    selectFallbackTabAfterClose(tabId);
    if (sideChatContextMenu?.tabId === tabId) {
      setSideChatContextMenu(null);
    }
    if (isControlledSideChats) {
      void onCloseSideChatTab?.(tabId, options);
      return;
    }
    setLocalSideChatsByParent((prev) => ({
      ...prev,
      [parentScopeKey]: (prev[parentScopeKey] ?? []).filter((t) => t.tabId !== tabId),
    }));
  };

  const handleOpenBackgroundAgentTab = useCallback(
    (conversationId: string, displayName?: string | null) => {
      const targetTabId = backgroundAgentTabId(conversationId);
      if (isControlledBgAgents) {
        onOpenBackgroundAgentTab?.(conversationId, displayName ?? null);
        return;
      }
      setLocalBgAgentsByParent((prev) => {
        const existing = prev[parentScopeKey] ?? [];
        if (existing.some((t) => t.conversationId === conversationId)) return prev;
        return {
          ...prev,
          [parentScopeKey]: [
            ...existing,
            { tabId: targetTabId, conversationId, displayName: displayName ?? null },
          ],
        };
      });
      setActiveTabId(targetTabId);
      onOpenBackgroundAgentTab?.(conversationId, displayName ?? null);
    },
    [isControlledBgAgents, onOpenBackgroundAgentTab, parentScopeKey]
  );

  const handleSelectSubagent = useCallback(
    (conversationId: string | null, displayName?: string | null) => {
      if (selectedSubagentId === undefined) {
        setInternalSelectedSubagent({ id: conversationId, name: displayName ?? null });
      }
      onSelectSubagent?.(conversationId, displayName ?? null);
    },
    [selectedSubagentId, onSelectSubagent]
  );

  const handleSubagentOpenFile = useCallback(
    (filePath: string, line?: number) => {
      if (onOpenSideChatFile) {
        onOpenSideChatFile(filePath, line);
        return;
      }
      if (onSelectPreviewFile) {
        onSelectPreviewFile(filePath);
        setActiveTabId("files");
      }
    },
    [onOpenSideChatFile, onSelectPreviewFile]
  );

  const handleRequestCloseTab = (id: string) => {
    const closingTab = visibleTabs.find((t) => t.id === id);
    if (closingTab?.kind === "sideChat" && closingTab.sideChatRecord) {
      if (shouldConfirmSideChatClose(closingTab.sideChatRecord, readSkipSideChatCloseConfirmation())) {
        setPendingCloseSideChatTabId(closingTab.id);
        return;
      }
      performCloseSideChatTab(closingTab.id);
      return;
    }
    if (closingTab?.kind === "backgroundAgent" && closingTab.backgroundAgentId) {
      const targetConvId = closingTab.backgroundAgentId;
      selectFallbackTabAfterClose(closingTab.id);
      if (isControlledBgAgents) {
        onCloseBackgroundAgentTab?.(targetConvId);
      } else {
        setLocalBgAgentsByParent((prev) => ({
          ...prev,
          [parentScopeKey]: (prev[parentScopeKey] ?? []).filter(
            (t) => t.conversationId !== targetConvId
          ),
        }));
        onCloseBackgroundAgentTab?.(targetConvId);
      }
      return;
    }
    handleCloseTab(id);
  };

  const handleCloseTab = (id: string) => {
    const closingTab = openTabsRef.current.find((t) => t.id === id);
    openTabsRef.current = openTabsRef.current.filter((t) => t.id !== id);
    if (nativeBrowserSupported && closingTab?.kind === "browser") {
      openedNativeTabsRef.current.delete(id);
      openingNativeTabsRef.current.delete(id);
      void tauriInvoke("browser_tab_close", { tabId: id }).catch(() => {});
    }
    setOpenTabs((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (activeTabId === id) {
        const idx = prev.findIndex((t) => t.id === id);
        const fallback =
          next[Math.max(0, idx - 1)] ||
          next[0] || { id: "changes", kind: "changes", title: "变更", icon: <DiffIcon size={13} /> };
        setActiveTabId(fallback.id);
      }
      return next.length > 0
        ? next
        : [
            { id: "changes", kind: "changes", title: "变更", icon: <DiffIcon size={13} />, closable: false },
          ];
    });
  };

  const handleReloadBrowser = () => {
    if (activeKind !== "browser" || !activeTabObj) return;
    if (nativeBrowserSupported && openedNativeTabsRef.current.has(activeTabObj.id)) {
      void tauriInvoke("browser_tab_reload", { tabId: activeTabObj.id }).catch((err) => {
        showToast(`刷新内置浏览器失败：${String(err)}`);
      });
      return;
    }
    setBrowserReloadTokens((prev) => ({
      ...prev,
      [activeTabObj.id]: (prev[activeTabObj.id] || 0) + 1,
    }));
  };

  const navigateBrowserHistory = (direction: -1 | 1) => {
    if (activeKind !== "browser" || !activeTabObj) return;
    if (nativeBrowserSupported && openedNativeTabsRef.current.has(activeTabObj.id)) {
      void tauriInvoke("browser_tab_history", {
        tabId: activeTabObj.id,
        direction: direction < 0 ? "back" : "forward",
      }).catch((err) => {
        showToast(`历史导航失败：${String(err)}`);
      });
      return;
    }
    const history = activeTabObj.history || (activeTabObj.url ? [activeTabObj.url] : []);
    const currentIndex = activeTabObj.historyIndex ?? 0;
    const nextIndex = currentIndex + direction;
    if (nextIndex < 0 || nextIndex >= history.length) return;
    const url = history[nextIndex];
    let title = url;
    try {
      title = new URL(url).hostname || url;
    } catch {
      title = url;
    }
    setOpenTabs((prev) => prev.map((tab) =>
      tab.id === activeTabObj.id
        ? { ...tab, url, title, history, historyIndex: nextIndex }
        : tab
    ));
  };

  const handleNavigateUrl = (url: string, forceNewTab = false) => {
    let hostname = url;
    try {
      hostname = new URL(url).hostname || url;
    } catch {
      hostname = url;
    }
    if (!forceNewTab && activeKind === "browser" && activeTabObj) {
      if (activeTabObj.url === url) {
        handleReloadBrowser();
        return;
      }
      if (nativeBrowserSupported && openedNativeTabsRef.current.has(activeTabObj.id)) {
        void tauriInvoke("browser_tab_navigate", { tabId: activeTabObj.id, url }).catch((err) => {
          setOpenTabs((prev) => prev.map((tab) =>
            tab.id === activeTabObj.id ? { ...tab, browserError: String(err), loading: false } : tab
          ));
          showToast(`导航失败：${String(err)}`);
        });
      }
      openTabsRef.current = openTabsRef.current.map((tab) =>
        tab.id === activeTabObj.id ? { ...tab, url, title: hostname } : tab
      );
      setOpenTabs((prev) => prev.map((tab) => {
        if (tab.id !== activeTabObj.id) return tab;
        const history = tab.history || (tab.url ? [tab.url] : []);
        const index = tab.historyIndex ?? Math.max(0, history.length - 1);
        const nextHistory = [...history.slice(0, index + 1), url];
        return {
          ...tab,
          title: hostname,
          url,
          loading: true,
          browserError: null,
          history: nextHistory,
          historyIndex: nextHistory.length - 1,
        };
      }));
      return;
    }
    const browserId = `browser-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newTab: WorkbenchTabItem = {
      id: browserId,
      kind: "browser",
      title: hostname,
      url,
      loading: true,
      canGoBack: false,
      canGoForward: false,
      browserError: null,
      history: [url],
      historyIndex: 0,
      icon: <GlobeIcon size={13} />,
      closable: true,
    };
    setOpenTabs((prev) => [...prev, newTab]);
    setActiveTabId(browserId);
  };

  const activeHistoryIndex = activeTabObj?.historyIndex ?? 0;
  const canBrowserGoBack = activeKind === "browser" && (
    nativeBrowserSupported ? Boolean(activeTabObj?.canGoBack) : activeHistoryIndex > 0
  );
  const canBrowserGoForward = activeKind === "browser" && (
    nativeBrowserSupported
      ? Boolean(activeTabObj?.canGoForward)
      : activeHistoryIndex < (activeTabObj?.history?.length ?? 0) - 1
  );
  const recentBrowserTabs = openTabs
    .filter((tab) => tab.kind === "browser" && tab.url)
    .map((tab) => ({ id: tab.id, title: tab.title, url: tab.url as string }));

  const hasBrowserTabs = openTabs.some((tab) => tab.kind === "browser");
  const browserOccluded = browserToolbarPopoverOpen || browserDomOccluded;
  const browserOccludedRef = useRef(browserOccluded);
  browserOccludedRef.current = browserOccluded;
  const hasOpenBrowserPopover = () => {
    try {
      return Boolean(document.querySelector("[popover]:popover-open"));
    } catch {
      return false;
    }
  };
  const syncBrowserPopoverOcclusion = useCallback(() => {
    setBrowserToolbarPopoverOpen(hasOpenBrowserPopover());
  }, []);
  const nativeBrowserVisible = Boolean(
    nativeBrowserSupported && open && activeKind === "browser" && activeTabObj?.url && !browserOccluded
  );

  // Sync host `browser:state` and `browser:new-tab` events into workbench tabs
  useEffect(() => {
    if (!nativeBrowserSupported) return;
    let disposed = false;
    let offState: (() => void) | null = null;
    let offNewTab: (() => void) | null = null;

    void tauriListen<{
      tabId: string;
      url: string;
      title: string;
      loading: boolean;
      canGoBack: boolean;
      canGoForward: boolean;
      error?: string | null;
    }>("browser:state", (payload) => {
      if (disposed || !payload?.tabId) return;
      setOpenTabs((prev) =>
        prev.map((tab) => {
          if (tab.id !== payload.tabId) return tab;
          return {
            ...tab,
            url: payload.url || tab.url,
            title: payload.title || tab.title,
            loading: Boolean(payload.loading),
            canGoBack: Boolean(payload.canGoBack),
            canGoForward: Boolean(payload.canGoForward),
            browserError: payload.error ?? null,
          };
        })
      );
    }).then((unlisten) => {
      if (disposed) unlisten();
      else offState = unlisten;
    });

    void tauriListen<{ url?: string }>("browser:new-tab", (payload) => {
      if (disposed || !payload?.url) return;
      handleNavigateUrl(payload.url, true);
    }).then((unlisten) => {
      if (disposed) unlisten();
      else offNewTab = unlisten;
    });

    return () => {
      disposed = true;
      offState?.();
      offNewTab?.();
    };
  }, [nativeBrowserSupported]);

  // Detect any overlaying HTML dialog/modal/popover/settings surface to hide native child HWND
  useEffect(() => {
    if (!nativeBrowserSupported || !hasBrowserTabs) {
      setBrowserDomOccluded(false);
      setBrowserToolbarPopoverOpen(false);
      return;
    }
    const checkOccluded = () => {
      const popoverOpen = hasOpenBrowserPopover();
      const occluder = document.querySelector(
        'dialog[open], [role="dialog"]:not(.diff-drawer), [aria-modal="true"], [popover]:popover-open, [role="menu"]:not([popover]), .git-actions-menu, .token-usage-popover, aside.settings-left-nav, .quick-search-overlay, .modal-backdrop'
      );
      setBrowserToolbarPopoverOpen(popoverOpen);
      setBrowserDomOccluded(Boolean(occluder));
    };
    checkOccluded();
    const observer = new MutationObserver(checkOccluded);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["open", "class", "style", "aria-modal"],
    });
    document.addEventListener("toggle", checkOccluded, true);
    return () => {
      observer.disconnect();
      document.removeEventListener("toggle", checkOccluded, true);
    };
  }, [nativeBrowserSupported, hasBrowserTabs]);

  // Open, show/hide, and sync LogicalPosition/LogicalSize bounds for active native WebView2 tab
  useEffect(() => {
    if (!nativeBrowserSupported) return;
    if (!open || activeKind !== "browser" || !activeTabObj?.url) {
      if (openedNativeTabsRef.current.size > 0 || openingNativeTabsRef.current.size > 0) {
        void tauriInvoke("browser_tab_set_visible", { tabId: null, visible: false }).catch(() => {});
      }
      return;
    }

    const tabId = activeTabObj.id;
    const tabUrl = activeTabObj.url;
    let disposed = false;

    const readBounds = () => {
      const rect = browserHostRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0, width: 0, height: 0 };
      return {
        x: Math.max(0, Math.round(rect.left)),
        y: Math.max(0, Math.round(rect.top)),
        width: Math.max(0, Math.round(rect.width)),
        height: Math.max(0, Math.round(rect.height)),
      };
    };

    let rafId = 0;
    const syncBounds = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (
          disposed ||
          !browserMountedRef.current ||
          !openRef.current ||
          activeTabIdRef.current !== tabId ||
          browserOccludedRef.current ||
          !openedNativeTabsRef.current.has(tabId)
        ) {
          return;
        }
        const bounds = readBounds();
        void tauriInvoke("browser_tab_set_bounds", { tabId, bounds }).catch(() => {});
      });
    };

    const reconcileVisibility = async (targetTabId: string) => {
      const activeNow = openTabsRef.current.find((t) => t.id === activeTabIdRef.current);
      const shouldShowThis = Boolean(
        browserMountedRef.current &&
        openRef.current &&
        activeTabIdRef.current === targetTabId &&
        !browserOccludedRef.current &&
        openedNativeTabsRef.current.has(targetTabId)
      );
      if (shouldShowThis) {
        await tauriInvoke("browser_tab_set_visible", { tabId: targetTabId, visible: true });
        if (
          browserMountedRef.current &&
          openRef.current &&
          activeTabIdRef.current === targetTabId &&
          !browserOccludedRef.current &&
          openedNativeTabsRef.current.has(targetTabId)
        ) {
          await tauriInvoke("browser_tab_set_visible", { tabId: null, visible: true });
          syncBounds();
        }
      } else if (
        !browserMountedRef.current ||
        !openRef.current ||
        browserOccludedRef.current ||
        activeNow?.kind !== "browser"
      ) {
        await tauriInvoke("browser_tab_set_visible", { tabId: null, visible: false });
        if (openedNativeTabsRef.current.has(targetTabId)) {
          await tauriInvoke("browser_tab_set_visible", { tabId: targetTabId, visible: false });
        }
      } else {
        await tauriInvoke("browser_tab_set_visible", { tabId: targetTabId, visible: false });
        if (activeNow && openedNativeTabsRef.current.has(activeNow.id)) {
          await tauriInvoke("browser_tab_set_visible", { tabId: activeNow.id, visible: true });
          if (
            browserMountedRef.current &&
            openRef.current &&
            activeTabIdRef.current === activeNow.id &&
            !browserOccludedRef.current
          ) {
            await tauriInvoke("browser_tab_set_visible", { tabId: null, visible: true });
          }
        }
      }
    };

    if (!openedNativeTabsRef.current.has(tabId) && !openingNativeTabsRef.current.has(tabId)) {
      openingNativeTabsRef.current.add(tabId);
      const initialBounds = readBounds();
      void (async () => {
        try {
          await tauriInvoke("browser_tab_open", { tabId, url: tabUrl, bounds: initialBounds });
          openingNativeTabsRef.current.delete(tabId);
          const latestTab = openTabsRef.current.find((t) => t.id === tabId);
          if (!latestTab || latestTab.kind !== "browser") {
            openedNativeTabsRef.current.delete(tabId);
            await tauriInvoke("browser_tab_close", { tabId }).catch(() => {});
            return;
          }
          openedNativeTabsRef.current.add(tabId);
          if (latestTab.url && latestTab.url !== tabUrl) {
            try {
              await tauriInvoke("browser_tab_navigate", { tabId, url: latestTab.url });
            } catch (navErr) {
              if (browserMountedRef.current) {
                setOpenTabs((prev) =>
                  prev.map((tab) =>
                    tab.id === tabId ? { ...tab, browserError: String(navErr), loading: false } : tab
                  )
                );
                showToast(`导航失败：${String(navErr)}`);
              }
            }
            const afterNavTab = openTabsRef.current.find((t) => t.id === tabId);
            if (!afterNavTab || afterNavTab.kind !== "browser") {
              openedNativeTabsRef.current.delete(tabId);
              await tauriInvoke("browser_tab_close", { tabId }).catch(() => {});
              return;
            }
          }
          await reconcileVisibility(tabId).catch(() => {});
        } catch (err) {
          openingNativeTabsRef.current.delete(tabId);
          if (browserMountedRef.current) {
            setOpenTabs((prev) =>
              prev.map((tab) =>
                tab.id === tabId ? { ...tab, loading: false, browserError: String(err) } : tab
              )
            );
          }
        }
      })();
    } else if (openedNativeTabsRef.current.has(tabId)) {
      void reconcileVisibility(tabId).catch(() => {});
    }

    const hostEl = browserHostRef.current;
    const resizeObserver = hostEl && typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(syncBounds)
      : null;
    if (hostEl && resizeObserver) resizeObserver.observe(hostEl);
    window.addEventListener("resize", syncBounds);

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", syncBounds);
    };
  }, [nativeBrowserSupported, open, activeKind, activeTabObj?.id, activeTabObj?.url, browserOccluded, isFullWidth]);

  // Ensure native child WebViews are hidden if DiffDrawer unmounts
  useEffect(() => {
    browserMountedRef.current = true;
    return () => {
      browserMountedRef.current = false;
      if (nativeBrowserSupported && (openedNativeTabsRef.current.size > 0 || openingNativeTabsRef.current.size > 0)) {
        void tauriInvoke("browser_tab_set_visible", { tabId: null, visible: false }).catch(() => {});
      }
    };
  }, [nativeBrowserSupported]);

  // Changes state
  const [requestedDiffMode, setDiffMode] = useState<"lastTurn" | "working" | "unstaged" | "staged" | "branch" | "commits">(
    "working"
  );
  const lastTurnOnly = !gitPreferencesReady || gitPreferences["git-review-mode"] === "last-turn-only";
  const diffMode = lastTurnOnly ? "lastTurn" : requestedDiffMode;
  const [diffLayout, setDiffLayout] = useState<"unified" | "split">("unified");
  const baseBranchScope = JSON.stringify([connectionIdentity, threadId ?? null, cwd]);
  const [baseBranches, setBaseBranches] = useState(() => new Map<string, string>());
  const baseBranch = baseBranches.get(baseBranchScope) || gitStatus?.defaultBranch || "";
  const setBaseBranch = useCallback((branch: string) => {
    setBaseBranches(current => {
      if ((current.get(baseBranchScope) ?? "") === branch) return current;
      const next = new Map(current);
      if (branch) next.set(baseBranchScope, branch);
      else next.delete(baseBranchScope);
      return next;
    });
  }, [baseBranchScope]);
  const appliedReviewScopeRef = useRef<string | null>(null);
  const appliedReviewTargetRef = useRef<typeof reviewTarget>(null);
  useEffect(() => {
    if (!reviewTarget || reviewTarget.cwd !== cwd) {
      if (appliedReviewScopeRef.current && appliedReviewScopeRef.current !== baseBranchScope) {
        appliedReviewScopeRef.current = null;
        setDiffMode("working");
        setSelectedFile(null);
      }
      return;
    }
    appliedReviewScopeRef.current = baseBranchScope;
    setDiffMode(reviewTarget.baseBranch ? "branch" : "working");
    if (appliedReviewTargetRef.current !== reviewTarget) {
      appliedReviewTargetRef.current = reviewTarget;
      setBaseBranch(reviewTarget.baseBranch || "");
    }
    setDiffLayout("split");
    setSelectedFile(null);
  }, [reviewTarget, cwd, baseBranchScope, setBaseBranch]);
  const [selectedFile, setSelectedFile] = useState<string | null>(
    selectedPreviewFile ?? null
  );
  const [viewedFiles, setViewedFiles] = useState<Record<string, boolean>>({});
  const [wordWrap, setWordWrap] = useState<boolean>(false);
  const [hideWhitespace, setHideWhitespace] = useState(false);
  const [scopedDiffContent, setDiffContent] = useState<string>("");
  const [loadingScopedDiff, setLoadingDiff] = useState(false);

  useEffect(() => {
    if (selectedPreviewFile !== undefined) {
      setSelectedFile(selectedPreviewFile);
      if (selectedPreviewFile) {
        onSelectPreviewFile?.(selectedPreviewFile);
      }
    }
  }, [selectedPreviewFile]);

  // Inline line review comment state
  const [commentLineIdx, setCommentLineIdx] = useState<number | null>(null);
  const [commentText, setCommentText] = useState("");
  useEffect(() => {
    setCommentLineIdx(null);
    setCommentText("");
  }, [selectedFile, diffMode, cwd]);

  // Commit / Push / PR state
  const [commitMessage, setCommitMessage] = useState("");
  const [committing, setCommitting] = useState(false);
  const [indexWriting, setIndexWriting] = useState(false);
  const gitWritePendingRef = useRef(false);
  const gitContextRef = useRef({ cwd, connectionIdentity, open });
  if (gitContextRef.current.cwd !== cwd || gitContextRef.current.connectionIdentity !== connectionIdentity || gitContextRef.current.open !== open) gitContextRef.current = { cwd, connectionIdentity, open };
  const [pushing, setPushing] = useState(false);
  const [generationKind, setGenerationKind] = useState<GitGenerationMode | null>(null);
  const generationRef = useRef<{ controller: AbortController; mode: GitGenerationMode } | null>(null);
  const generationMountedRef = useRef(true);
  const commitDraftRef = useRef(commitMessage); commitDraftRef.current = commitMessage;
  const [diffsCollapsed, setDiffsCollapsed] = useState(false);
  const [sourceMenuPos, setSourceMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [optionsMenuPos, setOptionsMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [gitMenuPos, setGitMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [forceWithLease, setForceWithLease] = useState(gitPreferences["git-always-force-push"]);
  const [showCommitModal, setShowCommitModal] = useState(false);
  const [showPrModal, setShowPrModal] = useState(false);
  const [showBranchModal, setShowBranchModal] = useState(false);
  const [newBranchName, setNewBranchName] = useState("");
  const [creatingBranch, setCreatingBranch] = useState(false);
  const [shortcutGitCwd, setShortcutGitCwd] = useState<string | null>(null);
  const commitInputRef = useRef<HTMLInputElement | null>(null);
  const prTitleInputRef = useRef<HTMLInputElement | null>(null);
  const branchInputRef = useRef<HTMLInputElement | null>(null);
  const gitActionsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const gitModalReturnFocusRef = useRef<HTMLElement | null>(null);
  const handledShortcutRef = useRef<number | null>(null);
  const [shortcutFocus, setShortcutFocus] = useState<{ target: "commit" | "pr"; cwd: string } | null>(null);
  const [prTitle, setPrTitle] = useState("");
  const [prBody, setPrBody] = useState("");
  const prDraftRef = useRef({ title: prTitle, body: prBody }); prDraftRef.current = { title: prTitle, body: prBody };
  const [prDraft, setPrDraft] = useState(gitPreferences["git-create-pull-request-as-draft"]);
  useEffect(() => { setForceWithLease(gitPreferences["git-always-force-push"]); }, [gitPreferences["git-always-force-push"]]);
  useEffect(() => { setPrDraft(gitPreferences["git-create-pull-request-as-draft"]); }, [gitPreferences["git-create-pull-request-as-draft"]]);
  const [creatingPr, setCreatingPr] = useState(false);
  const gitWriteBusy = committing || pushing || indexWriting || creatingPr || creatingBranch || generationKind !== null;
  const [gitToast, setGitToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const positionReviewPopover = (
    event: React.MouseEvent<HTMLButtonElement>,
    setter: (pos: { top: number; left: number }) => void,
    menuWidth: number,
    align: "left" | "right" = "right"
  ) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const rawLeft = align === "left" ? rect.left : rect.right - menuWidth;
    const left = Math.max(8, Math.min(rawLeft, vw - menuWidth - 8));
    setter({ top: rect.bottom + 4, left });
  };
  const restoreGitModalFocus = useCallback(() => {
    const target = gitModalReturnFocusRef.current;
    gitModalReturnFocusRef.current = null;
    if (typeof requestAnimationFrame !== "undefined") {
      requestAnimationFrame(() => {
        if (target && target.isConnected) target.focus();
        else gitActionsTriggerRef.current?.focus();
      });
    }
  }, []);
  const openGitModal = useCallback((kind: "commit" | "pr" | "branch") => {
    const activeEl = typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
    gitModalReturnFocusRef.current = activeEl && activeEl !== document.body ? activeEl : gitActionsTriggerRef.current;
    if (kind === "commit") {
      setShowPrModal(false);
      setShowBranchModal(false);
      setShowCommitModal(true);
    } else if (kind === "pr") {
      setShowCommitModal(false);
      setShowBranchModal(false);
      setShowPrModal(true);
    } else {
      setShowCommitModal(false);
      setShowPrModal(false);
      setNewBranchName((prev) => prev || gitPreferences["git-branch-prefix"] || "");
      setShowBranchModal(true);
    }
  }, [gitPreferences]);
  const closeGitModal = useCallback((kind: "commit" | "pr" | "branch") => {
    if (kind === "commit") setShowCommitModal(false);
    else if (kind === "pr") setShowPrModal(false);
    else setShowBranchModal(false);
    restoreGitModalFocus();
  }, [restoreGitModalFocus]);
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);
  useEffect(() => {
    const activeKindModal = showCommitModal ? "commit" : showPrModal ? "pr" : showBranchModal ? "branch" : null;
    if (!activeKindModal || typeof document === "undefined") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeGitModal(activeKindModal);
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [showCommitModal, showPrModal, showBranchModal, closeGitModal]);
  useEffect(() => {
    if (showCommitModal) commitInputRef.current?.focus();
  }, [showCommitModal]);
  useEffect(() => {
    if (showPrModal) prTitleInputRef.current?.focus();
  }, [showPrModal]);
  useEffect(() => {
    if (showBranchModal) branchInputRef.current?.focus();
  }, [showBranchModal]);
  useEffect(() => {
    generationRef.current?.controller.abort(); generationRef.current = null; setGenerationKind(null);
  }, [cwd, connectionIdentity, open]);
  useEffect(() => { generationMountedRef.current = true; return () => { generationMountedRef.current = false; generationRef.current?.controller.abort(); }; }, []);
  useEffect(() => { if (!showPrModal && generationRef.current?.mode === "pull_request") generationRef.current.controller.abort(); }, [showPrModal]);
  useEffect(() => { if (!showCommitModal && generationRef.current?.mode === "commit") generationRef.current.controller.abort(); }, [showCommitModal]);

  // Files & Editor state
  const [currentDir, setCurrentDir] = useState<string>(cwd);
  const revealedRoot = directoryReveal?.cwd === cwd ? directoryReveal.root : undefined;
  const fileTreeRoots = useMemo(() => Array.from(new Set([cwd, ...(workspaceRoots ?? []), revealedRoot].filter((root): root is string => !!root))), [cwd, workspaceRoots, revealedRoot]);
  const [dirEntries, setDirEntries] = useState<DirectoryEntryItem[]>([]);
  const [fileFilterQuery, setFileFilterQuery] = useState("");
  const [fileSearchHits, setFileSearchHits] = useState<WorkspaceFileHit[]>([]);
  const [fileSearchLoading, setFileSearchLoading] = useState(false);
  const [fileSearchError, setFileSearchError] = useState<string | null>(null);
  const [filePreview, setFilePreview] = useState<(FilePreviewResult & { ownerCwd?: string }) | null>(null);
  const [activeReviewFinding, setActiveReviewFinding] = useState<ModelReviewComment | null>(null);
  const fileEditorRef = useRef<HTMLTextAreaElement | null>(null);
  const filePreviewPaneRef = useRef<HTMLDivElement | null>(null);
  const codePreviewRef = useRef<HTMLDivElement | null>(null);
  const [fileEditMode, setFileEditMode] = useState(false);
  const [previewFocusRequest, setPreviewFocusRequest] = useState<{
    context: typeof gitContextRef.current; request: number; path: string; line?: number; endLine?: number;
  } | null>(null);
  const [highlightedFileRange, setHighlightedFileRange] = useState<{
    path: string; start: number; end: number;
  } | null>(null);
  const effectivePropLineRange = useMemo(() => {
    if (previewLineRange && Number.isFinite(previewLineRange.start) && previewLineRange.start >= 1) {
      const start = Math.floor(previewLineRange.start);
      const end =
        previewLineRange.end != null && Number.isFinite(previewLineRange.end) && previewLineRange.end >= start
          ? Math.floor(previewLineRange.end)
          : start;
      return { start, end };
    }
    if (typeof previewLine === "number" && Number.isFinite(previewLine) && previewLine >= 1) {
      const line = Math.floor(previewLine);
      return { start: line, end: line };
    }
    return null;
  }, [previewLineRange, previewLine]);
  const [editedContent, setEditedContent] = useState<string>("");
  const [inFileSearch, setInFileSearch] = useState("");
  const [inFileSearchIdx, setInFileSearchIdx] = useState(-1);
  const inFileSearchMatches = useMemo(() => {
    const query = inFileSearch.trim() ? inFileSearch.toLowerCase() : "";
    if (!query || !filePreview || filePreview.isBinary || filePreview.isImage) return [] as number[];
    const haystack = editedContent.toLowerCase();
    const offsets: number[] = [];
    let pos = 0;
    while (pos <= haystack.length - query.length) {
      const idx = haystack.indexOf(query, pos);
      if (idx === -1) break;
      offsets.push(idx);
      pos = idx + Math.max(1, query.length);
    }
    return offsets;
  }, [inFileSearch, editedContent, filePreview]);
  useEffect(() => {
    setInFileSearchIdx(-1);
  }, [inFileSearch, filePreview?.path]);
  const jumpToInFileMatch = useCallback((direction: 1 | -1, focusEditor: boolean) => {
    if (!inFileSearchMatches.length) return;
    const editor = fileEditorRef.current;
    if (!editor) return;
    const total = inFileSearchMatches.length;
    const validCurrent = inFileSearchIdx >= 0 && inFileSearchIdx < total ? inFileSearchIdx : -1;
    const nextIdx =
      validCurrent < 0
        ? direction > 0
          ? 0
          : total - 1
        : (validCurrent + direction + total) % total;
    const start = inFileSearchMatches[nextIdx];
    const end = start + inFileSearch.length;
    setInFileSearchIdx(nextIdx);
    if (focusEditor) {
      editor.focus({ preventScroll: true });
    }
    editor.setSelectionRange(start, end);
    const lineIndex = editedContent.slice(0, start).split("\n").length - 1;
    const lineHeight = parseFloat(window.getComputedStyle(editor).lineHeight);
    if (Number.isFinite(lineHeight) && lineHeight > 0) {
      const viewportOffset = editor.clientHeight > 0 ? editor.clientHeight / 3 : lineHeight * 2;
      editor.scrollTop = Math.max(0, lineIndex * lineHeight - viewportOffset);
    }
  }, [inFileSearchMatches, inFileSearchIdx, inFileSearch, editedContent]);
  const [isDirty, setIsDirty] = useState(false);
  const [savingFile, setSavingFile] = useState(false);
  const previewRequestRef = useRef(0);
  const editRevisionRef = useRef(0);
  const savePromiseRef = useRef<Promise<boolean> | null>(null);
  const closePromiseRef = useRef<Promise<void> | null>(null);
  const editedContentRef = useRef(editedContent);
  const editorOpenRef = useRef(open);
  editorOpenRef.current = open;
  const [discardConfirmation, setDiscardConfirmation] = useState(false);
  const discardResolverRef = useRef<((discard: boolean) => void) | null>(null);
  useEffect(() => {
    setDiscardConfirmation(false);
    return () => {
      ++previewRequestRef.current;
      discardResolverRef.current?.(false);
      discardResolverRef.current = null;
    };
  }, [cwd, open, connectionIdentity]);
  const [dirLoading, setDirLoading] = useState(false);
  const [dirError, setDirError] = useState<string | null>(null);
  const isDirtyRef = useRef(isDirty);
  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);
  const filePreviewRef = useRef(filePreview);
  useEffect(() => {
    filePreviewRef.current = filePreview;
  }, [filePreview]);
  useEffect(() => () => {
    ++previewRequestRef.current;
    gitContextRef.current = { cwd: "", connectionIdentity: "", open: false };
  }, []);
  const [watchActive, setWatchActive] = useState(false);
  const [explorerDraft, setExplorerDraft] = useState<ExplorerDraft | null>(null);
  const [explorerBusy, setExplorerBusy] = useState(false);
  const dirLoadSeqRef = useRef(0);

  const whitespaceFiltered = hideWhitespace && diffMode !== "lastTurn";
  const showingComparison = whitespaceFiltered || diffMode === "branch" || diffMode === "commits";
  const needsBaseBranch = diffMode === "branch" || diffMode === "commits";
  const historyScope = JSON.stringify([baseBranchScope, baseBranch]);
  const historyRequest = useMemo(() => {
    if (!open || activeTab !== "changes" || diffMode !== "commits" || !cwd || !baseBranch) return null;
    return { cwd, baseBranch, limit: 100 };
  }, [open, activeTab, diffMode, cwd, baseBranch, historyScope, gitStatus]);
  const [historyResult, setHistoryResult] = useState<{
    request: NonNullable<typeof historyRequest>;
    commits: GitCommitInfo[];
    error?: string;
  } | null>(null);
  const history = historyResult?.request === historyRequest ? historyResult : null;
  const [commitSelection, setCommitSelection] = useState<{ scope: string; hash: string } | null>(null);
  const selectedCommitHash = commitSelection?.scope === historyScope &&
    history?.commits.some(commit => commit.hash === commitSelection.hash) ? commitSelection.hash : "";

  useEffect(() => {
    if (!historyRequest) return;
    let disposed = false;
    invoke<GitCommitInfo[]>("git_log_commits", historyRequest)
      .then(commits => { if (!disposed) setHistoryResult({ request: historyRequest, commits }); })
      .catch(error => { if (!disposed) setHistoryResult({ request: historyRequest, commits: [], error: String(error) }); });
    return () => { disposed = true; };
  }, [historyRequest]);

  const comparisonRequest = useMemo(() => {
    if (!open || activeTab !== "changes" || !cwd || (needsBaseBranch && !baseBranch)) return null;
    if (diffMode === "commits") return selectedCommitHash
      ? { command: "git_commit_diff", args: { cwd, commitHash: selectedCommitHash, hideWhitespace } } : null;
    if (diffMode !== "branch") return whitespaceFiltered
      ? { command: "git_filtered_worktree_comparison", args: { cwd, staged: diffMode === "staged", unstaged: diffMode === "unstaged" } } : null;
    const reviewBaseCommit = reviewTarget?.cwd === cwd && reviewTarget.baseBranch === baseBranch
      ? reviewTarget.mergeBase : null;
    return { command: "git_branch_comparison", args: { cwd, baseBranch, reviewBaseCommit, hideWhitespace } };
  }, [open, activeTab, diffMode, cwd, baseBranch, reviewTarget, gitStatus, baseBranchScope, selectedCommitHash, needsBaseBranch, hideWhitespace, whitespaceFiltered]);
  const [comparisonResult, setComparisonResult] = useState<{
    request: NonNullable<typeof comparisonRequest>;
    files: { path: string; status: string; patch: string }[];
    error?: string;
  } | null>(null);
  const comparison = comparisonResult?.request === comparisonRequest ? comparisonResult : null;
  const comparisonPending = Boolean(comparisonRequest && !comparison);
  const comparisonPatch = useMemo(() => {
    if (!comparison) return "";
    return comparison.files.find(file => file.path === selectedFile)?.patch
      ?? comparison.files.map(file => file.patch).join("");
  }, [comparison, selectedFile]);
  const diffContent = showingComparison ? comparisonPatch : scopedDiffContent;
  const loadingDiff = showingComparison ? comparisonPending : loadingScopedDiff;

  useEffect(() => {
    if (!comparisonRequest) return;
    let disposed = false;
    invoke<NonNullable<typeof comparisonResult>["files"]>(comparisonRequest.command, comparisonRequest.args)
      .then(files => { if (!disposed) setComparisonResult({ request: comparisonRequest, files }); })
      .catch(error => { if (!disposed) setComparisonResult({ request: comparisonRequest, files: [], error: String(error) }); });
    return () => { disposed = true; };
  }, [comparisonRequest]);

  const displayedEntries = useMemo(() => {
    if (diffMode === "lastTurn") return [];
    const list = gitStatus?.entries || [];
    if (showingComparison) {
      const worktreeEntries = new Map((diffMode === "commits" ? [] : list).map(entry => [entry.path, entry]));
      return (comparison?.files ?? []).map(({ path, status }) => {
        const local = worktreeEntries.get(path);
        return {
          path,
          status,
          staged: local?.staged ?? false,
          unstaged: local?.unstaged ?? false,
          untracked: local?.untracked ?? false,
        };
      });
    }
    if (diffMode === "staged") {
      return list.filter((e) => e.staged);
    }
    if (diffMode === "unstaged") {
      return list.filter((e) => e.unstaged || e.untracked);
    }
    return list;
  }, [gitStatus, diffMode, comparison, showingComparison]);
  const fsWatchTimerRef = useRef<number | null>(null);
  const lastExternalPreviewRequestRef = useRef<string | null>(null);
  const lastDirectoryRevealRef = useRef<typeof directoryReveal>(null);
  const appServerConnectedRef = useRef<boolean | null>(null);
  const [watchEpoch, setWatchEpoch] = useState(0);

  const prevCwdRef = useRef(cwd);
  useEffect(() => {
    const prevCwd = prevCwdRef.current;
    prevCwdRef.current = cwd;
    if (prevCwd !== cwd) {
      commitDraftRef.current = "";
      setCommitMessage("");
      prDraftRef.current = { title: "", body: "" };
      setPrTitle("");
      setPrBody("");
      setShowCommitModal(false);
      setShowPrModal(false);
      setShowBranchModal(false);
      setNewBranchName("");
      setSelectedTreePath(null);
      if (!isDirtyRef.current && filePreviewRef.current) {
        ++previewRequestRef.current;
        filePreviewRef.current = null;
        editedContentRef.current = "";
        setFilePreview(null);
        setEditedContent("");
        setIsDirty(false);
        setInFileSearch("");
      }
    }
    if (cwd) {
      setCurrentDir(cwd);
      setDirEntries([]);
      setExplorerDraft(null);
    }
  }, [cwd]);

  useEffect(() => { setDirEntries([]); }, [connectionIdentity]);

  useEffect(() => {
    if (!fileTreeRoots.includes(currentDir)) setCurrentDir(cwd);
  }, [fileTreeRoots, currentDir, cwd]);

  useEffect(() => {
    if (!open || activeTab !== "changes" || !cwd) return;
    if (showingComparison) return;
    if (!gitPreferencesReady) { setDiffContent("Git 设置尚未读取，请在设置中重新读取。"); setLoadingDiff(false); return; }
    let disposed = false;
    if (diffMode === "lastTurn") {
      if (recordedTurnDiff) { setDiffContent(recordedTurnDiff); setLoadingDiff(false); return; }
      setLoadingDiff(true);
      const turnsList = Array.isArray(turns) ? turns : [];
      const lastTurnWithChanges = [...turnsList].reverse().find((t) =>
        (t.items || []).some((i) => i.type === "fileChange" || i.type === "diff")
      );
      if (!lastTurnWithChanges) {
        setDiffContent("本轮暂无文件改动记录。");
        setLoadingDiff(false);
        return;
      }
      const diffPieces: string[] = [];
      for (const item of lastTurnWithChanges.items || []) {
        if (item.type === "fileChange" && Array.isArray((item as any).changes)) {
          for (const ch of (item as any).changes) {
            if (ch?.diff) {
              if (!selectedFile || ch.path === selectedFile) {
                diffPieces.push(ch.diff);
              }
            }
          }
        }
      }
      setDiffContent(diffPieces.join("\n\n") || "本轮选定文件无差异文本。");
      setLoadingDiff(false);
      return;
    }
    const filePath = (diffMode === "staged" || diffMode === "unstaged") &&
      !displayedEntries.some(entry => entry.path === selectedFile) ? null : selectedFile;
    setLoadingDiff(true);
    invoke<string>("git_diff", {
      cwd,
      filePath,
      previousFilePath: diffMode === "unstaged" ? null : gitStatus?.entries?.find(entry => entry.path === filePath)?.previousPath ?? null,
      staged: diffMode === "staged",
      unstaged: diffMode === "unstaged",
      baseBranch: null,
      reviewBaseCommit: null,
    })
      .then((res) => { if (!disposed) setDiffContent(res); })
      .catch((err) => { if (!disposed) setDiffContent(`Error loading diff: ${String(err)}`); })
      .finally(() => { if (!disposed) setLoadingDiff(false); });
    return () => { disposed = true; };
  }, [open, activeTab, cwd, selectedFile, diffMode, gitStatus, turns, gitPreferencesReady, recordedTurnDiff, displayedEntries, showingComparison]);

  /**
   * List one directory: app-server `fs/readDirectory` first, then the legacy
   * local `fs_list_dir` command so browsing keeps working offline.
   */
  const refreshDirectory = useCallback(async (dir: string) => {
    if (!dir) return;
    const seq = dirLoadSeqRef.current + 1;
    dirLoadSeqRef.current = seq;
    setDirLoading(true);
    // The legacy listing is both the offline fallback and the size/mtime
    // source: `fs/readDirectory` only reports names and types.
    const legacyEntriesPromise = invoke<DirectoryEntryItem[]>("fs_list_dir", {
      path: dir,
      showHidden: true,
    }).catch((legacyError) => {
      console.warn("fs_list_dir failed:", legacyError);
      return null;
    });
    try {
      let entries: DirectoryEntryItem[];
      try {
        const protocolEntries = await fsReadDirectory(dir);
        entries = toDirectoryEntryItems(dir, protocolEntries);
        const legacyEntries = await legacyEntriesPromise;
        if (legacyEntries) {
          const byPath = new Map(legacyEntries.map((entry) => [entry.path, entry]));
          entries = entries.map((entry) => {
            const legacy = byPath.get(entry.path);
            return legacy
              ? { ...entry, size: legacy.size, mtimeMs: legacy.mtimeMs }
              : entry;
          });
        }
      } catch (protocolError) {
        console.warn(
          "fs/readDirectory unavailable, falling back to fs_list_dir:",
          protocolError
        );
        const legacyEntries = await legacyEntriesPromise;
        if (!legacyEntries) throw protocolError;
        entries = legacyEntries;
      }
      if (seq !== dirLoadSeqRef.current) return;
      setDirEntries(entries);
      setDirError(null);
    } catch (listingError) {
      console.warn("directory listing failed:", listingError);
      if (seq !== dirLoadSeqRef.current) return;
      setDirEntries([]);
      setDirError(String(listingError));
    } finally {
      if (seq === dirLoadSeqRef.current) setDirLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open || activeTab !== "files" || !currentDir) return;
    void refreshDirectory(currentDir);
    return () => { ++dirLoadSeqRef.current; };
  }, [open, activeTab, currentDir, connectionIdentity, refreshDirectory, watchEpoch]);

  // Re-arm `fs/watch` when app-server reconnects (watches are connection-scoped).
  useEffect(() => {
    if (!open || activeTab !== "files") return;
    let disposed = false;
    let unlisten: (() => void) | null = null;
    tauriListen<{ connected?: boolean }>("app-server:status", (status) => {
      if (disposed) return;
      const connected = Boolean(status?.connected);
      if (connected && appServerConnectedRef.current !== true) {
        setWatchEpoch((epoch) => epoch + 1);
      }
      appServerConnectedRef.current = connected;
    })
      .then((fn) => {
        if (disposed) {
          fn();
          return;
        }
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      if (unlisten) unlisten();
    };
  }, [open, activeTab]);

  // Live refresh: `fs/watch` on the current directory, debounced `fs/changed`.
  useEffect(() => {
    if (!open || activeTab !== "files" || !currentDir) return;
    let disposed = false;
    let stopWatch: FsUnwatch | null = null;
    setWatchActive(false);

    fsWatchPath(currentDir, (event) => {
      if (disposed) return;
      if (fsWatchTimerRef.current !== null) {
        window.clearTimeout(fsWatchTimerRef.current);
      }
      fsWatchTimerRef.current = window.setTimeout(() => {
        fsWatchTimerRef.current = null;
        if (!disposed) {
          void refreshDirectory(currentDir);
          const currentPreview = filePreviewRef.current;
          if (currentPreview && !isDirtyRef.current) {
            const curPath = currentPreview.path.replace(/\\/g, "/").toLowerCase();
            const paths = event?.changedPaths || [];
            const isTargetChanged = paths.length === 0 || paths.some((p) => p.replace(/\\/g, "/").toLowerCase() === curPath);
            if (isTargetChanged) {
              void openFilePreview(currentPreview.path, { silent: true });
            }
          }
        }
      }, 300);
    })
      .then((unwatch) => {
        if (disposed) {
          void unwatch();
          return;
        }
        stopWatch = unwatch;
        setWatchActive(true);
      })
      .catch((watchError) => {
        console.warn("fs/watch unavailable for directory:", currentDir, watchError);
        if (!disposed) setWatchActive(false);
      });

    return () => {
      disposed = true;
      setWatchActive(false);
      if (fsWatchTimerRef.current !== null) {
        window.clearTimeout(fsWatchTimerRef.current);
        fsWatchTimerRef.current = null;
      }
      if (stopWatch) void stopWatch();
    };
  }, [open, activeTab, currentDir, connectionIdentity, refreshDirectory, watchEpoch]);

  // Expanded folders no longer replace currentDir; watch an opened nested file
  // independently so external edits retain the existing clean-preview refresh.
  useEffect(() => {
    const path = filePreview?.path;
    if (!open || activeTab !== "files" || !path || parentFsPath(path) === currentDir) return;
    let disposed = false;
    let stopWatch: FsUnwatch | null = null;
    fsWatchPath(path, () => {
      if (!disposed && filePreviewRef.current?.path === path && !isDirtyRef.current) void openFilePreview(path, { silent: true });
    }).then(unwatch => { if (disposed) void unwatch(); else stopWatch = unwatch; }).catch(() => {});
    return () => { disposed = true; if (stopWatch) void stopWatch(); };
  }, [open, activeTab, filePreview?.path, currentDir, connectionIdentity, watchEpoch]);

  useEffect(() => {
    if (!open || activeTab !== "files" || !currentDir) return;
    const q = fileFilterQuery.trim();
    if (!q) {
      setFileSearchHits([]);
      setFileSearchLoading(false);
      setFileSearchError(null);
      return;
    }
    let disposed = false;
    setFileSearchHits([]);
    setFileSearchLoading(true);
    setFileSearchError(null);
    invoke<WorkspaceFileHit[]>("fs_search_files", { cwd: currentDir, query: q, limit: 35 })
      .then((hits) => { if (!disposed) setFileSearchHits(hits); })
      .catch(error => { if (!disposed) setFileSearchError(String(error)); })
      .finally(() => { if (!disposed) setFileSearchLoading(false); });
    return () => { disposed = true; };
  }, [open, activeTab, currentDir, connectionIdentity, fileFilterQuery]);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
    }
    setGitToast(msg);
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setGitToast(null);
    }, 3200);
  }, []);

  const handleStage = async (filePath?: string) => {
    if (gitWritePendingRef.current || generationRef.current) return;
    const context = gitContextRef.current;
    gitWritePendingRef.current = true;
    setIndexWriting(true);
    try {
      await invoke("git_stage", { cwd: context.cwd, filePath: filePath ?? null });
      if (context === gitContextRef.current) onRefreshGit();
    } catch (e) {
      if (context === gitContextRef.current) showToast(`暂存失败: ${String(e)}`);
    } finally {
      gitWritePendingRef.current = false;
      setIndexWriting(false);
    }
  };

  const handleUnstage = async (filePath?: string) => {
    if (gitWritePendingRef.current || generationRef.current) return;
    const context = gitContextRef.current;
    gitWritePendingRef.current = true;
    setIndexWriting(true);
    try {
      const renamed = gitStatus?.entries.find(entry => entry.path === filePath && entry.staged && entry.status.startsWith("R"));
      await invoke("git_unstage", { cwd: context.cwd, filePath: filePath ?? null, previousFilePath: renamed?.previousPath ?? null });
      if (context === gitContextRef.current) onRefreshGit();
    } catch (e) {
      if (context === gitContextRef.current) showToast(`取消暂存失败: ${String(e)}`);
    } finally {
      gitWritePendingRef.current = false;
      setIndexWriting(false);
    }
  };

  const handleDiscard = async (filePath: string) => {
    if (gitWritePendingRef.current || generationRef.current) return;
    const context = gitContextRef.current;
    if (
      !(await actionConfirm.confirm({
        title: "放弃未提交更改？",
        description: `确定放弃 ${filePath} 的未提交更改吗？此操作无法撤销。`,
        confirmLabel: "放弃更改",
        danger: true,
      }))
    ) {
      return;
    }
    if (gitWritePendingRef.current || generationRef.current || context !== gitContextRef.current) return;
    gitWritePendingRef.current = true;
    setIndexWriting(true);
    try {
      await invoke("git_discard", { cwd: context.cwd, filePath });
      if (context === gitContextRef.current) {
        if (selectedFile === filePath) setSelectedFile(null);
        onRefreshGit();
        showToast(`已还原 ${filePath}`);
      }
    } catch (e) {
      if (context === gitContextRef.current) showToast(`放弃更改失败: ${String(e)}`);
    } finally {
      gitWritePendingRef.current = false;
      setIndexWriting(false);
    }
  };

  const discardableEntries = showingComparison
    ? displayedEntries.filter(entry => entry.unstaged || entry.untracked)
    : displayedEntries;
  const handleDiscardAll = async () => {
    if (whitespaceFiltered || gitWritePendingRef.current || generationRef.current) return;
    const targets = discardableEntries.map((entry) => entry.path);
    const count = targets.length;
    if (count === 0) return;
    const context = gitContextRef.current;
    if (
      !(await actionConfirm.confirm({
        title: "放弃全部未提交更改？",
        description: `确定放弃全部 ${count} 个文件的未提交更改吗？此操作无法撤销。`,
        confirmLabel: "放弃全部",
        danger: true,
      }))
    ) {
      return;
    }
    if (gitWritePendingRef.current || generationRef.current || context !== gitContextRef.current) return;
    gitWritePendingRef.current = true;
    setIndexWriting(true);
    let discardedCount = 0;
    try {
      for (const filePath of targets) {
        if (context !== gitContextRef.current) return;
        await invoke("git_discard", { cwd: context.cwd, filePath });
        discardedCount++;
      }
      if (context === gitContextRef.current) {
        setSelectedFile(null);
        onRefreshGit();
        showToast(`已还原全部 ${count} 个文件`);
      }
    } catch (e) {
      if (context === gitContextRef.current) {
        if (discardedCount > 0) onRefreshGit();
        showToast(`放弃更改失败: ${String(e)}`);
      }
    } finally {
      gitWritePendingRef.current = false;
      setIndexWriting(false);
    }
  };

  const handleCopyGitApply = useCallback(async () => {
    if (!diffContent.trim()) {
      showToast("当前暂无改动差异可复制");
      return;
    }
    const script = `git apply <<'EOF'\n${diffContent}\nEOF`;
    const ok = await copyTextToClipboard(script);
    showToast(ok ? "✓ 已复制 git apply 补丁命令" : "复制失败");
  }, [diffContent, showToast]);

  const cancelGeneration = () => { generationRef.current?.controller.abort(); };
  const requestGeneration = async (mode: GitGenerationMode, draftMessage = "") => {
    if (!cwd || !open || !gitPreferencesReady) throw Error("Git 设置或工作区尚未就绪，请重新读取。");
    if (generationRef.current) throw Error("正在生成，请等待完成或取消。");
    const context = gitContextRef.current, controller = new AbortController();
    const operation = { controller, mode }; generationRef.current = operation; setGenerationKind(mode);
    try {
      const result = await generateGitMessage(cwd, mode, {
        includeUnstaged: !gitStatus?.entries.some(entry => entry.staged), baseBranch: baseBranch || null, draftMessage,
      }, controller.signal);
      if (controller.signal.aborted || context !== gitContextRef.current) throw Error("生成已取消或工作区已改变。");
      return result;
    } finally {
      if (generationRef.current === operation) { generationRef.current = null; if (generationMountedRef.current) setGenerationKind(null); }
    }
  };
  const handleGenerateCommitMessage = async () => {
    if (gitWritePendingRef.current || generationRef.current) return;
    const context = gitContextRef.current, draft = commitDraftRef.current;
    try {
      const result = await requestGeneration("commit", draft);
      if (context !== gitContextRef.current) return;
      if (commitDraftRef.current !== draft) { showToast("提交草稿已改变，已保留当前输入。"); return; }
      commitDraftRef.current = result.message!; setCommitMessage(result.message!);
    } catch (error) { if (context === gitContextRef.current) showToast(`生成失败: ${String(error)}`); }
  };
  const handleGeneratePrMessage = async () => {
    if (gitWritePendingRef.current || generationRef.current) return;
    const context = gitContextRef.current, draft = { ...prDraftRef.current };
    try {
      const result = await requestGeneration("pull_request");
      if (context !== gitContextRef.current) return;
      const current = prDraftRef.current;
      const title = !draft.title.trim() && current.title === draft.title ? result.title! : current.title;
      const body = !draft.body.trim() && current.body === draft.body ? result.body! : current.body;
      prDraftRef.current = { title, body }; setPrTitle(title); setPrBody(body);
    } catch (error) { if (context === gitContextRef.current) showToast(`生成失败: ${String(error)}`); }
  };

  const handleCommit = async () => {
    if (gitWritePendingRef.current || generationRef.current) return;
    const context = gitContextRef.current;
    const draftMessage = commitMessage;
    let messageToUse = commitMessage.trim();
    gitWritePendingRef.current = true;
    setCommitting(true);
    try {
      if (!messageToUse) {
        const generated = await requestGeneration("commit", draftMessage);
        if (context !== gitContextRef.current || commitDraftRef.current !== draftMessage) throw Error("提交草稿已改变，未执行 Git 写入。");
        messageToUse = generated.message!;
      }
      const hasStaged = gitStatus?.entries.some((e) => e.staged);
      if (!hasStaged && (gitStatus?.entries.length || 0) > 0) {
        await invoke("git_stage", { cwd, filePath: null });
      }
      if (context !== gitContextRef.current) return;
      await invoke("git_commit_changes", { cwd, message: messageToUse });
      if (context !== gitContextRef.current) return;
      setCommitMessage((current) => current === draftMessage ? "" : current);
      if (typeof setShowCommitModal === "function") setShowCommitModal(false);
      onRefreshGit();
      showToast("✓ 已成功创建 Git 提交");
    } catch (e) {
      if (context === gitContextRef.current) showToast(`提交失败: ${String(e)}`);
    } finally {
      gitWritePendingRef.current = false;
      if (generationMountedRef.current) setCommitting(false);
    }
  };

  const handleCommitAndPush = async () => {
    if (gitWritePendingRef.current || generationRef.current) return;
    const context = gitContextRef.current;
    const draftMessage = commitMessage;
    let messageToUse = commitMessage.trim();
    gitWritePendingRef.current = true;
    setCommitting(true);
    try {
      if (!messageToUse) {
        const generated = await requestGeneration("commit", draftMessage);
        if (context !== gitContextRef.current || commitDraftRef.current !== draftMessage) throw Error("提交草稿已改变，未执行 Git 写入。");
        messageToUse = generated.message!;
      }
      const hasStaged = gitStatus?.entries.some((e) => e.staged);
      if (!hasStaged && (gitStatus?.entries.length || 0) > 0) {
        await invoke("git_stage", { cwd, filePath: null });
      }
      if (context !== gitContextRef.current) return;
      await invoke("git_commit_changes", { cwd, message: messageToUse });
      if (context !== gitContextRef.current) return;
      setCommitMessage((current) => current === draftMessage ? "" : current);
      if (typeof setShowCommitModal === "function") setShowCommitModal(false);
      onRefreshGit();
      showToast("✓ 提交成功，正在推送到远程...");
      await invoke("git_push_changes", { cwd, forceWithLease: gitPreferences["git-always-force-push"] || forceWithLease });
      if (context !== gitContextRef.current) return;
      onRefreshGit();
      showToast("✓ 提交并推送成功");
    } catch (e) {
      if (context === gitContextRef.current) showToast(`操作失败: ${String(e)}`);
    } finally {
      gitWritePendingRef.current = false;
      if (generationMountedRef.current) setCommitting(false);
    }
  };

  const handlePush = async () => {
    if (gitWritePendingRef.current || generationRef.current) return;
    const context = gitContextRef.current;
    gitWritePendingRef.current = true;
    setPushing(true);
    try {
      await invoke("git_push_changes", { cwd, forceWithLease: gitPreferences["git-always-force-push"] || forceWithLease });
      if (context !== gitContextRef.current) return;
      onRefreshGit();
      showToast("✓ 已推送到远程仓库");
    } catch (e) {
      if (context === gitContextRef.current) showToast(`推送失败: ${String(e)}`);
    } finally {
      gitWritePendingRef.current = false;
      setPushing(false);
    }
  };

  const handleCreatePr = async () => {
    if (gitWritePendingRef.current || generationRef.current) return;
    const context = gitContextRef.current, draft = { ...prDraftRef.current };
    gitWritePendingRef.current = true; setCreatingPr(true);
    try {
      let title = draft.title, body = draft.body;
      if (!title.trim() || !body.trim()) {
        const generated = await requestGeneration("pull_request");
        if (context !== gitContextRef.current || prDraftRef.current.title !== draft.title || prDraftRef.current.body !== draft.body) throw Error("PR 草稿已改变，未创建 PR。");
        title = title.trim() ? title : generated.title!; body = body.trim() ? body : generated.body!;
      }
      if (context !== gitContextRef.current) return;
      const url = await invoke<string>("git_create_pr", { cwd, title: title.trim(), body, baseBranch: baseBranch || null, draft: prDraft });
      if (context !== gitContextRef.current) return;
      setShowPrModal(false);
      setPrTitle(current => current === draft.title ? "" : current); setPrBody(current => current === draft.body ? "" : current);
      showToast(`✓ PR 已创建: ${url}`);
    } catch (error) { if (context === gitContextRef.current) showToast(`创建 PR 失败: ${String(error)}`); }
    finally { gitWritePendingRef.current = false; if (generationMountedRef.current) setCreatingPr(false); }
  };

  const handleCreateBranch = async () => {
    const trimmed = newBranchName.trim();
    if (!trimmed || gitWritePendingRef.current || generationRef.current) return;
    const context = gitContextRef.current;
    gitWritePendingRef.current = true;
    setCreatingBranch(true);
    try {
      await invoke("git_branch_create", { cwd: context.cwd, branch: trimmed, checkout: true });
      if (context !== gitContextRef.current) return;
      setNewBranchName("");
      closeGitModal("branch");
      onRefreshGit();
      showToast(`✓ 已创建并切换到分支 ${trimmed}`);
    } catch (error) {
      if (context === gitContextRef.current) showToast(`创建分支失败: ${String(error)}`);
    } finally {
      gitWritePendingRef.current = false;
      if (generationMountedRef.current) setCreatingBranch(false);
    }
  };

  /**
   * Preview a file: `fs/readFile` (UTF-8) first; images / binary / oversized
   * files and protocol failures fall back to the legacy `fs_read_preview`.
   */
  const openFilePreview = async (
    path: string,
    options?: { silent?: boolean; reveal?: boolean; line?: number; endLine?: number }
  ): Promise<boolean> => {
    if (isDirtyRef.current) {
      if (!options?.silent) showToast("请先保存当前文件的修改，再打开其他文件。");
      return false;
    }
    if (!editorOpenRef.current) return false;
    const context = gitContextRef.current;
    const request = ++previewRequestRef.current;
    const revision = editRevisionRef.current;
    const isCurrent = () => request === previewRequestRef.current
      && revision === editRevisionRef.current
      && context === gitContextRef.current && editorOpenRef.current;
    const applyPreview = (preview: FilePreviewResult) => {
      if (!isCurrent()) return false;
      const scopedPreview = { ...preview, ownerCwd: context.cwd };
      filePreviewRef.current = scopedPreview;
      isDirtyRef.current = false;
      setFilePreview(scopedPreview);
      editedContentRef.current = preview.content ?? "";
      setEditedContent(preview.content ?? "");
      setIsDirty(false);
      if (!options?.silent) {
        if (typeof setFileEditMode === "function") setFileEditMode(false);
        onFileAccess?.(context.cwd, preview.path);
      }
      if (options?.reveal) {
        setActiveTab("files");
        setSelectedTreePath(preview.path);
      }
      if (typeof setHighlightedFileRange === "function") {
        if (options?.line !== undefined) {
          const start = Math.max(1, Math.floor(options.line));
          const end =
            options.endLine !== undefined && options.endLine >= start
              ? Math.floor(options.endLine)
              : start;
          setHighlightedFileRange({ path: preview.path, start, end });
        } else if (!options?.silent) {
          setHighlightedFileRange(null);
        }
      }
      if (options?.reveal || options?.line !== undefined) {
        setPreviewFocusRequest({ context, request, path: preview.path, line: options.line, endLine: options.endLine });
      }
      return true;
    };
    try {
      const preview = await readTextPreviewViaProtocol(path);
      return applyPreview(preview);
    } catch (protocolError) {
      if (!isPreviewFallbackError(protocolError)) {
        console.warn(
          "fs/readFile unavailable for preview, falling back to fs_read_preview:",
          protocolError
        );
      }
    }
    if (!isCurrent()) return false;
    try {
      const res = await invoke<FilePreviewResult>("fs_read_preview", {
        path,
        maxBytes: MAX_TEXT_PREVIEW_BYTES,
      });
      return applyPreview(res);
    } catch (e) {
      if (isCurrent() && !options?.silent) showToast(`读取文件失败: ${String(e)}`);
      return false;
    }
  };

  useEffect(() => {
    const context = gitContextRef.current;
    onFilePreviewHandlerChange?.(path => context === gitContextRef.current && open
      ? openFilePreview(path, { reveal: true }) : Promise.resolve(false));
    return () => onFilePreviewHandlerChange?.(null);
  }, [open, cwd, connectionIdentity, onFilePreviewHandlerChange, onFileAccess]);

  useEffect(() => {
    if (!previewFocusRequest || !open || activeKind !== "files") return;
    const { context, request, path, line } = previewFocusRequest;
    const frame = window.requestAnimationFrame(() => {
      const preview = filePreviewRef.current;
      if (!editorOpenRef.current || context !== gitContextRef.current
        || request !== previewRequestRef.current || preview?.path !== path) return;
      const editor = fileEditorRef.current;
      const previewHost = typeof codePreviewRef !== "undefined" ? codePreviewRef.current : null;
      if (previewHost && !preview.isBinary && !preview.isImage) {
        if (line !== undefined) {
          setPreviewFocusRequest(null);
          const targetEl = previewHost.querySelector?.(`[data-line-number="${line}"]`) as HTMLElement | null;
          targetEl?.scrollIntoView?.({ block: "center", behavior: "smooth" });
        }
        filePreviewPaneRef.current?.focus();
        return;
      }
      (preview.isBinary || preview.isImage ? filePreviewPaneRef.current : editor)?.focus();
      if (line === undefined) return;
      setPreviewFocusRequest(null);
      if (!editor || preview.isBinary || preview.isImage) return;
      const range = reviewSelectionRange(editor.value, line, line);
      if (!range) return;
      editor.setSelectionRange(range[0], range[0]);
      const lineHeight = parseFloat(window.getComputedStyle(editor).lineHeight);
      if (Number.isFinite(lineHeight)) editor.scrollTop = Math.max(0, (line - 2) * lineHeight);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [previewFocusRequest, open, activeKind, cwd, connectionIdentity, fileEditMode]);

  const saveEditedFile = (): Promise<boolean> => {
    if (savePromiseRef.current) return savePromiseRef.current;
    const preview = filePreviewRef.current;
    if (!preview) return Promise.resolve(false);
    setSavingFile(true);
    const targetPath = preview.path;
    const content = editedContentRef.current;
    const revision = editRevisionRef.current;
    const request = previewRequestRef.current;
    const context = gitContextRef.current;
    const isCurrent = () => request === previewRequestRef.current
      && filePreviewRef.current?.path === targetPath
      && gitContextRef.current === context;
    const pending = (async () => {
      try {
        const result = await saveFileEditorSnapshot(
          targetPath, preview.content ?? "", content, isCurrent,
        );
        if (result === "obsolete") return false;
        if (result === "conflict") {
          showToast("磁盘文件已变化，未确认保存；当前草稿已保留。");
          return false;
        }
        if (!isCurrent() || !filePreviewRef.current) return false;
        const savedPreview = { ...filePreviewRef.current, content };
        filePreviewRef.current = savedPreview;
        setFilePreview(savedPreview);
        const ownerCwd = (preview as FilePreviewResult & { ownerCwd?: string }).ownerCwd ?? context.cwd;
        if (result === "saved") onFileAccess?.(ownerCwd, targetPath);
        if (revision === editRevisionRef.current) {
          isDirtyRef.current = false;
          setIsDirty(false);
        }
        onRefreshGit();
        void refreshDirectory(currentDir);
        showToast("✓ 文件已保存");
        return true;
      } catch (e) {
        if (isCurrent()) showToast(`保存文件失败: ${String(e)}`);
        return false;
      } finally {
        savePromiseRef.current = null;
        setSavingFile(false);
      }
    })();
    savePromiseRef.current = pending;
    return pending;
  };

  const closeFilePreview = (): Promise<void> => {
    if (closePromiseRef.current) return closePromiseRef.current;
    const targetPath = filePreviewRef.current?.path;
    const request = previewRequestRef.current;
    const context = gitContextRef.current;
    const isCurrent = () => editorOpenRef.current
      && request === previewRequestRef.current
      && filePreviewRef.current?.path === targetPath
      && gitContextRef.current === context;
    const pending = (async () => {
      while (isCurrent() && isDirtyRef.current) {
        const saved = await saveEditedFile();
        if (!isCurrent()) return;
        if (saved) continue;
        const discard = await new Promise<boolean>(resolve => {
          discardResolverRef.current = resolve;
          setDiscardConfirmation(true);
        });
        if (!discard || !isCurrent()) return;
        break;
      }
      if (!isCurrent()) return;
      ++previewRequestRef.current;
      filePreviewRef.current = null;
      isDirtyRef.current = false;
      editedContentRef.current = "";
      setFilePreview(null);
      setEditedContent("");
      setIsDirty(false);
    })().finally(() => { closePromiseRef.current = null; });
    closePromiseRef.current = pending;
    return pending;
  };

  useEffect(() => {
    if (!shortcutRequest || handledShortcutRef.current === shortcutRequest.requestId) return;
    handledShortcutRef.current = shortcutRequest.requestId;
    const { id, requestId } = shortcutRequest;
    if (open && shortcutRequest.cwd === cwd) {
      if (id === "toggle-file-tree") {
        if (!cwd) { onShortcutHandled?.(requestId); return; }
        if ((activeKind === "files" || activeKind === "changes") && shortcutRequest.wasOpen !== false) setFileTreeWidth(value => value > 0 ? 0 : 250);
        else { setActiveTab("files"); setFileTreeWidth(250); }
      }
      else if (id === "next-tab" || id === "previous-tab") {
        const index = visibleTabs.findIndex(tab => tab.id === activeTabId);
        const next = visibleTabs[(Math.max(0, index) + (id === "next-tab" ? 1 : -1) + visibleTabs.length) % visibleTabs.length];
        if (next) {
          setActiveTabId(next.id);
          if (next.kind === "sideChat") onSelectSideChatTab?.(next.id);
        }
      } else if (/^focus-tab-[1-9]$/.test(id)) {
        const tab = visibleTabs[Number(id.slice(-1)) - 1];
        if (tab) {
          setActiveTabId(tab.id);
          if (tab.kind === "sideChat") onSelectSideChatTab?.(tab.id);
        }
      } else if (id === "file-save") {
        if (activeKind === "files" && filePreview && !filePreview.isBinary && !filePreview.isImage && isDirty) void saveEditedFile();
      } else if (["git-commit", "git-create-pull-request", "git-create-draft-pull-request"].includes(id)) {
        if (cwd && !gitWriteBusy && !creatingPr) {
          setActiveTab("changes");
          setDiffMode("working");
          setShortcutGitCwd(cwd);
          if (id === "git-commit") {
            if (typeof setShowCommitModal === "function") setShowCommitModal(true);
            setShortcutFocus({ target: "commit", cwd });
          }
          else {
            setPrDraft(id === "git-create-draft-pull-request" || gitPreferences["git-create-pull-request-as-draft"]);
            setShowPrModal(true);
            setShortcutFocus({ target: "pr", cwd });
          }
        }
      }
    }
    onShortcutHandled?.(requestId);
  }, [shortcutRequest, open, cwd, activeTabId, visibleTabs, activeKind, filePreview, isDirty, lastTurnOnly, gitWriteBusy, creatingPr, gitPreferences, onShortcutHandled, onSelectSideChatTab]);

  useEffect(() => {
    if (!open || (shortcutGitCwd && shortcutGitCwd !== cwd)) setShortcutGitCwd(null);
  }, [open, cwd, shortcutGitCwd]);

  // Focus only after the requested form has mounted; never queue a delayed
  // action which could run in a different workspace or after closing the drawer.
  useEffect(() => {
    if (!shortcutFocus) return;
    if (open && shortcutFocus.cwd === cwd) {
      (shortcutFocus.target === "commit" ? commitInputRef : prTitleInputRef).current?.focus();
    }
    setShortcutFocus(null);
  }, [shortcutFocus, open, cwd]);

  // An explicit external open reveals Files. Consume request identity rather
  // than caching paths, so a new click can retry a failed read of the same file.
  useEffect(() => {
    if (!open || !selectedPreviewFile) {
      if (!selectedPreviewFile) lastExternalPreviewRequestRef.current = null;
      return;
    }
    if (selectedReviewFinding && selectedReviewFinding.absolutePath === selectedPreviewFile) return;
    const propRange = typeof previewLineRange !== "undefined" ? previewLineRange : null;
    const resolvedStart = propRange?.start ?? previewLine;
    const resolvedEnd = propRange?.end ?? resolvedStart;
    const requestKey = JSON.stringify([
      cwd,
      connectionIdentity,
      selectedPreviewFile,
      previewRequestId ?? 0,
      resolvedStart ?? null,
      resolvedEnd ?? null,
    ]);
    if (lastExternalPreviewRequestRef.current === requestKey) return;
    lastExternalPreviewRequestRef.current = requestKey;
    setActiveTab("files");
    if (filePreviewRef.current?.path === selectedPreviewFile) {
      const request = ++previewRequestRef.current;
      if (resolvedStart !== undefined) {
        if (!isDirtyRef.current && typeof setFileEditMode === "function") setFileEditMode(false);
        if (typeof setHighlightedFileRange === "function") {
          const start = Math.max(1, Math.floor(resolvedStart));
          const end =
            resolvedEnd !== undefined && resolvedEnd >= start
              ? Math.floor(resolvedEnd)
              : start;
          setHighlightedFileRange({ path: selectedPreviewFile, start, end });
        }
        setPreviewFocusRequest({
          context: gitContextRef.current,
          request,
          path: selectedPreviewFile,
          line: resolvedStart,
          endLine: resolvedEnd,
        });
      }
      return;
    }
    void openFilePreview(selectedPreviewFile, {
      line: resolvedStart,
      endLine: resolvedEnd,
    });
  }, [open, cwd, connectionIdentity, selectedPreviewFile, previewRequestId, previewLine, previewLineRange, selectedReviewFinding]);

  useEffect(() => {
    if (!open || !directoryReveal || directoryReveal.cwd !== cwd || lastDirectoryRevealRef.current === directoryReveal) return;
    lastDirectoryRevealRef.current = directoryReveal;
    setActiveTab("files");
    const root = directoryReveal.root ?? cwd;
    if (currentDir !== root) {
      ++dirLoadSeqRef.current;
      setDirEntries([]);
      setDirError(null);
      setExplorerDraft(null);
    }
    setCurrentDir(root);
    setFileFilterQuery("");
    setSelectedTreePath(directoryReveal.path);
  }, [open, cwd, currentDir, directoryReveal]);

  useEffect(() => {
    if (!selectedReviewFinding) { setActiveReviewFinding(null); return; }
    if (!open || reviewPathKey(selectedReviewFinding.rootPath) !== reviewPathKey(cwd)
      || !modelReviewComments.some(comment => comment.id === selectedReviewFinding.id)) return;
    setActiveReviewFinding(selectedReviewFinding);
    setActiveTab("files");
    void openFilePreview(selectedReviewFinding.absolutePath);
  }, [open, cwd, selectedReviewFinding]);

  const visibleReviewFinding = activeReviewFinding
    && reviewPathKey(activeReviewFinding.rootPath) === reviewPathKey(cwd)
    && modelReviewComments.some(comment => comment.id === activeReviewFinding.id) ? activeReviewFinding : null;
  useEffect(() => {
    if (activeReviewFinding && !visibleReviewFinding) setActiveReviewFinding(null);
  }, [activeReviewFinding, visibleReviewFinding]);

  useEffect(() => {
    if (!visibleReviewFinding || !filePreview || reviewPathKey(filePreview.path) !== reviewPathKey(visibleReviewFinding.absolutePath)) return;
    const range = reviewSelectionRange(filePreview.content ?? "", visibleReviewFinding.startLine, visibleReviewFinding.endLine);
    const editor = fileEditorRef.current;
    if (!range || !editor || filePreview.isBinary || filePreview.isImage) return;
    editor.focus();
    editor.setSelectionRange(range[0], range[1]);
    const lineHeight = parseFloat(window.getComputedStyle(editor).lineHeight);
    if (Number.isFinite(lineHeight)) editor.scrollTop = Math.max(0, (visibleReviewFinding.startLine - 2) * lineHeight);
  }, [filePreview, visibleReviewFinding]);

  const handleCopyPath = async (path: string) => {
    const ok = await copyTextToClipboard(path);
    showToast(ok ? `✓ 已复制路径: ${path}` : `复制路径失败: ${path}`);
  };

  const beginCreateDraft = (mode: "createFile" | "createDir") => {
    if (explorerBusy) return;
    setExplorerDraft({ mode, value: "" });
  };

  const beginRenameDraft = (item: DirectoryEntryItem) => {
    if (explorerBusy) return;
    setExplorerDraft({
      mode: "rename",
      value: item.name,
      targetPath: item.path,
      targetName: item.name,
    });
  };

  const cancelExplorerDraft = () => {
    if (explorerBusy) return;
    setExplorerDraft(null);
  };

  const submitExplorerDraft = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    const draft = explorerDraft;
    if (!draft || explorerBusy) return;

    const name = draft.value.trim();
    const nameError = validateEntryName(name);
    if (nameError) {
      showToast(nameError);
      return;
    }

    const isRename = draft.mode === "rename";
    const targetDir =
      isRename && draft.targetPath
        ? parentFsPath(draft.targetPath)
        : currentDir;
    const targetPath =
      isRename && draft.targetPath
        ? joinFsPath(targetDir, name)
        : joinFsPath(currentDir, name);
    if (isRename && draft.targetPath === targetPath) {
      setExplorerDraft(null);
      return;
    }

    setExplorerBusy(true);
    try {
      const exists = await entryExistsInDir(targetDir, name);
      if (exists === null) throw new Error("无法检查目标目录内容");
      if (exists) throw new Error(`已存在同名文件或文件夹：${name}`);

      if (draft.mode === "createDir") {
        await fsCreateDirectory(targetPath, true);
        showToast(`✓ 已新建文件夹: ${name}`);
      } else if (draft.mode === "createFile") {
        try {
          await fsWriteFileText(targetPath, "");
        } catch (protocolError) {
          console.warn(
            "fs/writeFile unavailable for create, falling back to fs_write_file:",
            protocolError
          );
          await invoke("fs_write_file", { path: targetPath, content: "" });
        }
        showToast(`✓ 已新建文件: ${name}`);
      } else {
        const oldPath = draft.targetPath as string;
        await fsRenamePath(oldPath, targetPath);
        setFilePreview((prev) => {
          if (!prev) return prev;
          const nextPath = replacePathPrefix(prev.path, oldPath, targetPath);
          if (nextPath === prev.path) return prev;
          const updated = { ...prev, path: nextPath };
          filePreviewRef.current = updated;
          return updated;
        });
        showToast(`✓ 已重命名: ${draft.targetName ?? oldPath} → ${name}`);
      }

      setExplorerDraft(null);
      await refreshDirectory(currentDir);
      if (draft.mode === "createFile") void openFilePreview(targetPath);
      onRefreshGit();
    } catch (e) {
      showToast(
        draft.mode === "createDir"
          ? `新建文件夹失败: ${String(e)}`
          : draft.mode === "createFile"
            ? `新建文件失败: ${String(e)}`
            : `重命名失败: ${String(e)}`
      );
    } finally {
      setExplorerBusy(false);
    }
  };

  const handleDeleteEntry = async (item: DirectoryEntryItem) => {
    const kind = item.isDirectory ? "文件夹" : "文件";
    const confirmed = await actionConfirm.confirm({
      title: `删除${kind}？`,
      description: `确定要删除${kind}“${item.name}”吗？此操作不可撤销。`,
      detail: item.path,
      confirmLabel: "删除",
      danger: true,
    });
    if (!confirmed) return;

    setExplorerBusy(true);
    try {
      await fsRemovePath(item.path, {
        recursive: item.isDirectory,
        force: true,
      });
      if (filePreview && isPathWithin(filePreview.path, item.path)) {
        ++previewRequestRef.current;
        filePreviewRef.current = null;
        isDirtyRef.current = false;
        setFilePreview(null);
        setEditedContent("");
        setIsDirty(false);
      }
      showToast(`✓ 已删除${kind}: ${item.name}`);
      await refreshDirectory(currentDir);
      onRefreshGit();
    } catch (e) {
      showToast(`删除失败: ${String(e)}`);
    } finally {
      setExplorerBusy(false);
    }
  };

  const explorerDraftLabel = explorerDraft
    ? explorerDraft.mode === "rename"
      ? `重命名 “${explorerDraft.targetName ?? ""}” 为：`
      : explorerDraft.mode === "createDir"
        ? "新建文件夹名称："
        : "新建文件名称："
    : "";

  const parsedLines = useMemo(() => parseUnifiedDiff(diffContent), [diffContent]);
  const visibleDiffStats = diffMode === "working" || diffMode === "unstaged" || diffMode === "staged" || showingComparison
    ? loadingDiff || displayedEntries.some(entry => entry.path === selectedFile)
      ? null
      : {
        additions: parsedLines.filter(line => line.type === "add").length,
        deletions: parsedLines.filter(line => line.type === "del").length,
      }
    : gitStatus;
  const splitRows = useMemo(() => diffLayout === "split" ? alignSplitDiff(parsedLines) : [], [diffLayout, parsedLines]);
  const unanchoredFindings = modelReviewComments.filter(comment => loadingDiff || !parsedLines.some(line => findingMatchesLine(comment, line, cwd)));
  const renderLineFindings = (line: ParsedDiffLine) => modelReviewComments
    .filter(comment => findingMatchesLine(comment, line, cwd))
    .map(comment => <ModelFinding key={comment.id} comment={comment} />);
  const openFinding = (comment: ModelReviewComment) => {
    if (reviewPathKey(comment.rootPath) !== reviewPathKey(cwd)) return;
    const entry = displayedEntries.find(item => reviewPathKey(`${cwd}/${item.path}`) === reviewPathKey(comment.absolutePath));
    const fileInDiff = parsedLines.some(line => line.file !== null && reviewPathKey(`${cwd}/${line.file}`) === reviewPathKey(comment.absolutePath));
    if (entry && !fileInDiff) { setSelectedFile(entry.path); setActiveTab("changes"); }
    else { setActiveReviewFinding(comment); setActiveTab("files"); void openFilePreview(comment.absolutePath); }
  };

  const collapsedDiffFiles = useMemo(() => {
    const groups: Array<{ file: string; additions: number; deletions: number }> = [];
    const byFile = new Map<string, { file: string; additions: number; deletions: number }>();
    for (const line of parsedLines) {
      const key = line.file || selectedFile || "当前变更";
      let entry = byFile.get(key);
      if (!entry) {
        entry = { file: key, additions: 0, deletions: 0 };
        byFile.set(key, entry);
        groups.push(entry);
      }
      if (line.type === "add") entry.additions += 1;
      else if (line.type === "del") entry.deletions += 1;
    }
    return groups;
  }, [parsedLines, selectedFile]);

  const renderFileTreeEntry: WorkspaceEntryRenderer = (item, depth, expanded, toggle, groupId) => {
    const isRenaming =
      explorerDraft?.mode === "rename" &&
      explorerDraft.targetPath === item.path;
    const selected = selectedTreePath !== null && reviewPathKey(selectedTreePath) === reviewPathKey(item.path);
    return (
      <div
        key={item.path}
        className={`diff-file-row fe-file-row ${
          selected ? "active" : ""
        } ${isRenaming ? "fe-renaming" : ""}`}
        role="treeitem" tabIndex={0} aria-label={item.name}
        aria-level={depth + 1} aria-expanded={item.isDirectory ? expanded : undefined}
        aria-owns={item.isDirectory && expanded ? groupId : undefined}
        aria-selected={selected}
        draggable={true}
        onDragStart={(event) => {
          if (!event.dataTransfer) return;
          event.dataTransfer.setData("application/x-codex-workspace-path", item.path);
          event.dataTransfer.setData("text/plain", item.path);
          event.dataTransfer.effectAllowed = "copyLink";
        }}
        style={{ paddingLeft: depth * 16 + 8 }}
        onClick={() => setSelectedTreePath(item.path)}
        onDoubleClick={() => {
          if (item.isDirectory) {
            setExplorerDraft(null);
            toggle();
          } else {
            void openFilePreview(item.path);
          }
        }}
        onKeyDown={event => {
          if (event.target !== event.currentTarget || event.nativeEvent.isComposing) return;
          if (item.isDirectory && (event.key === "ArrowRight" || event.key === "ArrowLeft")) { event.preventDefault(); toggle(event.key === "ArrowRight"); return; }
          if (event.key !== "Enter") return;
          event.preventDefault();
          if (item.isDirectory) { setExplorerDraft(null); toggle(); }
          else void openFilePreview(item.path);
        }}
      >
        <button type="button" className="workspace-tree-disclosure"
          aria-label={`${expanded ? "收起" : "展开"} ${item.name}`} aria-expanded={expanded}
          tabIndex={-1} style={{ visibility: item.isDirectory ? "visible" : "hidden" }}
          onClick={event => { event.stopPropagation(); toggle(); }}
          onDoubleClick={event => event.stopPropagation()}>{expanded ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}</button>
        <span className="file-icon-tag">{item.isDirectory ? <FolderIcon size={13} /> : <FileCodeIcon size={13} />}</span>
        <span className="diff-file-path" title={item.path}>
          {item.name}
        </span>
        {!item.isDirectory && item.size > 0 && (
          <span className="file-size-tag">
            {(item.size / 1024).toFixed(1)} KB
          </span>
        )}
        <span
          className="fe-row-actions"
          onClick={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            className="fe-row-btn"
            title={`重命名 ${item.name}`}
            disabled={explorerBusy}
            onClick={() => beginRenameDraft(item)}
          >
            ✎
          </button>
          <button
            type="button"
            className="fe-row-btn"
            title={`复制路径 ${item.path}`}
            onClick={() => void handleCopyPath(item.path)}
          >
            ⧉
          </button>
          <button
            type="button"
            className="fe-row-btn danger"
            title={`删除 ${item.name}`}
            disabled={explorerBusy}
            onClick={() => void handleDeleteEntry(item)}
          >
            <TrashIcon size={11} />
          </button>
        </span>
      </div>
    );
  };

  if (!open) return null;

  return (
    <aside
      className={`diff-drawer ${isFullWidth ? "full-width" : ""}`}
      style={!isFullWidth && drawerWidth != null ? { width: `${drawerWidth}px` } : undefined}
    >
      {!isFullWidth && (
        <div
          className="diff-drawer-resizer"
          role="separator"
          tabIndex={0}
          aria-label="调整右侧工作台宽度"
          aria-orientation="vertical"
          aria-valuemin={DRAWER_MIN_WIDTH}
          aria-valuemax={
            typeof window !== "undefined" && window.innerWidth > 0
              ? Math.max(DRAWER_MIN_WIDTH, Math.round(window.innerWidth * 0.72))
              : 960
          }
          aria-valuenow={drawerWidth ?? 520}
          onPointerDown={(event) => {
            const currentW =
              event.currentTarget.parentElement?.getBoundingClientRect().width || drawerWidth || 520;
            drawerDragRef.current = { x: event.clientX, width: currentW };
            event.currentTarget.setPointerCapture?.(event.pointerId);
            event.preventDefault();
          }}
          onPointerMove={(event) => {
            if (!drawerDragRef.current) return;
            updateDrawerWidth(drawerDragRef.current.width + (drawerDragRef.current.x - event.clientX));
          }}
          onPointerUp={(event) => {
            drawerDragRef.current = null;
            if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
          }}
          onLostPointerCapture={() => {
            drawerDragRef.current = null;
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            const currentW =
              event.currentTarget.parentElement?.getBoundingClientRect().width || drawerWidth || 520;
            updateDrawerWidth(currentW + (event.key === "ArrowLeft" ? 24 : -24));
          }}
        />
      )}
      {/* Workbench tab strip */}
      <div className="diff-drawer-header">
        <div className="diff-drawer-tabs" role="tablist" aria-label="工作台标签页">
          {visibleTabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            const badgeCount =
              tab.kind === "changes"
                ? gitStatus?.entries?.length || 0
                : tab.kind === "subagents"
                  ? activeSubagentCount
                  : tab.badge;
            const sc = tab.sideChatRecord;
            const tabIcon =
              tab.kind === "sideChat" && sc
                ? sc.isStreaming || sc.status === "loading"
                  ? <span className="side-chat-tab-spinner" aria-label="运行中" />
                  : sc.hasUnread && !isActive
                    ? <SideChatUnreadBadgeIcon size={14} unread />
                    : <SideChatBubbleIcon size={14} />
                : tab.icon;

            const activateTab = () => {
              setActiveTabId(tab.id);
              if (tab.kind === "sideChat") {
                onSelectSideChatTab?.(tab.id);
              }
            };

            return (
              <div
                key={tab.id}
                role="tab"
                tabIndex={0}
                aria-selected={isActive}
                className={`diff-tab-pill ${isActive ? "active" : ""}`}
                data-tab-kind={tab.kind}
                data-side-chat-tab-id={sc ? sc.tabId : undefined}
                data-background-agent-id={tab.backgroundAgentId}
                onClick={activateTab}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    activateTab();
                  }
                }}
                onContextMenu={(e) => {
                  if (tab.kind === "sideChat" && sc?.persistent && sc.threadId) {
                    e.preventDefault();
                    setSideChatContextMenu({ tabId: sc.tabId, x: e.clientX, y: e.clientY });
                  }
                }}
                title={tab.url ? `${tab.title}\n${tab.url}` : tab.title}
              >
                <span className="diff-tab-icon">{tabIcon}</span>
                <span className="diff-tab-label">{tab.kind === "files" && filePreview ? `${baseNameFsPath(filePreview.path)}${isDirty ? " •" : ""}` : tab.title}</span>
                {badgeCount !== undefined && badgeCount > 0 && (
                  <span className="badge-pill">{badgeCount}</span>
                )}
                {tab.closable && (
                  <button
                    type="button"
                    className="diff-tab-close"
                    aria-label="关闭标签页"
                    title="关闭标签页"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRequestCloseTab(tab.id);
                    }}
                  >
                    <XIcon size={11} />
                  </button>
                )}
              </div>
            );
          })}

          <button
            type="button"
            className="diff-tab-add-btn"
            aria-label="新标签页"
            title="新标签页"
            onClick={handleAddNewTab}
          >
            <PlusIcon size={14} />
          </button>
        </div>

        <div className="diff-drawer-actions">
          {activeKind === "files" && <button type="button" className="icon-btn"
            title={fileTreeWidth > 0 ? "隐藏文件" : "显示文件"} aria-label={fileTreeWidth > 0 ? "隐藏文件" : "显示文件"} aria-pressed={fileTreeWidth > 0}
            onClick={() => setFileTreeWidth(value => value > 0 ? 0 : 250)}>
            <FolderIcon size={14} />
          </button>}
          <button
            type="button"
            className={`icon-btn ${isFullWidth ? "active" : ""}`}
            onClick={() => setIsFullWidth((v) => !v)}
            aria-label={isFullWidth ? "退出全屏工作台" : "全屏工作台"}
            title={isFullWidth ? "退出全屏工作台" : "全屏工作台"}
          >
            <FullscreenIcon size={14} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="收起右侧工作台"
            title="收起右侧工作台"
          >
            <SplitViewIcon size={15} />
          </button>
        </div>
      </div>

      {gitToast && <div className="workbench-toast-banner">{gitToast}</div>}

      {/* TAB: NEW TAB / WORKSPACE TOOLS */}
      {activeKind === "newTab" && (
        <NewTabPage
          onOpenChanges={() => setActiveTabId("changes")}
          onOpenTerminal={() => onOpenTerminal?.()}
          onOpenFiles={() => setActiveTabId("files")}
          onOpenSideChat={handleOpenSideChatTab}
          canOpenSideChat={canOpenSideChat}
          sideChatDisabledReason={sideChatDisabledReason}
          onNavigateUrl={handleNavigateUrl}
          onClose={() => handleCloseTab(activeTabId)}
          onNotify={showToast}
          onOpenBrowserSettings={onOpenBrowserSettings}
          recentTabs={recentBrowserTabs}
          onSelectRecent={setActiveTabId}
        />
      )}

      {/* TABS: SIDE CHAT (hidden CSS keep-alive — never unmounts while switching right-panel tabs) */}
      {resolvedSideChatTabs.map((sc) => {
        const isVisible = activeKind === "sideChat" && activeTabId === sc.tabId;
        return (
          <div
            key={sc.tabId}
            className="side-chat-tab-keepalive"
            data-side-chat-tab-id={sc.tabId}
            data-side-chat-visible={isVisible ? "true" : "false"}
            style={{ display: isVisible ? "flex" : "none" }}
            aria-hidden={!isVisible || undefined}
          >
            <SideChatPanel
              tab={isControlledSideChats ? sc : undefined}
              parentThreadId={sc.parentThreadId || threadId}
              initialPrompt={isControlledSideChats ? undefined : initialSidePrompt}
              workspacePath={cwd}
              model={sideChatModel}
              reasoningEffort={sideChatReasoningEffort}
              serviceTier={sideChatServiceTier}
              approvalPolicy={sideChatApprovalPolicy}
              sandbox={sideChatSandbox}
              canRecreate={Boolean(threadId) && canOpenSideChat}
              focusToken={isVisible ? sideChatFocusToken : 0}
              onClose={() => handleRequestCloseTab(sc.tabId)}
              onFocusMainChat={onFocusMainChat}
              onSend={onSendSideChatMessage ? (payload) => onSendSideChatMessage(sc.tabId, payload) : undefined}
              onInterrupt={onInterruptSideChat ? () => onInterruptSideChat(sc.tabId) : undefined}
              onRetryOpen={onRetrySideChatOpen ? () => onRetrySideChatOpen(sc.tabId) : undefined}
              onRecreate={onRecreateSideChat ? () => onRecreateSideChat(sc.tabId) : undefined}
              onDraftChange={onSideChatDraftChange ? (draft) => onSideChatDraftChange(sc.tabId, draft) : undefined}
              onAddSelectedText={onAddSideChatSelection ? (att) => onAddSideChatSelection(sc.tabId, att) : undefined}
              onRemoveSelectedText={onRemoveSideChatSelection ? (attId) => onRemoveSideChatSelection(sc.tabId, attId) : undefined}
              onRename={onRenameSideChatTab ? () => onRenameSideChatTab(sc.tabId) : undefined}
              onArchive={onArchiveSideChatTab ? () => onArchiveSideChatTab(sc.tabId) : undefined}
              onDelete={onDeleteSideChatTab ? () => onDeleteSideChatTab(sc.tabId) : undefined}
              onRespondApproval={onRespondSideChatApproval ? (id, res, gen) => onRespondSideChatApproval(sc.tabId, id, res, gen) : undefined}
              onRespondApprovalError={onRespondSideChatApprovalError ? (id, msg, gen) => onRespondSideChatApprovalError(sc.tabId, id, msg, gen) : undefined}
              onOpenFile={onOpenSideChatFile}
              onRevealInExplorer={onRevealInExplorer}
              onReadFileContents={onReadFileContents}
              onOpenExternalUrl={onOpenExternalUrl}
            />
          </div>
        );
      })}

      {/* Persistent Side Chat Tab Right-Click Context Menu (`hy81`) */}
      {sideChatContextMenu && (
        <div
          ref={sideChatContextMenuRef}
          className="side-chat-tab-context-menu"
          role="menu"
          aria-label="侧边聊天标签页操作"
          data-testid="side-chat-tab-context-menu"
          style={{ left: `${sideChatContextMenu.x}px`, top: `${sideChatContextMenu.y}px` }}
        >
          <button
            type="button"
            role="menuitem"
            className="side-chat-tab-context-item"
            onClick={() => {
              const targetId = sideChatContextMenu.tabId;
              setSideChatContextMenu(null);
              onRenameSideChatTab?.(targetId);
            }}
          >
            <PencilIcon size={14} />
            <span>重命名</span>
          </button>
          <div className="side-chat-tab-context-sep" role="separator" />
          <button
            type="button"
            role="menuitem"
            className="side-chat-tab-context-item"
            onClick={() => {
              const targetId = sideChatContextMenu.tabId;
              setSideChatContextMenu(null);
              onArchiveSideChatTab?.(targetId);
            }}
          >
            <ArchiveIcon size={14} />
            <span>归档</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="side-chat-tab-context-item side-chat-tab-context-item--danger"
            onClick={() => {
              const targetId = sideChatContextMenu.tabId;
              setSideChatContextMenu(null);
              onDeleteSideChatTab?.(targetId);
            }}
          >
            <TrashIcon size={14} />
            <span>删除</span>
          </button>
        </div>
      )}

      {/* Ephemeral Side Chat Close Confirmation Modal (`117392 @14890`) */}
      <SideChatCloseConfirmModal
        open={pendingCloseSideChatTabId !== null}
        onCancel={() => setPendingCloseSideChatTabId(null)}
        onConfirm={({ dontAskAgain }) => {
          const targetId = pendingCloseSideChatTabId;
          setPendingCloseSideChatTabId(null);
          if (targetId) {
            performCloseSideChatTab(targetId, { skipConfirmation: dontAskAgain });
          }
        }}
      />

      {/* TAB: SUBAGENTS SINGLETON OVERVIEW & DRILL-DOWN PANEL (Official `268819`) */}
      {activeKind === "subagents" && (
        <div
          className="diff-drawer-body diff-drawer-subagents-body"
          data-testid="diff-drawer-subagents-tab"
          style={{
            padding: 0,
            display: "flex",
            flexDirection: "column",
            flex: 1,
            minHeight: 0,
            overflow: "hidden",
          }}
        >
          <SubagentsPanel
            subagents={subagents ?? []}
            selectedConversationId={resolvedSelectedSubagentId}
            selectedDisplayName={resolvedSelectedSubagentName}
            selectedRecord={
              resolvedSelectedSubagentId
                ? (subagentRecords?.[resolvedSelectedSubagentId] ?? null)
                : null
            }
            isLoadingDetail={
              resolvedSelectedSubagentId ? isSubagentLoading(resolvedSelectedSubagentId) : false
            }
            pendingRequests={subagentPendingRequests}
            responseStates={subagentResponseStates}
            subagentLookup={subagentLookup}
            onSelect={handleSelectSubagent}
            onRespondServerRequest={onRespondSubagentRequest}
            onRespondServerRequestError={onRespondSubagentRequestError}
            onSendMessage={onSendSubagentMessage}
            onInterrupt={onInterruptSubagent}
            onOpenFile={handleSubagentOpenFile}
            onOpenInMainView={onOpenSubagentInMainView}
          />
        </div>
      )}

      {/* TAB: PER-SUBAGENT BACKGROUND AGENT TRANSCRIPT TAB (`bg-agent:<threadId>`, Official `728869`) */}
      {activeKind === "backgroundAgent" && activeTabObj?.backgroundAgentId && (() => {
        const bgId = activeTabObj.backgroundAgentId;
        const row = subagents?.find((r) => r.conversationId === bgId) ?? null;
        const record = subagentRecords?.[bgId] ?? null;
        const canInteract = Boolean(row?.canInteract);
        const isClosed = row ? row.isClosed : isClosedSubagentThread(turns, bgId);
        const childPending = (subagentPendingRequests ?? []).filter((req) => {
          const p = req.params as Record<string, unknown> | undefined;
          return p?.threadId === bgId || p?.conversationId === bgId;
        });
        return (
          <div
            className="diff-drawer-body diff-drawer-bg-agent-body"
            data-testid="diff-drawer-background-agent-tab"
            data-background-agent-id={bgId}
            style={{
              padding: 0,
              display: "flex",
              flexDirection: "column",
              flex: 1,
              minHeight: 0,
              overflow: "hidden",
            }}
          >
            <BackgroundAgentTranscriptView
              conversationId={bgId}
              displayName={activeTabObj.title}
              record={record}
              row={row}
              canInteract={canInteract}
              isClosed={isClosed}
              isLoading={isSubagentLoading(bgId)}
              pendingRequests={childPending}
              responseStates={subagentResponseStates}
              subagentLookup={subagentLookup}
              onRespondServerRequest={onRespondSubagentRequest}
              onRespondServerRequestError={onRespondSubagentRequestError}
              onSendMessage={onSendSubagentMessage}
              onInterrupt={onInterruptSubagent}
              onOpenFile={handleSubagentOpenFile}
              onOpenSubagent={handleOpenBackgroundAgentTab}
              onOpenInMainView={onOpenSubagentInMainView}
              showStandaloneHeader={true}
            />
          </div>
        );
      })()}

      {/* TAB: IN-APP BROWSER */}
      {activeKind === "browser" && activeTabObj?.url && (
        <div className="in-app-browser-container" data-testid="in-app-browser-container">
          <BrowserToolbar
            currentUrl={activeTabObj.url}
            canGoBack={canBrowserGoBack}
            canGoForward={canBrowserGoForward}
            loading={Boolean(activeTabObj.loading)}
            nativeEngine={nativeBrowserSupported}
            onBack={() => navigateBrowserHistory(-1)}
            onForward={() => navigateBrowserHistory(1)}
            onReload={handleReloadBrowser}
            onNavigate={handleNavigateUrl}
            onClose={() => handleCloseTab(activeTabId)}
            onNotify={showToast}
            onOpenBrowserSettings={onOpenBrowserSettings}
            onPopoverOpenChange={syncBrowserPopoverOcclusion}
          />
          {nativeBrowserSupported ? (
            <div
              ref={browserHostRef}
              className="in-app-browser-frame-wrap in-app-browser-native-host"
              data-testid="in-app-browser-native-host"
              data-browser-tab-id={activeTabObj.id}
              data-browser-url={activeTabObj.url}
              data-browser-loading={String(Boolean(activeTabObj.loading))}
              data-browser-visible={String(nativeBrowserVisible)}
            >
              {activeTabObj.browserError ? (
                <div role="alert" style={{ padding: 16, fontSize: 13 }}>
                  内置 WebView2 浏览器加载失败：{activeTabObj.browserError}
                </div>
              ) : browserOccluded ? (
                <div role="status" style={{ padding: 16, fontSize: 13, opacity: 0.72 }}>
                  内置 WebView2 视图已为上层弹窗/菜单暂时隐藏，关闭后自动恢复。
                </div>
              ) : null}
            </div>
          ) : (
            <div className="in-app-browser-frame-wrap">
              <iframe
                key={`${activeTabObj.id}:${activeTabObj.url}:${browserReloadTokens[activeTabObj.id] || 0}`}
                src={activeTabObj.url}
                title={activeTabObj.title}
                className="in-app-browser-iframe"
                sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
              />
            </div>
          )}
        </div>
      )}

      {/* TAB 1: CHANGES & CODE REVIEW */}
      {activeKind === "changes" ? (
        <div className="diff-drawer-body">
          {/* Official 26.1120 Single-Row Changes Header Toolbar (397775 / 809359 / 397404) */}
          {(() => {
            const sourceLabels: Record<typeof diffMode, string> = {
              lastTurn: "最近一轮",
              branch: "分支",
              working: "未提交",
              unstaged: "未暂存",
              staged: "已暂存",
              commits: "提交",
            };
            const selectedCommitObj = diffMode === "commits" && selectedCommitHash
              ? history?.commits.find((c) => c.hash === selectedCommitHash)
              : null;
            const currentSourceLabel = selectedCommitObj
              ? `提交 · ${selectedCommitObj.shortHash}`
              : sourceLabels[diffMode];
            const isGitRepo = Boolean(gitStatus?.isGitRepo);
            const hasRepoChanges = (gitStatus?.entries?.length || 0) > 0 || displayedEntries.length > 0;
            const noRepoReason = "当前目录不是 Git 仓库";
            const busyReason = "Git 操作进行中";
            const commitDisabledReason = !cwd || !isGitRepo
              ? noRepoReason
              : gitWriteBusy
                ? busyReason
                : !hasRepoChanges
                  ? "当前没有可提交的更改"
                  : "";
            const pushDisabledReason = !cwd || !isGitRepo
              ? noRepoReason
              : gitWriteBusy
                ? busyReason
                : !gitStatus?.branch
                  ? "当前处于分离 HEAD，请先创建分支"
                  : "";
            const branchDisabledReason = !cwd || !isGitRepo
              ? noRepoReason
              : gitWriteBusy
                ? busyReason
                : "";
            const prDisabledReason = !cwd || !isGitRepo
              ? noRepoReason
              : gitWriteBusy
                ? busyReason
                : !gitStatus?.branch
                  ? "当前处于分离 HEAD，请先创建分支"
                  : !gitStatus?.upstreamRef
                    ? "请先推送当前分支到远端并登录 GitHub CLI 后创建 PR"
                    : "";
            return (
              <div className="diff-mode-bar" data-testid="changes-header-toolbar">
                <button
                  type="button"
                  className="diff-source-trigger"
                  aria-label="查阅来源"
                  aria-haspopup="menu"
                  title="查阅来源"
                  popoverTarget="diff-source-menu"
                  onClick={(event) => positionReviewPopover(event, setSourceMenuPos, 188, "left")}
                >
                  <span className="diff-source-trigger-label">{currentSourceLabel}</span>
                  <ChevronDownIcon size={12} />
                </button>
                <div
                  id="diff-source-menu"
                  className="diff-popover-menu diff-source-menu"
                  popover="auto"
                  role="menu"
                  aria-label="查阅来源"
                  style={sourceMenuPos}
                  onToggle={(event) => {
                    if (event.currentTarget.matches(":popover-open")) {
                      event.currentTarget.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
                    }
                  }}
                >
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={diffMode === "lastTurn"}
                    popoverTarget="diff-source-menu"
                    popoverTargetAction="hide"
                    onClick={() => setDiffMode("lastTurn")}
                  >
                    <span>最近一轮</span>
                    {diffMode === "lastTurn" && <CheckIcon size={13} />}
                  </button>
                  {!lastTurnOnly && <>
                    <div className="diff-popover-sep" role="separator" />
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={diffMode === "branch"}
                      popoverTarget="diff-source-menu"
                      popoverTargetAction="hide"
                      onClick={() => setDiffMode("branch")}
                    >
                      <span>分支</span>
                      {diffMode === "branch" && <CheckIcon size={13} />}
                    </button>
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={diffMode === "working"}
                      popoverTarget="diff-source-menu"
                      popoverTargetAction="hide"
                      onClick={() => setDiffMode("working")}
                    >
                      <span>未提交</span>
                      {diffMode === "working" && <CheckIcon size={13} />}
                    </button>
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={diffMode === "unstaged"}
                      popoverTarget="diff-source-menu"
                      popoverTargetAction="hide"
                      onClick={() => setDiffMode("unstaged")}
                    >
                      <span>未暂存</span>
                      {diffMode === "unstaged" && <CheckIcon size={13} />}
                    </button>
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={diffMode === "staged"}
                      popoverTarget="diff-source-menu"
                      popoverTargetAction="hide"
                      onClick={() => setDiffMode("staged")}
                    >
                      <span>已暂存</span>
                      {diffMode === "staged" && <CheckIcon size={13} />}
                    </button>
                    <div className="diff-popover-sep" role="separator" />
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={diffMode === "commits"}
                      popoverTarget="diff-source-menu"
                      popoverTargetAction="hide"
                      onClick={() => setDiffMode("commits")}
                    >
                      <span>提交</span>
                      {diffMode === "commits" && <CheckIcon size={13} />}
                    </button>
                  </>}
                </div>

                <div className="diff-layout-switch">
                  {!lastTurnOnly && (
                    <button
                      type="button"
                      className="diff-toolbar-icon-btn"
                      onClick={() => {
                        onRefreshGit();
                        showToast("已刷新 Git 状态");
                      }}
                      disabled={!cwd}
                      aria-label="刷新"
                      title="刷新"
                    >
                      <RefreshIcon size={13} />
                    </button>
                  )}

                  <button
                    type="button"
                    className={`diff-toolbar-icon-btn ${hideWhitespace || wordWrap || diffsCollapsed ? "active" : ""}`}
                    aria-label="“变更”选项"
                    aria-haspopup="menu"
                    title="“变更”选项"
                    popoverTarget="diff-display-options"
                    onClick={(event) => positionReviewPopover(event, setOptionsMenuPos, 224, "right")}
                  >
                    <EllipsisIcon size={14} />
                  </button>
                  <div
                    id="diff-display-options"
                    className="diff-popover-menu diff-display-options"
                    popover="auto"
                    role="menu"
                    aria-label="“变更”选项"
                    style={optionsMenuPos}
                    onToggle={(event) => {
                      if (event.currentTarget.matches(":popover-open")) {
                        event.currentTarget.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
                      }
                    }}
                  >
                    {diffMode !== "lastTurn" && (
                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={hideWhitespace}
                        popoverTarget="diff-display-options"
                        popoverTargetAction="hide"
                        onClick={() => {
                          setHideWhitespace(current => !current);
                          setDiffContent("");
                          setLoadingDiff(true);
                          setCommentLineIdx(null);
                          setCommentText("");
                        }}
                      >
                        <span>隐藏空白字符</span>
                        {hideWhitespace && <CheckIcon size={13} />}
                      </button>
                    )}
                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={wordWrap}
                      popoverTarget="diff-display-options"
                      popoverTargetAction="hide"
                      onClick={() => setWordWrap((v) => !v)}
                    >
                      <span>自动换行</span>
                      {wordWrap && <CheckIcon size={13} />}
                    </button>
                    <div className="diff-popover-sep" role="separator" />
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={diffLayout === "unified"}
                      popoverTarget="diff-display-options"
                      popoverTargetAction="hide"
                      onClick={() => setDiffLayout("unified")}
                    >
                      <span>统一</span>
                      {diffLayout === "unified" && <CheckIcon size={13} />}
                    </button>
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={diffLayout === "split"}
                      popoverTarget="diff-display-options"
                      popoverTargetAction="hide"
                      onClick={() => setDiffLayout("split")}
                    >
                      <span>并排</span>
                      {diffLayout === "split" && <CheckIcon size={13} />}
                    </button>
                    <div className="diff-popover-sep" role="separator" />
                    <button
                      type="button"
                      role="menuitem"
                      popoverTarget="diff-display-options"
                      popoverTargetAction="hide"
                      onClick={() => setDiffsCollapsed((v) => !v)}
                    >
                      <span>{diffsCollapsed ? "展开全部差异" : "折叠全部差异"}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      popoverTarget="diff-display-options"
                      popoverTargetAction="hide"
                      disabled={whitespaceFiltered || !diffContent.trim()}
                      title={whitespaceFiltered ? "显示空白字符后可复制完整 git apply 命令" : !diffContent.trim() ? "当前暂无改动差异可复制" : "复制 git apply 命令到剪贴板"}
                      onClick={handleCopyGitApply}
                    >
                      <span>复制 git apply 命令</span>
                    </button>
                    <div className="diff-popover-sep" role="separator" />
                    <button
                      type="button"
                      role="menuitem"
                      disabled
                      aria-disabled="true"
                      title="差异视图暂不支持加载完整文件上下文"
                    >
                      <span>加载完整文件</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled
                      aria-disabled="true"
                      title="差异视图暂不支持词级差异高亮"
                    >
                      <span>词级差异</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled
                      aria-disabled="true"
                      title="差异视图暂不支持隐藏导入内容"
                    >
                      <span>隐藏导入内容</span>
                    </button>
                  </div>

                  <button
                    ref={gitActionsTriggerRef}
                    type="button"
                    className="diff-git-actions-trigger"
                    aria-label="Git 操作"
                    aria-haspopup="menu"
                    title="Git 操作"
                    popoverTarget="diff-git-actions-menu"
                    onClick={(event) => positionReviewPopover(event, setGitMenuPos, 200, "right")}
                  >
                    <GitBranchIcon size={13} />
                    <span>Git 操作</span>
                    <ChevronDownIcon size={11} />
                  </button>
                  <div
                    id="diff-git-actions-menu"
                    className="diff-popover-menu diff-git-actions-menu"
                    popover="auto"
                    role="menu"
                    aria-label="Git 操作"
                    style={gitMenuPos}
                    onToggle={(event) => {
                      if (event.currentTarget.matches(":popover-open")) {
                        event.currentTarget.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
                      }
                    }}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      popoverTarget="diff-git-actions-menu"
                      popoverTargetAction="hide"
                      disabled={Boolean(commitDisabledReason)}
                      aria-disabled={Boolean(commitDisabledReason) || undefined}
                      title={commitDisabledReason || "提交当前仓库更改"}
                      onClick={() => openGitModal("commit")}
                    >
                      <span>提交…</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      popoverTarget="diff-git-actions-menu"
                      popoverTargetAction="hide"
                      disabled={Boolean(pushDisabledReason)}
                      aria-disabled={Boolean(pushDisabledReason) || undefined}
                      title={pushDisabledReason || "推送当前分支到远程仓库"}
                      onClick={() => void handlePush()}
                    >
                      <span>{pushing ? "推送中…" : "推送"}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      popoverTarget="diff-git-actions-menu"
                      popoverTargetAction="hide"
                      disabled={Boolean(branchDisabledReason)}
                      aria-disabled={Boolean(branchDisabledReason) || undefined}
                      title={branchDisabledReason || "基于当前提交创建新分支"}
                      onClick={() => openGitModal("branch")}
                    >
                      <span>创建分支…</span>
                    </button>
                    <div className="diff-popover-sep" role="separator" />
                    <button
                      type="button"
                      role="menuitem"
                      popoverTarget="diff-git-actions-menu"
                      popoverTargetAction="hide"
                      disabled={Boolean(prDisabledReason)}
                      aria-disabled={Boolean(prDisabledReason) || undefined}
                      title={prDisabledReason || "使用 GitHub CLI 创建 Pull Request"}
                      onClick={() => openGitModal("pr")}
                    >
                      <span>创建 PR…</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    className={`diff-toolbar-icon-btn ${fileTreeWidth > 0 ? "active" : ""}`}
                    onClick={() => setFileTreeWidth((value) => (value > 0 ? 0 : 250))}
                    aria-label={fileTreeWidth > 0 ? "隐藏文件" : "显示文件"}
                    aria-pressed={fileTreeWidth > 0}
                    title={fileTreeWidth > 0 ? "隐藏文件" : "显示文件"}
                  >
                    <FolderIcon size={14} />
                  </button>
                </div>
              </div>
            );
          })()}

          {needsBaseBranch && (
            <div className="diff-branch-filter-row">
              <span className="muted-text">基准分支:</span>
              <select
                className="branch-input-mini"
                value={baseBranch}
                onChange={(e) => setBaseBranch(e.target.value)}
              >
                <option value="" disabled>选择基准分支</option>
                {baseBranch && !branches.includes(baseBranch) && <option value={baseBranch}>{baseBranch}</option>}
                {branches.map(branch => <option key={branch} value={branch}>{branch}</option>)}
              </select>
              {diffMode === "commits" && !!history?.commits.length && (
                <select
                  className="branch-input-mini"
                  aria-label="分支提交"
                  style={{ minWidth: 0 }}
                  value={selectedCommitHash}
                  onChange={event => {
                    setCommitSelection({ scope: historyScope, hash: event.target.value });
                    setSelectedFile(null);
                    setCommentLineIdx(null);
                    setCommentText("");
                  }}
                >
                  <option value="" disabled>选择提交</option>
                  {history.commits.map(commit => (
                    <option key={commit.hash} value={commit.hash}>{commit.shortHash} {commit.subject}</option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Scrollable Main Area */}
          <div className="diff-content-scroll-area workspace-review-body">
            {diffMode === "lastTurn" ? (
              loadingDiff ? (
                <div className="empty-hint-small" role="status">读取中…</div>
              ) : !diffContent.trim() || parsedLines.length === 0 ? (
                <div className="diff-empty-state-card">
                  <div className="diff-empty-icon-circle">
                    <CheckIcon size={24} />
                  </div>
                  <div className="diff-empty-title">上一轮无文件更改</div>
                  <div className="diff-empty-desc">最近一轮对话未产生代码差异。</div>
                </div>
              ) : (
                <div className="diff-code-container">
                  {diffLayout === "split" ? (
                    <div className={`diff-split-grid ${wordWrap ? "diff-word-wrap" : ""}`}>
                      {["旧版本 (Original)", "新版本 (Modified)"].map((title, side) => (
                        <div key={title} className="diff-split-col" style={{ gridColumn: side + 1, gridRow: `1 / span ${splitRows.length + 1}` }}>
                          <div className="diff-split-col-header">{title}</div>
                          {splitRows.map((row, rowIndex) => {
                            const lineIndex = row[side];
                            const line = lineIndex === null ? undefined : parsedLines[lineIndex];
                            return (
                              <div key={rowIndex} className="diff-split-cell" aria-hidden={line ? undefined : true}>
                                {line && (
                                  <div className={`diff-line diff-line-${line.type}`}>
                                    <span className="diff-ln">{(side === 0 ? line.oldLine : line.newLine) ?? ""}</span>
                                    <span className="diff-tx">{line.raw || " "}</span>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className={`diff-pre ${wordWrap ? "diff-word-wrap" : ""}`}>
                      {parsedLines.map((line, i) => (
                        <div key={i} className={`diff-line diff-line-${line.type}`}>
                          <span className="diff-ln">{line.oldLine ?? ""}</span>
                          <span className="diff-ln">{line.newLine ?? ""}</span>
                          <span className="diff-tx">{line.raw || " "}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            ) : needsBaseBranch && !baseBranch ? (
              <div className="empty-hint-small" role="status">请选择基准分支。</div>
            ) : diffMode === "commits" && !selectedCommitHash ? (
              <div className="empty-hint-small" role={history?.error !== undefined ? "alert" : "status"}>
                {!history ? "正在读取分支提交…" : history.error !== undefined
                  ? `无法读取分支提交：${history.error}` : history.commits.length ? "请选择一个提交。" : "当前分支没有超出基准的提交。"}
              </div>
            ) : showingComparison && (comparisonPending || comparison?.error !== undefined) ? (
              <div className="empty-hint-small" role={comparison?.error !== undefined ? "alert" : "status"}>
                {comparisonPending ? "正在读取差异…" : `无法读取差异：${comparison?.error}`}
              </div>
            ) : displayedEntries.length === 0 && modelReviewComments.length === 0 ? (
              /* Official Codex App 26.1120 Empty State Card */
              <div className="diff-empty-state-card">
                <div className="diff-empty-icon-circle">
                  {gitStatus?.isGitRepo === false ? <GitBranchIcon size={22} /> : <CheckIcon size={24} />}
                </div>
                <div className="diff-empty-title">
                  {gitStatus?.isGitRepo === false
                    ? "创建 Git 代码仓库"
                    : whitespaceFiltered
                      ? "隐藏空白字符后没有文件差异"
                      : diffMode === "staged"
                        ? "无暂存更改"
                        : diffMode === "unstaged"
                          ? "无未暂存更改"
                          : "尚无文件更改"}
                </div>
                <div className="diff-empty-desc">
                  {gitStatus?.isGitRepo === false
                    ? "追踪、审阅和撤销此项目的更改。"
                    : whitespaceFiltered
                      ? "可在“变更”选项中显示空白字符"
                      : diffMode === "staged"
                        ? "接受编辑内容并暂存"
                        : diffMode === "unstaged"
                          ? "代码更改将在此处显示"
                          : diffMode === "commits"
                            ? "该提交与父提交没有文件差异"
                            : diffMode === "branch"
                              ? "此分支与基准分支内容一致"
                              : "此项目中的更改将显示在此处。"}
                </div>
              </div>
            ) : (
              <>
                {fileTreeWidth > 0 && <WorkspaceFileTree width={fileTreeWidth} onResize={setFileTreeWidth}>
<div className="diff-file-list">
                  <div className="diff-file-list-header">
                    <span>
                      已更改的文件 ({displayedEntries.length})
                      {visibleDiffStats && (
                        <span className="diff-stat-inline">
                          <span className="diff-add">+{visibleDiffStats.additions}</span>{" "}
                          <span className="diff-del">-{visibleDiffStats.deletions}</span>
                        </span>
                      )}
                    </span>
                    <div className="diff-file-bulk-actions">
                      <button
                        type="button"
                        className="mini-link-btn"
                        onClick={() => setSelectedFile(null)}
                      >
                        所有更改
                      </button>
                      {diffMode !== "commits" && <>
                      <button
                        type="button"
                        className="mini-link-btn"
                        onClick={() => handleStage()}
                        disabled={gitWriteBusy || !gitStatus?.entries.some(entry => entry.unstaged || entry.untracked)}
                      >
                        全暂存
                      </button>
                      <button
                        type="button"
                        className="mini-link-btn"
                        onClick={() => handleUnstage()}
                        disabled={gitWriteBusy || !gitStatus?.entries.some(entry => entry.staged)}
                      >
                        全取消
                      </button>
                      <button
                        type="button"
                        className="mini-link-btn danger"
                        onClick={handleDiscardAll}
                        disabled={gitWriteBusy || whitespaceFiltered || (diffMode === "branch" && discardableEntries.length === 0)}
                        title={whitespaceFiltered ? "显示空白字符后可放弃全部更改" : "放弃工作区中全部未提交的修改"}
                      >
                        全放弃
                      </button>
                      </>}
                    </div>
                  </div>

                  <div className="diff-file-items">
                    {displayedEntries.map((entry) => {
                      const isViewed = Boolean(viewedFiles[entry.path]);
                      return (
                        <div
                          key={entry.path}
                          className={`diff-file-row ${
                            selectedFile === entry.path ? "active" : ""
                          } ${isViewed ? "viewed" : ""}`}
                          onClick={() => setSelectedFile(entry.path)}
                        >
                          <span
                            className={`git-status-tag status-${
                              entry.untracked ? "u" : entry.staged ? "s" : "m"
                            }`}
                          >
                            {entry.status || "M"}
                          </span>
                          <span className="diff-file-path" title={entry.path}>
                            {entry.path}
                          </span>
                          <div
                            className="diff-file-row-btns"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className={`mini-action-btn ${isViewed ? "active" : ""}`}
                              onClick={() =>
                                setViewedFiles((prev) => ({
                                  ...prev,
                                  [entry.path]: !prev[entry.path],
                                }))
                              }
                              title="标记为已审阅"
                            >
                              ✓
                            </button>
                            {(entry.unstaged || entry.untracked) && (
                              <button
                                type="button"
                                className="mini-action-btn"
                                onClick={() => handleStage(entry.path)}
                                disabled={gitWriteBusy}
                                title="暂存文件"
                              >
                                <PlusIcon size={12} />
                              </button>
                            )}
                            {entry.staged && (
                              <button
                                type="button"
                                className="mini-action-btn"
                                onClick={() => handleUnstage(entry.path)}
                                disabled={gitWriteBusy}
                                title="取消暂存"
                              >
                                -
                              </button>
                            )}
                            {(diffMode === "branch" ? entry.unstaged || entry.untracked : diffMode !== "commits") && <button
                              type="button"
                              className="mini-action-btn danger"
                              onClick={() => handleDiscard(entry.path)}
                              disabled={gitWriteBusy}
                              title="放弃更改"
                            >
                              <TrashIcon size={12} />
                            </button>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                </WorkspaceFileTree>}

                {/* Diff Code Viewer (Unified or Split + Inline Line Comments) */}
                <div className="diff-code-container">
                  {unanchoredFindings.length > 0 && <section className="diff-unanchored-findings" aria-label="未定位到当前差异行的审查发现">
                    {unanchoredFindings.map(comment => <div key={comment.id}>
                      <ModelFinding comment={comment} />
                      <span className="diff-model-finding-location">{reviewPathKey(comment.rootPath) !== reviewPathKey(cwd) ? "该发现属于另一工作区" : loadingDiff ? "正在读取差异" : "该文件或行范围不在当前差异中"}</span>
                      <button type="button" className="mini-link-btn" disabled={reviewPathKey(comment.rootPath) !== reviewPathKey(cwd)} onClick={() => openFinding(comment)}>查看文件</button>
                    </div>)}
                  </section>}
                  {loadingDiff ? (
                    <div className="empty-hint-small">正在加载 Diff...</div>
                  ) : !diffContent.trim() ? (
                    <div className="empty-hint-small">选择文件以查看详细差异</div>
                  ) : diffsCollapsed ? (
                    <div className="diff-collapsed-list" data-testid="diff-collapsed-list">
                      {collapsedDiffFiles.map((item) => (
                        <div key={item.file} className="diff-collapsed-file-row">
                          <span className="diff-file-path" title={item.file}>{item.file}</span>
                          <span className="diff-stat-inline">
                            <span className="diff-add">+{item.additions}</span>{" "}
                            <span className="diff-del">-{item.deletions}</span>
                          </span>
                          <button
                            type="button"
                            className="mini-link-btn"
                            onClick={() => {
                              setSelectedFile(item.file === "当前变更" ? null : item.file);
                              setDiffsCollapsed(false);
                            }}
                          >
                            展开
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : diffLayout === "split" ? (
                    <div className={`diff-split-grid ${wordWrap ? "diff-word-wrap" : ""}`}>
                      {["旧版本 (Original)", "新版本 (Modified)"].map((title, side) => (
                        <div key={title} className="diff-split-col" style={{ gridColumn: side + 1, gridRow: `1 / span ${splitRows.length + 1}` }}>
                          <div className="diff-split-col-header">{title}</div>
                          {splitRows.map((row, rowIndex) => {
                            const lineIndex = row[side];
                            const line = lineIndex === null ? undefined : parsedLines[lineIndex];
                            return (
                              <div key={rowIndex} className="diff-split-cell" aria-hidden={line ? undefined : true}>
                                {line && (
                                  <div className={`diff-line diff-line-${line.type}`}>
                                    <span className="diff-ln">{(side === 0 ? line.oldLine : line.newLine) ?? ""}</span>
                                    <span className="diff-tx">{line.raw || " "}</span>
                                  </div>
                                )}
                                {line && side === 1 && renderLineFindings(line)}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className={`diff-pre ${wordWrap ? "diff-word-wrap" : ""}`}>
                      {parsedLines.map((line, i) => {
                        const isCommentable = line.type !== "meta" && line.type !== "hunk";
                        const buildInlineCommentPrompt = () => {
                          const targetLabel = line.file || "当前变更";
                          return `请查看 \`${targetLabel}\` 中的这行变更：\n\`\`\`diff\n${line.raw}\n\`\`\`\n评审意见：${commentText.trim()}`;
                        };
                        const sendInlineCommentNow = () => {
                          if (!commentText.trim()) return;
                          onSendReviewComment?.(buildInlineCommentPrompt());
                          setCommentText("");
                          setCommentLineIdx(null);
                        };
                        const submitInlineComment = () => {
                          if (!commentText.trim()) return;
                          if (onAddCommentAttachment) {
                            const targetLabel = line.file || selectedFile || "当前变更";
                            const lineNum = line.newLine ?? line.oldLine ?? 1;
                            onAddCommentAttachment({
                              id: `diff-comment-${Date.now()}-${i}`,
                              filePath: targetLabel,
                              startLine: lineNum,
                              endLine: lineNum,
                              comment: commentText.trim(),
                              codeExcerpt: line.raw,
                            });
                            setCommentText("");
                            setCommentLineIdx(null);
                            return;
                          }
                          sendInlineCommentNow();
                        };
                        return (
                        <React.Fragment key={i}>
                          <div
                            className={`diff-line diff-line-${line.type}${isCommentable ? " clickable" : ""}`}
                            onClick={
                              isCommentable
                                ? () => setCommentLineIdx(commentLineIdx === i ? null : i)
                                : undefined
                            }
                          >
                            <span className="diff-ln">{line.oldLine ?? ""}</span>
                            <span className="diff-ln">{line.newLine ?? ""}</span>
                            <span className="diff-tx">{line.raw || " "}</span>
                          </div>
                          {renderLineFindings(line)}
                          {isCommentable && commentLineIdx === i && (
                            <div className="diff-inline-comment-box">
                              <input
                                className="commit-input"
                                placeholder={`针对此行向 Codex 提出修改意见...`}
                                value={commentText}
                                onChange={(e) => setCommentText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    submitInlineComment();
                                  } else if (e.key === "Escape") {
                                    e.preventDefault();
                                    setCommentText("");
                                    setCommentLineIdx(null);
                                  }
                                }}
                                autoFocus
                              />
                              <button
                                type="button"
                                className="primary-btn compact"
                                onClick={submitInlineComment}
                              >
                                {onAddCommentAttachment ? "添加到对话" : "发送给 Codex"}
                              </button>
                              {onAddCommentAttachment && onSendReviewComment && (
                                <button
                                  type="button"
                                  className="secondary-btn compact"
                                  onClick={sendInlineCommentNow}
                                >
                                  立即发送
                                </button>
                              )}
                            </div>
                          )}
                        </React.Fragment>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

        </div>
      ) : null}

      {/* TAB 2: FILES & EDITOR */}
      {activeKind === "files" ? (
        <div className="diff-drawer-body workspace-files-body">
          {fileTreeWidth > 0 && <WorkspaceFileTree width={fileTreeWidth} onResize={setFileTreeWidth}>
          <div className="file-browser-path-bar">
            {fileTreeRoots.length > 1 && <select className="workspace-tree-root" aria-label="选择文件树根目录" title={currentDir} value={currentDir}
              onChange={event => { ++dirLoadSeqRef.current; setDirEntries([]); setDirError(null); setFileSearchHits([]); setExplorerDraft(null); setCurrentDir(event.target.value); }}>
              {fileTreeRoots.map(root => <option key={root} value={root} title={root}>{baseNameFsPath(root) || root}</option>)}
            </select>}
            <span className="file-browser-cwd" title={currentDir}>
              {currentDir}
            </span>
            <div className="fe-path-actions">
              {watchActive && (
                <span
                  className="fe-live-dot"
                  title="已通过 fs/watch 监听当前目录，文件变化会自动刷新"
                >
                  ●
                </span>
              )}
              <button
                className="fe-icon-btn"
                title="刷新当前目录"
                disabled={dirLoading}
                onClick={() => void refreshDirectory(currentDir)}
              >
                <RefreshIcon size={12} />
              </button>
              {currentDir !== cwd && (
                <button
                  className="mini-link-btn"
                  onClick={() => {
                    setCurrentDir(cwd);
                  }}
                >
                  返回聊天根目录
                </button>
              )}
            </div>
          </div>

          <details className="workspace-file-actions"><summary>文件操作</summary>
          <div className="fe-toolbar">
            <button
              className="fe-toolbar-btn"
              title="在当前目录新建文件"
              disabled={explorerBusy}
              onClick={() => beginCreateDraft("createFile")}
            >
              <PlusIcon size={12} />
              <span>新建文件</span>
            </button>
            <button
              className="fe-toolbar-btn"
              title="在当前目录新建文件夹"
              disabled={explorerBusy}
              onClick={() => beginCreateDraft("createDir")}
            >
              <FolderIcon size={12} />
              <span>新建文件夹</span>
            </button>
            <button
              className="fe-toolbar-btn"
              title="复制当前目录绝对路径"
              onClick={() => void handleCopyPath(currentDir)}
            >
              <CopyIcon size={12} />
              <span>复制路径</span>
            </button>
            {dirLoading && <span className="fe-toolbar-hint">加载中…</span>}
            {explorerBusy && <span className="fe-toolbar-hint">处理中…</span>}
          </div>

          </details>

          {explorerDraft && (
            <form className="fe-inline-form" onSubmit={submitExplorerDraft}>
              <span className="fe-inline-label" title={explorerDraftLabel}>
                {explorerDraftLabel}
              </span>
              <input
                className="fe-inline-input"
                autoFocus
                placeholder={
                  explorerDraft.mode === "rename" ? "新名称" : "名称"
                }
                value={explorerDraft.value}
                disabled={explorerBusy}
                onChange={(event) =>
                  setExplorerDraft((prev) =>
                    prev ? { ...prev, value: event.target.value } : prev
                  )
                }
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                  if (event.key === "Escape") {
                    event.preventDefault();
                    cancelExplorerDraft();
                  }
                }}
              />
              <button
                type="submit"
                className="fe-toolbar-btn primary"
                disabled={explorerBusy || !explorerDraft.value.trim()}
              >
                {explorerDraft.mode === "rename" ? "重命名" : "创建"}
              </button>
              <button
                type="button"
                className="fe-toolbar-btn"
                disabled={explorerBusy}
                onClick={cancelExplorerDraft}
              >
                取消
              </button>
            </form>
          )}

          <div className="diff-branch-filter-row">
            <SearchIcon size={13} />
            <input
              className="branch-input-mini"
              placeholder="筛选文件…"
              value={fileFilterQuery}
              onChange={(e) => setFileFilterQuery(e.target.value)}
            />
          </div>

          <details className="workspace-all-files" open><summary>所有文件</summary>
          <div className="file-browser-list" role="tree" aria-label="所有文件">
            {fileFilterQuery.trim() ? (
              fileSearchLoading ? <div className="workspace-tree-status" role="status">正在筛选文件…</div> :
              fileSearchError ? <div className="workspace-tree-status" role="alert" title={fileSearchError}>无法筛选文件，请更改筛选条件后重试。</div> :
              fileSearchHits.length === 0 ? <div className="workspace-tree-status">未找到文件</div> : fileSearchHits.map((hit) => (
                <div
                  key={hit.absPath}
                  className={`diff-file-row ${
                    selectedTreePath === hit.absPath ? "active" : ""
                  }`}
                  role="button" tabIndex={0} aria-label={hit.relPath}
                  draggable={true}
                  onDragStart={(event) => {
                    if (!event.dataTransfer) return;
                    event.dataTransfer.setData("application/x-codex-workspace-path", hit.absPath);
                    event.dataTransfer.setData("text/plain", hit.absPath);
                    event.dataTransfer.effectAllowed = "copyLink";
                  }}
                  onClick={() => setSelectedTreePath(hit.absPath)}
                  onDoubleClick={() => void openFilePreview(hit.absPath)}
                  onKeyDown={event => {
                    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void openFilePreview(hit.absPath);
                    }
                  }}
                >
                  <span className="file-icon-tag"><FileCodeIcon size={13} /></span>
                  <span className="diff-file-path">{hit.relPath}</span>
                </div>
              ))
            ) : dirError ? (
              <div className="empty-hint-small fe-dir-error">
                <span>⚠️ 目录无法访问或已失效</span>
                {cwd && currentDir !== cwd && (
                  <button
                    type="button"
                    className="secondary-btn compact"
                    style={{ marginTop: 8 }}
                    onClick={() => {
                      setDirError(null);
                      setCurrentDir(cwd);
                    }}
                  >
                    返回工作区根目录
                  </button>
                )}
              </div>
            ) : dirEntries.length === 0 ? (
              <div className="empty-hint-small">
                {dirLoading ? "正在加载目录…" : "目录为空"}
              </div>
            ) : (
              dirEntries.map(item => <WorkspaceDirectoryEntry key={`${connectionIdentity}:${currentDir}:${item.path}`} item={item} depth={0} refreshToken={dirEntries} renderRow={renderFileTreeEntry}
                reveal={directoryReveal?.cwd === cwd && currentDir === (directoryReveal.root ?? cwd) ? directoryReveal : undefined} />)
            )}
          </div>

          </details>
          </WorkspaceFileTree>}
          {!filePreview && <div className="workspace-file-empty">从文件树选择文件，双击打开</div>}
          {filePreview && (
            <div className="file-editor-pane" ref={filePreviewPaneRef} tabIndex={-1}>
              <div className="file-editor-header">
                <span className="file-editor-title" title={filePreview.path}>
                  {filePreview.path.split(/[\\/]/).pop()}
                  {isDirty ? " •" : ""}
                </span>
                <div className="file-editor-search-wrap">
                  <input
                    className="in-file-search-input"
                    placeholder="查找内容..."
                    value={inFileSearch}
                    onChange={(e) => setInFileSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
                      if (e.key === "Enter") {
                        e.preventDefault();
                        jumpToInFileMatch(e.shiftKey ? -1 : 1, false);
                      } else if (e.key === "Escape") {
                        e.preventDefault();
                        setInFileSearch("");
                        fileEditorRef.current?.focus();
                      }
                    }}
                  />
                  {inFileSearch.trim() && (
                    <>
                      <span style={{ fontSize: "calc(11px * var(--font-ui-scale, 1))", color: "var(--text-tertiary)", whiteSpace: "nowrap" }}>
                        {inFileSearchMatches.length > 0 && inFileSearchIdx >= 0
                          ? `${inFileSearchIdx + 1}/${inFileSearchMatches.length}`
                          : inFileSearchMatches.length}{" "}
                        处匹配
                      </span>
                      <button
                        type="button"
                        className="fe-icon-btn"
                        title="上一处匹配 (Shift+Enter)"
                        aria-label="上一处匹配"
                        disabled={inFileSearchMatches.length === 0}
                        onClick={() => jumpToInFileMatch(-1, true)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="fe-icon-btn"
                        title="下一处匹配 (Enter)"
                        aria-label="下一处匹配"
                        disabled={inFileSearchMatches.length === 0}
                        onClick={() => jumpToInFileMatch(1, true)}
                      >
                        ↓
                      </button>
                    </>
                  )}
                </div>
                <div className="file-editor-actions">
                  {!filePreview.isBinary && !filePreview.isImage && (
                    <>
                      <button
                        type="button"
                        className="secondary-btn compact"
                        data-testid="file-viewer-mode-toggle"
                        title={fileEditMode ? "切换到代码预览模式" : "切换到编辑模式"}
                        onClick={() => {
                          setFileEditMode((prev) => {
                            const next = !prev;
                            if (next) {
                              window.requestAnimationFrame(() => fileEditorRef.current?.focus());
                            }
                            return next;
                          });
                        }}
                      >
                        {fileEditMode ? "预览" : "编辑"}
                      </button>
                      <button
                        className="primary-btn compact"
                        disabled={!isDirty || savingFile}
                        onClick={saveEditedFile}
                      >
                        {savingFile ? "保存中..." : isDirty ? "保存修改" : "已保存"}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="fe-icon-btn"
                    aria-label="关闭预览"
                    title="关闭预览"
                    onClick={() => { void closeFilePreview(); }}
                  >
                    <CloseIcon size={12} />
                  </button>
                </div>
              </div>
              {filePreview.isImage && filePreview.base64DataUrl ? (
                <div className="file-image-preview">
                  <img src={filePreview.base64DataUrl} alt="文件图片预览" />
                </div>
              ) : filePreview.isBinary ? (
                <div className="empty-hint-small">二进制文件无法直接编辑</div>
              ) : (
                <>
                {visibleReviewFinding && reviewPathKey(filePreview.path) === reviewPathKey(visibleReviewFinding.absolutePath) && <div>
                  <ModelFinding comment={visibleReviewFinding} />
                  {!reviewSelectionRange(filePreview.content ?? "", visibleReviewFinding.startLine, visibleReviewFinding.endLine) && <div className="diff-model-finding-location" role="status">发现所指行范围超出当前文件，未定位到该行</div>}
                </div>}
                {fileEditMode ? (
                  <textarea
                    ref={fileEditorRef}
                    className="file-editor-textarea"
                    value={editedContent}
                    onChange={(e) => {
                      ++editRevisionRef.current;
                      isDirtyRef.current = true;
                      editedContentRef.current = e.target.value;
                      setEditedContent(e.target.value);
                      setIsDirty(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
                      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                        e.preventDefault();
                        if (isDirty && !savingFile) {
                          void saveEditedFile();
                        }
                      } else if (e.key === "Tab") {
                        e.preventDefault();
                        const target = e.currentTarget;
                        const start = target.selectionStart;
                        const end = target.selectionEnd;
                        const val = target.value;
                        const next = val.substring(0, start) + "  " + val.substring(end);
                        ++editRevisionRef.current;
                        isDirtyRef.current = true;
                        editedContentRef.current = next;
                        setEditedContent(next);
                        setIsDirty(true);
                        window.requestAnimationFrame(() => {
                          target.selectionStart = target.selectionEnd = start + 2;
                        });
                      }
                    }}
                    spellCheck={false}
                  />
                ) : (() => {
                  const previewText = editedContent || filePreview.content || "";
                  const lang = inferCodeLanguageFromPath(filePreview.path);
                  const codeLines: Array<Array<{ text: string; className?: string }>> =
                    typeof highlightCodeLines === "function"
                      ? highlightCodeLines(previewText, lang)
                      : previewText.split(/\r?\n/).map((ln) => (ln ? [{ text: ln }] : []));
                  const activeRange =
                    visibleReviewFinding && reviewPathKey(filePreview.path) === reviewPathKey(visibleReviewFinding.absolutePath)
                      ? { start: visibleReviewFinding.startLine, end: visibleReviewFinding.endLine }
                      : highlightedFileRange && reviewPathKey(filePreview.path) === reviewPathKey(highlightedFileRange.path)
                        ? { start: highlightedFileRange.start, end: highlightedFileRange.end }
                        : effectivePropLineRange && (!selectedPreviewFile || reviewPathKey(filePreview.path) === reviewPathKey(selectedPreviewFile))
                          ? effectivePropLineRange
                          : null;
                  return (
                    <div
                      ref={codePreviewRef}
                      className="fe-code-preview"
                      data-testid="file-viewer-code-preview"
                      data-file-lang={lang}
                      role="region"
                      aria-label="代码预览"
                    >
                      {codeLines.map((tokens, lineIdx) => {
                        const lineNo = lineIdx + 1;
                        const isHighlighted = Boolean(
                          activeRange && lineNo >= activeRange.start && lineNo <= activeRange.end
                        );
                        return (
                          <div
                            key={lineNo}
                            className={`fe-code-line${isHighlighted ? " is-highlighted" : ""}`}
                            data-line-number={lineNo}
                            data-highlighted={isHighlighted ? "true" : undefined}
                            onDoubleClick={() => setFileEditMode(true)}
                          >
                            <span className="fe-code-gutter" aria-hidden="true">{lineNo}</span>
                            <span className="fe-code-text">
                              {tokens.length > 0
                                ? tokens.map((tok, tIdx) =>
                                    tok.className ? (
                                      <span key={tIdx} className={tok.className}>{tok.text}</span>
                                    ) : (
                                      <React.Fragment key={tIdx}>{tok.text}</React.Fragment>
                                    )
                                  )
                                : " "}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
                </>
              )}
            </div>
          )}
        </div>
      ) : null}

      {/* Modal Dialog: Git Commit (Official 397404) */}
      {showCommitModal && (
        <div
          className="diff-git-modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeGitModal("commit");
          }}
        >
          <div
            className="diff-git-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="diff-commit-modal-title"
            data-testid="diff-commit-modal"
          >
            <div className="diff-git-modal-header">
              <h2 id="diff-commit-modal-title">提交更改</h2>
              <button
                type="button"
                className="icon-btn"
                aria-label="关闭"
                onClick={() => closeGitModal("commit")}
              >
                <XIcon size={14} />
              </button>
            </div>
            <div className="diff-git-modal-body">
              <input
                className="commit-input"
                ref={commitInputRef}
                placeholder="输入 Git 提交说明 (留空自动生成)..."
                value={commitMessage}
                onChange={(e) => { commitDraftRef.current = e.target.value; setCommitMessage(e.target.value); }}
                onKeyDown={(e) => {
                  if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    void handleCommit();
                  }
                }}
              />
              <div className="diff-git-modal-row">
                <label className="checkbox-inline">
                  <input
                    type="checkbox"
                    checked={gitPreferences["git-always-force-push"] || forceWithLease}
                    disabled={gitPreferences["git-always-force-push"]}
                    onChange={(e) => setForceWithLease(e.target.checked)}
                  />
                  <span>--force-with-lease</span>
                </label>
                <div className="diff-git-modal-inline-actions">
                  <button
                    type="button"
                    className="secondary-btn compact"
                    onClick={handleGenerateCommitMessage}
                    disabled={gitWriteBusy}
                    title="根据当前 Git 改动生成提交说明"
                  >
                    <SparklesIcon size={12} />
                    <span>{generationKind === "commit" ? "生成中…" : "生成"}</span>
                  </button>
                  {generationKind === "commit" && (
                    <button type="button" className="secondary-btn compact" onClick={cancelGeneration}>
                      取消生成
                    </button>
                  )}
                </div>
              </div>
            </div>
            <div className="diff-git-modal-footer">
              <button
                type="button"
                className="secondary-btn compact"
                onClick={() => closeGitModal("commit")}
              >
                取消
              </button>
              <button
                type="button"
                className="secondary-btn compact"
                disabled={gitWriteBusy || (!commitMessage.trim() && (gitStatus?.entries?.length || 0) === 0 && displayedEntries.length === 0)}
                onClick={handleCommitAndPush}
              >
                提交并推送
              </button>
              <button
                type="button"
                className="primary-btn compact"
                disabled={gitWriteBusy || (!commitMessage.trim() && (gitStatus?.entries?.length || 0) === 0 && displayedEntries.length === 0)}
                onClick={handleCommit}
              >
                {committing ? "提交中…" : "提交"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Dialog: Create Branch (Official 397404) */}
      {showBranchModal && (
        <div
          className="diff-git-modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeGitModal("branch");
          }}
        >
          <div
            className="diff-git-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="diff-branch-modal-title"
            data-testid="diff-branch-modal"
          >
            <div className="diff-git-modal-header">
              <h2 id="diff-branch-modal-title">创建分支</h2>
              <button
                type="button"
                className="icon-btn"
                aria-label="关闭"
                onClick={() => closeGitModal("branch")}
              >
                <XIcon size={14} />
              </button>
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void handleCreateBranch();
              }}
            >
              <div className="diff-git-modal-body">
                <input
                  ref={branchInputRef}
                  className="commit-input"
                  placeholder="输入新分支名称..."
                  aria-label="分支名称"
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                />
              </div>
              <div className="diff-git-modal-footer">
                <button
                  type="button"
                  className="secondary-btn compact"
                  onClick={() => closeGitModal("branch")}
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="primary-btn compact"
                  disabled={gitWriteBusy || !newBranchName.trim()}
                >
                  {creatingBranch ? "创建中…" : "创建分支"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Dialog: Create Pull Request (Official 397404) */}
      {showPrModal && (
        <div
          className="diff-git-modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeGitModal("pr");
          }}
        >
          <div
            className="diff-git-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="diff-pr-modal-title"
            data-testid="diff-pr-modal"
          >
            <div className="diff-git-modal-header">
              <h2 id="diff-pr-modal-title">创建 Pull Request</h2>
              <button
                type="button"
                className="icon-btn"
                aria-label="关闭"
                onClick={() => closeGitModal("pr")}
              >
                <XIcon size={14} />
              </button>
            </div>
            <div className="diff-git-modal-body">
              <input
                className="commit-input"
                ref={prTitleInputRef}
                placeholder="PR 标题..."
                value={prTitle}
                onChange={(e) => { prDraftRef.current.title = e.target.value; setPrTitle(e.target.value); }}
              />
              <textarea
                className="commit-input"
                rows={4}
                placeholder="PR 描述与变更摘要..."
                value={prBody}
                onChange={(e) => { prDraftRef.current.body = e.target.value; setPrBody(e.target.value); }}
                style={{ height: "auto" }}
              />
              <div className="diff-git-modal-row">
                <label className="checkbox-inline">
                  <input
                    type="checkbox"
                    checked={prDraft}
                    onChange={(e) => setPrDraft(e.target.checked)}
                  />
                  <span>草稿 (Draft PR)</span>
                </label>
                <div className="diff-git-modal-inline-actions">
                  <button
                    type="button"
                    className="secondary-btn compact"
                    disabled={gitWriteBusy || (!!prTitle.trim() && !!prBody.trim())}
                    onClick={handleGeneratePrMessage}
                  >
                    生成标题与描述
                  </button>
                  {generationKind === "pull_request" && (
                    <button type="button" className="secondary-btn compact" onClick={cancelGeneration}>
                      取消生成
                    </button>
                  )}
                </div>
              </div>
            </div>
            <div className="diff-git-modal-footer">
              <button
                type="button"
                className="secondary-btn compact"
                onClick={() => closeGitModal("pr")}
              >
                取消
              </button>
              <button
                type="button"
                className="primary-btn compact"
                disabled={gitWriteBusy}
                onClick={handleCreatePr}
              >
                {creatingPr ? "创建中…" : "创建 PR"}
              </button>
            </div>
          </div>
        </div>
      )}
      {discardConfirmation && <FileDiscardDialog onDecision={discard => {
        const resolve = discardResolverRef.current;
        discardResolverRef.current = null;
        setDiscardConfirmation(false);
        resolve?.(discard);
      }} />}
      {actionConfirmRequest && (
        <div
          className="settings-confirm-backdrop diff-action-confirm-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) resolveActionConfirm(false);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              resolveActionConfirm(false);
            }
          }}
        >
          <div
            className="settings-confirm-dialog diff-action-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="diff-action-confirm-title"
            aria-describedby="diff-action-confirm-desc"
            data-testid="diff-action-confirm-dialog"
          >
            <h4 id="diff-action-confirm-title">{actionConfirmRequest.title}</h4>
            <p id="diff-action-confirm-desc">{actionConfirmRequest.description}</p>
            {actionConfirmRequest.detail && (
              <p className="diff-action-confirm-detail mono">{actionConfirmRequest.detail}</p>
            )}
            <div className="settings-confirm-actions">
              <button
                type="button"
                className="settings-confirm-cancel"
                autoFocus
                onClick={() => resolveActionConfirm(false)}
              >
                取消
              </button>
              <button
                type="button"
                className={`settings-confirm-submit${actionConfirmRequest.danger ? " diff-action-confirm-submit--danger" : ""}`}
                onClick={() => resolveActionConfirm(true)}
              >
                {actionConfirmRequest.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
