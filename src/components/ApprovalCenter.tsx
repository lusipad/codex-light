import React, { useEffect, useMemo, useRef, useState } from "react";
import "./ApprovalCenter.css";
import {
  CommandExecutionApprovalDecision,
  CommandExecutionRequestApprovalParams,
  FileChangeApprovalDecision,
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
import {
  ShieldIcon,
  HandApprovalIcon,
  CheckIcon,
  DiffIcon,
  TerminalIcon,
  GlobeIcon,
  ChevronDownIcon,
} from "./Icons";

export interface PendingPlanConfirmation {
  threadId: string;
  turnId: string;
  planContent?: string;
  editedPlanContent?: string | null;
  busy?: boolean;
}

export interface ApprovalCenterProps {
  requests: PendingServerRequest[];
  onRespond: (id: any, result: any, generation: number) => void;
  onRespondError: (id: any, message: string, generation: number) => void;
  responseStates?: Record<string, RequestResponseState>;
  onRefresh?: () => void;
  /** Dock above Composer as Official 26.1120 elevated card (default true). */
  docked?: boolean;
  /** Called on Escape during request_user_input (unless autoResolutionMs is active). */
  onInterruptTurn?: () => void;
  /** Docked Official "实施此计划？" confirmation card shown after a Plan turn completes. */
  planConfirmation?: PendingPlanConfirmation | null;
  onImplementPlan?: (plan: PendingPlanConfirmation) => void | Promise<void>;
  onPlanFeedback?: (feedback: string, plan: PendingPlanConfirmation) => void | Promise<void>;
  onDismissPlanConfirmation?: (plan: PendingPlanConfirmation) => void | Promise<void>;
  /** Official 26.1120 `approvalQuestionActor` attribution for surfaced child subagent requests. */
  actorName?: string | null;
  actorThreadId?: string | null;
  onOpenActorThread?: (threadId: string) => void;
}

export interface ApprovalSplitOption {
  id: string;
  label: string;
  description?: string;
  decision: any;
  danger?: boolean;
  separatorBefore?: boolean;
}

export function isImeComposingEvent(event: {
  isComposing?: boolean;
  keyCode?: number;
  nativeEvent?: { isComposing?: boolean; keyCode?: number };
}): boolean {
  return Boolean(
    event.isComposing ||
      event.nativeEvent?.isComposing ||
      event.keyCode === 229 ||
      event.nativeEvent?.keyCode === 229
  );
}

export function isValidExecpolicyAmendment(
  amendment?: string[] | null
): amendment is string[] {
  if (!Array.isArray(amendment) || amendment.length === 0) return false;
  const joined = amendment.join(" ");
  return joined.trim().length > 0 && !joined.includes("\n") && !joined.includes("\r");
}

export function shouldCollapseCommand(command: string): boolean {
  if (!command) return false;
  const lines = command.split(/\r?\n/);
  return lines.length > 3 || command.length > 240;
}

export function buildCommandApprovalOptions(
  params: CommandExecutionRequestApprovalParams
): ApprovalSplitOption[] {
  const options: ApprovalSplitOption[] = [
    {
      id: "accept",
      label: "允许一次",
      decision: "accept" as CommandExecutionApprovalDecision,
    },
  ];

  const network = params.networkApprovalContext;
  const amendment = params.proposedExecpolicyAmendment;
  const networkAmendments = Array.isArray(params.proposedNetworkPolicyAmendments)
    ? params.proposedNetworkPolicyAmendments
    : [];

  if (!network && isValidExecpolicyAmendment(amendment)) {
    const prefix = amendment.join(" ");
    options.push({
      id: "acceptWithExecpolicyAmendment",
      label: "允许类似命令",
      description: `允许在此对话中使用以 ${prefix} 开头的命令`,
      decision: {
        acceptWithExecpolicyAmendment: {
          execpolicy_amendment: amendment,
        },
      } as CommandExecutionApprovalDecision,
    });
  }

  options.push({
    id: "acceptForSession",
    label: "允许此对话",
    description: network
      ? `允许在此对话中与 ${network.host} 建立连接`
      : "允许在此对话中运行此类命令，无需再次询问",
    decision: "acceptForSession" as CommandExecutionApprovalDecision,
  });

  networkAmendments.forEach((netAmendment, idx) => {
    const isDeny = netAmendment.action === "deny";
    options.push({
      id: `networkPolicy:${netAmendment.action}:${netAmendment.host}:${idx}`,
      label: `${isDeny ? "始终拒绝" : "始终允许"} ${netAmendment.host}`,
      description: isDeny
        ? `将 ${netAmendment.host} 加入网络拒绝列表`
        : `将 ${netAmendment.host} 加入网络允许列表`,
      decision: {
        applyNetworkPolicyAmendment: {
          network_policy_amendment: netAmendment,
        },
      } as CommandExecutionApprovalDecision,
      danger: isDeny,
    });
  });

  options.push({
    id: "cancel",
    label: "拒绝并中断",
    description: "拒绝此命令并中断当前轮次",
    decision: "cancel" as CommandExecutionApprovalDecision,
    danger: true,
    separatorBefore: true,
  });

  return options;
}

export function buildFileChangeApprovalOptions(): ApprovalSplitOption[] {
  return [
    {
      id: "accept",
      label: "允许一次",
      decision: "accept" as FileChangeApprovalDecision,
    },
    {
      id: "acceptForSession",
      label: "允许所有修改",
      description: "允许在此对话中进行本次及后续文件编辑，无需再次询问",
      decision: "acceptForSession" as FileChangeApprovalDecision,
    },
    {
      id: "cancel",
      label: "拒绝并中断",
      description: "拒绝本次文件修改并中断当前轮次",
      decision: "cancel" as FileChangeApprovalDecision,
      danger: true,
      separatorBefore: true,
    },
  ];
}

export function mapLegacyCommandDecision(decision: CommandExecutionApprovalDecision): any {
  if (decision === "accept") return legacyReviewResponse("approved");
  if (decision === "acceptForSession") return legacyReviewResponse("approved_for_session");
  if (decision === "decline") return legacyReviewResponse("denied");
  if (decision === "cancel") return legacyReviewResponse("abort");
  if (typeof decision === "object" && "acceptWithExecpolicyAmendment" in decision) {
    return {
      decision: {
        approved_execpolicy_amendment: {
          proposed_execpolicy_amendment:
            decision.acceptWithExecpolicyAmendment.execpolicy_amendment,
        },
      },
    };
  }
  if (typeof decision === "object" && "applyNetworkPolicyAmendment" in decision) {
    return {
      decision: {
        network_policy_amendment: {
          network_policy_amendment:
            decision.applyNetworkPolicyAmendment.network_policy_amendment,
        },
      },
    };
  }
  return commandApprovalResponse(decision);
}

export function mapLegacyFileChangeDecision(decision: FileChangeApprovalDecision): any {
  const mapping: Record<FileChangeApprovalDecision, "approved" | "approved_for_session" | "denied" | "abort"> = {
    accept: "approved",
    acceptForSession: "approved_for_session",
    decline: "denied",
    cancel: "abort",
  };
  return legacyReviewResponse(mapping[decision]);
}

function PlanLightbulbIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
      <path d="M9 18h6" />
      <path d="M10 22h4" />
    </svg>
  );
}

/**
 * Official 26.1120 docked above-Composer approval, multi-question (`1 / N`),
 * and plan implementation (`实施此计划？`) surface.
 * Wire shapes mirror `codex app-server`:
 *  - command:    { decision: "accept" | "acceptForSession" | {acceptWithExecpolicyAmendment} | {applyNetworkPolicyAmendment} | "decline" | "cancel" }
 *  - fileChange: { decision: "accept" | "acceptForSession" | "decline" | "cancel" }
 *  - permissions:{ permissions: {fileSystem, network}|{}, scope: "turn"|"session", strictAutoReview }
 *  - userInput:  { answers: { [questionId]: { answers: string[] } } }
 *  - optionPicker:{ action: "submit"|"skip"|"dismiss", selectedOptions: string[], freeformAnswer: string|null }
 */
export const ApprovalCenter: React.FC<ApprovalCenterProps> = ({
  requests,
  onRespond,
  onRespondError,
  responseStates = {},
  onRefresh,
  docked = true,
  onInterruptTurn,
  planConfirmation = null,
  onImplementPlan,
  onPlanFeedback,
  onDismissPlanConfirmation,
  actorName = null,
  actorThreadId = null,
  onOpenActorThread,
}) => {
  const centerRef = useRef<HTMLDivElement>(null);
  const submittedRef = useRef(new Map<string, RequestResponseState | undefined>());

  useEffect(() => {
    const handleCommand = (event: Event) => {
      if (event.defaultPrevented || !document.hasFocus()) return;
      const id = (event as CustomEvent<{ id: string }>).detail?.id;
      if (id !== "approval-approve" && id !== "approval-decline") return;
      const active = document.activeElement;
      if (
        !active ||
        !centerRef.current?.contains(active) ||
        active.closest(
          "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='dialog'], [role='menu']"
        )
      ) {
        return;
      }
      const card = active.closest<HTMLElement>("[data-keyboard-approval]");
      if (!card) return;
      if (id === "approval-approve" && active !== card) {
        const interactive = active.closest<HTMLElement>("button, a, label, [role='button']");
        if (interactive && !interactive.classList?.contains("btn-approve")) return;
      }
      const key = card.dataset.keyboardApproval;
      const request = requests.find((req) => pendingRequestKey(req) === key);
      if (!request || !key || request.responseDeliveryUnknown || responseStates[key]?.sending) return;
      const kind = classifyServerRequest(request.method, request.params);
      const isOptionPickerDecline =
        id === "approval-decline" && request.method === "item/tool/requestOptionPicker";
      if (
        kind !== "command" &&
        kind !== "fileChange" &&
        kind !== "permissions" &&
        !isOptionPickerDecline
      ) {
        return;
      }
      if (
        submittedRef.current.has(key) &&
        (!responseStates[key]?.error || submittedRef.current.get(key) === responseStates[key])
      ) {
        return;
      }
      const button = card.querySelector<HTMLButtonElement>(
        id === "approval-approve" ? ".btn-approve" : ".btn-decline"
      );
      if (!button || button.disabled || button.closest("fieldset:disabled")) return;
      submittedRef.current.set(key, responseStates[key]);
      event.preventDefault();
      button.click();
    };
    window.addEventListener("codex:keyboard-command", handleCommand);
    return () => window.removeEventListener("codex:keyboard-command", handleCommand);
  }, [requests, responseStates]);

  if (!requests.length && !planConfirmation) return null;

  return (
    <div
      className={`approval-center${docked ? " approval-center--docked" : ""}`}
      ref={centerRef}
      data-codex-approval-surface="true"
    >
      {requests.map((req) => {
        const key = pendingRequestKey(req);
        const state = responseStates[key];
        const disabled = Boolean(state?.sending || req.responseDeliveryUnknown);
        const kind = classifyServerRequest(req.method, req.params);
        const supportsDirectHotkeys =
          kind === "command" || kind === "fileChange" || kind === "permissions";

        return (
          <div
            key={key}
            id={`approval-${key}`}
            className="approval-slot"
            data-keyboard-approval={key}
            tabIndex={-1}
            onKeyDown={(e) => {
              if (!supportsDirectHotkeys || disabled || e.defaultPrevented || isImeComposingEvent(e)) {
                return;
              }
              const target = e.target as HTMLElement | null;
              if (
                target?.closest?.(
                  "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='dialog'], [role='menu']"
                )
              ) {
                return;
              }
              if (e.key === "Escape") {
                const declineBtn = e.currentTarget.querySelector<HTMLButtonElement>(".btn-decline");
                if (declineBtn && !declineBtn.disabled) {
                  e.preventDefault();
                  e.stopPropagation();
                  declineBtn.click();
                }
                return;
              }
              if (e.key === "Enter") {
                const interactive = target?.closest?.("button, a, label, [role='button']");
                if (interactive && !interactive.classList?.contains("btn-approve")) {
                  return;
                }
                const approveBtn = e.currentTarget.querySelector<HTMLButtonElement>(".btn-approve");
                if (approveBtn && !approveBtn.disabled) {
                  e.preventDefault();
                  e.stopPropagation();
                  approveBtn.click();
                }
              }
            }}
          >
            {state?.sending && (
              <div role="status" className="approval-status-banner">
                正在发送响应…
              </div>
            )}
            {req.responseDeliveryUnknown ? (
              <div role="alert" className="approval-status-banner approval-status-banner--error">
                <span>无法确认响应是否已送达，已暂停重复提交。请等待服务器确认或连接恢复。</span>
                {onRefresh && (
                  <button type="button" className="approval-refresh-btn" onClick={onRefresh}>
                    刷新状态
                  </button>
                )}
              </div>
            ) : (
              state?.error && (
                <div role="alert" className="approval-status-banner approval-status-banner--error">
                  {state.error}；请求仍待处理，可重试。
                </div>
              )
            )}
            <fieldset disabled={disabled} className="approval-fieldset">
              <ApprovalCard
                request={req}
                onRespond={(id, result) => onRespond(id, result, req.generation)}
                onRespondError={(id, message) => onRespondError(id, message, req.generation)}
                onInterruptTurn={onInterruptTurn}
                actorName={actorName}
                actorThreadId={actorThreadId}
                onOpenActorThread={onOpenActorThread}
              />
            </fieldset>
          </div>
        );
      })}
      {!requests.length && planConfirmation && (
        <PlanImplementationCard
          plan={planConfirmation}
          onImplementPlan={onImplementPlan}
          onPlanFeedback={onPlanFeedback}
          onDismiss={onDismissPlanConfirmation}
        />
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Shared Official Surface & Split Primary Button                      */
/* ------------------------------------------------------------------ */

const CardShell: React.FC<{
  eyebrowIcon?: React.ReactNode;
  eyebrowLabel?: React.ReactNode;
  headerRight?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: string;
  reason?: string;
  children?: React.ReactNode;
  footerLeading?: React.ReactNode;
  footer: React.ReactNode;
  surfaceKind?: string;
}> = ({
  eyebrowIcon,
  eyebrowLabel,
  headerRight,
  title,
  subtitle,
  reason,
  children,
  footerLeading,
  footer,
  surfaceKind,
}) => (
  <div className="approval-card approval-surface" data-approval-kind={surfaceKind}>
    <div className="approval-surface-header">
      {(eyebrowLabel || headerRight) && (
        <div className="approval-surface-toprow">
          <div className="approval-eyebrow">
            {eyebrowIcon}
            {eyebrowLabel && <span>{eyebrowLabel}</span>}
          </div>
          {headerRight}
        </div>
      )}
      <div className="approval-title">{title}</div>
      {subtitle && <div className="approval-surface-subtitle">{subtitle}</div>}
      {reason && (
        <div className="approval-reason-row">
          <span className="approval-reason-tag">原因</span>
          <span>{reason}</span>
        </div>
      )}
    </div>
    {children && <div className="approval-surface-body">{children}</div>}
    <div className="approval-surface-footer">
      {footerLeading && <div className="approval-footer-leading">{footerLeading}</div>}
      <div className="approval-footer-actions">{footer}</div>
    </div>
  </div>
);

const SplitApproveButton: React.FC<{
  primaryLabel: string;
  primaryShortcut?: string;
  options: ApprovalSplitOption[];
  disabled?: boolean;
  onPrimary: () => void;
  onSelectOption: (option: ApprovalSplitOption) => void;
}> = ({
  primaryLabel,
  primaryShortcut = "Enter",
  options,
  disabled = false,
  onPrimary,
  onSelectOption,
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isImeComposingEvent(event)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open]);

  return (
    <div className="approval-split-wrap" ref={wrapRef}>
      <div className="approval-split-btn">
        <button
          type="button"
          className="btn-approve approval-split-primary"
          disabled={disabled}
          onClick={() => {
            setOpen(false);
            onPrimary();
          }}
        >
          <span>{primaryLabel}</span>
          {primaryShortcut && (
            <kbd className="approval-kbd approval-kbd--primary" aria-hidden="true">
              {primaryShortcut}
            </kbd>
          )}
        </button>
        {options.length > 0 && (
          <>
            <span className="approval-split-divider" aria-hidden="true" />
            <button
              type="button"
              className="approval-split-trigger"
              aria-label="审批选项"
              aria-haspopup="menu"
              aria-expanded={open}
              disabled={disabled}
              onClick={() => setOpen((prev) => !prev)}
            >
              <ChevronDownIcon size={13} />
            </button>
          </>
        )}
      </div>
      {open && options.length > 0 && (
        <div className="approval-split-menu" role="menu" aria-label="审批选项">
          {options.map((opt) => (
            <React.Fragment key={opt.id}>
              {opt.separatorBefore && <div className="approval-split-menu-sep" role="separator" />}
              <button
                type="button"
                role="menuitem"
                className={`approval-split-menu-item${
                  opt.danger ? " approval-split-menu-item--danger" : ""
                }`}
                data-approval-option={opt.id}
                onClick={() => {
                  setOpen(false);
                  onSelectOption(opt);
                }}
              >
                <span className="approval-split-menu-label">{opt.label}</span>
                {opt.description && (
                  <span className="approval-split-menu-desc">{opt.description}</span>
                )}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Official 26.1120 Subagent Actor Attribution Helpers (Chunk 388269)  */
/* ------------------------------------------------------------------ */

function renderApprovalActor(
  actorName: string | null | undefined,
  actorThreadId: string | null | undefined,
  onOpenActorThread?: (threadId: string) => void
): React.ReactNode {
  const clean = actorName?.trim();
  if (!clean) return null;
  if (actorThreadId && onOpenActorThread) {
    return (
      <button
        type="button"
        className="approval-actor-link"
        style={{
          display: "inline",
          padding: 0,
          border: 0,
          background: "transparent",
          color: "inherit",
          font: "inherit",
          fontWeight: 600,
          textDecoration: "underline",
          textUnderlineOffset: "2px",
          cursor: "pointer",
        }}
        onClick={() => onOpenActorThread(actorThreadId)}
      >
        {clean}
      </button>
    );
  }
  return (
    <span className="approval-actor-name" style={{ fontWeight: 600 }}>
      {clean}
    </span>
  );
}

export function buildPermissionsActorTitle(
  actorName: string | null | undefined,
  actorNode: React.ReactNode,
  entries: ReadonlyArray<{ access: string; path: string }>,
  netEnabled: boolean
): React.ReactNode {
  const clean = actorName?.trim();
  if (!clean || !actorNode) return "请求额外权限";
  const paths = entries.map((e) => e.path).filter(Boolean);
  const pathsText = paths.join("、");
  const hasRead = entries.some((e) => e.access === "read");
  const hasWrite = entries.some((e) => e.access === "write");
  const hasReadWrite = entries.some((e) => e.access === "readWrite" || e.access === "read_write");

  if (netEnabled && entries.length === 0) {
    return <>允许 {actorNode} 连接互联网？</>;
  }
  if (!netEnabled && entries.length > 0 && pathsText) {
    if (hasReadWrite || (hasRead && hasWrite)) {
      return <>允许 {actorNode} 查看和编辑 {pathsText} 的内容吗？</>;
    }
    if (hasWrite) {
      return <>允许 {actorNode} 编辑 {pathsText} 的内容吗？</>;
    }
    if (hasRead) {
      return <>允许 {actorNode} 查看 {pathsText} 的内容吗？</>;
    }
  }
  const actions: string[] = [];
  if (entries.length > 0) actions.push("访问文件系统");
  if (netEnabled) actions.push("连接互联网");
  const actionsText = actions.length > 0 ? actions.join("和") : "请求额外权限";
  return <>允许 {actorNode} 执行 {actionsText}？</>;
}

/* ------------------------------------------------------------------ */
/* Request Router                                                      */
/* ------------------------------------------------------------------ */

const ApprovalCard: React.FC<{
  request: PendingServerRequest;
  onRespond: (id: any, result: any) => void;
  onRespondError: (id: any, message: string) => void;
  onInterruptTurn?: () => void;
  actorName?: string | null;
  actorThreadId?: string | null;
  onOpenActorThread?: (threadId: string) => void;
}> = ({
  request,
  onRespond,
  onRespondError,
  onInterruptTurn,
  actorName,
  actorThreadId,
  onOpenActorThread,
}) => {
  if (request.method === "codex-native/schedule/requestApproval") {
    const draft = request.params?.arguments ?? {};
    return (
      <CardShell
        surfaceKind="schedule"
        eyebrowIcon={<HandApprovalIcon size={14} />}
        eyebrowLabel="定时任务"
        title="在此聊天中创建定时任务"
        subtitle={draft.name}
        footer={
          <>
            <button
              type="button"
              className="btn-decline"
              onClick={() => onRespond(request.id, { decision: "decline" })}
            >
              拒绝
            </button>
            <button
              type="button"
              className="btn-approve"
              onClick={() => onRespond(request.id, { decision: "create" })}
            >
              <CheckIcon size={14} /> 创建
            </button>
          </>
        }
      >
        <div className="approval-surface-subtitle">
          {draft.status === "PAUSED" ? "创建后暂停" : "创建后启用"}
        </div>
        <code>{draft.rrule}</code>
        <pre className="approval-raw-json">{draft.prompt}</pre>
      </CardShell>
    );
  }
  const kind = classifyServerRequest(request.method, request.params);
  switch (kind) {
    case "command":
      return (
        <CommandApprovalCard
          request={request}
          onRespond={onRespond}
          onRespondError={onRespondError}
          actorName={actorName}
          actorThreadId={actorThreadId}
          onOpenActorThread={onOpenActorThread}
        />
      );
    case "fileChange":
      return (
        <FileChangeApprovalCard
          request={request}
          onRespond={onRespond}
          onRespondError={onRespondError}
          actorName={actorName}
          actorThreadId={actorThreadId}
          onOpenActorThread={onOpenActorThread}
        />
      );
    case "permissions":
      return (
        <PermissionsApprovalCard
          request={request}
          onRespond={onRespond}
          onRespondError={onRespondError}
          actorName={actorName}
          actorThreadId={actorThreadId}
          onOpenActorThread={onOpenActorThread}
        />
      );
    case "userInput":
      return (
        <UserInputCard
          request={request}
          onRespond={onRespond}
          onInterruptTurn={onInterruptTurn}
          actorName={actorName}
          actorThreadId={actorThreadId}
          onOpenActorThread={onOpenActorThread}
        />
      );
    case "elicitation":
      return <ElicitationCard request={request} onRespond={onRespond} />;
    default:
      return (
        <GenericRequestCard
          request={request}
          onRespond={onRespond}
          onRespondError={onRespondError}
        />
      );
  }
};

/* ------------------------------------------------------------------ */
/* Command & Network Approval (Official 388269 + 131169 Ia2g)          */
/* ------------------------------------------------------------------ */

const CommandApprovalCard: React.FC<{
  request: PendingServerRequest;
  onRespond: (id: any, result: any) => void;
  onRespondError: (id: any, message: string) => void;
  actorName?: string | null;
  actorThreadId?: string | null;
  onOpenActorThread?: (threadId: string) => void;
}> = ({ request, onRespond, actorName, actorThreadId, onOpenActorThread }) => {
  const params = (request.params ?? {}) as CommandExecutionRequestApprovalParams;
  const legacy = isLegacyApprovalMethod(request.method);
  const command = describeCommand(params);
  const cwd = params.cwd || "";
  const reason = params.reason || "";
  const network = params.networkApprovalContext;
  const networkAmendments = Array.isArray(params.proposedNetworkPolicyAmendments)
    ? params.proposedNetworkPolicyAmendments
    : [];
  const allowNetworkAmendment = networkAmendments.find((a) => a.action === "allow") ?? null;

  const collapsible = shouldCollapseCommand(command);
  const [expanded, setExpanded] = useState(false);

  const splitOptions = useMemo(() => buildCommandApprovalOptions(params), [params]);

  const answer = (decision: CommandExecutionApprovalDecision) => {
    if (legacy) {
      return onRespond(request.id, mapLegacyCommandDecision(decision));
    }
    return onRespond(request.id, commandApprovalResponse(decision));
  };

  const destination = network ? `${network.protocol}://${network.host}` : "";
  const actorNode = renderApprovalActor(actorName, actorThreadId, onOpenActorThread);
  const title: React.ReactNode = network
    ? actorNode
      ? <>允许 {actorNode} 与 {destination} 建立连接？</>
      : `允许 ChatGPT 与 ${destination} 建立连接？`
    : params.kind === "writeStdin"
      ? "需要确认终端输入"
      : actorNode
        ? <>是否要让 {actorNode} 运行此命令？</>
        : "允许 ChatGPT 运行此命令？";

  return (
    <CardShell
      surfaceKind={network ? "network" : "command"}
      eyebrowIcon={network ? <GlobeIcon size={14} /> : <TerminalIcon size={14} />}
      eyebrowLabel={network ? "互联网访问" : "终端"}
      title={title}
      subtitle={network ? `${network.host} 不在当前网络允许列表中` : undefined}
      reason={reason || undefined}
      footerLeading={
        network && allowNetworkAmendment ? (
          <button
            type="button"
            className="approval-btn-outline"
            onClick={() =>
              answer({
                applyNetworkPolicyAmendment: {
                  network_policy_amendment: allowNetworkAmendment,
                },
              })
            }
          >
            始终允许
          </button>
        ) : undefined
      }
      footer={
        <>
          <button type="button" className="btn-decline" onClick={() => answer("decline")}>
            <span>拒绝</span>
            <kbd className="approval-kbd" aria-hidden="true">
              Esc
            </kbd>
          </button>
          <SplitApproveButton
            primaryLabel="允许一次"
            primaryShortcut="Enter"
            options={splitOptions}
            onPrimary={() => answer("accept")}
            onSelectOption={(opt) => answer(opt.decision)}
          />
        </>
      }
    >
      {command && (
        <div className="approval-command-box">
          <div className="approval-command-scroll">
            <code
              className={`approval-command-code${
                collapsible && !expanded ? " approval-command-code--collapsed" : ""
              }`}
            >
              {command}
            </code>
          </div>
          {collapsible && (
            <div className="approval-command-toggle-row">
              <button
                type="button"
                className="approval-expand-btn"
                aria-expanded={expanded}
                onClick={() => setExpanded((prev) => !prev)}
              >
                {expanded ? "折叠" : "展开"}
              </button>
            </div>
          )}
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
          <span className="approval-meta-label">目标地址</span>
          <span className="mono">{destination}</span>
        </div>
      )}
    </CardShell>
  );
};

/* ------------------------------------------------------------------ */
/* File-Change Approval (Official 388269 + 131169 Ia2g)                */
/* ------------------------------------------------------------------ */

const FileChangeApprovalCard: React.FC<{
  request: PendingServerRequest;
  onRespond: (id: any, result: any) => void;
  onRespondError: (id: any, message: string) => void;
  actorName?: string | null;
  actorThreadId?: string | null;
  onOpenActorThread?: (threadId: string) => void;
}> = ({ request, onRespond, actorName, actorThreadId, onOpenActorThread }) => {
  const params = (request.params ?? {}) as FileChangeRequestApprovalParams;
  const legacy = isLegacyApprovalMethod(request.method);
  const splitOptions = useMemo(() => buildFileChangeApprovalOptions(), []);

  const decide = (decision: FileChangeApprovalDecision) => {
    if (legacy) {
      return onRespond(request.id, mapLegacyFileChangeDecision(decision));
    }
    return onRespond(request.id, fileChangeApprovalResponse(decision));
  };

  const actorNode = renderApprovalActor(actorName, actorThreadId, onOpenActorThread);
  const title: React.ReactNode = actorNode
    ? <>允许 {actorNode} 编辑以下文件吗？</>
    : "是否允许 ChatGPT 编辑以下文件？";

  return (
    <CardShell
      surfaceKind="fileChange"
      eyebrowIcon={<DiffIcon size={14} />}
      eyebrowLabel="编辑文件"
      title={title}
      reason={params.reason || undefined}
      footer={
        <>
          <button type="button" className="btn-decline" onClick={() => decide("decline")}>
            <span>拒绝</span>
            <kbd className="approval-kbd" aria-hidden="true">
              Esc
            </kbd>
          </button>
          <SplitApproveButton
            primaryLabel="允许一次"
            primaryShortcut="Enter"
            options={splitOptions}
            onPrimary={() => decide("accept")}
            onSelectOption={(opt) => decide(opt.decision)}
          />
        </>
      }
    >
      {params.grantRoot && (
        <div className="approval-meta-line">
          <span className="approval-meta-label">写入目录</span>
          <span className="mono ellipsis" title={params.grantRoot}>
            {params.grantRoot}
          </span>
        </div>
      )}
      <div className="approval-hint">
        变更内容会显示在本轮差异中，可在右侧「变更」面板审阅后再决定。
      </div>
    </CardShell>
  );
};

/* ------------------------------------------------------------------ */
/* Permissions Approval                                                */
/* ------------------------------------------------------------------ */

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
  actorName?: string | null;
  actorThreadId?: string | null;
  onOpenActorThread?: (threadId: string) => void;
}> = ({ request, onRespond, actorName, actorThreadId, onOpenActorThread }) => {
  const params = (request.params ?? {}) as PermissionsRequestApprovalParams;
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

  const splitOptions = useMemo<ApprovalSplitOption[]>(
    () => [
      {
        id: "turn",
        label: "允许一次",
        description: "仅在本次任务中授予这些权限",
        decision: "turn",
      },
      {
        id: "session",
        label: "允许此对话",
        description: "在整个对话期间持续授予这些权限",
        decision: "session",
      },
    ],
    []
  );

  const actorNode = renderApprovalActor(actorName, actorThreadId, onOpenActorThread);
  const title = buildPermissionsActorTitle(
    actorName,
    actorNode,
    entries,
    Boolean(netPerms?.enabled)
  );

  return (
    <CardShell
      surfaceKind="permissions"
      eyebrowIcon={<HandApprovalIcon size={14} />}
      eyebrowLabel="请求权限"
      title={title}
      subtitle={params.reason || "请求本次任务所需的额外文件系统或网络权限"}
      footer={
        <>
          <button
            type="button"
            className="btn-decline"
            onClick={() => onRespond(request.id, permissionsApprovalResponse(params, "turn", false))}
          >
            <span>拒绝</span>
            <kbd className="approval-kbd" aria-hidden="true">
              Esc
            </kbd>
          </button>
          <SplitApproveButton
            primaryLabel="允许一次"
            primaryShortcut="Enter"
            options={splitOptions}
            onPrimary={() =>
              onRespond(
                request.id,
                permissionsApprovalResponse(params, "turn", true, strictAutoReview)
              )
            }
            onSelectOption={(opt) =>
              onRespond(
                request.id,
                permissionsApprovalResponse(params, opt.decision, true, strictAutoReview)
              )
            }
          />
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
      <label className="approval-checkbox-row">
        <input
          type="checkbox"
          checked={strictAutoReview}
          onChange={(e) => setStrictAutoReview(e.target.checked)}
        />
        <span>严格审查后续命令</span>
      </label>
    </CardShell>
  );
};

/* ------------------------------------------------------------------ */
/* Multi-Question User Input (Official 680316 A3S8 `1 / N` Paginator)  */
/* ------------------------------------------------------------------ */

const UserInputCard: React.FC<{
  request: PendingServerRequest;
  onRespond: (id: any, result: any) => void;
  onInterruptTurn?: () => void;
  actorName?: string | null;
  actorThreadId?: string | null;
  onOpenActorThread?: (threadId: string) => void;
}> = ({ request, onRespond, onInterruptTurn, actorName, actorThreadId, onOpenActorThread }) => {
  const params = (request.params ?? {}) as ToolRequestUserInputParams;
  const questions: ToolRequestUserInputQuestion[] = Array.isArray(params.questions)
    ? params.questions
    : [];
  const requestIdentity = `${typeof request.id}:${String(request.id)}:${request.generation}`;
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [freeform, setFreeform] = useState<Record<string, string>>({});
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setAnswers({});
    setFreeform({});
    setActiveIndex(0);
  }, [requestIdentity]);

  const totalQuestions = questions.length;
  const safeIndex = totalQuestions > 0 ? Math.min(Math.max(activeIndex, 0), totalQuestions - 1) : 0;
  const activeQuestion = questions[safeIndex];
  const isLastQuestion = totalQuestions <= 1 || safeIndex >= totalQuestions - 1;

  const pick = (question: ToolRequestUserInputQuestion, label: string, advance = true) => {
    setAnswers((prev) => ({ ...prev, [question.id]: [label] }));
    setFreeform((prev) => {
      if (!prev[question.id]) return prev;
      const next = { ...prev };
      delete next[question.id];
      return next;
    });
    if (advance && safeIndex < totalQuestions - 1) {
      setActiveIndex(safeIndex + 1);
    }
  };

  const canSubmit = questions.some(
    (q) => (freeform[q.id] || "").trim() || answers[q.id]?.length
  );

  // NOTE: Keep `submit` self-contained with its exact variable set for verify-approval.mjs AST replay.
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

  const handleEscapeDismiss = () => {
    if (params.autoResolutionMs != null || !onInterruptTurn) {
      onRespond(request.id, { answers: {} });
    } else {
      onInterruptTurn();
    }
  };

  const goPrev = () => setActiveIndex((idx) => Math.max(0, idx - 1));
  const goNext = () => setActiveIndex((idx) => Math.min(totalQuestions - 1, idx + 1));

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || isImeComposingEvent(e)) return;
    const target = e.target as HTMLElement | null;
    const inTextInput = Boolean(
      target?.closest?.("input, textarea, [contenteditable]:not([contenteditable='false'])")
    );
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      handleEscapeDismiss();
      return;
    }
    if (inTextInput || !activeQuestion) return;

    const opts = Array.isArray(activeQuestion.options) ? activeQuestion.options : [];
    if (opts.length > 0 && /^[1-9]$/.test(e.key)) {
      const optIdx = Number(e.key) - 1;
      if (optIdx >= 0 && optIdx < opts.length) {
        e.preventDefault();
        e.stopPropagation();
        const label = opts[optIdx]?.label ?? String(opts[optIdx]);
        pick(activeQuestion, label, true);
        return;
      }
    }
    if (opts.length > 0 && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      e.stopPropagation();
      const currentLabel = answers[activeQuestion.id]?.[0];
      const currentOptIdx = opts.findIndex((o) => (o?.label ?? String(o)) === currentLabel);
      const nextIdx =
        e.key === "ArrowDown"
          ? currentOptIdx < 0
            ? 0
            : (currentOptIdx + 1) % opts.length
          : currentOptIdx <= 0
            ? opts.length - 1
            : currentOptIdx - 1;
      const label = opts[nextIdx]?.label ?? String(opts[nextIdx]);
      pick(activeQuestion, label, false);
      return;
    }
    if (totalQuestions > 1 && e.key === "ArrowLeft" && safeIndex > 0) {
      e.preventDefault();
      e.stopPropagation();
      goPrev();
      return;
    }
    if (totalQuestions > 1 && e.key === "ArrowRight" && safeIndex < totalQuestions - 1) {
      e.preventDefault();
      e.stopPropagation();
      goNext();
      return;
    }
    if (e.key === "Enter") {
      const btn = target?.closest?.("button");
      if (btn) return;
      e.preventDefault();
      e.stopPropagation();
      if (!isLastQuestion) {
        goNext();
      } else {
        submit();
      }
    }
  };

  if (!activeQuestion) return null;

  const activeOptions = Array.isArray(activeQuestion.options) ? activeQuestion.options : [];
  const actorNode = renderApprovalActor(actorName, actorThreadId, onOpenActorThread);
  const eyebrowLabel: React.ReactNode = actorNode
    ? <>{actorNode} · {activeQuestion.header || "提问"}</>
    : activeQuestion.header || "提问";

  return (
    <div onKeyDown={handleCardKeyDown}>
      <CardShell
        surfaceKind="userInput"
        eyebrowIcon={<ShieldIcon size={14} />}
        eyebrowLabel={eyebrowLabel}
        headerRight={
          totalQuestions > 1 ? (
            <div className="approval-paginator" role="navigation" aria-label="问题分页">
              <button
                type="button"
                className="approval-paginator-btn"
                aria-label="上一题"
                disabled={safeIndex <= 0}
                onClick={goPrev}
              >
                上一题
              </button>
              <span className="approval-paginator-count" data-testid="question-paginator-count">
                {safeIndex + 1} / {totalQuestions}
              </span>
              <button
                type="button"
                className="approval-paginator-btn"
                aria-label="下一题"
                disabled={safeIndex >= totalQuestions - 1}
                onClick={goNext}
              >
                下一题
              </button>
            </div>
          ) : undefined
        }
        title={activeQuestion.question}
        footerLeading={
          <button
            type="button"
            className="approval-btn-ghost"
            onClick={() => onRespond(request.id, { answers: {} })}
          >
            跳过
          </button>
        }
        footer={
          <>
            {!isLastQuestion ? (
              <button type="button" className="btn-approve" onClick={goNext}>
                <span>下一题</span>
                <kbd className="approval-kbd approval-kbd--primary" aria-hidden="true">
                  Enter
                </kbd>
              </button>
            ) : (
              <button
                type="button"
                className="btn-approve"
                disabled={!canSubmit}
                onClick={submit}
              >
                <span>提交</span>
                <kbd className="approval-kbd approval-kbd--primary" aria-hidden="true">
                  Enter
                </kbd>
              </button>
            )}
          </>
        }
      >
        {activeOptions.length > 0 && (
          <div className="approval-options-list" role="radiogroup" aria-label={activeQuestion.question}>
            {activeOptions.map((opt, oIdx) => {
              const label = opt?.label ?? String(opt);
              const isActive = answers[activeQuestion.id]?.[0] === label;
              return (
                <button
                  key={`${activeQuestion.id}:${oIdx}`}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  className={`approval-option-btn${isActive ? " selected" : ""}`}
                  onClick={() => pick(activeQuestion, label, true)}
                  title={opt?.description || ""}
                >
                  <span className="approval-option-index" aria-hidden="true">
                    {oIdx + 1}
                  </span>
                  <span className="approval-option-text">
                    <span className="approval-option-label">{label}</span>
                    {opt?.description && (
                      <span className="approval-option-desc">{opt.description}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {(activeQuestion.isOther !== false || activeOptions.length === 0) && (
          <input
            className="question-freeform-input"
            type={activeQuestion.isSecret ? "password" : "text"}
            placeholder={
              activeQuestion.isSecret
                ? "输入保密内容…"
                : activeOptions.length > 0
                  ? "否，并告诉 ChatGPT 应该如何做得不同"
                  : "在此输入"
            }
            value={freeform[activeQuestion.id] || ""}
            onChange={(e) => {
              const value = e.target.value;
              setFreeform((prev) => ({ ...prev, [activeQuestion.id]: value }));
              if (value) {
                setAnswers((prev) => {
                  const next = { ...prev };
                  delete next[activeQuestion.id];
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
      </CardShell>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Plan Implementation Confirmation Card (Official 388269 `实施此计划？`) */
/* ------------------------------------------------------------------ */

export interface PlanImplementationCardProps {
  plan: PendingPlanConfirmation;
  onImplementPlan?: (plan: PendingPlanConfirmation) => void | Promise<void>;
  onPlanFeedback?: (feedback: string, plan: PendingPlanConfirmation) => void | Promise<void>;
  onDismiss?: (plan: PendingPlanConfirmation) => void | Promise<void>;
}

export const PlanImplementationCard: React.FC<PlanImplementationCardProps> = ({
  plan,
  onImplementPlan,
  onPlanFeedback,
  onDismiss,
}) => {
  const [feedback, setFeedback] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = Boolean(plan.busy);
  const trimmedFeedback = feedback.trim();

  useEffect(() => {
    setFeedback("");
  }, [plan.threadId, plan.turnId]);

  const handleImplement = () => {
    if (busy) return;
    void onImplementPlan?.(plan);
  };

  const handleContinueDiscussion = () => {
    if (busy) return;
    if (trimmedFeedback && onPlanFeedback) {
      void onPlanFeedback(trimmedFeedback, plan);
      setFeedback("");
      return;
    }
    if (inputRef.current) {
      inputRef.current.focus();
      return;
    }
    void onDismiss?.(plan);
  };

  const handleDismiss = () => {
    if (busy) return;
    void onDismiss?.(plan);
  };

  return (
    <div
      className="approval-slot"
      data-plan-confirmation={`${plan.threadId}:${plan.turnId}`}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (busy || e.defaultPrevented || isImeComposingEvent(e)) return;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          handleDismiss();
          return;
        }
        const target = e.target as HTMLElement | null;
        const inInput = Boolean(
          target?.closest?.("input, textarea, [contenteditable]:not([contenteditable='false'])")
        );
        if (inInput) return;
        if (e.key === "1") {
          e.preventDefault();
          e.stopPropagation();
          handleImplement();
          return;
        }
        if (e.key === "Enter") {
          const btn = target?.closest?.("button");
          if (btn && !btn.classList?.contains("btn-approve")) return;
          e.preventDefault();
          e.stopPropagation();
          handleImplement();
        }
      }}
    >
      <CardShell
        surfaceKind="implementPlan"
        eyebrowIcon={<PlanLightbulbIcon size={14} />}
        eyebrowLabel="计划"
        title="实施此计划？"
        footerLeading={
          <button
            type="button"
            className="btn-decline"
            disabled={busy}
            onClick={handleDismiss}
          >
            <span>取消</span>
            <kbd className="approval-kbd" aria-hidden="true">
              Esc
            </kbd>
          </button>
        }
        footer={
          <>
            <button
              type="button"
              className="approval-btn-outline"
              disabled={busy}
              onClick={handleContinueDiscussion}
            >
              继续讨论
            </button>
            <button
              type="button"
              className="btn-approve"
              disabled={busy}
              onClick={handleImplement}
            >
              <span>是，实施此计划</span>
              <kbd className="approval-kbd approval-kbd--primary" aria-hidden="true">
                Enter
              </kbd>
            </button>
          </>
        }
      >
        <div className="approval-options-list" role="radiogroup" aria-label="实施此计划？">
          <button
            type="button"
            role="radio"
            aria-checked={trimmedFeedback.length === 0}
            className={`approval-option-btn${trimmedFeedback.length === 0 ? " selected" : ""}`}
            disabled={busy}
            onClick={handleImplement}
          >
            <span className="approval-option-index" aria-hidden="true">
              1
            </span>
            <span className="approval-option-text">
              <span className="approval-option-label">是，实施此计划</span>
            </span>
          </button>
        </div>
        <input
          ref={inputRef}
          className="question-freeform-input"
          type="text"
          disabled={busy}
          placeholder="否，并告诉 ChatGPT 应该如何做得不同"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          onKeyDown={(e) => {
            if (isImeComposingEvent(e)) return;
            if (e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              if (trimmedFeedback && onPlanFeedback) {
                void onPlanFeedback(trimmedFeedback, plan);
                setFeedback("");
              } else {
                handleImplement();
              }
            }
          }}
        />
      </CardShell>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* MCP Elicitation                                                     */
/* ------------------------------------------------------------------ */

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
  const safeUrl = useMemo(
    () => (isUrlMode ? parseSafeElicitationUrl(params.url) : null),
    [isUrlMode, params.url]
  );
  const properties = useMemo<Array<[string, any]>>(() => {
    const props = params.requestedSchema?.properties;
    if (!props || typeof props !== "object" || Array.isArray(props)) return [];
    return Object.entries(props);
  }, [params.requestedSchema]);
  const requiredFields = useMemo(
    () =>
      new Set<string>(
        Array.isArray(params.requestedSchema?.required) ? params.requestedSchema.required : []
      ),
    [params.requestedSchema]
  );

  const requestIdentity = `${typeof request.id}:${String(request.id)}:${request.generation}`;
  const [values, setValues] = useState<Record<string, any>>(() =>
    buildInitialElicitationValues(properties)
  );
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
      surfaceKind="elicitation"
      eyebrowIcon={<HandApprovalIcon size={14} />}
      eyebrowLabel={params.serverName ? `MCP · ${params.serverName}` : "MCP 交互"}
      title={`MCP 交互请求${params.serverName ? ` · ${params.serverName}` : ""}`}
      subtitle={String(message)}
      footerLeading={
        <button
          type="button"
          className="approval-btn-ghost"
          onClick={() => onRespond(request.id, elicitationResponse("cancel"))}
        >
          取消
        </button>
      }
      footer={
        <>
          <button
            type="button"
            className="btn-decline"
            onClick={() => onRespond(request.id, elicitationResponse("decline"))}
          >
            拒绝
          </button>
          <button type="button" className="btn-approve" onClick={handleAccept}>
            <CheckIcon size={14} /> {isUrlMode ? "已完成并继续" : "接受"}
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
                className="approval-btn-outline"
                onClick={() => void handleOpenExternalUrl()}
              >
                在浏览器中安全打开
              </button>
            </div>
          ) : (
            <div role="alert" className="approval-status-banner approval-status-banner--error">
              该链接协议不受支持或包含凭据，已阻止自动打开。
            </div>
          )}
          {urlError && (
            <div role="alert" className="approval-status-banner approval-status-banner--error">
              {urlError}
            </div>
          )}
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
                {schema?.description && <div className="approval-option-desc">{schema.description}</div>}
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
                  <div className="approval-options-list">
                    {multiOptions.map((opt) => {
                      const selectedList: string[] = Array.isArray(currentVal) ? currentVal : [];
                      const isSelected = selectedList.includes(opt.value);
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="checkbox"
                          aria-checked={isSelected}
                          className={`approval-option-btn${isSelected ? " selected" : ""}`}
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
                          <span className="approval-option-label">{opt.label}</span>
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
          {formError && (
            <div role="alert" className="approval-status-banner approval-status-banner--error">
              {formError}
            </div>
          )}
        </div>
      ) : (
        <pre className="approval-raw-json">{JSON.stringify(params, null, 2)}</pre>
      )}
    </CardShell>
  );
};

/* ------------------------------------------------------------------ */
/* Option Picker & Generic Request Fallback                            */
/* ------------------------------------------------------------------ */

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
        surfaceKind="optionPicker"
        eyebrowIcon={<ShieldIcon size={14} />}
        eyebrowLabel="选择"
        title={question || "请选择一项"}
        footerLeading={
          <button type="button" className="approval-btn-ghost" onClick={skip}>
            {params.skipLabel || "跳过"}
          </button>
        }
        footer={
          <>
            <button type="button" className="btn-decline" onClick={dismiss}>
              <span>取消</span>
              <kbd className="approval-kbd" aria-hidden="true">
                Esc
              </kbd>
            </button>
            <button type="button" className="btn-approve" disabled={!canSubmit} onClick={submit}>
              <span>{params.submitLabel || "提交"}</span>
              <kbd className="approval-kbd approval-kbd--primary" aria-hidden="true">
                Enter
              </kbd>
            </button>
          </>
        }
      >
        {options.length > 0 && (
          <div className="approval-options-list" role={allowMultiple ? "group" : "radiogroup"}>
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
                  className={`approval-option-btn${isSelected ? " selected" : ""}`}
                  onClick={() => toggleOption(value)}
                  title={typeof opt === "object" && opt?.description ? opt.description : ""}
                >
                  <span className="approval-option-index" aria-hidden="true">
                    {idx + 1}
                  </span>
                  <span className="approval-option-text">
                    <span className="approval-option-label">{label}</span>
                    {typeof opt === "object" && opt?.description && (
                      <span className="approval-option-desc">{opt.description}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {showFreeform && (
          <input
            className="question-freeform-input"
            type="text"
            placeholder={options.length > 0 ? "或输入其他内容…" : "在此输入"}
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
      surfaceKind="generic"
      eyebrowIcon={<ShieldIcon size={14} />}
      eyebrowLabel={request.method}
      title="需要响应请求"
      footer={
        <>
          <button
            type="button"
            className="btn-decline"
            onClick={() => onRespondError(request.id, "User declined request")}
          >
            拒绝
          </button>
          <button type="button" className="btn-approve" onClick={() => onRespond(request.id, {})}>
            确认
          </button>
        </>
      }
    >
      <pre className="approval-raw-json">{JSON.stringify(request.params ?? {}, null, 2)}</pre>
    </CardShell>
  );
};
