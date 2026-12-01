import React, { useCallback, useEffect, useRef, useState } from "react";
import { useAccountSession } from "../accountSession";
import { AccountDetails } from "./AccountDetails";
import "./AccountSettings.css";

const KNOWN_PLAN_LABELS: Record<string, string> = {
  free: "免费版",
  plus: "Plus",
  prolite: "Pro 100",
  pro: "Pro",
  promax: "Pro 500",
  go: "Go",
  team: "Business",
  business: "Business",
  enterprise: "Enterprise",
  edu: "Edu",
  education: "Edu",
  edu_plus: "Edu Plus",
  edu_pro: "Edu Pro",
};

function formatPlanLabel(planType: string | null | undefined): string {
  const normalized = planType?.trim();
  if (!normalized) return "未取得";
  return KNOWN_PLAN_LABELS[normalized.toLowerCase()] ?? normalized;
}

/** Official `972521#uri8` (spinner-quarter-graded-light-16) 16x16 vector. */
function SpinnerIcon() {
  return <svg className="account-settings-spinner" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path opacity="0.2" d="M13.04 8.00891C13.0398 5.23041 10.7873 2.97766 8.00879 2.97766C5.23044 2.9779 2.97778 5.23056 2.97754 8.00891C2.97754 10.7875 5.23029 13.0399 8.00879 13.0402C10.7875 13.0402 13.04 10.7876 13.04 8.00891ZM14.3242 8.00891C14.3242 11.4968 11.4966 14.3243 8.00879 14.3243C4.52115 14.3241 1.69434 11.4966 1.69434 8.00891C1.69458 4.52142 4.5213 1.6947 8.00879 1.69446C11.4965 1.69446 14.324 4.52127 14.3242 8.00891Z" fill="#8F8F8F" />
    <path d="M13.0403 8.00891C13.0401 5.23041 10.7877 2.97766 8.00909 2.97766C7.65452 2.97766 7.36749 2.69063 7.36749 2.33606C7.36749 1.98149 7.65452 1.69446 8.00909 1.69446C11.4968 1.69446 14.3243 4.52127 14.3245 8.00891C14.3245 8.36348 14.0365 8.65149 13.6819 8.65149C13.3276 8.65125 13.0403 8.36333 13.0403 8.00891Z" fill="currentColor" />
  </svg>;
}

/** Official `972521#tUzc` (exclamation-mark-triangle-light-16) 16x16 vector. */
function WarningTriangleIcon() {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M8.08418 10.0542C8.49587 10.0964 8.81746 10.4439 8.81758 10.8667C8.81758 11.3179 8.45132 11.6838 8.0002 11.6841C7.57726 11.684 7.22966 11.3626 7.1877 10.9507L7.18281 10.8667L7.1877 10.7837C7.22943 10.3716 7.57709 10.0494 8.0002 10.0493L8.08418 10.0542Z" fill="currentColor" />
    <path d="M8.0002 5.80713C8.29003 5.80726 8.52559 6.04265 8.52559 6.33252V8.49951C8.52515 8.78901 8.28976 9.0238 8.0002 9.02393C7.71052 9.02393 7.47524 8.78909 7.47481 8.49951V6.33252C7.47481 6.04257 7.71025 5.80713 8.0002 5.80713Z" fill="currentColor" />
    <path fillRule="evenodd" clipRule="evenodd" d="M6.41426 2.92041C7.13894 1.73491 8.86056 1.73481 9.58516 2.92041L14.5412 11.0298C15.2977 12.2681 14.4064 13.8579 12.9553 13.8579H3.04316C1.59251 13.8574 0.702069 12.2678 1.4582 11.0298L6.41426 2.92041ZM8.68965 3.46826C8.37446 2.95249 7.62496 2.95249 7.30977 3.46826L2.35371 11.5776C2.0252 12.116 2.4125 12.8066 3.04316 12.8071H12.9553C13.5864 12.8071 13.9736 12.1162 13.6447 11.5776L8.68965 3.46826Z" fill="currentColor" />
  </svg>;
}

export function AccountSettings({ active, accountIdentity = "", connectionIdentity, onAccountChanged, onNavigationGuardChange }: {
  active: boolean; accountIdentity?: string; connectionIdentity: string; onAccountChanged?: () => void | Promise<void>;
  onNavigationGuardChange?: (guard: ((action: () => void) => boolean) | null) => void;
}) {
  const state = useAccountSession({ active, accountIdentity, connectionIdentity, onAccountChanged });
  const [apiEntry, setApiEntry] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const apiInput = useRef<HTMLInputElement>(null);
  const apiEntryButton = useRef<HTMLButtonElement>(null);
  const detailsGuard = useRef<((action: () => void) => boolean) | null>(null);
  const registerDetailsGuard = useCallback((guard: ((action: () => void) => boolean) | null) => {
    detailsGuard.current = guard; onNavigationGuardChange?.(guard);
  }, [onNavigationGuardChange]);
  const currentContext = useRef({ active, accountIdentity, connectionIdentity, busy: false });
  useEffect(() => { setApiKey(""); setApiEntry(false); }, [active, accountIdentity, connectionIdentity]);
  useEffect(() => { if (state.info?.account) { setApiKey(""); setApiEntry(false); } }, [state.info?.account?.type]);
  useEffect(() => { if (active && apiEntry) apiInput.current?.focus(); }, [active, apiEntry]);
  const busy = state.loading || state.phase !== null;
  currentContext.current = { active, accountIdentity, connectionIdentity, busy };
  if (!active) return null;
  const account = state.info?.account;
  const cancelApiEntry = () => {
    if (busy) return;
    setApiKey(""); setApiEntry(false);
    const context = currentContext.current;
    requestAnimationFrame(() => {
      const latest = currentContext.current;
      if (latest.active && !latest.busy && latest.accountIdentity === context.accountIdentity && latest.connectionIdentity === context.connectionIdentity) apiEntryButton.current?.focus();
    });
  };
  const submitApi = () => { const key = apiKey; setApiKey(""); void state.loginApiKey(key); };
  const needsRetry = Boolean(
    state.error ||
    (!state.loading && (!state.info || (!account && (state.methods.status !== "ready" || (!state.methods.api && !state.methods.chatgpt))))),
  );
  return <div className="settings-scroll-container account-settings" aria-busy={busy}>
    {state.error && <div role="alert" className="error-banner account-settings-banner"><WarningTriangleIcon /><span>{state.error}</span></div>}
    {state.loading && !state.info && <div role="status" className="account-settings-status-row"><SpinnerIcon /><span>正在加载…</span></div>}
    {state.info && account && <section className="account-settings-section" aria-labelledby="account-details-heading">
      <h2 id="account-details-heading" className="account-settings-section-title">详细信息</h2>
      <div className="account-settings-card">
        {account.type === "chatgpt" && <AccountDetails accountIdentity={accountIdentity} connectionIdentity={connectionIdentity} accountEmail={account.email} onNavigationGuardChange={registerDetailsGuard} />}
        {account.type === "chatgpt" && <div className="account-settings-row">
          <div className="account-settings-copy">
            <span>套餐</span>
            <p>你当前工作空间的套餐</p>
          </div>
          <span className="account-settings-value">{formatPlanLabel(account.planType)}</span>
        </div>}
        {account.type === "chatgpt" && <div className="account-settings-row">
          <div className="account-settings-copy">
            <span>删除账户</span>
            <p>永久删除你的 ChatGPT 账户及相关数据</p>
          </div>
          <button
            type="button"
            className="secondary-btn account-delete-btn"
            disabled
            title="删除账户需在 ChatGPT 网页端完成安全验证"
          >
            删除
          </button>
        </div>}
        {account.type !== "chatgpt" && <div className="account-settings-row">
          <div className="account-settings-copy">
            <span>登录方式</span>
          </div>
          <span className="account-settings-value">{account.type === "apiKey" ? "已通过 API 密钥登录" : account.type === "amazonBedrock" ? "已通过 Amazon Bedrock 登录" : "无法识别的账户类型"}</span>
        </div>}
      </div>
      <div className="account-settings-actions"><button type="button" className="secondary-btn account-logout-btn" disabled={busy} onClick={() => {
        const logout = () => { void state.logout(); }; if (detailsGuard.current?.(logout) !== false) logout();
      }}>退出登录</button></div>
    </section>}
    {state.info && !account && <div className="account-settings-card account-settings-login">
      <h3>登录或注册</h3>
      {state.methods.status === "loading" && <p role="status" className="account-settings-status-row"><SpinnerIcon /><span>正在加载登录要求…</span></p>}
      {state.methods.status === "unsupported" && <p role="alert" className="account-settings-alert-row"><WarningTriangleIcon /><span>请更新此计算机上的 Codex，以便读取其托管登录要求</span></p>}
      {state.methods.status === "error" && <p role="alert" className="account-settings-alert-row"><WarningTriangleIcon /><span>无法加载登录要求</span></p>}
      {state.methods.status === "ready" && !state.methods.api && !state.methods.chatgpt && <p role="alert" className="account-settings-alert-row"><WarningTriangleIcon /><span>你的管理员已禁用所有可用的登录方式</span></p>}
      {state.methods.status === "ready" && <div className="account-settings-login-actions">
        {state.methods.chatgpt && !apiEntry && <button type="button" className="primary-btn" disabled={state.loading || !state.eventsReady || (state.phase !== null && state.phase !== "chatgpt")}
          onClick={() => void (state.phase === "chatgpt" ? state.cancelLogin() : state.startChatgpt())}>{state.phase === "chatgpt" || state.phase === "cancel" ? "取消登录" : "使用 ChatGPT 继续"}</button>}
        {state.phase === "chatgpt" && <p role="status" className="account-settings-status-row"><SpinnerIcon /><span>请继续在浏览器中登录</span></p>}
        {state.methods.api && !apiEntry && state.phase === null && <button type="button" ref={apiEntryButton} className="secondary-btn" disabled={busy || !state.eventsReady} onClick={() => setApiEntry(true)}>输入 API 密钥</button>}
        {state.methods.api && apiEntry && <div className="account-settings-api-entry" onKeyDown={event => {
          if (event.key === "Escape") {
            if (event.nativeEvent?.isComposing || event.keyCode === 229) { event.preventDefault(); event.stopPropagation?.(); return; }
            if (!busy) { event.preventDefault(); event.stopPropagation?.(); cancelApiEntry(); }
          }
          if (event.key === "Enter" && !event.nativeEvent?.isComposing && event.keyCode !== 229 && !busy && apiKey.trim()) { event.preventDefault(); submitApi(); }
        }}>
          <label htmlFor="account-api-key">OpenAI API 密钥</label>
          <input id="account-api-key" ref={apiInput} type="password" autoComplete="off" spellCheck={false} placeholder="sk-…" value={apiKey}
            disabled={busy} onChange={event => setApiKey(event.target.value)} />
          <p>使用 OpenAI 开发者平台，按用量单独计费</p>
          <div className="account-settings-actions"><button type="button" className="secondary-btn" disabled={busy} onClick={cancelApiEntry}>取消</button>
            <button type="button" className="primary-btn" disabled={busy || !apiKey.trim() || !state.eventsReady} onClick={submitApi}>继续</button></div>
        </div>}
      </div>}
    </div>}
    {needsRetry &&
      <div className="account-settings-retry-row"><button type="button" className="secondary-btn" disabled={busy} onClick={() => void state.reload()}>重试</button></div>}
  </div>;
}
