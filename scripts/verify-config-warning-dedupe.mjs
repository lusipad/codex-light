#!/usr/bin/env node
/**
 * Regression verification for configWarning / warning deduplication in src/App.tsx.
 *
 * Ensures that:
 * 1. `configWarning` emitted on app-server initialize shows at most once and records in localStorage.
 * 2. Subsequent per-thread `warning` notifications carrying the same config message on `thread/start`
 *    are deduplicated (even across `configWarning` vs `warning` method names and different threadIds).
 * 3. After app restart (fresh in-memory Set, persisted localStorage), unchanged config warnings stay quiet.
 * 4. A genuinely new/changed config warning (different summary or details) still surfaces once.
 * 5. `guardianWarning` is never suppressed, and `replay === true` suppresses warning toasts.
 * 6. Non-config `warning` notifications deduplicate per app session (ignoring threadId).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const appSource = fs.readFileSync(path.join(repoRoot, "src/App.tsx"), "utf8").replace(/\r\n/g, "\n");

function extractRange(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert.notEqual(start, -1, `Could not find start marker: ${startMarker}`);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(end, -1, `Could not find end marker: ${endMarker}`);
  return source.slice(start, end);
}

const helperTs = extractRange(
  appSource,
  'const SEEN_CONFIG_WARNINGS_KEY = "codex:seen-config-warnings:v1";',
  "const RAIL_ONLY_MAIN_ROUTES =",
);

const branchTs = extractRange(
  appSource,
  "} else if (\n          method === NOTIFICATION.WARNING ||",
  "} else if (method === NOTIFICATION.ERROR) {",
).replace(/^\} else if \(/, "if (");

const NOTIFICATION = {
  WARNING: "warning",
  CONFIG_WARNING: "configWarning",
  GUARDIAN_WARNING: "guardianWarning",
};

function createRunner(initialStorage = new Map()) {
  const toasts = [];
  const invoked = [];
  const storage = initialStorage;

  const localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => {
      storage.set(k, String(v));
    },
    removeItem: (k) => {
      storage.delete(k);
    },
  };

  const tsWrapper = `
${helperTs}
const seenConfigWarningsRef = { current: null as Set<string> | null };
const seenSessionWarningsRef = { current: new Set<string>() };
function dispatchWarning(method: string, params: any, replay = false) {
  ${branchTs}
  }
}
`;

  const jsCode = ts.transpileModule(tsWrapper, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;

  const sandbox = {
    NOTIFICATION,
    localStorage,
    console: { warn: () => {}, error: () => {} },
    showAppToast: (message, tone, action) => {
      toasts.push({ message, tone, action });
    },
    tauriInvoke: (cmd, args) => {
      invoked.push({ cmd, args });
      if (cmd === "config_read") {
        return Promise.resolve({ configPath: "C:\\Users\\test\\.codex\\config.toml" });
      }
      return Promise.resolve(null);
    },
  };

  vm.runInNewContext(jsCode, sandbox);
  return {
    dispatch: sandbox.dispatchWarning,
    toasts,
    invoked,
    storage,
  };
}

// CW01: Real codex app-server initialize configWarning + repeated thread/start warning
{
  const run = createRunner();
  const realWarningText =
    "Codex is ignoring 1 unrecognized configuration setting. Check for typos or deprecated settings.\n  user (C:\\Users\\test\\.codex\\config.toml): `features.unknown_flag_xyz` is ignored.";

  run.dispatch("configWarning", { summary: realWarningText, details: null }, false);
  assert.equal(run.toasts.length, 1, "Initial configWarning should show once");
  assert.equal(run.toasts[0].action?.label, "打开配置", "Config warning toast should offer 打开配置 action");

  // Starting thread #1 and thread #2 emits method="warning" with threadId + identical message
  run.dispatch("warning", { threadId: "thr-1", message: realWarningText }, false);
  run.dispatch("warning", { threadId: "thr-2", message: realWarningText }, false);
  assert.equal(run.toasts.length, 1, "Repeated per-thread config warning must not re-toast");

  // Restart app (new in-memory refs, same persisted localStorage)
  const restarted = createRunner(run.storage);
  restarted.dispatch("configWarning", { summary: realWarningText, details: null }, false);
  restarted.dispatch("warning", { threadId: "thr-3", message: realWarningText }, false);
  assert.equal(restarted.toasts.length, 0, "Persisted configWarning must remain quiet after restart");

  // New/changed config warning still appears once
  restarted.dispatch(
    "configWarning",
    {
      summary: "Invalid config value in config.toml",
      details: "Line 12: bad sandbox_mode",
      path: "C:\\Users\\test\\.codex\\config.toml",
    },
    false,
  );
  assert.equal(restarted.toasts.length, 1, "New distinct configWarning should toast once");

  // Follow-up per-thread warning with the same summary (without details/path) is also suppressed
  restarted.dispatch("warning", { threadId: "thr-4", message: "Invalid config value in config.toml" }, false);
  assert.equal(restarted.toasts.length, 1, "Matching per-thread warning without details should be suppressed");

  // Clicking 打开配置 opens params.path directly
  restarted.toasts[0].action.onClick();
  assert.equal(restarted.invoked.length, 1);
  assert.equal(restarted.invoked[0].cmd, "open_path_external");
  assert.equal(restarted.invoked[0].args.path, "C:\\Users\\test\\.codex\\config.toml");

  // Changing details for the same summary surfaces once
  restarted.dispatch(
    "configWarning",
    {
      summary: "Invalid config value in config.toml",
      details: "Line 18: bad approval_policy",
      path: "C:\\Users\\test\\.codex\\config.toml",
    },
    false,
  );
  assert.equal(restarted.toasts.length, 2, "Config warning with new details should surface once");
}

// CW02: Replay suppression, guardianWarning pass-through, and non-config session dedupe
{
  const run = createRunner();
  run.dispatch("configWarning", { summary: "Replay warning for config.toml" }, true);
  assert.equal(run.toasts.length, 0, "Replay notifications must never toast");

  run.dispatch("guardianWarning", { message: "Guardian policy alert" }, false);
  run.dispatch("guardianWarning", { message: "Guardian policy alert" }, false);
  assert.equal(run.toasts.length, 2, "guardianWarning must never be suppressed");

  run.dispatch("warning", { threadId: "thr-a", message: "Transient runtime notice" }, false);
  run.dispatch("warning", { threadId: "thr-b", message: "Transient runtime notice" }, false);
  assert.equal(run.toasts.length, 3, "Identical non-config warning should show once per session");
}

console.log("PASS: verify-config-warning-dedupe.mjs (CW01-CW02)");
