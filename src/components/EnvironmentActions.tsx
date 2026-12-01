import React, { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { environmentActionItems, environmentActionRequest, getEnvironmentRuntime, getRecentEnvironmentActions, recordEnvironmentAction, selectEnvironmentRuntime, sortEnvironmentActions } from "../environmentActions";
import type { EnvironmentActionItem, EnvironmentActionRunRequest, EnvironmentRuntime } from "../environmentActions";
import { ENVIRONMENT_SVG_PATHS, environmentIconOptions, readLocalEnvironment, saveLocalEnvironment } from "../localEnvironments";
import type { EnvironmentIcon, EnvironmentSnapshot } from "../localEnvironments";
import { effectiveBindings } from "../shortcuts";
import type { KeyBinding } from "../shortcuts";
import "./EnvironmentActions.css";

export interface EnvironmentActionsProps {
  cwd: string;
  conversationId: string | null;
  connectionIdentity: string;
  onRun: (request: EnvironmentActionRunRequest) => Promise<void>;
  onOpenSettings: (target: { cwd: string; configPath: string | null; edit?: boolean }) => void;
  onRegisterRun?: (runner: ((index: number) => boolean) | null) => void;
  keyBindings?: KeyBinding[];
  /**
   * - `"standalone"` (default): renders the legacy header trigger buttons (`…` + optional primary run icon).
   * - `"embedded"`: renders cleanly inside `ProjectSourcesPopover` (Summary popover) matching Official 26.1120 `728869 @595473`.
   * - `"headless"`: renders no header trigger buttons while keeping `onRegisterRun` (`Ctrl+Shift+D`) active.
   */
  mode?: "standalone" | "embedded" | "headless";
  /** Convenience boolean alias for `mode="embedded"`. */
  embedded?: boolean;
  /** Convenience boolean alias for `mode="headless"`. */
  headless?: boolean;
  /** Optional callback invoked when an action completes or settings opens (e.g. to dismiss host popover). */
  onActionTriggered?: () => void;
}

function SvgIcon({ size, viewBox, paths, className }: { size: number; viewBox?: string; paths: string | readonly string[]; className?: string }) {
  const list = typeof paths === "string" ? [paths] : paths;
  return (
    <svg width={size} height={size} viewBox={viewBox ?? `0 0 ${size} ${size}`} fill="none" className={className} aria-hidden="true">
      {list.map((d, idx) => <path key={idx} d={d} fill="currentColor" fillRule="evenodd" clipRule="evenodd" />)}
    </svg>
  );
}

function ActionIcon({ icon, size = 16 }: { icon: EnvironmentIcon | string | null; size?: 16 | 20 }) {
  const key = (icon === "run" || icon === "debug" || icon === "test" ? icon : "tool") as EnvironmentIcon;
  return <SvgIcon size={size} paths={size === 20 ? ENVIRONMENT_SVG_PATHS.action20[key] : ENVIRONMENT_SVG_PATHS.action16[key]} />;
}

export function EnvironmentActions({
  cwd,
  conversationId,
  connectionIdentity,
  onRun,
  onOpenSettings,
  onRegisterRun,
  keyBindings = [],
  mode,
  embedded = false,
  headless = false,
  onActionTriggered,
}: EnvironmentActionsProps) {
  const resolvedMode: "standalone" | "embedded" | "headless" =
    mode ?? (headless ? "headless" : embedded ? "embedded" : "standalone");
  const [runtime, setRuntime] = useState<EnvironmentRuntime | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState(false);
  const [environmentsOpen, setEnvironmentsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [revision, setRevision] = useState<EnvironmentSnapshot | null>(null);
  const [name, setName] = useState("");
  const [command, setCommand] = useState("");
  const [icon, setIcon] = useState<EnvironmentIcon>("tool");

  const scope = `${connectionIdentity}\u0000${cwd}\u0000${conversationId}`;
  const currentScope = useRef(scope), generation = useRef(0), running = useRef(false), mounted = useRef(true);
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null), dialog = useRef<HTMLDialogElement>(null);
  currentScope.current = scope;
  const valid = (ticket: number, key: string) => mounted.current && generation.current === ticket && currentScope.current === key;
  const close = (restoreFocus = true) => {
    setOpen(false);
    setEnvironmentsOpen(false);
    if (restoreFocus) trigger.current?.focus();
  };

  const apply = async (value: EnvironmentRuntime, ticket: number, key: string) => {
    if (!valid(ticket, key)) return;
    setRuntime(value);
    setRecent([]);
    if (value.selected?.environment && !value.selected.schemaError) {
      const next = await getRecentEnvironmentActions(cwd, value.selected.path);
      if (valid(ticket, key)) setRecent(next);
    }
  };

  const load = async () => {
    const ticket = ++generation.current, key = scope;
    setLoading(true);
    setError("");
    try { await apply(await getEnvironmentRuntime(cwd), ticket, key); }
    catch (cause) { if (valid(ticket, key)) setError(String(cause)); }
    finally { if (valid(ticket, key)) setLoading(false); }
  };

  useEffect(() => {
    mounted.current = true;
    setRuntime(null);
    setRecent([]);
    setStatus("");
    setOpen(false);
    setEnvironmentsOpen(false);
    setAdding(false);
    setRevision(null);
    running.current = false;
    setBusy(false);
    void load();
    return () => { mounted.current = false; generation.current++; };
  }, [scope]);

  const selected = runtime?.selected ?? null;
  const items = environmentActionItems(selected, runtime?.platform ?? "win32");
  const sorted = sortEnvironmentActions(items, recent);
  const unavailable = loading || busy || !conversationId || !selected?.exists || !selected.environment || Boolean(selected.schemaError);

  const run = async (item: EnvironmentActionItem, snapshot = selected) => {
    if (!conversationId || !snapshot?.exists || !snapshot.environment || snapshot.schemaError || running.current || loading) return;
    const ticket = generation.current, key = scope;
    running.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    close(resolvedMode === "standalone");
    try {
      await onRun(environmentActionRequest(conversationId, cwd, snapshot, item));
      if (!valid(ticket, key)) return;
      setStatus("操作已发送到终端");
      const next = await recordEnvironmentAction(cwd, snapshot, item.index);
      if (valid(ticket, key)) {
        setRecent(next);
        onActionTriggered?.();
      }
    } catch (cause) {
      if (valid(ticket, key)) setError(String(cause));
    } finally {
      if (valid(ticket, key)) { running.current = false; setBusy(false); }
    }
  };

  const runner = useRef<(index: number) => boolean>(() => false);
  runner.current = index => {
    const item = items[index];
    if (unavailable || running.current || !item || adding) return false;
    void run(item);
    return true;
  };
  useEffect(() => { onRegisterRun?.(index => runner.current(index)); return () => onRegisterRun?.(null); }, [onRegisterRun]);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) close(false); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  useEffect(() => {
    if (adding && dialog.current && !dialog.current.open) dialog.current.showModal();
    else if (!adding && dialog.current?.open) dialog.current.close();
  }, [adding]);

  const settings = () => {
    close(resolvedMode === "standalone");
    setAdding(false);
    onOpenSettings({ cwd, configPath: selected?.path ?? runtime?.selection.configPath ?? null });
    onActionTriggered?.();
  };

  const setupNew = () => {
    close(resolvedMode === "standalone");
    onOpenSettings({ cwd, configPath: null, edit: true });
    onActionTriggered?.();
  };

  const select = async (configPath: string | null) => {
    if (running.current || loading) return;
    const ticket = ++generation.current, key = scope;
    running.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    close(resolvedMode === "standalone");
    try {
      const value = await selectEnvironmentRuntime(cwd, configPath);
      if (value.selection.configPath !== configPath || !value.selection.explicit) throw Error("环境选择读回不一致，请重试");
      await apply(value, ticket, key);
    } catch (cause) {
      if (valid(ticket, key)) setError(String(cause));
    } finally {
      if (valid(ticket, key)) { running.current = false; setBusy(false); }
    }
  };

  const add = async () => {
    if (!selected?.exists || running.current) return;
    const ticket = generation.current, key = scope;
    close(false);
    setAdding(true);
    setRevision(null);
    setName("");
    setCommand("");
    setIcon("tool");
    setError("");
    try {
      const value = await readLocalEnvironment(cwd, selected.path);
      if (valid(ticket, key)) {
        if (!value.environment || value.schemaError || !value.exists) throw Error("无法加载环境文件。请关闭此对话框后重试");
        setRevision(value);
      }
    } catch (cause) {
      if (valid(ticket, key)) setError(String(cause));
    }
  };

  const save = async () => {
    if (!revision?.environment || !name.trim() || !command.trim() || running.current) return;
    const ticket = generation.current, key = scope;
    running.current = true;
    setBusy(true);
    setError("");
    const action = { name: name.trim(), command, icon, platform: null };
    const index = revision.environment.actions.length;
    try {
      const saved = await saveLocalEnvironment(cwd, revision.path, { ...revision.environment, actions: [...revision.environment.actions, action] }, revision.content);
      if (!valid(ticket, key)) return;
      const read = await readLocalEnvironment(cwd, saved.path);
      if (!valid(ticket, key)) return;
      const actual = read.environment?.actions[index];
      if (read.content !== saved.content || !actual || actual.name !== action.name || actual.command !== action.command || actual.icon !== action.icon || actual.platform !== null) {
        throw Error("操作保存读回不一致，未运行操作");
      }
      setRuntime(previous => previous ? { ...previous, selected: read, list: { ...previous.list, environments: previous.list.environments.map(value => value.path === read.path ? read : value) } } : previous);
      setAdding(false);
      setRevision(null);
      running.current = false;
      setBusy(false);
      const ordinal = environmentActionItems(read, runtime?.platform ?? "win32").find(item => item.index === index)?.ordinal;
      if (ordinal !== undefined) await run({ action: actual, index, ordinal }, read);
    } catch (cause) {
      if (valid(ticket, key)) setError(String(cause));
    } finally {
      if (valid(ticket, key)) { running.current = false; setBusy(false); }
    }
  };

  const keydown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation?.();
      close(true);
      return;
    }
    if (event.key === "Tab") { close(false); return; }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const buttons = [...(menu.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
    if (!buttons.length) return;
    event.preventDefault();
    event.stopPropagation();
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
  };

  if (resolvedMode === "headless") {
    return null;
  }

  const primary = sorted[0];
  const needsRepair = Boolean(selected?.schemaError || (selected && !selected.exists) || (runtime?.selection.configPath && !selected));
  const noEnvironments = !loading && !error && !selected && (runtime?.list.environments.length ?? 0) === 0;

  const menuContent = (
    <>
      {loading ? (
        <span role="status">正在加载环境…</span>
      ) : (
        <>
          {needsRepair && (
            <button role="menuitem" type="button" onClick={settings}>
              <SvgIcon size={16} paths={ENVIRONMENT_SVG_PATHS.gear20} viewBox="0 0 20 20" />
              <span>修复本地环境</span>
            </button>
          )}
          {noEnvironments && !needsRepair && (
            <button role="menuitem" type="button" onClick={setupNew}>
              <SvgIcon size={16} paths={ENVIRONMENT_SVG_PATHS.plus20} viewBox="0 0 20 20" />
              <span>设置本地环境</span>
            </button>
          )}
          {Boolean(sorted.length) && (
            <>
              <div className="environment-actions-title">操作</div>
              <div className="environment-actions-list">
                {sorted.map(item => (
                  <button
                    role="menuitem"
                    type="button"
                    key={item.index}
                    disabled={unavailable}
                    onClick={() => void run(item)}
                    data-environment-action-index={item.index}
                  >
                    <ActionIcon icon={item.action.icon} size={16} />
                    <span>{item.action.name}</span>
                    <kbd>{effectiveBindings(`environment-action-${item.ordinal + 1}`, keyBindings).join(" / ")}</kbd>
                  </button>
                ))}
              </div>
            </>
          )}
          {selected?.exists && selected.environment && !selected.schemaError && (
            <button role="menuitem" type="button" disabled={busy} onClick={() => void add()}>
              <SvgIcon size={16} paths={ENVIRONMENT_SVG_PATHS.plus20} viewBox="0 0 20 20" />
              <span>添加操作</span>
            </button>
          )}
          <div className="environment-actions-divider" role="separator" />
          <button role="menuitem" type="button" aria-haspopup="menu" aria-expanded={environmentsOpen} disabled={busy} onClick={() => setEnvironmentsOpen(!environmentsOpen)}>
            <SvgIcon size={16} paths={ENVIRONMENT_SVG_PATHS.gear20} viewBox="0 0 20 20" />
            <span>更改环境</span>
          </button>
          {environmentsOpen && (
            <div role="menu" aria-label="更改环境" className="environment-actions-environments">
              <button role="menuitemradio" aria-checked={Boolean(runtime?.selection.explicit && runtime.selection.configPath === null)} type="button" onClick={() => void select(null)}>
                无环境
              </button>
              {runtime?.list.environments.map(value => {
                const isDefault = runtime.list.defaultPath === value.path;
                const isChecked = selected?.path === value.path;
                return (
                  <button role="menuitemradio" aria-checked={isChecked} type="button" key={value.path} disabled={busy} onClick={() => void select(value.path)}>
                    {isDefault && <SvgIcon size={12} paths={ENVIRONMENT_SVG_PATHS.star12} className="environment-actions-default-star" />}
                    {isChecked && <Check size={14} />}
                    <span>{value.environment?.name || value.fileName}{isDefault ? " · 默认环境" : ""}</span>
                    <small>{value.path}</small>
                  </button>
                );
              })}
            </div>
          )}
          <button role="menuitem" type="button" onClick={settings}>
            <SvgIcon size={16} paths={ENVIRONMENT_SVG_PATHS.gear20} viewBox="0 0 20 20" />
            <span>环境设置</span>
          </button>
        </>
      )}
      {Boolean(error) && (
        <>
          <p role="alert">{error}</p>
          <button role="menuitem" type="button" disabled={busy} onClick={() => void load()}>重新加载环境</button>
        </>
      )}
    </>
  );

  const dialogElement = (
    <dialog
      className="environment-action-dialog"
      ref={dialog}
      aria-label="添加操作"
      onCancel={event => {
        event.preventDefault();
        if (!busy) { setAdding(false); trigger.current?.focus(); }
      }}
    >
      {adding && (
        <>
          <div className="environment-action-dialog-header">
            <div className="environment-action-dialog-title">
              <ActionIcon icon={icon} size={20} />
              <h3>添加操作</h3>
            </div>
            <p>创建可从工具栏运行的新命令</p>
          </div>

          <div className="environment-action-dialog-field">
            <label className="environment-action-dialog-label" htmlFor="env-action-dialog-name">名称</label>
            <div className="environment-action-dialog-name-row">
              <select aria-label="操作图标" value={icon} disabled={busy} onChange={event => setIcon(event.target.value as EnvironmentIcon)}>
                {environmentIconOptions.map(option => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              <input
                id="env-action-dialog-name"
                aria-label="操作名称"
                value={name}
                disabled={busy}
                onChange={event => setName(event.target.value)}
              />
            </div>
          </div>

          <div className="environment-action-dialog-field">
            <label className="environment-action-dialog-label" htmlFor="env-action-dialog-command">要运行的命令</label>
            <textarea
              id="env-action-dialog-command"
              aria-label="操作命令"
              placeholder={"例如：\nnpm install\nnpm run"}
              rows={8}
              value={command}
              disabled={busy}
              onChange={event => setCommand(event.target.value)}
            />
          </div>

          {!revision && !error && <span role="status">正在加载环境…</span>}
          {Boolean(error) && <p role="alert">{error}</p>}

          <footer>
            <button type="button" className="secondary-btn-sm" disabled={busy} onClick={settings}>环境设置</button>
            <div className="environment-action-dialog-footer-right">
              <button type="button" className="secondary-btn" disabled={busy} onClick={() => { setAdding(false); trigger.current?.focus(); }}>取消</button>
              <button type="button" className="primary-btn" disabled={busy || !revision || !name.trim() || !command.trim()} onClick={() => void save()}>保存</button>
            </div>
          </footer>
        </>
      )}
    </dialog>
  );

  if (resolvedMode === "embedded") {
    const envMeta = loading
      ? "加载中…"
      : selected?.environment?.name || selected?.fileName || (noEnvironments ? "未配置" : "无环境");
    return (
      <div className="environment-actions environment-actions--embedded" ref={root} data-environment-actions-mode="embedded">
        <div className="environment-actions-embedded-row">
          <button
            className={`project-sources-item environment-actions-embedded-trigger${open ? " is-active" : ""}`}
            type="button"
            ref={trigger}
            aria-label="环境"
            title="环境"
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => { setOpen(!open); setEnvironmentsOpen(false); }}
          >
            <span className="project-sources-item-icon">
              <SvgIcon size={16} paths={ENVIRONMENT_SVG_PATHS.gear20} viewBox="0 0 20 20" />
            </span>
            <span className="project-sources-item-label">环境</span>
            <span className="environment-actions-embedded-meta">{envMeta}</span>
          </button>
          {primary && !selected?.schemaError && (
            <button
              className="project-sources-icon-btn environment-actions-embedded-run"
              type="button"
              aria-label={`运行：${primary.action.name}`}
              title={`运行：${primary.action.name}`}
              disabled={unavailable}
              onClick={() => void run(primary)}
            >
              <ActionIcon icon={primary.action.icon} size={16} />
            </button>
          )}
        </div>
        {open && (
          <div className="environment-actions-menu environment-actions-menu--embedded" role="menu" aria-label="环境" ref={menu} onKeyDown={keydown}>
            {menuContent}
          </div>
        )}
        {Boolean(error) && !open && !adding && (
          <span className="environment-actions-feedback environment-actions-feedback--embedded" role="alert">{error}</span>
        )}
        {Boolean(status) && (
          <span className="environment-actions-feedback environment-actions-feedback--embedded" role="status">{status}</span>
        )}
        {dialogElement}
      </div>
    );
  }

  return (
    <div className="environment-actions" ref={root}>
      <button
        className="environment-actions-trigger"
        type="button"
        ref={trigger}
        aria-label="操作"
        title="操作"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => { setOpen(!open); setEnvironmentsOpen(false); }}
      >
        <SvgIcon size={18} viewBox="0 0 21 21" paths={ENVIRONMENT_SVG_PATHS.ellipsis21} />
      </button>
      {primary && !selected?.schemaError && (
        <button
          className="environment-actions-trigger"
          type="button"
          aria-label={`运行：${primary.action.name}`}
          title={`运行：${primary.action.name}`}
          disabled={unavailable}
          onClick={() => void run(primary)}
        >
          <ActionIcon icon={primary.action.icon} size={20} />
        </button>
      )}
      {open && (
        <div className="environment-actions-menu" role="menu" aria-label="操作" ref={menu} onKeyDown={keydown}>
          {menuContent}
        </div>
      )}
      {Boolean(error) && !open && !adding && <span className="environment-actions-feedback" role="alert">{error}</span>}
      {Boolean(status) && <span className="environment-actions-feedback" role="status">{status}</span>}
      {dialogElement}
    </div>
  );
}
