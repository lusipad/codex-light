import React, { useEffect, useRef, useState } from "react";
import { isTauriRuntime, tauriInvoke } from "../bridge";
import { usePublicProfileSettings } from "../publicProfileSettings";
import { cancelNavigation, deferNavigation, takeNavigation } from "../navigationContinuation";
import "./ProfileSettings.css";

function remoteUrl(value: string | null | undefined) {
  try { const url = new URL(value || ""); return url.protocol === "https:" && !url.username && !url.password ? url.href : null; }
  catch { return null; }
}

/** Official `972521#uteA` (pencil-light-16) 16x16 vector. */
function EditPencilIcon() {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M9.41506 2.54535C10.5566 1.516 12.2884 1.57105 13.3399 2.64105C14.4597 3.72222 14.4959 5.5405 13.3467 6.68988L7.75588 12.2797C7.18583 12.8809 6.45561 13.2881 5.6924 13.4653H5.69045L2.59767 14.1762L2.5967 14.1743C2.4644 14.2058 2.19674 14.2328 1.98342 14.02C1.76937 13.8062 1.79632 13.5371 1.82814 13.4047L2.5381 10.3188C2.71723 9.5224 3.12639 8.8269 3.68752 8.26703L9.30568 2.64887L9.41506 2.54535ZM4.4297 9.01019C3.99658 9.44234 3.69398 9.96492 3.56252 10.5512L3.56154 10.5541L2.99513 13.0063L5.45607 12.4418C6.02206 12.3102 6.56957 12.0068 6.99513 11.558L7.00392 11.5483L11.5254 7.02582L8.96877 4.46918L4.4297 9.01019ZM12.5986 3.38422C11.9258 2.69135 10.7787 2.66298 10.0479 3.39203L10.0469 3.39105L9.71193 3.72602L12.2686 6.28266L12.6045 5.94769C13.3406 5.21146 13.3067 4.06829 12.6113 3.39691L12.5986 3.38422Z" fillRule="evenodd" clipRule="evenodd" fill="currentColor" />
  </svg>;
}

/** Official `972521#NZDB` (person-circle-light-16) 16x16 vector. */
function PersonCircleIcon({ size = 16 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path fillRule="evenodd" clipRule="evenodd" d="M8 4.1416C9.39452 4.1416 10.5254 5.27247 10.5254 6.66699C10.5251 8.06129 9.39436 9.19238 8 9.19238C6.60564 9.19238 5.47487 8.06129 5.47461 6.66699C5.47461 5.27247 6.60548 4.1416 8 4.1416ZM8 5.19238C7.18538 5.19238 6.52539 5.85237 6.52539 6.66699C6.52565 7.48139 7.18554 8.1416 8 8.1416C8.81446 8.1416 9.47435 7.48139 9.47461 6.66699C9.47461 5.85237 8.81462 5.19238 8 5.19238Z" fill="currentColor" />
    <path fillRule="evenodd" clipRule="evenodd" d="M8 1.47461C11.6037 1.47461 14.5254 4.39634 14.5254 8C14.5254 11.6037 11.6037 14.5254 8 14.5254C4.39634 14.5254 1.47461 11.6037 1.47461 8C1.47461 4.39634 4.39634 1.47461 8 1.47461ZM8 11.1924C6.82222 11.1925 5.78204 11.7791 5.15332 12.6768C5.98281 13.1827 6.95721 13.4746 8 13.4746C9.04297 13.4746 10.0171 13.1819 10.8467 12.6758C10.2178 11.7786 9.17734 11.1925 8 11.1924ZM8 2.52539C4.97624 2.52539 2.52539 4.97624 2.52539 8C2.52539 9.60307 3.21462 11.0447 4.3125 12.0459C5.13249 10.8944 6.47756 10.1417 8 10.1416C9.52227 10.1417 10.8667 10.8946 11.6865 12.0459C12.7847 11.0447 13.4746 9.60333 13.4746 8C13.4746 4.97624 11.0238 2.52539 8 2.52539Z" fill="currentColor" />
  </svg>;
}

/** Official `972521#uri8` (spinner-quarter-graded-light-16) 16x16 vector. */
function SpinnerIcon() {
  return <svg className="public-profile-spinner" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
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

export function ProfileSettings({ accountIdentity, connectionIdentity, onNavigationGuardChange }: {
  accountIdentity?: string; connectionIdentity?: string;
  onNavigationGuardChange?: (guard: ((action: () => void) => boolean) | null) => void;
} = {}) {
  const state = usePublicProfileSettings({ accountIdentity, connectionIdentity });
  const [confirmation, setConfirmation] = useState<"discard" | "reload" | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [imageErrorUrl, setImageErrorUrl] = useState<string | null>(null);
  const editDialog = useRef<HTMLDialogElement>(null), discardDialog = useRef<HTMLDialogElement>(null);
  const editButton = useRef<HTMLButtonElement>(null), nameInput = useRef<HTMLInputElement>(null);
  const keepEditingButton = useRef<HTMLButtonElement>(null);
  const pendingAction = useRef<(() => void) | null>(null), epoch = useRef(0);
  const editorContext = JSON.stringify([accountIdentity, connectionIdentity, state.data?.identity?.accountId, state.data?.identity?.userId]);
  const previousEditor = useRef({ editing: false, context: editorContext });
  const latest = useRef(state); latest.current = state;
  const restoreFocus = (toEditor = false) => {
    const version = epoch.current;
    requestAnimationFrame(() => {
      if (version === epoch.current) (toEditor ? nameInput.current : editButton.current)?.focus();
    });
  };
  const guard = (action: () => void) => {
    if (!latest.current.canNavigate()) return false;
    if (!latest.current.isDirty()) return true;
    deferNavigation(pendingAction, action); setConfirmation("discard"); return false;
  };
  useEffect(() => {
    epoch.current++; setConfirmation(null); setLinkError(null); setImageErrorUrl(null); cancelNavigation(pendingAction);
    return () => { epoch.current++; cancelNavigation(pendingAction); };
  }, [editorContext]);
  useEffect(() => {
    onNavigationGuardChange?.(guard);
    return () => onNavigationGuardChange?.(null);
  }, [accountIdentity, connectionIdentity, onNavigationGuardChange]);
  useEffect(() => {
    if (state.editing) {
      if (!editDialog.current?.open) editDialog.current?.showModal();
      nameInput.current?.focus();
    } else {
      editDialog.current?.close();
      if (previousEditor.current.editing && previousEditor.current.context === editorContext) restoreFocus();
    }
    previousEditor.current = { editing: state.editing, context: editorContext };
    return () => { editDialog.current?.close(); };
  }, [state.editing, editorContext]);
  useEffect(() => {
    if (confirmation) {
      if (!discardDialog.current?.open) discardDialog.current?.showModal();
      keepEditingButton.current?.focus();
    } else {
      discardDialog.current?.close();
    }
    return () => { discardDialog.current?.close(); };
  }, [confirmation]);
  useEffect(() => {
    if (!state.dirty && !state.saving) return;
    const handler = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [state.dirty, state.saving]);
  const reload = () => { if (state.isDirty() && !state.pending) setConfirmation("reload"); else void state.reload(); };
  const profile = state.profile, account = state.data?.account.account;
  const picture = remoteUrl(profile?.pictureUrl), url = remoteUrl(profile?.profileUrl);
  const showPicture = Boolean(picture && picture !== imageErrorUrl);
  const readErrors = state.data ? [state.data.errors.profile, state.data.errors.page].filter(Boolean) : [];
  const invalid = !state.draft.displayName.trim() || state.draft.displayName.length > 64 || state.draft.bio.length > 140;
  const nonChatGptStatus = account?.type === "apiKey"
    ? { title: "当前使用 API Key", description: "公开个人资料仅适用于 ChatGPT 账户。" }
    : account?.type === "amazonBedrock"
      ? { title: "当前使用 Amazon Bedrock", description: "公开个人资料仅适用于 ChatGPT 账户。" }
      : account
        ? { title: "当前账户不支持个人资料", description: "当前登录方式未提供公开个人资料页。" }
        : { title: "未登录", description: "使用 ChatGPT 账户登录后可查看并编辑个人资料。" };

  return <div className="settings-scroll-container public-profile-settings" aria-busy={state.loading || state.saving}>
    {state.loading && !state.data && <div role="status" className="public-profile-status-row"><SpinnerIcon /><span>正在加载个人资料…</span></div>}
    {(state.error || readErrors.length > 0) && <div role="alert" className="error-banner public-profile-banner">
      <WarningTriangleIcon />
      <span className="public-profile-banner-text">{state.error || readErrors.join("；")}</span>
      <button type="button" className="secondary-btn" disabled={state.saving} onClick={reload}>重试</button>
    </div>}
    {linkError && <div role="alert" className="error-banner public-profile-banner"><WarningTriangleIcon /><span className="public-profile-banner-text">{linkError}</span></div>}
    {state.pending && <div role="status" className="public-profile-status-banner">
      <SpinnerIcon />
      <span className="public-profile-banner-text">已提交，等待个人资料同步。</span>
      <button type="button" className="secondary-btn" disabled={state.loading || state.saving} onClick={() => void state.reload()}>重新读取</button>
    </div>}

    {state.data && account?.type !== "chatgpt" && <section className="public-profile-card public-profile-empty-card">
      <div className="public-profile-empty-icon"><PersonCircleIcon size={28} /></div>
      <div className="public-profile-empty-copy">
        <h2>{nonChatGptStatus.title}</h2>
        <p>{nonChatGptStatus.description}</p>
      </div>
      <button type="button" className="secondary-btn public-profile-refresh" disabled={state.saving || state.loading} onClick={reload}>重新读取</button>
    </section>}

    {state.data && account?.type === "chatgpt" && profile && <section className="public-profile-card">
      <div className="public-profile-toolbar">
        <button type="button" className="secondary-btn public-profile-refresh" disabled={state.saving || state.loading} onClick={reload}>重新读取</button>
        <button type="button" className="secondary-btn public-profile-edit-btn" ref={editButton} aria-label="编辑个人资料"
          disabled={!state.canEdit || state.saving || state.pending} onClick={state.openEditor}>
          <EditPencilIcon />
          <span>编辑</span>
        </button>
      </div>
      <div className="public-profile-hero">
        {showPicture
          ? <img src={picture!} alt="个人资料头像" referrerPolicy="no-referrer" className="public-profile-picture" onError={() => setImageErrorUrl(picture)} />
          : <div className="public-profile-avatar-fallback" aria-hidden="true"><PersonCircleIcon size={48} /></div>}
        <h2 className="public-profile-display-name">{profile.displayName || "ChatGPT 用户"}</h2>
        {profile.username && <p className="public-profile-username">@{profile.username}</p>}
        {profile.bio && <p className="public-profile-bio">{profile.bio}</p>}
        {url && <a className="public-profile-link" href={url} target="_blank" rel="noreferrer" onClick={event => {
          if (!isTauriRuntime()) return;
          event.preventDefault(); const version = epoch.current; setLinkError(null);
          void tauriInvoke("review_link_open", { url }).catch(cause => { if (version === epoch.current) setLinkError(`无法打开个人资料：${String(cause)}`); });
        }}>查看个人资料</a>}
      </div>
      {state.data?.page && !state.canEdit && <p role="status" className="public-profile-readonly-note">当前个人资料不可编辑。</p>}
    </section>}

    {state.data && account?.type === "chatgpt" && !profile && !readErrors.length && <section className="public-profile-card public-profile-empty-card">
      <div className="public-profile-empty-copy"><p role="status">无法加载此个人资料</p></div>
      <button type="button" className="secondary-btn public-profile-refresh" disabled={state.saving || state.loading} onClick={reload}>重新读取</button>
    </section>}

    {(!state.data || (account?.type === "chatgpt" && !profile && readErrors.length > 0)) && !state.loading && (
      <div className="public-profile-footer-actions">
        <button type="button" className="secondary-btn public-profile-refresh" disabled={state.saving || state.loading} onClick={reload}>重新读取</button>
      </div>
    )}

    <dialog ref={editDialog} className="codex-modal-dialog public-profile-edit-dialog" aria-labelledby="public-profile-edit-title"
      onCancel={event => { event.preventDefault(); if (guard(() => { state.discard(); restoreFocus(); })) { state.discard(); restoreFocus(); } }}
      onKeyDown={event => {
        if (event.key === "Escape" && (event.nativeEvent?.isComposing || event.keyCode === 229)) { event.preventDefault(); event.stopPropagation?.(); }
      }}>
      <h3 id="public-profile-edit-title">编辑个人资料</h3>
      {state.error && <p role="alert" className="error-banner">{state.error}</p>}
      {state.pending && <p role="status" className="public-profile-status-row"><SpinnerIcon /><span>已提交，等待个人资料同步。</span><button type="button" className="secondary-btn" disabled={state.loading} onClick={() => void state.reload()}>重新读取</button></p>}
      {state.externalChange && <p role="status" className="public-profile-status-row"><span>个人资料已在其他位置更改。你的草稿已保留。</span><button type="button" className="secondary-btn" disabled={state.saving} onClick={() => setConfirmation("reload")}>重新加载</button></p>}
      <label htmlFor="public-profile-name">显示名称</label>
      <input id="public-profile-name" ref={nameInput} value={state.draft.displayName} maxLength={64} autoComplete="off" disabled={state.saving || state.pending || !state.canEdit}
        onChange={event => state.setField("displayName", event.target.value)}
        onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent?.isComposing && event.keyCode !== 229) { event.preventDefault(); void state.save(); } }} />
      {state.editing && !state.draft.displayName.trim() && <p role="alert" className="public-profile-field-error">请输入显示名称</p>}
      <label htmlFor="public-profile-bio">简介</label>
      <textarea id="public-profile-bio" value={state.draft.bio} maxLength={140} rows={3} placeholder="关于你的简短介绍" disabled={state.saving || state.pending || !state.canEdit}
        onChange={event => state.setField("bio", event.target.value)}
        onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent?.isComposing && event.keyCode !== 229) event.preventDefault(); }} />
      <p className="public-profile-char-count">{state.draft.bio.length}/140 个字符</p>
      <div className="public-profile-edit-actions"><button type="button" className="secondary-btn" disabled={state.saving} onClick={() => { state.discard(); restoreFocus(); }}>取消</button>
        <button type="button" className="primary-btn" disabled={invalid || state.saving || state.pending || state.externalChange || !state.canEdit} onClick={() => void state.save()}>保存</button></div>
    </dialog>
    <dialog ref={discardDialog} className="codex-modal-dialog public-profile-discard-dialog" aria-labelledby="public-profile-discard-title"
      onCancel={event => { event.preventDefault(); setConfirmation(null); cancelNavigation(pendingAction); restoreFocus(true); }}
      onKeyDown={event => {
        if (event.key === "Escape" && (event.nativeEvent?.isComposing || event.keyCode === 229)) { event.preventDefault(); event.stopPropagation?.(); }
      }}>
      <h3 id="public-profile-discard-title">放弃未保存的更改？</h3>
      <p>{confirmation === "reload" ? "重新加载将放弃当前个人资料草稿。" : "离开将放弃当前个人资料草稿。"}</p>
      <div className="public-profile-edit-actions"><button ref={keepEditingButton} type="button" className="secondary-btn" autoFocus onClick={() => { setConfirmation(null); cancelNavigation(pendingAction); restoreFocus(true); }}>继续编辑</button>
        <button type="button" className="primary-btn" disabled={state.saving} onClick={() => {
          if (!state.canNavigate()) return;
          const action = takeNavigation(pendingAction), replace = confirmation === "reload";
          setConfirmation(null);
          if (replace) { action?.onCancelled?.(); void state.reload(true).then(() => restoreFocus(true)); return; }
          state.discard(); action?.();
        }}>放弃更改</button></div>
    </dialog>
  </div>;
}
