import React from "react";
import { GeneralPreferenceSelect } from "./GeneralPreferenceSelect";
import "./AppshotsSettings.css";

export interface AppshotsSettingsViewProps {
  available: boolean;
  unavailableMessage?: string;
  onRetry?: () => void;
  configuredHotkey: string | null;
  supported: boolean | null;
  hotkeyPending: boolean;
  hotkeyError: string | null;
  destination: string;
  destinationPending?: boolean;
  destinationError?: string | null;
  soundEnabled?: boolean;
  soundPending?: boolean;
  soundError?: string | null;
  miniFeature: boolean | null;
  onHotkeyChange: (value: "DoubleAlt" | "DoubleShift" | null) => void;
  onDestinationChange: (value: "automatic" | "last-chat" | "new-chat") => void;
  onSoundEnabledChange?: (value: boolean) => void;
}

const hotkeys = [
  { value: "DoubleAlt", label: "Alt + Alt" },
  { value: "DoubleShift", label: "Shift + Shift" },
  { value: "none", label: "无" },
];

/** Windows Appshots settings surface. Licensed demo video and macOS Mini toggle
 * are intentionally omitted on Windows. */
export function AppshotsSettingsView(props: AppshotsSettingsViewProps) {
  const unavailable = !props.available;
  const unavailableMessage = props.unavailableMessage ?? "应用快照尚不可用。";
  const hotkeyDisabled = unavailable || props.hotkeyPending;
  const destinationDisabled = unavailable || Boolean(props.destinationPending);
  const soundDisabled = unavailable || Boolean(props.soundPending);
  const hotkeyValue = props.configuredHotkey === null ? "none"
    : props.configuredHotkey === "DoubleAlt" || props.configuredHotkey === "DoubleShift"
      ? props.configuredHotkey : `custom:${props.configuredHotkey}`;
  const hotkeyDescription = props.configuredHotkey === "DoubleAlt" ? "同时按下两个 Alt 键"
    : props.configuredHotkey === "DoubleShift" ? "同时按下两个 Shift 键" : null;
  const soundEnabled = props.soundEnabled ?? true;
  const destinations = [
    { value: "automatic", label: "自动", description: props.miniFeature === true
      ? "如果最近使用过当前聊天，则继续使用；否则开始新聊天。在 Mini 中始终开始新聊天"
      : "如果当前聊天最近使用过，则使用当前聊天；否则开始新聊天" },
    { value: "last-chat", label: "当前聊天", description: "始终使用当前聊天" },
    { value: "new-chat", label: "新聊天", description: "始终开始新聊天" },
  ];
  return <section className="settings-scroll-container appshots-settings" aria-labelledby="appshots-settings-title">
    <h1 id="appshots-settings-title">应用快照</h1>
    <p className="appshots-settings-overview">选择何时允许应用截取当前活动窗口</p>
    {unavailable && <div className="appshots-settings-status-row">
      <p role="status">{unavailableMessage}</p>
      {props.onRetry && <button type="button" className="appshots-settings-retry-btn" onClick={props.onRetry}>重试</button>}
    </div>}
    <div className="appshots-settings-hero">
      <span className="appshots-settings-hero-icon" aria-hidden="true">
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M3.5 9.5V6.5C3.5 4.84315 4.84315 3.5 6.5 3.5H9.5" stroke="var(--settings-switch-checked, var(--accent-blue, #0285ff))" strokeWidth="2" strokeLinecap="round" />
          <path d="M22.5 3.5H25.5C27.1569 3.5 28.5 4.84315 28.5 6.5V9.5" stroke="var(--settings-switch-checked, var(--accent-blue, #0285ff))" strokeWidth="2" strokeLinecap="round" />
          <path d="M28.5 22.5V25.5C28.5 27.1569 27.1569 28.5 25.5 28.5H22.5" stroke="var(--settings-switch-checked, var(--accent-blue, #0285ff))" strokeWidth="2" strokeLinecap="round" />
          <path d="M9.5 28.5H6.5C4.84315 28.5 3.5 27.1569 3.5 25.5V22.5" stroke="var(--settings-switch-checked, var(--accent-blue, #0285ff))" strokeWidth="2" strokeLinecap="round" />
          <rect x="7.5" y="8.5" width="17" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
          <line x1="7.5" y1="13" x2="24.5" y2="13" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="10.25" cy="10.75" r="0.85" fill="currentColor" />
          <circle cx="12.75" cy="10.75" r="0.85" fill="currentColor" />
          <line x1="10.5" y1="16.5" x2="21.5" y2="16.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.72" />
          <line x1="10.5" y1="19.75" x2="17.5" y2="19.75" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.52" />
        </svg>
      </span>
      <div className="appshots-settings-hero-copy">
        <h3>截取应用快照，向 ChatGPT 展示最前面的窗口</h3>
        <p>应用快照包含视觉和文本内容，包括滚动到屏幕外的文本。</p>
      </div>
    </div>
    <div className="appshots-settings-grid"><div className="appshots-settings-group">
      {(unavailable || props.supported !== false) && <div className="appshots-settings-row">
        <div className="appshots-settings-copy"><label htmlFor="appshots-hotkey">快捷键</label>
          {hotkeyDescription && <p>{hotkeyDescription}</p>}
          {props.hotkeyError !== null && <p className="appshots-settings-error" role="alert">{props.hotkeyError}</p>}
        </div>
        <div className="appshots-settings-control" title={unavailable ? unavailableMessage : undefined}><GeneralPreferenceSelect id="appshots-hotkey" label="快捷键"
          value={hotkeyValue} placeholder={props.configuredHotkey ?? "无"} options={hotkeys}
          disabled={hotkeyDisabled} className="appshots-hotkey-select"
          onChange={value => {
            const next = value === "none" ? null : value === "DoubleAlt" || value === "DoubleShift" ? value : undefined;
            if (!hotkeyDisabled && next !== undefined) props.onHotkeyChange(next);
          }} onReselect={() => {
            if (!hotkeyDisabled && (props.configuredHotkey === null || props.configuredHotkey === "DoubleAlt" || props.configuredHotkey === "DoubleShift")) props.onHotkeyChange(props.configuredHotkey);
          }} /></div>
      </div>}
      <div className="appshots-settings-row">
        <div className="appshots-settings-copy"><label htmlFor="appshots-destination">应用快照目标位置</label>
          <p>选择使用快捷键时将应用快照发送到哪里</p>
          {props.destinationError && <p className="appshots-settings-error" role="alert">{props.destinationError}</p>}
        </div>
        <div className="appshots-settings-control" title={unavailable ? unavailableMessage : undefined}><GeneralPreferenceSelect id="appshots-destination" label="应用快照目标位置"
          value={props.destination} placeholder="自动" options={destinations} disabled={destinationDisabled} className="appshots-destination-select"
          onChange={value => {
            if (!destinationDisabled && (value === "automatic" || value === "last-chat" || value === "new-chat")) props.onDestinationChange(value);
          }} onReselect={() => {
            if (!destinationDisabled && (props.destination === "automatic" || props.destination === "last-chat" || props.destination === "new-chat")) props.onDestinationChange(props.destination);
          }} /></div>
      </div>
      <div className="appshots-settings-row">
        <div className="appshots-settings-copy">
          <label htmlFor="appshots-sound">播放音效</label>
          <p id="appshots-sound-desc">截取窗口时播放提示音</p>
          {props.soundError && <p className="appshots-settings-error" role="alert">{props.soundError}</p>}
        </div>
        <div className="appshots-settings-control" title={unavailable ? unavailableMessage : undefined}>
          <button
            id="appshots-sound"
            type="button"
            role="switch"
            className="appshots-settings-switch"
            aria-label="播放应用快照音效"
            aria-describedby="appshots-sound-desc"
            aria-checked={soundEnabled}
            disabled={soundDisabled}
            aria-disabled={soundDisabled || undefined}
            title={unavailable ? unavailableMessage : undefined}
            onClick={() => {
              if (!soundDisabled) props.onSoundEnabledChange?.(!soundEnabled);
            }}
          />
        </div>
      </div>
    </div></div>
  </section>;
}
