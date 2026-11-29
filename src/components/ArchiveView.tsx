import React, { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { callAppServer } from "../bridge";
import { ArchiveDeleteResult, SidebarProjectMembership, ThreadSummary, WorkspaceRootItem } from "../types";
import { accountRead } from "../config";
import { serviceIdentity, unarchiveCloudItem, deleteCloudArchiveItem, type ArchiveCloudSource, type ServiceIdentity } from "../chatgptService";
import { applyCloudRecentAction, type CloudRecentChat } from "../cloudRecentChats";
import type { ArchivedDurableChatsState } from "../archiveDurableChats";
import type { ArchivedConversationsState } from "../archiveConversations";
import type { ArchivedCloudTasksState } from "../archiveCloudTasks";
import { createPortal } from "react-dom";
import { buildSidebarProjectGroups } from "../sidebarProjects";
import { GeneralPreferenceSelect } from "./GeneralPreferenceSelect";
import { ThreadActionsMenu } from "./ThreadActionsMenu";
import "./RenameThreadDialog.css";
import "./ArchiveView.css";

function ArchiveFilterSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M10 11.4746C10.2899 11.4746 10.5254 11.7101 10.5254 12C10.5254 12.2899 10.2899 12.5254 10 12.5254H6C5.71005 12.5254 5.47461 12.2899 5.47461 12C5.47461 11.7101 5.71005 11.4746 6 11.4746H10Z" fill="currentColor" />
      <path d="M12 7.47461C12.2899 7.47461 12.5254 7.71005 12.5254 8C12.5254 8.28995 12.2899 8.52539 12 8.52539H4C3.71005 8.52539 3.47461 8.28995 3.47461 8C3.47461 7.71005 3.71005 7.47461 4 7.47461H12Z" fill="currentColor" />
      <path d="M14 3.47461C14.2899 3.47461 14.5254 3.71005 14.5254 4C14.5254 4.28995 14.2899 4.52539 14 4.52539H2C1.71005 4.52539 1.47461 4.28995 1.47461 4C1.47461 3.71005 1.71005 3.47461 2 3.47461H14Z" fill="currentColor" />
    </svg>
  );
}

function ArchiveChevronDownSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 21" fill="none" aria-hidden="true">
      <path d="M15.2793 7.71101C15.539 7.45131 15.961 7.45131 16.2207 7.71101C16.4804 7.97071 16.4804 8.39272 16.2207 8.65242L10.4707 14.4024C10.211 14.6621 9.78902 14.6621 9.52932 14.4024L3.77932 8.65242L3.69436 8.54792C3.52385 8.28979 3.55205 7.93828 3.77932 7.71101C4.00659 7.48374 4.3581 7.45554 4.61623 7.62605L4.72073 7.71101L10 12.9903L15.2793 7.71101Z" fill="currentColor" stroke="currentColor" strokeWidth="0.6" />
    </svg>
  );
}

function ArchiveCheckSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M12.7216 2.99666C12.8863 2.75824 13.2125 2.69837 13.4511 2.86287C13.6895 3.0274 13.75 3.35377 13.5858 3.59236L7.20011 12.8472C6.97922 13.1685 6.52057 13.2111 6.24405 12.9361L2.45987 9.18123C2.25451 8.97704 2.25305 8.64475 2.45694 8.43904C2.66115 8.23343 2.99433 8.23205 3.20011 8.43611L6.62296 11.8326L12.7216 2.99666Z" fill="currentColor" />
    </svg>
  );
}

function ArchiveFolderSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path fillRule="evenodd" clipRule="evenodd" d="M5.59668 2.19995C5.95191 2.20003 6.29915 2.30563 6.59473 2.50269L7.92285 3.38745C8.06511 3.48229 8.23235 3.53288 8.40332 3.53296H12.2002C13.452 3.53306 14.4668 4.54876 14.4668 5.80054V11.4666C14.4668 12.7551 13.4222 13.8003 12.1338 13.8005H3.86621C2.57776 13.8003 1.5332 12.7551 1.5332 11.4666V4.53296C1.53345 3.24466 2.57791 2.2002 3.86621 2.19995H5.59668ZM13.5332 7.80054H2.4668V11.4666C2.4668 12.2396 3.09322 12.8667 3.86621 12.8669H12.1338C12.9068 12.8667 13.5332 12.2396 13.5332 11.4666V7.80054ZM2.4668 6.86694H13.5332V5.80054C13.5332 5.06422 12.9365 4.46666 12.2002 4.46655H8.40332C8.04816 4.46648 7.70081 4.36177 7.40527 4.16479L6.07715 3.27905C5.93489 3.18421 5.76765 3.13362 5.59668 3.13354H3.86621C3.09338 3.13379 2.46704 3.76012 2.4668 4.53296V6.86694Z" fill="currentColor" />
    </svg>
  );
}

function ArchiveTrashSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M6.66724 6.80762C6.95696 6.80788 7.19263 7.04322 7.19263 7.33301V10.6729C7.19256 10.9626 6.95692 11.197 6.66724 11.1973C6.37733 11.1973 6.14192 10.9627 6.14185 10.6729V7.33301C6.14185 7.04306 6.37729 6.80762 6.66724 6.80762Z" fill="currentColor" />
      <path d="M9.33325 6.80762C9.6232 6.80762 9.85864 7.04306 9.85864 7.33301V10.6729C9.85857 10.9627 9.62316 11.1973 9.33325 11.1973C9.04335 11.1973 8.80793 10.9627 8.80786 10.6729V7.33301C8.80786 7.04306 9.0433 6.80762 9.33325 6.80762Z" fill="currentColor" />
      <path d="M8.00024 1.25391C9.66003 1.25407 11.0236 2.52186 11.177 4.1416H13.6663C13.9562 4.1416 14.1917 4.37704 14.1917 4.66699C14.1914 4.95672 13.956 5.19238 13.6663 5.19238H13.1692L12.6995 12.1787C12.6105 13.5045 11.5096 14.5349 10.1809 14.5352H5.8313C4.50407 14.535 3.40273 13.5068 3.31177 12.1826L2.83228 5.19238H2.33325C2.04347 5.19238 1.80813 4.95672 1.80786 4.66699C1.80786 4.37704 2.0433 4.1416 2.33325 4.1416H4.82251C4.976 2.52175 6.34031 1.25391 8.00024 1.25391ZM4.35962 12.1104C4.41275 12.8838 5.05604 13.4842 5.8313 13.4844H10.1809C10.957 13.4841 11.6006 12.8828 11.6526 12.1084L12.1165 5.19238H3.88403L4.35962 12.1104ZM8.00024 2.30469C6.92101 2.30469 6.03114 3.10331 5.88306 4.1416H10.1174C9.96932 3.10342 9.07933 2.30485 8.00024 2.30469Z" fillRule="evenodd" clipRule="evenodd" fill="currentColor" />
    </svg>
  );
}

function ArchiveEllipsisSvg() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.33362 6.80811C3.99161 6.80828 4.52502 7.34246 4.52502 8.00049C4.52485 8.65837 3.9915 9.19172 3.33362 9.19189C2.67559 9.19189 2.14141 8.65848 2.14124 8.00049C2.14124 7.34235 2.67548 6.80811 3.33362 6.80811Z" fill="currentColor" />
      <path d="M8.00061 6.80811C8.65849 6.80841 9.19202 7.34254 9.19202 8.00049C9.19184 8.65829 8.65838 9.19159 8.00061 9.19189C7.34258 9.19189 6.8084 8.65848 6.80823 8.00049C6.80823 7.34235 7.34247 6.80811 8.00061 6.80811Z" fill="currentColor" />
      <path d="M12.6666 6.80811C13.3246 6.80828 13.858 7.34246 13.858 8.00049C13.8579 8.65837 13.3245 9.19172 12.6666 9.19189C12.0088 9.1917 11.4744 8.65836 11.4742 8.00049C11.4742 7.34247 12.0087 6.8083 12.6666 6.80811Z" fill="currentColor" />
    </svg>
  );
}

function ArchiveCloudSvg({ ariaLabel, className }: { ariaLabel: string; className?: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" role="img" aria-label={ariaLabel} className={className}>
      <path d="M0.808105 8.66699C0.808105 6.82089 2.10457 5.27853 3.83643 4.89844C4.52497 3.27937 6.12852 2.1416 8.00049 2.1416C10.3351 2.14177 12.2547 3.91029 12.4976 6.18066C14.0242 6.41972 15.1919 7.74044 15.1919 9.33398C15.1917 11.0964 13.7629 12.5252 12.0005 12.5254H4.6665C2.53575 12.5252 0.808105 10.7978 0.808105 8.66699ZM1.85889 8.66699C1.85889 10.2179 3.11565 11.4754 4.6665 11.4756H12.0005C13.183 11.4754 14.1419 10.5165 14.1421 9.33398C14.1421 8.19633 13.2542 7.26537 12.1343 7.19629C11.7804 7.17434 11.4872 6.88876 11.4722 6.52148C11.3961 4.67009 9.87078 3.19255 8.00049 3.19238C6.51003 3.19238 5.23698 4.13104 4.74365 5.45117C4.65518 5.6874 4.44719 5.85562 4.20166 5.89648C2.87209 6.11777 1.85889 7.27473 1.85889 8.66699Z" fill="currentColor" />
    </svg>
  );
}

function ArchiveSpinnerSvg({ className }: { className?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path opacity="0.3" d="M18 12C18 8.68629 15.3137 6 12 6C8.68629 6 6 8.68629 6 12C6 15.3137 8.68629 18 12 18C15.3137 18 18 15.3137 18 12ZM20 12C20 16.4183 16.4183 20 12 20C7.58172 20 4 16.4183 4 12C4 7.58172 7.58172 4 12 4C16.4183 4 20 7.58172 20 12Z" fill="currentColor" />
      <path d="M12 4C16.4183 4 20 7.58172 20 12C20 16.4183 16.4183 20 12 20C7.58172 20 4 16.4183 4 12H6C6 15.3137 8.68629 18 12 18C15.3137 18 18 15.3137 18 12C18 8.68629 15.3137 6 12 6V4Z" fill="currentColor" />
    </svg>
  );
}

function ArchiveSearchSvg({ className }: { className?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path fillRule="evenodd" clipRule="evenodd" d="M7.33057 1.98535C10.2484 1.98535 12.6136 4.3508 12.6138 7.26855C12.6138 8.58031 12.1346 9.77942 11.3433 10.7031L13.9897 13.3496C14.1655 13.5253 14.1655 13.8106 13.9897 13.9863C13.814 14.1621 13.5288 14.1621 13.353 13.9863L10.7017 11.335C9.78678 12.0942 8.61243 12.5518 7.33057 12.5518C4.41281 12.5516 2.04736 10.1864 2.04736 7.26855C2.04754 4.35091 4.41292 1.98553 7.33057 1.98535ZM7.33057 2.88574C4.90998 2.88592 2.94793 4.84796 2.94775 7.26855C2.94775 9.68929 4.90987 11.6522 7.33057 11.6523C9.75141 11.6523 11.7144 9.6894 11.7144 7.26855C11.7142 4.84786 9.75131 2.88574 7.33057 2.88574Z" fill="currentColor" />
    </svg>
  );
}

function ArchiveClearSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path fillRule="evenodd" clipRule="evenodd" d="M8 1.25C11.7279 1.25 14.75 4.27208 14.75 8C14.75 11.7279 11.7279 14.75 8 14.75C4.27208 14.75 1.25 11.7279 1.25 8C1.25 4.27208 4.27208 1.25 8 1.25ZM10.5332 5.46582C10.2403 5.17333 9.76544 5.17317 9.47266 5.46582L8 6.93848L6.52734 5.46582C6.23456 5.17317 5.75968 5.17333 5.4668 5.46582C5.1739 5.75871 5.1739 6.23445 5.4668 6.52734L6.93848 7.99902L5.46582 9.47363C5.17319 9.76655 5.17302 10.2414 5.46582 10.5342C5.75864 10.8269 6.23349 10.8268 6.52637 10.5342L8 9.06055L9.47363 10.5342C9.76651 10.8268 10.2414 10.8269 10.5342 10.5342C10.827 10.2414 10.8268 9.76655 10.5342 9.47363L9.06055 7.99902L10.5332 6.52734C10.8261 6.23445 10.8261 5.75871 10.5332 5.46582Z" fill="currentColor" />
    </svg>
  );
}

export interface ArchiveViewProps {
  refreshToken?: number | string | null;
  surface?: "global" | "settings";
  cloudArchive?: ArchivedCloudTasksState;
  conversationArchive?: ArchivedConversationsState;
  durableArchive?: ArchivedDurableChatsState;
  workspaces?: WorkspaceRootItem[];
  projectMembership?: SidebarProjectMembership;
  workspaceHints?: Record<string, string>;
  onSelectThread: (threadId: string) => void;
  onUnarchive: (thread: ThreadSummary) => Promise<void> | void;
  onDurableRestored?: () => void;
  onOpenDurableChat?: (chat: CloudRecentChat) => void;
  onDelete: (thread: ThreadSummary) => Promise<ArchiveDeleteResult>;
  onDeleteAll: () => Promise<ArchiveDeleteResult>;
  onDeleteProject?: (threadIds: string[]) => Promise<ArchiveDeleteResult>;
  onShowToast?: (message: string, type?: "info" | "success" | "error", action?: { label: string; onClick: () => void }) => void;
}

type ArchiveSource = ArchiveCloudSource | "durable";
type ArchiveReader = ArchivedCloudTasksState | ArchivedConversationsState | ArchivedDurableChatsState;

interface ArchivedThread extends ThreadSummary {
  archiveSource?: ArchiveSource;
  path?: string | null;
  durableChat?: CloudRecentChat;
  gizmoId?: string | null;
  environmentLabel?: string | null;
  displayTime?: number | string | null;
  cwd?: string | null;
  updatedAt?: number;
  createdAt?: number;
}

interface ArchiveProjectDeleteTarget {
  projectId: string;
  label: string;
  threadIds: string[];
}

const localArchiveIds = (threads: ArchivedThread[]) => [...new Set(threads.filter(thread => !thread.archiveSource).map(thread => thread.id))];

function formatRelative(seconds?: number): string {
  if (!seconds) return "—";
  const ms = seconds > 1e12 ? seconds : seconds * 1000;
  const diff = Date.now() - ms;
  if (diff < 60_000) return "刚刚";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  if (diff < 30 * 86_400_000) return `${Math.floor(diff / 86_400_000)} 天前`;
  return new Date(ms).toLocaleDateString();
}

type ArchiveSortKey = "updated" | "created" | "alphabetical";
type ArchiveKindFilter = "all" | "local" | "cloud";
const EMPTY_MEMBERSHIP: SidebarProjectMembership = { threadProjectAssignments: {}, projectlessThreadIds: [], workspaceProjectAssignments: {} };
const EMPTY_WORKSPACES: WorkspaceRootItem[] = [];
const EMPTY_HINTS: Record<string, string> = {};
const archiveTitle = (thread: ArchivedThread) => thread.name?.trim() || thread.preview?.trim() || "无标题聊天";
const archiveTime = (value?: number, fallback?: number) => Number.isFinite(value) ? value! : Number.isFinite(fallback) ? fallback! : 0;
const archivePath = (value?: string | null) => (value || "").replace(/\\/g, "/").replace(/\/+$/, "");
const archiveRepo = (value?: string | null) => archivePath(value).split("/").at(-1)?.split(/\s+/).slice(0, 3).join(" ") || "";

function prepareArchiveRestoreFocus(view: HTMLDivElement | null, button?: HTMLButtonElement) {
  if (!view || !button) return;
  const doc = button.ownerDocument;
  if (doc.activeElement !== button) return;
  const buttons = Array.from(view.querySelectorAll<HTMLButtonElement>("[data-archived-chat-unarchive]"));
  const index = buttons.indexOf(button);
  if (index < 0) return;
  const neighbors = [...buttons.slice(index + 1), ...buttons.slice(0, index).reverse()];
  const focusWatch = new AbortController();
  doc.addEventListener("focusin", event => {
    if (event.target !== button) focusWatch.abort();
  }, { signal: focusWatch.signal });
  return (restored: boolean, scopeCurrent: () => boolean) => {
    const moved = focusWatch.signal.aborted;
    focusWatch.abort();
    if (moved) return;
    doc.defaultView?.requestAnimationFrame(() => {
      if (!view.isConnected || !scopeCurrent() || (doc.activeElement !== doc.body && doc.activeElement !== button)) return;
      const target = (restored ? neighbors : [button]).find(candidate => candidate.isConnected && !candidate.disabled)
        ?? view.querySelector<HTMLInputElement>("input.archive-search")
        ?? view.querySelector<HTMLButtonElement>("button.archive-refresh:not(:disabled)")
        ?? view;
      target.focus({ preventScroll: true });
    });
  };
}

// Official archive identity uses EY/Pa; display paths keep their original case.
function archiveProjectPath(value?: string | null): string {
  let path = value || "";
  if (/^\\\\\?\\(?:UNC\\|[a-z]:[\\/])/i.test(path)) path = path.slice(4).replace(/^UNC\\/i, "\\\\");
  path = path.replace(/\\/g, "/").toLowerCase();
  const wsl = path.match(/^\/\/(?:wsl\$|wsl\.localhost)\/[^/]+(?:\/(.*))?$/);
  if (wsl) return `/${wsl[1] || ""}`.replace(/\/+$/, "");
  const drive = path.match(/^\/?([a-z]):(?:\/(.*))?$/);
  if (drive) path = `/mnt/${drive[1]}${drive[2] ? `/${drive[2]}` : ""}`;
  return path.replace(/\/+$/, "");
}

interface CloudRecovery {
  source: ArchiveSource; id: string; identity: ServiceIdentity; title: string; token: object; kind?: "unarchive" | "delete";
  status: "pending" | "accepted" | "unknown" | "failed"; detail?: string; readAfterVersion?: number;
}
const sameArchiveIdentity = (a?: ServiceIdentity | null, b?: ServiceIdentity | null) => Boolean(a && b
  && a.accountId === b.accountId && a.userId === b.userId && a.generation === b.generation);

function ArchiveFilterMenu({ kindFilter, sortKey, onKindFilterChange, onSortKeyChange }: {
  kindFilter: ArchiveKindFilter; sortKey: ArchiveSortKey;
  onKindFilterChange: (value: ArchiveKindFilter) => void; onSortKeyChange: (value: ArchiveSortKey) => void;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0, maxHeight: 320 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const initialFocus = useRef(0);
  const close = () => { setOpen(false); triggerRef.current?.focus(); };
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      if (rect.bottom < 0 || rect.top > window.innerHeight) { setOpen(false); return; }
      const width = menuRef.current?.offsetWidth || 220, height = menuRef.current?.offsetHeight || 320;
      const below = window.innerHeight - rect.bottom - 12, above = rect.top - 12;
      const upward = below < height && above > below, maxHeight = Math.max(32, Math.min(320, upward ? above : below));
      setPosition({ left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
        top: upward ? Math.max(8, rect.top - Math.min(height, maxHeight) - 4) : rect.bottom + 4, maxHeight });
    };
    const outside = (event: PointerEvent) => {
      if (!triggerRef.current?.contains(event.target as Node) && !menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    update();
    menuRef.current?.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]")[initialFocus.current]?.focus();
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => { document.removeEventListener("pointerdown", outside); window.removeEventListener("resize", update); window.removeEventListener("scroll", update, true); };
  }, [open]);
  const kinds: { value: ArchiveKindFilter; label: string }[] = [{ value: "all", label: "全部聊天" }, { value: "local", label: "本地" }, { value: "cloud", label: "云端" }];
  const sorts: { value: ArchiveSortKey; label: string }[] = [{ value: "updated", label: "更新时间" }, { value: "created", label: "创建时间" }, { value: "alphabetical", label: "字母顺序" }];
  const blur = (event: React.FocusEvent<HTMLElement>) => {
    if (!triggerRef.current?.contains(event.relatedTarget) && !menuRef.current?.contains(event.relatedTarget)) setOpen(false);
  };
  return <div className="general-preference-select archive-kind-filter" onBlur={blur}>
    <button type="button" ref={triggerRef} className="general-preference-trigger" aria-label="筛选已归档聊天"
      aria-haspopup="menu" aria-expanded={open} aria-controls={open ? "archive-kind-menu" : undefined}
      onClick={() => { if (open) close(); else { initialFocus.current = kinds.findIndex(item => item.value === kindFilter); setOpen(true); } }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); initialFocus.current = event.key === "ArrowUp" ? 5 : 0; setOpen(true); }
      }}><ArchiveFilterSvg /><span>{kinds.find(item => item.value === kindFilter)?.label}</span><ArchiveChevronDownSvg /></button>
    {open && createPortal(<div id="archive-kind-menu" role="menu" aria-label="筛选已归档聊天" ref={menuRef}
      className="general-preference-menu archive-filter-menu" style={position} onBlur={blur}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        if (event.key === "Tab") { close(); return; }
        if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); return; }
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]") || []);
        const index = items.indexOf(event.target as HTMLButtonElement);
        items[event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
      }}>
      <div role="group" aria-label="类型"><div className="archive-menu-label">类型</div>
        {kinds.map(item => <button key={item.value} type="button" role="menuitemradio" tabIndex={-1} aria-checked={kindFilter === item.value}
          onClick={() => { close(); onKindFilterChange(item.value); }}><span>{item.label}</span>{kindFilter === item.value && <ArchiveCheckSvg />}</button>)}
      </div><div role="separator" className="archive-menu-separator" />
      <div role="group" aria-label="排序方式"><div className="archive-menu-label">排序方式</div>
        {sorts.map(item => <button key={item.value} type="button" role="menuitemradio" tabIndex={-1} aria-checked={sortKey === item.value}
          onClick={() => { close(); onSortKeyChange(item.value); }}><span>{item.label}</span>{sortKey === item.value && <ArchiveCheckSvg />}</button>)}
      </div>
    </div>, document.body)}
  </div>;
}

function ArchiveDeleteDialog({ all, project, onDecision, fallbackRef }: {
  all: boolean;
  project?: ArchiveProjectDeleteTarget;
  onDecision: (confirmed: boolean) => void;
  fallbackRef: React.RefObject<HTMLDivElement | null>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const decidedRef = useRef(false);
  const confirmedRef = useRef(false);
  const composingRef = useRef(false);
  const decide = (confirmed: boolean) => {
    if (decidedRef.current) return;
    decidedRef.current = true;
    confirmedRef.current = confirmed;
    onDecision(confirmed);
  };
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    dialog?.showModal();
    cancelRef.current?.focus();
    return () => {
      dialog?.close();
      if (!confirmedRef.current && previous?.isConnected && !previous.matches(":disabled, [inert]")) previous.focus({ preventScroll: true });
      else fallbackRef.current?.focus({ preventScroll: true });
    };
  }, [fallbackRef]);
  return <dialog ref={dialogRef} className="rename-thread-dialog archive-delete-dialog"
    aria-labelledby="archive-delete-title" aria-describedby="archive-delete-description"
    onCancel={event => { event.preventDefault(); if (!composingRef.current) decide(false); }}
    onMouseDown={event => {
      if (event.target !== event.currentTarget || composingRef.current) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) decide(false);
    }}
    onCompositionStart={() => { composingRef.current = true; }}
    onCompositionEnd={() => { composingRef.current = false; }}
    onKeyDown={event => {
      event.stopPropagation();
      if (event.key === "Tab") {
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
        const first = controls[0], last = controls.at(-1), active = event.currentTarget.ownerDocument.activeElement;
        if (!first) event.preventDefault();
        else if (event.shiftKey && (active === first || active === event.currentTarget)) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && (active === last || active === event.currentTarget)) { event.preventDefault(); first.focus(); }
      }
      if ((composingRef.current || event.nativeEvent.isComposing || event.keyCode === 229)
        && (event.key === "Enter" || event.key === "Escape")) event.preventDefault();
    }}>
    <form onSubmit={event => { event.preventDefault(); if (!composingRef.current) decide(true); }}>
      <header>
        <h2 id="archive-delete-title">{project ? `要删除 ${project.threadIds.length} 个本地聊天吗？` : all ? "删除所有已归档本地聊天？" : "删除已归档的聊天？"}</h2>
        <p id="archive-delete-description">{project ? `此操作将永久删除所选电脑上此项目中的 ${project.threadIds.length} 个已归档的本地聊天及其附带的所有侧边聊天` : all ? "此操作会永久删除所选电脑上所有本地已归档的聊天及其关联的所有侧边聊天。" : "此操作将永久删除该已归档聊天及其关联的侧边聊天"}</p>
      </header>
      <footer>
        <button ref={cancelRef} type="button" onClick={() => decide(false)}>取消</button>
        <button type="submit" className="archive-delete-confirm">删除</button>
      </footer>
    </form>
  </dialog>;
}

interface CloudDeleteTarget {
  thread: ArchivedThread; reader: ArchivedCloudTasksState | ArchivedConversationsState;
  identity: ServiceIdentity; dialogToken: object;
}

function CloudArchiveDeleteDialog({ title, busy, blocked, unknown, onConfirm, onCancel, onRefresh, fallbackRef }: {
  title: string; busy: boolean; blocked: boolean; unknown: boolean; onConfirm: () => Promise<void>;
  onCancel: () => void; onRefresh: () => void; fallbackRef: React.RefObject<HTMLDivElement | null>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null), cancelRef = useRef<HTMLButtonElement>(null);
  const composing = useRef(false), submitting = useRef(false);
  const dismiss = () => { if (!busy && !submitting.current && !composing.current) onCancel(); };
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.showModal(); cancelRef.current?.focus();
    return () => {
      dialogRef.current?.close();
      if (previous?.isConnected && !previous.matches(":disabled, [inert]")) previous.focus({ preventScroll: true });
      else fallbackRef.current?.focus({ preventScroll: true });
    };
  }, [fallbackRef]);
  useEffect(() => { if (busy) dialogRef.current?.focus({ preventScroll: true }); }, [busy]);
  return <dialog ref={dialogRef} className="rename-thread-dialog cloud-archive-delete-dialog"
    aria-labelledby="cloud-archive-delete-title" aria-describedby="cloud-archive-delete-description" aria-busy={busy}
    onCancel={event => { event.preventDefault(); dismiss(); }}
    onMouseDown={event => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
    }}
    onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
    onKeyDown={event => {
      event.stopPropagation();
      if (event.key === "Tab") {
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
        const first = controls[0], last = controls.at(-1), active = event.currentTarget.ownerDocument.activeElement;
        if (!first) event.preventDefault();
        else if (event.shiftKey && (active === first || active === event.currentTarget)) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && (active === last || active === event.currentTarget)) { event.preventDefault(); first.focus(); }
      }
      if ((composing.current || event.nativeEvent.isComposing || event.keyCode === 229) && (event.key === "Enter" || event.key === "Escape")) event.preventDefault();
    }}>
    <form onSubmit={async event => {
      event.preventDefault();
      if (busy || blocked || composing.current || submitting.current) return;
      submitting.current = true;
      try { await onConfirm(); } finally { submitting.current = false; }
    }}>
      <header><h2 id="cloud-archive-delete-title">删除聊天？</h2><p id="cloud-archive-delete-description">这将永久删除“{title}”。此操作无法撤销。</p></header>
      {unknown && <p role="status">删除结果尚未确认，请刷新查看。 <button type="button" onClick={onRefresh}>刷新列表</button></p>}
      <footer><button ref={cancelRef} type="button" disabled={busy} onClick={dismiss}>取消</button>
        <button type="submit" className="archive-action danger archive-recovery-button" disabled={busy || blocked} aria-busy={busy}>
          {busy && <ArchiveSpinnerSvg className="archive-recovery-spinner" />}删除聊天
        </button></footer>
    </form>
  </dialog>;
}

export const ArchiveView: React.FC<ArchiveViewProps> = ({
  refreshToken,
  surface = "global",
  cloudArchive,
  conversationArchive,
  durableArchive,
  workspaces = EMPTY_WORKSPACES,
  projectMembership = EMPTY_MEMBERSHIP,
  workspaceHints = EMPTY_HINTS,
  onSelectThread,
  onUnarchive,
  onDurableRestored,
  onOpenDurableChat,
  onDelete,
  onDeleteAll,
  onDeleteProject,
  onShowToast,
}) => {
  const [cloudDeleteTarget, setCloudDeleteTarget] = useState<CloudDeleteTarget | null>(null);
  const cloudDeleteTargetRef = useRef(cloudDeleteTarget);
  cloudDeleteTargetRef.current = cloudDeleteTarget;
  const [cloudRecoveries, setCloudRecoveries] = useState<Record<string, CloudRecovery>>({});
  const cloudOperationsRef = useRef(new Map<string, { controller: AbortController; identity: ServiceIdentity; sent: boolean; token: object; result: CloudRecovery["status"] }>());
  const cloudReadersRef = useRef({ cloudArchive, conversationArchive, durableArchive, surface });
  cloudReadersRef.current = { cloudArchive, conversationArchive, durableArchive, surface };
  const [kindFilter, setKindFilter] = useState<ArchiveKindFilter>("all");
  const [sortKey, setSortKey] = useState<ArchiveSortKey>("updated");
  const [projectFilter, setProjectFilter] = useState("all");
  const [threads, setThreads] = useState<ArchivedThread[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState<string>("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [restoredThread, setRestoredThread] = useState<ArchivedThread | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ArchivedThread | ArchiveProjectDeleteTarget | "all" | null>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const settingsSearchRef = useRef<HTMLInputElement>(null);
  const globalSearchRef = useRef<HTMLInputElement>(null);
  const requestSeqRef = useRef(0);
  const mountedRef = useRef(true);
  const mutationPendingRef = useRef(false);

  const load = useCallback(async (afterMutation = false, deletionExecuted = false) => {
    if (mutationPendingRef.current && !afterMutation) return false;
    const seq = ++requestSeqRef.current;
    const isCurrent = () => mountedRef.current && seq === requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const list: ArchivedThread[] = [];
      const cursors = new Set<string>();
      let cursor: string | null = null;
      do {
        const res: { data: ArchivedThread[]; nextCursor?: string | null } = await callAppServer("thread/list", {
          archived: true, limit: 100, sortKey: "updated_at", sortDirection: "desc", cursor, useStateDbOnly: true,
        });
        if (!isCurrent()) return;
        if (!Array.isArray(res?.data)) throw new Error("归档列表响应无效");
        list.push(...res.data);
        cursor = res.nextCursor ?? null;
        if (cursor !== null && cursors.has(cursor)) throw new Error("归档列表返回重复分页游标");
        if (cursor !== null) cursors.add(cursor);
      } while (cursor !== null);
      setThreads(list);
      return true;
    } catch (e: any) {
      if (!isCurrent()) return;
      setError(`${deletionExecuted ? "删除已执行，刷新失败：" : ""}${e?.message || e}`);
      return false;
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; ++requestSeqRef.current; for (const operation of cloudOperationsRef.current.values()) operation.controller.abort(); cloudOperationsRef.current.clear(); };
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  const cloudReader = (source: ArchiveSource): ArchiveReader | undefined => source === "cloud-task"
    ? cloudReadersRef.current.cloudArchive : source === "durable" ? cloudReadersRef.current.durableArchive : cloudReadersRef.current.conversationArchive;
  useEffect(() => {
    for (const [key, operation] of cloudOperationsRef.current) {
      const source = key.startsWith("cloud-task:") ? "cloud-task" : key.startsWith("durable:") ? "durable" : "chatgpt-conversation";
      const reader = cloudReader(source);
      if (surface !== "settings" || !reader?.isCurrentIdentity?.(operation.identity)) operation.controller.abort();
      if (surface !== "settings" || !sameArchiveIdentity(reader?.identity, operation.identity)) cloudOperationsRef.current.delete(key);
    }
    setCloudDeleteTarget(current => current && (surface !== "settings" || !current.reader.isCurrentIdentity?.(current.identity)
      || !sameArchiveIdentity(cloudReader(current.thread.archiveSource!)?.identity, current.identity)) ? null : current);
    const freshRead = (recovery: CloudRecovery) => {
      const reader = cloudReader(recovery.source);
      return recovery.readAfterVersion !== undefined && reader?.status === "ready" && reader.readVersion > recovery.readAfterVersion
        && reader.isCurrentIdentity?.(recovery.identity) && !("httpEmptyStatus" in reader && reader.httpEmptyStatus !== null);
    };
    const refreshedArchived = new Set(Object.entries(cloudRecoveries).filter(([, recovery]) => recovery.status === "unknown" && freshRead(recovery)
      && cloudReader(recovery.source)?.items.some(item => item.id === recovery.id)).map(([key]) => key));
    for (const key of refreshedArchived) if (cloudOperationsRef.current.get(key)?.result === "unknown" && cloudOperationsRef.current.get(key)?.token === cloudRecoveries[key]?.token) cloudOperationsRef.current.delete(key);
    setCloudRecoveries(current => {
      let changed = false;
      const entries = Object.entries(current).flatMap(([key, recovery]) => {
        if (surface !== "settings" || !sameArchiveIdentity(cloudReader(recovery.source)?.identity, recovery.identity)
          || refreshedArchived.has(key) && recovery === cloudRecoveries[key]) { changed = true; return []; }
        if (recovery.status === "accepted" && recovery.detail && freshRead(recovery)) {
          changed = true; return [[key, { ...recovery, detail: undefined, readAfterVersion: undefined }] as const];
        }
        return [[key, recovery] as const];
      });
      return changed ? Object.fromEntries(entries) : current;
    });
  }, [cloudArchive, conversationArchive, durableArchive, surface, cloudRecoveries]);

  const recoverCloud = async (thread: ArchivedThread, renderedReader?: ArchiveReader, trigger?: HTMLButtonElement) => {
    const source = thread.archiveSource;
    if (!source || surface !== "settings" || cloudReadersRef.current.surface !== "settings") return;
    const durableChat = thread.durableChat;
    if (source === "durable" && (!durableChat || !sameArchiveIdentity(renderedReader?.identity, durableChat.session.identity))) return;
    const key = `${source}:${thread.id}`, reader = cloudReader(source), identity = renderedReader?.identity;
    if (!identity || !renderedReader?.canUnarchive?.(thread.id, identity) || !sameArchiveIdentity(reader?.identity, identity) || reader?.status !== "ready" || typeof reader.canUnarchive !== "function" || !reader.canUnarchive(thread.id, identity)
      || cloudOperationsRef.current.has(key) || ["pending", "unknown", "accepted"].includes(cloudRecoveries[key]?.status)) return;
    const restoreFocus = prepareArchiveRestoreFocus(viewRef.current, trigger);
    const operation = { controller: new AbortController(), identity, sent: false, token: {}, result: "pending" as CloudRecovery["status"] };
    cloudOperationsRef.current.set(key, operation);
    const base = { source, id: thread.id, identity, title: archiveTitle(thread), token: operation.token, kind: "unarchive" as const };
    setCloudRecoveries(current => ({ ...current, [key]: { ...base, status: "pending" } }));
    const active = () => mountedRef.current && cloudReadersRef.current.surface === "settings" && cloudOperationsRef.current.get(key) === operation
      && !operation.controller.signal.aborted && Boolean(cloudReader(source)?.isCurrentIdentity?.(identity))
      && (operation.sent || Boolean(cloudReader(source)?.canUnarchive?.(thread.id, identity)));
    const updateRecovery = (recovery: CloudRecovery) => setCloudRecoveries(current => current[key]?.token === operation.token ? { ...current, [key]: recovery } : current);
    let accepted = false, changed = false, refreshed = false;
    try {
      const before = await accountRead();
      if (!active()) return;
      if (before.account?.type !== "chatgpt" || before.workspaceRouting?.chatgptAccountId && before.workspaceRouting.chatgptAccountId !== identity.accountId
        || !sameArchiveIdentity(await serviceIdentity(operation.controller.signal), identity)) throw Object.assign(Error("Account changed before write"), { code: "account_changed" });
      if (!active()) return;
      operation.sent = true;
      if (source === "durable") await applyCloudRecentAction(durableChat!, { kind: "unarchive" }, operation.controller.signal);
      else await unarchiveCloudItem(source, thread.id, identity, operation.controller.signal);
      accepted = true;
      if (!active()) return;
      const after = await accountRead();
      if (!active()) return;
      if (JSON.stringify(before) !== JSON.stringify(after) || !sameArchiveIdentity(await serviceIdentity(operation.controller.signal), identity)) {
        changed = true; if (cloudOperationsRef.current.get(key) === operation && cloudReader(source)?.isCurrentIdentity?.(identity)) { cloudReader(source)?.reload(); refreshed = true; } return;
      }
      if (!active() || !cloudReader(source)?.forgetAccepted(thread.id, identity)) return;
      operation.result = "accepted";
      updateRecovery({ ...base, status: "accepted" });
      if (durableChat && onOpenDurableChat) onShowToast?.("聊天已取消归档", "info", {
        label: "查看", onClick: () => {
          if (mountedRef.current && cloudReader("durable")?.isCurrentIdentity(identity)) onOpenDurableChat(durableChat);
        },
      });
      else onShowToast?.("聊天已取消归档", "info");
      if (source === "durable") onDurableRestored?.();
      if (source !== "cloud-task") cloudReader(source)?.reload();
    } catch (cause) {
      if (cloudOperationsRef.current.get(key) !== operation || !mountedRef.current || !sameArchiveIdentity(cloudReader(source)?.identity, identity) || !cloudReader(source)?.isCurrentIdentity?.(identity) || cloudReadersRef.current.surface !== "settings") return;
      const code = (cause as { code?: string })?.code;
      const detail = typeof (cause as { message?: unknown })?.message === "string" ? (cause as { message: string }).message : String(cause);
      const unknown = code === "archive_write_unknown" || operation.sent && (source === "durable" || operation.controller.signal.aborted);
      operation.result = accepted ? "accepted" : unknown ? "unknown" : "failed";
      updateRecovery({ ...base, status: operation.result, detail, readAfterVersion: accepted ? cloudReader(source)?.readVersion : undefined });
      if (accepted) { onShowToast?.("聊天已取消归档", "info"); if (source !== "cloud-task") cloudReader(source)?.reload(); }
      else onShowToast?.(unknown ? "取消归档结果尚未确认，请刷新查看。" : "无法取消归档聊天", "error");
      if (!accepted && (code === "account_changed" || code === "archive_identity_changed" || code === "invalid_auth" || code?.startsWith("auth_"))) { cloudReader(source)?.reload(); refreshed = true; }
    } finally {
      const ownsOperation = cloudOperationsRef.current.get(key) === operation;
      const sameContext = ownsOperation && mountedRef.current && cloudReadersRef.current.surface === "settings" && Boolean(cloudReader(source)?.isCurrentIdentity?.(identity));
      if (!changed && sameContext && operation.result === "pending" && operation.sent) {
        operation.result = accepted ? "accepted" : "unknown";
        updateRecovery({ ...base, status: operation.result, detail: "列表读取状态已变化，请刷新查看。" });
      }
      if (cloudOperationsRef.current.get(key) === operation && (changed || !sameContext || !["accepted", "unknown"].includes(operation.result))) cloudOperationsRef.current.delete(key);
      if (mountedRef.current) setCloudRecoveries(current => {
        if (current[key]?.token !== operation.token) return current;
        if (changed || current[key]?.status === "pending" && operation.result === "pending") { const next = { ...current }; delete next[key]; return next; }
        return current;
      });
      if (ownsOperation && !refreshed && source === "cloud-task" && operation.sent && !changed && mountedRef.current && cloudReader(source)?.isCurrentIdentity?.(identity)) cloudReader(source)?.reload();
      restoreFocus?.(operation.result === "accepted", () => sameContext && !changed && mountedRef.current
        && cloudReadersRef.current.surface === "settings" && Boolean(cloudReader(source)?.isCurrentIdentity?.(identity)));
    }
  };

  const closeCloudDelete = (target: CloudDeleteTarget) => {
    if (cloudDeleteTargetRef.current?.dialogToken === target.dialogToken) cloudDeleteTargetRef.current = null;
    setCloudDeleteTarget(current => current?.dialogToken === target.dialogToken ? null : current);
  };
  const requestCloudDelete = (thread: ArchivedThread, renderedReader?: ArchivedCloudTasksState | ArchivedConversationsState) => {
    const source = thread.archiveSource, identity = renderedReader?.identity;
    if (!source || source === "durable" || !identity || surface !== "settings" || cloudReadersRef.current.surface !== "settings" || cloudOperationsRef.current.has(`${source}:${thread.id}`)
      || !renderedReader?.canUnarchive?.(thread.id, identity) || !cloudReader(source)?.canUnarchive?.(thread.id, identity)) return;
    const target = { thread, reader: renderedReader, identity, dialogToken: {} };
    cloudDeleteTargetRef.current = target; setCloudDeleteTarget(target);
  };
  const deleteCloud = async (target: CloudDeleteTarget, retry = false) => {
    const { thread, reader: renderedReader, identity } = target, source = thread.archiveSource!;
    if (source === "durable") return;
    const key = `${source}:${thread.id}`;
    if ((retry ? cloudDeleteTargetRef.current !== null : cloudDeleteTargetRef.current?.dialogToken !== target.dialogToken)
      || surface !== "settings" || cloudReadersRef.current.surface !== "settings" || cloudOperationsRef.current.has(key)
      || !renderedReader.canUnarchive?.(thread.id, identity) || !sameArchiveIdentity(cloudReader(source)?.identity, identity)
      || !cloudReader(source)?.canUnarchive?.(thread.id, identity)) return;
    const operation = { controller: new AbortController(), identity, sent: false, token: {}, result: "pending" as CloudRecovery["status"] };
    cloudOperationsRef.current.set(key, operation);
    const base: CloudRecovery = { source, id: thread.id, identity, title: archiveTitle(thread), token: operation.token, kind: "delete", status: "pending" };
    setCloudRecoveries(current => ({ ...current, [key]: base }));
    if (source === "cloud-task") closeCloudDelete(target);
    const currentOperation = () => mountedRef.current && cloudReadersRef.current.surface === "settings" && cloudOperationsRef.current.get(key) === operation
      && !operation.controller.signal.aborted && Boolean(cloudReader(source)?.isCurrentIdentity?.(identity));
    const update = (value: CloudRecovery) => setCloudRecoveries(current => current[key]?.token === operation.token ? { ...current, [key]: value } : current);
    let accepted = false;
    try {
      const before = await accountRead();
      if (!currentOperation()) return;
      if (before.account?.type !== "chatgpt" || before.workspaceRouting?.chatgptAccountId && before.workspaceRouting.chatgptAccountId !== identity.accountId
        || !sameArchiveIdentity(await serviceIdentity(operation.controller.signal), identity)) throw Object.assign(Error("Account changed before delete"), { code: "account_changed" });
      if (!currentOperation() || !cloudReader(source)?.canUnarchive?.(thread.id, identity)) return;
      operation.sent = true;
      await deleteCloudArchiveItem(source, thread.id, identity, operation.controller.signal);
      accepted = true;
      if (!currentOperation()) return;
      const after = await accountRead();
      if (!currentOperation()) return;
      if (JSON.stringify(before) !== JSON.stringify(after) || !sameArchiveIdentity(await serviceIdentity(operation.controller.signal), identity)) {
        operation.result = "accepted";
        update({ ...base, status: "accepted", detail: "读取失败", readAfterVersion: cloudReader(source)?.readVersion });
        closeCloudDelete(target); cloudReader(source)?.reload(); return;
      }
      if (!currentOperation() || !cloudReader(source)?.forgetAccepted(thread.id, identity)) return;
      operation.result = "accepted"; update({ ...base, status: "accepted" }); closeCloudDelete(target); cloudReader(source)?.reload();
    } catch (cause) {
      if (!currentOperation()) return;
      const code = (cause as { code?: string })?.code;
      const unknown = code === "archive_write_unknown" || operation.sent && operation.controller.signal.aborted;
      operation.result = accepted ? "accepted" : unknown ? "unknown" : "failed";
      update({ ...base, status: operation.result, detail: accepted ? "读取失败" : undefined,
        readAfterVersion: accepted ? cloudReader(source)?.readVersion : undefined });
      if (accepted) { closeCloudDelete(target); cloudReader(source)?.reload(); }
      else if (unknown) onShowToast?.("删除结果尚未确认，请刷新查看。", "error");
      else if (source === "cloud-task") onShowToast?.("无法删除聊天。请重试。", "error", { label: "Retry", onClick: () => { void deleteCloud(target, true); } });
      else onShowToast?.("无法删除已归档的聊天", "error");
      if (!accepted && (code === "account_changed" || code === "archive_identity_changed" || code === "invalid_auth" || code?.startsWith("auth_"))) cloudReader(source)?.reload();
    } finally {
      if (cloudOperationsRef.current.get(key) !== operation) return;
      const live = mountedRef.current && cloudReadersRef.current.surface === "settings" && cloudReader(source)?.isCurrentIdentity?.(identity);
      if (live && operation.result === "pending" && operation.sent) {
        operation.result = accepted ? "accepted" : "unknown";
        update({ ...base, status: operation.result, detail: accepted ? "列表读取状态已变化" : undefined });
      }
      if (!live || !["accepted", "unknown"].includes(operation.result)) cloudOperationsRef.current.delete(key);
      if (mountedRef.current) setCloudRecoveries(current => current[key]?.token === operation.token && current[key].status === "pending" && operation.result === "pending"
        ? Object.fromEntries(Object.entries(current).filter(([entry]) => entry !== key)) : current);
    }
  };

  const refreshCloudSource = (source: ArchiveSource, retryListeners = false) => {
    const reader = cloudReader(source);
    if (!reader) return;
    const version = reader.readVersion;
    if (typeof version === "number") setCloudRecoveries(current => Object.fromEntries(Object.entries(current).map(([key, recovery]) => [key,
      recovery.source === source && ["unknown", "accepted"].includes(recovery.status) && sameArchiveIdentity(reader.identity, recovery.identity)
        ? { ...recovery, readAfterVersion: version } : recovery])));
    if (retryListeners) reader.retryListeners(); else reader.reload();
  };

  const mutate = useCallback(
    async (thread: ArchivedThread | null, action: "restore" | "delete", projectIds?: string[]) => {
      if (mutationPendingRef.current) return false;
      mutationPendingRef.current = true;
      ++requestSeqRef.current;
      setLoading(false);
      setBusyId(thread?.id ?? "all");
      let restored = false;
      try {
        if (action === "restore" && thread) {
          await onUnarchive(thread);
          if (!mountedRef.current) return false;
          restored = true;
          setThreads(current => current.filter(item => item.id !== thread.id));
          setRestoredThread(thread);
          onShowToast?.("聊天已取消归档", "success");
          await load(true);
        } else {
          const result = projectIds ? await onDeleteProject!(projectIds) : thread ? await onDelete(thread) : await onDeleteAll();
          if (!mountedRef.current) return false;
          const deleted = new Set(result.deletedThreadIds);
          setThreads(current => current.filter(item => !deleted.has(item.id)));
          if (restoredThread && deleted.has(restoredThread.id)) setRestoredThread(null);
          if (result.error) onShowToast?.(`${deleted.size ? `已永久删除 ${deleted.size} 个归档聊天；` : ""}删除失败：${result.error}`, "error");
          else onShowToast?.(deleted.size ? `已永久删除 ${deleted.size} 个归档聊天` : "没有删除聊天，归档状态可能已更改", deleted.size ? "success" : "info");
          const refreshed = await load(true, deleted.size > 0);
          if (mountedRef.current && !refreshed && deleted.size > 0) onShowToast?.("删除已执行，刷新失败，请重试刷新列表", "error");
        }
      } catch (e: any) {
        if (mountedRef.current) {
          onShowToast?.(`${action === "restore" ? "恢复失败" : "删除结果未确认"}：${e?.message || e}`, "error");
          if (action === "delete") await load(true);
        }
      } finally {
        mutationPendingRef.current = false;
        if (mountedRef.current) setBusyId(null);
      }
      return restored;
    },
    [onUnarchive, onDelete, onDeleteAll, onDeleteProject, onShowToast, load, restoredThread]
  );

  const handleUnarchive = useCallback(
    async (thread: ArchivedThread) => mutate(thread, "restore"),
    [mutate]
  );

  const handleUnarchiveTrigger = async (thread: ArchivedThread, trigger?: HTMLButtonElement) => {
    const restoreFocus = prepareArchiveRestoreFocus(viewRef.current, trigger);
    const restored = await handleUnarchive(thread);
    restoreFocus?.(Boolean(restored), () => mountedRef.current);
  };

  const handleDelete = useCallback(
    (thread: ArchivedThread) => {
      if (mutationPendingRef.current || loading) return;
      setDeleteTarget(thread);
    },
    [loading]
  );

  const settings = surface === "settings";
  const searchQuery = search.trim().toLocaleLowerCase();
  const currentQuery = settings ? searchQuery.normalize("NFC") : searchQuery;
  const query = useDeferredValue(currentQuery);
  const visible = useMemo(() => threads.filter((thread) =>
    !query || (thread.name || thread.preview || thread.id).toLocaleLowerCase().includes(query)
  ), [threads, query]);

  const projects = useMemo(() => settings ? buildSidebarProjectGroups(workspaces, projectMembership) : [], [settings, workspaces, projectMembership]);
  const projectOptions = useMemo(() => [
    { value: "all", label: "所有项目" },
    ...projects.map(project => ({ value: `project:local::${project.id}`, label: project.label,
      title: projects.filter(item => item.label === project.label).length > 1 ? project.rootPaths.join("\n") : undefined })),
    { value: "special:none", label: "聊天" }, { value: "special:automations", label: "定时任务" },
  ], [projects]);
  const activeProjectFilter = projectOptions.some(option => option.value === projectFilter) ? projectFilter : "all";
  const { groups: settingsGroups, hasEntries } = useMemo(() => {
    if (!settings) return { groups: [], hasEntries: false };
    const cloudItems: ArchivedThread[] = cloudArchive?.identity
      && ["ready", "loading", "error"].includes(cloudArchive.status)
      ? cloudArchive.items.map(task => ({ id: task.id, name: task.title, createdAt: task.createdAt ?? undefined,
        updatedAt: task.updatedAt ?? undefined, archiveSource: "cloud-task", environmentLabel: task.environmentLabel, displayTime: task.displayTime })) : [];
    const conversations: ArchivedThread[] = conversationArchive?.identity
      && ["ready", "loading", "error"].includes(conversationArchive.status)
      ? conversationArchive.items.map(item => ({ id: item.id, name: item.title, createdAt: item.createdAt ?? undefined,
        updatedAt: item.updatedAt ?? undefined, archiveSource: "chatgpt-conversation", gizmoId: item.gizmoId, displayTime: item.displayTime })) : [];
    const durable: ArchivedThread[] = durableArchive?.identity
      ? durableArchive.items.map(chat => ({ id: chat.id, name: chat.title, createdAt: chat.createdAt, updatedAt: chat.updatedAt,
        displayTime: chat.updatedAt ?? chat.createdAt ?? null, archiveSource: "durable", durableChat: chat, environmentLabel: chat.session.binding.name })) : [];
    const allEntries = [...threads, ...cloudItems, ...conversations, ...durable];
    const hasEntries = allEntries.length > 0;
    if (activeProjectFilter === "special:automations") return { groups: [], hasEntries };
    const entries = allEntries.filter(thread => kindFilter === "all" || (kindFilter === "cloud") === Boolean(thread.archiveSource)).map(thread => {
      let project: typeof projects[number] | undefined;
      if (thread.archiveSource === "chatgpt-conversation") project = projects.find(item => item.entity?.id === thread.gizmoId);
      const hasWorkspaceOverride = !thread.archiveSource && Object.prototype.hasOwnProperty.call(projectMembership.workspaceProjectAssignments, thread.id);
      const workspaceOverride = projectMembership.workspaceProjectAssignments[thread.id];
      if (thread.archiveSource !== "chatgpt-conversation" && thread.archiveSource !== "durable" && !projectMembership.projectlessThreadIds.includes(thread.id) && !(hasWorkspaceOverride && workspaceOverride == null)) {
        const assignment = hasWorkspaceOverride ? workspaceOverride : projectMembership.threadProjectAssignments[thread.id];
        if (assignment?.projectKind === "local") project = projects.find(item => item.id === assignment.projectId || item.serverProjectId === assignment.projectId);
        if (!project && thread.archiveSource !== "cloud-task") for (const path of [workspaceHints[thread.id], thread.cwd]) {
          if (!path?.trim()) continue;
          const normalized = archiveProjectPath(path);
          const matches = projects.filter(item => item.rootPaths.some(root => archiveProjectPath(root) === normalized));
          if (matches.length === 1) { project = matches[0]; break; }
        }
      }
      return { thread, groupId: project ? `project:local::${project.id}` : "special:none", label: project?.label ?? "" };
    }).filter(({ thread, groupId, label }) => (activeProjectFilter === "all" || groupId === activeProjectFilter)
      && (!query || [archiveTitle(thread), label, archiveRepo(thread.cwd), thread.environmentLabel || "",
        thread.archiveSource ? "" : archiveRepo(thread.path)].some(value => value.toLocaleLowerCase().normalize("NFC").includes(query))));
    const groups = new Map<string, { id: string; label: string; threads: ArchivedThread[] }>();
    for (const entry of entries) {
      const id = activeProjectFilter === "all" ? entry.groupId : "all";
      if (!groups.has(id)) groups.set(id, { id, label: entry.label, threads: [] });
      groups.get(id)!.threads.push(entry.thread);
    }
    const time = (thread: ArchivedThread) => sortKey === "created" ? archiveTime(thread.createdAt, thread.updatedAt) : archiveTime(thread.updatedAt, thread.createdAt);
    const compare = (a: ArchivedThread, b: ArchivedThread) => sortKey === "alphabetical"
      ? archiveTitle(a).localeCompare(archiveTitle(b)) || archiveTime(b.updatedAt, b.createdAt) - archiveTime(a.updatedAt, a.createdAt)
      : time(b) - time(a) || archiveTitle(a).localeCompare(archiveTitle(b));
    const result = [...groups.values()];
    for (const group of result) group.threads.sort(compare);
    result.sort((a, b) => (sortKey === "alphabetical" ? 0 : Math.max(0, ...b.threads.map(time)) - Math.max(0, ...a.threads.map(time)))
      || a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
    return { groups: result, hasEntries };
  }, [settings, threads, projects, projectMembership, workspaceHints, activeProjectFilter, kindFilter, sortKey, query, cloudArchive, conversationArchive, durableArchive]);
  const displayedGroups = settings ? settingsGroups : [{ id: "global", label: "", threads: visible }];
  const canDeleteAll = !loading && !error && threads.length > 0 &&
    (!settings || (kindFilter === "local" && activeProjectFilter === "all" && !search.trim() && !query));
  const projectDeleteTarget = deleteTarget && deleteTarget !== "all" && "threadIds" in deleteTarget ? deleteTarget : undefined;
  const handleDeleteDecision = async (confirmed: boolean) => {
    setDeleteTarget(null);
    if (!confirmed || !deleteTarget || mutationPendingRef.current || loading) return;
    if (projectDeleteTarget) {
      if (!settings || !onDeleteProject || error || activeProjectFilter !== "all" || query !== currentQuery) return;
      const group = settingsGroups.find(item => item.id === projectDeleteTarget.projectId);
      const currentIds = localArchiveIds(group?.threads ?? []);
      if (group?.label !== projectDeleteTarget.label || currentIds.length !== projectDeleteTarget.threadIds.length ||
        !currentIds.every(id => projectDeleteTarget.threadIds.includes(id))) return;
      await mutate(null, "delete", projectDeleteTarget.threadIds);
    } else if (deleteTarget === "all") {
      if (canDeleteAll) await mutate(null, "delete");
    } else if (!("threadIds" in deleteTarget)) {
      await mutate(deleteTarget, "delete");
    }
  };
  const displayedCount = displayedGroups.reduce((count, group) => count + group.threads.length, 0);
  const cloudVisible = settings && kindFilter !== "local";
  const hasCloudSource = Boolean(cloudArchive || conversationArchive || durableArchive);
  const cloudReady = hasCloudSource && (!cloudArchive || cloudArchive.status === "ready")
    && (!conversationArchive || conversationArchive.status === "ready") && (!durableArchive || durableArchive.status === "ready");
  const unavailableSource = settings && (activeProjectFilter === "special:automations" || (kindFilter === "cloud" && !cloudReady));
  const localSourceVisible = !settings || kindFilter !== "cloud";
  const localReady = !localSourceVisible || (!error && !loading);
  const cloudWaiting = cloudVisible && [cloudArchive, conversationArchive, durableArchive].some(reader => reader?.status === "loading" || reader?.status === "error");
  const settingsNoMatches = settings && hasEntries && kindFilter === "all" && threads.length > 0 && !cloudWaiting;
  const emptyReady = localReady && !unavailableSource && (!cloudVisible || !hasCloudSource || cloudReady || settingsNoMatches);
  const noMatches = settings ? hasEntries : Boolean(query);
  const emptyLabel = cloudVisible && hasCloudSource
    ? noMatches ? "当前已读取的聊天中未找到匹配项" : "当前已读取的来源中没有归档聊天"
    : noMatches ? "未找到匹配的归档聊天" : "暂无已归档的聊天";
  const refreshSources = () => { if (localSourceVisible) void load(); if (cloudVisible) { refreshCloudSource("cloud-task"); refreshCloudSource("chatgpt-conversation"); refreshCloudSource("durable"); } };

  return (
    <div className={`archive-view${settings ? " archive-settings" : ""}`} ref={viewRef} tabIndex={-1}>
      <header className="archive-header">
        {settings ? (
          <p className="archive-settings-overview">查找已归档的聊天，并恢复你想继续使用的聊天</p>
        ) : (
          <div>
            <h2 className="archive-title">归档</h2>
            <p className="archive-subtitle">
              归档的会话不会出现在侧边栏；可随时恢复或在需要时彻底删除。
            </p>
          </div>
        )}
        <div className="archive-header-actions">
          {canDeleteAll && (
            <button type="button" className="archive-action danger" disabled={busyId !== null} aria-label="删除所有本地已归档聊天"
              onClick={() => { if (!mutationPendingRef.current) setDeleteTarget("all"); }}>
              {settings ? <ArchiveTrashSvg /> : null}全部删除
            </button>
          )}
          {!settings && <div className="archive-search-box" style={{ flex: "0 1 240px", paddingRight: 8 }}>
            <ArchiveSearchSvg className="archive-search-icon" />
            <input
              ref={globalSearchRef}
              className="archive-search"
              style={{ flex: 1, minWidth: 0, height: "100%", padding: 0, border: 0, borderRadius: 0, background: "transparent" }}
              type="text"
              aria-label="搜索已归档的聊天"
              placeholder="搜索已归档的聊天"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                if (event.key === "Escape" && search) {
                  event.preventDefault();
                  event.stopPropagation();
                  setSearch("");
                }
              }}
            />
            {search.length > 0 && (
              <button
                type="button"
                className="archive-search-clear"
                aria-label="清除搜索"
                onClick={() => {
                  setSearch("");
                  globalSearchRef.current?.focus();
                }}
              >
                <ArchiveClearSvg />
              </button>
            )}
          </div>}
          <button
            type="button"
            className="archive-refresh"
            onClick={refreshSources}
            disabled={(localSourceVisible && loading) || busyId !== null || (cloudVisible && [cloudArchive, conversationArchive, durableArchive].some(reader => reader?.status === "loading"))}
          >
            {loading ? "刷新中…" : "刷新"}
          </button>
        </div>
      </header>

      {settings && <>
        {hasEntries && <div className="archive-settings-toolbar">
          <div className="archive-search-box">
            <ArchiveSearchSvg className="archive-search-icon" />
            <input
              ref={settingsSearchRef}
              id="archived-tasks-search"
              className="archive-search"
              type="search"
              aria-label="搜索已归档的聊天"
              placeholder="搜索已归档的聊天"
              value={search}
              onChange={event => setSearch(event.target.value)}
              onKeyDown={event => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                if (event.key === "Escape" && search) {
                  event.preventDefault();
                  event.stopPropagation();
                  setSearch("");
                }
              }}
            />
            {search.length > 0 && (
              <button
                type="button"
                className="archive-search-clear"
                aria-label="清除搜索"
                onClick={() => {
                  setSearch("");
                  settingsSearchRef.current?.focus();
                }}
              >
                <ArchiveClearSvg />
              </button>
            )}
          </div>
          <div className="archive-settings-filters">
            <ArchiveFilterMenu kindFilter={kindFilter} sortKey={sortKey} onKindFilterChange={setKindFilter} onSortKeyChange={setSortKey} />
            <GeneralPreferenceSelect id="archive-project-filter" label="按项目筛选已归档的聊天" value={activeProjectFilter} options={projectOptions} onChange={setProjectFilter} />
          </div>
        </div>}
        {!hasEntries && (kindFilter !== "all" || activeProjectFilter !== "all" || search.length > 0) && (
          <div className="archive-source-notice" role="status">
            当前筛选条件已隐藏部分来源或项目。{" "}
            <button
              type="button"
              className="archive-action"
              onClick={() => {
                setKindFilter("all");
                setProjectFilter("all");
                setSearch("");
              }}
            >
              重置筛选
            </button>
          </div>
        )}
        {kindFilter === "all" && !hasCloudSource && <div className="archive-source-notice" role="status">当前仅列出本地归档，云端归档尚未接入，全部聊天的来源不完整。</div>}
        {cloudVisible && cloudArchive && !conversationArchive && <div className="archive-source-notice" role="status">云端任务归档；ChatGPT 会话归档尚未接入，当前结果不代表完整云端归档。</div>}
        {cloudVisible && conversationArchive && <div className="archive-source-notice" role="status">按当前账号资格读取归档来源。ChatGPT 会话页面尚未接入；当前列表仅包含已读取的页。</div>}
        {cloudVisible && conversationArchive && !cloudArchive && <div className="archive-source-notice" role="status">云端任务来源尚未接入，当前结果不代表完整云端归档。</div>}
        {kindFilter === "cloud" && !hasCloudSource && <div className="archive-source-notice" role="status">云端归档尚未实现，无法读取云端结果。</div>}
        {cloudVisible && durableArchive && <div className="archive-cloud-status" role="status">
          {durableArchive.status === "signed_out" && <span>请登录 ChatGPT 账号以读取云端聊天归档。</span>}
          {durableArchive.status === "unsupported_auth" && <span>当前登录方式不支持云端聊天归档。</span>}
          {durableArchive.status === "loading" && <span>正在读取云端聊天归档…</span>}
          {durableArchive.status === "error" && <><span>无法读取云端聊天归档：{durableArchive.error}</span><button type="button" className="archive-action" onClick={() => refreshCloudSource("durable", true)}>重试云端聊天归档</button></>}
        </div>}
        {cloudVisible && cloudArchive && <div className="archive-cloud-status" role="status">
          {cloudArchive.status === "signed_out" && <span>请登录 ChatGPT 账号以读取云端任务归档。</span>}
          {cloudArchive.status === "unsupported_auth" && <span>当前登录方式不支持云端任务归档，请使用 ChatGPT 账号。</span>}
          {cloudArchive.status === "loading" && <span>正在读取云端任务归档…</span>}
          {cloudArchive.status === "error" && <><span>无法读取云端任务归档：{cloudArchive.error}</span><button type="button" className="archive-action" onClick={() => refreshCloudSource("cloud-task", true)}>重试云端归档</button></>}
          {cloudArchive.httpEmptyStatus !== null && <span>云端任务来源返回 HTTP {cloudArchive.httpEmptyStatus}，按该来源规则无可显示任务；这不是完整云端归档结论。</span>}
          {cloudArchive.pageError && <><span>云端任务后续页读取失败：{cloudArchive.pageError}</span><button type="button" className="archive-action" disabled={cloudArchive.loadingMore} onClick={cloudArchive.loadMore}>重试加载云端任务</button></>}
          {!cloudArchive.pageError && cloudArchive.status === "ready" && cloudArchive.nextCursor !== null && <button type="button" className="archive-action" disabled={cloudArchive.loadingMore} onClick={cloudArchive.loadMore}>{cloudArchive.loadingMore ? "正在加载云端任务…" : "加载更多云端任务"}</button>}
        </div>}
        {cloudVisible && conversationArchive && <div className="archive-cloud-status" role="status">
          {conversationArchive.status === "signed_out" && <span>请登录 ChatGPT 账号以读取 ChatGPT 会话归档。</span>}
          {conversationArchive.status === "unsupported_auth" && <span>当前登录方式不支持 ChatGPT 会话归档。</span>}
          {conversationArchive.status === "denied" && <span>当前账号无权读取 ChatGPT 会话归档。</span>}
          {conversationArchive.status === "loading" && <span>正在读取 ChatGPT 会话归档…</span>}
          {conversationArchive.status === "error" && <><span>无法读取 ChatGPT 会话归档：{conversationArchive.error}</span><button type="button" className="archive-action" onClick={() => refreshCloudSource("chatgpt-conversation", true)}>重试 ChatGPT 会话归档</button></>}
          {conversationArchive.pageError && <><span>ChatGPT 会话后续页读取失败：{conversationArchive.pageError}</span><button type="button" className="archive-action" disabled={conversationArchive.loadingMore} onClick={conversationArchive.loadMore}>重试加载 ChatGPT 会话</button></>}
          {!conversationArchive.pageError && conversationArchive.status === "ready" && conversationArchive.nextOffset !== null && <button type="button" className="archive-action" disabled={conversationArchive.loadingMore} onClick={conversationArchive.loadMore}>{conversationArchive.loadingMore ? "正在加载 ChatGPT 会话…" : "加载更多 ChatGPT 会话"}</button>}
        </div>}
        {activeProjectFilter === "special:automations" && kindFilter !== "cloud" && <div className="archive-source-notice" role="status">计划任务归档的身份映射尚未接入，无法确认结果。</div>}
      </>}

      {settings && Object.entries(cloudRecoveries).map(([key, recovery]) => {
        const reader = cloudReader(recovery.source);
        if (!sameArchiveIdentity(reader?.identity, recovery.identity)) return null;
        const needsRead = recovery.status === "unknown" || recovery.status === "accepted" && (reader?.status === "error" || recovery.detail);
        if (!needsRead) return null;
        return <div key={key} className="archive-source-notice" role="status">
          {recovery.title}：{recovery.status === "unknown" ? (recovery.kind === "delete" ? "删除结果尚未确认，请刷新查看。" : "取消归档结果尚未确认，请刷新查看。") : recovery.kind === "delete" ? "聊天已删除，但列表刷新失败。" : "聊天已取消归档，但列表刷新失败。"}
          <button type="button" className="archive-action" onClick={() => refreshCloudSource(recovery.source)}>刷新列表</button>
        </div>;
      })}

      {restoredThread && (
        <div className="archive-footer" role="status">
          聊天已取消归档
          <button type="button" className="archive-action" onClick={() => onSelectThread(restoredThread.id)}>查看</button>
          <button type="button" className="archive-action" aria-label="关闭提示" onClick={() => setRestoredThread(null)}>关闭</button>
        </div>
      )}

      {error && localSourceVisible && (
        <div className="archive-error">
          <span>{settings ? "无法加载已归档的聊天" : "无法读取归档会话"}：{error}</span>
          <button type="button" onClick={() => void load()}>
            重试
          </button>
        </div>
      )}

      {settings && localSourceVisible && loading && displayedCount === 0 && (
        <div className="archive-empty archive-loading-row" role="status">
          <ArchiveSpinnerSvg className="archive-loading-spinner" />
          <span>正在加载已归档的聊天…</span>
        </div>
      )}
      {emptyReady && displayedCount === 0 && (
        <div className="archive-empty">
          <div className="archive-empty-title" role={settings ? "status" : undefined}>{emptyLabel}</div>
        </div>
      )}

      {displayedCount > 0 && displayedGroups.map(group => {
        const groupLocalIds = settings && onDeleteProject && group.label ? localArchiveIds(group.threads) : [];
        return (
        <section key={group.id} className="archive-group">
          {settings && activeProjectFilter === "all" && <header className="archive-group-header"><ArchiveFolderSvg /><h3>{group.label || "无项目"}</h3><span>{group.threads.length} 个聊天</span>
            {groupLocalIds.length > 0 && <ThreadActionsMenu triggerAriaLabel={`${group.label} 项目操作`} label={<ArchiveEllipsisSvg />} buttonClassName="archive-action archive-group-menu-trigger"
              items={[{ id: "delete-project", label: `删除 ${groupLocalIds.length} 个本地聊天`, icon: <ArchiveTrashSvg />, danger: true, disabled: loading || !!error || busyId !== null }]}
              onSelect={() => {
                if (!mutationPendingRef.current && !loading && !error) setDeleteTarget({ projectId: group.id, label: group.label, threadIds: groupLocalIds });
              }} />}
          </header>}
        <div className="archive-list">
          {group.threads.map((thread) => (
            <div key={settings ? `${thread.archiveSource || "local"}:${thread.id}` : thread.id} className={`archive-row${thread.archiveSource ? " archive-cloud-row" : ""}${thread.archiveSource === "chatgpt-conversation" ? " archive-conversation-row" : ""}`} >
              {thread.archiveSource && <ArchiveCloudSvg ariaLabel={thread.archiveSource === "cloud-task" ? "云端任务" : thread.archiveSource === "durable" ? "云端聊天" : "ChatGPT 会话"} className="archive-cloud-icon" />}
              <div className="archive-row-main">
                <span className="archive-row-title" title={thread.archiveSource === "chatgpt-conversation" ? "应用内 ChatGPT 会话页面尚未实现" : undefined}>
                  {settings ? archiveTitle(thread) : thread.name || thread.preview || thread.id}
                </span>
                <span className="archive-row-meta">
                  {settings ? <span>{(() => {
                    const updated = new Date((thread.updatedAt ?? NaN) * 1000), created = new Date((thread.createdAt ?? NaN) * 1000);
                    const date = thread.archiveSource
                      ? new Date(typeof thread.displayTime === "number" ? thread.displayTime * 1000 : thread.displayTime ?? NaN)
                      : Number.isFinite(updated.getTime()) ? updated : created;
                    if (!Number.isFinite(date.getTime())) return null;
                    const dateText = date.toLocaleDateString("zh-CN", { year: "numeric", month: "short", day: "numeric" });
                    const timeText = date.toLocaleTimeString("zh-CN", { hour: "numeric", minute: "2-digit" });
                    if (thread.archiveSource === "cloud-task" && activeProjectFilter !== "all" && thread.environmentLabel?.trim()) return `${dateText} ${timeText} • ${thread.environmentLabel.trim()}`;
                    const label = `${dateText}，${timeText}`;
                    const repo = activeProjectFilter !== "all" && !thread.archiveSource
                      ? archiveRepo(thread.cwd) || archiveRepo(thread.path) : "";
                    return repo ? `${label} • ${repo}` : label;
                  })()}</span> : <span className="mono">{formatRelative(thread.updatedAt || thread.createdAt)}</span>}
                  {!settings && thread.cwd && (
                    <span className="mono archive-row-cwd" title={thread.cwd}>
                      {thread.cwd}
                    </span>
                  )}
                </span>
              </div>
              <div className="archive-row-actions">
                {thread.archiveSource ? <><button type="button" className="archive-action archive-recovery-button" aria-label="取消归档" data-archived-chat-unarchive="" aria-busy={cloudRecoveries[`${thread.archiveSource}:${thread.id}`]?.status === "pending" && cloudRecoveries[`${thread.archiveSource}:${thread.id}`]?.kind !== "delete"}
                  disabled={!cloudReader(thread.archiveSource)?.identity || cloudReader(thread.archiveSource)?.status !== "ready"
                    || typeof cloudReader(thread.archiveSource)?.canUnarchive !== "function" || !cloudReader(thread.archiveSource)?.canUnarchive(thread.id, cloudReader(thread.archiveSource)!.identity!)
                    || ["pending", "unknown", "accepted"].includes(cloudRecoveries[`${thread.archiveSource}:${thread.id}`]?.status)}
                  onClick={event => void recoverCloud(thread, thread.archiveSource === "cloud-task" ? cloudArchive : thread.archiveSource === "durable" ? durableArchive : conversationArchive, event?.currentTarget)}>{cloudRecoveries[`${thread.archiveSource}:${thread.id}`]?.status === "pending" && cloudRecoveries[`${thread.archiveSource}:${thread.id}`]?.kind !== "delete" && <ArchiveSpinnerSvg className="archive-recovery-spinner" />}取消归档</button>{thread.archiveSource !== "durable" && <button type="button" className="archive-action danger archive-recovery-button" aria-label={`删除已归档的聊天 ${archiveTitle(thread)}`}
                  aria-busy={cloudRecoveries[`${thread.archiveSource}:${thread.id}`]?.status === "pending" && cloudRecoveries[`${thread.archiveSource}:${thread.id}`]?.kind === "delete"}
                  disabled={!cloudReader(thread.archiveSource)?.identity || !cloudReader(thread.archiveSource)?.canUnarchive?.(thread.id, cloudReader(thread.archiveSource)!.identity!)
                    || ["pending", "unknown", "accepted"].includes(cloudRecoveries[`${thread.archiveSource}:${thread.id}`]?.status)}
                  onClick={() => requestCloudDelete(thread, thread.archiveSource === "cloud-task" ? cloudArchive : conversationArchive)}>
                  {cloudRecoveries[`${thread.archiveSource}:${thread.id}`]?.status === "pending" && cloudRecoveries[`${thread.archiveSource}:${thread.id}`]?.kind === "delete" && <ArchiveSpinnerSvg className="archive-recovery-spinner" />}删除</button>}</> : settings ? <>
                <button
                  type="button"
                  className="archive-action"
                  data-archived-chat-unarchive=""
                  disabled={busyId !== null}
                  onClick={event => void handleUnarchiveTrigger(thread, event?.currentTarget)}
                >
                  取消归档
                </button>
                <button
                  type="button"
                  className="archive-action danger"
                  disabled={loading || busyId !== null}
                  onClick={() => void handleDelete(thread)}
                  title="永久删除"
                  aria-label="删除已归档的聊天"
                >
                  删除
                </button>
                </> : <>
                <button
                  type="button"
                  className="archive-action danger"
                  disabled={loading || busyId !== null}
                  onClick={() => void handleDelete(thread)}
                  title="永久删除"
                  aria-label="删除已归档的聊天"
                >
                  <ArchiveTrashSvg />
                </button>
                <button
                  type="button"
                  className="archive-action"
                  data-archived-chat-unarchive=""
                  disabled={busyId !== null}
                  onClick={event => void handleUnarchiveTrigger(thread, event?.currentTarget)}
                >
                  取消归档
                </button>
                </>}
              </div>
            </div>
          ))}
        </div>
        </section>
        );
      })}

      {(!settings || displayedCount > 0) && !unavailableSource && <footer className="archive-footer">
        {settings && hasCloudSource && kindFilter !== "local" ? `已显示 ${displayedCount} 个聊天（仅当前账号已读取的来源与页）` : <>共 {displayedCount} 个{settings ? "本地归档聊天" : "归档会话"}{loading ? "（加载中…）" : ""}</>}
      </footer>}
      {cloudDeleteTarget && <CloudArchiveDeleteDialog title={archiveTitle(cloudDeleteTarget.thread)} fallbackRef={viewRef}
        busy={cloudRecoveries[`${cloudDeleteTarget.thread.archiveSource}:${cloudDeleteTarget.thread.id}`]?.kind === "delete" && cloudRecoveries[`${cloudDeleteTarget.thread.archiveSource}:${cloudDeleteTarget.thread.id}`]?.status === "pending"}
        blocked={![undefined, "failed"].includes(cloudRecoveries[`${cloudDeleteTarget.thread.archiveSource}:${cloudDeleteTarget.thread.id}`]?.status)
          || !cloudReader(cloudDeleteTarget.thread.archiveSource!)?.canUnarchive?.(cloudDeleteTarget.thread.id, cloudDeleteTarget.identity)}
        unknown={cloudRecoveries[`${cloudDeleteTarget.thread.archiveSource}:${cloudDeleteTarget.thread.id}`]?.status === "unknown"}
        onCancel={() => closeCloudDelete(cloudDeleteTarget)} onConfirm={() => deleteCloud(cloudDeleteTarget)} onRefresh={() => refreshCloudSource(cloudDeleteTarget.thread.archiveSource!)} />}
      {deleteTarget && <ArchiveDeleteDialog all={deleteTarget === "all"} project={projectDeleteTarget} onDecision={handleDeleteDecision} fallbackRef={viewRef} />}
    </div>
  );
};
