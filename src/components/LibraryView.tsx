import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Search, X, Grid2X2, List, Upload } from "lucide-react";
import { tauriListen } from "../bridge";
import { serviceErrorMessage } from "../chatgptService";
import { readLibraryAccess, readLibraryDirectoryPath, readLibraryBrowsePage, type LibraryAccess } from "../libraryClient";
import { mergeLibraryPages, type LibraryDirectoryEntry, type LibraryNode, type LibraryPage } from "../libraryData";
import { isNativeLibraryDirectory, libraryBrowseCategories, libraryLocationUrl, nextLibraryBrowseSort, parseLibraryLocation, sortLibraryBrowseItems, type LibraryBrowseScope, type LibraryBrowseTab, type LibraryBrowseMode, type LibraryBrowseSort, type LibraryBrowseCategory, type LibraryBrowseSource } from "../libraryBrowse";
import { readLibraryBrowsePreferences, writeLibraryBrowsePreferences } from "../libraryBrowsePreferences";
import { LibraryBrowseFilters, LibraryBrowseLayout } from "./LibraryBrowseLayout";
import { LibraryPagination } from "./LibraryPagination";
import { LibraryStickyHeader } from "./LibraryStickyHeader";
import { ThreadActionsMenu } from "./ThreadActionsMenu";
import { LibraryPreviewPane, type LibraryPreviewRequest } from "./LibraryPreviewPane";
import "./LibraryView.css";

interface DirectoryLocation extends LibraryBrowseScope { known: LibraryDirectoryEntry[] }
const rootLocation: DirectoryLocation = { directoryId: null, known: [], search: "", tab: "suggested", categories: [], sources: [] };
// Ordinary-native subset of official AMs/jMs/MMs: an unqueried images root
// has sources but no categories; an unqueried folders root has neither.
const normalizeLocation = (location: DirectoryLocation): DirectoryLocation => {
  if (location.directoryId !== null || location.search.trim()) return location;
  return { ...location, categories: location.tab === "images" || location.tab === "folders" ? [] : location.categories,
    sources: location.tab === "folders" ? [] : location.sources };
};
const scopeKey = (scope: LibraryBrowseScope) => JSON.stringify([scope.tab, scope.directoryId, scope.search.trim(), scope.categories, scope.sources]);
const ROOT_BREADCRUMB_MENU_ID = "library:root";
const tabNames: Record<LibraryBrowseTab, string> = { suggested: "推荐", folders: "文件夹", images: "图像", all: "全部" };
export interface LibraryNavigation {
  canGoBack: boolean;
  canGoForward: boolean;
  back: () => void;
  forward: () => void;
}
interface LibraryViewProps { onNavigationChange?: (navigation: LibraryNavigation | null) => void; routeUrl?: boolean }

export function LibraryFileRoute({ id, onClose }: { id: string; onClose: () => void }) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{ request?: LibraryPreviewRequest; error?: string; retry?: true }>({});
  useEffect(() => {
    const controller = new AbortController();
    let unlisten: (() => void) | undefined;
    setState({});
    void (async () => {
      try {
        unlisten = await tauriListen("chatgpt-service:invalidated", () => {
          if (controller.signal.aborted) return;
          controller.abort();
          onClose();
        });
        if (controller.signal.aborted) { unlisten(); return; }
        const access = await readLibraryAccess(controller.signal);
        if (controller.signal.aborted) return;
        setState(access.available ? { request: { id, name: "", access, controller } }
          : { error: "当前账号无法访问资料库。" });
      } catch (cause) {
        if (!controller.signal.aborted) setState({ error: serviceErrorMessage(cause), retry: true });
      }
    })();
    return () => { controller.abort(); unlisten?.(); };
  }, [id, onClose, revision]);
  const request = state.request;
  return <div className="library-workspace">
    {request && request.id === id && !request.controller.signal.aborted
      ? <LibraryPreviewPane request={request} onClose={onClose} standalone />
      : <div className="library-view-container">
        {state.error ? <><h1>无法打开此文件</h1><p role="alert">{state.error}</p></>
          : <p role="status">正在加载预览</p>}
        <div>
          {state.retry && <button type="button" onClick={() => setRevision(value => value + 1)}>重试</button>}
          <button type="button" onClick={onClose}>关闭预览</button>
        </div>
      </div>}
  </div>;
}

export const LibraryView: React.FC<LibraryViewProps> = ({ onNavigationChange, routeUrl = false }) => {
  const [revision, setRevision] = useState(0);
  const [viewMode, setViewMode] = useState<LibraryBrowseMode>("grid");
  const [sort, setSort] = useState<LibraryBrowseSort | null>(null);
  const [preferenceError, setPreferenceError] = useState<string | null>(null);
  const [preview, setPreview] = useState<LibraryPreviewRequest | null>(null);
  const previewRef = useRef<LibraryPreviewRequest | null>(null);
  const previewTrigger = useRef<HTMLButtonElement | null>(null);
  const previewReturnLocation = useRef<DirectoryLocation | null>(null);
  const clearPreview = useCallback(() => {
    previewRef.current?.controller.abort(); previewRef.current = null; previewReturnLocation.current = null; setPreview(null);
  }, []);
  const sessionEpoch = useRef(0);
  const locationEpoch = useRef(0);
  useEffect(() => () => { sessionEpoch.current += 1; previewRef.current?.controller.abort(); }, []);
  const [initialLocation] = useState(() => routeUrl ? parseLibraryLocation(window.location.href) : null);
  const explicitLocation = useRef(initialLocation !== null);
  const [location, setLocation] = useState<DirectoryLocation>(() =>
    initialLocation ? normalizeLocation({ ...initialLocation, known: [] }) : rootLocation);
  const locationRef = useRef(location);
  const history = useRef<DirectoryLocation[]>([]);
  const future = useRef<DirectoryLocation[]>([]);
  const returnLocations = useRef(new Map<string | null, DirectoryLocation>());
  const searchInput = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const query = location.search.trim();
  const currentScopeKey = scopeKey(location);
  const [access, setAccess] = useState<LibraryAccess | null>(null);
  const identity = useRef<LibraryAccess["identity"] | null>(null);
  const [pages, setPages] = useState<LibraryPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [paging, setPaging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [path, setPath] = useState<LibraryDirectoryEntry[] | null>(null);
  const [pathLoading, setPathLoading] = useState(false);
  const [pathError, setPathError] = useState<string | null>(null);
  const [visibleParents, setVisibleParents] = useState(Number.MAX_SAFE_INTEGER);
  const breadcrumbRef = useRef<HTMLSpanElement>(null);
  const measurementRef = useRef<HTMLSpanElement>(null);
  const source = useRef<AbortController | null>(null);
  const pending = useRef(false);
  const pathPending = useRef(false);
  const usedCursors = useRef(new Set<string>());
  useEffect(() => {
    if (!routeUrl) return;
    const next = libraryLocationUrl(window.location.href, location);
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`)
      window.history.replaceState(window.history.state, "", next);
  }, [location, routeUrl]);
  const readPath = async (current: LibraryAccess, controller: AbortController, directoryId: string) => {
    if (controller.signal.aborted || pathPending.current) return;
    pathPending.current = true; setPathLoading(true); setPathError(null);
    try {
      const result = await readLibraryDirectoryPath(current, directoryId, controller.signal);
      if (controller.signal.aborted) return;
      if (result.at(-1)?.id !== directoryId) throw Error("文件夹路径与当前目录不符，请重试。");
      const confirmed = result.filter(entry => !entry.is_root);
      locationRef.current = { ...locationRef.current, known: confirmed }; setPath(confirmed);
    } catch (cause) { if (!controller.signal.aborted) setPathError(serviceErrorMessage(cause)); }
    finally { if (!controller.signal.aborted) { pathPending.current = false; setPathLoading(false); } }
  };
  useEffect(() => {
    const controller = new AbortController(); source.current = controller;
    let unlisten: (() => void) | undefined;
    pending.current = false; pathPending.current = false; usedCursors.current.clear();
    setPages([]); setLoading(true); setPaging(false);
    setError(null); setPageError(null); setPathError(null); setPathLoading(false);
    void (async () => {
      let accessResolved = false;
      try {
        unlisten = await tauriListen("chatgpt-service:invalidated", () => {
          if (controller.signal.aborted) return;
          sessionEpoch.current += 1; locationEpoch.current += 1;
          clearPreview(); setViewMode("grid"); setSort(null); setPreferenceError(null);
          explicitLocation.current = false;
          controller.abort(); identity.current = null; history.current = []; future.current = []; returnLocations.current.clear(); locationRef.current = rootLocation;
          setLocation(rootLocation); setPath(null); setAccess(null); setPages([]); setRevision(value => value + 1);
        });
        if (controller.signal.aborted) { unlisten(); return; }
        const current = await readLibraryAccess(controller.signal);
        if (controller.signal.aborted) return;
        accessResolved = true;
        const previous = identity.current;
        identity.current = current.identity;
        const changed = previous && (previous.accountId !== current.identity.accountId || previous.userId !== current.identity.userId
          || previous.generation !== current.identity.generation);
        if (!previous || changed) {
          const preferences = readLibraryBrowsePreferences(current.identity);
          setViewMode(preferences.viewMode ?? "grid"); setPreferenceError(null);
          if (changed || (!explicitLocation.current && location.tab !== preferences.lastTab)) {
            const reset = { ...rootLocation, tab: preferences.lastTab };
            sessionEpoch.current += 1; locationEpoch.current += 1;
            clearPreview(); setSort(null);
            controller.abort(); history.current = []; future.current = []; returnLocations.current.clear(); locationRef.current = reset;
            setLocation(reset); setAccess(null); setPages([]); setPath(null); setRevision(value => value + 1);
            return;
          }
        }
        setAccess(current);
        if (!current.available) clearPreview();
        if (current.available) {
          if (location.directoryId !== null && path?.at(-1)?.id !== location.directoryId) void readPath(current, controller, location.directoryId);
          const page = await readLibraryBrowsePage(current, location, null, controller.signal);
          if (!controller.signal.aborted) setPages([page]);
        }
      } catch (cause) { if (!controller.signal.aborted) { if (!accessResolved) setAccess(null); setError(serviceErrorMessage(cause)); } }
      finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => { controller.abort(); unlisten?.(); };
  }, [revision, currentScopeKey]);
  const changeLocation = useCallback((next: DirectoryLocation) => {
    next = normalizeLocation(next);
    clearPreview();
    locationEpoch.current += 1;
    if (scopeKey(next) === scopeKey(locationRef.current)) {
      locationRef.current = next; setLocation(next); return;
    }
    source.current?.abort(); locationRef.current = next; setSort(null);
    setPages([]); setPath(null); setError(null); setPageError(null); setPathError(null);
    setLoading(true); setPaging(false); setPathLoading(false); setLocation(next);
  }, [clearPreview]);
  useEffect(() => {
    if (!routeUrl) return;
    const restore = () => {
      const next = parseLibraryLocation(window.location.href);
      if (!next) return;
      explicitLocation.current = true;
      history.current = []; future.current = []; returnLocations.current.clear();
      changeLocation({ ...next, known: [] });
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [changeLocation, routeUrl]);
  const renderedSource = source.current;
  const renderedSession = sessionEpoch.current;
  const renderedLocation = locationEpoch.current;
  const navigate = (directoryId: string | null, known: LibraryDirectoryEntry[], search = "") => {
    if (scopeKey(locationRef.current) !== currentScopeKey) return;
    if (!access?.available || !renderedSource || renderedSource !== source.current || renderedSource.signal.aborted) return;
    if ((directoryId === locationRef.current.directoryId && search === locationRef.current.search) || (directoryId !== null && !isNativeLibraryDirectory(directoryId))) return;
    future.current = [];
    const previous = { ...locationRef.current, known: path ?? locationRef.current.known };
    returnLocations.current.set(previous.directoryId, previous); history.current.push(previous);
    changeLocation({ ...locationRef.current, directoryId, known, search });
  };
  const replaceSearch = (value: string) => {
    const current = locationRef.current;
    if (!access?.available || renderedSession !== sessionEpoch.current || renderedLocation !== locationEpoch.current
      || location.directoryId !== current.directoryId || location.search !== current.search) return;
    if (value === current.search) return;
    const next = normalizeLocation({ ...current, search: value });
    locationEpoch.current += 1;
    if (scopeKey(next) !== scopeKey(current)) {
      setSort(null); source.current?.abort(); setPages([]); setLoading(true); setPaging(false); setError(null); setPageError(null);
    }
    locationRef.current = next; setLocation(next);
  };
  const openDirectory = (node: LibraryNode) => {
    if (node.kind !== "directory" || !isNativeLibraryDirectory(node.id)) return;
    navigate(node.id, [...(path ?? locationRef.current.known), { id: node.id, name: node.name }]);
  };
  const back = useCallback(() => {
    const previous = history.current.pop();
    if (previous) { future.current.push(locationRef.current); changeLocation(previous); }
  }, [changeLocation]);
  const forward = useCallback(() => {
    const next = future.current.pop();
    if (next) { history.current.push(locationRef.current); changeLocation(next); }
  }, [changeLocation]);
  useEffect(() => {
    onNavigationChange?.({ canGoBack: history.current.length > 0, canGoForward: future.current.length > 0, back, forward });
  }, [location, onNavigationChange, back, forward]);
  useEffect(() => () => onNavigationChange?.(null), [onNavigationChange]);
  const cursor = pages.at(-1)?.cursor ?? null;
  const loadMore = async () => {
    const controller = source.current;
    if (scopeKey(locationRef.current) !== currentScopeKey || controller !== renderedSource
      || !access?.available || !controller || controller.signal.aborted || !cursor || pending.current) return;
    pending.current = true; setPaging(true); setPageError(null);
    try {
      const page = await readLibraryBrowsePage(access, location, cursor, controller.signal);
      if (controller.signal.aborted) return;
      if (page.cursor && (page.cursor === cursor || usedCursors.current.has(page.cursor)))
        throw Error("资料库返回了重复分页游标，请刷新后重试。");
      usedCursors.current.add(cursor); setPages(value => [...value, page]);
    } catch (cause) { if (!controller.signal.aborted) setPageError(serviceErrorMessage(cause)); }
    finally { if (!controller.signal.aborted) { pending.current = false; setPaging(false); } }
  };
  const retryPath = () => {
    if (scopeKey(locationRef.current) !== currentScopeKey || source.current !== renderedSource
      || !renderedSource || renderedSource.signal.aborted || !access || location.directoryId === null) return;
    void readPath(access, renderedSource, location.directoryId);
  };
  const retryList = () => {
    if (scopeKey(locationRef.current) === currentScopeKey && source.current === renderedSource && !renderedSource?.signal.aborted) {
      clearPreview();
      setRevision(value => value + 1);
    }
  };
  const openFile = (node: LibraryNode, trigger: HTMLButtonElement) => {
    if (node.kind !== "file" || !isNativeLibraryDirectory(node.id) || !access?.available
      || scopeKey(locationRef.current) !== currentScopeKey || !renderedSource
      || renderedSource !== source.current || renderedSource.signal.aborted) return;
    const returnLocation = previewRef.current && !previewRef.current.controller.signal.aborted ? previewReturnLocation.current : null;
    clearPreview(); previewTrigger.current = trigger;
    previewReturnLocation.current = returnLocation ?? { ...locationRef.current, known: path ?? locationRef.current.known };
    const request = { id: node.id, name: node.name, access, controller: new AbortController() };
    previewRef.current = request; setPreview(request);
  };
  const closePreview = (request: LibraryPreviewRequest) => {
    if (request !== previewRef.current) return;
    const returnLocation = previewReturnLocation.current;
    clearPreview();
    if (returnLocation && (scopeKey(returnLocation) !== scopeKey(locationRef.current) || returnLocation.search !== locationRef.current.search)) changeLocation(returnLocation);
    if (previewTrigger.current?.isConnected) previewTrigger.current.focus();
  };
  const ancestors = path ?? location.known;
  const breadcrumbs: { id: string | null; name: string }[] = [{ id: null, name: "资料库" }, ...ancestors];
  const breadcrumbKey = JSON.stringify(breadcrumbs);
  useLayoutEffect(() => {
    const container = breadcrumbRef.current, measurement = measurementRef.current;
    if (!container || !measurement || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const widths = Array.from(measurement.children, child => child.getBoundingClientRect().width);
      const menuWidth = widths.pop() ?? 0;
      const width = container.getBoundingClientRect().width;
      if (widths.reduce((total, value) => total + value, 0) <= width) { setVisibleParents(Math.max(0, widths.length - 1)); return; }
      let used = (widths[0] ?? 0) + menuWidth, count = 0;
      for (let index = widths.length - 1; index > 0; index--) {
        used += widths[index];
        if (used > width) break;
        count++;
      }
      setVisibleParents(count);
    };
    const observer = new ResizeObserver(measure); observer.observe(container); observer.observe(measurement); measure();
    return () => observer.disconnect();
  }, [breadcrumbKey]);
  const keep = Math.min(visibleParents, Math.max(0, breadcrumbs.length - 1));
  const hidden = keep > 0 ? breadcrumbs.slice(1, breadcrumbs.length - keep) : breadcrumbs.slice(0, -1);
  const visible = keep > 0 ? [breadcrumbs[0], ...breadcrumbs.slice(-keep)] : breadcrumbs.slice(-1);
  const selectBreadcrumb = (id: string | null) => navigate(id, id === null ? [] : ancestors.slice(0, ancestors.findIndex(entry => entry.id === id) + 1),
    returnLocations.current.get(id)?.search ?? (id === null ? "" : location.search));
  const root = location.directoryId === null && !query;
  const showFilters = !(root && location.tab === "folders");
  const showCategories = !(root && location.tab === "images");
  const effectiveMode = root && location.tab === "images" ? "grid" : viewMode;
  const persist = (patch: { viewMode?: LibraryBrowseMode; lastTab?: LibraryBrowseTab }) => {
    if (!access) return;
    setPreferenceError(writeLibraryBrowsePreferences(access.identity, patch) ? null : "无法保存资料库显示偏好；当前设置仅在本次打开中生效。");
  };
  const changeViewMode = (mode: LibraryBrowseMode) => {
    if (!access?.available || renderedSession !== sessionEpoch.current || renderedLocation !== locationEpoch.current
      || scopeKey(locationRef.current) !== currentScopeKey || mode === viewMode) return;
    setViewMode(mode); persist({ viewMode: mode });
  };
  const selectTab = (tab: LibraryBrowseTab) => {
    if (!root || !access?.available || renderedSession !== sessionEpoch.current || renderedLocation !== locationEpoch.current
      || scopeKey(locationRef.current) !== currentScopeKey || tab === location.tab) return;
    future.current = []; history.current.push({ ...locationRef.current, known: path ?? locationRef.current.known });
    returnLocations.current.clear(); persist({ lastTab: tab });
    changeLocation({ ...rootLocation, tab });
  };
  const replaceFilters = (categories: LibraryBrowseCategory[], sources: LibraryBrowseSource[]) => {
    if (!access?.available || renderedSession !== sessionEpoch.current || renderedLocation !== locationEpoch.current
      || scopeKey(locationRef.current) !== currentScopeKey) return;
    const next = normalizeLocation({ ...locationRef.current, categories, sources });
    if (scopeKey(next) === currentScopeKey) return;
    locationEpoch.current += 1;
    source.current?.abort(); setPages([]); setLoading(true); setPaging(false); setError(null); setPageError(null); setSort(null);
    locationRef.current = next; setLocation(next);
  };
  const merged = mergeLibraryPages(pages);
  const items = sortLibraryBrowseItems(query ? [...merged.filter(item => item.node.kind === "directory"), ...merged.filter(item => item.node.kind !== "directory")] : merged, query ? null : sort, root && location.tab === "suggested");
  return <div className="library-workspace">
    <div className="library-view-container" ref={scrollContainerRef} data-new-slate-layout={access?.newLayout === true || undefined}>
    <LibraryStickyHeader scrollContainerRef={scrollContainerRef} bodyRef={bodyRef} newLayout={access?.newLayout === true}
    title={location.directoryId === null ? (query ? "搜索" : "资料库") : <span className="library-directory-navigation">
      <span className="library-breadcrumbs" ref={breadcrumbRef} role="navigation" aria-label="文件夹路径">
        <span className="library-breadcrumb-visible">{visible.map((entry, index) => <span className={`library-breadcrumb-entry${entry.id === location.directoryId && entry.id !== null ? " current" : ""}`} key={entry.id ?? "root"}>
          {index > 0 && <span className="library-breadcrumb-separator" aria-hidden="true">›</span>}
          {index === (keep > 0 ? 1 : 0) && hidden.length > 0 && <><ThreadActionsMenu align="left" label="…" triggerAriaLabel="打开上级文件夹菜单"
            buttonClassName="library-breadcrumb-button" items={hidden.map(item => ({ id: item.id ?? ROOT_BREADCRUMB_MENU_ID, label: item.name }))} onSelect={id => selectBreadcrumb(id === ROOT_BREADCRUMB_MENU_ID ? null : id)} /><span className="library-breadcrumb-separator" aria-hidden="true">›</span></>}
          {entry.id === location.directoryId && entry.id !== null ? <span className="library-breadcrumb-current" aria-current="page" title={entry.name}>{entry.name}</span>
            : <button type="button" className="library-breadcrumb-button" onClick={() => selectBreadcrumb(entry.id)}>{entry.name}</button>}
        </span>)}</span>
        <span className="library-breadcrumb-measure" aria-hidden="true"><span ref={measurementRef}>
          {breadcrumbs.map((entry, index) => <span key={entry.id ?? "root"}>{index > 0 && <span className="library-breadcrumb-separator">›</span>}{entry.name}</span>)}
          <span><span className="library-breadcrumb-separator">›</span>…</span>
        </span></span>
      </span>
    </span>}
    actions={access?.available ? <>
    {showFilters && (location.categories.length > 0 || location.sources.length > 0) && <div className="library-browse-selected-filters"><div className="library-browse-selected-filter-content">
      {location.sources.map(value => <button key={value} type="button" aria-label={value === "uploaded" ? "清除“已上传”筛选条件" : "清除“已生成”筛选条件"} onClick={() => replaceFilters(location.categories, location.sources.filter(item => item !== value))}>{value === "uploaded" ? "已上传" : "生成的文件"}<X size={12} aria-hidden="true" /></button>)}
      {showCategories && location.categories.map(value => <button key={value} type="button" aria-label={value === "pdfs" ? "移除 PDF 筛选条件" : `移除${libraryBrowseCategories[value]}筛选条件`} onClick={() => replaceFilters(location.categories.filter(item => item !== value), location.sources)}>{libraryBrowseCategories[value]}<X size={12} aria-hidden="true" /></button>)}
    </div></div>}
      <div className="library-browse-tools">
        {showFilters && <LibraryBrowseFilters scope={location} showCategories={showCategories} onChange={replaceFilters} />}
        {!(root && location.tab === "images") && <div className="library-browse-view-mode">
          <button type="button" className="library-browse-icon-button" aria-label="网格视图" title="网格" aria-pressed={effectiveMode === "grid"} onClick={() => changeViewMode("grid")}><Grid2X2 size={16} aria-hidden="true" /></button>
          <button type="button" className="library-browse-icon-button" aria-label="列表视图" title="列表" aria-pressed={effectiveMode === "list"} onClick={() => changeViewMode("list")}><List size={16} aria-hidden="true" /></button>
        </div>}
      </div>
    <div className="library-search">
      <Search size={16} aria-hidden="true" /><label className="sr-only" htmlFor="library-search-input">{location.directoryId === null ? "搜索资料库" : "在当前文件夹中搜索"}</label>
      <input id="library-search-input" ref={searchInput} type="text" autoComplete="off" value={location.search}
        placeholder={location.directoryId === null ? "搜索资料库" : "在当前文件夹中搜索"} onChange={event => replaceSearch(event.target.value)} />
      {location.search.length > 0 && <button type="button" aria-label="清空搜索" onClick={() => { searchInput.current?.focus(); replaceSearch(""); }}><X size={16} aria-hidden="true" /></button>}
    </div></> : undefined}
    primaryAction={access?.available ? <button type="button" className="library-upload-btn" disabled title="ChatGPT 云端资料库上传服务暂不可用" aria-label="上传文件">
      <Upload size={14} aria-hidden="true" />
      <span>上传</span>
    </button> : undefined}
    navigation={access?.available && root ? <div className="library-browse-controls">
      <div role="tablist" aria-label="资料库分区" className="library-browse-tabs" onKeyDown={event => {
        if (event.nativeEvent.isComposing || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
        const index = tabs.indexOf(event.target as HTMLButtonElement), next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
        event.preventDefault(); tabs[next]?.focus(); selectTab((Object.keys(tabNames) as LibraryBrowseTab[])[next]);
      }}>{(Object.keys(tabNames) as LibraryBrowseTab[]).map(tab => <button key={tab} type="button" role="tab" aria-selected={location.tab === tab} tabIndex={location.tab === tab ? 0 : -1} onClick={() => selectTab(tab)}>{tabNames[tab]}</button>)}</div>
    </div> : undefined} />
    <div className="library-browse-body" ref={bodyRef}>
    {preferenceError && <p role="alert">{preferenceError}</p>}
    {pathLoading && <p role="status">正在读取文件夹路径…</p>}
    {pathError && <section aria-label="文件夹路径状态"><p role="alert">{pathError}</p><button type="button" onClick={retryPath}>重试路径</button></section>}
    {loading && <p role="status">正在读取资料库…</p>}
    {error && <section aria-label="资料库服务状态"><p role="alert">{error}</p><button type="button" onClick={retryList}>重试</button></section>}
    {!loading && !error && access && !access.available && <p role="status">{access.identity?.accountId ? "当前账号暂不支持资料库，请使用其他账号登录 ChatGPT 以打开资料库" : "登录 ChatGPT 即可打开你的资料库"}</p>}
    {!loading && !error && access?.available && !items.length && !cursor && <section role="status">{query || location.categories.length > 0 || location.sources.length > 0 ? <h3>未找到文件</h3>
      : location.directoryId !== null ? <p>此文件夹为空。</p>
        : location.tab === "images" ? <><h3>暂无图像</h3><p>使用 ChatGPT 创建图像。</p></>
          : location.tab === "folders" ? <><h3>创建你的第一个文件夹</h3><p>创建文件夹以整理资料库中的项目</p></>
            : <><h3>创建新内容</h3><p>你使用 ChatGPT 创建的内容（如图像和文档）将显示在这里</p></>}</section>}
    {!loading && !error && access?.available && !items.length && cursor && <p role="status">当前页没有条目，可继续加载更多内容。</p>}
    {access?.available && (loading || Boolean(items.length)) && <LibraryBrowseLayout items={items} mode={effectiveMode} scope={location} access={access} loading={loading} paging={paging}
      sort={query ? null : sort} onSort={key => { if (!loading && !query && scopeKey(locationRef.current) === currentScopeKey && renderedSource === source.current && !renderedSource?.signal.aborted) setSort(current => nextLibraryBrowseSort(current, key)); }}
      canOpen={node => isNativeLibraryDirectory(node.id) && (node.kind === "directory" || node.kind === "file")}
      onOpen={(node, trigger) => node.kind === "directory" ? openDirectory(node) : openFile(node, trigger)} />}
    {pageError && <section aria-label="资料库分页状态"><p role="alert">{pageError}</p><button type="button" onClick={() => void loadMore()}>重试加载</button></section>}
    {access?.available && <LibraryPagination key={pages.length} hasNextPage={Boolean(cursor) && !loading && !pageError} fetching={loading || paging} onLoadNextPage={() => void loadMore()} />}
    </div>
    </div>
    {preview && !preview.controller.signal.aborted && <LibraryPreviewPane request={preview} onClose={() => closePreview(preview)} />}
  </div>;
};
