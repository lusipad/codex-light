import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CircleX, Cloud, Lightbulb } from "lucide-react";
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
  PlusIcon,
  MicIcon,
  SendIcon,
  StopIcon,
  CheckIcon,
  SparklesIcon,
  PaperclipIcon,
  CameraIcon,
  ShieldIcon,
} from "./Icons";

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
import { ComposerAutocomplete, AutocompleteItem, getAutocompleteItems } from "./ComposerAutocomplete";
import { ComposerAttachmentChip } from "./ComposerAttachmentChip";
import { createAttachedFileItem } from "../threadAttachments";
import { ModelSelector } from "./ModelSelector";
import { isTauriRuntime, tauriInvoke } from "../bridge";
import { baseNameFsPath } from "../fsClient";
import {
  DEFAULT_VOICE_PREFERENCES,
  type VoiceDictationEngine,
  type VoicePreferences,
  type VoiceTranscriptionResult,
} from "../voicePreferences";

import type { ComposerEnterBehavior, FollowUpMode } from "../composerPreferences";
import type { useHomeCloudComposer } from "../useHomeCloudComposer";
import { acceleratorFromEvent, commandId, normalizeAccelerator, type KeyBinding } from "../shortcuts";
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

export interface ComposerBoxProps {
  dictationSessionKey: string;
  composerEnterBehavior: ComposerEnterBehavior;
  followUpMode?: FollowUpMode;
  contextUsageIndicator?: React.ReactNode;
  hookReviewIndicator?: React.ReactNode;
  keyBindings?: KeyBinding[];
  submissionDisabled?: boolean;
  variant: "home" | "thread";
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
  onPickNewFolder: () => void;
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
  planMode: boolean;
  onTogglePlanMode: () => void;
  // Attachments & Autocomplete
  attachedFiles: AttachedFileItem[];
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
  onSlashAction?: (action: string) => void;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  voicePreferences?: VoicePreferences;
  onDictationRecorded?: (entry: {
    engine: VoiceDictationEngine;
    language: string;
    text: string;
    durationMs: number;
  }) => void;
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
  onPickNewFolder,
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
  planMode,
  onTogglePlanMode,
  attachedFiles,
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
  recentThreads = [],
  onSelectRecentThread,
  onOpenGoal,
  onSlashAction,
  textareaRef,
  voicePreferences,
  onDictationRecorded,
}) => {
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
    "project" | "env" | "cloud" | "branch" | "plus" | "permission" | "model" | "model-recent" | null
  >(null);
  const openMenuRef = useRef(openMenu);
  openMenuRef.current = openMenu;
  const workModelPickerRef = useRef(workModelPicker);
  workModelPickerRef.current = workModelPicker;
  const [newBranchInput, setNewBranchInput] = useState("");
  const [envQuery, setEnvQuery] = useState("");
  const [projectQuery, setProjectQuery] = useState("");
  const [cloudQuery, setCloudQuery] = useState("");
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
  const [dropError, setDropError] = useState<string | null>(null);
  const onAddAttachedFilesRef = useRef(onAddAttachedFiles);
  onAddAttachedFilesRef.current = onAddAttachedFiles;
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
      if (openMenu === "plus") {
        menu.style.maxHeight = `${Math.min(380, Math.max(160, trigger.getBoundingClientRect().top - 64))}px`;
        return;
      }
      menu.style.maxHeight = `${Math.max(0, trigger.getBoundingClientRect().top - 16)}px`;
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
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (cloudActive || !onAddAttachedFiles) return;
    const clipboard = e.clipboardData;
    if (!clipboard) return;
    const imageFiles: File[] = [];
    if (clipboard.items && clipboard.items.length > 0) {
      for (let i = 0; i < clipboard.items.length; i++) {
        const item = clipboard.items[i];
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) imageFiles.push(file);
        }
      }
    }
    if (imageFiles.length === 0 && clipboard.files && clipboard.files.length > 0) {
      for (let i = 0; i < clipboard.files.length; i++) {
        const file = clipboard.files[i];
        if (file.type.startsWith("image/")) imageFiles.push(file);
      }
    }
    if (imageFiles.length === 0) return;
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
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isTauriRuntime()) return;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedItems: AttachedFileItem[] = [];
      let missingPath = false;
      for (let i = 0; i < e.dataTransfer.files.length; i++) {
        const file = e.dataTransfer.files[i];
        const filePath = (file as any).path;
        if (typeof filePath !== "string" || !/^(?:[a-z]:[\\/]|[\\/])/i.test(filePath)) {
          missingPath = true;
          continue;
        }
        droppedItems.push(createAttachedFileItem(filePath, file.name));
      }
      setDropError(missingPath ? "无法读取拖入文件的路径，请使用附件按钮添加。" : null);
      if (droppedItems.length > 0) {
        if (onAddAttachedFiles) {
          onAddAttachedFiles(droppedItems);
        }
      }
    }
  };

  // Autocomplete (@ and /)
  const [autocompleteMode, setAutocompleteMode] = useState<"slash" | "mention" | null>(null);
  const [autocompleteQuery, setAutocompleteQuery] = useState("");
  const [autocompleteIndex, setAutocompleteIndex] = useState(0);
  const mentionRangeRef = useRef<{ start: number; end: number } | null>(null);
  const pendingSlashActionRef = useRef<{ action: string; sessionKey: string } | null>(null);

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
          return;
        }
        const rect = boxRef.current?.getBoundingClientRect();
        if (!rect) return;
        const x = payload.position.x / window.devicePixelRatio;
        const y = payload.position.y / window.devicePixelRatio;
        const inside = x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
        setIsDragging(payload.type !== "drop" && inside);
        if (payload.type === "drop" && inside && payload.paths.length > 0) {
          setDropError(null);
          onAddAttachedFilesRef.current?.(payload.paths.map(path => createAttachedFileItem(path)));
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
  const showLocalEnvOption = !normalizedEnvQuery || "本地 this computer local".includes(normalizedEnvQuery);
  const showWorktreeEnvOption = !normalizedEnvQuery || "新建本地工作树 worktree".includes(normalizedEnvQuery);
  const showCloudEnvOption = variant === "home" && homeCloud?.available && (!normalizedEnvQuery || "云端 remote cloud".includes(normalizedEnvQuery));

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    onPromptInputChange(val);
    if (cloudActive) return;

    if (val.startsWith("/") && !val.includes(" ")) {
      mentionRangeRef.current = null;
      setAutocompleteMode("slash");
      setAutocompleteQuery(val);
      setAutocompleteIndex(0);
    } else {
      const cursor = typeof e.target.selectionStart === "number" ? e.target.selectionStart : val.length;
      const beforeCursor = val.slice(0, cursor);
      const mentionMatch = beforeCursor.match(/(?:^|\s)(@([^\s@]*))$/);
      if (mentionMatch) {
        const token = mentionMatch[1];
        mentionRangeRef.current = { start: cursor - token.length, end: cursor };
        setAutocompleteMode("mention");
        setAutocompleteQuery(mentionMatch[2] || "");
        setAutocompleteIndex(0);
      } else {
        mentionRangeRef.current = null;
        setAutocompleteMode(null);
      }
    }
  };

  const handleAutocompleteSelect = (item: AutocompleteItem) => {
    if (item.action === "open_model_picker") {
      if (workModelPicker ? workModelPicker.loading || workModelPicker.pending : modelsLoading || selectionPending || selectionDisabledReason || modelReadOnlyReason) return;
      onPromptInputChange("");
      setAutocompleteMode(null);
      setOpenMenu("model-recent");
      return;
    }
    if (item.action && onSlashAction) {
      if (item.action === "set_followup_steer" || item.action === "set_followup_queue") {
        setAutocompleteMode(null);
        if (promptInput !== "") {
          pendingSlashActionRef.current = { action: item.action, sessionKey: dictationSessionKey };
          onPromptInputChange("");
        } else {
          onSlashAction(item.action);
        }
        return;
      }
      if (!item.insertText) {
        onPromptInputChange("");
        setAutocompleteMode(null);
        onSlashAction(item.action);
        return;
      }
      onPromptInputChange(item.insertText);
      setAutocompleteMode(null);
      onSlashAction(item.action);
      actualTextareaRef.current?.focus();
      return;
    }
    if (item.type === "slash") {
      onPromptInputChange(item.insertText);
      setAutocompleteMode(null);
      actualTextareaRef.current?.focus();
      return;
    }
    const range = mentionRangeRef.current;
    mentionRangeRef.current = null;
    setAutocompleteMode(null);
    if (range && range.start >= 0 && range.end <= promptInput.length && promptInput.slice(range.start, range.end).startsWith("@")) {
      const before = promptInput.slice(0, range.start);
      const after = promptInput.slice(range.end);
      const insertion = after.startsWith(" ") && item.insertText.endsWith(" ")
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
    } else {
      onPromptInputChange(promptInput.replace(/@[^\s@]*$/, item.insertText));
      actualTextareaRef.current?.focus();
    }
  };

  const autocompleteItems = React.useMemo(() => !cloudActive && autocompleteMode
    ? getAutocompleteItems(autocompleteMode, autocompleteQuery, workspaceFiles, workspaceFileHits, skills)
    : [], [cloudActive, autocompleteMode, autocompleteQuery, workspaceFiles, workspaceFileHits, skills]);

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
            (!promptInput.trim() && attachedFiles.length === 0 && appshots.length === 0) ||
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
    autocompleteMode, autocompleteItems, isStreaming, followUpMode, onSendMessage, onQueueMessage, onPromptInputChange,
    onAttachFiles, onToggleFastMode, onTogglePlanMode, onSelectReasoningEffort, modelsLoading,
    selectionPending, selectionDisabledReason, modelReadOnlyReason, modelEligibilityContext, serviceTierAccess, fastMode, serviceTier, onSelectConfiguration, workModelPicker]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    if (autocompleteMode && autocompleteItems.length > 0) {
      if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        handleAutocompleteSelect(autocompleteItems[Math.min(Math.max(0, autocompleteIndex), autocompleteItems.length - 1)]);
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setAutocompleteIndex((i) => {
          const safe = Math.min(Math.max(0, i), autocompleteItems.length - 1);
          return (safe + 1) % autocompleteItems.length;
        });
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setAutocompleteIndex((i) => {
          const safe = Math.min(Math.max(0, i), autocompleteItems.length - 1);
          return (safe - 1 + autocompleteItems.length) % autocompleteItems.length;
        });
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setAutocompleteMode(null);
        return;
      }
    }
    if (e.key !== "Enter" || e.altKey) return;
    const modifier = e.metaKey || e.ctrlKey;
    if (e.repeat || submissionDisabled) {
      e.preventDefault();
      return;
    }
    const accelerator = acceleratorFromEvent(e as unknown as KeyboardEvent);
    if (accelerator && keyBindings.some(binding => binding.key &&
        normalizeAccelerator(binding.key.split(/\s+/, 1)[0]) === normalizeAccelerator(accelerator))) return;
    const shouldInvertFollowUp = isStreaming && !cloudActive && modifier &&
      (composerEnterBehavior === "enter" ? !e.shiftKey : e.shiftKey);
    if (shouldInvertFollowUp) {
      const command = followUpMode === "queue" ? "composer-steer" : "composer-queue";
      if (keyBindings.some(binding => binding.command === commandId(command))) return;
      e.preventDefault();
      if (followUpMode === "queue") onSendMessage();
      else onQueueMessage();
      return;
    }
    const shouldSend =
      !e.shiftKey && (modifier || composerEnterBehavior === "enter" ||
        (composerEnterBehavior === "cmdIfMultiline" && !promptInput.includes("\n")));

    if (shouldSend) {
      const queue = isStreaming && !cloudActive && followUpMode === "queue";
      if (keyBindings.some(binding => binding.command === commandId("composer-submit") ||
          (isStreaming && !cloudActive && binding.command === commandId(queue ? "composer-queue" : "composer-steer")))) return;
      e.preventDefault();
      if (queue) onQueueMessage();
      else onSendMessage();
    }
  };

  const projectName =
    activeWorkspace?.label?.trim() ||
    (activeWorkspace?.path ? baseNameFsPath(activeWorkspace.path) || activeWorkspace.path : "选择项目");

  const currentBranch = gitStatus?.branch;
  const worktreeUnavailableReason = variant === "thread"
    ? "仅可在新建对话时创建本地工作树"
    : !activeWorkspace
      ? "请先选择项目工作区以创建本地工作树"
      : !gitStatus?.isGitRepo
        ? "当前项目不是 Git 仓库，无法创建本地工作树"
        : undefined;
  const hasDraftContent = Boolean(promptInput.trim() || attachedFiles.length > 0 || appshots.length > 0);
  const shouldQueueFollowUp = !cloudActive && followUpMode === "queue";
  const filteredWorkspaces = workspaces.filter(ws =>
    `${ws.label} ${ws.path}`.toLocaleLowerCase().includes(projectQuery.trim().toLocaleLowerCase()));
  const cloudItems = homeCloud?.filterItems(cloudQuery);

  return (
    <div
      className={`codex-two-tier-composer ${variant} ${isDragging ? "dragging-over" : ""}`}
      ref={boxRef}
      onDragOver={cloudActive ? undefined : handleDragOver}
      onDragLeave={cloudActive ? undefined : handleDragLeave}
      onDrop={cloudActive ? undefined : handleDrop}
      style={{ position: "relative" }}
    >
      {!cloudActive && isDragging && (
        <div className="composer-drag-drop-overlay">
          <span>📎 释放鼠标以附带文件或图像至当前对话</span>
        </div>
      )}
      {/* ── Tier 1: Attached Top Context Bar (Official 26.1120: Location first, Project second) ── */}
      {!chatgptMode && <div className="composer-context-topbar">
        <div className="composer-context-left">
          {/* 1. Local / Worktree / Cloud Environment Pill */}
          <div className="composer-dropdown-anchor">
            <button
              ref={(node) => { menuTriggersRef.current.env = node; }}
              type="button"
              className={`composer-top-chip ${!cloudActive && useWorktree ? "worktree-active" : ""} ${openMenu === "env" ? "active" : ""}`}
              disabled={cloudActive && homeCloud?.busy}
              aria-haspopup="menu"
              aria-expanded={openMenu === "env"}
              aria-controls={openMenu === "env" ? "composer-env-menu" : undefined}
              onKeyDown={(event) => handleComposerTriggerKeys(event, "env")}
              onClick={() => setOpenMenu((m) => (m === "env" ? null : "env"))}
              title="选择聊天的运行位置"
              data-tooltip="工作位置"
            >
              {cloudActive ? <Cloud size={16} /> : useWorktree ? <WorktreeIcon size={16} /> : <LaptopIcon size={16} />}
              <span>{cloudActive ? "云端" : useWorktree ? "新工作树" : "本地"}</span>
            </button>

            {openMenu === "env" && (
              <div id="composer-env-menu" ref={menuRef} role="menu" aria-label="选择聊天的运行位置" className="composer-popover-menu top-left composer-runtime-menu" onKeyDown={handleComposerMenuKeys}>
                <div className="popover-section-label">工作位置</div>
                <input
                  type="text"
                  className="popover-search-input"
                  aria-label="筛选运行位置"
                  placeholder="工作位置…"
                  value={envQuery}
                  onChange={(event) => setEnvQuery(event.target.value)}
                />
                {showLocalEnvOption && <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={!cloudActive && !useWorktree}
                  className={`popover-menu-item ${!cloudActive && !useWorktree ? "selected" : ""}`}
                  onClick={() => {
                    homeCloud?.setActive(false);
                    onSetUseWorktree(false);
                    closeComposerMenu();
                  }}
                >
                  <div className="popover-item-body">
                    <div className="popover-item-header">
                      <LaptopIcon size={14} />
                      <span className="popover-item-title">本地</span>
                    </div>
                  </div>
                  {!cloudActive && !useWorktree && <CheckIcon size={13} />}
                </button>}
                {showWorktreeEnvOption && <button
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
                </button>}
                {showCloudEnvOption && <button type="button" role="menuitemradio"
                  aria-checked={cloudActive} className={`popover-menu-item ${cloudActive ? "selected" : ""}`}
                  onClick={() => {
                    setAutocompleteMode(null);
                    homeCloud.setActive(true);
                    closeComposerMenu();
                  }}>
                  <span className="popover-item-header"><Cloud size={14} /> 云端</span>
                  {cloudActive && <CheckIcon size={13} />}
                </button>}
                {!showLocalEnvOption && !showWorktreeEnvOption && !showCloudEnvOption && (
                  <div role="status" className="popover-section-label">未找到匹配位置</div>
                )}
              </div>
            )}
          </div>

          {/* 2. Project Pill */}
          {!cloudActive && <div className="composer-dropdown-anchor">
            <button
              ref={(node) => { menuTriggersRef.current.project = node; }}
              type="button"
              className={`composer-top-chip ${openMenu === "project" ? "active" : ""}`}
              aria-haspopup="menu"
              aria-expanded={openMenu === "project"}
              aria-controls={openMenu === "project" ? "composer-project-menu" : undefined}
              onKeyDown={(event) => handleComposerTriggerKeys(event, "project")}
              onClick={() => setOpenMenu((m) => (m === "project" ? null : "project"))}
              title={activeWorkspace?.path ? `当前项目: ${activeWorkspace.path}` : "选择一个项目来运行聊天"}
              data-tooltip="切换项目"
            >
              <FolderIcon size={16} />
              <span>{projectName}</span>
            </button>

            {openMenu === "project" && (
              <div id="composer-project-menu" ref={menuRef} role="menu" aria-label="选择项目" className="composer-popover-menu top-left" onKeyDown={handleComposerMenuKeys}>
                <div className="popover-section-label">切换项目工作区</div>
                <input
                  className="popover-search-input"
                  aria-label="搜索项目"
                  placeholder="搜索项目"
                  value={projectQuery}
                  onChange={(event) => setProjectQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || event.repeat) return;
                    if (event.key === "Enter" && filteredWorkspaces.length > 0) {
                      event.preventDefault();
                      event.stopPropagation();
                      onSelectWorkspace(filteredWorkspaces[0].path);
                      closeComposerMenu();
                    }
                  }}
                />
                {filteredWorkspaces.map((ws) => {
                  const normWs = ws.path.replace(/^\\\\\?\\/, "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
                  const normActive = (activeWorkspace?.path || "").replace(/^\\\\\?\\/, "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
                  const isCurrent = Boolean(normWs) && normWs === normActive;
                  return (
                    <button
                      key={ws.id || ws.path}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isCurrent}
                      className={`popover-menu-item ${isCurrent ? "selected" : ""}`}
                      onClick={() => {
                        onSelectWorkspace(ws.path);
                        closeComposerMenu();
                      }}
                    >
                      <div className="popover-item-body">
                        <span className="popover-item-title">{ws.label?.trim() || baseNameFsPath(ws.path) || ws.path}</span>
                        <span className="popover-item-desc">{ws.path}</span>
                      </div>
                      {isCurrent && <CheckIcon size={13} />}
                    </button>
                  );
                })}
                {filteredWorkspaces.length === 0 && <div role="status" className="popover-section-label">未找到项目</div>}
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
                    <span className="popover-item-title">添加本地项目文件夹...</span>
                  </div>
                </button>
              </div>
            )}
          </div>}

          {cloudActive && homeCloud && <div className="composer-dropdown-anchor">
            <button ref={node => { menuTriggersRef.current.cloud = node; }} type="button" className="composer-top-chip composer-cloud-target"
              aria-label="选择云环境" aria-haspopup="menu" aria-expanded={openMenu === "cloud"}
              aria-controls={openMenu === "cloud" ? "composer-cloud-menu" : undefined} disabled={homeCloud.busy}
              onKeyDown={event => handleComposerTriggerKeys(event, "cloud")}
              onClick={() => setOpenMenu(menu => menu === "cloud" ? null : "cloud")}>
              <Cloud size={13} /><span>{homeCloud.target?.session.binding.name || "选择环境"}</span><ChevronDownIcon size={11} />
            </button>
            {openMenu === "cloud" && <div id="composer-cloud-menu" ref={menuRef} role="menu" aria-label="选择云环境"
              className="composer-popover-menu top-left" onKeyDown={handleComposerMenuKeys}>
              <input type="search" className="popover-search-input" aria-label="搜索环境" placeholder="搜索环境…"
                value={cloudQuery} onChange={event => setCloudQuery(event.target.value)} />
              {homeCloud.loading && <div role="status" className="popover-section-label">正在读取环境…</div>}
              {!homeCloud.loading && homeCloud.catalogError && <>
                <div role="alert" className="popover-section-label">{homeCloud.catalogError}</div>
                <button type="button" role="menuitem" className="popover-menu-item"
                  onClick={() => void homeCloud.load(true)}>重试读取环境</button>
              </>}
              {!homeCloud.loading && !homeCloud.catalogError && cloudItems?.length === 0 &&
                <div className="popover-section-label">未找到环境</div>}
              {cloudItems?.map(item => {
                const selected = homeCloud.target?.session.binding.configId === item.id;
                const repo = homeCloud.repositoryNames.get(item.repositories[0]?.id)?.split("/").at(-1);
                const more = item.repositories.length - 1;
                const summary = repo && (more > 0 || repo.toLowerCase() !== item.name.toLowerCase())
                  ? more > 0 ? `${repo} +${more}` : repo : null;
                return <button key={item.id} type="button" role="menuitemradio" aria-label={item.name} aria-checked={selected}
                  className={`popover-menu-item ${selected ? "selected" : ""}`}
                  onClick={() => { homeCloud.select(item); closeComposerMenu(); }}>
                  <span className="popover-item-header composer-cloud-row"><Cloud size={14} />
                    <span className="popover-item-title">{item.name}</span>
                    {summary && <span className="popover-item-desc">{summary}</span>}
                  </span>
                  {selected && <CheckIcon size={13} />}
                </button>;
              })}
              <div className="popover-divider" />
              {onCreateCloudEnvironment && <button type="button" role="menuitem" className="popover-menu-item"
                onClick={() => { closeComposerMenu(); onCreateCloudEnvironment(); }}>创建环境</button>}
              {onManageCloudEnvironments && <button type="button" role="menuitem" className="popover-menu-item"
                onClick={() => { closeComposerMenu(); onManageCloudEnvironments(); }}>管理环境</button>}
            </div>}
          </div>}

          {variant === "thread" && activeWorkspace && gitStatus?.isGitRepo && currentBranch && (
          <div className="composer-dropdown-anchor">
            <button
              ref={(node) => { menuTriggersRef.current.branch = node; }}
              type="button"
              className="composer-top-chip"
              aria-haspopup="menu"
              aria-expanded={openMenu === "branch"}
              aria-controls={openMenu === "branch" ? "composer-branch-menu" : undefined}
              onKeyDown={(event) => handleComposerTriggerKeys(event, "branch")}
              onClick={() => setOpenMenu((m) => (m === "branch" ? null : "branch"))}
              title="切换或新建 Git 分支"
            >
              <BranchIcon size={13} />
              <span>{currentBranch}</span>
              <ChevronDownIcon size={11} />
            </button>

            {openMenu === "branch" && (
              <div id="composer-branch-menu" ref={menuRef} role="menu" aria-label="切换或新建 Git 分支" className="composer-popover-menu top-left" style={{ minWidth: 250 }} onKeyDown={handleComposerMenuKeys}>
                <div className="popover-section-label">切换分支 (Switch branch)</div>
                <div style={{ maxHeight: 180, overflowY: "auto" }}>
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
                <div style={{ display: "flex", gap: 6, padding: "4px 4px 2px" }}>
                  <input
                    type="text"
                    className="popover-search-input"
                    aria-label="新建分支名称"
                    style={{ marginBottom: 0, flex: 1 }}
                    placeholder="新建分支名 (如 codex/feat)..."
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
                    className="btn-approve"
                    disabled={!newBranchInput.trim()}
                    style={{ padding: "4px 10px", fontSize: "calc(11.5px * var(--font-ui-scale, 1))" }}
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

        {/* Right indicators on top bar */}
        <div className="composer-context-right">
          {!cloudActive && fastMode && (
            <button
              type="button"
              className="composer-mode-badge fast"
              disabled={selectionPending || !!selectionDisabledReason || !!modelReadOnlyReason}
              onClick={onToggleFastMode}
              aria-label="关闭极速模式"
              title="点击关闭极速模式"
            >
              ⚡ Fast
            </button>
          )}
        </div>
      </div>}

      {/* ── Tier 2: Inner Input Surface ── */}
      <div className="composer-inner-surface" style={{ position: "relative" }}>
        {!cloudActive && openMenu === "plus" && (
          <div
            id="composer-plus-menu"
            ref={menuRef}
            role="menu"
            aria-label="添加文件、照片或切换模式"
            className="composer-popover-menu composer-plus-rich-panel"
            onKeyDown={handleComposerMenuKeys}
          >
            <div className="composer-plus-section-title">添加</div>
            <button
              type="button"
              role="menuitem"
              className="popover-menu-item composer-plus-row"
              onClick={() => {
                closeComposerMenu();
                onAttachFiles();
              }}
            >
              <div className="popover-item-header">
                <PaperclipIcon size={15} />
                <span className="popover-item-title">文件和文件夹</span>
                <span className="composer-plus-inline-hint">添加文件或图像…</span>
              </div>
            </button>
            {!chatgptMode && (
              <button
                type="button"
                role="menuitem"
                className="popover-menu-item composer-plus-row"
                onClick={() => setOpenMenu("project")}
              >
                <div className="popover-item-header">
                  <FolderIcon size={15} />
                  <span className="popover-item-title">在项目中工作</span>
                  <span className="composer-plus-inline-hint">选择新聊天所在的本地项目</span>
                </div>
              </button>
            )}
            {!chatgptMode && onOpenGoal && (
              <button
                type="button"
                role="menuitem"
                className="popover-menu-item composer-plus-row"
                onClick={() => {
                  closeComposerMenu();
                  onOpenGoal();
                }}
              >
                <div className="popover-item-header">
                  <SparklesIcon size={15} />
                  <span className="popover-item-title">目标</span>
                  <span className="composer-plus-inline-hint">设定持续推进的任务目标</span>
                </div>
              </button>
            )}
            {!chatgptMode && (
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={planMode}
                className={`popover-menu-item composer-plus-row ${planMode ? "selected" : ""}`}
                onClick={() => {
                  onTogglePlanMode();
                  closeComposerMenu();
                }}
              >
                <div className="popover-item-header">
                  <Lightbulb size={15} />
                  <span className="popover-item-title">计划模式</span>
                  <span className="composer-plus-inline-hint">{planMode ? "关闭计划模式" : "开启计划模式"}</span>
                </div>
                {planMode && <CheckIcon size={13} />}
              </button>
            )}
            {!chatgptMode && onAppshot && (
              <button
                type="button"
                role="menuitem"
                data-testid="appshots-menu-trigger"
                className="popover-menu-item composer-plus-row"
                onClick={() => {
                  closeComposerMenu();
                  onAppshot();
                }}
              >
                <div className="popover-item-header">
                  <CameraIcon size={15} />
                  <span className="popover-item-title">应用快照</span>
                  <span className="composer-plus-inline-hint">捕获桌面窗口作为上下文</span>
                </div>
              </button>
            )}
            {!chatgptMode && (
              <button
                type="button"
                role="menuitem"
                className="popover-menu-item composer-plus-row"
                onClick={() => {
                  closeComposerMenu();
                  onPromptInputChange(promptInput + (promptInput ? " " : "") + "@电脑 ");
                  actualTextareaRef.current?.focus();
                }}
              >
                <div className="popover-item-header">
                  <LaptopIcon size={15} />
                  <span className="popover-item-title">操控桌面应用 (@电脑)</span>
                  <span className="composer-plus-inline-hint">通过原生 UIA 操作桌面窗口</span>
                </div>
              </button>
            )}

            {!chatgptMode && skills.length > 0 && (
              <>
                <div className="composer-plus-section-title">技能与插件</div>
                {skills.slice(0, 6).map((skill) => (
                  <button
                    key={skill.name}
                    type="button"
                    role="menuitem"
                    className="popover-menu-item composer-plus-row"
                    onClick={() => {
                      closeComposerMenu();
                      onPromptInputChange(promptInput + (promptInput ? " " : "") + `$${skill.name} `);
                      actualTextareaRef.current?.focus();
                    }}
                  >
                    <div className="popover-item-header">
                      <SparklesIcon size={14} />
                      <span className="popover-item-title">{skill.name}</span>
                      {skill.description && <span className="composer-plus-inline-hint">{skill.description}</span>}
                    </div>
                  </button>
                ))}
              </>
            )}

            {!chatgptMode && (workspaceFiles.length > 0 || recentThreads.length > 0) && (
              <>
                <div className="composer-plus-section-title">文件与聊天</div>
                {workspaceFiles.slice(0, 4).map((relPath) => (
                  <button
                    key={`wf:${relPath}`}
                    type="button"
                    role="menuitem"
                    className="popover-menu-item composer-plus-row"
                    onClick={() => {
                      closeComposerMenu();
                      onPromptInputChange(promptInput + (promptInput ? " " : "") + `@${relPath} `);
                      actualTextareaRef.current?.focus();
                    }}
                  >
                    <div className="popover-item-header">
                      <PaperclipIcon size={14} />
                      <span className="popover-item-title">{relPath.split(/[\\/]/).pop() || relPath}</span>
                      <span className="composer-plus-inline-hint">{relPath}</span>
                    </div>
                  </button>
                ))}
                {recentThreads.slice(0, 4).map((thread) => (
                  <button
                    key={`rt:${thread.id}`}
                    type="button"
                    role="menuitem"
                    className="popover-menu-item composer-plus-row"
                    onClick={() => {
                      closeComposerMenu();
                      onSelectRecentThread?.(thread.id);
                    }}
                  >
                    <div className="popover-item-header">
                      <FolderIcon size={14} />
                      <span className="popover-item-title">{thread.title}</span>
                    </div>
                  </button>
                ))}
              </>
            )}
          </div>
        )}

        {!cloudActive && autocompleteMode && (
          <ComposerAutocomplete
            items={autocompleteItems}
            selectedIndex={autocompleteIndex}
            onSelect={handleAutocompleteSelect}
            onClose={() => setAutocompleteMode(null)}
          />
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
        {(variant === "home" || attachedFiles.length > 0 || appshots.length > 0 || pendingAppshotIds.length > 0) && (
          <div ref={attachmentScroll} className="composer-attachments-scroll" data-composer-attachments-scroll-container>
            <div className="composer-attachments-row" data-composer-attachments-row>
              {cloudActive && attachedFiles.map(file => <ComposerAttachmentChip key={`file:${file.id}`} file={file} onRemove={() => onRemoveAttachedFile(file.id)} />)}
              {!cloudActive && attachmentOrder.map(item => {
                if (item.kind === "file") {
                  const file = attachedFiles.find(file => file.id === item.id);
                  return file ? <ComposerAttachmentChip key={`file:${item.id}`} file={file} onRemove={() => onRemoveAttachedFile(file.id)} /> : null;
                }
                const context = appshots.find(capture => capture.id === item.id)?.context ?? null;
                return <AppshotAttachment key={`capture:${item.id}`} id={item.id} context={context} pending={context === null} handoffHeightReady={context !== null}
                  onRemove={context !== null && onRemoveAppshot ? () => onRemoveAppshot(item.id) : undefined} />;
              })}
            </div>
          </div>
        )}

        <textarea
          ref={actualTextareaRef}
          className="composer-textarea"
          rows={variant === "home" ? 2 : 2}
          placeholder={
            !cloudActive && planMode
              ? "计划模式：描述你想实现的目标，Codex 将先分步制定计划再执行..."
              : variant === "home"
              ? "随心输入"
              : isStreaming
              ? "输入后续引导或排队消息..."
              : "随心输入 (@ 引用文件或技能，/ 快捷命令)"
          }
          value={promptInput}
          readOnly={cloudActive && (homeCloud?.busy || !!homeCloud?.entry)}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onCompositionStart={() => { composingRef.current = true; }}
          onCompositionEnd={() => { composingRef.current = false; }}
          onPointerDown={() => setOpenMenu(null)}
        />

        {/* Bottom Controls inside Input Surface */}
        <div className="composer-bottom-bar">
          {/* Left: + button & Permission Pill */}
          {!cloudActive && <div className="composer-bottom-left">
            <div className="composer-dropdown-anchor">
              <button
                ref={(node) => { menuTriggersRef.current.plus = node; }}
                type="button"
                className={`composer-icon-circle-btn ${openMenu === "plus" ? "active" : ""}`}
                aria-label="添加文件、照片或切换模式"
                aria-haspopup="menu"
                aria-expanded={openMenu === "plus"}
                aria-controls={openMenu === "plus" ? "composer-plus-menu" : undefined}
                onKeyDown={(event) => handleComposerTriggerKeys(event, "plus")}
                onClick={() => setOpenMenu((m) => (m === "plus" ? null : "plus"))}
                title="添加文件、照片或切换模式"
                data-tooltip="添加文件与更多"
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
                className={`composer-inline-pill composer-permission-trigger ${
                  resolvedPermissionMode === "full" ? "danger-accent" : ""
                } ${openMenu === "permission" ? "active" : ""}`}
                aria-label="更改权限"
                aria-haspopup="menu"
                aria-expanded={openMenu === "permission"}
                aria-controls={openMenu === "permission" ? "composer-permission-menu" : undefined}
                onKeyDown={(event) => handleComposerTriggerKeys(event, "permission")}
                onClick={() =>
                  setOpenMenu((m) => (m === "permission" ? null : "permission"))
                }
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
              <button type="button" className="composer-inline-pill composer-plan-indicator"
                aria-label="计划" title="创建计划" onClick={onTogglePlanMode}>
                <Lightbulb size={16} className="composer-plan-icon" aria-hidden="true" />
                <CircleX size={16} className="composer-plan-dismiss-icon" aria-hidden="true" />
                <span>计划</span>
              </button>
            )}
          </div>}

          {/* Right: Hook Review + Context Usage + Combined Model+Effort Dropdown + Mic + Send */}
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
              recentOpen={openMenu === "model-recent"}
              open={openMenu === "model" || openMenu === "model-recent"}
              onOpenChange={(open) => setOpenMenu(open ? "model" : null)}
              onSelectModel={onSelectModel}
              onSelectReasoningEffort={onSelectReasoningEffort}
              onToggleFastMode={onToggleFastMode}
            />)}

            {/* Mic / Voice Dictation Button */}
            {!cloudActive && <button
              type="button"
              data-testid="composer-voice-dictation-btn"
              className={`composer-icon-circle-btn ${isDictating ? "dictating" : ""}`}
              onClick={toggleDictation}
              disabled={isTranscribing}
              aria-pressed={isDictating}
              aria-label={isTranscribing ? "正在转写语音" : isDictating ? "停止语音听写" : "语音听写"}
              data-tooltip={isTranscribing ? "正在转写语音…" : isDictating ? "停止语音听写" : "语音听写"}
              title={
                isTranscribing
                  ? "正在转写语音…"
                  : isDictating
                    ? "停止听写并插入草稿"
                    : activeVoicePrefs.dictationEngine === "whisper-local"
                      ? "语音听写（本地 whisper.cpp）"
                      : activeVoicePrefs.dictationEngine === "openai-api"
                        ? "语音听写（OpenAI Audio API）"
                        : "浏览器 Web Speech 听写（回退）"
              }
            >
              <MicIcon size={16} />
            </button>}

            {/* Send / Stop / Voice Waveform Button */}
            {isStreaming ? (
              <>
                {hasDraftContent && (
                  <button
                    type="button"
                    className="send-action-btn composer-followup-send-btn"
                    disabled={submissionDisabled}
                    onClick={() => (shouldQueueFollowUp ? onQueueMessage() : onSendMessage())}
                    aria-label={shouldQueueFollowUp ? "加入发送队列" : "发送后续引导"}
                    title={shouldQueueFollowUp ? "加入发送队列" : "发送后续引导"}
                  >
                    <SendIcon size={15} />
                  </button>
                )}
                <button
                  type="button"
                  className="stop-action-btn"
                  onClick={onInterruptTurn}
                  aria-label="停止当前任务"
                  title="停止当前任务"
                >
                  <StopIcon size={12} />
                </button>
              </>
            ) : !cloudActive && !hasDraftContent ? (
              <button
                type="button"
                className={`composer-voice-mode-btn ${isDictating ? "dictating" : ""}`}
                disabled={isTranscribing}
                onClick={() => void toggleDictation()}
                aria-pressed={isDictating}
                aria-label={isDictating ? "停止语音听写" : "语音输入（点击开始语音听写；实时语音暂未接入）"}
                title={isDictating ? "停止语音听写" : "开始语音听写（实时语音对话暂未接入）"}
                data-tooltip={isDictating ? "停止语音听写" : "开始语音听写"}
              >
                <VoiceWaveIcon size={16} />
              </button>
            ) : (
              <button
                type="button"
                className="send-action-btn"
                disabled={cloudActive ? !homeCloud?.canSend : submissionDisabled || !hasDraftContent}
                onClick={() => onSendMessage()}
                aria-label="发送消息"
                title={composerEnterBehavior === "cmdAlways" || (composerEnterBehavior === "cmdIfMultiline" && promptInput.includes("\n")) ? "发送 (Ctrl+Enter)" : "发送 (Enter)"}
                data-tooltip="发送消息"
                data-tooltip-shortcut={composerEnterBehavior === "cmdAlways" || (composerEnterBehavior === "cmdIfMultiline" && promptInput.includes("\n")) ? "Ctrl+Enter" : "Enter"}
              >
                <SendIcon size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
