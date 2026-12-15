import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import vm from "node:vm";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const source = fs.readFileSync("src/components/SettingsView.tsx", "utf8");
for (const prefix of ["computerUseEnabled", "computerUseScope", "computerUseAllowlist", "computerUseRequireConfirm",
  "computerUsePlaySound", "appshotsEnabled", "appshotsRouteMode", "appshotsIncludeOffscreen", "appshotsHotkey",
  "browserUseEnabled", "browserUseHeadless", "browserUseCdpPort", "browserUseAutoDownload", "browserUseWebMcp"]) {
  assert.ok(!source.includes(prefix), `remove ineffective ${prefix}`);
}
const settingsAst = ts.createSourceFile("SettingsView.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let headerCondition;
function findHeader(node) {
  if (ts.isJsxExpression(node) && node.expression && ts.isBinaryExpression(node.expression)
    && node.expression.getText(settingsAst).includes('className="panel-page-header"')) headerCondition = node.expression.left;
  ts.forEachChild(node, findHeader);
}
findHeader(settingsAst); assert.ok(headerCondition);
for (const [activeSection, expected] of [["appshots", false], ["general-settings", true], ["codex-cloud", false], ["plugins-settings", false]]) {
  assert.equal(vm.runInNewContext(headerCondition.getText(settingsAst), { activeSection }), expected,
    `generic header must not duplicate the dedicated ${activeSection} page heading`);
}
const exports = {};
const settings = { available: true, configuredHotkey: "DoubleAlt", destination: "automatic", onHotkeyChange() {}, onDestinationChange() {} };
let hookProps;
const slots = [];
let cursor = 0;
let effects = [];
let invokeImpl = async () => { throw Error("unexpected invoke"); };
const react = {
  createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity) }),
  useState(initial) {
    const i = cursor++;
    if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial;
    return [slots[i], value => { slots[i] = typeof value === "function" ? value(slots[i]) : value; }];
  },
  useRef(initial) {
    const i = cursor++;
    return slots[i] ??= { current: initial };
  },
  useCallback(fn) { return fn; },
  useEffect(fn) { effects.push(fn); },
};
vm.runInNewContext(ts.transpileModule(fs.readFileSync("src/components/ControlCapabilitySettings.tsx", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
}).outputText, { exports, require: name => {
  if (name === "../useAppshotsSettings") return { useAppshotsSettings: props => { hookProps = props; return settings; } };
  if (name === "./AppshotsSettings") return { AppshotsSettingsView: "AppshotsSettingsView" };
  if (name === "../bridge") return { tauriInvoke: (command, args) => invokeImpl(command, args) };
  if (name === "lucide-react") return new Proxy({}, { get: (_, key) => String(key) });
  if (name.endsWith(".css")) return {};
  assert.equal(name, "react");
  return react;
} });
const nodes = node => node && typeof node === "object" ? [node, ...node.children.flatMap(nodes)] : [];
const text = node => typeof node === "string" || typeof node === "number" ? String(node) : (node?.children || []).map(text).join("");
const flush = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
let authorizedApps = [
  { appId: "process:c:\\windows\\system32\\notepad.exe", processName: "notepad.exe", displayName: "Notepad", grantedAt: "2026-11-29T00:00:00Z" },
];
let browserPrefs = { enabled: false, showFullUrl: false, webmcpEnabled: false };
const calls = [];
invokeImpl = async (command, args) => {
  calls.push({ command, args });
  if (command === "computer_use_service_info") {
    return {
      engine: "codex-win32-uia", protocolVersion: 1, platform: "windows", supported: true,
      emergencyStopped: false, callerElevated: false, callerIntegrity: "medium", authorizedApps: structuredClone(authorizedApps),
      capabilities: ["service_info", "list_windows", "get_window_state", "click", "press_key", "type_text"],
    };
  }
  if (command === "computer_use_revoke_app") {
    authorizedApps = authorizedApps.filter(a => a.appId !== args.appId);
    return structuredClone(authorizedApps);
  }
  if (command === "browser_service_info") {
    return {
      engine: "webview2-child", supported: true, isolatedProfile: true,
      profileDir: "C:\\tmp\\isolated-codex-home\\browser-profile",
      activeTabId: "browser-1", openTabIds: ["browser-1"], openTabCount: 1, globalHidden: false,
      capabilities: ["isolated-profile", "navigation-whitelist", "bounds-sync", "overlay-occlusion", "clear-browsing-data", "redacted-snapshot"],
    };
  }
  if (command === "browser_use_preferences_read") {
    return structuredClone(browserPrefs);
  }
  if (command === "browser_use_preferences_write") {
    browserPrefs = structuredClone(args.preferences);
    return structuredClone(browserPrefs);
  }
  if (command === "browser_clear_data") {
    return {
      cleared: true,
      method: "webview-clear-all-browsing-data",
      profileDir: "C:\\tmp\\isolated-codex-home\\browser-profile",
    };
  }
  throw Error(`unexpected command: ${command}`);
};
const renderComputer = () => {
  cursor = 0;
  effects = [];
  return exports.ComputerUseSettings({});
};
let computer = renderComputer();
const cleanupComputer = effects[0]();
await flush();
computer = renderComputer();
assert.equal(computer.props["data-testid"], "computer-use-settings");
assert.match(text(computer), /始终允许的应用/);
assert.match(text(computer), /点击提示音/);
assert.match(text(computer), /控制/);
assert.doesNotMatch(text(computer), /codex-win32-uia|原生引擎与安全控制|锁屏操作/, "strips Win32 debug dashboard and macOS lock-screen");
assert.equal(nodes(computer).some(n => n.props.id === "computer-use-emergency-stop"), false, "strips emergency stop debug control");
assert.equal(nodes(computer).filter(n => n.props["data-testid"] === "computer-use-allowlist-row").length, 1);
assert.equal(nodes(computer).find(n => n.props.id === "computer-use-click-sound").props.disabled, true, "click sound is honestly disabled");
const computerSwitches = nodes(computer).filter(n => n.props.role === "switch");
assert.ok(computerSwitches.length >= 2 && computerSwitches.every(n => n.props.disabled === true), "Word/PowerPoint controls are honestly disabled");
// Revoke requires official confirmation dialog before calling computer_use_revoke_app
const mockClickEvent = { currentTarget: { focus() {} } };
nodes(computer).find(n => n.props["data-testid"] === "computer-use-revoke-app").props.onClick(mockClickEvent);
await flush(); computer = renderComputer();
assert.ok(!calls.some(c => c.command === "computer_use_revoke_app"), "revoke waits for confirmation");
nodes(computer).find(n => n.props.id === "computer-use-remove-app-cancel").props.onClick();
await flush(); computer = renderComputer();
assert.ok(!calls.some(c => c.command === "computer_use_revoke_app"), "cancel does not revoke");
nodes(computer).find(n => n.props["data-testid"] === "computer-use-revoke-app").props.onClick(mockClickEvent);
await flush(); computer = renderComputer();
await nodes(computer).find(n => n.props.id === "computer-use-remove-app-confirm").props.onClick();
await flush(); computer = renderComputer();
assert.ok(calls.some(c => c.command === "computer_use_revoke_app"));
assert.equal(nodes(computer).filter(n => n.props["data-testid"] === "computer-use-allowlist-row").length, 0);
assert.match(text(computer), /暂无/);
cleanupComputer();
slots.length = 0;
const renderBrowser = () => {
  cursor = 0;
  effects = [];
  return exports.BrowserUseSettings();
};
let browser = renderBrowser();
const cleanupBrowser = effects[0]();
await flush();
browser = renderBrowser();
assert.equal(browser.props["data-testid"], "browser-use-settings");
assert.doesNotMatch(text(browser), /webview2-child|安全隔离与能力边界|隔离浏览器运行时/, "strips WebView2 engineering debug prose");
for (const section of ["常规", "自动填充和密码", "下载", "扩展程序", "浏览器权限"]) {
  assert.ok(text(browser).includes(section), `renders official Browser Use section: ${section}`);
}
const browserSwitches = nodes(browser).filter(n => n.props.role === "switch");
assert.ok(browserSwitches.length >= 4, "renders all browser switches");
const enabledSwitch = nodes(browser).find(n => n.props.id === "browser-use-enabled-switch");
assert.ok(enabledSwitch && !enabledSwitch.props.disabled, "Browser Use master switch is enabled");
assert.equal(enabledSwitch.props["aria-checked"], false);
await enabledSwitch.props.onClick();
await flush();
browser = renderBrowser();
assert.ok(calls.some(c => c.command === "browser_use_preferences_write" && c.args?.preferences?.enabled === true), "Browser Use switch persists via browser_use_preferences_write");
assert.equal(nodes(browser).find(n => n.props.id === "browser-use-enabled-switch").props["aria-checked"], true);
const unsupportedBrowserSwitches = nodes(browser).filter(
  n => n.props.role === "switch" && !["browser-use-enabled-switch", "browser-show-full-url-switch", "browser-webmcp-switch"].includes(n.props.id)
);
assert.ok(unsupportedBrowserSwitches.length >= 2 && unsupportedBrowserSwitches.every(n => n.props.disabled === true), "truly unsupported browser switches remain honestly disabled");
await nodes(browser).find(node => node.props.id === "browser-clear-data").props.onClick();
await flush();
browser = renderBrowser();
assert.ok(!calls.some(c => c.command === "browser_clear_data"), "clear data must require confirmation");
assert.ok(nodes(browser).some(node => node.props.id === "browser-clear-data-confirm-dialog"), "confirmation dialog visible");
nodes(browser).find(node => node.props.id === "browser-clear-data-confirm-cancel").props.onClick();
await flush();
browser = renderBrowser();
assert.ok(!calls.some(c => c.command === "browser_clear_data"), "cancel must not clear data");
nodes(browser).find(node => node.props.id === "browser-clear-data").props.onClick();
await flush();
browser = renderBrowser();
await nodes(browser).find(node => node.props.id === "browser-clear-data-confirm-submit").props.onClick();
await flush();
browser = renderBrowser();
assert.ok(calls.some(c => c.command === "browser_clear_data"));
assert.ok(nodes(browser).some(node => node.props["data-testid"] === "browser-clear-notice" && node.props.role === "status"));
cleanupBrowser();
const shot = exports.AppshotsSettings({ scope: "settings-scope", connected: true });
assert.equal(shot.type, "AppshotsSettingsView"); assert.equal(shot.props.configuredHotkey, "DoubleAlt");
assert.equal(shot.props.onHotkeyChange, settings.onHotkeyChange);
assert.equal(hookProps.scope, "settings-scope"); assert.equal(hookProps.connected, true);
assert.ok(source.includes('connected={appServerStatus.connected}'));
assert.ok(source.includes('onManagePlugins={() => setActiveSection("plugins-settings")}'));
for (const slug of ["computer-use", "appshots", "browser-use"]) {
  assert.ok(source.includes(`activeSection === "${slug}" &&`));
  assert.ok(!source.includes("handleSaveVisual"));
}
const native = fs.readFileSync("src-tauri/src/lib.rs", "utf8");
assert.ok(native.includes('.env("CODEX_APPSHOT_OUTPUT", &out_path)'));
assert.ok(!native.includes('out_path_str.replace'));
assert.ok(native.includes('uuid::Uuid::new_v4()'));
assert.ok(native.includes('tauri::image::Image::from_bytes'));
console.log("PASS CS01-CS03: actual capability JSX, Appshots real-state delegation, plugin callback and no ineffective preference controls; screenshot path is passed as environment data, output uniquely named and decoded before attachment");
if (process.platform === "win32") {
  // Exercise the production shell script with a 1x1 fixture, never reading the screen.
  const literal = native.match(/let ps_script\s*=\s*"([\s\S]*?)";/)[1];
  const script = literal.replace(/\\\r?\n\s*/g, "")
    .replace("$screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds;", "$screen = New-Object System.Drawing.Rectangle 0, 0, 1, 1;")
    .replace("$graphics.CopyFromScreen($screen.Location, [System.Drawing.Point]::Empty, $screen.Size);", "");
  assert.ok(!script.includes("PrimaryScreen") && !script.includes("CopyFromScreen"));
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "codex-appshot-fixture-"));
  const output = path.join(directory, "quote ' 中文 $() ` ;.png");
  try {
    const run = value => spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", value], {
      env: { ...process.env, CODEX_APPSHOT_OUTPUT: output }, encoding: "utf8", windowsHide: true,
    });
    const success = run(script);
    assert.equal(success.status, 0, success.stderr);
    const image = fs.readFileSync(output);
    assert.equal(image.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(image.readUInt32BE(16), 1);
    assert.equal(image.readUInt32BE(20), 1);
    fs.unlinkSync(output);
    const failure = run(script.replace("$bitmap.Save($env:CODEX_APPSHOT_OUTPUT, [System.Drawing.Imaging.ImageFormat]::Png);", "throw 'fixture capture failure';"));
    assert.notEqual(failure.status, 0);
    assert.ok(!fs.existsSync(output));
    console.log("PASS CS04 production PowerShell fixture: special-character output path produces a valid 1x1 PNG; capture errors exit nonzero, no stale output; no desktop capture");
  } finally {
    if (fs.existsSync(output)) fs.unlinkSync(output);
    fs.rmdirSync(directory);
  }
}
