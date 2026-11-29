import React, { useEffect, useRef, useState } from "react";
import { isTauriRuntime, tauriInvoke } from "../bridge";
import {
  ENVIRONMENT_SVG_PATHS,
  LOCAL_ENVIRONMENTS_DOCS_URL,
  SETUP_ENV_VARS,
  environmentDraft,
  environmentDraftError,
  environmentFromDraft,
  environmentIconOptions,
  environmentPlatformLabels,
  environmentPlatforms,
  environmentSourceFolderName,
  getLocalEnvironmentSelection,
  lifecyclePreview,
  lifecycleScriptPlaceholder,
  listLocalEnvironments,
  localEnvironmentAction,
  readLocalEnvironment,
  saveLocalEnvironment,
  selectLocalEnvironment,
  type EnvironmentDraft,
  type EnvironmentIcon,
  type EnvironmentList,
  type EnvironmentPlatform,
  type EnvironmentSelection,
  type EnvironmentSnapshot,
} from "../localEnvironments";
import {
  environmentActionItems,
  environmentActionRequest,
  getEnvironmentRuntime,
  selectEnvironmentRuntime,
  type EnvironmentActionRunRequest,
} from "../environmentActions";
import { cancelNavigation, deferNavigation, takeNavigation, type NavigationAction } from "../navigationContinuation";
import "./LocalEnvironmentSettings.css";

type Project = { path: string; name: string };
type Guard = (action: () => void) => boolean;
type Catalog = { list?: EnvironmentList; selection?: EnvironmentSelection; loading: boolean; error?: string; selectionError?: string };
type View = { project: Project; snapshot: EnvironmentSnapshot | null; requestedPath?: string; editing: boolean; draft: EnvironmentDraft | null; initial: EnvironmentDraft | null };

function SvgIcon({ size = 16, viewBox, paths, className }: { size?: number; viewBox?: string; paths: string | readonly string[]; className?: string }) {
  const list = typeof paths === "string" ? [paths] : paths;
  return (
    <svg width={size} height={size} viewBox={viewBox ?? `0 0 ${size} ${size}`} fill="none" className={className} aria-hidden="true">
      {list.map((d, idx) => <path key={idx} d={d} fill="currentColor" fillRule="evenodd" clipRule="evenodd" />)}
    </svg>
  );
}

function ActionGlyph({ icon, size = 16 }: { icon: EnvironmentIcon | null | undefined; size?: 16 | 20 }) {
  const key = icon ?? "tool";
  const paths = size === 20 ? ENVIRONMENT_SVG_PATHS.action20[key] : ENVIRONMENT_SVG_PATHS.action16[key];
  return <SvgIcon size={size} paths={paths} />;
}

export function LocalEnvironmentSettings({ cwd, projects, connectionIdentity = "local", onRunCommand, onRunEnvironmentAction, environmentTarget, onNavigationGuardChange, onAddProject }: {
  cwd: string; projects?: Project[]; connectionIdentity?: string; onRunCommand: (cwd: string, command: string) => void | Promise<void>;
  onNavigationGuardChange?: (guard: Guard | null) => void; onAddProject?: () => void;
  environmentTarget?: { id: string; cwd: string; configPath: string | null; edit?: boolean };
  onRunEnvironmentAction?: (request: EnvironmentActionRunRequest) => Promise<void>;
}) {
  const targetProject = environmentTarget?.cwd ? { path: environmentTarget.cwd, name: environmentSourceFolderName(environmentTarget.cwd) } : null;
  const projectList = [...new Map([...(projects ?? (cwd ? [{ path: cwd, name: environmentSourceFolderName(cwd) }] : [])), ...(targetProject ? [targetProject] : [])].map(project => [project.path, project])).values()];
  const projectKey = JSON.stringify(projectList), context = JSON.stringify([projectKey, connectionIdentity]);

  const [catalogs, setCatalogs] = useState<Record<string, Catalog>>({});
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});
  const [inherited, setInherited] = useState<Record<string, boolean>>({});
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [selectionFailed, setSelectionFailed] = useState(false);
  const [saveConflict, setSaveConflict] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [setupPlatform, setSetupPlatform] = useState<"default" | EnvironmentPlatform>("default");
  const [cleanupPlatform, setCleanupPlatform] = useState<"default" | EnvironmentPlatform>("default");
  const [varsOpen, setVarsOpen] = useState(false);
  const [openIconPicker, setOpenIconPicker] = useState<string | null>(null);
  const [openCommands, setOpenCommands] = useState<Record<number, boolean>>({});
  const [confirmation, setConfirmation] = useState(false);

  const current = useRef(view); current.current = view;
  const currentContext = useRef(context); currentContext.current = context;
  const generation = useRef(0), detailRequest = useRef(0), mounted = useRef(false), operation = useRef(false), actionId = useRef(0);
  const requests = useRef(new Map<string, number>()), pendingAction = useRef<NavigationAction | null>(null);
  const dialog = useRef<HTMLDialogElement>(null), keepEditing = useRef<HTMLButtonElement>(null), nameInput = useRef<HTMLInputElement>(null);
  const varsRef = useRef<HTMLDivElement>(null), varsTriggerRef = useRef<HTMLButtonElement>(null);
  const iconTriggerRefs = useRef(new Map<string, HTMLButtonElement>()), iconMenuRef = useRef<HTMLDivElement>(null);
  const rowButtons = useRef(new Map<string, HTMLButtonElement>()), lastOpenedRowKey = useRef<string | null>(null);
  const discardComposing = useRef(false);

  const updateView = (next: View | null) => { current.current = next; setView(next); };
  const valid = (ticket: number, key: string) => mounted.current && generation.current === ticket && currentContext.current === key;
  const focusEditor = () => { const ticket = generation.current, key = currentContext.current; requestAnimationFrame(() => { if (valid(ticket, key)) nameInput.current?.focus(); }); };
  const restoreListFocus = () => {
    const rowKey = lastOpenedRowKey.current;
    if (!rowKey) return;
    const ticket = generation.current, key = currentContext.current;
    requestAnimationFrame(() => {
      if (!valid(ticket, key) || current.current !== null) return;
      const target = rowButtons.current.get(rowKey);
      if (target && target.isConnected !== false) target.focus();
    });
  };
  const isDirty = (value: View | null = current.current) => Boolean(value?.editing && (!value.snapshot || Boolean(value.snapshot.schemaError) || JSON.stringify(value.draft) !== JSON.stringify(value.initial)));
  const dirty = () => isDirty(current.current);
  const guard: Guard = action => {
    if (operation.current) return false;
    if (!dirty()) return true;
    deferNavigation(pendingAction, action); setConfirmation(true); return false;
  };
  const navigate = (action: () => void) => { if (guard(action)) action(); };
  const resetTransient = () => { setError(null); setMessage(null); setSelectionFailed(false); setSaveConflict(false); setSaveFailed(false); setVarsOpen(false); setOpenIconPicker(null); };
  const back = () => navigate(() => { detailRequest.current++; updateView(null); resetTransient(); restoreListFocus(); });

  const loadProject = async (project: Project) => {
    const ticket = generation.current, key = currentContext.current, request = (requests.current.get(project.path) ?? 0) + 1;
    requests.current.set(project.path, request);
    setCatalogs(previous => ({ ...previous, [project.path]: { ...previous[project.path], loading: true, error: undefined, selectionError: undefined } }));
    const runtime = onRunEnvironmentAction ? getEnvironmentRuntime(project.path) : null;
    const [list, selection] = await Promise.allSettled([
      runtime ? runtime.then(value => value.list) : listLocalEnvironments(project.path),
      runtime ? runtime.then(value => value.selection) : getLocalEnvironmentSelection(project.path),
    ]);
    if (!valid(ticket, key) || requests.current.get(project.path) !== request) return;
    setCatalogs(previous => ({
      ...previous,
      [project.path]: {
        ...previous[project.path],
        loading: false,
        ...(list.status === "fulfilled" ? { list: list.value } : { error: String(list.reason) }),
        ...(selection.status === "fulfilled" ? { selection: selection.value } : { selectionError: String(selection.reason) }),
      },
    }));
  };

  const loadDetail = async (project: Project, configPath: string, editing = false) => {
    const ticket = generation.current, key = context, request = ++detailRequest.current;
    updateView({ project, snapshot: null, requestedPath: configPath, editing: false, draft: null, initial: null });
    resetTransient();
    setLoadingDetail(true);
    setOpenCommands({});
    try {
      const snapshot = await readLocalEnvironment(project.path, configPath);
      if (valid(ticket, key) && request === detailRequest.current) {
        const draft = editing ? environmentDraft(snapshot.environment) : null;
        updateView({ project, snapshot, editing, draft, initial: draft });
        if (editing) focusEditor();
      }
    } catch (cause) {
      if (valid(ticket, key) && request === detailRequest.current) setError(`无法加载此环境文件：${String(cause)}`);
    } finally {
      if (valid(ticket, key) && request === detailRequest.current) setLoadingDetail(false);
    }
  };

  useEffect(() => {
    mounted.current = true;
    generation.current++;
    detailRequest.current++;
    operation.current = false;
    setBusy(false);
    setLoadingDetail(false);
    setCatalogs({});
    resetTransient();
    setConfirmation(false);
    cancelNavigation(pendingAction);
    if (!dirty()) { lastOpenedRowKey.current = null; updateView(null); }
    projectList.forEach(project => { void loadProject(project); });
    return () => { mounted.current = false; generation.current++; detailRequest.current++; operation.current = false; cancelNavigation(pendingAction); };
  }, [context]);

  useEffect(() => { onNavigationGuardChange?.(guard); return () => onNavigationGuardChange?.(null); }, [context, onNavigationGuardChange]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => { if (dirty() || operation.current) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);
  useEffect(() => {
    const element = dialog.current;
    discardComposing.current = false;
    if (confirmation) {
      if (!element?.open) element?.showModal();
      keepEditing.current?.focus();
    } else {
      element?.close();
    }
    return () => {
      discardComposing.current = false;
      element?.close();
    };
  }, [confirmation]);

  useEffect(() => {
    if (!openIconPicker) return;
    const items = Array.from(iconMenuRef.current?.querySelectorAll?.<HTMLButtonElement>('[role="menuitemradio"]') ?? []);
    if (!items.length) return;
    const activeItem = items.find(item => item.getAttribute?.("aria-checked") === "true") ?? items[0];
    activeItem?.focus();
  }, [openIconPicker]);

  useEffect(() => {
    if ((!varsOpen && !openIconPicker) || typeof document === "undefined") return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (varsOpen && varsRef.current && !varsRef.current.contains(target)) setVarsOpen(false);
      if (openIconPicker && !(target instanceof Element && target.closest(".local-environment-icon-picker"))) setOpenIconPicker(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        const activeIconId = openIconPicker;
        const wasVarsOpen = varsOpen;
        setVarsOpen(false);
        setOpenIconPicker(null);
        if (activeIconId) iconTriggerRefs.current.get(activeIconId)?.focus();
        else if (wasVarsOpen) varsTriggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("pointerdown", onPointerDown); document.removeEventListener("keydown", onKeyDown); };
  }, [varsOpen, openIconPicker]);

  const edit = () => {
    if (!current.current?.snapshot) return;
    const draft = environmentDraft(current.current.snapshot.environment);
    updateView({ ...current.current, editing: true, draft, initial: draft });
    resetTransient();
    focusEditor();
  };

  const create = (project: Project) => navigate(() => {
    detailRequest.current++;
    lastOpenedRowKey.current = null;
    const draft = environmentDraft();
    updateView({ project, snapshot: null, editing: true, draft, initial: null });
    setLoadingDetail(false);
    resetTransient();
    setSetupPlatform("default");
    setCleanupPlatform("default");
    focusEditor();
  });

  const appliedTarget = useRef<string | null>(null);
  useEffect(() => {
    const targetKey = environmentTarget ? JSON.stringify([context, environmentTarget.id]) : null;
    if (!environmentTarget || operation.current || appliedTarget.current === targetKey) return;
    appliedTarget.current = targetKey;
    detailRequest.current++;
    const project = projectList.find(project => project.path === environmentTarget.cwd);
    if (!project) return;
    if (environmentTarget.configPath === null) create(project);
    else navigate(() => { void loadDetail(project, environmentTarget.configPath!, !!environmentTarget.edit); });
  }, [environmentTarget?.id, context, busy]);

  const selectForProject = async (project: Project, configPath: string | null) => {
    if (!onRunEnvironmentAction) return selectLocalEnvironment(project.path, configPath);
    await selectEnvironmentRuntime(project.path, configPath);
    const runtime = await getEnvironmentRuntime(project.path);
    if (!runtime.selection.explicit || runtime.selection.configPath !== configPath) throw Error("环境选择读回不一致，请重试");
    return runtime.selection;
  };

  const change = (draft: EnvironmentDraft) => {
    if (!operation.current && current.current) {
      updateView({ ...current.current, draft });
      setError(null);
      setMessage(null);
      setSaveConflict(false);
      setSaveFailed(false);
    }
  };

  const select = async (project: Project, configPath: string | null) => {
    if (operation.current) return false;
    const ticket = generation.current, key = context;
    operation.current = true;
    setBusy(true);
    setError(null);
    try {
      const selection = await selectForProject(project, configPath);
      if (!valid(ticket, key)) return false;
      setCatalogs(previous => ({ ...previous, [project.path]: { ...previous[project.path], selection, loading: false, selectionError: undefined } }));
      setSelectionFailed(false);
      setMessage(configPath ? "已选择本地环境" : "已选择不使用环境");
      return true;
    } catch (cause) {
      if (valid(ticket, key)) setError(`无法选择环境：${String(cause)}`);
      return false;
    } finally {
      if (valid(ticket, key)) { operation.current = false; setBusy(false); }
    }
  };

  const save = async () => {
    const editor = current.current;
    if (operation.current || !editor?.editing || !editor.draft || !projectList.some(project => project.path === editor.project.path)) return false;
    const validation = environmentDraftError(editor.draft);
    if (validation) { setError(validation); return false; }
    const ticket = generation.current, key = context;
    operation.current = true;
    setBusy(true);
    setError(null);
    setMessage(null);
    setSaveConflict(false);
    setSaveFailed(false);
    try {
      const saved = await saveLocalEnvironment(editor.project.path, editor.snapshot?.path ?? null, environmentFromDraft(editor.draft), editor.snapshot?.expectedContent ?? null);
      if (!valid(ticket, key)) return false;
      if (!saved.exists || saved.schemaError || !saved.environment) throw Error(saved.schemaError || "保存读回未返回有效环境");
      updateView({ project: editor.project, snapshot: saved, editing: false, draft: null, initial: null });
      setMessage("已保存本地环境");
      try {
        const selection = await selectForProject(editor.project, saved.path);
        if (!valid(ticket, key)) return false;
        setCatalogs(previous => ({ ...previous, [editor.project.path]: { ...previous[editor.project.path], selection, loading: false } }));
        setSelectionFailed(false);
      } catch (cause) {
        if (valid(ticket, key)) {
          setSelectionFailed(true);
          setError(`已保存环境文件，但无法选中它：${String(cause)}`);
          void loadProject(editor.project);
        }
        return false;
      }
      if (valid(ticket, key)) void loadProject(editor.project);
      return true;
    } catch (cause) {
      if (valid(ticket, key)) {
        const detail = String(cause);
        const conflict = /conflict|已被其他程序修改|磁盘更新/i.test(detail);
        setSaveConflict(conflict);
        setSaveFailed(!conflict);
        setError(conflict ? `该环境文件已在磁盘更新，请先放弃当前编辑后再重新保存（${detail}）` : `无法保存环境：${detail}`);
      }
      return false;
    } finally {
      if (valid(ticket, key)) { operation.current = false; setBusy(false); }
    }
  };

  const discardAndReload = async () => {
    const editor = current.current;
    if (!editor || operation.current) return;
    if (editor.snapshot) await loadDetail(editor.project, editor.snapshot.path, true);
    else updateView(null);
  };

  const run = async (index: number) => {
    const detail = current.current;
    if (operation.current || !detail?.snapshot?.exists || detail.snapshot.schemaError || dirty()) return;
    const ticket = generation.current, key = context;
    operation.current = true;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (onRunEnvironmentAction) {
        const runtime = await getEnvironmentRuntime(detail.project.path);
        if (!valid(ticket, key)) return;
        if (!runtime.selected || runtime.selected.path !== detail.snapshot.path) throw Error("请先选择此环境，再运行动作");
        if (runtime.selected.content !== detail.snapshot.content) throw Error("环境文件已变化，请重新读取后再运行");
        const item = environmentActionItems(runtime.selected, runtime.platform).find(item => item.index === index);
        if (!item) throw Error("此动作不适用于当前平台或已不存在");
        await onRunEnvironmentAction(environmentActionRequest(`settings:${detail.project.path}`, detail.project.path, runtime.selected, item));
      } else {
        const command = await localEnvironmentAction(detail.project.path, detail.snapshot.path, detail.snapshot.content, index);
        if (!valid(ticket, key)) return;
        await onRunCommand(detail.snapshot.cwd, command);
      }
      if (valid(ticket, key)) setMessage("操作已发送到终端，请查看执行输出。");
    } catch (cause) {
      if (valid(ticket, key)) setError(`无法运行动作：${String(cause)}`);
    } finally {
      if (valid(ticket, key)) { operation.current = false; setBusy(false); }
    }
  };

  const draft = view?.draft ?? null;
  const validation = draft ? environmentDraftError(draft) : null;
  const missingName = Boolean(draft && !draft.name.trim());
  const incompleteActionIds = draft ? draft.actions.filter(action => Boolean(action.name.trim()) !== Boolean(action.command.trim())).map(action => action.id) : [];
  const saveDisabledReason = busy
    ? "正在保存…"
    : !draft
      ? null
      : missingName
        ? "添加环境名称后才能保存"
        : incompleteActionIds.length > 0
          ? "请为每个操作添加名字和命令"
          : !isDirty(view)
            ? "没有可保存的更改"
            : null;

  const renderVarsPopover = () => (
    <div className="local-environment-vars-wrap" ref={varsRef}>
      <button
        ref={varsTriggerRef}
        type="button"
        className="secondary-btn-sm"
        aria-expanded={varsOpen}
        aria-haspopup="dialog"
        onClick={() => setVarsOpen(prev => !prev)}
      >
        变量
      </button>
      {varsOpen && (
        <div className="local-environment-vars-popover" role="dialog" aria-label="设置脚本环境变量">
          <h5>设置脚本环境变量</h5>
          {SETUP_ENV_VARS.map(item => (
            <div className="local-environment-var-item" key={item.variableName}>
              <span>{item.description}</span>
              <code>{item.variableName}</code>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const scriptSection = (kind: "setup" | "cleanup", title: string, platform: "default" | EnvironmentPlatform, setPlatform: (value: "default" | EnvironmentPlatform) => void) => {
    const lifecycle = draft ? draft[kind] : view?.snapshot?.environment?.[kind] ?? null;
    const rawDefault = lifecycle?.script ?? "";
    const hasAnyScript = Boolean(rawDefault.length || environmentPlatforms.some(item => lifecycle?.[item]?.script));
    const value = draft
      ? (platform === "default" ? rawDefault : lifecycle?.[platform]?.script ?? "")
      : lifecyclePreview(lifecycle, platform);
    const subtitle = kind === "setup"
      ? (draft ? "创建工作树时在项目根目录下运行" : "此脚本会在创建工作树时运行")
      : "清理工作树之前在项目根目录下运行";
    const usingFallback = !draft && platform !== "default" && !lifecycle?.[platform]?.script && Boolean(rawDefault);

    return (
      <section className="local-environment-section">
        <div className="local-environment-section-header local-environment-section-header-divider">
          <div>
            <h4>{title}</h4>
            <p>{subtitle}</p>
          </div>
          {kind === "setup" && renderVarsPopover()}
        </div>
        {(draft || hasAnyScript) && (
          <div className="local-environment-platform-segmented" role="group" aria-label={`${title}平台`}>
            {(["default", ...environmentPlatforms] as const).map(option => (
              <button
                key={option}
                type="button"
                aria-pressed={platform === option}
                disabled={busy}
                onClick={() => setPlatform(option)}
              >
                {environmentPlatformLabels[option]}
              </button>
            ))}
          </div>
        )}
        {draft ? (
          <textarea
            aria-label={title}
            rows={6}
            value={value}
            placeholder={lifecycleScriptPlaceholder(kind, platform)}
            disabled={busy}
            onChange={event => change({
              ...draft,
              [kind]: platform === "default"
                ? { ...draft[kind], script: event.target.value }
                : { ...draft[kind], [platform]: { script: event.target.value } },
            })}
          />
        ) : (
          <>
            {usingFallback && <p className="card-subtitle-desc">无平台覆盖。使用默认脚本</p>}
            {value ? (
              <pre dir="ltr"><code>{value}</code></pre>
            ) : (
              <div className="local-environment-card">
                <div className="local-environment-card-row">
                  <span className="card-subtitle-desc">
                    {platform !== "default" && hasAnyScript ? "未为此平台配置脚本" : "未配置脚本"}
                  </span>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    );
  };

  return (
    <div className="settings-scroll-container local-environments">
      {error && <p role="alert" className="error-banner">{error}</p>}
      {message && <p role="status" className="local-environment-status-banner">{message}</p>}

      {!view ? (
        <>
          <p className="local-environment-subtitle">
            本地环境用于指导 ChatGPT 如何为项目设置工作树。
            <a
              href={LOCAL_ENVIRONMENTS_DOCS_URL}
              target="_blank"
              rel="noreferrer"
              onClick={event => {
                if (!isTauriRuntime?.()) return;
                event.preventDefault();
                const ticket = generation.current, key = currentContext.current;
                setError(null);
                void tauriInvoke("review_link_open", { url: LOCAL_ENVIRONMENTS_DOCS_URL }).catch(cause => {
                  if (valid(ticket, key)) setError(`无法打开文档链接：${String(cause)}`);
                });
              }}
            >
              了解更多
            </a>
          </p>

          <section className="local-environment-section">
            <header className="local-environment-header local-environment-header-divider">
              <h3>选择项目</h3>
              {onAddProject && <button type="button" className="secondary-btn-sm" onClick={onAddProject}>添加项目</button>}
            </header>

            {!projectList.length ? (
              <div className="local-environment-card">
                <div className="local-environment-empty-card">
                  <p>尚无项目。添加一个项目以配置本地环境。</p>
                  {onAddProject && (
                    <div>
                      <button type="button" className="primary-btn" onClick={onAddProject}>添加项目</button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="local-environment-project-list" role="list" aria-label="可用项目">
                {(() => {
                  const nameCounts = new Map<string, number>();
                  for (const item of projectList) nameCounts.set(item.name, (nameCounts.get(item.name) ?? 0) + 1);
                  return projectList.map(project => {
                    const catalog = catalogs[project.path];
                    const environments = catalog?.list?.environments ?? [];
                    const localEnvironments = environments.filter(environment => !environment.inherited);
                    const parents = environments.filter(environment => environment.inherited);
                    const automatic = Boolean(catalog?.selection && !catalog.selection.explicit);
                    const hasProjectContent = environments.length > 0 || Boolean(catalog?.loading) || Boolean(catalog?.error) || Boolean(catalog?.selectionError);
                    const isExpanded = hasProjectContent
                      ? expandedProjects[project.path] !== false
                      : expandedProjects[project.path] === true;
                    const showPathSubtitle = (nameCounts.get(project.name) ?? 0) > 1;

                    return (
                      <section className="local-environment-card" role="listitem" aria-label={project.name} key={project.path}>
                        <div className="local-environment-project-row">
                          <button
                            type="button"
                            className="local-environment-project-title"
                            data-project-open={project.path}
                            title={project.path}
                            aria-expanded={isExpanded}
                            onClick={() => setExpandedProjects(previous => ({ ...previous, [project.path]: !isExpanded }))}
                          >
                            <span className="local-environment-project-icon">
                              <SvgIcon size={16} paths={ENVIRONMENT_SVG_PATHS.projectDoc16} />
                            </span>
                            <span className="local-environment-project-copy">
                              <strong>{project.name}</strong>
                              {showPathSubtitle && <small>{project.path}</small>}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="local-environment-icon-btn"
                            aria-label={`将环境添加到“${project.name}”`}
                            title={`将环境添加到“${project.name}”`}
                            disabled={busy}
                            onClick={() => create(project)}
                          >
                            <SvgIcon size={16} paths={ENVIRONMENT_SVG_PATHS.plus16} />
                          </button>
                        </div>

                        {isExpanded && (
                        <div className="local-environment-project-body">
                          {catalog?.loading && !catalog.list && (
                            <div className="local-environment-card-row">
                              <span role="status" className="card-subtitle-desc">正在加载环境</span>
                            </div>
                          )}
                          {(catalog?.error || catalog?.selectionError) && (
                            <div className="local-environment-card-row">
                              <span role="alert" className="local-environment-field-error">
                                环境待处理：{catalog.error || catalog.selectionError}
                              </span>
                              <button type="button" className="secondary-btn-sm" onClick={() => void loadProject(project)}>重试</button>
                            </div>
                          )}

                          <div className="local-environment-card-row local-environment-selection-row">
                            <label>
                              <span>工作树环境</span>
                              <select
                                aria-label={`项目环境 ${project.path}`}
                                disabled={busy || !catalog?.selection || !catalog.list}
                                value={!catalog?.selection ? "__unknown__" : automatic ? "__default__" : catalog.selection.configPath ?? "__none__"}
                                onChange={event => {
                                  if (!["__default__", "__unknown__"].includes(event.target.value)) {
                                    void select(project, event.target.value === "__none__" ? null : event.target.value);
                                  }
                                }}
                              >
                                {!catalog?.selection && <option value="__unknown__" disabled>未读取环境选择</option>}
                                {automatic && <option value="__default__" disabled>默认环境</option>}
                                <option value="__none__">不使用环境</option>
                                {environments.map(snapshot => (
                                  <option key={snapshot.path} value={snapshot.path} disabled={Boolean(snapshot.schemaError)}>
                                    {snapshot.environment?.name || snapshot.fileName}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <button type="button" className="secondary-btn-sm" disabled={busy} onClick={() => create(project)}>创建本地环境</button>
                          </div>

                          {!environments.length && !catalog?.loading && !catalog?.error && (
                            <div className="local-environment-card-row">
                              <span className="card-subtitle-desc">此项目尚未配置本地环境</span>
                            </div>
                          )}

                          {localEnvironments.map(snapshot => {
                            const hasError = Boolean(snapshot.schemaError);
                            const displayName = hasError ? "环境待处理" : (snapshot.environment?.name || snapshot.fileName);
                            const isSelected = Boolean(
                              catalog?.selection &&
                              (catalog.selection.explicit ? catalog.selection.configPath === snapshot.path : catalog.list?.defaultPath === snapshot.path) &&
                              !snapshot.schemaError
                            );
                            const rowKey = `${project.path}\0${snapshot.path}`;
                            return (
                              <div className="local-environment-index-row" key={snapshot.path}>
                                <button
                                  ref={node => { if (node) rowButtons.current.set(rowKey, node); else rowButtons.current.delete(rowKey); }}
                                  type="button"
                                  className="local-environment-open"
                                  data-environment-open={snapshot.path}
                                  aria-label={`查看 ${hasError ? snapshot.fileName : displayName}`}
                                  onClick={() => navigate(() => { lastOpenedRowKey.current = rowKey; void loadDetail(project, snapshot.path); })}
                                >
                                  <span className="local-environment-open-main">
                                    <strong className={hasError ? "is-error" : undefined}>{displayName}</strong>
                                    <small>{snapshot.path}</small>
                                    {snapshot.schemaError && <span role="alert" className="local-environment-field-error">{snapshot.schemaError}</span>}
                                  </span>
                                  <span className="local-environment-open-trailing">
                                    {isSelected && <span className="local-environment-selected-badge">当前选择</span>}
                                    <SvgIcon size={16} paths={ENVIRONMENT_SVG_PATHS.chevronRight16} />
                                  </span>
                                </button>
                              </div>
                            );
                          })}

                          {parents.length > 0 && (
                            <div className="local-environment-inherited-block">
                              <button
                                type="button"
                                className="local-environment-inherited-toggle"
                                aria-expanded={Boolean(inherited[project.path])}
                                aria-label={inherited[project.path] ? "隐藏继承的环境" : "显示继承的环境"}
                                onClick={() => setInherited(previous => ({ ...previous, [project.path]: !previous[project.path] }))}
                              >
                                <span>继承环境（{parents.length}）</span>
                                <SvgIcon
                                  size={16}
                                  viewBox="0 0 20 21"
                                  paths={ENVIRONMENT_SVG_PATHS.chevronDown20}
                                  className={`local-environment-chevron${inherited[project.path] ? "" : " is-collapsed"}`}
                                />
                              </button>
                              {inherited[project.path] && parents.map(snapshot => {
                                const sourceFolder = environmentSourceFolderName(snapshot.cwd);
                                const hasError = Boolean(snapshot.schemaError);
                                const displayName = hasError ? "环境待处理" : (snapshot.environment?.name || snapshot.fileName);
                                const isSelected = Boolean(
                                  catalog?.selection &&
                                  (catalog.selection.explicit ? catalog.selection.configPath === snapshot.path : catalog.list?.defaultPath === snapshot.path) &&
                                  !snapshot.schemaError
                                );
                                const rowKey = `${project.path}\0${snapshot.path}`;
                                return (
                                  <div className="local-environment-index-row" key={snapshot.path}>
                                    <button
                                      ref={node => { if (node) rowButtons.current.set(rowKey, node); else rowButtons.current.delete(rowKey); }}
                                      type="button"
                                      className="local-environment-open"
                                      data-environment-open={snapshot.path}
                                      aria-label={`查看来自 ${sourceFolder} 的 ${hasError ? snapshot.fileName : displayName}`}
                                      onClick={() => navigate(() => { lastOpenedRowKey.current = rowKey; void loadDetail(project, snapshot.path); })}
                                    >
                                      <span className="local-environment-open-main">
                                        <strong className={hasError ? "is-error" : undefined}>{displayName}</strong>
                                        <small>{`来自 ${sourceFolder} · ${snapshot.fileName}`}</small>
                                        {snapshot.schemaError && <span role="alert" className="local-environment-field-error">{snapshot.schemaError}</span>}
                                      </span>
                                      <span className="local-environment-open-trailing">
                                        {isSelected && <span className="local-environment-selected-badge">当前选择</span>}
                                        <SvgIcon size={16} paths={ENVIRONMENT_SVG_PATHS.chevronRight16} />
                                      </span>
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                        )}
                      </section>
                    );
                  });
                })()}
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          <nav className="local-environment-breadcrumb" aria-label="面包屑导航">
            <button type="button" className="local-environment-breadcrumb-btn" onClick={back}>环境</button>
            <SvgIcon size={16} paths={ENVIRONMENT_SVG_PATHS.chevronRight16} />
            {view.editing ? (
              <>
                <button
                  type="button"
                  className="local-environment-breadcrumb-btn"
                  onClick={() => navigate(() => {
                    if (view.snapshot) { updateView({ ...view, editing: false, draft: null, initial: null }); resetTransient(); }
                    else { updateView(null); resetTransient(); }
                  })}
                >
                  {view.project.name}
                </button>
                <SvgIcon size={16} paths={ENVIRONMENT_SVG_PATHS.chevronRight16} />
                <span className="local-environment-breadcrumb-current" aria-current="page">
                  {view.snapshot ? "编辑" : "创建本地环境"}
                </span>
              </>
            ) : (
              <span className="local-environment-breadcrumb-current" aria-current="page">{view.project.name}</span>
            )}
          </nav>

          <header className="local-environment-header">
            <h3>{view.editing ? (view.snapshot ? "编辑本地环境" : "创建本地环境") : (view.snapshot?.environment?.name || view.snapshot?.fileName || "本地环境")}</h3>
            <div className="local-environment-header-actions">
              {view.snapshot && (
                <button type="button" className="secondary-btn-sm" disabled={busy} onClick={() => navigate(() => { void loadDetail(view.project, view.snapshot!.path); })}>
                  重新读取
                </button>
              )}
              {view.editing ? (
                <>
                  <button
                    type="button"
                    className="secondary-btn-sm"
                    onClick={() => navigate(() => {
                      if (view.snapshot) { updateView({ ...view, editing: false, draft: null, initial: null }); resetTransient(); }
                      else { updateView(null); resetTransient(); }
                    })}
                  >
                    取消
                  </button>
                  {saveConflict && view.snapshot && (
                    <button type="button" className="secondary-btn-sm" disabled={busy} onClick={() => void discardAndReload()}>
                      放弃编辑
                    </button>
                  )}
                  <button
                    type="button"
                    className="primary-btn"
                    disabled={busy || Boolean(validation) || !isDirty(view) || !projectList.some(project => project.path === view.project.path)}
                    title={saveDisabledReason ?? undefined}
                    onClick={() => void save()}
                  >
                    {saveFailed ? "重试保存" : "保存"}
                  </button>
                </>
              ) : view.snapshot && (
                view.snapshot.exists ? (
                  <>
                    <button type="button" className="secondary-btn" disabled={busy || Boolean(view.snapshot.schemaError)} onClick={() => void select(view.project, view.snapshot!.path)}>
                      选择此环境
                    </button>
                    <button type="button" className="secondary-btn" disabled={busy} aria-label="编辑本地环境" onClick={edit}>
                      <SvgIcon size={16} paths={ENVIRONMENT_SVG_PATHS.pencil16} />
                      <span>编辑</span>
                    </button>
                  </>
                ) : (
                  <button type="button" className="primary-btn" disabled={busy} onClick={edit}>
                    创建本地环境
                  </button>
                )
              )}
            </div>
          </header>

          {loadingDetail && <p role="status" className="card-subtitle-desc">正在获取项目配置…</p>}
          {view.snapshot && !view.snapshot.exists && !view.editing && (
            <div className="local-environment-card">
              <div className="local-environment-card-row">
                <span className="card-subtitle-desc">此项目尚未配置本地环境</span>
              </div>
            </div>
          )}
          {view.snapshot?.schemaError && (
            <p role="alert" className="error-banner">此环境文件无效。保存将替换其内容：{view.snapshot.schemaError}</p>
          )}
          {selectionFailed && view.snapshot && (
            <div>
              <button type="button" className="secondary-btn" disabled={busy} onClick={() => void select(view.project, view.snapshot!.path)}>
                重试选择
              </button>
            </div>
          )}

          {draft && (
            <div className="local-environment-card local-environment-field-card">
              <label className="local-environment-field-label" htmlFor="local-environment-name">名称</label>
              <input
                ref={nameInput}
                id="local-environment-name"
                aria-label="环境名称"
                aria-invalid={missingName}
                aria-describedby={missingName ? "local-environment-name-error" : undefined}
                value={draft.name}
                disabled={busy}
                onChange={event => change({ ...draft, name: event.target.value })}
              />
              {missingName && <span id="local-environment-name-error" className="local-environment-field-error">输入环境名称</span>}
            </div>
          )}

          {(draft || (view.snapshot?.exists && view.snapshot.environment)) && (
            <>
              {scriptSection("setup", "设置脚本", setupPlatform, setSetupPlatform)}
              {scriptSection("cleanup", "清理脚本", cleanupPlatform, setCleanupPlatform)}

              <section className="local-environment-section">
                <div className="local-environment-section-header local-environment-section-header-divider">
                  <div>
                    <h4>操作</h4>
                    <p>以下操作可运行任意命令，并显示在顶部栏中</p>
                  </div>
                  {draft && (
                    <button
                      type="button"
                      className="secondary-btn-sm"
                      disabled={busy}
                      onClick={() => change({ ...draft, actions: [...draft.actions, { id: `new-${++actionId.current}`, name: "", command: "", icon: "tool", platform: null }] })}
                    >
                      添加操作
                    </button>
                  )}
                </div>

                {draft ? (
                  draft.actions.length === 0 ? (
                    <div className="local-environment-card">
                      <div className="local-environment-card-row">
                        <span className="card-subtitle-desc">添加操作，以便从本地工具栏运行命令</span>
                      </div>
                    </div>
                  ) : (
                    <div>
                      {draft.actions.map((action, index) => {
                        const incomplete = incompleteActionIds.includes(action.id);
                        const nameInvalid = incomplete && !action.name.trim();
                        const commandInvalid = incomplete && !action.command.trim();
                        const iconValue = action.icon ?? "tool";
                        const iconLabel = environmentIconOptions.find(option => option.value === iconValue)?.label ?? "工具";
                        const pickerOpen = openIconPicker === action.id;

                        return (
                          <div className="local-environment-action-card" key={action.id}>
                            <div className="local-environment-field-group">
                              <label className="local-environment-field-uppercase" htmlFor={`local-env-action-name-${action.id}`}>名称</label>
                              <div className="local-environment-action-name-row">
                                <div className="local-environment-icon-picker">
                                  <button
                                    ref={node => { if (node) iconTriggerRefs.current.set(action.id, node); else iconTriggerRefs.current.delete(action.id); }}
                                    type="button"
                                    className="local-environment-icon-btn"
                                    aria-label={`操作 ${index + 1} 图标：${iconLabel}`}
                                    aria-haspopup="menu"
                                    aria-expanded={pickerOpen}
                                    disabled={busy}
                                    onClick={() => setOpenIconPicker(pickerOpen ? null : action.id)}
                                    onKeyDown={event => {
                                      if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
                                      if (!pickerOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
                                        event.preventDefault();
                                        event.stopPropagation();
                                        setOpenIconPicker(action.id);
                                      }
                                    }}
                                  >
                                    <ActionGlyph icon={iconValue} size={20} />
                                  </button>
                                  {pickerOpen && (
                                    <div
                                      ref={iconMenuRef}
                                      className="local-environment-icon-menu"
                                      role="menu"
                                      aria-label={`操作 ${index + 1} 图标`}
                                      onKeyDown={event => {
                                        if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
                                        if (event.key === "Escape") {
                                          event.preventDefault();
                                          event.stopPropagation();
                                          setOpenIconPicker(null);
                                          iconTriggerRefs.current.get(action.id)?.focus();
                                          return;
                                        }
                                        if (event.key === "Tab") {
                                          setOpenIconPicker(null);
                                          iconTriggerRefs.current.get(action.id)?.focus();
                                          return;
                                        }
                                        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
                                        event.preventDefault();
                                        event.stopPropagation();
                                        const items = Array.from(event.currentTarget.querySelectorAll?.<HTMLButtonElement>('[role="menuitemradio"]') ?? []);
                                        if (!items.length) return;
                                        const currentIndex = items.indexOf(event.target as HTMLButtonElement);
                                        const nextIndex = event.key === "Home" ? 0
                                          : event.key === "End" ? items.length - 1
                                          : currentIndex < 0 ? 0
                                          : (currentIndex + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
                                        items[nextIndex]?.focus();
                                      }}
                                    >
                                      {environmentIconOptions.map(option => (
                                        <button
                                          key={option.value}
                                          type="button"
                                          role="menuitemradio"
                                          tabIndex={-1}
                                          aria-checked={iconValue === option.value}
                                          onClick={() => {
                                            change({ ...draft, actions: draft.actions.map((item, i) => i === index ? { ...item, icon: option.value } : item) });
                                            setOpenIconPicker(null);
                                            iconTriggerRefs.current.get(action.id)?.focus();
                                          }}
                                        >
                                          <ActionGlyph icon={option.value} size={20} />
                                          <span>{option.label}</span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                                <input
                                  id={`local-env-action-name-${action.id}`}
                                  aria-label={`操作 ${index + 1} 名称`}
                                  aria-invalid={nameInvalid}
                                  value={action.name}
                                  disabled={busy}
                                  onChange={event => change({ ...draft, actions: draft.actions.map((item, i) => i === index ? { ...item, name: event.target.value } : item) })}
                                />
                              </div>
                              {nameInvalid && <span className="local-environment-field-error">输入操作名称</span>}
                            </div>

                            <div className="local-environment-field-group">
                              <label className="local-environment-field-uppercase" htmlFor={`local-env-action-command-${action.id}`}>操作脚本</label>
                              <textarea
                                id={`local-env-action-command-${action.id}`}
                                aria-label={`操作 ${index + 1} 脚本`}
                                aria-invalid={commandInvalid}
                                placeholder={lifecycleScriptPlaceholder("action")}
                                rows={4}
                                value={action.command}
                                disabled={busy}
                                onChange={event => change({ ...draft, actions: draft.actions.map((item, i) => i === index ? { ...item, command: event.target.value } : item) })}
                              />
                              {commandInvalid && <span className="local-environment-field-error">输入操作命令</span>}
                            </div>

                            <div className="local-environment-action-card-footer">
                              <div className="local-environment-field-group">
                                <span className="local-environment-field-uppercase">平台</span>
                                <div className="local-environment-platform-segmented" role="group" aria-label={`操作 ${index + 1} 平台`}>
                                  {([null, ...environmentPlatforms] as const).map(option => (
                                    <button
                                      key={option ?? "all"}
                                      type="button"
                                      aria-pressed={action.platform === option}
                                      disabled={busy}
                                      onClick={() => change({ ...draft, actions: draft.actions.map((item, i) => i === index ? { ...item, platform: option } : item) })}
                                    >
                                      {environmentPlatformLabels[option ?? "all"]}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <button
                                type="button"
                                className="local-environment-icon-btn local-environment-icon-btn-ghost"
                                aria-label={`删除操作 ${index + 1}`}
                                title="删除"
                                disabled={busy}
                                onClick={() => change({ ...draft, actions: draft.actions.filter((_, i) => i !== index) })}
                              >
                                <SvgIcon size={20} paths={ENVIRONMENT_SVG_PATHS.trash20} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <div className="local-environment-card">
                    {(view.snapshot?.environment?.actions ?? []).length === 0 ? (
                      <div className="local-environment-card-row">
                        <span className="card-subtitle-desc">添加操作，以便从本地工具栏运行命令</span>
                      </div>
                    ) : (
                      (view.snapshot?.environment?.actions ?? []).map((action, index) => {
                        const lines = action.command.trimEnd().split(/\r?\n/);
                        const multiline = lines.length > 1;
                        const expanded = Boolean(openCommands[index]);
                        return (
                          <div className="local-environment-action-readonly" key={index}>
                            <div className="local-environment-action-row">
                              <div className="local-environment-action-info">
                                <span className="local-environment-project-icon">
                                  <ActionGlyph icon={action.icon} size={20} />
                                </span>
                                <span className="local-environment-action-copy">
                                  <strong>{action.name}</strong>
                                  <code dir="ltr">{lines[0]}</code>
                                </span>
                              </div>
                              <div className="local-environment-action-row-controls">
                                {multiline && (
                                  <button
                                    type="button"
                                    className="local-environment-icon-btn local-environment-icon-btn-ghost"
                                    aria-expanded={expanded}
                                    aria-label={expanded ? `隐藏 ${action.name} 的完整命令` : `显示 ${action.name} 的完整命令`}
                                    onClick={() => setOpenCommands(previous => ({ ...previous, [index]: !previous[index] }))}
                                  >
                                    <SvgIcon
                                      size={16}
                                      viewBox="0 0 20 21"
                                      paths={ENVIRONMENT_SVG_PATHS.chevronDown20}
                                      className={`local-environment-chevron${expanded ? "" : " is-collapsed"}`}
                                    />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="secondary-btn-sm"
                                  disabled={busy || Boolean(view.snapshot?.schemaError)}
                                  onClick={() => void run(index)}
                                >
                                  {`运行 ${action.name}`}
                                </button>
                              </div>
                            </div>
                            {multiline && expanded && (
                              <div className="local-environment-action-expanded">
                                <code dir="ltr">{action.command}</code>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </section>
            </>
          )}

          {error && !view.snapshot && !view.editing && (
            <div className="local-environment-form-footer">
              <button type="button" className="secondary-btn" onClick={back}>返回</button>
              {view.requestedPath && <button type="button" className="secondary-btn" onClick={() => void loadDetail(view.project, view.requestedPath!)}>重试</button>}
            </div>
          )}
        </>
      )}

      <dialog
        ref={dialog}
        className="local-environment-discard"
        aria-labelledby="local-environment-discard-title"
        onCompositionStart={() => { discardComposing.current = true; }}
        onCompositionEnd={() => { discardComposing.current = false; }}
        onCancel={event => {
          event.preventDefault();
          const native = event.nativeEvent as { isComposing?: boolean; keyCode?: number } | undefined;
          if (operation.current || native?.isComposing || native?.keyCode === 229 || (event as unknown as { keyCode?: number }).keyCode === 229) return;
          setConfirmation(false);
          cancelNavigation(pendingAction);
          focusEditor();
        }}
        onKeyDown={event => {
          if ((discardComposing.current || event.nativeEvent?.isComposing || event.keyCode === 229) && (event.key === "Escape" || event.key === "Enter")) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        <h3 id="local-environment-discard-title">是否放弃本地环境草稿？</h3>
        <p>你对该本地环境做出的所有更改都将丢失</p>
        <div className="local-environment-discard-actions">
          <button
            ref={keepEditing}
            type="button"
            className="secondary-btn"
            disabled={busy}
            onClick={() => {
              if (operation.current) return;
              setConfirmation(false);
              cancelNavigation(pendingAction);
              focusEditor();
            }}
          >
            继续编辑
          </button>
          <button
            type="button"
            className="local-environment-danger-btn"
            disabled={busy}
            onClick={() => {
              if (operation.current) return;
              const action = takeNavigation(pendingAction);
              if (current.current) updateView({ ...current.current, editing: false, draft: null, initial: null });
              setConfirmation(false);
              action?.();
            }}
          >
            放弃
          </button>
          <button
            type="button"
            className="primary-btn"
            disabled={busy || Boolean(validation)}
            onClick={async () => {
              const action = pendingAction.current;
              const ok = await save();
              if (pendingAction.current !== action) return;
              const continuation = takeNavigation(pendingAction);
              setConfirmation(false);
              if (ok) continuation?.();
              else continuation?.onCancelled?.();
            }}
          >
            保存并继续
          </button>
        </div>
      </dialog>
    </div>
  );
}
