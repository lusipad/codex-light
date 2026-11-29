import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CommandExecutionApprovalDecision,
  CommandExecutionRequestApprovalParams,
  FileChangeRequestApprovalParams,
  PermissionsRequestApprovalParams,
  ToolRequestUserInputParams,
  ToolRequestUserInputQuestion,
  classifyServerRequest,
  commandApprovalResponse,
  describeCommand,
  elicitationResponse,
  fileChangeApprovalResponse,
  isLegacyApprovalMethod,
  legacyReviewResponse,
  permissionsApprovalResponse,
  userInputResponse,
} from "../protocol";
import { PendingServerRequest } from "../types";
import { pendingRequestKey, type RequestResponseState } from "../approvalRequests";
import { isTauriRuntime, tauriInvoke } from "../bridge";
import { ShieldIcon, HandApprovalIcon, CheckIcon, CloseIcon, DiffIcon } from "./Icons";

interface ApprovalCenterProps {
  requests: PendingServerRequest[];
  onRespond: (id: any, result: any, generation: number) => void;
  onRespondError: (id: any, message: string, generation: number) => void;
  responseStates?: Record<string, RequestResponseState>;
  onRefresh?: () => void;
}

/**
 * Approval / interactive-request surface, replaced the previous generic card.
 * Wire shapes mirror the official Codex app (verified against app.asar renderer):
 *  - command:   { decision: "accept" | "acceptForSession" | {acceptWithExecpolicyAmendment} | {applyNetworkPolicyAmendment} | "decline" | "cancel" }
 *  - fileChange:{ decision: "accept" | "acceptForSession" | "decline" | "cancel" }
 *  - permissions:{ permissions: {fileSystem, network}|{}, scope: "turn"|"session", strictAutoReview }
 *  - userInput: { answers: { [questionId]: { answers: string[] } } }
 *  - optionPicker:{ action: "submit"|"skip"|"dismiss", selectedOptions: string[], freeformAnswer: string|null }
 */
export const ApprovalCenter: React.FC<ApprovalCenterProps> = ({
  requests,
  onRespond,
  onRespondError,
  responseStates = {},
  onRefresh,
}) => {
  const centerRef = useRef<HTMLDivElement>(null);
  const submittedRef = useRef(new Map<string, RequestResponseState | undefined>());
  useEffect(() => {
    const handleCommand = (event: Event) => {
      if (event.defaultPrevented || !document.hasFocus()) return;
      const id = (event as CustomEvent<{ id: string }>).detail?.id;
      if (id !== "approval-approve" && id !== "approval-decline") return;
      const active = document.activeElement;
      if (!active || !centerRef.current?.contains(active) ||
          active.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='dialog'], [role='menu']")) return;
      const card = active.closest<HTMLElement>("[data-keyboard-approval]");
      if (!card) return;
      if (id === "approval-approve" && active !== card) {
        const interactive = active.closest<HTMLElement>("button, a, label, [role='button']");
        if (interactive && !interactive.classList?.contains("btn-approve")) return;
      }
      const key = card.dataset.keyboardApproval;
      const request = requests.find(req => pendingRequestKey(req) === key);
      if (!request || !key || request.responseDeliveryUnknown || responseStates[key]?.sending) return;
      const kind = classifyServerRequest(request.method, request.params);
      const isOptionPickerDecline =
        id === "approval-decline" && request.method === "item/tool/requestOptionPicker";
      if (kind !== "command" && kind !== "fileChange" && kind !== "permissions" && !isOptionPickerDecline) return;
      if (submittedRef.current.has(key) &&
          (!responseStates[key]?.error || submittedRef.current.get(key) === responseStates[key])) return;
      const button = card.querySelector<HTMLButtonElement>(id === "approval-approve" ? ".btn-approve" : ".btn-decline");
      if (!button || button.disabled || button.closest("fieldset:disabled")) return;
      submittedRef.current.set(key, responseStates[key]);
      event.preventDefault();
      // Reuse the visible action: checkbox, permission scope, legacy wire shape and generation stay identical.
      button.click();
    };
    window.addEventListener("codex:keyboard-command", handleCommand);
    return () => window.removeEventListener("codex:keyboard-command", handleCommand);
  }, [requests, responseStates]);
  if (!requests.length) return null;
  return (
    <div className="approval-center" ref={centerRef}>
      {requests.map((req) => {
        const key = pendingRequestKey(req);
        const state = responseStates[key];
        return (
          <div key={key} id={`approval-${key}`} data-keyboard-approval={key} tabIndex={-1}>
            {state?.sending && <div role="status">正在发送响应…</div>}
            {req.responseDeliveryUnknown ? (
              <div role="alert">
                无法确认响应是否已送达，已暂停重复提交。请等待服务器确认或连接恢复。
                {onRefresh && <button type="button" onClick={onRefresh}>刷新状态</button>}
              </div>
            ) : state?.error && <div role="alert">{state.error}；请求仍待处理，可重试。</div>}
            <fieldset disabled={Boolean(state?.sending || req.responseDeliveryUnknown)} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
              <ApprovalCard
                request={req}
                onRespond={(id, result) => onRespond(id, result, req.generation)}
                onRespondError={(id, message) => onRespondError(id, message, req.generation)}
              />
            </fieldset>
          </div>
        );
      })}
    </div>
  );
};

const ApprovalCard: React.FC<{
  request: PendingServerRequest;
  onRespond: (id: any, result: any) => void;
  onRespondError: (id: any, message: string) => void;
}> = ({ request, onRespond, onRespondError }) => {
  if (request.method === "codex-native/schedule/requestApproval") {
    const draft = request.params?.arguments ?? {};
    return (
      <CardShell
        tone="info"
        icon={<HandApprovalIcon size={18} />}
        title="在此聊天中创建定时任务"
        subtitle={draft.name}
        footer={
          <>
            <button type="button" className="btn-approve" onClick={() => onRespond(request.id, { decision: "create" })}>
              <CheckIcon size={14} /> 创建
            </button>
            <button type="button" className="btn-decline" onClick={() => onRespond(request.id, { decision: "decline" })}>
              拒绝
            </button>
          </>
        }
      >
        <div>{draft.status === "PAUSED" ? "创建后暂停" : "创建后启用"}</div>
        <code>{draft.rrule}</code>
        <pre className="approval-raw-json">{draft.prompt}</pre>
      </CardShell>
    );
  }
  const kind = classifyServerRequest(request.method, request.params);
  switch (kind) {
    case "command":
      return <CommandApprovalCard request={request} onRespond={onRespond} onRespondError={onRespondError} />;
    case "fileChange":
      return <FileChangeApprovalCard request={request} onRespond={onRespond} onRespondError={onRespondError} />;
    case "permissions":
      return <PermissionsApprovalCard request={request} onRespond={onRespond} onRespondError={onRespondError} />;
    case "userInput":
      return <UserInputCard request={request} onRespond={onRespond} />;
    case "elicitation":
      return <ElicitationCard request={request} onRespond={onRespond} />;
    default:
      return <GenericRequestCard request={request} onRespond={onRespond} onRespondError={onRespondError} />;
  }
};

/* ------------------------------------------------------------------ */

const CardShell: React.FC<{
  tone?: "warn" | "info";
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}> = ({ tone = "warn", icon, title, subtitle, children, footer }) => (
  <div className={`approval-card approval-${tone}`}>
    <div className="approval-header">
      {icon ?? <ShieldIcon size={18} />}
      <div className="approval-heading">
        <strong>{title}</strong>
        {subtitle && <span className="approval-subtitle">{subtitle}</span>}
      </div>
      <span className={`approval-risk-dot risk-${tone}`} aria-hidden="true" />
    </div>
    <div className="approval-body">{children}</div>
    <div className="approval-btn-group">{footer}</div>
  </div>
);

const CommandApprovalCard: React.FC<{
  request: PendingServerRequest;
  onRespond: (id: any, result: any) => void;
  onRespondError: (id: any, message: string) => void;
}> = ({ request, onRespond, onRespondError }) => {
  const params = (request.params ?? {}) as CommandExecutionRequestApprovalParams;
  const [rememberExec, setRememberExec] = useState(false);
  const legacy = isLegacyApprovalMethod(request.method);
  const command = describeCommand(params);
  const cwd = params.cwd || "";
  const reason = params.reason || "";
  const network = params.networkApprovalContext;
  const amendment = params.proposedExecpolicyAmendment;
  const networkAmendments = params.proposedNetworkPolicyAmendments || [];

  const answer = (decision: CommandExecutionApprovalDecision) => {
    if (legacy) {
      if (decision === "accept") return onRespond(request.id, legacyReviewResponse("approved"));
      if (decision === "acceptForSession") {
        return onRespond(request.id, legacyReviewResponse("approved_for_session"));
      }
      if (decision === "decline") return onRespond(request.id, legacyReviewResponse("denied"));
      if (decision === "cancel") return onRespond(request.id, legacyReviewResponse("abort"));
      if (typeof decision === "object" && "acceptWithExecpolicyAmendment" in decision) {
        return onRespond(request.id, {
          decision: {
            approved_execpolicy_amendment: {
              proposed_execpolicy_amendment:
                decision.acceptWithExecpolicyAmendment.execpolicy_amendment,
            },
          },
        });
      }
      if (typeof decision === "object" && "applyNetworkPolicyAmendment" in decision) {
        return onRespond(request.id, {
          decision: {
            network_policy_amendment: {
              network_policy_amendment:
                decision.applyNetworkPolicyAmendment.network_policy_amendment,
            },
          },
        });
      }
    }
    return onRespond(request.id, commandApprovalResponse(decision));
  };

  return (
    <CardShell
      title={params.kind === "writeStdin" ? "需要确认终端输入" : "需要批准命令执行"}
      subtitle={reason || "Codex 请求在当前工作区运行命令"}
      footer={
        <>
          <button
            type="button"
            className="btn-approve"
            onClick={() => {
              if (rememberExec && amendment?.length) {
                answer({ acceptWithExecpolicyAmendment: { execpolicy_amendment: amendment } });
              } else {
                answer("accept");
              }
            }}
          >
            <CheckIcon size={14} /> 允许一次
          </button>
          <button
            type="button"
            className="btn-session"
            onClick={() => answer("acceptForSession")}
          >
            本会话允许
          </button>
          {networkAmendments.map((netAmendment, idx) => {
            const isDeny = netAmendment.action === "deny";
            const actionLabel = isDeny ? "始终拒绝" : "始终允许";
            return (
              <button
                key={`${netAmendment.action}:${netAmendment.host}:${idx}`}
                type="button"
                className="btn-session"
                onClick={() =>
                  answer({
                    applyNetworkPolicyAmendment: {
                      network_policy_amendment: netAmendment,
                    },
                  })
                }
                title={`${actionLabel}主机 ${netAmendment.host}`}
              >
                {actionLabel} {netAmendment.host}
              </button>
            );
          })}
          <button type="button" className="btn-decline" onClick={() => answer("decline")}>
            拒绝
          </button>
          <button type="button" className="btn-cancel" onClick={() => answer("cancel")}>
            <CloseIcon size={14} /> 拒绝并中断
          </button>
        </>
      }
    >
      {command && (
        <div className="approval-command-block">
          <code>
            <span className="shell-prompt">$</span> {command}
          </code>
        </div>
      )}
      {cwd && (
        <div className="approval-meta-line">
          <span className="approval-meta-label">工作目录</span>
          <span className="mono ellipsis" title={cwd}>
            {cwd}
          </span>
        </div>
      )}
      {network && (
        <div className="approval-meta-line">
          <span className="approval-meta-label">网络访问</span>
          <span className="mono">
            {network.protocol}://{network.host}
          </span>
        </div>
      )}
      {reason && <div className="approval-reason">{reason}</div>}
      {amendment && amendment.length > 0 && (
        <label className="approval-checkbox-row">
          <input
            type="checkbox"
            checked={rememberExec}
            onChange={(e) => setRememberExec(e.target.checked)}
          />
          <span>
            记住此规则（{amendment.join(" ")}），以后同类命令不再询问
          </span>
        </label>
      )}
    </CardShell>
  );
};

const FileChangeApprovalCard: React.FC<{
  request: PendingServerRequest;
  onRespond: (id: any, result: any) => void;
  onRespondError: (id: any, message: string) => void;
}> = ({ request, onRespond }) => {
  const params = (request.params ?? {}) as FileChangeRequestApprovalParams;
  const legacy = isLegacyApprovalMethod(request.method);
  const decide = (decision: "accept" | "acceptForSession" | "decline" | "cancel") => {
    if (legacy) {
      const mapping: Record<string, any> = {
        accept: "approved",
        acceptForSession: "approved_for_session",
        decline: "denied",
        cancel: "abort",
      };
      return onRespond(request.id, legacyReviewResponse(mapping[decision]));
    }
    return onRespond(request.id, fileChangeApprovalResponse(decision));
  };
  return (
    <CardShell
      icon={<DiffIcon size={18} />}
      title="需要批准文件变更"
      subtitle={params.reason || "Codex 请求在工作区写入文件"}
      footer={
        <>
          <button
            type="button"
            className="btn-approve"
            onClick={() => decide("accept")}
          >
            <CheckIcon size={14} /> 允许本次变更
          </button>
          <button
            type="button"
            className="btn-session"
            onClick={() => decide("acceptForSession")}
          >
            本会话始终允许
          </button>
          <button
            type="button"
            className="btn-decline"
            onClick={() => decide("decline")}
          >
            拒绝
          </button>
          <button
            type="button"
            className="btn-cancel"
            onClick={() => decide("cancel")}
          >
            <CloseIcon size={14} /> 拒绝并中断
          </button>
        </>
      }
    >
      {params.grantRoot && (
        <div className="approval-meta-line">
          <span className="approval-meta-label">额外写入根目录</span>
          <span className="mono ellipsis" title={params.grantRoot}>
            {params.grantRoot}
          </span>
        </div>
      )}
      <div className="approval-hint">
        变更内容会显示在本轮 diff 中，可在右侧「变更」面板审阅后再决定。
      </div>
    </CardShell>
  );
};

function describePermissionPath(path: any): string {
  if (!path) return "";
  if (typeof path === "string") return path;
  if (path.type === "path") return String(path.path ?? "");
  if (path.type === "glob_pattern") return String(path.pattern ?? "");
  if (path.type === "special") return `special:${JSON.stringify(path.value ?? "")}`;
  return JSON.stringify(path);
}

const PermissionsApprovalCard: React.FC<{
  request: PendingServerRequest;
  onRespond: (id: any, result: any) => void;
  onRespondError: (id: any, message: string) => void;
}> = ({ request, onRespond }) => {
  const params = (request.params ?? {}) as PermissionsRequestApprovalParams;
  const [scope, setScope] = useState<"turn" | "session">("turn");
  const [strictAutoReview, setStrictAutoReview] = useState(false);
  const fsPerms = params.permissions?.fileSystem;
  const netPerms = params.permissions?.network;

  const entries = useMemo(() => {
    const list: Array<{ access: string; path: string }> = [];
    for (const entry of fsPerms?.entries || []) {
      list.push({ access: entry.access, path: describePermissionPath(entry.path) });
    }
    for (const p of fsPerms?.read || []) list.push({ access: "read", path: p });
    for (const p of fsPerms?.write || []) list.push({ access: "write", path: p });
    return list;
  }, [params]);

  return (
    <CardShell
      icon={<HandApprovalIcon size={18} />}
      title="需要额外权限"
      subtitle={params.reason || "Codex 请求本次任务所需的额外文件系统 / 网络权限"}
      footer={
        <>
          <div className="approval-scope-toggle">
            <button
              type="button"
              className={scope === "turn" ? "active" : ""}
              onClick={() => setScope("turn")}
            >
              仅本次任务
            </button>
            <button
              type="button"
              className={scope === "session" ? "active" : ""}
              onClick={() => setScope("session")}
            >
              整个会话
            </button>
          </div>
          <label className="approval-checkbox-row inline">
            <input
              type="checkbox"
              checked={strictAutoReview}
              onChange={(e) => setStrictAutoReview(e.target.checked)}
            />
            <span>严格审查后续命令</span>
          </label>
          <button
            type="button"
            className="btn-approve"
            onClick={() =>
              onRespond(
                request.id,
                permissionsApprovalResponse(params, scope, true, strictAutoReview)
              )
            }
          >
            <CheckIcon size={14} /> 授予权限
          </button>
          <button
            type="button"
            className="btn-decline"
            onClick={() => onRespond(request.id, permissionsApprovalResponse(params, scope, false))}
          >
            拒绝
          </button>
        </>
      }
    >
      {params.cwd && (
        <div className="approval-meta-line">
          <span className="approval-meta-label">工作目录</span>
          <span className="mono ellipsis" title={params.cwd}>
            {params.cwd}
          </span>
        </div>
      )}
      {entries.length > 0 && (
        <div className="approval-perm-list">
          <span className="approval-meta-label">文件系统</span>
          {entries.map((entry, idx) => (
            <div key={idx} className={`perm-row perm-${entry.access}`}>
              <span className="perm-badge">{entry.access}</span>
              <span className="mono ellipsis" title={entry.path}>
                {entry.path}
              </span>
            </div>
          ))}
        </div>
      )}
      {netPerms?.enabled != null && (
        <div className="approval-perm-list">
          <span className="approval-meta-label">网络</span>
          <div className={`perm-row ${netPerms.enabled ? "perm-write" : "perm-deny"}`}>
            <span className="perm-badge">{netPerms.enabled ? "allow" : "deny"}</span>
            <span>网络访问</span>
          </div>
        </div>
      )}
    </CardShell>
  );
};

const UserInputCard: React.FC<{
  request: PendingServerRequest;
  onRespond: (id: any, result: any) => void;
}> = ({ request, onRespond }) => {
  const params = (request.params ?? {}) as ToolRequestUserInputParams;
  const questions: ToolRequestUserInputQuestion[] = Array.isArray(params.questions)
    ? params.questions
    : [];
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [freeform, setFreeform] = useState<Record<string, string>>({});
  const [focused, setFocused] = useState(0);

  const pick = (question: ToolRequestUserInputQuestion, label: string) => {
    setAnswers((prev) => ({ ...prev, [question.id]: [label] }));
    setFocused(questions.findIndex((q) => q.id === question.id));
  };

  const submit = () => {
    if (!canSubmit) return;
    const payload: Record<string, string[]> = {};
    for (const q of questions) {
      const custom = (freeform[q.id] || "").trim();
      if (custom) payload[q.id] = [custom];
      else if (answers[q.id]?.length) payload[q.id] = answers[q.id];
    }
    onRespond(request.id, userInputResponse(payload));
  };

  const canSubmit = questions.some((q) => (freeform[q.id] || "").trim() || answers[q.id]?.length);

  return (
    <CardShell
      tone="info"
      icon={<ShieldIcon size={18} />}
      title={questions.length > 1 ? `Codex 提问（${questions.length} 项）` : "Codex 需要您的确认"}
      subtitle={params.isBlocking === false ? "选择或输入后继续" : "回答后任务将继续执行"}
      footer={
        <>
          <button
            type="button"
            className="btn-approve"
            disabled={!canSubmit}
            onClick={submit}
          >
            <CheckIcon size={14} /> 发送答复
          </button>
          <button
            type="button"
            className="btn-decline"
            onClick={() => onRespond(request.id, { answers: {} })}
          >
            跳过
          </button>
        </>
      }
    >
      <div className="question-stack">
        {questions.map((q, idx) => {
          const selected = answers[q.id]?.[0] || freeform[q.id] || "";
          return (
            <div
              key={q.id || idx}
              className={`question-block ${focused === idx ? "focused" : ""}`}
              onFocus={() => setFocused(idx)}
            >
              {q.header && <div className="question-header">{q.header}</div>}
              <div className="question-text">{q.question}</div>
              {Array.isArray(q.options) && q.options.length > 0 && (
                <div className="question-options-list">
                  {q.options.map((opt, oIdx) => {
                    const label = opt?.label ?? String(opt);
                    const isActive = answers[q.id]?.[0] === label;
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        className={`question-opt-btn ${isActive ? "selected" : ""}`}
                        onClick={() => pick(q, label)}
                        title={opt?.description || ""}
                      >
                        <span className="question-opt-label">{label}</span>
                        {opt?.description && (
                          <span className="question-opt-desc">{opt.description}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
              {(q.isOther !== false || !q.options?.length) && (
                <input
                  className="question-freeform-input"
                  type={q.isSecret ? "password" : "text"}
                  placeholder={
                    q.isSecret ? "输入保密内容…" : q.options?.length ? "或输入自定义答复…" : "输入答复…"
                  }
                  value={freeform[q.id] || ""}
                  onChange={(e) => {
                    const value = e.target.value;
                    setFreeform((prev) => ({ ...prev, [q.id]: value }));
                    if (value) {
                      setAnswers((prev) => {
                        const next = { ...prev };
                        delete next[q.id];
                        return next;
                      });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                    if (e.key === "Enter") {
                      e.preventDefault();
                      e.stopPropagation();
                      submit();
                    }
                  }}
                />
              )}
              {selected && <div className="question-selected-hint">已选择：{selected}</div>}
            </div>
          );
        })}
      </div>
    </CardShell>
  );
};

function parseSafeElicitationUrl(raw: unknown): { href: string; httpsOnly: boolean } | null {
  if (typeof raw !== "string" || !raw.trim() || /[\u0000-\u001F\u007F]/.test(raw)) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.username || parsed.password) return null;
    if (parsed.protocol === "https:") return { href: parsed.href, httpsOnly: true };
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return { href: parsed.href, httpsOnly: false };
    }
    return null;
  } catch {
    return null;
  }
}

interface ElicitationEnumOption {
  value: string;
  label: string;
}

function getElicitationSingleOptions(schema: any): ElicitationEnumOption[] | null {
  if (!schema || typeof schema !== "object") return null;
  if (Array.isArray(schema.oneOf) && schema.oneOf.length > 0) {
    return schema.oneOf
      .filter((entry: any) => entry && typeof entry.const === "string")
      .map((entry: any) => ({
        value: entry.const,
        label: typeof entry.title === "string" && entry.title ? entry.title : entry.const,
      }));
  }
  if (Array.isArray(schema.enum) && schema.enum.length > 0) {
    const names = Array.isArray(schema.enumNames) ? schema.enumNames : [];
    return schema.enum.map((val: any, idx: number) => ({
      value: String(val),
      label: typeof names[idx] === "string" && names[idx] ? names[idx] : String(val),
    }));
  }
  return null;
}

function getElicitationMultiOptions(schema: any): ElicitationEnumOption[] | null {
  if (!schema || typeof schema !== "object" || schema.type !== "array" || !schema.items) return null;
  if (Array.isArray(schema.items.anyOf) && schema.items.anyOf.length > 0) {
    return schema.items.anyOf
      .filter((entry: any) => entry && typeof entry.const === "string")
      .map((entry: any) => ({
        value: entry.const,
        label: typeof entry.title === "string" && entry.title ? entry.title : entry.const,
      }));
  }
  if (Array.isArray(schema.items.enum) && schema.items.enum.length > 0) {
    return schema.items.enum.map((val: any) => ({
      value: String(val),
      label: String(val),
    }));
  }
  return null;
}

function buildInitialElicitationValues(properties: Array<[string, any]>): Record<string, any> {
  const initial: Record<string, any> = {};
  for (const [key, schema] of properties) {
    if (!schema || typeof schema !== "object") {
      initial[key] = "";
      continue;
    }
    if (schema.type === "boolean") {
      initial[key] = typeof schema.default === "boolean" ? schema.default : false;
    } else if (schema.type === "array") {
      initial[key] = Array.isArray(schema.default) ? schema.default.map(String) : [];
    } else if (schema.default !== undefined && schema.default !== null) {
      initial[key] = String(schema.default);
    } else {
      initial[key] = "";
    }
  }
  return initial;
}

const ElicitationCard: React.FC<{
  request: PendingServerRequest;
  onRespond: (id: any, result: any) => void;
}> = ({ request, onRespond }) => {
  const params = request.params ?? {};
  const isUrlMode = params.mode === "url" && typeof params.url === "string";
  const safeUrl = useMemo(() => (isUrlMode ? parseSafeElicitationUrl(params.url) : null), [isUrlMode, params.url]);
  const properties = useMemo<Array<[string, any]>>(() => {
    const props = params.requestedSchema?.properties;
    if (!props || typeof props !== "object" || Array.isArray(props)) return [];
    return Object.entries(props);
  }, [params.requestedSchema]);
  const requiredFields = useMemo(
    () => new Set<string>(Array.isArray(params.requestedSchema?.required) ? params.requestedSchema.required : []),
    [params.requestedSchema]
  );

  const requestIdentity = `${typeof request.id}:${String(request.id)}:${request.generation}`;
  const [values, setValues] = useState<Record<string, any>>(() => buildInitialElicitationValues(properties));
  const [formError, setFormError] = useState<string | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);

  useEffect(() => {
    setValues(buildInitialElicitationValues(properties));
    setFormError(null);
    setUrlError(null);
  }, [requestIdentity]);

  const message =
    params.message ||
    params.requestedSchema?.description ||
    params.prompt ||
    "MCP 服务器请求输入";

  const handleOpenExternalUrl = async () => {
    if (!safeUrl) {
      setUrlError("拒绝打开不安全的链接地址（仅允许无凭据的 HTTPS 或本地 localhost HTTP 地址）。");
      return;
    }
    setUrlError(null);
    try {
      if (isTauriRuntime() && safeUrl.httpsOnly) {
        await tauriInvoke("review_link_open", { url: safeUrl.href });
      } else {
        const opened = window.open(safeUrl.href, "_blank", "noopener,noreferrer");
        if (!opened) setUrlError("无法打开外部链接，请手动复制地址并在浏览器中打开。");
      }
    } catch (cause) {
      setUrlError(`打开链接失败：${cause instanceof Error ? cause.message : String(cause)}`);
    }
  };

  const handleAccept = () => {
    if (isUrlMode) {
      onRespond(request.id, { action: "accept" });
      return;
    }
    const collected: Record<string, unknown> = {};
    for (const [key, schema] of properties) {
      const label = schema?.title || key;
      const isRequired = requiredFields.has(key);
      const raw = values[key];

      if (schema?.type === "boolean") {
        collected[key] = Boolean(raw);
        continue;
      }

      if (schema?.type === "array") {
        const list = Array.isArray(raw) ? raw.map(String) : [];
        if (isRequired && list.length === 0) {
          setFormError(`请至少选择一项：${label}`);
          return;
        }
        if (typeof schema.minItems === "number" && list.length < schema.minItems) {
          setFormError(`${label} 至少需要选择 ${schema.minItems} 项`);
          return;
        }
        if (typeof schema.maxItems === "number" && list.length > schema.maxItems) {
          setFormError(`${label} 最多只能选择 ${schema.maxItems} 项`);
          return;
        }
        if (list.length > 0 || isRequired) {
          collected[key] = list;
        }
        continue;
      }

      if (schema?.type === "number" || schema?.type === "integer") {
        const text = String(raw ?? "").trim();
        if (!text) {
          if (isRequired) {
            setFormError(`请填写必填项：${label}`);
            return;
          }
          continue;
        }
        const parsedNum = Number(text);
        if (!Number.isFinite(parsedNum)) {
          setFormError(`${label} 需要填写有效数字`);
          return;
        }
        if (schema.type === "integer" && !Number.isInteger(parsedNum)) {
          setFormError(`${label} 需要填写整数`);
          return;
        }
        if (typeof schema.minimum === "number" && parsedNum < schema.minimum) {
          setFormError(`${label} 不能小于 ${schema.minimum}`);
          return;
        }
        if (typeof schema.maximum === "number" && parsedNum > schema.maximum) {
          setFormError(`${label} 不能大于 ${schema.maximum}`);
          return;
        }
        collected[key] = parsedNum;
        continue;
      }

      const strVal = String(raw ?? "");
      if (!strVal.trim()) {
        if (isRequired) {
          setFormError(`请填写必填项：${label}`);
          return;
        }
        continue;
      }
      if (typeof schema?.minLength === "number" && strVal.length < schema.minLength) {
        setFormError(`${label} 长度不能少于 ${schema.minLength} 个字符`);
        return;
      }
      if (typeof schema?.maxLength === "number" && strVal.length > schema.maxLength) {
        setFormError(`${label} 长度不能超过 ${schema.maxLength} 个字符`);
        return;
      }
      collected[key] = strVal;
    }

    setFormError(null);
    onRespond(request.id, elicitationResponse("accept", collected));
  };

  return (
    <CardShell
      tone="info"
      icon={<HandApprovalIcon size={18} />}
      title={`MCP 交互请求${params.serverName ? ` · ${params.serverName}` : ""}`}
      subtitle={String(message)}
      footer={
        <>
          <button
            type="button"
            className="btn-approve"
            onClick={handleAccept}
          >
            <CheckIcon size={14} /> {isUrlMode ? "已完成并继续" : "接受"}
          </button>
          <button
            type="button"
            className="btn-decline"
            onClick={() => onRespond(request.id, elicitationResponse("decline"))}
          >
            拒绝
          </button>
          <button
            type="button"
            className="btn-cancel"
            onClick={() => onRespond(request.id, elicitationResponse("cancel"))}
          >
            取消
          </button>
        </>
      }
    >
      {isUrlMode ? (
        <div className="question-stack">
          <div className="approval-meta-line">
            <span className="approval-meta-label">目标地址</span>
            <span className="mono ellipsis" title={params.url}>
              {params.url}
            </span>
          </div>
          {safeUrl ? (
            <div>
              <button
                type="button"
                className="btn-session"
                onClick={() => void handleOpenExternalUrl()}
              >
                在浏览器中安全打开
              </button>
            </div>
          ) : (
            <div role="alert" className="approval-reason">
              该链接协议不受支持或包含凭据，已阻止自动打开。
            </div>
          )}
          {urlError && <div role="alert">{urlError}</div>}
        </div>
      ) : properties.length > 0 ? (
        <div className="question-stack">
          {properties.map(([key, schema]) => {
            const label = schema?.title || key;
            const isRequired = requiredFields.has(key);
            const singleOptions = getElicitationSingleOptions(schema);
            const multiOptions = getElicitationMultiOptions(schema);
            const currentVal = values[key];

            return (
              <div key={key} className="question-block">
                <div className="question-header">
                  {label}
                  {isRequired ? " *" : ""}
                </div>
                {schema?.description && <div className="question-opt-desc">{schema.description}</div>}
                {schema?.type === "boolean" ? (
                  <label className="approval-checkbox-row">
                    <input
                      type="checkbox"
                      checked={Boolean(currentVal)}
                      onChange={(e) => {
                        setFormError(null);
                        setValues((prev) => ({ ...prev, [key]: e.target.checked }));
                      }}
                    />
                    <span>{label}</span>
                  </label>
                ) : multiOptions ? (
                  <div className="question-options-list">
                    {multiOptions.map((opt) => {
                      const selectedList: string[] = Array.isArray(currentVal) ? currentVal : [];
                      const isSelected = selectedList.includes(opt.value);
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="checkbox"
                          aria-checked={isSelected}
                          className={`question-opt-btn ${isSelected ? "selected" : ""}`}
                          onClick={() => {
                            setFormError(null);
                            setValues((prev) => {
                              const prevList: string[] = Array.isArray(prev[key]) ? prev[key] : [];
                              const nextList = prevList.includes(opt.value)
                                ? prevList.filter((item) => item !== opt.value)
                                : [...prevList, opt.value];
                              return { ...prev, [key]: nextList };
                            });
                          }}
                        >
                          <span className="question-opt-label">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : singleOptions ? (
                  <select
                    className="question-freeform-input"
                    aria-label={label}
                    value={String(currentVal ?? "")}
                    onChange={(e) => {
                      setFormError(null);
                      setValues((prev) => ({ ...prev, [key]: e.target.value }));
                    }}
                  >
                    <option value="">请选择…</option>
                    {singleOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ) : schema?.type === "number" || schema?.type === "integer" ? (
                  <input
                    className="question-freeform-input"
                    type="number"
                    aria-label={label}
                    step={schema.type === "integer" ? "1" : "any"}
                    min={schema.minimum ?? undefined}
                    max={schema.maximum ?? undefined}
                    placeholder={schema.description || `输入${label}…`}
                    value={String(currentVal ?? "")}
                    onChange={(e) => {
                      setFormError(null);
                      setValues((prev) => ({ ...prev, [key]: e.target.value }));
                    }}
                    onKeyDown={(e) => {
                      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                      if (e.key === "Enter") {
                        e.preventDefault();
                        e.stopPropagation();
                        handleAccept();
                      }
                    }}
                  />
                ) : (
                  <input
                    className="question-freeform-input"
                    type={
                      schema?.format === "email"
                        ? "email"
                        : schema?.format === "uri"
                          ? "url"
                          : schema?.format === "date"
                            ? "date"
                            : schema?.format === "date-time"
                              ? "datetime-local"
                              : "text"
                    }
                    aria-label={label}
                    minLength={schema?.minLength ?? undefined}
                    maxLength={schema?.maxLength ?? undefined}
                    placeholder={schema?.description || `输入${label}…`}
                    value={String(currentVal ?? "")}
                    onChange={(e) => {
                      setFormError(null);
                      setValues((prev) => ({ ...prev, [key]: e.target.value }));
                    }}
                    onKeyDown={(e) => {
                      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                      if (e.key === "Enter") {
                        e.preventDefault();
                        e.stopPropagation();
                        handleAccept();
                      }
                    }}
                  />
                )}
              </div>
            );
          })}
          {formError && <div role="alert">{formError}</div>}
        </div>
      ) : (
        <pre className="approval-raw-json">{JSON.stringify(params, null, 2)}</pre>
      )}
    </CardShell>
  );
};

const OptionPickerCard: React.FC<{
  request: PendingServerRequest;
  onRespond: (id: any, result: any) => void;
}> = ({ request, onRespond }) => {
  const params = request.params ?? {};
  const options: any[] = Array.isArray(params.options) ? params.options : [];
  const allowMultiple = Boolean(params.allowMultiple);
  const showFreeform = params.showFreeform !== false;
  const question = params.question || params.prompt || params.message || "";

  const requestIdentity = `${typeof request.id}:${String(request.id)}:${request.generation}`;
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [freeform, setFreeform] = useState("");

  useEffect(() => {
    setSelectedOptions([]);
    setFreeform("");
  }, [requestIdentity]);

  const trimmedFreeform = freeform.trim();
  const canSubmit = selectedOptions.length > 0 || trimmedFreeform.length > 0;

  const toggleOption = (value: string) => {
    setSelectedOptions((prev) =>
      prev.includes(value)
        ? prev.filter((item) => item !== value)
        : allowMultiple
          ? [...prev, value]
          : [value]
    );
  };

  const submit = () => {
    if (!canSubmit) return;
    onRespond(request.id, {
      action: "submit",
      selectedOptions,
      freeformAnswer: trimmedFreeform.length > 0 ? trimmedFreeform : null,
    });
  };

  const skip = () => {
    onRespond(request.id, {
      action: "skip",
      selectedOptions,
      freeformAnswer: trimmedFreeform.length > 0 ? trimmedFreeform : null,
    });
  };

  const dismiss = () => {
    onRespond(request.id, {
      action: "dismiss",
      selectedOptions: [],
      freeformAnswer: null,
    });
  };

  return (
    <div
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          dismiss();
        }
      }}
    >
      <CardShell
        tone="info"
        icon={<ShieldIcon size={18} />}
        title="Codex 需要选择"
        subtitle={question || (allowMultiple ? "可多选或输入自定义答复" : "请选择一项或输入自定义答复")}
        footer={
          <>
            <button
              type="button"
              className="btn-approve"
              disabled={!canSubmit}
              onClick={submit}
            >
              <CheckIcon size={14} /> {params.submitLabel || "提交"}
            </button>
            <button
              type="button"
              className="btn-session"
              onClick={skip}
            >
              {params.skipLabel || "跳过"}
            </button>
            <button
              type="button"
              className="btn-decline"
              onClick={dismiss}
            >
              取消
            </button>
          </>
        }
      >
        <div className="question-stack">
          {options.length > 0 && (
            <div className="question-options-list" role={allowMultiple ? "group" : "radiogroup"}>
              {options.map((opt: any, idx: number) => {
                const label =
                  typeof opt === "string"
                    ? opt
                    : opt?.label ?? opt?.title ?? opt?.id ?? `选项 ${idx + 1}`;
                const value = String(label);
                const isSelected = selectedOptions.includes(value);
                return (
                  <button
                    key={`${value}:${idx}`}
                    type="button"
                    role={allowMultiple ? "checkbox" : "radio"}
                    aria-checked={isSelected}
                    className={`question-opt-btn ${isSelected ? "selected" : ""}`}
                    onClick={() => toggleOption(value)}
                    title={typeof opt === "object" && opt?.description ? opt.description : ""}
                  >
                    <span className="question-opt-label">{label}</span>
                    {typeof opt === "object" && opt?.description && (
                      <span className="question-opt-desc">{opt.description}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          {showFreeform && (
            <input
              className="question-freeform-input"
              type="text"
              placeholder={options.length > 0 ? "或输入其他内容…" : "输入答复…"}
              value={freeform}
              onChange={(e) => setFreeform(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.stopPropagation();
                  submit();
                }
              }}
            />
          )}
        </div>
      </CardShell>
    </div>
  );
};

const GenericRequestCard: React.FC<{
  request: PendingServerRequest;
  onRespond: (id: any, result: any) => void;
  onRespondError: (id: any, message: string) => void;
}> = ({ request, onRespond, onRespondError }) => {
  if (request.method === "item/tool/requestOptionPicker") {
    return <OptionPickerCard request={request} onRespond={onRespond} />;
  }
  return (
    <CardShell
      tone="info"
      icon={<ShieldIcon size={18} />}
      title="需要响应请求"
      subtitle={request.method}
      footer={
        <>
          <button
            type="button"
            className="btn-approve"
            onClick={() => onRespond(request.id, {})}
          >
            确认
          </button>
          <button
            type="button"
            className="btn-decline"
            onClick={() => onRespondError(request.id, "User declined request")}
          >
            拒绝
          </button>
        </>
      }
    >
      <pre className="approval-raw-json">
        {JSON.stringify(request.params ?? {}, null, 2)}
      </pre>
    </CardShell>
  );
};
