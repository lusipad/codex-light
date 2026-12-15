import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Check, Ellipsis, Plus, RotateCw } from "lucide-react";
import { configBatchWrite, configRead, configRequirementsRead, type ConfigEdit } from "../config";
import { setDefaultModelProvider, type TemporaryCustomModelProvider } from "../modelProviders";
import { GeneralPreferenceSelect } from "./GeneralPreferenceSelect";
import "./GatewaysSettings.css";

export interface GatewaysSettingsProps {
  cwd?: string;
  connected?: boolean;
  temporaryProviderId?: string | null;
  temporaryCustomProviders?: TemporaryCustomModelProvider[];
  onSelectTemporaryProvider?: (providerId: string | null) => void;
  onCreateTemporaryProvider?: () => void;
  onEditTemporaryProvider?: (providerId: string) => void;
  onDeleteTemporaryProvider?: (providerId: string) => void;
  onConfigUpdated?: () => void;
  onRestartAppServer?: () => void | Promise<unknown>;
  onNotify?: (message: string, type?: "success" | "error") => void;
}

interface CustomProviderEntry {
  id: string;
  name: string;
  baseUrl: string;
  envKey: string;
  wireApi: string;
  raw: Record<string, unknown>;
}

interface ProviderDraft {
  mode: "add" | "edit";
  id: string;
  name: string;
  baseUrl: string;
  envKey: string;
  wireApi: string;
}

const PROVIDER_ID_RE = /^[a-zA-Z0-9_-]+$/;

function parseCustomProviders(config: Record<string, unknown>): CustomProviderEntry[] {
  const rawMap = config.model_providers;
  if (!rawMap || typeof rawMap !== "object" || Array.isArray(rawMap)) return [];
  const entries: CustomProviderEntry[] = [];
  for (const [id, rawVal] of Object.entries(rawMap as Record<string, unknown>)) {
    if (!id || id === "openai" || !rawVal || typeof rawVal !== "object" || Array.isArray(rawVal)) continue;
    const rec = rawVal as Record<string, unknown>;
    entries.push({
      id,
      name: typeof rec.name === "string" && rec.name.trim() ? rec.name.trim() : id,
      baseUrl: typeof rec.base_url === "string" ? rec.base_url.trim() : "",
      envKey: typeof rec.env_key === "string" ? rec.env_key.trim() : "",
      wireApi: typeof rec.wire_api === "string" && rec.wire_api.trim() ? rec.wire_api.trim() : "responses",
      raw: rec,
    });
  }
  return entries.sort((a, b) => a.name.localeCompare(b.name));
}

function readManagedModelProvider(requirements: unknown): string | null {
  if (!requirements || typeof requirements !== "object") return null;
  const rec = requirements as Record<string, unknown>;
  const val = rec.modelProvider ?? rec.model_provider;
  return typeof val === "string" && val.trim() ? val.trim() : null;
}

export const GatewaysSettings: React.FC<GatewaysSettingsProps> = ({
  cwd,
  connected = true,
  temporaryProviderId = null,
  temporaryCustomProviders = [],
  onSelectTemporaryProvider,
  onCreateTemporaryProvider,
  onEditTemporaryProvider,
  onDeleteTemporaryProvider,
  onConfigUpdated,
  onRestartAppServer,
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [activeProvider, setActiveProvider] = useState<string>("openai");
  const [initialProvider, setInitialProvider] = useState<string | null>(null);
  const [managedProvider, setManagedProvider] = useState<string | null>(null);
  const [providers, setProviders] = useState<CustomProviderEntry[]>([]);
  const [restartNeeded, setRestartNeeded] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const [draft, setDraft] = useState<ProviderDraft | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [viewTarget, setViewTarget] = useState<CustomProviderEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomProviderEntry | null>(null);
  const [deleteReplacement, setDeleteReplacement] = useState<string>("openai");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const mounted = useRef(true);
  const requestEpoch = useRef(0);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const editorDialogRef = useRef<HTMLDialogElement | null>(null);
  const viewDialogRef = useRef<HTMLDialogElement | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement | null>(null);
  const editorTitleId = useId();
  const viewTitleId = useId();
  const deleteTitleId = useId();

  const loadGateways = useCallback(async () => {
    const ticket = ++requestEpoch.current;
    if (!connected) {
      setLoading(false);
      setLoadError(null);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const [cfgRes, reqRes] = await Promise.all([
        configRead(cwd, false),
        configRequirementsRead().catch(() => ({ requirements: null })),
      ]);
      if (!mounted.current || requestEpoch.current !== ticket) return;
      const managed = readManagedModelProvider(reqRes.requirements);
      const configuredProvider =
        typeof cfgRes.config.model_provider === "string" && cfgRes.config.model_provider.trim()
          ? cfgRes.config.model_provider.trim()
          : "openai";
      const effective = managed ?? configuredProvider;
      setManagedProvider(managed);
      setActiveProvider(effective);
      setInitialProvider(prev => (prev === null ? effective : prev));
      setProviders(parseCustomProviders(cfgRes.config));
    } catch {
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setLoadError("无法加载网关设置。请重新打开设置重试。");
    } finally {
      if (mounted.current && requestEpoch.current === ticket) setLoading(false);
    }
  }, [connected, cwd]);

  useEffect(() => {
    mounted.current = true;
    void loadGateways();
    return () => {
      mounted.current = false;
      requestEpoch.current += 1;
    };
  }, [loadGateways]);

  useEffect(() => {
    if (!openMenuId) return;
    const onPointerDown = (event: PointerEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpenMenuId(null);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenuId]);

  useEffect(() => {
    const dialog = editorDialogRef.current;
    if (!dialog) return;
    if (draft && !dialog.open && typeof dialog.showModal === "function") dialog.showModal();
    else if (!draft && dialog.open && typeof dialog.close === "function") dialog.close();
  }, [draft]);

  useEffect(() => {
    const dialog = viewDialogRef.current;
    if (!dialog) return;
    if (viewTarget && !dialog.open && typeof dialog.showModal === "function") dialog.showModal();
    else if (!viewTarget && dialog.open && typeof dialog.close === "function") dialog.close();
  }, [viewTarget]);

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) return;
    if (deleteTarget && !dialog.open && typeof dialog.showModal === "function") dialog.showModal();
    else if (!deleteTarget && dialog.open && typeof dialog.close === "function") dialog.close();
  }, [deleteTarget]);

  const isManaged = managedProvider !== null;
  const effectiveRestartPending = restartNeeded || (initialProvider !== null && activeProvider !== initialProvider);

  const handleSwitchProvider = async (targetId: string) => {
    if (busy || !connected || isManaged || targetId === activeProvider) return;
    setOpenMenuId(null);
    setBusy(true);
    try {
      await setDefaultModelProvider(targetId);
      if (!mounted.current) return;
      setActiveProvider(targetId);
      onSelectTemporaryProvider?.(null);
      setRestartNeeded(true);
      onConfigUpdated?.();
    } catch {
      if (!mounted.current) return;
      onNotify?.("无法完成保存。设置已刷新，请检查后重试。", "error");
      void loadGateways();
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const temporaryActive = Boolean(temporaryProviderId && temporaryProviderId !== activeProvider);
  const temporaryProviderName = temporaryActive
    ? temporaryProviderId === "openai"
      ? "OpenAI"
      : temporaryCustomProviders.find(p => p.id === temporaryProviderId)?.name ||
        providers.find(p => p.id === temporaryProviderId)?.name ||
        temporaryProviderId
    : null;

  const handleSaveDraft = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft || busy || !connected) return;
    const trimmedId = draft.id.trim();
    const trimmedName = draft.name.trim();
    const trimmedBaseUrl = draft.baseUrl.trim();
    const trimmedEnvKey = draft.envKey.trim();

    if (!trimmedId || !PROVIDER_ID_RE.test(trimmedId) || trimmedId === "openai") {
      setDraftError("提供商 ID 仅支持字母、数字、下划线和连字符，且不能为 openai。");
      return;
    }
    if (draft.mode === "add" && providers.some(item => item.id === trimmedId)) {
      setDraftError("已添加同名提供商，请更换 ID 或编辑现有配置。");
      return;
    }
    if (!trimmedBaseUrl || !/^https?:\/\//i.test(trimmedBaseUrl)) {
      setDraftError("请输入以 http:// 或 https:// 开头的有效端点 URL。");
      return;
    }

    setBusy(true);
    setDraftError(null);
    try {
      const existingRaw = draft.mode === "edit"
        ? providers.find(item => item.id === trimmedId)?.raw ?? {}
        : {};
      const nextPayload: Record<string, unknown> = {
        ...existingRaw,
        name: trimmedName || trimmedId,
        base_url: trimmedBaseUrl,
        wire_api: draft.wireApi || "responses",
      };
      if (trimmedEnvKey) nextPayload.env_key = trimmedEnvKey;
      else delete nextPayload.env_key;

      await configBatchWrite(
        [{ keyPath: `model_providers.${trimmedId}`, value: nextPayload, mergeStrategy: "replace" }],
        { reloadUserConfig: true }
      );
      if (!mounted.current) return;
      if (activeProvider === trimmedId) setRestartNeeded(true);
      setDraft(null);
      onConfigUpdated?.();
      await loadGateways();
    } catch {
      if (!mounted.current) return;
      setDraftError("无法完成保存。设置已刷新，请检查后重试。");
      void loadGateways();
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const handleConfirmDelete = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!deleteTarget || busy || !connected || isManaged) return;
    const isCurrent = activeProvider === deleteTarget.id;
    const replacement = isCurrent ? deleteReplacement : null;
    if (isCurrent && !replacement) {
      setDeleteError("删除当前提供商前，请先选择替代提供商");
      return;
    }
    setBusy(true);
    setDeleteError(null);
    try {
      const edits: ConfigEdit[] = [];
      if (isCurrent && replacement) {
        edits.push({ keyPath: "model_provider", value: replacement, mergeStrategy: "replace" });
      }
      edits.push({ keyPath: `model_providers.${deleteTarget.id}`, value: null, mergeStrategy: "replace" });
      await configBatchWrite(edits, { reloadUserConfig: true });
      if (!mounted.current) return;
      if (isCurrent && replacement) {
        setActiveProvider(replacement);
        setRestartNeeded(true);
      }
      setDeleteTarget(null);
      onConfigUpdated?.();
      await loadGateways();
    } catch {
      if (!mounted.current) return;
      setDeleteError("无法完成保存。设置已刷新，请检查后重试。");
      void loadGateways();
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const handleRestart = async () => {
    if (!onRestartAppServer || restarting) return;
    setRestarting(true);
    try {
      await onRestartAppServer();
      if (!mounted.current) return;
      setRestartNeeded(false);
      setInitialProvider(activeProvider);
    } catch (err) {
      if (!mounted.current) return;
      onNotify?.(`重启失败：${String(err)}`, "error");
    } finally {
      if (mounted.current) setRestarting(false);
    }
  };

  const replacementOptions = [
    { value: "openai", label: "OpenAI" },
    ...providers
      .filter(item => item.id !== deleteTarget?.id)
      .map(item => ({ value: item.id, label: item.name })),
  ];

  const renderStatusText = (id: string) => {
    if (activeProvider === id && effectiveRestartPending) return "等待重启";
    if (id === "openai" && activeProvider === "openai" && connected) return "已连接";
    return "未测试";
  };

  return (
    <div className="settings-scroll-container gateways-settings" data-testid="gateways-settings">
      {temporaryActive && onSelectTemporaryProvider && (
        <div className="gateways-restart-banner" role="status" data-testid="gateways-temp-banner">
          <div className="gateways-restart-copy">
            <strong>当前正在临时使用「{temporaryProviderName}」</strong>
            <span>仅对当前运行中的新聊天生效，未修改 config.toml。</span>
          </div>
          <button
            type="button"
            className="gateways-secondary-btn"
            onClick={() => onSelectTemporaryProvider(null)}
          >
            恢复默认提供商
          </button>
        </div>
      )}
      {effectiveRestartPending && (
        <div className="gateways-restart-banner" role="status">
          <div className="gateways-restart-copy">
            <strong>提供商更改已准备就绪，可以应用</strong>
            <p>现有聊天将停止运行</p>
          </div>
          <button
            type="button"
            className="gateways-primary-btn"
            disabled={restarting || !onRestartAppServer}
            title={!onRestartAppServer ? "请手动重启应用以应用更改" : undefined}
            onClick={() => void handleRestart()}
          >
            {restarting ? <RotateCw size={13} className="gateways-spin" aria-hidden="true" /> : null}
            <span>重启 ChatGPT</span>
          </button>
        </div>
      )}

      {loading ? (
        <p role="status" className="gateways-status-text">正在加载网关…</p>
      ) : loadError ? (
        <div className="gateways-error-row" role="status">
          <span>{loadError}</span>
          <button type="button" className="gateways-secondary-btn" onClick={() => void loadGateways()}>
            重试
          </button>
        </div>
      ) : (
        <section className="gateways-section" aria-labelledby="gateways-list-heading">
          <div className="gateways-section-header">
            <h3 id="gateways-list-heading">提供商与网关</h3>
            <div className="gateways-header-actions">
              {onCreateTemporaryProvider && !isManaged && (
                <button
                  type="button"
                  className="gateways-secondary-btn"
                  disabled={!connected || busy}
                  title="仅在当前会话内存中创建临时提供商，不写入 config.toml"
                  onClick={onCreateTemporaryProvider}
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>新建临时提供商</span>
                </button>
              )}
              <button
                type="button"
                className="gateways-secondary-btn"
                disabled={!connected || busy || isManaged}
                title={
                  !connected
                    ? "未连接后端服务，无法添加模型提供商"
                    : isManaged
                      ? "此设置由你的组织管理"
                      : undefined
                }
                onClick={() => {
                  setDraftError(null);
                  setDraft({
                    mode: "add",
                    id: "",
                    name: "",
                    baseUrl: "",
                    envKey: "",
                    wireApi: "responses",
                  });
                }}
              >
                <Plus size={14} aria-hidden="true" />
                <span>添加（写入配置）</span>
              </button>
            </div>
          </div>

          <div className="gateways-list" role="list">
            {/* Built-in OpenAI provider */}
            <div className="gateways-row" role="listitem" data-gateway-id="openai">
              <div className="gateways-row-main">
                <div className="gateways-row-title-line">
                  <span className="gateways-row-title">OpenAI</span>
                  {activeProvider === "openai" && (
                    <span className="gateways-active-pill">
                      <Check size={12} aria-hidden="true" />
                      <span>默认</span>
                    </span>
                  )}
                  {temporaryActive && temporaryProviderId === "openai" && (
                    <span className="gateways-active-pill" data-temp-provider="true">
                      <Check size={12} aria-hidden="true" />
                      <span>临时使用中</span>
                    </span>
                  )}
                </div>
                <span className="gateways-row-subtitle">内置提供商</span>
              </div>
              <div className="gateways-row-trailing">
                {onSelectTemporaryProvider && !isManaged && (
                  temporaryActive && temporaryProviderId === "openai" ? (
                    <button
                      type="button"
                      className="gateways-secondary-btn"
                      disabled={!connected || busy}
                      onClick={() => onSelectTemporaryProvider(null)}
                    >
                      恢复默认
                    </button>
                  ) : activeProvider !== "openai" ? (
                    <button
                      type="button"
                      className="gateways-secondary-btn"
                      disabled={!connected || busy}
                      title="仅在本次会话临时使用 OpenAI，不修改 config.toml"
                      onClick={() => onSelectTemporaryProvider("openai")}
                    >
                      临时使用
                    </button>
                  ) : null
                )}
                <span className="gateways-status-badge">{renderStatusText("openai")}</span>
                <div className="gateways-menu-wrap" ref={openMenuId === "openai" ? menuContainerRef : undefined}>
                  <button
                    type="button"
                    className="gateways-icon-btn"
                    aria-label="OpenAI 的操作"
                    aria-haspopup="menu"
                    aria-expanded={openMenuId === "openai"}
                    disabled={busy}
                    onClick={() => setOpenMenuId(current => (current === "openai" ? null : "openai"))}
                  >
                    <Ellipsis size={16} aria-hidden="true" />
                  </button>
                  {openMenuId === "openai" && (
                    <div className="gateways-menu" role="menu" aria-label="OpenAI 的操作">
                      {onSelectTemporaryProvider && !isManaged && activeProvider !== "openai" && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled={!connected || busy}
                          onClick={() => {
                            setOpenMenuId(null);
                            onSelectTemporaryProvider("openai");
                          }}
                        >
                          临时切换（不改配置）
                        </button>
                      )}
                      {activeProvider !== "openai" && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled={!connected || busy || isManaged}
                          title={isManaged ? "此设置由你的组织管理" : undefined}
                          onClick={() => void handleSwitchProvider("openai")}
                        >
                          设为默认（写入配置）
                        </button>
                      )}
                      <button
                        type="button"
                        role="menuitem"
                        disabled
                        title="当前桌面客户端暂不支持远端推理连接测试"
                      >
                        测试连接
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Custom providers from config.toml [model_providers.*] */}
            {providers.map(entry => {
              const isCurrent = activeProvider === entry.id;
              return (
                <div className="gateways-row" role="listitem" key={entry.id} data-gateway-id={entry.id}>
                  <div className="gateways-row-main">
                    <div className="gateways-row-title-line">
                      <span className="gateways-row-title">{entry.name}</span>
                      {isCurrent && (
                        <span className="gateways-active-pill">
                          <Check size={12} aria-hidden="true" />
                          <span>默认</span>
                        </span>
                      )}
                      {temporaryActive && temporaryProviderId === entry.id && (
                        <span className="gateways-active-pill" data-temp-provider="true">
                          <Check size={12} aria-hidden="true" />
                          <span>临时使用中</span>
                        </span>
                      )}
                    </div>
                    <span className="gateways-row-subtitle">
                      {entry.baseUrl || entry.id}
                    </span>
                  </div>
                  <div className="gateways-row-trailing">
                    {onSelectTemporaryProvider && !isManaged && (
                      temporaryActive && temporaryProviderId === entry.id ? (
                        <button
                          type="button"
                          className="gateways-secondary-btn"
                          disabled={!connected || busy}
                          onClick={() => onSelectTemporaryProvider(null)}
                        >
                          恢复默认
                        </button>
                      ) : !isCurrent ? (
                        <button
                          type="button"
                          className="gateways-secondary-btn"
                          disabled={!connected || busy}
                          title={`仅在本次会话临时使用 ${entry.name}，不修改 config.toml`}
                          onClick={() => onSelectTemporaryProvider(entry.id)}
                        >
                          临时使用
                        </button>
                      ) : null
                    )}
                    <span className="gateways-status-badge">{renderStatusText(entry.id)}</span>
                    <div className="gateways-menu-wrap" ref={openMenuId === entry.id ? menuContainerRef : undefined}>
                      <button
                        type="button"
                        className="gateways-icon-btn"
                        aria-label={`${entry.name} 的操作`}
                        aria-haspopup="menu"
                        aria-expanded={openMenuId === entry.id}
                        disabled={busy}
                        onClick={() => setOpenMenuId(current => (current === entry.id ? null : entry.id))}
                      >
                        <Ellipsis size={16} aria-hidden="true" />
                      </button>
                      {openMenuId === entry.id && (
                        <div className="gateways-menu" role="menu" aria-label={`${entry.name} 的操作`}>
                          {onSelectTemporaryProvider && !isManaged && !isCurrent && (
                            <button
                              type="button"
                              role="menuitem"
                              disabled={!connected || busy}
                              onClick={() => {
                                setOpenMenuId(null);
                                onSelectTemporaryProvider(entry.id);
                              }}
                            >
                              临时切换（不改配置）
                            </button>
                          )}
                          {!isCurrent && (
                            <button
                              type="button"
                              role="menuitem"
                              disabled={!connected || busy || isManaged}
                              title={isManaged ? "此设置由你的组织管理" : undefined}
                              onClick={() => void handleSwitchProvider(entry.id)}
                            >
                              设为默认（写入配置）
                            </button>
                          )}
                          <button
                            type="button"
                            role="menuitem"
                            disabled
                            title="当前桌面客户端暂不支持远端推理连接测试"
                          >
                            测试连接
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            disabled={!connected || busy}
                            onClick={() => {
                              setOpenMenuId(null);
                              setDraftError(null);
                              setDraft({
                                mode: "edit",
                                id: entry.id,
                                name: entry.name,
                                baseUrl: entry.baseUrl,
                                envKey: entry.envKey,
                                wireApi: entry.wireApi,
                              });
                            }}
                          >
                            编辑提供商
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              setViewTarget(entry);
                            }}
                          >
                            查看配置
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className="gateways-menu-danger"
                            disabled={!connected || busy || isManaged}
                            title={isManaged ? "此设置由你的组织管理" : undefined}
                            onClick={() => {
                              setOpenMenuId(null);
                              setDeleteError(null);
                              setDeleteReplacement("openai");
                              setDeleteTarget(entry);
                            }}
                          >
                            删除提供商
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            {temporaryCustomProviders.map(entry => {
              const isTempCurrent = temporaryActive && temporaryProviderId === entry.id;
              return (
                <div className="gateways-row" role="listitem" key={entry.id} data-gateway-id={entry.id} data-ephemeral-provider="true">
                  <div className="gateways-row-main">
                    <div className="gateways-row-title-line">
                      <span className="gateways-row-title">{entry.name}</span>
                      <span className="gateways-active-pill">仅本次会话</span>
                      {isTempCurrent && (
                        <span className="gateways-active-pill" data-temp-provider="true">
                          <Check size={12} aria-hidden="true" />
                          <span>临时使用中</span>
                        </span>
                      )}
                    </div>
                    <span className="gateways-row-subtitle">
                      {entry.baseUrl} · 模型：{entry.models.join(", ")} ·{" "}
                      {entry.authMode === "apiKey"
                        ? "内存 API Key"
                        : entry.authMode === "envKey"
                          ? `环境变量 ${entry.envKey}`
                          : "无需密钥"}
                    </span>
                  </div>
                  <div className="gateways-row-trailing">
                    {onSelectTemporaryProvider && !isManaged && (
                      isTempCurrent ? (
                        <button
                          type="button"
                          className="gateways-secondary-btn"
                          disabled={!connected || busy}
                          onClick={() => onSelectTemporaryProvider(null)}
                        >
                          恢复默认
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="gateways-secondary-btn"
                          disabled={!connected || busy}
                          onClick={() => onSelectTemporaryProvider(entry.id)}
                        >
                          临时使用
                        </button>
                      )
                    )}
                    {onEditTemporaryProvider && (
                      <button
                        type="button"
                        className="gateways-secondary-btn"
                        disabled={busy}
                        onClick={() => onEditTemporaryProvider(entry.id)}
                      >
                        编辑
                      </button>
                    )}
                    {onDeleteTemporaryProvider && (
                      <button
                        type="button"
                        className="gateways-danger-btn"
                        disabled={busy}
                        onClick={() => onDeleteTemporaryProvider(entry.id)}
                      >
                        删除
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {isManaged && (
            <p className="gateways-managed-footer">提供商选择由你所在的组织管理</p>
          )}
        </section>
      )}

      {/* Add / Edit Provider Modal */}
      {draft && (
        <dialog
          ref={editorDialogRef}
          className="gateways-dialog"
          aria-labelledby={editorTitleId}
          onCancel={event => {
            event.preventDefault();
            if (!busy) setDraft(null);
          }}
          onKeyDown={event => {
            if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              if (!busy) setDraft(null);
            }
          }}
          onMouseDown={event => {
            if (busy || event.target !== event.currentTarget) return;
            const rect = event.currentTarget.getBoundingClientRect?.();
            if (rect && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) {
              setDraft(null);
            }
          }}
        >
          <form className="gateways-dialog-form" onSubmit={event => void handleSaveDraft(event)}>
            <h4 id={editorTitleId}>{draft.mode === "add" ? "添加模型提供商" : "编辑提供商"}</h4>
            <div className="gateways-field">
              <label htmlFor="gateway-id-input">提供商 ID</label>
              <input
                id="gateway-id-input"
                type="text"
                placeholder="例如 custom-gateway"
                value={draft.id}
                disabled={busy || draft.mode === "edit"}
                onChange={e => setDraft({ ...draft, id: e.target.value })}
              />
            </div>
            <div className="gateways-field">
              <label htmlFor="gateway-name-input">显示名称</label>
              <input
                id="gateway-name-input"
                type="text"
                placeholder="例如 Custom Gateway"
                value={draft.name}
                disabled={busy}
                onChange={e => setDraft({ ...draft, name: e.target.value })}
              />
            </div>
            <div className="gateways-field">
              <label htmlFor="gateway-url-input">端点 URL（base_url）</label>
              <input
                id="gateway-url-input"
                type="url"
                placeholder="https://api.example.com/v1"
                value={draft.baseUrl}
                disabled={busy}
                onChange={e => setDraft({ ...draft, baseUrl: e.target.value })}
              />
            </div>
            <div className="gateways-field">
              <label htmlFor="gateway-env-key-input">环境变量名（env_key，可选）</label>
              <input
                id="gateway-env-key-input"
                type="text"
                placeholder="例如 CUSTOM_API_KEY"
                value={draft.envKey}
                disabled={busy}
                onChange={e => setDraft({ ...draft, envKey: e.target.value })}
              />
            </div>
            <div className="gateways-field gateways-field-inline">
              <label htmlFor="gateway-wire-api">协议格式（wire_api）</label>
              <GeneralPreferenceSelect
                id="gateway-wire-api"
                label="协议格式"
                value={draft.wireApi}
                disabled={busy}
                options={[
                  { value: "responses", label: "responses" },
                  { value: "chat", label: "chat" },
                ]}
                onChange={value => setDraft({ ...draft, wireApi: value })}
              />
            </div>
            {draftError && <p role="alert" className="gateways-form-error">{draftError}</p>}
            <div className="gateways-dialog-actions">
              <button type="button" className="gateways-secondary-btn" disabled={busy} onClick={() => setDraft(null)}>
                取消
              </button>
              <button type="submit" className="gateways-primary-btn" disabled={busy}>
                {busy ? "保存中…" : "保存"}
              </button>
            </div>
          </form>
        </dialog>
      )}

      {/* View Configuration Modal */}
      {viewTarget && (
        <dialog
          ref={viewDialogRef}
          className="gateways-dialog"
          aria-labelledby={viewTitleId}
          onCancel={event => {
            event.preventDefault();
            setViewTarget(null);
          }}
          onMouseDown={event => {
            if (event.target !== event.currentTarget) return;
            const rect = event.currentTarget.getBoundingClientRect?.();
            if (rect && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) {
              setViewTarget(null);
            }
          }}
        >
          <div className="gateways-dialog-form">
            <h4 id={viewTitleId}>{viewTarget.name}</h4>
            <pre className="gateways-config-pre">{JSON.stringify({ id: viewTarget.id, ...viewTarget.raw }, null, 2)}</pre>
            <div className="gateways-dialog-actions">
              <button type="button" className="gateways-secondary-btn" onClick={() => setViewTarget(null)}>
                关闭
              </button>
            </div>
          </div>
        </dialog>
      )}

      {/* Delete Confirmation Modal (Official 433468#M) */}
      {deleteTarget && (
        <dialog
          ref={deleteDialogRef}
          className="gateways-dialog"
          aria-labelledby={deleteTitleId}
          onCancel={event => {
            event.preventDefault();
            if (!busy) setDeleteTarget(null);
          }}
          onMouseDown={event => {
            if (busy || event.target !== event.currentTarget) return;
            const rect = event.currentTarget.getBoundingClientRect?.();
            if (rect && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) {
              setDeleteTarget(null);
            }
          }}
        >
          <form className="gateways-dialog-form" onSubmit={event => void handleConfirmDelete(event)}>
            <h4 id={deleteTitleId}>删除 {deleteTarget.name}？</h4>
            <p className="gateways-dialog-desc">
              {activeProvider === deleteTarget.id
                ? "删除当前提供商前，请先选择替代提供商"
                : "此操作会从 Codex 中移除该配置。你可以稍后重新添加。"}
            </p>
            {activeProvider === deleteTarget.id && (
              <div className="gateways-field gateways-field-inline">
                <label htmlFor="gateway-delete-replacement">切换到</label>
                <GeneralPreferenceSelect
                  id="gateway-delete-replacement"
                  label="选择提供商"
                  value={deleteReplacement}
                  disabled={busy}
                  options={replacementOptions}
                  onChange={setDeleteReplacement}
                />
              </div>
            )}
            {deleteError && <p role="alert" className="gateways-form-error">{deleteError}</p>}
            <div className="gateways-dialog-actions">
              <button type="button" className="gateways-secondary-btn" disabled={busy} onClick={() => setDeleteTarget(null)}>
                取消
              </button>
              <button type="submit" className="gateways-danger-btn" disabled={busy}>
                {busy ? "删除中…" : "删除"}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </div>
  );
};
