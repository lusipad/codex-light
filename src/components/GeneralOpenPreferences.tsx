import React, { useEffect, useRef, useState } from "react";
import { useAgentConfiguration } from "../agentConfiguration";
import { isTauriRuntime, tauriInvoke } from "../bridge";
import { GeneralPreferenceSelect } from "./GeneralPreferenceSelect";
import "./SettingsGeneralRows.css";

export interface DesktopOpenPreferences {
  platform: string;
  targets: { id: string; label: string }[];
  preferredTarget: string | null;
  shells: { id: string; label: string }[];
  preferredShell: string;
  defaultTerminalLocation: "bottom" | "right";
}

export interface BottomPanelLauncherPreference {
  visible: boolean;
  busy: boolean;
  save: (visible: boolean) => void;
}

export interface GeneralPermissionsSectionProps {
  cwd?: string;
  accountIdentity?: string;
  onConfigUpdated?: () => void;
}

export const GeneralPermissionsSection: React.FC<GeneralPermissionsSectionProps> = ({
  cwd,
  accountIdentity,
  onConfigUpdated,
}) => {
  const agentConfig = useAgentConfiguration({ cwd, accountIdentity });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const fullAccessRef = useRef<HTMLInputElement>(null);
  const confirmDialogRef = useRef<HTMLDivElement>(null);
  const confirmCancelRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef(false);
  const priorSafeModeRef = useRef<{ scope: string; mode: string } | null>(null);
  const sandboxField = agentConfig.fields.find(field => field.key === "sandbox_mode") ?? null;
  const scopeKey = `${cwd ?? ""}\0${accountIdentity ?? ""}`;
  if (typeof sandboxField?.value === "string" && sandboxField.value !== "danger-full-access") {
    priorSafeModeRef.current = { scope: scopeKey, mode: sandboxField.value };
  } else if (priorSafeModeRef.current && priorSafeModeRef.current.scope !== scopeKey) {
    priorSafeModeRef.current = null;
  }
  const isFullAccess = sandboxField?.value === "danger-full-access";
  const canEnableFullAccess = Boolean(sandboxField?.options.some(option => option.value === "danger-full-access"));
  const priorSafeMode = priorSafeModeRef.current?.scope === scopeKey
    && sandboxField?.options.some(option => option.value === priorSafeModeRef.current?.mode && option.value !== "danger-full-access")
    ? priorSafeModeRef.current.mode
    : null;
  const safeFallbackMode = priorSafeMode
    ?? sandboxField?.options.find(option => option.value === "workspace-write")?.value
    ?? sandboxField?.options.find(option => option.value === "read-only")?.value
    ?? null;
  const saving = agentConfig.pendingKey === "sandbox_mode";
  const toggleDisabled = agentConfig.loading
    || agentConfig.pendingKey !== null
    || !sandboxField
    || sandboxField.disabled
    || (isFullAccess ? safeFallbackMode === null : !canEnableFullAccess);
  const errorText = agentConfig.errors.sandbox_mode ?? agentConfig.errors._load ?? linkError;

  const closeConfirmModal = () => {
    restoreFocusRef.current = true;
    setConfirmOpen(false);
  };

  useEffect(() => {
    if (!confirmOpen || typeof window === "undefined") return;
    confirmCancelRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        restoreFocusRef.current = true;
        setConfirmOpen(false);
        return;
      }
      if (event.key === "Tab") {
        const dialog = confirmDialogRef.current;
        if (!dialog) return;
        const focusables = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
        event.preventDefault();
        if (event.shiftKey) {
          if (!active || active === first || !dialog.contains(active)) {
            last.focus();
          } else {
            const index = focusables.indexOf(active);
            (focusables[index - 1] ?? last).focus();
          }
        } else {
          if (!active || active === last || !dialog.contains(active)) {
            first.focus();
          } else {
            const index = focusables.indexOf(active);
            (focusables[index + 1] ?? first).focus();
          }
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [confirmOpen]);

  useEffect(() => {
    if (!confirmOpen && restoreFocusRef.current && !toggleDisabled) {
      restoreFocusRef.current = false;
      const target = fullAccessRef.current
        ?? (typeof document !== "undefined" ? document.getElementById("general-full-access") : null);
      target?.focus();
    }
  }, [confirmOpen, toggleDisabled]);

  const applySandboxMode = async (nextMode: string) => {
    setLinkError(null);
    const saved = await agentConfig.change("sandbox_mode", nextMode);
    if (saved) onConfigUpdated?.();
  };

  return (
    <section className="settings-general-group" aria-labelledby="general-permissions-heading">
      <h3 id="general-permissions-heading">权限</h3>
      <div className="settings-general-card">
        <div className="settings-general-row">
          <div className="settings-general-copy">
            <label htmlFor="general-default-permissions">默认权限</label>
            <p>默认情况下，ChatGPT 可以读取和编辑其工作空间中的文件。需要时，它可以请求额外访问权限</p>
          </div>
          <div className="settings-general-control">
            <div className="bottom-panel-launcher-setting">
              <label className="switch-control">
                <input
                  id="general-default-permissions"
                  type="checkbox"
                  role="switch"
                  checked
                  disabled
                  aria-label="默认权限始终显示"
                  onChange={() => {}}
                />
                <span className="switch-slider" aria-hidden="true" />
              </label>
            </div>
          </div>
        </div>
        <div className="settings-general-row" aria-busy={saving}>
          <div className="settings-general-copy">
            <label htmlFor="general-full-access">完整访问权限</label>
            <p>
              当 ChatGPT 以完整访问权限运行时，它无需你的批准即可编辑你电脑上的任何文件，并运行可访问网络的命令。这会显著增加数据丢失、泄露或意外行为的风险。
              <a
                href="https://developers.openai.com/codex/config-basic"
                target="_blank"
                rel="noreferrer"
                onClick={event => {
                  if (isTauriRuntime()) {
                    event.preventDefault();
                    setLinkError(null);
                    void tauriInvoke("open_help_link", { target: "configuration" }).catch(error =>
                      setLinkError(`无法打开文档：${String(error)}`)
                    );
                  }
                }}
              >
                了解更多
              </a>
              关于风险升高的信息。
            </p>
            {sandboxField?.lockedReason && !errorText && <p>{sandboxField.lockedReason}</p>}
            {errorText && <p role="alert">{errorText}</p>}
          </div>
          <div className="settings-general-control">
            {agentConfig.errors._load ? (
              <button
                type="button"
                className="settings-action-pill"
                disabled={agentConfig.loading}
                onClick={() => void agentConfig.reload()}
              >
                重试
              </button>
            ) : (
              <div className="bottom-panel-launcher-setting">
                <label className="switch-control">
                  <input
                    id="general-full-access"
                    ref={fullAccessRef}
                    type="checkbox"
                    role="switch"
                    checked={isFullAccess}
                    disabled={toggleDisabled}
                    aria-label="在编写器中显示完整访问权限"
                    onChange={event => {
                      if (toggleDisabled) return;
                      if (event.target.checked) {
                        setConfirmOpen(true);
                      } else if (safeFallbackMode) {
                        void applySandboxMode(safeFallbackMode);
                      }
                    }}
                  />
                  <span className="switch-slider" aria-hidden="true" />
                </label>
              </div>
            )}
          </div>
        </div>
      </div>
      {confirmOpen && (
        <div
          className="settings-confirm-backdrop"
          role="presentation"
          onClick={event => {
            if (event.target === event.currentTarget) closeConfirmModal();
          }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing || event.keyCode === 229 || event.nativeEvent.keyCode === 229) return;
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              closeConfirmModal();
            }
          }}
        >
          <div
            ref={confirmDialogRef}
            className="settings-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="full-access-confirm-title"
            aria-describedby="full-access-confirm-body"
          >
            <h4 id="full-access-confirm-title">要启用完整访问权限吗？</h4>
            <p id="full-access-confirm-body">
              选中后，ChatGPT 可以访问互联网，并在无需请求批准的情况下读取和编辑文件，包括执行可能具有破坏性的命令
            </p>
            <div className="settings-confirm-actions">
              <button
                ref={confirmCancelRef}
                type="button"
                className="settings-confirm-cancel"
                autoFocus
                onClick={closeConfirmModal}
              >
                取消
              </button>
              <button
                type="button"
                className="settings-confirm-submit"
                disabled={saving}
                onClick={() => {
                  closeConfirmModal();
                  void applySandboxMode("danger-full-access");
                }}
              >
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export const GeneralOpenPreferences: React.FC<{ bottomPanelLauncher?: BottomPanelLauncherPreference }> = ({ bottomPanelLauncher } = {}) => {
  const [preferences, setPreferences] = useState<DesktopOpenPreferences | null>(null);
  const [busy, setBusy] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    setBusy(true);
    setError(null);
    let cancelled = false;
    tauriInvoke<DesktopOpenPreferences>("desktop_open_preferences").then(value => {
      if (!cancelled) setPreferences(value);
    }).catch(reason => {
      if (!cancelled) setError(`读取打开偏好失败：${String(reason)}`);
    }).finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; alive.current = false; };
  }, [refresh]);

  const savePreference = async (kind: "target" | "shell" | "terminal-location", value: string) => {
    if (pending.current || !preferences || busy) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    let written = false;
    try {
      await tauriInvoke("desktop_open_preference_set", { kind, value });
      written = true;
      const saved = await tauriInvoke<DesktopOpenPreferences>("desktop_open_preferences");
      const confirmed = kind === "target" ? saved.preferredTarget
        : kind === "shell" ? saved.preferredShell : saved.defaultTerminalLocation;
      if (confirmed !== value) {
        throw new Error("保存后的偏好读回不一致");
      }
      if (alive.current) setPreferences(saved);
    } catch (reason) {
      if (alive.current) setError(`${written ? "已保存，但读取确认失败，请重新读取" :
        kind === "terminal-location" ? "未能保存终端位置偏好设置" : "更新打开偏好失败"}：${String(reason)}`);
    } finally {
      pending.current = false;
      if (alive.current) setBusy(false);
    }
  };

  return <>
    <div className="settings-general-row">
      <div className="settings-general-copy">
        <label htmlFor="default-open-target">默认文件打开位置</label>
        <p>默认打开文件和文件夹的位置</p>
      </div>
      <div className="settings-general-control">
        <GeneralPreferenceSelect id="default-open-target" label="默认文件打开位置" disabled={busy || !preferences?.targets.length}
          value={preferences?.preferredTarget ?? ""}
          options={preferences?.targets.map(target => ({ value: target.id, label: target.label })) ?? []}
          onChange={value => void savePreference("target", value)} />
      </div>
    </div>
    {preferences?.platform === "windows" && <div className="settings-general-row">
      <div className="settings-general-copy">
        <label htmlFor="integrated-terminal-shell">集成终端 Shell</label>
        <p>选择要在集成终端中打开的 Shell。</p>
      </div>
      <div className="settings-general-control">
        <GeneralPreferenceSelect id="integrated-terminal-shell" label="集成终端 Shell" disabled={busy}
          placeholder="无可用 Shell" value={preferences.preferredShell}
          options={preferences.shells.map(shell => ({ value: shell.id, label: shell.label }))}
          onChange={value => void savePreference("shell", value)} />
      </div>
    </div>}
    {bottomPanelLauncher && <div className="settings-general-row">
      <div className="settings-general-copy">
        <label htmlFor="bottom-panel-launcher">底部面板</label>
        <p id="bottom-panel-launcher-description">在应用标题栏中显示底部面板控件</p>
      </div>
      <div className="settings-general-control">
        <div className="bottom-panel-launcher-setting">
          <label className="switch-control">
            <input id="bottom-panel-launcher" type="checkbox" role="switch" checked={bottomPanelLauncher.visible}
              aria-describedby="bottom-panel-launcher-description" disabled={bottomPanelLauncher.busy}
              aria-disabled={bottomPanelLauncher.busy}
              onChange={event => {
                if (!bottomPanelLauncher.busy) bottomPanelLauncher.save(event.target.checked);
              }} />
            <span className="switch-slider" aria-hidden="true" />
          </label>
        </div>
      </div>
    </div>}
    {bottomPanelLauncher?.visible !== false && <div className="settings-general-row">
      <div className="settings-general-copy">
        <span id="default-terminal-location-label">默认终端位置</span>
        <p id="default-terminal-location-description">选择终端快捷键和环境操作在何处打开终端标签页</p>
      </div>
      <div className="settings-general-control">
        <div className="terminal-location-options" role="group" aria-labelledby="default-terminal-location-label"
          aria-describedby="default-terminal-location-description">
          {([["bottom", "底部"], ["right", "右侧"]] as const).map(([value, label]) =>
            <button key={value} type="button" aria-pressed={preferences?.defaultTerminalLocation === value}
              disabled={!preferences} aria-disabled={busy} onClick={() => {
                if (preferences?.defaultTerminalLocation !== value) void savePreference("terminal-location", value);
              }}>{label}</button>)}
        </div>
      </div>
    </div>}
    {error && <div className="settings-general-row" role="alert">
      <span className="settings-general-copy">{error}</span>
      <button type="button" disabled={busy} onClick={() => setRefresh(value => value + 1)}>重新读取</button>
    </div>}
  </>;
};
