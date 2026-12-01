import React, { useCallback, useEffect, useRef, useState } from "react";
import { tauriInvoke } from "../bridge";
import { useAppshotsSettings } from "../useAppshotsSettings";
import { AppshotsSettingsView } from "./AppshotsSettings";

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

interface ComputerUseWindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ComputerUseWindowInfo {
  hwnd: string;
  pid: number;
  creationTime: string;
  processName: string;
  processPath: string;
  appId: string;
  title: string;
  rect: ComputerUseWindowRect;
  elevated: boolean;
  authorized: boolean;
}

interface ComputerUseUiaElement {
  index: number;
  controlType: string;
  name: string;
  automationId: string;
  value: string | null;
  isPassword: boolean;
  isEnabled: boolean;
  isOffscreen: boolean;
  rect: ComputerUseWindowRect;
}

interface ComputerUseWindowState {
  window: ComputerUseWindowInfo;
  width: number;
  height: number;
  captureSource: string;
  screenshotDataUrl: string | null;
  elements: ComputerUseUiaElement[];
  truncated: boolean;
}

export function ComputerUseSettings({ onManagePlugins }: { onManagePlugins: () => void }) {
  const [info, setInfo] = useState<ComputerUseServiceInfo | null>(null);
  const [windows, setWindows] = useState<ComputerUseWindowInfo[]>([]);
  const [preview, setPreview] = useState<ComputerUseWindowState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [showAllWindows, setShowAllWindows] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const requestEpoch = useRef(0);

  const refresh = useCallback(async () => {
    const ticket = ++requestEpoch.current;
    setLoading(true);
    setError(null);
    try {
      const [nextInfo, nextWindows] = await Promise.all([
        tauriInvoke<ComputerUseServiceInfo>("computer_use_service_info"),
        tauriInvoke<ComputerUseWindowInfo[]>("computer_use_list_windows", { includeSelf: false }),
      ]);
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setInfo(nextInfo);
      setWindows(Array.isArray(nextWindows) ? nextWindows : []);
    } catch (err) {
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setError(`读取电脑操控原生引擎状态失败：${String(err)}`);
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

  const handleToggleEmergencyStop = async () => {
    if (loading || busyAction || !info) return;
    const ticket = ++requestEpoch.current;
    setBusyAction("stop");
    setError(null);
    try {
      const next = await tauriInvoke<ComputerUseServiceInfo>(
        info.emergencyStopped ? "computer_use_clear_stop" : "computer_use_emergency_stop",
      );
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setInfo(next);
      if (next.emergencyStopped) setPreview(null);
    } catch (err) {
      if (mounted.current && requestEpoch.current === ticket) setError(`切换紧急停止状态失败：${String(err)}`);
    } finally {
      if (mounted.current && requestEpoch.current === ticket) setBusyAction(null);
    }
  };

  const handleGrantApp = async (win: ComputerUseWindowInfo) => {
    if (loading || busyAction || win.elevated) return;
    const ticket = ++requestEpoch.current;
    setBusyAction(`grant:${win.appId}`);
    setError(null);
    try {
      const apps = await tauriInvoke<ComputerUseAuthorizedApp[]>("computer_use_grant_app", {
        appId: win.appId,
        processName: win.processName,
        displayName: win.processName.replace(/\.exe$/i, "") || win.processName,
      });
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setInfo(prev => (prev ? { ...prev, authorizedApps: apps } : prev));
      const allowed = new Set(apps.map(a => a.appId));
      setWindows(prev => prev.map(item => ({ ...item, authorized: !item.elevated && allowed.has(item.appId) })));
    } catch (err) {
      if (mounted.current && requestEpoch.current === ticket) setError(`授权应用失败：${String(err)}`);
    } finally {
      if (mounted.current && requestEpoch.current === ticket) setBusyAction(null);
    }
  };

  const handleRevokeApp = async (appId: string) => {
    if (loading || busyAction) return;
    const ticket = ++requestEpoch.current;
    setBusyAction(`revoke:${appId}`);
    setError(null);
    try {
      const apps = await tauriInvoke<ComputerUseAuthorizedApp[]>("computer_use_revoke_app", { appId });
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setInfo(prev => (prev ? { ...prev, authorizedApps: apps } : prev));
      const allowed = new Set(apps.map(a => a.appId));
      setWindows(prev => prev.map(item => ({ ...item, authorized: !item.elevated && allowed.has(item.appId) })));
    } catch (err) {
      if (mounted.current && requestEpoch.current === ticket) setError(`撤销授权失败：${String(err)}`);
    } finally {
      if (mounted.current && requestEpoch.current === ticket) setBusyAction(null);
    }
  };

  const handlePreviewWindow = async (win: ComputerUseWindowInfo) => {
    if (loading || busyAction || win.elevated || info?.emergencyStopped) return;
    const ticket = ++requestEpoch.current;
    setBusyAction(`preview:${win.hwnd}`);
    setError(null);
    try {
      const state = await tauriInvoke<ComputerUseWindowState>("computer_use_get_window_state", {
        window: { hwnd: win.hwnd, pid: win.pid, creationTime: win.creationTime },
        includeScreenshot: true,
        includeUia: true,
      });
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setPreview(state);
    } catch (err) {
      if (mounted.current && requestEpoch.current === ticket) setError(`读取窗口状态失败：${String(err)}`);
    } finally {
      if (mounted.current && requestEpoch.current === ticket) setBusyAction(null);
    }
  };

  const statusText = loading && !info
    ? "正在检测 Win32/UIA 原生电脑操控引擎…"
    : !info
      ? "尚未连接电脑操控原生服务，无法读取可操控应用及授权状态。"
      : info.emergencyStopped
        ? `引擎已紧急停止（${info.engine} · 协议 v${info.protocolVersion}），全部自动化读写操作均已阻断。`
        : `原生引擎已就绪（${info.engine} · 协议 v${info.protocolVersion} · 当前权限 ${info.callerIntegrity}），已授权 ${info.authorizedApps.length} 个应用。`;

  return (
    <div className="settings-scroll-container settings-general-content" data-testid="computer-use-settings">
      <div className="card-section">
        <h3>原生引擎与安全控制</h3>
        <div className="settings-row">
          <div>
            <strong>Win32 / UIA 桌面操控引擎</strong>
            <p id="computer-use-status" role="status" className="card-subtitle-desc">{statusText}</p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0, flexWrap: "wrap" }}>
            <button
              id="computer-use-refresh-windows"
              type="button"
              className="secondary-btn-sm"
              disabled={loading || busyAction !== null}
              onClick={() => void refresh()}
            >
              {loading ? "刷新中…" : "刷新窗口"}
            </button>
            {info && (
              <button
                id="computer-use-emergency-stop"
                type="button"
                className="secondary-btn-sm"
                disabled={loading || busyAction !== null}
                onClick={() => void handleToggleEmergencyStop()}
                style={info.emergencyStopped ? undefined : { color: "var(--accent-red, #ef4444)" }}
              >
                {info.emergencyStopped ? "恢复操控" : "紧急停止"}
              </button>
            )}
            <button
              id="computer-use-manage-plugins"
              type="button"
              className="secondary-btn-sm"
              onClick={onManagePlugins}
            >
              管理插件
            </button>
          </div>
        </div>
        {error && (
          <div role="alert" className="error-banner" style={{ marginTop: 12 }}>
            <span>{error}</span>
          </div>
        )}
      </div>

      <div className="card-section" id="computer-use-allowlist">
        <h3>已授权应用白名单</h3>
        {!info || info.authorizedApps.length === 0 ? (
          <p className="card-subtitle-desc">
            默认拒绝所有写操作（点击 / 按键 / 键入）。请在下方窗口列表中手动批准需要操控的普通权限应用；提权或高完整性窗口始终被拦截（WINDOWS_ELEVATED_TARGET_BLOCKED）。
          </p>
        ) : (
          info.authorizedApps.map(app => (
            <div
              key={app.appId}
              className="settings-row"
              data-testid="computer-use-allowlist-row"
              data-app-id={app.appId}
            >
              <div>
                <strong>{app.displayName}</strong>
                <p className="card-subtitle-desc">{app.processName} · {app.appId}</p>
              </div>
              <button
                type="button"
                className="secondary-btn-sm"
                data-testid="computer-use-revoke-app"
                disabled={loading || busyAction !== null}
                onClick={() => void handleRevokeApp(app.appId)}
              >
                撤销
              </button>
            </div>
          ))
        )}
      </div>

      <div className="card-section" id="computer-use-window-list">
        <h3>当前可见窗口实时探测（{windows.length}）</h3>
        {windows.length === 0 ? (
          <p className="card-subtitle-desc">当前未检测到其他可枚举的可见桌面窗口，可点击上方「刷新窗口」重新扫描。</p>
        ) : (
          <>
            {(showAllWindows ? windows : windows.slice(0, 20)).map(win => (
              <div
                key={`${win.hwnd}:${win.pid}:${win.creationTime}`}
                className="settings-row"
                data-testid="computer-use-window-row"
                data-hwnd={String(win.hwnd)}
                data-elevated={String(win.elevated)}
              >
                <div>
                  <strong>{win.title}</strong>
                  <p className="card-subtitle-desc">
                    {win.processName} · {win.rect.width}×{win.rect.height}
                    {win.elevated ? " · 提权窗口（已拦截输入）" : win.authorized ? " · 已授权" : " · 未授权"}
                  </p>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="secondary-btn-sm"
                    data-testid="computer-use-preview-window"
                    disabled={loading || win.elevated || info?.emergencyStopped || busyAction !== null}
                    title={win.elevated ? "WINDOWS_ELEVATED_TARGET_BLOCKED：提权窗口已拒绝访问" : "捕获截图与 UIA 控件树预览"}
                    onClick={() => void handlePreviewWindow(win)}
                  >
                    {busyAction === `preview:${win.hwnd}` ? "读取中…" : "预览"}
                  </button>
                  <button
                    type="button"
                    className="secondary-btn-sm"
                    data-testid="computer-use-toggle-auth"
                    disabled={loading || win.elevated || busyAction !== null}
                    title={win.elevated ? "提权窗口不可授权" : win.authorized ? "从白名单撤销" : "批准此应用执行操控"}
                    onClick={() => void (win.authorized ? handleRevokeApp(win.appId) : handleGrantApp(win))}
                  >
                    {win.elevated ? "已拦截" : win.authorized ? "撤销" : "授权"}
                  </button>
                </div>
              </div>
            ))}
            {windows.length > 20 && (
              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="secondary-btn-sm"
                  data-testid="computer-use-toggle-all-windows"
                  onClick={() => setShowAllWindows(prev => !prev)}
                >
                  {showAllWindows ? "收起窗口列表" : `显示全部 (${windows.length})`}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {preview && (
        <div className="card-section" id="computer-use-preview" data-testid="computer-use-preview">
          <h3>
            <span>窗口状态预览：{preview.window.title}</span>
            <button
              type="button"
              className="secondary-btn-sm"
              onClick={() => setPreview(null)}
            >
              关闭预览
            </button>
          </h3>
          <p className="card-subtitle-desc">
            通道：{preview.captureSource} · 分辨率：{preview.width}×{preview.height} · UIA 控件：{preview.elements.length}
            {preview.truncated ? "（已截断）" : ""}
          </p>
          {preview.screenshotDataUrl && (
            <img
              data-testid="computer-use-preview-image"
              src={preview.screenshotDataUrl}
              alt={preview.window.title}
              style={{
                marginTop: 12,
                maxWidth: "100%",
                maxHeight: 260,
                objectFit: "contain",
                borderRadius: 8,
                border: "1px solid var(--settings-divider, var(--border-subtle))",
              }}
            />
          )}
          {preview.elements.length > 0 && (
            <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 6 }}>
              {preview.elements.slice(0, 12).map(el => (
                <div
                  key={el.index}
                  style={{
                    fontSize: 12,
                    color: "var(--settings-subtitle-color, var(--text-secondary))",
                    borderBottom: "1px solid var(--settings-divider, var(--border-subtle))",
                    paddingBottom: 6,
                  }}
                >
                  #{el.index} [{el.controlType}] {el.name || el.automationId || "(无名称)"}
                  {el.value !== null ? ` = ${el.isPassword ? "[REDACTED]" : el.value}` : ""}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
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

export function BrowserUseSettings() {
  const [info, setInfo] = useState<BrowserServiceInfo | null>(null);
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
      const next = await tauriInvoke<BrowserServiceInfo>("browser_service_info");
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setInfo(next);
    } catch (err) {
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setError(`读取内置浏览器引擎状态失败：${String(err)}`);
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
      const res = await tauriInvoke<BrowserClearDataResult>("browser_clear_data");
      if (!mounted.current || requestEpoch.current !== ticket) return;
      setConfirmClearOpen(false);
      setNotice(`已清除内置浏览器隔离资料数据（${res.method}），不影响主应用登录与本地设置。`);
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => clearButtonRef.current?.focus?.());
      }
      void refresh();
    } catch (err) {
      if (mounted.current && requestEpoch.current === ticket) {
        setConfirmClearOpen(false);
        setError(`清除内置浏览数据失败：${String(err)}`);
      }
    } finally {
      if (mounted.current) setClearing(false);
    }
  };

  const statusText = loading && !info
    ? "正在检测内置 WebView2 浏览器引擎…"
    : !info
      ? "尚未连接内置浏览器宿主服务，工作台标签将回退至受限 iframe 预览。"
      : `引擎已就绪（${info.engine} · 独立资料隔离 · 当前已打开 ${info.openTabCount} 个标签页）。仅放行 http/https/about:blank，第三方页面零 Tauri IPC 权限。`;

  return (
    <div className="settings-scroll-container settings-general-content" data-testid="browser-use-settings">
      <div className="card-section">
        <h3>内置 WebView2 浏览器</h3>
        <div className="settings-row">
          <div>
            <strong>隔离浏览器运行时</strong>
            <p id="browser-profile-status" role="status" className="card-subtitle-desc">{statusText}</p>
            {info && (
              <p className="card-subtitle-desc" data-testid="browser-profile-dir">
                资料目录：{info.profileDir}
              </p>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0, flexWrap: "wrap" }}>
            <button
              id="browser-refresh-info"
              type="button"
              className="secondary-btn-sm"
              disabled={loading || clearing}
              onClick={() => void refresh()}
            >
              {loading ? "刷新中…" : "刷新状态"}
            </button>
            <button
              ref={clearButtonRef}
              id="browser-clear-data"
              type="button"
              className="secondary-btn-sm"
              disabled={loading || clearing || !info}
              onClick={() => {
                if (!loading && !clearing && info) setConfirmClearOpen(true);
              }}
            >
              {clearing ? "清除中…" : "清除浏览数据"}
            </button>
          </div>
        </div>
        {confirmClearOpen && (
          <dialog
            ref={confirmDialogRef}
            id="browser-clear-data-confirm-dialog"
            className="settings-confirm-dialog"
            aria-labelledby="browser-clear-data-confirm-title"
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
            <h4 id="browser-clear-data-confirm-title">确定要清除内置浏览器数据吗？</h4>
            <p className="card-subtitle-desc">
              此操作将清空独立 WebView2 浏览器资料目录中的 Cookie、登录会话、浏览历史与缓存，不会影响主应用登录与本地设置。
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
                className="settings-confirm-submit"
                disabled={clearing}
                onClick={() => void handleClearData()}
              >
                {clearing ? "清除中…" : "确认清除"}
              </button>
            </div>
          </dialog>
        )}
        {notice && (
          <p role="status" data-testid="browser-clear-notice" className="card-subtitle-desc" style={{ marginTop: 10 }}>
            {notice}
          </p>
        )}
        {error && (
          <div role="alert" className="error-banner" style={{ marginTop: 12 }}>
            <span>{error}</span>
          </div>
        )}
      </div>

      <div className="card-section">
        <h3>安全隔离与能力边界</h3>
        <p className="card-subtitle-desc">
          在右侧工作台「新标签页」地址栏输入网址即可打开原生 WebView2 浏览器标签（支持突破 iframe 限制、历史前进/后退与脱敏快照）。
        </p>
        <p className="card-subtitle-desc" style={{ marginTop: 6 }}>
          独立 profile 与主应用完全隔离；模型自主操控外部站点仍需显式工具授权，当前不开放不安全的本地 CDP 端口开关。
        </p>
      </div>
    </div>
  );
}
