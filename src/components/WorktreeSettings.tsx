import React, { useEffect, useRef, useState } from "react";
import { tauriInvoke } from "../bridge";
import { GeneralPreferenceSelect } from "./GeneralPreferenceSelect";
import "./WorktreeSettings.css";

export type WorktreeCreationPreference = "ask" | "always" | "dirty" | "never";

export const WORKTREE_CREATION_PREFERENCE_OPTIONS: { value: WorktreeCreationPreference; label: string }[] = [
  { value: "ask", label: "需要时询问" },
  { value: "always", label: "始终允许" },
  { value: "dirty", label: "检出目录存在未提交的更改或未跟踪文件时允许" },
  { value: "never", label: "从不创建" },
];

const WORKTREE_REPOSITORY_PREFERENCE_OPTIONS: { value: "inherit" | WorktreeCreationPreference; label: string }[] = [
  { value: "inherit", label: "使用默认设置" },
  ...WORKTREE_CREATION_PREFERENCE_OPTIONS,
];

export function normalizeWorktreeCreationPreference(value: unknown): WorktreeCreationPreference {
  if (value === "always" || value === "dirty" || value === "never") return value;
  return "ask";
}

export function shouldCreateWorktreeForEdits(
  preference: WorktreeCreationPreference,
  checkoutIsDirty: boolean,
): boolean | "ask" {
  switch (preference) {
    case "always":
      return true;
    case "dirty":
      return checkoutIsDirty;
    case "never":
      return false;
    case "ask":
    default:
      return "ask";
  }
}

export async function readWorktreeCreationPreference(hostId = "local"): Promise<WorktreeCreationPreference> {
  const snapshot = await tauriInvoke<WorktreePreferenceSnapshot>("worktree_preferences_read", { hostId });
  return normalizeWorktreeCreationPreference(snapshot?.preferences?.creationPreference);
}

export type WorktreePreferences = {
  creationPreference: WorktreeCreationPreference;
  autoCleanupEnabled: boolean;
  keepCount: number;
  upstreamRefreshMode: "never" | "best-effort";
  confirmBeforeDelete: boolean;
};

export type WorktreePreferenceSnapshot = {
  hostId: string;
  preferences: WorktreePreferences;
  expected: Record<string, unknown>;
};

export type WorktreeRepositoryRuleItem = {
  hostId: string;
  commonDir: string;
  root: string;
  name: string;
  preference: WorktreeCreationPreference | null;
};

export type WorktreeRepositoryRulesResponse = {
  version: string | null;
  items: WorktreeRepositoryRuleItem[];
};

export interface WorktreeSettingsProps {
  workspaceRoots?: string[];
  hostId?: string;
  onNotify?: (message: string, type?: "success" | "error") => void;
}

export const WORKTREE_PREFERENCES_EVENT = "worktree-preferences-updated";
export const WORKTREE_ROOT_UPDATED_EVENT = "worktree-root-updated";

function broadcastWindowEvent(name: string, detail: unknown) {
  if (typeof window !== "undefined" && typeof CustomEvent === "function" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new CustomEvent(name, { detail }));
  }
}

function broadcastWorktreePreferences(snapshot: WorktreePreferenceSnapshot) {
  broadcastWindowEvent(WORKTREE_PREFERENCES_EVENT, snapshot);
}

function ChevronDownIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M11.6289 6.29537C11.8339 6.09035 12.166 6.09035 12.3711 6.29537C12.5761 6.5004 12.5761 6.83253 12.3711 7.03756L8.60641 10.8022C8.27129 11.1369 7.72863 11.1369 7.39352 10.8022L3.62887 7.03756C3.42384 6.83253 3.42384 6.5004 3.62887 6.29537C3.83389 6.09035 4.16603 6.09035 4.37105 6.29537L7.99996 9.92428L11.6289 6.29537Z"
        fill="currentColor"
      />
    </svg>
  );
}

function ChevronRightIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M5.96236 11.6289C5.75734 11.8339 5.75734 12.166 5.96236 12.3711C6.16739 12.5761 6.49953 12.5761 6.70455 12.3711L10.4692 8.60641C10.8039 8.27129 10.8039 7.72863 10.4692 7.39351L6.70455 3.62887C6.49952 3.42384 6.16739 3.42384 5.96236 3.62887C5.75734 3.83389 5.75734 4.16603 5.96236 4.37105L9.59127 7.99996L5.96236 11.6289Z"
        fill="currentColor"
      />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg className="worktree-inline-spinner" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1.5" />
      <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function WorktreeSettings({ workspaceRoots, hostId = "local", onNotify }: WorktreeSettingsProps = {}) {
  const isLocalHost = hostId === "local";
  const workspaceRootsKey = JSON.stringify(workspaceRoots ?? []);

  const [saved, setSaved] = useState("");
  const [draft, setDraft] = useState("");
  const [defaultRoot, setDefaultRoot] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const generation = useRef(0);
  const pending = useRef(false);

  const [preferences, setPreferences] = useState<WorktreePreferenceSnapshot | null>(null);
  const [preferenceBusy, setPreferenceBusy] = useState(false);
  const [preferenceError, setPreferenceError] = useState<string | null>(null);
  const [preferenceNotice, setPreferenceNotice] = useState<string | null>(null);
  const [countDraft, setCountDraft] = useState<string | null>(null);
  const [confirmDisable, setConfirmDisable] = useState(false);

  const [repoRules, setRepoRules] = useState<WorktreeRepositoryRuleItem[]>([]);
  const [repoRulesVersion, setRepoRulesVersion] = useState<string | null>(null);
  const [repoRulesExpanded, setRepoRulesExpanded] = useState(false);
  const [repoRuleBusy, setRepoRuleBusy] = useState(false);
  const [repoRuleError, setRepoRuleError] = useState<string | null>(null);

  const preferencePending = useRef(false);
  const repoRulePending = useRef(false);
  const latestPreferences = useRef(preferences);
  latestPreferences.current = preferences;
  const latestCountDraft = useRef(countDraft);
  latestCountDraft.current = countDraft;
  const latestRepoVersion = useRef(repoRulesVersion);
  latestRepoVersion.current = repoRulesVersion;
  const latestOnNotify = useRef(onNotify);
  latestOnNotify.current = onNotify;
  const latestWorkspaceRoots = useRef(workspaceRoots ?? []);
  latestWorkspaceRoots.current = workspaceRoots ?? [];

  const confirmDialog = useRef<HTMLDialogElement>(null);
  const cancelDisable = useRef<HTMLButtonElement>(null);
  const autoCleanupControl = useRef<HTMLButtonElement>(null);
  const disableComposing = useRef(false);
  const [snapshotInfoOpen, setSnapshotInfoOpen] = useState(false);
  const [snapshotInfoAlign, setSnapshotInfoAlign] = useState<"start" | "end">("start");
  const snapshotInfo = useRef<HTMLSpanElement>(null);
  const snapshotInfoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snapshotInfoVisible = useRef(false);
  snapshotInfoVisible.current = snapshotInfoOpen;

  const updateSnapshotTooltipPlacement = () => {
    const rect = snapshotInfo.current?.getBoundingClientRect?.();
    if (!rect || typeof window === "undefined" || !Number.isFinite(window.innerWidth)) return;
    setSnapshotInfoAlign(window.innerWidth - rect.left < 300 ? "end" : "start");
  };

  const openSnapshotInfo = () => {
    updateSnapshotTooltipPlacement();
    setSnapshotInfoOpen(true);
  };

  const hideSnapshotInfo = () => {
    if (snapshotInfoTimer.current !== null) clearTimeout(snapshotInfoTimer.current);
    snapshotInfoTimer.current = null;
    setSnapshotInfoOpen(false);
  };

  const readPreferences = () => tauriInvoke<WorktreePreferenceSnapshot>("worktree_preferences_read", { hostId: "local" });

  const reloadPreferences = async (version = generation.current) => {
    if (!isLocalHost || preferencePending.current) return;
    preferencePending.current = true;
    setPreferenceBusy(true);
    setPreferenceError(null);
    try {
      const result = await readPreferences();
      if (version !== generation.current) return;
      if (result.hostId !== "local") throw Error("工作树偏好返回了不同的主机作用域。");
      latestPreferences.current = result;
      setPreferences(result);
    } catch (err) {
      if (version === generation.current) setPreferenceError(`读取工作树偏好失败：${String(err)}`);
    } finally {
      if (version === generation.current) {
        preferencePending.current = false;
        setPreferenceBusy(false);
      }
    }
  };

  const readRoot = async () => {
    const value = await tauriInvoke<unknown>("desktop_state_get", { key: "git-worktree-root" });
    if (value !== null && typeof value !== "string") throw Error("工作树目录配置不是字符串。");
    return value ?? "";
  };

  const reloadRoot = async (version = generation.current) => {
    if (!isLocalHost || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      const value = await readRoot();
      if (version !== generation.current) return;
      setSaved(value);
      setDraft(value);
      setReady(true);
    } catch (err) {
      if (version === generation.current) setError(`读取工作树目录失败：${String(err)}`);
    } finally {
      if (version === generation.current) {
        pending.current = false;
        setBusy(false);
      }
    }
  };

  const loadDefaultRoot = async (version = generation.current) => {
    if (!isLocalHost) return;
    try {
      const value = await tauriInvoke<unknown>("worktree_default_root");
      if (version !== generation.current) return;
      if (typeof value === "string" && value.trim()) setDefaultRoot(value.trim());
    } catch {
      // Optional placeholder lookup; keep empty placeholder if host command unavailable.
    }
  };

  const reloadRepositoryRules = async (version = generation.current, dirs = latestWorkspaceRoots.current) => {
    if (!isLocalHost) return;
    try {
      const response = await tauriInvoke<WorktreeRepositoryRulesResponse>("worktree_repository_rules_list", {
        hostId: "local",
        dirs,
      });
      if (version !== generation.current) return;
      if (response && Array.isArray(response.items)) {
        setRepoRules(response.items);
        setRepoRulesVersion(response.version ?? null);
        latestRepoVersion.current = response.version ?? null;
        setRepoRuleError(null);
      }
    } catch {
      // Optional repository discovery; do not block core preferences if unavailable.
    }
  };

  useEffect(() => {
    const version = ++generation.current;
    if (isLocalHost) {
      void reloadRoot(version);
      void loadDefaultRoot(version);
      void reloadPreferences(version);
      void reloadRepositoryRules(version, latestWorkspaceRoots.current);
    }
    const closeSnapshotInfo = (event: PointerEvent) => {
      if ((snapshotInfoVisible.current || snapshotInfoTimer.current !== null) && !snapshotInfo.current?.contains(event.target as Node)) {
        hideSnapshotInfo();
      }
    };
    const syncPreferences = (event: Event) => {
      if (!isLocalHost || version !== generation.current || preferencePending.current) return;
      const detail = (event as CustomEvent<WorktreePreferenceSnapshot>).detail;
      if (!detail || detail.hostId !== "local") return;
      latestPreferences.current = detail;
      setPreferences(detail);
    };
    if (typeof document !== "undefined") document.addEventListener("pointerdown", closeSnapshotInfo);
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener(WORKTREE_PREFERENCES_EVENT, syncPreferences);
    }
    return () => {
      generation.current += 1;
      pending.current = false;
      preferencePending.current = false;
      repoRulePending.current = false;
      disableComposing.current = false;
      confirmDialog.current?.close();
      if (snapshotInfoTimer.current !== null) clearTimeout(snapshotInfoTimer.current);
      snapshotInfoTimer.current = null;
      if (typeof document !== "undefined") document.removeEventListener("pointerdown", closeSnapshotInfo);
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener(WORKTREE_PREFERENCES_EVENT, syncPreferences);
      }
    };
  }, [hostId, workspaceRootsKey]);

  const save = async () => {
    if (!isLocalHost || pending.current || !ready || draft === saved) return;
    pending.current = true;
    const version = generation.current;
    const value = draft.trim();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await tauriInvoke("desktop_state_set", { key: "git-worktree-root", value });
      if (version !== generation.current) return;
      const readback = await readRoot();
      if (readback !== value) throw Error("保存后读回不一致，请核对目录。");
      if (version !== generation.current) return;
      setSaved(readback);
      setDraft(readback);
      setNotice("已保存工作树根目录");
      latestOnNotify.current?.("已保存工作树根目录", "success");
      broadcastWindowEvent(WORKTREE_ROOT_UPDATED_EVENT, { hostId: "local", worktreesRoot: readback });
    } catch (err) {
      if (version === generation.current) {
        const message = `未成功保存工作树根目录：${String(err)}`;
        setError(message);
        latestOnNotify.current?.("未成功保存工作树根目录", "error");
      }
    } finally {
      if (version === generation.current) {
        pending.current = false;
        setBusy(false);
      }
    }
  };

  const savePreferences = async (patch: Partial<WorktreePreferences>, success: string, failure: string) => {
    const before = latestPreferences.current;
    if (!isLocalHost || preferencePending.current || !before) return;
    const next = { ...before.preferences, ...patch };
    if (Object.entries(next).every(([key, value]) => before.preferences[key as keyof WorktreePreferences] === value)) {
      if (patch.keepCount !== undefined) {
        latestCountDraft.current = null;
        setCountDraft(null);
      }
      return;
    }
    preferencePending.current = true;
    setPreferenceBusy(true);
    setPreferenceError(null);
    setPreferenceNotice(null);
    const version = generation.current;
    try {
      const written = await tauriInvoke<WorktreePreferenceSnapshot>("worktree_preferences_write", {
        hostId: "local",
        preferences: next,
        expected: before.expected,
      });
      if (version !== generation.current) return;
      const readback = await readPreferences();
      if (version !== generation.current) return;
      if (
        written.hostId !== "local" ||
        readback.hostId !== "local" ||
        !Object.entries(next).every(([key, value]) => readback.preferences[key as keyof WorktreePreferences] === value) ||
        JSON.stringify(written.expected) !== JSON.stringify(readback.expected)
      ) {
        throw Error("保存后读回不一致，请重新读取。");
      }
      latestPreferences.current = readback;
      setPreferences(readback);
      setPreferenceNotice(success || null);
      if (success) latestOnNotify.current?.(success, "success");
      broadcastWorktreePreferences(readback);
      if (patch.keepCount !== undefined) {
        latestCountDraft.current = null;
        setCountDraft(null);
      }
    } catch (err) {
      if (version === generation.current) {
        setPreferenceError(`${failure}：${String(err)}`);
        latestOnNotify.current?.(failure, "error");
      }
    } finally {
      if (version === generation.current) {
        preferencePending.current = false;
        setPreferenceBusy(false);
      }
    }
  };

  const saveRepositoryRule = async (item: WorktreeRepositoryRuleItem, nextPreference: WorktreeCreationPreference | null) => {
    if (!isLocalHost || repoRulePending.current || item.preference === nextPreference) return;
    repoRulePending.current = true;
    setRepoRuleBusy(true);
    setRepoRuleError(null);
    const version = generation.current;
    try {
      const updated = await tauriInvoke<WorktreeRepositoryRulesResponse>("worktree_repository_rule_set", {
        hostId: "local",
        commonDir: item.commonDir,
        root: item.root,
        preference: nextPreference,
        expectedVersion: latestRepoVersion.current,
      });
      if (version !== generation.current) return;
      if (updated && Array.isArray(updated.items)) {
        setRepoRules(updated.items);
        setRepoRulesVersion(updated.version ?? null);
        latestRepoVersion.current = updated.version ?? null;
      }
    } catch {
      if (version === generation.current) {
        const message = "无法加载或保存此代码仓库的工作树偏好设置";
        setRepoRuleError(message);
        latestOnNotify.current?.(message, "error");
      }
    } finally {
      if (version === generation.current) {
        repoRulePending.current = false;
        setRepoRuleBusy(false);
      }
    }
  };

  const saveCount = () => {
    const current = latestPreferences.current;
    if (!isLocalHost || preferencePending.current || !current?.preferences.autoCleanupEnabled || latestCountDraft.current === null) return;
    const value = latestCountDraft.current.trim();
    const number = Number(value);
    if (!value || !Number.isFinite(number)) {
      latestCountDraft.current = null;
      setCountDraft(null);
      return;
    }
    void savePreferences({ keepCount: Math.max(1, Math.trunc(number)) }, "已保存自动删除限制", "无法保存自动删除限制");
  };

  const closeDisable = () => {
    disableComposing.current = false;
    confirmDialog.current?.close();
    setConfirmDisable(false);
    const version = generation.current;
    requestAnimationFrame(() => {
      if (version === generation.current) autoCleanupControl.current?.focus();
    });
  };

  const values = preferences?.preferences;
  const preferenceDisabled = !isLocalHost || !values || preferenceBusy;
  const savedRepoRuleCount = repoRules.filter(item => item.preference !== null).length;
  const repoNameCounts = new Map<string, number>();
  for (const item of repoRules) {
    const label = item.name || item.root;
    repoNameCounts.set(label, (repoNameCounts.get(label) ?? 0) + 1);
  }

  return (
    <div className="settings-scroll-container worktree-settings-container">
      <section
        className={`card-section worktree-preferences${!isLocalHost ? " is-remote-disabled" : ""}`}
        aria-labelledby="worktree-preferences-title"
        aria-busy={preferenceBusy}
        onKeyDown={event => {
          if (!isLocalHost || confirmDisable || event.nativeEvent?.isComposing || event.keyCode === 229) return;
          if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "s") {
            const canSaveRoot = ready && !busy && draft !== saved;
            const canSaveCount = Boolean(!preferencePending.current && latestPreferences.current?.preferences.autoCleanupEnabled && latestCountDraft.current !== null);
            if (!canSaveRoot && !canSaveCount) return;
            event.preventDefault();
            event.stopPropagation();
            if (canSaveRoot) void save();
            if (canSaveCount) saveCount();
          }
        }}
      >
        <div className="worktree-section-header">
          <h2 id="worktree-preferences-title">创建与清理</h2>
        </div>
        {!isLocalHost && (
          <p role="status" className="worktree-remote-disabled-note">
            暂不支持管理远程主机工作树
          </p>
        )}
        {error && (
          <div role="alert" className="worktree-inline-alert">
            <span>{error}</span>
            {!ready && (
              <button type="button" className="worktree-inline-action-btn" disabled={busy} onClick={() => void reloadRoot()}>
                重试
              </button>
            )}
          </div>
        )}
        {notice && <span role="status" className="sr-only">{notice}</span>}
        {preferenceBusy && !preferences && isLocalHost && (
          <div role="status" className="worktree-loading-inline">
            <SpinnerIcon />
            <span>正在加载设置…</span>
          </div>
        )}
        {preferenceError && (
          <div role="alert" className="worktree-inline-alert">
            <span>{preferenceError}</span>
            <button type="button" className="worktree-inline-action-btn" disabled={preferenceBusy} onClick={() => void reloadPreferences()}>
              重新读取
            </button>
          </div>
        )}
        {preferenceNotice && <span role="status" className="sr-only">{preferenceNotice}</span>}
        <div className="worktree-preference-list">
          <div className="worktree-creation-group">
            <div className="worktree-preference-row worktree-creation-main-row">
              <div className="worktree-preference-copy">
                <label htmlFor="worktree-creation-preference">创建工作树以进行编辑</label>
                <p id="worktree-creation-preference-hint">Codex 可根据需要创建工作树，将修改与你的修改分开。</p>
              </div>
              <div
                className="worktree-creation-control"
                data-worktree-creation-preference={values?.creationPreference ?? "ask"}
              >
                <GeneralPreferenceSelect
                  id="worktree-creation-preference"
                  label="创建工作树以进行编辑"
                  value={values?.creationPreference ?? "ask"}
                  disabled={preferenceDisabled}
                  className="worktree-creation-select"
                  options={WORKTREE_CREATION_PREFERENCE_OPTIONS}
                  onChange={value =>
                    void savePreferences(
                      { creationPreference: normalizeWorktreeCreationPreference(value) },
                      "",
                      "无法保存工作树偏好设置"
                    )
                  }
                />
              </div>
            </div>

            {repoRules.length > 0 && (
              <div className="worktree-repo-rules-block" data-expanded={repoRulesExpanded ? "true" : "false"}>
                <button
                  id="worktree-repository-rules"
                  type="button"
                  className="worktree-repo-rules-toggle"
                  aria-expanded={repoRulesExpanded}
                  aria-controls={repoRulesExpanded ? "worktree-repository-rules-list" : undefined}
                  disabled={!isLocalHost}
                  onClick={() => setRepoRulesExpanded(current => !current)}
                >
                  <span className="worktree-repo-rules-label">
                    {savedRepoRuleCount > 0
                      ? `代码仓库规则 · 已保存 ${savedRepoRuleCount} 条`
                      : "代码仓库规则"}
                  </span>
                  <span className="worktree-repo-rules-chevron">
                    {repoRulesExpanded ? <ChevronDownIcon size={16} /> : <ChevronRightIcon size={16} />}
                  </span>
                </button>
                {repoRuleError && (
                  <p role="alert" className="worktree-repo-rules-error">
                    {repoRuleError}
                  </p>
                )}
                {repoRulesExpanded && (
                  <div id="worktree-repository-rules-list" className="worktree-repo-rules-list">
                    {repoRules.map(item => {
                      const displayName = item.name || item.root;
                      const isDuplicate = (repoNameCounts.get(displayName) ?? 0) > 1;
                      const repoLabel = isDuplicate ? item.root : displayName;
                      return (
                        <div key={item.commonDir} className="worktree-repo-rule-row">
                          <div className="worktree-repo-rule-copy">
                            <span className="worktree-repo-rule-name" title={item.root}>
                              {displayName}
                            </span>
                            {isDuplicate && (
                              <p className="worktree-repo-rule-path" title={item.root}>
                                {item.root}
                              </p>
                            )}
                          </div>
                          <div className="worktree-repo-rule-controls">
                            {item.preference !== null && (
                              <button
                                type="button"
                                className="worktree-repo-reset-btn"
                                aria-label={`将 ${repoLabel} 重置为默认设置`}
                                disabled={repoRuleBusy || !isLocalHost}
                                onClick={() => void saveRepositoryRule(item, null)}
                              >
                                重置
                              </button>
                            )}
                            <GeneralPreferenceSelect
                              id={`worktree-repo-rule-${item.commonDir}`}
                              label={repoLabel}
                              value={item.preference ?? "inherit"}
                              disabled={repoRuleBusy || !isLocalHost}
                              className={`worktree-repo-select ${item.preference !== null ? "is-override" : "is-inherit"}`}
                              options={WORKTREE_REPOSITORY_PREFERENCE_OPTIONS}
                              onChange={value =>
                                void saveRepositoryRule(
                                  item,
                                  value === "inherit" ? null : normalizeWorktreeCreationPreference(value)
                                )
                              }
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="worktree-preference-row worktree-root-row">
            <div className="worktree-preference-copy">
              <label htmlFor="worktree-root">工作树根目录</label>
              <p id="worktree-root-hint">留空以使用默认位置</p>
            </div>
            <div className="form-field worktree-root-control">
              <input
                id="worktree-root"
                type="text"
                aria-label="工作树根目录"
                aria-describedby="worktree-root-hint"
                aria-busy={busy || undefined}
                placeholder={defaultRoot || undefined}
                value={draft}
                disabled={!isLocalHost || !ready}
                readOnly={busy}
                onChange={event => {
                  if (!isLocalHost || busy) return;
                  setDraft(event.target.value);
                  setNotice(null);
                }}
                onBlur={() => void save()}
                onKeyDown={event => {
                  if (event.key === "Enter" && !event.nativeEvent?.isComposing && event.keyCode !== 229) {
                    event.preventDefault();
                    event.stopPropagation?.();
                    void save();
                  }
                }}
              />
            </div>
          </div>

          <div className="worktree-preference-row">
            <div className="worktree-preference-copy">
              <label htmlFor="worktree-upstream-refresh">创建工作树前获取远程更新</label>
              <p id="worktree-upstream-refresh-hint">创建工作树前，检查远程仓库是否有更新的提交</p>
            </div>
            <button
              id="worktree-upstream-refresh"
              type="button"
              role="switch"
              aria-label="创建工作树前获取远程更新"
              aria-describedby="worktree-upstream-refresh-hint"
              aria-checked={values?.upstreamRefreshMode === "best-effort"}
              className="worktree-preference-switch"
              disabled={preferenceDisabled}
              onClick={() =>
                void savePreferences(
                  { upstreamRefreshMode: values?.upstreamRefreshMode === "never" ? "best-effort" : "never" },
                  values?.upstreamRefreshMode === "never" ? "上游刷新已启用" : "上游刷新已禁用",
                  "保存上游刷新设置失败"
                )
              }
            >
              <span />
            </button>
          </div>

          <div className="worktree-preference-row">
            <div className="worktree-preference-copy">
              <label htmlFor="worktree-auto-cleanup">自动删除旧工作树</label>
              <p className="worktree-snapshot-line">
                <span>先保存一份恢复快照</span>
                <span
                  id="worktree-snapshot-info-container"
                  ref={snapshotInfo}
                  className="worktree-snapshot-info"
                  data-align={snapshotInfoAlign}
                  onPointerLeave={hideSnapshotInfo}
                  onKeyDown={event => {
                    if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
                    if (event.key === "Escape" && (snapshotInfoOpen || snapshotInfoTimer.current !== null)) {
                      event.preventDefault();
                      event.stopPropagation();
                      hideSnapshotInfo();
                    }
                  }}
                  onBlur={event => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node)) hideSnapshotInfo();
                  }}
                >
                  <button
                    id="worktree-snapshot-info"
                    type="button"
                    aria-label="关于恢复快照"
                    aria-expanded={snapshotInfoOpen}
                    aria-describedby={snapshotInfoOpen ? "worktree-snapshot-details" : undefined}
                    onPointerEnter={event => {
                      if (event.pointerType === "touch" || snapshotInfoOpen || snapshotInfoTimer.current !== null) return;
                      snapshotInfoTimer.current = setTimeout(() => {
                        snapshotInfoTimer.current = null;
                        openSnapshotInfo();
                      }, 150);
                    }}
                    onPointerLeave={hideSnapshotInfo}
                    onFocus={event => {
                      if (event.currentTarget.matches(":focus-visible")) openSnapshotInfo();
                    }}
                    onClick={() => {
                      if (snapshotInfoTimer.current !== null) {
                        clearTimeout(snapshotInfoTimer.current);
                        snapshotInfoTimer.current = null;
                      }
                      if (snapshotInfoVisible.current) setSnapshotInfoOpen(false);
                      else openSnapshotInfo();
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <path
                        d="M8 7.48633C8.28351 7.48633 8.51367 7.71649 8.51367 8V10.667C8.5135 10.9503 8.2834 11.1797 8 11.1797C7.7166 11.1797 7.4865 10.9503 7.48633 10.667V8C7.48633 7.71649 7.71649 7.48633 8 7.48633Z"
                        fill="currentColor"
                      />
                      <path
                        d="M8 4.90137C8.37814 4.9015 8.68544 5.20779 8.68555 5.58594C8.68528 5.96395 8.37804 6.27135 8 6.27148C7.62194 6.27138 7.31569 5.96396 7.31543 5.58594C7.31554 5.20778 7.62184 4.90147 8 4.90137Z"
                        fill="currentColor"
                      />
                      <path
                        fillRule="evenodd"
                        clipRule="evenodd"
                        d="M8 1.48633C11.5972 1.48633 14.5137 4.40279 14.5137 8C14.5137 11.5972 11.5972 14.5137 8 14.5137C4.40279 14.5137 1.48633 11.5972 1.48633 8C1.48633 4.40279 4.40279 1.48633 8 1.48633ZM8 2.51367C4.9698 2.51367 2.51367 4.9698 2.51367 8C2.51367 11.0302 4.9698 13.4863 8 13.4863C11.0302 13.4863 13.4863 11.0302 13.4863 8C13.4863 4.9698 11.0302 2.51367 8 2.51367Z"
                        fill="currentColor"
                      />
                    </svg>
                  </button>
                  {snapshotInfoOpen && (
                    <span id="worktree-snapshot-details" role="tooltip">
                      将本地提交和当前文件更改（包括未被 Git 忽略的未跟踪文件）保存到原始代码仓库中，以便恢复工作树
                    </span>
                  )}
                </span>
              </p>
            </div>
            <button
              id="worktree-auto-cleanup"
              ref={autoCleanupControl}
              type="button"
              role="switch"
              aria-label="自动删除旧工作树"
              aria-checked={values?.autoCleanupEnabled ?? false}
              aria-haspopup={values?.autoCleanupEnabled ? "dialog" : undefined}
              aria-expanded={values?.autoCleanupEnabled ? confirmDisable : undefined}
              className="worktree-preference-switch"
              disabled={preferenceDisabled}
              onClick={() => {
                if (!isLocalHost || preferencePending.current || !values) return;
                if (!values.autoCleanupEnabled) {
                  void savePreferences({ autoCleanupEnabled: true }, "自动删除功能已启用", "无法保存自动删除设置");
                  return;
                }
                setConfirmDisable(true);
                disableComposing.current = false;
                if (!confirmDialog.current?.open) confirmDialog.current?.showModal();
                cancelDisable.current?.focus();
              }}
            >
              <span />
            </button>
          </div>

          <div className="worktree-preference-row">
            <div className="worktree-preference-copy">
              <label htmlFor="worktree-keep-count">保留的工作树数量</label>
              <p>较旧的工作树会自动删除。已置顶或进行中的聊天所用的工作树会保留。</p>
            </div>
            <div className="form-field worktree-count-control">
              <input
                id="worktree-keep-count"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={countDraft ?? String(values?.keepCount ?? 15)}
                disabled={preferenceDisabled || !values?.autoCleanupEnabled}
                onChange={event => {
                  if (!isLocalHost || preferencePending.current || !values?.autoCleanupEnabled) return;
                  const next = event.target.value === String(values.keepCount) ? null : event.target.value;
                  latestCountDraft.current = next;
                  setCountDraft(next);
                  setPreferenceNotice(null);
                }}
                onBlur={saveCount}
                onKeyDown={event => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                    event.preventDefault();
                    saveCount();
                  }
                }}
              />
            </div>
          </div>

          <div className="worktree-preference-row">
            <div className="worktree-preference-copy">
              <label htmlFor="worktree-confirm-delete">删除工作树前询问</label>
              <p id="worktree-confirm-delete-hint">适用于你手动删除的工作树</p>
            </div>
            <button
              id="worktree-confirm-delete"
              type="button"
              role="switch"
              aria-label="删除工作树前询问"
              aria-describedby="worktree-confirm-delete-hint"
              aria-checked={values?.confirmBeforeDelete ?? true}
              className="worktree-preference-switch"
              disabled={preferenceDisabled}
              onClick={() =>
                void savePreferences({ confirmBeforeDelete: !values?.confirmBeforeDelete }, "", "未能保存工作树删除偏好设置")
              }
            >
              <span />
            </button>
          </div>
        </div>

        <dialog
          ref={confirmDialog}
          className="codex-modal-dialog worktree-disable-dialog"
          aria-labelledby="worktree-disable-title"
          aria-describedby="worktree-disable-description"
          onCompositionStart={() => { disableComposing.current = true; }}
          onCompositionEnd={() => { disableComposing.current = false; }}
          onCancel={event => {
            event.preventDefault();
            const native = event.nativeEvent as { isComposing?: boolean; keyCode?: number } | undefined;
            if (disableComposing.current || native?.isComposing || native?.keyCode === 229 || (event as unknown as { keyCode?: number }).keyCode === 229) return;
            closeDisable();
          }}
          onMouseDown={event => {
            if (event.target !== event.currentTarget || disableComposing.current) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
              closeDisable();
            }
          }}
          onKeyDown={event => {
            if ((disableComposing.current || event.nativeEvent?.isComposing || event.keyCode === 229) && (event.key === "Enter" || event.key === "Escape")) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
        >
          <h3 id="worktree-disable-title">关闭工作树自动删除功能？</h3>
          <p id="worktree-disable-description">旧工作树会一直保留在磁盘上，直至你将其删除</p>
          <div className="worktree-disable-actions">
            <button ref={cancelDisable} type="button" className="worktree-dialog-btn is-secondary" onClick={closeDisable}>
              取消
            </button>
            <button
              type="button"
              className="worktree-dialog-btn is-primary"
              disabled={preferenceBusy}
              onClick={() => {
                if (preferencePending.current) return;
                closeDisable();
                latestCountDraft.current = null;
                setCountDraft(null);
                void savePreferences({ autoCleanupEnabled: false }, "自动删除功能已禁用", "无法保存自动删除设置");
              }}
            >
              关闭
            </button>
          </div>
        </dialog>
      </section>
    </div>
  );
}
