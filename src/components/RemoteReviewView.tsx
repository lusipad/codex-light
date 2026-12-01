import React, { useEffect, useRef, useState } from "react";
import { tauriListen } from "../bridge";
import { readRemotePullRequest, serviceIdentity } from "../chatgptService";
import { parseRemotePullRequestUrl, type RemotePullRequest } from "../remoteReview";
import { openWebLink } from "../webLinks";
import { MarkdownView } from "./MarkdownView";
import { PinnedReviewChanges } from "./PinnedReviewChanges";
import "./CodeReviewView.css";
import "./RemoteReviewView.css";

function CodeReviewEmblemIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="6" cy="18" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
      <path d="M6 8.5v7" />
      <path d="M13 6h3a2 2 0 0 1 2 2v7.5" />
      <path d="M15 4l-2 2 2 2" />
    </svg>
  );
}

function GitHubMarkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

function GitLabMarkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M22.65 14.39 12 22.13 1.35 14.39a.84.84 0 0 1-.3-.94l1.22-3.78 2.44-7.51A.42.42 0 0 1 4.82 2a.43.43 0 0 1 .58 0 .42.42 0 0 1 .11.18l2.44 7.49h8.1l2.44-7.51A.42.42 0 0 1 18.6 2a.43.43 0 0 1 .58 0 .42.42 0 0 1 .11.18l2.44 7.51L23 13.45a.84.84 0 0 1-.35.94Z" />
    </svg>
  );
}

export function RemoteReviewView({ url, scope, onOpenUrl, onBack }: {
  url: string; scope: string; onOpenUrl: (url: string) => void; onBack: () => void;
}) {
  const [draft, setDraft] = useState(url);
  const [snapshot, setSnapshot] = useState<{ url: string; scope: string; value: RemotePullRequest } | null>(null);
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const current = useRef({ url, scope });
  current.current = { url, scope };
  const epoch = useRef(0);
  const operation = useRef<AbortController | null>(null);
  const value = snapshot?.url === url && snapshot.scope === scope ? snapshot.value : null;
  useEffect(() => { setDraft(url); }, [url]);
  useEffect(() => {
    let alive = true;
    const listeners: (() => void)[] = [];
    const valid = (ticket: number) => alive && current.current.scope === scope && current.current.url === url && epoch.current === ticket;
    const load = async () => {
      if (!alive || current.current.scope !== scope || current.current.url !== url) return;
      const ticket = ++epoch.current;
      operation.current?.abort();
      const controller = new AbortController();
      operation.current = controller;
      setSnapshot(null); setError(""); setBusy(!!url);
      if (!url) return;
      try {
        const identity = await serviceIdentity(controller.signal);
        if (!valid(ticket)) return;
        const next = await readRemotePullRequest(url, identity, controller.signal);
        if (valid(ticket)) setSnapshot({ url, scope, value: next });
      } catch (cause) {
        if (valid(ticket)) setError(String(cause));
      } finally {
        if (valid(ticket)) setBusy(false);
      }
    };
    const register = async (name: string, handler: (payload: any) => void) => {
      try {
        const stop = await tauriListen(name, handler);
        if (alive) listeners.push(stop); else stop();
      } catch (cause) {
        if (alive && current.current.scope === scope && current.current.url === url) setSyncError(`无法订阅代码审查状态：${String(cause)}`);
      }
    };
    setSyncError("");
    void Promise.all([
      register("code-review-provider-preferences-changed", () => { void load(); }),
      register("app-server:notification", payload => { if (payload?.method === "account/updated") void load(); }),
      register("app-server:status", () => { void load(); }),
    ]).then(() => { if (alive) void load(); });
    return () => { alive = false; ++epoch.current; operation.current?.abort(); listeners.forEach(stop => stop()); };
  }, [url, scope, retry]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const target = parseRemotePullRequestUrl(draft);
      setDraft(target.url);
      if (target.url === url) { if (!busy) setRetry(value => value + 1); }
      else onOpenUrl(target.url);
    } catch (cause) { setError(String(cause)); }
  };
  const openExternal = async () => {
    const ticket = epoch.current;
    const valid = () => current.current.scope === scope && current.current.url === url && epoch.current === ticket;
    try { await openWebLink(parseRemotePullRequestUrl(url).url, valid); }
    catch (cause) { if (valid()) setError(String(cause)); }
  };

  return <section className="code-review-view remote-review-view" aria-label="代码审查">
    {url ? (
      <>
        <header className="review-header">
          <div className="review-header-left">
            <button type="button" className="review-back-btn" onClick={onBack}>← 返回</button>
            <h1 className="review-title">代码审查</h1>
          </div>
          <button type="button" className="secondary-btn-sm" onClick={() => void openExternal()}>在浏览器中打开 Pull Request</button>
        </header>
        <form onSubmit={submit} className="remote-review-url-form">
          <label className="form-field"><span>GitHub Pull Request</span><input type="text" inputMode="url" autoCapitalize="none" spellCheck={false} aria-label="Pull Request 链接"
            value={draft} placeholder="https://github.com/owner/repository/pull/123" onChange={event => setDraft(event.target.value)} /></label>
          <button type="submit" className="primary-btn" disabled={!draft.trim()}>打开 Pull Request</button>
        </form>
      </>
    ) : (
      <>
        <div className="remote-review-topbar">
          <button type="button" className="review-back-btn" onClick={onBack}>← 返回</button>
        </div>
        <div className="remote-review-onboarding">
          <div className="remote-review-onboarding-icon" aria-hidden="true">
            <CodeReviewEmblemIcon />
          </div>
          <div className="remote-review-onboarding-copy">
            <h1 className="review-title remote-review-onboarding-title">代码审查</h1>
            <p className="remote-review-onboarding-desc">使用 Codex 审查代码，发现问题并修复问题</p>
          </div>
          <div className="remote-review-onboarding-actions">
            <button
              type="button"
              className="remote-review-provider-btn is-primary"
              disabled
              title="远端 GitHub/GitLab 账号 OAuth 授权暂不可用"
            >
              <GitHubMarkIcon />
              <span>设置 GitHub</span>
            </button>
            <button
              type="button"
              className="remote-review-provider-btn is-secondary"
              disabled
              title="远端 GitHub/GitLab 账号 OAuth 授权暂不可用"
            >
              <GitLabMarkIcon />
              <span>设置 GitLab（测试版）</span>
            </button>
          </div>
        </div>
        <div className="remote-review-manual-block">
          <form onSubmit={submit} className="remote-review-url-form is-compact">
            <label className="form-field"><span>GitHub Pull Request</span><input type="text" inputMode="url" autoCapitalize="none" spellCheck={false} aria-label="Pull Request 链接"
              value={draft} placeholder="https://github.com/owner/repository/pull/123" onChange={event => setDraft(event.target.value)} /></label>
            <button type="submit" className="primary-btn" disabled={!draft.trim()}>打开 Pull Request</button>
          </form>
          <p role="status" className="remote-review-url-hint">打开 Pull Request 后查看描述和更改。</p>
        </div>
      </>
    )}
    {syncError && <p role="alert" className="error-banner">{syncError} <button type="button" className="secondary-btn-sm"
      onClick={() => setRetry(value => value + 1)}>重试同步</button></p>}
    {error && <p role="alert" className="error-banner">{error} {url && <button type="button" className="secondary-btn-sm" disabled={busy}
      onClick={() => setRetry(value => value + 1)}>重新读取</button>}</p>}
    {busy && <p role="status" className="remote-review-status">正在读取所选账号和 Pull Request…</p>}
    {value && <>
      <header className="remote-review-summary">
        <p>{value.pullRequest.owner}/{value.pullRequest.repository} · PR #{value.pullRequest.number}</p>
        {value.summary.title !== null && <h3>{value.summary.title}</h3>}
        <p>{({ open: "开放中", closed: "已关闭", merged: "已合并" } as const)[value.summary.state]}
          {value.summary.isDraft === true ? " · 草稿" : ""} · {value.account.hostname} / {value.account.login}</p>
        {(value.summary.baseBranch !== null || value.summary.headBranch !== null) &&
          <p>{value.summary.headBranch ?? "—"} → {value.summary.baseBranch ?? "—"}</p>}
        <p>{value.metadata.changedFiles ?? "—"} 个文件 · +{value.metadata.additions ?? "—"} −{value.metadata.deletions ?? "—"}</p>
      </header>
      <section className="card-section" aria-label="Pull Request 描述">
        <MarkdownView content={value.description} remoteContent />
      </section>
      <PinnedReviewChanges url={url} scope={scope} />
    </>}
  </section>;
}
