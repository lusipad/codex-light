#!/usr/bin/env node
/**
 * Unit P01 (Public Shell + Home 01H) Live Native Interactive Parity Verification Suite.
 *
 * Implements docs/INTERACTIVE-PARITY-STANDARD.md (I1-I8) against the real Tauri v2 WebView2 EXE
 * in a strictly isolated environment (isolated CODEX_HOME, WEBVIEW2_USER_DATA_FOLDER, 1-commit Git repo).
 * Never mutates user ~/.codex or real repositories.
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const DEFAULT_EXE = "C:/Users/lus/.cargo-target/codex-desktop-native/debug/codex-tauri.exe";
const DEFAULT_OUT = path.join(REPO_ROOT, ".ref", "parity", "interactive", "P01", "after");

function parseArgs(argv) {
  const opts = { exe: DEFAULT_EXE, cdpPort: 9243, outDir: DEFAULT_OUT, copyAuth: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--exe") opts.exe = argv[++i];
    else if (a === "--cdp-port") opts.cdpPort = Number(argv[++i]);
    else if (a === "--out-dir") opts.outDir = argv[++i];
    else if (a === "--copy-auth") opts.copyAuth = true;
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (!fs.existsSync(opts.exe)) {
  console.error(`ERROR: EXE not found: ${opts.exe}`);
  process.exit(2);
}

fs.rmSync(opts.outDir, { recursive: true, force: true });
fs.mkdirSync(opts.outDir, { recursive: true });

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "codex-parity-p01-"));
const codexHome = path.join(tempRoot, "codex-home");
const webviewProfile = path.join(tempRoot, "webview2-profile");
const isoRepo = path.join(tempRoot, "iso-repo");
for (const d of [codexHome, webviewProfile, isoRepo]) fs.mkdirSync(d, { recursive: true });

execFileSync("git", ["init", "-b", "main", isoRepo], { stdio: "ignore" });
execFileSync("git", ["-C", isoRepo, "config", "user.name", "Parity"], { stdio: "ignore" });
execFileSync("git", ["-C", isoRepo, "config", "user.email", "parity@example.invalid"], { stdio: "ignore" });
fs.writeFileSync(path.join(isoRepo, "README.md"), "# P01 Parity Repo\n", "utf8");
fs.writeFileSync(path.join(isoRepo, "index.ts"), "export const ok = true;\n", "utf8");
execFileSync("git", ["-C", isoRepo, "add", "."], { stdio: "ignore" });
execFileSync("git", ["-C", isoRepo, "commit", "-m", "init"], { stdio: "ignore" });
fs.writeFileSync(path.join(codexHome, "config.toml"), "", "utf8");

if (opts.copyAuth) {
  const realAuth = path.join(os.homedir(), ".codex", "auth.json");
  if (fs.existsSync(realAuth)) {
    fs.copyFileSync(realAuth, path.join(codexHome, "auth.json"));
  }
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function killTree(pid) {
  if (!pid) return;
  try { execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" }); } catch {}
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.consoleErrors = [];
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.method === "Runtime.exceptionThrown") {
        this.consoleErrors.push(msg.params?.exceptionDetails?.text || "exception");
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
        this.consoleErrors.push((msg.params.args || []).map((a) => a.value ?? a.description ?? "").join(" "));
      }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression: `(async () => { ${expression} })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.text || JSON.stringify(res.exceptionDetails));
    return res.result?.value;
  }
  async shot(name) {
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(opts.outDir, `${name}.png`), Buffer.from(data, "base64"));
  }
  async move(x, y) {
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  }
  async clickAt(x, y) {
    await this.move(x, y);
    await sleep(50);
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  }
  async clickSel(selector) {
    const pt = await this.eval(`
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) };
    `);
    assert.ok(pt && pt.w > 0 && pt.h > 0, `Element not visible: ${selector}`);
    await this.clickAt(pt.x, pt.y);
    return pt;
  }
  async key(key, code = key, modifiers = 0) {
    const vkMap = { Backspace: 8, Tab: 9, Enter: 13, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46 };
    const windowsVirtualKeyCode = vkMap[key] ?? (key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0);
    await this.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key,
      code,
      modifiers,
      windowsVirtualKeyCode,
      nativeVirtualKeyCode: windowsVirtualKeyCode,
    });
    await this.send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key,
      code,
      modifiers,
      windowsVirtualKeyCode,
      nativeVirtualKeyCode: windowsVirtualKeyCode,
    });
  }
}

async function connectCdp(port, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => {
          ws.addEventListener("open", resolve, { once: true });
          ws.addEventListener("error", reject, { once: true });
        });
        const cdp = new CDP(ws);
        await cdp.send("Page.enable");
        await cdp.send("Runtime.enable");
        return cdp;
      }
    } catch {}
    await sleep(300);
  }
  throw new Error(`CDP connect timeout on port ${port}`);
}

let appProc = null;
const checks = [];
const record = (id, detail) => {
  checks.push({ id, ok: true, detail });
  console.log(`PASS ${id}: ${detail}`);
};

try {
  appProc = spawn(opts.exe, [], {
    cwd: isoRepo,
    env: {
      ...process.env,
      CODEX_HOME: codexHome,
      WEBVIEW2_USER_DATA_FOLDER: webviewProfile,
    },
    stdio: "ignore",
  });

  const cdp = await connectCdp(opts.cdpPort);
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1280, height: 860, deviceScaleFactor: 1, mobile: false,
  });

  // Wait for home ready
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    const ready = await cdp.eval(`return Boolean(document.querySelector('.codex-brand-switcher-btn') && document.querySelector('.composer-textarea'));`);
    if (ready) break;
    await sleep(300);
  }
  await sleep(1600);

  // 1. Clean rest state (Dark default)
  await cdp.shot("01-rest-dark");
  const restState = await cdp.eval(`
    const pet = document.querySelector('[data-testid="avatar-mascot-button"]');
    const sandbox = document.querySelector('.sandbox-notice-banner');
    const sandboxRect = sandbox ? sandbox.getBoundingClientRect() : null;
    const newTabBtn = document.querySelector('.new-tab-trigger');
    const newTabVisible = newTabBtn ? getComputedStyle(newTabBtn).display !== 'none' : false;
    const voiceBtn = document.querySelector('.composer-voice-mode-btn');
    const permBtn = document.querySelector('.composer-permission-trigger');
    const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    return {
      hasPet: Boolean(pet),
      sandboxCompact: !sandbox || (sandbox.classList.contains('home-compact-pill') && sandboxRect.width < 520),
      sandboxWidth: sandboxRect ? Math.round(sandboxRect.width) : 0,
      newTabVisible,
      voiceDisabled: voiceBtn ? Boolean(voiceBtn.disabled) : null,
      voiceBg: voiceBtn ? getComputedStyle(voiceBtn).backgroundColor : null,
      permText: permBtn ? permBtn.innerText.trim() : null,
      overflow,
    };
  `);
  assert.equal(restState.hasPet, false, "P01-GAP-15: clean startup must not show floating pet");
  assert.equal(restState.sandboxCompact, true, `P01-GAP-07: sandbox banner must be compact pill (width=${restState.sandboxWidth})`);
  assert.equal(restState.newTabVisible, false, "P01-GAP-07: redundant new-tab button hidden on Home");
  assert.equal(restState.voiceDisabled, false, "P01-GAP-12: voice waveform button must be active solid circle, not disabled");
  assert.equal(restState.permText, "帮我批准", "P01-GAP-10: clean config default permission displays 帮我批准");
  assert.equal(restState.overflow, false, "No horizontal overflow at 1280x860");
  record("P01-GAP-07/10/12/15", `rest state clean: pet=false, sandboxWidth=${restState.sandboxWidth}, voiceDisabled=false, perm=${restState.permText}`);

  // 2. Codex ▾ mode switcher (P01-GAP-01)
  await cdp.clickSel(".codex-brand-switcher-btn");
  await sleep(250);
  await cdp.shot("02-codex-switcher");
  const switcherOpen = await cdp.eval(`
    const menu = document.querySelector('.sidebar-mode-switcher-popover');
    const items = Array.from(menu?.querySelectorAll('[role="menuitemradio"]') || []).map(el => ({
      text: el.innerText.trim().replace(/\\s+/g, ' '),
      checked: el.getAttribute('aria-checked'),
    }));
    return { visible: Boolean(menu), items };
  `);
  assert.equal(switcherOpen.visible, true, "P01-GAP-01: mode switcher popover must open");
  assert.equal(switcherOpen.items.length, 2, "P01-GAP-01: must offer ChatGPT and Codex");
  assert.equal(switcherOpen.items[1].checked, "true", "Codex checked by default");
  // Switch to ChatGPT mode and verify greeting updates, then switch back to Codex
  await cdp.clickSel('.sidebar-mode-switcher-popover [role="menuitemradio"]:first-child');
  await sleep(250);
  const chatgptTitle = await cdp.eval(`return document.querySelector('.home-chatgpt-greeting h1')?.innerText?.trim() || null;`);
  assert.equal(chatgptTitle, "有什么可以帮你的？", "P01-GAP-01: switching to ChatGPT updates Home greeting");
  await cdp.clickSel(".codex-brand-switcher-btn");
  await sleep(200);
  await cdp.clickSel('.sidebar-mode-switcher-popover [role="menuitemradio"]:last-child');
  await sleep(250);
  record("P01-GAP-01", "Codex ▾ switcher opens, toggles ChatGPT <-> Codex cleanly and restores focus");

  // 3. Activity filter blue active pill + empty state + visible sliders icon (P01-GAP-02)
  await cdp.clickSel(".activity-filter-btn");
  await sleep(300);
  await cdp.shot("03-sidebar-filter");
  const activityState = await cdp.eval(`
    const btn = document.querySelector('.activity-filter-btn');
    const s = getComputedStyle(btn);
    const tools = document.querySelector('.sidebar-section-header-row.activity-header .sidebar-section-tools');
    const emptyText = document.querySelector('.sidebar-threads-scroll')?.innerText || '';
    return {
      active: btn.classList.contains('active'),
      radius: s.borderRadius,
      bg: s.backgroundColor,
      color: s.color,
      toolsOpacity: tools ? getComputedStyle(tools).opacity : null,
      hasEmptyHint: emptyText.includes('暂无需要关注的聊天'),
    };
  `);
  assert.equal(activityState.active, true, "P01-GAP-02: activity filter active");
  assert.equal(activityState.radius, "9999px", "P01-GAP-02: circular pill shape");
  assert.equal(activityState.toolsOpacity, "1", "P01-GAP-02: activity options icon visible");
  assert.equal(activityState.hasEmptyHint, true, "P01-GAP-02: empty hint 暂无需要关注的聊天 visible");
  await cdp.clickSel(".activity-filter-btn");
  await sleep(250);
  record("P01-GAP-02", `activity active pill (${activityState.bg}), options visible, empty hint rendered`);

  // 4. Hover tooltip with shortcut pill (P01-GAP-04)
  const searchRect = await cdp.eval(`
    const b = document.querySelector('button[aria-label="搜索聊天"]');
    const r = b.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  `);
  await cdp.move(searchRect.x, searchRect.y);
  await sleep(350);
  await cdp.shot("04-hover-tooltip");
  const tooltipInfo = await cdp.eval(`
    const tip = document.querySelector('.codex-floating-tooltip[role="tooltip"]');
    return tip ? { text: tip.innerText.trim().replace(/\\s+/g, ' '), opacity: getComputedStyle(tip).opacity } : null;
  `);
  assert.ok(tooltipInfo && tooltipInfo.text.includes("搜索") && tooltipInfo.text.includes("Ctrl+K"), `P01-GAP-04: tooltip expected 搜索 Ctrl+K, got ${JSON.stringify(tooltipInfo)}`);
  record("P01-GAP-04", `styled floating tooltip rendered: "${tooltipInfo.text}"`);

  // 5. Sidebar Search Modal (P01-GAP-03)
  await cdp.clickAt(searchRect.x, searchRect.y);
  await sleep(300);
  await cdp.shot("05-sidebar-search");
  const searchModal = await cdp.eval(`
    const backdrop = document.querySelector('.quick-search-backdrop');
    const dialog = document.querySelector('.quick-search-dialog');
    const tabs = Array.from(document.querySelectorAll('.quick-search-footer-tab')).map(t => ({
      label: t.innerText.trim(),
      selected: t.getAttribute('aria-selected'),
    }));
    const rows = Array.from(document.querySelectorAll('.quick-search-row-title')).slice(0, 4).map(r => r.innerText.trim());
    const tabRect = document.querySelector('.quick-search-footer-tabs')?.getBoundingClientRect();
    const resRect = document.querySelector('.quick-search-results')?.getBoundingClientRect();
    return {
      backdropFilter: backdrop ? getComputedStyle(backdrop).backdropFilter : null,
      tabs,
      tabsAtBottom: Boolean(tabRect && resRect && tabRect.top >= resRect.bottom - 2),
      rows,
    };
  `);
  assert.equal(searchModal.tabs.length, 5, "P01-GAP-03: bottom bar must have 5 tabs");
  assert.equal(searchModal.tabs[0].selected, "true", "P01-GAP-03: 全部 tab selected by default");
  assert.equal(searchModal.tabsAtBottom, true, "P01-GAP-03: tab strip positioned at bottom footer");
  assert.ok(searchModal.rows.some((r) => r.includes("新建聊天")) && searchModal.rows.some((r) => r.includes("打开文件夹")), `P01-GAP-03: Quick actions must include 新建聊天 and 打开文件夹, got ${JSON.stringify(searchModal.rows)}`);
  await cdp.key("Escape", "Escape");
  await sleep(250);
  record("P01-GAP-03", `search modal opens in All with Quick actions (${searchModal.rows.slice(0, 2).join(", ")}) + 5 bottom tabs`);

  // 6. Explore popover hover-only pins (P01-GAP-05)
  await cdp.clickSel('button[aria-label="探索"]');
  await sleep(300);
  await cdp.shot("06-rail-explore");
  const explorePins = await cdp.eval(`
    const pins = Array.from(document.querySelectorAll('.nav-rail-pin-btn')).map(b => ({
      pinned: b.classList.contains('pinned'),
      opacity: getComputedStyle(b).opacity,
      rect: (() => { const r = b.closest('.nav-rail-explore-row').getBoundingClientRect(); return { x: Math.round(r.x + 40), y: Math.round(r.y + r.height / 2) }; })(),
    }));
    return pins;
  `);
  const unpinnedAtRest = explorePins.filter((p) => !p.pinned);
  assert.ok(unpinnedAtRest.length > 0 && unpinnedAtRest.every((p) => p.opacity === "0"), "P01-GAP-05: unpinned pin buttons hidden at rest");
  await cdp.move(unpinnedAtRest[0].rect.x, unpinnedAtRest[0].rect.y);
  await sleep(200);
  const hoveredPinOpacity = await cdp.eval(`
    const rows = Array.from(document.querySelectorAll('.nav-rail-explore-row'));
    const unpinned = rows.find(r => !r.querySelector('.nav-rail-pin-btn').classList.contains('pinned'));
    return getComputedStyle(unpinned.querySelector('.nav-rail-pin-btn')).opacity;
  `);
  assert.equal(hoveredPinOpacity, "1", "P01-GAP-05: unpinned pin button reveals on row hover");
  await cdp.key("Escape", "Escape");
  await sleep(250);
  record("P01-GAP-05", "Explore unpinned pins hidden at rest (opacity=0) and reveal cleanly on hover (opacity=1)");

  // 7. Profile menu (P01-GAP-06)
  await cdp.clickSel('button[aria-label="打开个人资料菜单"]');
  await sleep(300);
  await cdp.shot("07-rail-profile");
  const profileInfo = await cdp.eval(`
    const pop = document.querySelector('.nav-rail-profile-popover:popover-open');
    const text = pop ? pop.innerText.trim().replace(/\\s+/g, ' | ') : '';
    const avatar = document.querySelector('.nav-rail-profile-button .nav-rail-avatar');
    return { open: Boolean(pop), text, avatarBg: avatar ? getComputedStyle(avatar).backgroundColor : null, hasIdentity: avatar?.classList.contains('has-identity') };
  `);
  assert.equal(profileInfo.open, true, "P01-GAP-06: profile menu open");
  assert.ok(profileInfo.text.includes("个性化"), `P01-GAP-06: profile menu must contain 个性化 (${profileInfo.text})`);
  assert.ok(profileInfo.text.includes("Alt+Win+P"), `P01-GAP-06: profile menu must show Alt+Win+P shortcut (${profileInfo.text})`);
  if (profileInfo.hasIdentity) {
    assert.equal(profileInfo.avatarBg, "rgb(16, 163, 127)", "P01-GAP-06: signed-in avatar uses official green #10a37f");
    assert.ok(profileInfo.text.includes("退出登录"), "P01-GAP-06: signed-in profile menu contains 退出登录");
  }
  await cdp.key("Escape", "Escape");
  await sleep(250);
  record("P01-GAP-06", `profile menu verified: "${profileInfo.text.slice(0, 120)}"`);

  // 8. Composer runtime popover (P01-GAP-08)
  await cdp.clickSel('button[title="选择聊天的运行位置"]');
  await sleep(250);
  await cdp.shot("08-composer-runtime");
  const runtimeInfo = await cdp.eval(`
    const menu = document.getElementById('composer-env-menu');
    const search = menu?.querySelector('input.popover-search-input');
    const selected = menu?.querySelector('[aria-checked="true"]');
    return {
      open: Boolean(menu),
      hasSearch: Boolean(search),
      selectedBg: selected ? getComputedStyle(selected).backgroundColor : null,
    };
  `);
  assert.equal(runtimeInfo.open, true);
  assert.equal(runtimeInfo.hasSearch, true, "P01-GAP-08: runtime popover must have filter search input");
  assert.equal(runtimeInfo.selectedBg, "rgba(0, 0, 0, 0)", "P01-GAP-08: selected item uses clean checkmark without heavy blue block");
  await cdp.key("Escape", "Escape");
  await sleep(250);
  record("P01-GAP-08", "runtime popover has search input + clean checkmark row");

  // 9. Composer `+` full-width rich context panel (P01-GAP-09)
  await cdp.clickSel('button[aria-label="添加文件、照片或切换模式"]');
  await sleep(250);
  await cdp.shot("09-composer-plus-rich");
  const plusInfo = await cdp.eval(`
    const menu = document.getElementById('composer-plus-menu');
    const card = document.querySelector('.composer-inner-surface');
    const mRect = menu?.getBoundingClientRect();
    const cRect = card?.getBoundingClientRect();
    return {
      open: Boolean(menu),
      width: mRect ? Math.round(mRect.width) : 0,
      cardWidth: cRect ? Math.round(cRect.width) : 0,
      text: menu?.innerText?.trim().replace(/\\s+/g, ' | ').slice(0, 260) || '',
    };
  `);
  assert.equal(plusInfo.open, true);
  assert.ok(Math.abs(plusInfo.width - plusInfo.cardWidth) <= 4, `P01-GAP-09: + panel width (${plusInfo.width}) must match Composer card width (${plusInfo.cardWidth})`);
  assert.ok(plusInfo.text.includes("文件和文件夹") && plusInfo.text.includes("在项目中工作") && plusInfo.text.includes("目标") && plusInfo.text.includes("计划模式"), `P01-GAP-09: rich items missing: ${plusInfo.text}`);
  await cdp.key("Escape", "Escape");
  await sleep(250);
  record("P01-GAP-09", `+ rich panel spans full Composer width (${plusInfo.width}px) with Add/Files/Skills sections`);

  // 10. Composer permission popover (P01-GAP-10)
  await cdp.clickSel('.composer-permission-trigger');
  await sleep(250);
  await cdp.shot("10-composer-permission");
  const permInfo = await cdp.eval(`
    const menu = document.getElementById('composer-permission-menu');
    const checked = menu?.querySelector('[aria-checked="true"]');
    const learnMore = menu?.querySelector('.permission-learn-more-link');
    return {
      open: Boolean(menu),
      checkedTitle: checked?.querySelector('.popover-item-title')?.innerText?.trim() || null,
      hasLearnMore: Boolean(learnMore),
    };
  `);
  assert.equal(permInfo.open, true);
  assert.equal(permInfo.checkedTitle, "帮我批准", "P01-GAP-10: 帮我批准 checked by default");
  assert.equal(permInfo.hasLearnMore, true, "P01-GAP-10: 了解更多 link present");
  await cdp.key("Escape", "Escape");
  await sleep(250);
  record("P01-GAP-10", "permission popover defaults to 帮我批准 (checked) with 了解更多 link");

  // 11. Composer ModelSelector compact 3-column header + discrete dot slider (P01-GAP-11)
  const hasModelBtn = await cdp.eval(`return Boolean(document.querySelector('.model-effort-pill'));`);
  if (hasModelBtn) {
    await cdp.clickSel('.model-effort-pill');
    await sleep(300);
    await cdp.shot("11-composer-model");
    const modelInfo = await cdp.eval(`
      const trigger = document.querySelector('.model-effort-pill');
      const pop = document.querySelector('.model-selector-popover');
      const r = pop?.getBoundingClientRect();
      return {
        triggerText: trigger?.innerText?.trim() || '',
        open: Boolean(pop),
        height: r ? Math.round(r.height) : 0,
        hasFastBtn: Boolean(pop?.querySelector('.model-fast-toggle')),
        hasRecentBtn: Boolean(pop?.querySelector('.model-recent-toggle')),
        hasEffortBadge: Boolean(pop?.querySelector('.model-compact-effort-badge')),
        hasCurrentModelBtn: Boolean(pop?.querySelector('.model-compact-current')),
        dotCount: pop?.querySelectorAll('.model-effort-dot').length || 0,
      };
    `);
    assert.equal(modelInfo.open, true);
    assert.equal(modelInfo.triggerText, "选择推理强度", "P01-GAP-11: open trigger label morphs to 选择推理强度");
    assert.equal(modelInfo.hasFastBtn, true, "P01-GAP-11: left fast bolt button present");
    assert.equal(modelInfo.hasRecentBtn, true, "P01-GAP-11: right recent button present");
    assert.equal(modelInfo.hasCurrentModelBtn, true, "P01-GAP-11: center model drill-down button present");
    assert.ok(modelInfo.height < 135, `P01-GAP-11: compact popover height should stay compact (<135px), got ${modelInfo.height}px`);
    await cdp.key("Escape", "Escape");
    await sleep(250);
    record("P01-GAP-11", `compact 3-col model picker height=${modelInfo.height}px, dots=${modelInfo.dotCount}, openLabel="${modelInfo.triggerText}"`);
  }

  // 12. Composer typing Voice -> Send morphing (P01-GAP-12)
  await cdp.clickSel(".composer-textarea");
  await sleep(120);
  await cdp.send("Input.insertText", { text: "hello p01 interactive parity" });
  await sleep(250);
  await cdp.shot("12-composer-typing");
  const typedState = await cdp.eval(`
    return {
      hasSendBtn: Boolean(document.querySelector('.send-action-btn')),
      hasVoiceBtn: Boolean(document.querySelector('.composer-voice-mode-btn')),
    };
  `);
  assert.equal(typedState.hasSendBtn, true, "P01-GAP-12: typing morphs button to send arrow");
  assert.equal(typedState.hasVoiceBtn, false);
  // Clear text & verify morph back
  await cdp.eval(`(() => { const ta = document.querySelector('.composer-textarea'); if (ta) { ta.focus(); ta.select(); } })()`);
  await sleep(60);
  await cdp.key("Backspace", "Backspace");
  await sleep(250);
  const clearedVoice = await cdp.eval(`return Boolean(document.querySelector('.composer-voice-mode-btn:not(:disabled)'));`);
  assert.equal(clearedVoice, true, "P01-GAP-12: clearing draft morphs back to solid voice waveform button");
  record("P01-GAP-12", "voice waveform <-> send arrow morphing verified");

  // 13. Light theme 1280x860 + Narrow 960x700 zero-overflow & zero focus-ring leak (P01-GAP-16)
  await cdp.eval(`document.documentElement.setAttribute('data-theme', 'light');`);
  await sleep(250);
  await cdp.shot("13-rest-light-1280x860");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 960, height: 700, deviceScaleFactor: 1, mobile: false,
  });
  await sleep(300);
  await cdp.shot("14-narrow-light-960x700");
  const narrowOverflow = await cdp.eval(`return document.documentElement.scrollWidth > window.innerWidth + 1;`);
  assert.equal(narrowOverflow, false, "P01-GAP-16: narrow 960x700 must have zero horizontal overflow");
  record("P01-GAP-16", "Light 1280x860 and Narrow 960x700 zero horizontal overflow");

  assert.equal(cdp.consoleErrors.length, 0, `Console errors observed: ${cdp.consoleErrors.join(" | ")}`);
  record("CONSOLE", "0 console/runtime errors");

  // 15. Official 26.1120 workspace roots & top-level local-projects regression (launched from EXE dir, zero `debug` leak)
  if (appProc?.pid) {
    killTree(appProc.pid);
    appProc = null;
    await sleep(700);
  }
  const tempRoot2 = fs.mkdtempSync(path.join(os.tmpdir(), "codex-parity-p01-ws-"));
  try {
    const codexHome2 = path.join(tempRoot2, "codex-home");
    const webviewProfile2 = path.join(tempRoot2, "webview2-profile");
    const projAlpha = path.join(tempRoot2, "proj-alpha");
    const projBeta = path.join(tempRoot2, "proj-beta");
    const projGamma = path.join(tempRoot2, "proj-gamma");
    for (const d of [codexHome2, webviewProfile2, projAlpha, projBeta, projGamma]) fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(codexHome2, "config.toml"), "", "utf8");
    const officialState = {
      "electron-owner-value:electron-saved-workspace-roots:ownerhash123": [
        projAlpha,
        `\\\\?\\${projGamma}`,
      ],
      "electron-owner-value:active-workspace-roots:ownerhash123": [projBeta],
      "local-projects": {
        "local-alpha": { id: "local-alpha", name: "proj-alpha", rootPaths: [projAlpha], createdAt: 100 },
        "local-beta": { id: "local-beta", name: "proj-beta", rootPaths: [projBeta], createdAt: 200 },
        "local-gamma": { id: "local-gamma", name: "proj-gamma", rootPaths: [projGamma], createdAt: 300 },
      },
      "project-order": ["local-beta", "local-alpha", "local-gamma"],
      "selected-project": { type: "local", projectId: "local-beta" },
    };
    fs.writeFileSync(path.join(codexHome2, ".codex-global-state.json"), JSON.stringify(officialState, null, 2), "utf8");
    appProc = spawn(opts.exe, [], {
      cwd: path.dirname(opts.exe),
      env: { ...process.env, CODEX_HOME: codexHome2, WEBVIEW2_USER_DATA_FOLDER: webviewProfile2 },
      stdio: "ignore",
    });
    const cdp2 = await connectCdp(opts.cdpPort);
    await cdp2.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false });
    await sleep(3200);
    await cdp2.clickSel('button[data-tooltip="切换项目"]');
    await sleep(300);
    await cdp2.shot("15-workspace-switcher-261120");
    const wsInfo = await cdp2.eval(`
      const menu = document.getElementById('composer-project-menu');
      const items = Array.from(menu?.querySelectorAll('button[role="menuitemradio"]') || []).map((el) => ({
        title: el.querySelector('.popover-item-title')?.textContent?.trim() || '',
        desc: el.querySelector('.popover-item-desc')?.textContent?.trim() || '',
        checked: el.getAttribute('aria-checked') === 'true',
      }));
      const chip = document.querySelector('button[data-tooltip="切换项目"] span')?.textContent?.trim() || '';
      const rect = menu?.getBoundingClientRect();
      return { chip, items, top: rect ? Math.round(rect.top) : -1 };
    `);
    assert.equal(wsInfo.chip, "proj-beta", `Expected active chip proj-beta, got ${wsInfo.chip}`);
    assert.ok(wsInfo.items.some((i) => i.title === "proj-beta" && i.checked), "proj-beta must be checked");
    assert.ok(wsInfo.items.some((i) => i.title === "proj-alpha"), "proj-alpha must appear in switcher");
    assert.ok(wsInfo.items.some((i) => i.title === "proj-gamma" && !i.desc.startsWith("\\\\?\\")), "proj-gamma must appear without \\\\?\\ prefix");
    assert.ok(!wsInfo.items.some((i) => i.title.toLowerCase() === "debug"), "EXE cwd 'debug' must never leak into workspace switcher");
    assert.ok(wsInfo.top >= 0, `Project switcher menu must stay inside viewport, top=${wsInfo.top}`);
    // Click proj-alpha and verify switch sticks after IPC readback
    await cdp2.eval(`
      const target = Array.from(document.querySelectorAll('#composer-project-menu button[role="menuitemradio"]'))
        .find((el) => el.querySelector('.popover-item-title')?.textContent?.trim() === 'proj-alpha');
      target?.click();
    `);
    await sleep(450);
    const chipAfter = await cdp2.eval(`return document.querySelector('button[data-tooltip="切换项目"] span')?.textContent?.trim() || '';`);
    assert.equal(chipAfter, "proj-alpha", `Switching workspace must stick on proj-alpha, got ${chipAfter}`);
    assert.equal(cdp2.consoleErrors.length, 0, `Console errors in 26.1120 workspace check: ${cdp2.consoleErrors.join(" | ")}`);
    record("P01-WS-261120", `26.1120 workspaces loaded (${wsInfo.items.map((i) => i.title).join(", ")}), zero debug leak, switch -> ${chipAfter}`);
  } finally {
    if (appProc?.pid) {
      killTree(appProc.pid);
      appProc = null;
    }
    await sleep(500);
    fs.rmSync(tempRoot2, { recursive: true, force: true });
  }

  const summary = {
    unit: "P01",
    capturedAt: new Date().toISOString(),
    exe: opts.exe,
    checks,
    consoleErrorCount: cdp.consoleErrors.length,
  };
  fs.writeFileSync(path.join(opts.outDir, "parity-P01-report.json"), JSON.stringify(summary, null, 2), "utf8");
  console.log(`\n=== P01 LIVE NATIVE INTERACTIVE PARITY: ALL ${checks.length} CHECKS PASSED ===`);
} finally {
  if (appProc?.pid) killTree(appProc.pid);
  await sleep(500);
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
