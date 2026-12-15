import React, { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import type { CodeReviewPreferencesState } from "../reviewPreferences";
import { GeneralPreferenceSelect } from "./GeneralPreferenceSelect";
import { ReviewProviderSettings } from "./ReviewProviderSettings";
import "./SettingsGeneralRows.css";
import "./CodeReviewSettings.css";

// Official 26.1120.6357.0 checkmark-lg-light-16 (ClXH)
function CheckmarkIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M12.7216 2.99666C12.8863 2.75824 13.2125 2.69837 13.4511 2.86287C13.6895 3.0274 13.75 3.35377 13.5858 3.59236L7.20011 12.8472C6.97922 13.1685 6.52057 13.2111 6.24405 12.9361L2.45987 9.18123C2.25451 8.97704 2.25305 8.64475 2.45694 8.43904C2.66115 8.23343 2.99433 8.23205 3.20011 8.43611L6.62296 11.8326L12.7216 2.99666Z"
        fill="currentColor"
      />
    </svg>
  );
}

type UnmountFlushRecord = {
  draft: string;
  saved: string;
  state: "pending" | "error";
  promise: Promise<boolean>;
};
const unmountFlushes = new Map<string, UnmountFlushRecord>();

export interface CodeReviewTogglePreference {
  enabled: boolean;
  saving: boolean;
  error: string;
  onChange: (value: boolean) => void;
}

export function CodeReviewSettings({
  state,
  providerScope = "local",
  collapseTestFiles,
}: {
  state: CodeReviewPreferencesState;
  providerScope?: string;
  collapseTestFiles?: CodeReviewTogglePreference;
}) {
  const current = useRef(state);
  current.current = state;
  const scopeRef = useRef(providerScope);
  scopeRef.current = providerScope;
  const mounted = useRef(true);
  const revision = useRef(0);
  const pending = useRef<{ revision: number; promise: Promise<boolean> } | null>(null);
  const feedback = useRef<number | undefined>(undefined);
  const dirty = state.draft !== state.preferences.localReviewInstructions;
  const initialUnmountRecord = (() => {
    const record = unmountFlushes.get(providerScope);
    if (!record) return null;
    if (dirty && record.draft === state.draft && record.saved === state.preferences.localReviewInstructions) return record;
    if (record.state === "error") unmountFlushes.delete(providerScope);
    return null;
  })();
  const initialStatus: "idle" | "dirty" | "saving" | "saved" | "error" = initialUnmountRecord
    ? (initialUnmountRecord.state === "error" ? "error" : "saving")
    : "idle";
  const [status, setStatus] = useState<"idle" | "dirty" | "saving" | "saved" | "error">(initialStatus);
  const statusRef = useRef(status);
  statusRef.current = status;
  const flush = (): Promise<boolean> => {
    const ticket = revision.current;
    if (pending.current?.revision === ticket) return pending.current.promise;
    const latest = current.current;
    if (!latest.ready) return Promise.resolve(false);
    if (!pending.current && latest.draft === latest.preferences.localReviewInstructions) return Promise.resolve(true);
    unmountFlushes.delete(scopeRef.current);
    window.clearTimeout(feedback.current);
    if (mounted.current) { statusRef.current = "saving"; setStatus("saving"); }
    const promise = latest.save({ localReviewInstructions: latest.draft }).then(ok => {
      if (!mounted.current || pending.current?.promise !== promise) return ok;
      if (revision.current !== ticket) { statusRef.current = "dirty"; setStatus("dirty"); return ok; }
      const nextStatus = ok ? "saved" : "error";
      statusRef.current = nextStatus;
      setStatus(nextStatus);
      if (ok) feedback.current = window.setTimeout(() => {
        if (mounted.current && revision.current === ticket) { statusRef.current = "idle"; setStatus("idle"); }
      }, 3000);
      return ok;
    }).finally(() => { if (pending.current?.promise === promise) pending.current = null; });
    pending.current = { revision: ticket, promise };
    return promise;
  };
  useEffect(() => {
    if (!dirty || !state.ready || status === "error" || status === "saving") return;
    const timer = window.setTimeout(() => {
      void flush();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [state.draft, state.ready, dirty, status === "error", status === "saving"]);
  useEffect(() => {
    mounted.current = true;
    const scope = scopeRef.current;
    const pendingRecord = unmountFlushes.get(scope);
    if (
      pendingRecord?.state === "pending" &&
      pendingRecord.draft === current.current.draft &&
      pendingRecord.saved === current.current.preferences.localReviewInstructions &&
      current.current.draft !== current.current.preferences.localReviewInstructions
    ) {
      const mountRevision = revision.current;
      pending.current = { revision: mountRevision, promise: pendingRecord.promise };
      void pendingRecord.promise.then(ok => {
        if (pending.current?.promise === pendingRecord.promise) pending.current = null;
        if (!mounted.current) return;
        if (revision.current !== mountRevision) { statusRef.current = "dirty"; setStatus("dirty"); return; }
        const nextStatus = ok ? "saved" : "error";
        statusRef.current = nextStatus;
        setStatus(nextStatus);
        if (ok) feedback.current = window.setTimeout(() => {
          if (mounted.current && revision.current === mountRevision) { statusRef.current = "idle"; setStatus("idle"); }
        }, 3000);
      });
    }
    return () => {
      mounted.current = false;
      window.clearTimeout(feedback.current);
      const latest = current.current;
      const latestScope = scopeRef.current;
      const hasDirty = latest.draft !== latest.preferences.localReviewInstructions;
      if (statusRef.current === "error" && !pending.current && hasDirty) {
        unmountFlushes.set(latestScope, {
          draft: latest.draft,
          saved: latest.preferences.localReviewInstructions,
          state: "error",
          promise: Promise.resolve(false),
        });
        return;
      }
      if (latest.ready && (pending.current || hasDirty)) {
        const flushedDraft = latest.draft;
        const flushedSaved = latest.preferences.localReviewInstructions;
        const promise = flush();
        const record: UnmountFlushRecord = { draft: flushedDraft, saved: flushedSaved, state: "pending", promise };
        unmountFlushes.set(latestScope, record);
        void promise.then(ok => {
          if (unmountFlushes.get(latestScope) !== record) return;
          if (ok) unmountFlushes.delete(latestScope);
          else record.state = "error";
        });
      }
    };
  }, []);
  const target = state.preferences.githubLinkTarget;
  const unsupportedTarget = target !== "code-review-tab" && target !== "github";
  return <div className="settings-scroll-container code-review-settings">
    {(state.error || state.syncError) && <div className="code-review-top">
      {state.error && <div role="alert" className="error-banner code-review-error-banner">
        <span>{state.error}</span>
        {!state.ready && <button type="button" className="secondary-btn-sm" disabled={state.busy}
          onClick={() => void state.load()}>重试</button>}
      </div>}
      {state.syncError && <div role="alert" className="error-banner code-review-error-banner">
        <span>{state.syncError}</span>
        <button type="button" className="secondary-btn-sm" onClick={state.retrySync}>重试同步</button>
      </div>}
    </div>}
    <section className="settings-general-group" aria-labelledby="code-review-app-preferences-heading">
      <h3 id="code-review-app-preferences-heading">应用偏好设置</h3>
      <div className="settings-general-card code-review-card">
        <div className="settings-general-row">
          <div className="settings-general-copy">
            <label htmlFor="code-review-link-target">审查链接的打开位置</label>
            {unsupportedTarget && <p role="status" className="code-review-row-note">当前已保存不受支持的打开位置（{target}），请重新选择。</p>}
          </div>
          <div className="settings-general-control">
            <GeneralPreferenceSelect
              id="code-review-link-target"
              label="审查链接的打开位置"
              value={target}
              disabled={!state.ready || state.busy}
              className="code-review-select"
              placeholder={unsupportedTarget ? `请选择打开位置（原值：${target}）` : undefined}
              options={[
                { value: "code-review-tab", label: "代码审查标签页" },
                { value: "github", label: "遵循浏览器设置" },
              ]}
              onChange={value => void state.save({ githubLinkTarget: value })}
            />
          </div>
        </div>
        <div className="settings-general-row" title="当前桌面客户端暂不支持自定义审查链接复制格式">
          <div className="settings-general-copy">
            <label htmlFor="code-review-copy-link-target">将审查链接复制为</label>
          </div>
          <div className="settings-general-control">
            <GeneralPreferenceSelect
              id="code-review-copy-link-target"
              label="将审查链接复制为"
              value="provider"
              disabled
              className="code-review-select"
              options={[
                { value: "chatgpt", label: "ChatGPT 链接" },
                { value: "provider", label: "托管平台链接" },
              ]}
              onChange={() => {}}
            />
          </div>
        </div>
        <ReviewProviderSettings scope={providerScope} />
        {collapseTestFiles && (
          <div className="settings-general-row">
            <div className="settings-general-copy">
              <label htmlFor="code-review-collapse-test-files">默认折叠测试文件差异</label>
              <p id="code-review-collapse-test-files-description">关闭后，打开审查时将默认展开测试文件的差异</p>
              {collapseTestFiles.error && <p role="alert">{collapseTestFiles.error}</p>}
            </div>
            <div className="settings-general-control">
              <label className="switch-control">
                <input
                  id="code-review-collapse-test-files"
                  type="checkbox"
                  role="switch"
                  checked={collapseTestFiles.enabled}
                  disabled={collapseTestFiles.saving}
                  aria-label="默认折叠测试文件差异"
                  aria-describedby="code-review-collapse-test-files-description"
                  onChange={event => collapseTestFiles.onChange(event.target.checked)}
                />
                <span className="switch-slider" aria-hidden="true" />
              </label>
            </div>
          </div>
        )}
      </div>
    </section>
    <section className="code-review-instructions" aria-labelledby="code-review-instructions-heading">
      <div className="code-review-instructions-header">
        <div className="code-review-instructions-heading">
          <h3 id="code-review-instructions-heading">审查说明</h3>
          <p>适用于所有代码仓库，会添加到你在“代码审查”中发起的审查中</p>
        </div>
        <div className="code-review-instructions-actions">
          {(dirty || status === "saving" || status === "error") && <button type="button" className="secondary-btn-sm code-review-instructions-save"
            disabled={!state.ready || status === "saving"}
            onClick={() => void flush()}>{status === "saving" ? "正在保存…" : "保存"}</button>}
          {!dirty && status === "saved" && <span role="status" aria-live="polite" className="code-review-instructions-saved">
            <CheckmarkIcon />
            <span>已保存</span>
          </span>}
        </div>
      </div>
      <textarea
        id="code-review-local-instructions"
        aria-label="审查说明"
        placeholder="例如：我最关心的是数据模型。告诉我我们可能在哪些地方把事情搞得太复杂了。"
        rows={10}
        value={state.draft}
        disabled={!state.ready}
        onChange={event => {
          const nextValue = event.target.value;
          revision.current += 1;
          unmountFlushes.delete(scopeRef.current);
          window.clearTimeout(feedback.current);
          const nextDirty = nextValue !== state.preferences.localReviewInstructions;
          const nextStatus = pending.current ? "saving" : nextDirty ? "dirty" : "idle";
          statusRef.current = nextStatus;
          setStatus(nextStatus);
          state.setDraft(nextValue);
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
            event.preventDefault();
            void flush();
          }
        }}
      />
      {status === "error" && <p role="alert" className="code-review-instructions-error">未能保存说明，草稿已保留，请重试。</p>}
    </section>
    <section className="settings-general-group" aria-labelledby="code-navigation-heading">
      <h3 id="code-navigation-heading">代码导航</h3>
      <div className="settings-general-card code-review-card">
        <div className="settings-general-row" title="当前桌面客户端未内置语言服务器宿主">
          <div className="settings-general-copy">
            <label htmlFor="code-navigation-enable">启用代码导航</label>
            <p id="code-navigation-enable-desc">使用语言服务器查找项目中的定义和引用</p>
          </div>
          <div className="settings-general-control">
            <label className="switch-control" title="当前桌面客户端未内置语言服务器宿主">
              <input
                id="code-navigation-enable"
                type="checkbox"
                role="switch"
                checked={false}
                disabled
                aria-label="启用代码导航"
                aria-describedby="code-navigation-enable-desc"
                onChange={() => {}}
              />
              <span className="switch-slider" aria-hidden="true" />
            </label>
          </div>
        </div>
      </div>
    </section>
    <section className="settings-general-group code-review-repos-section" aria-labelledby="code-review-repos-heading">
      <div className="code-review-repos-header">
        <h3 id="code-review-repos-heading">代码仓库</h3>
        <div title="请关联 GitHub 账户以配置代码仓库审查">
          <GeneralPreferenceSelect
            id="code-review-repos-provider"
            label="Git 服务提供商"
            value="github"
            disabled
            className="code-review-select"
            options={[
              { value: "github", label: "GitHub" },
              { value: "gitlab", label: "GitLab" },
            ]}
            onChange={() => {}}
          />
        </div>
      </div>
      <p className="code-review-repos-desc">选择一个代码仓库，为其配置自动审查</p>
      <label className="code-review-repos-search-wrap" title="关联 GitHub 账户后可搜索代码仓库">
        <Search size={14} aria-hidden="true" />
        <input
          id="code-review-repository-search"
          type="search"
          className="code-review-repos-search"
          aria-label="搜索代码仓库"
          placeholder="搜索代码仓库"
          value=""
          disabled
          onChange={() => {}}
        />
      </label>
      <div className="code-review-repos-empty" role="status">
        关联 GitHub 账户以配置代码仓库审查
      </div>
    </section>
  </div>;
}
