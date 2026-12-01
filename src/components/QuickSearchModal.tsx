import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  Command,
  FileText,
  Folder,
  MessageSquare,
  Play,
  Search,
  Settings,
  X,
} from "lucide-react";
import { homeDir, normalize as normalizeFsPath } from "@tauri-apps/api/path";
import { callAppServer, isTauriRuntime, tauriInvoke } from "../bridge";
import { baseNameFsPath, getMetadata, joinFsPath } from "../fsClient";
import { createFuzzyFileSearch } from "../fuzzyFileSearch";
import { createChatSearchMatcher, type ChatMatchRange } from "../chatSearchMatch";
import { MainViewRoute, ProjectScriptCommands, SettingsSectionSlug, SkillInfoItem, ThreadSummary } from "../types";
import { getVisibleSlashCommands } from "../slashCommands";
import { SearchFolderDialog } from "./SearchFolderDialog";
import type { SlashCommand, SlashCommandContext } from "../slashCommands";
import "./QuickSearchModal.css";

export interface QuickSearchModalProps {
  open: boolean;
  mode?: "root" | "chats" | "files";
  initialQuery: { value: string };
  threads: ThreadSummary[];
  chatHistoryReady: boolean;
  pinnedThreadIds: string[];
  skills: SkillInfoItem[];
  projectScripts?: ProjectScriptCommands;
  /**
   * 当前工作区绝对路径（可选）。files 模式下用真实 fuzzy session 搜索。
   */
  workspacePath?: string;
  workspaceRoots?: readonly string[];
  workspaceLabel?: string;
  getChatProjectLabel: (thread: Pick<ThreadSummary, "id" | "cwd" | "projectId">) => string | undefined;
  recentFiles?: readonly RecentFile[];
  onClose: () => void;
  onSelectThread: (threadId: string) => void;
  onSelectFile: (filePath: string, isDirectory?: boolean, chosenRoot?: string) => void;
  onSearchFiles: () => void;
  onSearchChats: () => void;
  onSelectSkill: (skillId: string) => void;
  onNavigateSettings: (slug: SettingsSectionSlug) => void;
  onNavigateRoute: (route: MainViewRoute) => void;
  onStartNewChat: () => void;
  onOpenFolder?: () => void;
  onTriggerCommand: (cmd: string) => void;
  onCopyLastCodeBlock?: () => void;
  onSelectSlashCommand: (command: SlashCommand) => void;
  onOpenSlashSubmenu?: (command: SlashCommand) => void;
  slashContext?: SlashCommandContext;
}

interface SearchResultItem {
  id: string;
  category: "action" | "thread" | "file" | "skill" | "setting";
  section: string;
  title: string;
  subtitle?: string;
  subtitleRanges?: ChatMatchRange[];
  shortcut?: string;
  rightLabel?: string;
  disabled?: boolean;
  disabledReason?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

/* ------------------------------------------------------------------ */
/* 协议搜索结果（app-server）                                          */
/* ------------------------------------------------------------------ */

const useSafeLayoutEffect: typeof useEffect =
  typeof useLayoutEffect === "function" ? useLayoutEffect : useEffect;

/** 查询词最短长度：过短的查询走本地过滤，避免协议搜索噪音。 */
const REMOTE_QUERY_MIN_LENGTH = 3;
/** 输入防抖窗口（毫秒）。 */
const REMOTE_DEBOUNCE_MS = 200;
/** 单次协议搜索返回上限（与本地结果数量保持平衡）。 */
const REMOTE_THREAD_LIMIT = 9;
const REMOTE_CHAT_LIMIT = 25;
const REMOTE_THREAD_STALE_MS = 30_000;
/** 查询 -> 结果缓存上限，避免反复输入同一查询词时重复请求。 */
const REMOTE_CACHE_LIMIT = 40;

/** `fuzzyFileSearch` 返回的文件项（实测结构，path 为相对 root 的路径）。 */
interface FuzzyFileSearchHit {
  root?: string;
  path?: string;
  match_type?: string;
  file_name?: string;
  score?: number;
  indices?: number[];
}

/** `thread/search` 返回的 thread 字段（schema: ThreadSearchResult.thread）。 */
interface ThreadSearchThread {
  id?: string;
  name?: string | null;
  preview?: string | null;
  cwd?: string | null;
  projectId?: string | null;
  recencyAt?: number | null;
  updatedAt?: number;
  createdAt?: number;
}

/** `thread/search` 返回项：schema 为 { snippet, thread }，同时兼容扁平的 thread 数组。 */
interface ThreadSearchEntry extends ThreadSearchThread {
  snippet?: string;
  thread?: ThreadSearchThread;
}

interface RemoteFileResult {
  absPath: string;
  relPath: string;
  fileName: string;
}

export interface RecentFile {
  path: string;
  updatedAt: number;
}

interface RemoteThreadResult extends ThreadSearchThread {
  id: string;
  snippet?: string;
}

interface RemoteSearchResults {
  /** 产生这批结果的查询词（trim 后），用于丢弃与当前输入不匹配的旧结果。 */
  query: string;
  workspacePath?: string;
  fileScope?: string;
  mode: "root" | "chats" | "files";
  files: RemoteFileResult[];
  threads: RemoteThreadResult[];
  nextCursor?: string | null;
}

interface ChatSearchPage {
  threads: RemoteThreadResult[];
  nextCursor: string | null;
}

interface ChatPagination {
  scope: object;
  limit: number;
  threads: RemoteThreadResult[];
  nextCursor?: string | null;
  usedCursors: string[];
  loading: boolean;
}

/** Windows 下协议返回的 path 是相对 root 的路径，绝对路径 = root + "\\" + path。 */
function joinRootPath(root: string, relPath: string): string {
  const cleanRoot = root.replace(/[\\/]+$/, "");
  const cleanRel = relPath.replace(/^[\\/]+/, "");
  if (!cleanRel) return cleanRoot;
  const separator = cleanRoot.includes("\\") ? "\\" : "/";
  return `${cleanRoot}${separator}${cleanRel}`;
}

/** 文件去重键：统一分隔符；Windows 路径大小写不敏感。 */
function fileDedupeKey(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/").replace(/\/+$/, "");
  return /^(?:[a-z]:|\/\/)/i.test(normalized) ? normalized.toLowerCase() : normalized;
}

function fileSearchRoot(path: string, roots: readonly string[]): string | undefined {
  const key = fileDedupeKey(path);
  return roots.reduce<string | undefined>((match, root) => {
    const prefix = fileDedupeKey(root);
    return (key === prefix || key.startsWith(`${prefix}/`)) &&
      (match === undefined || prefix.length > fileDedupeKey(match).length) ? root : match;
  }, undefined);
}

export { fileDedupeKey, fileSearchRoot };

async function resolveFileSearchPath(query: string, roots: readonly string[]): Promise<string | null> {
  if (/[\r\n\0]/.test(query) || /^[\\/]{2}[?.][\\/]/.test(query)) return null;
  const fromHome = query === "~" || query.startsWith("~/") || query.startsWith("~\\");
  const path = await normalizeFsPath(fromHome ? joinFsPath(await homeDir(), query.slice(2)) : query);
  if (/^[a-zA-Z]:|^[\\/]{2}/.test(path) && path.split(/[\\/]+/).some(part => /[. ]$/.test(part))) return null;
  return fileSearchRoot(path, await Promise.all(roots.map(root => normalizeFsPath(root)))) !== undefined ? path : null;
}

function normalizeRemoteFileHits(
  raw: unknown,
  roots: readonly string[]
): RemoteFileResult[] {
  if (!Array.isArray(raw)) return [];
  const results: RemoteFileResult[] = [];
  const seen = new Set<string>();

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const hit = entry as FuzzyFileSearchHit;
    const relativePath = typeof hit.path === "string" ? hit.path.trim() : "";
    if (!relativePath || /^[\\/]|^[a-z]:/i.test(relativePath) || relativePath.split(/[\\/]/).includes("..")) continue;
    if (hit.match_type && hit.match_type !== "file") continue;
    if (relativePath.split(/[\\/]+/).some(part => [
      ".git", ".hg", ".next", ".pnpm-store", ".svn", ".turbo", ".yarn",
      "build", "coverage", "dist", "node_modules",
    ].includes(part))) continue;

    const root =
      typeof hit.root === "string" && hit.root.trim()
        ? hit.root.trim()
        : roots.length === 1 ? roots[0] : undefined;
    if (!root || !roots.some(candidate => fileDedupeKey(candidate) === fileDedupeKey(root))) continue;
    const absPath = joinRootPath(root, relativePath);
    const key = fileDedupeKey(absPath);
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      absPath,
      relPath: relativePath,
      fileName:
        typeof hit.file_name === "string" && hit.file_name
          ? hit.file_name
          : relativePath.split(/[\\/]/).pop() || relativePath,
    });
  }

  return results;
}

function normalizeRemoteThreadHits(raw: unknown, limit: number): RemoteThreadResult[] {
  if (!Array.isArray(raw)) return [];
  const results: RemoteThreadResult[] = [];
  const seen = new Set<string>();

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as ThreadSearchEntry;
    const thread: ThreadSearchThread =
      item.thread && typeof item.thread === "object" ? item.thread : item;
    const id = typeof thread.id === "string" ? thread.id.trim() : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);

    results.push({
      id,
      name: typeof thread.name === "string" ? thread.name : null,
      preview: typeof thread.preview === "string" ? thread.preview : null,
      cwd: typeof thread.cwd === "string" ? thread.cwd : null,
      projectId: typeof thread.projectId === "string" ? thread.projectId : thread.projectId === null ? null : undefined,
      recencyAt: Number.isFinite(thread.recencyAt) ? thread.recencyAt : undefined,
      updatedAt: Number.isFinite(thread.updatedAt) ? thread.updatedAt : undefined,
      createdAt: Number.isFinite(thread.createdAt) ? thread.createdAt : undefined,
      snippet: typeof item.snippet === "string" ? item.snippet.trim() || undefined : undefined,
    });
    if (results.length >= limit) break;
  }

  return results;
}

const highlightChatMatch = (text: string, query: string, ranges?: ChatMatchRange[]) => {
  if (!query) return text;
  if (ranges?.length && !text.toLowerCase().includes(query.toLowerCase())) {
    let offset = 0;
    const parts: React.ReactNode[] = [];
    for (const { start, end } of ranges) {
      parts.push(text.slice(offset, start), <mark key={start}>{text.slice(start, end)}</mark>);
      offset = end;
    }
    parts.push(text.slice(offset));
    return parts;
  }
  const literal = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.split(new RegExp(`(${literal})`, "giu")).map((part, index) =>
    index % 2 === 1 ? <mark key={index}>{part}</mark> : part);
};

/**
 * 调用 `thread/search` 搜索历史会话。
 * 返回结构为 `{ data: [{ snippet, thread }] }`（兼容 `threads` 扁平数组）。
 */
async function searchThreadsProtocol(query: string, limit: number, cursor?: string): Promise<ChatSearchPage | null> {
  try {
    const response = await callAppServer<
      | { data?: ThreadSearchEntry[]; threads?: ThreadSearchEntry[]; nextCursor?: string | null }
      | ThreadSearchEntry[]
    >("thread/search", {
      searchTerm: query,
      limit,
      archived: false,
      ...(cursor !== undefined ? { cursor } : {}),
    });
    if (Array.isArray(response)) return { threads: normalizeRemoteThreadHits(response, limit), nextCursor: null };
    const entries = Array.isArray(response?.data)
      ? response.data
      : Array.isArray(response?.threads)
      ? response.threads
      : [];
    return { threads: normalizeRemoteThreadHits(entries, limit), nextCursor: typeof response?.nextCursor === "string" ? response.nextCursor : null };
  } catch {
    // 静默降级：无 app-server 时继续使用本地 threads 过滤。
    return null;
  }
}

export const QuickSearchModal: React.FC<QuickSearchModalProps> = ({
  open,
  mode: modeProp = "root",
  initialQuery,
  threads,
  chatHistoryReady,
  pinnedThreadIds,
  skills,
  projectScripts,
  workspacePath,
  workspaceRoots,
  workspaceLabel,
  getChatProjectLabel,
  recentFiles,
  onClose: onCloseProp,
  onSelectThread,
  onSelectFile,
  onSearchFiles: onSearchFilesProp,
  onSearchChats: onSearchChatsProp,
  onSelectSkill,
  onNavigateSettings,
  onNavigateRoute,
  onStartNewChat,
  onOpenFolder,
  onTriggerCommand,
  onCopyLastCodeBlock,
  onSelectSlashCommand,
  onOpenSlashSubmenu,
  slashContext,
}) => {
  const [rootSubTab, setRootSubTab] = useState<"all" | "actions" | "space">("all");
  const [modeOverride, setModeOverride] = useState<{
    open: boolean;
    modeProp: "root" | "chats" | "files";
    initialQuery: { value: string };
    mode: "root" | "chats" | "files";
  } | null>(null);
  const mode =
    modeOverride &&
    modeOverride.open === open &&
    modeOverride.modeProp === modeProp &&
    modeOverride.initialQuery === initialQuery
      ? modeOverride.mode
      : modeProp;
  const [draft, setDraft] = useState({ initialQuery, value: initialQuery.value });
  // A new opening takes effect before the search effects read the query.
  const query = draft.initialQuery === initialQuery ? draft.value : initialQuery.value;
  const setQuery = (value: string) => setDraft({ initialQuery, value });
  const [otherSelectedIndex, setSelectedIndex] = useState(0);
  const [chatSelection, setChatSelection] = useState<{ scope: object; id: string } | null>(null);
  const [remoteResults, setRemoteResults] = useState<RemoteSearchResults | null>(
    null
  );
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [pathRetry, setPathRetry] = useState(0);
  const [recentRetry, setRecentRetry] = useState(0);
  const [selectedFolder, setSelectedFolder] = useState<{ projectScope: string; path: string } | null>(null);
  const [scopeMenuOpen, setScopeMenuOpen] = useState(false);
  const trimmedQuery = query.trim();
  const chatSearchScope = useMemo(() => ({}), [open, mode, trimmedQuery, workspacePath, initialQuery]);
  const chatSearchScopeRef = useRef(chatSearchScope);
  chatSearchScopeRef.current = chatSearchScope;
  const chatPageRequest = useRef<object | null>(null);
  const pendingChatSelection = useRef<{ scope: object; ids: Set<string>; selectedId?: string } | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [chatPagination, setChatPagination] = useState<ChatPagination | null>(null);
  const chatPaging = chatPagination?.scope === chatSearchScope ? chatPagination : null;
  const projectScope = JSON.stringify(workspaceRoots?.length ? workspaceRoots : workspacePath ? [workspacePath] : []);
  const projectRoots = useMemo(() => JSON.parse(projectScope) as string[], [projectScope]);
  const chosenFolder = selectedFolder?.projectScope === projectScope ? selectedFolder.path : undefined;
  const folderScope = mode === "files" ? chosenFolder : undefined;
  const fileScope = folderScope ? JSON.stringify([folderScope]) : projectScope;
  const fileRoots = useMemo(() => JSON.parse(fileScope) as string[], [fileScope]);
  const recentRequest = useMemo(() => open && mode === "files" && fileRoots.length > 0 && !trimmedQuery
    ? { roots: fileRoots } : null, [open, mode, fileRoots, trimmedQuery, recentRetry, initialQuery]);
  const [recentResult, setRecentResult] = useState<{ request: NonNullable<typeof recentRequest>; files?: RecentFile[] } | null>(null);
  const [historyResult, setHistoryResult] = useState<{ request: NonNullable<typeof recentRequest>; files: RecentFile[] } | null>(null);
  const recentLookup = recentResult?.request === recentRequest ? recentResult : null;
  const recentHistory = historyResult?.request === recentRequest ? historyResult.files : undefined;
  const pathQuery = mode === "files" && /^(?:~(?:[\\/]|$)|[a-zA-Z]:[\\/]|\/|\\\\)/.test(trimmedQuery)
    ? trimmedQuery : null;
  const pathRequest = useMemo(() => open && fileRoots.length > 0 && pathQuery ? { pathQuery, roots: fileRoots } : null,
    [open, fileRoots, pathQuery, pathRetry, initialQuery]);
  const [pathResult, setPathResult] = useState<{
    request: NonNullable<typeof pathRequest>;
    match?: { path: string; isDirectory: boolean };
    failed?: boolean;
  } | null>(null);
  const pathLookup = pathResult?.request === pathRequest ? pathResult : null;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const scopeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const scopeMenuRef = useRef<HTMLDivElement | null>(null);
  const scopeContext = useMemo(() => ({ open, projectScope, initialQuery }), [open, projectScope, initialQuery]);
  const [folderPicker, setFolderPicker] = useState<typeof scopeContext | null>(null);
  const scopeContextRef = useRef(scopeContext);
  scopeContextRef.current = scopeContext;
  const lastActiveElementRef = useRef<HTMLElement | null>(null);
  const fileSearchRef = useRef<ReturnType<typeof createFuzzyFileSearch> | null>(null);
  /** 查询词 -> 协议结果缓存：避免每次渲染/重复输入重复请求 app-server。 */
  const remoteCacheRef = useRef<
    Map<string, ChatSearchPage & { updatedAt: number }>
  >(new Map());

  const dismiss = useCallback(() => {
    onCloseProp();
  }, [onCloseProp]);
  const onClose = useCallback(() => {
    lastActiveElementRef.current = null;
    onCloseProp();
  }, [onCloseProp]);
  const switchToRoot = useCallback(() => {
    setModeOverride({ open, modeProp, initialQuery, mode: "root" });
  }, [open, modeProp, initialQuery]);
  const onSearchFiles = useCallback(() => {
    setModeOverride({ open, modeProp, initialQuery, mode: "files" });
    onSearchFilesProp();
  }, [open, modeProp, initialQuery, onSearchFilesProp]);
  const onSearchChats = useCallback(() => {
    setModeOverride({ open, modeProp, initialQuery, mode: "chats" });
    onSearchChatsProp();
  }, [open, modeProp, initialQuery, onSearchChatsProp]);

  const runCmd = projectScripts?.runCommand || "npm run dev";
  const testCmd = projectScripts?.testCommand || "npm test";
  const buildCmd = projectScripts?.buildCommand || "npm run build";

  const closeScopeMenu = () => {
    setScopeMenuOpen(false);
    scopeTriggerRef.current?.focus();
  };
  const pickSearchFolder = () => {
    setScopeMenuOpen(false);
    setFolderPicker(scopeContext);
  };
  const finishFolderPicker = (path?: string) => {
    if (scopeContextRef.current !== scopeContext) return;
    setFolderPicker(null);
    if (path) setSelectedFolder({ projectScope, path });
    requestAnimationFrame(() => {
      if (scopeContextRef.current === scopeContext) scopeTriggerRef.current?.focus();
    });
  };

  useEffect(() => { setScopeMenuOpen(false); setFolderPicker(null); setRootSubTab("all"); }, [scopeContext]);
  useEffect(() => {
    if (scopeMenuOpen) scopeMenuRef.current?.querySelector("button")?.focus();
  }, [scopeMenuOpen]);

  useSafeLayoutEffect(() => {
    if (!open) return;
    if (typeof document !== "undefined" && document.activeElement && document.activeElement !== inputRef.current) {
      lastActiveElementRef.current = document.activeElement as HTMLElement;
    }
    setSelectedIndex(0);
    inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (open) {
      if (!lastActiveElementRef.current && document.activeElement !== inputRef.current) {
        lastActiveElementRef.current = document.activeElement as HTMLElement | null;
      }
      setSelectedIndex(0);
      const timer = setTimeout(() => {
        if (document.activeElement !== inputRef.current) inputRef.current?.focus();
      }, 0);
      return () => clearTimeout(timer);
    } else {
      const target = lastActiveElementRef.current;
      lastActiveElementRef.current = null;
      if (target && target.isConnected !== false && typeof target.focus === "function") {
        target.focus();
      }
    }
  }, [open]);

  // 工作区切换后旧缓存不再适用（key 也带 workspacePath，这里主动释放内存）。
  useEffect(() => {
    remoteCacheRef.current.clear();
  }, [workspacePath]);

  useEffect(() => {
    if (!open || mode !== "files" || fileRoots.length === 0 || !isTauriRuntime()) return;
    let disposed = false;
    setRemoteResults(null);
    const search = createFuzzyFileSearch([...fileRoots], {
      onResults(response) {
        if (!disposed) setRemoteResults({
          query: response.query, workspacePath, fileScope, mode: "files",
          files: normalizeRemoteFileHits(response.files, fileRoots), threads: [],
        });
      },
      onLoading(loading) { if (!disposed) setRemoteLoading(loading); },
      onError(error) { console.warn("文件搜索失败", error); },
    });
    fileSearchRef.current = search;
    return () => {
      disposed = true;
      fileSearchRef.current = null;
      search.dispose();
    };
  }, [open, mode, workspacePath, fileRoots, fileScope]);

  useEffect(() => {
    if (open && mode === "files") void fileSearchRef.current?.update(pathQuery ? "" : query);
  }, [open, mode, fileRoots, query, pathQuery]);

  useEffect(() => {
    if (!recentRequest || !isTauriRuntime()) return;
    const requestId = crypto.randomUUID();
    let disposed = false;
    let settled = false;
    void tauriInvoke<RecentFile[]>("fs_recent_file_history", { roots: recentRequest.roots }).then(
      files => { if (!disposed) setHistoryResult({ request: recentRequest, files }); },
      error => { if (!disposed) console.warn("最近文件记录读取失败", error); },
    );
    void tauriInvoke<RecentFile[]>("fs_recent_workspace_files", { roots: recentRequest.roots, requestId }).then(
      files => { settled = true; if (!disposed) setRecentResult({ request: recentRequest, files }); },
      () => { settled = true; if (!disposed) setRecentResult({ request: recentRequest }); },
    );
    return () => {
      disposed = true;
      if (!settled) void tauriInvoke("fs_cancel_recent_workspace_files", { requestId }).catch(() => {});
    };
  }, [recentRequest]);

  useEffect(() => {
    if (!pathRequest || !isTauriRuntime()) return;
    let disposed = false;
    void (async () => {
      try {
        const path = await resolveFileSearchPath(pathRequest.pathQuery, pathRequest.roots);
        if (disposed) return;
        const metadata = path ? await getMetadata(path) : null;
        if (!disposed) setPathResult({
          request: pathRequest,
          match: path && (metadata?.isFile || metadata?.isDirectory) ? { path, isDirectory: metadata.isDirectory } : undefined,
        });
      } catch (error) {
        if (!disposed) setPathResult({
          request: pathRequest,
          failed: !/\(os error [23]\)|\bENOENT\b/i.test(String(error)),
        });
      }
    })();
    return () => { disposed = true; };
  }, [pathRequest]);

  // Root requires three characters. Dedicated chat search accepts any nonempty query.
  useEffect(() => {
    const trimmed = query.trim();
    const canSearch =
      open && (mode === "chats" ? trimmed.length > 0 : mode === "root" && trimmed.length >= REMOTE_QUERY_MIN_LENGTH) && isTauriRuntime();
    if (!canSearch) {
      if (mode !== "files" || !open || fileRoots.length === 0) {
        setRemoteResults(null);
        setRemoteLoading(false);
      }
      return;
    }

    const cacheKey = `${mode}\u0000${workspacePath || ""}\u0000${trimmed}`;
    const cached = remoteCacheRef.current.get(cacheKey);
    if (cached && Date.now() - cached.updatedAt < REMOTE_THREAD_STALE_MS) {
      setRemoteResults({ query: trimmed, workspacePath, mode, files: [], threads: cached.threads, nextCursor: cached.nextCursor });
      setRemoteLoading(false);
      return;
    }

    // 不同查询词的结果不复用：先清掉旧结果，避免展示错配。
    setRemoteResults(null);
    setRemoteLoading(true);

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const page = await searchThreadsProtocol(trimmed, mode === "chats" ? REMOTE_CHAT_LIMIT + 1 : REMOTE_THREAD_LIMIT)
        ?? { threads: [], nextCursor: null };
      if (cancelled) return;

      const cache = remoteCacheRef.current;
      cache.set(cacheKey, { ...page, updatedAt: Date.now() });
      if (cache.size > REMOTE_CACHE_LIMIT) {
        const oldestKey = cache.keys().next().value as string | undefined;
        if (oldestKey !== undefined) cache.delete(oldestKey);
      }

      setRemoteResults({ query: trimmed, workspacePath, mode, files: [], ...page });
      setRemoteLoading(false);
    }, REMOTE_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query, workspacePath, mode, fileRoots.length]);

  const loadMoreChats = useCallback(async (cursor?: string | null) => {
    if (chatSearchScopeRef.current !== chatSearchScope || chatPageRequest.current === chatSearchScope) return;
    const page = chatPaging ?? { scope: chatSearchScope, limit: REMOTE_CHAT_LIMIT, threads: [], usedCursors: [], loading: false };
    const expanded = { ...page, limit: page.limit + REMOTE_CHAT_LIMIT };
    if (cursor == null) {
      setChatPagination(expanded);
      return;
    }
    chatPageRequest.current = chatSearchScope;
    setChatPagination({ ...expanded, loading: true });
    const next = await searchThreadsProtocol(trimmedQuery, REMOTE_CHAT_LIMIT + 1, cursor);
    if (chatPageRequest.current === chatSearchScope) chatPageRequest.current = null;
    if (chatSearchScopeRef.current !== chatSearchScope) return;
    if (!next) {
      setChatPagination({ ...page, loading: false });
      return;
    }
    const usedCursors = [...page.usedCursors, cursor];
    setChatPagination({ ...expanded, threads: [...page.threads, ...next.threads], loading: false, usedCursors,
      nextCursor: next.nextCursor !== null && usedCursors.includes(next.nextCursor) ? null : next.nextCursor });
  }, [chatPaging, chatSearchScope, trimmedQuery]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const trimmedQuery = query.trim();
    // 只采用与当前查询词匹配的协议结果。
    const remote =
      remoteResults && remoteResults.mode === mode && remoteResults.query === trimmedQuery && remoteResults.workspacePath === workspacePath &&
      (mode !== "files" || remoteResults.fileScope === fileScope)
        ? remoteResults
        : null;
    const results: SearchResultItem[] = [];
    const openResult = (path: string, isDirectory?: boolean) => {
      if (folderScope) onSelectFile(path, isDirectory, folderScope);
      else if (isDirectory === undefined) onSelectFile(path);
      else onSelectFile(path, isDirectory);
      onClose();
    };
    if (pathQuery) {
      if (pathLookup?.match) {
        const { path, isDirectory } = pathLookup.match;
        results.push({
          id: `rfile-${path}`, category: "file", section: "文件",
          title: baseNameFsPath(path) || path, subtitle: path,
          icon: isDirectory ? <Folder size={14} /> : <FileText size={14} />,
          onSelect: () => openResult(path, isDirectory),
        });
      } else if (pathLookup?.failed) {
        results.push({
          id: "retry-file-lookup", category: "action", section: "文件",
          title: "无法检查路径。选择此项以重试", icon: <FileText size={14} />,
          onSelect: () => { setPathRetry(value => value + 1); inputRef.current?.focus(); },
        });
      }
      return results;
    }

    if (mode === "files" && !trimmedQuery) {
      const seen = new Set<string>();
      const section = recentLookup?.files?.length ? "最近文件" : "最近打开";
      const candidates = [...(recentFiles ?? []), ...(recentHistory ?? []), ...(recentLookup?.files ?? [])].sort((a, b) => b.updatedAt - a.updatedAt);
      for (const { path } of candidates) {
        const key = fileDedupeKey(path);
        const root = fileSearchRoot(path, fileRoots);
        if (!root || seen.has(key)) continue;
        seen.add(key);
        const relative = path.replace(/\\/g, "/").slice(fileDedupeKey(root).length + 1);
        const separator = relative.lastIndexOf("/");
        const parent = separator < 0 ? "" : relative.slice(0, separator);
        const subtitle = fileRoots.length > 1 ? [baseNameFsPath(root) || root, parent].filter(Boolean).join("/") : parent;
        results.push({
          id: `recent-file-${key}`, category: "file", section,
          title: baseNameFsPath(path) || path, subtitle: subtitle || undefined,
          icon: <FileText size={14} />,
          onSelect: () => openResult(path),
        });
        if (results.length === 10) break;
      }
      if (recentLookup && !recentLookup.files) results.push({
        id: "retry-recent-files", category: "action", section,
        title: "无法加载最近修改的文件。选择此项以重试", icon: <FileText size={14} />,
        onSelect: () => { setRecentRetry(value => value + 1); inputRef.current?.focus(); },
      });
      return results;
    }

    // ── 0. 斜杠命令索引 (Slash commands — B14: context-gated, disabled-safe, submenu-aware) ──
    const isSlashOnly = q.startsWith("/");
    const visibleSlashCommands = getVisibleSlashCommands(slashContext);
    const matchingSlashCommands = visibleSlashCommands.filter((cmd) => {
      if (!q) return false;
      const cleanQ = q.startsWith("/") ? q.slice(1) : q;
      if (!cleanQ) return true;
      const aliases = cmd.aliases ?? [];
      return (
        cmd.command.toLowerCase().includes(q) ||
        cmd.id.toLowerCase().includes(cleanQ) ||
        cmd.title.toLowerCase().includes(cleanQ) ||
        cmd.description.toLowerCase().includes(cleanQ) ||
        aliases.some((alias) => alias.toLowerCase().replace(/^\/+/, "").includes(cleanQ))
      );
    });
    const slashItems: SearchResultItem[] = matchingSlashCommands.map((cmd) => ({
      id: `slash-${cmd.id}`,
      category: "action",
      section: "斜杠命令",
      title: `${cmd.command} ${cmd.title}`,
      subtitle: cmd.disabled && cmd.disabledReason ? cmd.disabledReason : cmd.description,
      rightLabel: cmd.disabled
        ? "不可用"
        : cmd.hasSubmenu
          ? "子菜单"
          : cmd.kind === "action"
            ? "动作"
            : "指令",
      disabled: Boolean(cmd.disabled),
      disabledReason: cmd.disabledReason,
      icon: <Command size={16} />,
      onSelect: () => {
        if (cmd.disabled) return;
        if (cmd.hasSubmenu && onOpenSlashSubmenu) {
          onOpenSlashSubmenu(cmd);
        } else {
          onSelectSlashCommand(cmd);
        }
        onClose();
      },
    }));
    if (isSlashOnly) {
      results.push(...slashItems);
    }

    // Quick Actions
    const defaultActions: SearchResultItem[] = [
      {
        id: "act-new-chat",
        category: "action",
        section: "快捷操作",
        title: "新聊天",
        shortcut: "Ctrl+N",
        icon: <MessageSquare size={16} />,
        onSelect: () => {
          onStartNewChat();
          onClose();
        },
      },
      ...(typeof onCopyLastCodeBlock === "function"
        ? [
            {
              id: "act-copy-last-code-block",
              category: "action" as const,
              section: "快捷操作",
              title: "复制最后一个代码块",
              subtitle: "复制当前对话中最后一段代码块",
              icon: <Command size={16} />,
              onSelect: () => {
                onCopyLastCodeBlock();
                onClose();
              },
            },
          ]
        : []),
      {
        id: "act-run-dev",
        category: "action",
        section: "快捷操作",
        title: `运行启动服务 (${runCmd})`,
        subtitle: "在集成终端中执行本地启动命令",
        icon: <Play size={16} />,
        onSelect: () => {
          onTriggerCommand(runCmd);
          onClose();
        },
      },
      {
        id: "act-run-test",
        category: "action",
        section: "快捷操作",
        title: `运行单元测试 (${testCmd})`,
        subtitle: "在集成终端中运行测试套件",
        icon: <Command size={16} />,
        onSelect: () => {
          onTriggerCommand(testCmd);
          onClose();
        },
      },
      {
        id: "act-run-build",
        category: "action",
        section: "快捷操作",
        title: `运行构建编译 (${buildCmd})`,
        subtitle: "在集成终端中执行生产打包命令",
        icon: <Play size={16} />,
        onSelect: () => {
          onTriggerCommand(buildCmd);
          onClose();
        },
      },
      {
        id: "act-projects",
        category: "action",
        section: "快捷操作",
        title: "打开项目",
        subtitle: "管理已注册的本地工作区目录",
        icon: <Folder size={16} />,
        onSelect: () => {
          onNavigateRoute("projects");
          onClose();
        },
      },
      {
        id: "act-settings",
        category: "action",
        section: "快捷操作",
        title: "打开设置",
        subtitle: "常规、外观、模型与提供商设置",
        shortcut: "Ctrl+,",
        icon: <Settings size={16} />,
        onSelect: () => {
          onNavigateRoute("settings");
          onClose();
        },
      },
    ];

    results.push(
      ...defaultActions.filter(
        (a) =>
          !q ||
          a.title.toLowerCase().includes(q) ||
          a.subtitle?.toLowerCase().includes(q) ||
          (a.id === "act-new-chat" && "新建聊天会话 new chat".includes(q))
      )
    );

    if (!isSlashOnly && slashItems.length > 0) {
      results.push(...slashItems);
    }

    const threadRow = (thread: ThreadSummary, section: string, rightLabel: string, subtitle?: string): SearchResultItem => ({
      id: `th-${thread.id}`, category: "thread", section,
      title: thread.name || thread.preview || thread.id,
      subtitle, rightLabel, icon: <MessageSquare size={16} />,
      onSelect: () => { onSelectThread(thread.id); onClose(); },
    });
    const matches = (value: string | null | undefined) => value?.toLowerCase().includes(q) === true;
    if (mode === "chats") {
      const threadLimit = chatPaging?.limit ?? REMOTE_CHAT_LIMIT;
      const pinned = new Map([...new Set(pinnedThreadIds)].map((id, index) => [id, index]));
      const candidates = new Map<string, { thread: ThreadSummary; snippet?: string; protocol: boolean }>();
      for (const thread of threads) {
        if (!candidates.has(thread.id)) candidates.set(thread.id, { thread, protocol: false });
      }
      if (q) for (const hit of [...remote?.threads ?? [], ...chatPaging?.threads ?? []]) {
        const loaded = candidates.get(hit.id);
        if (loaded) {
          loaded.protocol = true;
          loaded.snippet ??= hit.snippet;
          loaded.thread = {
            ...hit, ...loaded.thread, cwd: loaded.thread.cwd ?? hit.cwd,
            projectId: loaded.thread.projectId === undefined ? hit.projectId : loaded.thread.projectId,
          };
        } else candidates.set(hit.id, { thread: hit, snippet: hit.snippet, protocol: true });
      }
      const ranked = [];
      const match = createChatSearchMatcher(trimmedQuery);
      for (const { thread, snippet, protocol } of candidates.values()) {
        const title = thread.name || thread.preview || thread.id;
        const source = getChatProjectLabel(thread) ?? baseNameFsPath(thread.cwd ?? "");
        const branch = typeof thread.gitInfo?.branch === "string" ? thread.gitInfo.branch : undefined;
        const titleMatch = match(title);
        const idMatch = q.length >= 8 && thread.id.toLowerCase().startsWith(q) ? match(thread.id) : null;
        const contentMatch = titleMatch || idMatch ? null : match(snippet ?? thread.preview);
        const branchMatch = titleMatch || snippet ? null : match(branch);
        const sourceMatch = titleMatch || idMatch || snippet || contentMatch || branchMatch ? null : match(source) ?? match(thread.cwd);
        const rank = !q ? pinned.get(thread.id) ?? pinned.size
          : titleMatch || idMatch ? 0
          : snippet || contentMatch ? 1
          : branchMatch ? 2
          : sourceMatch || matches(thread.id) ? 3 : 4;
        if (rank === 4 && q && !protocol) continue;
        const subtitle = q ? snippet ?? (branchMatch ? branch : undefined) : undefined;
        const score = (titleMatch ?? idMatch ?? contentMatch ?? branchMatch ?? sourceMatch)?.score ?? 0;
        ranked.push({ thread, source, subtitle, subtitleRanges: branchMatch?.ranges, score,
          rank, recency: thread.recencyAt ?? thread.updatedAt ?? thread.createdAt ?? 0 });
      }
      ranked.sort((a, b) => a.rank - b.rank || b.score - a.score || b.recency - a.recency);
      const chats = ranked.slice(0, threadLimit).map<SearchResultItem>(({ thread, source, subtitle, subtitleRanges }) => ({
        ...threadRow(thread, !q && pinned.has(thread.id) ? "已置顶聊天" : "聊天", source, subtitle), subtitleRanges,
      }));
      const cursor = chatPaging?.nextCursor === undefined ? remote?.nextCursor : chatPaging.nextCursor;
      if (q && (chatPaging?.loading || ranked.length > threadLimit || cursor != null)) {
        const visibleIds = new Set(chats.map(item => item.id));
        chats.push({
          id: "show-more-chats", category: "action", section: "聊天",
          title: chatPaging?.loading ? "正在搜索会话…" : "显示更多", icon: <MessageSquare size={14} />,
          onSelect: () => {
            if (chatPaging?.loading || chatPageRequest.current === chatSearchScope) return;
            pendingChatSelection.current = { scope: chatSearchScope, ids: visibleIds };
            void loadMoreChats(cursor);
          },
        });
      }
      return chats;
    }
    if (mode === "root") {
      const remoteThreads = remote?.threads ?? [];
      const remoteThreadIds = new Set(remoteThreads.map(thread => thread.id));
      const localThreads = q.length >= 2 ? threads.filter(thread => !remoteThreadIds.has(thread.id) &&
        (matches(thread.name) || matches(thread.preview) || matches(thread.id))) : [];
      for (const [index, thread] of [...remoteThreads, ...localThreads].slice(0, REMOTE_THREAD_LIMIT).entries()) {
        const subtitle = index < remoteThreads.length ? `历史会话${thread.cwd ? ` · ${thread.cwd}` : ""}` : `历史会话 · ${thread.cwd || ""}`;
        results.push(threadRow(thread, "聊天", thread.cwd ? thread.cwd.split(/[/\\]/).pop() ?? "" : "Chat", subtitle));
      }
    }

    if (mode === "root" && (!q || "切换聊天… 搜索聊天 search chats switch chat".includes(q))) {
      results.push({
        id: "search-chats", category: "action", section: "操作",
        title: "切换聊天…", icon: <MessageSquare size={16} />,
        onSelect: () => { onSearchChats(); inputRef.current?.focus(); inputRef.current?.select(); },
      });
    }
    if (mode === "root" && (!q || "搜索文件 search files workspace project cmd+p".includes(q))) {
      results.push({
        id: "search-files", category: "action", section: "操作",
        title: "搜索文件", shortcut: "Ctrl+P", icon: <FileText size={16} />,
        onSelect: () => { setQuery(""); onSearchFiles(); inputRef.current?.focus(); },
      });
    }
    // File hits belong exclusively to files mode; no stale directory-list fallback.
    const remoteFiles = mode === "files" ? remote?.files ?? [] : [];
    remoteFiles.forEach((f) => {
      const root = fileSearchRoot(f.absPath, fileRoots);
      const relative = root ? f.absPath.replace(/\\/g, "/").slice(fileDedupeKey(root).length + 1) : f.relPath;
      results.push({
        id: `rfile-${f.absPath}`,
        category: "file",
        section: "文件",
        title: f.fileName,
        subtitle: fileRoots.length > 1 && root ? `${baseNameFsPath(root) || root}/${relative}` : f.relPath,
        rightLabel: "文件",
        icon: <FileText size={16} />,
        onSelect: () => openResult(f.absPath),
      });
    });

    // Skills
    skills
      .filter((s) => {
        if (!q) return false;
        return (
          s.name.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q)
        );
      })
      .slice(0, 4)
      .forEach((s) => {
        results.push({
          id: `sk-${s.id}`,
          category: "skill",
          section: "技能",
          title: `$${s.id} (${s.name})`,
          subtitle: s.description,
          rightLabel: "技能",
          icon: <BookOpen size={16} />,
          onSelect: () => {
            onSelectSkill(s.id);
            onClose();
          },
        });
      });

    // Settings sections (exact Official 26.1120 zh-CN titles; English terms retained in keywords)
    const settingsSections: Array<{
      slug: SettingsSectionSlug;
      title: string;
      subtitle: string;
      keywords: string;
    }> = [
      {
        slug: "general-settings",
        title: "常规",
        subtitle: "默认工作区、Shell 与打开方式偏好",
        keywords: "常规 general settings shell terminal app-server",
      },
      {
        slug: "notifications",
        title: "通知",
        subtitle: "完成提示音、轮次通知与系统提醒",
        keywords: "通知 提示音 免打扰 sound toast chime notification notifications",
      },
      {
        slug: "profile",
        title: "个人资料",
        subtitle: "管理展示名称、用户名、个人简介与头像",
        keywords: "个人 资料 profile developer avatar username bio",
      },
      {
        slug: "account",
        title: "账户",
        subtitle: "查看当前登录账号、套餐类型与会话状态",
        keywords: "账号 账户 额度 account plan auth login",
      },
      {
        slug: "usage",
        title: "使用情况和计费",
        subtitle: "查看套餐额度、速率限制、用量与账单状态",
        keywords: "usage plan billing rate limit quota credits 用量 使用情况 计划 额度 计费",
      },
      {
        slug: "code-review",
        title: "代码审查",
        subtitle: "配置审查触发条件、链接格式与代码仓库规则",
        keywords: "审查 评审 代码审查 code review preferences pr diff severity",
      },
      {
        slug: "git-settings",
        title: "Git",
        subtitle: "分支前缀、默认主分支与提交偏好",
        keywords: "git preferences 分支 prefix branch commit conventional",
      },
      {
        slug: "worktrees",
        title: "Worktrees",
        subtitle: "管理项目的独立工作副本",
        keywords: "工作树 隔离 worktrees retention cache 根目录 快照 远程更新 自动删除 代码仓库规则 托管 保留",
      },
      {
        slug: "appshots",
        title: "应用快照",
        subtitle: "窗口截图注入与快照快捷能力",
        keywords: "快照 截屏 窗口 appshots screenshot window",
      },
      {
        slug: "computer-use",
        title: "电脑操控",
        subtitle: "桌面自动化、始终允许的应用与安全确认",
        keywords: "电脑 操控 自动化 computer use desktop automation",
      },
      {
        slug: "browser-use",
        title: "浏览器",
        subtitle: "内置浏览器偏好、浏览数据与权限管理",
        keywords: "浏览器 browser use cdp webmcp devtools",
      },
      {
        slug: "cloud-settings",
        title: "Codex 云端偏好",
        subtitle: "云端差异视图模式与分支格式设置",
        keywords: "云端 偏好 cloud preferences diff branch container",
      },
      {
        slug: "codex-cloud",
        title: "Codex 云端",
        subtitle: "管理云端运行环境与代码仓库配置",
        keywords: "codex cloud environments personal vault 云端 环境 仓库 保险库",
      },
      {
        slug: "connections",
        title: "连接",
        subtitle: "管理 SSH、WSL 远程连接与设备保持唤醒",
        keywords: "connections remote ssh wsl control keep awake 连接 远程 设备 电脑 唤醒",
      },
      {
        slug: "mcp-settings",
        title: "MCP 服务器",
        subtitle: "管理 MCP 服务器连接、运行状态与作用域配置",
        keywords: "mcp servers plugins tools 服务器 工具 集成",
      },
      {
        slug: "plugins-settings",
        title: "插件",
        subtitle: "管理已安装插件、技能与目录市场",
        keywords: "插件 技能 市场 plugins skills marketplace settings",
      },
      {
        slug: "hooks-settings",
        title: "钩子",
        subtitle: "配置会话与工具生命周期挂钩规则",
        keywords: "挂钩 钩子 生命周期 hooks lifecycle pretooluse posttooluse",
      },
      {
        slug: "gateways",
        title: "模型提供商",
        subtitle: "管理 OpenAI 及自定义模型提供商与 API 端点",
        keywords: "gateways model providers api base_url openai 模型 提供商 网关",
      },
      {
        slug: "agent",
        title: "配置",
        subtitle: "管理模型、推理档位、实验性功能与沙盒配置",
        keywords: "配置 参数 超参数 实验性功能 agent hyperparameters model provider catalog toml temperature top_p tokens reasoning approval sandbox experimental",
      },
      {
        slug: "appearance",
        title: "外观",
        subtitle: "切换深浅外观、代码主题与界面字号",
        keywords: "外观 主题 theme appearance font color dark light",
      },
      {
        slug: "local-environments",
        title: "环境",
        subtitle: "管理工作区本地运行环境与脚本配置",
        keywords: "环境 local environments default.toml",
      },
      {
        slug: "keyboard-shortcuts",
        title: "键盘快捷键",
        subtitle: "查看与自定义应用快捷键绑定",
        keywords: "快捷键 keyboard shortcuts hotkeys keybindings",
      },
      {
        slug: "personalization",
        title: "个性化",
        subtitle: "定制回复语气、角色指令与记忆偏好",
        keywords: "个性化 指令 角色 记忆 personalization persona instructions tone memory",
      },
      {
        slug: "pets",
        title: "迷你界面和智能伙伴",
        subtitle: "管理智能伙伴外观、显示方式与大小",
        keywords: "宠物 伴侣 智能伙伴 迷你界面 pets mini companion",
      },
      {
        slug: "voice",
        title: "语音",
        subtitle: "管理麦克风输入与语音交互偏好",
        keywords: "语音 听写 麦克风 voice whisper dictation microphone",
      },
      {
        slug: "archived-chats",
        title: "已归档的聊天",
        subtitle: "检索、还原或删除已归档的聊天记录",
        keywords: "归档 会话 历史 archive archived chats restore",
      },
      {
        slug: "storage",
        title: "设备存储",
        subtitle: "管理工作树、已归档聊天与本机存储占用",
        keywords: "存储 磁盘 清理 设备存储 storage cleanup disk cache",
      },
      {
        slug: "import",
        title: "导入",
        subtitle: "从 Cursor、VS Code、Windsurf 与 Claude 导入配置",
        keywords: "导入 import settings cursor vscode windsurf claude",
      },
    ];

    settingsSections
      .filter((s) => {
        if (!q) return false;
        return (
          s.title.toLowerCase().includes(q) ||
          s.subtitle.toLowerCase().includes(q) ||
          s.keywords.toLowerCase().includes(q)
        );
      })
      .forEach((s) => {
        results.push({
          id: `set-${s.slug}`,
          category: "setting",
          section: "设置",
          title: s.title,
          subtitle: s.subtitle,
          rightLabel: "设置",
          icon: <Settings size={16} />,
          onSelect: () => {
            onNavigateSettings(s.slug);
            onClose();
          },
        });
      });

    return mode === "files" ? results.filter((item) => item.category === "file") : results;
  }, [
    query,
    mode,
    workspacePath,
    fileRoots,
    fileScope,
    folderScope,
    recentFiles,
    recentHistory,
    recentLookup,
    threads,
    pinnedThreadIds,
    skills,
    remoteResults,
    chatPaging,
    chatSearchScope,
    getChatProjectLabel,
    loadMoreChats,
    pathQuery,
    pathLookup,
    onStartNewChat,
    onTriggerCommand,
    onCopyLastCodeBlock,
    onSelectSlashCommand,
    onOpenSlashSubmenu,
    slashContext,
    onNavigateSettings,
    onNavigateRoute,
    onSelectThread,
    onSelectFile,
    onSearchFiles,
    onSearchChats,
    onSelectSkill,
    onClose,
    runCmd,
    testCmd,
    buildCmd,
  ]);

  const selectedIndex = mode === "chats"
    ? chatSelection?.scope === chatSearchScope ? items.findIndex(item => item.id === chatSelection.id) : (items.length > 0 ? 0 : -1)
    : (items.length > 0 ? Math.min(otherSelectedIndex, items.length - 1) : -1);
  const selectResult = useCallback((index: number) => {
    if (mode === "chats") {
      const id = items[index]?.id;
      setChatSelection(id ? { scope: chatSearchScope, id } : null);
    } else setSelectedIndex(index);
  }, [mode, items, chatSearchScope]);
  const selectAndScroll = useCallback((index: number, block: ScrollLogicalPosition = "nearest") => {
    selectResult(index);
    resultsRef.current?.querySelector<HTMLElement>(`[data-search-index="${index}"]`)?.scrollIntoView({ block });
  }, [selectResult]);

  useEffect(() => {
    const pending = pendingChatSelection.current;
    if (pending?.scope === chatSearchScope) {
      if (!chatPaging?.loading) pendingChatSelection.current = null;
      const kept = items.findIndex(item => item.id === pending.selectedId);
      const next = kept >= 0 ? kept : items.findIndex(item => item.category === "thread" && !pending.ids.has(item.id));
      if (next >= 0) {
        pending.selectedId = items[next].id;
        selectAndScroll(next, "center");
        return;
      }
      const more = items.findIndex(item => item.id === "show-more-chats");
      selectAndScroll(more >= 0 ? more : Math.max(0, items.length - 1));
      return;
    }
    pendingChatSelection.current = null;
    if (mode !== "chats") setSelectedIndex(0);
  }, [items, mode, chatSearchScope, chatPaging?.loading, selectAndScroll]);

  const createChatRef = useRef<HTMLButtonElement>(null);
  const emptyChat = mode === "chats" && !trimmedQuery && chatHistoryReady && items.length === 0;
  const chatLoading = mode === "chats" && !!trimmedQuery && isTauriRuntime() &&
    (remoteResults?.mode !== mode || remoteResults.query !== trimmedQuery || remoteResults.workspacePath !== workspacePath);
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const lower = e.key.toLowerCase();
      if ((lower === "k" && !e.shiftKey) || (lower === "p" && e.shiftKey)) {
        e.preventDefault();
        if (mode === "root") {
          dismiss();
        } else {
          setScopeMenuOpen(false);
          switchToRoot();
          inputRef.current?.focus();
        }
        return;
      }
      if (lower === "p" && !e.shiftKey) {
        e.preventDefault();
        setScopeMenuOpen(false);
        if (mode !== "files") {
          onSearchFiles();
        }
        inputRef.current?.focus();
        return;
      }
    }
    if (emptyChat && e.key === "Tab") {
      e.preventDefault();
      (e.target === createChatRef.current ? inputRef : createChatRef).current?.focus();
      return;
    }
    if (e.key === "Enter" && e.target === createChatRef.current) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (items.length === 0) return;
      selectAndScroll(selectedIndex < 0 ? 0 : (selectedIndex + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (items.length === 0) return;
      selectAndScroll(selectedIndex < 0 ? items.length - 1
        : (selectedIndex - 1 + items.length) % items.length);
    } else if (e.key === "Tab") {
      e.preventDefault();
      if (items.length === 0) {
        if (scopeTriggerRef.current) scopeTriggerRef.current.focus();
        else inputRef.current?.focus();
        return;
      }
      if (selectedIndex < 0 || !items[selectedIndex]) {
        selectAndScroll(e.shiftKey ? items.length - 1 : 0);
        return;
      }
      const currentSec = items[selectedIndex].section;
      if (e.shiftKey) {
        for (let i = selectedIndex - 1; i >= 0; i--) {
          if (items[i].section !== currentSec) {
            const prevSec = items[i].section;
            let firstOfPrev = i;
            while (firstOfPrev > 0 && items[firstOfPrev - 1].section === prevSec) firstOfPrev--;
            selectAndScroll(firstOfPrev);
            return;
          }
        }
        if (scopeTriggerRef.current) {
          scopeTriggerRef.current.focus();
        } else {
          const lastSec = items[items.length - 1].section;
          let firstOfLast = items.length - 1;
          while (firstOfLast > 0 && items[firstOfLast - 1].section === lastSec) firstOfLast--;
          selectAndScroll(firstOfLast);
        }
      } else {
        for (let i = selectedIndex + 1; i < items.length; i++) {
          if (items[i].section !== currentSec) {
            selectAndScroll(i);
            return;
          }
        }
        if (scopeTriggerRef.current) {
          scopeTriggerRef.current.focus();
        } else {
          selectAndScroll(0);
        }
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (items[selectedIndex] && !items[selectedIndex].disabled) {
        items[selectedIndex].onSelect();
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      dismiss();
    }
  };

  if (!open) return null;
  const searchScopeTabs = [
    { id: "all", label: "全部", title: "全部搜索 (Ctrl+K)" },
    { id: "actions", label: "操作", title: "搜索操作" },
    { id: "chats", label: "聊天", title: "搜索聊天" },
    { id: "space", label: "资料空间", title: "在资料空间中搜索" },
    { id: "files", label: "文件", title: "搜索文件 (Ctrl+P)" },
  ] as const;
  type SearchScopeTabId = (typeof searchScopeTabs)[number]["id"];
  const activeScopeTabId: SearchScopeTabId =
    mode === "chats" ? "chats" : mode === "files" ? "files" : rootSubTab;
  const activateScopeTab = (tabId: SearchScopeTabId) => {
    setScopeMenuOpen(false);
    if (tabId === "all" || tabId === "actions" || tabId === "space") {
      setRootSubTab(tabId);
      switchToRoot();
    } else if (tabId === "chats") {
      onSearchChats();
    } else {
      onSearchFiles();
    }
    setSelectedIndex(0);
    inputRef.current?.focus();
  };

  const displayItems: SearchResultItem[] = (() => {
    if (mode !== "root") return items;
    const withFolder = (() => {
      if (!onOpenFolder) return items;
      const lowerQ = trimmedQuery.toLowerCase();
      if (lowerQ && !"打开文件夹 open folder".includes(lowerQ)) return items;
      const openFolderItem: SearchResultItem = {
        id: "act-open-folder",
        category: "action",
        section: "快捷操作",
        title: "打开文件夹",
        shortcut: "Ctrl+O",
        icon: <Folder size={16} />,
        onSelect: () => {
          onOpenFolder();
          onClose();
        },
      };
      const newChatIdx = items.findIndex((entry) => entry.id === "act-new-chat");
      if (newChatIdx >= 0) {
        return [...items.slice(0, newChatIdx + 1), openFolderItem, ...items.slice(newChatIdx + 1)];
      }
      return [openFolderItem, ...items];
    })();
    if (rootSubTab === "actions") {
      return withFolder.filter((entry) => entry.category === "action" || entry.category === "setting" || entry.category === "skill");
    }
    if (rootSubTab === "space") {
      const spaceLink: SearchResultItem = {
        id: "act-open-space",
        category: "action",
        section: "资料空间",
        title: "打开资料空间",
        subtitle: "浏览工作区文件、文档与生成资产",
        icon: <BookOpen size={16} />,
        onSelect: () => {
          onNavigateRoute("library");
          onClose();
        },
      };
      const fileHits = withFolder.filter((entry) => entry.category === "file");
      return [spaceLink, ...fileHits];
    }
    // CW-08: Empty-query root/all strictly shows Official 2 quick actions (新聊天 Ctrl+N, 打开文件夹 Ctrl+O)
    if (!trimmedQuery) {
      return withFolder.filter((entry) => entry.id === "act-new-chat" || entry.id === "act-open-folder");
    }
    return withFolder;
  })();
  const effectiveSelectedIndex = displayItems.length === 0 ? -1 : Math.min(Math.max(selectedIndex, 0), displayItems.length - 1);
  const recentLoading = !!recentRequest && isTauriRuntime() && !recentLookup;
  const loading = recentRequest ? recentLoading && displayItems.length === 0
    : pathQuery ? !!pathRequest && isTauriRuntime() && !pathLookup
    : mode === "chats" ? chatLoading
    : mode === "files" ? fileRoots.length > 0 && remoteLoading
    : remoteLoading;
  const defaultScopeLabel = workspaceLabel || (projectRoots.length === 1
    ? `文件夹：${baseNameFsPath(projectRoots[0]) || projectRoots[0]}` : "文件夹");
  const activeOptionId = effectiveSelectedIndex >= 0 && displayItems[effectiveSelectedIndex] ? `quick-search-option-${effectiveSelectedIndex}` : undefined;
  const searchPlaceholder = mode === "files"
    ? "搜索文件"
    : mode === "chats"
      ? "搜索聊天"
      : rootSubTab === "actions"
        ? "搜索操作"
        : rootSubTab === "space"
          ? "在资料空间中搜索"
          : "搜索 ChatGPT";

  return (<>
    <div className="quick-search-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) dismiss(); }}>
      <div
        className="quick-search-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="命令菜单"
        aria-description="搜索命令和过往对话记录。"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (
            e.key === "Tab" &&
            !scopeMenuOpen &&
            (e.ctrlKey || (!emptyChat && !(mode === "files" && scopeTriggerRef.current)))
          ) {
            e.preventDefault();
            const currentIdx = searchScopeTabs.findIndex((tab) => tab.id === activeScopeTabId);
            const delta = e.shiftKey ? -1 : 1;
            const nextTab = searchScopeTabs[(currentIdx + delta + searchScopeTabs.length) % searchScopeTabs.length];
            activateScopeTab(nextTab.id);
            return;
          }
          if (mode === "root" && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            if (displayItems.length === 0) return;
            const nextIndex = e.key === "ArrowDown"
              ? (effectiveSelectedIndex < 0 ? 0 : (effectiveSelectedIndex + 1) % displayItems.length)
              : (effectiveSelectedIndex < 0 ? displayItems.length - 1 : (effectiveSelectedIndex - 1 + displayItems.length) % displayItems.length);
            selectAndScroll(nextIndex);
            return;
          }
          if (e.key === "Enter" && mode === "root") {
            e.preventDefault();
            const selectedItem = displayItems[effectiveSelectedIndex];
            if (selectedItem && !selectedItem.disabled) {
              selectedItem.onSelect();
            }
            return;
          }
          handleKeyDown(e);
        }}
      >
        <div className="quick-search-input-wrap">
          <Search size={16} className="quick-search-icon" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={displayItems.length > 0}
            aria-controls="quick-search-results"
            aria-activedescendant={activeOptionId}
            className="quick-search-input"
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query.length > 0 && (
            <button
              type="button"
              tabIndex={-1}
              className="quick-search-clear-btn"
              aria-label="清空搜索"
              title="清空搜索"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
          {mode === "files" && isTauriRuntime() && <div className="quick-search-scope" onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setScopeMenuOpen(false);
          }} onKeyDown={event => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if ((event.ctrlKey || event.metaKey) && !event.altKey && ["k", "p"].includes(event.key.toLowerCase())) {
              setScopeMenuOpen(false);
              return;
            }
            if (event.key === "Tab" && !event.ctrlKey && !event.metaKey) {
              event.preventDefault();
              event.stopPropagation();
              setScopeMenuOpen(false);
              inputRef.current?.focus();
              return;
            }
            if (event.key === "Escape" && !scopeMenuOpen) return;
            event.stopPropagation();
            if (event.key === "Escape") { event.preventDefault(); closeScopeMenu(); }
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              if (!scopeMenuOpen && projectRoots.length) setScopeMenuOpen(true);
              else if (scopeMenuOpen) {
                const buttons = scopeMenuRef.current?.querySelectorAll("button");
                if (buttons?.length) buttons[event.target === buttons[0] ? 1 : 0]?.focus();
              }
            }
          }}>
            <button type="button" ref={scopeTriggerRef} className="quick-search-scope-trigger"
              title={chosenFolder ?? projectRoots.join("\n")}
              aria-haspopup={projectRoots.length ? "menu" : "dialog"}
              aria-expanded={projectRoots.length ? scopeMenuOpen : undefined}
              onClick={() => projectRoots.length ? setScopeMenuOpen(value => !value) : void pickSearchFolder()}>
              <Folder size={14} aria-hidden="true" />
              <span>{chosenFolder ? `在 ${baseNameFsPath(chosenFolder) || chosenFolder} 中` : projectRoots.length ? defaultScopeLabel : "选择文件夹…"}</span>
              {projectRoots.length > 0 && <ChevronDown size={12} aria-hidden="true" />}
            </button>
            {scopeMenuOpen && <div ref={scopeMenuRef} className="quick-search-scope-menu" role="menu" aria-label="搜索范围">
              <button type="button" role="menuitemradio" aria-checked={!chosenFolder} onClick={() => { setSelectedFolder(null); closeScopeMenu(); }}>{defaultScopeLabel}</button>
              <button type="button" role="menuitem" onClick={() => void pickSearchFolder()}>选择文件夹…</button>
            </div>}
          </div>}
        </div>

        <div
          id="quick-search-results"
          role="listbox"
          aria-label={mode === "files" ? "文件搜索结果" : mode === "chats" ? "聊天搜索结果" : "命令菜单结果"}
          className="quick-search-results"
          ref={resultsRef}
        >
          {loading && (
            mode === "chats" ? <span className="sr-only" role="status">聊天加载中…</span> : <div
              className="empty-hint-small"
              style={{ padding: "8px 12px", textAlign: "left", opacity: 0.75 }}
            >
              {recentLoading ? "正在加载最近文件…" : pathQuery ? "正在检查文件…" : mode === "files" ? "正在搜索文件…" : "正在搜索会话…"}
            </div>
          )}
          {displayItems.length === 0 ? (
            emptyChat ? (
              <div className="quick-search-empty-chat">
                <span>创建聊天即可开始！</span>
                <button ref={createChatRef} type="button" onClick={() => { onClose(); onStartNewChat(); }}>创建聊天</button>
              </div>
            ) : loading || (mode === "chats" && !trimmedQuery) ? null : (
              <div className="quick-search-empty-hint">
                {mode === "chats"
                  ? "无匹配项"
                  : mode === "files" && fileRoots.length === 0
                  ? "选择一个文件夹以搜索文件"
                  : pathQuery
                  ? "未找到匹配的文件"
                  : mode === "files" && !query.trim()
                  ? "输入文件名进行搜索"
                  : "无匹配项"}
              </div>
            )
          ) : (
            displayItems.map((item, index) => {
              const chatRow = mode === "chats" && item.category === "thread";
              const showSectionHeader =
                index === 0 || displayItems[index - 1].section !== item.section;
              return (
                <React.Fragment key={item.id}>
                  {showSectionHeader && (
                    <div className="quick-search-section-header" role="presentation">
                      {item.section}
                    </div>
                  )}
                  <div
                    id={`quick-search-option-${index}`}
                    role="option"
                    aria-selected={index === effectiveSelectedIndex}
                    aria-disabled={item.disabled || undefined}
                    title={item.disabledReason || undefined}
                    className={`quick-search-row${chatRow ? " quick-search-chat-row" : ""} ${
                      index === effectiveSelectedIndex ? "active" : ""
                    }${item.disabled ? " disabled" : ""}`}
                    data-search-index={index}
                    onClick={() => {
                      if (!item.disabled) item.onSelect();
                    }}
                    onMouseEnter={() => {
                      if (!item.disabled) selectResult(index);
                    }}
                  >
                    <div className="quick-search-row-icon">{item.icon}</div>
                    <div className="quick-search-row-content">
                      <span className="quick-search-row-title">{chatRow ? highlightChatMatch(item.title, trimmedQuery) : item.title}</span>
                      {item.subtitle && (
                        <span className="quick-search-row-subtitle">
                          {chatRow ? highlightChatMatch(item.subtitle, trimmedQuery, item.subtitleRanges) : item.subtitle}
                        </span>
                      )}
                    </div>
                    {item.shortcut ? (
                      <kbd className="quick-search-kbd">{item.shortcut}</kbd>
                    ) : item.rightLabel ? (
                      <span className="quick-search-right-label">
                        {item.rightLabel}
                      </span>
                    ) : null}
                  </div>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div
          role="tablist"
          aria-label="搜索范围"
          className="quick-search-footer-tabs"
        >
          {searchScopeTabs.map((tab) => {
            const active = tab.id === activeScopeTabId;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                tabIndex={-1}
                aria-selected={active}
                title={tab.title}
                className={`quick-search-footer-tab ${active ? "active" : ""}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => activateScopeTab(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
    {folderPicker === scopeContext && <SearchFolderDialog initialPath={chosenFolder ?? projectRoots[0]} onClose={finishFolderPicker} />}
  </>);
};
