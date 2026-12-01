import { callAppServer, tauriInvoke } from "./bridge";

export const MIN_REQUIRED_REMOTE_CODEX_VERSION = "0.141.0";
export const REMOTE_CONTROL_STATUS_CHANGED_EVENT = "codex:remote-control-status-changed";

export type RemoteConnectionSource = "discovered" | "codex-managed" | "wsl" | "remote-control";
export type RemoteConnectionState = "disconnected" | "connecting" | "connected" | "restarting" | "error";
export type RemoteConnectionErrorCode =
  | "remote-codex-not-found"
  | "update-required"
  | "restart-required"
  | "login-required"
  | "ssh-unreachable"
  | "wsl-unavailable"
  | "connection-failed";

export interface RemoteConnectionError {
  code: RemoteConnectionErrorCode;
  message: string;
  currentVersion?: string | null;
  minRequiredVersion?: string | null;
  installedVersion?: string | null;
}

export interface RemoteHostRuntimeStatus {
  state: RemoteConnectionState;
  appServerVersion: string | null;
  installedCodexVersion: string | null;
  error: RemoteConnectionError | null;
}

export interface SshConnectionItem {
  hostId: string;
  displayName: string;
  source: "discovered" | "codex-managed";
  sshAlias: string | null;
  sshHost: string;
  sshPort: number | null;
  identity: string | null;
  autoConnect: boolean;
  color: string | null;
  runtime: RemoteHostRuntimeStatus;
}

export interface WslConnectionItem {
  hostId: string;
  displayName: string;
  source: "wsl";
  distro: string;
  isDefault: boolean;
  autoConnect: boolean;
  color: string | null;
  runtime: RemoteHostRuntimeStatus;
}

export interface RemoteConnectionsSnapshot {
  platform: "windows" | "macos" | "linux";
  sshAvailable: boolean;
  wslAvailable: boolean;
  ssh: SshConnectionItem[];
  wsl: WslConnectionItem[];
  keepRemoteControlAwakeWhilePluggedIn: boolean;
  keepAwakeActive: boolean;
  onAcPower: boolean | null;
}

export interface DiscoverSshResult {
  sshAliases: string[];
  configExists: boolean;
}

export interface ManagedSshConnectionInput {
  hostId: string;
  displayName: string;
  source: "discovered" | "codex-managed";
  alias: string | null;
  hostname: string | null;
  sshPort: number | null;
  identity: string | null;
}

export interface RemoteConnectionToggleResult {
  snapshot: RemoteConnectionsSnapshot;
  hostId: string;
  runtime: RemoteHostRuntimeStatus;
}

export interface KeepAwakeResult {
  enabled: boolean;
  active: boolean;
  onAcPower: boolean | null;
}

export type ConnectionsTabId =
  | "control-this-mac"
  | "access-other-devices"
  | "ssh"
  | "wsl";

export interface RemoteConnectionsSettingsProps {
  connectionIdentity: string;
  accountIdentity?: string;
  connected: boolean;
  initialTab?: ConnectionsTabId | null;
  onNotify?: (message: string, type?: "success" | "error") => void;
}

export type RemoteControlConnectionStatus =
  | "disabled"
  | "connecting"
  | "connected"
  | "errored";

export interface RemoteControlStatus {
  status: RemoteControlConnectionStatus;
  serverName: string;
  installationId: string;
  environmentId: string | null;
}

export interface RemoteControlClient {
  clientId: string;
  displayName?: string | null;
  deviceModel?: string | null;
  deviceType?: string | null;
  platform?: string | null;
  osVersion?: string | null;
  appVersion?: string | null;
  lastSeenAt?: number | null;
}

export interface RemoteControlClientsListResult {
  data: RemoteControlClient[];
  nextCursor?: string | null;
}

export interface RemoteControlPairingStartResult {
  environmentId: string;
  expiresAt: number;
  pairingCode: string;
  manualPairingCode?: string | null;
}

export interface RemoteControlPairingStatusResult {
  claimed: boolean;
}

export type RemoteHostColorId =
  | "black"
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "blue"
  | "purple"
  | "pink";

export interface RemoteHostColorOption {
  id: RemoteHostColorId;
  label: string;
  lightHex: string;
  darkHex: string;
}

/** Official 26.1120 8-color connection palette (178725#SVco). */
export const REMOTE_HOST_COLORS: ReadonlyArray<RemoteHostColorOption> = [
  { id: "black", label: "默认", lightHex: "#5d5d5d", darkHex: "#b4b4b4" },
  { id: "red", label: "红色", lightHex: "#dc2626", darkHex: "#f87171" },
  { id: "orange", label: "橙色", lightHex: "#ea580c", darkHex: "#fb923c" },
  { id: "yellow", label: "黄色", lightHex: "#ca8a04", darkHex: "#facc15" },
  { id: "green", label: "绿色", lightHex: "#16a34a", darkHex: "#4ade80" },
  { id: "blue", label: "蓝色", lightHex: "#2563eb", darkHex: "#60a5fa" },
  { id: "purple", label: "紫色", lightHex: "#7c3aed", darkHex: "#a78bfa" },
  { id: "pink", label: "粉色", lightHex: "#db2777", darkHex: "#f472b6" },
];

export function getRemoteHostColorHex(
  color: string | null | undefined,
  dark = false
): string {
  const matched =
    REMOTE_HOST_COLORS.find((item) => item.id === color) ?? REMOTE_HOST_COLORS[0];
  return dark ? matched.darkHex : matched.lightHex;
}

export interface SshFormDraft {
  hostId: string;
  displayName: string;
  targetKind: "alias" | "hostname";
  sshHost: string;
  sshPort: string;
  authMode: "none" | "identity";
  identity: string;
}

export type SshFormValidationError =
  | "displayNameRequired"
  | "sshHostRequired"
  | "sshPortInteger"
  | "sshPortRange"
  | "identityRequired"
  | "duplicateDisplayName";

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createEmptySshDraft(): SshFormDraft {
  return {
    hostId: `remote-ssh-codex-managed:${generateUuid()}`,
    displayName: "",
    targetKind: "hostname",
    sshHost: "",
    sshPort: "",
    authMode: "none",
    identity: "",
  };
}

export function sshConnectionToDraft(connection: SshConnectionItem): SshFormDraft {
  const alias = connection.sshAlias?.trim() || "";
  return {
    hostId: connection.hostId,
    displayName: connection.displayName,
    targetKind: alias ? "alias" : "hostname",
    sshHost: alias || connection.sshHost,
    sshPort: connection.sshPort == null ? "" : String(connection.sshPort),
    authMode: connection.identity == null ? "none" : "identity",
    identity: connection.identity ?? "",
  };
}

export function sshConnectionToManagedInput(
  connection: SshConnectionItem
): ManagedSshConnectionInput {
  if (connection.source === "discovered" && connection.sshAlias?.trim()) {
    return {
      hostId: connection.hostId,
      displayName: connection.displayName,
      source: "discovered",
      alias: connection.sshAlias.trim(),
      hostname: null,
      sshPort: null,
      identity: null,
    };
  }
  return {
    hostId: connection.hostId,
    displayName: connection.displayName,
    source: "codex-managed",
    alias: null,
    hostname: connection.sshHost,
    sshPort: connection.sshPort,
    identity: connection.identity,
  };
}

/** Mirrors official 178725#RNqs.AV draft -> persisted input conversion. */
export function sshDraftToManagedInput(
  draft: SshFormDraft,
  existing?: Pick<SshConnectionItem, "hostId" | "source"> | null
): ManagedSshConnectionInput {
  const displayName = draft.displayName.trim();
  const sshHost = draft.sshHost.trim();
  if (draft.targetKind === "alias") {
    return {
      hostId: existing?.hostId || `remote-ssh:${sshHost}`,
      displayName,
      source: "discovered",
      alias: sshHost,
      hostname: null,
      sshPort: null,
      identity: null,
    };
  }
  let hostId = draft.hostId;
  if (existing?.source === "codex-managed") {
    hostId = existing.hostId;
  } else if (!hostId.startsWith("remote-ssh-codex-managed:")) {
    hostId = `remote-ssh-codex-managed:${generateUuid()}`;
  }
  const portText = draft.sshPort.trim();
  const parsedPort =
    portText.length > 0 && /^\d+$/.test(portText) && Number.isSafeInteger(Number(portText))
      ? Number(portText)
      : null;
  return {
    hostId,
    displayName,
    source: "codex-managed",
    alias: null,
    hostname: sshHost,
    sshPort: parsedPort,
    identity: draft.authMode === "identity" ? draft.identity.trim() : null,
  };
}

/** Mirrors official 178725#RNqs.Sk 6-rule SSH form validation. */
export function validateSshConnectionForm(input: {
  draft: SshFormDraft;
  existingConnections: ReadonlyArray<Pick<SshConnectionItem, "hostId" | "displayName">>;
  editingHostId?: string | null;
}): SshFormValidationError[] {
  const { draft, existingConnections, editingHostId = null } = input;
  const errors: SshFormValidationError[] = [];
  const displayName = draft.displayName.trim();
  if (displayName.length === 0) {
    errors.push("displayNameRequired");
  }
  if (draft.sshHost.trim().length === 0) {
    errors.push("sshHostRequired");
  }
  const portText = draft.sshPort.trim();
  if (portText.length > 0) {
    if (/^\d+$/.test(portText)) {
      const port = Number(portText);
      if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
        errors.push("sshPortRange");
      }
    } else {
      errors.push("sshPortInteger");
    }
  }
  if (draft.authMode === "identity" && draft.identity.trim().length === 0) {
    errors.push("identityRequired");
  }
  if (
    displayName.length > 0 &&
    existingConnections.some(
      (item) =>
        (editingHostId == null || item.hostId !== editingHostId) &&
        item.displayName.trim() === displayName
    )
  ) {
    errors.push("duplicateDisplayName");
  }
  return errors;
}

export function getSshValidationErrorMessage(code: SshFormValidationError): string {
  switch (code) {
    case "displayNameRequired":
      return "显示名称为必填项";
    case "sshHostRequired":
      return "必须填写主机名";
    case "sshPortInteger":
      return "SSH 端口必须是整数";
    case "sshPortRange":
      return "SSH 端口必须在 1 到 65535 之间";
    case "identityRequired":
      return "必须填写身份文件路径";
    case "duplicateDisplayName":
      return "使用此显示名称的连接已存在";
  }
}

/** Mirrors official 178725#jPTz sub-route mapping. */
export function getConnectionsTabPath(tab: ConnectionsTabId): string {
  switch (tab) {
    case "access-other-devices":
      return "/settings/connections/devices";
    case "control-this-mac":
      return "/settings/connections/computer";
    case "ssh":
      return "/settings/connections/ssh";
    case "wsl":
      return "/settings/connections/wsl";
  }
}

export function getConnectionsTabLabel(
  tab: ConnectionsTabId,
  platform: "windows" | "macos" | "linux" = "windows"
): string {
  switch (tab) {
    case "control-this-mac":
      return platform === "macos" ? "控制这台 Mac" : "控制此电脑";
    case "access-other-devices":
      return "控制其他设备";
    case "ssh":
      return "SSH";
    case "wsl":
      return "WSL";
  }
}

/** Mirrors official 178725#t8 tab ordering: control-this-mac, access-other-devices, ssh, wsl. */
export function getVisibleConnectionsTabs(options: {
  showControlThisMac?: boolean;
  showControlOtherDevices?: boolean;
  hasWsl?: boolean;
  platform?: "windows" | "macos" | "linux";
}): ConnectionsTabId[] {
  const {
    showControlThisMac = true,
    showControlOtherDevices = true,
    hasWsl = false,
    platform = "windows",
  } = options;
  const tabs: ConnectionsTabId[] = [];
  if (showControlThisMac) tabs.push("control-this-mac");
  if (showControlOtherDevices) tabs.push("access-other-devices");
  tabs.push("ssh");
  if (platform === "windows" && hasWsl) tabs.push("wsl");
  return tabs;
}

/** Mirrors official 259101#uodG.HZ active tab fallback logic. */
export function resolveActiveConnectionsTab(options: {
  selectedTab?: ConnectionsTabId | null;
  visibleTabs: readonly ConnectionsTabId[];
  isWslLoading?: boolean;
}): ConnectionsTabId {
  const { selectedTab, visibleTabs, isWslLoading = false } = options;
  if (selectedTab === "wsl" && isWslLoading) {
    return "wsl";
  }
  if (selectedTab && visibleTabs.includes(selectedTab)) {
    return selectedTab;
  }
  if (visibleTabs.includes("control-this-mac")) {
    return "control-this-mac";
  }
  if (visibleTabs.includes("access-other-devices")) {
    return "access-other-devices";
  }
  if (visibleTabs.includes("ssh")) {
    return "ssh";
  }
  return visibleTabs[0] ?? "ssh";
}

/** Mirrors official 178725#W03G error mapping. */
export function formatRemoteControlErrorMessage(
  error: unknown,
  fallback = "无法更新远程控制状态"
): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : typeof error === "object" &&
            error !== null &&
            "message" in error &&
            typeof (error as { message?: unknown }).message === "string"
          ? (error as { message: string }).message
          : "";
  const lower = raw.toLowerCase();
  if (lower.includes("token_invalidated")) {
    return "此设备上的 ChatGPT 会话已过期。请重新登录后重试。";
  }
  if (lower.includes("already online") || lower.includes("already_online")) {
    return "无法启用远程控制";
  }
  return raw.trim() || fallback;
}

// ── 9 Tauri IPC wrappers (Track A: src-tauri/src/remote_connections.rs) ──────

export async function listRemoteConnections(): Promise<RemoteConnectionsSnapshot> {
  return tauriInvoke<RemoteConnectionsSnapshot>("remote_connections_list");
}

export async function refreshRemoteConnections(): Promise<RemoteConnectionsSnapshot> {
  return tauriInvoke<RemoteConnectionsSnapshot>("remote_connections_refresh");
}

export async function discoverSshAliases(): Promise<DiscoverSshResult> {
  return tauriInvoke<DiscoverSshResult>("remote_connections_discover_ssh");
}

export async function saveSshConnections(
  connections: ManagedSshConnectionInput[]
): Promise<RemoteConnectionsSnapshot> {
  return tauriInvoke<RemoteConnectionsSnapshot>("remote_connections_save_ssh", {
    connections,
  });
}

export async function addDiscoveredSshAliases(
  aliases: string[]
): Promise<RemoteConnectionsSnapshot> {
  return tauriInvoke<RemoteConnectionsSnapshot>(
    "remote_connections_add_ssh_aliases",
    { aliases }
  );
}

export async function setRemoteConnectionAutoConnect(
  hostId: string,
  autoConnect: boolean
): Promise<RemoteConnectionToggleResult> {
  return tauriInvoke<RemoteConnectionToggleResult>(
    "remote_connections_set_auto_connect",
    { hostId, autoConnect }
  );
}

export async function restartRemoteConnection(
  hostId: string,
  intent: "restart" | "reconnect" = "restart"
): Promise<RemoteConnectionToggleResult> {
  return tauriInvoke<RemoteConnectionToggleResult>(
    "remote_connections_restart",
    { hostId, intent }
  );
}

export async function setRemoteConnectionColor(
  hostId: string,
  color: string | null
): Promise<RemoteConnectionsSnapshot> {
  return tauriInvoke<RemoteConnectionsSnapshot>(
    "remote_connections_set_color",
    { hostId, color }
  );
}

export async function setRemoteControlKeepAwake(
  enabled: boolean,
  remoteControlActive: boolean
): Promise<KeepAwakeResult> {
  return tauriInvoke<KeepAwakeResult>("remote_connections_set_keep_awake", {
    enabled,
    remoteControlActive,
  });
}

// ── 7 Real codex app-server remoteControl/* RPC wrappers ─────────────────────

export async function readRemoteControlStatus(): Promise<RemoteControlStatus> {
  return callAppServer<RemoteControlStatus>("remoteControl/status/read", null);
}

export async function enableRemoteControl(
  params?: { ephemeral?: boolean } | null
): Promise<RemoteControlStatus> {
  return callAppServer<RemoteControlStatus>(
    "remoteControl/enable",
    params ?? null
  );
}

export async function disableRemoteControl(
  params?: { ephemeral?: boolean } | null
): Promise<RemoteControlStatus> {
  return callAppServer<RemoteControlStatus>(
    "remoteControl/disable",
    params ?? null
  );
}

export async function startRemoteControlPairing(
  params: { manualCode?: boolean } = { manualCode: true }
): Promise<RemoteControlPairingStartResult> {
  return callAppServer<RemoteControlPairingStartResult>(
    "remoteControl/pairing/start",
    params
  );
}

export async function readRemoteControlPairingStatus(params: {
  pairingCode?: string | null;
  manualPairingCode?: string | null;
}): Promise<RemoteControlPairingStatusResult> {
  return callAppServer<RemoteControlPairingStatusResult>(
    "remoteControl/pairing/status",
    params
  );
}

export async function listRemoteControlClients(params: {
  environmentId: string;
  cursor?: string | null;
  limit?: number | null;
  order?: "asc" | "desc" | null;
}): Promise<RemoteControlClientsListResult> {
  return callAppServer<RemoteControlClientsListResult>(
    "remoteControl/client/list",
    params
  );
}

export async function revokeRemoteControlClient(params: {
  environmentId: string;
  clientId: string;
}): Promise<Record<string, never>> {
  return callAppServer<Record<string, never>>(
    "remoteControl/client/revoke",
    params
  );
}
