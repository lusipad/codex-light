import React, { useEffect, useRef, useState } from "react";
import { tauriListen } from "../bridge";
import { serviceErrorMessage, serviceIdentity, readReviewProviderAccess, updateReviewProviderPreference,
  type ReviewProviderAccess, type ReviewProviderPreferences } from "../chatgptService";
import { GeneralPreferenceSelect } from "./GeneralPreferenceSelect";

// Official 26.1120.6357.0 loading spinner (FyDI)
function SpinnerIcon() {
  return (
    <svg className="code-review-spinner" width={16} height={16} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        opacity={0.3}
        d="M18 12C18 8.68629 15.3137 6 12 6C8.68629 6 6 8.68629 6 12C6 15.3137 8.68629 18 12 18C15.3137 18 18 15.3137 18 12ZM20 12C20 16.4183 16.4183 20 12 20C7.58172 20 4 16.4183 4 12C4 7.58172 7.58172 4 12 4C16.4183 4 20 7.58172 20 12Z"
        fill="currentColor"
      />
      <path
        d="M12 4C16.4183 4 20 7.58172 20 12C20 16.4183 16.4183 20 12 20C7.58172 20 4 16.4183 4 12H6C6 15.3137 8.68629 18 12 18C15.3137 18 18 15.3137 18 12C18 8.68629 15.3137 6 12 6V4Z"
        fill="currentColor"
      />
    </svg>
  );
}

// 修改前用例：CRB06 身份/作用域晚到隔离；CRB07 gate 回退不写回；
// CRB08 真实实例/失效选择、保存失败重试、监听失败恢复。
type Change = { [K in keyof ReviewProviderPreferences]: { field: K; value: ReviewProviderPreferences[K] } }[keyof ReviewProviderPreferences];
export function ReviewProviderSettings({ scope }: { scope: string }) {
  const [snapshot, setSnapshot] = useState<{ scope: string; access: ReviewProviderAccess } | null>(null);
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState<Change | null>(null);
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const epoch = useRef(0);
  const operation = useRef<AbortController | null>(null);
  const saving = useRef(false);
  const queuedRefresh = useRef<(() => void) | null>(null);
  const access = snapshot?.scope === scope ? snapshot.access : null;

  useEffect(() => {
    let alive = true;
    const unlisten: (() => void)[] = [];
    const valid = (ticket: number) => alive && currentScope.current === scope && epoch.current === ticket;
    const load = async (preserveFailure = false) => {
      if (!alive || currentScope.current !== scope) return;
      const ticket = ++epoch.current;
      operation.current?.abort();
      const controller = new AbortController();
      operation.current = controller;
      saving.current = false;
      queuedRefresh.current = null;
      setSnapshot(null); setBusy(false);
      if (!preserveFailure) { setError(""); setFailed(null); }
      try {
        const identity = await serviceIdentity(controller.signal);
        if (!valid(ticket)) return;
        const next = await readReviewProviderAccess(identity, controller.signal);
        if (valid(ticket)) setSnapshot({ scope, access: next });
      } catch (cause) {
        if (valid(ticket)) setError(serviceErrorMessage(cause));
      }
    };
    const register = async (name: string, handler: (payload: any) => void) => {
      try {
        const stop = await tauriListen(name, handler);
        if (alive) unlisten.push(stop); else stop();
      } catch (cause) {
        if (alive && currentScope.current === scope) setSyncError(`提供商设置同步失败：${serviceErrorMessage(cause)}`);
      }
    };
    setSyncError("");
    void Promise.all([
      register("code-review-provider-preferences-changed", () => {
        if (!alive) return;
        if (saving.current) queuedRefresh.current = () => { void load(true); };
        else void load(true);
      }),
      register("app-server:notification", payload => { if (alive && payload?.method === "account/updated") void load(); }),
      register("app-server:status", payload => { if (alive && payload?.connected) void load(); }),
    ]).then(() => { if (alive) void load(); });
    return () => {
      alive = false; ++epoch.current; operation.current?.abort();
      saving.current = false; queuedRefresh.current = null; unlisten.forEach(stop => stop());
    };
  }, [scope, retry]);

  const save = async (change: Change) => {
    if (!access || saving.current || currentScope.current !== scope) return;
    saving.current = true; setBusy(true); setError(""); setFailed(null);
    const ticket = ++epoch.current;
    operation.current?.abort();
    const controller = new AbortController();
    operation.current = controller;
    const valid = () => currentScope.current === scope && epoch.current === ticket && !controller.signal.aborted;
    try {
      const next = await updateReviewProviderPreference(change.field, change.value, access.identity, controller.signal, access.preferences[change.field]);
      if (valid()) setSnapshot({ scope, access: next });
    } catch (cause) {
      if (valid()) { setError(serviceErrorMessage(cause)); setFailed(change); }
    } finally {
      if (valid()) {
        saving.current = false; setBusy(false);
        const refresh = queuedRefresh.current;
        queuedRefresh.current = null;
        refresh?.();
      }
    }
  };
  const stored = access?.preferences.gitHostingProvider;
  const known = stored === "github" || stored === "gitlab";
  const effective = stored === "gitlab" && access?.capabilities.gitlab !== true ? "github" : stored;
  const selected = access?.preferences.githubConnection;
  const connectionsError = access?.githubConnectionsError;
  const connections = access?.githubConnections ?? [];
  const connectionIndex = selected ? connections.findIndex(item => item.hostname === selected.hostname &&
    item.connection.connectorId === selected.connectorId && item.connection.accountLinkId === selected.accountLinkId) : -1;
  const gitlabError = access?.gitlabInstancesError;
  const gitlabInstances = [...(access?.gitlabInstances ?? [])].sort((left, right) => left.hostname.localeCompare(right.hostname));
  const gitlabSelected = access?.preferences.gitlabConnectorId;
  const gitlabDefault = gitlabSelected === null || gitlabSelected === "connector_0c9786b2f41f41558056126bdb46c9bd";
  const gitlabFound = gitlabInstances.some(item => item.connectorId === gitlabSelected);
  const providerOptions = [
    { value: "github", label: "GitHub" },
    ...(access?.capabilities.gitlab === true ? [{ value: "gitlab", label: "GitLab" }] : []),
  ];
  const githubInstanceValue = !selected ? "default" : connectionIndex < 0 ? "unavailable" : String(connectionIndex);
  const githubInstanceOptions = [
    { value: "default", label: "github.com" },
    ...connections.map((item, index) => ({
      value: String(index),
      label: item.name ? `${item.hostname} — ${item.name}` : item.hostname,
    })),
  ];
  const gitlabInstanceValue = gitlabDefault ? "default" : gitlabFound ? gitlabSelected! : "unavailable";
  const gitlabInstanceOptions = [
    { value: "default", label: "gitlab.com" },
    ...gitlabInstances.map(item => ({
      value: item.connectorId,
      label: item.name ? `${item.hostname} — ${item.name}` : item.hostname,
    })),
  ];
  return <>
    {syncError && <div role="alert" className="settings-general-row">
      <div className="settings-general-copy">
        <span className="code-review-row-error">{syncError}</span>
      </div>
      <div className="settings-general-control">
        <button type="button" className="secondary-btn-sm" onClick={() => setRetry(value => value + 1)}>重试同步</button>
      </div>
    </div>}
    {error && !access && <div className="settings-general-row" title="需要登录 ChatGPT 账户以选择代码审查服务提供商">
      <div className="settings-general-copy">
        <label htmlFor="code-review-provider-disabled">代码审查服务提供商</label>
        <p role="status" className="code-review-row-note">{error}</p>
      </div>
      <div className="settings-general-control code-review-inline-actions">
        <GeneralPreferenceSelect
          id="code-review-provider-disabled"
          label="代码审查服务提供商"
          value="github"
          disabled
          className="code-review-select"
          options={[{ value: "github", label: "GitHub" }]}
          onChange={() => {}}
        />
        <button type="button" className="secondary-btn-sm" disabled={busy}
          onClick={() => setRetry(value => value + 1)}>重试</button>
      </div>
    </div>}
    {error && access && <div role="alert" className="settings-general-row">
      <div className="settings-general-copy">
        <span className="code-review-row-error">{error}</span>
      </div>
      <div className="settings-general-control code-review-inline-actions">
        <button type="button" className="secondary-btn-sm" disabled={busy}
          onClick={() => failed && access ? void save(failed) : setRetry(value => value + 1)}>重试</button>
        {failed && <button type="button" className="secondary-btn-sm" disabled={busy} onClick={() => setRetry(value => value + 1)}>重新读取</button>}
      </div>
    </div>}
    {!access && !error && <div className="settings-general-row">
      <div className="settings-general-copy">
        <span role="status" className="code-review-loading-row"><SpinnerIcon /><span>正在读取代码审查服务提供商…</span></span>
      </div>
    </div>}
    {access && <>
      <div className="settings-general-row">
        <div className="settings-general-copy">
          <label htmlFor="code-review-provider">代码审查服务提供商</label>
          {stored === "gitlab" && effective === "github" && <p role="status" className="code-review-row-note">当前无法确认 GitLab 使用资格，暂用 GitHub；已保存的 GitLab 偏好未更改。</p>}
          {!known && <p role="status" className="code-review-row-note">已保留原提供商设置，请明确选择支持的提供商。</p>}
        </div>
        <div className="settings-general-control">
          <GeneralPreferenceSelect
            id="code-review-provider"
            label="代码审查服务提供商"
            value={effective ?? "github"}
            disabled={busy}
            className="code-review-select"
            placeholder={!known ? `不支持的原值：${stored}` : undefined}
            options={providerOptions}
            onChange={value => {
              if (value === "github" || (value === "gitlab" && access.capabilities.gitlab === true))
                void save({ field: "gitHostingProvider", value });
            }}
            onReselect={stored !== effective && effective === "github"
              ? () => void save({ field: "gitHostingProvider", value: "github" })
              : undefined}
          />
        </div>
      </div>
      {effective === "github" && access.capabilities.githubInstances === true && <div className="settings-general-row">
        <div className="settings-general-copy">
          <label htmlFor="code-review-github-instance">GitHub 实例</label>
          {connectionsError
            ? <p role="alert" className="code-review-row-error code-review-copy-alert">无法加载已连接的 GitHub 实例：{connectionsError}</p>
            : selected && connectionIndex < 0
              ? <p role="status" className="code-review-row-note">已保存连接（{selected.hostname}）不在当前账号的可用列表中，未自动替换。</p>
              : <p>选择 github.com 或已连接的实例</p>}
        </div>
        <div className="settings-general-control code-review-inline-actions">
          <GeneralPreferenceSelect
            id="code-review-github-instance"
            label="GitHub 实例"
            value={githubInstanceValue}
            disabled={busy || !!connectionsError || access.githubConnections === null}
            className="code-review-select"
            placeholder={selected && connectionIndex < 0 ? (connectionsError ? `${selected.hostname}（连接读取失败，保留原值）` : "所选连接不可用") : undefined}
            options={githubInstanceOptions}
            onChange={value => {
              if (busy || connectionsError || access.githubConnections === null) return;
              const item = connections[Number(value)];
              if (value === "default") void save({ field: "githubConnection", value: null });
              else if (item) void save({ field: "githubConnection", value: { hostname: item.hostname, ...item.connection } });
            }}
          />
          {connectionsError && <button type="button" className="secondary-btn-sm" disabled={busy}
            onClick={() => setRetry(value => value + 1)}>重试读取实例</button>}
        </div>
      </div>}
      {effective === "gitlab" && <div className="settings-general-row">
        <div className="settings-general-copy">
          <label htmlFor="code-review-gitlab-instance">GitLab 实例</label>
          {gitlabError
            ? <p role="alert" className="code-review-row-error code-review-copy-alert">无法加载已连接的 GitLab 实例：{gitlabError}</p>
            : !gitlabDefault && !gitlabFound
              ? <p role="status" className="code-review-row-note">已保存连接不在当前账号的 GitLab 可用列表中，未自动替换。</p>
              : <p>选择 gitlab.com 或已连接的实例</p>}
        </div>
        <div className="settings-general-control code-review-inline-actions">
          <GeneralPreferenceSelect
            id="code-review-gitlab-instance"
            label="GitLab 实例"
            value={gitlabInstanceValue}
            disabled={busy || !!gitlabError || access.gitlabInstances === null}
            className="code-review-select"
            placeholder={!gitlabDefault && !gitlabFound ? (gitlabError ? "已保存的企业连接（读取失败，保留原值）" : "所选连接不可用") : undefined}
            options={gitlabInstanceOptions}
            onChange={value => {
              if (busy || gitlabError || access.gitlabInstances === null) return;
              if (value === "default") void save({ field: "gitlabConnectorId", value: null });
              else if (gitlabInstances.some(item => item.connectorId === value))
                void save({ field: "gitlabConnectorId", value });
            }}
          />
          {gitlabError && <button type="button" className="secondary-btn-sm" disabled={busy}
            onClick={() => setRetry(value => value + 1)}>重试读取 GitLab 实例</button>}
        </div>
      </div>}
      {busy && <div className="settings-general-row">
        <div className="settings-general-copy">
          <p role="status" className="code-review-row-note">正在保存提供商设置…</p>
        </div>
      </div>}
    </>}
  </>;
}
