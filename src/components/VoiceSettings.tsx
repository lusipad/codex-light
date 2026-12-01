import React, { useCallback, useEffect, useRef, useState } from "react";
import { GeneralPreferenceSelect } from "./GeneralPreferenceSelect";
import {
  VOICE_LANGUAGE_OPTIONS,
  readVoiceCapabilities,
  useVoicePreferences,
  type VoiceCapabilities,
} from "../voicePreferences";
import "./SettingsGeneralRows.css";
import "./VoiceSettings.css";

function formatRecordingTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function VoiceSettings() {
  const {
    preferences,
    ready,
    savingField,
    error: prefError,
    updatePreference,
    clearRecordings,
  } = useVoicePreferences();

  const [capabilities, setCapabilities] = useState<VoiceCapabilities | null>(null);
  const [capError, setCapError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const capReqSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshCapabilities = useCallback(async () => {
    const seq = ++capReqSeqRef.current;
    setCapError(null);
    try {
      const caps = await readVoiceCapabilities();
      if (!mountedRef.current || seq !== capReqSeqRef.current) return;
      setCapabilities(caps);
    } catch (err) {
      if (!mountedRef.current || seq !== capReqSeqRef.current) return;
      setCapError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void refreshCapabilities();
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.addEventListener) return;
    const handleDeviceChange = () => {
      void refreshCapabilities();
    };
    navigator.mediaDevices.addEventListener("devicechange", handleDeviceChange);
    return () => {
      navigator.mediaDevices.removeEventListener("devicechange", handleDeviceChange);
    };
  }, [refreshCapabilities]);

  const microphoneOptions = (() => {
    const base = capabilities?.microphones?.length
      ? capabilities.microphones.map((mic) => ({ value: mic.id, label: mic.name }))
      : [{ value: "system-default", label: "系统默认" }];
    if (!base.some((item) => item.value === preferences.microphoneId)) {
      base.push({ value: preferences.microphoneId, label: `${preferences.microphoneId}（未连接）` });
    }
    return base;
  })();

  return (
    <div className="settings-scroll-container voice-settings" data-testid="voice-settings">
      {(prefError || capError) && (
        <p className="voice-inline-error" role="alert">
          {prefError || capError}
        </p>
      )}

      {/* ── Section 1: 常规 (Official 506449#TQRq#ez General) ── */}
      <section className="settings-general-group" aria-labelledby="voice-general-heading">
        <h2 id="voice-general-heading" className="voice-section-heading">常规</h2>
        <div className="settings-general-card">
          <div className="settings-general-row">
            <div className="settings-general-copy">
              <label htmlFor="voice-microphone">麦克风</label>
              <p>用于语音聊天和听写</p>
            </div>
            <div className="settings-general-control">
              <GeneralPreferenceSelect
                id="voice-microphone"
                label="麦克风"
                value={preferences.microphoneId}
                options={microphoneOptions}
                disabled={!ready || savingField === "microphoneId"}
                onChange={(value) => { void updatePreference("microphoneId", value); }}
              />
            </div>
          </div>

          <div className="settings-general-row">
            <div className="settings-general-copy">
              <label htmlFor="voice-language">语言</label>
              <p>选择你说的语言，或自动检测</p>
            </div>
            <div className="settings-general-control">
              <GeneralPreferenceSelect
                id="voice-language"
                label="语言"
                value={preferences.language}
                options={VOICE_LANGUAGE_OPTIONS}
                disabled={!ready || savingField === "language"}
                onChange={(value) => { void updatePreference("language", value); }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 2: 语音聊天 (Official 506449#TQRq#ez — honestly greyed out without realtime voice host) ── */}
      <section className="settings-general-group" aria-labelledby="voice-chat-heading">
        <h2 id="voice-chat-heading" className="voice-section-heading">语音聊天</h2>
        <div className="settings-general-card">
          <div className="settings-general-row voice-row-disabled">
            <div className="settings-general-copy">
              <span className="voice-row-title">语音</span>
              <p>为新语音聊天选择声音</p>
            </div>
            <div className="settings-general-control">
              <button
                id="voice-chat-voice"
                type="button"
                className="settings-action-pill"
                disabled
                title="语音聊天不可用：当前桌面宿主未接入实时语音服务"
              >
                语音聊天不可用
              </button>
            </div>
          </div>

          <div className="settings-general-row voice-row-disabled">
            <div className="settings-general-copy">
              <label htmlFor="voice-live-transcript">始终显示实时转写文本</label>
              <p>在语音聊天期间始终显示转写文本</p>
            </div>
            <div className="settings-general-control">
              <label className="switch-control" title="语音聊天不可用：当前桌面宿主未接入实时语音服务">
                <input
                  id="voice-live-transcript"
                  type="checkbox"
                  role="switch"
                  checked={false}
                  disabled
                  aria-label="始终显示实时转写文本"
                  onChange={() => {}}
                />
                <span className="switch-slider" aria-hidden="true" />
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 3: 听写 (Official 506449#TQRq#ez Dictation) ── */}
      <section className="settings-general-group" aria-labelledby="voice-dictation-heading">
        <h2 id="voice-dictation-heading" className="voice-section-heading">听写</h2>
        <div className="settings-general-card">
          <div className="settings-general-row">
            <div className="settings-general-copy">
              <label htmlFor="voice-play-sounds">听写提示音</label>
              <p>开始或停止听写时播放提示音</p>
            </div>
            <div className="settings-general-control">
              <label className="switch-control">
                <input
                  id="voice-play-sounds"
                  type="checkbox"
                  role="switch"
                  checked={preferences.playSounds}
                  aria-label="听写提示音"
                  disabled={!ready || savingField === "playSounds"}
                  onChange={(event) => { void updatePreference("playSounds", event.target.checked); }}
                />
                <span className="switch-slider" aria-hidden="true" />
              </label>
            </div>
          </div>

          <div className="settings-general-row voice-row-disabled">
            <div className="settings-general-copy">
              <label htmlFor="voice-duck-other-apps">语音输入时降低其他应用的音量</label>
              <p>在听写期间自动降低其他应用的音量</p>
            </div>
            <div className="settings-general-control">
              <label className="switch-control" title="当前 Windows 宿主暂未接入系统音量闪避控制">
                <input
                  id="voice-duck-other-apps"
                  type="checkbox"
                  role="switch"
                  checked={false}
                  disabled
                  aria-label="语音输入时降低其他应用的音量"
                  onChange={() => {}}
                />
                <span className="switch-slider" aria-hidden="true" />
              </label>
            </div>
          </div>

          <div className="settings-general-row voice-row-disabled">
            <div className="settings-general-copy">
              <span className="voice-row-title">在其他应用中使用语音输入</span>
              <p>使用全局快捷键在任意应用内进行听写</p>
            </div>
            <div className="settings-general-control">
              <button
                id="voice-global-dictation"
                type="button"
                className="settings-action-pill"
                disabled
                title="当前桌面宿主暂未接入跨应用全局听写"
              >
                暂不可用
              </button>
            </div>
          </div>

          <div className="settings-general-row voice-row-disabled">
            <div className="settings-general-copy">
              <span className="voice-row-title">听写词典</span>
              <p>管理自定义词条以提高听写准确度</p>
            </div>
            <div className="settings-general-control">
              <button
                id="voice-dictation-dictionary"
                type="button"
                className="settings-action-pill"
                disabled
                title="听写词典暂不可用"
              >
                管理
              </button>
            </div>
          </div>

          <div className="settings-general-row voice-history-row">
            <div className="settings-general-copy">
              <div className="voice-history-header">
                <div>
                  <span className="voice-row-title">最近录音</span>
                  <p>此设备上的最近 20 条本地听写记录</p>
                </div>
                <button
                  id="voice-history-clear"
                  type="button"
                  className="settings-action-pill"
                  disabled={!ready || preferences.recentRecordings.length === 0 || savingField === "recentRecordings"}
                  onClick={() => { void clearRecordings(); }}
                >
                  清除全部
                </button>
              </div>
              <div id="voice-history-list" data-testid="voice-history-list" className="voice-history-list">
                {preferences.recentRecordings.length === 0 ? (
                  <p data-testid="voice-history-empty" className="voice-history-empty">
                    暂无本地听写记录
                  </p>
                ) : (
                  preferences.recentRecordings.map((item) => (
                    <div key={item.id} data-testid="voice-history-item" className="voice-history-item">
                      <div className="voice-history-meta">
                        <span>{formatRecordingTime(item.timestamp)}</span>
                        {item.durationMs > 0 && <span>{(item.durationMs / 1000).toFixed(1)}s</span>}
                      </div>
                      <p className="voice-history-text">{item.text}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
