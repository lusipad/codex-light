import React, { useEffect, useRef, useState } from "react";
import { isTauriRuntime, tauriInvoke, tauriListen } from "../bridge";
import { serviceErrorMessage, serviceIdentity } from "../chatgptService";
import { formatStorageBytes, readStorageUsage, storageFullness, type StorageUsage } from "../storageUsage";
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

// Official 26.1120.6357.0 caution banner icon (234284.8181e77932.js#ZYH5)
function CautionIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M9.995 12.315c.489 0 .875.37.875.842 0 .473-.386.843-.875.843-.488 0-.875-.37-.875-.843 0-.472.387-.842.875-.842ZM10.001 6c.478 0 .778.295.778.79 0 .042 0 .107-.006.16l-.08 3.716c-.016.456-.252.725-.698.725-.445 0-.681-.269-.692-.725L9.217 6.95c0-.053-.006-.118-.006-.16 0-.495.307-.79.79-.79Z" />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10 2.085a7.915 7.915 0 1 1 0 15.83 7.915 7.915 0 0 1 0-15.83Zm0 1.33a6.585 6.585 0 1 0 0 13.17 6.585 6.585 0 0 0 0-13.17Z"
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

// Official 26.1120.6357.0 text-document-light-16 (972521.6cec9fea8c.js)
function DocumentIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M10 10.1406C10.2899 10.1406 10.5254 10.3761 10.5254 10.666C10.5254 10.956 10.2899 11.1914 10 11.1914H6C5.71005 11.1914 5.47461 10.956 5.47461 10.666C5.47461 10.3761 5.71005 10.1406 6 10.1406H10Z" fill="currentColor" />
      <path d="M8.66699 7.47461C8.95679 7.47478 9.19141 7.71016 9.19141 8C9.19141 8.28984 8.95679 8.52522 8.66699 8.52539H6C5.71005 8.52539 5.47461 8.28995 5.47461 8C5.47461 7.71005 5.71005 7.47461 6 7.47461H8.66699Z" fill="currentColor" />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M9.50488 1.80762C10.1745 1.80762 10.8165 2.07433 11.29 2.54785L12.7852 4.04297C13.2587 4.5165 13.5254 5.15846 13.5254 5.82812V11.666C13.5254 13.0605 12.3945 14.1914 11 14.1914H5C3.60548 14.1914 2.47461 13.0605 2.47461 11.666V4.33301C2.47461 2.93849 3.60548 1.80762 5 1.80762H9.50488ZM5 2.8584C4.18538 2.8584 3.52539 3.51839 3.52539 4.33301V11.666C3.52539 12.4806 4.18538 13.1416 5 13.1416H11C11.8146 13.1416 12.4746 12.4806 12.4746 11.666V6.85938H10.666C9.64006 6.85907 8.80779 6.02697 8.80762 5.00098V2.8584H5ZM9.8584 5.00098C9.85857 5.44707 10.22 5.80829 10.666 5.80859H12.4736C12.4686 5.42447 12.315 5.05716 12.043 4.78516L10.5479 3.29004C10.3563 3.09845 10.1171 2.96616 9.8584 2.90234V5.00098Z"
        fill="currentColor"
      />
    </svg>
  );
}

// Official 26.1120.6357.0 photo-on-square-light-16 (972521.6cec9fea8c.js)
function ImageIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M7.16734 6.80828C7.82516 6.80866 8.35874 7.34276 8.35874 8.00067C8.35843 8.65831 7.82497 9.1917 7.16734 9.19207C6.50939 9.19207 5.97526 8.65854 5.97495 8.00067C5.97495 7.34253 6.5092 6.80828 7.16734 6.80828Z" fill="currentColor" />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8.42612 1.09149L13.0482 1.7409C14.4289 1.93521 15.3907 3.21266 15.1966 4.59344L14.5472 9.21453C14.353 10.5952 13.0764 11.5568 11.6957 11.363L11.016 11.2673L11.0296 11.363C11.2233 12.7435 10.2617 14.0194 8.8812 14.2136L4.26011 14.863C2.87927 15.057 1.6018 14.0953 1.40757 12.7145L0.758155 8.09344C0.564076 6.71249 1.52662 5.43498 2.90757 5.2409L5.34116 4.89813L5.57456 3.2409C5.76863 1.86006 7.04529 0.897593 8.42612 1.09149ZM5.08921 10.7165C4.65932 10.3926 4.04812 10.4783 3.72398 10.9079L2.45249 12.5934C2.57771 13.3866 3.31539 13.9361 4.11362 13.8239L8.4105 13.2194L5.08921 10.7165ZM7.67515 5.6325L3.05405 6.28192C2.24741 6.39528 1.6849 7.14032 1.79819 7.94696L2.24448 11.1247L2.88511 10.277C3.5581 9.38394 4.82788 9.20478 5.72105 9.87762L9.55698 12.7692C9.88181 12.4526 10.0584 11.9921 9.99058 11.5085L9.34116 6.88739C9.22781 6.0808 8.48172 5.51932 7.67515 5.6325ZM8.28062 2.13153C7.47393 2.01815 6.72797 2.58069 6.6146 3.38739L6.42319 4.74578L7.52866 4.59149C8.90946 4.39761 10.1861 5.3601 10.3802 6.7409L10.8636 10.1852L11.8421 10.3239C12.6485 10.4368 13.3937 9.87434 13.5072 9.06805L14.1566 4.44696C14.27 3.64037 13.7082 2.89544 12.9017 2.78192L8.28062 2.13153Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function StorageSettings({
  scope,
  onOpenLibrary,
  onOpenWorktreesSettings,
}: {
  scope: string;
  onOpenLibrary?: (tab: "all" | "images") => void;
  onOpenWorktreesSettings?: () => void;
}) {
  const [snapshot, setSnapshot] = useState<{ scope: string; usage: StorageUsage } | null>(null);
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [localStats, setLocalStats] = useState<LocalStorageStats | null>(null);
  const [localError, setLocalError] = useState("");
  const [localLoading, setLocalLoading] = useState(false);
  const [localRetry, setLocalRetry] = useState(0);
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const epoch = useRef(0);
  const localEpoch = useRef(0);
  const usage = snapshot?.scope === scope ? snapshot.usage : null;

  useEffect(() => {
    let alive = true;
    let identityInvalidated = false;
    let controller: AbortController | null = null;
    const stops: (() => void)[] = [];
    const load = async () => {
      if (!alive || identityInvalidated || currentScope.current !== scope) return;
      const ticket = ++epoch.current;
      controller?.abort();
      controller = new AbortController();
      const signal = controller.signal;
      const valid = () => alive && currentScope.current === scope && epoch.current === ticket && !signal.aborted;
      setSnapshot(null); setError(""); setLoading(true);
      try {
        const identity = await serviceIdentity(signal);
        if (!valid()) return;
        const next = await readStorageUsage(identity, signal);
        if (valid()) setSnapshot({ scope, usage: next });
      } catch (cause) {
        if (valid()) setError(serviceErrorMessage(cause));
      } finally { if (valid()) setLoading(false); }
    };
    const refreshIdentity = () => { identityInvalidated = false; void load(); };
    const register = async (name: string, handler: (payload: any) => void) => {
      try {
        const stop = await tauriListen(name, handler);
        if (alive) stops.push(stop); else stop();
      } catch (cause) {
        if (alive && currentScope.current === scope) setSyncError(`存储配额同步失败：${serviceErrorMessage(cause)}`);
      }
    };
    setSyncError("");
    void Promise.all([
      register("app-server:notification", payload => { if (payload?.method === "account/updated") refreshIdentity(); }),
      register("app-server:status", payload => {
        if (!alive || currentScope.current !== scope) return;
        if (payload?.connected) {
          refreshIdentity();
        } else {
          ++epoch.current;
          controller?.abort();
          setSnapshot(null);
          setError("服务连接已断开，重连后将自动重新读取云端存储配额。");
          setLoading(false);
        }
      }),
      register("chatgpt-service:invalidated", () => {
        if (!alive || currentScope.current !== scope) return;
        identityInvalidated = true; ++epoch.current; controller?.abort();
        setSnapshot(null); setError("账号状态已变化，请重新读取存储配额。"); setLoading(false);
      }),
    ]).then(() => { if (alive) void load(); });
    return () => { alive = false; ++epoch.current; controller?.abort(); stops.forEach(stop => stop()); };
  }, [scope, retry]);

  useEffect(() => {
    if (typeof isTauriRuntime !== "function" || !isTauriRuntime()) return;
    let alive = true;
    const ticket = ++localEpoch.current;
    setLocalLoading(true);
    setLocalError("");
    void tauriInvoke<LocalStorageStats>("storage_stats_get")
      .then(stats => {
        if (!alive || localEpoch.current !== ticket) return;
        if (!stats || typeof stats.totalBytes !== "number") {
          setLocalError("本地存储统计响应格式无效。");
          return;
        }
        setLocalStats(stats);
      })
      .catch(cause => {
        if (!alive || localEpoch.current !== ticket) return;
        setLocalError(serviceErrorMessage(cause));
      })
      .finally(() => {
        if (alive && localEpoch.current === ticket) setLocalLoading(false);
      });
    return () => {
      alive = false;
      ++localEpoch.current;
    };
  }, [localRetry]);

  const fullness = usage ? storageFullness(usage) : null;

  return (
    <div className="settings-scroll-container storage-settings" aria-busy={loading || (!usage && !error)}>
      <div className="storage-settings-top">
        <p className="storage-settings-overview">查看你的 ChatGPT 存储空间使用情况，并管理文件</p>
      </div>

      {syncError && (
        <div className="settings-general-card" role="alert">
          <div className="settings-general-row storage-alert-row">
            <div className="storage-row-leading">
              <span className="storage-row-icon is-danger"><ErrorCircleIcon /></span>
              <div className="settings-general-copy">
                <span>{syncError}</span>
              </div>
            </div>
            <div className="settings-general-control">
              <button type="button" className="secondary-btn-sm" onClick={() => setRetry(value => value + 1)}>
                重试同步
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="settings-general-card" role="alert">
          <div className="settings-general-row storage-alert-row">
            <div className="storage-row-leading">
              <span className="storage-row-icon is-danger"><ErrorCircleIcon /></span>
              <div className="settings-general-copy">
                <span>无法加载存储空间使用情况</span>
                <p>{error}</p>
              </div>
            </div>
            <div className="settings-general-control">
              <button type="button" className="secondary-btn-sm" onClick={() => setRetry(value => value + 1)}>
                重试
              </button>
            </div>
          </div>
        </div>
      )}

      {!usage && !error && (
        <section className="settings-general-group" aria-label="云端配额">
          <div className="settings-general-card">
            <div className="settings-general-row" role="status">
              <div className="storage-row-leading">
                <span className="storage-row-icon"><SpinnerIcon /></span>
                <div className="settings-general-copy">
                  <span>正在读取云端存储配额…</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {usage && (
        <>
          <section className="settings-general-group" aria-labelledby="storage-quota-heading">
            <div className="storage-section-header">
              <div className="storage-section-heading">
                <h3 id="storage-quota-heading">云端配额</h3>
              </div>
              <button type="button" className="secondary-btn" onClick={() => setRetry(value => value + 1)}>
                重新读取
              </button>
            </div>

            <div className="settings-general-card">
              <div className="settings-general-row storage-quota-row">
                <div className="storage-quota-header">
                  <span className="storage-quota-primary">
                    已使用 {formatStorageBytes(usage.usedBytes)} / {formatStorageBytes(usage.allowedBytes)}
                  </span>
                  <span className="storage-quota-remaining">
                    剩余 {formatStorageBytes(usage.remainingBytes)}
                  </span>
                </div>
                {usage.allowedBytes > 0 && (
                  <progress
                    className={`storage-progress is-${fullness ?? "normal"}`}
                    aria-label="云端存储空间已使用"
                    max={usage.allowedBytes}
                    value={Math.min(usage.usedBytes, usage.allowedBytes)}
                  />
                )}
              </div>

              {fullness === "full" && (
                <div className="settings-general-row storage-warning-row" role="status">
                  <div className="storage-row-leading">
                    <span className="storage-row-icon is-danger"><CautionIcon /></span>
                    <div className="settings-general-copy">
                      <span>云端存储空间已满。</span>
                      <p>删除文件以释放存储空间。</p>
                    </div>
                  </div>
                </div>
              )}

              {fullness === "almostFull" && (
                <div className="settings-general-row storage-warning-row" role="status">
                  <div className="storage-row-leading">
                    <span className="storage-row-icon is-warning"><CautionIcon /></span>
                    <div className="settings-general-copy">
                      <span>云端存储空间即将用完。</span>
                      <p>删除文件以释放存储空间。</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {onOpenLibrary && (
            <section className="settings-general-group" aria-label="管理存储空间">
              <div className="storage-section-header">
                <div className="storage-section-heading">
                  <h3>管理存储空间</h3>
                  <p className="storage-section-desc">管理已存储的内容，释放空间</p>
                </div>
              </div>

              <div className="settings-general-card">
                <div className="settings-general-row">
                  <div className="storage-row-leading">
                    <span className="storage-row-icon"><DocumentIcon /></span>
                    <div className="settings-general-copy">
                      <span>已存储的文件</span>
                      <p>查看并管理资料库中的文件</p>
                    </div>
                  </div>
                  <div className="settings-general-control">
                    <button type="button" className="secondary-btn-sm storage-manage-btn" onClick={() => onOpenLibrary("all")}>
                      文件
                    </button>
                  </div>
                </div>

                <div className="settings-general-row">
                  <div className="storage-row-leading">
                    <span className="storage-row-icon"><ImageIcon /></span>
                    <div className="settings-general-copy">
                      <span>已生成的图像</span>
                      <p>查看并管理资料库中的图像</p>
                    </div>
                  </div>
                  <div className="settings-general-control">
                    <button type="button" className="secondary-btn-sm storage-manage-btn" onClick={() => onOpenLibrary("images")}>
                      图像
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}
        </>
      )}

      {(localLoading || localStats || localError) && (
        <section className="settings-general-group" aria-labelledby="storage-local-heading">
          <div className="storage-section-header">
            <div className="storage-section-heading">
              <h3 id="storage-local-heading">本地设备存储</h3>
              <p className="storage-section-desc">本地 Codex 数据目录占用的磁盘空间（独立于云端配额）</p>
            </div>
            <button
              type="button"
              className="secondary-btn"
              disabled={localLoading}
              onClick={() => setLocalRetry(value => value + 1)}
            >
              {localLoading ? "统计中…" : "刷新本地统计"}
            </button>
          </div>

          <div className="settings-general-card">
            {localLoading && !localStats && (
              <div className="settings-general-row" role="status">
                <div className="storage-row-leading">
                  <span className="storage-row-icon"><SpinnerIcon /></span>
                  <div className="settings-general-copy">
                    <span>正在统计本地磁盘占用…</span>
                  </div>
                </div>
              </div>
            )}

            {localError && (
              <div className="settings-general-row storage-alert-row" role="alert">
                <div className="storage-row-leading">
                  <span className="storage-row-icon is-danger"><ErrorCircleIcon /></span>
                  <div className="settings-general-copy">
                    <span>无法读取本地设备存储统计</span>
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
                    重试本地统计
                  </button>
                </div>
              </div>
            )}

            {localStats && (
              <>
                <div className="settings-general-row">
                  <div className="settings-general-copy">
                    <span>本地总占用</span>
                    <p>{localStats.codexHome}</p>
                  </div>
                  <div className="settings-general-control">
                    <span className="storage-quota-primary">{formatStorageBytes(localStats.totalBytes)}</span>
                  </div>
                </div>
                <div className="settings-general-row">
                  <div className="settings-general-copy">
                    <span>会话与日志</span>
                    <p>本地对话记录、rollout 与运行日志</p>
                  </div>
                  <div className="settings-general-control">
                    <span className="storage-quota-remaining">{formatStorageBytes(localStats.sessionsBytes)}</span>
                  </div>
                </div>
                <div className="settings-general-row">
                  <div className="settings-general-copy">
                    <span>工作树</span>
                    <p>已检测到 {localStats.worktreeCount} 个工作树</p>
                  </div>
                  <div className="settings-general-control">
                    <span className="storage-quota-remaining">{formatStorageBytes(localStats.worktreesBytes)}</span>
                  </div>
                </div>
                {onOpenWorktreesSettings && (
                  <div className="settings-general-row">
                    <div className="settings-general-copy">
                      <span>管理工作树</span>
                      <p>查看工作副本，并选择要保留的旧工作树数量</p>
                    </div>
                    <div className="settings-general-control">
                      <button
                        type="button"
                        className="secondary-btn-sm storage-manage-btn"
                        onClick={onOpenWorktreesSettings}
                      >
                        管理
                      </button>
                    </div>
                  </div>
                )}
                <div className="settings-general-row">
                  <div className="settings-general-copy">
                    <span>已安装技能</span>
                    <p>已安装 {localStats.skillCount} 个本地技能</p>
                  </div>
                  <div className="settings-general-control">
                    <span className="storage-quota-remaining">{formatStorageBytes(localStats.skillsBytes)}</span>
                  </div>
                </div>
                <div className="settings-general-row">
                  <div className="settings-general-copy">
                    <span>自动化任务</span>
                    <p>已配置 {localStats.automationCount} 个自动化任务</p>
                  </div>
                  <div className="settings-general-control">
                    <span className="storage-quota-remaining">{formatStorageBytes(localStats.automationsBytes)}</span>
                  </div>
                </div>
                <div className="settings-general-row">
                  <div className="settings-general-copy">
                    <span>配置与状态</span>
                    <p>config.toml 与桌面状态文件</p>
                  </div>
                  <div className="settings-general-control">
                    <span className="storage-quota-remaining">{formatStorageBytes(localStats.configBytes)}</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
