import assert from "node:assert/strict";
import fs from "node:fs";

// 1. 检查 types.ts
const typesSource = fs.readFileSync(
  new URL("../src/types.ts", import.meta.url),
  "utf8"
);

// 2. 检查 SettingsView.tsx
const viewSource = fs.readFileSync(
  new URL("../src/components/SettingsView.tsx", import.meta.url),
  "utf8"
);

// 3. 检查 AgentSettings.tsx (CW-06: ExperimentalFeatures homed under agent)
const agentSource = fs.readFileSync(
  new URL("../src/components/AgentSettings.tsx", import.meta.url),
  "utf8"
);

// 4. 检查 config.ts
const configSource = fs.readFileSync(
  new URL("../src/config.ts", import.meta.url),
  "utf8"
);

const EXPECTED_SLUGS = [
  "general-settings",
  "import",
  "appearance",
  "archived-chats",
  "voice",
  "storage",
  "agent",
  "personalization",
  "pets",
  "keyboard-shortcuts",
  "notifications",
  "plugins-settings",
  "mcp-settings",
  "skills-settings",
  "hooks-settings",
  "gateways",
  "connections",
  "git-settings",
  "local-environments",
  "worktrees",
  "providers-models",
  "experimental",
  "account",
  "usage",
  "code-review",
  "computer-use",
  "appshots",
  "browser-use",
  "cloud-settings",
  "profile",
];

// ST01: 检查 types.ts 包含全部分区 slug（含 gateways 与 skills-settings）
for (const slug of EXPECTED_SLUGS) {
  assert.ok(
    typesSource.includes(`"${slug}"`),
    `types.ts SettingsSectionSlug must include "${slug}"`
  );
}

// ST02: 旧 providers-models / experimental 与重定向别名 mcp-settings / skills-settings 不应在侧栏单独显示
const ALIAS_SLUGS = new Set(["providers-models", "experimental", "mcp-settings", "skills-settings"]);
for (const slug of EXPECTED_SLUGS.filter(slug => !ALIAS_SLUGS.has(slug))) {
  assert.ok(
    viewSource.includes(`slug: "${slug}"`),
    `SettingsView.tsx SETTINGS_NAV_GROUPS must define slug: "${slug}"`
  );
}

assert.ok(!viewSource.includes('slug: "providers-models"'), "legacy providers-models must not be in navigation");
assert.ok(!viewSource.includes('slug: "mcp-settings"'), "mcp-settings redirects to plugins-settings?tab=mcps");
assert.ok(!viewSource.includes('slug: "skills-settings"'), "skills-settings redirects to plugins-settings?tab=skills");
assert.ok(viewSource.includes('initialSection === "providers-models"'), "legacy providers-models routes to gateways");
assert.ok(viewSource.includes('? "gateways"'), "legacy providers-models maps to gateways");
assert.ok(viewSource.includes('initialSection === "experimental"'), "CW-06: legacy experimental routes to agent");
assert.ok(viewSource.includes('initialSection === "mcp-settings" || initialSection === "skills-settings"'), "mcp-settings and skills-settings redirect to plugins-settings");
assert.ok(viewSource.includes("<RemoteConnectionsSettings"), "connections section mounts RemoteConnectionsSettings");
assert.ok(!viewSource.includes("<McpSettings"), "connections section must not mount McpSettings");

// ST03: 检查 config.ts 中的核心协议 RPC 封装
assert.ok(
  configSource.includes('"config/read"') &&
    configSource.includes('"config/batchWrite"') &&
    configSource.includes('"configRequirements/read"') &&
    configSource.includes('"experimentalFeature/list"') &&
    configSource.includes('"experimentalFeature/enablement/set"'),
  "config.ts: Must export complete config/* and experimentalFeature/* RPC clients"
);

// ST04: Dedicated settings own persistence; ExperimentalFeatures is homed in AgentSettings (CW-06).
assert.ok(
  viewSource.includes("<AgentSettings") &&
    !viewSource.includes("<ExperimentalFeatures") &&
    agentSource.includes("<ExperimentalFeatures") &&
    !viewSource.includes("handleSaveVisual") && !viewSource.includes("desktopPreferences"),
  "SettingsView delegates config/experimental to AgentSettings and desktop persistence to dedicated consumers"
);

console.log(`PASS settings route compatibility, ${EXPECTED_SLUGS.filter(slug => !ALIAS_SLUGS.has(slug)).length} current navigation entries and protocol wiring (not full page acceptance)`);
