use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tokio::sync::Mutex;

pub const QUICK_CHAT_WINDOW_LABEL: &str = "quick-chat";

pub struct QuickChatState {
    lock: Mutex<()>,
    shutting_down: Arc<AtomicBool>,
}

impl Default for QuickChatState {
    fn default() -> Self {
        Self {
            lock: Mutex::new(()),
            shutting_down: Arc::new(AtomicBool::new(false)),
        }
    }
}

trait WindowActions {
    fn visible(&self) -> Result<bool, String>;
    fn show(&self) -> Result<(), String>;
    fn unminimize(&self) -> Result<(), String>;
    fn focus(&self) -> Result<(), String>;
    fn hide(&self) -> Result<(), String>;
}

impl WindowActions for WebviewWindow {
    fn visible(&self) -> Result<bool, String> {
        self.is_visible().map_err(|e| e.to_string())
    }
    fn show(&self) -> Result<(), String> {
        WebviewWindow::show(self).map_err(|e| e.to_string())
    }
    fn unminimize(&self) -> Result<(), String> {
        WebviewWindow::unminimize(self).map_err(|e| e.to_string())
    }
    fn focus(&self) -> Result<(), String> {
        self.set_focus().map_err(|e| e.to_string())
    }
    fn hide(&self) -> Result<(), String> {
        WebviewWindow::hide(self).map_err(|e| e.to_string())
    }
}

fn reveal(window: &impl WindowActions) -> Result<(), String> {
    window.show()?;
    window.unminimize()?;
    window.focus()
}

fn toggle_existing(window: &impl WindowActions) -> Result<(), String> {
    if window.visible()? {
        window.hide()
    } else {
        reveal(window)
    }
}

fn continue_thread_id(thread_id: Option<String>) -> Result<Option<String>, String> {
    match thread_id {
        Some(id) if id.trim().is_empty() => Err("Quick Chat 会话 ID 不能为空".into()),
        value => Ok(value),
    }
}

fn handle_close_request(
    shutting_down: &AtomicBool,
    prevent_close: impl FnOnce(),
    window: &impl WindowActions,
) -> Result<bool, String> {
    if shutting_down.load(Ordering::Relaxed) {
        return Ok(false);
    }
    prevent_close();
    window.hide()?;
    Ok(true)
}

pub fn destroy_quick_chat_window(app: &tauri::AppHandle) {
    if let Some(state) = app.try_state::<QuickChatState>() {
        state.shutting_down.store(true, Ordering::Relaxed);
    }
    if let Some(window) = app.get_webview_window(QUICK_CHAT_WINDOW_LABEL) {
        let _ = window.destroy();
    }
}

// WebviewWindowBuilder::new documents a Windows deadlock in synchronous commands.
#[tauri::command]
pub async fn quick_chat_toggle(app: tauri::AppHandle) -> Result<(), String> {
    let state = app.state::<QuickChatState>();
    let _guard = state.lock.lock().await;
    state.shutting_down.store(false, Ordering::Relaxed);
    if let Some(window) = app.get_webview_window(QUICK_CHAT_WINDOW_LABEL) {
        return toggle_existing(&window);
    }
    app.state::<crate::AppState>().terminal.reopen_owner(QUICK_CHAT_WINDOW_LABEL);
    let mut builder = WebviewWindowBuilder::new(
        &app,
        QUICK_CHAT_WINDOW_LABEL,
        WebviewUrl::App("index.html?utility=quick-chat".into()),
    )
    .title("快捷聊天")
    .inner_size(470.0, 640.0)
    .min_inner_size(400.0, 400.0)
    .resizable(true)
    .decorations(false)
    .skip_taskbar(true)
    .minimizable(false)
    .maximizable(false)
    .fullscreen(false)
    .always_on_top(false)
    .visible(false);
    // Windows WebView2 requires sibling windows sharing WEBVIEW2_USER_DATA_FOLDER
    // to pass identical additional_browser_args (otherwise creation fails with 0x8007139F).
    if let Some(args) = crate::pets::main_window_additional_browser_args(&app.config().app.windows) {
        builder = builder.additional_browser_args(args);
    }
    let window = builder
        .build()
        .map_err(|e| format!("无法创建 Quick Chat 窗口：{e}"))?;
    let retained = window.clone();
    let shutting_down = state.shutting_down.clone();
    window.on_window_event(move |event| {
        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
            if let Err(error) =
                handle_close_request(&shutting_down, || api.prevent_close(), &retained)
            {
                eprintln!("[quick-chat] 无法隐藏窗口：{error}");
            }
        }
    });
    reveal(&window)
}

#[tauri::command]
pub async fn quick_chat_hide(app: tauri::AppHandle) -> Result<(), String> {
    let state = app.state::<QuickChatState>();
    let _guard = state.lock.lock().await;
    match app.get_webview_window(QUICK_CHAT_WINDOW_LABEL) {
        Some(window) => window.hide().map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

#[tauri::command]
pub async fn quick_chat_continue(
    app: tauri::AppHandle,
    thread_id: Option<String>,
) -> Result<(), String> {
    let thread_id = continue_thread_id(thread_id)?;
    let state = app.state::<QuickChatState>();
    let _guard = state.lock.lock().await;
    let main = app.get_webview_window("main").ok_or("主窗口不可用")?;
    if let Some(thread_id) = thread_id {
        app.emit_to(
            "main",
            "quick-chat:continue",
            serde_json::json!({ "threadId": thread_id }),
        )
        .map_err(|e| format!("无法向主窗口传递会话：{e}"))?;
    }
    reveal(&main)?;
    match app.get_webview_window(QUICK_CHAT_WINDOW_LABEL) {
        Some(window) => window.hide().map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    struct Window {
        visible: bool,
        fail: Option<&'static str>,
        calls: RefCell<Vec<&'static str>>,
    }

    impl Window {
        fn call(&self, action: &'static str) -> Result<(), String> {
            self.calls.borrow_mut().push(action);
            if self.fail == Some(action) {
                Err(action.into())
            } else {
                Ok(())
            }
        }
    }

    impl WindowActions for Window {
        fn visible(&self) -> Result<bool, String> {
            self.call("visible")?;
            Ok(self.visible)
        }
        fn show(&self) -> Result<(), String> {
            self.call("show")
        }
        fn unminimize(&self) -> Result<(), String> {
            self.call("unminimize")
        }
        fn focus(&self) -> Result<(), String> {
            self.call("focus")
        }
        fn hide(&self) -> Result<(), String> {
            self.call("hide")
        }
    }

    #[test]
    fn quick_chat_retains_visible_window_and_restores_hidden_window() {
        let window = Window {
            visible: true,
            fail: None,
            calls: RefCell::default(),
        };
        toggle_existing(&window).unwrap();
        assert_eq!(*window.calls.borrow(), ["visible", "hide"]);
        let window = Window {
            visible: false,
            ..window
        };
        window.calls.borrow_mut().clear();
        toggle_existing(&window).unwrap();
        assert_eq!(
            *window.calls.borrow(),
            ["visible", "show", "unminimize", "focus"]
        );
    }

    #[test]
    fn quick_chat_window_failures_stop_following_actions() {
        for (fail, expected) in [
            ("visible", vec!["visible"]),
            ("show", vec!["visible", "show"]),
            ("unminimize", vec!["visible", "show", "unminimize"]),
            ("focus", vec!["visible", "show", "unminimize", "focus"]),
        ] {
            let window = Window {
                visible: false,
                fail: Some(fail),
                calls: RefCell::default(),
            };
            assert_eq!(toggle_existing(&window), Err(fail.into()));
            assert_eq!(*window.calls.borrow(), expected);
        }
    }

    #[test]
    fn quick_chat_continue_rejects_empty_ids_and_preserves_real_id() {
        assert_eq!(continue_thread_id(None).unwrap(), None);
        assert!(continue_thread_id(Some(" \t\n".into())).is_err());
        assert_eq!(
            continue_thread_id(Some("thread-123".into())).unwrap(),
            Some("thread-123".into())
        );
    }

    #[test]
    fn quick_chat_close_hides_normally_and_allows_destroy_when_shutting_down() {
        let state = QuickChatState::default();
        let window = Window {
            visible: true,
            fail: None,
            calls: RefCell::default(),
        };
        let mut prevented = false;
        assert_eq!(
            handle_close_request(&state.shutting_down, || { prevented = true; }, &window),
            Ok(true)
        );
        assert!(prevented);
        assert_eq!(*window.calls.borrow(), ["hide"]);

        state.shutting_down.store(true, Ordering::Relaxed);
        window.calls.borrow_mut().clear();
        let mut prevented_during_shutdown = false;
        assert_eq!(
            handle_close_request(
                &state.shutting_down,
                || { prevented_during_shutdown = true; },
                &window,
            ),
            Ok(false)
        );
        assert!(!prevented_during_shutdown);
        assert!(window.calls.borrow().is_empty());
    }
}
