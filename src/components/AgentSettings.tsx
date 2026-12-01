import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAgentConfiguration, type AgentConfigurationFieldKey } from "../agentConfiguration";
import type { ModelInfo } from "../types";
import { ExperimentalFeatures } from "./ExperimentalFeatures";
import { ChevronDownIcon } from "./Icons";
import "./SettingsGeneralRows.css";
import "./GeneralPreferenceSelect.css";
import "./AgentSettings.css";

type Choice = { value: string | null; label: string; description?: string; group?: string; title?: string };

const OPTION_DESCRIPTIONS: Record<string, Record<string, string>> = {
  approval_policy: {
    "on-request": "请求提升权限时询问",
    never: "被阻止的操作会直接失败，而不会请求批准",
  },
  web_search: {
    disabled: "不允许网页搜索",
    cached: "使用 OpenAI 维护的搜索索引",
    indexed: "允许访问已索引的外部网页",
    live: "允许不受限制地访问当前网页",
  },
  model_verbosity: {
    low: "保持回复简洁",
    medium: "兼顾细节与简洁",
    high: "在回复中包含更多细节",
  },
  model_reasoning_summary: {
    auto: "让模型选择摘要详细程度",
    concise: "显示简要推理摘要",
    detailed: "显示更详细的推理摘要",
    none: "不显示推理摘要",
  },
};

const LEGACY_LABELS: Record<string, string> = {
  "on-failure": "失败时",
  untrusted: "不受信任",
};

// Official 26.1120.6357.0 checkmark-lg-light-16 (ClXH)
function OfficialCheckIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M12.7216 2.99666C12.8863 2.75824 13.2125 2.69837 13.4511 2.86287C13.6895 3.0274 13.75 3.35377 13.5858 3.59236L7.20011 12.8472C6.97922 13.1685 6.52057 13.2111 6.24405 12.9361L2.45987 9.18123C2.25451 8.97704 2.25305 8.64475 2.45694 8.43904C2.66115 8.23343 2.99433 8.23205 3.20011 8.43611L6.62296 11.8326L12.7216 2.99666Z"
        fill="currentColor"
      />
    </svg>
  );
}

// Official 26.1120.6357.0 lock-light-16 (JpYk)
function OfficialLockIcon() {
  return (
    <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8.00073 8.1416C8.6585 8.14204 9.19214 8.67612 9.19214 9.33398C9.19187 9.80303 8.91932 10.2071 8.52515 10.4014V11.333C8.52515 11.623 8.28971 11.8584 7.99976 11.8584C7.70992 11.8583 7.47437 11.6229 7.47437 11.333V10.4014C7.08023 10.2071 6.80862 9.80286 6.80835 9.33398C6.80835 8.67585 7.34259 8.1416 8.00073 8.1416Z"
        fill="currentColor"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M7.99976 1.47461C10.1304 1.47474 11.858 3.20234 11.8582 5.33301V5.53027C13.0007 5.77196 13.8582 6.78549 13.8582 8V12C13.8582 13.3944 12.7281 14.5252 11.3337 14.5254H4.66675C3.27223 14.5254 2.14136 13.3945 2.14136 12V8C2.14136 6.7857 2.99901 5.77218 4.14136 5.53027V5.33301C4.14153 3.20237 5.86912 1.47479 7.99976 1.47461ZM4.66675 6.52539C3.85213 6.52539 3.19214 7.18538 3.19214 8V12C3.19214 12.8146 3.85213 13.4746 4.66675 13.4746H11.3337C12.1482 13.4744 12.8083 12.8145 12.8083 12V8C12.8083 7.18549 12.1482 6.52557 11.3337 6.52539H4.66675ZM7.99976 2.52539C6.44901 2.52557 5.19231 3.78227 5.19214 5.33301V5.47461H10.8083V5.33301C10.8082 3.78224 9.55053 2.52552 7.99976 2.52539Z"
        fill="currentColor"
      />
    </svg>
  );
}

// Official 26.1120.6357.0 caution banner icon (ZYH5)
function OfficialCautionIcon() {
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

export function ConfigurationMenu({
  id,
  label,
  value,
  options,
  disabled,
  describedBy,
  emptyLabel = "模型默认",
  menuClassName = "",
  onSelect,
}: {
  id: string;
  label: string;
  value: unknown;
  options: Choice[];
  disabled: boolean;
  describedBy?: string;
  emptyLabel?: string;
  menuClassName?: string;
  onSelect: (value: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0, maxHeight: 320 });
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const initialFocus = useRef(0);
  const unavailable = disabled || options.length === 0;
  const selected = options.find(option => option.value === value);
  const text = selected?.label ?? (typeof value === "string" ? LEGACY_LABELS[value] ?? value : value == null ? emptyLabel : "自定义");

  const close = (restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) trigger.current?.focus();
  };

  const show = (index: number) => {
    if (unavailable) return;
    initialFocus.current = Math.max(0, Math.min(index, options.length - 1));
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    if (unavailable) {
      setOpen(false);
      return;
    }
    const items = menu.current?.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]");
    items?.[initialFocus.current]?.focus();
  }, [open, unavailable]);

  useLayoutEffect(() => {
    if (!open || unavailable) return;
    const updatePosition = () => {
      const rect = trigger.current?.getBoundingClientRect?.();
      if (!rect || typeof window === "undefined") return;
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        setOpen(false);
        return;
      }
      const width = menu.current?.offsetWidth || (menuClassName.includes("agent-configuration-menu-wide") ? 360 : 260);
      const height = Math.min(menu.current?.offsetHeight || 320, 320);
      const below = window.innerHeight - rect.bottom - 12;
      const above = rect.top - 12;
      const upward = below < height && above > below;
      const maxHeight = Math.max(32, Math.min(320, upward ? above : below));
      setPosition({
        left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
        top: upward ? Math.max(8, rect.top - Math.min(height, maxHeight) - 4) : rect.bottom + 4,
        maxHeight,
      });
    };
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!root.current?.contains?.(target) && !trigger.current?.contains?.(target) && !menu.current?.contains?.(target)) {
        setOpen(false);
      }
    };
    updatePosition();
    document.addEventListener("pointerdown", outside);
    if (typeof window !== "undefined") {
      window.addEventListener("resize", updatePosition);
      window.addEventListener("scroll", updatePosition, true);
    }
    return () => {
      document.removeEventListener("pointerdown", outside);
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", updatePosition);
        window.removeEventListener("scroll", updatePosition, true);
      }
    };
  }, [open, unavailable, menuClassName]);

  const handleBlur = (event: React.FocusEvent<HTMLElement>) => {
    const related = event.relatedTarget as Node | null;
    if (
      !event.currentTarget.contains(related) &&
      !trigger.current?.contains(related) &&
      !menu.current?.contains(related)
    ) {
      setOpen(false);
    }
  };

  const menuElement = open && !unavailable ? (
    <div
      id={`${id}-menu`}
      ref={menu}
      role="menu"
      aria-label={label}
      className={`general-preference-menu agent-configuration-options ${menuClassName}`.trim()}
      style={typeof document !== "undefined" && document.body ? position : undefined}
      onBlur={handleBlur}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close(true);
          return;
        }
        if (event.key === "Tab") {
          close(true);
          return;
        }
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const items = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]") ?? []);
        if (!items.length) return;
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === "Home"
          ? 0
          : event.key === "End"
            ? items.length - 1
            : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        items[next]?.focus();
      }}
    >
      {options.map((option, index) => {
        const groupChanged = Boolean(option.group && option.group !== options[index - 1]?.group);
        return (
          <React.Fragment key={option.value ?? "model-default"}>
            {groupChanged && index > 0 && <div className="agent-configuration-separator" role="separator" />}
            {groupChanged && <div className="agent-configuration-group" role="presentation">{option.group}</div>}
            <button
              type="button"
              role="menuitemradio"
              tabIndex={-1}
              title={option.title}
              aria-checked={option.value === value}
              onClick={() => {
                close(true);
                onSelect(option.value);
              }}
            >
              <span className="general-preference-option-copy">
                <span>{option.label}</span>
                {option.description && (
                  <span className="general-preference-option-description">{option.description}</span>
                )}
              </span>
              {option.value === value && <OfficialCheckIcon />}
            </button>
          </React.Fragment>
        );
      })}
    </div>
  ) : null;

  return (
    <div className="general-preference-select agent-configuration-menu" ref={root} onBlur={handleBlur}>
      <button
        type="button"
        id={id}
        ref={trigger}
        className="general-preference-trigger agent-configuration-trigger"
        aria-label={label}
        aria-describedby={describedBy}
        aria-haspopup="menu"
        aria-expanded={open && !unavailable}
        aria-controls={open && !unavailable ? `${id}-menu` : undefined}
        disabled={unavailable}
        onClick={() => {
          if (open) {
            close(true);
          } else {
            show(Math.max(0, options.findIndex(option => option.value === value)));
          }
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          if (!unavailable && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            show(event.key === "ArrowUp" ? options.length - 1 : 0);
          }
        }}
      >
        <span>{text}</span>
        <ChevronDownIcon size={12} aria-hidden="true" />
      </button>
      {menuElement && typeof document !== "undefined" && document.body
        ? createPortal(menuElement, document.body)
        : menuElement}
    </div>
  );
}

export function AgentSettings({
  cwd,
  accountIdentity,
  connected = false,
  onConfigUpdated,
}: {
  models?: ModelInfo[];
  cwd?: string;
  accountIdentity?: string;
  connected?: boolean;
  onConfigUpdated?: () => void | Promise<void>;
}) {
  const state = useAgentConfiguration({ cwd, accountIdentity });
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const alive = useRef(0);
  useEffect(() => {
    alive.current++;
    return () => {
      alive.current++;
    };
  }, [cwd, accountIdentity]);

  const change = async (key: AgentConfigurationFieldKey, value: unknown) => {
    const generation = alive.current;
    setRefreshError(null);
    if ((await state.change(key, value)) && generation === alive.current) {
      try {
        await onConfigUpdated?.();
      } catch {
        if (generation === alive.current) setRefreshError("设置已更新，但无法刷新应用。请重新加载。");
      }
    }
  };

  const scopeOptions: Choice[] = state.scopes.map(scope => ({
    value: scope.id,
    label: scope.label,
    group: scope.kind === "project" ? "项目配置" : "全局配置",
    title: scope.kind === "managed"
      ? "由管理员策略管理"
      : scope.filePath ?? (scope.kind === "user" ? "~/.codex/config.toml" : undefined),
  }));

  const managedNoFile = state.scope?.kind === "managed" && !state.scope?.filePath;

  return (
    <div className="settings-scroll-container agent-configuration" aria-busy={state.loading}>
      {state.errors._load && (
        <div role="alert" className="agent-configuration-banner agent-configuration-banner-error">
          <span>{state.errors._load}</span>
          <button
            type="button"
            className="agent-configuration-open"
            disabled={state.loading}
            onClick={() => void state.reload()}
          >
            重新加载
          </button>
        </div>
      )}
      {state.errors._open && (
        <div role="alert" className="agent-configuration-banner agent-configuration-banner-error">
          <span>{state.errors._open}</span>
        </div>
      )}
      {refreshError && (
        <div role="alert" className="agent-configuration-banner agent-configuration-banner-error">
          <span>{refreshError}</span>
        </div>
      )}

      <section className="settings-general-group" aria-labelledby="agent-config-section-heading">
        <h3 id="agent-config-section-heading">智能体配置</h3>
        <div className="settings-general-card">
          <div className="settings-general-row">
            <div className="settings-general-copy">
              <label htmlFor="agent-config-scope">配置范围</label>
            </div>
            <div className="settings-general-control agent-configuration-control-grow">
              <ConfigurationMenu
                id="agent-config-scope"
                label="配置范围"
                value={state.selectedScopeId}
                emptyLabel={state.loading ? "正在加载..." : "配置范围不可用。"}
                options={scopeOptions}
                disabled={state.loading || !state.scopes.length || state.pendingKey != null || Boolean(state.busy)}
                menuClassName="agent-configuration-menu-scope"
                onSelect={id => {
                  if (id) {
                    setRefreshError(null);
                    state.selectScope(id);
                  }
                }}
              />
            </div>
          </div>

          <div className="settings-general-row">
            <div className="settings-general-copy">
              <label htmlFor="agent-open-config">配置文件</label>
              <p id="agent-open-config-description">
                {managedNoFile ? "此配置没有可打开的文件" : "查看当前所选配置对应的 config.toml 文件"}
              </p>
            </div>
            <div className="settings-general-control">
              <button
                type="button"
                id="agent-open-config"
                className="agent-configuration-open"
                aria-describedby="agent-open-config-description"
                disabled={state.loading || !state.scope?.filePath}
                onClick={() => void state.openConfig()}
              >
                打开
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="settings-general-group" aria-labelledby="agent-defaults-section-heading">
        <h3 id="agent-defaults-section-heading">智能体默认设置</h3>
        {state.scope?.disabledReason && (
          <div role="alert" className="agent-configuration-banner agent-configuration-banner-warning">
            <span className="agent-configuration-banner-icon" aria-hidden="true">
              <OfficialCautionIcon />
            </span>
            <span>{state.scope.disabledReason}</span>
          </div>
        )}
        <div className="settings-general-card">
          {state.loading && !state.data && (
            <div className="settings-general-row" role="status">
              <div className="settings-general-copy">
                <p>正在加载...</p>
              </div>
            </div>
          )}
          {state.fields.filter(field => field.visible).map(field => {
            const id = `agent-${field.key}`;
            const disabled = state.loading || Boolean(state.busy) || field.disabled || state.pendingKey === field.key;
            const rowLockReason = field.lockedReason && field.lockedReason !== state.scope?.disabledReason
              ? field.lockedReason
              : null;
            const describedBy = `${id}-description${rowLockReason ? ` ${id}-lock` : ""}${state.errors[field.key] ? ` ${id}-error` : ""}`;
            return (
              <div className="settings-general-row" key={field.key} aria-busy={state.pendingKey === field.key}>
                <div className="settings-general-copy">
                  <label htmlFor={id}>{field.label}</label>
                  <p id={`${id}-description`}>{field.description}</p>
                  {rowLockReason && (
                    <div id={`${id}-lock`} className="agent-configuration-lock">
                      <OfficialLockIcon />
                      <span>{rowLockReason}</span>
                    </div>
                  )}
                  {state.errors[field.key] && (
                    <div role="alert" id={`${id}-error`} className="agent-configuration-error">
                      {state.errors[field.key]}
                    </div>
                  )}
                </div>
                <div className="settings-general-control">
                  {field.key === "sandbox_workspace_write.network_access" ? (
                    <button
                      type="button"
                      role="switch"
                      id={id}
                      aria-label={field.label}
                      aria-checked={field.value === true}
                      aria-describedby={describedBy}
                      className="agent-configuration-switch"
                      disabled={disabled}
                      onClick={() => void change(field.key, field.value !== true)}
                    >
                      <span />
                    </button>
                  ) : (
                    <ConfigurationMenu
                      id={id}
                      label={field.label}
                      value={field.value}
                      disabled={disabled}
                      describedBy={describedBy}
                      menuClassName="agent-configuration-menu-wide"
                      options={field.options.map(option => ({
                        ...option,
                        description: OPTION_DESCRIPTIONS[field.key]?.[option.value ?? ""],
                      }))}
                      onSelect={value => void change(field.key, value)}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <ExperimentalFeatures connected={connected} />
    </div>
  );
}
