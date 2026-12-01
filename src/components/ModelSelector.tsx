import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowLeftIcon, CheckIcon, ChevronRightIcon } from "./Icons";
import { findModel, getDefaultModel, getPickerModels, getSupportedEfforts, getModelServiceTiers, getModelEligibility, resolveServiceTier, resolveModelSelection, type ModelConfiguration, type ModelEligibilityContext, type ServiceTierAccess } from "../modelCapabilities";
import { ModelInfo } from "../types";
import "./ModelSelector.css";

function FastBoltIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M9.2 1.8 3.6 9h4.1l-.9 5.2L12.4 7H8.3l.9-5.2Z" />
    </svg>
  );
}

function ResetDefaultIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.2 8a4.8 4.8 0 1 0 1.4-3.4L2.8 6.4" />
      <path d="M2.8 3.2v3.2h3.2" />
    </svg>
  );
}

export const EFFORT_LABELS: Record<string, string> = {
  none: "无",
  minimal: "极低",
  light: "轻度",
  low: "轻度",
  medium: "中",
  high: "高",
  xhigh: "极高",
  max: "Max",
  ultra: "Ultra",
  persistent: "持续",
};

function formatModelName(model?: ModelInfo): string {
  const name = model?.displayName || model?.id || "默认";
  return name;
}

export interface ModelSelectorProps {
  models: ModelInfo[];
  modelsLoading?: boolean;
  modelsError?: string | null;
  onRefreshModels?: () => void;
  selectedModelId: string;
  defaultModelSelected: boolean;
  reasoningEffort: string;
  fastMode: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectModel: (modelId: string, useDefault: boolean) => void;
  onSelectReasoningEffort: (effort: string) => void;
  onToggleFastMode: () => void;
  serviceTier?: string | null;
  serviceTierAccess?: ServiceTierAccess | null;
  modelEligibilityContext?: ModelEligibilityContext;
  selectionPending?: boolean;
  selectionError?: string | null;
  selectionDisabledReason?: string | null;
  readOnlyReason?: string | null;
  displayLabel?: string | null;
  recentModelConfigurations?: ModelConfiguration[];
  recentOpen?: boolean;
  onSelectServiceTier?: (tier: string | null) => void;
  onSelectConfiguration?: (configuration: ModelConfiguration, useDefault?: boolean) => void;
  onResetToDefault?: () => void;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  models,
  modelsLoading = false,
  modelsError,
  onRefreshModels,
  selectedModelId,
  defaultModelSelected,
  reasoningEffort,
  fastMode,
  open,
  onOpenChange,
  onSelectModel,
  onSelectReasoningEffort,
  onToggleFastMode,
  serviceTier = null,
  serviceTierAccess,
  modelEligibilityContext,
  selectionPending = false,
  selectionError,
  selectionDisabledReason,
  readOnlyReason,
  displayLabel,
  recentModelConfigurations = [],
  recentOpen = false,
  onSelectServiceTier,
  onSelectConfiguration,
  onResetToDefault,
}) => {
  const [view, setView] = useState<"compact" | "models" | "recent">("compact");
  useEffect(() => { if (readOnlyReason && open) onOpenChange(false); }, [readOnlyReason, open, onOpenChange]);
  const [query, setQuery] = useState("");
  const [stagedEffort, setStagedEffort] = useState<{ modelKey: string; effort: string } | null>(null);
  const [sliderState, setSliderState] = useState<{ focused: boolean; dragging: boolean }>({ focused: false, dragging: false });
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const initialFocusRef = useRef<"first" | "last">("first");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const stagedEffortRef = useRef<string | null>(null);
  const pendingCommitRef = useRef<string | null>(null);
  const flushStagedEffortRef = useRef<() => void>(() => {});
  const defaultModel = getDefaultModel(models, modelEligibilityContext);
  const visibleModels = useMemo(() => getPickerModels(models, modelEligibilityContext), [models, modelEligibilityContext]);
  const activeModel = findModel(models, selectedModelId)
    || (!selectedModelId ? defaultModel : undefined)
    || (selectedModelId ? { id: selectedModelId, displayName: selectedModelId } : undefined);
  const activeModelKey = activeModel?.model || activeModel?.id || selectedModelId;
  const supportedEfforts = useMemo(() => getSupportedEfforts(activeModel, modelEligibilityContext), [activeModel, modelEligibilityContext]);
  const confirmedEffort = supportedEfforts.find((effort) => effort.reasoningEffort === reasoningEffort)
    || supportedEfforts.find((effort) => effort.reasoningEffort === activeModel?.defaultReasoningEffort)
    || supportedEfforts[0];
  const validStagedEffort = stagedEffort && typeof stagedEffort === "object" && stagedEffort.modelKey === activeModelKey
    ? stagedEffort.effort
    : null;
  stagedEffortRef.current = validStagedEffort;
  const activeEffort = (validStagedEffort
    ? supportedEfforts.find((effort) => effort.reasoningEffort === validStagedEffort)
    : undefined)
    || confirmedEffort;
  const activeEffortIndex = Math.max(0, supportedEfforts.indexOf(activeEffort));
  const unavailable = selectionPending || modelsLoading || !!readOnlyReason;
  const activeDisabledReason = selectionDisabledReason || getModelEligibility(activeModel, modelEligibilityContext).reason;
  const sliderInteractive = typeof sliderState === "object" && sliderState !== null && (sliderState.focused || sliderState.dragging);
  const sliderHardDisabled = modelsLoading || !!readOnlyReason || !!activeDisabledReason || supportedEfforts.length < 2;
  const sliderDisabled = sliderHardDisabled || (selectionPending && !sliderInteractive);
  const tierOptions = activeModel ? [{ id: null, name: "标准" }, ...getModelServiceTiers(activeModel)
    .filter(tier => tier.id !== "default").map(tier => ({ id: tier.id, name: tier.name || tier.id }))] : [];
  const fastTierOption = tierOptions.find(tier => tier.id !== null) ?? null;
  const fastTierResolved = fastTierOption
    ? resolveServiceTier(activeModel, fastTierOption.id, serviceTierAccess)
    : null;
  const isFastTierActive = Boolean(fastTierOption && (serviceTier || null) === fastTierOption.id);
  const showFastTriggerBolt = Boolean(isFastTierActive || fastMode);
  const defaultSupportedEfforts = useMemo(
    () => getSupportedEfforts(defaultModel, modelEligibilityContext),
    [defaultModel, modelEligibilityContext],
  );
  const defaultEffortValue =
    defaultModel?.defaultReasoningEffort ||
    defaultSupportedEfforts[0]?.reasoningEffort ||
    null;
  const isAtDefaultConfiguration = Boolean(
    defaultModel &&
      (defaultModelSelected ||
        activeModelKey === (defaultModel.model || defaultModel.id)) &&
      (!defaultEffortValue || confirmedEffort?.reasoningEffort === defaultEffortValue) &&
      !serviceTier &&
      !fastMode,
  );
  const handleResetToDefault = () => {
    if (unavailable || !defaultModel || isAtDefaultConfiguration) return;
    stagedEffortRef.current = null;
    pendingCommitRef.current = null;
    setStagedEffort(null);
    if (onResetToDefault) {
      onResetToDefault();
      return;
    }
    const defaultConfig: ModelConfiguration = {
      model: defaultModel.model || defaultModel.id,
      reasoningEffort: defaultEffortValue,
      serviceTier: null,
    };
    if (onSelectConfiguration) {
      onSelectConfiguration(defaultConfig, true);
    } else {
      onSelectModel(defaultModel.id, true);
      if (defaultEffortValue) onSelectReasoningEffort(defaultEffortValue);
      if (onSelectServiceTier) onSelectServiceTier(null);
      else if (fastMode) onToggleFastMode();
    }
  };
  const showingRecent = recentOpen || view === "recent";
  const currentConfiguration: ModelConfiguration = {
    model: activeModelKey,
    reasoningEffort: confirmedEffort?.reasoningEffort || null,
    serviceTier,
  };
  const commitOrQueueEffort = (effortValue: string) => {
    if (modelsLoading || !!readOnlyReason || !!activeDisabledReason) return;
    if (effortValue === confirmedEffort?.reasoningEffort) {
      pendingCommitRef.current = null;
      setStagedEffort(null);
      return;
    }
    if (selectionPending) {
      pendingCommitRef.current = effortValue;
      return;
    }
    pendingCommitRef.current = null;
    if (onSelectConfiguration) onSelectConfiguration({ ...currentConfiguration, reasoningEffort: effortValue });
    else onSelectReasoningEffort(effortValue);
  };
  const flushStagedEffort = () => {
    const staged = stagedEffortRef.current;
    draggingRef.current = false;
    if (!staged) return;
    stagedEffortRef.current = null;
    setStagedEffort(null);
    commitOrQueueEffort(staged);
  };
  flushStagedEffortRef.current = flushStagedEffort;

  useEffect(() => {
    if (selectionPending || draggingRef.current) return;
    if (pendingCommitRef.current) {
      const queued = pendingCommitRef.current;
      pendingCommitRef.current = null;
      commitOrQueueEffort(queued);
      return;
    }
    if (validStagedEffort) {
      setStagedEffort(null);
    }
  }, [selectionPending, reasoningEffort, activeModelKey, selectionError]);
  const resolveChoice = (model: ModelInfo) => {
    const requested = { model: model.model || model.id, reasoningEffort, serviceTier };
    const resolved = resolveModelSelection(models, requested, modelEligibilityContext, serviceTierAccess);
    return resolved.available ? resolved
      : resolveModelSelection(models, { ...requested, serviceTier: null }, modelEligibilityContext, serviceTierAccess);
  };
  const recentCandidates = useMemo(() => {
    const candidates = [...recentModelConfigurations, currentConfiguration, ...visibleModels.map(model => ({
      model: model.model || model.id,
      reasoningEffort: model.defaultReasoningEffort || getSupportedEfforts(model, modelEligibilityContext)[0]?.reasoningEffort || null,
      serviceTier: null,
    }))];
    const seen = new Set<string>();
    return candidates.flatMap(configuration => {
      const resolved = resolveModelSelection(models, configuration, modelEligibilityContext, serviceTierAccess);
      if (!resolved.available || !resolved.configuration ||
          resolved.configuration.reasoningEffort !== configuration.reasoningEffort) return [];
      const key = JSON.stringify(resolved.configuration);
      if (seen.has(key)) return [];
      seen.add(key);
      return [resolved.configuration];
    }).slice(0, 3);
  }, [models, recentModelConfigurations, selectedModelId, reasoningEffort, serviceTier, serviceTierAccess, modelEligibilityContext]);
  const search = query.trim().toLowerCase();
  const matchingRecent = recentCandidates.filter(configuration => {
    const model = findModel(models, configuration.model);
    return !search || `${formatModelName(model)} ${configuration.model} ${configuration.reasoningEffort || ""}`.toLowerCase().includes(search);
  });
  const matchingModels = search ? visibleModels.filter(model =>
    `${formatModelName(model)} ${model.model || model.id}`.toLowerCase().includes(search)) : [];
  const selectConfiguration = (configuration: ModelConfiguration, useDefault = false) => {
    if (unavailable) return;
    if (onSelectConfiguration) onSelectConfiguration(configuration, useDefault);
    else {
      const model = findModel(models, configuration.model);
      if (!model) return;
      onSelectModel(model.id, useDefault);
      if (configuration.reasoningEffort) onSelectReasoningEffort(configuration.reasoningEffort);
      onSelectServiceTier?.(configuration.serviceTier);
    }
    closeMenu();
  };
  const progress = supportedEfforts.length > 1
    ? `${(activeEffortIndex / (supportedEfforts.length - 1)) * 100}%`
    : "0%";

  useEffect(() => {
    if (!open) {
      setView("compact");
      setQuery("");
      draggingRef.current = false;
      setSliderState({ focused: false, dragging: false });
      return;
    }
    const frame = requestAnimationFrame(() => {
      const controls = menuRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)");
      const index = initialFocusRef.current === "last" ? (controls?.length || 1) - 1 : 0;
      (controls?.[index] ?? menuRef.current)?.focus({ preventScroll: true });
      initialFocusRef.current = "first";
    });
    const dismiss = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        flushStagedEffortRef.current();
        onOpenChange(false);
      }
    };
    document.addEventListener("pointerdown", dismiss);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [open, recentOpen]);

  useEffect(() => {
    if (!open) return;
    const updateBounds = () => {
      const menu = menuRef.current;
      const trigger = triggerRef.current;
      if (!menu?.style || !menu.getBoundingClientRect || !trigger?.getBoundingClientRect) return;
      const vw = typeof window !== "undefined" ? window.innerWidth || 0 : 0;
      const vh = typeof window !== "undefined" ? window.innerHeight || 0 : 0;
      if (!vw || !vh) return;
      const triggerRect = trigger.getBoundingClientRect();
      menu.style.maxHeight = `${Math.max(0, triggerRect.top - 16)}px`;
      menu.style.right = "";
      const rect = menu.getBoundingClientRect();
      const shift = Math.max(8 - rect.left, Math.min(0, vw - 8 - rect.right));
      if (shift) menu.style.right = `${-shift}px`;
    };
    updateBounds();
    window.addEventListener?.("resize", updateBounds);
    return () => window.removeEventListener?.("resize", updateBounds);
  }, [open, recentOpen, view]);

  const closeMenu = () => {
    flushStagedEffort();
    onOpenChange(false);
    requestAnimationFrame(() => {
      if (document.hasFocus()) triggerRef.current?.focus({ preventScroll: true });
    });
  };

  const handleMenuKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (!open) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        event.stopPropagation();
        initialFocusRef.current = event.key === "ArrowUp" ? "last" : "first";
        onOpenChange(true);
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (typeof view !== "undefined" && view === "models" && (typeof recentOpen === "undefined" || !recentOpen)) {
        setView("compact");
        requestAnimationFrame(() => {
          const compactBtn = menuRef.current?.querySelector<HTMLButtonElement>(".model-compact-current");
          (compactBtn ?? menuRef.current)?.focus({ preventScroll: true });
        });
        return;
      }
      closeMenu();
      return;
    }
    if (event.key === "Tab" && menuRef.current?.contains(event.target as Node)) {
      event.preventDefault();
      event.stopPropagation();
      const target = event.target as HTMLElement;
      const items = Array.from(menuRef.current.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)"));
      if (!items.length) return;
      const current = items.indexOf(document.activeElement as HTMLElement);
      if (current < 0 && !target.closest('[role^="menuitem"]')) return;
      const next = current < 0 ? event.shiftKey ? items.length - 1 : 0
        : (current + (event.shiftKey ? -1 : 1) + items.length) % items.length;
      items[next].focus({ preventScroll: true });
      return;
    }
    if ((event.target as HTMLElement).matches('input[type="range"], input[type="search"]') &&
        ["Home", "End"].includes(event.key)) return;
    if ((event.target as HTMLElement).matches('input[type="range"]') &&
        !["ArrowDown", "ArrowUp"].includes(event.key)) return;
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const buttons = Array.from(menuRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)") || []);
    if (!buttons.length) return;
    event.preventDefault();
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "Home"
      ? 0
      : event.key === "End"
        ? buttons.length - 1
        : event.key === "ArrowDown"
          ? (current + 1 + buttons.length) % buttons.length
          : current < 0 ? buttons.length - 1 : (current - 1 + buttons.length) % buttons.length;
    buttons[next].focus();
  };

  return (
    <div ref={containerRef} className="composer-dropdown-anchor model-selector" onKeyDown={handleMenuKeys}>
      <button
        ref={triggerRef}
        type="button"
        className={`composer-inline-pill model-effort-pill ${open ? "active" : ""}`}
        data-composer-navigation-target="reasoning"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-busy={selectionPending}
        disabled={!!readOnlyReason}
        onClick={() => (open ? closeMenu() : onOpenChange(true))}
        title={readOnlyReason || activeDisabledReason || "选择模型、推理强度与生成速度"}
        data-tooltip={readOnlyReason || activeDisabledReason || "选择推理强度"}
        data-tooltip-shortcut={!readOnlyReason && !activeDisabledReason ? "Ctrl+Shift+M" : undefined}
      >
        {displayLabel ? (
          <span className="model-selector-name">{displayLabel}</span>
        ) : open && view === "compact" && !recentOpen ? (
          <span className="model-selector-open-label">选择推理强度</span>
        ) : (
          <>
            {showFastTriggerBolt && (
              <FastBoltIcon size={13} className="model-selector-fast-icon" />
            )}
            <span className="model-selector-name">{formatModelName(activeModel)}</span>
            {activeEffort && (
              <span className="model-selector-effort">
                {EFFORT_LABELS[activeEffort.reasoningEffort] || activeEffort.reasoningEffort}
              </span>
            )}
          </>
        )}
      </button>
      {!open && selectionError && <span role="alert" className="model-selector-error-popover">{selectionError}</span>}
      {!open && selectionPending && <span className="sr-only" role="status">正在更新模型配置…</span>}

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          className={`composer-popover-menu bottom-right model-selector-popover ${view === "models" ? "model-list-view" : showingRecent ? "model-recent-view" : "model-compact-view"}`}
          role="menu"
          tabIndex={-1}
          aria-label={showingRecent ? "最近模型" : view === "models" ? "选择模型" : "模型与推理强度"}
          aria-busy={selectionPending}
          data-model-picker-view={showingRecent ? "recent" : view}
        >
          {selectionPending && <div className="model-selector-status" role="status">正在更新模型配置…</div>}
          {selectionError && <div className="model-selector-alert" role="alert">{selectionError}</div>}
          {activeDisabledReason && <div className="model-selector-status" role="status">{activeDisabledReason}</div>}
          {modelsLoading && <div className="model-selector-status" role="status">正在加载模型…</div>}
          {modelsError && <div className="model-selector-alert" role="alert">
            <span>{modelsError}</span>
            <button type="button" className="model-selector-retry-btn" disabled={modelsLoading} onClick={onRefreshModels}>重新读取</button>
          </div>}
          {!modelsLoading && !modelsError && visibleModels.length === 0 && <div className="model-selector-status" role="status">暂无可用模型</div>}
          {showingRecent ? (
            <>
              {!recentOpen && (
                <div className="model-list-header">
                  <button
                    type="button"
                    role="menuitem"
                    className="model-list-back"
                    aria-label="返回"
                    onClick={() => setView("compact")}
                  >
                    <ArrowLeftIcon size={13} />
                    <span>返回</span>
                  </button>
                  <div className="model-list-heading">最近配置</div>
                </div>
              )}
              <input type="search" className="model-search" aria-label="搜索模型" placeholder="搜索模型" value={query}
                onChange={event => setQuery(event.target.value)} />
              <div className="model-list-heading">最近模型</div>
              {matchingRecent.map(configuration => {
                const model = findModel(models, configuration.model);
                return <button key={JSON.stringify(configuration)} type="button" role="menuitem"
                  disabled={unavailable} className="popover-menu-item model-choice" onClick={() => selectConfiguration(configuration)}>
                  <span className="popover-item-title">{formatModelName(model)}</span>
                  <span className="popover-item-desc">{EFFORT_LABELS[configuration.reasoningEffort || ""] || configuration.reasoningEffort}{configuration.serviceTier ? ` · ${getModelServiceTiers(model).find(tier => tier.id === configuration.serviceTier)?.name || configuration.serviceTier}` : ""}</span>
                </button>;
              })}
              {search && <div className="model-list-heading">匹配的模型</div>}
              {matchingModels.map(model => {
                const resolved = resolveChoice(model);
                return <button key={model.id} type="button" role="menuitem" disabled={unavailable || !resolved.available}
                  title={resolved.reason} className="popover-menu-item model-choice"
                  onClick={() => resolved.configuration && selectConfiguration(resolved.configuration)}>{formatModelName(model)}</button>;
              })}
              {!matchingRecent.length && !matchingModels.length && <div role="status">没有匹配的模型</div>}
            </>
          ) : view === "compact" ? (
            <>
              <div className="model-compact-topbar">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={isFastTierActive}
                  aria-label={fastTierOption ? `切换极速模式 (${fastTierOption.name})` : "当前模型不支持极速模式"}
                  title={fastTierResolved?.reason || (isFastTierActive ? "关闭极速模式" : "开启极速模式")}
                  data-tooltip={fastTierOption ? (isFastTierActive ? "关闭极速模式" : "开启极速模式") : "当前模型不支持极速"}
                  disabled={unavailable || !!activeDisabledReason || !fastTierOption || !fastTierResolved?.available}
                  className={`model-fast-toggle ${isFastTierActive ? "active" : ""}`}
                  onClick={() => {
                    if (!fastTierOption || !fastTierResolved?.available) return;
                    const nextTier = isFastTierActive ? null : fastTierResolved.serviceTier;
                    if (onSelectConfiguration) onSelectConfiguration({ ...currentConfiguration, serviceTier: nextTier });
                    else if (onSelectServiceTier) onSelectServiceTier(nextTier);
                    else onToggleFastMode();
                  }}
                >
                  <FastBoltIcon size={14} />
                  {fastTierOption && <span className="sr-only">{fastTierOption.name}</span>}
                </button>

                <div className="model-compact-center">
                  {activeEffort && (
                    <span className="model-compact-effort-badge">
                      {EFFORT_LABELS[activeEffort.reasoningEffort] || activeEffort.reasoningEffort}
                    </span>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    aria-label="选择模型"
                    className="model-compact-current"
                    onClick={() => {
                      setView("models");
                      requestAnimationFrame(() => {
                        const first = menuRef.current?.querySelector<HTMLButtonElement>(".model-choice:not(:disabled)");
                        (first ?? menuRef.current)?.focus({ preventScroll: true });
                      });
                    }}
                  >
                    <span>{formatModelName(activeModel)}</span>
                    <ChevronRightIcon size={12} />
                  </button>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  aria-label="重置为默认"
                  title={isAtDefaultConfiguration ? "已为默认配置" : "重置为默认"}
                  data-tooltip="重置为默认"
                  className="model-recent-toggle model-reset-default-btn"
                  disabled={unavailable || !defaultModel || isAtDefaultConfiguration}
                  onClick={handleResetToDefault}
                >
                  <ResetDefaultIcon size={14} />
                </button>
              </div>

              <div className="model-compact-controls">
                <label className="model-effort-slider-label">
                  <span className="sr-only">强度</span>
                  {supportedEfforts.length > 1 && (
                    <span className="model-effort-dots" aria-hidden="true">
                      {supportedEfforts.map((effort, idx) => (
                        <span
                          key={effort.reasoningEffort}
                          className={`model-effort-dot ${idx === activeEffortIndex ? "active" : ""}`}
                        />
                      ))}
                    </span>
                  )}
                  <input
                    type="range"
                    aria-label="强度"
                    min={0}
                    max={Math.max(0, supportedEfforts.length - 1)}
                    step={1}
                    value={activeEffortIndex}
                    disabled={sliderDisabled}
                    aria-valuetext={activeEffort
                      ? `${EFFORT_LABELS[activeEffort.reasoningEffort] || activeEffort.reasoningEffort}，第 ${activeEffortIndex + 1} 项，共 ${supportedEfforts.length} 项。${activeEffort.description || ""}`
                      : "当前模型没有可用推理档位"}
                    style={{ "--slider-progress": progress } as React.CSSProperties}
                    onFocus={() => setSliderState((prev) => ({ focused: true, dragging: typeof prev === "object" && prev ? prev.dragging : false }))}
                    onBlur={() => {
                      setSliderState({ focused: false, dragging: false });
                      flushStagedEffort();
                    }}
                    onPointerDown={() => {
                      draggingRef.current = true;
                      setSliderState((prev) => ({ focused: typeof prev === "object" && prev ? prev.focused : false, dragging: true }));
                    }}
                    onPointerCancel={() => {
                      draggingRef.current = false;
                      pendingCommitRef.current = null;
                      setStagedEffort(null);
                      setSliderState((prev) => ({ focused: typeof prev === "object" && prev ? prev.focused : false, dragging: false }));
                    }}
                    onPointerUp={() => {
                      if (!draggingRef.current) return;
                      setSliderState((prev) => ({ focused: typeof prev === "object" && prev ? prev.focused : false, dragging: false }));
                      flushStagedEffort();
                    }}
                    onChange={(event) => {
                      const effort = supportedEfforts[Number(event.target.value)];
                      if (!effort) return;
                      setStagedEffort({ modelKey: activeModelKey, effort: effort.reasoningEffort });
                      if (!draggingRef.current) {
                        commitOrQueueEffort(effort.reasoningEffort);
                      }
                    }}
                  />
                </label>
              </div>
            </>
          ) : (
            <>
              <div className="model-list-header">
                <button
                  type="button"
                  role="menuitem"
                  className="model-list-back"
                  aria-label="返回"
                  onClick={() => {
                    setView("compact");
                    requestAnimationFrame(() => {
                      const compactBtn = menuRef.current?.querySelector<HTMLButtonElement>(".model-compact-current");
                      (compactBtn ?? menuRef.current)?.focus({ preventScroll: true });
                    });
                  }}
                >
                  <ArrowLeftIcon size={13} />
                  <span>返回</span>
                </button>
                <div className="model-list-heading">选择模型</div>
              </div>
              {defaultModel && (
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={defaultModelSelected}
                  disabled={unavailable}
                  className={`popover-menu-item model-choice model-default-choice ${defaultModelSelected ? "selected" : ""}`}
                  onClick={() => {
                    if (onSelectConfiguration) {
                      const resolved = resolveChoice(defaultModel);
                      if (resolved.configuration) selectConfiguration(resolved.configuration, true);
                    } else { onSelectModel(defaultModel.id, true); closeMenu(); }
                  }}
                >
                  <div className="popover-item-body">
                    <span className="popover-item-title">默认</span>
                    <span className="popover-item-desc">推荐模型集</span>
                  </div>
                  {defaultModelSelected && <CheckIcon size={13} />}
                </button>
              )}
              <div className="model-choice-list">
                {visibleModels.map((model) => {
                  const selected = !defaultModelSelected && (model.id === selectedModelId || model.model === selectedModelId);
                  const resolved = resolveChoice(model);
                  return (
                    <button
                      key={model.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      disabled={unavailable || !resolved.available}
                      title={resolved.reason}
                      className={`popover-menu-item model-choice ${selected ? "selected" : ""}`}
                      onClick={() => {
                        if (onSelectConfiguration && resolved.configuration) selectConfiguration(resolved.configuration);
                        else { onSelectModel(model.id, false); closeMenu(); }
                      }}
                    >
                      <span className="popover-item-title">{formatModelName(model)}</span>
                      {selected && <CheckIcon size={13} />}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
