import React, { useEffect, useRef, useState } from "react";
import type { GitKey, GitPreferencesState, GitPreservedDraft, GitPullRequestMergeMethod, ReviewDelivery } from "../gitPreferences";
import "./SettingsGeneralRows.css";
import "./GitSettings.css";

const mergeMethodOptions: readonly { value: GitPullRequestMergeMethod; label: string }[] = [
  { value: "merge", label: "合并" },
  { value: "squash", label: "压缩合并" },
];

const reviewDeliveryOptions: readonly { value: ReviewDelivery; label: string }[] = [
  { value: "inline", label: "内联" },
  { value: "detached", label: "单独" },
];

const instructions = [
  { key: "git-commit-instructions", title: "提交指令", subtitle: "将添加到提交信息生成提示中", placeholder: "添加提交信息指引…" },
  { key: "git-pr-instructions", title: "Pull Request 指令", subtitle: "将添加到 PR 标题/描述生成提示中", placeholder: "添加 Pull Request 指引…" },
] as const;
type InstructionKey = typeof instructions[number]["key"];

// Official 26.1120.6357.0 checkmark-lg-light-16 (ClXH)
function CheckmarkIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M12.7216 2.99666C12.8863 2.75824 13.2125 2.69837 13.4511 2.86287C13.6895 3.0274 13.75 3.35377 13.5858 3.59236L7.20011 12.8472C6.97922 13.1685 6.52057 13.2111 6.24405 12.9361L2.45987 9.18123C2.25451 8.97704 2.25305 8.64475 2.45694 8.43904C2.66115 8.23343 2.99433 8.23205 3.20011 8.43611L6.62296 11.8326L12.7216 2.99666Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function GitSettings({ state }: { state: GitPreferencesState }) {
  const preserved = state.preservedDrafts;
  const initialDrafts: Record<InstructionKey, string | null> = { "git-commit-instructions": null, "git-pr-instructions": null };
  const initialStatus: Partial<Record<InstructionKey, "saving" | "saved" | "error" | "dirty">> = {};
  for (const { key } of instructions) {
    const record = preserved?.get(key);
    if (!record) continue;
    if (record.value !== state.preferences[key]) {
      initialDrafts[key] = record.value;
      initialStatus[key] = record.state === "error" ? "error" : "saving";
    } else if (record.state === "error") {
      preserved?.delete(key);
    }
  }
  const savedInitialBranch = state.preferences["git-branch-prefix"] ?? "codex/";
  const initialBranchRecord = preserved?.get("git-branch-prefix");
  let initialBranchDraft: string | null = null;
  let initialBranchStatus: "idle" | "saving" | "saved" | "error" = "idle";
  if (initialBranchRecord) {
    if (initialBranchRecord.value !== savedInitialBranch) {
      initialBranchDraft = initialBranchRecord.value;
      initialBranchStatus = initialBranchRecord.state === "error" ? "error" : "saving";
    } else if (initialBranchRecord.state === "error") {
      preserved?.delete("git-branch-prefix");
    }
  }

  const [drafts, setDrafts] = useState<Record<InstructionKey, string | null>>(initialDrafts);
  const [status, setStatus] = useState<Partial<Record<InstructionKey, "saving" | "saved" | "error" | "dirty">>>(initialStatus);
  const [branchDraft, setBranchDraft] = useState<string | null>(initialBranchDraft);
  const [branchStatus, setBranchStatus] = useState<"idle" | "saving" | "saved" | "error">(initialBranchStatus);
  const [mergeMethodSaving, setMergeMethodSaving] = useState(false);
  const [mergeMethodSaved, setMergeMethodSaved] = useState(false);
  const [mergeMethodError, setMergeMethodError] = useState(false);
  const [draftPrSaving, setDraftPrSaving] = useState(false);
  const [draftPrSaved, setDraftPrSaved] = useState(false);
  const [draftPrError, setDraftPrError] = useState(false);
  const [reviewDeliverySaving, setReviewDeliverySaving] = useState(false);
  const [reviewDeliveryError, setReviewDeliveryError] = useState(false);

  const latest = useRef(state); latest.current = state;
  const draft = useRef(drafts); draft.current = drafts;
  const statusRef = useRef(status); statusRef.current = status;
  const branchDraftRef = useRef<string | null>(branchDraft); branchDraftRef.current = branchDraft;
  const branchStatusRef = useRef(branchStatus); branchStatusRef.current = branchStatus;
  const mounted = useRef(true);
  const sequence = useRef<Record<InstructionKey, number>>({ "git-commit-instructions": 0, "git-pr-instructions": 0 });
  const branchSequence = useRef(0);
  const mergeMethodSequence = useRef(0);
  const draftPrSequence = useRef(0);
  const reviewDeliverySequence = useRef(0);
  const timers = useRef<Partial<Record<InstructionKey, number>>>({});
  const feedback = useRef<Partial<Record<InstructionKey, number>>>({});
  const branchFeedback = useRef<number | undefined>(undefined);
  const mergeMethodFeedback = useRef<number | undefined>(undefined);
  const draftPrFeedback = useRef<number | undefined>(undefined);
  const pending = useRef(new Map<InstructionKey, { value: string; promise: Promise<boolean> }>());
  const pendingBranch = useRef<{ value: string; promise: Promise<boolean> } | null>(null);

  const flush = (key: InstructionKey, showState = true): Promise<boolean> => {
    window.clearTimeout(timers.current[key]); delete timers.current[key];
    const value = draft.current[key] ?? latest.current.preferences[key], before = pending.current.get(key);
    if (before?.value === value) return before.promise;
    if (!latest.current.instructionsReady) return Promise.resolve(false);
    if (!before && value === latest.current.preferences[key]) {
      latest.current.preservedDrafts?.delete(key);
      if (mounted.current && draft.current[key] !== null) {
        draft.current = { ...draft.current, [key]: null }; setDrafts(draft.current);
        setStatus(current => ({ ...current, [key]: undefined }));
      }
      return Promise.resolve(true);
    }
    latest.current.preservedDrafts?.delete(key);
    const ticket = ++sequence.current[key];
    if (showState && mounted.current) setStatus(current => ({ ...current, [key]: "saving" }));
    const promise = latest.current.save(key, value).then(ok => {
      if (!mounted.current || sequence.current[key] !== ticket) return ok;
      if (!ok) { setStatus(current => ({ ...current, [key]: "error" })); return false; }
      if (draft.current[key] !== value) { setStatus(current => ({ ...current, [key]: "dirty" })); return true; }
      draft.current = { ...draft.current, [key]: null }; setDrafts(draft.current);
      setStatus(current => ({ ...current, [key]: "saved" }));
      feedback.current[key] = window.setTimeout(() => { if (mounted.current) setStatus(current => ({ ...current, [key]: undefined })); }, 3000);
      return true;
    }).finally(() => { if (pending.current.get(key)?.promise === promise) pending.current.delete(key); });
    pending.current.set(key, { value, promise });
    return promise;
  };

  const flushBranch = (showState = true): Promise<boolean> => {
    window.clearTimeout(branchFeedback.current);
    const saved = latest.current.preferences["git-branch-prefix"] ?? "codex/";
    const value = branchDraftRef.current ?? saved;
    const before = pendingBranch.current;
    if (before?.value === value) return before.promise;
    if (!latest.current.instructionsReady) return Promise.resolve(false);
    if (!before && value === saved) {
      latest.current.preservedDrafts?.delete("git-branch-prefix");
      if (mounted.current && branchDraftRef.current !== null) {
        branchDraftRef.current = null;
        setBranchDraft(null);
        setBranchStatus("idle");
      }
      return Promise.resolve(true);
    }
    latest.current.preservedDrafts?.delete("git-branch-prefix");
    const ticket = ++branchSequence.current;
    if (showState && mounted.current) setBranchStatus("saving");
    const promise = latest.current.save("git-branch-prefix", value).then(ok => {
      if (!mounted.current || branchSequence.current !== ticket) return ok;
      if (!ok) { setBranchStatus("error"); return false; }
      if (branchDraftRef.current !== null && branchDraftRef.current !== value) {
        setBranchStatus("idle");
        return true;
      }
      branchDraftRef.current = null;
      setBranchDraft(null);
      setBranchStatus("saved");
      branchFeedback.current = window.setTimeout(() => {
        if (mounted.current && branchSequence.current === ticket) setBranchStatus("idle");
      }, 3000);
      return true;
    }).finally(() => {
      if (pendingBranch.current?.promise === promise) pendingBranch.current = null;
    });
    pendingBranch.current = { value, promise };
    return promise;
  };

  const change = (key: InstructionKey, value: string) => {
    latest.current.preservedDrafts?.delete(key);
    draft.current = { ...draft.current, [key]: value }; setDrafts(draft.current);
    window.clearTimeout(timers.current[key]); window.clearTimeout(feedback.current[key]);
    setStatus(current => ({ ...current, [key]: "dirty" }));
    timers.current[key] = window.setTimeout(() => { void flush(key); }, 3000);
  };

  useEffect(() => {
    mounted.current = true;
    const preservedMap = latest.current.preservedDrafts;
    const pendingBranchRecord = preservedMap?.get("git-branch-prefix");
    if (pendingBranchRecord?.state === "pending" && branchDraftRef.current === pendingBranchRecord.value) {
      const ticket = ++branchSequence.current;
      const value = pendingBranchRecord.value;
      const promise = pendingBranchRecord.promise;
      pendingBranch.current = { value, promise };
      void promise.then(ok => {
        if (pendingBranch.current?.promise === promise) pendingBranch.current = null;
        if (!mounted.current || branchSequence.current !== ticket) return;
        if (!ok) { setBranchStatus("error"); return; }
        if (branchDraftRef.current !== null && branchDraftRef.current !== value) { setBranchStatus("idle"); return; }
        branchDraftRef.current = null;
        setBranchDraft(null);
        setBranchStatus("saved");
        branchFeedback.current = window.setTimeout(() => {
          if (mounted.current && branchSequence.current === ticket) setBranchStatus("idle");
        }, 3000);
      });
    }
    for (const { key } of instructions) {
      const pendingRecord = preservedMap?.get(key);
      if (pendingRecord?.state === "pending" && draft.current[key] === pendingRecord.value) {
        const ticket = ++sequence.current[key];
        const value = pendingRecord.value;
        const promise = pendingRecord.promise;
        pending.current.set(key, { value, promise });
        void promise.then(ok => {
          if (pending.current.get(key)?.promise === promise) pending.current.delete(key);
          if (!mounted.current || sequence.current[key] !== ticket) return;
          if (!ok) { setStatus(current => ({ ...current, [key]: "error" })); return; }
          if (draft.current[key] !== value) { setStatus(current => ({ ...current, [key]: "dirty" })); return; }
          draft.current = { ...draft.current, [key]: null }; setDrafts(draft.current);
          setStatus(current => ({ ...current, [key]: "saved" }));
          feedback.current[key] = window.setTimeout(() => { if (mounted.current) setStatus(current => ({ ...current, [key]: undefined })); }, 3000);
        });
      }
    }
    const trackUnmountFlush = (key: GitKey, value: string, saved: string, promise: Promise<boolean>) => {
      const map = latest.current.preservedDrafts;
      if (!map) return;
      const record: GitPreservedDraft = { value, saved, state: "pending", promise };
      map.set(key, record);
      void promise.then(ok => {
        if (map.get(key) !== record) return;
        if (ok) map.delete(key);
        else record.state = "error";
      });
    };
    return () => {
      mounted.current = false;
      window.clearTimeout(branchFeedback.current);
      window.clearTimeout(mergeMethodFeedback.current);
      window.clearTimeout(draftPrFeedback.current);
      if (branchDraftRef.current !== null) {
        const value = branchDraftRef.current;
        const saved = latest.current.preferences["git-branch-prefix"] ?? "codex/";
        if (branchStatusRef.current === "error" && !pendingBranch.current) {
          latest.current.preservedDrafts?.set("git-branch-prefix", { value, saved, state: "error", promise: Promise.resolve(false) });
        } else {
          trackUnmountFlush("git-branch-prefix", value, saved, flushBranch(false));
        }
      }
      for (const { key } of instructions) {
        window.clearTimeout(timers.current[key]);
        window.clearTimeout(feedback.current[key]);
        if (draft.current[key] !== null) {
          const value = draft.current[key]!;
          const saved = latest.current.preferences[key];
          if (statusRef.current[key] === "error" && !pending.current.has(key)) {
            latest.current.preservedDrafts?.set(key, { value, saved, state: "error", promise: Promise.resolve(false) });
          } else {
            trackUnmountFlush(key, value, saved, flush(key, false));
          }
        }
      }
    };
  }, []);

  useEffect(() => {
    if (!state.instructionsReady) return;
    for (const { key } of instructions) if (draft.current[key] !== null && !timers.current[key] && !pending.current.has(key) && status[key] !== "error") timers.current[key] = window.setTimeout(() => { void flush(key); }, 3000);
  }, [state.instructionsReady]);

  const savedBranchPrefix = state.preferences["git-branch-prefix"] ?? "codex/";
  const branchValue = branchDraft ?? savedBranchPrefix;
  const branchSaving = branchStatus === "saving";
  const mergeMethodValue = state.preferences["git-pull-request-merge-method"] ?? "merge";
  const reviewDeliveryValue = state.preferences["reviewDelivery"] ?? "inline";

  const selectMergeMethod = async (next: GitPullRequestMergeMethod) => {
    if (mergeMethodSaving || state.busy || !state.ready) return;
    if (next === mergeMethodValue && !mergeMethodError) return;
    const ticket = ++mergeMethodSequence.current;
    window.clearTimeout(mergeMethodFeedback.current);
    setMergeMethodSaved(false);
    setMergeMethodError(false);
    setMergeMethodSaving(true);
    const ok = await state.save("git-pull-request-merge-method", next);
    if (!mounted.current || mergeMethodSequence.current !== ticket) return;
    setMergeMethodSaving(false);
    if (ok) {
      setMergeMethodSaved(true);
      mergeMethodFeedback.current = window.setTimeout(() => {
        if (mounted.current && mergeMethodSequence.current === ticket) setMergeMethodSaved(false);
      }, 3000);
    } else {
      setMergeMethodError(true);
    }
  };

  const selectReviewDelivery = async (next: ReviewDelivery) => {
    if (reviewDeliverySaving || state.busy || !state.ready) return;
    if (next === reviewDeliveryValue && !reviewDeliveryError) return;
    const ticket = ++reviewDeliverySequence.current;
    setReviewDeliveryError(false);
    setReviewDeliverySaving(true);
    const ok = await state.save("reviewDelivery", next);
    if (!mounted.current || reviewDeliverySequence.current !== ticket) return;
    setReviewDeliverySaving(false);
    if (!ok) {
      setReviewDeliveryError(true);
    }
  };

  return (
    <div className="settings-scroll-container git-settings">
      <div className="git-settings-top">
        <p className="git-settings-overview">选择应用与你的 Git 代码仓库的交互方式</p>
        {state.error && (
          <div role="alert" className="error-banner git-settings-error-banner">
            <span>{state.error}</span>
            <button
              type="button"
              className="secondary-btn-sm"
              disabled={state.busy}
              onClick={async () => {
                if (latest.current.instructionsReady) {
                  await Promise.all([
                    branchDraftRef.current !== null ? flushBranch() : Promise.resolve(true),
                    ...instructions.map(item => flush(item.key)),
                  ]);
                }
                setMergeMethodError(false);
                setDraftPrError(false);
                setReviewDeliveryError(false);
                await latest.current.reload();
              }}
            >
              重新读取
            </button>
          </div>
        )}
      </div>

      <div className="settings-general-card git-settings-card" role="group" aria-label="Git">
        <div className="settings-general-row">
          <div className="settings-general-copy">
            <label htmlFor="git-review-mode">基于 Git 的审查</label>
            <p id="git-review-mode-desc">关闭时，“更改”面板仅显示“最近一轮”，且不会在后台执行 Git 操作</p>
          </div>
          <div className="settings-general-control">
            <input
              id="git-review-mode"
              type="checkbox"
              role="switch"
              className="git-switch"
              aria-label="基于 Git 的审查"
              aria-describedby="git-review-mode-desc"
              disabled={state.busy || !state.ready}
              checked={state.preferences["git-review-mode"] === "full"}
              onChange={e => void state.save("git-review-mode", e.target.checked ? "full" : "last-turn-only")}
            />
          </div>
        </div>

        <div className="settings-general-row git-branch-prefix-row">
          <div className="settings-general-copy">
            <label htmlFor="git-branch-prefix">分支前缀</label>
            <p id="git-branch-prefix-desc">ChatGPT 创建新分支时使用的前缀</p>
            {branchStatus === "error" && (
              <p role="alert">
                保存分支前缀失败，草稿已保留，请重试。{" "}
                <button
                  type="button"
                  className="secondary-btn-sm"
                  disabled={!state.instructionsReady || branchSaving}
                  onClick={() => void flushBranch()}
                >
                  重试
                </button>
              </p>
            )}
          </div>
          <div className="settings-general-control git-branch-prefix-control">
            <div className="git-saved-anchor git-branch-prefix-field">
              {branchStatus === "saved" && (
                <>
                  <span role="status" aria-label="分支前缀" className="git-sr-only">已保存分支前缀</span>
                  <div aria-hidden="true" className="git-saved-tooltip">
                    <CheckmarkIcon />
                    <span>已保存</span>
                  </div>
                </>
              )}
              <input
                id="git-branch-prefix"
                type="text"
                className="git-branch-prefix-input"
                aria-label="分支前缀"
                aria-describedby="git-branch-prefix-desc"
                aria-busy={branchSaving || undefined}
                placeholder="codex/"
                value={branchValue}
                disabled={!state.instructionsReady}
                readOnly={branchSaving}
                onChange={event => {
                  if (branchSaving) return;
                  latest.current.preservedDrafts?.delete("git-branch-prefix");
                  const next = event.target.value;
                  const stored = next === savedBranchPrefix ? null : next;
                  branchDraftRef.current = stored;
                  setBranchDraft(stored);
                  window.clearTimeout(branchFeedback.current);
                  setBranchStatus("idle");
                }}
                onBlur={() => { void flushBranch(); }}
                onKeyDown={event => {
                  if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
                  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
                    event.preventDefault();
                    event.stopPropagation?.();
                    void flushBranch();
                    return;
                  }
                  if (event.key === "Enter") {
                    event.preventDefault();
                    event.stopPropagation?.();
                    void flushBranch();
                    return;
                  }
                  if (event.key === "Escape" && (branchDraftRef.current !== null || branchStatus === "error")) {
                    event.preventDefault();
                    event.stopPropagation?.();
                    if (branchSaving) return;
                    latest.current.preservedDrafts?.delete("git-branch-prefix");
                    window.clearTimeout(branchFeedback.current);
                    branchDraftRef.current = null;
                    setBranchDraft(null);
                    setBranchStatus("idle");
                  }
                }}
              />
            </div>
          </div>
        </div>

        <div className="settings-general-row">
          <div className="settings-general-copy">
            <span id="git-pull-request-merge-method-label" className="git-setting-label">Pull Request 合并方法</span>
            <p id="git-pull-request-merge-method-desc">选择 ChatGPT 合并 Pull Request 的方式</p>
            {mergeMethodError && <p role="alert">未成功保存 Pull Request 合并方法。请重试。</p>}
          </div>
          <div className="settings-general-control">
            <div className="git-saved-anchor">
              {mergeMethodSaved && (
                <>
                  <span role="status" aria-label="Pull Request 合并方法" className="git-sr-only">已保存</span>
                  <div aria-hidden="true" className="git-saved-tooltip">
                    <CheckmarkIcon />
                    <span>已保存</span>
                  </div>
                </>
              )}
              <div
                id="git-pull-request-merge-method"
                role="group"
                className="git-segmented"
                aria-label="Pull Request 合并方法"
                aria-labelledby="git-pull-request-merge-method-label"
                aria-describedby="git-pull-request-merge-method-desc"
                data-value={mergeMethodValue}
              >
                {mergeMethodOptions.map(option => (
                  <button
                    key={option.value}
                    id={`git-pull-request-merge-method-${option.value}`}
                    type="button"
                    data-value={option.value}
                    aria-label={option.label}
                    aria-pressed={mergeMethodValue === option.value}
                    disabled={state.busy || !state.ready || mergeMethodSaving}
                    onClick={() => void selectMergeMethod(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="settings-general-row">
          <div className="settings-general-copy">
            <label htmlFor="git-always-force-push">始终强制推送</label>
            <p id="git-always-force-push-desc">从 ChatGPT 推送时使用 --force-with-lease</p>
          </div>
          <div className="settings-general-control">
            <input
              id="git-always-force-push"
              type="checkbox"
              role="switch"
              className="git-switch"
              aria-label="始终强制推送"
              aria-describedby="git-always-force-push-desc"
              disabled={state.busy || !state.ready}
              checked={state.preferences["git-always-force-push"]}
              onChange={e => void state.save("git-always-force-push", e.target.checked)}
            />
          </div>
        </div>

        <div className="settings-general-row">
          <div className="settings-general-copy">
            <label htmlFor="git-create-pull-request-as-draft">创建草稿 Pull Request</label>
            <p id="git-create-pull-request-as-draft-desc">从 ChatGPT 创建 PR 时默认使用草稿 Pull Request</p>
            {draftPrError && <p role="alert">未成功保存创建草稿 Pull Request 设置。请重试。</p>}
          </div>
          <div className="settings-general-control">
            <div className="git-saved-anchor">
              {draftPrSaved && (
                <>
                  <span role="status" aria-label="创建草稿 Pull Request" className="git-sr-only">已保存</span>
                  <div aria-hidden="true" className="git-saved-tooltip">
                    <CheckmarkIcon />
                    <span>已保存</span>
                  </div>
                </>
              )}
              <input
                id="git-create-pull-request-as-draft"
                type="checkbox"
                role="switch"
                className="git-switch"
                aria-label="创建草稿 Pull Request"
                aria-describedby="git-create-pull-request-as-draft-desc"
                disabled={state.busy || !state.ready || draftPrSaving}
                checked={state.preferences["git-create-pull-request-as-draft"]}
                onChange={async e => {
                  if (draftPrSaving) return;
                  const ticket = ++draftPrSequence.current;
                  window.clearTimeout(draftPrFeedback.current);
                  setDraftPrSaved(false);
                  setDraftPrError(false);
                  setDraftPrSaving(true);
                  const ok = await state.save("git-create-pull-request-as-draft", e.target.checked);
                  if (!mounted.current || draftPrSequence.current !== ticket) return;
                  setDraftPrSaving(false);
                  if (ok) {
                    setDraftPrSaved(true);
                    draftPrFeedback.current = window.setTimeout(() => {
                      if (mounted.current && draftPrSequence.current === ticket) setDraftPrSaved(false);
                    }, 3000);
                  } else {
                    setDraftPrError(true);
                  }
                }}
              />
            </div>
          </div>
        </div>

        <div className="settings-general-row">
          <div className="settings-general-copy">
            <span id="git-review-delivery-label" className="git-setting-label">审查结果呈现方式</span>
            <p id="git-review-delivery-desc">尽可能在当前聊天中启动 /review，或启动单独的审查聊天</p>
            {reviewDeliveryError && <p role="alert">代码审查呈现方式的偏好设置保存失败</p>}
          </div>
          <div className="settings-general-control">
            <div
              id="git-review-delivery"
              role="group"
              className="git-segmented"
              aria-label="审查结果呈现方式"
              aria-labelledby="git-review-delivery-label"
              aria-describedby="git-review-delivery-desc"
              data-value={reviewDeliveryValue}
            >
              {reviewDeliveryOptions.map(option => (
                <button
                  key={option.value}
                  id={`git-review-delivery-${option.value}`}
                  type="button"
                  data-value={option.value}
                  aria-label={option.label}
                  aria-pressed={reviewDeliveryValue === option.value}
                  disabled={state.busy || !state.ready || reviewDeliverySaving}
                  onClick={() => void selectReviewDelivery(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {instructions.map(item => {
        const value = drafts[item.key] ?? state.preferences[item.key];
        const dirty = drafts[item.key] !== null && (value !== state.preferences[item.key] || pending.current.has(item.key));
        return (
          <section className="git-instructions" data-git-instruction={item.title} key={item.key}>
            <div className="git-instructions-header">
              <div className="git-instructions-heading">
                <h4>{item.title}</h4>
                <p>{item.subtitle}</p>
              </div>
              <div className="git-instructions-actions">
                {(dirty || status[item.key] === "saving" || status[item.key] === "error") && (
                  <button
                    type="button"
                    className="secondary-btn-sm git-instructions-save"
                    disabled={!state.instructionsReady || status[item.key] === "saving"}
                    onClick={() => void flush(item.key)}
                  >
                    {status[item.key] === "saving" ? "保存中…" : "保存"}
                  </button>
                )}
                {!dirty && status[item.key] === "saved" && (
                  <span role="status" aria-live="polite" className="git-instructions-saved">
                    <CheckmarkIcon />
                    <span>已保存</span>
                  </span>
                )}
              </div>
            </div>
            <textarea
              aria-label={item.title}
              rows={6}
              placeholder={item.placeholder}
              value={value}
              disabled={!state.instructionsReady}
              onChange={event => change(item.key, event.target.value)}
              onKeyDown={event => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
                  event.preventDefault();
                  void flush(item.key);
                }
              }}
            />
            {status[item.key] === "error" && (
              <p role="alert" className="git-instructions-error">保存失败，草稿已保留，请重试。</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
