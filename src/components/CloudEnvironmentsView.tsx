import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, Ellipsis, Plus, Search, X } from "lucide-react";
import { tauriListen } from "../bridge";
import { readCloudEnvironmentAccess, type CloudEnvironmentAccess } from "../cloudEnvironmentAccess";
import { readCloudService, serviceErrorMessage } from "../chatgptService";
import { createCloudDraftSession, type CloudDraftSession } from "../cloudDraftSession";
import { pendingRepositoryApplySession } from "../cloudDraftRepositoryApply";
import { hasPendingCloudEnvironmentSetup, openCloudEnvironmentSetup } from "../cloudEnvironmentSetup";
import { pendingCloudReplySession } from "../cloudEnvironmentReply";
import { pendingCloudPublication } from "../cloudEnvironmentPublish";
import { deleteCloudEnvironmentConfig, updateCloudEnvironmentConfig } from "../cloudManageClient";
import { CloudRepositoryDialog, type RepositorySelection } from "./CloudDraftRepositories";
import { CloudPersonalVault } from "./CloudPersonalVault";
import { cloudSharingLabel, filterCloudCatalog, loadCloudCatalog, loadRepositoryName, parseCloudDetail,
  type CloudCatalog, type CloudDetail, type CloudNetwork, type CloudRepository, type CloudSummary, type RepositoryName } from "../cloudEnvironmentService";
import "./CloudEnvironmentsView.css";

export function renderCloudEnvironmentFields({ detail, repository, showScripts = true, showNetwork = true, showMetadata = true, showRepositories = true }: { detail: CloudDetail; repository: (id: string) => React.ReactNode; showScripts?: boolean; showNetwork?: boolean; showMetadata?: boolean; showRepositories?: boolean }) {
  const effective = detail.draft ?? detail;
  return <div aria-label="环境设置" className="cloud-envs-config">
    {showMetadata && detail.description && <p className="cloud-envs-description">{detail.description}</p>}
    {showMetadata && <section><h3>共享</h3><p>{cloudSharingLabel(detail)}</p></section>}
    {showRepositories && <section><h3>代码仓库</h3>{effective.repositories.map(repo => <div className="cloud-envs-config-repo" key={repo.id}>{repository(repo.id)}<span>{repo.ref}</span></div>)}</section>}
    {showNetwork && <section><h3>网络</h3><p>{effective.network.type === "disabled" ? "禁用" : effective.network.type === "unrestricted" ? "不受限" : "受限"}</p>{effective.network.packageManagers && <p>允许软件包管理器</p>}{effective.network.hosts.map(host => <p key={host}>{host}</p>)}</section>}
    {effective.cwd != null && <section><h3>工作目录</h3><pre>{effective.cwd}</pre></section>}
    {showScripts && effective.installScript != null && <section><h3>安装脚本</h3><pre>{effective.installScript}</pre></section>}
    {showScripts && effective.startSkill != null && <section><h3>启动技能</h3><pre>{effective.startSkill}</pre></section>}
    <section><h3>密钥</h3>{!effective.secrets.length && <p>暂无密钥。</p>}{effective.secrets.map((secret, index) => <div key={index}><p>{secret.name} · {secret.source} · {secret.target}</p>{secret.domains.map(domain => <p key={domain}>{domain}</p>)}{secret.error && <p role="alert">{secret.error}</p>}</div>)}</section>
  </div>;
}

export type OpenCloudDraft = (session: CloudDraftSession, persisted: boolean) => void;

/** Official 26.1120 virtual base environment (composer-only; has no /v1/environment-configs detail resource). */
const VIRTUAL_BASE_ENVIRONMENT_ID = "asenvcfg_base";

type CloudTab = "environments" | "personal-vault";

interface DetailEditorState {
  name: string;
  description: string;
  shareSettings: "private" | "workspace";
  cwd: string;
  installScript: string;
  startSkill: string;
  network: CloudNetwork;
  repositories: CloudRepository[];
}

function editorStateFromDetail(detail: CloudDetail): DetailEditorState {
  const effective = detail.draft ?? detail;
  return {
    name: detail.name,
    description: detail.description ?? "",
    shareSettings: detail.shareSettings,
    cwd: effective.cwd ?? "",
    installScript: effective.installScript ?? "",
    startSkill: effective.startSkill ?? "",
    network: {
      type: effective.network.type,
      packageManagers: effective.network.packageManagers,
      hosts: [...effective.network.hosts],
    },
    repositories: effective.repositories.map(repo => ({ ...repo })),
  };
}

function sameNetwork(a: CloudNetwork, b: CloudNetwork): boolean {
  if (a.type !== b.type) return false;
  if (a.type !== "restricted") return true;
  return a.packageManagers === b.packageManagers
    && a.hosts.length === b.hosts.length
    && a.hosts.every((host, index) => host === b.hosts[index]);
}

function sameRepos(a: CloudRepository[], b: CloudRepository[]): boolean {
  return a.length === b.length
    && a.every((repo, index) => repo.id === b[index].id && repo.ref === b[index].ref && repo.depth === b[index].depth);
}

export const CloudEnvironmentsView: React.FC<{
  embedded?: boolean; onOpenDraft?: OpenCloudDraft; returnFocusId?: string; onCloseCreate?: () => void;
}> = ({ embedded = false, onOpenDraft, returnFocusId, onCloseCreate }) => {
  const [revision, setRevision] = useState(0);
  const [activeTab, setActiveTab] = useState<CloudTab>("environments");
  const [access, setAccess] = useState<CloudEnvironmentAccess | null>(null);
  const [catalog, setCatalog] = useState<CloudCatalog | null>(null);
  const [names, setNames] = useState<Record<string, RepositoryName>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CloudDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailForm, setDetailForm] = useState<DetailEditorState | null>(null);
  const [hostDraft, setHostDraft] = useState("");
  const [detailSaving, setDetailSaving] = useState(false);
  const [detailSaveError, setDetailSaveError] = useState<string | null>(null);
  const [detailSaveNotice, setDetailSaveNotice] = useState<string | null>(null);
  const [detailRepoPickerOpen, setDetailRepoPickerOpen] = useState(false);
  const [menu, setMenu] = useState<{ item: CloudSummary; left: number; top: number; trigger: HTMLButtonElement } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CloudSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<{ message: string; terminal: boolean } | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const deleteTitleId = useId();
  const deleteSource = useRef<AbortController | null>(null);
  const saveSource = useRef<AbortController | null>(null);
  const source = useRef<AbortController | null>(null);
  const detailSource = useRef<AbortController | null>(null);
  const creating = useRef<AbortController | null>(null);
  const [creatingId, setCreatingId] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [setupPending, setSetupPending] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [setupRepositories, setSetupRepositories] = useState<RepositorySelection[]>([]);
  const createTrigger = useRef<HTMLButtonElement>(null);
  const detailRepoTrigger = useRef<HTMLButtonElement>(null);
  const linkStarted = useRef<AbortController | null>(null);
  const linkDialog = useRef<HTMLDialogElement>(null);
  const linkTitle = useId();
  const returnedFocus = useRef(false);
  const catalogBusy = useRef(false);
  const catalogSequence = useRef(0);
  const noResultRefresh = useRef<string | null>(null);
  const rowTriggers = useRef(new Map<string, HTMLButtonElement>());
  const restoreFocus = useRef<string | null>(null);
  const detailTitle = useRef<HTMLHeadingElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const visible = filterCloudCatalog(catalog?.items ?? [], query, names);

  const canEditItem = (item: Pick<CloudSummary, "shareSettings" | "isOwner">) => Boolean(
    access && (access.rbacEnabled === false || (access.available && (item.shareSettings === "workspace" ? access.canManage : item.isOwner !== false))),
  );
  const canDeleteItem = (item: Pick<CloudSummary, "shareSettings" | "isOwner">) => Boolean(
    canEditItem(item) && !(access?.rbacEnabled === false && item.isOwner === false),
  );

  const readCatalog = async (current: CloudEnvironmentAccess) => {
    const controller = source.current;
    if (!controller || controller.signal.aborted || catalogBusy.current || !current.available) return;
    const sequence = ++catalogSequence.current;
    catalogBusy.current = true; setLoading(true); setError(null);
    try {
      const result = await loadCloudCatalog(current.identity, controller.signal);
      if (controller.signal.aborted || sequence !== catalogSequence.current) return;
      const savedItems = result.items.filter(item => item.id !== VIRTUAL_BASE_ENVIRONMENT_ID);
      setCatalog({ ...result, items: savedItems }); setNames({}); setLoading(false); catalogBusy.current = false;
      const repositoryIds = [...new Set(savedItems.flatMap(item => item.repositories.map(repo => repo.id)))];
      await Promise.all(repositoryIds.map(async id => {
        const name = await loadRepositoryName(id, current.identity, controller.signal);
        if (!controller.signal.aborted && sequence === catalogSequence.current) setNames(value => ({ ...value, [id]: name }));
      }));
    } catch (cause) { if (!controller.signal.aborted && sequence === catalogSequence.current) setError(serviceErrorMessage(cause)); }
    finally { if (!controller.signal.aborted && sequence === catalogSequence.current) { catalogBusy.current = false; setLoading(false); } }
  };
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    const controller = new AbortController(); source.current = controller;
    catalogBusy.current = false; noResultRefresh.current = null;
    setAccess(null); setSetupPending(false); setPickerOpen(false); setSetupRepositories([]);
    setCatalog(null); setNames({}); setLoading(true); setError(null); setSelectedId(null); setDetail(null); setDetailForm(null);
    setDetailError(null); setDetailSaveError(null); setDetailSaveNotice(null); setDetailRepoPickerOpen(false);
    setMenu(null); setDeleteTarget(null); setDeleting(false); setDeleteError(null);
    void (async () => {
      try {
        const stop = await tauriListen("chatgpt-service:invalidated", () => {
          if (disposed) return;
          controller.abort(); detailSource.current?.abort(); creating.current?.abort(); deleteSource.current?.abort(); saveSource.current?.abort();
          setCreatingId(null); setCreateError(null); setDeleting(false); setDeleteTarget(null); setDeleteError(null);
          setDetailSaving(false); setDetailSaveError(null); setDetailSaveNotice(null); setDetailRepoPickerOpen(false);
          if (onCloseCreate) { onCloseCreate(); return; }
          setActiveTab("environments");
          setAccess(null); setPickerOpen(false); setSetupRepositories([]); setCatalog(null); setNames({}); setSelectedId(null); setDetail(null); setDetailForm(null); setMenu(null);
          restoreFocus.current = null; setRevision(value => value + 1);
        });
        if (disposed) { stop(); return; }
        unlisten = stop;
        const current = await readCloudEnvironmentAccess(controller.signal);
        if (controller.signal.aborted) return;
        setAccess(current);
        if (current.available) {
          try { setSetupPending(hasPendingCloudEnvironmentSetup(current.identity)); }
          catch (cause) { setCreateError(serviceErrorMessage(cause)); }
        }
        if (!onCloseCreate && current.available) await readCatalog(current); else setLoading(false);
      } catch (cause) { if (!controller.signal.aborted) { setError(serviceErrorMessage(cause)); setLoading(false); } }
    })();
    return () => { disposed = true; controller.abort(); detailSource.current?.abort(); creating.current?.abort(); deleteSource.current?.abort(); saveSource.current?.abort(); unlisten?.(); };
  }, [revision, onCloseCreate]);
  useEffect(() => { noResultRefresh.current = null; }, [query]);
  useEffect(() => {
    const search = query.trim();
    if (activeTab !== "environments" || !access?.available || !catalog || loading || error || selectedId || !search || visible.length || noResultRefresh.current === search) return;
    const timer = setTimeout(() => { noResultRefresh.current = search; void readCatalog(access); }, 300);
    return () => clearTimeout(timer);
  }, [activeTab, access, catalog, loading, error, selectedId, query, visible.length]);
  useLayoutEffect(() => {
    if (selectedId) detailTitle.current?.focus();
    else if (restoreFocus.current) { rowTriggers.current.get(restoreFocus.current)?.focus(); restoreFocus.current = null; }
  }, [selectedId]);
  useLayoutEffect(() => {
    if (!returnFocusId || returnedFocus.current) return;
    const trigger = rowTriggers.current.get(returnFocusId);
    if (trigger) { trigger.focus(); returnedFocus.current = true; }
  }, [returnFocusId, catalog, loading]);
  useLayoutEffect(() => {
    const dialog = deleteDialogRef.current;
    if (deleteTarget && dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, [deleteTarget]);
  useLayoutEffect(() => {
    if (!menu) return;
    menuRef.current?.querySelector<HTMLButtonElement>("[role=menuitem]:not(:disabled)")?.focus();
    const close = (returnFocus: boolean) => { setMenu(null); if (returnFocus) menu.trigger.focus(); };
    const pointer = (event: PointerEvent) => { if (!menuRef.current?.contains(event.target as Node) && !menu.trigger.contains(event.target as Node)) close(false); };
    const key = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(true); }
      else if (event.key === "Tab") close(false);
      else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>("[role='menuitem']:not(:disabled)") ?? []);
        if (!items.length) return;
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === "Home" ? 0
          : event.key === "End" ? items.length - 1
          : event.key === "ArrowDown" ? (current >= 0 ? (current + 1) % items.length : 0)
          : current >= 0 ? (current - 1 + items.length) % items.length : items.length - 1;
        items[next]?.focus();
      }
    };
    const reposition = () => close(false);
    document.addEventListener("pointerdown", pointer); document.addEventListener("keydown", key);
    window.addEventListener("resize", reposition); window.addEventListener("scroll", reposition, true);
    return () => { document.removeEventListener("pointerdown", pointer); document.removeEventListener("keydown", key); window.removeEventListener("resize", reposition); window.removeEventListener("scroll", reposition, true); };
  }, [menu]);
  const openDetail = async (id: string) => {
    if (!access?.available || source.current?.signal.aborted || id === VIRTUAL_BASE_ENVIRONMENT_ID) return;
    detailSource.current?.abort(); saveSource.current?.abort();
    const controller = new AbortController(); detailSource.current = controller;
    setMenu(null); setSelectedId(id); setDetail(null); setDetailForm(null); setDetailError(null);
    setDetailSaveError(null); setDetailSaveNotice(null); setDetailSaving(false); setHostDraft(""); setDetailRepoPickerOpen(false);
    try {
      const value = parseCloudDetail(await readCloudService("detail", { id }, access.identity, controller.signal), id);
      if (controller.signal.aborted || source.current?.signal.aborted) return;
      setDetail(value);
      setDetailForm(editorStateFromDetail(value));
      const ids = [...new Set((value.draft ?? value).repositories.map(repo => repo.id))];
      await Promise.all(ids.filter(repoId => !names[repoId]).map(async repoId => {
        const name = await loadRepositoryName(repoId, access.identity, controller.signal);
        if (!controller.signal.aborted && !source.current?.signal.aborted) setNames(current => ({ ...current, [repoId]: name }));
      }));
    } catch (cause) { if (!controller.signal.aborted) setDetailError(serviceErrorMessage(cause)); }
  };
  const closeDetail = () => {
    detailSource.current?.abort(); saveSource.current?.abort();
    restoreFocus.current = selectedId; setSelectedId(null); setDetail(null); setDetailForm(null);
    setDetailError(null); setDetailSaveError(null); setDetailSaveNotice(null); setDetailSaving(false); setDetailRepoPickerOpen(false);
  };
  const repositoryLabel = (id: string) => names[id]?.name ?? "未知代码仓库";
  const repository = (id: string) => names[id] ? <span title={repositoryLabel(id)}>{repositoryLabel(id)}</span>
    : <span className="cloud-envs-repo-loading" role="status" aria-label="正在加载代码仓库…"><span /></span>;
  const selected = catalog?.items.find(item => item.id === selectedId);
  const menuCanEdit = menu ? canEditItem(menu.item) : false;
  const menuCanDelete = menu ? canDeleteItem(menu.item) : false;
  const detailCanEdit = detail ? canEditItem(detail) : false;
  const detailBaseline = detail ? editorStateFromDetail(detail) : null;
  const detailDirty = Boolean(detail && detailForm && detailBaseline && (
    detailForm.name.trim() !== detailBaseline.name.trim()
    || detailForm.description !== detailBaseline.description
    || detailForm.shareSettings !== detailBaseline.shareSettings
    || detailForm.cwd !== detailBaseline.cwd
    || detailForm.installScript !== detailBaseline.installScript
    || detailForm.startSkill !== detailBaseline.startSkill
    || !sameNetwork(detailForm.network, detailBaseline.network)
    || !sameRepos(detailForm.repositories, detailBaseline.repositories)
  ));

  const saveDetailChanges = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!detail || !detailForm || !detailBaseline || !detailCanEdit || !detailDirty || detailSaving || !access?.available || source.current?.signal.aborted) return;
    const trimmedName = detailForm.name.trim();
    if (!trimmedName) { setDetailSaveError("环境名称不能为空。"); return; }
    if (detailForm.cwd && !detailForm.cwd.startsWith("/")) { setDetailSaveError("工作目录必须以 / 开头（例如 /workspace）。"); return; }
    saveSource.current?.abort();
    const controller = new AbortController();
    saveSource.current = controller;
    setDetailSaving(true); setDetailSaveError(null); setDetailSaveNotice(null);
    try {
      const metadataChanged = trimmedName !== detailBaseline.name.trim()
        || detailForm.description !== detailBaseline.description
        || detailForm.shareSettings !== detailBaseline.shareSettings;
      const configChanged = detailForm.cwd !== detailBaseline.cwd
        || detailForm.installScript !== detailBaseline.installScript
        || detailForm.startSkill !== detailBaseline.startSkill
        || !sameNetwork(detailForm.network, detailBaseline.network)
        || !sameRepos(detailForm.repositories, detailBaseline.repositories);
      const updated = await updateCloudEnvironmentConfig({
        configId: detail.id,
        ...(detail.draft ? { draftId: detail.draft.id, expectedRevision: detail.draft.revision } : {}),
        ...(configChanged ? { baseVersionId: detail.draft?.baseVersionId ?? detail.versionId } : {}),
        ...(metadataChanged && trimmedName !== detailBaseline.name.trim() ? { name: trimmedName } : {}),
        ...(metadataChanged && detailForm.description !== detailBaseline.description ? { description: detailForm.description } : {}),
        ...(metadataChanged && detailForm.shareSettings !== detailBaseline.shareSettings ? { shareSettings: detailForm.shareSettings } : {}),
        ...(detailForm.cwd !== detailBaseline.cwd ? { cwd: detailForm.cwd } : {}),
        ...(detailForm.installScript !== detailBaseline.installScript ? { installScript: detailForm.installScript } : {}),
        ...(detailForm.startSkill !== detailBaseline.startSkill ? { startSkill: detailForm.startSkill } : {}),
        ...(!sameNetwork(detailForm.network, detailBaseline.network) ? { network: detailForm.network } : {}),
        ...(!sameRepos(detailForm.repositories, detailBaseline.repositories) ? { repositories: detailForm.repositories } : {}),
      }, access.identity, controller.signal);
      if (controller.signal.aborted || source.current?.signal.aborted) return;
      setDetail(updated);
      setDetailForm(editorStateFromDetail(updated));
      setDetailSaveNotice("已保存更改。");
      setCatalog(current => current ? {
        ...current,
        items: current.items.map(item => item.id === updated.id ? {
          ...item,
          name: updated.name,
          description: updated.description,
          shareSettings: updated.shareSettings,
          versionId: updated.versionId,
          versionRevision: updated.versionRevision,
          repositories: (updated.draft ?? updated).repositories,
        } : item),
      } : current);
    } catch (cause) {
      if (!controller.signal.aborted && !source.current?.signal.aborted) {
        setDetailSaveError(serviceErrorMessage(cause));
      }
    } finally {
      if (saveSource.current === controller) saveSource.current = null;
      if (!controller.signal.aborted && !source.current?.signal.aborted) setDetailSaving(false);
    }
  };

  const confirmDelete = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!deleteTarget || deleting || deleteError?.terminal || !access?.available || source.current?.signal.aborted) return;
    const target = deleteTarget;
    deleteSource.current?.abort();
    const controller = new AbortController();
    deleteSource.current = controller;
    setDeleting(true); setDeleteError(null);
    try {
      await deleteCloudEnvironmentConfig(target.id, access.identity, controller.signal);
      if (controller.signal.aborted || source.current?.signal.aborted) return;
      setCatalog(current => current ? { ...current, items: current.items.filter(item => item.id !== target.id) } : current);
      if (selectedId === target.id) { setSelectedId(null); setDetail(null); setDetailForm(null); }
      setDeleteTarget(null);
      setDeleteError(null);
    } catch (cause) {
      if (!controller.signal.aborted && !source.current?.signal.aborted) {
        const status = (cause as { status?: number } | null)?.status;
        const terminal = status === 403 || status === 404 || status === 405;
        setDeleteError({
          message: status === 403 ? "你没有权限删除此环境。" : serviceErrorMessage(cause),
          terminal,
        });
      }
    } finally {
      if (deleteSource.current === controller) deleteSource.current = null;
      if (!controller.signal.aborted && !source.current?.signal.aborted) setDeleting(false);
    }
  };

  const openEdit = async () => {
    if (!menuCanEdit || !menu || !access?.available || !onOpenDraft || creating.current || source.current?.signal.aborted) return;
    const { item, trigger } = menu;
    const controller = new AbortController();
    creating.current = controller;
    setCreatingId(item.id); setCreateError(null); setMenu(null);
    try {
      const pending = pendingCloudPublication(item.id, access.identity)
        ?? pendingCloudReplySession(item.id, access.identity) ?? pendingRepositoryApplySession(item.id, access.identity);
      if (pending) { onOpenDraft(pending, true); return; }
      const repositoryNames = Object.fromEntries(item.repositories.flatMap(({ id }) => names[id]?.name ? [[id, names[id].name]] : []));
      const { session, persisted } = await createCloudDraftSession(item, repositoryNames, access.identity, controller.signal);
      if (!controller.signal.aborted) onOpenDraft(session, persisted);
    } catch (cause) {
      if (!controller.signal.aborted) { setCreateError(serviceErrorMessage(cause)); trigger.focus(); }
    } finally {
      if (creating.current === controller) creating.current = null;
      if (!controller.signal.aborted) setCreatingId(null);
    }
  };
  const openSetup = async (selectedRepos?: RepositorySelection[]) => {
    const canLaunchHere = onCloseCreate ? Boolean(access?.canCreate) : Boolean(access?.available);
    if (!canLaunchHere || !access || !onOpenDraft || creating.current || source.current?.signal.aborted) return;
    let selection = null;
    if (!setupPending) {
      if (access.directCreate === true) {
        selection = { name: "New environment", repositories: [] };
      } else if (access.directCreate === false || !onCloseCreate) {
        if (!selectedRepos) { setPickerOpen(true); return; }
        const name = selectedRepos[0]?.repositoryName;
        if (!name) return;
        selection = { name, repositories: selectedRepos.map(repo => ({ repositoryId: repo.id, name: repo.name, ref: repo.ref })) };
        setSetupRepositories(selectedRepos); setPickerOpen(false);
      } else return;
    }
    const controller = new AbortController();
    creating.current = controller;
    setCreatingId("new-setup"); setCreateError(null);
    try {
      const result = await openCloudEnvironmentSetup(selection, access.identity, controller.signal);
      if (controller.signal.aborted) return;
      if (result?.status === "ready") onOpenDraft(result.session, result.persisted);
      else if (result) setCreateError(result.status === "config_unconfirmed"
        ? "环境创建结果尚未确认，请先核对环境列表。" : "环境已保存，设置会话仍待确认。");
    } catch (cause) {
      if (!controller.signal.aborted) setCreateError(serviceErrorMessage(cause));
    } finally {
      if (creating.current === controller) creating.current = null;
      if (!controller.signal.aborted) {
        setCreatingId(null);
        try { setSetupPending(hasPendingCloudEnvironmentSetup(access.identity)); }
        catch (cause) { setCreateError(serviceErrorMessage(cause)); }
      }
    }
  };
  useEffect(() => {
    const controller = source.current;
    if (!onCloseCreate || loading || error || createError || !access?.canCreate || !controller
      || controller.signal.aborted || linkStarted.current === controller
      || (!setupPending && access.directCreate === null)) return;
    linkStarted.current = controller;
    void openSetup();
  }, [onCloseCreate, loading, error, createError, access, setupPending]);

  const showLinkDialog = !!onCloseCreate && !loading && !pickerOpen && !creatingId
    && (!!error || !!createError || !access?.canCreate || (!setupPending && access.directCreate === null));
  useLayoutEffect(() => {
    const dialog = linkDialog.current;
    if (showLinkDialog) dialog?.showModal();
    return () => dialog?.close();
  }, [showLinkDialog]);

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.nativeEvent?.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey) return;
    const tabs: CloudTab[] = ["environments", "personal-vault"];
    const currentIndex = tabs.indexOf(activeTab);
    const nextIndex = event.key === "Home" ? 0
      : event.key === "End" ? tabs.length - 1
      : event.key === "ArrowRight" ? (currentIndex + 1) % tabs.length
      : event.key === "ArrowLeft" ? (currentIndex - 1 + tabs.length) % tabs.length
      : null;
    if (nextIndex === null) return;
    const nextTab = tabs[nextIndex];
    if (nextTab === "personal-vault" && !access?.available) return;
    event.preventDefault();
    setActiveTab(nextTab);
    document.getElementById(`cloud-tab-${nextTab}`)?.focus();
  };

  const addNetworkHost = () => {
    const host = hostDraft.trim().toLowerCase();
    if (!host || !detailForm) return;
    if (!detailForm.network.hosts.includes(host)) {
      setDetailForm({
        ...detailForm,
        network: { ...detailForm.network, hosts: [...detailForm.network.hosts, host] },
      });
      setDetailSaveNotice(null);
      setDetailSaveError(null);
    }
    setHostDraft("");
  };

  const picker = pickerOpen && access?.available && source.current && <CloudRepositoryDialog create original={setupRepositories} initial={setupRepositories}
    identity={access.identity} scope={source.current.signal} onClose={onCloseCreate ?? (() => setPickerOpen(false))}
    onRestoreFocus={() => createTrigger.current?.focus()} onSave={selectedRepos => void openSetup(selectedRepos)} />;
  const detailRepoInitial: RepositorySelection[] = (detailForm?.repositories ?? []).map(repo => ({
    id: repo.id,
    name: names[repo.id]?.name ?? repo.id,
    ref: repo.ref,
    ...(repo.depth == null ? {} : { depth: repo.depth }),
  }));
  const detailRepoPicker = detailRepoPickerOpen && detailForm && access?.available && source.current && (
    <CloudRepositoryDialog
      original={detailRepoInitial}
      initial={detailRepoInitial}
      identity={access.identity}
      scope={source.current.signal}
      onClose={() => setDetailRepoPickerOpen(false)}
      onRestoreFocus={() => detailRepoTrigger.current?.focus()}
      onSave={selectedRepos => {
        setDetailRepoPickerOpen(false);
        setNames(current => {
          const next = { ...current };
          for (const repo of selectedRepos) next[repo.id] = { name: repo.name, error: null };
          return next;
        });
        setDetailForm(current => current ? {
          ...current,
          repositories: selectedRepos.map(repo => ({
            id: repo.id,
            ref: repo.ref,
            ...(repo.depth == null ? {} : { depth: repo.depth }),
          })),
        } : current);
        setDetailSaveNotice(null);
        setDetailSaveError(null);
      }}
    />
  );

  if (onCloseCreate) return <div className="cloud-envs-page">
    {!pickerOpen && !showLinkDialog && <p className="cloud-envs-state" role="status">{loading ? "正在加载…" : "正在启动设置…"}</p>}
    {showLinkDialog && <dialog ref={linkDialog} className="cloud-draft-domain-dialog" aria-labelledby={linkTitle}
      onCancel={event => { event.preventDefault(); onCloseCreate(); }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === "Escape" && (event.nativeEvent?.isComposing || event.keyCode === 229)) event.preventDefault();
      }}>
      <div><h3 id={linkTitle}>{createError ? "无法启动云端环境设置" : "云环境不可用"}</h3>
        <p>{createError ?? error ?? "此工作空间无法设置云环境"}</p>
        <footer className="cloud-envs-footer">
          {error && <button type="button" onClick={() => setRevision(value => value + 1)}>重试</button>}
          {createError && access?.canCreate && <button type="button" onClick={() => void openSetup(setupRepositories.length ? setupRepositories : undefined)}>重试</button>}
          <button type="button" autoFocus onClick={onCloseCreate}>关闭</button>
        </footer>
      </div>
    </dialog>}
    {picker}
  </div>;

  return <div className={`cloud-envs-page${embedded ? " cloud-envs-embedded" : ""}`}>
    <div className="cloud-envs-content">
      {selectedId ? <>
        <nav className="cloud-envs-breadcrumb" aria-label="环境导航"><button type="button" onClick={closeDetail}>环境</button><ChevronRight size={14} /><span>{detailForm?.name ?? detail?.name ?? selected?.name}</span></nav>
        <h2 ref={detailTitle} tabIndex={-1} className="cloud-envs-detail-title">{detailForm?.name ?? detail?.name ?? selected?.name}</h2>
        {!detail ? <div className="cloud-envs-state" role={detailError ? "alert" : "status"}>{detailError ? <><span>未能加载环境</span><p>{detailError}</p><button type="button" onClick={() => void openDetail(selectedId)}>重试</button></> : "正在载入环境…"}<button type="button" onClick={closeDetail}>取消</button></div> : detailCanEdit && detailForm ? <form className="cloud-envs-edit-form" onSubmit={event => void saveDetailChanges(event)}>
          <div aria-label="环境设置" className="cloud-envs-config">
            <section className="cloud-envs-field-group">
              <label className="cloud-envs-field">
                <span>名称</span>
                <input
                  type="text"
                  maxLength={128}
                  disabled={detailSaving}
                  value={detailForm.name}
                  onChange={event => { setDetailForm({ ...detailForm, name: event.target.value }); setDetailSaveNotice(null); setDetailSaveError(null); }}
                />
              </label>
              <label className="cloud-envs-field">
                <span>描述</span>
                <input
                  type="text"
                  maxLength={512}
                  placeholder="可选，描述该环境的用途"
                  disabled={detailSaving}
                  value={detailForm.description}
                  onChange={event => { setDetailForm({ ...detailForm, description: event.target.value }); setDetailSaveNotice(null); setDetailSaveError(null); }}
                />
              </label>
              <label className="cloud-envs-field">
                <span>共享</span>
                <select
                  disabled={detailSaving || !access?.canManage}
                  value={detailForm.shareSettings}
                  onChange={event => { setDetailForm({ ...detailForm, shareSettings: event.target.value as "private" | "workspace" }); setDetailSaveNotice(null); setDetailSaveError(null); }}
                >
                  <option value="private">私有</option>
                  {access?.canManage && <option value="workspace">共享给工作区</option>}
                </select>
              </label>
            </section>

            <section>
              <div className="cloud-envs-section-head">
                <h3>代码仓库</h3>
                <button ref={detailRepoTrigger} type="button" className="cloud-vault-btn" disabled={detailSaving} onClick={() => setDetailRepoPickerOpen(true)}>编辑仓库</button>
              </div>
              {detailForm.repositories.length === 0 ? <p>暂未关联代码仓库。</p> : detailForm.repositories.map(repo => (
                <div className="cloud-envs-config-repo" key={repo.id}>{repository(repo.id)}<span>{repo.ref}</span></div>
              ))}
            </section>

            <section>
              <h3>网络</h3>
              <div className="cloud-envs-field">
                <select
                  aria-label="网络访问策略"
                  disabled={detailSaving}
                  value={detailForm.network.type}
                  onChange={event => {
                    const nextType = event.target.value as CloudNetwork["type"];
                    setDetailForm({
                      ...detailForm,
                      network: nextType === "restricted"
                        ? { type: "restricted", packageManagers: detailForm.network.packageManagers, hosts: detailForm.network.hosts }
                        : { type: nextType, packageManagers: false, hosts: [] },
                    });
                    setDetailSaveNotice(null); setDetailSaveError(null);
                  }}
                >
                  <option value="disabled">禁用</option>
                  <option value="restricted">受限</option>
                  <option value="unrestricted">不受限</option>
                </select>
              </div>
              {detailForm.network.type === "restricted" && <div className="cloud-envs-network-restricted">
                <label className="cloud-vault-check-row">
                  <input
                    type="checkbox"
                    disabled={detailSaving}
                    checked={detailForm.network.packageManagers}
                    onChange={event => {
                      setDetailForm({ ...detailForm, network: { ...detailForm.network, packageManagers: event.target.checked } });
                      setDetailSaveNotice(null); setDetailSaveError(null);
                    }}
                  />
                  <span>允许软件包管理器</span>
                </label>
                <div className="cloud-envs-host-list">
                  {detailForm.network.hosts.map(host => (
                    <span className="cloud-envs-host-chip" key={host}>
                      <span>{host}</span>
                      <button
                        type="button"
                        aria-label={`移除域名 ${host}`}
                        disabled={detailSaving}
                        onClick={() => {
                          setDetailForm({
                            ...detailForm,
                            network: { ...detailForm.network, hosts: detailForm.network.hosts.filter(item => item !== host) },
                          });
                          setDetailSaveNotice(null); setDetailSaveError(null);
                        }}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="cloud-envs-host-add">
                  <input
                    type="text"
                    placeholder="添加允许域名，例如 api.github.com"
                    disabled={detailSaving}
                    value={hostDraft}
                    onChange={event => setHostDraft(event.target.value)}
                    onKeyDown={event => {
                      if (event.key === "Enter" && !event.nativeEvent?.isComposing) {
                        event.preventDefault();
                        addNetworkHost();
                      }
                    }}
                  />
                  <button type="button" className="cloud-vault-btn" disabled={detailSaving || !hostDraft.trim()} onClick={addNetworkHost}>添加</button>
                </div>
              </div>}
            </section>

            <section>
              <h3>工作目录</h3>
              <input
                type="text"
                className="cloud-vault-mono-input"
                placeholder="/workspace"
                disabled={detailSaving}
                value={detailForm.cwd}
                onChange={event => { setDetailForm({ ...detailForm, cwd: event.target.value }); setDetailSaveNotice(null); setDetailSaveError(null); }}
              />
            </section>

            <section>
              <h3>安装脚本</h3>
              <textarea
                className="cloud-envs-code-input"
                rows={4}
                placeholder="例如 npm ci"
                disabled={detailSaving}
                value={detailForm.installScript}
                onChange={event => { setDetailForm({ ...detailForm, installScript: event.target.value }); setDetailSaveNotice(null); setDetailSaveError(null); }}
              />
            </section>

            <section>
              <h3>启动技能</h3>
              <input
                type="text"
                className="cloud-vault-mono-input"
                placeholder="可选"
                disabled={detailSaving}
                value={detailForm.startSkill}
                onChange={event => { setDetailForm({ ...detailForm, startSkill: event.target.value }); setDetailSaveNotice(null); setDetailSaveError(null); }}
              />
            </section>

            <section>
              <h3>密钥</h3>
              {!(detail.draft ?? detail).secrets.length && <p>暂无密钥。</p>}
              {(detail.draft ?? detail).secrets.map((secret, index) => (
                <div key={index}>
                  <p>{secret.name} · {secret.source} · {secret.target}</p>
                  {secret.domains.map(domain => <p key={domain}>{domain}</p>)}
                  {secret.error && <p role="alert">{secret.error}</p>}
                </div>
              ))}
            </section>
          </div>
          {detailSaveError && <p role="alert" className="cloud-vault-field-error">{detailSaveError}</p>}
          {detailSaveNotice && <p role="status" className="cloud-envs-save-notice">{detailSaveNotice}</p>}
          <footer className="cloud-envs-footer">
            <button type="button" disabled={detailSaving} onClick={closeDetail}>取消</button>
            <button type="submit" className="cloud-envs-save-primary" disabled={!detailDirty || detailSaving}>
              {detailSaving ? "正在保存…" : "保存更改"}
            </button>
          </footer>
        </form> : <>
          {renderCloudEnvironmentFields({ detail, repository })}
          <footer className="cloud-envs-footer">
            <button type="button" onClick={closeDetail}>取消</button>
            <button type="button" disabled title="当前账号对此环境仅具有只读权限">保存更改</button>
          </footer>
        </>}
      </> : <>
        <header className="cloud-envs-page-header">
          {embedded ? <h1>Codex 云端</h1> : <h2>Codex 云端</h2>}
          <p>{activeTab === "personal-vault"
            ? "保存你自己的环境变量和网络密钥，以便在云端任务中使用"
            : "设置云端环境，为 Codex 在你的项目中开展工作提供所需的代码仓库、工具和设置"}</p>
        </header>
        <div className="cloud-envs-controls">
          <div className="cloud-envs-tabs" role="tablist" aria-label="Codex 云端设置">
            <button
              id="cloud-tab-environments"
              type="button"
              role="tab"
              aria-selected={activeTab === "environments"}
              tabIndex={activeTab === "environments" ? 0 : -1}
              onKeyDown={handleTabKeyDown}
              onClick={() => setActiveTab("environments")}
            >
              环境
            </button>
            <button
              id="cloud-tab-personal-vault"
              type="button"
              role="tab"
              aria-selected={activeTab === "personal-vault"}
              tabIndex={activeTab === "personal-vault" ? 0 : -1}
              disabled={!access?.available}
              title={!access?.available ? "需要登录并启用云端环境" : undefined}
              onKeyDown={handleTabKeyDown}
              onClick={() => setActiveTab("personal-vault")}
            >
              个人保险库
            </button>
          </div>
          {activeTab === "environments" && (
            <div className="cloud-envs-toolbar">
              <label className="cloud-envs-search" data-disabled={!access?.available ? "true" : undefined}>
                <Search size={16} aria-hidden="true" />
                <input
                  aria-label="搜索环境"
                  maxLength={128}
                  placeholder="搜索"
                  disabled={!access?.available}
                  title={!access?.available ? "需要登录并启用云端环境" : undefined}
                  value={query}
                  onChange={event => setQuery(event.target.value.slice(0, 128))}
                />
              </label>
              <button type="button" className="cloud-envs-create"
                ref={createTrigger} aria-haspopup={!setupPending && access?.directCreate !== true ? "dialog" : undefined}
                disabled={!access?.available || !onOpenDraft || !!creatingId}
                title={!access?.available ? "需要登录并启用云端环境" : undefined}
                onClick={() => void openSetup()}>
                <Plus size={16} aria-hidden="true" />{setupPending ? "继续创建环境" : "创建环境"}
              </button>
            </div>
          )}
        </div>
        {activeTab === "personal-vault" ? (
          access?.available && source.current ? (
            <CloudPersonalVault identity={access.identity} environments={catalog?.items ?? []} scope={source.current.signal} />
          ) : loading ? (
            <p className="cloud-envs-state" role="status">正在加载个人保险库…</p>
          ) : (
            <p className="cloud-envs-state" role="status">请登录并启用云端环境后管理个人保险库。</p>
          )
        ) : <>
          {loading && <p className="cloud-envs-state" role="status">正在加载已保存的环境…</p>}
          {creatingId && <p className="cloud-envs-state" role="status">{creatingId === "new-setup" ? "正在启动设置…" : "正在创建环境草稿…"}</p>}
          {createError && <p className="cloud-envs-state" role="alert">{createError}</p>}
          {error && <section className="cloud-envs-state" role="alert"><span>无法加载已保存的环境</span><p>{error}</p><button type="button" onClick={() => setRevision(value => value + 1)}>重试</button></section>}
          {access && !access.available && !loading && <p className="cloud-envs-state" role="status">此工作空间无法设置云环境</p>}
          {access?.available && catalog && !loading && !error && <section className="cloud-envs-list" aria-label="已保存的环境">
            {visible.length > 0 && <div className="cloud-envs-columns"><span>环境</span><span>共享</span><span /></div>}
            {visible.map(item => <div className="cloud-envs-row" key={item.id}>
              <div className="cloud-envs-row-label cloud-envs-row-clickable" onClick={() => void openDetail(item.id)}>
                <div className="cloud-envs-row-info">
                  <div className="cloud-envs-name">
                    <span title={item.name}>{item.name}</span>
                    {item.versionRevision === 1 && <span className="cloud-envs-unpublished" title="发布后即可使用">未发布</span>}
                  </div>
                  {item.description && <span className="cloud-envs-description" title={item.description}>{item.description}</span>}
                  <div className="cloud-envs-repositories">
                    {item.repositories[0] && repository(item.repositories[0].id)}
                    {item.repositories.length > 1 && <span className="cloud-envs-more-repos" tabIndex={0} title={item.repositories.slice(1).map(repo => repositoryLabel(repo.id)).join("\n")}>+{item.repositories.length - 1} 个仓库</span>}
                  </div>
                </div>
                <span className="cloud-envs-sharing">{cloudSharingLabel(item)}</span>
              </div>
              <button type="button" className="cloud-envs-actions" aria-label={`针对 ${item.name} 的操作`} aria-haspopup="menu" aria-expanded={menu?.item.id === item.id} ref={node => { if (node) rowTriggers.current.set(item.id, node); else rowTriggers.current.delete(item.id); }} onClick={event => { const trigger = event.currentTarget; const rect = trigger.getBoundingClientRect(); setMenu(menu?.item.id === item.id ? null : { item, trigger, left: Math.max(8, Math.min(rect.right - 220, window.innerWidth - 228)), top: rect.bottom + 128 < window.innerHeight ? rect.bottom + 4 : Math.max(8, rect.top - 124) }); }}><Ellipsis size={16} /></button>
            </div>)}
            {!visible.length && <p className="cloud-envs-state" role="status">{query.trim() ? "没有匹配的环境" : "暂无已保存的环境"}</p>}
          </section>}
        </>}
      </>}
    </div>
    {picker}
    {detailRepoPicker}
    {deleteTarget && <dialog
      ref={deleteDialogRef}
      className="cloud-vault-dialog"
      aria-labelledby={deleteTitleId}
      onCancel={event => { event.preventDefault(); if (!deleting) { setDeleteTarget(null); setDeleteError(null); } }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === "Escape" && (event.nativeEvent?.isComposing || event.keyCode === 229 || deleting)) event.preventDefault();
      }}
    >
      <form className="cloud-vault-form" onSubmit={event => void confirmDelete(event)}>
        <h3 id={deleteTitleId}>删除 {deleteTarget.name}？</h3>
        <p className="cloud-vault-dialog-desc">这会为拥有访问权限的所有人移除此已保存的环境。现有聊天和正在运行的环境仍将保留。</p>
        {deleteError && <p role="alert" className="cloud-vault-field-error">{deleteError.message}</p>}
        <footer className="cloud-vault-dialog-footer">
          <button type="button" className="cloud-vault-btn" disabled={deleting} onClick={() => { setDeleteTarget(null); setDeleteError(null); }}>
            {deleteError?.terminal ? "关闭" : "取消"}
          </button>
          {!deleteError?.terminal && (
            <button type="submit" className="cloud-vault-btn cloud-vault-btn-danger-solid" disabled={deleting}>
              {deleting ? "删除中…" : deleteError ? "重试" : "删除环境"}
            </button>
          )}
        </footer>
      </form>
    </dialog>}
    {menu && createPortal(<div ref={menuRef} className="cloud-envs-menu" role="menu" aria-label={`针对 ${menu.item.name} 的操作`} style={{ left: menu.left, top: menu.top }}>
      {menuCanEdit && <button type="button" role="menuitem" disabled={!onOpenDraft || !!creatingId} onClick={() => void openEdit()}>{menu.item.versionRevision === 1 ? "继续设置" : "编辑"}</button>}
      <button type="button" role="menuitem" onClick={() => void openDetail(menu.item.id)}>查看</button>
      <button type="button" role="menuitem" className="cloud-envs-menu-danger" disabled={!menuCanDelete} title={!menuCanDelete ? "当前账号无权删除此环境" : undefined} onClick={() => { const item = menu.item; setMenu(null); setDeleteError(null); setDeleteTarget(item); }}>删除环境</button>
    </div>, document.body)}
  </div>;
};
