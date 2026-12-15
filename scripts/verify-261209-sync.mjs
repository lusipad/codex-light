import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

function loadTsModule(filePath, mocks = {}) {
  const abs = path.resolve(filePath);
  const src = fs.readFileSync(abs, "utf8");
  const out = ts.transpileModule(src, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
    },
    fileName: abs,
  }).outputText;
  const mod = { exports: {} };
  const dir = path.dirname(abs);
  const sandbox = {
    module: mod,
    exports: mod.exports,
    console,
    process,
    URL,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    require: (spec) => {
      if (spec in mocks) return mocks[spec];
      if (spec.endsWith(".css")) return {};
      if (spec.startsWith(".")) {
        const base = path.resolve(dir, spec);
        for (const ext of ["", ".ts", ".tsx"]) {
          if (fs.existsSync(base + ext) && fs.statSync(base + ext).isFile()) {
            return loadTsModule(base + ext, mocks);
          }
        }
      }
      throw new Error(`Unmocked import ${spec} from ${filePath}`);
    },
  };
  vm.runInNewContext(out, sandbox, { filename: abs });
  return mod.exports;
}

// 1. App Icons integrity check
{
  const readPngDims = (p) => {
    const buf = fs.readFileSync(p);
    assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${p} must be a valid PNG`);
    return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  };
  assert.deepEqual(readPngDims("src-tauri/icons/32x32.png"), [32, 32]);
  assert.deepEqual(readPngDims("src-tauri/icons/128x128.png"), [128, 128]);
  assert.deepEqual(readPngDims("src-tauri/icons/128x128@2x.png"), [256, 256]);
  assert.deepEqual(readPngDims("src-tauri/icons/icon.png"), [256, 256]);
  assert.deepEqual(readPngDims("public/icon.png"), [256, 256]);

  const ico = fs.readFileSync("src-tauri/icons/icon.ico");
  assert.equal(ico.readUInt16LE(0), 0, "ICO reserved must be 0");
  assert.equal(ico.readUInt16LE(2), 1, "ICO type must be 1");
  const count = ico.readUInt16LE(4);
  assert.ok(count >= 6, `ICO must contain multi-resolution entries (got ${count})`);

  const tauriConf = JSON.parse(fs.readFileSync("src-tauri/tauri.conf.json", "utf8"));
  for (const req of ["icons/32x32.png", "icons/128x128.png", "icons/128x128@2x.png", "icons/icon.png", "icons/icon.ico"]) {
    assert.ok(tauriConf.bundle.icon.includes(req), `tauri.conf.json must include ${req}`);
  }
  const html = fs.readFileSync("index.html", "utf8");
  assert.match(html, /rel="icon".*favicon\.svg/);
  assert.ok(fs.existsSync("public/favicon.svg"), "public/favicon.svg must exist");
  console.log("PASS 1/5: Multi-resolution PNG/ICO app icons, favicon, and tauri.conf.json verified");
}

// 2. Model capabilities & 26.1209 Persistent mode effort filtering
{
  const caps = loadTsModule("src/modelCapabilities.ts");
  assert.equal(caps.ENABLED_REASONING_EFFORTS_KEY, "enabled-reasoning-efforts");
  assert.ok(caps.DEFAULT_ENABLED_REASONING_EFFORTS.includes("persistent"));
  assert.ok(caps.DEFAULT_ENABLED_REASONING_EFFORTS.includes("pro"));

  const model = {
    id: "gpt-5.4",
    model: "gpt-5.4",
    displayName: "GPT-5.4",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: [
      { reasoningEffort: "low" },
      { reasoningEffort: "medium" },
      { reasoningEffort: "high" },
      { reasoningEffort: "pro" },
      { reasoningEffort: "persistent" },
    ],
  };

  assert.equal(caps.modelSupportsPersistent(model, { enabledReasoningEfforts: ["low", "medium", "persistent"] }), true);
  assert.equal(caps.modelSupportsPersistent(model, { enabledReasoningEfforts: ["low", "medium", "high"] }), false);
  const filtered = caps.getSupportedEfforts(model, { enabledReasoningEfforts: ["medium", "pro"] }).map((e) => e.reasoningEffort);
  assert.deepEqual([...filtered], ["medium", "pro"]);
  assert.deepEqual([...caps.normalizeEnabledReasoningEfforts(["low", "invalid", "persistent", "low"])], ["low", "persistent"]);
  assert.deepEqual([...caps.normalizeEnabledReasoningEfforts([])], [...caps.DEFAULT_ENABLED_REASONING_EFFORTS]);
  console.log("PASS 2/5: 26.1209 reasoning efforts catalog, Pro effort, and Persistent mode filtering verified");
}

// 3. Slash commands (/persistent + /project 无项目) & effort labels
{
  const slashMod = loadTsModule("src/slashCommands.ts");
  assert.equal(slashMod.formatReasoningEffortZh("pro"), "Pro");
  assert.equal(slashMod.formatReasoningEffortZh("persistent"), "持续");

  // Direct /persistent when current model supports persistent
  const direct = slashMod.getContextualSlashCommands({
    variant: "home",
    hasActiveThread: false,
    composerEmpty: true,
    reasoningEffort: "medium",
    supportedReasoningEfforts: ["low", "medium", "persistent"],
    enabledReasoningEfforts: ["low", "medium", "persistent"],
  }).find((c) => c.id === "persistent");
  assert.ok(direct && !direct.disabled && !direct.hasSubmenu, "/persistent activates directly when current model supports it");

  // Submenu /persistent when another model supports persistent
  const submenu = slashMod.getContextualSlashCommands({
    variant: "home",
    hasActiveThread: false,
    composerEmpty: true,
    reasoningEffort: "medium",
    supportedReasoningEfforts: ["low", "medium"],
    enabledReasoningEfforts: ["low", "medium", "persistent"],
    persistentModels: [{ id: "gpt-5.4", displayName: "GPT-5.4" }],
  }).find((c) => c.id === "persistent");
  assert.ok(submenu && !submenu.disabled && submenu.hasSubmenu && submenu.submenuId === "persistent", "/persistent opens model submenu when another model supports it");

  // Disabled /persistent when turned off in settings
  const disabled = slashMod.getContextualSlashCommands({
    variant: "home",
    hasActiveThread: false,
    composerEmpty: true,
    supportedReasoningEfforts: ["low", "medium", "persistent"],
    enabledReasoningEfforts: ["low", "medium"],
  }).find((c) => c.id === "persistent");
  assert.ok(disabled && disabled.disabled === true, "/persistent is disabled when turned off in General settings");
  console.log("PASS 3/5: /persistent slash command direct/submenu/disabled gating verified");
}

// 4. Sleep item formatting & TurnDiffPanel test-file classifier
{
  const reactStub = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useEffect() {},
    useMemo: (fn) => fn(),
    useState: (v) => [typeof v === "function" ? v() : v, () => {}],
  };
  const toolCards = loadTsModule("src/components/ToolCallCards.tsx", {
    react: reactStub,
    "./Icons": new Proxy({}, { get: () => () => null }),
    "./MarkdownView": { MarkdownView: () => null },
  });
  assert.equal(
    toolCards.formatSystemEventText({ id: "s1", type: "sleep", durationMs: 30000, startedAtMs: 1000 }),
    "休眠中 · 30s"
  );
  assert.equal(
    toolCards.formatSystemEventText({ id: "s2", type: "sleep", durationMs: 30000, startedAtMs: 1000, completedAtMs: 31000 }),
    "已完成休眠 · 30s"
  );

  const turnDiff = loadTsModule("src/components/TurnDiffPanel.tsx", {
    react: reactStub,
    "./Icons": new Proxy({}, { get: () => () => null }),
    "../fsClient": { baseNameFsPath: (p) => p.split(/[/\\]/).pop() },
  });
  assert.equal(turnDiff.isTestFilePath("src/components/App.test.tsx"), true);
  assert.equal(turnDiff.isTestFilePath("tests/integration/auth_spec.ts"), true);
  assert.equal(turnDiff.isTestFilePath("src-tauri/src/state_test.rs"), true);
  assert.equal(turnDiff.isTestFilePath("src/components/ComposerBox.tsx"), false);
  console.log("PASS 4/5: Sleep item active/completed formatting & test-file diff collapse classifier verified");
}

// 5. Source wiring checks for Home No-project, Persistent timer, Settings & Sidebar
{
  const appSrc = fs.readFileSync("src/App.tsx", "utf8");
  assert.ok(appSrc.includes('HOME_PROJECTLESS_KEY = "home-projectless"'), "App persists home-projectless");
  assert.ok(appSrc.includes('thread_mark_projectless'), "App marks projectless threads on creation");
  assert.ok(appSrc.includes('COMPOSER_SPELL_CHECK_KEY = "composer-spell-check"'), "App persists composer-spell-check");
  assert.ok(appSrc.includes('FOCUS_COMPLETED_RESPONSES_KEY = "focus-completed-responses"'), "App persists focus-completed-responses");
  assert.ok(appSrc.includes('CODE_REVIEW_COLLAPSE_TEST_FILES_KEY = "code-review-collapse-test-files"'), "App persists code-review-collapse-test-files");
  assert.ok(appSrc.includes("activePersistentTurnStatus"), "App derives activePersistentTurnStatus");

  const composerSrc = fs.readFileSync("src/components/ComposerBox.tsx", "utf8");
  assert.ok(composerSrc.includes('aria-checked={!activeWorkspace}'), "ComposerBox project menu exposes 无项目 radio item");
  assert.ok(composerSrc.includes("发送消息以唤醒 Codex"), "ComposerBox swaps placeholder when persistent mode is sleeping");
  assert.ok(composerSrc.includes('data-testid="composer-persistent-timer"'), "ComposerBox renders persistent turn timer");
  assert.ok(composerSrc.includes("spellCheck={spellCheck}"), "ComposerBox wires spellCheck preference");

  const settingsSrc = fs.readFileSync("src/components/SettingsView.tsx", "utf8");
  assert.ok(settingsSrc.includes('id="general-persistent-mode"'), "SettingsView renders Persistent mode switch");
  assert.ok(settingsSrc.includes('id="general-available-reasoning-efforts"'), "SettingsView renders Available reasoning levels");
  assert.ok(settingsSrc.includes('id="general-composer-spell-check"'), "SettingsView renders Spell check switch");

  const appearanceSrc = fs.readFileSync("src/components/AppearanceSettings.tsx", "utf8");
  assert.ok(appearanceSrc.includes('id="appearance-focus-completed-responses"'), "AppearanceSettings renders Focus completed responses switch");

  const reviewSrc = fs.readFileSync("src/components/CodeReviewSettings.tsx", "utf8");
  assert.ok(reviewSrc.includes('id="code-review-collapse-test-files"'), "CodeReviewSettings renders Collapse test files switch");

  const sidebarSrc = fs.readFileSync("src/components/CodexSidebar.tsx", "utf8");
  assert.ok(sidebarSrc.includes("collapse-all-projects") && sidebarSrc.includes("全部折叠项目"), "CodexSidebar exposes Collapse all projects");

  console.log("PASS 5/5: Home No-project, Persistent mode UI, 26.1209 Settings, and Sidebar wiring verified");
}

console.log("\nALL 26.1209 SYNC, HOME NO-PROJECT & ICON REGRESSIONS PASSED!");
