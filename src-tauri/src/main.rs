// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if std::env::args().nth(1).as_deref() == Some(codex_tauri_lib::appshots_worker::ARGUMENT) {
        std::process::exit(codex_tauri_lib::appshots_worker::run_stdio());
    }
    if std::env::args().nth(1).as_deref() == Some(codex_tauri_lib::schedule_mcp::ARGUMENT) {
        codex_tauri_lib::schedule_mcp::run_stdio();
        return;
    }
    if std::env::args().nth(1).as_deref() == Some(codex_tauri_lib::computer_use::ARGUMENT) {
        codex_tauri_lib::computer_use::run_stdio();
        return;
    }
    std::panic::set_hook(Box::new(|info| {
        let msg = format!("Codex Light Crash: {}\n", info);
        let log_path = dirs::home_dir()
            .map(|h| h.join(".codex").join("crash.log"))
            .unwrap_or_else(|| std::path::PathBuf::from("codex-crash.log"));
        let _ = std::fs::write(&log_path, &msg);
        let _ = rfd::MessageDialog::new()
            .set_title("Codex Light Crash")
            .set_description(&msg)
            .set_level(rfd::MessageLevel::Error)
            .show();
    }));

    codex_tauri_lib::run()
}
