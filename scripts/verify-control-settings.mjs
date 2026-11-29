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
  assert.equal(name, "react");
  return react;
} });
const nodes = node => node && typeof node === "object" ? [node, ...node.children.flatMap(nodes)] : [];
const text = node => typeof node === "string" || typeof node === "number" ? String(node) : (node?.children || []).map(text).join("");
const flush = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
let opened = 0;
let emergencyStopped = false;
let authorizedApps = [];
const mockWindows = [
  {
    hwnd: "1001", pid: 2001, creationTime: "134087123456789123", processName: "notepad.exe",
    processPath: "C:\\Windows\\System32\\notepad.exe", appId: "process:c:\\windows\\system32\\notepad.exe",
    title: "Test Note - Notepad", rect: { x: 10, y: 20, width: 640, height: 480 }, elevated: false, authorized: false,
  },
  {
    hwnd: "1002", pid: 2002, creationTime: "134087123456789999", processName: "taskmgr.exe",
    processPath: "C:\\Windows\\System32\\taskmgr.exe", appId: "process:c:\\windows\\system32\\taskmgr.exe",
    title: "Task Manager", rect: { x: 30, y: 40, width: 800, height: 600 }, elevated: true, authorized: false,
  },
];
const calls = [];
invokeImpl = async (command, args) => {
  calls.push({ command, args });
  if (command === "computer_use_service_info") {
    return {
      engine: "codex-win32-uia", protocolVersion: 1, platform: "windows", supported: true,
      emergencyStopped, callerElevated: false, callerIntegrity: "medium", authorizedApps: structuredClone(authorizedApps),
      capabilities: ["service_info", "list_windows", "get_window_state", "click", "press_key", "type_text"],
    };
  }
  if (command === "computer_use_list_windows") {
    const allowed = new Set(authorizedApps.map(a => a.appId));
    return mockWindows.map(w => ({ ...w, authorized: !w.elevated && allowed.has(w.appId) }));
  }
  if (command === "computer_use_grant_app") {
    authorizedApps = [...authorizedApps.filter(a => a.appId !== args.appId), {
      appId: args.appId, processName: args.processName, displayName: args.displayName, grantedAt: "2026-11-29T00:00:00Z",
    }];
    return structuredClone(authorizedApps);
  }
  if (command === "computer_use_revoke_app") {
    authorizedApps = authorizedApps.filter(a => a.appId !== args.appId);
    return structuredClone(authorizedApps);
  }
  if (command === "computer_use_emergency_stop") {
    emergencyStopped = true;
    return invokeImpl("computer_use_service_info");
  }
  if (command === "computer_use_clear_stop") {
    emergencyStopped = false;
    return invokeImpl("computer_use_service_info");
  }
  if (command === "computer_use_get_window_state") {
    return {
      window: mockWindows[0], width: 640, height: 480, captureSource: "wgc",
      screenshotDataUrl: "data:image/png;base64,iVBORw0KGgo=",
      elements: [{ index: 0, controlType: "Edit", name: "Password", automationId: "pwd", value: "leak-attempt", isPassword: true, isEnabled: true, isOffscreen: false, rect: { x: 20, y: 40, width: 120, height: 24 } }],
      truncated: false,
    };
  }
  if (command === "browser_service_info") {
    return {
      engine: "webview2-child", supported: true, isolatedProfile: true,
      profileDir: "C:\\tmp\\isolated-codex-home\\browser-profile",
      activeTabId: "browser-1", openTabIds: ["browser-1"], openTabCount: 1, globalHidden: false,
      capabilities: ["isolated-profile", "navigation-whitelist", "bounds-sync", "overlay-occlusion", "clear-browsing-data", "redacted-snapshot"],
    };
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
  return exports.ComputerUseSettings({ onManagePlugins: () => opened++ });
};
let computer = renderComputer();
const cleanupComputer = effects[0]();
await flush();
computer = renderComputer();
assert.ok(nodes(computer).some(node => node.props.id === "computer-use-status" && node.props.role === "status"));
assert.match(text(computer), /codex-win32-uia/);
const manageBtn = nodes(computer).find(node => node.props.id === "computer-use-manage-plugins");
manageBtn.props.onClick(); assert.equal(opened, 1);
const windowRows = nodes(computer).filter(node => node.props["data-testid"] === "computer-use-window-row");
assert.equal(windowRows.length, 2);
// Elevated window must disable both preview and grant controls
const elevatedRow = windowRows.find(node => node.props["data-elevated"] === "true");
for (const btn of nodes(elevatedRow).filter(n => n.type === "button")) {
  assert.equal(btn.props.disabled, true, "elevated window controls must be disabled");
}
// Grant normal app -> appears in allowlist -> revoke clears allowlist
const normalRow = windowRows.find(node => node.props["data-elevated"] === "false");
await nodes(normalRow).find(n => n.props["data-testid"] === "computer-use-toggle-auth").props.onClick();
await flush(); computer = renderComputer();
assert.equal(nodes(computer).filter(n => n.props["data-testid"] === "computer-use-allowlist-row").length, 1);
// Preview window renders screenshot + redacts password elements and preserves 64-bit string IDs
await nodes(computer).find(n => n.props["data-testid"] === "computer-use-preview-window" && !n.props.disabled).props.onClick();
await flush(); computer = renderComputer();
const previewCall = calls.find(c => c.command === "computer_use_get_window_state");
assert.equal(previewCall.args.window.hwnd, "1001");
assert.equal(previewCall.args.window.creationTime, "134087123456789123");
assert.ok(nodes(computer).some(n => n.props["data-testid"] === "computer-use-preview-image"));
assert.match(text(computer), /\[REDACTED\]/);
assert.doesNotMatch(text(computer), /leak-attempt/);
// Emergency stop clears preview and flips status; resume restores ready state
await nodes(computer).find(n => n.props.id === "computer-use-emergency-stop").props.onClick();
await flush(); computer = renderComputer();
assert.match(text(computer), /引擎已紧急停止/);
assert.equal(nodes(computer).some(n => n.props["data-testid"] === "computer-use-preview"), false);
await nodes(computer).find(n => n.props.id === "computer-use-emergency-stop").props.onClick();
await flush(); computer = renderComputer();
assert.match(text(computer), /原生引擎已就绪/);
// Revoke allowlist entry
await nodes(computer).find(n => n.props["data-testid"] === "computer-use-revoke-app").props.onClick();
await flush(); computer = renderComputer();
assert.equal(nodes(computer).filter(n => n.props["data-testid"] === "computer-use-allowlist-row").length, 0);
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
assert.ok(nodes(browser).some(node => node.props.id === "browser-profile-status" && node.props.role === "status"));
assert.match(text(browser), /webview2-child/);
assert.match(text(browser), /browser-profile/);
await nodes(browser).find(node => node.props.id === "browser-clear-data").props.onClick();
await flush();
browser = renderBrowser();
assert.ok(!calls.some(c => c.command === "browser_clear_data"), "clear data must require confirmation");
assert.ok(nodes(browser).some(node => node.props.id === "browser-clear-data-confirm-dialog"), "confirmation dialog visible");
nodes(browser).find(node => node.props.id === "browser-clear-data-confirm-cancel").props.onClick();
await flush();
browser = renderBrowser();
assert.ok(!nodes(browser).some(node => node.props.id === "browser-clear-data-confirm-dialog"), "cancel closes confirm dialog");
assert.ok(!calls.some(c => c.command === "browser_clear_data"), "cancel must not clear data");
nodes(browser).find(node => node.props.id === "browser-clear-data").props.onClick();
await flush();
browser = renderBrowser();
await nodes(browser).find(node => node.props.id === "browser-clear-data-confirm-submit").props.onClick();
await flush();
browser = renderBrowser();
assert.ok(calls.some(c => c.command === "browser_clear_data"));
assert.match(text(browser), /webview-clear-all-browsing-data/);
cleanupBrowser();
for (const tree of [computer, browser]) {
  assert.ok(nodes(tree).some(node => node.props.role === "status"));
  assert.ok(!nodes(tree).some(node => ["input", "select"].includes(node.type)));
}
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
