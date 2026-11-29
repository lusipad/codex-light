//! Native Windows voice capture (WinMM 16kHz/16-bit/Mono PCM WAV), local offline
//! `whisper.cpp` CLI transcription, OpenAI Audio API transcription over System32
//! `curl.exe` private stdin config, and honest OpenAI Realtime session gating.
//!
//! Zero new Cargo crates are used, and no model weights are bundled in the installer.

use crate::{
    state::{
        codex_home_dir, VOICE_DICTATION_ENGINE_KEY, VOICE_LANGUAGE_KEY, VOICE_MICROPHONE_ID_KEY,
        VOICE_PLAY_SOUNDS_KEY, VOICE_WHISPER_CLI_PATH_KEY, VOICE_WHISPER_MODEL_PATH_KEY,
    },
    AppState,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    fs,
    io::{Read, Write},
    path::{Component, Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex, OnceLock,
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager, State};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

pub const SAMPLE_RATE: u32 = 16_000;
pub const CHANNELS: u16 = 1;
pub const BITS_PER_SAMPLE: u16 = 16;
pub const BYTES_PER_SECOND: usize =
    (SAMPLE_RATE as usize) * (CHANNELS as usize) * ((BITS_PER_SAMPLE as usize) / 8);
pub const MAX_RECORDING_SECONDS: u64 = 120;
pub const MAX_RECORDING_BYTES: usize = BYTES_PER_SECOND * (MAX_RECORDING_SECONDS as usize);
pub const SYSTEM_DEFAULT_MIC_ID: &str = "system-default";

const MAX_WAV_INPUT_BYTES: u64 = 25 * 1024 * 1024;
const WHISPER_TIMEOUT_SECS: u64 = 60;
const CURL_TIMEOUT_SECS: u64 = 45;
const MAX_CURL_RESPONSE_BYTES: u64 = 2 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VoiceMicrophone {
    pub id: String,
    pub name: String,
    pub is_default: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceCapabilities {
    pub microphones: Vec<VoiceMicrophone>,
    pub whisper_ready: bool,
    pub whisper_cli_path: Option<String>,
    pub whisper_model_path: Option<String>,
    pub whisper_default_dir: String,
    pub has_open_ai_api_key: bool,
    pub realtime_eligible: bool,
    pub recording_active: bool,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct RecordingStartRequest {
    pub microphone_id: Option<String>,
    pub play_sounds: Option<bool>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct TranscribeRequest {
    pub engine: Option<String>,
    pub language: Option<String>,
    pub whisper_cli_path: Option<String>,
    pub whisper_model_path: Option<String>,
    pub expected_model_sha256: Option<String>,
    pub play_sounds: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TranscribeWavFileRequest {
    pub wav_path: String,
    pub engine: Option<String>,
    pub language: Option<String>,
    pub whisper_cli_path: Option<String>,
    pub whisper_model_path: Option<String>,
    pub expected_model_sha256: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TranscriptionResult {
    pub text: String,
    pub engine: String,
    pub language: String,
    pub duration_ms: u64,
    pub truncated: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifyWhisperRequest {
    pub cli_path: Option<String>,
    pub model_path: String,
    pub expected_sha256: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WhisperVerificationResult {
    pub cli_valid: bool,
    pub cli_path: Option<String>,
    pub model_valid: bool,
    pub model_path: String,
    pub model_size_bytes: u64,
    pub sha256: String,
    pub message: String,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct RealtimeCheckRequest {
    pub create_session: Option<bool>,
    pub model: Option<String>,
    pub voice: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RealtimeCheckResult {
    pub eligible: bool,
    pub has_api_key: bool,
    pub session_ready: bool,
    pub model: Option<String>,
    pub expires_at: Option<u64>,
    pub message: String,
}

struct CapturedAudio {
    pcm: Vec<u8>,
    duration_ms: u64,
    truncated: bool,
}

struct ActiveRecording {
    stop_flag: Arc<AtomicBool>,
    wake_event: Arc<Mutex<Option<isize>>>,
    device_name: String,
    handle: Option<JoinHandle<Result<CapturedAudio, String>>>,
}

impl ActiveRecording {
    fn signal_stop(&self) {
        self.stop_flag.store(true, Ordering::SeqCst);
        #[cfg(windows)]
        if let Ok(guard) = self.wake_event.lock() {
            if let Some(raw_handle) = *guard {
                winmm::signal_event(raw_handle);
            }
        }
    }

    fn finish(mut self) -> Result<CapturedAudio, String> {
        self.signal_stop();
        let Some(handle) = self.handle.take() else {
            return Err("录音会话已结束。".to_string());
        };
        handle
            .join()
            .map_err(|_| "录音后台线程异常终止。".to_string())?
    }
}

impl Drop for ActiveRecording {
    fn drop(&mut self) {
        self.signal_stop();
        if let Some(handle) = self.handle.take() {
            let _ = handle.join();
        }
    }
}

/// Managed Tauri state enforcing single-flight recording and deterministic device release on exit.
#[derive(Default)]
pub struct VoiceState {
    active: Mutex<Option<ActiveRecording>>,
}

impl VoiceState {
    pub fn is_recording(&self) -> bool {
        self.active
            .lock()
            .map(|guard| guard.is_some())
            .unwrap_or(false)
    }

    /// Synchronously stops and releases any active microphone capture (e.g. on main window close/exit).
    pub fn destroy_voice_recording(&self) {
        if let Ok(mut guard) = self.active.lock() {
            if let Some(recording) = guard.take() {
                drop(recording);
            }
        }
    }
}

/// RAII temporary WAV file guaranteed to be removed on success, failure, timeout, or drop.
struct TempWavFile {
    path: PathBuf,
}

impl TempWavFile {
    fn create(root: &Path, wav_bytes: &[u8]) -> Result<Self, String> {
        fs::create_dir_all(root).map_err(|e| format!("无法创建语音缓存目录：{e}"))?;
        if is_reparse_or_symlink(root)? {
            return Err("语音缓存目录不能为符号链接。".to_string());
        }
        let file_path = root.join(format!("codex-voice-{}.wav", uuid::Uuid::new_v4()));
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&file_path)
            .map_err(|e| format!("无法创建临时 WAV 文件：{e}"))?;
        if let Err(err) = file.write_all(wav_bytes).and_then(|_| file.flush()) {
            drop(file);
            let _ = fs::remove_file(&file_path);
            return Err(format!("写入临时 WAV 文件失败：{err}"));
        }
        Ok(Self { path: file_path })
    }

    fn path(&self) -> &Path {
        &self.path
    }
}

impl Drop for TempWavFile {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.path);
    }
}

fn is_reparse_or_symlink(path: &Path) -> Result<bool, String> {
    let meta = fs::symlink_metadata(path).map_err(|e| format!("无法检查路径元数据：{e}"))?;
    if meta.file_type().is_symlink() {
        return Ok(true);
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if meta.file_attributes() & 0x400 != 0 {
            return Ok(true);
        }
    }
    Ok(false)
}

fn strip_verbatim_prefix(path: &Path) -> PathBuf {
    let raw = path.to_string_lossy();
    if let Some(stripped) = raw.strip_prefix(r"\\?\") {
        PathBuf::from(stripped)
    } else {
        path.to_path_buf()
    }
}

/// Validates a user-provided local file path against traversal, control characters,
/// symlinks/reparse points, and non-regular files.
pub fn validate_regular_local_file(raw: &str, label: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(format!("请提供有效的{label}路径。"));
    }
    if trimmed.len() > 1024 || trimmed.chars().any(char::is_control) {
        return Err(format!("{label}路径无效或包含非法字符。"));
    }
    let candidate = Path::new(trimmed);
    if candidate
        .components()
        .any(|part| matches!(part, Component::ParentDir))
    {
        return Err(format!("{label}路径不允许包含相对父目录跳转（..）。"));
    }
    let meta = fs::symlink_metadata(candidate)
        .map_err(|_| format!("找不到{label}文件：{trimmed}"))?;
    if meta.file_type().is_symlink() {
        return Err(format!("{label}不能是符号链接。"));
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if meta.file_attributes() & 0x400 != 0 {
            return Err(format!("{label}不能是重解析点或符号链接。"));
        }
    }
    if !meta.file_type().is_file() {
        return Err(format!("{label}必须是普通文件。"));
    }
    if meta.len() == 0 {
        return Err(format!("{label}文件为空。"));
    }
    let canonical = fs::canonicalize(candidate).map_err(|e| format!("无法解析{label}路径：{e}"))?;
    Ok(strip_verbatim_prefix(&canonical))
}

/// Encodes 16kHz / 16-bit / Mono PCM samples into a standard 44-byte RIFF/WAVE payload.
pub fn encode_pcm16_mono_wav(pcm: &[u8]) -> Result<Vec<u8>, String> {
    if pcm.is_empty() {
        return Err("未录到有效语音数据。".to_string());
    }
    if pcm.len() > MAX_RECORDING_BYTES {
        return Err(format!(
            "录音超出最长时长限制（{} 秒）。",
            MAX_RECORDING_SECONDS
        ));
    }
    if pcm.len() % 2 != 0 {
        return Err("16-bit PCM 音频字节长度必须为偶数。".to_string());
    }
    let data_size = u32::try_from(pcm.len()).map_err(|_| "音频数据大小超出 WAV 上限。".to_string())?;
    let riff_size = 36u32
        .checked_add(data_size)
        .ok_or_else(|| "音频数据大小超出 WAV 上限。".to_string())?;
    let byte_rate = SAMPLE_RATE * u32::from(CHANNELS) * u32::from(BITS_PER_SAMPLE / 8);
    let block_align = CHANNELS * (BITS_PER_SAMPLE / 8);

    let mut out = Vec::with_capacity(44 + pcm.len());
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&riff_size.to_le_bytes());
    out.extend_from_slice(b"WAVE");
    out.extend_from_slice(b"fmt ");
    out.extend_from_slice(&16u32.to_le_bytes()); // PCM fmt chunk size
    out.extend_from_slice(&1u16.to_le_bytes()); // WAVE_FORMAT_PCM
    out.extend_from_slice(&CHANNELS.to_le_bytes());
    out.extend_from_slice(&SAMPLE_RATE.to_le_bytes());
    out.extend_from_slice(&byte_rate.to_le_bytes());
    out.extend_from_slice(&block_align.to_le_bytes());
    out.extend_from_slice(&BITS_PER_SAMPLE.to_le_bytes());
    out.extend_from_slice(b"data");
    out.extend_from_slice(&data_size.to_le_bytes());
    out.extend_from_slice(pcm);
    Ok(out)
}

pub fn validate_wav_bytes(bytes: &[u8]) -> Result<(), String> {
    if bytes.len() < 44 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WAVE" {
        return Err("音频文件不是有效的 RIFF/WAVE 格式。".to_string());
    }
    Ok(())
}

/// Streaming FIPS-180-4 SHA-256 over a file (64KB buffer, suitable for large `.bin` whisper models).
pub fn sha256_file(path: &Path) -> Result<(String, u64), String> {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
        0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
        0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
        0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
        0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
        0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
        0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
        0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
        0xc67178f2,
    ];
    let mut hash: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
        0x5be0cd19,
    ];
    let compress = |hash: &mut [u32; 8], block: &[u8; 64]| {
        let mut w = [0u32; 64];
        for (i, word) in block.chunks_exact(4).enumerate() {
            w[i] = u32::from_be_bytes([word[0], word[1], word[2], word[3]]);
        }
        for i in 16..64 {
            let x = w[i - 15];
            let y = w[i - 2];
            let s0 = x.rotate_right(7) ^ x.rotate_right(18) ^ (x >> 3);
            let s1 = y.rotate_right(17) ^ y.rotate_right(19) ^ (y >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }
        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = *hash;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let t1 = h
                .wrapping_add(s1)
                .wrapping_add((e & f) ^ (!e & g))
                .wrapping_add(K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let t2 = s0.wrapping_add((a & b) ^ (a & c) ^ (b & c));
            h = g;
            g = f;
            f = e;
            e = d.wrapping_add(t1);
            d = c;
            c = b;
            b = a;
            a = t1.wrapping_add(t2);
        }
        for (slot, value) in hash.iter_mut().zip([a, b, c, d, e, f, g, h]) {
            *slot = slot.wrapping_add(value);
        }
    };

    let mut file = fs::File::open(path).map_err(|e| format!("无法打开模型文件校验哈希：{e}"))?;
    let mut total_len: u64 = 0;
    let mut pending = [0u8; 64];
    let mut pending_len = 0usize;
    let mut buf = [0u8; 65_536];
    loop {
        let read = file
            .read(&mut buf)
            .map_err(|e| format!("读取模型文件失败：{e}"))?;
        if read == 0 {
            break;
        }
        total_len = total_len.saturating_add(read as u64);
        let mut slice = &buf[..read];
        if pending_len > 0 {
            let take = (64 - pending_len).min(slice.len());
            pending[pending_len..pending_len + take].copy_from_slice(&slice[..take]);
            pending_len += take;
            slice = &slice[take..];
            if pending_len == 64 {
                compress(&mut hash, &pending);
                pending_len = 0;
            }
        }
        let chunks = slice.chunks_exact(64);
        let rem = chunks.remainder();
        for chunk in chunks {
            let block: &[u8; 64] = chunk.try_into().unwrap();
            compress(&mut hash, block);
        }
        if !rem.is_empty() {
            pending[..rem.len()].copy_from_slice(rem);
            pending_len = rem.len();
        }
    }
    let mut tail = Vec::with_capacity(128);
    tail.extend_from_slice(&pending[..pending_len]);
    tail.push(0x80);
    while tail.len() % 64 != 56 {
        tail.push(0);
    }
    tail.extend_from_slice(&(total_len.wrapping_mul(8)).to_be_bytes());
    for chunk in tail.chunks_exact(64) {
        let block: &[u8; 64] = chunk.try_into().unwrap();
        compress(&mut hash, block);
    }
    let digest: String = hash.iter().map(|word| format!("{word:08x}")).collect();
    Ok((digest, total_len))
}

fn verify_expected_sha256(actual: &str, expected: Option<&str>) -> Result<(), String> {
    let Some(expected) = expected.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(());
    };
    if expected.len() != 64 || !expected.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("期望的 SHA-256 摘要格式无效（需为 64 位十六进制字符）。".to_string());
    }
    if !actual.eq_ignore_ascii_case(expected) {
        return Err(format!(
            "模型 SHA-256 校验失败：期望 {expected}，实际 {actual}（文件可能已损坏或被篡改）。"
        ));
    }
    Ok(())
}

#[cfg(windows)]
fn synthesize_chime_wav(freq_hz: f32, duration_ms: u32) -> Vec<u8> {
    let sample_count = ((SAMPLE_RATE as u64 * u64::from(duration_ms)) / 1000) as usize;
    let mut pcm = Vec::with_capacity(sample_count * 2);
    for i in 0..sample_count {
        let t = i as f32 / SAMPLE_RATE as f32;
        let progress = i as f32 / sample_count.max(1) as f32;
        // Smooth fade-in and fade-out envelope to avoid clicks.
        let env = (progress * 10.0).min(1.0) * ((1.0 - progress) * 5.0).min(1.0);
        let sample = (2.0 * std::f32::consts::PI * freq_hz * t).sin() * env * 0.18;
        let pcm_i16 = (sample * i16::MAX as f32) as i16;
        pcm.extend_from_slice(&pcm_i16.to_le_bytes());
    }
    encode_pcm16_mono_wav(&pcm).unwrap_or_default()
}

fn play_voice_cue(start: bool) {
    #[cfg(windows)]
    {
        static START_WAV: OnceLock<Vec<u8>> = OnceLock::new();
        static STOP_WAV: OnceLock<Vec<u8>> = OnceLock::new();
        let bytes = if start {
            START_WAV.get_or_init(|| synthesize_chime_wav(660.0, 65))
        } else {
            STOP_WAV.get_or_init(|| synthesize_chime_wav(440.0, 75))
        };
        if !bytes.is_empty() {
            winmm::play_memory_wav_async(bytes);
        }
    }
    #[cfg(not(windows))]
    {
        let _ = start;
    }
}

fn read_openai_api_key() -> Option<String> {
    let raw = std::env::var("OPENAI_API_KEY").ok()?;
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 512 || trimmed.chars().any(char::is_control) {
        return None;
    }
    Some(trimmed.to_string())
}

fn read_env_proxy_url() -> Option<String> {
    for name in ["HTTPS_PROXY", "https_proxy", "ALL_PROXY", "all_proxy"] {
        if let Ok(raw) = std::env::var(name) {
            let trimmed = raw.trim();
            if !trimmed.is_empty()
                && trimmed.len() <= 512
                && !trimmed.chars().any(|c| c.is_control() || c.is_whitespace())
                && (trimmed.starts_with("http://")
                    || trimmed.starts_with("https://")
                    || trimmed.starts_with("socks5://")
                    || trimmed.starts_with("socks5h://"))
            {
                return Some(trimmed.to_string());
            }
        }
    }
    None
}

fn curl_quote(value: &str) -> Result<String, String> {
    if value.chars().any(char::is_control) {
        return Err("HTTP 请求配置包含非法控制字符。".to_string());
    }
    let mut quoted = String::with_capacity(value.len() + 2);
    quoted.push('"');
    for ch in value.chars() {
        match ch {
            '\\' => quoted.push_str("\\\\"),
            '"' => quoted.push_str("\\\""),
            other => quoted.push(other),
        }
    }
    quoted.push('"');
    Ok(quoted)
}

fn normalize_language_code(language: Option<&str>) -> String {
    let raw = language.unwrap_or("auto").trim();
    if raw.is_empty() || raw.eq_ignore_ascii_case("auto") {
        return "auto".to_string();
    }
    let primary = raw.split('-').next().unwrap_or("").trim();
    if (2..=3).contains(&primary.len()) && primary.bytes().all(|b| b.is_ascii_alphabetic()) {
        primary.to_ascii_lowercase()
    } else {
        "auto".to_string()
    }
}

fn build_openai_transcription_curl_config(
    api_key: &str,
    wav_path: &Path,
    model: &str,
    language: &str,
    proxy: Option<&str>,
) -> Result<String, String> {
    let wav_str = wav_path
        .to_str()
        .ok_or_else(|| "临时 WAV 路径不是合法的 UTF-8。".to_string())?;
    let mut cfg = String::new();
    cfg.push_str("url = \"https://api.openai.com/v1/audio/transcriptions\"\n");
    cfg.push_str(&format!(
        "header = {}\n",
        curl_quote(&format!("Authorization: Bearer {api_key}"))?
    ));
    cfg.push_str(&format!("form = {}\n", curl_quote(&format!("file=@{wav_str}"))?));
    cfg.push_str(&format!("form = {}\n", curl_quote(&format!("model={model}"))?));
    if language != "auto" {
        cfg.push_str(&format!(
            "form = {}\n",
            curl_quote(&format!("language={language}"))?
        ));
    }
    if let Some(proxy_url) = proxy {
        cfg.push_str(&format!("proxy = {}\n", curl_quote(proxy_url)?));
    }
    Ok(cfg)
}

fn build_openai_realtime_curl_config(
    api_key: &str,
    body_json: &str,
    proxy: Option<&str>,
) -> Result<String, String> {
    let mut cfg = String::new();
    cfg.push_str("url = \"https://api.openai.com/v1/realtime/sessions\"\n");
    cfg.push_str(&format!(
        "header = {}\n",
        curl_quote(&format!("Authorization: Bearer {api_key}"))?
    ));
    cfg.push_str("header = \"Content-Type: application/json\"\n");
    cfg.push_str(&format!("data-raw = {}\n", curl_quote(body_json)?));
    if let Some(proxy_url) = proxy {
        cfg.push_str(&format!("proxy = {}\n", curl_quote(proxy_url)?));
    }
    Ok(cfg)
}

fn system_curl_executable() -> PathBuf {
    #[cfg(windows)]
    {
        PathBuf::from(std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into()))
            .join("System32")
            .join("curl.exe")
    }
    #[cfg(not(windows))]
    {
        PathBuf::from("/usr/bin/curl")
    }
}

async fn run_system_curl(config_stdin: String) -> Result<(u16, String), String> {
    let mut command = tokio::process::Command::new(system_curl_executable());
    command
        .args([
            "-q",
            "--config",
            "-",
            "--silent",
            "--show-error",
            "--request",
            "POST",
            "--proto",
            "=https",
            "--proto-redir",
            "=https",
            "--max-redirs",
            "0",
            "--connect-timeout",
            "15",
            "--max-time",
            &CURL_TIMEOUT_SECS.to_string(),
            "--write-out",
            "\n%{http_code}",
        ])
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .env_remove("SSLKEYLOGFILE")
        .kill_on_drop(true);
    #[cfg(windows)]
    command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW

    let mut child = command
        .spawn()
        .map_err(|_| "无法启动系统 curl.exe 执行网络请求。".to_string())?;
    let mut stdin = child
        .stdin
        .take()
        .ok_or_else(|| "无法写入 curl 配置管道。".to_string())?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "无法读取 curl 输出管道。".to_string())?;

    let io_future = async {
        stdin
            .write_all(config_stdin.as_bytes())
            .await
            .map_err(|_| "向 curl 写入配置失败。".to_string())?;
        let _ = stdin.shutdown().await;
        drop(stdin);
        let mut raw = Vec::new();
        stdout
            .take(MAX_CURL_RESPONSE_BYTES + 1)
            .read_to_end(&mut raw)
            .await
            .map_err(|_| "读取 curl 响应失败。".to_string())?;
        if raw.len() as u64 > MAX_CURL_RESPONSE_BYTES {
            return Err("服务响应超出大小限制。".to_string());
        }
        let status = child
            .wait()
            .await
            .map_err(|_| "等待 curl 退出失败。".to_string())?;
        if !status.success() {
            return Err(format!(
                "网络请求失败（curl 退出码 {}）。",
                status.code().unwrap_or(-1)
            ));
        }
        Ok(raw)
    };

    let raw = tokio::time::timeout(Duration::from_secs(CURL_TIMEOUT_SECS + 5), io_future)
        .await
        .map_err(|_| "OpenAI 语音请求超时。".to_string())??;
    let text = String::from_utf8(raw).map_err(|_| "OpenAI 服务返回了无效 UTF-8 响应。".to_string())?;
    let (body, code_str) = text
        .rsplit_once('\n')
        .ok_or_else(|| "无法解析 HTTP 状态码。".to_string())?;
    let http_status: u16 = code_str
        .trim()
        .parse()
        .map_err(|_| "无法解析 HTTP 状态码。".to_string())?;
    Ok((http_status, body.trim().to_string()))
}

fn default_whisper_dir() -> PathBuf {
    codex_home_dir().join("voice").join("whisper")
}

fn resolve_default_whisper_paths() -> (Option<PathBuf>, Option<PathBuf>) {
    let dir = default_whisper_dir();
    let cli = [
        dir.join("whisper-cli.exe"),
        dir.join("main.exe"),
        dir.join("whisper-cli"),
    ]
    .into_iter()
    .find(|candidate| {
        candidate
            .to_str()
            .and_then(|s| validate_regular_local_file(s, "Whisper CLI").ok())
            .is_some()
    });
    let model = fs::read_dir(&dir)
        .ok()
        .into_iter()
        .flatten()
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .find(|path| {
            path.extension()
                .and_then(|ext| ext.to_str())
                .is_some_and(|ext| ext.eq_ignore_ascii_case("bin"))
                && path
                    .to_str()
                    .and_then(|s| validate_regular_local_file(s, "Whisper 模型").ok())
                    .is_some()
        });
    (cli, model)
}

fn resolve_whisper_paths(
    configured_cli: Option<&str>,
    configured_model: Option<&str>,
) -> Result<(PathBuf, PathBuf), String> {
    let (default_cli, default_model) = resolve_default_whisper_paths();
    let cli_path = match configured_cli.map(str::trim).filter(|s| !s.is_empty()) {
        Some(raw) => validate_regular_local_file(raw, "Whisper CLI")?,
        None => default_cli.ok_or_else(|| {
            format!(
                "未配置本地 whisper-cli.exe 路径，且默认目录 {} 下未找到可执行文件。",
                default_whisper_dir().display()
            )
        })?,
    };
    let model_path = match configured_model.map(str::trim).filter(|s| !s.is_empty()) {
        Some(raw) => validate_regular_local_file(raw, "Whisper 模型")?,
        None => default_model.ok_or_else(|| {
            format!(
                "未配置本地 Whisper .bin 模型路径，且默认目录 {} 下未找到模型文件。",
                default_whisper_dir().display()
            )
        })?,
    };
    Ok((cli_path, model_path))
}

async fn transcribe_with_whisper_local_impl(
    cli_path: &Path,
    model_path: &Path,
    wav_path: &Path,
    language: &str,
    expected_sha256: Option<&str>,
) -> Result<String, String> {
    if let Some(expected) = expected_sha256.map(str::trim).filter(|s| !s.is_empty()) {
        let model_clone = model_path.to_path_buf();
        let expected_owned = expected.to_string();
        tokio::task::spawn_blocking(move || {
            let (digest, _) = sha256_file(&model_clone)?;
            verify_expected_sha256(&digest, Some(&expected_owned))
        })
        .await
        .map_err(|e| format!("模型哈希校验任务失败：{e}"))??;
    }

    let model_arg = model_path
        .to_str()
        .ok_or_else(|| "模型路径包含无效 UTF-8。".to_string())?;
    let wav_arg = wav_path
        .to_str()
        .ok_or_else(|| "音频路径包含无效 UTF-8。".to_string())?;

    let mut command = tokio::process::Command::new(cli_path);
    command
        .args([
            "-m",
            model_arg,
            "-f",
            wav_arg,
            "-l",
            language,
            "-nt",
            "--no-prints",
        ])
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .kill_on_drop(true);
    #[cfg(windows)]
    command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW

    let output = tokio::time::timeout(
        Duration::from_secs(WHISPER_TIMEOUT_SECS),
        command.output(),
    )
    .await
    .map_err(|_| format!("本地 whisper-cli 转写超时（>{WHISPER_TIMEOUT_SECS}s）。"))?
    .map_err(|e| format!("启动本地 whisper-cli 失败：{e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let detail = stderr.trim();
        return Err(if detail.is_empty() {
            format!(
                "本地 whisper-cli 执行失败（退出码 {}）。",
                output.status.code().unwrap_or(-1)
            )
        } else {
            format!("本地 whisper-cli 执行失败：{detail}")
        });
    }
    let raw_text = String::from_utf8_lossy(&output.stdout);
    let cleaned = raw_text
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.eq_ignore_ascii_case("[BLANK_AUDIO]"))
        .collect::<Vec<_>>()
        .join(" ");
    Ok(cleaned)
}

async fn transcribe_with_openai_api_impl(
    wav_path: &Path,
    language: &str,
) -> Result<String, String> {
    let Some(api_key) = read_openai_api_key() else {
        return Err(
            "未检测到宿主环境变量 OPENAI_API_KEY，无法调用 OpenAI 语音转写 API（ChatGPT 登录令牌不适用于 Audio API）。"
                .to_string(),
        );
    };
    let proxy = match read_env_proxy_url() {
        Some(url) => Some(url),
        None => crate::chatgpt_service::resolve_windows_proxy_for_url(
            "https://api.openai.com/v1/audio/transcriptions",
        )
        .await,
    };
    let config = build_openai_transcription_curl_config(
        &api_key,
        wav_path,
        "gpt-4o-mini-transcribe",
        language,
        proxy.as_deref(),
    )?;
    let (status, body) = run_system_curl(config).await?;
    if !(200..300).contains(&status) {
        let api_msg = serde_json::from_str::<Value>(&body)
            .ok()
            .and_then(|v| v["error"]["message"].as_str().map(str::to_owned));
        return Err(match api_msg {
            Some(msg) => format!("OpenAI 语音转写失败（HTTP {status}）：{msg}"),
            None => format!("OpenAI 语音转写失败（HTTP {status}）。"),
        });
    }
    let parsed: Value = serde_json::from_str(&body)
        .map_err(|_| "OpenAI 语音转写响应不是有效的 JSON。".to_string())?;
    Ok(parsed["text"].as_str().unwrap_or("").trim().to_string())
}

async fn run_transcription_pipeline(
    state: &AppState,
    wav_path: &Path,
    engine_override: Option<&str>,
    language_override: Option<&str>,
    cli_override: Option<&str>,
    model_override: Option<&str>,
    expected_sha256: Option<&str>,
    duration_ms: u64,
    truncated: bool,
) -> Result<TranscriptionResult, String> {
    let stored_engine = state.desktop_state.get_value(VOICE_DICTATION_ENGINE_KEY);
    let engine = engine_override
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .or_else(|| stored_engine.as_str())
        .unwrap_or("whisper-local");

    let stored_lang = state.desktop_state.get_value(VOICE_LANGUAGE_KEY);
    let language = normalize_language_code(language_override.or_else(|| stored_lang.as_str()));

    match engine {
        "whisper-local" => {
            let stored_cli = state.desktop_state.get_value(VOICE_WHISPER_CLI_PATH_KEY);
            let stored_model = state.desktop_state.get_value(VOICE_WHISPER_MODEL_PATH_KEY);
            let (cli_path, model_path) = resolve_whisper_paths(
                cli_override.or_else(|| stored_cli.as_str()),
                model_override.or_else(|| stored_model.as_str()),
            )?;
            let text = transcribe_with_whisper_local_impl(
                &cli_path,
                &model_path,
                wav_path,
                &language,
                expected_sha256,
            )
            .await?;
            Ok(TranscriptionResult {
                text,
                engine: "whisper-local".to_string(),
                language,
                duration_ms,
                truncated,
            })
        }
        "openai-api" => {
            let text = transcribe_with_openai_api_impl(wav_path, &language).await?;
            Ok(TranscriptionResult {
                text,
                engine: "openai-api".to_string(),
                language,
                duration_ms,
                truncated,
            })
        }
        "web-speech" => Err("当前听写引擎设为浏览器 Web Speech 回退，请直接在前端使用浏览器听写。".to_string()),
        _ => Err("不支持的语音听写引擎。".to_string()),
    }
}

/// Enumerate real host audio input devices, local Whisper readiness, and honest OpenAI Realtime gate.
#[tauri::command]
pub async fn voice_capabilities_get(
    state: State<'_, AppState>,
    voice: State<'_, VoiceState>,
) -> Result<VoiceCapabilities, String> {
    let stored_cli = state
        .desktop_state
        .get_value(VOICE_WHISPER_CLI_PATH_KEY)
        .as_str()
        .map(str::to_owned);
    let stored_model = state
        .desktop_state
        .get_value(VOICE_WHISPER_MODEL_PATH_KEY)
        .as_str()
        .map(str::to_owned);
    let recording_active = voice.is_recording();

    tokio::task::spawn_blocking(move || {
        let mut microphones = vec![VoiceMicrophone {
            id: SYSTEM_DEFAULT_MIC_ID.to_string(),
            name: "系统默认".to_string(),
            is_default: true,
        }];
        #[cfg(windows)]
        {
            for name in winmm::list_input_devices() {
                if !microphones.iter().any(|item| item.id == name) {
                    microphones.push(VoiceMicrophone {
                        id: name.clone(),
                        name,
                        is_default: false,
                    });
                }
            }
        }
        let resolved = resolve_whisper_paths(stored_cli.as_deref(), stored_model.as_deref()).ok();
        let has_key = read_openai_api_key().is_some();
        VoiceCapabilities {
            microphones,
            whisper_ready: resolved.is_some(),
            whisper_cli_path: resolved
                .as_ref()
                .map(|(cli, _)| cli.to_string_lossy().into_owned())
                .or(stored_cli.filter(|s| !s.trim().is_empty())),
            whisper_model_path: resolved
                .as_ref()
                .map(|(_, model)| model.to_string_lossy().into_owned())
                .or(stored_model.filter(|s| !s.trim().is_empty())),
            whisper_default_dir: default_whisper_dir().to_string_lossy().into_owned(),
            has_open_ai_api_key: has_key,
            realtime_eligible: has_key,
            recording_active,
        }
    })
    .await
    .map_err(|e| format!("读取语音设备能力失败：{e}"))
}

/// Start single-flight native 16kHz/16-bit/Mono PCM microphone recording (hard 120s cap).
#[tauri::command]
pub async fn voice_recording_start(
    state: State<'_, AppState>,
    voice: State<'_, VoiceState>,
    request: Option<RecordingStartRequest>,
) -> Result<Value, String> {
    let req = request.unwrap_or_default();
    let stored_mic = state
        .desktop_state
        .get_value(VOICE_MICROPHONE_ID_KEY)
        .as_str()
        .map(str::to_owned);
    let microphone_id = req
        .microphone_id
        .filter(|s| !s.trim().is_empty())
        .or(stored_mic)
        .unwrap_or_else(|| SYSTEM_DEFAULT_MIC_ID.to_string());
    let play_sounds = req.play_sounds.unwrap_or_else(|| {
        state
            .desktop_state
            .get_value(VOICE_PLAY_SOUNDS_KEY)
            .as_bool()
            .unwrap_or(true)
    });

    let mut guard = voice
        .active
        .lock()
        .map_err(|_| "语音录音状态锁不可用。".to_string())?;
    if guard.is_some() {
        return Err("已有正在进行的语音录音，请先停止当前录音。".to_string());
    }

    #[cfg(windows)]
    let recording = winmm::start_recording(&microphone_id)?;
    #[cfg(not(windows))]
    let recording: ActiveRecording = {
        let _ = &microphone_id;
        return Err("当前平台暂不支持 WinMM 原生录音。".to_string());
    };

    let device_name = recording.device_name.clone();
    *guard = Some(recording);
    drop(guard);

    if play_sounds {
        play_voice_cue(true);
    }

    Ok(json!({
        "recording": true,
        "deviceName": device_name,
        "sampleRate": SAMPLE_RATE,
        "maxDurationSec": MAX_RECORDING_SECONDS,
    }))
}

/// Stop active recording, wrap PCM into an RAII temporary WAV, and transcribe via selected engine.
#[tauri::command]
pub async fn voice_recording_stop_and_transcribe(
    app: AppHandle,
    state: State<'_, AppState>,
    voice: State<'_, VoiceState>,
    request: Option<TranscribeRequest>,
) -> Result<TranscriptionResult, String> {
    let req = request.unwrap_or_default();
    let play_sounds = req.play_sounds.unwrap_or_else(|| {
        state
            .desktop_state
            .get_value(VOICE_PLAY_SOUNDS_KEY)
            .as_bool()
            .unwrap_or(true)
    });

    let active = {
        let mut guard = voice
            .active
            .lock()
            .map_err(|_| "语音录音状态锁不可用。".to_string())?;
        guard
            .take()
            .ok_or_else(|| "当前没有正在进行的语音录音。".to_string())?
    };

    let captured = tokio::task::spawn_blocking(move || active.finish())
        .await
        .map_err(|e| format!("停止录音任务失败：{e}"))??;

    if play_sounds {
        play_voice_cue(false);
    }

    let wav_bytes = encode_pcm16_mono_wav(&captured.pcm)?;
    let cache_dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("无法获取缓存目录：{e}"))?
        .join("voice");
    let temp_wav = tokio::task::spawn_blocking(move || TempWavFile::create(&cache_dir, &wav_bytes))
        .await
        .map_err(|e| format!("保存临时录音失败：{e}"))??;

    let result = run_transcription_pipeline(
        &state,
        temp_wav.path(),
        req.engine.as_deref(),
        req.language.as_deref(),
        req.whisper_cli_path.as_deref(),
        req.whisper_model_path.as_deref(),
        req.expected_model_sha256.as_deref(),
        captured.duration_ms,
        captured.truncated,
    )
    .await;
    drop(temp_wav);
    result
}

/// Transcribe an existing regular local `.wav` file through the configured engine
/// (also used by isolated E2E verification with synthesized WAV + stub whisper-cli).
#[tauri::command]
pub async fn voice_transcribe_wav_file(
    state: State<'_, AppState>,
    request: TranscribeWavFileRequest,
) -> Result<TranscriptionResult, String> {
    let wav_path_raw = request.wav_path.clone();
    let (wav_path, duration_ms) = tokio::task::spawn_blocking(move || {
        let path = validate_regular_local_file(&wav_path_raw, "WAV 音频")?;
        let meta = fs::metadata(&path).map_err(|e| format!("无法读取 WAV 文件大小：{e}"))?;
        if meta.len() > MAX_WAV_INPUT_BYTES {
            return Err("WAV 文件超出 25MB 大小限制。".to_string());
        }
        let mut header = [0u8; 44];
        let mut file = fs::File::open(&path).map_err(|e| format!("无法打开 WAV 文件：{e}"))?;
        file.read_exact(&mut header)
            .map_err(|_| "WAV 文件头不完整（少于 44 字节）。".to_string())?;
        validate_wav_bytes(&header)?;
        let pcm_bytes = meta.len().saturating_sub(44);
        let duration_ms = (pcm_bytes.saturating_mul(1000)) / (BYTES_PER_SECOND as u64);
        Ok::<(PathBuf, u64), String>((path, duration_ms))
    })
    .await
    .map_err(|e| format!("校验 WAV 文件失败：{e}"))??;

    run_transcription_pipeline(
        &state,
        &wav_path,
        request.engine.as_deref(),
        request.language.as_deref(),
        request.whisper_cli_path.as_deref(),
        request.whisper_model_path.as_deref(),
        request.expected_model_sha256.as_deref(),
        duration_ms,
        false,
    )
    .await
}

/// Verify local `whisper.cpp` executable (optional) and `.bin` model file + SHA-256 digest.
#[tauri::command]
pub async fn voice_whisper_verify_model(
    request: VerifyWhisperRequest,
) -> Result<WhisperVerificationResult, String> {
    tokio::task::spawn_blocking(move || {
        let model_path = validate_regular_local_file(&request.model_path, "Whisper 模型")?;
        let (digest, size_bytes) = sha256_file(&model_path)?;
        verify_expected_sha256(&digest, request.expected_sha256.as_deref())?;

        let (cli_valid, resolved_cli) = match request
            .cli_path
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            Some(raw) => {
                let path = validate_regular_local_file(raw, "Whisper CLI")?;
                (true, Some(path.to_string_lossy().into_owned()))
            }
            None => {
                let (default_cli, _) = resolve_default_whisper_paths();
                (
                    default_cli.is_some(),
                    default_cli.map(|p| p.to_string_lossy().into_owned()),
                )
            }
        };

        let message = if cli_valid {
            format!("模型与 Whisper CLI 校验通过（SHA-256 前缀 {}）。", &digest[..12])
        } else {
            format!(
                "模型校验通过（SHA-256 前缀 {}），但尚未检测到有效的 whisper-cli 可执行文件。",
                &digest[..12]
            )
        };
        Ok(WhisperVerificationResult {
            cli_valid,
            cli_path: resolved_cli,
            model_valid: true,
            model_path: model_path.to_string_lossy().into_owned(),
            model_size_bytes: size_bytes,
            sha256: digest,
            message,
        })
    })
    .await
    .map_err(|e| format!("模型校验失败：{e}"))?
}

/// Honest OpenAI Realtime API eligibility gate & optional ephemeral session check.
/// Never sends HTTP requests when `OPENAI_API_KEY` is absent, and never impersonates
/// the private ChatGPT voice gateway.
#[tauri::command]
pub async fn voice_realtime_session_check(
    request: Option<RealtimeCheckRequest>,
) -> Result<RealtimeCheckResult, String> {
    let req = request.unwrap_or_default();
    let Some(api_key) = read_openai_api_key() else {
        return Ok(RealtimeCheckResult {
            eligible: false,
            has_api_key: false,
            session_ready: false,
            model: None,
            expires_at: None,
            message: "未检测到宿主环境变量 OPENAI_API_KEY，无法启用 OpenAI Realtime 实时语音（不会冒充 ChatGPT 私有实时语音网关）。".to_string(),
        });
    };

    let model = req
        .model
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 64 && !s.chars().any(char::is_control))
        .unwrap_or("gpt-4o-realtime-preview")
        .to_string();

    if req.create_session != Some(true) {
        return Ok(RealtimeCheckResult {
            eligible: true,
            has_api_key: true,
            session_ready: false,
            model: Some(model),
            expires_at: None,
            message: "已检测到宿主 OPENAI_API_KEY，可点击检测 OpenAI Realtime 会话签发。".to_string(),
        });
    }

    let voice = req
        .voice
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 32 && s.bytes().all(|b| b.is_ascii_alphanumeric()))
        .unwrap_or("alloy");
    let body = json!({ "model": model, "voice": voice }).to_string();
    let proxy = match read_env_proxy_url() {
        Some(url) => Some(url),
        None => crate::chatgpt_service::resolve_windows_proxy_for_url(
            "https://api.openai.com/v1/realtime/sessions",
        )
        .await,
    };
    let config = build_openai_realtime_curl_config(&api_key, &body, proxy.as_deref())?;
    let (status, response_body) = run_system_curl(config).await?;
    if !(200..300).contains(&status) {
        let api_msg = serde_json::from_str::<Value>(&response_body)
            .ok()
            .and_then(|v| v["error"]["message"].as_str().map(str::to_owned));
        return Ok(RealtimeCheckResult {
            eligible: true,
            has_api_key: true,
            session_ready: false,
            model: Some(model),
            expires_at: None,
            message: match api_msg {
                Some(msg) => format!("Realtime 会话签发失败（HTTP {status}）：{msg}"),
                None => format!("Realtime 会话签发失败（HTTP {status}）。"),
            },
        });
    }
    let parsed: Value = serde_json::from_str(&response_body)
        .map_err(|_| "Realtime 服务返回了无效的 JSON。".to_string())?;
    let has_secret = parsed["client_secret"]["value"]
        .as_str()
        .is_some_and(|v| !v.is_empty());
    let expires_at = parsed["client_secret"]["expires_at"].as_u64();
    Ok(RealtimeCheckResult {
        eligible: true,
        has_api_key: true,
        session_ready: has_secret,
        model: parsed["model"].as_str().map(str::to_owned).or(Some(model)),
        expires_at,
        message: if has_secret {
            "OpenAI Realtime 短期会话签发正常。".to_string()
        } else {
            "OpenAI Realtime 响应中未包含短期会话凭据。".to_string()
        },
    })
}

#[cfg(windows)]
mod winmm {
    use super::*;
    use std::{ffi::c_void, ptr::null_mut};

    const WAVE_MAPPER: u32 = u32::MAX;
    const WAVE_FORMAT_PCM: u16 = 1;
    const CALLBACK_EVENT: u32 = 0x0005_0000;
    const WHDR_DONE: u32 = 0x0000_0001;
    const SND_ASYNC: u32 = 0x0001;
    const SND_NODEFAULT: u32 = 0x0002;
    const SND_MEMORY: u32 = 0x0004;
    const CHUNK_BYTES: usize = 3_200; // 100ms at 16kHz 16-bit mono
    const BUFFER_COUNT: usize = 4;

    // Matches Windows SDK <mmsystem.h> (#include <pshpack1.h>) exact ABI layout.
    #[repr(C, packed)]
    pub(super) struct WaveFormatEx {
        w_format_tag: u16,
        n_channels: u16,
        n_samples_per_sec: u32,
        n_avg_bytes_per_sec: u32,
        n_block_align: u16,
        w_bits_per_sample: u16,
        cb_size: u16,
    }

    #[repr(C)]
    pub(super) struct WaveInCapsW {
        w_mid: u16,
        w_pid: u16,
        v_driver_version: u32,
        sz_pname: [u16; 32],
        dw_formats: u32,
        w_channels: u16,
        w_reserved1: u16,
    }

    #[repr(C)]
    pub(super) struct WaveHdr {
        lp_data: *mut u8,
        dw_buffer_length: u32,
        dw_bytes_recorded: u32,
        dw_user: usize,
        dw_flags: u32,
        dw_loops: u32,
        lp_next: *mut WaveHdr,
        reserved: usize,
    }

    #[link(name = "winmm")]
    unsafe extern "system" {
        fn waveInGetNumDevs() -> u32;
        fn waveInGetDevCapsW(u_device_id: usize, pwic: *mut WaveInCapsW, cbwic: u32) -> u32;
        fn waveInOpen(
            phwi: *mut *mut c_void,
            u_device_id: u32,
            pwfx: *const WaveFormatEx,
            dw_callback: usize,
            dw_instance: usize,
            fdw_open: u32,
        ) -> u32;
        fn waveInPrepareHeader(hwi: *mut c_void, pwh: *mut WaveHdr, cbwh: u32) -> u32;
        fn waveInUnprepareHeader(hwi: *mut c_void, pwh: *mut WaveHdr, cbwh: u32) -> u32;
        fn waveInAddBuffer(hwi: *mut c_void, pwh: *mut WaveHdr, cbwh: u32) -> u32;
        fn waveInStart(hwi: *mut c_void) -> u32;
        fn waveInStop(hwi: *mut c_void) -> u32;
        fn waveInReset(hwi: *mut c_void) -> u32;
        fn waveInClose(hwi: *mut c_void) -> u32;
        fn PlaySoundW(psz_sound: *const u16, hmod: *mut c_void, fdw_sound: u32) -> i32;
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn CreateEventW(
            attrs: *const c_void,
            manual_reset: i32,
            initial_state: i32,
            name: *const u16,
        ) -> *mut c_void;
        fn SetEvent(handle: *mut c_void) -> i32;
        fn WaitForSingleObject(handle: *mut c_void, milliseconds: u32) -> u32;
        fn CloseHandle(handle: *mut c_void) -> i32;
    }

    pub(super) fn signal_event(raw_handle: isize) {
        if raw_handle != 0 {
            unsafe {
                let _ = SetEvent(raw_handle as *mut c_void);
            }
        }
    }

    pub(super) fn play_memory_wav_async(wav_bytes: &'static [u8]) {
        unsafe {
            let _ = PlaySoundW(
                wav_bytes.as_ptr().cast::<u16>(),
                null_mut(),
                SND_MEMORY | SND_ASYNC | SND_NODEFAULT,
            );
        }
    }

    pub(super) fn list_input_devices() -> Vec<String> {
        let count = unsafe { waveInGetNumDevs() };
        let mut names = Vec::new();
        for idx in 0..count {
            let mut caps = WaveInCapsW {
                w_mid: 0,
                w_pid: 0,
                v_driver_version: 0,
                sz_pname: [0u16; 32],
                dw_formats: 0,
                w_channels: 0,
                w_reserved1: 0,
            };
            let res = unsafe {
                waveInGetDevCapsW(
                    idx as usize,
                    &mut caps,
                    std::mem::size_of::<WaveInCapsW>() as u32,
                )
            };
            if res == 0 {
                let end = caps
                    .sz_pname
                    .iter()
                    .position(|&ch| ch == 0)
                    .unwrap_or(caps.sz_pname.len());
                let name = String::from_utf16_lossy(&caps.sz_pname[..end])
                    .trim()
                    .to_string();
                if !name.is_empty() {
                    names.push(name);
                }
            }
        }
        names
    }

    fn resolve_device_id(microphone_id: &str) -> (u32, String) {
        if microphone_id == SYSTEM_DEFAULT_MIC_ID || microphone_id.trim().is_empty() {
            return (WAVE_MAPPER, "系统默认".to_string());
        }
        let devices = list_input_devices();
        for (idx, name) in devices.into_iter().enumerate() {
            if name == microphone_id {
                return (idx as u32, name);
            }
        }
        (WAVE_MAPPER, "系统默认".to_string())
    }

    pub(super) fn start_recording(microphone_id: &str) -> Result<ActiveRecording, String> {
        let (device_id, device_name) = resolve_device_id(microphone_id);
        let stop_flag = Arc::new(AtomicBool::new(false));
        let wake_event = Arc::new(Mutex::new(None));

        let (ready_tx, ready_rx) = std::sync::mpsc::channel::<Result<(), String>>();
        let thread_stop = Arc::clone(&stop_flag);
        let thread_event = Arc::clone(&wake_event);

        let handle = thread::Builder::new()
            .name("codex-voice-winmm".to_string())
            .spawn(move || {
                let event = unsafe { CreateEventW(std::ptr::null(), 0, 0, std::ptr::null()) };
                if event.is_null() {
                    let msg = "无法创建 WinMM 录音同步事件。".to_string();
                    let _ = ready_tx.send(Err(msg.clone()));
                    return Err(msg);
                }
                if let Ok(mut slot) = thread_event.lock() {
                    *slot = Some(event as isize);
                }
                let clear_and_close_event = || {
                    if let Ok(mut slot) = thread_event.lock() {
                        *slot = None;
                    }
                    unsafe {
                        let _ = CloseHandle(event);
                    }
                };

                let format = WaveFormatEx {
                    w_format_tag: WAVE_FORMAT_PCM,
                    n_channels: CHANNELS,
                    n_samples_per_sec: SAMPLE_RATE,
                    n_avg_bytes_per_sec: BYTES_PER_SECOND as u32,
                    n_block_align: CHANNELS * (BITS_PER_SAMPLE / 8),
                    w_bits_per_sample: BITS_PER_SAMPLE,
                    cb_size: 0,
                };
                let mut hwi: *mut c_void = null_mut();
                let open_rc = unsafe {
                    waveInOpen(
                        &mut hwi,
                        device_id,
                        &format,
                        event as usize,
                        0,
                        CALLBACK_EVENT,
                    )
                };
                if open_rc != 0 || hwi.is_null() {
                    clear_and_close_event();
                    let msg = format!("无法打开麦克风设备（WinMM 错误码 {open_rc}），请确认系统存在可用录音设备并已授权麦克风访问。");
                    let _ = ready_tx.send(Err(msg.clone()));
                    return Err(msg);
                }

                let mut buffers: Vec<Box<[u8; CHUNK_BYTES]>> = (0..BUFFER_COUNT)
                    .map(|_| Box::new([0u8; CHUNK_BYTES]))
                    .collect();
                let mut headers: Vec<Box<WaveHdr>> = buffers
                    .iter_mut()
                    .map(|buf| {
                        Box::new(WaveHdr {
                            lp_data: buf.as_mut_ptr(),
                            dw_buffer_length: CHUNK_BYTES as u32,
                            dw_bytes_recorded: 0,
                            dw_user: 0,
                            dw_flags: 0,
                            dw_loops: 0,
                            lp_next: null_mut(),
                            reserved: 0,
                        })
                    })
                    .collect();

                let hdr_size = std::mem::size_of::<WaveHdr>() as u32;
                let mut prepared_count = 0usize;
                for hdr in &mut headers {
                    let rc = unsafe { waveInPrepareHeader(hwi, &mut **hdr, hdr_size) };
                    if rc != 0 {
                        for prev in headers.iter_mut().take(prepared_count) {
                            unsafe {
                                let _ = waveInUnprepareHeader(hwi, &mut **prev, hdr_size);
                            }
                        }
                        unsafe {
                            let _ = waveInClose(hwi);
                        }
                        clear_and_close_event();
                        let msg = format!("准备音频缓冲区失败（WinMM 错误码 {rc}）。");
                        let _ = ready_tx.send(Err(msg.clone()));
                        return Err(msg);
                    }
                    prepared_count += 1;
                    let add_rc = unsafe { waveInAddBuffer(hwi, &mut **hdr, hdr_size) };
                    if add_rc != 0 {
                        unsafe {
                            let _ = waveInReset(hwi);
                        }
                        for prev in headers.iter_mut().take(prepared_count) {
                            unsafe {
                                let _ = waveInUnprepareHeader(hwi, &mut **prev, hdr_size);
                            }
                        }
                        unsafe {
                            let _ = waveInClose(hwi);
                        }
                        clear_and_close_event();
                        let msg = format!("加入音频缓冲区失败（WinMM 错误码 {add_rc}）。");
                        let _ = ready_tx.send(Err(msg.clone()));
                        return Err(msg);
                    }
                }

                let start_rc = unsafe { waveInStart(hwi) };
                if start_rc != 0 {
                    unsafe {
                        let _ = waveInReset(hwi);
                    }
                    for hdr in &mut headers {
                        unsafe {
                            let _ = waveInUnprepareHeader(hwi, &mut **hdr, hdr_size);
                        }
                    }
                    unsafe {
                        let _ = waveInClose(hwi);
                    }
                    clear_and_close_event();
                    let msg = format!("启动麦克风录音失败（WinMM 错误码 {start_rc}）。");
                    let _ = ready_tx.send(Err(msg.clone()));
                    return Err(msg);
                }

                let _ = ready_tx.send(Ok(()));
                let started = Instant::now();
                let mut pcm = Vec::<u8>::with_capacity(BYTES_PER_SECOND * 8);
                let mut truncated = false;

                while !thread_stop.load(Ordering::SeqCst) {
                    unsafe {
                        let _ = WaitForSingleObject(event, 40);
                    }
                    for (idx, hdr) in headers.iter_mut().enumerate() {
                        if (hdr.dw_flags & WHDR_DONE) != 0 {
                            let recorded = (hdr.dw_bytes_recorded as usize).min(CHUNK_BYTES);
                            if recorded > 0 {
                                let remaining = MAX_RECORDING_BYTES.saturating_sub(pcm.len());
                                let copy_len = recorded.min(remaining);
                                pcm.extend_from_slice(&buffers[idx][..copy_len]);
                                if copy_len < recorded || pcm.len() >= MAX_RECORDING_BYTES {
                                    truncated = true;
                                }
                            }
                            hdr.dw_bytes_recorded = 0;
                            if truncated || thread_stop.load(Ordering::SeqCst) {
                                break;
                            }
                            let _ = unsafe { waveInAddBuffer(hwi, &mut **hdr, hdr_size) };
                        }
                    }
                    if truncated || started.elapsed() >= Duration::from_secs(MAX_RECORDING_SECONDS) {
                        truncated = true;
                        break;
                    }
                }

                unsafe {
                    let _ = waveInStop(hwi);
                    let _ = waveInReset(hwi);
                }
                // Drain any partially filled buffers returned by waveInReset.
                for (idx, hdr) in headers.iter_mut().enumerate() {
                    let recorded = (hdr.dw_bytes_recorded as usize).min(CHUNK_BYTES);
                    if recorded > 0 && pcm.len() < MAX_RECORDING_BYTES {
                        let remaining = MAX_RECORDING_BYTES.saturating_sub(pcm.len());
                        let copy_len = recorded.min(remaining);
                        pcm.extend_from_slice(&buffers[idx][..copy_len]);
                        if copy_len < recorded {
                            truncated = true;
                        }
                    }
                    unsafe {
                        let _ = waveInUnprepareHeader(hwi, &mut **hdr, hdr_size);
                    }
                }
                unsafe {
                    let _ = waveInClose(hwi);
                }
                clear_and_close_event();

                let duration_ms = ((pcm.len() as u64).saturating_mul(1000)) / (BYTES_PER_SECOND as u64);
                Ok(CapturedAudio {
                    pcm,
                    duration_ms,
                    truncated,
                })
            })
            .map_err(|e| format!("无法启动录音线程：{e}"))?;

        match ready_rx.recv_timeout(Duration::from_secs(5)) {
            Ok(Ok(())) => Ok(ActiveRecording {
                stop_flag,
                wake_event,
                device_name,
                handle: Some(handle),
            }),
            Ok(Err(err)) => {
                let _ = handle.join();
                Err(err)
            }
            Err(_) => {
                stop_flag.store(true, Ordering::SeqCst);
                let _ = handle.join();
                Err("等待麦克风初始化超时。".to_string())
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex as StdMutex;

    static ENV_LOCK: StdMutex<()> = StdMutex::new(());

    #[test]
    fn wav_header_encodes_standard_16khz_mono_pcm_and_enforces_bounds() {
        let pcm = vec![0u8; 3200]; // 100ms silence
        let wav = encode_pcm16_mono_wav(&pcm).expect("100ms 16kHz mono PCM should encode");
        assert_eq!(wav.len(), 44 + 3200);
        assert_eq!(&wav[0..4], b"RIFF");
        assert_eq!(u32::from_le_bytes(wav[4..8].try_into().unwrap()), 36 + 3200);
        assert_eq!(&wav[8..12], b"WAVE");
        assert_eq!(&wav[12..16], b"fmt ");
        assert_eq!(u16::from_le_bytes(wav[20..22].try_into().unwrap()), 1); // PCM
        assert_eq!(u16::from_le_bytes(wav[22..24].try_into().unwrap()), 1); // Mono
        assert_eq!(u32::from_le_bytes(wav[24..28].try_into().unwrap()), 16_000);
        assert_eq!(u32::from_le_bytes(wav[28..32].try_into().unwrap()), 32_000);
        assert_eq!(u16::from_le_bytes(wav[32..34].try_into().unwrap()), 2);
        assert_eq!(u16::from_le_bytes(wav[34..36].try_into().unwrap()), 16);
        assert_eq!(&wav[36..40], b"data");
        assert_eq!(u32::from_le_bytes(wav[40..44].try_into().unwrap()), 3200);
        assert!(validate_wav_bytes(&wav).is_ok());

        // Reject empty, odd-byte, and >120s payloads.
        assert!(encode_pcm16_mono_wav(&[]).is_err());
        assert!(encode_pcm16_mono_wav(&[1, 2, 3]).is_err());
        let oversized = vec![0u8; MAX_RECORDING_BYTES + 2];
        assert!(encode_pcm16_mono_wav(&oversized).is_err());
    }

    #[cfg(windows)]
    #[test]
    fn winmm_struct_layouts_match_windows_sdk_abi() {
        assert_eq!(std::mem::size_of::<winmm::WaveFormatEx>(), 18);
        assert_eq!(std::mem::size_of::<winmm::WaveInCapsW>(), 80);
        #[cfg(target_pointer_width = "64")]
        assert_eq!(std::mem::size_of::<winmm::WaveHdr>(), 48);
    }

    #[test]
    fn streaming_sha256_matches_notification_audio_and_rejects_tampered_digest() {
        let dir = std::env::temp_dir().join(format!("codex-voice-sha-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&dir).unwrap();
        let file = dir.join("model.bin");
        let payload: Vec<u8> = (0..200_000u32).map(|i| (i % 251) as u8).collect();
        fs::write(&file, &payload).unwrap();

        let (digest, len) = sha256_file(&file).unwrap();
        assert_eq!(len, payload.len() as u64);
        assert_eq!(digest, crate::notification_audio::sha256(&payload));
        assert!(verify_expected_sha256(&digest, Some(&digest.to_ascii_uppercase())).is_ok());
        assert!(verify_expected_sha256(&digest, Some(&"0".repeat(64))).is_err());
        assert!(verify_expected_sha256(&digest, Some("not-a-sha")).is_err());

        let _ = fs::remove_file(&file);
        let _ = fs::remove_dir(&dir);
    }

    #[test]
    fn path_validation_rejects_traversal_directories_empty_files_and_control_chars() {
        let dir = std::env::temp_dir().join(format!("codex-voice-path-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&dir).unwrap();
        let empty = dir.join("empty.bin");
        fs::write(&empty, b"").unwrap();
        let valid = dir.join("valid.bin");
        fs::write(&valid, b"ok").unwrap();

        assert!(validate_regular_local_file("", "模型").is_err());
        assert!(validate_regular_local_file(r"C:\a\..\b.bin", "模型").is_err());
        assert!(validate_regular_local_file("C:\\bad\npath.bin", "模型").is_err());
        assert!(validate_regular_local_file(dir.to_str().unwrap(), "模型").is_err());
        assert!(validate_regular_local_file(empty.to_str().unwrap(), "模型").is_err());
        assert!(validate_regular_local_file(valid.to_str().unwrap(), "模型").is_ok());

        let _ = fs::remove_file(&empty);
        let _ = fs::remove_file(&valid);
        let _ = fs::remove_dir(&dir);
    }

    #[test]
    fn temp_wav_file_is_removed_automatically_on_drop() {
        let dir = std::env::temp_dir().join(format!("codex-voice-raii-{}", uuid::Uuid::new_v4()));
        let wav = encode_pcm16_mono_wav(&[0u8; 320]).unwrap();
        let created_path = {
            let temp = TempWavFile::create(&dir, &wav).unwrap();
            assert!(temp.path().is_file());
            temp.path().to_path_buf()
        };
        assert!(!created_path.exists(), "TempWavFile must remove WAV on drop");
        let _ = fs::remove_dir(&dir);
    }

    #[test]
    fn curl_config_keeps_bearer_token_in_private_stdin_and_escapes_paths() {
        let cfg = build_openai_transcription_curl_config(
            "sk-test-secret-123",
            Path::new(r"C:\Temp\voice capture.wav"),
            "gpt-4o-mini-transcribe",
            "zh",
            Some("http://127.0.0.1:7890"),
        )
        .unwrap();
        assert!(cfg.contains("header = \"Authorization: Bearer sk-test-secret-123\""));
        assert!(cfg.contains("form = \"file=@C:\\\\Temp\\\\voice capture.wav\""));
        assert!(cfg.contains("form = \"language=zh\""));
        assert!(cfg.contains("proxy = \"http://127.0.0.1:7890\""));
        assert!(build_openai_transcription_curl_config(
            "bad\nkey",
            Path::new(r"C:\Temp\a.wav"),
            "gpt-4o-mini-transcribe",
            "auto",
            None,
        )
        .is_err());
    }

    #[tokio::test]
    async fn openai_api_and_realtime_gate_reject_without_api_key_without_http() {
        let _guard = ENV_LOCK.lock().unwrap();
        let previous = std::env::var("OPENAI_API_KEY").ok();
        std::env::remove_var("OPENAI_API_KEY");

        let dir = std::env::temp_dir().join(format!("codex-voice-nokey-{}", uuid::Uuid::new_v4()));
        let wav = encode_pcm16_mono_wav(&[0u8; 320]).unwrap();
        let temp = TempWavFile::create(&dir, &wav).unwrap();
        let err = transcribe_with_openai_api_impl(temp.path(), "auto")
            .await
            .expect_err("missing OPENAI_API_KEY must fail locally without HTTP");
        assert!(err.contains("OPENAI_API_KEY"));

        let rt = voice_realtime_session_check(Some(RealtimeCheckRequest {
            create_session: Some(true),
            model: None,
            voice: None,
        }))
        .await
        .unwrap();
        assert!(!rt.eligible);
        assert!(!rt.has_api_key);
        assert!(!rt.session_ready);

        if let Some(value) = previous {
            std::env::set_var("OPENAI_API_KEY", value);
        }
        drop(temp);
        let _ = fs::remove_dir(&dir);
    }

    #[cfg(windows)]
    #[tokio::test]
    async fn whisper_local_transcribes_synthesized_wav_with_isolated_stub_cli() {
        let dir = std::env::temp_dir().join(format!("codex-voice-stub-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&dir).unwrap();
        let stub_cli = dir.join("whisper-cli-stub.cmd");
        fs::write(&stub_cli, "@echo off\r\necho Hello from isolated whisper stub\r\n").unwrap();
        let model = dir.join("ggml-stub.bin");
        fs::write(&model, b"stub-model-payload").unwrap();
        let wav = encode_pcm16_mono_wav(&[0u8; 3200]).unwrap();
        let temp = TempWavFile::create(&dir, &wav).unwrap();
        let (expected_sha, _) = sha256_file(&model).unwrap();

        let text = transcribe_with_whisper_local_impl(
            &stub_cli,
            &model,
            temp.path(),
            "zh",
            Some(&expected_sha),
        )
        .await
        .expect("stub whisper CLI should succeed");
        assert_eq!(text, "Hello from isolated whisper stub");

        let bad_sha_err = transcribe_with_whisper_local_impl(
            &stub_cli,
            &model,
            temp.path(),
            "zh",
            Some(&"f".repeat(64)),
        )
        .await
        .expect_err("tampered SHA-256 must block whisper execution");
        assert!(bad_sha_err.contains("SHA-256"));

        drop(temp);
        let _ = fs::remove_file(&stub_cli);
        let _ = fs::remove_file(&model);
        let _ = fs::remove_dir(&dir);
    }
}
