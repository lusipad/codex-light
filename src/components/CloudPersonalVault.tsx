import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Eye, EyeOff, Plus, Search } from "lucide-react";
import { serviceErrorMessage, type ServiceIdentity } from "../chatgptService";
import type { CloudSummary } from "../cloudEnvironmentService";
import {
  deletePersonalVaultSecrets,
  listPersonalVaultSecrets,
  readPersonalVaultVariableValue,
  upsertPersonalVaultSecret,
  validatePersonalSecretKey,
  type PersonalSecretEntry,
  type PersonalSecretNamespace,
  type PersonalSecretTarget,
} from "../cloudManageClient";

type VaultFilter = "all" | PersonalSecretNamespace;

interface VaultItem {
  namespace: PersonalSecretNamespace;
  secret: PersonalSecretEntry;
}

interface NamespaceState {
  items: PersonalSecretEntry[];
  nextCursor: string | null;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
}

const emptyNamespace = (): NamespaceState => ({
  items: [],
  nextCursor: null,
  loading: true,
  loadingMore: false,
  error: null,
});

interface DialogState {
  mode: "add" | "edit" | "delete";
  namespace: PersonalSecretNamespace;
  secret: PersonalSecretEntry | null;
  initialValue?: string;
  valueReadFailed?: boolean;
}

function keyValidationMessage(code: ReturnType<typeof validatePersonalSecretKey>): string | null {
  if (code === "missing-key") return "请输入键名。";
  if (code === "invalid-key") return "键名需以字母或下划线开头，且仅包含字母、数字和下划线（不超过 256 字符）。";
  if (code === "reserved-key") return "此键名为系统保留名称，不能使用。";
  return null;
}

function formatTargetSummary(target: PersonalSecretTarget | null, environments: CloudSummary[]): string {
  if (target == null) return "旧版密钥，请重新创建以选择键名和适用环境";
  if (target.type === "all_environment_configs") return "所有环境配置";
  const resolved = target.ids.map(id => environments.find(env => env.id === id)?.name ?? "不可用环境");
  if (resolved.length === 0) return "未指定环境";
  if (resolved.length === 1) return resolved[0];
  return `${resolved[0]} 等 ${resolved.length} 个环境`;
}

export const CloudPersonalVault: React.FC<{
  identity: ServiceIdentity;
  environments: CloudSummary[];
  scope: AbortSignal;
}> = ({ identity, environments, scope }) => {
  const [filter, setFilter] = useState<VaultFilter>("all");
  const [query, setQuery] = useState("");
  const [notSensitive, setNotSensitive] = useState<NamespaceState>(emptyNamespace);
  const [sensitive, setSensitive] = useState<NamespaceState>(emptyNamespace);
  const [readingValueId, setReadingValueId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [keyInput, setKeyInput] = useState("");
  const [valueInput, setValueInput] = useState("");
  const [valueTouched, setValueTouched] = useState(false);
  const [showSecretValue, setShowSecretValue] = useState(false);
  const [targetType, setTargetType] = useState<"all_environment_configs" | "environment_config_ids">("all_environment_configs");
  const [selectedEnvIds, setSelectedEnvIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogTitleId = useId();
  const activeOps = useRef<AbortController[]>([]);

  const trackAbort = () => {
    const controller = new AbortController();
    const onScopeAbort = () => controller.abort();
    if (scope.aborted) controller.abort();
    else scope.addEventListener("abort", onScopeAbort, { once: true });
    activeOps.current.push(controller);
    const cleanup = () => {
      scope.removeEventListener("abort", onScopeAbort);
      activeOps.current = activeOps.current.filter(item => item !== controller);
    };
    return { controller, cleanup };
  };

  const loadNamespace = async (namespace: PersonalSecretNamespace, cursor: string | null = null) => {
    const setter = namespace === "not_sensitive" ? setNotSensitive : setSensitive;
    setter(current => cursor
      ? { ...current, loadingMore: true, error: null }
      : { ...current, loading: true, loadingMore: false, error: null });
    const { controller, cleanup } = trackAbort();
    try {
      const page = await listPersonalVaultSecrets(namespace, cursor, identity, controller.signal);
      if (controller.signal.aborted || scope.aborted) return;
      setter(current => {
        const merged = cursor
          ? [...current.items, ...page.secrets.filter(item => !current.items.some(existing => existing.id === item.id))]
          : page.secrets;
        return { items: merged, nextCursor: page.next_cursor, loading: false, loadingMore: false, error: null };
      });
    } catch (cause) {
      if (!controller.signal.aborted && !scope.aborted) {
        setter(current => ({ ...current, loading: false, loadingMore: false, error: serviceErrorMessage(cause) }));
      }
    } finally {
      cleanup();
    }
  };

  useEffect(() => {
    void loadNamespace("not_sensitive", null);
    void loadNamespace("sensitive", null);
    return () => {
      for (const controller of activeOps.current) controller.abort();
      activeOps.current = [];
    };
  }, [identity.accountId, identity.userId, identity.generation]);

  const dialogOpen = Boolean(dialog);
  useLayoutEffect(() => {
    const el = dialogRef.current;
    if (dialogOpen && el && !el.open) el.showModal();
    return () => { el?.close(); };
  }, [dialogOpen]);

  const openAddDialog = () => {
    const namespace: PersonalSecretNamespace = filter === "sensitive" ? "sensitive" : "not_sensitive";
    setKeyInput("");
    setValueInput("");
    setValueTouched(false);
    setShowSecretValue(false);
    setTargetType("all_environment_configs");
    setSelectedEnvIds([]);
    setDialogError(null);
    setDialog({ mode: "add", namespace, secret: null });
  };

  const openEditDialog = async (item: VaultItem) => {
    if (readingValueId) return;
    let initialValue: string | undefined;
    let valueReadFailed = false;
    if (item.namespace === "not_sensitive") {
      setReadingValueId(item.secret.id);
      const { controller, cleanup } = trackAbort();
      try {
        initialValue = await readPersonalVaultVariableValue(item.secret.id, identity, controller.signal);
      } catch {
        valueReadFailed = true;
      } finally {
        cleanup();
        if (!scope.aborted) setReadingValueId(null);
      }
      if (scope.aborted) return;
    }
    setKeyInput(item.secret.env_var ?? item.secret.name);
    setValueInput(initialValue ?? "");
    setValueTouched(false);
    setShowSecretValue(false);
    const target = item.secret.target ?? { type: "all_environment_configs" as const };
    setTargetType(target.type);
    setSelectedEnvIds(target.type === "environment_config_ids" ? target.ids : []);
    setDialogError(null);
    setDialog({ mode: "edit", namespace: item.namespace, secret: item.secret, initialValue, valueReadFailed });
  };

  const openDeleteDialog = (item: VaultItem) => {
    setDialogError(null);
    setDialog({ mode: "delete", namespace: item.namespace, secret: item.secret });
  };

  const closeDialog = () => {
    if (submitting) return;
    setDialog(null);
    setDialogError(null);
  };

  const handleDialogSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!dialog || submitting || scope.aborted) return;
    const { controller, cleanup } = trackAbort();
    setSubmitting(true);
    setDialogError(null);
    try {
      if (dialog.mode === "delete" && dialog.secret) {
        await deletePersonalVaultSecrets(dialog.namespace, [dialog.secret.id], identity, controller.signal);
        if (controller.signal.aborted || scope.aborted) return;
        setDialog(null);
        await loadNamespace(dialog.namespace, null);
        return;
      }
      const keyError = validatePersonalSecretKey(keyInput);
      if (keyError) {
        setDialogError(keyValidationMessage(keyError));
        return;
      }
      if (dialog.mode === "add" && valueInput.length === 0) {
        setDialogError("请输入条目值。");
        return;
      }
      const target: PersonalSecretTarget = targetType === "all_environment_configs"
        ? { type: "all_environment_configs" }
        : { type: "environment_config_ids", ids: selectedEnvIds };
      if (target.type === "environment_config_ids" && target.ids.length === 0) {
        setDialogError("请至少选择一个适用环境，或切换为「所有环境配置」。");
        return;
      }
      const includeValue = dialog.mode === "add"
        ? valueInput
        : valueInput.length > 0 && (dialog.initialValue === undefined || valueTouched)
          ? valueInput
          : undefined;
      await upsertPersonalVaultSecret({
        namespace: dialog.namespace,
        ...(dialog.secret ? { id: dialog.secret.id } : {}),
        name: dialog.secret?.name ?? keyInput,
        envVar: keyInput,
        target,
        value: includeValue,
      }, identity, controller.signal);
      if (controller.signal.aborted || scope.aborted) return;
      const targetNamespace = dialog.namespace;
      setDialog(null);
      await loadNamespace(targetNamespace, null);
    } catch (cause) {
      if (!controller.signal.aborted && !scope.aborted) {
        setDialogError(serviceErrorMessage(cause));
      }
    } finally {
      cleanup();
      if (!scope.aborted) setSubmitting(false);
    }
  };

  const includeVars = filter !== "sensitive";
  const includeSecrets = filter !== "not_sensitive";
  const loading = (includeVars && notSensitive.loading) || (includeSecrets && sensitive.loading);
  const loadingMore = (includeVars && notSensitive.loadingMore) || (includeSecrets && sensitive.loadingMore);
  const error = (includeVars && notSensitive.error) || (includeSecrets && sensitive.error) || null;
  const hasMore = (includeVars && Boolean(notSensitive.nextCursor)) || (includeSecrets && Boolean(sensitive.nextCursor));

  const combined: VaultItem[] = [
    ...(includeVars ? notSensitive.items.map(secret => ({ namespace: "not_sensitive" as const, secret })) : []),
    ...(includeSecrets ? sensitive.items.map(secret => ({ namespace: "sensitive" as const, secret })) : []),
  ]
    .sort((a, b) => (a.secret.env_var ?? a.secret.name).localeCompare(b.secret.env_var ?? b.secret.name))
    .filter(({ secret }) => (secret.env_var ?? secret.name).toLowerCase().includes(query.trim().toLowerCase()));

  const keyCode = dialog && dialog.mode !== "delete" && keyInput.length > 0 ? validatePersonalSecretKey(keyInput) : null;
  const targetValid = targetType === "all_environment_configs" || selectedEnvIds.length > 0;
  const canSave = dialog?.mode === "delete"
    || (keyInput.length > 0 && keyCode === null && targetValid && (dialog?.mode === "edit" || valueInput.length > 0));

  return (
    <div className="cloud-vault-root">
      <div className="cloud-envs-toolbar cloud-vault-toolbar">
        <label className="cloud-envs-search">
          <Search size={16} aria-hidden="true" />
          <input
            aria-label="搜索个人保险库"
            maxLength={128}
            placeholder="搜索"
            value={query}
            onChange={event => setQuery(event.target.value.slice(0, 128))}
          />
        </label>
        <select
          className="cloud-vault-filter"
          aria-label="保险库条目类型"
          value={filter}
          onChange={event => setFilter(event.target.value as VaultFilter)}
        >
          <option value="all">全部类型</option>
          <option value="not_sensitive">环境变量</option>
          <option value="sensitive">网络密钥</option>
        </select>
        <button type="button" className="cloud-envs-create" onClick={openAddDialog}>
          <Plus size={16} aria-hidden="true" />添加
        </button>
      </div>

      {loading && combined.length === 0 && (
        <p className="cloud-envs-state" role="status">正在加载个人保险库…</p>
      )}
      {error && (
        <section className="cloud-envs-state" role="alert">
          <span>无法加载全部个人保险库条目</span>
          <p>{error}</p>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              if (includeVars) void loadNamespace("not_sensitive", null);
              if (includeSecrets) void loadNamespace("sensitive", null);
            }}
          >
            重试
          </button>
        </section>
      )}
      {!loading && !error && combined.length === 0 && (
        <p className="cloud-envs-state" role="status">
          {query.trim() ? "没有匹配的条目" : "暂无条目"}
        </p>
      )}
      {combined.length > 0 && (
        <section className="cloud-envs-list cloud-vault-list" aria-label="个人保险库条目">
          {combined.map(item => {
            const legacy = item.secret.env_var == null || item.secret.target == null;
            const label = item.secret.env_var ?? item.secret.name;
            const busy = readingValueId === item.secret.id;
            return (
              <div className="cloud-envs-row cloud-vault-row" key={`${item.namespace}:${item.secret.id}`}>
                <div className="cloud-envs-row-info">
                  <div className="cloud-vault-key">{label}</div>
                  <div className="cloud-vault-meta">
                    <span>{item.namespace === "not_sensitive" ? "环境变量" : "网络密钥"}</span>
                    <span>·</span>
                    <span>{formatTargetSummary(item.secret.target, environments)}</span>
                  </div>
                </div>
                <div className="cloud-vault-row-actions">
                  <button
                    type="button"
                    className="cloud-vault-btn"
                    disabled={legacy || busy}
                    onClick={() => void openEditDialog(item)}
                  >
                    {busy ? "读取中…" : "编辑"}
                  </button>
                  <button
                    type="button"
                    className="cloud-vault-btn cloud-vault-btn-danger"
                    disabled={busy}
                    onClick={() => openDeleteDialog(item)}
                  >
                    删除
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}
      {hasMore && (
        <div className="cloud-vault-load-more">
          <button
            type="button"
            className="cloud-vault-btn"
            disabled={loadingMore}
            onClick={() => {
              if (includeVars && notSensitive.nextCursor) void loadNamespace("not_sensitive", notSensitive.nextCursor);
              if (includeSecrets && sensitive.nextCursor) void loadNamespace("sensitive", sensitive.nextCursor);
            }}
          >
            {loadingMore ? "加载中…" : "加载更多"}
          </button>
        </div>
      )}

      {dialog && (
        <dialog
          ref={dialogRef}
          className="cloud-vault-dialog"
          aria-labelledby={dialogTitleId}
          onCancel={event => {
            event.preventDefault();
            closeDialog();
          }}
          onKeyDown={event => {
            event.stopPropagation();
            if (event.key === "Escape" && (event.nativeEvent?.isComposing || event.keyCode === 229 || submitting)) {
              event.preventDefault();
            }
          }}
        >
          <form onSubmit={event => void handleDialogSubmit(event)} className="cloud-vault-form">
            <h3 id={dialogTitleId}>
              {dialog.mode === "delete"
                ? `删除 ${dialog.secret?.env_var ?? dialog.secret?.name}？`
                : dialog.mode === "add"
                  ? "添加到个人保险库"
                  : dialog.namespace === "not_sensitive"
                    ? "编辑环境变量"
                    : "编辑网络密钥"}
            </h3>

            {dialog.mode === "delete" ? (
              <p className="cloud-vault-dialog-desc">
                此操作会从你的个人保险库永久移除该条目，后续新启动的云端任务将不再注入它。
              </p>
            ) : (
              <div className="cloud-vault-fields">
                <label className="cloud-vault-field">
                  <span>类型</span>
                  <select
                    value={dialog.namespace}
                    disabled={dialog.mode === "edit" || submitting}
                    onChange={event => setDialog(current => current ? { ...current, namespace: event.target.value as PersonalSecretNamespace } : null)}
                  >
                    <option value="not_sensitive">环境变量（任务及工具可见明文值）</option>
                    <option value="sensitive">网络密钥（出站请求时替换占位符）</option>
                  </select>
                </label>

                <label className="cloud-vault-field">
                  <span>键名</span>
                  <input
                    type="text"
                    className="cloud-vault-mono-input"
                    required
                    maxLength={256}
                    spellCheck={false}
                    placeholder="例如 API_TOKEN"
                    disabled={submitting}
                    value={keyInput}
                    onChange={event => setKeyInput(event.target.value)}
                  />
                  {keyCode && <span className="cloud-vault-field-error" role="alert">{keyValidationMessage(keyCode)}</span>}
                </label>

                <label className="cloud-vault-field">
                  <span>值</span>
                  <div className="cloud-vault-value-wrap">
                    <input
                      type={dialog.namespace === "not_sensitive" || showSecretValue ? "text" : "password"}
                      className="cloud-vault-mono-input"
                      required={dialog.mode === "add"}
                      autoComplete={dialog.namespace === "not_sensitive" ? "off" : "new-password"}
                      spellCheck={false}
                      disabled={submitting}
                      placeholder={dialog.mode === "edit" && dialog.namespace === "sensitive" ? "••••••••••••" : "输入值"}
                      value={valueInput}
                      onChange={event => { setValueInput(event.target.value); setValueTouched(true); }}
                    />
                    {dialog.namespace === "sensitive" && (
                      <button
                        type="button"
                        className="cloud-vault-eye-btn"
                        aria-label={showSecretValue ? "隐藏值" : "显示值"}
                        disabled={submitting}
                        onClick={() => setShowSecretValue(v => !v)}
                      >
                        {showSecretValue ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    )}
                  </div>
                  {dialog.mode === "edit" && (
                    <span className="cloud-vault-field-hint">
                      {dialog.namespace === "not_sensitive"
                        ? dialog.valueReadFailed
                          ? "未能读取已保存的值。你仍可输入新值覆盖，或留空保留原值。"
                          : "保持不变或留空将保留已保存的值。"
                        : "已保存的值已隐藏，留空将保留原值。"}
                    </span>
                  )}
                </label>

                <div className="cloud-vault-field">
                  <span>适用于</span>
                  <select
                    aria-label="适用于"
                    value={targetType}
                    disabled={submitting}
                    onChange={event => setTargetType(event.target.value as "all_environment_configs" | "environment_config_ids")}
                  >
                    <option value="all_environment_configs">所有环境配置</option>
                    <option value="environment_config_ids">选定环境</option>
                  </select>
                  {targetType === "environment_config_ids" && (
                    <div className="cloud-vault-env-checklist">
                      {environments.length === 0 ? (
                        <span className="cloud-vault-field-hint">当前没有已保存的环境，请改选「所有环境配置」。</span>
                      ) : (
                        environments.map(env => {
                          const checked = selectedEnvIds.includes(env.id);
                          return (
                            <label key={env.id} className="cloud-vault-check-row">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={submitting}
                                onChange={event => {
                                  setSelectedEnvIds(current =>
                                    event.target.checked
                                      ? [...current, env.id]
                                      : current.filter(id => id !== env.id),
                                  );
                                }}
                              />
                              <span>{env.name}</span>
                            </label>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {dialogError && <p role="alert" className="cloud-vault-field-error">{dialogError}</p>}

            <footer className="cloud-vault-dialog-footer">
              <button type="button" className="cloud-vault-btn" disabled={submitting} onClick={closeDialog}>
                取消
              </button>
              <button
                type="submit"
                className={dialog.mode === "delete" ? "cloud-vault-btn cloud-vault-btn-danger-solid" : "cloud-envs-create"}
                disabled={submitting || !canSave}
              >
                {submitting
                  ? dialog.mode === "delete" ? "删除中…" : "保存中…"
                  : dialog.mode === "delete" ? "删除" : "保存"}
              </button>
            </footer>
          </form>
        </dialog>
      )}
    </div>
  );
};
