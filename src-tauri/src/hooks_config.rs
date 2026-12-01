use crate::state::codex_home_dir;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::ffi::OsStr;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use tauri::State;

/// Exact 14 Official Codex lifecycle hook event names (PascalCase).
pub const VALID_HOOK_EVENTS: &[&str] = &[
    "PreToolUse",
    "PostToolUse",
    "UserPromptSubmit",
    "SessionStart",
    "SessionEnd",
    "Stop",
    "PreModelRequest",
    "PostModelRequest",
    "PermissionRequest",
    "PreCompact",
    "PostCompact",
    "SubagentStart",
    "SubagentStop",
    "Interrupt",
];

const EMPTY_HOOKS_TEMPLATE: &str = "{\n  \"hooks\": {}\n}\n";

static HOOKS_CONFIG_WRITE_LOCK: Mutex<()> = Mutex::new(());

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HooksConfigDiagnostics {
    pub user_hooks_path: String,
    pub user_hooks_exists: bool,
    pub project_hooks_path: Option<String>,
    pub project_hooks_exists: bool,
    pub project_trusted: Option<bool>,
    pub hooks_feature_disabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddCommandHookInput {
    pub scope: String,
    #[serde(default)]
    pub cwd: Option<String>,
    pub event_name: String,
    #[serde(default)]
    pub matcher: Option<String>,
    pub command: String,
    #[serde(default)]
    pub status_message: Option<String>,
    #[serde(default)]
    pub timeout_sec: Option<i64>,
    #[serde(default)]
    pub async_run: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HooksConfigWriteResult {
    pub path: String,
}

fn strip_verbatim_prefix(raw: &str) -> String {
    if let Some(rest) = raw.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{rest}")
    } else if let Some(rest) = raw.strip_prefix(r"\\?\") {
        rest.to_string()
    } else {
        raw.to_string()
    }
}

fn display_path(path: &Path) -> String {
    strip_verbatim_prefix(&path.to_string_lossy())
}

fn canonical_dir_or_clean(dir: &Path) -> PathBuf {
    match fs::canonicalize(dir) {
        Ok(resolved) => PathBuf::from(strip_verbatim_prefix(&resolved.to_string_lossy())),
        Err(_) => PathBuf::from(strip_verbatim_prefix(&dir.to_string_lossy())),
    }
}

fn normalize_path_for_compare(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let (is_unc, rest) = if let Some(r) = trimmed
        .strip_prefix(r"\\?\UNC\")
        .or_else(|| trimmed.strip_prefix("//?/UNC/"))
    {
        (true, r)
    } else if let Some(r) = trimmed
        .strip_prefix(r"\\?\")
        .or_else(|| trimmed.strip_prefix("//?/"))
    {
        (false, r)
    } else if let Some(r) = trimmed
        .strip_prefix(r"\\")
        .or_else(|| trimmed.strip_prefix("//"))
    {
        (true, r)
    } else {
        (false, trimmed)
    };

    let has_leading_slash = !is_unc && (rest.starts_with('/') || rest.starts_with('\\'));
    let parts: Vec<&str> = rest
        .split(['\\', '/'])
        .filter(|segment| !segment.is_empty())
        .collect();

    let mut normalized = if is_unc {
        format!("//{}", parts.join("/"))
    } else if has_leading_slash {
        format!("/{}", parts.join("/"))
    } else if parts.len() == 1
        && parts[0].len() == 2
        && parts[0].as_bytes()[0].is_ascii_alphabetic()
        && parts[0].as_bytes()[1] == b':'
        && (rest.ends_with('/') || rest.ends_with('\\'))
    {
        format!("{}/", parts[0])
    } else {
        parts.join("/")
    };

    #[cfg(windows)]
    {
        normalized = normalized.to_lowercase();
    }

    normalized
}

fn validate_existing_directory(raw: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("项目目录路径不能为空。".to_string());
    }
    if trimmed.chars().any(char::is_control) {
        return Err("项目目录路径包含无效控制字符。".to_string());
    }
    let candidate = Path::new(trimmed);
    if !candidate.is_absolute() {
        return Err("项目目录路径必须是绝对路径。".to_string());
    }
    if candidate
        .components()
        .any(|component| matches!(component, Component::ParentDir))
    {
        return Err("项目目录路径不允许包含相对父目录跳转（..）。".to_string());
    }
    if !candidate.is_dir() {
        return Err(format!("项目目录不存在或不是有效目录：{trimmed}"));
    }
    let canonical = fs::canonicalize(candidate)
        .map_err(|error| format!("无法解析项目目录路径：{error}"))?;
    let clean = PathBuf::from(strip_verbatim_prefix(&canonical.to_string_lossy()));
    if !clean.is_dir() {
        return Err(format!("项目目录无效：{}", clean.display()));
    }
    Ok(clean)
}

fn ensure_not_symlink_or_wrong_kind(path: &Path, expect_dir: bool) -> Result<(), String> {
    match fs::symlink_metadata(path) {
        Ok(metadata) => {
            if metadata.file_type().is_symlink() {
                return Err(format!("钩子配置路径不能经过符号链接：{}", display_path(path)));
            }
            if expect_dir && !metadata.is_dir() {
                return Err(format!("预期为目录但实际不是目录：{}", display_path(path)));
            }
            if !expect_dir && !metadata.is_file() {
                return Err(format!("钩子配置目标不是普通文件：{}", display_path(path)));
            }
            Ok(())
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(format!("无法检查钩子配置路径：{}（{error}）", display_path(path))),
    }
}

fn resolve_target_hooks_path(
    codex_home: &Path,
    scope: &str,
    cwd: Option<&str>,
) -> Result<PathBuf, String> {
    match scope {
        "user" => {
            if codex_home.as_os_str().is_empty() {
                return Err("无法解析 CODEX_HOME 目录。".to_string());
            }
            if codex_home
                .components()
                .any(|component| matches!(component, Component::ParentDir))
            {
                return Err("CODEX_HOME 路径不允许包含相对父目录跳转（..）。".to_string());
            }
            let home = canonical_dir_or_clean(codex_home);
            let target = home.join("hooks.json");
            ensure_not_symlink_or_wrong_kind(&target, false)?;
            Ok(target)
        }
        "project" => {
            let raw_cwd = cwd
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .ok_or_else(|| "项目级钩子配置需要提供有效的项目目录路径。".to_string())?;
            let project_root = validate_existing_directory(raw_cwd)?;
            let dot_codex = project_root.join(".codex");
            ensure_not_symlink_or_wrong_kind(&dot_codex, true)?;
            let target = dot_codex.join("hooks.json");
            if target.parent() != Some(dot_codex.as_path())
                || target.file_name() != Some(OsStr::new("hooks.json"))
            {
                return Err("项目钩子配置文件路径校验失败。".to_string());
            }
            ensure_not_symlink_or_wrong_kind(&target, false)?;
            Ok(target)
        }
        _ => Err(format!(
            "无效的钩子配置作用域「{scope}」，仅支持 user 或 project。"
        )),
    }
}

fn read_config_toml_diagnostics(
    codex_home: &Path,
    project_candidates: &[String],
) -> (bool, Option<bool>) {
    let config_path = codex_home.join("config.toml");
    let raw = match fs::read_to_string(&config_path) {
        Ok(content) => content,
        Err(_) => {
            let trusted = if project_candidates.is_empty() {
                None
            } else {
                Some(false)
            };
            return (false, trusted);
        }
    };

    let content = raw.strip_prefix('\u{feff}').unwrap_or(&raw);
    let parsed = match toml::from_str::<toml::Value>(content) {
        Ok(value) => value,
        Err(_) => {
            let trusted = if project_candidates.is_empty() {
                None
            } else {
                Some(false)
            };
            return (false, trusted);
        }
    };

    let hooks_feature_disabled = parsed
        .get("features")
        .and_then(toml::Value::as_table)
        .and_then(|features| features.get("hooks"))
        .and_then(toml::Value::as_bool)
        == Some(false);

    let project_trusted = if project_candidates.is_empty() {
        None
    } else {
        let trusted = parsed
            .get("projects")
            .and_then(toml::Value::as_table)
            .is_some_and(|projects| {
                projects.iter().any(|(key, entry)| {
                    let normalized_key = normalize_path_for_compare(key);
                    !normalized_key.is_empty()
                        && project_candidates.iter().any(|candidate| candidate == &normalized_key)
                        && entry
                            .as_table()
                            .and_then(|table| table.get("trust_level"))
                            .and_then(toml::Value::as_str)
                            == Some("trusted")
                })
            });
        Some(trusted)
    };

    (hooks_feature_disabled, project_trusted)
}

pub fn workspace_diagnostics_in(
    codex_home: &Path,
    active_workspace_root: Option<&str>,
) -> HooksConfigDiagnostics {
    let resolved_home = canonical_dir_or_clean(codex_home);
    let user_hooks = resolved_home.join("hooks.json");
    let user_hooks_exists = user_hooks.is_file();

    let mut project_candidates: Vec<String> = Vec::new();
    let (project_hooks_path, project_hooks_exists) = match active_workspace_root
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        Some(raw_root) => match validate_existing_directory(raw_root) {
            Ok(project_root) => {
                let canonical_norm = normalize_path_for_compare(&display_path(&project_root));
                if !canonical_norm.is_empty() {
                    project_candidates.push(canonical_norm);
                }
                let raw_norm = normalize_path_for_compare(raw_root);
                if !raw_norm.is_empty() && !project_candidates.contains(&raw_norm) {
                    project_candidates.push(raw_norm);
                }
                let project_hooks = project_root.join(".codex").join("hooks.json");
                let exists = project_hooks.is_file();
                (Some(display_path(&project_hooks)), exists)
            }
            Err(_) => (None, false),
        },
        None => (None, false),
    };

    let (hooks_feature_disabled, project_trusted) =
        read_config_toml_diagnostics(&resolved_home, &project_candidates);

    HooksConfigDiagnostics {
        user_hooks_path: display_path(&user_hooks),
        user_hooks_exists,
        project_hooks_path,
        project_hooks_exists,
        project_trusted,
        hooks_feature_disabled,
    }
}

fn write_atomic_replace(target: &Path, content: &str) -> Result<(), String> {
    let parent = target
        .parent()
        .ok_or_else(|| "钩子配置文件缺少父目录。".to_string())?;
    fs::create_dir_all(parent).map_err(|error| format!("无法创建配置目录：{error}"))?;

    let temp_path = parent.join(format!(".hooks.json.{}.tmp", uuid::Uuid::new_v4()));
    let write_result = (|| -> Result<(), String> {
        let mut file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temp_path)
            .map_err(|error| format!("无法创建临时文件：{error}"))?;
        file.write_all(content.as_bytes())
            .and_then(|_| file.sync_all())
            .map_err(|error| format!("无法写入钩子配置临时文件：{error}"))?;
        drop(file);
        fs::rename(&temp_path, target)
            .map_err(|error| format!("无法原子更新钩子配置文件：{error}"))?;
        Ok(())
    })();

    if write_result.is_err() {
        let _ = fs::remove_file(&temp_path);
    }
    write_result
}

fn create_template_if_missing_atomic(target: &Path) -> Result<(), String> {
    if target.exists() {
        return Ok(());
    }
    let parent = target
        .parent()
        .ok_or_else(|| "钩子配置文件缺少父目录。".to_string())?;
    fs::create_dir_all(parent).map_err(|error| format!("无法创建配置目录：{error}"))?;

    let temp_path = parent.join(format!(".hooks.json.{}.tmp", uuid::Uuid::new_v4()));
    let result = (|| -> Result<(), String> {
        let mut file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temp_path)
            .map_err(|error| format!("无法创建钩子配置临时文件：{error}"))?;
        file.write_all(EMPTY_HOOKS_TEMPLATE.as_bytes())
            .and_then(|_| file.sync_all())
            .map_err(|error| format!("无法写入钩子配置模板：{error}"))?;
        drop(file);

        // Prefer hard_link so we can never overwrite a file created concurrently.
        match fs::hard_link(&temp_path, target) {
            Ok(()) => {
                let _ = fs::remove_file(&temp_path);
                Ok(())
            }
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
                let _ = fs::remove_file(&temp_path);
                Ok(())
            }
            Err(_) => {
                // Filesystems without hard-link support fall back to guarded rename.
                if target.exists() {
                    let _ = fs::remove_file(&temp_path);
                    Ok(())
                } else {
                    fs::rename(&temp_path, target)
                        .map_err(|error| format!("无法初始化钩子配置文件：{error}"))
                }
            }
        }
    })();

    if result.is_err() {
        let _ = fs::remove_file(&temp_path);
    }
    result
}

pub fn prepare_config_file_in(
    codex_home: &Path,
    scope: &str,
    cwd: Option<&str>,
    create_if_missing: bool,
) -> Result<String, String> {
    let _guard = HOOKS_CONFIG_WRITE_LOCK
        .lock()
        .map_err(|_| "钩子配置文件写入锁不可用。".to_string())?;
    let target = resolve_target_hooks_path(codex_home, scope, cwd)?;

    match fs::symlink_metadata(&target) {
        Ok(metadata) => {
            if metadata.file_type().is_symlink() || !metadata.is_file() {
                return Err(format!(
                    "钩子配置目标不是普通文件：{}",
                    display_path(&target)
                ));
            }
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            if create_if_missing {
                create_template_if_missing_atomic(&target)?;
            } else {
                return Err(format!("钩子配置文件不存在：{}", display_path(&target)));
            }
        }
        Err(error) => {
            return Err(format!(
                "无法访问钩子配置文件：{}（{error}）",
                display_path(&target)
            ));
        }
    }

    let resolved = fs::canonicalize(&target)
        .map(|p| display_path(&p))
        .unwrap_or_else(|_| display_path(&target));
    Ok(resolved)
}

pub fn add_command_hook_in(
    codex_home: &Path,
    input: &AddCommandHookInput,
) -> Result<HooksConfigWriteResult, String> {
    if !VALID_HOOK_EVENTS.contains(&input.event_name.as_str()) {
        return Err(format!(
            "不支持的钩子生命周期事件：{}。",
            input.event_name
        ));
    }

    let command = input.command.trim();
    if command.is_empty() {
        return Err("钩子命令不能为空。".to_string());
    }
    if command.contains('\0') {
        return Err("钩子命令包含无效控制字符。".to_string());
    }

    let validated_timeout: Option<u64> = match input.timeout_sec {
        Some(value) if value <= 0 => {
            return Err("超时时间必须为大于 0 的正整数（秒）。".to_string());
        }
        Some(value) => Some(value as u64),
        None => None,
    };

    let _guard = HOOKS_CONFIG_WRITE_LOCK
        .lock()
        .map_err(|_| "钩子配置文件写入锁不可用。".to_string())?;

    let target = resolve_target_hooks_path(codex_home, &input.scope, input.cwd.as_deref())?;

    let mut root_obj: Map<String, Value> = match fs::read_to_string(&target) {
        Ok(raw) => {
            let content = raw.strip_prefix('\u{feff}').unwrap_or(&raw);
            if content.trim().is_empty() {
                let mut map = Map::new();
                map.insert("hooks".to_string(), Value::Object(Map::new()));
                map
            } else {
                let parsed: Value = serde_json::from_str(content).map_err(|error| {
                    format!(
                        "现有 hooks.json JSON 语法无效，已拒绝覆盖写入：{error}"
                    )
                })?;
                let mut map = match parsed {
                    Value::Object(map) => map,
                    _ => {
                        return Err(
                            "现有 hooks.json 顶层必须是 JSON 对象，已拒绝覆盖写入。".to_string()
                        );
                    }
                };
                match map.get("hooks") {
                    None => {
                        map.insert("hooks".to_string(), Value::Object(Map::new()));
                    }
                    Some(Value::Object(_)) => {}
                    Some(_) => {
                        return Err(
                            "现有 hooks.json 的 hooks 字段必须是 JSON 对象，已拒绝覆盖写入。"
                                .to_string(),
                        );
                    }
                }
                map
            }
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            let mut map = Map::new();
            map.insert("hooks".to_string(), Value::Object(Map::new()));
            map
        }
        Err(error) => {
            return Err(format!("无法读取现有 hooks.json：{error}"));
        }
    };

    let hooks_obj = root_obj
        .get_mut("hooks")
        .and_then(Value::as_object_mut)
        .ok_or_else(|| "现有 hooks.json 的 hooks 字段必须是 JSON 对象，已拒绝覆盖写入。".to_string())?;

    let event_entry = hooks_obj
        .entry(input.event_name.clone())
        .or_insert_with(|| Value::Array(Vec::new()));
    let event_array = event_entry.as_array_mut().ok_or_else(|| {
        format!(
            "现有 hooks.json 中的事件字段「{}」必须是数组，已拒绝覆盖写入。",
            input.event_name
        )
    })?;

    let mut handler = Map::new();
    handler.insert("type".to_string(), Value::String("command".to_string()));
    handler.insert("command".to_string(), Value::String(command.to_string()));
    if let Some(status_message) = input
        .status_message
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        handler.insert(
            "statusMessage".to_string(),
            Value::String(status_message.to_string()),
        );
    }
    if let Some(timeout) = validated_timeout {
        handler.insert("timeout".to_string(), Value::Number(timeout.into()));
    }
    if input.async_run == Some(true) {
        handler.insert("async".to_string(), Value::Bool(true));
    }

    let mut group = Map::new();
    if let Some(matcher) = input
        .matcher
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        group.insert("matcher".to_string(), Value::String(matcher.to_string()));
    }
    group.insert("hooks".to_string(), Value::Array(vec![Value::Object(handler)]));

    event_array.push(Value::Object(group));

    let mut serialized = serde_json::to_string_pretty(&Value::Object(root_obj))
        .map_err(|error| format!("序列化 hooks.json 失败：{error}"))?;
    serialized.push('\n');

    write_atomic_replace(&target, &serialized)?;

    let resolved = fs::canonicalize(&target)
        .map(|p| display_path(&p))
        .unwrap_or_else(|_| display_path(&target));
    Ok(HooksConfigWriteResult { path: resolved })
}

#[tauri::command]
pub fn hooks_workspace_diagnostics(
    active_workspace_root: Option<String>,
) -> Result<HooksConfigDiagnostics, String> {
    let codex_home = codex_home_dir();
    Ok(workspace_diagnostics_in(
        &codex_home,
        active_workspace_root.as_deref(),
    ))
}

#[tauri::command]
pub async fn hooks_open_config_file(
    state: State<'_, crate::AppState>,
    scope: String,
    cwd: Option<String>,
    create_if_missing: Option<bool>,
) -> Result<String, String> {
    let codex_home = codex_home_dir();
    let target_path =
        prepare_config_file_in(&codex_home, &scope, cwd.as_deref(), create_if_missing.unwrap_or(false))?;
    let desktop_state = state.desktop_state.clone();
    let path_for_open = target_path.clone();
    tauri::async_runtime::spawn_blocking(move || {
        crate::desktop_open::open_external(&desktop_state, &path_for_open)
    })
    .await
    .map_err(|error| format!("打开钩子配置文件失败：{error}"))??;
    Ok(target_path)
}

#[tauri::command]
pub fn hooks_add_command_hook(
    input: AddCommandHookInput,
) -> Result<HooksConfigWriteResult, String> {
    let codex_home = codex_home_dir();
    add_command_hook_in(&codex_home, &input)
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
            let path = std::env::temp_dir()
                .join(format!("codex-hooks-config-{label}-{}", uuid::Uuid::new_v4()));
            fs::create_dir_all(&path).expect("create isolated temp dir");
            Self { path }
        }

        fn path(&self) -> &Path {
            &self.path
        }
    }

    impl Drop for TempDirGuard {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.path);
        }
    }

    #[test]
    fn diagnostics_handles_missing_files_and_camel_case_serialization() {
        let home = TempDirGuard::new("diag-empty");
        let diag = workspace_diagnostics_in(home.path(), None);

        assert!(!diag.user_hooks_exists);
        assert!(diag.user_hooks_path.ends_with("hooks.json"));
        assert_eq!(diag.project_hooks_path, None);
        assert!(!diag.project_hooks_exists);
        assert_eq!(diag.project_trusted, None);
        assert!(!diag.hooks_feature_disabled);

        let serialized = serde_json::to_value(&diag).expect("serialize diagnostics");
        let obj = serialized.as_object().expect("diagnostics object");
        assert!(obj.contains_key("userHooksPath"));
        assert!(obj.contains_key("userHooksExists"));
        assert!(obj.contains_key("projectHooksPath"));
        assert!(obj.contains_key("projectHooksExists"));
        assert!(obj.contains_key("projectTrusted"));
        assert!(obj.contains_key("hooksFeatureDisabled"));
        assert_eq!(obj["projectHooksPath"], Value::Null);
        assert_eq!(obj["projectTrusted"], Value::Null);

        // Read-only invariant: neither hooks.json nor config.toml was created.
        assert!(!home.path().join("hooks.json").exists());
        assert!(!home.path().join("config.toml").exists());
    }

    #[test]
    fn diagnostics_detects_features_hooks_false_only_when_explicitly_false() {
        let home = TempDirGuard::new("diag-feature");

        // Explicit [features] hooks = false -> true
        fs::write(
            home.path().join("config.toml"),
            "[features]\nhooks = false\n",
        )
        .unwrap();
        let diag_disabled = workspace_diagnostics_in(home.path(), None);
        assert!(diag_disabled.hooks_feature_disabled);

        // Explicit [features] hooks = true -> false
        fs::write(
            home.path().join("config.toml"),
            "[features]\nhooks = true\n",
        )
        .unwrap();
        let diag_enabled = workspace_diagnostics_in(home.path(), None);
        assert!(!diag_enabled.hooks_feature_disabled);

        // Absent hooks key -> false
        fs::write(
            home.path().join("config.toml"),
            "[features]\nother_flag = false\n",
        )
        .unwrap();
        let diag_absent = workspace_diagnostics_in(home.path(), None);
        assert!(!diag_absent.hooks_feature_disabled);

        // Wrong type -> false
        fs::write(
            home.path().join("config.toml"),
            "[features]\nhooks = \"false\"\n",
        )
        .unwrap();
        let diag_wrong_type = workspace_diagnostics_in(home.path(), None);
        assert!(!diag_wrong_type.hooks_feature_disabled);

        // Corrupt TOML -> false (read-only tolerant, never panics)
        fs::write(home.path().join("config.toml"), "[features\nhooks = false").unwrap();
        let diag_corrupt = workspace_diagnostics_in(home.path(), None);
        assert!(!diag_corrupt.hooks_feature_disabled);
    }

    #[test]
    fn diagnostics_matches_project_trust_case_and_slash_insensitively_on_windows() {
        let home = TempDirGuard::new("diag-trust-home");
        let project = TempDirGuard::new("diag-trust-proj");
        let project_str = display_path(project.path());

        // Create both user hooks.json and project .codex/hooks.json
        fs::write(home.path().join("hooks.json"), "{}\n").unwrap();
        fs::create_dir_all(project.path().join(".codex")).unwrap();
        fs::write(project.path().join(".codex").join("hooks.json"), "{}\n").unwrap();

        // Untrusted initially (no config.toml)
        let diag_untrusted = workspace_diagnostics_in(home.path(), Some(&project_str));
        assert!(diag_untrusted.user_hooks_exists);
        assert!(diag_untrusted.project_hooks_exists);
        assert!(diag_untrusted
            .project_hooks_path
            .as_deref()
            .is_some_and(|p| p.ends_with(r".codex\hooks.json") || p.ends_with(".codex/hooks.json")));
        assert_eq!(diag_untrusted.project_trusted, Some(false));

        // Write config.toml with altered case, forward slashes, and trailing slash
        let alt_key = format!("{}/", project_str.replace('\\', "/").to_uppercase());
        fs::write(
            home.path().join("config.toml"),
            format!("[projects.\"{alt_key}\"]\ntrust_level = \"trusted\"\n"),
        )
        .unwrap();
        let diag_trusted = workspace_diagnostics_in(home.path(), Some(&project_str));
        assert_eq!(diag_trusted.project_trusted, Some(true));

        // Write config.toml with \\?\ verbatim prefix and lowercase
        let verbatim_key = format!(r"\\?\{}", project_str.to_lowercase());
        fs::write(
            home.path().join("config.toml"),
            format!("[projects.'{verbatim_key}']\ntrust_level = \"trusted\"\n"),
        )
        .unwrap();
        let diag_verbatim = workspace_diagnostics_in(home.path(), Some(&project_str));
        assert_eq!(diag_verbatim.project_trusted, Some(true));

        // Explicit untrusted -> Some(false)
        fs::write(
            home.path().join("config.toml"),
            format!("[projects.'{verbatim_key}']\ntrust_level = \"untrusted\"\n"),
        )
        .unwrap();
        let diag_explicit_untrusted = workspace_diagnostics_in(home.path(), Some(&project_str));
        assert_eq!(diag_explicit_untrusted.project_trusted, Some(false));

        // Non-existent project directory -> null path & null trust
        let missing = project.path().join("does-not-exist");
        let diag_missing =
            workspace_diagnostics_in(home.path(), Some(&missing.to_string_lossy()));
        assert_eq!(diag_missing.project_hooks_path, None);
        assert!(!diag_missing.project_hooks_exists);
        assert_eq!(diag_missing.project_trusted, None);

        // Regular file path as activeWorkspaceRoot -> null path & null trust
        let file_not_dir = project.path().join("README.txt");
        fs::write(&file_not_dir, "hello").unwrap();
        let diag_file =
            workspace_diagnostics_in(home.path(), Some(&file_not_dir.to_string_lossy()));
        assert_eq!(diag_file.project_hooks_path, None);
        assert!(!diag_file.project_hooks_exists);
        assert_eq!(diag_file.project_trusted, None);

        // UTF-8 BOM in config.toml still parses both [features] and [projects]
        fs::write(
            home.path().join("config.toml"),
            format!("\u{feff}[features]\nhooks = false\n\n[projects.\"{alt_key}\"]\ntrust_level = \"trusted\"\n"),
        )
        .unwrap();
        let diag_bom = workspace_diagnostics_in(home.path(), Some(&project_str));
        assert!(diag_bom.hooks_feature_disabled);
        assert_eq!(diag_bom.project_trusted, Some(true));
    }

    #[test]
    fn prepare_config_file_validates_paths_initializes_template_and_never_overwrites() {
        let home = TempDirGuard::new("open-home");
        let project = TempDirGuard::new("open-project");

        // Invalid scope rejected
        assert!(prepare_config_file_in(home.path(), "admin", None, true).is_err());
        assert!(prepare_config_file_in(home.path(), "../etc", None, true).is_err());

        // Project scope missing cwd / relative / traversal / nonexistent rejected
        assert!(prepare_config_file_in(home.path(), "project", None, true).is_err());
        assert!(prepare_config_file_in(home.path(), "project", Some(""), true).is_err());
        assert!(prepare_config_file_in(home.path(), "project", Some("relative/dir"), true).is_err());
        let traversal = format!("{}\\..\\{}", project.path().display(), "escape");
        assert!(prepare_config_file_in(home.path(), "project", Some(&traversal), true).is_err());
        let nonexistent = project.path().join("missing-dir");
        assert!(prepare_config_file_in(
            home.path(),
            "project",
            Some(&nonexistent.to_string_lossy()),
            true
        )
        .is_err());

        // Missing file with create_if_missing = false returns error and creates nothing
        assert!(prepare_config_file_in(home.path(), "user", None, false).is_err());
        assert!(!home.path().join("hooks.json").exists());

        // Missing user file with create_if_missing = true initializes standard template
        let user_path = prepare_config_file_in(home.path(), "user", None, true).unwrap();
        let written = fs::read_to_string(&user_path).unwrap();
        assert_eq!(written, EMPTY_HOOKS_TEMPLATE);

        // Existing user file is NEVER overwritten, even with custom content or invalid JSON
        let custom_content = "{\"hooks\":{\"Stop\":[]},\"custom\":true}\n";
        fs::write(&user_path, custom_content).unwrap();
        let user_path_again = prepare_config_file_in(home.path(), "user", None, true).unwrap();
        assert_eq!(user_path_again, user_path);
        assert_eq!(fs::read_to_string(&user_path).unwrap(), custom_content);

        // Project scope creates <cwd>/.codex/hooks.json cleanly
        let proj_path = prepare_config_file_in(
            home.path(),
            "project",
            Some(&display_path(project.path())),
            true,
        )
        .unwrap();
        assert_eq!(fs::read_to_string(&proj_path).unwrap(), EMPTY_HOOKS_TEMPLATE);
        assert!(!home.path().join("config.toml").exists());
    }

    #[test]
    fn add_command_hook_validates_inputs_and_refuses_corrupt_json_without_overwriting() {
        let home = TempDirGuard::new("add-validate");

        // Invalid event name rejected
        let bad_event = AddCommandHookInput {
            scope: "user".to_string(),
            cwd: None,
            event_name: "pre_tool_use".to_string(),
            matcher: None,
            command: "echo ok".to_string(),
            status_message: None,
            timeout_sec: None,
            async_run: None,
        };
        assert!(add_command_hook_in(home.path(), &bad_event).is_err());

        // Empty / whitespace command rejected
        let empty_cmd = AddCommandHookInput {
            scope: "user".to_string(),
            cwd: None,
            event_name: "PreToolUse".to_string(),
            matcher: None,
            command: "   \t\n ".to_string(),
            status_message: None,
            timeout_sec: None,
            async_run: None,
        };
        assert!(add_command_hook_in(home.path(), &empty_cmd).is_err());

        // Zero / negative timeout rejected
        for invalid_timeout in [0, -1, -60] {
            let bad_timeout = AddCommandHookInput {
                scope: "user".to_string(),
                cwd: None,
                event_name: "PreToolUse".to_string(),
                matcher: None,
                command: "echo ok".to_string(),
                status_message: None,
                timeout_sec: Some(invalid_timeout),
                async_run: None,
            };
            assert!(add_command_hook_in(home.path(), &bad_timeout).is_err());
        }

        // Corrupt JSON, non-object top-level, non-object hooks, non-array event -> refuse & preserve original bytes!
        let hooks_file = home.path().join("hooks.json");
        for bad_raw in [
            "{ not valid json",
            "[1, 2, 3]",
            "\"plain string\"",
            "{\"hooks\": []}",
            "{\"hooks\": null}",
            "{\"hooks\": {\"PreToolUse\": {}}}",
        ] {
            fs::write(&hooks_file, bad_raw).unwrap();
            let valid_input = AddCommandHookInput {
                scope: "user".to_string(),
                cwd: None,
                event_name: "PreToolUse".to_string(),
                matcher: None,
                command: "echo safe".to_string(),
                status_message: None,
                timeout_sec: Some(15),
                async_run: None,
            };
            assert!(
                add_command_hook_in(home.path(), &valid_input).is_err(),
                "expected error for malformed hooks.json: {bad_raw}"
            );
            assert_eq!(
                fs::read_to_string(&hooks_file).unwrap(),
                bad_raw,
                "must NEVER overwrite existing malformed hooks.json"
            );
        }
    }

    #[test]
    fn add_command_hook_appends_all_14_events_preserving_existing_fields_and_never_touches_config_toml() {
        let home = TempDirGuard::new("add-all14");
        let hooks_file = home.path().join("hooks.json");

        // Start with existing hooks.json containing extra top-level metadata and an existing PreToolUse group.
        let initial = json!({
            "$schema": "https://example.invalid/hooks-schema.json",
            "hooks": {
                "PreToolUse": [
                    {
                        "matcher": "ExistingTool",
                        "hooks": [
                            {
                                "type": "command",
                                "command": "echo existing",
                                "commandWindows": "Write-Output existing"
                            }
                        ]
                    }
                ]
            }
        });
        fs::write(&hooks_file, serde_json::to_string_pretty(&initial).unwrap()).unwrap();

        // Also seed a config.toml to prove security invariant: config.toml is NEVER modified!
        let config_file = home.path().join("config.toml");
        let original_config = "model = \"gpt-5\"\n";
        fs::write(&config_file, original_config).unwrap();

        for (idx, event_name) in VALID_HOOK_EVENTS.iter().enumerate() {
            let input = AddCommandHookInput {
                scope: "user".to_string(),
                cwd: None,
                event_name: (*event_name).to_string(),
                matcher: if idx % 2 == 0 {
                    Some(format!("Matcher{idx}"))
                } else {
                    Some("   ".to_string())
                },
                command: format!("  echo hook-{idx}  "),
                status_message: if idx % 3 == 0 {
                    Some(format!("Status {idx}"))
                } else {
                    None
                },
                timeout_sec: Some((idx as i64) + 5),
                async_run: Some(idx % 4 == 0),
            };
            let result = add_command_hook_in(home.path(), &input).expect("append command hook");
            let expected_hooks_file = canonical_dir_or_clean(home.path()).join("hooks.json");
            assert_eq!(
                normalize_path_for_compare(&result.path),
                normalize_path_for_compare(&display_path(&expected_hooks_file))
            );
        }

        let parsed: Value =
            serde_json::from_str(&fs::read_to_string(&hooks_file).unwrap()).unwrap();
        // Existing top-level field preserved
        assert_eq!(
            parsed["$schema"],
            Value::String("https://example.invalid/hooks-schema.json".to_string())
        );

        // PreToolUse has original group + newly appended group
        let pre_tool = parsed["hooks"]["PreToolUse"].as_array().unwrap();
        assert_eq!(pre_tool.len(), 2);
        assert_eq!(pre_tool[0]["matcher"], "ExistingTool");
        assert_eq!(pre_tool[0]["hooks"][0]["commandWindows"], "Write-Output existing");
        assert_eq!(pre_tool[1]["matcher"], "Matcher0");
        assert_eq!(pre_tool[1]["hooks"][0]["type"], "command");
        assert_eq!(pre_tool[1]["hooks"][0]["command"], "echo hook-0");
        assert_eq!(pre_tool[1]["hooks"][0]["statusMessage"], "Status 0");
        assert_eq!(pre_tool[1]["hooks"][0]["timeout"], 5);
        assert_eq!(pre_tool[1]["hooks"][0]["async"], true);

        // Verify all remaining 13 events exist with expected fields
        for (idx, event_name) in VALID_HOOK_EVENTS.iter().enumerate().skip(1) {
            let arr = parsed["hooks"][*event_name]
                .as_array()
                .unwrap_or_else(|| panic!("missing array for {event_name}"));
            assert_eq!(arr.len(), 1);
            let group = arr[0].as_object().unwrap();
            if idx % 2 == 0 {
                assert_eq!(group.get("matcher").and_then(Value::as_str), Some(format!("Matcher{idx}").as_str()));
            } else {
                assert!(!group.contains_key("matcher"));
            }
            let handler = group["hooks"][0].as_object().unwrap();
            assert_eq!(handler.get("type").and_then(Value::as_str), Some("command"));
            assert_eq!(
                handler.get("command").and_then(Value::as_str),
                Some(format!("echo hook-{idx}").as_str())
            );
            assert_eq!(handler.get("timeout").and_then(Value::as_u64), Some((idx as u64) + 5));
            if idx % 4 == 0 {
                assert_eq!(handler.get("async").and_then(Value::as_bool), Some(true));
            } else {
                assert!(!handler.contains_key("async"));
            }
        }

        // Security invariant: config.toml untouched (no trusted_hash written!)
        assert_eq!(fs::read_to_string(&config_file).unwrap(), original_config);
    }

    #[test]
    fn add_command_hook_handles_empty_object_whitespace_and_project_scope() {
        let home = TempDirGuard::new("add-empty-obj");
        let project = TempDirGuard::new("add-proj-scope");

        // 1) Existing 2-byte `{}` (exact real-world baseline!)
        fs::write(home.path().join("hooks.json"), "{}").unwrap();
        let res1 = add_command_hook_in(
            home.path(),
            &AddCommandHookInput {
                scope: "user".to_string(),
                cwd: None,
                event_name: "Stop".to_string(),
                matcher: None,
                command: "echo stop".to_string(),
                status_message: None,
                timeout_sec: None,
                async_run: Some(false),
            },
        )
        .unwrap();
        let v1: Value = serde_json::from_str(&fs::read_to_string(&res1.path).unwrap()).unwrap();
        assert_eq!(v1["hooks"]["Stop"][0]["hooks"][0]["command"], "echo stop");

        // 2) Whitespace-only file initialized cleanly
        fs::write(home.path().join("hooks.json"), "   \r\n\t ").unwrap();
        let res2 = add_command_hook_in(
            home.path(),
            &AddCommandHookInput {
                scope: "user".to_string(),
                cwd: None,
                event_name: "SessionStart".to_string(),
                matcher: None,
                command: "echo start".to_string(),
                status_message: None,
                timeout_sec: None,
                async_run: None,
            },
        )
        .unwrap();
        let v2: Value = serde_json::from_str(&fs::read_to_string(&res2.path).unwrap()).unwrap();
        assert_eq!(
            v2["hooks"]["SessionStart"][0]["hooks"][0]["command"],
            "echo start"
        );

        // 3) Project scope creates .codex/hooks.json without touching config.toml
        let res3 = add_command_hook_in(
            home.path(),
            &AddCommandHookInput {
                scope: "project".to_string(),
                cwd: Some(display_path(project.path())),
                event_name: "UserPromptSubmit".to_string(),
                matcher: None,
                command: "echo prompt".to_string(),
                status_message: Some("Check prompt".to_string()),
                timeout_sec: Some(10),
                async_run: None,
            },
        )
        .unwrap();
        let v3: Value = serde_json::from_str(&fs::read_to_string(&res3.path).unwrap()).unwrap();
        assert_eq!(
            v3["hooks"]["UserPromptSubmit"][0]["hooks"][0]["command"],
            "echo prompt"
        );
        assert_eq!(
            v3["hooks"]["UserPromptSubmit"][0]["hooks"][0]["statusMessage"],
            "Check prompt"
        );
        assert_eq!(v3["hooks"]["UserPromptSubmit"][0]["hooks"][0]["timeout"], 10);
        assert!(!home.path().join("config.toml").exists());
    }

    #[test]
    fn tauri_commands_respect_codex_home_env_in_isolated_subprocess() {
        const MARKER: &str = "CODEX_HOOKS_CONFIG_SUBPROCESS_TEST";
        if let Ok(expected_home) = std::env::var(MARKER) {
            let diag = hooks_workspace_diagnostics(None).expect("diagnostics via CODEX_HOME");
            let expected_user_hooks =
                canonical_dir_or_clean(Path::new(&expected_home)).join("hooks.json");
            assert_eq!(
                normalize_path_for_compare(&diag.user_hooks_path),
                normalize_path_for_compare(&display_path(&expected_user_hooks))
            );
            assert!(!diag.user_hooks_exists);
            assert!(!diag.hooks_feature_disabled);

            let write_res = hooks_add_command_hook(AddCommandHookInput {
                scope: "user".to_string(),
                cwd: None,
                event_name: "PreToolUse".to_string(),
                matcher: Some("Bash".to_string()),
                command: "echo env-ok".to_string(),
                status_message: None,
                timeout_sec: Some(20),
                async_run: None,
            })
            .expect("add hook via CODEX_HOME");
            assert_eq!(
                normalize_path_for_compare(&write_res.path),
                normalize_path_for_compare(&diag.user_hooks_path)
            );

            let diag_after = hooks_workspace_diagnostics(None).expect("diagnostics after add");
            assert!(diag_after.user_hooks_exists);
            assert!(!PathBuf::from(&expected_home).join("config.toml").exists());
            return;
        }

        let home = TempDirGuard::new("subprocess-env");
        let exe = std::env::current_exe().expect("current test binary");
        let output = std::process::Command::new(exe)
            .args([
                "--exact",
                "hooks_config::tests::tauri_commands_respect_codex_home_env_in_isolated_subprocess",
                "--nocapture",
            ])
            .env("CODEX_HOME", home.path())
            .env(MARKER, home.path())
            .output()
            .expect("spawn isolated CODEX_HOME subprocess");
        assert!(
            output.status.success(),
            "isolated CODEX_HOME test failed:\nstdout: {}\nstderr: {}",
            String::from_utf8_lossy(&output.stdout),
            String::from_utf8_lossy(&output.stderr)
        );
    }

    #[test]
    fn ipc_payloads_deserialize_and_serialize_exact_camel_case() {
        let full: AddCommandHookInput = serde_json::from_value(json!({
            "scope": "project",
            "cwd": "D:\\Repos\\demo",
            "eventName": "PreToolUse",
            "matcher": "Bash",
            "command": "echo hi",
            "statusMessage": "Checking tool",
            "timeoutSec": 45,
            "asyncRun": true
        }))
        .expect("deserialize full camelCase input");
        assert_eq!(full.scope, "project");
        assert_eq!(full.cwd.as_deref(), Some("D:\\Repos\\demo"));
        assert_eq!(full.event_name, "PreToolUse");
        assert_eq!(full.matcher.as_deref(), Some("Bash"));
        assert_eq!(full.command, "echo hi");
        assert_eq!(full.status_message.as_deref(), Some("Checking tool"));
        assert_eq!(full.timeout_sec, Some(45));
        assert_eq!(full.async_run, Some(true));

        let minimal: AddCommandHookInput = serde_json::from_value(json!({
            "scope": "user",
            "eventName": "Stop",
            "command": "echo done"
        }))
        .expect("deserialize minimal camelCase input");
        assert_eq!(minimal.cwd, None);
        assert_eq!(minimal.matcher, None);
        assert_eq!(minimal.status_message, None);
        assert_eq!(minimal.timeout_sec, None);
        assert_eq!(minimal.async_run, None);

        let with_nulls: AddCommandHookInput = serde_json::from_value(json!({
            "scope": "user",
            "cwd": null,
            "eventName": "Interrupt",
            "matcher": null,
            "command": "echo interrupt",
            "statusMessage": null,
            "timeoutSec": null,
            "asyncRun": null
        }))
        .expect("deserialize nullable camelCase input");
        assert_eq!(with_nulls.event_name, "Interrupt");
        assert_eq!(with_nulls.async_run, None);

        let write_result = HooksConfigWriteResult {
            path: "C:\\Users\\test\\.codex\\hooks.json".to_string(),
        };
        assert_eq!(
            serde_json::to_value(&write_result).unwrap(),
            json!({ "path": "C:\\Users\\test\\.codex\\hooks.json" })
        );
    }

    #[test]
    fn add_command_hook_rejects_path_traversal_wrong_file_kinds_and_supports_utf8_bom() {
        let home = TempDirGuard::new("add-path-guard");
        let project = TempDirGuard::new("add-path-guard-proj");

        // Invalid scope and project path traversal / missing cwd rejected
        for (scope, cwd) in [
            ("unknown", None),
            ("project", None),
            ("project", Some("relative\\path".to_string())),
            (
                "project",
                Some(format!("{}\\..\\escape", project.path().display())),
            ),
            (
                "project",
                Some(project.path().join("missing").to_string_lossy().into_owned()),
            ),
        ] {
            let err = add_command_hook_in(
                home.path(),
                &AddCommandHookInput {
                    scope: scope.to_string(),
                    cwd,
                    event_name: "PreToolUse".to_string(),
                    matcher: None,
                    command: "echo test".to_string(),
                    status_message: None,
                    timeout_sec: None,
                    async_run: None,
                },
            );
            assert!(err.is_err(), "expected rejection for scope={scope}");
        }

        // If .codex in project is a regular file (not dir), reject cleanly
        fs::write(project.path().join(".codex"), "not a directory").unwrap();
        assert!(add_command_hook_in(
            home.path(),
            &AddCommandHookInput {
                scope: "project".to_string(),
                cwd: Some(display_path(project.path())),
                event_name: "PreToolUse".to_string(),
                matcher: None,
                command: "echo test".to_string(),
                status_message: None,
                timeout_sec: None,
                async_run: None,
            },
        )
        .is_err());

        // If hooks.json is a directory, both prepare and add reject cleanly
        let dir_home = TempDirGuard::new("add-dir-target");
        fs::create_dir_all(dir_home.path().join("hooks.json")).unwrap();
        assert!(prepare_config_file_in(dir_home.path(), "user", None, true).is_err());
        assert!(add_command_hook_in(
            dir_home.path(),
            &AddCommandHookInput {
                scope: "user".to_string(),
                cwd: None,
                event_name: "Stop".to_string(),
                matcher: None,
                command: "echo test".to_string(),
                status_message: None,
                timeout_sec: None,
                async_run: None,
            },
        )
        .is_err());

        // UTF-8 BOM-prefixed hooks.json parses and appends cleanly
        fs::write(
            home.path().join("hooks.json"),
            "\u{feff}{\"hooks\":{\"Stop\":[{\"hooks\":[{\"type\":\"command\",\"command\":\"echo old\"}]}]}}\n",
        )
        .unwrap();
        let res = add_command_hook_in(
            home.path(),
            &AddCommandHookInput {
                scope: "user".to_string(),
                cwd: None,
                event_name: "Stop".to_string(),
                matcher: None,
                command: "echo new".to_string(),
                status_message: None,
                timeout_sec: None,
                async_run: None,
            },
        )
        .expect("append to BOM-prefixed hooks.json");
        let parsed: Value = serde_json::from_str(&fs::read_to_string(&res.path).unwrap()).unwrap();
        let stops = parsed["hooks"]["Stop"].as_array().unwrap();
        assert_eq!(stops.len(), 2);
        assert_eq!(stops[0]["hooks"][0]["command"], "echo old");
        assert_eq!(stops[1]["hooks"][0]["command"], "echo new");
    }
}
