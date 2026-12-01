use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::path::Path;

const ATOMS_KEY: &str = "electron-persisted-atom-state";
const CREATION_PREFERENCE: &str = "worktree-creation-preference";
const REPOSITORY_PREFERENCES: &str = "worktree-repository-preferences";
const AUTO_CLEANUP: &str = "worktree-auto-cleanup-enabled";
const KEEP_COUNT: &str = "worktree-keep-count";
const UPSTREAM_REFRESH: &str = "worktree-upstream-refresh-mode";
const CONFIRM_DELETE: &str = "worktree-confirm-before-delete";
const KEYS: [&str; 5] = [
    CREATION_PREFERENCE,
    AUTO_CLEANUP,
    KEEP_COUNT,
    UPSTREAM_REFRESH,
    CONFIRM_DELETE,
];

#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum WorktreeCreationPreference {
    #[default]
    Ask,
    Always,
    Dirty,
    Never,
}

impl WorktreeCreationPreference {
    /// Evaluates whether Codex should create a worktree for file edits.
    /// Returns `None` when the user should be prompted (`Ask`).
    #[allow(dead_code)]
    pub fn should_create_worktree(self, checkout_is_dirty: bool) -> Option<bool> {
        match self {
            Self::Ask => None,
            Self::Always => Some(true),
            Self::Dirty => Some(checkout_is_dirty),
            Self::Never => Some(false),
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum UpstreamRefreshMode {
    Never,
    BestEffort,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct WorktreePreferences {
    pub creation_preference: WorktreeCreationPreference,
    pub auto_cleanup_enabled: bool,
    pub keep_count: u64,
    pub upstream_refresh_mode: UpstreamRefreshMode,
    pub confirm_before_delete: bool,
}
impl Default for WorktreePreferences {
    fn default() -> Self {
        Self {
            creation_preference: WorktreeCreationPreference::Ask,
            auto_cleanup_enabled: true,
            keep_count: 15,
            upstream_refresh_mode: UpstreamRefreshMode::Never,
            confirm_before_delete: true,
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorktreePreferencesSnapshot {
    pub host_id: String,
    pub preferences: WorktreePreferences,
    pub expected: Value,
}

fn local_host(host_id: &str) -> Result<(), String> {
    if host_id != "local" {
        return Err("工作树偏好目前仅支持真实本地主机作用域。".into());
    }
    Ok(())
}
fn atoms(value: &Value) -> Result<Option<&Map<String, Value>>, String> {
    if value.is_null() {
        return Ok(None);
    }
    value
        .as_object()
        .map(Some)
        .ok_or("工作树偏好容器损坏，未覆盖原记录。".into())
}
fn revision(value: &Value) -> Result<Value, String> {
    let source = atoms(value)?;
    let mut selected = Map::new();
    for key in KEYS {
        if let Some(value) = source.and_then(|source| source.get(key)) {
            selected.insert(key.into(), value.clone());
        }
    }
    Ok(Value::Object(selected))
}
fn snapshot(host_id: &str, value: &Value) -> Result<WorktreePreferencesSnapshot, String> {
    let expected = revision(value)?;
    let defaults = WorktreePreferences::default();
    // Official schema normalization falls back per field; retain raw values in the CAS revision.
    let preferences = WorktreePreferences {
        creation_preference: serde_json::from_value(expected[CREATION_PREFERENCE].clone())
            .unwrap_or(defaults.creation_preference),
        auto_cleanup_enabled: expected[AUTO_CLEANUP]
            .as_bool()
            .unwrap_or(defaults.auto_cleanup_enabled),
        keep_count: expected[KEEP_COUNT]
            .as_u64()
            .filter(|count| *count >= 1)
            .or_else(|| {
                expected[KEEP_COUNT]
                    .as_f64()
                    .filter(|count| {
                        count.is_finite()
                            && *count >= 1.0
                            && count.fract() == 0.0
                            && *count < u64::MAX as f64
                    })
                    .map(|count| count as u64)
            })
            .unwrap_or(defaults.keep_count),
        upstream_refresh_mode: serde_json::from_value(expected[UPSTREAM_REFRESH].clone())
            .unwrap_or(defaults.upstream_refresh_mode),
        confirm_before_delete: expected[CONFIRM_DELETE]
            .as_bool()
            .unwrap_or(defaults.confirm_before_delete),
    };
    Ok(WorktreePreferencesSnapshot {
        host_id: host_id.into(),
        preferences,
        expected,
    })
}
pub fn read(
    state: &crate::state::DesktopStateManager,
    host_id: &str,
) -> Result<WorktreePreferencesSnapshot, String> {
    local_host(host_id)?;
    snapshot(host_id, &state.get_value(ATOMS_KEY))
}
pub fn update(
    state: &crate::state::DesktopStateManager,
    host_id: &str,
    preferences: WorktreePreferences,
    expected: Value,
) -> Result<WorktreePreferencesSnapshot, String> {
    local_host(host_id)?;
    if preferences.keep_count < 1 {
        return Err("工作树保留数必须为至少 1 的整数。".into());
    }
    let expected_map = expected.as_object().ok_or("工作树偏好版本必须为对象。")?;
    if expected_map.keys().any(|key| !KEYS.contains(&key.as_str())) {
        return Err("工作树偏好版本包含未知字段。".into());
    }
    let written = state.update_value_persisted(ATOMS_KEY, |previous| {
        if revision(&previous)? != expected {
            return Err("工作树偏好已变化，请重新读取后再保存；草稿已保留。".into());
        }
        let before = snapshot(host_id, &previous)?.preferences;
        let mut next = atoms(&previous)?.cloned().unwrap_or_default();
        if before.creation_preference != preferences.creation_preference {
            next.insert(
                CREATION_PREFERENCE.into(),
                json!(preferences.creation_preference),
            );
        }
        if before.auto_cleanup_enabled != preferences.auto_cleanup_enabled {
            next.insert(AUTO_CLEANUP.into(), json!(preferences.auto_cleanup_enabled));
        }
        if before.keep_count != preferences.keep_count {
            next.insert(KEEP_COUNT.into(), json!(preferences.keep_count));
        }
        if before.upstream_refresh_mode != preferences.upstream_refresh_mode {
            next.insert(
                UPSTREAM_REFRESH.into(),
                json!(preferences.upstream_refresh_mode),
            );
        }
        if before.confirm_before_delete != preferences.confirm_before_delete {
            next.insert(
                CONFIRM_DELETE.into(),
                json!(preferences.confirm_before_delete),
            );
        }
        Ok(Value::Object(next))
    })?;
    let persisted = std::fs::read(crate::state::desktop_global_state_path())
        .map_err(|error| format!("工作树偏好已写入，但无法读回：{error}"))?;
    let persisted: Value = serde_json::from_slice(&persisted)
        .map_err(|error| format!("工作树偏好已写入，但读回结构无效：{error}"))?;
    let result = snapshot(host_id, &persisted[ATOMS_KEY])?;
    if result.expected != revision(&written)? || result.preferences != preferences {
        return Err("工作树偏好已写入，但读回不一致。".into());
    }
    Ok(result)
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RepositoryWorktreePreference {
    pub host_id: String,
    pub common_dir: String,
    pub root: String,
    pub preference: WorktreeCreationPreference,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WorktreeRepositoryRuleItem {
    pub host_id: String,
    pub common_dir: String,
    pub root: String,
    pub name: String,
    pub preference: Option<WorktreeCreationPreference>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WorktreeRepositoryRulesResponse {
    pub version: Option<String>,
    pub items: Vec<WorktreeRepositoryRuleItem>,
}

pub fn default_root() -> String {
    crate::state::normalize_fs_path(
        &crate::state::codex_home_dir()
            .join("worktrees")
            .to_string_lossy(),
    )
}

fn normalize_repo_path(raw: &str) -> String {
    let normalized = crate::state::normalize_fs_path(raw);
    if normalized.is_empty() {
        return String::new();
    }
    let trimmed = if normalized.len() > 3
        || (!normalized.ends_with(":\\") && !normalized.ends_with(":/"))
    {
        normalized.trim_end_matches(['\\', '/'])
    } else {
        normalized.as_str()
    };
    if trimmed.is_empty() {
        normalized
    } else {
        trimmed.to_string()
    }
}

fn path_compare_key(raw: &str) -> String {
    let normalized = normalize_repo_path(raw);
    #[cfg(windows)]
    {
        normalized.replace('\\', "/").to_ascii_lowercase()
    }
    #[cfg(not(windows))]
    {
        normalized
    }
}

fn repo_display_name(root: &str) -> String {
    let trimmed = root.trim_end_matches(['\\', '/']);
    Path::new(trimmed)
        .file_name()
        .and_then(|name| name.to_str())
        .filter(|name| !name.is_empty())
        .unwrap_or(if trimmed.is_empty() { root } else { trimmed })
        .to_string()
}

fn validate_repo_path(raw: &str, label: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.contains('\0') || !Path::new(trimmed).is_absolute() {
        return Err(format!("{label}必须为合法绝对路径。"));
    }
    let normalized = normalize_repo_path(trimmed);
    if normalized.is_empty() {
        return Err(format!("{label}必须为合法绝对路径。"));
    }
    Ok(normalized)
}

fn parse_creation_preference(raw: &str) -> Result<WorktreeCreationPreference, String> {
    serde_json::from_value(Value::String(raw.trim().to_string()))
        .map_err(|_| "无效的工作树创建策略。".to_string())
}

fn repository_rules_version(atoms_value: &Value) -> Result<Option<String>, String> {
    let source = atoms(atoms_value)?;
    match source.and_then(|map| map.get(REPOSITORY_PREFERENCES)) {
        None | Some(Value::Null) => Ok(None),
        Some(raw) => serde_json::to_string(raw)
            .map(Some)
            .map_err(|error| error.to_string()),
    }
}

fn saved_repository_preferences_for_host(
    atoms_value: &Value,
    host_id: &str,
) -> Result<Vec<RepositoryWorktreePreference>, String> {
    let source = atoms(atoms_value)?;
    let Some(entries) = source
        .and_then(|map| map.get(REPOSITORY_PREFERENCES))
        .and_then(Value::as_array)
    else {
        return Ok(Vec::new());
    };
    let mut parsed = Vec::new();
    for entry in entries {
        let Ok(pref) = serde_json::from_value::<RepositoryWorktreePreference>(entry.clone()) else {
            continue;
        };
        if pref.host_id != host_id
            || pref.common_dir.trim().is_empty()
            || pref.root.trim().is_empty()
        {
            continue;
        }
        parsed.push(RepositoryWorktreePreference {
            host_id: pref.host_id,
            common_dir: normalize_repo_path(&pref.common_dir),
            root: normalize_repo_path(&pref.root),
            preference: pref.preference,
        });
    }
    Ok(parsed)
}

fn build_repository_rules_response(
    atoms_value: &Value,
    host_id: &str,
    dirs: &[String],
) -> Result<WorktreeRepositoryRulesResponse, String> {
    let version = repository_rules_version(atoms_value)?;
    let mut by_common: HashMap<String, WorktreeRepositoryRuleItem> = HashMap::new();

    for entry in saved_repository_preferences_for_host(atoms_value, host_id)? {
        let key = path_compare_key(&entry.common_dir);
        let name = repo_display_name(&entry.root);
        by_common.insert(
            key,
            WorktreeRepositoryRuleItem {
                host_id: host_id.to_string(),
                common_dir: entry.common_dir,
                root: entry.root,
                name,
                preference: Some(entry.preference),
            },
        );
    }

    for dir in dirs {
        let trimmed = dir.trim();
        if trimmed.is_empty() {
            continue;
        }
        let Some(repo) = crate::git::resolve_git_repository(trimmed) else {
            continue;
        };
        let common_dir = normalize_repo_path(&repo.common_dir);
        let root = normalize_repo_path(&repo.root);
        if common_dir.is_empty() || root.is_empty() {
            continue;
        }
        let key = path_compare_key(&common_dir);
        by_common.entry(key).or_insert_with(|| {
            let name = repo_display_name(&root);
            WorktreeRepositoryRuleItem {
                host_id: host_id.to_string(),
                common_dir,
                root,
                name,
                preference: None,
            }
        });
    }

    let mut items: Vec<WorktreeRepositoryRuleItem> = by_common.into_values().collect();
    items.sort_by(|left, right| {
        left.name
            .to_lowercase()
            .cmp(&right.name.to_lowercase())
            .then_with(|| left.name.cmp(&right.name))
            .then_with(|| left.root.to_lowercase().cmp(&right.root.to_lowercase()))
            .then_with(|| left.root.cmp(&right.root))
            .then_with(|| left.common_dir.cmp(&right.common_dir))
    });

    Ok(WorktreeRepositoryRulesResponse { version, items })
}

pub fn list_repository_rules(
    state: &crate::state::DesktopStateManager,
    host_id: &str,
    dirs: &[String],
) -> Result<WorktreeRepositoryRulesResponse, String> {
    local_host(host_id)?;
    build_repository_rules_response(&state.get_value(ATOMS_KEY), host_id, dirs)
}

pub fn set_repository_rule(
    state: &crate::state::DesktopStateManager,
    host_id: &str,
    common_dir: &str,
    root: &str,
    preference: Option<&str>,
    expected_version: Option<&str>,
    dirs: Option<&[String]>,
) -> Result<WorktreeRepositoryRulesResponse, String> {
    set_repository_rule_at_path(
        state,
        host_id,
        common_dir,
        root,
        preference,
        expected_version,
        dirs,
        &crate::state::desktop_global_state_path(),
    )
}

#[allow(clippy::too_many_arguments)]
fn set_repository_rule_at_path(
    state: &crate::state::DesktopStateManager,
    host_id: &str,
    common_dir: &str,
    root: &str,
    preference: Option<&str>,
    expected_version: Option<&str>,
    dirs: Option<&[String]>,
    state_path: &Path,
) -> Result<WorktreeRepositoryRulesResponse, String> {
    local_host(host_id)?;
    let common_dir = validate_repo_path(common_dir, "代码仓库 Git 目录")?;
    let root = validate_repo_path(root, "代码仓库根目录")?;
    let parsed_preference = preference.map(parse_creation_preference).transpose()?;
    let target_key = path_compare_key(&common_dir);
    let expected = expected_version.map(str::to_string);

    let written = state.update_value_persisted_at_path(
        ATOMS_KEY,
        |previous| {
            if repository_rules_version(&previous)? != expected {
                return Err("代码仓库工作树规则已变化，请重新读取后再保存。".into());
            }
            let mut next = atoms(&previous)?.cloned().unwrap_or_default();
            let mut entries = match next.get(REPOSITORY_PREFERENCES) {
                None | Some(Value::Null) => Vec::new(),
                Some(Value::Array(items)) => items
                    .iter()
                    .filter(|item| {
                        let same_host = item
                            .get("hostId")
                            .and_then(Value::as_str)
                            == Some(host_id);
                        let same_common = item
                            .get("commonDir")
                            .and_then(Value::as_str)
                            .is_some_and(|dir| path_compare_key(dir) == target_key);
                        !(same_host && same_common)
                    })
                    .cloned()
                    .collect(),
                Some(_) => {
                    return Err("代码仓库工作树规则存储格式无效，未覆盖原记录。".into());
                }
            };
            if let Some(pref) = parsed_preference {
                entries.push(
                    serde_json::to_value(RepositoryWorktreePreference {
                        host_id: host_id.to_string(),
                        common_dir: common_dir.clone(),
                        root: root.clone(),
                        preference: pref,
                    })
                    .map_err(|error| error.to_string())?,
                );
            }
            next.insert(REPOSITORY_PREFERENCES.into(), Value::Array(entries));
            Ok(Value::Object(next))
        },
        state_path,
    )?;

    let persisted = std::fs::read(state_path)
        .map_err(|error| format!("代码仓库工作树规则已写入，但无法读回：{error}"))?;
    let persisted: Value = serde_json::from_slice(&persisted)
        .map_err(|error| format!("代码仓库工作树规则已写入，但读回结构无效：{error}"))?;
    let persisted_atoms = persisted.get(ATOMS_KEY).unwrap_or(&Value::Null);
    if repository_rules_version(persisted_atoms)? != repository_rules_version(&written)? {
        return Err("代码仓库工作树规则已写入，但读回不一致。".into());
    }
    let fallback_dirs;
    let effective_dirs: &[String] = match dirs {
        Some(explicit) => explicit,
        None => {
            fallback_dirs = state.persisted_workspace_dirs();
            &fallback_dirs
        }
    };
    build_repository_rules_response(persisted_atoms, host_id, effective_dirs)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{fs, path::PathBuf};

    #[test]
    fn worktree_preferences_schema_defaults_and_strict_write_shape() {
        assert_eq!(
            snapshot("local", &Value::Null).unwrap().preferences,
            WorktreePreferences::default()
        );
        let invalid = json!({
            CREATION_PREFERENCE: "sometimes",
            AUTO_CLEANUP: "false",
            KEEP_COUNT: 0,
            UPSTREAM_REFRESH: "always",
            CONFIRM_DELETE: 1
        });
        let result = snapshot("local", &invalid).unwrap();
        assert_eq!(result.preferences, WorktreePreferences::default());
        assert_eq!(result.expected, invalid);
        for (raw, expected_pref, clean, dirty) in [
            ("ask", WorktreeCreationPreference::Ask, None, None),
            (
                "always",
                WorktreeCreationPreference::Always,
                Some(true),
                Some(true),
            ),
            (
                "dirty",
                WorktreeCreationPreference::Dirty,
                Some(false),
                Some(true),
            ),
            (
                "never",
                WorktreeCreationPreference::Never,
                Some(false),
                Some(false),
            ),
        ] {
            let parsed = snapshot("local", &json!({CREATION_PREFERENCE: raw}))
                .unwrap()
                .preferences
                .creation_preference;
            assert_eq!(parsed, expected_pref);
            assert_eq!(parsed.should_create_worktree(false), clean);
            assert_eq!(parsed.should_create_worktree(true), dirty);
        }
        for count in [json!(-1), json!(0), json!(1.5), json!("15"), Value::Null] {
            assert_eq!(
                snapshot("local", &json!({KEEP_COUNT: count}))
                    .unwrap()
                    .preferences
                    .keep_count,
                15
            );
        }
        assert_eq!(
            snapshot("local", &json!({KEEP_COUNT: 1}))
                .unwrap()
                .preferences
                .keep_count,
            1
        );
        assert_eq!(
            snapshot("local", &json!({KEEP_COUNT: 1.0}))
                .unwrap()
                .preferences
                .keep_count,
            1
        );
        assert!(snapshot("local", &json!([1])).is_err());
        for invalid in [
            json!({"creationPreference": "ask", "autoCleanupEnabled": "false", "keepCount": 15, "upstreamRefreshMode": "never", "confirmBeforeDelete": true}),
            json!({"creationPreference": "ask", "autoCleanupEnabled": true, "keepCount": 1.5, "upstreamRefreshMode": "never", "confirmBeforeDelete": true}),
            json!({"creationPreference": "ask", "autoCleanupEnabled": true, "keepCount": 15, "upstreamRefreshMode": "always", "confirmBeforeDelete": true}),
            json!({"creationPreference": "sometimes", "autoCleanupEnabled": true, "keepCount": 15, "upstreamRefreshMode": "never", "confirmBeforeDelete": true}),
            json!({"autoCleanupEnabled": true, "keepCount": 15, "upstreamRefreshMode": "never", "confirmBeforeDelete": true}),
        ] {
            assert!(serde_json::from_value::<WorktreePreferences>(invalid).is_err());
        }
        assert!(local_host("remote-host").is_err());
        assert!(local_host("").is_err());
    }

    #[test]
    fn worktree_preferences_private_restart_cas_and_write_failure() {
        const MARKER: &str = "CODEX_WORKTREE_PREFERENCES_FIXTURE";
        const PHASE: &str = "CODEX_WORKTREE_PREFERENCES_PHASE";
        if let Some(root) = std::env::var_os(MARKER) {
            let root = PathBuf::from(root);
            assert_eq!(crate::state::codex_home_dir(), root.join("home"));
            let state = crate::state::DesktopStateManager::new();
            if std::env::var(PHASE).unwrap() == "write" {
                assert_eq!(
                    read(&state, "local").unwrap().preferences,
                    WorktreePreferences::default()
                );
                state
                    .set_value_persisted("unrelated-top", json!("retain"))
                    .unwrap();
                state
                    .set_value_persisted(
                        ATOMS_KEY,
                        json!({"sibling-atom": {"retain": true}, "worktree-keep-count": "invalid"}),
                    )
                    .unwrap();
                let initial = read(&state, "local").unwrap();
                assert_eq!(initial.preferences.keep_count, 15);
                let mut one_field = initial.preferences.clone();
                one_field.auto_cleanup_enabled = false;
                let one_field =
                    update(&state, "local", one_field, initial.expected.clone()).unwrap();
                let atoms = state.get_value(ATOMS_KEY);
                assert_eq!(
                    atoms[KEEP_COUNT], "invalid",
                    "editing another preference must not normalize stored invalid values"
                );
                assert!(atoms.get(CREATION_PREFERENCE).is_none());
                assert!(atoms.get(UPSTREAM_REFRESH).is_none());
                assert!(atoms.get(CONFIRM_DELETE).is_none());
                state
                    .update_value_persisted(ATOMS_KEY, |mut atoms| {
                        atoms["late-sibling"] = json!("retain");
                        Ok(atoms)
                    })
                    .unwrap();
                let preferences = WorktreePreferences {
                    creation_preference: WorktreeCreationPreference::Dirty,
                    auto_cleanup_enabled: false,
                    keep_count: 1,
                    upstream_refresh_mode: UpstreamRefreshMode::BestEffort,
                    confirm_before_delete: false,
                };
                let result =
                    update(&state, "local", preferences.clone(), one_field.expected).unwrap();
                assert_eq!(result.preferences, preferences);
                assert!(update(
                    &state,
                    "local",
                    WorktreePreferences::default(),
                    initial.expected
                )
                .is_err());
                let before = state.get_value(ATOMS_KEY);
                let mut invalid = preferences.clone();
                invalid.keep_count = 0;
                assert!(update(&state, "local", invalid, result.expected.clone()).is_err());
                assert!(update(&state, "remote-host", preferences, result.expected).is_err());
                assert_eq!(state.get_value(ATOMS_KEY), before);
            } else {
                let before = read(&state, "local").unwrap();
                assert_eq!(
                    before.preferences.creation_preference,
                    WorktreeCreationPreference::Dirty
                );
                assert_eq!(before.preferences.keep_count, 1);
                assert!(!before.preferences.auto_cleanup_enabled);
                assert_eq!(
                    before.preferences.upstream_refresh_mode,
                    UpstreamRefreshMode::BestEffort
                );
                assert!(!before.preferences.confirm_before_delete);
                assert_eq!(state.get_value("unrelated-top"), "retain");
                assert_eq!(
                    state.get_value(ATOMS_KEY)["sibling-atom"],
                    json!({"retain": true})
                );
                assert_eq!(state.get_value(ATOMS_KEY)["late-sibling"], "retain");
                for key in KEYS {
                    assert!(
                        state.get_value(key).is_null(),
                        "preferences must not create private top-level aliases"
                    );
                }
                let path = crate::state::desktop_global_state_path();
                let backup = root.join("state-backup.json");
                fs::rename(&path, &backup).unwrap();
                fs::create_dir(&path).unwrap();
                let blocked = update(
                    &state,
                    "local",
                    WorktreePreferences::default(),
                    before.expected.clone(),
                );
                assert!(blocked.is_err());
                assert_eq!(read(&state, "local").unwrap().expected, before.expected);
                fs::remove_dir(&path).unwrap();
                fs::rename(&backup, &path).unwrap();
                assert_eq!(
                    read(&crate::state::DesktopStateManager::new(), "local")
                        .unwrap()
                        .expected,
                    before.expected
                );
            }
            return;
        }
        let root = std::env::temp_dir().join(format!(
            "codex-worktree-preferences-{}",
            uuid::Uuid::new_v4()
        ));
        let home = root.join("home");
        fs::create_dir_all(&home).unwrap();
        for phase in ["write", "restart"] {
            let mut command = std::process::Command::new(std::env::current_exe().unwrap());
            command.args(["--exact", "worktree_preferences::tests::worktree_preferences_private_restart_cas_and_write_failure", "--nocapture"])
                .env("CODEX_HOME", &home).env(MARKER, &root).env(PHASE, phase);
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                command.creation_flags(0x08000000);
            }
            let result = command.output().unwrap();
            assert!(
                result.status.success(),
                "{phase}: {}\n{}",
                String::from_utf8_lossy(&result.stdout),
                String::from_utf8_lossy(&result.stderr)
            );
        }
        fs::remove_dir_all(root).unwrap();
    }

    fn init_git_repo(path: &Path) {
        fs::create_dir_all(path).unwrap();
        let run = |args: &[&str]| {
            let mut cmd = std::process::Command::new("git");
            cmd.arg("-C").arg(path).args(args);
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                cmd.creation_flags(0x08000000);
            }
            let out = cmd.output().unwrap();
            assert!(
                out.status.success(),
                "git {:?} failed: {}",
                args,
                String::from_utf8_lossy(&out.stderr)
            );
        };
        run(&["init", "--quiet"]);
        run(&[
            "-c",
            "user.name=Fixture",
            "-c",
            "user.email=fixture@example.invalid",
            "-c",
            "commit.gpgsign=false",
            "commit",
            "--quiet",
            "--allow-empty",
            "-m",
            "init",
        ]);
    }

    #[test]
    fn worktree_repository_rules_dedup_sort_cas_reset_and_other_host_preservation() {
        let root = std::env::temp_dir().join(format!(
            "codex-worktree-repo-rules-{}",
            uuid::Uuid::new_v4()
        ));
        let alpha_shared = root.join("alpha").join("shared");
        let zeta_shared = root.join("zeta").join("shared");
        let beta = root.join("beta");
        let plain = root.join("not-a-repo");
        init_git_repo(&alpha_shared);
        init_git_repo(&zeta_shared);
        init_git_repo(&beta);
        fs::create_dir_all(alpha_shared.join("nested")).unwrap();
        fs::create_dir_all(&plain).unwrap();

        let linked_wt = root.join("linked-wt");
        let mut wt_cmd = std::process::Command::new("git");
        wt_cmd
            .arg("-C")
            .arg(&alpha_shared)
            .args([
                "worktree",
                "add",
                "--quiet",
                "--detach",
                &linked_wt.to_string_lossy(),
            ]);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            wt_cmd.creation_flags(0x08000000);
        }
        assert!(wt_cmd.output().unwrap().status.success());

        let remote_entry = json!({
            "hostId": "ssh:prod",
            "commonDir": "/srv/app/.git",
            "root": "/srv/app",
            "preference": "always"
        });
        let state = crate::state::DesktopStateManager::from_state_map_for_test(
            json!({
                "unrelated-top": "keep",
                ATOMS_KEY: {
                    CREATION_PREFERENCE: "ask",
                    "sibling-atom": { "keep": true },
                    REPOSITORY_PREFERENCES: [remote_entry.clone()]
                }
            })
            .as_object()
            .unwrap()
            .clone(),
        );
        let state_path = root.join("state.json");

        let dirs = vec![
            zeta_shared.to_string_lossy().to_string(),
            alpha_shared.join("nested").to_string_lossy().to_string(),
            linked_wt.to_string_lossy().to_string(),
            alpha_shared.to_string_lossy().to_string(),
            beta.to_string_lossy().to_string(),
            plain.to_string_lossy().to_string(),
        ];

        let listed = list_repository_rules(&state, "local", &dirs).unwrap();
        assert!(listed.version.is_some());
        assert_eq!(listed.items.len(), 3, "duplicates & non-git dirs must be collapsed");
        assert_eq!(listed.items[0].name, "beta");
        assert_eq!(listed.items[1].name, "shared");
        assert_eq!(listed.items[2].name, "shared");
        assert_eq!(
            path_compare_key(&listed.items[1].root),
            path_compare_key(&alpha_shared.to_string_lossy())
        );
        assert_eq!(
            path_compare_key(&listed.items[2].root),
            path_compare_key(&zeta_shared.to_string_lossy())
        );
        assert!(listed.items.iter().all(|item| item.preference.is_none()));

        // Verify exact camelCase JSON contract
        let serialized = serde_json::to_value(&listed).unwrap();
        assert!(serialized["version"].is_string());
        assert_eq!(serialized["items"][0]["hostId"], "local");
        assert_eq!(serialized["items"][0]["name"], "beta");
        assert!(serialized["items"][0]["commonDir"].is_string());
        assert!(serialized["items"][0]["root"].is_string());
        assert_eq!(serialized["items"][0]["preference"], Value::Null);

        // Set rule for alpha_shared -> "dirty"
        let alpha_item = listed.items[1].clone();
        let after_set = set_repository_rule_at_path(
            &state,
            "local",
            &alpha_item.common_dir,
            &alpha_item.root,
            Some("dirty"),
            listed.version.as_deref(),
            Some(&dirs),
            &state_path,
        )
        .unwrap();
        assert_ne!(after_set.version, listed.version);
        assert_eq!(
            after_set.items[1].preference,
            Some(WorktreeCreationPreference::Dirty)
        );
        assert_eq!(after_set.items[0].preference, None);

        // Stale CAS version must be rejected without modifying disk
        let bytes_after_set = fs::read(&state_path).unwrap();
        assert!(set_repository_rule_at_path(
            &state,
            "local",
            &alpha_item.common_dir,
            &alpha_item.root,
            Some("never"),
            listed.version.as_deref(),
            Some(&dirs),
            &state_path,
        )
        .is_err());
        assert_eq!(fs::read(&state_path).unwrap(), bytes_after_set);

        // Validation rejections leave state & disk untouched
        assert!(set_repository_rule_at_path(
            &state,
            "local",
            &alpha_item.common_dir,
            &alpha_item.root,
            Some("sometimes"),
            after_set.version.as_deref(),
            Some(&dirs),
            &state_path,
        )
        .is_err());
        assert!(set_repository_rule_at_path(
            &state,
            "local",
            "relative/.git",
            &alpha_item.root,
            Some("always"),
            after_set.version.as_deref(),
            Some(&dirs),
            &state_path,
        )
        .is_err());
        assert!(set_repository_rule_at_path(
            &state,
            "ssh:prod",
            &alpha_item.common_dir,
            &alpha_item.root,
            Some("always"),
            after_set.version.as_deref(),
            Some(&dirs),
            &state_path,
        )
        .is_err());
        assert!(list_repository_rules(&state, "ssh:prod", &dirs).is_err());
        assert_eq!(fs::read(&state_path).unwrap(), bytes_after_set);

        // Verify disk preserved unrelated keys, scalar worktree prefs, and other-host rule
        let disk: Value = serde_json::from_slice(&bytes_after_set).unwrap();
        assert_eq!(disk["unrelated-top"], "keep");
        assert_eq!(disk[ATOMS_KEY][CREATION_PREFERENCE], "ask");
        assert_eq!(disk[ATOMS_KEY]["sibling-atom"], json!({ "keep": true }));
        let stored_rules = disk[ATOMS_KEY][REPOSITORY_PREFERENCES].as_array().unwrap();
        assert_eq!(stored_rules.len(), 2);
        assert!(stored_rules.contains(&remote_entry));

        // Reset rule (preference = None) removes local override while preserving remote rule
        let after_reset = set_repository_rule_at_path(
            &state,
            "local",
            &alpha_item.common_dir,
            &alpha_item.root,
            None,
            after_set.version.as_deref(),
            Some(&dirs),
            &state_path,
        )
        .unwrap();
        assert_eq!(after_reset.items[1].preference, None);
        let disk_after_reset: Value =
            serde_json::from_slice(&fs::read(&state_path).unwrap()).unwrap();
        assert_eq!(
            disk_after_reset[ATOMS_KEY][REPOSITORY_PREFERENCES],
            json!([remote_entry])
        );

        // Corrupt non-array container is rejected on write without clobbering
        let corrupt = crate::state::DesktopStateManager::from_state_map_for_test(
            json!({ ATOMS_KEY: { REPOSITORY_PREFERENCES: "corrupt" } })
                .as_object()
                .unwrap()
                .clone(),
        );
        let corrupt_list = list_repository_rules(&corrupt, "local", &[]).unwrap();
        assert!(corrupt_list.items.is_empty());
        assert!(set_repository_rule_at_path(
            &corrupt,
            "local",
            &alpha_item.common_dir,
            &alpha_item.root,
            Some("always"),
            corrupt_list.version.as_deref(),
            Some(&[]),
            &state_path,
        )
        .is_err());

        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn worktree_default_root_and_repository_rules_cold_restart() {
        const MARKER: &str = "CODEX_WORKTREE_REPO_RULES_FIXTURE";
        const PHASE: &str = "CODEX_WORKTREE_REPO_RULES_PHASE";
        if let Some(root) = std::env::var_os(MARKER) {
            let root = PathBuf::from(root);
            let home = root.join("home");
            assert_eq!(crate::state::codex_home_dir(), home);

            let expected_default =
                crate::state::normalize_fs_path(&home.join("worktrees").to_string_lossy());
            assert_eq!(default_root(), expected_default);
            assert!(
                !home.join("worktrees").exists(),
                "default_root() must not create the worktrees directory"
            );

            let repo_dir = root.join("repo");
            let dirs = vec![repo_dir.to_string_lossy().to_string()];
            let state = crate::state::DesktopStateManager::new();
            if std::env::var(PHASE).unwrap() == "write" {
                let initial = list_repository_rules(&state, "local", &dirs).unwrap();
                assert_eq!(initial.version, None);
                assert_eq!(initial.items.len(), 1);
                assert_eq!(initial.items[0].name, "repo");
                assert_eq!(initial.items[0].preference, None);

                let saved = set_repository_rule(
                    &state,
                    "local",
                    &initial.items[0].common_dir,
                    &initial.items[0].root,
                    Some("never"),
                    initial.version.as_deref(),
                    Some(&dirs),
                )
                .unwrap();
                assert!(saved.version.is_some());
                assert_eq!(
                    saved.items[0].preference,
                    Some(WorktreeCreationPreference::Never)
                );
            } else {
                let reopened = list_repository_rules(&state, "local", &dirs).unwrap();
                assert!(reopened.version.is_some());
                assert_eq!(reopened.items.len(), 1);
                assert_eq!(
                    reopened.items[0].preference,
                    Some(WorktreeCreationPreference::Never)
                );
                // Verify write failure preserves memory
                let state_file = crate::state::desktop_global_state_path();
                let backup = root.join("state-backup.json");
                fs::rename(&state_file, &backup).unwrap();
                fs::create_dir(&state_file).unwrap();
                assert!(set_repository_rule(
                    &state,
                    "local",
                    &reopened.items[0].common_dir,
                    &reopened.items[0].root,
                    None,
                    reopened.version.as_deref(),
                    Some(&dirs),
                )
                .is_err());
                assert_eq!(
                    list_repository_rules(&state, "local", &dirs).unwrap().version,
                    reopened.version
                );
                fs::remove_dir(&state_file).unwrap();
                fs::rename(&backup, &state_file).unwrap();
            }
            return;
        }

        let root = std::env::temp_dir().join(format!(
            "codex-worktree-repo-restart-{}",
            uuid::Uuid::new_v4()
        ));
        let home = root.join("home");
        fs::create_dir_all(&home).unwrap();
        init_git_repo(&root.join("repo"));
        for phase in ["write", "restart"] {
            let mut command = std::process::Command::new(std::env::current_exe().unwrap());
            command
                .args([
                    "--exact",
                    "worktree_preferences::tests::worktree_default_root_and_repository_rules_cold_restart",
                    "--nocapture",
                ])
                .env("CODEX_HOME", &home)
                .env(MARKER, &root)
                .env(PHASE, phase);
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                command.creation_flags(0x08000000);
            }
            let result = command.output().unwrap();
            assert!(
                result.status.success(),
                "{phase}: {}\n{}",
                String::from_utf8_lossy(&result.stdout),
                String::from_utf8_lossy(&result.stderr)
            );
        }
        fs::remove_dir_all(root).unwrap();
    }
}
