import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Execute the actual component, with React hooks and the native boundary controlled.
// This tests component behavior; it does not prove physical window or pixel parity.
const code = ts.transpileModule(fs.readFileSync("src/components/AppTitleBar.tsx", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
}).outputText;
const flush = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

function mount({ maximized = false, pendingListen = false, pendingQuery = false, native = true, failCommand = null } = {}) {
  const values = [], effects = [], commands = [], queries = [], errors = [];
  let cursor = 0, resize, unlistened = 0;
  const listener = deferred();
  const windowApi = {
    isMaximized: () => {
      if (!pendingQuery) return Promise.resolve(maximized);
      const query = deferred(); queries.push(query); return query.promise;
    },
    onResized: callback => {
      resize = callback;
      return pendingListen ? listener.promise : Promise.resolve(() => { unlistened++; });
    },
    minimize: async () => {
      if (failCommand === "minimize" || failCommand === "all") throw new Error("minimize denied");
      commands.push("minimize");
    },
    toggleMaximize: async () => {
      if (failCommand === "maximize" || failCommand === "all") throw new Error("maximize denied");
      commands.push("maximize");
    },
    close: async () => {
      if (failCommand === "close" || failCommand === "all") throw new Error("close denied");
      commands.push("close");
    },
  };
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat() }),
    useId: () => "titlebar",
    useRef: value => ({ current: value }),
    useState: initial => {
      const index = cursor++;
      if (!(index in values)) values[index] = initial;
      return [values[index], value => { values[index] = value; }];
    },
    useEffect: callback => { effects.push(callback); },
  };
  const mockConsole = {
    ...console,
    error: (...args) => { errors.push(args); },
  };
  const module = { exports: {} };
  vm.runInNewContext(code, {
    exports: module.exports,
    require: name => name === "react" ? react : name === "@tauri-apps/api/window" ? { getCurrentWindow: () => windowApi } : {},
    window: native ? { __TAURI_INTERNALS__: {} } : {},
    console: mockConsole,
  });
  const render = () => {
    cursor = 0;
    return module.exports.AppTitleBar({ canGoBack: false, canGoForward: false, sidebarCollapsed: false, onCommand: x => commands.push(x) });
  };
  render();
  const cleanups = effects.map(effect => effect());
  const all = node => node && typeof node === "object" ? [node, ...node.children.flatMap(all)] : [];
  return {
    button: label => all(render()).find(node => node.type === "button" && node.props["aria-label"] === label),
    commands, queries, errors,
    resize: async value => { maximized = value; resize(); await flush(); },
    cleanup: () => { for (const cleanup of cleanups) cleanup?.(); },
    completeListener: () => listener.resolve(() => { unlistened++; }),
    unlistened: () => unlistened,
  };
}

{
  const view = mount(); await flush();
  assert.ok(view.button("最大化"), "normal window must offer maximize");
  assert.equal(view.button("最大化").children[0].props.maximized, false);
  await view.button("最大化").props.onClick(); await flush();
  assert.deepEqual(view.commands, ["maximize"]);
  await view.resize(true);
  assert.ok(view.button("还原"), "native maximize must update accessible action and icon state");
  assert.equal(view.button("还原").props.title, "还原");
  assert.equal(view.button("还原").children[0].props.maximized, true);
  await view.resize(false);
  assert.ok(view.button("最大化"), "native restore must reset action");
  view.button("最小化").props.onClick(); view.button("关闭").props.onClick(); await flush();
  assert.deepEqual(view.commands, ["maximize", "minimize", "close"]);
  view.cleanup(); assert.equal(view.unlistened(), 1);
}
{
  const view = mount({ maximized: true }); await flush();
  assert.ok(view.button("还原"), "initially maximized windows must initialize correctly");
  view.cleanup();
}
{
  const view = mount({ pendingListen: true }); await flush(); view.cleanup();
  view.completeListener(); await flush();
  assert.equal(view.unlistened(), 1, "late listener registration must be released after unmount");
}
{
  const view = mount({ pendingQuery: true }); await flush();
  await view.resize(true);
  assert.ok(view.queries.length >= 2);
  view.queries.at(-1).resolve(true); await flush();
  view.queries[0].resolve(false); await flush();
  assert.ok(view.button("还原"), "stale initial query must not overwrite newer resize state");
  view.cleanup();
}
{
  const view = mount({ native: false }); await flush();
  view.button("最大化").props.onClick(); await flush();
  assert.deepEqual(view.commands, ["window-unavailable"]);
  view.cleanup();
}
{
  const view = mount({ pendingQuery: true }); await flush(); view.cleanup();
  view.queries[0].resolve(true); await flush();
  assert.ok(view.button("最大化"), "query completing after unmount must not update state");
}
{
  const unhandled = [];
  const onUnhandled = reason => { unhandled.push(reason); };
  process.on("unhandledRejection", onUnhandled);
  try {
    const view = mount({ failCommand: "all" }); await flush();
    view.button("最小化").props.onClick();
    view.button("最大化").props.onClick();
    view.button("关闭").props.onClick();
    await flush();
    assert.deepEqual(unhandled, [], "rejected window commands must not produce unhandled rejections");
    assert.equal(view.errors.length, 3, "each rejected window command must be logged via console.error");
    view.cleanup();
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
}
{
  const requiredPermissions = [
    "core:window:allow-close",
    "core:window:allow-destroy",
    "core:window:allow-minimize",
    "core:window:allow-toggle-maximize",
    "core:window:allow-show",
    "core:window:allow-unminimize",
    "core:window:allow-set-focus",
  ];
  for (const capPath of [
    "src-tauri/capabilities/default.json",
    "src-tauri/capabilities/thread-window.json",
  ]) {
    const cap = JSON.parse(fs.readFileSync(capPath, "utf8"));
    for (const permission of requiredPermissions) {
      assert.ok(
        Array.isArray(cap.permissions) && cap.permissions.includes(permission),
        `${capPath} must grant ${permission}`
      );
    }
  }
}
{
  const appSource = fs.readFileSync("src/App.tsx", "utf8");
  const defaultCap = JSON.parse(fs.readFileSync("src-tauri/capabilities/default.json", "utf8"));
  assert.ok(defaultCap.permissions.includes("core:window:allow-hide"), "default.json must grant core:window:allow-hide for minimize-to-tray");
  assert.ok(appSource.includes('WINDOW_CLOSE_BEHAVIOR_KEY = "window-close-behavior"'), "App.tsx must persist window-close-behavior");
  assert.ok(appSource.includes('tauriInvoke("window_minimize_or_hide"'), "App.tsx must route main window close to window_minimize_or_hide by default");
  const confirmCloseMatch = appSource.match(/const handleConfirmWindowClose = useCallback\(async \(\) => \{[\s\S]*?\}, \[windowCloseDontAskAgain/);
  assert.ok(confirmCloseMatch, "src/App.tsx must define handleConfirmWindowClose");
  assert.ok(
    confirmCloseMatch[0].includes("allowWindowCloseRef.current = true;") &&
      confirmCloseMatch[0].includes("await getCurrentWindow().destroy();") &&
      confirmCloseMatch[0].includes("showAppToast("),
    "handleConfirmWindowClose must destroy() the window directly after confirmation and surface errors"
  );
  assert.ok(
    appSource.includes("getCurrentWindow().onCloseRequested((event) => {"),
    "src/App.tsx must register onCloseRequested"
  );
  const ctrlWMatch = appSource.match(/if \(confirmBeforeCloseRef\.current === "never"\) \{[\s\S]*?return;\s*\}/);
  assert.ok(ctrlWMatch, "src/App.tsx must handle Ctrl+W when confirmBeforeClose === 'never'");
  assert.ok(
    ctrlWMatch[0].includes("getCurrentWindow().destroy()") && ctrlWMatch[0].includes("showAppToast("),
    "Ctrl+W 'never' branch must call destroy() directly and surface errors"
  );
  const quitMatch = appSource.match(/if \(command === "quit"\) \{[\s\S]*?return;\s*\}/);
  assert.ok(quitMatch, "src/App.tsx must handle 'quit' command");
  assert.ok(
    quitMatch[0].includes("try {") && quitMatch[0].includes("getCurrentWindow().close()") && quitMatch[0].includes("showAppToast("),
    "quit command must wrap close() in try/catch with toast feedback"
  );

  const libSource = fs.readFileSync("src-tauri/src/lib.rs", "utf8");
  assert.ok(
    libSource.includes("quick_chat::destroy_quick_chat_window(window.app_handle());"),
    "src-tauri/src/lib.rs must destroy quick-chat window when main window is destroyed"
  );
  assert.ok(
    libSource.includes("app.state::<AppState>().app_server.shutdown_best_effort();"),
    "src-tauri/src/lib.rs must invoke app_server.shutdown_best_effort() on RunEvent::Exit"
  );

  const appServerSource = fs.readFileSync("src-tauri/src/app_server.rs", "utf8");
  assert.ok(
    appServerSource.includes(".kill_on_drop(true)"),
    "src-tauri/src/app_server.rs must spawn app-server with kill_on_drop(true)"
  );

  const titlebarCss = fs.readFileSync("src/components/AppTitleBar.css", "utf8");
  assert.ok(
    titlebarCss.includes(".app-window-controls,") &&
      titlebarCss.includes(".app-window-control,") &&
      titlebarCss.includes(".app-window-control svg"),
    "AppTitleBar.css must explicitly mark window control elements as no-drag"
  );
}
console.log("PASS titlebar component: initial/maximize/restore, native commands, rejection handling, window close/destroy capabilities & teardown wiring (L2)");
