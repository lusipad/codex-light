import { useCallback, useEffect, useRef, useState } from "react";
import { isTauriRuntime, tauriInvoke } from "./bridge";

export type VoiceDictationEngine = "whisper-local" | "openai-api" | "web-speech";

export interface VoiceMicrophoneOption {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface VoiceRecentRecording {
  id: string;
  timestamp: string;
  engine: VoiceDictationEngine;
  language: string;
  text: string;
  durationMs: number;
}

export interface VoicePreferences {
  microphoneId: string;
  language: string;
  dictationEngine: VoiceDictationEngine;
  whisperCliPath: string;
  whisperModelPath: string;
  playSounds: boolean;
  recentRecordings: VoiceRecentRecording[];
}

export interface VoiceCapabilities {
  microphones: VoiceMicrophoneOption[];
  whisperReady: boolean;
  whisperCliPath: string | null;
  whisperModelPath: string | null;
  whisperDefaultDir: string;
  hasOpenAiApiKey: boolean;
  realtimeEligible: boolean;
  recordingActive: boolean;
}

export interface VoiceWhisperVerification {
  cliValid: boolean;
  cliPath: string | null;
  modelValid: boolean;
  modelPath: string;
  modelSizeBytes: number;
  sha256: string;
  message: string;
}

export interface VoiceRealtimeCheck {
  eligible: boolean;
  hasApiKey: boolean;
  sessionReady: boolean;
  model: string | null;
  expiresAt: number | null;
  message: string;
}

export interface VoiceTranscriptionResult {
  text: string;
  engine: VoiceDictationEngine;
  language: string;
  durationMs: number;
  truncated: boolean;
}

export const VOICE_STATE_KEYS = {
  microphoneId: "voice-microphone-id",
  language: "voice-language",
  dictationEngine: "voice-dictation-engine",
  whisperCliPath: "voice-whisper-cli-path",
  whisperModelPath: "voice-whisper-model-path",
  playSounds: "voice-play-sounds",
  recentRecordings: "voice-recent-recordings",
} as const;

export const VOICE_PREFERENCES_EVENT = "codex-voice-preferences-changed";

export const DEFAULT_VOICE_PREFERENCES: VoicePreferences = {
  microphoneId: "system-default",
  language: "auto",
  dictationEngine: "web-speech",
  whisperCliPath: "",
  whisperModelPath: "",
  playSounds: true,
  recentRecordings: [],
};

export const VOICE_LANGUAGE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "auto", label: "自动检测" },
  { value: "zh-CN", label: "简体中文 (zh-CN)" },
  { value: "en", label: "English (en)" },
  { value: "ja", label: "日本語 (ja)" },
  { value: "ko", label: "한국어 (ko)" },
  { value: "fr", label: "Français (fr)" },
  { value: "de", label: "Deutsch (de)" },
  { value: "es", label: "Español (es)" },
];

export const VOICE_ENGINE_OPTIONS: Array<{
  value: VoiceDictationEngine;
  label: string;
  description: string;
}> = [
  {
    value: "whisper-local",
    label: "本地离线 (whisper.cpp)",
    description: "通过本机 whisper-cli 与 .bin 模型离线转写，音频不离开设备",
  },
  {
    value: "openai-api",
    label: "OpenAI 语音转写 API",
    description: "读取宿主环境变量 OPENAI_API_KEY 调用 /v1/audio/transcriptions",
  },
  {
    value: "web-speech",
    label: "浏览器语音回退 (Web Speech)",
    description: "显式回退至内置浏览器 SpeechRecognition（仅插入草稿，不自动发送）",
  },
];

export function normalizeVoiceMicrophoneId(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_VOICE_PREFERENCES.microphoneId;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 256 || /[\x00-\x1f\x7f]/.test(trimmed)) {
    return DEFAULT_VOICE_PREFERENCES.microphoneId;
  }
  return trimmed;
}

export function normalizeVoiceLanguage(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_VOICE_PREFERENCES.language;
  const trimmed = value.trim();
  if (trimmed === "auto") return "auto";
  if (/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(trimmed) && trimmed.length <= 32) {
    return trimmed;
  }
  return DEFAULT_VOICE_PREFERENCES.language;
}

export function normalizeVoiceEngine(value: unknown): VoiceDictationEngine {
  if (value === "whisper-local" || value === "openai-api" || value === "web-speech") {
    return value;
  }
  return DEFAULT_VOICE_PREFERENCES.dictationEngine;
}

export function normalizeVoiceLocalPath(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 1024 || /[\x00-\x1f\x7f]/.test(trimmed)) return "";
  if (/(^|[\\/])\.\.([\\/]|$)/.test(trimmed)) return "";
  return trimmed;
}

export function normalizeVoiceRecentRecordings(value: unknown): VoiceRecentRecording[] {
  if (!Array.isArray(value)) return [];
  const items: VoiceRecentRecording[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id.trim() : "";
    const timestamp = typeof record.timestamp === "string" ? record.timestamp.trim() : "";
    const text = typeof record.text === "string" ? record.text : "";
    if (!id || !timestamp || text.length > 16384) continue;
    items.push({
      id: id.slice(0, 128),
      timestamp: timestamp.slice(0, 64),
      engine: normalizeVoiceEngine(record.engine),
      language: normalizeVoiceLanguage(record.language),
      text,
      durationMs: typeof record.durationMs === "number" && Number.isFinite(record.durationMs)
        ? Math.max(0, Math.min(120000, Math.round(record.durationMs)))
        : 0,
    });
    if (items.length >= 20) break;
  }
  return items;
}

export function normalizeVoicePreferences(raw: Partial<Record<keyof VoicePreferences, unknown>>): VoicePreferences {
  return {
    microphoneId: normalizeVoiceMicrophoneId(raw.microphoneId),
    language: normalizeVoiceLanguage(raw.language),
    dictationEngine: normalizeVoiceEngine(raw.dictationEngine),
    whisperCliPath: normalizeVoiceLocalPath(raw.whisperCliPath),
    whisperModelPath: normalizeVoiceLocalPath(raw.whisperModelPath),
    playSounds: typeof raw.playSounds === "boolean" ? raw.playSounds : DEFAULT_VOICE_PREFERENCES.playSounds,
    recentRecordings: normalizeVoiceRecentRecordings(raw.recentRecordings),
  };
}

async function readHostValue(key: string): Promise<unknown> {
  if (isTauriRuntime()) {
    return tauriInvoke<unknown>("desktop_state_get", { key });
  }
  try {
    const raw = window.localStorage.getItem(`codex:${key}`);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

async function writeHostValue(key: string, value: unknown): Promise<unknown> {
  if (isTauriRuntime()) {
    await tauriInvoke("desktop_state_set", { key, value });
    return tauriInvoke<unknown>("desktop_state_get", { key });
  }
  try {
    window.localStorage.setItem(`codex:${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in non-Tauri browser preview.
  }
  return value;
}

export async function readVoicePreferences(): Promise<VoicePreferences> {
  const keys = Object.keys(VOICE_STATE_KEYS) as Array<keyof VoicePreferences>;
  const values = await Promise.all(
    keys.map((field) => readHostValue(VOICE_STATE_KEYS[field])),
  );
  const raw: Partial<Record<keyof VoicePreferences, unknown>> = {};
  keys.forEach((field, index) => {
    raw[field] = values[index];
  });
  return normalizeVoicePreferences(raw);
}

export async function persistVoicePreference<K extends keyof VoicePreferences>(
  field: K,
  value: VoicePreferences[K],
): Promise<VoicePreferences[K]> {
  const storageKey = VOICE_STATE_KEYS[field];
  const confirmed = await writeHostValue(storageKey, value);
  const normalized = normalizeVoicePreferences({ [field]: confirmed })[field];
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new CustomEvent(VOICE_PREFERENCES_EVENT, { detail: { field, value: normalized } }));
  }
  return normalized;
}

export async function readVoiceCapabilities(): Promise<VoiceCapabilities> {
  if (!isTauriRuntime()) {
    return {
      microphones: [{ id: "system-default", name: "系统默认", isDefault: true }],
      whisperReady: false,
      whisperCliPath: null,
      whisperModelPath: null,
      whisperDefaultDir: "~/.codex/voice/whisper",
      hasOpenAiApiKey: false,
      realtimeEligible: false,
      recordingActive: false,
    };
  }
  return tauriInvoke<VoiceCapabilities>("voice_capabilities_get");
}

export async function verifyWhisperModel(params: {
  cliPath?: string;
  modelPath: string;
  expectedSha256?: string;
}): Promise<VoiceWhisperVerification> {
  return tauriInvoke<VoiceWhisperVerification>("voice_whisper_verify_model", {
    request: {
      cliPath: params.cliPath?.trim() || null,
      modelPath: params.modelPath.trim(),
      expectedSha256: params.expectedSha256?.trim() || null,
    },
  });
}

export async function checkVoiceRealtimeSession(createSession = false): Promise<VoiceRealtimeCheck> {
  if (!isTauriRuntime()) {
    return {
      eligible: false,
      hasApiKey: false,
      sessionReady: false,
      model: null,
      expiresAt: null,
      message: "仅原生桌面客户端支持检测宿主 OPENAI_API_KEY 与 OpenAI Realtime 会话。",
    };
  }
  return tauriInvoke<VoiceRealtimeCheck>("voice_realtime_session_check", {
    request: { createSession },
  });
}

export function useVoicePreferences() {
  const [preferences, setPreferences] = useState<VoicePreferences>(DEFAULT_VOICE_PREFERENCES);
  const [ready, setReady] = useState(false);
  const [savingField, setSavingField] = useState<keyof VoicePreferences | null>(null);
  const [error, setError] = useState<string | null>(null);
  const aliveRef = useRef(true);
  const latestPrefsRef = useRef(preferences);
  latestPrefsRef.current = preferences;
  const reloadSeqRef = useRef(0);
  const writeQueueRef = useRef<Promise<unknown>>(Promise.resolve());

  const reload = useCallback(async () => {
    const seq = ++reloadSeqRef.current;
    try {
      const loaded = await readVoicePreferences();
      if (!aliveRef.current || seq !== reloadSeqRef.current) return;
      latestPrefsRef.current = loaded;
      setPreferences(loaded);
      setReady(true);
      setError(null);
    } catch (err) {
      if (!aliveRef.current || seq !== reloadSeqRef.current) return;
      setError(err instanceof Error ? err.message : String(err));
      setReady(true);
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    void reload();
    const handleSync = (event: Event) => {
      const detail = (event as CustomEvent<{ field?: keyof VoicePreferences; value?: unknown }>).detail;
      if (!detail?.field || !aliveRef.current) return;
      setPreferences((prev) => {
        const next = {
          ...prev,
          [detail.field!]: normalizeVoicePreferences({ [detail.field!]: detail.value })[detail.field!],
        };
        latestPrefsRef.current = next;
        return next;
      });
    };
    window.addEventListener(VOICE_PREFERENCES_EVENT, handleSync);
    return () => {
      aliveRef.current = false;
      window.removeEventListener(VOICE_PREFERENCES_EVENT, handleSync);
    };
  }, [reload]);

  const updatePreference = useCallback(
    <K extends keyof VoicePreferences>(field: K, value: VoicePreferences[K]): Promise<boolean> => {
      const run = async (): Promise<boolean> => {
        if (!aliveRef.current) return false;
        setSavingField(field);
        setError(null);
        try {
          const confirmed = await persistVoicePreference(field, value);
          if (!aliveRef.current) return true;
          const nextPrefs = { ...latestPrefsRef.current, [field]: confirmed };
          latestPrefsRef.current = nextPrefs;
          setPreferences(nextPrefs);
          return true;
        } catch (err) {
          if (!aliveRef.current) return false;
          setError(err instanceof Error ? err.message : String(err));
          return false;
        } finally {
          if (aliveRef.current) setSavingField((prev) => (prev === field ? null : prev));
        }
      };
      const operation = writeQueueRef.current.then(run, run);
      writeQueueRef.current = operation;
      return operation;
    },
    [],
  );

  const recordDictation = useCallback(
    async (entry: Omit<VoiceRecentRecording, "id" | "timestamp">) => {
      const trimmed = entry.text.trim();
      if (!trimmed) return;
      const item: VoiceRecentRecording = {
        id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: new Date().toISOString(),
        engine: entry.engine,
        language: normalizeVoiceLanguage(entry.language),
        text: trimmed.slice(0, 16384),
        durationMs: Math.max(0, Math.min(120000, Math.round(entry.durationMs))),
      };
      const next = [item, ...latestPrefsRef.current.recentRecordings].slice(0, 20);
      await updatePreference("recentRecordings", next);
    },
    [updatePreference],
  );

  const clearRecordings = useCallback(async () => {
    await updatePreference("recentRecordings", []);
  }, [updatePreference]);

  return {
    preferences,
    ready,
    savingField,
    error,
    updatePreference,
    recordDictation,
    clearRecordings,
    reload,
  };
}
