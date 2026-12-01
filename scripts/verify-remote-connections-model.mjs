import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const invokeCalls = [];
const rpcCalls = [];

function loadRemoteConnections() {
  const source = fs.readFileSync(
    new URL("../src/remoteConnections.ts", import.meta.url),
    "utf8"
  );
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  }).outputText;
  const exports = {};
  const module = { exports };
  vm.runInNewContext(transpiled, {
    exports,
    module,
    crypto: globalThis.crypto,
    require(name) {
      if (name === "./bridge") {
        return {
          tauriInvoke: async (cmd, args) => {
            invokeCalls.push([cmd, args]);
            return { ok: true, cmd, args };
          },
          callAppServer: async (method, params) => {
            rpcCalls.push([method, params]);
            return { ok: true, method, params };
          },
        };
      }
      throw new Error(`Unexpected require: ${name}`);
    },
  });
  return module.exports;
}

const rc = loadRemoteConnections();
const plain = (value) => JSON.parse(JSON.stringify(value));

// 1. Official 8-color palette (178725#SVco)
assert.deepEqual(
  plain(rc.REMOTE_HOST_COLORS.map((c) => c.id)),
  ["black", "red", "orange", "yellow", "green", "blue", "purple", "pink"],
  "REMOTE_HOST_COLORS must match official 8-color order"
);
assert.equal(rc.getRemoteHostColorHex("blue", false), "#2563eb");
assert.equal(rc.getRemoteHostColorHex("blue", true), "#60a5fa");
assert.equal(rc.getRemoteHostColorHex(null, false), rc.REMOTE_HOST_COLORS[0].lightHex);
assert.equal(rc.MIN_REQUIRED_REMOTE_CODEX_VERSION, "0.141.0");
assert.equal(rc.REMOTE_CONTROL_STATUS_CHANGED_EVENT, "codex:remote-control-status-changed");

// 2. Official 6-rule SSH form validation (178725#RNqs.Sk)
const existing = [
  { hostId: "remote-ssh:prod", displayName: "Prod Box" },
  { hostId: "remote-ssh-codex-managed:1", displayName: "Dev VM" },
];

{
  const emptyDraft = rc.createEmptySshDraft();
  assert.ok(emptyDraft.hostId.startsWith("remote-ssh-codex-managed:"));
  const errs = rc.validateSshConnectionForm({
    draft: emptyDraft,
    existingConnections: existing,
  });
  assert.deepEqual(plain(errs), ["displayNameRequired", "sshHostRequired"]);
  assert.equal(rc.getSshValidationErrorMessage("displayNameRequired"), "显示名称为必填项");
  assert.equal(rc.getSshValidationErrorMessage("sshHostRequired"), "必须填写主机名");
}

{
  const nonIntPort = {
    ...rc.createEmptySshDraft(),
    displayName: "Stage",
    sshHost: "stage.internal",
    sshPort: "22a",
  };
  assert.deepEqual(
    plain(rc.validateSshConnectionForm({ draft: nonIntPort, existingConnections: existing })),
    ["sshPortInteger"]
  );
  assert.equal(rc.getSshValidationErrorMessage("sshPortInteger"), "SSH 端口必须是整数");
}

for (const badPort of ["0", "65536", "99999"]) {
  const outOfRange = {
    ...rc.createEmptySshDraft(),
    displayName: "Stage",
    sshHost: "stage.internal",
    sshPort: badPort,
  };
  assert.deepEqual(
    plain(rc.validateSshConnectionForm({ draft: outOfRange, existingConnections: existing })),
    ["sshPortRange"],
    `port ${badPort} must fail range validation`
  );
}
assert.equal(rc.getSshValidationErrorMessage("sshPortRange"), "SSH 端口必须在 1 到 65535 之间");

{
  const missingIdentity = {
    ...rc.createEmptySshDraft(),
    displayName: "Keyed",
    sshHost: "root@10.0.0.5",
    sshPort: "2222",
    authMode: "identity",
    identity: "   ",
  };
  assert.deepEqual(
    plain(rc.validateSshConnectionForm({ draft: missingIdentity, existingConnections: existing })),
    ["identityRequired"]
  );
  assert.equal(rc.getSshValidationErrorMessage("identityRequired"), "必须填写身份文件路径");
}

{
  const dup = {
    ...rc.createEmptySshDraft(),
    displayName: "  Prod Box  ",
    sshHost: "prod.example.com",
  };
  assert.deepEqual(
    plain(rc.validateSshConnectionForm({ draft: dup, existingConnections: existing })),
    ["duplicateDisplayName"]
  );
  assert.equal(
    rc.getSshValidationErrorMessage("duplicateDisplayName"),
    "使用此显示名称的连接已存在"
  );
  // Editing the same hostId must allow keeping its own displayName
  assert.deepEqual(
    plain(rc.validateSshConnectionForm({
      draft: dup,
      existingConnections: existing,
      editingHostId: "remote-ssh:prod",
    })),
    []
  );
}

// 3. Draft <-> ManagedInput conversions (178725#RNqs.AV & D0)
{
  const managedInput = rc.sshDraftToManagedInput({
    hostId: "remote-ssh-codex-managed:abc",
    displayName: "  Lab  ",
    targetKind: "hostname",
    sshHost: "  alice@lab.local  ",
    sshPort: "2200",
    authMode: "identity",
    identity: "  C:\\Users\\alice\\.ssh\\id_ed25519  ",
  });
  assert.deepEqual(plain(managedInput), {
    hostId: "remote-ssh-codex-managed:abc",
    displayName: "Lab",
    source: "codex-managed",
    alias: null,
    hostname: "alice@lab.local",
    sshPort: 2200,
    identity: "C:\\Users\\alice\\.ssh\\id_ed25519",
  });

  const discoveredItem = {
    hostId: "remote-ssh:corp",
    displayName: "Corp Alias",
    source: "discovered",
    sshAlias: "corp",
    sshHost: "10.20.30.40",
    sshPort: 22,
    identity: null,
    autoConnect: true,
    color: "blue",
    runtime: { state: "disconnected", appServerVersion: null, installedCodexVersion: null, error: null },
  };
  const draft = rc.sshConnectionToDraft(discoveredItem);
  assert.equal(draft.targetKind, "alias");
  assert.equal(draft.sshHost, "corp");
  assert.equal(draft.authMode, "none");
  const back = rc.sshDraftToManagedInput({ ...draft, displayName: "Corp Renamed" }, discoveredItem);
  assert.deepEqual(plain(back), {
    hostId: "remote-ssh:corp",
    displayName: "Corp Renamed",
    source: "discovered",
    alias: "corp",
    hostname: null,
    sshPort: null,
    identity: null,
  });
  assert.deepEqual(plain(rc.sshConnectionToManagedInput(discoveredItem)), {
    hostId: "remote-ssh:corp",
    displayName: "Corp Alias",
    source: "discovered",
    alias: "corp",
    hostname: null,
    sshPort: null,
    identity: null,
  });
}

// 4. Official tab visibility, ordering, routes, labels & fallback (178725#jPTz, t8, uodG#HZ)
assert.deepEqual(
  plain(rc.getVisibleConnectionsTabs({ platform: "windows", hasWsl: true })),
  ["control-this-mac", "access-other-devices", "ssh", "wsl"]
);
assert.deepEqual(
  plain(rc.getVisibleConnectionsTabs({ platform: "windows", hasWsl: false })),
  ["control-this-mac", "access-other-devices", "ssh"]
);
assert.deepEqual(
  plain(rc.getVisibleConnectionsTabs({ platform: "macos", hasWsl: true })),
  ["control-this-mac", "access-other-devices", "ssh"]
);
assert.deepEqual(
  plain(rc.getVisibleConnectionsTabs({
    platform: "linux",
    showControlThisMac: false,
    showControlOtherDevices: false,
    hasWsl: false,
  })),
  ["ssh"]
);
assert.equal(
  rc.resolveActiveConnectionsTab({
    selectedTab: "wsl",
    visibleTabs: ["control-this-mac", "ssh"],
    isWslLoading: true,
  }),
  "wsl"
);
assert.equal(
  rc.resolveActiveConnectionsTab({
    selectedTab: "wsl",
    visibleTabs: ["control-this-mac", "ssh"],
    isWslLoading: false,
  }),
  "control-this-mac"
);
assert.equal(
  rc.resolveActiveConnectionsTab({
    selectedTab: null,
    visibleTabs: ["ssh"],
  }),
  "ssh"
);
assert.equal(rc.getConnectionsTabPath("control-this-mac"), "/settings/connections/computer");
assert.equal(rc.getConnectionsTabPath("access-other-devices"), "/settings/connections/devices");
assert.equal(rc.getConnectionsTabPath("ssh"), "/settings/connections/ssh");
assert.equal(rc.getConnectionsTabPath("wsl"), "/settings/connections/wsl");
assert.equal(rc.getConnectionsTabLabel("control-this-mac", "windows"), "控制此电脑");
assert.equal(rc.getConnectionsTabLabel("control-this-mac", "macos"), "控制这台 Mac");
assert.equal(rc.getConnectionsTabLabel("access-other-devices", "windows"), "控制其他设备");

// 5. Remote control error mapping (178725#W03G)
assert.equal(
  rc.formatRemoteControlErrorMessage(new Error("RPC failed: token_invalidated")),
  "此设备上的 ChatGPT 会话已过期。请重新登录后重试。"
);
assert.equal(
  rc.formatRemoteControlErrorMessage("server already_online"),
  "无法启用远程控制"
);
assert.equal(rc.formatRemoteControlErrorMessage(""), "无法更新远程控制状态");

// 6. All 9 Tauri invoke wrappers hit Track A's exact command names & payload keys
await rc.listRemoteConnections();
await rc.refreshRemoteConnections();
await rc.discoverSshAliases();
await rc.saveSshConnections([]);
await rc.addDiscoveredSshAliases(["dev"]);
await rc.setRemoteConnectionAutoConnect("remote-ssh:dev", true);
await rc.restartRemoteConnection("remote-ssh:dev", "reconnect");
await rc.setRemoteConnectionColor("remote-ssh:dev", "blue");
await rc.setRemoteControlKeepAwake(true, false);

assert.deepEqual(plain(invokeCalls), [
  ["remote_connections_list", null],
  ["remote_connections_refresh", null],
  ["remote_connections_discover_ssh", null],
  ["remote_connections_save_ssh", { connections: [] }],
  ["remote_connections_add_ssh_aliases", { aliases: ["dev"] }],
  ["remote_connections_set_auto_connect", { hostId: "remote-ssh:dev", autoConnect: true }],
  ["remote_connections_restart", { hostId: "remote-ssh:dev", intent: "reconnect" }],
  ["remote_connections_set_color", { hostId: "remote-ssh:dev", color: "blue" }],
  ["remote_connections_set_keep_awake", { enabled: true, remoteControlActive: false }],
]);

// 7. All 7 codex app-server remoteControl/* RPC wrappers
await rc.readRemoteControlStatus();
await rc.enableRemoteControl();
await rc.disableRemoteControl({ ephemeral: true });
await rc.startRemoteControlPairing({ manualCode: true });
await rc.readRemoteControlPairingStatus({ pairingCode: "abc", manualPairingCode: "12345678" });
await rc.listRemoteControlClients({ environmentId: "env-1", limit: 20 });
await rc.revokeRemoteControlClient({ environmentId: "env-1", clientId: "client-1" });

assert.deepEqual(plain(rpcCalls), [
  ["remoteControl/status/read", null],
  ["remoteControl/enable", null],
  ["remoteControl/disable", { ephemeral: true }],
  ["remoteControl/pairing/start", { manualCode: true }],
  ["remoteControl/pairing/status", { pairingCode: "abc", manualPairingCode: "12345678" }],
  ["remoteControl/client/list", { environmentId: "env-1", limit: 20 }],
  ["remoteControl/client/revoke", { environmentId: "env-1", clientId: "client-1" }],
]);

// 8. Routing & decoupling static contract across SettingsView, SkillsMcpView, QuickSearchModal, App.tsx
const settingsSource = fs.readFileSync(
  new URL("../src/components/SettingsView.tsx", import.meta.url),
  "utf8"
);
const quickSearchSource = fs.readFileSync(
  new URL("../src/components/QuickSearchModal.tsx", import.meta.url),
  "utf8"
);
const appSource = fs.readFileSync(
  new URL("../src/App.tsx", import.meta.url),
  "utf8"
);

assert.ok(settingsSource.includes("<RemoteConnectionsSettings"), "SettingsView must render RemoteConnectionsSettings");
assert.ok(!settingsSource.includes("<McpSettings"), "SettingsView must NOT mount McpSettings on connections");
assert.ok(settingsSource.includes('activeSection !== "connections"'), "SettingsView must exclude connections from shared panel-page-header");
assert.ok(settingsSource.includes("/settings/plugins-settings?tab=mcps"), "SettingsView must redirect mcp-settings to plugins-settings?tab=mcps");
assert.ok(!quickSearchSource.includes("连接与 MCP 服务"), "QuickSearchModal must separate Connections and MCP Servers");
assert.ok(quickSearchSource.includes('slug: "mcp-settings"'), "QuickSearchModal must expose MCP Servers redirecting via mcp-settings");
assert.ok(appSource.includes('"remoteControl/status/changed"'), "App.tsx must subscribe to remoteControl/status/changed notification");
assert.ok(appSource.includes('"codex:remote-control-status-changed"'), "App.tsx must broadcast codex:remote-control-status-changed");

console.log("PASS remoteConnections model, 6-rule SSH validation, tab visibility/fallback, 9 Tauri IPCs, 7 remoteControl RPCs, and MCP/Connections routing separation");
