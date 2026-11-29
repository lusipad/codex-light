#!/usr/bin/env node
/**
 * Zero-Pollution Authenticated Remote E2E Probe Suite for Codex Light (Tauri v2 + WebView2 CDP).
 *
 * Security & Isolation Guarantees:
 *   1. NEVER reads or copies user `~/.codex/auth.json` automatically; requires explicit
 *      `--auth-file <path>` (or env `CODEX_REMOTE_E2E_AUTH_FILE`) OR explicit `--copy-user-auth`.
 *   2. NEVER points `CODEX_HOME` at real `~/.codex`; always runs in an isolated directory under
 *      `.ref/e2e/remote-latest/` with empty `config.toml` and isolated WebView2 profile.
 *   3. Inspects JWT `exp` locally before launch: aborts with `AUTH_NEAR_EXPIRY` if remaining TTL
 *      <= 600s (unless `--allow-refresh` is explicitly passed) to prevent refresh_token rotation
 *      from invalidating the user's real `~/.codex/auth.json`.
 *   4. Executes strictly READ-ONLY probes across all 5 Group-A remote modules (0 writes, 0 turns,
 *      0 CAPTCHA/Turnstile/PoW bypasses):
 *        M1: Plugins & Skills
 *        M2: Cloud Environments (REST + WinHTTP WSS)
 *        M3: ChatGPT Conversations (list + history read; never submits messages)
 *        M4: Code Review (provider capabilities + optional read-only PR probe)
 *        M5: Account & Storage (account/read, usage, storage, notifications, archived chats)
 *   5. Always wipes & unlinks temporary `auth.json` copy, kills PID tree, verifies 0 stray procs,
 *      classifies failures into 6 diagnostic buckets, and scans `report.json` against secret leaks.
 */
import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const DEFAULT_EXE = "C:/Users/lus/.cargo-target/codex-desktop-native/debug/codex-tauri.exe";
const DEFAULT_OUT_DIR = path.join(REPO_ROOT, ".ref", "e2e", "remote-latest");
const DEFAULT_CDP_PORT = 9236;
const DEFAULT_MIN_TTL_SEC = 600;

const ERROR_BUCKETS = Object.freeze({
  AUTH_MISSING_OR_EXPIRED: "AUTH_MISSING_OR_EXPIRED",
  PROXY_OR_TRANSPORT: "PROXY_OR_TRANSPORT",
  POLICY_OR_GATE: "POLICY_OR_GATE",
  SCHEMA_DRIFT: "SCHEMA_DRIFT",
  CLIENT_PRECONDITION: "CLIENT_PRECONDITION",
  UI_STATE_MISMATCH: "UI_STATE_MISMATCH",
});

function printHelp() {
  console.log(`Usage: node scripts/e2e/run-remote-e2e.mjs [options]

Authentication source (EXPLICIT REQUIRED; never auto-reads ~/.codex):
  --auth-file <path>      Read-only copy auth.json from an explicit file path
                          (or set env CODEX_REMOTE_E2E_AUTH_FILE)
  --copy-user-auth        Explicitly authorize read-only copy of %USERPROFILE%/.codex/auth.json
                          into isolated CODEX_HOME (wiped & deleted in finally)
  --min-ttl-sec <sec>     Minimum JWT access_token TTL before aborting (default: ${DEFAULT_MIN_TTL_SEC})
  --allow-refresh         Allow launch even if JWT TTL <= --min-ttl-sec (RISK: may rotate refresh_token)

Runtime & diagnostics:
  --exe <path>            Path to CDP-enabled codex-tauri.exe (default: ${DEFAULT_EXE})
  --cdp-port <port>       WebView2 CDP port (default: ${DEFAULT_CDP_PORT})
  --out-dir <path>        Isolated output directory (default: ${DEFAULT_OUT_DIR})
  --proxy <url>           Explicit HTTP/HTTPS/SOCKS5 proxy injected to child env (e.g. http://127.0.0.1:7890)
  --pr-url <url>          Optional read-only HTTPS GitHub PR URL for M4 code_review_pull_request_read
  --skip-ui               Skip Stage 2 UI sweep and run Stage 0 + Stage 1 IPC matrix only
  --preflight-only        Run only JWT TTL guard, proxy diagnostics, and leak-scan check (no app launch)
  --env-cdp               Also pass WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=<port>
  --help, -h              Show this help text

Exit codes:
  0  All executed stages & probes passed (or policy-gated items cleanly accounted for)
  1  One or more probes/UI checks/hygiene assertions failed (see report.json)
  2  Invalid arguments / missing auth source / missing executable
  3  Aborted by AUTH_NEAR_EXPIRY guard (token TTL <= --min-ttl-sec)`);
}

function parseArgs(argv) {
  const opts = {
    exe: DEFAULT_EXE,
    cdpPort: DEFAULT_CDP_PORT,
    outDir: DEFAULT_OUT_DIR,
    authFile: process.env.CODEX_REMOTE_E2E_AUTH_FILE || "",
    copyUserAuth: false,
    minTtlSec: DEFAULT_MIN_TTL_SEC,
    allowRefresh: false,
    proxy: "",
    prUrl: "",
    skipUi: false,
    preflightOnly: false,
    envCdp: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--exe") opts.exe = argv[++i] ?? "";
    else if (arg === "--cdp-port") opts.cdpPort = Number(argv[++i]);
    else if (arg === "--out-dir") opts.outDir = argv[++i] ?? "";
    else if (arg === "--auth-file") opts.authFile = argv[++i] ?? "";
    else if (arg === "--copy-user-auth") opts.copyUserAuth = true;
    else if (arg === "--min-ttl-sec") opts.minTtlSec = Number(argv[++i]);
    else if (arg === "--allow-refresh") opts.allowRefresh = true;
    else if (arg === "--proxy") opts.proxy = (argv[++i] ?? "").trim();
    else if (arg === "--pr-url") opts.prUrl = (argv[++i] ?? "").trim();
    else if (arg === "--skip-ui") opts.skipUi = true;
    else if (arg === "--preflight-only") opts.preflightOnly = true;
    else if (arg === "--env-cdp") opts.envCdp = true;
    else {
      console.error(`ERROR: Unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (opts.help) {
  printHelp();
  process.exit(0);
}

if (!Number.isInteger(opts.cdpPort) || opts.cdpPort < 1024 || opts.cdpPort > 65535) {
  console.error(`ERROR: Invalid --cdp-port: ${opts.cdpPort}`);
  process.exit(2);
}
if (!Number.isFinite(opts.minTtlSec) || opts.minTtlSec < 0) {
  console.error(`ERROR: Invalid --min-ttl-sec: ${opts.minTtlSec}`);
  process.exit(2);
}
if (opts.proxy && !/^(?:https?|socks5h?):\/\/[^\s]+$/i.test(opts.proxy)) {
  console.error(`ERROR: Invalid --proxy URL (expected http://, https://, socks5://, or socks5h://): ${opts.proxy}`);
  process.exit(2);
}
if (opts.prUrl && !/^https:\/\/[A-Za-z0-9.-]+\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/\d+(?:[/?#].*)?$/.test(opts.prUrl)) {
  console.error(`ERROR: Invalid --pr-url (expected https://<host>/<owner>/<repo>/pull/<number>): ${opts.prUrl}`);
  process.exit(2);
}
if (!opts.authFile && !opts.copyUserAuth) {
  console.error(
    "ERROR: Explicit auth source required. Pass --auth-file <path> (or CODEX_REMOTE_E2E_AUTH_FILE) " +
    "or explicitly opt-in with --copy-user-auth. This script never reads ~/.codex/auth.json automatically.",
  );
  process.exit(2);
}
if (opts.authFile && opts.copyUserAuth) {
  console.error("ERROR: Pass either --auth-file <path> OR --copy-user-auth, not both.");
  process.exit(2);
}
if (!opts.preflightOnly && !fs.existsSync(opts.exe)) {
  console.error(`ERROR: Tauri executable not found: ${opts.exe}`);
  process.exit(2);
}

const sourceAuthPath = opts.authFile
  ? path.resolve(opts.authFile)
  : path.join(os.homedir(), ".codex", "auth.json");

if (!fs.existsSync(sourceAuthPath)) {
  console.error(`ERROR: Auth file does not exist: ${sourceAuthPath}`);
  process.exit(2);
}

// ---------- Helpers: hashing, secure cleanup, JWT pre-check, proxy diagnostics ----------

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function redactId(raw) {
  if (typeof raw !== "string" || !raw) return null;
  const hash = crypto.createHash("sha256").update(raw).digest("hex").slice(0, 10);
  const tail = raw.length > 4 ? raw.slice(-4) : "";
  return `redacted_${hash}${tail ? `_${tail}` : ""}`;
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

function secureWipeFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return true;
  try {
    const stat = fs.statSync(filePath);
    if (stat.isFile() && stat.size > 0) {
      fs.writeFileSync(filePath, Buffer.alloc(stat.size, 0));
    }
    fs.unlinkSync(filePath);
  } catch {
    try {
      fs.rmSync(filePath, { force: true });
    } catch {}
  }
  return !fs.existsSync(filePath);
}

function decodeJwtPayload(token) {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[0].startsWith("eyJ")) return null;
  try {
    const padded = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = Buffer.from(padded, "base64").toString("utf8");
    const payload = JSON.parse(json);
    return payload && typeof payload === "object" ? payload : null;
  } catch {
    return null;
  }
}

/**
 * Reads auth.json in memory only and checks JWT access_token exp without printing or retaining secrets.
 */
function inspectAuthJsonSafely(filePath, minTtlSec) {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    return {
      ok: false,
      status: "INVALID_AUTH_JSON",
      bucket: ERROR_BUCKETS.AUTH_MISSING_OR_EXPIRED,
      message: `Auth file is not valid JSON: ${err.message}`,
    };
  }

  const candidates = [];
  const visit = (node, keyPath) => {
    if (!node || typeof node !== "object") return;
    for (const [key, value] of Object.entries(node)) {
      const nextPath = keyPath ? `${keyPath}.${key}` : key;
      if (typeof value === "string" && value.startsWith("eyJ") && value.split(".").length === 3) {
        const payload = decodeJwtPayload(value);
        if (payload && typeof payload.exp === "number") {
          const authClaims = payload["https://api.openai.com/auth"];
          candidates.push({
            keyPath: nextPath,
            isAccessToken: /access_token|authToken/i.test(key),
            hasOpenAiAuthClaims: Boolean(authClaims && typeof authClaims === "object"),
            exp: payload.exp,
            planType: typeof authClaims?.chatgpt_plan_type === "string" ? authClaims.chatgpt_plan_type : null,
            hasRefreshSibling: Boolean(node.refresh_token || parsed?.tokens?.refresh_token),
          });
        }
      } else if (value && typeof value === "object") {
        visit(value, nextPath);
      }
    }
  };
  visit(parsed, "");

  if (candidates.length === 0) {
    const hasApiKey = Boolean(parsed?.OPENAI_API_KEY || parsed?.api_key);
    return {
      ok: false,
      status: hasApiKey ? "API_KEY_ONLY" : "NO_CHATGPT_JWT",
      bucket: ERROR_BUCKETS.AUTH_MISSING_OR_EXPIRED,
      message: hasApiKey
        ? "Auth file only contains an API key; ChatGPT/Cloud remote modules require ChatGPT OAuth JWT login."
        : "No ChatGPT JWT token with numeric exp claim found in auth file.",
    };
  }

  // Prefer explicit access_token with OpenAI auth claims, otherwise earliest-expiring OpenAI JWT
  const preferred =
    candidates.find(c => c.isAccessToken && c.hasOpenAiAuthClaims) ||
    candidates.find(c => c.isAccessToken) ||
    candidates.find(c => c.hasOpenAiAuthClaims) ||
    candidates[0];

  const nowSec = Math.floor(Date.now() / 1000);
  const remainingSec = preferred.exp - nowSec;
  const expiresAtIso = new Date(preferred.exp * 1000).toISOString();

  if (remainingSec <= 0) {
    return {
      ok: false,
      status: "AUTH_EXPIRED",
      bucket: ERROR_BUCKETS.AUTH_MISSING_OR_EXPIRED,
      tokenField: preferred.keyPath,
      planType: preferred.planType,
      remainingSec,
      expiresAtIso,
      minTtlSec,
      message: `JWT access token already expired (${remainingSec}s remaining, exp=${expiresAtIso}). Refresh login in the real app before re-running.`,
    };
  }
  if (remainingSec <= minTtlSec) {
    return {
      ok: false,
      status: "AUTH_NEAR_EXPIRY",
      bucket: ERROR_BUCKETS.AUTH_MISSING_OR_EXPIRED,
      tokenField: preferred.keyPath,
      planType: preferred.planType,
      remainingSec,
      expiresAtIso,
      minTtlSec,
      hasRefreshToken: preferred.hasRefreshSibling,
      message:
        `JWT access token TTL is ${remainingSec}s (<= ${minTtlSec}s safety threshold, exp=${expiresAtIso}). ` +
        "Aborted to avoid triggering refresh_token rotation in an isolated copy (which can invalidate the original auth.json). " +
        "Refresh login in the real client first, or pass --allow-refresh if you explicitly accept rotation risk.",
    };
  }
  return {
    ok: true,
    status: "SAFE_TTL",
    tokenField: preferred.keyPath,
    planType: preferred.planType,
    remainingSec,
    expiresAtIso,
    minTtlSec,
    hasRefreshToken: preferred.hasRefreshSibling,
  };
}

/**
 * Detects Windows WinINET system proxy vs curl.exe env proxy mismatch (HTTPS_PROXY / ALL_PROXY).
 */
function detectProxyDiagnostics(explicitProxy) {
  const envProxy = {
    HTTPS_PROXY: process.env.HTTPS_PROXY || process.env.https_proxy || null,
    HTTP_PROXY: process.env.HTTP_PROXY || process.env.http_proxy || null,
    ALL_PROXY: process.env.ALL_PROXY || process.env.all_proxy || null,
    NO_PROXY: process.env.NO_PROXY || process.env.no_proxy || null,
  };
  let winSystemProxy = { available: false, proxyEnable: false, proxyServer: null, autoConfigUrl: null };
  if (process.platform === "win32") {
    try {
      const ps = `
        $k = Get-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings' -ErrorAction SilentlyContinue
        if ($k) {
          @{
            available = $true
            proxyEnable = ([int]$k.ProxyEnable -eq 1)
            proxyServer = if ($k.ProxyServer) { [string]$k.ProxyServer } else { $null }
            autoConfigUrl = if ($k.AutoConfigURL) { [string]$k.AutoConfigURL } else { $null }
          } | ConvertTo-Json -Compress
        }
      `;
      const raw = execFileSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8" }).trim();
      if (raw) winSystemProxy = JSON.parse(raw);
    } catch {}
  }

  const effectiveCurlProxy = explicitProxy || envProxy.HTTPS_PROXY || envProxy.ALL_PROXY || envProxy.HTTP_PROXY || null;
  const systemProxyActive = Boolean(winSystemProxy.proxyEnable || winSystemProxy.autoConfigUrl);
  const mismatch = systemProxyActive && !effectiveCurlProxy;

  return {
    explicitProxy: explicitProxy || null,
    envHasHttpsProxy: Boolean(envProxy.HTTPS_PROXY),
    envHasHttpProxy: Boolean(envProxy.HTTP_PROXY),
    envHasAllProxy: Boolean(envProxy.ALL_PROXY),
    envNoProxy: envProxy.NO_PROXY,
    winSystemProxy,
    effectiveCurlProxySet: Boolean(effectiveCurlProxy),
    mismatch,
    warning: mismatch
      ? `PROXY_ENV_MISMATCH: Windows system proxy is active (${winSystemProxy.proxyServer || winSystemProxy.autoConfigUrl}) ` +
        "but neither --proxy nor HTTPS_PROXY/ALL_PROXY is set. System32\\curl.exe ignores WinINET system proxy (may fail with network_error) " +
        "while WinHTTP Durable WSS uses it. Re-run with --proxy http://<host:port> if curl probes fail."
      : null,
  };
}

/**
 * Classifies an error into one of the 6 diagnostic buckets.
 */
function classifyError(errInfo, { isUi = false, gateEvidence = null } = {}) {
  if (isUi) return ERROR_BUCKETS.UI_STATE_MISMATCH;
  if (gateEvidence === "incomplete") return ERROR_BUCKETS.POLICY_OR_GATE;

  const code = String(errInfo?.code || "").toLowerCase();
  const msg = String(errInfo?.message || errInfo || "").toLowerCase();
  const status = typeof errInfo?.status === "number" ? errInfo.status : null;

  if (
    status === 401 ||
    [
      "not_logged_in",
      "auth_expired",
      "invalid_auth",
      "unauthorized",
      "login_required",
      "unsupported_auth",
      "auth_unavailable",
      "auth_near_expiry",
    ].includes(code) ||
    /not_logged_in|auth_expired|invalid_auth|unauthorized|login required|credentials expired/.test(msg)
  ) {
    return ERROR_BUCKETS.AUTH_MISSING_OR_EXPIRED;
  }

  if (
    [
      "network_error",
      "timeout",
      "transport_error",
      "transport_unavailable",
      "stream_idle_timeout",
      "redirect_rejected",
    ].includes(code) ||
    /network_error|timed out|timeout|winhttp|econnrefused|enotfound|tls|ssl|socket|transport/.test(msg)
  ) {
    return ERROR_BUCKETS.PROXY_OR_TRANSPORT;
  }

  if (
    status === 403 ||
    status === 429 ||
    [
      "forbidden",
      "network_restricted",
      "rate_limited",
      "requirements_challenge_unsupported",
      "network_policy_unavailable",
      "regional_environment_unavailable",
    ].includes(code) ||
    /forbidden|access denied|network_restricted|rate_limited|challenge|turnstile|proofofwork|尚未允许|无权访问|权限不足/.test(msg)
  ) {
    return ERROR_BUCKETS.POLICY_OR_GATE;
  }

  if (
    [
      "invalid_response",
      "archive_access_unknown",
      "invalid_requirements",
      "response_too_large",
    ].includes(code) ||
    /invalid_response|archive_access_unknown|响应无效|格式无效|格式暂不支持|不完整|missing or invalid|decode/.test(msg)
  ) {
    return ERROR_BUCKETS.SCHEMA_DRIFT;
  }

  if (
    [
      "desktop_context_unavailable",
      "invalid_request",
      "routing_unavailable",
      "account_changed",
      "conflict",
      "cancelled",
      "not_found",
      "service_error",
    ].includes(code) ||
    status === 400 ||
    status === 404 ||
    /desktop_context_unavailable|invalid_request|routing_unavailable|account_changed|chromium browser profile|not connected|app-server/.test(msg)
  ) {
    return ERROR_BUCKETS.CLIENT_PRECONDITION;
  }

  return ERROR_BUCKETS.SCHEMA_DRIFT;
}

/**
 * Extracts strictly non-PII structural schema summary (keys, array lengths, counts, booleans, numbers).
 * Never emits arbitrary user strings (emails, chat titles, message bodies, tokens).
 */
function summarizeSchema(value, depth = 0) {
  if (value === null) return { type: "null" };
  if (value === undefined) return { type: "undefined" };
  if (typeof value === "boolean") return { type: "boolean", value };
  if (typeof value === "number") return { type: "number", value };
  if (typeof value === "string") return { type: "string", length: value.length };
  if (Array.isArray(value)) {
    const sampleKeys = value.length > 0 && value[0] && typeof value[0] === "object" && !Array.isArray(value[0])
      ? Object.keys(value[0]).slice(0, 12)
      : undefined;
    return { type: "array", length: value.length, ...(sampleKeys ? { firstItemKeys: sampleKeys } : {}) };
  }
  if (typeof value === "object") {
    const keys = Object.keys(value);
    if (depth >= 2) return { type: "object", keyCount: keys.length, keys: keys.slice(0, 16) };
    const summary = {};
    for (const k of keys.slice(0, 20)) {
      const v = value[k];
      if (Array.isArray(v)) summary[k] = { arrayLength: v.length };
      else if (v === null) summary[k] = null;
      else if (typeof v === "boolean" || typeof v === "number") summary[k] = v;
      else if (typeof v === "string") {
        // Safe allowlist of strictly non-PII enum/status fields
        if (["status", "gateEvidence", "authMethod", "hostId", "plan", "planType", "gitHostingProvider", "type"].includes(k)) {
          summary[k] = v.length <= 48 ? v : `[len:${v.length}]`;
        } else {
          summary[k] = `[str:${v.length}]`;
        }
      } else if (typeof v === "object") {
        summary[k] = summarizeSchema(v, depth + 1);
      }
    }
    return { type: "object", keyCount: keys.length, fields: summary };
  }
  return { type: typeof value };
}

function normalizeError(err) {
  if (err && typeof err === "object") {
    const code = typeof err.code === "string" ? err.code : null;
    const status = typeof err.status === "number" ? err.status : null;
    const message = typeof err.message === "string" ? err.message : JSON.stringify(err);
    return { code, status, message: redactSensitiveStrings(message) };
  }
  return { code: null, status: null, message: redactSensitiveStrings(String(err)) };
}

function redactSensitiveStrings(text) {
  return String(text || "")
    .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, "[REDACTED_JWT]")
    .replace(/eyJ[A-Za-z0-9_-]{8,}/g, "[REDACTED_JWT_FRAGMENT]")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "[REDACTED_BEARER]")
    .replace(/sk-[A-Za-z0-9_-]{16,}/g, "[REDACTED_API_KEY]")
    .replace(/sess-[A-Za-z0-9_-]{10,}/g, "[REDACTED_SESSION]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED_EMAIL]");
}

/**
 * Final guard: verifies serialized report contains zero leaked credentials (no `eyJ` or `Bearer `) before writing to disk.
 */
function scanReportForSecretLeaks(serialized) {
  const patterns = [
    { name: "JWT_PREFIX_eyJ", regex: /eyJ/ },
    { name: "BEARER_TOKEN", regex: /Bearer\s/i },
    { name: "OpenAiKey", regex: /sk-(?:proj-)?[A-Za-z0-9_-]{20,}/ },
    { name: "SessionToken", regex: /sess-[A-Za-z0-9_-]{12,}/ },
    { name: "RefreshTokenField", regex: /"refresh_token"\s*:\s*"[^"]{8,}"/i },
  ];
  const hits = [];
  for (const p of patterns) {
    if (p.regex.test(serialized)) hits.push(p.name);
  }
  return hits;
}

// ---------- Process & CDP infrastructure ----------

function killPidTree(pid) {
  if (!pid) return;
  try {
    execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
  } catch {}
}

function sweepStrayProcesses(profileMarker, cdpPort) {
  if (process.platform !== "win32") return 0;
  const safeMarker = profileMarker.replace(/\\/g, "/").split("/").slice(-2).join("*");
  const ps = `
    $allowed = @('codex-tauri.exe','msedgewebview2.exe','codex.exe')
    $targets = @(Get-CimInstance Win32_Process | Where-Object {
      $_.ProcessId -ne $PID -and ($allowed -contains $_.Name.ToLowerInvariant()) -and
      $_.CommandLine -and (
        $_.CommandLine -like '*${safeMarker}*' -or
        $_.CommandLine -like '*--remote-debugging-port=${cdpPort}*'
      )
    })
    foreach ($p in $targets) {
      try { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue } catch {}
    }
    Start-Sleep -Milliseconds 350
    $remaining = @(Get-CimInstance Win32_Process | Where-Object {
      $_.ProcessId -ne $PID -and ($allowed -contains $_.Name.ToLowerInvariant()) -and
      $_.CommandLine -and (
        $_.CommandLine -like '*${safeMarker}*' -or
        $_.CommandLine -like '*--remote-debugging-port=${cdpPort}*'
      )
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
        const { resolve, reject, timer } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        clearTimeout(timer);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method === "Runtime.exceptionThrown") {
        const text = msg.params?.exceptionDetails?.exception?.description ||
          msg.params?.exceptionDetails?.text ||
          "Uncaught exception";
        this.uncaughtExceptions.push(redactSensitiveStrings(text));
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
        const args = (msg.params?.args || []).map(a => a.value ?? a.description ?? "").join(" ");
        this.consoleErrors.push(redactSensitiveStrings(args));
      }
    });
  }

  async send(method, params = {}, timeoutMs = 45000) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout after ${timeoutMs}ms: ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression, timeoutMs = 45000) {
    const res = await this.send(
      "Runtime.evaluate",
      { expression, awaitPromise: true, returnByValue: true },
      timeoutMs,
    );
    if (res.exceptionDetails) {
      const desc = res.exceptionDetails.exception?.description || res.exceptionDetails.text || "Eval failed";
      throw new Error(redactSensitiveStrings(desc));
    }
    return res.result?.value;
  }

  async key(key, opts = {}) {
    const code = opts.code ?? (key.length === 1 ? (/^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key) : key);
    const vk = opts.vk ?? (key === "Escape" ? 27 : key === "Enter" ? 13 : key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0);
    const modifiers = (opts.altKey ? 1 : 0) | (opts.ctrlKey ? 2 : 0) | (opts.metaKey ? 4 : 0) | (opts.shiftKey ? 8 : 0);
    await this.send("Input.dispatchKeyEvent", {
      type: "rawKeyDown", key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers,
    });
    await this.send("Input.dispatchKeyEvent", {
      type: "keyUp", key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers,
    });
  }

  async shot(outPath) {
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(outPath, Buffer.from(data, "base64"));
    return outPath;
  }

  close() {
    try { this.ws.close(); } catch {}
  }
}

async function invokeTauri(cdp, command, args = {}, timeoutMs = 45000) {
  const expr = `(async () => {
    try {
      const value = await window.__TAURI_INTERNALS__.invoke(${JSON.stringify(command)}, ${JSON.stringify(args)});
      return { ok: true, value };
    } catch (error) {
      if (error && typeof error === 'object') {
        return {
          ok: false,
          error: {
            code: typeof error.code === 'string' ? error.code : null,
            status: typeof error.status === 'number' ? error.status : null,
            message: typeof error.message === 'string' ? error.message : String(error),
          },
        };
      }
      return { ok: false, error: { code: null, status: null, message: String(error) } };
    }
  })()`;
  return cdp.eval(expr, timeoutMs);
}

async function readBrowserProfile(cdp) {
  return cdp.eval(`(() => {
    const browser = navigator.userAgentData;
    const brands = Array.isArray(browser?.brands) ? browser.brands : [];
    const platform = typeof browser?.platform === 'string' && browser.platform ? browser.platform : 'Windows';
    if (!brands.length) {
      return { ok: false, error: 'navigator.userAgentData.brands unavailable in WebView2 context' };
    }
    let deviceId = localStorage.getItem('codex_service_device_id_v1');
    if (!deviceId) {
      deviceId = crypto.randomUUID();
      localStorage.setItem('codex_service_device_id_v1', deviceId);
    }
    return {
      ok: true,
      profile: {
        language: 'zh-CN',
        deviceId,
        userAgent: navigator.userAgent,
        userAgentClientHints: brands.map(item => JSON.stringify(item.brand) + ';v=' + JSON.stringify(item.version)).join(', '),
        platformClientHint: JSON.stringify(platform),
      },
    };
  })()`);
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
      await waitFor(
        () => cdp.eval(`!!document.querySelector('button[data-settings-panel-slug=' + ${JSON.stringify(slug)} + ']')`),
        `settings nav ${slug}`,
        4000,
      );
    } catch {
      await triggerMenu(cdp, "文件", "设置");
      await waitFor(
        () => cdp.eval(`!!document.querySelector('button[data-settings-panel-slug=' + ${JSON.stringify(slug)} + ']')`),
        `settings nav ${slug} via menu`,
        12000,
      );
    }
  }
  await cdp.eval(`(() => {
    const b = document.querySelector('button[data-settings-panel-slug=' + ${JSON.stringify(slug)} + ']');
    b?.scrollIntoView({ block: 'nearest' });
    b?.click();
  })()`);
  await sleep(500);
}

async function clickRail(cdp, ariaLabel) {
  await dismissPopovers(cdp);
  const clicked = await cdp.eval(`(() => {
    const btn = document.querySelector('.codex-nav-rail button[aria-label=' + ${JSON.stringify(ariaLabel)} + ']');
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  await sleep(500);
  return clicked;
}

// ---------- Prepare isolated workspace & preflight guards ----------

const outRoot = path.resolve(opts.outDir);
fs.rmSync(outRoot, { recursive: true, force: true });
const codexHome = path.join(outRoot, "isolated-codex-home");
const webviewProfile = path.join(outRoot, "webview2-profile");
const isoRepo = path.join(outRoot, "iso-repo");
const shotsDir = path.join(outRoot, "shots");

for (const dir of [codexHome, webviewProfile, isoRepo, shotsDir]) {
  fs.mkdirSync(dir, { recursive: true });
}

const proxyDiagnostics = detectProxyDiagnostics(opts.proxy);
const authGuard = inspectAuthJsonSafely(sourceAuthPath, opts.minTtlSec);

const report = {
  startedAt: new Date().toISOString(),
  mode: "read-only-remote-e2e",
  exePath: opts.exe,
  exeSha256: !opts.preflightOnly && fs.existsSync(opts.exe) ? sha256File(opts.exe) : null,
  cdpPort: opts.cdpPort,
  authSourceMode: opts.authFile ? "explicit-auth-file" : "explicit-copy-user-auth",
  preflight: {
    authGuard,
    proxyDiagnostics,
  },
  stage0: null,
  stage1: {
    modules: {},
  },
  stage2: {
    skipped: opts.skipUi,
    views: {},
  },
  bucketSummary: {
    [ERROR_BUCKETS.AUTH_MISSING_OR_EXPIRED]: [],
    [ERROR_BUCKETS.PROXY_OR_TRANSPORT]: [],
    [ERROR_BUCKETS.POLICY_OR_GATE]: [],
    [ERROR_BUCKETS.SCHEMA_DRIFT]: [],
    [ERROR_BUCKETS.CLIENT_PRECONDITION]: [],
    [ERROR_BUCKETS.UI_STATE_MISMATCH]: [],
  },
  hygiene: {
    tempAuthWiped: null,
    strayProcs: null,
    consoleErrors: [],
    uncaughtExceptions: [],
    secretLeakScanPassed: null,
  },
  failures: [],
  passed: false,
  finishedAt: null,
};

function recordBucket(bucket, entry) {
  if (!report.bucketSummary[bucket]) report.bucketSummary[bucket] = [];
  report.bucketSummary[bucket].push(entry);
}

function writeReportSafely() {
  report.finishedAt = new Date().toISOString();
  const reportPath = path.join(outRoot, "report.json");
  const serialized = JSON.stringify(report, null, 2);
  const leakHits = scanReportForSecretLeaks(serialized);
  if (leakHits.length > 0) {
    const safeStub = {
      startedAt: report.startedAt,
      finishedAt: report.finishedAt,
      passed: false,
      error: "SECRET_LEAK_DETECTED_BEFORE_WRITE",
      leakTypes: leakHits,
    };
    fs.writeFileSync(reportPath, JSON.stringify(safeStub, null, 2), "utf8");
    console.error(`FATAL: Secret leak scan blocked report write (${leakHits.join(", ")})`);
    return { reportPath, leaked: true };
  }
  report.hygiene.secretLeakScanPassed = true;
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf8");
  return { reportPath, leaked: false };
}

if (proxyDiagnostics.warning) {
  console.warn(`WARN  [preflight] ${proxyDiagnostics.warning}`);
}

if (!authGuard.ok) {
  const allowBypass = authGuard.status === "AUTH_NEAR_EXPIRY" && opts.allowRefresh;
  if (!allowBypass) {
    recordBucket(authGuard.bucket || ERROR_BUCKETS.AUTH_MISSING_OR_EXPIRED, {
      stage: "preflight",
      probe: "jwt-ttl-guard",
      status: authGuard.status,
      message: authGuard.message,
    });
    report.failures.push(`preflight: ${authGuard.status}: ${authGuard.message}`);
    report.hygiene.tempAuthWiped = true;
    report.hygiene.strayProcs = 0;
    const { reportPath } = writeReportSafely();
    console.error(`ABORT [${authGuard.status}] ${authGuard.message}`);
    console.error(`Report: ${reportPath}`);
    process.exit(authGuard.status === "AUTH_NEAR_EXPIRY" ? 3 : 2);
  }
  console.warn(`WARN  [preflight] --allow-refresh enabled despite ${authGuard.status} (${authGuard.remainingSec}s TTL)`);
}

if (opts.preflightOnly) {
  report.hygiene.tempAuthWiped = true;
  report.hygiene.strayProcs = 0;
  report.passed = true;
  const { reportPath, leaked } = writeReportSafely();
  if (leaked) process.exit(1);
  console.log(`PASS  [preflight-only] authGuard=${authGuard.status} ttl=${authGuard.remainingSec}s proxyMismatch=${proxyDiagnostics.mismatch}`);
  console.log(`Report: ${reportPath}`);
  process.exit(0);
}

// Prepare minimal isolated 1-commit repo & empty config.toml
execFileSync("git", ["init", "-b", "main", isoRepo], { stdio: "ignore" });
execFileSync("git", ["-C", isoRepo, "config", "user.name", "Remote E2E"], { stdio: "ignore" });
execFileSync("git", ["-C", isoRepo, "config", "user.email", "remote-e2e@example.invalid"], { stdio: "ignore" });
fs.writeFileSync(path.join(isoRepo, "README.md"), "# Isolated Remote E2E Repo\n", "utf8");
execFileSync("git", ["-C", isoRepo, "add", "."], { stdio: "ignore" });
execFileSync("git", ["-C", isoRepo, "commit", "-m", "init"], { stdio: "ignore" });
fs.writeFileSync(path.join(codexHome, "config.toml"), "", "utf8");

// Copy ONLY auth.json read-only into isolated CODEX_HOME
const tempAuthPath = path.join(codexHome, "auth.json");
fs.copyFileSync(sourceAuthPath, tempAuthPath);
try { fs.chmodSync(tempAuthPath, 0o600); } catch {}

// ---------- Launch isolated app & run stages ----------

async function launchIsolatedApp() {
  const childEnv = {
    ...process.env,
    CODEX_HOME: codexHome,
    WEBVIEW2_USER_DATA_FOLDER: webviewProfile,
    OPENAI_API_KEY: "",
    CODEX_API_KEY: "",
  };
  if (opts.envCdp) {
    const existing = childEnv.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS || "";
    if (!existing.includes("--remote-debugging-port=")) {
      childEnv.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = `${existing} --remote-debugging-port=${opts.cdpPort}`.trim();
    }
  }
  if (opts.proxy) {
    childEnv.HTTPS_PROXY = opts.proxy;
    childEnv.HTTP_PROXY = opts.proxy;
    childEnv.ALL_PROXY = opts.proxy;
    childEnv.NO_PROXY = childEnv.NO_PROXY
      ? `${childEnv.NO_PROXY},127.0.0.1,localhost`
      : "127.0.0.1,localhost";
  }

  const child = spawn(opts.exe, [], {
    cwd: isoRepo,
    env: childEnv,
    stdio: "ignore",
  });

  const target = await waitFor(async () => {
    const res = await fetch(`http://127.0.0.1:${opts.cdpPort}/json/list`);
    if (!res.ok) return null;
    const list = await res.json();
    return list.find(item => item.type === "page" && String(item.url || "").includes("tauri"));
  }, `Tauri WebView2 CDP target on port ${opts.cdpPort}`, 35000);

  const cdp = new CDP(target.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send("Runtime.enable");
  await cdp.send("Page.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false });
  await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true });

  await waitFor(
    () => cdp.eval(`document.readyState === 'complete' && !!window.__TAURI_INTERNALS__?.invoke && document.querySelectorAll('button').length > 4`),
    "Tauri main DOM & IPC ready",
    30000,
  );
  await sleep(1000);
  return { child, cdp };
}

async function runProbe(cdp, moduleKey, probeName, command, args, { allowPolicyGate = false, timeoutMs = 45000 } = {}) {
  const started = Date.now();
  const res = await invokeTauri(cdp, command, args, timeoutMs);
  const durationMs = Date.now() - started;

  if (res?.ok) {
    const summary = summarizeSchema(res.value);
    const entry = { probe: probeName, command, ok: true, durationMs, schemaSummary: summary };
    console.log(`PASS  [S1:${moduleKey}] ${probeName} (${durationMs}ms)`);
    return { entry, raw: res.value };
  }

  const err = normalizeError(res?.error);
  const bucket = classifyError(err);
  const isAcceptablePolicyGate = allowPolicyGate && bucket === ERROR_BUCKETS.POLICY_OR_GATE;
  const entry = {
    probe: probeName,
    command,
    ok: false,
    policyGated: isAcceptablePolicyGate,
    durationMs,
    bucket,
    errorCode: err.code,
    httpStatus: err.status,
    errorMessage: err.message,
  };
  recordBucket(bucket, { stage: "stage1", module: moduleKey, probe: probeName, command, errorCode: err.code, httpStatus: err.status, message: err.message });
  if (!isAcceptablePolicyGate) {
    report.failures.push(`S1/${moduleKey}/${probeName} [${bucket}]: ${err.code || err.status || "error"} - ${err.message}`);
    console.error(`FAIL  [S1:${moduleKey}] ${probeName} [${bucket}] (${durationMs}ms) -> ${err.code || err.status || ""} ${err.message}`);
  } else {
    console.log(`GATE  [S1:${moduleKey}] ${probeName} [${bucket}] (${durationMs}ms) -> ${err.code || err.status || ""} ${err.message}`);
  }
  return { entry, raw: null };
}

async function inspectUiView(cdp, viewKey, navigateFn, moduleStage1Ok) {
  const started = Date.now();
  const navOk = await navigateFn();
  if (!navOk) {
    const errMsg = `Navigation entrypoint not found for ${viewKey}`;
    recordBucket(ERROR_BUCKETS.UI_STATE_MISMATCH, { stage: "stage2", view: viewKey, message: errMsg });
    report.failures.push(`S2/${viewKey} [UI_STATE_MISMATCH]: ${errMsg}`);
    return { view: viewKey, ok: false, durationMs: Date.now() - started, bucket: ERROR_BUCKETS.UI_STATE_MISMATCH, message: errMsg };
  }

  // Wait for loading indicators to settle (max 15s)
  try {
    await waitFor(
      () => cdp.eval(`(() => {
        const root = document.querySelector('.settings-right-content, main, .app-main-content');
        if (!root) return false;
        const busy = root.querySelector('[aria-busy="true"]');
        const txt = (root.innerText || '').trim();
        const stillLoadingText = /(?:正在加载|正在读取|加载中|Loading\\.\\.\\.)/.test(txt);
        return !busy && !stillLoadingText;
      })()`),
      `${viewKey} settled`,
      15000,
      300,
    );
  } catch {}
  await sleep(450);

  const metrics = await cdp.eval(`(() => {
    const docOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
    const root = document.querySelector('.settings-right-content, main, .app-main-content') || document.body;
    const text = (root.innerText || '').trim();
    const stillBusy = Boolean(root.querySelector('[aria-busy="true"]'));
    const alerts = Array.from(root.querySelectorAll('[role="alert"]'))
      .map(el => (el.textContent || '').trim())
      .filter(Boolean)
      .slice(0, 5);
    const hasLoadingOnly = (/^正在加载|^Loading/.test(text) && text.length < 80);
    return {
      docOverflow,
      textLength: text.length,
      stillBusy,
      hasLoadingOnly,
      alertCount: alerts.length,
      alertLengths: alerts.map(a => a.length),
      alertsPreview: alerts.map(a => a.slice(0, 120)),
    };
  })()`);

  const shotPath = path.join(shotsDir, `s2-${viewKey}.png`);
  await cdp.shot(shotPath);

  const issues = [];
  if (metrics.docOverflow) issues.push("horizontal overflow detected");
  if (metrics.textLength === 0) issues.push("rendered empty view");
  if (metrics.hasLoadingOnly) issues.push("stuck on loading placeholder");
  if (moduleStage1Ok && metrics.stillBusy) issues.push("still aria-busy=true after Stage 1 succeeded");

  const ok = issues.length === 0;
  const entry = {
    view: viewKey,
    ok,
    durationMs: Date.now() - started,
    shot: path.relative(REPO_ROOT, shotPath).replace(/\\/g, "/"),
    docOverflow: metrics.docOverflow,
    textLength: metrics.textLength,
    stillBusy: metrics.stillBusy,
    alertCount: metrics.alertCount,
    alertsRedacted: metrics.alertsPreview.map(redactSensitiveStrings),
    ...(ok ? {} : { bucket: ERROR_BUCKETS.UI_STATE_MISMATCH, issues }),
  };

  if (!ok) {
    recordBucket(ERROR_BUCKETS.UI_STATE_MISMATCH, { stage: "stage2", view: viewKey, issues });
    report.failures.push(`S2/${viewKey} [UI_STATE_MISMATCH]: ${issues.join("; ")}`);
    console.error(`FAIL  [S2:${viewKey}] ${issues.join("; ")}`);
  } else {
    console.log(`PASS  [S2:${viewKey}] overflow=false alerts=${metrics.alertCount} (${entry.durationMs}ms)`);
  }
  return entry;
}

let session = null;

try {
  session = await launchIsolatedApp();
  const { cdp } = session;

  // ==================== STAGE 0: Auth & Routing Preflight ====================
  const s0Start = Date.now();
  const appServerStatus = await waitFor(async () => {
    const res = await invokeTauri(cdp, "app_server_status");
    return res?.ok && res.value?.connected ? res.value : null;
  }, "app-server connected", 25000).catch(async () => {
    const res = await invokeTauri(cdp, "app_server_connect");
    return res?.ok ? res.value : null;
  });

  const authMethodRes = await invokeTauri(cdp, "chatgpt_auth_method");
  const serviceIdRes = await invokeTauri(cdp, "chatgpt_service_identity", { requestId: crypto.randomUUID() });
  const cloudIdRes = await invokeTauri(cdp, "cloud_service_identity", { requestId: crypto.randomUUID() });
  const profileRes = await readBrowserProfile(cdp);

  const chatgptIdentity = serviceIdRes?.ok ? serviceIdRes.value : null;
  const cloudIdentity = cloudIdRes?.ok ? cloudIdRes.value : null;
  const profile = profileRes?.ok ? profileRes.profile : null;

  report.stage0 = {
    durationMs: Date.now() - s0Start,
    appServerConnected: Boolean(appServerStatus?.connected),
    appServerVersion: appServerStatus?.appServerVersion || null,
    authMethod: authMethodRes?.ok ? authMethodRes.value : null,
    chatgptIdentityOk: Boolean(chatgptIdentity),
    chatgptIdentityRedacted: chatgptIdentity
      ? { accountId: redactId(chatgptIdentity.accountId), userId: redactId(chatgptIdentity.userId), generation: chatgptIdentity.generation }
      : null,
    chatgptIdentityError: serviceIdRes?.ok ? null : normalizeError(serviceIdRes?.error),
    cloudIdentityOk: Boolean(cloudIdentity),
    cloudIdentityRedacted: cloudIdentity
      ? { accountId: redactId(cloudIdentity.accountId), userId: redactId(cloudIdentity.userId), generation: cloudIdentity.generation }
      : null,
    cloudIdentityError: cloudIdRes?.ok ? null : normalizeError(cloudIdRes?.error),
    browserProfileReady: Boolean(profile),
    browserProfileError: profileRes?.ok ? null : profileRes?.error || "profile unavailable",
  };

  if (!report.stage0.appServerConnected) {
    recordBucket(ERROR_BUCKETS.CLIENT_PRECONDITION, { stage: "stage0", probe: "app_server_status", message: "app-server did not connect" });
    report.failures.push("S0/app_server_status [CLIENT_PRECONDITION]: app-server not connected");
  }
  if (!chatgptIdentity) {
    const err = normalizeError(serviceIdRes?.error);
    const bucket = classifyError(err);
    recordBucket(bucket, { stage: "stage0", probe: "chatgpt_service_identity", errorCode: err.code, message: err.message });
    report.failures.push(`S0/chatgpt_service_identity [${bucket}]: ${err.code || "error"} - ${err.message}`);
  }
  if (!cloudIdentity) {
    const err = normalizeError(cloudIdRes?.error);
    const bucket = classifyError(err);
    recordBucket(bucket, { stage: "stage0", probe: "cloud_service_identity", errorCode: err.code, message: err.message });
    report.failures.push(`S0/cloud_service_identity [${bucket}]: ${err.code || "error"} - ${err.message}`);
  }
  if (!profile) {
    recordBucket(ERROR_BUCKETS.CLIENT_PRECONDITION, { stage: "stage0", probe: "browserProfile", message: report.stage0.browserProfileError });
    report.failures.push(`S0/browserProfile [CLIENT_PRECONDITION]: ${report.stage0.browserProfileError}`);
  }

  console.log(
    `STAGE0 connected=${report.stage0.appServerConnected} authMethod=${report.stage0.authMethod} ` +
    `chatgptId=${report.stage0.chatgptIdentityOk} cloudId=${report.stage0.cloudIdentityOk} profile=${report.stage0.browserProfileReady}`,
  );

  // ==================== STAGE 1: 5 Modules Read-Only IPC Matrix ====================
  const mkId = () => crypto.randomUUID();
  const baseReq = () => ({ requestId: mkId(), expectedIdentity: chatgptIdentity, profile });

  // --- M1: Plugins & Skills ---
  {
    const probes = [];
    probes.push((await runProbe(cdp, "plugins-skills", "skills_list", "app_server_call", { method: "skills/list", params: {} })).entry);
    if (chatgptIdentity && profile) {
      const home = await runProbe(cdp, "plugins-skills", "remote_plugin_home", "remote_plugin_home", { request: baseReq() }, { allowPolicyGate: true });
      probes.push(home.entry);

      const inv = await runProbe(
        cdp, "plugins-skills", "remote_plugin_inventory", "remote_plugin_inventory",
        { request: { ...baseReq(), includeExtensions: true } }, { allowPolicyGate: true },
      );
      probes.push(inv.entry);

      probes.push((await runProbe(
        cdp, "plugins-skills", "remote_plugin_catalog_inventory_read", "remote_plugin_catalog_inventory_read",
        { request: baseReq() }, { allowPolicyGate: true },
      )).entry);

      probes.push((await runProbe(
        cdp, "plugins-skills", "remote_plugin_directory_list_personal", "remote_plugin_directory_list",
        { request: { ...baseReq(), kind: "personal", limit: 9, cursor: null } }, { allowPolicyGate: true },
      )).entry);

      probes.push((await runProbe(
        cdp, "plugins-skills", "plugin_permissions_read", "plugin_permissions_read",
        { request: baseReq() }, { allowPolicyGate: true },
      )).entry);

      // Optional read-only detail probe on first discovered plugin ID
      const firstPluginId =
        inv.raw?.plugins?.find(p => typeof p?.id === "string" && p.id)?.id ||
        home.raw?.sections?.flatMap(s => Array.isArray(s?.plugins) ? s.plugins : []).find(p => typeof p?.id === "string" && p.id)?.id ||
        null;
      if (firstPluginId) {
        probes.push((await runProbe(
          cdp, "plugins-skills", "remote_plugin_detail", "remote_plugin_detail",
          { request: { ...baseReq(), pluginId: firstPluginId } }, { allowPolicyGate: true },
        )).entry);
      }

      // Optional read-only category probe on first discovered category slug
      const firstCategorySlug =
        home.raw?.sections?.find(s => typeof s?.slug === "string" && s.slug)?.slug ||
        home.raw?.sections?.find(s => typeof s?.category_slug === "string" && s.category_slug)?.category_slug ||
        null;
      if (firstCategorySlug) {
        probes.push((await runProbe(
          cdp, "plugins-skills", "remote_plugin_category", "remote_plugin_category",
          { request: { ...baseReq(), categorySlug: firstCategorySlug, searchTerm: "", cursor: null } },
          { allowPolicyGate: true },
        )).entry);
      }
    }
    report.stage1.modules["plugins-skills"] = {
      ok: probes.length > 0 && probes.every(p => p.ok || p.policyGated),
      probes,
    };
  }

  // --- M2: Cloud Environments (REST + WinHTTP WSS) ---
  {
    const probes = [];
    const access = await runProbe(cdp, "cloud-environments", "cloud_service_access", "cloud_service_access", { requestId: mkId() }, { allowPolicyGate: true });
    probes.push(access.entry);
    if (access.raw?.gateEvidence === "incomplete") {
      recordBucket(ERROR_BUCKETS.POLICY_OR_GATE, {
        stage: "stage1",
        module: "cloud-environments",
        probe: "cloud_service_access",
        message: "gateEvidence=incomplete (non-personal plan requires independent RBAC gate)",
      });
    }

    if (cloudIdentity) {
      const list = await runProbe(
        cdp, "cloud-environments", "cloud_service_read_list", "cloud_service_read",
        { request: { requestId: mkId(), operation: "list", params: { scope: "user", limit: 100, omitDraft: true }, expectedIdentity: cloudIdentity } },
        { allowPolicyGate: true },
      );
      probes.push(list.entry);

      const envItems = Array.isArray(list.raw?.body) ? list.raw.body
        : Array.isArray(list.raw?.body?.items) ? list.raw.body.items
        : Array.isArray(list.raw?.body?.environment_configs) ? list.raw.body.environment_configs
        : [];
      const firstEnvId = envItems.find(item => typeof item?.id === "string" && item.id)?.id || null;
      if (firstEnvId) {
        probes.push((await runProbe(
          cdp, "cloud-environments", "cloud_service_read_detail", "cloud_service_read",
          { request: { requestId: mkId(), operation: "detail", params: { id: firstEnvId }, expectedIdentity: cloudIdentity } },
          { allowPolicyGate: true },
        )).entry);
      }

      // Durable WinHTTP WSS probe (tests WinHTTP automatic proxy path vs curl env proxy!)
      probes.push((await runProbe(
        cdp, "cloud-environments", "cloud_service_models_wss", "cloud_service_models",
        { request: { requestId: mkId(), cursor: null, expectedIdentity: cloudIdentity } },
        { allowPolicyGate: true },
      )).entry);
    }

    if (chatgptIdentity && profile) {
      const isPersonalPlanBranch = access.raw?.gateEvidence === "personal-plan-branch";
      if (isPersonalPlanBranch) {
        probes.push({
          probe: "cloud_workspace_settings",
          command: "chatgpt_service_read",
          ok: true,
          skipped: true,
          reason: "personal-plan-branch (workspace settings API applies only to non-personal workspace plans)",
        });
        console.log("PASS  [S1:cloud-environments] cloud_workspace_settings (skipped: personal-plan-branch)");
      } else {
        probes.push((await runProbe(
          cdp, "cloud-environments", "cloud_workspace_settings", "chatgpt_service_read",
          { request: { ...baseReq(), operation: "cloud_workspace_settings", params: {} } },
          { allowPolicyGate: true },
        )).entry);
      }
      for (const op of ["cloud_github_default", "cloud_github_links"]) {
        probes.push((await runProbe(
          cdp, "cloud-environments", op, "chatgpt_service_read",
          { request: { ...baseReq(), operation: op, params: {} } },
          { allowPolicyGate: true },
        )).entry);
      }
    }
    report.stage1.modules["cloud-environments"] = {
      ok: probes.length > 0 && probes.every(p => p.ok || p.policyGated),
      probes,
    };
  }

  // --- M3: ChatGPT Conversations (strictly read-only; never calls chatgpt_text_submit) ---
  {
    const probes = [];
    if (chatgptIdentity) {
      probes.push((await runProbe(
        cdp, "chatgpt-conversations", "work_account_info", "work_account_info",
        { request: { requestId: mkId(), expectedIdentity: chatgptIdentity } },
      )).entry);
    }
    if (chatgptIdentity && profile) {
      probes.push((await runProbe(
        cdp, "chatgpt-conversations", "work_models", "chatgpt_service_read",
        { request: { ...baseReq(), operation: "work_models", params: {} } },
        { allowPolicyGate: true },
      )).entry);

      probes.push((await runProbe(
        cdp, "chatgpt-conversations", "work_custom_instructions", "chatgpt_service_read",
        { request: { ...baseReq(), operation: "work_custom_instructions", params: {} } },
        { allowPolicyGate: true },
      )).entry);

      const list = await runProbe(
        cdp, "chatgpt-conversations", "chatgpt_conversation_list_read", "chatgpt_conversation_list_read",
        { request: { ...baseReq(), offset: 0, includeProjectConversations: false } },
        { allowPolicyGate: true },
      );
      probes.push(list.entry);

      const items = Array.isArray(list.raw?.body?.items) ? list.raw.body.items : [];
      const firstConvId = items.find(c => typeof c?.id === "string" && /^[A-Za-z0-9_-]+$/.test(c.id))?.id || null;
      if (firstConvId) {
        probes.push((await runProbe(
          cdp, "chatgpt-conversations", "chatgpt_conversation_history_read", "chatgpt_conversation_history_read",
          { request: { ...baseReq(), conversationId: firstConvId, temporary: false, projectId: null } },
          { allowPolicyGate: true },
        )).entry);
      }
    }
    report.stage1.modules["chatgpt-conversations"] = {
      ok: probes.length > 0 && probes.every(p => p.ok || p.policyGated),
      probes,
    };
  }

  // --- M4: Code Review ---
  {
    const probes = [];
    probes.push((await runProbe(
      cdp, "code-review", "code_review_preferences_get", "code_review_preferences_get", {},
    )).entry);

    if (chatgptIdentity && profile) {
      const provider = await runProbe(
        cdp, "code-review", "code_review_provider_read", "code_review_provider_read",
        { request: baseReq() }, { allowPolicyGate: true },
      );
      probes.push(provider.entry);

      if (opts.prUrl) {
        probes.push((await runProbe(
          cdp, "code-review", "code_review_pull_request_read", "code_review_pull_request_read",
          { request: baseReq(), url: opts.prUrl }, { allowPolicyGate: true },
        )).entry);
      }
    }
    report.stage1.modules["code-review"] = {
      ok: probes.length > 0 && probes.every(p => p.ok || p.policyGated),
      probes,
    };
  }

  // --- M5: Account & Storage ---
  {
    const probes = [];
    probes.push((await runProbe(
      cdp, "account-storage", "account_read", "app_server_call",
      { method: "account/read", params: { refreshToken: false } },
    )).entry);

    probes.push((await runProbe(
      cdp, "account-storage", "account_rate_limits_read", "app_server_call",
      { method: "account/rateLimits/read", params: {} }, { allowPolicyGate: true },
    )).entry);

    probes.push((await runProbe(
      cdp, "account-storage", "storage_stats_get_local", "storage_stats_get", {},
    )).entry);

    if (chatgptIdentity && profile) {
      for (const [op, params, policyOk] of [
        ["account_me", {}, false],
        ["profile_identity", {}, true],
        ["profile_page", {}, true],
        ["wham_usage", {}, true],
        ["storage_usage", {}, true],
        ["archive_cloud_tasks", { cursor: null }, true],
      ]) {
        probes.push((await runProbe(
          cdp, "account-storage", op, "chatgpt_service_read",
          { request: { ...baseReq(), operation: op, params } },
          { allowPolicyGate: policyOk },
        )).entry);
      }

      probes.push((await runProbe(
        cdp, "account-storage", "account_notifications_read", "account_notifications_read",
        { request: baseReq() }, { allowPolicyGate: true },
      )).entry);

      probes.push((await runProbe(
        cdp, "account-storage", "archive_conversations_read", "archive_conversations_read",
        { request: { ...baseReq(), offset: 0 } }, { allowPolicyGate: true },
      )).entry);
    }
    report.stage1.modules["account-storage"] = {
      ok: probes.length > 0 && probes.every(p => p.ok || p.policyGated),
      probes,
    };
  }

  // --- M6: Images & GPTs read-only metadata + first-asset probes ---
  {
    const probes = [];
    if (chatgptIdentity && profile) {
      const recent = await runProbe(
        cdp, "images-gpts", "images_recent", "chatgpt_service_read",
        { request: { ...baseReq(), operation: "images_recent", params: { limit: 6 } } },
        { allowPolicyGate: true },
      );
      probes.push(recent.entry);
      const firstRecentAsset = Array.isArray(recent.raw?.assets)
        ? recent.raw.assets.find(a => a && a.role === "recent" && a.assetKey && a.sourceRequestId)
        : null;
      if (firstRecentAsset) {
        probes.push((await runProbe(
          cdp, "images-gpts", "images_asset_first", "chatgpt_service_read",
          { request: { ...baseReq(), operation: "images_asset", params: { asset_key: firstRecentAsset.assetKey, source_request_id: firstRecentAsset.sourceRequestId } } },
          { allowPolicyGate: true },
        )).entry);
      }

      const gpts = await runProbe(
        cdp, "images-gpts", "gpts_discovery", "chatgpt_service_read",
        { request: { ...baseReq(), operation: "gpts_discovery", params: {} } },
        { allowPolicyGate: true },
      );
      probes.push(gpts.entry);
      const firstGptAvatar = Array.isArray(gpts.raw?.gptAssets)
        ? gpts.raw.gptAssets.find(a => a && a.assetKey && a.sourceRequestId)
        : null;
      if (firstGptAvatar) {
        probes.push((await runProbe(
          cdp, "images-gpts", "gpts_avatar_first", "chatgpt_service_read",
          { request: { ...baseReq(), operation: "gpts_avatar", params: { asset_key: firstGptAvatar.assetKey, source_request_id: firstGptAvatar.sourceRequestId } } },
          { allowPolicyGate: true },
        )).entry);
      }
    }
    report.stage1.modules["images-gpts"] = {
      ok: probes.length > 0 && probes.every(p => p.ok || p.policyGated),
      probes,
    };
  }

  // ==================== STAGE 2: 5 Modules UI Consistency Sweep ====================
  if (!opts.skipUi) {
    async function clickExploreItem(label) {
      const opened = await clickRail(cdp, "探索");
      if (!opened) return false;
      const clicked = await cdp.eval(`(() => {
        const btns = Array.from(document.querySelectorAll('.nav-explore-popover button, [role="menu"] button, [role="menuitem"]'));
        const hit = btns.find(b => (b.textContent || '').trim().includes(${JSON.stringify(label)}));
        if (!hit) return false;
        hit.click();
        return true;
      })()`);
      await sleep(500);
      return clicked;
    }

    const uiChecks = [
      ["m1-rail-plugins", () => clickRail(cdp, "插件"), report.stage1.modules["plugins-skills"]?.ok],
      ["m1-settings-plugins", async () => { await openSettingsSlug(cdp, "plugins-settings"); return true; }, report.stage1.modules["plugins-skills"]?.ok],
      ["m1-rail-space", () => clickRail(cdp, "Space"), true],
      ["m2-settings-codex-cloud", async () => { await openSettingsSlug(cdp, "codex-cloud"); return true; }, report.stage1.modules["cloud-environments"]?.ok],
      ["m2-settings-cloud-prefs", async () => { await openSettingsSlug(cdp, "cloud-settings"); return true; }, report.stage1.modules["cloud-environments"]?.ok],
      ["m3-home-chatgpt-sidebar", () => clickRail(cdp, "首页"), report.stage1.modules["chatgpt-conversations"]?.ok],
      ["m4-rail-code-review", () => clickRail(cdp, "代码审查"), report.stage1.modules["code-review"]?.ok],
      ["m4-settings-code-review", async () => { await openSettingsSlug(cdp, "code-review"); return true; }, report.stage1.modules["code-review"]?.ok],
      ["m5-settings-profile", async () => { await openSettingsSlug(cdp, "profile"); return true; }, report.stage1.modules["account-storage"]?.ok],
      ["m5-settings-account", async () => { await openSettingsSlug(cdp, "account"); return true; }, report.stage1.modules["account-storage"]?.ok],
      ["m5-settings-notifications", async () => { await openSettingsSlug(cdp, "notifications"); return true; }, report.stage1.modules["account-storage"]?.ok],
      ["m5-settings-usage", async () => { await openSettingsSlug(cdp, "usage"); return true; }, report.stage1.modules["account-storage"]?.ok],
      ["m5-settings-storage", async () => { await openSettingsSlug(cdp, "storage"); return true; }, report.stage1.modules["account-storage"]?.ok],
      ["m5-settings-archived", async () => { await openSettingsSlug(cdp, "archived-chats"); return true; }, report.stage1.modules["account-storage"]?.ok],
      ["m6-explore-images", () => clickExploreItem("图像"), true],
      ["m6-explore-gpts", () => clickExploreItem("GPT"), true],
    ];

    for (const [viewKey, navFn, moduleOk] of uiChecks) {
      report.stage2.views[viewKey] = await inspectUiView(cdp, viewKey, navFn, Boolean(moduleOk));
    }
  }
} catch (err) {
  const normalized = normalizeError(err);
  const bucket = classifyError(normalized);
  recordBucket(bucket, { stage: "runtime", message: normalized.message });
  report.failures.push(`runtime [${bucket}]: ${normalized.message}`);
  console.error(`FATAL [${bucket}] ${normalized.message}`);
} finally {
  if (session) {
    report.hygiene.consoleErrors.push(...session.cdp.consoleErrors);
    report.hygiene.uncaughtExceptions.push(...session.cdp.uncaughtExceptions);
    session.cdp.close();
    killPidTree(session.child.pid);
    session = null;
    await sleep(600);
  }
  report.hygiene.strayProcs = sweepStrayProcesses(webviewProfile, opts.cdpPort);
  report.hygiene.tempAuthWiped = secureWipeFile(tempAuthPath);
}

// Global hygiene checks
if (!report.hygiene.tempAuthWiped) {
  report.failures.push("hygiene: failed to wipe isolated auth.json copy");
}
if (report.hygiene.strayProcs !== 0) {
  report.failures.push(`hygiene: strayProcs=${report.hygiene.strayProcs}`);
}
if (report.hygiene.uncaughtExceptions.length > 0) {
  recordBucket(ERROR_BUCKETS.UI_STATE_MISMATCH, {
    stage: "hygiene",
    probe: "uncaughtExceptions",
    count: report.hygiene.uncaughtExceptions.length,
  });
  report.failures.push(`hygiene: uncaughtExceptions(${report.hygiene.uncaughtExceptions.length})`);
}
if (report.hygiene.consoleErrors.length > 0) {
  recordBucket(ERROR_BUCKETS.UI_STATE_MISMATCH, {
    stage: "hygiene",
    probe: "consoleErrors",
    count: report.hygiene.consoleErrors.length,
  });
  report.failures.push(`hygiene: consoleErrors(${report.hygiene.consoleErrors.length})`);
}

report.passed = report.failures.length === 0;
const { reportPath, leaked } = writeReportSafely();
if (leaked) {
  process.exit(1);
}

console.log("\n=== Remote E2E Bucket Summary ===");
for (const [bucket, items] of Object.entries(report.bucketSummary)) {
  if (items.length > 0) {
    console.log(`  ${bucket}: ${items.length}`);
  }
}
console.log(`Report: ${reportPath}`);
console.log(report.passed ? "REMOTE E2E: PASS" : `REMOTE E2E: FAIL (${report.failures.length} issue(s))`);
process.exit(report.passed ? 0 : 1);
