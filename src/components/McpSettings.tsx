import React, { useEffect, useRef, useState } from "react";
import { isTauriRuntime, tauriInvoke } from "../bridge";
import type { McpSettingsEntry } from "../mcpSettings";
import { useMcpSettingsState, type McpDraft, type McpDuplicateKey, type McpPair } from "../mcpSettingsState";
import type { McpStatus } from "../mcpStatus";
import { cancelNavigation, deferNavigation, takeNavigation } from "../navigationContinuation";
import "./McpSettings.css";

type Guard = (action: () => void) => boolean;
const DOCS = "https://developers.openai.com/codex/mcp/";
const RESERVED_SERVER_KEYS = new Set(["codex_app", "codex_apps"]);
const HTTP_URL_PATTERN = /^https?:\/\/[^/\s]+(?:[/?#][^\s]*)?$/i;

function BackArrowIcon() {
  return <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M6.96231 2.96214C7.16727 2.7574 7.49953 2.75742 7.7045 2.96214C7.90913 3.16712 7.9092 3.49939 7.7045 3.70433L3.93301 7.47483H13.3334C13.6232 7.47501 13.8578 7.71038 13.8578 8.00022C13.8577 8.28999 13.6232 8.52544 13.3334 8.52562H3.93301L7.7045 12.2951C7.90924 12.5001 7.90909 12.8323 7.7045 13.0373C7.49953 13.2423 7.16735 13.2422 6.96231 13.0373L2.53067 8.60667L2.47208 8.54124C2.21571 8.22666 2.21566 7.77279 2.47208 7.45823L2.53067 7.3928L6.96231 2.96214Z" fill="currentColor" />
  </svg>;
}
function RotateRestartIcon() {
  return <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M14.0219 8.22363C14.3094 8.25975 14.5128 8.52209 14.477 8.80957C14.0729 12.0322 11.311 14.5222 7.96723 14.5225C6.11053 14.5225 4.40157 13.752 3.19184 12.5146V13.9961C3.19184 14.286 2.9564 14.5215 2.66645 14.5215C2.37668 14.5213 2.14106 14.2859 2.14106 13.9961V11.4961C2.14122 10.9303 2.60064 10.4709 3.16645 10.4707H5.66645C5.9563 10.4707 6.19167 10.7063 6.19184 10.9961C6.19184 11.286 5.9564 11.5215 5.66645 11.5215H3.70356C4.72588 12.7119 6.27317 13.4717 7.96723 13.4717C10.7796 13.4715 13.0975 11.3782 13.436 8.67871C13.4724 8.39145 13.7345 8.18763 14.0219 8.22363Z" fill="currentColor" />
    <path d="M13.3334 1.47461C13.6234 1.47461 13.8588 1.71005 13.8588 2V4.5C13.8588 5.06609 13.3995 5.52539 12.8334 5.52539H10.3334C10.0435 5.52534 9.80805 5.28992 9.80805 5C9.80805 4.71008 10.0435 4.47466 10.3334 4.47461H12.2905C11.2691 3.28567 9.72356 2.52743 8.03168 2.52734C5.22176 2.52746 2.90507 4.61922 2.56684 7.31738C2.53053 7.60481 2.26843 7.80851 1.9809 7.77246C1.69351 7.73623 1.48997 7.47397 1.52582 7.18652C1.9297 3.96546 4.69011 1.47668 8.03168 1.47656C9.88918 1.47665 11.5991 2.24798 12.8081 3.4873V2C12.8081 1.71008 13.0435 1.47466 13.3334 1.47461Z" fill="currentColor" />
  </svg>;
}
function PlusAddIcon() {
  return <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M8 2.47461C8.28995 2.47461 8.52539 2.71005 8.52539 3V7.47461H13C13.2899 7.47461 13.5254 7.71005 13.5254 8C13.5254 8.28995 13.2899 8.52539 13 8.52539H8.52539V13C8.52539 13.2899 8.28995 13.5254 8 13.5254C7.71005 13.5254 7.47461 13.2899 7.47461 13V8.52539H3C2.71005 8.52539 2.47461 8.28995 2.47461 8C2.47461 7.71005 2.71005 7.47461 3 7.47461H7.47461V3C7.47461 2.71005 7.71005 2.47461 8 2.47461Z" fill="currentColor" />
  </svg>;
}
function TrashUninstallIcon() {
  return <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M6.66724 6.80762C6.95696 6.80788 7.19263 7.04322 7.19263 7.33301V10.6729C7.19256 10.9626 6.95692 11.197 6.66724 11.1973C6.37733 11.1973 6.14192 10.9627 6.14185 10.6729V7.33301C6.14185 7.04306 6.37729 6.80762 6.66724 6.80762Z" fill="currentColor" />
    <path d="M9.33325 6.80762C9.6232 6.80762 9.85864 7.04306 9.85864 7.33301V10.6729C9.85857 10.9627 9.62316 11.1973 9.33325 11.1973C9.04335 11.1973 8.80793 10.9627 8.80786 10.6729V7.33301C8.80786 7.04306 9.0433 6.80762 9.33325 6.80762Z" fill="currentColor" />
    <path d="M8.00024 1.25391C9.66003 1.25407 11.0236 2.52186 11.177 4.1416H13.6663C13.9562 4.1416 14.1917 4.37704 14.1917 4.66699C14.1914 4.95672 13.956 5.19238 13.6663 5.19238H13.1692L12.6995 12.1787C12.6105 13.5045 11.5096 14.5349 10.1809 14.5352H5.8313C4.50407 14.535 3.40273 13.5068 3.31177 12.1826L2.83228 5.19238H2.33325C2.04347 5.19238 1.80813 4.95672 1.80786 4.66699C1.80786 4.37704 2.0433 4.1416 2.33325 4.1416H4.82251C4.976 2.52175 6.34031 1.25391 8.00024 1.25391ZM4.35962 12.1104C4.41275 12.8838 5.05604 13.4842 5.8313 13.4844H10.1809C10.957 13.4841 11.6006 12.8828 11.6526 12.1084L12.1165 5.19238H3.88403L4.35962 12.1104ZM8.00024 2.30469C6.92101 2.30469 6.03114 3.10331 5.88306 4.1416H10.1174C9.96932 3.10342 9.07933 2.30485 8.00024 2.30469Z" fillRule="evenodd" clipRule="evenodd" fill="currentColor" />
  </svg>;
}
function GearSettingsIcon() {
  return <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M8.00062 5.2793C9.50689 5.2793 10.7289 6.50063 10.7291 8.00684C10.7289 9.51311 9.50693 10.7354 8.00062 10.7354C6.49463 10.735 5.27328 9.51288 5.27308 8.00684C5.27335 6.50086 6.49467 5.27967 8.00062 5.2793ZM8.00062 6.33008C7.07457 6.33045 6.32413 7.08076 6.32386 8.00684C6.32406 8.93298 7.07453 9.68421 8.00062 9.68458C8.92703 9.68458 9.67816 8.93321 9.67836 8.00684C9.67809 7.08053 8.92699 6.33008 8.00062 6.33008Z" fillRule="evenodd" clipRule="evenodd" fill="currentColor" />
    <path d="M8.59633 1.24024C9.07592 1.24041 9.51987 1.49643 9.75941 1.91309C9.97218 2.28352 10.2906 2.83779 10.5465 3.28223C10.5982 3.37176 10.694 3.42675 10.7985 3.42676L12.3795 3.42774C12.8587 3.42793 13.3021 3.68368 13.5416 4.09864L14.1295 5.11719C14.3672 5.52926 14.3684 6.03653 14.1334 6.4502L13.2536 8.00098L14.1334 9.54786C14.3685 9.96173 14.3675 10.4706 14.1295 10.8828L13.5416 11.9014C13.302 12.3162 12.8586 12.5721 12.3795 12.5723L10.7975 12.5713C10.6934 12.5715 10.5981 12.6276 10.5465 12.7168C10.2906 13.1614 9.97118 13.7156 9.75844 14.0859C9.51881 14.5027 9.07511 14.7588 8.59535 14.7588C8.17471 14.7588 7.8383 14.7578 7.40492 14.7578C6.92515 14.7578 6.48146 14.5027 6.24183 14.0859C6.02905 13.7155 5.70972 13.1614 5.45375 12.7168C5.40213 12.6273 5.3062 12.5713 5.20179 12.5713H3.62172C3.14243 12.5713 2.69927 12.3155 2.45961 11.9004L1.87172 10.8818C1.63401 10.4698 1.63199 9.96251 1.86683 9.54883L2.74769 7.99903L1.86683 6.4502C1.63181 6.03636 1.63375 5.52838 1.87172 5.11622L2.45961 4.09864C2.69922 3.68389 3.14176 3.42795 3.62074 3.42774H5.20179C5.30622 3.42774 5.4021 3.37172 5.45375 3.28223C5.70967 2.83774 6.0281 2.28351 6.24086 1.91309C6.48037 1.49635 6.92432 1.24044 7.40394 1.24024C7.83772 1.24023 8.1753 1.24023 8.59633 1.24024ZM7.40492 2.29004C7.2999 2.29005 7.20281 2.34636 7.15101 2.43653C6.93819 2.80705 6.62008 3.3617 6.3639 3.80665C6.12441 4.22231 5.6814 4.47732 5.20277 4.47754H3.62172C3.51764 4.47754 3.42093 4.533 3.36879 4.62305L2.7809 5.64161C2.72924 5.73111 2.72899 5.84174 2.77992 5.93165L3.80629 7.73926C3.84008 7.79878 3.86295 7.86417 3.87172 7.93165L3.87562 7.99903C3.87565 8.06763 3.86231 8.13613 3.83656 8.19922L3.80629 8.25977L2.77894 10.0674C2.72805 10.1573 2.72924 10.2679 2.7809 10.3574L3.36879 11.376C3.42092 11.4661 3.51761 11.5215 3.62172 11.5215H5.20179C5.68071 11.5215 6.12432 11.7765 6.3639 12.1924C6.62013 12.6374 6.93914 13.1919 7.15199 13.5625C7.20372 13.6524 7.29923 13.7088 7.40394 13.709C7.83771 13.709 8.17531 13.708 8.59633 13.708C8.70115 13.7078 8.79754 13.6525 8.84926 13.5625C9.06202 13.1921 9.38023 12.6382 9.63636 12.1934C9.87592 11.7773 10.3195 11.5215 10.7985 11.5215H12.3795C12.4834 11.5213 12.5794 11.4658 12.6315 11.376L13.2194 10.3574C13.271 10.2679 13.2714 10.1573 13.2203 10.0674L12.193 8.25977C12.1481 8.18049 12.1256 8.09011 12.1256 7.99903C12.1257 7.9079 12.149 7.81751 12.194 7.73829L13.2203 5.93165C13.2712 5.84187 13.2708 5.73203 13.2194 5.64258L12.6315 4.62403C12.5794 4.53379 12.4828 4.47754 12.3786 4.47754L10.7985 4.47852C10.3197 4.47852 9.87697 4.22238 9.63734 3.80665C9.38106 3.36152 9.0621 2.80612 8.84926 2.43555C8.79741 2.3456 8.70021 2.29005 8.59535 2.29004C8.17471 2.29004 7.8383 2.29004 7.40492 2.29004Z" fillRule="evenodd" clipRule="evenodd" fill="currentColor" />
  </svg>;
}
function ExternalLinkIcon() {
  return <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
  </svg>;
}

function mcpDisplayName(entry: McpSettingsEntry): string {
  const custom = typeof entry.raw.name === "string" && entry.raw.name.trim().length > 0 ? entry.raw.name.trim() : null;
  return custom ?? entry.name;
}
function mcpStatusBadge(entry: McpSettingsEntry, status: McpStatus | undefined): { label: string; tone: "connected" | "warning" | "danger" | "pending" | "muted" } | null {
  if (status?.toolsError) return { label: "工具发现失败", tone: "danger" };
  if (status?.runtimeStatus === "connected") return { label: "已连接", tone: "connected" };
  if (status?.runtimeStatus === "starting") return { label: "启动中…", tone: "pending" };
  if (status?.runtimeStatus === "failed") return { label: "连接失败", tone: "danger" };
  if (status?.runtimeStatus === "cancelled") return { label: "连接已取消", tone: "muted" };
  if (status?.runtimeStatus === "authenticationRequired" || status?.authStatus === "notLoggedIn") return { label: "需要身份验证", tone: "warning" };
  if (status?.runtimeStatus === "disabled" || entry.enabled === false) return { label: "已禁用", tone: "muted" };
  if (status?.runtimeStatus === "notStarted") return { label: "尚未启动", tone: "muted" };
  if (status) return { label: `已读取目录（${Object.keys(status.tools || {}).length} 个工具）`, tone: "muted" };
  if (entry.source !== "plugin") return { label: "已配置", tone: "muted" };
  return null;
}

export function McpSettings({ cwd, connectionIdentity, onConfigUpdated, onRestartAppServer, onNavigationGuardChange,
  embedded = false, externalQuery, createRequest = 0 }: {
  cwd?: string; connectionIdentity: string; onConfigUpdated: () => void | Promise<void>;
  onRestartAppServer: () => void | Promise<unknown>; onNavigationGuardChange?: (guard: Guard | null) => void;
  embedded?: boolean; externalQuery?: string; createRequest?: number;
}) {
  const state = useMcpSettingsState({ cwd, connectionIdentity, onConfigUpdated, onRestartAppServer });
  const [query, setQuery] = useState(""), [confirmation, setConfirmation] = useState<"discard" | "reload" | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const latest = useRef(state); latest.current = state;
  const pendingAction = useRef<(() => void) | null>(null), epoch = useRef(0);
  const dialog = useRef<HTMLDialogElement>(null), cancelDialogButton = useRef<HTMLButtonElement>(null), addButton = useRef<HTMLButtonElement>(null), nameInput = useRef<HTMLInputElement>(null), backButton = useRef<HTMLButtonElement>(null);
  const entryButtons = useRef(new Map<string, HTMLButtonElement>());
  const previousEditor = useRef<{ context: string; name: string | null } | null>(null);
  const context = JSON.stringify([cwd, connectionIdentity]);
  const currentContext = useRef(context); currentContext.current = context;
  const previousCreate = useRef({ context, request: createRequest });
  const restoreFocus = (detail = false) => {
    const version = epoch.current;
    requestAnimationFrame(() => {
      if (epoch.current !== version) return;
      if (detail) (latest.current.editor?.entry ? backButton.current : nameInput.current)?.focus();
      else addButton.current?.focus();
    });
  };
  const guard: Guard = action => {
    if (!latest.current.canNavigate()) return false;
    if (!latest.current.isDirty()) return true;
    deferNavigation(pendingAction, action); setConfirmation("discard"); return false;
  };
  useEffect(() => {
    epoch.current++; setConfirmation(null); cancelNavigation(pendingAction); setLinkError(null);
    return () => { epoch.current++; cancelNavigation(pendingAction); };
  }, [context]);
  useEffect(() => {
    onNavigationGuardChange?.(guard);
    return () => onNavigationGuardChange?.(null);
  }, [context, onNavigationGuardChange]);
  useEffect(() => {
    const previous = previousCreate.current;
    previousCreate.current = { context, request: createRequest };
    if (previous.context !== context || previous.request === createRequest || createRequest === 0) return;
    const version = epoch.current;
    const action = () => {
      const current = latest.current;
      if (epoch.current !== version || !current.canNavigate() || !current.data?.userLayer || current.busy || current.pending || current.restarting) return;
      current.open();
    };
    const current = latest.current;
    if (!current.data?.userLayer || current.busy || current.pending || current.restarting) return;
    if (guard(action)) action();
  }, [context, createRequest]);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (confirmation) {
      if (!el.open && typeof el.showModal === "function") el.showModal();
      cancelDialogButton.current?.focus();
    } else if (el.open && typeof el.close === "function") {
      el.close();
    }
    return () => {
      if (el.open && typeof el.close === "function") el.close();
    };
  }, [confirmation]);
  useEffect(() => {
    if (state.editor) {
      if (!previousEditor.current || previousEditor.current.context !== context) restoreFocus(true);
      previousEditor.current = { context, name: state.editor.entry?.name ?? null };
    } else {
      const previous = previousEditor.current; previousEditor.current = null;
      if (previous?.context === context) {
        const version = epoch.current;
        requestAnimationFrame(() => { if (epoch.current === version) (previous.name ? entryButtons.current.get(previous.name) ?? addButton.current : addButton.current)?.focus(); });
      }
    }
  }, [Boolean(state.editor), context]);
  useEffect(() => {
    if (!state.dirty && !state.busy) return;
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [state.dirty, state.busy]);
  const disabled = state.busy || state.pending || state.restarting;
  const draft = state.editor?.draft;
  const change = <K extends keyof McpDraft>(key: K, value: McpDraft[K]) => { if (draft) state.change({ ...draft, [key]: value }); };
  const duplicateKey: McpDuplicateKey | null = state.duplicateKey;
  const arrayField = (key: "args" | "envVars", label: string, addLabel: string) => {
    if (!draft) return null;
    const rows = draft[key].length > 0 ? draft[key] : [""];
    return <div className="mcp-detail-card"><fieldset className="mcp-detail-array" disabled={disabled}>
      <legend>{label}</legend>
      {rows.map((value, index) => <div className="mcp-detail-input-row" key={index}>
        <input aria-label={`${label} ${index + 1}`} value={value} onChange={event => change(key, rows.map((old, position) => position === index ? event.target.value : old))} />
        <button type="button" className="mcp-icon-btn" disabled={disabled || draft[key].length === 0} aria-label={`移除${label} ${index + 1}`} title="移除条目" onClick={() => change(key, draft[key].filter((_, position) => position !== index))}><TrashUninstallIcon /></button>
      </div>)}
      <button type="button" className="mcp-add-dashed-btn" onClick={() => change(key, [...rows, ""])}><PlusAddIcon /><span>{addLabel}</span></button>
    </fieldset></div>;
  };
  const mapField = (key: "env" | "headers" | "envHeaders", fieldName: McpDuplicateKey["field"], label: string, addLabel: string) => {
    if (!draft) return null;
    const rows = draft[key].length > 0 ? draft[key] : [{ key: "", value: "" }];
    const fieldError = duplicateKey?.field === fieldName ? duplicateKey : null;
    const errorId = `mcp-duplicate-${fieldName}`;
    return <div className="mcp-detail-card"><fieldset className="mcp-detail-array" disabled={disabled}>
      <legend>{label}</legend>
      {rows.map((row, index) => {
        const invalid = fieldError?.index === index;
        return <div className="mcp-detail-pair-group" key={index}>
          <div className="mcp-detail-pair-row">
            <input aria-label={`${label} ${index + 1} 名称`} placeholder="键" aria-invalid={invalid || undefined} aria-describedby={invalid ? errorId : undefined} value={row.key}
              onChange={event => change(key, rows.map((old, position): McpPair => position === index ? { ...old, key: event.target.value } : old))} />
            <input aria-label={`${label} ${index + 1} 值`} placeholder="值" value={row.value}
              onChange={event => change(key, rows.map((old, position): McpPair => position === index ? { ...old, value: event.target.value } : old))} />
            <button type="button" className="mcp-icon-btn" disabled={disabled || draft[key].length === 0} aria-label={`移除${label} ${index + 1}`} title="移除条目" onClick={() => change(key, draft[key].filter((_, position) => position !== index))}><TrashUninstallIcon /></button>
          </div>
          {invalid && <p id={errorId} role="alert" className="mcp-field-error">请重命名或移除重复的键“{fieldError.key}”</p>}
        </div>;
      })}
      <button type="button" className="mcp-add-dashed-btn" onClick={() => change(key, [...rows, { key: "", value: "" }])}><PlusAddIcon /><span>{addLabel}</span></button>
    </fieldset></div>;
  };
  const reload = () => { if (state.isDirty() && !state.pending) setConfirmation("reload"); else void state.reload(); };
  const docs = <a className="mcp-docs-link" href={DOCS} aria-label="打开 MCP 文档" target="_blank" rel="noreferrer" onClick={event => {
    if (!isTauriRuntime()) return;
    event.preventDefault(); const version = epoch.current; setLinkError(null);
    void tauriInvoke("review_link_open", { url: DOCS }).catch(cause => { if (epoch.current === version) setLinkError(`无法打开 MCP 文档：${String(cause)}`); });
  }}><span>文档</span><ExternalLinkIcon /></a>;
  const restart = state.requiresRestart && <button type="button" className="mcp-icon-btn" aria-label="重启" title="重启" disabled={state.busy || state.pending || state.restarting} onClick={() => {
    const action = () => { latest.current.discard(); void latest.current.restart(); };
    if (guard(action)) action();
  }}><RotateRestartIcon /></button>;
  const visibleEntries = state.entries.filter(entry => !RESERVED_SERVER_KEYS.has(entry.name));
  const activeQuery = (externalQuery ?? query).trim().toLowerCase();
  const filtered = [...visibleEntries]
    .sort((a, b) => mcpDisplayName(a).localeCompare(mcpDisplayName(b)) || a.name.localeCompare(b.name))
    .filter(entry => !activeQuery || entry.name.toLowerCase().includes(activeQuery) || mcpDisplayName(entry).toLowerCase().includes(activeQuery));
  const hasVisibleRows = visibleEntries.length > 0;
  const noSearchMatches = hasVisibleRows && filtered.length === 0;
  const showHeaderAdd = !embedded && hasVisibleRows && !noSearchMatches;
  const rows = (plugin: boolean) => filtered.filter(entry => (entry.source === "plugin") === plugin).map(entry => {
    const status = state.statuses[entry.name];
    const badge = mcpStatusBadge(entry, status);
    return <div className="mcp-settings-row" key={entry.name}>
      <div className="mcp-server-name">
        <div className="mcp-server-title-line">
          <span className="mcp-server-label">{mcpDisplayName(entry)}</span>
          {badge && <span className={`mcp-status-badge tone-${badge.tone}`}>{badge.label}</span>}
        </div>
        {entry.readOnlyReason && entry.source !== "plugin" && <span className="mcp-settings-description">{entry.readOnlyReason}</span>}
        {status?.toolsError && <span className="mcp-settings-description mcp-text-danger">工具发现失败：{status.toolsError}</span>}
      </div>
      <div className="mcp-server-actions">
        {status?.authStatus === "notLoggedIn" && (
          <button
            type="button"
            className="mcp-oauth-btn"
            disabled
            aria-disabled="true"
            title="当前桌面客户端暂不支持浏览器 OAuth 登录"
          >
            登录
          </button>
        )}
        {!plugin && <button type="button" className="mcp-icon-btn" ref={node => { if (node) entryButtons.current.set(entry.name, node); else entryButtons.current.delete(entry.name); }}
          aria-label={`${entry.name} 设置`} title="设置" disabled={disabled || Boolean(entry.readOnlyReason) || entry.transport === "unknown"} onClick={() => state.open(entry)}><GearSettingsIcon /></button>}
        {!plugin && (entry.enabled === null ? <span className="mcp-settings-description">启用状态未知</span> : <button type="button" className="mcp-settings-switch" role="switch" aria-label={`${entry.name} 启用`} aria-checked={entry.enabled}
          disabled={disabled || Boolean(entry.readOnlyReason)} onClick={() => void state.toggle(entry)}><span /></button>)}
      </div>
    </div>;
  });
  return <div className="settings-scroll-container mcp-settings" aria-busy={state.busy || state.restarting}>
    {!embedded && !state.editor && <p className="mcp-settings-subtitle">连接外部工具和数据来源</p>}
    {state.error && <div role="alert" className="error-banner"><span>{state.error}</span><button type="button" className="secondary-btn" disabled={state.busy} onClick={reload}>重新读取</button></div>}
    {linkError && <p role="alert" className="error-banner">{linkError}</p>}
    {state.pending && <p role="status" className="mcp-status-banner">操作已提交，等待配置核验。<button type="button" className="secondary-btn" disabled={state.loading} onClick={() => void state.reload()}>重新读取</button></p>}
    {state.loading && !state.data && <p role="status" className="mcp-settings-description">正在加载…</p>}
    {!state.editor ? <>
      {!embedded && hasVisibleRows && <input className="mcp-settings-search" type="search" aria-label="搜索 MCP 服务器" placeholder="搜索 MCP 服务器" value={query} onChange={event => setQuery(event.target.value)} />}
      {state.statusError && <p role="alert" className="mcp-settings-description mcp-text-danger">{state.statusError}</p>}
      <section className="mcp-section-card">
        {(!embedded || restart || showHeaderAdd) && <div className="mcp-section-header">
          {!embedded ? <h3>服务器</h3> : <span />}
          <div className="mcp-section-actions">{restart}{showHeaderAdd && <button type="button" className="secondary-btn mcp-add-btn" ref={addButton}
            disabled={!state.data?.userLayer || disabled} onClick={() => state.open()}><PlusAddIcon /><span>添加服务器</span></button>}</div>
        </div>}
        <div className="mcp-list-group">
          {rows(false)}
          {!state.loading && state.data && !hasVisibleRows && <div className="mcp-settings-empty"><p>未连接 MCP 服务器</p>
            {!embedded && <button type="button" className="secondary-btn mcp-add-btn" ref={addButton} disabled={!state.data.userLayer || disabled} onClick={() => state.open()}><PlusAddIcon /><span>添加服务器</span></button>}</div>}
          {noSearchMatches && <p className="mcp-settings-empty-text">未找到 MCP 服务器</p>}
        </div>
      </section>
      {filtered.some(entry => entry.source === "plugin") && <section className="mcp-section-card">
        <div className="mcp-section-header"><h3>来自插件</h3></div>
        <div className="mcp-list-group">{rows(true)}</div>
      </section>}
      {state.data && !state.data.userLayer && <p role="status" className="mcp-settings-description">MCP 服务器设置不可用</p>}
    </> : draft && <section className="mcp-settings-detail" onKeyDown={event => {
      if ((event.key === "Escape" || event.key === "Enter") && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }}>
      <div className="mcp-settings-toolbar">
        <button type="button" className="mcp-ghost-btn" ref={backButton} disabled={state.busy || state.restarting}
          onClick={() => { if (guard(state.discard)) state.discard(); }}><BackArrowIcon /><span>返回</span></button>
        <div className="mcp-section-actions">{restart}
          {state.editor.entry && <button type="button" className="mcp-danger-btn" disabled={disabled} onClick={() => void state.remove()}><TrashUninstallIcon /><span>卸载</span></button>}</div>
      </div>
      <div className="mcp-detail-heading">
        <h3>{state.editor.entry ? `更新 ${state.editor.entry.name} MCP` : "连接至自定义 MCP"}</h3>
        {!state.editor.entry && docs}
      </div>
      {state.editor.entry && (() => {
        const currentEntry = state.editor.entry;
        const needsOAuth = state.statuses[currentEntry.name]?.authStatus === "notLoggedIn";
        return <div className="mcp-detail-status-row">
          <div className="mcp-detail-status-copy">
            <span className="mcp-detail-status-label">运行状态</span>
            <span className="mcp-settings-description">{state.statusMessages[currentEntry.name] || "尚未读取运行状态"}</span>
          </div>
          <div className="mcp-section-actions">
            {needsOAuth && (
              <button
                type="button"
                className="mcp-oauth-btn"
                disabled
                aria-disabled="true"
                title="当前桌面客户端暂不支持浏览器 OAuth 登录"
              >
                登录
              </button>
            )}
            <button type="button" className="secondary-btn" disabled={disabled} onClick={() => void state.checkStatus(currentEntry.name)}>刷新状态</button>
          </div>
        </div>;
      })()}
      {state.externalChange && <p role="status" className="mcp-status-banner">配置已在其他位置更改。你的草稿已保留。<button type="button" className="secondary-btn" disabled={state.busy} onClick={() => setConfirmation("reload")}>重新加载</button></p>}
      <fieldset className="mcp-detail-fields" disabled={disabled}>
        <div className="mcp-detail-card mcp-detail-identity-card">
          <div className="mcp-detail-field-row">
            <label htmlFor="mcp-detail-name">名称</label>
            <input id="mcp-detail-name" ref={nameInput} placeholder="MCP server name" value={draft.label} disabled={Boolean(state.editor.entry)} onChange={event => change("label", event.target.value)} />
          </div>
          <div className="mcp-detail-transport-row">
            <div className="mcp-detail-transport-copy">
              <label htmlFor="mcp-detail-transport">类型</label>
              <span className="mcp-settings-description">应用连接到此 MCP 服务器的方式</span>
            </div>
            <select id="mcp-detail-transport" aria-label="MCP 服务器类型" value={draft.transport} disabled={Boolean(state.editor.entry)} onChange={event => change("transport", event.target.value as "stdio" | "http")}>
              <option value="stdio">STDIO</option><option value="http">流式 HTTP</option>
            </select>
          </div>
          {state.editor.entry && <p className="mcp-settings-description">如需切换 MCP 服务器类型，请先卸载当前配置。</p>}
        </div>
        {draft.transport === "stdio" ? <>
          <div className="mcp-detail-card"><div className="mcp-detail-field-row"><label htmlFor="mcp-detail-command">启动命令</label><input id="mcp-detail-command" placeholder="openai-dev-mcp serve-sqlite" value={draft.command} onChange={event => change("command", event.target.value)} /></div></div>
          {arrayField("args", "参数", "添加参数")}
          {mapField("env", "env", "环境变量", "添加环境变量")}
          {arrayField("envVars", "环境变量传递", "添加变量")}
          <div className="mcp-detail-card"><div className="mcp-detail-field-row"><label htmlFor="mcp-detail-cwd">工作目录</label><input id="mcp-detail-cwd" placeholder="~/code" value={draft.cwd} onChange={event => change("cwd", event.target.value)} /></div></div>
        </> : <>
          <div className="mcp-detail-card"><div className="mcp-detail-field-row"><label htmlFor="mcp-detail-url">URL</label><input id="mcp-detail-url" placeholder="https://mcp.example.com/mcp" value={draft.url} onChange={event => change("url", event.target.value)} />
            {draft.url.trim().length > 0 && !HTTP_URL_PATTERN.test(draft.url.trim()) && <p role="status" className="mcp-settings-description">建议使用以 http:// 或 https:// 开头的流式 HTTP URL。</p>}
          </div></div>
          <div className="mcp-detail-card"><div className="mcp-detail-field-row"><label htmlFor="mcp-detail-bearer">Bearer 令牌环境变量</label><input id="mcp-detail-bearer" placeholder="MCP_BEARER_TOKEN" value={draft.bearer} onChange={event => change("bearer", event.target.value)} /></div></div>
          {mapField("headers", "http_headers", "标头", "添加标头")}
          {mapField("envHeaders", "env_http_headers", "来自环境变量的标头", "添加变量")}
        </>}
      </fieldset>
      <div className="mcp-detail-save"><button type="button" className="primary-btn" disabled={disabled || state.externalChange || !state.dirty || Boolean(duplicateKey) || !draft.label.trim() || !(draft.transport === "stdio" ? draft.command.trim() : draft.url.trim())} onClick={() => void state.save()}>保存</button></div>
    </section>}
    <dialog ref={dialog} className="codex-modal-dialog mcp-discard-dialog" aria-labelledby="mcp-discard-title" aria-describedby="mcp-discard-description"
      onCancel={event => { event.preventDefault(); setConfirmation(null); cancelNavigation(pendingAction); restoreFocus(true); }}
      onKeyDown={event => {
        if ((event.key === "Escape" || event.key === "Enter") && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}>
      <h3 id="mcp-discard-title">放弃未保存的更改？</h3><p id="mcp-discard-description">{confirmation === "reload" ? "重新读取将替换当前 MCP 草稿。" : "你有未保存的设置更改。不保存就离开？"}</p>
      <div className="mcp-detail-save"><button type="button" ref={cancelDialogButton} className="secondary-btn" onClick={() => { setConfirmation(null); cancelNavigation(pendingAction); restoreFocus(true); }}>继续编辑</button>
        <button type="button" className="primary-btn" onClick={() => {
          if (currentContext.current !== context || !state.canNavigate()) return;
          const action = takeNavigation(pendingAction), replace = confirmation === "reload"; setConfirmation(null);
          if (replace) { action?.onCancelled?.(); void state.reload(true).then(() => restoreFocus(true)); return; }
          state.discard(); action?.();
        }}>放弃更改</button></div>
    </dialog>
  </div>;
}
