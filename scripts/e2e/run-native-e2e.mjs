#!/usr/bin/env node
/**
 * Permanent real-app Native E2E Verification Suite for Codex Light (Tauri v2 + WebView2 CDP).
 *
 * Runs strictly isolated (isolated CODEX_HOME, WEBVIEW2_USER_DATA_FOLDER, and 1-commit Git repo),
 * never modifies user ~/.codex or real repositories, and validates real end-to-end journeys:
 *   J1: Cold start, 01H Home geometry, Composer draft preservation across navigation, Model picker
 *   J2: Real local workbench DiffDrawer load, File tree open, Stage All / Unstage All + git status readback
 *   J3: Real integrated PowerShell PTY terminal execution (ASCII + Chinese output)
 *   J4: Settings visual invariants (15 sections), keyboard search/Escape, real preference writes & cold restart readback
 *   J5: Secondary views routing (Space/Scheduled/Plugins/Explore/GPTs/Images/Code Review), narrow 960x700 & dark zero-overflow, 0 console errors, 0 stray procs
 *   J6: Pets Live Preview Stage (light/dark 0-overflow, state/size/reset), rocky/160/always-visible cold-restart readback, in-app Mini Quick Chat, and Phase B standalone mini-pet window
 *   J7: Win32/UIA Computer Use (window list, PNG+UIA preview, emergency stop, grant/revoke allowlist, --computer-use-mcp) and Appshots target picker -> composer attachment -> preview -> remove
 *   J8: Builtin WebView2 browser (X-Frame-Options: DENY bypass, password redaction, zero Tauri IPC, back nav, browser-clear-data) and Voice settings (microphone, honest Realtime gate, zh-CN/whisper-local/playSounds cold-restart persistence, composer dictation button)
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const DEFAULT_EXE = "C:/Users/lus/.cargo-target/codex-desktop-native/debug/codex-tauri.exe";
const DEFAULT_OUT_DIR = path.join(REPO_ROOT, ".ref", "e2e", "latest");

function parseArgs(argv) {
  const opts = {
    exe: DEFAULT_EXE,
    cdpPort: 9235,
    outDir: DEFAULT_OUT_DIR,
    withRef: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") opts.help = true;
    else if (a === "--exe") opts.exe = argv[++i];
    else if (a === "--cdp-port") opts.cdpPort = Number(argv[++i]);
    else if (a === "--out-dir") opts.outDir = argv[++i];
    else if (a === "--with-ref") opts.withRef = true;
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (opts.help) {
  console.log(`Usage: node scripts/e2e/run-native-e2e.mjs [--exe <path>] [--cdp-port 9235] [--out-dir <path>] [--with-ref]`);
  process.exit(0);
}

if (!fs.existsSync(opts.exe)) {
  console.error(`ERROR: Tauri executable not found: ${opts.exe}`);
  process.exit(2);
}

const outRoot = path.resolve(opts.outDir);
fs.rmSync(outRoot, { recursive: true, force: true });
const codexHome = path.join(outRoot, "codex-home");
const webviewProfile = path.join(outRoot, "webview2-profile");
const isoRepo = path.join(outRoot, "iso-repo");
const shotsDir = path.join(outRoot, "shots");

for (const dir of [codexHome, webviewProfile, isoRepo, shotsDir]) {
  fs.mkdirSync(dir, { recursive: true });
}

// Prepare isolated 1-commit Git repo + real uncommitted edits for J2
execFileSync("git", ["init", "-b", "main", isoRepo], { stdio: "ignore" });
execFileSync("git", ["-C", isoRepo, "config", "user.name", "E2E Tester"], { stdio: "ignore" });
execFileSync("git", ["-C", isoRepo, "config", "user.email", "e2e@example.invalid"], { stdio: "ignore" });
fs.writeFileSync(path.join(isoRepo, "README.md"), "# E2E Repo\ninitial line\n", "utf8");
execFileSync("git", ["-C", isoRepo, "add", "."], { stdio: "ignore" });
execFileSync("git", ["-C", isoRepo, "commit", "-m", "init"], { stdio: "ignore" });
fs.writeFileSync(path.join(isoRepo, "README.md"), "# E2E Repo\ninitial line\ne2e modified line\n", "utf8");
fs.writeFileSync(path.join(isoRepo, "notes.txt"), "e2e untracked note\n", "utf8");
fs.writeFileSync(path.join(codexHome, "config.toml"), "", "utf8");

function sha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitFor(fn, label, timeoutMs = 25000, intervalMs = 250) {
  const deadline = Date.now() + timeoutMs;
  let lastErr = null;
  while (Date.now() < deadline) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (err) {
      lastErr = err;
    }
    await sleep(intervalMs);
  }
  throw new Error(`Timeout waiting for ${label}${lastErr ? `: ${lastErr.message}` : ""}`);
}

function killPidTree(pid) {
  if (!pid) return;
  try {
    execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
  } catch {}
}

function sweepStrayProcesses(profileMarker, cdpPort, extraMarkers = [outRoot]) {
  const markers = [profileMarker, ...(Array.isArray(extraMarkers) ? extraMarkers : [extraMarkers])]
    .filter(Boolean)
    .map((m) => path.resolve(String(m)).replace(/\\/g, "/"));
  const matchClauses = markers
    .map((m) => `$_.CommandLine.Replace('\\', '/') -like '*${m.replace(/'/g, "''")}*'`)
    .concat([
      `$_.CommandLine -like '*--remote-debugging-port=${cdpPort}*'`,
      `$_.CommandLine.Replace('\\', '/') -like '*${profileMarker.replace(/\\/g, "/").split("/").slice(-2).join("*")}*'`,
    ])
    .join(" -or ");
  const ps = `
    $allowed = @('codex-tauri.exe','msedgewebview2.exe','codex.exe')
    $targets = @(Get-CimInstance Win32_Process | Where-Object {
      $_.ProcessId -ne $PID -and ($allowed -contains $_.Name.ToLowerInvariant()) -and $_.CommandLine -and (${matchClauses})
    })
    foreach ($p in $targets) {
      try { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue } catch {}
    }
    Start-Sleep -Milliseconds 350
    $remaining = @(Get-CimInstance Win32_Process | Where-Object {
      $_.ProcessId -ne $PID -and ($allowed -contains $_.Name.ToLowerInvariant()) -and $_.CommandLine -and (${matchClauses})
    })
    Write-Output $remaining.Count
  `;
  try {
    const out = execFileSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8" }).trim();
    const num = Number(out.split(/\r?\n/).pop());
    return Number.isFinite(num) ? num : -1;
  } catch {
    return -1;
  }
}

function gitPorcelain(repo) {
  return execFileSync("git", ["-C", repo, "status", "--porcelain"], { encoding: "utf8" }).replace(/\r?\n$/, "");
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.consoleErrors = [];
    this.uncaughtExceptions = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve(), { once: true });
      this.ws.addEventListener("error", err => reject(err), { once: true });
    });
    this.ws.addEventListener("message", event => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method === "Runtime.exceptionThrown") {
        this.uncaughtExceptions.push(msg.params?.exceptionDetails?.text || JSON.stringify(msg.params));
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
        const args = (msg.params?.args || []).map(a => a.value ?? a.description ?? "").join(" ");
        this.consoleErrors.push(args);
      }
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) {
      throw new Error(`Eval exception: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }
  async key(key, opts = {}) {
    const code = opts.code ?? (key.length === 1 ? (/^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : /^[0-9]$/.test(key) ? `Digit${key}` : "") : key);
    const windowsVirtualKeyCode = opts.vk ?? (key === "Escape" ? 27 : key === "Enter" ? 13 : key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0);
    const modifiers = (opts.altKey ? 1 : 0) | (opts.ctrlKey ? 2 : 0) | (opts.metaKey ? 4 : 0) | (opts.shiftKey ? 8 : 0);
    await this.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code, windowsVirtualKeyCode, nativeVirtualKeyCode: windowsVirtualKeyCode, modifiers });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode, nativeVirtualKeyCode: windowsVirtualKeyCode, modifiers });
  }
  async shot(filename) {
    const outPath = path.join(shotsDir, filename);
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(outPath, Buffer.from(data, "base64"));
    return outPath;
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function launchApp(width = 1280, height = 860, preferredScheme = "light") {
  const child = spawn(opts.exe, [], {
    cwd: isoRepo,
    env: {
      ...process.env,
      CODEX_HOME: codexHome,
      WEBVIEW2_USER_DATA_FOLDER: webviewProfile,
    },
    stdio: "ignore",
  });

  const target = await waitFor(async () => {
    const res = await fetch(`http://127.0.0.1:${opts.cdpPort}/json/list`);
    if (!res.ok) return null;
    const list = await res.json();
    return list.find(item => item.type === "page" && String(item.url || "").includes("tauri"));
  }, "Tauri WebView2 CDP target", 35000);

  const cdp = new CDP(target.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send("Runtime.enable");
  await cdp.send("Page.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: preferredScheme }] });
  await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true });

  await waitFor(() => cdp.eval(`document.readyState === 'complete' && document.querySelectorAll('button').length > 4`), "Tauri main DOM ready", 30000);
  await sleep(900);
  return { child, cdp };
}

async function dismissPopovers(cdp) {
  await cdp.eval(`(() => {
    for (const p of document.querySelectorAll('[popover]:popover-open')) {
      try { p.hidePopover(); } catch {}
    }
    if (document.activeElement && document.activeElement !== document.body) {
      try { document.activeElement.blur(); } catch {}
    }
  })()`);
  await sleep(120);
}

async function triggerMenu(cdp, menuLabel, itemSubstr) {
  await dismissPopovers(cdp);
  const ok = await cdp.eval(`(() => {
    const btn = Array.from(document.querySelectorAll('.app-titlebar button')).find(b => (b.textContent || '').trim() === ${JSON.stringify(menuLabel)});
    if (!btn) return false;
    btn.click();
    const targetId = btn.getAttribute('popovertarget');
    const pop = targetId ? document.getElementById(targetId) : document.querySelector('.app-titlebar [popover]:popover-open');
    const item = pop ? Array.from(pop.querySelectorAll('button')).find(b => (b.textContent || '').includes(${JSON.stringify(itemSubstr)})) : null;
    if (!item) return false;
    item.click();
    return true;
  })()`);
  await sleep(300);
  return ok;
}

async function openSettingsSlug(cdp, slug) {
  const alreadyVisible = await cdp.eval(`!!document.querySelector('button[data-settings-panel-slug=' + ${JSON.stringify(slug)} + ']')`);
  if (!alreadyVisible) {
    await dismissPopovers(cdp);
    await cdp.key(",", { ctrlKey: true, code: "Comma", vk: 188 });
    try {
      await waitFor(() => cdp.eval(`!!document.querySelector('button[data-settings-panel-slug=' + ${JSON.stringify(slug)} + ']')`), `settings nav ${slug}`, 4000);
    } catch {
      await triggerMenu(cdp, "文件", "设置");
      await waitFor(() => cdp.eval(`!!document.querySelector('button[data-settings-panel-slug=' + ${JSON.stringify(slug)} + ']')`), `settings nav ${slug} via menu`, 12000);
    }
  }
  await cdp.eval(`(() => {
    const b = document.querySelector('button[data-settings-panel-slug=' + ${JSON.stringify(slug)} + ']');
    b?.scrollIntoView({ block: 'nearest' });
    b?.click();
  })()`);
  await sleep(450);
}

async function clickRail(cdp, ariaLabel) {
  await dismissPopovers(cdp);
  const clicked = await cdp.eval(`(() => {
    const btn = document.querySelector('.codex-nav-rail button[aria-label=' + ${JSON.stringify(ariaLabel)} + ']');
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  await sleep(450);
  return clicked;
}

async function selectPreferenceOption(cdp, triggerId, optionLabel) {
  await waitFor(() => cdp.eval(`(() => {
    const btn = document.getElementById(${JSON.stringify(triggerId)});
    return !!btn && !btn.disabled;
  })()`), `enabled select #${triggerId}`, 10000);
  await cdp.eval(`(() => {
    const btn = document.getElementById(${JSON.stringify(triggerId)});
    btn?.scrollIntoView({ block: 'nearest' });
    btn?.click();
  })()`);
  const menuId = `${triggerId}-menu`;
  await waitFor(() => cdp.eval(`!!document.getElementById(${JSON.stringify(menuId)})`), `menu #${menuId} open`, 8000);
  const clicked = await cdp.eval(`(() => {
    const menu = document.getElementById(${JSON.stringify(menuId)});
    if (!menu) return false;
    const items = Array.from(menu.querySelectorAll('button[role="menuitemradio"], button[role="menuitem"]'));
    const target = items.find(b => (b.textContent || '').trim() === ${JSON.stringify(optionLabel)})
      || items.find(b => (b.textContent || '').includes(${JSON.stringify(optionLabel)}));
    if (!target) return false;
    target.click();
    return true;
  })()`);
  assert.equal(clicked, true, `Option ${JSON.stringify(optionLabel)} not found in #${menuId}`);
  await waitFor(() => cdp.eval(`!document.getElementById(${JSON.stringify(menuId)})`), `menu #${menuId} closed`, 8000);
}

async function setInputValue(cdp, selector, value) {
  return cdp.eval(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.focus();
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.blur();
    return true;
  })()`);
}

const report = {
  startedAt: new Date().toISOString(),
  exePath: opts.exe,
  exeSha256: sha256(opts.exe),
  cdpPort: opts.cdpPort,
  journeys: {},
  failures: [],
  consoleErrors: [],
  uncaughtExceptions: [],
  strayProcs: null,
};

async function runJourney(id, title, fn) {
  const start = Date.now();
  try {
    const details = await fn();
    report.journeys[id] = { title, status: "PASS", durationMs: Date.now() - start, details };
    console.log(`PASS  [${id}] ${title} (${Date.now() - start}ms)`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    report.journeys[id] = { title, status: "FAIL", durationMs: Date.now() - start, error: message };
    report.failures.push(`${id}: ${message}`);
    console.error(`FAIL  [${id}] ${title} -> ${message}`);
  }
}

let session = null;
let targetWinChild = null;
let browserHttpServer = null;

try {
  // === BOOT 1 (Light mode, 1280x860) ===
  session = await launchApp(1280, 860, "light");

  // Explicitly ensure light theme for J1–J3 baseline
  await openSettingsSlug(session.cdp, "appearance");
  await waitFor(() => session.cdp.eval(`!!document.querySelector('input[name="appearance-mode"][value="light"]')`), "light appearance radio", 12000);
  await session.cdp.eval(`document.querySelector('input[name="appearance-mode"][value="light"]')?.click()`);
  await waitFor(() => session.cdp.eval(`document.documentElement.getAttribute('data-theme') === 'light'`), "light theme applied", 10000);
  await clickRail(session.cdp, "首页");
  await sleep(400);

  // J1: 01H Home Shell geometry + Composer draft persistence + Model picker
  await runJourney("J1-home-shell", "01H Home geometry, draft preservation, and model picker", async () => {
    const geom = await session.cdp.eval(`(() => {
      const r1 = n => Math.round(n * 10) / 10;
      const rail = document.querySelector('.codex-nav-rail');
      const aside = document.querySelector('aside.codex-sidebar, aside');
      const h1 = document.querySelector('.home-hero h1, h1');
      const card = document.querySelector('.composer-inner-surface, .composer-box, .composer-card');
      const h1Style = h1 ? getComputedStyle(h1) : null;
      const cardStyle = card ? getComputedStyle(card) : null;
      return {
        theme: document.documentElement.getAttribute('data-theme'),
        docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        railW: rail ? r1(rail.getBoundingClientRect().width) : null,
        asideW: aside ? r1(aside.getBoundingClientRect().width) : null,
        asideRight: aside ? r1(aside.getBoundingClientRect().right) : null,
        h1Text: h1?.textContent?.trim() || null,
        h1FontSize: h1Style?.fontSize || null,
        h1FontWeight: h1Style?.fontWeight || null,
        cardW: card ? r1(card.getBoundingClientRect().width) : null,
        cardH: card ? r1(card.getBoundingClientRect().height) : null,
        cardRadius: cardStyle?.borderRadius || null,
      };
    })()`);
    assert.equal(geom.docOverflow, false, "Home has horizontal overflow");
    assert.equal(geom.railW, 52, `Expected railW=52, got ${geom.railW}`);
    assert.equal(geom.asideW, 288, `Expected asideW=288, got ${geom.asideW}`);
    assert.equal(geom.asideRight, 340, `Expected asideRight=340, got ${geom.asideRight}`);
    assert.equal(geom.h1FontSize, "28px", `Expected h1FontSize=28px, got ${geom.h1FontSize}`);

    // Composer draft preservation invariant across Settings roundtrip
    const draft = "E2E draft persistence test 中文草稿保留";
    const typed = await setInputValue(session.cdp, "textarea", draft);
    assert.equal(typed, true, "Composer textarea not found");
    await openSettingsSlug(session.cdp, "general-settings");
    await clickRail(session.cdp, "首页");
    const restoredDraft = await session.cdp.eval(`document.querySelector('textarea')?.value ?? null`);
    assert.equal(restoredDraft, draft, `Draft lost across navigation: got ${JSON.stringify(restoredDraft)}`);
    await setInputValue(session.cdp, "textarea", "");

    // Model selector open + Escape close
    const modelOpened = await session.cdp.eval(`(() => {
      const btn = document.querySelector('.model-selector-trigger, button[aria-haspopup="menu"][class*="model"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    await sleep(300);
    const menuVisible = await session.cdp.eval(`!!document.querySelector('[role="menu"], .model-selector-popover, .model-picker-popover')`);
    await session.cdp.key("Escape");
    await sleep(200);
    await session.cdp.shot("j1-home-light.png");
    return { geom, draftPreserved: true, modelOpened, menuVisible };
  });

  // J2: Real local workbench DiffDrawer + File Tree + Stage/Unstage + independent git status readback
  await runJourney("J2-workbench-git-files", "Real DiffDrawer, file tree preview, stage/unstage with git readback", async () => {
    await clickRail(session.cdp, "首页");
    const opened = await triggerMenu(session.cdp, "视图", "显示/隐藏“变更”面板");
    assert.equal(opened, true, "Failed to open DiffDrawer via View menu");

    try {
      await waitFor(() => session.cdp.eval(`(() => {
        const drawer = document.querySelector('.diff-drawer');
        if (!drawer) return false;
        const txt = drawer.innerText || '';
        return txt.includes('README.md') && !txt.includes('正在加载 Diff');
      })()`), "DiffDrawer loaded README.md diff", 15000);

      await session.cdp.shot("j2-diff-loaded.png");

      // Stage all and verify via independent `git status --porcelain`
      await waitFor(() => session.cdp.eval(`(() => {
        const btn = Array.from(document.querySelectorAll('.diff-drawer button')).find(b => (b.textContent || '').trim() === '全暂存');
        return !!btn && !btn.disabled;
      })()`), "Stage All (全暂存) button enabled", 10000);
      await session.cdp.eval(`(() => {
        const btn = Array.from(document.querySelectorAll('.diff-drawer button')).find(b => (b.textContent || '').trim() === '全暂存' && !b.disabled);
        btn?.click();
      })()`);

      const statusAfterStage = await waitFor(() => {
        const st = gitPorcelain(isoRepo);
        return st.includes("M  README.md") ? st : null;
      }, "git status shows staged README.md", 12000);

      // Wait for React Git status refresh to enable Unstage All (全取消), then click & verify via git status
      await waitFor(() => session.cdp.eval(`(() => {
        const btn = Array.from(document.querySelectorAll('.diff-drawer button')).find(b => (b.textContent || '').trim() === '全取消');
        return !!btn && !btn.disabled;
      })()`), "Unstage All (全取消) button enabled after stage refresh", 12000);
      await session.cdp.eval(`(() => {
        const btn = Array.from(document.querySelectorAll('.diff-drawer button')).find(b => (b.textContent || '').trim() === '全取消' && !b.disabled);
        btn?.click();
      })()`);

      const statusAfterUnstage = await waitFor(() => {
        const st = gitPorcelain(isoRepo);
        return st.includes(" M README.md") ? st : null;
      }, "git status shows unstaged README.md", 12000);

      // Open File tab and view README.md content
      const openedFilesTab = await session.cdp.eval(`(() => {
        const btn = Array.from(document.querySelectorAll('.diff-drawer button')).find(b => (b.textContent || '').trim() === '文件');
        if (!btn) return false;
        btn.click();
        return true;
      })()`);
      assert.equal(openedFilesTab, true, "Files tab button not found in DiffDrawer");

      await waitFor(() => session.cdp.eval(`!!document.querySelector('[role="treeitem"][aria-label="README.md"]')`), "README.md in file tree", 10000);
      await session.cdp.eval(`(() => {
        const row = document.querySelector('[role="treeitem"][aria-label="README.md"]');
        if (!row) return false;
        row.focus();
        row.click();
        row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
        return true;
      })()`);
      const initialPreviewText = await waitFor(() => session.cdp.eval(`(() => {
        const ta = document.querySelector('.diff-drawer .file-editor-textarea');
        return ta && ta.value.includes('e2e modified line') ? ta.value : null;
      })()`), "README.md file editor content", 10000);

      // Edit file in real editor, save, and verify real disk writeback
      const editedText = initialPreviewText.trimEnd() + "\nE2E_SAVED_EDIT_OK\n";
      assert.equal(await setInputValue(session.cdp, ".diff-drawer .file-editor-textarea", editedText), true, "Failed to edit .file-editor-textarea");
      await waitFor(() => session.cdp.eval(`(() => {
        const btn = Array.from(document.querySelectorAll('.diff-drawer .file-editor-header button')).find(b => (b.textContent || '').trim() === '保存修改');
        return !!btn && !btn.disabled;
      })()`), "Save file (保存修改) button enabled", 8000);
      await session.cdp.eval(`(() => {
        const btn = Array.from(document.querySelectorAll('.diff-drawer .file-editor-header button')).find(b => (b.textContent || '').trim() === '保存修改' && !b.disabled);
        btn?.click();
      })()`);
      await waitFor(() => session.cdp.eval(`(() => {
        const btn = Array.from(document.querySelectorAll('.diff-drawer .file-editor-header button')).find(b => (b.textContent || '').trim() === '已保存');
        return !!btn;
      })()`), "File saved state (已保存)", 10000);

      const diskReadme = fs.readFileSync(path.join(isoRepo, "README.md"), "utf8");
      assert.ok(diskReadme.includes("E2E_SAVED_EDIT_OK"), `Saved edit missing on disk: ${JSON.stringify(diskReadme)}`);

      await session.cdp.shot("j2-file-preview.png");
      return { statusAfterStage, statusAfterUnstage, filePreviewLoaded: true, fileEditSavedToDisk: true };
    } finally {
      await triggerMenu(session.cdp, "视图", "显示/隐藏“变更”面板");
      await sleep(250);
    }
  });

  // J3: Real PowerShell PTY terminal execution (ASCII + Chinese output)
  await runJourney("J3-real-terminal-pty", "Integrated PowerShell PTY command & Chinese output", async () => {
    await clickRail(session.cdp, "首页");
    const opened = await triggerMenu(session.cdp, "视图", "打开终端");
    assert.equal(opened, true, "Failed to open TerminalDock via View menu");

    await waitFor(() => session.cdp.eval(`(() => {
      const dock = document.querySelector('.terminal-dock');
      if (!dock) return false;
      const r = dock.getBoundingClientRect();
      const rows = document.querySelector('.terminal-dock .xterm-rows');
      return r.height >= 100 && !!rows && (rows.innerText || '').includes('PS ');
    })()`), "PowerShell PTY prompt ready", 20000);

    // Focus xterm textarea and execute real command with ASCII + Chinese
    await session.cdp.eval(`(() => {
      const ta = document.querySelector('.terminal-dock .xterm-helper-textarea');
      if (ta) ta.focus();
    })()`);
    await sleep(150);
    await session.cdp.send("Input.insertText", { text: 'Write-Output "E2E_PTY_OK 中文终端正常"' });
    await session.cdp.key("Enter");

    const termOutput = await waitFor(() => session.cdp.eval(`(() => {
      const rows = document.querySelector('.terminal-dock .xterm-rows');
      const txt = rows ? rows.innerText : '';
      return (txt.includes('E2E_PTY_OK') && txt.includes('中文终端正常')) ? txt.trim().slice(-240) : null;
    })()`), "PTY ASCII + Chinese output", 15000);

    // Verify sandbox banner does not collide with Home Hero logo when TerminalDock is open
    const bannerOverlap = await session.cdp.eval(`(() => {
      const banner = document.querySelector('.sandbox-notice-banner');
      const logo = document.querySelector('.home-hero-logo-wrap');
      if (!banner || !logo) return { checked: false, overlaps: false };
      const br = banner.getBoundingClientRect();
      const lr = logo.getBoundingClientRect();
      return { checked: true, bannerBottom: Math.round(br.bottom), logoTop: Math.round(lr.top), overlaps: br.bottom > lr.top };
    })()`);
    assert.equal(bannerOverlap.overlaps, false, `Sandbox banner overlaps Hero logo: ${JSON.stringify(bannerOverlap)}`);

    await session.cdp.shot("j3-terminal-pty.png");
    await triggerMenu(session.cdp, "视图", "显示/隐藏底部面板");
    await sleep(300);
    return { outputSnippet: termOutput, bannerOverlap };
  });

  // J4: Settings invariants (15 sections) + keyboard search/Escape + real writes + COLD RESTART readback
  await runJourney("J4-settings-and-cold-restart", "15 Settings invariants, keyboard filter, and cold-restart persistence", async () => {
    const slugs = [
      "general-settings",
      "appearance",
      "notifications",
      "git-settings",
      "keyboard-shortcuts",
      "local-environments",
      "worktrees",
      "personalization",
      "hooks-settings",
      "connections",
      "code-review",
      "plugins-settings",
      "pets",
      "voice",
      "archived-chats",
    ];
    const checked = {};
    for (const slug of slugs) {
      await openSettingsSlug(session.cdp, slug);
      const metrics = await session.cdp.eval(`(() => {
        const r1 = n => Math.round(n * 10) / 10;
        const nav = document.querySelector('aside.settings-left-nav');
        const right = document.querySelector('.settings-right-content');
        const h1 = right?.querySelector('h1');
        const h1Style = h1 ? getComputedStyle(h1) : null;
        const legacyCard = right ? Array.from(right.querySelectorAll('[class*="card"]')).find(el => {
          const s = getComputedStyle(el);
          return s.backgroundColor === 'rgb(246, 246, 246)' && parseFloat(s.borderRadius || '0') >= 12;
        }) : null;
        return {
          docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          asideW: nav ? r1(nav.getBoundingClientRect().width) : null,
          asideRight: nav ? r1(nav.getBoundingClientRect().right) : null,
          h1FontSize: h1Style?.fontSize || null,
          h1FontWeight: h1Style?.fontWeight || null,
          noLegacyGrayCard: !legacyCard,
        };
      })()`);
      assert.equal(metrics.docOverflow, false, `${slug} has horizontal overflow`);
      assert.equal(metrics.asideW, 288, `${slug} asideW=${metrics.asideW}`);
      assert.equal(metrics.asideRight, 340, `${slug} asideRight=${metrics.asideRight}`);
      assert.equal(metrics.h1FontSize, "28px", `${slug} h1FontSize=${metrics.h1FontSize}`);
      assert.equal(metrics.h1FontWeight, "500", `${slug} h1FontWeight=${metrics.h1FontWeight}`);
      assert.equal(metrics.noLegacyGrayCard, true, `${slug} still renders legacy gray card`);
      checked[slug] = metrics;
      if (opts.withRef) {
        if (slug === "general-settings") await session.cdp.shot("ref-02-settings-general.png");
        else if (slug === "git-settings") await session.cdp.shot("ref-04-settings-git.png");
        else if (slug === "appearance") await session.cdp.shot("ref-06-settings-appearance.png");
      }
    }

    // Batch 4A E2E regression: Settings sidebar #settings-search Escape / ArrowDown / Enter
    await session.cdp.eval(`(() => {
      const input = document.getElementById('settings-search');
      if (!input) throw new Error('#settings-search missing');
      input.focus();
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, '宠物');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(150);
    await session.cdp.key("Enter");
    await waitFor(() => session.cdp.eval(`!!document.querySelector('[data-testid="pets-live-stage"]')`), "#settings-search Enter navigated to pets", 8000);
    await session.cdp.eval(`document.getElementById('settings-search')?.focus()`);
    await session.cdp.key("Escape");
    await waitFor(() => session.cdp.eval(`document.getElementById('settings-search')?.value === ''`), "#settings-search Escape cleared query", 5000);

    // Keyboard shortcuts client-side filter + Escape clear + Batch 4A keystroke-search blur auto-exit
    await openSettingsSlug(session.cdp, "keyboard-shortcuts");
    const kbBefore = await session.cdp.eval(`document.querySelectorAll('.keyboard-settings-row').length`);
    assert.ok(kbBefore > 5, `Expected >5 keyboard rows, got ${kbBefore}`);
    await session.cdp.eval(`(() => {
      const input = document.querySelector('input[aria-label="搜索键盘快捷键"]');
      if (!input) throw new Error('keyboard search input missing');
      input.focus();
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, 'Git');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(250);
    const kbFiltered = await session.cdp.eval(`document.querySelectorAll('.keyboard-settings-row').length`);
    assert.ok(kbFiltered > 0 && kbFiltered < kbBefore, `Keyboard filter failed: before=${kbBefore}, filtered=${kbFiltered}`);
    await session.cdp.key("Escape");
    await sleep(200);
    const kbAfterEsc = await session.cdp.eval(`document.querySelector('input[aria-label="搜索键盘快捷键"]')?.value ?? null`);
    assert.equal(kbAfterEsc, "", `Escape did not clear keyboard search: got ${JSON.stringify(kbAfterEsc)}`);

    // Verify clicking outside during keystroke-search cleanly exits capture mode
    const kbKeystrokeBlurExited = await session.cdp.eval(`(() => {
      const toggle = document.querySelector('button[aria-label="使用快捷键搜索"]');
      if (!toggle) return 'no-toggle';
      toggle.click();
      return 'clicked';
    })()`);
    if (kbKeystrokeBlurExited === "clicked") {
      await waitFor(() => session.cdp.eval(`document.querySelector('button[aria-label="使用快捷键搜索"]')?.getAttribute('aria-pressed') === 'true'`), "keystroke search active", 5000);
      await session.cdp.eval(`document.getElementById('settings-search')?.focus()`);
      await waitFor(() => session.cdp.eval(`document.querySelector('button[aria-label="使用快捷键搜索"]')?.getAttribute('aria-pressed') !== 'true'`), "keystroke search exited on blur", 5000);
    }

    // Perform real persistent writes before cold restart (3 General + 3 Git/Worktree + prefix/keepCount/theme)
    await openSettingsSlug(session.cdp, "general-settings");
    // Batch 4A E2E regression: Full Access confirmation modal Escape + focus restoration
    const fullAccessReady = await session.cdp.eval(`(() => {
      const sw = document.getElementById('general-full-access');
      return !!sw && !sw.disabled && !sw.checked;
    })()`);
    if (fullAccessReady) {
      await session.cdp.eval(`document.getElementById('general-full-access')?.click()`);
      await waitFor(() => session.cdp.eval(`!!document.querySelector('.settings-confirm-dialog')`), "Full Access confirm dialog visible", 5000);
      await session.cdp.key("Escape");
      await waitFor(() => session.cdp.eval(`!document.querySelector('.settings-confirm-dialog') && document.activeElement?.id === 'general-full-access' && !document.getElementById('general-full-access')?.checked`), "Full Access confirm dismissed on Escape and restored focus", 5000);
    }
    await selectPreferenceOption(session.cdp, "general-app-language", "English");
    await waitFor(() => session.cdp.eval(`(() => {
      const html = document.documentElement;
      return html.lang === 'en-US' && html.dataset.localeOverride === 'en-US' ? html.lang : null;
    })()`), "document.documentElement.lang === en-US", 10000);

    await selectPreferenceOption(session.cdp, "general-confirm-before-close", "始终");
    await waitFor(() => session.cdp.eval(`document.querySelector('.codex-app-layout')?.getAttribute('data-confirm-before-close') === 'always'`), "data-confirm-before-close === always", 10000);
    await session.cdp.key("w", { ctrlKey: true, code: "KeyW", vk: 87 });
    await waitFor(() => session.cdp.eval(`!!document.getElementById('window-close-confirm-dialog')`), "Ctrl+W #window-close-confirm-dialog visible", 8000);
    await session.cdp.eval(`document.getElementById('window-close-confirm-cancel')?.click()`);
    await waitFor(() => session.cdp.eval(`!document.getElementById('window-close-confirm-dialog')`), "#window-close-confirm-dialog dismissed on cancel", 8000);

    await waitFor(() => session.cdp.eval(`(() => {
      const sw = document.getElementById('general-default-full-view');
      return !!sw && !sw.disabled;
    })()`), "#general-default-full-view switch enabled", 10000);
    await session.cdp.eval(`(() => {
      const sw = document.getElementById('general-default-full-view');
      if (sw && !sw.checked) sw.click();
    })()`);
    await waitFor(() => session.cdp.eval(`document.querySelector('.codex-app-layout')?.getAttribute('data-default-full-view') === 'true' && document.getElementById('general-default-full-view')?.checked === true`), "default-full-view enabled", 10000);

    await openSettingsSlug(session.cdp, "git-settings");
    assert.equal(await setInputValue(session.cdp, "#git-branch-prefix", "e2e/"), true, "Failed to edit #git-branch-prefix");
    await waitFor(() => session.cdp.eval(`(() => {
      const btn = document.getElementById('git-pull-request-merge-method-squash');
      return !!btn && !btn.disabled;
    })()`), "#git-pull-request-merge-method-squash enabled", 10000);
    await session.cdp.eval(`document.getElementById('git-pull-request-merge-method-squash')?.click()`);
    await waitFor(() => session.cdp.eval(`(() => {
      const grp = document.getElementById('git-pull-request-merge-method');
      const btn = document.getElementById('git-pull-request-merge-method-squash');
      return grp?.getAttribute('data-value') === 'squash' && btn?.getAttribute('aria-pressed') === 'true' && !btn.disabled;
    })()`), "git-pull-request-merge-method saved as squash", 10000);

    await waitFor(() => session.cdp.eval(`(() => {
      const btn = document.getElementById('git-review-delivery-detached');
      return !!btn && !btn.disabled;
    })()`), "#git-review-delivery-detached enabled", 10000);
    await session.cdp.eval(`document.getElementById('git-review-delivery-detached')?.click()`);
    await waitFor(() => session.cdp.eval(`(() => {
      const grp = document.getElementById('git-review-delivery');
      const btn = document.getElementById('git-review-delivery-detached');
      return grp?.getAttribute('data-value') === 'detached' && btn?.getAttribute('aria-pressed') === 'true' && !btn.disabled;
    })()`), "git-review-delivery saved as detached", 10000);
    await sleep(400);

    await openSettingsSlug(session.cdp, "worktrees");
    await selectPreferenceOption(session.cdp, "worktree-creation-preference", "检出目录存在未提交的更改或未跟踪文件时允许");
    await waitFor(() => session.cdp.eval(`document.querySelector('[data-worktree-creation-preference="dirty"]') !== null`), "worktree-creation-preference saved as dirty", 10000);
    assert.equal(await setInputValue(session.cdp, "#worktree-keep-count", "12"), true, "Failed to edit #worktree-keep-count");
    await sleep(700);

    await openSettingsSlug(session.cdp, "appearance");
    await session.cdp.eval(`document.querySelector('input[name="appearance-mode"][value="dark"]')?.click()`);
    await waitFor(() => session.cdp.eval(`document.documentElement.getAttribute('data-theme') === 'dark'`), "dark theme saved", 10000);
    await sleep(700);

    // Record boot-1 errors then COLD RESTART
    report.consoleErrors.push(...session.cdp.consoleErrors);
    report.uncaughtExceptions.push(...session.cdp.uncaughtExceptions);
    session.cdp.close();
    killPidTree(session.child.pid);
    session = null;
    await sleep(800);
    assert.equal(sweepStrayProcesses(webviewProfile, opts.cdpPort), 0, "Stray processes remained before cold restart");

    // === BOOT 2 (Cold Restart) ===
    session = await launchApp(1280, 860, "dark");
    const themeAfterRestart = await session.cdp.eval(`document.documentElement.getAttribute('data-theme')`);
    assert.equal(themeAfterRestart, "dark", `Dark theme did not persist across cold restart: ${themeAfterRestart}`);

    // Verify default-full-view opens DiffDrawer directly in .full-width after cold restart
    await waitFor(() => session.cdp.eval(`document.querySelector('.codex-app-layout')?.getAttribute('data-default-full-view') === 'true'`), "data-default-full-view === true after cold restart", 10000);
    const reopenedDiffForFullView = await triggerMenu(session.cdp, "视图", "显示/隐藏“变更”面板");
    assert.equal(reopenedDiffForFullView, true, "Failed to open DiffDrawer for default-full-view cold-restart check");
    await waitFor(() => session.cdp.eval(`!!document.querySelector('aside.diff-drawer.full-width')`), ".diff-drawer.full-width active after cold restart", 10000);
    await triggerMenu(session.cdp, "视图", "显示/隐藏“变更”面板");
    await waitFor(() => session.cdp.eval(`!document.querySelector('aside.diff-drawer')`), "DiffDrawer closed after default-full-view check", 8000);

    await openSettingsSlug(session.cdp, "general-settings");
    const appLanguageAfterRestart = await waitFor(() => session.cdp.eval(`(() => {
      const label = document.querySelector('#general-app-language span')?.textContent?.trim();
      const lang = document.documentElement.lang;
      return (label === 'English' && lang === 'en-US') ? { label, lang } : null;
    })()`), "general-app-language === English / en-US after restart", 10000);

    const confirmBeforeCloseAfterRestart = await waitFor(() => session.cdp.eval(`(() => {
      const label = document.querySelector('#general-confirm-before-close span')?.textContent?.trim();
      const attr = document.querySelector('.codex-app-layout')?.getAttribute('data-confirm-before-close');
      return (label === '始终' && attr === 'always') ? attr : null;
    })()`), "general-confirm-before-close === always after restart", 10000);

    const defaultFullViewAfterRestart = await waitFor(() => session.cdp.eval(`(() => {
      const checked = document.getElementById('general-default-full-view')?.checked === true;
      const attr = document.querySelector('.codex-app-layout')?.getAttribute('data-default-full-view') === 'true';
      return (checked && attr) ? true : null;
    })()`), "general-default-full-view === true after restart", 10000);

    await openSettingsSlug(session.cdp, "git-settings");
    const branchPrefixAfterRestart = await waitFor(() => session.cdp.eval(`(() => {
      const v = document.querySelector('#git-branch-prefix')?.value;
      return v === 'e2e/' ? v : null;
    })()`), "git-branch-prefix === e2e/ after restart", 10000);

    const mergeMethodAfterRestart = await waitFor(() => session.cdp.eval(`(() => {
      const grp = document.getElementById('git-pull-request-merge-method');
      const btn = document.getElementById('git-pull-request-merge-method-squash');
      return (grp?.getAttribute('data-value') === 'squash' && btn?.getAttribute('aria-pressed') === 'true') ? 'squash' : null;
    })()`), "git-pull-request-merge-method === squash after restart", 10000);

    const reviewDeliveryAfterRestart = await waitFor(() => session.cdp.eval(`(() => {
      const grp = document.getElementById('git-review-delivery');
      const btn = document.getElementById('git-review-delivery-detached');
      return (grp?.getAttribute('data-value') === 'detached' && btn?.getAttribute('aria-pressed') === 'true') ? 'detached' : null;
    })()`), "git-review-delivery === detached after restart", 10000);

    await openSettingsSlug(session.cdp, "worktrees");
    const creationPreferenceAfterRestart = await waitFor(() => session.cdp.eval(`(() => {
      const holder = document.querySelector('[data-worktree-creation-preference="dirty"]');
      const label = document.querySelector('#worktree-creation-preference span')?.textContent?.trim();
      return (holder && label === '检出目录存在未提交的更改或未跟踪文件时允许') ? 'dirty' : null;
    })()`), "worktree-creation-preference === dirty after restart", 10000);

    const keepCountAfterRestart = await waitFor(() => session.cdp.eval(`(() => {
      const v = document.querySelector('#worktree-keep-count')?.value;
      return v === '12' ? v : null;
    })()`), "worktree-keep-count === 12 after restart", 10000);

    await session.cdp.shot("j4-cold-restart-dark-worktrees.png");
    return {
      sectionsChecked: slugs.length,
      keyboardFilter: { kbBefore, kbFiltered, kbAfterEsc },
      persistedAfterColdRestart: {
        theme: themeAfterRestart,
        appLanguage: appLanguageAfterRestart,
        confirmBeforeClose: confirmBeforeCloseAfterRestart,
        defaultFullView: defaultFullViewAfterRestart,
        gitBranchPrefix: branchPrefixAfterRestart,
        gitPullRequestMergeMethod: mergeMethodAfterRestart,
        gitReviewDelivery: reviewDeliveryAfterRestart,
        worktreeCreationPreference: creationPreferenceAfterRestart,
        worktreeKeepCount: keepCountAfterRestart,
      },
    };
  });

  // J5: Secondary views routing + Narrow 960x700 + Dark zero overflow
  await runJourney("J5-views-narrow-and-dark", "Secondary rail views, Explore popover, narrow 960x700, and dark zero-overflow", async () => {
    const viewChecks = {};
    for (const [key, label] of [
      ["space", "Space"],
      ["scheduled", "定时任务"],
      ["plugins", "插件"],
      ["code-review", "代码审查"],
    ]) {
      assert.equal(await clickRail(session.cdp, label), true, `Rail button ${label} not found`);
      const ov = await session.cdp.eval(`document.documentElement.scrollWidth > document.documentElement.clientWidth`);
      assert.equal(ov, false, `${key} overflows at 1280x860 dark`);
      viewChecks[key] = { overflow1280Dark: ov };
    }

    // Explore popover + GPTs + Images
    assert.equal(await clickRail(session.cdp, "探索"), true, "Explore button missing");
    await sleep(250);
    const exploreCount = await session.cdp.eval(`document.querySelectorAll('.nav-rail-popover[aria-label="更多功能"] button').length`);
    assert.ok(exploreCount >= 6, `Expected >=6 Explore items, got ${exploreCount}`);

    for (const [key, textMatch] of [["gpts", "GPTs"], ["images", "图像"]]) {
      await clickRail(session.cdp, "探索");
      await sleep(200);
      const clicked = await session.cdp.eval(`(() => {
        const menu = document.querySelector('.nav-rail-popover[aria-label="更多功能"]');
        const item = menu ? Array.from(menu.querySelectorAll('button')).find(b => (b.textContent || '').includes(${JSON.stringify(textMatch)})) : null;
        if (!item) return false;
        item.click();
        return true;
      })()`);
      assert.equal(clicked, true, `Explore item ${textMatch} missing`);
      await sleep(450);
      const ov = await session.cdp.eval(`document.documentElement.scrollWidth > document.documentElement.clientWidth`);
      assert.equal(ov, false, `${key} overflows at 1280x860 dark`);
      viewChecks[key] = { overflow1280Dark: ov };
    }

    // Narrow 960x700 responsiveness sweep
    await session.cdp.send("Emulation.setDeviceMetricsOverride", { width: 960, height: 700, deviceScaleFactor: 1, mobile: false });
    await sleep(300);
    const narrowChecks = {};
    await clickRail(session.cdp, "首页");
    narrowChecks.home = await session.cdp.eval(`document.documentElement.scrollWidth > document.documentElement.clientWidth`);
    assert.equal(narrowChecks.home, false, "Home overflows at 960x700");

    for (const slug of ["general-settings", "worktrees", "plugins-settings"]) {
      await openSettingsSlug(session.cdp, slug);
      narrowChecks[slug] = await session.cdp.eval(`document.documentElement.scrollWidth > document.documentElement.clientWidth`);
      assert.equal(narrowChecks[slug], false, `${slug} overflows at 960x700`);
    }
    await session.cdp.shot("j5-narrow-960x700-dark.png");
    return { exploreCount, viewChecks, narrowChecks };
  });

  // J6: Pets Live Preview Stage + in-app Mini Quick Chat + Cold Restart + Phase B standalone mini-pet window
  await runJourney("J6-pets", "Pets Live Preview Stage, rocky/160/always-visible cold restart, in-app Quick Chat, and standalone mini-pet window", async () => {
    await session.cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false });
    await sleep(250);

    // 1) Dark theme pets Live Preview Stage zero-overflow check
    await openSettingsSlug(session.cdp, "pets");
    await waitFor(() => session.cdp.eval(`!!document.querySelector('[data-testid="pets-live-stage"] [data-testid="builtin-pet-avatar"]')`), "dark pets live stage ready", 10000);
    const darkPetsOverflow = await session.cdp.eval(`document.documentElement.scrollWidth > document.documentElement.clientWidth`);
    assert.equal(darkPetsOverflow, false, "pets settings overflows in dark theme");

    // 2) Switch to Light theme for light Live Preview Stage + interactive controls
    await openSettingsSlug(session.cdp, "appearance");
    await waitFor(() => session.cdp.eval(`!!document.querySelector('input[name="appearance-mode"][value="light"]')`), "light appearance radio in J6", 10000);
    await session.cdp.eval(`document.querySelector('input[name="appearance-mode"][value="light"]')?.click()`);
    await waitFor(() => session.cdp.eval(`document.documentElement.getAttribute('data-theme') === 'light'`), "light theme applied in J6", 10000);

    await openSettingsSlug(session.cdp, "pets");
    await waitFor(() => session.cdp.eval(`!!document.querySelector('[data-testid="pets-live-stage"] [data-testid="builtin-pet-avatar"]')`), "light pets live stage ready", 10000);
    const lightPetsOverflow = await session.cdp.eval(`document.documentElement.scrollWidth > document.documentElement.clientWidth`);
    assert.equal(lightPetsOverflow, false, "pets settings overflows in light theme");

    // Stage state buttons: 工作中 (running) & 待审批 (waiting)
    await session.cdp.eval(`Array.from(document.querySelectorAll('[aria-label="预览动画状态"] button')).find(b => b.textContent?.trim() === '工作中')?.click()`);
    await waitFor(() => session.cdp.eval(`document.querySelector('[data-testid="pets-live-stage"]')?.getAttribute('data-preview-state') === 'running'`), "stage state running", 5000);
    await session.cdp.eval(`Array.from(document.querySelectorAll('[aria-label="预览动画状态"] button')).find(b => b.textContent?.trim() === '待审批')?.click()`);
    await waitFor(() => session.cdp.eval(`document.querySelector('[data-testid="pets-live-stage"]')?.getAttribute('data-preview-state') === 'waiting'`), "stage state waiting", 5000);

    // Slider -> 160 -> Reset -> 112
    assert.equal(await setInputValue(session.cdp, "#pet-size", "160"), true, "#pet-size slider missing");
    await waitFor(() => session.cdp.eval(`document.querySelector('[data-testid="pets-live-stage"]')?.getAttribute('data-preview-size') === '160'`), "stage size === 160", 5000);
    await waitFor(() => session.cdp.eval(`(() => { const s = document.getElementById('pet-size'); return !!s && !s.disabled; })()`), "#pet-size save completed", 8000);
    await session.cdp.eval(`Array.from(document.querySelectorAll('.pets-size-control button')).find(b => b.textContent?.trim() === '重置')?.click()`);
    await waitFor(() => session.cdp.eval(`document.querySelector('[data-testid="pets-live-stage"]')?.getAttribute('data-preview-size') === '112'`), "stage size reset to 112", 5000);
    await waitFor(() => session.cdp.eval(`(() => { const s = document.getElementById('pet-size'); return !!s && !s.disabled; })()`), "#pet-size reset save completed", 8000);

    // 3) Select rocky, size=160, visibility=always-visible, wake in-app Mini & test Quick Chat capsule
    await session.cdp.eval(`document.querySelector('.pets-avatar-row:has([data-avatar-id="rocky"]) button.pets-select-btn')?.click()`);
    await waitFor(() => session.cdp.eval(`document.querySelector('[data-testid="pets-live-stage"]')?.getAttribute('data-preview-species') === 'rocky'`), "rocky species selected", 8000);
    assert.equal(await setInputValue(session.cdp, "#pet-size", "160"), true, "Failed setting #pet-size to 160");
    await waitFor(() => session.cdp.eval(`(() => {
      const stage = document.querySelector('[data-testid="pets-live-stage"]');
      const slider = document.getElementById('pet-size');
      return stage?.getAttribute('data-preview-size') === '160' && slider && !slider.disabled;
    })()`), "rocky petSize=160 saved", 8000);

    await selectPreferenceOption(session.cdp, "pet-visibility", "始终可见");
    await waitFor(() => session.cdp.eval(`document.querySelector('#pet-visibility span')?.textContent?.trim() === '始终可见' && !document.getElementById('pet-visibility')?.disabled`), "pet-visibility saved as always-visible", 8000);

    // Verify #pets-toggle-mini both hides (if already shown via always-visible default) and wakes in-app Mini
    const toggleLabel = await session.cdp.eval(`document.getElementById('pets-toggle-mini')?.textContent?.trim() ?? ''`);
    if (toggleLabel === "收起 Mini") {
      await session.cdp.eval(`document.getElementById('pets-toggle-mini')?.click()`);
      await waitFor(() => session.cdp.eval(`!document.querySelector('[data-testid="codex-mascot-container"][data-standalone="false"]') && document.getElementById('pets-toggle-mini')?.textContent?.trim() === '唤醒 Mini'`), "in-app Mini collapsed via #pets-toggle-mini", 8000);
    }
    await session.cdp.eval(`document.getElementById('pets-toggle-mini')?.click()`);
    await waitFor(() => session.cdp.eval(`!!document.querySelector('[data-testid="codex-mascot-container"][data-standalone="false"]') && document.getElementById('pets-toggle-mini')?.textContent?.trim() === '收起 Mini'`), "in-app Mini mascot visible", 8000);
    await session.cdp.eval(`document.querySelector('[data-testid="avatar-mascot-button"]')?.click()`);
    await waitFor(() => session.cdp.eval(`!!document.querySelector('[data-testid="codex-quick-chat-capsule"] input.quick-chat-input')`), "Quick Chat capsule open", 5000);
    await session.cdp.eval(`document.querySelector('[data-testid="codex-quick-chat-capsule"] input.quick-chat-input')?.focus()`);
    await session.cdp.send("Input.insertText", { text: "中文悬浮快捷问答测试" });
    const typedQuickChat = await session.cdp.eval(`document.querySelector('[data-testid="codex-quick-chat-capsule"] input.quick-chat-input')?.value ?? ''`);
    assert.ok(typedQuickChat.includes("中文悬浮快捷问答测试"), `Quick Chat Chinese input mismatch: ${JSON.stringify(typedQuickChat)}`);
    await session.cdp.shot("j6-pets-stage-and-mini.png");
    await session.cdp.key("Escape");
    await waitFor(() => session.cdp.eval(`!document.querySelector('[data-testid="codex-quick-chat-capsule"]')`), "Quick Chat capsule collapsed on Escape", 5000);

    // 4) Cold restart readback: rocky / 160 / always-visible + in-app Mini auto-visible
    report.consoleErrors.push(...session.cdp.consoleErrors);
    report.uncaughtExceptions.push(...session.cdp.uncaughtExceptions);
    session.cdp.close();
    killPidTree(session.child.pid);
    session = null;
    await sleep(800);
    assert.equal(sweepStrayProcesses(webviewProfile, opts.cdpPort), 0, "Stray processes remained before J6 cold restart");

    session = await launchApp(1280, 860, "light");
    const autoMiniSpecies = await waitFor(() => session.cdp.eval(`(() => {
      const container = document.querySelector('[data-testid="codex-mascot-container"][data-standalone="false"]');
      const svg = container?.querySelector('[data-testid="builtin-pet-avatar"]');
      return svg?.getAttribute('data-pet-species') || null;
    })()`), "always-visible Mini auto-visible after cold restart", 12000);
    assert.equal(autoMiniSpecies, "rocky", `Expected auto Mini species rocky after restart, got ${autoMiniSpecies}`);

    await openSettingsSlug(session.cdp, "pets");
    const persistedPets = await waitFor(() => session.cdp.eval(`(() => {
      const stage = document.querySelector('[data-testid="pets-live-stage"]');
      const size = document.getElementById('pet-size')?.value;
      const vis = document.querySelector('#pet-visibility span')?.textContent?.trim();
      const rockyBtn = document.querySelector('.pets-avatar-row:has([data-avatar-id="rocky"]) button.pets-select-btn');
      if (stage?.getAttribute('data-preview-species') !== 'rocky' || stage?.getAttribute('data-preview-size') !== '160') return null;
      if (size !== '160' || vis !== '始终可见' || rockyBtn?.getAttribute('aria-pressed') !== 'true') return null;
      return { species: 'rocky', size: '160', visibility: 'always-visible' };
    })()`), "pets rocky/160/always-visible persisted after cold restart", 10000);

    // 5) Phase B standalone transparent always-on-top mini-pet window
    await waitFor(() => session.cdp.eval(`(() => {
      const t = document.getElementById('pet-desktop-window-toggle');
      return !!t && !t.disabled;
    })()`), "#pet-desktop-window-toggle enabled", 8000);
    await session.cdp.eval(`document.getElementById('pet-desktop-window-toggle')?.click()`);
    try {
      await waitFor(() => session.cdp.eval(`document.getElementById('pet-desktop-window-toggle')?.checked === true && !document.querySelector('[data-testid="codex-mascot-container"]')`), "in-app Mini hidden when standalone mini-pet enabled", 12000);
    } catch (err) {
      const diag = await session.cdp.eval(`(() => ({
        checked: document.getElementById('pet-desktop-window-toggle')?.checked ?? null,
        disabled: document.getElementById('pet-desktop-window-toggle')?.disabled ?? null,
        hasMascot: !!document.querySelector('[data-testid="codex-mascot-container"]'),
        alerts: Array.from(document.querySelectorAll('[role="alert"]')).map(el => el.textContent?.trim()),
      }))()`);
      await session.cdp.shot("j6-debug-toggle-fail.png").catch(() => {});
      throw new Error(`${err.message}; diag=${JSON.stringify(diag)}`);
    }

    const miniTarget = await waitFor(async () => {
      const res = await fetch(`http://127.0.0.1:${opts.cdpPort}/json/list`);
      if (!res.ok) return null;
      const list = await res.json();
      return list.find(item => item.type === "page" && String(item.url || "").includes("utility=mini-pet")) || null;
    }, "CDP target ?utility=mini-pet", 15000);

    let miniCdp = null;
    let standaloneRendered = null;
    try {
      miniCdp = new CDP(miniTarget.webSocketDebuggerUrl);
      await miniCdp.ready;
      await miniCdp.send("Runtime.enable");
      await miniCdp.send("Page.enable");
      standaloneRendered = await waitFor(() => miniCdp.eval(`(() => {
        const c = document.querySelector('[data-testid="codex-mascot-container"][data-standalone="true"]');
        const svg = c?.querySelector('[data-testid="builtin-pet-avatar"]');
        return c && svg ? { standalone: true, species: svg.getAttribute('data-pet-species'), state: svg.getAttribute('data-pet-state') } : null;
      })()`), "standalone mini-pet DOM rendered", 12000);
      await sleep(300);
      await miniCdp.shot("j6-mini-pet-standalone.png");
      report.consoleErrors.push(...miniCdp.consoleErrors);
      report.uncaughtExceptions.push(...miniCdp.uncaughtExceptions);
    } finally {
      miniCdp?.close();
    }

    // Close standalone window via toggle and confirm clean toggle state
    await session.cdp.eval(`document.getElementById('pet-desktop-window-toggle')?.click()`);
    await waitFor(() => session.cdp.eval(`document.getElementById('pet-desktop-window-toggle')?.checked === false`), "standalone mini-pet toggle off", 10000);

    return {
      darkPetsOverflow,
      lightPetsOverflow,
      persistedAfterColdRestart: persistedPets,
      autoMiniSpeciesAfterRestart: autoMiniSpecies,
      standaloneTargetUrl: miniTarget.url,
      standaloneRendered,
    };
  });

  // J7: Win32/UIA Computer Use + --computer-use-mcp + Appshots target picker -> composer attachment -> preview
  await runJourney("J7-computer-use-and-appshots", "Win32/UIA Computer Use, MCP stdio smoke, and Appshots full composer flow", async () => {
    // 1) Launch lightweight isolated normal-privilege target WinForms window
    const targetScript = [
      "Add-Type -AssemblyName System.Windows.Forms;",
      "Add-Type -AssemblyName System.Drawing;",
      "$f = New-Object System.Windows.Forms.Form;",
      "$f.Text = 'Codex E2E Target Window';",
      "$f.Width = 420; $f.Height = 220;",
      "$f.StartPosition = 'Manual'; $f.Location = New-Object System.Drawing.Point(80, 80);",
      "$lbl = New-Object System.Windows.Forms.Label;",
      "$lbl.Text = 'E2E_TARGET_LABEL'; $lbl.Location = New-Object System.Drawing.Point(20, 20); $lbl.AutoSize = $true;",
      "$tb = New-Object System.Windows.Forms.TextBox;",
      "$tb.Name = 'E2E_TARGET_TEXT_BOX'; $tb.Text = 'E2E_TARGET_TEXT_BOX';",
      "$tb.Location = New-Object System.Drawing.Point(20, 55); $tb.Width = 320;",
      "$f.Controls.Add($lbl); $f.Controls.Add($tb);",
      "$f.Add_Shown({ [Console]::Out.WriteLine(\"READY:$PID\"); [Console]::Out.Flush() });",
      "[System.Windows.Forms.Application]::Run($f)"
    ].join(" ");
    targetWinChild = spawn("powershell", ["-NoProfile", "-Sta", "-Command", targetScript], {
      stdio: ["ignore", "pipe", "ignore"],
    });
    let targetPid = null;
    await new Promise((resolve, reject) => {
      let buf = "";
      const timer = setTimeout(() => reject(new Error("Timeout waiting for E2E target window READY")), 15000);
      targetWinChild.stdout.on("data", (chunk) => {
        buf += chunk.toString("utf8");
        const m = buf.match(/READY:(\d+)/);
        if (m) {
          targetPid = Number(m[1]);
          clearTimeout(timer);
          resolve();
        }
      });
      targetWinChild.once("exit", (code) => {
        clearTimeout(timer);
        if (!targetPid) reject(new Error(`Target window exited prematurely with ${code}`));
      });
    });
    await sleep(450);

    // 2) Computer Use settings: ready status, detect target window, preview PNG + UIA, emergency stop, allowlist grant/revoke
    await openSettingsSlug(session.cdp, "computer-use");
    await waitFor(() => session.cdp.eval(`!!document.querySelector('[data-testid="computer-use-settings"]') && !!document.getElementById('computer-use-status')?.textContent?.trim()`), "computer-use settings ready", 10000);
    await session.cdp.eval(`document.getElementById('computer-use-refresh-windows')?.click()`);

    const targetRow = await waitFor(() => session.cdp.eval(`(() => {
      const rows = Array.from(document.querySelectorAll('[data-testid="computer-use-window-row"]'));
      const row = rows.find(r => (r.textContent || '').includes('Codex E2E Target Window'));
      if (!row) return null;
      return { hwnd: row.getAttribute('data-hwnd'), elevated: row.getAttribute('data-elevated') };
    })()`), "Codex E2E Target Window in #computer-use-window-list", 12000);
    assert.equal(targetRow.elevated, "false", `Expected non-elevated target window, got elevated=${targetRow.elevated}`);

    await waitFor(() => session.cdp.eval(`(() => {
      const row = Array.from(document.querySelectorAll('[data-testid="computer-use-window-row"]')).find(r => (r.textContent || '').includes('Codex E2E Target Window'));
      const btn = row?.querySelector('[data-testid="computer-use-preview-window"]');
      return !!btn && !btn.disabled;
    })()`), "Computer Use preview button enabled", 8000);

    await session.cdp.eval(`(() => {
      const row = Array.from(document.querySelectorAll('[data-testid="computer-use-window-row"]')).find(r => (r.textContent || '').includes('Codex E2E Target Window'));
      row?.querySelector('[data-testid="computer-use-preview-window"]')?.click();
    })()`);
    let cuPreview;
    try {
      cuPreview = await waitFor(() => session.cdp.eval(`(() => {
        const box = document.getElementById('computer-use-preview');
        const img = document.querySelector('[data-testid="computer-use-preview-image"]');
        if (!box || !img) return null;
        const src = img.getAttribute('src') || '';
        if (!src.startsWith('data:image/png;base64,') || !img.complete || img.naturalWidth <= 50) return null;
        return { width: img.naturalWidth, height: img.naturalHeight, hasBoxText: (box.textContent || '').includes('E2E_TARGET_TEXT_BOX') };
      })()`), "Computer Use live PNG + UIA preview", 15000);
    } catch (err) {
      const cuDiag = await session.cdp.eval(`(() => ({
        status: document.getElementById('computer-use-status')?.textContent?.trim(),
        alerts: Array.from(document.querySelectorAll('[data-testid="computer-use-settings"] [role="alert"]')).map(el => el.textContent?.trim()),
        hasBox: !!document.getElementById('computer-use-preview'),
        boxText: document.getElementById('computer-use-preview')?.textContent?.slice(0, 240) ?? null,
        imgSrcHead: document.querySelector('[data-testid="computer-use-preview-image"]')?.getAttribute('src')?.slice(0, 40) ?? null,
        imgW: document.querySelector('[data-testid="computer-use-preview-image"]')?.naturalWidth ?? null,
      }))()`);
      throw new Error(`${err.message}; cuDiag=${JSON.stringify(cuDiag)}`);
    }
    assert.equal(cuPreview.hasBoxText, true, "Computer Use UIA tree missing E2E_TARGET_TEXT_BOX");
    await session.cdp.shot("j7-computer-use-preview.png");

    // Emergency stop & resume
    await session.cdp.eval(`document.getElementById('computer-use-emergency-stop')?.click()`);
    await waitFor(() => session.cdp.eval(`(() => {
      const stopBtn = document.getElementById('computer-use-emergency-stop');
      const previewBtn = Array.from(document.querySelectorAll('[data-testid="computer-use-window-row"]')).find(r => (r.textContent || '').includes('Codex E2E Target Window'))?.querySelector('[data-testid="computer-use-preview-window"]');
      return stopBtn?.textContent?.trim() === '恢复操控' && !stopBtn.disabled && previewBtn?.disabled === true;
    })()`), "emergency stop disables preview action", 8000);
    await session.cdp.eval(`document.getElementById('computer-use-emergency-stop')?.click()`);
    await waitFor(() => session.cdp.eval(`(() => {
      const stopBtn = document.getElementById('computer-use-emergency-stop');
      const previewBtn = Array.from(document.querySelectorAll('[data-testid="computer-use-window-row"]')).find(r => (r.textContent || '').includes('Codex E2E Target Window'))?.querySelector('[data-testid="computer-use-preview-window"]');
      return stopBtn?.textContent?.trim() === '紧急停止' && !stopBtn.disabled && previewBtn?.disabled === false;
    })()`), "clearing emergency stop re-enables preview action", 8000);

    // Grant & revoke allowlist
    await session.cdp.eval(`(() => {
      const row = Array.from(document.querySelectorAll('[data-testid="computer-use-window-row"]')).find(r => (r.textContent || '').includes('Codex E2E Target Window'));
      row?.querySelector('[data-testid="computer-use-toggle-auth"]')?.click();
    })()`);
    await waitFor(() => session.cdp.eval(`document.querySelectorAll('#computer-use-allowlist [data-testid="computer-use-allowlist-row"]').length >= 1`), "allowlist row added", 10000);
    await session.cdp.eval(`document.querySelector('#computer-use-allowlist [data-testid="computer-use-revoke-app"]')?.click()`);
    await waitFor(() => session.cdp.eval(`document.querySelectorAll('#computer-use-allowlist [data-testid="computer-use-allowlist-row"]').length === 0`), "allowlist row revoked", 10000);

    // 3) Direct stdio smoke on `codex-tauri.exe --computer-use-mcp`
    const mcpResult = await new Promise((resolve, reject) => {
      const mcp = spawn(opts.exe, ["--computer-use-mcp"], {
        env: { ...process.env, CODEX_HOME: codexHome },
        stdio: ["pipe", "pipe", "ignore"],
      });
      let out = "";
      const timer = setTimeout(() => {
        killPidTree(mcp.pid);
        reject(new Error("Timeout waiting for --computer-use-mcp tools/list response"));
      }, 10000);
      mcp.stdout.on("data", (d) => {
        out += d.toString("utf8");
        const lines = out.split(/\r?\n/).filter(Boolean);
        if (lines.length >= 2) {
          clearTimeout(timer);
          mcp.stdin.end();
          killPidTree(mcp.pid);
          try {
            const initResp = JSON.parse(lines[0]);
            const listResp = JSON.parse(lines[1]);
            resolve({ initResp, listResp });
          } catch (e) {
            reject(e);
          }
        }
      });
      mcp.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }) + "\n");
      mcp.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }) + "\n");
    });
    const mcpToolNames = (mcpResult.listResp?.result?.tools || []).map(t => t.name);
    assert.ok(mcpToolNames.includes("computer_use_list_windows"), `Missing computer_use_list_windows in ${JSON.stringify(mcpToolNames)}`);
    assert.ok(!mcpToolNames.includes("computer_use_grant_app"), `MCP must never expose computer_use_grant_app: ${JSON.stringify(mcpToolNames)}`);

    // 4) Appshots: Home -> Composer '+' -> Appshots -> target picker -> attachment PNG -> preview -> remove
    await clickRail(session.cdp, "首页");
    await session.cdp.eval(`document.querySelector('button.composer-icon-circle-btn[title="添加文件、照片或切换模式"]')?.click()`);
    await waitFor(() => session.cdp.eval(`!!document.querySelector('[data-testid="appshots-menu-trigger"]')`), "Appshots menu item in Composer + menu", 5000);
    await session.cdp.eval(`document.querySelector('[data-testid="appshots-menu-trigger"]')?.click()`);
    await waitFor(() => session.cdp.eval(`!!document.getElementById('appshots-target-picker-dialog')`), "#appshots-target-picker-dialog open", 8000);

    await waitFor(() => session.cdp.eval(`Array.from(document.querySelectorAll('[data-testid="appshots-target-item"]')).some(b => (b.getAttribute('data-title') || '').includes('Codex E2E Target Window'))`), "Codex E2E Target Window listed in Appshots picker", 12000);
    await session.cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('[data-testid="appshots-target-item"]')).find(b => (b.getAttribute('data-title') || '').includes('Codex E2E Target Window'));
      btn?.click();
    })()`);

    let appshotThumb;
    try {
      appshotThumb = await waitFor(() => session.cdp.eval(`(() => {
        const card = document.querySelector('.appshot-attachment[data-appshot-attachment="true"]');
        const img = card?.querySelector('.appshot-transition img');
        if (!card || !img) return null;
        const src = img.getAttribute('src') || '';
        if (!src.startsWith('data:image/png;base64,') || !img.complete || img.naturalWidth <= 50) return null;
        return { width: img.naturalWidth, height: img.naturalHeight };
      })()`), "Composer Appshot PNG attachment rendered", 15000);
    } catch (err) {
      const appDiag = await session.cdp.eval(`(() => ({
        pickerOpen: !!document.getElementById('appshots-target-picker-dialog'),
        pickerError: document.querySelector('[data-testid="appshots-target-error"]')?.textContent?.trim() ?? null,
        toast: document.querySelector('.app-global-toast')?.textContent?.trim() ?? null,
        cardCount: document.querySelectorAll('.appshot-attachment').length,
        cardHtml: document.querySelector('.appshot-attachment')?.outerHTML?.slice(0, 300) ?? null,
      }))()`);
      throw new Error(`${err.message}; appDiag=${JSON.stringify(appDiag)}`);
    }
    await session.cdp.shot("j7-appshot-composer.png");

    // Open preview modal and inspect accessibility text
    await session.cdp.eval(`document.querySelector('.appshot-attachment[data-appshot-attachment="true"]')?.click()`);
    await waitFor(() => session.cdp.eval(`!!document.querySelector('.appshot-preview[role="dialog"]')`), "Appshot preview dialog open", 5000);
    const hasTextToggle = await session.cdp.eval(`!!document.querySelector('.appshot-preview button[aria-label="显示无障碍文本"]')`);
    let previewContainsText = false;
    if (hasTextToggle) {
      await session.cdp.eval(`document.querySelector('.appshot-preview button[aria-label="显示无障碍文本"]')?.click()`);
      const textBody = await waitFor(() => session.cdp.eval(`document.querySelector('.appshot-preview-viewport.appshot-preview-text-mode')?.textContent || null`), "Appshot preview text mode", 5000);
      previewContainsText = textBody.includes("Codex E2E Target Window") || textBody.includes("E2E_TARGET_TEXT_BOX");
      assert.equal(previewContainsText, true, `Appshot AX text missing target content: ${textBody.slice(0, 200)}`);
    }
    await session.cdp.eval(`document.querySelector('.appshot-preview button[aria-label="关闭图片预览"]')?.click()`);
    await waitFor(() => session.cdp.eval(`!document.querySelector('.appshot-preview[role="dialog"]')`), "Appshot preview closed", 5000);

    // Remove attachment chip and verify cleared
    await session.cdp.eval(`document.querySelector('.appshot-attachment .appshot-remove')?.click()`);
    await waitFor(() => session.cdp.eval(`document.querySelectorAll('.appshot-attachment[data-appshot-attachment="true"]').length === 0`), "Appshot attachment removed", 5000);

    return {
      targetPid,
      targetRow,
      cuPreview,
      mcpToolsCount: mcpToolNames.length,
      appshotThumb,
      previewContainsText,
    };
  });

  // J8: Builtin WebView2 Browser + Voice Settings & Cold Restart
  await runJourney("J8-browser-and-voice", "Builtin WebView2 browser (X-Frame-Options: DENY, redaction, zero IPC) and Voice settings cold restart", async () => {
    browserHttpServer = http.createServer((req, res) => {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader("Content-Security-Policy", "frame-ancestors 'none'");
      if (req.url === "/page2") {
        res.end(`<!doctype html><html><head><title>E2E Page 2</title></head><body><h1>E2E Browser Page 2</h1><p>Second page content</p></body></html>`);
      } else {
        res.end(`<!doctype html><html><head><title>E2E Page 1</title></head><body><h1>E2E Browser Page 1</h1><form><input type="password" value="TOP_SECRET_E2E_PW" /></form><div id="ipc-probe-status">IPC_PROBE_PENDING</div><script>(async()=>{const el=document.getElementById('ipc-probe-status');const inv=window.__TAURI_INTERNALS__&&window.__TAURI_INTERNALS__.invoke;if(typeof inv!=='function'){el.textContent='IPC_ACL_BLOCKED:no-invoke';return;}try{await inv('desktop_state_get',{key:'e2e'});el.textContent='IPC_ACL_BREACH:desktop_state_get';return;}catch{}try{await inv('computer_use_list_windows',{});el.textContent='IPC_ACL_BREACH:computer_use_list_windows';return;}catch{}el.textContent='IPC_ACL_BLOCKED';})();</script></body></html>`);
      }
    });
    await new Promise((resolve) => browserHttpServer.listen(0, "127.0.0.1", resolve));
    const port = browserHttpServer.address().port;
    const url1 = `http://127.0.0.1:${port}/page1`;
    const url2 = `http://127.0.0.1:${port}/page2`;

    async function submitBrowserAddress(cdp, nextUrl) {
      await cdp.eval(`(() => {
        const el = document.querySelector('[data-testid="browser-address-input"]');
        if (!el) return false;
        el.focus();
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(el, ${JSON.stringify(nextUrl)});
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()`);
      await sleep(100);
      await cdp.eval(`document.querySelector('[data-testid="browser-address-input"]')?.closest('form')?.requestSubmit()`);
    }

    // Open DiffDrawer -> '+' new tab -> navigate to /page1
    const drawerAlreadyOpen = await session.cdp.eval(`!!document.querySelector('aside.diff-drawer')`);
    if (!drawerAlreadyOpen) {
      assert.equal(await triggerMenu(session.cdp, "视图", "显示/隐藏“变更”面板"), true, "Failed to open DiffDrawer for J8");
      await waitFor(() => session.cdp.eval(`!!document.querySelector('aside.diff-drawer')`), "DiffDrawer visible for J8", 8000);
    }
    await session.cdp.eval(`document.querySelector('button.diff-tab-add-btn[title="新标签页"]')?.click()`);
    await waitFor(() => session.cdp.eval(`!!document.querySelector('[data-testid="new-tab-page"] [data-testid="browser-address-input"]')`), "NewTabPage browser address input ready", 6000);
    await submitBrowserAddress(session.cdp, url1);

    const tabId = await waitFor(() => session.cdp.eval(`(() => {
      const host = document.querySelector('[data-testid="in-app-browser-native-host"]');
      if (!host) return null;
      const loading = host.getAttribute('data-browser-loading');
      const curUrl = host.getAttribute('data-browser-url') || '';
      const id = host.getAttribute('data-browser-tab-id');
      return (loading === 'false' && curUrl.includes('/page1') && id) ? id : null;
    })()`), "native browser tab loaded /page1", 15000);

    let snap1;
    try {
      snap1 = await waitFor(() => session.cdp.eval(`(async () => {
        try {
          const s = await window.__TAURI_INTERNALS__.invoke('browser_tab_snapshot', { tabId: ${JSON.stringify(tabId)} });
          window.__e2eLastSnap1 = { ok: true, s };
          return (s && typeof s.textSnippet === 'string' && s.textSnippet.includes('E2E Browser Page 1') && (s.textSnippet.includes('IPC_ACL_BLOCKED') || s.textSnippet.includes('IPC_ACL_BREACH'))) ? s : null;
        } catch (err) {
          window.__e2eLastSnap1 = { ok: false, err: String(err) };
          return null;
        }
      })()`), "browser_tab_snapshot contains E2E Browser Page 1 + IPC ACL result", 12000);
    } catch (err) {
      const snapDiag = await session.cdp.eval(`(() => {
        const host = document.querySelector('[data-testid="in-app-browser-native-host"]');
        return {
          tabId: ${JSON.stringify(tabId)},
          hostAttrs: host ? { url: host.getAttribute('data-browser-url'), loading: host.getAttribute('data-browser-loading'), visible: host.getAttribute('data-browser-visible'), text: host.textContent?.trim() } : null,
          lastSnap: window.__e2eLastSnap1 ?? null,
        };
      })()`);
      throw new Error(`${err.message}; snapDiag=${JSON.stringify(snapDiag)}`);
    }
    assert.equal(snap1.textSnippet.includes("TOP_SECRET_E2E_PW"), false, `Password leaked in snapshot: ${snap1.textSnippet}`);
    assert.ok(snap1.redactedPasswordCount >= 1, `Expected redactedPasswordCount >= 1, got ${snap1.redactedPasswordCount}`);
    assert.ok(snap1.textSnippet.includes("IPC_ACL_BLOCKED"), `Expected IPC_ACL_BLOCKED in snapshot: ${snap1.textSnippet}`);
    assert.equal(snap1.textSnippet.includes("IPC_ACL_BREACH"), false, `Unexpected IPC ACL breach in snapshot: ${snap1.textSnippet}`);
    await session.cdp.shot("j8-builtin-browser.png");

    // Navigate to /page2 then back to /page1
    await submitBrowserAddress(session.cdp, url2);
    await waitFor(() => session.cdp.eval(`(() => {
      const host = document.querySelector('[data-testid="in-app-browser-native-host"]');
      const back = document.querySelector('[data-testid="browser-back-btn"]');
      return host?.getAttribute('data-browser-loading') === 'false'
        && (host?.getAttribute('data-browser-url') || '').includes('/page2')
        && back && !back.disabled;
    })()`), "native browser navigated /page2 with back enabled", 15000);
    const snap2 = await waitFor(() => session.cdp.eval(`(async () => {
      try {
        const s = await window.__TAURI_INTERNALS__.invoke('browser_tab_snapshot', { tabId: ${JSON.stringify(tabId)} });
        return (s && typeof s.textSnippet === 'string' && s.textSnippet.includes('E2E Browser Page 2')) ? s : null;
      } catch {
        return null;
      }
    })()`), "browser_tab_snapshot contains E2E Browser Page 2", 12000);

    await session.cdp.eval(`document.querySelector('[data-testid="browser-back-btn"]')?.click()`);
    await waitFor(() => session.cdp.eval(`(() => {
      const host = document.querySelector('[data-testid="in-app-browser-native-host"]');
      return host?.getAttribute('data-browser-loading') === 'false'
        && (host?.getAttribute('data-browser-url') || '').includes('/page1');
    })()`), "native browser back to /page1", 15000);
    const snapBack = await waitFor(() => session.cdp.eval(`(async () => {
      try {
        const s = await window.__TAURI_INTERNALS__.invoke('browser_tab_snapshot', { tabId: ${JSON.stringify(tabId)} });
        return (s && typeof s.textSnippet === 'string' && s.textSnippet.includes('E2E Browser Page 1')) ? s : null;
      } catch {
        return null;
      }
    })()`), "browser_tab_snapshot after back contains E2E Browser Page 1", 12000);

    // Close browser tab and DiffDrawer cleanly so Settings views render unobstructed
    await session.cdp.eval(`document.querySelector('button.diff-tab-pill.active .diff-tab-close')?.click()`);
    await waitFor(() => session.cdp.eval(`!document.querySelector('[data-testid="in-app-browser-native-host"]')`), "browser tab closed cleanly", 8000);
    await session.cdp.eval(`document.querySelector('aside.diff-drawer button[title="收起右侧工作台 ([|])"]')?.click()`);
    await waitFor(() => session.cdp.eval(`!document.querySelector('aside.diff-drawer')`), "DiffDrawer closed cleanly", 8000);

    await openSettingsSlug(session.cdp, "browser-use");
    const browserProfileDir = await waitFor(() => session.cdp.eval(`(() => {
      const root = document.querySelector('[data-testid="browser-use-settings"]');
      const dir = document.querySelector('[data-testid="browser-profile-dir"]')?.textContent || '';
      const status = document.getElementById('browser-profile-status')?.textContent || '';
      const btn = document.getElementById('browser-clear-data');
      return (root && dir.includes('browser-profile') && status.includes('已就绪') && btn && !btn.disabled) ? dir.trim() : null;
    })()`), "browser-use settings ready", 10000);
    // Batch 5A E2E regression: Browser Clear Data confirmation dialog (cancel + focus restore, then confirm)
    await session.cdp.eval(`document.getElementById('browser-clear-data')?.click()`);
    await waitFor(() => session.cdp.eval(`!!document.getElementById('browser-clear-data-confirm-dialog')?.open`), "#browser-clear-data-confirm-dialog open", 6000);
    await session.cdp.eval(`document.getElementById('browser-clear-data-confirm-cancel')?.click()`);
    await waitFor(() => session.cdp.eval(`!document.getElementById('browser-clear-data-confirm-dialog') && !document.querySelector('[data-testid="browser-clear-notice"]')`), "#browser-clear-data-confirm-dialog cancelled without clearing", 6000);
    await session.cdp.eval(`document.getElementById('browser-clear-data')?.click()`);
    await waitFor(() => session.cdp.eval(`!!document.getElementById('browser-clear-data-confirm-dialog')?.open`), "#browser-clear-data-confirm-dialog reopened", 6000);
    await session.cdp.eval(`document.getElementById('browser-clear-data-confirm-submit')?.click()`);
    const browserClearNotice = await waitFor(() => session.cdp.eval(`document.querySelector('[data-testid="browser-clear-notice"]')?.textContent?.trim() || null`), "browser-clear-notice shown", 10000);

    // Voice settings: microphone, honest offline Realtime gate, zh-CN + whisper-local + playSounds=false, composer button, cold restart
    await openSettingsSlug(session.cdp, "voice");
    const voiceGate = await waitFor(() => session.cdp.eval(`(() => {
      const root = document.querySelector('[data-testid="voice-settings"]');
      const mic = document.getElementById('voice-microphone');
      const status = document.getElementById('voice-realtime-status')?.textContent?.trim() || '';
      const realtimeSection = document.getElementById('voice-realtime-heading')?.closest('section');
      const fakeRealtimeSwitch = !!realtimeSection?.querySelector('[role="switch"]');
      return (root && mic && !mic.disabled && status.includes('OPENAI_API_KEY') && !fakeRealtimeSwitch) ? status : null;
    })()`), "voice settings honest Realtime gate ready", 10000);

    await selectPreferenceOption(session.cdp, "voice-language", "简体中文 (zh-CN)");
    await waitFor(() => session.cdp.eval(`document.querySelector('#voice-language span')?.textContent?.trim() === '简体中文 (zh-CN)' && !document.getElementById('voice-language')?.disabled`), "voice-language saved as zh-CN", 8000);
    await selectPreferenceOption(session.cdp, "voice-dictation-engine", "本地离线 (whisper.cpp)");
    await waitFor(() => session.cdp.eval(`document.querySelector('#voice-dictation-engine span')?.textContent?.trim() === '本地离线 (whisper.cpp)' && !document.getElementById('voice-dictation-engine')?.disabled`), "voice-dictation-engine saved as whisper-local", 8000);
    await waitFor(() => session.cdp.eval(`!!document.getElementById('voice-play-sounds') && !document.getElementById('voice-play-sounds').disabled`), "#voice-play-sounds enabled", 8000);
    await session.cdp.eval(`(() => {
      const sw = document.getElementById('voice-play-sounds');
      if (sw && sw.checked) sw.click();
    })()`);
    await waitFor(() => session.cdp.eval(`document.getElementById('voice-play-sounds')?.checked === false && !document.getElementById('voice-play-sounds')?.disabled`), "voice-play-sounds saved as false", 8000);
    await session.cdp.shot("j8-voice-settings.png");

    assert.equal(await clickRail(session.cdp, "首页"), true, "Failed returning Home for voice button check");
    const composerVoiceReady = await waitFor(() => session.cdp.eval(`(() => {
      const btn = document.querySelector('[data-testid="composer-voice-dictation-btn"]');
      return !!btn && !btn.disabled;
    })()`), "composer voice dictation button ready", 8000);

    // Cold restart readback for Voice preferences + confirm main preferences survived browser_clear_data
    report.consoleErrors.push(...session.cdp.consoleErrors);
    report.uncaughtExceptions.push(...session.cdp.uncaughtExceptions);
    session.cdp.close();
    killPidTree(session.child.pid);
    session = null;
    await sleep(800);
    assert.equal(sweepStrayProcesses(webviewProfile, opts.cdpPort), 0, "Stray processes remained before J8 cold restart");

    session = await launchApp(1280, 860, "dark");
    await openSettingsSlug(session.cdp, "voice");
    const voiceAfterRestart = await waitFor(() => session.cdp.eval(`(() => {
      const lang = document.querySelector('#voice-language span')?.textContent?.trim();
      const eng = document.querySelector('#voice-dictation-engine span')?.textContent?.trim();
      const sounds = document.getElementById('voice-play-sounds')?.checked;
      if (lang !== '简体中文 (zh-CN)' || eng !== '本地离线 (whisper.cpp)' || sounds !== false) return null;
      return { lang, engine: eng, playSounds: sounds };
    })()`), "voice settings persisted across cold restart", 10000);

    await openSettingsSlug(session.cdp, "worktrees");
    const mainPrefsIntact = await waitFor(() => session.cdp.eval(`document.querySelector('#worktree-keep-count')?.value === '12'`), "main preferences survived browser_clear_data", 8000);

    return {
      tabId,
      snap1: { url: snap1.url, redactedPasswordCount: snap1.redactedPasswordCount, tauriInternalsPresent: snap1.tauriInternalsPresent },
      snap2Url: snap2.url,
      snapBackUrl: snapBack.url,
      browserProfileDir,
      browserClearNotice,
      voiceGate,
      composerVoiceReady,
      voiceAfterRestart,
      mainPrefsIntact,
    };
  });
} finally {
  if (browserHttpServer) {
    try { browserHttpServer.close(); } catch {}
    browserHttpServer = null;
  }
  if (targetWinChild?.pid) {
    killPidTree(targetWinChild.pid);
    targetWinChild = null;
  }
  if (session) {
    report.consoleErrors.push(...session.cdp.consoleErrors);
    report.uncaughtExceptions.push(...session.cdp.uncaughtExceptions);
    session.cdp.close();
    killPidTree(session.child.pid);
    session = null;
    await sleep(600);
  }
  report.strayProcs = sweepStrayProcesses(webviewProfile, opts.cdpPort);
}

// Optional visual diff against frozen 26.1120 web-ref baseline (--with-ref)
if (opts.withRef) {
  const refDir = path.join(REPO_ROOT, ".ref", "parity", "web-ref-26.1120", "reference");
  const diffDir = path.join(outRoot, "diff");
  fs.mkdirSync(diffDir, { recursive: true });
  const pairs = [
    ["j1-home-light.png", "01-home.png"],
    ["ref-02-settings-general.png", "02-settings-general.png"],
    ["ref-04-settings-git.png", "04-settings-git.png"],
    ["ref-06-settings-appearance.png", "06-settings-appearance.png"],
  ];
  const pyScript = `
import json, os, sys
from PIL import Image, ImageChops, ImageStat
shots_dir, ref_dir, diff_dir = sys.argv[1], sys.argv[2], sys.argv[3]
pairs = json.loads(sys.argv[4])
out = {}
for actual_name, ref_name in pairs:
    ap = os.path.join(shots_dir, actual_name)
    rp = os.path.join(ref_dir, ref_name)
    if not (os.path.exists(ap) and os.path.exists(rp)):
        out[ref_name] = {"status": "MISSING", "actual": os.path.exists(ap), "ref": os.path.exists(rp)}
        continue
    a = Image.open(ap).convert("RGB")
    r = Image.open(rp).convert("RGB")
    if a.size != r.size:
        out[ref_name] = {"status": "SIZE_MISMATCH", "actualSize": list(a.size), "refSize": list(r.size)}
        continue
    diff = ImageChops.difference(a, r)
    mae = sum(ImageStat.Stat(diff).mean) / 3.0
    diff.save(os.path.join(diff_dir, "diff-" + ref_name))
    out[ref_name] = {"status": "OK", "size": list(a.size), "mae": round(mae, 2)}
print(json.dumps(out))
`;
  try {
    const pyOut = execFileSync("python", ["-c", pyScript, shotsDir, refDir, diffDir, JSON.stringify(pairs)], { encoding: "utf8" });
    report.refComparison = JSON.parse(pyOut.trim());
    console.log(`REF   [--with-ref] ${JSON.stringify(report.refComparison)}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    report.refComparison = { error: msg };
    report.failures.push(`with-ref: ${msg}`);
    console.error(`FAIL  [--with-ref] ${msg}`);
  }
}

// Global hygiene assertions
if (report.consoleErrors.length > 0) {
  report.failures.push(`consoleErrors(${report.consoleErrors.length}): ${report.consoleErrors.slice(0, 3).join(" | ")}`);
}
if (report.uncaughtExceptions.length > 0) {
  report.failures.push(`uncaughtExceptions(${report.uncaughtExceptions.length}): ${report.uncaughtExceptions.slice(0, 3).join(" | ")}`);
}
if (report.strayProcs !== 0) {
  report.failures.push(`strayProcs=${report.strayProcs}`);
}

report.finishedAt = new Date().toISOString();
report.passed = report.failures.length === 0;
const reportPath = path.join(outRoot, "report.json");
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n", "utf8");

console.log(`\nE2E Report: ${reportPath}`);
console.log(`Console Errors: ${report.consoleErrors.length}, Uncaught Exceptions: ${report.uncaughtExceptions.length}, Stray Procs: ${report.strayProcs}`);

if (!report.passed) {
  console.error(`NATIVE E2E FAILED (${report.failures.length}):\n - ${report.failures.join("\n - ")}`);
  process.exit(1);
}
console.log("NATIVE E2E PASSED");
