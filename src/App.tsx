import { usePetPreferences } from "./petPreferences";
import { useVoicePreferences } from "./voicePreferences";
import { mergeHookRoots } from "./hooksSettingsModel";
import { ComposerHookReview } from "./components/ComposerHookReview";
import { HookStatsDialog, HookStatsTrigger } from "./components/HookStatsDialog";
import {
  computeTurnHookStats,
  formatHookPromptItemText,
  getRunningHookLabel,
  hasRunningHooks,
  normalizeHookRunNotification,
  resolveHookSourceDeepLink,
  upsertTurnHookRun,
  type HookRuntimeSourceSelection,
  type TurnHookStats,
} from "./hooksRuntime";
import {
  flattenSkills,
  listApps,
  listInstalledApps,
  listInstalledPlugins,
  listSkills,
} from "./plugins";
import { createEnvironmentWorktree, type WorktreeCreationOptions } from "./worktreeCreation";
import { installWorktreeCleanup } from "./worktreeCleanup";
import { activityCanMarkRead, activityRecentGroups, activityThreadIsRunning, beginActivitySession, clearReadActivityThreads, excludeActivityThreads, mergeActivitySession, restoreActivityThreads, threadHasActivity, threadNeedsAttention, type ActivitySession } from "./threadActivity";
import { useExternalImports } from "./externalImport";
import { useCodeReviewPreferences } from "./reviewPreferences";
import { buildQuickReviewPrompt, parseReviewFindings, type ModelReviewComment } from "./reviewFindings";
import { createReviewResults, type ReviewRun } from "./reviewResults";
import { useGitPreferences } from "./gitPreferences";
import { useWorkspaceOpenTargets } from "./workspaceOpenTargets";
import { loadModelCatalog } from "./modelCatalog";
import {
  buildTemporaryProviderModels,
  buildTemporaryProviderThreadConfig,
  loadModelProviders,
  resolveEffectiveModelProvider,
  setDefaultModelProvider,
  toTemporaryProviderSummary,
  type ModelProviderCatalogSnapshot,
  type TemporaryCustomModelProvider,
} from "./modelProviders";
import { TemporaryProviderDialog } from "./components/TemporaryProviderDialog";
import { useModelSelection } from "./modelSelection";
import { executionThreadConfig, readThreadExecutionPolicy, resolveConfiguredExecutionPolicy, resolvePresetExecutionPolicy, type ExecutionPolicy } from "./executionPolicy";
import { configRead, configRequirementsRead } from "./config";
import { useWorkHomeModelSelection } from "./useWorkHomeModelSelection";
import { useChatgptTextConversation } from "./useChatgptTextConversation";
import { ChatgptConversationPane } from "./components/ChatgptConversationPane";
import { chatgptConversationPath, parseChatgptConversationLocation } from "./chatgptRoutes";
import { readChatgptConversation } from "./chatgptTextClient";
import { decodeChatgptConversationHistory, getChatgptHistoryActivity, type ChatgptConversationHistory } from "./chatgptConversationHistory";
import { readChatgptHistoryModelContext } from "./chatgptHistoryModel";
import { readChatgptConversationAccess, type ChatgptConversationAccess } from "./chatgptConversationAccess";
import { useChatgptConversationList } from "./chatgptConversationList";
import { mergeChatgptSidebarConversations } from "./chatgptSidebarConversations";
import { adaptWorkModelSelection, selectWorkHomeModel, readWorkModelCatalog, type WorkModelSelection, type WorkModelCatalog } from "./workModelCatalog";
import { decideWorkModelPermissions } from "./workModelPermissionDecision";
import { createWorkThreadModelSelectionController, type WorkThreadModelSnapshot } from "./workThreadModelSelection";
import { createNotificationDispatcher, notificationRequestCategory, shouldNotifyTurn, useNotificationPreferences, type NotificationEvent } from "./notificationPreferences";
import { useAppearancePreferences } from "./appearancePreferences";
import { notificationApprovalActions, notificationApprovalResponse } from "./notificationActions";
import { GeneratedImageCard } from "./components/GeneratedImageCard";
import { McpCallCard } from "./components/McpCallCard";
import { extractTextFromItem } from "./threadText";
import { appshotImageInputs, buildAppshotPrompt, capturedAppshotContext, type DraftAppshot } from "./appshotContext";
import { restoreAppshotHistory } from "./appshotHistory";
import { useAppshotsEntry, type AppshotComposerInput, type AppshotWorkPlan } from "./useAppshotsEntry";
import { activateWorkHome } from "./chatgptService";
import { readLocalWorkAccess } from "./workAccess";
import { parseWorkHomePreferences } from "./workHomePreferences";
import { readWorkCaptureTarget, readWorkHomeModelPreparation, type WorkCaptureTarget, type WorkLocalSubmissionPreparation } from "./workHomePreparation";
import { awaitGuardedNavigation } from "./navigationContinuation";
import { useWorkCustomInstructions } from "./useWorkCustomInstructions";
import { readWorkLocalMessagePreparation, type WorkLocalMessagePreparation } from "./workLocalMessagePreparation";
import { restoreWorkLocalThread } from "./workLocalThreadRestore";
import { buildWorkLocalThreadRequest, buildWorkLocalTurnRequest } from "./workLocalRequest";
import { captureWorkThreadContext, restoreWorkThreadContext, projectWorkThreadFollowUp, workThreadContextMatches, type WorkThreadContext } from "./workThreadContext";
import { assertWorkThreadOwner, persistWorkThreadProvenance, readWorkThreadProvenance } from "./workThreadProvenance";
import { AppshotAttachment, UserImageAttachments, dispatchImagePreviewZoom } from "./components/AppshotAttachment";
import { fileChangeApprovalForItem, pendingRequestKey, requestThreadId, requestsForThread, type RequestResponseState } from "./approvalRequests";
import { copyTextToClipboard } from "./clipboard";
import { buildSkillTrialPrompt } from "./skillTrialPrompt";
import { ShareThreadDialog } from "./components/ShareThreadDialog";
import { readShareAccess } from "./shareAccess";
import { installDeepLinkReceiver } from "./deepLinks";
import { normalizeComposerEnterBehavior, normalizeFollowUpMode, type ComposerEnterBehavior, type FollowUpMode } from "./composerPreferences";
import { CommandExecutionCard, parseTerminalInteractionStdin } from "./components/CommandExecutionCard";
import {
  ThreadActivityTimeline,
  ReasoningActivityBlock,
  formatInterruptedTurnLabel,
} from "./components/ThreadActivityTimeline";
import {
  ThreadHeaderToolbar,
  THREAD_HEADER_MORE_BUTTON_CLASS,
  type ActiveSubagentHeaderMeta,
} from "./components/ThreadHeaderToolbar";
import { mergeTimelineItem, recordPatchAutoReviewDenial, ThreadHistoryBuffer, isCurrentThreadRequest } from "./threadTimeline";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  CodexHomeIcon,
  BranchIcon,
  DiffIcon,
  CloseIcon,
  ArrowUpSortIcon,
  TerminalIcon,
  BrainIcon,
  ShieldIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  WorktreeIcon,
  RightPanelIcon,
  PlayIcon,
  SparklesIcon,
  ClockIcon,
  CopyIcon,
  ExternalWindowIcon,
  ForkIcon,
  MessagePlusIcon,
  OpenWithIcon,
  PencilIcon,
  PinIcon,
  ShareIcon,
  EllipsisIcon,
  ArchiveIcon,
  SearchIcon,
  BellIcon,
  FolderIcon,
} from "./components/Icons";
import { AppTitleBar } from "./components/AppTitleBar";
import {
  attachmentIdentityKey,
  createAttachedFileItem,
  listThreadAttachments,
  mergeAttachmentItems,
  persistThreadAttachments,
  removeThreadAttachment,
} from "./threadAttachments";
import { callAppServer, tauriInvoke, tauriListen, isTauriRuntime } from "./bridge";
import { getSchedulerStatus, markActivityRunsRead } from "./automationsClient";
import { baseNameFsPath, getMetadata as fsGetMetadata, joinFsPath } from "./fsClient";
import { FileChangeCard } from "./components/FileChangeCard";
import type { AccountReadResult } from "./config";
import { createShortcutMatcher, shortcutEventAllowed, SHORTCUTS, effectiveBindings } from "./shortcuts";
import { useKeyboardPreferences } from "./keyboardPreferences";
import { installNativeMenuHandler, installTrayHandler } from "./nativeShell";
import { playNotificationChime } from "./sound";
import {
  DEFAULT_ENABLED_REASONING_EFFORTS,
  ENABLED_REASONING_EFFORTS_KEY,
  findModel,
  getDefaultModel,
  getPickerModels,
  modelRequestName,
  normalizeEnabledReasoningEfforts,
  type ModelConfiguration,
} from "./modelCapabilities";
import {
  AppServerStatus,
  ArchiveDeleteResult,
  AttachedFileItem,
  CodexConfigOverview,
  ConfirmBeforeCloseMode,
  DirectoryEntryItem,
  GitStatusInfo,
  InboxNotificationItem,
  MainViewRoute,
  ModelInfo,
  PendingServerRequest,
  QueuedFollowupPrompt,
  SettingsSectionSlug,
  SkillInfoItem,
  CustomPromptItem,
  ThreadSummary,
  TurnData,
  TurnItem,
  WorkspaceFileHit,
  WorkspaceRootItem,
  SidebarProjectMembership,
  SidebarLocalProject,
  ShellExecResult,
  ProjectAppearance,
  ProjectScriptCommands,
  GitCommitInfo,
} from "./types";
import { MarkdownView } from "./components/MarkdownView";
import { parseMarkdownDocument, type MarkdownBlockNode } from "./markdownParser";
import { UserMessageBubble } from "./components/UserMessageBubble";
import { AssistantTurnFooter } from "./components/AssistantTurnFooter";
import {
  ThreadScrollToBottomButton,
  shouldShowScrollToBottom,
} from "./components/ThreadScrollToBottomButton";
import {
  dismissPlanConfirmation,
  editUserMessageTurn,
  forkFromTurn,
  implementPlanTurn,
  submitPlanFeedbackTurn,
} from "./threadOutputActions";
import {
  DiffDrawer,
  backgroundAgentTabId,
  type BackgroundAgentTabRecord,
} from "./components/DiffDrawer";
import { ComposerBackgroundSubagentsTray } from "./components/ComposerBackgroundSubagentsTray";
import {
  CLOSED_SUBAGENT_ERROR_MESSAGE,
  applySubagentNotification,
  deriveSubagentRows,
  extractSubagentParentId,
  isClosedSubagentThread,
  isSubagentThread,
  resolveSubagentDisplayName,
  resolveSubagentRole,
  selectFirstBackgroundSubagentApproval,
  setSubagentThreadHistory,
  upsertSubagentThreadMetadata,
  type SubagentRow,
  type SubagentStore,
} from "./subagents";
import { BOTTOM_PANEL_LAUNCHER_KEY, TerminalDock, type TerminalPanelRequest } from "./components/TerminalDock";
import type { EnvironmentActionRunRequest } from "./environmentActions";
import { AutomationsView } from "./components/AutomationsView";
import { SkillsMcpView, type PluginDirectoryNavigation } from "./components/SkillsMcpView";
import { SettingsView, type SettingsProfileSummary } from "./components/SettingsView";
import { ProfileSettings } from "./components/ProfileSettings";
import { loadAccountProfileSummary } from "./accountProfile";
import { profileAvatarColor, profileInitials } from "./profileActivity";
import { WorkspacePopover } from "./components/WorkspacePopover";
import { AgentsMdModal } from "./components/AgentsMdModal";
import { NavigationRail } from "./components/NavigationRail";
import { KeyboardShortcutsDialog } from "./components/KeyboardShortcutsDialog";
import { CodexSidebar } from "./components/CodexSidebar";
import { ComposerBox } from "./components/ComposerBox";
import { ComposerQueuedTray } from "./components/ComposerQueuedTray";
import { ComposerStatusDialog, type StatusRateLimitRow } from "./components/ComposerStatusDialog";
import { ComposerMemoriesDialog } from "./components/ComposerMemoriesDialog";
import { ComposerFeedbackDialog } from "./components/ComposerFeedbackDialog";
import type { ContextAgentItem, ContextAppItem, ContextPluginItem } from "./components/ComposerAutocomplete";
import {
  buildCollaborationModePayload,
  buildComposerTurnInput,
  type ComposerDiffCommentAttachment,
  type ComposerMentionRef,
  type ComposerPastedTextChip,
} from "./composerInputSerialization";
import {
  executeSlashCommand,
  fetchMcpServerStatusList,
  parseInlineSlashSubmit,
  setThreadMemoryMode,
  type McpServerStatusEntry,
} from "./composerSlashController";
import { getSideSlashUnavailableReason, type AutoReviewDenialItem, type SlashCommandContext } from "./slashCommands";
import { ProjectsIndexView } from "./components/ProjectsIndexView";
import { ActivityArchiveDialog, ProjectEditDialog } from "./components/ProjectEditDialog";
import { InboxView } from "./components/InboxView";
import { MiniPetWidget } from "./components/MiniPetWidget";
import type { BuiltInPetState } from "./components/BuiltInPetAvatar";
import { fileDedupeKey, fileSearchRoot, QuickSearchModal } from "./components/QuickSearchModal";
import type { RecentFile } from "./components/QuickSearchModal";
import { restoreInboxHistory } from "./inboxState";
import { CodeReviewView, ReviewRequest } from "./components/CodeReviewView";
import { RemoteReviewView } from "./components/RemoteReviewView";
import { parseRemotePullRequestUrl } from "./remoteReview";
import { ArchiveView } from "./components/ArchiveView";
import { ThreadGoalBanner } from "./components/ThreadGoalBanner";
import { ThreadGoalModal } from "./components/ThreadGoalModal";
import { ApprovalCenter, type PendingPlanConfirmation } from "./components/ApprovalCenter";
import { PlanPanel, ProposedPlanCard } from "./components/PlanPanel";
import { TurnDiffPanel } from "./components/TurnDiffPanel";
import { ComposerContextUsage } from "./components/TokenUsageMeter";
import {
  ToolCallCards,
  WebSearchActivityRow,
  SystemEventActivityRow,
} from "./components/ToolCallCards";
import { TextSelectionToolbar } from "./components/TextSelectionToolbar";
import { TooltipLayer } from "./components/TooltipLayer";
import { HotkeyWindow } from "./components/HotkeyWindow";
import { ImagesView } from "./components/ImagesView";
import { GptsView } from "./components/GptsView";
import { SitesView } from "./components/SitesView";
import { parseSitesLocation, type SitesNavigation } from "./sitesNavigation";
import { parsePluginDirectoryLocation, durablePluginDirectoryId, pluginDirectoryDetailUrl } from "./pluginDirectoryLocation";
import { parsePluginManagementLocation, pluginManagementDetailUrl } from "./pluginManagementLocation";
import { pluginDisplayName, type PluginDetail, type PluginSummary } from "./plugins";
import { LibraryFileRoute, LibraryView, type LibraryNavigation } from "./components/LibraryView";
import { libraryLocationUrl, parseLibraryFileLocation, parseLibraryLocation } from "./libraryBrowse";
import { LibraryCleanupView } from "./components/LibraryCleanupView";
import { CloudEnvironmentsView } from "./components/CloudEnvironmentsView";
import { CloudDraftView } from "./components/CloudDraftView";
import { CloudNewChatView } from "./components/CloudNewChatView";
import { useHomeCloudComposer } from "./useHomeCloudComposer";
import type { PublishedCloudTarget } from "./cloudPublishedChat";
import type { CloudDraftSession } from "./cloudDraftSession";
import {
  SIDE_CHAT_COPY,
  aggregateParentSideChatRollup,
  applySideChatNotification,
  archiveSideChat,
  createEmptySideChatStore,
  deleteThreadWithAttachedSideChats,
  deriveSideChatTabTitle,
  findSideChatTabByThreadId,
  listAttachedSideChats,
  markSideChatTabRead,
  nextSideChatIndex,
  openSideChatSession,
  removeSideChatTab,
  renameSideChat,
  resumeSideChat,
  selectReusableSideChatTab,
  sideChatLoadingTabId,
  sideChatTabIdForThread,
  unarchiveSideChat,
  unsubscribeSideChat,
  upsertSideChatTab,
  type SideChatStoreState,
  type SideChatTabRecord,
} from "./sideChatProtocol";
import {
  createSelectedTextAttachment,
  type SelectedTextAttachment,
} from "./selectedTextSerialization";
import type { SummarySideChatItem } from "./components/ProjectSourcesPopover";
import type { SideChatSendPayload } from "./components/SideChatPanel";
import type { ComposerSelectedTextItem } from "./components/ComposerContextQuoteChips";
import { applyCloudRecentAction, readCloudRecentChats, sameCloudRecentIdentity, type CloudRecentAction, type CloudRecentChat } from "./cloudRecentChats";
import { serviceErrorMessage, serviceIdentity, type ServiceIdentity } from "./chatgptService";
import { ThreadActionsMenu, ThreadActionItem } from "./components/ThreadActionsMenu";
import { ThreadFindBar } from "./components/ThreadFindBar";
import {
  TokenUsageSnapshot,
  mergeTokenUsage,
  mergeRateLimits,
  NOTIFICATION,
  isThreadReadState,
} from "./protocol";
import {
  ThreadGoal,
  goalGet,
  goalSet,
  goalClear,
  buildGoalPrompt,
  goalStatusLabel,
} from "./threadGoal";
import { buildSidebarProjectGroups, sidebarThreadProjects, resolveNewThreadProject, threadStartProjectParams } from "./sidebarProjects";
import { createIdempotencyKey, createProject, listProjects, type Project, type ProjectPatch } from "./projects";

type ProjectArchiveUndo = { thread: ThreadSummary; pinPlacement: { beforeThreadId: string | null } | null };
const ACTIVITY_PRIORITY_KEY = "sidebar-priority-show-priority-v1";
const ACTIVITY_PINNED_KEY = "sidebar-priority-show-pinned-v1";
const ACTIVITY_SCHEDULED_KEY = "sidebar-priority-show-scheduled-v1";
const LOCALE_OVERRIDE_KEY = "localeOverride";
const CONFIRM_BEFORE_CLOSE_KEY = "confirm-before-close";
const DEFAULT_WORKSPACE_FULL_VIEW_KEY = "default-workspace-full-view";
const WINDOW_CLOSE_BEHAVIOR_KEY = "window-close-behavior";
const HOME_PROJECTLESS_KEY = "home-projectless";
const COMPOSER_SPELL_CHECK_KEY = "composer-spell-check";
const FOCUS_COMPLETED_RESPONSES_KEY = "focus-completed-responses";
const CODE_REVIEW_COLLAPSE_TEST_FILES_KEY = "code-review-collapse-test-files";
const COMPOSER_PLAIN_TEXT_MODE_KEY = "codex:composer-plain-text-mode:v1";
const SEEN_CONFIG_WARNINGS_KEY = "codex:seen-config-warnings:v1";
const CONFIG_WARNING_TEXT_RE =
  /config\.toml|\.toml\b|configuration|unrecognized .*setting|deprecated|invalid config|failed to (?:read|parse|load) .*config/i;

function loadSeenConfigWarnings(): Set<string> {
  try {
    if (typeof localStorage === "undefined") return new Set();
    const raw = localStorage.getItem(SEEN_CONFIG_WARNINGS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((item): item is string => typeof item === "string" && item.length > 0).slice(-64))
      : new Set();
  } catch {
    return new Set();
  }
}

function recordSeenConfigWarnings(set: Set<string>, keys: string[]): void {
  for (const key of keys) {
    if (key) set.add(key);
  }
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SEEN_CONFIG_WARNINGS_KEY, JSON.stringify([...set].slice(-64)));
    }
  } catch {
    // Ignore storage quota or sandbox errors.
  }
}

function resolveWarningDedupeKeys(method: string, msg: string, params: any): {
  isConfigRelated: boolean;
  checkKey: string;
  recordKeys: string[];
} {
  const normalizedMsg = String(msg || "").trim();
  const details = String(params?.details || "").trim();
  const path = String(params?.path || "").trim();
  const isConfigRelated =
    method === NOTIFICATION.CONFIG_WARNING ||
    CONFIG_WARNING_TEXT_RE.test(normalizedMsg) ||
    Boolean(path && /\.toml$/i.test(path));
  if (isConfigRelated) {
    const baseKey = `config:${normalizedMsg}`;
    const detailKey = details || path ? `config:${normalizedMsg}:${details}:${path}` : baseKey;
    return {
      isConfigRelated: true,
      checkKey: detailKey,
      recordKeys: detailKey === baseKey ? [baseKey] : [detailKey, baseKey],
    };
  }
  const sessionKey = `warning:${normalizedMsg}:${details}:${path}`;
  return {
    isConfigRelated: false,
    checkKey: sessionKey,
    recordKeys: [sessionKey],
  };
}
const RAIL_ONLY_MAIN_ROUTES = new Set<MainViewRoute>([
  "settings",
  "worktrees",
  "profile",
  "projects",
  "library",
  "library-file",
  "scheduled",
  "plugins",
  "skills",
  "code-review",
  "review",
  "sites",
  "inbox",
  "images",
  "gpts",
  "archive",
  "cloud-environments",
  "cloud-create",
]);
const isRailOnlyMainRoute = (route: MainViewRoute): boolean => RAIL_ONLY_MAIN_ROUTES.has(route);

function findLastCodeBlockInNodes(nodes: readonly MarkdownBlockNode[]): string | null {
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const node = nodes[i];
    if (node.type === "code") return node.code;
    if (node.type === "blockquote" || node.type === "details") {
      const nested = findLastCodeBlockInNodes(node.children);
      if (nested !== null) return nested;
    }
    if (node.type === "list") {
      for (let li = node.items.length - 1; li >= 0; li -= 1) {
        const nested = findLastCodeBlockInNodes(node.items[li].children);
        if (nested !== null) return nested;
      }
    }
  }
  return null;
}

export function extractLastCodeBlockFromTurns(turnsList: readonly TurnData[]): string | null {
  for (let ti = turnsList.length - 1; ti >= 0; ti -= 1) {
    const items = turnsList[ti]?.items ?? [];
    for (let ii = items.length - 1; ii >= 0; ii -= 1) {
      const item = items[ii];
      if (!item || (item.type !== "agentMessage" && item.type !== "plan")) continue;
      const md = extractTextFromItem(item);
      if (!md) continue;
      const found = findLastCodeBlockInNodes(parseMarkdownDocument(md));
      if (found !== null) return found;
    }
  }
  return null;
}

function normalizeLocaleOverride(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === "auto") return null;
  const hyphenated = trimmed.replace(/_/g, "-");
  if (hyphenated.toLowerCase() === "en") return "en-US";
  try {
    return Intl.getCanonicalLocales(hyphenated)[0] ?? hyphenated;
  } catch {
    return hyphenated;
  }
}

function resolveDocumentLocale(override: string | null): { lang: string; dir: "ltr" | "rtl" } {
  const raw = override ?? (typeof navigator !== "undefined" && navigator.language ? navigator.language : "zh-CN");
  let lang = raw.trim() || "zh-CN";
  try {
    lang = Intl.getCanonicalLocales(lang.replace(/_/g, "-"))[0] ?? lang;
  } catch {
    // keep raw BCP-47 fallback
  }
  const baseLang = lang.split("-")[0]?.toLowerCase() ?? "";
  const dir: "ltr" | "rtl" = ["ar", "fa", "he", "ur"].includes(baseLang) ? "rtl" : "ltr";
  return { lang, dir };
}

function normalizeConfirmBeforeClose(value: unknown): ConfirmBeforeCloseMode {
  if (value === "never" || value === "keyboardOnly" || value === "always") return value;
  if (value === true) return "always";
  if (value === false) return "never";
  return "keyboardOnly";
}

/** Reasoning items carry `summary[]` + `content[]` (and streamed text). */
function selectedFileSearchText(): string | undefined {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  if (active instanceof HTMLInputElement && active.type === "password") return;

  let text = "";
  if ((active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) &&
      active.selectionStart !== null && active.selectionEnd !== null) {
    text = active.value.slice(active.selectionStart, active.selectionEnd);
  } else {
    const selection = document.getSelection();
    if (selection && active?.contains(selection.anchorNode) && active.contains(selection.focusNode)) {
      text = selection.toString();
    }
  }
  const query = text.trim();
  return query && query.length <= 256 && !/[\r\n\0]/.test(query) ? query : undefined;
}

function extractReasoningText(item: TurnItem): string {
  if (!item) return "";
  if (Array.isArray(item.summary) && item.summary.length > 0) {
    const sum = item.summary
      .map((v: any) => (typeof v === "string" ? v : v?.text || ""))
      .filter((v: string) => Boolean(v && v.trim()))
      .join("\n");
    if (sum.trim()) return sum;
  }
  const parts: string[] = [];
  const push = (v: any) => {
    if (typeof v === "string" && v.trim()) parts.push(v);
    else if (v && typeof v.text === "string" && v.text.trim()) parts.push(v.text);
  };
  if (typeof item.text === "string" && item.text.trim()) parts.push(item.text);
  if (Array.isArray(item.content)) item.content.forEach(push);
  if (Array.isArray(item.reasoningText)) item.reasoningText.forEach(push);
  else if (typeof item.reasoningText === "string" && item.reasoningText.trim()) {
    parts.push(item.reasoningText);
  }
  if (!parts.length) {
    const fallback = extractTextFromItem(item);
    return fallback ? fallback.trim() : "";
  }
  return Array.from(new Set(parts)).join("\n");
}

/** Count added/removed lines in a unified diff snippet. */
/** Format duration into official Hermes workflow duration style (e.g. "9m 31s", "12s", "1h 5m"). */
function formatHermesDuration(seconds: number): string {
  const s = Math.max(1, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const remSec = s % 60;
  if (h > 0) {
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  if (m > 0) {
    return remSec > 0 ? `${m}m ${remSec}s` : `${m}m`;
  }
  return `${remSec}s`;
}

function formatWindowsSandboxNotice(status: string): string {
  const trimmed = status.trim();
  switch (trimmed.toLowerCase().replace(/[\s_-]+/g, "")) {
    case "notconfigured":
    case "unconfigured":
    case "needssetup":
    case "setuprequired":
      return "未配置";
    case "configuring":
    case "installing":
    case "pending":
    case "inprogress":
      return "配置中";
    case "failed":
    case "error":
      return "配置失败";
    case "unsupported":
      return "暂不支持";
    case "unavailable":
      return "不可用";
    default:
      return trimmed || status;
  }
}

function countDiffLines(diff: string): { additions: number; deletions: number } {
  let additions = 0;
  let deletions = 0;
  for (const line of (diff || "").split("\n")) {
    if (line.startsWith("+++") || line.startsWith("---")) continue;
    if (line.startsWith("+")) additions++;
    else if (line.startsWith("-")) deletions++;
  }
  return { additions, deletions };
}

/**
 * Split a turn-level unified diff (`turn/diff/updated`) into per-file entries.
 */
export function parseUnifiedDiffFiles(
  diff: string
): Array<{ path: string; kind: string; diff: string; additions: number; deletions: number }> {
  if (!diff || !diff.trim()) return [];
  const chunks: string[] = [];
  const lines = diff.split("\n");
  let current: string[] = [];
  for (const line of lines) {
    if (line.startsWith("diff --git ")) {
      if (current.length) chunks.push(current.join("\n"));
      current = [line];
    } else if (current.length) {
      current.push(line);
    }
  }
  if (current.length) chunks.push(current.join("\n"));
  if (!chunks.length) chunks.push(diff);

  return chunks.map((chunk) => {
    const firstLine = chunk.split("\n")[0] || "";
    let path = "";
    const m = firstLine.match(/^diff --git a\/(.+?) b\/(.+)$/);
    if (m) path = m[2];
    if (!path) {
      const plus = chunk.match(/^\+\+\+ b\/(.+)$/m);
      if (plus) path = plus[1];
    }
    if (!path) {
      const newFile = chunk.match(/^\+\+\+ \/dev\/null$/m);
      const oldFile = chunk.match(/^--- a\/(.+)$/m);
      if (newFile && oldFile) path = `(deleted) ${oldFile[1]}`;
    }
    if (!path) path = "(unknown file)";
    let kind = "update";
    if (/^new file mode/m.test(chunk)) kind = "add";
    else if (/^deleted file mode/m.test(chunk)) kind = "delete";
    else if (/^rename from/m.test(chunk)) kind = "rename";
    const { additions, deletions } = countDiffLines(chunk);
    return { path, kind, diff: chunk, additions, deletions };
  });
}

/** Map app-server ThreadStatus -> header chip text. */
function describeThreadStatus(status: { type: string; activeFlags?: string[] } | null): {
  label: string;
  tone: string;
} {
  if (!status) return { label: "", tone: "" };
  const flags = status.activeFlags || [];
  if (status.type === "active") {
    if (flags.includes("waitingOnApproval")) return { label: "等待批准", tone: "warn" };
    if (flags.includes("waitingOnUserInput")) return { label: "等待输入", tone: "warn" };
    return { label: "运行中", tone: "active" };
  }
  if (status.type === "systemError") return { label: "出错", tone: "error" };
  if (status.type === "idle") return { label: "空闲", tone: "idle" };
  return { label: "", tone: "" };
}

function mapTurnObject(t: any, idx: number): TurnData {
  return {
    id: t?.id || `turn-${idx}`,
    status: t?.status || "unknown",
    error: t?.error,
    startedAt: t?.startedAt || t?.firstTurnWorkItemStartedAtMs || null,
    completedAt: t?.completedAt || null,
    durationMs: t?.durationMs || null,
    items: Array.isArray(t?.items)
      ? t.items.map((it: any) => ({
          ...it,
          text: extractTextFromItem(it),
        }))
      : [],
  };
}

function normalizeTurnsFromThread(threadObj: any): TurnData[] {
  let rawTurns =
    threadObj?.turns ||
    threadObj?.thread?.turns ||
    threadObj?.data ||
    [];
  if (rawTurns && !Array.isArray(rawTurns) && Array.isArray(rawTurns.data)) {
    rawTurns = rawTurns.data;
  }
  if (!Array.isArray(rawTurns)) return [];
  return rawTurns.map(mapTurnObject);
}

/** `thread/turns/list` returns `{data, nextCursor}`（desc 分页时 data 为新→旧）。 */
function normalizeTurnsFromList(page: any, reverse = true): TurnData[] {
  const list = Array.isArray(page?.data) ? page.data : [];
  const ordered = reverse ? list.slice().reverse() : list;
  return ordered.map(mapTurnObject);
}

interface MiniPetSyncPayload {
  status?: BuiltInPetState;
  isStreaming?: boolean;
  pendingApprovalCount?: number;
  selectedAvatarId?: string | null;
  petSize?: number;
  petVisibility?: "always-visible" | "on-demand";
}

const MiniPetStandaloneShell: React.FC = () => {
  useAppearancePreferences();
  const petPreferencesState = usePetPreferences();
  const [liveState, setLiveState] = useState<MiniPetSyncPayload>({});
  const expandedRef = useRef(false);
  const ackWaitersRef = useRef<Map<string, (accepted: boolean) => void>>(new Map());

  useEffect(() => {
    document.documentElement.classList.add("mini-pet-standalone-root");
    return () => {
      document.documentElement.classList.remove("mini-pet-standalone-root");
    };
  }, []);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    let unlistenState: (() => void) | undefined;
    let unlistenAck: (() => void) | undefined;
    void Promise.all([
      tauriListen<MiniPetSyncPayload>("mini-pet:state", (payload) => {
        if (disposed || !payload) return;
        setLiveState(payload);
      }),
      tauriListen<{ requestId?: string; accepted?: boolean }>("mini-pet:quick-prompt-ack", (payload) => {
        if (disposed || !payload?.requestId) return;
        const resolve = ackWaitersRef.current.get(payload.requestId);
        if (resolve) {
          ackWaitersRef.current.delete(payload.requestId);
          resolve(payload.accepted === true);
        }
      }),
    ]).then(([stopState, stopAck]) => {
      if (disposed) {
        stopState();
        stopAck();
        return;
      }
      unlistenState = stopState;
      unlistenAck = stopAck;
      void import("@tauri-apps/api/event")
        .then(({ emitTo }) => emitTo("main", "mini-pet:ready", {}))
        .catch(() => {});
    }).catch(() => {});
    return () => {
      disposed = true;
      unlistenState?.();
      unlistenAck?.();
      for (const resolve of ackWaitersRef.current.values()) resolve(false);
      ackWaitersRef.current.clear();
    };
  }, []);

  const effectiveSpecies =
    liveState.selectedAvatarId !== undefined
      ? (liveState.selectedAvatarId ?? "codex")
      : (petPreferencesState.preferences.selectedAvatarId ?? "codex");
  const effectiveSize = liveState.petSize ?? petPreferencesState.preferences.petSize;
  const effectiveVisibility = liveState.petVisibility ?? petPreferencesState.preferences.petVisibility;

  const handleStandaloneExpandedChange = useCallback((expanded: boolean) => {
    expandedRef.current = expanded;
    if (!isTauriRuntime()) return;
    void tauriInvoke("mini_pet_window_resize", { petSize: effectiveSize, expanded }).catch(() => {});
  }, [effectiveSize]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    void tauriInvoke("mini_pet_window_resize", { petSize: effectiveSize, expanded: expandedRef.current }).catch(() => {});
  }, [effectiveSize]);

  const handleStandaloneQuickPrompt = useCallback(async (prompt: string): Promise<boolean> => {
    if (!isTauriRuntime()) return false;
    const requestId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    return new Promise<boolean>((resolve) => {
      const timer = window.setTimeout(() => {
        if (ackWaitersRef.current.delete(requestId)) resolve(false);
      }, 15000);
      ackWaitersRef.current.set(requestId, (accepted) => {
        window.clearTimeout(timer);
        resolve(accepted);
      });
      void import("@tauri-apps/api/event")
        .then(({ emitTo }) => emitTo("main", "mini-pet:quick-prompt", { requestId, prompt }))
        .catch(() => {
          window.clearTimeout(timer);
          if (ackWaitersRef.current.delete(requestId)) resolve(false);
        });
    });
  }, []);

  return (
    <MiniPetWidget
      visible
      standalone
      species={effectiveSpecies}
      size={effectiveSize}
      visibility={effectiveVisibility}
      isStreaming={Boolean(liveState.isStreaming)}
      status={liveState.status ?? (liveState.isStreaming ? "running" : "idle")}
      pendingApprovalCount={liveState.pendingApprovalCount ?? 0}
      installedPets={petPreferencesState.pets}
      onQuickPrompt={handleStandaloneQuickPrompt}
      onNewChat={() => {
        if (!isTauriRuntime()) return;
        void import("@tauri-apps/api/event")
          .then(({ emitTo }) => emitTo("main", "mini-pet:new-chat", {}))
          .catch(() => {});
      }}
      onOpenSettings={(section) => {
        if (!isTauriRuntime()) return;
        void import("@tauri-apps/api/event")
          .then(({ emitTo }) => emitTo("main", "mini-pet:open-settings", { section }))
          .catch(() => {});
      }}
      onExpandedChange={handleStandaloneExpandedChange}
      onClose={() => {
        if (!isTauriRuntime()) return;
        void tauriInvoke("mini_pet_window_hide").catch(() => {});
      }}
    />
  );
};

type ThemedDialogRequest =
  | {
      kind: "confirm";
      title: string;
      description?: string;
      confirmLabel?: string;
      cancelLabel?: string;
      resolve: (confirmed: boolean) => void;
    }
  | {
      kind: "prompt";
      title: string;
      description?: string;
      placeholder?: string;
      initialValue?: string;
      confirmLabel?: string;
      cancelLabel?: string;
      resolve: (value: string | null) => void;
    };

function useDialogFocusTrap(
  open: boolean,
  dialogId: string,
  onEscape: () => void,
  canEscape: boolean = true,
) {
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;
  const canEscapeRef = useRef(canEscape);
  canEscapeRef.current = canEscape;

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onDialogKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      const dialog = document.getElementById(dialogId);
      if (!dialog) return;
      const stackedDialogs = document.querySelectorAll(".settings-confirm-dialog");
      if (stackedDialogs.length > 0 && stackedDialogs[stackedDialogs.length - 1]?.id !== dialogId) {
        return;
      }
      if (event.key === "Escape") {
        if (!canEscapeRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        onEscapeRef.current();
        return;
      }
      if (event.key === "Tab") {
        const focusables = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (event.shiftKey) {
          if (!active || !dialog.contains(active) || active === first) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || !dialog.contains(active) || active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onDialogKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onDialogKeyDown, true);
      const prev = prevFocusRef.current;
      prevFocusRef.current = null;
      if (prev && prev.isConnected) prev.focus();
    };
  }, [open, dialogId]);
}

export const App: React.FC = () => {
  if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("utility") === "mini-pet") {
    return <MiniPetStandaloneShell />;
  }
  return <AppWorkspace />;
};

const AppWorkspace: React.FC = () => {
  useEffect(() => installWorktreeCleanup(), []);
  const isQuickChatWindow = new URLSearchParams(window.location.search).get("utility") === "quick-chat";
  const threadWindowId = new URLSearchParams(window.location.search).get("threadWindow");
  const isThreadWindow = Boolean(threadWindowId);
  const initialWindowThreadRef = useRef(isThreadWindow ? new URLSearchParams(window.location.search).get("threadId") : null);
  const [threadEventsReady, setThreadEventsReady] = useState(false);
  const promptStorageKey = isQuickChatWindow ? "codex_quick_chat_prompt_drafts_v1" : threadWindowId ? `codex_thread_window_drafts_v1:${threadWindowId}` : "codex_composer_prompt_drafts_v1";
  // Primary Route & Shell Layout State
  const [libraryFileId, setLibraryFileId] = useState(() => !isQuickChatWindow && !isThreadWindow
    ? parseLibraryFileLocation(window.location.href) : null);
  const [activeRoute, commitActiveRoute] = useState<MainViewRoute>(() => window.location.pathname === "/code-review" ? "code-review"
    : !isQuickChatWindow && !isThreadWindow && window.location.pathname === "/profile" ? "profile"
    : !isQuickChatWindow && !isThreadWindow && (window.location.pathname === "/settings/profile" || /^\/settings\/plugins-settings(?:\/|$)/.test(window.location.pathname)) ? "settings"
    : !isQuickChatWindow && !isThreadWindow && parsePluginDirectoryLocation(window.location.href) ? "plugins"
    : parseChatgptConversationLocation(window.location.href) ? "chatgpt-thread"
    : parseSitesLocation(window.location.href) ? "sites"
      : libraryFileId ? "library-file"
        : !isQuickChatWindow && !isThreadWindow && parseLibraryLocation(window.location.href) ? "library" : "home");
  const [chatHistoryLocation, setChatHistoryLocation] = useState(() => window.location.href);
  const isCloudChatRoute = activeRoute === "cloud-draft" || activeRoute === "cloud-new-chat";
  const [cloudDraft, setCloudDraft] = useState<{ session: CloudDraftSession; persisted: boolean; origin: "settings" | "cloud-environments" | "home"; title?: string } | null>(null);
  const refreshCloudRecentRef = useRef<(() => void) | null>(null);
  const [publishedCloudTarget, setPublishedCloudTarget] = useState<PublishedCloudTarget | null>(null);
  const cloudDraftRef = useRef(cloudDraft);
  cloudDraftRef.current = cloudDraft;
  const [libraryCleanupTab, setLibraryCleanupTab] = useState<"all" | "images" | null>(null);
  const [libraryNavigation, setLibraryNavigation] = useState<LibraryNavigation | null>(null);
  const libraryNavigationRef = useRef<LibraryNavigation | null>(null);
  const updateLibraryNavigation = useCallback((navigation: LibraryNavigation | null) => {
    libraryNavigationRef.current = navigation;
    setLibraryNavigation(navigation);
  }, []);
  const [sitesNavigation, setSitesNavigation] = useState<SitesNavigation | null>(null);
  const sitesNavigationRef = useRef<SitesNavigation | null>(null);
  const updateSitesNavigation = useCallback((navigation: SitesNavigation | null) => {
    sitesNavigationRef.current = navigation;
    setSitesNavigation(navigation);
  }, []);
  const [pluginDirectoryNavigation, setPluginDirectoryNavigation] = useState<PluginDirectoryNavigation | null>(null);
  const pluginDirectoryNavigationRef = useRef<PluginDirectoryNavigation | null>(null);
  const pluginManagementHandoffRef = useRef<{ id: number; directoryUrl: string; managementUrl: string; directoryIndex: number; managementIndex: number } | null>(null);
  const withPluginHandoffNavigation = useCallback((navigation: PluginDirectoryNavigation | null, side: "directory" | "management") => {
    const handoff = pluginManagementHandoffRef.current;
    if (handoff && side === "directory" && navigation?.canGoBack &&
        (activeRouteRef.current === "plugins" || activeRouteRef.current === "skills") &&
        window.history.state?.pluginManagementHandoff?.id === handoff.id && window.history.state.pluginManagementHandoff.side === "directory") {
      // A new directory child branch has replaced the old management forward entry.
      pluginManagementHandoffRef.current = null;
      const history = routeHistoryRef.current;
      if (history.entries[history.index + 1] === "settings") {
        history.entries = history.entries.slice(0, history.index + 1);
        setRouteHistoryVersion(version => version + 1);
      }
      return navigation;
    }
    const current = () => handoff !== null && pluginManagementHandoffRef.current === handoff &&
      window.history.state?.pluginManagementHandoff?.id === handoff.id &&
      window.history.state.pluginManagementHandoff.side === side &&
      window.location.href === (side === "directory" ? handoff.directoryUrl : handoff.managementUrl);
    if (!navigation || !current()) return navigation;
    // Each child starts a fresh history scope when the other page unmounts it.
    return {
      ...navigation,
      canGoBack: navigation.canGoBack || side === "management",
      canGoForward: navigation.canGoForward || side === "directory",
      goBack: () => {
        if (!current()) return;
        if (navigation.canGoBack) navigation.goBack();
        else if (side === "management") window.history.back();
      },
      goForward: () => {
        if (!current()) return;
        if (navigation.canGoForward) navigation.goForward();
        else if (side === "directory") window.history.forward();
      },
    };
  }, []);
  const updatePluginDirectoryNavigation = useCallback((navigation: PluginDirectoryNavigation | null) => {
    const next = withPluginHandoffNavigation(navigation, "directory");
    pluginDirectoryNavigationRef.current = next;
    setPluginDirectoryNavigation(next);
  }, [withPluginHandoffNavigation]);
  const [pluginManagementNavigation, setPluginManagementNavigation] = useState<PluginDirectoryNavigation | null>(null);
  const pluginManagementNavigationRef = useRef<PluginDirectoryNavigation | null>(null);
  const pluginManagementLocationRef = useRef(Boolean(parsePluginManagementLocation(window.location.href)));
  const updatePluginManagementNavigation = useCallback((navigation: PluginDirectoryNavigation | null) => {
    const next = withPluginHandoffNavigation(navigation, "management");
    pluginManagementNavigationRef.current = next;
    setPluginManagementNavigation(next);
  }, [withPluginHandoffNavigation]);
  const [remotePullRequestUrl, setRemotePullRequestUrl] = useState(() => window.location.pathname === "/code-review"
    ? new URLSearchParams(window.location.hash.slice(1)).get("pullRequest") ?? "" : "");
  const activeRouteRef = useRef(activeRoute);
  activeRouteRef.current = activeRoute;
  pluginManagementLocationRef.current = activeRoute === "settings" && Boolean(parsePluginManagementLocation(window.location.href));
  const personalizationNavigationGuardRef = useRef<((action: () => void) => boolean) | null>(null);
  const setPersonalizationNavigationGuard = useCallback((guard: ((action: () => void) => boolean) | null) => {
    personalizationNavigationGuardRef.current = guard;
  }, []);
  const setActiveRoute = useCallback((next: React.SetStateAction<MainViewRoute>) => {
    const route = typeof next === "function" ? next(activeRouteRef.current) : next;
    if (route === activeRouteRef.current) return;
    const apply = () => { activeRouteRef.current = route; commitActiveRoute(route); };
    if (personalizationNavigationGuardRef.current?.(apply) === false) return;
    apply();
  }, []);
  const handleOpenPluginMarketplace = useCallback((marketplaceName: string) => {
    if (!marketplaceName.trim() || activeRouteRef.current !== "settings") return;
    let applied = false;
    const apply = () => {
      if (applied || activeRouteRef.current !== "settings") return;
      applied = true;
      window.history.pushState({ ...window.history.state, initialHostId: "local", initialMarketplaceName: marketplaceName,
        initialTab: "plugins", pluginDirectoryEntrypoint: "SETTINGS" }, "", "/plugins?directory=personal");
      setPluginDirectoryMode("browse");
      activeRouteRef.current = "plugins";
      commitActiveRoute("plugins");
    };
    if (personalizationNavigationGuardRef.current?.(apply) === false) return;
    apply();
  }, []);
  const handleOpenPluginManagement = useCallback(() => {
    const origin = window.location.href;
    const originRoute = activeRouteRef.current;
    const directoryUrl = parsePluginDirectoryLocation(origin) ? origin
      : originRoute === "skills" && new URL(origin).pathname === "/" ? new URL("/plugins", origin).href : null;
    if ((originRoute !== "plugins" && originRoute !== "skills") || directoryUrl === null) return;
    let applied = false;
    const apply = () => {
      if (applied || activeRouteRef.current !== originRoute || window.location.href !== origin) return;
      applied = true;
      const id = (pluginManagementHandoffRef.current?.id ?? 0) + 1;
      const directoryIndex = routeHistoryRef.current.index;
      pluginManagementHandoffRef.current = { id, directoryUrl,
        managementUrl: new URL("/settings/plugins-settings", origin).href, directoryIndex, managementIndex: directoryIndex + 1 };
      window.history.replaceState({ ...window.history.state, pluginManagementHandoff: { id, side: "directory" } }, "", directoryUrl);
      window.history.pushState({ ...window.history.state, pluginManagementHandoff: { id, side: "management" } }, "", "/settings/plugins-settings");
      setSettingsInitialSection("plugins-settings");
      activeRouteRef.current = "settings";
      commitActiveRoute("settings");
    };
    if (personalizationNavigationGuardRef.current?.(apply) === false) return;
    apply();
  }, []);
  const handleOpenDurablePluginManagement = useCallback((rawPluginId: string) => {
    const origin = window.location.href;
    if (activeRouteRef.current !== "plugins" || durablePluginDirectoryId(origin) !== rawPluginId) return;
    let applied = false;
    const apply = () => {
      if (applied || activeRouteRef.current !== "plugins" || window.location.href !== origin) return;
      applied = true;
      window.history.pushState(window.history.state, "", pluginManagementDetailUrl("/settings/plugins-settings", {
        pluginId: rawPluginId, remotePluginId: rawPluginId, hostId: "durable", sourceType: "remote",
      }));
      setSettingsInitialSection("plugins-settings"); activeRouteRef.current = "settings"; commitActiveRoute("settings");
    };
    if (personalizationNavigationGuardRef.current?.(apply) === false) return;
    apply();
  }, []);
  const handleOpenManagedPluginDirectory = useCallback((detail: PluginDetail | string) => {
    const origin = window.location.href;
    const management = parsePluginManagementLocation(origin);
    if (activeRouteRef.current !== "settings" || management?.kind !== "plugin") return;
    let target: string;
    if (typeof detail === "string") {
      if (management.hostId !== null || management.section !== "detail" || management.appId !== null || management.skillName !== null ||
          management.pluginId !== detail || management.pluginName !== null || management.marketplacePath !== null || management.remoteMarketplaceName !== null) return;
      target = pluginDirectoryDetailUrl("/plugins", { pluginId: detail, pluginName: detail, remoteMarketplaceName: "chatgpt-workspace", hostId: "durable" });
    } else {
      if (management.hostId !== "local") return;
      const { summary, marketplacePath, marketplaceName } = detail;
      if (!summary.id.trim()) return;
      const pluginName = marketplacePath ? summary.name : summary.remotePluginId;
      if (!pluginName?.trim() || (marketplacePath ? !marketplacePath.trim() : !marketplaceName.trim())) return;
      target = pluginDirectoryDetailUrl("/plugins", { pluginId: summary.id, pluginName,
        hostId: management.hostId, marketplacePath: marketplacePath || null,
        remoteMarketplaceName: marketplacePath ? null : marketplaceName });
    }
    let applied = false;
    const apply = () => {
      if (applied || activeRouteRef.current !== "settings" || window.location.href !== origin) return;
      applied = true;
      window.history.pushState(window.history.state, "", target);
      setPluginDirectoryMode("browse");
      activeRouteRef.current = "plugins";
      commitActiveRoute("plugins");
    };
    if (personalizationNavigationGuardRef.current?.(apply) === false) return;
    apply();
  }, []);
  const closeCloudCreate = useCallback(() => setActiveRoute("home"), [setActiveRoute]);
  const closeLibraryFile = useCallback(() => {
    if (activeRouteRef.current === "library-file" && parseLibraryFileLocation(window.location.href) === libraryFileId) {
      setLibraryCleanupTab(null);
      setActiveRoute("library");
    }
  }, [libraryFileId, setActiveRoute]);
  const openRemotePullRequest = (url: string) => {
    setRemotePullRequestUrl(parseRemotePullRequestUrl(url).url);
    setActiveRoute("code-review");
  };
  useEffect(() => {
    const restorePageRoute = () => {
      const marker = window.history.state?.pluginManagementHandoff;
      if (marker) {
        const handoff = pluginManagementHandoffRef.current;
        const directory = marker.side === "directory";
        if (handoff && marker.id === handoff.id && (directory || marker.side === "management") &&
            window.location.href === (directory ? handoff.directoryUrl : handoff.managementUrl)) {
          const route = directory ? "plugins" : "settings";
          const history = routeHistoryRef.current;
          history.index = directory ? handoff.directoryIndex : handoff.managementIndex;
          history.entries[history.index] = route;
          navigatingRouteHistoryRef.current = activeRouteRef.current !== route;
          setRouteHistoryVersion(version => version + 1);
        }
      }
      const wasPluginManagement = pluginManagementLocationRef.current;
      const management = !isQuickChatWindow && !isThreadWindow && /^\/settings\/plugins-settings(?:\/|$)/.test(window.location.pathname);
      pluginManagementLocationRef.current = Boolean(management);
      if (management) {
        if (!parsePluginManagementLocation(window.location.href)) window.history.replaceState(window.history.state, "", "/settings/plugins-settings");
        setSettingsInitialSection("plugins-settings");
        setActiveRoute("settings");
      } else if (!isQuickChatWindow && !isThreadWindow && window.location.pathname === "/profile") {
        setActiveRoute("profile");
      } else if (!isQuickChatWindow && !isThreadWindow && window.location.pathname === "/settings/profile") {
        setSettingsInitialSection("profile");
        setActiveRoute("settings");
      } else if (!isQuickChatWindow && !isThreadWindow && parseChatgptConversationLocation(window.location.href)) {
        setChatHistoryLocation(window.location.href);
        setActiveRoute("chatgpt-thread");
      } else if (parseSitesLocation(window.location.href)) setActiveRoute("sites");
      else if (!isQuickChatWindow && !isThreadWindow && parsePluginDirectoryLocation(window.location.href)) setActiveRoute("plugins");
      else {
        const id = !isQuickChatWindow && !isThreadWindow ? parseLibraryFileLocation(window.location.href) : null;
        if (id) {
          setLibraryFileId(id);
          setActiveRoute("library-file");
        } else if (!isQuickChatWindow && !isThreadWindow && parseLibraryLocation(window.location.href)) {
          setLibraryCleanupTab(null);
          setActiveRoute("library");
        } else if (["sites", "library", "library-file", "plugins", "chatgpt-thread", "profile"].includes(activeRouteRef.current)
          || (activeRouteRef.current === "settings" && wasPluginManagement)) setActiveRoute("home");
      }
    };
    window.addEventListener("popstate", restorePageRoute);
    return () => window.removeEventListener("popstate", restorePageRoute);
  }, [isQuickChatWindow, isThreadWindow, setActiveRoute]);
  useEffect(() => {
    if (((activeRoute !== "library" || libraryCleanupTab) && parseLibraryLocation(window.location.href))
      || (activeRoute !== "library-file" && parseLibraryFileLocation(window.location.href))) {
      window.history.replaceState(window.history.state, "", libraryLocationUrl(window.location.href, null));
    }
    const url = new URL(window.location.href);
    if (!isQuickChatWindow && !isThreadWindow) {
      if (activeRoute === "settings" && /^\/settings\/plugins-settings(?:\/|$)/.test(url.pathname) && !parsePluginManagementLocation(url)) {
        url.pathname = "/settings/plugins-settings";
        url.search = "";
        url.hash = "";
        window.history.replaceState(window.history.state, "", url.pathname);
      }
      if (activeRoute !== "settings" && parsePluginManagementLocation(url)) {
        url.pathname = "/";
        for (const key of ["hostId", "pluginName", "marketplacePath", "remoteMarketplaceName", "tab"]) url.searchParams.delete(key);
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
      }
      pluginManagementLocationRef.current = activeRoute === "settings" && Boolean(parsePluginManagementLocation(url));
      if (activeRoute === "profile" && url.pathname !== "/profile") {
        url.pathname = "/profile";
        url.search = "";
        url.hash = "";
        window.history.replaceState(window.history.state, "", url.pathname);
      } else if (activeRoute !== "profile" && url.pathname === "/profile") {
        url.pathname = "/";
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
      } else if (activeRoute !== "settings" && url.pathname === "/settings/profile") {
        url.pathname = "/";
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
      }
      if (activeRoute === "plugins" && !parsePluginDirectoryLocation(url)) {
        url.pathname = "/plugins";
        url.search = "";
        url.hash = "";
        window.history.replaceState(window.history.state, "", url.pathname);
      } else if (activeRoute !== "plugins" && parsePluginDirectoryLocation(url)) {
        url.pathname = "/";
        for (const key of ["directoryTab", "category", "search", "hostId", "pluginName", "marketplacePath", "remoteMarketplaceName", "mode", "breadcrumb"]) {
          url.searchParams.delete(key);
        }
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
      }
    }
    if (activeRoute === "sites" && !parseSitesLocation(url)) {
      url.pathname = "/sites";
      url.searchParams.delete("view");
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    } else if (activeRoute !== "sites" && parseSitesLocation(url)) {
      url.pathname = "/";
      url.searchParams.delete("view");
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, [activeRoute, libraryCleanupTab, isQuickChatWindow, isThreadWindow]);
  useEffect(() => {
    if (activeRoute === "code-review") {
      const hash = remotePullRequestUrl ? `#${new URLSearchParams({ pullRequest: remotePullRequestUrl })}` : "";
      window.history.replaceState(null, "", `/code-review${hash}`);
    } else if (window.location.pathname === "/code-review") window.history.replaceState(null, "", "/");
  }, [activeRoute, remotePullRequestUrl]);
  const deepLinkRouteRef = useRef({ route: activeRoute, revision: 0 });
  if (deepLinkRouteRef.current.route !== activeRoute) {
    deepLinkRouteRef.current = { route: activeRoute, revision: deepLinkRouteRef.current.revision + 1 };
  }
  const [pluginDirectoryMode, setPluginDirectoryMode] = useState<"installed" | "browse">("installed");
  const [routeHistoryVersion, setRouteHistoryVersion] = useState(0);
  const routeHistoryRef = useRef<{ entries: MainViewRoute[]; index: number }>({
    entries: ["home"],
    index: 0,
  });
  const navigatingRouteHistoryRef = useRef(false);
  useEffect(() => {
    if (navigatingRouteHistoryRef.current) {
      navigatingRouteHistoryRef.current = false;
      return;
    }
    // A direct file address is scoped to this visit and must not be replayed from shell history.
    if (activeRoute === "library-file") return;
    const history = routeHistoryRef.current;
    if (history.entries[history.index] === activeRoute) return;
    history.entries = [...history.entries.slice(0, history.index + 1), activeRoute];
    history.index = history.entries.length - 1;
    setRouteHistoryVersion((version) => version + 1);
  }, [activeRoute]);
  const { canGoBack, canGoForward } = useMemo(() => {
    if (activeRoute === "library-file") return { canGoBack: true, canGoForward: false };
    const history = routeHistoryRef.current;
    return {
      canGoBack: (activeRoute === "library" && !libraryCleanupTab && libraryNavigation?.canGoBack) || (activeRoute === "sites" && sitesNavigation?.canGoBack) || (activeRoute === "plugins" && pluginDirectoryNavigation?.canGoBack) || (activeRoute === "settings" && parsePluginManagementLocation(window.location.href) && pluginManagementNavigation?.canGoBack) || history.index > 0,
      canGoForward: (activeRoute === "library" && !libraryCleanupTab && libraryNavigation?.canGoForward) || (activeRoute === "sites" && sitesNavigation?.canGoForward) || (activeRoute === "plugins" && pluginDirectoryNavigation?.canGoForward) || (activeRoute === "settings" && parsePluginManagementLocation(window.location.href) && pluginManagementNavigation?.canGoForward) || history.index < history.entries.length - 1,
    };
  }, [routeHistoryVersion, activeRoute, libraryCleanupTab, libraryNavigation, sitesNavigation, pluginDirectoryNavigation, pluginManagementNavigation]);
  const navigateRouteHistory = useCallback((direction: -1 | 1): void => {
    if (activeRouteRef.current === "settings" && parsePluginManagementLocation(window.location.href)) {
      const navigation = pluginManagementNavigationRef.current;
      if (direction < 0 ? navigation?.canGoBack : navigation?.canGoForward) {
        const apply = () => { if (direction < 0) navigation!.goBack(); else navigation!.goForward(); };
        if (personalizationNavigationGuardRef.current?.(apply) === false) return;
        apply();
        return;
      }
    }
    if (activeRouteRef.current === "library-file") {
      if (direction < 0) closeLibraryFile();
      return;
    }
    if (activeRouteRef.current === "plugins") {
      const navigation = pluginDirectoryNavigationRef.current;
      if (direction < 0 ? navigation?.canGoBack : navigation?.canGoForward) {
        if (direction < 0) navigation!.goBack(); else navigation!.goForward();
        return;
      }
    }
    if (activeRouteRef.current === "sites") {
      const navigation = sitesNavigationRef.current;
      if (direction < 0 ? navigation?.canGoBack : navigation?.canGoForward) {
        if (direction < 0) navigation!.back(); else navigation!.forward();
        return;
      }
    }
    if (activeRouteRef.current === "library") {
      const navigation = libraryNavigationRef.current;
      if (direction < 0 ? navigation?.canGoBack : navigation?.canGoForward) {
        if (direction < 0) navigation!.back(); else navigation!.forward();
        return;
      }
    }
    const history = routeHistoryRef.current;
    const nextIndex = history.index + direction;
    if (nextIndex < 0 || nextIndex >= history.entries.length) return;
    if (personalizationNavigationGuardRef.current?.(() => navigateRouteHistory(direction)) === false) return;
    navigatingRouteHistoryRef.current = true;
    history.index = nextIndex;
    setRouteHistoryVersion((version) => version + 1);
    setActiveRoute(history.entries[nextIndex]);
  }, [closeLibraryFile, setActiveRoute]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window !== "undefined" && window.innerWidth <= 960) {
      return true;
    }
    return false;
  });

  // 960px 官方响应式侧边栏折叠机制 (对应官方 app-initial:1351772 zIt: window.innerWidth <= 960)
  useEffect(() => {
    let prevWidth = window.innerWidth;
    const handleResize = () => {
      const currentWidth = window.innerWidth;
      if (currentWidth <= 960 && prevWidth > 960) {
        setSidebarCollapsed(true);
      } else if (currentWidth > 960 && prevWidth <= 960) {
        setSidebarCollapsed(false);
      }
      prevWidth = currentWidth;
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);
  const [activitySession, setActivitySession] = useState<ActivitySession | null>(null);
  const [activityCalendarDay, setActivityCalendarDay] = useState(0);
  const [activityArchive, setActivityArchive] = useState<{
    scope: string;
    generation: number;
    targets: ThreadSummary[];
  } | null>(null);
  const [activityPriorityVisible, setActivityPriorityVisible] = useState(() => localStorage.getItem(ACTIVITY_PRIORITY_KEY) !== "false");
  const [activityPinnedVisible, setActivityPinnedVisible] = useState(() => localStorage.getItem(ACTIVITY_PINNED_KEY) === "true");
  const [activityScheduledVisible, setActivityScheduledVisible] = useState(() => localStorage.getItem(ACTIVITY_SCHEDULED_KEY) === "true");
  const [activityScheduleRevision, setActivityScheduleRevision] = useState(0);
  const refreshActivitySchedule = useCallback(() => setActivityScheduleRevision(value => value + 1), []);
  const [activityScheduleCatalog, setActivityScheduleCatalog] = useState<{
    scope: string; ids: ReadonlySet<string>; unread: ReadonlySet<string> | null;
  } | null>(null);
  const activityExclusionsRef = useRef<ReadonlySet<string>>(new Set());
  const activityScheduleIdsRef = useRef<ReadonlySet<string> | null>(null);
  const activityScheduleUnreadRef = useRef<ReadonlySet<string> | null>(null);
  const activityPriorityVisibleRef = useRef(activityPriorityVisible);
  const updateActivityPriority = useCallback((visible: boolean) => {
    activityPriorityVisibleRef.current = visible;
    setActivityPriorityVisible(visible);
    if (!visible) setActivityArchive(null);
  }, []);
  const toggleActivityPriority = useCallback(() => {
    const visible = !activityPriorityVisibleRef.current;
    localStorage.setItem(ACTIVITY_PRIORITY_KEY, String(visible));
    updateActivityPriority(visible);
  }, [updateActivityPriority]);
  const toggleActivityPinned = useCallback(() => {
    const visible = !activityPinnedVisible;
    localStorage.setItem(ACTIVITY_PINNED_KEY, String(visible));
    setActivityPinnedVisible(visible);
  }, [activityPinnedVisible]);
  const toggleActivityScheduled = useCallback(() => {
    if (activityScheduleIdsRef.current === null) return;
    const visible = !activityScheduledVisible;
    localStorage.setItem(ACTIVITY_SCHEDULED_KEY, String(visible));
    setActivityScheduledVisible(visible);
  }, [activityScheduledVisible]);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.storageArea !== localStorage) return;
      if (event.key === ACTIVITY_PRIORITY_KEY || event.key === null) {
        updateActivityPriority(event.newValue !== "false");
      }
      if (event.key === ACTIVITY_PINNED_KEY || event.key === null) setActivityPinnedVisible(event.newValue === "true");
      if (event.key === ACTIVITY_SCHEDULED_KEY || event.key === null) setActivityScheduledVisible(event.newValue === "true");
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [updateActivityPriority]);
  const activitySessionRef = useRef<ActivitySession | null>(null);
  const activityGenerationRef = useRef(0);
  const activityScopeRef = useRef("");
  const [showRightDrawer, setShowRightDrawer] = useState<boolean>(false);
  const showRightDrawerRef = useRef<boolean>(showRightDrawer);
  showRightDrawerRef.current = showRightDrawer;
  const [showTerminal, setShowTerminal] = useState<boolean>(false);
  const [bottomPanelVisible, setBottomPanelVisible] = useState(false);
  const [bottomPanelLauncherVisible, setBottomPanelLauncherVisible] = useState<boolean | null>(null);
  const [bottomPanelLauncherSaving, setBottomPanelLauncherSaving] = useState(false);
  const bottomPanelLauncherPending = useRef(false);
  const bottomPanelMenuPending = useRef(false);
  const canShowBottomPanelLauncher = !isQuickChatWindow && (activeRoute === "home" || activeRoute === "thread");
  const [terminalPanelRequest, setTerminalPanelRequest] = useState<TerminalPanelRequest | null>(null);
  const requestTerminalPanel = (action: TerminalPanelRequest["action"]) => {
    if (isCloudChatRoute) return;
    setTerminalPanelRequest({ action });
    setShowTerminal(true);
  };
  const [terminalTargetCwd, setTerminalTargetCwd] = useState<string | null>(null);
  const [pendingEnvironmentAction, setPendingEnvironmentAction] = useState<EnvironmentActionRunRequest | null>(null);
  const environmentActionScopeRef = useRef("");
  const environmentActionWaiter = useRef<{ id: string; sessionId: string; scope: string; resolve: () => void; reject: (error: Error) => void } | null>(null);
  const environmentActionRunner = useRef<((index: number) => boolean) | null>(null);
  const [environmentTarget, setEnvironmentTarget] = useState<{ id: string; cwd: string; configPath: string | null; edit?: boolean }>();
  const runEnvironmentAction = useCallback((request: EnvironmentActionRunRequest): Promise<void> => {
    if (environmentActionWaiter.current) return Promise.reject(Error("已有操作正在连接终端，请稍候。"));
    return new Promise((resolve, reject) => {
      environmentActionWaiter.current = { id: request.id, sessionId: request.sessionId, scope: environmentActionScopeRef.current, resolve, reject };
      setTerminalTargetCwd(request.cwd);
      setPendingEnvironmentAction(request);
      setShowTerminal(true);
    });
  }, []);
  const handleEnvironmentActionResult = useCallback((id: string, error?: string) => {
    const waiter = environmentActionWaiter.current;
    if (waiter?.id !== id) return;
    environmentActionWaiter.current = null;
    setPendingEnvironmentAction(current => current?.id === id ? null : current);
    if (waiter.scope !== environmentActionScopeRef.current) {
      void tauriInvoke("terminal_close", { sessionId: waiter.sessionId }).catch(() => {});
      waiter.reject(Error("操作上下文已变化，已取消等待中的终端操作。"));
    } else if (error) waiter.reject(Error(error)); else waiter.resolve();
  }, []);
  const terminalWasOpened = useRef(false);
  if (showTerminal) terminalWasOpened.current = true;
  const [pendingTermCommand, setPendingTermCommand] = useState<{
    id: number;
    command: string;
    cwd?: string;
  } | null>(null);
  const handleTerminalCommandHandled = useCallback((id: number) => {
    setPendingTermCommand((current) => current?.id === id ? null : current);
  }, []);
  const [selectedPreviewFile, setSelectedPreviewFile] = useState<string | null>(null);
  const [recentFilesByWorkspace, setRecentFilesByWorkspace] = useState<Record<string, RecentFile[]>>({});
  const explicitFileScopeRef = useRef<{ cwd: string; path: string; root: string } | null>(null);

  // App-Server & Config State
  const [appServerStatus, setAppServerStatus] = useState<AppServerStatus>({
    connected: false,
    connecting: true,
    binaryPath: "codex",
    appServerVersion: null,
    userAgent: null,
    lastError: null,
  });
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const modelCatalogRevisionRef = useRef(0);
  useEffect(() => () => { modelCatalogRevisionRef.current += 1; }, []);
  const seenConfigWarningsRef = useRef<Set<string> | null>(null);
  const seenSessionWarningsRef = useRef<Set<string>>(new Set());
  const [modelProviderCatalog, setModelProviderCatalog] = useState<ModelProviderCatalogSnapshot>({
    providers: [{ id: "openai", name: "OpenAI", baseUrl: null, isBuiltin: true, canEdit: false, settingsType: "openai" }],
    defaultProviderId: "openai",
    managedProviderId: null,
    canChangeDefault: true,
    source: "config",
  });
  const modelProviderCatalogRef = useRef(modelProviderCatalog);
  modelProviderCatalogRef.current = modelProviderCatalog;
  const [temporaryModelProvider, setTemporaryModelProvider] = useState<string | null>(null);
  const [temporaryCustomProviders, setTemporaryCustomProviders] = useState<TemporaryCustomModelProvider[]>([]);
  const [tempProviderDialogOpen, setTempProviderDialogOpen] = useState(false);
  const [editingTempProviderId, setEditingTempProviderId] = useState<string | null>(null);
  const temporaryCustomProvidersRef = useRef<TemporaryCustomModelProvider[]>([]);
  temporaryCustomProvidersRef.current = temporaryCustomProviders;
  const mergedModelProviders = useMemo(
    () => [
      ...modelProviderCatalog.providers,
      ...temporaryCustomProviders.map(toTemporaryProviderSummary),
    ],
    [modelProviderCatalog.providers, temporaryCustomProviders]
  );
  const modelProviderRevisionRef = useRef(0);
  useEffect(() => () => { modelProviderRevisionRef.current += 1; }, []);
  const providerResolution = useMemo(
    () =>
      resolveEffectiveModelProvider({
        temporaryProviderId: temporaryModelProvider,
        defaultProviderId: modelProviderCatalog.defaultProviderId,
        managedProviderId: modelProviderCatalog.managedProviderId,
      }),
    [temporaryModelProvider, modelProviderCatalog.defaultProviderId, modelProviderCatalog.managedProviderId]
  );
  const activeTemporaryCustomProvider = useMemo(
    () =>
      providerResolution.isTemporary
        ? temporaryCustomProviders.find((p) => p.id === providerResolution.effectiveProviderId) ?? null
        : null,
    [providerResolution.effectiveProviderId, providerResolution.isTemporary, temporaryCustomProviders]
  );
  const activeTemporaryCustomProviderRef = useRef<TemporaryCustomModelProvider | null>(null);
  activeTemporaryCustomProviderRef.current = activeTemporaryCustomProvider;
  const temporaryModelProviderRef = useRef<string | null>(null);
  temporaryModelProviderRef.current = providerResolution.isTemporary ? providerResolution.effectiveProviderId : null;
  const modelListProviderRef = useRef<string | null>(null);
  const [, setConfigOverview] = useState<CodexConfigOverview | null>(null);

  // Workspaces & Git State
  const [workspaces, setWorkspaces] = useState<WorkspaceRootItem[]>([]);
  const [gitStatus, setGitStatus] = useState<GitStatusInfo | null>(null);
  const [gitBranches, setGitBranches] = useState<string[]>([]);
  const [gitCommits, setGitCommits] = useState<GitCommitInfo[]>([]);
  const [gitContextCwd, setGitContextCwd] = useState<string | null>(null);

  // Code Review
  const [reviewBusy, setReviewBusy] = useState(false);
  const appearanceState = useAppearancePreferences();
  const keyboardState = useKeyboardPreferences();
  const keyboardBindingsRef = useRef(keyboardState.bindings);
  keyboardBindingsRef.current = keyboardState.bindings;
  const keyboardNumberTargetRef = useRef(keyboardState.primaryNumberShortcutTarget);
  keyboardNumberTargetRef.current = keyboardState.primaryNumberShortcutTarget;
  const [composerEnterBehavior, setComposerEnterBehavior] = useState<ComposerEnterBehavior>("enter");
  const [composerEnterSaving, setComposerEnterSaving] = useState(true);
  const [composerEnterError, setComposerEnterError] = useState<string | null>(null);
  const composerEnterRevisionRef = useRef(0);
  const composerEnterPendingRef = useRef(true);
  const [followUpMode, setFollowUpMode] = useState<FollowUpMode>("steer");
  const [followUpSaving, setFollowUpSaving] = useState(true);
  const [followUpError, setFollowUpError] = useState("");
  const followUpPendingRef = useRef(true);
  const [contextUsageVisible, setContextUsageVisible] = useState(false);
  const [contextUsageSaving, setContextUsageSaving] = useState(true);
  const [contextUsageError, setContextUsageError] = useState("");
  const contextUsagePendingRef = useRef(true);
  const [appLocaleOverride, setAppLocaleOverride] = useState<string | null>(null);
  const [appLocaleSaving, setAppLocaleSaving] = useState(true);
  const [appLocaleError, setAppLocaleError] = useState("");
  const appLocalePendingRef = useRef(true);
  const [confirmBeforeClose, setConfirmBeforeClose] = useState<ConfirmBeforeCloseMode>("keyboardOnly");
  const [confirmBeforeCloseSaving, setConfirmBeforeCloseSaving] = useState(true);
  const [confirmBeforeCloseError, setConfirmBeforeCloseError] = useState("");
  const confirmBeforeClosePendingRef = useRef(true);
  const confirmBeforeCloseRef = useRef<ConfirmBeforeCloseMode>("keyboardOnly");
  confirmBeforeCloseRef.current = confirmBeforeClose;
  const [windowCloseBehavior, setWindowCloseBehavior] = useState<"minimizeToTray" | "minimize" | "exit">("minimizeToTray");
  const [windowCloseBehaviorSaving, setWindowCloseBehaviorSaving] = useState(false);
  const [windowCloseBehaviorError, setWindowCloseBehaviorError] = useState("");
  const windowCloseBehaviorRef = useRef<"minimizeToTray" | "minimize" | "exit">("minimizeToTray");
  windowCloseBehaviorRef.current = windowCloseBehavior;
  const [windowCloseConfirmOpen, setWindowCloseConfirmOpen] = useState(false);
  const [windowCloseDontAskAgain, setWindowCloseDontAskAgain] = useState(false);
  const [windowCloseSubmitting, setWindowCloseSubmitting] = useState(false);
  const allowWindowCloseRef = useRef(false);
  const [themedDialog, setThemedDialog] = useState<ThemedDialogRequest | null>(null);
  const [themedDialogInput, setThemedDialogInput] = useState("");
  const themedDialogRef = useRef<ThemedDialogRequest | null>(null);
  themedDialogRef.current = themedDialog;
  const themedDialogInputRef = useRef("");
  themedDialogInputRef.current = themedDialogInput;

  const closeThemedDialog = useCallback((confirmed: boolean) => {
    const current = themedDialogRef.current;
    if (!current) return;
    themedDialogRef.current = null;
    setThemedDialog(null);
    if (current.kind === "confirm") {
      current.resolve(confirmed);
    } else {
      current.resolve(confirmed ? themedDialogInputRef.current : null);
    }
  }, []);

  const requestThemedConfirm = useCallback(
    (options: {
      title: string;
      description?: string;
      confirmLabel?: string;
      cancelLabel?: string;
    }): Promise<boolean> =>
      new Promise<boolean>((resolve) => {
        const previous = themedDialogRef.current;
        if (previous) {
          if (previous.kind === "confirm") previous.resolve(false);
          else previous.resolve(null);
        }
        const next: ThemedDialogRequest = { kind: "confirm", ...options, resolve };
        themedDialogRef.current = next;
        setThemedDialog(next);
      }),
    [],
  );

  const requestThemedPrompt = useCallback(
    (options: {
      title: string;
      description?: string;
      placeholder?: string;
      initialValue?: string;
      confirmLabel?: string;
      cancelLabel?: string;
    }): Promise<string | null> =>
      new Promise<string | null>((resolve) => {
        const previous = themedDialogRef.current;
        if (previous) {
          if (previous.kind === "confirm") previous.resolve(false);
          else previous.resolve(null);
        }
        const initial = options.initialValue ?? "";
        themedDialogInputRef.current = initial;
        setThemedDialogInput(initial);
        const next: ThemedDialogRequest = { kind: "prompt", ...options, resolve };
        themedDialogRef.current = next;
        setThemedDialog(next);
      }),
    [],
  );

  useEffect(() => {
    return () => {
      const current = themedDialogRef.current;
      if (!current) return;
      themedDialogRef.current = null;
      if (current.kind === "confirm") current.resolve(false);
      else current.resolve(null);
    };
  }, []);
  const [defaultWorkspaceFullView, setDefaultWorkspaceFullView] = useState(false);
  const [defaultWorkspaceFullViewReady, setDefaultWorkspaceFullViewReady] = useState(false);
  const [defaultWorkspaceFullViewSaving, setDefaultWorkspaceFullViewSaving] = useState(true);
  const [defaultWorkspaceFullViewError, setDefaultWorkspaceFullViewError] = useState("");
  const defaultWorkspaceFullViewPendingRef = useRef(true);
  const [enabledReasoningEfforts, setEnabledReasoningEfforts] = useState<string[]>([...DEFAULT_ENABLED_REASONING_EFFORTS]);
  const [enabledReasoningEffortsSaving, setEnabledReasoningEffortsSaving] = useState(false);
  const [enabledReasoningEffortsError, setEnabledReasoningEffortsError] = useState("");
  const [composerSpellCheck, setComposerSpellCheck] = useState(true);
  const [composerSpellCheckSaving, setComposerSpellCheckSaving] = useState(false);
  const [composerSpellCheckError, setComposerSpellCheckError] = useState("");
  const [focusCompletedResponses, setFocusCompletedResponses] = useState(true);
  const focusCompletedResponsesRef = useRef(true);
  focusCompletedResponsesRef.current = focusCompletedResponses;
  const [focusCompletedResponsesSaving, setFocusCompletedResponsesSaving] = useState(false);
  const [focusCompletedResponsesError, setFocusCompletedResponsesError] = useState("");
  const [collapseTestFiles, setCollapseTestFiles] = useState(false);
  const [collapseTestFilesSaving, setCollapseTestFilesSaving] = useState(false);
  const [collapseTestFilesError, setCollapseTestFilesError] = useState("");
  const [workbenchChatSession, setWorkbenchChatSession] = useState(0);
  const appliedFullViewSessionRef = useRef(-1);
  const [reviewLastResult, setReviewLastResult] = useState<string | null>(null);
  const [reviewRuns, setReviewRuns] = useState<ReviewRun[]>([]);
  const [selectedReviewFinding, setSelectedReviewFinding] = useState<ModelReviewComment | null>(null);
  const [previewRequestId, setPreviewRequestId] = useState(0);
  const [previewLine, setPreviewLine] = useState<number>();
  const [previewLineRange, setPreviewLineRange] = useState<{ start: number; end?: number } | null>(null);
  const [directoryReveal, setDirectoryReveal] = useState<{ cwd: string; root?: string; path: string } | null>(null);
  const skillFilePreviewHandlerRef = useRef<((path: string) => Promise<boolean>) | null>(null);
  const registerSkillFilePreviewHandler = useCallback((handler: ((path: string) => Promise<boolean>) | null) => {
    skillFilePreviewHandlerRef.current = handler;
  }, []);
  const handleOpenSkillFile = useCallback(async (path: string): Promise<boolean> => {
    flushSync(() => {
      setSelectedReviewFinding(null);
      setSelectedPreviewFile(null);
      setPreviewLine(undefined);
      setPreviewLineRange(null);
      setShowRightDrawer(true);
    });
    return await skillFilePreviewHandlerRef.current?.(path) ?? false;
  }, []);
  const openPreviewFile = useCallback((filePath: string, line?: number, endLine?: number) => {
    const trimmed = filePath.trim();
    const isAbsolute = /^(?:[a-zA-Z]:[\\/]|\\\\|\/)/.test(trimmed);
    const baseCwd =
      (typeof activeThreadCwdRef !== "undefined" ? activeThreadCwdRef.current : "") ||
      (typeof activeWorkspacePathRef !== "undefined" ? activeWorkspacePathRef.current : "");
    const resolvedPath = !isAbsolute && baseCwd ? joinFsPath(baseCwd, trimmed.replace(/^\.[\\/]/, "")) : trimmed;
    setSelectedReviewFinding(null);
    setSelectedPreviewFile(resolvedPath);
    setPreviewLine(line);
    if (typeof setPreviewLineRange === "function") {
      setPreviewLineRange(
        line !== undefined
          ? { start: line, end: endLine !== undefined && endLine >= line ? endLine : line }
          : null
      );
    }
    setPreviewRequestId(current => current + 1);
    setShowRightDrawer(true);
  }, []);
  const reviewResultsRef = useRef<ReturnType<typeof createReviewResults> | null>(null);
  if (!reviewResultsRef.current) reviewResultsRef.current = createReviewResults(setReviewRuns);
  const reviewStartPendingRef = useRef(false);
  const [reviewDiffTarget, setReviewDiffTarget] = useState<{ threadId: string; accountIdentity: string; cwd: string; baseBranch: string | null; mergeBase: string | null } | null>(null);
  const [archiveRefreshTick, setArchiveRefreshTick] = useState<number>(0);

  // Windows sandbox readiness（windowsSandbox/*）
  const [sandboxNotice, setSandboxNotice] = useState<string | null>(null);
  const [sandboxSettingUp, setSandboxSettingUp] = useState(false);

  // Threads, Pinned, Hints & Conversation State
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [chatHistoryReady, setChatHistoryReady] = useState(false);
  const [sidebarCreatedThread, setSidebarCreatedThread] = useState<Pick<ThreadSummary, "id" | "cwd" | "projectId"> | null>(null);
  const pendingNewThreadProjectRef = useRef<SidebarLocalProject | null>(null);
  const pendingProjectlessRef = useRef(false);
  const homeProjectlessPrefRef = useRef(false);
  const [, setHomeProjectlessTick] = useState(0);
  const persistHomeProjectless = useCallback((next: boolean) => {
    homeProjectlessPrefRef.current = next;
    void tauriInvoke("desktop_state_set", { key: HOME_PROJECTLESS_KEY, value: next }).catch(() => {});
  }, []);
  const [pinnedThreadIds, setPinnedThreadIds] = useState<string[]>([]);
  const threadPinRevisionRef = useRef(0);
  const [pinnedProjectIds, setPinnedProjectIds] = useState<string[] | null>(null);
  const projectPinRevisionRef = useRef(0);
  const projectPinPendingRef = useRef(false);
  const [projectAppearances, setProjectAppearances] = useState<Record<string, ProjectAppearance>>({});
  const projectAppearanceRevisionRef = useRef(0);
  const [workspaceHints, setWorkspaceHints] = useState<Record<string, string>>({});
  const [sidebarProjectMembership, setSidebarProjectMembership] = useState<SidebarProjectMembership>({
    threadProjectAssignments: {}, projectlessThreadIds: [], workspaceProjectAssignments: {},
  });
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [threadScheduleTask, setThreadScheduleTask] = useState<{ id: string; threadId: string } | null>(null);
  const threadScheduleTrigger = useRef<HTMLButtonElement | null>(null);
  const showThreadSchedule = activeRoute === "thread" && threadScheduleTask?.threadId === activeThreadId;
  const [activeTurnId, setActiveTurnId] = useState<string | null>(null);
  const [turns, setTurns] = useState<TurnData[]>([]);
  const turnsRef = useRef<TurnData[]>(turns);
  turnsRef.current = turns;
  const [showScrollToBottom, setShowScrollToBottom] = useState<boolean>(false);
  const [pendingPlanConfirmation, setPendingPlanConfirmation] = useState<PendingPlanConfirmation | null>(null);
  const terminalStdinBuffersRef = useRef<Map<string, string>>(new Map());
  const [turnsCursor, setTurnsCursor] = useState<string | null>(null);
  const [hasMoreTurns, setHasMoreTurns] = useState<boolean>(false);
  const [loadingEarlierTurns, setLoadingEarlierTurns] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const threadRequestRef = useRef(0);
  const threadHistoryBufferRef = useRef(new ThreadHistoryBuffer());
  const replayThreadNotificationRef = useRef<(payload: any) => void>(() => {});
  const navigationRequestRef = useRef(0);
  const turnLifecycleRef = useRef(0);
  const finishedTurnIdsRef = useRef(new Set<string>());
  const earlierRequestRef = useRef(false);
  const followTimelineRef = useRef(true);
  const prependScrollRef = useRef<{ height: number; top: number } | null>(null);
  const turnsCursorRef = useRef<string | null>(null);
  turnsCursorRef.current = turnsCursor;
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [pendingRequests, setPendingRequests] = useState<PendingServerRequest[]>([]);
  const pendingRequestsRef = useRef(pendingRequests);
  pendingRequestsRef.current = pendingRequests;
  const pendingRequestRevisionRef = useRef(0);
  const respondingRequestsRef = useRef(new Set<string>());
  const steerSendPendingRef = useRef(new Set<string>());
  const sendStartPendingRef = useRef(new Set<number>());
  const [requestResponses, setRequestResponses] = useState<Record<string, RequestResponseState>>({});
  // ── Unit P14: Subagents store, per-parent workbench tabs & main-view breadcrumb state ──
  const [childThreadsStore, setChildThreadsStore] = useState<SubagentStore>({});
  const childThreadsStoreRef = useRef<SubagentStore>({});
  childThreadsStoreRef.current = childThreadsStore;
  const [subagentDiscoveryCompleteFor, setSubagentDiscoveryCompleteFor] = useState<string | null>(null);
  const [subagentLoadingIds, setSubagentLoadingIds] = useState<string[]>([]);
  const subagentHydratingRef = useRef<Set<string>>(new Set());
  const fetchedSubagentMetaIdsRef = useRef<Set<string>>(new Set());
  const [backgroundAgentTabsByParent, setBackgroundAgentTabsByParent] = useState<
    Record<string, BackgroundAgentTabRecord[]>
  >({});
  const backgroundAgentTabsByParentRef = useRef(backgroundAgentTabsByParent);
  backgroundAgentTabsByParentRef.current = backgroundAgentTabsByParent;
  const [activeBackgroundAgentId, setActiveBackgroundAgentId] = useState<string | null>(null);
  const [backgroundAgentFocusToken, setBackgroundAgentFocusToken] = useState<number>(0);
  const [selectedSubagentPanelId, setSelectedSubagentPanelId] = useState<string | null>(null);
  const [selectedSubagentPanelName, setSelectedSubagentPanelName] = useState<string | null>(null);
  const [activeThreadSubagentParentId, setActiveThreadSubagentParentId] = useState<string | null>(null);
  const [activeThreadSubagentRecord, setActiveThreadSubagentRecord] = useState<{
    threadId: string;
    displayName: string;
    role: string | null;
    status: string;
    canInteract: boolean;
    isClosed: boolean;
  } | null>(null);
  const derivedSubagentRowsRef = useRef<SubagentRow[]>([]);
  const knownSubagentRowMetaRef = useRef<
    Map<
      string,
      {
        canInteract: boolean;
        isClosed: boolean;
        parentThreadId: string | null;
        displayName: string;
        role: string | null;
        status: string;
      }
    >
  >(new Map());
  const [threadUsage, setThreadUsage] = useState<{ threadId: string; usage: TokenUsageSnapshot | null } | null>(null);
  // ── Unit P13: Multi-tab Side Chats store, persisted discovery & focus state ──
  const [sideChatStore, setSideChatStore] = useState<SideChatStoreState>(createEmptySideChatStore);
  const sideChatStoreRef = useRef<SideChatStoreState>(sideChatStore);
  sideChatStoreRef.current = sideChatStore;
  const [attachedSideChatsByParent, setAttachedSideChatsByParent] = useState<Record<string, ThreadSummary[]>>({});
  const attachedSideChatsByParentRef = useRef<Record<string, ThreadSummary[]>>(attachedSideChatsByParent);
  attachedSideChatsByParentRef.current = attachedSideChatsByParent;
  const [sideChatsLoadingByParent, setSideChatsLoadingByParent] = useState<Record<string, boolean>>({});
  const [sideChatsErrorByParent, setSideChatsErrorByParent] = useState<Record<string, string | null>>({});
  const [sideChatFocusToken, setSideChatFocusToken] = useState<number>(0);
  const sideChatDiscoverySeqRef = useRef<Record<string, number>>({});
  const knownSideChatIdsRef = useRef<Set<string>>(new Set());
  const consumedSideChatHashRef = useRef<string | null>(null);
  const tokenUsage = threadUsage?.threadId === activeThreadId ? threadUsage.usage : null;
  const [planSteps, setPlanSteps] = useState<Array<{ step: string; status: string }>>([]);
  const [planExplanation, setPlanExplanation] = useState<string | null>(null);
  const [turnDiffFiles, setTurnDiffFiles] = useState<
    Array<{ path: string; kind: string; diff: string; additions: number; deletions: number }>
  >([]);
  const [accountInfo, setAccountInfo] = useState<AccountReadResult | null>(null);
  const [shareThreadId, setShareThreadId] = useState<string | null>(null);
  const [shareAvailable, setShareAvailable] = useState(false);
  const [shareAccessRevision, setShareAccessRevision] = useState(0);
  const [cloudRecent, setCloudRecent] = useState<{ account: AccountReadResult; revision: number; identity: ServiceIdentity; chats: CloudRecentChat[] } | null>(null);
  const currentCloudRecent = appServerStatus.connected && cloudRecent?.account === accountInfo &&
    cloudRecent?.revision === shareAccessRevision ? cloudRecent : undefined;
  const cloudRecentChats = currentCloudRecent?.chats;
  const cloudRecentChatsRef = useRef(cloudRecentChats);
  cloudRecentChatsRef.current = cloudRecentChats;
  const cloudRecentIdentityRef = useRef(currentCloudRecent?.identity);
  cloudRecentIdentityRef.current = currentCloudRecent?.identity;
  const cloudRecentWritesRef = useRef(new Map<string, AbortController>());
  const cancelCloudRecentWrites = useCallback(() => {
    for (const request of cloudRecentWritesRef.current.values()) request.abort();
    cloudRecentWritesRef.current.clear();
  }, []);
  useEffect(() => {
    if (!appServerStatus.connected || accountInfo?.account?.type !== "chatgpt" || isQuickChatWindow || isThreadWindow) {
      setCloudRecent(null);
      return;
    }
    let pending: AbortController | undefined;
    let identity: ServiceIdentity | undefined;
    let disposed = false;
    const refresh = () => {
      if (disposed) return;
      pending?.abort();
      const request = new AbortController();
      pending = request;
      void (async () => {
        const current = await serviceIdentity(request.signal);
        const expectedAccount = accountInfo.workspaceRouting?.chatgptAccountId;
        if (request.signal.aborted) return;
        if (identity && !sameCloudRecentIdentity(identity, current)) {
          setCloudRecent(null);
          cancelCloudRecentWrites();
        }
        if (expectedAccount && expectedAccount !== current.accountId) return;
        identity = current;
        const chats = await readCloudRecentChats(current, request.signal);
        if (!request.signal.aborted) setCloudRecent({ account: accountInfo, revision: shareAccessRevision, identity: current, chats });
      })().catch(() => {});
    };
    refreshCloudRecentRef.current = refresh;
    refresh();
    window.addEventListener("focus", refresh);
    const listener = tauriListen<{ identity: ServiceIdentity; method: string; hostId: string }>("cloud-app-server:notification", notice => {
      if (notice.hostId === "durable" && sameCloudRecentIdentity(identity, notice.identity) &&
        ["turn/completed", "thread/name/updated", "thread/archived", "thread/unarchived"].includes(notice.method)) refresh();
    });
    return () => {
      disposed = true;
      pending?.abort();
      cancelCloudRecentWrites();
      refreshCloudRecentRef.current = null;
      window.removeEventListener("focus", refresh);
      void listener.then(unlisten => unlisten()).catch(() => {});
    };
  }, [accountInfo, appServerStatus.connected, cancelCloudRecentWrites, isQuickChatWindow, isThreadWindow, shareAccessRevision]);
  useEffect(() => {
    const pending = new AbortController();
    setShareAvailable(false);
    if (appServerStatus.connected) {
      void readShareAccess(pending.signal).then(access => {
        if (!pending.signal.aborted) setShareAvailable(access.gate && access.account !== null);
      }).catch(() => {});
    }
    const listener = tauriListen("chatgpt-service:invalidated", () => {
      if (pending.signal.aborted) return;
      pending.abort(); setShareAvailable(false); setShareThreadId(null);
      setCloudDraft(null);
      setCloudRecent(null);
      cloudRecentChatsRef.current = undefined;
      cloudRecentIdentityRef.current = undefined;
      cancelCloudRecentWrites();
      setPublishedCloudTarget(null);
      if (activeRouteRef.current === "cloud-new-chat") setActiveRoute("cloud-environments");
      if (activeRouteRef.current === "cloud-draft") setActiveRoute(cloudDraftRef.current?.origin === "home" ? "home" : "cloud-environments");
      setShareAccessRevision(value => value + 1);
    });
    return () => { pending.abort(); void listener.then(unlisten => unlisten()).catch(() => {}); };
  }, [appServerStatus.connected, accountInfo, cancelCloudRecentWrites, shareAccessRevision, setActiveRoute]);
  const [showKeyboardShortcuts, setShowKeyboardShortcuts] = useState(false);
  const keyboardShortcutsOpenRef = useRef(showKeyboardShortcuts);
  keyboardShortcutsOpenRef.current = showKeyboardShortcuts;
  const accountReadRequestRef = useRef(0);
  const [rateLimits, setRateLimits] = useState<any>(null);
  const [activeThreadStatus, setActiveThreadStatus] = useState<{
    type: string;
    activeFlags?: string[];
  } | null>(null);
  const [autoReview, setAutoReview] = useState<{
    active: boolean;
    reviewId?: string;
    threadId?: string;
    decision?: string | null;
  } | null>(null);
  const [inboxItems, setInboxItems] = useState<InboxNotificationItem[]>([]);

  // Composer State
  const homePromptRevisionRef = useRef(0);
  const [promptDrafts, setPromptDrafts] = useState<Record<string, string>>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(promptStorageKey) || "{}");
      if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};
      return Object.fromEntries(Object.entries(stored).filter(([key, value]) =>
        (key === "home" || key.startsWith("thread:")) && typeof value === "string"
      )) as Record<string, string>;
    } catch {
      return {};
    }
  });
  const promptDraftKey = activeThreadId ? `thread:${activeThreadId}` : "home";
  const promptInput = promptDrafts[promptDraftKey] ?? "";
  const setThreadPrompt = useCallback((threadId: string | null, update: React.SetStateAction<string>) => {
    const key = threadId ? `thread:${threadId}` : "home";
    if (threadId === null) homePromptRevisionRef.current++;
    setPromptDrafts((previous) => {
      const value = typeof update === "function" ? update(previous[key] ?? "") : update;
      if (value === previous[key] || (!value && !(key in previous))) return previous;
      const next = { ...previous };
      if (value) next[key] = value;
      else delete next[key];
      return next;
    });
  }, []);
  const setPromptInput = useCallback((update: React.SetStateAction<string>) => {
    setThreadPrompt(activeThreadId, update);
  }, [activeThreadId, setThreadPrompt]);
  const moveHomePromptToThread = useCallback((threadId: string) => {
    homePromptRevisionRef.current++;
    setPromptDrafts((previous) => {
      if (!previous.home) return previous;
      const next = { ...previous, [`thread:${threadId}`]: previous.home };
      delete next.home;
      return next;
    });
  }, []);
  const [productMode, setProductMode] = useState<"codex" | "chatgpt">(() => {
    try {
      return localStorage.getItem("codex_product_surface_mode_v1") === "chatgpt" ? "chatgpt" : "codex";
    } catch {
      return "codex";
    }
  });
  const handleChangeProductMode = useCallback((mode: "codex" | "chatgpt") => {
    setProductMode(mode);
    try {
      localStorage.setItem("codex_product_surface_mode_v1", mode);
    } catch {
      // ignore storage errors
    }
  }, []);
  const [permissionModes, setPermissionModes] = useState<Record<string, "custom" | "ask" | "auto" | "full">>({});
  const threadExecutionPoliciesRef = useRef(new Map<string, ExecutionPolicy>());
  const threadExecutionRevisionsRef = useRef(new Map<string, number>());
  const workPermissionRevision = useRef(0);
  const [useWorktree, setUseWorktreeState] = useState<boolean>(false);
  const setUseWorktree = useCallback((value: React.SetStateAction<boolean>) => {
    workPermissionRevision.current++; setUseWorktreeState(value);
  }, []);
  const [planMode, setPlanMode] = useState<boolean>(false);
  const planModeRef = useRef<boolean>(false);
  planModeRef.current = planMode;
  const [composerAttachmentDrafts, setComposerAttachmentDrafts] = useState<Record<string, AttachedFileItem[]>>({});
  const attachmentScopeRef = useRef("home");
  const attachedFiles = composerAttachmentDrafts[attachmentScopeRef.current] ?? [];
  const setScopedAttachedFiles = useCallback((key: string, update: React.SetStateAction<AttachedFileItem[]>) => {
    setComposerAttachmentDrafts((previous) => {
      const current = previous[key] ?? [];
      const nextFiles = typeof update === "function" ? update(current) : update;
      if (nextFiles === current) return previous;
      const next = { ...previous };
      if (nextFiles.length > 0) next[key] = nextFiles;
      else delete next[key];
      return next;
    });
  }, []);
  const setAttachedFiles = useCallback((update: React.SetStateAction<AttachedFileItem[]>) => {
    setScopedAttachedFiles(attachmentScopeRef.current, update);
  }, [setScopedAttachedFiles]);
  const moveHomeAttachmentsToThread = useCallback((threadId: string) => {
    setComposerAttachmentDrafts((previous) => {
      const home = previous.home;
      if (!home?.length) return previous;
      const key = `thread:${threadId}`;
      const next = { ...previous, [key]: mergeAttachmentItems(previous[key] ?? [], home) };
      delete next.home;
      return next;
    });
  }, []);
  const pendingAttachmentSaveRef = useRef<{ threadId: string; clearComposer: boolean; prompt: string; files: AttachedFileItem[] } | null>(null);
  const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});

  // Project Picker Popover on Home Title & AGENTS.md Modal
  const [showHomeProjectPopover, setShowHomeProjectPopover] = useState<boolean>(false);
  const homeProjectTriggerRef = useRef<HTMLButtonElement | null>(null);
  const workspaceSelectionRef = useRef(0);
  const [homeProjectCreateKey, setHomeProjectCreateKey] = useState<string | null>(null);
  const homeProjectCreateKeyRef = useRef(homeProjectCreateKey);
  const homeProjectCreatedRef = useRef<{ key: string; projectId: string; input: string } | null>(null);
  const homeProjectCreateScope = JSON.stringify([accountInfo, navigationRequestRef.current]);
  const homeProjectCreateScopeRef = useRef(homeProjectCreateScope);
  homeProjectCreateKeyRef.current = homeProjectCreateKey;
  useEffect(() => {
    if (activeRoute !== "home" || homeProjectCreateScopeRef.current !== homeProjectCreateScope) {
      homeProjectCreateKeyRef.current = null;
      setHomeProjectCreateKey(null);
      setShowHomeProjectPopover(false);
    }
    homeProjectCreateScopeRef.current = homeProjectCreateScope;
  }, [activeRoute, homeProjectCreateScope]);
  const [agentsMdInfo, setAgentsMdInfo] = useState<{
    found: boolean;
    path: string | null;
    content: string;
  }>({
    found: false,
    path: null,
    content: "",
  });
  const [showAgentsMdModal, setShowAgentsMdModal] = useState<boolean>(false);

  // Workspace Files & Skills for @ / $ / + Mention Autocomplete
  const [workspaceFiles, setWorkspaceFiles] = useState<string[]>([]);
  const [workspaceFileHits, setWorkspaceFileHits] = useState<WorkspaceFileHit[]>([]);
  const [skills, setSkills] = useState<SkillInfoItem[]>([]);
  const [skillsLoading, setSkillsLoading] = useState<boolean>(false);
  const skillsRequestRef = useRef<number>(0);
  const [customPrompts, setCustomPrompts] = useState<CustomPromptItem[]>([]);
  const [composerPlugins, setComposerPlugins] = useState<ContextPluginItem[]>([]);
  const [composerApps, setComposerApps] = useState<ContextAppItem[]>([]);

  // Phase 2, 4, 5: Follow-up Queue, Interactive AskUserInput, Pet Widget & Toolbar
  const [followupQueue, setFollowupQueue] = useState<QueuedFollowupPrompt[]>([]);
  const queueListRequestRef = useRef(0);
  const queueMutationThreadsRef = useRef(new Set<string>());
  const steeredQueueItemsRef = useRef(new Map<string, "accepted" | "unknown">());
  const [queueMutationVersion, setQueueMutationVersion] = useState(0);
  const [queueNotice, setQueueNotice] = useState("");
  const queueBusy = activeThreadId ? queueMutationThreadsRef.current.has(activeThreadId) : false;
  const [userInputAnswers, setUserInputAnswers] = useState<Record<string, string>>({});
  const [showGitMenu, setShowGitMenu] = useState<boolean>(false);
  const [showUsagePopover, setShowUsagePopover] = useState<boolean>(false);
  const [showSessionParamsPopover, setShowSessionParamsPopover] = useState<boolean>(false);
  const [showExportPopover, setShowExportPopover] = useState<boolean>(false);
  const [showSourcesPopover, setShowSourcesPopover] = useState<boolean>(false);
  const [initialWorkbenchTab, setInitialWorkbenchTab] = useState<
    "newTab" | "changes" | "files" | "summary" | "browser" | "sideChat" | "subagents" | "backgroundAgent"
  >("changes");
  const [initialWorkbenchTabKey, setInitialWorkbenchTabKey] = useState<number>(0);
  const openWorkbenchTab = useCallback(
    (
      tab:
        | "newTab"
        | "changes"
        | "files"
        | "summary"
        | "browser"
        | "sideChat"
        | "subagents"
        | "backgroundAgent"
    ) => {
      setInitialWorkbenchTab(tab);
      setInitialWorkbenchTabKey((k) => k + 1);
      setShowRightDrawer(true);
    },
    []
  );
  const [findBarFocusToken, setFindBarFocusToken] = useState<number>(0);
  const [revertConfirmTurnId, setRevertConfirmTurnId] = useState<string | null>(null);
  const [revertSubmitting, setRevertSubmitting] = useState<boolean>(false);
  const activeThreadCwdRef = useRef<string>("");
  const activeWorkspacePathRef = useRef<string>("");
  const [workbenchShortcutRequest, setWorkbenchShortcutRequest] = useState<{ id: string; requestId: number; cwd: string; wasOpen: boolean } | null>(null);
  const workbenchShortcutSequence = useRef(0);
  const [showPopoutModal, setShowPopoutModal] = useState<boolean>(() => window.location.pathname.startsWith("/hotkey-window") || window.location.hash.includes("hotkey-window"));
  const [pinnedSummaryVisible, setPinnedSummaryVisible] = useState<boolean>(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState<SettingsSectionSlug>(() =>
    !isQuickChatWindow && !isThreadWindow && /^\/settings\/plugins-settings(?:\/|$)/.test(window.location.pathname) ? "plugins-settings"
      : !isQuickChatWindow && !isThreadWindow && window.location.pathname === "/settings/profile" ? "profile" : "general-settings");
  const [hooksInitialSelection, setHooksInitialSelection] = useState<HookRuntimeSourceSelection | null>(null);
  const [activeHookStatsDialog, setActiveHookStatsDialog] = useState<TurnHookStats | null>(null);
  const [installedPluginsSummary, setInstalledPluginsSummary] = useState<
    Array<{ id: string; displayName: string; logoPath?: string | null; logoDarkPath?: string | null }>
  >([]);
  const openHooksSettings = useCallback((selection?: HookRuntimeSourceSelection | null) => {
    setHooksInitialSelection(selection ?? null);
    setSettingsInitialSection("hooks-settings");
    setActiveRoute("settings");
  }, []);
  useEffect(() => {
    setActiveHookStatsDialog(null);
  }, [activeThreadId]);
  useEffect(() => {
    if (!appServerStatus.connected || isThreadWindow) {
      setComposerPlugins([]);
      setComposerApps([]);
      return;
    }
    let cancelled = false;
    const roots = workspaces.map((workspace) => workspace.path).filter(Boolean);
    void listInstalledPlugins(roots.length > 0 ? roots : undefined)
      .then((res) => {
        if (cancelled) return;
        const summary: Array<{ id: string; displayName: string; logoPath?: string | null; logoDarkPath?: string | null }> = [];
        const pluginItems: ContextPluginItem[] = [];
        const seen = new Set<string>();
        for (const marketplace of res.marketplaces) {
          for (const plugin of marketplace.plugins) {
            if (!plugin.installed || seen.has(plugin.id)) continue;
            seen.add(plugin.id);
            const displayName = plugin.interface?.displayName?.trim() || plugin.name;
            summary.push({
              id: plugin.id,
              displayName,
              logoPath: plugin.interface?.logoUrl || plugin.interface?.logo || null,
              logoDarkPath: plugin.interface?.logoUrlDark || plugin.interface?.logoDark || null,
            });
            if (plugin.enabled !== false) {
              pluginItems.push({
                id: plugin.id,
                name: displayName,
                description: plugin.interface?.shortDescription || plugin.interface?.longDescription || undefined,
                source: marketplace.interface?.displayName || marketplace.name,
              });
            }
          }
        }
        setInstalledPluginsSummary(summary);
        setComposerPlugins(pluginItems);
      })
      .catch(() => {});

    void listApps({ forceRefetch: false })
      .then((res) => {
        if (cancelled) return;
        const items: ContextAppItem[] = res.data.map((app) => ({
          id: app.id,
          name: app.name,
          description: app.description ?? undefined,
          developer: app.branding?.developer ?? app.appMetadata?.developer ?? null,
          isAccessible: app.isAccessible,
          isEnabled: app.isEnabled,
        }));
        setComposerApps(items);
      })
      .catch(() =>
        listInstalledApps()
          .then((installed) => {
            if (cancelled) return;
            setComposerApps(
              installed.map((app) => ({
                id: app.id,
                name: app.runtimeName?.trim() || app.id,
                isAccessible: app.callable,
                isEnabled: app.enabled,
              }))
            );
          })
          .catch(() => {
            if (!cancelled) setComposerApps([]);
          })
      );
    return () => {
      cancelled = true;
    };
  }, [activeRoute, appServerStatus.connected, appServerStatus.binaryPath, workspaces, isThreadWindow, isQuickChatWindow]);

  // P11 B05: Scan `<CODEX_HOME>/prompts/*.md` on mount & window focus for `/prompts:<id>`
  const refreshCustomPrompts = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const prompts = await tauriInvoke<CustomPromptItem[]>("prompts_list_local");
      if (Array.isArray(prompts)) {
        setCustomPrompts(prompts);
      }
    } catch {
      // Best-effort local prompt scan
    }
  }, []);

  useEffect(() => {
    void refreshCustomPrompts();
    if (typeof window === "undefined") return;
    const onFocus = () => {
      void refreshCustomPrompts();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refreshCustomPrompts]);

  // Project Script Commands Detection
  const [projectScripts, setProjectScripts] = useState<ProjectScriptCommands>({
    runCommand: "npm run dev",
    testCommand: "npm test",
    buildCommand: "npm run build",
    projectType: "node",
  });
  const [customInstructions, setCustomInstructions] = useState<string>("");
  const [toneStyle, setToneStyle] = useState<string>("pragmatic");
  const [projectsRefreshToken, setProjectsRefreshToken] = useState<number>(0);
  const [sidebarProjectCatalog, setSidebarProjectCatalog] = useState<Project[]>();
  useEffect(() => {
    if (!appServerStatus.connected || isThreadWindow || isQuickChatWindow) {
      setSidebarProjectCatalog(undefined);
      return;
    }
    let current = true;
    void listProjects().then(projects => {
      if (current) setSidebarProjectCatalog(projects);
    }).catch(() => {});
    return () => { current = false; };
  }, [appServerStatus.connected, appServerStatus.binaryPath, projectsRefreshToken, isThreadWindow, isQuickChatWindow]);

  // In-session Hyperparameters
  const [sessionTemperature, setSessionTemperature] = useState<number>(0.2);
  const [sessionTopP, setSessionTopP] = useState<number>(1.0);
  const [sessionMaxTokens, setSessionMaxTokens] = useState<number>(8192);
  const [sessionWebSearch, setSessionWebSearch] = useState<"disabled" | "cached" | "live">("cached");
  const [sessionAllowNetwork, setSessionAllowNetworkState] = useState<boolean>(true);
  const setSessionAllowNetwork = useCallback((value: React.SetStateAction<boolean>) => {
    workPermissionRevision.current++; setSessionAllowNetworkState(value);
  }, []);
  const [sessionVerbosity, setSessionVerbosity] = useState<"low" | "medium" | "high">("medium");

  const [petVisible, setPetVisible] = useState<boolean>(false);
  const [desktopMiniPetVisible, setDesktopMiniPetVisible] = useState<boolean>(false);
  const [petTransientStatus, setPetTransientStatus] = useState<"waving" | "failed" | null>(null);
  const petVisibilityInitializedRef = useRef(false);
  const prevStreamingForPetRef = useRef(false);
  const petPreferencesState = usePetPreferences();
  const voicePreferencesState = useVoicePreferences();
  const [showQuickSearch, setShowQuickSearch] = useState<boolean>(false);
  const [quickSearchMode, setQuickSearchMode] = useState<"root" | "chats" | "files">("root");
  const [quickSearchInitialQuery, setQuickSearchInitialQuery] = useState({ value: "" });
  const lastFileSearchSeed = useRef("");
  const [showFindBar, setShowFindBar] = useState<boolean>(false);
  const [findBarScope, setFindBarScope] = useState<"chat" | "diff">("chat");
  const [bookmarkedTurnIds, setBookmarkedTurnIds] = useState<Record<string, string[]>>(() => {
    try {
      return JSON.parse(localStorage.getItem("codex_thread_bookmarks") || "{}");
    } catch {
      return {};
    }
  });

  // Global Toast & Header inline rename
  const [appToast, setAppToast] = useState<{
    id: number;
    message: string;
    type?: "info" | "success" | "error";
    action?: { label: string; onClick: () => void };
  } | null>(null);
  const appToastSequenceRef = useRef(0);
  const [editingThreadTitle, setEditingThreadTitle] = useState(false);
  const [threadTitleInput, setThreadTitleInput] = useState("");
  const [projectMoveConfirmation, setProjectMoveConfirmation] = useState<{
    threadId: string;
    targetProjectId: string | null;
    projectName: string;
    plan: any;
  } | null>(null);
  const [projectMoveBusy, setProjectMoveBusy] = useState(false);
  const projectMoveCancelRef = useRef<HTMLButtonElement>(null);

  const showAppToast = useCallback(
    (message: string, type: "info" | "success" | "error" = "info", action?: { label: string; onClick: () => void }) => {
      const id = ++appToastSequenceRef.current;
      let used = false;
      setAppToast({ id, message, type, action: action && { label: action.label, onClick: () => {
        if (used) return;
        used = true;
        setAppToast(prev => prev?.id === id ? null : prev);
        action.onClick();
      } } });
      setTimeout(() => {
        setAppToast((prev) => (prev?.id === id ? null : prev));
      }, 3200);
    },
    []
  );

  const handleCloudRecentAction = async (chat: CloudRecentChat, action: CloudRecentAction) => {
    const { threadId, identity } = chat.session;
    const activeIdentity = () => sameCloudRecentIdentity(cloudRecentIdentityRef.current, identity);
    if (!activeIdentity() || cloudRecentWritesRef.current.has(threadId) ||
      (action.kind !== "unarchive" && !cloudRecentChatsRef.current?.includes(chat))) return;
    const request = new AbortController();
    cloudRecentWritesRef.current.set(threadId, request);
    const active = () => !request.signal.aborted && activeIdentity();
    try {
      if (!await applyCloudRecentAction(chat, action, request.signal) || !active()) return;
      if (action.kind === "rename") {
        const title = action.name.trim();
        setCloudRecent(current => current && sameCloudRecentIdentity(current.identity, identity) ? {
          ...current, chats: current.chats.map(row => row.session.threadId === threadId ? { ...row, title } : row),
        } : current);
        setCloudDraft(current => current?.session.threadId === threadId &&
          sameCloudRecentIdentity(current.session.identity, identity) ? { ...current, title } : current);
      } else if (action.kind === "archive") {
        setCloudRecent(current => current && sameCloudRecentIdentity(current.identity, identity) ? {
          ...current, chats: current.chats.filter(row => row.session.threadId !== threadId),
        } : current);
        const open = cloudDraftRef.current?.session;
        if (activeRouteRef.current === "cloud-draft" && open?.threadId === threadId && sameCloudRecentIdentity(open.identity, identity)) {
          setCloudDraft(null);
          setActiveRoute("home");
        }
        showAppToast("聊天已归档", "info", {
          label: "撤销", onClick: () => void handleCloudRecentAction(chat, { kind: "unarchive" }),
        });
      } else {
        showAppToast("聊天已取消归档");
      }
      refreshCloudRecentRef.current?.();
    } catch (error) {
      if (active()) {
        showAppToast(`云端聊天操作未确认：${serviceErrorMessage(error)}`, "error");
        refreshCloudRecentRef.current?.();
      }
    } finally {
      if (cloudRecentWritesRef.current.get(threadId) === request) cloudRecentWritesRef.current.delete(threadId);
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(promptStorageKey, JSON.stringify(promptDrafts));
    } catch (error) {
      showAppToast(`草稿保存失败，当前输入仍保留：${String(error)}`, "error");
    }
  }, [promptDrafts, promptStorageKey, showAppToast]);

  const toggleBookmark = useCallback(
    (turnId: string) => {
      if (!activeThreadId) return;
      setBookmarkedTurnIds((prev) => {
        const current = prev[activeThreadId] || [];
        const updated = current.includes(turnId)
          ? current.filter((id) => id !== turnId)
          : [...current, turnId];
        const next = { ...prev, [activeThreadId]: updated };
        try {
          localStorage.setItem("codex_thread_bookmarks", JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      showAppToast("已更新提问收藏状态", "info");
    },
    [activeThreadId, showAppToast]
  );

  const flushPendingAttachmentSave = useCallback(async (threadId: string) => {
    const pending = pendingAttachmentSaveRef.current;
    if (!pending || pending.threadId !== threadId) return;
    pendingAttachmentSaveRef.current = null;
    const files = pending.files;
    if (files.length === 0) {
      if (pending.clearComposer) setThreadPrompt(threadId, value => value === pending.prompt ? "" : value);
      return;
    }
    const { errors } = await persistThreadAttachments(threadId, files);
    if (errors.length > 0) {
      showAppToast(`消息已发送，但附件保存失败: ${errors[0].message}`, "error");
      return;
    }
    if (pending.clearComposer) {
      setThreadPrompt(threadId, value => value === pending.prompt ? "" : value);
      setScopedAttachedFiles(`thread:${threadId}`, current => current.filter(file => !files.includes(file)));
    }
  }, [showAppToast, setThreadPrompt, setScopedAttachedFiles]);

  // Official Thread Goal State (`thread/goal/*`)
  const [serverGoal, setServerGoal] = useState<ThreadGoal | null>(null);
  const [showGoalModal, setShowGoalModal] = useState<boolean>(false);
  const serverGoalRef = useRef<ThreadGoal | null>(null);
  serverGoalRef.current = serverGoal;
  const handleSaveGoalRef = useRef<((objective: string) => Promise<void>) | null>(null);

  // P09 Composer Input State (pasted text chips, inline mentions, queue edit/pause, /status, /memories, /mcp)
  const [pastedTextsByScope, setPastedTextsByScope] = useState<Record<string, ComposerPastedTextChip[]>>({});
  const composerPastedTexts = pastedTextsByScope[promptDraftKey] ?? [];
  const composerPastedTextsRef = useRef<ComposerPastedTextChip[]>(composerPastedTexts);
  composerPastedTextsRef.current = composerPastedTexts;
  const trackedMentionsRef = useRef<ComposerMentionRef[]>([]);
  const [queuePausedByInterrupt, setQueuePausedByInterrupt] = useState(false);
  const [editingQueuedItemId, setEditingQueuedItemId] = useState<string | null>(null);
  const [showStatusDialog, setShowStatusDialog] = useState(false);
  const [showMemoriesDialog, setShowMemoriesDialog] = useState(false);
  const [showFeedbackDialog, setShowFeedbackDialog] = useState(false);
  const [threadUseMemories, setThreadUseMemories] = useState(true);
  const [threadGenerateMemories, setThreadGenerateMemories] = useState(true);
  useEffect(() => {
    setThreadGenerateMemories(true);
    if (!activeThreadId) {
      setThreadUseMemories(true);
    }
  }, [activeThreadId]);
  const [mcpSubmenuState, setMcpSubmenuState] = useState<{
    servers: McpServerStatusEntry[];
    loading: boolean;
    error: string | null;
  }>({ servers: [], loading: false, error: null });
  const [approvedDenialIds, setApprovedDenialIds] = useState<string[]>([]);
  const handleAddPastedText = useCallback((chip: ComposerPastedTextChip) => {
    setPastedTextsByScope((prev) => ({
      ...prev,
      [promptDraftKey]: [...(prev[promptDraftKey] ?? []), chip],
    }));
  }, [promptDraftKey]);
  const handleRemovePastedText = useCallback((id: string) => {
    setPastedTextsByScope((prev) => ({
      ...prev,
      [promptDraftKey]: (prev[promptDraftKey] ?? []).filter((chip) => chip.id !== id),
    }));
  }, [promptDraftKey]);
  const clearScopedPastedTexts = useCallback((scopeKey?: string) => {
    const key = scopeKey ?? promptDraftKey;
    setPastedTextsByScope((prev) => {
      if (!prev[key]?.length) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, [promptDraftKey]);
  // Unit P13/P12: Scoped structured selected-text attachments for main composer ("添加到对话")
  const [selectedTextsByScope, setSelectedTextsByScope] = useState<Record<string, SelectedTextAttachment[]>>({});
  const mainSelectedTextAttachments = selectedTextsByScope[promptDraftKey] ?? [];
  const mainSelectedTextAttachmentsRef = useRef<SelectedTextAttachment[]>(mainSelectedTextAttachments);
  mainSelectedTextAttachmentsRef.current = mainSelectedTextAttachments;
  const composerSelectedTextItems = useMemo<ComposerSelectedTextItem[]>(
    () =>
      mainSelectedTextAttachments.map((item) => ({
        id: item.id,
        selectedText: item.text,
        comment: item.annotation,
        sourceLabel:
          item.source?.kind === "file" && item.source.path
            ? item.source.path
            : item.source?.kind === "response"
              ? "对话引用"
              : undefined,
      })),
    [mainSelectedTextAttachments]
  );
  const handleAddMainSelectedText = useCallback((attachment: SelectedTextAttachment) => {
    setSelectedTextsByScope((prev) => ({
      ...prev,
      [promptDraftKey]: [...(prev[promptDraftKey] ?? []), attachment],
    }));
  }, [promptDraftKey]);
  const handleRemoveMainSelectedText = useCallback((id: string) => {
    setSelectedTextsByScope((prev) => ({
      ...prev,
      [promptDraftKey]: (prev[promptDraftKey] ?? []).filter((item) => item.id !== id),
    }));
  }, [promptDraftKey]);
  const handleUpdateMainSelectedTextComment = useCallback((id: string, comment: string) => {
    setSelectedTextsByScope((prev) => ({
      ...prev,
      [promptDraftKey]: (prev[promptDraftKey] ?? []).map((item) =>
        item.id === id ? { ...item, annotation: comment } : item
      ),
    }));
  }, [promptDraftKey]);
  const handleClearMainSelectedTexts = useCallback((scopeKey?: string) => {
    const key = scopeKey ?? promptDraftKey;
    setSelectedTextsByScope((prev) => {
      if (!prev[key]?.length) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, [promptDraftKey]);
  // Unit P12 (IN-12): Scoped Diff inline comment staging ("# 个评论" chip)
  const [commentAttachmentsByDraft, setCommentAttachmentsByDraft] = useState<
    Record<string, ComposerDiffCommentAttachment[]>
  >({});
  const composerCommentAttachments = commentAttachmentsByDraft[promptDraftKey] ?? [];
  const composerCommentAttachmentsRef = useRef<ComposerDiffCommentAttachment[]>(composerCommentAttachments);
  composerCommentAttachmentsRef.current = composerCommentAttachments;
  const handleAddCommentAttachment = useCallback((comment: ComposerDiffCommentAttachment) => {
    setCommentAttachmentsByDraft((prev) => ({
      ...prev,
      [promptDraftKey]: [...(prev[promptDraftKey] ?? []), comment],
    }));
  }, [promptDraftKey]);
  const handleRemoveCommentAttachment = useCallback((id: string) => {
    setCommentAttachmentsByDraft((prev) => ({
      ...prev,
      [promptDraftKey]: (prev[promptDraftKey] ?? []).filter((item) => item.id !== id),
    }));
  }, [promptDraftKey]);
  const handleClearCommentAttachments = useCallback((scopeKey?: string) => {
    const key = scopeKey ?? promptDraftKey;
    setCommentAttachmentsByDraft((prev) => {
      if (!prev[key]?.length) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, [promptDraftKey]);
  // Unit P12 (IN-01): Composer plain-text mode preference
  const [composerPlainTextMode, setComposerPlainTextMode] = useState<boolean>(() => {
    try {
      return typeof localStorage !== "undefined" && localStorage.getItem(COMPOSER_PLAIN_TEXT_MODE_KEY) === "true";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onStorage = (event: StorageEvent) => {
      if (event.key === COMPOSER_PLAIN_TEXT_MODE_KEY) {
        setComposerPlainTextMode(event.newValue === "true");
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const handleMentionSelected = useCallback((mention: ComposerMentionRef) => {
    trackedMentionsRef.current = [
      ...trackedMentionsRef.current.filter((m) => m.token !== mention.token || m.path !== mention.path),
      mention,
    ];
  }, []);

  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [composerFocusRequest, setComposerFocusRequest] = useState(0);
  useEffect(() => {
    if (composerFocusRequest > 0) composerTextareaRef.current?.focus();
  }, [composerFocusRequest]);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const activeThreadIdRef = useRef<string | null>(null);
  activeThreadIdRef.current = activeThreadId;
  attachmentScopeRef.current = activeThreadId ? `thread:${activeThreadId}` : "home";
  const activeTurnIdRef = useRef<string | null>(null);
  activeTurnIdRef.current = activeTurnId;
  const pendingTurnIdRef = useRef<string | null>(null);
  const workspaceWatchIdRef = useRef<string | null>(null);
  const fsRefreshTimerRef = useRef<any>(null);

  const activeWorkspace = useMemo(() => {
    return workspaces.find((w) => w.active) || workspaces[0] || null;
  }, [workspaces]);
  const selectedHomeProject = pendingNewThreadProjectRef.current ?? sidebarProjectMembership.localProjects?.find(
    project => project.id === sidebarProjectMembership.selectedProjectId);
  const homeProject = selectedHomeProject && activeWorkspace &&
    fileDedupeKey(selectedHomeProject.rootPaths[0]) === fileDedupeKey(activeWorkspace.path) ? selectedHomeProject : null;
  const homeWorkspace = pendingProjectlessRef.current ? null : homeProject && activeWorkspace
    ? { ...activeWorkspace, label: homeProject.name } : activeWorkspace;
  const homeProjectGroups = useMemo(() => buildSidebarProjectGroups(workspaces, sidebarProjectMembership, sidebarProjectCatalog),
    [workspaces, sidebarProjectMembership, sidebarProjectCatalog]);
  const homeProjectGroupsRef = useRef(homeProjectGroups);
  homeProjectGroupsRef.current = homeProjectGroups;
  const homePickerWorkspaces = useMemo(() => homeProjectGroups.map(project => ({
    id: project.id, path: project.path, label: project.label, active: project.id === homeProject?.id,
    hasAgentsMd: workspaces.find(workspace => fileDedupeKey(workspace.path) === fileDedupeKey(project.path))?.hasAgentsMd ?? false,
    serverProjectId: project.serverProjectId,
  })), [homeProjectGroups, homeProject?.id, workspaces]);
  const composerWorkspaces = useMemo<WorkspaceRootItem[]>(() => {
    const seen = new Set<string>();
    const activeKey = activeWorkspace?.path ? fileDedupeKey(activeWorkspace.path) : "";
    const list: WorkspaceRootItem[] = [];
    for (const item of homePickerWorkspaces) {
      const key = fileDedupeKey(item.path);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push({ ...item, active: Boolean(activeKey) && key === activeKey });
    }
    if (activeWorkspace?.path && activeKey && !seen.has(activeKey)) {
      list.unshift({ ...activeWorkspace, active: true });
    }
    return list;
  }, [homePickerWorkspaces, activeWorkspace]);
  const composerWorkspacesRef = useRef(composerWorkspaces);
  composerWorkspacesRef.current = composerWorkspaces;
  const threadComposerWorkspace = activeThreadId ? activeWorkspace : homeWorkspace;
  const modelAccountIdentity = JSON.stringify(accountInfo);
  const [settingsProfileSummary, setSettingsProfileSummary] = useState<SettingsProfileSummary | null>(null);
  const profileSummaryOwnerRef = useRef<string>("");
  const refreshProfileSummaryRef = useRef<((force?: boolean) => void) | null>(null);
  useEffect(() => {
    if (isQuickChatWindow || isThreadWindow || !appServerStatus.connected || accountInfo?.account?.type !== "chatgpt") {
      profileSummaryOwnerRef.current = "";
      refreshProfileSummaryRef.current = null;
      setSettingsProfileSummary(null);
      return;
    }
    const ownerKey = JSON.stringify([modelAccountIdentity, appServerStatus.binaryPath]);
    if (profileSummaryOwnerRef.current !== ownerKey) {
      profileSummaryOwnerRef.current = ownerKey;
      setSettingsProfileSummary(null);
    }
    let disposed = false;
    let inFlight = false;
    let controller: AbortController | null = null;
    const refreshSummary = async (force = false) => {
      if (!force && inFlight) return;
      controller?.abort();
      const nextController = new AbortController();
      controller = nextController;
      inFlight = true;
      try {
        const summary = await loadAccountProfileSummary(nextController.signal);
        if (disposed || nextController.signal.aborted || profileSummaryOwnerRef.current !== ownerKey) return;
        const displayName = summary?.displayName?.trim() || null;
        const pictureUrl = summary?.pictureUrl || null;
        setSettingsProfileSummary(
          displayName || pictureUrl
            ? {
                displayName,
                pictureUrl,
                initials: displayName ? profileInitials(displayName) : null,
                avatarColor: profileAvatarColor(displayName || summary?.username),
              }
            : null
        );
      } catch {
        // Keep previous or null summary when profile service is unavailable.
      } finally {
        if (controller === nextController) inFlight = false;
      }
    };
    refreshProfileSummaryRef.current = (force = false) => { void refreshSummary(force); };
    void refreshSummary(true);
    let unlisten: (() => void) | null = null;
    void tauriListen("account-profile-changed", () => {
      if (!disposed) void refreshSummary(true);
    }).then((stop) => {
      if (disposed) stop();
      else unlisten = stop;
    }).catch(() => {});
    return () => {
      disposed = true;
      inFlight = false;
      refreshProfileSummaryRef.current = null;
      controller?.abort();
      unlisten?.();
    };
  }, [accountInfo?.account?.type, modelAccountIdentity, appServerStatus.connected, appServerStatus.binaryPath, isQuickChatWindow, isThreadWindow]);
  useEffect(() => {
    if (activeRoute === "settings") {
      refreshProfileSummaryRef.current?.(false);
    }
  }, [activeRoute]);
  const homeCloud = useHomeCloudComposer(activeRoute === "home" && appServerStatus.connected &&
    accountInfo?.account?.type === "chatgpt" && !isQuickChatWindow && !isThreadWindow
    ? JSON.stringify([modelAccountIdentity, shareAccessRevision, navigationRequestRef.current]) : null);
  const worktreeCreationControllersRef = useRef(new Map<AbortController, MainViewRoute>());
  const worktreeProjectScope = JSON.stringify([sidebarProjectMembership.selectedProjectId, sidebarProjectMembership.localProjects?.find(project => project.id === sidebarProjectMembership.selectedProjectId)?.rootPaths]);
  const skillTrialContextKey = JSON.stringify([modelAccountIdentity, activeWorkspace?.path, worktreeProjectScope, appServerStatus.connected, appServerStatus.binaryPath, appServerStatus.appServerVersion, appServerStatus.userAgent]);
  const skillTrialContextRef = useRef({ key: skillTrialContextKey });
  if (skillTrialContextRef.current.key !== skillTrialContextKey) skillTrialContextRef.current = { key: skillTrialContextKey };
  const skillTrialRequestRef = useRef(0);
  const createWorktree = useCallback(async (options: WorktreeCreationOptions, parentSignal?: AbortSignal) => {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (parentSignal?.aborted) controller.abort();
    parentSignal?.addEventListener("abort", cancel, { once: true });
    worktreeCreationControllersRef.current.set(controller, activeRouteRef.current);
    let notifiedPhase = "";
    if (typeof showAppToast === "function" && !controller.signal.aborted) {
      showAppToast("正在创建本地工作树…（点击停止可取消）", "info");
    }
    try {
      return await createEnvironmentWorktree(options, controller.signal, {
        onProgress: progress => {
          if (typeof showAppToast !== "function" || progress.phase === notifiedPhase) return;
          notifiedPhase = progress.phase;
          if (progress.phase === "upstream-refresh") {
            showAppToast("正在获取工作树远程更新…（最多等待 25 秒，点击停止可取消）", "info");
          } else if (progress.phase === "creating") {
            showAppToast("正在检出本地工作树目录…", "info");
          }
        },
      });
    }
    finally { parentSignal?.removeEventListener("abort", cancel); worktreeCreationControllersRef.current.delete(controller); }
  }, []);
  useEffect(() => () => {
    for (const controller of worktreeCreationControllersRef.current.keys()) controller.abort();
    worktreeCreationControllersRef.current.clear();
  }, [activeWorkspace?.path, activeThreadId, worktreeProjectScope, modelAccountIdentity, appServerStatus.connected, appServerStatus.binaryPath, appServerStatus.appServerVersion, appServerStatus.userAgent]);
  useEffect(() => {
    for (const [controller, route] of worktreeCreationControllersRef.current) if (route !== activeRoute) controller.abort();
  }, [activeRoute]);
  useEffect(() => { setTerminalTargetCwd(null); }, [activeWorkspace?.path]);
  const executionIdentityRef = useRef(modelAccountIdentity);
  if (executionIdentityRef.current !== modelAccountIdentity) {
    executionIdentityRef.current = modelAccountIdentity;
    threadExecutionPoliciesRef.current.clear();
    for (const [threadId, revision] of threadExecutionRevisionsRef.current) threadExecutionRevisionsRef.current.set(threadId, revision + 1);
  }
  const permissionScope = `${modelAccountIdentity}:${activeThreadId ?? `draft:${homeWorkspace?.path ?? ""}`}`;
  const [composerAppshotDrafts, setComposerAppshotDrafts] = useState<Record<string, DraftAppshot[]>>({});
  const appshotCaptureGenerations = useRef<Record<string, number>>({});
  const [, setAppshotCaptureRevision] = useState(0);
  const retireAppshotCapture = useCallback((scope: string) => {
    appshotCaptureGenerations.current[scope] = (appshotCaptureGenerations.current[scope] ?? 0) + 1;
    setAppshotCaptureRevision(value => value + 1);
  }, []);
  const appshotScope = `${modelAccountIdentity}:${attachmentScopeRef.current}`;
  const [appshotComposerInput, setAppshotComposerInput] = useState<AppshotComposerInput | null>(null);
  const appshotInputMounted = useRef(true);
  useLayoutEffect(() => {
    appshotInputMounted.current = true;
    return () => { appshotInputMounted.current = false; };
  }, []);
  const registerAppshotInput = useCallback((element: HTMLTextAreaElement) => {
    const input = { element, scope: activeThreadId ? `thread:${activeThreadId}` : "home" };
    setAppshotComposerInput(input);
    return () => {
      if (appshotInputMounted.current) setAppshotComposerInput(current => current === input ? null : current);
    };
  }, [appshotScope, activeThreadId]);
  const appshots = composerAppshotDrafts[appshotScope] ?? [];
  const [workHomeSession, setWorkHomeSession] = useState<{
    key: string; owner: string; navigation: number | null; target: WorkCaptureTarget | null;
  } | null>(null);
  const [chatEntry, setChatEntry] = useState<{ identity: ServiceIdentity; owner: string; catalog: WorkModelCatalog | null; plan: string | null; target: WorkCaptureTarget | null; homeKey: string } | null>(null);
  const [chatCatalogError, setChatCatalogError] = useState("");
  const [chatCatalogLoading, setChatCatalogLoading] = useState(false);
  const chatCatalogRequest = useRef<AbortController | null>(null);
  const [chatDrafts, setChatDrafts] = useState<Record<string, string>>({});
  const chatDraftValues = useRef<Record<string, string>>({});
  const chatDraftRevisions = useRef(new Map<string, number>());
  const writeChatDraft = useCallback((id: string, value: string) => {
    chatDraftRevisions.current.set(id, (chatDraftRevisions.current.get(id) ?? 0) + 1);
    chatDraftValues.current = { ...chatDraftValues.current, [id]: value };
    setChatDrafts(chatDraftValues.current);
  }, []);
  const chatSubmission = useRef(new Map<string, { owner: string; prompt: string; homeRevision: number | null; clearedRevision: number | null; draftRevision: number; clearedDraftRevision: number | null }>());
  const chatStart = useRef<{ owner: string; prompt: string; navigation: number; location: string; homeRevision: number | null; draftRevision: number | null; projectId: string | null } | null>(null);
  const chatPreparing = useRef(false);
  const chatPreparationTicket = useRef(0);
  const [chatPreparingState, setChatPreparingState] = useState(false);
  const [chatHistoryRetry, setChatHistoryRetry] = useState(0);
  const [chatHistoryLoad, setChatHistoryLoad] = useState<{ pending: boolean; error: string | null } | null>(null);
  const [chatHistoryResult, setChatHistoryResult] = useState<{ owner: string; host: string; location: string;
    identity: ServiceIdentity; history: ChatgptConversationHistory; selection: WorkModelSelection | null;
    serverId: string; temporary: boolean } | null>(null);
  const committedWorkOwner = useRef(modelAccountIdentity);
  useLayoutEffect(() => { committedWorkOwner.current = modelAccountIdentity; }, [modelAccountIdentity]);
  const workNewChatFactory = useRef<((id: string, identity: ServiceIdentity, signal: AbortSignal) => Promise<AppshotWorkPlan>) | null>(null);
  const workCustomInstructions = useWorkCustomInstructions();
  const [workMessagePreparation, setWorkMessagePreparation] = useState<WorkLocalMessagePreparation | null>(null);
  const [workMessageError, setWorkMessageError] = useState<string | null>(null);
  const [workMessageRevision, setWorkMessageRevision] = useState(0);
  const workThreadContexts = useRef(new Map<string, WorkThreadContext>());
  const workNativeModelController = useRef<ReturnType<typeof createWorkThreadModelSelectionController> | null>(null);
  const workNativeModelInputs = useRef({ models, modelsLoading, connected: appServerStatus.connected });
  useLayoutEffect(() => { workNativeModelInputs.current = { models, modelsLoading, connected: appServerStatus.connected }; }, [models, modelsLoading, appServerStatus.connected]);
  const workModelRequest = useRef(0);
  const workModelCommitting = useRef(new Map<string, number>());
  const workHomeModelCommitting = useRef(false);
  const workHomeModelRevision = useRef(0);
  const [workModelState, setWorkModelState] = useState<{ threadId: string; pending: boolean; error: string } | null>(null);
  const [, setWorkModelRevision] = useState(0);
  const workHomePickerRef = useRef<{ pending: boolean; isWorkModel: boolean | null } | null>(null);
  const workSendPreparing = useRef<AbortController | null>(null);
  const workActiveSend = useRef<AbortController | null>(null);
  const workHostIdentity = JSON.stringify([appServerStatus.binaryPath, appServerStatus.appServerVersion]);
  const committedWorkHost = useRef(workHostIdentity);
  useLayoutEffect(() => { committedWorkHost.current = workHostIdentity; }, [workHostIdentity]);
  const workThreadRestoreController = useRef<AbortController | null>(null);
  const [workThreadRestoreState, setWorkThreadRestoreState] = useState<{ threadId: string; status: "loading" | "error"; error?: string } | null>(null);
  useLayoutEffect(() => () => { workThreadRestoreController.current?.abort(); workThreadRestoreController.current = null; },
    [modelAccountIdentity, workHostIdentity, appServerStatus.connected]);
  useLayoutEffect(() => () => { workActiveSend.current?.abort(); workActiveSend.current = null; },
    [modelAccountIdentity, workHostIdentity, appServerStatus.connected]);
  useLayoutEffect(() => () => { workSendPreparing.current?.abort(); workSendPreparing.current = null; },
    [modelAccountIdentity, workHostIdentity, activeThreadId, activeRoute, appshotCaptureGenerations.current[appshotScope] ?? 0]);
  useLayoutEffect(() => { workThreadContexts.current.clear(); }, [modelAccountIdentity, appServerStatus.connected, workHostIdentity]);
  useLayoutEffect(() => { workCustomInstructions.update(null, false); }, [workCustomInstructions, modelAccountIdentity]);
  useEffect(() => {
    setWorkMessagePreparation(null); setWorkMessageError(null);
    const target = workHomeSession?.target;
    if (!target || target.location !== "local") return;
    const controller = new AbortController();
    void readWorkLocalMessagePreparation(target, { appServerVersion: appServerStatus.appServerVersion }, workCustomInstructions, controller.signal)
      .then(prepared => { if (!controller.signal.aborted) setWorkMessagePreparation(prepared); })
      .catch(error => { if (!controller.signal.aborted) setWorkMessageError(String(error)); });
    return () => controller.abort();
  }, [workHomeSession?.key, workHomeSession?.target, appServerStatus.appServerVersion, workCustomInstructions, workMessageRevision]);
  const readAppshotWorkAccess = useCallback(async (identity: ServiceIdentity, signal: AbortSignal): Promise<boolean | null> => {
    const access = await readLocalWorkAccess(signal, { supportedSurface: true, workCloudSupportedSurface: true });
    if (access.identity.accountId !== identity.accountId || access.identity.userId !== identity.userId
      || access.identity.generation !== identity.generation) throw Error("Work 账号已变化，请重新操作。");
    return access.combined?.status === "allowed" ? true : access.combined?.status === "denied" ? false : null;
  }, []);
  const readAppshotEntryWorkAccess = useCallback(async (identity: ServiceIdentity | null, signal: AbortSignal): Promise<{ identity: ServiceIdentity; allowed: boolean | null }> => {
    const access = await readLocalWorkAccess(signal, { supportedSurface: true, workCloudSupportedSurface: true });
    if (identity && (access.identity.accountId !== identity.accountId || access.identity.userId !== identity.userId
      || access.identity.generation !== identity.generation)) throw Error("Work 账号已变化，请重新操作。");
    return {
      identity: access.identity,
      allowed: access.combined?.status === "allowed" ? true : access.combined?.status === "denied" ? false : null,
    };
  }, []);
  const prepareAppshotWork = useCallback(async (id: string, identity: ServiceIdentity, signal: AbortSignal): Promise<AppshotWorkPlan> => {
    if (!workNewChatFactory.current) throw Error("Work 主页尚未就绪。");
    return workNewChatFactory.current(id, identity, signal);
  }, []);
  useLayoutEffect(() => {
    if (workHomeSession && (workHomeSession.owner !== modelAccountIdentity
      || workHomeSession.navigation !== null && (workHomeSession.navigation !== navigationRequestRef.current || activeRoute !== "home"))) {
      setWorkHomeSession(null);
    }
  }, [activeRoute, modelAccountIdentity, workHomeSession]);
  const setScopedAppshots = useCallback((key: string, update: React.SetStateAction<DraftAppshot[]>) => {
    setComposerAppshotDrafts(previous => {
      const current = previous[key] ?? [];
      const items = typeof update === "function" ? update(current) : update;
      if (items === current) return previous;
      const next = { ...previous };
      if (items.length) next[key] = items;
      else delete next[key];
      return next;
    });
  }, []);
  const clearSentAppshots = useCallback((scope: string, snapshot: DraftAppshot[], expectedGeneration: number, captureScope = scope) => {
    if ((appshotCaptureGenerations.current[captureScope] ?? 0) === expectedGeneration) retireAppshotCapture(captureScope);
    setScopedAppshots(scope, current => current.filter(item => !snapshot.includes(item)
      && !(item.capture?.scope === captureScope && item.capture.generation === expectedGeneration)));
  }, [setScopedAppshots, retireAppshotCapture]);
  const moveHomeAppshotsToThread = useCallback((threadId: string) => {
    setComposerAppshotDrafts(previous => {
      const homeKey = `${modelAccountIdentity}:home`;
      const home = previous[homeKey];
      if (!home?.length) return previous;
      const key = `${modelAccountIdentity}:thread:${threadId}`;
      const next = { ...previous, [key]: [...(previous[key] ?? []), ...home] };
      delete next[homeKey];
      return next;
    });
  }, [modelAccountIdentity]);
  const [appshotsEntryRetryRevision, setAppshotsEntryRetryRevision] = useState(0);
  const appshotsEntry = useAppshotsEntry({
    enabled: isTauriRuntime() && navigator.platform.startsWith("Win") && !isQuickChatWindow && !isThreadWindow
      && appServerStatus.connected && accountInfo?.account?.type === "chatgpt",
    scope: attachmentScopeRef.current,
    composerInput: appshotComposerInput,
    canAccept: (activeRoute === "home" && !homeCloud.active && (!workHomeSession || workHomeSession.target?.location === "local")) || activeRoute === "thread",
    readNewChatAccess: readAppshotEntryWorkAccess,
    prepareNewChat: prepareAppshotWork,
    workContextKey: workHomeSession?.key ?? null,
    isNewChat: activeRoute === "home" && !activeThreadId,
    contextKey: JSON.stringify([modelAccountIdentity, shareAccessRevision, appshotsEntryRetryRevision, appServerStatus.connected,
      appServerStatus.binaryPath, appServerStatus.appServerVersion]),
    captureGeneration: appshotCaptureGenerations.current[appshotScope] ?? 0,
    getCaptureGeneration: () => appshotCaptureGenerations.current[appshotScope] ?? 0,
    onCapture: appshot => {
      const generation = appshot.capture?.generation;
      if (generation === undefined) return;
      const captured = { ...appshot, capture: { scope: appshotScope, generation, order: appshot.capture?.order } };
      let rejected = false;
      setScopedAppshots(appshotScope, current => {
        if ((appshotCaptureGenerations.current[appshotScope] ?? 0) !== generation || current.some(item => item.id === captured.id)) {
          rejected = true;
          return current;
        }
        const order = captured.capture.order;
        const index = order === undefined ? 0 : current.filter(item => item.capture?.scope === appshotScope
          && item.capture.generation === generation && (item.capture.order ?? -1) > order).length;
        return [...current.slice(0, index), captured, ...current.slice(index)];
      });
      if (!rejected && (appshotCaptureGenerations.current[appshotScope] ?? 0) === generation) {
        const label = captured.context?.windowTitle || captured.context?.appName;
        if (label && typeof showAppToast === "function") {
          showAppToast(`✓ 已添加应用快照：${label}`, "success");
        }
      }
    },
    onError: message => showAppToast(message, "error"),
  });
  const permissionMode = permissionModes[permissionScope] ?? "custom";
  const workDraftPolicyKey = JSON.stringify([modelAccountIdentity, workHostIdentity, activeWorkspace?.path,
    worktreeProjectScope, permissionMode, sessionAllowNetwork, useWorktree, planMode]);
  const committedWorkDraftPolicy = useRef(workDraftPolicyKey);
  useLayoutEffect(() => { committedWorkDraftPolicy.current = workDraftPolicyKey; }, [workDraftPolicyKey]);
  useLayoutEffect(() => () => { workSendPreparing.current?.abort(); workSendPreparing.current = null; },
    [permissionMode, sessionAllowNetwork, useWorktree, planMode, activeWorkspace?.path, worktreeProjectScope]);
  const [fullAccessConfirmScope, setFullAccessConfirmScope] = useState<string | null>(null);
  const setPermissionMode = useCallback((mode: "ask" | "auto" | "full") => {
    workPermissionRevision.current++;
    setPermissionModes(previous => ({ ...previous, [permissionScope]: mode }));
  }, [permissionScope]);
  const handleSelectPermissionMode = useCallback((mode: "ask" | "auto" | "full") => {
    if (mode === "full" && permissionMode !== "full") {
      setFullAccessConfirmScope(permissionScope);
      return;
    }
    setPermissionMode(mode);
  }, [permissionMode, permissionScope, setPermissionMode]);
  const captureThreadExecutionPolicy = useCallback((threadId: string, response: unknown, expectedRevision?: number) => {
    const revision = threadExecutionRevisionsRef.current.get(threadId) ?? 0;
    if (expectedRevision !== undefined && expectedRevision !== revision) return threadExecutionPoliciesRef.current.get(threadId);
    threadExecutionRevisionsRef.current.set(threadId, revision + 1);
    const resolved = readThreadExecutionPolicy(response);
    if (resolved) threadExecutionPoliciesRef.current.set(threadId, resolved);
    else threadExecutionPoliciesRef.current.delete(threadId);
    return resolved;
  }, []);
  const resolveExecutionContext = useCallback(async (threadId: string | null, cwd: string | undefined, workspaceRoots: string[], signal?: AbortSignal) => {
    const identity = executionIdentityRef.current;
    if (threadId) {
      let resolved = threadExecutionPoliciesRef.current.get(threadId);
      if (!resolved) {
        const revision = threadExecutionRevisionsRef.current.get(threadId) ?? 0;
        const request = threadRequestRef.current, owner = committedWorkOwner.current;
        const permissionRevision = workPermissionRevision.current;
        const current = () => identity === executionIdentityRef.current && request === threadRequestRef.current
          && owner === committedWorkOwner.current && workHostIdentity === committedWorkHost.current;
        const policyCurrent = () => revision === (threadExecutionRevisionsRef.current.get(threadId) ?? 0) && permissionRevision === workPermissionRevision.current;
        const restored = await restoreWorkLocalThread({ threadId, hostIdentity: workHostIdentity, appServerVersion: appServerStatus.appServerVersion,
          previous: workThreadContexts.current.get(threadId), forceResume: true, isCurrent: current, isPolicyCurrent: policyCurrent }, workCustomInstructions, signal ?? new AbortController().signal);
        if (!current() || restored.kind !== "ordinary" && !policyCurrent()) throw new Error("会话权限恢复已失效，请重新发送");
        const response = restored.kind === "ordinary" ? await callAppServer<any>("thread/resume", { threadId }) : restored.response;
        if (!current() || restored.kind !== "ordinary" && !policyCurrent()) throw new Error("会话权限恢复已失效，请重新发送");
        if (restored.kind !== "ordinary") workThreadContexts.current.set(threadId, restored.context);
        if (identity !== executionIdentityRef.current) throw new Error("账号已变化，请重新发送");
        resolved = captureThreadExecutionPolicy(threadId, response, revision);
      }
      if (!resolved) throw new Error("尚未确认当前聊天的权限，输入已保留");
      return { policy: permissionMode === "custom" ? resolved : resolvePresetExecutionPolicy(permissionMode, workspaceRoots, sessionAllowNetwork), summary: undefined as string | undefined, config: undefined as Record<string, unknown> | undefined };
    }
    const { config } = await configRead(cwd, true);
    if (identity !== executionIdentityRef.current) throw new Error("账号已变化，请重新发送");
    const summary = config.model_reasoning_summary;
    if (summary != null && !["auto", "concise", "detailed", "none"].includes(String(summary))) throw new Error("无法识别推理摘要配置");
    return { policy: permissionMode === "custom" ? resolveConfiguredExecutionPolicy(config, workspaceRoots) : resolvePresetExecutionPolicy(permissionMode, workspaceRoots, sessionAllowNetwork), summary: typeof summary === "string" ? summary : undefined, config };
  }, [permissionMode, sessionAllowNetwork, captureThreadExecutionPolicy, workHostIdentity, appServerStatus.appServerVersion, workCustomInstructions]);
  const rawModelSelection = useModelSelection({
    models, modelsLoading, connected: appServerStatus.connected,
    threadId: activeThreadId, cwd: activeThreadId ? activeWorkspace?.path : homeWorkspace?.path,
    authMethod: accountInfo?.account?.type ?? null,
    accountIdentity: modelAccountIdentity,
    enabledReasoningEfforts: typeof enabledReasoningEfforts !== "undefined" ? enabledReasoningEfforts : undefined,
    temporaryModelProvider: typeof temporaryModelProvider !== "undefined" ? temporaryModelProvider : null,
  });
  const {
    selectedModelId, defaultModelSelected, reasoningEffort, fastMode,
    selectModel: selectComposerModelRaw, selectEffort: setReasoningEffort,
    selectConfiguration: selectComposerConfigurationRaw,
    toggleFast: toggleFastMode, getConfiguration: getModelConfiguration,
    hydrateThread: hydrateThreadModel, trackTurn: trackModelTurn,
    beginThreadHydration: beginThreadModelHydration,
    applyThreadSettings: applyModelThreadSettings,
    onUserMessageCompleted: recordModelUserMessage,
  } = rawModelSelection;
  const notifyMidConversationModelChange = useCallback(
    (nextModelId: string, useDefault?: boolean) => {
      if (!activeThreadIdRef.current || turnsRef.current.length === 0) return;
      const prevModel = findModel(models, selectedModelId);
      const prevId = prevModel?.model || prevModel?.id || selectedModelId;
      const targetModel = useDefault
        ? getDefaultModel(models, rawModelSelection.eligibilityContext)
        : findModel(models, nextModelId);
      const targetId = targetModel?.model || targetModel?.id || nextModelId;
      if (!prevId || !targetId || prevId === targetId) return;
      const previousLabel = prevModel?.displayName || prevId;
      showAppToast(
        `在对话中途更改模型会降低性能。为获得最佳体验，请开始新会话，或切换回 ${previousLabel}。`,
        "info"
      );
    },
    [models, selectedModelId, rawModelSelection.eligibilityContext, showAppToast]
  );
  const handleSelectComposerModel = useCallback(
    (modelId: string, useDefault?: boolean) => {
      notifyMidConversationModelChange(modelId, useDefault);
      return selectComposerModelRaw(modelId, useDefault);
    },
    [notifyMidConversationModelChange, selectComposerModelRaw]
  );
  const handleSelectComposerConfiguration = useCallback(
    (configuration: ModelConfiguration, useDefault?: boolean) => {
      notifyMidConversationModelChange(configuration.model, useDefault);
      return selectComposerConfigurationRaw(configuration, useDefault);
    },
    [notifyMidConversationModelChange, selectComposerConfigurationRaw]
  );
  const modelSelection = useMemo(
    () => ({
      ...rawModelSelection,
      selectModel: handleSelectComposerModel,
      selectConfiguration: handleSelectComposerConfiguration,
    }),
    [rawModelSelection, handleSelectComposerModel, handleSelectComposerConfiguration]
  );
  const selectedModelName = modelRequestName(models, selectedModelId);

  // ── Unit P14: Derived subagent rows, child approval surfacing, discovery & live control ──
  const subagentParentScopeKey = activeThreadId || "__default__";
  const activeBackgroundAgentTabs = useMemo<ReadonlyArray<BackgroundAgentTabRecord>>(
    () => backgroundAgentTabsByParent[subagentParentScopeKey] ?? [],
    [backgroundAgentTabsByParent, subagentParentScopeKey]
  );

  const derivedSubagentRows = useMemo<SubagentRow[]>(() => {
    if (!activeThreadId) return [];
    return deriveSubagentRows({
      parentConversationId: activeThreadId,
      parentTurns: turns,
      childRecords: childThreadsStore,
      pendingRequests,
      parentModel: selectedModelName || selectedModelId || null,
      discoveryComplete: subagentDiscoveryCompleteFor === activeThreadId,
    });
  }, [
    activeThreadId,
    turns,
    childThreadsStore,
    pendingRequests,
    selectedModelName,
    selectedModelId,
    subagentDiscoveryCompleteFor,
  ]);
  derivedSubagentRowsRef.current = derivedSubagentRows;

  useEffect(() => {
    for (const row of derivedSubagentRows) {
      knownSubagentRowMetaRef.current.set(row.conversationId, {
        canInteract: row.canInteract,
        isClosed: row.isClosed,
        parentThreadId: row.parentConversationId,
        displayName: row.displayName,
        role: row.agentRole,
        status: row.status,
      });
    }
  }, [derivedSubagentRows]);

  const subagentLookup = useMemo(() => {
    const map: Record<string, any> = {};
    for (const thread of threads) {
      map[thread.id] = thread;
    }
    for (const [id, rec] of Object.entries(childThreadsStore)) {
      map[id] = rec;
    }
    return map;
  }, [threads, childThreadsStore]);

  const directPendingRequests = useMemo(
    () => requestsForThread(pendingRequests, activeThreadId),
    [pendingRequests, activeThreadId]
  );
  const routedSubagentApproval = useMemo(() => {
    if (directPendingRequests.length > 0) return null;
    return selectFirstBackgroundSubagentApproval(derivedSubagentRows, pendingRequests);
  }, [directPendingRequests.length, derivedSubagentRows, pendingRequests]);
  const activePendingRequests = useMemo(
    () =>
      directPendingRequests.length > 0
        ? directPendingRequests
        : routedSubagentApproval
          ? [routedSubagentApproval.request]
          : [],
    [directPendingRequests, routedSubagentApproval]
  );
  const activeApprovalActorName = routedSubagentApproval
    ? routedSubagentApproval.mentionLabel
    : undefined;
  const activeApprovalActorThreadId = routedSubagentApproval
    ? routedSubagentApproval.conversationId
    : null;
  const hasActiveSubagents = useMemo(
    () => derivedSubagentRows.some((r) => r.status === "active" || r.status === "waiting"),
    [derivedSubagentRows]
  );
  const hasPendingSubagentApproval = Boolean(routedSubagentApproval) ||
    derivedSubagentRows.some((r) => r.hasPendingApproval);

  const composerLiveAgents = useMemo<ContextAgentItem[]>(
    () =>
      derivedSubagentRows
        .filter((row) => row.canInteract && !row.isClosed)
        .map((row) => ({
          id: row.conversationId,
          conversationId: row.conversationId,
          avatarSeed: row.conversationId,
          name: row.displayName,
          role: row.agentRole,
          description: row.statusSummary || row.objective || undefined,
          status: row.status,
          kind: "live" as const,
        })),
    [derivedSubagentRows]
  );

  const activeSubagentParentTitle = useMemo(() => {
    if (!activeThreadSubagentParentId) return null;
    const parentInSidebar = threads.find((t) => t.id === activeThreadSubagentParentId);
    if (parentInSidebar?.name) return parentInSidebar.name;
    const parentInChildStore = childThreadsStore[activeThreadSubagentParentId];
    return parentInChildStore?.name || parentInChildStore?.agentNickname || null;
  }, [activeThreadSubagentParentId, threads, childThreadsStore]);

  const activeSubagentHeaderMeta = useMemo<ActiveSubagentHeaderMeta | null>(() => {
    if (!activeThreadSubagentParentId || !activeThreadId) return null;
    const rec = childThreadsStore[activeThreadId] ?? null;
    const displayName =
      activeThreadSubagentRecord?.displayName ||
      resolveSubagentDisplayName({ thread: rec, fallbackName: "子智能体" });
    const role =
      activeThreadSubagentRecord?.role ?? resolveSubagentRole({ thread: rec });
    return {
      threadId: activeThreadId,
      displayName,
      role,
      status: activeThreadStatus?.type || activeThreadSubagentRecord?.status || undefined,
    };
  }, [
    activeThreadSubagentParentId,
    activeThreadId,
    childThreadsStore,
    activeThreadSubagentRecord,
    activeThreadStatus?.type,
  ]);

  const activeSubagentReadonly = Boolean(
    activeThreadSubagentParentId &&
      activeThreadSubagentRecord &&
      !activeThreadSubagentRecord.canInteract
  );
  const activeSubagentIsClosed = Boolean(
    activeThreadSubagentParentId && activeThreadSubagentRecord?.isClosed
  );

  // Descendant discovery when activeThreadId changes (Official `thread/list` ancestorThreadId + parentThreadId BFS fallback)
  useEffect(() => {
    if (!activeThreadId || !appServerStatus.connected) {
      setSubagentDiscoveryCompleteFor(null);
      return;
    }
    const targetParentId = activeThreadId;
    let cancelled = false;
    setSelectedSubagentPanelId(null);
    setSelectedSubagentPanelName(null);
    void (async () => {
      const discovered: any[] = [];
      try {
        const res = await callAppServer<any>("thread/list", {
          ancestorThreadId: targetParentId,
          modelProviders: [],
          sourceKinds: ["subAgentThreadSpawn"],
          archived: false,
          sortKey: "created_at",
          sortDirection: "desc",
          limit: 200,
          useStateDbOnly: true,
        });
        if (cancelled) return;
        const list = Array.isArray(res) ? res : res?.data || res?.threads || [];
        discovered.push(...list);
      } catch {
        if (cancelled) return;
        // Fallback BFS via parentThreadId if ancestorThreadId is unsupported
        const queue: Array<{ id: string; depth: number }> = [{ id: targetParentId, depth: 0 }];
        const visited = new Set<string>([targetParentId]);
        while (queue.length > 0 && !cancelled) {
          const current = queue.shift()!;
          if (current.depth >= 4) continue;
          try {
            const res = await callAppServer<any>("thread/list", {
              parentThreadId: current.id,
              modelProviders: [],
              sourceKinds: ["subAgentThreadSpawn"],
              archived: false,
              limit: 200,
            });
            if (cancelled) return;
            const page = Array.isArray(res) ? res : res?.data || res?.threads || [];
            for (const item of page) {
              if (!item?.id || visited.has(item.id)) continue;
              visited.add(item.id);
              discovered.push(item);
              queue.push({ id: item.id, depth: current.depth + 1 });
            }
          } catch {
            break;
          }
        }
      }
      if (cancelled) return;
      if (discovered.length > 0) {
        setChildThreadsStore((prev) => {
          let next = prev;
          for (const thread of discovered) {
            if (thread && typeof thread.id === "string") {
              next = upsertSubagentThreadMetadata(next, thread);
            }
          }
          return next;
        });
      }
      setSubagentDiscoveryCompleteFor(targetParentId);
    })();
    return () => {
      cancelled = true;
    };
  }, [activeThreadId, appServerStatus.connected]);

  // Hydrate metadata (`thread/read` includeTurns:false) for any child IDs seen in parent turns not yet in store
  useEffect(() => {
    if (!activeThreadId || !appServerStatus.connected || turns.length === 0) return;
    const missingIds: string[] = [];
    for (const turn of turns) {
      for (const item of turn.items as Array<Record<string, any>>) {
        if (item?.type === "collabAgentToolCall" && Array.isArray(item.receiverThreadIds)) {
          for (const cid of item.receiverThreadIds) {
            if (
              typeof cid === "string" &&
              cid &&
              cid !== activeThreadId &&
              !fetchedSubagentMetaIdsRef.current.has(cid)
            ) {
              missingIds.push(cid);
            }
          }
        } else if (
          item?.type === "subAgentActivity" &&
          typeof item.agentThreadId === "string" &&
          item.agentThreadId &&
          item.agentThreadId !== activeThreadId &&
          !fetchedSubagentMetaIdsRef.current.has(item.agentThreadId)
        ) {
          missingIds.push(item.agentThreadId);
        }
      }
    }
    if (missingIds.length === 0) return;
    let cancelled = false;
    const uniqueMissing = [...new Set(missingIds)];
    for (const cid of uniqueMissing) fetchedSubagentMetaIdsRef.current.add(cid);
    void (async () => {
      for (const cid of uniqueMissing) {
        if (cancelled) return;
        try {
          const res = await callAppServer<any>("thread/read", {
            threadId: cid,
            includeTurns: false,
          });
          if (cancelled) return;
          const threadObj = res?.thread ?? { id: cid, parentThreadId: activeThreadId };
          setChildThreadsStore((prev) =>
            upsertSubagentThreadMetadata(prev, {
              ...threadObj,
              id: threadObj.id || cid,
              parentThreadId:
                extractSubagentParentId(threadObj) || threadObj.parentThreadId || activeThreadId,
            })
          );
        } catch {
          if (cancelled) return;
          setChildThreadsStore((prev) =>
            prev[cid]
              ? prev
              : upsertSubagentThreadMetadata(prev, { id: cid, parentThreadId: activeThreadId })
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeThreadId, turns, appServerStatus.connected]);

  const hydrateSubagentThread = useCallback(
    async (
      targetThreadId: string,
      options?: { canInteract?: boolean; isClosed?: boolean }
    ) => {
      if (!targetThreadId || subagentHydratingRef.current.has(targetThreadId)) return;
      subagentHydratingRef.current.add(targetThreadId);
      setSubagentLoadingIds((prev) =>
        prev.includes(targetThreadId) ? prev : [...prev, targetThreadId]
      );
      try {
        let metaThread: any = null;
        try {
          const readRes = await callAppServer<any>("thread/read", {
            threadId: targetThreadId,
            includeTurns: false,
          });
          metaThread = readRes?.thread ?? null;
          if (metaThread) {
            setChildThreadsStore((prev) => upsertSubagentThreadMetadata(prev, metaThread));
          }
        } catch {
          // Proceed with turns fetch if read failed
        }

        const existingRec = childThreadsStoreRef.current[targetThreadId];
        const statusType = String(
          metaThread?.status?.type ?? metaThread?.status ?? existingRec?.status?.type ?? "notLoaded"
        );
        let resumedRes: any = null;
        let didResume = Boolean(existingRec?.resumed);
        if (
          options?.canInteract &&
          !options?.isClosed &&
          (statusType === "notLoaded" || !existingRec?.resumed)
        ) {
          try {
            resumedRes = await callAppServer<any>("thread/resume", {
              threadId: targetThreadId,
            });
            didResume = true;
            if (resumedRes?.thread) {
              setChildThreadsStore((prev) => upsertSubagentThreadMetadata(prev, resumedRes.thread));
            }
          } catch {
            // Read-only fallback if resume is unavailable
          }
        }

        let loadedTurns: TurnData[] = [];
        try {
          const page = await callAppServer<any>("thread/turns/list", {
            threadId: targetThreadId,
            limit: 50,
            sortDirection: "desc",
            itemsView: "full",
          });
          loadedTurns = normalizeTurnsFromList(page, true);
        } catch {
          if (resumedRes) {
            loadedTurns = normalizeTurnsFromThread(resumedRes);
          }
        }

        const model =
          resumedRes?.model ??
          resumedRes?.thread?.model ??
          metaThread?.model ??
          existingRec?.model ??
          null;
        const reasoningEffort =
          resumedRes?.reasoningEffort ??
          resumedRes?.thread?.reasoningEffort ??
          metaThread?.reasoningEffort ??
          existingRec?.reasoningEffort ??
          null;

        setChildThreadsStore((prev) =>
          setSubagentThreadHistory(prev, targetThreadId, loadedTurns, {
            resumed: didResume,
            model,
            reasoningEffort,
          })
        );
      } finally {
        subagentHydratingRef.current.delete(targetThreadId);
        setSubagentLoadingIds((prev) => prev.filter((id) => id !== targetThreadId));
      }
    },
    []
  );

  const handleOpenSubagentTab = useCallback(
    (target: string | SubagentRow, explicitName?: string | null) => {
      const conversationId = typeof target === "string" ? target : target.conversationId;
      if (!conversationId) return;
      const row =
        typeof target === "string"
          ? derivedSubagentRowsRef.current.find((r) => r.conversationId === conversationId) ?? null
          : target;
      const rec = childThreadsStoreRef.current[conversationId] ?? null;
      const displayName =
        explicitName?.replace(/^@+/, "").trim() ||
        row?.displayName ||
        resolveSubagentDisplayName({ thread: rec, fallbackName: "后台智能体" });
      const canInteract = row ? row.canInteract : false;
      const isClosed = row
        ? row.isClosed
        : isClosedSubagentThread(turnsRef.current, conversationId);

      void hydrateSubagentThread(conversationId, { canInteract, isClosed });

      if (canInteract) {
        const parentKey = activeThreadIdRef.current || "__default__";
        const tabId = backgroundAgentTabId(conversationId);
        setBackgroundAgentTabsByParent((prev) => {
          const existing = prev[parentKey] ?? [];
          if (existing.some((t) => t.conversationId === conversationId)) {
            return {
              ...prev,
              [parentKey]: existing.map((t) =>
                t.conversationId === conversationId ? { ...t, displayName } : t
              ),
            };
          }
          return {
            ...prev,
            [parentKey]: [...existing, { tabId, conversationId, displayName }],
          };
        });
        setActiveBackgroundAgentId(conversationId);
        setBackgroundAgentFocusToken((n) => n + 1);
        openWorkbenchTab("backgroundAgent");
      } else {
        setSelectedSubagentPanelId(conversationId);
        setSelectedSubagentPanelName(displayName);
        openWorkbenchTab("subagents");
      }
    },
    [hydrateSubagentThread, openWorkbenchTab]
  );

  const handleOpenSubagentsPanel = useCallback(() => {
    setSelectedSubagentPanelId(null);
    setSelectedSubagentPanelName(null);
    openWorkbenchTab("subagents");
  }, [openWorkbenchTab]);

  const handleCloseBackgroundAgentTab = useCallback((conversationId: string) => {
    const parentKey = activeThreadIdRef.current || "__default__";
    setBackgroundAgentTabsByParent((prev) => ({
      ...prev,
      [parentKey]: (prev[parentKey] ?? []).filter((t) => t.conversationId !== conversationId),
    }));
    setActiveBackgroundAgentId((cur) => (cur === conversationId ? null : cur));
  }, []);

  const handleInterruptSubagent = useCallback(
    async (targetThreadId: string, explicitTurnId?: string | null) => {
      if (!targetThreadId) return;
      const rec = childThreadsStoreRef.current[targetThreadId];
      const pendingForChild = pendingRequestsRef.current.find(
        (r) => requestThreadId(r) === targetThreadId
      );
      const turnId =
        explicitTurnId ||
        rec?.activeTurnId ||
        rec?.turns.find((t) => t.status === "running" || t.status === "inProgress")?.id ||
        (typeof pendingForChild?.params?.turnId === "string"
          ? pendingForChild.params.turnId
          : null);
      try {
        await callAppServer(
          "turn/interrupt",
          turnId ? { threadId: targetThreadId, turnId } : { threadId: targetThreadId }
        );
      } catch (e) {
        showAppToast(`中断子智能体未确认：${String(e)}`, "error");
      }
    },
    [showAppToast]
  );

  const handleSendSubagentMessage = useCallback(
    async (targetThreadId: string, rawMessage: string) => {
      const text = rawMessage.trim();
      if (!targetThreadId || !text) return;
      const row = derivedSubagentRowsRef.current.find((r) => r.conversationId === targetThreadId);
      const closed =
        Boolean(row?.isClosed) || isClosedSubagentThread(turnsRef.current, targetThreadId);
      if (closed) {
        showAppToast(CLOSED_SUBAGENT_ERROR_MESSAGE, "error");
        throw new Error(CLOSED_SUBAGENT_ERROR_MESSAGE);
      }
      const rec = childThreadsStoreRef.current[targetThreadId];
      try {
        if (rec?.activeTurnId) {
          await callAppServer("turn/steer", {
            threadId: targetThreadId,
            expectedTurnId: rec.activeTurnId,
            clientUserMessageId: crypto.randomUUID(),
            input: [{ type: "text", text }],
          });
        } else {
          if (!rec?.resumed || rec?.status?.type === "notLoaded") {
            await callAppServer("thread/resume", { threadId: targetThreadId }).catch(() => {});
          }
          await callAppServer("turn/start", {
            threadId: targetThreadId,
            input: [{ type: "text", text }],
          });
        }
      } catch (e: any) {
        showAppToast(`发送给子智能体失败：${e?.message || String(e)}`, "error");
        throw e;
      }
    },
    [showAppToast]
  );

  const handleStopAllSubagents = useCallback(async () => {
    const targets = derivedSubagentRowsRef.current.filter(
      (r) => r.canInteract && (r.status === "active" || r.status === "waiting")
    );
    if (targets.length === 0) return;
    await Promise.allSettled(targets.map((r) => handleInterruptSubagent(r.conversationId)));
  }, [handleInterruptSubagent]);

  // ── Unit P13: Official 26.1120 Side Chat lifecycle, discovery, isolation & Side ↔ Main interactions ──
  const activeThreadIsArchived = useMemo(() => {
    if (!activeThreadId) return false;
    const found = threads.find((t) => t.id === activeThreadId);
    return Boolean((found as any)?.archived || (found as any)?.isArchived);
  }, [activeThreadId, threads]);

  const sideChatUnavailableReason = useMemo<string | null>(() => {
    if (activeThreadSubagentParentId) {
      return SIDE_CHAT_COPY.slashUnavailableHere;
    }
    return getSideSlashUnavailableReason({
      variant: activeRoute === "thread" || Boolean(activeThreadId) ? "thread" : "home",
      hasActiveThread: Boolean(activeThreadId),
      hasMaterializedTurns: turns.length > 0,
      isArchivedThread: activeThreadIsArchived,
      cloudActive: isCloudChatRoute || homeCloud.active,
      chatgptMode: activeRoute === "chatgpt-thread",
      isSideChat: false,
      placement: "main",
    });
  }, [
    activeThreadSubagentParentId,
    activeRoute,
    activeThreadId,
    turns.length,
    activeThreadIsArchived,
    isCloudChatRoute,
    homeCloud.active,
  ]);
  const canOpenSideChat = sideChatUnavailableReason === null;
  const sideChatUnavailableReasonRef = useRef<string | null>(sideChatUnavailableReason);
  sideChatUnavailableReasonRef.current = sideChatUnavailableReason;

  const activeSideChatTabs = useMemo<SideChatTabRecord[]>(() => {
    if (!activeThreadId) return [];
    const rawTabs = sideChatStore.byParentId[activeThreadId] ?? [];
    return rawTabs.map((tab) => {
      const tabReqs = tab.threadId
        ? pendingRequests.filter((r) => requestThreadId(r) === tab.threadId)
        : [];
      if (tabReqs.length === 0 && tab.pendingRequests.length === 0) return tab;
      return { ...tab, pendingRequests: tabReqs };
    });
  }, [activeThreadId, sideChatStore.byParentId, pendingRequests]);

  const activeSideChatTabId = activeThreadId
    ? sideChatStore.activeTabIdByParentId[activeThreadId] ?? null
    : null;

  const summarySideChats = useMemo<SummarySideChatItem[]>(() => {
    if (!activeThreadId) return [];
    const openTabs = sideChatStore.byParentId[activeThreadId] ?? [];
    const persisted = attachedSideChatsByParent[activeThreadId] ?? [];
    const byKey = new Map<string, SummarySideChatItem>();

    for (const thread of persisted) {
      if (!thread?.id) continue;
      const updatedMs = (thread.updatedAt ?? thread.createdAt ?? 0) * 1000;
      byKey.set(thread.id, {
        id: thread.id,
        threadId: thread.id,
        title: thread.name?.trim() || thread.preview?.trim() || SIDE_CHAT_COPY.title,
        persistent: true,
        isOpen: false,
        isStreaming: activityThreadIsRunning(thread),
        hasUnread: false,
        updatedAt: Number.isFinite(updatedMs) ? updatedMs : 0,
      });
    }

    for (const tab of openTabs) {
      const key = tab.threadId ?? tab.tabId;
      const existing = tab.threadId ? byKey.get(tab.threadId) : undefined;
      byKey.set(key, {
        id: key,
        tabId: tab.tabId,
        threadId: tab.threadId,
        title: tab.title,
        persistent: tab.persistent,
        isOpen: true,
        isStreaming: tab.isStreaming || tab.status === "loading",
        hasUnread: tab.hasUnread,
        updatedAt: Math.max(tab.createdAt, existing?.updatedAt ?? 0),
      });
    }

    return Array.from(byKey.values()).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  }, [activeThreadId, sideChatStore.byParentId, attachedSideChatsByParent]);

  const refreshAttachedSideChats = useCallback(async (parentId: string) => {
    if (!parentId?.trim()) return;
    const seq = (sideChatDiscoverySeqRef.current[parentId] ?? 0) + 1;
    sideChatDiscoverySeqRef.current[parentId] = seq;
    setSideChatsLoadingByParent((prev) => ({ ...prev, [parentId]: true }));
    setSideChatsErrorByParent((prev) => ({ ...prev, [parentId]: null }));
    try {
      const items = await listAttachedSideChats(parentId, { archived: false });
      if (sideChatDiscoverySeqRef.current[parentId] !== seq) return;
      for (const item of items) {
        if (item?.id) knownSideChatIdsRef.current.add(item.id);
      }
      setAttachedSideChatsByParent((prev) => ({ ...prev, [parentId]: items }));
    } catch (err: any) {
      if (sideChatDiscoverySeqRef.current[parentId] !== seq) return;
      setSideChatsErrorByParent((prev) => ({
        ...prev,
        [parentId]: err?.message || String(err) || SIDE_CHAT_COPY.retryDiscovery,
      }));
    } finally {
      if (sideChatDiscoverySeqRef.current[parentId] === seq) {
        setSideChatsLoadingByParent((prev) => ({ ...prev, [parentId]: false }));
      }
    }
  }, []);

  useEffect(() => {
    if (
      !activeThreadId ||
      !appServerStatus.connected ||
      activeThreadSubagentParentId ||
      isCloudChatRoute ||
      activeRoute === "chatgpt-thread"
    ) {
      return;
    }
    void refreshAttachedSideChats(activeThreadId);
  }, [
    activeThreadId,
    appServerStatus.connected,
    activeThreadSubagentParentId,
    isCloudChatRoute,
    activeRoute,
    refreshAttachedSideChats,
  ]);

  const resolveSideChatLaunchSettings = useCallback(
    async (parentId: string) => {
      const parentThread = threadsRef.current.find((t) => t.id === parentId);
      const cwd =
        parentThread?.cwd ||
        workspaceHintsRef.current[parentId] ||
        activeWorkspace?.path ||
        "";
      const model = selectedModelName || selectedModelId || null;
      const effort = reasoningEffort || null;
      const tier = modelSelection.serviceTier ?? (fastMode ? "fast" : null);
      let approvalPolicy: string | null = null;
      let sandbox: string | null = null;
      let sandboxPolicy: unknown = undefined;
      try {
        const exec = await resolveExecutionContext(
          parentId,
          cwd || undefined,
          cwd ? [cwd] : []
        );
        approvalPolicy = (exec?.policy?.approvalPolicy as string | null) ?? null;
        sandbox = (exec?.policy?.sandbox as string | null) ?? null;
        sandboxPolicy = exec?.policy?.sandboxPolicy;
      } catch {
        // Leave policy undefined so app-server applies thread/profile defaults; never hardcode "never".
      }
      return {
        cwd,
        model,
        reasoningEffort: effort,
        serviceTier: tier,
        approvalPolicy,
        sandbox,
        sandboxPolicy,
      };
    },
    [
      activeWorkspace?.path,
      selectedModelName,
      selectedModelId,
      reasoningEffort,
      modelSelection.serviceTier,
      fastMode,
      resolveExecutionContext,
    ]
  );

  const dispatchSideChatTurn = useCallback(
    async (
      parentId: string,
      tabId: string,
      sideThreadId: string,
      input: any[],
      displayText: string
    ) => {
      const pendingTurnId = `pending-side-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const optimisticUserTurn: TurnData = {
        id: pendingTurnId,
        status: "inProgress",
        startedAt: Date.now(),
        items: [
          {
            id: `side-u-${Date.now()}`,
            type: "userMessage",
            text: displayText,
            content: input,
          },
        ],
      };

      setSideChatStore((prev) => {
        const tabs = prev.byParentId[parentId] ?? [];
        const target = tabs.find((t) => t.tabId === tabId || t.threadId === sideThreadId);
        if (!target) return prev;
        const nextInitialPrompt = target.initialPrompt || displayText.trim() || null;
        const nextTitle = deriveSideChatTabTitle({
          customName: target.customTitle,
          initialPrompt: nextInitialPrompt,
          index: target.index,
        });
        return upsertSideChatTab(prev, {
          ...target,
          initialPrompt: nextInitialPrompt,
          title: nextTitle,
          composerDraft: "",
          selectedTextAttachments: [],
          turns: [...target.turns, optimisticUserTurn],
          activeTurnId: pendingTurnId,
          isStreaming: true,
          latestTurnStatus: "inProgress",
          latestTurnError: null,
        });
      });

      try {
        const settings = await resolveSideChatLaunchSettings(parentId);
        const res = await callAppServer<any>("turn/start", {
          threadId: sideThreadId,
          input,
          ...(settings.cwd ? { cwd: settings.cwd } : {}),
          ...(settings.model ? { model: settings.model } : {}),
          ...(settings.reasoningEffort ? { effort: settings.reasoningEffort } : {}),
          ...(settings.serviceTier ? { serviceTier: settings.serviceTier } : {}),
          ...(settings.approvalPolicy ? { approvalPolicy: settings.approvalPolicy } : {}),
          ...(settings.sandboxPolicy ? { sandboxPolicy: settings.sandboxPolicy } : {}),
        });
        const startedTurnId = res?.turn?.id || res?.turnId || res?.id || null;
        if (startedTurnId) {
          const turnIdStr = String(startedTurnId);
          setSideChatStore((prev) => {
            const tabs = prev.byParentId[parentId] ?? [];
            const target = tabs.find((t) => t.tabId === tabId || t.threadId === sideThreadId);
            if (!target) return prev;
            const hasReal = target.turns.some((t) => t.id === turnIdStr);
            const nextTurns = hasReal
              ? target.turns.filter((t) => t.id !== pendingTurnId)
              : target.turns.map((t) =>
                  t.id === pendingTurnId ? { ...t, id: turnIdStr, status: "inProgress" } : t
                );
            return upsertSideChatTab(prev, {
              ...target,
              turns: nextTurns,
              activeTurnId: target.activeTurnId === pendingTurnId ? turnIdStr : target.activeTurnId,
            });
          });
        }
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        setSideChatStore((prev) => {
          const tabs = prev.byParentId[parentId] ?? [];
          const target = tabs.find((t) => t.tabId === tabId || t.threadId === sideThreadId);
          if (!target) return prev;
          return upsertSideChatTab(prev, {
            ...target,
            isStreaming: false,
            activeTurnId: null,
            latestTurnStatus: "failed",
            latestTurnError: errMsg,
            turns: target.turns.map((t) =>
              t.id === pendingTurnId ? { ...t, status: "failed", error: errMsg } : t
            ),
          });
        });
        showAppToast(`侧边聊天发送失败：${errMsg}`, "error");
        throw err;
      }
    },
    [resolveSideChatLaunchSettings, showAppToast]
  );

  const handleOpenSideChat = useCallback(
    async (
      initialPrompt?: string,
      options?: {
        reuseExisting?: boolean;
        forceNewTab?: boolean;
        selectedTextAttachment?: SelectedTextAttachment;
        autoSubmit?: boolean;
        submittedInputs?: any[];
        allowRollback?: boolean;
      }
    ): Promise<boolean> => {
      const unavailableReason = sideChatUnavailableReasonRef.current;
      if (unavailableReason) {
        showAppToast(unavailableReason, "info");
        return false;
      }
      const parentId = activeThreadIdRef.current;
      if (!parentId) {
        showAppToast(SIDE_CHAT_COPY.slashUnavailableBeforeStart, "info");
        return false;
      }

      if (options?.reuseExisting) {
        const reusable = selectReusableSideChatTab(sideChatStoreRef.current, parentId, {
          forceNewTab: options.forceNewTab,
        });
        if (reusable) {
          setSideChatStore((prev) => {
            const tabs = prev.byParentId[parentId] ?? [];
            const current = tabs.find((t) => t.tabId === reusable.tabId);
            if (!current) return prev;
            const nextAttachments = options.selectedTextAttachment
              ? [...current.selectedTextAttachments, options.selectedTextAttachment]
              : current.selectedTextAttachments;
            return upsertSideChatTab(
              prev,
              {
                ...current,
                selectedTextAttachments: nextAttachments,
                hasUnread: false,
              },
              { activate: true }
            );
          });
          openWorkbenchTab("sideChat");
          setSideChatFocusToken((n) => n + 1);
          return true;
        }
      }

      const tempId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const loadingTabId = sideChatLoadingTabId(tempId);
      const existingTabs = sideChatStoreRef.current.byParentId[parentId] ?? [];
      const index = nextSideChatIndex(existingTabs);
      const trimmedPrompt = typeof initialPrompt === "string" ? initialPrompt.trim() : "";
      const title = deriveSideChatTabTitle({
        initialPrompt: trimmedPrompt || undefined,
        index,
      });

      const optimisticTab: SideChatTabRecord = {
        tabId: loadingTabId,
        parentThreadId: parentId,
        threadId: null,
        status: "loading",
        persistent: true,
        index,
        title,
        customTitle: null,
        initialPrompt: trimmedPrompt || null,
        errorMessage: null,
        turns: [],
        activeTurnId: null,
        isStreaming: false,
        hasUnread: false,
        latestTurnStatus: null,
        latestTurnError: null,
        selectedTextAttachments: options?.selectedTextAttachment
          ? [options.selectedTextAttachment]
          : [],
        composerDraft: options?.autoSubmit ? "" : trimmedPrompt,
        pendingRequests: [],
        createdAt: Date.now(),
      };

      setSideChatStore((prev) => upsertSideChatTab(prev, optimisticTab, { activate: true }));
      openWorkbenchTab("sideChat");

      try {
        const settings = await resolveSideChatLaunchSettings(parentId);
        const forked = await openSideChatSession({
          parentThreadId: parentId,
          cwd: settings.cwd || undefined,
          model: settings.model,
          reasoningEffort: settings.reasoningEffort,
          serviceTier: settings.serviceTier,
          approvalPolicy: settings.approvalPolicy,
          sandbox: settings.sandbox,
          preferPersistent: true,
        });
        knownSideChatIdsRef.current.add(forked.threadId);
        const realTabId = sideChatTabIdForThread(forked.threadId);
        setSideChatStore((prev) => {
          const parentTabs = prev.byParentId[parentId] ?? [];
          const loadingTab = parentTabs.find((t) => t.tabId === loadingTabId);
          const mergedTab: SideChatTabRecord = {
            ...(loadingTab ?? optimisticTab),
            tabId: realTabId,
            threadId: forked.threadId,
            status: "active",
            persistent: forked.persistent,
            errorMessage: null,
          };
          const replaced = loadingTab
            ? parentTabs.map((t) => (t.tabId === loadingTabId ? mergedTab : t))
            : [...parentTabs.filter((t) => t.tabId !== realTabId), mergedTab];
          const prevActive = prev.activeTabIdByParentId[parentId];
          return {
            byParentId: {
              ...prev.byParentId,
              [parentId]: replaced,
            },
            activeTabIdByParentId: {
              ...prev.activeTabIdByParentId,
              [parentId]:
                prevActive === loadingTabId || !prevActive ? realTabId : prevActive,
            },
          };
        });

        if (forked.persistent) {
          void refreshAttachedSideChats(parentId);
        }

        const submitInputs =
          options?.submittedInputs && options.submittedInputs.length > 0
            ? options.submittedInputs
            : trimmedPrompt
              ? [{ type: "text", text: trimmedPrompt }]
              : [];

        if (options?.autoSubmit && submitInputs.length > 0) {
          try {
            await dispatchSideChatTurn(
              parentId,
              realTabId,
              forked.threadId,
              submitInputs,
              trimmedPrompt
            );
          } catch {
            if (options.allowRollback) {
              setSideChatStore((prev) => removeSideChatTab(prev, parentId, realTabId));
              if (!forked.persistent) {
                void unsubscribeSideChat(forked.threadId).catch(() => {});
              }
              return false;
            }
          }
        } else if (activeThreadIdRef.current === parentId) {
          setSideChatFocusToken((n) => n + 1);
        }
        return true;
      } catch (err: any) {
        const errMsg = err?.message || SIDE_CHAT_COPY.failedToOpen;
        if (options?.allowRollback) {
          setSideChatStore((prev) => removeSideChatTab(prev, parentId, loadingTabId));
        } else {
          setSideChatStore((prev) => {
            const tabs = prev.byParentId[parentId] ?? [];
            const loadingTab = tabs.find((t) => t.tabId === loadingTabId);
            if (!loadingTab) return prev;
            return upsertSideChatTab(prev, {
              ...loadingTab,
              status: "failed",
              errorMessage: errMsg,
            });
          });
        }
        showAppToast(errMsg, "error");
        return false;
      }
    },
    [
      showAppToast,
      openWorkbenchTab,
      resolveSideChatLaunchSettings,
      refreshAttachedSideChats,
      dispatchSideChatTurn,
    ]
  );

  const handleSelectSideChatTab = useCallback((tabId: string) => {
    const parentId = activeThreadIdRef.current;
    if (!parentId) return;
    setSideChatStore((prev) => {
      const readCleared = markSideChatTabRead(prev, parentId, tabId);
      return {
        ...readCleared,
        activeTabIdByParentId: {
          ...readCleared.activeTabIdByParentId,
          [parentId]: tabId,
        },
      };
    });
    setSideChatFocusToken((n) => n + 1);
  }, []);

  const handleCloseSideChatTab = useCallback((tabId: string) => {
    const parentId = activeThreadIdRef.current;
    if (!parentId) return;
    const tabs = sideChatStoreRef.current.byParentId[parentId] ?? [];
    const target = tabs.find((t) => t.tabId === tabId);
    setSideChatStore((prev) => removeSideChatTab(prev, parentId, tabId));
    if (target && !target.persistent && target.threadId) {
      void unsubscribeSideChat(target.threadId).catch(() => {});
    }
  }, []);

  const handleSendSideChatMessage = useCallback(
    async (tabId: string, payload: SideChatSendPayload) => {
      const parentId = activeThreadIdRef.current;
      if (!parentId) return;
      const tabs = sideChatStoreRef.current.byParentId[parentId] ?? [];
      const tab = tabs.find((t) => t.tabId === tabId);
      if (!tab?.threadId || !payload.serializedText.trim()) return;
      await dispatchSideChatTurn(
        parentId,
        tabId,
        tab.threadId,
        [{ type: "text", text: payload.serializedText }],
        payload.serializedText
      );
    },
    [dispatchSideChatTurn]
  );

  const handleInterruptSideChat = useCallback(
    async (tabId: string) => {
      const parentId = activeThreadIdRef.current;
      if (!parentId) return;
      const tab = (sideChatStoreRef.current.byParentId[parentId] ?? []).find(
        (t) => t.tabId === tabId
      );
      if (!tab?.threadId) return;
      try {
        await callAppServer(
          "turn/interrupt",
          tab.activeTurnId
            ? { threadId: tab.threadId, turnId: tab.activeTurnId }
            : { threadId: tab.threadId }
        );
      } catch (err: any) {
        showAppToast(`中断侧边聊天失败：${err?.message || String(err)}`, "error");
      }
    },
    [showAppToast]
  );

  const handleRetrySideChatOpen = useCallback(
    async (tabId: string) => {
      const parentId = activeThreadIdRef.current;
      if (!parentId) return;
      const tab = (sideChatStoreRef.current.byParentId[parentId] ?? []).find(
        (t) => t.tabId === tabId
      );
      setSideChatStore((prev) => removeSideChatTab(prev, parentId, tabId));
      await handleOpenSideChat(tab?.initialPrompt || tab?.composerDraft || undefined, {
        selectedTextAttachment: tab?.selectedTextAttachments[0],
      });
    },
    [handleOpenSideChat]
  );

  const handleRecreateSideChat = useCallback(
    async (tabId: string) => {
      const parentId = activeThreadIdRef.current;
      if (!parentId) return;
      setSideChatStore((prev) => removeSideChatTab(prev, parentId, tabId));
      const ok = await handleOpenSideChat();
      if (!ok) {
        showAppToast(SIDE_CHAT_COPY.recreateError, "error");
      }
    },
    [handleOpenSideChat, showAppToast]
  );

  const handleSideChatDraftChange = useCallback((tabId: string, draft: string) => {
    const parentId = activeThreadIdRef.current;
    if (!parentId) return;
    setSideChatStore((prev) => {
      const tabs = prev.byParentId[parentId] ?? [];
      const tab = tabs.find((t) => t.tabId === tabId);
      if (!tab || tab.composerDraft === draft) return prev;
      return upsertSideChatTab(prev, { ...tab, composerDraft: draft });
    });
  }, []);

  const handleAddSideChatSelection = useCallback(
    (tabId: string, attachment: SelectedTextAttachment) => {
      const parentId = activeThreadIdRef.current;
      if (!parentId) return;
      setSideChatStore((prev) => {
        const tabs = prev.byParentId[parentId] ?? [];
        const tab = tabs.find((t) => t.tabId === tabId);
        if (!tab) return prev;
        return upsertSideChatTab(prev, {
          ...tab,
          selectedTextAttachments: [...tab.selectedTextAttachments, attachment],
        });
      });
      setSideChatFocusToken((n) => n + 1);
    },
    []
  );

  const handleRemoveSideChatSelection = useCallback((tabId: string, attachmentId: string) => {
    const parentId = activeThreadIdRef.current;
    if (!parentId) return;
    setSideChatStore((prev) => {
      const tabs = prev.byParentId[parentId] ?? [];
      const tab = tabs.find((t) => t.tabId === tabId);
      if (!tab) return prev;
      return upsertSideChatTab(prev, {
        ...tab,
        selectedTextAttachments: tab.selectedTextAttachments.filter(
          (item) => item.id !== attachmentId
        ),
      });
    });
  }, []);

  const handleRenameSideChatTab = useCallback(
    async (tabId: string) => {
      const parentId = activeThreadIdRef.current;
      if (!parentId) return;
      const tab = (sideChatStoreRef.current.byParentId[parentId] ?? []).find(
        (t) => t.tabId === tabId
      );
      if (!tab?.threadId) return;
      const input = await requestThemedPrompt({
        title: "重命名侧边聊天",
        initialValue: tab.title,
        placeholder: "输入新的侧边聊天名称",
        confirmLabel: "保存",
      });
      const nextName = input?.trim();
      if (!nextName || nextName === tab.title) return;
      try {
        await renameSideChat(tab.threadId, nextName);
        setSideChatStore((prev) => {
          const current = (prev.byParentId[parentId] ?? []).find((t) => t.tabId === tabId);
          if (!current) return prev;
          return upsertSideChatTab(prev, {
            ...current,
            customTitle: nextName,
            title: deriveSideChatTabTitle({
              customName: nextName,
              initialPrompt: current.initialPrompt,
              index: current.index,
            }),
          });
        });
        setAttachedSideChatsByParent((prev) => ({
          ...prev,
          [parentId]: (prev[parentId] ?? []).map((t) =>
            t.id === tab.threadId ? { ...t, name: nextName } : t
          ),
        }));
      } catch (err: any) {
        showAppToast(`重命名侧边聊天失败：${err?.message || String(err)}`, "error");
      }
    },
    [showAppToast, requestThemedPrompt]
  );

  const handleOpenSummarySideChatItem = useCallback(
    async (item: SummarySideChatItem) => {
      const parentId = activeThreadIdRef.current;
      if (!parentId) return;
      const existingTabs = sideChatStoreRef.current.byParentId[parentId] ?? [];
      const existing = existingTabs.find(
        (t) =>
          (item.tabId && t.tabId === item.tabId) ||
          (item.threadId && t.threadId === item.threadId)
      );
      if (existing) {
        handleSelectSideChatTab(existing.tabId);
        openWorkbenchTab("sideChat");
        return;
      }

      const sideThreadId = item.threadId || item.id;
      if (!sideThreadId) return;
      knownSideChatIdsRef.current.add(sideThreadId);
      const tabId = sideChatTabIdForThread(sideThreadId);
      const index = nextSideChatIndex(existingTabs);
      const initialTitle = item.title || deriveSideChatTabTitle({ index });
      const loadingRecord: SideChatTabRecord = {
        tabId,
        parentThreadId: parentId,
        threadId: sideThreadId,
        status: "loading",
        persistent: item.persistent !== false,
        index,
        title: initialTitle,
        customTitle: item.title || null,
        initialPrompt: null,
        errorMessage: null,
        turns: [],
        activeTurnId: null,
        isStreaming: false,
        hasUnread: false,
        latestTurnStatus: null,
        latestTurnError: null,
        selectedTextAttachments: [],
        composerDraft: "",
        pendingRequests: [],
        createdAt: item.updatedAt || Date.now(),
      };
      setSideChatStore((prev) => upsertSideChatTab(prev, loadingRecord, { activate: true }));
      openWorkbenchTab("sideChat");

      try {
        const resumed = await resumeSideChat(sideThreadId);
        if (resumed.expired) {
          setSideChatStore((prev) =>
            upsertSideChatTab(prev, {
              ...loadingRecord,
              persistent: false,
              status: "expired",
              errorMessage: SIDE_CHAT_COPY.expiredDescription,
            })
          );
          return;
        }
        let loadedTurns = resumed.turns;
        if (loadedTurns.length === 0) {
          try {
            const page = await callAppServer<any>("thread/turns/list", {
              threadId: sideThreadId,
              limit: 50,
              sortDirection: "desc",
              itemsView: "full",
            });
            loadedTurns = normalizeTurnsFromList(page, true);
          } catch {
            // Keep resumed.turns if turns/list is unsupported.
          }
        }
        const serverName =
          typeof resumed.thread?.name === "string" && resumed.thread.name.trim()
            ? resumed.thread.name.trim()
            : item.title || null;
        setSideChatStore((prev) =>
          upsertSideChatTab(prev, {
            ...loadingRecord,
            status: "active",
            persistent: !Boolean(resumed.thread?.ephemeral),
            customTitle: serverName,
            title: deriveSideChatTabTitle({ customName: serverName, index }),
            turns: loadedTurns,
            isStreaming: resumed.thread ? activityThreadIsRunning(resumed.thread) : false,
            hasUnread: false,
          })
        );
        if (activeThreadIdRef.current === parentId) {
          setSideChatFocusToken((n) => n + 1);
        }
      } catch (err: any) {
        const errMsg = err?.message || SIDE_CHAT_COPY.failedToOpen;
        setSideChatStore((prev) =>
          upsertSideChatTab(prev, {
            ...loadingRecord,
            status: "failed",
            errorMessage: errMsg,
          })
        );
        showAppToast(errMsg, "error");
      }
    },
    [handleSelectSideChatTab, openWorkbenchTab, showAppToast]
  );

  // Restore `#sidechat=<threadId>` hash deep-link when opening a parent thread
  useEffect(() => {
    if (!activeThreadId || !appServerStatus.connected || activeThreadSubagentParentId) return;
    const rawHash = window.location.hash || "";
    const match = rawHash.match(/(?:^|[#&])sidechat=([^&]+)/i);
    if (!match) return;
    const sideThreadId = decodeURIComponent(match[1]).trim();
    if (!sideThreadId) return;
    const key = `${activeThreadId}:${sideThreadId}`;
    if (consumedSideChatHashRef.current === key) return;
    consumedSideChatHashRef.current = key;
    void handleOpenSummarySideChatItem({
      id: sideThreadId,
      threadId: sideThreadId,
      title: SIDE_CHAT_COPY.title,
      persistent: true,
    });
  }, [
    activeThreadId,
    appServerStatus.connected,
    activeThreadSubagentParentId,
    handleOpenSummarySideChatItem,
  ]);

  const handleArchiveSideChatTab = useCallback(
    async (tabIdOrThreadId: string) => {
      const parentId = activeThreadIdRef.current;
      if (!parentId) return;
      const openTab = (sideChatStoreRef.current.byParentId[parentId] ?? []).find(
        (t) => t.tabId === tabIdOrThreadId || t.threadId === tabIdOrThreadId
      );
      const attached = (attachedSideChatsByParentRef.current[parentId] ?? []).find(
        (t) => t.id === tabIdOrThreadId
      );
      const sideThreadId = openTab?.threadId ?? attached?.id ?? null;
      if (!sideThreadId) return;
      const archivedTitle =
        openTab?.title || attached?.name || attached?.preview || SIDE_CHAT_COPY.title;
      try {
        await archiveSideChat(sideThreadId);
        if (openTab) {
          setSideChatStore((prev) => removeSideChatTab(prev, parentId, openTab.tabId));
        }
        setAttachedSideChatsByParent((prev) => ({
          ...prev,
          [parentId]: (prev[parentId] ?? []).filter((t) => t.id !== sideThreadId),
        }));
        showAppToast(SIDE_CHAT_COPY.sideChatArchivedToast, "success", {
          label: "撤销",
          onClick: () => {
            void (async () => {
              try {
                await unarchiveSideChat(sideThreadId);
                await refreshAttachedSideChats(parentId);
                if (activeThreadIdRef.current === parentId) {
                  await handleOpenSummarySideChatItem({
                    id: sideThreadId,
                    threadId: sideThreadId,
                    title: archivedTitle,
                    persistent: true,
                  });
                }
              } catch (undoErr: any) {
                showAppToast(
                  `恢复侧边聊天失败：${undoErr?.message || String(undoErr)}`,
                  "error"
                );
              }
            })();
          },
        });
      } catch (err: any) {
        showAppToast(`归档侧边聊天失败：${err?.message || String(err)}`, "error");
      }
    },
    [showAppToast, refreshAttachedSideChats, handleOpenSummarySideChatItem]
  );

  const handleDeleteSideChatTab = useCallback(
    async (tabId: string) => {
      const parentId = activeThreadIdRef.current;
      if (!parentId) return;
      const tab = (sideChatStoreRef.current.byParentId[parentId] ?? []).find(
        (t) => t.tabId === tabId
      );
      if (!tab?.threadId) return;
      const confirmed = await requestThemedConfirm({
        title: "删除侧边聊天",
        description: "确定要永久删除此侧边聊天吗？删除后无法恢复。",
        confirmLabel: "永久删除",
      });
      if (!confirmed) return;
      try {
        await callAppServer("thread/delete", { threadId: tab.threadId });
        setSideChatStore((prev) => removeSideChatTab(prev, parentId, tabId));
        setAttachedSideChatsByParent((prev) => ({
          ...prev,
          [parentId]: (prev[parentId] ?? []).filter((t) => t.id !== tab.threadId),
        }));
        showAppToast("侧边聊天已删除", "success");
      } catch (err: any) {
        showAppToast(`删除侧边聊天失败：${err?.message || String(err)}`, "error");
      }
    },
    [showAppToast, requestThemedConfirm]
  );

  const cleanupParentSideChats = useCallback((parentId: string) => {
    const tabs = sideChatStoreRef.current.byParentId[parentId] ?? [];
    for (const tab of tabs) {
      if (!tab.persistent && tab.threadId) {
        void unsubscribeSideChat(tab.threadId).catch(() => {});
      }
    }
    setSideChatStore((prev) => {
      if (!prev.byParentId[parentId] && !prev.activeTabIdByParentId[parentId]) return prev;
      const nextByParent = { ...prev.byParentId };
      const nextActive = { ...prev.activeTabIdByParentId };
      delete nextByParent[parentId];
      delete nextActive[parentId];
      return { byParentId: nextByParent, activeTabIdByParentId: nextActive };
    });
    setAttachedSideChatsByParent((prev) => {
      if (!prev[parentId]) return prev;
      const next = { ...prev };
      delete next[parentId];
      return next;
    });
  }, []);

  const focusMainChatOrApproval = useCallback(() => {
    const approvalTarget = document.querySelector<HTMLElement>(
      ".codex-main-area .approval-card button:not([disabled]), .codex-main-area [data-approval-card] button:not([disabled])"
    );
    if (approvalTarget) {
      approvalTarget.focus();
      return true;
    }
    if (composerTextareaRef.current) {
      composerTextareaRef.current.focus();
      return true;
    }
    return false;
  }, []);

  const focusActiveSideChat = useCallback(() => {
    const parentId = activeThreadIdRef.current;
    if (!parentId) return false;
    const tabs = sideChatStoreRef.current.byParentId[parentId] ?? [];
    if (tabs.length === 0) {
      if (!sideChatUnavailableReasonRef.current) {
        void handleOpenSideChat();
        return true;
      }
      return false;
    }
    const activeId = sideChatStoreRef.current.activeTabIdByParentId[parentId];
    const target = tabs.find((t) => t.tabId === activeId) ?? tabs[0];
    handleSelectSideChatTab(target.tabId);
    openWorkbenchTab("sideChat");
    return true;
  }, [handleOpenSideChat, handleSelectSideChatTab, openWorkbenchTab]);

  const confirmWorkModelPermissions = useCallback(async (input: {
    identity: ServiceIdentity; cwd: string | undefined; policy: ExecutionPolicy; permissionProfileId: string | null | undefined;
    currentModel: string | null; currentEffort: string | null; model: string; effort: string | null; guardianEnabled: boolean | null;
  }, signal: AbortSignal) => {
    const ticket = workPermissionRevision.current;
    const fence = async () => {
      signal.throwIfAborted(); const actual = await serviceIdentity(signal); signal.throwIfAborted();
      if (actual.accountId !== input.identity.accountId || actual.userId !== input.identity.userId || actual.generation !== input.identity.generation) throw Error("模型选择期间账号已变化。");
      if (ticket !== workPermissionRevision.current) throw Error("模型选择期间权限已变化，请重新选择。");
    };
    await fence();
    const [{ config }, { requirements }] = await Promise.all([configRead(input.cwd, true), configRequirementsRead()]);
    await fence();
    const decision = decideWorkModelPermissions({ isConfigDataPending: false, requirements, resolvedConfig: config,
      current: { model: input.currentModel, reasoningEffort: input.currentEffort, permissionProfileId: input.permissionProfileId,
        agentMode: input.policy.approvalsReviewer === "auto_review" || input.policy.approvalsReviewer === "guardian_subagent" ? "guardian-approvals"
          : input.policy.sandboxPolicy.type === "dangerFullAccess" ? "full-access" : input.policy.sandboxPolicy.type === "readOnly" ? "read-only"
            : typeof input.policy.approvalPolicy === "object" ? "granular" : "auto" },
      candidate: { model: input.model, reasoningEffort: input.effort }, statsigGuardianEnabled: input.guardianEnabled,
      hasAuthoritativeGuardianApprovalDefault: null });
    if (decision.status !== "allowed") {
      showAppToast(decision.status === "not-ready" ? "此模型所需的权限尚未确认，原选择已保留。"
        : "此模型需要额外权限确认，暂时无法应用，原选择已保留。", "error");
      return false;
    }
    return true;
  }, [showAppToast]);

  const confirmHomeWorkModel = useCallback(async (selection: WorkModelSelection,
    prepared: Extract<WorkLocalSubmissionPreparation, { status: "ready" }>, signal: AbortSignal) => {
    const owner = committedWorkOwner.current, host = committedWorkHost.current;
    const permissionTicket = workPermissionRevision.current, draftPolicyTicket = committedWorkDraftPolicy.current;
    const fence = () => {
      signal.throwIfAborted();
      if (owner !== committedWorkOwner.current || host !== committedWorkHost.current
        || permissionTicket !== workPermissionRevision.current || draftPolicyTicket !== committedWorkDraftPolicy.current) throw Error("模型选择所属项目、账号或权限已变化。");
    };
    fence();
    const selected = prepared.target.selectedWorkProject;
    if (!selected || selected.type !== "local" || selected.projectId.startsWith("g-p-")) throw Error("此 Work 项目的本地工作目录尚未准备好，原模型已保留。");
    const project = sidebarProjectMembership.localProjects?.find(project => project.id === selected.projectId);
    if (!project?.serverProjectId || !project.rootPaths.length) throw Error("尚未确认 Work 本地项目，原模型已保留。");
    const selectedRoot = activeWorkspace?.path && project.rootPaths.find(root => fileDedupeKey(root) === fileDedupeKey(activeWorkspace.path));
    const cwd = selectedRoot || (project.rootPaths.length === 1 ? project.rootPaths[0] : undefined);
    if (!cwd) throw Error("请选择此 Work 项目的工作目录，原模型已保留。");
    const mapped = adaptWorkModelSelection(selection, prepared.hostModels);
    const previous = prepared.isWorkModel === false ? getModelConfiguration()
      : { model: prepared.model, reasoningEffort: prepared.reasoningEffort };
    const { config } = await configRead(cwd, true);
    fence();
    const policy = permissionMode === "custom" ? resolveConfiguredExecutionPolicy(config, cwd ? [cwd] : [])
      : resolvePresetExecutionPolicy(permissionMode, cwd ? [cwd] : [], sessionAllowNetwork);
    const confirmed = await confirmWorkModelPermissions({ identity: prepared.identity, cwd, policy,
      permissionProfileId: permissionMode === "custom" && config.default_permissions != null ? undefined : null,
      currentModel: previous.model, currentEffort: previous.reasoningEffort, model: mapped.model, effort: mapped.reasoningEffort,
      guardianEnabled: prepared.execution.defaultEnableFeatures.guardian_approval === true }, signal);
    fence();
    return confirmed;
  }, [activeWorkspace?.path, sidebarProjectMembership.localProjects, permissionMode, sessionAllowNetwork, confirmWorkModelPermissions, getModelConfiguration]);
  const onWorkHomeModelApplied = useCallback(() => { setWorkMessageRevision(value => value + 1); }, []);
  const workHomeModels = useWorkHomeModelSelection({ entryKey: workHomeSession?.key ?? "", target: workHomeSession?.target ?? null,
    appServerVersion: appServerStatus.appServerVersion, hasAttachments: attachedFiles.length > 0 || appshots.length > 0,
    confirmNativeSelection: confirmHomeWorkModel, onApplied: onWorkHomeModelApplied });
  useLayoutEffect(() => { workHomePickerRef.current = workHomeSession ? workHomeModels : null; }, [workHomeSession, workHomeModels]);
  const acceptChatPrompt = useCallback((prompt: string, clientId: string) => {
    const original = chatSubmission.current.get(clientId);
    if (!original || original.owner !== committedWorkOwner.current || original.prompt !== prompt) return;
    if (chatDraftValues.current[clientId] === prompt && chatDraftRevisions.current.get(clientId) === original.draftRevision) {
      writeChatDraft(clientId, ""); original.clearedDraftRevision = chatDraftRevisions.current.get(clientId)!;
    }
    if (original.homeRevision !== null && original.homeRevision === homePromptRevisionRef.current) {
      setThreadPrompt(null, current => current === prompt ? "" : current);
      original.clearedRevision = homePromptRevisionRef.current;
    }
  }, [setThreadPrompt, writeChatDraft]);
  const restoreChatPrompt = useCallback((prompt: string, clientId: string) => {
    const original = chatSubmission.current.get(clientId);
    if (!original || original.owner !== committedWorkOwner.current || original.prompt !== prompt) return;
    if (chatDraftValues.current[clientId] === "" && original.clearedDraftRevision !== null
      && chatDraftRevisions.current.get(clientId) === original.clearedDraftRevision) writeChatDraft(clientId, prompt);
    if (original.clearedRevision !== null && original.clearedRevision === homePromptRevisionRef.current) {
      setThreadPrompt(null, current => current === "" ? prompt : current);
    }
  }, [setThreadPrompt, writeChatDraft]);
  const navigateOptimisticChat = useCallback((clientId: string) => {
    const origin = chatStart.current;
    if (!origin || origin.owner !== committedWorkOwner.current) return false;
    if (!Object.hasOwn(chatDraftValues.current, clientId)) writeChatDraft(clientId, origin.prompt);
    chatSubmission.current.set(clientId, { owner: origin.owner, prompt: origin.prompt, homeRevision: origin.homeRevision, clearedRevision: null,
      draftRevision: origin.draftRevision ?? chatDraftRevisions.current.get(clientId) ?? 0, clearedDraftRevision: null });
    if (origin.navigation !== navigationRequestRef.current || origin.location !== window.location.pathname + window.location.search) return false;
    setActiveRoute("chatgpt-thread");
    if (activeRouteRef.current !== "chatgpt-thread") return false;
    activeThreadIdRef.current = null; setActiveThreadId(null); threadRequestRef.current++;
    const path = chatgptConversationPath({ id: clientId, projectId: origin.projectId, temporary: false });
    window.history.replaceState(window.history.state, "", path);
    return true;
  }, [setActiveRoute, writeChatDraft]);
  const chatConversationIdentity = chatEntry?.owner === modelAccountIdentity ? chatEntry.identity : workHomeSession?.target?.identity ?? null;
  const chatConversationIdentityRef = useRef(chatConversationIdentity);
  useLayoutEffect(() => { chatConversationIdentityRef.current = chatConversationIdentity; }, [chatConversationIdentity]);
  const chatConversation = useChatgptTextConversation({
    identity: chatConversationIdentity,
    ownerKey: JSON.stringify([modelAccountIdentity, workHostIdentity]),
    onOptimisticStart: navigateOptimisticChat, onAccepted: acceptChatPrompt, onRestore: restoreChatPrompt,
  });
  const chatListScope = JSON.stringify([modelAccountIdentity, workHostIdentity, shareAccessRevision]);
  const chatListScopeRef = useRef(chatListScope);
  useLayoutEffect(() => { chatListScopeRef.current = chatListScope; }, [chatListScope]);
  const [chatListAccessRetry, setChatListAccessRetry] = useState(0);
  const [chatListAccess, setChatListAccess] = useState<{ scope: string; loading: boolean;
    access: ChatgptConversationAccess | null; error: string | null; checkedAt: number } | null>(null);
  useEffect(() => {
    if (!appServerStatus.connected || isQuickChatWindow || isThreadWindow) { setChatListAccess(null); return; }
    const request = new AbortController(), scope = chatListScope;
    const current = () => !request.signal.aborted && chatListScopeRef.current === scope;
    setChatListAccess(previous => ({ scope, loading: true, access: previous?.scope === scope ? previous.access : null,
      error: null, checkedAt: previous?.scope === scope ? previous.checkedAt : 0 }));
    void readChatgptConversationAccess(request.signal).then(access => {
      if (current()) setChatListAccess({ scope, loading: false, access, error: null, checkedAt: Date.now() });
    }).catch(error => {
      if (current()) setChatListAccess({ scope, loading: false, access: null, error: serviceErrorMessage(error), checkedAt: Date.now() });
    });
    return () => request.abort();
  }, [chatListScope, chatListAccessRetry, appServerStatus.connected, isQuickChatWindow, isThreadWindow]);
  const currentChatListAccess = appServerStatus.connected && !isQuickChatWindow && !isThreadWindow
    && chatListAccess?.scope === chatListScope ? chatListAccess : null;
  const chatListAccessRef = useRef(currentChatListAccess);
  useLayoutEffect(() => { chatListAccessRef.current = currentChatListAccess; }, [currentChatListAccess]);
  const chatServerList = useChatgptConversationList({
    identity: currentChatListAccess?.access?.status === "enabled" ? currentChatListAccess.access.identity : null,
    ownerKey: chatListScope, includeProjectConversations: false,
  });
  const chatListUpdatedAt = useRef<{ scope: string; time: number } | null>(null);
  useEffect(() => {
    if (chatServerList.loaded) chatListUpdatedAt.current = { scope: chatListScope, time: Date.now() };
  }, [chatListScope, chatServerList.pages, chatServerList.loaded]);
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "hidden" || chatListScopeRef.current !== chatListScope) return;
      const now = Date.now();
      if (currentChatListAccess && !currentChatListAccess.loading && now - currentChatListAccess.checkedAt >= 60_000) {
        setChatListAccessRetry(value => value + 1);
      }
      if (chatServerList.loaded && chatListUpdatedAt.current?.scope === chatListScope
        && now - chatListUpdatedAt.current.time >= 300_000) void chatServerList.refresh();
    };
    window.addEventListener("visibilitychange", onVisible);
    return () => window.removeEventListener("visibilitychange", onVisible);
  }, [chatListScope, currentChatListAccess, chatServerList.loaded, chatServerList.refresh]);
  const chatRouteLocation = activeRoute === "chatgpt-thread" ? parseChatgptConversationLocation(window.location.href) : null;
  const visibleChatConversation = !chatRouteLocation || chatConversation.conversation?.clientId === chatRouteLocation.id
    || chatConversation.conversation?.serverId === chatRouteLocation.id ? chatConversation.conversation : null;
  useEffect(() => {
    const location = window.location.href, target = parseChatgptConversationLocation(location);
    if (activeRoute !== "chatgpt-thread" || !target) { setChatHistoryLoad(null); return; }
    const existing = chatConversation.conversations.find(item => item.clientId === target.id || item.serverId === target.id);
    if (existing) {
      if (chatConversation.conversation?.clientId !== existing.clientId) chatConversation.open(existing.clientId);
      setChatHistoryLoad(null); return;
    }
    if (!/^[A-Za-z0-9_-]+$/.test(target.id) || target.temporary) {
      setChatHistoryLoad({ pending: false, error: "此本地草稿或临时聊天尚不能从冷启动历史恢复。" }); return;
    }
    if (!appServerStatus.connected) { setChatHistoryLoad({ pending: false, error: "app-server 未连接，暂时无法读取聊天历史。" }); return; }
    const abort = new AbortController(), owner = modelAccountIdentity, host = workHostIdentity;
    const current = () => !abort.signal.aborted && committedWorkOwner.current === owner && committedWorkHost.current === host
      && activeRouteRef.current === "chatgpt-thread" && window.location.href === location;
    setChatHistoryLoad({ pending: true, error: null });
    void (async () => {
      const identity = await serviceIdentity(abort.signal);
      const body = await readChatgptConversation(identity, target.id, { projectId: target.projectId }, abort.signal);
      const history = decodeChatgptConversationHistory(body);
      const models = await readChatgptHistoryModelContext(identity, history, abort.signal)
        .then(result => ({ ...result, error: result.warnings.join(" ") }))
        .catch(error => ({ catalog: null, plan: null, selection: null, error: serviceErrorMessage(error) }));
      if (!current()) return;
      const { catalog, plan } = models;
      const selection = models.selection && catalog?.modelConfigBySlug[models.selection.slug]?.isWorkModeModel !== true ? models.selection : null;
      setChatCatalogError(models.error);
      setChatEntry({ identity, owner, catalog, plan, target: null, homeKey: "" });
      setChatHistoryResult({ owner, host, location, identity, history, selection, serverId: target.id, temporary: target.temporary });
    })().catch(error => { if (current()) setChatHistoryLoad({ pending: false, error: `读取聊天历史失败：${serviceErrorMessage(error)}` }); });
    return () => abort.abort();
  }, [activeRoute, appServerStatus.connected, modelAccountIdentity, workHostIdentity, chatHistoryRetry, chatHistoryLocation]);
  useEffect(() => {
    const result = chatHistoryResult;
    if (!result) return;
    if (result.owner === committedWorkOwner.current && result.host === committedWorkHost.current
      && activeRouteRef.current === "chatgpt-thread" && result.location === window.location.href) {
      const id = chatConversation.hydrate(result.identity, result.history, { serverId: result.serverId,
        selection: result.selection, temporary: result.temporary, select: true });
      setChatHistoryLoad({ pending: false, error: id ? null : "聊天身份已变化，历史未被采纳，请重试。" });
    }
    setChatHistoryResult(null);
  }, [chatHistoryResult, chatConversation.hydrate]);
  const refreshChatCatalog = useCallback(async () => {
    const entry = chatEntry, owner = modelAccountIdentity, host = workHostIdentity;
    const conversation = visibleChatConversation;
    if (!entry || entry.owner !== owner || owner !== committedWorkOwner.current || host !== committedWorkHost.current
      || chatCatalogLoading || chatCatalogRequest.current) return;
    const abort = new AbortController();
    chatCatalogRequest.current = abort;
    const current = () => !abort.signal.aborted && chatCatalogRequest.current === abort
      && committedWorkOwner.current === owner && committedWorkHost.current === host;
    setChatCatalogLoading(true);
    try {
      const result = conversation?.history ? await readChatgptHistoryModelContext(entry.identity, conversation.history, abort.signal)
        : { catalog: await readWorkModelCatalog(entry.identity, abort.signal), plan: entry.plan, selection: null, warnings: [] };
      if (!current()) return;
      setChatEntry(previous => previous?.identity === entry.identity ? { ...previous, catalog: result.catalog, plan: result.plan } : previous);
      if (conversation && result.selection && result.catalog.modelConfigBySlug[result.selection.slug]?.isWorkModeModel !== true) {
        chatConversation.fillHistoryModel(conversation.clientId, result.selection, { identity: entry.identity, ownerKey: JSON.stringify([owner, host]) });
      }
      setChatCatalogError(result.warnings.join(" "));
    } catch (error) { if (current()) setChatCatalogError(serviceErrorMessage(error)); }
    finally { if (chatCatalogRequest.current === abort) { chatCatalogRequest.current = null; setChatCatalogLoading(false); } }
  }, [chatEntry, modelAccountIdentity, workHostIdentity, chatCatalogLoading, visibleChatConversation, chatConversation.fillHistoryModel]);
  useLayoutEffect(() => () => {
    chatCatalogRequest.current?.abort(); chatCatalogRequest.current = null; setChatCatalogLoading(false);
  }, [modelAccountIdentity, workHostIdentity]);
  const previousChatRoute = useRef(activeRoute);
  useEffect(() => {
    const previous = previousChatRoute.current; previousChatRoute.current = activeRoute;
    if (previous === "chatgpt-thread" && activeRoute === "home" && chatEntry?.owner === modelAccountIdentity && chatEntry.target) {
      if (parseChatgptConversationLocation(window.location.href)) window.history.replaceState(window.history.state, "", "/");
      setWorkHomeSession({ owner: chatEntry.owner, key: chatEntry.homeKey, target: chatEntry.target, navigation: null });
    }
  }, [activeRoute, chatEntry, modelAccountIdentity]);
  useEffect(() => {
    if (chatEntry && chatEntry.owner !== modelAccountIdentity) {
      setChatEntry(null); setChatDrafts({}); chatSubmission.current.clear(); chatStart.current = null;
      chatDraftValues.current = {}; chatDraftRevisions.current.clear();
      if (activeRouteRef.current === "chatgpt-thread") setActiveRoute("home");
    }
  }, [modelAccountIdentity, chatEntry, setActiveRoute]);
  useEffect(() => {
    const conversation = chatConversation.conversation;
    if (activeRoute !== "chatgpt-thread" || !conversation) return;
    const target = parseChatgptConversationLocation(window.location.href);
    if (target && target.id !== conversation.clientId && target.id !== conversation.serverId) return;
    const path = chatgptConversationPath({ id: conversation.serverId ?? conversation.clientId, projectId: conversation.projectId, temporary: conversation.isTemporaryChat });
    if (window.location.pathname + window.location.search !== path) window.history.replaceState(window.history.state, "", path);
  }, [activeRoute, chatConversation.conversation]);
  const commitHomeWorkModel = useCallback(async (selection: WorkModelSelection) => {
    if (workHomeModelCommitting.current || sendStartPendingRef.current.has(threadRequestRef.current)) return false;
    workHomeModelRevision.current++; workHomeModelCommitting.current = true;
    try { return await workHomeModels.commit(selection); }
    finally { workHomeModelCommitting.current = false; }
  }, [workHomeModels.commit]);
  const commitHomeWorkVersion = useCallback(async (preference: { versionId: string; selectionMode: "default" | "model" }) => {
    if (workHomeModelCommitting.current || sendStartPendingRef.current.has(threadRequestRef.current)) return false;
    workHomeModelRevision.current++; workHomeModelCommitting.current = true;
    try { return await workHomeModels.saveVersion(preference); }
    finally { workHomeModelCommitting.current = false; }
  }, [workHomeModels.saveVersion]);

  useLayoutEffect(() => {
    const owner = modelAccountIdentity, host = workHostIdentity;
    let alive = true;
    workModelRequest.current++; workModelCommitting.current.clear(); setWorkModelState(null);
    const read = (threadId: string): WorkThreadModelSnapshot | null => {
      const context = workThreadContexts.current.get(threadId);
      if (!context || !workNativeModelInputs.current.connected || workNativeModelInputs.current.modelsLoading) return null;
      return { scope: context.scope, context, models: workNativeModelInputs.current.models,
        policyRevision: (threadExecutionRevisionsRef.current.get(threadId) ?? 0) + workPermissionRevision.current };
    };
    const current = (snapshot: WorkThreadModelSnapshot) => owner === committedWorkOwner.current && host === committedWorkHost.current
      && workNativeModelInputs.current.connected && snapshot.context.scope.hostIdentity === host
      && workThreadContexts.current.get(snapshot.context.threadId) === snapshot.context
      && snapshot.policyRevision === (threadExecutionRevisionsRef.current.get(snapshot.context.threadId) ?? 0) + workPermissionRevision.current;
    const controller = createWorkThreadModelSelectionController({ read, isCurrent: current,
      preparePermissions: async ({ snapshot, selection }, signal) => {
        const policy = threadExecutionPoliciesRef.current.get(snapshot.context.threadId);
        if (!policy) return null;
        return await confirmWorkModelPermissions({ identity: snapshot.scope.identity, cwd: snapshot.context.cwd ?? undefined, policy,
          permissionProfileId: snapshot.context.permissionProfileId, currentModel: snapshot.context.model,
          currentEffort: snapshot.context.reasoningEffort ?? null, model: selection.model, effort: selection.reasoningEffort,
          guardianEnabled: snapshot.context.guardianApprovalEnabledByStatsig ?? null }, signal) ? {} : false;
      }, update: async params => {
        const context = workThreadContexts.current.get(params.threadId), identity = context?.scope.identity;
        const revision = (threadExecutionRevisionsRef.current.get(params.threadId) ?? 0) + workPermissionRevision.current;
        const signal = new AbortController().signal;
        const before = await serviceIdentity(signal);
        if (!alive || !workNativeModelInputs.current.connected || revision !== (threadExecutionRevisionsRef.current.get(params.threadId) ?? 0) + workPermissionRevision.current
          || host !== committedWorkHost.current || owner !== committedWorkOwner.current
          || workThreadContexts.current.get(params.threadId) !== context || !identity || before.accountId !== identity.accountId
          || before.userId !== identity.userId || before.generation !== identity.generation) throw Error("模型选择所属账号或宿主已变化。");
        const response = await callAppServer("thread/settings/update", params);
        const after = await serviceIdentity(signal);
        if (after.accountId !== identity.accountId || after.userId !== identity.userId || after.generation !== identity.generation) throw Error("模型选择期间账号已变化。");
        return response;
      }, commit: (snapshot, next) => {
        if (!current(snapshot)) return false;
        workThreadContexts.current.set(next.threadId, next); setWorkModelRevision(value => value + 1); return true;
      } });
    workNativeModelController.current = controller;
    return () => { alive = false; workModelRequest.current++; workModelCommitting.current.clear(); if (workNativeModelController.current === controller) workNativeModelController.current = null; controller.dispose(); };
  }, [modelAccountIdentity, workHostIdentity, appServerStatus.connected, confirmWorkModelPermissions]);

  const selectWorkThreadModel = useCallback(async (configuration: ModelConfiguration) => {
    const threadId = activeThreadIdRef.current, context = threadId ? workThreadContexts.current.get(threadId) : null;
    if (!threadId || !context || !workNativeModelController.current) return;
    if (configuration.serviceTier !== null) { showAppToast("Work 速度选择暂不可用，原设置已保留。", "error"); return; }
    if (configuration.model === context.model && configuration.reasoningEffort === context.reasoningEffort) return;
    const request = ++workModelRequest.current;
    workModelCommitting.current.set(threadId, request);
    setWorkModelState({ threadId, pending: true, error: "" });
    try {
      const accepted = await workNativeModelController.current.select(threadId, configuration);
      const actual = workThreadContexts.current.get(threadId);
      if (request === workModelRequest.current) setWorkModelState({ threadId, pending: false,
        error: accepted || actual?.model === configuration.model && actual.reasoningEffort === configuration.reasoningEffort ? "" : "模型选择未确认，原设置已保留。" });
    } catch (error) {
      if (request === workModelRequest.current) setWorkModelState({ threadId, pending: false, error: `模型选择失败：${String(error)}` });
    } finally {
      if (workModelCommitting.current.get(threadId) === request) workModelCommitting.current.delete(threadId);
      setWorkModelRevision(value => value + 1);
    }
  }, [showAppToast]);

  const workspaceReviewRuns = reviewRuns.filter(run => activeWorkspace?.path &&
    attachmentIdentityKey(run.cwd) === attachmentIdentityKey(activeWorkspace.path));
  const latestReview = workspaceReviewRuns.reduce<ReviewRun | null>((latest, run) =>
    !latest || (run.startedAt ?? 0) > (latest.startedAt ?? 0) ||
      run.startedAt === latest.startedAt && run.sequence > latest.sequence ? run : latest, null);
  const reviewFindings = useMemo(() => {
    const comments = new Map<string, ReturnType<typeof parseReviewFindings>["comments"][number]>();
    const unresolved = new Map<string, ReturnType<typeof parseReviewFindings>["unresolved"][number]>();
    for (const run of reviewRuns) {
      if (run.threadId !== (activeRoute === "review" ? latestReview?.threadId : activeThreadId) || !run.turnId ||
        !["completed", "failed", "interrupted"].includes(run.status)) continue;
      const parsed = parseReviewFindings(run.text, { threadId: run.threadId, turnId: run.turnId,
        cwd: run.cwd, workspaceRoots: run.workspaceRoots });
      for (const comment of parsed.comments) comments.set(comment.id, comment);
      for (const finding of parsed.unresolved) unresolved.set(finding.id, finding);
    }
    return { comments: [...comments.values()], unresolved: [...unresolved.values()] };
  }, [reviewRuns, activeThreadId, activeRoute, latestReview?.threadId]);
  const reviewContextRef = useRef({ cwd: activeWorkspace?.path, route: activeRoute, generation: 0 });
  if (reviewContextRef.current.cwd !== activeWorkspace?.path || reviewContextRef.current.route !== activeRoute) {
    reviewContextRef.current = { cwd: activeWorkspace?.path, route: activeRoute, generation: reviewContextRef.current.generation + 1 };
  }

  // 1. Load Workspaces & Thread Metadata from Rust DesktopStateManager
  const refreshWorkspaceGenerationRef = useRef(0);
  const refreshWorkspacesAndMeta = useCallback(async () => {
    const threadPinRevision = threadPinRevisionRef.current;
    const projectPinRevision = projectPinRevisionRef.current;
    const projectAppearanceRevision =
      typeof projectAppearanceRevisionRef !== "undefined" ? projectAppearanceRevisionRef.current : 0;
    const generation = ++refreshWorkspaceGenerationRef.current;
    let wsList: WorkspaceRootItem[] | undefined;
    try {
      wsList = await tauriInvoke<WorkspaceRootItem[]>("workspace_list");
      if (generation !== refreshWorkspaceGenerationRef.current) return;
    } catch (e) {
      if (generation !== refreshWorkspaceGenerationRef.current) return;
      console.warn("workspace_list failed:", e);
      return;
    }

    try {
      const meta = await tauriInvoke<{
        pinnedThreadIds: string[];
        pinnedProjectIds?: string[];
        projectAppearances?: Record<string, ProjectAppearance>;
        archivedThreads: any[];
        workspaceHints: Record<string, string>;
        projectMembership?: SidebarProjectMembership;
      }>("threads_meta_get");
      if (generation !== refreshWorkspaceGenerationRef.current) return;
      if (meta) {
        if (threadPinRevision === threadPinRevisionRef.current) setPinnedThreadIds(meta.pinnedThreadIds || []);
        if (projectPinRevision === projectPinRevisionRef.current) setPinnedProjectIds(meta.pinnedProjectIds || []);
        if (
          typeof setProjectAppearances === "function"
          && (typeof projectAppearanceRevisionRef === "undefined"
            || projectAppearanceRevision === projectAppearanceRevisionRef.current)
        ) {
          if (meta.projectAppearances && typeof meta.projectAppearances === "object") {
            setProjectAppearances(meta.projectAppearances);
          } else {
            void tauriInvoke<Record<string, ProjectAppearance>>("project_appearances_get")
              .then((appearances) => {
                if (
                  generation === refreshWorkspaceGenerationRef.current
                  && (typeof projectAppearanceRevisionRef === "undefined"
                    || projectAppearanceRevision === projectAppearanceRevisionRef.current)
                  && appearances
                  && typeof appearances === "object"
                ) {
                  setProjectAppearances(appearances);
                }
              })
              .catch(() => {});
          }
        }
        setWorkspaceHints(meta.workspaceHints || {});
        setSidebarProjectMembership(meta.projectMembership ?? {
          threadProjectAssignments: {}, projectlessThreadIds: [], workspaceProjectAssignments: {},
        });
      }
    } catch (e) {
      if (generation !== refreshWorkspaceGenerationRef.current) return;
      console.warn("threads_meta_get failed:", e);
      return;
    }
    if (wsList && wsList.length > 0) setWorkspaces(wsList);
  }, []);

  // 2. Refresh Git Status & Branches for activeWorkspace
  const gitRefreshRequestRef = useRef(0);
  const refreshGitStatus = useCallback(async () => {
    const request = ++gitRefreshRequestRef.current;
    const cwd = activeWorkspace?.path;
    setGitContextCwd((current) => current === cwd ? current : null);
    if (!cwd) {
      setGitStatus(null);
      setGitBranches([]);
      return;
    }
    const isCurrent = () => request === gitRefreshRequestRef.current && reviewContextRef.current.cwd === cwd;
    try {
      const status = await tauriInvoke<GitStatusInfo>("git_status", {
        cwd,
      });
      if (!isCurrent()) return;
      setGitStatus(status);
    } catch {
      if (!isCurrent()) return;
      setGitStatus(null);
    }

    try {
      const branches = await tauriInvoke<string[]>("git_branches", {
        cwd,
      });
      if (!isCurrent()) return;
      if (Array.isArray(branches)) {
        setGitBranches(branches);
        setGitContextCwd(cwd);
      }
    } catch {
      if (isCurrent()) {
        setGitBranches([]);
        setGitContextCwd(null);
      }
    }
  }, [activeWorkspace?.path]);

  // 3a. Authoritative `skills/list` RPC loader (runs on Home without workspace AND workspace changes)
  const installedPluginsSummaryRef = useRef(installedPluginsSummary);
  installedPluginsSummaryRef.current = installedPluginsSummary;
  const refreshSkills = useCallback(
    async (forceReload = false) => {
      const requestId = ++skillsRequestRef.current;
      const cwd = activeThreadCwdRef.current || activeWorkspace?.path || null;
      setSkillsLoading(true);
      try {
        if (appServerStatus.connected) {
          const response = await listSkills(cwd ? [cwd] : undefined, forceReload);
          if (requestId !== skillsRequestRef.current) return;
          const { skills: listed } = flattenSkills(response);
          const pluginNameById = new Map<string, string>();
          for (const plugin of installedPluginsSummaryRef.current) {
            pluginNameById.set(plugin.id, plugin.displayName);
          }
          const dirOfPath = (filePath: string): string => {
            const trimmed = filePath.replace(/[\\/]+$/, "");
            const idx = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
            return idx > 0 ? trimmed.slice(0, idx) : trimmed;
          };
          setSkills(
            listed.map((skill) => ({
              id: skill.name,
              name: skill.name,
              displayName: skill.interface?.displayName?.trim() || null,
              description: skill.description || "",
              shortDescription:
                skill.interface?.shortDescription?.trim() ||
                skill.shortDescription?.trim() ||
                null,
              path: skill.path || "",
              dirPath: skill.path ? dirOfPath(skill.path) : "",
              installed: true,
              content: "",
              enabled: skill.enabled,
              isPublic: true,
              scope: skill.scope,
              pluginId: skill.pluginId ?? null,
              pluginName: skill.pluginId ? (pluginNameById.get(skill.pluginId) ?? null) : null,
            }))
          );
          return;
        }
      } catch (err) {
        if (requestId !== skillsRequestRef.current) return;
        console.warn("skills/list RPC failed, falling back to local scan:", err);
      } finally {
        if (requestId === skillsRequestRef.current && appServerStatus.connected) {
          setSkillsLoading(false);
        }
      }

      if (isTauriRuntime()) {
        try {
          const localList = await tauriInvoke<SkillInfoItem[]>("skills_list_local", {
            workspaceRoot: cwd,
          });
          if (requestId === skillsRequestRef.current && Array.isArray(localList)) {
            setSkills(localList);
          }
        } catch {
          // Keep existing skill list on local scan error
        }
      }
      if (requestId === skillsRequestRef.current) {
        setSkillsLoading(false);
      }
    },
    [appServerStatus.connected, activeWorkspace?.path]
  );

  // 3b. Refresh Workspace Files & AGENTS.md
  const refreshWorkspaceContext = useCallback(async () => {
    if (!activeWorkspace?.path) return;
    const cwd = activeWorkspace.path;

    void Promise.allSettled([
      tauriInvoke<{
        found: boolean;
        path: string | null;
        content: string;
      }>("workspace_agents_md", { cwd }).then((agents) => {
        if (agents) setAgentsMdInfo(agents);
      }),
      tauriInvoke<DirectoryEntryItem[]>("fs_list_dir", {
        path: cwd,
        showHidden: false,
      }).then((entries) => {
        if (entries) setWorkspaceFiles(entries.map((e) => e.name || e.path));
      }),
      tauriInvoke<ProjectScriptCommands>("detect_project_scripts", {
        cwd,
      }).then((scripts) => {
        if (scripts) setProjectScripts(scripts);
      }),
    ]);

    const timer = window.setTimeout(() => {
      tauriInvoke<WorkspaceFileHit[]>("fs_search_files", {
        cwd,
        query: null,
        limit: 80,
      })
        .then((hits) => {
          if (Array.isArray(hits)) setWorkspaceFileHits(hits);
        })
        .catch(() => {});
    }, 120);

    return () => window.clearTimeout(timer);
  }, [activeWorkspace?.path]);

  // 4. Refresh Threads & Models from codex app-server
  const refreshThreadsGenerationRef = useRef(0);
  const threadListRestoreRef = useRef<((threads: ThreadSummary[]) => void) | null>(null);
  const refreshThreads = useCallback(async (onLoaded?: (threads: ThreadSummary[]) => void) => {
    if (onLoaded) threadListRestoreRef.current = onLoaded;
    const generation = ++refreshThreadsGenerationRef.current;
    const readPages = async (stateDbOnly: boolean): Promise<ThreadSummary[] | null> => {
      let cursor: string | null = null;
      const visited = new Set<string>();
      const items = new Map<string, ThreadSummary>();
      do {
        let response: { data?: ThreadSummary[]; threads?: ThreadSummary[]; nextCursor?: string | null; readStates?: Record<string, unknown> | null } | ThreadSummary[];
        try {
          response = await callAppServer("thread/list", {
            limit: 100,
            archived: false,
            modelProviders: [],
            sortKey: "updated_at",
            sortDirection: "desc",
            ...(stateDbOnly ? { useStateDbOnly: true } : {}),
            ...(cursor !== null ? { cursor } : {}),
          });
        } catch (error) {
          if (generation !== refreshThreadsGenerationRef.current) return null;
          if (stateDbOnly && cursor === null) return readPages(false);
          throw error;
        }
        if (generation !== refreshThreadsGenerationRef.current) return null;
        const page = Array.isArray(response) ? response : response.data || response.threads || [];
        for (const thread of page) {
          if (isSubagentThread(thread)) continue;
          if (!items.has(thread.id)) {
            const receipt = Array.isArray(response) ? undefined : response.readStates?.[thread.id];
            items.set(thread.id, receipt !== undefined && isThreadReadState(receipt)
              ? { ...thread, readState: receipt } : thread);
          }
        }
        cursor = Array.isArray(response) ? null : response.nextCursor ?? null;
        if (cursor !== null) {
          if (visited.has(cursor)) throw new Error("thread/list returned a repeated cursor");
          visited.add(cursor);
        }
      } while (cursor !== null);
      if (stateDbOnly && items.size === 0) return readPages(false);
      return [...items.values()];
    };
    try {
      const list = await readPages(true);
      if (list !== null && generation === refreshThreadsGenerationRef.current) {
        setThreads(list);
        const restore = threadListRestoreRef.current;
        threadListRestoreRef.current = null;
        restore?.(list);
        setChatHistoryReady(true);
      }
    } catch (error) {
      if (generation === refreshThreadsGenerationRef.current) console.warn("thread/list refresh failed; previous list retained:", error);
    }
  }, []);

  const readStateWritesRef = useRef(new Set<string>());
  const handleSetThreadReadState = useCallback(async (threadId: string, expectedRevision: string, unread: boolean) => {
    if (!unread) {
      setSideChatStore((prev) => {
        const tabs = prev.byParentId[threadId];
        if (!tabs?.some((t) => t.hasUnread)) return prev;
        return {
          ...prev,
          byParentId: {
            ...prev.byParentId,
            [threadId]: tabs.map((t) => (t.hasUnread ? { ...t, hasUnread: false } : t)),
          },
        };
      });
      if (expectedRevision === "__sidechat_rollup__") return;
    }
    if (readStateWritesRef.current.has(threadId)) return;
    readStateWritesRef.current.add(threadId);
    try {
      const result = await callAppServer<any>("thread/readState/update", {
        threadId, expectedRevision, operation: { type: unread ? "unread" : "read" },
      });
      if (!isThreadReadState(result?.readState)) throw new Error("服务未返回有效会话已读状态");
      await refreshThreads();
    } catch (error) {
      showAppToast(`更新会话已读状态失败：${String(error)}`, "error");
      await refreshThreads();
    } finally {
      readStateWritesRef.current.delete(threadId);
    }
  }, [refreshThreads, showAppToast]);

  const refreshModels = useCallback(async () => {
    const revision = ++modelCatalogRevisionRef.current;
    setModelsLoading(true);
    setModelsError(null);
    try {
      const providerArg = typeof modelListProviderRef !== "undefined" ? modelListProviderRef.current : null;
      const ephemeral =
        providerArg && typeof temporaryCustomProvidersRef !== "undefined"
          ? temporaryCustomProvidersRef.current.find((p) => p.id === providerArg)
          : null;
      const list = ephemeral
        ? buildTemporaryProviderModels(ephemeral)
        : providerArg
          ? await loadModelCatalog(providerArg)
          : await loadModelCatalog();
      if (revision !== modelCatalogRevisionRef.current) return;
      setModels(list);
    } catch (error) {
      if (revision === modelCatalogRevisionRef.current) setModelsError(`读取模型失败：${String(error)}`);
    } finally {
      if (revision === modelCatalogRevisionRef.current) setModelsLoading(false);
    }
  }, []);

  const refreshModelProviders = useCallback(async (cwdOverride?: string) => {
    const revision = ++modelProviderRevisionRef.current;
    try {
      const snapshot = await loadModelProviders(cwdOverride);
      if (revision !== modelProviderRevisionRef.current) return;
      setModelProviderCatalog(snapshot);
      setTemporaryModelProvider((prev) => {
        if (!prev) return null;
        if (snapshot.managedProviderId) return null;
        if (prev === snapshot.defaultProviderId) return null;
        const inCatalog = snapshot.providers.some((p) => p.id === prev);
        const inEphemeral = temporaryCustomProvidersRef.current.some((p) => p.id === prev);
        if (!inCatalog && !inEphemeral) return null;
        return prev;
      });
    } catch (error) {
      console.warn("loadModelProviders failed:", error);
    }
  }, []);

  const refreshPendingRequests = useCallback(async function refreshPendingRequests() {
    const revision = pendingRequestRevisionRef.current;
    try {
      const list = await tauriInvoke<PendingServerRequest[]>("app_server_pending_requests");
      if (revision !== pendingRequestRevisionRef.current) {
        void refreshPendingRequests();
        return;
      }
      if (Array.isArray(list)) setPendingRequests(list);
    } catch (e) {
      console.warn("app_server_pending_requests failed:", e);
    }
  }, []);

  const refreshConfigOverview = useCallback(async () => {
    try {
      const overview = await tauriInvoke<CodexConfigOverview>("config_read");
      if (overview) {
        setConfigOverview(overview);
        if (overview.temperature !== undefined && overview.temperature !== null) {
          setSessionTemperature(overview.temperature);
        }
        if (overview.topP !== undefined && overview.topP !== null) {
          setSessionTopP(overview.topP);
        }
        if (overview.maxOutputTokens !== undefined && overview.maxOutputTokens !== null) {
          setSessionMaxTokens(overview.maxOutputTokens);
        }
        if (overview.webSearchMode) {
          setSessionWebSearch(overview.webSearchMode as any);
        }
        if (overview.allowNetwork !== undefined && overview.allowNetwork !== null) {
          setSessionAllowNetwork(overview.allowNetwork);
        }
        if (overview.outputVerbosity) {
          setSessionVerbosity(overview.outputVerbosity as any);
        }
        if (overview.instructions) {
          setCustomInstructions(overview.instructions);
        }
      }
    } catch (e) {
      console.warn("config_read failed:", e);
    }
  }, []);

  const handleSelectTemporaryModelProvider = useCallback((providerId: string | null) => {
    if (modelProviderCatalog.managedProviderId) {
      showAppToast("服务提供商由组织策略管理，无法临时切换。", "info");
      return;
    }
    const trimmed = providerId?.trim() || null;
    const normalized = !trimmed || trimmed === modelProviderCatalog.defaultProviderId ? null : trimmed;
    setTemporaryModelProvider(normalized);
    temporaryModelProviderRef.current = normalized;
    const targetName =
      mergedModelProviders.find((p) => p.id === (normalized || modelProviderCatalog.defaultProviderId))?.name ||
      normalized ||
      modelProviderCatalog.defaultProviderId;
    if (normalized) {
      showAppToast(`已临时切换服务提供商至「${targetName}」（未修改配置文件）`, "info");
    } else {
      showAppToast(`已恢复默认服务提供商「${targetName}」`, "info");
    }
  }, [mergedModelProviders, modelProviderCatalog, showAppToast]);

  const handleOpenCreateTemporaryProvider = useCallback(() => {
    if (modelProviderCatalog.managedProviderId) {
      showAppToast("服务提供商由组织策略管理，无法新建临时提供商。", "info");
      return;
    }
    setEditingTempProviderId(null);
    setTempProviderDialogOpen(true);
  }, [modelProviderCatalog.managedProviderId, showAppToast]);

  const handleEditTemporaryProvider = useCallback((providerId: string) => {
    setEditingTempProviderId(providerId);
    setTempProviderDialogOpen(true);
  }, []);

  const handleSaveTemporaryProvider = useCallback((provider: TemporaryCustomModelProvider, isEdit: boolean) => {
    const nextList = isEdit
      ? temporaryCustomProvidersRef.current.map((item) => (item.id === provider.id ? provider : item))
      : [...temporaryCustomProvidersRef.current, provider];
    temporaryCustomProvidersRef.current = nextList;
    setTemporaryCustomProviders(nextList);
    setTemporaryModelProvider(provider.id);
    temporaryModelProviderRef.current = provider.id;
    activeTemporaryCustomProviderRef.current = provider;
    modelListProviderRef.current = provider.id;
    setModels(buildTemporaryProviderModels(provider));
    setModelsError(null);
    setModelsLoading(false);
    showAppToast(
      isEdit
        ? `已更新临时服务提供商「${provider.name}」（仅内存，未修改 config.toml）`
        : `已新建并临时切换至「${provider.name}」（仅内存，未修改 config.toml）`,
      "info"
    );
  }, [showAppToast]);

  const handleDeleteTemporaryProvider = useCallback((providerId: string) => {
    const target = temporaryCustomProvidersRef.current.find((item) => item.id === providerId);
    const nextList = temporaryCustomProvidersRef.current.filter((item) => item.id !== providerId);
    temporaryCustomProvidersRef.current = nextList;
    setTemporaryCustomProviders(nextList);
    if (temporaryModelProviderRef.current === providerId) {
      setTemporaryModelProvider(null);
      temporaryModelProviderRef.current = null;
      activeTemporaryCustomProviderRef.current = null;
      showAppToast(`已删除临时提供商「${target?.name || providerId}」，已恢复默认提供商`, "info");
    } else {
      showAppToast(`已删除临时提供商「${target?.name || providerId}」`, "info");
    }
  }, [showAppToast]);

  const handleSetDefaultModelProvider = useCallback(async (providerId: string) => {
    const trimmed = providerId.trim();
    if (!trimmed) return;
    try {
      await setDefaultModelProvider(trimmed);
      setTemporaryModelProvider(null);
      temporaryModelProviderRef.current = null;
      modelListProviderRef.current = null;
      await Promise.all([
        refreshModelProviders(activeWorkspace?.path || undefined),
        refreshConfigOverview(),
      ]);
      await modelSelection.refreshPreferences();
      await refreshModels();
      const targetName = modelProviderCatalog.providers.find((p) => p.id === trimmed)?.name || trimmed;
      showAppToast(`已将「${targetName}」设为默认服务提供商（已写入配置）`, "success");
    } catch (error) {
      showAppToast(`设置默认服务提供商失败：${String(error)}`, "error");
    }
  }, [activeWorkspace?.path, modelProviderCatalog.providers, modelSelection, refreshConfigOverview, refreshModelProviders, refreshModels, showAppToast]);

  const refreshRateLimits = useCallback(async () => {
    try {
      const limits = await callAppServer<any>("account/rateLimits/read", {});
      setRateLimits(limits ?? null);
    } catch (e) {
      console.warn("account/rateLimits/read failed:", e);
    }
  }, []);

  const refreshAccount = useCallback(async () => {
    const request = ++accountReadRequestRef.current;
    setRateLimits(null);
    try {
      const info = await callAppServer<AccountReadResult>("account/read", {});
      if (request !== accountReadRequestRef.current) return;
      setAccountInfo(info ?? null);
    } catch (e) {
      if (request !== accountReadRequestRef.current) return;
      setAccountInfo(null);
      console.warn("account/read failed:", e);
    }
    try {
      const limits = await callAppServer<any>("account/rateLimits/read", {});
      if (request !== accountReadRequestRef.current) return;
      setRateLimits(limits ?? null);
    } catch (e) {
      if (request !== accountReadRequestRef.current) return;
      setRateLimits(null);
      console.warn("account/rateLimits/read failed:", e);
    }
  }, []);

  const notificationState = useNotificationPreferences();
  const gitPreferencesState = useGitPreferences();
  const codeReviewPreferencesState = useCodeReviewPreferences();
  const externalImportsState = useExternalImports(async () => {
    await Promise.all([refreshConfigOverview(), refreshModelProviders(), refreshModels(), refreshThreads()]);
  });
  const notificationContextRef = useRef({ route: activeRoute, ready: false });
  const notificationAccountRef = useRef<string | null>(null);
  const notificationNativeActionRef = useRef<(event: any) => Promise<void>>(async () => {});
  notificationContextRef.current = { route: activeRoute, ready: notificationState.ready };
  useEffect(() => () => { notificationContextRef.current.ready = false; }, []);
  useEffect(() => {
    let disposed = false;
    notificationAccountRef.current = null;
    if (accountInfo !== null && appServerStatus.connected) {
      void tauriInvoke<{accountKey: string}>("notification_account_context").then(context => {
        if (!disposed) notificationAccountRef.current = context.accountKey;
      }).catch(error => { if (!disposed) showAppToast(`通知身份读取失败：${String(error)}`, "error"); });
    }
    const off = tauriListen("chatgpt-service:invalidated", () => { notificationAccountRef.current = null; });
    off.catch(error => { if (!disposed) showAppToast(`通知身份订阅失败：${String(error)}`, "error"); });
    return () => { disposed = true; off.then(stop => stop()).catch(() => {}); };
  }, [accountInfo, appServerStatus.connected]);
  useEffect(() => {
    void tauriInvoke("notification_view_update", {
      threadId: activeRoute === "thread" || isQuickChatWindow ? activeThreadId : null,
    }).catch(error => showAppToast(`通知窗口状态更新失败：${String(error)}`, "error"));
  }, [activeRoute, activeThreadId, isQuickChatWindow]);
  useEffect(() => {
    let disposed = false;
    const off = tauriListen<any>("desktop-notification-event", event => {
      if (disposed) return;
      if (event.kind === "failed") { showAppToast(`系统通知显示失败：${String(event.error || "未知错误")}`, "error"); return; }
      if (event.kind === "activated") void notificationNativeActionRef.current(event)
        .catch(error => showAppToast(`打开通知失败：${String(error)}`, "error"));
    });
    off.catch(error => { if (!disposed) showAppToast(`通知订阅失败：${String(error)}`, "error"); });
    return () => { disposed = true; off.then(stop => stop()).catch(() => {}); };
  }, []);
  useEffect(() => {
    const hideVisible = () => {
      if (activeRoute !== "thread" || !activeThreadId || !document.hasFocus()) return;
      void tauriInvoke("desktop_notification_hide_conversation", { hostId: "local", threadId: activeThreadId,
        messageCreatedAtOrBefore: Date.now() }).catch(error => showAppToast(`撤回已读通知失败：${String(error)}`, "error"));
    };
    hideVisible();
    window.addEventListener("focus", hideVisible);
    return () => window.removeEventListener("focus", hideVisible);
  }, [activeRoute, activeThreadId]);
  const dispatchNotification = useMemo(() => createNotificationDispatcher({
    preferences: () => notificationState.current.current,
    focused: () => document.hasFocus() && !document.hidden,
    visible: threadId => notificationContextRef.current.route === "thread" && threadId === activeThreadIdRef.current,
    nativeClaim: event => tauriInvoke("notification_claim", {
      eventId: JSON.stringify([event.accountKey, event.id]), category: event.category, threadId: event.threadId ?? null,
    }),
    send: (title, body, event) => event.threadId ? tauriInvoke("desktop_notification_show", { payload: {
      id: event.id, hostId: "local", threadId: event.threadId, title, body,
      requestId: event.requestId, requestNonce: event.requestNonce, createdAt: event.createdAt, accountKey: event.accountKey,
      actions: event.actions, persistent: event.category === "permission" || event.category === "question",
    } }) : Promise.resolve({ status: "suppressed" }),
    play: (sound, kind) => playNotificationChime(kind, sound),
    onError: error => showAppToast(`通知发送失败：${String(error)}`, "error"),
  }), []);
  const notify = useCallback((event: NotificationEvent) => {
    const accountKey = notificationAccountRef.current;
    if (!accountKey) return Promise.resolve();
    return dispatchNotification({ ...event, accountKey, createdAt: event.createdAt ?? Date.now(),
      valid: () => notificationAccountRef.current === accountKey && event.valid?.() !== false });
  }, [dispatchNotification]);
  useEffect(() => {
    let cancelled = false;
    const revision = composerEnterRevisionRef.current;
    const tauriLoad = tauriInvoke("desktop_state_get", { key: "composerEnterBehavior" }).then((value) => {
      if (!cancelled && revision === composerEnterRevisionRef.current) {
        setComposerEnterBehavior(normalizeComposerEnterBehavior(value));
      }
    }).catch((error) => {
      if (!cancelled && revision === composerEnterRevisionRef.current) setComposerEnterError(`读取发送快捷键失败：${String(error)}`);
    });
    tauriLoad.finally(() => {
      if (!cancelled && revision === composerEnterRevisionRef.current) {
        composerEnterPendingRef.current = false;
        setComposerEnterSaving(false);
      }
    });
    return () => { cancelled = true; };
  }, []);

  const handleSetComposerEnterBehavior = useCallback(async (value: ComposerEnterBehavior) => {
    if (composerEnterPendingRef.current) return;
    const next = normalizeComposerEnterBehavior(value);
    const previous = composerEnterBehavior;
    ++composerEnterRevisionRef.current;
    composerEnterPendingRef.current = true;
    setComposerEnterSaving(true);
    setComposerEnterError(null);
    setComposerEnterBehavior(next);
    let written = false;
    try {
      await tauriInvoke("desktop_state_set", { key: "composerEnterBehavior", value: next });
      written = true;
      const saved = await tauriInvoke("desktop_state_get", { key: "composerEnterBehavior" });
      if (saved !== next) throw new Error("发送快捷键读回结果与保存值不一致");
      setComposerEnterBehavior(normalizeComposerEnterBehavior(saved));
    } catch (error) {
      if (!written) setComposerEnterBehavior(previous);
      setComposerEnterError(`${written ? "已保存，但确认失败" : "保存失败，已还原"}：${String(error)}`);
    } finally {
      composerEnterPendingRef.current = false;
      setComposerEnterSaving(false);
    }
  }, [composerEnterBehavior]);

  useEffect(() => {
    let cancelled = false;
    tauriInvoke("desktop_state_get", { key: "followUpQueueMode" }).then(value => {
      if (!cancelled) setFollowUpMode(normalizeFollowUpMode(value));
    }).catch(() => {
      if (!cancelled) setFollowUpError("无法读取后续消息的处理方式");
    }).finally(() => {
      if (cancelled) return;
      followUpPendingRef.current = false;
      setFollowUpSaving(false);
    });
    return () => { cancelled = true; };
  }, []);

  const handleSetFollowUpMode = useCallback(async (value: FollowUpMode) => {
    if (followUpPendingRef.current || (value === followUpMode && !followUpError)) return;
    followUpPendingRef.current = true;
    setFollowUpSaving(true);
    setFollowUpError("");
    try {
      await tauriInvoke("desktop_state_set", { key: "followUpQueueMode", value });
      const saved = await tauriInvoke("desktop_state_get", { key: "followUpQueueMode" });
      if (saved !== value) throw new Error("保存后读回不一致");
      setFollowUpMode(value);
    } catch (error) {
      setFollowUpError(`无法保存后续消息的处理方式：${String(error)}`);
    } finally {
      followUpPendingRef.current = false;
      setFollowUpSaving(false);
    }
  }, [followUpMode, followUpError]);

  useEffect(() => {
    let cancelled = false;
    tauriInvoke("desktop_state_get", { key: "show-context-window-usage" }).then(value => {
      if (!cancelled) setContextUsageVisible(value === true);
    }).catch(() => {
      if (!cancelled) setContextUsageError("无法读取上下文窗口用量设置");
    }).finally(() => {
      if (cancelled) return;
      contextUsagePendingRef.current = false;
      setContextUsageSaving(false);
    });
    return () => { cancelled = true; };
  }, []);

  const handleSetContextUsageVisible = useCallback(async (value: boolean) => {
    if (contextUsagePendingRef.current || value === contextUsageVisible) return;
    contextUsagePendingRef.current = true;
    setContextUsageSaving(true);
    setContextUsageError("");
    try {
      await tauriInvoke("desktop_state_set", { key: "show-context-window-usage", value });
      const saved = await tauriInvoke("desktop_state_get", { key: "show-context-window-usage" });
      if (saved !== value) throw new Error("保存后读回不一致");
      setContextUsageVisible(value);
    } catch (error) {
      setContextUsageError(`无法保存上下文窗口用量设置：${String(error)}`);
    } finally {
      contextUsagePendingRef.current = false;
      setContextUsageSaving(false);
    }
  }, [contextUsageVisible]);

  useEffect(() => {
    let cancelled = false;
    tauriInvoke("desktop_state_get", { key: LOCALE_OVERRIDE_KEY }).then(value => {
      if (!cancelled) setAppLocaleOverride(normalizeLocaleOverride(value));
    }).catch(() => {
      if (!cancelled) setAppLocaleError("无法读取应用语言设置");
    }).finally(() => {
      if (cancelled) return;
      appLocalePendingRef.current = false;
      setAppLocaleSaving(false);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const resolved = resolveDocumentLocale(appLocaleOverride);
    document.documentElement.lang = resolved.lang;
    document.documentElement.dir = resolved.dir;
    if (appLocaleOverride) {
      document.documentElement.dataset.localeOverride = appLocaleOverride;
    } else {
      delete document.documentElement.dataset.localeOverride;
    }
  }, [appLocaleOverride]);

  const handleSetAppLocaleOverride = useCallback(async (value: string | null) => {
    const normalized = normalizeLocaleOverride(value);
    if (appLocalePendingRef.current || (normalized === appLocaleOverride && !appLocaleError)) return;
    appLocalePendingRef.current = true;
    setAppLocaleSaving(true);
    setAppLocaleError("");
    try {
      await tauriInvoke("desktop_state_set", { key: LOCALE_OVERRIDE_KEY, value: normalized });
      const saved = await tauriInvoke("desktop_state_get", { key: LOCALE_OVERRIDE_KEY });
      if (normalizeLocaleOverride(saved) !== normalized) throw new Error("保存后读回不一致");
      setAppLocaleOverride(normalized);
    } catch (error) {
      setAppLocaleError(`无法保存应用语言设置：${String(error)}`);
    } finally {
      appLocalePendingRef.current = false;
      setAppLocaleSaving(false);
    }
  }, [appLocaleOverride, appLocaleError]);

  useEffect(() => {
    let cancelled = false;
    tauriInvoke("desktop_state_get", { key: CONFIRM_BEFORE_CLOSE_KEY }).then(value => {
      if (!cancelled) {
        const normalized = normalizeConfirmBeforeClose(value);
        confirmBeforeCloseRef.current = normalized;
        setConfirmBeforeClose(normalized);
      }
    }).catch(() => {
      if (!cancelled) setConfirmBeforeCloseError("无法读取窗口关闭偏好设置");
    }).finally(() => {
      if (cancelled) return;
      confirmBeforeClosePendingRef.current = false;
      setConfirmBeforeCloseSaving(false);
    });
    return () => { cancelled = true; };
  }, []);

  const handleSetConfirmBeforeClose = useCallback(async (value: ConfirmBeforeCloseMode) => {
    const normalized = normalizeConfirmBeforeClose(value);
    if (confirmBeforeClosePendingRef.current || (normalized === confirmBeforeClose && !confirmBeforeCloseError)) return;
    confirmBeforeClosePendingRef.current = true;
    setConfirmBeforeCloseSaving(true);
    setConfirmBeforeCloseError("");
    try {
      await tauriInvoke("desktop_state_set", { key: CONFIRM_BEFORE_CLOSE_KEY, value: normalized });
      const saved = await tauriInvoke("desktop_state_get", { key: CONFIRM_BEFORE_CLOSE_KEY });
      if (normalizeConfirmBeforeClose(saved) !== normalized) throw new Error("保存后读回不一致");
      confirmBeforeCloseRef.current = normalized;
      setConfirmBeforeClose(normalized);
    } catch {
      setConfirmBeforeCloseError("无法保存窗口关闭偏好设置");
    } finally {
      confirmBeforeClosePendingRef.current = false;
      setConfirmBeforeCloseSaving(false);
    }
  }, [confirmBeforeClose, confirmBeforeCloseError]);

  const handleConfirmWindowClose = useCallback(async () => {
    if (windowCloseSubmitting) return;
    setWindowCloseSubmitting(true);
    try {
      if (windowCloseDontAskAgain) {
        try {
          await tauriInvoke("desktop_state_set", { key: CONFIRM_BEFORE_CLOSE_KEY, value: "never" });
          confirmBeforeCloseRef.current = "never";
          setConfirmBeforeClose("never");
          setConfirmBeforeCloseError("");
        } catch {
          // Do not block closing the window if persisting "do not ask again" fails.
        }
      }
      setWindowCloseConfirmOpen(false);
      if (isTauriRuntime()) {
        allowWindowCloseRef.current = true;
        try {
          const { getCurrentWindow } = await import("@tauri-apps/api/window");
          await getCurrentWindow().destroy();
        } catch (error) {
          allowWindowCloseRef.current = false;
          showAppToast(`无法关闭窗口：${String(error)}`, "error");
        }
      }
    } finally {
      setWindowCloseSubmitting(false);
    }
  }, [windowCloseDontAskAgain, windowCloseSubmitting, showAppToast]);

  useEffect(() => {
    if (!isTauriRuntime() || isQuickChatWindow) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void import("@tauri-apps/api/window").then(async ({ getCurrentWindow }) => {
      if (disposed) return;
      const stop = await getCurrentWindow().onCloseRequested((event) => {
        if (allowWindowCloseRef.current) return;
        if (!isThreadWindow) {
          const behavior = windowCloseBehaviorRef.current;
          if (behavior === "minimizeToTray" || behavior === "minimize") {
            event.preventDefault();
            void tauriInvoke("window_minimize_or_hide", { toTray: behavior === "minimizeToTray" })
              .catch(() => getCurrentWindow().minimize())
              .catch((error) => {
                showAppToast(`无法最小化窗口：${String(error)}`, "error");
              });
            return;
          }
        }
        if (confirmBeforeCloseRef.current === "always") {
          event.preventDefault();
          setWindowCloseDontAskAgain(false);
          setWindowCloseConfirmOpen(true);
        }
      });
      if (disposed) {
        stop();
        return;
      }
      unlisten = stop;
    }).catch(console.error);
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [isQuickChatWindow, isThreadWindow, showAppToast]);

  useEffect(() => {
    if (isQuickChatWindow) return;
    const onWindowCloseShortcut = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229 || keyboardState.capturing.current) return;
      if (!((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "w")) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest?.(".xterm")) return;
      event.preventDefault();
      if (confirmBeforeCloseRef.current === "never") {
        if (isTauriRuntime()) {
          allowWindowCloseRef.current = true;
          void import("@tauri-apps/api/window")
            .then(({ getCurrentWindow }) => getCurrentWindow().destroy())
            .catch((error) => {
              allowWindowCloseRef.current = false;
              showAppToast(`无法关闭窗口：${String(error)}`, "error");
            });
        }
        return;
      }
      setWindowCloseDontAskAgain(false);
      setWindowCloseConfirmOpen(true);
    };
    window.addEventListener("keydown", onWindowCloseShortcut);
    return () => window.removeEventListener("keydown", onWindowCloseShortcut);
  }, [isQuickChatWindow, keyboardState.capturing, showAppToast]);

  useDialogFocusTrap(
    windowCloseConfirmOpen && !isQuickChatWindow,
    "window-close-confirm-dialog",
    () => setWindowCloseConfirmOpen(false),
    !windowCloseSubmitting,
  );
  useDialogFocusTrap(
    Boolean(revertConfirmTurnId) && !isQuickChatWindow,
    "revert-turn-confirm-dialog",
    () => setRevertConfirmTurnId(null),
    !revertSubmitting,
  );
  useDialogFocusTrap(
    Boolean(fullAccessConfirmScope) && !isQuickChatWindow,
    "full-access-confirm-dialog",
    () => setFullAccessConfirmScope(null),
    true,
  );
  useDialogFocusTrap(
    Boolean(themedDialog),
    "app-themed-dialog",
    () => closeThemedDialog(false),
    true,
  );

  useEffect(() => {
    let cancelled = false;
    tauriInvoke("desktop_state_get", { key: WINDOW_CLOSE_BEHAVIOR_KEY }).then(value => {
      if (cancelled) return;
      if (value === "minimizeToTray" || value === "minimize" || value === "exit") {
        windowCloseBehaviorRef.current = value;
        setWindowCloseBehavior(value);
      }
    }).catch(() => {});
    tauriInvoke("desktop_state_get", { key: HOME_PROJECTLESS_KEY }).then(value => {
      if (cancelled || value !== true) return;
      homeProjectlessPrefRef.current = true;
      if (activeRouteRef.current === "home" && !activeThreadIdRef.current) {
        pendingProjectlessRef.current = true;
        setHomeProjectlessTick(n => n + 1);
      }
    }).catch(() => {});
    tauriInvoke("desktop_state_get", { key: ENABLED_REASONING_EFFORTS_KEY }).then(value => {
      if (!cancelled && Array.isArray(value)) {
        setEnabledReasoningEfforts(normalizeEnabledReasoningEfforts(value));
      }
    }).catch(() => {});
    tauriInvoke("desktop_state_get", { key: COMPOSER_SPELL_CHECK_KEY }).then(value => {
      if (!cancelled && typeof value === "boolean") setComposerSpellCheck(value);
    }).catch(() => {});
    tauriInvoke("desktop_state_get", { key: FOCUS_COMPLETED_RESPONSES_KEY }).then(value => {
      if (!cancelled && typeof value === "boolean") setFocusCompletedResponses(value);
    }).catch(() => {});
    tauriInvoke("desktop_state_get", { key: CODE_REVIEW_COLLAPSE_TEST_FILES_KEY }).then(value => {
      if (!cancelled && typeof value === "boolean") setCollapseTestFiles(value);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const handleSetWindowCloseBehavior = useCallback(async (value: "minimizeToTray" | "minimize" | "exit") => {
    setWindowCloseBehaviorSaving(true);
    setWindowCloseBehaviorError("");
    try {
      await tauriInvoke("desktop_state_set", { key: WINDOW_CLOSE_BEHAVIOR_KEY, value });
      const saved = await tauriInvoke("desktop_state_get", { key: WINDOW_CLOSE_BEHAVIOR_KEY });
      if (saved !== value) throw new Error("保存后读回不一致");
      windowCloseBehaviorRef.current = value;
      setWindowCloseBehavior(value);
    } catch {
      setWindowCloseBehaviorError("无法更新关闭按钮偏好设置");
    } finally {
      setWindowCloseBehaviorSaving(false);
    }
  }, []);

  const handleSetEnabledReasoningEfforts = useCallback(async (next: string[]) => {
    const normalized = normalizeEnabledReasoningEfforts(next);
    setEnabledReasoningEffortsSaving(true);
    setEnabledReasoningEffortsError("");
    try {
      await tauriInvoke("desktop_state_set", { key: ENABLED_REASONING_EFFORTS_KEY, value: normalized });
      const saved = await tauriInvoke("desktop_state_get", { key: ENABLED_REASONING_EFFORTS_KEY });
      setEnabledReasoningEfforts(normalizeEnabledReasoningEfforts(saved));
    } catch {
      setEnabledReasoningEffortsError("无法更新推理级别偏好设置");
    } finally {
      setEnabledReasoningEffortsSaving(false);
    }
  }, []);

  const handleSetComposerSpellCheck = useCallback(async (value: boolean) => {
    setComposerSpellCheckSaving(true);
    setComposerSpellCheckError("");
    try {
      await tauriInvoke("desktop_state_set", { key: COMPOSER_SPELL_CHECK_KEY, value });
      const saved = await tauriInvoke("desktop_state_get", { key: COMPOSER_SPELL_CHECK_KEY });
      if (saved !== value) throw new Error("保存后读回不一致");
      setComposerSpellCheck(value);
    } catch {
      setComposerSpellCheckError("未能保存拼写检查偏好设置");
    } finally {
      setComposerSpellCheckSaving(false);
    }
  }, []);

  const handleSetFocusCompletedResponses = useCallback(async (value: boolean) => {
    setFocusCompletedResponsesSaving(true);
    setFocusCompletedResponsesError("");
    try {
      await tauriInvoke("desktop_state_set", { key: FOCUS_COMPLETED_RESPONSES_KEY, value });
      const saved = await tauriInvoke("desktop_state_get", { key: FOCUS_COMPLETED_RESPONSES_KEY });
      if (saved !== value) throw new Error("保存后读回不一致");
      setFocusCompletedResponses(value);
    } catch {
      setFocusCompletedResponsesError("未能保存响应聚焦偏好设置");
    } finally {
      setFocusCompletedResponsesSaving(false);
    }
  }, []);

  const handleSetCollapseTestFiles = useCallback(async (value: boolean) => {
    setCollapseTestFilesSaving(true);
    setCollapseTestFilesError("");
    try {
      await tauriInvoke("desktop_state_set", { key: CODE_REVIEW_COLLAPSE_TEST_FILES_KEY, value });
      const saved = await tauriInvoke("desktop_state_get", { key: CODE_REVIEW_COLLAPSE_TEST_FILES_KEY });
      if (saved !== value) throw new Error("保存后读回不一致");
      setCollapseTestFiles(value);
    } catch {
      setCollapseTestFilesError("未能保存测试文件折叠偏好设置");
    } finally {
      setCollapseTestFilesSaving(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    tauriInvoke("desktop_state_get", { key: DEFAULT_WORKSPACE_FULL_VIEW_KEY }).then(value => {
      if (!cancelled) setDefaultWorkspaceFullView(value === true);
    }).catch(() => {
      if (!cancelled) setDefaultWorkspaceFullViewError("无法读取完整视图偏好设置");
    }).finally(() => {
      if (cancelled) return;
      defaultWorkspaceFullViewPendingRef.current = false;
      setDefaultWorkspaceFullViewReady(true);
      setDefaultWorkspaceFullViewSaving(false);
    });
    return () => { cancelled = true; };
  }, []);

  const handleSetDefaultWorkspaceFullView = useCallback(async (value: boolean) => {
    if (defaultWorkspaceFullViewPendingRef.current || (value === defaultWorkspaceFullView && !defaultWorkspaceFullViewError)) return;
    defaultWorkspaceFullViewPendingRef.current = true;
    setDefaultWorkspaceFullViewSaving(true);
    setDefaultWorkspaceFullViewError("");
    try {
      await tauriInvoke("desktop_state_set", { key: DEFAULT_WORKSPACE_FULL_VIEW_KEY, value });
      const saved = await tauriInvoke("desktop_state_get", { key: DEFAULT_WORKSPACE_FULL_VIEW_KEY });
      if (saved !== value) throw new Error("保存后读回不一致");
      setDefaultWorkspaceFullView(value);
      if (!showRightDrawer) appliedFullViewSessionRef.current = -1;
    } catch {
      setDefaultWorkspaceFullViewError("无法更新完整视图偏好设置");
    } finally {
      defaultWorkspaceFullViewPendingRef.current = false;
      setDefaultWorkspaceFullViewSaving(false);
    }
  }, [defaultWorkspaceFullView, defaultWorkspaceFullViewError, showRightDrawer]);

  const workbenchDrawerOpen = showRightDrawer && !isCloudChatRoute && !showThreadSchedule;
  useLayoutEffect(() => {
    if (!workbenchDrawerOpen || !defaultWorkspaceFullViewReady) return;
    if (appliedFullViewSessionRef.current === workbenchChatSession) return;
    const drawer = document.querySelector<HTMLElement>("aside.diff-drawer");
    if (!drawer) return;
    appliedFullViewSessionRef.current = workbenchChatSession;
    const isCurrentlyFull = drawer.classList.contains("full-width");
    if (defaultWorkspaceFullView && !isCurrentlyFull) {
      drawer.querySelector<HTMLButtonElement>('.diff-drawer-actions button[title^="全屏工作台"]')?.click();
    } else if (!defaultWorkspaceFullView && isCurrentlyFull) {
      drawer.querySelector<HTMLButtonElement>('.diff-drawer-actions button[title^="退出全屏工作台"]')?.click();
    }
  }, [workbenchDrawerOpen, workbenchChatSession, defaultWorkspaceFullView, defaultWorkspaceFullViewReady]);

  useEffect(() => {
    let cancelled = false;
    tauriInvoke<unknown>("desktop_state_get", { key: BOTTOM_PANEL_LAUNCHER_KEY })
      .then(value => { if (!cancelled) setBottomPanelLauncherVisible(value === true); })
      .catch(() => { if (!cancelled) setBottomPanelLauncherVisible(false); });
    return () => { cancelled = true; };
  }, []);

  const saveBottomPanelLauncher = async (value: boolean) => {
    if (bottomPanelLauncherPending.current || bottomPanelLauncherVisible === null ||
      bottomPanelLauncherVisible === value) return;
    bottomPanelLauncherPending.current = true;
    setBottomPanelLauncherSaving(true);
    try {
      await tauriInvoke("desktop_state_set", { key: BOTTOM_PANEL_LAUNCHER_KEY, value });
      const saved = await tauriInvoke<unknown>("desktop_state_get", { key: BOTTOM_PANEL_LAUNCHER_KEY });
      setBottomPanelLauncherVisible(saved === true);
      if (saved !== value) throw new Error("底部面板设置读回不一致");
    } catch (error) {
      showAppToast(`未能确认底部面板设置：${String(error)}`, "error");
    } finally {
      bottomPanelLauncherPending.current = false;
      setBottomPanelLauncherSaving(false);
    }
  };

  const showBottomPanelLauncherMenu = async (event: React.MouseEvent<HTMLElement> | React.KeyboardEvent<HTMLElement>) => {
    if (!canShowBottomPanelLauncher || bottomPanelLauncherVisible === null || !isTauriRuntime() ||
      event.defaultPrevented || (event.target as HTMLElement).closest("input, textarea, select, [contenteditable='true']")) return;
    const keyboard = "key" in event;
    if (keyboard && (event.nativeEvent.isComposing || event.keyCode === 229 ||
      !(event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)))) return;
    event.preventDefault();
    event.stopPropagation();
    if (bottomPanelMenuPending.current || bottomPanelLauncherPending.current) return;
    const anchor = keyboard ? (event.target as HTMLElement).getBoundingClientRect()
      : { left: event.clientX, bottom: event.clientY };
    bottomPanelMenuPending.current = true;
    try {
      await tauriInvoke("bottom_panel_launcher_menu", {
        x: Math.round(anchor.left * window.devicePixelRatio),
        y: Math.round(anchor.bottom * window.devicePixelRatio),
        checked: bottomPanelLauncherVisible,
      });
    } catch (error) {
      showAppToast(`未能打开底部面板菜单：${String(error)}`, "error");
    } finally {
      bottomPanelMenuPending.current = false;
    }
  };

  // Connect & Subscribe to App-Server Events on Mount
  useEffect(() => {
    refreshWorkspacesAndMeta();
    refreshConfigOverview();

    tauriInvoke<any>("desktop_state_get", { key: "desktopPreferences" })
      .then((prefs) => {
        if (prefs && typeof prefs === "object") {
          if (prefs.customPersonaPrompt) setCustomInstructions(prefs.customPersonaPrompt);
          if (prefs.toneStyle) setToneStyle(prefs.toneStyle);
        }
      })
      .catch(() => {});

  }, []);

  // 旧的挂载副作用（确保只执行一次）
  useEffect(() => {
    let disposed = false;
    let reviewReconnectRevision = 0;
    const restoreReviewResults = async () => {
      const revision = ++reviewReconnectRevision;
      const pending = reviewResultsRef.current!.getRuns().filter(run => run.status === "unknown");
      await Promise.allSettled([...new Set(pending.map(run => run.threadId))].map(async threadId => {
        try {
          const before = JSON.stringify(reviewResultsRef.current!.getRuns().filter(run => run.threadId === threadId));
          const metadata = await callAppServer<any>("thread/read", { threadId, includeTurns: false });
          const turns: TurnData[] = [];
          const cursors = new Set<string>();
          let cursor: string | undefined;
          do {
            const page = await callAppServer<any>("thread/turns/list", {
              threadId, limit: 20, sortDirection: "desc", itemsView: "full", ...(cursor ? { cursor } : {}),
            });
            turns.unshift(...normalizeTurnsFromList(page, true));
            const known = pending.filter(run => run.threadId === threadId && run.turnId);
            if (known.length && known.every(run => turns.some(turn => turn.id === run.turnId))) break;
            cursor = page?.nextCursor || undefined;
            if (cursor && cursors.has(cursor)) throw new Error("审查历史分页游标重复");
            if (cursor) cursors.add(cursor);
          } while (cursor && !disposed && revision === reviewReconnectRevision);
          if (disposed || revision !== reviewReconnectRevision || before !==
            JSON.stringify(reviewResultsRef.current!.getRuns().filter(run => run.threadId === threadId))) return;
          const cwd = metadata?.thread?.cwd || pending.find(run => run.threadId === threadId)!.cwd;
          reviewResultsRef.current!.hydrate(threadId, cwd, [cwd], turns);
        } catch (error) {
          if (!disposed && revision === reviewReconnectRevision) console.warn("审查结果历史读回失败", error);
        }
      }));
    };
    setThreadEventsReady(false);
    // Ensure app-server is connected
    tauriInvoke<AppServerStatus>("app_server_connect")
      .then((st) => {
        setAppServerStatus(st);
        if (st.connected) {
          void restoreReviewResults();
          void refreshModelProviders();
          refreshModels();
          refreshThreads();
          refreshPendingRequests();
          refreshAccount();
          setProjectsRefreshToken((prev) => prev + 1);
        }
      })
      .catch((err) => {
        setAppServerStatus((prev) => ({
          ...prev,
          connecting: false,
          connected: false,
          lastError: String(err),
        }));
      });

    const unlistenStatus = tauriListen<AppServerStatus>(
      "app-server:status",
      (status) => {
        setAppServerStatus(status);
        if (!status.connected) {
          reviewReconnectRevision += 1;
          reviewResultsRef.current!.disconnected();
          accountReadRequestRef.current += 1;
          setAccountInfo(null);
          pendingRequestRevisionRef.current += 1;
          setPendingRequests([]);
          setRequestResponses({});
        }
        if (status.connected) {
          void restoreReviewResults();
          void refreshModelProviders();
          refreshModels();
          refreshThreads();
          refreshPendingRequests();
          refreshAccount();
        }
      }
    );

    const handleNotification = (payload: any, replay = false) => {
        const { method, params } = payload || {};
        if (!method) return;
        if (!replay) reviewResultsRef.current!.ingest(payload);

        const eventThreadId = params?.threadId ?? params?.thread_id;
        const eventTurnId = params?.turnId ?? params?.turn?.id ?? params?.turn_id;
        if (!replay && method === "thread/settings/updated" && typeof eventThreadId === "string" && params?.threadSettings) {
          applyModelThreadSettings(eventThreadId, params.threadSettings);
          captureThreadExecutionPolicy(eventThreadId, params);
          const current = workThreadContexts.current.get(eventThreadId);
          if (current) {
            const settings = params.threadSettings, model = Object.hasOwn(settings, "model") ? settings.model : current.model;
            const effort = Object.hasOwn(settings, "effort") ? settings.effort : current.reasoningEffort;
            const mode = Object.hasOwn(settings, "collaborationMode") ? settings.collaborationMode
              : current.collaborationMode && model ? { ...current.collaborationMode,
                settings: { ...current.collaborationMode.settings, model, reasoning_effort: effort } } : null;
            const next = restoreWorkThreadContext(current.scope, { thread: { id: eventThreadId, projectId: current.projectId,
              originator: current.originator }, cwd: current.cwd, model, reasoningEffort: effort, collaborationMode: mode,
              ...(Object.hasOwn(settings, "activePermissionProfile") ? { activePermissionProfile: settings.activePermissionProfile } : {}) }, current);
            if (next.context) { workThreadContexts.current.set(eventThreadId, next.context); setWorkModelRevision(value => value + 1); }
          }
        }
        if (!replay && method === "item/completed" && params?.item?.type === "userMessage") {
          void recordModelUserMessage(eventThreadId, eventTurnId, params.item.id).catch(error => {
            console.warn("最近模型记录未保存", error);
          });
        }
        // Unit P14: Handle live thread/started for subagents without polluting sidebar threads[]
        if (!replay && method === NOTIFICATION.THREAD_STARTED) {
          const startedThread = params?.thread;
          if (startedThread && typeof startedThread.id === "string" && isSubagentThread(startedThread)) {
            setChildThreadsStore((prev) => applySubagentNotification(prev, payload));
            return;
          }
          // Unit P13: Suppress attached/ephemeral side chats from polluting sidebar threads[]
          if (
            startedThread &&
            typeof startedThread.id === "string" &&
            (Boolean(startedThread.attachedToThreadId) ||
              (Boolean(startedThread.forkedFromId) && Boolean(startedThread.ephemeral)) ||
              knownSideChatIdsRef.current.has(startedThread.id) ||
              Boolean(findSideChatTabByThreadId(sideChatStoreRef.current, startedThread.id)))
          ) {
            knownSideChatIdsRef.current.add(startedThread.id);
            return;
          }
        }
        // [P13 Step 3 hook]: Strictly isolate side-chat notifications into sideChatStore (zero cross-thread/inbox/sidebar pollution)
        if (
          !replay &&
          typeof eventThreadId === "string" &&
          eventThreadId &&
          eventThreadId !== activeThreadIdRef.current
        ) {
          const sideMatch = findSideChatTabByThreadId(sideChatStoreRef.current, eventThreadId);
          if (sideMatch) {
            const normalizedSidePayload =
              method === "codex/event/agent_message_delta"
                ? { ...payload, method: "item/agentMessage/delta" }
                : payload;
            setSideChatStore((prev) =>
              applySideChatNotification(prev, normalizedSidePayload, {
                activeParentThreadId: activeThreadIdRef.current,
                visibleTabId: prev.activeTabIdByParentId[sideMatch.parentThreadId] ?? null,
                rightDrawerOpen: showRightDrawerRef.current,
              }).store
            );
            if (method === NOTIFICATION.THREAD_NAME_UPDATED) {
              const updatedName =
                typeof params?.threadName === "string"
                  ? params.threadName.trim()
                  : typeof params?.name === "string"
                    ? params.name.trim()
                    : "";
              if (updatedName) {
                setAttachedSideChatsByParent((prev) => ({
                  ...prev,
                  [sideMatch.parentThreadId]: (prev[sideMatch.parentThreadId] ?? []).map((t) =>
                    t.id === eventThreadId ? { ...t, name: updatedName } : t
                  ),
                }));
              }
            } else if (
              method === NOTIFICATION.THREAD_ARCHIVED ||
              method === NOTIFICATION.THREAD_DELETED
            ) {
              setAttachedSideChatsByParent((prev) => ({
                ...prev,
                [sideMatch.parentThreadId]: (prev[sideMatch.parentThreadId] ?? []).filter(
                  (t) => t.id !== eventThreadId
                ),
              }));
            }
            return;
          }
          if (knownSideChatIdsRef.current.has(eventThreadId)) {
            if (
              method === NOTIFICATION.THREAD_ARCHIVED ||
              method === NOTIFICATION.THREAD_DELETED
            ) {
              setAttachedSideChatsByParent((prev) => {
                let changed = false;
                const next: Record<string, ThreadSummary[]> = {};
                for (const [pid, list] of Object.entries(prev)) {
                  const filtered = list.filter((t) => t.id !== eventThreadId);
                  if (filtered.length !== list.length) changed = true;
                  next[pid] = filtered;
                }
                return changed ? next : prev;
              });
            }
            return;
          }
        }
        // Unit P14: Route non-active child subagent notifications into childThreadsStore (zero cross-thread pollution)
        if (
          !replay &&
          typeof eventThreadId === "string" &&
          eventThreadId &&
          eventThreadId !== activeThreadIdRef.current
        ) {
          const isTrackedSubagent =
            Boolean(childThreadsStoreRef.current[eventThreadId]) ||
            derivedSubagentRowsRef.current.some((r) => r.conversationId === eventThreadId) ||
            Object.values(backgroundAgentTabsByParentRef.current).some((list) =>
              list.some((t) => t.conversationId === eventThreadId)
            );
          if (isTrackedSubagent) {
            const isSubagentRoutableEvent =
              method === NOTIFICATION.THREAD_STATUS_CHANGED ||
              method === NOTIFICATION.THREAD_NAME_UPDATED ||
              method === NOTIFICATION.TURN_DIFF_UPDATED ||
              method === "codex/event/agent_message_delta" ||
              method.startsWith("turn/") ||
              method.startsWith("item/");
            if (isSubagentRoutableEvent) {
              setChildThreadsStore((prev) =>
                applySubagentNotification(prev, payload, {
                  watchedThreadIds: new Set([eventThreadId]),
                })
              );
              return;
            }
          }
        }
        const scopedEvent = method.startsWith("item/") || method.startsWith("turn/") ||
          method === NOTIFICATION.HOOK_STARTED || method === NOTIFICATION.HOOK_COMPLETED ||
          method === "codex/event/agent_message_delta" ||
          method === NOTIFICATION.MODEL_REROUTED ||
          method === NOTIFICATION.THREAD_COMPACTED || method === NOTIFICATION.THREAD_TOKEN_USAGE;
        if (scopedEvent && eventThreadId !== activeThreadIdRef.current && method !== "turn/completed") return;
        if (scopedEvent && eventThreadId === activeThreadIdRef.current &&
          threadHistoryBufferRef.current.capture(payload, threadRequestRef.current)) return;

        if (method === "turn/started") {
          const turnId = params?.turn?.id || params?.turnId || `turn-${Date.now()}`;
          if (finishedTurnIdsRef.current.has(turnId)) return;
          turnLifecycleRef.current += 1;
          setPendingPlanConfirmation(null);
          setIsStreaming(true);
          setActiveTurnId(turnId);
          setTurns((prev) => {
            if (prev.some((t) => t.id === turnId)) return prev;
            const pendingId = typeof pendingTurnIdRef !== "undefined" ? pendingTurnIdRef?.current : null;
            const pendingIdx = prev.findIndex((t) => (pendingId && t.id === pendingId) || t.id.startsWith("pending-") || t.id.startsWith("user-"));
            if (pendingIdx >= 0) {
              const updated = [...prev];
              updated[pendingIdx] = {
                ...updated[pendingIdx],
                id: turnId,
                status: "running",
              };
              return updated;
            }
            return [
              ...prev,
              {
                id: turnId,
                status: "running",
                startedAt: Date.now(),
                items: [],
              },
            ];
          });
          if (typeof pendingTurnIdRef !== "undefined" && pendingTurnIdRef) pendingTurnIdRef.current = null;
          void flushPendingAttachmentSave(params.threadId);
        } else if (method === "turn/completed") {
          const isVisibleThread = eventThreadId === activeThreadIdRef.current;
          if (isVisibleThread) {
            if (eventTurnId) finishedTurnIdsRef.current.add(eventTurnId);
            turnLifecycleRef.current += 1;
            if (!activeTurnIdRef.current || activeTurnIdRef.current === eventTurnId) setIsStreaming(false);
            if (focusCompletedResponsesRef.current && document.hasFocus()) {
              requestAnimationFrame(() => {
                const active = document.activeElement as HTMLElement | null;
                if (active && (active.tagName === "TEXTAREA" || active.tagName === "INPUT" || active.isContentEditable)) return;
                const replies = document.querySelectorAll<HTMLElement>(".assistant-message-bubble");
                const latest = replies[replies.length - 1];
                if (latest) {
                  if (!latest.hasAttribute("tabindex")) latest.setAttribute("tabindex", "-1");
                  latest.focus({ preventScroll: false });
                }
              });
            }
          }
          if (eventThreadId && eventTurnId && shouldNotifyTurn(params)) void notify({
            id: `turn-${JSON.stringify([eventThreadId, eventTurnId])}`, category: "turn", threadId: eventThreadId,
            title: "Codex 回复已完成",
            body: threadsRef.current.find(thread => thread.id === eventThreadId)?.name || "本轮任务已完成",
            valid: () => notificationContextRef.current.ready,
          });
          const turnId = params?.turn?.id || params?.turnId;
          if (isVisibleThread && (!turnId || turnId === activeTurnIdRef.current)) {
            setActiveTurnId(null);
          }
          const duration = params?.turn?.durationMs || params?.turnDurationMs;
          const completedItems = Array.isArray(params?.turn?.items)
            ? params.turn.items
            : null;
          const completedStatus = params?.turn?.status ?? "completed";
          let completedPlanContent: string | null = null;
          if (isVisibleThread) setTurns((prev) => {
            const filtered = prev.filter((t) => !(t.id.startsWith("pending-") || t.id.startsWith("user-")) || t.id === turnId);
            return filtered.map((t) => {
              const isTarget = t.id === turnId || (!turnId && t.status === "running");
              if (!isTarget) return t;
              let items = t.items;
              if (completedItems && completedItems.length > 0) {
                const hasServerUserMsg = completedItems.some((it: any) => it.type === "userMessage" || it.type === "user");
                const localItems = hasServerUserMsg
                  ? t.items.filter((it: any) => it.type !== "userMessage" && it.type !== "user")
                  : t.items;
                const byId = new Map<string, any>();
                for (const it of localItems) if (it?.id) byId.set(it.id, it);
                for (const it of completedItems) {
                  const existing = it?.id ? byId.get(it.id) : undefined;
                  if (existing) byId.set(it.id, { ...existing, ...it });
                  else if (it?.id) byId.set(it.id, it);
                }
                const merged: any[] = [];
                const seen = new Set<string>();
                for (const it of [...localItems, ...completedItems]) {
                  if (!it?.id) continue;
                  if (seen.has(it.id)) {
                    const idx = merged.findIndex((m) => m.id === it.id);
                    if (idx >= 0) merged[idx] = { ...merged[idx], ...it };
                    continue;
                  }
                  seen.add(it.id);
                  merged.push(byId.get(it.id) ?? it);
                }
                for (const it of localItems) if (!it?.id) merged.push(it);
                items = merged;
              }
              if (completedStatus === "completed") {
                for (let pIdx = items.length - 1; pIdx >= 0; pIdx -= 1) {
                  if (items[pIdx]?.type === "plan") {
                    const planText = extractTextFromItem(items[pIdx]).trim();
                    if (planText) {
                      completedPlanContent = planText;
                      break;
                    }
                  }
                }
              }
              return {
                ...t,
                status: completedStatus,
                completedAt: Date.now(),
                durationMs: duration,
                items,
                error: params?.turn?.error ?? t.error,
              } as TurnData;
            });
          });
          if (isVisibleThread && eventThreadId && completedStatus === "completed") {
            const candidatePlan = completedPlanContent
              ?? (Array.isArray(completedItems)
                ? [...completedItems].reverse().filter((it: any) => it?.type === "plan").map(extractTextFromItem).find((txt) => txt.trim().length > 0)?.trim() ?? null
                : null);
            if (candidatePlan && (planModeRef.current || Boolean(candidatePlan))) {
              setPendingPlanConfirmation({
                threadId: eventThreadId,
                turnId: turnId || `plan-${Date.now()}`,
                planContent: candidatePlan,
              });
            }
          }
          refreshGitStatus();
          refreshThreads();
          if (turnId && !isThreadWindow) {
            setInboxItems((prev) => {
              const entryId = `turn-done-${turnId}`;
              if (prev.some((item) => item.id === entryId)) return prev;
              return [
                {
                  id: entryId,
                  title: "会话回复已完成",
                  subtitle: `turn ${String(turnId).slice(0, 8)}`,
                  kind: "thread_done" as const,
                  threadId: eventThreadId || undefined,
                  createdAt: Date.now(),
                  read: false,
                },
                ...prev,
              ].slice(0, 100);
            });
          }

          // Check official thread goal completion
          if (isVisibleThread && serverGoalRef.current) {
            const tid = eventThreadId;
            if (tid) {
              goalGet(tid).then((g) => {
                if (tid === activeThreadIdRef.current) {
                  setServerGoal(g);
                  if (g?.status === "complete") {
                    showAppToast("🎯 目标已达成 (Goal achieved)", "success");
                  }
                }
              }).catch(() => {});
            }
          }
        } else if (
          method === "item/agentMessage/delta" ||
          method === "codex/event/agent_message_delta"
        ) {
          const textDelta = params?.delta || params?.text || "";
          if (!textDelta) return;
          setTurns((prev) => mergeTimelineItem(prev, eventTurnId, params?.itemId, (item) => ({
            ...item, type: "agentMessage", text: (item.text || "") + textDelta,
          })));
        } else if (
          method === "item/reasoning/delta" ||
          method === NOTIFICATION.ITEM_REASONING_SUMMARY_DELTA ||
          method === NOTIFICATION.ITEM_REASONING_TEXT_DELTA ||
          method === NOTIFICATION.ITEM_REASONING_SUMMARY_PART
        ) {
          const isSummary = method === NOTIFICATION.ITEM_REASONING_SUMMARY_DELTA;
          const isText = method === NOTIFICATION.ITEM_REASONING_TEXT_DELTA;
          if (method === NOTIFICATION.ITEM_REASONING_SUMMARY_PART) return;
          if (isSummary || isText) {
            const index = isSummary ? (params?.summaryIndex ?? 0) : (params?.contentIndex ?? 0);
            const delta = params?.delta || "";
            setTurns((prev) => mergeTimelineItem(prev, eventTurnId, params?.itemId, (item) => {
              const field = isSummary ? "summary" : "content";
              const parts = Array.isArray(item[field]) ? [...item[field]] : [];
              parts[index] = (parts[index] || "") + delta;
              return {
                ...item,
                type: "reasoning",
                startedAt: typeof item.startedAt === "number" ? item.startedAt : Date.now(),
                status: item.status ?? "inProgress",
                [field]: parts,
              };
            }));
          } else {
            const delta = params?.delta || params?.text || "";
            setTurns((prev) => mergeTimelineItem(prev, eventTurnId, params?.itemId, (item) => ({
              ...item,
              type: "reasoning",
              startedAt: typeof item.startedAt === "number" ? item.startedAt : Date.now(),
              status: item.status ?? "inProgress",
              text: (item.text || "") + delta,
            })));
          }
        } else if (method === NOTIFICATION.ITEM_COMMAND_OUTPUT_DELTA) {
          setTurns((prev) => mergeTimelineItem(prev, eventTurnId, params?.itemId, (item) => ({
            ...item, type: "commandExecution", command: item.command || params?.command || "command",
            aggregatedOutput: (item.aggregatedOutput ?? item.output ?? "") + (params?.delta || params?.output || ""),
          })));
        } else if (method === NOTIFICATION.TERMINAL_INTERACTION) {
          const itemKey = String(params?.itemId ?? params?.callId ?? "terminal");
          const stdin = typeof params?.stdin === "string" ? params.stdin : "";
          const prevBuf = terminalStdinBuffersRef.current.get(itemKey) ?? "";
          const parsed = parseTerminalInteractionStdin(prevBuf, stdin);
          terminalStdinBuffersRef.current.set(itemKey, parsed.inputBuffer);
          setTurns((prev) => mergeTimelineItem(prev, eventTurnId, params?.itemId ?? params?.callId, (item) => {
            const existingList: string[] = Array.isArray(item.terminalInteractions) ? item.terminalInteractions : [];
            const nextList = parsed.commands.length > 0 ? [...existingList, ...parsed.commands] : existingList;
            return {
              ...item,
              type: item.type || "commandExecution",
              hasTerminalInteraction: true,
              terminalInteractions: nextList,
            };
          }));
        } else if (method === NOTIFICATION.FILE_CHANGE_OUTPUT_DELTA) {
          const delta = typeof params?.delta === "string" ? params.delta : "";
          if (delta) {
            setTurns((prev) => mergeTimelineItem(prev, eventTurnId, params?.itemId, (item) => ({
              ...item,
              type: "fileChange",
              status: item.status || "inProgress",
              output: (item.output || "") + delta,
            })));
          }
        } else if (method === NOTIFICATION.MODEL_REROUTED) {
          const toModel = String(params?.toModel ?? params?.model ?? "");
          const rerouteId = `model-rerouted-${eventTurnId || Date.now()}-${toModel}`;
          setTurns((prev) => mergeTimelineItem(prev, eventTurnId, rerouteId, () => ({
            id: rerouteId,
            type: "modelRerouted",
            fromModel: params?.fromModel ?? null,
            toModel,
            reason: params?.reason ?? null,
          })));
        } else if (method === "item/started" || method === "item/completed") {
          const item = params?.item;
          if (!item) return;
          // Unit P14: Immediately seed newly referenced child subagent IDs so live child deltas are never dropped
          if (item.type === "collabAgentToolCall" && Array.isArray(item.receiverThreadIds)) {
            const seedIds = (item.receiverThreadIds as unknown[]).filter(
              (cid): cid is string =>
                typeof cid === "string" &&
                cid.length > 0 &&
                cid !== activeThreadIdRef.current &&
                !childThreadsStoreRef.current[cid]
            );
            if (seedIds.length > 0) {
              setChildThreadsStore((prev) => {
                let next = prev;
                for (const cid of seedIds) {
                  if (!next[cid]) {
                    next = upsertSubagentThreadMetadata(next, {
                      id: cid,
                      parentThreadId: activeThreadIdRef.current,
                      model: typeof item.model === "string" ? item.model : null,
                    });
                  }
                }
                return next;
              });
            }
          } else if (
            item.type === "subAgentActivity" &&
            typeof item.agentThreadId === "string" &&
            item.agentThreadId &&
            item.agentThreadId !== activeThreadIdRef.current &&
            !childThreadsStoreRef.current[item.agentThreadId]
          ) {
            const seedId = item.agentThreadId;
            setChildThreadsStore((prev) =>
              prev[seedId]
                ? prev
                : upsertSubagentThreadMetadata(prev, {
                    id: seedId,
                    parentThreadId: activeThreadIdRef.current,
                  })
            );
          }
          setTurns((prev) => mergeTimelineItem(prev, eventTurnId, item.id, (existing) => {
            const merged = {
              ...existing,
              ...item,
              ...(method === "item/completed" && item.type === "commandExecution" ? { output: undefined } : {}),
              ...(method === "item/completed" && item.type === "mcpToolCall" ? { progressMessage: undefined } : {}),
            };
            if (item.type === "reasoning") {
              if (existing.summary?.length && (!item.summary || item.summary.length === 0)) {
                merged.summary = existing.summary;
              }
              if (existing.content?.length && (!item.content || item.content.length === 0)) {
                merged.content = existing.content;
              }
              if (existing.text && !item.text) {
                merged.text = existing.text;
              }
              if (existing.reasoningText && !item.reasoningText) {
                merged.reasoningText = existing.reasoningText;
              }
              if (method === "item/started") {
                if (typeof merged.startedAt !== "number") {
                  merged.startedAt = typeof existing.startedAt === "number" ? existing.startedAt : Date.now();
                }
                if (!merged.status) {
                  merged.status = "inProgress";
                }
              } else if (method === "item/completed") {
                if (!item.status) {
                  merged.status = "completed";
                }
                if (typeof merged.durationMs !== "number" || !Number.isFinite(merged.durationMs)) {
                  const startedAt = typeof merged.startedAt === "number" ? merged.startedAt : existing.startedAt;
                  if (typeof startedAt === "number" && Number.isFinite(startedAt)) {
                    merged.durationMs = Math.max(0, Date.now() - startedAt);
                  }
                }
              }
            } else if (item.type === "sleep") {
              if (method === "item/started" && typeof merged.startedAtMs !== "number") {
                merged.startedAtMs = typeof existing.startedAtMs === "number" ? existing.startedAtMs : Date.now();
              } else if (method === "item/completed" && typeof merged.completedAtMs !== "number") {
                merged.completedAtMs = Date.now();
              }
            }
            return merged;
          }));
        } else if (method === NOTIFICATION.ITEM_PLAN_DELTA) {
          setTurns((prev) => mergeTimelineItem(prev, eventTurnId, params?.itemId, (item) => ({
            ...item, type: "plan", text: (item.text || "") + (params?.delta || ""),
          })));
        } else if (method === NOTIFICATION.TURN_PLAN_UPDATED) {
          const plan = Array.isArray(params?.plan) ? params.plan : [];
          const explanation = typeof params?.explanation === "string" ? params.explanation : null;
          setPlanExplanation(explanation);
          setPlanSteps(
            plan
              .map((p: any) => ({
                step: String(p?.step ?? p?.title ?? ""),
                status: String(p?.status ?? "pending"),
              }))
              .filter((p: any) => p.step)
          );
        } else if (method === NOTIFICATION.TURN_DIFF_UPDATED) {
          const diff = typeof params?.diff === "string" ? params.diff : "";
          setTurnDiffFiles(parseUnifiedDiffFiles(diff));
        } else if (method === NOTIFICATION.ITEM_FILE_CHANGE_PATCH) {
          const changes = Array.isArray(params?.changes) ? params.changes : [];
          setTurns((prev) => mergeTimelineItem(prev, eventTurnId, params?.itemId, (item) => ({
            ...item, type: "fileChange", status: item.status || "inProgress", changes,
          })));
        } else if (method === NOTIFICATION.ITEM_MCP_PROGRESS) {
          const message = typeof params?.message === "string" ? params.message : "";
          setTurns((prev) => mergeTimelineItem(prev, eventTurnId, params?.itemId, (item) => ({
            ...item, type: "mcpToolCall", status: item.status || "inProgress", progressMessage: message,
          })));
        } else if (
          method === NOTIFICATION.HOOK_STARTED ||
          method === NOTIFICATION.HOOK_COMPLETED
        ) {
          const parsed = normalizeHookRunNotification(params);
          if (parsed) {
            setTurns((prev) => {
              if (prev.length === 0) return prev;
              let targetIdx = parsed.turnId
                ? prev.findIndex((turn) => turn.id === parsed.turnId)
                : -1;
              if (targetIdx < 0) {
                for (let idx = prev.length - 1; idx >= 0; idx -= 1) {
                  if (prev[idx].status === "running") {
                    targetIdx = idx;
                    break;
                  }
                }
              }
              if (targetIdx < 0) targetIdx = prev.length - 1;
              const next = [...prev];
              const target = next[targetIdx];
              next[targetIdx] = {
                ...target,
                hookRuns: upsertTurnHookRun(target.hookRuns, parsed.run),
              };
              return next;
            });
          }
        } else if (method === NOTIFICATION.THREAD_STATUS_CHANGED) {
          const tid = params?.threadId;
          const statusType = params?.status?.type ?? params?.status;
          const status = params?.status && typeof params.status === "object"
            ? params.status
            : statusType;
          if (tid) {
            setThreads((prev) =>
              prev.map((t) => (t.id === tid ? { ...t, status } : t))
            );
            if (tid === activeThreadIdRef.current) {
              setActiveThreadStatus({
                type: String(statusType ?? "idle"),
                activeFlags: Array.isArray(params?.status?.activeFlags)
                  ? params.status.activeFlags
                  : [],
              });
              if (childThreadsStoreRef.current[tid]) {
                setChildThreadsStore((prev) => applySubagentNotification(prev, payload));
              }
            }
          }
        } else if (method === "thread/attachment/updated") {
          const threadId = params?.threadId;
          if (
            threadId === activeThreadIdRef.current &&
            ["file", "image", "localImage"].includes(params?.attachmentType)
          ) {
            if (params.operation === "deleted") {
              setAttachedFiles((prev) => prev.filter(
                (file) => attachmentIdentityKey(file.path) !== params.identityKey
              ));
            }
          }
        } else if (method === NOTIFICATION.WINDOWS_SANDBOX_SETUP_COMPLETED) {
          callAppServer<any>("windowsSandbox/readiness", {})
            .then((res) => {
              if (res?.status === "ready") {
                setSandboxNotice(null);
                showAppToast("✓ Windows 沙箱已就绪", "success");
              }
            })
            .catch(() => {});
        } else if (method === NOTIFICATION.THREAD_QUEUE_CHANGED) {
          const tid = params?.threadId;
          if (tid === activeThreadIdRef.current) void refreshThreadQueue(tid);
        } else if (method === NOTIFICATION.THREAD_GOAL_UPDATED) {
          const goal = params?.goal as ThreadGoal | undefined;
          if (goal) {
            if (!goal.threadId || goal.threadId === activeThreadIdRef.current) {
              setServerGoal(goal);
              if (goal.status === "complete") {
                showAppToast("🎯 目标已达成 (Goal achieved)", "success");
              }
            }
          }
        } else if (method === NOTIFICATION.THREAD_GOAL_CLEARED) {
          const tid = params?.threadId;
          if (!tid || tid === activeThreadIdRef.current) {
            setServerGoal(null);
          }
        } else if (method === NOTIFICATION.ACCOUNT_RATE_LIMITS) {
          setRateLimits((prev: any) => mergeRateLimits(prev, params));
        } else if (method === NOTIFICATION.ACCOUNT_UPDATED) {
          setAccountInfo(null);
          setRateLimits(null);
          void refreshAccount();
        } else if (method === NOTIFICATION.ITEM_AUTO_REVIEW_STARTED) {
          setAutoReview({ active: true, decision: null, reviewId: params?.reviewId, threadId: eventThreadId });
        } else if (method === NOTIFICATION.ITEM_AUTO_REVIEW_COMPLETED) {
          if (params?.action?.type === "applyPatch" && params?.review?.status === "denied") {
            setTurns(prev => recordPatchAutoReviewDenial(prev, params));
            setAutoReview(current => current?.reviewId === params.reviewId && current?.threadId === eventThreadId ? null : current);
            return;
          }
          const decision =
            params?.review?.status ??
            params?.decision?.type ??
            params?.decision ??
            params?.result?.decision ??
            null;
          const completed = { active: false, decision: decision ? String(decision) : null, reviewId: params?.reviewId, threadId: eventThreadId };
          setAutoReview(completed);
          setTimeout(() => setAutoReview(current => current === completed ? null : current), 8000);
        } else if (method === NOTIFICATION.THREAD_REVERTED) {
          if (eventThreadId && eventThreadId === activeThreadIdRef.current) {
            selectThread(eventThreadId);
          }
        } else if (
          method === NOTIFICATION.THREAD_COMPACTED
        ) {
          setTurns((prev) => [
            ...prev,
            {
              id: `compaction-${Date.now()}`,
              status: "completed",
              startedAt: Date.now(),
              items: [
                {
                  id: `compaction-item-${Date.now()}`,
                  type: "contextCompaction",
                },
              ],
            },
          ]);
        } else if (method === NOTIFICATION.FS_CHANGED) {
          const watchId = params?.watchId;
          if (watchId && workspaceWatchIdRef.current === watchId) {
            if (fsRefreshTimerRef.current) clearTimeout(fsRefreshTimerRef.current);
            fsRefreshTimerRef.current = setTimeout(() => {
              refreshGitStatus();
              refreshWorkspaceContext();
            }, 400);
          }
        } else if (method === NOTIFICATION.SKILLS_CHANGED) {
          void refreshSkills(true);
          refreshWorkspaceContext();
        } else if (method === "remoteControl/status/changed") {
          if (typeof window !== "undefined" && typeof CustomEvent === "function") {
            window.dispatchEvent(new CustomEvent("codex:remote-control-status-changed", { detail: params }));
          }
        } else if (method === NOTIFICATION.SERVER_REQUEST_RESOLVED) {
          const resolvedId = params?.requestId ?? params?.id ?? params?.request_id;
          if (resolvedId !== undefined && resolvedId !== null) {
            pendingRequestRevisionRef.current += 1;
            const keys = new Set(pendingRequestsRef.current
              .filter(r => r.id === resolvedId && requestThreadId(r) === params?.threadId)
              .map(pendingRequestKey));
            for (const request of pendingRequestsRef.current.filter(r => keys.has(pendingRequestKey(r)))) {
              void tauriInvoke("desktop_notification_hide", { id: `${notificationRequestCategory(request)}-${pendingRequestKey(request)}-${request.notificationNonce || ""}` })
                .catch(error => showAppToast(`撤回已解决通知失败：${String(error)}`, "error"));
            }
            pendingRequestsRef.current = pendingRequestsRef.current.filter(r => !keys.has(pendingRequestKey(r)));
            setRequestResponses(prev => Object.fromEntries(Object.entries(prev).filter(([key]) => !keys.has(key))));
            setPendingRequests((prev) =>
              prev.filter((r) => !(r.id === resolvedId && requestThreadId(r) === params?.threadId))
            );
          }
        } else if (method === NOTIFICATION.THREAD_TOKEN_USAGE) {
          if (typeof eventThreadId === "string") {
            setThreadUsage(previous => ({
              threadId: eventThreadId,
              usage: mergeTokenUsage(previous?.threadId === eventThreadId ? previous.usage : null, params),
            }));
          }
        } else if (method === NOTIFICATION.THREAD_NAME_UPDATED) {
          const tid = params?.threadId ?? params?.thread_id;
          const name = params?.name ?? params?.threadName ?? null;
          if (tid) {
            setThreads((prev) =>
              prev.map((t) => (t.id === tid ? { ...t, name } : t))
            );
          }
        } else if (method === NOTIFICATION.THREAD_READ_STATE_CHANGED) {
          if (typeof params?.threadId === "string" && params.threadId && isThreadReadState(params.readState)) {
            setThreads((prev) => prev.map((thread) => thread.id === params.threadId ? { ...thread, readState: params.readState } : thread));
            refreshThreads();
          }
        } else if (method === NOTIFICATION.THREAD_PROJECT_UPDATED) {
          const tid = params?.threadId ?? params?.thread_id;
          const pid = params?.projectId !== undefined ? params.projectId : params?.project_id;
          if (typeof tid === "string" && tid && (pid === null || typeof pid === "string")) {
            setThreads((prev) =>
              prev.map((t) => (t.id === tid ? { ...t, projectId: pid } : t))
            );
            refreshThreads();
          }
        } else if (method === NOTIFICATION.PROJECT_CHANGED) {
          setProjectsRefreshToken((prev) => prev + 1);
          refreshWorkspacesAndMeta();
          refreshThreads();
        } else if (
          method === NOTIFICATION.THREAD_ARCHIVED ||
          method === NOTIFICATION.THREAD_DELETED
        ) {
          const tid = params?.threadId ?? params?.thread_id ?? params?.thread?.id;
          if (tid) {
            refreshThreadsGenerationRef.current += 1;
            activitySessionRef.current = excludeActivityThreads(activitySessionRef.current, [tid]);
            setThreads((prev) => prev.filter((t) => t.id !== tid));
            if (activeThreadIdRef.current === tid) {
              threadRequestRef.current += 1;
              threadHistoryBufferRef.current.discard();
              finishedTurnIdsRef.current.clear();
              activeThreadIdRef.current = null;
              setActiveThreadId(null);
              setTurns([]);
              if (activeRouteRef.current === "thread") setActiveRoute("home");
            }
          }
        } else if (method === NOTIFICATION.THREAD_UNARCHIVED) {
          refreshThreads();
        } else if (method === NOTIFICATION.DEPRECATION_NOTICE) {
          // Internal RPC protocol deprecation notice from app-server; log only, do not toast
          const msg = params?.summary || params?.message || (typeof params === "string" ? params : JSON.stringify(params));
          console.warn("[app-server deprecationNotice]", msg);
        } else if (
          method === NOTIFICATION.WARNING ||
          method === NOTIFICATION.CONFIG_WARNING ||
          method === NOTIFICATION.GUARDIAN_WARNING
        ) {
          const msg = params?.summary || params?.message || (typeof params === "string" ? params : JSON.stringify(params));
          console.warn(`[${method}]`, msg);
          if (replay) return;
          if (method === NOTIFICATION.GUARDIAN_WARNING) {
            showAppToast(`⚠️ ${msg}`, "info");
            return;
          }
          const { isConfigRelated, checkKey, recordKeys } = resolveWarningDedupeKeys(method, String(msg || ""), params);
          if (isConfigRelated) {
            if (!seenConfigWarningsRef.current) {
              seenConfigWarningsRef.current = loadSeenConfigWarnings();
            }
            if (seenConfigWarningsRef.current.has(checkKey)) return;
            recordSeenConfigWarnings(seenConfigWarningsRef.current, recordKeys);
            const warningPath = typeof params?.path === "string" && params.path.trim() ? params.path.trim() : null;
            showAppToast(`⚠️ ${msg}`, "info", {
              label: "打开配置",
              onClick: () => {
                if (warningPath) {
                  void tauriInvoke("open_path_external", { path: warningPath }).catch(() => {});
                  return;
                }
                void tauriInvoke<any>("config_read")
                  .then((cfg) => {
                    if (cfg?.configPath) return tauriInvoke("open_path_external", { path: cfg.configPath });
                  })
                  .catch(() => {});
              },
            });
            return;
          }
          if (seenSessionWarningsRef.current.has(checkKey)) return;
          seenSessionWarningsRef.current.add(checkKey);
          showAppToast(`⚠️ ${msg}`, "info");
        } else if (method === NOTIFICATION.ERROR) {
          const msg = params?.summary || params?.message || (typeof params === "string" ? params : JSON.stringify(params));
          console.error("[app-server error]", msg);
          showAppToast(`❌ ${msg}`, "error");
        }
      };
    replayThreadNotificationRef.current = payload => handleNotification(payload, true);
    const unlistenNotification = tauriListen<any>("app-server:notification", handleNotification);
    const unlistenWorkspaceWarning = tauriListen<{ threadId?: string; message: string }>(
      "thread-workspace:sync-warning",
      ({ message }) => showAppToast(message, "error"),
    );

    const unlistenServerReq = tauriListen<PendingServerRequest>(
      "app-server:server-request",
      (req) => {
        pendingRequestRevisionRef.current += 1;
        pendingRequestsRef.current = [...pendingRequestsRef.current.filter(r => pendingRequestKey(r) !== pendingRequestKey(req)), req];
        setPendingRequests(pendingRequestsRef.current);
        const category = notificationRequestCategory(req);
        const notificationBody = category === "question"
          ? (req.params?.questions?.length ? `请回答 ${req.params.questions.length} 个问题以继续。` : "请提供输入以继续。")
          : (req.params?.command ? `$ ${req.params.command}` : req.params?.reason || "需要批准才能继续。");
        if (!isThreadWindow && !isQuickChatWindow) setInboxItems((prev) => [
          {
            id: `req-${req.id}-${Date.now()}`,
            title: category === "question" ? "需要你的输入" : "需要批准安全操作",
            subtitle: notificationBody,
            kind: "approval",
            threadId: requestThreadId(req),
            createdAt: Date.now(),
            read: false,
          },
          ...prev,
        ]);
        void notify({
          id: `${category}-${pendingRequestKey(req)}-${req.notificationNonce || ""}`, category, threadId: requestThreadId(req),
          requestId: pendingRequestKey(req), requestNonce: req.notificationNonce, actions: notificationApprovalActions(req),
          title: category === "question" ? "Codex 需要你的输入" : "Codex 需要你的批准",
          body: notificationBody,
          valid: () => notificationContextRef.current.ready && pendingRequestsRef.current.some(r => pendingRequestKey(r) === pendingRequestKey(req) && r.notificationNonce === req.notificationNonce),
        });
      }
    );

    const unlistenResolved = tauriListen<Pick<PendingServerRequest, "id" | "generation" | "notificationNonce">>(
      "app-server:server-request-resolved",
      (resolved) => {
        pendingRequestRevisionRef.current += 1;
        const key = pendingRequestKey(resolved);
        for (const category of ["permission", "question"]) void tauriInvoke("desktop_notification_hide", { id: `${category}-${key}-${resolved.notificationNonce || ""}` })
          .catch(error => showAppToast(`撤回已解决通知失败：${String(error)}`, "error"));
        pendingRequestsRef.current = pendingRequestsRef.current.filter(request => pendingRequestKey(request) !== key ||
          Boolean(resolved.notificationNonce && request.notificationNonce !== resolved.notificationNonce));
        setPendingRequests(pendingRequestsRef.current);
        setRequestResponses(previous => Object.fromEntries(Object.entries(previous).filter(([entry]) => entry !== key)));
      },
    );

    void Promise.all([unlistenNotification, unlistenServerReq, unlistenResolved]).then(() => {
      if (!disposed) setThreadEventsReady(true);
    }).catch(error => { if (!disposed) showAppToast(`会话事件订阅失败：${String(error)}`, "error"); });
    return () => {
      disposed = true;
      unlistenResolved.then((f) => f());
      unlistenStatus.then((f) => f());
      unlistenNotification.then((f) => f());
      unlistenWorkspaceWarning.then((f) => f());
      unlistenServerReq.then((f) => f());
    };
  }, [
    refreshWorkspacesAndMeta,
    refreshConfigOverview,
    refreshModelProviders,
    refreshModels,
    refreshThreads,
    refreshGitStatus,
    refreshPendingRequests,
    refreshAccount,
    refreshSkills,
    refreshWorkspaceContext,
  ]);

  useEffect(() => {
    refreshGitStatus();
    refreshWorkspaceContext();
  }, [refreshGitStatus, refreshWorkspaceContext]);

  useEffect(() => {
    void refreshSkills(false);
  }, [refreshSkills, activeThreadId]);

  // 工作区文件系统实时监听：fs/watch + fs/changed → 防抖刷新文件树/Git 状态
  useEffect(() => {
    const root = activeWorkspace?.path;
    if (!root || !appServerStatus.connected) return;
    const watchId = `workspace:${threadWindowId || (isQuickChatWindow ? "quick-chat" : "main")}:${root}`;
    workspaceWatchIdRef.current = watchId;
    callAppServer("fs/watch", { path: root, watchId }).catch((e) =>
      console.warn("fs/watch failed:", e)
    );
    return () => {
      callAppServer("fs/unwatch", { watchId }).catch(() => {});
      if (workspaceWatchIdRef.current === watchId) {
        workspaceWatchIdRef.current = null;
      }
    };
  }, [activeWorkspace?.path, appServerStatus.connected, isQuickChatWindow, threadWindowId]);

  // Built-in Browser Use: automatically reveal the right-hand browser drawer when Codex controls a page
  useEffect(() => {
    if (isQuickChatWindow || isThreadWindow) return;
    let disposed = false;
    let unlistenOpen: (() => void) | null = null;
    void tauriListen<{ tabId?: string; url?: string }>("browser:agent-open", (payload) => {
      if (disposed) return;
      setInitialWorkbenchTab("browser");
      setInitialWorkbenchTabKey((k) => k + 1);
      setShowRightDrawer(true);
      if (payload?.url) {
        showAppToast(`Codex 正在内置浏览器中打开：${payload.url}`, "info");
      }
    }).then((fn) => {
      if (disposed) fn();
      else unlistenOpen = fn;
    }).catch(() => {});
    return () => {
      disposed = true;
      unlistenOpen?.();
    };
  }, [isQuickChatWindow, isThreadWindow, showAppToast]);

  // Windows 沙箱就绪检测（windowsSandbox/readiness）
  useEffect(() => {
    if (!appServerStatus.connected) return;
    let cancelled = false;
    callAppServer<any>("windowsSandbox/readiness", {})
      .then((res) => {
        if (cancelled) return;
        const status = res?.status;
        if (status && status !== "ready" && status !== "notRequired") {
          setSandboxNotice(String(status));
        } else {
          setSandboxNotice(null);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [appServerStatus.connected]);

  // Inbox 持久化（desktop_state）+ 变更回写
  const [inboxHydrated, setInboxHydrated] = useState(false);
  const [inboxLoadError, setInboxLoadError] = useState<string | null>(null);
  const [inboxReloadToken, setInboxReloadToken] = useState(0);
  const inboxHydrationChangesRef = useRef({ cleared: false, allRead: false, removed: new Set<string>() });
  const inboxSaveQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {
    if (isQuickChatWindow) return;
    if (isThreadWindow) return;
    let cancelled = false;
    setInboxLoadError(null);
    tauriInvoke<any>("desktop_state_get", { key: "inboxItems" })
      .then((saved) => {
        if (cancelled) return;
        setInboxItems((current) => restoreInboxHistory(saved, current, inboxHydrationChangesRef.current));
        setInboxHydrated(true);
      })
      .catch((error) => {
        if (!cancelled) setInboxLoadError(`读取通知失败，尚未覆盖历史记录：${String(error)}`);
      });
    return () => { cancelled = true; };
  }, [inboxReloadToken]);
  useEffect(() => {
    if (!inboxHydrated || isQuickChatWindow || isThreadWindow) return;
    const handle = setTimeout(() => {
      const save = () => tauriInvoke("desktop_state_set", {
          key: "inboxItems",
          value: inboxItems.slice(0, 100),
        }).catch((error) => {
          showAppToast(`通知保存失败：${String(error)}`, "error");
        });
      inboxSaveQueueRef.current = inboxSaveQueueRef.current.then(save, save);
    }, 500);
    return () => clearTimeout(handle);
  }, [inboxItems, inboxHydrated, showAppToast]);

  const markAllInboxRead = () => {
    if (!inboxHydrated) inboxHydrationChangesRef.current.allRead = true;
    setInboxItems((items) => items.map((item) => ({ ...item, read: true })));
  };

  // 自动化调度器事件 → Toast + Inbox + 刷新会话列表
  useEffect(() => {
    let disposed = false;
    const offStorageError = tauriListen<any>("automation:storage-error", (payload) => {
      if (!disposed && !isQuickChatWindow && !isThreadWindow) {
        showAppToast(`自动化记录保存失败：${String(payload?.error || "未知错误")}`, "error");
      }
    });
    const offStarted = tauriListen<any>("automation:run-started", (payload) => {
      if (disposed || isQuickChatWindow || isThreadWindow) return;
      showAppToast(
        `▶ 正在运行自动化：${payload?.name || payload?.id || ""}`,
        "info"
      );
    });
    const offFinished = tauriListen<any>("automation:run-finished", (payload) => {
      if (disposed) return;
      setActivityScheduleRevision(value => value + 1);
      const ok = payload?.status === "completed";
      const outcomeLabel = ok ? "自动化已完成" : payload?.status === "failed" ? "自动化失败" :
        payload?.status === "interrupted" ? "自动化已中断" : "自动化结果未知";
      const name = payload?.name || payload?.id || "自动化任务";
      if (!isQuickChatWindow && !isThreadWindow) showAppToast(
        `${outcomeLabel}：${name}`,
        ok ? "success" : payload?.status === "failed" ? "error" : "info"
      );
      if (payload?.id && payload?.finishedAt) void notify({
        id: `automation-${JSON.stringify([payload.id, payload.finishedAt])}`,
        category: "turn", threadId: payload.threadId,
        title: `${outcomeLabel}：${name}`,
        body: payload?.error ? String(payload.error) : "定时任务执行结束",
        valid: () => !disposed && notificationContextRef.current.ready && shouldNotifyTurn(payload),
      });
      if (!isQuickChatWindow && !isThreadWindow) setInboxItems((prev) =>
        [
          {
            id: `automation-${payload?.id || "task"}-${Date.now()}`,
            title: `${outcomeLabel}：${name}`,
            subtitle: payload?.error ? String(payload.error) : "",
            kind: "automation" as const,
            threadId: payload?.threadId || undefined,
            createdAt: Date.now(),
            read: false,
          },
          ...prev,
        ].slice(0, 100)
      );
      refreshThreads();
    });
    return () => {
      disposed = true;
      offStarted.then((f) => f()).catch(() => {});
      offStorageError.then((f) => f()).catch(() => {});
      offFinished.then((f) => f()).catch(() => {});
    };
  }, [showAppToast, refreshThreads]);

  // Code Review：进入页面时加载最近提交，供“指定提交”选择
  useEffect(() => {
    if (activeRoute !== "review") return;
    const cwd = activeWorkspace?.path;
    if (!cwd) return;
    let cancelled = false;
    setGitCommits([]);
    tauriInvoke<GitCommitInfo[]>("git_log_commits", { cwd, limit: 30 })
      .then((commits) => { if (!cancelled) setGitCommits(Array.isArray(commits) ? commits : []); })
      .catch(() => { if (!cancelled) setGitCommits([]); });
    return () => { cancelled = true; };
  }, [activeRoute, activeWorkspace?.path]);

  // Global keyboard shortcuts（注册表见 src/shortcuts.ts，与原生菜单 accelerator 对齐）
  // 实际动作绑定在下方 shortcutHandlersRef，避免闭包/声明顺序问题。
  const shortcutHandlersRef = useRef<Partial<Record<string, (arg?: any) => unknown>>>({});
  const environmentActionScope = JSON.stringify([activeRoute, activeThreadId, activeWorkspace?.path, modelAccountIdentity, appServerStatus.connected, appServerStatus.binaryPath, appServerStatus.appServerVersion]);
  environmentActionScopeRef.current = environmentActionScope;
  useEffect(() => {
    return () => {
      const waiter = environmentActionWaiter.current;
      if (!waiter) return;
      environmentActionWaiter.current = null;
      void tauriInvoke("terminal_close", { sessionId: waiter.sessionId }).catch(() => {});
      setPendingEnvironmentAction(current => current?.id === waiter.id ? null : current);
      waiter.reject(Error("操作上下文已变化，已取消等待中的终端操作。"));
    };
  }, [environmentActionScope]);
  const shortcutTimestampsRef = useRef<Record<string, number>>({});
  const threadsRef = useRef<ThreadSummary[]>([]);
  threadsRef.current = threads;
  const workspacesRef = useRef<WorkspaceRootItem[]>([]);
  workspacesRef.current = workspaces;
  const workspaceHintsRef = useRef<Record<string, string>>({});
  workspaceHintsRef.current = workspaceHints;
  const keyboardContextRef = useRef({ activeThreadId, activeRoute, hasWorkspace: !!activeWorkspace?.path });
  keyboardContextRef.current = { activeThreadId, activeRoute, hasWorkspace: !!activeWorkspace?.path };

  /**
   * 统一分发快捷键动作，并去重：原生菜单 accelerator 与 webview keydown
   * 可能对同一次按键各触发一次（toggle 类动作会互相抵消）。
   */
  const runShortcutAction = useCallback((id: string, arg?: any) => {
    if (["cloud-draft", "cloud-new-chat"].includes(keyboardContextRef.current.activeRoute)
      && !["zoom-in", "zoom-out", "zoom-reset", "new-chat", "new-standalone-chat", "open-settings", "toggle-sidebar", "show-keyboard-shortcuts", "open-recent-thread"].includes(id)
      && !id.startsWith("sidebar-thread-") && !id.startsWith("recent-thread-")) return false;
    const now = Date.now();
    const last = shortcutTimestampsRef.current[id];
    if (last !== undefined && now - last < 250) return true;
    const handler = shortcutHandlersRef.current[id];
    if (!handler || handler(arg) === false) return false;
    shortcutTimestampsRef.current[id] = now;
    return true;
  }, []);

  useEffect(() => {
    let focusedElement: HTMLElement | null = null;
    let localCommandsOnly = false;
    const matcher = createShortcutMatcher(() => keyboardBindingsRef.current, id => {
      if (isQuickChatWindow && !id.startsWith("composer-") && !["new-chat", "open-model-picker", "zoom-in", "zoom-out", "zoom-reset"].includes(id)) return false;
      if (id.startsWith("composer-")) return !!focusedElement?.closest(".codex-two-tier-composer");
      if (id.startsWith("approval-")) return !!focusedElement?.closest("[data-keyboard-approval]");
      if (localCommandsOnly) return false;
      if (id.startsWith("environment-action-") && (!keyboardContextRef.current.hasWorkspace || !["thread", "home"].includes(keyboardContextRef.current.activeRoute) || !environmentActionRunner.current)) return false;
      if (id === "next-tab" || id === "previous-tab" || id.startsWith("focus-tab-")) return !!document.querySelector(".diff-drawer");
      if (["rename-thread", "pin-thread", "archive-thread", "fork-thread", "copy-last-code-block", "find-in-chat", "open-thread-new-window", "mark-thread-unread", "delete-chat", "copy-conversation-markdown"].includes(id)
        && (!keyboardContextRef.current.activeThreadId || keyboardContextRef.current.activeRoute !== "thread")) return false;
      if ((id.startsWith("git-") || id === "toggle-file-tree" || id === "copy-working-dir") && !keyboardContextRef.current.hasWorkspace) return false;
      return typeof shortcutHandlersRef.current[id] === "function";
    }, () => keyboardNumberTargetRef.current);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (keyboardState.capturing.current) { matcher.reset(); return; }
      focusedElement = e.target as HTMLElement | null;
      if (document.querySelector('dialog[open], [aria-modal="true"]')) {
        const zoom = SHORTCUTS.find(shortcut => shortcut.id.startsWith("zoom-") && shortcut.match(e));
        if (zoom && dispatchImagePreviewZoom(zoom.id === "zoom-reset" ? { type: "reset-zoom" } : { type: "step-zoom", delta: zoom.id === "zoom-in" ? 1 : -1 })) e.preventDefault();
        matcher.reset();
        return;
      }
      localCommandsOnly = !shortcutEventAllowed(e, keyboardBindingsRef.current);
      if (localCommandsOnly && !focusedElement?.closest(".codex-two-tier-composer, [data-keyboard-approval]")) { matcher.reset(); return; }
      const result = matcher(e);
      if (result.pending) { e.preventDefault(); return; }
      const shortcutId = result.id;
      if (!shortcutId) return;
      if (e.repeat && !["zoom-in", "zoom-out", "next-thread", "previous-thread", "next-tab", "previous-tab"].includes(shortcutId)) {
        e.preventDefault();
        return;
      }
      if (runShortcutAction(shortcutId)) e.preventDefault();
    };
    // xterm handles keydown at the input before it bubbles to the window.
    const isTerminalKey = (e: KeyboardEvent) => Boolean((e.target as HTMLElement | null)?.closest?.(".xterm"));
    const onTerminalKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !isTerminalKey(e)) return;
      onKeyDown(e);
      if (e.defaultPrevented) e.stopPropagation();
    };
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (!isTerminalKey(e)) onKeyDown(e);
    };
    window.addEventListener("keydown", onTerminalKeyDown, true);
    window.addEventListener("keydown", onWindowKeyDown);
    const reset = () => matcher.reset();
    window.addEventListener("blur", reset);
    return () => {
      matcher.reset();
      window.removeEventListener("keydown", onTerminalKeyDown, true);
      window.removeEventListener("keydown", onWindowKeyDown);
      window.removeEventListener("blur", reset);
    };
  }, [runShortcutAction, isQuickChatWindow]);

  // Auto-scroll timeline
  useEffect(() => {
    const pane = timelineScrollRef.current;
    if (!pane) return;
    if (prependScrollRef.current) {
      const previous = prependScrollRef.current;
      pane.scrollTop = previous.top + pane.scrollHeight - previous.height;
      prependScrollRef.current = null;
    } else if (followTimelineRef.current) {
      pane.scrollTop = pane.scrollHeight;
      setShowScrollToBottom((prev) => (prev ? false : prev));
    } else {
      const nextShow = shouldShowScrollToBottom({
        scrollHeight: pane.scrollHeight,
        scrollTop: pane.scrollTop,
        clientHeight: pane.clientHeight,
      });
      setShowScrollToBottom((prev) => (prev === nextShow ? prev : nextShow));
    }
  }, [turns, isStreaming]);

  // Workspace Actions
  const handleSelectWorkspace = useCallback(async (path: string) => {
    const request = ++workspaceSelectionRef.current;
    const identity = executionIdentityRef.current;
    const navigation = navigationRequestRef.current;
    ++refreshWorkspaceGenerationRef.current;
    if (activeRouteRef.current === "home" || (activeRouteRef.current === "thread" && !activeThreadIdRef.current)) {
      pendingProjectlessRef.current = false;
      pendingNewThreadProjectRef.current = null;
      if (typeof persistHomeProjectless === "function") persistHomeProjectless(false);
    }
    // Optimistic active workspace update
    const cleanPath = path.replace(/^\\\\\?\\/, "");
    const normTarget = cleanPath.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
    setWorkspaces((prev) => {
      let matched = false;
      const next = prev.map((w) => {
        const isMatch = w.path.replace(/^\\\\\?\\/, "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase() === normTarget;
        if (isMatch) matched = true;
        return { ...w, active: isMatch };
      });
      if (!matched && cleanPath.trim()) {
        const fallbackLabel = cleanPath.replace(/[/\\]+$/, "").split(/[/\\]/).pop() || cleanPath;
        return [{ id: cleanPath, path: cleanPath, label: fallbackLabel, active: true, hasAgentsMd: false }, ...next];
      }
      return next;
    });
    if (isThreadWindow) return;
    try {
      const updated = await tauriInvoke<WorkspaceRootItem[]>(
        "workspace_set_active",
        { path }
      );
      ++refreshWorkspaceGenerationRef.current;
      if (request !== workspaceSelectionRef.current || identity !== executionIdentityRef.current || navigation !== navigationRequestRef.current) return;
      if (Array.isArray(updated) && updated.length > 0) {
        setWorkspaces(updated);
      }
    } catch (e) {
      console.warn("workspace_set_active failed:", e);
    }
  }, [isThreadWindow]);

  const handleSelectHomeProject = useCallback(async (path: string, projectId?: string) => {
    const group = homeProjectGroups.find(project => project.id === projectId);
    if (!group?.entity) return handleSelectWorkspace(path);
    if (!group.serverProjectId) {
      showAppToast("项目身份尚未同步，请刷新后重试。", "error");
      return;
    }
    const request = ++workspaceSelectionRef.current;
    const identity = executionIdentityRef.current;
    const navigation = navigationRequestRef.current;
    ++refreshWorkspaceGenerationRef.current;
    try {
      const local = sidebarProjectMembership.localProjects?.some(project => project.id === group.id);
      const selected = await tauriInvoke<{ workspaces: WorkspaceRootItem[]; projectMembership: SidebarProjectMembership }>(
        local ? "workspace_select_project" : "workspace_register_created_project",
        { projectId: local ? group.id : group.serverProjectId });
      ++refreshWorkspaceGenerationRef.current;
      if (request !== workspaceSelectionRef.current || identity !== executionIdentityRef.current || navigation !== navigationRequestRef.current || activeRouteRef.current !== "home") return;
      const project = selected.projectMembership?.localProjects?.find(project =>
        project.id === selected.projectMembership.selectedProjectId && project.serverProjectId === group.serverProjectId);
      if (!project?.rootPaths.length || !selected.workspaces?.some(workspace => workspace.active &&
          fileDedupeKey(workspace.path) === fileDedupeKey(project.rootPaths[0]))) throw new Error("项目选中状态未确认");
      pendingNewThreadProjectRef.current = project;
      pendingProjectlessRef.current = false;
      persistHomeProjectless(false);
      setWorkspaces(selected.workspaces);
      setSidebarProjectMembership(selected.projectMembership);
    } catch (error) {
      if (request === workspaceSelectionRef.current && identity === executionIdentityRef.current && navigation === navigationRequestRef.current && activeRouteRef.current === "home") showAppToast(`选择项目失败：${String(error)}`, "error");
    }
  }, [homeProjectGroups, sidebarProjectMembership, handleSelectWorkspace, showAppToast]);

  const handleRemoveWorkspace = useCallback(
    async (path: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      try {
        const updated = await tauriInvoke<WorkspaceRootItem[]>(
          "workspace_remove",
          { path }
        );
        setWorkspaces(updated);
      } catch (err) {
        console.warn("workspace_remove failed:", err);
        showAppToast(`移除项目失败：${err instanceof Error ? err.message : String(err)}`, "error");
      }
    },
    [showAppToast]
  );

  const handlePickNewFolder = useCallback(async () => {
    try {
      const picked = await tauriInvoke<string | null>("pick_folder_dialog");
      if (picked) {
        const label =
          picked.replace(/[/\\]+$/, "").split(/[/\\]/).pop() || picked;
        const updated = await tauriInvoke<WorkspaceRootItem[]>("workspace_add", {
          path: picked,
          label,
          setActive: true,
        });
        if (activeRouteRef.current === "home" || (activeRouteRef.current === "thread" && !activeThreadIdRef.current)) {
          pendingProjectlessRef.current = false;
          pendingNewThreadProjectRef.current = null;
          if (typeof persistHomeProjectless === "function") persistHomeProjectless(false);
        }
        setWorkspaces(updated);
        setProjectsRefreshToken((value) => value + 1);
      }
    } catch (e) {
      console.warn("pick_folder_dialog failed:", e);
      showAppToast(`打开文件夹失败：${e instanceof Error ? e.message : String(e)}`, "error");
    }
  }, [showAppToast]);

  const handleCreateHomeProject = useCallback(async (patch: ProjectPatch) => {
    const key = homeProjectCreateKeyRef.current;
    if (!key) throw new Error("项目创建表单已关闭");
    const identity = executionIdentityRef.current;
    const navigation = navigationRequestRef.current;
    const current = () => homeProjectCreateKeyRef.current === key &&
      executionIdentityRef.current === identity && navigationRequestRef.current === navigation && activeRouteRef.current === "home";
    const input = JSON.stringify([patch.name ?? "", patch.roots ?? []]);
    let receipt = homeProjectCreatedRef.current;
    if (receipt?.key !== key) {
      const created = await createProject(patch.name ?? "", patch.roots ?? [], key);
      if (!created.id) throw new Error("项目创建结果未确认，请重试读取，未选择新项目");
      if (!current()) return;
      receipt = { key, projectId: created.id, input };
      homeProjectCreatedRef.current = receipt;
    } else if (receipt.input !== input) {
      throw new Error("项目已创建，请保持名称和文件夹不变后重试确认选中状态");
    }
    if (!current()) return;
    ++refreshWorkspaceGenerationRef.current;
    const registered = await tauriInvoke<{ workspaces: WorkspaceRootItem[]; projectMembership: SidebarProjectMembership }>(
      "workspace_register_created_project", { projectId: receipt.projectId });
    ++refreshWorkspaceGenerationRef.current;
    if (!current()) return;
    const selected = registered.projectMembership?.localProjects?.find(project =>
      project.id === registered.projectMembership.selectedProjectId && project.serverProjectId === receipt.projectId);
    if (!selected?.rootPaths.length || !registered.workspaces?.some(workspace => workspace.active &&
        fileDedupeKey(workspace.path) === fileDedupeKey(selected.rootPaths[0]))) {
      throw new Error("项目已创建，但选中状态未确认，请重试读取");
    }
    pendingNewThreadProjectRef.current = selected;
    pendingProjectlessRef.current = false;
    setWorkspaces(registered.workspaces);
    setSidebarProjectMembership(registered.projectMembership);
    setProjectsRefreshToken(value => value + 1);
    homeProjectCreateKeyRef.current = null;
    setHomeProjectCreateKey(null);
    requestAnimationFrame(() => {
      if (activeRouteRef.current === "home" && document.hasFocus()) composerTextareaRef.current?.focus();
    });
  }, []);

  // Git Branch Actions from Composer
  const handleSwitchBranch = useCallback(
    async (branch: string) => {
      if (!activeWorkspace?.path) return;
      try {
        const status = await tauriInvoke<GitStatusInfo>("git_branch_checkout", {
          cwd: activeWorkspace.path,
          branch,
        });
        setGitStatus(status);
        refreshGitStatus();
      } catch (e) {
        console.warn("git_branch_checkout failed:", e);
        showAppToast(`切换分支失败：${e instanceof Error ? e.message : String(e)}`, "error");
      }
    },
    [activeWorkspace?.path, refreshGitStatus, showAppToast]
  );

  const handleCreateBranch = useCallback(
    async (branch: string) => {
      if (!activeWorkspace?.path) return;
      try {
        const status = await tauriInvoke<GitStatusInfo>("git_branch_create", {
          cwd: activeWorkspace.path,
          branch,
          checkout: true,
        });
        setGitStatus(status);
        refreshGitStatus();
      } catch (e) {
        console.warn("git_branch_create failed:", e);
        showAppToast(`创建分支失败：${e instanceof Error ? e.message : String(e)}`, "error");
      }
    },
    [activeWorkspace?.path, refreshGitStatus, showAppToast]
  );

  const handleAttachFiles = useCallback(async () => {
    const scope = attachmentScopeRef.current;
    try {
      const files = await tauriInvoke<string[]>("pick_files_dialog");
      if (Array.isArray(files) && files.length > 0) {
        const additions = files.map((path) => createAttachedFileItem(path));
        setScopedAttachedFiles(scope, (prev) => mergeAttachmentItems(prev, additions));
      }
    } catch (e) {
      console.warn("pick_files_dialog failed:", e);
      showAppToast(`添加附件失败：${e instanceof Error ? e.message : String(e)}`, "error");
    }
  }, [setScopedAttachedFiles, showAppToast]);

  const [appshotPickerOpen, setAppshotPickerOpen] = useState(false);
  const [appshotPickerScope, setAppshotPickerScope] = useState<string | null>(null);
  const [appshotTargets, setAppshotTargets] = useState<Array<{
    hwnd: string;
    pid: number;
    creationTime: string;
    title: string;
    appName: string;
    processName: string;
    bundleIdentifier: string;
  }>>([]);
  const [appshotTargetsLoading, setAppshotTargetsLoading] = useState(false);
  const [appshotTargetsError, setAppshotTargetsError] = useState<string | null>(null);
  const [appshotCapturingKey, setAppshotCapturingKey] = useState<string | null>(null);

  useDialogFocusTrap(
    appshotPickerOpen && !isQuickChatWindow,
    "appshots-target-picker-dialog",
    () => setAppshotPickerOpen(false),
    !appshotCapturingKey,
  );

  const refreshAppshotTargets = useCallback(async () => {
    if (!isTauriRuntime()) {
      setAppshotTargets([]);
      setAppshotTargetsError("应用快照仅在原生桌面客户端中可用。");
      return;
    }
    setAppshotTargetsLoading(true);
    setAppshotTargetsError(null);
    try {
      const list = await tauriInvoke<Array<{
        hwnd: string;
        pid: number;
        creationTime: string;
        title: string;
        appName: string;
        processName: string;
        bundleIdentifier: string;
      }>>("appshots_list_targets");
      setAppshotTargets(Array.isArray(list) ? list : []);
    } catch (err: any) {
      setAppshotTargets([]);
      setAppshotTargetsError(err?.message || String(err));
    } finally {
      setAppshotTargetsLoading(false);
    }
  }, []);

  const handleAppshot = useCallback(() => {
    setAppshotPickerScope(`${modelAccountIdentity}:${attachmentScopeRef.current}`);
    setAppshotPickerOpen(true);
    setAppshotCapturingKey(null);
    void refreshAppshotTargets();
  }, [modelAccountIdentity, refreshAppshotTargets]);

  const handleSelectAppshotTarget = useCallback(async (target: {
    hwnd: string;
    pid: number;
    creationTime: string;
    title: string;
    appName: string;
    processName: string;
    bundleIdentifier: string;
  }) => {
    if (appshotCapturingKey) return;
    const key = `${target.hwnd}:${target.pid}`;
    const targetScope = appshotPickerScope ?? `${modelAccountIdentity}:${attachmentScopeRef.current}`;
    const generation = appshotCaptureGenerations.current[targetScope] ?? 0;
    setAppshotCapturingKey(key);
    setAppshotTargetsError(null);
    try {
      const captured = await tauriInvoke<{
        id?: string;
        metadata?: { appName?: string; bundleIdentifier?: string; windowTitle?: string | null };
        imageDataUrl?: string | null;
        axTree?: string | null;
        requestedAt?: string;
      }>("appshots_capture_target", {
        request: {
          hwnd: target.hwnd,
          pid: target.pid,
          creationTime: target.creationTime,
        },
      });
      const baseContext = capturedAppshotContext(
        {
          appName: captured?.metadata?.appName || target.appName,
          bundleIdentifier: captured?.metadata?.bundleIdentifier || target.bundleIdentifier,
          windowTitle: captured?.metadata?.windowTitle ?? target.title,
          axTree: captured?.axTree ?? null,
          imageDataUrl: captured?.imageDataUrl ?? null,
        },
        captured?.requestedAt || new Date().toISOString(),
      );
      if (!baseContext) {
        throw new Error("捕获结果缺少有效的窗口图像。");
      }
      const context = baseContext;
      const draft: DraftAppshot = {
        id: captured?.id || `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        context,
        capture: { scope: targetScope, generation },
      };
      setScopedAppshots(targetScope, (current) => {
        if ((appshotCaptureGenerations.current[targetScope] ?? 0) !== generation) return current;
        if (current.some((item) => item.id === draft.id)) return current;
        return [draft, ...current];
      });
      setAppshotPickerOpen(false);
      setAppshotCapturingKey(null);
      showAppToast(`✓ 已添加应用快照：${context.windowTitle || context.appName}`, "success");
    } catch (err: any) {
      const message = err?.message || String(err);
      setAppshotTargetsError(message);
      setAppshotCapturingKey(null);
      showAppToast(`应用快照失败：${message}`, "error");
    }
  }, [appshotCapturingKey, appshotPickerScope, modelAccountIdentity, setScopedAppshots, showAppToast]);

  const handleRemoveAttachedFile = useCallback(async (id: string) => {
    const scope = attachmentScopeRef.current;
    const threadId = activeThreadId;
    const file = attachedFiles.find((item) => item.id === id);
    if (!file) return;
    if (file.persisted && threadId) {
      try {
        await removeThreadAttachment(threadId, file);
      } catch (error) {
        showAppToast(`移除附件失败: ${String(error)}`, "error");
        return;
      }
    }
    setScopedAttachedFiles(scope, (prev) => prev.filter((item) => item.id !== id));
  }, [attachedFiles, activeThreadId, setScopedAttachedFiles, showAppToast]);

  // Thread Navigation & Lifecycle
  // Call only from a navigation continuation after its guard accepts.
  const commitNewThreadNavigation = useCallback(
    async (workspacePath?: string, project?: SidebarLocalProject, projectless = false,
      workCapture?: { owner: string; generation: number; signal: AbortSignal }): Promise<number | null> => {
      const workCurrent = () => !workCapture || !workCapture.signal.aborted && workCapture.owner === committedWorkOwner.current
        && (appshotCaptureGenerations.current[`${workCapture.owner}:home`] ?? 0) === workCapture.generation;
      if (!workCurrent()) return null;
      if (project && (!project.serverProjectId || project.rootPaths.length === 0)) {
        showAppToast("暂时无法在此项目中新建聊天，请重试。", "error");
        return null;
      }
      for (const controller of worktreeCreationControllersRef.current.keys()) controller.abort();
      const navigation = ++navigationRequestRef.current;
      if (navigation !== navigationRequestRef.current) return null;
      if (project) {
        ++refreshWorkspaceGenerationRef.current;
        try {
          const selected = await tauriInvoke<{
            workspaces: WorkspaceRootItem[];
            projectMembership: SidebarProjectMembership;
          }>("workspace_select_project", { projectId: project.id });
          if (navigation !== navigationRequestRef.current) return null;
          ++refreshWorkspaceGenerationRef.current;
          setWorkspaces(selected.workspaces);
          setSidebarProjectMembership(selected.projectMembership);
        } catch (error) {
          if (navigation === navigationRequestRef.current) {
            showAppToast(`选择项目失败：${String(error)}`, "error");
          }
          return null;
        }
      } else if (workspacePath) {
        handleSelectWorkspace(workspacePath);
      }
      let committed = false;
      const finalCommit = (): number | null => {
        if (committed || navigation !== navigationRequestRef.current || !workCurrent()) return null;
        committed = true;
        if (!workCapture) {
          setWorkHomeSession(null);
          retireAppshotCapture(`${executionIdentityRef.current}:home`);
          pendingNewThreadProjectRef.current = project ?? null;
          pendingProjectlessRef.current = projectless;
          if (typeof setHomeProjectlessTick === "function") setHomeProjectlessTick(n => n + 1);
          if ((projectless || project || workspacePath) && typeof persistHomeProjectless === "function") persistHomeProjectless(projectless);
          setPermissionModes(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => !key.includes(":draft:"))));
        }
        threadRequestRef.current += 1;
        threadHistoryBufferRef.current.discard();
        finishedTurnIdsRef.current.clear();
        activeThreadIdRef.current = null;
        attachmentScopeRef.current = "home";
        earlierRequestRef.current = false;
        setLoadingEarlierTurns(false);
        setLoadingThread(false);
        setHistoryError(null);
        setIsStreaming(false);
        setActiveThreadId(null);
        setActiveTurnId(null);
        setActiveThreadStatus(null);
        setTurns([]);
        setTurnsCursor(null);
        setHasMoreTurns(false);
        setPlanSteps([]);
        setPlanExplanation(null);
        setTurnDiffFiles([]);
        setThreadUsage(null);
        setWorkbenchChatSession(session => session + 1);
        activeRouteRef.current = "home";
        commitActiveRoute("home");
        if (!workCapture) setComposerFocusRequest(request => request + 1);
        return navigation;
      };
      // Project selection crossed an await: the current form may now have unsaved changes.
      if (project && personalizationNavigationGuardRef.current?.(() => { finalCommit(); }) === false) return null;
      return finalCommit();
    },
    [handleSelectWorkspace, showAppToast, retireAppshotCapture]
  );

  useLayoutEffect(() => {
    const prepare = async (id: string, identity: ServiceIdentity, signal: AbortSignal): Promise<AppshotWorkPlan> => {
      const owner = modelAccountIdentity, navigation = navigationRequestRef.current;
      const generation = appshotCaptureGenerations.current[`${owner}:home`] ?? 0;
      const current = () => !signal.aborted && committedWorkOwner.current === owner
        && (appshotCaptureGenerations.current[`${owner}:home`] ?? 0) === generation;
      if (!current() || await readAppshotWorkAccess(identity, signal) !== true) throw Error("无法确认 Work 访问资格。");
      return { key: id, scope: "home", captureGeneration: generation, activate: async activationSignal => {
        const valid = () => current() && !activationSignal.aborted;
        if (!valid() || navigation !== navigationRequestRef.current) return false;
        if (await readAppshotWorkAccess(identity, activationSignal) !== true || !valid()) return false;
        const saved = await activateWorkHome(identity, activationSignal);
        if (!valid()) return false;
        const preferences = parseWorkHomePreferences(saved, identity);
        if (preferences.mode.status !== "value" || preferences.mode.value !== "work") throw Error("Work 模式尚未保存，请重新读取。");
        const accepted = await awaitGuardedNavigation(personalizationNavigationGuardRef.current, async () => {
          if (!valid() || navigation !== navigationRequestRef.current) return false;
          if (!homeCloud.setActive(false)) throw Error("云端消息仍在发送，请完成后重新添加快照。");
          flushSync(() => {
            setWorkHomeSession({ key: id, owner, navigation: null, target: null });
          });
          const committed = await commitNewThreadNavigation(undefined, undefined, false, { owner, generation, signal: activationSignal });
          if (committed === null || !valid()) return false;
          setWorkHomeSession(previous => previous?.key === id ? { ...previous, navigation: committed } : previous);
          const target = await readWorkCaptureTarget({ identity }, activationSignal);
          if (!valid() || committed !== navigationRequestRef.current || activeRouteRef.current !== "home") return false;
          if (target.status !== "ready") throw Error(`Work 主页尚未就绪：${target.missingInputs.join("、")}`);
          if (target.preferences.mode.status !== "value" || target.preferences.mode.value !== "work") throw Error("Work 模式已变化，请重新操作。");
          if (target.location !== "local") throw Error(target.location === "cloud"
            ? "当前 Work 使用云端运行位置，云端快照接收尚未接通。" : "当前项目没有可用的 Work 运行位置。");
          setWorkHomeSession(previous => previous?.key === id ? { ...previous, target } : previous);
          return true;
        }, activationSignal);
        return accepted && valid();
      } };
    };
    workNewChatFactory.current = prepare;
    return () => { if (workNewChatFactory.current === prepare) workNewChatFactory.current = null; };
  }, [modelAccountIdentity, readAppshotWorkAccess, commitNewThreadNavigation, homeCloud.setActive]);

  const startNewThread = useCallback(async (workspacePath?: string, project?: SidebarLocalProject, projectless?: boolean): Promise<void> => {
    const resolvedProjectless = projectless ?? (!workspacePath && !project && typeof homeProjectlessPrefRef !== "undefined" && homeProjectlessPrefRef.current);
    const apply = async () => {
      await commitNewThreadNavigation(workspacePath, project, resolvedProjectless);
    };
    if (personalizationNavigationGuardRef.current?.(() => { void apply(); }) === false) return;
    await apply();
  }, [commitNewThreadNavigation]);

  const handleTrySkill = useCallback(async (skill: { name: string; path: string; defaultPrompt?: string | null }): Promise<boolean> => {
    const request = ++skillTrialRequestRef.current;
    const context = skillTrialContextRef.current;
    const identity = executionIdentityRef.current;
    const revision = homePromptRevisionRef.current;
    const originNavigation = navigationRequestRef.current;
    const originRoute = deepLinkRouteRef.current;
    const prompt = buildSkillTrialPrompt(skill);
    const isCurrent = () => request === skillTrialRequestRef.current && context === skillTrialContextRef.current
      && identity === executionIdentityRef.current && revision === homePromptRevisionRef.current;
    let consumed = false;
    const apply = async (): Promise<boolean> => {
      if (consumed || !isCurrent() || originNavigation !== navigationRequestRef.current || originRoute !== deepLinkRouteRef.current) return false;
      consumed = true;
      const navigation = await commitNewThreadNavigation();
      if (navigation === null || navigation !== navigationRequestRef.current || !isCurrent()
        || activeThreadIdRef.current !== null || activeRouteRef.current !== "home") return false;
      setThreadPrompt(null, prompt);
      setComposerFocusRequest(value => value + 1);
      return true;
    };
    if (personalizationNavigationGuardRef.current?.(() => { void apply(); }) === false) return false;
    return apply();
  }, [commitNewThreadNavigation, setThreadPrompt]);

  const handleTryPlugin = useCallback(async (plugin: PluginSummary, defaultPrompt: string, origin?: { isCurrent: () => boolean }): Promise<boolean> => {
    if (!plugin.id?.trim() || !plugin.name?.trim() || !defaultPrompt.trim() || origin?.isCurrent() === false) return false;
    const request = ++skillTrialRequestRef.current;
    const context = skillTrialContextRef.current;
    const identity = executionIdentityRef.current;
    const revision = homePromptRevisionRef.current;
    const originNavigation = navigationRequestRef.current;
    const originRoute = deepLinkRouteRef.current;
    const label = pluginDisplayName(plugin).replaceAll("\\", "\\\\").replaceAll("[", "\\[").replaceAll("]", "\\]");
    const reference = `plugin://${plugin.id.trim()}`.replaceAll("\\", "\\\\").replaceAll(")", "\\)");
    const prompt = `[@${label}](${reference}) ${defaultPrompt.trim()}`;
    const isCurrent = () => request === skillTrialRequestRef.current && context === skillTrialContextRef.current
      && identity === executionIdentityRef.current && revision === homePromptRevisionRef.current;
    let consumed = false;
    const apply = async (): Promise<boolean> => {
      if (consumed || origin?.isCurrent() === false || !isCurrent() || originNavigation !== navigationRequestRef.current || originRoute !== deepLinkRouteRef.current) return false;
      consumed = true;
      const navigation = await commitNewThreadNavigation();
      if (navigation === null || navigation !== navigationRequestRef.current || !isCurrent()
        || activeThreadIdRef.current !== null || activeRouteRef.current !== "home") return false;
      setThreadPrompt(null, prompt);
      setComposerFocusRequest(value => value + 1);
      return true;
    };
    if (personalizationNavigationGuardRef.current?.(() => { void apply(); }) === false) return false;
    return apply();
  }, [commitNewThreadNavigation, setThreadPrompt]);

  const markScheduledActivityRead = useCallback(async (ids: string[], through: number, scope: string) => {
    if (scope !== activityScopeRef.current) return false;
    try {
      await markActivityRunsRead(ids, through);
      return true;
    } catch (error) {
      if (scope === activityScopeRef.current) showAppToast(`更新定时任务已读状态失败：${String(error)}`, "error");
      return false;
    } finally {
      if (scope === activityScopeRef.current) setActivityScheduleRevision(value => value + 1);
    }
  }, [showAppToast]);

  const selectThread = useCallback(async (threadId: string, readScheduledRun = false): Promise<void> => {
    const scope = readScheduledRun ? activityScopeRef.current : null;
    if (personalizationNavigationGuardRef.current?.(() => {
      if (scope === null || scope === activityScopeRef.current) void selectThread(threadId, readScheduledRun);
    }) === false) return;
    if (scope !== null) {
      void markScheduledActivityRead([threadId], Date.now(), scope);
    }
    for (const controller of worktreeCreationControllersRef.current.keys()) controller.abort();
    workThreadRestoreController.current?.abort();
    const restoreController = new AbortController();
    workThreadRestoreController.current = restoreController;
    const executionIdentity = executionIdentityRef.current;
    const modelHydration = beginThreadModelHydration(threadId);
    const reviewHistorySnapshot = reviewResultsRef.current!.getRuns().filter(run => run.threadId === threadId);
    pendingNewThreadProjectRef.current = null;
    pendingProjectlessRef.current = false;
    const navigation = ++navigationRequestRef.current;
    if (navigation !== navigationRequestRef.current) return;
    const request = ++threadRequestRef.current;
    const lifecycle = turnLifecycleRef.current;
    const owner = committedWorkOwner.current;
    const isCurrent = () => !restoreController.signal.aborted && owner === committedWorkOwner.current
      && workHostIdentity === committedWorkHost.current && navigation === navigationRequestRef.current
      && executionIdentity === executionIdentityRef.current && isCurrentThreadRequest(request, threadRequestRef.current, threadId, activeThreadIdRef.current);
    activeThreadIdRef.current = threadId;
    attachmentScopeRef.current = `thread:${threadId}`;
    threadHistoryBufferRef.current.begin(request, threadId);
    finishedTurnIdsRef.current.clear();
    earlierRequestRef.current = false;
    followTimelineRef.current = true;
    prependScrollRef.current = null;
    setLoadingEarlierTurns(false);
    setLoadingThread(true);
    setHistoryError(null);
    setTurns([]);
    setIsStreaming(false);
    setThreadUsage(null);
    setServerGoal(null);
    setActiveThreadId(threadId);
    setWorkbenchChatSession(session => session + 1);
    setActiveRoute("thread");
    setActiveTurnId(null);
    setActiveThreadStatus(null);
    const knownSubMeta = knownSubagentRowMetaRef.current.get(threadId) ?? null;
    const knownSubRec = childThreadsStoreRef.current[threadId] ?? null;
    const preParentId =
      knownSubMeta?.parentThreadId ??
      knownSubRec?.parentThreadId ??
      extractSubagentParentId(knownSubRec?.source) ??
      null;
    setActiveThreadSubagentParentId(preParentId);
    setActiveThreadSubagentRecord(
      preParentId
        ? {
            threadId,
            displayName:
              knownSubMeta?.displayName ||
              resolveSubagentDisplayName({ thread: knownSubRec, fallbackName: "子智能体" }),
            role: knownSubMeta?.role ?? resolveSubagentRole({ thread: knownSubRec }),
            status: knownSubMeta?.status || knownSubRec?.status?.type || "idle",
            canInteract: knownSubMeta ? knownSubMeta.canInteract : true,
            isClosed: knownSubMeta ? knownSubMeta.isClosed : false,
          }
        : null
    );
    setPlanSteps([]);
    setTurnDiffFiles([]);
    setPendingPlanConfirmation(null);
    setShowScrollToBottom(false);
    terminalStdinBuffersRef.current.clear();
    setTurnsCursor(null);
    setHasMoreTurns(false);
    setWorkThreadRestoreState(null);
    const syncWorkspaceForThread = (candidateProjectId: string | null | undefined, rawCwd: string | null | undefined) => {
      const cleanCwd = (rawCwd || "").replace(/^\\\\\?\\/, "");
      const projectGroups = typeof homeProjectGroupsRef !== "undefined" ? homeProjectGroupsRef.current : [];
      const composerList = typeof composerWorkspacesRef !== "undefined" ? composerWorkspacesRef.current : [];
      let targetPath: string | null = null;
      if (candidateProjectId) {
        const byProject = projectGroups.find(
          (group) => group.id === candidateProjectId || group.serverProjectId === candidateProjectId
        );
        if (byProject?.path) targetPath = byProject.path;
      }
      if (!targetPath && cleanCwd) {
        const normCand = cleanCwd.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
        const allCandidates = [...composerList, ...workspacesRef.current];
        let bestPath: string | null = null;
        let bestLen = -1;
        for (const w of allCandidates) {
          const nw = w.path.replace(/^\\\\\?\\/, "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
          if (nw && (normCand === nw || normCand.startsWith(nw + "/")) && nw.length > bestLen) {
            bestLen = nw.length;
            bestPath = w.path;
          }
        }
        targetPath = bestPath || cleanCwd;
      }
      if (!targetPath) return;
      const currentActive = workspacesRef.current.find((w) => w.active) || workspacesRef.current[0];
      const normActive = (currentActive?.path || "").replace(/^\\\\\?\\/, "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
      const normTarget = targetPath.replace(/^\\\\\?\\/, "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
      if (normTarget && normTarget !== normActive && typeof handleSelectWorkspace === "function") {
        void handleSelectWorkspace(targetPath);
      }
    };
    const initialSummary = typeof threadsRef !== "undefined" ? threadsRef.current.find((t) => t.id === threadId) : undefined;
    const initialHint = typeof workspaceHintsRef !== "undefined" ? workspaceHintsRef.current[threadId] : undefined;
    syncWorkspaceForThread(initialSummary?.projectId, initialSummary?.cwd || initialHint);
    let loadedHistoryForReplay: TurnData[] = [];
    let workHistoryResponse: any = null;
    let classified = false, workThread = false;
    try {
      // 遵循官方 Codex 分页协议：只读元数据，不携带已废弃的 includeTurns: true
      const fullRes = await callAppServer<any>("thread/read", {
        threadId,
        includeTurns: false,
      });
      if (!isCurrent()) return;
      hydrateThreadModel(threadId, fullRes, modelHydration);
      // Unit P14: Detect when viewing a subagent thread directly in the main view
      const readThreadObj = fullRes?.thread ?? null;
      const detectedParentId =
        extractSubagentParentId(readThreadObj) ??
        knownSubagentRowMetaRef.current.get(threadId)?.parentThreadId ??
        childThreadsStoreRef.current[threadId]?.parentThreadId ??
        null;
      if (readThreadObj && (isSubagentThread(readThreadObj) || detectedParentId)) {
        setChildThreadsStore((prev) =>
          upsertSubagentThreadMetadata(prev, {
            ...readThreadObj,
            id: readThreadObj.id || threadId,
            ...(detectedParentId ? { parentThreadId: detectedParentId } : {}),
          })
        );
        const cachedMeta = knownSubagentRowMetaRef.current.get(threadId) ?? null;
        setActiveThreadSubagentParentId(detectedParentId);
        setActiveThreadSubagentRecord({
          threadId,
          displayName:
            cachedMeta?.displayName ||
            resolveSubagentDisplayName({ thread: readThreadObj, fallbackName: "子智能体" }),
          role: cachedMeta?.role ?? resolveSubagentRole({ thread: readThreadObj }),
          status: String(
            readThreadObj?.status?.type ?? readThreadObj?.status ?? cachedMeta?.status ?? "idle"
          ),
          canInteract: cachedMeta ? cachedMeta.canInteract : true,
          isClosed: cachedMeta
            ? cachedMeta.isClosed
            : String(readThreadObj?.status?.type ?? readThreadObj?.status ?? "") === "shutdown",
        });
      } else {
        setActiveThreadSubagentParentId(null);
        setActiveThreadSubagentRecord(null);
      }
      try {
        const revision = threadExecutionRevisionsRef.current.get(threadId) ?? 0;
        const permissionRevision = workPermissionRevision.current;
        const restoreCurrent = () => isCurrent() && revision === (threadExecutionRevisionsRef.current.get(threadId) ?? 0)
          && permissionRevision === workPermissionRevision.current;
        const provenance = await readWorkThreadProvenance(threadId);
        if (!isCurrent()) return;
        workThread = !!provenance || workThreadContexts.current.has(threadId) || fullRes?.thread?.originator === "codex_work_desktop";
        classified = true;
        let settings;
        if (workThread) {
          setWorkThreadRestoreState({ threadId, status: "loading" });
          const restored = await restoreWorkLocalThread({ threadId, metadata: fullRes, provenance,
            previous: workThreadContexts.current.get(threadId), hostIdentity: workHostIdentity,
            appServerVersion: appServerStatus.appServerVersion, forceResume: !threadExecutionPoliciesRef.current.has(threadId),
            isCurrent: restoreCurrent }, workCustomInstructions, restoreController.signal);
          if (!restoreCurrent()) throw Error("会话恢复期间权限或执行方式已变化，请重新读取。");
          if (restored.kind === "ordinary") throw Error("Work 会话来源恢复未确认。");
          workThreadContexts.current.set(threadId, restored.context);
          workHistoryResponse = restored.kind === "resumed" ? restored.response : null;
          settings = restored.kind === "resumed" ? restored.response : null;
          setWorkThreadRestoreState(null);
        } else {
          const threadProviderId = typeof fullRes?.thread?.modelProvider === "string" ? fullRes.thread.modelProvider.trim() : "";
          const matchedEphemeral =
            threadProviderId && typeof temporaryCustomProvidersRef !== "undefined"
              ? temporaryCustomProvidersRef.current.find((p) => p.id === threadProviderId) ?? null
              : null;
          const baseResumeParams: Record<string, unknown> = {
            threadId,
            ...(fullRes?.thread?.status?.type === "notLoaded" && fullRes?.thread?.ephemeral === false
              ? { codexNativeScheduleTool: true } : {}),
            ...(matchedEphemeral
              ? {
                  modelProvider: matchedEphemeral.id,
                  config: buildTemporaryProviderThreadConfig(matchedEphemeral),
                }
              : {}),
          };
          try {
            settings = await callAppServer<any>("thread/resume", baseResumeParams);
          } catch (resumeErr) {
            const msg = String((resumeErr as any)?.message || resumeErr || "");
            if (/model provider .* not found/i.test(msg)) {
              const fallbackEphemeral =
                typeof activeTemporaryCustomProviderRef !== "undefined"
                  ? activeTemporaryCustomProviderRef.current
                  : null;
              const fallbackProviderId = fallbackEphemeral
                ? fallbackEphemeral.id
                : (typeof modelProviderCatalogRef !== "undefined" ? modelProviderCatalogRef.current.defaultProviderId : null) || "openai";
              settings = await callAppServer<any>("thread/resume", {
                ...baseResumeParams,
                modelProvider: fallbackProviderId,
                ...(fallbackEphemeral
                  ? { config: buildTemporaryProviderThreadConfig(fallbackEphemeral) }
                  : {}),
              });
            } else {
              throw resumeErr;
            }
          }
        }
        if (!isCurrent()) return;
        if (settings) {
          hydrateThreadModel(threadId, settings, modelHydration);
          captureThreadExecutionPolicy(threadId, settings, revision);
        }
      } catch (error) {
        if (!isCurrent()) return;
        if (workThread || !classified) setWorkThreadRestoreState({ threadId, status: "error", error: `会话配置恢复未确认：${String(error)}` });
        // A newly created thread has no rollout yet. Its thread/start settings remain authoritative.
        console.warn("会话速度档恢复未确认", error);
      }
      const threadStatus = fullRes?.thread?.status;
      if (threadStatus) {
        setActiveThreadStatus({
          type: String(threadStatus?.type ?? threadStatus),
          activeFlags: Array.isArray(threadStatus?.activeFlags)
            ? threadStatus.activeFlags
            : [],
        });
      }
      // 分页拉取最近 20 轮并记录游标
      let loadedTurns: TurnData[] = [];
      try {
        const page = await callAppServer<any>("thread/turns/list", {
          threadId,
          limit: 20,
          sortDirection: "desc",
          itemsView: "full",
        });
        if (!isCurrent()) return;
        loadedTurns = normalizeTurnsFromList(page, true);
        if (page?.nextCursor) {
          setTurnsCursor(page.nextCursor);
          setHasMoreTurns(true);
        }
      } catch (error) {
        if (!isCurrent()) return;
        if (workThread || !classified) {
          if (!workHistoryResponse) throw error;
          loadedTurns = normalizeTurnsFromThread(workHistoryResponse);
        } else {
        const revision = threadExecutionRevisionsRef.current.get(threadId) ?? 0;
        const resumeRes = await callAppServer<any>("thread/resume", { threadId });
        if (!isCurrent()) return;
        captureThreadExecutionPolicy(threadId, resumeRes, revision);
        loadedTurns = normalizeTurnsFromThread(resumeRes);
        }
      }
      if (!isCurrent()) return;
      loadedHistoryForReplay = loadedTurns;
      finishedTurnIdsRef.current = new Set(loadedTurns
        .filter((turn) => turn.status !== "running" && turn.status !== "inProgress")
        .map((turn) => turn.id));
      setTurns(loadedTurns);
      const running = loadedTurns.find((turn) => turn.status === "running" || turn.status === "inProgress");
      if (running && lifecycle === turnLifecycleRef.current) {
        setIsStreaming(true);
        setActiveTurnId(running.id);
      }

      // 同步工作区关联状态：优先按项目 ID / 归属匹配，再按目录匹配已知项目或直接同步会话 cwd
      const threadMemoryMode = fullRes?.thread?.memoryMode ?? fullRes?.memoryMode;
      if (threadMemoryMode === "disabled" || threadMemoryMode === "enabled") {
        setThreadGenerateMemories(threadMemoryMode === "enabled");
      }
      const threadSummary = threadsRef.current.find((t) => t.id === threadId);
      const candidateProjectId = fullRes?.thread?.projectId || threadSummary?.projectId || null;
      const candidateCwd = (
        fullRes?.thread?.cwd ||
        threadSummary?.cwd ||
        workspaceHintsRef.current[threadId] ||
        ""
      ).replace(/^\\\\\?\\/, "");
      const currentReviews = reviewResultsRef.current!.getRuns();
      const reviewHistory = loadedTurns.filter(turn => {
        const current = currentReviews.find(run => run.threadId === threadId && run.turnId === turn.id);
        const before = reviewHistorySnapshot.find(run => run.turnId === turn.id);
        return !current || JSON.stringify(current) === JSON.stringify(before);
      });
      reviewResultsRef.current!.hydrate(threadId, candidateCwd || "", candidateCwd ? [candidateCwd] : [], reviewHistory);
      syncWorkspaceForThread(candidateProjectId, candidateCwd);
    } catch (e) {
      if (isCurrent()) setHistoryError(`加载会话失败: ${String(e)}`);
    } finally {
      if (workThreadRestoreController.current === restoreController) workThreadRestoreController.current = null;
      if (isCurrent()) {
        const buffered = threadHistoryBufferRef.current.release(request, threadId, loadedHistoryForReplay);
        for (const event of buffered ?? []) replayThreadNotificationRef.current(event);
        setLoadingThread(false);
      }
    }
    if (!isCurrent()) return;
    try {
      const restored = await listThreadAttachments(threadId);
      if (isCurrent()) {
        setAttachedFiles((current) => mergeAttachmentItems(restored, current));
      }
    } catch (error) {
      if (isCurrent()) showAppToast(`加载会话附件失败: ${String(error)}`, "error");
    }
    // 同步服务端 thread goal（若存在）
    try {
      const goal = await goalGet(threadId);
      if (isCurrent()) {
        setServerGoal(goal);
      }
    } catch {
      // ignore goal read failures
    }
  }, [handleSelectWorkspace, hydrateThreadModel, beginThreadModelHydration, captureThreadExecutionPolicy, markScheduledActivityRead,
    workHostIdentity, appServerStatus.appServerVersion, workCustomInstructions]);
  const selectScheduledThread = useCallback((threadId: string) => {
    void selectThread(threadId, true);
  }, [selectThread]);

  const modelAccountIdentityRef = useRef(modelAccountIdentity);
  useEffect(() => {
    if (modelAccountIdentityRef.current === modelAccountIdentity) return;
    modelAccountIdentityRef.current = modelAccountIdentity;
    const threadId = activeThreadIdRef.current;
    if (appServerStatus.connected && threadId) void selectThread(threadId);
  }, [modelAccountIdentity, appServerStatus.connected, selectThread]);

  useEffect(() => {
    if (!appServerStatus.connected || !threadEventsReady || !initialWindowThreadRef.current) return;
    const threadId = initialWindowThreadRef.current;
    initialWindowThreadRef.current = null;
    if (navigationRequestRef.current !== 0) return;
    void selectThread(threadId);
  }, [appServerStatus.connected, threadEventsReady, selectThread]);

  useEffect(() => {
    if (isQuickChatWindow || isThreadWindow || !appServerStatus.connected || !threadEventsReady) return;
    const pending = new AbortController();
    const installed = installDeepLinkReceiver({
      signal: pending.signal,
      navigationRevision: () => `${navigationRequestRef.current}:${deepLinkRouteRef.current.revision}`,
      selectThread,
      openCloudEnvironmentCreate: () => {
        if (activeRouteRef.current === "cloud-draft" && cloudDraftRef.current?.session.setup) return;
        setActiveRoute("cloud-create");
      },
      onError: message => showAppToast(message, "error"),
    });
    return () => {
      pending.abort();
      void installed.then(unlisten => unlisten()).catch(() => {});
    };
  }, [isQuickChatWindow, isThreadWindow, appServerStatus.connected, threadEventsReady, accountInfo, selectThread, setActiveRoute, showAppToast]);

  useEffect(() => {
    if (!isThreadWindow) return;
    return () => { threadRequestRef.current += 1; navigationRequestRef.current += 1; };
  }, [isThreadWindow]);

  /** 向上滚动加载更早的轮次（thread/turns/list 的 nextCursor） */
  const loadEarlierTurns = useCallback(async () => {
    const threadId = activeThreadIdRef.current;
    const cursor = turnsCursorRef.current;
    if (!threadId || !cursor || earlierRequestRef.current) return;
    const request = threadRequestRef.current;
    const isCurrent = () => isCurrentThreadRequest(request, threadRequestRef.current, threadId, activeThreadIdRef.current);
    earlierRequestRef.current = true;
    setHistoryError(null);
    setLoadingEarlierTurns(true);
    try {
      const page = await callAppServer<any>("thread/turns/list", {
        threadId,
        limit: 15,
        sortDirection: "desc",
        itemsView: "full",
        cursor,
      });
      if (!isCurrent()) return;
      const older = normalizeTurnsFromList(page, true);
      for (const turn of older) {
        if (turn.status !== "running" && turn.status !== "inProgress") finishedTurnIdsRef.current.add(turn.id);
      }
      const pane = timelineScrollRef.current;
      if (pane && older.length > 0) prependScrollRef.current = { height: pane.scrollHeight, top: pane.scrollTop };
      if (older.length > 0) {
        setTurns((prev) => {
          const existing = new Set(prev.map((t) => t.id));
          const deduped = older.filter((t) => !existing.has(t.id));
          return [...deduped, ...prev];
        });
      }
      setTurnsCursor(page?.nextCursor ?? null);
      setHasMoreTurns(Boolean(page?.nextCursor));
    } catch (e) {
      if (isCurrent()) setHistoryError(`加载更早的轮次失败: ${String(e)}`);
    } finally {
      if (isCurrent()) {
        earlierRequestRef.current = false;
        setLoadingEarlierTurns(false);
      }
    }
  }, [loadingEarlierTurns, showAppToast]);

  // Fork / Revert / Compact — official thread lifecycle via app-server
  const handleForkThread = useCallback(
    async (fromTurnId?: string, forkMode: "local" | "worktree" = "local") => {
      if (!activeThreadId) {
        showAppToast("请先打开一个会话再派生", "info");
        return;
      }
      try {
        let forkCwd: string | undefined = activeThreadCwdRef.current || activeWorkspace?.path || undefined;
        if (forkMode === "worktree") {
          const sourceCwd = activeWorkspace?.path || activeThreadCwdRef.current || "";
          if (!sourceCwd || !gitStatus?.isGitRepo) {
            showAppToast("当前项目不是 Git 仓库，无法在新工作树中创建分支", "error");
            return;
          }
          showAppToast("正在为派生会话创建新工作树…", "info");
          const created = await createWorktree({
            sourceCwd,
            startingMode: "HEAD",
            branchName: null,
            ownerThreadId: null,
          });
          if (!created?.path) {
            throw new Error("新工作树创建未返回目录");
          }
          forkCwd = created.path;
        }
        const res = await forkFromTurn({
          request: callAppServer,
          threadId: activeThreadId,
          turns: turnsRef.current,
          targetTurnId: fromTurnId ?? null,
          forkParams: forkCwd ? { cwd: forkCwd } : undefined,
        });
        const newThreadId = res.threadId;
        if (newThreadId) {
          const resolvedCwd = res.thread?.cwd || forkCwd;
          if (resolvedCwd) {
            setWorkspaceHints((prev) => ({ ...prev, [String(newThreadId)]: resolvedCwd }));
          }
          setSidebarCreatedThread({
            id: String(newThreadId),
            cwd: resolvedCwd,
            projectId: res.thread?.projectId,
          });
        }
        await refreshThreads();
        if (newThreadId) {
          await selectThread(String(newThreadId));
          showAppToast(
            forkMode === "worktree"
              ? "✓ 已在新工作树中创建聊天分支"
              : "✓ 已从当前会话派生新会话",
            "success"
          );
        }
      } catch (e: any) {
        showAppToast(`派生会话失败：${e?.message || e}`, "error");
      }
    },
    [
      activeThreadId,
      activeWorkspace?.path,
      gitStatus?.isGitRepo,
      createWorktree,
      refreshThreads,
      selectThread,
      showAppToast,
    ]
  );

  const handleRevertToTurn = useCallback(
    async (beforeTurnId: string) => {
      const targetThreadId = activeThreadId;
      if (!targetThreadId) return;
      if (isStreaming) {
        showAppToast("当前轮次正在运行，请先中断后再回滚", "info");
        return;
      }
      setRevertSubmitting(true);
      try {
        await callAppServer("thread/revert", {
          threadId: targetThreadId,
          beforeTurnId,
        });
        if (activeThreadIdRef.current === targetThreadId) {
          await selectThread(targetThreadId);
          refreshGitStatus();
          showAppToast("✓ 已回滚到该轮次之前", "success");
        }
      } catch (e: any) {
        showAppToast(`回滚失败：${e?.message || e}`, "error");
      } finally {
        setRevertSubmitting(false);
        setRevertConfirmTurnId(null);
      }
    },
    [activeThreadId, isStreaming, selectThread, refreshGitStatus, showAppToast]
  );

  const handleCompactThread = useCallback(async () => {
    if (!activeThreadId) return;
    try {
      await callAppServer("thread/compact/start", { threadId: activeThreadId });
      showAppToast("已开始压缩上下文，稍后自动完成", "info");
    } catch (e: any) {
      showAppToast(`压缩上下文失败：${e?.message || e}`, "error");
    }
  }, [activeThreadId, showAppToast]);

  /** 官方 Plan 模式：thread/settings/update 的 collaborationMode（plan/default） */
  const applyCollaborationMode = useCallback(
    async (threadId: string, enabled: boolean, configuration?: ModelConfiguration) => {
      const work = workThreadContexts.current.get(threadId);
      if (work && !configuration && !work.model) throw Error("Work 会话模型尚未确认。");
      configuration ??= work ? { model: work.model!, reasoningEffort: work.reasoningEffort ?? null, serviceTier: null } : getModelConfiguration();
      const collaborationMode = { mode: enabled ? "plan" : "default", settings: {
        model: configuration.model, reasoning_effort: configuration.reasoningEffort, developer_instructions: null,
      } };
      await callAppServer("thread/settings/update", {
        threadId,
        collaborationMode,
      });
      if (work && workThreadContexts.current.get(threadId) === work) workThreadContexts.current.set(threadId,
        { ...work, model: configuration.model, reasoningEffort: configuration.reasoningEffort, collaborationMode });
    },
    [getModelConfiguration]
  );

  const handleTogglePlanMode = useCallback(
    async () => {
      if (activeRouteRef.current === "chatgpt-thread") return;
      if (activeThreadId && (loadingThread || workThreadRestoreState?.threadId === activeThreadId)) {
        showAppToast("会话配置尚未恢复，暂时无法切换计划模式。", "error");
        return;
      }
      workPermissionRevision.current++;
      const next = !planModeRef.current;
      setPlanMode(next);
      if (!activeThreadId) {
        showAppToast(
          next ? "计划模式已开启（将在新会话中生效）" : "计划模式已关闭",
          "info"
        );
        return;
      }
      try {
        await applyCollaborationMode(activeThreadId, next);
        showAppToast(
          next ? "✓ 已切换到计划模式 (Plan)" : "✓ 已切换到默认模式 (Default)",
          "success"
        );
      } catch (e: any) {
        showAppToast(`切换计划模式失败：${e?.message || e}`, "error");
      }
    },
    [activeThreadId, applyCollaborationMode, showAppToast, loadingThread, workThreadRestoreState]
  );

  // Quick reviews use ordinary turns; commit/custom retain the existing review RPC.
  const handleStartCodeReview = useCallback(
    async (req: ReviewRequest) => {
      if (activeRouteRef.current === "chatgpt-thread") return;
      if (reviewStartPendingRef.current) return;
      const cwd = activeWorkspace?.path;
      if (!cwd) {
        showAppToast("请先在左侧选择一个工作区目录", "error");
        return;
      }
      if (!appServerStatus.connected) {
        showAppToast("app-server 未连接，无法启动审查", "error");
        return;
      }
      const quickReview = req.kind === "branch" || req.kind === "uncommitted";
      const currentId = activeThreadIdRef.current;
      const currentCwd = currentId ? threadsRef.current.find((thread) => thread.id === currentId)?.cwd || workspaceHintsRef.current[currentId] : null;
      const inline = quickReview && req.delivery !== "detached" && currentId && currentCwd &&
        attachmentIdentityKey(currentCwd) === attachmentIdentityKey(cwd);
      if (inline && isStreaming) {
        showAppToast("请先停止当前任务，再启动代码审查", "error");
        return;
      }
      let context = reviewContextRef.current;
      let navigation = navigationRequestRef.current;
      const identity = executionIdentityRef.current;
      const isCurrent = () => identity === executionIdentityRef.current && context === reviewContextRef.current && navigation === navigationRequestRef.current;
      reviewStartPendingRef.current = true;
      setReviewBusy(true);
      try {
        if (inline && currentId) {
          const work = await readWorkThreadProvenance(currentId);
          if (!isCurrent()) return;
          if (work || workThreadContexts.current.has(currentId) || threadsRef.current.find(thread => thread.id === currentId)?.originator === "codex_work_desktop") {
            throw Error("Work 会话内的代码审查尚未接通，请使用独立审查聊天。");
          }
        }
        const configuration = getModelConfiguration();
        const execution = await resolveExecutionContext(inline ? currentId : null, cwd, [cwd]);
        if (!isCurrent()) return;
        let { approvalPolicy, approvalsReviewer, sandboxPolicy, sandbox } = execution.policy;
        let prompt = "";
        let resolvedMergeBase: string | null = null;
        if (req.kind === "branch") {
          if (gitContextCwd !== cwd) throw new Error("当前项目的分支尚未加载，请稍后重试");
          if (!req.branch?.trim()) throw new Error("请选择基准分支");
          const mergeBase = await tauriInvoke<string>("git_merge_base", { cwd, baseBranch: req.branch.trim() });
          if (!isCurrent()) return;
          if (!mergeBase) throw new Error("无法解析共同祖先");
          resolvedMergeBase = mergeBase;
          prompt = `Review the code changes against the base branch '${req.branch.trim()}'. The merge base commit for this comparison is ${mergeBase}. Run \`git diff ${mergeBase}\` to inspect the changes relative to ${req.branch.trim()}. Provide concise, actionable feedback in a normal Markdown response.`;
        } else if (req.kind === "uncommitted") {
          prompt = "Review the current code changes (staged, unstaged, and untracked files) and provide concise, actionable feedback in a normal Markdown response.";
        }
        if (quickReview) prompt = buildQuickReviewPrompt(prompt, req.instructions?.trim());
        let threadId = inline ? currentId : null;
        if (!threadId) {
          const temporaryProvider =
            typeof temporaryModelProviderRef !== "undefined" ? temporaryModelProviderRef.current : null;
          const baseReviewConfig = executionThreadConfig(execution.policy, execution.config, [cwd]);
          const tempCustomConfig =
            typeof activeTemporaryCustomProviderRef !== "undefined" && activeTemporaryCustomProviderRef.current
              ? buildTemporaryProviderThreadConfig(activeTemporaryCustomProviderRef.current)
              : null;
          const threadRes = await callAppServer<any>("thread/start", {
            cwd,
            model: configuration.model,
            ...(temporaryProvider ? { modelProvider: temporaryProvider } : {}),
            approvalPolicy,
            approvalsReviewer,
            sandbox,
            config: tempCustomConfig ? { ...baseReviewConfig, ...tempCustomConfig } : baseReviewConfig,
            ...(quickReview ? { threadSource: "code_review" } : {}),
          });
          threadId = threadRes?.threadId || threadRes?.thread?.id;
          if (!threadId) throw new Error("无法为审查创建会话");
          if (!isCurrent()) return;
          hydrateThreadModel(threadId, { ...threadRes, ...configuration });
          const actualPolicy = captureThreadExecutionPolicy(threadId, threadRes);
          if (!actualPolicy) throw new Error("服务未确认新聊天的权限，未启动审查");
          ({ approvalPolicy, approvalsReviewer, sandboxPolicy, sandbox } = actualPolicy);
          setSidebarCreatedThread({ id: threadId, cwd, projectId: threadRes?.thread?.projectId });
        }
        if (!isCurrent()) return;
        // Select and finish history loading before sending, so fast turn events
        // enter the existing visible-thread notification merger.
        const permissionsBeforeSelect = JSON.stringify(threadExecutionPoliciesRef.current.get(threadId));
        const selecting = selectThread(threadId);
        navigation = navigationRequestRef.current;
        await selecting;
        if (navigation !== navigationRequestRef.current || activeThreadIdRef.current !== threadId ||
          reviewContextRef.current.cwd !== cwd || reviewContextRef.current.route !== "thread") return;
        context = reviewContextRef.current;
        const currentPolicy = threadExecutionPoliciesRef.current.get(threadId);
        if (!currentPolicy) throw new Error("聊天权限尚未确认，未启动审查");
        if (permissionMode === "custom") ({ approvalPolicy, approvalsReviewer, sandboxPolicy } = currentPolicy);
        else if (JSON.stringify(currentPolicy) !== permissionsBeforeSelect) throw new Error("聊天权限已变化，请重新启动审查");
        if (quickReview) {
          const attempt = reviewResultsRef.current!.begin(threadId, cwd, [cwd]);
          try {
            const started = await callAppServer<any>("turn/start", {
              threadId, cwd, turnTrigger: "code_review",
              input: [{ type: "text", text: prompt, text_elements: [] }],
              approvalPolicy, approvalsReviewer, sandboxPolicy,
              summary: execution.summary,
              collaborationMode: null,
              model: configuration.model,
              effort: configuration.reasoningEffort,
              serviceTier: configuration.serviceTier,
            });
            const turnId = started?.turn?.id;
            if (typeof turnId !== "string" || !turnId) throw new Error("审查已提交，但服务未确认执行身份");
            reviewResultsRef.current!.bind(threadId, attempt, turnId);
          } catch (error) {
            reviewResultsRef.current!.startUnconfirmed(threadId, attempt, error);
            throw error;
          }
        } else {
          let target: any;
          if (req.kind === "commit") {
            const commit = gitCommits.find((c) => c.hash === req.sha);
            target = {
              type: "commit",
              sha: req.sha,
              title: commit?.subject ?? null,
            };
          } else if (req.kind === "custom") {
            target = {
              type: "custom",
              instructions: req.instructions || "请审查当前工作区的改动",
            };
          }
          const reviewRes = await callAppServer<any>("review/start", {
            threadId,
            delivery: "inline",
            target,
          });
          const reviewThreadId = reviewRes?.reviewThreadId || threadId;
          if (!isCurrent()) return;
          if (reviewThreadId !== threadId) {
            const selectingReview = selectThread(reviewThreadId);
            navigation = navigationRequestRef.current;
            await selectingReview;
            if (navigation !== navigationRequestRef.current || activeThreadIdRef.current !== reviewThreadId) return;
            context = reviewContextRef.current;
          }
        }
        if (!isCurrent()) return;
        if (quickReview) {
          setReviewDiffTarget({ threadId, accountIdentity: identity, cwd, baseBranch: req.kind === "branch" ? req.branch!.trim() : null, mergeBase: resolvedMergeBase });
          setInitialWorkbenchTab("changes");
          setShowRightDrawer(true);
        }
        await refreshThreads();
        if (!isCurrent()) return;
        const label =
          req.kind === "uncommitted"
            ? "未提交改动"
            : req.kind === "branch"
            ? `对比分支 ${req.branch}`
            : req.kind === "commit"
            ? `提交 ${req.sha?.slice(0, 8)}`
            : "自定义指令";
        setReviewLastResult(`已启动审查：${label}`);
        showAppToast(`✓ 代码审查已启动（${label}）`, "success");
      } catch (e: any) {
        if (isCurrent()) showAppToast(`启动代码审查失败：${e?.message || e}`, "error");
      } finally {
        reviewStartPendingRef.current = false;
        setReviewBusy(false);
      }
    },
    [
      activeWorkspace?.path,
      appServerStatus.connected,
      getModelConfiguration,
      hydrateThreadModel,
      resolveExecutionContext,
      captureThreadExecutionPolicy,
      selectedModelName,
      gitCommits,
      gitContextCwd,
      isStreaming,
      permissionMode,
      sessionAllowNetwork,
      fastMode,
      models,
      refreshThreads,
      selectThread,
      showAppToast,
    ]
  );

  const handleSendChatgptText = useCallback(async (overrideText?: string) => {
    const home = activeRouteRef.current === "home";
    const conversation = chatConversation.conversation;
    const targetLocation = parseChatgptConversationLocation(window.location.href);
    if (!home && (!conversation || targetLocation && targetLocation.id !== conversation.clientId && targetLocation.id !== conversation.serverId)) return;
    const prompt = overrideText ?? (home ? promptInput : conversation ? chatDrafts[conversation.clientId] ?? "" : "");
    if (!prompt.trim() || chatPreparing.current || conversation?.pending && !home) return;
    if (attachedFiles.length || appshots.length) { showAppToast("ChatGPT 附件上传尚未接通，输入已保留。", "error"); return; }
    const target = home ? workHomeSession?.target : null;
    const identity = home ? target?.identity : chatEntry?.identity;
    const selection = home ? workHomeModels.selection : conversation?.model;
    const owner = modelAccountIdentity, host = workHostIdentity;
    if (!identity || !selection || home && (workHomeModels.loading || workHomeModels.pending || workHomeModels.isWorkModel !== false)) return;
    const origin = { owner, prompt, navigation: navigationRequestRef.current,
      location: window.location.pathname + window.location.search, homeRevision: home ? homePromptRevisionRef.current : null,
      draftRevision: home || !conversation ? null : chatDraftRevisions.current.get(conversation.clientId) ?? 0,
      projectId: home ? target?.selectedChatGptProjectId ?? null : conversation?.projectId ?? null };
    const ticket = ++chatPreparationTicket.current;
    chatPreparing.current = true; setChatPreparingState(true);
    const preparation = new AbortController();
    try {
      let catalog: WorkModelCatalog, plan = chatEntry?.plan ?? null;
      if (home && target) {
        const ready = await readWorkHomeModelPreparation(target, { appServerVersion: appServerStatus.appServerVersion }, preparation.signal);
        if (ready.status !== "ready" || ready.isWorkModel || ready.selection.slug !== selection.slug
          || ready.selection.thinkingEffort !== selection.thinkingEffort || (ready.selection.versionId ?? null) !== (selection.versionId ?? null)) throw Error("ChatGPT 模型输入已变化，请重新选择。");
        catalog = ready.catalog; plan = target.orchestration.accountInfo.plan;
      } else catalog = await readWorkModelCatalog(identity, preparation.signal);
      if (owner !== committedWorkOwner.current || host !== committedWorkHost.current) throw Error("ChatGPT 账号或宿主已变化。");
      const chosen = selectWorkHomeModel(catalog, { homeSelection: null, lastSelection: null, temporarySelection: selection, plan });
      if (!chosen.hasExplicitSelection || chosen.isWorkModel) throw Error("此模型当前不适用于 ChatGPT 聊天。");
      setChatEntry({ identity, owner, catalog, plan, target: home ? target ?? null : chatEntry?.target ?? null,
        homeKey: home ? workHomeSession?.key ?? "" : chatEntry?.homeKey ?? "" });
      chatStart.current = origin;
      const sending = chatConversation.send({ clientId: home ? null : conversation!.clientId, prompt, selection, projectId: home ? target?.selectedChatGptProjectId ?? null : conversation?.projectId,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, timezoneOffsetMinutes: new Date().getTimezoneOffset() });
      if (ticket === chatPreparationTicket.current) { chatPreparing.current = false; setChatPreparingState(false); }
      await sending;
    } catch (error) { showAppToast(`ChatGPT 请求未完成：${serviceErrorMessage(error)}`, "error"); }
    finally { if (ticket === chatPreparationTicket.current) { chatPreparing.current = false; setChatPreparingState(false); } }
  }, [chatConversation, promptInput, chatDrafts, attachedFiles, appshots, workHomeSession, workHomeModels, chatEntry,
    modelAccountIdentity, workHostIdentity, appServerStatus.appServerVersion, showAppToast]);

  // Send or Steer Message
  const handleSendMessage = useCallback(async (overrideText?: string, options?: { skipInlineSlash?: boolean }) => {
    if (activeRouteRef.current === "chatgpt-thread") { await handleSendChatgptText(overrideText); return; }
    if (activeRouteRef.current === "cloud-draft" || activeRouteRef.current === "cloud-new-chat") return;
    if (activeRouteRef.current === "home" && homeCloud.active) return;
    if (workHomeModelCommitting.current || activeThreadIdRef.current && workModelCommitting.current.has(activeThreadIdRef.current)) {
      showAppToast("正在应用模型选择，输入已保留。", "error"); return;
    }
    if (activeRouteRef.current === "home" && workHomeSession && workHomePickerRef.current?.isWorkModel === false) {
      await handleSendChatgptText(overrideText); return;
    }
    if (activeThreadIdRef.current && (loadingThread || workThreadRestoreState?.threadId === activeThreadIdRef.current)) {
      showAppToast("会话配置尚未恢复，输入已保留，请重新读取。", "error");
      return;
    }
    if (activeSubagentReadonly) {
      showAppToast("只读子智能体由父代理自动托管，无法直接发送消息。", "info");
      return;
    }
    if (activeSubagentIsClosed) {
      showAppToast(CLOSED_SUBAGENT_ERROR_MESSAGE, "error");
      return;
    }
    const rawText = (typeof overrideText === "string" ? overrideText : promptInput).trim();
    const activePastedChips =
      typeof overrideText === "string"
        ? []
        : typeof composerPastedTextsRef !== "undefined"
          ? composerPastedTextsRef.current
          : [];
    const activeSelectedTexts =
      typeof overrideText === "string"
        ? []
        : typeof mainSelectedTextAttachmentsRef !== "undefined"
          ? mainSelectedTextAttachmentsRef.current
          : [];
    const activeCommentAttachments =
      typeof overrideText === "string"
        ? []
        : typeof composerCommentAttachmentsRef !== "undefined"
          ? composerCommentAttachmentsRef.current
          : [];
    const sendAppshotGeneration = appshotCaptureGenerations.current[appshotScope] ?? 0;
    if (
      !rawText &&
      attachedFiles.length === 0 &&
      appshots.length === 0 &&
      activePastedChips.length === 0 &&
      activeSelectedTexts.length === 0 &&
      activeCommentAttachments.length === 0
    ) return;
    if (workSendPreparing.current) return;
    let preparedWork: Extract<WorkLocalMessagePreparation, { status: "ready" }> | null = null;
    let existingWork: WorkThreadContext | null = null;
    let workProject: SidebarLocalProject | null = null;
    let workCwd: string | undefined;
    const originRequest = threadRequestRef.current, originNavigation = navigationRequestRef.current;
    const originOwner = committedWorkOwner.current, originThread = activeThreadIdRef.current;
    const draftPolicyTicket = committedWorkDraftPolicy.current;
    const workPermissionTicket = workPermissionRevision.current;
    const homeModelTicket = workHomeModelRevision.current, threadModelTicket = workModelRequest.current;
    const preparationCurrent = () => !preparationController.signal.aborted && originRequest === threadRequestRef.current && originNavigation === navigationRequestRef.current
      && originOwner === committedWorkOwner.current && originThread === activeThreadIdRef.current && draftPolicyTicket === committedWorkDraftPolicy.current;
    const modelSelectionCurrent = () => homeModelTicket === workHomeModelRevision.current && threadModelTicket === workModelRequest.current
      && !workHomeModelCommitting.current && (!originThread || !workModelCommitting.current.has(originThread));
    const preparationController = new AbortController();
    workSendPreparing.current = preparationController;
    try {
      if (activeRouteRef.current === "home" && workHomeSession) {
        const original = workHomeSession.target;
        if (!original) throw Error("Work 主页尚未就绪。");
        const target = await readWorkCaptureTarget({ identity: original.identity }, preparationController.signal);
        if (!preparationCurrent()) return;
        if (target.status !== "ready" || target.location !== "local") throw Error("当前 Work 项目没有就绪的本地运行位置。");
        if (target.preferences.mode.status !== "value" || target.preferences.mode.value !== "work") throw Error("Work 模式已变化，请重新打开聊天。");
        if (JSON.stringify(target.selectedWorkProject) !== JSON.stringify(original.selectedWorkProject)) throw Error("Work 项目已变化，请重新打开该项目。");
        const selected = target.selectedWorkProject;
        if (!selected || selected.type !== "local" || selected.projectId.startsWith("g-p-")) throw Error("此 Work 项目的本地工作目录尚未准备好，输入已保留。");
        workProject = sidebarProjectMembership.localProjects?.find(project => project.id === selected.projectId) ?? null;
        if (!workProject?.serverProjectId || !workProject.rootPaths.length) throw Error("尚未确认 Work 本地项目，输入已保留。");
        const selectedRoot = activeWorkspace?.path && workProject.rootPaths.find(root => fileDedupeKey(root) === fileDedupeKey(activeWorkspace.path));
        workCwd = selectedRoot || (workProject.rootPaths.length === 1 ? workProject.rootPaths[0] : undefined);
        if (!workCwd) throw Error("请选择此 Work 项目的工作目录，输入已保留。");
        const prepared = await readWorkLocalMessagePreparation(target, { appServerVersion: appServerStatus.appServerVersion }, workCustomInstructions, preparationController.signal);
        if (!preparationCurrent()) return;
        if (prepared.status !== "ready") throw Error("Work 所需的模型或设置暂时不可用，输入已保留。");
        preparedWork = prepared;
      } else if (originThread) {
        const provenance = await readWorkThreadProvenance(originThread);
        if (!preparationCurrent()) return;
        if (provenance || threadsRef.current.find(thread => thread.id === originThread)?.originator === "codex_work_desktop"
          || workThreadContexts.current.has(originThread)) {
          const identity = await serviceIdentity(preparationController.signal);
          if (!preparationCurrent()) return;
          if (provenance) assertWorkThreadOwner(provenance, identity, workHostIdentity);
          let context = workThreadContexts.current.get(originThread);
          if (!context || !workThreadContextMatches(context, { identity, hostIdentity: workHostIdentity }, originThread)) throw Error("Work 会话的执行配置尚未恢复，输入已保留。");
          await persistWorkThreadProvenance(originThread, identity, workHostIdentity, provenance?.serviceName ?? context.serviceName);
          if (!preparationCurrent()) return;
          if (context.model === null || context.cwd === null || context.projectId === undefined) throw Error("Work 会话的执行配置尚未恢复，输入已保留。");
          if (!context.collaborationMode) {
            const mode = { mode: planMode ? "plan" : "default", settings: { model: context.model,
              reasoning_effort: context.reasoningEffort ?? null, developer_instructions: null } };
            await callAppServer("thread/settings/update", { threadId: originThread, collaborationMode: mode });
            if (!preparationCurrent()) return;
            if (workPermissionTicket !== workPermissionRevision.current || workThreadContexts.current.get(originThread) !== context) throw Error("Work 会话配置已变化，输入已保留。");
            context = { ...context, collaborationMode: mode };
            workThreadContexts.current.set(originThread, context);
          }
          existingWork = context;
        }
      }
    } catch (error) {
      if (preparationCurrent()) showAppToast(`无法发送：${String(error)}`, "error");
      return;
    } finally { if (workSendPreparing.current === preparationController) workSendPreparing.current = null; }
    if (!preparationCurrent() || !modelSelectionCurrent()) return;
    if (sendStartPendingRef.current.has(threadRequestRef.current)) return;
    const projectless = !preparedWork && !activeThreadIdRef.current && pendingProjectlessRef.current;
    const pendingProject = preparedWork ? workProject : activeThreadIdRef.current || projectless ? null : resolveNewThreadProject(
      pendingNewThreadProjectRef.current, sidebarProjectMembership, activeWorkspace?.path,
    );
    if (pendingProject && (!pendingProject.serverProjectId || pendingProject.rootPaths.length === 0)) {
      showAppToast("暂时无法在此项目中新建聊天，请重试。", "error");
      return;
    }

    // Official inline slash submit interception (`/rename`, `/goal`/`/goooal`, `/side`, `/prompts:<id>`, `/compact`)
    let effectiveRawText = rawText;
    const inlineSlash = options?.skipInlineSlash ? null : parseInlineSlashSubmit(rawText, customPrompts);
    if (inlineSlash) {
      if (inlineSlash.kind === "rename") {
        if (!activeThreadId) {
          showAppToast("请先打开一个会话再重命名", "info");
          return;
        }
        if (inlineSlash.title) {
          const prevDraft = rawText;
          setPromptInput("");
          try {
            await callAppServer("thread/name/set", {
              threadId: activeThreadId,
              name: inlineSlash.title,
            });
            setThreads((prev) =>
              prev.map((t) =>
                t.id === activeThreadId ? { ...t, name: inlineSlash.title } : t
              )
            );
            showAppToast(`✓ 已重命名为“${inlineSlash.title}”`, "success");
          } catch (e: any) {
            setPromptInput((cur) => (cur === "" ? prevDraft : cur));
            showAppToast(`无法保存更改：${e?.message || e}`, "error");
          }
          return;
        }
        setPromptInput("");
        const currentThread = threadsRef.current.find((t) => t.id === activeThreadId);
        if (currentThread) {
          setThreadTitleInput(currentThread.name || currentThread.preview || "本地聊天");
          setEditingThreadTitle(true);
        }
        return;
      }
      if (inlineSlash.kind === "goal") {
        if (preparedWork || existingWork) {
          showAppToast("Work 目标执行尚未就绪，输入已保留。", "error");
          return;
        }
        if (planModeRef.current) {
          await handleTogglePlanMode();
        }
        setPromptInput("");
        if (inlineSlash.objective && handleSaveGoalRef.current) {
          await handleSaveGoalRef.current(inlineSlash.objective);
        } else {
          setShowGoalModal(true);
        }
        return;
      }
      if (inlineSlash.kind === "side") {
        if (sideChatUnavailableReasonRef.current) {
          showAppToast(sideChatUnavailableReasonRef.current, "info");
          return;
        }
        const prevPrompt = promptInput;
        const prevFiles = attachedFiles;
        const prevPasted = activePastedChips;
        const prevSelections = activeSelectedTexts;
        const prevComments = activeCommentAttachments;
        const sidePromptText = inlineSlash.prompt?.trim() ?? "";
        const sideAppshotContexts = appshots.map((item) => item.context);
        const sideHasAttachments =
          prevFiles.length > 0 ||
          prevPasted.length > 0 ||
          prevSelections.length > 0 ||
          prevComments.length > 0 ||
          sideAppshotContexts.length > 0;
        const sideInputs =
          sidePromptText || sideHasAttachments
            ? buildComposerTurnInput({
                text: buildAppshotPrompt(sidePromptText, sideAppshotContexts),
                attachedFiles: prevFiles,
                pastedTextChips: prevPasted,
                diffCommentAttachments: prevComments,
                selectedTextAttachments: prevSelections,
                trackedMentions: typeof trackedMentionsRef !== "undefined" ? trackedMentionsRef.current : [],
                workspaceFileHits: typeof workspaceFileHits !== "undefined" ? workspaceFileHits : [],
                workspaceFiles: typeof workspaceFiles !== "undefined" ? workspaceFiles : [],
                workspaceRoot: activeWorkspace?.path ?? null,
                skills: typeof skills !== "undefined" ? skills : [],
                extraInputs: appshotImageInputs(sideAppshotContexts) as any[],
              })
            : undefined;
        setPromptInput("");
        if (sideHasAttachments) {
          setAttachedFiles([]);
          if (typeof clearScopedPastedTexts === "function") clearScopedPastedTexts();
          if (typeof handleClearMainSelectedTexts === "function") handleClearMainSelectedTexts();
          if (typeof handleClearCommentAttachments === "function") handleClearCommentAttachments();
          if (typeof trackedMentionsRef !== "undefined") trackedMentionsRef.current = [];
        }
        const opened = await handleOpenSideChat(sidePromptText || undefined, {
          autoSubmit: Boolean(sidePromptText || (sideInputs && sideInputs.length > 0)),
          submittedInputs: sideInputs,
          allowRollback: true,
        });
        if (!opened) {
          setPromptInput((cur) => (cur === "" ? prevPrompt : cur));
          if (prevFiles.length > 0) setAttachedFiles((cur) => (cur.length === 0 ? prevFiles : cur));
          if (prevPasted.length > 0) {
            setPastedTextsByScope((prev) =>
              (prev[promptDraftKey]?.length ?? 0) === 0 ? { ...prev, [promptDraftKey]: prevPasted } : prev
            );
          }
          if (prevSelections.length > 0) {
            setSelectedTextsByScope((prev) =>
              (prev[promptDraftKey]?.length ?? 0) === 0 ? { ...prev, [promptDraftKey]: prevSelections } : prev
            );
          }
          if (prevComments.length > 0 && typeof setCommentAttachmentsByDraft === "function") {
            setCommentAttachmentsByDraft((prev) =>
              (prev[promptDraftKey]?.length ?? 0) === 0 ? { ...prev, [promptDraftKey]: prevComments } : prev
            );
          }
        }
        return;
      }
      if (inlineSlash.kind === "compact") {
        if (!activeThreadId) {
          showAppToast("请先打开一个会话再压缩上下文", "info");
          return;
        }
        if (isStreaming) {
          showAppToast("聊天期间无法使用 Compact", "error");
          return;
        }
        setPromptInput("");
        await handleCompactThread();
        return;
      }
      if (inlineSlash.kind === "custom-prompt") {
        effectiveRawText = inlineSlash.expandedText;
      }
    }

    const appshotContexts = appshots.map(item => item.context);
    const inputText = buildAppshotPrompt(effectiveRawText, appshotContexts);
    const appshotExtras = appshotImageInputs(appshotContexts) as any[];
    const nativeInputs: any[] = typeof buildComposerTurnInput === "function"
      ? buildComposerTurnInput({
          text: inputText,
          attachedFiles,
          pastedTextChips: activePastedChips,
          diffCommentAttachments: activeCommentAttachments,
          selectedTextAttachments: activeSelectedTexts,
          trackedMentions: typeof trackedMentionsRef !== "undefined" ? trackedMentionsRef.current : [],
          workspaceFileHits: typeof workspaceFileHits !== "undefined" ? workspaceFileHits : [],
          workspaceFiles: typeof workspaceFiles !== "undefined" ? workspaceFiles : [],
          workspaceRoot: activeWorkspace?.path ?? null,
          skills: typeof skills !== "undefined" ? skills : [],
          extraInputs: appshotExtras,
        })
      : (() => {
          const fallback: any[] = inputText ? [{ type: "text", text: inputText }] : [];
          for (const file of attachedFiles) {
            if (file.imageDataUrl) {
              fallback.push({ type: "image", url: file.imageDataUrl });
            } else if (file.kind === "image" || /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(file.name)) {
              fallback.push({ type: "localImage", path: file.path });
            } else {
              fallback.push({ type: "mention", name: file.name, path: file.path });
            }
          }
          fallback.push(...appshotExtras);
          return fallback;
        })();

    if (!preparedWork) setActiveRoute("thread");

    // If currently streaming and we have an activeThreadId, use turn/steer
    if (isStreaming && activeThreadId) {
      const threadId = activeThreadId;
      const turnId = activeTurnIdRef.current;
      const request = threadRequestRef.current;
      const identity = executionIdentityRef.current;
      const isCurrent = () => identity === executionIdentityRef.current && isCurrentThreadRequest(request, threadRequestRef.current, threadId, activeThreadIdRef.current);
      if (!turnId) {
        showAppToast("当前没有可引导的轮次，输入已保留", "info");
        return;
      }
      if (steerSendPendingRef.current.has(threadId)) return;
      steerSendPendingRef.current.add(threadId);
      try {
        const { errors } = await persistThreadAttachments(threadId, attachedFiles);
        if (errors.length > 0) throw new Error(errors[0].message);
        if (!isCurrent()) return;
        if (activeTurnIdRef.current !== turnId) {
          showAppToast("当前轮次已变化，输入已保留", "info");
          return;
        }
        const response = await callAppServer<{ turnId: string }>("turn/steer", {
          threadId,
          expectedTurnId: turnId,
          clientUserMessageId: crypto.randomUUID(),
          input: nativeInputs,
        });
        if (!isCurrent()) return;
        if (response?.turnId !== turnId) {
          showAppToast("引导结果未确认，未自动重发，输入已保留", "error");
          return;
        }
        if (!overrideText) {
          setPromptInput(current => current === promptInput ? "" : current);
          setAttachedFiles(current => current === attachedFiles ? [] : current);
          if (typeof clearScopedPastedTexts === "function") clearScopedPastedTexts();
          if (typeof handleClearMainSelectedTexts === "function") handleClearMainSelectedTexts();
          if (typeof handleClearCommentAttachments === "function") handleClearCommentAttachments();
          if (typeof trackedMentionsRef !== "undefined") trackedMentionsRef.current = [];
          clearSentAppshots(appshotScope, appshots, sendAppshotGeneration);
        }
        return true;
      } catch (error) {
        if (isCurrent()) showAppToast(`引导结果未确认，未自动重发，输入已保留：${String(error)}`, "error");
        return;
      } finally {
        steerSendPendingRef.current.delete(threadId);
      }
    }

    let configuration;
    try { configuration = preparedWork ? { model: preparedWork.model, reasoningEffort: preparedWork.reasoningEffort, serviceTier: null }
      : existingWork ? { model: existingWork.model!, reasoningEffort: existingWork.reasoningEffort ?? null, serviceTier: null } : getModelConfiguration(); }
    catch (error) { showAppToast(`无法发送：${String(error)}`, "error"); return; }
    const sendRequest = threadRequestRef.current;
    const sendIdentity = executionIdentityRef.current;
    const sendNavigation = navigationRequestRef.current;
    const workOperation = preparedWork !== null || existingWork !== null;
    if (workOperation) workActiveSend.current = preparationController;
    let turnWasDispatched = false;
    sendStartPendingRef.current.add(sendRequest);
    const tempTurnId = `pending-${Date.now()}`;
    pendingTurnIdRef.current = tempTurnId;
    const userTurn: TurnData = {
      id: tempTurnId,
      status: "running",
      startedAt: Date.now(),
      items: [{ id: `u-${Date.now()}`, type: "userMessage", text: inputText, content: nativeInputs }],
    };
    setTurns((prev) => [...prev, userTurn]);
    setIsStreaming(true);
    setActiveTurnId(tempTurnId);

    try {
      if (workOperation) preparationController.signal.throwIfAborted();
      let currentThreadId = activeThreadIdRef.current;
      let targetCwd = preparedWork ? workCwd! : existingWork ? existingWork.cwd! : currentThreadId || projectless ? "" : pendingProject?.rootPaths[0] || activeWorkspace?.path || "";
      if (!currentThreadId && useWorktree && targetCwd) {
        const wt = await createWorktree({
          sourceCwd: targetCwd,
          startingMode: "HEAD",
          branchName: null,
          ownerThreadId: activeThreadId,
        }, workOperation ? preparationController.signal : undefined);
        if (!wt?.path) throw new Error("Worktree 创建未返回目录，输入已保留");
        targetCwd = wt.path;
      }
      const projectStartParams = currentThreadId ? {} : projectless ? { projectId: null, runtimeWorkspaceRoots: undefined } : threadStartProjectParams(pendingProject, targetCwd || undefined);
      const turnWorkspaceRoots = projectStartParams.runtimeWorkspaceRoots;

      if (sendRequest !== threadRequestRef.current || sendIdentity !== executionIdentityRef.current || sendNavigation !== navigationRequestRef.current) return;
      const threadCwd = currentThreadId ? threadsRef.current.find(thread => thread.id === currentThreadId)?.cwd || workspaceHintsRef.current[currentThreadId] : undefined;
      const execution = await resolveExecutionContext(currentThreadId, targetCwd || threadCwd, turnWorkspaceRoots ?? (threadCwd ? [threadCwd] : targetCwd ? [targetCwd] : []),
        workOperation ? preparationController.signal : undefined);
      if (workOperation) preparationController.signal.throwIfAborted();
      if (workOperation && !modelSelectionCurrent()) throw Error("发送期间模型选择已变化，输入已保留。");
      if (sendRequest !== threadRequestRef.current || sendIdentity !== executionIdentityRef.current || sendNavigation !== navigationRequestRef.current) return;
      if (existingWork && currentThreadId) {
        const restored = workThreadContexts.current.get(currentThreadId);
        if (!restored?.model || !restored.collaborationMode || !workThreadContextMatches(restored, existingWork.scope, currentThreadId)) throw Error("Work 会话配置恢复未确认，输入已保留。");
        existingWork = restored;
        configuration = { model: restored.model, reasoningEffort: restored.reasoningEffort ?? null, serviceTier: null };
      }
      let { approvalPolicy, approvalsReviewer, sandboxPolicy, sandbox: sandboxMode } = execution.policy;
      const createdNewThread = !currentThreadId;

      if (!currentThreadId) {
        if (preparedWork && draftPolicyTicket !== committedWorkDraftPolicy.current) throw Error("发送前权限或项目已变化，输入已保留，请重新发送。");
        const temporaryProvider =
          typeof temporaryModelProviderRef !== "undefined" ? temporaryModelProviderRef.current : null;
        const baseStartConfig = executionThreadConfig(execution.policy, execution.config, turnWorkspaceRoots ?? (targetCwd ? [targetCwd] : []));
        const tempCustomConfig =
          typeof activeTemporaryCustomProviderRef !== "undefined" && activeTemporaryCustomProviderRef.current
            ? buildTemporaryProviderThreadConfig(activeTemporaryCustomProviderRef.current)
            : null;
        const startParams = {
          cwd: targetCwd || undefined,
          codexNativeScheduleTool: true,
          ...projectStartParams,
          model: configuration.model,
          ...(temporaryProvider ? { modelProvider: temporaryProvider } : {}),
          approvalPolicy,
          approvalsReviewer,
          sandbox: sandboxMode,
          config: tempCustomConfig ? { ...baseStartConfig, ...tempCustomConfig } : baseStartConfig,
        };
        const workRequest = preparedWork ? buildWorkLocalThreadRequest({ baseParams: startParams,
          hostConfig: execution.config ?? {}, selection: configuration, preparation: preparedWork.execution,
          appServerVersion: appServerStatus.appServerVersion, preparedDeveloperInstructions: preparedWork.developerInstructions }) : null;
        if (workRequest && (!workRequest.request || workRequest.missingInputs.length)) throw Error("Work 请求尚未准备好，输入已保留。");
        const startRes = await callAppServer<any>("thread/start", workRequest?.request ?? startParams);
        const createdThreadId =
          startRes?.threadId ||
          startRes?.thread?.id ||
          startRes?.conversationId;
        if (typeof createdThreadId !== "string" || !createdThreadId) throw new Error("thread/start 未返回会话 ID");
        currentThreadId = createdThreadId;
        const creationCurrent = () => sendRequest === threadRequestRef.current && sendIdentity === executionIdentityRef.current && sendNavigation === navigationRequestRef.current;
        const bindCreatedThread = () => {
          pendingNewThreadProjectRef.current = null;
          pendingProjectlessRef.current = false;
          setSidebarCreatedThread({ id: createdThreadId, cwd: targetCwd || undefined, projectId: projectless ? null : startRes?.thread?.projectId });
          if (projectless) {
            void tauriInvoke<SidebarProjectMembership>("thread_mark_projectless", { threadId: createdThreadId })
              .then(membership => { if (membership) setSidebarProjectMembership(membership); })
              .catch(() => {});
          }
          moveHomeAttachmentsToThread(createdThreadId);
          moveHomeAppshotsToThread(createdThreadId);
          moveHomePromptToThread(createdThreadId);
          activeThreadIdRef.current = createdThreadId;
          attachmentScopeRef.current = `thread:${createdThreadId}`;
          setActiveThreadId(createdThreadId);
          if (preparedWork && activeRouteRef.current === "home") {
            activeRouteRef.current = "thread";
            commitActiveRoute("thread");
          }
          if (targetCwd) setWorkspaceHints(previous => ({ ...previous, [createdThreadId]: targetCwd }));
          refreshThreads();
        };
        let actualPolicy: ExecutionPolicy | undefined;
        if (preparedWork) {
          const receipt = captureWorkThreadContext({ identity: preparedWork.identity, hostIdentity: workHostIdentity }, startRes,
            { serviceName: preparedWork.serviceName ?? null });
          if (creationCurrent()) {
            if (receipt.context) workThreadContexts.current.set(createdThreadId, { ...receipt.context,
              guardianApprovalEnabledByStatsig: preparedWork.execution.defaultEnableFeatures.guardian_approval === true });
            // The ID is already real. Bind its draft before fallible local
            // persistence/remaining setup so a retry cannot create it twice.
            bindCreatedThread();
            actualPolicy = captureThreadExecutionPolicy(createdThreadId, startRes);
          }
          // Persist an acknowledged side effect even if its original view left;
          // the record remains bound to the submitting account and local host.
          await persistWorkThreadProvenance(createdThreadId, preparedWork.identity, workHostIdentity, preparedWork.serviceName ?? null);
          if (sendRequest !== threadRequestRef.current || sendIdentity !== executionIdentityRef.current || sendNavigation !== navigationRequestRef.current) return;
          if (!receipt.context || receipt.missingInputs.length) throw Error("Work 会话已创建，执行配置尚未确认，输入已保留。");
          configuration = { model: receipt.context.model!, reasoningEffort: receipt.context.reasoningEffort ?? null, serviceTier: null };
        }
        if (sendRequest !== threadRequestRef.current || sendIdentity !== executionIdentityRef.current || sendNavigation !== navigationRequestRef.current) return;
        actualPolicy ??= captureThreadExecutionPolicy(createdThreadId, startRes);
        if (!actualPolicy) throw new Error("服务未确认新聊天的权限，输入已保留");
        ({ approvalPolicy, approvalsReviewer, sandboxPolicy } = actualPolicy);
        hydrateThreadModel(createdThreadId, { ...startRes, ...configuration });
        if (!preparedWork) bindCreatedThread();
      }

      const permissionRevision = threadExecutionRevisionsRef.current.get(currentThreadId!) ?? 0;
      if (workOperation) preparationController.signal.throwIfAborted();
      if (preparedWork && workPermissionTicket !== workPermissionRevision.current) throw Error("发送前权限或执行方式已变化，请重新确认后发送，输入已保留。");
      const observedPermissions = JSON.stringify(threadExecutionPoliciesRef.current.get(currentThreadId!));
      // 计划模式：走真实 thread/settings/update（新会话也在首个 turn 前应用）
      if (preparedWork && currentThreadId) {
        const context = workThreadContexts.current.get(currentThreadId)!;
        const collaborationMode = { mode: planMode ? "plan" : "default", settings: {
          model: context.model!, reasoning_effort: context.reasoningEffort ?? null, developer_instructions: null,
        } };
        await callAppServer("thread/settings/update", { threadId: currentThreadId, collaborationMode });
        if (sendRequest !== threadRequestRef.current || sendIdentity !== executionIdentityRef.current || sendNavigation !== navigationRequestRef.current) return;
        if (workPermissionTicket !== workPermissionRevision.current || workThreadContexts.current.get(currentThreadId) !== context) throw Error("发送前权限或执行方式已变化，请重新确认后发送，输入已保留。");
        workThreadContexts.current.set(currentThreadId, { ...context, collaborationMode });
      } else if (planMode && currentThreadId && !existingWork) {
        await applyCollaborationMode(currentThreadId, true, configuration);
      }

      if (sendRequest !== threadRequestRef.current || sendIdentity !== executionIdentityRef.current || sendNavigation !== navigationRequestRef.current) return;
      if (permissionRevision !== (threadExecutionRevisionsRef.current.get(currentThreadId!) ?? 0) &&
        JSON.stringify(threadExecutionPoliciesRef.current.get(currentThreadId!)) !== observedPermissions) throw new Error("聊天权限已变化，输入已保留，请重新发送");
      if (attachedFiles.length > 0) {
        pendingAttachmentSaveRef.current = {
          threadId: currentThreadId!,
          clearComposer: !overrideText,
          prompt: promptInput,
          files: attachedFiles,
        };
      }
      const collaborationMode = typeof buildCollaborationModePayload === "function"
        ? buildCollaborationModePayload({
            planMode,
            model: configuration.model,
            reasoningEffort: configuration.reasoningEffort,
          })
        : {
            mode: planMode ? "plan" : "default",
            settings: {
              model: configuration.model ?? null,
              reasoning_effort: configuration.reasoningEffort ?? null,
              developer_instructions: null,
            },
          };
      const turnParams = {
        threadId: currentThreadId,
        cwd: targetCwd || undefined,
        runtimeWorkspaceRoots: turnWorkspaceRoots,
        input: nativeInputs,
        model: configuration.model,
        effort: configuration.reasoningEffort,
        summary: execution.summary,
        approvalPolicy,
        approvalsReviewer,
        sandboxPolicy,
        serviceTier: configuration.serviceTier,
        collaborationMode,
      };
      if (existingWork && draftPolicyTicket !== committedWorkDraftPolicy.current) throw Error("发送前权限或项目已变化，输入已保留，请重新发送。");
      const workFollowUp = existingWork ? projectWorkThreadFollowUp({ scope: existingWork.scope, context: existingWork,
        threadId: currentThreadId!, baseParams: turnParams }) : null;
      if (workFollowUp && (!workFollowUp.request || workFollowUp.missingInputs.length)) throw Error("Work 会话配置尚未就绪，输入已保留。");
      const workTurn = preparedWork ? buildWorkLocalTurnRequest({ baseParams: turnParams, threadId: currentThreadId!,
        createdThreadModel: workThreadContexts.current.get(currentThreadId!)!.model!,
        collaborationMode: workThreadContexts.current.get(currentThreadId!)!.collaborationMode }) : null;
      const sendTurn = () => callAppServer<any>("turn/start", workFollowUp?.request ?? workTurn ?? turnParams);
      if (workOperation) preparationController.signal.throwIfAborted();
      if (workOperation && !modelSelectionCurrent()) throw Error("发送前模型选择已变化，输入已保留。");
      turnWasDispatched = true;
      const turnRes = preparedWork || existingWork ? await sendTurn() : await trackModelTurn(currentThreadId!, configuration, sendTurn);
      const startedTurnId =
        turnRes?.turn?.id || turnRes?.turnId || turnRes?.id || null;
      if (sendRequest !== threadRequestRef.current || sendIdentity !== executionIdentityRef.current) return;
      // Host/account cleanup retires the controller; a late ACK must not write
      // an interrupt through the replacement connection.
      if (workOperation && (originOwner !== committedWorkOwner.current || workActiveSend.current !== preparationController)) return;
      if (workOperation && preparationController.signal.aborted && startedTurnId) {
        try { await callAppServer("turn/interrupt", { threadId: currentThreadId, turnId: String(startedTurnId) }); }
        catch (error) { if (sendRequest === threadRequestRef.current && sendIdentity === executionIdentityRef.current) showAppToast(`停止请求未确认：${String(error)}`, "error"); }
      }
      if (sendRequest !== threadRequestRef.current || sendIdentity !== executionIdentityRef.current) return;
      if (workOperation && (originOwner !== committedWorkOwner.current || workActiveSend.current !== preparationController)) return;
      if (startedTurnId) {
        if (createdNewThread && typeof refreshThreads === "function") {
          void refreshThreads();
        }
        if (!overrideText) clearSentAppshots(`${sendIdentity}:thread:${currentThreadId}`, appshots, sendAppshotGeneration, appshotScope);
        const turnIdStr = String(startedTurnId);
        setActiveTurnId(turnIdStr);
        setTurns((prev) => {
          if (prev.some((t) => t.id === turnIdStr)) {
            return prev.filter((t) => t.id !== tempTurnId);
          }
          const pendingIdx = prev.findIndex((t) => t.id === tempTurnId);
          if (pendingIdx >= 0) {
            const updated = [...prev];
            updated[pendingIdx] = {
              ...updated[pendingIdx],
              id: turnIdStr,
              status: "running",
            };
            return updated;
          }
          return prev;
        });
        pendingTurnIdRef.current = null;
        if (!overrideText && attachedFiles.length === 0) {
          setThreadPrompt(currentThreadId, value => value === promptInput ? "" : value);
        }
        if (!overrideText) {
          if (typeof clearScopedPastedTexts === "function") clearScopedPastedTexts();
          if (typeof handleClearMainSelectedTexts === "function") handleClearMainSelectedTexts();
          if (typeof handleClearCommentAttachments === "function") handleClearCommentAttachments();
          if (typeof trackedMentionsRef !== "undefined") trackedMentionsRef.current = [];
        }
      } else {
        pendingAttachmentSaveRef.current = null;
      }
      return Boolean(startedTurnId);
    } catch (err: any) {
      console.error("Turn start failed:", err);
      if (sendRequest !== threadRequestRef.current || sendIdentity !== executionIdentityRef.current) return;
      pendingAttachmentSaveRef.current = null;
      setIsStreaming(false);
      if (workOperation && preparationController.signal.aborted && !turnWasDispatched) {
        pendingTurnIdRef.current = null;
        setActiveTurnId(null);
        setTurns(previous => previous.filter(turn => turn.id !== tempTurnId));
        return;
      }
      setTurns((prev) => prev.map((t) => t.id === tempTurnId ? { ...t, status: "failed", items: [...t.items, { id: `err-item-${Date.now()}`, type: "agentMessage", text: `⚠️ 执行出错: ${err?.message || err}` }] } : t));
    } finally {
      if (workActiveSend.current === preparationController) workActiveSend.current = null;
      sendStartPendingRef.current.delete(sendRequest);
    }
  }, [
    promptInput,
    homeCloud.active,
    handleSendChatgptText,
    workHomeSession,
    workHostIdentity,
    workCustomInstructions,
    loadingThread,
    workThreadRestoreState,
    appServerStatus.appServerVersion,
    setPromptInput,
    setThreadPrompt,
    moveHomePromptToThread,
    moveHomeAttachmentsToThread,
    moveHomeAppshotsToThread,
    appshots,
    appshotScope,
    clearSentAppshots,
    attachedFiles,
    planMode,
    isStreaming,
    activeThreadId,
    activeWorkspace?.path,
    sidebarProjectMembership,
    useWorktree,
    permissionMode,
    getModelConfiguration,
    hydrateThreadModel,
    resolveExecutionContext,
    captureThreadExecutionPolicy,
    trackModelTurn,
    selectedModelName,
    reasoningEffort,
    models,
    sessionTemperature,
    sessionTopP,
    sessionMaxTokens,
    sessionWebSearch,
    sessionAllowNetwork,
    sessionVerbosity,
    fastMode,
    refreshThreads,
    customPrompts,
    activeSubagentReadonly,
    activeSubagentIsClosed,
    handleTogglePlanMode,
    handleOpenSideChat,
    handleCompactThread,
    showAppToast,
    promptDraftKey,
    clearScopedPastedTexts,
    handleClearMainSelectedTexts,
    handleClearCommentAttachments,
  ]);

  // ── Thread Goal（官方 thread/goal/*，服务端驱动自主推进）──
  const refreshThreadGoal = useCallback(
    async (threadId?: string | null) => {
      const tid = threadId ?? activeThreadIdRef.current;
      if (!tid) {
        setServerGoal(null);
        return null;
      }
      try {
        const goal = await goalGet(tid);
        if (tid === activeThreadIdRef.current) setServerGoal(goal);
        return goal;
      } catch (e) {
        console.warn("thread/goal/get failed:", e);
        return null;
      }
    },
    []
  );

  useEffect(() => {
    if (!petPreferencesState.ready || petVisibilityInitializedRef.current || isQuickChatWindow || isThreadWindow) return;
    petVisibilityInitializedRef.current = true;
    if (petPreferencesState.preferences.petVisibility === "always-visible" && !desktopMiniPetVisible) {
      setPetVisible(true);
    }
  }, [petPreferencesState.ready, petPreferencesState.preferences.petVisibility, desktopMiniPetVisible, isQuickChatWindow, isThreadWindow]);

  useEffect(() => {
    const wasStreaming = prevStreamingForPetRef.current;
    prevStreamingForPetRef.current = isStreaming;
    if (!wasStreaming || isStreaming) return;
    const lastTurn = turns[turns.length - 1];
    const nextTransient: "waving" | "failed" = lastTurn?.status === "failed" ? "failed" : "waving";
    setPetTransientStatus(nextTransient);
    const timer = window.setTimeout(() => {
      setPetTransientStatus((current) => (current === nextTransient ? null : current));
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [isStreaming, turns]);

  const petStatus: BuiltInPetState =
    activePendingRequests.length > 0
      ? "waiting"
      : isStreaming
        ? "running"
        : petTransientStatus ?? "idle";

  const miniPetSyncPayloadRef = useRef<MiniPetSyncPayload>({});
  miniPetSyncPayloadRef.current = {
    status: petStatus,
    isStreaming,
    pendingApprovalCount: activePendingRequests.length,
    selectedAvatarId: petPreferencesState.preferences.selectedAvatarId,
    petSize: petPreferencesState.preferences.petSize,
    petVisibility: petPreferencesState.preferences.petVisibility,
  };
  const miniPetSendMessageRef = useRef(handleSendMessage);
  miniPetSendMessageRef.current = handleSendMessage;
  const miniPetNewChatRef = useRef(startNewThread);
  miniPetNewChatRef.current = startNewThread;

  const pushMiniPetSyncState = useCallback(() => {
    if (!isTauriRuntime()) return;
    void import("@tauri-apps/api/event")
      .then(({ emitTo }) => emitTo("mini-pet", "mini-pet:state", miniPetSyncPayloadRef.current))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isTauriRuntime() || isQuickChatWindow || isThreadWindow) return;
    let disposed = false;
    let cleanups: Array<() => void> = [];
    const focusMainWindow = async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const main = getCurrentWindow();
        await main.show();
        await main.unminimize();
        await main.setFocus();
      } catch {
        // ignore focus error
      }
    };
    void Promise.all([
      tauriListen<{ visible?: boolean }>("mini-pet:visibility", (payload) => {
        if (disposed) return;
        const nowVisible = Boolean(payload?.visible);
        setDesktopMiniPetVisible(nowVisible);
        try {
          sessionStorage.setItem("codex_desktop_mini_pet_visible_v1", nowVisible ? "true" : "false");
        } catch {
          // ignore storage failure
        }
        if (nowVisible) {
          setPetVisible(false);
          pushMiniPetSyncState();
        }
      }),
      tauriListen("mini-pet:ready", () => {
        if (!disposed) pushMiniPetSyncState();
      }),
      tauriListen<{ requestId?: string; prompt?: string }>("mini-pet:quick-prompt", (payload) => {
        if (disposed || !payload?.requestId || !payload.prompt) return;
        const requestId = payload.requestId;
        void Promise.resolve(miniPetSendMessageRef.current(payload.prompt))
          .then((accepted) =>
            import("@tauri-apps/api/event").then(({ emitTo }) =>
              emitTo("mini-pet", "mini-pet:quick-prompt-ack", { requestId, accepted: accepted === true })
            )
          )
          .catch(() =>
            import("@tauri-apps/api/event").then(({ emitTo }) =>
              emitTo("mini-pet", "mini-pet:quick-prompt-ack", { requestId, accepted: false })
            )
          );
      }),
      tauriListen("mini-pet:new-chat", () => {
        if (disposed) return;
        void miniPetNewChatRef.current();
        void focusMainWindow();
      }),
      tauriListen<{ section?: string }>("mini-pet:open-settings", (payload) => {
        if (disposed) return;
        setSettingsInitialSection((payload?.section as SettingsSectionSlug) || "pets");
        setActiveRoute("settings");
        void focusMainWindow();
      }),
    ]).then((stops) => {
      if (disposed) stops.forEach((stop) => stop());
      else cleanups = stops;
    }).catch(() => {});
    return () => {
      disposed = true;
      cleanups.forEach((stop) => stop());
    };
  }, [isQuickChatWindow, isThreadWindow, pushMiniPetSyncState]);

  useEffect(() => {
    if (!desktopMiniPetVisible) return;
    pushMiniPetSyncState();
  }, [
    desktopMiniPetVisible,
    petStatus,
    isStreaming,
    activePendingRequests.length,
    petPreferencesState.preferences.selectedAvatarId,
    petPreferencesState.preferences.petSize,
    petPreferencesState.preferences.petVisibility,
    pushMiniPetSyncState,
  ]);

  const handleToggleInAppPet = useCallback((nextVisible: boolean) => {
    if (nextVisible && desktopMiniPetVisible && isTauriRuntime()) {
      void tauriInvoke("mini_pet_window_hide").catch(() => {});
      setDesktopMiniPetVisible(false);
    }
    setPetVisible(nextVisible);
  }, [desktopMiniPetVisible]);

  const handleSaveGoal = useCallback(
    async (objective: string) => {
      const trimmed = objective.trim();
      if (!trimmed) return;
      const request = threadRequestRef.current;
      const identity = executionIdentityRef.current;
      const navigation = navigationRequestRef.current;
      const isCurrent = () => request === threadRequestRef.current && identity === executionIdentityRef.current && navigation === navigationRequestRef.current;
      try {
        let threadId = activeThreadIdRef.current;
        if (workHomeSession || threadId && (workThreadContexts.current.has(threadId)
          || threadsRef.current.find(thread => thread.id === threadId)?.originator === "codex_work_desktop"
          || await readWorkThreadProvenance(threadId))) throw Error("Work 目标执行尚未就绪，输入已保留。");
        if (!isCurrent()) return;
        if (!threadId) {
          const projectless = pendingProjectlessRef.current;
          const pendingProject = projectless ? null : resolveNewThreadProject(
            pendingNewThreadProjectRef.current, sidebarProjectMembership, activeWorkspace?.path,
          );
          let targetCwd = projectless ? "" : pendingProject?.rootPaths[0] || activeWorkspace?.path || "";
          const configuration = getModelConfiguration();
          if (pendingProject && (!pendingProject.serverProjectId || pendingProject.rootPaths.length === 0)) throw new Error("暂时无法在此项目中新建聊天，请重试。");
          if (useWorktree && targetCwd) {
            const worktree = await createWorktree({ sourceCwd: targetCwd, startingMode: "HEAD", branchName: null, ownerThreadId: null });
            if (!isCurrent()) return;
            if (!worktree?.path) throw new Error("Worktree 创建未返回目录，目标已保留");
            targetCwd = worktree.path;
          }
          const projectStartParams = projectless ? { projectId: null, runtimeWorkspaceRoots: undefined } : threadStartProjectParams(pendingProject, targetCwd || undefined);
          const execution = await resolveExecutionContext(null, targetCwd || undefined, projectStartParams.runtimeWorkspaceRoots ?? (targetCwd ? [targetCwd] : []));
          if (!isCurrent()) return;
          const temporaryProvider =
            typeof temporaryModelProviderRef !== "undefined" ? temporaryModelProviderRef.current : null;
          const baseGoalConfig = executionThreadConfig(execution.policy, execution.config, projectStartParams.runtimeWorkspaceRoots ?? (targetCwd ? [targetCwd] : []));
          const tempCustomConfig =
            typeof activeTemporaryCustomProviderRef !== "undefined" && activeTemporaryCustomProviderRef.current
              ? buildTemporaryProviderThreadConfig(activeTemporaryCustomProviderRef.current)
              : null;
          const startRes = await callAppServer<any>("thread/start", {
            cwd: targetCwd || undefined,
            ...projectStartParams,
            model: configuration.model,
            ...(temporaryProvider ? { modelProvider: temporaryProvider } : {}),
            approvalPolicy: execution.policy.approvalPolicy,
            approvalsReviewer: execution.policy.approvalsReviewer,
            sandbox: execution.policy.sandbox,
            config: tempCustomConfig ? { ...baseGoalConfig, ...tempCustomConfig } : baseGoalConfig,
          });
          threadId = startRes?.threadId || startRes?.thread?.id || null;
          if (!threadId) throw new Error("无法为目标创建会话");
          if (!isCurrent()) return;
          if (!captureThreadExecutionPolicy(threadId, startRes)) throw new Error("服务未确认新聊天的权限，目标已保留");
          hydrateThreadModel(threadId, { ...startRes, ...configuration });
          pendingNewThreadProjectRef.current = null;
          pendingProjectlessRef.current = false;
          if (projectless && threadId) {
            void tauriInvoke<SidebarProjectMembership>("thread_mark_projectless", { threadId })
              .then(membership => { if (membership) setSidebarProjectMembership(membership); })
              .catch(() => {});
          }
          moveHomePromptToThread(threadId);
          activeThreadIdRef.current = threadId;
          if (targetCwd) setWorkspaceHints(previous => ({ ...previous, [threadId!]: targetCwd }));
          setSidebarCreatedThread({ id: threadId, cwd: targetCwd || undefined, projectId: startRes?.thread?.projectId });
          setActiveThreadId(threadId);
          setActiveRoute("thread");
          refreshThreads();
        }
        const goal = await goalSet(threadId, { objective: trimmed, status: "active" });
        if (!isCurrent() || activeThreadIdRef.current !== threadId) return;
        setServerGoal(goal);
        setShowGoalModal(false);
        // 官方协议：设定目标后发送 `/goal <objective>` 触发服务端自主推进
        await handleSendMessage(buildGoalPrompt(trimmed), { skipInlineSlash: true });
        showAppToast("已设定目标", "success");
      } catch (e: any) {
        showAppToast(`设定目标失败：${e?.message || e}`, "error");
      }
    },
    [
      activeWorkspace?.path,
      sidebarProjectMembership,
      workHomeSession,
      getModelConfiguration,
      hydrateThreadModel,
      resolveExecutionContext,
      captureThreadExecutionPolicy,
      useWorktree,
      selectedModelName,
      permissionMode,
      refreshThreads,
      handleSendMessage,
      moveHomePromptToThread,
      showAppToast,
    ]
  );

  useEffect(() => {
    handleSaveGoalRef.current = handleSaveGoal;
  }, [handleSaveGoal]);

  const handleToggleGoalPause = useCallback(async () => {
    const tid = activeThreadIdRef.current;
    const cur = serverGoalRef.current;
    if (!tid || !cur) return;
    if (cur.status === "budgetLimited" || cur.status === "complete") return;
    const nextStatus = cur.status === "active" ? "paused" : "active";
    try {
      const goal = await goalSet(tid, { status: nextStatus });
      setServerGoal(goal);
      showAppToast(nextStatus === "paused" ? "目标已暂停" : "目标已恢复推进", "info");
    } catch (e: any) {
      showAppToast(`更新目标状态失败：${e?.message || e}`, "error");
    }
  }, [showAppToast]);

  const handleClearGoal = useCallback(async () => {
    const tid = activeThreadIdRef.current;
    if (!tid) return;
    try {
      await goalClear(tid);
      setServerGoal(null);
      showAppToast("目标已清除", "info");
    } catch (e: any) {
      console.warn("thread/goal/clear failed:", e);
      showAppToast(`清除目标失败：${e?.message || e}`, "error");
    }
  }, [showAppToast]);

  const handleSetupWindowsSandbox = useCallback(async () => {
    setSandboxSettingUp(true);
    try {
      await callAppServer("windowsSandbox/setupStart", {});
      showAppToast("已开始安装 Windows 沙箱，完成后会自动提示", "info");
    } catch (e: any) {
      showAppToast(`启动沙箱安装失败：${e?.message || e}`, "error");
    } finally {
      setSandboxSettingUp(false);
    }
  }, [showAppToast]);

  const handleInterruptTurn = useCallback(async () => {
    if (activeRouteRef.current === "chatgpt-thread") { await chatConversation.stop(); return; }
    if (activeRouteRef.current === "cloud-draft" || activeRouteRef.current === "cloud-new-chat") return;
    const work = workActiveSend.current;
    work?.abort();
    workSendPreparing.current?.abort();
    if (typeof worktreeCreationControllersRef !== "undefined" && worktreeCreationControllersRef.current.size > 0) {
      for (const controller of worktreeCreationControllersRef.current.keys()) controller.abort();
      worktreeCreationControllersRef.current.clear();
      if (!activeThreadIdRef.current) return;
    }
    const threadId = activeThreadIdRef.current;
    const turnId = activeTurnIdRef.current;
    const request = threadRequestRef.current;
    if (!threadId || !turnId || work && turnId === pendingTurnIdRef.current) return;
    try {
      await callAppServer("turn/interrupt", { threadId, turnId });
      if (typeof followupQueue !== "undefined" && followupQueue.length > 0 && typeof setQueuePausedByInterrupt === "function") {
        setQueuePausedByInterrupt(true);
      }
    } catch (e) {
      if (isCurrentThreadRequest(request, threadRequestRef.current, threadId, activeThreadIdRef.current)) {
        showAppToast(`中断请求未确认，请检查运行状态：${String(e)}`, "error");
      }
    }
    // 不在这里强制 setIsStreaming(false)：真实状态由 turn/completed 通知驱动
  }, [showAppToast]);

  // Unit P14: Escape / interrupt on ApprovalCenter routes to the child subagent's threadId when a child approval is surfaced
  const handleInterruptActiveApprovalTurn = useCallback(async () => {
    if (routedSubagentApproval && directPendingRequests.length === 0) {
      const childTid =
        requestThreadId(routedSubagentApproval.request) || routedSubagentApproval.conversationId;
      const childTurnId =
        typeof routedSubagentApproval.request.params?.turnId === "string"
          ? routedSubagentApproval.request.params.turnId
          : null;
      await handleInterruptSubagent(childTid, childTurnId);
      return;
    }
    await handleInterruptTurn();
  }, [routedSubagentApproval, directPendingRequests.length, handleInterruptSubagent, handleInterruptTurn]);

  const handleSteerTurn = useCallback(
    async (text: string, queued?: QueuedFollowupPrompt) => {
      if (activeRouteRef.current === "chatgpt-thread") return;
      const tid = activeThreadIdRef.current;
      const turnId = activeTurnIdRef.current;
      const request = threadRequestRef.current;
      const key = `${tid}:${queued?.id}`;
      if (!tid || !turnId || (!text.trim() && !queued?.input.length) || queueMutationThreadsRef.current.has(tid) || steeredQueueItemsRef.current.has(key)) return;
      queueMutationThreadsRef.current.add(tid);
      setQueueMutationVersion(v => v + 1);
      const current = () => isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current);
      let accepted = false;
      try {
        await callAppServer("turn/steer", {
          threadId: tid,
          expectedTurnId: turnId,
          clientUserMessageId: queued?.clientUserMessageId ?? crypto.randomUUID(),
          input: queued?.input ?? [{ type: "text", text: text.trim() }],
        });
        accepted = true;
        if (queued) {
          steeredQueueItemsRef.current.set(key, "accepted");
          const result = await callAppServer<{ deleted: boolean }>("thread/queue/delete", { threadId: tid, queuedSubmissionId: queued.id });
          if (result.deleted !== true) throw new Error("队列消息未移除");
          steeredQueueItemsRef.current.delete(key);
          if (current()) {
            setFollowupQueue(prev => prev.filter(item => item.id !== queued.id));
            await refreshThreadQueue(tid);
          }
        } else if (current()) {
          setPromptInput(value => value === text ? "" : value);
        }
      } catch (e) {
        if (queued) steeredQueueItemsRef.current.set(key, accepted ? "accepted" : "unknown");
        if (current()) {
          const message = accepted ? "消息已引导到当前轮，但原队列清理失败；请重试取消清理，勿重复发送。" : `引导结果未确认，未自动重发：${String(e)}`;
          setQueueNotice(message);
          showAppToast(message, "error");
        }
      } finally {
        queueMutationThreadsRef.current.delete(tid);
        setQueueMutationVersion(v => v + 1);
      }
    },
    [showAppToast, setPromptInput]
  );

  const submitServerResponse = useCallback(
    async (requestId: any, generation: number, result: any, error: any, notificationNonce?: string) => {
      const request = pendingRequestsRef.current.find(r => r.id === requestId && r.generation === generation);
      const reqTid = request ? requestThreadId(request) : null;
      const isActiveOrDescendantSubagent =
        reqTid === activeThreadIdRef.current ||
        (typeof reqTid === "string" &&
          reqTid.length > 0 &&
          (Boolean(childThreadsStoreRef.current[reqTid]) ||
            derivedSubagentRowsRef.current.some((r) => r.conversationId === reqTid) ||
            Object.values(backgroundAgentTabsByParentRef.current).some((list) =>
              list.some((t) => t.conversationId === reqTid)
            ) ||
            Boolean(findSideChatTabByThreadId(sideChatStoreRef.current, reqTid))));
      if (!request || !isActiveOrDescendantSubagent) return;
      if (notificationNonce && request.notificationNonce !== notificationNonce) return;
      const key = pendingRequestKey(request);
      if (request.responseDeliveryUnknown || respondingRequestsRef.current.has(key)) return;
      respondingRequestsRef.current.add(key);
      setRequestResponses(prev => ({ ...prev, [key]: { sending: true } }));
      try {
        await tauriInvoke("app_server_respond", {
          id: requestId,
          generation,
          result,
          error,
          ...((notificationNonce || request.method === "codex-native/schedule/requestApproval")
            ? { notificationNonce: notificationNonce || request.notificationNonce } : {}),
        });
        void tauriInvoke("desktop_notification_hide", { id: `${notificationRequestCategory(request)}-${key}-${request.notificationNonce || ""}` })
          .catch(reason => showAppToast(`撤回已解决通知失败：${String(reason)}`, "error"));
        pendingRequestRevisionRef.current += 1;
        setPendingRequests(prev => prev.filter(r => pendingRequestKey(r) !== key));
        setRequestResponses(prev => { const next = { ...prev }; delete next[key]; return next; });
      } catch (e) {
        // Only a fresh backend snapshot can confirm that retrying is safe.
        setPendingRequests(prev => prev.map(r => pendingRequestKey(r) === key ? { ...r, responseDeliveryUnknown: true } : r));
        setRequestResponses(prev => ({ ...prev, [key]: { error: `响应发送失败：${String(e)}` } }));
        await refreshPendingRequests();
      } finally {
        respondingRequestsRef.current.delete(key);
        setRequestResponses(prev => prev[key] ? { ...prev, [key]: { ...prev[key], sending: false } } : prev);
      }
    },
    [refreshPendingRequests]
  );

  const handleRespondServerRequest = useCallback(
    (requestId: any, result: any, generation: number) => submitServerResponse(requestId, generation, result, null),
    [submitServerResponse]
  );
  const handleRespondServerRequestError = useCallback(
    (requestId: any, message: string, generation: number) => submitServerResponse(requestId, generation, null, { code: -32000, message }),
    [submitServerResponse]
  );

  notificationNativeActionRef.current = async event => {
    const payload = event?.payload;
    const accountKey = notificationAccountRef.current;
    if (!accountKey || payload?.accountKey !== accountKey || payload?.hostId !== "local" || typeof payload?.threadId !== "string") return;
    if (personalizationNavigationGuardRef.current?.(() => { void notificationNativeActionRef.current(event); }) === false) return;
    const threadId = payload.threadId;
    // Only a live host-registered payload reaches this listener. Never execute a route from its text.
    const current = () => notificationAccountRef.current === accountKey;
    if (!current()) return;
    await selectThread(threadId);
    if (!current() || activeThreadIdRef.current !== threadId) return;
    if (event.action && event.action !== "open") {
      const request = pendingRequestsRef.current.find(request => pendingRequestKey(request) === payload.requestId && requestThreadId(request) === threadId);
      if (!request || !payload.requestNonce || request.notificationNonce !== payload.requestNonce || respondingRequestsRef.current.has(pendingRequestKey(request))) return;
      const result = notificationApprovalResponse(request, event.action);
      if (!result) throw Error("该通知操作已过期或不支持当前请求");
      await submitServerResponse(request.id, request.generation, result, null, payload.requestNonce);
    } else if (payload.requestId) {
      const card = document.getElementById(`approval-${payload.requestId}`);
      card?.focus();
      card?.scrollIntoView({ block: "center" });
    }
  };

  // 服务端消息队列（thread/queue/*）同步
  const refreshThreadQueue = useCallback(async (threadId?: string | null) => {
    const tid = threadId ?? activeThreadIdRef.current;
    if (!tid || tid !== activeThreadIdRef.current) return;
    const request = threadRequestRef.current;
    const listRequest = ++queueListRequestRef.current;
    try {
      const items: any[] = [];
      let cursor: string | null = null;
      do {
        const res: { data?: any[]; nextCursor?: string | null } = await callAppServer("thread/queue/list", { threadId: tid, cursor });
        if (!isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current) || listRequest !== queueListRequestRef.current) return;
        items.push(...(Array.isArray(res.data) ? res.data : []));
        cursor = res.nextCursor ?? null;
      } while (cursor);
      setFollowupQueue(
        items.filter(item => typeof item.id === "string" && typeof item.clientUserMessageId === "string").map((item) => {
          return {
            id: item.id,
            clientUserMessageId: item.clientUserMessageId,
            input: Array.isArray(item.input) ? item.input : [],
            text: (Array.isArray(item.input) ? item.input : []).filter((i: any) => typeof i.text === "string").map((i: any) => i.text).join("\n"),
            mode: "queue" as const,
            createdAt: Date.now(),
          };
        })
      );
    } catch (e) {
      if (isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current) && listRequest === queueListRequestRef.current) setQueueNotice(`读取队列失败：${String(e)}`);
    }
  }, []);

  // 服务端在空闲时会自动消费队首消息；这里只提供「立即发送队首」的显式操作。
  const handleStartServerQueue = useCallback(async (targetItem?: QueuedFollowupPrompt) => {
    if (activeRouteRef.current === "chatgpt-thread") return;
    const tid = activeThreadIdRef.current;
    const first = targetItem ?? followupQueue[0];
    if (!tid || !first || queueMutationThreadsRef.current.has(tid) || steeredQueueItemsRef.current.has(`${tid}:${first.id}`)) return;
    const request = threadRequestRef.current;
    const sourceIdentity = executionIdentityRef.current;
    try {
      const work = await readWorkThreadProvenance(tid);
      if (sourceIdentity !== executionIdentityRef.current || !isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) return;
      if (work || workThreadContexts.current.has(tid) || threadsRef.current.find(thread => thread.id === tid)?.originator === "codex_work_desktop") {
        throw Error("Work 排队发送尚未就绪，队列消息已保留。");
      }
    } catch (error) {
      if (sourceIdentity === executionIdentityRef.current && isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) showAppToast(`启动队列消息失败：${String(error)}`, "error");
      return;
    }
    if (queueMutationThreadsRef.current.has(tid) || steeredQueueItemsRef.current.has(`${tid}:${first.id}`)) return;
    if (isStreaming) {
      await handleSteerTurn(first.text, first);
      return;
    }
    queueMutationThreadsRef.current.add(tid);
    setQueueMutationVersion(v => v + 1);
    try {
      const configuration = getModelConfiguration();
      const identity = executionIdentityRef.current;
      const cwd = threadsRef.current.find(thread => thread.id === tid)?.cwd || workspaceHintsRef.current[tid];
      const execution = await resolveExecutionContext(tid, cwd, cwd ? [cwd] : []);
      if (identity !== executionIdentityRef.current || !isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) return;
      await callAppServer("thread/settings/update", { threadId: tid, model: configuration.model,
        effort: configuration.reasoningEffort, serviceTier: configuration.serviceTier,
        approvalPolicy: execution.policy.approvalPolicy, approvalsReviewer: execution.policy.approvalsReviewer, sandboxPolicy: execution.policy.sandboxPolicy });
      if (identity !== executionIdentityRef.current || !isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) return;
      const revision = threadExecutionRevisionsRef.current.get(tid) ?? 0;
      const confirmed = await callAppServer<any>("thread/resume", { threadId: tid });
      if (identity !== executionIdentityRef.current || !isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) return;
      const confirmedPolicy = captureThreadExecutionPolicy(tid, confirmed, revision);
      if (!confirmedPolicy || JSON.stringify(confirmedPolicy) !== JSON.stringify(execution.policy)) throw new Error("队列权限更新未得到服务确认");
      await trackModelTurn(tid, configuration, () => callAppServer("thread/queue/start", {
        threadId: tid,
        queuedSubmissionId: first.id,
      }));
      if (isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) {
        setQueuePausedByInterrupt(false);
        setFollowupQueue(prev => prev.filter(item => item.id !== first.id));
        await refreshThreadQueue(tid);
      }
    } catch (e) {
      if (isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) showAppToast(`启动队列消息失败：${String(e)}`, "error");
    } finally {
      queueMutationThreadsRef.current.delete(tid);
      setQueueMutationVersion(v => v + 1);
    }
  }, [followupQueue, isStreaming, handleSteerTurn, refreshThreadQueue, showAppToast, getModelConfiguration, trackModelTurn, resolveExecutionContext, captureThreadExecutionPolicy]);

  const handleEnqueueFollowup = useCallback(async () => {
    if (activeRouteRef.current === "chatgpt-thread") return;
    const sendAppshotGeneration = appshotCaptureGenerations.current[appshotScope] ?? 0;
    const tid = activeThreadIdRef.current;
    const text = promptInput;
    const files = attachedFiles;
    const pastedChips = composerPastedTextsRef.current;
    const selectedTexts = mainSelectedTextAttachmentsRef.current;
    const commentAttachments =
      typeof composerCommentAttachmentsRef !== "undefined" ? composerCommentAttachmentsRef.current : [];
    if (!tid || (!text.trim() && files.length === 0 && appshots.length === 0 && pastedChips.length === 0 && selectedTexts.length === 0 && commentAttachments.length === 0) || queueMutationThreadsRef.current.has(tid)) return;
    const request = threadRequestRef.current;
    const identity = executionIdentityRef.current;
    const isCurrent = () => identity === executionIdentityRef.current && isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current);
    queueMutationThreadsRef.current.add(tid);
    setQueueMutationVersion(v => v + 1);
    try {
      const work = await readWorkThreadProvenance(tid);
      if (!isCurrent()) return;
      if (work || workThreadContexts.current.has(tid) || threadsRef.current.find(thread => thread.id === tid)?.originator === "codex_work_desktop") {
        throw Error("Work 排队发送尚未就绪，输入已保留；可等待当前消息完成后发送。");
      }
      const { errors } = await persistThreadAttachments(tid, files);
      if (errors.length > 0) throw new Error(errors[0].message);
      if (!isCurrent()) return;
      const appshotContexts = appshots.map(item => item.context);
      const inputText = buildAppshotPrompt(text.trim(), appshotContexts);
      const input: any[] = buildComposerTurnInput({
        text: inputText,
        attachedFiles: files,
        pastedTextChips: pastedChips,
        diffCommentAttachments: commentAttachments,
        selectedTextAttachments: selectedTexts,
        trackedMentions: trackedMentionsRef.current,
        workspaceFileHits,
        workspaceFiles,
        workspaceRoot: activeWorkspace?.path ?? null,
        skills,
        extraInputs: appshotImageInputs(appshotContexts) as any[],
      });
      const result = await callAppServer<{ queuedSubmission: { id: string } }>("thread/queue/add", { threadId: tid, clientUserMessageId: crypto.randomUUID(), input });
      if (!result.queuedSubmission?.id) throw new Error("服务端未返回队列消息 ID");
      if (isCurrent()) {
        setPromptInput(value => value === text ? "" : value);
        setAttachedFiles(current => current === files ? [] : current);
        clearScopedPastedTexts();
        handleClearMainSelectedTexts();
        if (typeof handleClearCommentAttachments === "function") handleClearCommentAttachments();
        trackedMentionsRef.current = [];
        clearSentAppshots(appshotScope, appshots, sendAppshotGeneration);
        await refreshThreadQueue(tid);
      }
    } catch (e) {
      if (isCurrent()) showAppToast(`加入队列失败，草稿已保留：${String(e)}`, "error");
    } finally {
      queueMutationThreadsRef.current.delete(tid);
      setQueueMutationVersion(v => v + 1);
    }
  }, [promptInput, attachedFiles, appshots, appshotScope, workspaceFileHits, workspaceFiles, activeWorkspace, skills, clearScopedPastedTexts, handleClearMainSelectedTexts, handleClearCommentAttachments, clearSentAppshots, refreshThreadQueue, showAppToast, setPromptInput]);

  const handleCancelQueuedFollowup = useCallback(async (item: QueuedFollowupPrompt) => {
    if (activeRouteRef.current === "chatgpt-thread") return;
    const tid = activeThreadIdRef.current;
    if (!tid || !item || queueMutationThreadsRef.current.has(tid)) return;
    const request = threadRequestRef.current;
    queueMutationThreadsRef.current.add(tid);
    setQueueMutationVersion(v => v + 1);
    try {
      const result = await callAppServer<{ deleted: boolean }>("thread/queue/delete", { threadId: tid, queuedSubmissionId: item.id });
      if (result.deleted !== true) throw new Error("服务端未确认删除");
      steeredQueueItemsRef.current.delete(`${tid}:${item.id}`);
      if (isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) {
        setQueueNotice("");
        setFollowupQueue(prev => prev.filter(row => row.id !== item.id));
        await refreshThreadQueue(tid);
      }
    } catch (e) {
      if (isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) showAppToast(`取消队列消息失败：${String(e)}`, "error");
    } finally {
      queueMutationThreadsRef.current.delete(tid);
      setQueueMutationVersion(v => v + 1);
    }
  }, [refreshThreadQueue, showAppToast]);

  const handleUpdateQueuedFollowup = useCallback(async (item: QueuedFollowupPrompt, nextText: string) => {
    if (activeRouteRef.current === "chatgpt-thread") return;
    const tid = activeThreadIdRef.current;
    const trimmed = nextText.trim();
    if (!tid || !item || !trimmed || queueMutationThreadsRef.current.has(tid)) return;
    const request = threadRequestRef.current;
    queueMutationThreadsRef.current.add(tid);
    setQueueMutationVersion(v => v + 1);
    try {
      const nonTextItems = Array.isArray(item.input)
        ? item.input.filter((entry: any) => entry && entry.type !== "text")
        : [];
      const nextInput = [{ type: "text", text: trimmed }, ...nonTextItems];
      await callAppServer("thread/queue/update", {
        threadId: tid,
        queuedSubmissionId: item.id,
        input: nextInput,
      });
      if (isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) {
        setQueueNotice("");
        setEditingQueuedItemId(null);
        await refreshThreadQueue(tid);
      }
    } catch (e) {
      if (isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) {
        showAppToast(`更新排队消息失败：${String(e)}`, "error");
      }
    } finally {
      queueMutationThreadsRef.current.delete(tid);
      setQueueMutationVersion(v => v + 1);
    }
  }, [refreshThreadQueue, showAppToast]);

  const handleReorderQueuedFollowup = useCallback(async (orderedIds: string[]) => {
    if (activeRouteRef.current === "chatgpt-thread") return;
    const tid = activeThreadIdRef.current;
    if (!tid || orderedIds.length < 2 || queueMutationThreadsRef.current.has(tid)) return;
    const request = threadRequestRef.current;
    queueMutationThreadsRef.current.add(tid);
    setQueueMutationVersion(v => v + 1);
    try {
      await callAppServer("thread/queue/reorder", {
        threadId: tid,
        queuedSubmissionIds: orderedIds,
      });
      if (isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) {
        setQueueNotice("");
        await refreshThreadQueue(tid);
      }
    } catch (e) {
      if (isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) {
        showAppToast(`调整队列顺序失败：${String(e)}`, "error");
      }
    } finally {
      queueMutationThreadsRef.current.delete(tid);
      setQueueMutationVersion(v => v + 1);
    }
  }, [refreshThreadQueue, showAppToast]);

  const handleUndoDeleteQueuedFollowup = useCallback(async (item: QueuedFollowupPrompt) => {
    if (activeRouteRef.current === "chatgpt-thread") return;
    const tid = activeThreadIdRef.current;
    if (!tid || !item || queueMutationThreadsRef.current.has(tid)) return;
    const request = threadRequestRef.current;
    queueMutationThreadsRef.current.add(tid);
    setQueueMutationVersion(v => v + 1);
    try {
      const input = Array.isArray(item.input) && item.input.length > 0
        ? item.input
        : item.text.trim()
          ? [{ type: "text", text: item.text.trim() }]
          : [];
      if (input.length === 0) return;
      await callAppServer("thread/queue/add", {
        threadId: tid,
        clientUserMessageId: crypto.randomUUID(),
        input,
      });
      if (isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) {
        await refreshThreadQueue(tid);
      }
    } catch (e) {
      if (isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) {
        showAppToast(`恢复排队消息失败：${String(e)}`, "error");
      }
    } finally {
      queueMutationThreadsRef.current.delete(tid);
      setQueueMutationVersion(v => v + 1);
    }
  }, [refreshThreadQueue, showAppToast]);

  const handleEditLastQueued = useCallback(() => {
    if (followupQueue.length === 0) return;
    setEditingQueuedItemId(followupQueue[followupQueue.length - 1].id);
  }, [followupQueue]);

  // Unit P13: Atomic queued message transfer ("在侧边聊天中打开"): delete from queue -> open/submit in side chat -> rollback queue on failure
  const handleOpenQueuedInSideChat = useCallback(
    async (item: QueuedFollowupPrompt) => {
      if (activeRouteRef.current === "chatgpt-thread") return;
      if (sideChatUnavailableReasonRef.current) {
        showAppToast(sideChatUnavailableReasonRef.current, "info");
        return;
      }
      const tid = activeThreadIdRef.current;
      if (!tid || !item || queueMutationThreadsRef.current.has(tid)) return;
      const clonedInputs =
        Array.isArray(item.input) && item.input.length > 0
          ? item.input.map((entry: any) => (entry && typeof entry === "object" ? { ...entry } : entry))
          : item.text.trim()
            ? [{ type: "text", text: item.text.trim() }]
            : [];
      if (clonedInputs.length === 0) return;

      const request = threadRequestRef.current;
      queueMutationThreadsRef.current.add(tid);
      setQueueMutationVersion((v) => v + 1);
      let removedFromServerQueue = false;
      try {
        const deleted = await callAppServer<{ deleted: boolean }>("thread/queue/delete", {
          threadId: tid,
          queuedSubmissionId: item.id,
        });
        if (deleted?.deleted !== true) {
          throw new Error("队列消息移除未确认");
        }
        removedFromServerQueue = true;
        steeredQueueItemsRef.current.delete(`${tid}:${item.id}`);
        if (isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) {
          setFollowupQueue((prev) => prev.filter((row) => row.id !== item.id));
        }

        const opened = await handleOpenSideChat(item.text, {
          autoSubmit: true,
          submittedInputs: clonedInputs,
          allowRollback: true,
        });
        if (!opened) {
          await callAppServer("thread/queue/add", {
            threadId: tid,
            clientUserMessageId: crypto.randomUUID(),
            input: clonedInputs,
          });
          if (isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) {
            await refreshThreadQueue(tid);
          }
          return;
        }
        if (isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) {
          setQueueNotice("");
          await refreshThreadQueue(tid);
        }
      } catch (err: any) {
        if (removedFromServerQueue) {
          await callAppServer("thread/queue/add", {
            threadId: tid,
            clientUserMessageId: crypto.randomUUID(),
            input: clonedInputs,
          }).catch(() => {});
        }
        if (isCurrentThreadRequest(request, threadRequestRef.current, tid, activeThreadIdRef.current)) {
          await refreshThreadQueue(tid);
          showAppToast(`转移到侧边聊天失败，已保留原排队消息：${err?.message || String(err)}`, "error");
        }
      } finally {
        queueMutationThreadsRef.current.delete(tid);
        setQueueMutationVersion((v) => v + 1);
      }
    },
    [handleOpenSideChat, refreshThreadQueue, showAppToast]
  );

  // 切换会话时载入该会话的服务端队列
  useEffect(() => {
    queueListRequestRef.current += 1;
    setFollowupQueue([]);
    setQueueNotice("");
    setQueuePausedByInterrupt(false);
    setEditingQueuedItemId(null);
    trackedMentionsRef.current = [];
    if (activeThreadId) void refreshThreadQueue(activeThreadId);
  }, [activeThreadId, refreshThreadQueue]);

  // Thread Pin, Rename, Archive
  const legacyProjectPinId = (projectId: string) => sidebarProjectMembership.localProjects?.find(
    project => project.serverProjectId === projectId && project.id !== projectId
  )?.id;
  const isProjectPinned = (projectId: string) => {
    const legacyId = legacyProjectPinId(projectId);
    return pinnedProjectIds?.some(id => id === projectId || id === legacyId) ?? false;
  };
  const setProjectPinned = async (projectId: string, pinned: boolean) => {
    if (projectPinPendingRef.current) return;
    projectPinPendingRef.current = true;
    try {
      const ids = await tauriInvoke<string[]>("project_set_pinned", {
        projectId, legacyProjectId: legacyProjectPinId(projectId), pinned,
      });
      ++projectPinRevisionRef.current;
      setPinnedProjectIds(ids);
    } catch {
      showAppToast("无法更新项目置顶状态。请重试。", "error");
    } finally {
      projectPinPendingRef.current = false;
    }
  };
  const handleSetProjectAppearance = async (
    projectId: string,
    legacyProjectId: string | null,
    appearance: ProjectAppearance | null
  ) => {
    try {
      const updated = await tauriInvoke<Record<string, ProjectAppearance>>("project_set_appearance", {
        projectId,
        legacyProjectId: legacyProjectId ?? legacyProjectPinId(projectId) ?? null,
        appearance,
      });
      ++projectAppearanceRevisionRef.current;
      if (updated && typeof updated === "object") {
        setProjectAppearances(updated);
      }
    } catch {
      showAppToast("无法保存项目图标设置，请重试。", "error");
    }
  };
  const handleNewChatInWorktree = async (wtPath: string) => {
    const navigation = ++navigationRequestRef.current;
    try {
      const updated = await tauriInvoke<WorkspaceRootItem[]>("workspace_add", {
        path: wtPath,
        setActive: false,
      });
      if (navigation !== navigationRequestRef.current) return;
      setWorkspaces(updated);
      setUseWorktree(false);
      startNewThread(wtPath);
      showAppToast(`✓ 已在 Worktree 目录打开新会话草稿: ${wtPath}`, "info");
    } catch (error) {
      if (navigation === navigationRequestRef.current) {
        showAppToast(`打开 Worktree 会话失败：${String(error)}`, "error");
      }
    }
  };
  useEffect(() => {
    if (activeRoute === "worktrees") {
      setSettingsInitialSection("worktrees");
      setActiveRoute("settings");
    }
  }, [activeRoute]);

  const pinMutationPendingRef = useRef(false);
  const archiveMutationPendingRef = useRef(false);
  const handleTogglePinThread = useCallback(
    async (threadId: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (pinMutationPendingRef.current || archiveMutationPendingRef.current) return;
      pinMutationPendingRef.current = true;
      const nextPinned = !pinnedThreadIds.includes(threadId);
      try {
        const updated = await tauriInvoke<string[]>("thread_toggle_pin", {
          threadId,
          pinned: nextPinned,
        });
        ++threadPinRevisionRef.current;
        setPinnedThreadIds(updated);
      } catch (err) {
        console.warn("thread_toggle_pin failed:", err);
        showAppToast("无法更新置顶状态。请重试。", "error");
      } finally {
        pinMutationPendingRef.current = false;
      }
    },
    [pinnedThreadIds, showAppToast]
  );

  const handleRenameThread = useCallback(
    async (threadId: string, newName: string) => {
      try {
        await callAppServer("thread/name/set", { threadId, name: newName });
        setThreads((prev) =>
          prev.map((t) => (t.id === threadId ? { ...t, name: newName } : t))
        );
      } catch {
        showAppToast("无法保存更改。请重试", "error");
      }
    },
    [showAppToast]
  );

  const archiveLocalThread = useCallback(async (thread: ThreadSummary, isCurrent?: () => boolean) => {
    const receipt = await tauriInvoke<{ pinnedThreadIds: string[]; pinPlacement: ProjectArchiveUndo["pinPlacement"]; localStateError: boolean }>(
      "thread_archive_toggle", { thread, archive: true });
    if (isCurrent && !isCurrent()) return receipt;
    ++threadPinRevisionRef.current;
    setPinnedThreadIds(receipt.pinnedThreadIds);
    refreshThreadsGenerationRef.current += 1;
    activitySessionRef.current = excludeActivityThreads(activitySessionRef.current, [thread.id]);
    setThreads(previous => previous.filter(item => item.id !== thread.id));
    setArchiveRefreshTick(value => value + 1);
    return receipt;
  }, []);

  const undoProjectArchive = useCallback(async (archived: ProjectArchiveUndo[], isCurrent?: () => boolean,
    onRestored?: (ids: string[], threads: ThreadSummary[]) => void) => {
    if (isCurrent && !isCurrent()) return;
    if (archiveMutationPendingRef.current || pinMutationPendingRef.current) {
      showAppToast("聊天操作正在进行，请稍后在设置中恢复。", "error");
      return;
    }
    archiveMutationPendingRef.current = true;
    try {
      const restoredIds: string[] = [];
      let localStateError = false;
      // Undo in reverse order so a removed pin's original next neighbour is available.
      for (const { thread, pinPlacement } of [...archived].reverse()) {
        if (isCurrent && !isCurrent()) return;
        try {
          const receipt = await tauriInvoke<{ pinnedThreadIds: string[]; localStateError: boolean }>("thread_archive_toggle", {
            thread, archive: false, restorePin: pinPlacement,
          });
          if (isCurrent && !isCurrent()) return;
          ++threadPinRevisionRef.current;
          setPinnedThreadIds(receipt.pinnedThreadIds);
          localStateError ||= receipt.localStateError;
          restoredIds.push(thread.id);
        } catch {
          // Only confirmed restores are eligible for the Activity snapshot.
        }
      }
      if (isCurrent && !isCurrent()) return;
      await refreshThreads(onRestored ? list => onRestored(restoredIds, list) : undefined);
      if (isCurrent && !isCurrent()) return;
      setArchiveRefreshTick(value => value + 1);
      const restored = restoredIds.length;
      const failed = archived.length - restored;
      if (failed) {
        showAppToast(`已恢复 ${restored} 个聊天，${failed} 个未确认恢复。请在设置中刷新已归档的聊天。`, "error");
      } else {
        showAppToast(localStateError ? "聊天已恢复，本地状态未能保存。" : "聊天已恢复", localStateError ? "error" : "success");
      }
    } catch {
      showAppToast("聊天恢复未确认。请在设置中刷新已归档的聊天。", "error");
    } finally {
      archiveMutationPendingRef.current = false;
    }
  }, [refreshThreads, showAppToast]);

  const handleArchiveThread = useCallback(
    async (thread: ThreadSummary, e?: React.MouseEvent, project?: { allowRunning: boolean }) => {
      e?.stopPropagation();
      if (archiveMutationPendingRef.current || pinMutationPendingRef.current) {
        if (project) throw Error("聊天操作正在进行，请稍后重试。");
        return;
      }
      archiveMutationPendingRef.current = true;
      try {
        if (project) {
          const automations = await tauriInvoke<{ targetThreadId?: string | null }[]>("automations_list");
          if (automations.some(task => task.targetThreadId === thread.id)) {
            throw Error("此聊天关联了计划任务，暂无法在项目页归档。");
          }
          const latest = threadsRef.current.find(item => item.id === thread.id);
          if (!latest || !thread.projectId || latest.projectId !== thread.projectId) {
            throw Error("聊天的项目归属已变化，请刷新后重试。");
          }
          const status = typeof latest.status === "string" ? latest.status : latest.status?.type;
          if ((status === "active" || status === "running") && !project.allowRunning) {
            throw Error("聊天正在运行，请重新打开归档操作并确认。");
          }
          thread = latest;
        }
        const receipt = await archiveLocalThread(thread);
        cleanupParentSideChats(thread.id);
        if (!project && activeThreadIdRef.current === thread.id) {
          startNewThread();
        }
        if (project) {
          showAppToast(receipt.localStateError ? "聊天已归档，本地状态未能保存。" : "聊天已归档",
            receipt.localStateError ? "error" : "success", { label: "撤销", onClick: () => { void undoProjectArchive([{ thread, pinPlacement: receipt.pinPlacement }]); } });
        } else if (receipt.localStateError) {
          showAppToast("聊天已归档，本地状态未能保存。", "error");
        }
      } catch (err) {
        showAppToast(`归档会话失败：${String(err)}`, "error");
        if (project) throw err;
      } finally {
        archiveMutationPendingRef.current = false;
      }
    },
    [archiveLocalThread, cleanupParentSideChats, startNewThread, showAppToast, undoProjectArchive]
  );

  const handleArchiveProjectThreads = useCallback(async (projectId: string, projectName: string, confirmed: ThreadSummary[]) => {
    if (archiveMutationPendingRef.current || pinMutationPendingRef.current) throw Error("聊天操作正在进行，请稍后重试。");
    archiveMutationPendingRef.current = true;
    try {
      const automations = await tauriInvoke<{ targetThreadId?: string | null }[]>("automations_list");
      const scheduled = new Set(automations.map(task => task.targetThreadId));
      const archived: ProjectArchiveUndo[] = [];
      let localStateError = false;
      let retained = 0;
      const isRunning = (thread: ThreadSummary) => {
        const status = typeof thread.status === "string" ? thread.status : thread.status?.type;
        return status === "active" || status === "running";
      };
      for (const target of confirmed) {
        const latest = threadsRef.current.find(thread => thread.id === target.id);
        if (!latest || latest.projectId !== projectId || target.projectId !== projectId) continue;
        if (scheduled.has(target.id)) { retained++; continue; }
        if (isRunning(latest) && !isRunning(target)) continue;
        try {
          const receipt = await archiveLocalThread(latest);
          archived.push({ thread: latest, pinPlacement: receipt.pinPlacement });
          localStateError ||= receipt.localStateError;
        } catch {
          // A failed or uncertain write is never retried automatically.
        }
      }
      const failed = confirmed.length - archived.length;
      let message = failed
        ? `已归档 ${projectName} 中的 ${archived.length} 个聊天；${failed} 个未成功归档。`
        : `已归档 ${archived.length} 个聊天`;
      if (retained) message += `其中 ${retained} 个关联计划任务的聊天已保留。`;
      if (localStateError) message += " 本地状态未能保存。";
      showAppToast(message, failed || localStateError ? "error" : "success", archived.length ? {
        label: "撤销", onClick: () => { void undoProjectArchive(archived); },
      } : undefined);
      if (failed > retained) void refreshThreads();
    } finally {
      archiveMutationPendingRef.current = false;
    }
  }, [archiveLocalThread, refreshThreads, showAppToast, undoProjectArchive]);

  // Both archive entry points share the same service mutation boundary.
  const handleUnarchiveThread = useCallback(
    async (thread: ThreadSummary) => {
      if (archiveMutationPendingRef.current) throw new Error("归档操作正在进行，请稍后重试");
      archiveMutationPendingRef.current = true;
      try {
        await callAppServer("thread/unarchive", { threadId: thread.id });
        await refreshThreads();
        setArchiveRefreshTick((v) => v + 1);
      } finally {
        archiveMutationPendingRef.current = false;
      }
    },
    [refreshThreads]
  );

  const deleteArchivedThreads = useCallback(
    async (threadId: string | null, threadIds?: string[]): Promise<ArchiveDeleteResult> => {
      if (archiveMutationPendingRef.current) throw new Error("归档操作正在进行，请稍后重试");
      archiveMutationPendingRef.current = true;
      try {
        const result = await tauriInvoke<ArchiveDeleteResult>("thread_delete_archived", { threadId, ...(threadIds ? { threadIds } : {}) });
        if (!Array.isArray(result?.deletedThreadIds) ||
          !result.deletedThreadIds.every(id => typeof id === "string" && id.length > 0) ||
          (threadIds && result.deletedThreadIds.some(id => !threadIds.includes(id))) ||
          new Set(result.deletedThreadIds).size !== result.deletedThreadIds.length ||
          !(result.error === null || typeof result.error === "string")) {
          throw new Error("删除结果未确认，请刷新归档列表后检查");
        }
        const deleted = new Set(result.deletedThreadIds);
        if (deleted.size) refreshThreadsGenerationRef.current += 1;
        activitySessionRef.current = excludeActivityThreads(activitySessionRef.current, [...deleted]);
        setThreads(current => current.filter(thread => !deleted.has(thread.id)));
        setPinnedThreadIds(current => current.filter(id => !deleted.has(id)));
        await refreshThreads();
        setArchiveRefreshTick(v => v + 1);
        return result;
      } finally {
        archiveMutationPendingRef.current = false;
      }
    },
    [refreshThreads]
  );
  const handleDeleteArchivedThread = useCallback(
    (thread: ThreadSummary) => deleteArchivedThreads(thread.id),
    [deleteArchivedThreads]
  );
  const handleDeleteAllArchivedThreads = useCallback(
    () => deleteArchivedThreads(null),
    [deleteArchivedThreads]
  );

  const handleForkChat = useCallback(
    async (turnId?: string) => {
      const currentId = activeThreadIdRef.current;
      if (!currentId) return;
      try {
        showAppToast("正在分叉会话...", "info");
        const res = await forkFromTurn({
          request: callAppServer,
          threadId: currentId,
          turns: turnsRef.current,
          targetTurnId: turnId ?? null,
        });
        const newThreadId = res.threadId;
        if (newThreadId) setSidebarCreatedThread({ id: String(newThreadId), cwd: res.thread?.cwd || threadsRef.current.find((thread) => thread.id === currentId)?.cwd || undefined, projectId: res.thread?.projectId });
        await refreshThreads();
        if (newThreadId) {
          selectThread(newThreadId);
          showAppToast("✓ 已成功分叉出会话", "success");
        }
      } catch (err: any) {
        console.warn("thread/fork failed:", err);
        showAppToast("分叉会话失败: " + (err?.message || err), "error");
      }
    },
    [refreshThreads, selectThread, showAppToast]
  );

  const handleDeleteThread = useCallback(
    async (thread: ThreadSummary, e: React.MouseEvent) => {
      e.stopPropagation();
      const confirmDelete = await requestThemedConfirm({
        title: SIDE_CHAT_COPY.deleteParentDialogTitle,
        description: `“${thread.name || thread.preview || thread.id}”\n${SIDE_CHAT_COPY.deleteParentDialogDescription}`,
        confirmLabel: "删除聊天",
      });
      if (!confirmDelete) return;
      try {
        const cascade = await deleteThreadWithAttachedSideChats(thread.id);
        if (!cascade.deletedParent) {
          showAppToast(
            cascade.errorMessage || SIDE_CHAT_COPY.attachedDeletionIncomplete,
            "error"
          );
          return;
        }
        cleanupParentSideChats(thread.id);
        refreshThreadsGenerationRef.current += 1;
        activitySessionRef.current = excludeActivityThreads(activitySessionRef.current, [thread.id]);
        setThreads((prev) => prev.filter((t) => t.id !== thread.id));
        setPinnedThreadIds((prev) => prev.filter((id) => id !== thread.id));
        showAppToast("✓ 聊天已彻底删除", "success");
        if (activeThreadId === thread.id) {
          startNewThread();
        }
      } catch (err) {
        console.warn("thread/delete failed:", err);
        showAppToast("删除失败: " + String(err), "error");
      }
    },
    [activeThreadId, startNewThread, showAppToast, cleanupParentSideChats, requestThemedConfirm]
  );

  const handleRevealPath = useCallback(
    async (path: string, e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      try {
        await tauriInvoke("reveal_path_in_explorer", { path });
        showAppToast("✓ 已在系统文件管理器中打开文件夹", "info");
      } catch (err) {
        showAppToast(`打开文件夹失败: ${String(err)}`, "error");
      }
    },
    [showAppToast]
  );

  const activeThreadObj = useMemo<ThreadSummary | null>(() => {
    if (!activeThreadId) return null;
    const listed = threads.find((t) => t.id === activeThreadId);
    if (listed) return listed;
    const sub = childThreadsStore[activeThreadId];
    if (!sub) return null;
    return {
      id: sub.id,
      name: sub.name || sub.agentNickname || null,
      preview: sub.preview ?? null,
      cwd: sub.cwd ?? null,
      model: sub.model ?? null,
      reasoningEffort: sub.reasoningEffort ?? null,
      status: sub.status ?? undefined,
      source: sub.source,
      agentNickname: sub.agentNickname,
      agentRole: sub.agentRole,
      createdAt: sub.createdAtMs ?? undefined,
      updatedAt: sub.updatedAtMs ?? undefined,
      recencyAt: sub.recencyAtMs ?? null,
    };
  }, [threads, activeThreadId, childThreadsStore]);
  activeThreadCwdRef.current = activeThreadObj?.cwd || "";
  activeWorkspacePathRef.current = activeWorkspace?.path || "";

  const activeThreadProviderId = activeThreadId ? (activeThreadObj?.modelProvider?.trim() || null) : null;
  const activeModelListProvider = activeThreadId
    ? activeThreadProviderId && activeThreadProviderId !== modelProviderCatalog.defaultProviderId
      ? activeThreadProviderId
      : null
    : providerResolution.isTemporary
      ? providerResolution.effectiveProviderId
      : null;
  modelListProviderRef.current = activeModelListProvider;
  const lastFetchedModelListProviderRef = useRef<string | null>(null);
  useEffect(() => {
    if (!appServerStatus.connected) return;
    if (lastFetchedModelListProviderRef.current === activeModelListProvider) return;
    lastFetchedModelListProviderRef.current = activeModelListProvider;
    void refreshModels();
  }, [activeModelListProvider, appServerStatus.connected, refreshModels]);

  const openModelProviderSettings = useCallback(() => {
    setSettingsInitialSection("gateways");
    setActiveRoute("settings");
  }, []);

  useEffect(() => {
    if (!showGitMenu) return;
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (showGitMenu && !target?.closest(".project-branch-pill, .git-actions-menu")) {
        setShowGitMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setShowGitMenu(false);
        const trigger = document.querySelector<HTMLElement>(".main-top-navbar .project-branch-pill.clickable");
        if (trigger && trigger.isConnected) trigger.focus();
      }
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [showGitMenu]);

  const workbenchWorkspaceRoots = useMemo(() => {
    const cwd = activeWorkspace?.path;
    if (!cwd) return [];
    const groups = buildSidebarProjectGroups(workspaces, sidebarProjectMembership);
    const matches = activeThreadObj
      ? sidebarThreadProjects(activeThreadObj, groups, sidebarProjectMembership, workspaceHints)
      : !activeThreadId ? groups.filter(group => group.id === resolveNewThreadProject(null, sidebarProjectMembership, cwd)?.id) : [];
    return mergeHookRoots([cwd], matches.length === 1 ? matches[0].rootPaths : []);
  }, [activeWorkspace?.path, activeThreadObj, activeThreadId, workspaces, sidebarProjectMembership, workspaceHints]);

  const rememberWorkspaceFile = useCallback((workspace: string, path: string) => {
    const explicit = explicitFileScopeRef.current;
    const matchedRoot = explicit?.cwd === workspace && fileDedupeKey(explicit.path) === fileDedupeKey(path)
      ? explicit.root : workbenchWorkspaceRoots.some(root => fileDedupeKey(root) === fileDedupeKey(workspace))
        ? fileSearchRoot(path, workbenchWorkspaceRoots) : undefined;
    if (!matchedRoot) return;
    const root = fileDedupeKey(matchedRoot);
    const key = fileDedupeKey(path);
    if (key === root) return;
    const updatedAt = Date.now();
    setRecentFilesByWorkspace(current => {
      const previous = current[root] ?? [];
      return { ...current, [root]: [{ path, updatedAt }, ...previous.filter(file => fileDedupeKey(file.path) !== key)].slice(0, 10) };
    });
    if (isTauriRuntime()) void tauriInvoke("fs_record_recent_file_access", { root: matchedRoot, path, threadId: activeThreadId ?? "", updatedAt })
      .catch(error => console.warn("最近文件记录写入失败", error));
  }, [activeThreadId, workbenchWorkspaceRoots]);
  const searchScopeProjects = sidebarProjectMembership.localProjects?.filter(project =>
    project.rootPaths.some(root => fileDedupeKey(root) === fileDedupeKey(activeWorkspace?.path ?? "")) &&
    project.rootPaths.every(root => workbenchWorkspaceRoots.some(candidate => fileDedupeKey(root) === fileDedupeKey(candidate))));
  const searchChatProjects = useMemo(() => buildSidebarProjectGroups(workspaces, sidebarProjectMembership, sidebarProjectCatalog),
    [workspaces, sidebarProjectMembership, sidebarProjectCatalog]);
  const getChatProjectLabel = useCallback((thread: Pick<ThreadSummary, "id" | "cwd" | "projectId">) => {
    const project = sidebarThreadProjects(thread, searchChatProjects, sidebarProjectMembership, workspaceHints).find(group => group.entity);
    if (project) return project.label;
    const assignment = sidebarProjectMembership.workspaceProjectAssignments;
    const projectless = Object.prototype.hasOwnProperty.call(assignment, thread.id)
      ? assignment[thread.id] === null
      : sidebarProjectMembership.projectlessThreadIds.includes(thread.id) && !sidebarProjectMembership.threadProjectAssignments[thread.id];
    return projectless ? "" : undefined;
  }, [searchChatProjects, sidebarProjectMembership, workspaceHints]);

  const handleOpenQuickChat = useCallback(async () => {
    if (!isTauriRuntime()) {
      setShowPopoutModal(value => !value);
      return;
    }
    try { await tauriInvoke("quick_chat_toggle"); }
    catch (error) { showAppToast(`无法唤起独立聊天：${String(error)}`, "error"); }
  }, [showAppToast]);

  const quickChatContinueRef = useRef<(threadId: string) => void>(() => {});
  quickChatContinueRef.current = threadId => {
    if (activeThreadIdRef.current !== threadId) void selectThread(threadId);
    else setActiveRoute("thread");
    setComposerFocusRequest(request => request + 1);
  };
  useEffect(() => {
    if (isQuickChatWindow) return;
    if (isThreadWindow) return;
    let disposed = false;
    const subscription = tauriListen<{ threadId?: string }>("quick-chat:continue", payload => {
      if (!disposed && typeof payload?.threadId === "string" && payload.threadId.trim()) {
        quickChatContinueRef.current(payload.threadId);
      }
    });
    return () => { disposed = true; void subscription.then(unlisten => unlisten()); };
  }, [isQuickChatWindow]);

  // 快捷键动作绑定（每次渲染刷新，键盘监听器稳定注册一次）
  const dispatchComponentShortcut = (id: string) => !window.dispatchEvent(new CustomEvent("codex:keyboard-command", { detail: { id }, cancelable: true }));
  const requestWorkbenchShortcut = (id: string) => {
    const tabNavigation = id === "next-tab" || id === "previous-tab" || id.startsWith("focus-tab-");
    if (!tabNavigation && !activeWorkspace?.path) return false;
    if (tabNavigation && !showRightDrawer) return false;
    setShowRightDrawer(true);
    if (id === "toggle-file-tree") setInitialWorkbenchTab("files");
    else if (id.startsWith("git-")) setInitialWorkbenchTab("changes");
    setWorkbenchShortcutRequest({ id, requestId: ++workbenchShortcutSequence.current, cwd: activeWorkspace?.path || "", wasOpen: showRightDrawer });
    return true;
  };
  const sidebarShortcutThreadIds = () => {
    // The official command temporarily mounts collapsed sidebar content. Keep
    // collapsed sections intact, and restore the shell before the browser paints.
    if (sidebarCollapsed) flushSync(() => setSidebarCollapsed(false));
    try {
      const rows = Array.from(document.querySelectorAll<HTMLElement>(".codex-sidebar .sidebar-thread-row[data-thread-id]"));
      const visible = rows.filter(row => row.isConnected && row.getClientRects().length > 0
        && !row.closest('[inert], [hidden], [aria-hidden="true"]') && getComputedStyle(row).visibility !== "hidden")
        .map(row => row.dataset.threadId!).filter(id => threadsRef.current.some(thread => thread.id === id));
      return [...new Set(visible)];
    } finally {
      if (sidebarCollapsed) flushSync(() => setSidebarCollapsed(true));
    }
  };
  const selectAdjacentThread = (offset: number) => {
    const ids = sidebarShortcutThreadIds();
    if (!ids.length) return false;
    const index = ids.indexOf(activeThreadId || "");
    const target = ids[index < 0 ? (offset > 0 ? 0 : ids.length - 1) : index + offset];
    if (!target) return false;
    void selectThread(target);
    return true;
  };
  shortcutHandlersRef.current = {
    ...Object.fromEntries(Array.from({ length: 9 }, (_, index) => [`environment-action-${index + 1}`, () => environmentActionRunner.current?.(index) ?? false])),
    ...Object.fromEntries(SHORTCUTS.filter(shortcut => shortcut.id.startsWith("composer-") || shortcut.id.startsWith("approval-"))
      .map(shortcut => [shortcut.id, () => dispatchComponentShortcut(shortcut.id)])),
    ...Object.fromEntries(["toggle-file-tree", "git-commit", "git-create-pull-request", "git-create-draft-pull-request", "next-tab", "previous-tab",
      ...Array.from({ length: 9 }, (_, index) => `focus-tab-${index + 1}`)]
      .map(id => [id, () => requestWorkbenchShortcut(id)])),
    ...Object.fromEntries(Array.from({ length: 9 }, (_, index) => [`sidebar-thread-${index + 1}`, () => {
      const target = sidebarShortcutThreadIds()[index];
      if (!target) return false;
      void selectThread(target);
      return true;
    }])),
    "next-thread": () => selectAdjacentThread(1),
    "previous-thread": () => selectAdjacentThread(-1),
    "open-thread-new-window": () => { if (!activeThreadId) return false; void handleThreadMenuAction("open_new_window"); },
    "mark-thread-unread": () => {
      if (!activeThreadId || !isThreadReadState(activeThreadObj?.readState) || activeThreadObj.readState.firstUnread != null) return false;
      void handleSetThreadReadState(activeThreadId, activeThreadObj.readState.revision, true);
    },
    "delete-chat": () => { if (!activeThreadObj) return false; void handleDeleteThread(activeThreadObj, { stopPropagation() {} } as React.MouseEvent); },
    "copy-conversation-markdown": () => { if (!activeThreadId) return false; void handleThreadMenuAction("copy_markdown"); },
    "git-create-branch": () => {
      if (!activeWorkspace?.path || gitContextCwd !== activeWorkspace.path || !gitStatus?.branch) return false;
      void requestThemedPrompt({
        title: "新建分支",
        description: "输入新分支名称并立即创建检出。",
        placeholder: "例如：feat/my-branch",
        confirmLabel: "创建分支",
      }).then((name) => {
        if (name?.trim()) void handleCreateBranch(name.trim());
      });
    },
    ...Object.fromEntries(Array.from({ length: 6 }, (_, index) => [`recent-thread-${index + 1}`, () => {
      const target = threadsRef.current[index];
      if (target) void selectThread(target.id);
    }])),
    "open-recent-thread": (threadId?: any) => {
      if (threadId) void selectThread(String(threadId));
    },
    "new-chat": () => startNewThread(),
    "new-standalone-chat": () => { void startNewThread(undefined, undefined, true); },
    "open-model-picker": () => {
      const trigger = document.querySelector<HTMLButtonElement>(".model-effort-pill, .work-model-picker-trigger");
      if (trigger) {
        trigger.focus();
        if (trigger.getAttribute("aria-expanded") !== "true") trigger.click();
      }
    },
    "toggle-sidebar": () => { if (!isRailOnlyMainRoute(activeRouteRef.current)) setSidebarCollapsed((v) => !v); },
    "toggle-terminal": () => requestTerminalPanel("open-terminal"),
    "toggle-bottom-panel": () => requestTerminalPanel("toggle-bottom"),
    "toggle-changes": () => setShowRightDrawer((v) => !v),
    "zoom-in": () => { if (!dispatchImagePreviewZoom({ type: "step-zoom", delta: 1 })) return applyZoom(zoomRef.current + 0.1); },
    "zoom-out": () => { if (!dispatchImagePreviewZoom({ type: "step-zoom", delta: -1 })) return applyZoom(zoomRef.current - 0.1); },
    "zoom-reset": () => { if (!dispatchImagePreviewZoom({ type: "reset-zoom" })) return applyZoom(1); },
    "open-settings": () => {
      setSettingsInitialSection("general-settings");
      setActiveRoute((r) => (r === "settings" ? "home" : "settings"));
    },
    "show-keyboard-shortcuts": () => setShowKeyboardShortcuts((value) => !value),
    "command-palette": () => {
      setQuickSearchInitialQuery({ value: "" });
      setQuickSearchMode("root");
      setShowQuickSearch(true);
    },
    "command-palette-alt": () => {
      setQuickSearchInitialQuery({ value: "" });
      setQuickSearchMode("root");
      setShowQuickSearch(true);
    },
    "file-search": () => {
      const selection = showQuickSearch ? undefined : selectedFileSearchText();
      if (selection !== undefined) lastFileSearchSeed.current = selection;
      setQuickSearchInitialQuery({ value: lastFileSearchSeed.current });
      setQuickSearchMode("files");
      setShowQuickSearch(true);
    },
    "find-in-chat": () => {
      setShowFindBar(true);
      setFindBarFocusToken((token) => token + 1);
    },
    "rename-thread": () => {
      if (activeThreadObj) {
        setThreadTitleInput(
          activeThreadObj.name || activeThreadObj.preview || "本地聊天"
        );
        setEditingThreadTitle(true);
      }
    },
    "pin-thread": () => {
      if (activeThreadId) void handleTogglePinThread(activeThreadId);
    },
    "archive-thread": () => {
      if (activeThreadObj) void handleArchiveThread(activeThreadObj);
    },
    "fork-thread": () => void handleForkThread(),
    "open-review-tab": () => openWorkbenchTab("changes"),
    "open-review": () => setActiveRoute("review"),
    "open-side-chat": () => { void handleOpenSideChat(); },
    "focus-main-chat": () => focusMainChatOrApproval(),
    "focus-side-chat": () => focusActiveSideChat(),
    "copy-working-dir": () => { if (!activeWorkspace?.path) return false; void handleThreadMenuAction("copy_cwd"); },
    "copy-last-code-block": async () => {
      const blocks: string[] = [];
      for (const turn of turns) {
        for (const item of turn.items) {
          const text = extractTextFromItem(item);
          const regex = /```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)```/g;
          let m: RegExpExecArray | null;
          while ((m = regex.exec(text)) !== null) blocks.push(m[1]);
        }
      }
      const last = blocks[blocks.length - 1];
      if (last) {
        const copied = await copyTextToClipboard(last);
        showAppToast(copied ? "✓ 已复制最后一段代码块" : "复制最后一段代码块失败", copied ? "success" : "error");
      } else {
        showAppToast("当前会话没有代码块可复制", "info");
      }
    },
    escape: () => {
      const openPopovers = document.querySelectorAll<HTMLElement>("[popover]:popover-open");
      if (openPopovers.length > 0) {
        const innermost = openPopovers[openPopovers.length - 1];
        (innermost as any).hidePopover?.();
        return;
      }
      setFullAccessConfirmScope(null);
      setShowHomeProjectPopover(false);
      setAppshotPickerOpen(false);
      setShowQuickSearch(false);
      setShowGitMenu(false);
      setShowUsagePopover(false);
      setShowSessionParamsPopover(false);
      setShowExportPopover(false);
      setShowGoalModal(false);
      setShowPopoutModal(false);
      setShowFindBar(false);
    },
  };

  const zoomRef = useRef(1);
  const cycleTheme = useCallback(async () => {
    setSettingsInitialSection("appearance");
    setActiveRoute("settings");
  }, []);

  const applyZoom = useCallback(async (next: number) => {
    zoomRef.current = Math.min(3, Math.max(0.5, next));
    if ("__TAURI_INTERNALS__" in window) {
      const { getCurrentWebview } = await import("@tauri-apps/api/webview");
      await getCurrentWebview().setZoom(zoomRef.current);
    } else {
      (document.documentElement.style as any).zoom = String(zoomRef.current);
    }
    showAppToast(`界面缩放：${Math.round(zoomRef.current * 100)}%`, "info");
  }, [showAppToast]);

  const handleAppCommand = useCallback(async (command: string, payload?: any) => {
    if (keyboardState.capturing.current) return;
    if (command === "toggle-bottom-panel-launcher") {
      if (canShowBottomPanelLauncher && bottomPanelLauncherVisible !== null) {
        await saveBottomPanelLauncher(!bottomPanelLauncherVisible);
      }
      return;
    }
    const shortcutAction = shortcutHandlersRef.current[command];
    if (projectMoveConfirmation && (
      (typeof shortcutAction === "function" && !["zoom-in", "zoom-out", "zoom-reset"].includes(command)) ||
      ["open-workspace", "settings", "toggle-theme", "reload"].includes(command)
    )) return;
    if (shortcutAction) {
      if (keyboardShortcutsOpenRef.current && command !== "show-keyboard-shortcuts") return;
      runShortcutAction(command, payload);
      return;
    }
    if (command === "open-workspace") {
      await handlePickNewFolder();
      return;
    }
    if (command === "settings") {
      setSettingsInitialSection("general-settings");
      setActiveRoute("settings");
      return;
    }
    if (command === "toggle-theme") {
      await cycleTheme();
      return;
    }
    if (command === "reload") {
      window.location.reload();
      return;
    }
    if (command === "zoom-in" || command === "zoom-out" || command === "zoom-reset") {
      if (dispatchImagePreviewZoom(command === "zoom-reset" ? { type: "reset-zoom" } : { type: "step-zoom", delta: command === "zoom-in" ? 1 : -1 })) return;
      const next = command === "zoom-reset" ? 1 : zoomRef.current + (command === "zoom-in" ? 0.1 : -0.1);
      await applyZoom(next);
      return;
    }
    if (command === "toggle-fullscreen") {
      if (!("__TAURI_INTERNALS__" in window)) {
        showAppToast("全屏切换仅在桌面应用中可用", "info");
        return;
      }
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const appWindow = getCurrentWindow();
      await appWindow.setFullscreen(!(await appWindow.isFullscreen()));
      return;
    }
    if (command === "documentation") {
      if ("__TAURI_INTERNALS__" in window) {
        try {
          await tauriInvoke("open_help_link", { target: "guide" });
          return;
        } catch (error) {
          showAppToast(`无法打开帮助文档：${String(error)}`, "error");
          return;
        }
      }
      window.open("https://developers.openai.com/codex/", "_blank", "noopener,noreferrer");
      return;
    }
    if (command === "user-guide" || command === "changelog") {
      try {
        await tauriInvoke("open_help_link", { target: command === "user-guide" ? "guide" : "changelog" });
      } catch (error) {
        showAppToast(`无法打开帮助链接：${String(error)}`, "error");
      }
      return;
    }
    if (command === "open-config-toml") {
      let path = payload?.path as string | undefined;
      if (!path) {
        const config = await tauriInvoke<any>("config_read");
        path = config?.configPath;
      }
      if (path) {
        try { await tauriInvoke("open_path_external", { path }); }
        catch (error) { showAppToast(`无法打开 config.toml：${String(error)}`, "error"); }
      } else showAppToast("未找到 config.toml", "error");
      return;
    }
    if (command === "about") {
      showAppToast("Codex · Tauri v2 + React 19", "info");
      return;
    }
    if (command === "open") {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const appWindow = getCurrentWindow();
      await appWindow.show();
      await appWindow.setFocus();
      return;
    }
    if (command === "quit") {
      try {
        allowWindowCloseRef.current = true;
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        await getCurrentWindow().close();
      } catch (error) {
        allowWindowCloseRef.current = false;
        showAppToast(`无法关闭窗口：${String(error)}`, "error");
      }
      return;
    }
    if (command === "edit-unavailable") {
      showAppToast("当前焦点区域不支持此编辑操作", "info");
      return;
    }
    if (command === "window-unavailable") {
      showAppToast("窗口控制仅在桌面应用中可用", "info");
      return;
    }
    if (command === "window-command-error") {
      showAppToast("窗口控制操作失败，请稍后重试", "error");
      return;
    }
    if (typeof console !== "undefined") {
      console.warn("[App] unsupported command:", command);
    }
    showAppToast("暂不支持此操作", "info");
  }, [applyZoom, cycleTheme, handlePickNewFolder, showAppToast, projectMoveConfirmation, runShortcutAction,
    canShowBottomPanelLauncher, bottomPanelLauncherVisible, saveBottomPanelLauncher]);
  const appCommandRef = useRef(handleAppCommand);
  appCommandRef.current = handleAppCommand;

  useEffect(() => {
    if (isQuickChatWindow) return;
    let disposed = false;
    let offMenu: (() => void) | null = null;
    let offTray: (() => void) | null = null;
    (async () => {
      offMenu = await installNativeMenuHandler({
        "new-chat": (payload) => appCommandRef.current("new-chat", payload),
        "open-workspace": (payload) => appCommandRef.current("open-workspace", payload),
        settings: (payload) => appCommandRef.current("settings", payload),
        "toggle-sidebar": (payload) => appCommandRef.current("toggle-sidebar", payload),
        "toggle-terminal": (payload) => appCommandRef.current("toggle-terminal", payload),
        "toggle-bottom-panel": (payload) => appCommandRef.current("toggle-bottom-panel", payload),
        "toggle-bottom-panel-launcher": () => appCommandRef.current("toggle-bottom-panel-launcher"),
        "toggle-changes": (payload) => appCommandRef.current("toggle-changes", payload),
        "command-palette": (payload) => appCommandRef.current("command-palette", payload),
        "file-search": (payload) => appCommandRef.current("file-search", payload),
        "toggle-theme": (payload) => appCommandRef.current("toggle-theme", payload),
        reload: (payload) => appCommandRef.current("reload", payload),
        "zoom-in": (payload) => appCommandRef.current("zoom-in", payload),
        "zoom-out": (payload) => appCommandRef.current("zoom-out", payload),
        "zoom-reset": (payload) => appCommandRef.current("zoom-reset", payload),
        "toggle-fullscreen": (payload) => appCommandRef.current("toggle-fullscreen", payload),
        about: (payload) => appCommandRef.current("about", payload),
        "open-config-toml": (payload) => appCommandRef.current("open-config-toml", payload),
        quit: (payload) => appCommandRef.current("quit", payload),
      });
      if (!isThreadWindow) offTray = await installTrayHandler({
        click: () => appCommandRef.current("open"),
        open: () => appCommandRef.current("open"),
        "new-chat": () => appCommandRef.current("new-chat"),
        quit: () => appCommandRef.current("quit"),
      });
      if (disposed) {
        offMenu?.();
        offTray?.();
        offMenu = null;
        offTray = null;
      }
    })();
  return () => {
      disposed = true;
      offMenu?.();
      offTray?.();
    };
  }, []);

  const handleExportMarkdown = useCallback(() => {
    if (turns.length === 0) {
      showAppToast("当前会话暂无消息内容可导出", "info");
      return;
    }
    const threadTitle = activeThreadObj?.name || activeThreadObj?.preview || "Codex-Conversation";
    let md = `# ${threadTitle}\n\n`;
    md += `- **会话 ID**: \`${activeThreadId || "local"}\`\n`;
    md += `- **模型**: \`${selectedModelId}\`\n`;
    md += `- **导出时间**: ${new Date().toLocaleString()}\n`;
    if (activeWorkspace?.path) {
      md += `- **工作区**: \`${activeWorkspace.path}\`\n`;
    }
    md += `\n---\n\n`;

    turns.forEach((turn, idx) => {
      turn.items.forEach((item) => {
        if (item.type === "userMessage") {
          md += `### 👤 用户 (Turn ${idx + 1})\n\n${item.text || ""}\n\n`;
        } else if (item.type === "agentMessage") {
          md += `### 🤖 Codex (Turn ${idx + 1})\n\n${item.text || ""}\n\n`;
        } else if (item.type === "thought") {
          md += `<details><summary>💭 思考过程</summary>\n\n${item.text || ""}\n\n</details>\n\n`;
        } else if (item.type === "command") {
          const cmdStr = Array.isArray(item.command) ? item.command.join(" ") : item.command || "";
          md += `> 💻 **执行命令**: \`${cmdStr}\`\n`;
          if (item.stdout || item.aggregatedOutput) {
            md += `\`\`\`bash\n${item.stdout || item.aggregatedOutput}\n\`\`\`\n\n`;
          }
        } else if (item.type === "fileChange") {
          md += `> 📝 **修改文件**: \`${item.cwd || ""}\`\n\n`;
        }
      });
    });

    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${threadTitle.replace(/[/\\?%*:|"<>]/g, "_")}-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    setShowExportPopover(false);
    showAppToast("✓ 对话已成功导出为 Markdown 文件", "success");
  }, [turns, activeThreadObj, activeThreadId, selectedModelId, activeWorkspace, showAppToast]);

  const handleExportJson = useCallback(() => {
    if (turns.length === 0) {
      showAppToast("当前会话暂无消息内容可导出", "info");
      return;
    }
    const threadTitle = activeThreadObj?.name || activeThreadObj?.preview || "Codex-Conversation";
    const data = {
      threadId: activeThreadId,
      title: threadTitle,
      model: selectedModelName,
      reasoningEffort,
      workspace: activeWorkspace?.path,
      exportedAt: new Date().toISOString(),
      turns,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${threadTitle.replace(/[/\\?%*:|"<>]/g, "_")}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setShowExportPopover(false);
    showAppToast("✓ 对话已成功导出为 JSON 文件", "success");
  }, [turns, activeThreadObj, activeThreadId, selectedModelName, reasoningEffort, activeWorkspace, showAppToast]);

  const copyThreadText = useCallback(async (text: string, successMessage: string) => {
    const copied = await copyTextToClipboard(text);
    showAppToast(copied ? successMessage : "复制失败，请重试", copied ? "success" : "error");
    return copied;
  }, [showAppToast]);

  const handleCopyAllConversation = useCallback(async () => {
    if (turns.length === 0) {
      showAppToast("当前会话暂无消息内容", "info");
      return;
    }
    let fullText = "";
    turns.forEach((turn) => {
      turn.items.forEach((item) => {
        if (item.type === "userMessage") {
          fullText += `[用户]:\n${extractTextFromItem(item)}\n\n`;
        } else if (item.type === "agentMessage") {
          fullText += `[Codex]:\n${extractTextFromItem(item)}\n\n`;
        } else if (item.type === "command") {
          const cmdStr = Array.isArray(item.command) ? item.command.join(" ") : item.command || "";
          fullText += `[执行命令]: ${cmdStr}\n\n`;
        }
      });
    });
    if (await copyThreadText(fullText.trim(), "✓ 已复制全部对话内容到剪贴板")) {
      setShowExportPopover(false);
    }
  }, [turns, showAppToast, copyThreadText]);

  const resolveMarkdownFilePath = useCallback((filePath: string): string => {
    const trimmed = filePath.trim();
    const isAbsolute = /^(?:[a-zA-Z]:[\\/]|\\\\|\/)/.test(trimmed);
    const baseCwd = activeThreadCwdRef.current || activeWorkspacePathRef.current || "";
    return !isAbsolute && baseCwd ? joinFsPath(baseCwd, trimmed.replace(/^\.[\\/]/, "")) : trimmed;
  }, []);

  const handleOpenExternalFile = useCallback(
    async (filePath: string, line?: number, endLine?: number) => {
      const resolved = resolveMarkdownFilePath(filePath);
      if (!resolved) return;
      if (!isTauriRuntime()) {
        openPreviewFile(resolved, line, endLine);
        return;
      }
      try {
        await tauriInvoke("open_path_external", { path: resolved });
      } catch (err) {
        showAppToast(`在外部打开文件失败: ${String(err)}`, "error");
      }
    },
    [resolveMarkdownFilePath, openPreviewFile, showAppToast]
  );

  const handleRevealFileInExplorer = useCallback(
    (filePath: string) => {
      const resolved = resolveMarkdownFilePath(filePath);
      if (!resolved) return;
      void handleRevealPath(resolved);
    },
    [resolveMarkdownFilePath, handleRevealPath]
  );

  const handleReadFileContents = useCallback(
    async (filePath: string): Promise<string | null> => {
      const resolved = resolveMarkdownFilePath(filePath);
      if (!resolved || !isTauriRuntime()) return null;
      try {
        const res = await tauriInvoke<{ isBinary?: boolean; content?: string | null }>("fs_read_preview", {
          path: resolved,
          maxBytes: 262144,
        });
        if (res && !res.isBinary && typeof res.content === "string") {
          return res.content;
        }
        return null;
      } catch {
        return null;
      }
    },
    [resolveMarkdownFilePath]
  );

  const handleOpenExternalUrl = useCallback(
    (url: string) => {
      const trimmed = url.trim();
      if (!/^https?:\/\//i.test(trimmed)) return;
      if (isTauriRuntime() && /^https:\/\//i.test(trimmed)) {
        void tauriInvoke("review_link_open", { url: trimmed }).catch(() => {
          window.open(trimmed, "_blank", "noopener,noreferrer");
        });
        return;
      }
      window.open(trimmed, "_blank", "noopener,noreferrer");
    },
    []
  );

  const handleCopyLastCodeBlock = useCallback(async () => {
    const code = extractLastCodeBlockFromTurns(turnsRef.current);
    if (code === null) {
      showAppToast("当前会话暂无可复制的代码块", "info");
      return false;
    }
    return await copyThreadText(code, "✓ 已复制最后一个代码块");
  }, [copyThreadText, showAppToast]);

  const handleClearCurrentThread = useCallback(async () => {
    if (turns.length === 0) return;
    const ok = await requestThemedConfirm({
      title: "清空当前会话",
      description: "确定要清空当前会话的消息内容并重置为新对话吗？",
      confirmLabel: "清空并重置",
    });
    if (!ok) return;
    setShowExportPopover(false);
    startNewThread();
    showAppToast("✓ 已重置并开启全新会话", "info");
  }, [turns.length, startNewThread, showAppToast, requestThemedConfirm]);

  const handleClearWorkspace = useCallback(() => {
    if (activeRouteRef.current === "home" && !activeThreadIdRef.current) {
      pendingNewThreadProjectRef.current = null;
      pendingProjectlessRef.current = true;
      setShowHomeProjectPopover(false);
      setHomeProjectlessTick(n => n + 1);
      persistHomeProjectless(true);
      return;
    }
    void startNewThread(undefined, undefined, true);
  }, [startNewThread, persistHomeProjectless]);

  const handleResetModelToDefault = useCallback(() => {
    const defaultModel = getDefaultModel(models, modelSelection.eligibilityContext);
    if (!defaultModel) return;
    const defaultEffort = defaultModel.defaultReasoningEffort ?? null;
    if (modelSelection.selectConfiguration) {
      void modelSelection.selectConfiguration(
        {
          model: defaultModel.model || defaultModel.id,
          reasoningEffort: defaultEffort,
          serviceTier: null,
        },
        true,
      );
    } else {
      handleSelectComposerModel(defaultModel.id, true);
      if (defaultEffort) setReasoningEffort(defaultEffort);
      if (fastMode) void toggleFastMode();
    }
  }, [models, modelSelection, handleSelectComposerModel, setReasoningEffort, fastMode, toggleFastMode]);

  const handleOpenMcpSubmenu = useCallback(() => {
    const activeCwd = activeThreadObj?.cwd || activeWorkspace?.path || null;
    setMcpSubmenuState((prev) => ({ ...prev, loading: true, error: null }));
    void fetchMcpServerStatusList(callAppServer, undefined, {
      mergeConfigRead: true,
      cwd: activeCwd,
    })
      .then((servers) => {
        setMcpSubmenuState({ servers, loading: false, error: null });
      })
      .catch((err) => {
        setMcpSubmenuState({
          servers: [],
          loading: false,
          error: err instanceof Error ? err.message : String(err),
        });
      });
  }, [activeThreadObj?.cwd, activeWorkspace?.path]);

  const threadAutoReviewDenials = useMemo<AutoReviewDenialItem[]>(() => {
    const approvedSet = new Set(approvedDenialIds);
    const out: AutoReviewDenialItem[] = [];
    for (const turn of turns) {
      for (const item of turn.items) {
        if (item.type !== "patchAutoReviewDenial") continue;
        const id = String(item.id || item.targetItemId || `${turn.id}:${out.length}`);
        if (approvedSet.has(id)) continue;
        out.push({
          id,
          title: String(item.title || item.actionLabel || item.targetItemId || "自动审查驳回操作"),
          rationale: typeof item.rationale === "string" ? item.rationale : typeof item.reason === "string" ? item.reason : null,
          event: item.event ?? item,
        });
      }
    }
    return out;
  }, [turns, approvedDenialIds]);

  const handleSlashAction = useCallback((action: string, payload?: Record<string, unknown>) => {
    if (isQuickChatWindow && ![
      "open_goal_dialog", "toggle_plan", "toggle_fast", "toggle_worktree", "new_chat",
      "compact_thread", "compact", "show_status", "status", "open_feedback", "feedback",
      "approve_recent_denial", "autoreview",
    ].includes(action)) {
      showAppToast("此操作需要在主窗口中执行，请先回到主窗口。", "info");
      return;
    }

    if (action === "open_model_picker" || action === "open_reasoning_picker") {
      shortcutHandlersRef.current["open-model-picker"]?.();
      return;
    }

    if (action === "reset_to_home") {
      const reset = () => {
        retireAppshotCapture(appshotScope);
        setScopedAppshots(appshotScope, []);
        setPromptInput("");
        setAttachedFiles([]);
        setActiveRoute("home");
        showAppToast("已返回主页空白草稿", "info");
      };
      if (personalizationNavigationGuardRef.current?.(reset) !== false) reset();
      return;
    }

    const activeCwd = activeThreadObj?.cwd || activeWorkspace?.path || null;
    void executeSlashCommand(
      action,
      {
        threadId: activeThreadId,
        workspaceRoot: activeCwd,
        hasGitRepo: Boolean(gitStatus?.isGitRepo),
        isStreaming,
        isSideChat: false,
        placement: "main",
        hasMaterializedTurns: turns.length > 0,
        isArchivedThread: activeThreadIsArchived,
        cloudActive: isCloudChatRoute || homeCloud.active,
        chatgptMode: activeRoute === "chatgpt-thread",
        planMode,
        fastMode,
        useWorktree,
        selectedModelId,
        reasoningEffort,
        shareAvailable,
        ideBridgeConnected: false,
        sketchSupported: false,
        feedbackSupported: true,
        defaultBranch: gitStatus?.defaultBranch ?? "main",
      },
      {
        callAppServer,
        showToast: (message, kind) => showAppToast(message, kind ?? "info"),
        fileExists: async (filePath) => {
          try {
            await fsGetMetadata(filePath);
            return true;
          } catch {
            try {
              await tauriInvoke("fs_read_preview", { path: filePath, maxBytes: 16 });
              return true;
            } catch {
              return false;
            }
          }
        },
        submitPrompt: async (prompt) => {
          await handleSendMessage(prompt);
        },
        startCodeReview: async (req) => {
          await handleStartCodeReview(req);
        },
        togglePlanMode: async () => {
          await handleTogglePlanMode();
        },
        toggleFastMode: async () => {
          await toggleFastMode();
        },
        setUseWorktree: (next) => {
          setUseWorktree(next);
        },
        selectModel: (modelId, useDefault) => {
          handleSelectComposerModel(modelId, Boolean(useDefault));
        },
        selectReasoningEffort: (effort) => {
          setReasoningEffort(effort);
        },
        selectWorkspace: (workspacePath) => {
          if (workspacePath) void handleSelectWorkspace(workspacePath);
          else handleClearWorkspace();
        },
        startNewThread: (opts) => {
          void startNewThread(undefined, undefined, Boolean(opts?.standalone));
        },
        forkThread: async (forkMode) => {
          await handleForkThread(undefined, forkMode);
        },
        openStatusDialog: () => {
          setShowStatusDialog(true);
          void refreshRateLimits();
        },
        openMemoriesDialog: () => {
          setShowMemoriesDialog(true);
        },
        openGoalDialog: () => {
          setShowGoalModal(true);
        },
        openFeedbackDialog: () => {
          setShowFeedbackDialog(true);
        },
        openSideChat: (initialPrompt) => {
          void handleOpenSideChat(initialPrompt, {
            autoSubmit: Boolean(initialPrompt?.trim()),
            allowRollback: true,
          });
        },
        openUsageSettings: () => {
          setSettingsInitialSection("usage");
          setActiveRoute("settings");
        },
        togglePet: () => {
          handleToggleInAppPet(!petVisible);
        },
        openShareDialog: () => {
          if (shareAvailable && activeThreadId) setShareThreadId(activeThreadId);
        },
        toggleThreadPin: () => {
          if (activeThreadId) handleTogglePinThread(activeThreadId);
        },
        archiveThread: async () => {
          if (activeThreadObj) await handleArchiveThread(activeThreadObj);
        },
        openRenameDialog: () => {
          if (activeThreadObj) {
            setThreadTitleInput(activeThreadObj.name || activeThreadObj.preview || "本地聊天");
            setEditingThreadTitle(true);
          }
        },
        confirmDeleteThread: () =>
          requestThemedConfirm({
            title: SIDE_CHAT_COPY.deleteParentDialogTitle,
            description: `“${activeThreadObj?.name || activeThreadObj?.preview || activeThreadId || ""}”\n${SIDE_CHAT_COPY.deleteParentDialogDescription}`,
            confirmLabel: "删除聊天",
          }),
        deleteThread: async (threadId) => {
          const cascade = await deleteThreadWithAttachedSideChats(threadId);
          if (!cascade.deletedParent) {
            showAppToast(
              cascade.errorMessage || SIDE_CHAT_COPY.attachedDeletionIncomplete,
              "error",
            );
            return;
          }
          cleanupParentSideChats(threadId);
          refreshThreadsGenerationRef.current += 1;
          activitySessionRef.current = excludeActivityThreads(activitySessionRef.current, [threadId]);
          setThreads((prev) => prev.filter((t) => t.id !== threadId));
          setPinnedThreadIds((prev) => prev.filter((id) => id !== threadId));
          showAppToast("✓ 聊天已彻底删除", "success");
          if (activeThreadIdRef.current === threadId) {
            startNewThread();
          }
        },
        insertComposerText: (text) => {
          setPromptInput(text);
          composerTextareaRef.current?.focus();
        },
        onDenialApproved: (denialId) => {
          setApprovedDenialIds((prev) => (prev.includes(denialId) ? prev : [...prev, denialId]));
        },
      },
      (payload ?? {}) as any,
    );
  }, [
    isQuickChatWindow,
    activeThreadObj,
    activeWorkspace,
    activeThreadId,
    gitStatus,
    isStreaming,
    planMode,
    fastMode,
    useWorktree,
    selectedModelId,
    reasoningEffort,
    shareAvailable,
    showAppToast,
    handleSendMessage,
    handleStartCodeReview,
    handleTogglePlanMode,
    toggleFastMode,
    handleSelectComposerModel,
    setReasoningEffort,
    handleSelectWorkspace,
    handleClearWorkspace,
    startNewThread,
    handleForkThread,
    refreshRateLimits,
    handleOpenSideChat,
    handleToggleInAppPet,
    petVisible,
    handleTogglePinThread,
    handleArchiveThread,
    setPromptInput,
    setAttachedFiles,
    setActiveRoute,
    appshotScope,
    retireAppshotCapture,
    setScopedAppshots,
    turns.length,
    activeThreadIsArchived,
    isCloudChatRoute,
    homeCloud.active,
    activeRoute,
    cleanupParentSideChats,
    requestThemedConfirm,
  ]);

  const unreadInboxCount = useMemo(
    () => inboxItems.filter((i) => !i.read).length,
    [inboxItems]
  );
  const activityScope = JSON.stringify([modelAccountIdentity, appServerStatus.connected,
    appServerStatus.binaryPath, appServerStatus.appServerVersion, appServerStatus.userAgent]);
  activityScopeRef.current = activityScope;
  useEffect(() => {
    if (!isTauriRuntime() || isQuickChatWindow) return;
    let request = 0;
    let disposed = false;
    const refresh = async () => {
      const current = ++request;
      try {
        const status = await getSchedulerStatus();
        if (!disposed && current === request && activityScopeRef.current === activityScope && status.activityThreadIds !== null) {
          setActivityScheduleCatalog({
            scope: activityScope, ids: new Set(status.activityThreadIds),
            unread: status.activityUnreadThreadIds == null ? null : new Set(status.activityUnreadThreadIds),
          });
        }
      } catch {
        // Keep the last confirmed catalog for this scope.
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [activityScope, activityScheduleRevision, isQuickChatWindow]);
  const activityScheduleIds = activityScheduleCatalog?.scope === activityScope ? activityScheduleCatalog.ids : null;
  const activityScheduleUnread = activityScheduleCatalog?.scope === activityScope ? activityScheduleCatalog.unread : null;
  activityScheduleIdsRef.current = activityScheduleIds;
  activityScheduleUnreadRef.current = activityScheduleUnread;
  const activityHiddenScheduled = activityScheduledVisible ? null : activityScheduleIds;
  const activityAttentionCount = useMemo(
    () => threads.filter(thread => !activityHiddenScheduled?.has(thread.id) && threadNeedsAttention(thread, activityScheduleUnread)).length,
    [threads, activityHiddenScheduled, activityScheduleUnread]
  );
  const activityPins = useMemo(() => new Set(activityPinnedVisible ? pinnedThreadIds : []), [activityPinnedVisible, pinnedThreadIds]);
  const activityExclusions = useMemo(() => activityHiddenScheduled
    ? new Set([...activityPins, ...activityHiddenScheduled]) : activityPins, [activityPins, activityHiddenScheduled]);
  activityExclusionsRef.current = activityExclusions;
  const activitySnapshot = useMemo(() => activitySession?.scope === activityScope
    ? mergeActivitySession(activitySession, threads, activityExclusions, activityScheduleUnread) : null,
  [activitySession, activityScope, threads, activityExclusions, activityScheduleUnread]);
  activitySessionRef.current = activitySnapshot;
  const activityOnly = activitySnapshot !== null;
  useEffect(() => {
    if (activitySession !== activitySnapshot) setActivitySession(current => current === activitySession ? activitySnapshot : current);
  }, [activitySession, activitySnapshot]);
  const activityThreadIds = useMemo(() => activityPriorityVisible
    ? activitySnapshot?.threadIds.filter(id => !activityExclusions.has(id)) ?? [] : [],
  [activitySnapshot, activityPriorityVisible, activityExclusions]);
  useEffect(() => {
    if (!activityOnly) return;
    let timer: number;
    const updateDay = () => {
      const day = new Date();
      setActivityCalendarDay(day.setHours(0, 0, 0, 0));
      day.setDate(day.getDate() + 1);
      timer = window.setTimeout(updateDay, day.getTime() - Date.now());
    };
    updateDay();
    return () => window.clearTimeout(timer);
  }, [activityOnly]);
  const activityHistory = useMemo(() => activitySnapshot
    ? activityRecentGroups(activitySnapshot, threads, activityCalendarDay || Date.now(), activityPriorityVisible, activityExclusions) : [],
  [activitySnapshot, threads, activityCalendarDay, activityPriorityVisible, activityExclusions]);
  const toggleActivity = useCallback(() => {
    const generation = ++activityGenerationRef.current;
    if (activitySessionRef.current) {
      activitySessionRef.current = null;
      setActivitySession(null);
      return;
    }
    const scope = activityScopeRef.current;
    const apply = () => {
      if (generation !== activityGenerationRef.current || scope !== activityScopeRef.current) return;
      const session = beginActivitySession(threadsRef.current, scope, Date.now(), activityExclusionsRef.current, activityScheduleUnreadRef.current);
      activitySessionRef.current = session;
      setActivitySession(session);
    };
    if (personalizationNavigationGuardRef.current?.(apply) !== false) apply();
  }, []);
  const loadMoreActivity = useCallback(() => {
    setActivitySession(current => current?.scope === activityScopeRef.current
      ? { ...current, visibleCount: current.visibleCount + 10 } : current);
  }, []);
  const clearReadActivity = useCallback(() => {
    const session = activitySessionRef.current;
    if (!session || session.scope !== activityScopeRef.current || !activityPriorityVisibleRef.current) return;
    const cleared = clearReadActivityThreads(session, threadsRef.current, activityExclusionsRef.current, activityScheduleUnreadRef.current);
    if (cleared === session) return;
    activitySessionRef.current = cleared;
    setActivitySession(cleared);
  }, []);
  const canClearReadActivity = useMemo(() => {
    const ids = new Set(activityThreadIds);
    return ids.size > 0 && threads.some(thread => ids.has(thread.id) && !threadHasActivity(thread, activityScheduleUnread));
  }, [activityThreadIds, threads, activityScheduleUnread]);
  useEffect(() => {
    setActivityArchive(null);
    threadListRestoreRef.current = null;
  }, [activityScope, activityOnly]);
  const openActivityArchive = useCallback(() => {
    const session = activitySessionRef.current;
    if (!session || session.scope !== activityScopeRef.current || !activityPriorityVisibleRef.current) return;
    const byId = new Map(threadsRef.current.map(thread => [thread.id, thread]));
    const targets = session.threadIds.flatMap(id => {
      if (activityExclusionsRef.current.has(id)) return [];
      const thread = byId.get(id);
      return thread ? [thread] : [];
    });
    if (targets.length) setActivityArchive({ scope: session.scope, generation: activityGenerationRef.current, targets });
  }, []);
  const confirmActivityArchive = useCallback(async (selection: NonNullable<typeof activityArchive>) => {
    const isCurrent = () => selection.scope === activityScopeRef.current;
    const sameSession = () => isCurrent() && selection.generation === activityGenerationRef.current &&
      activitySessionRef.current?.scope === selection.scope;
    if (!sameSession() || !activityPriorityVisibleRef.current) return;
    if (archiveMutationPendingRef.current || pinMutationPendingRef.current) throw Error("聊天操作正在进行");
    archiveMutationPendingRef.current = true;
    try {
      const originalOrder = activitySessionRef.current?.threadIds ?? [];
      const archived: ProjectArchiveUndo[] = [];
      let localStateError = false;
      for (const target of selection.targets) {
        if (!sameSession() || !activityPriorityVisibleRef.current) break;
        if (activityExclusionsRef.current.has(target.id) || !activitySessionRef.current?.threadIds.includes(target.id)) continue;
        const latest = threadsRef.current.find(thread => thread.id === target.id);
        if (!latest || (activityThreadIsRunning(latest) && !activityThreadIsRunning(target))) continue;
        try {
          const receipt = await archiveLocalThread(latest, isCurrent);
          if (!isCurrent()) return;
          archived.push({ thread: latest, pinPlacement: receipt.pinPlacement });
          localStateError ||= receipt.localStateError;
        } catch {
          // Only a confirmed archive is counted or offered for undo.
        }
      }
      if (!isCurrent()) return;
      setActivityArchive(current => current === selection ? null : current);
      if (archived.some(({ thread }) => thread.id === activeThreadIdRef.current)) startNewThread();
      const failed = selection.targets.length - archived.length;
      const message = `已归档 ${archived.length} 个优先聊天${failed ? `；${failed} 个无法归档` : ""}`;
      showAppToast(message + (localStateError ? "。本地状态未能保存。" : ""),
        failed || localStateError ? "error" : "success", archived.length ? {
          label: "撤销", onClick: () => {
            void undoProjectArchive(archived, isCurrent, (ids, list) => {
              const session = activitySessionRef.current;
              if (!session || !sameSession()) return;
              const restored = restoreActivityThreads(session, originalOrder, ids, list);
              if (restored === session) return;
              activitySessionRef.current = restored;
              setActivitySession(restored);
            });
          },
        } : undefined);
      if (failed) void refreshThreads();
    } finally {
      archiveMutationPendingRef.current = false;
    }
  }, [archiveLocalThread, refreshThreads, showAppToast, startNewThread, undoProjectArchive]);
  const markAllThreadsRead = useCallback(async () => {
    const session = activitySessionRef.current;
    if (!session || !activityPriorityVisibleRef.current) return;
    const generation = activityGenerationRef.current;
    const through = Date.now();
    const ids = new Set(session.threadIds);
    const unread = threadsRef.current.filter(thread => ids.has(thread.id) && !activityExclusionsRef.current.has(thread.id) &&
      activityCanMarkRead(thread, activityScheduleIdsRef.current, activityScheduleUnreadRef.current));
    const scheduled = new Set(unread.filter(thread => activityScheduleIdsRef.current?.has(thread.id)).map(thread => thread.id));
    const current = (id: string) => activityPriorityVisibleRef.current && generation === activityGenerationRef.current && session.scope === activityScopeRef.current &&
      !activityExclusionsRef.current.has(id) && Boolean(activityScheduleIdsRef.current?.has(id)) === scheduled.has(id) &&
      activitySessionRef.current?.threadIds.includes(id);
    const scheduledRead = scheduled.size ? markScheduledActivityRead([...scheduled], through, session.scope) : null;
    let attempted = false;
    await Promise.all(unread.map(async thread => {
      if (scheduled.has(thread.id) && !(await scheduledRead)) return;
      if (!isThreadReadState(thread.readState) || thread.readState.firstUnread == null) return;
      if (!current(thread.id) || readStateWritesRef.current.has(thread.id)) return;
      readStateWritesRef.current.add(thread.id);
      attempted = true;
      try {
        const latest = await callAppServer<any>("thread/read", { threadId: thread.id, includeTurns: false });
        if (!current(thread.id) || !isThreadReadState(latest?.readState) || latest.readState.firstUnread == null) return;
        const result = await callAppServer<any>("thread/readState/update", {
          threadId: thread.id, expectedRevision: latest.readState.revision, operation: { type: "read" },
        });
        if (!isThreadReadState(result?.readState)) throw new Error("服务未返回有效会话已读状态");
      } catch (error) {
        if (current(thread.id)) showAppToast(`更新会话已读状态失败：${String(error)}`, "error");
      } finally {
        readStateWritesRef.current.delete(thread.id);
      }
    }));
    if (attempted && session.scope === activityScopeRef.current) await refreshThreads();
  }, [markScheduledActivityRead, refreshThreads, showAppToast]);

  const moveThreadToProject = useCallback(async (threadId: string, targetProjectId: string | null) => {
    if (!threadId || projectMoveBusy) return;
    const target = (sidebarProjectMembership.localProjects || [])
      .find((project) => project.serverProjectId === targetProjectId);
    const projectName = targetProjectId === null ? "聊天" : target?.name;
    if (targetProjectId !== null && !projectName) {
      showAppToast("目标项目当前不可用，请刷新后重试。", "error");
      return;
    }

    setProjectMoveBusy(true);
    try {
      const plan = await tauriInvoke<any>("thread_project_move_prepare", {
        threadId,
        targetProjectId,
      });
      if (plan.requiresConfirmation) {
        setProjectMoveConfirmation({
          threadId,
          targetProjectId,
          projectName: projectName!,
          plan,
        });
        return;
      }
      const result = await tauriInvoke<any>("thread_project_move_commit", {
        threadId,
        targetProjectId,
        plan,
        confirmMissingSources: false,
      });
      if (result.projectMembership) setSidebarProjectMembership(result.projectMembership);
      await refreshThreads();
      showAppToast(`已将会话移至「${projectName}」`, "success");
    } catch (error) {
      showAppToast(`移动会话失败：${String(error)}`, "error");
    } finally {
      setProjectMoveBusy(false);
    }
  }, [
    projectMoveBusy,
    sidebarProjectMembership.localProjects,
    refreshThreads,
    showAppToast,
  ]);

  const showWorkspaceOpenError = useCallback((message: string) => showAppToast(message, "error"), [showAppToast]);
  const workspaceOpenTargets = useWorkspaceOpenTargets({
    threadId: activeThreadId,
    cwd: activeWorkspace?.path,
    onError: showWorkspaceOpenError,
  });
  const threadMenuItems: ThreadActionItem[] = useMemo(() => {
    const pinned = !!(activeThreadId && pinnedThreadIds.includes(activeThreadId));
    const readState = activeThreadObj?.readState;
    const isUnread = isThreadReadState(readState) && readState.firstUnread != null;
    const moveTargets: ThreadActionItem[] = (sidebarProjectMembership.localProjects || [])
      .filter((project) => project.serverProjectId)
      .map((project) => ({
        id: `move_project:${project.id}`,
        label: project.name,
      }));
    moveTargets.push({ id: "move_project:__chats__", label: "聊天" });
    return [
      {
        id: "rename_thread",
        label: "重命名",
        icon: <PencilIcon size={14} />,
        hint: effectiveBindings("rename-thread", keyboardState.bindings, keyboardState.primaryNumberShortcutTarget).join(" / "),
      },
      {
        id: "move_thread_project",
        label: "移至项目",
        icon: <FolderIcon size={14} />,
        separatorBefore: true,
        disabled: projectMoveBusy || !activeThreadId,
        children: moveTargets,
      },
      {
        id: "find_in_chat",
        label: "在会话中查找",
        icon: <SearchIcon size={14} />,
        hint: effectiveBindings("find-in-chat", keyboardState.bindings, keyboardState.primaryNumberShortcutTarget).join(" / "),
      },
      ...(isThreadReadState(readState) ? [{
        id: "mark_unread",
        label: isUnread ? "标记为已读" : "标记为未读",
        icon: <BellIcon size={14} />,
      }] : []),
      {
        id: "toggle_thread_pin",
        label: pinned ? "取消置顶" : "置顶",
        icon: <PinIcon size={14} />,
        hint: effectiveBindings("pin-thread", keyboardState.bindings, keyboardState.primaryNumberShortcutTarget).join(" / "),
      },
      {
        id: "new_side_chat",
        label: "新建侧边聊天",
        disabled: !canOpenSideChat,
        icon: <MessagePlusIcon size={14} />,
        hint: effectiveBindings("open-side-chat", keyboardState.bindings, keyboardState.primaryNumberShortcutTarget).join(" / "),
        separatorBefore: true,
      },
      {
        id: "fork_menu",
        label: "创建聊天分支",
        icon: <ForkIcon size={14} />,
        children: [
          { id: "fork_current", label: "创建聊天分支" },
          { id: "fork_same_worktree", label: "在同一工作树中创建聊天分支" },
          { id: "fork_new_worktree", label: "在新工作树中创建聊天分支" },
        ],
      },
      {
        id: "schedule_task",
        label: "添加计划任务…",
        icon: <ClockIcon size={14} />,
      },
      {
        id: "share_thread",
        label: "分享",
        disabled: !shareAvailable || !activeThreadId,
        icon: <ShareIcon size={14} />,
        separatorBefore: true,
      },
      {
        id: "copy_menu",
        label: "复制",
        icon: <CopyIcon size={14} />,
        children: [
          { id: "copy_markdown", label: "复制为 Markdown", hint: effectiveBindings("copy-conversation-markdown", keyboardState.bindings, keyboardState.primaryNumberShortcutTarget).join(" / ") },
          { id: "copy_last_code", label: "复制最后一段代码", hint: effectiveBindings("copy-last-code-block", keyboardState.bindings, keyboardState.primaryNumberShortcutTarget).join(" / ") },
          { id: "copy_cwd", label: "复制工作目录" },
          { id: "copy_deeplink", label: "复制深度链接" },
        ],
      },
      {
        id: "open_new_window",
        label: "在新窗口中打开",
        disabled: !activeThreadId,
        icon: <ExternalWindowIcon size={14} />,
        separatorBefore: true,
      },
      ...(workspaceOpenTargets.items ? [{
        id: "open_with_menu",
        label: "打开方式",
        icon: <OpenWithIcon size={14} />,
        children: workspaceOpenTargets.items,
      }] : []),
      {
        id: "archive_thread",
        label: "归档",
        icon: <ArchiveIcon size={14} />,
        hint: effectiveBindings("archive-thread", keyboardState.bindings, keyboardState.primaryNumberShortcutTarget).join(" / "),
        separatorBefore: true,
      },
    ];
  }, [
    activeThreadId,
    shareAvailable,
    pinnedThreadIds,
    activeThreadObj?.readState,
    sidebarProjectMembership.localProjects,
    projectMoveBusy,
    workspaceOpenTargets.items,
    keyboardState.bindings,
    keyboardState.primaryNumberShortcutTarget,
    canOpenSideChat,
  ]);

  const handleThreadMenuAction = useCallback(
    async (id: string) => {
      try {
        if (id.startsWith("move_project:")) {
          const projectId = id.slice("move_project:".length);
          const targetProject = (sidebarProjectMembership.localProjects || [])
            .find((project) => project.id === projectId);
          if (projectId !== "__chats__" && !targetProject?.serverProjectId) {
            showAppToast("目标项目当前不可用，请刷新后重试。", "error");
            return;
          }
          const targetProjectId = projectId === "__chats__"
            ? null
            : targetProject!.serverProjectId!;
          await moveThreadToProject(activeThreadId!, targetProjectId);
        } else if (id === "rename_thread") {
          if (activeThreadId) {
            setThreadTitleInput(
              activeThreadObj?.name || activeThreadObj?.preview || "本地聊天"
            );
            setEditingThreadTitle(true);
          }
        } else if (id === "find_in_chat") {
          setShowFindBar(true);
        } else if (id === "mark_unread") {
          if (activeThreadId && isThreadReadState(activeThreadObj?.readState)) {
            await handleSetThreadReadState(activeThreadId, activeThreadObj.readState.revision,
              activeThreadObj.readState.firstUnread == null);
          }
        } else if (id === "toggle_thread_pin") {
          if (activeThreadId) {
            await handleTogglePinThread(activeThreadId);
            setPinnedSummaryVisible((v) => !v);
          }
        } else if (id === "new_side_chat") {
          await handleOpenSideChat();
        } else if (id === "fork_current" || id === "fork_thread") {
          await handleForkThread();
        } else if (id === "fork_same_worktree") {
          await handleForkThread(undefined, "local");
        } else if (id === "fork_new_worktree") {
          await handleForkThread(undefined, "worktree");
        } else if (id === "schedule_task") {
          setActiveRoute("scheduled");
        } else if (id === "share_thread") {
          if (shareAvailable && activeThreadId) setShareThreadId(activeThreadId);
        } else if (id === "copy_markdown") {
          const md = turns
            .map((t) => {
              const text = t.items.map(extractTextFromItem).filter(Boolean).join("\n");
              return text ? `${text}\n` : "";
            })
            .join("\n");
          const copied = await copyTextToClipboard(md);
          showAppToast(copied ? "✓ 已复制会话 Markdown 到剪贴板" : "复制会话 Markdown 失败", copied ? "success" : "error");
        } else if (id === "copy_last_code") {
          shortcutHandlersRef.current["copy-last-code-block"]?.();
        } else if (id === "copy_cwd") {
          if (activeWorkspace?.path) {
            const copied = await copyTextToClipboard(activeWorkspace.path);
            showAppToast(copied ? "✓ 已复制工作目录路径" : "复制工作目录路径失败", copied ? "success" : "error");
          }
        } else if (id === "copy_deeplink") {
          if (!activeThreadId) return;
          const copied = await copyTextToClipboard(`codex://threads/${activeThreadId}`);
          showAppToast(copied ? "已复制会话深层链接" : "复制会话深层链接失败", copied ? "success" : "error");
        } else if (id === "open_new_window") {
          if (!activeThreadId) return;
          await tauriInvoke("open_thread_window", { threadId: activeThreadId });
        } else if (id.startsWith("open_target:")) {
          await workspaceOpenTargets.openTarget(id.slice("open_target:".length));
        } else if (id === "archive_thread") {
          if (activeThreadObj) await handleArchiveThread(activeThreadObj);
        }
      } catch (e: any) {
        showAppToast(`操作失败：${e?.message || e}`, "error");
      }
    },
    [
      activeThreadId,
      shareAvailable,
      activeThreadObj,
      activeWorkspace,
      handleForkThread,
      handleTogglePinThread,
      handleArchiveThread,
      startNewThread,
      turns,
      showAppToast,
      handleSetThreadReadState,
      sidebarProjectMembership.localProjects,
      moveThreadToProject,
      workspaceOpenTargets.openTarget,
      handleOpenSideChat,
    ]
  );

  const activePersistentTurnStatus = useMemo(() => {
    if (!isStreaming || reasoningEffort !== "persistent") return null;
    for (let idx = turns.length - 1; idx >= 0; idx -= 1) {
      const turn = turns[idx];
      if (!turn || turn.status !== "running") continue;
      const lastItem = turn.items[turn.items.length - 1];
      if (lastItem?.type === "sleep" && lastItem.completedAtMs == null) {
        return {
          isSleeping: true,
          startedAtMs: typeof lastItem.startedAtMs === "number" ? lastItem.startedAtMs : turn.startedAt ?? null,
          durationMs: typeof lastItem.durationMs === "number" ? lastItem.durationMs : null,
        };
      }
      return {
        isSleeping: false,
        startedAtMs: typeof turn.startedAt === "number" ? turn.startedAt : null,
        durationMs: null,
      };
    }
    return { isSleeping: false, startedAtMs: null, durationMs: null };
  }, [isStreaming, reasoningEffort, turns]);

  const projectName =
    homeWorkspace?.label?.trim() ||
    (homeWorkspace?.path ? baseNameFsPath(homeWorkspace.path) || homeWorkspace.path : null);
  const threadStatusChip = describeThreadStatus(activeThreadStatus);
  const confirmProjectMove = async () => {
    if (!projectMoveConfirmation || projectMoveBusy) return;
    setProjectMoveBusy(true);
    try {
      const result = await tauriInvoke<any>("thread_project_move_commit", {
        threadId: projectMoveConfirmation.threadId,
        targetProjectId: projectMoveConfirmation.targetProjectId,
        plan: projectMoveConfirmation.plan,
        confirmMissingSources: true,
      });
      if (result.projectMembership) setSidebarProjectMembership(result.projectMembership);
      await refreshThreads();
      showAppToast(`已将会话移至「${projectMoveConfirmation.projectName}」`, "success");
      setProjectMoveConfirmation(null);
    } catch (error) {
      showAppToast(`移动会话失败：${String(error)}`, "error");
    } finally {
      setProjectMoveBusy(false);
    }
  };

  useEffect(() => {
    if (!projectMoveConfirmation) return;
    const previous = document.activeElement as HTMLElement | null;
    projectMoveCancelRef.current?.focus();
    return () => {
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [projectMoveConfirmation]);

  const activeWorkContext = activeThreadId ? workThreadContexts.current.get(activeThreadId) : undefined;
  const activeWorkRestore = workThreadRestoreState?.threadId === activeThreadId ? workThreadRestoreState : null;
  const activeWorkModel = workModelState?.threadId === activeThreadId ? workModelState : null;
  const homeWorkPicker = workHomeSession ? { catalog: workHomeModels.catalog, selection: workHomeModels.selection,
    versionPreference: workHomeModels.versionPreference, loading: workHomeModels.loading, error: workHomeModels.error,
    pending: workHomeModels.pending || sendStartPendingRef.current.has(threadRequestRef.current),
    refresh: workHomeModels.refresh, onCommit: commitHomeWorkModel, onVersionPreference: commitHomeWorkVersion,
    contextKey: `${modelAccountIdentity}:${workHostIdentity}:${workHomeSession.key}` } : undefined;
  const chatSidebarConversations = useMemo(() => mergeChatgptSidebarConversations(chatConversation.conversations, chatServerList.items),
    [chatConversation.conversations, chatServerList.items]);
  const chatSidebarRowsRef = useRef<{ scope: string; rows: typeof chatSidebarConversations; memory: typeof chatConversation.conversations } | null>(null);
  useLayoutEffect(() => {
    const current = { scope: chatListScope, rows: chatSidebarConversations, memory: chatConversation.conversations };
    chatSidebarRowsRef.current = current;
    return () => { if (chatSidebarRowsRef.current === current) chatSidebarRowsRef.current = null; };
  }, [chatListScope, chatSidebarConversations]);
  const activeChatgptSidebarId = chatSidebarConversations.find(item => item.id === visibleChatConversation?.clientId
    || item.id === visibleChatConversation?.serverId)?.id ?? null;
  const openChatgptConversation = (id: string) => {
    const origin = window.location.href, navigation = navigationRequestRef.current;
    const owner = committedWorkOwner.current, host = committedWorkHost.current;
    const scope = chatListScope;
    let applied = false;
    const apply = () => {
      if (applied || window.location.href !== origin || navigationRequestRef.current !== navigation
        || committedWorkOwner.current !== owner || committedWorkHost.current !== host || chatListScopeRef.current !== scope) return;
      const current = chatSidebarRowsRef.current;
      if (!current || current.scope !== scope) return;
      const row = current.rows.find(item => item.id === id);
      if (!row) return;
      let conversation = current.memory.find(item => item.clientId === id || row.serverId !== null && item.serverId === row.serverId);
      const oldIdentity = chatConversationIdentityRef.current, access = chatListAccessRef.current?.access;
      const identity = access?.status === "enabled" ? access.identity : null;
      const retired = !!conversation && identity && oldIdentity && (identity.accountId !== oldIdentity.accountId
        || identity.userId !== oldIdentity.userId || identity.generation !== oldIdentity.generation);
      if (retired && (identity.accountId !== oldIdentity.accountId || identity.userId !== oldIdentity.userId)) {
        void refreshAccount(); return;
      }
      if ((!conversation || retired) && (!row.serverId || !/^[A-Za-z0-9_-]+$/.test(row.serverId))) return;
      applied = true;
      if (retired && conversation && row.serverId) {
        const drafts = chatDraftValues.current;
        if (Object.hasOwn(drafts, conversation.clientId) && !Object.hasOwn(drafts, row.serverId)) writeChatDraft(row.serverId, drafts[conversation.clientId]);
        chatConversation.reset(); conversation = undefined;
        setChatHistoryRetry(value => value + 1);
      } else if (conversation && !chatConversation.open(conversation.clientId)) return;
      activeThreadIdRef.current = null; setActiveThreadId(null); threadRequestRef.current++;
      window.history.replaceState(window.history.state, "", chatgptConversationPath({ id: row.serverId ?? id,
        projectId: row.gizmoId, temporary: conversation?.isTemporaryChat ?? false }));
      setChatHistoryLocation(window.location.href);
      activeRouteRef.current = "chatgpt-thread"; commitActiveRoute("chatgpt-thread");
    };
    if (personalizationNavigationGuardRef.current?.(apply) === false) return;
    apply();
  };
  const renderChatgptComposer = () => {
    const conversation = visibleChatConversation;
    const draftId = conversation?.clientId ?? (chatRouteLocation ? chatConversation.conversations.find(item => item.clientId === chatRouteLocation.id
      || item.serverId === chatRouteLocation.id)?.clientId ?? chatRouteLocation.id : null);
    return <ComposerBox chatgptMode variant="thread" dictationSessionKey={conversation?.clientId ?? "chatgpt"}
      voicePreferences={voicePreferencesState.preferences}
      onDictationRecorded={voicePreferencesState.recordDictation}
      followUpMode={followUpMode}
      composerEnterBehavior={composerEnterBehavior} keyBindings={keyboardState.bindings}
      promptInput={draftId ? chatDrafts[draftId] ?? "" : ""}
      onPromptInputChange={value => { if (draftId) writeChatDraft(draftId, value); }}
      onSendMessage={() => { void handleSendChatgptText(); }}
      onQueueMessage={() => showAppToast("ChatGPT 排队发送尚未接通，输入已保留。", "error")}
      onInterruptTurn={() => { void chatConversation.stop(); }} isStreaming={!!conversation?.pending}
      submissionDisabled={!conversation || !conversation.model || conversation.readOnly === true || chatPreparingState || conversation.pending || conversation.deliveryUnknown}
      workspaces={[]} activeWorkspace={null} onSelectWorkspace={() => {}} onPickNewFolder={() => {}}
      gitStatus={null} gitBranches={[]} onSwitchBranch={() => {}} onCreateBranch={() => {}}
      useWorktree={false} onSetUseWorktree={() => {}} permissionMode="custom" onSelectPermissionMode={() => {}}
      models={[]} selectedModelId="" defaultModelSelected={false} onSelectModel={() => {}}
      reasoningEffort={conversation?.model?.thinkingEffort ?? ""} onSelectReasoningEffort={() => {}}
      fastMode={false} onToggleFastMode={() => {}} planMode={false} onTogglePlanMode={() => {}}
      attachedFiles={[]} onAttachFiles={() => showAppToast("ChatGPT 附件上传尚未接通，输入已保留。", "error")}
      onRemoveAttachedFile={() => {}} workspaceFiles={[]} workspaceFileHits={[]} skills={[]}
      workModelPicker={{ catalog: chatEntry?.catalog ?? null, selection: conversation?.model ?? null, loading: chatCatalogLoading,
        error: chatCatalogError, pending: !!conversation?.pending, refresh: () => { void refreshChatCatalog(); }, contextKey: conversation?.clientId ?? null,
        onCommit: async selection => {
          const chosen = chatEntry?.catalog && selectWorkHomeModel(chatEntry.catalog, { homeSelection: null, lastSelection: null,
            temporarySelection: selection, plan: chatEntry.plan });
          if (!chosen?.hasExplicitSelection || chosen.isWorkModel) { showAppToast("此模型的 Work 会话切换尚未接通，原选择已保留。", "error"); return false; }
          return chatConversation.selectModel(selection);
        } }} />;
  };

  const recentThreadItems = useMemo(
    () => threads.slice(0, 5).map((t) => ({ id: t.id, title: t.name || t.preview || t.id })),
    [threads]
  );
  const openPermissionDocs = useCallback(() => {
    void handleAppCommand("documentation");
  }, [handleAppCommand]);
  const openGoalModal = useCallback(() => {
    setShowGoalModal(true);
  }, []);

  const threadHookReviewIndicator = !activeWorkRestore && appServerStatus.connected ? (
    <ComposerHookReview
      cwd={threadComposerWorkspace?.path || activeThreadObj?.cwd || null}
      connectionIdentity={JSON.stringify([modelAccountIdentity, appServerStatus.connected, appServerStatus.binaryPath, appServerStatus.appServerVersion])}
      onOpenHooksSettings={() => openHooksSettings(null)}
    />
  ) : undefined;

  const threadUnconfirmedQueueDeliveries = useMemo(() => {
    const map = new Map<string, "accepted" | "unknown">();
    if (!activeThreadId) return map;
    for (const item of followupQueue) {
      const status = steeredQueueItemsRef.current.get(`${activeThreadId}:${item.id}`);
      if (status) map.set(item.id, status);
    }
    return map;
  }, [activeThreadId, followupQueue, queueMutationVersion]);

  const threadQueuedTray = !isQuickChatWindow && (followupQueue.length > 0 || Boolean(queueNotice)) ? (
    <ComposerQueuedTray
      items={followupQueue}
      busy={queueBusy}
      isStreaming={isStreaming}
      pausedDueToInterrupt={queuePausedByInterrupt}
      notice={queueNotice || null}
      unconfirmedDeliveries={threadUnconfirmedQueueDeliveries}
      editingItemId={editingQueuedItemId}
      onCancelEdit={() => setEditingQueuedItemId(null)}
      onSteer={(item) => handleSteerTurn(item.text, item)}
      onStartNext={(item) => handleStartServerQueue(item)}
      onResumeQueue={() => handleStartServerQueue()}
      onUpdateItem={handleUpdateQueuedFollowup}
      onReorderItems={handleReorderQueuedFollowup}
      onDeleteItem={handleCancelQueuedFollowup}
      onUndoDelete={handleUndoDeleteQueuedFollowup}
      canOpenSideChat={canOpenSideChat}
      onOpenSideChat={(item) => {
        void handleOpenQueuedInSideChat(item);
      }}
      onOpenInSideChat={(item) => {
        void handleOpenQueuedInSideChat(item);
      }}
    />
  ) : undefined;
  const threadQueuedCount = followupQueue.length;
  const threadHasActiveApproval = activePendingRequests.length > 0;
  const threadHasActiveId = Boolean(activeThreadId);
  const threadIsWorktree = useMemo(() => {
    const cwd = activeThreadObj?.cwd;
    if (!cwd) return false;
    if (/[\\/]\.codex[\\/]worktrees[\\/]/i.test(cwd)) return true;
    if (
      activeWorkspace?.path &&
      fileDedupeKey(cwd) !== fileDedupeKey(activeWorkspace.path) &&
      /[\\/]worktrees[\\/]/i.test(cwd)
    ) {
      return true;
    }
    return false;
  }, [activeThreadObj?.cwd, activeWorkspace?.path]);
  const threadContextUsagePercent =
    typeof tokenUsage?.last?.totalTokens === "number" &&
    typeof tokenUsage?.modelContextWindow === "number" &&
    tokenUsage.modelContextWindow > 0
      ? Math.round(
          (Math.min(tokenUsage.last.totalTokens, tokenUsage.modelContextWindow) /
            tokenUsage.modelContextWindow) *
            100,
        )
      : null;
  const threadGuardianDenialCount = threadAutoReviewDenials.length;
  const threadRelatedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const turn of turns) {
      for (const item of turn.items as Array<Record<string, unknown>>) {
        for (const key of ["spawnedThreadId", "receiverThreadId", "childThreadId", "subagentThreadId"]) {
          const val = item?.[key];
          if (typeof val === "string" && val.trim() && val !== activeThreadId) {
            ids.add(val.trim());
          }
        }
        if (Array.isArray(item?.receiverThreadIds)) {
          for (const raw of item.receiverThreadIds) {
            if (typeof raw === "string" && raw.trim() && raw !== activeThreadId) {
              ids.add(raw.trim());
            }
          }
        }
        if (
          typeof item?.agentThreadId === "string" &&
          item.agentThreadId.trim() &&
          item.agentThreadId.trim() !== activeThreadId
        ) {
          ids.add(item.agentThreadId.trim());
        }
      }
    }
    for (const row of derivedSubagentRows) {
      if (row.conversationId && row.conversationId !== activeThreadId) {
        ids.add(row.conversationId);
      }
    }
    return [...ids];
  }, [turns, activeThreadId, derivedSubagentRows]);
  const quickSearchSlashContext = useMemo<SlashCommandContext>(
    () => ({
      variant: activeRoute === "thread" || Boolean(activeThreadId) ? "thread" : "home",
      placement: "main",
      hasActiveThread: Boolean(activeThreadId),
      hasMaterializedTurns: turns.length > 0,
      isArchivedThread: activeThreadIsArchived,
      cloudActive: isCloudChatRoute || homeCloud.active,
      chatgptMode: activeRoute === "chatgpt-thread",
      hasProject: Boolean(activeWorkspace?.path || activeThreadObj?.cwd),
      isGitRepo: Boolean(gitStatus?.isGitRepo),
      isWorktreeThread: threadIsWorktree,
      isStreaming,
      isSideChat: false,
      composerEmpty: true,
      planMode,
      fastMode,
      useWorktree,
      contextUsagePercent: threadContextUsagePercent,
      guardianDenialCount: threadGuardianDenialCount,
      shareAvailable,
      ideBridgeConnected: false,
      sketchSupported: false,
      feedbackSupported: true,
      customPrompts,
      repoName: activeWorkspace?.label || null,
      currentBranch: gitStatus?.branch || null,
      defaultBranch: gitStatus?.defaultBranch || null,
    }),
    [
      activeRoute,
      activeThreadId,
      turns.length,
      activeThreadIsArchived,
      isCloudChatRoute,
      homeCloud.active,
      activeWorkspace?.path,
      activeWorkspace?.label,
      activeThreadObj?.cwd,
      gitStatus?.isGitRepo,
      gitStatus?.branch,
      gitStatus?.defaultBranch,
      threadIsWorktree,
      isStreaming,
      planMode,
      fastMode,
      useWorktree,
      threadContextUsagePercent,
      threadGuardianDenialCount,
      shareAvailable,
      customPrompts,
    ]
  );

  // Unit P13: Official `49792#Ioto` / `#LATD` parent sidebar running/unread/error rollup
  const sidebarThreadsWithSideChatRollup = useMemo<ThreadSummary[]>(() => {
    if (Object.keys(sideChatStore.byParentId).length === 0) return threads;
    let changed = false;
    const mapped = threads.map((thread) => {
      const rollup = aggregateParentSideChatRollup(sideChatStore, thread.id);
      if (!rollup.hasRunning && !rollup.hasUnread && !rollup.hasError) return thread;
      let nextStatus = thread.status;
      if (rollup.hasRunning && !activityThreadIsRunning(thread)) {
        nextStatus = { type: "active" };
      } else if (rollup.hasError && !activityThreadIsRunning(thread)) {
        nextStatus = { type: "systemError" };
      }
      let nextReadState = thread.readState;
      if (rollup.hasUnread && !thread.readState?.firstUnread) {
        const unreadMarker = rollup.unreadSideThreadIds[0] ?? "sidechat";
        const firstUnread = { type: "turn" as const, turnId: unreadMarker };
        nextReadState = isThreadReadState(thread.readState)
          ? { ...thread.readState, firstUnread }
          : { revision: "__sidechat_rollup__", firstUnread };
      }
      if (nextStatus === thread.status && nextReadState === thread.readState) return thread;
      changed = true;
      return { ...thread, status: nextStatus, readState: nextReadState };
    });
    return changed ? mapped : threads;
  }, [threads, sideChatStore]);
  const mcpSubmenuServers = mcpSubmenuState.servers;
  const mcpSubmenuLoading = mcpSubmenuState.loading;
  const mcpSubmenuError = mcpSubmenuState.error;

  const renderStatusDialog = () => (
    <ComposerStatusDialog
      isOpen={showStatusDialog}
      onClose={() => setShowStatusDialog(false)}
      sessionId={activeThreadId}
      relatedThreadIds={threadRelatedIds}
      modelName={
        findModel(models, selectedModelId)?.displayName ||
        selectedModelId ||
        getDefaultModel(models, modelSelection.eligibilityContext)?.displayName ||
        "默认"
      }
      reasoningEffort={reasoningEffort || null}
      connected={appServerStatus.connected}
      contextUsage={
        typeof tokenUsage?.last?.totalTokens === "number" &&
        typeof tokenUsage?.modelContextWindow === "number" &&
        tokenUsage.modelContextWindow > 0
          ? {
              usedTokens: tokenUsage.last.totalTokens,
              contextWindow: tokenUsage.modelContextWindow,
              percent: Math.round(
                (Math.min(tokenUsage.last.totalTokens, tokenUsage.modelContextWindow) /
                  tokenUsage.modelContextWindow) *
                  100,
              ),
            }
          : null
      }
      rateLimitRows={(() => {
        const rows: StatusRateLimitRow[] = [];
        const primary = rateLimits?.rateLimits?.primary ?? rateLimits?.primary;
        const secondary = rateLimits?.rateLimits?.secondary ?? rateLimits?.secondary;
        if (primary) {
          rows.push({
            key: "primary",
            limitName: primary.limitName ?? null,
            windowDurationMins: primary.windowDurationMins ?? null,
            usedPercent: primary.usedPercent ?? null,
            resetsAt: primary.resetsAt ?? null,
          });
        }
        if (secondary) {
          rows.push({
            key: "secondary",
            limitName: secondary.limitName ?? null,
            windowDurationMins: secondary.windowDurationMins ?? null,
            usedPercent: secondary.usedPercent ?? null,
            resetsAt: secondary.resetsAt ?? null,
          });
        }
        return rows;
      })()}
      onCopyId={async (id) => {
        await copyTextToClipboard(id);
      }}
    />
  );

  const renderFeedbackDialog = () => (
    <ComposerFeedbackDialog
      isOpen={showFeedbackDialog}
      onClose={() => setShowFeedbackDialog(false)}
      threadId={activeThreadId}
      callAppServer={callAppServer}
      onSuccessToast={(message) => showAppToast(message, "success")}
    />
  );

  const renderThreadComposer = () => (
    <ComposerBox
      registerAppshotInput={registerAppshotInput}
      dictationSessionKey={promptDraftKey}
      voicePreferences={voicePreferencesState.preferences}
      onDictationRecorded={voicePreferencesState.recordDictation}
      composerEnterBehavior={composerEnterBehavior}
      followUpMode={followUpMode}
      spellCheck={composerSpellCheck}
      persistentTurnStatus={activePersistentTurnStatus}
      hookReviewIndicator={threadHookReviewIndicator}
      contextUsageIndicator={contextUsageVisible && activeThreadId
        ? <ComposerContextUsage key={activeThreadId} usage={tokenUsage} /> : undefined}
      keyBindings={keyboardState.bindings}
      submissionDisabled={loadingThread || !!activeWorkRestore || !!activeWorkModel?.pending || !!activeThreadId && workModelCommitting.current.has(activeThreadId)
        || !!homeWorkPicker && (homeWorkPicker.loading || homeWorkPicker.pending || workHomeModels.isWorkModel !== true)
        || queueBusy || !activeWorkContext && !homeWorkPicker && (modelSelection.selectionPending || !!modelSelection.selectionDisabledReason) || sendStartPendingRef.current.has(threadRequestRef.current)}
      variant="thread"
      promptInput={promptInput}
      onPromptInputChange={setPromptInput}
      onSendMessage={handleSendMessage}
      onInterruptTurn={handleInterruptTurn}
      onQueueMessage={handleEnqueueFollowup}
      isStreaming={isStreaming}
      workspaces={composerWorkspaces}
      activeWorkspace={threadComposerWorkspace}
      onSelectWorkspace={handleSelectWorkspace}
      onClearWorkspace={handleClearWorkspace}
      onPickNewFolder={handlePickNewFolder}
      gitStatus={threadComposerWorkspace ? gitStatus : null}
      gitBranches={threadComposerWorkspace ? gitBranches : []}
      onSwitchBranch={handleSwitchBranch}
      onCreateBranch={handleCreateBranch}
      useWorktree={!!threadComposerWorkspace && useWorktree}
      onSetUseWorktree={setUseWorktree}
      permissionMode={permissionMode}
      effectivePermissionMode={permissionMode === "custom" ? "auto" : permissionMode}
      onSelectPermissionMode={handleSelectPermissionMode}
      onOpenPermissionDocs={openPermissionDocs}
      onOpenGoal={openGoalModal}
      onOpenGoalDialog={openGoalModal}
      recentThreads={recentThreadItems}
      onSelectRecentThread={selectThread}
      models={activeWorkRestore ? [] : models}
      workModelPicker={activeRoute === "home" ? homeWorkPicker : undefined}
      modelsLoading={activeWorkRestore ? activeWorkRestore.status === "loading" : modelsLoading}
      modelsError={activeWorkRestore?.error ?? modelsError}
      onRefreshModels={activeWorkRestore ? () => { if (activeThreadId) void selectThread(activeThreadId); } : refreshModels}
      selectedModelId={activeWorkRestore ? "" : activeWorkContext ? activeWorkContext.model ?? "" : selectedModelId}
      modelReadOnlyReason={loadingThread ? "正在读取会话配置。" : null}
      modelDisplayLabel={activeWorkRestore ? "会话配置未就绪" : null}
      modelProviders={activeWorkRestore || activeWorkContext || typeof mergedModelProviders === "undefined" ? undefined : mergedModelProviders}
      activeModelProviderId={typeof activeThreadProviderId !== "undefined" && activeThreadProviderId ? activeThreadProviderId : typeof providerResolution !== "undefined" ? providerResolution.effectiveProviderId : undefined}
      defaultModelProviderId={typeof modelProviderCatalog !== "undefined" ? modelProviderCatalog.defaultProviderId : undefined}
      isTemporaryModelProvider={!activeThreadId && typeof providerResolution !== "undefined" && providerResolution.isTemporary}
      providerReadOnlyReason={
        activeThreadId
          ? "当前聊天已绑定服务提供商，新建聊天可切换其他提供商"
          : typeof modelProviderCatalog !== "undefined" && modelProviderCatalog.managedProviderId
            ? "服务提供商由组织策略管理"
            : null
      }
      onSelectTemporaryModelProvider={typeof handleSelectTemporaryModelProvider !== "undefined" ? handleSelectTemporaryModelProvider : undefined}
      onSetDefaultModelProvider={typeof modelProviderCatalog !== "undefined" && modelProviderCatalog.canChangeDefault && typeof handleSetDefaultModelProvider !== "undefined" ? handleSetDefaultModelProvider : undefined}
      onCreateTemporaryModelProvider={typeof handleOpenCreateTemporaryProvider !== "undefined" ? handleOpenCreateTemporaryProvider : undefined}
      onEditTemporaryModelProvider={typeof handleEditTemporaryProvider !== "undefined" ? handleEditTemporaryProvider : undefined}
      onDeleteTemporaryModelProvider={typeof handleDeleteTemporaryProvider !== "undefined" ? handleDeleteTemporaryProvider : undefined}
      onOpenModelProviderSettings={typeof openModelProviderSettings !== "undefined" ? openModelProviderSettings : undefined}
      defaultModelSelected={activeWorkRestore || activeWorkContext ? false : defaultModelSelected}
      onSelectModel={activeWorkContext ? (id, useDefault) => {
        const model = useDefault ? getDefaultModel(models, modelSelection.eligibilityContext) : findModel(models, id);
        if (model?.model) void selectWorkThreadModel({ model: model.model, reasoningEffort: activeWorkContext.reasoningEffort ?? null, serviceTier: null });
      } : handleSelectComposerModel}
      reasoningEffort={activeWorkContext ? activeWorkContext.reasoningEffort ?? "" : reasoningEffort}
      onSelectReasoningEffort={activeWorkContext ? effort => { if (activeWorkContext.model) void selectWorkThreadModel({ model: activeWorkContext.model, reasoningEffort: effort, serviceTier: null }); } : setReasoningEffort}
      fastMode={activeWorkContext ? false : fastMode}
      serviceTier={activeWorkContext ? null : modelSelection.serviceTier}
      serviceTierAccess={modelSelection.serviceTierAccess}
      modelEligibilityContext={modelSelection.eligibilityContext}
      selectionPending={activeWorkRestore ? activeWorkRestore.status === "loading" : activeWorkContext ? !!activeWorkModel?.pending : modelSelection.selectionPending}
      selectionError={activeWorkRestore?.error ?? (activeWorkContext ? activeWorkModel?.error ?? null : modelSelection.selectionError)}
      selectionDisabledReason={activeWorkContext ? activeWorkContext.model ? null : "Work 模型尚未确认，请重新读取会话。" : activeWorkRestore ? null : modelSelection.selectionDisabledReason}
      recentModelConfigurations={activeWorkContext || activeWorkRestore ? [] : modelSelection.recentModelConfigurations}
      onSelectServiceTier={activeWorkContext ? () => showAppToast("Work 速度选择暂不可用，原设置已保留。", "error") : modelSelection.selectTier}
      onSelectConfiguration={activeWorkContext ? selectWorkThreadModel : modelSelection.selectConfiguration}
      onResetModelToDefault={handleResetModelToDefault}
      onToggleFastMode={activeWorkContext ? () => showAppToast("Work 速度选择暂不可用，原设置已保留。", "error") : toggleFastMode}
      planMode={planMode}
      onTogglePlanMode={handleTogglePlanMode}
      attachedFiles={attachedFiles}
      pastedTexts={composerPastedTexts}
      onAddPastedText={handleAddPastedText}
      onRemovePastedText={handleRemovePastedText}
      plainTextMode={composerPlainTextMode}
      commentAttachments={composerCommentAttachments}
      onRemoveCommentAttachment={handleRemoveCommentAttachment}
      onClearCommentAttachments={handleClearCommentAttachments}
      onJumpToCommentFile={openPreviewFile}
      selectedTextAttachments={composerSelectedTextItems}
      onRemoveSelectedTextAttachment={handleRemoveMainSelectedText}
      onUpdateSelectedTextAttachmentComment={handleUpdateMainSelectedTextComment}
      onClearSelectedTextAttachments={handleClearMainSelectedTexts}
      onMentionSelected={handleMentionSelected}
      queuedCount={threadQueuedCount}
      onEditLastQueued={handleEditLastQueued}
      hasActiveApproval={threadHasActiveApproval}
      hasActiveThread={threadHasActiveId}
      isWorktreeThread={threadIsWorktree}
      contextUsagePercent={threadContextUsagePercent}
      guardianDenialCount={threadGuardianDenialCount}
      shareAvailable={shareAvailable}
      mcpServers={mcpSubmenuServers}
      mcpLoading={mcpSubmenuLoading}
      mcpError={mcpSubmenuError}
      onOpenMcpSubmenu={handleOpenMcpSubmenu}
      skillsLoading={skillsLoading}
      plugins={composerPlugins}
      apps={composerApps}
      liveAgents={composerLiveAgents}
      customPrompts={customPrompts}
      autoReviewDenials={threadAutoReviewDenials}
      queuedTray={threadQueuedTray}
      appshots={appshots}
      attachmentScopeKey={appshotScope}
      pendingAppshotIds={appshotsEntry.pendingIds}
      onRemoveAppshot={id => setScopedAppshots(appshotScope, current => current.filter(item => item.id !== id))}
      onAttachFiles={handleAttachFiles}
      onAppshot={handleAppshot}
      onAddAttachedFiles={(newFiles) =>
        setAttachedFiles((prev) => mergeAttachmentItems(prev, newFiles))
      }
      onRemoveAttachedFile={handleRemoveAttachedFile}
      workspaceFiles={threadComposerWorkspace ? workspaceFiles : []}
      workspaceFileHits={threadComposerWorkspace ? workspaceFileHits : []}
      skills={skills}
      onSlashAction={handleSlashAction}
      textareaRef={composerTextareaRef}
    />
  );
  const handleEditUserMessageTurn = useCallback(
    async (targetTurn: TurnData, editedText: string) => {
      const threadId = activeThreadIdRef.current;
      if (!threadId) return;
      const userItems = targetTurn.items.filter((i) => i.type === "userMessage" || i.type === "user");
      const effectiveUserItems = userItems.length > 1
        ? [userItems.find((it) => !it.id?.startsWith("u-") && !it.id?.startsWith("pending-")) || userItems[0]]
        : userItems;
      const restoredAppshots = effectiveUserItems.flatMap((item) => restoreAppshotHistory(item).appshots);
      const submissionText = restoredAppshots.length > 0 ? buildAppshotPrompt(editedText, restoredAppshots) : editedText;
      const attachments = effectiveUserItems.flatMap((item) =>
        Array.isArray(item.content)
          ? item.content.filter((part: any) => part && typeof part === "object" && part.type !== "text")
          : []
      );
      const threadSummary = threadsRef.current.find((t) => t.id === threadId);
      const useRevert = Boolean((threadSummary as any)?.historyMode === "paginated" || turnsCursorRef.current);
      try {
        setPendingPlanConfirmation(null);
        await editUserMessageTurn({
          request: callAppServer,
          threadId,
          editedText: submissionText,
          attachments,
          turns: turnsRef.current,
          targetTurnId: targetTurn.id,
          useRevert,
          isStreaming,
          cwd: activeThreadObj?.cwd || activeWorkspace?.path || undefined,
        });
        if (activeThreadIdRef.current === threadId) {
          const targetIdx = turnsRef.current.findIndex((t) => t.id === targetTurn.id);
          if (targetIdx >= 0) {
            setTurns((prev) => prev.slice(0, targetIdx));
          }
          setIsStreaming(true);
        }
      } catch (e: any) {
        showAppToast(`编辑并重发失败：${e?.message || e}`, "error");
        throw e;
      }
    },
    [activeThreadObj?.cwd, activeWorkspace?.path, isStreaming, showAppToast]
  );

  const handleImplementPlanConfirmation = useCallback(
    async (plan: PendingPlanConfirmation) => {
      setPendingPlanConfirmation((cur) => (cur ? { ...cur, busy: true } : cur));
      try {
        const cfg = getModelConfiguration();
        await implementPlanTurn({
          request: callAppServer,
          threadId: plan.threadId,
          cwd: activeThreadObj?.cwd || activeWorkspace?.path || undefined,
          model: cfg.model,
          reasoningEffort: cfg.reasoningEffort ?? null,
          serviceTier: cfg.serviceTier ?? null,
          originalPlanContent: plan.planContent ?? null,
          editedPlanContent: plan.editedPlanContent ?? null,
          onCollaborationModeChange: (mode) => setPlanMode(mode === "plan"),
        });
        setPendingPlanConfirmation(null);
      } catch (e: any) {
        setPendingPlanConfirmation((cur) => (cur ? { ...cur, busy: false } : cur));
        showAppToast(`实施计划失败：${e?.message || e}`, "error");
      }
    },
    [activeThreadObj?.cwd, activeWorkspace?.path, getModelConfiguration, showAppToast]
  );

  const handleSubmitPlanFeedback = useCallback(
    async (feedback: string, plan: PendingPlanConfirmation) => {
      setPendingPlanConfirmation((cur) => (cur ? { ...cur, busy: true } : cur));
      try {
        const cfg = getModelConfiguration();
        await submitPlanFeedbackTurn({
          request: callAppServer,
          threadId: plan.threadId,
          feedbackText: feedback,
          cwd: activeThreadObj?.cwd || activeWorkspace?.path || undefined,
          model: cfg.model,
          reasoningEffort: cfg.reasoningEffort ?? null,
          serviceTier: cfg.serviceTier ?? null,
        });
        setPendingPlanConfirmation(null);
      } catch (e: any) {
        setPendingPlanConfirmation((cur) => (cur ? { ...cur, busy: false } : cur));
        showAppToast(`发送计划反馈失败：${e?.message || e}`, "error");
      }
    },
    [activeThreadObj?.cwd, activeWorkspace?.path, getModelConfiguration, showAppToast]
  );

  const handleDismissPlanConfirmation = useCallback(
    async (plan: PendingPlanConfirmation) => {
      setPendingPlanConfirmation(null);
      try {
        const cfg = getModelConfiguration();
        await dismissPlanConfirmation({
          request: callAppServer,
          threadId: plan.threadId,
          model: cfg.model,
          reasoningEffort: cfg.reasoningEffort ?? null,
          onCollaborationModeChange: (mode) => setPlanMode(mode === "plan"),
        });
      } catch {
        setPlanMode(false);
      }
    },
    [getModelConfiguration]
  );

  const handleScrollToBottom = useCallback(() => {
    const pane = timelineScrollRef.current;
    if (!pane) return;
    followTimelineRef.current = true;
    pane.scrollTo({ top: pane.scrollHeight, behavior: "smooth" });
    setShowScrollToBottom(false);
  }, []);

  const renderApprovals = () => (
    <ApprovalCenter
      requests={activePendingRequests}
      responseStates={requestResponses}
      onRefresh={refreshPendingRequests}
      onRespond={handleRespondServerRequest}
      onRespondError={handleRespondServerRequestError}
      onInterruptTurn={handleInterruptActiveApprovalTurn}
      actorName={activeApprovalActorName}
      actorThreadId={activeApprovalActorThreadId}
      onOpenActorThread={handleOpenSubagentTab}
      planConfirmation={pendingPlanConfirmation}
      onImplementPlan={handleImplementPlanConfirmation}
      onPlanFeedback={handleSubmitPlanFeedback}
      onDismissPlanConfirmation={handleDismissPlanConfirmation}
    />
  );

  if (isQuickChatWindow) {
    return <>
      <HotkeyWindow
        native
        title={activeWorkspace?.label || activeThreadObj?.name || undefined}
        threadId={activeThreadId}
        turns={turns}
        isStreaming={isStreaming}
        loading={loadingThread || appServerStatus.connecting}
        error={historyError || appServerStatus.lastError || null}
        notice={appToast?.message}
        composer={<>
          {queueNotice && <div role="alert">{queueNotice}</div>}
          {followupQueue.length > 0 && <div role="status">有 {followupQueue.length} 条消息排队，详情可在主窗口查看。</div>}
          {serverGoal && serverGoal.status !== "complete" && <ThreadGoalBanner
            goal={serverGoal}
            onEdit={() => setShowGoalModal(true)}
            onTogglePause={handleToggleGoalPause}
            onClear={handleClearGoal}
          />}
          {renderThreadComposer()}
        </>}
        approvals={renderApprovals()}
        onNewChat={() => { void startNewThread(); }}
        onClose={() => { void tauriInvoke("quick_chat_hide").catch(error => showAppToast(`无法隐藏独立聊天：${String(error)}`, "error")); }}
        onOpenMainApp={() => { void tauriInvoke("quick_chat_continue", { threadId: activeThreadId }).catch(error => showAppToast(`无法回到主窗口：${String(error)}`, "error")); }}
      />
      <ThreadGoalModal
        isOpen={showGoalModal}
        onClose={() => setShowGoalModal(false)}
        initialObjective={serverGoal?.objective || promptInput.replace(/^\/goal\s*/, "")}
        isExistingGoal={Boolean(serverGoal)}
        onSaveGoal={handleSaveGoal}
        onClearGoal={handleClearGoal}
      />
      {renderStatusDialog()}
      {renderFeedbackDialog()}
    </>;
  }

  return (
    <>
      <AppTitleBar
        canGoBack={canGoBack}
        canGoForward={canGoForward}
        sidebarCollapsed={sidebarCollapsed}
        onBack={() => navigateRouteHistory(-1)}
        onForward={() => navigateRouteHistory(1)}
        onToggleSidebar={isRailOnlyMainRoute(activeRoute) ? undefined : () => setSidebarCollapsed((value) => !value)}
        tabsVisible={showRightDrawer}
        onToggleTabs={() => setShowRightDrawer((value) => !value)}
        onCommand={(command) => void handleAppCommand(command)}
      />
      {appshotsEntry.intro}
      {projectMoveConfirmation && (
        <div
          className="codex-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !projectMoveBusy) setProjectMoveConfirmation(null);
          }}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "Escape") {
              event.preventDefault();
              if (!event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229 && !projectMoveBusy) {
                setProjectMoveConfirmation(null);
              }
            } else if (event.key === "Tab") {
              const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
              const first = buttons[0], last = buttons[buttons.length - 1];
              if (!first) {
                event.preventDefault();
              } else if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
              }
            }
          }}
        >
          <section
            className="codex-modal-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="project-move-title"
            aria-describedby="project-move-description"
            style={{ width: 440, height: "auto", maxHeight: "80vh", flexDirection: "column", padding: 20 }}
          >
            <h2 id="project-move-title" style={{ margin: "0 0 10px", fontSize: "var(--text-lg)", fontWeight: 600 }}>
              将文件夹添加到 {projectMoveConfirmation.projectName}？
            </h2>
            <p id="project-move-description" style={{ margin: "0 0 10px", color: "var(--text-secondary)", fontSize: "var(--text-sm)", lineHeight: 1.5 }}>
              {projectMoveConfirmation.projectName} 中的所有聊天都将获得这些文件夹的访问权限：
            </p>
            <ul style={{ margin: "0 0 20px", paddingLeft: 20, overflowY: "auto", color: "var(--text-primary)", fontSize: "var(--text-sm)" }}>
              {(projectMoveConfirmation.plan.missingSources || []).map((path: string) => (
                <li key={path} style={{ overflowWrap: "anywhere", marginBottom: 4 }}>{path}</li>
              ))}
            </ul>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button
                type="button"
                className="btn-outline"
                ref={projectMoveCancelRef}
                disabled={projectMoveBusy}
                onClick={() => setProjectMoveConfirmation(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={projectMoveBusy}
                onClick={() => void confirmProjectMove()}
              >
                {projectMoveBusy ? "正在移动…" : "继续"}
              </button>
            </div>
          </section>
        </div>
      )}
      <div
        className="codex-app-layout"
        data-active-thread-id={activeThreadId ?? undefined}
        data-confirm-before-close={confirmBeforeClose}
        data-default-full-view={defaultWorkspaceFullView ? "true" : "false"}
      >
      {/* ── 1. Far-Left Vertical Icon Navigation Rail ── */}
      <NavigationRail
        activeRoute={activeRoute}
        sidebarCollapsed={sidebarCollapsed}
        unreadInboxCount={unreadInboxCount}
        appServerConnected={appServerStatus.connected}
        accountInfo={accountInfo}
        petVisible={petVisible || desktopMiniPetVisible}
        onTogglePet={() => {
          if (desktopMiniPetVisible) {
            if (isTauriRuntime()) void tauriInvoke("mini_pet_window_hide").catch(() => {});
            setDesktopMiniPetVisible(false);
            setPetVisible(false);
          } else {
            handleToggleInAppPet(!petVisible);
          }
        }}
        onToggleSidebar={() => setSidebarCollapsed((v) => !v)}
        onNavigate={(route) => {
          if (route === "worktrees") {
            setSettingsInitialSection("worktrees");
            setActiveRoute("settings");
            return;
          }
          if (route === "library") setLibraryCleanupTab(null);
          if (route === "settings") setSettingsInitialSection("general-settings");
          setActiveRoute(route);
        }}
        onOpenUsage={() => {
          setSettingsInitialSection("usage");
          setActiveRoute("settings");
        }}
        onOpenPersonalization={() => {
          setSettingsInitialSection("personalization");
          setActiveRoute("settings");
        }}
        onLogout={() => {
          void (async () => {
            try {
              await callAppServer("account/logout", {});
              await refreshAccount();
              showAppToast("已退出当前账号", "info");
            } catch (err) {
              showAppToast(`退出登录失败：${String(err)}`, "error");
            }
          })();
        }}
        onCommand={(command) => void handleAppCommand(command)}
      />

      {/* ── 2. Official Three-Section Codex Sidebar ── */}
      <CodexSidebar
        chatgptConversations={chatSidebarConversations}
        activeChatgptConversationId={activeRoute === "chatgpt-thread" ? activeChatgptSidebarId : null}
        onOpenChatgptConversation={openChatgptConversation}
        chatgptListState={!appServerStatus.connected || isQuickChatWindow || isThreadWindow || currentChatListAccess?.access?.status === "disabled" ? undefined : {
          loading: !currentChatListAccess || currentChatListAccess.access === null && currentChatListAccess.loading || chatServerList.loading !== null,
          loaded: chatServerList.loaded, error: currentChatListAccess?.error ?? chatServerList.error,
          hasMore: chatServerList.nextOffset !== null,
        }}
        onRetryChatgptList={() => {
          if (currentChatListAccess?.error) setChatListAccessRetry(value => value + 1);
          else void chatServerList.retry();
        }}
        onLoadMoreChatgptList={() => { void chatServerList.loadMore(); }}
        collapsed={isRailOnlyMainRoute(activeRoute) || sidebarCollapsed}
        activeRoute={activeRoute}
        workspaces={workspaces}
        activeWorkspace={activeWorkspace}
        threads={sidebarThreadsWithSideChatRollup}
        cloudRecentChats={cloudRecentChats}
        activeCloudThreadId={activeRoute === "cloud-draft" ? cloudDraft?.session.threadId : undefined}
        onCloudRecentAction={(chat, action) => void handleCloudRecentAction(chat, action)}
        onSelectCloudChat={chat => {
          const open = () => {
            if (!cloudRecentChatsRef.current?.includes(chat) || (activeRouteRef.current === "cloud-draft" &&
              cloudDraftRef.current?.session.threadId === chat.session.threadId)) return;
            setPublishedCloudTarget(null);
            setCloudDraft({ session: chat.session, title: chat.title, persisted: true, origin: "home" });
            setActiveRoute("cloud-draft");
          };
          if (personalizationNavigationGuardRef.current?.(open) !== false) open();
        }}
        pinnedThreadIds={pinnedThreadIds}
        pinnedProjectIds={pinnedProjectIds ?? undefined}
        projectCatalog={sidebarProjectCatalog}
        projectAppearances={projectAppearances}
        onSetProjectPinned={pinnedProjectIds ? setProjectPinned : undefined}
        workspaceHints={workspaceHints}
        projectMembership={sidebarProjectMembership}
        activeThreadId={activeThreadId}
        activityAttentionCount={activityAttentionCount}
        activityOnly={activityOnly}
        activityThreadIds={activityThreadIds}
        activityRecentGroups={activityHistory}
        activityPriorityVisible={activityPriorityVisible}
        onToggleActivityPriority={toggleActivityPriority}
        activityPinnedVisible={activityPinnedVisible}
        onToggleActivityPinned={toggleActivityPinned}
        activityScheduledVisible={activityScheduledVisible}
        activityScheduleIds={activityScheduleIds}
        activityScheduleUnread={activityScheduleUnread}
        onToggleActivityScheduled={toggleActivityScheduled}
        activityVisibleCount={activitySnapshot?.visibleCount ?? 10}
        onLoadMoreActivity={loadMoreActivity}
        onClearReadActivity={canClearReadActivity ? clearReadActivity : undefined}
        onToggleActivity={toggleActivity}
        onMarkAllRead={markAllThreadsRead}
        onArchiveActivity={openActivityArchive}
        hasAgentsMd={agentsMdInfo.found}
        onNavigate={(route) => { if (route === "library") setLibraryCleanupTab(null); setActiveRoute(route); }}
        onStartNewChat={startNewThread}
        onRemoveWorkspace={handleRemoveWorkspace}
        onPickNewFolder={handlePickNewFolder}
        onSelectThread={selectThread}
        onSelectScheduledActivityThread={selectScheduledThread}
        onTogglePinThread={handleTogglePinThread}
        onArchiveThread={handleArchiveThread}
        onDeleteThread={handleDeleteThread}
        onRenameThread={handleRenameThread}
        onSetThreadReadState={handleSetThreadReadState}
        onMoveThreadToProject={moveThreadToProject}
        onRevealPath={handleRevealPath}
        onOpenAgentsMd={() => setShowAgentsMdModal(true)}
        onOpenQuickSearch={() => {
          setQuickSearchInitialQuery({ value: "" });
          setQuickSearchMode("root");
          setShowQuickSearch(true);
        }}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        refreshToken={projectsRefreshToken}
        createdThread={sidebarCreatedThread}
        onThreadsChanged={refreshThreads}
        productMode={productMode}
        onChangeProductMode={handleChangeProductMode}
        onShowToast={showAppToast}
      />

      {/* ── 3. Main Workspace Area ── */}
      <div className="workspace-main-with-terminal">
      <main className="codex-main-area">
        {/* Top Window / Thread Chrome Header */}
        {activeRoute !== "settings" && activeRoute !== "worktrees" && activeRoute !== "profile" && activeRoute !== "projects" && <header
          className="main-top-navbar"
          data-tauri-drag-region={canShowBottomPanelLauncher ? "deep" : true}
          onContextMenu={showBottomPanelLauncherMenu}
          onKeyDown={showBottomPanelLauncherMenu}
          onDoubleClick={async (e) => {
            if (canShowBottomPanelLauncher ||
              (e.target as HTMLElement).closest("button, input, select, textarea, .clickable, .window-chrome-icon-btn, .project-branch-pill")) {
              return;
            }
            try {
              const { getCurrentWindow } = await import("@tauri-apps/api/window");
              await getCurrentWindow().toggleMaximize();
            } catch {
              // ignore
            }
          }}
        >
          <div className="top-nav-left" style={{ minWidth: 0, flex: "1 1 auto" }}>
            {activeRoute === "chatgpt-thread" ? <span className="thread-header-title">{visibleChatConversation?.title ?? "新聊天"}</span> : activeRoute === "thread" && activeThreadId ? (
              <>
                {editingThreadTitle ? (
                  <input
                    className="thread-header-rename-input"
                    aria-label="聊天标题"
                    size={Math.max(1, threadTitleInput.length)}
                    value={threadTitleInput}
                    onChange={(e) => setThreadTitleInput(e.target.value)}
                    onFocus={(e) => e.currentTarget.select()}
                    onKeyDown={(e) => {
                      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                      if (e.key === " ") e.stopPropagation();
                      if (e.key === "Enter") {
                        e.preventDefault();
                        e.currentTarget.blur();
                      }
                      if (e.key === "Escape") {
                        e.preventDefault();
                        e.currentTarget.dataset.cancelRename = "true";
                        setEditingThreadTitle(false);
                      }
                    }}
                    onBlur={(e) => {
                      const name = e.currentTarget.value.trim();
                      const original = activeThreadObj?.name || activeThreadObj?.preview || "本地聊天";
                      if (e.currentTarget.dataset.cancelRename !== "true" && name && name !== original && activeThreadId) {
                        handleRenameThread(activeThreadId, name);
                      }
                      setEditingThreadTitle(false);
                    }}
                    autoFocus
                  />
                ) : (
                  <button
                    type="button"
                    className="thread-header-title clickable"
                    onClick={() => {
                      setThreadTitleInput(
                        activeThreadObj?.name ||
                          activeThreadObj?.preview ||
                          "本地聊天"
                      );
                      setEditingThreadTitle(true);
                    }}
                    title="点击重命名当前会话"
                  >
                    {activeThreadObj?.name ||
                      activeThreadObj?.preview ||
                      "本地聊天"}
                  </button>
                )}
                {threadStatusChip.label && (
                  <span
                    className={`thread-status-chip tone-${threadStatusChip.tone}`}
                    title={`当前会话状态：${threadStatusChip.label}`}
                  >
                    <span className="thread-status-dot" />
                    {threadStatusChip.label}
                  </span>
                )}
                {gitStatus?.branch && <div
                  className="project-branch-pill clickable"
                  role="button"
                  tabIndex={0}
                  aria-haspopup="menu"
                  aria-expanded={showGitMenu}
                  onClick={() => setShowGitMenu((v) => !v)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setShowGitMenu((v) => !v);
                    }
                  }}
                  title={`当前分支：${gitStatus.branch}（点击展开 Git 快捷操作菜单）`}
                  style={{ position: "relative", maxWidth: 140, minWidth: 0, flexShrink: 1 }}
                >
                  <BranchIcon size={13} />
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{gitStatus.branch}</span>
                  {typeof ChevronDownIcon === "function" ? <ChevronDownIcon size={12} /> : null}

                  {showGitMenu && (
                    <div
                      className="git-actions-menu"
                      role="menu"
                      aria-label="Git 快捷操作"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        className="git-menu-item"
                        onClick={() => {
                          setShowRightDrawer(true);
                          setShowGitMenu(false);
                        }}
                      >
                        <DiffIcon size={14} />
                        <span>提交更改</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="git-menu-item"
                        onClick={async () => {
                          setShowGitMenu(false);
                          try {
                            if (!gitPreferencesState.ready) throw Error("Git 设置尚未读取，请先打开设置重新读取。");
                            await tauriInvoke("git_push_changes", {
                              cwd: activeWorkspace?.path,
                              forceWithLease: gitPreferencesState.preferences["git-always-force-push"],
                            });
                            refreshGitStatus();
                            showAppToast("✓ 已成功推送到远程分支", "success");
                          } catch (e) {
                            showAppToast(`推送失败: ${String(e)}`, "error");
                          }
                        }}
                      >
                        <ArrowUpSortIcon size={14} />
                        <span>推送到远程</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="git-menu-item"
                        onClick={() => {
                          setShowGitMenu(false);
                          void requestThemedPrompt({
                            title: "新建分支",
                            description: "输入新分支名称并立即创建检出。",
                            placeholder: "例如：feat/my-branch",
                            confirmLabel: "创建分支",
                          }).then((bName) => {
                            if (bName?.trim()) {
                              void handleCreateBranch(bName.trim());
                            }
                          });
                        }}
                      >
                        <BranchIcon size={14} />
                        <span>新建分支…</span>
                      </button>
                    </div>
                  )}
                </div>}

                {useWorktree && (
                  <div
                    className="project-branch-pill"
                    style={{
                      color: "var(--accent-blue)",
                      background: "rgba(58,131,247,0.12)",
                      maxWidth: 120,
                      minWidth: 0,
                      flexShrink: 1,
                    }}
                  >
                    <WorktreeIcon size={13} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>工作树隔离</span>
                  </div>
                )}
              </>
            ) : activeRoute !== "home" && activeRoute !== "thread" && activeRoute !== "code-review" && activeRoute !== "review" && !isCloudChatRoute ? (
              <button
                type="button"
                className="back-to-app-pill"
                onClick={() =>
                  setActiveRoute(turns.length > 0 ? "thread" : "home")
                }
              >
                ← 返回聊天
              </button>
            ) : null}
          </div>

          {/* Top Right Panel Toggle Icons & Summary / Thread Actions (Official 26.1120) */}
          {!isCloudChatRoute && activeRoute !== "chatgpt-thread" && <div className="top-nav-right" style={{ flexShrink: 0 }}>
            <ThreadHeaderToolbar
              route={activeRoute}
              activeThreadId={activeThreadId}
              moreActionsSlot={
                <ThreadActionsMenu
                  items={threadMenuItems}
                  onSelect={handleThreadMenuAction}
                  onOpenChange={workspaceOpenTargets.onMenuOpenChange}
                  align="right"
                  buttonClassName={THREAD_HEADER_MORE_BUTTON_CLASS}
                  label={<EllipsisIcon size={16} />}
                  triggerAriaLabel="聊天操作"
                />
              }
              shareAvailable={shareAvailable}
              onShare={() => {
                if (shareAvailable && activeThreadId) setShareThreadId(activeThreadId);
              }}
              summaryOpen={showSourcesPopover}
              onSummaryOpenChange={setShowSourcesPopover}
              workspaceName={
                activeWorkspace?.label ||
                activeWorkspace?.path.split(/[/\\]/).pop() ||
                "codex-project"
              }
              workspacePath={activeWorkspace?.path || ""}
              onOpenChanges={() => openWorkbenchTab("changes")}
              onOpenSourcesHub={() => setActiveRoute("skills")}
              onOpenWorkspaces={() => {
                if (activeRouteRef.current === "home") {
                  setShowHomeProjectPopover(true);
                } else {
                  setActiveRoute("projects");
                }
              }}
              environmentActions={
                activeRoute === "thread" || activeRoute === "home"
                  ? {
                      cwd: (activeThreadId ? activeThreadObj?.cwd || workspaceHintsRef.current[activeThreadId] : null) || activeWorkspace?.path || "",
                      conversationId: activeThreadId || `draft:${activeWorkspace?.path || ""}`,
                      connectionIdentity: JSON.stringify([modelAccountIdentity, appServerStatus.connected, appServerStatus.binaryPath, appServerStatus.appServerVersion]),
                      keyBindings: keyboardState.bindings,
                      onRun: runEnvironmentAction,
                      onRegisterRun: runner => { environmentActionRunner.current = runner; },
                      onOpenSettings: target => {
                        setEnvironmentTarget({ ...target, id: crypto.randomUUID() });
                        setSettingsInitialSection("local-environments");
                        setActiveRoute("settings");
                      },
                    }
                  : null
              }
              showBottomPanelToggle={bottomPanelLauncherVisible === true && canShowBottomPanelLauncher}
              canOpenSideChat={canOpenSideChat}
              sideChatUnavailableReason={sideChatUnavailableReason ?? undefined}
              sideChats={summarySideChats}
              sideChatsLoading={Boolean(activeThreadId && sideChatsLoadingByParent[activeThreadId])}
              sideChatsError={activeThreadId ? sideChatsErrorByParent[activeThreadId] ?? null : null}
              onRetrySideChats={() => {
                if (activeThreadId) void refreshAttachedSideChats(activeThreadId);
              }}
              onOpenSideChatItem={handleOpenSummarySideChatItem}
              onArchiveSideChatItem={(item) => {
                void handleArchiveSideChatTab(item.tabId || item.threadId || item.id);
              }}
              subagents={derivedSubagentRows}
              onOpenBackgroundAgent={handleOpenSubagentTab}
              onOpenSubagentsPanel={handleOpenSubagentsPanel}
              parentThreadId={activeThreadSubagentParentId}
              parentThreadTitle={activeSubagentParentTitle}
              onReturnToParentThread={selectThread}
              activeSubagentMeta={activeSubagentHeaderMeta}
              bottomPanelVisible={bottomPanelVisible}
              bottomPanelShortcutHint={effectiveBindings("toggle-bottom-panel", keyboardState.bindings).join(" / ")
                .replaceAll("CmdOrCtrl", "Ctrl").replaceAll("Control", "Ctrl")}
              onToggleBottomPanel={() => requestTerminalPanel("toggle-bottom")}
              showRightDrawer={showRightDrawer}
              onToggleRightDrawer={() => setShowRightDrawer((v) => !v)}
              showWorkspaceToggleOnHome={true}
              rightDrawerShortcutHint={effectiveBindings("toggle-changes", keyboardState.bindings).join(" / ")
                .replaceAll("CmdOrCtrl", "Ctrl").replaceAll("Control", "Ctrl")}
            />
          </div>}
        </header>}

        {/* Pinned Summary Banner (置顶摘要 1:1) */}
        {pinnedSummaryVisible && activeRoute === "thread" && (
          <div className="pinned-summary-banner">
            <div className="pinned-summary-left">
              <span className="pinned-summary-title" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <PinIcon size={14} />
                <span>置顶摘要：</span>
              </span>
              <span className="pinned-summary-text">
                {activeThreadObj?.name || activeThreadObj?.preview || "当前正在进行的代码构建与协作任务"}
              </span>
            </div>
            <div className="pinned-summary-actions">
              <button
                type="button"
                className="pinned-summary-link"
                onClick={() => {
                  setInitialWorkbenchTab("summary");
                  setShowRightDrawer(true);
                }}
              >
                查看完整工件与文件变更 →
              </button>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 22, height: 22 }}
                onClick={() => setPinnedSummaryVisible(false)}
                title="隐藏置顶摘要条"
                aria-label="隐藏置顶摘要条"
              >
                <CloseIcon size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Windows 沙箱就绪提示 */}
        {sandboxNotice && activeRoute !== "settings" && activeRoute !== "profile" && activeRoute !== "projects" && (
          <div className={`sandbox-notice-banner ${activeRoute === "home" && !activeThreadId && turns.length === 0 ? "home-compact-pill" : ""}`}>
            <span className="sandbox-notice-text">
              {activeRoute === "home" && !activeThreadId && turns.length === 0
                ? `Windows 沙箱未就绪（${formatWindowsSandboxNotice(sandboxNotice)}）`
                : `Windows 沙箱未就绪（${formatWindowsSandboxNotice(sandboxNotice)}）：Codex 命令将在降级模式下执行。`}
            </span>
            <button
              type="button"
              className="btn-approve"
              disabled={sandboxSettingUp}
              onClick={handleSetupWindowsSandbox}
            >
              {sandboxSettingUp ? "正在启动…" : "安装沙箱"}
            </button>
            <button
              type="button"
              className="mini-link-btn"
              aria-label="忽略 Windows 沙箱提示"
              onClick={() => setSandboxNotice(null)}
            >
              {activeRoute === "home" && !activeThreadId && turns.length === 0 ? "×" : "忽略"}
            </button>
          </div>
        )}

        {/* ── Route Dispatcher ── */}
        {activeRoute === "archive" ? (
          <div className="full-route-view">
            <div className="full-route-container">
              <ArchiveView
                workspaces={workspaces}
                projectMembership={sidebarProjectMembership}
                workspaceHints={workspaceHints}
                refreshToken={`${archiveRefreshTick}:${appServerStatus.connected}`}
                onSelectThread={selectThread}
                onUnarchive={handleUnarchiveThread}
                onDurableRestored={() => refreshCloudRecentRef.current?.()}
                onOpenDurableChat={(chat) => {
                  if (activeRouteRef.current !== "archive") return;
                  setPublishedCloudTarget(null);
                  setCloudDraft({ session: chat.session, title: chat.title, persisted: true, origin: "home" });
                  setActiveRoute("cloud-draft");
                }}
                onDelete={handleDeleteArchivedThread}
                onDeleteAll={handleDeleteAllArchivedThreads}
                onDeleteProject={(threadIds) => deleteArchivedThreads(null, threadIds)}
                onShowToast={showAppToast}
              />
            </div>
          </div>
        ) : activeRoute === "code-review" ? (
          <div className="full-route-view"><div className="full-route-container">
            <RemoteReviewView url={remotePullRequestUrl}
              scope={JSON.stringify([modelAccountIdentity, appServerStatus.connected, appServerStatus.binaryPath, appServerStatus.appServerVersion])}
              onOpenUrl={openRemotePullRequest} onBack={() => setActiveRoute(turns.length > 0 ? "thread" : "home")} />
          </div></div>
        ) : activeRoute === "review" ? (
          <div className="full-route-view">
            <div className="full-route-container">
              <CodeReviewView
                key={activeWorkspace?.path || ""}
                workspacePath={activeWorkspace?.path}
                branches={gitContextCwd === activeWorkspace?.path ? gitBranches : []}
                defaultBranch={gitContextCwd === activeWorkspace?.path ? gitStatus?.defaultBranch : null}
                repositoryReady={gitContextCwd === activeWorkspace?.path}
                commits={gitCommits}
                busy={reviewBusy}
                lastResult={reviewLastResult}
                reviewResult={latestReview}
                reviewFindings={reviewFindings.comments.filter(comment => comment.threadId === latestReview?.threadId)}
                unresolvedFindings={reviewFindings.unresolved.filter(comment => comment.threadId === latestReview?.threadId)}
                onOpenReviewFinding={(finding) => {
                  setSelectedReviewFinding(finding);
                  setSelectedPreviewFile(finding.absolutePath);
                  setPreviewLine(undefined);
                  setInitialWorkbenchTab("files");
                  setShowRightDrawer(true);
                }}
                onStartReview={handleStartCodeReview}
                onOpenRemotePullRequest={openRemotePullRequest}
                onBack={() => setActiveRoute(turns.length > 0 ? "thread" : "home")}
              />
            </div>
          </div>
        ) : activeRoute === "projects" ? (
          <ProjectsIndexView
            workspaces={workspaces}
            activeWorkspace={activeWorkspace}
            threads={threads}
            currentThreadId={activeThreadId}
            workspaceHints={workspaceHints}
            projectMembership={sidebarProjectMembership}
            projectAppearances={projectAppearances}
            onSetProjectAppearance={handleSetProjectAppearance}
            onSelectWorkspace={handleSelectWorkspace}
            onStartNewChatInProject={(path, project) => {
              if (!project) return startNewThread(path);
              const entity = sidebarProjectMembership.localProjects?.find(
                (item) => item.serverProjectId === project.id || item.id === project.id
              );
              if (entity) return startNewThread(path, entity);
              if (typeof tauriInvoke !== "function") {
                showAppToast("项目身份尚未同步，请刷新后重试。", "error");
                return;
              }
              const navigation = ++navigationRequestRef.current;
              return tauriInvoke<{ workspaces: WorkspaceRootItem[]; projectMembership: SidebarProjectMembership }>(
                "workspace_register_created_project",
                { projectId: project.id }
              )
                .then((registered) => {
                  if (registered?.workspaces?.length) setWorkspaces(registered.workspaces);
                  if (registered?.projectMembership) setSidebarProjectMembership(registered.projectMembership);
                  if (navigation !== navigationRequestRef.current) return;
                  const synced = registered?.projectMembership?.localProjects?.find(
                    (item) => item.serverProjectId === project.id || item.id === project.id
                  );
                  if (!synced) {
                    showAppToast("项目身份尚未同步，请刷新后重试。", "error");
                    return;
                  }
                  return startNewThread(path, synced);
                })
                .catch(() => {
                  if (navigation === navigationRequestRef.current) {
                    showAppToast("项目身份尚未同步，请刷新后重试。", "error");
                  }
                });
            }}
            onSelectThread={selectThread}
            onPickNewFolder={handlePickNewFolder}
            onRemoveWorkspace={handleRemoveWorkspace}
            onRevealPath={handleRevealPath}
            onDeleteThread={handleDeleteThread}
            onRenameThread={handleRenameThread}
            pinnedThreadIds={pinnedThreadIds}
            onTogglePinThread={handleTogglePinThread}
            onArchiveProjectThread={(thread, allowRunning) => handleArchiveThread(thread, undefined, { allowRunning })}
            onArchiveProjectThreads={handleArchiveProjectThreads}
            isProjectPinned={isProjectPinned}
            onSetProjectPinned={pinnedProjectIds ? setProjectPinned : undefined}
            refreshToken={projectsRefreshToken}
            onProjectsChanged={(created) => {
              const syncPromise = created?.id
                ? tauriInvoke<{ workspaces: WorkspaceRootItem[]; projectMembership: SidebarProjectMembership }>(
                    "workspace_register_created_project",
                    { projectId: created.id }
                  )
                    .then((registered) => {
                      if (registered?.workspaces?.length) setWorkspaces(registered.workspaces);
                      if (registered?.projectMembership) setSidebarProjectMembership(registered.projectMembership);
                    })
                    .catch(() => {
                      void refreshWorkspacesAndMeta();
                    })
                : refreshWorkspacesAndMeta();
              setProjectsRefreshToken((c) => c + 1);
              refreshThreads();
              return syncPromise;
            }}
            onThreadsChanged={refreshThreads}
            onShowToast={showAppToast}
          />
        ) : activeRoute === "inbox" ? (
          <InboxView
            items={inboxItems}
            loadError={inboxLoadError}
            onRetryLoad={() => setInboxReloadToken((value) => value + 1)}
            onNavigateScheduled={() => setActiveRoute("scheduled")}
            onMarkAllRead={markAllInboxRead}
            onClearAll={() => {
              void requestThemedConfirm({
                title: "清空收件箱",
                description: "确定要清空收件箱中的全部通知吗？",
                confirmLabel: "全部清空",
              }).then((confirmed) => {
                if (!confirmed) return;
                if (!inboxHydrated) inboxHydrationChangesRef.current.cleared = true;
                setInboxItems([]);
              });
            }}
            onDeleteItem={(id, e) => {
              e.stopPropagation();
              if (!inboxHydrated) inboxHydrationChangesRef.current.removed.add(id);
              setInboxItems((prev) => prev.filter((i) => i.id !== id));
            }}
            onToggleRead={(id, e) => {
              e.stopPropagation();
              setInboxItems((prev) =>
                prev.map((i) => (i.id === id ? { ...i, read: !i.read } : i))
              );
            }}
            onSelectNotification={(item) => {
              setInboxItems((prev) =>
                prev.map((i) => (i.id === item.id ? { ...i, read: true } : i))
              );
              if (item.threadId) {
                selectThread(item.threadId);
              } else if (item.kind === "automation") {
                setActiveRoute("scheduled");
              } else {
                setActiveRoute(activeThreadId ? "thread" : "home");
              }
            }}
          />
        ) : activeRoute === "scheduled" ? (
          <div className="full-route-view automations-route">
            <div className="full-route-container automations-route-container">
              <AutomationsView
                activeWorkspaceRoot={activeWorkspace?.path || ""}
                models={models}
                onSelectThread={selectScheduledThread}
                onSelectHistoryThread={selectThread}
                onRunRead={refreshActivitySchedule}
                onNavigationGuardChange={setPersonalizationNavigationGuard}
              />
            </div>
          </div>
        ) : activeRoute === "plugins" || activeRoute === "skills" ? (
          <div className="full-route-view">
            <div className="full-route-container">
              <SkillsMcpView
                activeWorkspaceRoot={activeWorkspace?.path || ""}
                onNavigationChange={updatePluginDirectoryNavigation}
                connectionIdentity={JSON.stringify([modelAccountIdentity, appServerStatus.connected, appServerStatus.binaryPath, appServerStatus.appServerVersion, appServerStatus.userAgent])}
                onConfigUpdated={refreshConfigOverview}
                onRestartAppServer={() => tauriInvoke("app_server_restart", { customCliPath: null })}
                onNavigationGuardChange={setPersonalizationNavigationGuard}
                initialTab={activeRoute === "skills" ? "skills" : "plugins"}
                onOpenSkillFile={handleOpenSkillFile}
                onTrySkill={handleTrySkill}
                onTryPlugin={handleTryPlugin}
                onOpenPluginSettings={(section, hookSelection) => {
                  if (section === "hooks-settings" && typeof setHooksInitialSelection === "function") {
                    setHooksInitialSelection(hookSelection ?? null);
                  }
                  setSettingsInitialSection(section);
                  setActiveRoute("settings");
                }}
                initialPluginMode={pluginDirectoryMode}
                onManagePlugins={handleOpenPluginManagement}
                onManagePlugin={handleOpenDurablePluginManagement}
                onStartSkillCreatorSession={(prompt) => {
                  startNewThread();
                  setThreadPrompt(null, prompt);
                  showAppToast("已启动 $skill-creator 引导会话", "info");
                }}
              />
            </div>
          </div>
        ) : activeRoute === "images" ? (
          <div className="full-route-view images-route-view">
            <div className="full-route-container images-route-container">
              <ImagesView />
            </div>
          </div>
        ) : activeRoute === "gpts" ? (
          <div className="full-route-view gpts-route-view">
            <div className="full-route-container gpts-route-container">
              <GptsView />
            </div>
          </div>
        ) : activeRoute === "sites" ? (
          <div className="full-route-view sites-route-view">
            <div className="full-route-container sites-route-container">
              <SitesView onNavigationChange={updateSitesNavigation} onSaveError={message => showAppToast(message, "error")} />
            </div>
          </div>
        ) : activeRoute === "library-file" && libraryFileId ? (
          <div className="full-route-view library-route-view">
            <div className="full-route-container library-route-container">
              <LibraryFileRoute key={libraryFileId} id={libraryFileId} onClose={closeLibraryFile} />
            </div>
          </div>
        ) : activeRoute === "library" ? (
          <div className={`full-route-view${libraryCleanupTab ? "" : " library-route-view"}`}>
            <div className={`full-route-container${libraryCleanupTab ? "" : " library-route-container"}`}>
              {libraryCleanupTab ? <LibraryCleanupView tab={libraryCleanupTab} onTabChange={setLibraryCleanupTab}
                scope={JSON.stringify([modelAccountIdentity, appServerStatus.connected, appServerStatus.binaryPath, appServerStatus.appServerVersion])} /> : <LibraryView onNavigationChange={updateLibraryNavigation} routeUrl={!isQuickChatWindow && !isThreadWindow} />}
            </div>
          </div>
        ) : activeRoute === "cloud-new-chat" && publishedCloudTarget ? (
          <CloudNewChatView target={publishedCloudTarget} enterBehavior={composerEnterBehavior}
            onBack={() => { setPublishedCloudTarget(null); setActiveRoute("cloud-draft"); }}
            onOpen={session => {
              if (activeRouteRef.current !== "cloud-new-chat") return false;
              setCloudDraft({ session, persisted: true, origin: "cloud-environments" });
              setPublishedCloudTarget(null);
              setActiveRoute("cloud-draft");
              refreshCloudRecentRef.current?.();
              return true;
            }} />
        ) : activeRoute === "cloud-draft" && cloudDraft ? (
          <CloudDraftView key={cloudDraft.session.threadId} session={cloudDraft.session} persisted={cloudDraft.persisted} title={cloudDraft.title}
            backToHome={cloudDraft.origin === "home"}
            onNewPublishedChat={target => {
              if (activeRouteRef.current !== "cloud-draft" || cloudDraftRef.current?.session !== cloudDraft.session) return;
              setPublishedCloudTarget(target);
              setActiveRoute("cloud-new-chat");
            }} onBack={() => {
            if (cloudDraft.origin === "settings") setSettingsInitialSection("codex-cloud");
            setActiveRoute(cloudDraft.origin);
          }} />
        ) : activeRoute === "cloud-environments" || activeRoute === "cloud-draft" || activeRoute === "cloud-create" ? (
          <div className="full-route-view cloud-envs-route-view">
            <div className="full-route-container cloud-envs-route-container">
              <CloudEnvironmentsView key={activeRoute === "cloud-create" ? "create-link" : "list"}
                onCloseCreate={activeRoute === "cloud-create" ? closeCloudCreate : undefined}
                returnFocusId={cloudDraft?.origin === "cloud-environments" ? cloudDraft.session.binding.configId : undefined} onOpenDraft={(session, persisted) => {
                if (activeRoute === "cloud-create" && activeRouteRef.current !== "cloud-create") return;
                setCloudDraft({ session, persisted, origin: activeRoute === "cloud-create" ? "home" : "cloud-environments" });
                setActiveRoute("cloud-draft");
              }} />
            </div>
          </div>
        ) : activeRoute === "settings" || activeRoute === "worktrees" ? (
          <div className="settings-full-route-view">
            <SettingsView
              profileSummary={settingsProfileSummary}
              onOpenProfile={() => setActiveRoute("profile")}
              bottomPanelLauncher={{
                visible: bottomPanelLauncherVisible === true,
                busy: bottomPanelLauncherVisible === null || bottomPanelLauncherSaving,
                save: value => void saveBottomPanelLauncher(value),
              }}
              cloudEnvironmentFocusId={cloudDraft?.origin === "settings" ? cloudDraft.session.binding.configId : undefined}
              onOpenCloudDraft={(session, persisted) => {
                setCloudDraft({ session, persisted, origin: "settings" });
                setActiveRoute("cloud-draft");
              }}
              onOpenLibraryStorage={(tab) => { setLibraryCleanupTab(tab); setActiveRoute("library"); }}
              environmentTarget={environmentTarget}
              onRunEnvironmentAction={runEnvironmentAction}
              environmentProjects={mergeHookRoots(workspaces.map(workspace => workspace.path), sidebarProjectMembership.localProjects?.flatMap(project => project.rootPaths) ?? []).map(path => ({ path, name: sidebarProjectMembership.localProjects?.find(project => project.rootPaths.includes(path))?.name || workspaces.find(workspace => workspace.path === path)?.label || baseNameFsPath(path) || path }))}
              onAddEnvironmentProject={() => void handlePickNewFolder()}
              workspaceRoots={mergeHookRoots(workspaces.map(workspace => workspace.path), sidebarProjectMembership.localProjects?.find(project => project.id === sidebarProjectMembership.selectedProjectId)?.rootPaths ?? [])}
              projectRootLabels={Object.fromEntries(
                mergeHookRoots(workspaces.map(workspace => workspace.path), sidebarProjectMembership.localProjects?.flatMap(project => project.rootPaths) ?? [])
                  .map(path => [path, sidebarProjectMembership.localProjects?.find(project => project.rootPaths.includes(path))?.name || workspaces.find(workspace => workspace.path === path)?.label || baseNameFsPath(path) || path])
              )}
              installedPluginsSummary={installedPluginsSummary}
              hooksInitialSelection={hooksInitialSelection}
              onClearHooksInitialSelection={() => setHooksInitialSelection(null)}
              onOpenHooksSettings={openHooksSettings}
              accountIdentity={modelAccountIdentity}
              onAccountChanged={() => void refreshAccount()}
              onNavigationGuardChange={setPersonalizationNavigationGuard}
              onPluginNavigationChange={updatePluginManagementNavigation}
              onOpenPluginMarketplace={handleOpenPluginMarketplace}
              onOpenPluginDirectoryDetail={handleOpenManagedPluginDirectory}
              onNotify={showAppToast}
              onRetryAppshotsEntry={() => setAppshotsEntryRetryRevision(value => value + 1)}
              archiveViewProps={{
                workspaces,
                projectMembership: sidebarProjectMembership,
                workspaceHints,
                refreshToken: `${archiveRefreshTick}:${appServerStatus.connected}`,
                onSelectThread: selectThread,
                onUnarchive: handleUnarchiveThread,
                onDurableRestored: () => refreshCloudRecentRef.current?.(),
                onOpenDurableChat: chat => {
                  if (activeRouteRef.current !== "settings") return;
                  setPublishedCloudTarget(null);
                  setCloudDraft({ session: chat.session, title: chat.title, persisted: true, origin: "home" });
                  setActiveRoute("cloud-draft");
                },
                onDelete: handleDeleteArchivedThread,
                onDeleteAll: handleDeleteAllArchivedThreads,
                onDeleteProject: threadIds => deleteArchivedThreads(null, threadIds),
                onShowToast: showAppToast,
              }}
              notificationState={notificationState}
              gitPreferencesState={gitPreferencesState}
              codeReviewPreferencesState={codeReviewPreferencesState}
              externalImportsState={externalImportsState}
              onRunEnvironmentCommand={(cwd, command) => {
                if (pendingTermCommand) throw Error("终端已有待处理命令，请先查看终端。");
                setTerminalTargetCwd(cwd);
                setShowTerminal(true);
                setPendingTermCommand({ id: Date.now(), command, cwd });
              }}
              appearanceState={appearanceState}
              keyboardState={keyboardState}
              composerEnterBehavior={composerEnterBehavior}
              composerEnterSaving={composerEnterSaving}
              composerEnterError={composerEnterError}
              onSetComposerEnterBehavior={handleSetComposerEnterBehavior}
              followUp={{ mode: followUpMode, saving: followUpSaving, error: followUpError, onChange: handleSetFollowUpMode }}
              contextUsage={{ visible: contextUsageVisible, saving: contextUsageSaving, error: contextUsageError, onChange: handleSetContextUsageVisible }}
              appLanguage={{
                localeOverride: appLocaleOverride,
                saving: appLocaleSaving,
                error: appLocaleError,
                onChange: value => void handleSetAppLocaleOverride(value),
              }}
              confirmBeforeClose={{
                mode: confirmBeforeClose,
                saving: confirmBeforeCloseSaving,
                error: confirmBeforeCloseError,
                onChange: value => void handleSetConfirmBeforeClose(value),
              }}
              windowCloseBehavior={{
                behavior: windowCloseBehavior,
                saving: windowCloseBehaviorSaving,
                error: windowCloseBehaviorError,
                onChange: value => void handleSetWindowCloseBehavior(value),
              }}
              defaultFullView={{
                enabled: defaultWorkspaceFullView,
                saving: defaultWorkspaceFullViewSaving,
                error: defaultWorkspaceFullViewError,
                onChange: value => void handleSetDefaultWorkspaceFullView(value),
              }}
              reasoningEfforts={{
                enabledEfforts: enabledReasoningEfforts,
                saving: enabledReasoningEffortsSaving,
                error: enabledReasoningEffortsError,
                onChange: next => void handleSetEnabledReasoningEfforts(next),
              }}
              composerSpellCheck={{
                enabled: composerSpellCheck,
                saving: composerSpellCheckSaving,
                error: composerSpellCheckError,
                onChange: value => void handleSetComposerSpellCheck(value),
              }}
              focusCompletedResponses={{
                enabled: focusCompletedResponses,
                saving: focusCompletedResponsesSaving,
                error: focusCompletedResponsesError,
                onChange: value => void handleSetFocusCompletedResponses(value),
              }}
              collapseTestFiles={{
                enabled: collapseTestFiles,
                saving: collapseTestFilesSaving,
                error: collapseTestFilesError,
                onChange: value => void handleSetCollapseTestFiles(value),
              }}
              appServerStatus={appServerStatus}
              models={getPickerModels(models)}
              initialSection={activeRoute === "worktrees" ? "worktrees" : settingsInitialSection}
              activeWorkspaceRoot={activeWorkspace?.path || ""}
              petPreferencesState={petPreferencesState}
              petVisible={petVisible && !desktopMiniPetVisible}
              desktopPetWindowVisible={desktopMiniPetVisible}
              onTogglePetVisible={handleToggleInAppPet}
              onNewChatInWorktree={handleNewChatInWorktree}
              onRestartAppServer={(cliPath) =>
                tauriInvoke("app_server_restart", {
                  customCliPath: cliPath || null,
                })
              }
              temporaryModelProviderId={providerResolution.isTemporary ? providerResolution.effectiveProviderId : null}
              temporaryCustomModelProviders={temporaryCustomProviders}
              onSelectTemporaryModelProvider={handleSelectTemporaryModelProvider}
              onCreateTemporaryModelProvider={handleOpenCreateTemporaryProvider}
              onEditTemporaryModelProvider={handleEditTemporaryProvider}
              onDeleteTemporaryModelProvider={handleDeleteTemporaryProvider}
              onConfigUpdated={async () => { await refreshConfigOverview(); if (typeof refreshModelProviders !== "undefined") await refreshModelProviders(typeof activeWorkspace !== "undefined" ? activeWorkspace?.path || undefined : undefined); await modelSelection.refreshPreferences(); await refreshModels(); }}
              onNavigateRoute={(r) => {
                if (r === "plugins" || r === "skills") setPluginDirectoryMode("browse");
                setActiveRoute(r);
              }}
            />
          </div>
        ) : activeRoute === "profile" ? (
          <div className="settings-full-route-view profile-full-route-view">
            <ProfileSettings
              fullPage
              accountIdentity={modelAccountIdentity}
              connectionIdentity={JSON.stringify([appServerStatus.connected, appServerStatus.binaryPath, appServerStatus.appServerVersion, appServerStatus.userAgent])}
              onNavigationGuardChange={setPersonalizationNavigationGuard}
              onBackToSettings={() => {
                setSettingsInitialSection((prev) => (prev === "profile" ? "general-settings" : prev));
                setActiveRoute("settings");
              }}
              onOpenPlugins={() => {
                setPluginDirectoryMode("browse");
                setActiveRoute("plugins");
              }}
              onOpenSites={() => setActiveRoute("sites")}
              onOpenSkills={() => {
                setPluginDirectoryMode("browse");
                setActiveRoute("skills");
              }}
            />
          </div>
        ) : activeRoute === "chatgpt-thread" ? (
          <ChatgptConversationPane messages={visibleChatConversation?.messages ?? []}
            pending={!!visibleChatConversation?.pending} loadingHistory={!!chatHistoryLoad?.pending}
            readOnly={visibleChatConversation?.readOnly === true}
            remoteActivity={visibleChatConversation?.history ? getChatgptHistoryActivity(visibleChatConversation.history) : "idle"}
            error={visibleChatConversation?.error ?? chatHistoryLoad?.error ?? null}
            onRetryHistory={chatHistoryLoad?.error ? () => setChatHistoryRetry(value => value + 1) : undefined}
            composer={renderChatgptComposer()} />
        ) : activeRoute === "home" || (!activeThreadId && turns.length === 0) ? (
          /* ── Home / New Task View ── */
          <div className="home-hero-container">
            <div className="home-hero-center" data-product-mode={productMode}>
              <div className="home-hero-logo-wrap">
                <CodexHomeIcon />
              </div>

              {productMode === "chatgpt" && (
                <div className="home-chatgpt-greeting">
                  <h1 className="home-greeting-title">今天想聊点什么？</h1>
                </div>
              )}
              <div className="home-greeting-wrap">
                <h1 className="home-greeting-title">
                  {!projectName ? "我们要构建什么？" : (
                    <>
                      {gitStatus?.isGitRepo ? "你想让我们在 " : "我们应该在"}
                      <button
                        ref={homeProjectTriggerRef}
                        type="button"
                        className="home-project-inline-btn"
                        onClick={() => setShowHomeProjectPopover((v) => !v)}
                        aria-haspopup="dialog"
                        aria-expanded={showHomeProjectPopover}
                        aria-controls={showHomeProjectPopover ? "home-project-picker" : undefined}
                        title="点击切换本地项目文件夹"
                      >
                        {projectName}
                      </button>
                      {gitStatus?.isGitRepo ? " 中构建什么？" : "中做些什么？"}
                    </>
                  )}
                </h1>

                {projectName && showHomeProjectPopover && (
                    <WorkspacePopover
                      workspaces={homePickerWorkspaces}
                      activeWorkspacePath={activeWorkspace?.path || ""}
                      activeProjectId={homeProject?.id}
                      onSelectWorkspace={handleSelectHomeProject}
                      onCreateProject={() => setHomeProjectCreateKey(createIdempotencyKey())}
                      onClearProject={() => { void startNewThread(undefined, undefined, true); }}
                      triggerRef={homeProjectTriggerRef}
                      composerRef={composerTextareaRef}
                      onClose={() => setShowHomeProjectPopover(false)}
                    />
                )}
              </div>
            </div>

            <div className="home-composer-dock">
              {serverGoal && serverGoal.status !== "complete" && (
                <ThreadGoalBanner
                  goal={serverGoal}
                  onEdit={() => setShowGoalModal(true)}
                  onTogglePause={handleToggleGoalPause}
                  onClear={handleClearGoal}
                />
              )}

              {!showPopoutModal && (
              <ComposerBox
                chatgptMode={productMode === "chatgpt" || (!!workHomeSession && workHomeModels.isWorkModel === false)}
                registerAppshotInput={registerAppshotInput}
                  dictationSessionKey={homeCloud.active ? "home-cloud" : promptDraftKey}
                voicePreferences={voicePreferencesState.preferences}
                onDictationRecorded={voicePreferencesState.recordDictation}
                composerEnterBehavior={composerEnterBehavior}
                followUpMode={followUpMode}
                spellCheck={composerSpellCheck}
                persistentTurnStatus={homeCloud.active ? null : activePersistentTurnStatus}
                hookReviewIndicator={!homeCloud.active && !(productMode === "chatgpt" || (!!workHomeSession && workHomeModels.isWorkModel === false)) && appServerStatus.connected ? (
                  <ComposerHookReview
                    cwd={homeWorkspace?.path || null}
                    connectionIdentity={JSON.stringify([modelAccountIdentity, appServerStatus.connected, appServerStatus.binaryPath, appServerStatus.appServerVersion])}
                    onOpenHooksSettings={() => openHooksSettings(null)}
                  />
                ) : undefined}
                keyBindings={keyboardState.bindings}
                submissionDisabled={homeCloud.active ? !homeCloud.canSend : workHomeSession
                  ? !appServerStatus.connected || workHomeModels.loading || workHomeModels.pending || chatPreparingState
                    || (workHomeModels.isWorkModel !== false && workMessagePreparation?.status !== "ready") || sendStartPendingRef.current.has(threadRequestRef.current)
                  : queueBusy || modelSelection.selectionPending || !!modelSelection.selectionDisabledReason || sendStartPendingRef.current.has(threadRequestRef.current)}
              variant="home"
              homeCloud={homeCloud}
              onCreateCloudEnvironment={() => setActiveRoute("cloud-create")}
              onManageCloudEnvironments={() => { setSettingsInitialSection("codex-cloud"); setActiveRoute("settings"); }}
              promptInput={homeCloud.active ? homeCloud.entry?.text ?? homeCloud.prompt : promptInput}
              onPromptInputChange={homeCloud.active ? homeCloud.setPrompt : setPromptInput}
              onSendMessage={homeCloud.active ? () => {
                const navigation = navigationRequestRef.current;
                return homeCloud.send(session => {
                  if (activeRouteRef.current !== "home" || navigationRequestRef.current !== navigation) return false;
                  setCloudDraft({ session, persisted: true, origin: "home" });
                  setActiveRoute("cloud-draft");
                  refreshCloudRecentRef.current?.();
                  return true;
                });
              } : handleSendMessage}
              onInterruptTurn={handleInterruptTurn}
              onQueueMessage={handleEnqueueFollowup}
              isStreaming={!homeCloud.active && isStreaming}
              workspaces={composerWorkspaces}
              activeWorkspace={homeWorkspace}
              onSelectWorkspace={handleSelectWorkspace}
              onClearWorkspace={handleClearWorkspace}
              onPickNewFolder={handlePickNewFolder}
              gitStatus={homeWorkspace ? gitStatus : null}
              gitBranches={homeWorkspace ? gitBranches : []}
              onSwitchBranch={handleSwitchBranch}
              onCreateBranch={handleCreateBranch}
              useWorktree={!!homeWorkspace && useWorktree}
              onSetUseWorktree={setUseWorktree}
              permissionMode={permissionMode}
              effectivePermissionMode={permissionMode === "custom" ? "auto" : permissionMode}
              onSelectPermissionMode={handleSelectPermissionMode}
              onOpenPermissionDocs={() => void handleAppCommand("documentation")}
              onOpenGoal={() => setShowGoalModal(true)}
              onOpenGoalDialog={openGoalModal}
              recentThreads={threads.slice(0, 5).map(t => ({ id: t.id, title: t.name || t.preview || t.id }))}
              onSelectRecentThread={selectThread}
              models={workHomeSession ? workMessagePreparation?.status === "ready" ? workMessagePreparation.hostModels : [] : models}
              workModelPicker={homeWorkPicker}
              modelsLoading={workHomeSession ? !workMessagePreparation && !workMessageError : modelsLoading}
              modelsError={workHomeSession ? workMessageError ?? (workMessagePreparation?.status === "not-ready" ? "Work 所需的模型或设置暂时不可用，请重新读取。" : null) : modelsError}
              onRefreshModels={workHomeSession ? () => setWorkMessageRevision(value => value + 1) : refreshModels}
              selectedModelId={workHomeSession ? workMessagePreparation?.status === "ready" ? workMessagePreparation.model : "" : selectedModelId}
              defaultModelSelected={workHomeSession ? false : defaultModelSelected}
              modelReadOnlyReason={null}
              modelDisplayLabel={workHomeSession && workMessagePreparation?.status !== "ready" ? "Work 模型未就绪" : null}
              modelProviders={workHomeSession || homeCloud.active || typeof mergedModelProviders === "undefined" ? undefined : mergedModelProviders}
              activeModelProviderId={typeof providerResolution !== "undefined" ? providerResolution.effectiveProviderId : undefined}
              defaultModelProviderId={typeof modelProviderCatalog !== "undefined" ? modelProviderCatalog.defaultProviderId : undefined}
              isTemporaryModelProvider={!workHomeSession && !homeCloud.active && typeof providerResolution !== "undefined" && providerResolution.isTemporary}
              providerReadOnlyReason={typeof modelProviderCatalog !== "undefined" && modelProviderCatalog.managedProviderId ? "服务提供商由组织策略管理" : null}
              onSelectTemporaryModelProvider={typeof handleSelectTemporaryModelProvider !== "undefined" ? handleSelectTemporaryModelProvider : undefined}
              onSetDefaultModelProvider={typeof modelProviderCatalog !== "undefined" && modelProviderCatalog.canChangeDefault && typeof handleSetDefaultModelProvider !== "undefined" ? handleSetDefaultModelProvider : undefined}
              onCreateTemporaryModelProvider={typeof handleOpenCreateTemporaryProvider !== "undefined" ? handleOpenCreateTemporaryProvider : undefined}
              onEditTemporaryModelProvider={typeof handleEditTemporaryProvider !== "undefined" ? handleEditTemporaryProvider : undefined}
              onDeleteTemporaryModelProvider={typeof handleDeleteTemporaryProvider !== "undefined" ? handleDeleteTemporaryProvider : undefined}
              onOpenModelProviderSettings={typeof openModelProviderSettings !== "undefined" ? openModelProviderSettings : undefined}
              onSelectModel={handleSelectComposerModel}
              reasoningEffort={workHomeSession && workMessagePreparation?.status === "ready" ? workMessagePreparation.reasoningEffort ?? "" : reasoningEffort}
              onSelectReasoningEffort={setReasoningEffort}
              fastMode={workHomeSession ? false : fastMode}
              serviceTier={workHomeSession ? null : modelSelection.serviceTier}
              serviceTierAccess={modelSelection.serviceTierAccess}
              modelEligibilityContext={modelSelection.eligibilityContext}
              selectionPending={workHomeSession ? !workMessagePreparation && !workMessageError : modelSelection.selectionPending}
              selectionError={workHomeSession ? workHomeModels.isWorkModel === false ? workHomeModels.error
                : workHomeModels.error || workMessageError || (workMessagePreparation?.status === "not-ready" ? "Work 所需的模型或设置暂时不可用，请重新读取。" : null) : modelSelection.selectionError}
              selectionDisabledReason={workHomeSession ? null : modelSelection.selectionDisabledReason}
              recentModelConfigurations={modelSelection.recentModelConfigurations}
              onSelectServiceTier={modelSelection.selectTier}
              onSelectConfiguration={modelSelection.selectConfiguration}
              onResetModelToDefault={handleResetModelToDefault}
              onToggleFastMode={toggleFastMode}
              planMode={planMode}
              onTogglePlanMode={handleTogglePlanMode}
              attachedFiles={homeCloud.active ? [] : attachedFiles}
              plainTextMode={composerPlainTextMode}
              pastedTexts={homeCloud.active ? [] : composerPastedTexts}
              onAddPastedText={handleAddPastedText}
              onRemovePastedText={handleRemovePastedText}
              commentAttachments={homeCloud.active ? [] : composerCommentAttachments}
              onRemoveCommentAttachment={handleRemoveCommentAttachment}
              onClearCommentAttachments={handleClearCommentAttachments}
              onJumpToCommentFile={openPreviewFile}
              selectedTextAttachments={homeCloud.active ? [] : composerSelectedTextItems}
              onRemoveSelectedTextAttachment={handleRemoveMainSelectedText}
              onUpdateSelectedTextAttachmentComment={handleUpdateMainSelectedTextComment}
              onClearSelectedTextAttachments={handleClearMainSelectedTexts}
              onMentionSelected={handleMentionSelected}
              hasActiveThread={false}
              isWorktreeThread={false}
              contextUsagePercent={null}
              guardianDenialCount={0}
              shareAvailable={false}
              mcpServers={mcpSubmenuServers}
              mcpLoading={mcpSubmenuLoading}
              mcpError={mcpSubmenuError}
              onOpenMcpSubmenu={handleOpenMcpSubmenu}
              skillsLoading={skillsLoading}
              plugins={composerPlugins}
              apps={composerApps}
              customPrompts={customPrompts}
              appshots={homeCloud.active ? [] : appshots}
              attachmentScopeKey={appshotScope}
              pendingAppshotIds={homeCloud.active ? [] : appshotsEntry.pendingIds}
              onRemoveAppshot={id => setScopedAppshots(appshotScope, current => current.filter(item => item.id !== id))}
              onAttachFiles={handleAttachFiles}
              onAppshot={handleAppshot}
              onAddAttachedFiles={homeCloud.active ? undefined : (newFiles) =>
                setAttachedFiles((prev) => mergeAttachmentItems(prev, newFiles))
              }
              onRemoveAttachedFile={handleRemoveAttachedFile}
              workspaceFiles={homeWorkspace ? workspaceFiles : []}
              workspaceFileHits={homeWorkspace ? workspaceFileHits : []}
              skills={skills}
              onSlashAction={handleSlashAction}
              textareaRef={composerTextareaRef}
            />
              )}
            </div>
          </div>
        ) : (
          /* ── Active Local Conversation Stream (/local/:clientThreadId) ── */
          <>
            <div className="timeline-scroll-pane" ref={timelineScrollRef} onScroll={(event) => {
              const pane = event.currentTarget;
              followTimelineRef.current = pane.scrollHeight - pane.scrollTop - pane.clientHeight <= 64;
              const nextShow = shouldShowScrollToBottom({
                scrollHeight: pane.scrollHeight,
                scrollTop: pane.scrollTop,
                clientHeight: pane.clientHeight,
              });
              setShowScrollToBottom((prev) => (prev === nextShow ? prev : nextShow));
            }}>
              {loadingThread && <div role="status">正在加载会话…</div>}
              {historyError && <div role="alert">{historyError} <button type="button" onClick={() => {
                if (turnsCursorRef.current) void loadEarlierTurns();
                else if (activeThreadId) void selectThread(activeThreadId);
              }}>重试</button></div>}
              <ThreadFindBar
                open={showFindBar}
                onClose={() => setShowFindBar(false)}
                turns={turns}
                threadId={activeThreadId ?? undefined}
                focusToken={findBarFocusToken}
                scope={findBarScope}
                onScopeChange={setFindBarScope}
                onOpenDiff={() => openWorkbenchTab("changes")}
              />
              <TextSelectionToolbar
                containerRef={timelineScrollRef}
                allowAskInSideChat={canOpenSideChat}
                onAddToChat={(text) => {
                  handleAddMainSelectedText(createSelectedTextAttachment(text, { kind: "response" }));
                  composerTextareaRef.current?.focus();
                }}
                onAskInSideChat={(text, opts) => {
                  void handleOpenSideChat(undefined, {
                    reuseExisting: true,
                    forceNewTab: opts?.forceNewTab,
                    selectedTextAttachment: createSelectedTextAttachment(text, { kind: "response" }),
                  });
                }}
              />
              {/* Right-Side User Message Navigation Rail */}
              {turns.filter(t => t.items.some(i => i.type === "userMessage" || i.type === "user")).length >= 4 && <div className="thread-user-message-navigation-rail">
                {turns
                  .filter((t) => t.items.some((i) => i.type === "userMessage" || i.type === "user"))
                  .map((turn, uIdx) => {
                    const txt = turn.items.filter(i => i.type === "userMessage" || i.type === "user").map(extractTextFromItem).join(" ");
                    const bookmarks = (activeThreadId && bookmarkedTurnIds[activeThreadId]) || [];
                    const isBookmarked = bookmarks.includes(turn.id);
                    return (
                      <button
                        key={turn.id}
                        type="button"
                        className={`user-turn-jump-dot ${isBookmarked ? "bookmarked" : ""}`}
                        title={`${isBookmarked ? "★ [已收藏] " : ""}跳转到第 ${uIdx + 1} 条提问: ${txt.slice(0, 40)}`}
                        aria-label={`跳转到第 ${uIdx + 1} 条提问: ${txt.slice(0, 40)}`}
                        onClick={() => {
                          const el = document.getElementById(`turn-user-${turn.id}`);
                          el?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }}
                      />
                    );
                  })}
              </div>}

              <div className="timeline-content-wrapper">
                {(hasMoreTurns || loadingEarlierTurns) && (
                  <div className="load-earlier-row">
                    <button
                      type="button"
                      className="turn-action-mini-btn"
                      disabled={loadingEarlierTurns}
                      onClick={loadEarlierTurns}
                    >
                      {loadingEarlierTurns ? "正在加载更早的轮次…" : "↑ 加载更早的轮次"}
                    </button>
                  </div>
                )}
                {turns.map((turn, turnIndex) => {
                  const userItems = turn.items.filter(
                    (i) => i.type === "userMessage" || i.type === "user"
                  );

                  const knownNonMessageTypes = new Set([
                    "userMessage",
                    "user",
                    "reasoning",
                    "thought",
                    "commandExecution",
                    "command",
                    "execCommand",
                    "toolCall",
                    "fileChange",
                    "diff",
                    "file_change",
                    "patchAutoReviewDenial",
                    "plan",
                    "mcpToolCall",
                    "mcpCall",
                    "mcp",
                    "webSearch",
                    "search",
                    "imageView",
                    "imageGeneration",
                    "image",
                    "contextCompaction",
                    "enteredReviewMode",
                    "exitedReviewMode",
                    "collabAgentToolCall",
                    "subAgentActivity",
                    "dynamicToolCall",
                    "functionCallOutput",
                    "hookPrompt",
                    "sleep",
                    "modelRerouted",
                  ]);
                  const messages = turn.items.filter(
                    (i) =>
                      i.type === "agentMessage" ||
                      i.type === "assistantMessage" ||
                      i.type === "assistant" ||
                      !knownNonMessageTypes.has(i.type)
                  );
                  const planItems = turn.items.filter((i) => i.type === "plan");

                  let lastSubstantiveItemIdx = -1;
                  for (let idx = turn.items.length - 1; idx >= 0; idx--) {
                    const t = turn.items[idx]?.type;
                    if (
                      t !== "userMessage" &&
                      t !== "user" &&
                      t !== "patchAutoReviewDenial" &&
                      t !== "hookPrompt" &&
                      t !== "modelRerouted"
                    ) {
                      lastSubstantiveItemIdx = idx;
                      break;
                    }
                  }
                  const activeThinkingItemIdx = (() => {
                    if (!isStreaming || turn.status !== "running" || lastSubstantiveItemIdx < 0) {
                      return -1;
                    }
                    const tail = turn.items[lastSubstantiveItemIdx];
                    if (tail.type !== "reasoning" && tail.type !== "thought") return -1;
                    if (
                      tail.status === "completed" ||
                      tail.status === "failed" ||
                      tail.status === "interrupted" ||
                      tail.status === "cancelled" ||
                      tail.status === "aborted" ||
                      tail.status === "declined"
                    ) {
                      return -1;
                    }
                    return lastSubstantiveItemIdx;
                  })();

                  const turnHookStats = computeTurnHookStats(turn.hookRuns);
                  const deferPlansAfterFooter =
                    planItems.length > 0 && (messages.length > 0 || Boolean(turnHookStats));
                  const runningHookLabel = hasRunningHooks(turn.hookRuns)
                    ? getRunningHookLabel(turn.hookRuns)
                    : null;
                  const hasNonUserTurnItems =
                    turn.items.some(item => item.type !== "userMessage" && item.type !== "user");
                  const isInterruptedTurn =
                    turn.status === "interrupted" ||
                    turn.status === "cancelled" ||
                    turn.status === "aborted";
                  const turnDurationMs =
                    typeof turn.durationMs === "number" && Number.isFinite(turn.durationMs)
                      ? turn.durationMs
                      : turn.completedAt && turn.startedAt
                        ? turn.completedAt - turn.startedAt
                        : null;
                  const hasAssistantContent =
                    hasNonUserTurnItems ||
                    isInterruptedTurn ||
                    Boolean(turnHookStats) ||
                    Boolean(runningHookLabel) ||
                    (isStreaming && turn.status === "running");

                  const effectiveUserItems = userItems.length > 1
                    ? [userItems.find((it) => !it.id?.startsWith("u-") && !it.id?.startsWith("pending-")) || userItems[0]]
                    : userItems;
                  const userContent = effectiveUserItems.map(restoreAppshotHistory);
                  const userText = userContent.map(item => item.text).join("\n\n");
                  const userAppshots = userContent.flatMap(item => item.appshots);
                  const userImages = userContent.flatMap(item => item.nonAppshotImageUrls);
                  const assistantAnswerText = messages.map(extractTextFromItem).join("\n\n");
                  const renderCommand = (cmd: TurnItem, cIdx: number) => (
                        <CommandExecutionCard key={cmd.id || cIdx} item={cmd} turnStatus={turn.status}
                          onOpenFile={openPreviewFile} />
                      );
                  const renderFileChange = (fc: TurnItem, fIdx: number) => (
                    <FileChangeCard key={fc.id || fIdx} item={fc} turnStatus={turn.status}
                      approval={fc.type === "fileChange" && fc.status === "inProgress" ? fileChangeApprovalForItem(activePendingRequests, turn.id, fc.id) : undefined}
                      autoReviewDenial={fc.type === "fileChange" && fc.id && fc.status !== "completed"
                        ? turn.items.find(item => item.type === "patchAutoReviewDenial" && item.targetItemId === fc.id) : undefined}
                      cwd={fc.cwd || activeThreadObj?.cwd || activeWorkspace?.path} onOpenFile={openPreviewFile} />
                  );
                  const renderPlan = (plan: TurnItem, pIdx: number) => (
                    <ProposedPlanCard
                      key={plan.id || pIdx}
                      content={extractTextFromItem(plan)}
                      completed={!(isStreaming && turn.status === "running")}
                      onCopy={async (copiedText) => {
                        await copyThreadText(copiedText, "✓ 已复制计划内容");
                      }}
                      onOpenFile={openPreviewFile}
                    />
                  );
                  const renderMcpCall = (call: TurnItem, mcIdx: number) => (
                    <McpCallCard key={call.id || mcIdx} item={call}
                      onOpenSchedule={activeThreadId ? (id, trigger) => {
                        const open = () => {
                          threadScheduleTrigger.current = trigger;
                          setThreadScheduleTask({ id, threadId: activeThreadId });
                        };
                        if (personalizationNavigationGuardRef.current?.(open) !== false) open();
                      } : undefined} />
                  );
                  const renderWebSearch = (search: TurnItem, wsIdx: number) => (
                    <WebSearchActivityRow key={search.id || wsIdx} item={search} />
                  );
                  const renderImage = (img: TurnItem, imIdx: number) => {
                        if (img.type === "imageGeneration") return <GeneratedImageCard
                          key={img.id || imIdx} item={img} turnStatus={turn.status}
                          onOpenFile={path => { openPreviewFile(path); }} />;
                        const path = img.path || img.savedPath || "";
                        return (
                          <button
                            key={img.id || imIdx}
                            type="button"
                            className="image-item-activity-row"
                            onClick={() => {
                              if (path) {
                                openPreviewFile(path);
                              }
                            }}
                          >
                            <span>已查看图片</span>
                            <span className="mono ellipsis" title={path}>
                              {path.split(/[/\\]/).pop() || ""}
                            </span>
                          </button>
                        );
                      };
                  const renderSystemEvent = (evt: TurnItem, sIdx: number) => (
                    <SystemEventActivityRow
                      key={evt.id || sIdx}
                      item={evt}
                      hookText={evt.type === "hookPrompt" ? formatHookPromptItemText(evt) : undefined}
                    />
                  );
                  const renderMessage = (msg: TurnItem, mIdx: number) => (
                        <MarkdownView
                          key={msg.id || mIdx}
                          content={extractTextFromItem(msg)}
                          onOpenFile={openPreviewFile}
                          onOpenFileExternal={handleOpenExternalFile}
                          onRevealInExplorer={handleRevealFileInExplorer}
                          onReadFileContents={handleReadFileContents}
                          onOpenExternalUrl={handleOpenExternalUrl}
                        />
                      );
                  const renderThought = (item: TurnItem, itemIdx: number) => {
                    const reasoningText = extractReasoningText(item);
                    const itemIsThinking = itemIdx === activeThinkingItemIdx;
                    if (!reasoningText.trim() && !itemIsThinking) return null;
                    const itemDurationMs =
                      typeof item.durationMs === "number" && Number.isFinite(item.durationMs)
                        ? item.durationMs
                        : typeof item.completedAt === "number" && typeof item.startedAt === "number"
                          ? Math.max(0, item.completedAt - item.startedAt)
                          : turnDurationMs;
                    return (
                      <ReasoningActivityBlock
                        key={item.id || itemIdx}
                        text={reasoningText}
                        isThinking={itemIsThinking}
                        durationMs={itemDurationMs}
                        renderContent={(content) => (
                          <MarkdownView
                            content={content}
                            onOpenFile={openPreviewFile}
                            onOpenFileExternal={handleOpenExternalFile}
                            onRevealInExplorer={handleRevealFileInExplorer}
                            onReadFileContents={handleReadFileContents}
                            onOpenExternalUrl={handleOpenExternalUrl}
                          />
                        )}
                      />
                    );
                  };

                  return (
                    <React.Fragment key={turn.id}>
                      {userItems.length > 0 && (
                        <div
                          id={`turn-user-${turn.id}`}
                          className={`user-turn-block${userAppshots.length || userImages.length ? " user-turn-appshots" : ""}`}
                        >
                          {(userAppshots.length > 0 || userImages.length > 0) && <div className="appshot-history-strip"><div className="appshot-history-items">
                            <UserImageAttachments key={`${modelAccountIdentity}:${turn.id}:images`} id={`${turn.id}:images`} sources={userImages} />
                            {userAppshots.map((context, index) => <AppshotAttachment
                              key={`${modelAccountIdentity}:${turn.id}:${index}`} id={`${turn.id}:appshot:${index}`}
                              context={context} variant="thread" />)}
                          </div></div>}
                          {(userText.length > 0 || userAppshots.length === 0) && (
                            <UserMessageBubble
                              text={userText}
                              sentAtMs={turn.startedAt}
                              isStreaming={isStreaming}
                              showActions
                              onOpenFile={openPreviewFile}
                              onCopy={(copiedText) => copyThreadText(copiedText, "✓ 已复制提问内容")}
                              onCommitEdit={(nextText) => handleEditUserMessageTurn(turn, nextText)}
                            />
                          )}
                          {turnHookStats && (turnHookStats.blockedSources.length > 0 || turnHookStats.feedbackMessages.length > 0) && (
                            <div className="turn-hook-badge-row">
                              {turnHookStats.blockedSources.length > 0 ? (
                                <>
                                  <button
                                    type="button"
                                    className="turn-hook-badge is-blocked"
                                    onClick={() => openHooksSettings(resolveHookSourceDeepLink(turnHookStats.blockedSources, activeThreadObj?.cwd || activeWorkspace?.path))}
                                  >
                                    Hook 已阻止此消息
                                  </button>
                                  {turnHookStats.blockedMessages.map((msg, idx) => (
                                    <p key={idx} className="turn-hook-blocked-detail">{msg}</p>
                                  ))}
                                </>
                              ) : (
                                <button
                                  type="button"
                                  className="turn-hook-badge is-feedback"
                                  onClick={() => openHooksSettings(resolveHookSourceDeepLink(turnHookStats.feedbackMessages.map(item => item.source), activeThreadObj?.cwd || activeWorkspace?.path))}
                                >
                                  钩子反馈
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {hasAssistantContent && (
                        <div
                          id={`turn-${turn.id}`}
                          className="assistant-turn-block"
                        >
                          <h4 className="sr-only">ChatGPT 说：</h4>

                          <ThreadActivityTimeline
                            turn={turn}
                            isStreaming={isStreaming && turn.status === "running"}
                            subagentLookup={subagentLookup}
                            parentModel={selectedModelName || selectedModelId || null}
                            onOpenSubagent={handleOpenSubagentTab}
                            hasActiveSubagents={hasActiveSubagents}
                            hasPendingSubagentApproval={hasPendingSubagentApproval}
                            isPendingApproval={(item) => {
                              if (item.type === "fileChange" && item.status === "inProgress") {
                                return Boolean(fileChangeApprovalForItem(activePendingRequests, turn.id, item.id));
                              }
                              if (
                                ["commandExecution", "command", "execCommand", "toolCall"].includes(item.type) &&
                                (item.status === "inProgress" || item.status === "running") &&
                                item.id
                              ) {
                                return activePendingRequests.some(
                                  (req) =>
                                    (req.method === "item/commandExecution/requestApproval" ||
                                      req.method === "execCommandApproval") &&
                                    req.params?.turnId === turn.id &&
                                    (req.params?.itemId === item.id || req.params?.callId === item.id)
                                );
                              }
                              return false;
                            }}
                            renderItem={(item, index) => {
                              switch (item.type) {
                                case "userMessage": case "user": case "patchAutoReviewDenial": return null;
                                case "reasoning": case "thought": return renderThought(item, index);
                                case "commandExecution": case "command": case "execCommand": case "toolCall": return renderCommand(item, index);
                                case "fileChange": case "diff": case "file_change": return renderFileChange(item, index);
                                case "plan": return typeof deferPlansAfterFooter === "boolean" && deferPlansAfterFooter ? null : renderPlan(item, index);
                                case "mcpToolCall": case "mcpCall": case "mcp": return renderMcpCall(item, index);
                                case "dynamicToolCall": case "functionCallOutput": case "collabAgentToolCall": case "subAgentActivity": return <ToolCallCards items={[item]} onOpenThread={selectThread} subagentLookup={subagentLookup} parentModel={selectedModelName || selectedModelId || null} onOpenSubagent={handleOpenSubagentTab} />;
                                case "webSearch": case "search": return renderWebSearch(item, index);
                                case "imageView": case "imageGeneration": case "image": return renderImage(item, index);
                                case "contextCompaction": case "enteredReviewMode": case "exitedReviewMode": case "hookPrompt": case "sleep": case "modelRerouted": return renderSystemEvent(item, index);
                                default: return renderMessage(item, index);
                              }
                            }}
                          />

                          {isInterruptedTurn && (
                            <div className="thread-interrupted-status" role="status">
                              {formatInterruptedTurnLabel(turnDurationMs)}
                            </div>
                          )}

                          {runningHookLabel && (
                            <div className="turn-hook-running-pill" role="status">
                              <span className="status-spinner-dot" style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--accent-blue, #3b82f6)", display: "inline-block" }} />
                              <span>正在运行钩子：{runningHookLabel}…</span>
                            </div>
                          )}

                          {(messages.length > 0 || Boolean(turnHookStats)) && !(isStreaming && turn.id === activeTurnId) && (
                            <AssistantTurnFooter
                              text={assistantAnswerText}
                              isMostRecentTurn={turnIndex === turns.length - 1}
                              sentAtMs={turn.completedAt ?? turn.startedAt}
                              onCopy={(copiedText) => copyThreadText(copiedText, "✓ 已复制回答内容")}
                              onFork={() => handleForkChat(turn.id)}
                              onRollbackBeforeTurn={
                                /^[0-9a-f]{8}-/i.test(turn.id) && !isStreaming && !revertSubmitting
                                  ? () => setRevertConfirmTurnId(turn.id)
                                  : undefined
                              }
                              hookStatsCount={turnHookStats?.count ?? 0}
                              onOpenHookStats={
                                turnHookStats ? () => setActiveHookStatsDialog(turnHookStats) : undefined
                              }
                              hookStatsSlot={
                                turnHookStats ? (
                                  <HookStatsTrigger
                                    stats={turnHookStats}
                                    onOpen={() => setActiveHookStatsDialog(turnHookStats)}
                                  />
                                ) : undefined
                              }
                            />
                          )}

                          {deferPlansAfterFooter && planItems.map(renderPlan)}

                          {/* Initial empty streaming placeholder before first activity/text arrives */}
                          {isStreaming && turn.status === "running" && !hasNonUserTurnItems && (
                            <div className="live-running-indicator" style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 0", color: "var(--text-secondary)", fontSize: "var(--text-sm)" }}>
                              <span className="status-spinner-dot" style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--accent-blue, #3b82f6)", display: "inline-block", animation: "pulse 1.2s infinite" }} />
                              <span>正在准备回复...</span>
                            </div>
                          )}
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}

                {autoReview && autoReview.threadId === activeThreadId && (
                  <div
                    className={`auto-review-banner ${
                      autoReview.active ? "active" : "done"
                    }`}
                  >
                    <span className="auto-review-dot" />
                    {autoReview.active
                      ? "自动审批审查中：Auto-review 正在评估本次操作…"
                      : `自动审批已完成${autoReview.decision ? `（${autoReview.decision}）` : ""}`}
                  </div>
                )}

                {planSteps.length > 0 && (
                  <PlanPanel steps={planSteps} explanation={planExplanation} defaultCollapsed={true} />
                )}

                {turnDiffFiles.length > 0 && (
                  <TurnDiffPanel
                    files={turnDiffFiles}
                    collapseTestFiles={collapseTestFiles}
                    onOpenFile={(filePath) => {
                      openPreviewFile(filePath);
                    }}
                    onViewChanges={() => openWorkbenchTab("changes")}
                  />
                )}

                <HookStatsDialog
                  stats={activeHookStatsDialog}
                  onClose={() => setActiveHookStatsDialog(null)}
                />
              </div>
            </div>

            {/* Floating Follow-up Composer + Bottom-Docked Approvals / Questions / Plan Confirmation */}
            <div className="floating-composer-dock">
              <ThreadScrollToBottomButton
                visible={showScrollToBottom}
                isWorking={isStreaming}
                onClick={handleScrollToBottom}
              />
              <div className="floating-composer-inner">
              {/* Official Thread Goal Banner mounted directly above composer */}
              {serverGoal && serverGoal.status !== "complete" && (
                <ThreadGoalBanner
                  goal={serverGoal}
                  onEdit={() => setShowGoalModal(true)}
                  onTogglePause={handleToggleGoalPause}
                  onClear={handleClearGoal}
                />
              )}

                {!showPopoutModal && renderApprovals()}
                {!showPopoutModal && derivedSubagentRows.length > 0 && (
                  <ComposerBackgroundSubagentsTray
                    rows={derivedSubagentRows}
                    onOpenSubagent={handleOpenSubagentTab}
                    onStopAll={handleStopAllSubagents}
                  />
                )}
                {activeSubagentReadonly ? (
                  <div
                    className="bg-agent-readonly-footer"
                    data-testid="main-subagent-readonly-footer"
                  >
                    只读视图 · 该子智能体由父代理自动托管
                  </div>
                ) : (
                  !showPopoutModal && renderThreadComposer()
                )}
              </div>
            </div>
          </>
        )}

      </main>
        {/* Interactive PTY Terminal Dock */}
        {terminalWasOpened.current && (
          <TerminalDock
            open={showTerminal && !isCloudChatRoute}
            cwd={terminalTargetCwd ?? activeWorkspace?.path ?? ""}
            onClose={() => setShowTerminal(false)}
            panelRequest={terminalPanelRequest}
            onPanelRequestHandled={request => setTerminalPanelRequest(current => current === request ? null : current)}
            onBottomVisibilityChange={setBottomPanelVisible}
            pendingCommand={pendingTermCommand}
            pendingAction={environmentActionWaiter.current?.scope === environmentActionScope ? pendingEnvironmentAction : null}
            onActionResult={handleEnvironmentActionResult}
            onCommandHandled={handleTerminalCommandHandled}
          />
        )}
      </div>

      {showThreadSchedule && threadScheduleTask && <div className="automation-thread-outlet">
        <AutomationsView key={threadScheduleTask.id} activeWorkspaceRoot={activeWorkspace?.path || ""} models={models}
          onSelectThread={selectThread} onNavigationGuardChange={setPersonalizationNavigationGuard}
          threadTask={{ ...threadScheduleTask, onClose: () => {
            setThreadScheduleTask(null);
            threadScheduleTrigger.current?.focus({ preventScroll: true });
          } }} />
      </div>}
      {/* ── 4. Right-Hand Diff & File Review Workbench ── */}
      <DiffDrawer
        workspaceRoots={workbenchWorkspaceRoots}
        threadId={activeThreadId}
        connectionIdentity={JSON.stringify([modelAccountIdentity, appServerStatus.connected, appServerStatus.binaryPath, appServerStatus.appServerVersion, appServerStatus.userAgent])}
        open={showRightDrawer && !isCloudChatRoute && !showThreadSchedule}
        shortcutRequest={workbenchShortcutRequest ?? undefined}
        onShortcutHandled={requestId => setWorkbenchShortcutRequest(current => current?.requestId === requestId ? null : current)}
        gitPreferences={gitPreferencesState.preferences}
        gitPreferencesReady={gitPreferencesState.ready}
        recordedTurnDiff={turnDiffFiles.map(file => file.diff).join("\n\n")}
        cwd={activeWorkspace?.path || ""}
        gitStatus={gitContextCwd === activeWorkspace?.path ? gitStatus : null}
        branches={gitContextCwd === activeWorkspace?.path ? gitBranches : []}
        turns={turns}
        onRefreshGit={refreshGitStatus}
        onClose={() => setShowRightDrawer(false)}
        selectedPreviewFile={selectedPreviewFile}
        previewRequestId={previewRequestId}
        previewLine={previewLine}
        previewLineRange={previewLineRange}
        directoryReveal={directoryReveal}
        onFilePreviewHandlerChange={registerSkillFilePreviewHandler}
        onFileAccess={rememberWorkspaceFile}
        onSelectPreviewFile={setSelectedPreviewFile}
        onSendReviewComment={(comment) => handleSendMessage(comment)}
        onAddCommentAttachment={handleAddCommentAttachment}
        reviewTarget={reviewDiffTarget?.threadId === activeThreadId && reviewDiffTarget.accountIdentity === modelAccountIdentity ? reviewDiffTarget : null}
        modelReviewComments={reviewFindings.comments}
        selectedReviewFinding={reviewFindings.comments.find(comment => comment.id === selectedReviewFinding?.id) ?? null}
        initialTab={initialWorkbenchTab}
        initialTabRequestKey={initialWorkbenchTabKey}
        onOpenTerminal={() => requestTerminalPanel("open-terminal")}
        onOpenSideChat={() => {
          void handleOpenSideChat();
        }}
        onFocusMainChat={() => {
          focusMainChatOrApproval();
        }}
        sideChatTabs={activeSideChatTabs}
        activeSideChatTabId={activeSideChatTabId}
        sideChatFocusToken={sideChatFocusToken}
        canOpenSideChat={canOpenSideChat}
        sideChatDisabledReason={sideChatUnavailableReason ?? undefined}
        sideChatModel={selectedModelName || selectedModelId || null}
        sideChatReasoningEffort={reasoningEffort || null}
        sideChatServiceTier={modelSelection.serviceTier ?? null}
        onSelectSideChatTab={handleSelectSideChatTab}
        onCloseSideChatTab={handleCloseSideChatTab}
        onSendSideChatMessage={handleSendSideChatMessage}
        onInterruptSideChat={handleInterruptSideChat}
        onRetrySideChatOpen={handleRetrySideChatOpen}
        onRecreateSideChat={handleRecreateSideChat}
        onSideChatDraftChange={handleSideChatDraftChange}
        onAddSideChatSelection={handleAddSideChatSelection}
        onRemoveSideChatSelection={handleRemoveSideChatSelection}
        onRenameSideChatTab={handleRenameSideChatTab}
        onArchiveSideChatTab={handleArchiveSideChatTab}
        onDeleteSideChatTab={handleDeleteSideChatTab}
        onRespondSideChatApproval={(_tabId, id, result, generation) => {
          void handleRespondServerRequest(id, result, generation);
        }}
        onRespondSideChatApprovalError={(_tabId, id, message, generation) => {
          void handleRespondServerRequestError(id, message, generation);
        }}
        onOpenSideChatFile={openPreviewFile}
        onRevealInExplorer={handleRevealFileInExplorer}
        onReadFileContents={handleReadFileContents}
        onOpenExternalUrl={handleOpenExternalUrl}
        subagents={derivedSubagentRows}
        subagentRecords={childThreadsStore}
        subagentLookup={subagentLookup}
        subagentLoadingIds={subagentLoadingIds}
        subagentPendingRequests={pendingRequests}
        subagentResponseStates={requestResponses}
        selectedSubagentId={selectedSubagentPanelId}
        selectedSubagentDisplayName={selectedSubagentPanelName}
        onSelectSubagent={(cid, name) => {
          setSelectedSubagentPanelId(cid);
          setSelectedSubagentPanelName(name ?? null);
          if (cid) {
            const row = derivedSubagentRowsRef.current.find((r) => r.conversationId === cid);
            void hydrateSubagentThread(cid, {
              canInteract: row?.canInteract ?? false,
              isClosed: row?.isClosed ?? false,
            });
          }
        }}
        backgroundAgentTabs={activeBackgroundAgentTabs}
        activeBackgroundAgentId={activeBackgroundAgentId}
        backgroundAgentFocusToken={backgroundAgentFocusToken}
        onOpenBackgroundAgentTab={(cid, name) => handleOpenSubagentTab(cid, name)}
        onCloseBackgroundAgentTab={handleCloseBackgroundAgentTab}
        onRespondSubagentRequest={handleRespondServerRequest}
        onRespondSubagentRequestError={handleRespondServerRequestError}
        onSendSubagentMessage={handleSendSubagentMessage}
        onInterruptSubagent={handleInterruptSubagent}
        onOpenSubagentInMainView={(cid) => {
          void selectThread(cid);
        }}
        onOpenBrowserSettings={() => {
          setSettingsInitialSection("browser-use");
          setActiveRoute("settings");
        }}
      />

      {/* ── 5. AGENTS.md Modal ── */}
      {homeProjectCreateKey && activeRoute === "home" && (
        <ProjectEditDialog
          key={homeProjectCreateKey}
          onSave={handleCreateHomeProject}
          onClose={() => {
            if (homeProjectCreateKeyRef.current !== homeProjectCreateKey) return;
            homeProjectCreateKeyRef.current = null;
            setHomeProjectCreateKey(null);
            requestAnimationFrame(() => {
              if (activeRouteRef.current === "home" && document.hasFocus()) homeProjectTriggerRef.current?.focus();
            });
          }}
        />
      )}
      {showAgentsMdModal && (
        <AgentsMdModal
          cwd={activeWorkspace?.path || ""}
          initialContent={agentsMdInfo.content}
          onClose={() => setShowAgentsMdModal(false)}
          onSaved={(newContent) => {
            setAgentsMdInfo((prev) => ({ ...prev, content: newContent }));
          }}
        />
      )}

      {/* ── 5b. Hotkey Window / Quick Chat Popout Modal (Ctrl+Alt+O) ── */}
      {showKeyboardShortcuts && (
        <KeyboardShortcutsDialog
          bindings={keyboardState.bindings}
          primaryNumberShortcutTarget={keyboardState.primaryNumberShortcutTarget}
          hasWorkbench={showRightDrawer}
          onClose={() => setShowKeyboardShortcuts(false)}
          hasActiveThread={activeThreadObj !== null}
          hasWorkspace={activeWorkspace?.path != null}
        />
      )}
      {showPopoutModal && (
        <div className="hotkey-modal-overlay" onClick={() => { setShowPopoutModal(false); setComposerFocusRequest((request) => request + 1); }}>
          <div className="hotkey-modal-box" onClick={(e) => e.stopPropagation()}>
            <HotkeyWindow
              threadId={activeThreadId}
              turns={turns}
              isStreaming={isStreaming}
              loading={loadingThread}
              error={historyError}
              composer={renderThreadComposer()}
              approvals={renderApprovals()}
              onNewChat={() => { void startNewThread(); }}
              onClose={() => { setShowPopoutModal(false); setComposerFocusRequest((request) => request + 1); }}
              onOpenMainApp={() => {
                setShowPopoutModal(false);
                setActiveRoute(activeThreadId ? "thread" : "home");
                setComposerFocusRequest((request) => request + 1);
              }}
            />
          </div>
        </div>
      )}

      {/* ── 6. Floating Mini Virtual Pet Companion Widget ── */}
      <MiniPetWidget
        visible={petVisible && !desktopMiniPetVisible && petPreferencesState.ready}
        species={petPreferencesState.preferences.selectedAvatarId ?? "codex"}
        size={petPreferencesState.preferences.petSize}
        visibility={petPreferencesState.preferences.petVisibility}
        isStreaming={isStreaming}
        status={petStatus}
        pendingApprovalCount={activePendingRequests.length}
        installedPets={petPreferencesState.pets}
        onQuickPrompt={(prompt) => handleSendMessage(prompt)}
        onNewChat={() => { void startNewThread(); }}
        onOpenSettings={(slug) => {
          setSettingsInitialSection((slug as SettingsSectionSlug) || "pets");
          setActiveRoute("settings");
        }}
        onClose={() => setPetVisible(false)}
      />

      {/* ── 7. Global Ctrl+K Quick Search & Command Palette Modal ── */}
      <QuickSearchModal
        open={showQuickSearch}
        mode={quickSearchMode}
        initialQuery={quickSearchInitialQuery}
        threads={threads}
        chatHistoryReady={chatHistoryReady}
        pinnedThreadIds={pinnedThreadIds}
        skills={skills}
        projectScripts={projectScripts}
        workspacePath={activeWorkspace?.path}
        workspaceRoots={workbenchWorkspaceRoots}
        workspaceLabel={searchScopeProjects?.length === 1 ? searchScopeProjects[0].name : undefined}
        getChatProjectLabel={getChatProjectLabel}
        recentFiles={workbenchWorkspaceRoots.flatMap(root => recentFilesByWorkspace[fileDedupeKey(root)] ?? [])}
        onClose={() => setShowQuickSearch(false)}
        onSelectThread={selectThread}
        onSearchFiles={() => setQuickSearchMode("files")}
        onSearchChats={() => setQuickSearchMode("chats")}
        onSelectFile={(filePath, isDirectory, chosenRoot) => {
          const cwd = activeWorkspace?.path || "";
          if (chosenRoot && !fileSearchRoot(filePath, [chosenRoot])) return;
          if (isDirectory) {
            const root = chosenRoot ?? fileSearchRoot(filePath, workbenchWorkspaceRoots);
            if (!root) return;
            setDirectoryReveal({ cwd, root, path: filePath });
            setShowRightDrawer(true);
          } else {
            explicitFileScopeRef.current = chosenRoot ? { cwd, path: filePath, root: chosenRoot } : null;
            openPreviewFile(filePath);
          }
        }}
        onSelectSkill={(skillId) => {
          setPromptInput((prev) => `${prev} $${skillId} `);
          composerTextareaRef.current?.focus();
        }}
        onNavigateSettings={(slug) => {
          setSettingsInitialSection(slug);
          setActiveRoute("settings");
        }}
        onNavigateRoute={(route) => {
          setActiveRoute(route);
        }}
        onStartNewChat={startNewThread}
        onOpenFolder={handlePickNewFolder}
        onTriggerCommand={(cmd) => {
          setShowTerminal(true);
          setPendingTermCommand({ id: Date.now(), command: cmd });
        }}
        onCopyLastCodeBlock={() => {
          void handleCopyLastCodeBlock();
        }}
        slashContext={quickSearchSlashContext}
        onOpenSlashSubmenu={(command) => {
          setShowQuickSearch(false);
          setPromptInput(command.command);
          setComposerFocusRequest((request) => request + 1);
          if (command.submenuId === "mcp") handleOpenMcpSubmenu();
        }}
        onSelectSlashCommand={(command) => {
          if (command.disabled) return;
          if (command.hasSubmenu && command.submenuId) {
            setPromptInput(command.command);
            setComposerFocusRequest((request) => request + 1);
            if (command.submenuId === "mcp") handleOpenMcpSubmenu();
            return;
          }
          if (command.action) handleSlashAction(command.action);
          if (command.insertText) {
            setPromptInput(command.insertText);
            setComposerFocusRequest((request) => request + 1);
          }
        }}
      />

      {/* ── 8. Thread Goal Editor Modal & Official P09/P11 /status, /memories & /feedback Dialogs ── */}
      <ThreadGoalModal
        isOpen={showGoalModal}
        onClose={() => setShowGoalModal(false)}
        initialObjective={serverGoal?.objective || promptInput.replace(/^\/goal\s*/, "")}
        isExistingGoal={Boolean(serverGoal)}
        onSaveGoal={handleSaveGoal}
        onClearGoal={handleClearGoal}
      />

      {renderStatusDialog()}

      <ComposerMemoriesDialog
        isOpen={showMemoriesDialog}
        onClose={() => setShowMemoriesDialog(false)}
        threadId={activeThreadId}
        useMemories={threadUseMemories}
        generateMemories={threadGenerateMemories}
        onToggleUseMemories={(next) => {
          setThreadUseMemories(next);
        }}
        onToggleGenerateMemories={async (next) => {
          const previous = threadGenerateMemories;
          setThreadGenerateMemories(next);
          if (activeThreadId) {
            try {
              await setThreadMemoryMode(callAppServer, activeThreadId, next);
            } catch (error) {
              setThreadGenerateMemories(previous);
              throw error;
            }
          }
        }}
        showImportButton={false}
        importSupported={false}
      />

      {renderFeedbackDialog()}

      {/* ── 9. Global In-App Toast Banner ── */}
      {activityArchive && activityArchive.scope === activityScope && activityOnly && (
        <ActivityArchiveDialog count={activityArchive.targets.length}
          hasRunning={activityArchive.targets.some(activityThreadIsRunning)}
          onArchive={() => confirmActivityArchive(activityArchive)} onClose={() => setActivityArchive(null)} />
      )}
      {shareThreadId && <ShareThreadDialog
        key={shareThreadId}
        threadId={shareThreadId}
        title={threads.find(thread => thread.id === shareThreadId)?.name ?? undefined}
        onClose={() => setShareThreadId(null)}
      />}
      {windowCloseConfirmOpen && !isQuickChatWindow && (
        <div
          className="settings-confirm-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget && !windowCloseSubmitting) {
              setWindowCloseConfirmOpen(false);
            }
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
            if (event.key === "Escape" && !windowCloseSubmitting) {
              event.preventDefault();
              event.stopPropagation();
              setWindowCloseConfirmOpen(false);
            }
          }}
        >
          <div
            id="window-close-confirm-dialog"
            className="settings-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="window-close-confirm-title"
          >
            <h4 id="window-close-confirm-title">确定要关闭窗口吗？</h4>
            <label className="window-close-confirm-checkbox" htmlFor="window-close-confirm-dont-ask">
              <input
                id="window-close-confirm-dont-ask"
                type="checkbox"
                checked={windowCloseDontAskAgain}
                disabled={windowCloseSubmitting}
                onChange={(event) => setWindowCloseDontAskAgain(event.target.checked)}
              />
              <span>不再询问</span>
            </label>
            <div className="settings-confirm-actions">
              <button
                id="window-close-confirm-cancel"
                type="button"
                className="settings-confirm-cancel"
                autoFocus
                disabled={windowCloseSubmitting}
                onClick={() => setWindowCloseConfirmOpen(false)}
              >
                取消
              </button>
              <button
                id="window-close-confirm-submit"
                type="button"
                className="settings-confirm-submit"
                disabled={windowCloseSubmitting}
                onClick={() => void handleConfirmWindowClose()}
              >
                关闭窗口
              </button>
            </div>
          </div>
        </div>
      )}
      {revertConfirmTurnId && !isQuickChatWindow && (
        <div
          className="settings-confirm-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !revertSubmitting) {
              setRevertConfirmTurnId(null);
            }
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
            if (event.key === "Escape" && !revertSubmitting) {
              event.preventDefault();
              event.stopPropagation();
              setRevertConfirmTurnId(null);
            }
          }}
        >
          <div
            id="revert-turn-confirm-dialog"
            className="settings-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="revert-turn-confirm-title"
          >
            <h4 id="revert-turn-confirm-title">确认回滚到此轮次之前？</h4>
            <p style={{ margin: "6px 0 12px", fontSize: 13, lineHeight: 1.5, color: "var(--text-secondary)" }}>
              回滚将丢弃该轮次及之后的对话历史与变更记录，且不可撤销。
            </p>
            <div className="settings-confirm-actions">
              <button
                type="button"
                className="settings-confirm-cancel"
                autoFocus
                disabled={revertSubmitting}
                onClick={() => setRevertConfirmTurnId(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="settings-confirm-submit"
                disabled={revertSubmitting}
                onClick={() => void handleRevertToTurn(revertConfirmTurnId)}
              >
                {revertSubmitting ? "回滚中…" : "确认回滚"}
              </button>
            </div>
          </div>
        </div>
      )}
      {fullAccessConfirmScope && !isQuickChatWindow && (
        <div
          className="settings-confirm-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setFullAccessConfirmScope(null);
            }
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setFullAccessConfirmScope(null);
            }
          }}
        >
          <div
            id="full-access-confirm-dialog"
            className="settings-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="full-access-confirm-title"
          >
            <h4 id="full-access-confirm-title">要开启完整访问权限吗？</h4>
            <p style={{ margin: "6px 0 12px", fontSize: 13, lineHeight: 1.5, color: "var(--text-secondary)" }}>
              开启后，Codex 可在无需逐次确认的情况下直接修改工作区文件、运行终端命令并访问网络与已连接应用。请确认仅在可信项目中启用。
            </p>
            <div className="settings-confirm-actions">
              <button
                id="full-access-confirm-cancel"
                type="button"
                className="settings-confirm-cancel"
                autoFocus
                onClick={() => setFullAccessConfirmScope(null)}
              >
                取消
              </button>
              <button
                id="full-access-confirm-submit"
                type="button"
                className="settings-confirm-submit"
                onClick={() => {
                  const targetScope = fullAccessConfirmScope;
                  setFullAccessConfirmScope(null);
                  workPermissionRevision.current++;
                  setPermissionModes((previous) => ({ ...previous, [targetScope]: "full" }));
                }}
              >
                开启完整访问
              </button>
            </div>
          </div>
        </div>
      )}
      {appshotPickerOpen && !isQuickChatWindow && (
        <div
          className="settings-confirm-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget && !appshotCapturingKey) {
              setAppshotPickerOpen(false);
            }
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
            if (event.key === "Escape" && !appshotCapturingKey) {
              event.preventDefault();
              event.stopPropagation();
              setAppshotPickerOpen(false);
            }
          }}
        >
          <div
            id="appshots-target-picker-dialog"
            data-testid="appshots-target-picker"
            className="settings-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="appshots-target-picker-title"
            style={{ width: 480, maxWidth: "calc(100vw - 32px)" }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 8 }}>
              <h4 id="appshots-target-picker-title" style={{ margin: 0 }}>选择要捕获的应用窗口</h4>
              <button
                type="button"
                data-testid="appshots-target-refresh"
                className="settings-confirm-cancel"
                disabled={appshotTargetsLoading || Boolean(appshotCapturingKey)}
                onClick={() => void refreshAppshotTargets()}
              >
                {appshotTargetsLoading ? "刷新中…" : "刷新"}
              </button>
            </div>
            <p style={{ margin: "0 0 10px", fontSize: 12, color: "var(--text-secondary)" }}>
              将通过本地隔离进程捕获目标窗口画面与可访问性文本（不包含最小化或 Codex 自身窗口）。
            </p>
            {appshotTargetsError && (
              <div
                data-testid="appshots-target-error"
                role="alert"
                style={{
                  marginBottom: 10,
                  padding: "8px 10px",
                  borderRadius: 8,
                  border: "1px solid var(--border-default)",
                  background: "var(--bg-secondary)",
                  color: "#e05d5d",
                  fontSize: 12,
                }}
              >
                {appshotTargetsError}
              </div>
            )}
            <div
              data-testid="appshots-target-list"
              style={{
                maxHeight: 300,
                overflowY: "auto",
                borderTop: "1px solid var(--border-subtle)",
                borderBottom: "1px solid var(--border-subtle)",
                marginBottom: 12,
              }}
            >
              {appshotTargetsLoading && appshotTargets.length === 0 ? (
                <div style={{ padding: "18px 8px", fontSize: 13, color: "var(--text-secondary)", textAlign: "center" }}>
                  正在扫描可捕获窗口…
                </div>
              ) : appshotTargets.length === 0 ? (
                <div
                  data-testid="appshots-target-empty"
                  style={{ padding: "18px 8px", fontSize: 13, color: "var(--text-secondary)", textAlign: "center" }}
                >
                  未发现可捕获的可见应用窗口，请打开或还原目标窗口后点击「刷新」。
                </div>
              ) : (
                appshotTargets.map((target) => {
                  const itemKey = `${target.hwnd}:${target.pid}`;
                  const capturing = appshotCapturingKey === itemKey;
                  return (
                    <button
                      key={itemKey}
                      type="button"
                      data-testid="appshots-target-item"
                      data-hwnd={target.hwnd}
                      data-pid={String(target.pid)}
                      data-title={target.title}
                      data-app-name={target.appName}
                      disabled={Boolean(appshotCapturingKey)}
                      onClick={() => void handleSelectAppshotTarget(target)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        width: "100%",
                        padding: "9px 10px",
                        border: "none",
                        borderBottom: "1px solid var(--border-subtle)",
                        background: capturing ? "var(--bg-hover)" : "transparent",
                        color: "var(--text-primary)",
                        textAlign: "left",
                        cursor: appshotCapturingKey ? "wait" : "pointer",
                      }}
                    >
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span
                          style={{
                            display: "block",
                            fontSize: 13,
                            fontWeight: 500,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {target.title}
                        </span>
                        <span
                          style={{
                            display: "block",
                            fontSize: 11,
                            color: "var(--text-tertiary)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {target.appName} ({target.processName} · PID {target.pid})
                        </span>
                      </span>
                      <span style={{ fontSize: 12, color: "var(--text-secondary)", flexShrink: 0 }}>
                        {capturing ? "捕获中…" : "捕获"}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
            <div className="settings-confirm-actions">
              <button
                type="button"
                data-testid="appshots-target-cancel"
                className="settings-confirm-cancel"
                autoFocus
                disabled={Boolean(appshotCapturingKey)}
                onClick={() => setAppshotPickerOpen(false)}
              >
                取消
              </button>
            </div>
          </div>
        </div>
      )}
      {themedDialog && (
        <div
          className="settings-confirm-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeThemedDialog(false);
            }
          }}
        >
          <div
            id="app-themed-dialog"
            className="settings-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="app-themed-dialog-title"
            aria-describedby={themedDialog.description ? "app-themed-dialog-desc" : undefined}
          >
            <h4 id="app-themed-dialog-title">{themedDialog.title}</h4>
            {themedDialog.description && (
              <p
                id="app-themed-dialog-desc"
                style={{
                  margin: "6px 0 12px",
                  fontSize: 13,
                  lineHeight: 1.5,
                  color: "var(--text-secondary)",
                  whiteSpace: "pre-line",
                }}
              >
                {themedDialog.description}
              </p>
            )}
            {themedDialog.kind === "prompt" && (
              <input
                id="app-themed-dialog-input"
                type="text"
                value={themedDialogInput}
                placeholder={themedDialog.placeholder}
                autoFocus
                onFocus={(event) => {
                  if (themedDialog.initialValue) event.currentTarget.select();
                }}
                onChange={(event) => setThemedDialogInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                  if (event.key === "Enter") {
                    event.preventDefault();
                    if (themedDialogInput.trim()) closeThemedDialog(true);
                  }
                }}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "8px 10px",
                  marginTop: themedDialog.description ? 2 : 10,
                  borderRadius: 8,
                  border: "1px solid var(--border-default)",
                  background: "var(--bg-input)",
                  color: "var(--text-primary)",
                  fontSize: 13,
                }}
              />
            )}
            <div className="settings-confirm-actions">
              <button
                type="button"
                className="settings-confirm-cancel"
                autoFocus={themedDialog.kind === "confirm"}
                onClick={() => closeThemedDialog(false)}
              >
                {themedDialog.cancelLabel ?? "取消"}
              </button>
              <button
                type="button"
                className="settings-confirm-submit"
                disabled={themedDialog.kind === "prompt" && !themedDialogInput.trim()}
                onClick={() => closeThemedDialog(true)}
              >
                {themedDialog.confirmLabel ?? "确认"}
              </button>
            </div>
          </div>
        </div>
      )}
      {appToast && (
        <div className={`app-global-toast ${appToast.type || "info"}`}>
          <span>{appToast.message}</span>
          {appToast.action && <button type="button" onClick={appToast.action.onClick}>{appToast.action.label}</button>}
        </div>
      )}
      <TemporaryProviderDialog
        open={tempProviderDialogOpen}
        editingProvider={
          editingTempProviderId
            ? temporaryCustomProviders.find((p) => p.id === editingTempProviderId) ?? null
            : null
        }
        existingProviderIds={mergedModelProviders.map((p) => p.id)}
        onClose={() => {
          setTempProviderDialogOpen(false);
          setEditingTempProviderId(null);
        }}
        onSave={handleSaveTemporaryProvider}
      />
      <TooltipLayer />
    </div>
    </>
  );
};
