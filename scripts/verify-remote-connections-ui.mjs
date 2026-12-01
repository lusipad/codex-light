import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const compileTs = (file) =>
  ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
  }).outputText;

const flatten = (node) => {
  if (!node || typeof node !== "object") return [];
  return [node, ...(node.children ?? []).flatMap(flatten)];
};

const textOf = (node) => {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  return (node.children ?? []).map(textOf).join("");
};

const flushMicrotasks = async (rounds = 8) => {
  for (let i = 0; i < rounds; i++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
};

function makeSshItem(overrides = {}) {
  return {
    hostId: "remote-ssh:alpha-box",
    displayName: "alpha-box",
    source: "discovered",
    sshAlias: "alpha-box",
    sshHost: "alpha.internal",
    sshPort: 22,
    identity: "~/.ssh/id_ed25519",
    autoConnect: true,
    color: "blue",
    runtime: {
      state: "connected",
      appServerVersion: "0.165.0",
      installedCodexVersion: "0.165.0",
      error: null,
    },
    ...overrides,
  };
}

function makeWslItem(overrides = {}) {
  return {
    hostId: "remote-wsl:Ubuntu-24.04",
    displayName: "WSL: Ubuntu-24.04",
    source: "wsl",
    distro: "Ubuntu-24.04",
    isDefault: true,
    autoConnect: false,
    color: null,
    runtime: {
      state: "disconnected",
      appServerVersion: null,
      installedCodexVersion: null,
      error: null,
    },
    ...overrides,
  };
}

function makeSnapshot(overrides = {}) {
  return {
    platform: "windows",
    sshAvailable: true,
    wslAvailable: true,
    ssh: [],
    wsl: [makeWslItem()],
    keepRemoteControlAwakeWhilePluggedIn: false,
    keepAwakeActive: false,
    onAcPower: true,
    ...overrides,
  };
}

function createHarness(options = {}) {
  const invokeCalls = [];
  const rpcCalls = [];
  const notifications = [];
  const clipboardWrites = [];
  const intervals = new Map();
  let nextIntervalId = 1;
  let focusedId = "initial-trigger";
  const focusableRegistry = new Map([
    [
      "initial-trigger",
      {
        id: "initial-trigger",
        focus() {
          focusedId = "initial-trigger";
        },
      },
    ],
  ]);

  const windowListeners = new Map();
  const documentListeners = new Map();

  const addListener = (map, type, fn) => {
    if (!map.has(type)) map.set(type, new Set());
    map.get(type).add(fn);
  };
  const removeListener = (map, type, fn) => {
    map.get(type)?.delete(fn);
  };

  const mockWindow = {
    addEventListener(type, fn) {
      addListener(windowListeners, type, fn);
    },
    removeEventListener(type, fn) {
      removeListener(windowListeners, type, fn);
    },
    dispatchEvent(event) {
      for (const fn of [...(windowListeners.get(event.type) ?? [])]) {
        fn(event);
      }
      return true;
    },
    setInterval(fn, ms) {
      const id = nextIntervalId++;
      intervals.set(id, { fn, ms });
      return id;
    },
    clearInterval(id) {
      intervals.delete(id);
    },
  };

  const mockDocument = {
    documentElement: {
      getAttribute: (attr) => (attr === "data-theme" ? options.theme ?? "dark" : null),
    },
    get activeElement() {
      return focusableRegistry.get(focusedId) ?? null;
    },
    addEventListener(type, fn) {
      addListener(documentListeners, type, fn);
    },
    removeEventListener(type, fn) {
      removeListener(documentListeners, type, fn);
    },
  };

  class MockCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail ?? null;
    }
  }

  let currentSnapshot = options.snapshot ?? makeSnapshot();
  let currentRcStatus =
    options.rcStatus !== undefined
      ? options.rcStatus
      : {
          status: "disabled",
          serverName: "LUS-PC",
          installationId: "inst-test",
          environmentId: null,
        };
  let currentClients = options.rcClients ?? [];
  let discoverResult = options.discoverResult ?? {
    sshAliases: ["alpha-box", "zeta-box"],
    configExists: true,
  };

  const invokeHandler =
    options.onInvoke ??
    (async (command, args) => {
      invokeCalls.push({ command, args });
      switch (command) {
        case "remote_connections_list":
        case "remote_connections_refresh":
          return currentSnapshot;
        case "remote_connections_discover_ssh":
          return discoverResult;
        case "remote_connections_add_ssh_aliases": {
          const added = (args?.aliases ?? []).map((alias) =>
            makeSshItem({
              hostId: `remote-ssh:${alias}`,
              displayName: alias,
              sshAlias: alias,
              sshHost: `${alias}.internal`,
            })
          );
          currentSnapshot = {
            ...currentSnapshot,
            ssh: [...currentSnapshot.ssh, ...added],
          };
          return currentSnapshot;
        }
        case "remote_connections_save_ssh": {
          const nextSsh = (args?.connections ?? []).map((item) => {
            const prev = currentSnapshot.ssh.find((s) => s.hostId === item.hostId);
            return {
              hostId: item.hostId,
              displayName: item.displayName,
              source: item.source,
              sshAlias: item.alias,
              sshHost: item.hostname ?? prev?.sshHost ?? item.alias ?? "",
              sshPort: item.source === "discovered" ? (prev?.sshPort ?? null) : item.sshPort,
              identity: item.source === "discovered" ? (prev?.identity ?? null) : item.identity,
              autoConnect: prev?.autoConnect ?? false,
              color: prev?.color ?? null,
              runtime: prev?.runtime ?? {
                state: "disconnected",
                appServerVersion: null,
                installedCodexVersion: null,
                error: null,
              },
            };
          });
          currentSnapshot = { ...currentSnapshot, ssh: nextSsh };
          return currentSnapshot;
        }
        case "remote_connections_set_color": {
          currentSnapshot = {
            ...currentSnapshot,
            ssh: currentSnapshot.ssh.map((item) =>
              item.hostId === args?.hostId ? { ...item, color: args?.color ?? null } : item
            ),
          };
          return currentSnapshot;
        }
        case "remote_connections_set_auto_connect": {
          const runtime = options.autoConnectRuntime?.(args?.hostId, args?.autoConnect) ?? {
            state: args?.autoConnect ? "connected" : "disconnected",
            appServerVersion: args?.autoConnect ? "0.165.0" : null,
            installedCodexVersion: args?.autoConnect ? "0.165.0" : null,
            error: null,
          };
          currentSnapshot = {
            ...currentSnapshot,
            ssh: currentSnapshot.ssh.map((item) =>
              item.hostId === args?.hostId
                ? { ...item, autoConnect: Boolean(args?.autoConnect), runtime }
                : item
            ),
            wsl: currentSnapshot.wsl.map((item) =>
              item.hostId === args?.hostId
                ? { ...item, autoConnect: Boolean(args?.autoConnect), runtime }
                : item
            ),
          };
          return { snapshot: currentSnapshot, hostId: args?.hostId, runtime };
        }
        case "remote_connections_restart": {
          const runtime = {
            state: "connected",
            appServerVersion: "0.165.0",
            installedCodexVersion: "0.165.0",
            error: null,
          };
          currentSnapshot = {
            ...currentSnapshot,
            ssh: currentSnapshot.ssh.map((item) =>
              item.hostId === args?.hostId ? { ...item, runtime } : item
            ),
            wsl: currentSnapshot.wsl.map((item) =>
              item.hostId === args?.hostId ? { ...item, runtime } : item
            ),
          };
          return { snapshot: currentSnapshot, hostId: args?.hostId, runtime };
        }
        case "remote_connections_set_keep_awake": {
          if (options.failKeepAwake) {
            throw new Error("disk write denied");
          }
          currentSnapshot = {
            ...currentSnapshot,
            keepRemoteControlAwakeWhilePluggedIn: Boolean(args?.enabled),
            keepAwakeActive: Boolean(args?.enabled && args?.remoteControlActive),
          };
          return {
            enabled: Boolean(args?.enabled),
            active: Boolean(args?.enabled && args?.remoteControlActive),
            onAcPower: true,
          };
        }
        default:
          throw new Error(`Unexpected invoke: ${command}`);
      }
    });

  const rpcHandler =
    options.onRpc ??
    (async (method, params) => {
      rpcCalls.push({ method, params });
      switch (method) {
        case "remoteControl/status/read":
          return currentRcStatus;
        case "remoteControl/enable":
          if (options.enableError) throw new Error(options.enableError);
          currentRcStatus = {
            status: "connected",
            serverName: "LUS-PC",
            installationId: "inst-test",
            environmentId: "env-1",
          };
          return currentRcStatus;
        case "remoteControl/disable":
          currentRcStatus = {
            status: "disabled",
            serverName: "LUS-PC",
            installationId: "inst-test",
            environmentId: null,
          };
          return currentRcStatus;
        case "remoteControl/client/list":
          return { data: currentClients, nextCursor: null };
        case "remoteControl/client/revoke":
          currentClients = currentClients.filter((c) => c.clientId !== params?.clientId);
          return {};
        case "remoteControl/pairing/start":
          return {
            environmentId: "env-1",
            expiresAt: Math.floor(Date.now() / 1000) + 300,
            pairingCode: "pair-token-xyz",
            manualPairingCode: "ABCD-1234",
          };
        case "remoteControl/pairing/status":
          return { claimed: Boolean(options.pairingClaimedOnPoll) };
        default:
          throw new Error(`Unexpected RPC: ${method}`);
      }
    });

  // Hierarchical React hooks runtime supporting nested function components
  const instances = new Map();
  let activeInstance = null;
  let idCounter = 0;
  let dirty = true;
  let pendingEffects = [];
  let tree = null;

  const react = {
    Fragment: "fragment",
    createElement: (type, props, ...children) => ({
      type,
      props: props ?? {},
      children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false),
    }),
    useId() {
      const state = activeInstance;
      const index = state.cursor++;
      if (!(index in state.slots)) {
        state.slots[index] = `rc-id-${++idCounter}`;
      }
      return state.slots[index];
    },
    useState(initial) {
      const state = activeInstance;
      const index = state.cursor++;
      if (!(index in state.slots)) {
        state.slots[index] = typeof initial === "function" ? initial() : initial;
      }
      return [
        state.slots[index],
        (value) => {
          const next = typeof value === "function" ? value(state.slots[index]) : value;
          if (!Object.is(next, state.slots[index])) {
            state.slots[index] = next;
            dirty = true;
          }
        },
      ];
    },
    useRef(initial) {
      const state = activeInstance;
      const index = state.cursor++;
      if (!(index in state.slots)) {
        state.slots[index] = { current: initial };
      }
      return state.slots[index];
    },
    useMemo(factory, deps) {
      const state = activeInstance;
      const index = state.cursor++;
      const prev = state.slots[index];
      if (!prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]))) {
        const value = factory();
        state.slots[index] = { value, deps };
        return value;
      }
      return prev.value;
    },
    useCallback(fn, deps) {
      return react.useMemo(() => fn, deps);
    },
    useEffect(fn, deps) {
      const state = activeInstance;
      const index = state.cursor++;
      const prev = state.effects[index];
      if (!prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]))) {
        pendingEffects.push(() => {
          prev?.cleanup?.();
          state.effects[index] = { deps, cleanup: fn() };
        });
      }
    },
  };

  const bridgeMock = {
    tauriInvoke: invokeHandler,
    callAppServer: rpcHandler,
  };

  const loadModule = (file, localImports) => {
    const mod = { exports: {} };
    vm.runInNewContext(compileTs(file), {
      module: mod,
      exports: mod.exports,
      window: mockWindow,
      document: mockDocument,
      navigator: {
        clipboard: {
          writeText: async (value) => {
            clipboardWrites.push(value);
          },
        },
      },
      CustomEvent: MockCustomEvent,
      Event: MockCustomEvent,
      crypto: { randomUUID: () => "11111111-2222-4333-8444-555555555555" },
      requestAnimationFrame: (cb) => {
        cb();
        return 1;
      },
      cancelAnimationFrame: () => {},
      Date,
      setTimeout,
      clearTimeout,
      console,
      require(name) {
        if (name === "react") return react;
        if (name === "lucide-react") return new Proxy({}, { get: (_, key) => `icon-${String(key)}` });
        if (name.endsWith(".css")) return {};
        if (localImports[name]) return localImports[name];
        throw new Error(`Unexpected import: ${name}`);
      },
    });
    return mod.exports;
  };

  const remoteConnectionsMod = loadModule("src/remoteConnections.ts", {
    "./bridge": bridgeMock,
  });
  const dialogsMod = loadModule("src/components/RemoteConnectionDialogs.tsx", {
    "../remoteConnections": remoteConnectionsMod,
  });
  const settingsMod = loadModule("src/components/RemoteConnectionsSettings.tsx", {
    "../remoteConnections": remoteConnectionsMod,
    "./RemoteConnectionDialogs": dialogsMod,
  });

  let props = {
    connectionIdentity: "conn-1",
    accountIdentity: "acct-1",
    connected: true,
    initialTab: null,
    onNotify: (msg, type) => notifications.push({ msg, type }),
    ...(options.props ?? {}),
  };

  const expand = (node, pathKey = "root") => {
    if (node == null || typeof node !== "object") return node;
    if (typeof node.type === "function") {
      const key = `${pathKey}:${node.type.name || "fn"}:${node.props?.key ?? ""}`;
      let inst = instances.get(key);
      if (!inst) {
        inst = { cursor: 0, slots: [], effects: [] };
        instances.set(key, inst);
      }
      inst.cursor = 0;
      const prevActive = activeInstance;
      activeInstance = inst;
      const componentProps =
        node.children && node.children.length > 0
          ? {
              ...node.props,
              children: node.children.length === 1 ? node.children[0] : node.children,
            }
          : node.props;
      const rendered = node.type(componentProps);
      activeInstance = prevActive;
      return expand(rendered, key);
    }
    if (node.props?.ref && typeof node.props.ref === "object") {
      const refId = node.props["data-testid"] || node.props.id || pathKey;
      const mockEl = {
        id: refId,
        focus() {
          focusedId = refId;
        },
        querySelector() {
          return null;
        },
      };
      node.props.ref.current = mockEl;
      focusableRegistry.set(refId, mockEl);
    }
    return {
      ...node,
      children: (node.children ?? []).map((child, idx) => expand(child, `${pathKey}.${idx}`)),
    };
  };

  const render = () => {
    for (let guard = 0; dirty; guard++) {
      assert.ok(guard < 40, "Render loop guard exceeded");
      dirty = false;
      tree = expand(react.createElement(settingsMod.RemoteConnectionsSettings, props), "root");
      const effectsToRun = pendingEffects.splice(0);
      for (const run of effectsToRun) run();
    }
    return tree;
  };

  const settle = async () => {
    render();
    await flushMicrotasks();
    render();
    await flushMicrotasks();
    render();
  };

  const unmount = () => {
    for (const inst of instances.values()) {
      for (const eff of inst.effects) {
        eff?.cleanup?.();
      }
    }
  };

  const all = () => flatten(render());
  const find = (predicate) => all().find(predicate);
  const findAll = (predicate) => all().filter(predicate);

  return {
    settle,
    render,
    unmount,
    all,
    find,
    findAll,
    text: () => textOf(render()),
    invokeCalls,
    rpcCalls,
    notifications,
    clipboardWrites,
    intervals,
    get focusedId() {
      return focusedId;
    },
    setFocus(id) {
      focusedId = id;
    },
    dispatchWindowEvent(type, detail) {
      mockWindow.dispatchEvent(new MockCustomEvent(type, { detail }));
      dirty = true;
    },
    dispatchWindowKey(key) {
      mockWindow.dispatchEvent({
        type: "keydown",
        key,
        nativeEvent: { isComposing: false, keyCode: 27 },
        preventDefault() {},
        stopPropagation() {},
      });
      dirty = true;
    },
    async runIntervals(msFilter) {
      for (const entry of [...intervals.values()]) {
        if (msFilter == null || entry.ms === msFilter) {
          await entry.fn();
        }
      }
      await settle();
    },
    setProps(patch) {
      props = { ...props, ...patch };
      dirty = true;
    },
    setDiscoverResult(next) {
      discoverResult = next;
    },
  };
}

// ── Test 1: Header, Tabs, Windows/macOS visibility & zero MCP content ────────
{
  const h = createHarness();
  await h.settle();

  const h1 = h.find((n) => n.type === "h1");
  assert.ok(h1, "renders <h1>");
  assert.equal(textOf(h1), "连接");
  assert.doesNotMatch(h.text(), /MCP 服务器|node_repl|添加服务器|openaiDeveloperDocs/);

  const tablist = h.find((n) => n.props.role === "tablist");
  assert.ok(tablist, "renders segmented tablist");
  assert.equal(tablist.props["aria-label"], "连接视图");
  const tabs = h.findAll((n) => n.props.role === "tab");
  assert.deepEqual(
    tabs.map((t) => textOf(t)),
    ["控制此电脑", "控制其他设备", "SSH", "WSL"]
  );
  assert.equal(tabs[0].props["aria-selected"], true);

  // Switch to Control Other Devices and verify Official 178725 setup layout + honest disabled [设置] button (zero custom callout box)
  tabs[1].props.onClick();
  await h.settle();
  const otherDevicesPanel = h.find((n) => n.props["data-testid"] === "rc-panel-access-other-devices");
  assert.ok(otherDevicesPanel, "renders Control Other Devices panel");
  assert.match(h.text(), /可通过此电脑控制的设备/);
  assert.match(h.text(), /从这台计算机访问和控制其他设备/);
  assert.match(h.text(), /远程控制需要可用的 TPM 2\.0；请联系管理员检查 TPM 的可用性和访问权限/);
  assert.doesNotMatch(
    h.text(),
    /remote-control-device-key\.node|浏览器远程控制暂时不可用|当前桌面客户端暂不支持该专有能力/,
    "must NOT render custom explanatory callout banner in Control Other Devices"
  );
  assert.ok(
    flatten(otherDevicesPanel).some(
      (n) => n.type === "svg" && n.props.className === "rc-empty-illustration"
    ),
    "renders Official laptop-to-laptop illustration"
  );
  const disabledSetupBtn = flatten(otherDevicesPanel).find(
    (n) => n.type === "button" && textOf(n) === "设置"
  );
  assert.ok(disabledSetupBtn, "renders Official [设置] button in Control Other Devices");
  assert.equal(disabledSetupBtn.props.disabled, true, "[设置] button is disabled");
  assert.equal(disabledSetupBtn.props["aria-disabled"], "true", "[设置] button has aria-disabled=true");
  assert.equal(
    disabledSetupBtn.props.title,
    "远程控制需要可用的 TPM 2.0，当前客户端暂不支持"
  );
  assert.equal(disabledSetupBtn.props.onClick, undefined, "disabled [设置] button has no fake click handler");
  assert.equal(
    flatten(otherDevicesPanel).find(
      (n) => n.props.role === "note" || String(n.props.className || "").includes("rc-boundary")
    ),
    undefined,
    "zero custom rc-boundary / role=note callout box"
  );
  assert.equal(
    h.find((n) => n.type === "button" && /授权|PIN|添加设备/.test(textOf(n))),
    undefined,
    "must never show fake authorize or fake PIN controls in Control Other Devices"
  );

  h.unmount();
  assert.equal(h.intervals.size, 0, "cleans up 15s refresh interval on unmount");
}

// ── Test 2: Hide WSL tab when wsl empty or non-Windows; honor initialTab ─────
{
  const noWsl = createHarness({
    snapshot: makeSnapshot({ wsl: [] }),
    props: { initialTab: "ssh" },
  });
  await noWsl.settle();
  const tabs = noWsl.findAll((n) => n.props.role === "tab");
  assert.deepEqual(
    tabs.map((t) => textOf(t)),
    ["控制此电脑", "控制其他设备", "SSH"]
  );
  assert.equal(tabs[2].props["aria-selected"], true, "honors initialTab='ssh'");
  noWsl.unmount();

  const macos = createHarness({
    snapshot: makeSnapshot({ platform: "macos", wsl: [makeWslItem()] }),
  });
  await macos.settle();
  const macTabs = macos.findAll((n) => n.props.role === "tab");
  assert.deepEqual(
    macTabs.map((t) => textOf(t)),
    ["控制这台 Mac", "控制其他设备", "SSH"],
    "hides WSL on non-Windows and uses macOS wording"
  );
  macos.unmount();
}

// ── Test 3: SSH Tab — Empty, Discovery, Manual Add, 6-Rule Validation, Color, Details, Edit, Delete, Escape Focus ─
{
  const h = createHarness({
    snapshot: makeSnapshot({ ssh: [] }),
    props: { initialTab: "ssh" },
    autoConnectRuntime: (hostId, autoConnect) =>
      hostId.startsWith("remote-ssh-codex-managed:") && autoConnect
        ? {
            state: "error",
            appServerVersion: null,
            installedCodexVersion: null,
            error: {
              code: "ssh-unreachable",
              message: "ssh: connect to host prod.example.com port 2222: Connection timed out",
            },
          }
        : {
            state: autoConnect ? "connected" : "disconnected",
            appServerVersion: autoConnect ? "0.165.0" : null,
            installedCodexVersion: autoConnect ? "0.165.0" : null,
            error: null,
          },
  });
  await h.settle();

  assert.match(h.text(), /来自此电脑的 SSH 连接/);
  assert.match(h.text(), /通过 SSH 连接到远程设备/);
  assert.doesNotMatch(h.text(), /添加远程项目/);

  // Empty discovery test first
  h.setDiscoverResult({ sshAliases: [], configExists: false });
  h.setFocus("initial-trigger");
  const addBtn = h.find((n) => n.type === "button" && textOf(n) === "添加");
  addBtn.props.onClick();
  await h.settle();
  assert.ok(h.find((n) => n.props["data-testid"] === "ssh-discovery-dialog"));
  assert.match(h.text(), /未发现 SSH 连接/);

  // Escape closes dialog and restores focus
  h.dispatchWindowKey("Escape");
  await h.settle();
  assert.equal(h.find((n) => n.props["data-testid"] === "ssh-discovery-dialog"), undefined);
  assert.equal(h.focusedId, "initial-trigger", "Escape restores previous focus");

  // Reopen with real discovered aliases
  h.setDiscoverResult({ sshAliases: ["zeta-box", "alpha-box"], configExists: true });
  h.find((n) => n.type === "button" && textOf(n) === "添加").props.onClick();
  await h.settle();

  const checkboxes = h.findAll((n) => n.type === "input" && n.props.type === "checkbox");
  assert.deepEqual(
    checkboxes.map((c) => c.props["aria-label"]),
    ["选择 alpha-box", "选择 zeta-box"],
    "sorts discovered aliases alphabetically"
  );
  checkboxes[0].props.onChange();
  await h.settle();

  const discoveryDialog = h.find((n) => n.props["data-testid"] === "ssh-discovery-dialog");
  const saveDiscoveredBtn = flatten(discoveryDialog).find(
    (n) => n.type === "button" && textOf(n) === "添加"
  );
  assert.equal(saveDiscoveredBtn.props.disabled, false);
  saveDiscoveredBtn.props.onClick();
  await h.settle();

  assert.ok(
    h.invokeCalls.some(
      (c) =>
        c.command === "remote_connections_add_ssh_aliases" &&
        JSON.stringify(c.args?.aliases) === JSON.stringify(["alpha-box"])
    )
  );
  assert.ok(h.notifications.some((n) => n.msg === "远程连接已保存" && n.type === "success"));

  // Open SSH add again -> click 手动添加 -> test ALL 6 RNqs validation rules
  h.find((n) => n.type === "button" && textOf(n) === "添加").props.onClick();
  await h.settle();
  // alpha-box already added so only zeta-box remains in discovery
  const remainingBoxes = h.findAll((n) => n.type === "input" && n.props.type === "checkbox");
  assert.deepEqual(remainingBoxes.map((c) => c.props["aria-label"]), ["选择 zeta-box"]);

  h.find((n) => n.type === "button" && textOf(n) === "手动添加").props.onClick();
  await h.settle();
  assert.ok(h.find((n) => n.props["data-testid"] === "ssh-editor-dialog"));

  const submitForm = async () => {
    const form = h.find((n) => n.type === "form");
    form.props.onSubmit({ preventDefault() {} });
    await h.settle();
  };

  // Rule 1 & 2: empty displayName + empty sshHost
  await submitForm();
  let errText = textOf(h.find((n) => n.props["data-testid"] === "ssh-form-errors"));
  assert.match(errText, /显示名称为必填项/);
  assert.match(errText, /必须填写主机名/);

  // Rule 3: non-integer port + Rule 5: identity auth with empty path + Rule 6: duplicate displayName
  h.find((n) => n.props.id === "rc-ssh-display-name").props.onChange({ target: { value: "alpha-box" } });
  h.find((n) => n.props.id === "rc-ssh-host").props.onChange({ target: { value: "ubuntu@prod.example.com" } });
  h.find((n) => n.props.id === "rc-ssh-port").props.onChange({ target: { value: "abc" } });
  h.find((n) => n.props.role === "radio" && textOf(n) === "身份文件").props.onClick();
  await submitForm();
  errText = textOf(h.find((n) => n.props["data-testid"] === "ssh-form-errors"));
  assert.match(errText, /使用此显示名称的连接已存在/);
  assert.match(errText, /SSH 端口必须是整数/);
  assert.match(errText, /必须填写身份文件路径/);

  // Rule 4: out-of-range port
  h.find((n) => n.props.id === "rc-ssh-port").props.onChange({ target: { value: "70000" } });
  await submitForm();
  errText = textOf(h.find((n) => n.props["data-testid"] === "ssh-form-errors"));
  assert.match(errText, /SSH 端口必须在 1 到 65535 之间/);

  // Pick color `蓝色` from 8-color picker
  h.find((n) => n.props["aria-label"] === "更改连接颜色").props.onClick();
  await h.settle();
  const colorPopover = h.find((n) => n.props["data-testid"] === "ssh-color-popover");
  assert.ok(colorPopover, "opens 8-color picker popover");
  const swatches = flatten(colorPopover).filter((n) => n.props.role === "radio");
  assert.equal(swatches.length, 8, "renders all 8 official host colors");
  swatches.find((s) => s.props["aria-label"] === "蓝色").props.onClick();
  await h.settle();

  // Fix fields and save
  h.find((n) => n.props.id === "rc-ssh-display-name").props.onChange({ target: { value: "Prod Box" } });
  h.find((n) => n.props.id === "rc-ssh-port").props.onChange({ target: { value: "2222" } });
  h.find((n) => n.props.id === "rc-ssh-identity").props.onChange({ target: { value: "~/.ssh/id_ed25519" } });
  await submitForm();

  assert.ok(h.invokeCalls.some((c) => c.command === "remote_connections_save_ssh"));
  assert.ok(h.invokeCalls.some((c) => c.command === "remote_connections_set_color" && c.args?.color === "blue"));
  assert.ok(
    h.notifications.some((n) => n.msg === "已保存 Prod Box，但未能通过 SSH 连接" && n.type === "error"),
    "honestly reports save-ok but SSH connect failure"
  );
  assert.match(h.text(), /SSH 连接失败/);

  // Open row action menu on alpha-box -> verify items & Details copy -> Edit alias disabled -> Delete
  h.find((n) => n.props["aria-label"] === "alpha-box 操作").props.onClick();
  await h.settle();
  const menuItems = h.findAll((n) => n.props.role === "menuitem").map(textOf);
  assert.deepEqual(menuItems, ["详情", "编辑连接", "重启连接", "删除"]);
  assert.equal(menuItems.some((m) => m.includes("项目")), false, "no fake Add remote project item");

  // Open Details dialog & click to copy host
  h.find((n) => n.props.role === "menuitem" && textOf(n) === "详情").props.onClick();
  await h.settle();
  const detailsDialog = h.find((n) => n.props["data-testid"] === "connection-details-dialog");
  assert.ok(detailsDialog);
  const detailsText = textOf(detailsDialog);
  assert.match(detailsText, /别名.*alpha-box/);
  assert.match(detailsText, /主机.*alpha-box\.internal/);
  assert.match(detailsText, /端口.*22/);
  assert.match(detailsText, /身份文件.*~\/\.ssh\/id_ed25519/);
  assert.match(detailsText, /版本.*0\.165\.0/);

  const copyHostBtn = flatten(detailsDialog).find(
    (n) => n.type === "button" && n.props["aria-label"] === "复制主机：alpha-box.internal"
  );
  copyHostBtn.props.onClick();
  await h.settle();
  assert.deepEqual(h.clipboardWrites, ["alpha-box.internal"]);
  assert.ok(h.notifications.some((n) => n.msg === "已复制到剪贴板"));

  // Click edit button in details header -> discovered alias input must be disabled
  flatten(detailsDialog)
    .find((n) => n.type === "button" && n.props["aria-label"] === "编辑连接")
    .props.onClick();
  await h.settle();
  assert.equal(h.find((n) => n.props.id === "rc-ssh-host").props.disabled, true);
  h.find((n) => n.type === "button" && textOf(n) === "取消").props.onClick();
  await h.settle();

  // Delete alpha-box
  h.find((n) => n.props["aria-label"] === "alpha-box 操作").props.onClick();
  await h.settle();
  h.find((n) => n.props.role === "menuitem" && textOf(n) === "删除").props.onClick();
  await h.settle();
  assert.equal(h.find((n) => n.props["data-testid"] === "connection-row-remote-ssh:alpha-box"), undefined);

  // Edit managed SSH connection (Prod Box -> Prod Box Renamed) & click reconnect
  h.find((n) => n.props["aria-label"] === "Prod Box 操作").props.onClick();
  await h.settle();
  h.find((n) => n.props.role === "menuitem" && textOf(n) === "编辑连接").props.onClick();
  await h.settle();
  assert.equal(h.find((n) => n.props.id === "rc-ssh-host").props.disabled, false);
  h.find((n) => n.props.id === "rc-ssh-display-name").props.onChange({ target: { value: "Prod Box Renamed" } });
  await submitForm();
  assert.match(h.text(), /Prod Box Renamed/);

  // Toggle SSH connect switch off & restart
  const prodSwitch = h.find(
    (n) => n.props.role === "switch" && n.props["aria-label"] === "连接 Prod Box Renamed"
  );
  assert.ok(prodSwitch);
  prodSwitch.props.onClick();
  await h.settle();
  assert.ok(
    h.invokeCalls.some((c) => c.command === "remote_connections_set_auto_connect" && c.args?.autoConnect === false)
  );

  // Check SSH & WSL loading states when initial list invoke is pending
  let resolveSlowList;
  const slowSsh = createHarness({
    props: { initialTab: "ssh" },
    onInvoke: (cmd) =>
      cmd === "remote_connections_list"
        ? new Promise((r) => {
            resolveSlowList = r;
          })
        : Promise.resolve(makeSnapshot()),
  });
  slowSsh.render();
  assert.match(slowSsh.text(), /正在加载 SSH 连接…/);
  resolveSlowList(makeSnapshot());
  await slowSsh.settle();
  slowSsh.unmount();

  let resolveSlowWsl;
  const slowWsl = createHarness({
    props: { initialTab: "wsl" },
    onInvoke: (cmd) =>
      cmd === "remote_connections_list"
        ? new Promise((r) => {
            resolveSlowWsl = r;
          })
        : Promise.resolve(makeSnapshot()),
  });
  slowWsl.render();
  assert.match(slowWsl.text(), /正在加载 WSL 连接…/);
  resolveSlowWsl(makeSnapshot());
  await slowWsl.settle();
  slowWsl.unmount();

  h.unmount();
}

// ── Test 4: WSL Tab — No Add/Edit/Delete, WSL update tooltip & details ───────
{
  const h = createHarness({
    props: { initialTab: "wsl" },
    snapshot: makeSnapshot({
      wsl: [
        makeWslItem({
          autoConnect: true,
          runtime: {
            state: "error",
            appServerVersion: null,
            installedCodexVersion: "0.139.0",
            error: {
              code: "update-required",
              message: "CLI too old",
              currentVersion: "0.139.0",
              minRequiredVersion: "0.141.0",
            },
          },
        }),
      ],
    }),
  });
  await h.settle();

  const panel = h.find((n) => n.props["data-testid"] === "rc-panel-wsl");
  assert.ok(panel);
  assert.match(textOf(panel), /WSL 连接/);
  assert.equal(
    flatten(panel).find((n) => n.type === "button" && textOf(n) === "添加"),
    undefined,
    "WSL tab must NOT have an Add button"
  );
  assert.match(textOf(panel), /需要更新/);
  assert.match(textOf(panel), /更新 CLI 版本/);

  // Open inline update tooltip
  h.find((n) => n.props["aria-label"] === "更新详情").props.onClick();
  await h.settle();
  const tooltip = h.find((n) => n.props.role === "tooltip");
  assert.equal(
    textOf(tooltip),
    "打开你的 WSL 发行版，并将 Codex CLI 更新到 0.141.0 或更高版本。当前已安装：0.139.0"
  );

  // Open WSL row menu -> strictly NO 编辑连接 or 删除
  h.find((n) => n.props["aria-label"] === "WSL: Ubuntu-24.04 操作").props.onClick();
  await h.settle();
  const wslMenuItems = h.findAll((n) => n.props.role === "menuitem").map(textOf);
  assert.deepEqual(wslMenuItems, ["详情", "重启连接"]);

  // Open WSL details -> shows 发行版, NO edit button
  h.find((n) => n.props.role === "menuitem" && textOf(n) === "详情").props.onClick();
  await h.settle();
  const details = h.find((n) => n.props["data-testid"] === "connection-details-dialog");
  assert.match(textOf(details), /发行版.*Ubuntu-24\.04/);
  assert.equal(
    flatten(details).find((n) => n.props["aria-label"] === "编辑连接"),
    undefined,
    "WSL details must NOT have an Edit button"
  );

  h.unmount();
}

// ── Test 5: Control This PC — RPCs, token_invalidated error, live event, pairing, revoke, keep-awake rollback ─
{
  const h = createHarness({
    enableError: "token_invalidated: session expired",
    failKeepAwake: true,
    pairingClaimedOnPoll: true,
    rcClients: [
      {
        clientId: "client-iphone",
        displayName: "iPhone 16 Pro",
        deviceModel: "iPhone17,1",
        deviceType: "phone",
        platform: "iOS",
        lastSeenAt: 1764540000,
      },
    ],
  });
  await h.settle();

  assert.ok(h.rpcCalls.some((c) => c.method === "remoteControl/status/read"));
  assert.match(h.text(), /可控制此电脑的设备/);
  assert.match(h.text(), /通过手机或其他设备控制此电脑/);
  assert.match(h.text(), /其他设置/);
  assert.match(h.text(), /允许发现并控制此设备/);
  assert.match(h.text(), /使此电脑保持唤醒/);

  // Click 设置 -> enableRemoteControl fails with token_invalidated -> honest mapped error, never fakes connected
  h.find((n) => n.type === "button" && textOf(n) === "设置").props.onClick();
  await h.settle();
  assert.match(h.text(), /此设备上的 ChatGPT 会话已过期。请重新登录后重试。/);
  assert.equal(
    h.find((n) => n.props["data-testid"] === "rc-allow-connections-row"),
    undefined,
    "must not fake managed/connected state when enable fails"
  );

  // Toggle 使此电脑保持唤醒 -> fails -> rolls back aria-checked to false + shows toast
  const keepAwakeSwitch = h.find(
    (n) => n.props.role === "switch" && n.props["aria-label"] === "使此电脑保持唤醒"
  );
  assert.equal(keepAwakeSwitch.props["aria-checked"], false);
  keepAwakeSwitch.props.onClick();
  await h.settle();
  assert.equal(
    h.find((n) => n.props.role === "switch" && n.props["aria-label"] === "使此电脑保持唤醒").props[
      "aria-checked"
    ],
    false,
    "rolls back keep-awake switch on failure"
  );
  assert.ok(h.notifications.some((n) => n.msg === "无法保存防休眠设置" && n.type === "error"));

  // Dispatch live remoteControl/status/changed -> transitions to managed view + lists clients
  h.dispatchWindowEvent("codex:remote-control-status-changed", {
    status: "connected",
    serverName: "LUS-PC",
    installationId: "inst-test",
    environmentId: "env-1",
  });
  await h.settle();
  assert.ok(h.find((n) => n.props["data-testid"] === "rc-allow-connections-row"));
  assert.ok(
    h.rpcCalls.some(
      (c) => c.method === "remoteControl/client/list" && c.params?.environmentId === "env-1"
    )
  );
  assert.match(h.text(), /iPhone 16 Pro/);
  assert.match(h.text(), /上次连接时间/);

  // Revoke client access
  h.find((n) => n.type === "button" && textOf(n) === "撤销访问权限").props.onClick();
  await h.settle();
  assert.ok(
    h.rpcCalls.some(
      (c) =>
        c.method === "remoteControl/client/revoke" &&
        c.params?.environmentId === "env-1" &&
        c.params?.clientId === "client-iphone"
    )
  );
  assert.ok(h.notifications.some((n) => n.msg === "已撤销设备访问权限" && n.type === "success"));
  assert.match(h.text(), /添加设备以远程控制此电脑/);

  // Start pairing -> displays manualPairingCode -> 3s poll claims pairing
  h.find((n) => n.type === "button" && textOf(n) === "添加").props.onClick();
  await h.settle();
  assert.ok(h.rpcCalls.some((c) => c.method === "remoteControl/pairing/start"));
  const pairingDialog = h.find((n) => n.props["data-testid"] === "remote-control-pairing-dialog");
  assert.ok(pairingDialog);
  assert.equal(
    textOf(flatten(pairingDialog).find((n) => n.props["data-testid"] === "remote-control-pairing-code")),
    "ABCD-1234"
  );

  await h.runIntervals(3000);
  assert.ok(h.rpcCalls.some((c) => c.method === "remoteControl/pairing/status"));
  assert.match(h.text(), /设备已成功配对/);

  h.unmount();
}

// ── Test 6: CSS Light & Dark Theme Switch Contrast & Responsive Breakpoints ──
{
  const css = fs.readFileSync("src/components/RemoteConnectionsSettings.css", "utf8");
  assert.match(css, /\.remote-connections-settings\s*\{/);
  assert.match(css, /\[data-theme="light"\]\s+\.remote-connections-settings\s*\{/);
  assert.match(css, /\.rc-switch\[aria-checked="true"\]\s*\{/);
  assert.match(css, /\[data-theme="light"\]\s+\.rc-switch\[aria-checked="false"\]\s*\{/);
  assert.match(css, /\.rc-details-label\s*\{[^}]*flex:\s*0 0 auto;[^}]*white-space:\s*nowrap;/s);
  assert.match(css, /\.rc-details-value-cell\s*\{[^}]*flex:\s*1 1 auto;[^}]*min-width:\s*0;[^}]*max-width:\s*none;/s);
  assert.match(css, /\.rc-details-copy-btn\s*\{[^}]*margin:\s*0;/s);
  assert.doesNotMatch(css, /\.rc-boundary-note|\.rc-boundary-state|--rc-note-/);
  assert.match(css, /@media\s*\(max-width:\s*680px\)/);
  assert.match(css, /@media\s*\(max-width:\s*560px\)/);
}

console.log(
  "PASS RemoteConnectionsSettings UI parity suite: header/tabs/platform visibility, zero MCP leakage, SSH discovery + manual add/edit + all 6 RNqs validations + 8-color picker + details clipboard copy + delete + Escape focus restore, WSL auto-discovered read-only rules + update tooltip, Control This PC live RPCs/events/pairing/revoke/keep-awake rollback, Control Other Devices Official 178725 disabled [设置] setup layout with zero custom callout box, and dark/light CSS contrast."
);
