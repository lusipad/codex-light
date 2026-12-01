import React, { useEffect, useRef, useState } from "react";
import { isTauriRuntime, tauriInvoke } from "../bridge";
import { formatStorageBytes } from "../storageUsage";
import "./SettingsGeneralRows.css";
import "./StorageSettings.css";

interface LocalStorageStats {
  codexHome: string;
  totalBytes: number;
  sessionsBytes: number;
  worktreesBytes: number;
  skillsBytes: number;
  automationsBytes: number;
  configBytes: number;
  worktreeCount: number;
  skillCount: number;
  automationCount: number;
}

// Official 26.1120.6357.0 spinner (979387.c58778aac3.js#FyDI)
function SpinnerIcon() {
  return (
    <svg className="storage-spinner" width={16} height={16} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        opacity={0.3}
        d="M18 12C18 8.68629 15.3137 6 12 6C8.68629 6 6 8.68629 6 12C6 15.3137 8.68629 18 12 18C15.3137 18 18 15.3137 18 12ZM20 12C20 16.4183 16.4183 20 12 20C7.58172 20 4 16.4183 4 12C4 7.58172 7.58172 4 12 4C16.4183 4 20 7.58172 20 12Z"
        fill="currentColor"
      />
      <path
        d="M12 4C16.4183 4 20 7.58172 20 12C20 16.4183 16.4183 20 12 20C7.58172 20 4 16.4183 4 12H6C6 15.3137 8.68629 18 12 18C15.3137 18 18 15.3137 18 12C18 8.68629 15.3137 6 12 6V4Z"
        fill="currentColor"
      />
    </svg>
  );
}

// Official 26.1120.6357.0 RVZl arrows-clockwise-rotate-lg-light-16
function RefreshIcon() {
  return (
    <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M14.0219 8.22363C14.3094 8.25975 14.5128 8.52209 14.477 8.80957C14.0729 12.0322 11.311 14.5222 7.96723 14.5225C6.11053 14.5225 4.40157 13.752 3.19184 12.5146V13.9961C3.19184 14.286 2.9564 14.5215 2.66645 14.5215C2.37668 14.5213 2.14106 14.2859 2.14106 13.9961V11.4961C2.14122 10.9303 2.60064 10.4709 3.16645 10.4707H5.66645C5.9563 10.4707 6.19167 10.7063 6.19184 10.9961C6.19184 11.286 5.9564 11.5215 5.66645 11.5215H3.70356C4.72588 12.7119 6.27317 13.4717 7.96723 13.4717C10.7796 13.4715 13.0975 11.3782 13.436 8.67871C13.4724 8.39145 13.7345 8.18763 14.0219 8.22363Z"
        fill="currentColor"
      />
      <path
        d="M13.3334 1.47461C13.6234 1.47461 13.8588 1.71005 13.8588 2V4.5C13.8588 5.06609 13.3995 5.52539 12.8334 5.52539H10.3334C10.0435 5.52534 9.80805 5.28992 9.80805 5C9.80805 4.71008 10.0435 4.47466 10.3334 4.47461H12.2905C11.2691 3.28567 9.72356 2.52743 8.03168 2.52734C5.22176 2.52746 2.90507 4.61922 2.56684 7.31738C2.53053 7.60481 2.26843 7.80851 1.9809 7.77246C1.69351 7.73623 1.48997 7.47397 1.52582 7.18652C1.9297 3.96546 4.69011 1.47668 8.03168 1.47656C9.88918 1.47665 11.5991 2.24798 12.8081 3.4873V2C12.8081 1.71008 13.0435 1.47466 13.3334 1.47461Z"
        fill="currentColor"
      />
    </svg>
  );
}

// Official 26.1120.6357.0 circle-xmark-light-24 (234284.8181e77932.js#v8Bs)
function ErrorCircleIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M14.2979 8.6416C14.5907 8.34871 15.0655 8.34871 15.3584 8.6416C15.6512 8.9345 15.6513 9.40928 15.3584 9.70215L13.0605 11.999L15.3594 14.2979C15.652 14.5907 15.6519 15.0655 15.3594 15.3584C15.0665 15.6513 14.5907 15.6513 14.2979 15.3584L12 13.0605L9.70215 15.3584C9.40928 15.6513 8.9345 15.6512 8.6416 15.3584C8.34871 15.0655 8.34871 14.5907 8.6416 14.2979L10.9395 12L8.6416 9.70215C8.34871 9.40926 8.34871 8.93352 8.6416 8.64062C8.93446 8.3481 9.40934 8.34801 9.70215 8.64062L12 10.9385L14.2979 8.6416Z"
        fill="currentColor"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.25C17.3848 2.25 21.75 6.61522 21.75 12C21.75 17.3848 17.3848 21.75 12 21.75C6.61522 21.75 2.25 17.3848 2.25 12C2.25 6.61522 6.61522 2.25 12 2.25ZM12 3.75C7.44365 3.75 3.75 7.44365 3.75 12C3.75 16.5563 7.44365 20.25 12 20.25C16.5563 20.25 20.25 16.5563 20.25 12C20.25 7.44365 16.5563 3.75 12 3.75Z"
        fill="currentColor"
      />
    </svg>
  );
}

function formatErrorMessage(cause: unknown): string {
  if (cause instanceof Error && cause.message) return cause.message;
  if (typeof cause === "string" && cause.trim()) return cause;
  if (cause && typeof cause === "object" && "message" in cause && typeof (cause as { message?: unknown }).message === "string") {
    return (cause as { message: string }).message;
  }
  return String(cause);
}

function isValidLocalStats(value: unknown): value is LocalStorageStats {
  if (!value || typeof value !== "object") return false;
  const stats = value as Record<string, unknown>;
  return (
    typeof stats.codexHome === "string" &&
    typeof stats.totalBytes === "number" && Number.isFinite(stats.totalBytes) && stats.totalBytes >= 0 &&
    typeof stats.sessionsBytes === "number" && Number.isFinite(stats.sessionsBytes) && stats.sessionsBytes >= 0 &&
    typeof stats.worktreesBytes === "number" && Number.isFinite(stats.worktreesBytes) && stats.worktreesBytes >= 0
  );
}

export function StorageSettings({
  scope,
  onOpenLibrary: _onOpenLibrary,
  onOpenWorktreesSettings,
  onOpenArchivedChats,
}: {
  scope: string;
  onOpenLibrary?: (tab: "all" | "images") => void;
  onOpenWorktreesSettings?: () => void;
  onOpenArchivedChats?: () => void;
}) {
  const nativeAvailable = typeof isTauriRuntime !== "function" || isTauriRuntime();
  const [localStats, setLocalStats] = useState<LocalStorageStats | null>(null);
  const [localError, setLocalError] = useState("");
  const [localLoading, setLocalLoading] = useState(nativeAvailable);
  const [localRetry, setLocalRetry] = useState(0);
  const [browseError, setBrowseError] = useState("");
  const localEpoch = useRef(0);
  const browseEpoch = useRef(0);

  useEffect(() => {
    if (!nativeAvailable) {
      setLocalLoading(false);
      return;
    }
    let alive = true;
    const ticket = ++localEpoch.current;
    setLocalLoading(true);
    setLocalError("");
    void tauriInvoke<LocalStorageStats>("storage_stats_get")
      .then(stats => {
        if (!alive || localEpoch.current !== ticket) return;
        if (!isValidLocalStats(stats)) {
          setLocalError("本地存储统计响应格式无效。");
          return;
        }
        setLocalStats(stats);
      })
      .catch(cause => {
        if (!alive || localEpoch.current !== ticket) return;
        setLocalError(formatErrorMessage(cause));
      })
      .finally(() => {
        if (alive && localEpoch.current === ticket) setLocalLoading(false);
      });
    return () => {
      alive = false;
      ++localEpoch.current;
    };
  }, [scope, localRetry, nativeAvailable]);

  useEffect(() => {
    return () => {
      ++browseEpoch.current;
    };
  }, []);

  const openFolder = async (folderPath: string) => {
    const ticket = ++browseEpoch.current;
    setBrowseError("");
    try {
      await tauriInvoke("reveal_path_in_explorer", { path: folderPath });
    } catch (cause) {
      if (browseEpoch.current === ticket) {
        setBrowseError(`无法打开此文件夹：${formatErrorMessage(cause)}`);
      }
    }
  };

  const otherBytes = localStats
    ? Math.max(
        0,
        (localStats.skillsBytes ?? 0) + (localStats.automationsBytes ?? 0) + (localStats.configBytes ?? 0),
      )
    : 0;
  const totalForRatio = localStats
    ? Math.max(localStats.totalBytes, localStats.sessionsBytes + localStats.worktreesBytes + otherBytes)
    : 0;

  const segments = localStats
    ? [
        {
          id: "chats",
          label: "聊天",
          detail: "本地聊天记录与运行日志",
          bytes: localStats.sessionsBytes,
          className: "is-chats",
        },
        {
          id: "worktrees",
          label: "工作树",
          detail: `已检测到 ${localStats.worktreeCount ?? 0} 个工作树`,
          bytes: localStats.worktreesBytes,
          className: "is-worktrees",
        },
        {
          id: "other",
          label: "其他",
          detail: `技能（${localStats.skillCount ?? 0}）、自动化（${localStats.automationCount ?? 0}）与配置`,
          bytes: otherBytes,
          className: "is-other",
        },
      ]
    : [];

  return (
    <div className="settings-scroll-container storage-settings" aria-busy={localLoading}>
      <section className="settings-general-group" aria-labelledby="storage-this-device-heading">
        <div className="storage-section-header">
          <div className="storage-section-heading">
            <h3 id="storage-this-device-heading">此设备</h3>
            <p className="storage-section-desc">管理存储在此电脑上的聊天和工作树</p>
          </div>
        </div>

        <div className="settings-general-card">
          <div className="settings-general-row">
            <div className="settings-general-copy">
              <span>管理工作树</span>
              <p>查看工作副本，并选择要保留的旧工作树数量</p>
            </div>
            <div className="settings-general-control">
              <button
                type="button"
                className="secondary-btn-sm storage-manage-btn"
                disabled={!onOpenWorktreesSettings}
                onClick={() => onOpenWorktreesSettings?.()}
              >
                管理
              </button>
            </div>
          </div>

          <div className="settings-general-row">
            <div className="settings-general-copy">
              <span>已归档的聊天</span>
              <p>恢复或删除单个已归档的聊天</p>
            </div>
            <div className="settings-general-control">
              <button
                type="button"
                className="secondary-btn-sm storage-manage-btn"
                disabled={!onOpenArchivedChats}
                onClick={() => onOpenArchivedChats?.()}
              >
                管理
              </button>
            </div>
          </div>

          <div className="settings-general-row">
            <div className="settings-general-copy">
              <span>清理旧聊天</span>
              <p>永久删除前，请先查看聊天及其子智能体</p>
            </div>
            <div className="settings-general-control">
              <button
                type="button"
                className="secondary-btn-sm storage-manage-btn"
                disabled
                aria-disabled="true"
                title="暂不支持批量清理旧聊天记录"
              >
                查看
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="settings-general-group storage-usage-section" aria-labelledby="storage-usage-summary-heading">
        <div className="storage-usage-header">
          <div className="storage-usage-summary-copy">
            {localLoading && !localStats ? (
              <div className="storage-measuring-status" role="status">
                <SpinnerIcon />
                <h3 id="storage-usage-summary-heading">正在统计存储空间用量</h3>
              </div>
            ) : localStats ? (
              <div className="storage-usage-title-row">
                <h3 id="storage-usage-summary-heading">
                  Codex 占用 {formatStorageBytes(localStats.totalBytes)}
                </h3>
                {localLoading && <span className="storage-updating-label" role="status">正在更新…</span>}
              </div>
            ) : (
              <h3 id="storage-usage-summary-heading">
                {nativeAvailable ? "此设备存储用量" : "仅在桌面应用中统计此设备的存储用量"}
              </h3>
            )}
          </div>
          {nativeAvailable && (
            <button
              type="button"
              className="secondary-btn-sm storage-refresh-btn"
              disabled={localLoading}
              aria-label="刷新"
              onClick={() => setLocalRetry(value => value + 1)}
            >
              <RefreshIcon />
              <span>刷新</span>
            </button>
          )}
        </div>

        {localError && (
          <div className="settings-general-card" role="alert">
            <div className="settings-general-row storage-alert-row">
              <div className="storage-row-leading">
                <span className="storage-row-icon is-danger"><ErrorCircleIcon /></span>
                <div className="settings-general-copy">
                  <span>无法统计存储空间用量。请尝试刷新。</span>
                  <p>{localError}</p>
                </div>
              </div>
              <div className="settings-general-control">
                <button
                  type="button"
                  className="secondary-btn-sm"
                  disabled={localLoading}
                  onClick={() => setLocalRetry(value => value + 1)}
                >
                  重试
                </button>
              </div>
            </div>
          </div>
        )}

        {localStats && (
          <>
            <div className="storage-usage-bar" role="img" aria-label="本地存储用量分布">
              {totalForRatio > 0 && segments.map(segment => {
                if (segment.bytes <= 0) return null;
                const widthPercent = Math.max(1.5, (segment.bytes / totalForRatio) * 100);
                return (
                  <span
                    key={segment.id}
                    className={`storage-usage-segment ${segment.className}`}
                    style={{ width: `${widthPercent}%` }}
                    title={`${segment.label}：${formatStorageBytes(segment.bytes)}`}
                  />
                );
              })}
            </div>

            <dl className="storage-breakdown-list">
              {segments.map(segment => (
                <div className="storage-breakdown-row" key={segment.id}>
                  <dt className="storage-breakdown-term">
                    <span className={`storage-breakdown-dot ${segment.className}`} aria-hidden="true" />
                    <span className="storage-breakdown-label-group">
                      <span className="storage-breakdown-label">{segment.label}</span>
                      <span className="storage-breakdown-detail">{segment.detail}</span>
                    </span>
                  </dt>
                  <dd className="storage-breakdown-value">{formatStorageBytes(segment.bytes)}</dd>
                </div>
              ))}
            </dl>

            <div className="storage-folders-block">
              <h4 className="storage-folders-heading">各文件夹的存储用量</h4>
              <div className="settings-general-card">
                <div className="settings-general-row">
                  <div className="settings-general-copy">
                    <span>应用数据文件夹</span>
                    <p className="storage-folder-path">{localStats.codexHome}</p>
                    {browseError && <p role="alert" className="storage-inline-error">{browseError}</p>}
                  </div>
                  <div className="settings-general-control storage-folder-control">
                    <span className="storage-quota-primary">{formatStorageBytes(localStats.totalBytes)}</span>
                    <button
                      type="button"
                      className="secondary-btn-sm storage-manage-btn"
                      aria-label={`浏览 ${localStats.codexHome}`}
                      disabled={!localStats.codexHome}
                      onClick={() => void openFolder(localStats.codexHome)}
                    >
                      浏览
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
