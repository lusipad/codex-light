//! Open-source native Windows Win32/UIA Computer Use engine & stdio MCP bridge.
//!
//! Safety invariants:
//! - Default-deny allowlist persisted in `DesktopStateManager` (`computer-use-authorized-apps`).
//! - Every write action (`click`, `press_key`, `type_text`) enforces:
//!   1. Single-flight lock + `AtomicBool` emergency stop;
//!   2. Live `(hwnd, pid, creation_time)` verification to defeat HWND/PID reuse;
//!   3. Privilege / integrity level check (fail-closed -> `WINDOWS_ELEVATED_TARGET_BLOCKED`);
//!   4. Explicit app allowlist check (`COMPUTER_USE_APP_NOT_AUTHORIZED`).
//! - Password fields (`isPassword: true`) are unconditionally redacted to `[REDACTED]`.

use crate::state::DesktopStateManager;
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::io::{self, BufRead, Read, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::State;

pub const ARGUMENT: &str = "--computer-use-mcp";
const AUTHORIZED_APPS_KEY: &str = "computer-use-authorized-apps";
const PASSWORD_REDACTED: &str = "[REDACTED]";
const MAX_TYPE_TEXT_CHARS: usize = 4096;
const MAX_PNG_BYTES: usize = 8 * 1024 * 1024;
const MAX_UIA_JSON_BYTES: usize = 256 * 1024;
const MAX_MCP_FRAME: u64 = 256 * 1024;

pub const ERR_ELEVATED_BLOCKED: &str = "WINDOWS_ELEVATED_TARGET_BLOCKED";
pub const ERR_NOT_AUTHORIZED: &str = "COMPUTER_USE_APP_NOT_AUTHORIZED";
pub const ERR_EMERGENCY_STOPPED: &str = "COMPUTER_USE_EMERGENCY_STOPPED";
pub const ERR_TARGET_CHANGED: &str = "COMPUTER_USE_TARGET_CHANGED";

const MANDATORY_LOW_RID: u32 = 0x1000;
const MANDATORY_MEDIUM_RID: u32 = 0x2000;
const MANDATORY_HIGH_RID: u32 = 0x3000;
const MANDATORY_SYSTEM_RID: u32 = 0x4000;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TokenPrivilege {
    pub elevated: bool,
    pub integrity_rid: u32,
}

impl TokenPrivilege {
    pub fn integrity_label(self) -> &'static str {
        if self.integrity_rid >= MANDATORY_SYSTEM_RID {
            "system"
        } else if self.integrity_rid >= MANDATORY_HIGH_RID {
            "high"
        } else if self.integrity_rid >= MANDATORY_MEDIUM_RID {
            "medium"
        } else if self.integrity_rid >= MANDATORY_LOW_RID {
            "low"
        } else {
            "untrusted"
        }
    }
}

/// Fail-closed privilege gate: any target with higher integrity than caller,
/// elevated while caller is unelevated, or unreadable (`ERROR_ACCESS_DENIED`)
/// is treated as elevated and blocked from automated input.
pub fn is_target_elevated_for_caller(
    caller: TokenPrivilege,
    target: Result<TokenPrivilege, u32>,
) -> bool {
    match target {
        Ok(privilege) => {
            privilege.integrity_rid > caller.integrity_rid
                || (privilege.elevated && !caller.elevated)
        }
        Err(_) => true,
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WindowRect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

mod u64_decimal_str {
    use serde::{de, Deserializer, Serializer};
    use std::fmt;

    pub fn serialize<S: Serializer>(value: &u64, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&value.to_string())
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(deserializer: D) -> Result<u64, D::Error> {
        struct U64DecimalVisitor;

        impl<'de> de::Visitor<'de> for U64DecimalVisitor {
            type Value = u64;

            fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
                formatter.write_str("a u64 encoded as a decimal string or unsigned integer")
            }

            fn visit_u64<E: de::Error>(self, value: u64) -> Result<Self::Value, E> {
                Ok(value)
            }

            fn visit_str<E: de::Error>(self, value: &str) -> Result<Self::Value, E> {
                let trimmed = value.trim();
                if trimmed.is_empty() || !trimmed.bytes().all(|b| b.is_ascii_digit()) {
                    return Err(E::custom("invalid unsigned decimal integer string"));
                }
                trimmed.parse::<u64>().map_err(E::custom)
            }
        }

        deserializer.deserialize_any(U64DecimalVisitor)
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "camelCase")]
pub struct WindowTarget {
    #[serde(with = "u64_decimal_str")]
    pub hwnd: u64,
    pub pid: u32,
    #[serde(with = "u64_decimal_str")]
    pub creation_time: u64,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WindowInfo {
    #[serde(with = "u64_decimal_str")]
    pub hwnd: u64,
    pub pid: u32,
    #[serde(with = "u64_decimal_str")]
    pub creation_time: u64,
    pub process_name: String,
    pub process_path: String,
    pub app_id: String,
    pub title: String,
    pub rect: WindowRect,
    pub elevated: bool,
    pub authorized: bool,
}

impl WindowInfo {
    pub fn target(&self) -> WindowTarget {
        WindowTarget {
            hwnd: self.hwnd,
            pid: self.pid,
            creation_time: self.creation_time,
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AuthorizedApp {
    pub app_id: String,
    pub process_name: String,
    pub display_name: String,
    pub granted_at: String,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UiaElement {
    pub index: usize,
    pub control_type: String,
    pub name: String,
    pub automation_id: String,
    pub value: Option<String>,
    pub is_password: bool,
    pub is_enabled: bool,
    pub is_offscreen: bool,
    pub rect: WindowRect,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowStateResult {
    pub window: WindowInfo,
    pub width: u32,
    pub height: u32,
    pub capture_source: String,
    pub screenshot_data_url: Option<String>,
    pub elements: Vec<UiaElement>,
    pub truncated: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceInfo {
    pub engine: &'static str,
    pub protocol_version: u32,
    pub platform: &'static str,
    pub supported: bool,
    pub emergency_stopped: bool,
    pub caller_elevated: bool,
    pub caller_integrity: String,
    pub authorized_apps: Vec<AuthorizedApp>,
    pub capabilities: Vec<&'static str>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActionAck {
    pub ok: bool,
    pub action: String,
    pub detail: String,
}

#[derive(Clone)]
struct CachedWindowState {
    target: WindowTarget,
    elements: Vec<UiaElement>,
}

#[derive(Clone, Default)]
pub struct ComputerUseState {
    emergency_stopped: Arc<AtomicBool>,
    action_lock: Arc<Mutex<()>>,
    cached_states: Arc<Mutex<HashMap<u64, CachedWindowState>>>,
}

impl ComputerUseState {
    pub fn emergency_stop(&self) {
        self.emergency_stopped.store(true, Ordering::SeqCst);
    }

    pub fn clear_stop(&self) {
        self.emergency_stopped.store(false, Ordering::SeqCst);
    }

    pub fn is_stopped(&self) -> bool {
        self.emergency_stopped.load(Ordering::SeqCst)
    }

    fn cache_elements(&self, target: WindowTarget, elements: Vec<UiaElement>) {
        if let Ok(mut guard) = self.cached_states.lock() {
            guard.insert(target.hwnd, CachedWindowState { target, elements });
        }
    }

    fn resolve_cached_element(&self, target: WindowTarget, element_index: usize) -> Option<WindowRect> {
        let guard = self.cached_states.lock().ok()?;
        let cached = guard.get(&target.hwnd)?;
        if cached.target != target {
            return None;
        }
        cached
            .elements
            .iter()
            .find(|el| el.index == element_index)
            .map(|el| el.rect)
    }
}

pub fn normalize_app_id(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 4096 || trimmed.chars().any(char::is_control) {
        return Err("无效的应用标识。".into());
    }
    let normalized = trimmed.replace('/', "\\").to_ascii_lowercase();
    if normalized.starts_with("process:") {
        Ok(normalized)
    } else {
        Ok(format!("process:{normalized}"))
    }
}

pub fn canonical_app_id_for_path(process_path: &str) -> String {
    format!("process:{}", process_path.replace('/', "\\").to_ascii_lowercase())
}

pub fn read_authorized_apps(state: &DesktopStateManager) -> Vec<AuthorizedApp> {
    let raw = state.get_value(AUTHORIZED_APPS_KEY);
    let Some(items) = raw.as_array() else {
        return Vec::new();
    };
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for item in items {
        if let Ok(mut parsed) = serde_json::from_value::<AuthorizedApp>(item.clone()) {
            if let Ok(norm) = normalize_app_id(&parsed.app_id) {
                if seen.insert(norm.clone()) {
                    parsed.app_id = norm;
                    out.push(parsed);
                }
            }
        }
    }
    out
}

pub fn authorized_app_id_set(state: &DesktopStateManager) -> HashSet<String> {
    read_authorized_apps(state)
        .into_iter()
        .map(|app| app.app_id)
        .collect()
}

pub fn grant_authorized_app(
    state: &DesktopStateManager,
    app_id: &str,
    process_name: &str,
    display_name: &str,
) -> Result<Vec<AuthorizedApp>, String> {
    let normalized_id = normalize_app_id(app_id)?;
    let proc_clean = process_name.trim();
    if proc_clean.is_empty() || proc_clean.chars().any(char::is_control) {
        return Err("无效的进程名称。".into());
    }
    let display_clean = if display_name.trim().is_empty() {
        proc_clean
    } else {
        display_name.trim()
    };
    let now = chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true);
    state.update_value_persisted(AUTHORIZED_APPS_KEY, |previous| {
        let mut apps: Vec<AuthorizedApp> = previous
            .as_array()
            .map(|items| {
                items
                    .iter()
                    .filter_map(|item| serde_json::from_value::<AuthorizedApp>(item.clone()).ok())
                    .filter_map(|mut app| {
                        normalize_app_id(&app.app_id).ok().map(|norm| {
                            app.app_id = norm;
                            app
                        })
                    })
                    .collect()
            })
            .unwrap_or_default();
        if let Some(existing) = apps.iter_mut().find(|a| a.app_id == normalized_id) {
            existing.process_name = proc_clean.to_owned();
            existing.display_name = display_clean.to_owned();
            existing.granted_at = now.clone();
        } else {
            apps.push(AuthorizedApp {
                app_id: normalized_id.clone(),
                process_name: proc_clean.to_owned(),
                display_name: display_clean.to_owned(),
                granted_at: now.clone(),
            });
        }
        serde_json::to_value(apps).map_err(|e| e.to_string())
    })?;
    let confirmed = read_authorized_apps(state);
    if !confirmed.iter().any(|a| a.app_id == normalized_id) {
        return Err("授权白名单写入后读回校验失败。".into());
    }
    Ok(confirmed)
}

pub fn revoke_authorized_app(
    state: &DesktopStateManager,
    app_id: &str,
) -> Result<Vec<AuthorizedApp>, String> {
    let normalized_id = normalize_app_id(app_id)?;
    state.update_value_persisted(AUTHORIZED_APPS_KEY, |previous| {
        let apps: Vec<AuthorizedApp> = previous
            .as_array()
            .map(|items| {
                items
                    .iter()
                    .filter_map(|item| serde_json::from_value::<AuthorizedApp>(item.clone()).ok())
                    .filter_map(|mut app| {
                        normalize_app_id(&app.app_id).ok().map(|norm| {
                            app.app_id = norm;
                            app
                        })
                    })
                    .filter(|app| app.app_id != normalized_id)
                    .collect()
            })
            .unwrap_or_default();
        serde_json::to_value(apps).map_err(|e| e.to_string())
    })?;
    let confirmed = read_authorized_apps(state);
    if confirmed.iter().any(|a| a.app_id == normalized_id) {
        return Err("撤销授权后读回校验失败。".into());
    }
    Ok(confirmed)
}

pub fn redact_password_elements(elements: &mut [UiaElement]) {
    for el in elements.iter_mut() {
        if el.is_password {
            el.value = Some(PASSWORD_REDACTED.to_owned());
        }
    }
}

pub fn check_write_guards(
    emergency_stopped: bool,
    live: Option<&WindowInfo>,
    target: &WindowTarget,
    authorized_ids: &HashSet<String>,
) -> Result<(), String> {
    if emergency_stopped {
        return Err(format!(
            "{ERR_EMERGENCY_STOPPED}: 电脑操控已紧急停止，请先在设置中恢复。"
        ));
    }
    if target.hwnd == 0 || target.pid == 0 || target.creation_time == 0 {
        return Err(format!("{ERR_TARGET_CHANGED}: 目标窗口标识无效。"));
    }
    let Some(info) = live else {
        return Err(format!(
            "{ERR_TARGET_CHANGED}: 目标窗口不存在或已关闭。"
        ));
    };
    if info.hwnd != target.hwnd
        || info.pid != target.pid
        || info.creation_time != target.creation_time
    {
        return Err(format!(
            "{ERR_TARGET_CHANGED}: 目标窗口句柄或进程已被复用，已中止操作。"
        ));
    }
    if info.elevated {
        return Err(format!(
            "{ERR_ELEVATED_BLOCKED}: 目标窗口运行在高完整性或提权进程中，已拒绝发送输入。"
        ));
    }
    if !authorized_ids.contains(&info.app_id) {
        return Err(format!(
            "{ERR_NOT_AUTHORIZED}: 应用 {} 尚未在「电脑操控」白名单中授权。",
            info.process_name
        ));
    }
    Ok(())
}

pub fn parse_key_chord(chord: &str) -> Result<Vec<u16>, String> {
    let trimmed = chord.trim();
    if trimmed.is_empty() {
        return Err("按键组合不能为空。".into());
    }
    let mut vks = Vec::new();
    for raw_part in trimmed.split('+') {
        let part = raw_part.trim();
        if part.is_empty() {
            return Err(format!("无效的按键组合：{chord}"));
        }
        let lower = part.to_ascii_lowercase();
        let vk = match lower.as_str() {
            "control_l" | "control_r" | "ctrl" | "control" => 0x11, // VK_CONTROL
            "shift_l" | "shift_r" | "shift" => 0x10,                // VK_SHIFT
            "alt_l" | "alt_r" | "alt" | "menu" => 0x12,             // VK_MENU
            "super_l" | "super_r" | "meta" | "win" | "lwin" => 0x5B, // VK_LWIN
            "return" | "enter" => 0x0D,                             // VK_RETURN
            "tab" => 0x09,                                          // VK_TAB
            "escape" | "esc" => 0x1B,                               // VK_ESCAPE
            "backspace" | "back" => 0x08,                           // VK_BACK
            "delete" | "del" => 0x2E,                               // VK_DELETE
            "space" => 0x20,                                        // VK_SPACE
            "up" | "arrowup" => 0x26,                               // VK_UP
            "down" | "arrowdown" => 0x28,                           // VK_DOWN
            "left" | "arrowleft" => 0x25,                           // VK_LEFT
            "right" | "arrowright" => 0x27,                         // VK_RIGHT
            "home" => 0x24,                                         // VK_HOME
            "end" => 0x23,                                          // VK_END
            "pageup" | "page_up" | "prior" => 0x21,                 // VK_PRIOR
            "pagedown" | "page_down" | "next" => 0x22,              // VK_NEXT
            "insert" => 0x2D,                                       // VK_INSERT
            "f1" => 0x70,
            "f2" => 0x71,
            "f3" => 0x72,
            "f4" => 0x73,
            "f5" => 0x74,
            "f6" => 0x75,
            "f7" => 0x76,
            "f8" => 0x77,
            "f9" => 0x78,
            "f10" => 0x79,
            "f11" => 0x7A,
            "f12" => 0x7B,
            _ if part.len() == 1 => {
                let b = part.as_bytes()[0].to_ascii_uppercase();
                if b.is_ascii_alphanumeric() {
                    u16::from(b)
                } else {
                    return Err(format!("不支持的按键：{part}"));
                }
            }
            _ => return Err(format!("不支持的按键：{part}")),
        };
        vks.push(vk);
    }
    if vks.is_empty() || vks.len() > 5 {
        return Err(format!("无效的按键组合长度：{chord}"));
    }
    Ok(vks)
}

#[cfg(windows)]
mod win {
    use super::*;
    use std::ffi::c_void;
    use std::ptr::null_mut;

    const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;
    const TOKEN_QUERY: u32 = 0x0008;
    const TOKEN_ELEVATION_CLASS: u32 = 20;
    const TOKEN_INTEGRITY_LEVEL_CLASS: u32 = 25;
    const ERROR_ACCESS_DENIED: u32 = 5;
    const STILL_ACTIVE: u32 = 259;
    const DWMWA_CLOAKED: u32 = 14;
    const GWL_EXSTYLE: i32 = -20;
    const WS_EX_TOOLWINDOW: i32 = 0x0000_0080;
    const SW_RESTORE: i32 = 9;
    const SM_XVIRTUALSCREEN: i32 = 76;
    const SM_YVIRTUALSCREEN: i32 = 77;
    const SM_CXVIRTUALSCREEN: i32 = 78;
    const SM_CYVIRTUALSCREEN: i32 = 79;

    const INPUT_MOUSE: u32 = 0;
    const INPUT_KEYBOARD: u32 = 1;
    const MOUSEEVENTF_MOVE: u32 = 0x0001;
    const MOUSEEVENTF_LEFTDOWN: u32 = 0x0002;
    const MOUSEEVENTF_LEFTUP: u32 = 0x0004;
    const MOUSEEVENTF_RIGHTDOWN: u32 = 0x0008;
    const MOUSEEVENTF_RIGHTUP: u32 = 0x0010;
    const MOUSEEVENTF_VIRTUALDESK: u32 = 0x4000;
    const MOUSEEVENTF_ABSOLUTE: u32 = 0x8000;
    const KEYEVENTF_KEYUP: u32 = 0x0002;
    const KEYEVENTF_UNICODE: u32 = 0x0004;

    #[repr(C)]
    #[derive(Default)]
    struct FileTime {
        low: u32,
        high: u32,
    }

    #[repr(C)]
    #[derive(Default, Clone, Copy)]
    struct Rect {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[repr(C)]
    struct TokenElevation {
        token_is_elevated: u32,
    }

    #[repr(C)]
    struct SidAndAttributes {
        sid: *mut c_void,
        attributes: u32,
    }

    #[repr(C)]
    struct TokenMandatoryLabel {
        label: SidAndAttributes,
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct MouseInput {
        dx: i32,
        dy: i32,
        mouse_data: u32,
        dw_flags: u32,
        time: u32,
        _pad: u32,
        dw_extra_info: usize,
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct KeybdInput {
        w_vk: u16,
        w_scan: u16,
        dw_flags: u32,
        time: u32,
        _pad: u32,
        dw_extra_info: usize,
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    union InputUnion {
        mi: MouseInput,
        ki: KeybdInput,
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct Input {
        r#type: u32,
        _pad: u32,
        data: InputUnion,
    }

    #[cfg(target_arch = "x86_64")]
    const _: () = assert!(std::mem::size_of::<Input>() == 40);

    #[repr(C)]
    #[derive(Default)]
    struct NativeResult {
        code: u32,
        hresult: i32,
        width: u32,
        height: u32,
        capture_source: u32,
        png_length: u32,
        elements_length: u32,
        truncated: u32,
    }

    type EnumWindowsProc = unsafe extern "system" fn(*mut c_void, isize) -> i32;

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetCurrentProcess() -> *mut c_void;
        fn GetCurrentProcessId() -> u32;
        fn OpenProcess(access: u32, inherit: i32, pid: u32) -> *mut c_void;
        fn CloseHandle(handle: *mut c_void) -> i32;
        fn GetProcessTimes(
            handle: *mut c_void,
            creation: *mut FileTime,
            exit: *mut FileTime,
            kernel: *mut FileTime,
            user: *mut FileTime,
        ) -> i32;
        fn GetExitCodeProcess(handle: *mut c_void, code: *mut u32) -> i32;
        fn QueryFullProcessImageNameW(
            handle: *mut c_void,
            flags: u32,
            path: *mut u16,
            size: *mut u32,
        ) -> i32;
        fn GetLastError() -> u32;
    }

    #[link(name = "advapi32")]
    unsafe extern "system" {
        fn OpenProcessToken(
            process: *mut c_void,
            access: u32,
            token: *mut *mut c_void,
        ) -> i32;
        fn GetTokenInformation(
            token: *mut c_void,
            class: u32,
            info: *mut c_void,
            length: u32,
            return_length: *mut u32,
        ) -> i32;
        fn GetSidSubAuthorityCount(sid: *mut c_void) -> *mut u8;
        fn GetSidSubAuthority(sid: *mut c_void, sub_authority: u32) -> *mut u32;
    }

    #[link(name = "user32")]
    unsafe extern "system" {
        fn EnumWindows(callback: EnumWindowsProc, lparam: isize) -> i32;
        fn IsWindow(hwnd: *mut c_void) -> i32;
        fn IsWindowVisible(hwnd: *mut c_void) -> i32;
        fn IsIconic(hwnd: *mut c_void) -> i32;
        fn GetWindowRect(hwnd: *mut c_void, rect: *mut Rect) -> i32;
        fn GetWindowThreadProcessId(hwnd: *mut c_void, pid: *mut u32) -> u32;
        fn GetWindowTextLengthW(hwnd: *mut c_void) -> i32;
        fn GetWindowTextW(hwnd: *mut c_void, buf: *mut u16, max_count: i32) -> i32;
        fn GetWindowLongW(hwnd: *mut c_void, index: i32) -> i32;
        fn SetForegroundWindow(hwnd: *mut c_void) -> i32;
        fn ShowWindow(hwnd: *mut c_void, cmd: i32) -> i32;
        fn GetSystemMetrics(index: i32) -> i32;
        fn SendInput(count: u32, inputs: *const Input, size: i32) -> u32;
    }

    #[link(name = "dwmapi")]
    unsafe extern "system" {
        fn DwmGetWindowAttribute(
            hwnd: *mut c_void,
            attr: u32,
            pv: *mut c_void,
            cb: u32,
        ) -> i32;
    }

    extern "C" {
        fn codex_computer_use_get_window_state(
            hwnd: u64,
            pid: u32,
            creation_filetime: u64,
            include_screenshot: u32,
            include_uia: u32,
            frame_timeout_ms: u32,
            result: *mut NativeResult,
            png_buffer: *mut u8,
            png_capacity: u32,
            elements_json_utf8: *mut u8,
            elements_capacity: u32,
        ) -> i32;
    }

    struct OwnedHandle(*mut c_void);
    impl Drop for OwnedHandle {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    CloseHandle(self.0);
                }
            }
        }
    }

    fn query_token_privilege(process: *mut c_void) -> Result<TokenPrivilege, u32> {
        let mut raw_token: *mut c_void = null_mut();
        if unsafe { OpenProcessToken(process, TOKEN_QUERY, &mut raw_token) } == 0 {
            return Err(unsafe { GetLastError() });
        }
        let token = OwnedHandle(raw_token);

        let mut elevation = TokenElevation {
            token_is_elevated: 0,
        };
        let mut ret_len = 0u32;
        let elevated = if unsafe {
            GetTokenInformation(
                token.0,
                TOKEN_ELEVATION_CLASS,
                (&mut elevation as *mut TokenElevation).cast(),
                std::mem::size_of::<TokenElevation>() as u32,
                &mut ret_len,
            )
        } != 0
        {
            elevation.token_is_elevated != 0
        } else {
            return Err(unsafe { GetLastError() });
        };

        let mut buf_len = 0u32;
        unsafe {
            GetTokenInformation(
                token.0,
                TOKEN_INTEGRITY_LEVEL_CLASS,
                null_mut(),
                0,
                &mut buf_len,
            );
        }
        if buf_len < std::mem::size_of::<TokenMandatoryLabel>() as u32 || buf_len > 65536 {
            return Err(unsafe { GetLastError() });
        }
        let mut buffer = vec![0u8; buf_len as usize];
        if unsafe {
            GetTokenInformation(
                token.0,
                TOKEN_INTEGRITY_LEVEL_CLASS,
                buffer.as_mut_ptr().cast(),
                buf_len,
                &mut buf_len,
            )
        } == 0
        {
            return Err(unsafe { GetLastError() });
        }
        let label = unsafe { &*(buffer.as_ptr() as *const TokenMandatoryLabel) };
        if label.label.sid.is_null() {
            return Err(ERROR_ACCESS_DENIED);
        }
        let count_ptr = unsafe { GetSidSubAuthorityCount(label.label.sid) };
        if count_ptr.is_null() {
            return Err(ERROR_ACCESS_DENIED);
        }
        let count = unsafe { *count_ptr };
        if count == 0 {
            return Err(ERROR_ACCESS_DENIED);
        }
        let rid_ptr = unsafe { GetSidSubAuthority(label.label.sid, u32::from(count - 1)) };
        if rid_ptr.is_null() {
            return Err(ERROR_ACCESS_DENIED);
        }
        let integrity_rid = unsafe { *rid_ptr };
        Ok(TokenPrivilege {
            elevated,
            integrity_rid,
        })
    }

    pub fn caller_privilege() -> TokenPrivilege {
        query_token_privilege(unsafe { GetCurrentProcess() }).unwrap_or(TokenPrivilege {
            elevated: false,
            integrity_rid: MANDATORY_MEDIUM_RID,
        })
    }

    fn inspect_window(
        hwnd: *mut c_void,
        caller: TokenPrivilege,
        authorized_ids: &HashSet<String>,
        self_pid: u32,
        include_self: bool,
    ) -> Option<WindowInfo> {
        if hwnd.is_null() || unsafe { IsWindow(hwnd) } == 0 || unsafe { IsWindowVisible(hwnd) } == 0
        {
            return None;
        }
        let ex_style = unsafe { GetWindowLongW(hwnd, GWL_EXSTYLE) };
        if (ex_style & WS_EX_TOOLWINDOW) != 0 {
            return None;
        }
        let mut cloaked: u32 = 0;
        let hr = unsafe {
            DwmGetWindowAttribute(
                hwnd,
                DWMWA_CLOAKED,
                (&mut cloaked as *mut u32).cast(),
                std::mem::size_of::<u32>() as u32,
            )
        };
        if hr == 0 && cloaked != 0 {
            return None;
        }

        let mut rect = Rect::default();
        if unsafe { GetWindowRect(hwnd, &mut rect) } == 0 {
            return None;
        }
        let width = rect.right - rect.left;
        let height = rect.bottom - rect.top;
        if width <= 1 || height <= 1 {
            return None;
        }

        let title_len = unsafe { GetWindowTextLengthW(hwnd) };
        if title_len <= 0 {
            return None;
        }
        let mut title_buf = vec![0u16; (title_len as usize).min(1024) + 1];
        let copied = unsafe { GetWindowTextW(hwnd, title_buf.as_mut_ptr(), title_buf.len() as i32) };
        if copied <= 0 {
            return None;
        }
        let title = String::from_utf16_lossy(&title_buf[..copied as usize])
            .trim()
            .to_owned();
        if title.is_empty() {
            return None;
        }

        let mut pid = 0u32;
        unsafe { GetWindowThreadProcessId(hwnd, &mut pid) };
        if pid == 0 || (!include_self && pid == self_pid) {
            return None;
        }

        let raw_proc = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
        let (creation_time, process_path, elevated) = if raw_proc.is_null() {
            let err = unsafe { GetLastError() };
            let elevated = is_target_elevated_for_caller(caller, Err(err));
            (0u64, String::new(), elevated)
        } else {
            let proc_handle = OwnedHandle(raw_proc);
            let mut exit_code = 0u32;
            if unsafe { GetExitCodeProcess(proc_handle.0, &mut exit_code) } == 0
                || exit_code != STILL_ACTIVE
            {
                return None;
            }
            let mut creation = FileTime::default();
            let mut exit = FileTime::default();
            let mut kernel = FileTime::default();
            let mut user = FileTime::default();
            let creation_time = if unsafe {
                GetProcessTimes(
                    proc_handle.0,
                    &mut creation,
                    &mut exit,
                    &mut kernel,
                    &mut user,
                )
            } != 0
            {
                (u64::from(creation.high) << 32) | u64::from(creation.low)
            } else {
                0
            };

            let mut path_buf = vec![0u16; 2048];
            let mut path_len = path_buf.len() as u32;
            let process_path = if unsafe {
                QueryFullProcessImageNameW(proc_handle.0, 0, path_buf.as_mut_ptr(), &mut path_len)
            } != 0
                && path_len > 0
                && (path_len as usize) < path_buf.len()
            {
                String::from_utf16_lossy(&path_buf[..path_len as usize])
            } else {
                String::new()
            };

            let target_priv = query_token_privilege(proc_handle.0);
            let elevated = is_target_elevated_for_caller(caller, target_priv);
            (creation_time, process_path, elevated)
        };

        let process_name = process_path
            .rsplit(['\\', '/'])
            .next()
            .filter(|s| !s.is_empty())
            .unwrap_or("unknown.exe")
            .to_owned();
        let app_id = if process_path.is_empty() {
            format!("pid:{pid}")
        } else {
            canonical_app_id_for_path(&process_path)
        };
        let authorized = !elevated && authorized_ids.contains(&app_id);

        Some(WindowInfo {
            hwnd: hwnd as usize as u64,
            pid,
            creation_time,
            process_name,
            process_path,
            app_id,
            title,
            rect: WindowRect {
                x: rect.left,
                y: rect.top,
                width,
                height,
            },
            elevated,
            authorized,
        })
    }

    pub fn list_windows(
        authorized_ids: &HashSet<String>,
        include_self: bool,
    ) -> Vec<WindowInfo> {
        struct Context<'a> {
            caller: TokenPrivilege,
            authorized_ids: &'a HashSet<String>,
            self_pid: u32,
            include_self: bool,
            windows: Vec<WindowInfo>,
        }

        unsafe extern "system" fn callback(hwnd: *mut c_void, lparam: isize) -> i32 {
            let ctx = unsafe { &mut *(lparam as *mut Context<'_>) };
            if ctx.windows.len() >= 120 {
                return 0;
            }
            if let Some(info) = inspect_window(
                hwnd,
                ctx.caller,
                ctx.authorized_ids,
                ctx.self_pid,
                ctx.include_self,
            ) {
                ctx.windows.push(info);
            }
            1
        }

        let mut ctx = Context {
            caller: caller_privilege(),
            authorized_ids,
            self_pid: unsafe { GetCurrentProcessId() },
            include_self,
            windows: Vec::new(),
        };
        unsafe {
            EnumWindows(callback, (&mut ctx as *mut Context<'_>) as isize);
        }
        ctx.windows
    }

    pub fn inspect_target(
        target: WindowTarget,
        authorized_ids: &HashSet<String>,
    ) -> Option<WindowInfo> {
        if target.hwnd == 0 {
            return None;
        }
        let hwnd = target.hwnd as usize as *mut c_void;
        inspect_window(
            hwnd,
            caller_privilege(),
            authorized_ids,
            unsafe { GetCurrentProcessId() },
            true,
        )
    }

    pub fn get_window_state(
        window: WindowInfo,
        include_screenshot: bool,
        include_uia: bool,
    ) -> Result<WindowStateResult, String> {
        let mut result = NativeResult::default();
        let mut png_buf = if include_screenshot {
            vec![0u8; MAX_PNG_BYTES]
        } else {
            Vec::new()
        };
        let mut uia_buf = if include_uia {
            vec![0u8; MAX_UIA_JSON_BYTES]
        } else {
            Vec::new()
        };

        let code = unsafe {
            codex_computer_use_get_window_state(
                window.hwnd,
                window.pid,
                window.creation_time,
                u32::from(include_screenshot),
                u32::from(include_uia),
                2500,
                &mut result,
                if png_buf.is_empty() {
                    null_mut()
                } else {
                    png_buf.as_mut_ptr()
                },
                png_buf.len() as u32,
                if uia_buf.is_empty() {
                    null_mut()
                } else {
                    uia_buf.as_mut_ptr()
                },
                uia_buf.len() as u32,
            )
        };

        if code != 0 || result.code != 0 {
            return Err(match result.code {
                2 => format!("{ERR_TARGET_CHANGED}: 目标窗口在捕获期间关闭或身份变更。"),
                5 => format!("{ERR_ELEVATED_BLOCKED}: 访问目标窗口被拒绝（可能为提权窗口）。"),
                4 => "捕获窗口画面超时。".into(),
                _ => format!(
                    "无法获取窗口状态（code={}, hr=0x{:08x}）。",
                    result.code, result.hresult as u32
                ),
            });
        }

        let screenshot_data_url = if include_screenshot && result.png_length > 0 {
            let len = (result.png_length as usize).min(png_buf.len());
            Some(format!(
                "data:image/png;base64,{}",
                STANDARD.encode(&png_buf[..len])
            ))
        } else {
            None
        };

        let mut elements: Vec<UiaElement> = if include_uia && result.elements_length > 0 {
            let len = (result.elements_length as usize).min(uia_buf.len());
            serde_json::from_slice(&uia_buf[..len]).unwrap_or_default()
        } else {
            Vec::new()
        };
        redact_password_elements(&mut elements);

        let capture_source = match result.capture_source {
            1 => "wgc",
            2 => "print_window",
            _ => "none",
        }
        .to_owned();

        Ok(WindowStateResult {
            window,
            width: result.width,
            height: result.height,
            capture_source,
            screenshot_data_url,
            elements,
            truncated: result.truncated != 0,
        })
    }

    fn focus_window(hwnd_u64: u64) {
        let hwnd = hwnd_u64 as usize as *mut c_void;
        unsafe {
            if IsIconic(hwnd) != 0 {
                ShowWindow(hwnd, SW_RESTORE);
            }
            SetForegroundWindow(hwnd);
        }
        std::thread::sleep(std::time::Duration::from_millis(40));
    }

    pub fn send_click(hwnd: u64, x: i32, y: i32, button: &str) -> Result<(), String> {
        focus_window(hwnd);
        let vx = unsafe { GetSystemMetrics(SM_XVIRTUALSCREEN) };
        let vy = unsafe { GetSystemMetrics(SM_YVIRTUALSCREEN) };
        let vw = unsafe { GetSystemMetrics(SM_CXVIRTUALSCREEN) }.max(1);
        let vh = unsafe { GetSystemMetrics(SM_CYVIRTUALSCREEN) }.max(1);
        let norm_x = (((i64::from(x - vx) * 65535) / i64::from((vw - 1).max(1))).clamp(0, 65535)) as i32;
        let norm_y = (((i64::from(y - vy) * 65535) / i64::from((vh - 1).max(1))).clamp(0, 65535)) as i32;

        let make_mouse = |flags: u32| Input {
            r#type: INPUT_MOUSE,
            _pad: 0,
            data: InputUnion {
                mi: MouseInput {
                    dx: norm_x,
                    dy: norm_y,
                    mouse_data: 0,
                    dw_flags: flags,
                    time: 0,
                    _pad: 0,
                    dw_extra_info: 0,
                },
            },
        };

        let move_flags = MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK;
        let (down_flag, up_flag, repeat) = match button {
            "right" => (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP, 1),
            "double" => (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, 2),
            _ => (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, 1),
        };
        let mut inputs = vec![make_mouse(move_flags)];
        for _ in 0..repeat {
            inputs.push(make_mouse(move_flags | down_flag));
            inputs.push(make_mouse(move_flags | up_flag));
        }
        let sent = unsafe {
            SendInput(
                inputs.len() as u32,
                inputs.as_ptr(),
                std::mem::size_of::<Input>() as i32,
            )
        };
        if sent as usize != inputs.len() {
            return Err(format!(
                "{ERR_ELEVATED_BLOCKED}: SendInput 未完整送达（sent={sent}/{}，可能被 UIPI 拦截）。",
                inputs.len()
            ));
        }
        Ok(())
    }

    pub fn send_key_chord(hwnd: u64, vks: &[u16]) -> Result<(), String> {
        focus_window(hwnd);
        let make_vk = |vk: u16, up: bool| Input {
            r#type: INPUT_KEYBOARD,
            _pad: 0,
            data: InputUnion {
                ki: KeybdInput {
                    w_vk: vk,
                    w_scan: 0,
                    dw_flags: if up { KEYEVENTF_KEYUP } else { 0 },
                    time: 0,
                    _pad: 0,
                    dw_extra_info: 0,
                },
            },
        };
        let mut inputs = Vec::with_capacity(vks.len() * 2);
        for &vk in vks {
            inputs.push(make_vk(vk, false));
        }
        for &vk in vks.iter().rev() {
            inputs.push(make_vk(vk, true));
        }
        let sent = unsafe {
            SendInput(
                inputs.len() as u32,
                inputs.as_ptr(),
                std::mem::size_of::<Input>() as i32,
            )
        };
        if sent as usize != inputs.len() {
            return Err(format!(
                "{ERR_ELEVATED_BLOCKED}: 组合键未完整送达（sent={sent}/{}）。",
                inputs.len()
            ));
        }
        Ok(())
    }

    pub fn send_unicode_text(
        hwnd: u64,
        text: &str,
        emergency_stopped: &AtomicBool,
    ) -> Result<usize, String> {
        focus_window(hwnd);
        let units: Vec<u16> = text.encode_utf16().collect();
        let mut sent_units = 0usize;
        for chunk in units.chunks(32) {
            if emergency_stopped.load(Ordering::SeqCst) {
                return Err(format!(
                    "{ERR_EMERGENCY_STOPPED}: 文本输入在紧急停止后中断。"
                ));
            }
            let mut inputs = Vec::with_capacity(chunk.len() * 2);
            for &unit in chunk {
                inputs.push(Input {
                    r#type: INPUT_KEYBOARD,
                    _pad: 0,
                    data: InputUnion {
                        ki: KeybdInput {
                            w_vk: 0,
                            w_scan: unit,
                            dw_flags: KEYEVENTF_UNICODE,
                            time: 0,
                            _pad: 0,
                            dw_extra_info: 0,
                        },
                    },
                });
                inputs.push(Input {
                    r#type: INPUT_KEYBOARD,
                    _pad: 0,
                    data: InputUnion {
                        ki: KeybdInput {
                            w_vk: 0,
                            w_scan: unit,
                            dw_flags: KEYEVENTF_UNICODE | KEYEVENTF_KEYUP,
                            time: 0,
                            _pad: 0,
                            dw_extra_info: 0,
                        },
                    },
                });
            }
            let sent = unsafe {
                SendInput(
                    inputs.len() as u32,
                    inputs.as_ptr(),
                    std::mem::size_of::<Input>() as i32,
                )
            };
            if sent as usize != inputs.len() {
                return Err(format!(
                    "{ERR_ELEVATED_BLOCKED}: 文本输入被中断或拦截（sent={sent}/{}）。",
                    inputs.len()
                ));
            }
            sent_units += chunk.len();
        }
        Ok(sent_units)
    }
}

#[cfg(not(windows))]
mod win {
    use super::*;

    pub fn caller_privilege() -> TokenPrivilege {
        TokenPrivilege {
            elevated: false,
            integrity_rid: MANDATORY_MEDIUM_RID,
        }
    }
    pub fn list_windows(_: &HashSet<String>, _: bool) -> Vec<WindowInfo> {
        Vec::new()
    }
    pub fn inspect_target(_: WindowTarget, _: &HashSet<String>) -> Option<WindowInfo> {
        None
    }
    pub fn get_window_state(_: WindowInfo, _: bool, _: bool) -> Result<WindowStateResult, String> {
        Err("当前平台不支持原生 Win32/UIA 电脑操控。".into())
    }
    pub fn send_click(_: u64, _: i32, _: i32, _: &str) -> Result<(), String> {
        Err("当前平台不支持原生 Win32/UIA 电脑操控。".into())
    }
    pub fn send_key_chord(_: u64, _: &[u16]) -> Result<(), String> {
        Err("当前平台不支持原生 Win32/UIA 电脑操控。".into())
    }
    pub fn send_unicode_text(_: u64, _: &str, _: &AtomicBool) -> Result<usize, String> {
        Err("当前平台不支持原生 Win32/UIA 电脑操控。".into())
    }
}

// =============================================================================
// Core Engine Operations (shared by Tauri commands and --computer-use-mcp)
// =============================================================================

pub fn service_info_sync(
    desktop: &DesktopStateManager,
    cu: &ComputerUseState,
) -> ServiceInfo {
    let caller = win::caller_privilege();
    ServiceInfo {
        engine: "codex-win32-uia",
        protocol_version: 1,
        platform: std::env::consts::OS,
        supported: cfg!(windows),
        emergency_stopped: cu.is_stopped(),
        caller_elevated: caller.elevated,
        caller_integrity: caller.integrity_label().to_owned(),
        authorized_apps: read_authorized_apps(desktop),
        capabilities: vec![
            "service_info",
            "list_windows",
            "get_window_state",
            "click",
            "press_key",
            "type_text",
        ],
    }
}

pub fn list_windows_sync(
    desktop: &DesktopStateManager,
    include_self: bool,
) -> Vec<WindowInfo> {
    let authorized = authorized_app_id_set(desktop);
    win::list_windows(&authorized, include_self)
}

pub fn get_window_state_sync(
    desktop: &DesktopStateManager,
    cu: &ComputerUseState,
    window: WindowTarget,
    include_screenshot: bool,
    include_uia: bool,
) -> Result<WindowStateResult, String> {
    if cu.is_stopped() {
        return Err(format!(
            "{ERR_EMERGENCY_STOPPED}: 电脑操控已紧急停止，请先恢复。"
        ));
    }
    let authorized = authorized_app_id_set(desktop);
    let live = win::inspect_target(window, &authorized).ok_or_else(|| {
        format!("{ERR_TARGET_CHANGED}: 目标窗口不存在或已关闭。")
    })?;
    if live.hwnd != window.hwnd
        || live.pid != window.pid
        || live.creation_time != window.creation_time
    {
        return Err(format!(
            "{ERR_TARGET_CHANGED}: 目标窗口身份已变化，请重新枚举窗口。"
        ));
    }
    if live.elevated {
        return Err(format!(
            "{ERR_ELEVATED_BLOCKED}: 目标窗口处于高完整性或提权进程中，已拒绝读取。"
        ));
    }
    let result = win::get_window_state(live, include_screenshot, include_uia)?;
    if include_uia {
        cu.cache_elements(window, result.elements.clone());
    }
    Ok(result)
}

pub fn click_sync(
    desktop: &DesktopStateManager,
    cu: &ComputerUseState,
    window: WindowTarget,
    element_index: Option<usize>,
    x: Option<i32>,
    y: Option<i32>,
    button: &str,
) -> Result<ActionAck, String> {
    let _guard = cu
        .action_lock
        .lock()
        .map_err(|_| "电脑操控执行锁不可用。".to_owned())?;
    let authorized = authorized_app_id_set(desktop);
    let live = win::inspect_target(window, &authorized);
    check_write_guards(cu.is_stopped(), live.as_ref(), &window, &authorized)?;
    let info = live.unwrap();

    let (click_x, click_y) = if let Some(index) = element_index {
        let rect = cu.resolve_cached_element(window, index).ok_or_else(|| {
            format!("未找到元素索引 {index}，请先重新调用 get_window_state。")
        })?;
        (rect.x + rect.width / 2, rect.y + rect.height / 2)
    } else if let (Some(cx), Some(cy)) = (x, y) {
        let inside = cx >= info.rect.x
            && cx <= info.rect.x + info.rect.width
            && cy >= info.rect.y
            && cy <= info.rect.y + info.rect.height;
        if !inside {
            return Err("点击坐标超出目标窗口边界，已拒绝执行。".into());
        }
        (cx, cy)
    } else {
        return Err("click 需要提供 elementIndex 或 (x, y) 坐标。".into());
    };

    let normalized_button = match button {
        "right" => "right",
        "double" => "double",
        _ => "left",
    };
    win::send_click(window.hwnd, click_x, click_y, normalized_button)?;
    Ok(ActionAck {
        ok: true,
        action: "click".into(),
        detail: format!("({click_x}, {click_y}) [{normalized_button}]"),
    })
}

pub fn press_key_sync(
    desktop: &DesktopStateManager,
    cu: &ComputerUseState,
    window: WindowTarget,
    key: &str,
) -> Result<ActionAck, String> {
    let vks = parse_key_chord(key)?;
    let _guard = cu
        .action_lock
        .lock()
        .map_err(|_| "电脑操控执行锁不可用。".to_owned())?;
    let authorized = authorized_app_id_set(desktop);
    let live = win::inspect_target(window, &authorized);
    check_write_guards(cu.is_stopped(), live.as_ref(), &window, &authorized)?;
    win::send_key_chord(window.hwnd, &vks)?;
    Ok(ActionAck {
        ok: true,
        action: "press_key".into(),
        detail: key.to_owned(),
    })
}

pub fn type_text_sync(
    desktop: &DesktopStateManager,
    cu: &ComputerUseState,
    window: WindowTarget,
    text: &str,
) -> Result<ActionAck, String> {
    if text.is_empty() {
        return Err("输入文本不能为空。".into());
    }
    if text.chars().count() > MAX_TYPE_TEXT_CHARS {
        return Err(format!("单次输入文本不能超过 {MAX_TYPE_TEXT_CHARS} 个字符。"));
    }
    let _guard = cu
        .action_lock
        .lock()
        .map_err(|_| "电脑操控执行锁不可用。".to_owned())?;
    let authorized = authorized_app_id_set(desktop);
    let live = win::inspect_target(window, &authorized);
    check_write_guards(cu.is_stopped(), live.as_ref(), &window, &authorized)?;
    let units = win::send_unicode_text(window.hwnd, text, &cu.emergency_stopped)?;
    Ok(ActionAck {
        ok: true,
        action: "type_text".into(),
        detail: format!("已发送 {units} 个 UTF-16 码元"),
    })
}

// =============================================================================
// Tauri Commands
// =============================================================================

#[tauri::command]
pub async fn computer_use_service_info(
    state: State<'_, crate::AppState>,
    cu: State<'_, ComputerUseState>,
) -> Result<ServiceInfo, String> {
    let desktop = state.desktop_state.clone();
    let cu = cu.inner().clone();
    tokio::task::spawn_blocking(move || service_info_sync(&desktop, &cu))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn computer_use_list_windows(
    state: State<'_, crate::AppState>,
    include_self: Option<bool>,
) -> Result<Vec<WindowInfo>, String> {
    let desktop = state.desktop_state.clone();
    let include = include_self.unwrap_or(false);
    tokio::task::spawn_blocking(move || list_windows_sync(&desktop, include))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn computer_use_get_window_state(
    state: State<'_, crate::AppState>,
    cu: State<'_, ComputerUseState>,
    window: WindowTarget,
    include_screenshot: Option<bool>,
    include_uia: Option<bool>,
) -> Result<WindowStateResult, String> {
    let desktop = state.desktop_state.clone();
    let cu = cu.inner().clone();
    let shot = include_screenshot.unwrap_or(true);
    let uia = include_uia.unwrap_or(true);
    tokio::task::spawn_blocking(move || get_window_state_sync(&desktop, &cu, window, shot, uia))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn computer_use_click(
    state: State<'_, crate::AppState>,
    cu: State<'_, ComputerUseState>,
    window: WindowTarget,
    element_index: Option<usize>,
    x: Option<i32>,
    y: Option<i32>,
    button: Option<String>,
) -> Result<ActionAck, String> {
    let desktop = state.desktop_state.clone();
    let cu = cu.inner().clone();
    let btn = button.unwrap_or_else(|| "left".into());
    tokio::task::spawn_blocking(move || {
        click_sync(&desktop, &cu, window, element_index, x, y, &btn)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn computer_use_press_key(
    state: State<'_, crate::AppState>,
    cu: State<'_, ComputerUseState>,
    window: WindowTarget,
    key: String,
) -> Result<ActionAck, String> {
    let desktop = state.desktop_state.clone();
    let cu = cu.inner().clone();
    tokio::task::spawn_blocking(move || press_key_sync(&desktop, &cu, window, &key))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn computer_use_type_text(
    state: State<'_, crate::AppState>,
    cu: State<'_, ComputerUseState>,
    window: WindowTarget,
    text: String,
) -> Result<ActionAck, String> {
    let desktop = state.desktop_state.clone();
    let cu = cu.inner().clone();
    tokio::task::spawn_blocking(move || type_text_sync(&desktop, &cu, window, &text))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn computer_use_grant_app(
    state: State<'_, crate::AppState>,
    app_id: String,
    process_name: String,
    display_name: Option<String>,
) -> Result<Vec<AuthorizedApp>, String> {
    grant_authorized_app(
        &state.desktop_state,
        &app_id,
        &process_name,
        display_name.as_deref().unwrap_or(&process_name),
    )
}

#[tauri::command]
pub fn computer_use_revoke_app(
    state: State<'_, crate::AppState>,
    app_id: String,
) -> Result<Vec<AuthorizedApp>, String> {
    revoke_authorized_app(&state.desktop_state, &app_id)
}

#[tauri::command]
pub fn computer_use_emergency_stop(
    state: State<'_, crate::AppState>,
    cu: State<'_, ComputerUseState>,
) -> ServiceInfo {
    cu.emergency_stop();
    service_info_sync(&state.desktop_state, &cu)
}

#[tauri::command]
pub fn computer_use_clear_stop(
    state: State<'_, crate::AppState>,
    cu: State<'_, ComputerUseState>,
) -> ServiceInfo {
    cu.clear_stop();
    service_info_sync(&state.desktop_state, &cu)
}

// =============================================================================
// Stdio JSON-RPC MCP Entry (--computer-use-mcp)
// =============================================================================

fn mcp_tools_spec() -> Value {
    json!([
        {
            "name": "computer_use_service_info",
            "description": "Read native Win32/UIA computer use engine status and currently authorized apps.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "computer_use_list_windows",
            "description": "List visible non-cloaked desktop windows with elevation and allowlist status.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "computer_use_get_window_state",
            "description": "Capture screenshot and UIA interactive elements (with passwords redacted) for a non-elevated window.",
            "inputSchema": {
                "type": "object",
                "required": ["window"],
                "properties": {
                    "window": {
                        "type": "object",
                        "required": ["hwnd", "pid", "creationTime"],
                        "properties": {
                            "hwnd": { "type": ["string", "integer"] },
                            "pid": { "type": "integer" },
                            "creationTime": { "type": ["string", "integer"] }
                        }
                    },
                    "includeScreenshot": { "type": "boolean" },
                    "includeUia": { "type": "boolean" }
                }
            }
        },
        {
            "name": "computer_use_click",
            "description": "Click an interactive element or coordinate inside an authorized, non-elevated target window.",
            "inputSchema": {
                "type": "object",
                "required": ["window"],
                "properties": {
                    "window": { "type": "object" },
                    "elementIndex": { "type": "integer" },
                    "x": { "type": "integer" },
                    "y": { "type": "integer" },
                    "button": { "type": "string", "enum": ["left", "right", "double"] }
                }
            }
        },
        {
            "name": "computer_use_press_key",
            "description": "Send a keyboard shortcut chord to an authorized, non-elevated target window.",
            "inputSchema": {
                "type": "object",
                "required": ["window", "key"],
                "properties": {
                    "window": { "type": "object" },
                    "key": { "type": "string" }
                }
            }
        },
        {
            "name": "computer_use_type_text",
            "description": "Type UTF-8/Unicode text into an authorized, non-elevated target window.",
            "inputSchema": {
                "type": "object",
                "required": ["window", "text"],
                "properties": {
                    "window": { "type": "object" },
                    "text": { "type": "string" }
                }
            }
        }
    ])
}

fn mcp_tool_result(id: &Value, is_error: bool, payload: Value) -> Value {
    let text = match payload {
        Value::String(s) => s,
        other => serde_json::to_string(&other).unwrap_or_default(),
    };
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "result": {
            "isError": is_error,
            "content": [{ "type": "text", "text": text }]
        }
    })
}

fn dispatch_mcp_tool(
    desktop: &DesktopStateManager,
    cu: &ComputerUseState,
    name: &str,
    args: &Value,
) -> Result<Value, String> {
    match name {
        "computer_use_service_info" => {
            serde_json::to_value(service_info_sync(desktop, cu)).map_err(|e| e.to_string())
        }
        "computer_use_list_windows" => {
            serde_json::to_value(list_windows_sync(desktop, false)).map_err(|e| e.to_string())
        }
        "computer_use_get_window_state" => {
            let window: WindowTarget = serde_json::from_value(args["window"].clone())
                .map_err(|_| "window 参数无效。".to_owned())?;
            let shot = args["includeScreenshot"].as_bool().unwrap_or(true);
            let uia = args["includeUia"].as_bool().unwrap_or(true);
            serde_json::to_value(get_window_state_sync(desktop, cu, window, shot, uia)?)
                .map_err(|e| e.to_string())
        }
        "computer_use_click" => {
            let window: WindowTarget = serde_json::from_value(args["window"].clone())
                .map_err(|_| "window 参数无效。".to_owned())?;
            let element_index = args["elementIndex"].as_u64().map(|v| v as usize);
            let x = args["x"].as_i64().map(|v| v as i32);
            let y = args["y"].as_i64().map(|v| v as i32);
            let button = args["button"].as_str().unwrap_or("left");
            serde_json::to_value(click_sync(desktop, cu, window, element_index, x, y, button)?)
                .map_err(|e| e.to_string())
        }
        "computer_use_press_key" => {
            let window: WindowTarget = serde_json::from_value(args["window"].clone())
                .map_err(|_| "window 参数无效。".to_owned())?;
            let key = args["key"]
                .as_str()
                .ok_or_else(|| "key 参数缺失。".to_owned())?;
            serde_json::to_value(press_key_sync(desktop, cu, window, key)?)
                .map_err(|e| e.to_string())
        }
        "computer_use_type_text" => {
            let window: WindowTarget = serde_json::from_value(args["window"].clone())
                .map_err(|_| "window 参数无效。".to_owned())?;
            let text = args["text"]
                .as_str()
                .ok_or_else(|| "text 参数缺失。".to_owned())?;
            serde_json::to_value(type_text_sync(desktop, cu, window, text)?)
                .map_err(|e| e.to_string())
        }
        _ => Err(format!("未知工具：{name}")),
    }
}

fn serve_mcp(
    mut reader: impl BufRead,
    mut writer: impl Write,
    desktop: &DesktopStateManager,
    cu: &ComputerUseState,
) -> io::Result<()> {
    let mut buffer = Vec::new();
    loop {
        buffer.clear();
        let size = reader
            .by_ref()
            .take(MAX_MCP_FRAME)
            .read_until(b'\n', &mut buffer)?;
        if size == 0 || !buffer.ends_with(b"\n") {
            return Ok(());
        }
        let Ok(message) = serde_json::from_slice::<Value>(&buffer) else {
            continue;
        };
        if message["method"] == "notifications/cancelled" {
            cu.emergency_stop();
            continue;
        }
        let id = &message["id"];
        if !id.is_string() && !id.is_number() {
            continue;
        }
        let response = match message["method"].as_str() {
            Some("initialize") => json!({
                "jsonrpc": "2.0",
                "id": id,
                "result": {
                    "protocolVersion": message["params"]["protocolVersion"],
                    "capabilities": { "tools": {} },
                    "serverInfo": {
                        "name": "codex_native_computer_use",
                        "version": env!("CARGO_PKG_VERSION")
                    }
                }
            }),
            Some("ping") => json!({ "jsonrpc": "2.0", "id": id, "result": {} }),
            Some("tools/list") => json!({
                "jsonrpc": "2.0",
                "id": id,
                "result": { "tools": mcp_tools_spec() }
            }),
            Some("tools/call") => {
                let name = message["params"]["name"].as_str().unwrap_or("");
                let args = &message["params"]["arguments"];
                match dispatch_mcp_tool(desktop, cu, name, args) {
                    Ok(value) => mcp_tool_result(id, false, value),
                    Err(err) => mcp_tool_result(id, true, Value::String(err)),
                }
            }
            _ => json!({
                "jsonrpc": "2.0",
                "id": id,
                "error": { "code": -32601, "message": "Method not found" }
            }),
        };
        serde_json::to_writer(&mut writer, &response)?;
        writer.write_all(b"\n")?;
        writer.flush()?;
    }
}

pub fn run_stdio() {
    // Reload allowlist directly from CODEX_HOME desktop state; MCP can never self-grant apps.
    let desktop = DesktopStateManager::new();
    let cu = ComputerUseState::default();
    let _ = serve_mcp(io::stdin().lock(), io::stdout().lock(), &desktop, &cu);
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn sample_window(elevated: bool) -> WindowInfo {
        WindowInfo {
            hwnd: 0x1024,
            pid: 4242,
            creation_time: 133_500_000_000_000_000,
            process_name: "notepad.exe".into(),
            process_path: "C:\\Windows\\System32\\notepad.exe".into(),
            app_id: "process:c:\\windows\\system32\\notepad.exe".into(),
            title: "Untitled - Notepad".into(),
            rect: WindowRect {
                x: 100,
                y: 100,
                width: 800,
                height: 600,
            },
            elevated,
            authorized: !elevated,
        }
    }

    #[test]
    fn elevated_target_blocked_on_access_denied_and_higher_integrity() {
        let medium = TokenPrivilege {
            elevated: false,
            integrity_rid: MANDATORY_MEDIUM_RID,
        };
        let high = TokenPrivilege {
            elevated: true,
            integrity_rid: MANDATORY_HIGH_RID,
        };
        let system = TokenPrivilege {
            elevated: true,
            integrity_rid: MANDATORY_SYSTEM_RID,
        };
        assert!(is_target_elevated_for_caller(medium, Err(5))); // ERROR_ACCESS_DENIED
        assert!(is_target_elevated_for_caller(medium, Ok(high)));
        assert!(is_target_elevated_for_caller(high, Ok(system)));
        assert!(is_target_elevated_for_caller(
            medium,
            Ok(TokenPrivilege {
                elevated: true,
                integrity_rid: MANDATORY_MEDIUM_RID
            })
        ));
        assert!(!is_target_elevated_for_caller(medium, Ok(medium)));
        assert!(!is_target_elevated_for_caller(
            medium,
            Ok(TokenPrivilege {
                elevated: false,
                integrity_rid: MANDATORY_LOW_RID
            })
        ));
    }

    #[test]
    fn write_guard_enforces_stop_identity_reuse_elevation_and_allowlist() {
        let normal = sample_window(false);
        let elevated = sample_window(true);
        let target = normal.target();
        let mut allowed = HashSet::new();
        allowed.insert(normal.app_id.clone());

        // 1. Emergency stop takes precedence
        let err = check_write_guards(true, Some(&normal), &target, &allowed).unwrap_err();
        assert!(err.contains(ERR_EMERGENCY_STOPPED));

        // 2. PID / creation_time / HWND reuse rejected
        let reused_pid = WindowTarget {
            pid: target.pid + 1,
            ..target
        };
        let err = check_write_guards(false, Some(&normal), &reused_pid, &allowed).unwrap_err();
        assert!(err.contains(ERR_TARGET_CHANGED));

        let reused_creation = WindowTarget {
            creation_time: target.creation_time + 99,
            ..target
        };
        let err = check_write_guards(false, Some(&normal), &reused_creation, &allowed).unwrap_err();
        assert!(err.contains(ERR_TARGET_CHANGED));

        let err = check_write_guards(false, None, &target, &allowed).unwrap_err();
        assert!(err.contains(ERR_TARGET_CHANGED));

        // 3. Elevated window blocked with exact Sky error code
        let err = check_write_guards(false, Some(&elevated), &target, &allowed).unwrap_err();
        assert!(err.contains(ERR_ELEVATED_BLOCKED));

        // 4. Unauthorized app rejected when not in allowlist
        let empty = HashSet::new();
        let err = check_write_guards(false, Some(&normal), &target, &empty).unwrap_err();
        assert!(err.contains(ERR_NOT_AUTHORIZED));

        // 5. Passes when all guards satisfied
        assert!(check_write_guards(false, Some(&normal), &target, &allowed).is_ok());
    }

    #[test]
    fn password_elements_are_always_redacted() {
        let mut elements = vec![
            UiaElement {
                index: 0,
                control_type: "Edit".into(),
                name: "Password".into(),
                automation_id: "pwd".into(),
                value: Some("super-secret-123".into()),
                is_password: true,
                is_enabled: true,
                is_offscreen: false,
                rect: WindowRect {
                    x: 10,
                    y: 20,
                    width: 200,
                    height: 30,
                },
            },
            UiaElement {
                index: 1,
                control_type: "Edit".into(),
                name: "Username".into(),
                automation_id: "user".into(),
                value: Some("alice".into()),
                is_password: false,
                is_enabled: true,
                is_offscreen: false,
                rect: WindowRect {
                    x: 10,
                    y: 60,
                    width: 200,
                    height: 30,
                },
            },
        ];
        redact_password_elements(&mut elements);
        assert_eq!(elements[0].value.as_deref(), Some(PASSWORD_REDACTED));
        assert_eq!(elements[1].value.as_deref(), Some("alice"));
    }

    #[test]
    fn key_chord_parser_handles_sky_and_standard_chords() {
        assert_eq!(parse_key_chord("Control_L+a").unwrap(), vec![0x11, 0x41]);
        assert_eq!(
            parse_key_chord("Ctrl+Shift+Escape").unwrap(),
            vec![0x11, 0x10, 0x1B]
        );
        assert_eq!(parse_key_chord("Return").unwrap(), vec![0x0D]);
        assert_eq!(parse_key_chord("F5").unwrap(), vec![0x74]);
        assert!(parse_key_chord("").is_err());
        assert!(parse_key_chord("Ctrl+").is_err());
        assert!(parse_key_chord("NonExistentKey").is_err());
    }

    #[test]
    fn allowlist_persists_grant_and_revoke_in_isolated_codex_home() {
        const MARKER: &str = "CODEX_COMPUTER_USE_TEST_ROOT";
        if let Some(root) = std::env::var_os(MARKER) {
            let root = PathBuf::from(root);
            assert_eq!(crate::state::codex_home_dir(), root.join("home"));
            let state = DesktopStateManager::new();
            assert!(read_authorized_apps(&state).is_empty());

            let granted = grant_authorized_app(
                &state,
                "C:/Windows/System32/Notepad.exe",
                "notepad.exe",
                "Notepad",
            )
            .unwrap();
            assert_eq!(granted.len(), 1);
            assert_eq!(
                granted[0].app_id,
                "process:c:\\windows\\system32\\notepad.exe"
            );

            // Cold readback with a fresh manager
            let reloaded = DesktopStateManager::new();
            let apps = read_authorized_apps(&reloaded);
            assert_eq!(apps.len(), 1);
            assert_eq!(apps[0].process_name, "notepad.exe");

            let after_revoke =
                revoke_authorized_app(&reloaded, "process:C:\\Windows\\System32\\notepad.exe")
                    .unwrap();
            assert!(after_revoke.is_empty());
            assert!(read_authorized_apps(&DesktopStateManager::new()).is_empty());
            return;
        }

        let root = std::env::temp_dir().join(format!("codex-cu-test-{}", uuid::Uuid::new_v4()));
        let home = root.join("home");
        std::fs::create_dir_all(&home).unwrap();
        let mut cmd = std::process::Command::new(std::env::current_exe().unwrap());
        cmd.args([
            "--exact",
            "computer_use::tests::allowlist_persists_grant_and_revoke_in_isolated_codex_home",
            "--nocapture",
        ])
        .env("CODEX_HOME", &home)
        .env(MARKER, &root);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x0800_0000);
        }
        let out = cmd.output().unwrap();
        let _ = std::fs::remove_dir_all(&root);
        assert!(
            out.status.success(),
            "stdout={}\nstderr={}",
            String::from_utf8_lossy(&out.stdout),
            String::from_utf8_lossy(&out.stderr)
        );
    }

    #[test]
    fn mcp_stdio_initialize_list_and_blocks_invalid_target_or_stop() {
        let desktop = DesktopStateManager::new();
        let cu = ComputerUseState::default();
        cu.emergency_stop();
        let init = json!({"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26"}});
        let list = json!({"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}});
        let call_info = json!({"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"computer_use_service_info","arguments":{}}});
        let call_click = json!({"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"computer_use_click","arguments":{"window":{"hwnd":1,"pid":1,"creationTime":1},"x":10,"y":10}}});
        let input = format!("{init}\n{list}\n{call_info}\n{call_click}\n");
        let mut output = Vec::new();
        serve_mcp(input.as_bytes(), &mut output, &desktop, &cu).unwrap();
        let replies: Vec<Value> = String::from_utf8(output)
            .unwrap()
            .lines()
            .map(|line| serde_json::from_str(line).unwrap())
            .collect();
        assert_eq!(replies.len(), 4);
        assert_eq!(replies[0]["result"]["serverInfo"]["name"], "codex_native_computer_use");
        let tools = replies[1]["result"]["tools"].as_array().unwrap();
        assert!(tools.iter().any(|t| t["name"] == "computer_use_click"));
        assert!(!tools.iter().any(|t| t["name"] == "computer_use_grant_app"), "MCP must never expose self-authorization");
        assert_eq!(replies[2]["result"]["isError"], false);
        assert_eq!(replies[3]["result"]["isError"], true);
        assert!(replies[3]["result"]["content"][0]["text"]
            .as_str()
            .unwrap()
            .contains(ERR_EMERGENCY_STOPPED));
    }

    #[test]
    fn window_ids_serialize_as_decimal_strings_without_js_precision_loss() {
        let precise_filetime: u64 = 134_087_123_456_789_123;
        let large_hwnd: u64 = u64::MAX - 17;
        let info = WindowInfo {
            hwnd: large_hwnd,
            creation_time: precise_filetime,
            ..sample_window(false)
        };
        let encoded = serde_json::to_value(&info).unwrap();
        assert_eq!(encoded["hwnd"], json!(large_hwnd.to_string()));
        assert_eq!(encoded["creationTime"], json!("134087123456789123"));

        let decoded_info: WindowInfo = serde_json::from_value(encoded).unwrap();
        assert_eq!(decoded_info.hwnd, large_hwnd);
        assert_eq!(decoded_info.creation_time, precise_filetime);

        let target_from_str: WindowTarget = serde_json::from_value(json!({
            "hwnd": large_hwnd.to_string(),
            "pid": 4242,
            "creationTime": "134087123456789123"
        }))
        .unwrap();
        assert_eq!(target_from_str.hwnd, large_hwnd);
        assert_eq!(target_from_str.creation_time, precise_filetime);

        let target_from_int: WindowTarget = serde_json::from_value(json!({
            "hwnd": 4096u64,
            "pid": 4242,
            "creationTime": 9007199254740991u64
        }))
        .unwrap();
        assert_eq!(target_from_int.hwnd, 4096);
        assert_eq!(target_from_int.creation_time, 9007199254740991);

        assert!(serde_json::from_value::<WindowTarget>(json!({
            "hwnd": "not-a-number",
            "pid": 1,
            "creationTime": "1"
        }))
        .is_err());
    }
}
