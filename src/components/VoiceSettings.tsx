import React, { useCallback, useEffect, useRef, useState } from "react";
import { GeneralPreferenceSelect } from "./GeneralPreferenceSelect";
import {
  VOICE_ENGINE_OPTIONS,
  VOICE_LANGUAGE_OPTIONS,
  checkVoiceRealtimeSession,
  readVoiceCapabilities,
  useVoicePreferences,
  verifyWhisperModel,
  type VoiceCapabilities,
  type VoiceDictationEngine,
  type VoiceRealtimeCheck,
  type VoiceWhisperVerification,
} from "../voicePreferences";
import "./SettingsGeneralRows.css";
import "./VoiceSettings.css";

function formatEngineLabel(engine: VoiceDictationEngine): string {
  switch (engine) {
    case "whisper-local":
      return "whisper.cpp";
    case "openai-api":
      return "OpenAI API";
    default:
      return "Web Speech";
  }
}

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
  const [capLoading, setCapLoading] = useState(false);
  const [capError, setCapError] = useState<string | null>(null);

  const [cliDraft, setCliDraft] = useState("");
  const [modelDraft, setModelDraft] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VoiceWhisperVerification | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [realtimeChecking, setRealtimeChecking] = useState(false);
  const [realtimeResult, setRealtimeResult] = useState<VoiceRealtimeCheck | null>(null);

  const mountedRef = useRef(true);
  const capReqSeqRef = useRef(0);
  const verifyReqSeqRef = useRef(0);
  const realtimeReqSeqRef = useRef(0);
  const inFlightWhisperValueRef = useRef<Partial<Record<"whisperCliPath" | "whisperModelPath", string>>>({});
  const inFlightWhisperPromiseRef = useRef<Partial<Record<"whisperCliPath" | "whisperModelPath", Promise<boolean>>>>({});

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setCliDraft(preferences.whisperCliPath);
  }, [preferences.whisperCliPath]);

  useEffect(() => {
    setModelDraft(preferences.whisperModelPath);
  }, [preferences.whisperModelPath]);

  const refreshCapabilities = useCallback(async () => {
    const seq = ++capReqSeqRef.current;
    setCapLoading(true);
    setCapError(null);
    try {
      const caps = await readVoiceCapabilities();
      if (!mountedRef.current || seq !== capReqSeqRef.current) return;
      setCapabilities(caps);
    } catch (err) {
      if (!mountedRef.current || seq !== capReqSeqRef.current) return;
      setCapError(err instanceof Error ? err.message : String(err));
    } finally {
      if (mountedRef.current && seq === capReqSeqRef.current) {
        setCapLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void refreshCapabilities();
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

  const commitWhisperField = async (
    field: "whisperCliPath" | "whisperModelPath",
    rawValue: string,
  ): Promise<{ ok: boolean; changed: boolean }> => {
    const trimmed = rawValue.trim();
    const existingPromise = inFlightWhisperPromiseRef.current[field];
    if (existingPromise && inFlightWhisperValueRef.current[field] === trimmed) {
      const ok = await existingPromise;
      return { ok, changed: ok };
    }
    if (inFlightWhisperValueRef.current[field] === undefined && trimmed === preferences[field]) {
      return { ok: true, changed: false };
    }
    inFlightWhisperValueRef.current[field] = trimmed;
    const promise = updatePreference(field, trimmed);
    inFlightWhisperPromiseRef.current[field] = promise;
    try {
      const ok = await promise;
      return { ok, changed: ok };
    } finally {
      if (inFlightWhisperPromiseRef.current[field] === promise) {
        delete inFlightWhisperPromiseRef.current[field];
        delete inFlightWhisperValueRef.current[field];
      }
    }
  };

  const handleSaveWhisperPaths = async () => {
    const cli = await commitWhisperField("whisperCliPath", cliDraft);
    if (!mountedRef.current) return;
    const model = await commitWhisperField("whisperModelPath", modelDraft);
    if (!mountedRef.current) return;
    if (cli.ok && model.ok) {
      await refreshCapabilities();
    }
  };

  const handleVerifyWhisper = async () => {
    const targetModel = modelDraft.trim() || capabilities?.whisperModelPath || "";
    const targetCli = cliDraft.trim() || capabilities?.whisperCliPath || "";
    if (!targetModel) {
      setVerifyResult(null);
      setVerifyError("请先填写本地 Whisper .bin 模型路径。");
      return;
    }
    const seq = ++verifyReqSeqRef.current;
    setVerifying(true);
    setVerifyError(null);
    try {
      const res = await verifyWhisperModel({ cliPath: targetCli, modelPath: targetModel });
      if (!mountedRef.current || seq !== verifyReqSeqRef.current) return;
      setVerifyResult(res);
      let persistedAny = false;
      if (res.cliValid) {
        const cli = await commitWhisperField("whisperCliPath", targetCli);
        if (!mountedRef.current || seq !== verifyReqSeqRef.current) return;
        if (cli.ok && cli.changed) persistedAny = true;
      }
      if (res.modelValid) {
        const model = await commitWhisperField("whisperModelPath", targetModel);
        if (!mountedRef.current || seq !== verifyReqSeqRef.current) return;
        if (model.ok && model.changed) persistedAny = true;
      }
      if (persistedAny || res.cliValid || res.modelValid) {
        await refreshCapabilities();
      }
    } catch (err) {
      if (!mountedRef.current || seq !== verifyReqSeqRef.current) return;
      setVerifyResult(null);
      setVerifyError(err instanceof Error ? err.message : String(err));
    } finally {
      if (mountedRef.current && seq === verifyReqSeqRef.current) {
        setVerifying(false);
      }
    }
  };

  const handleCheckRealtime = async () => {
    const seq = ++realtimeReqSeqRef.current;
    setRealtimeChecking(true);
    try {
      const createSession = capabilities?.realtimeEligible === true;
      const result = await checkVoiceRealtimeSession(createSession);
      if (!mountedRef.current || seq !== realtimeReqSeqRef.current) return;
      setRealtimeResult(result);
      await refreshCapabilities();
    } catch (err) {
      if (!mountedRef.current || seq !== realtimeReqSeqRef.current) return;
      setRealtimeResult({
        eligible: false,
        hasApiKey: false,
        sessionReady: false,
        model: null,
        expiresAt: null,
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      if (mountedRef.current && seq === realtimeReqSeqRef.current) {
        setRealtimeChecking(false);
      }
    }
  };

  const realtimeEligible = capabilities?.realtimeEligible === true;

  return (
    <div className="settings-scroll-container voice-settings" data-testid="voice-settings">
      <p className="voice-overview">设置语音聊天和听写</p>

      {(prefError || capError) && (
        <p className="voice-inline-error" role="alert">
          {prefError || capError}
        </p>
      )}

      {/* ── Section 1: 常规 (matches 16-settings-voice.png General) ── */}
      <section className="settings-general-group" aria-labelledby="voice-general-heading">
        <h2 id="voice-general-heading" className="voice-section-heading">常规</h2>
        <div className="settings-general-card">
          <div className="settings-general-row">
            <div className="settings-general-copy">
              <label htmlFor="voice-microphone">麦克风</label>
              <p>用于语音聊天和听写</p>
            </div>
            <div className="settings-general-control voice-control-inline">
              <GeneralPreferenceSelect
                id="voice-microphone"
                label="麦克风"
                value={preferences.microphoneId}
                options={microphoneOptions}
                disabled={!ready || savingField === "microphoneId"}
                onChange={(value) => { void updatePreference("microphoneId", value); }}
              />
              <button
                id="voice-refresh-capabilities"
                type="button"
                className="settings-action-pill"
                disabled={capLoading}
                onClick={() => { void refreshCapabilities(); }}
              >
                {capLoading ? "刷新中…" : "刷新"}
              </button>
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

      {/* ── Section 2: 语音聊天 (honest OpenAI Realtime gate, no fake switch) ── */}
      <section className="settings-general-group" aria-labelledby="voice-realtime-heading">
        <h2 id="voice-realtime-heading" className="voice-section-heading">语音聊天</h2>
        <div className="settings-general-card">
          <div className="settings-general-row">
            <div className="settings-general-copy">
              <span className="voice-row-title">实时语音（OpenAI Realtime API）</span>
              <p>使用宿主环境变量 OPENAI_API_KEY 签发短期 Realtime 会话，不冒充 ChatGPT 私有语音网关</p>
              <p
                id="voice-realtime-status"
                data-testid="voice-realtime-status"
                role="status"
                className={realtimeEligible ? "voice-status-ready" : "voice-status-gated"}
              >
                {realtimeResult?.message
                  ?? (realtimeEligible
                    ? "已检测到宿主 OPENAI_API_KEY，可点击右侧按钮验证 Realtime 会话签发。"
                    : "语音聊天不可用：未配置宿主环境变量 OPENAI_API_KEY。")}
              </p>
            </div>
            <div className="settings-general-control">
              <button
                id="voice-realtime-check"
                type="button"
                className="settings-action-pill"
                disabled={realtimeChecking}
                onClick={() => { void handleCheckRealtime(); }}
              >
                {realtimeChecking ? "检测中…" : realtimeEligible ? "检测会话" : "重试"}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 3: 听写 (3-track engine + Whisper config + cues + recent history) ── */}
      <section className="settings-general-group" aria-labelledby="voice-dictation-heading">
        <h2 id="voice-dictation-heading" className="voice-section-heading">听写</h2>
        <div className="settings-general-card">
          <div className="settings-general-row">
            <div className="settings-general-copy">
              <label htmlFor="voice-dictation-engine">听写引擎</label>
              <p>所有转写结果仅插入输入框草稿，绝不覆盖手动编辑或自动发送</p>
            </div>
            <div className="settings-general-control">
              <GeneralPreferenceSelect
                id="voice-dictation-engine"
                label="听写引擎"
                value={preferences.dictationEngine}
                options={VOICE_ENGINE_OPTIONS}
                disabled={!ready || savingField === "dictationEngine"}
                onChange={(value) => {
                  if (value === "whisper-local" || value === "openai-api" || value === "web-speech") {
                    void updatePreference("dictationEngine", value);
                  }
                }}
              />
            </div>
          </div>

          <div className="settings-general-row voice-whisper-row">
            <div className="settings-general-copy">
              <span className="voice-row-title">本地 Whisper CLI 与模型（离线）</span>
              <p>
                模型权重不随安装包分发，默认查找目录：
                <code>{capabilities?.whisperDefaultDir ?? "~/.codex/voice/whisper"}</code>
              </p>
              <div className="voice-whisper-fields">
                <label className="voice-field-label" htmlFor="voice-whisper-cli-path">
                  <span>whisper-cli 可执行文件路径</span>
                  <input
                    id="voice-whisper-cli-path"
                    type="text"
                    className="voice-path-input"
                    value={cliDraft}
                    placeholder="例如 C:\whisper\whisper-cli.exe（留空使用默认目录）"
                    disabled={!ready || verifying}
                    onChange={(event) => setCliDraft(event.target.value)}
                    onBlur={(event) => {
                      const nextTargetId = (event.relatedTarget as HTMLElement | null)?.id;
                      if (nextTargetId === "voice-whisper-save" || nextTargetId === "voice-whisper-verify") return;
                      const trimmed = cliDraft.trim();
                      if (trimmed !== preferences.whisperCliPath) {
                        void commitWhisperField("whisperCliPath", trimmed).then((result) => {
                          if (result.ok && result.changed && mountedRef.current) {
                            void refreshCapabilities();
                          }
                        });
                      }
                    }}
                    onKeyDown={(event) => {
                      if (event.nativeEvent?.isComposing || event.keyCode === 229 || event.nativeEvent?.keyCode === 229) return;
                      if (event.key === "Enter") {
                        event.preventDefault();
                        if (ready && !verifying) void handleSaveWhisperPaths();
                      } else if (event.key === "Escape") {
                        event.preventDefault();
                        event.stopPropagation();
                        setCliDraft(preferences.whisperCliPath);
                      }
                    }}
                  />
                </label>
                <label className="voice-field-label" htmlFor="voice-whisper-model-path">
                  <span>Whisper .bin 模型路径</span>
                  <input
                    id="voice-whisper-model-path"
                    type="text"
                    className="voice-path-input"
                    value={modelDraft}
                    placeholder="例如 C:\whisper\ggml-base.bin（留空使用默认目录）"
                    disabled={!ready || verifying}
                    onChange={(event) => setModelDraft(event.target.value)}
                    onBlur={(event) => {
                      const nextTargetId = (event.relatedTarget as HTMLElement | null)?.id;
                      if (nextTargetId === "voice-whisper-save" || nextTargetId === "voice-whisper-verify") return;
                      const trimmed = modelDraft.trim();
                      if (trimmed !== preferences.whisperModelPath) {
                        void commitWhisperField("whisperModelPath", trimmed).then((result) => {
                          if (result.ok && result.changed && mountedRef.current) {
                            void refreshCapabilities();
                          }
                        });
                      }
                    }}
                    onKeyDown={(event) => {
                      if (event.nativeEvent?.isComposing || event.keyCode === 229 || event.nativeEvent?.keyCode === 229) return;
                      if (event.key === "Enter") {
                        event.preventDefault();
                        if (ready && !verifying) void handleSaveWhisperPaths();
                      } else if (event.key === "Escape") {
                        event.preventDefault();
                        event.stopPropagation();
                        setModelDraft(preferences.whisperModelPath);
                      }
                    }}
                  />
                </label>
              </div>
              <div className="voice-whisper-actions">
                <button
                  id="voice-whisper-save"
                  type="button"
                  className="settings-action-pill"
                  disabled={!ready || verifying || savingField === "whisperCliPath" || savingField === "whisperModelPath"}
                  onClick={() => { void handleSaveWhisperPaths(); }}
                >
                  保存路径
                </button>
                <button
                  id="voice-whisper-verify"
                  type="button"
                  className="settings-action-pill"
                  disabled={!ready || verifying}
                  onClick={() => { void handleVerifyWhisper(); }}
                >
                  {verifying ? "校验中…" : "校验本地模型"}
                </button>
                <span
                  id="voice-whisper-status"
                  data-testid="voice-whisper-status"
                  role="status"
                  className={verifyError ? "voice-inline-error" : capabilities?.whisperReady ? "voice-status-ready" : "voice-status-muted"}
                >
                  {verifyError
                    ?? verifyResult?.message
                    ?? (capabilities?.whisperReady
                      ? "本地 whisper.cpp 已就绪。"
                      : "未检测到本地 whisper-cli 或 .bin 模型。")}
                </span>
              </div>
            </div>
          </div>

          <div className="settings-general-row">
            <div className="settings-general-copy">
              <label htmlFor="voice-play-sounds">播放开始和停止提示音</label>
              <p>开始或结束原生听写录音时播放轻微提示音</p>
            </div>
            <div className="settings-general-control">
              <label className="switch-control">
                <input
                  id="voice-play-sounds"
                  type="checkbox"
                  role="switch"
                  checked={preferences.playSounds}
                  aria-label="播放开始和停止提示音"
                  disabled={!ready || savingField === "playSounds"}
                  onChange={(event) => { void updatePreference("playSounds", event.target.checked); }}
                />
                <span className="switch-slider" aria-hidden="true" />
              </label>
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
                        <span className="voice-history-badge">{formatEngineLabel(item.engine)}</span>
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
