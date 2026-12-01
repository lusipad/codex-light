import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArchiveIcon,
  ArrowUpSortIcon,
  ChevronDownIcon,
  ChevronRightLgIcon,
  CircleXmarkFillIcon,
  CopyIcon,
  EllipsisIcon,
  FolderIcon,
  GearLightIcon,
  NewChatComposeIcon,
  PencilIcon,
  PinIcon,
  PinSlashIcon,
  PlusIcon,
  SearchIcon,
  XmarkMdIcon,
} from "./Icons";
import {
  ProjectAppearance,
  SidebarProjectMembership,
  ThreadProjectAssignment,
  ThreadSummary,
  WorkspaceRootItem,
} from "../types";
import { tauriListen } from "../bridge";
import {
  Project,
  ProjectPatch,
  createProject,
  deleteProject,
  listProjects,
  updateProject,
} from "../projects";
import { ThreadActionsMenu } from "./ThreadActionsMenu";
import {
  ProjectArchiveDialog,
  ProjectBulkArchiveDialog,
  ProjectEditDialog,
  ProjectRemoveDialog,
} from "./ProjectEditDialog";
import { ProjectAppearancePicker } from "./ProjectAppearancePicker";
import { RenameThreadDialog } from "./RenameThreadDialog";
import { copyTextToClipboard } from "../clipboard";
import "./ProjectsIndexView.css";

export interface ProjectsIndexViewProps {
  workspaces: WorkspaceRootItem[];
  activeWorkspace: WorkspaceRootItem | null;
  threads: ThreadSummary[];
  currentThreadId?: string | null;
  workspaceHints: Record<string, string>;
  projectMembership?: SidebarProjectMembership;
  projectAppearances?: Record<string, ProjectAppearance>;
  onSetProjectAppearance?: (
    projectId: string,
    legacyProjectId: string | null,
    appearance: ProjectAppearance | null
  ) => Promise<void> | void;
  connectedRemoteHostsCount?: number;
  onSelectWorkspace: (path: string) => void;
  onStartNewChatInProject: (path: string, project?: Project) => void;
  onSelectThread: (threadId: string) => void;
  onPickNewFolder: () => void;
  onRemoveWorkspace: (path: string, e: React.MouseEvent) => void;
  onRevealPath?: (path: string) => void;
  onDeleteThread?: (thread: ThreadSummary, e: React.MouseEvent) => void;
  onRenameThread?: (threadId: string, newName: string) => void;
  pinnedThreadIds?: string[];
  onTogglePinThread?: (threadId: string) => void;
  isProjectPinned?: (projectId: string) => boolean;
  onSetProjectPinned?: (projectId: string, pinned: boolean) => void | Promise<void>;
  onArchiveProjectThread?: (thread: ThreadSummary, allowRunning: boolean) => Promise<void>;
  onArchiveProjectThreads?: (projectId: string, projectName: string, threads: ThreadSummary[]) => Promise<void>;

  /* ── 以下均为可选新增 props（向后兼容，不传时行为不变） ── */
  /** app-server 连接 / 父级数据刷新时递增此值，可触发重新拉取项目列表。 */
  refreshToken?: number | string | null;
  /** 项目增删改后通知父级刷新 threads / workspaces（可选）。 */
  onProjectsChanged?: (created?: Project) => void;
  /** 线程的项目归属变化（thread/project/updated）后通知父级刷新 threads（可选）。 */
  onThreadsChanged?: () => void;
  /** 轻量提示出口（可选；App 可直接传 showAppToast）。 */
  onShowToast?: (
    message: string,
    type?: "info" | "success" | "error"
  ) => void;
}

type ProjectLoadState = "loading" | "ready" | "unavailable";
type ProjectSortColumn = "name" | "modified";
const projectNameCollator = new Intl.Collator(undefined, { sensitivity: "base" });
const SKELETON_ROWS = [
  { id: "sk-1", nameWidth: "56%", timeWidth: "68%" },
  { id: "sk-2", nameWidth: "74%", timeWidth: "82%" },
  { id: "sk-3", nameWidth: "62%", timeWidth: "60%" },
  { id: "sk-4", nameWidth: "80%", timeWidth: "72%" },
];

function timestampMilliseconds(value?: number | null): number {
  if (value == null || !Number.isFinite(value) || value <= 0) return 0;
  return value > 1e12 ? value : value * 1000;
}

function effectiveProjectUpdated(project: Project, threads: ThreadSummary[]): number {
  return Math.max(
    timestampMilliseconds(project.updatedAt),
    ...threads.map(thread => timestampMilliseconds(thread.updatedAt || thread.createdAt))
  );
}

const PROJECT_CHAT_PAGE_SIZE = 10;

function visibleProjectChats(threads: ThreadSummary[], limit: number, currentThreadId?: string | null): ThreadSummary[] {
  const visible = threads.slice(0, limit);
  const current = threads.find((thread, index) => index >= limit && thread.id === currentThreadId);
  if (current) visible.push(current);
  return threads.length - visible.length <= 1 ? threads : visible;
}

function ProjectChatList({ label, threads, currentThreadId, expanded, onExpand, renderThread }: {
  label: string;
  threads: ThreadSummary[];
  currentThreadId?: string | null;
  expanded: boolean;
  onExpand: () => void;
  renderThread: (thread: ThreadSummary) => React.ReactNode;
}) {
  const [expandedLimit, setExpandedLimit] = useState(2 * PROJECT_CHAT_PAGE_SIZE);
  const limit = expanded ? expandedLimit : PROJECT_CHAT_PAGE_SIZE;
  const visible = visibleProjectChats(threads, limit, currentThreadId);

  return (
    <div className="project-expanded-threads" role="group" tabIndex={-1} aria-label={label}>
      {visible.length === 0 ? <div className="project-expanded-empty">暂无聊天</div> : visible.map(renderThread)}
      {visible.length < threads.length && (
        <button
          type="button"
          className="project-chat-show-more"
          onClick={event => {
            const nextLimit = limit + PROJECT_CHAT_PAGE_SIZE;
            if (
              visibleProjectChats(threads, nextLimit, currentThreadId).length === threads.length &&
              document.activeElement === event.currentTarget
            ) {
              event.currentTarget.closest<HTMLElement>(".project-expanded-threads")?.focus({ preventScroll: true });
            }
            if (expanded) setExpandedLimit(nextLimit);
            else onExpand();
          }}
        >
          展开显示
        </button>
      )}
    </div>
  );
}

function normPath(p?: string | null): string {
  if (!p) return "";
  return p.replace(/^\\\\\?\\/, "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("button,a,input,select,textarea,[role='button']") !== null;
}

function formatRelativeTime(unixSeconds?: number | null): string {
  if (unixSeconds == null || !Number.isFinite(unixSeconds) || unixSeconds <= 0) {
    return "-";
  }
  const ms = timestampMilliseconds(unixSeconds);
  const diff = Date.now() - ms;
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return "刚刚";
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
  const days = Math.floor(diff / day);
  if (days < 7) return `${days} 天前`;
  if (days < 30) return `${Math.floor(days / 7)} 周前`;
  if (days < 365) return `${Math.max(1, Math.floor(days / 30))} 个月前`;
  return `${Math.floor(days / 365)} 年前`;
}

function resolveProjectLegacyId(projectId: string, projectMembership?: SidebarProjectMembership): string | null {
  const local = projectMembership?.localProjects?.find(
    lp => lp.serverProjectId === projectId || lp.id === projectId
  );
  return local && local.id !== projectId ? local.id : null;
}

function resolveProjectAppearance(
  projectId: string,
  projectAppearances?: Record<string, ProjectAppearance>,
  projectMembership?: SidebarProjectMembership
): ProjectAppearance | null {
  if (!projectAppearances) return null;
  if (projectAppearances[projectId]) return projectAppearances[projectId];
  const legacyId = resolveProjectLegacyId(projectId, projectMembership);
  return (legacyId && projectAppearances[legacyId]) || null;
}

function mapThreadsToProjects(
  projects: Project[],
  threads: ThreadSummary[],
  workspaceHints: Record<string, string>,
  projectMembership?: SidebarProjectMembership,
): Record<string, ThreadSummary[]> {
  const map: Record<string, ThreadSummary[]> = {};
  if (projects.length === 0) return map;

  const projectById = new Map<string, Project>();
  const serverIdByAnyId = new Map<string, string>();
  for (const project of projects) {
    projectById.set(project.id, project);
    serverIdByAnyId.set(project.id, project.id);
    map[project.id] = [];
  }
  for (const lp of projectMembership?.localProjects || []) {
    if (lp.serverProjectId && projectById.has(lp.serverProjectId)) {
      serverIdByAnyId.set(lp.id, lp.serverProjectId);
      serverIdByAnyId.set(lp.serverProjectId, lp.serverProjectId);
    } else if (projectById.has(lp.id)) {
      serverIdByAnyId.set(lp.id, lp.id);
    }
  }

  // 与 CodexSidebar 保持一致的 root 归属竞争规则（单目录优先 > 主目录优先 > 更早创建 > ID 稳定 tie-break）
  const rootOwner = new Map<string, Project>();
  for (const project of projects) {
    for (let i = 0; i < project.roots.length; i++) {
      const key = normPath(project.roots[i]?.path);
      if (!key) continue;
      const previous = rootOwner.get(key);
      let prefer = !previous;
      if (previous) {
        const single = project.roots.length === 1;
        const previousSingle = previous.roots.length === 1;
        const primary = i === 0;
        const previousPrimary = normPath(previous.roots[0]?.path) === key;
        prefer = single !== previousSingle
          ? single
          : primary !== previousPrimary
            ? primary
            : project.createdAt !== previous.createdAt
              ? project.createdAt < previous.createdAt
              : project.id.localeCompare(previous.id) > 0;
      }
      if (prefer) rootOwner.set(key, project);
    }
  }
  const scopeRootsByProject = new Map<string, string[]>();
  for (const project of projects) {
    const owned = project.roots
      .map(root => normPath(root.path))
      .filter(key => key && rootOwner.get(key) === project);
    scopeRootsByProject.set(project.id, owned);
  }

  const threadAssignments = projectMembership?.threadProjectAssignments || {};
  const workspaceAssignments = projectMembership?.workspaceProjectAssignments || {};
  const projectlessIds = new Set(projectMembership?.projectlessThreadIds || []);

  for (const thread of threads) {
    let assignment: ThreadProjectAssignment | null = threadAssignments[thread.id] ?? null;
    let projectless = projectlessIds.has(thread.id);
    if (Object.prototype.hasOwnProperty.call(workspaceAssignments, thread.id)) {
      assignment = workspaceAssignments[thread.id];
      projectless = assignment == null;
    }

    if (assignment) {
      if (assignment.projectKind === "local") {
        const resolvedId = serverIdByAnyId.get(assignment.projectId);
        if (resolvedId && map[resolvedId]) map[resolvedId].push(thread);
      }
      continue;
    }
    if (projectless) continue;

    if (thread.projectId != null) {
      const resolvedId = serverIdByAnyId.get(thread.projectId);
      if (resolvedId && map[resolvedId]) map[resolvedId].push(thread);
      continue;
    }

    const cwd = normPath(thread.cwd);
    const hint = normPath(workspaceHints[thread.id]);
    if (!cwd && !hint) continue;
    for (const project of projects) {
      const ownedRoots = scopeRootsByProject.get(project.id);
      if (!ownedRoots || ownedRoots.length === 0) continue;
      const matched = ownedRoots.some(root =>
        (cwd && (cwd === root || cwd.startsWith(root + "/"))) || (hint && hint === root)
      );
      if (matched) map[project.id].push(thread);
    }
  }

  return map;
}

export const ProjectsIndexView: React.FC<ProjectsIndexViewProps> = ({
  threads,
  currentThreadId,
  workspaceHints,
  projectMembership,
  projectAppearances,
  onSetProjectAppearance,
  connectedRemoteHostsCount = 0,
  onStartNewChatInProject,
  onSelectThread,
  onRenameThread,
  pinnedThreadIds,
  onTogglePinThread,
  isProjectPinned,
  onSetProjectPinned,
  onArchiveProjectThread,
  onArchiveProjectThreads,
  refreshToken,
  onProjectsChanged,
  onThreadsChanged,
  onShowToast,
}) => {
  const [search, setSearch] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const [expandedChatPages, setExpandedChatPages] = useState<Record<string, boolean>>({});
  const [sort, setSort] = useState<{ column: ProjectSortColumn; direction: "ascending" | "descending" }>({
    column: "modified",
    direction: "descending",
  });
  const handleSort = (column: ProjectSortColumn) => {
    setSort(previous => ({
      column,
      direction: previous.column === column
        ? previous.direction === "ascending" ? "descending" : "ascending"
        : column === "name" ? "ascending" : "descending",
    }));
  };

  /* ── 真实项目实体（project/*） ── */
  const [projects, setProjects] = useState<Project[]>([]);
  const [loadState, setLoadState] = useState<ProjectLoadState>("loading");
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});
  const [actionBusyId] = useState<string | null>(null);
  const projectLoadRequestRef = useRef(0);
  const createPendingRef = useRef(false);
  const draftCreateAppearanceRef = useRef<ProjectAppearance | null>(null);

  /* ── 弹窗状态（统一使用 ProjectEditDialog） ── */
  const [creating, setCreating] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [removingProject, setRemovingProject] = useState<Project | null>(null);
  const [renamingThread, setRenamingThread] = useState<ThreadSummary | null>(null);
  const [archivingThread, setArchivingThread] = useState<ThreadSummary | null>(null);
  const [archivingProject, setArchivingProject] = useState<{ project: Project; threads: ThreadSummary[] } | null>(null);

  const notify = useCallback(
    (message: string, type: "info" | "success" | "error" = "info") => {
      if (onShowToast) onShowToast(message, type);
      else if (type === "error") console.warn(message);
    },
    [onShowToast]
  );

  // 搜索框 Escape 一键清空（原生 listener，不阻塞 IME）
  useEffect(() => {
    const input = searchRef.current;
    if (!input || typeof input.addEventListener !== "function") return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing && event.keyCode !== 229 && input.value) {
        event.preventDefault();
        event.stopPropagation();
        setSearch("");
      }
    };
    input.addEventListener("keydown", onEscape);
    return () => input.removeEventListener("keydown", onEscape);
  }, []);

  const loadProjects = useCallback(async (): Promise<Project[] | null> => {
    const request = ++projectLoadRequestRef.current;
    try {
      const list = await listProjects();
      if (request !== projectLoadRequestRef.current) return null;
      setProjects(list);
      setLoadState("ready");
      return list;
    } catch (e) {
      if (request !== projectLoadRequestRef.current) return null;
      console.warn("project/list failed:", e);
      setProjects([]);
      setLoadState("unavailable");
      return null;
    }
  }, []);

  // 挂载时 & refreshToken 变化时加载项目
  useEffect(() => {
    void loadProjects();
    return () => { ++projectLoadRequestRef.current; };
  }, [loadProjects, refreshToken]);

  // app-server 连接成功后重试
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    tauriListen<{ connected?: boolean } | null>(
      "app-server:status",
      (status) => {
        if (!disposed && status && status.connected) {
          void loadProjects();
        }
      }
    )
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      if (unlisten) unlisten();
    };
  }, [loadProjects]);

  // 监听 project/changed、thread/project/updated，实时同步项目列表与会话归属
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    tauriListen<any>("app-server:notification", (payload) => {
      if (disposed) return;
      const method = payload?.method;
      if (method === "project/changed" || method === "project/list") {
        void loadProjects();
        onProjectsChanged?.();
      } else if (method === "thread/project/updated") {
        onThreadsChanged?.();
      }
    })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      if (unlisten) unlisten();
    };
  }, [loadProjects, onProjectsChanged, onThreadsChanged]);

  /* ── 按完整项目归属规则统计会话（与侧边栏完全一致） ── */
  const threadsByProjectId = useMemo(
    () => mapThreadsToProjects(projects, threads, workspaceHints, projectMembership),
    [projects, threads, workspaceHints, projectMembership]
  );

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects
      .map(project => {
        const projectThreads = threadsByProjectId[project.id] || [];
        const matchingThreads = q
          ? projectThreads.filter(thread => (thread.name || thread.preview || "").toLowerCase().includes(q))
          : [];
        return {
          project,
          projectThreads,
          matchingThreads,
          effectiveUpdated: effectiveProjectUpdated(project, projectThreads),
        };
      })
      .filter(
        ({ project, matchingThreads }) =>
          !q ||
          matchingThreads.length > 0 ||
          [project.name, ...project.roots.map(root => root.path)].join(" ").toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const nameOrder =
          projectNameCollator.compare(a.project.name, b.project.name) || a.project.id.localeCompare(b.project.id);
        const order = sort.column === "name" ? nameOrder : a.effectiveUpdated - b.effectiveUpdated || nameOrder;
        return sort.direction === "ascending" ? order : -order;
      });
  }, [projects, search, sort, threadsByProjectId]);

  const handleOpenCreateForm = () => {
    draftCreateAppearanceRef.current = null;
    setCreating(true);
  };

  const handleCreateProject = async (patch: ProjectPatch) => {
    if (createPendingRef.current) return;
    const name = (patch.name ?? "").trim();
    const rootPaths = (patch.roots ?? []).map(root => root.path.trim()).filter(Boolean);
    if (!name) throw Error("请输入项目名称");
    if (rootPaths.length === 0) throw Error("请至少添加一个源文件夹");

    createPendingRef.current = true;
    try {
      const created = await createProject(name, rootPaths);
      const draftAppearance = draftCreateAppearanceRef.current;
      draftCreateAppearanceRef.current = null;
      if (created?.id && draftAppearance && onSetProjectAppearance) {
        try {
          await onSetProjectAppearance(created.id, null, draftAppearance);
        } catch (err) {
          console.warn("project_set_appearance after create failed:", err);
        }
      }
      await loadProjects();
      onProjectsChanged?.(created);
      notify(created?.name ? `已创建项目「${created.name}」` : "已创建项目", "success");
    } finally {
      createPendingRef.current = false;
    }
  };

  /* ── 项目行操作（单击仅展开/折叠，不污染全局工作区） ── */
  const handleToggleProject = (project: Project) => {
    setExpandedProjects((prev) => ({
      ...prev,
      [project.id]: !prev[project.id],
    }));
  };

  const handleStartChatInProject = (project: Project) => {
    const root = project.roots[0]?.path;
    if (!root) {
      notify("该项目没有根目录，无法新建聊天", "error");
      return;
    }
    onStartNewChatInProject(root, project);
  };

  const saveProject = async (project: Project, patch: ProjectPatch) => {
    const updated = await updateProject(project.id, patch);
    if (updated.id !== project.id) throw Error("服务返回了其他项目");
    ++projectLoadRequestRef.current;
    setProjects(previous => previous.map(item => item.id === project.id ? updated : item));
    onProjectsChanged?.();
  };

  const removeProject = async (project: Project) => {
    await deleteProject(project.id);
    ++projectLoadRequestRef.current;
    setProjects(previous => previous.filter(item => item.id !== project.id));
    setRemovingProject(null);
    setEditingProject(previous => previous?.id === project.id ? null : previous);
    if (isProjectPinned?.(project.id)) await onSetProjectPinned?.(project.id, false);
    onProjectsChanged?.();
    onThreadsChanged?.();
    notify(`已移除项目「${project.name}」`, "success");
  };

  const copyProjectThreadValue = async (value: string, label: string) => {
    const copied = await copyTextToClipboard(value);
    notify(copied ? `已复制${label}` : `无法复制${label}`, copied ? "success" : "error");
  };

  const renderProjectRows = () => {
    if (loadState === "loading") {
      return (
        <div role="status" aria-live="polite">
          <span className="sr-only">正在加载项目</span>
          {SKELETON_ROWS.map((row) => (
            <div key={row.id} className="projects-skeleton-row">
              <div className="projects-skeleton-bar" style={{ width: row.nameWidth, maxWidth: 256 }} />
              <div className="projects-skeleton-bar is-sm project-col-updated" style={{ width: row.timeWidth, maxWidth: 64 }} />
              <span />
            </div>
          ))}
        </div>
      );
    }

    if (filteredProjects.length === 0) {
      return <div className="projects-search-empty">没有项目</div>;
    }

    return filteredProjects.map(({ project, projectThreads, matchingThreads, effectiveUpdated }) => {
      const searchExpanded = matchingThreads.length > 0;
      const isExpanded = searchExpanded || !!expandedProjects[project.id];
      const visibleThreads = searchExpanded
        ? matchingThreads
        : isExpanded
          ? [...projectThreads].sort(
              (a, b) =>
                timestampMilliseconds(b.updatedAt || b.createdAt) -
                timestampMilliseconds(a.updatedAt || a.createdAt)
            )
          : [];
      const roots = project.roots;
      const isBusy = actionBusyId === project.id;
      const pinned = isProjectPinned?.(project.id) ?? false;
      const legacyId = resolveProjectLegacyId(project.id, projectMembership);
      const appearance = resolveProjectAppearance(project.id, projectAppearances, projectMembership);

      return (
        <div className={`projects-table-group ${isExpanded ? "is-expanded" : ""}`} key={project.id}>
          <div
            className={`projects-table-row ${isExpanded ? "active" : ""}`}
            data-project-row="true"
            onClick={searchExpanded ? undefined : event => {
              if (event.detail <= 1 && !isInteractiveTarget(event.target)) handleToggleProject(project);
            }}
            onDoubleClick={(event) => {
              if (isInteractiveTarget(event.target)) return;
              handleStartChatInProject(project);
            }}
          >
            <div className="project-col-name">
              <div className="project-leading-icon">
                <ProjectAppearancePicker
                  projectName={project.name}
                  appearance={appearance}
                  openFolder={isExpanded}
                  variant="row"
                  disabled={isBusy || !onSetProjectAppearance}
                  onChange={next => onSetProjectAppearance?.(project.id, legacyId, next)}
                />
              </div>
              <div className="project-name-cluster">
                <span className="project-name-strong">{project.name}</span>
                {!searchExpanded && (
                  <button
                    type="button"
                    className="project-expand-toggle"
                    aria-label="展开/折叠项目"
                    aria-expanded={isExpanded}
                    onClick={event => {
                      event.stopPropagation();
                      handleToggleProject(project);
                    }}
                  >
                    <span className={`project-expand-chevron ${isExpanded ? "is-expanded" : ""}`} aria-hidden="true">
                      <ChevronDownIcon size={16} />
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="project-col-updated">{formatRelativeTime(effectiveUpdated)}</div>

            <div className="project-col-actions" onClick={(e) => e.stopPropagation()}>
              <ThreadActionsMenu
                triggerAriaLabel="项目操作"
                label={<EllipsisIcon size={16} />}
                buttonClassName="project-action-icon-btn"
                items={[
                  { id: "new-chat", label: "新建聊天", icon: <NewChatComposeIcon size={16} />, disabled: isBusy || roots.length === 0 },
                  ...(onSetProjectPinned
                    ? [{ id: "pin", label: pinned ? "取消置顶" : "置顶", icon: pinned ? <PinSlashIcon size={16} /> : <PinIcon size={16} />, disabled: isBusy }]
                    : []),
                  { id: "edit", label: "编辑项目", icon: <GearLightIcon size={16} />, disabled: isBusy },
                  ...(onArchiveProjectThreads
                    ? [{ id: "archive-threads", label: "归档聊天", icon: <ArchiveIcon size={16} />, disabled: isBusy || projectThreads.length === 0 }]
                    : []),
                  { id: "remove", label: "移除项目", icon: <XmarkMdIcon size={16} />, disabled: isBusy },
                ]}
                onSelect={action => {
                  if (isBusy) return;
                  if (action === "new-chat") handleStartChatInProject(project);
                  else if (action === "pin") void onSetProjectPinned?.(project.id, !pinned);
                  else if (action === "edit") setEditingProject(project);
                  else if (action === "archive-threads" && projectThreads.length) setArchivingProject({ project, threads: projectThreads });
                  else if (action === "remove") setRemovingProject(project);
                }}
              />
              {onSetProjectPinned && (
                <button
                  type="button"
                  className={`project-action-icon-btn project-row-shortcut ${pinned ? "is-pinned" : ""}`}
                  aria-label={pinned ? "取消置顶项目" : "置顶项目"}
                  aria-pressed={pinned}
                  disabled={isBusy}
                  onClick={() => void onSetProjectPinned(project.id, !pinned)}
                >
                  <PinIcon size={16} filled={pinned} />
                </button>
              )}
              <button
                type="button"
                className="project-action-icon-btn project-row-shortcut"
                aria-label="在项目中开始新聊天"
                disabled={isBusy}
                onClick={() => handleStartChatInProject(project)}
              >
                <NewChatComposeIcon size={16} />
              </button>
            </div>
          </div>

          {isExpanded && (
            <ProjectChatList
              label={`${project.name} 中最近的聊天`}
              threads={visibleThreads}
              currentThreadId={currentThreadId}
              expanded={!!expandedChatPages[project.id]}
              onExpand={() => setExpandedChatPages(previous => ({ ...previous, [project.id]: true }))}
              renderThread={t => {
                const status = typeof t.status === "string" ? t.status : t.status?.type;
                const indicator = status === "active" ? "运行中" : t.readState?.firstUnread != null ? "未读" : "";
                const updated = t.updatedAt || t.createdAt;
                const isThreadPinned = Boolean(pinnedThreadIds?.includes(t.id));
                return (
                  <div
                    key={t.id}
                    className="project-expanded-thread-item"
                    onClick={event => {
                      if (event.detail <= 1 && !isInteractiveTarget(event.target)) onSelectThread(t.id);
                    }}
                  >
                    <button
                      type="button"
                      className="project-expanded-thread-title"
                      onClick={event => {
                        event.stopPropagation();
                        onSelectThread(t.id);
                      }}
                    >
                      <span
                        className="project-thread-indicator"
                        role={indicator ? "img" : undefined}
                        aria-label={indicator || undefined}
                        aria-hidden={!indicator}
                        data-status={status === "active" ? "active" : indicator ? "unread" : undefined}
                      />
                      <span>{t.name || t.preview || "未命名聊天"}</span>
                    </button>
                    <span className="project-col-updated">{updated ? formatRelativeTime(updated) : null}</span>
                    <div className="project-thread-actions" onClick={(e) => e.stopPropagation()}>
                      <ThreadActionsMenu
                        triggerAriaLabel="聊天操作"
                        label={<EllipsisIcon size={16} />}
                        buttonClassName="project-action-icon-btn"
                        items={[
                          ...(onTogglePinThread && pinnedThreadIds
                            ? [{
                                id: "pin",
                                label: isThreadPinned ? "取消置顶聊天" : "置顶聊天",
                                icon: isThreadPinned ? <PinSlashIcon size={16} /> : <PinIcon size={16} />,
                              }]
                            : []),
                          ...(onRenameThread ? [{ id: "rename", label: "重命名聊天", icon: <PencilIcon size={16} /> }] : []),
                          { id: "copy-link", label: "复制深层链接", icon: <CopyIcon size={16} /> },
                          ...(t.cwd ? [{ id: "copy-cwd", label: "复制工作目录", icon: <FolderIcon size={16} /> }] : []),
                          ...(onArchiveProjectThread ? [{ id: "archive", label: "归档聊天", icon: <ArchiveIcon size={16} />, separatorBefore: true }] : []),
                        ]}
                        onSelect={action => {
                          if (action === "pin") onTogglePinThread?.(t.id);
                          else if (action === "rename") setRenamingThread(t);
                          else if (action === "copy-link") void copyProjectThreadValue(`codex://threads/${encodeURIComponent(t.id)}`, "深层链接");
                          else if (action === "copy-cwd" && t.cwd) void copyProjectThreadValue(t.cwd, "工作目录");
                          else if (action === "archive" && onArchiveProjectThread) {
                            if (status === "active" || status === "running") setArchivingThread(t);
                            else void onArchiveProjectThread(t, false).catch((err) => {
                              notify(`归档聊天失败：${err instanceof Error ? err.message : String(err)}`, "error");
                            });
                          }
                        }}
                      />
                      {onTogglePinThread && pinnedThreadIds && (
                        <button
                          type="button"
                          className={`project-action-icon-btn ${isThreadPinned ? "is-pinned" : ""}`}
                          aria-label={isThreadPinned ? "取消置顶聊天" : "置顶聊天"}
                          aria-pressed={isThreadPinned}
                          onClick={() => onTogglePinThread(t.id)}
                        >
                          <PinIcon size={16} filled={isThreadPinned} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="project-action-icon-btn"
                        aria-label="打开聊天"
                        onClick={() => onSelectThread(t.id)}
                      >
                        <ChevronRightLgIcon size={16} />
                      </button>
                    </div>
                  </div>
                );
              }}
            />
          )}
        </div>
      );
    });
  };

  const isError = loadState === "unavailable";
  const showEmptyLanding = loadState === "ready" && projects.length === 0;
  const editingLegacyId = editingProject ? resolveProjectLegacyId(editingProject.id, projectMembership) : null;
  const editingAppearance = editingProject
    ? resolveProjectAppearance(editingProject.id, projectAppearances, projectMembership)
    : null;

  return (
    <div
      className="projects-page-view"
      onScroll={(event) => {
        const nextScrolled = event.currentTarget.scrollTop > 0;
        if (nextScrolled !== scrolled) setScrolled(nextScrolled);
      }}
    >
      <div className={`projects-page-header ${scrolled ? "is-scrolled" : ""}`}>
        <div className="projects-page-header-inner">
          <div className="projects-page-title-block">
            <h1 className="projects-page-title">项目</h1>
            {showEmptyLanding && (
              <p className="projects-page-subtitle">
                创建项目以整理聊天，并授予 Codex 访问权限，以访问你电脑上的文件夹。
              </p>
            )}
          </div>

          {!showEmptyLanding && (
            <div className="projects-page-toolbar">
              <div className="projects-toolbar-search">
                <span className="projects-toolbar-search-icon" aria-hidden="true">
                  <SearchIcon size={16} />
                </span>
                <input
                  type="text"
                  placeholder="搜索项目"
                  aria-label="搜索项目"
                  autoFocus
                  ref={searchRef}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search.length > 0 && (
                  <button
                    type="button"
                    className="projects-toolbar-search-clear"
                    aria-label="清空搜索"
                    onClick={() => {
                      setSearch("");
                      searchRef.current?.focus();
                    }}
                  >
                    <CircleXmarkFillIcon size={16} />
                  </button>
                )}
              </div>

              <button
                type="button"
                className="projects-create-btn"
                onClick={handleOpenCreateForm}
                disabled={creating}
              >
                <PlusIcon size={16} />
                <span>创建</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="projects-page-body">
        {creating && (
          <ProjectEditDialog
            key="create-local-project"
            mode="create"
            initialAppearance={draftCreateAppearanceRef.current}
            connectedRemoteHostsCount={connectedRemoteHostsCount}
            onAppearanceChange={next => {
              draftCreateAppearanceRef.current = next;
            }}
            onSave={handleCreateProject}
            onClose={() => {
              draftCreateAppearanceRef.current = null;
              setCreating(false);
            }}
          />
        )}

        {editingProject && (
          <ProjectEditDialog
            key={`edit:${editingProject.id}`}
            mode="edit"
            project={editingProject}
            initialAppearance={editingAppearance}
            onAppearanceChange={
              onSetProjectAppearance
                ? next => onSetProjectAppearance(editingProject.id, editingLegacyId, next)
                : undefined
            }
            onSave={patch => saveProject(editingProject, patch)}
            onRemove={() => setRemovingProject(editingProject)}
            onClose={() => setEditingProject(null)}
          />
        )}

        {removingProject && (
          <ProjectRemoveDialog
            key={`remove:${removingProject.id}`}
            name={removingProject.name}
            fallbackRef={searchRef}
            onRemove={() => removeProject(removingProject)}
            onClose={() => setRemovingProject(null)}
          />
        )}

        {renamingThread && (
          <RenameThreadDialog
            key={`thread:${renamingThread.id}`}
            initialValue={renamingThread.name || renamingThread.preview || ""}
            onClose={() => setRenamingThread(null)}
            onSave={value => {
              const name = value.trim();
              if (name && name !== renamingThread.name) onRenameThread?.(renamingThread.id, name);
            }}
          />
        )}

        {archivingThread && (
          <ProjectArchiveDialog
            key={`archive:${archivingThread.id}`}
            fallbackRef={searchRef}
            onClose={() => setArchivingThread(null)}
            onArchive={async () => {
              try {
                await onArchiveProjectThread?.(archivingThread, true);
                setArchivingThread(null);
              } catch (err) {
                notify(`归档聊天失败：${err instanceof Error ? err.message : String(err)}`, "error");
              }
            }}
          />
        )}

        {archivingProject && (
          <ProjectBulkArchiveDialog
            key={`archive-project:${archivingProject.project.id}`}
            fallbackRef={searchRef}
            projectName={archivingProject.project.name}
            count={archivingProject.threads.length}
            hasRunning={archivingProject.threads.some(thread => {
              const status = typeof thread.status === "string" ? thread.status : thread.status?.type;
              return status === "active" || status === "running";
            })}
            onClose={() => setArchivingProject(null)}
            onArchive={async () => {
              const { project, threads: targets } = archivingProject;
              try {
                await onArchiveProjectThreads?.(project.id, project.name, targets);
                setArchivingProject(null);
              } catch (err) {
                notify(`归档项目聊天失败：${err instanceof Error ? err.message : String(err)}`, "error");
              }
            }}
          />
        )}

        {isError ? (
          <div className="projects-error-state" role="alert">
            <p className="projects-error-message">无法加载项目</p>
            <button
              type="button"
              className="projects-retry-btn"
              onClick={() => {
                setLoadState("loading");
                void loadProjects();
              }}
            >
              重试
            </button>
          </div>
        ) : showEmptyLanding ? (
          <div className="projects-empty-landing">
            <button
              type="button"
              className="projects-create-btn"
              onClick={handleOpenCreateForm}
              disabled={creating}
            >
              <PlusIcon size={16} />
              <span>新建项目</span>
            </button>
          </div>
        ) : (
          <div className="projects-table-bleed">
            <div className="projects-index-table projects-official-table">
              <div className="projects-table-head" data-projects-header="true">
                <button
                  type="button"
                  className={`project-sort-button ${sort.column === "name" ? "is-active" : ""}`}
                  onClick={() => handleSort("name")}
                >
                  <span>名称</span>
                  {sort.column === "name" && (
                    <span
                      aria-hidden="true"
                      className={`project-sort-direction ${sort.direction === "descending" ? "descending" : ""}`}
                    >
                      <ArrowUpSortIcon size={16} />
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className={`project-sort-button project-col-updated ${sort.column === "modified" ? "is-active" : ""}`}
                  onClick={() => handleSort("modified")}
                >
                  <span>更新时间</span>
                  {sort.column === "modified" && (
                    <span
                      aria-hidden="true"
                      className={`project-sort-direction ${sort.direction === "descending" ? "descending" : ""}`}
                    >
                      <ArrowUpSortIcon size={16} />
                    </span>
                  )}
                </button>
                <span />
              </div>
              {renderProjectRows()}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
