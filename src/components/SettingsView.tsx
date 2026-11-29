import { CloudPreferencesSettings } from "./CloudPreferencesSettings";
import { CloudEnvironmentsView, type OpenCloudDraft } from "./CloudEnvironmentsView";
import { PetsSettings } from "./PetsSettings";
import type { PetPreferencesState } from "../petPreferences";
import { ComputerUseSettings, AppshotsSettings, BrowserUseSettings } from "./ControlCapabilitySettings";
import { VoiceSettings } from "./VoiceSettings";
import { ExperimentalFeatures } from "./ExperimentalFeatures";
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
import type { PluginDetail } from "../plugins";
import { SkillsMcpView, type PluginDirectoryNavigation } from "./SkillsMcpView";
import { parsePluginManagementLocation } from "../pluginManagementLocation";
import { McpSettings } from "./McpSettings";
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
      { slug: "general-settings", label: "常规", keywords: "general editor permissions full access default permissions sandbox shell open target language locale confirm close full view 常规 权限 完整访问权限 默认权限 编辑器 应用语言 语言 关闭窗口 完整视图" },
      { slug: "appearance", label: "外观", keywords: "appearance theme font color 外观 主题 字体 颜色" },
      { slug: "notifications", label: "通知", keywords: "notifications account ChatGPT 账户通知 desktop toast sound 本地通知 桌面通知 轮次完成 权限 问题 Dot 提示音" },
      { slug: "voice", label: "语音", keywords: "voice dictation microphone 语音 听写" },
      { slug: "agent", label: "配置", keywords: "agent model provider reasoning approval sandbox verbosity web_search instructions 模型 推理 审批 沙盒 指令" },
      { slug: "personalization", label: "个性化", keywords: "personalization tone instructions 个性化" },
      { slug: "pets", label: "虚拟宠物", keywords: "pets companion mini widget 宠物 智能伙伴" },
      { slug: "keyboard-shortcuts", label: "键盘快捷键", keywords: "shortcuts keybindings hotkeys 快捷键" },
    ],
  },
  {
    groupTitle: "数据与隐私",
    items: [
      { slug: "import", label: "导入", keywords: "import cursor vscode windsurf claude 导入" },
      { slug: "archived-chats", label: "已归档的聊天", keywords: "archived chats history restore 归档" },
      { slug: "storage", label: "存储空间", keywords: "storage disk cache worktree 存储 存储空间 磁盘" },
    ],
  },
  {
    groupTitle: "集成",
    items: [
      { slug: "plugins-settings", label: "插件", keywords: "plugins marketplace auto update 插件 技能" },
      { slug: "computer-use", label: "电脑操控", keywords: "computer use automation desktop any app 操控" },
      { slug: "appshots", label: "应用快照", keywords: "appshots screenshot window capture 快照 截屏" },
      { slug: "browser-use", label: "浏览器", keywords: "browser use cdp webmcp automation 浏览器" },
    ],
  },
  {
    groupTitle: "编码",
    items: [
      { slug: "hooks-settings", label: "钩子", keywords: "hooks hooks.json preToolUse postToolUse stop 运行 实时 生命周期 挂钩" },
      { slug: "connections", label: "连接", keywords: "connections mcp servers 连接" },
      { slug: "cloud-settings", label: "云端偏好设置", keywords: "cloud preferences environments diff branch 云端" },
      { slug: "codex-cloud", label: "Codex 云端", keywords: "cloud environments personal vault 云端 环境 保险库" },
      { slug: "code-review", label: "代码审查", keywords: "code review pr mr diff severity 审查 评审" },
      { slug: "git-settings", label: "Git", keywords: "git branch prefix force lease pr" },
      { slug: "local-environments", label: "环境", keywords: "local environments default.toml run test 环境" },
      { slug: "worktrees", label: "Worktrees", keywords: "worktrees cleanup retention 隔离 工作树" },
    ],
  },
];

interface SettingsViewProps {
  onOpenCloudDraft?: OpenCloudDraft;
  cloudEnvironmentFocusId?: string;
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
  defaultFullView?: GeneralDefaultFullViewPreference;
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
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onOpenCloudDraft,
  cloudEnvironmentFocusId,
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
  defaultFullView,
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
}) => {
  const [activeSection, commitActiveSection] =
    useState<SettingsSectionSlug>(initialSection === "providers-models" ? "agent" : initialSection === "experimental" ? "general-settings" : initialSection);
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
  }, [setActiveSection]);
  const connectionIdentity = JSON.stringify([appServerStatus.connected, appServerStatus.binaryPath, appServerStatus.appServerVersion, appServerStatus.userAgent]);
  const archivedCloudTasks = useArchivedCloudTasks({ enabled: activeSection === "archived-chats",
    scope: JSON.stringify([connectionIdentity, accountIdentity]), connected: appServerStatus.connected });
  const archivedConversations = useArchivedConversations({ enabled: activeSection === "archived-chats",
    scope: JSON.stringify([connectionIdentity, accountIdentity]), connected: appServerStatus.connected });
  const archivedDurableChats = useArchivedDurableChats({ enabled: activeSection === "archived-chats",
    scope: JSON.stringify([connectionIdentity, accountIdentity]), connected: appServerStatus.connected });
  const [navSearch, setNavSearch] = useState("");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
    setErrorBanner(null);
  }, [activeSection]);
  useEffect(() => {
    if (activeSection === "plugins-settings" && !parsePluginManagementLocation(window.location.href)) {
      window.history.replaceState(window.history.state, "", "/settings/plugins-settings");
    }
  }, [activeSection]);
  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection === "providers-models" ? "agent" : initialSection === "experimental" ? "general-settings" : initialSection);
    }
  }, [initialSection]);

  const appLanguageValue = appLanguage?.localeOverride ?? "auto";
  const appLanguageOptions = useMemo(() => {
    const base = APP_LANGUAGE_PRESET_OPTIONS.slice();
    if (appLanguageValue !== "auto" && !base.some((option) => option.value === appLanguageValue)) {
      base.push({ value: appLanguageValue, label: formatCustomLocaleLabel(appLanguageValue) });
    }
    return base;
  }, [appLanguageValue]);
  const confirmBeforeCloseMode: ConfirmBeforeCloseMode = confirmBeforeClose?.mode ?? "keyboardOnly";

  const filteredNavGroups = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return SETTINGS_NAV_GROUPS;
    return SETTINGS_NAV_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter(
        (it) =>
          it.label.toLowerCase().includes(q) ||
          it.keywords.toLowerCase().includes(q)
      ),
    })).filter((g) => g.items.length > 0);
  }, [navSearch]);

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
        <h2 className="settings-nav-title">设置</h2>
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
              {group.items.map((item) => (
                <button
                  key={item.slug}
                  data-settings-panel-slug={item.slug}
                  type="button"
                  title={item.label}
                  className={`settings-nav-item ${
                    activeSection === item.slug ? "active" : ""
                  }`}
                  aria-current={activeSection === item.slug ? "page" : undefined}
                  onClick={() => handleNavSectionClick(item.slug)}
                >
                  {item.slug === "profile" ? (
                    <>
                      <span className="settings-nav-profile-badge">
                        <SettingsNavIcon slug={item.slug} active={activeSection === item.slug} fallback={Settings} />
                      </span>
                      <span>{item.label}</span>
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
              ))}
            </div>
          ))}
          {filteredNavGroups.length === 0 && <p className="settings-search-empty" role="status">未找到结果</p>}
        </div>
      </aside>

      {/* Right Content Pane */}
      <div className="settings-right-content" ref={contentRef}>
        {activeSection !== "codex-cloud" && activeSection !== "plugins-settings" && activeSection !== "appshots" && activeSection !== "keyboard-shortcuts" && <div className="panel-page-header">
          <div>
            <h1>
              {activeSection === "storage" ? "存储空间" : SETTINGS_NAV_GROUPS.flatMap((g) => g.items).find(
                (i) => i.slug === activeSection
              )?.label || "设置"}
            </h1>
            {activeSection === "general-settings" && <p className="card-subtitle-desc">设置应用语言和其他偏好</p>}
            {activeSection === "notifications" && <p className="card-subtitle-desc">选择要接收的通知及接收方式</p>}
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
                    <p id="general-app-language-description">选择菜单和控件的显示语言（偏好会持久保存并同步；当前桌面界面文案为简体中文）</p>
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
              </div>
            </section>
            <section className="settings-general-group" aria-labelledby="composer-preferences-heading">
              <h3 id="composer-preferences-heading">编辑器</h3>
              <div className="settings-general-card">
                <div className="settings-general-row">
                  <div className="settings-general-copy">
                    <label htmlFor="show-context-window-usage">显示上下文窗口使用情况</label>
                    {contextUsage.error && <p role="alert">{contextUsage.error}</p>}
                  </div>
                  <div className="settings-general-control">
                    <div className="bottom-panel-launcher-setting">
                      <label className="switch-control">
                        <input id="show-context-window-usage" type="checkbox" role="switch" checked={contextUsage.visible}
                          aria-label="在编辑器中显示上下文窗口使用情况" disabled={contextUsage.saving}
                          onChange={event => contextUsage.onChange(event.target.checked)} />
                        <span className="switch-slider" aria-hidden="true" />
                      </label>
                    </div>
                  </div>
                </div>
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
            <ExperimentalFeatures connected={appServerStatus.connected} />
          </div>
        )}

        {activeSection === "appearance" && (
          <div className="settings-scroll-container settings-appearance-content">
            <AppearanceSettings state={appearanceState} onNotify={onNotify} />
          </div>
        )}

        {/* Local config compatibility surface; Work preferences require their own account API. */}
        {activeSection === "agent" && (
          <AgentSettings cwd={activeWorkspaceRoot || undefined} accountIdentity={accountIdentity} onConfigUpdated={onConfigUpdated} />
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
        {activeSection === "storage" && <StorageSettings scope={JSON.stringify([connectionIdentity, accountIdentity])} onOpenLibrary={onOpenLibraryStorage} />}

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

        {/* MCP settings use scoped protocol writes, independent from scalar settings. */}
        {activeSection === "connections" && <div className="settings-scroll-container">
          <McpSettings cwd={activeWorkspaceRoot || undefined} connectionIdentity={connectionIdentity}
            onConfigUpdated={onConfigUpdated} onRestartAppServer={() => onRestartAppServer()}
            onNavigationGuardChange={registerMcpNavigationGuard} />
        </div>}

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
              onOpenPluginSettings={setActiveSection}
              onBrowseDirectory={(tab, marketplaceName) => marketplaceName
                ? onOpenPluginMarketplace?.(marketplaceName)
                : onNavigateRoute?.(tab === "skills" ? "skills" : "plugins")}
            />
          </div>
        )}

        {/* ── SECTION 15: HOOKS SETTINGS (生命周期挂钩 · hooks/list + 实时运行) ── */}
        {activeSection === "hooks-settings" && (
          <HooksSettings key={activeWorkspaceRoot} activeWorkspaceRoot={activeWorkspaceRoot} workspaceRoots={workspaceRoots} connectionIdentity={JSON.stringify([connectionIdentity, accountIdentity])} />
        )}

        {/* ── SECTION 16: GIT SETTINGS (Git 偏好) ── */}
        {activeSection === "git-settings" && <GitSettings state={gitPreferencesState} />}

        {/* ── SECTION 17: WORKTREES (工作树设置) ── */}
        {activeSection === "worktrees" && <>
          <WorktreeSettings />
          <WorktreeInventory key={JSON.stringify([connectionIdentity, accountIdentity])}
            workspaceRoots={workspaceRoots} onOpenThread={archiveViewProps.onSelectThread}
            onNewChatInWorktree={onNewChatInWorktree} />
        </>}

        {/* ── SECTION 18: VOICE (语音输入) ── */}
        {activeSection === "voice" && <VoiceSettings />}

        {/* ── SECTION 19: IMPORT (导入配置) ── */}
        {activeSection === "import" && <ImportSettings state={externalImportsState} cwd={activeWorkspaceRoot} />}

        {/* Keep instruction drafts across settings section navigation. */}
        <PersonalizationSettings active={activeSection === "personalization"} accountIdentity={accountIdentity}
          connectionIdentity={`${appServerStatus.connected}:${appServerStatus.binaryPath}:${appServerStatus.appServerVersion ?? ""}:${appServerStatus.userAgent ?? ""}`}
          onNavigationGuardChange={registerPersonalizationNavigationGuard} />

        {activeSection === "account" && <AccountSettings active accountIdentity={accountIdentity}
          connectionIdentity={connectionIdentity} onAccountChanged={onAccountChanged} onNavigationGuardChange={registerAccountNavigationGuard} />}
        {activeSection === "usage" && <UsageSettings accountIdentity={accountIdentity} connectionIdentity={connectionIdentity} />}
        {/* Profile writes require the authenticated account service. */}
        {activeSection === "profile" && <ProfileSettings accountIdentity={accountIdentity} connectionIdentity={connectionIdentity} onNavigationGuardChange={registerProfileNavigationGuard} />}

        {/* ── SECTION: CODE REVIEW (代码审查) ── */}
        {activeSection === "code-review" && <CodeReviewSettings state={codeReviewPreferencesState} providerScope={JSON.stringify([connectionIdentity, accountIdentity])} />}

        {activeSection === "computer-use" && <ComputerUseSettings onManagePlugins={() => setActiveSection("plugins-settings")} />}
        {activeSection === "appshots" && <AppshotsSettings scope={JSON.stringify([connectionIdentity, accountIdentity])} connected={appServerStatus.connected} onError={message => onNotify?.(message, "error")} />}
        {activeSection === "browser-use" && <BrowserUseSettings />}

        {activeSection === "cloud-settings" && <CloudPreferencesSettings />}
        {activeSection === "codex-cloud" && <div className="settings-scroll-container"><CloudEnvironmentsView embedded onOpenDraft={onOpenCloudDraft} returnFocusId={cloudEnvironmentFocusId} /></div>}

      </div>
    </div>
  );
};
