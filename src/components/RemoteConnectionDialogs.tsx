import React, { useEffect, useId, useRef, useState } from "react";
import { Check, Copy, Pencil, RefreshCw, X } from "lucide-react";
import {
  REMOTE_HOST_COLORS,
  getRemoteHostColorHex,
  getSshValidationErrorMessage,
  validateSshConnectionForm,
  type RemoteControlPairingStartResult,
  type SshConnectionItem,
  type SshFormDraft,
  type SshFormValidationError,
  type WslConnectionItem,
} from "../remoteConnections";

function isImeComposing(event: KeyboardEvent | React.KeyboardEvent): boolean {
  const nativeEvent = "nativeEvent" in event ? event.nativeEvent : event;
  return Boolean(
    (nativeEvent as { isComposing?: boolean }).isComposing ||
      (nativeEvent as { keyCode?: number }).keyCode === 229
  );
}

interface ModalFrameProps {
  open: boolean;
  title: string;
  titleLeading?: React.ReactNode;
  headerActions?: React.ReactNode;
  size?: "compact" | "default";
  disableClose?: boolean;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  testId?: string;
}

function ConnectionModalFrame({
  open,
  title,
  titleLeading,
  headerActions,
  size = "default",
  disableClose = false,
  onClose,
  children,
  footer,
  testId,
}: ModalFrameProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const doc = typeof document !== "undefined" ? document : null;
    previousFocusRef.current = (doc?.activeElement as HTMLElement | null) ?? null;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isImeComposing(event)) return;
      if (event.key === "Escape" && !disableClose) {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
      }
    };

    const target = typeof window !== "undefined" ? window : null;
    target?.addEventListener("keydown", handleKeyDown, true);

    const frame =
      typeof requestAnimationFrame === "function"
        ? requestAnimationFrame(() => {
            const dialog = dialogRef.current;
            if (!dialog) return;
            const autoFocusTarget = dialog.querySelector<HTMLElement>(
              "[data-autofocus='true']:not(:disabled)"
            );
            (autoFocusTarget ?? dialog).focus?.();
          })
        : null;

    return () => {
      if (frame !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(frame);
      }
      target?.removeEventListener("keydown", handleKeyDown, true);
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && typeof prev.focus === "function") {
        prev.focus();
      }
    };
  }, [open, disableClose]);

  if (!open) return null;

  return (
    <div
      className="rc-modal-backdrop"
      data-testid={testId ? `${testId}-backdrop` : undefined}
      onClick={(event) => {
        if (event.target === event.currentTarget && !disableClose) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-testid={testId}
        className={`rc-modal-dialog rc-modal-${size}`}
        onKeyDown={(event) => {
          if (isImeComposing(event)) return;
          if (event.key === "Escape" && !disableClose) {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <div className="rc-modal-header">
          <div className="rc-modal-title-group">
            {titleLeading}
            <h2 id={titleId} className="rc-modal-title">
              {title}
            </h2>
          </div>
          <div className="rc-modal-header-actions">
            {headerActions}
            <button
              type="button"
              className="rc-icon-btn"
              aria-label="关闭"
              title="关闭"
              disabled={disableClose}
              onClick={onClose}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="rc-modal-body">{children}</div>
        {footer ? <div className="rc-modal-footer">{footer}</div> : null}
      </div>
    </div>
  );
}

// ── 1. SSH Discovery Dialog (`178725#eG`) ────────────────────────────────────

export interface SshDiscoveryDialogProps {
  open: boolean;
  sshAliases: string[];
  selectedAliases: string[];
  refreshing: boolean;
  isSaving: boolean;
  error?: string | null;
  onToggleAlias: (alias: string) => void;
  onRefresh: () => void;
  onAddManually: () => void;
  onSave: () => void;
  onClose: () => void;
}

export function SshDiscoveryDialog({
  open,
  sshAliases,
  selectedAliases,
  refreshing,
  isSaving,
  error,
  onToggleAlias,
  onRefresh,
  onAddManually,
  onSave,
  onClose,
}: SshDiscoveryDialogProps) {
  const canSubmit = !isSaving && sshAliases.some((alias) => selectedAliases.includes(alias));

  return (
    <ConnectionModalFrame
      open={open}
      title="添加 SSH 连接"
      size="default"
      disableClose={isSaving}
      onClose={onClose}
      testId="ssh-discovery-dialog"
      footer={
        <div className="rc-discovery-footer">
          <div className="rc-discovery-footer-left">
            <button
              type="button"
              className="rc-icon-btn"
              aria-label="刷新"
              title="刷新"
              disabled={refreshing || isSaving}
              onClick={onRefresh}
            >
              <RefreshCw
                size={14}
                aria-hidden="true"
                className={refreshing ? "rc-spin" : undefined}
              />
            </button>
            <button
              type="button"
              className="rc-btn-ghost-text"
              disabled={isSaving}
              onClick={onAddManually}
            >
              手动添加
            </button>
          </div>
          <div className="rc-discovery-footer-right">
            <button
              type="button"
              className="rc-btn-primary"
              disabled={!canSubmit}
              onClick={onSave}
            >
              添加
            </button>
          </div>
        </div>
      }
    >
      {error ? (
        <div className="rc-alert-error" role="alert">
          {error}
        </div>
      ) : null}

      {refreshing && sshAliases.length === 0 ? (
        <p className="rc-discovery-empty" role="status">
          正在加载 SSH 连接…
        </p>
      ) : sshAliases.length === 0 ? (
        <p className="rc-discovery-empty" role="status">
          未发现 SSH 连接
        </p>
      ) : (
        <div className="rc-discovery-list" role="group" aria-label="已发现的 SSH 别名">
          {sshAliases.map((alias) => {
            const checked = selectedAliases.includes(alias);
            return (
              <label key={alias} className="rc-discovery-row">
                <input
                  type="checkbox"
                  className="rc-checkbox"
                  checked={checked}
                  disabled={isSaving}
                  aria-label={`选择 ${alias}`}
                  onChange={() => onToggleAlias(alias)}
                />
                <span className="rc-discovery-alias">{alias}</span>
              </label>
            );
          })}
        </div>
      )}
    </ConnectionModalFrame>
  );
}

// ── 2. SSH Add/Edit Dialog (`178725#lofq` + `RNqs` + `FjhA`) ────────────────

export interface SshConnectionEditorDialogProps {
  open: boolean;
  mode: "add" | "edit";
  draft: SshFormDraft;
  existingConnections: ReadonlyArray<Pick<SshConnectionItem, "hostId" | "displayName">>;
  editingHostId: string | null;
  initialColor: string | null;
  isSaving: boolean;
  isDarkTheme: boolean;
  onSubmit: (draft: SshFormDraft, color: string | null | undefined) => void;
  onClose: () => void;
}

export function SshConnectionEditorDialog({
  open,
  mode,
  draft,
  existingConnections,
  editingHostId,
  initialColor,
  isSaving,
  isDarkTheme,
  onSubmit,
  onClose,
}: SshConnectionEditorDialogProps) {
  const [formState, setFormState] = useState<SshFormDraft>(draft);
  const [selectedColor, setSelectedColor] = useState<string | null | undefined>(undefined);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [errors, setErrors] = useState<SshFormValidationError[]>([]);

  useEffect(() => {
    if (!open) return;
    setFormState(draft);
    setSelectedColor(undefined);
    setColorPickerOpen(false);
    setHasSubmitted(false);
    setErrors([]);
  }, [open, draft, mode]);

  const isAliasMode = mode === "edit" && formState.targetKind === "alias";
  const effectiveColor = selectedColor === undefined ? initialColor : selectedColor;
  const effectiveColorId = effectiveColor ?? "black";
  const activeSwatchHex = getRemoteHostColorHex(effectiveColor, isDarkTheme);

  const updateField = <K extends keyof SshFormDraft>(key: K, value: SshFormDraft[K]) => {
    const nextDraft = { ...formState, [key]: value };
    setFormState(nextDraft);
    if (hasSubmitted) {
      setErrors(
        validateSshConnectionForm({
          draft: nextDraft,
          existingConnections,
          editingHostId,
        })
      );
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    setHasSubmitted(true);
    const validationErrors = validateSshConnectionForm({
      draft: formState,
      existingConnections,
      editingHostId,
    });
    setErrors(validationErrors);
    if (validationErrors.length > 0) return;
    onSubmit(formState, selectedColor);
  };

  return (
    <ConnectionModalFrame
      open={open}
      title={mode === "add" ? "添加 SSH 连接" : "编辑连接"}
      size={mode === "add" ? "default" : "compact"}
      disableClose={isSaving}
      onClose={onClose}
      testId="ssh-editor-dialog"
      footer={
        <div className="rc-modal-footer-actions">
          <button
            type="button"
            className="rc-btn-secondary"
            disabled={isSaving}
            onClick={onClose}
          >
            取消
          </button>
          <button
            type="submit"
            form="rc-ssh-editor-form"
            className="rc-btn-primary"
            disabled={isSaving}
          >
            保存
          </button>
        </div>
      }
    >
      <form id="rc-ssh-editor-form" className="rc-editor-form" onSubmit={handleSubmit} noValidate>
        {errors.length > 0 ? (
          <div className="rc-alert-error" role="alert" data-testid="ssh-form-errors">
            {errors.map((code) => (
              <div key={code}>{getSshValidationErrorMessage(code)}</div>
            ))}
          </div>
        ) : null}

        <div className="rc-field">
          <label htmlFor="rc-ssh-display-name" className="rc-field-label">
            显示名称
          </label>
          <div className="rc-segmented-input-wrap">
            <div className="rc-color-picker-anchor">
              <button
                type="button"
                className="rc-color-trigger-btn"
                aria-label="更改连接颜色"
                title="更改连接颜色"
                aria-haspopup="true"
                aria-expanded={colorPickerOpen}
                disabled={isSaving}
                onClick={() => setColorPickerOpen((prev) => !prev)}
              >
                <span
                  className="rc-color-dot"
                  style={{ backgroundColor: activeSwatchHex }}
                  aria-hidden="true"
                />
              </button>
              {colorPickerOpen ? (
                <div className="rc-color-popover" data-testid="ssh-color-popover">
                  <div className="rc-color-popover-title">连接颜色</div>
                  <div
                    className="rc-color-swatches"
                    role="radiogroup"
                    aria-label="连接颜色"
                  >
                    {REMOTE_HOST_COLORS.map((option) => {
                      const isSelected = effectiveColorId === option.id;
                      const hex = isDarkTheme ? option.darkHex : option.lightHex;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          aria-label={option.label}
                          title={option.label}
                          className={`rc-color-swatch${isSelected ? " is-selected" : ""}`}
                          onClick={() => {
                            setSelectedColor(option.id === "black" ? null : option.id);
                            setColorPickerOpen(false);
                          }}
                        >
                          <span
                            className="rc-color-swatch-fill"
                            style={{ backgroundColor: hex }}
                            aria-hidden="true"
                          >
                            {isSelected ? <Check size={11} aria-hidden="true" /> : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
            <input
              id="rc-ssh-display-name"
              type="text"
              className="rc-segmented-text-input"
              data-autofocus="true"
              value={formState.displayName}
              disabled={isSaving}
              onChange={(event) => updateField("displayName", event.target.value)}
            />
          </div>
        </div>

        <div className="rc-field">
          <label htmlFor="rc-ssh-host" className="rc-field-label">
            {isAliasMode ? "别名" : "主机名"}
          </label>
          <input
            id="rc-ssh-host"
            type="text"
            className="rc-text-input"
            placeholder={isAliasMode ? undefined : "host.com 或 user@host.com"}
            value={formState.sshHost}
            disabled={isSaving || isAliasMode}
            onChange={(event) => updateField("sshHost", event.target.value)}
          />
        </div>

        {!isAliasMode ? (
          <>
            <div className="rc-field">
              <label htmlFor="rc-ssh-port" className="rc-field-label">
                SSH 端口 <span className="rc-field-optional">（可选）</span>
              </label>
              <input
                id="rc-ssh-port"
                type="text"
                inputMode="numeric"
                className="rc-text-input"
                value={formState.sshPort}
                disabled={isSaving}
                onChange={(event) => updateField("sshPort", event.target.value)}
              />
            </div>

            <div className="rc-field">
              <div
                className="rc-auth-segmented"
                role="radiogroup"
                aria-label="SSH 身份验证方法"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={formState.authMode === "none"}
                  disabled={isSaving}
                  className={`rc-auth-segment${formState.authMode === "none" ? " is-active" : ""}`}
                  onClick={() => updateField("authMode", "none")}
                >
                  无身份验证
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={formState.authMode === "identity"}
                  disabled={isSaving}
                  className={`rc-auth-segment${formState.authMode === "identity" ? " is-active" : ""}`}
                  onClick={() => updateField("authMode", "identity")}
                >
                  身份文件
                </button>
              </div>
            </div>

            {formState.authMode === "identity" ? (
              <div className="rc-field">
                <label htmlFor="rc-ssh-identity" className="rc-field-label">
                  身份文件路径
                </label>
                <input
                  id="rc-ssh-identity"
                  type="text"
                  className="rc-text-input"
                  value={formState.identity}
                  disabled={isSaving}
                  onChange={(event) => updateField("identity", event.target.value)}
                />
              </div>
            ) : null}
          </>
        ) : null}
      </form>
    </ConnectionModalFrame>
  );
}

// ── 3. Connection Details Dialog (`178725#tE` + `tz`) ─────────────────────────

export interface ConnectionDetailsDialogProps {
  connection: SshConnectionItem | WslConnectionItem | null;
  isDarkTheme: boolean;
  onEditSsh?: (hostId: string) => void;
  onCopyValue: (value: string) => void;
  onClose: () => void;
}

interface DetailRowSpec {
  id: string;
  label: string;
  value: string;
  copyValue: string | null;
}

function buildDetailRows(connection: SshConnectionItem | WslConnectionItem): DetailRowSpec[] {
  const version = connection.runtime.appServerVersion?.trim() || "";
  if (connection.source === "wsl") {
    const rows: DetailRowSpec[] = [
      { id: "distro", label: "发行版", value: connection.distro, copyValue: connection.distro },
    ];
    if (connection.runtime.state === "connected" && version.length > 0) {
      rows.push({ id: "version", label: "版本", value: version, copyValue: version });
    }
    return rows;
  }

  const rows: DetailRowSpec[] = [];
  const alias = connection.sshAlias?.trim() || "";
  if (connection.source === "discovered" && alias.length > 0) {
    rows.push({ id: "alias", label: "别名", value: alias, copyValue: alias });
  }
  rows.push(
    {
      id: "host",
      label: "主机",
      value: connection.sshHost || "—",
      copyValue: connection.sshHost || null,
    },
    {
      id: "port",
      label: "端口",
      value: connection.sshPort != null ? String(connection.sshPort) : "—",
      copyValue: connection.sshPort != null ? String(connection.sshPort) : null,
    },
    {
      id: "identity",
      label: "身份文件",
      value: connection.identity ?? "—",
      copyValue: connection.identity,
    }
  );
  if (connection.runtime.state === "connected" && version.length > 0) {
    rows.push({ id: "version", label: "版本", value: version, copyValue: version });
  }
  return rows;
}

export function ConnectionDetailsDialog({
  connection,
  isDarkTheme,
  onEditSsh,
  onCopyValue,
  onClose,
}: ConnectionDetailsDialogProps) {
  if (!connection) return null;

  const rows = buildDetailRows(connection);
  const dotHex = getRemoteHostColorHex(connection.color, isDarkTheme);
  const isSsh = connection.source !== "wsl";

  return (
    <ConnectionModalFrame
      open={Boolean(connection)}
      title={connection.displayName}
      size="compact"
      onClose={onClose}
      testId="connection-details-dialog"
      titleLeading={
        <span
          className="rc-color-dot rc-color-dot-lg"
          style={{ backgroundColor: dotHex }}
          aria-hidden="true"
        />
      }
      headerActions={
        isSsh && onEditSsh ? (
          <button
            type="button"
            className="rc-icon-btn"
            aria-label="编辑连接"
            title="编辑连接"
            onClick={() => {
              onClose();
              onEditSsh(connection.hostId);
            }}
          >
            <Pencil size={14} aria-hidden="true" />
          </button>
        ) : null
      }
    >
      <div className="rc-details-card" data-testid="connection-details-card">
        {rows.map((row) => (
          <div key={row.id} className="rc-details-row">
            <span className="rc-details-label">{row.label}</span>
            <div className="rc-details-value-cell">
              {row.copyValue ? (
                <button
                  type="button"
                  className="rc-details-copy-btn"
                  title="点击复制"
                  aria-label={`复制${row.label}：${row.value}`}
                  onClick={() => onCopyValue(row.copyValue!)}
                >
                  <span className="rc-details-value-text">{row.value}</span>
                  <Copy size={12} aria-hidden="true" className="rc-details-copy-icon" />
                </button>
              ) : (
                <span className="rc-details-value-text is-muted">{row.value}</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </ConnectionModalFrame>
  );
}

// ── 4. Remote Control Pairing Dialog (`remoteControl/pairing/start`) ─────────

export interface RemoteControlPairingDialogProps {
  open: boolean;
  starting: boolean;
  pairing: RemoteControlPairingStartResult | null;
  claimed: boolean;
  error: string | null;
  onRetry: () => void;
  onCopyCode: (code: string) => void;
  onClose: () => void;
}

function formatExpiryTime(expiresAt: number): string {
  const millis = expiresAt < 1e12 ? expiresAt * 1000 : expiresAt;
  const date = new Date(millis);
  if (Number.isNaN(date.getTime())) return String(expiresAt);
  return date.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function RemoteControlPairingDialog({
  open,
  starting,
  pairing,
  claimed,
  error,
  onRetry,
  onCopyCode,
  onClose,
}: RemoteControlPairingDialogProps) {
  const displayCode = pairing?.manualPairingCode?.trim() || pairing?.pairingCode?.trim() || "";

  return (
    <ConnectionModalFrame
      open={open}
      title="添加设备以远程控制此电脑"
      size="compact"
      onClose={onClose}
      testId="remote-control-pairing-dialog"
      footer={
        <div className="rc-modal-footer-actions">
          {error ? (
            <button type="button" className="rc-btn-secondary" onClick={onRetry}>
              重试
            </button>
          ) : null}
          <button type="button" className="rc-btn-primary" onClick={onClose}>
            {claimed ? "完成" : "关闭"}
          </button>
        </div>
      }
    >
      {starting ? (
        <p className="rc-pairing-status" role="status">
          正在生成配对码…
        </p>
      ) : error ? (
        <div className="rc-alert-error" role="alert">
          {error}
        </div>
      ) : claimed ? (
        <div className="rc-pairing-success" role="status">
          <Check size={18} aria-hidden="true" />
          <span>设备已成功配对并获得远程控制权限。</span>
        </div>
      ) : pairing ? (
        <div className="rc-pairing-content">
          <p className="rc-pairing-hint">
            在手机或其他已登录相同 ChatGPT 账户的设备中输入以下配对码以连接此电脑：
          </p>
          {displayCode ? (
            <div className="rc-pairing-code-box">
              <code className="rc-pairing-code" data-testid="remote-control-pairing-code">
                {displayCode}
              </code>
              <button
                type="button"
                className="rc-btn-secondary rc-btn-sm"
                onClick={() => onCopyCode(displayCode)}
              >
                <Copy size={13} aria-hidden="true" />
                <span>复制</span>
              </button>
            </div>
          ) : null}
          {pairing.manualPairingCode &&
          pairing.pairingCode &&
          pairing.manualPairingCode !== pairing.pairingCode ? (
            <div className="rc-pairing-meta">
              配对令牌：<code>{pairing.pairingCode}</code>
            </div>
          ) : null}
          <div className="rc-pairing-meta">
            有效期至 {formatExpiryTime(pairing.expiresAt)} · 正在等待设备确认配对…
          </div>
        </div>
      ) : null}
    </ConnectionModalFrame>
  );
}
