import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Info,
  Laptop,
  Monitor,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  RotateCw,
  Smartphone,
  Sun,
  Trash2,
  Wifi,
} from "lucide-react";
import {
  MIN_REQUIRED_REMOTE_CODEX_VERSION,
  REMOTE_CONTROL_STATUS_CHANGED_EVENT,
  addDiscoveredSshAliases,
  createEmptySshDraft,
  disableRemoteControl,
  discoverSshAliases,
  enableRemoteControl,
  formatRemoteControlErrorMessage,
  getConnectionsTabLabel,
  getRemoteHostColorHex,
  getVisibleConnectionsTabs,
  listRemoteConnections,
  listRemoteControlClients,
  readRemoteControlPairingStatus,
  readRemoteControlStatus,
  refreshRemoteConnections,
  resolveActiveConnectionsTab,
  restartRemoteConnection,
  revokeRemoteControlClient,
  saveSshConnections,
  setRemoteConnectionAutoConnect,
  setRemoteConnectionColor,
  setRemoteControlKeepAwake,
  sshConnectionToDraft,
  sshConnectionToManagedInput,
  sshDraftToManagedInput,
  startRemoteControlPairing,
  type ConnectionsTabId,
  type RemoteConnectionError,
  type RemoteConnectionsSettingsProps,
  type RemoteConnectionsSnapshot,
  type RemoteControlClient,
  type RemoteControlPairingStartResult,
  type RemoteControlStatus,
  type SshConnectionItem,
  type SshFormDraft,
  type WslConnectionItem,
} from "../remoteConnections";
import {
  ConnectionDetailsDialog,
  RemoteControlPairingDialog,
  SshConnectionEditorDialog,
  SshDiscoveryDialog,
} from "./RemoteConnectionDialogs";
import "./RemoteConnectionsSettings.css";

// ── Official 26.1120 (`178725#GrdY`) Empty-State Vector Illustrations ────────

function SshEmptyIllustration() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="66"
      height="24"
      fill="currentColor"
      viewBox="0 0 66 24"
      className="rc-empty-illustration"
      aria-hidden="true"
    >
      <path
        d="M29.323 10.672a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm3.965 0a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm3.965 0a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z"
        opacity="0.4"
      />
      <path d="M23.576 16.715H5.009v.805c0 .45.365.814.815.814H22.76c.45 0 .814-.365.815-.814v-.805Zm2 .805a2.815 2.815 0 0 1-2.815 2.814H5.824a2.815 2.815 0 0 1-2.815-2.814v-1.2c0-.887.719-1.605 1.605-1.605H23.97c.886 0 1.606.718 1.606 1.604v1.2Z" />
      <path d="M22.293 15.715v-9.5a1 1 0 0 0-1-1h-14a1 1 0 0 0-1 1v9.5a1 1 0 1 1-2 0v-9.5a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v9.5a1 1 0 1 1-2 0Zm26.148-7.341a1.22 1.22 0 1 1-2.44 0 1.22 1.22 0 0 1 2.44 0Zm0 7.25a1.22 1.22 0 1 1-2.44 0 1.22 1.22 0 0 1 2.44 0Z" />
      <path d="M61.036 6.75c0-.524-.446-1-1.063-1H45.02c-.616 0-1.062.476-1.062 1V11h17.078V6.75Zm2 6.25H41.958V6.75c0-1.686 1.4-3 3.062-3h14.953c1.663 0 3.063 1.314 3.063 3V13Z" />
      <path d="M61.036 13H43.958v4.25c0 .523.446 1 1.062 1h14.953c.617 0 1.063-.477 1.063-1V13Zm2 4.25c0 1.685-1.4 3-3.063 3H45.02c-1.662 0-3.062-1.315-3.062-3V11h21.078v6.25Z" />
    </svg>
  );
}

function ControlThisPcIllustration() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="61"
      height="23"
      fill="currentColor"
      viewBox="0 0 61 23"
      className="rc-empty-illustration"
      aria-hidden="true"
    >
      <path d="M15.01 5.012a1 1 0 0 0-1-1h-8a1 1 0 0 0-1 1v13.5a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-13.5Zm40.8 11.706H37.245v.803c0 .45.364.815.814.815h16.937c.45 0 .815-.365.815-.814v-.804Zm-43.802-.456a1 1 0 1 1 0 2h-4a1 1 0 1 1 0-2h4Zm42.52-10.044a1 1 0 0 0-1-1h-14a1 1 0 0 0-1 1v8.5h16v-8.5Zm2 8.531c.732.15 1.283.797 1.283 1.573v1.2a2.815 2.815 0 0 1-2.815 2.814H38.059a2.814 2.814 0 0 1-2.814-2.814v-1.2c0-.776.55-1.424 1.283-1.573V6.218a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v8.531Zm-39.519 3.763a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3v-13.5a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v13.5Z" />
      <path
        d="M22.26 10.672a1.25 1.25 0 1 1-.001 2.5 1.25 1.25 0 0 1 0-2.5Zm3.965 0a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm3.965 0a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z"
        opacity="0.4"
      />
    </svg>
  );
}

function ControlOtherDevicesIllustration() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="77"
      height="23"
      fill="currentColor"
      viewBox="0 0 77 23"
      className="rc-empty-illustration"
      aria-hidden="true"
    >
      <path
        d="M30.286 10.672a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm3.966 0a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm3.965 0a1.25 1.25 0 1 1-.001 2.5 1.25 1.25 0 0 1 0-2.5Z"
        opacity="0.4"
      />
      <path d="M24.54 16.716H5.972v.804c0 .45.364.815.814.815h16.938c.45 0 .814-.365.814-.815v-.804Zm2 .804a2.815 2.815 0 0 1-2.815 2.815H6.787a2.815 2.815 0 0 1-2.814-2.815v-1.2c0-.886.718-1.604 1.604-1.604h19.357c.886 0 1.605.718 1.605 1.604v1.2Z" />
      <path d="M23.256 15.716v-9.5a1 1 0 0 0-1-1h-14a1 1 0 0 0-1 1v9.5a1 1 0 1 1-2 0v-9.5a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v9.5a1 1 0 0 1-2 0ZM71.027 14.5V6a1 1 0 0 0-1-1h-16a1 1 0 1 1 0-2h16a3 3 0 0 1 3 3v8.5a3 3 0 0 1-3 3h-5.98a1 1 0 0 1 0-2h5.98a1 1 0 0 0 1-1Z" />
      <path d="M67.527 19.5a1.5 1.5 0 0 1-1.5 1.5h-1.98a1 1 0 1 1 0-2h1.48v-2.5a1 1 0 0 1 2 0v3Zm-8.563-1.01h-15v.491a.5.5 0 0 0 .5.5h14a.5.5 0 0 0 .5-.5v-.491Zm2 .491a2.5 2.5 0 0 1-2.5 2.5h-14a2.5 2.5 0 0 1-2.5-2.5v-.991a1.5 1.5 0 0 1 1.5-1.5h16a1.5 1.5 0 0 1 1.5 1.5v.991Z" />
      <path d="M57.903 17.49V9.984a1 1 0 0 0-1-1H46.024a1 1 0 0 0-1 1v7.506a1 1 0 0 1-2 0V9.984a3 3 0 0 1 3-3h10.88a3 3 0 0 1 3 3v7.506a1 1 0 0 1-2 0Z" />
    </svg>
  );
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function readIsDarkTheme(): boolean {
  if (typeof document === "undefined" || !document.documentElement?.getAttribute) {
    return true;
  }
  return document.documentElement.getAttribute("data-theme") !== "light";
}

function formatErrorReason(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  if (typeof error === "string" && error.trim()) return error.trim();
  return fallback;
}

function formatClientLastSeen(timestamp?: number | null): string | null {
  if (timestamp == null) return null;
  const millis = timestamp < 1e12 ? timestamp * 1000 : timestamp;
  const date = new Date(millis);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isAuthRelatedError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("token_invalidated") ||
    lower.includes("unauthorized") ||
    lower.includes("auth") ||
    lower.includes("login") ||
    lower.includes("sign in") ||
    lower.includes("登录")
  );
}

async function copyTextToClipboard(value: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return true;
  }
  return false;
}

interface StatusPresentation {
  label: string;
  tone: "default" | "success" | "warning" | "danger";
  inlineNotice?: string;
  tooltipLabel?: string;
  tooltipContent?: string;
  inlineAction?: {
    label: string;
    intent: "restart" | "reconnect";
  };
}

function buildConnectionStatusPresentation(
  connection: SshConnectionItem | WslConnectionItem
): StatusPresentation {
  const isWsl = connection.source === "wsl";
  const { state, appServerVersion, installedCodexVersion, error } = connection.runtime;

  if (state === "connecting") {
    return { label: "正在连接", tone: "default" };
  }
  if (state === "restarting") {
    return { label: "正在重启", tone: "default" };
  }
  if (state === "disconnected") {
    return { label: "已断开连接", tone: "default" };
  }
  if (state === "connected") {
    if (
      installedCodexVersion &&
      appServerVersion &&
      installedCodexVersion !== appServerVersion
    ) {
      return {
        label: "需要重新启动",
        tone: "warning",
        inlineNotice: "重启以更新你的 CLI 版本",
        tooltipLabel: "更新详情",
        tooltipContent: `有可用更新：${installedCodexVersion}。当前运行版本：${appServerVersion}`,
        inlineAction: { label: "立即重启", intent: "restart" },
      };
    }
    return { label: "已连接", tone: "success" };
  }

  return buildErrorPresentation(error, isWsl);
}

function buildErrorPresentation(
  error: RemoteConnectionError | null,
  isWsl: boolean
): StatusPresentation {
  if (!error) {
    return {
      label: isWsl ? "WSL 连接失败" : "SSH 连接失败",
      tone: "danger",
      inlineAction: { label: "重新连接", intent: "reconnect" },
    };
  }

  switch (error.code) {
    case "remote-codex-not-found":
      return {
        label: "未安装 Codex CLI",
        tone: "warning",
        tooltipLabel: "错误详情",
        tooltipContent: error.message || undefined,
      };
    case "update-required": {
      const minRequired = error.minRequiredVersion || MIN_REQUIRED_REMOTE_CODEX_VERSION;
      const current = error.currentVersion || "未知";
      return {
        label: "需要更新",
        tone: "warning",
        inlineNotice: "更新 CLI 版本",
        tooltipLabel: "更新详情",
        tooltipContent: isWsl
          ? `打开你的 WSL 发行版，并将 Codex CLI 更新到 ${minRequired} 或更高版本。当前已安装：${current}`
          : `最低要求版本：${minRequired}。当前安装版本：${current}`,
      };
    }
    case "restart-required": {
      const installed = error.installedVersion || "最新版本";
      const current = error.currentVersion || "未知";
      return {
        label: "需要重新启动",
        tone: "warning",
        inlineNotice: "重启以更新你的 CLI 版本",
        tooltipLabel: "更新详情",
        tooltipContent: `有可用更新：${installed}。当前运行版本：${current}`,
        inlineAction: { label: "立即重启", intent: "restart" },
      };
    }
    case "login-required":
      return {
        label: "需要登录",
        tone: "warning",
        tooltipLabel: "错误详情",
        tooltipContent: error.message || undefined,
      };
    case "ssh-unreachable":
    case "wsl-unavailable":
    case "connection-failed":
    default: {
      const headline = isWsl ? "WSL 连接失败" : "SSH 连接失败";
      return {
        label: headline,
        tone: "danger",
        tooltipLabel: "错误详情",
        tooltipContent: error.message?.trim() || undefined,
        inlineAction: { label: "重新连接", intent: "reconnect" },
      };
    }
  }
}

// ── Shared Row Component (SSH & WSL) ─────────────────────────────────────────

interface ConnectionRowProps {
  connection: SshConnectionItem | WslConnectionItem;
  busy: boolean;
  isDarkTheme: boolean;
  menuOpen: boolean;
  tooltipOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onToggleTooltip: () => void;
  onToggleConnect: (next: boolean) => void;
  onRestart: (intent: "restart" | "reconnect") => void;
  onShowDetails: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

function ConnectionRow({
  connection,
  busy,
  isDarkTheme,
  menuOpen,
  tooltipOpen,
  onToggleMenu,
  onCloseMenu,
  onToggleTooltip,
  onToggleConnect,
  onRestart,
  onShowDetails,
  onEdit,
  onDelete,
}: ConnectionRowProps) {
  const isWsl = connection.source === "wsl";
  const status = buildConnectionStatusPresentation(connection);
  const dotHex = getRemoteHostColorHex(connection.color, isDarkTheme);
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);
  const canRestart =
    connection.autoConnect ||
    connection.runtime.state === "connected" ||
    connection.runtime.state === "error";

  return (
    <div
      className="rc-list-row"
      data-testid={`connection-row-${connection.hostId}`}
      data-connection-source={connection.source}
    >
      <div className="rc-row-main">
        <span
          className="rc-color-dot rc-row-color-dot"
          style={{ backgroundColor: dotHex }}
          aria-hidden="true"
        />
        <div className="rc-row-copy">
          <div className="rc-row-title">{connection.displayName}</div>
          <div className="rc-row-subtitle">
            <span className={`rc-status-text rc-status-${status.tone}`}>
              {status.label}
            </span>
            {status.inlineNotice ? (
              <>
                <span className="rc-subtitle-sep" aria-hidden="true">
                  ·
                </span>
                <span className="rc-inline-notice">{status.inlineNotice}</span>
              </>
            ) : null}
            {status.tooltipContent && status.tooltipLabel ? (
              <span className="rc-tooltip-anchor">
                <button
                  type="button"
                  className="rc-inline-info-btn"
                  aria-label={status.tooltipLabel}
                  aria-expanded={tooltipOpen}
                  title={status.tooltipContent}
                  onClick={onToggleTooltip}
                >
                  <Info size={13} aria-hidden="true" />
                </button>
                {tooltipOpen ? (
                  <span className="rc-inline-tooltip" role="tooltip">
                    {status.tooltipContent}
                  </span>
                ) : null}
              </span>
            ) : null}
            {status.inlineAction ? (
              <>
                <span className="rc-subtitle-sep" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  className="rc-inline-link-btn"
                  disabled={busy}
                  onClick={() => onRestart(status.inlineAction!.intent)}
                >
                  {status.inlineAction.label}
                </button>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <div className="rc-row-controls">
        <div className="rc-menu-anchor">
          <button
            ref={menuBtnRef}
            type="button"
            className="rc-icon-btn"
            aria-label={`${connection.displayName} 操作`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            disabled={busy}
            onClick={onToggleMenu}
          >
            <MoreHorizontal size={15} aria-hidden="true" />
          </button>
          {menuOpen ? (
            <div
              className="rc-action-menu"
              role="menu"
              aria-label={`${connection.displayName} 操作菜单`}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  onCloseMenu();
                  menuBtnRef.current?.focus?.();
                }
              }}
            >
              <button
                type="button"
                role="menuitem"
                className="rc-action-menu-item"
                onClick={() => {
                  onCloseMenu();
                  onShowDetails();
                }}
              >
                <Info size={14} aria-hidden="true" />
                <span>详情</span>
              </button>
              {!isWsl && onEdit ? (
                <button
                  type="button"
                  role="menuitem"
                  className="rc-action-menu-item"
                  onClick={() => {
                    onCloseMenu();
                    onEdit();
                  }}
                >
                  <Pencil size={14} aria-hidden="true" />
                  <span>编辑连接</span>
                </button>
              ) : null}
              {canRestart ? (
                <button
                  type="button"
                  role="menuitem"
                  className="rc-action-menu-item"
                  onClick={() => {
                    onCloseMenu();
                    onRestart("restart");
                  }}
                >
                  <RotateCw size={14} aria-hidden="true" />
                  <span>重启连接</span>
                </button>
              ) : null}
              {!isWsl && onDelete ? (
                <button
                  type="button"
                  role="menuitem"
                  className="rc-action-menu-item is-danger"
                  onClick={() => {
                    onCloseMenu();
                    onDelete();
                  }}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>删除</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <button
          type="button"
          role="switch"
          className="rc-switch"
          aria-checked={connection.autoConnect}
          aria-label={`连接 ${connection.displayName}`}
          disabled={busy}
          onClick={() => onToggleConnect(!connection.autoConnect)}
        >
          <span className="rc-switch-thumb" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

// ── Main RemoteConnectionsSettings Component ─────────────────────────────────

export function RemoteConnectionsSettings({
  connectionIdentity,
  accountIdentity,
  connected,
  initialTab = null,
  onNotify,
}: RemoteConnectionsSettingsProps) {
  const [isDarkTheme, setIsDarkTheme] = useState<boolean>(() => readIsDarkTheme());

  // Host connections snapshot (SSH + WSL + keep-awake)
  const [snapshot, setSnapshot] = useState<RemoteConnectionsSnapshot | null>(null);
  const [snapshotLoading, setSnapshotLoading] = useState<boolean>(true);
  const [snapshotRefreshing, setSnapshotRefreshing] = useState<boolean>(false);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);
  const [pendingHostIds, setPendingHostIds] = useState<Record<string, boolean>>({});
  const [openMenuHostId, setOpenMenuHostId] = useState<string | null>(null);
  const [openTooltipHostId, setOpenTooltipHostId] = useState<string | null>(null);

  // Active tab state
  const [selectedTab, setSelectedTab] = useState<ConnectionsTabId | null>(initialTab ?? null);

  // SSH dialogs state
  const [discoveryOpen, setDiscoveryOpen] = useState(false);
  const [discoveredAliases, setDiscoveredAliases] = useState<string[]>([]);
  const [selectedAliases, setSelectedAliases] = useState<string[]>([]);
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoverySaving, setDiscoverySaving] = useState(false);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);

  const [editorState, setEditorState] = useState<{
    open: boolean;
    mode: "add" | "edit";
    draft: SshFormDraft;
    editingHostId: string | null;
    initialColor: string | null;
  }>(() => ({
    open: false,
    mode: "add",
    draft: createEmptySshDraft(),
    editingHostId: null,
    initialColor: null,
  }));
  const [editorSaving, setEditorSaving] = useState(false);

  const [detailsHostId, setDetailsHostId] = useState<string | null>(null);

  // Control this PC (`remoteControl/*`) state
  const [rcStatus, setRcStatus] = useState<RemoteControlStatus | null>(null);
  const [rcStatusLoading, setRcStatusLoading] = useState<boolean>(false);
  const [rcStatusError, setRcStatusError] = useState<string | null>(null);
  const [rcTogglePending, setRcTogglePending] = useState<boolean>(false);
  const [rcActionError, setRcActionError] = useState<string | null>(null);

  const [rcClients, setRcClients] = useState<RemoteControlClient[]>([]);
  const [rcClientsLoading, setRcClientsLoading] = useState<boolean>(false);
  const [rcClientsError, setRcClientsError] = useState<string | null>(null);
  const [revokingClientId, setRevokingClientId] = useState<string | null>(null);

  // Pairing modal state
  const [pairingOpen, setPairingOpen] = useState(false);
  const [pairingStarting, setPairingStarting] = useState(false);
  const [pairingData, setPairingData] = useState<RemoteControlPairingStartResult | null>(null);
  const [pairingClaimed, setPairingClaimed] = useState(false);
  const [pairingError, setPairingError] = useState<string | null>(null);

  // Keep awake state (optimistic with rollback)
  const [keepAwake, setKeepAwake] = useState<boolean>(false);
  const [keepAwakePending, setKeepAwakePending] = useState<boolean>(false);
  const [keepAwakeError, setKeepAwakeError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const busyMutationRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    busyMutationRef.current =
      editorSaving || discoverySaving || rcTogglePending || keepAwakePending || pairingOpen;
  }, [editorSaving, discoverySaving, rcTogglePending, keepAwakePending, pairingOpen]);

  // Sync theme attribute observer for color swatches
  useEffect(() => {
    setIsDarkTheme(readIsDarkTheme());
    if (
      typeof document === "undefined" ||
      typeof MutationObserver === "undefined" ||
      !document.documentElement
    ) {
      return;
    }
    const observer = new MutationObserver(() => {
      setIsDarkTheme(readIsDarkTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  // Close row dropdown menu on outside click
  useEffect(() => {
    if (!openMenuHostId || typeof document === "undefined") return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.(".rc-menu-anchor")) return;
      setOpenMenuHostId(null);
    };
    document.addEventListener?.("mousedown", handlePointerDown);
    return () => document.removeEventListener?.("mousedown", handlePointerDown);
  }, [openMenuHostId]);

  useEffect(() => {
    if (initialTab !== undefined) {
      setSelectedTab(initialTab);
    }
  }, [initialTab]);

  // Load host connections snapshot
  const loadHostConnections = useCallback(async (mode: "initial" | "refresh" | "silent") => {
    if (mode === "initial") {
      setSnapshotLoading(true);
      setSnapshotError(null);
    } else if (mode === "refresh") {
      setSnapshotRefreshing(true);
    }
    try {
      const next =
        mode === "refresh" ? await refreshRemoteConnections() : await listRemoteConnections();
      if (!mountedRef.current) return;
      setSnapshot(next);
      setKeepAwake(Boolean(next.keepRemoteControlAwakeWhilePluggedIn));
      setSnapshotError(null);
      if (mode === "refresh") {
        onNotify?.("远程连接已刷新", "success");
      }
    } catch (error) {
      if (!mountedRef.current) return;
      const reason = formatErrorReason(error, "无法加载远程连接");
      if (mode === "initial") {
        setSnapshotError(reason);
      } else if (mode === "refresh") {
        onNotify?.("无法刷新远程连接", "error");
      }
    } finally {
      if (!mountedRef.current) return;
      if (mode === "initial") setSnapshotLoading(false);
      if (mode === "refresh") setSnapshotRefreshing(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadHostConnections("initial");
  }, [connectionIdentity, loadHostConnections]);

  // Load Remote Control clients
  const loadClients = useCallback(async (environmentId: string) => {
    setRcClientsLoading(true);
    setRcClientsError(null);
    try {
      const result = await listRemoteControlClients({ environmentId });
      if (!mountedRef.current) return;
      setRcClients(Array.isArray(result?.data) ? result.data : []);
    } catch (error) {
      if (!mountedRef.current) return;
      setRcClientsError(formatRemoteControlErrorMessage(error, "无法加载设备列表"));
    } finally {
      if (mountedRef.current) {
        setRcClientsLoading(false);
      }
    }
  }, []);

  // Load Remote Control status
  const loadRemoteControl = useCallback(
    async (silent = false) => {
      if (!connected) {
        setRcStatus(null);
        setRcClients([]);
        setRcStatusLoading(false);
        setRcStatusError(null);
        return;
      }
      if (!silent) {
        setRcStatusLoading(true);
        setRcStatusError(null);
      }
      try {
        const status = await readRemoteControlStatus();
        if (!mountedRef.current) return;
        setRcStatus(status);
        setRcStatusError(null);
        if (status?.environmentId && status.status !== "disabled") {
          void loadClients(status.environmentId);
        } else {
          setRcClients([]);
          setRcClientsError(null);
        }
      } catch (error) {
        if (!mountedRef.current) return;
        if (!silent) {
          setRcStatusError(formatRemoteControlErrorMessage(error, "无法加载设备列表"));
        }
      } finally {
        if (mountedRef.current && !silent) {
          setRcStatusLoading(false);
        }
      }
    },
    [connected, loadClients]
  );

  useEffect(() => {
    void loadRemoteControl(false);
  }, [connectionIdentity, accountIdentity, connected, loadRemoteControl]);

  // Listen to live `remoteControl/status/changed` window events dispatched by App.tsx
  useEffect(() => {
    if (typeof window === "undefined" || !window.addEventListener) return;
    const handleStatusChanged = (event: Event) => {
      const detail = (event as CustomEvent<RemoteControlStatus | null>).detail;
      if (!detail || typeof detail !== "object" || typeof detail.status !== "string") return;
      setRcStatus(detail);
      setRcStatusError(null);
      setRcActionError(null);
      if (detail.environmentId && detail.status !== "disabled") {
        void loadClients(detail.environmentId);
      } else if (detail.status === "disabled") {
        setRcClients([]);
        setRcClientsError(null);
      }
    };
    window.addEventListener(REMOTE_CONTROL_STATUS_CHANGED_EVENT, handleStatusChanged);
    return () => {
      window.removeEventListener(REMOTE_CONTROL_STATUS_CHANGED_EVENT, handleStatusChanged);
    };
  }, [loadClients]);

  // 15-second silent refresh while mounted (official `178725#t8`)
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.setInterval !== "function") return;
    const timer = window.setInterval(() => {
      if (busyMutationRef.current) return;
      void loadHostConnections("silent");
      if (connected) {
        void loadRemoteControl(true);
      }
    }, 15_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [connected, loadHostConnections, loadRemoteControl]);

  // Poll pairing status while pairing modal is active
  useEffect(() => {
    if (!pairingOpen || !pairingData || pairingClaimed || pairingError) return;
    if (typeof window === "undefined" || typeof window.setInterval !== "function") return;

    let cancelled = false;
    const expiresAtMs =
      pairingData.expiresAt < 1e12 ? pairingData.expiresAt * 1000 : pairingData.expiresAt;

    const poll = async () => {
      if (cancelled) return;
      if (Date.now() > expiresAtMs) {
        setPairingError("配对码已过期，请重新生成配对码。");
        return;
      }
      try {
        const result = await readRemoteControlPairingStatus({
          pairingCode: pairingData.pairingCode,
          manualPairingCode: pairingData.manualPairingCode ?? null,
        });
        if (cancelled || !mountedRef.current) return;
        if (result?.claimed) {
          setPairingClaimed(true);
          const envId = rcStatus?.environmentId || pairingData.environmentId;
          if (envId) {
            void loadClients(envId);
          }
          void loadRemoteControl(true);
        }
      } catch (error) {
        if (cancelled || !mountedRef.current) return;
        setPairingError(formatRemoteControlErrorMessage(error, "无法检查配对状态"));
      }
    };

    const intervalId = window.setInterval(() => {
      void poll();
    }, 3000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [
    pairingOpen,
    pairingData,
    pairingClaimed,
    pairingError,
    rcStatus?.environmentId,
    loadClients,
    loadRemoteControl,
  ]);

  const platform = snapshot?.platform ?? "windows";
  const sshConnections = snapshot?.ssh ?? [];
  const wslConnections = snapshot?.wsl ?? [];

  const visibleTabs = useMemo(
    () =>
      getVisibleConnectionsTabs({
        showControlThisMac: true,
        showControlOtherDevices: true,
        hasWsl: wslConnections.length > 0,
        platform,
      }),
    [wslConnections.length, platform]
  );

  const activeTab = useMemo(
    () =>
      resolveActiveConnectionsTab({
        selectedTab,
        visibleTabs,
        isWslLoading: snapshotLoading,
      }),
    [selectedTab, visibleTabs, snapshotLoading]
  );

  const detailsConnection = useMemo(() => {
    if (!detailsHostId) return null;
    return (
      sshConnections.find((item) => item.hostId === detailsHostId) ??
      wslConnections.find((item) => item.hostId === detailsHostId) ??
      null
    );
  }, [detailsHostId, sshConnections, wslConnections]);

  const setHostBusy = (hostId: string, busy: boolean) => {
    setPendingHostIds((prev) => {
      if (busy) return { ...prev, [hostId]: true };
      const next = { ...prev };
      delete next[hostId];
      return next;
    });
  };

  // ── SSH Discovery & Editor Handlers ────────────────────────────────────────

  const runSshDiscovery = useCallback(async () => {
    setDiscoveryLoading(true);
    setDiscoveryError(null);
    try {
      const result = await discoverSshAliases();
      if (!mountedRef.current) return;
      const existingAliases = new Set(
        sshConnections
          .map((item) => item.sshAlias?.trim())
          .filter((alias): alias is string => Boolean(alias))
      );
      const available = (result?.sshAliases ?? [])
        .map((alias) => alias.trim())
        .filter((alias) => alias.length > 0 && !existingAliases.has(alias))
        .sort((a, b) => a.localeCompare(b));
      setDiscoveredAliases(available);
      setSelectedAliases((prev) => prev.filter((alias) => available.includes(alias)));
    } catch (error) {
      if (!mountedRef.current) return;
      setDiscoveryError(formatErrorReason(error, "无法扫描 ~/.ssh/config"));
    } finally {
      if (mountedRef.current) {
        setDiscoveryLoading(false);
      }
    }
  }, [sshConnections]);

  const handleOpenAddSsh = () => {
    setSelectedAliases([]);
    setDiscoveryOpen(true);
    void runSshDiscovery();
  };

  const handleToggleDiscoveryAlias = (alias: string) => {
    setSelectedAliases((prev) =>
      prev.includes(alias) ? prev.filter((item) => item !== alias) : [...prev, alias]
    );
  };

  const handleSaveDiscoveredAliases = async () => {
    const chosen = discoveredAliases.filter((alias) => selectedAliases.includes(alias));
    if (chosen.length === 0 || discoverySaving) return;
    setDiscoverySaving(true);
    setDiscoveryError(null);
    try {
      const nextSnapshot = await addDiscoveredSshAliases(chosen);
      if (!mountedRef.current) return;
      setSnapshot(nextSnapshot);
      setDiscoveryOpen(false);
      setSelectedAliases([]);
      onNotify?.("远程连接已保存", "success");
    } catch (error) {
      if (!mountedRef.current) return;
      const reason = formatErrorReason(error, "无法保存远程连接");
      setDiscoveryError(reason);
      onNotify?.("无法保存远程连接", "error");
    } finally {
      if (mountedRef.current) {
        setDiscoverySaving(false);
      }
    }
  };

  const handleOpenManualAddSsh = () => {
    setDiscoveryOpen(false);
    setEditorState({
      open: true,
      mode: "add",
      draft: createEmptySshDraft(),
      editingHostId: null,
      initialColor: null,
    });
  };

  const handleOpenEditSsh = (hostId: string) => {
    const target = sshConnections.find((item) => item.hostId === hostId);
    if (!target) return;
    setEditorState({
      open: true,
      mode: "edit",
      draft: sshConnectionToDraft(target),
      editingHostId: target.hostId,
      initialColor: target.color,
    });
  };

  const handleSubmitSshEditor = async (
    draft: SshFormDraft,
    pickedColor: string | null | undefined
  ) => {
    if (editorSaving) return;
    setEditorSaving(true);
    try {
      const existing =
        editorState.mode === "edit" && editorState.editingHostId
          ? sshConnections.find((item) => item.hostId === editorState.editingHostId) ?? null
          : null;
      const managedInput = sshDraftToManagedInput(draft, existing);
      const nextInputs =
        editorState.mode === "edit" && existing
          ? sshConnections.map((item) =>
              item.hostId === existing.hostId
                ? managedInput
                : sshConnectionToManagedInput(item)
            )
          : [...sshConnections.map(sshConnectionToManagedInput), managedInput];

      let updatedSnapshot = await saveSshConnections(nextInputs);
      if (!mountedRef.current) return;

      if (pickedColor !== undefined) {
        try {
          updatedSnapshot = await setRemoteConnectionColor(managedInput.hostId, pickedColor);
        } catch {
          // Keep saved connection even if color update fails
        }
      }
      if (!mountedRef.current) return;
      setSnapshot(updatedSnapshot);
      setEditorState((prev) => ({ ...prev, open: false }));

      if (editorState.mode === "add") {
        try {
          const toggleResult = await setRemoteConnectionAutoConnect(managedInput.hostId, true);
          if (!mountedRef.current) return;
          if (toggleResult?.snapshot) {
            setSnapshot(toggleResult.snapshot);
          }
          if (toggleResult?.runtime?.state === "error") {
            onNotify?.(`已保存 ${managedInput.displayName}，但未能通过 SSH 连接`, "error");
          } else {
            onNotify?.("远程连接已保存", "success");
          }
        } catch {
          if (!mountedRef.current) return;
          onNotify?.(`已保存 ${managedInput.displayName}，但未能通过 SSH 连接`, "error");
        }
      } else {
        onNotify?.("远程连接已保存", "success");
      }
    } catch {
      if (!mountedRef.current) return;
      onNotify?.("无法保存远程连接", "error");
    } finally {
      if (mountedRef.current) {
        setEditorSaving(false);
      }
    }
  };

  const handleDeleteSshConnection = async (hostId: string) => {
    setHostBusy(hostId, true);
    try {
      const remaining = sshConnections
        .filter((item) => item.hostId !== hostId)
        .map(sshConnectionToManagedInput);
      const updatedSnapshot = await saveSshConnections(remaining);
      if (!mountedRef.current) return;
      setSnapshot(updatedSnapshot);
      if (detailsHostId === hostId) {
        setDetailsHostId(null);
      }
      onNotify?.("远程连接已保存", "success");
    } catch {
      if (!mountedRef.current) return;
      onNotify?.("无法保存远程连接", "error");
    } finally {
      if (mountedRef.current) {
        setHostBusy(hostId, false);
      }
    }
  };

  const handleToggleConnection = async (hostId: string, nextAutoConnect: boolean) => {
    setHostBusy(hostId, true);
    try {
      const result = await setRemoteConnectionAutoConnect(hostId, nextAutoConnect);
      if (!mountedRef.current) return;
      if (result?.snapshot) {
        setSnapshot(result.snapshot);
      }
    } catch {
      if (!mountedRef.current) return;
      onNotify?.(
        nextAutoConnect ? "未能连接到远程设备" : "未能断开与远程设备的连接",
        "error"
      );
    } finally {
      if (mountedRef.current) {
        setHostBusy(hostId, false);
      }
    }
  };

  const handleRestartConnection = async (
    hostId: string,
    intent: "restart" | "reconnect"
  ) => {
    setHostBusy(hostId, true);
    try {
      const result = await restartRemoteConnection(hostId, intent);
      if (!mountedRef.current) return;
      if (result?.snapshot) {
        setSnapshot(result.snapshot);
      }
    } catch {
      if (!mountedRef.current) return;
      onNotify?.("未能连接到远程设备", "error");
    } finally {
      if (mountedRef.current) {
        setHostBusy(hostId, false);
      }
    }
  };

  const handleCopyValue = async (value: string) => {
    try {
      const copied = await copyTextToClipboard(value);
      if (copied) {
        onNotify?.("已复制到剪贴板", "success");
      }
    } catch {
      onNotify?.("无法复制到剪贴板", "error");
    }
  };

  // ── Control This PC (`remoteControl/*`) Handlers ───────────────────────────

  const rcIsEnabled =
    rcStatus?.status === "connected" || rcStatus?.status === "connecting";

  const handleStartPairingFlow = useCallback(async () => {
    setPairingOpen(true);
    setPairingStarting(true);
    setPairingData(null);
    setPairingClaimed(false);
    setPairingError(null);
    try {
      const result = await startRemoteControlPairing({ manualCode: true });
      if (!mountedRef.current) return;
      setPairingData(result);
    } catch (error) {
      if (!mountedRef.current) return;
      setPairingError(formatRemoteControlErrorMessage(error, "无法生成配对码"));
    } finally {
      if (mountedRef.current) {
        setPairingStarting(false);
      }
    }
  }, []);

  const handleToggleRemoteControl = async (enable: boolean, openPairingOnSuccess = false) => {
    if (rcTogglePending) return;
    setRcTogglePending(true);
    setRcActionError(null);
    try {
      const nextStatus = enable
        ? await enableRemoteControl()
        : await disableRemoteControl();
      if (!mountedRef.current) return;
      setRcStatus(nextStatus);
      setRcStatusError(null);
      if (nextStatus?.environmentId && nextStatus.status !== "disabled") {
        void loadClients(nextStatus.environmentId);
      } else {
        setRcClients([]);
      }
      if (enable && openPairingOnSuccess && nextStatus?.status !== "disabled") {
        void handleStartPairingFlow();
      }
    } catch (error) {
      if (!mountedRef.current) return;
      const message = formatRemoteControlErrorMessage(error, "无法更新远程控制状态");
      setRcActionError(message);
      onNotify?.(message, "error");
    } finally {
      if (mountedRef.current) {
        setRcTogglePending(false);
      }
    }
  };

  const handleRevokeClient = async (clientId: string) => {
    const environmentId = rcStatus?.environmentId;
    if (!environmentId || revokingClientId) return;
    setRevokingClientId(clientId);
    try {
      await revokeRemoteControlClient({ environmentId, clientId });
      if (!mountedRef.current) return;
      setRcClients((prev) => prev.filter((item) => item.clientId !== clientId));
      onNotify?.("已撤销设备访问权限", "success");
    } catch {
      if (!mountedRef.current) return;
      onNotify?.("无法撤销设备访问权限", "error");
    } finally {
      if (mountedRef.current) {
        setRevokingClientId(null);
      }
    }
  };

  const handleToggleKeepAwake = async (nextEnabled: boolean) => {
    if (keepAwakePending) return;
    const previous = keepAwake;
    setKeepAwake(nextEnabled);
    setKeepAwakePending(true);
    setKeepAwakeError(null);
    try {
      const result = await setRemoteControlKeepAwake(nextEnabled, rcIsEnabled);
      if (!mountedRef.current) return;
      setKeepAwake(Boolean(result.enabled));
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              keepRemoteControlAwakeWhilePluggedIn: Boolean(result.enabled),
              keepAwakeActive: Boolean(result.active),
              onAcPower: result.onAcPower,
            }
          : prev
      );
    } catch {
      if (!mountedRef.current) return;
      setKeepAwake(previous);
      setKeepAwakeError("无法保存防休眠设置");
      onNotify?.("无法保存防休眠设置", "error");
    } finally {
      if (mountedRef.current) {
        setKeepAwakePending(false);
      }
    }
  };

  // ── Render Helpers for Each Tab ────────────────────────────────────────────

  const renderControlThisPcTab = () => {
    const devicesHeading =
      platform === "macos" ? "可控制这台 Mac 的设备" : "可控制此电脑的设备";
    const setupDescription =
      platform === "macos"
        ? "通过手机或其他设备控制这台 Mac"
        : "通过手机或其他设备控制此电脑";
    const keepAwakeLabel =
      platform === "macos" ? "让这台 Mac 保持唤醒状态" : "使此电脑保持唤醒";
    const isManagedView = Boolean(rcStatus && rcStatus.status !== "disabled");

    const statusBadgeText =
      rcStatus?.status === "connected"
        ? "已连接"
        : rcStatus?.status === "connecting"
          ? "正在连接"
          : rcStatus?.status === "errored"
            ? "连接错误"
            : "已停用";

    return (
      <div className="rc-tab-stack" data-testid="rc-panel-control-this-mac">
        <section className="rc-section" aria-labelledby="rc-this-pc-devices-heading">
          <div className="rc-section-header">
            <h2 id="rc-this-pc-devices-heading" className="rc-section-title">
              {devicesHeading}
            </h2>
            <div className="rc-section-actions">
              <button
                type="button"
                className="rc-icon-btn"
                aria-label="刷新"
                title="刷新"
                disabled={!connected || rcStatusLoading || rcClientsLoading}
                onClick={() => void loadRemoteControl(false)}
              >
                <RefreshCw
                  size={14}
                  aria-hidden="true"
                  className={rcStatusLoading || rcClientsLoading ? "rc-spin" : undefined}
                />
              </button>
              {isManagedView ? (
                <button
                  type="button"
                  className="rc-btn-secondary rc-btn-toolbar"
                  disabled={
                    !connected ||
                    rcTogglePending ||
                    rcStatus?.status === "errored"
                  }
                  onClick={() => void handleStartPairingFlow()}
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>添加</span>
                </button>
              ) : null}
            </div>
          </div>

          {rcActionError ? (
            <div className="rc-alert-error rc-section-alert" role="alert">
              {rcActionError}
            </div>
          ) : null}

          {!connected ? (
            <div className="rc-empty-state" role="status">
              <ControlThisPcIllustration />
              <p className="rc-empty-desc">
                本地 Codex 服务未连接，无法读取或更新此电脑的远程控制状态。
              </p>
            </div>
          ) : rcStatusLoading && !rcStatus ? (
            <div className="rc-loading-row" role="status">
              正在加载设备列表
            </div>
          ) : rcStatusError && !rcStatus ? (
            <div className="rc-empty-state">
              <p className="rc-empty-title">无法加载设备列表</p>
              <p className="rc-empty-desc" role="alert">
                {rcStatusError}
              </p>
              <button
                type="button"
                className="rc-btn-secondary rc-btn-toolbar"
                onClick={() => void loadRemoteControl(false)}
              >
                重试
              </button>
            </div>
          ) : !isManagedView ? (
            <div className="rc-empty-state" data-testid="rc-this-pc-setup">
              <ControlThisPcIllustration />
              <p className="rc-empty-desc">{setupDescription}</p>
              {rcStatus?.serverName ? (
                <p className="rc-empty-meta">当前设备名称：{rcStatus.serverName}</p>
              ) : null}
              <button
                type="button"
                className="rc-btn-secondary rc-btn-toolbar"
                disabled={rcTogglePending}
                onClick={() => void handleToggleRemoteControl(true, true)}
              >
                设置
              </button>
            </div>
          ) : (
            <div className="rc-list">
              <div className="rc-list-row" data-testid="rc-allow-connections-row">
                <div className="rc-row-main">
                  <span className="rc-leading-icon" aria-hidden="true">
                    <Wifi size={16} />
                  </span>
                  <div className="rc-row-copy">
                    <div className="rc-row-title">允许连接</div>
                    <div className="rc-row-subtitle">
                      <span>{statusBadgeText}</span>
                      {rcStatus?.serverName ? (
                        <>
                          <span className="rc-subtitle-sep" aria-hidden="true">
                            ·
                          </span>
                          <span>{rcStatus.serverName}</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="rc-row-controls">
                  <button
                    type="button"
                    role="switch"
                    className="rc-switch"
                    aria-checked={rcIsEnabled}
                    aria-label="允许连接"
                    disabled={rcTogglePending}
                    onClick={() => void handleToggleRemoteControl(!rcIsEnabled, false)}
                  >
                    <span className="rc-switch-thumb" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {rcClientsLoading && rcClients.length === 0 ? (
                <div className="rc-loading-row" role="status">
                  正在加载设备列表
                </div>
              ) : rcClientsError ? (
                <div className="rc-empty-state">
                  <p className="rc-empty-title">无法加载设备列表</p>
                  <p className="rc-empty-desc" role="alert">
                    {isAuthRelatedError(rcClientsError)
                      ? "请重新登录 ChatGPT，然后重试"
                      : rcClientsError}
                  </p>
                  <button
                    type="button"
                    className="rc-btn-secondary rc-btn-toolbar"
                    onClick={() => {
                      if (rcStatus?.environmentId) {
                        void loadClients(rcStatus.environmentId);
                      } else {
                        void loadRemoteControl(false);
                      }
                    }}
                  >
                    重试
                  </button>
                </div>
              ) : rcClients.length === 0 ? (
                <div className="rc-empty-state">
                  <p className="rc-empty-desc">添加设备以远程控制此电脑</p>
                  <button
                    type="button"
                    className="rc-btn-secondary rc-btn-toolbar"
                    disabled={rcStatus?.status === "errored"}
                    onClick={() => void handleStartPairingFlow()}
                  >
                    添加
                  </button>
                </div>
              ) : (
                rcClients.map((client) => {
                  const title =
                    client.displayName?.trim() ||
                    client.deviceModel?.trim() ||
                    client.clientId;
                  const metaParts = [client.deviceModel, client.platform, client.osVersion]
                    .filter((part): part is string => Boolean(part && part.trim()))
                    .filter((part) => part !== title);
                  const lastSeenText = formatClientLastSeen(client.lastSeenAt);
                  if (lastSeenText) {
                    metaParts.push(`上次连接时间 ${lastSeenText}`);
                  }
                  const DeviceIcon =
                    client.deviceType === "phone"
                      ? Smartphone
                      : client.deviceType === "laptop"
                        ? Laptop
                        : Monitor;

                  return (
                    <div
                      key={client.clientId}
                      className="rc-list-row"
                      data-testid={`rc-client-row-${client.clientId}`}
                    >
                      <div className="rc-row-main">
                        <span className="rc-leading-icon" aria-hidden="true">
                          <DeviceIcon size={16} />
                        </span>
                        <div className="rc-row-copy">
                          <div className="rc-row-title">{title}</div>
                          {metaParts.length > 0 ? (
                            <div className="rc-row-subtitle">{metaParts.join(" · ")}</div>
                          ) : null}
                        </div>
                      </div>
                      <div className="rc-row-controls">
                        <button
                          type="button"
                          className="rc-btn-secondary rc-btn-sm rc-btn-danger-outline"
                          disabled={revokingClientId === client.clientId}
                          onClick={() => void handleRevokeClient(client.clientId)}
                        >
                          撤销访问权限
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>

        <section className="rc-section" aria-labelledby="rc-other-settings-heading">
          <div className="rc-section-header">
            <h2 id="rc-other-settings-heading" className="rc-section-title">
              其他设置
            </h2>
          </div>

          <div className="rc-list">
            {!isManagedView ? (
              <div className="rc-list-row" data-testid="rc-allow-discovery-row">
                <div className="rc-row-main">
                  <span className="rc-leading-icon" aria-hidden="true">
                    <Wifi size={16} />
                  </span>
                  <div className="rc-row-copy">
                    <div className="rc-row-title">允许发现并控制此设备</div>
                    <div className="rc-row-subtitle">
                      ChatGPT 账户下的已授权设备可以发现并控制此设备
                    </div>
                  </div>
                </div>
                <div className="rc-row-controls">
                  <button
                    type="button"
                    role="switch"
                    className="rc-switch"
                    aria-checked={rcIsEnabled}
                    aria-label="允许发现并控制此设备"
                    disabled={!connected || rcTogglePending}
                    onClick={() => void handleToggleRemoteControl(!rcIsEnabled, false)}
                  >
                    <span className="rc-switch-thumb" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : null}

            <div className="rc-list-row" data-testid="rc-keep-awake-row">
              <div className="rc-row-main">
                <span className="rc-leading-icon" aria-hidden="true">
                  <Sun size={16} />
                </span>
                <div className="rc-row-copy">
                  <div className="rc-row-title">{keepAwakeLabel}</div>
                  <div className="rc-row-subtitle">
                    当电脑接通电源且启用远程访问时，防止其进入睡眠状态
                  </div>
                  {keepAwakeError ? (
                    <div className="rc-inline-error" role="alert">
                      {keepAwakeError}
                    </div>
                  ) : null}
                </div>
              </div>
              <div className="rc-row-controls">
                <button
                  type="button"
                  role="switch"
                  className="rc-switch"
                  aria-checked={keepAwake}
                  aria-label={keepAwakeLabel}
                  disabled={keepAwakePending}
                  onClick={() => void handleToggleKeepAwake(!keepAwake)}
                >
                  <span className="rc-switch-thumb" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  };

  const renderControlOtherDevicesTab = () => {
    const title =
      platform === "macos" ? "可通过这台 Mac 控制的设备" : "可通过此电脑控制的设备";
    return (
      <div className="rc-tab-stack" data-testid="rc-panel-access-other-devices">
        <section className="rc-section" aria-labelledby="rc-other-devices-heading">
          <div className="rc-section-header">
            <h2 id="rc-other-devices-heading" className="rc-section-title">
              {title}
            </h2>
          </div>

          <div className="rc-empty-state" data-testid="rc-other-devices-setup">
            <ControlOtherDevicesIllustration />
            <p className="rc-empty-desc">从这台计算机访问和控制其他设备</p>
            <button
              type="button"
              className="rc-btn-secondary rc-btn-toolbar"
              disabled
              aria-disabled="true"
              title="远程控制需要可用的 TPM 2.0，当前客户端暂不支持"
            >
              设置
            </button>
            <p className="rc-empty-meta">
              远程控制需要可用的 TPM 2.0；请联系管理员检查 TPM 的可用性和访问权限
            </p>
          </div>
        </section>
      </div>
    );
  };

  const renderSshTab = () => {
    const title =
      platform === "macos" ? "来自这台 Mac 的 SSH 连接" : "来自此电脑的 SSH 连接";
    return (
      <div className="rc-tab-stack" data-testid="rc-panel-ssh">
        <section className="rc-section" aria-labelledby="rc-ssh-heading">
          <div className="rc-section-header">
            <h2 id="rc-ssh-heading" className="rc-section-title">
              {title}
            </h2>
            <div className="rc-section-actions">
              <button
                type="button"
                className="rc-icon-btn"
                aria-label="刷新"
                title="刷新"
                disabled={snapshotLoading || snapshotRefreshing}
                onClick={() => void loadHostConnections("refresh")}
              >
                <RefreshCw
                  size={14}
                  aria-hidden="true"
                  className={snapshotRefreshing ? "rc-spin" : undefined}
                />
              </button>
              <button
                type="button"
                className="rc-btn-secondary rc-btn-toolbar"
                disabled={snapshotLoading}
                onClick={handleOpenAddSsh}
              >
                <Plus size={14} aria-hidden="true" />
                <span>添加</span>
              </button>
            </div>
          </div>

          {snapshotLoading && !snapshot ? (
            <div className="rc-loading-row" role="status">
              正在加载 SSH 连接…
            </div>
          ) : snapshotError && !snapshot ? (
            <div className="rc-empty-state">
              <p className="rc-empty-desc" role="alert">
                {snapshotError}
              </p>
              <button
                type="button"
                className="rc-btn-secondary rc-btn-toolbar"
                onClick={() => void loadHostConnections("initial")}
              >
                重试
              </button>
            </div>
          ) : sshConnections.length === 0 ? (
            <div className="rc-empty-state" data-testid="rc-ssh-empty">
              <SshEmptyIllustration />
              <p className="rc-empty-desc">通过 SSH 连接到远程设备</p>
              <button
                type="button"
                className="rc-btn-secondary rc-btn-toolbar"
                onClick={handleOpenAddSsh}
              >
                添加
              </button>
            </div>
          ) : (
            <div className="rc-list">
              {sshConnections.map((connection) => (
                <ConnectionRow
                  key={connection.hostId}
                  connection={connection}
                  busy={Boolean(pendingHostIds[connection.hostId])}
                  isDarkTheme={isDarkTheme}
                  menuOpen={openMenuHostId === connection.hostId}
                  tooltipOpen={openTooltipHostId === connection.hostId}
                  onToggleMenu={() =>
                    setOpenMenuHostId((prev) =>
                      prev === connection.hostId ? null : connection.hostId
                    )
                  }
                  onCloseMenu={() => setOpenMenuHostId(null)}
                  onToggleTooltip={() =>
                    setOpenTooltipHostId((prev) =>
                      prev === connection.hostId ? null : connection.hostId
                    )
                  }
                  onToggleConnect={(next) =>
                    void handleToggleConnection(connection.hostId, next)
                  }
                  onRestart={(intent) =>
                    void handleRestartConnection(connection.hostId, intent)
                  }
                  onShowDetails={() => setDetailsHostId(connection.hostId)}
                  onEdit={() => handleOpenEditSsh(connection.hostId)}
                  onDelete={() => void handleDeleteSshConnection(connection.hostId)}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    );
  };

  const renderWslTab = () => {
    return (
      <div className="rc-tab-stack" data-testid="rc-panel-wsl">
        <section className="rc-section" aria-labelledby="rc-wsl-heading">
          <div className="rc-section-header">
            <h2 id="rc-wsl-heading" className="rc-section-title">
              WSL 连接
            </h2>
            <div className="rc-section-actions">
              <button
                type="button"
                className="rc-icon-btn"
                aria-label="刷新"
                title="刷新"
                disabled={snapshotLoading || snapshotRefreshing}
                onClick={() => void loadHostConnections("refresh")}
              >
                <RefreshCw
                  size={14}
                  aria-hidden="true"
                  className={snapshotRefreshing ? "rc-spin" : undefined}
                />
              </button>
            </div>
          </div>

          {snapshotLoading && !snapshot ? (
            <div className="rc-loading-row" role="status">
              正在加载 WSL 连接…
            </div>
          ) : wslConnections.length === 0 ? (
            <div className="rc-empty-state" role="status">
              <p className="rc-empty-desc">未检测到可用的 WSL2 发行版</p>
            </div>
          ) : (
            <div className="rc-list">
              {wslConnections.map((connection) => (
                <ConnectionRow
                  key={connection.hostId}
                  connection={connection}
                  busy={Boolean(pendingHostIds[connection.hostId])}
                  isDarkTheme={isDarkTheme}
                  menuOpen={openMenuHostId === connection.hostId}
                  tooltipOpen={openTooltipHostId === connection.hostId}
                  onToggleMenu={() =>
                    setOpenMenuHostId((prev) =>
                      prev === connection.hostId ? null : connection.hostId
                    )
                  }
                  onCloseMenu={() => setOpenMenuHostId(null)}
                  onToggleTooltip={() =>
                    setOpenTooltipHostId((prev) =>
                      prev === connection.hostId ? null : connection.hostId
                    )
                  }
                  onToggleConnect={(next) =>
                    void handleToggleConnection(connection.hostId, next)
                  }
                  onRestart={(intent) =>
                    void handleRestartConnection(connection.hostId, intent)
                  }
                  onShowDetails={() => setDetailsHostId(connection.hostId)}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    );
  };

  return (
    <section
      className="remote-connections-settings"
      aria-labelledby="remote-connections-title"
      data-testid="remote-connections-settings"
    >
      <div className="rc-page-header">
        <h1 id="remote-connections-title">连接</h1>
      </div>

      {visibleTabs.length >= 2 ? (
        <div
          className="rc-segmented-tabs"
          role="tablist"
          aria-label="连接视图"
        >
          {visibleTabs.map((tabId) => {
            const active = activeTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                role="tab"
                id={`rc-tab-${tabId}`}
                aria-selected={active}
                aria-controls={`rc-tabpanel-${tabId}`}
                data-tab-id={tabId}
                className={`rc-segmented-tab${active ? " is-active" : ""}`}
                onClick={() => {
                  setOpenMenuHostId(null);
                  setOpenTooltipHostId(null);
                  setSelectedTab(tabId);
                }}
              >
                {getConnectionsTabLabel(tabId, platform)}
              </button>
            );
          })}
        </div>
      ) : null}

      <div
        role="tabpanel"
        id={`rc-tabpanel-${activeTab}`}
        aria-labelledby={visibleTabs.length >= 2 ? `rc-tab-${activeTab}` : undefined}
        className="rc-tab-panel"
      >
        {activeTab === "control-this-mac"
          ? renderControlThisPcTab()
          : activeTab === "access-other-devices"
            ? renderControlOtherDevicesTab()
            : activeTab === "wsl"
              ? renderWslTab()
              : renderSshTab()}
      </div>

      <SshDiscoveryDialog
        open={discoveryOpen}
        sshAliases={discoveredAliases}
        selectedAliases={selectedAliases}
        refreshing={discoveryLoading}
        isSaving={discoverySaving}
        error={discoveryError}
        onToggleAlias={handleToggleDiscoveryAlias}
        onRefresh={() => void runSshDiscovery()}
        onAddManually={handleOpenManualAddSsh}
        onSave={() => void handleSaveDiscoveredAliases()}
        onClose={() => setDiscoveryOpen(false)}
      />

      <SshConnectionEditorDialog
        open={editorState.open}
        mode={editorState.mode}
        draft={editorState.draft}
        existingConnections={sshConnections}
        editingHostId={editorState.editingHostId}
        initialColor={editorState.initialColor}
        isSaving={editorSaving}
        isDarkTheme={isDarkTheme}
        onSubmit={(draft, color) => void handleSubmitSshEditor(draft, color)}
        onClose={() => setEditorState((prev) => ({ ...prev, open: false }))}
      />

      <ConnectionDetailsDialog
        connection={detailsConnection}
        isDarkTheme={isDarkTheme}
        onEditSsh={handleOpenEditSsh}
        onCopyValue={(val) => void handleCopyValue(val)}
        onClose={() => setDetailsHostId(null)}
      />

      <RemoteControlPairingDialog
        open={pairingOpen}
        starting={pairingStarting}
        pairing={pairingData}
        claimed={pairingClaimed}
        error={pairingError}
        onRetry={() => void handleStartPairingFlow()}
        onCopyCode={(code) => void handleCopyValue(code)}
        onClose={() => setPairingOpen(false)}
      />
    </section>
  );
}
