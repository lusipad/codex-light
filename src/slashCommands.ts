/**
 * Official Codex App `26.1120.6357.0` Slash Command Registry (28 Official entries + dynamic `/prompts:<id>`).
 *
 * Ground truth verified against:
 * - Official `993845.87872ed7a7.js` (`By8V.r6` / `cY` / `sL`), `122854`, `779071`, `886197`, `977823`
 * - Official `zh-CN` locale (`zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`)
 * - Official live captures `08-home-slash-popover-dark.png` & `12-thread-slash-popover-dark.png`
 *
 * Pure data & filtering module: zero React / DOM / Tauri dependencies.
 */

import type { CustomPromptItem } from "./types";

export type { CustomPromptItem };

export type SlashCommandKind = "insert" | "action";

export type SlashSubmenuId =
  | "mcp"
  | "model"
  | "reasoning"
  | "persistent"
  | "project"
  | "fork"
  | "review"
  | "autoreview";

export type SlashCommandIconId =
  | "lightbulb"
  | "review"
  | "compact"
  | "init"
  | "new-chat"
  | "fork"
  | "status"
  | "mcp"
  | "model"
  | "reasoning"
  | "fast"
  | "persistent"
  | "goal"
  | "folder"
  | "chat"
  | "side"
  | "usage"
  | "memories"
  | "shield-check"
  | "pet"
  | "share"
  | "pin"
  | "archive"
  | "rename"
  | "trash"
  | "laptop"
  | "worktree"
  | "prompt"
  | "ide"
  | "sketch"
  | "feedback";

/**
 * Official `766401#By8V` regex (`D = /^\s*\/[^/\r\n]*\s*$/`).
 * Typing `/` or a single `/command` query in an otherwise empty composer still counts as
 * `composerEmpty === true` so `requiresEmptyComposer: true` commands remain visible.
 */
export const OFFICIAL_SLASH_ONLY_DRAFT_REGEX = /^\s*\/[^/\r\n]*\s*$/;

export function isComposerEmptyForSlash(
  text: string | null | undefined,
  hasAttachments: boolean = false
): boolean {
  if (hasAttachments) return false;
  const raw = text ?? "";
  if (raw.trim().length === 0) return true;
  return OFFICIAL_SLASH_ONLY_DRAFT_REGEX.test(raw);
}

/**
 * Official `993845#dA` search normalizer so `/goooal` matches `/goal`.
 */
export function normalizeGoalSlashSearchQuery(query: string): string {
  return query.replace(/^go+(?=a?l?$)/i, "go");
}

export interface AutoReviewDenialItem {
  id: string;
  title: string;
  rationale?: string | null;
  event: unknown;
}

export interface SlashCommandContext {
  variant?: "home" | "thread";
  hasActiveThread?: boolean;
  hasProject?: boolean;
  hasGitRepo?: boolean;
  isGitRepo?: boolean;
  repoName?: string | null;
  isWorktreeThread?: boolean;
  useWorktree?: boolean;
  isStreaming?: boolean;
  isSideChat?: boolean;
  placement?: "main" | "side";
  sideChatPersistent?: boolean;
  isArchivedThread?: boolean;
  hasMaterializedTurns?: boolean;
  cloudActive?: boolean;
  chatgptMode?: boolean;
  planMode?: boolean;
  fastMode?: boolean;
  serviceTierId?: string | null;
  serviceTierLabel?: string | null;
  serviceTierAvailable?: boolean;
  serviceTierDisabledReason?: string | null;
  modelsAvailable?: boolean;
  reasoningEffort?: string | null;
  supportedReasoningEfforts?: ReadonlyArray<string | { reasoningEffort: string; description?: string }>;
  enabledReasoningEfforts?: ReadonlyArray<string>;
  persistentModels?: ReadonlyArray<{ id: string; displayName?: string }>;
  permissionMode?: "custom" | "ask" | "auto" | "full";
  autoReviewDenials?: ReadonlyArray<AutoReviewDenialItem>;
  guardianDenialCount?: number;
  contextUsagePercent?: number | null;
  composerEmpty?: boolean;
  composerText?: string;
  hasAttachments?: boolean;
  shareAvailable?: boolean;
  usageAvailable?: boolean;
  memoriesEnabled?: boolean;
  ideBridgeConnected?: boolean;
  ideContextEnabled?: boolean;
  sketchSupported?: boolean;
  feedbackSupported?: boolean;
  worktreePromptEnabled?: boolean;
  customPrompts?: ReadonlyArray<CustomPromptItem>;
}

export interface SlashCommand {
  id: string;
  command: string;
  /** Official 26.1120 `zh-CN` localized title. */
  title: string;
  /** Official 26.1120 `zh-CN` inline description (empty string when Official omits it, e.g. `模型`). */
  description: string;
  kind: SlashCommandKind;
  action?: string;
  insertText?: string;
  /** Additional English/Chinese search aliases (e.g. `/star` -> `pin`, `/approve` -> `autoreview`). */
  aliases?: readonly string[];
  icon: SlashCommandIconId;
  requiresEmptyComposer: boolean;
  hasSubmenu?: boolean;
  submenuId?: SlashSubmenuId;
  disabled?: boolean;
  disabledReason?: string;
}

/**
 * Official 26.1120 `zh-CN` reasoning effort labels (`moNn` / `composer.mode.local.reasoning.*.label`).
 */
export const OFFICIAL_REASONING_EFFORT_LABELS: Readonly<Record<string, string>> = {
  none: "无",
  minimal: "极低",
  low: "轻度",
  medium: "中",
  high: "高",
  xhigh: "极高",
  max: "Max",
  ultra: "Ultra",
  pro: "Pro",
  persistent: "持续",
};

export function formatReasoningEffortZh(effort?: string | null): string {
  if (!effort) return "";
  const key = effort.trim().toLowerCase();
  return OFFICIAL_REASONING_EFFORT_LABELS[key] ?? effort;
}

/**
 * Official `993845` `/init` prompt submitted when `<cwd>/AGENTS.md` does not yet exist.
 */
export const OFFICIAL_INIT_AGENTS_MD_PROMPT =
  'Generate a file named AGENTS.md that serves as a contributor guide for this repository.\n' +
  'Your goal is to produce a clear, concise, and well-structured document with descriptive headings and actionable explanations for each section.\n' +
  'Follow the outline below, but adapt as needed — add sections if relevant, and omit those that do not apply to this project.\n\n' +
  'Document Requirements\n\n' +
  '- Title the document "Repository Guidelines".\n' +
  '- Use Markdown headings (#, ##, etc.) for structure.\n' +
  '- Keep the document concise. 200-400 words is optimal.\n' +
  '- Keep explanations short, direct, and specific to this repository.\n' +
  '- Provide examples where helpful (commands, directory paths, naming patterns).\n' +
  '- Maintain a professional, instructional tone.\n\n' +
  'Recommended Sections\n\n' +
  'Project Structure & Module Organization\n\n' +
  '- Outline the project structure, including where the source code, tests, and assets are located.\n\n' +
  'Build, Test, and Development Commands\n\n' +
  '- List key commands for building, testing, and running locally (e.g., npm test, make build).\n' +
  '- Briefly explain what each command does.\n\n' +
  'Coding Style & Naming Conventions\n\n' +
  '- Specify indentation rules, language-specific style preferences, and naming patterns.\n' +
  '- Include any formatting or linting tools used.\n\n' +
  'Testing Guidelines\n\n' +
  '- Identify testing frameworks and coverage requirements.\n' +
  '- State test naming conventions and how to run tests.\n\n' +
  'Commit & Pull Request Guidelines\n\n' +
  '- Summarize commit message conventions found in the project’s Git history.\n' +
  '- Outline pull request requirements (descriptions, linked issues, screenshots, etc.).\n\n' +
  '(Optional) Add other sections if relevant, such as Security & Configuration Tips, Architecture Overview, or Agent-Specific Instructions.\n';

/**
 * Explicitly stripped non-official custom commands (kept exported for regression verification).
 */
export const STRIPPED_NON_OFFICIAL_SLASH_COMMANDS = [
  "/test",
  "/terminal",
  "/diff",
  "/queue",
  "/steer",
  "/resume",
  "/hotkey-new",
  "/cloud",
  "/cloud-environment",
  "/speed",
] as const;

/**
 * Base Official `26.1120.6357.0` Slash Command Registry.
 * Sorted in exact Official `26.1120` title order (`MCP` → `使用情况和计费` → `初始化` → ...).
 */
const RAW_OFFICIAL_SLASH_COMMANDS: SlashCommand[] = [
  {
    id: "plan-mode",
    command: "/plan",
    title: "计划模式",
    description: "开启计划模式",
    kind: "action",
    action: "toggle_plan",
    aliases: ["/plan-mode", "plan", "plan-mode", "计划"],
    icon: "lightbulb",
    requiresEmptyComposer: false,
  },
  {
    id: "review-mode",
    command: "/review",
    title: "代码审查",
    description: "使用子智能体审查你的更改",
    kind: "action",
    action: "start_code_review",
    aliases: ["/review-mode", "review", "code review", "审查"],
    icon: "review",
    requiresEmptyComposer: true,
    hasSubmenu: true,
    submenuId: "review",
  },
  {
    id: "compact",
    command: "/compact",
    title: "压缩",
    description: "压缩此聊天的上下文",
    kind: "action",
    action: "compact_thread",
    aliases: ["compact", "压缩上下文"],
    icon: "compact",
    requiresEmptyComposer: true,
  },
  {
    id: "init",
    command: "/init",
    title: "初始化",
    description: "创建包含 Codex 指令的 AGENTS.md 文件",
    kind: "action",
    action: "init_agents_md",
    aliases: ["init", "agents", "agents.md", "初始化"],
    icon: "init",
    requiresEmptyComposer: true,
  },
  {
    id: "new",
    command: "/new",
    title: "新聊天",
    description: "在同一工作空间中开启空白聊天",
    kind: "action",
    action: "new_chat",
    aliases: ["new", "new chat", "新建"],
    icon: "new-chat",
    requiresEmptyComposer: true,
  },
  {
    id: "fork",
    command: "/fork",
    title: "创建聊天分支",
    description: "在当前工作空间或新工作树中基于此聊天创建分支",
    kind: "action",
    action: "fork_thread",
    aliases: ["fork", "branch", "分支"],
    icon: "fork",
    requiresEmptyComposer: true,
    hasSubmenu: true,
    submenuId: "fork",
  },
  {
    id: "status",
    command: "/status",
    title: "状态",
    description: "显示聊天 ID、上下文用量和速率限制",
    kind: "action",
    action: "show_status",
    aliases: ["status", "rate limit", "状态"],
    icon: "status",
    requiresEmptyComposer: false,
  },
  {
    id: "mcp",
    command: "/mcp",
    title: "MCP",
    description: "显示 MCP 服务器状态",
    kind: "action",
    action: "open_mcp_status",
    aliases: ["mcp", "servers"],
    icon: "mcp",
    requiresEmptyComposer: false,
    hasSubmenu: true,
    submenuId: "mcp",
  },
  {
    id: "model",
    command: "/model",
    title: "模型",
    description: "",
    kind: "action",
    action: "open_model_picker",
    aliases: ["model", "模型"],
    icon: "model",
    requiresEmptyComposer: false,
    hasSubmenu: true,
    submenuId: "model",
  },
  {
    id: "reasoning",
    command: "/reasoning",
    title: "推理",
    description: "轻度",
    kind: "action",
    action: "open_reasoning_picker",
    aliases: ["reasoning", "effort", "thinking", "推理强度"],
    icon: "reasoning",
    requiresEmptyComposer: false,
    hasSubmenu: true,
    submenuId: "reasoning",
  },
  {
    id: "fast",
    command: "/fast",
    title: "快速",
    description: "1.5 倍速，增加使用量",
    kind: "action",
    action: "toggle_fast",
    aliases: ["/ultrafast", "fast", "ultrafast", "speed", "快速", "极速"],
    icon: "fast",
    requiresEmptyComposer: false,
  },
  {
    id: "persistent",
    command: "/persistent",
    title: "持久模式",
    description: "持续处理长时间运行的任务",
    kind: "action",
    action: "enable_persistent_mode",
    aliases: ["persistent", "persistent mode", "持久", "持续", "持久模式"],
    icon: "persistent",
    requiresEmptyComposer: false,
  },
  {
    id: "goal",
    command: "/goal",
    title: "目标",
    description: "使用持久模式或目标跟踪持续推进长时间任务",
    kind: "action",
    action: "open_goal_dialog",
    aliases: ["goal", "目标"],
    icon: "goal",
    requiresEmptyComposer: false,
  },
  {
    id: "project",
    command: "/project",
    title: "在项目中使用 Work",
    description: "为新聊天选择项目",
    kind: "action",
    action: "open_project_picker",
    aliases: ["project", "work", "workspace", "项目"],
    icon: "folder",
    requiresEmptyComposer: false,
    hasSubmenu: true,
    submenuId: "project",
  },
  {
    id: "chat",
    command: "/chat",
    title: "聊天",
    description: "不要在项目中工作",
    kind: "action",
    action: "new_standalone_chat",
    aliases: ["chat", "projectless", "无项目"],
    icon: "chat",
    requiresEmptyComposer: false,
  },
  {
    id: "side",
    command: "/side",
    title: "侧边",
    description: "发起侧边聊天",
    kind: "action",
    action: "open_side_chat",
    aliases: ["side", "side chat", "侧边聊天"],
    icon: "side",
    requiresEmptyComposer: false,
  },
  {
    id: "usage",
    command: "/usage",
    title: "使用情况和计费",
    description: "打开用量和账单设置",
    kind: "action",
    action: "open_usage_settings",
    aliases: ["usage", "billing", "用量", "账单"],
    icon: "usage",
    requiresEmptyComposer: false,
  },
  {
    id: "memories",
    command: "/memories",
    title: "记忆",
    description: "",
    kind: "action",
    action: "open_memories",
    aliases: ["memories", "memory", "记忆"],
    icon: "memories",
    requiresEmptyComposer: false,
  },
  {
    id: "autoreview",
    command: "/autoreview",
    title: "批准",
    description: "批准最近一次自动审查驳回",
    kind: "action",
    action: "approve_recent_denial",
    aliases: ["/approve", "approve", "autoreview", "guardian", "自动审查"],
    icon: "shield-check",
    requiresEmptyComposer: false,
    hasSubmenu: true,
    submenuId: "autoreview",
  },
  {
    id: "pet",
    command: "/pet",
    title: "智能伙伴",
    description: "唤醒或收起桌面智能伙伴",
    kind: "action",
    action: "toggle_pet",
    aliases: ["pet", "companion", "桌面智能伙伴"],
    icon: "pet",
    requiresEmptyComposer: false,
  },
  {
    id: "share",
    command: "/share",
    title: "分享聊天",
    description: "创建此聊天快照的链接",
    kind: "action",
    action: "share_thread",
    aliases: ["share", "snapshot", "分享"],
    icon: "share",
    requiresEmptyComposer: true,
  },
  {
    id: "pin",
    command: "/pin",
    title: "置顶聊天",
    description: "将此聊天保留在侧边栏",
    kind: "action",
    action: "toggle_thread_pin",
    aliases: ["/star", "star", "pin", "置顶"],
    icon: "pin",
    requiresEmptyComposer: true,
  },
  {
    id: "archive",
    command: "/archive",
    title: "归档",
    description: "归档当前聊天",
    kind: "action",
    action: "archive_thread",
    aliases: ["archive", "归档"],
    icon: "archive",
    requiresEmptyComposer: true,
  },
  {
    id: "rename",
    command: "/rename",
    title: "重命名",
    description: "重命名当前聊天",
    kind: "action",
    action: "rename_thread",
    aliases: ["rename", "重命名"],
    icon: "rename",
    requiresEmptyComposer: true,
  },
  {
    id: "delete",
    command: "/delete",
    title: "永久删除聊天",
    description: "确认删除此聊天及其关联的聊天",
    kind: "action",
    action: "delete_thread",
    aliases: ["delete", "remove", "永久删除"],
    icon: "trash",
    requiresEmptyComposer: true,
  },
  {
    id: "local",
    command: "/local",
    title: "本地模式",
    description: "在本地运行此聊天",
    kind: "action",
    action: "switch_mode_local",
    aliases: ["local", "本地"],
    icon: "laptop",
    requiresEmptyComposer: false,
  },
  {
    id: "worktree",
    command: "/worktree",
    title: "工作树",
    description: "在新的工作树中运行此聊天",
    kind: "action",
    action: "toggle_worktree",
    aliases: ["/worktree-prompt", "worktree", "工作树"],
    icon: "worktree",
    requiresEmptyComposer: false,
  },
  {
    id: "ide-context",
    command: "/ide",
    title: "IDE 上下文",
    description: "包含当前选择、打开的文件以及其他来自你的 IDE 的上下文",
    kind: "action",
    action: "toggle_ide_context",
    aliases: ["/ide-context", "ide", "ide-context"],
    icon: "ide",
    requiresEmptyComposer: false,
  },
  {
    id: "sketch",
    command: "/sketch",
    title: "绘图",
    description: "绘制草图",
    kind: "action",
    action: "open_sketch",
    aliases: ["sketch", "draw", "drawing", "绘图", "草图"],
    icon: "sketch",
    requiresEmptyComposer: false,
    disabled: true,
    disabledReason: "当前桌面版暂未支持内置绘图画板",
  },
  {
    id: "feedback",
    command: "/feedback",
    title: "反馈",
    description: "发送有关此聊天的反馈",
    kind: "action",
    action: "open_feedback",
    aliases: ["feedback", "反馈"],
    icon: "feedback",
    requiresEmptyComposer: false,
    disabled: false,
  },
];

/**
 * Match Official `26.1120` `zh-CN` popover sort order (`08` / `12` verified):
 * ASCII titles sorted case-insensitively first, followed by CJK titles in exact UTF-16 order
 * (`MCP` → `使用情况和计费` → `初始化` → `反馈` → `在项目中使用 Work` → `快速` → `推理` → `智能伙伴` → `模型` → `状态` → `目标` → `绘图` → `计划模式`).
 */
export function compareSlashCommandTitles(a: SlashCommand, b: SlashCommand): number {
  const aKey = a.title.toLowerCase();
  const bKey = b.title.toLowerCase();
  if (aKey < bKey) return -1;
  if (aKey > bKey) return 1;
  if (a.title < b.title) return -1;
  if (a.title > b.title) return 1;
  return a.id.localeCompare(b.id);
}

export const SLASH_COMMANDS: SlashCommand[] = [...RAW_OFFICIAL_SLASH_COMMANDS].sort(
  compareSlashCommandTitles
);

export function createCustomPromptSlashCommand(prompt: CustomPromptItem): SlashCommand {
  const hint = prompt.argumentHint?.trim();
  const insertText = hint ? `/prompts:${prompt.id} ${hint}` : `/prompts:${prompt.id}`;
  return {
    id: `custom-prompt:${prompt.id}`,
    command: `/prompts:${prompt.id}`,
    title: `prompts:${prompt.id}`,
    description: prompt.description?.trim() ?? "",
    kind: "insert",
    insertText,
    aliases: [`prompts:${prompt.id}`, prompt.id],
    icon: "prompt",
    requiresEmptyComposer: true,
  };
}

/**
 * Official 26.1120 `/side` availability reason resolver (`993845` / `779071`).
 * Returns `null` when `/side` can open a side chat in the current context.
 */
export function getSideSlashUnavailableReason(ctx?: SlashCommandContext): string | null {
  if (!ctx) return null;
  const isSideChat = Boolean(ctx.isSideChat || ctx.placement === "side");
  if (isSideChat) {
    return "侧边聊天中无法使用 /side。请先返回主聊天";
  }
  const isThread = Boolean(ctx.hasActiveThread ?? ctx.variant === "thread");
  if (!isThread || ctx.hasMaterializedTurns === false) {
    return "/side 在当前聊天开始前不可用";
  }
  const isLocal = !ctx.cloudActive && !ctx.chatgptMode;
  if (!isLocal || ctx.isArchivedThread) {
    return "此处无法使用侧边聊天";
  }
  return null;
}

/**
 * Evaluate Official `26.1120` context gating & dynamic titles/descriptions/disabled states.
 * When `ctx` is omitted, returns the full sorted static registry (backward compatible).
 */
export function getContextualSlashCommands(ctx?: SlashCommandContext): SlashCommand[] {
  if (!ctx) return SLASH_COMMANDS;

  const isThread = Boolean(ctx.hasActiveThread ?? ctx.variant === "thread");
  const isHome = !isThread;
  const isLocal = !ctx.cloudActive && !ctx.chatgptMode;
  const composerEmpty =
    ctx.composerEmpty !== undefined
      ? ctx.composerEmpty
      : ctx.composerText !== undefined
        ? isComposerEmptyForSlash(ctx.composerText, Boolean(ctx.hasAttachments))
        : true;
  const hasProject = Boolean(ctx.hasProject);
  const hasGitRepo = Boolean(ctx.hasGitRepo ?? ctx.isGitRepo);
  const isStreaming = Boolean(ctx.isStreaming);
  const isSideChat = Boolean(ctx.isSideChat || ctx.placement === "side");
  const sideChatPersistent = Boolean(ctx.sideChatPersistent);

  const resolved: SlashCommand[] = [];

  for (const base of SLASH_COMMANDS) {
    if (base.requiresEmptyComposer && !composerEmpty) continue;

    let visible = true;
    let cmd: SlashCommand = { ...base };

    switch (base.id) {
      case "plan-mode": {
        visible = isLocal;
        cmd.description = ctx.planMode ? "关闭计划模式" : "开启计划模式";
        break;
      }
      case "review-mode": {
        visible = isLocal && hasGitRepo && !isSideChat;
        break;
      }
      case "compact": {
        visible = isThread && isLocal;
        if (typeof ctx.contextUsagePercent === "number" && Number.isFinite(ctx.contextUsagePercent)) {
          const rounded = Math.max(0, Math.min(100, Math.round(ctx.contextUsagePercent)));
          cmd.description = `压缩此聊天的上下文（已使用 ${rounded}%）`;
        }
        break;
      }
      case "init": {
        visible = isLocal && hasProject;
        break;
      }
      case "new": {
        visible = isThread && !isStreaming;
        break;
      }
      case "fork": {
        visible = isThread && !ctx.cloudActive;
        if (!hasProject) {
          cmd.description = "基于此聊天创建分支";
          cmd.hasSubmenu = false;
          cmd.submenuId = undefined;
        } else if (ctx.isWorktreeThread) {
          cmd.description = "在同一工作树或新工作树中基于此聊天创建分支";
          cmd.hasSubmenu = hasGitRepo;
          cmd.submenuId = hasGitRepo ? "fork" : undefined;
        } else {
          cmd.description = "在当前工作空间或新工作树中基于此聊天创建分支";
          cmd.hasSubmenu = hasGitRepo;
          cmd.submenuId = hasGitRepo ? "fork" : undefined;
        }
        break;
      }
      case "status": {
        visible = !ctx.cloudActive;
        break;
      }
      case "mcp": {
        visible = !ctx.chatgptMode;
        break;
      }
      case "model": {
        visible = ctx.modelsAvailable !== false;
        break;
      }
      case "reasoning": {
        const effortCount = ctx.supportedReasoningEfforts?.length;
        visible = effortCount === undefined ? true : effortCount >= 2;
        cmd.description = formatReasoningEffortZh(ctx.reasoningEffort) || "轻度";
        break;
      }
      case "fast": {
        visible = ctx.serviceTierAvailable !== false;
        const isUltra = ctx.serviceTierId === "ultrafast";
        const tierLabel = ctx.serviceTierLabel || (isUltra ? "极速" : "快速");
        cmd.command = isUltra ? "/ultrafast" : "/fast";
        cmd.title = tierLabel;
        cmd.description = ctx.fastMode
          ? `关闭 ${tierLabel} 并返回标准速度`
          : "1.5 倍速，增加使用量";
        if (ctx.serviceTierDisabledReason) {
          cmd.disabled = true;
          cmd.disabledReason = ctx.serviceTierDisabledReason;
        }
        break;
      }
      case "persistent": {
        const persistentAllowed =
          !ctx.enabledReasoningEfforts || ctx.enabledReasoningEfforts.includes("persistent");
        const currentSupportsPersistent = Boolean(
          ctx.supportedReasoningEfforts?.some((entry) =>
            (typeof entry === "string" ? entry : entry.reasoningEffort) === "persistent"
          )
        );
        const persistentModels = ctx.persistentModels ?? [];
        visible = isLocal && !isSideChat;
        if (!persistentAllowed) {
          cmd.disabled = true;
          cmd.disabledReason = "请在“常规”设置中开启持久模式";
        } else if (currentSupportsPersistent) {
          cmd.description =
            ctx.reasoningEffort === "persistent"
              ? "已处于持久模式 · 持续处理长时间运行的任务"
              : "持续处理长时间运行的任务";
          cmd.hasSubmenu = false;
          cmd.submenuId = undefined;
        } else if (persistentModels.length > 0) {
          cmd.description = "选择支持持久模式的模型";
          cmd.hasSubmenu = true;
          cmd.submenuId = "persistent";
        } else {
          cmd.disabled = true;
          cmd.disabledReason = "当前账号或模型目录暂未提供支持持久模式的模型";
        }
        break;
      }
      case "goal": {
        visible = isLocal && !isSideChat;
        break;
      }
      case "project": {
        visible = !ctx.cloudActive && isHome;
        break;
      }
      case "chat": {
        visible = !ctx.cloudActive && isHome && hasProject;
        break;
      }
      case "side": {
        if (isSideChat || !isThread) {
          visible = false;
          cmd.disabled = true;
          cmd.disabledReason = isSideChat
            ? "侧边聊天中无法使用 /side。请先返回主聊天"
            : "/side 在当前聊天开始前不可用";
        } else if (ctx.hasMaterializedTurns === false) {
          visible = true;
          cmd.disabled = true;
          cmd.disabledReason = "/side 在当前聊天开始前不可用";
        } else if (!isLocal || ctx.isArchivedThread) {
          visible = true;
          cmd.disabled = true;
          cmd.disabledReason = "此处无法使用侧边聊天";
        } else {
          visible = true;
        }
        break;
      }
      case "usage": {
        visible = ctx.usageAvailable !== false;
        break;
      }
      case "memories": {
        visible = !ctx.cloudActive && ctx.memoriesEnabled !== false;
        cmd.description = "";
        break;
      }
      case "autoreview": {
        const denialCount =
          ctx.autoReviewDenials?.length ?? ctx.guardianDenialCount ?? 0;
        visible =
          (ctx.permissionMode === undefined || ctx.permissionMode === "auto") &&
          denialCount > 0;
        break;
      }
      case "pet": {
        visible = true;
        break;
      }
      case "share": {
        visible = isThread && ctx.shareAvailable === true;
        break;
      }
      case "pin": {
        visible = isThread && !isSideChat;
        break;
      }
      case "archive":
      case "delete": {
        visible = isThread && (!isSideChat || sideChatPersistent);
        break;
      }
      case "rename": {
        visible = isThread;
        break;
      }
      case "local": {
        visible = isHome && isLocal && Boolean(ctx.useWorktree);
        break;
      }
      case "worktree": {
        visible = isHome && isLocal && hasGitRepo;
        if (ctx.repoName && ctx.repoName.trim()) {
          cmd.title = `新的 ${ctx.repoName.trim()} 工作树`;
        }
        cmd.description = ctx.useWorktree
          ? "关闭工作树模式"
          : "在新的工作树中运行此聊天";
        break;
      }
      case "ide-context": {
        visible = ctx.ideBridgeConnected === true;
        cmd.description = ctx.ideContextEnabled
          ? "关闭 IDE 上下文"
          : "包含当前选择、打开的文件以及其他来自你的 IDE 的上下文";
        break;
      }
      case "sketch": {
        visible = !ctx.chatgptMode;
        if (ctx.sketchSupported === true) {
          cmd.disabled = false;
          cmd.disabledReason = undefined;
        } else {
          cmd.disabled = true;
          cmd.disabledReason = "当前桌面版暂未支持内置绘图画板";
        }
        break;
      }
      case "feedback": {
        visible = true;
        if (ctx.feedbackSupported === false) {
          cmd.disabled = true;
          cmd.disabledReason = "当前运行环境暂不支持反馈提交";
        } else {
          cmd.disabled = false;
          cmd.disabledReason = undefined;
        }
        break;
      }
      default:
        visible = true;
    }

    if (visible) resolved.push(cmd);
  }

  // Dynamic `~/.codex/prompts/*.md` custom prompts (`993845#sE` / `sL`).
  if (composerEmpty && ctx.customPrompts && ctx.customPrompts.length > 0) {
    for (const prompt of ctx.customPrompts) {
      if (!prompt.id || !prompt.id.trim()) continue;
      resolved.push(createCustomPromptSlashCommand(prompt));
    }
  }

  return resolved.sort(compareSlashCommandTitles);
}

export const getVisibleSlashCommands = getContextualSlashCommands;

/**
 * Detect when a user types `/skill`, `/skills`, or `/技能` in the `/` slash menu
 * so the empty-state UI can offer a non-fake hint & one-click switch to `$` skills picker
 * without inventing a non-official slash command.
 */
export function isSkillIntentSlashQuery(query: string | null | undefined): boolean {
  const normalized = (query ?? "").trim().toLowerCase().replace(/^\/+/, "");
  if (!normalized) return false;
  return (
    normalized === "skill" ||
    normalized === "skills" ||
    normalized === "技能" ||
    normalized.startsWith("skill") ||
    normalized.startsWith("技能")
  );
}

/**
 * Search Official slash commands by English command ID (`/compact`, `plan`, `/star`, `prompts:foo`)
 * OR localized `zh-CN` title & description.
 */
export function findSlashCommands(
  query: string,
  ctx?: SlashCommandContext
): SlashCommand[] {
  const candidates = getContextualSlashCommands(ctx);
  const normalized = (query ?? "").trim().toLowerCase().replace(/^\/+/, "");
  if (!normalized) return candidates;

  return candidates.filter((cmd) => {
    const effectiveQuery =
      cmd.id === "goal" ? normalizeGoalSlashSearchQuery(normalized) : normalized;
    const command = cmd.command.toLowerCase().replace(/^\/+/, "");
    const aliases = cmd.aliases ?? [];
    return (
      command.includes(effectiveQuery) ||
      cmd.id.toLowerCase().includes(effectiveQuery) ||
      cmd.title.toLowerCase().includes(effectiveQuery) ||
      cmd.description.toLowerCase().includes(effectiveQuery) ||
      aliases.some((alias) =>
        alias.toLowerCase().replace(/^\/+/, "").includes(effectiveQuery)
      )
    );
  });
}
