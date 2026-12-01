use crate::state::codex_home_dir;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::process::Stdio;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::State;
use tokio::process::Command as TokioCommand;
use tokio::task::JoinSet;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

pub const REMOTE_CONNECTIONS_FILENAME: &str = "codex-light-remote-connections.json";
pub const MIN_REQUIRED_CODEX_VERSION: &str = "0.141.0";
const SCHEMA_VERSION: u32 = 1;
const MAX_INCLUDE_DEPTH: usize = 32;
const SSH_G_TIMEOUT_SECS: u64 = 5;
const WSL_DISCOVERY_TIMEOUT_SECS: u64 = 4;
const PROBE_TIMEOUT_SECS: u64 = 12;

fn default_schema_version() -> u32 {
    SCHEMA_VERSION
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum RemoteConnectionState {
    Disconnected,
    Connecting,
    Connected,
    Restarting,
    Error,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum RemoteConnectionErrorCode {
    RemoteCodexNotFound,
    UpdateRequired,
    RestartRequired,
    LoginRequired,
    SshUnreachable,
    WslUnavailable,
    ConnectionFailed,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RemoteConnectionError {
    pub code: RemoteConnectionErrorCode,
    pub message: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub current_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min_required_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub installed_version: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RemoteHostRuntimeStatus {
    pub state: RemoteConnectionState,
    pub app_server_version: Option<String>,
    pub installed_codex_version: Option<String>,
    pub error: Option<RemoteConnectionError>,
}

impl RemoteHostRuntimeStatus {
    pub fn disconnected() -> Self {
        Self {
            state: RemoteConnectionState::Disconnected,
            app_server_version: None,
            installed_codex_version: None,
            error: None,
        }
    }

    pub fn connecting() -> Self {
        Self {
            state: RemoteConnectionState::Connecting,
            app_server_version: None,
            installed_codex_version: None,
            error: None,
        }
    }

    pub fn restarting() -> Self {
        Self {
            state: RemoteConnectionState::Restarting,
            app_server_version: None,
            installed_codex_version: None,
            error: None,
        }
    }

    pub fn error(
        code: RemoteConnectionErrorCode,
        message: impl Into<String>,
        current_version: Option<String>,
        min_required_version: Option<String>,
        installed_version: Option<String>,
    ) -> Self {
        Self {
            state: RemoteConnectionState::Error,
            app_server_version: None,
            installed_codex_version: current_version.clone().or(installed_version.clone()),
            error: Some(RemoteConnectionError {
                code,
                message: message.into(),
                current_version,
                min_required_version,
                installed_version,
            }),
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum SshConnectionSource {
    Discovered,
    CodexManaged,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SshConnectionItem {
    pub host_id: String,
    pub display_name: String,
    pub source: SshConnectionSource,
    pub ssh_alias: Option<String>,
    pub ssh_host: String,
    pub ssh_port: Option<u16>,
    pub identity: Option<String>,
    pub auto_connect: bool,
    pub color: Option<String>,
    pub runtime: RemoteHostRuntimeStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WslConnectionItem {
    pub host_id: String,
    pub display_name: String,
    pub source: String,
    pub distro: String,
    pub is_default: bool,
    pub auto_connect: bool,
    pub color: Option<String>,
    pub runtime: RemoteHostRuntimeStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RemoteConnectionsSnapshot {
    pub platform: String,
    pub ssh_available: bool,
    pub wsl_available: bool,
    pub ssh: Vec<SshConnectionItem>,
    pub wsl: Vec<WslConnectionItem>,
    pub keep_remote_control_awake_while_plugged_in: bool,
    pub keep_awake_active: bool,
    pub on_ac_power: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DiscoverSshResult {
    pub ssh_aliases: Vec<String>,
    pub config_exists: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ManagedSshConnectionInput {
    #[serde(default)]
    pub host_id: String,
    pub display_name: String,
    pub source: SshConnectionSource,
    #[serde(default, alias = "sshAlias")]
    pub alias: Option<String>,
    #[serde(default, alias = "sshHost")]
    pub hostname: Option<String>,
    #[serde(default)]
    pub ssh_port: Option<i64>,
    #[serde(default)]
    pub identity: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RemoteConnectionToggleResult {
    pub snapshot: RemoteConnectionsSnapshot,
    pub host_id: String,
    pub runtime: RemoteHostRuntimeStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct KeepAwakeResult {
    pub enabled: bool,
    pub active: bool,
    pub on_ac_power: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
struct PersistedSshConnection {
    pub host_id: String,
    pub display_name: String,
    pub source: SshConnectionSource,
    #[serde(default)]
    pub alias: Option<String>,
    #[serde(default)]
    pub hostname: Option<String>,
    #[serde(default)]
    pub ssh_port: Option<u16>,
    #[serde(default)]
    pub identity: Option<String>,
    #[serde(flatten)]
    pub extra: Map<String, Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
struct PersistedRemoteConnections {
    #[serde(default = "default_schema_version")]
    pub version: u32,
    #[serde(default)]
    pub ssh_connections: Vec<PersistedSshConnection>,
    #[serde(default)]
    pub auto_connect_by_host_id: BTreeMap<String, bool>,
    #[serde(default)]
    pub color_by_host_id: BTreeMap<String, String>,
    #[serde(default)]
    pub keep_remote_control_awake_while_plugged_in: bool,
    #[serde(flatten)]
    pub extra: Map<String, Value>,
}

impl Default for PersistedRemoteConnections {
    fn default() -> Self {
        Self {
            version: SCHEMA_VERSION,
            ssh_connections: Vec::new(),
            auto_connect_by_host_id: BTreeMap::new(),
            color_by_host_id: BTreeMap::new(),
            keep_remote_control_awake_while_plugged_in: false,
            extra: Map::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WslDistroRecord {
    pub distro: String,
    pub is_default: bool,
}

impl WslDistroRecord {
    pub fn host_id(&self) -> String {
        format!("remote-wsl:{}", self.distro)
    }

    pub fn display_name(&self) -> String {
        format!("WSL: {}", self.distro)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ResolvedSshConfig {
    hostname: Option<String>,
    port: Option<u16>,
    identity: Option<String>,
}

#[derive(Debug, Clone)]
enum ProbeTarget {
    Ssh(PersistedSshConnection),
    Wsl(String),
}

#[derive(Default)]
struct RuntimeCache {
    runtime_by_host_id: HashMap<String, RemoteHostRuntimeStatus>,
    op_gen_by_host_id: HashMap<String, u64>,
    wsl_distros: Vec<WslDistroRecord>,
    wsl_available: bool,
    wsl_initialized: bool,
    remote_control_active: bool,
    keep_awake_active: bool,
}

#[derive(Default)]
struct KeepAwakeController {
    #[cfg(all(windows, not(test)))]
    worker: Mutex<Option<KeepAwakeWorker>>,
    active: Mutex<bool>,
}

#[cfg(all(windows, not(test)))]
struct KeepAwakeWorker {
    tx: std::sync::mpsc::Sender<bool>,
    handle: Option<std::thread::JoinHandle<()>>,
}

#[cfg(all(windows, not(test)))]
impl Drop for KeepAwakeWorker {
    fn drop(&mut self) {
        let _ = self.tx.send(false);
        if let Some(handle) = self.handle.take() {
            let _ = handle.join();
        }
    }
}

impl KeepAwakeController {
    fn apply(&self, active: bool) {
        if let Ok(mut guard) = self.active.lock() {
            *guard = active;
        }
        #[cfg(all(windows, not(test)))]
        {
            if let Ok(mut guard) = self.worker.lock() {
                if active {
                    let already_alive = guard
                        .as_ref()
                        .is_some_and(|worker| worker.tx.send(true).is_ok());
                    if !already_alive {
                        let (tx, rx) = std::sync::mpsc::channel::<bool>();
                        if let Ok(handle) = std::thread::Builder::new()
                            .name("codex-keep-awake".into())
                            .spawn(move || {
                                windows_power::set_thread_keep_awake(true);
                                while let Ok(keep_active) = rx.recv() {
                                    if !keep_active {
                                        break;
                                    }
                                    windows_power::set_thread_keep_awake(true);
                                }
                                windows_power::set_thread_keep_awake(false);
                            })
                        {
                            *guard = Some(KeepAwakeWorker {
                                tx,
                                handle: Some(handle),
                            });
                        }
                    }
                } else if let Some(worker) = guard.take() {
                    drop(worker);
                }
            }
        }
    }

    fn reset(&self) {
        self.apply(false);
    }

    fn is_active(&self) -> bool {
        self.active.lock().map(|g| *g).unwrap_or(false)
    }
}

#[derive(Default)]
pub struct RemoteConnectionsState {
    storage_lock: Mutex<()>,
    runtime: Mutex<RuntimeCache>,
    keep_awake: KeepAwakeController,
}

impl RemoteConnectionsState {
    pub fn reset_keep_awake(&self) {
        self.keep_awake.reset();
        if let Ok(mut rt) = self.runtime.lock() {
            rt.keep_awake_active = false;
        }
    }
}

impl Drop for RemoteConnectionsState {
    fn drop(&mut self) {
        self.keep_awake.reset();
    }
}

#[cfg(windows)]
mod windows_power {
    #[repr(C)]
    struct SystemPowerStatus {
        ac_line_status: u8,
        battery_flag: u8,
        battery_life_percent: u8,
        system_status_flag: u8,
        battery_life_time: u32,
        battery_full_life_time: u32,
    }

    #[cfg(not(test))]
    const ES_SYSTEM_REQUIRED: u32 = 0x0000_0001;
    #[cfg(not(test))]
    const ES_CONTINUOUS: u32 = 0x8000_0000;

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetSystemPowerStatus(lp_system_power_status: *mut SystemPowerStatus) -> i32;
        #[cfg(not(test))]
        fn SetThreadExecutionState(es_flags: u32) -> u32;
    }

    pub(super) fn query_ac_power_status() -> Option<bool> {
        let mut status = SystemPowerStatus {
            ac_line_status: 255,
            battery_flag: 0,
            battery_life_percent: 255,
            system_status_flag: 0,
            battery_life_time: u32::MAX,
            battery_full_life_time: u32::MAX,
        };
        let ok = unsafe { GetSystemPowerStatus(&mut status) };
        if ok == 0 {
            return None;
        }
        match status.ac_line_status {
            0 => Some(false),
            1 => Some(true),
            _ => None,
        }
    }

    #[cfg(not(test))]
    pub(super) fn set_thread_keep_awake(enable: bool) {
        let flags = if enable {
            ES_CONTINUOUS | ES_SYSTEM_REQUIRED
        } else {
            ES_CONTINUOUS
        };
        unsafe {
            let _ = SetThreadExecutionState(flags);
        }
    }
}

fn query_ac_power_status() -> Option<bool> {
    #[cfg(windows)]
    {
        windows_power::query_ac_power_status()
    }
    #[cfg(not(windows))]
    {
        None
    }
}

pub fn compute_keep_awake_active(
    enabled: bool,
    remote_control_active: bool,
    on_ac_power: Option<bool>,
) -> bool {
    enabled && remote_control_active && on_ac_power == Some(true)
}

fn current_platform() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "linux"
    }
}

pub fn remote_connections_storage_path(codex_home: &Path) -> PathBuf {
    codex_home.join(REMOTE_CONNECTIONS_FILENAME)
}

fn load_persisted_in(codex_home: &Path) -> Result<PersistedRemoteConnections, String> {
    let path = remote_connections_storage_path(codex_home);
    match fs::read_to_string(&path) {
        Ok(raw) => {
            let trimmed = raw.strip_prefix('\u{feff}').unwrap_or(&raw).trim();
            if trimmed.is_empty() {
                return Ok(PersistedRemoteConnections::default());
            }
            let mut parsed: PersistedRemoteConnections = serde_json::from_str(trimmed)
                .map_err(|error| format!("无法解析远程连接配置文件：{error}"))?;
            if parsed.version == 0 {
                parsed.version = SCHEMA_VERSION;
            }
            Ok(parsed)
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            Ok(PersistedRemoteConnections::default())
        }
        Err(error) => Err(format!("无法读取远程连接配置文件：{error}")),
    }
}

fn save_persisted_in(
    codex_home: &Path,
    data: &PersistedRemoteConnections,
) -> Result<(), String> {
    if codex_home.as_os_str().is_empty() {
        return Err("无法解析 CODEX_HOME 目录。".to_string());
    }
    if codex_home
        .components()
        .any(|component| matches!(component, Component::ParentDir))
    {
        return Err("CODEX_HOME 路径不允许包含相对父目录跳转（..）。".to_string());
    }
    fs::create_dir_all(codex_home)
        .map_err(|error| format!("无法创建远程连接配置目录：{error}"))?;

    let target = remote_connections_storage_path(codex_home);
    if let Ok(meta) = fs::symlink_metadata(&target) {
        if meta.file_type().is_symlink() || !meta.is_file() {
            return Err("远程连接配置路径不是普通文件，已拒绝写入。".to_string());
        }
    }

    let mut payload = serde_json::to_string_pretty(data)
        .map_err(|error| format!("序列化远程连接配置失败：{error}"))?;
    payload.push('\n');

    let temp_path = codex_home.join(format!(
        ".{REMOTE_CONNECTIONS_FILENAME}.{}.tmp",
        uuid::Uuid::new_v4()
    ));

    let write_result = (|| -> Result<(), String> {
        let mut file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temp_path)
            .map_err(|error| format!("无法创建远程连接配置临时文件：{error}"))?;
        file.write_all(payload.as_bytes())
            .and_then(|_| file.sync_all())
            .map_err(|error| format!("写入远程连接配置失败：{error}"))?;
        drop(file);

        fs::rename(&temp_path, &target)
            .map_err(|error| format!("原子替换远程连接配置文件失败：{error}"))?;
        Ok(())
    })();

    if write_result.is_err() {
        let _ = fs::remove_file(&temp_path);
    }
    write_result
}

fn has_control_chars(value: &str) -> bool {
    value.chars().any(char::is_control)
}

fn is_wildcard_ssh_pattern(token: &str) -> bool {
    token
        .chars()
        .any(|ch| matches!(ch, '!' | '*' | '?' | '[' | ']'))
}

fn is_valid_ssh_alias(token: &str) -> bool {
    let trimmed = token.trim();
    !trimmed.is_empty()
        && !trimmed.starts_with('-')
        && !has_control_chars(trimmed)
        && !is_wildcard_ssh_pattern(trimmed)
        && !trimmed.eq_ignore_ascii_case("colima")
}

fn default_ssh_config_path() -> Option<PathBuf> {
    dirs::home_dir().map(|home| home.join(".ssh").join("config"))
}

fn expand_tilde_path(raw: &str, home_dir: Option<&Path>) -> PathBuf {
    let trimmed = raw.trim();
    if trimmed == "~" {
        if let Some(home) = home_dir {
            return home.to_path_buf();
        }
    } else if let Some(rest) = trimmed
        .strip_prefix("~/")
        .or_else(|| trimmed.strip_prefix("~\\"))
    {
        if let Some(home) = home_dir {
            return home.join(rest);
        }
    }
    PathBuf::from(trimmed)
}

fn tokenize_ssh_args(input: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut current = String::new();
    let mut in_quotes = false;
    let mut chars = input.chars().peekable();

    while let Some(ch) = chars.next() {
        if in_quotes {
            if ch == '"' {
                in_quotes = false;
            } else {
                current.push(ch);
            }
            continue;
        }
        if ch == '#' {
            break;
        }
        if ch == '"' {
            in_quotes = true;
            continue;
        }
        if ch.is_whitespace() {
            if !current.is_empty() {
                tokens.push(std::mem::take(&mut current));
            }
            continue;
        }
        current.push(ch);
    }
    if !current.is_empty() {
        tokens.push(current);
    }
    tokens
}

fn parse_ssh_config_directive(raw_line: &str) -> Option<(String, Vec<String>)> {
    let line = raw_line.trim_start();
    if line.is_empty() || line.starts_with('#') {
        return None;
    }

    let mut key_end = 0;
    for (idx, ch) in line.char_indices() {
        if ch.is_whitespace() || ch == '=' {
            key_end = idx;
            break;
        }
        key_end = idx + ch.len_utf8();
    }
    let key = line[..key_end].trim();
    if key.is_empty() {
        return None;
    }
    let mut rest = line[key_end..].trim_start();
    if let Some(after_eq) = rest.strip_prefix('=') {
        rest = after_eq.trim_start();
    }
    let args = tokenize_ssh_args(rest);
    if args.is_empty() {
        return None;
    }
    Some((key.to_ascii_lowercase(), args))
}

fn has_glob_meta(segment: &str) -> bool {
    segment
        .chars()
        .any(|ch| matches!(ch, '*' | '?' | '[' | ']'))
}

fn glob_match_segment(pattern: &str, text: &str) -> bool {
    let pat: Vec<char> = pattern.chars().collect();
    let txt: Vec<char> = text.chars().collect();
    glob_match_slice(&pat, &txt)
}

fn glob_match_slice(pat: &[char], txt: &[char]) -> bool {
    let mut pi = 0;
    let mut ti = 0;
    let mut star_pi: Option<usize> = None;
    let mut star_ti: usize = 0;

    while ti < txt.len() {
        if pi < pat.len() && pat[pi] == '?' {
            pi += 1;
            ti += 1;
        } else if pi < pat.len() && pat[pi] == '*' {
            star_pi = Some(pi);
            star_ti = ti;
            pi += 1;
        } else if pi < pat.len() && pat[pi] == '[' {
            if let Some((matched, next_pi)) = match_char_class(pat, pi, txt[ti]) {
                if matched {
                    pi = next_pi;
                    ti += 1;
                    continue;
                }
            } else if pat[pi] == txt[ti] {
                pi += 1;
                ti += 1;
                continue;
            }
            if let Some(sp) = star_pi {
                star_ti += 1;
                ti = star_ti;
                pi = sp + 1;
            } else {
                return false;
            }
        } else if pi < pat.len() && chars_match_path(pat[pi], txt[ti]) {
            pi += 1;
            ti += 1;
        } else if let Some(sp) = star_pi {
            star_ti += 1;
            ti = star_ti;
            pi = sp + 1;
        } else {
            return false;
        }
    }

    while pi < pat.len() && pat[pi] == '*' {
        pi += 1;
    }
    pi == pat.len()
}

fn chars_match_path(a: char, b: char) -> bool {
    #[cfg(windows)]
    {
        a.eq_ignore_ascii_case(&b)
    }
    #[cfg(not(windows))]
    {
        a == b
    }
}

fn match_char_class(pat: &[char], start: usize, ch: char) -> Option<(bool, usize)> {
    let mut i = start + 1;
    if i >= pat.len() {
        return None;
    }
    let negated = matches!(pat[i], '!' | '^');
    if negated {
        i += 1;
    }
    let mut matched = false;
    let mut found_end = false;
    while i < pat.len() {
        if pat[i] == ']' {
            found_end = true;
            i += 1;
            break;
        }
        if i + 2 < pat.len() && pat[i + 1] == '-' && pat[i + 2] != ']' {
            let low = pat[i];
            let high = pat[i + 2];
            if ch >= low && ch <= high {
                matched = true;
            }
            i += 3;
        } else {
            if chars_match_path(pat[i], ch) {
                matched = true;
            }
            i += 1;
        }
    }
    if !found_end {
        return None;
    }
    Some((if negated { !matched } else { matched }, i))
}

fn expand_include_pattern(
    pattern: &str,
    ssh_config_root: &Path,
    home_dir: Option<&Path>,
) -> Vec<PathBuf> {
    let expanded = expand_tilde_path(pattern, home_dir);
    let full = if expanded.is_absolute() {
        expanded
    } else {
        ssh_config_root.join(expanded)
    };

    let full_str = full.to_string_lossy();
    if !has_glob_meta(&full_str) {
        if full.is_file() {
            return vec![full];
        }
        return Vec::new();
    }

    let mut base = PathBuf::new();
    let mut remaining: Vec<String> = Vec::new();
    let mut seen_glob = false;

    for component in full.components() {
        match component {
            Component::Prefix(prefix) => base.push(prefix.as_os_str()),
            Component::RootDir => base.push(component.as_os_str()),
            Component::CurDir => {}
            Component::ParentDir => {
                if !seen_glob {
                    base.push("..");
                } else {
                    remaining.push("..".to_string());
                }
            }
            Component::Normal(part) => {
                let s = part.to_string_lossy();
                if !seen_glob && !has_glob_meta(&s) {
                    base.push(part);
                } else {
                    seen_glob = true;
                    remaining.push(s.into_owned());
                }
            }
        }
    }

    let mut current_dirs = vec![base];
    for segment in remaining {
        let mut next_paths = Vec::new();
        for dir in &current_dirs {
            if !has_glob_meta(&segment) {
                let candidate = dir.join(&segment);
                if candidate.exists() {
                    next_paths.push(candidate);
                }
                continue;
            }
            let Ok(entries) = fs::read_dir(dir) else {
                continue;
            };
            let mut matched_entries = Vec::new();
            for entry in entries.flatten() {
                let file_name = entry.file_name();
                let name = file_name.to_string_lossy();
                if glob_match_segment(&segment, &name) {
                    matched_entries.push(entry.path());
                }
            }
            matched_entries.sort();
            next_paths.extend(matched_entries);
        }
        current_dirs = next_paths;
        if current_dirs.is_empty() {
            break;
        }
    }

    current_dirs
        .into_iter()
        .filter(|path| path.is_file())
        .collect()
}

fn canonical_visit_key(path: &Path) -> PathBuf {
    fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

pub fn discover_ssh_aliases_in(
    config_path: &Path,
    home_dir: Option<&Path>,
) -> Result<DiscoverSshResult, String> {
    if !config_path.exists() {
        return Ok(DiscoverSshResult {
            ssh_aliases: Vec::new(),
            config_exists: false,
        });
    }

    let ssh_root = config_path
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .to_path_buf();
    let mut visited: HashSet<PathBuf> = HashSet::new();
    let mut aliases: BTreeSet<String> = BTreeSet::new();

    fn walk(
        path: &Path,
        ssh_root: &Path,
        home_dir: Option<&Path>,
        visited: &mut HashSet<PathBuf>,
        aliases: &mut BTreeSet<String>,
        depth: usize,
    ) {
        if depth > MAX_INCLUDE_DEPTH {
            return;
        }
        let visit_key = canonical_visit_key(path);
        if !visited.insert(visit_key) {
            return;
        }
        let Ok(raw) = fs::read_to_string(path) else {
            return;
        };
        let content = raw.strip_prefix('\u{feff}').unwrap_or(&raw);
        for line in content.lines() {
            let Some((key, args)) = parse_ssh_config_directive(line) else {
                continue;
            };
            match key.as_str() {
                "host" => {
                    for token in args {
                        if is_valid_ssh_alias(&token) {
                            aliases.insert(token);
                        }
                    }
                }
                "include" => {
                    for pattern in args {
                        let matched_files = expand_include_pattern(&pattern, ssh_root, home_dir);
                        for included in matched_files {
                            walk(&included, ssh_root, home_dir, visited, aliases, depth + 1);
                        }
                    }
                }
                _ => {}
            }
        }
    }

    walk(
        config_path,
        &ssh_root,
        home_dir,
        &mut visited,
        &mut aliases,
        0,
    );

    let mut sorted: Vec<String> = aliases.into_iter().collect();
    sorted.sort_by(|a, b| {
        a.to_ascii_lowercase()
            .cmp(&b.to_ascii_lowercase())
            .then_with(|| a.cmp(b))
    });

    Ok(DiscoverSshResult {
        ssh_aliases: sorted,
        config_exists: true,
    })
}

fn parse_ssh_g_output(stdout: &str) -> ResolvedSshConfig {
    let mut hostname: Option<String> = None;
    let mut port: Option<u16> = None;
    let mut identity: Option<String> = None;

    for raw_line in stdout.lines() {
        let line = raw_line.trim();
        if line.is_empty() {
            continue;
        }
        let Some((key, rest)) = line.split_once(char::is_whitespace) else {
            continue;
        };
        let value = rest.trim();
        if value.is_empty() {
            continue;
        }
        match key.to_ascii_lowercase().as_str() {
            "hostname" if hostname.is_none() => {
                hostname = Some(value.to_string());
            }
            "port" if port.is_none() => {
                if let Ok(parsed) = value.parse::<u16>() {
                    if parsed >= 1 {
                        port = Some(parsed);
                    }
                }
            }
            "identityfile" if identity.is_none() => {
                if !value.eq_ignore_ascii_case("none") {
                    identity = Some(value.to_string());
                }
            }
            _ => {}
        }
    }

    ResolvedSshConfig {
        hostname,
        port,
        identity,
    }
}

fn find_ssh_executable() -> Option<PathBuf> {
    #[cfg(windows)]
    let binary_name = "ssh.exe";
    #[cfg(not(windows))]
    let binary_name = "ssh";

    if let Some(path_var) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path_var) {
            let candidate = dir.join(binary_name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }

    #[cfg(windows)]
    {
        if let Ok(sys_root) = std::env::var("SystemRoot") {
            let candidate = PathBuf::from(sys_root)
                .join("System32")
                .join("OpenSSH")
                .join("ssh.exe");
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }

    None
}

async fn run_command_with_timeout(
    mut command: TokioCommand,
    timeout: Duration,
) -> Result<std::process::Output, CommandRunError> {
    command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    #[cfg(windows)]
    {
        command.creation_flags(CREATE_NO_WINDOW);
    }

    let child = command.spawn().map_err(CommandRunError::Spawn)?;
    match tokio::time::timeout(timeout, child.wait_with_output()).await {
        Ok(Ok(output)) => Ok(output),
        Ok(Err(error)) => Err(CommandRunError::Io(error)),
        Err(_) => Err(CommandRunError::Timeout),
    }
}

#[derive(Debug)]
enum CommandRunError {
    Spawn(std::io::Error),
    Io(std::io::Error),
    Timeout,
}

async fn resolve_ssh_alias_via_ssh_g(
    alias: &str,
    config_path: Option<&Path>,
) -> Option<ResolvedSshConfig> {
    if !is_valid_ssh_alias(alias) {
        return None;
    }
    let ssh_bin = find_ssh_executable()?;
    let mut cmd = TokioCommand::new(ssh_bin);
    cmd.arg("-G");
    if let Some(path) = config_path.filter(|p| p.is_file()) {
        cmd.arg("-F").arg(path);
    }
    cmd.arg("--").arg(alias);

    let output = run_command_with_timeout(cmd, Duration::from_secs(SSH_G_TIMEOUT_SECS))
        .await
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    Some(parse_ssh_g_output(&stdout))
}

pub fn decode_wsl_output(bytes: &[u8]) -> String {
    if bytes.is_empty() {
        return String::new();
    }

    let decoded = if bytes.len() >= 2 && bytes[0] == 0xFF && bytes[1] == 0xFE {
        decode_utf16le(&bytes[2..])
    } else if bytes.len() >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF {
        String::from_utf8_lossy(&bytes[3..]).into_owned()
    } else {
        let sample_len = (bytes.len() - (bytes.len() % 2)).min(256);
        let mut pairs = 0usize;
        let mut zero_odd = 0usize;
        let mut zero_even = 0usize;
        for chunk in bytes[..sample_len].chunks_exact(2) {
            pairs += 1;
            if chunk[1] == 0 {
                zero_odd += 1;
            }
            if chunk[0] == 0 {
                zero_even += 1;
            }
        }
        let high_null_ratio = pairs > 0 && (zero_odd as f64 / pairs as f64) > 0.6;
        let cjk_utf16le = bytes.len() >= 2
            && bytes.len() % 2 == 0
            && zero_odd > 0
            && zero_even == 0
            && bytes
                .chunks_exact(2)
                .any(|pair| pair == [b'\n', 0] || pair == [b' ', 0]);

        if high_null_ratio || cjk_utf16le {
            decode_utf16le(bytes)
        } else {
            String::from_utf8_lossy(bytes).into_owned()
        }
    };

    decoded
        .strip_prefix('\u{feff}')
        .unwrap_or(&decoded)
        .replace("\r\n", "\n")
        .trim()
        .to_string()
}

fn decode_utf16le(bytes: &[u8]) -> String {
    let units: Vec<u16> = bytes
        .chunks_exact(2)
        .map(|chunk| u16::from_le_bytes([chunk[0], chunk[1]]))
        .collect();
    String::from_utf16_lossy(&units)
}

fn split_wsl_columns(line: &str) -> Vec<String> {
    let mut cols = Vec::new();
    let mut current = String::new();
    let chars: Vec<char> = line.chars().collect();
    let mut i = 0;

    while i < chars.len() {
        let ch = chars[i];
        if ch == '\t' {
            if !current.trim().is_empty() {
                cols.push(current.trim().to_string());
                current.clear();
            }
            while i < chars.len() && (chars[i] == '\t' || chars[i] == ' ') {
                i += 1;
            }
            continue;
        }
        if ch == ' ' {
            let start = i;
            while i < chars.len() && chars[i] == ' ' {
                i += 1;
            }
            let space_count = i - start;
            if space_count >= 2 {
                if !current.trim().is_empty() {
                    cols.push(current.trim().to_string());
                    current.clear();
                }
            } else {
                current.push(' ');
            }
            continue;
        }
        current.push(ch);
        i += 1;
    }

    if !current.trim().is_empty() {
        cols.push(current.trim().to_string());
    }

    if cols.len() < 3 {
        let fallback: Vec<String> = line.split_whitespace().map(|s| s.to_string()).collect();
        if fallback.len() >= 3 {
            return fallback;
        }
    }
    cols
}

pub fn parse_wsl_verbose_list(output: &str) -> Vec<WslDistroRecord> {
    let normalized = output.replace("\r\n", "\n");
    let mut records = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    for raw_line in normalized.lines().skip(1) {
        let trimmed = raw_line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let is_default = trimmed.starts_with('*');
        let cleaned = if is_default {
            trimmed.trim_start_matches('*').trim_start()
        } else {
            trimmed
        };
        let cols = split_wsl_columns(cleaned);
        if cols.len() < 3 {
            continue;
        }
        let version = cols.last().map(|s| s.trim()).unwrap_or("");
        if version != "2" {
            continue;
        }
        let distro = cols[0].trim();
        if distro.is_empty() || has_control_chars(distro) {
            continue;
        }
        if seen.insert(distro.to_string()) {
            records.push(WslDistroRecord {
                distro: distro.to_string(),
                is_default,
            });
        }
    }

    if let Some(default_pos) = records.iter().position(|item| item.is_default) {
        if default_pos > 0 {
            let default_item = records.remove(default_pos);
            records.insert(0, default_item);
        }
    }
    records
}

async fn discover_wsl_distros_windows() -> (bool, Vec<WslDistroRecord>) {
    #[cfg(not(target_os = "windows"))]
    {
        (false, Vec::new())
    }
    #[cfg(target_os = "windows")]
    {
        let mut status_cmd = TokioCommand::new("wsl.exe");
        status_cmd.arg("--status");
        let Ok(status_out) =
            run_command_with_timeout(status_cmd, Duration::from_secs(WSL_DISCOVERY_TIMEOUT_SECS))
                .await
        else {
            return (false, Vec::new());
        };
        if !status_out.status.success() {
            return (false, Vec::new());
        }

        let mut list_cmd = TokioCommand::new("wsl.exe");
        list_cmd.args(["--list", "--verbose"]);
        let Ok(list_out) =
            run_command_with_timeout(list_cmd, Duration::from_secs(WSL_DISCOVERY_TIMEOUT_SECS))
                .await
        else {
            return (true, Vec::new());
        };
        if !list_out.status.success() {
            return (true, Vec::new());
        }
        let decoded = decode_wsl_output(&list_out.stdout);
        let distros = parse_wsl_verbose_list(&decoded);
        (true, distros)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ParsedSemver {
    major: u64,
    minor: u64,
    patch: u64,
    prerelease: Vec<String>,
}

fn parse_semver(raw: &str) -> Option<ParsedSemver> {
    let trimmed = raw.trim().trim_start_matches(['v', 'V']);
    let without_build = trimmed.split('+').next().unwrap_or(trimmed);
    let (core, pre) = match without_build.split_once('-') {
        Some((c, p)) if !p.is_empty() => (c, Some(p)),
        Some((c, _)) => (c, None),
        None => (without_build, None),
    };
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next()?.parse::<u64>().ok()?;
    let patch = parts.next()?.parse::<u64>().ok()?;
    if parts.next().is_some() {
        return None;
    }
    let prerelease = match pre {
        Some(p) => {
            let idents: Vec<String> = p.split('.').map(|s| s.to_string()).collect();
            if idents.iter().any(|s| {
                s.is_empty()
                    || !s
                        .chars()
                        .all(|ch| ch.is_ascii_alphanumeric() || ch == '-')
            }) {
                return None;
            }
            idents
        }
        None => Vec::new(),
    };
    Some(ParsedSemver {
        major,
        minor,
        patch,
        prerelease,
    })
}

fn compare_semver(left: &ParsedSemver, right: &ParsedSemver) -> std::cmp::Ordering {
    use std::cmp::Ordering;
    let core_ord = (left.major, left.minor, left.patch).cmp(&(right.major, right.minor, right.patch));
    if core_ord != Ordering::Equal {
        return core_ord;
    }
    match (left.prerelease.is_empty(), right.prerelease.is_empty()) {
        (true, true) => Ordering::Equal,
        (true, false) => Ordering::Greater,
        (false, true) => Ordering::Less,
        (false, false) => {
            for (l, r) in left.prerelease.iter().zip(right.prerelease.iter()) {
                let l_num = l.parse::<u64>().ok();
                let r_num = r.parse::<u64>().ok();
                let ord = match (l_num, r_num) {
                    (Some(a), Some(b)) => a.cmp(&b),
                    (Some(_), None) => Ordering::Less,
                    (None, Some(_)) => Ordering::Greater,
                    (None, None) => l.cmp(r),
                };
                if ord != Ordering::Equal {
                    return ord;
                }
            }
            left.prerelease.len().cmp(&right.prerelease.len())
        }
    }
}

pub fn is_version_at_least(current: &str, min_required: &str) -> bool {
    let Some(curr) = parse_semver(current) else {
        return false;
    };
    let Some(min) = parse_semver(min_required) else {
        return false;
    };
    compare_semver(&curr, &min) != std::cmp::Ordering::Less
}

pub fn extract_semver(output: &str) -> Option<String> {
    let mut best_codex_line: Option<String> = None;
    let mut last_any: Option<String> = None;

    for line in output.lines() {
        let lower = line.to_ascii_lowercase();
        let mentions_codex = lower.contains("codex");
        for raw_token in line.split_whitespace() {
            let cleaned = raw_token
                .trim_matches(|ch: char| matches!(ch, ',' | ';' | ')' | '(' | '"' | '\'' | ':'));
            if parse_semver(cleaned).is_some() {
                let normalized = cleaned
                    .trim_start_matches(['v', 'V'])
                    .split('+')
                    .next()
                    .unwrap_or(cleaned)
                    .to_string();
                last_any = Some(normalized.clone());
                if mentions_codex {
                    best_codex_line = Some(normalized);
                }
            }
        }
    }

    best_codex_line.or(last_any)
}

fn summarize_error_text(stderr: &str, stdout: &str, fallback: &str) -> String {
    let primary = stderr.trim();
    let source = if !primary.is_empty() {
        primary
    } else {
        stdout.trim()
    };
    let lines: Vec<&str> = source
        .lines()
        .map(str::trim)
        .filter(|line| {
            !line.is_empty()
                && !line.starts_with("Pseudo-terminal will not be allocated")
                && !line.starts_with("Warning: Permanently added")
        })
        .collect();
    if lines.is_empty() {
        return fallback.to_string();
    }
    let joined = lines.into_iter().take(2).collect::<Vec<_>>().join(" ");
    const MAX_CHARS: usize = 240;
    if joined.chars().count() > MAX_CHARS {
        let truncated: String = joined.chars().take(MAX_CHARS).collect();
        format!("{truncated}…")
    } else {
        joined
    }
}

fn looks_like_ssh_unreachable(message: &str) -> bool {
    let lower = message.to_ascii_lowercase();
    [
        "connection refused",
        "connection timed out",
        "operation timed out",
        "could not resolve hostname",
        "name or service not known",
        "no such host",
        "no route to host",
        "network is unreachable",
        "permission denied",
        "host key verification failed",
        "connection closed",
        "connection reset",
        "kex_exchange_identification",
        "banner exchange",
        "bad port",
        "no such file or directory",
    ]
    .iter()
    .any(|needle| lower.contains(needle))
}

fn classify_ssh_probe_output(
    exit_code: Option<i32>,
    stdout: &str,
    stderr: &str,
    previous_connected_version: Option<&str>,
) -> RemoteHostRuntimeStatus {
    match exit_code {
        Some(0) => {
            let version = extract_semver(stdout).or_else(|| extract_semver(stderr));
            match version {
                Some(ver) => {
                    if !is_version_at_least(&ver, MIN_REQUIRED_CODEX_VERSION) {
                        RemoteHostRuntimeStatus::error(
                            RemoteConnectionErrorCode::UpdateRequired,
                            format!(
                                "最低要求版本：{MIN_REQUIRED_CODEX_VERSION}。当前安装版本：{ver}"
                            ),
                            Some(ver),
                            Some(MIN_REQUIRED_CODEX_VERSION.to_string()),
                            None,
                        )
                    } else if let Some(running) = previous_connected_version {
                        if running != ver {
                            RemoteHostRuntimeStatus {
                                state: RemoteConnectionState::Connected,
                                app_server_version: Some(running.to_string()),
                                installed_codex_version: Some(ver.clone()),
                                error: Some(RemoteConnectionError {
                                    code: RemoteConnectionErrorCode::RestartRequired,
                                    message: format!(
                                        "有可用更新：{ver}。当前运行版本：{running}"
                                    ),
                                    current_version: Some(running.to_string()),
                                    min_required_version: None,
                                    installed_version: Some(ver),
                                }),
                            }
                        } else {
                            RemoteHostRuntimeStatus {
                                state: RemoteConnectionState::Connected,
                                app_server_version: Some(ver.clone()),
                                installed_codex_version: Some(ver),
                                error: None,
                            }
                        }
                    } else {
                        RemoteHostRuntimeStatus {
                            state: RemoteConnectionState::Connected,
                            app_server_version: Some(ver.clone()),
                            installed_codex_version: Some(ver),
                            error: None,
                        }
                    }
                }
                None => RemoteHostRuntimeStatus::error(
                    RemoteConnectionErrorCode::ConnectionFailed,
                    summarize_error_text(
                        stderr,
                        stdout,
                        "无法解析远程 Codex CLI 版本输出",
                    ),
                    None,
                    None,
                    None,
                ),
            }
        }
        Some(86) | Some(127) => {
            let combined = format!("{stderr}\n{stdout}");
            if exit_code == Some(127) && looks_like_ssh_unreachable(&combined) {
                RemoteHostRuntimeStatus::error(
                    RemoteConnectionErrorCode::SshUnreachable,
                    summarize_error_text(stderr, stdout, "SSH 连接失败"),
                    None,
                    None,
                    None,
                )
            } else {
                RemoteHostRuntimeStatus::error(
                    RemoteConnectionErrorCode::RemoteCodexNotFound,
                    "未在远程主机的 PATH 中找到 codex，请先在远程主机安装 Codex CLI。",
                    None,
                    None,
                    None,
                )
            }
        }
        Some(255) => RemoteHostRuntimeStatus::error(
            RemoteConnectionErrorCode::SshUnreachable,
            summarize_error_text(stderr, stdout, "SSH 连接失败"),
            None,
            None,
            None,
        ),
        other => {
            let fallback = match other {
                Some(code) => format!("SSH 探查失败（退出码 {code}）"),
                None => "SSH 连接意外中断".to_string(),
            };
            let msg = summarize_error_text(stderr, stdout, &fallback);
            let code = if looks_like_ssh_unreachable(&msg) {
                RemoteConnectionErrorCode::SshUnreachable
            } else {
                RemoteConnectionErrorCode::ConnectionFailed
            };
            RemoteHostRuntimeStatus::error(code, msg, None, None, None)
        }
    }
}

fn classify_wsl_probe_output(
    exit_code: Option<i32>,
    stdout: &str,
    stderr: &str,
    previous_connected_version: Option<&str>,
) -> RemoteHostRuntimeStatus {
    let combined_lower = format!("{stderr}\n{stdout}").to_ascii_lowercase();
    let bash_missing = combined_lower.contains("/usr/bin/bash")
        && (combined_lower.contains("execvpe")
            || combined_lower.contains("no such file")
            || combined_lower.contains("not found")
            || combined_lower.contains("cannot execute"));

    match exit_code {
        Some(0) => {
            let version = extract_semver(stdout).or_else(|| extract_semver(stderr));
            match version {
                Some(ver) => {
                    if !is_version_at_least(&ver, MIN_REQUIRED_CODEX_VERSION) {
                        RemoteHostRuntimeStatus::error(
                            RemoteConnectionErrorCode::UpdateRequired,
                            format!(
                                "打开你的 WSL 发行版，并将 Codex CLI 更新到 {MIN_REQUIRED_CODEX_VERSION} 或更高版本。当前已安装：{ver}"
                            ),
                            Some(ver),
                            Some(MIN_REQUIRED_CODEX_VERSION.to_string()),
                            None,
                        )
                    } else if let Some(running) = previous_connected_version {
                        if running != ver {
                            RemoteHostRuntimeStatus {
                                state: RemoteConnectionState::Connected,
                                app_server_version: Some(running.to_string()),
                                installed_codex_version: Some(ver.clone()),
                                error: Some(RemoteConnectionError {
                                    code: RemoteConnectionErrorCode::RestartRequired,
                                    message: format!(
                                        "有可用更新：{ver}。当前运行版本：{running}"
                                    ),
                                    current_version: Some(running.to_string()),
                                    min_required_version: None,
                                    installed_version: Some(ver),
                                }),
                            }
                        } else {
                            RemoteHostRuntimeStatus {
                                state: RemoteConnectionState::Connected,
                                app_server_version: Some(ver.clone()),
                                installed_codex_version: Some(ver),
                                error: None,
                            }
                        }
                    } else {
                        RemoteHostRuntimeStatus {
                            state: RemoteConnectionState::Connected,
                            app_server_version: Some(ver.clone()),
                            installed_codex_version: Some(ver),
                            error: None,
                        }
                    }
                }
                None => RemoteHostRuntimeStatus::error(
                    RemoteConnectionErrorCode::ConnectionFailed,
                    summarize_error_text(stderr, stdout, "无法解析 WSL 内 Codex CLI 版本输出"),
                    None,
                    None,
                    None,
                ),
            }
        }
        Some(86) => RemoteHostRuntimeStatus::error(
            RemoteConnectionErrorCode::RemoteCodexNotFound,
            "未在 WSL 发行版中找到 Codex CLI，请先在 WSL 内安装 codex。",
            None,
            None,
            None,
        ),
        Some(127) => {
            if bash_missing {
                RemoteHostRuntimeStatus::error(
                    RemoteConnectionErrorCode::WslUnavailable,
                    summarize_error_text(
                        stderr,
                        stdout,
                        "该 WSL 发行版不支持交互式 Bash（如辅助容器发行版）",
                    ),
                    None,
                    None,
                    None,
                )
            } else {
                RemoteHostRuntimeStatus::error(
                    RemoteConnectionErrorCode::RemoteCodexNotFound,
                    "未在 WSL 发行版中找到 Codex CLI，请先在 WSL 内安装 codex。",
                    None,
                    None,
                    None,
                )
            }
        }
        other => {
            let fallback = match other {
                Some(code) => format!("WSL 连接失败（退出码 {code}）"),
                None => "WSL 探查意外中断".to_string(),
            };
            let msg = summarize_error_text(stderr, stdout, &fallback);
            let wsl_err = bash_missing
                || combined_lower.contains("wsl_e_")
                || combined_lower.contains("there is no distribution")
                || combined_lower.contains("没有名称为")
                || combined_lower.contains("virtual machine platform")
                || combined_lower.contains("0x8007");
            let code = if wsl_err {
                RemoteConnectionErrorCode::WslUnavailable
            } else {
                RemoteConnectionErrorCode::ConnectionFailed
            };
            RemoteHostRuntimeStatus::error(code, msg, None, None, None)
        }
    }
}

async fn probe_ssh_connection(
    conn: &PersistedSshConnection,
    previous_connected_version: Option<&str>,
) -> RemoteHostRuntimeStatus {
    let Some(ssh_bin) = find_ssh_executable() else {
        return RemoteHostRuntimeStatus::error(
            RemoteConnectionErrorCode::SshUnreachable,
            "未找到可用的 ssh 客户端",
            None,
            None,
            None,
        );
    };

    let target = match conn.source {
        SshConnectionSource::Discovered => conn
            .alias
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .or(conn.hostname.as_deref())
            .unwrap_or("")
            .trim(),
        SshConnectionSource::CodexManaged => conn.hostname.as_deref().unwrap_or("").trim(),
    };
    if target.is_empty() || target.starts_with('-') || has_control_chars(target) {
        return RemoteHostRuntimeStatus::error(
            RemoteConnectionErrorCode::SshUnreachable,
            "无效的 SSH 主机目标",
            None,
            None,
            None,
        );
    }

    let mut cmd = TokioCommand::new(ssh_bin);
    cmd.args([
        "-o",
        "BatchMode=yes",
        "-o",
        "ConnectTimeout=6",
        "-o",
        "NumberOfPasswordPrompts=0",
        "-T",
    ]);

    if conn.source == SshConnectionSource::CodexManaged {
        if let Some(port) = conn.ssh_port {
            cmd.arg("-p").arg(port.to_string());
        }
        if let Some(identity) = conn
            .identity
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
        {
            let expanded = expand_tilde_path(identity, dirs::home_dir().as_deref());
            cmd.arg("-i").arg(expanded);
        }
    }

    let remote_probe_cmd = "sh -lc 'export PATH=\"$HOME/.local/bin:$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH\"; if ! command -v codex >/dev/null 2>&1; then exit 86; fi; codex --version'";
    cmd.arg("--").arg(target).arg(remote_probe_cmd);

    match run_command_with_timeout(cmd, Duration::from_secs(PROBE_TIMEOUT_SECS)).await {
        Ok(output) => {
            let stdout = String::from_utf8_lossy(&output.stdout);
            let stderr = String::from_utf8_lossy(&output.stderr);
            classify_ssh_probe_output(
                output.status.code(),
                &stdout,
                &stderr,
                previous_connected_version,
            )
        }
        Err(CommandRunError::Timeout) => RemoteHostRuntimeStatus::error(
            RemoteConnectionErrorCode::SshUnreachable,
            format!("SSH 连接超时（{PROBE_TIMEOUT_SECS} 秒内未收到响应）"),
            None,
            None,
            None,
        ),
        Err(CommandRunError::Spawn(error)) => RemoteHostRuntimeStatus::error(
            RemoteConnectionErrorCode::SshUnreachable,
            format!("无法启动 ssh 客户端：{error}"),
            None,
            None,
            None,
        ),
        Err(CommandRunError::Io(error)) => RemoteHostRuntimeStatus::error(
            RemoteConnectionErrorCode::ConnectionFailed,
            format!("SSH 探查 I/O 失败：{error}"),
            None,
            None,
            None,
        ),
    }
}

async fn probe_wsl_distro(
    distro: &str,
    previous_connected_version: Option<&str>,
) -> RemoteHostRuntimeStatus {
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (distro, previous_connected_version);
        RemoteHostRuntimeStatus::error(
            RemoteConnectionErrorCode::WslUnavailable,
            "当前平台不支持 Windows WSL",
            None,
            None,
            None,
        )
    }
    #[cfg(target_os = "windows")]
    {
        if distro.trim().is_empty() || has_control_chars(distro) {
            return RemoteHostRuntimeStatus::error(
                RemoteConnectionErrorCode::WslUnavailable,
                "无效的 WSL 发行版名称",
                None,
                None,
                None,
            );
        }

        let probe_script = "export PATH=\"$HOME/.local/bin:$HOME/.cargo/bin:/usr/local/bin:$PATH\"; if ! command -v codex >/dev/null 2>&1; then exit 86; fi; codex --version";
        let mut cmd = TokioCommand::new("wsl.exe");
        cmd.args([
            "-d",
            distro,
            "--exec",
            "/usr/bin/bash",
            "-lc",
            probe_script,
        ]);

        match run_command_with_timeout(cmd, Duration::from_secs(PROBE_TIMEOUT_SECS)).await {
            Ok(output) => {
                let stdout = decode_wsl_output(&output.stdout);
                let stderr = decode_wsl_output(&output.stderr);
                classify_wsl_probe_output(
                    output.status.code(),
                    &stdout,
                    &stderr,
                    previous_connected_version,
                )
            }
            Err(CommandRunError::Timeout) => RemoteHostRuntimeStatus::error(
                RemoteConnectionErrorCode::WslUnavailable,
                format!("WSL 发行版响应超时（{PROBE_TIMEOUT_SECS} 秒）"),
                None,
                None,
                None,
            ),
            Err(CommandRunError::Spawn(error)) => RemoteHostRuntimeStatus::error(
                RemoteConnectionErrorCode::WslUnavailable,
                format!("无法启动 wsl.exe：{error}"),
                None,
                None,
                None,
            ),
            Err(CommandRunError::Io(error)) => RemoteHostRuntimeStatus::error(
                RemoteConnectionErrorCode::WslUnavailable,
                format!("WSL 探查失败：{error}"),
                None,
                None,
                None,
            ),
        }
    }
}

async fn run_probe(
    target: &ProbeTarget,
    previous_connected_version: Option<&str>,
) -> RemoteHostRuntimeStatus {
    match target {
        ProbeTarget::Ssh(conn) => probe_ssh_connection(conn, previous_connected_version).await,
        ProbeTarget::Wsl(distro) => probe_wsl_distro(distro, previous_connected_version).await,
    }
}

fn validate_and_normalize_ssh_inputs(
    inputs: Vec<ManagedSshConnectionInput>,
    existing: &[PersistedSshConnection],
) -> Result<Vec<PersistedSshConnection>, String> {
    let existing_by_id: HashMap<&str, &PersistedSshConnection> = existing
        .iter()
        .map(|item| (item.host_id.as_str(), item))
        .collect();

    let mut seen_display_names: HashSet<String> = HashSet::new();
    let mut seen_host_ids: HashSet<String> = HashSet::new();
    let mut normalized = Vec::with_capacity(inputs.len());

    for input in inputs {
        let display_name = input.display_name.trim().to_string();
        if display_name.is_empty() {
            return Err("显示名称为必填项".to_string());
        }
        if has_control_chars(&display_name) {
            return Err("显示名称包含非法控制字符".to_string());
        }
        if !seen_display_names.insert(display_name.clone()) {
            return Err("使用此显示名称的连接已存在".to_string());
        }

        let alias = input
            .alias
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string);
        let hostname = input
            .hostname
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string);
        let identity = input
            .identity
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string);

        if let Some(ref value) = alias {
            if !is_valid_ssh_alias(value) {
                return Err("SSH 别名无效".to_string());
            }
        }
        if let Some(ref value) = hostname {
            if value.starts_with('-') || has_control_chars(value) {
                return Err("SSH 主机名无效".to_string());
            }
        }
        if let Some(ref value) = identity {
            if has_control_chars(value) {
                return Err("身份文件路径包含非法字符".to_string());
            }
        }

        let ssh_port = match input.ssh_port {
            None => None,
            Some(port) if (1..=65535).contains(&port) => Some(port as u16),
            Some(_) => return Err("SSH 端口必须在 1 到 65535 之间".to_string()),
        };

        let (host_id, resolved_alias, mut resolved_hostname) = match input.source {
            SshConnectionSource::CodexManaged => {
                let Some(host) = hostname else {
                    return Err("必须填写主机名".to_string());
                };
                let trimmed_id = input.host_id.trim();
                let id = if trimmed_id.is_empty() {
                    format!("remote-ssh-codex-managed:{}", uuid::Uuid::new_v4())
                } else {
                    if has_control_chars(trimmed_id) {
                        return Err("主机标识包含非法字符".to_string());
                    }
                    trimmed_id.to_string()
                };
                (id, alias, Some(host))
            }
            SshConnectionSource::Discovered => {
                let trimmed_id = input.host_id.trim();
                let derived_alias = alias
                    .or_else(|| trimmed_id.strip_prefix("remote-ssh:").map(str::to_string))
                    .ok_or_else(|| "发现的 SSH 连接缺少有效别名".to_string())?;
                if !is_valid_ssh_alias(&derived_alias) {
                    return Err("发现的 SSH 别名无效".to_string());
                }
                let id = if trimmed_id.is_empty() {
                    format!("remote-ssh:{derived_alias}")
                } else {
                    if has_control_chars(trimmed_id) {
                        return Err("主机标识包含非法字符".to_string());
                    }
                    trimmed_id.to_string()
                };
                (id, Some(derived_alias), hostname)
            }
        };

        if !seen_host_ids.insert(host_id.clone()) {
            return Err(format!("存在重复的连接标识：{host_id}"));
        }

        let mut resolved_port = ssh_port;
        let mut resolved_identity = identity;
        if input.source == SshConnectionSource::Discovered {
            if let Some(prev) = existing_by_id.get(host_id.as_str()) {
                if prev.alias == resolved_alias {
                    if resolved_hostname.is_none() {
                        resolved_hostname = prev.hostname.clone();
                    }
                    if resolved_port.is_none() {
                        resolved_port = prev.ssh_port;
                    }
                    if resolved_identity.is_none() {
                        resolved_identity = prev.identity.clone();
                    }
                }
            }
        }

        let extra = existing_by_id
            .get(host_id.as_str())
            .map(|item| item.extra.clone())
            .unwrap_or_default();

        normalized.push(PersistedSshConnection {
            host_id,
            display_name,
            source: input.source,
            alias: resolved_alias,
            hostname: resolved_hostname,
            ssh_port: resolved_port,
            identity: resolved_identity,
            extra,
        });
    }

    Ok(normalized)
}

fn validate_color_value(color: Option<String>) -> Result<Option<String>, String> {
    let Some(raw) = color else {
        return Ok(None);
    };
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    if trimmed.len() > 32
        || !trimmed
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '-' | '_' | '#'))
    {
        return Err("连接颜色值无效".to_string());
    }
    Ok(Some(trimmed.to_string()))
}

fn build_snapshot(
    persisted: &PersistedRemoteConnections,
    runtime_cache: &RuntimeCache,
    ssh_available: bool,
    on_ac_power: Option<bool>,
    keep_awake_active: bool,
) -> RemoteConnectionsSnapshot {
    let ssh = persisted
        .ssh_connections
        .iter()
        .map(|entry| {
            let auto_connect = persisted
                .auto_connect_by_host_id
                .get(&entry.host_id)
                .copied()
                .unwrap_or(false);
            let color = persisted.color_by_host_id.get(&entry.host_id).cloned();
            let runtime = runtime_cache
                .runtime_by_host_id
                .get(&entry.host_id)
                .cloned()
                .unwrap_or_else(RemoteHostRuntimeStatus::disconnected);
            let ssh_host = entry
                .hostname
                .clone()
                .filter(|s| !s.trim().is_empty())
                .or_else(|| entry.alias.clone())
                .unwrap_or_default();
            SshConnectionItem {
                host_id: entry.host_id.clone(),
                display_name: entry.display_name.clone(),
                source: entry.source,
                ssh_alias: entry.alias.clone(),
                ssh_host,
                ssh_port: entry.ssh_port,
                identity: entry.identity.clone(),
                auto_connect,
                color,
                runtime,
            }
        })
        .collect();

    let wsl = runtime_cache
        .wsl_distros
        .iter()
        .map(|record| {
            let host_id = record.host_id();
            let auto_connect = persisted
                .auto_connect_by_host_id
                .get(&host_id)
                .copied()
                .unwrap_or(false);
            let color = persisted.color_by_host_id.get(&host_id).cloned();
            let runtime = runtime_cache
                .runtime_by_host_id
                .get(&host_id)
                .cloned()
                .unwrap_or_else(RemoteHostRuntimeStatus::disconnected);
            WslConnectionItem {
                host_id,
                display_name: record.display_name(),
                source: "wsl".to_string(),
                distro: record.distro.clone(),
                is_default: record.is_default,
                auto_connect,
                color,
                runtime,
            }
        })
        .collect();

    RemoteConnectionsSnapshot {
        platform: current_platform().to_string(),
        ssh_available,
        wsl_available: runtime_cache.wsl_available,
        ssh,
        wsl,
        keep_remote_control_awake_while_plugged_in: persisted
            .keep_remote_control_awake_while_plugged_in,
        keep_awake_active,
        on_ac_power,
    }
}

fn save_ssh_in(
    codex_home: &Path,
    state: &RemoteConnectionsState,
    connections: Vec<ManagedSshConnectionInput>,
) -> Result<PersistedRemoteConnections, String> {
    let _storage_guard = state
        .storage_lock
        .lock()
        .map_err(|_| "远程连接配置锁不可用".to_string())?;
    let mut persisted = load_persisted_in(codex_home)?;
    let previous_connections = persisted.ssh_connections.clone();
    let normalized = validate_and_normalize_ssh_inputs(connections, &previous_connections)?;

    let new_ids: HashSet<&str> = normalized.iter().map(|c| c.host_id.as_str()).collect();
    let mut removed_ids = Vec::new();
    let mut modified_target_ids = Vec::new();

    for old in &previous_connections {
        if !new_ids.contains(old.host_id.as_str()) {
            removed_ids.push(old.host_id.clone());
        } else if let Some(updated) = normalized.iter().find(|c| c.host_id == old.host_id) {
            if updated.hostname != old.hostname
                || updated.ssh_port != old.ssh_port
                || updated.identity != old.identity
                || updated.alias != old.alias
            {
                modified_target_ids.push(old.host_id.clone());
            }
        }
    }

    for removed in &removed_ids {
        persisted.auto_connect_by_host_id.remove(removed);
        persisted.color_by_host_id.remove(removed);
    }
    persisted.ssh_connections = normalized;

    save_persisted_in(codex_home, &persisted)?;

    if let Ok(mut rt) = state.runtime.lock() {
        for removed in &removed_ids {
            rt.runtime_by_host_id.remove(removed);
            let gen = rt.op_gen_by_host_id.entry(removed.clone()).or_insert(0);
            *gen = gen.wrapping_add(1);
        }
        for modified in &modified_target_ids {
            rt.runtime_by_host_id.remove(modified);
            let gen = rt.op_gen_by_host_id.entry(modified.clone()).or_insert(0);
            *gen = gen.wrapping_add(1);
        }
    }

    Ok(persisted)
}

fn add_resolved_ssh_aliases_in(
    codex_home: &Path,
    state: &RemoteConnectionsState,
    resolved_entries: Vec<(String, Option<ResolvedSshConfig>)>,
) -> Result<PersistedRemoteConnections, String> {
    let _storage_guard = state
        .storage_lock
        .lock()
        .map_err(|_| "远程连接配置锁不可用".to_string())?;
    let mut persisted = load_persisted_in(codex_home)?;

    let mut existing_host_ids: HashSet<String> = persisted
        .ssh_connections
        .iter()
        .map(|c| c.host_id.clone())
        .collect();
    let mut existing_aliases: HashSet<String> = persisted
        .ssh_connections
        .iter()
        .filter_map(|c| c.alias.clone())
        .collect();
    let mut existing_names: HashSet<String> = persisted
        .ssh_connections
        .iter()
        .map(|c| c.display_name.clone())
        .collect();

    let mut changed = false;

    for (raw_alias, resolved) in resolved_entries {
        let alias = raw_alias.trim().to_string();
        if !is_valid_ssh_alias(&alias) {
            continue;
        }
        let host_id = format!("remote-ssh:{alias}");
        if existing_host_ids.contains(&host_id) || existing_aliases.contains(&alias) {
            continue;
        }

        let mut display_name = alias.clone();
        if existing_names.contains(&display_name) {
            let mut suffix = 2usize;
            loop {
                let candidate = format!("{alias} ({suffix})");
                if !existing_names.contains(&candidate) {
                    display_name = candidate;
                    break;
                }
                suffix += 1;
            }
        }

        let (hostname, ssh_port, identity) = match resolved {
            Some(cfg) => (
                cfg.hostname.or_else(|| Some(alias.clone())),
                cfg.port,
                cfg.identity,
            ),
            None => (Some(alias.clone()), None, None),
        };

        persisted.ssh_connections.push(PersistedSshConnection {
            host_id: host_id.clone(),
            display_name: display_name.clone(),
            source: SshConnectionSource::Discovered,
            alias: Some(alias.clone()),
            hostname,
            ssh_port,
            identity,
            extra: Map::new(),
        });

        existing_host_ids.insert(host_id);
        existing_aliases.insert(alias);
        existing_names.insert(display_name);
        changed = true;
    }

    if changed {
        save_persisted_in(codex_home, &persisted)?;
    }
    Ok(persisted)
}

fn set_color_in(
    codex_home: &Path,
    state: &RemoteConnectionsState,
    host_id: &str,
    color: Option<String>,
) -> Result<PersistedRemoteConnections, String> {
    let trimmed_id = host_id.trim();
    if trimmed_id.is_empty() || has_control_chars(trimmed_id) {
        return Err("无效的主机标识".to_string());
    }
    let validated_color = validate_color_value(color)?;

    let _storage_guard = state
        .storage_lock
        .lock()
        .map_err(|_| "远程连接配置锁不可用".to_string())?;
    let mut persisted = load_persisted_in(codex_home)?;
    match validated_color {
        Some(value) => {
            persisted
                .color_by_host_id
                .insert(trimmed_id.to_string(), value);
        }
        None => {
            persisted.color_by_host_id.remove(trimmed_id);
        }
    }
    save_persisted_in(codex_home, &persisted)?;
    Ok(persisted)
}

fn set_keep_awake_in(
    codex_home: &Path,
    state: &RemoteConnectionsState,
    enabled: bool,
    remote_control_active: bool,
    on_ac_power: Option<bool>,
) -> Result<KeepAwakeResult, String> {
    {
        let _storage_guard = state
            .storage_lock
            .lock()
            .map_err(|_| "远程连接配置锁不可用".to_string())?;
        let mut persisted = load_persisted_in(codex_home)?;
        persisted.keep_remote_control_awake_while_plugged_in = enabled;
        save_persisted_in(codex_home, &persisted)?;
    }

    let active = compute_keep_awake_active(enabled, remote_control_active, on_ac_power);
    state.keep_awake.apply(active);
    if let Ok(mut rt) = state.runtime.lock() {
        rt.remote_control_active = remote_control_active;
        rt.keep_awake_active = active;
    }

    Ok(KeepAwakeResult {
        enabled,
        active,
        on_ac_power,
    })
}

async fn ensure_wsl_discovered(state: &RemoteConnectionsState, force: bool) {
    let needs_discovery = {
        let rt = state.runtime.lock().ok();
        force || rt.is_none_or(|guard| !guard.wsl_initialized)
    };
    if !needs_discovery {
        return;
    }
    let (wsl_available, distros) = discover_wsl_distros_windows().await;
    if let Ok(mut rt) = state.runtime.lock() {
        rt.wsl_available = wsl_available;
        rt.wsl_distros = distros;
        rt.wsl_initialized = true;
    }
}

fn find_probe_target(
    persisted: &PersistedRemoteConnections,
    wsl_distros: &[WslDistroRecord],
    host_id: &str,
) -> Option<ProbeTarget> {
    if let Some(ssh) = persisted
        .ssh_connections
        .iter()
        .find(|item| item.host_id == host_id)
    {
        return Some(ProbeTarget::Ssh(ssh.clone()));
    }
    if let Some(wsl) = wsl_distros.iter().find(|item| item.host_id() == host_id) {
        return Some(ProbeTarget::Wsl(wsl.distro.clone()));
    }
    None
}

fn snapshot_now(
    codex_home: &Path,
    state: &RemoteConnectionsState,
) -> Result<RemoteConnectionsSnapshot, String> {
    let persisted = {
        let _guard = state
            .storage_lock
            .lock()
            .map_err(|_| "远程连接配置锁不可用".to_string())?;
        load_persisted_in(codex_home)?
    };
    let ssh_available = find_ssh_executable().is_some();
    let on_ac_power = query_ac_power_status();
    let keep_awake_active = state.keep_awake.is_active();
    let rt = state
        .runtime
        .lock()
        .map_err(|_| "远程连接运行态锁不可用".to_string())?;
    Ok(build_snapshot(
        &persisted,
        &rt,
        ssh_available,
        on_ac_power,
        keep_awake_active,
    ))
}

#[tauri::command]
pub async fn remote_connections_list(
    state: State<'_, RemoteConnectionsState>,
) -> Result<RemoteConnectionsSnapshot, String> {
    let codex_home = codex_home_dir();
    ensure_wsl_discovered(&state, false).await;
    snapshot_now(&codex_home, &state)
}

#[tauri::command]
pub async fn remote_connections_refresh(
    state: State<'_, RemoteConnectionsState>,
) -> Result<RemoteConnectionsSnapshot, String> {
    let codex_home = codex_home_dir();
    ensure_wsl_discovered(&state, true).await;

    let ssh_config_path = default_ssh_config_path();

    let (persisted, wsl_distros, remote_control_active) = {
        let _guard = state
            .storage_lock
            .lock()
            .map_err(|_| "远程连接配置锁不可用".to_string())?;
        let persisted = load_persisted_in(&codex_home)?;
        let (wsl_distros, remote_control_active) = state
            .runtime
            .lock()
            .map(|rt| (rt.wsl_distros.clone(), rt.remote_control_active))
            .map_err(|_| "远程连接运行态锁不可用".to_string())?;
        (persisted, wsl_distros, remote_control_active)
    };

    // Re-resolve discovered SSH aliases via read-only `ssh -G` to keep metadata current.
    let mut updated_resolved: HashMap<String, ResolvedSshConfig> = HashMap::new();
    for entry in &persisted.ssh_connections {
        if entry.source == SshConnectionSource::Discovered {
            if let Some(alias) = entry.alias.as_deref() {
                if let Some(cfg) =
                    resolve_ssh_alias_via_ssh_g(alias, ssh_config_path.as_deref()).await
                {
                    updated_resolved.insert(entry.host_id.clone(), cfg);
                }
            }
        }
    }

    let persisted = if !updated_resolved.is_empty() {
        let _guard = state
            .storage_lock
            .lock()
            .map_err(|_| "远程连接配置锁不可用".to_string())?;
        let mut current = load_persisted_in(&codex_home)?;
        let mut changed = false;
        for entry in &mut current.ssh_connections {
            if let Some(cfg) = updated_resolved.get(&entry.host_id) {
                if let Some(host) = cfg.hostname.as_ref() {
                    if entry.hostname.as_deref() != Some(host.as_str()) {
                        entry.hostname = Some(host.clone());
                        changed = true;
                    }
                }
                if cfg.port.is_some() && entry.ssh_port != cfg.port {
                    entry.ssh_port = cfg.port;
                    changed = true;
                }
                if cfg.identity.is_some() && entry.identity != cfg.identity {
                    entry.identity = cfg.identity.clone();
                    changed = true;
                }
            }
        }
        if changed {
            save_persisted_in(&codex_home, &current)?;
        }
        current
    } else {
        persisted
    };

    // Sync keep-awake with current AC power status.
    let on_ac_power = query_ac_power_status();
    let keep_awake_active = compute_keep_awake_active(
        persisted.keep_remote_control_awake_while_plugged_in,
        remote_control_active,
        on_ac_power,
    );
    state.keep_awake.apply(keep_awake_active);
    if let Ok(mut rt) = state.runtime.lock() {
        rt.keep_awake_active = keep_awake_active;
    }

    // Collect hosts with autoConnect == true that are not mid-operation and probe them concurrently.
    let mut probe_jobs: Vec<(String, u64, ProbeTarget, Option<String>)> = Vec::new();
    {
        let mut rt = state
            .runtime
            .lock()
            .map_err(|_| "远程连接运行态锁不可用".to_string())?;

        let mut all_targets: Vec<(String, ProbeTarget)> = persisted
            .ssh_connections
            .iter()
            .map(|c| (c.host_id.clone(), ProbeTarget::Ssh(c.clone())))
            .collect();
        for wsl in &wsl_distros {
            all_targets.push((wsl.host_id(), ProbeTarget::Wsl(wsl.distro.clone())));
        }

        for (host_id, target) in all_targets {
            let auto_connect = persisted
                .auto_connect_by_host_id
                .get(&host_id)
                .copied()
                .unwrap_or(false);
            if !auto_connect {
                rt.runtime_by_host_id
                    .insert(host_id, RemoteHostRuntimeStatus::disconnected());
                continue;
            }
            let existing = rt.runtime_by_host_id.get(&host_id);
            if existing.is_some_and(|status| {
                matches!(
                    status.state,
                    RemoteConnectionState::Connecting | RemoteConnectionState::Restarting
                )
            }) {
                continue;
            }
            let prev_version = existing.and_then(|status| {
                if status.state == RemoteConnectionState::Connected {
                    status.app_server_version.clone()
                } else {
                    None
                }
            });
            let op_gen = *rt.op_gen_by_host_id.get(&host_id).unwrap_or(&0);
            probe_jobs.push((host_id, op_gen, target, prev_version));
        }
    }

    if !probe_jobs.is_empty() {
        let mut join_set = JoinSet::new();
        for (host_id, op_gen, target, prev_version) in probe_jobs {
            join_set.spawn(async move {
                let result = run_probe(&target, prev_version.as_deref()).await;
                (host_id, op_gen, result)
            });
        }

        while let Some(joined) = join_set.join_next().await {
            if let Ok((host_id, expected_gen, result)) = joined {
                if let Ok(mut rt) = state.runtime.lock() {
                    let current_gen = *rt.op_gen_by_host_id.get(&host_id).unwrap_or(&0);
                    if current_gen == expected_gen {
                        rt.runtime_by_host_id.insert(host_id, result);
                    }
                }
            }
        }
    }

    snapshot_now(&codex_home, &state)
}

#[tauri::command]
pub async fn remote_connections_discover_ssh(
    _state: State<'_, RemoteConnectionsState>,
) -> Result<DiscoverSshResult, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let Some(config_path) = default_ssh_config_path() else {
            return Ok(DiscoverSshResult {
                ssh_aliases: Vec::new(),
                config_exists: false,
            });
        };
        discover_ssh_aliases_in(&config_path, dirs::home_dir().as_deref())
    })
    .await
    .map_err(|error| format!("扫描 SSH 配置失败：{error}"))?
}

#[tauri::command]
pub async fn remote_connections_save_ssh(
    state: State<'_, RemoteConnectionsState>,
    connections: Vec<ManagedSshConnectionInput>,
) -> Result<RemoteConnectionsSnapshot, String> {
    let codex_home = codex_home_dir();
    ensure_wsl_discovered(&state, false).await;
    let _ = save_ssh_in(&codex_home, &state, connections)?;
    snapshot_now(&codex_home, &state)
}

#[tauri::command]
pub async fn remote_connections_add_ssh_aliases(
    state: State<'_, RemoteConnectionsState>,
    aliases: Vec<String>,
) -> Result<RemoteConnectionsSnapshot, String> {
    let codex_home = codex_home_dir();
    ensure_wsl_discovered(&state, false).await;

    let ssh_config_path = default_ssh_config_path();
    let mut seen_input: HashSet<String> = HashSet::new();
    let mut resolved_entries = Vec::new();
    for raw in aliases {
        let alias = raw.trim().to_string();
        if !is_valid_ssh_alias(&alias) || !seen_input.insert(alias.clone()) {
            continue;
        }
        let resolved = resolve_ssh_alias_via_ssh_g(&alias, ssh_config_path.as_deref()).await;
        resolved_entries.push((alias, resolved));
    }

    let _ = add_resolved_ssh_aliases_in(&codex_home, &state, resolved_entries)?;
    snapshot_now(&codex_home, &state)
}

#[tauri::command]
pub async fn remote_connections_set_auto_connect(
    state: State<'_, RemoteConnectionsState>,
    host_id: String,
    auto_connect: bool,
) -> Result<RemoteConnectionToggleResult, String> {
    let codex_home = codex_home_dir();
    let trimmed_id = host_id.trim().to_string();
    if trimmed_id.is_empty() || has_control_chars(&trimmed_id) {
        return Err("无效的主机标识".to_string());
    }

    if trimmed_id.starts_with("remote-wsl:") {
        ensure_wsl_discovered(&state, false).await;
    }

    let mut target = {
        let _storage_guard = state
            .storage_lock
            .lock()
            .map_err(|_| "远程连接配置锁不可用".to_string())?;
        let persisted = load_persisted_in(&codex_home)?;
        let rt = state
            .runtime
            .lock()
            .map_err(|_| "远程连接运行态锁不可用".to_string())?;
        find_probe_target(&persisted, &rt.wsl_distros, &trimmed_id)
    };

    if target.is_none() && trimmed_id.starts_with("remote-wsl:") {
        ensure_wsl_discovered(&state, true).await;
        let _storage_guard = state
            .storage_lock
            .lock()
            .map_err(|_| "远程连接配置锁不可用".to_string())?;
        let persisted = load_persisted_in(&codex_home)?;
        let rt = state
            .runtime
            .lock()
            .map_err(|_| "远程连接运行态锁不可用".to_string())?;
        target = find_probe_target(&persisted, &rt.wsl_distros, &trimmed_id);
    }

    let Some(target) = target else {
        return Err(format!("未找到远程连接：{trimmed_id}"));
    };

    {
        let _storage_guard = state
            .storage_lock
            .lock()
            .map_err(|_| "远程连接配置锁不可用".to_string())?;
        let mut persisted = load_persisted_in(&codex_home)?;
        persisted
            .auto_connect_by_host_id
            .insert(trimmed_id.clone(), auto_connect);
        save_persisted_in(&codex_home, &persisted)?;
    }

    if !auto_connect {
        let disconnected = RemoteHostRuntimeStatus::disconnected();
        if let Ok(mut rt) = state.runtime.lock() {
            let gen = rt.op_gen_by_host_id.entry(trimmed_id.clone()).or_insert(0);
            *gen = gen.wrapping_add(1);
            rt.runtime_by_host_id
                .insert(trimmed_id.clone(), disconnected.clone());
        }
        let snapshot = snapshot_now(&codex_home, &state)?;
        return Ok(RemoteConnectionToggleResult {
            snapshot,
            host_id: trimmed_id,
            runtime: disconnected,
        });
    }

    let op_gen = {
        let mut rt = state
            .runtime
            .lock()
            .map_err(|_| "远程连接运行态锁不可用".to_string())?;
        let gen = rt.op_gen_by_host_id.entry(trimmed_id.clone()).or_insert(0);
        *gen = gen.wrapping_add(1);
        let current_gen = *gen;
        rt.runtime_by_host_id
            .insert(trimmed_id.clone(), RemoteHostRuntimeStatus::connecting());
        current_gen
    };

    let probed = run_probe(&target, None).await;

    let final_runtime = {
        let mut rt = state
            .runtime
            .lock()
            .map_err(|_| "远程连接运行态锁不可用".to_string())?;
        let current_gen = *rt.op_gen_by_host_id.get(&trimmed_id).unwrap_or(&0);
        if current_gen == op_gen {
            rt.runtime_by_host_id
                .insert(trimmed_id.clone(), probed.clone());
            probed
        } else {
            rt.runtime_by_host_id
                .get(&trimmed_id)
                .cloned()
                .unwrap_or_else(RemoteHostRuntimeStatus::disconnected)
        }
    };

    let snapshot = snapshot_now(&codex_home, &state)?;
    Ok(RemoteConnectionToggleResult {
        snapshot,
        host_id: trimmed_id,
        runtime: final_runtime,
    })
}

#[tauri::command]
pub async fn remote_connections_restart(
    state: State<'_, RemoteConnectionsState>,
    host_id: String,
    intent: String,
) -> Result<RemoteConnectionToggleResult, String> {
    let codex_home = codex_home_dir();
    let trimmed_id = host_id.trim().to_string();
    if trimmed_id.is_empty() || has_control_chars(&trimmed_id) {
        return Err("无效的主机标识".to_string());
    }
    let normalized_intent = intent.trim().to_ascii_lowercase();
    if !matches!(normalized_intent.as_str(), "restart" | "reconnect") {
        return Err("无效的重启意图，仅支持 restart 或 reconnect".to_string());
    }

    if trimmed_id.starts_with("remote-wsl:") {
        ensure_wsl_discovered(&state, false).await;
    }

    let mut target = {
        let _storage_guard = state
            .storage_lock
            .lock()
            .map_err(|_| "远程连接配置锁不可用".to_string())?;
        let persisted = load_persisted_in(&codex_home)?;
        let rt = state
            .runtime
            .lock()
            .map_err(|_| "远程连接运行态锁不可用".to_string())?;
        find_probe_target(&persisted, &rt.wsl_distros, &trimmed_id)
    };

    if target.is_none() && trimmed_id.starts_with("remote-wsl:") {
        ensure_wsl_discovered(&state, true).await;
        let _storage_guard = state
            .storage_lock
            .lock()
            .map_err(|_| "远程连接配置锁不可用".to_string())?;
        let persisted = load_persisted_in(&codex_home)?;
        let rt = state
            .runtime
            .lock()
            .map_err(|_| "远程连接运行态锁不可用".to_string())?;
        target = find_probe_target(&persisted, &rt.wsl_distros, &trimmed_id);
    }

    let Some(target) = target else {
        return Err(format!("未找到远程连接：{trimmed_id}"));
    };

    {
        let _storage_guard = state
            .storage_lock
            .lock()
            .map_err(|_| "远程连接配置锁不可用".to_string())?;
        let mut persisted = load_persisted_in(&codex_home)?;
        persisted
            .auto_connect_by_host_id
            .insert(trimmed_id.clone(), true);
        save_persisted_in(&codex_home, &persisted)?;
    }

    let pending_status = if normalized_intent == "restart" {
        RemoteHostRuntimeStatus::restarting()
    } else {
        RemoteHostRuntimeStatus::connecting()
    };

    let op_gen = {
        let mut rt = state
            .runtime
            .lock()
            .map_err(|_| "远程连接运行态锁不可用".to_string())?;
        let gen = rt.op_gen_by_host_id.entry(trimmed_id.clone()).or_insert(0);
        *gen = gen.wrapping_add(1);
        let current_gen = *gen;
        rt.runtime_by_host_id
            .insert(trimmed_id.clone(), pending_status);
        current_gen
    };

    let probed = run_probe(&target, None).await;

    let final_runtime = {
        let mut rt = state
            .runtime
            .lock()
            .map_err(|_| "远程连接运行态锁不可用".to_string())?;
        let current_gen = *rt.op_gen_by_host_id.get(&trimmed_id).unwrap_or(&0);
        if current_gen == op_gen {
            rt.runtime_by_host_id
                .insert(trimmed_id.clone(), probed.clone());
            probed
        } else {
            rt.runtime_by_host_id
                .get(&trimmed_id)
                .cloned()
                .unwrap_or_else(RemoteHostRuntimeStatus::disconnected)
        }
    };

    let snapshot = snapshot_now(&codex_home, &state)?;
    Ok(RemoteConnectionToggleResult {
        snapshot,
        host_id: trimmed_id,
        runtime: final_runtime,
    })
}

#[tauri::command]
pub async fn remote_connections_set_color(
    state: State<'_, RemoteConnectionsState>,
    host_id: String,
    color: Option<String>,
) -> Result<RemoteConnectionsSnapshot, String> {
    let codex_home = codex_home_dir();
    ensure_wsl_discovered(&state, false).await;
    let _ = set_color_in(&codex_home, &state, &host_id, color)?;
    snapshot_now(&codex_home, &state)
}

#[tauri::command]
pub async fn remote_connections_set_keep_awake(
    state: State<'_, RemoteConnectionsState>,
    enabled: bool,
    remote_control_active: bool,
) -> Result<KeepAwakeResult, String> {
    let codex_home = codex_home_dir();
    let on_ac_power = query_ac_power_status();
    set_keep_awake_in(
        &codex_home,
        &state,
        enabled,
        remote_control_active,
        on_ac_power,
    )
}

// Unused import suppression if Arc is reserved for future multi-host extensions.
#[allow(dead_code)]
fn _assert_send_sync() {
    fn assert_impl<T: Send + Sync>() {}
    assert_impl::<Arc<RemoteConnectionsState>>();
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    struct TempDirGuard {
        path: PathBuf,
    }

    impl TempDirGuard {
        fn new(label: &str) -> Self {
            let path = std::env::temp_dir().join(format!(
                "codex-remote-connections-{label}-{}",
                uuid::Uuid::new_v4()
            ));
            fs::create_dir_all(&path).expect("create isolated temp dir");
            Self { path }
        }
    }

    impl Drop for TempDirGuard {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.path);
        }
    }

    #[test]
    fn ssh_config_discovers_single_and_multi_aliases_and_filters_wildcards_and_colima() {
        let dir = TempDirGuard::new("ssh-basic");
        let ssh_dir = dir.path.join(".ssh");
        fs::create_dir_all(&ssh_dir).unwrap();
        let config = ssh_dir.join("config");
        fs::write(
            &config,
            "\u{feff}# Global settings\n\
             Host *\n\
               ServerAliveInterval 60\n\
             Host prod-api staging-api *.internal !excluded-box box? node[0-9]\n\
               User deploy\n\
             Host colima\n\
               HostName 127.0.0.1\n\
             Host Colima\n\
               HostName 127.0.0.1\n\
             Host=alpha-box # inline comment\n\
               HostName 10.0.0.5\n\
             Host \"zeta-box\"\n\
               HostName 10.0.0.6\n",
        )
        .unwrap();

        let result = discover_ssh_aliases_in(&config, Some(&dir.path)).unwrap();
        assert!(result.config_exists);
        assert_eq!(
            result.ssh_aliases,
            vec![
                "alpha-box".to_string(),
                "prod-api".to_string(),
                "staging-api".to_string(),
                "zeta-box".to_string(),
            ]
        );
    }

    #[test]
    fn ssh_config_missing_file_returns_empty_and_config_exists_false() {
        let dir = TempDirGuard::new("ssh-missing");
        let missing = dir.path.join(".ssh").join("config");
        let result = discover_ssh_aliases_in(&missing, Some(&dir.path)).unwrap();
        assert!(!result.config_exists);
        assert!(result.ssh_aliases.is_empty());
    }

    #[test]
    fn ssh_config_recursive_include_relative_tilde_glob_and_cycle_safe() {
        let dir = TempDirGuard::new("ssh-include");
        let ssh_dir = dir.path.join(".ssh");
        let conf_d = ssh_dir.join("conf.d");
        let tilde_dir = dir.path.join("extra-ssh");
        fs::create_dir_all(&conf_d).unwrap();
        fs::create_dir_all(&tilde_dir).unwrap();

        let main_config = ssh_dir.join("config");
        let a_conf = conf_d.join("a.conf");
        let b_conf = conf_d.join("b.conf");
        let ignored_txt = conf_d.join("notes.txt");
        let tilde_conf = tilde_dir.join("home-extra.conf");

        fs::write(
            &main_config,
            "Include conf.d/*.conf\n\
             Include ~/extra-ssh/home-extra.conf\n\
             Include nonexistent/*.conf\n\
             Host root-host\n\
               HostName 10.1.0.1\n",
        )
        .unwrap();

        // Direct cycle back to main config and cross-cycle between a.conf and b.conf.
        fs::write(
            &a_conf,
            "Include config\n\
             Include conf.d/b.conf\n\
             Host alpha-inc\n\
               HostName 10.1.0.2\n",
        )
        .unwrap();

        fs::write(
            &b_conf,
            "Include conf.d/a.conf\n\
             Host beta-inc colima\n\
               HostName 10.1.0.3\n",
        )
        .unwrap();

        fs::write(
            &ignored_txt,
            "Host should-not-appear\n",
        )
        .unwrap();

        fs::write(
            &tilde_conf,
            "Include ~/extra-ssh/home-extra.conf\n\
             Host tilde-host\n\
               HostName 10.1.0.4\n",
        )
        .unwrap();

        let result = discover_ssh_aliases_in(&main_config, Some(&dir.path)).unwrap();
        assert!(result.config_exists);
        assert_eq!(
            result.ssh_aliases,
            vec![
                "alpha-inc".to_string(),
                "beta-inc".to_string(),
                "root-host".to_string(),
                "tilde-host".to_string(),
            ]
        );
    }

    #[test]
    fn ssh_g_output_parser_extracts_first_hostname_port_and_non_none_identity() {
        let sample = "\
host dev-box\n\
user alice\n\
hostname 192.168.50.10\n\
port 2222\n\
identityfile none\n\
identityfile ~/.ssh/id_ed25519_work\n\
identityfile ~/.ssh/id_rsa\n";
        let parsed = parse_ssh_g_output(sample);
        assert_eq!(parsed.hostname.as_deref(), Some("192.168.50.10"));
        assert_eq!(parsed.port, Some(2222));
        assert_eq!(parsed.identity.as_deref(), Some("~/.ssh/id_ed25519_work"));

        let no_id = parse_ssh_g_output("hostname example.com\nport invalid\nidentityfile none\n");
        assert_eq!(no_id.hostname.as_deref(), Some("example.com"));
        assert_eq!(no_id.port, None);
        assert_eq!(no_id.identity, None);
    }

    #[test]
    fn wsl_decoder_handles_utf16le_bom_null_heuristic_cjk_and_utf8() {
        let text = "  NAME              STATE           VERSION\r\n* Ubuntu-24.04      Stopped         2\r\n";

        // 1. UTF-16LE with BOM
        let mut with_bom = vec![0xFF, 0xFE];
        for unit in text.encode_utf16() {
            with_bom.extend_from_slice(&unit.to_le_bytes());
        }
        assert_eq!(
            decode_wsl_output(&with_bom),
            "NAME              STATE           VERSION\n* Ubuntu-24.04      Stopped         2"
        );

        // 2. UTF-16LE without BOM (real Windows wsl.exe --list --verbose format)
        let mut no_bom = Vec::new();
        for unit in text.encode_utf16() {
            no_bom.extend_from_slice(&unit.to_le_bytes());
        }
        assert_eq!(
            decode_wsl_output(&no_bom),
            "NAME              STATE           VERSION\n* Ubuntu-24.04      Stopped         2"
        );

        // 3. CJK UTF-16LE without BOM
        let cjk = "默认发行版: Ubuntu-24.04\r\n默认版本: 2\r\n";
        let mut cjk_bytes = Vec::new();
        for unit in cjk.encode_utf16() {
            cjk_bytes.extend_from_slice(&unit.to_le_bytes());
        }
        assert_eq!(
            decode_wsl_output(&cjk_bytes),
            "默认发行版: Ubuntu-24.04\n默认版本: 2"
        );

        // 4. UTF-8 with BOM
        let mut utf8_bom = vec![0xEF, 0xBB, 0xBF];
        utf8_bom.extend_from_slice(text.as_bytes());
        assert_eq!(
            decode_wsl_output(&utf8_bom),
            "NAME              STATE           VERSION\n* Ubuntu-24.04      Stopped         2"
        );

        // 5. Plain UTF-8 & empty
        assert_eq!(decode_wsl_output(b"plain\r\nline"), "plain\nline");
        assert_eq!(decode_wsl_output(b""), "");
    }

    #[test]
    fn wsl_verbose_parser_keeps_only_wsl2_and_places_default_first() {
        let sample = "\
  NAME              STATE           VERSION\n\
  docker-desktop    Stopped         2\n\
  Legacy-Ubuntu     Stopped         1\n\
* Ubuntu-24.04      Running         2\n\
  Debian            Stopped         2\n";
        let parsed = parse_wsl_verbose_list(sample);
        assert_eq!(
            parsed,
            vec![
                WslDistroRecord {
                    distro: "Ubuntu-24.04".to_string(),
                    is_default: true,
                },
                WslDistroRecord {
                    distro: "docker-desktop".to_string(),
                    is_default: false,
                },
                WslDistroRecord {
                    distro: "Debian".to_string(),
                    is_default: false,
                },
            ]
        );
        assert_eq!(parsed[0].host_id(), "remote-wsl:Ubuntu-24.04");
        assert_eq!(parsed[0].display_name(), "WSL: Ubuntu-24.04");
    }

    #[test]
    fn semver_extraction_and_minimum_version_checks() {
        assert_eq!(
            extract_semver("codex-cli 0.165.0\n").as_deref(),
            Some("0.165.0")
        );
        assert_eq!(
            extract_semver("Welcome to server 2.0\ncodex 0.141.0-alpha.2\n").as_deref(),
            Some("0.141.0-alpha.2")
        );
        assert_eq!(
            extract_semver("v0.140.9+git.abc").as_deref(),
            Some("0.140.9")
        );
        assert_eq!(extract_semver("no version here"), None);

        assert!(!is_version_at_least("0.140.9", MIN_REQUIRED_CODEX_VERSION));
        assert!(!is_version_at_least("0.99.99", MIN_REQUIRED_CODEX_VERSION));
        assert!(!is_version_at_least(
            "0.141.0-alpha.1",
            MIN_REQUIRED_CODEX_VERSION
        ));
        assert!(is_version_at_least("0.141.0", MIN_REQUIRED_CODEX_VERSION));
        assert!(is_version_at_least(
            "0.141.1-alpha.1",
            MIN_REQUIRED_CODEX_VERSION
        ));
        assert!(is_version_at_least("0.165.0", MIN_REQUIRED_CODEX_VERSION));
        assert!(is_version_at_least("1.0.0", MIN_REQUIRED_CODEX_VERSION));
    }

    #[test]
    fn probe_classification_never_fakes_connected_and_maps_error_codes() {
        let missing = classify_ssh_probe_output(Some(86), "", "", None);
        assert_eq!(missing.state, RemoteConnectionState::Error);
        assert_eq!(
            missing.error.as_ref().map(|e| e.code),
            Some(RemoteConnectionErrorCode::RemoteCodexNotFound)
        );

        let outdated = classify_ssh_probe_output(Some(0), "codex-cli 0.140.5\n", "", None);
        assert_eq!(outdated.state, RemoteConnectionState::Error);
        let err = outdated.error.expect("outdated error");
        assert_eq!(err.code, RemoteConnectionErrorCode::UpdateRequired);
        assert_eq!(err.current_version.as_deref(), Some("0.140.5"));
        assert_eq!(
            err.min_required_version.as_deref(),
            Some(MIN_REQUIRED_CODEX_VERSION)
        );

        let ok = classify_ssh_probe_output(Some(0), "codex-cli 0.165.0\n", "", None);
        assert_eq!(ok.state, RemoteConnectionState::Connected);
        assert_eq!(ok.app_server_version.as_deref(), Some("0.165.0"));
        assert_eq!(ok.installed_codex_version.as_deref(), Some("0.165.0"));
        assert!(ok.error.is_none());

        let restart_needed =
            classify_ssh_probe_output(Some(0), "codex-cli 0.166.0\n", "", Some("0.165.0"));
        assert_eq!(restart_needed.state, RemoteConnectionState::Connected);
        assert_eq!(
            restart_needed.error.as_ref().map(|e| e.code),
            Some(RemoteConnectionErrorCode::RestartRequired)
        );
        assert_eq!(
            restart_needed
                .error
                .as_ref()
                .and_then(|e| e.installed_version.as_deref()),
            Some("0.166.0")
        );

        let unreachable = classify_ssh_probe_output(
            Some(255),
            "",
            "ssh: connect to host 192.0.2.1 port 22: Connection timed out\n",
            None,
        );
        assert_eq!(unreachable.state, RemoteConnectionState::Error);
        assert_eq!(
            unreachable.error.as_ref().map(|e| e.code),
            Some(RemoteConnectionErrorCode::SshUnreachable)
        );
        assert!(unreachable
            .error
            .unwrap()
            .message
            .contains("Connection timed out"));

        let unparseable = classify_ssh_probe_output(Some(0), "hello world", "", None);
        assert_eq!(unparseable.state, RemoteConnectionState::Error);
        assert_eq!(
            unparseable.error.as_ref().map(|e| e.code),
            Some(RemoteConnectionErrorCode::ConnectionFailed)
        );

        let wsl_docker = classify_wsl_probe_output(
            Some(127),
            "",
            "<3>WSL (123) ERROR: CreateProcessEntryCommon: execvpe(/usr/bin/bash) failed: No such file or directory",
            None,
        );
        assert_eq!(wsl_docker.state, RemoteConnectionState::Error);
        assert_eq!(
            wsl_docker.error.as_ref().map(|e| e.code),
            Some(RemoteConnectionErrorCode::WslUnavailable)
        );

        let wsl_outdated = classify_wsl_probe_output(Some(0), "codex-cli 0.140.0", "", None);
        assert_eq!(wsl_outdated.state, RemoteConnectionState::Error);
        assert_eq!(
            wsl_outdated.error.as_ref().map(|e| e.code),
            Some(RemoteConnectionErrorCode::UpdateRequired)
        );
        assert!(wsl_outdated
            .error
            .unwrap()
            .message
            .contains("WSL 发行版"));
    }

    #[test]
    fn crud_color_delete_cleanup_and_atomic_codex_home_round_trip() {
        let dir = TempDirGuard::new("crud");
        let codex_home = dir.path.join("codex-home");
        let state = RemoteConnectionsState::default();

        // Seed unknown extra field to ensure schema forward-compatibility.
        fs::create_dir_all(&codex_home).unwrap();
        fs::write(
            remote_connections_storage_path(&codex_home),
            serde_json::to_string_pretty(&json!({
                "version": 1,
                "sshConnections": [],
                "autoConnectByHostId": {
                    "remote-wsl:Ubuntu-24.04": true
                },
                "colorByHostId": {
                    "remote-wsl:Ubuntu-24.04": "green"
                },
                "keepRemoteControlAwakeWhilePluggedIn": false,
                "futureField": "preserve-me"
            }))
            .unwrap(),
        )
        .unwrap();

        // 1. Add manual SSH connection
        let saved = save_ssh_in(
            &codex_home,
            &state,
            vec![ManagedSshConnectionInput {
                host_id: String::new(),
                display_name: "Build Box".to_string(),
                source: SshConnectionSource::CodexManaged,
                alias: None,
                hostname: Some("dev@build.example.com".to_string()),
                ssh_port: Some(2222),
                identity: Some("~/.ssh/id_ed25519".to_string()),
            }],
        )
        .unwrap();
        assert_eq!(saved.ssh_connections.len(), 1);
        let manual_id = saved.ssh_connections[0].host_id.clone();
        assert!(manual_id.starts_with("remote-ssh-codex-managed:"));

        // 2. Add discovered aliases (deduplicating repeated/existing alias)
        let after_aliases = add_resolved_ssh_aliases_in(
            &codex_home,
            &state,
            vec![
                (
                    "prod".to_string(),
                    Some(ResolvedSshConfig {
                        hostname: Some("10.0.0.10".to_string()),
                        port: Some(22),
                        identity: Some("~/.ssh/prod_key".to_string()),
                    }),
                ),
                ("prod".to_string(), None),
                ("colima".to_string(), None),
            ],
        )
        .unwrap();
        assert_eq!(after_aliases.ssh_connections.len(), 2);
        assert_eq!(after_aliases.ssh_connections[1].host_id, "remote-ssh:prod");
        assert_eq!(
            after_aliases.ssh_connections[1].hostname.as_deref(),
            Some("10.0.0.10")
        );

        // 3. Set colors
        let _ = set_color_in(&codex_home, &state, &manual_id, Some("blue".to_string())).unwrap();
        let _ = set_color_in(
            &codex_home,
            &state,
            "remote-ssh:prod",
            Some("purple".to_string()),
        )
        .unwrap();

        // 4. Edit manual connection & delete `remote-ssh:prod` by omitting it
        let edited = save_ssh_in(
            &codex_home,
            &state,
            vec![ManagedSshConnectionInput {
                host_id: manual_id.clone(),
                display_name: "Build Box v2".to_string(),
                source: SshConnectionSource::CodexManaged,
                alias: None,
                hostname: Some("dev@build2.example.com".to_string()),
                ssh_port: Some(2200),
                identity: None,
            }],
        )
        .unwrap();
        assert_eq!(edited.ssh_connections.len(), 1);
        assert_eq!(edited.ssh_connections[0].display_name, "Build Box v2");
        assert_eq!(edited.color_by_host_id.get(&manual_id).map(String::as_str), Some("blue"));
        assert!(!edited.color_by_host_id.contains_key("remote-ssh:prod"));
        // WSL metadata must remain untouched!
        assert_eq!(
            edited.auto_connect_by_host_id.get("remote-wsl:Ubuntu-24.04"),
            Some(&true)
        );
        assert_eq!(
            edited.color_by_host_id.get("remote-wsl:Ubuntu-24.04").map(String::as_str),
            Some("green")
        );

        // 5. Re-read from disk and verify unknown field preserved + no stray .tmp files
        let raw_disk: Value = serde_json::from_str(
            &fs::read_to_string(remote_connections_storage_path(&codex_home)).unwrap(),
        )
        .unwrap();
        assert_eq!(raw_disk["futureField"], json!("preserve-me"));
        assert_eq!(raw_disk["version"], json!(1));
        let tmp_count = fs::read_dir(&codex_home)
            .unwrap()
            .flatten()
            .filter(|e| e.file_name().to_string_lossy().ends_with(".tmp"))
            .count();
        assert_eq!(tmp_count, 0);

        // 6. Validation errors
        assert!(save_ssh_in(
            &codex_home,
            &state,
            vec![ManagedSshConnectionInput {
                host_id: String::new(),
                display_name: "   ".to_string(),
                source: SshConnectionSource::CodexManaged,
                alias: None,
                hostname: Some("host.example.com".to_string()),
                ssh_port: None,
                identity: None,
            }]
        )
        .is_err());

        assert!(save_ssh_in(
            &codex_home,
            &state,
            vec![ManagedSshConnectionInput {
                host_id: String::new(),
                display_name: "Bad Port".to_string(),
                source: SshConnectionSource::CodexManaged,
                alias: None,
                hostname: Some("host.example.com".to_string()),
                ssh_port: Some(70000),
                identity: None,
            }]
        )
        .is_err());

        assert!(save_ssh_in(
            &codex_home,
            &state,
            vec![ManagedSshConnectionInput {
                host_id: String::new(),
                display_name: "Opt Injection".to_string(),
                source: SshConnectionSource::CodexManaged,
                alias: None,
                hostname: Some("-oProxyCommand=calc".to_string()),
                ssh_port: None,
                identity: None,
            }]
        )
        .is_err());
    }

    #[test]
    fn keep_awake_logic_and_persistence_round_trip() {
        assert!(compute_keep_awake_active(true, true, Some(true)));
        assert!(!compute_keep_awake_active(true, true, Some(false)));
        assert!(!compute_keep_awake_active(true, true, None));
        assert!(!compute_keep_awake_active(true, false, Some(true)));
        assert!(!compute_keep_awake_active(false, true, Some(true)));

        let dir = TempDirGuard::new("keep-awake");
        let codex_home = dir.path.join("codex-home");
        let state = RemoteConnectionsState::default();

        let enabled_on_ac =
            set_keep_awake_in(&codex_home, &state, true, true, Some(true)).unwrap();
        assert_eq!(
            enabled_on_ac,
            KeepAwakeResult {
                enabled: true,
                active: true,
                on_ac_power: Some(true),
            }
        );
        assert!(state.keep_awake.is_active());

        let persisted = load_persisted_in(&codex_home).unwrap();
        assert!(persisted.keep_remote_control_awake_while_plugged_in);

        let on_battery =
            set_keep_awake_in(&codex_home, &state, true, true, Some(false)).unwrap();
        assert!(!on_battery.active);
        assert!(!state.keep_awake.is_active());

        let disabled = set_keep_awake_in(&codex_home, &state, false, true, Some(true)).unwrap();
        assert!(!disabled.enabled);
        assert!(!disabled.active);
        assert!(!load_persisted_in(&codex_home)
            .unwrap()
            .keep_remote_control_awake_while_plugged_in);
    }

    #[test]
    fn wire_contract_json_uses_exact_camelcase_and_kebab_case_fields() {
        let snapshot = RemoteConnectionsSnapshot {
            platform: "windows".to_string(),
            ssh_available: true,
            wsl_available: true,
            ssh: vec![SshConnectionItem {
                host_id: "remote-ssh:dev".to_string(),
                display_name: "dev".to_string(),
                source: SshConnectionSource::Discovered,
                ssh_alias: Some("dev".to_string()),
                ssh_host: "10.0.0.5".to_string(),
                ssh_port: Some(22),
                identity: Some("~/.ssh/id_ed25519".to_string()),
                auto_connect: true,
                color: Some("blue".to_string()),
                runtime: RemoteHostRuntimeStatus::error(
                    RemoteConnectionErrorCode::UpdateRequired,
                    "needs update",
                    Some("0.140.0".to_string()),
                    Some("0.141.0".to_string()),
                    None,
                ),
            }],
            wsl: vec![WslConnectionItem {
                host_id: "remote-wsl:Ubuntu-24.04".to_string(),
                display_name: "WSL: Ubuntu-24.04".to_string(),
                source: "wsl".to_string(),
                distro: "Ubuntu-24.04".to_string(),
                is_default: true,
                auto_connect: false,
                color: None,
                runtime: RemoteHostRuntimeStatus::disconnected(),
            }],
            keep_remote_control_awake_while_plugged_in: true,
            keep_awake_active: false,
            on_ac_power: Some(true),
        };

        let value = serde_json::to_value(&snapshot).unwrap();
        assert_eq!(value["platform"], "windows");
        assert_eq!(value["sshAvailable"], true);
        assert_eq!(value["wslAvailable"], true);
        assert_eq!(value["keepRemoteControlAwakeWhilePluggedIn"], true);
        assert_eq!(value["keepAwakeActive"], false);
        assert_eq!(value["onAcPower"], true);
        assert_eq!(value["ssh"][0]["hostId"], "remote-ssh:dev");
        assert_eq!(value["ssh"][0]["displayName"], "dev");
        assert_eq!(value["ssh"][0]["source"], "discovered");
        assert_eq!(value["ssh"][0]["sshAlias"], "dev");
        assert_eq!(value["ssh"][0]["sshHost"], "10.0.0.5");
        assert_eq!(value["ssh"][0]["sshPort"], 22);
        assert_eq!(value["ssh"][0]["autoConnect"], true);
        assert_eq!(value["ssh"][0]["runtime"]["state"], "error");
        assert_eq!(value["ssh"][0]["runtime"]["error"]["code"], "update-required");
        assert_eq!(value["ssh"][0]["runtime"]["error"]["currentVersion"], "0.140.0");
        assert_eq!(
            value["ssh"][0]["runtime"]["error"]["minRequiredVersion"],
            "0.141.0"
        );
        assert_eq!(value["wsl"][0]["hostId"], "remote-wsl:Ubuntu-24.04");
        assert_eq!(value["wsl"][0]["displayName"], "WSL: Ubuntu-24.04");
        assert_eq!(value["wsl"][0]["isDefault"], true);
        assert_eq!(value["wsl"][0]["runtime"]["state"], "disconnected");

        let input: ManagedSshConnectionInput = serde_json::from_value(json!({
            "hostId": "remote-ssh-codex-managed:1",
            "displayName": "Work",
            "source": "codex-managed",
            "alias": null,
            "hostname": "user@work.example.com",
            "sshPort": 2222,
            "identity": null
        }))
        .unwrap();
        assert_eq!(input.source, SshConnectionSource::CodexManaged);
        assert_eq!(input.ssh_port, Some(2222));
    }

    #[test]
    fn discovered_ssh_save_preserves_resolved_metadata_when_input_omits_optional_fields() {
        let dir = TempDirGuard::new("discovered-preserve");
        let codex_home = dir.path.join("codex-home");
        let state = RemoteConnectionsState::default();

        let _ = add_resolved_ssh_aliases_in(
            &codex_home,
            &state,
            vec![(
                "dev-alias".to_string(),
                Some(ResolvedSshConfig {
                    hostname: Some("10.20.30.40".to_string()),
                    port: Some(2202),
                    identity: Some("~/.ssh/id_dev".to_string()),
                }),
            )],
        )
        .unwrap();

        // Simulate Track B sshConnectionToManagedInput sending null hostname/sshPort/identity on rename
        let saved = save_ssh_in(
            &codex_home,
            &state,
            vec![ManagedSshConnectionInput {
                host_id: "remote-ssh:dev-alias".to_string(),
                display_name: "Dev Server Renamed".to_string(),
                source: SshConnectionSource::Discovered,
                alias: Some("dev-alias".to_string()),
                hostname: None,
                ssh_port: None,
                identity: None,
            }],
        )
        .unwrap();

        assert_eq!(saved.ssh_connections.len(), 1);
        let item = &saved.ssh_connections[0];
        assert_eq!(item.display_name, "Dev Server Renamed");
        assert_eq!(item.alias.as_deref(), Some("dev-alias"));
        assert_eq!(item.hostname.as_deref(), Some("10.20.30.40"));
        assert_eq!(item.ssh_port, Some(2202));
        assert_eq!(item.identity.as_deref(), Some("~/.ssh/id_dev"));
    }
}
