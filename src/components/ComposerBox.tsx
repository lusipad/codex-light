import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AppWindow, CircleX, Cloud, FileText, Globe, Lightbulb, Puzzle, Search, Sparkles } from "lucide-react";
import type { DraftAppshot } from "../appshotContext";
import { WorkModelPicker, type WorkModelPickerProps } from "./WorkModelPicker";
import { projectWorkModelPickerState } from "../workModelPickerState";
import { AppshotAttachment } from "./AppshotAttachment";
import {
  FolderIcon,
  LaptopIcon,
  WorktreeIcon,
  BranchIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  PlusIcon,
  MicIcon,
  SendIcon,
  StopIcon,
  CheckIcon,
  ShieldIcon,
  CloseIcon,
} from "./Icons";
import "./ComposerRichInput.css";
import "./ComposerBox.css";

function VoiceWaveIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
      <line x1="5" y1="8.2" x2="5" y2="11.8" />
      <line x1="8.3" y1="5.5" x2="8.3" y2="14.5" />
      <line x1="11.7" y1="6.8" x2="11.7" y2="13.2" />
      <line x1="15" y1="8.2" x2="15" y2="11.8" />
    </svg>
  );
}
import {
  AttachedFileItem,
  GitStatusInfo,
  ModelInfo,
  SkillInfoItem,
  WorkspaceFileHit,
  WorkspaceRootItem,
} from "../types";
import type { McpServerStatusEntry } from "../composerSlashController";
import {
  isComposerEmptyForSlash,
  type AutoReviewDenialItem,
  type CustomPromptItem,
  type SlashCommandContext,
} from "../slashCommands";
import {
  ComposerAutocomplete,
  getAutocompleteItems,
  getSubmenuAutocompleteItems,
  type AutocompleteContext,
  type AutocompleteItem,
  type AutocompleteMode,
  type ComposerAutocompleteSubmenuState,
  type ContextAgentItem,
  type ContextAppItem,
  type ContextPluginItem,
  type RecentModelConfigItem,
} from "./ComposerAutocomplete";
import {
  ComposerAttachmentChip,
  PastedTextChip,
  type ComposerAttachmentGalleryImage,
} from "./ComposerAttachmentChip";
import {
  ComposerContextQuoteChips,
  type ComposerDiffCommentItem,
  type ComposerSelectedTextItem,
} from "./ComposerContextQuoteChips";
import {
  createPastedTextChip,
  detectComposerTrigger,
  shouldConvertPasteToChip,
  type ComposerAttachedFileLike,
  type ComposerMentionRef,
  type ComposerPastedTextChip,
} from "../composerInputSerialization";
import {
  applyAtomicBackspace,
  applyAtomicDelete,
  convertHtmlToMarkdownLite,
  stepCaretAcrossMention,
  tokenizeComposerText,
  transformUrlPasteOverSelection,
  type MentionDescriptor,
} from "../composerInlineTokens";
import { findProseHexColorSwatches } from "../markdownParser";
import {
  resolveComposerInlineFormatShortcut,
  resolveComposerKeyAction,
} from "../composerKeymap";
import { createAttachedFileItem } from "../threadAttachments";
import { ModelSelector } from "./ModelSelector";
import { isTauriRuntime, tauriInvoke } from "../bridge";
import { baseNameFsPath, getMetadata } from "../fsClient";
import {
  DEFAULT_VOICE_PREFERENCES,
  type VoiceDictationEngine,
  type VoicePreferences,
  type VoiceTranscriptionResult,
} from "../voicePreferences";

import type { ComposerEnterBehavior, FollowUpMode } from "../composerPreferences";
import type { useHomeCloudComposer } from "../useHomeCloudComposer";
import { acceleratorFromEvent, type KeyBinding } from "../shortcuts";
import { findModel, getDefaultModel, getSupportedEfforts, getFastServiceTier, resolveServiceTier, getModelEligibility, type ModelConfiguration, type ModelEligibilityContext, type ServiceTierAccess } from "../modelCapabilities";

type ComposerAttachmentOrderItem = { kind: "file" | "appshot" | "pending"; id: string };
function reconcileComposerAttachmentOrder(previous: ComposerAttachmentOrderItem[], files: string[], appshots: string[], pending: string[]): ComposerAttachmentOrderItem[] {
  const next: ComposerAttachmentOrderItem[] = [];
  for (const item of previous) {
    if (item.kind === "pending" && appshots.includes(item.id) && previous.some(other => other.kind === "appshot" && other.id === item.id)) continue;
    const kind = item.kind === "pending" && appshots.includes(item.id) ? "appshot" : item.kind;
    const valid = kind === "file" ? files.includes(item.id) : kind === "appshot" ? appshots.includes(item.id) : pending.includes(item.id);
    if (valid && !next.some(other => other.id === item.id && (other.kind === "file") === (kind === "file"))) next.push({ kind, id: item.id });
  }
  for (const id of pending) if (!next.some(item => item.kind !== "file" && item.id === id) && !appshots.includes(id)) next.unshift({ kind: "pending", id });
  for (const id of appshots) if (!next.some(item => item.kind !== "file" && item.id === id)) next.push({ kind: "appshot", id });
  for (const id of files) if (!next.some(item => item.kind === "file" && item.id === id)) next.push({ kind: "file", id });
  return next.length === previous.length && next.every((item, index) => item.id === previous[index].id && item.kind === previous[index].kind) ? previous : next;
}

const RECENT_MODELS_STORAGE_KEY = "codex:recent-models:v1";

function loadPersistedRecentModels(): RecentModelConfigItem[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(RECENT_MODELS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is RecentModelConfigItem =>
        Boolean(entry && typeof entry === "object" && typeof entry.model === "string" && entry.model.trim())
      )
      .slice(0, 3);
  } catch {
    return [];
  }
}

function savePersistedRecentModel(entry: RecentModelConfigItem): RecentModelConfigItem[] {
  const cleanModel = entry.model.trim();
  if (!cleanModel) return loadPersistedRecentModels();
  const normalized: RecentModelConfigItem = {
    model: cleanModel,
    reasoningEffort: entry.reasoningEffort ?? null,
    serviceTier: entry.serviceTier ?? null,
  };
  const key = `${normalized.model}:${normalized.reasoningEffort ?? ""}:${normalized.serviceTier ?? ""}`;
  const prev = loadPersistedRecentModels().filter(
    (item) => `${item.model}:${item.reasoningEffort ?? ""}:${item.serviceTier ?? ""}` !== key
  );
  const next = [normalized, ...prev].slice(0, 3);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(RECENT_MODELS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota or sandbox errors.
  }
  return next;
}

export interface ComposerBoxProps {
  dictationSessionKey: string;
  composerEnterBehavior: ComposerEnterBehavior;
  followUpMode?: FollowUpMode;
  contextUsageIndicator?: React.ReactNode;
  hookReviewIndicator?: React.ReactNode;
  keyBindings?: KeyBinding[];
  submissionDisabled?: boolean;
  variant: "home" | "thread";
  placement?: "main" | "side";
  showUtilityBar?: boolean;
  sideChatPersistent?: boolean;
  chatgptMode?: boolean;
  promptInput: string;
  onPromptInputChange: (val: string) => void;
  onSendMessage: () => void;
  onQueueMessage: () => void;
  onInterruptTurn?: () => void;
  isStreaming: boolean;
  // Workspace & Git
  workspaces: WorkspaceRootItem[];
  activeWorkspace: WorkspaceRootItem | null;
  onSelectWorkspace: (path: string) => void;
  onClearWorkspace?: () => void;
  onPickNewFolder: () => void;
  remoteHosts?: ReadonlyArray<{ id: string; label: string; connected?: boolean }>;
  activeRemoteHostId?: string | null;
  onSelectRemoteHost?: (hostId: string) => void;
  gitStatus: GitStatusInfo | null;
  gitBranches: string[];
  onSwitchBranch: (branch: string) => void;
  onCreateBranch: (branch: string) => void;
  // Execution mode & permissions
  useWorktree: boolean;
  onSetUseWorktree: (val: boolean) => void;
  homeCloud?: ReturnType<typeof useHomeCloudComposer>;
  onCreateCloudEnvironment?: () => void;
  onManageCloudEnvironments?: () => void;
  permissionMode: "custom" | "ask" | "auto" | "full";
  effectivePermissionMode?: "custom" | "ask" | "auto" | "full";
  onSelectPermissionMode: (mode: "ask" | "auto" | "full") => void;
  onOpenPermissionDocs?: () => void;
  // Model, effort, speed, plan mode
  models: ModelInfo[];
  modelsLoading?: boolean;
  modelsError?: string | null;
  onRefreshModels?: () => void;
  selectedModelId: string;
  defaultModelSelected: boolean;
  onSelectModel: (id: string, useDefault: boolean) => void;
  reasoningEffort: string;
  onSelectReasoningEffort: (effort: string) => void;
  fastMode: boolean;
  onToggleFastMode: () => void;
  serviceTier?: string | null;
  serviceTierAccess?: ServiceTierAccess | null;
  modelEligibilityContext?: ModelEligibilityContext;
  selectionPending?: boolean;
  selectionError?: string | null;
  selectionDisabledReason?: string | null;
  modelReadOnlyReason?: string | null;
  modelDisplayLabel?: string | null;
  workModelPicker?: Omit<WorkModelPickerProps, "open" | "onOpenChange">;
  recentModelConfigurations?: ModelConfiguration[];
  onSelectServiceTier?: (tier: string | null) => void;
  onSelectConfiguration?: (configuration: ModelConfiguration, useDefault?: boolean) => void;
  onResetModelToDefault?: () => void;
  planMode: boolean;
  onTogglePlanMode: () => void;
  // Attachments & Autocomplete
  attachedFiles: readonly ComposerAttachedFileLike[];
  pastedTexts?: ComposerPastedTextChip[];
  onAddPastedText?: (chip: ComposerPastedTextChip) => void;
  onRemovePastedText?: (id: string) => void;
  trackedMentions?: readonly ComposerMentionRef[];
  onMentionSelected?: (mention: ComposerMentionRef) => void;
  /** Disable rich inline mention chips, color swatches & format shortcuts (plain `<textarea>` mode). */
  plainTextMode?: boolean;
  commentAttachments?: readonly ComposerDiffCommentItem[];
  onRemoveCommentAttachment?: (id: string) => void;
  onClearCommentAttachments?: () => void;
  onJumpToCommentFile?: (filePath: string, startLine: number, endLine?: number) => void;
  selectedTextAttachments?: readonly ComposerSelectedTextItem[];
  onRemoveSelectedTextAttachment?: (id: string) => void;
  onUpdateSelectedTextAttachmentComment?: (id: string, comment: string) => void;
  onClearSelectedTextAttachments?: () => void;
  queuedCount?: number;
  onEditLastQueued?: () => void;
  hasActiveApproval?: boolean;
  hasActiveThread?: boolean;
  isWorktreeThread?: boolean;
  contextUsagePercent?: number | null;
  guardianDenialCount?: number;
  shareAvailable?: boolean;
  mcpServers?: ReadonlyArray<McpServerStatusEntry>;
  mcpLoading?: boolean;
  mcpError?: string | null;
  onOpenMcpSubmenu?: () => void;
  skillsLoading?: boolean;
  plugins?: ReadonlyArray<ContextPluginItem>;
  apps?: ReadonlyArray<ContextAppItem>;
  liveAgents?: ReadonlyArray<ContextAgentItem>;
  customAgents?: ReadonlyArray<ContextAgentItem>;
  customPrompts?: ReadonlyArray<CustomPromptItem>;
  autoReviewDenials?: ReadonlyArray<AutoReviewDenialItem>;
  queuedTray?: React.ReactNode;
  appshots?: DraftAppshot[];
  pendingAppshotIds?: string[];
  attachmentScopeKey?: string;
  onRemoveAppshot?: (id: string) => void;
  onAttachFiles: () => void;
  onAppshot?: () => void;
  onAddAttachedFiles?: (files: AttachedFileItem[]) => void;
  registerAppshotInput?: (input: HTMLTextAreaElement) => () => void;
  onRemoveAttachedFile: (id: string) => void;
  workspaceFiles: string[];
  workspaceFileHits: WorkspaceFileHit[];
  skills: SkillInfoItem[];
  recentThreads?: ReadonlyArray<{ id: string; title: string }>;
  onSelectRecentThread?: (id: string) => void;
  onOpenGoal?: () => void;
  onOpenGoalDialog?: () => void;
  onSlashAction?: (action: string, payload?: Record<string, unknown>) => void;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  voicePreferences?: VoicePreferences;
  onDictationRecorded?: (entry: {
    engine: VoiceDictationEngine;
    language: string;
    text: string;
    durationMs: number;
  }) => void;
  /** Official 26.1209 Persistent mode active turn status (Working / Sleeping). */
  persistentTurnStatus?: {
    isSleeping: boolean;
    startedAtMs: number | null;
    durationMs?: number | null;
  } | null;
  /** Official 26.1209 `composer-spell-check` preference (default true). */
  spellCheck?: boolean;
  /** Model providers catalog & temporary/default provider switching. */
  modelProviders?: Array<{ id: string; name: string; baseUrl?: string | null; isBuiltin?: boolean; isEphemeral?: boolean }>;
  activeModelProviderId?: string;
  defaultModelProviderId?: string;
  isTemporaryModelProvider?: boolean;
  providerReadOnlyReason?: string | null;
  onSelectTemporaryModelProvider?: (providerId: string | null) => void;
  onSetDefaultModelProvider?: (providerId: string) => void | Promise<void>;
  onCreateTemporaryModelProvider?: () => void;
  onEditTemporaryModelProvider?: (providerId: string) => void;
  onDeleteTemporaryModelProvider?: (providerId: string) => void;
  onOpenModelProviderSettings?: () => void;
}

function formatPersistentClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

const PERMISSION_OPTIONS: Array<{
  id: "ask" | "auto" | "full";
  shortLabel: string;
  title: string;
  desc: string;
}> = [
  {
    id: "ask",
    shortLabel: "请求批准",
    title: "请求批准",
    desc: "编辑外部文件和使用互联网时始终询问",
  },
  {
    id: "auto",
    shortLabel: "帮我批准",
    title: "帮我批准",
    desc: "仅对检测到的风险操作请求批准",
  },
  {
    id: "full",
    shortLabel: "完全访问",
    title: "完全访问权限",
    desc: "可不受限制地访问互联网和你电脑上的任何文件",
  },
];

export const ComposerBox: React.FC<ComposerBoxProps> = ({
  chatgptMode = false,
  dictationSessionKey,
  composerEnterBehavior,
  keyBindings = [],
  submissionDisabled = false,
  variant,
  placement = "main",
  showUtilityBar,
  sideChatPersistent,
  promptInput,
  onPromptInputChange,
  followUpMode = "steer",
  contextUsageIndicator,
  hookReviewIndicator,
  onSendMessage,
  onQueueMessage,
  onInterruptTurn,
  isStreaming,
  workspaces,
  activeWorkspace,
  onSelectWorkspace,
  onClearWorkspace,
  onPickNewFolder,
  remoteHosts = [],
  activeRemoteHostId = null,
  onSelectRemoteHost,
  gitStatus,
  gitBranches,
  onSwitchBranch,
  onCreateBranch,
  useWorktree,
  onSetUseWorktree,
  homeCloud,
  onCreateCloudEnvironment,
  onManageCloudEnvironments,
  permissionMode,
  effectivePermissionMode,
  onSelectPermissionMode,
  onOpenPermissionDocs,
  models,
  modelsLoading,
  modelsError,
  onRefreshModels,
  selectedModelId,
  defaultModelSelected,
  onSelectModel,
  reasoningEffort,
  onSelectReasoningEffort,
  fastMode,
  onToggleFastMode,
  serviceTier,
  serviceTierAccess,
  modelEligibilityContext,
  selectionPending,
  selectionError,
  selectionDisabledReason,
  modelReadOnlyReason,
  workModelPicker,
  modelDisplayLabel,
  recentModelConfigurations,
  onSelectServiceTier,
  onSelectConfiguration,
  onResetModelToDefault,
  planMode,
  onTogglePlanMode,
  attachedFiles,
  pastedTexts,
  onAddPastedText,
  onRemovePastedText,
  trackedMentions,
  onMentionSelected,
  plainTextMode = false,
  commentAttachments = [],
  onRemoveCommentAttachment,
  onClearCommentAttachments,
  onJumpToCommentFile,
  selectedTextAttachments = [],
  onRemoveSelectedTextAttachment,
  onUpdateSelectedTextAttachmentComment,
  onClearSelectedTextAttachments,
  queuedCount = 0,
  onEditLastQueued,
  hasActiveApproval = false,
  hasActiveThread,
  isWorktreeThread = false,
  contextUsagePercent = null,
  guardianDenialCount,
  shareAvailable = false,
  mcpServers,
  mcpLoading = false,
  mcpError = null,
  onOpenMcpSubmenu,
  skillsLoading = false,
  plugins,
  apps,
  liveAgents,
  customAgents,
  customPrompts,
  autoReviewDenials,
  queuedTray,
  appshots = [],
  pendingAppshotIds = [],
  attachmentScopeKey = dictationSessionKey,
  onRemoveAppshot,
  onAttachFiles,
  onAppshot,
  onAddAttachedFiles,
  registerAppshotInput,
  onRemoveAttachedFile,
  workspaceFiles,
  workspaceFileHits,
  skills,
  onOpenGoal,
  onOpenGoalDialog,
  onSlashAction,
  textareaRef,
  voicePreferences,
  onDictationRecorded,
  persistentTurnStatus = null,
  spellCheck = true,
  modelProviders,
  activeModelProviderId,
  defaultModelProviderId,
  isTemporaryModelProvider,
  providerReadOnlyReason,
  onSelectTemporaryModelProvider,
  onSetDefaultModelProvider,
  onCreateTemporaryModelProvider,
  onEditTemporaryModelProvider,
  onDeleteTemporaryModelProvider,
  onOpenModelProviderSettings,
}) => {
  const [persistentNowMs, setPersistentNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!persistentTurnStatus) return;
    setPersistentNowMs(Date.now());
    const id = window.setInterval(() => setPersistentNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [persistentTurnStatus?.isSleeping, persistentTurnStatus?.startedAtMs, persistentTurnStatus?.durationMs]);
  const internalTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const actualTextareaRef = textareaRef || internalTextareaRef;
  const hasAppshotAttachmentHandler = typeof onAddAttachedFiles === "function";
  // Publish only the mounted handler lease. Its owner observes live DOM
  // connected/inert/readonly/disabled state; send/model readiness is separate.
  useLayoutEffect(() => {
    const input = actualTextareaRef.current;
    if (!input || !hasAppshotAttachmentHandler || !registerAppshotInput) return;
    return registerAppshotInput(input);
  }, [actualTextareaRef, attachmentScopeKey, hasAppshotAttachmentHandler, registerAppshotInput]);
  const composingRef = useRef(false);
  const commandPendingRef = useRef({ key: dictationSessionKey, pending: false });
  if (commandPendingRef.current.key !== dictationSessionKey) {
    commandPendingRef.current = { key: dictationSessionKey, pending: false };
    composingRef.current = false;
  }

  useLayoutEffect(() => {
    const input = actualTextareaRef.current;
    if (!input) return;
    const resize = () => {
      input.style.height = "auto";
      input.style.height = `${input.scrollHeight}px`;
    };
    resize();
    let width = input.getBoundingClientRect().width;
    const observer = new ResizeObserver(() => {
      const nextWidth = input.getBoundingClientRect().width;
      if (width === nextWidth) return;
      width = nextWidth;
      resize();
    });
    observer.observe(input);
    return () => observer.disconnect();
  }, [promptInput, variant, actualTextareaRef]);

  const [openMenu, setOpenMenu] = useState<
    "project" | "env" | "cloud" | "branch" | "permission" | "model" | "model-recent" | null
  >(null);
  const [homePopoverOpenBelow, setHomePopoverOpenBelow] = useState(false);
  const openMenuRef = useRef(openMenu);
  openMenuRef.current = openMenu;
  const workModelPickerRef = useRef(workModelPicker);
  workModelPickerRef.current = workModelPicker;
  const [newBranchInput, setNewBranchInput] = useState("");
  const [envQuery, setEnvQuery] = useState("");
  const [projectQuery, setProjectQuery] = useState("");
  const [cloudQuery, setCloudQuery] = useState("");
  const [localPastedTextsState, setLocalPastedTextsState] = useState<{
    scope: string;
    items: ComposerPastedTextChip[];
  }>({ scope: attachmentScopeKey, items: [] });
  if (localPastedTextsState.scope !== attachmentScopeKey) {
    setLocalPastedTextsState({ scope: attachmentScopeKey, items: [] });
  }
  const effectivePastedTexts = pastedTexts ?? localPastedTextsState.items;
  const handleAddPastedChip = (chip: ComposerPastedTextChip) => {
    if (onAddPastedText) {
      onAddPastedText(chip);
    } else {
      setLocalPastedTextsState((prev) => ({
        scope: attachmentScopeKey,
        items: [...prev.items, chip],
      }));
    }
  };
  const handleRemovePastedChip = (id: string) => {
    if (onRemovePastedText) {
      onRemovePastedText(id);
    } else {
      setLocalPastedTextsState((prev) => ({
        scope: attachmentScopeKey,
        items: prev.items.filter((item) => item.id !== id),
      }));
    }
  };
  const cloudActive = variant === "home" && homeCloud?.active === true;
  const cloudActiveRef = useRef(cloudActive);
  cloudActiveRef.current = cloudActive;
  const [attachmentOrderState, setAttachmentOrderState] = useState<{ scope: string; items: ComposerAttachmentOrderItem[] }>({ scope: attachmentScopeKey, items: [] });
  const attachmentOrder = cloudActive ? attachmentOrderState.items : reconcileComposerAttachmentOrder(
    attachmentOrderState.scope === attachmentScopeKey ? attachmentOrderState.items : [],
    attachedFiles.map(file => file.id), appshots.map(item => item.id), pendingAppshotIds);
  if (attachmentOrderState.scope !== attachmentScopeKey || attachmentOrder !== attachmentOrderState.items) {
    setAttachmentOrderState({ scope: attachmentScopeKey, items: cloudActive ? [] : attachmentOrder });
  }
  const attachmentScroll = useRef<HTMLDivElement>(null);
  const pendingScroll = useRef({ scope: attachmentScopeKey, ids: [] as string[] });
  useLayoutEffect(() => {
    if (!cloudActive && pendingAppshotIds.some(id => pendingScroll.current.scope !== attachmentScopeKey || !pendingScroll.current.ids.includes(id))) {
      if (attachmentScroll.current) attachmentScroll.current.scrollLeft = 0;
    }
    pendingScroll.current = { scope: attachmentScopeKey, ids: pendingAppshotIds };
  }, [attachmentScopeKey, cloudActive, pendingAppshotIds]);

  const [isDictating, setIsDictating] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [dictationError, setDictationError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isShiftDrag, setIsShiftDrag] = useState(false);
  const isShiftDragRef = useRef(false);
  isShiftDragRef.current = isShiftDrag;
  const [dropError, setDropError] = useState<string | null>(null);
  const [sessionMentionsState, setSessionMentionsState] = useState<{
    scope: string;
    items: MentionDescriptor[];
  }>({ scope: attachmentScopeKey, items: [] });
  if (sessionMentionsState.scope !== attachmentScopeKey) {
    setSessionMentionsState({ scope: attachmentScopeKey, items: [] });
  }
  const richMirrorRef = useRef<HTMLDivElement | null>(null);
  const onAddAttachedFilesRef = useRef(onAddAttachedFiles);
  onAddAttachedFilesRef.current = onAddAttachedFiles;
  const promptInputRef = useRef(promptInput);
  promptInputRef.current = promptInput;
  const activeWorkspaceRef = useRef(activeWorkspace);
  activeWorkspaceRef.current = activeWorkspace;
  const onPromptInputChangeRef = useRef(onPromptInputChange);
  onPromptInputChangeRef.current = onPromptInputChange;
  const onMentionSelectedRef = useRef(onMentionSelected);
  onMentionSelectedRef.current = onMentionSelected;

  const rememberSessionMention = (desc: MentionDescriptor) => {
    setSessionMentionsState((prev) => {
      const list = prev.scope === attachmentScopeKey ? prev.items : [];
      if (list.some((m) => m.token === desc.token && m.kind === desc.kind)) return prev;
      return { scope: attachmentScopeKey, items: [...list, desc] };
    });
  };
  const recognitionRef = useRef<any>(null);
  const nativeDictationRef = useRef<{ token: number; key: string; prefix: string } | null>(null);
  const nativeDictationSeqRef = useRef(0);
  const activeVoicePrefs = voicePreferences ?? DEFAULT_VOICE_PREFERENCES ?? {
    microphoneId: "system-default",
    language: "auto",
    dictationEngine: "web-speech" as const,
    whisperCliPath: "",
    whisperModelPath: "",
    playSounds: true,
    recentRecordings: [],
  };
  const activeVoicePrefsRef = useRef(activeVoicePrefs);
  activeVoicePrefsRef.current = activeVoicePrefs;
  const onDictationRecordedRef = useRef(onDictationRecorded);
  onDictationRecordedRef.current = onDictationRecorded;
  const dictationContext = useRef({ key: dictationSessionKey, prompt: promptInput });
  dictationContext.current = { key: dictationSessionKey, prompt: promptInput };
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuTriggersRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const focusLastMenuItemRef = useRef(false);

  const closeComposerMenu = () => {
    setOpenMenu(null);
    if (openMenu) menuTriggersRef.current[openMenu]?.focus({ preventScroll: true });
  };

  const handleComposerTriggerKeys = (event: React.KeyboardEvent<HTMLButtonElement>, menu: NonNullable<typeof openMenu>) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    event.stopPropagation();
    focusLastMenuItemRef.current = event.key === "ArrowUp";
    setOpenMenu(menu);
    if (openMenu === menu) {
      const controls = menuRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)");
      controls?.[focusLastMenuItemRef.current ? controls.length - 1 : 0]?.focus({ preventScroll: true });
    }
  };

  const handleComposerMenuKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeComposerMenu();
      return;
    }
    if (event.key === "Tab") {
      closeComposerMenu();
      return;
    }
    if ((event.target as HTMLElement).matches("input") && !["ArrowDown", "ArrowUp"].includes(event.key)) return;
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)"));
    if (!controls.length) return;
    event.preventDefault();
    const current = controls.indexOf(document.activeElement as HTMLElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? controls.length - 1
      : event.key === "ArrowDown" ? (current + 1) % controls.length
      : current < 0 ? controls.length - 1 : (current - 1 + controls.length) % controls.length;
    controls[next].focus({ preventScroll: true });
    controls[next].scrollIntoView({ block: "nearest" });
  };

  useEffect(() => {
    if (openMenu !== "env") setEnvQuery("");
    if (openMenu !== "project") setProjectQuery("");
    if (openMenu !== "cloud") setCloudQuery("");
    if (openMenu !== "branch") setNewBranchInput("");
    if (openMenu === "cloud") void homeCloud?.load();
    if (!openMenu || openMenu === "model" || openMenu === "model-recent") return;
    const updateBounds = () => {
      const menu = menuRef.current;
      const trigger = menuTriggersRef.current[openMenu];
      if (!menu || !trigger) return;
      const triggerRect = trigger.getBoundingClientRect();
      const canOpenBelow =
        variant === "home" &&
        (openMenu === "env" || openMenu === "project" || openMenu === "cloud") &&
        typeof window !== "undefined" &&
        window.innerHeight - triggerRect.bottom >= 180;
      setHomePopoverOpenBelow(canOpenBelow);
      if (canOpenBelow) {
        menu.style.maxHeight = `${Math.max(120, window.innerHeight - triggerRect.bottom - 16)}px`;
      } else {
        menu.style.maxHeight = `${Math.max(120, triggerRect.top - 16)}px`;
      }
      menu.style.left = "";
      const rect = menu.getBoundingClientRect();
      const shift = Math.max(8 - rect.left, Math.min(0, window.innerWidth - 8 - rect.right));
      if (shift) menu.style.left = `${shift}px`;
    };
    updateBounds();
    window.addEventListener("resize", updateBounds);
    const frame = requestAnimationFrame(() => {
      const controls = menuRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)");
      controls?.[focusLastMenuItemRef.current ? controls.length - 1 : 0]?.focus({ preventScroll: true });
      focusLastMenuItemRef.current = false;
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", updateBounds);
    };
  }, [openMenu]);

  const stopDictation = (updateState = true) => {
    nativeDictationSeqRef.current += 1;
    if (nativeDictationRef.current) {
      nativeDictationRef.current = null;
      if (isTauriRuntime()) {
        void tauriInvoke("voice_recording_stop_and_transcribe", {
          request: { engine: "web-speech", playSounds: false },
        }).catch(() => {});
      }
    }
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null; rec.onerror = null; rec.onend = null;
      try { rec.abort(); } catch { /* The browser may already have stopped. */ }
    }
    if (updateState) {
      setIsDictating(false);
      setIsTranscribing(false);
    }
  };

  useEffect(() => {
    setIsDictating(false); setIsTranscribing(false); setDictationError(null);
    return () => stopDictation(false);
  }, [dictationSessionKey]);

  const toggleNativeDictation = async () => {
    const prefs = activeVoicePrefsRef.current;
    if (!isTauriRuntime()) {
      setDictationError("原生语音录音仅在桌面客户端中可用，可在语音设置中切换为浏览器回退。");
      return;
    }
    if (nativeDictationRef.current) {
      const session = nativeDictationRef.current;
      nativeDictationRef.current = null;
      setIsDictating(false);
      setIsTranscribing(true);
      setDictationError(null);
      try {
        const res = await tauriInvoke<VoiceTranscriptionResult>("voice_recording_stop_and_transcribe", {
          request: {
            engine: prefs.dictationEngine,
            language: prefs.language,
            whisperCliPath: prefs.whisperCliPath || null,
            whisperModelPath: prefs.whisperModelPath || null,
            playSounds: prefs.playSounds,
          },
        });
        if (nativeDictationSeqRef.current !== session.token || dictationContext.current.key !== session.key) {
          return;
        }
        const transcript = (res?.text ?? "").trim();
        if (transcript) {
          void onDictationRecordedRef.current?.({
            engine: res.engine,
            language: res.language,
            text: transcript,
            durationMs: res.durationMs ?? 0,
          });
          if (dictationContext.current.prompt !== session.prefix) {
            setDictationError("输入框草稿已被手动修改，已跳过自动插入（转写已保存至最近录音）。");
          } else {
            const nextPrompt = `${session.prefix}${session.prefix ? " " : ""}${transcript}`;
            dictationContext.current.prompt = nextPrompt;
            onPromptInputChange(nextPrompt);
          }
        }
      } catch (err) {
        if (nativeDictationSeqRef.current === session.token && dictationContext.current.key === session.key) {
          setDictationError(`语音转写失败：${err instanceof Error ? err.message : String(err)}`);
        }
      } finally {
        if (nativeDictationSeqRef.current === session.token) {
          setIsTranscribing(false);
        }
      }
      return;
    }
    const token = ++nativeDictationSeqRef.current;
    const key = dictationContext.current.key;
    const prefix = dictationContext.current.prompt;
    setDictationError(null);
    try {
      await tauriInvoke("voice_recording_start", {
        request: {
          microphoneId: prefs.microphoneId,
          playSounds: prefs.playSounds,
        },
      });
      if (nativeDictationSeqRef.current !== token || dictationContext.current.key !== key) {
        void tauriInvoke("voice_recording_stop_and_transcribe", {
          request: { engine: "web-speech", playSounds: false },
        }).catch(() => {});
        return;
      }
      nativeDictationRef.current = { token, key, prefix };
      setIsDictating(true);
    } catch (err) {
      if (nativeDictationSeqRef.current === token && dictationContext.current.key === key) {
        setIsDictating(false);
        setDictationError(`无法启动原生录音：${err instanceof Error ? err.message : String(err)}`);
      }
    }
  };

  // Supports native whisper-local / openai-api recording and explicit Web Speech fallback.
  const toggleDictation = () => {
    const prefs = activeVoicePrefsRef.current;
    if (prefs.dictationEngine !== "web-speech") {
      if (!isTranscribing) {
        void toggleNativeDictation();
      }
      return;
    }
    if (recognitionRef.current) { stopDictation(); return; }
    const SpeechRec =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

    if (!SpeechRec) {
      setDictationError("当前环境不支持浏览器 Web Speech 听写。");
      return;
    }
    setDictationError(null);
    try {
      const rec = new SpeechRec();
      recognitionRef.current = rec;
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = prefs.language && prefs.language !== "auto" ? prefs.language : navigator.language;
      const key = dictationContext.current.key;
      const prefix = dictationContext.current.prompt;
      const startedAt = Date.now();
      let expected = prefix;
      let latestTranscript = "";
      rec.onresult = (event: any) => {
        if (recognitionRef.current !== rec || dictationContext.current.key !== key) return;
        if (dictationContext.current.prompt !== expected) { stopDictation(); return; }
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        latestTranscript = transcript.trim();
        expected = `${prefix}${prefix && transcript ? " " : ""}${transcript}`;
        dictationContext.current.prompt = expected;
        onPromptInputChange(expected);
      };
      rec.onerror = (e: any) => {
        if (recognitionRef.current !== rec || dictationContext.current.key !== key) return;
        setDictationError(`浏览器听写失败：${e.error || "未知错误"}`);
        stopDictation();
      };
      rec.onend = () => {
        if (recognitionRef.current === rec && dictationContext.current.key === key) {
          if (latestTranscript) {
            void onDictationRecordedRef.current?.({
              engine: "web-speech",
              language: prefs.language || "auto",
              text: latestTranscript,
              durationMs: Math.max(0, Date.now() - startedAt),
            });
          }
          stopDictation();
        }
      };
      rec.start();
      if (recognitionRef.current === rec) setIsDictating(true);
    } catch (err) {
      stopDictation();
      setDictationError(`无法启动浏览器听写：${String(err)}`);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    setIsShiftDrag(Boolean(e.shiftKey));
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
    setIsShiftDrag(false);
  };

  useEffect(() => {
    if (!isDragging) return;
    const onShiftKey = (event: KeyboardEvent) => {
      if (event.key === "Shift") {
        setIsShiftDrag(event.type === "keydown");
      }
    };
    window.addEventListener("keydown", onShiftKey);
    window.addEventListener("keyup", onShiftKey);
    return () => {
      window.removeEventListener("keydown", onShiftKey);
      window.removeEventListener("keyup", onShiftKey);
    };
  }, [isDragging]);

  const toWorkspaceMentionToken = (rawPath: string): { token: string; label: string; absPath: string } => {
    const cleaned = rawPath.trim();
    const norm = cleaned.replace(/\\/g, "/");
    const wsRoot = activeWorkspaceRef.current?.path?.replace(/\\/g, "/").replace(/\/+$/, "");
    let display = norm;
    if (wsRoot && norm.toLowerCase().startsWith(`${wsRoot.toLowerCase()}/`)) {
      display = norm.slice(wsRoot.length + 1);
    } else if (/^(?:[a-z]:\/|\/)/i.test(norm)) {
      display = baseNameFsPath(norm) || norm;
    }
    const token = display.startsWith("@") ? display : `@${display}`;
    return { token, label: baseNameFsPath(cleaned) || display, absPath: cleaned };
  };

  const insertDroppedPathMentions = (paths: string[]) => {
    const valid = paths.map((p) => p.trim()).filter(Boolean);
    if (valid.length === 0) return;
    const insertedTokens: string[] = [];
    for (const filePath of valid) {
      const info = toWorkspaceMentionToken(filePath);
      insertedTokens.push(info.token);
      rememberSessionMention({
        kind: "file",
        token: info.token,
        label: info.label,
        path: info.absPath,
      });
      onMentionSelectedRef.current?.({
        kind: "file",
        token: info.token,
        name: info.label,
        path: info.absPath,
      });
    }
    const currentText = promptInputRef.current;
    const el = actualTextareaRef.current;
    const selStart = typeof el?.selectionStart === "number" ? el.selectionStart : currentText.length;
    const selEnd = typeof el?.selectionEnd === "number" ? el.selectionEnd : currentText.length;
    const before = currentText.slice(0, selStart);
    const after = currentText.slice(selEnd);
    const leadingSpace = before.length > 0 && !/\s$/.test(before) ? " " : "";
    const insertion = `${leadingSpace}${insertedTokens.join(" ")} `;
    const nextText = `${before}${insertion}${after}`;
    const nextCaret = before.length + insertion.length;
    onPromptInputChangeRef.current(nextText);
    requestAnimationFrame(() => {
      const input = actualTextareaRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange?.(nextCaret, nextCaret);
    });
  };

  const attachDroppedPathsWithFolderDetection = async (
    entries: Array<{ path: string; name?: string }>
  ) => {
    if (entries.length === 0) return;
    const items: AttachedFileItem[] = await Promise.all(
      entries.map(async ({ path: filePath, name }) => {
        const baseItem = createAttachedFileItem(filePath, name);
        if (typeof getMetadata === "function") {
          try {
            const meta = await getMetadata(filePath);
            if (meta?.isDirectory) {
              return { ...baseItem, kind: "directory" as unknown as AttachedFileItem["kind"] };
            }
          } catch {
            // Fall back to regular file item when metadata is unavailable.
          }
        }
        return baseItem;
      })
    );
    onAddAttachedFilesRef.current?.(items);
  };

  const isTextLikePastedFile = (file: File): boolean => {
    if (file.type && (file.type.startsWith("text/") || /json|xml|javascript|typescript|yaml|toml|markdown/i.test(file.type))) {
      return true;
    }
    return /\.(?:txt|md|markdown|json|jsonc|ya?ml|toml|ini|cfg|csv|tsv|log|ts|tsx|js|jsx|mjs|cjs|rs|py|go|java|kt|c|h|cpp|hpp|cs|css|scss|html?|xml|svg|sql|sh|bash|zsh|ps1|bat|cmd)$/i.test(
      file.name || ""
    );
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (cloudActive) return;
    const clipboard = e.clipboardData;
    if (!clipboard) return;
    const imageFiles: File[] = [];
    const nonImageFiles: File[] = [];
    if (clipboard.items && clipboard.items.length > 0) {
      for (let i = 0; i < clipboard.items.length; i++) {
        const item = clipboard.items[i];
        if (item.kind === "file") {
          const file = item.getAsFile?.();
          if (!file) continue;
          if (item.type.startsWith("image/") || file.type?.startsWith("image/")) {
            imageFiles.push(file);
          } else {
            nonImageFiles.push(file);
          }
        }
      }
    }
    if (imageFiles.length === 0 && nonImageFiles.length === 0 && clipboard.files && clipboard.files.length > 0) {
      for (let i = 0; i < clipboard.files.length; i++) {
        const file = clipboard.files[i];
        if (file.type?.startsWith("image/")) imageFiles.push(file);
        else nonImageFiles.push(file);
      }
    }

    if (imageFiles.length > 0 && onAddAttachedFiles) {
      e.preventDefault();
      const sessionKey = dictationSessionKey;
      const timestamp = Date.now();
      imageFiles.forEach((file, index) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (dictationContext.current.key !== sessionKey) return;
          const dataUrl = typeof reader.result === "string" ? reader.result : "";
          if (!dataUrl) return;
          const ext = file.type.split("/")[1]?.replace(/[^a-z0-9]/gi, "").toLowerCase() || "png";
          const name = file.name?.trim() || `pasted-image-${timestamp}${imageFiles.length > 1 ? `-${index + 1}` : ""}.${ext}`;
          onAddAttachedFilesRef.current?.([{
            id: `paste:${timestamp}:${index}:${name}`,
            path: dataUrl,
            imageDataUrl: dataUrl,
            name,
            kind: "image",
            attachmentType: "image",
          }]);
        };
        reader.onerror = () => {
          if (dictationContext.current.key === sessionKey) {
            setDropError("无法读取剪贴板中的图像，请重试或使用附件按钮添加。");
          }
        };
        reader.readAsDataURL(file);
      });
      return;
    }

    // Non-image file paste: attach local path directly, or read text-like file into PastedTextChip
    if (nonImageFiles.length > 0) {
      e.preventDefault();
      const sessionKey = dictationSessionKey;
      const pathEntries: Array<{ path: string; name?: string }> = [];
      let unreadableBinary = false;
      for (const file of nonImageFiles) {
        const filePath = (file as unknown as { path?: string }).path;
        if (typeof filePath === "string" && /^(?:[a-z]:[\\/]|[\\/])/i.test(filePath)) {
          pathEntries.push({ path: filePath, name: file.name });
        } else if (isTextLikePastedFile(file) && file.size <= 2 * 1024 * 1024 && typeof FileReader !== "undefined") {
          const reader = new FileReader();
          reader.onload = () => {
            if (dictationContext.current.key !== sessionKey) return;
            const content = typeof reader.result === "string" ? reader.result : "";
            if (content) {
              handleAddPastedChip(createPastedTextChip(content, { label: file.name || undefined }));
            }
          };
          reader.readAsText(file);
        } else {
          unreadableBinary = true;
        }
      }
      if (pathEntries.length > 0 && onAddAttachedFiles) {
        void attachDroppedPathsWithFolderDetection(pathEntries);
      }
      if (unreadableBinary && pathEntries.length === 0) {
        setDropError("无法读取剪贴板中的文件路径，请使用附件按钮添加。");
      }
      return;
    }

    const plainText = clipboard.getData?.("text/plain") ?? "";
    const htmlText = clipboard.getData?.("text/html") ?? "";
    const el = e.currentTarget ?? actualTextareaRef.current;
    const selStart = typeof el?.selectionStart === "number" ? el.selectionStart : promptInput.length;
    const selEnd = typeof el?.selectionEnd === "number" ? el.selectionEnd : promptInput.length;

    // 1. URL paste over selected text -> [selected](url)
    if (!plainTextMode && plainText) {
      const urlWrap = transformUrlPasteOverSelection(promptInput, selStart, selEnd, plainText);
      if (urlWrap.handled) {
        e.preventDefault();
        onPromptInputChange(urlWrap.nextText);
        requestAnimationFrame(() => {
          const input = actualTextareaRef.current;
          if (!input) return;
          input.setSelectionRange?.(urlWrap.nextCaret, urlWrap.nextCaret);
        });
        return;
      }
    }

    // 2. Lightweight HTML -> Markdown paste conversion (before 5000-char chip threshold)
    let convertedHtml: string | null = null;
    if (
      !plainTextMode &&
      htmlText &&
      /<(?:ul|ol|li|a\s+href|strong|b\b|em\b|i\b|code|pre|h[1-6]|blockquote)\b/i.test(htmlText)
    ) {
      const md = convertHtmlToMarkdownLite(htmlText);
      if (md && md !== plainText.trim()) {
        convertedHtml = md;
      }
    }

    const effectiveText = convertedHtml ?? plainText;
    if (effectiveText && shouldConvertPasteToChip(effectiveText)) {
      e.preventDefault();
      handleAddPastedChip(createPastedTextChip(effectiveText));
      return;
    }

    if (convertedHtml) {
      e.preventDefault();
      const nextText = promptInput.slice(0, selStart) + convertedHtml + promptInput.slice(selEnd);
      const nextCaret = selStart + convertedHtml.length;
      onPromptInputChange(nextText);
      requestAnimationFrame(() => {
        const input = actualTextareaRef.current;
        if (!input) return;
        input.setSelectionRange?.(nextCaret, nextCaret);
      });
    }
  };

  const parseWorkspaceDroppedPaths = (raw: string): string[] => {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
        }
      } catch {
        // Fall through to newline split.
      }
    }
    return trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const shiftHeld = typeof e.shiftKey === "boolean" ? e.shiftKey : isShiftDragRef.current;
    setIsDragging(false);
    setIsShiftDrag(false);

    // Custom intra-app drag from Workspace File Explorer works in BOTH Tauri and web preview!
    const customWorkspacePayload = e.dataTransfer?.getData?.("application/x-codex-workspace-path") ?? "";
    if (customWorkspacePayload) {
      const wsPaths = parseWorkspaceDroppedPaths(customWorkspacePayload);
      if (wsPaths.length > 0) {
        setDropError(null);
        if (shiftHeld) {
          insertDroppedPathMentions(wsPaths);
        } else {
          void attachDroppedPathsWithFolderDetection(wsPaths.map((path) => ({ path })));
        }
        return;
      }
    }

    if (isTauriRuntime()) return;

    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      const entries: Array<{ path: string; name?: string }> = [];
      let missingPath = false;
      for (let i = 0; i < e.dataTransfer.files.length; i++) {
        const file = e.dataTransfer.files[i];
        const filePath = (file as any).path;
        if (typeof filePath !== "string" || !/^(?:[a-z]:[\\/]|[\\/])/i.test(filePath)) {
          missingPath = true;
          continue;
        }
        entries.push({ path: filePath, name: file.name });
      }
      setDropError(missingPath ? "无法读取拖入文件的路径，请使用附件按钮添加。" : null);
      if (entries.length > 0) {
        if (shiftHeld) {
          insertDroppedPathMentions(entries.map((entry) => entry.path));
        } else if (onAddAttachedFiles) {
          void attachDroppedPathsWithFolderDetection(entries);
        }
      }
    }
  };

  // Unified Autocomplete (+, @, $, /) with inline submenu & search query support (B04)
  const [autocompleteMode, setAutocompleteMode] = useState<AutocompleteMode | null>(null);
  const [autocompleteQuery, setAutocompleteQuery] = useState("");
  const [autocompleteIndex, setAutocompleteIndex] = useState(0);
  const [activeSubmenu, setActiveSubmenu] = useState<ComposerAutocompleteSubmenuState | null>(null);
  const [submenuQuery, setSubmenuQuery] = useState("");
  const [persistedRecentModels, setPersistedRecentModels] = useState<RecentModelConfigItem[]>(
    () => loadPersistedRecentModels()
  );
  const submenuAnchorTextRef = useRef<string>("");
  const mentionRangeRef = useRef<{ start: number; end: number; prefix: "@" | "$" } | null>(null);
  const pendingSlashActionRef = useRef<{ action: string; sessionKey: string } | null>(null);

  const closeAutocomplete = () => {
    setAutocompleteMode(null);
    setActiveSubmenu(null);
    setSubmenuQuery("");
    submenuAnchorTextRef.current = "";
    mentionRangeRef.current = null;
  };

  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const pending = pendingSlashActionRef.current;
    if (!pending) return;
    if (pending.sessionKey !== dictationSessionKey) {
      pendingSlashActionRef.current = null;
      return;
    }
    if (promptInput === "") {
      pendingSlashActionRef.current = null;
      onSlashAction?.(pending.action);
    }
  }, [promptInput, dictationSessionKey, onSlashAction]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void import("@tauri-apps/api/webview").then(async ({ getCurrentWebview }) => {
      const off = await getCurrentWebview().onDragDropEvent(({ payload }) => {
        if (disposed) return;
        if ((typeof cloudActiveRef !== "undefined" && cloudActiveRef.current) ||
            (typeof document !== "undefined" && document.querySelector?.("dialog[open]"))) {
          setIsDragging(false);
          return;
        }
        if (payload.type === "leave") {
          setIsDragging(false);
          setIsShiftDrag(false);
          return;
        }
        const rect = boxRef.current?.getBoundingClientRect();
        if (!rect) return;
        const x = payload.position.x / window.devicePixelRatio;
        const y = payload.position.y / window.devicePixelRatio;
        const inside = x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
        setIsDragging(payload.type !== "drop" && inside);
        if (payload.type === "drop") {
          const shiftHeld = isShiftDragRef.current;
          setIsShiftDrag(false);
          if (inside && payload.paths.length > 0) {
            setDropError(null);
            if (shiftHeld) {
              insertDroppedPathMentions(payload.paths);
            } else {
              void attachDroppedPathsWithFolderDetection(payload.paths.map((path) => ({ path })));
            }
          }
        }
      });
      if (disposed) off();
      else unlisten = off;
    }).catch(error => console.warn("Composer native drag/drop listener failed:", error));
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      const current = openMenuRef.current;
      if (!current) return;
      const target = e.target as Node | null;
      const targetEl = target && "closest" in target ? (target as Element) : target?.parentElement ?? null;
      if (current === "model" || current === "model-recent") {
        if (targetEl?.closest(".work-model-picker-menu, .work-model-picker-older, .work-model-picker, .model-selector")) {
          return;
        }
        if (!workModelPickerRef.current) setOpenMenu(null);
        return;
      }
      if (target && (menuRef.current?.contains(target) || menuTriggersRef.current[current]?.contains(target))) {
        return;
      }
      setOpenMenu(null);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const resolvedPermissionMode = effectivePermissionMode ?? permissionMode;
  const activePermission =
    PERMISSION_OPTIONS.find((p) => p.id === resolvedPermissionMode) || { shortLabel: "自定义", title: "自定义 (config.toml)", desc: "使用 config.toml 中定义的权限" };
  const normalizedEnvQuery = envQuery.trim().toLowerCase();
  const showLocalEnvOption = !normalizedEnvQuery || "此计算机 本地 this computer local".includes(normalizedEnvQuery);
  const showWorktreeEnvOption = !normalizedEnvQuery || "新建本地工作树 worktree".includes(normalizedEnvQuery);
  const showCloudEnvOption = variant === "home" && homeCloud?.available && (!normalizedEnvQuery || "云端 cloud".includes(normalizedEnvQuery));
  const showRemoteEnvOption = !normalizedEnvQuery || "远程 remote ssh".includes(normalizedEnvQuery);
  const connectedRemoteHosts = remoteHosts.filter((host) => host.connected !== false);

  const activeModelForMenu = React.useMemo(
    () => findModel(models, selectedModelId) || (!selectedModelId ? getDefaultModel(models, modelEligibilityContext) : undefined),
    [models, selectedModelId, modelEligibilityContext],
  );
  const supportedEffortsForMenu = React.useMemo(
    () => getSupportedEfforts(activeModelForMenu, modelEligibilityContext),
    [activeModelForMenu, modelEligibilityContext],
  );

  const effectiveRecentModels = React.useMemo<RecentModelConfigItem[]>(() => {
    if (recentModelConfigurations && recentModelConfigurations.length > 0) {
      return recentModelConfigurations.slice(0, 3).map((cfg) => ({
        model: cfg.model,
        reasoningEffort: cfg.reasoningEffort ?? null,
        serviceTier: cfg.serviceTier ?? null,
      }));
    }
    return persistedRecentModels;
  }, [recentModelConfigurations, persistedRecentModels]);

  const hasAttachmentsForSlash =
    attachedFiles.length > 0 ||
    appshots.length > 0 ||
    effectivePastedTexts.length > 0 ||
    commentAttachments.length > 0 ||
    selectedTextAttachments.length > 0;

  const fastTierForSlash = React.useMemo(
    () => getFastServiceTier(activeModelForMenu),
    [activeModelForMenu]
  );
  const fastTierResolutionForSlash = React.useMemo(
    () =>
      fastTierForSlash
        ? resolveServiceTier(activeModelForMenu, fastTierForSlash.id, serviceTierAccess)
        : null,
    [activeModelForMenu, fastTierForSlash, serviceTierAccess]
  );

  // B01 + B02: Strictly typed SlashCommandContext + AutocompleteContext (zero field mismatches)
  const slashCommandContext = React.useMemo<SlashCommandContext>(() => {
    const isGitRepo = Boolean(gitStatus?.isGitRepo);
    const repoName = gitStatus?.root
      ? baseNameFsPath(gitStatus.root) || activeWorkspace?.label || null
      : activeWorkspace?.label ?? null;
    const resolvedServiceTierId = fastTierForSlash?.id ?? serviceTier ?? null;
    const resolvedServiceTierLabel =
      resolvedServiceTierId === "ultrafast"
        ? "极速"
        : fastTierForSlash?.name || "快速";
    const resolvedServiceTierAvailable = activeModelForMenu
      ? Boolean(fastTierForSlash)
      : true;
    const resolvedServiceTierDisabledReason =
      fastTierForSlash &&
      fastTierResolutionForSlash &&
      !fastTierResolutionForSlash.available &&
      !fastMode
        ? fastTierResolutionForSlash.reason ?? "当前账号或模型不支持此速度档"
        : null;

    const persistentModels = models
      .filter((m) =>
        Array.isArray(m.supportedReasoningEfforts) &&
        m.supportedReasoningEfforts.some(
          (entry) => (typeof entry === "string" ? entry : entry.reasoningEffort) === "persistent"
        )
      )
      .map((m) => ({ id: m.model || m.id, displayName: m.displayName || m.model || m.id }));

    return {
      variant,
      hasActiveThread: hasActiveThread ?? variant === "thread",
      hasProject: Boolean(activeWorkspace),
      hasGitRepo: isGitRepo,
      isGitRepo,
      repoName,
      isWorktreeThread: Boolean(isWorktreeThread),
      useWorktree,
      isStreaming,
      isSideChat: placement === "side",
      cloudActive,
      chatgptMode,
      planMode,
      fastMode,
      serviceTierId: resolvedServiceTierId,
      serviceTierLabel: resolvedServiceTierLabel,
      serviceTierAvailable: resolvedServiceTierAvailable,
      serviceTierDisabledReason: resolvedServiceTierDisabledReason,
      modelsAvailable: models.length > 0 || !modelsError,
      reasoningEffort,
      supportedReasoningEfforts: supportedEffortsForMenu,
      enabledReasoningEfforts: modelEligibilityContext?.enabledReasoningEfforts,
      persistentModels,
      permissionMode: resolvedPermissionMode,
      autoReviewDenials,
      guardianDenialCount: guardianDenialCount ?? autoReviewDenials?.length ?? 0,
      contextUsagePercent,
      composerEmpty: isComposerEmptyForSlash(promptInput, hasAttachmentsForSlash),
      composerText: promptInput,
      hasAttachments: hasAttachmentsForSlash,
      shareAvailable,
      customPrompts,
    };
  }, [
    variant,
    hasActiveThread,
    activeWorkspace,
    gitStatus?.isGitRepo,
    gitStatus?.root,
    isWorktreeThread,
    useWorktree,
    isStreaming,
    placement,
    cloudActive,
    chatgptMode,
    planMode,
    fastMode,
    fastTierForSlash,
    fastTierResolutionForSlash,
    serviceTier,
    activeModelForMenu,
    models.length,
    modelsError,
    reasoningEffort,
    supportedEffortsForMenu,
    resolvedPermissionMode,
    autoReviewDenials,
    guardianDenialCount,
    contextUsagePercent,
    promptInput,
    hasAttachmentsForSlash,
    shareAvailable,
    customPrompts,
  ]);

  const autocompleteContext = React.useMemo<AutocompleteContext>(() => ({
    ...slashCommandContext,
    appshotAvailable: onAppshot ? true : undefined,
    remoteHostConnected: connectedRemoteHosts.length > 0,
    activeWorkspacePath: activeWorkspace?.path ?? null,
    workspaces,
    models,
    recentModels: effectiveRecentModels,
    selectedModelId,
    defaultModelSelected,
    gitBranches,
    currentBranch: gitStatus?.branch ?? null,
    defaultBranch: gitStatus?.defaultBranch ?? null,
    mcpServers,
    mcpLoading,
    mcpError,
    skillsLoading,
    plugins,
    apps,
    liveAgents,
    customAgents,
  }), [
    slashCommandContext,
    onAppshot,
    connectedRemoteHosts.length,
    activeWorkspace?.path,
    workspaces,
    models,
    effectiveRecentModels,
    selectedModelId,
    defaultModelSelected,
    gitBranches,
    gitStatus?.branch,
    gitStatus?.defaultBranch,
    mcpServers,
    mcpLoading,
    mcpError,
    skillsLoading,
    plugins,
    apps,
    liveAgents,
    customAgents,
  ]);

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    onPromptInputChange(val);
    if (cloudActive) return;

    // B04: Keep activeSubmenu open while typing and derive submenuQuery live
    // instead of ejecting the user out of the submenu!
    if (activeSubmenu) {
      const trimmed = val.trimStart();
      const stillInSlash = autocompleteMode === "slash" && trimmed.startsWith("/");
      const stillInMention =
        (autocompleteMode === "mention" || autocompleteMode === "plus") &&
        (trimmed.length === 0 || trimmed.includes("@") || autocompleteMode === "plus");
      if (!stillInSlash && !stillInMention) {
        closeAutocomplete();
        return;
      }
      const anchor = submenuAnchorTextRef.current;
      let nextSubQuery = "";
      if (anchor && val.startsWith(anchor)) {
        nextSubQuery = val.slice(anchor.length).trimStart();
      } else if (stillInSlash) {
        const spaceIdx = trimmed.search(/\s/);
        nextSubQuery = spaceIdx >= 0 ? trimmed.slice(spaceIdx + 1).trimStart() : "";
      } else {
        nextSubQuery = val.trimStart();
      }
      setSubmenuQuery(nextSubQuery);
      setAutocompleteIndex(0);
      return;
    }

    const cursor = typeof e.target.selectionStart === "number" ? e.target.selectionStart : val.length;
    const match = detectComposerTrigger(val, cursor);
    if (match) {
      setOpenMenu(null);
      setActiveSubmenu(null);
      setSubmenuQuery("");
      mentionRangeRef.current =
        match.mode === "mention"
          ? { start: match.start, end: match.end, prefix: "@" }
          : match.mode === "skill"
            ? { start: match.start, end: match.end, prefix: "$" }
            : null;
      setAutocompleteMode(match.mode);
      setAutocompleteQuery(match.query);
      setAutocompleteIndex(0);
    } else {
      closeAutocomplete();
    }
  };

  const handleEnterAutocompleteSubmenu = (item: AutocompleteItem) => {
    if (!item.submenuId) return;
    if (item.submenuId === "mcp") {
      onOpenMcpSubmenu?.();
    }
    submenuAnchorTextRef.current = promptInput;
    setSubmenuQuery("");
    setActiveSubmenu({
      id: item.submenuId,
      title: item.title,
      subtitle: item.subtitle,
    });
    setAutocompleteIndex(0);
  };

  const handleSwitchSlashToSkill = () => {
    setOpenMenu(null);
    setActiveSubmenu(null);
    setSubmenuQuery("");
    submenuAnchorTextRef.current = "";
    onPromptInputChange("$");
    mentionRangeRef.current = { start: 0, end: 1, prefix: "$" };
    setAutocompleteMode("skill");
    setAutocompleteQuery("");
    setAutocompleteIndex(0);
    requestAnimationFrame(() => {
      const input = actualTextareaRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange?.(1, 1);
    });
  };

  const handleAutocompleteSelect = (item: AutocompleteItem) => {
    if (item.disabled) return;
    if (item.hasSubmenu && item.submenuId) {
      handleEnterAutocompleteSubmenu(item);
      return;
    }

    // Unified context & submenu built-in actions handled directly by ComposerBox
    if (item.action === "attach_files") {
      closeAutocomplete();
      onAttachFiles();
      return;
    }
    if (item.action === "attach_appshot") {
      closeAutocomplete();
      onAppshot?.();
      return;
    }
    if (item.action === "toggle_plan") {
      if (autocompleteMode === "slash") onPromptInputChange("");
      closeAutocomplete();
      onTogglePlanMode();
      return;
    }
    if (item.action === "enable_persistent_mode") {
      if (autocompleteMode === "slash") onPromptInputChange("");
      closeAutocomplete();
      if (planMode) onTogglePlanMode();
      if (onSelectConfiguration) {
        onSelectConfiguration({
          model: activeModelForMenu?.model || activeModelForMenu?.id || selectedModelId,
          reasoningEffort: "persistent",
          serviceTier: serviceTier ?? null,
        });
      } else {
        onSelectReasoningEffort("persistent");
      }
      return;
    }
    if (item.action === "open_goal_dialog") {
      if (autocompleteMode === "slash") onPromptInputChange("");
      closeAutocomplete();
      // B09: Official `993845#dM` exits plan mode before opening goal editor
      if (planMode) {
        onTogglePlanMode();
      }
      (onOpenGoalDialog ?? onOpenGoal)?.();
      return;
    }
    if (item.action === "open_project_picker") {
      if (autocompleteMode === "slash") onPromptInputChange("");
      closeAutocomplete();
      if (workspaces.length === 0) onPickNewFolder();
      else setOpenMenu("project");
      return;
    }
    if (item.action === "select_project") {
      const workspacePath = typeof item.payload?.workspacePath === "string" ? item.payload.workspacePath : null;
      if (autocompleteMode === "slash") onPromptInputChange("");
      closeAutocomplete();
      if (workspacePath) onSelectWorkspace(workspacePath);
      else onClearWorkspace?.();
      return;
    }
    if (item.action === "select_model") {
      const modelId = typeof item.payload?.modelId === "string" ? item.payload.modelId : "";
      const useDefaultModel = Boolean(item.payload?.useDefaultModel);
      const nextEffort =
        typeof item.payload?.reasoningEffort === "string"
          ? item.payload.reasoningEffort
          : reasoningEffort || null;
      const nextTier =
        item.payload && "serviceTier" in item.payload
          ? (typeof item.payload.serviceTier === "string" ? item.payload.serviceTier : null)
          : serviceTier ?? null;
      if (autocompleteMode === "slash") onPromptInputChange("");
      closeAutocomplete();
      if (modelId) {
        setPersistedRecentModels(
          savePersistedRecentModel({
            model: modelId,
            reasoningEffort: nextEffort,
            serviceTier: nextTier,
          })
        );
        if (onSelectConfiguration) {
          onSelectConfiguration(
            { model: modelId, reasoningEffort: nextEffort, serviceTier: nextTier },
            useDefaultModel
          );
        } else {
          onSelectModel(modelId, useDefaultModel);
          if (typeof item.payload?.reasoningEffort === "string") {
            onSelectReasoningEffort(item.payload.reasoningEffort);
          }
          if (item.payload && "serviceTier" in item.payload && onSelectServiceTier) {
            onSelectServiceTier(nextTier);
          }
        }
      }
      return;
    }
    if (item.action === "select_reasoning") {
      const nextEffort = typeof item.payload?.reasoningEffort === "string" ? item.payload.reasoningEffort : "";
      if (autocompleteMode === "slash") onPromptInputChange("");
      closeAutocomplete();
      if (nextEffort) {
        const currentModelId =
          activeModelForMenu?.model || activeModelForMenu?.id || selectedModelId;
        if (currentModelId) {
          setPersistedRecentModels(
            savePersistedRecentModel({
              model: currentModelId,
              reasoningEffort: nextEffort,
              serviceTier: serviceTier ?? null,
            })
          );
        }
        if (onSelectConfiguration && activeModelForMenu) {
          onSelectConfiguration({
            model: activeModelForMenu.model || activeModelForMenu.id,
            reasoningEffort: nextEffort,
            serviceTier: serviceTier ?? null,
          });
        } else {
          onSelectReasoningEffort(nextEffort);
        }
      }
      return;
    }
    if (item.action === "open_model_picker") {
      if (workModelPicker ? workModelPicker.loading || workModelPicker.pending : modelsLoading || selectionPending || selectionDisabledReason || modelReadOnlyReason) return;
      onPromptInputChange("");
      closeAutocomplete();
      setOpenMenu("model-recent");
      return;
    }
    if (item.action && onSlashAction) {
      if (item.action === "set_followup_steer" || item.action === "set_followup_queue") {
        closeAutocomplete();
        if (promptInput !== "") {
          pendingSlashActionRef.current = { action: item.action, sessionKey: dictationSessionKey };
          onPromptInputChange("");
        } else {
          onSlashAction(item.action);
        }
        return;
      }
      if (!item.insertText) {
        if (autocompleteMode === "slash") onPromptInputChange("");
        closeAutocomplete();
        onSlashAction(item.action, item.payload);
        return;
      }
      onPromptInputChange(item.insertText);
      closeAutocomplete();
      onSlashAction(item.action, { ...item.payload, insertText: item.insertText });
      actualTextareaRef.current?.focus();
      return;
    }
    if (item.type === "slash") {
      onPromptInputChange(item.insertText);
      closeAutocomplete();
      actualTextareaRef.current?.focus();
      return;
    }

    if (item.mentionMeta && item.insertText.trim()) {
      const cleanToken = item.insertText.trim();
      rememberSessionMention({
        kind: item.mentionMeta.kind,
        token: cleanToken,
        label: item.mentionMeta.name,
        path: item.mentionMeta.path,
        description: item.subtitle,
      });
      onMentionSelected?.({
        kind: item.mentionMeta.kind,
        token: cleanToken,
        name: item.mentionMeta.name,
        path: item.mentionMeta.path,
      });
    }

    const range = mentionRangeRef.current;
    closeAutocomplete();
    if (
      range &&
      range.start >= 0 &&
      range.end <= promptInput.length &&
      promptInput.slice(range.start, range.end).startsWith(range.prefix)
    ) {
      const before = promptInput.slice(0, range.start);
      const after = promptInput.slice(range.end);
      const insertion =
        after.startsWith(" ") && item.insertText.endsWith(" ")
          ? item.insertText.slice(0, -1)
          : item.insertText;
      const nextValue = `${before}${insertion}${after}`;
      const nextCaret = before.length + item.insertText.length;
      onPromptInputChange(nextValue);
      requestAnimationFrame(() => {
        const input = actualTextareaRef.current;
        if (!input) return;
        input.focus();
        input.setSelectionRange?.(nextCaret, nextCaret);
      });
    } else if (item.insertText) {
      const spacer = promptInput && !/\s$/.test(promptInput) ? " " : "";
      const nextValue = `${promptInput}${spacer}${item.insertText}`;
      onPromptInputChange(nextValue);
      requestAnimationFrame(() => {
        const input = actualTextareaRef.current;
        if (!input) return;
        input.focus();
        input.setSelectionRange?.(nextValue.length, nextValue.length);
      });
    }
  };

  const autocompleteItems = React.useMemo(() => {
    if (cloudActive || !autocompleteMode) return [];
    if (activeSubmenu) {
      return getSubmenuAutocompleteItems(activeSubmenu.id, submenuQuery, autocompleteContext);
    }
    return getAutocompleteItems(
      autocompleteMode,
      autocompleteMode === "plus" ? "" : autocompleteQuery,
      workspaceFiles,
      workspaceFileHits,
      skills,
      autocompleteContext,
    );
  }, [
    cloudActive,
    autocompleteMode,
    activeSubmenu,
    submenuQuery,
    autocompleteQuery,
    workspaceFiles,
    workspaceFileHits,
    skills,
    autocompleteContext,
  ]);

  useEffect(() => {
    const handleCommand = (event: Event) => {
      if (event.defaultPrevented || !document.hasFocus() || composingRef.current ||
          !boxRef.current?.contains(document.activeElement) ||
          document.activeElement?.closest("[role='dialog'], [role='menu']")) return;
      const id = (event as CustomEvent<{ id: string }>).detail?.id;
      if (cloudActive && id?.startsWith("composer-") && id !== "composer-submit" && id !== "composer-clear") {
        event.preventDefault();
        return;
      }
      const activeModel = findModel(models, selectedModelId) || (!selectedModelId ? getDefaultModel(models, modelEligibilityContext) : undefined);
      const efforts = getSupportedEfforts(activeModel, modelEligibilityContext);
      const submit = (queue: boolean) => {
        const pending = commandPendingRef.current;
        if (submissionDisabled || pending.pending ||
            (!promptInput.trim() &&
              attachedFiles.length === 0 &&
              appshots.length === 0 &&
              effectivePastedTexts.length === 0 &&
              commentAttachments.length === 0 &&
              selectedTextAttachments.length === 0) ||
            (autocompleteMode && autocompleteItems.length > 0)) return false;
        pending.pending = true;
        try {
          const result = queue ? onQueueMessage() : onSendMessage();
          void Promise.resolve(result).then(
            () => { pending.pending = false; },
            () => { pending.pending = false; },
          );
        } catch (error) {
          pending.pending = false;
          throw error;
        }
        return true;
      };
      let handled = true;
      switch (id) {
        case "composer-open-recent-models":
          if (workModelPicker ? workModelPicker.loading || workModelPicker.pending : modelsLoading || selectionPending || selectionDisabledReason || modelReadOnlyReason) handled = false;
          else { setAutocompleteMode(null); setOpenMenu("model-recent"); }
          break;
        case "composer-submit": handled = submit(isStreaming && !cloudActive && followUpMode === "queue"); break;
        case "composer-steer": handled = isStreaming && submit(false); break;
        case "composer-queue": handled = isStreaming && submit(true); break;
        case "composer-clear": onPromptInputChange(""); break;
        case "composer-add-files": onAttachFiles(); break;
        case "composer-toggle-fast-mode":
          if (workModelPicker) { handled = false; break; }
          if (selectionPending || selectionDisabledReason || modelReadOnlyReason || !getModelEligibility(activeModel, modelEligibilityContext).available ||
              !getFastServiceTier(activeModel) || (!fastMode && !resolveServiceTier(activeModel, getFastServiceTier(activeModel)?.id, serviceTierAccess).available)) handled = false;
          else if (onSelectConfiguration && activeModel) onSelectConfiguration({ model: activeModel.model || activeModel.id,
            reasoningEffort, serviceTier: fastMode ? null : getFastServiceTier(activeModel)!.id });
          else onToggleFastMode();
          break;
        case "composer-toggle-plan-mode": onTogglePlanMode(); break;
        case "composer-increase-reasoning-effort":
        case "composer-decrease-reasoning-effort":
        case "composer-cycle-reasoning-effort": {
          if (workModelPicker) {
            if (workModelPicker.loading || workModelPicker.pending || !workModelPicker.catalog || !workModelPicker.selection) { handled = false; break; }
            const picker = projectWorkModelPickerState({ catalog: workModelPicker.catalog, selection: workModelPicker.selection,
              versionPreference: workModelPicker.versionPreference });
            const available = picker.powerOptions.filter(option => !option.disabled);
            const index = available.findIndex(option => option.id === picker.selectedPowerId);
            if (index < 0 || available.length < 2) { handled = false; break; }
            const next = id === "composer-cycle-reasoning-effort" ? (index + 1) % available.length
              : Math.max(0, Math.min(available.length - 1, index + (id === "composer-increase-reasoning-effort" ? 1 : -1)));
            if (next === index) handled = false;
            else void workModelPicker.onCommit(available[next].selection);
            break;
          }
          if (selectionPending || selectionDisabledReason || modelReadOnlyReason || efforts.length < 2) { handled = false; break; }
          const index = Math.max(0, efforts.findIndex(effort => effort.reasoningEffort === reasoningEffort));
          const next = id === "composer-cycle-reasoning-effort" ? (index + 1) % efforts.length
            : Math.max(0, Math.min(efforts.length - 1, index + (id === "composer-increase-reasoning-effort" ? 1 : -1)));
          if (next === index) handled = false;
          else if (onSelectConfiguration && activeModel) onSelectConfiguration({ model: activeModel.model || activeModel.id,
            reasoningEffort: efforts[next].reasoningEffort, serviceTier: serviceTier || null });
          else onSelectReasoningEffort(efforts[next].reasoningEffort);
          break;
        }
        default: handled = false;
      }
      if (handled) event.preventDefault();
    };
    window.addEventListener("codex:keyboard-command", handleCommand);
    return () => window.removeEventListener("codex:keyboard-command", handleCommand);
  }, [cloudActive, models, selectedModelId, reasoningEffort, submissionDisabled, promptInput, attachedFiles, appshots,
    effectivePastedTexts, commentAttachments, selectedTextAttachments,
    autocompleteMode, autocompleteItems, isStreaming, followUpMode, onSendMessage, onQueueMessage, onPromptInputChange,
    onAttachFiles, onToggleFastMode, onTogglePlanMode, onSelectReasoningEffort, modelsLoading,
    selectionPending, selectionDisabledReason, modelReadOnlyReason, modelEligibilityContext, serviceTierAccess, fastMode, serviceTier, onSelectConfiguration, workModelPicker]);

  const activeMentionDescriptors = React.useMemo<MentionDescriptor[]>(() => {
    if (plainTextMode) return [];
    const byToken = new Map<string, MentionDescriptor>();
    const add = (desc: MentionDescriptor) => {
      if (!desc.token || byToken.has(desc.token)) return;
      byToken.set(desc.token, desc);
    };
    for (const m of sessionMentionsState.items) add(m);
    for (const ref of trackedMentions ?? []) {
      add({
        kind: ref.kind,
        token: ref.token.trim(),
        label: ref.name,
        path: ref.path,
      });
    }
    for (const skill of skills) {
      if (skill.enabled === false || skill.isPublic === false) continue;
      if (skill.id) {
        add({ kind: "skill", token: `$${skill.id}`, label: skill.displayName || skill.name || skill.id, path: skill.path, description: skill.shortDescription || skill.description });
      }
      if (skill.name && skill.name !== skill.id && !/\s/.test(skill.name)) {
        add({ kind: "skill", token: `$${skill.name}`, label: skill.displayName || skill.name, path: skill.path, description: skill.shortDescription || skill.description });
      }
    }
    for (const hit of workspaceFileHits) {
      if (hit.relPath && !/\s/.test(hit.relPath)) {
        add({ kind: "file", token: `@${hit.relPath}`, label: hit.name, path: hit.absPath || hit.relPath });
      }
    }
    for (const plugin of plugins ?? []) {
      if (plugin.id && !/\s/.test(plugin.id)) {
        add({ kind: "plugin", token: `@${plugin.id}`, label: plugin.name || plugin.id, description: plugin.description });
      }
    }
    for (const app of apps ?? []) {
      if (app.id && !/\s/.test(app.id)) {
        add({ kind: "app", token: `@${app.id}`, label: app.name || app.id, description: app.description });
      }
    }
    return Array.from(byToken.values());
  }, [plainTextMode, sessionMentionsState.items, trackedMentions, skills, workspaceFileHits, plugins, apps]);

  const richSegments = React.useMemo(
    () => (plainTextMode ? [] : tokenizeComposerText(promptInput, activeMentionDescriptors)),
    [plainTextMode, promptInput, activeMentionDescriptors]
  );

  const hasRichDecorations = React.useMemo(() => {
    if (plainTextMode || !promptInput) return false;
    if (richSegments.some((seg) => seg.type === "mention")) return true;
    return findProseHexColorSwatches(promptInput).length > 0;
  }, [plainTextMode, promptInput, richSegments]);

  const handleRichComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (e.nativeEvent.isComposing || composingRef.current || e.nativeEvent.keyCode === 229) return false;
    if (plainTextMode || cloudActive || openMenu !== null) return false;
    const hasAutocomplete = Boolean(
      autocompleteMode && (autocompleteItems.length > 0 || activeSubmenu !== null)
    );
    if (hasAutocomplete) return false;

    const target = e.currentTarget;
    const selStart = typeof target?.selectionStart === "number" ? target.selectionStart : null;
    const selEnd = typeof target?.selectionEnd === "number" ? target.selectionEnd : null;

    // IN-01 / IN-02: Atomic mention chip Backspace / Delete / Arrow skip
    if (
      activeMentionDescriptors.length > 0 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      selStart !== null &&
      selEnd !== null
    ) {
      if (e.key === "Backspace") {
        const res = applyAtomicBackspace(promptInput, selStart, selEnd, activeMentionDescriptors);
        if (res.handled) {
          e.preventDefault();
          onPromptInputChange(res.nextText);
          requestAnimationFrame(() => {
            actualTextareaRef.current?.setSelectionRange?.(res.nextCaret, res.nextCaret);
          });
          return true;
        }
      }
      if (e.key === "Delete") {
        const res = applyAtomicDelete(promptInput, selStart, selEnd, activeMentionDescriptors);
        if (res.handled) {
          e.preventDefault();
          onPromptInputChange(res.nextText);
          requestAnimationFrame(() => {
            actualTextareaRef.current?.setSelectionRange?.(res.nextCaret, res.nextCaret);
          });
          return true;
        }
      }
      if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.shiftKey && selStart === selEnd) {
        const jumped = stepCaretAcrossMention(
          promptInput,
          selStart,
          e.key === "ArrowLeft" ? "left" : "right",
          activeMentionDescriptors
        );
        if (jumped !== null && typeof target?.setSelectionRange === "function") {
          e.preventDefault();
          target.setSelectionRange(jumped, jumped);
          return true;
        }
      }
    }

    // IN-03: Inline formatting shortcuts (Ctrl+B/I/`/E, Shift+Enter list continuation, Tab indent)
    const fmt = resolveComposerInlineFormatShortcut(e, {
      isComposing: composingRef.current,
      hasAutocomplete: false,
      hasOpenPopover: false,
      plainTextMode,
      promptInput,
      selectionStart: selStart,
      selectionEnd: selEnd,
    });
    if (fmt.handled) {
      e.preventDefault();
      onPromptInputChange(fmt.nextText);
      requestAnimationFrame(() => {
        actualTextareaRef.current?.setSelectionRange?.(fmt.selectionStart, fmt.selectionEnd);
      });
      return true;
    }
    return false;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || composingRef.current || e.nativeEvent.keyCode === 229) return;
    // B08: Empty-query `1`/`2`/`3` numeric shortcut inside `/model` submenu
    if (
      autocompleteMode &&
      activeSubmenu?.id === "model" &&
      !submenuQuery.trim() &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      /^[1-3]$/.test(e.key)
    ) {
      const shortcutItem = autocompleteItems.find(
        (item) => item.leftBadge === e.key && !item.disabled
      );
      if (shortcutItem) {
        e.preventDefault();
        handleAutocompleteSelect(shortcutItem);
        return;
      }
    }
    const hasAutocomplete = Boolean(
      autocompleteMode && (autocompleteItems.length > 0 || activeSubmenu !== null)
    );
    const safeAutocompleteIndex = autocompleteItems.length > 0
      ? Math.min(Math.max(0, autocompleteIndex), autocompleteItems.length - 1)
      : 0;
    const selectedAutocompleteItem =
      autocompleteItems.length > 0 ? autocompleteItems[safeAutocompleteIndex] : undefined;
    const target = e.currentTarget;
    const action = resolveComposerKeyAction(e, {
      isComposing: composingRef.current,
      isDictating,
      hasOpenPopover: openMenu !== null,
      hasAutocomplete,
      autocompleteInSubmenu: activeSubmenu !== null,
      autocompleteSelectedHasSubmenu: Boolean(selectedAutocompleteItem?.hasSubmenu),
      isStreaming,
      cloudActive,
      submissionDisabled,
      composerEnterBehavior,
      followUpMode,
      promptInput,
      selectionStart: typeof target?.selectionStart === "number" ? target.selectionStart : null,
      selectionEnd: typeof target?.selectionEnd === "number" ? target.selectionEnd : null,
      planMode,
      queuedCount,
      hasActiveApproval,
      keyBindings,
      accelerator: acceleratorFromEvent(e as unknown as KeyboardEvent),
    });

    switch (action.type) {
      case "stop_dictation":
        e.preventDefault();
        e.stopPropagation();
        stopDictation();
        return;
      case "close_autocomplete":
        e.preventDefault();
        e.stopPropagation();
        if (activeSubmenu) {
          setActiveSubmenu(null);
          setSubmenuQuery("");
          submenuAnchorTextRef.current = "";
          setAutocompleteIndex(0);
        } else {
          closeAutocomplete();
        }
        return;
      case "close_popover":
        e.preventDefault();
        e.stopPropagation();
        closeComposerMenu();
        return;
      case "interrupt_turn":
        e.preventDefault();
        e.stopPropagation();
        onInterruptTurn?.();
        return;
      case "blur_editor":
        e.preventDefault();
        actualTextareaRef.current?.blur();
        return;
      case "exit_plan_mode":
        e.preventDefault();
        onTogglePlanMode();
        return;
      case "edit_last_queued":
        e.preventDefault();
        onEditLastQueued?.();
        return;
      case "autocomplete_select":
        e.preventDefault();
        if (selectedAutocompleteItem) handleAutocompleteSelect(selectedAutocompleteItem);
        return;
      case "autocomplete_next":
        e.preventDefault();
        if (autocompleteItems.length === 0) return;
        setAutocompleteIndex((i) => {
          const safe = Math.min(Math.max(0, i), autocompleteItems.length - 1);
          return (safe + 1) % autocompleteItems.length;
        });
        return;
      case "autocomplete_prev":
        e.preventDefault();
        if (autocompleteItems.length === 0) return;
        setAutocompleteIndex((i) => {
          const safe = Math.min(Math.max(0, i), autocompleteItems.length - 1);
          return (safe - 1 + autocompleteItems.length) % autocompleteItems.length;
        });
        return;
      case "autocomplete_enter_submenu":
        e.preventDefault();
        if (selectedAutocompleteItem) handleEnterAutocompleteSubmenu(selectedAutocompleteItem);
        return;
      case "autocomplete_exit_submenu":
        e.preventDefault();
        setActiveSubmenu(null);
        setSubmenuQuery("");
        submenuAnchorTextRef.current = "";
        setAutocompleteIndex(0);
        return;
      case "block_submit":
        e.preventDefault();
        return;
      case "submit_queue":
        e.preventDefault();
        onQueueMessage();
        return;
      case "submit_send":
        e.preventDefault();
        onSendMessage();
        return;
      case "noop":
      default:
        return;
    }
  };

  const projectName =
    activeWorkspace?.label?.trim() ||
    (activeWorkspace?.path ? baseNameFsPath(activeWorkspace.path) || activeWorkspace.path : "选择项目");

  const workspaceLabelCounts = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const ws of workspaces) {
      const key = (ws.label?.trim() || baseNameFsPath(ws.path) || ws.path).toLocaleLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [workspaces]);

  const currentBranch = gitStatus?.branch;
  const worktreeUnavailableReason = variant === "thread"
    ? "仅可在新建对话时创建本地工作树"
    : !activeWorkspace
      ? "请先选择项目工作区以创建本地工作树"
      : !gitStatus?.isGitRepo
        ? "当前项目不是 Git 仓库，无法创建本地工作树"
        : undefined;
  const hasDraftContent = Boolean(
    promptInput.trim() ||
      attachedFiles.length > 0 ||
      appshots.length > 0 ||
      effectivePastedTexts.length > 0 ||
      commentAttachments.length > 0 ||
      selectedTextAttachments.length > 0,
  );
  const composerGalleryImages = React.useMemo<ComposerAttachmentGalleryImage[]>(
    () =>
      attachedFiles
        .filter((f) => Boolean(f.imageDataUrl || f.kind === "image"))
        .map((f) => ({
          id: f.id,
          title: f.name,
          src: f.imageDataUrl || f.path,
          localPath: f.imageDataUrl ? undefined : f.path,
        })),
    [attachedFiles]
  );
  const shouldQueueFollowUp = !cloudActive && followUpMode === "queue";
  const filteredWorkspaces = workspaces.filter(ws =>
    `${ws.label} ${ws.path}`.toLocaleLowerCase().includes(projectQuery.trim().toLocaleLowerCase()));
  const cloudItems = homeCloud?.filterItems(cloudQuery);
  const activeRemoteHost = connectedRemoteHosts.find((host) => host.id === activeRemoteHostId) ?? null;
  const locationChipLabel = cloudActive
    ? "云端"
    : activeRemoteHost
      ? activeRemoteHost.label
      : useWorktree
        ? "新工作树"
        : "此计算机";

  const renderUtilityBar = (placement: "home-top" | "thread-below") => {
    const isHomeTop = placement === "home-top";
    const popoverDirClass = isHomeTop && homePopoverOpenBelow ? "open-below" : "top-left";
    return (
      <div
        className={
          isHomeTop
            ? "composer-context-topbar composer-utility-bar-slot"
            : "composer-utility-bar-inline"
        }
        data-testid={isHomeTop ? "composer-utility-bar-slot" : "composer-utility-bar-inline"}
      >
        <div className="composer-context-left">
          {/* 1. Local / Worktree / Cloud / Remote Location Pill */}
          <div className="composer-dropdown-anchor">
            <button
              ref={(node) => { menuTriggersRef.current.env = node; }}
              type="button"
              className={`composer-top-chip ${!cloudActive && useWorktree ? "worktree-active" : ""} ${!cloudActive && !useWorktree && isHomeTop ? "is-emphasized" : ""} ${openMenu === "env" ? "active" : ""}`}
              disabled={cloudActive && homeCloud?.busy}
              aria-label="位置"
              aria-haspopup="menu"
              aria-expanded={openMenu === "env"}
              aria-controls={openMenu === "env" ? "composer-env-menu" : undefined}
              onKeyDown={(event) => handleComposerTriggerKeys(event, "env")}
              onClick={() => {
                closeAutocomplete();
                setOpenMenu((m) => (m === "env" ? null : "env"));
              }}
              title="选择聊天的运行位置"
              data-tooltip="工作位置"
            >
              {cloudActive ? <Cloud size={15} /> : activeRemoteHost ? <Globe size={15} /> : useWorktree ? <WorktreeIcon size={15} /> : <LaptopIcon size={15} />}
              <span>{locationChipLabel}</span>
            </button>

            {openMenu === "env" && (
              <div
                id="composer-env-menu"
                ref={menuRef}
                role="menu"
                aria-label="选择聊天的运行位置"
                className={`composer-popover-menu ${popoverDirClass} composer-runtime-menu`}
                onKeyDown={handleComposerMenuKeys}
              >
                <div className="composer-popover-search-row">
                  <Search size={14} aria-hidden="true" />
                  <input
                    type="text"
                    className="popover-search-input"
                    aria-label="筛选运行位置"
                    placeholder="工作位置"
                    value={envQuery}
                    onChange={(event) => setEnvQuery(event.target.value)}
                  />
                </div>
                {showLocalEnvOption && (
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={!cloudActive && !useWorktree && !activeRemoteHost}
                    className={`popover-menu-item ${!cloudActive && !useWorktree && !activeRemoteHost ? "selected" : ""}`}
                    onClick={() => {
                      homeCloud?.setActive(false);
                      onSetUseWorktree(false);
                      closeComposerMenu();
                    }}
                  >
                    <div className="popover-item-body">
                      <div className="popover-item-header">
                        <LaptopIcon size={14} />
                        <span className="popover-item-title">此计算机</span>
                      </div>
                    </div>
                    {!cloudActive && !useWorktree && !activeRemoteHost && <CheckIcon size={13} />}
                  </button>
                )}
                {showWorktreeEnvOption && (
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={!cloudActive && useWorktree}
                    disabled={Boolean(worktreeUnavailableReason)}
                    title={worktreeUnavailableReason}
                    className={`popover-menu-item ${!cloudActive && useWorktree ? "selected" : ""}`}
                    onClick={() => {
                      if (worktreeUnavailableReason) return;
                      homeCloud?.setActive(false);
                      onSetUseWorktree(true);
                      closeComposerMenu();
                    }}
                  >
                    <div className="popover-item-body">
                      <div className="popover-item-header">
                        <WorktreeIcon size={14} />
                        <span className="popover-item-title">新建本地工作树</span>
                      </div>
                    </div>
                    {!cloudActive && useWorktree && <CheckIcon size={13} />}
                  </button>
                )}
                {showCloudEnvOption && (
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={cloudActive}
                    className={`popover-menu-item ${cloudActive ? "selected" : ""}`}
                    onClick={() => {
                      closeAutocomplete();
                      homeCloud.setActive(true);
                      closeComposerMenu();
                    }}
                  >
                    <span className="popover-item-header"><Cloud size={14} /> 云端</span>
                    {cloudActive && <CheckIcon size={13} />}
                  </button>
                )}
                {showRemoteEnvOption && (
                  connectedRemoteHosts.length > 0 && onSelectRemoteHost ? (
                    connectedRemoteHosts.map((host) => {
                      const selected = host.id === activeRemoteHostId;
                      return (
                        <button
                          key={host.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={selected}
                          className={`popover-menu-item ${selected ? "selected" : ""}`}
                          onClick={() => {
                            homeCloud?.setActive(false);
                            onSetUseWorktree(false);
                            onSelectRemoteHost(host.id);
                            closeComposerMenu();
                          }}
                        >
                          <span className="popover-item-header">
                            <Globe size={14} />
                            <span className="popover-item-title">{host.label}</span>
                          </span>
                          {selected && <CheckIcon size={13} />}
                        </button>
                      );
                    })
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      disabled
                      aria-disabled="true"
                      title="未连接任何远程主机"
                      className="popover-menu-item"
                    >
                      <span className="popover-item-header">
                        <Globe size={14} />
                        <span className="popover-item-title">远程</span>
                      </span>
                      <span className="composer-popover-item-row-right">
                        <ChevronRightIcon size={13} />
                      </span>
                    </button>
                  )
                )}
                {!showLocalEnvOption && !showWorktreeEnvOption && !showCloudEnvOption && !showRemoteEnvOption && (
                  <div role="status" className="popover-section-label">未找到匹配位置</div>
                )}
              </div>
            )}
          </div>

          {/* 2. Project Pill (with 0-project direct create, duplicate-only path disambiguation, hover clear ×) */}
          {!cloudActive && (isHomeTop || activeWorkspace || workspaces.length > 0) && (
            <div className="composer-dropdown-anchor composer-project-chip-wrap">
              <button
                ref={(node) => { menuTriggersRef.current.project = node; }}
                type="button"
                data-composer-navigation-target="workspace-project"
                className={`composer-top-chip ${activeWorkspace ? "is-emphasized" : ""} ${openMenu === "project" ? "active" : ""}`}
                aria-label={activeWorkspace ? projectName : "选择项目"}
                aria-haspopup="menu"
                aria-expanded={openMenu === "project"}
                aria-controls={openMenu === "project" ? "composer-project-menu" : undefined}
                onKeyDown={(event) => handleComposerTriggerKeys(event, "project")}
                onClick={() => {
                  closeAutocomplete();
                  if (workspaces.length === 0) {
                    setOpenMenu(null);
                    onPickNewFolder();
                    return;
                  }
                  setOpenMenu((m) => (m === "project" ? null : "project"));
                }}
                title={activeWorkspace?.path ? `当前项目: ${activeWorkspace.path}` : "选择一个项目来运行聊天"}
                data-tooltip="切换项目"
              >
                <FolderIcon size={15} />
                <span>{projectName}</span>
              </button>

              {activeWorkspace && onClearWorkspace && (
                <button
                  type="button"
                  className="composer-project-clear-btn"
                  aria-label="不在项目中工作"
                  title="不在项目中工作"
                  onClick={(event) => {
                    event.stopPropagation();
                    setOpenMenu(null);
                    onClearWorkspace();
                  }}
                >
                  <CloseIcon size={11} />
                </button>
              )}

              {openMenu === "project" && (
                <div
                  id="composer-project-menu"
                  ref={menuRef}
                  role="menu"
                  aria-label="选择项目"
                  className={`composer-popover-menu ${popoverDirClass} composer-project-menu`}
                  onKeyDown={handleComposerMenuKeys}
                >
                  <div className="composer-popover-search-row">
                    <Search size={14} aria-hidden="true" />
                    <input
                      className="popover-search-input"
                      aria-label="搜索项目"
                      placeholder="搜索项目"
                      value={projectQuery}
                      onChange={(event) => setProjectQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || event.repeat) return;
                        if (event.key === "Enter") {
                          if (filteredWorkspaces.length > 0) {
                            event.preventDefault();
                            event.stopPropagation();
                            onSelectWorkspace(filteredWorkspaces[0].path);
                            closeComposerMenu();
                          } else if (
                            onClearWorkspace &&
                            (!projectQuery.trim() || "无项目 不在项目中工作 no project none".includes(projectQuery.trim().toLocaleLowerCase()))
                          ) {
                            event.preventDefault();
                            event.stopPropagation();
                            closeComposerMenu();
                            onClearWorkspace();
                          }
                        }
                      }}
                    />
                  </div>
                  {onClearWorkspace && (!projectQuery.trim() || "无项目 不在项目中工作 no project none".includes(projectQuery.trim().toLocaleLowerCase())) && (
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={!activeWorkspace}
                      title="不在项目中工作"
                      className={`popover-menu-item ${!activeWorkspace ? "selected" : ""}`}
                      onClick={() => {
                        closeComposerMenu();
                        onClearWorkspace();
                      }}
                    >
                      <div className="popover-item-body">
                        <div className="popover-item-header">
                          <CircleX size={14} aria-hidden="true" />
                          <span className="popover-item-title">无项目</span>
                        </div>
                        <span className="popover-item-desc">不在项目中工作</span>
                      </div>
                      {!activeWorkspace && <CheckIcon size={13} />}
                    </button>
                  )}
                  {filteredWorkspaces.map((ws) => {
                    const normWs = ws.path.replace(/^\\\\\?\\/, "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
                    const normActive = (activeWorkspace?.path || "").replace(/^\\\\\?\\/, "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
                    const isCurrent = Boolean(normWs) && normWs === normActive;
                    const label = ws.label?.trim() || baseNameFsPath(ws.path) || ws.path;
                    const showPathDisambiguation = (workspaceLabelCounts.get(label.toLocaleLowerCase()) ?? 0) > 1;
                    return (
                      <button
                        key={ws.id || ws.path}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isCurrent}
                        title={ws.path}
                        className={`popover-menu-item ${isCurrent ? "selected" : ""}`}
                        onClick={() => {
                          onSelectWorkspace(ws.path);
                          closeComposerMenu();
                        }}
                      >
                        <div className="popover-item-body">
                          <div className="popover-item-header">
                            <FolderIcon size={14} />
                            <span className="popover-item-title">{label}</span>
                          </div>
                          {showPathDisambiguation && (
                            <span className="popover-item-desc">{ws.path}</span>
                          )}
                        </div>
                        {isCurrent && <CheckIcon size={13} />}
                      </button>
                    );
                  })}
                  {filteredWorkspaces.length === 0 && !(onClearWorkspace && (!projectQuery.trim() || "无项目 不在项目中工作 no project none".includes(projectQuery.trim().toLocaleLowerCase()))) && (
                    <div role="status" className="popover-section-label">未找到项目</div>
                  )}
                  <div className="popover-divider" />
                  <button
                    type="button"
                    role="menuitem"
                    className="popover-menu-item"
                    onClick={() => {
                      closeComposerMenu();
                      onPickNewFolder();
                    }}
                  >
                    <div className="popover-item-header">
                      <PlusIcon size={13} />
                      <span className="popover-item-title">新建项目</span>
                    </div>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 3. Cloud Environment Target Pill (Home Cloud mode) */}
          {cloudActive && homeCloud && (
            <div className="composer-dropdown-anchor">
              <button
                ref={node => { menuTriggersRef.current.cloud = node; }}
                type="button"
                className="composer-top-chip composer-cloud-target"
                aria-label="选择云环境"
                aria-haspopup="menu"
                aria-expanded={openMenu === "cloud"}
                aria-controls={openMenu === "cloud" ? "composer-cloud-menu" : undefined}
                disabled={homeCloud.busy}
                onKeyDown={event => handleComposerTriggerKeys(event, "cloud")}
                onClick={() => setOpenMenu(menu => menu === "cloud" ? null : "cloud")}
              >
                <Cloud size={13} />
                <span>{homeCloud.target?.session.binding.name || "选择环境"}</span>
                <ChevronDownIcon size={11} />
              </button>
              {openMenu === "cloud" && (
                <div
                  id="composer-cloud-menu"
                  ref={menuRef}
                  role="menu"
                  aria-label="选择云环境"
                  className={`composer-popover-menu ${popoverDirClass} composer-project-menu`}
                  onKeyDown={handleComposerMenuKeys}
                >
                  <div className="composer-popover-search-row">
                    <Search size={14} aria-hidden="true" />
                    <input
                      type="search"
                      className="popover-search-input"
                      aria-label="搜索环境"
                      placeholder="搜索环境…"
                      value={cloudQuery}
                      onChange={event => setCloudQuery(event.target.value)}
                    />
                  </div>
                  {homeCloud.loading && <div role="status" className="popover-section-label">正在读取环境…</div>}
                  {!homeCloud.loading && homeCloud.catalogError && (
                    <>
                      <div role="alert" className="popover-section-label">{homeCloud.catalogError}</div>
                      <button
                        type="button"
                        role="menuitem"
                        className="popover-menu-item"
                        onClick={() => void homeCloud.load(true)}
                      >
                        重试读取环境
                      </button>
                    </>
                  )}
                  {!homeCloud.loading && !homeCloud.catalogError && cloudItems?.length === 0 && (
                    <div className="popover-section-label">未找到环境</div>
                  )}
                  {cloudItems?.map(item => {
                    const selected = homeCloud.target?.session.binding.configId === item.id;
                    const repo = homeCloud.repositoryNames.get(item.repositories[0]?.id)?.split("/").at(-1);
                    const more = item.repositories.length - 1;
                    const summary = repo && (more > 0 || repo.toLowerCase() !== item.name.toLowerCase())
                      ? more > 0 ? `${repo} +${more}` : repo : null;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitemradio"
                        aria-label={item.name}
                        aria-checked={selected}
                        className={`popover-menu-item ${selected ? "selected" : ""}`}
                        onClick={() => { homeCloud.select(item); closeComposerMenu(); }}
                      >
                        <span className="popover-item-header composer-cloud-row">
                          <Cloud size={14} />
                          <span className="popover-item-title">{item.name}</span>
                          {summary && <span className="popover-item-desc">{summary}</span>}
                        </span>
                        {selected && <CheckIcon size={13} />}
                      </button>
                    );
                  })}
                  <div className="popover-divider" />
                  {onCreateCloudEnvironment && (
                    <button
                      type="button"
                      role="menuitem"
                      className="popover-menu-item"
                      onClick={() => { closeComposerMenu(); onCreateCloudEnvironment(); }}
                    >
                      创建环境
                    </button>
                  )}
                  {onManageCloudEnvironments && (
                    <button
                      type="button"
                      role="menuitem"
                      className="popover-menu-item"
                      onClick={() => { closeComposerMenu(); onManageCloudEnvironments(); }}
                    >
                      管理环境
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 4. Git Branch Switcher (Thread bottom inline UtilityBar) */}
          {!isHomeTop && !cloudActive && activeWorkspace && gitStatus?.isGitRepo && currentBranch && (
            <div className="composer-dropdown-anchor">
              <button
                ref={(node) => { menuTriggersRef.current.branch = node; }}
                type="button"
                className={`composer-top-chip ${openMenu === "branch" ? "active" : ""}`}
                aria-haspopup="menu"
                aria-expanded={openMenu === "branch"}
                aria-controls={openMenu === "branch" ? "composer-branch-menu" : undefined}
                onKeyDown={(event) => handleComposerTriggerKeys(event, "branch")}
                onClick={() => {
                  closeAutocomplete();
                  setOpenMenu((m) => (m === "branch" ? null : "branch"));
                }}
                title="切换或新建 Git 分支"
              >
                <BranchIcon size={13} />
                <span>{currentBranch}</span>
                <ChevronDownIcon size={11} />
              </button>

              {openMenu === "branch" && (
                <div
                  id="composer-branch-menu"
                  ref={menuRef}
                  role="menu"
                  aria-label="切换或新建 Git 分支"
                  className="composer-popover-menu top-left composer-branch-menu"
                  onKeyDown={handleComposerMenuKeys}
                >
                  <div className="popover-section-label">切换分支</div>
                  <div className="composer-branch-list">
                    {(gitBranches.length > 0 ? gitBranches : [currentBranch]).map((b) => {
                      const isCurrent = b === currentBranch;
                      return (
                        <button
                          key={b}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isCurrent}
                          className={`popover-menu-item ${isCurrent ? "selected" : ""}`}
                          onClick={() => {
                            onSwitchBranch(b);
                            closeComposerMenu();
                          }}
                        >
                          <div className="popover-item-header">
                            <BranchIcon size={13} />
                            <span className="popover-item-title">{b}</span>
                          </div>
                          {isCurrent && <CheckIcon size={13} />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="popover-divider" />
                  <div className="composer-branch-create-row">
                    <input
                      type="text"
                      className="popover-search-input"
                      aria-label="新建分支名称"
                      placeholder="新建分支名…"
                      value={newBranchInput}
                      onChange={(e) => setNewBranchInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229 || e.repeat) return;
                        if (e.key === "Tab" && !e.shiftKey && newBranchInput.trim()) {
                          e.stopPropagation();
                          return;
                        }
                        if (e.key === "Enter" && newBranchInput.trim()) {
                          e.preventDefault();
                          e.stopPropagation();
                          onCreateBranch(newBranchInput.trim());
                          setNewBranchInput("");
                          closeComposerMenu();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="composer-branch-create-btn"
                      disabled={!newBranchInput.trim()}
                      onKeyDown={(e) => {
                        if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                        if (e.key === "Tab" && e.shiftKey) {
                          e.stopPropagation();
                        }
                      }}
                      onClick={() => {
                        if (newBranchInput.trim()) {
                          onCreateBranch(newBranchInput.trim());
                          setNewBranchInput("");
                          closeComposerMenu();
                        }
                      }}
                    >
                      创建
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const utilityBarVisible =
    showUtilityBar !== undefined ? showUtilityBar : placement !== "side";

  return (
    <div
      className={`codex-two-tier-composer ${variant} ${placement === "side" ? "side-placement" : ""} ${isDragging ? "dragging-over" : ""}`}
      data-composer-placement={placement}
      data-side-chat-persistent={sideChatPersistent === undefined ? undefined : String(sideChatPersistent)}
      ref={boxRef}
      onDragOver={cloudActive ? undefined : handleDragOver}
      onDragLeave={cloudActive ? undefined : handleDragLeave}
      onDrop={cloudActive ? undefined : handleDrop}
      style={{ position: "relative" }}
    >
      {!cloudActive && isDragging && (
        <div
          className="composer-drag-drop-overlay"
          data-drag-mode={isShiftDrag ? "reference" : "attach"}
        >
          <span className="composer-drag-drop-primary">
            {isShiftDrag ? "松开即可添加引用" : "松开即可添加"}
          </span>
          {!isShiftDrag && (
            <span className="composer-drag-drop-hint">长按 Shift 以拖放</span>
          )}
        </div>
      )}

      {/* Home ONLY: Top subtle UtilityBarSlot canopy (`912488#UtilityBarSlot`) */}
      {!chatgptMode && utilityBarVisible && variant === "home" && renderUtilityBar("home-top")}

      {/* Official 26.1209 Persistent Mode active turn status pill (Working / Sleeping) */}
      {!cloudActive && persistentTurnStatus && (
        <div
          className={`composer-persistent-timer ${persistentTurnStatus.isSleeping ? "is-sleeping" : "is-working"}`}
          data-testid="composer-persistent-timer"
          role="timer"
          aria-live="off"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`composer-persistent-timer-icon ${persistentTurnStatus.isSleeping ? "" : "is-animated"}`}
            aria-hidden="true"
          >
            <path d="M5.1 10.6a2.6 2.6 0 1 1 0-5.2c1.45 0 2.35 1.15 2.9 2.6.55 1.45 1.45 2.6 2.9 2.6a2.6 2.6 0 1 0 0-5.2c-1.45 0-2.35 1.15-2.9 2.6-.55 1.45-1.45 2.6-2.9 2.6Z" />
          </svg>
          <span>
            {persistentTurnStatus.isSleeping
              ? persistentTurnStatus.startedAtMs != null && persistentTurnStatus.durationMs != null
                ? `休眠中 ${formatPersistentClock(persistentTurnStatus.startedAtMs + persistentTurnStatus.durationMs - persistentNowMs)}`
                : "休眠中"
              : persistentTurnStatus.startedAtMs != null
                ? `持续运行中 ${formatPersistentClock(persistentNowMs - persistentTurnStatus.startedAtMs)}`
                : "持续运行中"}
          </span>
        </div>
      )}

      {/* Optional Queued Messages Tray tightly coupled above the card */}
      {!cloudActive && queuedTray}

      {/* ── Main Single-Layer Composer Card (`736×98`, `r=22px`) ── */}
      <div className="composer-inner-surface" style={{ position: "relative" }}>
        {!cloudActive && autocompleteMode && (
          <div
            id={autocompleteMode === "plus" ? "composer-plus-menu" : undefined}
            style={{ display: "contents" }}
          >
            <ComposerAutocomplete
              items={autocompleteItems}
              selectedIndex={autocompleteIndex}
              mode={autocompleteMode}
              query={autocompleteQuery}
              activeSubmenu={activeSubmenu}
              submenuQuery={submenuQuery}
              onSubmenuQueryChange={(nextQuery) => {
                setSubmenuQuery(nextQuery);
                setAutocompleteIndex(0);
              }}
              onBackSubmenu={() => {
                setActiveSubmenu(null);
                setSubmenuQuery("");
                submenuAnchorTextRef.current = "";
                setAutocompleteIndex(0);
              }}
              onEnterSubmenu={handleEnterAutocompleteSubmenu}
              onSwitchToSkillTrigger={handleSwitchSlashToSkill}
              onHoverIndex={setAutocompleteIndex}
              onSelect={handleAutocompleteSelect}
              onClose={closeAutocomplete}
            />
          </div>
        )}

        {/* Attached File Chips & Inline Alert Banners */}
        {!cloudActive && dropError && (
          <div className="composer-inline-alert" role="alert">
            <span className="composer-inline-alert-text">{dropError}</span>
            <button
              type="button"
              className="composer-inline-alert-dismiss"
              aria-label="关闭文件拖放错误提示"
              onClick={() => setDropError(null)}
            >
              ×
            </button>
          </div>
        )}
        {!cloudActive && dictationError && (
          <div className="composer-inline-alert" role="alert">
            <span className="composer-inline-alert-text">{dictationError}</span>
            <button
              type="button"
              className="composer-inline-alert-dismiss"
              aria-label="关闭语音听写错误提示"
              onClick={() => setDictationError(null)}
            >
              ×
            </button>
          </div>
        )}
        {cloudActive && homeCloud?.error && <div className="composer-inline-alert" role="alert">{homeCloud.error}</div>}
        {cloudActive && homeCloud?.entry && !homeCloud.entry.threadId && <div role="status">云端聊天的创建结果尚未确认。</div>}
        {cloudActive && homeCloud?.busy && <div role="status">正在启动云端聊天…</div>}
        {(variant === "home" ||
          attachedFiles.length > 0 ||
          appshots.length > 0 ||
          pendingAppshotIds.length > 0 ||
          effectivePastedTexts.length > 0 ||
          commentAttachments.length > 0 ||
          selectedTextAttachments.length > 0) && (
          <div ref={attachmentScroll} className="composer-attachments-scroll" data-composer-attachments-scroll-container>
            <div className="composer-attachments-row" data-composer-attachments-row>
              {cloudActive && attachedFiles.map(file => (
                <ComposerAttachmentChip
                  key={`file:${file.id}`}
                  file={file}
                  galleryImages={composerGalleryImages}
                  onRemove={() => onRemoveAttachedFile(file.id)}
                />
              ))}
              {!cloudActive && attachmentOrder.map(item => {
                if (item.kind === "file") {
                  const file = attachedFiles.find(file => file.id === item.id);
                  return file ? (
                    <ComposerAttachmentChip
                      key={`file:${item.id}`}
                      file={file}
                      galleryImages={composerGalleryImages}
                      onRemove={() => onRemoveAttachedFile(file.id)}
                    />
                  ) : null;
                }
                const context = appshots.find(capture => capture.id === item.id)?.context ?? null;
                return <AppshotAttachment key={`capture:${item.id}`} id={item.id} context={context} pending={context === null} handoffHeightReady={context !== null}
                  onRemove={context !== null && onRemoveAppshot ? () => onRemoveAppshot(item.id) : undefined} />;
              })}
              {!cloudActive && effectivePastedTexts.map((chip) => (
                <PastedTextChip
                  key={`pasted:${chip.id}`}
                  chip={chip}
                  onRemove={() => handleRemovePastedChip(chip.id)}
                  onRestoreToEditor={(text) => {
                    handleRemovePastedChip(chip.id);
                    onPromptInputChange(promptInput ? `${promptInput}\n${text}` : text);
                    actualTextareaRef.current?.focus();
                  }}
                />
              ))}
              {!cloudActive && (commentAttachments.length > 0 || selectedTextAttachments.length > 0) && (
                <ComposerContextQuoteChips
                  diffComments={commentAttachments}
                  onRemoveDiffComment={onRemoveCommentAttachment}
                  onRemoveAllDiffComments={onClearCommentAttachments}
                  onJumpToFile={onJumpToCommentFile}
                  selectedTexts={selectedTextAttachments}
                  onRemoveSelectedText={onRemoveSelectedTextAttachment}
                  onRemoveAllSelectedTexts={onClearSelectedTextAttachments}
                  onUpdateSelectedTextComment={onUpdateSelectedTextAttachmentComment}
                />
              )}
            </div>
          </div>
        )}

        <div
          className={`composer-editor-shell composer-rich-input${plainTextMode ? " is-plain-text" : ""}${hasRichDecorations ? " has-rich-decorations" : ""}`}
          data-composer-input-mode={plainTextMode ? "plain" : "rich"}
        >
          {!plainTextMode && hasRichDecorations && (
            <div ref={richMirrorRef} className="composer-rich-mirror" aria-hidden="true">
              {richSegments.map((seg, segIdx) => {
                if (seg.type === "mention") {
                  const { descriptor } = seg;
                  const iconEl =
                    descriptor.kind === "file" ? (
                      <FileText size={12} className="composer-mention-icon" aria-hidden="true" />
                    ) : descriptor.kind === "skill" ? (
                      <Sparkles size={12} className="composer-mention-icon" aria-hidden="true" />
                    ) : descriptor.kind === "plugin" ? (
                      <Puzzle size={12} className="composer-mention-icon" aria-hidden="true" />
                    ) : (
                      <AppWindow size={12} className="composer-mention-icon" aria-hidden="true" />
                    );
                  return (
                    <span
                      key={`m-${segIdx}`}
                      className={`composer-mention-chip Mention-hIgCkC mention-kind-${descriptor.kind}`}
                      data-mention-kind={descriptor.kind}
                      data-mention-token={descriptor.token}
                      contentEditable={false}
                      title={descriptor.description || descriptor.path || descriptor.token}
                    >
                      {iconEl}
                      <span className="composer-mention-text">{descriptor.token}</span>
                    </span>
                  );
                }
                const swatches = findProseHexColorSwatches(seg.text);
                if (swatches.length === 0) {
                  return <React.Fragment key={`t-${segIdx}`}>{seg.text}</React.Fragment>;
                }
                const parts: React.ReactNode[] = [];
                let cur = 0;
                for (let swIdx = 0; swIdx < swatches.length; swIdx++) {
                  const sw = swatches[swIdx];
                  if (sw.index > cur) parts.push(seg.text.slice(cur, sw.index));
                  parts.push(
                    <span key={`hex-${segIdx}-${swIdx}`} className="composer-inline-hex-token">
                      {sw.hex}
                      <span
                        className="composer-inline-hex-swatch"
                        data-color-swatch={sw.hex}
                        style={{ backgroundColor: sw.hex }}
                        aria-hidden="true"
                      />
                    </span>
                  );
                  cur = sw.index + sw.hex.length;
                }
                if (cur < seg.text.length) parts.push(seg.text.slice(cur));
                return <React.Fragment key={`t-${segIdx}`}>{parts}</React.Fragment>;
              })}
              {promptInput.endsWith("\n") ? "\u200b" : null}
            </div>
          )}

          <textarea
            ref={actualTextareaRef}
            className={`composer-textarea${hasRichDecorations ? " is-rich-overlay" : ""}`}
            rows={2}
            spellCheck={spellCheck}
            placeholder={
              !cloudActive && persistentTurnStatus?.isSleeping
                ? "发送消息以唤醒 Codex"
                : !cloudActive && planMode
                ? "描述你的任务以制定计划…"
                : variant === "home"
                ? "随心输入"
                : isStreaming
                ? "处理中…"
                : "提出后续变更要求"
            }
            value={promptInput}
            readOnly={cloudActive && (homeCloud?.busy || !!homeCloud?.entry)}
            onChange={handleInputChange}
            onKeyDown={(event) => {
              if (!handleRichComposerKeyDown(event)) {
                handleKeyDown(event);
              }
            }}
            onPaste={handlePaste}
            onScroll={(event) => {
              if (richMirrorRef.current) {
                richMirrorRef.current.scrollTop = event.currentTarget.scrollTop;
                richMirrorRef.current.scrollLeft = event.currentTarget.scrollLeft;
              }
            }}
            onCompositionStart={() => { composingRef.current = true; }}
            onCompositionEnd={() => { composingRef.current = false; }}
            onPointerDown={() => setOpenMenu(null)}
          />
        </div>

        {/* Bottom Controls inside Input Surface (`height: 28px` unified) */}
        <div className="composer-bottom-bar">
          {/* Left: + Unified Add-Context button & Permission Pill & Active Plan Pill */}
          {!cloudActive && <div className="composer-bottom-left">
            <div className="composer-dropdown-anchor">
              <button
                ref={(node) => { menuTriggersRef.current.plus = node; }}
                type="button"
                data-composer-navigation-target="add-context"
                className={`composer-icon-circle-btn ${autocompleteMode === "plus" ? "active" : ""}`}
                aria-label="添加文件等内容"
                aria-haspopup="listbox"
                aria-expanded={autocompleteMode === "plus"}
                aria-controls={autocompleteMode === "plus" ? "composer-plus-menu" : undefined}
                onMouseDown={(event) => {
                  if (autocompleteMode === "plus") {
                    event.stopPropagation();
                  }
                }}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
                  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    event.stopPropagation();
                    setOpenMenu(null);
                    setActiveSubmenu(null);
                    setAutocompleteQuery("");
                    setAutocompleteMode("plus");
                    setAutocompleteIndex(0);
                    actualTextareaRef.current?.focus();
                  }
                }}
                onClick={() => {
                  setOpenMenu(null);
                  if (autocompleteMode === "plus") {
                    closeAutocomplete();
                  } else {
                    setActiveSubmenu(null);
                    setAutocompleteQuery("");
                    setAutocompleteMode("plus");
                    setAutocompleteIndex(0);
                  }
                }}
                title="添加文件等内容"
                data-tooltip="添加文件等内容"
                data-tooltip-shortcut="@"
              >
                <PlusIcon size={16} />
              </button>
            </div>

            {!chatgptMode && <div className="composer-dropdown-anchor">
              <button
                ref={(node) => {
                  menuTriggersRef.current.permission = node;
                }}
                type="button"
                data-composer-navigation-target="permissions"
                className={`composer-inline-pill composer-permission-trigger ${
                  resolvedPermissionMode === "full" ? "danger-accent" : ""
                } ${openMenu === "permission" ? "active" : ""}`}
                aria-label="更改权限"
                aria-haspopup="menu"
                aria-expanded={openMenu === "permission"}
                aria-controls={openMenu === "permission" ? "composer-permission-menu" : undefined}
                onKeyDown={(event) => handleComposerTriggerKeys(event, "permission")}
                onClick={() => {
                  closeAutocomplete();
                  setOpenMenu((m) => (m === "permission" ? null : "permission"));
                }}
                title="更改权限"
                data-tooltip="更改权限"
              >
                {resolvedPermissionMode === "full" && <ShieldIcon size={13} />}
                <span>{activePermission.shortLabel}</span>
              </button>

              {openMenu === "permission" && (
                <div
                  id="composer-permission-menu"
                  ref={menuRef}
                  className="composer-popover-menu bottom-left permission-popover"
                  role="menu"
                  aria-label="更改权限"
                  onKeyDown={handleComposerMenuKeys}
                >
                  <div className="permission-popover-heading">
                    <span>应如何批准 ChatGPT 操作？</span>
                    {onOpenPermissionDocs && (
                      <button
                        type="button"
                        className="permission-learn-more-link"
                        onClick={() => {
                          closeComposerMenu();
                          onOpenPermissionDocs();
                        }}
                      >
                        了解更多
                      </button>
                    )}
                  </div>
                  {PERMISSION_OPTIONS.map((opt) => {
                    const isSelected = opt.id === resolvedPermissionMode;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isSelected}
                        className={`popover-menu-item permission-option ${isSelected ? "selected" : ""} ${opt.id === "full" ? "danger" : ""}`}
                        onClick={() => {
                          onSelectPermissionMode(opt.id);
                          closeComposerMenu();
                        }}
                      >
                        <div className="popover-item-body">
                          <span className="popover-item-title">{opt.title}</span>
                          <span className="popover-item-desc">{opt.desc}</span>
                        </div>
                        {isSelected && <CheckIcon size={13} />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>}
            {!chatgptMode && planMode && (
              <button
                type="button"
                className="composer-inline-pill composer-plan-indicator"
                aria-label="计划"
                title="关闭计划模式"
                data-tooltip="关闭计划模式"
                onClick={onTogglePlanMode}
              >
                <Lightbulb size={16} className="composer-plan-icon" aria-hidden="true" />
                <CircleX size={16} className="composer-plan-dismiss-icon" aria-hidden="true" />
                <span>计划</span>
              </button>
            )}
          </div>}

          {/* Right: Hook Review + Context Usage + Combined Model+Effort Dropdown + Mic + Primary Action */}
          <div className="composer-bottom-right">
            {!cloudActive && !chatgptMode && !isDictating && hookReviewIndicator}
            {!cloudActive && !isDictating && contextUsageIndicator}
            {!cloudActive && (workModelPicker ? <WorkModelPicker {...workModelPicker}
              open={openMenu === "model" || openMenu === "model-recent"}
              onOpenChange={open => setOpenMenu(open ? "model" : null)} /> : <ModelSelector
              models={models}
              modelsLoading={modelsLoading}
              modelsError={modelsError}
              onRefreshModels={onRefreshModels}
              selectedModelId={selectedModelId}
              readOnlyReason={modelReadOnlyReason}
              displayLabel={modelDisplayLabel}
              defaultModelSelected={defaultModelSelected}
              reasoningEffort={reasoningEffort}
              fastMode={fastMode}
              serviceTier={serviceTier}
              serviceTierAccess={serviceTierAccess}
              modelEligibilityContext={modelEligibilityContext}
              selectionPending={selectionPending}
              selectionError={selectionError}
              selectionDisabledReason={selectionDisabledReason}
              recentModelConfigurations={recentModelConfigurations}
              onSelectServiceTier={onSelectServiceTier}
              onSelectConfiguration={onSelectConfiguration}
              onResetToDefault={onResetModelToDefault}
              recentOpen={openMenu === "model-recent"}
              open={openMenu === "model" || openMenu === "model-recent"}
              onOpenChange={(open) => setOpenMenu(open ? "model" : null)}
              onSelectModel={onSelectModel}
              onSelectReasoningEffort={onSelectReasoningEffort}
              onToggleFastMode={onToggleFastMode}
              modelProviders={modelProviders}
              activeModelProviderId={activeModelProviderId}
              defaultModelProviderId={defaultModelProviderId}
              isTemporaryModelProvider={isTemporaryModelProvider}
              providerReadOnlyReason={providerReadOnlyReason}
              onSelectTemporaryModelProvider={onSelectTemporaryModelProvider}
              onSetDefaultModelProvider={onSetDefaultModelProvider}
              onCreateTemporaryModelProvider={onCreateTemporaryModelProvider}
              onEditTemporaryModelProvider={onEditTemporaryModelProvider}
              onDeleteTemporaryModelProvider={onDeleteTemporaryModelProvider}
              onOpenModelProviderSettings={onOpenModelProviderSettings}
            />)}

            {/* Mic / Voice Dictation Button */}
            {!cloudActive && <button
              type="button"
              data-testid="composer-voice-dictation-btn"
              className={`composer-icon-circle-btn ${isDictating ? "dictating" : ""}`}
              onClick={toggleDictation}
              disabled={isTranscribing}
              aria-pressed={isDictating}
              aria-label={isTranscribing ? "正在转写语音" : isDictating ? "停止听写" : "听写"}
              data-tooltip={isTranscribing ? "正在转写语音…" : isDictating ? "停止听写" : "听写"}
              title={
                isTranscribing
                  ? "正在转写语音…"
                  : isDictating
                    ? "停止听写"
                    : activeVoicePrefs.dictationEngine === "whisper-local"
                      ? "听写（本地 whisper.cpp）"
                      : activeVoicePrefs.dictationEngine === "openai-api"
                        ? "听写（OpenAI Audio API）"
                        : "听写（浏览器 Web Speech 回退）"
              }
            >
              <MicIcon size={16} />
            </button>}

            {/* Primary Action Circle: Send / Stop / Honestly Disabled Realtime Voice */}
            {isStreaming ? (
              <>
                {hasDraftContent && (
                  <button
                    type="button"
                    className="send-action-btn composer-followup-send-btn"
                    disabled={submissionDisabled}
                    onClick={() => (shouldQueueFollowUp ? onQueueMessage() : onSendMessage())}
                    aria-label={shouldQueueFollowUp ? "排队" : "引导"}
                    title={shouldQueueFollowUp ? "排队" : "引导"}
                    data-tooltip={shouldQueueFollowUp ? "排队" : "引导"}
                  >
                    <SendIcon size={15} />
                  </button>
                )}
                <button
                  type="button"
                  className="stop-action-btn"
                  onClick={onInterruptTurn}
                  aria-label="停止"
                  title="停止"
                  data-tooltip="停止"
                >
                  <StopIcon size={12} />
                </button>
              </>
            ) : !cloudActive && !hasDraftContent ? (
              <button
                type="button"
                className="composer-voice-mode-btn"
                disabled
                aria-disabled="true"
                aria-label="开始新的语音聊天（暂不支持）"
                title="实时语音聊天暂不支持"
                data-tooltip="实时语音聊天暂不支持"
              >
                <VoiceWaveIcon size={16} />
              </button>
            ) : (
              <button
                type="button"
                className="send-action-btn"
                disabled={cloudActive ? !homeCloud?.canSend : submissionDisabled || !hasDraftContent}
                onClick={() => onSendMessage()}
                aria-label="发送"
                title={composerEnterBehavior === "cmdAlways" || (composerEnterBehavior === "cmdIfMultiline" && promptInput.includes("\n")) ? "发送 (Ctrl+Enter)" : "发送 (Enter)"}
                data-tooltip="发送"
                data-tooltip-shortcut={composerEnterBehavior === "cmdAlways" || (composerEnterBehavior === "cmdIfMultiline" && promptInput.includes("\n")) ? "Ctrl+Enter" : "Enter"}
              >
                <SendIcon size={15} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Thread ONLY: Frameless transparent ComposerUtilityBar BELOW the card (`122854#BCNG`) */}
      {!chatgptMode && utilityBarVisible && variant === "thread" && renderUtilityBar("thread-below")}
    </div>
  );
};
