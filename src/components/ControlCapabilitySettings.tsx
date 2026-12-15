import React, { useCallback, useEffect, useRef, useState } from "react";
import { tauriInvoke } from "../bridge";
import { useAppshotsSettings } from "../useAppshotsSettings";
import { AppshotsSettingsView } from "./AppshotsSettings";
import "./ControlCapabilitySettings.css";

interface ComputerUseAuthorizedApp {
  appId: string;
  processName: string;
  displayName: string;
  grantedAt: string;
}

interface ComputerUseServiceInfo {
  engine: string;
  protocolVersion: number;
  platform: string;
  supported: boolean;
  emergencyStopped: boolean;
  callerElevated: boolean;
  callerIntegrity: string;
  authorizedApps: ComputerUseAuthorizedApp[];
  capabilities: string[];
}

function ChevronDownIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

const CLICK_SOUND_UNAVAILABLE_TITLE = "当前桌面客户端暂不支持点击提示音";
const CHROME_EXT_UNAVAILABLE_TITLE = "当前桌面客户端暂不支持安装 Chrome 浏览器扩展程序";
const MORE_BROWSERS_UNAVAILABLE_TITLE = "当前桌面客户端暂不支持配置更多浏览器扩展程序";
const WORD_ADDIN_UNAVAILABLE_TITLE = "当前桌面客户端暂不支持 Microsoft Word 加载项控制";
const PPT_ADDIN_UNAVAILABLE_TITLE = "当前桌面客户端暂不支持 Microsoft PowerPoint 加载项控制";

export function ComputerUseSettings(_props: { onManagePlugins?: () => void } = {}) {
  const [authorizedApps, setAuthorizedApps] = useState<ComputerUseAuthorizedApp[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [revokingAppId, setRevokingAppId] = useState<string | null>(null);
  const [pendingRemoveApp, setPendingRemoveApp] = useState<ComputerUseAuthorizedApp | null>(null);

  const mounted = useRef(true);
  const requestEpoch = useRef(0);
  const removeDialogRef = useRef<HTMLDialogElement | null>(null);
  const removeCancelRef = useRef<HTMLButtonElement | null>(null);
  const lastRemoveTriggerRef = useRef<HTMLButtonElement | null>(null);

  const refresh = useCallback(async () => {
    const ticket = ++requestEpoch.current;
    setLoading(true);
    setLoadError(null);
    try {
      const info = await tauriInvoke<ComputerUseServiceInfo>("computer_use_service_info");
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setAuthorizedApps(Array.isArray(info?.authorizedApps) ? info.authorizedApps : []);
      setLoaded(true);
    } catch (err) {
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setLoadError(`无法加载允许使用的应用：${String(err)}`);
    } finally {
      if (mounted.current && requestEpoch.current === ticket) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
      requestEpoch.current += 1;
    };
  }, [refresh]);

  useEffect(() => {
    const dialog = removeDialogRef.current;
    if (!dialog) return;
    if (pendingRemoveApp) {
      if (!dialog.open && typeof dialog.showModal === "function") dialog.showModal();
      removeCancelRef.current?.focus?.();
    } else if (dialog.open && typeof dialog.close === "function") {
      dialog.close();
    }
    return () => {
      if (dialog.open && typeof dialog.close === "function") dialog.close();
    };
  }, [pendingRemoveApp]);

  const closeRemoveDialog = () => {
    if (revokingAppId !== null) return;
    setPendingRemoveApp(null);
    const trigger = lastRemoveTriggerRef.current;
    if (trigger && trigger.isConnected) {
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => trigger.focus?.());
      } else {
        trigger.focus?.();
      }
    }
  };

  const handleConfirmRevoke = async () => {
    if (!pendingRemoveApp || revokingAppId !== null) return;
    const target = pendingRemoveApp;
    const ticket = ++requestEpoch.current;
    setRevokingAppId(target.appId);
    setActionError(null);
    try {
      const apps = await tauriInvoke<ComputerUseAuthorizedApp[]>("computer_use_revoke_app", {
        appId: target.appId,
      });
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setAuthorizedApps(Array.isArray(apps) ? apps : []);
      setPendingRemoveApp(null);
    } catch (err) {
      if (mounted.current && requestEpoch.current === ticket) {
        setPendingRemoveApp(null);
        setActionError(`无法保存允许使用的应用：${String(err)}`);
      }
    } finally {
      if (mounted.current) setRevokingAppId(null);
    }
  };

  return (
    <div className="settings-scroll-container settings-general-content cc-settings" data-testid="computer-use-settings">
      {/* Section 1: 始终允许的应用 */}
      <section className="cc-section" id="computer-use-allowlist" aria-labelledby="cc-allowed-apps-heading">
        <div className="cc-section-header">
          <h3 id="cc-allowed-apps-heading" className="cc-section-heading">始终允许的应用</h3>
        </div>
        {loading && !loaded ? (
          <div className="cc-row cc-empty-row" role="status">正在加载允许的应用…</div>
        ) : loadError ? (
          <div className="cc-row" role="alert">
            <div className="cc-row-copy">
              <span className="cc-inline-error">{loadError}</span>
            </div>
            <div className="cc-row-control">
              <button type="button" className="cc-action-btn" disabled={loading} onClick={() => void refresh()}>
                重试
              </button>
            </div>
          </div>
        ) : authorizedApps.length === 0 ? (
          <div className="cc-row cc-empty-row" role="status">暂无</div>
        ) : (
          authorizedApps.map(app => (
            <div
              key={app.appId}
              className="cc-row"
              data-testid="computer-use-allowlist-row"
              data-app-id={app.appId}
            >
              <div className="cc-row-copy">
                <span className="cc-row-label">{app.displayName}</span>
                <p className="cc-row-desc">ChatGPT 无需询问即可使用此应用</p>
              </div>
              <div className="cc-row-control">
                <button
                  type="button"
                  className="cc-pill-btn"
                  data-testid="computer-use-revoke-app"
                  aria-label={`移除 ${app.displayName}`}
                  disabled={revokingAppId !== null}
                  onClick={event => {
                    lastRemoveTriggerRef.current = event.currentTarget;
                    setActionError(null);
                    setPendingRemoveApp(app);
                  }}
                >
                  移除
                </button>
              </div>
            </div>
          ))
        )}
        {actionError && (
          <p role="alert" className="cc-inline-error">{actionError}</p>
        )}
      </section>

      {pendingRemoveApp && (
        <dialog
          ref={removeDialogRef}
          id="computer-use-remove-app-dialog"
          className="settings-confirm-dialog cc-confirm-dialog"
          aria-labelledby="computer-use-remove-app-title"
          aria-describedby="computer-use-remove-app-desc"
          onCancel={event => {
            event.preventDefault();
            if (revokingAppId === null) closeRemoveDialog();
          }}
          onKeyDown={event => {
            if (event.nativeEvent?.isComposing || event.keyCode === 229) {
              if (event.key === "Escape" || event.key === "Enter") event.preventDefault();
              return;
            }
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              if (revokingAppId === null) closeRemoveDialog();
            }
          }}
          onMouseDown={event => {
            if (revokingAppId !== null || event.target !== event.currentTarget) return;
            const rect = event.currentTarget.getBoundingClientRect?.();
            if (rect && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) {
              closeRemoveDialog();
            }
          }}
        >
          <h4 id="computer-use-remove-app-title">
            要将“{pendingRemoveApp.displayName}”从始终允许使用的应用中移除吗？
          </h4>
          <p id="computer-use-remove-app-desc">
            ChatGPT 会在下一次电脑操控会话中请求使用“{pendingRemoveApp.displayName}”。
          </p>
          <div className="settings-confirm-actions">
            <button
              ref={removeCancelRef}
              id="computer-use-remove-app-cancel"
              type="button"
              className="settings-confirm-cancel"
              disabled={revokingAppId !== null}
              onClick={closeRemoveDialog}
            >
              取消
            </button>
            <button
              id="computer-use-remove-app-confirm"
              type="button"
              className="settings-confirm-submit cc-confirm-danger"
              disabled={revokingAppId !== null}
              onClick={() => void handleConfirmRevoke()}
            >
              {revokingAppId !== null ? "移除中…" : "移除"}
            </button>
          </div>
        </dialog>
      )}

      {/* Section 2: 点击提示音 */}
      <section className="cc-section cc-section-standalone" aria-label="点击提示音">
        <div className="cc-row">
          <div className="cc-row-copy">
            <span id="cc-click-sound-label" className="cc-row-label">点击提示音</span>
          </div>
          <div className="cc-row-control" title={CLICK_SOUND_UNAVAILABLE_TITLE}>
            <button
              id="computer-use-click-sound"
              type="button"
              className="cc-select-trigger"
              aria-labelledby="cc-click-sound-label"
              aria-haspopup="menu"
              aria-expanded={false}
              disabled
              aria-disabled="true"
              title={CLICK_SOUND_UNAVAILABLE_TITLE}
            >
              <span>为前台点击播放音效</span>
              <ChevronDownIcon />
            </button>
          </div>
        </div>
      </section>

      {/* Section 3: 控制 (Windows: omits macOS-only 锁屏操作) */}
      <section className="cc-section" aria-labelledby="cc-controls-heading">
        <div className="cc-section-header">
          <h3 id="cc-controls-heading" className="cc-section-heading">控制</h3>
        </div>
        <div className="cc-row">
          <div className="cc-row-copy">
            <span className="cc-row-label">Google Chrome</span>
            <p className="cc-row-desc">未安装浏览器扩展程序</p>
          </div>
          <div className="cc-row-control" title={CHROME_EXT_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-action-btn"
              disabled
              aria-disabled="true"
              title={CHROME_EXT_UNAVAILABLE_TITLE}
            >
              安装
            </button>
          </div>
        </div>
        <div className="cc-row">
          <div className="cc-row-copy">
            <span className="cc-row-label">Microsoft Edge</span>
            <p className="cc-row-desc">未安装浏览器扩展程序</p>
          </div>
          <div className="cc-row-control" title={MORE_BROWSERS_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-action-btn"
              disabled
              aria-disabled="true"
              title={MORE_BROWSERS_UNAVAILABLE_TITLE}
            >
              安装
            </button>
          </div>
        </div>
        <div className="cc-row">
          <div className="cc-row-copy">
            <span className="cc-row-label">更多浏览器</span>
            <p className="cc-row-desc">为更多浏览器设置扩展程序</p>
          </div>
          <div className="cc-row-control" title={MORE_BROWSERS_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-disclosure-btn"
              aria-label="更多浏览器"
              disabled
              aria-disabled="true"
              title={MORE_BROWSERS_UNAVAILABLE_TITLE}
            >
              <ChevronRightIcon />
            </button>
          </div>
        </div>
        <div className="cc-row">
          <div className="cc-row-copy">
            <span id="cc-word-label" className="cc-row-label">Microsoft Word</span>
            <p id="cc-word-desc" className="cc-row-desc">允许 ChatGPT 使用 Microsoft Word 加载项以获得更多控制权限</p>
          </div>
          <div className="cc-row-control" title={WORD_ADDIN_UNAVAILABLE_TITLE}>
            <button
              type="button"
              role="switch"
              className="cc-switch"
              aria-label="启用或禁用 Microsoft Word 实时控制"
              aria-describedby="cc-word-desc"
              aria-checked={false}
              disabled
              aria-disabled="true"
              title={WORD_ADDIN_UNAVAILABLE_TITLE}
            />
          </div>
        </div>
        <div className="cc-row">
          <div className="cc-row-copy">
            <span id="cc-ppt-label" className="cc-row-label">Microsoft PowerPoint</span>
            <p id="cc-ppt-desc" className="cc-row-desc">允许 ChatGPT 使用 Microsoft PowerPoint 加载项以获得更多控制权</p>
          </div>
          <div className="cc-row-control" title={PPT_ADDIN_UNAVAILABLE_TITLE}>
            <button
              type="button"
              role="switch"
              className="cc-switch"
              aria-label="切换 Microsoft PowerPoint 实时控制"
              aria-describedby="cc-ppt-desc"
              aria-checked={false}
              disabled
              aria-disabled="true"
              title={PPT_ADDIN_UNAVAILABLE_TITLE}
            />
          </div>
        </div>
      </section>
    </div>
  );
}

export function AppshotsSettings({ scope, connected, onError, onRetryEntry }: {
  scope: string;
  connected: boolean;
  onError?: (message: string) => void;
  onRetryEntry?: () => void;
}) {
  const settings = useAppshotsSettings({ scope, connected, onError, onRetryEntry });
  return <AppshotsSettingsView {...settings} />;
}

interface BrowserServiceInfo {
  engine: string;
  supported: boolean;
  isolatedProfile: boolean;
  profileDir: string;
  activeTabId: string | null;
  openTabIds: string[];
  openTabCount: number;
  globalHidden: boolean;
  capabilities: string[];
}

interface BrowserClearDataResult {
  cleared: boolean;
  method: string;
  profileDir: string;
}

interface BrowserUsePreferences {
  enabled: boolean;
  showFullUrl: boolean;
  webmcpEnabled: boolean;
}

const DEFAULT_BROWSER_USE_PREFS: BrowserUsePreferences = {
  enabled: false,
  showFullUrl: false,
  webmcpEnabled: false,
};

const BROWSER_UNAVAILABLE_TITLE = "当前 WebView2 内置浏览器暂不支持此项";

export function BrowserUseSettings() {
  const [info, setInfo] = useState<BrowserServiceInfo | null>(null);
  const [prefs, setPrefs] = useState<BrowserUsePreferences>(DEFAULT_BROWSER_USE_PREFS);
  const [prefsReady, setPrefsReady] = useState(false);
  const [savingPref, setSavingPref] = useState(false);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const requestEpoch = useRef(0);
  const clearButtonRef = useRef<HTMLButtonElement | null>(null);
  const confirmDialogRef = useRef<HTMLDialogElement | null>(null);
  const confirmCancelRef = useRef<HTMLButtonElement | null>(null);

  const refresh = useCallback(async () => {
    const ticket = ++requestEpoch.current;
    setLoading(true);
    setError(null);
    try {
      const [next, loadedPrefs] = await Promise.all([
        tauriInvoke<BrowserServiceInfo>("browser_service_info"),
        tauriInvoke<BrowserUsePreferences>("browser_use_preferences_read").catch(() => DEFAULT_BROWSER_USE_PREFS),
      ]);
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setInfo(next);
      setPrefs({
        enabled: Boolean(loadedPrefs?.enabled),
        showFullUrl: Boolean(loadedPrefs?.showFullUrl),
        webmcpEnabled: Boolean(loadedPrefs?.webmcpEnabled),
      });
      setPrefsReady(true);
    } catch (err) {
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setInfo(null);
      setError(`无法连接内置浏览器服务：${String(err)}`);
    } finally {
      if (mounted.current && requestEpoch.current === ticket) setLoading(false);
    }
  }, []);

  const updatePreference = async (patch: Partial<BrowserUsePreferences>) => {
    if (savingPref || !info) return;
    const prev = prefs;
    const next: BrowserUsePreferences = { ...prev, ...patch };
    setPrefs(next);
    setSavingPref(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await tauriInvoke<BrowserUsePreferences>("browser_use_preferences_write", {
        preferences: next,
      });
      if (!mounted.current) return;
      setPrefs({
        enabled: Boolean(saved?.enabled),
        showFullUrl: Boolean(saved?.showFullUrl),
        webmcpEnabled: Boolean(saved?.webmcpEnabled),
      });
      if ("enabled" in patch) {
        setNotice(
          saved?.enabled
            ? "已启用 Browser Use：新建或恢复聊天时 Codex 可控制内置浏览器"
            : "已关闭 Browser Use：Codex 将无法控制内置浏览器"
        );
      }
    } catch (err) {
      if (!mounted.current) return;
      setPrefs(prev);
      setError(`保存浏览器偏好失败：${String(err)}`);
    } finally {
      if (mounted.current) setSavingPref(false);
    }
  };

  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
      requestEpoch.current += 1;
    };
  }, [refresh]);

  useEffect(() => {
    const dialog = confirmDialogRef.current;
    if (!dialog) return;
    if (confirmClearOpen) {
      if (!dialog.open && typeof dialog.showModal === "function") dialog.showModal();
      confirmCancelRef.current?.focus?.();
    } else if (dialog.open && typeof dialog.close === "function") {
      dialog.close();
    }
    return () => {
      if (dialog.open && typeof dialog.close === "function") dialog.close();
    };
  }, [confirmClearOpen]);

  const closeClearConfirm = () => {
    if (clearing) return;
    setConfirmClearOpen(false);
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => clearButtonRef.current?.focus?.());
    } else {
      clearButtonRef.current?.focus?.();
    }
  };

  const handleClearData = async () => {
    if (loading || clearing) return;
    const ticket = ++requestEpoch.current;
    setClearing(true);
    setError(null);
    setNotice(null);
    try {
      await tauriInvoke<BrowserClearDataResult>("browser_clear_data");
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setConfirmClearOpen(false);
      setNotice("浏览数据已清除");
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => clearButtonRef.current?.focus?.());
      } else {
        clearButtonRef.current?.focus?.();
      }
      void refresh();
    } catch (err) {
      if (mounted.current && requestEpoch.current === ticket) {
        setConfirmClearOpen(false);
        setError(`无法清除浏览数据：${String(err)}`);
      }
    } finally {
      if (mounted.current) setClearing(false);
    }
  };

  const clearButtonDisabled = loading || clearing || !info;

  return (
    <div className="settings-scroll-container settings-general-content cc-settings" data-testid="browser-use-settings">
      {/* Top control row: Browser Use */}
      <section className="cc-section cc-section-standalone" aria-label="Browser Use">
        <div className="cc-row">
          <div className="cc-row-copy">
            <span id="cc-browser-use-label" className="cc-row-label">Browser Use</span>
            <p id="cc-browser-use-desc" className="cc-row-desc">
              {prefs.enabled
                ? "已开启：新建或恢复聊天时，Codex 可打开页面、读取元素并执行点击、输入与滚动"
                : "让 ChatGPT 控制内置浏览器"}
            </p>
          </div>
          <div className="cc-row-control">
            <button
              id="browser-use-enabled-switch"
              type="button"
              role="switch"
              className={`cc-switch ${prefs.enabled ? "is-checked" : ""}`}
              aria-labelledby="cc-browser-use-label"
              aria-describedby="cc-browser-use-desc"
              aria-checked={prefs.enabled}
              disabled={loading || savingPref || !info || !prefsReady}
              onClick={() => void updatePreference({ enabled: !prefs.enabled })}
            />
          </div>
        </div>
      </section>

      {/* Section 1: 常规 */}
      <section className="cc-section" aria-labelledby="cc-browser-general-heading">
        <div className="cc-section-header">
          <h3 id="cc-browser-general-heading" className="cc-section-heading">常规</h3>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-action-btn"
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            >
              导入…
            </button>
          </div>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span id="cc-open-link-target-label" className="cc-row-label">网页 URL 和链接打开位置</span>
            <p id="cc-open-link-target-desc" className="cc-row-desc">在代码审查设置中管理 Codex 的 Pull Request 链接</p>
          </div>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-select-trigger"
              aria-labelledby="cc-open-link-target-label"
              aria-describedby="cc-open-link-target-desc"
              aria-haspopup="menu"
              aria-expanded={false}
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            >
              <span>默认浏览器</span>
              <ChevronDownIcon />
            </button>
          </div>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span id="cc-local-url-target-label" className="cc-row-label">本地 URL 打开位置</span>
            <p id="cc-local-url-target-desc" className="cc-row-desc">本地开发站点默认打开位置</p>
          </div>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-select-trigger"
              aria-labelledby="cc-local-url-target-label"
              aria-describedby="cc-local-url-target-desc"
              aria-haspopup="menu"
              aria-expanded={false}
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            >
              <span>默认浏览器</span>
              <ChevronDownIcon />
            </button>
          </div>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span id="cc-show-full-url-label" className="cc-row-label">显示完整网址</span>
            <p id="cc-show-full-url-desc" className="cc-row-desc">在地址栏中显示路径、查询参数和片段</p>
          </div>
          <div className="cc-row-control">
            <button
              id="browser-show-full-url-switch"
              type="button"
              role="switch"
              className={`cc-switch ${prefs.showFullUrl ? "is-checked" : ""}`}
              aria-labelledby="cc-show-full-url-label"
              aria-describedby="cc-show-full-url-desc"
              aria-checked={prefs.showFullUrl}
              disabled={loading || savingPref || !info || !prefsReady}
              onClick={() => void updatePreference({ showFullUrl: !prefs.showFullUrl })}
            />
          </div>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span id="cc-bookmarks-bar-label" className="cc-row-label">书签栏</span>
          </div>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-select-trigger"
              aria-labelledby="cc-bookmarks-bar-label"
              aria-haspopup="menu"
              aria-expanded={false}
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            >
              <span>仅在新标签页中显示</span>
              <ChevronDownIcon />
            </button>
          </div>
        </div>

        {/* REAL working row: 浏览数据 -> 清除所有浏览数据 */}
        <div className="cc-row">
          <div className="cc-row-copy">
            <span className="cc-row-label">浏览数据</span>
            <p className="cc-row-desc">清除应用内浏览器中的浏览历史记录、网站数据、缓存和下载历史记录</p>
            {notice && (
              <p role="status" data-testid="browser-clear-notice" className="cc-row-status">
                {notice}
              </p>
            )}
            {error && (
              <p role="alert" className="cc-inline-error">
                {error}
              </p>
            )}
          </div>
          <div className="cc-row-control">
            <button
              ref={clearButtonRef}
              id="browser-clear-data"
              type="button"
              className="cc-pill-btn"
              disabled={clearButtonDisabled}
              title={!loading && !info ? "内置浏览器服务暂不可用" : undefined}
              onClick={() => {
                if (!clearButtonDisabled) setConfirmClearOpen(true);
              }}
            >
              {clearing ? "清除中…" : "清除所有浏览数据"}
            </button>
          </div>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span className="cc-row-label">浏览历史</span>
            <p className="cc-row-desc">查看和管理在内置浏览器中访问过的页面</p>
          </div>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-pill-btn"
              aria-label="管理浏览历史"
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            >
              管理
            </button>
          </div>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span className="cc-row-label">书签</span>
            <p className="cc-row-desc">查看和管理已保存的页面和文件夹</p>
          </div>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-pill-btn"
              aria-label="管理书签"
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            >
              管理
            </button>
          </div>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span id="cc-annotation-screenshots-label" className="cc-row-label">批注截图</span>
            <p id="cc-annotation-screenshots-desc" className="cc-row-desc">截图可帮助 ChatGPT 更好地理解和处理评论，但会增加套餐用量</p>
          </div>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-select-trigger"
              aria-labelledby="cc-annotation-screenshots-label"
              aria-describedby="cc-annotation-screenshots-desc"
              aria-haspopup="menu"
              aria-expanded={false}
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            >
              <span>仅限拖拽选中区域</span>
              <ChevronDownIcon />
            </button>
          </div>
        </div>
      </section>

      {confirmClearOpen && (
        <dialog
          ref={confirmDialogRef}
          id="browser-clear-data-confirm-dialog"
          className="settings-confirm-dialog cc-confirm-dialog"
          aria-labelledby="browser-clear-data-confirm-title"
          aria-describedby="browser-clear-data-confirm-desc"
          onCancel={event => {
            event.preventDefault();
            if (!clearing) closeClearConfirm();
          }}
          onKeyDown={event => {
            if (event.nativeEvent?.isComposing || event.keyCode === 229) {
              if (event.key === "Escape" || event.key === "Enter") event.preventDefault();
              return;
            }
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              if (!clearing) closeClearConfirm();
            }
          }}
          onMouseDown={event => {
            if (clearing || event.target !== event.currentTarget) return;
            const rect = event.currentTarget.getBoundingClientRect?.();
            if (rect && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) {
              closeClearConfirm();
            }
          }}
        >
          <h4 id="browser-clear-data-confirm-title">清除浏览数据</h4>
          <p id="browser-clear-data-confirm-desc">
            清除应用内浏览器中的浏览历史记录、网站数据、缓存和下载历史记录，不会影响主应用登录与本地设置。
          </p>
          <div className="settings-confirm-actions">
            <button
              ref={confirmCancelRef}
              id="browser-clear-data-confirm-cancel"
              type="button"
              className="settings-confirm-cancel"
              disabled={clearing}
              onClick={closeClearConfirm}
            >
              取消
            </button>
            <button
              id="browser-clear-data-confirm-submit"
              type="button"
              className="settings-confirm-submit cc-confirm-danger"
              disabled={clearing}
              onClick={() => void handleClearData()}
            >
              {clearing ? "清除中…" : "删除数据"}
            </button>
          </div>
        </dialog>
      )}

      {/* Section 2: 自动填充和密码 */}
      <section className="cc-section" aria-labelledby="cc-browser-autofill-heading">
        <div className="cc-section-header">
          <h3 id="cc-browser-autofill-heading" className="cc-section-heading">自动填充和密码</h3>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span className="cc-row-label">密码管理器</span>
            <p className="cc-row-desc">添加、删除和编辑已保存的密码</p>
          </div>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-disclosure-btn"
              aria-label="密码管理器"
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            >
              <ChevronRightIcon />
            </button>
          </div>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span className="cc-row-label">联系信息</span>
            <p className="cc-row-desc">添加、删除和编辑已保存的地址、电话号码和电子邮箱地址</p>
          </div>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-disclosure-btn"
              aria-label="联系信息"
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            >
              <ChevronRightIcon />
            </button>
          </div>
        </div>
      </section>

      {/* Section 3: 下载 */}
      <section className="cc-section" aria-labelledby="cc-browser-downloads-heading">
        <div className="cc-section-header">
          <h3 id="cc-browser-downloads-heading" className="cc-section-heading">下载</h3>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span className="cc-row-label">位置</span>
            <p className="cc-row-desc">系统“下载”文件夹</p>
          </div>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-action-btn"
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            >
              更改
            </button>
          </div>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span id="cc-download-prompt-label" className="cc-row-label">下载前询问保存位置</span>
            <p id="cc-download-prompt-desc" className="cc-row-desc">对在内置浏览器中发起的下载显示保存对话框</p>
          </div>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              role="switch"
              className="cc-switch"
              aria-labelledby="cc-download-prompt-label"
              aria-describedby="cc-download-prompt-desc"
              aria-checked={false}
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            />
          </div>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span className="cc-row-label">下载历史记录</span>
            <p className="cc-row-desc">查看和管理从内置浏览器下载的文件</p>
          </div>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-action-btn"
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            >
              管理
            </button>
          </div>
        </div>
      </section>

      {/* Section 4: 扩展程序 */}
      <section className="cc-section" aria-labelledby="cc-browser-extensions-heading">
        <div className="cc-section-header">
          <h3 id="cc-browser-extensions-heading" className="cc-section-heading">扩展程序</h3>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span className="cc-row-label">扩展程序管理器</span>
            <p className="cc-row-desc">安装、移除和配置浏览器扩展程序</p>
          </div>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-disclosure-btn"
              aria-label="扩展程序管理器"
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            >
              <ChevronRightIcon />
            </button>
          </div>
        </div>
      </section>

      {/* Section 5: 浏览器权限 */}
      <section className="cc-section" aria-labelledby="cc-browser-permissions-heading">
        <div className="cc-section-header">
          <h3 id="cc-browser-permissions-heading" className="cc-section-heading">浏览器权限</h3>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span className="cc-row-label">网站设置</span>
            <p className="cc-row-desc">管理内置浏览器中的摄像头和麦克风权限</p>
          </div>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-disclosure-btn"
              aria-label="网站设置"
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            >
              <ChevronRightIcon />
            </button>
          </div>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span id="cc-history-approval-label" className="cc-row-label">历史记录访问审批</span>
            <p id="cc-history-approval-desc" className="cc-row-desc">选择 ChatGPT 在访问你的浏览器历史记录前是否需要请求批准</p>
          </div>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              className="cc-select-trigger"
              aria-labelledby="cc-history-approval-label"
              aria-describedby="cc-history-approval-desc"
              aria-haspopup="menu"
              aria-expanded={false}
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            >
              <span>始终询问</span>
              <ChevronDownIcon />
            </button>
          </div>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span id="cc-webmcp-label" className="cc-row-label">WebMCP</span>
            <p id="cc-webmcp-desc" className="cc-row-desc">允许 ChatGPT 发现并调用网站提供的工具（包括 WebMCP），除非你为某站点设置了其他权限</p>
          </div>
          <div className="cc-row-control">
            <button
              id="browser-webmcp-switch"
              type="button"
              role="switch"
              className={`cc-switch ${prefs.webmcpEnabled ? "is-checked" : ""}`}
              aria-labelledby="cc-webmcp-label"
              aria-describedby="cc-webmcp-desc"
              aria-checked={prefs.webmcpEnabled}
              disabled={loading || savingPref || !info || !prefsReady}
              onClick={() => void updatePreference({ webmcpEnabled: !prefs.webmcpEnabled })}
            />
          </div>
        </div>

        <div className="cc-row">
          <div className="cc-row-copy">
            <span id="cc-captcha-label" className="cc-row-label">完成验证码验证</span>
          </div>
          <div className="cc-row-control" title={BROWSER_UNAVAILABLE_TITLE}>
            <button
              type="button"
              role="switch"
              className="cc-switch"
              aria-labelledby="cc-captcha-label"
              aria-checked={false}
              disabled
              aria-disabled="true"
              title={BROWSER_UNAVAILABLE_TITLE}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
