import React, { useEffect, useRef } from "react";
import {
  ArchiveIcon,
  ArrowLeftIcon,
  BrainIcon,
  CameraIcon,
  CheckIcon,
  ChevronRightIcon,
  FileCodeIcon,
  FolderIcon,
  ForkIcon,
  LaptopIcon,
  MessagePlusIcon,
  PaperclipIcon,
  PencilIcon,
  PinIcon,
  ShareIcon,
  ShieldIcon,
  SplitViewIcon,
  TargetIcon,
  TrashIcon,
  WorktreeIcon,
} from "./Icons";
import type {
  ModelInfo,
  SkillInfoItem,
  WorkspaceFileHit,
  WorkspaceRootItem,
} from "../types";
import {
  findSlashCommands,
  formatReasoningEffortZh,
  isSkillIntentSlashQuery,
  type AutoReviewDenialItem,
  type CustomPromptItem,
  type SlashCommand,
  type SlashCommandContext,
  type SlashSubmenuId,
} from "../slashCommands";
import type { McpServerStatusEntry } from "../composerSlashController";
import { SubagentAvatar } from "./SubagentAvatar";
import "./ComposerAutocomplete.css";

export type AutocompleteMode = "slash" | "mention" | "skill" | "plus";

export type AutocompleteItemType =
  | "slash"
  | "file"
  | "skill"
  | "action"
  | "plugin"
  | "app"
  | "agent"
  | "submenu-option"
  | "info";

export interface AutocompleteMentionMeta {
  kind: "file" | "skill" | "plugin" | "app";
  name: string;
  path: string;
}

export interface AutocompleteItem {
  id: string;
  type: AutocompleteItemType;
  title: string;
  subtitle?: string;
  insertText: string;
  action?: string;
  section?: string;
  icon?: string;
  leftBadge?: string;
  badge?: string;
  rightLabel?: string;
  disabled?: boolean;
  disabledReason?: string;
  checked?: boolean;
  hasSubmenu?: boolean;
  submenuId?: SlashSubmenuId;
  mentionMeta?: AutocompleteMentionMeta;
  payload?: Record<string, unknown>;
}

export interface ContextPluginItem {
  id: string;
  name: string;
  description?: string;
  path?: string;
  source?: string;
}

export interface ContextAppItem {
  id: string;
  name: string;
  description?: string;
  path?: string;
  developer?: string | null;
  isAccessible?: boolean;
  isEnabled?: boolean;
}

export interface ContextAgentItem {
  id: string;
  name: string;
  role?: string | null;
  description?: string;
  status?: string;
  kind?: "live" | "custom";
  conversationId?: string;
  avatarSeed?: string;
  nicknameCandidates?: ReadonlyArray<string>;
}

export interface RecentModelConfigItem {
  model: string;
  reasoningEffort?: string | null;
  serviceTier?: string | null;
}

export interface AutocompleteContext extends SlashCommandContext {
  appshotAvailable?: boolean;
  appshotAppName?: string | null;
  remoteHostConnected?: boolean;
  activeWorkspacePath?: string | null;
  workspaces?: ReadonlyArray<WorkspaceRootItem>;
  models?: ReadonlyArray<ModelInfo>;
  recentModels?: ReadonlyArray<RecentModelConfigItem>;
  selectedModelId?: string | null;
  defaultModelSelected?: boolean;
  gitBranches?: ReadonlyArray<string>;
  currentBranch?: string | null;
  defaultBranch?: string | null;
  branchesLoading?: boolean;
  branchesError?: string | null;
  mcpServers?: ReadonlyArray<McpServerStatusEntry>;
  mcpLoading?: boolean;
  mcpError?: string | null;
  skillsLoading?: boolean;
  plugins?: ReadonlyArray<ContextPluginItem>;
  apps?: ReadonlyArray<ContextAppItem>;
  liveAgents?: ReadonlyArray<ContextAgentItem>;
  customAgents?: ReadonlyArray<ContextAgentItem>;
  customPrompts?: ReadonlyArray<CustomPromptItem>;
  autoReviewDenials?: ReadonlyArray<AutoReviewDenialItem>;
}

export interface ComposerAutocompleteSubmenuState {
  id: SlashSubmenuId;
  title: string;
  subtitle?: string;
  loading?: boolean;
}

export interface ComposerAutocompleteProps {
  items: AutocompleteItem[];
  onSelect: (item: AutocompleteItem) => void;
  onClose: () => void;
  selectedIndex: number;
  mode?: AutocompleteMode;
  query?: string;
  activeSubmenu?: ComposerAutocompleteSubmenuState | null;
  submenuQuery?: string;
  onSubmenuQueryChange?: (query: string) => void;
  onBackSubmenu?: () => void;
  onEnterSubmenu?: (item: AutocompleteItem) => void;
  onSwitchToSkillTrigger?: () => void;
  onHoverIndex?: (index: number) => void;
  emptyText?: string;
  loading?: boolean;
  loadingText?: string;
  ariaLabel?: string;
}

/* ── Dedicated Official 26.1120 16px Menu Icons ── */

function PlugMcpIcon() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22v-5" />
      <path d="M9 8V2" />
      <path d="M15 8V2" />
      <path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z" />
    </svg>
  );
}

function GaugeMeterIcon() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m12 14 4-4" />
      <path d="M3.34 19a10 10 0 1 1 17.32 0" />
    </svg>
  );
}

function BoltFastIcon() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

function LightbulbPlanIcon() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
      <path d="M9 18h6" />
      <path d="M10 22h4" />
    </svg>
  );
}

function CubeWireframeIcon() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </svg>
  );
}

function SketchWaveIcon() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 17c3-9 5-9 7 0s4 9 7 0 3-9 4-5" />
    </svg>
  );
}

function FeedbackMessageIcon() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      <line x1="8" y1="9" x2="16" y2="9" />
      <line x1="8" y1="13" x2="13" y2="13" />
    </svg>
  );
}

function PetCompanionIcon() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="9" cy="10" r="1" fill="currentColor" />
      <circle cx="15" cy="10" r="1" fill="currentColor" />
      <path d="M9 15c.9 1 2 1.5 3 1.5s2.1-.5 3-1.5" />
    </svg>
  );
}

function CompactArrowsIcon() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 14h6v6" />
      <path d="M20 10h-6V4" />
      <path d="M14 10 21 3" />
      <path d="M3 21 10 14" />
    </svg>
  );
}

function CodeReviewIcon() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="16 18 22 12 16 6" />
      <polyline points="8 6 2 12 8 18" />
    </svg>
  );
}

function MemoriesBookIcon() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
    </svg>
  );
}

function AppGridIcon() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

function renderItemIcon(item: AutocompleteItem): React.ReactNode {
  if (item.type === "agent" || item.icon === "subagent") {
    const seed = String(
      item.payload?.avatarSeed ??
        item.payload?.conversationId ??
        item.payload?.agentId ??
        item.title ??
        item.id
    );
    return <SubagentAvatar seed={seed} size={16} />;
  }
  const iconId = item.icon ?? item.type;
  switch (iconId) {
    case "paperclip":
      return <PaperclipIcon size={15} />;
    case "camera":
      return <CameraIcon size={15} />;
    case "folder":
      return <FolderIcon size={15} />;
    case "goal":
      return <TargetIcon size={15} />;
    case "lightbulb":
      return <LightbulbPlanIcon />;
    case "sketch":
      return <SketchWaveIcon />;
    case "mcp":
      return <PlugMcpIcon />;
    case "usage":
    case "status":
      return <GaugeMeterIcon />;
    case "init":
    case "prompt":
    case "file":
      return <FileCodeIcon size={15} />;
    case "feedback":
    case "chat":
      return <FeedbackMessageIcon />;
    case "fast":
      return <BoltFastIcon />;
    case "persistent":
      return (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5.1 10.6a2.6 2.6 0 1 1 0-5.2c1.45 0 2.35 1.15 2.9 2.6.55 1.45 1.45 2.6 2.9 2.6a2.6 2.6 0 1 0 0-5.2c-1.45 0-2.35 1.15-2.9 2.6-.55 1.45-1.45 2.6-2.9 2.6Z" />
        </svg>
      );
    case "reasoning":
      return <BrainIcon size={15} />;
    case "pet":
      return <PetCompanionIcon />;
    case "model":
    case "skill":
      return <CubeWireframeIcon />;
    case "review":
    case "ide":
      return <CodeReviewIcon />;
    case "compact":
      return <CompactArrowsIcon />;
    case "new-chat":
      return <MessagePlusIcon size={15} />;
    case "fork":
      return <ForkIcon size={15} />;
    case "side":
      return <SplitViewIcon size={15} />;
    case "memories":
      return <MemoriesBookIcon />;
    case "shield-check":
      return <ShieldIcon size={15} />;
    case "share":
      return <ShareIcon size={15} />;
    case "pin":
      return <PinIcon size={15} />;
    case "archive":
      return <ArchiveIcon size={15} />;
    case "rename":
      return <PencilIcon size={15} />;
    case "trash":
      return <TrashIcon size={15} />;
    case "laptop":
      return <LaptopIcon size={15} />;
    case "worktree":
      return <WorktreeIcon size={15} />;
    case "plugin":
    case "app":
      return <AppGridIcon />;
    default:
      return <FileCodeIcon size={15} />;
  }
}

function toSlashAutocompleteItem(cmd: SlashCommand): AutocompleteItem {
  return {
    id: cmd.id,
    type: "slash",
    title: cmd.title,
    subtitle: cmd.description || undefined,
    insertText: cmd.insertText ?? "",
    action: cmd.action,
    icon: cmd.icon,
    disabled: cmd.disabled,
    disabledReason: cmd.disabledReason,
    hasSubmenu: cmd.hasSubmenu,
    submenuId: cmd.submenuId,
  };
}

function stripMarketplaceSuffix(pluginId: string): string {
  const atIdx = pluginId.lastIndexOf("@");
  return atIdx > 0 ? pluginId.slice(0, atIdx) : pluginId;
}

/**
 * Official `148321#B` right-side source label mapping:
 * `system` -> `内置`, `pluginId` -> `来自 {plugin}`, `repo` -> `项目`,
 * `admin` -> `由管理员安装`, `user`/local -> `本地文件`.
 */
export function formatSkillSourceLabel(skill: SkillInfoItem): string {
  const scope = (skill.scope ?? "").toLowerCase();
  const normalizedPath = (skill.path || skill.dirPath || "").replace(/\\/g, "/").toLowerCase();

  if (
    scope === "system" ||
    normalizedPath.includes("/.system/") ||
    normalizedPath.includes("builtin") ||
    normalizedPath.includes("bundled")
  ) {
    return "内置";
  }
  if (skill.pluginName && skill.pluginName.trim()) {
    return `来自 ${skill.pluginName.trim()}`;
  }
  if (skill.pluginId && skill.pluginId.trim()) {
    return `来自 ${stripMarketplaceSuffix(skill.pluginId.trim())}`;
  }
  const pluginMatch = normalizedPath.match(/plugins?\/([^/]+)\//);
  if (pluginMatch && pluginMatch[1]) {
    return `来自 ${pluginMatch[1]}`;
  }
  if (scope === "repo" || normalizedPath.includes("/.agents/skills/")) {
    return "项目";
  }
  if (scope === "admin") {
    return "由管理员安装";
  }
  if (
    scope === "user" ||
    normalizedPath.includes("/.codex/skills/") ||
    normalizedPath.includes("/skills/")
  ) {
    return "本地文件";
  }
  return skill.installed ? "本地文件" : "技能";
}

function isSkillEnabledAndPublic(skill: SkillInfoItem): boolean {
  return skill.enabled !== false && skill.isPublic !== false;
}

function getSkillDisplayTitle(skill: SkillInfoItem): string {
  return (skill.displayName && skill.displayName.trim()) || skill.name || skill.id;
}

function getSkillDescription(skill: SkillInfoItem): string | undefined {
  const desc = (skill.shortDescription && skill.shortDescription.trim()) || skill.description;
  return desc || undefined;
}

function extractSkillRelativePath(rawPath: string): string {
  const normalized = (rawPath || "").replace(/\\/g, "/");
  const idx = normalized.toLowerCase().lastIndexOf("/skills/");
  if (idx < 0) return "";
  return normalized.slice(idx + 8).replace(/\/SKILL\.md$/i, "");
}

function fuzzyCandidateScore(target: string, queryLower: string): number {
  if (!target || !queryLower) return 0;
  const targetLower = target.toLowerCase();
  if (targetLower === queryLower) return 100;
  if (targetLower.startsWith(queryLower)) return 80;
  const substrIdx = targetLower.indexOf(queryLower);
  if (substrIdx >= 0) {
    return Math.max(25, 65 - substrIdx);
  }
  // Subsequence fuzzy match (penalize spread matching Official `148321#D`)
  let qi = 0;
  let firstMatch = -1;
  let lastMatch = -1;
  for (let i = 0; i < targetLower.length && qi < queryLower.length; i += 1) {
    if (targetLower[i] === queryLower[qi]) {
      if (firstMatch < 0) firstMatch = i;
      lastMatch = i;
      qi += 1;
    }
  }
  if (qi < queryLower.length) return 0;
  const gaps = lastMatch - firstMatch + 1 - queryLower.length;
  return Math.max(1, 30 / ((gaps + 1) * (gaps + 1)));
}

/**
 * Official `148321#vATm` skill & app relevance scoring:
 * - Prefix match on `name` (or `id`) adds `+100` boost
 * - Matches `name`, `displayName`, `/skills/<rel>/SKILL.md`, and full path when query contains `/` or `\`
 */
export function scoreDollarSkillCandidate(
  candidate: {
    kind: "skill" | "app";
    id: string;
    name: string;
    displayName: string;
    path: string;
    description?: string;
  },
  query: string
): number {
  const q = (query ?? "").trim().toLowerCase();
  if (!q) return 1;
  if (candidate.kind === "app" || q.includes("/") || q.includes("\\")) {
    return Math.max(
      fuzzyCandidateScore(candidate.name, q),
      fuzzyCandidateScore(candidate.displayName, q),
      fuzzyCandidateScore(candidate.id, q),
      fuzzyCandidateScore(candidate.path, q)
    );
  }
  const baseScore = Math.max(
    fuzzyCandidateScore(candidate.name, q),
    fuzzyCandidateScore(candidate.displayName, q),
    fuzzyCandidateScore(candidate.id, q)
  );
  const prefixBoost =
    baseScore > 0 &&
    (candidate.name.toLowerCase().startsWith(q) ||
      candidate.id.toLowerCase().startsWith(q))
      ? baseScore + 100
      : baseScore;
  const relPathScore = fuzzyCandidateScore(
    extractSkillRelativePath(candidate.path),
    q
  );
  const descScore = candidate.description
    ? fuzzyCandidateScore(candidate.description, q) * 0.4
    : 0;
  return Math.max(prefixBoost, relPathScore, descScore);
}

function buildUnifiedContextItems(
  query: string,
  files: string[],
  fileHits: WorkspaceFileHit[],
  skills: SkillInfoItem[],
  ctx?: AutocompleteContext
): AutocompleteItem[] {
  const q = (query ?? "").trim().toLowerCase().replace(/^@/, "");
  const out: AutocompleteItem[] = [];
  const isChatgpt = Boolean(ctx?.chatgptMode);
  const isThread = Boolean(ctx?.hasActiveThread ?? ctx?.variant === "thread");
  const isLocal = !ctx?.cloudActive && !isChatgpt;

  // Section 1: 添加 (Official 26.1120 order from `02-home-add-context-menu-dark.png`)
  const addItems: AutocompleteItem[] = [
    {
      id: "ctx:attach-files",
      type: "action",
      section: "添加",
      icon: "paperclip",
      title: "文件和文件夹",
      insertText: "",
      action: "attach_files",
    },
  ];

  if (!isChatgpt && ctx?.appshotAvailable !== undefined) {
    const appLabel = ctx.appshotAppName?.trim()
      ? `附加 ${ctx.appshotAppName.trim()}`
      : "附加应用快照";
    addItems.push({
      id: "ctx:appshot",
      type: "action",
      section: "添加",
      icon: "camera",
      title: appLabel,
      insertText: "",
      action: "attach_appshot",
      disabled: ctx.appshotAvailable === false,
      disabledReason:
        ctx.appshotAvailable === false ? "当前无可捕获的应用窗口" : undefined,
    });
  }

  if (ctx?.remoteHostConnected === true) {
    addItems.push({
      id: "ctx:remote-files",
      type: "action",
      section: "添加",
      icon: "paperclip",
      title: "添加远程文件",
      insertText: "",
      action: "attach_remote_files",
    });
  }

  if (!isChatgpt && !ctx?.cloudActive && !isThread) {
    addItems.push({
      id: "ctx:project",
      type: "action",
      section: "添加",
      icon: "folder",
      title: "在项目中使用 Work",
      subtitle: "为新聊天选择项目",
      insertText: "",
      action: "open_project_picker",
      hasSubmenu: true,
      submenuId: "project",
    });
  }

  if (isLocal && !ctx?.isSideChat) {
    addItems.push({
      id: "ctx:goal",
      type: "action",
      section: "添加",
      icon: "goal",
      title: "目标",
      subtitle: "设置要持续追求的目标",
      insertText: "",
      action: "open_goal_dialog",
    });
  }

  if (isLocal) {
    addItems.push({
      id: "ctx:plan-mode",
      type: "action",
      section: "添加",
      icon: "lightbulb",
      title: "计划模式",
      subtitle: ctx?.planMode ? "关闭计划模式" : "开启计划模式",
      insertText: "",
      action: "toggle_plan",
      checked: Boolean(ctx?.planMode),
    });
  }

  if (!isChatgpt) {
    addItems.push({
      id: "ctx:sketch",
      type: "action",
      section: "添加",
      icon: "sketch",
      title: "绘图",
      subtitle: "绘制草图",
      insertText: "",
      action: "open_sketch",
      disabled: ctx?.sketchSupported !== true,
      disabledReason:
        ctx?.sketchSupported === true ? undefined : "绘图画板暂不支持",
    });
  }

  for (const item of addItems) {
    if (
      !q ||
      item.title.toLowerCase().includes(q) ||
      (item.subtitle ?? "").toLowerCase().includes(q) ||
      item.id.toLowerCase().includes(q)
    ) {
      out.push(item);
    }
  }

  // Section 2: 文件 (Workspace file search hits / top-level files)
  if (fileHits.length > 0) {
    const matchedHits = fileHits
      .filter(
        (h) =>
          !q ||
          h.name.toLowerCase().includes(q) ||
          h.relPath.toLowerCase().includes(q)
      )
      .slice(0, 14);
    for (const h of matchedHits) {
      out.push({
        id: `file:${h.relPath}`,
        type: "file",
        section: "文件",
        icon: "file",
        title: h.name,
        subtitle: h.relDir || "",
        insertText: `@${h.relPath} `,
        mentionMeta: {
          kind: "file",
          name: h.name,
          path: h.absPath || h.relPath,
        },
      });
    }
  } else if (files.length > 0) {
    const matchedFiles = files
      .filter((f) => !q || f.toLowerCase().includes(q))
      .slice(0, 12);
    for (const f of matchedFiles) {
      const normalized = f.replace(/\\/g, "/");
      const parts = normalized.split("/");
      const name = parts.pop() || f;
      const dir = parts.join("/");
      out.push({
        id: `file:${f}`,
        type: "file",
        section: "文件",
        icon: "file",
        title: name,
        subtitle: dir,
        insertText: `@${f} `,
        mentionMeta: {
          kind: "file",
          name,
          path: f,
        },
      });
    }
  }

  // Section 3: 插件 (if provided by host context)
  if (ctx?.plugins && ctx.plugins.length > 0) {
    const matchedPlugins = ctx.plugins.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.description ?? "").toLowerCase().includes(q)
    );
    for (const plugin of matchedPlugins) {
      out.push({
        id: `plugin:${plugin.id}`,
        type: "plugin",
        section: "插件",
        icon: "plugin",
        title: plugin.name,
        subtitle: plugin.description,
        insertText: `@${plugin.name} `,
        mentionMeta: {
          kind: "plugin",
          name: plugin.name,
          path: plugin.path || `plugin://${plugin.id}`,
        },
      });
    }
  }

  // Section 4: 应用 (if provided by host context)
  if (ctx?.apps && ctx.apps.length > 0) {
    const matchedApps = ctx.apps.filter(
      (a) =>
        !q ||
        a.name.toLowerCase().includes(q) ||
        (a.description ?? "").toLowerCase().includes(q)
    );
    for (const app of matchedApps) {
      out.push({
        id: `app:${app.id}`,
        type: "app",
        section: "应用",
        icon: "app",
        title: app.name,
        subtitle: app.description,
        insertText: `@${app.name} `,
        mentionMeta: {
          kind: "app",
          name: app.name,
          path: app.path || `app://${app.id}`,
        },
      });
    }
  }

  // Section 5: 技能 (Official `923712 @45433` / `977823 @54585` `composer.atMentionList.skills`)
  const enabledSkills = skills.filter(isSkillEnabledAndPublic);
  const matchedSkills = enabledSkills
    .map((skill, index) => {
      const displayName = getSkillDisplayTitle(skill);
      const description = getSkillDescription(skill);
      const matches =
        !q ||
        skill.id.toLowerCase().includes(q) ||
        skill.name.toLowerCase().includes(q) ||
        displayName.toLowerCase().includes(q) ||
        `@${displayName.toLowerCase()}`.includes(q) ||
        (description ?? "").toLowerCase().includes(q);
      const score = !q
        ? 1
        : Math.max(
            fuzzyCandidateScore(skill.name, q),
            fuzzyCandidateScore(displayName, q),
            fuzzyCandidateScore(`@${displayName}`, q),
            fuzzyCandidateScore(skill.id, q)
          );
      return { skill, displayName, description, matches, score, index };
    })
    .filter((entry) => entry.matches)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const byName = a.displayName.localeCompare(b.displayName);
      return byName !== 0 ? byName : a.index - b.index;
    });

  if (matchedSkills.length > 0) {
    for (const { skill, displayName, description } of matchedSkills) {
      out.push({
        id: `ctx-skill:${skill.id}`,
        type: "skill",
        section: "技能",
        icon: "skill",
        title: displayName,
        subtitle: description,
        rightLabel: formatSkillSourceLabel(skill),
        insertText: `$${skill.id || skill.name} `,
        mentionMeta: {
          kind: "skill",
          name: skill.name || skill.id,
          path: skill.path,
        },
      });
    }
  } else if (ctx?.skillsLoading) {
    out.push({
      id: "ctx-skill:loading",
      type: "info",
      section: "技能",
      icon: "skill",
      title: "正在加载技能…",
      insertText: "",
      disabled: true,
    });
  }

  // Section 6: 在线智能体 / 自定义智能体 (Official `923712 @49104..51200` P14 Subagents)
  const normalizeAgentName = (raw: string): string => {
    const trimmed = (raw ?? "").trim();
    return trimmed.startsWith("@") ? trimmed.slice(1).trim() : trimmed;
  };
  const normalizeAgentRole = (raw?: string | null): string | null => {
    const trimmed = (raw ?? "").trim();
    return trimmed.length > 0 && trimmed !== "default" ? trimmed : null;
  };
  const formatAgentStatusLabel = (raw?: string): string | undefined => {
    if (!raw) return undefined;
    if (raw === "active" || raw === "running") return "正在运行";
    if (raw === "waiting") return "等待中";
    if (raw === "done" || raw === "completed") return "已完成";
    return raw;
  };

  const liveRoles = new Set<string>();
  if (ctx?.liveAgents && ctx.liveAgents.length > 0) {
    for (const agent of ctx.liveAgents) {
      const role = normalizeAgentRole(agent.role);
      if (role) liveRoles.add(role.toLowerCase());
    }
    const rankedLiveAgents = ctx.liveAgents
      .map((agent, index) => {
        const cleanName = normalizeAgentName(agent.name) || agent.id;
        const role = normalizeAgentRole(agent.role);
        const candidates = agent.nicknameCandidates ?? [];
        const score = !q
          ? 1
          : Math.max(
              fuzzyCandidateScore(cleanName, q),
              fuzzyCandidateScore(`@${cleanName}`, q),
              fuzzyCandidateScore(role ?? "", q),
              fuzzyCandidateScore(agent.description ?? "", q) * 0.6,
              ...candidates.map((cand) => fuzzyCandidateScore(cand, q))
            );
        return { agent, cleanName, role, score, index };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const byName = a.cleanName.localeCompare(b.cleanName);
        return byName !== 0 ? byName : a.index - b.index;
      });

    for (const { agent, cleanName, role } of rankedLiveAgents) {
      const roleMeta = role ? `(${role})` : null;
      const subtitle = roleMeta
        ? agent.description
          ? `${roleMeta} · ${agent.description}`
          : roleMeta
        : agent.description;
      const seed = agent.avatarSeed || agent.conversationId || agent.id;
      out.push({
        id: `agent-live:${agent.id}`,
        type: "agent",
        section: "在线智能体",
        icon: "subagent",
        title: cleanName,
        subtitle,
        rightLabel: formatAgentStatusLabel(agent.status),
        insertText: `@${cleanName} `,
        payload: {
          agentId: agent.id,
          conversationId: agent.conversationId ?? agent.id,
          avatarSeed: seed,
          role,
          kind: "live",
        },
      });
    }
  }

  // Hide 自定义智能体 completely when no configured custom agents exist (never invent fake roles)
  if (ctx?.customAgents && ctx.customAgents.length > 0) {
    const rankedCustomAgents = ctx.customAgents
      .filter((agent) => {
        const roleKey = (normalizeAgentRole(agent.role) || normalizeAgentName(agent.name)).toLowerCase();
        return !roleKey || !liveRoles.has(roleKey);
      })
      .map((agent, index) => {
        const cleanName = normalizeAgentName(agent.name) || agent.id;
        const role = normalizeAgentRole(agent.role);
        const candidates = agent.nicknameCandidates ?? [];
        const score = !q
          ? 1
          : Math.max(
              fuzzyCandidateScore(cleanName, q),
              fuzzyCandidateScore(`@${cleanName}`, q),
              fuzzyCandidateScore(role ?? "", q),
              fuzzyCandidateScore(agent.description ?? "", q) * 0.6,
              ...candidates.map((cand) => fuzzyCandidateScore(cand, q))
            );
        return { agent, cleanName, role, score, index };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const byName = a.cleanName.localeCompare(b.cleanName);
        return byName !== 0 ? byName : a.index - b.index;
      });

    for (const { agent, cleanName, role } of rankedCustomAgents) {
      const roleMeta = role ? `(${role})` : null;
      const subtitle = roleMeta
        ? agent.description
          ? `${roleMeta} · ${agent.description}`
          : roleMeta
        : agent.description;
      const seed = agent.avatarSeed || `custom:${agent.id}`;
      out.push({
        id: `agent-custom:${agent.id}`,
        type: "agent",
        section: "自定义智能体",
        icon: "subagent",
        title: cleanName,
        subtitle,
        insertText: `@${cleanName} `,
        payload: {
          agentId: agent.id,
          avatarSeed: seed,
          role,
          kind: "custom",
        },
      });
    }
  }

  return out;
}

function buildDollarSkillItems(
  query: string,
  skills: SkillInfoItem[],
  ctx?: AutocompleteContext
): AutocompleteItem[] {
  const q = (query ?? "").trim().replace(/^\$/, "");

  interface RankedDollarEntry {
    item: AutocompleteItem;
    score: number;
    displayName: string;
    index: number;
  }

  const ranked: RankedDollarEntry[] = [];
  let idx = 0;

  for (const s of skills) {
    if (!isSkillEnabledAndPublic(s)) continue;
    const displayName = getSkillDisplayTitle(s);
    const description = getSkillDescription(s);
    const score = scoreDollarSkillCandidate(
      {
        kind: "skill",
        id: s.id,
        name: s.name || s.id,
        displayName,
        path: s.path || s.dirPath || "",
        description,
      },
      q
    );
    if (q && score <= 0) continue;
    ranked.push({
      score,
      displayName,
      index: idx++,
      item: {
        id: `skill:${s.id}`,
        type: "skill",
        icon: "skill",
        title: displayName,
        subtitle: description,
        rightLabel: formatSkillSourceLabel(s),
        insertText: `$${s.id || s.name} `,
        mentionMeta: {
          kind: "skill",
          name: s.name || s.id,
          path: s.path,
        },
      },
    });
  }

  // Merge accessible & enabled Apps (`148321#V`: `e.isAccessible && e.isEnabled`)
  for (const app of ctx?.apps ?? []) {
    if (app.isAccessible === false || app.isEnabled === false) continue;
    const score = scoreDollarSkillCandidate(
      {
        kind: "app",
        id: app.id,
        name: app.name,
        displayName: app.name,
        path: app.path || `app://${app.id}`,
        description: app.description,
      },
      q
    );
    if (q && score <= 0) continue;
    ranked.push({
      score,
      displayName: app.name,
      index: idx++,
      item: {
        id: `skill-app:${app.id}`,
        type: "app",
        icon: "app",
        title: app.name,
        subtitle: app.description,
        rightLabel: app.developer || "应用",
        insertText: `$${app.id} `,
        mentionMeta: {
          kind: "app",
          name: app.name,
          path: app.path || `app://${app.id}`,
        },
      },
    });
  }

  ranked.sort((a, b) => {
    if (q && b.score !== a.score) return b.score - a.score;
    const byName = a.displayName.localeCompare(b.displayName);
    return byName !== 0 ? byName : a.index - b.index;
  });

  return ranked.map((entry) => entry.item);
}

/**
 * Build items for Official 26.1120 inline slash submenus (`MCP`, `模型`, `推理`,
 * `在项目中使用 Work`, `创建聊天分支`, `代码审查`, `批准`).
 */
export function getSubmenuAutocompleteItems(
  submenuId: SlashSubmenuId,
  query: string = "",
  ctx?: AutocompleteContext
): AutocompleteItem[] {
  const q = (query ?? "").trim().toLowerCase();

  switch (submenuId) {
    case "mcp": {
      if (ctx?.mcpLoading) {
        return [
          {
            id: "mcp:loading",
            type: "info",
            icon: "mcp",
            title: "正在加载 MCP 状态…",
            insertText: "",
            disabled: true,
          },
        ];
      }
      if (ctx?.mcpError) {
        return [
          {
            id: "mcp:error",
            type: "info",
            icon: "mcp",
            title: "无法加载 MCP 状态",
            subtitle: ctx.mcpError,
            insertText: "",
            disabled: true,
          },
        ];
      }
      const servers = ctx?.mcpServers ?? [];
      if (servers.length === 0) {
        return [
          {
            id: "mcp:empty",
            type: "info",
            icon: "mcp",
            title: "未配置 MCP 服务器",
            insertText: "",
            disabled: true,
          },
        ];
      }
      return servers
        .filter(
          (s) =>
            !q ||
            s.name.toLowerCase().includes(q) ||
            s.statusLabel.toLowerCase().includes(q) ||
            s.authLabel.toLowerCase().includes(q)
        )
        .map((s) => ({
          id: `mcp-server:${s.name}`,
          type: "info",
          icon: "mcp",
          title: s.name,
          subtitle: s.toolsError ? `工具错误：${s.toolsError}` : s.authLabel,
          rightLabel: s.statusLabel,
          insertText: "",
        }));
    }

    case "model": {
      const models = (ctx?.models ?? []).filter((m) => !m.hidden);
      const findModel = (id: string) =>
        models.find((m) => m.model === id || m.id === id);
      const rawRecent = ctx?.recentModels ?? [];

      // Official `993845 @278597` two-section layout when `recentModels` are provided:
      // Section 1 `最近使用的模型` (top 3 with `1`/`2`/`3` badges when query is empty)
      // Section 2 `匹配的模型` (shown when searching)
      if (rawRecent.length > 0) {
        const items: AutocompleteItem[] = [];
        const seenRecent = new Set<string>();
        const recentConfigs: RecentModelConfigItem[] = [];

        for (const entry of rawRecent) {
          const matchedModel = findModel(entry.model);
          if (!matchedModel) continue;
          const key = `${matchedModel.model || matchedModel.id}:${entry.reasoningEffort ?? ""}:${entry.serviceTier ?? ""}`;
          if (seenRecent.has(key)) continue;
          seenRecent.add(key);
          recentConfigs.push(entry);
          if (recentConfigs.length >= 3) break;
        }

        const filteredRecent = recentConfigs.filter((entry) => {
          if (!q) return true;
          const m = findModel(entry.model);
          const label = (m?.displayName || m?.model || entry.model).toLowerCase();
          const effortLabel = formatReasoningEffortZh(entry.reasoningEffort).toLowerCase();
          return (
            label.includes(q) ||
            entry.model.toLowerCase().includes(q) ||
            effortLabel.includes(q)
          );
        });

        filteredRecent.forEach((entry, idx) => {
          const m = findModel(entry.model)!;
          const modelId = m.model || m.id;
          const effortLabel = formatReasoningEffortZh(entry.reasoningEffort);
          const tierLabel =
            entry.serviceTier === "ultrafast"
              ? "极速"
              : entry.serviceTier === "fast"
                ? "快速"
                : entry.serviceTier || undefined;
          const selected =
            (ctx?.selectedModelId === modelId || ctx?.selectedModelId === m.id) &&
            (!entry.reasoningEffort || ctx?.reasoningEffort === entry.reasoningEffort);
          items.push({
            id: `recent-model:${modelId}:${entry.reasoningEffort ?? ""}:${entry.serviceTier ?? ""}`,
            type: "submenu-option",
            section: "最近使用的模型",
            icon: "model",
            leftBadge: !q ? String(idx + 1) : undefined,
            title: m.displayName || modelId,
            subtitle: effortLabel || undefined,
            rightLabel: tierLabel,
            insertText: "",
            action: "select_model",
            checked: selected,
            payload: {
              modelId,
              reasoningEffort: entry.reasoningEffort ?? undefined,
              serviceTier: entry.serviceTier ?? undefined,
              useDefaultModel: Boolean(m.isDefault),
            },
          });
        });

        if (q) {
          const matchingModels = models.filter((m) => {
            const label = (m.displayName || m.model || m.id).toLowerCase();
            return (
              label.includes(q) ||
              m.id.toLowerCase().includes(q) ||
              (m.model ?? "").toLowerCase().includes(q) ||
              (m.description ?? "").toLowerCase().includes(q)
            );
          });
          for (const m of matchingModels) {
            const modelId = m.model || m.id;
            const selected =
              ctx?.selectedModelId === modelId || ctx?.selectedModelId === m.id;
            items.push({
              id: `model:${modelId}`,
              type: "submenu-option",
              section: "匹配的模型",
              icon: "model",
              title: m.displayName || modelId,
              subtitle: m.description || undefined,
              insertText: "",
              action: "select_model",
              checked: selected,
              payload: { modelId, useDefaultModel: Boolean(m.isDefault) },
            });
          }
        }

        return items;
      }

      return models
        .filter((m) => {
          if (!q) return true;
          const label = (m.displayName || m.model || m.id).toLowerCase();
          return (
            label.includes(q) ||
            m.id.toLowerCase().includes(q) ||
            (m.model ?? "").toLowerCase().includes(q) ||
            (m.description ?? "").toLowerCase().includes(q)
          );
        })
        .map((m) => {
          const modelId = m.model || m.id;
          const selected =
            ctx?.selectedModelId === modelId || ctx?.selectedModelId === m.id;
          return {
            id: `model:${modelId}`,
            type: "submenu-option",
            icon: "model",
            title: m.displayName || modelId,
            subtitle: m.description || undefined,
            insertText: "",
            action: "select_model",
            checked: selected,
            payload: { modelId, useDefaultModel: Boolean(m.isDefault) },
          };
        });
    }

    case "reasoning": {
      const rawEfforts = ctx?.supportedReasoningEfforts ?? [
        "low",
        "medium",
        "high",
        "xhigh",
      ];
      return rawEfforts
        .map((entry) =>
          typeof entry === "string"
            ? { reasoningEffort: entry, description: undefined }
            : entry
        )
        .filter((entry) => {
          const label = formatReasoningEffortZh(entry.reasoningEffort);
          return (
            !q ||
            entry.reasoningEffort.toLowerCase().includes(q) ||
            label.toLowerCase().includes(q)
          );
        })
        .map((entry) => ({
          id: `reasoning:${entry.reasoningEffort}`,
          type: "submenu-option",
          icon: "reasoning",
          title: formatReasoningEffortZh(entry.reasoningEffort),
          subtitle: entry.description,
          insertText: "",
          action: "select_reasoning",
          checked: ctx?.reasoningEffort === entry.reasoningEffort,
          payload: { reasoningEffort: entry.reasoningEffort },
        }));
    }

    case "persistent": {
      const models = (ctx?.models ?? []).filter((m) => {
        if (!Array.isArray(m.supportedReasoningEfforts)) return false;
        const supports = m.supportedReasoningEfforts.some((entry) =>
          (typeof entry === "string" ? entry : entry.reasoningEffort) === "persistent"
        );
        if (!supports) return false;
        if (!q) return true;
        const label = (m.displayName || m.model || m.id || "").toLowerCase();
        return label.includes(q) || (m.model || m.id || "").toLowerCase().includes(q);
      });
      return models.map((m) => {
        const modelId = m.model || m.id;
        return {
          id: `persistent:${modelId}`,
          type: "submenu-option" as const,
          icon: "persistent" as const,
          title: m.displayName || modelId,
          subtitle: "以持久模式运行",
          insertText: "",
          action: "select_model",
          checked:
            (ctx?.selectedModelId === modelId || ctx?.selectedModelId === m.id) &&
            ctx?.reasoningEffort === "persistent",
          payload: { modelId, reasoningEffort: "persistent", useDefaultModel: false },
        };
      });
    }

    case "project": {
      const workspaces = ctx?.workspaces ?? [];
      const labelCounts = new Map<string, number>();
      for (const ws of workspaces) {
        const key = ws.label.toLowerCase();
        labelCounts.set(key, (labelCounts.get(key) ?? 0) + 1);
      }

      const items: AutocompleteItem[] = [];
      for (const ws of workspaces) {
        const needsDisambiguation = (labelCounts.get(ws.label.toLowerCase()) ?? 0) > 1;
        if (
          q &&
          !ws.label.toLowerCase().includes(q) &&
          !ws.path.toLowerCase().includes(q)
        ) {
          continue;
        }
        items.push({
          id: `project:${ws.id || ws.path}`,
          type: "submenu-option",
          icon: "folder",
          title: ws.label,
          subtitle: needsDisambiguation ? ws.path : undefined,
          insertText: "",
          action: "select_project",
          checked:
            Boolean(ctx?.activeWorkspacePath) &&
            ctx?.activeWorkspacePath === ws.path,
          payload: { workspacePath: ws.path },
        });
      }

      if (!q || "无 无项目 不在任何项目中工作 none no project".includes(q)) {
        items.push({
          id: "project:none",
          type: "submenu-option",
          icon: "chat",
          title: "无项目",
          subtitle: "不在任何项目中工作",
          insertText: "",
          action: "select_project",
          checked: !ctx?.activeWorkspacePath,
          payload: { workspacePath: null },
        });
      }

      return items;
    }

    case "fork": {
      const isWorktreeThread = Boolean(ctx?.isWorktreeThread);
      const forkOptions: AutocompleteItem[] = [
        {
          id: "fork:local",
          type: "submenu-option",
          icon: "fork",
          title: isWorktreeThread ? "在同一工作树中创建聊天分支" : "创建聊天分支",
          subtitle: isWorktreeThread
            ? "在同一工作树中基于此聊天创建分支"
            : "在当前工作空间中基于此聊天创建分支",
          insertText: "",
          action: "fork_thread",
          payload: { forkMode: "local" },
        },
        {
          id: "fork:worktree",
          type: "submenu-option",
          icon: "worktree",
          title: "在新工作树中创建聊天分支",
          subtitle: "在隔离的工作树中基于此聊天创建分支",
          insertText: "",
          action: "fork_thread",
          payload: { forkMode: "worktree" },
        },
      ];
      return forkOptions.filter(
        (item) =>
          !q ||
          item.title.toLowerCase().includes(q) ||
          (item.subtitle ?? "").toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q)
      );
    }

    case "review": {
      const reviewItems: AutocompleteItem[] = [];
      const uncommittedItem: AutocompleteItem = {
        id: "review:uncommitted",
        type: "submenu-option",
        icon: "review",
        title: "审查未提交的更改",
        subtitle: "检查当前工作区与暂存区中的所有更改",
        insertText: "",
        action: "start_code_review",
        payload: { target: "uncommitted" },
      };
      if (
        !q ||
        uncommittedItem.title.toLowerCase().includes(q) ||
        (uncommittedItem.subtitle ?? "").toLowerCase().includes(q) ||
        "uncommitted unstaged".includes(q)
      ) {
        reviewItems.push(uncommittedItem);
      }

      // Official `177803#yVD3` two-section layout when real branch list or defaultBranch is provided:
      // Section 1: 审查未提交的更改
      // Section 2: 对照基础分支审查 -> deduplicated non-current branches
      const hasBranchMetadata =
        ctx?.branchesLoading === true ||
        Boolean(ctx?.branchesError) ||
        (ctx?.gitBranches !== undefined && ctx.gitBranches.length > 0) ||
        Boolean(ctx?.defaultBranch);

      if (hasBranchMetadata) {
        if (ctx?.branchesLoading) {
          reviewItems.push({
            id: "review:branches-loading",
            type: "info",
            section: "对照基础分支审查",
            icon: "worktree",
            title: "正在加载分支…",
            insertText: "",
            disabled: true,
          });
        } else if (ctx?.branchesError) {
          reviewItems.push({
            id: "review:branches-error",
            type: "info",
            section: "对照基础分支审查",
            icon: "worktree",
            title: "无法加载分支",
            subtitle: ctx.branchesError,
            insertText: "",
            disabled: true,
          });
        } else {
          const candidates: string[] = [];
          const seen = new Set<string>();
          if (ctx?.currentBranch) {
            seen.add(ctx.currentBranch);
          }
          const rawBranches = [
            ctx?.defaultBranch || "main",
            ...(ctx?.gitBranches ?? []),
          ];
          for (const branch of rawBranches) {
            const clean = (branch ?? "").trim();
            if (!clean || seen.has(clean)) continue;
            seen.add(clean);
            candidates.push(clean);
          }

          const matchedBranches = candidates.filter(
            (branch) => !q || branch.toLowerCase().includes(q)
          );
          for (const branch of matchedBranches) {
            reviewItems.push({
              id: `review-mode-base-branch:${branch}`,
              type: "submenu-option",
              section: "对照基础分支审查",
              icon: "worktree",
              title: branch,
              insertText: "",
              action: "start_code_review",
              payload: { target: "baseBranch", baseBranch: branch },
            });
          }
        }
        return reviewItems;
      }

      const fallbackBaseItem: AutocompleteItem = {
        id: "review:base-branch",
        type: "submenu-option",
        icon: "worktree",
        title: "对照基础分支审查",
        subtitle: "与仓库默认基础分支的差异进行代码审查",
        insertText: "",
        action: "start_code_review",
        payload: { target: "baseBranch" },
      };
      if (
        !q ||
        fallbackBaseItem.title.toLowerCase().includes(q) ||
        (fallbackBaseItem.subtitle ?? "").toLowerCase().includes(q) ||
        "base branch main".includes(q)
      ) {
        reviewItems.push(fallbackBaseItem);
      }
      return reviewItems;
    }

    case "autoreview": {
      const denials = ctx?.autoReviewDenials ?? [];
      if (denials.length === 0) {
        return [
          {
            id: "autoreview:empty",
            type: "info",
            icon: "shield-check",
            title: "暂无可批准的自动审查驳回",
            insertText: "",
            disabled: true,
          },
        ];
      }
      return denials
        .filter(
          (denial) =>
            !q ||
            denial.title.toLowerCase().includes(q) ||
            (denial.rationale ?? "").toLowerCase().includes(q)
        )
        .map((denial) => ({
          id: `autoreview:${denial.id}`,
          type: "submenu-option",
          icon: "shield-check",
          title: denial.title,
          subtitle: denial.rationale || "自动审查未提供理由",
          insertText: "",
          action: "approve_recent_denial",
          payload: { denial },
        }));
    }

    default:
      return [];
  }
}

export function getAutocompleteItems(
  mode: AutocompleteMode,
  query: string,
  files: string[],
  fileHits: WorkspaceFileHit[] = [],
  skills: SkillInfoItem[] = [],
  ctx?: AutocompleteContext
): AutocompleteItem[] {
  if (mode === "slash") {
    return findSlashCommands(query, ctx).map(toSlashAutocompleteItem);
  }
  if (mode === "skill") {
    return buildDollarSkillItems(query, skills, ctx);
  }
  // Both "plus" (+) and "mention" (@) share the exact same Official unified context popover.
  return buildUnifiedContextItems(query, files, fileHits, skills, ctx);
}

export const ComposerAutocomplete: React.FC<ComposerAutocompleteProps> = ({
  items,
  onSelect,
  onClose,
  selectedIndex,
  mode,
  query,
  activeSubmenu,
  submenuQuery = "",
  onSubmenuQueryChange,
  onBackSubmenu,
  onEnterSubmenu,
  onSwitchToSkillTrigger,
  onHoverIndex,
  emptyText,
  loading = false,
  loadingText,
  ariaLabel,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeRowRef = useRef<HTMLButtonElement>(null);
  const safeIndex =
    items.length > 0
      ? Math.min(Math.max(0, selectedIndex), items.length - 1)
      : 0;

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [onClose]);

  useEffect(() => {
    if (items.length === 0) return;
    activeRowRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [safeIndex, items.length]);

  const skillIntentHint =
    mode === "slash" &&
    !activeSubmenu &&
    !loading &&
    items.length === 0 &&
    isSkillIntentSlashQuery(query);

  const showEmpty =
    !loading &&
    items.length === 0 &&
    (Boolean(activeSubmenu) ||
      mode === "skill" ||
      (mode === "slash" && Boolean(query?.trim())));
  if (!loading && items.length === 0 && !showEmpty) return null;

  const resolvedAriaLabel =
    ariaLabel ||
    (activeSubmenu
      ? activeSubmenu.title
      : mode === "slash"
        ? "斜杠命令菜单"
        : mode === "skill"
          ? "技能"
          : "添加文件等内容");

  const resolvedEmptyText =
    emptyText ||
    (mode === "skill"
      ? "未找到技能或应用"
      : mode === "slash"
        ? "无命令"
        : "无匹配结果");

  const handleRowActivate = (item: AutocompleteItem) => {
    if (item.disabled || item.type === "info") return;
    if (item.hasSubmenu && item.submenuId && onEnterSubmenu) {
      onEnterSubmenu(item);
      return;
    }
    onSelect(item);
  };

  const handleSubmenuSearchKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation?.();
      if (onBackSubmenu) onBackSubmenu();
      else onClose();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation?.();
      if (items.length === 0 || !onHoverIndex) return;
      const delta = event.key === "ArrowDown" ? 1 : -1;
      let nextIndex = (safeIndex + delta + items.length) % items.length;
      for (let step = 0; step < items.length; step++) {
        const candidate = items[nextIndex];
        if (candidate && !candidate.disabled && candidate.type !== "info") break;
        nextIndex = (nextIndex + delta + items.length) % items.length;
      }
      onHoverIndex(nextIndex);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation?.();
      const targetItem = items[safeIndex];
      if (targetItem) handleRowActivate(targetItem);
      return;
    }
    if (
      activeSubmenu?.id === "model" &&
      !submenuQuery.trim() &&
      /^[1-3]$/.test(event.key)
    ) {
      const targetItem = items.find(
        (item) => item.leftBadge === event.key && !item.disabled
      );
      if (targetItem) {
        event.preventDefault();
        event.stopPropagation?.();
        handleRowActivate(targetItem);
      }
    }
  };

  let lastSection: string | undefined;

  return (
    <div
      className="composer-autocomplete-overlay p09-unified-popover"
      ref={containerRef}
      role="listbox"
      aria-label={resolvedAriaLabel}
      data-autocomplete-mode={mode ?? "default"}
    >
      {activeSubmenu && (
        <div className="p09-submenu-header">
          <div className="p09-submenu-header-row">
            {onBackSubmenu && (
              <button
                type="button"
                className="p09-submenu-back-btn"
                aria-label="返回上一级菜单"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onBackSubmenu();
                }}
                onClick={(e) => {
                  if (e && e.detail > 0) return;
                  onBackSubmenu();
                }}
              >
                <ArrowLeftIcon size={14} />
              </button>
            )}
            <span className="p09-submenu-title">{activeSubmenu.title}</span>
          </div>
          {activeSubmenu.subtitle && (
            <div className="p09-submenu-subtitle">{activeSubmenu.subtitle}</div>
          )}
          {onSubmenuQueryChange && (
            <input
              type="text"
              className="p09-submenu-search-input"
              aria-label={`搜索${activeSubmenu.title}`}
              placeholder="搜索"
              spellCheck={false}
              value={submenuQuery}
              onChange={(e) => onSubmenuQueryChange(e.currentTarget.value)}
              onKeyDown={handleSubmenuSearchKeyDown}
            />
          )}
        </div>
      )}

      {loading && (
        <div className="p09-popover-empty" role="status">
          {loadingText || "正在加载建议"}
        </div>
      )}

      {!loading &&
        items.map((item, idx) => {
          const isSelected = idx === safeIndex;
          const showSectionHeader =
            Boolean(item.section) && item.section !== lastSection;
          const isFirstSection = lastSection === undefined;
          if (item.section) lastSection = item.section;

          const hasDescription = Boolean(item.subtitle);
          const hasRightSlot =
            Boolean(item.rightLabel) ||
            Boolean(item.badge) ||
            Boolean(item.hasSubmenu) ||
            Boolean(item.checked);

          return (
            <React.Fragment key={item.id}>
              {showSectionHeader && (
                <div
                  className={`p09-popover-section-label ${isFirstSection ? "first" : ""}`}
                  role="presentation"
                >
                  {item.section}
                </div>
              )}
              <button
                type="button"
                ref={isSelected ? activeRowRef : undefined}
                role="option"
                aria-selected={isSelected}
                aria-disabled={item.disabled || undefined}
                disabled={item.disabled}
                title={item.disabledReason || undefined}
                data-autocomplete-id={item.id}
                className={`autocomplete-row ${isSelected ? "active" : ""} ${
                  item.disabled ? "disabled" : ""
                } ${item.type === "info" ? "info-row" : ""}`}
                onMouseEnter={() => {
                  if (!item.disabled && onHoverIndex) onHoverIndex(idx);
                }}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleRowActivate(item);
                }}
                onClick={(e) => {
                  if (e && e.detail > 0) return;
                  handleRowActivate(item);
                }}
              >
                {item.leftBadge ? (
                  <kbd className="autocomplete-left-kbd">{item.leftBadge}</kbd>
                ) : (
                  <span
                    className={`autocomplete-row-icon ${
                      item.icon === "sketch" ? "sketch-accent" : ""
                    }`}
                  >
                    {renderItemIcon(item)}
                  </span>
                )}
                <span
                  className={`autocomplete-title ${
                    !hasDescription ? "full-flex" : ""
                  }`}
                >
                  {item.title}
                </span>
                {hasDescription && (
                  <span className="autocomplete-desc">{item.subtitle}</span>
                )}
                {hasRightSlot && (
                  <span className="autocomplete-right-slot">
                    {item.badge && (
                      <span className="autocomplete-badge">{item.badge}</span>
                    )}
                    {item.rightLabel && <span>{item.rightLabel}</span>}
                    {item.checked && <CheckIcon size={13} />}
                    {item.hasSubmenu && <ChevronRightIcon size={14} />}
                  </span>
                )}
              </button>
            </React.Fragment>
          );
        })}

      {showEmpty && (
        <div className="p09-popover-empty">
          <div>{resolvedEmptyText}</div>
          {skillIntentHint && (
            <div className="p11-skill-hint-row">
              <span className="p11-skill-hint-copy">
                技能请使用 <code>$</code> 或 <code>@</code> 触发
              </span>
              {onSwitchToSkillTrigger && (
                <button
                  type="button"
                  className="p11-skill-switch-btn"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onSwitchToSkillTrigger();
                  }}
                  onClick={(e) => {
                    if (e && e.detail > 0) return;
                    onSwitchToSkillTrigger();
                  }}
                >
                  切换到 $ 选择技能
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
