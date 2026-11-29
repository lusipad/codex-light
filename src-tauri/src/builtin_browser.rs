//! Isolated WebView2 child-webview built-in browser for the DiffDrawer workbench.
//!
//! Security & WebView2 invariants:
//! - Every `browser-*` child WebView uses an isolated `data_directory` under
//!   `CODEX_HOME/browser-profile` and NEVER inherits `main`'s `--remote-debugging-port`,
//!   which both immunizes against Windows WebView2 `HRESULT(0x8007139F)` and prevents
//!   untrusted web pages from sharing `main`'s process, storage, or DevTools port.
//! - `browser-*` labels are NEVER listed in `src-tauri/capabilities/*.json`, so third-party
//!   web content has zero Tauri IPC `window.__TAURI_INTERNALS__` access.
//! - `on_navigation` strictly allows only `http:`, `https:`, and `about:blank`.
//! - `main` window destruction closes every `browser-*` child WebView to prevent orphans.
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::webview::{NewWindowResponse, PageLoadEvent, WebviewBuilder};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Position, Rect, Size, State, WebviewUrl};
use tokio::sync::oneshot;

const MAX_SNAPSHOT_BYTES: usize = 8 * 1024;
const MAX_URL_LEN: usize = 8192;
const SNAPSHOT_TIMEOUT: Duration = Duration::from_secs(5);

static WEBVIEW2_ENV_MUTEX: Mutex<()> = Mutex::new(());

/// Temporarily overrides `WEBVIEW2_USER_DATA_FOLDER` (and clears any process-level
/// `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`) while `Window::add_child` synchronously
/// initializes the isolated WebView2 environment.
///
/// On Windows, `WebView2Loader.dll` prioritizes the `WEBVIEW2_USER_DATA_FOLDER` env var
/// over the `userDataFolder` argument passed to `CreateCoreWebView2EnvironmentWithOptions`.
/// Scoping the env override across `add_child` guarantees `browser-*` lands in
/// `CODEX_HOME/browser-profile` (avoiding `HRESULT(0x8007139F)` and profile bleed) while
/// restoring exact original env values immediately on Drop for `mini-pet` / `quick-chat`.
struct ScopedWebview2EnvGuard {
    prev_user_data_folder: Option<std::ffi::OsString>,
    prev_additional_args: Option<std::ffi::OsString>,
    _lock: std::sync::MutexGuard<'static, ()>,
}

impl ScopedWebview2EnvGuard {
    fn enter(profile_dir: &Path) -> Self {
        let lock = WEBVIEW2_ENV_MUTEX
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let prev_user_data_folder = std::env::var_os("WEBVIEW2_USER_DATA_FOLDER");
        let prev_additional_args = std::env::var_os("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS");
        std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", profile_dir);
        std::env::remove_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS");
        Self {
            prev_user_data_folder,
            prev_additional_args,
            _lock: lock,
        }
    }
}

impl Drop for ScopedWebview2EnvGuard {
    fn drop(&mut self) {
        match &self.prev_user_data_folder {
            Some(value) => std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", value),
            None => std::env::remove_var("WEBVIEW2_USER_DATA_FOLDER"),
        }
        match &self.prev_additional_args {
            Some(value) => std::env::set_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", value),
            None => std::env::remove_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"),
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BrowserBounds {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserTabState {
    pub tab_id: String,
    pub url: String,
    pub title: String,
    pub loading: bool,
    pub can_go_back: bool,
    pub can_go_forward: bool,
    pub visible: bool,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserServiceInfo {
    pub engine: &'static str,
    pub supported: bool,
    pub isolated_profile: bool,
    pub profile_dir: String,
    pub active_tab_id: Option<String>,
    pub open_tab_ids: Vec<String>,
    pub open_tab_count: usize,
    pub global_hidden: bool,
    pub capabilities: Vec<&'static str>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserClearDataResult {
    pub cleared: bool,
    pub method: &'static str,
    pub profile_dir: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BrowserTabSnapshot {
    pub tab_id: String,
    pub url: String,
    pub title: String,
    pub text_snippet: String,
    pub truncated: bool,
    pub redacted_password_count: usize,
    pub tauri_internals_present: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum HistoryDirection {
    Back,
    Forward,
}

#[derive(Debug, Clone)]
struct TabRecord {
    url: String,
    title: String,
    loading: bool,
    history: Vec<String>,
    history_index: usize,
    pending_nav: Option<HistoryDirection>,
    visible: bool,
    bounds: BrowserBounds,
}

impl TabRecord {
    fn new(url: String, bounds: BrowserBounds, visible: bool) -> Self {
        let title = display_title_for_url(&url);
        Self {
            history: vec![url.clone()],
            history_index: 0,
            pending_nav: None,
            url,
            title,
            loading: true,
            visible,
            bounds,
        }
    }

    fn begin_history_navigation(&mut self, direction: HistoryDirection) {
        let valid = match direction {
            HistoryDirection::Back => self.history_index > 0,
            HistoryDirection::Forward => self.history_index + 1 < self.history.len(),
        };
        self.pending_nav = if valid { Some(direction) } else { None };
    }

    fn record_navigation(&mut self, next_url: &str) {
        self.url = next_url.to_owned();
        if self.title.is_empty() {
            self.title = display_title_for_url(next_url);
        }
        if self.history.get(self.history_index).map(String::as_str) == Some(next_url) {
            return;
        }
        match self.pending_nav.take() {
            Some(HistoryDirection::Back) if self.history_index > 0 => {
                self.history_index -= 1;
                if self.history[self.history_index] != next_url {
                    self.history[self.history_index] = next_url.to_owned();
                }
                return;
            }
            Some(HistoryDirection::Forward) if self.history_index + 1 < self.history.len() => {
                self.history_index += 1;
                if self.history[self.history_index] != next_url {
                    self.history[self.history_index] = next_url.to_owned();
                }
                return;
            }
            _ => {}
        }
        self.history.truncate(self.history_index + 1);
        self.history.push(next_url.to_owned());
        if self.history.len() > 200 {
            let overflow = self.history.len() - 200;
            self.history.drain(0..overflow);
        }
        self.history_index = self.history.len().saturating_sub(1);
    }

    fn to_state(&self, tab_id: &str, error: Option<String>) -> BrowserTabState {
        BrowserTabState {
            tab_id: tab_id.to_owned(),
            url: self.url.clone(),
            title: self.title.clone(),
            loading: self.loading,
            can_go_back: self.history_index > 0,
            can_go_forward: self.history_index + 1 < self.history.len(),
            visible: self.visible,
            error,
        }
    }
}

#[derive(Default)]
struct InnerBrowserState {
    tabs: HashMap<String, TabRecord>,
    active_tab_id: Option<String>,
    global_hidden: bool,
}

#[derive(Default)]
pub struct BuiltinBrowserState {
    inner: Mutex<InnerBrowserState>,
    lifecycle: tokio::sync::Mutex<()>,
}

pub(crate) fn browser_profile_dir() -> PathBuf {
    browser_profile_dir_for(&crate::state::codex_home_dir())
}

fn browser_profile_dir_for(codex_home: &Path) -> PathBuf {
    codex_home.join("browser-profile")
}

fn display_title_for_url(url: &str) -> String {
    if url == "about:blank" {
        return "空白页".into();
    }
    tauri::Url::parse(url)
        .ok()
        .and_then(|parsed| parsed.host_str().map(str::to_owned))
        .unwrap_or_else(|| url.to_owned())
}

pub(crate) fn validate_tab_id(tab_id: &str) -> Result<(), String> {
    if tab_id.len() < 9
        || tab_id.len() > 72
        || !tab_id.starts_with("browser-")
        || !tab_id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err("无效的内置浏览器标签 ID（必须以 browser- 开头且仅含安全字符）。".into());
    }
    Ok(())
}

pub(crate) fn validate_browser_url(raw: &str) -> Result<tauri::Url, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > MAX_URL_LEN || trimmed.chars().any(char::is_control) {
        return Err("浏览器地址为空、超长或包含非法控制字符。".into());
    }
    if trimmed.eq_ignore_ascii_case("about:blank") {
        return tauri::Url::parse("about:blank").map_err(|_| "无法解析 about:blank".into());
    }
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("http:///") || lower.starts_with("https:///") {
        return Err("网址缺少有效主机名。".into());
    }
    let parsed = tauri::Url::parse(trimmed).map_err(|_| "请输入有效的 http:// 或 https:// 网址。".to_string())?;
    match parsed.scheme() {
        "http" | "https" => {
            let Some(raw_host) = parsed.host_str().filter(|h| !h.is_empty()) else {
                return Err("网址缺少有效主机名。".into());
            };
            let host = raw_host.trim_end_matches('.').to_ascii_lowercase();
            if host == "tauri.localhost"
                || host.ends_with(".tauri.localhost")
                || host == "ipc.localhost"
                || host.ends_with(".ipc.localhost")
            {
                return Err("安全策略禁止内置浏览器访问 Tauri 内部本地主机名。".into());
            }
            Ok(parsed)
        }
        scheme => Err(format!("安全策略禁止内置浏览器访问 {scheme}: 协议，仅允许 http/https/about:blank。")),
    }
}

pub(crate) fn validate_bounds(bounds: &BrowserBounds) -> Result<Rect, String> {
    if ![bounds.x, bounds.y, bounds.width, bounds.height]
        .iter()
        .all(|v| v.is_finite())
        || bounds.x < -10_000.0
        || bounds.y < -10_000.0
        || bounds.width < 0.0
        || bounds.height < 0.0
        || bounds.width > 16_384.0
        || bounds.height > 16_384.0
    {
        return Err("浏览器视图区域坐标无效。".into());
    }
    Ok(Rect {
        position: Position::Logical(LogicalPosition::new(bounds.x, bounds.y)),
        size: Size::Logical(LogicalSize::new(bounds.width.max(1.0), bounds.height.max(1.0))),
    })
}

fn bounds_visible(bounds: &BrowserBounds) -> bool {
    bounds.width >= 2.0 && bounds.height >= 2.0
}

fn truncate_utf8_bytes(input: &str, max_bytes: usize) -> (String, bool) {
    if input.len() <= max_bytes {
        return (input.to_owned(), false);
    }
    let mut end = max_bytes;
    while end > 0 && !input.is_char_boundary(end) {
        end -= 1;
    }
    (input[..end].to_owned(), true)
}

fn emit_state(app: &AppHandle, state: &BrowserTabState) {
    let _ = app.emit_to("main", "browser:state", state);
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawSnapshotPayload {
    url: String,
    title: String,
    text_snippet: String,
    #[serde(default)]
    truncated: bool,
    #[serde(default)]
    redacted_password_count: usize,
    #[serde(default)]
    tauri_internals_present: bool,
}

fn parse_snapshot_payload(tab_id: &str, raw: &str) -> Result<BrowserTabSnapshot, String> {
    let parsed_value: serde_json::Value =
        serde_json::from_str(raw).map_err(|e| format!("无法解析页面快照结果：{e}"))?;
    let payload: RawSnapshotPayload = match parsed_value {
        serde_json::Value::String(inner) => serde_json::from_str(&inner)
            .map_err(|e| format!("无法解析页面快照内容：{e}"))?,
        other => serde_json::from_value(other)
            .map_err(|e| format!("页面快照结构无效：{e}"))?,
    };
    let (text_snippet, rust_truncated) = truncate_utf8_bytes(&payload.text_snippet, MAX_SNAPSHOT_BYTES);
    Ok(BrowserTabSnapshot {
        tab_id: tab_id.to_owned(),
        url: payload.url,
        title: payload.title,
        text_snippet,
        truncated: payload.truncated || rust_truncated,
        redacted_password_count: payload.redacted_password_count,
        tauri_internals_present: payload.tauri_internals_present,
    })
}

/// Closes all `browser-*` child webviews when the main window is destroyed or exits,
/// preventing orphan WebView2 helper processes.
pub fn destroy_all_browser_tabs(app: &AppHandle) {
    let tab_ids: Vec<String> = {
        let state = app.state::<BuiltinBrowserState>();
        let Ok(mut guard) = state.inner.lock() else {
            return;
        };
        guard.active_tab_id = None;
        guard.tabs.drain().map(|(id, _)| id).collect()
    };
    for tab_id in tab_ids {
        if let Some(webview) = app.get_webview(&tab_id) {
            let _ = webview.hide();
            let _ = webview.close();
        }
    }
}

#[tauri::command]
pub fn browser_service_info(
    state: State<'_, BuiltinBrowserState>,
) -> Result<BrowserServiceInfo, String> {
    let guard = state.inner.lock().map_err(|_| "内置浏览器状态不可用")?;
    let mut open_tab_ids: Vec<String> = guard.tabs.keys().cloned().collect();
    open_tab_ids.sort();
    Ok(BrowserServiceInfo {
        engine: "webview2-child",
        supported: true,
        isolated_profile: true,
        profile_dir: browser_profile_dir().to_string_lossy().into_owned(),
        active_tab_id: guard.active_tab_id.clone(),
        open_tab_count: open_tab_ids.len(),
        open_tab_ids,
        global_hidden: guard.global_hidden,
        capabilities: vec![
            "isolated-profile",
            "navigation-whitelist",
            "bounds-sync",
            "overlay-occlusion",
            "clear-browsing-data",
            "redacted-snapshot",
        ],
    })
}

// Window::add_child dispatches synchronously to the Windows UI thread; keep this command async
// to avoid deadlocking the UI thread (same constraint as quick_chat.rs / pets.rs).
#[tauri::command]
pub async fn browser_tab_open(
    app: AppHandle,
    state: State<'_, BuiltinBrowserState>,
    tab_id: String,
    url: String,
    bounds: BrowserBounds,
) -> Result<BrowserTabState, String> {
    validate_tab_id(&tab_id)?;
    let parsed_url = validate_browser_url(&url)?;
    let rect = validate_bounds(&bounds)?;
    let _lifecycle = state.lifecycle.lock().await;

    let canonical_url = parsed_url.to_string();
    let should_show = {
        let guard = state.inner.lock().map_err(|_| "内置浏览器状态不可用")?;
        !guard.global_hidden && bounds_visible(&bounds)
    };

    // Hide all other open browser tabs so only the requested active tab is visible.
    let others_to_hide: Vec<String> = {
        let mut guard = state.inner.lock().map_err(|_| "内置浏览器状态不可用")?;
        let mut ids = Vec::new();
        for (id, rec) in guard.tabs.iter_mut() {
            if id != &tab_id {
                rec.visible = false;
                ids.push(id.clone());
            }
        }
        ids
    };
    for other_id in others_to_hide {
        if let Some(other) = app.get_webview(&other_id) {
            let _ = other.hide();
        }
    }

    if let Some(existing) = app.get_webview(&tab_id) {
        let current_url = {
            let mut guard = state.inner.lock().map_err(|_| "内置浏览器状态不可用")?;
            guard.active_tab_id = Some(tab_id.clone());
            let rec = guard
                .tabs
                .entry(tab_id.clone())
                .or_insert_with(|| TabRecord::new(canonical_url.clone(), bounds, should_show));
            rec.bounds = bounds;
            rec.visible = should_show;
            if rec.url != canonical_url {
                rec.pending_nav = None;
            }
            rec.url.clone()
        };
        existing
            .set_bounds(rect)
            .map_err(|e| format!("无法同步内置浏览器尺寸：{e}"))?;
        if current_url != canonical_url {
            existing
                .navigate(parsed_url)
                .map_err(|e| format!("无法导航内置浏览器：{e}"))?;
        }
        if should_show {
            existing
                .show()
                .map_err(|e| format!("无法显示内置浏览器：{e}"))?;
        } else {
            let _ = existing.hide();
        }
        let snapshot = {
            let guard = state.inner.lock().map_err(|_| "内置浏览器状态不可用")?;
            guard
                .tabs
                .get(&tab_id)
                .map(|r| r.to_state(&tab_id, None))
                .ok_or("内置浏览器标签状态丢失")?
        };
        emit_state(&app, &snapshot);
        return Ok(snapshot);
    }

    let main_window = app
        .get_window("main")
        .ok_or("主窗口不可用，无法挂载内置浏览器")?;
    let profile_dir = browser_profile_dir();
    std::fs::create_dir_all(&profile_dir)
        .map_err(|e| format!("无法准备隔离浏览器资料目录：{e}"))?;

    let nav_tab_id = tab_id.clone();
    let app_for_new_win = app.clone();
    let app_for_load = app.clone();
    let load_tab_id = tab_id.clone();
    let app_for_title = app.clone();
    let title_tab_id = tab_id.clone();

    // Separate `data_directory` without inheriting `main`'s `--remote-debugging-port`:
    // immune to HRESULT(0x8007139F), no port collision, and zero shared profile/storage.
    let builder = WebviewBuilder::new(&tab_id, WebviewUrl::External(parsed_url))
        .data_directory(profile_dir.clone())
        .on_navigation(move |target| {
            let allowed = validate_browser_url(target.as_str()).is_ok();
            if !allowed {
                eprintln!("[builtin-browser:{nav_tab_id}] blocked navigation to disallowed scheme: {}", target.scheme());
            }
            allowed
        })
        .on_new_window(move |target, _features| {
            if validate_browser_url(target.as_str()).is_ok() {
                let _ = app_for_new_win.emit_to(
                    "main",
                    "browser:new-tab",
                    serde_json::json!({ "url": target.as_str() }),
                );
            }
            NewWindowResponse::Deny
        })
        .on_page_load(move |_webview, payload| {
            let url_str = payload.url().to_string();
            let loading = matches!(payload.event(), PageLoadEvent::Started);
            let next_state = {
                let state = app_for_load.state::<BuiltinBrowserState>();
                let Ok(mut guard) = state.inner.lock() else {
                    return;
                };
                if let Some(rec) = guard.tabs.get_mut(&load_tab_id) {
                    rec.loading = loading;
                    if validate_browser_url(&url_str).is_ok() {
                        rec.record_navigation(&url_str);
                    }
                    Some(rec.to_state(&load_tab_id, None))
                } else {
                    None
                }
            };
            if let Some(next_state) = next_state {
                emit_state(&app_for_load, &next_state);
            }
        })
        .on_document_title_changed(move |_webview, title| {
            let cleaned = title.trim().to_owned();
            let next_state = {
                let state = app_for_title.state::<BuiltinBrowserState>();
                let Ok(mut guard) = state.inner.lock() else {
                    return;
                };
                if let Some(rec) = guard.tabs.get_mut(&title_tab_id) {
                    if !cleaned.is_empty() {
                        rec.title = cleaned;
                    }
                    Some(rec.to_state(&title_tab_id, None))
                } else {
                    None
                }
            };
            if let Some(next_state) = next_state {
                emit_state(&app_for_title, &next_state);
            }
        });

    let position = Position::Logical(LogicalPosition::new(bounds.x, bounds.y));
    let size = Size::Logical(LogicalSize::new(bounds.width.max(1.0), bounds.height.max(1.0)));

    // Register tab record before creation so early on_page_load events observe it.
    let initial_state = {
        let mut guard = state.inner.lock().map_err(|_| "内置浏览器状态不可用")?;
        let rec = TabRecord::new(canonical_url, bounds, should_show);
        let st = rec.to_state(&tab_id, None);
        guard.tabs.insert(tab_id.clone(), rec);
        guard.active_tab_id = Some(tab_id.clone());
        st
    };

    let add_result = {
        let _env_guard = ScopedWebview2EnvGuard::enter(&profile_dir);
        main_window.add_child(builder, position, size)
    };
    let created = match add_result {
        Ok(webview) => webview,
        Err(error) => {
            if let Ok(mut guard) = state.inner.lock() {
                guard.tabs.remove(&tab_id);
                if guard.active_tab_id.as_deref() == Some(tab_id.as_str()) {
                    guard.active_tab_id = guard.tabs.keys().next().cloned();
                }
            }
            return Err(format!("无法创建内置 WebView2 浏览器标签：{error}"));
        }
    };

    if !should_show {
        let _ = created.hide();
    }
    emit_state(&app, &initial_state);
    Ok(initial_state)
}

#[tauri::command]
pub fn browser_tab_navigate(
    app: AppHandle,
    state: State<'_, BuiltinBrowserState>,
    tab_id: String,
    url: String,
) -> Result<BrowserTabState, String> {
    validate_tab_id(&tab_id)?;
    let parsed_url = validate_browser_url(&url)?;
    let webview = app
        .get_webview(&tab_id)
        .ok_or("指定的内置浏览器标签不存在")?;
    let next_state = {
        let mut guard = state.inner.lock().map_err(|_| "内置浏览器状态不可用")?;
        let rec = guard
            .tabs
            .get_mut(&tab_id)
            .ok_or("指定的内置浏览器标签状态不存在")?;
        rec.loading = true;
        rec.pending_nav = None;
        rec.record_navigation(parsed_url.as_str());
        rec.to_state(&tab_id, None)
    };
    webview
        .navigate(parsed_url)
        .map_err(|e| format!("导航失败：{e}"))?;
    emit_state(&app, &next_state);
    Ok(next_state)
}

#[tauri::command]
pub fn browser_tab_reload(
    app: AppHandle,
    state: State<'_, BuiltinBrowserState>,
    tab_id: String,
) -> Result<BrowserTabState, String> {
    validate_tab_id(&tab_id)?;
    let webview = app
        .get_webview(&tab_id)
        .ok_or("指定的内置浏览器标签不存在")?;
    let next_state = {
        let mut guard = state.inner.lock().map_err(|_| "内置浏览器状态不可用")?;
        let rec = guard
            .tabs
            .get_mut(&tab_id)
            .ok_or("指定的内置浏览器标签状态不存在")?;
        rec.loading = true;
        rec.pending_nav = None;
        rec.to_state(&tab_id, None)
    };
    webview.reload().map_err(|e| format!("刷新页面失败：{e}"))?;
    emit_state(&app, &next_state);
    Ok(next_state)
}

#[tauri::command]
pub fn browser_tab_history(
    app: AppHandle,
    state: State<'_, BuiltinBrowserState>,
    tab_id: String,
    direction: String,
) -> Result<BrowserTabState, String> {
    validate_tab_id(&tab_id)?;
    let (nav_dir, script) = match direction.as_str() {
        "back" => (HistoryDirection::Back, "window.history.back()"),
        "forward" => (HistoryDirection::Forward, "window.history.forward()"),
        _ => return Err("历史导航方向必须为 back 或 forward。".into()),
    };
    let webview = app
        .get_webview(&tab_id)
        .ok_or("指定的内置浏览器标签不存在")?;
    {
        let mut guard = state.inner.lock().map_err(|_| "内置浏览器状态不可用")?;
        let rec = guard
            .tabs
            .get_mut(&tab_id)
            .ok_or("指定的内置浏览器标签状态不存在")?;
        rec.begin_history_navigation(nav_dir);
    }
    if let Err(e) = webview.eval(script) {
        if let Ok(mut guard) = state.inner.lock() {
            if let Some(rec) = guard.tabs.get_mut(&tab_id) {
                rec.pending_nav = None;
            }
        }
        return Err(format!("执行历史导航失败：{e}"));
    }
    let snapshot = {
        let guard = state.inner.lock().map_err(|_| "内置浏览器状态不可用")?;
        guard
            .tabs
            .get(&tab_id)
            .map(|r| r.to_state(&tab_id, None))
            .ok_or("指定的内置浏览器标签状态不存在")?
    };
    Ok(snapshot)
}

#[tauri::command]
pub fn browser_tab_set_bounds(
    app: AppHandle,
    state: State<'_, BuiltinBrowserState>,
    tab_id: String,
    bounds: BrowserBounds,
) -> Result<(), String> {
    validate_tab_id(&tab_id)?;
    let rect = validate_bounds(&bounds)?;
    let Some(webview) = app.get_webview(&tab_id) else {
        return Ok(());
    };
    let should_show = {
        let mut guard = state.inner.lock().map_err(|_| "内置浏览器状态不可用")?;
        let is_active = guard.active_tab_id.as_deref() == Some(tab_id.as_str());
        let visible = !guard.global_hidden && is_active && bounds_visible(&bounds);
        if let Some(rec) = guard.tabs.get_mut(&tab_id) {
            rec.bounds = bounds;
            rec.visible = visible;
        }
        visible
    };
    webview
        .set_bounds(rect)
        .map_err(|e| format!("更新浏览器边界失败：{e}"))?;
    if should_show {
        let _ = webview.show();
    } else {
        let _ = webview.hide();
    }
    Ok(())
}

#[tauri::command]
pub fn browser_tab_set_visible(
    app: AppHandle,
    state: State<'_, BuiltinBrowserState>,
    tab_id: Option<String>,
    visible: bool,
) -> Result<(), String> {
    if let Some(id) = tab_id {
        validate_tab_id(&id)?;
        let (to_hide, target_rect, actually_show) = {
            let mut guard = state.inner.lock().map_err(|_| "内置浏览器状态不可用")?;
            let mut hide_list = Vec::new();
            if visible {
                guard.active_tab_id = Some(id.clone());
                for (other_id, rec) in guard.tabs.iter_mut() {
                    if other_id != &id {
                        rec.visible = false;
                        hide_list.push(other_id.clone());
                    }
                }
            }
            let global_hidden = guard.global_hidden;
            let (rect, show) = if let Some(rec) = guard.tabs.get_mut(&id) {
                let show = visible && !global_hidden && bounds_visible(&rec.bounds);
                rec.visible = show;
                (validate_bounds(&rec.bounds).ok(), show)
            } else {
                (None, false)
            };
            (hide_list, rect, show)
        };
        for other_id in to_hide {
            if let Some(wv) = app.get_webview(&other_id) {
                let _ = wv.hide();
            }
        }
        if let Some(wv) = app.get_webview(&id) {
            if actually_show {
                if let Some(rect) = target_rect {
                    let _ = wv.set_bounds(rect);
                }
                wv.show().map_err(|e| format!("显示浏览器标签失败：{e}"))?;
            } else {
                wv.hide().map_err(|e| format!("隐藏浏览器标签失败：{e}"))?;
            }
        }
        return Ok(());
    }

    // Global visibility toggle (used when modal/popover/settings occlude the workbench).
    let (all_ids, restore_target) = {
        let mut guard = state.inner.lock().map_err(|_| "内置浏览器状态不可用")?;
        guard.global_hidden = !visible;
        let ids: Vec<String> = guard.tabs.keys().cloned().collect();
        if !visible {
            for rec in guard.tabs.values_mut() {
                rec.visible = false;
            }
            (ids, None)
        } else {
            let active = guard.active_tab_id.clone();
            let restore = active.and_then(|active_id| {
                guard.tabs.get_mut(&active_id).and_then(|rec| {
                    let show = bounds_visible(&rec.bounds);
                    rec.visible = show;
                    if show {
                        validate_bounds(&rec.bounds)
                            .ok()
                            .map(|rect| (active_id, rect))
                    } else {
                        None
                    }
                })
            });
            (ids, restore)
        }
    };

    if !visible {
        for id in all_ids {
            if let Some(wv) = app.get_webview(&id) {
                let _ = wv.hide();
            }
        }
    } else if let Some((active_id, rect)) = restore_target {
        if let Some(wv) = app.get_webview(&active_id) {
            let _ = wv.set_bounds(rect);
            let _ = wv.show();
        }
    }
    Ok(())
}

#[tauri::command]
pub fn browser_tab_close(
    app: AppHandle,
    state: State<'_, BuiltinBrowserState>,
    tab_id: String,
) -> Result<(), String> {
    validate_tab_id(&tab_id)?;
    {
        let mut guard = state.inner.lock().map_err(|_| "内置浏览器状态不可用")?;
        guard.tabs.remove(&tab_id);
        if guard.active_tab_id.as_deref() == Some(tab_id.as_str()) {
            guard.active_tab_id = None;
        }
    }
    if let Some(webview) = app.get_webview(&tab_id) {
        let _ = webview.hide();
        webview
            .close()
            .map_err(|e| format!("关闭内置浏览器标签失败：{e}"))?;
    }
    Ok(())
}

#[tauri::command]
pub async fn browser_clear_data(
    app: AppHandle,
    state: State<'_, BuiltinBrowserState>,
) -> Result<BrowserClearDataResult, String> {
    let _lifecycle = state.lifecycle.lock().await;
    let profile_dir = browser_profile_dir();
    let any_tab_id = {
        let guard = state.inner.lock().map_err(|_| "内置浏览器状态不可用")?;
        guard
            .active_tab_id
            .clone()
            .or_else(|| guard.tabs.keys().next().cloned())
    };
    if let Some(tab_id) = any_tab_id {
        if let Some(webview) = app.get_webview(&tab_id) {
            webview
                .clear_all_browsing_data()
                .map_err(|e| format!("清除内置浏览数据失败：{e}"))?;
            return Ok(BrowserClearDataResult {
                cleared: true,
                method: "webview-clear-all-browsing-data",
                profile_dir: profile_dir.to_string_lossy().into_owned(),
            });
        }
    }

    // No active browser child WebView: remove isolated CODEX_HOME/browser-profile directory safely.
    let home = crate::state::codex_home_dir();
    if profile_dir.exists() && profile_dir.starts_with(&home) {
        std::fs::remove_dir_all(&profile_dir)
            .map_err(|e| format!("清理隔离浏览器资料目录失败：{e}"))?;
    }
    Ok(BrowserClearDataResult {
        cleared: true,
        method: "isolated-profile-dir-remove",
        profile_dir: profile_dir.to_string_lossy().into_owned(),
    })
}

#[tauri::command]
pub async fn browser_tab_snapshot(
    app: AppHandle,
    tab_id: String,
) -> Result<BrowserTabSnapshot, String> {
    validate_tab_id(&tab_id)?;
    let webview = app
        .get_webview(&tab_id)
        .ok_or("指定的内置浏览器标签不存在")?;

    // Read-only DOM text snapshot: explicitly skips script/style/password fields and reports
    // whether window.__TAURI_INTERNALS__ exists (must always be false on untrusted pages).
    const SNAPSHOT_JS: &str = r#"(() => {
      const pwds = document.querySelectorAll('input[type="password"]');
      const chunks = [];
      let total = 0;
      let truncated = false;
      const LIMIT = 8192;
      const root = document.body || document.documentElement;
      if (root) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
          acceptNode(node) {
            const p = node.parentElement;
            if (!p) return NodeFilter.FILTER_REJECT;
            const tag = p.tagName;
            if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEMPLATE') {
              return NodeFilter.FILTER_REJECT;
            }
            if (p.closest('input[type="password"]')) return NodeFilter.FILTER_REJECT;
            const txt = (node.nodeValue || '').replace(/\s+/g, ' ').trim();
            return txt ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
          }
        });
        let cur;
        while ((cur = walker.nextNode())) {
          const piece = (cur.nodeValue || '').replace(/\s+/g, ' ').trim();
          if (!piece) continue;
          if (total + piece.length + 1 > LIMIT) {
            const remain = Math.max(0, LIMIT - total);
            if (remain > 0) chunks.push(piece.slice(0, remain));
            truncated = true;
            break;
          }
          chunks.push(piece);
          total += piece.length + 1;
        }
      }
      return {
        url: String(window.location.href || ''),
        title: String(document.title || ''),
        textSnippet: chunks.join('\n'),
        truncated,
        redactedPasswordCount: pwds.length,
        tauriInternalsPresent: typeof window.__TAURI_INTERNALS__ !== 'undefined',
      };
    })()"#;

    let (tx, rx) = oneshot::channel::<String>();
    let tx_slot = Arc::new(Mutex::new(Some(tx)));
    webview
        .eval_with_callback(SNAPSHOT_JS, move |result| {
            if let Ok(mut guard) = tx_slot.lock() {
                if let Some(sender) = guard.take() {
                    let _ = sender.send(result);
                }
            }
        })
        .map_err(|e| format!("触发页面快照失败：{e}"))?;

    let raw = tokio::time::timeout(SNAPSHOT_TIMEOUT, rx)
        .await
        .map_err(|_| "读取页面快照超时（5s）。".to_string())?
        .map_err(|_| "页面快照通道已关闭。".to_string())?;
    parse_snapshot_payload(&tab_id, &raw)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn browser_url_whitelist_allows_http_https_about_blank_and_blocks_dangerous_schemes() {
        for ok in [
            "http://127.0.0.1:4321/page1",
            "https://example.com/docs?q=1#top",
            "about:blank",
            "  https://localhost:8080/  ",
        ] {
            assert!(validate_browser_url(ok).is_ok(), "expected allowed: {ok}");
        }
        for bad in [
            "",
            "   ",
            "file:///C:/Windows/System32/cmd.exe",
            "javascript:alert(1)",
            "tauri://localhost/index.html",
            "data:text/html,<script>alert(1)</script>",
            "blob:https://example.com/123",
            "ftp://example.com/file",
            "https://example.com/\nEvil",
            "https:///missing-host",
            "http://tauri.localhost/",
            "https://tauri.localhost/index.html",
            "http://TAURI.LOCALHOST:443/app",
            "https://sub.tauri.localhost:8443/path",
            "http://tauri.localhost./",
            "http://ipc.localhost/",
            "https://IPC.LOCALHOST:1420/",
            "https://sub.ipc.localhost/v1",
        ] {
            assert!(validate_browser_url(bad).is_err(), "expected blocked: {bad}");
        }
    }

    #[test]
    fn browser_tab_id_and_bounds_validation_reject_invalid_inputs() {
        assert!(validate_tab_id("browser-1700000001").is_ok());
        assert!(validate_tab_id("browser-tab_abc-1").is_ok());
        for bad_id in [
            "main",
            "quick-chat",
            "browser-",
            "browser-../escape",
            "browser-a b",
            "browser-中文",
            &format!("browser-{}", "a".repeat(80)),
        ] {
            assert!(validate_tab_id(bad_id).is_err(), "expected invalid id: {bad_id}");
        }

        assert!(validate_bounds(&BrowserBounds { x: 100.0, y: 50.0, width: 640.0, height: 480.0 }).is_ok());
        assert!(validate_bounds(&BrowserBounds { x: 0.0, y: 0.0, width: 0.0, height: 0.0 }).is_ok());
        for bad_bounds in [
            BrowserBounds { x: f64::NAN, y: 0.0, width: 100.0, height: 100.0 },
            BrowserBounds { x: 0.0, y: f64::INFINITY, width: 100.0, height: 100.0 },
            BrowserBounds { x: 0.0, y: 0.0, width: -1.0, height: 100.0 },
            BrowserBounds { x: 0.0, y: 0.0, width: 100.0, height: 20_000.0 },
        ] {
            assert!(validate_bounds(&bad_bounds).is_err());
        }
    }

    #[test]
    fn isolated_profile_dir_is_scoped_inside_codex_home_and_distinct_from_root() {
        let fake_home = PathBuf::from("C:\\tmp\\isolated-codex-home");
        let profile = browser_profile_dir_for(&fake_home);
        assert!(profile.starts_with(&fake_home));
        assert_ne!(profile, fake_home);
        assert_eq!(profile.file_name().and_then(|n| n.to_str()), Some("browser-profile"));
    }

    #[test]
    fn snapshot_parser_enforces_8kb_utf8_limit_and_preserves_security_flags() {
        let big_chinese = "中".repeat(4000); // 12,000 UTF-8 bytes
        let json = serde_json::json!({
            "url": "http://127.0.0.1:9999/login",
            "title": "Login",
            "textSnippet": big_chinese,
            "truncated": false,
            "redactedPasswordCount": 2,
            "tauriInternalsPresent": false
        })
        .to_string();
        let snap = parse_snapshot_payload("browser-test-1", &json).unwrap();
        assert_eq!(snap.tab_id, "browser-test-1");
        assert!(snap.text_snippet.len() <= MAX_SNAPSHOT_BYTES);
        assert!(snap.truncated);
        assert_eq!(snap.redacted_password_count, 2);
        assert!(!snap.tauri_internals_present);

        // Also supports double-encoded JSON string payloads from WebView2 ExecuteScript
        let double_encoded = serde_json::to_string(&json).unwrap();
        let snap2 = parse_snapshot_payload("browser-test-1", &double_encoded).unwrap();
        assert_eq!(snap2, snap);
    }

    #[test]
    fn tab_history_tracks_push_back_forward_and_truncates_forward_branch() {
        let bounds = BrowserBounds { x: 0.0, y: 0.0, width: 600.0, height: 400.0 };
        let mut rec = TabRecord::new("https://a.example/".into(), bounds, true);
        rec.record_navigation("https://b.example/");
        rec.record_navigation("https://c.example/");
        assert!(rec.to_state("browser-1", None).can_go_back);
        assert!(!rec.to_state("browser-1", None).can_go_forward);

        rec.begin_history_navigation(HistoryDirection::Back);
        rec.record_navigation("https://b.example/");
        assert_eq!(rec.history_index, 1);
        assert!(rec.to_state("browser-1", None).can_go_back);
        assert!(rec.to_state("browser-1", None).can_go_forward);

        rec.record_navigation("https://d.example/");
        assert_eq!(rec.history, vec!["https://a.example/", "https://b.example/", "https://d.example/"]);
        assert!(!rec.to_state("browser-1", None).can_go_forward);
    }

    #[test]
    fn tab_history_handles_revisited_url_a_b_a_without_misclassifying_direction() {
        let bounds = BrowserBounds { x: 0.0, y: 0.0, width: 600.0, height: 400.0 };
        let mut rec = TabRecord::new("https://a.example/".into(), bounds, true);
        rec.record_navigation("https://b.example/");
        // Navigating forward via link/URL from B back to A must push A, not treat it as Back.
        rec.record_navigation("https://a.example/");
        assert_eq!(
            rec.history,
            vec!["https://a.example/", "https://b.example/", "https://a.example/"]
        );
        assert_eq!(rec.history_index, 2);
        let state = rec.to_state("browser-1", None);
        assert!(state.can_go_back);
        assert!(!state.can_go_forward);

        // Explicit Back from index 2 (A) -> index 1 (B)
        rec.begin_history_navigation(HistoryDirection::Back);
        // Late Finished event on current URL A must not consume pending_nav
        rec.record_navigation("https://a.example/");
        assert_eq!(rec.pending_nav, Some(HistoryDirection::Back));
        rec.record_navigation("https://b.example/");
        assert_eq!(rec.history_index, 1);
        assert_eq!(rec.pending_nav, None);
        let state = rec.to_state("browser-1", None);
        assert!(state.can_go_back);
        assert!(state.can_go_forward);

        // Explicit Forward from index 1 (B) -> index 2 (A), must NOT misclassify as Back to index 0
        rec.begin_history_navigation(HistoryDirection::Forward);
        rec.record_navigation("https://a.example/");
        assert_eq!(rec.history_index, 2);
        let state = rec.to_state("browser-1", None);
        assert!(state.can_go_back);
        assert!(!state.can_go_forward);

        // Explicit Back twice: index 2 (A) -> index 1 (B) -> index 0 (A)
        rec.begin_history_navigation(HistoryDirection::Back);
        rec.record_navigation("https://b.example/");
        assert_eq!(rec.history_index, 1);
        rec.begin_history_navigation(HistoryDirection::Back);
        rec.record_navigation("https://a.example/");
        assert_eq!(rec.history_index, 0);
        let state = rec.to_state("browser-1", None);
        assert!(!state.can_go_back);
        assert!(state.can_go_forward);
    }

    #[test]
    fn scoped_webview2_env_guard_overrides_and_restores_exact_env_values() {
        let orig_dir = std::env::var_os("WEBVIEW2_USER_DATA_FOLDER");
        let orig_args = std::env::var_os("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS");
        let target_profile = PathBuf::from("C:\\tmp\\isolated-codex-home\\browser-profile");

        std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", "C:\\tmp\\main-webview2-profile");
        std::env::set_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", "--remote-debugging-port=9235");

        {
            let _guard = ScopedWebview2EnvGuard::enter(&target_profile);
            assert_eq!(
                std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").as_deref(),
                Some(target_profile.as_os_str())
            );
            assert_eq!(std::env::var_os("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"), None);
        }

        assert_eq!(
            std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").as_deref(),
            Some(std::ffi::OsStr::new("C:\\tmp\\main-webview2-profile"))
        );
        assert_eq!(
            std::env::var_os("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").as_deref(),
            Some(std::ffi::OsStr::new("--remote-debugging-port=9235"))
        );

        // Unwind safety: panic inside guarded scope still restores env
        let _ = std::panic::catch_unwind(|| {
            let _guard = ScopedWebview2EnvGuard::enter(&target_profile);
            assert_eq!(
                std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").as_deref(),
                Some(target_profile.as_os_str())
            );
            panic!("simulated add_child unwind");
        });
        assert_eq!(
            std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").as_deref(),
            Some(std::ffi::OsStr::new("C:\\tmp\\main-webview2-profile"))
        );
        assert_eq!(
            std::env::var_os("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").as_deref(),
            Some(std::ffi::OsStr::new("--remote-debugging-port=9235"))
        );

        // Restore ambient test process env
        match orig_dir {
            Some(v) => std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", v),
            None => std::env::remove_var("WEBVIEW2_USER_DATA_FOLDER"),
        }
        match orig_args {
            Some(v) => std::env::set_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", v),
            None => std::env::remove_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"),
        }
    }
}
