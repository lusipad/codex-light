import { CloudPreferencesSettings } from "./CloudPreferencesSettings";
import { CloudEnvironmentsView, type OpenCloudDraft } from "./CloudEnvironmentsView";
import { PetsSettings } from "./PetsSettings";
import type { PetPreferencesState } from "../petPreferences";
import { ComputerUseSettings, AppshotsSettings, BrowserUseSettings } from "./ControlCapabilitySettings";
import { VoiceSettings } from "./VoiceSettings";
import { ArchiveView, type ArchiveViewProps } from "./ArchiveView";
import { useArchivedCloudTasks } from "../archiveCloudTasks";
import { useArchivedDurableChats } from "../archiveDurableChats";
import { useArchivedConversations } from "../archiveConversations";
import { StorageSettings } from "./StorageSettings";
import { ImportSettings } from "./ImportSettings";
import type { ExternalImportsState } from "../externalImport";
import { CodeReviewSettings } from "./CodeReviewSettings";
import type { CodeReviewPreferencesState } from "../reviewPreferences";
import { WorktreeSettings } from "./WorktreeSettings";
import { WorktreeInventory } from "./WorktreeInventory";
import { LocalEnvironmentSettings } from "./LocalEnvironmentSettings";
import type { EnvironmentActionRunRequest } from "../environmentActions";
import { GitSettings } from "./GitSettings";
import type { GitPreferencesState } from "../gitPreferences";
import { HooksSettings } from "./HooksSettings";
import { GatewaysSettings } from "./GatewaysSettings";
import type { TemporaryCustomModelProvider } from "../modelProviders";
import type { HookSourceSelection } from "../hooksSettingsModel";
import type { PluginDetail } from "../plugins";
import { SkillsMcpView, type PluginDirectoryNavigation } from "./SkillsMcpView";
import { parsePluginManagementLocation } from "../pluginManagementLocation";
import { RemoteConnectionsSettings } from "./RemoteConnectionsSettings";
import { ProfileSettings } from "./ProfileSettings";
import { PersonalizationSettings } from "./PersonalizationSettings";
import { AgentSettings } from "./AgentSettings";
import { NotificationSettings } from "./NotificationSettings";
import { AccountNotificationSettings } from "./AccountNotificationSettings";
import type { NotificationState } from "../notificationPreferences";
import { AppearanceSettings } from "./AppearanceSettings";
import { KeyboardShortcutsSettings } from "./KeyboardShortcutsSettings";
import type { KeyboardPreferencesState } from "../keyboardPreferences";
import type { AppearanceState } from "../appearancePreferences";
import { GeneralOpenPreferences, GeneralPermissionsSection, type BottomPanelLauncherPreference } from "./GeneralOpenPreferences";
import { GeneralPreferenceSelect } from "./GeneralPreferenceSelect";
import { SidebarResizeHandle } from "./SidebarResizeHandle";
import { SettingsNavIcon } from "./SettingsNavIcon";
import "./SettingsView.css";
import type { ComposerEnterBehavior, FollowUpMode } from "../composerPreferences";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Search, X, Settings } from "lucide-react";
import { isTauriRuntime, tauriInvoke } from "../bridge";
import { AccountSettings } from "./AccountSettings";
import { UsageSettings } from "./UsageSettings";
import {
  AppServerStatus,
  ConfirmBeforeCloseMode,
  GeneralAppLanguagePreference,
  GeneralConfirmBeforeClosePreference,
  GeneralDefaultFullViewPreference,
  ModelInfo,
  MainViewRoute,
  SettingsSectionSlug,
} from "../types";

const APP_LANGUAGE_PRESET_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "auto", label: "自动检测" },
  { value: "zh-CN", label: "简体中文" },
  { value: "en-US", label: "English" },
  { value: "zh-TW", label: "繁體中文（台灣）" },
  { value: "zh-HK", label: "繁體中文（香港）" },
  { value: "ja-JP", label: "日本語" },
  { value: "ko-KR", label: "한국어" },
  { value: "de-DE", label: "Deutsch" },
  { value: "fr-FR", label: "français (France)" },
  { value: "es-ES", label: "español (España)" },
  { value: "pt-BR", label: "português (Brasil)" },
  { value: "ru-RU", label: "русский" },
];

function formatCustomLocaleLabel(code: string): string {
  try {
    const names = new Intl.DisplayNames([code], { type: "language", languageDisplay: "standard" });
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

const CONFIRM_BEFORE_CLOSE_OPTIONS: ReadonlyArray<{ value: ConfirmBeforeCloseMode; label: string }> = [
  { value: "never", label: "从不" },
  { value: "keyboardOnly", label: "仅在使用“关闭”快捷键时" },
  { value: "always", label: "始终" },
];

const SETTINGS_NAV_GROUPS: Array<{
  groupTitle: string;
  items: Array<{ slug: SettingsSectionSlug; label: string; keywords: string }>;
}> = [
  {
    groupTitle: "个人资料",
    items: [
      { slug: "profile", label: "个人资料", keywords: "profile avatar username bio 个人 资料" },
    ],
  },
  {
    groupTitle: "账户",
    items: [
      { slug: "account", label: "账户", keywords: "account login logout email 账户 登录 退出 邮箱" },
      { slug: "usage", label: "使用情况和计费", keywords: "usage plan billing rate limit quota credits 用量 计划 额度 计费" },
    ],
  },
  {
    groupTitle: "应用",
    items: [
      { slug: "general-settings", label: "常规", keywords: "general editor permissions full access default permissions sandbox shell open target language locale confirm close full view persistent mode reasoning effort spell check 常规 权限 完整访问权限 默认权限 编辑器 应用语言 语言 关闭窗口 完整视图 持久模式 推理级别 拼写检查" },
      { slug: "appearance", label: "外观", keywords: "appearance theme font color focus completed responses 外观 主题 字体 颜色 聚焦" },
      { slug: "notifications", label: "通知", keywords: "notifications account ChatGPT 账户通知 desktop toast sound 本地通知 桌面通知 轮次完成 权限 问题 Dot 提示音" },
      { slug: "voice", label: "语音", keywords: "voice dictation microphone 语音 听写" },
      { slug: "agent", label: "配置", keywords: "agent model provider reasoning approval sandbox verbosity web_search instructions 模型 推理 审批 沙盒 指令" },
      { slug: "personalization", label: "个性化", keywords: "personalization tone instructions 个性化" },
      { slug: "pets", label: "迷你界面和智能伙伴", keywords: "pets companion mini widget 宠物 智能伙伴 迷你界面" },
      { slug: "keyboard-shortcuts", label: "键盘快捷键", keywords: "shortcuts keybindings hotkeys 快捷键" },
    ],
  },
  {
    groupTitle: "数据与隐私",
    items: [
      { slug: "import", label: "导入", keywords: "import cursor vscode windsurf claude 导入" },
      { slug: "archived-chats", label: "已归档的聊天", keywords: "archived chats history restore 归档" },
      { slug: "storage", label: "设备存储", keywords: "storage device disk cache worktree 存储 存储空间 设备存储 磁盘" },
    ],
  },
  {
    groupTitle: "集成",
    items: [
      { slug: "plugins-settings", label: "插件", keywords: "plugins marketplace auto update mcp servers 插件 技能 MCP 服务器" },
      { slug: "computer-use", label: "电脑操控", keywords: "computer use automation desktop any app 操控" },
      { slug: "appshots", label: "应用快照", keywords: "appshots screenshot window capture 快照 截屏" },
      { slug: "browser-use", label: "浏览器", keywords: "browser use cdp webmcp automation 浏览器" },
    ],
  },
  {
    groupTitle: "编码",
    items: [
      { slug: "hooks-settings", label: "钩子", keywords: "hooks hooks.json preToolUse postToolUse stop 运行 实时 生命周期 挂钩" },
      { slug: "gateways", label: "模型提供商", keywords: "gateways providers models openai api base url 模型 提供商 网关" },
      { slug: "connections", label: "连接", keywords: "connections remote ssh wsl remote control keep awake 连接 远程 设备 电脑 唤醒" },
      { slug: "cloud-settings", label: "云端偏好设置", keywords: "cloud preferences environments diff branch 云端" },
      { slug: "codex-cloud", label: "Codex 云端", keywords: "cloud environments personal vault 云端 环境 保险库" },
      { slug: "code-review", label: "代码审查", keywords: "code review pr mr diff severity 审查 评审" },
      { slug: "git-settings", label: "Git", keywords: "git branch prefix force lease pr" },
      { slug: "local-environments", label: "环境", keywords: "local environments default.toml run test 环境" },
      { slug: "worktrees", label: "Worktrees", keywords: "worktrees cleanup retention 隔离 工作树 根目录 快照 远程更新 自动删除 代码仓库规则 托管 保留" },
    ],
  },
];

export interface SettingsProfileSummary {
  displayName: string | null;
  pictureUrl: string | null;
  initials?: string | null;
  avatarColor?: "blue" | "purple" | "green" | "yellow" | "red" | "gray" | null;
}

export type WindowCloseBehavior = "minimizeToTray" | "minimize" | "exit";

export interface GeneralWindowCloseBehaviorPreference {
  behavior: WindowCloseBehavior;
  saving: boolean;
  error: string;
  onChange: (value: WindowCloseBehavior) => void;
}

export interface GeneralReasoningEffortsPreference {
  enabledEfforts: string[];
  saving: boolean;
  error: string;
  onChange: (next: string[]) => void;
}

export interface GeneralTogglePreference {
  enabled: boolean;
  saving: boolean;
  error: string;
  onChange: (value: boolean) => void;
}

interface SettingsViewProps {
  onOpenCloudDraft?: OpenCloudDraft;
  cloudEnvironmentFocusId?: string;
  profileSummary?: SettingsProfileSummary | null;
  onOpenProfile?: () => void;
  petPreferencesState: PetPreferencesState;
  archiveViewProps: ArchiveViewProps;
  notificationState: NotificationState;
  gitPreferencesState: GitPreferencesState;
  codeReviewPreferencesState: CodeReviewPreferencesState;
  externalImportsState: ExternalImportsState;
  keyboardState: KeyboardPreferencesState;
  appearanceState: AppearanceState;
  composerEnterBehavior: ComposerEnterBehavior;
  composerEnterSaving: boolean;
  composerEnterError: string | null;
  onSetComposerEnterBehavior: (value: ComposerEnterBehavior) => void;
  followUp: { mode: FollowUpMode; saving: boolean; error: string; onChange: (value: FollowUpMode) => void };
  contextUsage: { visible: boolean; saving: boolean; error: string; onChange: (value: boolean) => void };
  appLanguage?: GeneralAppLanguagePreference;
  confirmBeforeClose?: GeneralConfirmBeforeClosePreference;
  windowCloseBehavior?: GeneralWindowCloseBehaviorPreference;
  defaultFullView?: GeneralDefaultFullViewPreference;
  reasoningEfforts?: GeneralReasoningEffortsPreference;
  composerSpellCheck?: GeneralTogglePreference;
  focusCompletedResponses?: GeneralTogglePreference;
  collapseTestFiles?: GeneralTogglePreference;
  temporaryModelProviderId?: string | null;
  temporaryCustomModelProviders?: TemporaryCustomModelProvider[];
  onSelectTemporaryModelProvider?: (providerId: string | null) => void;
  onCreateTemporaryModelProvider?: () => void;
  onEditTemporaryModelProvider?: (providerId: string) => void;
  onDeleteTemporaryModelProvider?: (providerId: string) => void;
  bottomPanelLauncher?: BottomPanelLauncherPreference;
  appServerStatus: AppServerStatus;
  models: ModelInfo[];
  activeWorkspaceRoot?: string;
  workspaceRoots?: string[];
  environmentProjects?: { path: string; name: string }[];
  onAddEnvironmentProject?: () => void;
  accountIdentity?: string;
  onAccountChanged?: () => void;
  onNavigationGuardChange?: (guard: ((action: () => void) => boolean) | null) => void;
  onPluginNavigationChange?: (navigation: PluginDirectoryNavigation | null) => void;
  initialSection?: SettingsSectionSlug;
  petVisible?: boolean;
  desktopPetWindowVisible?: boolean;
  onTogglePetVisible: (visible: boolean) => void;
  onRestartAppServer: (customCliPath?: string) => void | Promise<unknown>;
  onConfigUpdated: () => void;
  onNavigateRoute?: (route: MainViewRoute) => void;
  onNotify?: (message: string, type?: "success" | "error") => void;
  onOpenPluginDirectoryDetail?: (detail: PluginDetail | string) => void;
  onOpenPluginMarketplace?: (marketplaceName: string) => void;
  onOpenLibraryStorage?: (tab: "all" | "images") => void;
  onRunEnvironmentCommand: (cwd: string, command: string) => void;
  environmentTarget?: { id: string; cwd: string; configPath: string | null; edit?: boolean };
  onRunEnvironmentAction?: (request: EnvironmentActionRunRequest) => Promise<void>;
  onNewChatInWorktree?: (worktreePath: string) => void;
  onRetryAppshotsEntry?: () => void;
  hooksInitialSelection?: HookSourceSelection | null;
  onClearHooksInitialSelection?: () => void;
  onOpenHooksSettings?: (selection?: HookSourceSelection | null) => void;
  installedPluginsSummary?: Array<{ id: string; displayName: string; logoPath?: string | null; logoDarkPath?: string | null }>;
  projectRootLabels?: Record<string, string>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onOpenCloudDraft,
  cloudEnvironmentFocusId,
  profileSummary,
  onOpenProfile,
  petPreferencesState,
  archiveViewProps,
  onRunEnvironmentCommand, environmentTarget, onRunEnvironmentAction,
  notificationState,
  gitPreferencesState,
  codeReviewPreferencesState,
  externalImportsState,
  keyboardState,
  appearanceState,
  composerEnterBehavior, composerEnterSaving, composerEnterError, onSetComposerEnterBehavior, followUp, contextUsage,
  appLanguage,
  confirmBeforeClose,
  windowCloseBehavior,
  defaultFullView,
  reasoningEfforts,
  composerSpellCheck,
  focusCompletedResponses,
  collapseTestFiles,
  temporaryModelProviderId,
  temporaryCustomModelProviders,
  onSelectTemporaryModelProvider,
  onCreateTemporaryModelProvider,
  onEditTemporaryModelProvider,
  onDeleteTemporaryModelProvider,
  bottomPanelLauncher,
  appServerStatus,
  activeWorkspaceRoot = "",
  workspaceRoots,
  environmentProjects,
  onAddEnvironmentProject,
  accountIdentity,
  onAccountChanged,
  onNavigationGuardChange,
  onPluginNavigationChange,
  initialSection = "general-settings",
  petVisible = false,
  desktopPetWindowVisible,
  onTogglePetVisible,
  onRestartAppServer,
  onConfigUpdated,
  onNavigateRoute,
  onOpenPluginMarketplace,
  onOpenPluginDirectoryDetail,
  onNotify,
  onOpenLibraryStorage,
  onNewChatInWorktree,
  onRetryAppshotsEntry,
  hooksInitialSelection,
  onClearHooksInitialSelection,
  onOpenHooksSettings,
  installedPluginsSummary,
  projectRootLabels,
}) => {
  const [activeSection, commitActiveSection] =
    useState<SettingsSectionSlug>(
      initialSection === "providers-models"
        ? "gateways"
        : initialSection === "experimental"
          ? "agent"
          : initialSection === "mcp-settings" || initialSection === "skills-settings"
            ? "plugins-settings"
            : initialSection
    );
  const searchInputRef = useRef<HTMLInputElement>(null);
  const navGroupsRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const activeSectionRef = useRef(activeSection);
  activeSectionRef.current = activeSection;
  const personalizationNavigationGuardRef = useRef<((action: () => void) => boolean) | null>(null);
  const settingsGuardsRef = useRef<Record<"personalization" | "account" | "profile" | "mcp" | "plugins" | "environments", ((action: () => void) => boolean) | null>>({ personalization: null, account: null, profile: null, mcp: null, plugins: null, environments: null });
  const publishSettingsGuard = useCallback(() => {
    const guards = Object.values(settingsGuardsRef.current).filter((guard): guard is (action: () => void) => boolean => guard !== null);
    const combined = guards.length === 1 ? guards[0] : guards.length ? (action: () => void) => guards.every(guard => guard(action)) : null;
    personalizationNavigationGuardRef.current = combined;
    onNavigationGuardChange?.(combined);
  }, [onNavigationGuardChange]);
  const registerPersonalizationNavigationGuard = useCallback((guard: ((action: () => void) => boolean) | null) => {
    settingsGuardsRef.current.personalization = guard; publishSettingsGuard();
  }, [publishSettingsGuard]);
  const registerAccountNavigationGuard = useCallback((guard: ((action: () => void) => boolean) | null) => {
    settingsGuardsRef.current.account = guard; publishSettingsGuard();
  }, [publishSettingsGuard]);
  const registerProfileNavigationGuard = useCallback((guard: ((action: () => void) => boolean) | null) => {
    settingsGuardsRef.current.profile = guard; publishSettingsGuard();
  }, [publishSettingsGuard]);
  const registerMcpNavigationGuard = useCallback((guard: ((action: () => void) => boolean) | null) => {
    settingsGuardsRef.current.mcp = guard; publishSettingsGuard();
  }, [publishSettingsGuard]);
  const registerPluginNavigationGuard = useCallback((guard: ((action: () => void) => boolean) | null) => {
    settingsGuardsRef.current.plugins = guard; publishSettingsGuard();
  }, [publishSettingsGuard]);
  const registerEnvironmentNavigationGuard = useCallback((guard: ((action: () => void) => boolean) | null) => {
    settingsGuardsRef.current.environments = guard; publishSettingsGuard();
  }, [publishSettingsGuard]);
  const setActiveSection = useCallback((section: SettingsSectionSlug) => {
    if (section === activeSectionRef.current) return;
    const apply = () => {
      if (section !== "plugins-settings" && parsePluginManagementLocation(window.location.href)) {
        const url = new URL(window.location.href); url.pathname = "/";
        for (const key of ["hostId", "tab", "pluginName", "marketplacePath", "remoteMarketplaceName", "mode", "breadcrumb", "linkId"]) url.searchParams.delete(key);
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
      }
      activeSectionRef.current = section; commitActiveSection(section);
    };
    if (personalizationNavigationGuardRef.current?.(apply) === false) return;
    apply();
  }, []);
  const handleNavSectionClick = useCallback((section: SettingsSectionSlug) => {
    if (section === "profile" && onOpenProfile) {
      if (personalizationNavigationGuardRef.current?.(onOpenProfile) === false) return;
      onOpenProfile();
      return;
    }
    if (section === activeSectionRef.current) {
      if (section === "plugins-settings") {
        const currentLocation = parsePluginManagementLocation(window.location.href);
        const isSubRoute = currentLocation
          ? currentLocation.kind !== "root"
          : /^\/settings\/plugins-settings\//.test(new URL(window.location.href).pathname);
        if (isSubRoute) {
          const resetToRoot = () => {
            window.history.replaceState(window.history.state, "", "/settings/plugins-settings");
            if (typeof window.dispatchEvent === "function") {
              const event = typeof PopStateEvent === "function"
                ? new PopStateEvent("popstate", { state: window.history.state })
                : typeof Event === "function"
                  ? new Event("popstate")
                  : null;
              if (event) window.dispatchEvent(event);
            }
            if (contentRef.current) contentRef.current.scrollTop = 0;
          };
          if (personalizationNavigationGuardRef.current?.(resetToRoot) === false) return;
          resetToRoot();
        }
      }
      return;
    }
    setActiveSection(section);
  }, [onOpenProfile, setActiveSection]);
  const connectionIdentity = JSON.stringify([appServerStatus.connected, appServerStatus.binaryPath, appServerStatus.appServerVersion, appServerStatus.userAgent]);
  const archivedCloudTasks = useArchivedCloudTasks({ enabled: activeSection === "archived-chats",
    scope: JSON.stringify([connectionIdentity, accountIdentity]), connected: appServerStatus.connected });
  const archivedConversations = useArchivedConversations({ enabled: activeSection === "archived-chats",
    scope: JSON.stringify([connectionIdentity, accountIdentity]), connected: appServerStatus.connected });
  const archivedDurableChats = useArchivedDurableChats({ enabled: activeSection === "archived-chats",
    scope: JSON.stringify([connectionIdentity, accountIdentity]), connected: appServerStatus.connected });
  const [navSearch, setNavSearch] = useState("");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [pendingHooksSelection, setPendingHooksSelection] = useState<HookSourceSelection | null>(null);
  const [pendingPluginDetailId, setPendingPluginDetailId] = useState<string | null>(null);
  const [pendingPluginTab, setPendingPluginTab] = useState<"mcp" | "skills" | null>(() =>
    initialSection === "mcp-settings" ? "mcp" : initialSection === "skills-settings" ? "skills" : null
  );
  const [profileAvatarErrorUrl, setProfileAvatarErrorUrl] = useState<string | null>(null);
  const [profileAvatarLoadedUrl, setProfileAvatarLoadedUrl] = useState<string | null>(null);
  const profileAvatarImgRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (hooksInitialSelection) setPendingHooksSelection(null);
  }, [hooksInitialSelection]);
  const effectiveHooksSelection = pendingHooksSelection ?? hooksInitialSelection ?? null;
  const handleClearHooksSelection = useCallback(() => {
    setPendingHooksSelection(null);
    onClearHooksInitialSelection?.();
  }, [onClearHooksInitialSelection]);
  const handleOpenHooksSettings = useCallback((selection?: HookSourceSelection | null) => {
    const target = selection ?? null;
    const apply = () => {
      setPendingHooksSelection(target);
      onOpenHooksSettings?.(target);
      if (activeSectionRef.current !== "hooks-settings") {
        if (parsePluginManagementLocation(window.location.href)) {
          const url = new URL(window.location.href); url.pathname = "/";
          for (const key of ["hostId", "tab", "pluginName", "marketplacePath", "remoteMarketplaceName", "mode", "breadcrumb", "linkId"]) url.searchParams.delete(key);
          window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
        }
        activeSectionRef.current = "hooks-settings";
        commitActiveSection("hooks-settings");
      }
    };
    if (activeSectionRef.current !== "hooks-settings" && personalizationNavigationGuardRef.current?.(apply) === false) return;
    apply();
  }, [onOpenHooksSettings]);
  const handleOpenPluginDetailFromHooks = useCallback((pluginId: string) => {
    setPendingPluginDetailId(pluginId);
    setActiveSection("plugins-settings");
  }, [setActiveSection]);
  const handleOpenPluginTabSettings = useCallback((tab: "mcp" | "skills") => {
    const queryTab = tab === "mcp" ? "mcps" : "skills";
    const apply = () => {
      setPendingPluginTab(tab);
      if (typeof window !== "undefined" && window.history?.replaceState) {
        window.history.replaceState(window.history.state, "", `/settings/plugins-settings?tab=${queryTab}`);
        if (typeof window.dispatchEvent === "function") {
          const event = typeof PopStateEvent === "function"
            ? new PopStateEvent("popstate", { state: window.history.state })
            : typeof Event === "function"
              ? new Event("popstate")
              : null;
          if (event) window.dispatchEvent(event);
        }
      }
      if (activeSectionRef.current !== "plugins-settings") {
        activeSectionRef.current = "plugins-settings";
        commitActiveSection("plugins-settings");
      }
    };
    if (activeSectionRef.current !== "plugins-settings" && personalizationNavigationGuardRef.current?.(apply) === false) return;
    apply();
  }, []);
  const handleOpenMcpSettings = useCallback(() => handleOpenPluginTabSettings("mcp"), [handleOpenPluginTabSettings]);
  const handleOpenSkillsSettings = useCallback(() => handleOpenPluginTabSettings("skills"), [handleOpenPluginTabSettings]);
  const resolvedProjectRootLabels = useMemo(() => {
    const labels: Record<string, string> = {};
    if (environmentProjects) {
      for (const project of environmentProjects) {
        if (project.path && project.name) labels[project.path] = project.name;
      }
    }
    if (projectRootLabels) {
      Object.assign(labels, projectRootLabels);
    }
    return labels;
  }, [environmentProjects, projectRootLabels]);
  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
    setErrorBanner(null);
  }, [activeSection]);
  useEffect(() => {
    if (activeSection === "plugins-settings" && !parsePluginManagementLocation(window.location.href)) {
      window.history.replaceState(
        window.history.state,
        "",
        pendingPluginTab === "mcp"
          ? "/settings/plugins-settings?tab=mcps"
          : pendingPluginTab === "skills"
            ? "/settings/plugins-settings?tab=skills"
            : "/settings/plugins-settings"
      );
    }
  }, [activeSection, pendingPluginTab]);
  useEffect(() => {
    if (initialSection === "mcp-settings") {
      handleOpenMcpSettings();
      return;
    }
    if (initialSection === "skills-settings") {
      handleOpenSkillsSettings();
      return;
    }
    if (initialSection) {
      setActiveSection(initialSection === "providers-models" ? "gateways" : initialSection === "experimental" ? "agent" : initialSection);
    }
  }, [initialSection, handleOpenMcpSettings, handleOpenSkillsSettings, setActiveSection]);

  const appLanguageValue = appLanguage?.localeOverride ?? "auto";
  const appLanguageOptions = useMemo(() => {
    const base = APP_LANGUAGE_PRESET_OPTIONS.slice();
    if (appLanguageValue !== "auto" && !base.some((option) => option.value === appLanguageValue)) {
      base.push({ value: appLanguageValue, label: formatCustomLocaleLabel(appLanguageValue) });
    }
    return base;
  }, [appLanguageValue]);
  const confirmBeforeCloseMode: ConfirmBeforeCloseMode = confirmBeforeClose?.mode ?? "keyboardOnly";

  const profileDisplayName = profileSummary?.displayName?.trim() || "";
  const profileAvatarUrl = profileSummary?.pictureUrl && profileAvatarErrorUrl !== profileSummary.pictureUrl
    ? profileSummary.pictureUrl
    : null;
  const profileAvatarLoaded = Boolean(profileAvatarUrl && profileAvatarLoadedUrl === profileAvatarUrl);
  useEffect(() => {
    if (!profileAvatarUrl) return;
    const img = profileAvatarImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setProfileAvatarLoadedUrl(profileAvatarUrl);
    }
  }, [profileAvatarUrl]);

  const filteredNavGroups = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return SETTINGS_NAV_GROUPS;
    return SETTINGS_NAV_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter(
        (it) =>
          it.label.toLowerCase().includes(q) ||
          it.keywords.toLowerCase().includes(q) ||
          (it.slug === "profile" && profileDisplayName.toLowerCase().includes(q))
      ),
    })).filter((g) => g.items.length > 0);
  }, [navSearch, profileDisplayName]);

  return (
    <div className="settings-center-shell" data-settings-panel="true" onKeyDown={event => {
      if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "f") {
        event.preventDefault();
        event.stopPropagation();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    }}>
      {/* Settings navigation uses the official 26.1120 6-group hierarchy for existing routes. */}
      <aside className="settings-left-nav" aria-label="设置">
        <SidebarResizeHandle contextual onError={onNotify} />
        <h1 className="settings-nav-title">设置</h1>
        <div className="settings-search-box">
          <Search size={14} aria-hidden="true" />
          <input
            id="settings-search"
            type="text"
            role="searchbox"
            ref={searchInputRef}
            autoFocus
            aria-label="搜索设置"
            placeholder="搜索"
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229 || event.nativeEvent.keyCode === 229) return;
              if (event.key === "Escape") {
                if (navSearch !== "") {
                  event.preventDefault();
                  event.stopPropagation();
                  setNavSearch("");
                }
                return;
              }
              if (event.key === "ArrowDown") {
                event.preventDefault();
                const first = navGroupsRef.current?.querySelector<HTMLButtonElement>("button[data-settings-panel-slug]")
                  ?? event.currentTarget.closest?.(".settings-left-nav")?.querySelector<HTMLButtonElement>("button[data-settings-panel-slug]");
                first?.focus();
                return;
              }
              if (event.key === "Enter" && navSearch.trim() !== "") {
                event.preventDefault();
                const first = navGroupsRef.current?.querySelector<HTMLButtonElement>("button[data-settings-panel-slug]")
                  ?? event.currentTarget.closest?.(".settings-left-nav")?.querySelector<HTMLButtonElement>("button[data-settings-panel-slug]");
                first?.click();
              }
            }}
          />
          {navSearch && <button type="button" aria-label="清除设置搜索" onClick={() => {
            setNavSearch("");
            searchInputRef.current?.focus();
          }}><X size={13} aria-hidden="true" /></button>}
        </div>

        <div className="settings-nav-groups" ref={navGroupsRef} onKeyDown={event => {
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          const current = (event.target as HTMLElement).closest<HTMLButtonElement>("button[data-settings-panel-slug]");
          if (!current) return;
          event.preventDefault();
          const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-settings-panel-slug]"));
          const next = buttons[buttons.indexOf(current) + (event.key === "ArrowDown" ? 1 : -1)];
          next?.focus();
          next?.click();
        }}>
          {filteredNavGroups.map((group) => (
            <div key={group.groupTitle} className="settings-nav-group">
              <div className="settings-nav-group-title">{group.groupTitle}</div>
              {group.items.map((item) => {
                const isProfileItem = item.slug === "profile";
                const itemLabel = isProfileItem && profileDisplayName ? profileDisplayName : item.label;
                return (
                <button
                  key={item.slug}
                  data-settings-panel-slug={item.slug}
                  type="button"
                  title={itemLabel}
                  aria-label={isProfileItem && profileDisplayName ? `${profileDisplayName}的个人资料` : undefined}
                  className={`settings-nav-item ${
                    activeSection === item.slug ? "active" : ""
                  }`}
                  aria-current={activeSection === item.slug ? "page" : undefined}
                  onClick={() => handleNavSectionClick(item.slug)}
                >
                  {isProfileItem ? (
                    <>
                      <span
                        className="settings-nav-profile-badge"
                        data-avatar-color={profileSummary?.avatarColor ?? undefined}
                      >
                        {profileSummary?.initials ? (
                          <span className="settings-nav-profile-initials" aria-hidden="true">
                            {profileSummary.initials}
                          </span>
                        ) : (
                          <SettingsNavIcon slug={item.slug} active={activeSection === item.slug} fallback={Settings} />
                        )}
                        {profileAvatarUrl && (
                          <img
                            ref={profileAvatarImgRef}
                            src={profileAvatarUrl}
                            alt=""
                            className="settings-nav-profile-avatar-img"
                            data-loaded={profileAvatarLoaded ? "true" : "false"}
                            onLoad={() => setProfileAvatarLoadedUrl(profileAvatarUrl)}
                            onError={() => {
                              setProfileAvatarErrorUrl(profileAvatarUrl);
                              setProfileAvatarLoadedUrl(null);
                            }}
                          />
                        )}
                      </span>
                      <span>{itemLabel}</span>
                      <span className="settings-nav-external-arrow" aria-hidden="true">
                        <ArrowUpRight size={13} />
                      </span>
                    </>
                  ) : (
                    <>
                      <SettingsNavIcon slug={item.slug} active={activeSection === item.slug} fallback={Settings} />
                      <span>{item.label}</span>
                    </>
                  )}
                </button>
                );
              })}
            </div>
          ))}
          {filteredNavGroups.length === 0 && <p className="settings-search-empty" role="status">未找到结果</p>}
        </div>
      </aside>

      {/* Right Content Pane */}
      <div className="settings-right-content" ref={contentRef}>
        {activeSection !== "codex-cloud" && activeSection !== "plugins-settings" && activeSection !== "appshots" && activeSection !== "keyboard-shortcuts" && activeSection !== "profile" && activeSection !== "connections" && <div className="panel-page-header">
          <div>
            <h1>
              {SETTINGS_NAV_GROUPS.flatMap((g) => g.items).find(
                (i) => i.slug === activeSection
              )?.label || "设置"}
            </h1>
            {activeSection === "account" && <p className="card-subtitle-desc">查看你的账户详情</p>}
            {activeSection === "usage" && <p className="card-subtitle-desc">跟踪你的使用情况并查看限额</p>}
            {activeSection === "general-settings" && <p className="card-subtitle-desc">设置应用语言和其他偏好</p>}
            {activeSection === "appearance" && <p className="card-subtitle-desc">选择应用中显示的颜色和字体</p>}
            {activeSection === "notifications" && <p className="card-subtitle-desc">选择要接收的通知及接收方式</p>}
            {activeSection === "voice" && <p className="card-subtitle-desc">设置语音聊天和听写</p>}
            {activeSection === "personalization" && <p className="card-subtitle-desc">选择助手要记住的内容及其回复方式</p>}
            {activeSection === "pets" && <p className="card-subtitle-desc">选择一个智能伙伴，在应用中陪伴你</p>}
            {activeSection === "import" && <p className="card-subtitle-desc">将其他 AI 应用的设置、项目和聊天导入 Codex</p>}
            {activeSection === "archived-chats" && <p className="card-subtitle-desc">查找已归档的聊天，并恢复你想继续使用的聊天</p>}
            {activeSection === "storage" && <p className="card-subtitle-desc">查看此电脑的存储空间占用情况并管理本地文件</p>}
            {activeSection === "computer-use" && <p className="card-subtitle-desc">管理 ChatGPT 如何使用你电脑上的其他应用程序</p>}
            {activeSection === "browser-use" && <p className="card-subtitle-desc">管理你的 Browser Use 偏好设置和网站访问权限。</p>}
            {activeSection === "gateways" && <p className="card-subtitle-desc">将 ChatGPT 连接到模型提供商或网关。</p>}
            {activeSection === "cloud-settings" && <p className="card-subtitle-desc">为在云端运行的任务设置默认值</p>}
            {activeSection === "code-review" && <p className="card-subtitle-desc">选择 Codex 如何审查你的代码仓库中的变更</p>}
            {activeSection === "git-settings" && <p className="card-subtitle-desc">选择应用与你的 Git 代码仓库的交互方式</p>}
            {activeSection === "local-environments" && <p className="card-subtitle-desc">本地环境用于指导 ChatGPT 如何为项目设置工作树。</p>}
            {activeSection === "worktrees" && <p className="card-subtitle-desc">管理项目的独立工作副本</p>}
            {activeSection === "agent" && <p className="card-subtitle-desc">
              配置新聊天的权限、网页访问和智能体回复{" "}
              <a href="https://developers.openai.com/codex/config-basic" target="_blank" rel="noreferrer"
                onClick={event => {
                  if (isTauriRuntime()) {
                    event.preventDefault();
                    setErrorBanner(null);
                    void tauriInvoke("open_help_link", { target: "configuration" }).catch(error => setErrorBanner(`无法打开文档：${String(error)}`));
                  }
                }}>了解更多</a>
            </p>}
            {activeSection === "agent" && errorBanner && <p role="alert" className="error-banner">{errorBanner}</p>}
          </div>
        </div>}

        {activeSection === "general-settings" && (
          <div className="settings-scroll-container settings-general-content">
            <GeneralPermissionsSection
              cwd={activeWorkspaceRoot || undefined}
              accountIdentity={accountIdentity}
              onConfigUpdated={onConfigUpdated}
            />
            <section className="settings-general-group" aria-labelledby="general-preferences-heading">
              <h3 id="general-preferences-heading">常规</h3>
              <div className="settings-general-card">
                <GeneralOpenPreferences bottomPanelLauncher={bottomPanelLauncher} />
                <div className="settings-general-row">
                  <div className="settings-general-copy">
                    <label htmlFor="general-app-language">应用语言</label>
                    <p id="general-app-language-description">选择菜单和控件的显示语言</p>
                    {appLanguage?.error && <p role="alert">{appLanguage.error}</p>}
                  </div>
                  <div className="settings-general-control">
                    <GeneralPreferenceSelect
                      id="general-app-language"
                      label="应用语言"
                      value={appLanguageValue}
                      disabled={appLanguage?.saving ?? false}
                      options={appLanguageOptions}
                      onChange={value => appLanguage?.onChange(value === "auto" ? null : value)}
                    />
                  </div>
                </div>
                <div className="settings-general-row">
                  <div className="settings-general-copy">
                    <label htmlFor="general-confirm-before-close">关闭窗口前确认</label>
                    {confirmBeforeClose?.error ? (
                      <p role="alert">{confirmBeforeClose.error}</p>
                    ) : confirmBeforeCloseMode === "keyboardOnly" ? (
                      <p id="general-confirm-before-close-description">在按下关闭标签页快捷键将关闭窗口时显示警告</p>
                    ) : (
                      <p id="general-confirm-before-close-description">
                        选择何时在关闭窗口前显示警告。只有设置为“始终”时，按 Alt+F4 或点击关闭按钮才会显示警告。
                      </p>
                    )}
                  </div>
                  <div className="settings-general-control">
                    <GeneralPreferenceSelect
                      id="general-confirm-before-close"
                      label="关闭窗口前确认"
                      value={confirmBeforeCloseMode}
                      disabled={confirmBeforeClose?.saving ?? false}
                      options={CONFIRM_BEFORE_CLOSE_OPTIONS.slice()}
                      onChange={value => confirmBeforeClose?.onChange(value as ConfirmBeforeCloseMode)}
                    />
                  </div>
                </div>
                {windowCloseBehavior && (
                  <div className="settings-general-row">
                    <div className="settings-general-copy">
                      <label htmlFor="general-window-close-behavior">点击关闭按钮时</label>
                      <p id="general-window-close-behavior-description">
                        选择点击主窗口右上角关闭按钮时的默认行为。可通过系统托盘图标或“文件 → 退出”彻底退出应用。
                      </p>
                      {windowCloseBehavior.error && <p role="alert">{windowCloseBehavior.error}</p>}
                    </div>
                    <div className="settings-general-control">
                      <GeneralPreferenceSelect
                        id="general-window-close-behavior"
                        label="点击关闭按钮时"
                        value={windowCloseBehavior.behavior}
                        disabled={windowCloseBehavior.saving}
                        options={[
                          { value: "minimizeToTray", label: "最小化到系统托盘" },
                          { value: "minimize", label: "最小化到任务栏" },
                          { value: "exit", label: "退出应用" },
                        ]}
                        onChange={value => windowCloseBehavior.onChange(value as WindowCloseBehavior)}
                      />
                    </div>
                  </div>
                )}
                <div className="settings-general-row">
                  <div className="settings-general-copy">
                    <label htmlFor="general-default-full-view">默认使用完整视图</label>
                    <p id="general-default-full-view-description">在新聊天中以完整视图打开内容标签页</p>
                    {defaultFullView?.error && <p role="alert">{defaultFullView.error}</p>}
                  </div>
                  <div className="settings-general-control">
                    <div className="bottom-panel-launcher-setting">
                      <label className="switch-control">
                        <input
                          id="general-default-full-view"
                          type="checkbox"
                          role="switch"
                          checked={defaultFullView?.enabled ?? false}
                          aria-label="默认使用完整视图"
                          aria-describedby="general-default-full-view-description"
                          disabled={defaultFullView?.saving ?? false}
                          onChange={event => defaultFullView?.onChange(event.target.checked)}
                        />
                        <span className="switch-slider" aria-hidden="true" />
                      </label>
                    </div>
                  </div>
                </div>
                {reasoningEfforts && (
                  <>
                    <div className="settings-general-row">
                      <div className="settings-general-copy">
                        <label htmlFor="general-persistent-mode">持久模式</label>
                        <p id="general-persistent-mode-description">持续处理长时间运行的任务。你可能会更快达到使用限额。</p>
                        {reasoningEfforts.error && <p role="alert">{reasoningEfforts.error}</p>}
                      </div>
                      <div className="settings-general-control">
                        <div className="bottom-panel-launcher-setting">
                          <label className="switch-control">
                            <input
                              id="general-persistent-mode"
                              type="checkbox"
                              role="switch"
                              checked={reasoningEfforts.enabledEfforts.includes("persistent")}
                              aria-label="持久模式"
                              aria-describedby="general-persistent-mode-description"
                              disabled={reasoningEfforts.saving}
                              onChange={event => {
                                const has = reasoningEfforts.enabledEfforts.includes("persistent");
                                const next = event.target.checked
                                  ? has
                                    ? reasoningEfforts.enabledEfforts
                                    : [...reasoningEfforts.enabledEfforts, "persistent"]
                                  : reasoningEfforts.enabledEfforts.filter(e => e !== "persistent");
                                reasoningEfforts.onChange(next);
                              }}
                            />
                            <span className="switch-slider" aria-hidden="true" />
                          </label>
                        </div>
                      </div>
                    </div>
                    <div className="settings-general-row">
                      <div className="settings-general-copy">
                        <span id="general-available-reasoning-efforts-label">可用推理级别</span>
                        <p id="general-available-reasoning-efforts-description">选择要在模型选择器中显示的推理级别。可用级别因模型而异。</p>
                      </div>
                      <div className="settings-general-control">
                        <div
                          id="general-available-reasoning-efforts"
                          className="settings-effort-chips"
                          role="group"
                          aria-labelledby="general-available-reasoning-efforts-label"
                          aria-describedby="general-available-reasoning-efforts-description"
                        >
                          {([
                            ["minimal", "极低"],
                            ["low", "轻度"],
                            ["medium", "中"],
                            ["high", "高"],
                            ["xhigh", "极高"],
                            ["max", "Max"],
                            ["ultra", "Ultra"],
                            ["pro", "Pro"],
                          ] as const).map(([effortId, label]) => {
                            const active = reasoningEfforts.enabledEfforts.includes(effortId);
                            const nonPersistentCount = reasoningEfforts.enabledEfforts.filter(e => e !== "persistent").length;
                            const isLast = active && nonPersistentCount <= 1;
                            return (
                              <button
                                key={effortId}
                                type="button"
                                className={`settings-effort-chip${active ? " is-active" : ""}`}
                                aria-pressed={active}
                                disabled={reasoningEfforts.saving || isLast}
                                title={isLast ? "至少保留一个标准推理级别" : undefined}
                                onClick={() => {
                                  if (reasoningEfforts.saving || isLast) return;
                                  const next = active
                                    ? reasoningEfforts.enabledEfforts.filter(e => e !== effortId)
                                    : [...reasoningEfforts.enabledEfforts, effortId];
                                  reasoningEfforts.onChange(next);
                                }}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </section>
            <section className="settings-general-group" aria-labelledby="composer-preferences-heading">
              <h3 id="composer-preferences-heading">编辑器</h3>
              <div className="settings-general-card">
                <div className="settings-general-row">
                  <div className="settings-general-copy">
                    <label htmlFor="show-context-window-usage">显示上下文使用情况</label>
                    <p id="show-context-window-usage-description">查看当前聊天距离上下文上限还有多少空间</p>
                    {contextUsage.error && <p role="alert">{contextUsage.error}</p>}
                  </div>
                  <div className="settings-general-control">
                    <div className="bottom-panel-launcher-setting">
                      <label className="switch-control">
                        <input id="show-context-window-usage" type="checkbox" role="switch" checked={contextUsage.visible}
                          aria-label="在编辑器中显示上下文使用情况" aria-describedby="show-context-window-usage-description" disabled={contextUsage.saving}
                          onChange={event => contextUsage.onChange(event.target.checked)} />
                        <span className="switch-slider" aria-hidden="true" />
                      </label>
                    </div>
                  </div>
                </div>
                {composerSpellCheck && (
                  <div className="settings-general-row">
                    <div className="settings-general-copy">
                      <label htmlFor="general-composer-spell-check">拼写检查</label>
                      <p id="general-composer-spell-check-description">输入时为拼写错误的字词添加下划线</p>
                      {composerSpellCheck.error && <p role="alert">{composerSpellCheck.error}</p>}
                    </div>
                    <div className="settings-general-control">
                      <div className="bottom-panel-launcher-setting">
                        <label className="switch-control">
                          <input
                            id="general-composer-spell-check"
                            type="checkbox"
                            role="switch"
                            checked={composerSpellCheck.enabled}
                            aria-label="拼写检查"
                            aria-describedby="general-composer-spell-check-description"
                            disabled={composerSpellCheck.saving}
                            onChange={event => composerSpellCheck.onChange(event.target.checked)}
                          />
                          <span className="switch-slider" aria-hidden="true" />
                        </label>
                      </div>
                    </div>
                  </div>
                )}
                <div className="settings-general-row">
                  <div className="settings-general-copy">
                    <label htmlFor="composer-enter-behavior">发送快捷键</label>
                    <p>选择按 Enter 时是发送提示词还是换行</p>
                    {composerEnterError && <p role="alert">{composerEnterError}</p>}
                  </div>
                  <div className="settings-general-control">
                    <GeneralPreferenceSelect id="composer-enter-behavior" label="发送快捷键" value={composerEnterBehavior}
                      disabled={composerEnterSaving}
                      options={[
                        { value: "enter", label: "按 Enter 键" },
                        { value: "cmdIfMultiline", label: "Ctrl + Enter 用于多行提示" },
                        { value: "cmdAlways", label: "总是使用 Ctrl + Enter" },
                      ]}
                      onChange={value => onSetComposerEnterBehavior(value as ComposerEnterBehavior)} />
                  </div>
                </div>
                <div className="settings-general-row">
                  <div className="settings-general-copy">
                    <span id="follow-up-mode-label">后续消息处理方式</span>
                    <p id="follow-up-mode-description">在 Codex 运行时将后续消息加入队列，或引导当前运行。按 {composerEnterBehavior === "enter" ? "Ctrl + Enter" : "Ctrl + Shift + Enter"} 可对单条消息执行相反操作</p>
                    {followUp.error && <p role="alert">{followUp.error}</p>}
                  </div>
                  <div className="settings-general-control">
                    <div id="follow-up-mode" className="settings-general-segmented" role="group"
                      aria-labelledby="follow-up-mode-label" aria-describedby="follow-up-mode-description">
                      {([["queue", "排队"], ["steer", "引导"]] as const).map(([value, label]) =>
                        <button key={value} type="button" disabled={followUp.saving} aria-pressed={followUp.mode === value}
                          onClick={() => {
                            if (!followUp.saving && (followUp.mode !== value || followUp.error)) followUp.onChange(value);
                          }}>{label}</button>)}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {activeSection === "appearance" && (
          <div className="settings-scroll-container settings-appearance-content">
            <AppearanceSettings state={appearanceState} onNotify={onNotify} focusCompletedResponses={focusCompletedResponses} />
          </div>
        )}

        {/* Local config compatibility surface; Work preferences require their own account API. */}
        {activeSection === "agent" && (
          <AgentSettings
            cwd={activeWorkspaceRoot || undefined}
            accountIdentity={accountIdentity}
            connected={appServerStatus.connected}
            onConfigUpdated={onConfigUpdated}
          />
        )}

        {activeSection === "pets" && (
          <PetsSettings
            state={petPreferencesState}
            visible={petVisible}
            desktopWindowVisible={desktopPetWindowVisible}
            onSetVisible={onTogglePetVisible}
          />
        )}

        {/* SECTION: STORAGE */}
        {activeSection === "storage" && (
          <StorageSettings
            scope={JSON.stringify([connectionIdentity, accountIdentity])}
            onOpenLibrary={onOpenLibraryStorage}
            onOpenWorktreesSettings={() => setActiveSection("worktrees")}
            onOpenArchivedChats={() => setActiveSection("archived-chats")}
          />
        )}

        {/* SECTION: ARCHIVED CHATS */}
        {activeSection === "archived-chats" && (
          <div className="settings-scroll-container">
            <ArchiveView {...archiveViewProps} surface="settings" cloudArchive={archivedCloudTasks} conversationArchive={archivedConversations} durableArchive={archivedDurableChats} />
          </div>
        )}

        {/* SECTION: LOCAL ENVIRONMENTS */}
        {activeSection === "local-environments" && (
          <LocalEnvironmentSettings environmentTarget={environmentTarget} onRunEnvironmentAction={onRunEnvironmentAction} cwd={activeWorkspaceRoot} projects={environmentProjects} connectionIdentity={JSON.stringify([connectionIdentity, accountIdentity])} onNavigationGuardChange={registerEnvironmentNavigationGuard} onAddProject={onAddEnvironmentProject} onRunCommand={onRunEnvironmentCommand} />
        )}

        {/* SECTION: NOTIFICATIONS */}
        {activeSection === "notifications" && (
          <div className="settings-scroll-container settings-general-content">
            <NotificationSettings state={notificationState} />
            <AccountNotificationSettings scope={JSON.stringify([connectionIdentity, accountIdentity])} connected={appServerStatus.connected} onManageTasks={() => onNavigateRoute?.("scheduled")} />
          </div>
        )}

        {/* SECTION: KEYBOARD SHORTCUTS */}
        {activeSection === "keyboard-shortcuts" && <KeyboardShortcutsSettings state={keyboardState} />}

        {/* Remote Connections (SSH / WSL / Remote Control) aligned with official 26.1120.6357.0. */}
        {activeSection === "connections" && (
          <div className="settings-scroll-container">
            <RemoteConnectionsSettings
              connectionIdentity={JSON.stringify([connectionIdentity, accountIdentity])}
              accountIdentity={accountIdentity}
              connected={appServerStatus.connected}
              onNotify={onNotify}
            />
          </div>
        )}

        {/* ── SECTION 11: PLUGINS SETTINGS ── */}
        {activeSection === "plugins-settings" && (
          <div className="settings-scroll-container">
            <SkillsMcpView
              key={activeWorkspaceRoot}
              activeWorkspaceRoot={activeWorkspaceRoot}
              workspaceRoots={workspaceRoots}
              manageOnly
              connectionIdentity={JSON.stringify([connectionIdentity, accountIdentity])}
              onConfigUpdated={onConfigUpdated}
              onRestartAppServer={() => onRestartAppServer()}
              onNavigationGuardChange={registerPluginNavigationGuard}
              onNavigationChange={onPluginNavigationChange}
              onNotify={onNotify}
              onOpenPluginDirectoryDetail={onOpenPluginDirectoryDetail}
              onOpenPluginSettings={(section, hookSelection) => {
                if (section === "hooks-settings") {
                  handleOpenHooksSettings(hookSelection ?? null);
                } else if (section === "mcp-settings") {
                  handleOpenMcpSettings();
                } else if (section === "skills-settings") {
                  handleOpenSkillsSettings();
                } else {
                  setActiveSection(section);
                }
              }}
              initialActiveTab={pendingPluginTab}
              onConsumeInitialActiveTab={() => setPendingPluginTab(null)}
              initialPluginDetailId={pendingPluginDetailId}
              onConsumeInitialPluginDetailId={() => setPendingPluginDetailId(null)}
              onBrowseDirectory={(tab, marketplaceName) => marketplaceName
                ? onOpenPluginMarketplace?.(marketplaceName)
                : onNavigateRoute?.(tab === "skills" ? "skills" : "plugins")}
            />
          </div>
        )}

        {/* ── SECTION 15: HOOKS SETTINGS (生命周期挂钩 · hooks/list + 实时运行) ── */}
        {activeSection === "hooks-settings" && (
          <HooksSettings
            key={activeWorkspaceRoot}
            activeWorkspaceRoot={activeWorkspaceRoot}
            workspaceRoots={workspaceRoots}
            connectionIdentity={JSON.stringify([connectionIdentity, accountIdentity])}
            initialSelection={effectiveHooksSelection}
            onConsumeInitialSelection={handleClearHooksSelection}
            installedPlugins={installedPluginsSummary}
            projectRootLabels={resolvedProjectRootLabels}
            onOpenPluginDetail={handleOpenPluginDetailFromHooks}
            onOpenImportSettings={() => setActiveSection("import")}
            onNotify={onNotify}
          />
        )}

        {/* ── SECTION: GATEWAYS (模型提供商 · Official 433468) ── */}
        {activeSection === "gateways" && (
          <GatewaysSettings
            cwd={activeWorkspaceRoot || undefined}
            connected={appServerStatus.connected}
            temporaryProviderId={temporaryModelProviderId}
            temporaryCustomProviders={temporaryCustomModelProviders}
            onSelectTemporaryProvider={onSelectTemporaryModelProvider}
            onCreateTemporaryProvider={onCreateTemporaryModelProvider}
            onEditTemporaryProvider={onEditTemporaryModelProvider}
            onDeleteTemporaryProvider={onDeleteTemporaryModelProvider}
            onConfigUpdated={onConfigUpdated}
            onRestartAppServer={() => onRestartAppServer()}
            onNotify={onNotify}
          />
        )}

        {/* ── SECTION 16: GIT SETTINGS (Git 偏好) ── */}
        {activeSection === "git-settings" && <GitSettings state={gitPreferencesState} />}

        {/* ── SECTION 17: WORKTREES (工作树设置) ── */}
        {activeSection === "worktrees" && <>
          <WorktreeSettings workspaceRoots={workspaceRoots} onNotify={onNotify} />
          <WorktreeInventory key={JSON.stringify([connectionIdentity, accountIdentity])}
            workspaceRoots={workspaceRoots} onOpenThread={archiveViewProps.onSelectThread}
            onNewChatInWorktree={onNewChatInWorktree} onNotify={onNotify} />
        </>}

        {/* ── SECTION 18: VOICE (语音输入) ── */}
        {activeSection === "voice" && <VoiceSettings />}

        {/* ── SECTION 19: IMPORT (导入配置) ── */}
        {activeSection === "import" && (
          <ImportSettings
            state={externalImportsState}
            cwd={activeWorkspaceRoot}
            onOpenHooksSettings={() => handleOpenHooksSettings(null)}
          />
        )}

        {/* Keep instruction drafts across settings section navigation. */}
        <PersonalizationSettings active={activeSection === "personalization"} accountIdentity={accountIdentity}
          connectionIdentity={`${appServerStatus.connected}:${appServerStatus.binaryPath}:${appServerStatus.appServerVersion ?? ""}:${appServerStatus.userAgent ?? ""}`}
          onNavigationGuardChange={registerPersonalizationNavigationGuard} />

        {activeSection === "account" && <AccountSettings active accountIdentity={accountIdentity}
          connectionIdentity={connectionIdentity} onAccountChanged={onAccountChanged} onNavigationGuardChange={registerAccountNavigationGuard} />}
        {activeSection === "usage" && <UsageSettings accountIdentity={accountIdentity} connectionIdentity={connectionIdentity} />}
        {/* Profile writes require the authenticated account service. */}
        {activeSection === "profile" && (
          <ProfileSettings
            accountIdentity={accountIdentity}
            connectionIdentity={connectionIdentity}
            onNavigationGuardChange={registerProfileNavigationGuard}
            onOpenPlugins={() => onNavigateRoute?.("plugins")}
            onOpenSites={() => onNavigateRoute?.("sites")}
            onOpenSkills={() => onNavigateRoute?.("skills")}
          />
        )}

        {/* ── SECTION: CODE REVIEW (代码审查) ── */}
        {activeSection === "code-review" && <CodeReviewSettings state={codeReviewPreferencesState} providerScope={JSON.stringify([connectionIdentity, accountIdentity])} collapseTestFiles={collapseTestFiles} />}

        {activeSection === "computer-use" && <ComputerUseSettings onManagePlugins={() => setActiveSection("plugins-settings")} />}
        {activeSection === "appshots" && <AppshotsSettings scope={JSON.stringify([connectionIdentity, accountIdentity])} connected={appServerStatus.connected} onError={message => onNotify?.(message, "error")} onRetryEntry={onRetryAppshotsEntry} />}
        {activeSection === "browser-use" && <BrowserUseSettings />}

        {activeSection === "cloud-settings" && <CloudPreferencesSettings />}
        {activeSection === "codex-cloud" && <div className="settings-scroll-container"><CloudEnvironmentsView embedded onOpenDraft={onOpenCloudDraft} returnFocusId={cloudEnvironmentFocusId} /></div>}

      </div>
    </div>
  );
};
