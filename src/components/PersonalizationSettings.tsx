import React, { useEffect, useRef, useState } from "react";
import { isTauriRuntime, tauriInvoke, tauriListen } from "../bridge";
import { MemorySettings } from "./MemorySettings";
import { cancelNavigation, deferNavigation, takeNavigation } from "../navigationContinuation";
import "./PersonalizationSettings.css";

interface PersonalInstructions {
  hostId: string;
  path: string;
  contents: string;
  hasOverride: boolean;
}
type NavigationGuard = (action: () => void) => boolean;
const GUIDANCE_URL = "https://developers.openai.com/codex/guides/agents-md/#create-global-guidance";

// Official 26.1120.6357.0 Q7yV arrow-left-md-light-16
function BackArrowIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M6.96175 4.29558C7.16659 4.09074 7.49887 4.09111 7.70394 4.29558C7.90897 4.50061 7.90897 4.83275 7.70394 5.03777L5.26546 7.47527H11.9998C12.2898 7.47527 12.5252 7.71071 12.5252 8.00066C12.5251 8.29048 12.2897 8.52605 11.9998 8.52605H5.26742L7.70394 10.9626C7.90897 11.1676 7.90897 11.4997 7.70394 11.7048C7.49889 11.9094 7.16666 11.9097 6.96175 11.7048L3.98226 8.72527C3.58237 8.32496 3.58212 7.67524 3.98226 7.27508L6.96175 4.29558Z"
        fill="currentColor"
      />
    </svg>
  );
}

// Official 26.1120.6357.0 ZYH5 warning circle icon (20x20 viewBox)
function OverrideWarningIcon() {
  return (
    <svg width={20} height={20} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M9.995 12.315c.489 0 .875.37.875.842 0 .473-.386.843-.875.843-.488 0-.875-.37-.875-.843 0-.472.387-.842.875-.842ZM10.001 6c.478 0 .778.295.778.79 0 .042 0 .107-.006.16l-.08 3.716c-.016.456-.252.725-.698.725-.445 0-.681-.269-.692-.725L9.217 6.95c0-.053-.006-.118-.006-.16 0-.495.307-.79.79-.79Z" />
      <path
        fillRule="evenodd"
        d="M10 2.085a7.915 7.915 0 1 1 0 15.83 7.915 7.915 0 0 1 0-15.83Zm0 1.33a6.585 6.585 0 1 0 0 13.17 6.585 6.585 0 0 0 0-13.17Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

// Official 26.1120.6357.0 FyDI loading spinner
function InstructionsSpinnerIcon() {
  return (
    <svg className="personalization-spinner" width={16} height={16} viewBox="0 0 24 24" fill="none" aria-hidden="true">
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

export function PersonalizationSettings({ active, accountIdentity, connectionIdentity, onNavigationGuardChange }: {
  active: boolean; accountIdentity?: string; connectionIdentity?: string;
  onNavigationGuardChange?: (guard: NavigationGuard | null) => void;
}) {
  const identity = JSON.stringify([accountIdentity, connectionIdentity]);
  const [viewIdentity, setViewIdentity] = useState(identity);
  const [editing, setEditing] = useState(false);
  const [snapshot, setSnapshot] = useState<PersonalInstructions | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [externalChange, setExternalChange] = useState(false);
  const [confirmation, setConfirmation] = useState<"discard" | "reload" | null>(null);
  const operation = useRef<"read" | "write" | null>(null);
  const generation = useRef(0);
  const currentIdentity = useRef(identity);
  const currentSnapshot = useRef<PersonalInstructions | null>(null);
  const currentDraft = useRef("");
  const currentEditing = useRef(false);
  const currentActive = useRef(active);
  const pendingNavigation = useRef<(() => void) | null>(null);
  const memoryNavigationGuard = useRef<NavigationGuard | null>(null);
  const registerMemoryNavigationGuard = useRef((next: NavigationGuard | null) => { memoryNavigationGuard.current = next; }).current;
  const refreshQueued = useRef(false);
  const refresh = useRef<() => Promise<void>>(async () => {});
  const saveCurrent = useRef<() => Promise<void>>(async () => {});
  const dialog = useRef<HTMLDialogElement>(null);
  const entryButton = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  currentIdentity.current = identity;
  currentActive.current = active;
  const dirtyNow = () => currentSnapshot.current !== null && currentDraft.current !== currentSnapshot.current.contents;
  const dirty = viewIdentity === identity && snapshot !== null && draft !== snapshot.contents;
  const setDraftValue = (value: string) => { currentDraft.current = value; setDraft(value); };
  const setSnapshotValue = (value: PersonalInstructions | null) => { currentSnapshot.current = value; setSnapshot(value); };
  const isCurrent = (version: number, context: string) => version === generation.current && context === currentIdentity.current;
  const restoreFocus = (entry = false) => {
    const version = generation.current, context = currentIdentity.current;
    requestAnimationFrame(() => {
      if (isCurrent(version, context) && currentActive.current) (entry ? entryButton.current : editor.current)?.focus();
    });
  };
  const openGuidance = async (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isTauriRuntime()) return;
    event.preventDefault(); setLinkError(null);
    const version = generation.current, context = currentIdentity.current;
    try { await tauriInvoke("open_help_link", { target: "global-guidance" }); }
    catch (cause) { if (isCurrent(version, context)) setLinkError(`无法打开说明文档：${String(cause)}`); }
  };

  const load = async (replaceDraft = false) => {
    if (operation.current) { refreshQueued.current = true; return; }
    operation.current = "read";
    const version = generation.current, context = currentIdentity.current;
    setBusy(true); setError(null);
    try {
      const result = await tauriInvoke<PersonalInstructions>("personal_instructions_read");
      if (!isCurrent(version, context)) return;
      const previous = currentSnapshot.current;
      if (!replaceDraft && dirtyNow()) {
        if (previous?.contents !== result.contents || previous?.path !== result.path || previous?.hostId !== result.hostId) setExternalChange(true);
        else setSnapshotValue({ ...previous, hasOverride: result.hasOverride });
      } else {
        setSnapshotValue(result); setDraftValue(result.contents); setExternalChange(false);
        if (replaceDraft) restoreFocus();
      }
    } catch (cause) {
      if (isCurrent(version, context)) setError(`说明加载失败：${String(cause)}`);
    } finally {
      if (isCurrent(version, context)) {
        operation.current = null; setBusy(false);
        if (refreshQueued.current) {
          refreshQueued.current = false;
          if (currentEditing.current && currentActive.current) void refresh.current();
        }
      }
    }
  };
  refresh.current = () => load();
  const closeEditor = () => {
    if (operation.current) return;
    setDraftValue(currentSnapshot.current?.contents ?? "");
    currentEditing.current = false; setEditing(false); setError(null); setExternalChange(false);
    cancelNavigation(pendingNavigation); setConfirmation(null); restoreFocus(true);
  };
  const guard: NavigationGuard = action => {
    if (currentIdentity.current !== identity) return true;
    if (memoryNavigationGuard.current?.(action) === false) return false;
    if (!currentActive.current || !currentEditing.current) return true;
    if (operation.current) return false;
    if (!dirtyNow()) return true;
    deferNavigation(pendingNavigation, action); setConfirmation("discard"); return false;
  };
  const save = async () => {
    const initial = currentSnapshot.current;
    if (viewIdentity !== currentIdentity.current || operation.current || !currentEditing.current || !initial || !dirtyNow()) return;
    operation.current = "write";
    const contents = currentDraft.current, version = generation.current, context = currentIdentity.current;
    setBusy(true); setError(null); setSaved(false);
    try {
      const result = await tauriInvoke<PersonalInstructions>("personal_instructions_write", {
        contents, expectedContents: initial.contents, expectedPath: initial.path, expectedHostId: initial.hostId,
      });
      if (!isCurrent(version, context)) return;
      if (result.path !== initial.path || result.hostId !== initial.hostId || result.contents !== contents) throw Error("写入后的指令与提交内容不一致，请重新加载后核对。");
      setSnapshotValue(result); setDraftValue(result.contents); setSaved(true); setExternalChange(false);
      currentEditing.current = false; setEditing(false); restoreFocus(true);
    } catch (cause) {
      if (isCurrent(version, context)) setError(`说明保存失败：${String(cause)}`);
    } finally {
      if (isCurrent(version, context)) {
        operation.current = null; setBusy(false);
        if (refreshQueued.current) {
          refreshQueued.current = false;
          if (currentEditing.current && currentActive.current) void refresh.current();
        }
      }
    }
  };
  saveCurrent.current = save;

  useEffect(() => {
    generation.current++; operation.current = null; refreshQueued.current = false;
    currentSnapshot.current = null; currentDraft.current = ""; currentEditing.current = false;
    setSnapshot(null); setDraft(""); setEditing(false); setBusy(false); setError(null); setLinkError(null);
    setSaved(false); setExternalChange(false); setConfirmation(null); cancelNavigation(pendingNavigation);
    setViewIdentity(identity);
    let disposed = false, unlisten: (() => void) | undefined;
    const context = identity;
    const onExternalChange = (change: { hostId: string; path: string }) => {
      if (disposed || currentIdentity.current !== context || !currentEditing.current) return;
      const loaded = currentSnapshot.current;
      if (loaded && (change.hostId !== loaded.hostId || change.path !== loaded.path)) return;
      if (dirtyNow()) setExternalChange(true);
      else void refresh.current();
    };
    void tauriListen("personal-instructions-changed", onExternalChange).then(dispose => {
      if (disposed) dispose(); else unlisten = dispose;
    }).catch(cause => { if (!disposed && currentIdentity.current === context) setError(`无法接收指令变更：${String(cause)}`); });
    const onFocus = () => { if (currentIdentity.current === context && currentEditing.current && currentActive.current) void refresh.current(); };
    window.addEventListener("focus", onFocus);
    return () => {
      disposed = true; generation.current++; operation.current = null; refreshQueued.current = false;
      cancelNavigation(pendingNavigation); unlisten?.(); window.removeEventListener("focus", onFocus);
    };
  }, [identity]);
  useEffect(() => {
    if (!active) cancelNavigation(pendingNavigation);
    onNavigationGuardChange?.(active ? guard : null);
    return () => onNavigationGuardChange?.(null);
  }, [active, identity, onNavigationGuardChange]);
  useEffect(() => {
    if (active && confirmation) dialog.current?.showModal(); else dialog.current?.close();
  }, [active, confirmation]);
  useEffect(() => {
    if (!dirty && operation.current !== "write") return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty, busy]);
  useEffect(() => {
    if (!active || !editing || viewIdentity !== identity) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229 || event.altKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "s") return;
      if (operation.current || !dirtyNow()) return;
      event.preventDefault(); void saveCurrent.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, editing, viewIdentity, identity]);
  useEffect(() => { if (active && editing && snapshot) restoreFocus(); }, [active, editing, Boolean(snapshot)]);

  if (!active) return null;
  const visible = viewIdentity === identity;
  const cancelConfirmation = () => { setConfirmation(null); cancelNavigation(pendingNavigation); restoreFocus(); };
  return <div className="settings-scroll-container personalization-settings" onKeyDown={visible && editing ? event => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.altKey && !event.nativeEvent.isComposing && event.keyCode !== 229 && !operation.current && dirtyNow()) {
      event.preventDefault(); void saveCurrent.current();
    }
  } : undefined}>
    {visible && saved && <div className="success-banner personalization-banner" role="status">说明更新成功</div>}
    {visible && linkError && <div role="alert" className="error-banner personalization-banner">{linkError}</div>}
    {!visible || !editing ? <>
      <p className="personalization-overview">选择助手要记住的内容及其回复方式</p>
      {visible && <MemorySettings active={active} accountIdentity={accountIdentity} connectionIdentity={connectionIdentity}
        onNavigationGuardChange={registerMemoryNavigationGuard} />}
      <section className="personalization-instructions-section" aria-labelledby="personalization-instructions-heading">
        <div className="personalization-section-header">
          <h3 id="personalization-instructions-heading">自定义指令</h3>
        </div>
        <div className="personalization-instructions-card" id="personalization-codex-local-instructions">
          <div className="personalization-entry-row">
            <div className="personalization-entry-copy">
              <div className="personalization-entry-title">Codex 指令</div>
              <p className="personalization-entry-description">
                适用于所选计算机。编辑其 AGENTS.md 文件，为 Codex 设置说明。代码仓库中的说明也可能适用。{" "}
                <a href={GUIDANCE_URL} target="_blank" rel="noreferrer" onClick={openGuidance}>了解更多</a>
              </p>
            </div>
            <div className="personalization-entry-control">
              <button type="button" ref={entryButton} className="secondary-btn personalization-edit-btn"
                aria-label="编辑 Codex 自定义指令"
                onClick={() => {
                  const open = () => { currentEditing.current = true; setEditing(true); setSaved(false); void load(); };
                  if (guard(open)) open();
                }}>编辑</button>
            </div>
          </div>
        </div>
      </section>
    </> : <div className="personalization-editor">
      <div className="personalization-toolbar">
        <button type="button" className="personalization-back-btn" disabled={busy} onClick={() => { if (guard(closeEditor)) closeEditor(); }}>
          <BackArrowIcon /><span>返回</span>
        </button>
        <span className="personalization-toolbar-spacer" />
        <button type="button" className="secondary-btn" disabled={busy} onClick={closeEditor}>取消</button>
        <button type="button" className="primary-btn" disabled={busy || !dirty || !snapshot} onClick={save}>保存</button>
      </div>
      <div className="personalization-editor-header">
        <h3><label htmlFor="personal-agents-editor">Codex 指令</label></h3>
        <p className="personalization-entry-description">
          适用于所选计算机。编辑其 AGENTS.md 文件，为 Codex 设置说明。代码仓库中的说明也可能适用。{" "}
          <a href={GUIDANCE_URL} target="_blank" rel="noreferrer" onClick={openGuidance}>了解更多</a>
        </p>
      </div>
      {snapshot?.hasOverride && <div role="status" className="personalization-override-notice">
        <OverrideWarningIcon /><span>这些说明已被 AGENTS.override.md 覆盖</span>
      </div>}
      {externalChange && <div role="status" className="personalization-notice">
        <span>说明已在其他位置更改。你的草稿已保留。</span>
        <button type="button" className="secondary-btn" disabled={busy} onClick={() => { if (dirtyNow()) setConfirmation("reload"); else void load(true); }}>重新加载</button>
      </div>}
      {error && <div role="alert" className="error-banner personalization-banner">
        <span>{error}</span>
        <button type="button" className="secondary-btn" disabled={busy} onClick={() => void load()}>重试</button>
      </div>}
      {busy && !snapshot && <div role="status" className="personalization-loading-status">
        <InstructionsSpinnerIcon /><span>说明加载中…</span>
      </div>}
      {snapshot && <textarea ref={editor} id="personal-agents-editor" className="code-editor-textarea" rows={13}
        aria-label="Codex 指令" placeholder="添加自定义指令…" disabled={operation.current === "write"}
        value={draft} onChange={event => setDraftValue(event.target.value)} />}
    </div>}
    <dialog ref={dialog} className="codex-modal-dialog personalization-discard-dialog" aria-labelledby="personalization-discard-title"
      aria-describedby="personalization-discard-description"
      onCancel={event => { event.preventDefault(); cancelConfirmation(); }}
      onKeyDown={event => {
        if ((event.key === "Enter" || event.key === "Escape") && (event.nativeEvent.isComposing || event.keyCode === 229 || event.nativeEvent.keyCode === 229)) {
          event.preventDefault();
        }
        event.stopPropagation();
      }}>
      <h3 id="personalization-discard-title">放弃更改？</h3>
      <p id="personalization-discard-description">{confirmation === "reload" ? "重新加载将放弃当前指令草稿。" : "你有未保存的更改。如果现在退出，更改将会丢失。"}</p>
      <div className="personalization-dialog-actions">
        <button type="button" className="secondary-btn" autoFocus onClick={cancelConfirmation}>继续编辑</button>
        <button type="button" className="personalization-danger-btn" onClick={() => {
          if (operation.current) return;
          const action = takeNavigation(pendingNavigation), reload = confirmation === "reload";
          setConfirmation(null);
          if (reload) { action?.onCancelled?.(); void load(true); return; }
          closeEditor(); action?.();
        }}>放弃更改</button>
      </div>
    </dialog>
  </div>;
}
