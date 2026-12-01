import assert from "node:assert/strict";
import fs from "node:fs";

const settingsViewSource = fs.readFileSync(
  new URL("../src/components/SettingsView.tsx", import.meta.url),
  "utf8"
);
const storageSettingsSource = fs.readFileSync(
  new URL("../src/components/StorageSettings.tsx", import.meta.url),
  "utf8"
);
const worktreeInventorySource = fs.readFileSync(
  new URL("../src/components/WorktreeInventory.tsx", import.meta.url),
  "utf8"
);
const navRailSource = fs.readFileSync(
  new URL("../src/components/NavigationRail.tsx", import.meta.url),
  "utf8"
);
const quickSearchSource = fs.readFileSync(
  new URL("../src/components/QuickSearchModal.tsx", import.meta.url),
  "utf8"
);
const appSource = fs.readFileSync(
  new URL("../src/App.tsx", import.meta.url),
  "utf8"
);

// W01: Settings -> Worktrees renders official header subtitle, WorktreeSettings and WorktreeInventory
assert.ok(
  settingsViewSource.includes('activeSection === "worktrees"') &&
    settingsViewSource.includes("管理项目的独立工作副本"),
  "SettingsView.tsx: must render official Worktrees subtitle natively in panel-page-header"
);
assert.ok(
  /<WorktreeSettings\b[^>]*workspaceRoots=\{workspaceRoots\}[^>]*onNotify=\{onNotify\}/.test(
    settingsViewSource
  ),
  "SettingsView.tsx: must pass workspaceRoots and onNotify to WorktreeSettings"
);
assert.ok(
  settingsViewSource.includes("<WorktreeInventory") &&
    settingsViewSource.includes("onOpenThread={archiveViewProps.onSelectThread}") &&
    settingsViewSource.includes("onNewChatInWorktree={onNewChatInWorktree}") &&
    settingsViewSource.includes("onNotify={onNotify}"),
  "SettingsView.tsx: must wire WorktreeInventory with onOpenThread, onNewChatInWorktree and onNotify"
);

// W02: Storage settings exposes official "管理工作树" entry jumping to Settings -> Worktrees
assert.ok(
  storageSettingsSource.includes("onOpenWorktreesSettings") &&
    storageSettingsSource.includes("管理工作树") &&
    storageSettingsSource.includes("查看工作副本，并选择要保留的旧工作树数量"),
  "StorageSettings.tsx: must expose official 管理工作树 row and callback"
);
assert.ok(
  settingsViewSource.includes('onOpenWorktreesSettings={() => setActiveSection("worktrees")}'),
  "SettingsView.tsx: must wire StorageSettings 管理工作树 button to worktrees section"
);

// W03: NavigationRail Explore menu no longer exposes standalone custom "worktrees" route
assert.ok(
  !navRailSource.includes('"worktrees"'),
  "NavigationRail.tsx: Explore menu must not expose retired standalone worktrees custom wheel"
);

// W04: App.tsx retires standalone WorktreesView, redirects /worktrees -> Settings(worktrees),
// and disables useWorktree before starting a chat in an existing worktree
assert.ok(
  !appSource.includes("<WorktreesView"),
  "App.tsx: must not render retired standalone WorktreesView"
);
assert.ok(
  appSource.includes('activeRoute === "worktrees"') &&
    appSource.includes('setSettingsInitialSection("worktrees")') &&
    appSource.includes('initialSection={activeRoute === "worktrees" ? "worktrees" : settingsInitialSection}'),
  "App.tsx: must redirect activeRoute === worktrees into Settings worktrees section"
);
assert.ok(
  appSource.includes("onNewChatInWorktree={handleNewChatInWorktree}") &&
    appSource.includes("setUseWorktree(false)"),
  "App.tsx: must wire handleNewChatInWorktree disabling useWorktree before startNewThread"
);

// W05: QuickSearchModal exposes official Worktrees entry metadata
assert.ok(
  quickSearchSource.includes('slug: "worktrees"') &&
    quickSearchSource.includes('title: "Worktrees"') &&
    quickSearchSource.includes('subtitle: "管理项目的独立工作副本"'),
  "QuickSearchModal.tsx: must use official Worktrees title and subtitle"
);

// W06: WorktreeInventory retains busy/deletion protection and thread jump wiring
assert.ok(
  worktreeInventorySource.includes("deletingPath") &&
    worktreeInventorySource.includes("onOpenThread") &&
    worktreeInventorySource.includes("onNewChatInWorktree"),
  "WorktreeInventory.tsx: must preserve busy deletion guards, onOpenThread and onNewChatInWorktree"
);

console.log("ALL WORKTREES VERIFICATIONS PASSED!");
