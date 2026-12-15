import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { parseAppearanceFontSize, type AppearanceState } from "../appearancePreferences";
import { copyTextToClipboard } from "../clipboard";
import { loadThemePreset, parseTheme, resetAdvancedTheme, serializeTheme, themePresets, themeVariables,
  type ChromeTheme, type ThemeVariant } from "../appearanceTheme";
import { AppearanceThemePresetPicker } from "./AppearanceThemePresetPicker";
import { AppearanceFontPicker } from "./AppearanceFontPicker";
import { AppearanceColorPicker } from "./AppearanceColorPicker";
import { AppearanceModePreview } from "./AppearanceModePreview";
import { AppearanceThemeActionIcon } from "./AppearanceThemeActionIcon";
import "./AppearanceSettings.css";

function FontSizeField({ setting, state, label }: {
  setting: "sansFontSize" | "codeFontSize"; state: AppearanceState; label: string;
}) {
  const saved = state.preferences[setting];
  const [draft, setDraft] = useState(String(saved));
  const committing = useRef(false);
  useEffect(() => { setDraft(String(saved)); }, [saved]);
  const commit = async () => {
    if (committing.current || state.busy) return;
    const value = parseAppearanceFontSize(setting, draft);
    if (value === null) { setDraft(String(saved)); return; }
    if (value === saved) { setDraft(String(saved)); return; }
    committing.current = true;
    const result = await state.save(setting, value);
    setDraft(String(result === "failed" ? saved : value));
    committing.current = false;
  };
  return <div className="appearance-setting-row appearance-font-size">
    <div><label htmlFor={setting}>{label}</label>
      <p className="card-subtitle-desc">{setting === "codeFontSize" ? "调整聊天和差异视图中代码使用的基础字号" : "调整 ChatGPT 的基础字号"}</p></div>
    <div className="appearance-size-control"><input id={setting} type="number" step={1} min={setting === "sansFontSize" ? 11 : 8}
      max={setting === "sansFontSize" ? 16 : 24} value={draft} disabled={state.busy}
      onChange={event => setDraft(event.target.value)} onBlur={() => void commit()}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (event.key === "Enter") { event.preventDefault(); void commit(); }
      }} /><span>px</span></div>
  </div>;
}

function ThemeTextField({ label, value, disabled, colorPending = false, onPreview, onSave }: {
  label: string; value: string; disabled: boolean; colorPending?: boolean;
  onPreview?: (value: string | null) => void;
  onSave: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const composing = useRef(false);
  useEffect(() => { setDraft(value); }, [value]);
  const editColor = (text: string) => {
    const hex = text.toUpperCase().replace(/[^0-9A-F]/g, "").slice(0, 6);
    setDraft(`#${hex}`);
    if (!disabled && hex.length === 6 && (colorPending || `#${hex}`.toLowerCase() !== value.toLowerCase())) onSave(`#${hex.toLowerCase()}`);
  };
  return <div className="appearance-value-control appearance-color-control">
    {<AppearanceColorPicker label={`${label}选择器`} value={value} disabled={disabled} pending={colorPending} closeOnDisabled onPreviewChange={onPreview} onChange={onSave} />}
    <input type="text" aria-label={label} value={!composing.current ? draft.toUpperCase() : draft}
      placeholder="#RRGGBB" disabled={disabled}
      spellCheck={false}
      onCompositionStart={() => { composing.current = true; }} onCompositionEnd={event => {
        composing.current = false; editColor(event.currentTarget.value);
      }}
      onChange={event => {
        if (!composing.current) editColor(event.target.value);
        else { setDraft(event.target.value); }
      }} onBlur={() => setDraft(value)}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (event.key === "Enter") event.preventDefault();
        if (event.key === "Escape") { event.stopPropagation(); setDraft(value); }
      }} />
  </div>;
}

function ThemeImportDialog({ variant, busy, exampleValue, isValid, onClose, onImport }: {
  variant: ThemeVariant; busy: boolean; exampleValue: string; isValid: (text: string) => boolean;
  onClose: () => void; onImport: (text: string) => Promise<boolean>;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const composing = useRef(false);
  const [saving, setSaving] = useState(false);
  const locked = busy || saving;
  const restoreFocus = useRef<HTMLElement | null>(null);
  const name = variant === "light" ? "浅色" : "深色";
  useEffect(() => {
    restoreFocus.current = document.activeElement as HTMLElement | null;
    field.current?.focus();
    return () => { restoreFocus.current?.focus(); };
  }, []);
  return createPortal(<div className="appearance-dialog-backdrop" onMouseDown={event => {
    if (event.target === event.currentTarget && !locked) onClose();
  }}><div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="appearance-import-title"
    className="appearance-import-dialog" tabIndex={-1} onKeyDown={event => {
      if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || composing.current) {
        if (event.key === "Enter") event.preventDefault();
        return;
      }
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); if (!locked) onClose(); }
      if (event.key !== "Tab") return;
      const controls = [...(dialog.current?.querySelectorAll<HTMLElement>('input:not(:disabled), button:not(:disabled)') ?? [])];
      const first = controls[0], last = controls[controls.length - 1];
      if (!first) { event.preventDefault(); dialog.current?.focus(); }
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}>
    <form onSubmit={async event => {
      event.preventDefault();
      if (locked || submitting.current || composing.current || !isValid(value)) return;
      submitting.current = true; setSaving(true); setError(false); dialog.current?.focus({ preventScroll: true });
      try { if (!await onImport(value)) setError(true); }
      catch { setError(true); }
      finally { submitting.current = false; setSaving(false); }
    }}>
    <div className="appearance-import-heading"><h3 id="appearance-import-title">导入主题</h3>
      {!locked && <button type="button" aria-label="关闭" className="appearance-import-close" onClick={onClose}>×</button>}</div>
    <input ref={field} type="text" spellCheck={false} aria-label={`${name} 主题分享字符串`} value={value} disabled={locked}
      onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
      placeholder={exampleValue} onChange={event => { setValue(event.target.value); setError(false); }} />
    {error && <p role="alert">无法导入 {name} 主题</p>}
    <div className="appearance-dialog-actions"><button type="button" disabled={locked} onClick={onClose}>取消</button>
      <button type="submit" disabled={locked || !isValid(value)} aria-busy={saving || undefined}>导入主题</button></div>
    </form>
  </div></div>, document.body);
}

function ThemeContrast({ value, disabled, label, onSave }: {
  value: number; disabled: boolean; label: string; onSave: (value: number) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  const persist = (event: React.SyntheticEvent<HTMLInputElement>) => {
    const next = Number(event.currentTarget.value); if (!disabled && next !== value) onSave(next);
  };
  return <><input type="range" min={0} max={100} step={1} aria-label={label} value={draft} disabled={disabled}
    onChange={event => setDraft(Number(event.target.value))} onPointerUp={persist} onKeyUp={persist} onBlur={persist} /><output>{draft}</output></>;
}

function ThemeCard({ state, variant, advanced = false, showTitle, editRevision, onNotify }: {
  state: AppearanceState; variant: ThemeVariant; advanced?: boolean; showTitle: boolean; editRevision: { current: number };
  onNotify?: (message: string, type: "success") => void;
}) {
  const theme = variant === "light" ? state.preferences.appearanceLightChromeTheme : state.preferences.appearanceDarkChromeTheme;
  const latestTheme = useRef(theme);
  latestTheme.current = theme;
  const codeThemeId = variant === "light" ? state.preferences.appearanceLightCodeThemeId : state.preferences.appearanceDarkCodeThemeId;
  const [notice, setNotice] = useState("");
  const reportSuccess = (message: string) => {
    if (onNotify) onNotify(message, "success");
    else setNotice(message);
  };
  const [failure, setFailure] = useState("");
  const [importing, setImporting] = useState(false);
  const [loadingPreset, setLoadingPreset] = useState(false);
  const [colorDraft, setColorDraft] = useState<ChromeTheme | null>(null);
  const [colorPreview, setColorPreview] = useState<ChromeTheme | null>(null);
  const colorSaving = colorDraft !== null;
  const colorWrites = useRef(0), desiredColorTheme = useRef<ChromeTheme | null>(null);
  const presetRequest = useRef(0);
  const pending = useRef(false);
  const alive = useRef(true);
  const appliedLiveTheme = useRef(false);
  const name = variant === "light" ? "浅色" : "深色";
  const presets = themePresets(variant);
  const liveTheme = colorPreview ?? colorDraft;
  useEffect(() => { alive.current = true; return () => { alive.current = false; editRevision.current++; }; }, [editRevision]);
  useEffect(() => {
    if (typeof document === "undefined" || !document.documentElement?.style) return;
    const root = document.documentElement;
    if (liveTheme && variant === state.variant) {
      appliedLiveTheme.current = true;
      for (const [key, value] of Object.entries(themeVariables(liveTheme, variant))) {
        root.style.setProperty(key, value);
      }
      return;
    }
    if (appliedLiveTheme.current) {
      appliedLiveTheme.current = false;
      for (const [key, value] of Object.entries(themeVariables(latestTheme.current, variant))) {
        root.style.setProperty(key, value);
      }
    }
  }, [liveTheme, variant, state.variant]);
  useEffect(() => () => {
    if (!appliedLiveTheme.current || typeof document === "undefined" || !document.documentElement?.style) return;
    appliedLiveTheme.current = false;
    for (const [key, value] of Object.entries(themeVariables(latestTheme.current, variant))) {
      document.documentElement.style.setProperty(key, value);
    }
  }, [variant]);
  const persistTheme = async (next: ChromeTheme, nextId = codeThemeId) => {
    if (pending.current || colorWrites.current || state.busy) return false;
    editRevision.current++;
    pending.current = true;
    setFailure(""); setNotice("");
    try {
      const result = await state.saveTheme(variant, next, nextId);
      return result === "saved";
    } catch {
      if (alive.current) setFailure("无法应用主题");
      return false;
    } finally { pending.current = false; }
  };
  const patch = (value: Partial<ChromeTheme>) => { void persistTheme({ ...theme, ...value }); };
  const previewColor = (key: "accent" | "surface" | "ink", value: string | null) => {
    if (value === null) { setColorPreview(null); return; }
    if (pending.current || (state.busy && !colorWrites.current)) return;
    setColorPreview(current => ({
      ...(current ?? desiredColorTheme.current ?? latestTheme.current),
      [key]: value,
      ...(key === "accent" ? { accentSource: "custom" as const } : {}),
    }));
  };
  const patchColor = (key: "accent" | "surface" | "ink", value: string) => {
    if (pending.current || (state.busy && !colorWrites.current)) return;
    const next = { ...(desiredColorTheme.current ?? latestTheme.current), [key]: value,
      ...(key === "accent" ? { accentSource: "custom" as const } : {}) };
    desiredColorTheme.current = next; colorWrites.current++; editRevision.current++;
    setColorPreview(null); setColorDraft(next);
    setNotice(""); setFailure("");
    void state.saveTheme(variant, next, codeThemeId).catch(() => {
      if (alive.current) setFailure("无法应用主题");
    }).finally(() => {
      if (--colorWrites.current === 0) { desiredColorTheme.current = null; if (alive.current) setColorDraft(null); }
    });
  };
  const fontDescriptions: Record<"ui-family" | "ui-style" | "content" | "code", string> = {
    "ui-family": "设置菜单和控件的字体",
    "ui-style": "调整界面文字的粗细和样式",
    content: "设置聊天消息和页面的字体",
    code: "设置代码字体",
  };
  const fontControl = (key: "ui" | "content" | "code", label: string, controls: "family" | "style" | "both" = "both") => {
    const descKey = key === "ui" ? (controls === "style" ? "ui-style" : "ui-family") : key;
    return <div className="appearance-setting-row" key={key}><span>{label}</span>
      <p className="appearance-row-desc">{fontDescriptions[descKey]}</p>
      <AppearanceFontPicker id={`appearance-${variant}-${key}-font`} label={`${name} ${label}`}
        styleLabel={`${name} ${key === "ui" ? "界面字体样式" : `${label}样式`}`} controls={controls}
        value={theme.fonts[key] ?? null} face={theme.fonts[`${key}Face`]} disabled={state.busy} content={key === "content"} monospace={key === "code"}
        onChange={(value, face) => {
          const fonts = { ...theme.fonts, [key]: value };
          if (face) fonts[`${key}Face`] = face; else delete fonts[`${key}Face`];
          patch({ fonts });
        }} /></div>;
  };
  return <section className="appearance-theme-card" aria-label={`${name}${advanced ? "高级" : ""}主题`}>
    {(showTitle || !advanced) && <div className="appearance-theme-heading appearance-theme-card-heading"><h4>{showTitle ? `${name}主题` : "主题"}</h4>
      {!advanced && <p className="appearance-row-desc">先选择一个预设，再调整其颜色和字体</p>}
      {!advanced && <div className="appearance-theme-actions">
        <button type="button" className="appearance-icon-button" aria-label={`导入${name}主题`} title={`导入${name}主题`} disabled={state.busy} onClick={() => setImporting(true)}>
          <AppearanceThemeActionIcon action="import" /></button>
        <button type="button" className="appearance-icon-button" aria-label={`复制${name}主题`} title={`复制${name}主题`} disabled={state.busy} onClick={async () => {
          const copied = await copyTextToClipboard(serializeTheme({ variant, theme, codeThemeId }));
          if (!alive.current) return;
          setNotice(""); setFailure(copied ? "" : "复制主题失败");
          if (copied) reportSuccess(`已复制${name}主题`);
        }}><AppearanceThemeActionIcon action="copy" /></button>
          <AppearanceThemePresetPicker id={`appearance-${variant}-preset`} label={`${name} 代码主题`} value={codeThemeId}
          theme={theme} variant={variant} loading={loadingPreset} disabled={state.busy} presets={presets}
          onChange={async id => {
            const revision = ++editRevision.current, request = ++presetRequest.current;
            setLoadingPreset(true); setFailure(""); setNotice("");
            try {
              const next = await loadThemePreset(id, variant);
              if (alive.current && revision === editRevision.current) await persistTheme({
                ...latestTheme.current, accent: next.accent, ink: next.ink, surface: next.surface,
                semanticColors: next.semanticColors, accentSource: "custom",
              }, id);
            } catch { if (alive.current && revision === editRevision.current) setFailure("无法应用主题"); }
            finally { if (alive.current && request === presetRequest.current) setLoadingPreset(false); }
          }} />
      </div>}
    </div>}
    {!advanced && <>
      {!presets.some(preset => preset.id === codeThemeId) && <p role="status">当前代码主题暂不可用，已保留原选择。请选择其他主题以应用配色。</p>}
      {([
        ["accent", "强调色", "设置高亮显示和选中控件的颜色"],
        ["surface", "背景", "设置应用内容的背景颜色"],
        ["ink", "前景", "选择主要文本颜色"],
      ] as const).map(([key, label, desc]) =>
        <div className="appearance-setting-row" key={key}><span>{label}</span><p className="appearance-row-desc">{desc}</p><ThemeTextField label={`${name} ${label}`}
          value={(colorPreview ?? colorDraft ?? theme)[key]} colorPending={colorSaving} disabled={state.busy && !colorSaving}
          onPreview={value => previewColor(key, value)} onSave={value => patchColor(key, value)} /></div>)}
      {fontControl("ui", "字体", "family")}
    </>}
    {advanced && <>
      {fontControl("ui", "界面字体样式", "style")}
      {fontControl("content", "内容字体")}
      {fontControl("code", "代码字体")}
      <div className="appearance-setting-row"><span>对比度</span><p className="appearance-row-desc">调整文字和控件与背景的对比度</p><div className="appearance-contrast-control"><ThemeContrast label={`${name} 对比度`}
        value={theme.contrast} disabled={state.busy} onSave={contrast => patch({ contrast })} /></div></div>
    </>}
    {loadingPreset && <p role="status">正在加载主题…</p>}{notice && <p role="status">{notice}</p>}{failure && <p role="alert">{failure}</p>}
    {importing && <ThemeImportDialog variant={variant} busy={state.busy}
      exampleValue={serializeTheme({ variant, theme, codeThemeId })}
      isValid={text => { try { parseTheme(text, variant, presets.map(preset => preset.id)); return true; } catch { return false; } }}
      onClose={() => setImporting(false)} onImport={async text => {
      try {
        const value = parseTheme(text, variant, presets.map(preset => preset.id));
        if (!await persistTheme(value.theme, value.codeThemeId)) return false;
        if (alive.current) { setImporting(false); reportSuccess(`已导入 ${name} 主题`); }
        return true;
      } catch { return false; }
    }} />}
  </section>;
}

export interface AppearanceTogglePreference {
  enabled: boolean;
  saving: boolean;
  error: string;
  onChange: (value: boolean) => void;
}

export const AppearanceSettings: React.FC<{
  state: AppearanceState;
  onNotify?: (message: string, type: "success") => void;
  focusCompletedResponses?: AppearanceTogglePreference;
}> = ({ state, onNotify, focusCompletedResponses }) => {
  const [advanced, setAdvanced] = useState(false);
  const [separateModes, setSeparateModes] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState(false);
  const resetPending = useRef(false);
  const mountedRef = useRef(true);
  const themeRevisions = useRef({ light: { current: 0 }, dark: { current: 0 } });
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);
  const variants: ThemeVariant[] = separateModes ? ["light", "dark"] : [state.variant];
  const hasAdvancedChanges = separateModes || state.preferences.sansFontSize !== 14 || state.preferences.codeFontSize !== 12 ||
    state.preferences["reduced-motion-preference"] !== "system" || (["light", "dark"] as const).some(variant => {
      const theme = variant === "light" ? state.preferences.appearanceLightChromeTheme : state.preferences.appearanceDarkChromeTheme;
      return theme.contrast !== (variant === "light" ? 45 : 60) || theme.fonts.code != null || theme.fonts.content != null ||
        theme.fonts.uiFace != null || theme.fonts.contentFace != null || theme.fonts.codeFace != null;
    });
  const reset = async () => {
    if (resetPending.current || state.busy) return;
    resetPending.current = true; setResetting(true); setResetError(false);
    themeRevisions.current.light.current++; themeRevisions.current.dark.current++;
    let failed = false;
    try {
      for (const variant of ["light", "dark"] as const) {
        const theme = variant === "light" ? state.preferences.appearanceLightChromeTheme : state.preferences.appearanceDarkChromeTheme;
        const id = variant === "light" ? state.preferences.appearanceLightCodeThemeId : state.preferences.appearanceDarkCodeThemeId;
        try { if (await state.saveTheme(variant, resetAdvancedTheme(theme, variant, false), id) !== "saved") failed = true; } catch { failed = true; }
      }
      for (const [key, value] of [["sansFontSize", 14], ["codeFontSize", 12], ["reduced-motion-preference", "system"]] as const) {
        try { if (await state.save(key, value) !== "saved") failed = true; } catch { failed = true; }
      }
    } finally {
      resetPending.current = false;
      if (mountedRef.current) {
        if (!failed) setSeparateModes(false);
        setResetError(failed);
        setResetting(false);
      }
    }
  };
  const controlsState = resetting ? { ...state, busy: true } : state;
  return <div className="appearance-settings">
    <section className="settings-flat-section">
      <h3>视觉风格</h3>
      <div className="appearance-mode-card"><div className="appearance-mode-row"><div className="appearance-mode-copy"><span>颜色模式</span><p className="appearance-row-desc">使用浅色或深色模式，或跟随系统设置</p></div><fieldset disabled={state.busy || resetting} className="appearance-mode-options" role="radiogroup" aria-label="颜色模式">
        <legend className="appearance-sr-only">颜色模式</legend>
        {([["system", "系统"], ["light", "浅色"], ["dark", "深色"]] as const).map(([value, label]) =>
          <label key={value} title={label}><input type="radio" name="appearance-mode" value={value} aria-label={label}
            checked={state.preferences.appearanceTheme === value} onChange={() => void state.save("appearanceTheme", value)} />
            <AppearanceModePreview mode={value} selected={state.preferences.appearanceTheme === value} /></label>)}
      </fieldset></div></div>
      <div className="appearance-variant-cards">
        {variants.map(variant => <ThemeCard key={variant} state={controlsState} variant={variant} showTitle={separateModes} editRevision={themeRevisions.current[variant]} onNotify={onNotify} />)}
      </div>
    </section>
    <section className="settings-flat-section">
      <div className="appearance-theme-heading appearance-advanced-heading"><h3><button type="button" className="appearance-advanced-toggle" aria-expanded={advanced}
        aria-controls="appearance-advanced" onClick={() => setAdvanced(value => !value)}>高级
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={advanced ? "m4 6 4 4 4-4" : "m6 4 4 4-4 4"} /></svg>
        </button></h3>
        {hasAdvancedChanges && <button type="button" className="appearance-reset" disabled={state.busy || resetting} onClick={() => void reset()}>重置为默认设置</button>}</div>
      {advanced && <div id="appearance-advanced">
        <div className="appearance-advanced-group"><FontSizeField setting="sansFontSize" state={controlsState} label="界面字号" />
          <FontSizeField setting="codeFontSize" state={controlsState} label="代码字体大小" /></div>
        <div className="appearance-advanced-group">
          <div className="appearance-setting-row">
            <div><span id="reduced-motion-label">减少动态效果</span>
              <p id="reduced-motion-description">减少动画效果或匹配系统设置</p></div>
            <div id="reduced-motion" className="appearance-segmented" role="group"
              aria-labelledby="reduced-motion-label" aria-describedby="reduced-motion-description">
              {([["system", "系统"], ["on", "开启"], ["off", "关闭"]] as const).map(([value, label]) =>
                <button key={value} type="button" disabled={controlsState.busy}
                  aria-pressed={state.preferences["reduced-motion-preference"] === value}
                  onClick={() => {
                    if (!controlsState.busy && state.preferences["reduced-motion-preference"] !== value) {
                      void state.save("reduced-motion-preference", value);
                    }
                  }}>{label}</button>)}
            </div>
          </div>
          <div className="appearance-setting-row">
            <div><label htmlFor="appearance-separate">分别设置浅色和深色模式</label>
              <p id="appearance-separate-description">分别选择各自的主题、颜色和字体</p></div>
            <label className="switch-control">
              <input type="checkbox" role="switch" id="appearance-separate" checked={separateModes} disabled={controlsState.busy}
                aria-describedby="appearance-separate-description" onChange={event => setSeparateModes(event.target.checked)} />
              <span className="switch-slider" aria-hidden="true" />
            </label>
          </div>
          {focusCompletedResponses && (
            <div className="appearance-setting-row">
              <div><label htmlFor="appearance-focus-completed-responses">回复完成时自动聚焦</label>
                <p id="appearance-focus-completed-responses-description">在聊天中等待时，于回复完成后自动将焦点移至回复开头</p>
                {focusCompletedResponses.error && <p role="alert">{focusCompletedResponses.error}</p>}</div>
              <label className="switch-control">
                <input
                  type="checkbox"
                  role="switch"
                  id="appearance-focus-completed-responses"
                  checked={focusCompletedResponses.enabled}
                  disabled={focusCompletedResponses.saving}
                  aria-describedby="appearance-focus-completed-responses-description"
                  onChange={event => focusCompletedResponses.onChange(event.target.checked)}
                />
                <span className="switch-slider" aria-hidden="true" />
              </label>
            </div>
          )}
        </div>
        <div className="appearance-variant-cards">
          {variants.map(variant => <ThemeCard key={variant} state={controlsState} variant={variant} advanced showTitle={separateModes} editRevision={themeRevisions.current[variant]} />)}
        </div>
      </div>}
    </section>
    {resetError && <div role="alert">部分外观设置无法重置。请重试。</div>}
    {state.error && <div role="alert">{state.error}<button type="button" disabled={state.busy || resetting} onClick={state.reload}>重新读取</button></div>}
  </div>;
};
