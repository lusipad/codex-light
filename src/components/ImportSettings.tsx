import React from "react";
import {
  IMPORT_PROVIDERS,
  formatImportItemType,
  importChoiceId,
  type ExternalImportsState,
  type ImportChoice,
  type ImportProvider,
} from "../externalImport";
import "./SettingsGeneralRows.css";
import "./ImportSettings.css";

function providerLabel(provider: ImportProvider): string {
  return provider === "cursor" ? "Cursor" : "Claude Code";
}

// Official 26.1120.6357.0 Claude Code glyph (280944.6484832f06.js#XJZz)
function ClaudeCodeGlyph() {
  return (
    <svg width={40} height={40} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path
        d="M21.1025 15.1483C21.2658 14.8857 21.5961 14.7644 21.8974 14.8759C22.2418 15.0034 22.4175 15.3869 22.29 15.7313L18.957 24.7313L18.8974 24.8514C18.7341 25.1141 18.4038 25.2354 18.1025 25.1239C17.7581 24.9963 17.5823 24.6128 17.7099 24.2684L21.0429 15.2684L21.1025 15.1483ZM14.4189 15.1766C14.5973 14.8558 15.0022 14.7405 15.3232 14.9188C15.644 15.0973 15.7593 15.5022 15.581 15.8231L13.2597 19.9999L15.581 24.1766L15.6347 24.3007C15.7276 24.5955 15.6039 24.9248 15.3232 25.0809C15.0422 25.237 14.6964 25.1684 14.4951 24.9335L14.4189 24.8231L11.9189 20.3231C11.8073 20.1223 11.8073 19.8775 11.9189 19.6766L14.4189 15.1766ZM24.6767 14.9188C24.9577 14.7627 25.3035 14.8313 25.5048 15.0663L25.581 15.1766L28.081 19.6766C28.1926 19.8775 28.1926 20.1223 28.081 20.3231L25.581 24.8231C25.4025 25.1439 24.9976 25.2592 24.6767 25.0809C24.3559 24.9025 24.2406 24.4976 24.4189 24.1766L26.7392 19.9999L24.4189 15.8231L24.3652 15.6991C24.2723 15.4042 24.396 15.075 24.6767 14.9188Z"
        fill="currentColor"
      />
    </svg>
  );
}

// Official 26.1120.6357.0 Cursor glyph (280944.6484832f06.js#wqb0)
function CursorGlyph() {
  return (
    <svg width={40} height={40} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path
        fill="currentColor"
        d="m19.002 19.952.135 9.275c.008.509.682.682.934.24l8.683-15.202a.5.5 0 0 0-.434-.748l-17.484-.015c-.51 0-.693.672-.254.93l7.928 4.673a1 1 0 0 1 .492.847"
      />
    </svg>
  );
}

function ProviderBadge({ provider }: { provider: ImportProvider }) {
  return (
    <div className={`import-provider-badge ${provider === "cursor" ? "is-cursor" : "is-claude"}`} aria-hidden="true">
      {provider === "cursor" ? <CursorGlyph /> : <ClaudeCodeGlyph />}
    </div>
  );
}

// Official 26.1120.6357.0 spinner (979387.c58778aac3.js#FyDI)
function SpinnerIcon() {
  return (
    <svg className="import-spinner" width={16} height={16} viewBox="0 0 24 24" fill="none" aria-hidden="true">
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

// Official 26.1120.6357.0 checkmark-lg-light-16 (972521.6cec9fea8c.js#ClXH)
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

// Official 26.1120.6357.0 import glyph (994130.9462135a5c.js#g1IH)
function ImportTrayIcon() {
  return (
    <svg width={20} height={20} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M2.66831 12.6664V12.5004C2.66831 12.1331 2.96607 11.8353 3.33334 11.8353C3.70061 11.8353 3.99838 12.1331 3.99838 12.5004V12.6664C3.99838 13.3773 3.99929 13.8708 4.03061 14.2543C4.0613 14.6299 4.11812 14.8414 4.19858 14.9994L4.26889 15.1263C4.4452 15.4138 4.69823 15.6482 5.00034 15.8021L5.13022 15.8578C5.27399 15.9092 5.4635 15.9471 5.74545 15.9701C6.12897 16.0014 6.62231 16.0013 7.33334 16.0013H12.6664C13.3772 16.0013 13.8708 16.0014 14.2542 15.9701C14.6296 15.9394 14.8414 15.8825 14.9994 15.8021L15.1263 15.7308C15.4137 15.5545 15.6482 15.3014 15.8021 14.9994L15.8578 14.8695C15.9092 14.7258 15.947 14.5361 15.9701 14.2543C16.0014 13.8708 16.0013 13.3772 16.0013 12.6664V12.5004C16.0013 12.1332 16.2992 11.8355 16.6664 11.8353C17.0336 11.8353 17.3314 12.1331 17.3314 12.5004V12.6664C17.3314 13.3554 17.332 13.9125 17.2953 14.3627C17.2625 14.7636 17.1975 15.1248 17.0531 15.4613L16.9867 15.6039C16.7212 16.1248 16.3173 16.5606 15.8216 16.8646L15.6039 16.9867C15.2271 17.1787 14.8206 17.2579 14.3626 17.2953C13.9124 17.3321 13.3554 17.3314 12.6664 17.3314H7.33334C6.64425 17.3314 6.0873 17.3321 5.63706 17.2953C5.23651 17.2626 4.87562 17.1982 4.5394 17.0541L4.39682 16.9867C3.8757 16.7212 3.4392 16.3175 3.1351 15.8217L3.01303 15.6039C2.82106 15.2271 2.74186 14.8207 2.70444 14.3627C2.66767 13.9125 2.66831 13.3554 2.66831 12.6664ZM9.3353 3.33337C9.3353 2.9661 9.63307 2.66833 10.0003 2.66833C10.3675 2.66851 10.6654 2.96621 10.6654 3.33337V10.8939L12.8626 8.69666L12.9671 8.61169C13.2253 8.44097 13.5767 8.4693 13.804 8.69666C14.0634 8.95633 14.0635 9.37748 13.804 9.63708L10.4701 12.9701C10.3454 13.0947 10.1766 13.1653 10.0003 13.1654C9.82397 13.1654 9.65434 13.0948 9.52963 12.9701L6.19663 9.63708L6.11166 9.53259C5.9411 9.27445 5.96934 8.92394 6.19663 8.69666C6.42392 8.46937 6.77442 8.44113 7.03256 8.61169L7.13705 8.69666L9.3353 10.8949V3.33337Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function ImportSettings({
  state,
  cwd,
  onOpenHooksSettings,
}: {
  state: ExternalImportsState;
  cwd: string;
  onOpenHooksSettings?: () => void;
}) {
  const busy = state.phase === "detecting" || state.phase === "importing";
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const confirmDialogRef = React.useRef<HTMLDialogElement>(null);
  const cancelConfirmRef = React.useRef<HTMLButtonElement>(null);
  const importButtonRef = React.useRef<HTMLButtonElement>(null);

  const closeConfirm = (restoreFocus: boolean) => {
    setConfirmOpen(false);
    if (restoreFocus) {
      const focusTrigger = () => importButtonRef.current?.focus();
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(focusTrigger);
      else focusTrigger();
    }
  };

  React.useEffect(() => {
    const el = confirmDialogRef.current;
    if (!el) return;
    if (confirmOpen) {
      if (!el.open && typeof el.showModal === "function") el.showModal();
      cancelConfirmRef.current?.focus();
    } else if (el.open && typeof el.close === "function") {
      el.close();
    }
    return () => {
      if (el.open && typeof el.close === "function") el.close();
    };
  }, [confirmOpen]);

  React.useEffect(() => {
    if (confirmOpen && (busy || state.uncertain || state.selected.length === 0)) {
      setConfirmOpen(false);
    }
  }, [confirmOpen, busy, state.uncertain, state.selected.length]);

  const groups = IMPORT_PROVIDERS.map(provider => ({
    provider,
    choices: state.choices.filter(choice => choice.provider === provider),
  })).filter(group => group.choices.length > 0);

  const toggleChoice = (choice: ImportChoice, checked: boolean) => {
    const id = importChoiceId(choice);
    state.setSelected(checked ? [...state.selected, id] : state.selected.filter(value => value !== id));
  };

  return (
    <div className="settings-scroll-container import-settings" aria-busy={busy}>
      <div className="import-settings-top">
        <p className="import-settings-overview">将其他 AI 应用的设置、项目和聊天导入 Codex</p>
      </div>

      <section className="settings-general-group" aria-labelledby="import-detection-heading">
        <div className="import-section-header">
          <div className="import-section-heading">
            <h3 id="import-detection-heading">从其他 AI 应用导入</h3>
            <p className="import-section-desc">
              {groups.length > 0
                ? "检测到可添加到 Codex 的配置，选择后再执行导入。"
                : "检测可导入的指令、设置、技能和聊天记录，选择后再执行导入。"}
            </p>
          </div>
          <button
            type="button"
            className="secondary-btn"
            disabled={busy}
            onClick={() => void state.detect(cwd, true)}
          >
            {state.phase === "detecting" ? "正在检测…" : "检测可导入内容"}
          </button>
        </div>

        <div className="settings-general-card">
          {state.scope.cwd && (
            <div className="settings-general-row">
              <div className="settings-general-copy">
                <span>检测工作区</span>
                <p>{state.scope.cwd}</p>
              </div>
            </div>
          )}

          {state.phase === "detecting" && (
            <div className="settings-general-row" role="status">
              <div className="import-row-leading">
                <span className="import-status-icon"><SpinnerIcon /></span>
                <div className="settings-general-copy">
                  <span>正在检查导入项</span>
                  <p>正在查找兼容的设置、项目和最近聊天</p>
                </div>
              </div>
            </div>
          )}

          {state.phase === "importing" && (
            <div className="settings-general-row" role="status">
              <div className="import-row-leading">
                <span className="import-status-icon"><SpinnerIcon /></span>
                <div className="settings-general-copy">
                  <span>正在导入</span>
                  <p>正在导入，已处理 {state.progress} 项。离开此页后仍会跟踪后台任务。</p>
                </div>
              </div>
            </div>
          )}

          {state.error && (
            <div className="settings-general-row import-alert-row" role="alert">
              <div className="import-row-leading">
                <span className="import-status-icon is-danger"><ErrorCircleIcon /></span>
                <div className="settings-general-copy">
                  <span>无法检查或导入部分项目</span>
                  <p>{state.error}</p>
                </div>
              </div>
              <div className="settings-general-control">
                <button
                  type="button"
                  className="secondary-btn-sm"
                  disabled={busy}
                  onClick={() => void state.detect(cwd, true)}
                >
                  重试
                </button>
              </div>
            </div>
          )}

          {state.uncertain && (
            <div className="settings-general-row import-warning-row" role="alert">
              <div className="import-row-leading">
                <span className="import-status-icon is-warning"><CautionIcon /></span>
                <div className="settings-general-copy">
                  <span>上次导入结果尚未确认，已阻止重复提交。</span>
                  <p>请核对目标数据及后台任务，避免重复写入。</p>
                </div>
              </div>
              <div className="settings-general-control">
                <button
                  type="button"
                  className="secondary-btn-sm"
                  disabled={busy}
                  onClick={() => void state.detect(cwd, true)}
                >
                  重新检测并解除锁定
                </button>
              </div>
            </div>
          )}

          {state.phase === "idle" && !state.choices.length && !state.error && (
            <div className="settings-general-row">
              <div className="import-row-leading">
                <span className="import-status-icon"><ImportTrayIcon /></span>
                <div className="settings-general-copy">
                  <span>从其他 AI 应用导入</span>
                  <p>支持 Claude Code 与 Cursor 的指令、配置、技能及兼容项目。</p>
                </div>
              </div>
            </div>
          )}

          {state.phase === "choosing" && !state.choices.length && (
            <div className="settings-general-row">
              <div className="import-row-leading">
                <span className="import-status-icon"><ImportTrayIcon /></span>
                <div className="settings-general-copy">
                  <span>未找到可导入的设置</span>
                  <p>未检测到可导入内容。</p>
                </div>
              </div>
              <div className="settings-general-control">
                <button
                  type="button"
                  className="secondary-btn-sm"
                  disabled={busy}
                  onClick={() => void state.detect(cwd, true)}
                >
                  再次检查
                </button>
              </div>
            </div>
          )}

          {groups.map(group => {
            const label = providerLabel(group.provider);
            const groupIds = group.choices.map(importChoiceId);
            const allSelected = groupIds.every(id => state.selected.includes(id));
            return (
              <React.Fragment key={group.provider}>
                <div className="import-provider-group-header">
                  <div className="import-row-leading">
                    <ProviderBadge provider={group.provider} />
                    <div className="settings-general-copy">
                      <span>{label}</span>
                      <p>导入前查看可用项目（共 {group.choices.length} 项）</p>
                    </div>
                  </div>
                  <div className="settings-general-control">
                    <button
                      type="button"
                      className="secondary-btn-sm"
                      disabled={busy || state.uncertain}
                      onClick={() => {
                        state.setSelected(
                          allSelected
                            ? state.selected.filter(id => !groupIds.includes(id))
                            : Array.from(new Set([...state.selected, ...groupIds]))
                        );
                      }}
                    >
                      {allSelected ? "取消全选" : "全选"}
                    </button>
                  </div>
                </div>
                {group.choices.map(choice => {
                  const id = importChoiceId(choice);
                  const typeLabel = formatImportItemType(choice.item.itemType);
                  return (
                    <label key={id} className="settings-general-row import-choice-row">
                      <input
                        type="checkbox"
                        className="import-choice-checkbox"
                        disabled={busy || state.uncertain}
                        checked={state.selected.includes(id)}
                        onChange={event => toggleChoice(choice, event.target.checked)}
                      />
                      <span className="settings-general-copy">
                        <span className="import-choice-title-line">
                          <span>{label} · {typeLabel}</span>
                          {typeLabel !== choice.item.itemType && (
                            <span className="import-type-pill">{choice.item.itemType}</span>
                          )}
                        </span>
                        <p>{choice.item.description}</p>
                        <p>{choice.item.cwd || "用户目录"}</p>
                      </span>
                    </label>
                  );
                })}
              </React.Fragment>
            );
          })}

          {state.selected.length > 0 && (
            <div className="import-action-bar">
              <button
                type="button"
                className="secondary-btn"
                disabled={busy}
                onClick={() => state.setSelected([])}
              >
                取消选择
              </button>
              <button
                type="button"
                ref={importButtonRef}
                className="primary-btn"
                disabled={busy || state.uncertain}
                onClick={() => setConfirmOpen(true)}
              >
                导入所选内容（{state.selected.length}）
              </button>
            </div>
          )}
        </div>
      </section>

      {state.reports.length > 0 && (
        <section className="settings-general-group" aria-labelledby="import-history-heading">
          <div className="import-section-header">
            <div className="import-section-heading">
              <h3 id="import-history-heading">导入历史</h3>
            </div>
          </div>

          {state.reports.map(report => {
            const label = providerLabel(report.provider);
            const hasFailures = report.failures.length > 0;
            return (
              <div className="settings-general-card" key={report.importId}>
                <div className="settings-general-row">
                  <div className="import-row-leading">
                    <ProviderBadge provider={report.provider} />
                    <div className="settings-general-copy">
                      <span>已从 {label} 导入</span>
                      <p role="status">
                        服务报告成功 {report.successes.length} 项，失败 {report.failures.length} 项。
                      </p>
                    </div>
                  </div>
                  <div className="settings-general-control">
                    <span className={`import-history-summary${hasFailures ? " has-failures" : ""}`}>
                      <span className="import-history-dot" aria-hidden="true" />
                      {hasFailures
                        ? `已导入 ${report.successes.length} 项 · ${report.failures.length} 项未导入`
                        : `已导入 ${report.successes.length} 项`}
                    </span>
                  </div>
                </div>

                {report.successes.map((item, index) => (
                  <div className="settings-general-row import-history-item-row" key={`success-${index}`}>
                    <span className="import-status-icon is-success"><CheckmarkIcon /></span>
                    <div className="settings-general-copy">
                      <span>
                        {formatImportItemType(item.itemType)} · {item.target || item.source || "未返回目标"}
                      </span>
                      {item.readback && <p>{item.readback}</p>}
                    </div>
                  </div>
                ))}

                {report.failures.map((item, index) => (
                  <div className="settings-general-row import-history-item-row import-alert-row" key={`failure-${index}`} role="alert">
                    <span className="import-status-icon is-danger"><ErrorCircleIcon /></span>
                    <div className="settings-general-copy">
                      <span>
                        {formatImportItemType(item.itemType)} · {item.source || "未知来源"}
                      </span>
                      <p>{item.message || "导入失败"}</p>
                    </div>
                  </div>
                ))}

                {onOpenHooksSettings && report.successes.some(item => String(item.itemType).toUpperCase() === "HOOKS") && (
                  <div className="settings-general-row import-hooks-manage-row">
                    <div className="settings-general-copy">
                      <span>管理导入的钩子</span>
                      <p>在 Hooks 设置中管理已导入的钩子</p>
                    </div>
                    <div className="settings-general-control">
                      <button
                        type="button"
                        className="secondary-btn-sm"
                        onClick={() => onOpenHooksSettings()}
                      >
                        打开钩子设置
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      <dialog
        ref={confirmDialogRef}
        className="codex-modal-dialog import-confirm-dialog"
        aria-labelledby="import-confirm-title"
        aria-describedby="import-confirm-description"
        style={{ width: "min(420px, calc(100vw - 32px))", padding: 24, margin: "auto" }}
        onCancel={event => {
          event.preventDefault();
          closeConfirm(true);
        }}
        onKeyDown={event => {
          if (event.key === "Escape") {
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
              event.preventDefault();
              event.stopPropagation();
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            closeConfirm(true);
          } else if (event.key === "Enter" && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h3 id="import-confirm-title" style={{ margin: 0, fontSize: 15, fontWeight: 500 }}>确认导入所选内容？</h3>
          <p id="import-confirm-description" style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
            将导入选中的 {state.selected.length} 项内容，可能写入目标配置与文件。是否继续？
          </p>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
            <button
              type="button"
              ref={cancelConfirmRef}
              className="secondary-btn"
              onClick={() => closeConfirm(true)}
            >
              取消
            </button>
            <button
              type="button"
              className="primary-btn"
              disabled={busy || state.uncertain || state.selected.length === 0}
              onClick={() => {
                setConfirmOpen(false);
                if (!busy && !state.uncertain && state.selected.length > 0) {
                  void state.start();
                }
              }}
            >
              确认导入
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
