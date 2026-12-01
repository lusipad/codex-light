import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

// 1. 检查 App.tsx
const appSource = fs.readFileSync(
  new URL("../src/App.tsx", import.meta.url),
  "utf8"
);

// 2. 检查 CodeReviewView.tsx
const viewSource = fs.readFileSync(
  new URL("../src/components/CodeReviewView.tsx", import.meta.url),
  "utf8"
);

// 3. 检查 shortcuts.ts
const shortcutsSource = fs.readFileSync(
  new URL("../src/shortcuts.ts", import.meta.url),
  "utf8"
);

// CR01: 检查 App.tsx 协议参数形状
const hasUncommittedTarget = appSource.includes('req.kind === "uncommitted"') && appSource.includes("untracked files");
const hasBaseBranchTarget = appSource.includes('"git_merge_base"') && appSource.includes('req.kind === "branch"');
const hasCommitTarget = appSource.includes('type: "commit"');
const hasCustomTarget = appSource.includes('type: "custom"');
const hasReviewStartCall = appSource.includes('"review/start"');

// CR02: 检查 CodeReviewView 界面支持 4 类 Target
const has4Targets =
  viewSource.includes('"uncommitted"') &&
  viewSource.includes('"branch"') &&
  viewSource.includes('"commit"') &&
  viewSource.includes('"custom"');

// CR03: 检查快捷键映射
const { outputText } = ts.transpileModule(shortcutsSource, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { SHORTCUTS } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
const hasShortcutAction = SHORTCUTS.some(shortcut => shortcut.id === "open-review");

assert.ok(
  hasReviewStartCall &&
    hasUncommittedTarget &&
    hasBaseBranchTarget &&
    hasCommitTarget &&
    hasCustomTarget,
  "App.tsx: quick reviews use real merge base/ordinary turns; commit/custom retain review/start"
);
assert.ok(
  has4Targets,
  "CodeReviewView.tsx: Must provide targets for uncommitted, branch, commit, and custom"
);
assert.ok(
  hasShortcutAction,
  "shortcuts.ts: Must register code-review shortcut action"
);

// CR04: 检查 S23 代码审查设置分区对齐与无消费者边界
const settingsSource = fs.readFileSync(
  new URL("../src/components/CodeReviewSettings.tsx", import.meta.url),
  "utf8"
);
const providerSource = fs.readFileSync(
  new URL("../src/components/ReviewProviderSettings.tsx", import.meta.url),
  "utf8"
);
assert.ok(
  settingsSource.includes("GeneralPreferenceSelect") &&
    settingsSource.includes("SettingsGeneralRows.css") &&
    settingsSource.includes("CodeReviewSettings.css") &&
    settingsSource.includes("应用偏好设置") &&
    settingsSource.includes("审查链接的打开位置") &&
    settingsSource.includes("遵循浏览器设置") &&
    settingsSource.includes("将审查链接复制为") &&
    settingsSource.includes("审查说明") &&
    settingsSource.includes("代码导航") &&
    settingsSource.includes("启用代码导航") &&
    settingsSource.includes("代码仓库") &&
    settingsSource.includes("关联 GitHub 账户以配置代码仓库审查") &&
    providerSource.includes("代码审查服务提供商") &&
    !settingsSource.includes("审查智能体"),
  "CodeReviewSettings & ReviewProviderSettings match 26.1120 S24 UI/zh-CN copy with honest disabled placeholders"
);

console.log("ALL CODE REVIEW VERIFICATIONS PASSED!");
