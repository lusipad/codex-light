import { openReviewLink, runPullRequestReview } from "../reviewPreferences";
import React, { useEffect, useMemo, useState } from "react";
import { tauriInvoke } from "../bridge";
import { copyTextToClipboard } from "../clipboard";
import { openWebLink } from "../webLinks";
import type { ReviewRun } from "../reviewResults";
import type { ModelReviewComment, UnresolvedReviewFinding } from "../reviewFindings";
import { MarkdownView } from "./MarkdownView";
import "./CodeReviewView.css";

export interface ReviewCommitOption {
  hash: string;
  shortHash: string;
  subject: string;
  author?: string;
  relativeTime?: string;
}

export type ReviewKind = "uncommitted" | "branch" | "commit" | "custom";

export interface ReviewRequest {
  kind: ReviewKind;
  delivery?: "inline" | "detached";
  branch?: string;
  sha?: string;
  instructions?: string;
}

export interface CodeReviewViewProps {
  workspacePath?: string;
  branches?: string[];
  defaultBranch?: string | null;
  commits?: ReviewCommitOption[];
  busy?: boolean;
  repositoryReady?: boolean;
  onStartReview: (req: ReviewRequest) => Promise<void> | void;
  onOpenRemotePullRequest?: (url: string) => void;
  onBack?: () => void;
  lastResult?: string | null;
  reviewResult?: ReviewRun | null;
  reviewFindings?: ModelReviewComment[];
  unresolvedFindings?: UnresolvedReviewFinding[];
  onOpenReviewFinding?: (finding: ModelReviewComment) => void;
}

interface GhStatus {
  is_installed: boolean;
  is_authenticated: boolean;
  version?: string;
}

interface GitPullRequestItem {
  number: number;
  title: string;
  state: string;
  is_draft: boolean;
  author?: string;
  head_ref_name?: string;
  base_ref_name?: string;
  updated_at?: string;
  additions?: number;
  deletions?: number;
  url?: string;
}

const TARGETS: Array<{
  id: ReviewKind;
  title: string;
  desc: string;
  icon: string;
}> = [
  {
    id: "uncommitted",
    title: "未提交改动",
    desc: "审查工作区中已暂存、未暂存与未跟踪的文件",
    icon: "📝",
  },
  {
    id: "branch",
    title: "对比分支",
    desc: "审查当前分支相对某个基线分支的全部差异",
    icon: "🌿",
  },
  {
    id: "commit",
    title: "指定提交",
    desc: "审查某一次提交引入的改动",
    icon: "🔖",
  },
  {
    id: "custom",
    title: "自定义指令",
    desc: "用自由文本描述要审查的范围与关注点",
    icon: "🎯",
  },
];

export const CodeReviewView: React.FC<CodeReviewViewProps> = ({
  workspacePath,
  branches = [],
  defaultBranch,
  commits = [],
  busy = false,
  repositoryReady = true,
  onStartReview,
  onOpenRemotePullRequest,
  onBack,
  lastResult,
  reviewResult,
  reviewFindings = [],
  unresolvedFindings = [],
  onOpenReviewFinding,
}) => {
  const [subTab, setSubTab] = useState<"local" | "pr">("local");
  const [kind, setKind] = useState<ReviewKind>("uncommitted");
  const [branch, setBranch] = useState<string>(
    defaultBranch || branches[0] || ""
  );
  const [sha, setSha] = useState<string>(commits[0]?.hash || "");
  const [instructions, setInstructions] = useState<string>("");

  useEffect(() => {
    setBranch((current) => branches.includes(current) ? current : defaultBranch || branches[0] || "");
  }, [branches, defaultBranch]);
  useEffect(() => {
    if (commits.length) setSha((current) => commits.some((commit) => commit.hash === current) ? current : commits[0].hash);
  }, [commits]);

  // PR tab state
  const [ghStatus, setGhStatus] = useState<GhStatus | null>(null);
  const [ghLoading, setGhLoading] = useState<boolean>(false);
  const [prList, setPrList] = useState<GitPullRequestItem[]>([]);
  const [prLoading, setPrLoading] = useState<boolean>(false);
  const [prListError, setPrListError] = useState<string | null>(null);
  const [prActionError, setPrActionError] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<boolean>(false);
  const [selectedPr, setSelectedPr] = useState<GitPullRequestItem | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState<boolean>(false);
  const [checkoutMsg, setCheckoutMsg] = useState<string | null>(null);
  const prActionPending = React.useRef(false);
  const prActionGeneration = React.useRef(0);
  const ghRequestRef = React.useRef(0);
  const checkoutRequestRef = React.useRef(0);
  const copiedCmdTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const prModalTriggerRef = React.useRef<HTMLElement | null>(null);
  const prModalCloseRef = React.useRef<HTMLButtonElement | null>(null);
  const [prActionBusy, setPrActionBusy] = useState(false);

  const openPrModal = (pr: GitPullRequestItem, trigger?: HTMLElement | null) => {
    prModalTriggerRef.current = trigger ?? (typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null);
    checkoutRequestRef.current += 1;
    setCheckoutLoading(false);
    setCheckoutMsg(null);
    setPrActionError(null);
    setSelectedPr(pr);
  };

  const closePrModal = () => {
    checkoutRequestRef.current += 1;
    setCheckoutLoading(false);
    setCheckoutMsg(null);
    setPrActionError(null);
    setSelectedPr(null);
    const trigger = prModalTriggerRef.current;
    prModalTriggerRef.current = null;
    if (trigger?.isConnected) {
      trigger.focus();
    }
  };

  useEffect(() => () => {
    if (copiedCmdTimerRef.current !== null) clearTimeout(copiedCmdTimerRef.current);
  }, []);

  useEffect(() => {
    prActionPending.current = false;
    setPrActionBusy(false);
    setPrActionError(null);
    setSelectedPr(null);
    setCheckoutMsg(null);
    return () => { prActionGeneration.current += 1; };
  }, [workspacePath, subTab]);

  useEffect(() => {
    setCheckoutMsg(null);
    if (!selectedPr) return;
    prModalCloseRef.current?.focus();
    if (typeof window === "undefined") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      event.stopPropagation();
      closePrModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedPr?.number]);

  const runPrAction = async (action: (isCurrent: () => boolean) => Promise<void>) => {
    if (prActionPending.current) return;
    prActionPending.current = true;
    const version = prActionGeneration.current;
    setPrActionBusy(true); setPrActionError(null);
    try { await action(() => version === prActionGeneration.current); }
    catch (error) { if (version === prActionGeneration.current) setPrActionError(error instanceof Error ? error.message : String(error)); }
    finally { if (version === prActionGeneration.current) { prActionPending.current = false; setPrActionBusy(false); } }
  };

  const handleCheckoutBranch = async (branchName: string) => {
    if (!workspacePath) return;
    const requestId = ++checkoutRequestRef.current;
    setCheckoutLoading(true);
    setCheckoutMsg(null);
    try {
      await tauriInvoke("git_branch_checkout", { cwd: workspacePath, branch: branchName });
      if (requestId === checkoutRequestRef.current) setCheckoutMsg(`✓ 成功检出分支: ${branchName}`);
    } catch (err: any) {
      if (requestId === checkoutRequestRef.current) setCheckoutMsg(`检出分支失败: ${String(err?.message || err)}`);
    } finally {
      if (requestId === checkoutRequestRef.current) setCheckoutLoading(false);
    }
  };

  const loadGhInfo = async () => {
    const requestId = ++ghRequestRef.current;
    setGhLoading(true);
    setPrListError(null);
    try {
      const status = await tauriInvoke<GhStatus>("gh_status");
      if (requestId !== ghRequestRef.current) return;
      setGhStatus(status);
      if (status.is_installed && status.is_authenticated && workspacePath) {
        setPrLoading(true);
        setPrListError(null);
        try {
          const prs = await tauriInvoke<GitPullRequestItem[]>("git_list_prs", {
            cwd: workspacePath,
            limit: 30,
          });
          if (requestId !== ghRequestRef.current) return;
          setPrList(prs);
        } catch (e: any) {
          if (requestId === ghRequestRef.current) setPrListError(String(e?.message || e));
        } finally {
          if (requestId === ghRequestRef.current) setPrLoading(false);
        }
      } else {
        setPrList([]);
        setPrLoading(false);
      }
    } catch {
      if (requestId !== ghRequestRef.current) return;
      setGhStatus({ is_installed: false, is_authenticated: false });
      setPrList([]);
      setPrLoading(false);
    } finally {
      if (requestId === ghRequestRef.current) setGhLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === "pr") {
      void loadGhInfo();
    }
    return () => { ghRequestRef.current += 1; };
  }, [subTab, workspacePath]);

  const branchOptions = useMemo(() => {
    const list = new Set<string>(branches.filter(Boolean));
    if (defaultBranch) list.add(defaultBranch);
    return Array.from(list);
  }, [branches, defaultBranch]);

  const canStart = useMemo(() => {
    if (busy) return false;
    if (!workspacePath) return false;
    if (kind === "branch") return repositoryReady && branchOptions.includes(branch);
    if (kind === "commit") return Boolean(sha.trim());
    if (kind === "custom") return Boolean(instructions.trim());
    return true;
  }, [busy, repositoryReady, branchOptions, workspacePath, kind, branch, sha, instructions]);

  const start = async () => {
    if (!canStart) return;
    await onStartReview({
      kind,
      branch: kind === "branch" ? branch.trim() : undefined,
      sha: kind === "commit" ? sha.trim() : undefined,
      instructions:
        kind === "custom"
          ? instructions.trim()
          : instructions.trim() || undefined,
    });
  };

  const handleCopyInstallCmd = async () => {
    const ok = await copyTextToClipboard("winget install --id GitHub.cli");
    if (!ok) return;
    setCopiedCmd(true);
    if (copiedCmdTimerRef.current !== null) clearTimeout(copiedCmdTimerRef.current);
    copiedCmdTimerRef.current = setTimeout(() => {
      copiedCmdTimerRef.current = null;
      setCopiedCmd(false);
    }, 2000);
  };

  return (
    <div className="code-review-view">
      <header className="review-header">
        <div className="review-header-left">
          {onBack && (
            <button type="button" className="review-back-btn" onClick={onBack}>
              ← 返回
            </button>
          )}
          <div>
            <h2 className="review-title">代码审查与 PR 工作台</h2>
            <p className="review-subtitle">
              对本地改动执行 Codex 智能体审查，审查意见将流式返回。
            </p>
          </div>
        </div>
        <div className="review-workspace" title={workspacePath || ""}>
          <span className="review-workspace-label">工作区</span>
          <span className="mono ellipsis">
            {workspacePath || "未选择工作区"}
          </span>
        </div>
      </header>

      {/* Mode Subtabs */}
      <div className="review-subtab-bar">
        <button
          type="button"
          className={`review-subtab-btn ${subTab === "local" ? "active" : ""}`}
          onClick={() => setSubTab("local")}
        >
          本地代码审查
        </button>
        <button
          type="button"
          className={`review-subtab-btn ${subTab === "pr" ? "active" : ""}`}
          onClick={() => setSubTab("pr")}
        >
          GitHub Pull Requests
        </button>
      </div>

      {subTab === "local" ? (
        <>
          <div className="review-target-grid">
            {TARGETS.map((target) => (
              <button
                key={target.id}
                type="button"
                className={`review-target-card ${
                  kind === target.id ? "active" : ""
                }`}
                onClick={() => setKind(target.id)}
              >
                <span className="review-target-icon">{target.icon}</span>
                <span className="review-target-title">{target.title}</span>
                <span className="review-target-desc">{target.desc}</span>
              </button>
            ))}
          </div>

          <div className="review-body">
            {kind === "branch" && (
              <label className="review-field">
                <span className="review-field-label">基准分支 (Base Branch)</span>
                <select
                  className="review-select"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                >
                  {branchOptions.map((b) => (
                    <option key={b} value={b}>
                      {b} {b === defaultBranch ? "(默认)" : ""}
                    </option>
                  ))}
                </select>
                <span className="review-field-hint">
                  Codex 会审查当前分支相对于所选分支的全部提交与未提交改动。
                </span>
              </label>
            )}

            {kind === "commit" && (
              <label className="review-field">
                <span className="review-field-label">指定提交 (Commit)</span>
                {commits.length > 0 ? (
                  <select
                    className="review-select"
                    value={sha}
                    onChange={(e) => setSha(e.target.value)}
                  >
                    {commits.map((c) => (
                      <option key={c.hash} value={c.hash}>
                        {c.shortHash} — {c.subject}
                        {c.relativeTime ? ` (${c.relativeTime})` : ""}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    className="review-input mono"
                    placeholder="输入完整或简短 commit SHA"
                    value={sha}
                    onChange={(e) => setSha(e.target.value)}
                  />
                )}
                <span className="review-field-hint">
                  Codex 会审查这次提交本身引入的所有变更。
                </span>
              </label>
            )}

            <label className="review-field">
              <span className="review-field-label">
                {kind === "custom" ? "审查指令" : "附加说明（可选）"}
              </span>
              <textarea
                className="review-textarea"
                rows={kind === "custom" ? 5 : 3}
                placeholder={
                  kind === "custom"
                    ? "例如：重点检查并发安全与错误处理，忽略格式性问题"
                    : "可以补充关注点，例如：重点看依赖升级带来的行为变化"
                }
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
            </label>

            <div className="review-actions">
              <button
                type="button"
                className="review-start-btn"
                disabled={!canStart}
                onClick={start}
              >
                {busy ? "正在启动审查…" : "开始审查"}
              </button>
              <span className="review-actions-hint">
                优先在当前项目的聊天中审查；没有当前聊天时新建，可随时中断。
              </span>
            </div>
          </div>
        </>
      ) : (
        /* ── GitHub Pull Requests Tab ── */
        <div className="review-pr-container">
          {ghLoading ? (
            <div className="review-pr-empty">
              正在探查 GitHub CLI 状态…
            </div>
          ) : !ghStatus?.is_installed ? (
            <div className="review-gh-card">
              <h3>需要安装 GitHub CLI (`gh`)</h3>
              <p>
                Codex 桌面端通过官方 GitHub CLI 浏览、拉取与审查 Pull Requests。检测到当前机器尚未安装 `gh` 命令行工具。
              </p>
              <div className="review-code-box">
                <code>winget install --id GitHub.cli</code>
                <button
                  type="button"
                  className="secondary-pill-action-btn-sm"
                  onClick={handleCopyInstallCmd}
                >
                  {copiedCmd ? "✓ 已复制" : "复制代码"}
                </button>
              </div>
              <div>
                <button
                  type="button"
                  className="primary-btn"
                  onClick={loadGhInfo}
                >
                  重新检测 GitHub CLI
                </button>
              </div>
            </div>
          ) : !ghStatus?.is_authenticated ? (
            <div className="review-gh-card">
              <h3>需要登录 GitHub 账号</h3>
              <p>
                已检测到 GitHub CLI ({ghStatus.version || "已安装"})，但在当前系统环境中尚未登录。请在终端执行：
              </p>
              <div className="review-code-box">
                <code>gh auth login</code>
              </div>
              <div>
                <button
                  type="button"
                  className="primary-btn"
                  onClick={loadGhInfo}
                >
                  已登录，刷新 PR 列表
                </button>
              </div>
            </div>
          ) : prLoading ? (
            <div className="review-pr-empty">
              正在读取当前仓库的 Pull Requests…
            </div>
          ) : prListError ? (
            <div className="error-banner" role="alert" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <span>无法获取 PR 列表：{prListError}</span>
              <button type="button" className="secondary-btn-sm" onClick={() => void loadGhInfo()}>
                重试
              </button>
            </div>
          ) : prList.length === 0 ? (
            <div className="review-pr-empty">
              当前仓库暂无处于 Open 状态的 Pull Request
            </div>
          ) : (
            <>
              {prActionError && (
                <div className="error-banner" role="alert" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                  <span>{prActionError}</span>
                  <button type="button" className="secondary-btn-sm" aria-label="关闭错误提示" onClick={() => setPrActionError(null)}>
                    关闭
                  </button>
                </div>
              )}
              <div className="review-pr-list">
                {prList.map((pr) => (
                  <div key={pr.number} className="review-pr-row">
                    <div className="review-pr-row-main">
                      <div className="review-pr-row-title">
                        <span className="review-pr-number">#{pr.number}</span>
                        <strong>{pr.title}</strong>
                        {pr.is_draft && (
                          <span className="tag-badge">Draft</span>
                        )}
                      </div>
                      <div className="review-pr-row-meta">
                        <span>由 {pr.author || "未知"} 创建</span>
                        {pr.head_ref_name && <span> · 分支: {pr.head_ref_name}</span>}
                        {pr.additions !== undefined && pr.deletions !== undefined && (
                          <span> · +{pr.additions} -{pr.deletions}</span>
                        )}
                      </div>
                    </div>
                    <div className="review-pr-row-actions">
                      <button
                        type="button"
                        className="secondary-btn-sm"
                        onClick={(event) => openPrModal(pr, event?.currentTarget)}
                      >
                        详情 / 检出
                      </button>
                      {pr.url && (
                        <button
                          type="button"
                          className="secondary-btn-sm"
                          disabled={prActionBusy}
                          onClick={() => void runPrAction(isCurrent => openReviewLink(pr.url!, () => onOpenRemotePullRequest ? onOpenRemotePullRequest(pr.url!) : openPrModal(pr), isCurrent))}
                        >
                          打开链接
                        </button>
                      )}
                      <button
                        type="button"
                        className="primary-btn-sm"
                        disabled
                        title="尚未接入选定账号与固定远程提交比较，不会回退到本地同名分支"
                        onClick={() => void runPrAction(isCurrent => runPullRequestReview(pr, onStartReview, isCurrent))}
                      >
                        私人 PR 审查（未接入）
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* PR Detail & Checkout Modal */}
      {selectedPr && (
        <div
          className="review-pr-modal-backdrop"
          onClick={closePrModal}
        >
          <div
            className="review-pr-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-pr-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="review-pr-modal-header">
              <div>
                <span className="review-pr-number">
                  Pull Request #{selectedPr.number}
                </span>
                <h3 id="review-pr-modal-title">{selectedPr.title}</h3>
              </div>
              <button
                ref={prModalCloseRef}
                type="button"
                className="review-pr-modal-close"
                aria-label="关闭"
                onClick={closePrModal}
              >
                ✕
              </button>
            </div>

            {prActionError && (
              <div className="error-banner" role="alert" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <span>{prActionError}</span>
                <button type="button" className="secondary-btn-sm" aria-label="关闭错误提示" onClick={() => setPrActionError(null)}>
                  关闭
                </button>
              </div>
            )}

            {checkoutMsg && (
              <div className="review-pr-checkout-msg">
                {checkoutMsg}
              </div>
            )}

            <div className="review-pr-meta-grid">
              <div>
                <span className="review-pr-meta-label">源分支: </span>
                <code>{selectedPr.head_ref_name || "未知"}</code>
              </div>
              <div>
                <span className="review-pr-meta-label">目标分支: </span>
                <code>{selectedPr.base_ref_name || "main"}</code>
              </div>
              <div>
                <span className="review-pr-meta-label">作者: </span>
                <strong>{selectedPr.author || "未知"}</strong>
              </div>
              <div>
                <span className="review-pr-meta-label">代码改动: </span>
                <span className="review-pr-additions">+{selectedPr.additions || 0}</span> / <span className="review-pr-deletions">-{selectedPr.deletions || 0}</span>
              </div>
            </div>

            <div className="review-pr-modal-actions">
              {selectedPr.head_ref_name && (
                <button
                  type="button"
                  className="secondary-btn-sm"
                  disabled={checkoutLoading}
                  onClick={() => handleCheckoutBranch(selectedPr.head_ref_name!)}
                >
                  {checkoutLoading ? "正在检出…" : `检出分支 (${selectedPr.head_ref_name})`}
                </button>
              )}
              <button
                type="button"
                className="primary-btn-sm"
                disabled
                title="尚未接入选定账号与固定远程提交比较，不会回退到本地同名分支"
                onClick={() => void runPrAction(isCurrent => runPullRequestReview(selectedPr, onStartReview, isCurrent))}
              >
                私人 PR 审查（未接入）
              </button>
              {selectedPr.url && (
                <button
                  type="button"
                  className="secondary-btn-sm"
                  disabled={prActionBusy}
                  onClick={() => void runPrAction(async (isCurrent) => {
                    const url = selectedPr.url!;
                    if (typeof openWebLink === "function") {
                      try {
                        await openWebLink(url, isCurrent);
                        return;
                      } catch (error) {
                        const parsed = new URL(url);
                        if (parsed.protocol !== "https:" || parsed.username || parsed.password) throw error;
                        if (typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window)) {
                          window.open(parsed.href, "_blank", "noopener,noreferrer");
                          return;
                        }
                        throw error;
                      }
                    }
                    await tauriInvoke("review_link_open", { url });
                  })}
                >
                  GitHub 查看
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {reviewResult ? (
        <section className="review-last-result" aria-label="最近一次审查">
          <div className="review-last-result-title" role="status">最近一次审查 · {{ starting: "正在启动", running: "审查中", completed: "已完成", failed: "失败", interrupted: "已中断", unknown: "状态未确认" }[reviewResult.status]}</div>
          {reviewResult.error && <div className="error-banner">{reviewResult.error}</div>}
          {reviewResult.text ? <MarkdownView content={reviewResult.text} /> : <div className="review-actions-hint">{reviewResult.status === "completed" ? "未返回审查文本" : "尚未收到审查文本"}</div>}
          {reviewFindings.map(finding => <article className="review-finding" key={finding.id}>
            <strong>{finding.title}</strong>
            <button type="button" className="mini-link-btn" disabled={!onOpenReviewFinding} onClick={() => onOpenReviewFinding?.(finding)}>{finding.file}:{finding.startLine}{finding.endLine !== finding.startLine ? `–${finding.endLine}` : ""}</button>
            <MarkdownView content={finding.body} />
          </article>)}
          {unresolvedFindings.map(finding => <article className="review-finding" key={finding.id}>
            <strong>{finding.title}</strong>
            <div>{finding.file}:{finding.startLine}–{finding.endLine}</div>
            <MarkdownView content={finding.body} />
            <span className="review-actions-hint">{finding.reason}</span>
          </article>)}
        </section>
      ) : lastResult && (
        <div className="review-last-result" style={{ marginTop: 16 }}>
          <div className="review-last-result-title">最近一次审查</div>
          <div className="review-last-result-body">{lastResult}</div>
        </div>
      )}

      {!workspacePath && (
        <div className="review-empty-hint">
          请先在左侧选择一个工作区目录，然后开始代码审查。
        </div>
      )}
    </div>
  );
};
