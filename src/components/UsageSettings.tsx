import React, { useState } from "react";
import { defaultUsageGroups, useAccountUsage, type UsageGroup, type UsageWindow } from "../accountUsage";
import { isTauriRuntime, tauriInvoke } from "../bridge";
import "./UsageSettings.css";

const UNIFIED_METER_HELP_URL = "https://help.openai.com/articles/20001625";
const useSafeEffect: typeof React.useEffect = typeof React.useEffect === "function" ? React.useEffect : () => {};

function GaugeIcon() {
  return (
    <svg width={24} height={24} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="usage-unified-icon">
      <path
        d="M12.002 2.25C13.1291 2.25003 14.2175 2.42343 15.2402 2.74609C15.6351 2.87083 15.8541 3.29257 15.7295 3.6875C15.6048 4.08244 15.1831 4.30137 14.7881 4.17676C13.9098 3.89971 12.9741 3.75003 12.002 3.75C6.89242 3.75 2.75 7.89242 2.75 13.002C2.75008 15.4424 3.69407 17.6608 5.23828 19.3145C5.52099 19.6172 5.50488 20.0923 5.20215 20.375C4.8994 20.6575 4.42522 20.6405 4.14258 20.3379C2.34919 18.4175 1.25008 15.8374 1.25 13.002C1.25 7.06399 6.06399 2.25 12.002 2.25Z"
        fill="currentColor"
      />
      <path
        d="M21.3447 9.34473C21.7404 9.22373 22.1597 9.44619 22.2812 9.8418C22.5883 10.8417 22.7539 11.9036 22.7539 13.002C22.7538 15.8371 21.6545 18.4175 19.8613 20.3379C19.5787 20.6405 19.1045 20.6573 18.8018 20.375C18.499 20.0923 18.4829 19.6172 18.7656 19.3145C20.3095 17.6609 21.2538 15.4422 21.2539 13.002C21.2539 12.0543 21.1114 11.1402 20.8477 10.2812C20.7264 9.88543 20.9489 9.46627 21.3447 9.34473Z"
        fill="currentColor"
      />
      <path
        d="M17.8262 6.15039C18.119 5.85754 18.5938 5.85761 18.8867 6.15039C19.1796 6.44329 19.1796 6.91806 18.8867 7.21094L14.6123 11.4844C14.8723 11.9308 15.0244 12.4481 15.0244 13.002C15.0242 14.6713 13.6713 16.0242 12.002 16.0244C10.3324 16.0244 8.97869 14.6714 8.97852 13.002C8.97858 11.3324 10.3324 9.97852 12.002 9.97852C12.5729 9.97858 13.1051 10.1399 13.5605 10.415L17.8262 6.15039ZM12.002 11.4785C11.1608 11.4785 10.4786 12.1608 10.4785 13.002C10.4787 13.843 11.1609 14.5244 12.002 14.5244C12.8429 14.5242 13.5242 13.8429 13.5244 13.002C13.5243 12.1609 12.843 11.4787 12.002 11.4785Z"
        fillRule="evenodd"
        clipRule="evenodd"
        fill="currentColor"
      />
    </svg>
  );
}

function OfficialSpinnerIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="usage-spinner-svg">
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

function nearPeriodCount(minutes: number, base: number): number | null {
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  const count = Math.max(1, Math.round(minutes / base));
  const target = count * base;
  return minutes >= 0.95 * target && minutes <= 1.05 * target ? count : null;
}

export function usageWindowLabel(minutes: number): string {
  const near = (target: number) => Math.abs(minutes - target) <= target * 0.05;
  if (near(300)) return "5 小时限额";
  if (near(10080)) return "每周限额";
  if (near(43200)) return "每月使用限额";
  if (near(1440)) return "每日使用限额";
  if (!Number.isFinite(minutes) || minutes <= 0) return "用量限制";
  const years = nearPeriodCount(minutes, 525600);
  if (years !== null) return `${years === 1 ? "年度" : `${years} 年`} 用量上限`;
  const months = nearPeriodCount(minutes, 43200);
  if (months !== null) return `${months === 1 ? "每月" : `${months} 个月`} 用量上限`;
  if (minutes >= 10079) return `${Math.ceil(minutes / 10080)} 周 用量上限`;
  if (minutes >= 1439) return `${Math.ceil(minutes / 1440)} 天 用量上限`;
  if (minutes >= 60) return `${Math.ceil(minutes / 60)} 小时 用量上限`;
  return `${Math.ceil(minutes)} 分钟 用量上限`;
}

export function formatPlanLabel(plan: string | null): string {
  switch (plan?.trim().toLowerCase()) {
    case "free":
      return "ChatGPT 免费版";
    case "go":
      return "ChatGPT Go";
    case "plus":
      return "ChatGPT Plus";
    case "prolite":
      return "ChatGPT Pro 100";
    case "pro":
      return "ChatGPT Pro 200";
    case "promax":
      return "ChatGPT Pro 500";
    default:
      return plan?.trim() || "暂不可用";
  }
}

export function formatResetAt(resetsAt: number | null, nowMs = Date.now()): { text: string; title: string } | null {
  if (resetsAt === null || !Number.isFinite(resetsAt)) return null;
  const date = new Date(resetsAt * 1000);
  if (!Number.isFinite(date.getTime())) return null;
  const title = new Intl.DateTimeFormat("zh-CN", { dateStyle: "full", timeStyle: "long" }).format(date);
  const totalMinutes = Math.max(0, Math.ceil((date.getTime() - nowMs) / 60000));
  if (totalMinutes <= 0) return { text: "立即重置", title };
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const mins = totalMinutes % 60;
  const DurationFormatCtor = (Intl as typeof Intl & {
    DurationFormat?: new (locale: string, options: Record<string, string>) => { format: (d: Record<string, number>) => string };
  }).DurationFormat;
  if (typeof DurationFormatCtor === "function") {
    try {
      const formatted = new DurationFormatCtor("zh-CN", {
        style: "short",
        hoursDisplay: days > 0 ? "always" : "auto",
        minutesDisplay: days === 0 ? "always" : "auto",
      }).format(days > 0 ? { days, hours } : { hours, minutes: mins });
      return { text: `${formatted}后重置`, title };
    } catch {
      // Fall back to explicit zh-CN templates when runtime lacks DurationFormat options.
    }
  }
  if (days > 0) return { text: `${days} 天 ${hours} 小时后重置`, title };
  if (hours > 0) return { text: `${hours} 小时 ${mins} 分钟后重置`, title };
  return { text: `${totalMinutes} 分钟后重置`, title };
}

function usageGroupTitle(group: UsageGroup): string {
  if (group.name === null) return "套餐限额";
  if (group.name.toLowerCase().replace(/[_\s.]+/g, "-") === "gpt-5-3-codex-spark") {
    return "GPT-5.3-Codex-Spark 使用限额";
  }
  return `${group.name} 使用限额`;
}

function UsageLimit({ window }: { window: UsageWindow }) {
  const label = usageWindowLabel(window.minutes);
  const reset = formatResetAt(window.resetsAt);
  const roundedRemaining = window.remaining === null ? null : Math.round(window.remaining);
  return (
    <div className="usage-limit">
      <div className="usage-limit-copy">
        <span className="usage-limit-label">{label}</span>
        <div className="usage-limit-heading">
          {reset ? <span title={reset.title}>{reset.text}</span> : <span />}
          <span>{roundedRemaining === null ? "暂不可用" : `剩余 ${roundedRemaining}%`}</span>
        </div>
      </div>
      {window.remaining !== null && (
        <progress
          max={100}
          value={window.remaining}
          aria-label={`${label}剩余`}
          className={window.remaining <= 10 ? "usage-limit-low" : undefined}
        />
      )}
    </div>
  );
}

export function UsageSettings({ accountIdentity, connectionIdentity }: { accountIdentity?: string; connectionIdentity: string }) {
  const { data, loading, error, refresh } = useAccountUsage(accountIdentity, connectionIdentity);
  const context = JSON.stringify([accountIdentity, connectionIdentity]);
  const [linkState] = useState({ epoch: 0, context, mounted: true });
  const [linkErrorState, setLinkErrorState] = useState<{ context: string; message: string } | null>(null);
  if (linkState.context !== context) {
    linkState.context = context;
    linkState.epoch++;
  }
  useSafeEffect(() => {
    linkState.mounted = true;
    linkState.context = context;
    linkState.epoch++;
    setLinkErrorState(null);
    return () => {
      linkState.mounted = false;
      linkState.epoch++;
    };
  }, [context, linkState]);
  const linkError = linkErrorState?.context === context ? linkErrorState.message : null;
  const handleRefresh = () => {
    linkState.epoch++;
    setLinkErrorState(null);
    void refresh();
  };
  const groups = data ? (data.source === "service" ? defaultUsageGroups(data.groups) : data.groups) : [];
  const visibleGroups = groups.filter(group => group.windows.length > 0);

  return (
    <div className="settings-scroll-container usage-settings" aria-busy={loading}>
      <div className="usage-settings-top">
        <p className="usage-settings-overview">跟踪你的使用情况并查看限额</p>
        <button type="button" className="usage-refresh-btn" disabled={loading} onClick={handleRefresh}>
          刷新
        </button>
      </div>

      {linkError && <p role="alert" className="error-banner usage-settings-banner">{linkError}</p>}

      {loading && !data && (
        <div className="usage-loading-row" role="status">
          <OfficialSpinnerIcon />
          <span>正在加载使用情况设置…</span>
        </div>
      )}

      {error && (
        <div className="usage-card">
          <div className="usage-row usage-error-row" role="alert">
            <span className="usage-error-text">{error}</span>
            <button type="button" className="usage-refresh-btn" disabled={loading} onClick={handleRefresh}>
              重试
            </button>
          </div>
        </div>
      )}

      {data?.mode === "signed-out" && (
        <div className="usage-card">
          <div className="usage-row">
            <span className="usage-empty-text">请先登录以查看使用情况。</span>
          </div>
        </div>
      )}

      {data?.mode === "other" && (
        <div className="usage-card">
          <div className="usage-row">
            <span className="usage-empty-text">当前登录方式不提供 ChatGPT 使用情况。</span>
          </div>
        </div>
      )}

      {data?.mode === "chatgpt" && (
        <>
          {data.unifiedMeter && (
            <div className="usage-card usage-unified-card">
              <div className="usage-row">
                <div className="usage-row-main">
                  <GaugeIcon />
                  <div className="usage-row-copy">
                    <span className="usage-row-title">ChatGPT 全部功能共用一个用量统计</span>
                    <p className="usage-row-description">智能体用量和聊天限额现已统一纳入同一套餐额度。</p>
                  </div>
                </div>
                <a
                  className="usage-learn-more-link"
                  href={UNIFIED_METER_HELP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={event => {
                    if (!isTauriRuntime()) return;
                    event.preventDefault();
                    const version = ++linkState.epoch;
                    setLinkErrorState(null);
                    void tauriInvoke("review_link_open", { url: UNIFIED_METER_HELP_URL }).catch(cause => {
                      if (linkState.mounted && linkState.epoch === version && linkState.context === context) {
                        setLinkErrorState({ context, message: `无法打开帮助链接：${String(cause)}` });
                      }
                    });
                  }}
                >
                  了解更多
                </a>
              </div>
            </div>
          )}

          <section className="usage-section usage-plan" aria-labelledby="usage-plan-heading">
            <div className="usage-section-header">
              <h3 id="usage-plan-heading">当前套餐</h3>
            </div>
            <div className="usage-card">
              <div className="usage-row">
                <span className="usage-row-title">{formatPlanLabel(data.plan)}</span>
              </div>
            </div>
          </section>

          {data.warning && <p role="status" className="usage-settings-notice">{data.warning}</p>}
          {data.source === "connection" && <p className="usage-settings-notice">当前连接的用量限制</p>}

          {visibleGroups.length > 0 ? (
            visibleGroups.map(group => (
              <section className="usage-section usage-limits" key={group.key}>
                <div className="usage-section-header">
                  <h3>{usageGroupTitle(group)}</h3>
                  {group.name === null && (
                    <p className="usage-section-subtitle">
                      {data.unifiedMeter
                        ? "ChatGPT 和 Codex 的所有功能共用此额度。"
                        : "Codex、Work、工作空间智能体和 ChatGPT for Excel 共享使用额度。聊天模式下的对话不计入其中。"}
                    </p>
                  )}
                </div>
                <div className="usage-limit-group">
                  {group.windows.map(window => (
                    <UsageLimit key={window.key} window={window} />
                  ))}
                </div>
              </section>
            ))
          ) : (
            <section className="usage-section usage-limits">
              <div className="usage-section-header">
                <h3>套餐限额</h3>
              </div>
              <div className="usage-card">
                <div className="usage-row">
                  <span className="usage-empty-text">用量限制暂不可用。</span>
                </div>
              </div>
            </section>
          )}

          {data.credits && (
            <section className="usage-section usage-credits" aria-labelledby="usage-credits-heading">
              <div className="usage-section-header">
                <h3 id="usage-credits-heading">额度</h3>
                <p className="usage-section-subtitle">你的剩余额度</p>
              </div>
              <div className="usage-card">
                <div className="usage-row usage-credits-row">
                  <div className="usage-row-copy">
                    <span className="usage-row-title">
                      {data.credits.unlimited === true
                        ? "无限额度"
                        : data.credits.balance !== null
                          ? `剩余额度：${data.credits.balance}`
                          : data.credits.available === false
                            ? "无可用额度"
                            : "剩余额度不可用"}
                    </span>
                    <span className="usage-row-description">当前余额</span>
                  </div>
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
