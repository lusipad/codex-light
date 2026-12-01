import {
  buildCollaborationModePayload,
  type ComposerCollaborationModePayload,
} from "./composerInputSerialization";
import {
  OFFICIAL_INIT_AGENTS_MD_PROMPT,
  type AutoReviewDenialItem,
  type CustomPromptItem,
} from "./slashCommands";

/**
 * Pure RPC & host-action coordinator for Official 26.1120 `/` Slash Commands.
 * Keeps `App.tsx` integration thin and lets all 28 command flows be verified directly.
 */

export type AppServerRpcCaller = <T = any>(
  method: string,
  params?: Record<string, unknown>
) => Promise<T>;

export interface McpServerStatusEntry {
  name: string;
  enabled: boolean;
  authStatus: string;
  authLabel: string;
  statusLabel: string;
  runtimeStatus?: string | null;
  toolsCount?: number;
  toolsError?: string | null;
}

export interface SlashControllerContext {
  threadId: string | null;
  workspaceRoot: string | null;
  hasGitRepo: boolean;
  isStreaming: boolean;
  isSideChat?: boolean;
  placement?: "main" | "side";
  sideChatPersistent?: boolean;
  isArchivedThread?: boolean;
  hasMaterializedTurns?: boolean;
  cloudActive?: boolean;
  chatgptMode?: boolean;
  planMode: boolean;
  fastMode?: boolean;
  useWorktree?: boolean;
  selectedModelId?: string | null;
  reasoningEffort?: string | null;
  shareAvailable?: boolean;
  ideBridgeConnected?: boolean;
  sketchSupported?: boolean;
  feedbackSupported?: boolean;
  defaultBranch?: string | null;
}

export interface SlashControllerDeps {
  callAppServer: AppServerRpcCaller;
  showToast: (message: string, kind?: "info" | "success" | "error") => void;
  fileExists?: (path: string) => Promise<boolean>;
  submitPrompt?: (prompt: string) => Promise<void> | void;
  startCodeReview?: (request: {
    kind: "uncommitted" | "branch" | "commit" | "custom";
    branch?: string;
    sha?: string;
    instructions?: string;
  }) => Promise<void> | void;
  togglePlanMode?: (nextPlanMode: boolean) => Promise<void> | void;
  toggleFastMode?: () => Promise<void> | void;
  setUseWorktree?: (useWorktree: boolean) => Promise<void> | void;
  selectModel?: (modelId: string, useDefault?: boolean) => Promise<void> | void;
  selectReasoningEffort?: (effort: string) => Promise<void> | void;
  selectWorkspace?: (path: string | null) => Promise<void> | void;
  startNewThread?: (options?: { standalone?: boolean }) => Promise<void> | void;
  forkThread?: (mode: "local" | "worktree") => Promise<void> | void;
  openStatusDialog?: () => void;
  openMemoriesDialog?: () => void;
  openGoalDialog?: () => void;
  openFeedbackDialog?: () => void;
  openSideChat?: (initialPrompt?: string) => void;
  openUsageSettings?: () => void;
  togglePet?: () => void;
  openShareDialog?: () => void;
  toggleThreadPin?: () => Promise<void> | void;
  archiveThread?: () => Promise<void> | void;
  openRenameDialog?: () => void;
  confirmDeleteThread?: (threadId: string) => Promise<boolean> | boolean;
  deleteThread?: (threadId: string) => Promise<void> | void;
  toggleIdeContext?: () => void;
  insertComposerText?: (text: string) => void;
  onDenialApproved?: (denialId: string) => void;
}

export interface SlashExecutionPayload {
  target?: "uncommitted" | "baseBranch";
  baseBranch?: string;
  forkMode?: "local" | "worktree";
  modelId?: string;
  useDefaultModel?: boolean;
  reasoningEffort?: string;
  workspacePath?: string | null;
  denial?: AutoReviewDenialItem;
  confirmed?: boolean;
  insertText?: string;
  prompt?: string;
}

export interface SlashExecutionResult {
  handled: boolean;
  ok: boolean;
  disabled?: boolean;
  reason?: string;
  rpcMethod?: string;
  rpcParams?: Record<string, unknown>;
}

function joinPathForFileCheck(root: string, fileName: string): string {
  const sep = root.includes("\\") && !root.includes("/") ? "\\" : "/";
  return `${root.replace(/[\\/]+$/, "")}${sep}${fileName}`;
}

export function formatMcpAuthStatusZh(authStatus?: string | null): string {
  switch (authStatus) {
    case "oAuth":
    case "oauth":
      return "已通过身份验证 (OAuth)";
    case "bearerToken":
    case "token":
    case "apiKey":
      return "已通过身份验证（API 密钥）";
    case "notLoggedIn":
    case "loggedOut":
      return "未经身份验证";
    case "unknown":
    case "unsupported":
    case undefined:
    case null:
    default:
      return "不支持身份验证";
  }
}

/**
 * Extract `mcp_servers` enabled/disabled flags from a `config/read` response matching Official `993845#dH`.
 */
export function extractMcpServerEnabledMapFromConfig(
  configReadResult: unknown
): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  if (!configReadResult || typeof configReadResult !== "object") return map;
  const root = configReadResult as Record<string, unknown>;
  const configObj =
    (root.config && typeof root.config === "object"
      ? (root.config as Record<string, unknown>)
      : root) ?? {};
  const servers =
    (configObj.mcp_servers && typeof configObj.mcp_servers === "object"
      ? (configObj.mcp_servers as Record<string, unknown>)
      : configObj.mcpServers && typeof configObj.mcpServers === "object"
        ? (configObj.mcpServers as Record<string, unknown>)
        : null);
  if (!servers) return map;

  for (const [key, rawEntry] of Object.entries(servers)) {
    if (!rawEntry || typeof rawEntry !== "object") continue;
    const entry = rawEntry as Record<string, unknown>;
    const enabled = entry.enabled !== false;
    map[key] = enabled;
    if (typeof entry.name === "string" && entry.name.trim()) {
      map[entry.name.trim()] = enabled;
    }
  }
  return map;
}

/**
 * Fetch and normalize `mcpServerStatus/list` for the `/mcp` inline submenu
 * matching Official `993845#dF`/`dH` (merges `config/read` `mcp_servers` enabled flags).
 */
export async function fetchMcpServerStatusList(
  callAppServer: AppServerRpcCaller,
  configuredEnabledMap?: Readonly<Record<string, boolean>>,
  options?: { mergeConfigRead?: boolean; cwd?: string | null }
): Promise<McpServerStatusEntry[]> {
  let resolvedEnabledMap: Readonly<Record<string, boolean>> | undefined =
    configuredEnabledMap;

  if (!resolvedEnabledMap && options?.mergeConfigRead !== false) {
    try {
      const configRes = await callAppServer(
        "config/read",
        options?.cwd ? { cwd: options.cwd, includeLayers: false } : { includeLayers: false }
      );
      const extracted = extractMcpServerEnabledMapFromConfig(configRes);
      if (Object.keys(extracted).length > 0) {
        resolvedEnabledMap = extracted;
      }
    } catch {
      // Best-effort config merge: fall back to runtimeStatus if config/read is unavailable.
    }
  }

  const rows: Array<{
    name: string;
    authStatus?: string;
    runtimeStatus?: string | null;
    toolsError?: string | null;
    tools?: Record<string, unknown>;
  }> = [];
  let cursor: string | null = null;
  const seenCursors = new Set<string>();

  do {
    const page: {
      data?: typeof rows;
      nextCursor?: string | null;
    } = await callAppServer("mcpServerStatus/list", {
      cursor,
      limit: 100,
      detail: "toolsAndAuthOnly",
    });
    if (!Array.isArray(page?.data)) {
      throw new Error("无法加载 MCP 状态");
    }
    rows.push(...page.data);
    cursor = page.nextCursor ?? null;
    if (cursor !== null) {
      if (typeof cursor !== "string" || seenCursors.has(cursor)) break;
      seenCursors.add(cursor);
    }
  } while (cursor !== null);

  return rows
    .map((row) => {
      const enabled = resolvedEnabledMap?.[row.name] ?? row.runtimeStatus !== "disabled";
      const statusLabel = enabled ? "已启用" : "已禁用";
      const authLabel = formatMcpAuthStatusZh(row.authStatus);
      return {
        name: row.name,
        enabled,
        authStatus: row.authStatus ?? "unsupported",
        authLabel,
        statusLabel,
        runtimeStatus: row.runtimeStatus ?? null,
        toolsCount: row.tools ? Object.keys(row.tools).length : undefined,
        toolsError: row.toolsError ?? null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Update per-thread memory generation mode via Official `thread/memoryMode/set` RPC.
 */
export async function setThreadMemoryMode(
  callAppServer: AppServerRpcCaller,
  threadId: string,
  enabled: boolean
): Promise<{ threadId: string; mode: "enabled" | "disabled" }> {
  const params = {
    threadId,
    mode: (enabled ? "enabled" : "disabled") as "enabled" | "disabled",
  };
  await callAppServer("thread/memoryMode/set", params);
  return params;
}

/**
 * Approve a recent Guardian auto-review denial via Official `thread/approveGuardianDeniedAction` RPC.
 */
export async function approveGuardianDenial(
  callAppServer: AppServerRpcCaller,
  threadId: string,
  denial: AutoReviewDenialItem
): Promise<{ threadId: string; event: unknown }> {
  const params = { threadId, event: denial.event };
  await callAppServer("thread/approveGuardianDeniedAction", params);
  return params;
}

/**
 * Parse a `~/.codex/prompts/<id>.md` file with optional YAML frontmatter
 * (`description`, `argument-hint` / `argumentHint`) matching Official `993845#sE`/`sL`.
 */
export function parseCustomPromptMarkdown(
  fileName: string,
  content: string,
  filePath?: string
): CustomPromptItem | null {
  const cleanName = fileName.split(/[\\/]/).pop() ?? "";
  if (!cleanName.toLowerCase().endsWith(".md")) return null;
  const id = cleanName.slice(0, -3).trim();
  if (!id) return null;

  let description: string | null = null;
  let argumentHint: string | null = null;

  const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (fmMatch) {
    const lines = fmMatch[1].split(/\r?\n/);
    for (const line of lines) {
      const colonIdx = line.indexOf(":");
      if (colonIdx <= 0) continue;
      const key = line.slice(0, colonIdx).trim().toLowerCase();
      const rawVal = line
        .slice(colonIdx + 1)
        .trim()
        .replace(/^["']|["']$/g, "");
      if (!rawVal) continue;
      if (key === "description") description = rawVal;
      else if (key === "argument-hint" || key === "argumenthint") argumentHint = rawVal;
    }
  }

  return { id, description, argumentHint, path: filePath };
}

/**
 * Strip optional YAML frontmatter from a custom prompt markdown file and return the prompt body.
 */
export function extractCustomPromptBody(content: string): string {
  const stripped = content.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n)?/, "");
  return stripped.trim();
}

/**
 * Parse a `~/.codex/prompts/<id>.md` file including its body content.
 */
export function parseCustomPromptFile(
  fileName: string,
  content: string,
  filePath?: string
): CustomPromptItem | null {
  const base = parseCustomPromptMarkdown(fileName, content, filePath);
  if (!base) return null;
  return {
    ...base,
    content: extractCustomPromptBody(content),
  };
}

/**
 * Official `993845#ht` (`/prompts:<id> [args]`) expander:
 * expands a `/prompts:<id>` invocation into `<prompt.content>\n<args>` (or `<prompt.content>`).
 */
export function expandCustomPromptInvocation(
  text: string,
  customPrompts: readonly CustomPromptItem[] = []
): {
  matched: boolean;
  prompt?: CustomPromptItem;
  args: string;
  expandedText: string;
} {
  const trimmed = (text ?? "").trim();
  if (!trimmed.startsWith("/prompts:")) {
    return { matched: false, args: "", expandedText: text };
  }
  const match = /^\/prompts:([^\s]+)(?:\s+([\s\S]*))?$/.exec(trimmed);
  if (!match) {
    return { matched: false, args: "", expandedText: text };
  }
  const promptId = match[1];
  const args = (match[2] ?? "").trim();
  const prompt = customPrompts.find((entry) => entry.id === promptId);
  if (!prompt) {
    return { matched: false, args, expandedText: text };
  }
  const body = (prompt.content ?? "").trim();
  const expandedText = args
    ? `${body}\n${args}`.trim()
    : body || text;
  return {
    matched: true,
    prompt,
    args,
    expandedText,
  };
}

export type InlineSlashSubmitIntent =
  | { kind: "rename"; title: string }
  | { kind: "goal"; objective: string }
  | { kind: "side"; prompt: string }
  | {
      kind: "custom-prompt";
      promptId: string;
      args: string;
      expandedText: string;
      prompt: CustomPromptItem;
    }
  | { kind: "compact" };

/**
 * Official `993845` + `779071#WXM8` inline slash submit interceptor.
 * Evaluated in exact Official precedence order:
 * 1. `/rename [title]` (`WXM8`: `/^\/rename(?:\s+([\s\S]+))?$/`)
 * 2. `/goal [objective]` (supports `/goooal` extension regex)
 * 3. `/side [prompt]`
 * 4. `/prompts:<id> [args]` (expands via `ht()`)
 * 5. Bare `/compact`
 */
export function parseInlineSlashSubmit(
  text: string,
  customPrompts: readonly CustomPromptItem[] = []
): InlineSlashSubmitIntent | null {
  const trimmed = (text ?? "").trim();
  if (!trimmed.startsWith("/")) return null;

  const renameMatch = /^\/rename(?:\s+([\s\S]+))?$/i.exec(trimmed);
  if (renameMatch) {
    return { kind: "rename", title: (renameMatch[1] ?? "").trim() };
  }

  const goalMatch = /^\/go+al(?:\s+([\s\S]+))?$/i.exec(trimmed);
  if (goalMatch) {
    return { kind: "goal", objective: (goalMatch[1] ?? "").trim() };
  }

  const sideMatch = /^\/side(?:\s+([\s\S]+))?$/i.exec(trimmed);
  if (sideMatch) {
    return { kind: "side", prompt: (sideMatch[1] ?? "").trim() };
  }

  if (trimmed.startsWith("/prompts:")) {
    const expanded = expandCustomPromptInvocation(trimmed, customPrompts);
    if (expanded.matched && expanded.prompt) {
      return {
        kind: "custom-prompt",
        promptId: expanded.prompt.id,
        args: expanded.args,
        expandedText: expanded.expandedText,
        prompt: expanded.prompt,
      };
    }
    return null;
  }

  if (/^\/compact$/i.test(trimmed)) {
    return { kind: "compact" };
  }

  return null;
}

/**
 * Execute any Official 26.1120 slash command or submenu action with real RPCs & honest capability guards.
 */
export async function executeSlashCommand(
  actionOrId: string,
  ctx: SlashControllerContext,
  deps: SlashControllerDeps,
  payload: SlashExecutionPayload = {}
): Promise<SlashExecutionResult> {
  if (actionOrId.startsWith("custom-prompt:")) {
    const text = payload.insertText ?? `/prompts:${actionOrId.slice("custom-prompt:".length)}`;
    deps.insertComposerText?.(text);
    return { handled: true, ok: true };
  }

  const isSideChat = Boolean(ctx.isSideChat || ctx.placement === "side");
  const sideChatPersistent = Boolean(ctx.sideChatPersistent);

  switch (actionOrId) {
    case "compact":
    case "compact_thread": {
      if (!ctx.threadId) {
        deps.showToast("请先打开一个会话再压缩上下文", "info");
        return { handled: true, ok: false, reason: "no_thread" };
      }
      if (ctx.isStreaming) {
        deps.showToast("聊天期间无法使用 Compact", "error");
        return { handled: true, ok: false, reason: "streaming" };
      }
      const rpcParams = { threadId: ctx.threadId };
      await deps.callAppServer("thread/compact/start", rpcParams);
      return {
        handled: true,
        ok: true,
        rpcMethod: "thread/compact/start",
        rpcParams,
      };
    }

    case "init":
    case "init_agents_md": {
      if (!ctx.workspaceRoot) {
        deps.showToast("请先为聊天选择一个本地项目", "info");
        return { handled: true, ok: false, reason: "no_project" };
      }
      const agentsPath = joinPathForFileCheck(ctx.workspaceRoot, "AGENTS.md");
      const exists = deps.fileExists ? await deps.fileExists(agentsPath) : false;
      if (exists) {
        deps.showToast("此处已存在 AGENTS.md。为避免覆盖，已跳过 /init。", "info");
        return { handled: true, ok: false, reason: "agents_md_exists" };
      }
      if (!deps.submitPrompt) {
        return { handled: true, ok: false, reason: "submit_unavailable" };
      }
      await deps.submitPrompt(OFFICIAL_INIT_AGENTS_MD_PROMPT);
      return { handled: true, ok: true };
    }

    case "review-mode":
    case "start_code_review": {
      if (isSideChat) {
        deps.showToast("侧边聊天中无法启动代码审查", "info");
        return { handled: true, ok: false, disabled: true, reason: "side_chat" };
      }
      if (!ctx.hasGitRepo) {
        deps.showToast("当前项目不是 Git 仓库，无法启动代码审查", "info");
        return { handled: true, ok: false, reason: "no_git_repo" };
      }
      const reviewTarget = payload.target ?? "uncommitted";
      const baseBranch = payload.baseBranch ?? ctx.defaultBranch ?? "main";
      if (deps.startCodeReview) {
        await deps.startCodeReview(
          reviewTarget === "baseBranch"
            ? { kind: "branch", branch: baseBranch }
            : { kind: "uncommitted" }
        );
        return { handled: true, ok: true };
      }
      if (!ctx.threadId) {
        deps.showToast("请先在 Git 项目会话中启动代码审查", "info");
        return { handled: true, ok: false, reason: "no_thread" };
      }
      const rpcParams = {
        threadId: ctx.threadId,
        delivery: "inline",
        target:
          reviewTarget === "baseBranch"
            ? { type: "baseBranch", branch: baseBranch }
            : { type: "uncommittedChanges" },
      };
      await deps.callAppServer("review/start", rpcParams);
      return {
        handled: true,
        ok: true,
        rpcMethod: "review/start",
        rpcParams,
      };
    }

    case "plan-mode":
    case "toggle_plan": {
      const nextPlanMode = !ctx.planMode;
      // B16: Avoid duplicate `thread/settings/update` RPCs when host `togglePlanMode`
      // already handles applying collaborationMode to the active thread.
      if (deps.togglePlanMode) {
        await deps.togglePlanMode(nextPlanMode);
        return { handled: true, ok: true };
      }
      if (ctx.threadId) {
        const collaborationMode: ComposerCollaborationModePayload =
          buildCollaborationModePayload({
            planMode: nextPlanMode,
            model: ctx.selectedModelId ?? null,
            reasoningEffort: ctx.reasoningEffort ?? null,
          });
        const rpcParams = { threadId: ctx.threadId, collaborationMode };
        await deps.callAppServer("thread/settings/update", rpcParams);
        return {
          handled: true,
          ok: true,
          rpcMethod: "thread/settings/update",
          rpcParams,
        };
      }
      return { handled: true, ok: true };
    }

    case "goal":
    case "open_goal_dialog": {
      if (isSideChat) {
        deps.showToast("侧边聊天中无法设置目标", "info");
        return { handled: true, ok: false, disabled: true, reason: "side_chat" };
      }
      if (ctx.planMode) {
        if (deps.togglePlanMode) {
          await deps.togglePlanMode(false);
        } else if (ctx.threadId) {
          await deps.callAppServer("thread/settings/update", {
            threadId: ctx.threadId,
            collaborationMode: buildCollaborationModePayload({
              planMode: false,
              model: ctx.selectedModelId ?? null,
              reasoningEffort: ctx.reasoningEffort ?? null,
            }),
          });
        }
      }
      deps.openGoalDialog?.();
      return { handled: true, ok: true };
    }

    case "status":
    case "show_status": {
      deps.openStatusDialog?.();
      return { handled: true, ok: true };
    }

    case "memories":
    case "open_memories": {
      deps.openMemoriesDialog?.();
      return { handled: true, ok: true };
    }

    case "autoreview":
    case "approve_recent_denial": {
      if (!ctx.threadId || !payload.denial) {
        deps.showToast("当前没有可批准的自动审查驳回记录", "info");
        return { handled: true, ok: false, reason: "no_denial" };
      }
      try {
        const rpcParams = await approveGuardianDenial(
          deps.callAppServer,
          ctx.threadId,
          payload.denial
        );
        deps.onDenialApproved?.(payload.denial.id);
        deps.showToast("已记录批准", "success");
        return {
          handled: true,
          ok: true,
          rpcMethod: "thread/approveGuardianDeniedAction",
          rpcParams,
        };
      } catch {
        deps.showToast("无法记录自动审核批准", "error");
        return { handled: true, ok: false, reason: "rpc_failed" };
      }
    }

    case "delete":
    case "delete_thread": {
      if (isSideChat && !sideChatPersistent) {
        deps.showToast("临时侧边聊天不支持永久删除", "info");
        return { handled: true, ok: false, disabled: true, reason: "ephemeral_side_chat" };
      }
      if (!ctx.threadId) {
        deps.showToast("当前没有可删除的聊天", "info");
        return { handled: true, ok: false, reason: "no_thread" };
      }
      const confirmed =
        payload.confirmed === true
          ? true
          : deps.confirmDeleteThread
            ? await deps.confirmDeleteThread(ctx.threadId)
            : false;
      if (!confirmed) {
        return { handled: true, ok: false, reason: "cancelled" };
      }
      if (deps.deleteThread) {
        await deps.deleteThread(ctx.threadId);
        return { handled: true, ok: true };
      }
      const rpcParams = { threadId: ctx.threadId };
      await deps.callAppServer("thread/delete", rpcParams);
      return {
        handled: true,
        ok: true,
        rpcMethod: "thread/delete",
        rpcParams,
      };
    }

    case "fork":
    case "fork_thread": {
      if (!ctx.threadId) {
        deps.showToast("请先打开一个聊天再创建分支", "info");
        return { handled: true, ok: false, reason: "no_thread" };
      }
      const forkMode = payload.forkMode ?? "local";
      if (deps.forkThread) {
        await deps.forkThread(forkMode);
        return { handled: true, ok: true };
      }
      const rpcParams = { threadId: ctx.threadId };
      await deps.callAppServer("thread/fork", rpcParams);
      return {
        handled: true,
        ok: true,
        rpcMethod: "thread/fork",
        rpcParams,
      };
    }

    case "select_model": {
      if (payload.modelId !== undefined) {
        await deps.selectModel?.(payload.modelId, Boolean(payload.useDefaultModel));
      }
      return { handled: true, ok: true };
    }

    case "select_reasoning": {
      if (payload.reasoningEffort) {
        await deps.selectReasoningEffort?.(payload.reasoningEffort);
      }
      return { handled: true, ok: true };
    }

    case "select_project": {
      await deps.selectWorkspace?.(payload.workspacePath ?? null);
      return { handled: true, ok: true };
    }

    case "chat":
    case "new_standalone_chat": {
      await deps.selectWorkspace?.(null);
      return { handled: true, ok: true };
    }

    case "new":
    case "new_chat": {
      await deps.startNewThread?.({ standalone: false });
      return { handled: true, ok: true };
    }

    case "fast":
    case "toggle_fast": {
      await deps.toggleFastMode?.();
      return { handled: true, ok: true };
    }

    case "side":
    case "open_side_chat": {
      if (isSideChat) {
        deps.showToast("侧边聊天中无法使用 /side。请先返回主聊天", "info");
        return {
          handled: true,
          ok: false,
          disabled: true,
          reason: "侧边聊天中无法使用 /side。请先返回主聊天",
        };
      }
      if (!ctx.threadId || ctx.hasMaterializedTurns === false) {
        deps.showToast("/side 在当前聊天开始前不可用", "info");
        return {
          handled: true,
          ok: false,
          disabled: true,
          reason: "/side 在当前聊天开始前不可用",
        };
      }
      if (ctx.isArchivedThread || ctx.cloudActive || ctx.chatgptMode) {
        deps.showToast("此处无法使用侧边聊天", "info");
        return {
          handled: true,
          ok: false,
          disabled: true,
          reason: "此处无法使用侧边聊天",
        };
      }
      deps.openSideChat?.(payload.prompt);
      return { handled: true, ok: true };
    }

    case "usage":
    case "open_usage_settings": {
      deps.openUsageSettings?.();
      return { handled: true, ok: true };
    }

    case "pet":
    case "toggle_pet": {
      deps.togglePet?.();
      return { handled: true, ok: true };
    }

    case "share":
    case "share_thread": {
      if (!ctx.threadId || !ctx.shareAvailable) {
        deps.showToast("当前账号的分享权限尚未确认或不可用。", "info");
        return { handled: true, ok: false, reason: "share_unavailable" };
      }
      deps.openShareDialog?.();
      return { handled: true, ok: true };
    }

    case "pin":
    case "toggle_thread_pin": {
      if (isSideChat) {
        deps.showToast("侧边聊天不支持置顶", "info");
        return { handled: true, ok: false, disabled: true, reason: "side_chat" };
      }
      if (!ctx.threadId) return { handled: true, ok: false, reason: "no_thread" };
      await deps.toggleThreadPin?.();
      return { handled: true, ok: true };
    }

    case "archive":
    case "archive_thread": {
      if (isSideChat && !sideChatPersistent) {
        deps.showToast("临时侧边聊天不支持归档", "info");
        return { handled: true, ok: false, disabled: true, reason: "ephemeral_side_chat" };
      }
      if (!ctx.threadId) return { handled: true, ok: false, reason: "no_thread" };
      await deps.archiveThread?.();
      return { handled: true, ok: true };
    }

    case "rename":
    case "rename_thread": {
      if (!ctx.threadId) return { handled: true, ok: false, reason: "no_thread" };
      deps.openRenameDialog?.();
      return { handled: true, ok: true };
    }

    case "local":
    case "switch_mode_local": {
      await deps.setUseWorktree?.(false);
      return { handled: true, ok: true };
    }

    case "worktree":
    case "toggle_worktree": {
      if (!ctx.hasGitRepo) {
        deps.showToast("当前项目不是 Git 仓库，无法使用工作树模式", "info");
        return { handled: true, ok: false, reason: "no_git_repo" };
      }
      await deps.setUseWorktree?.(!ctx.useWorktree);
      return { handled: true, ok: true };
    }

    case "ide-context":
    case "toggle_ide_context": {
      if (!ctx.ideBridgeConnected) {
        return {
          handled: true,
          ok: false,
          disabled: true,
          reason: "IDE 桥未连接",
        };
      }
      deps.toggleIdeContext?.();
      return { handled: true, ok: true };
    }

    case "sketch":
    case "open_sketch": {
      if (!ctx.sketchSupported) {
        return {
          handled: true,
          ok: false,
          disabled: true,
          reason: "当前桌面版暂未支持内置绘图画板",
        };
      }
      return { handled: true, ok: true };
    }

    case "feedback":
    case "open_feedback": {
      if (ctx.feedbackSupported === false) {
        return {
          handled: true,
          ok: false,
          disabled: true,
          reason: "当前运行环境暂不支持反馈提交",
        };
      }
      deps.openFeedbackDialog?.();
      return { handled: true, ok: true };
    }

    default:
      return { handled: false, ok: false, reason: "unknown_command" };
  }
}
