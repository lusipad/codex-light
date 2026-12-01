use super::*;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CloudConfigDeleteRequest {
    request_id: String,
    expected_identity: ServiceIdentity,
    config_id: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CloudConfigUpdateRequest {
    request_id: String,
    expected_identity: ServiceIdentity,
    config_id: String,
    draft_id: Option<String>,
    base_version_id: Option<String>,
    expected_revision: Option<u64>,
    name: Option<String>,
    description: Option<String>,
    share_settings: Option<String>,
    cwd: Option<String>,
    install_script: Option<String>,
    start_skill: Option<String>,
    network_policy: Option<Value>,
    repositories: Option<Value>,
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PersonalSecretsOperation {
    List,
    ReadValue,
    Upsert,
    Delete,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CloudPersonalSecretsRequest {
    request_id: String,
    expected_identity: ServiceIdentity,
    operation: PersonalSecretsOperation,
    namespace: Option<String>,
    cursor: Option<String>,
    id: Option<String>,
    secrets: Option<Vec<Value>>,
    ids: Option<Vec<String>>,
}

fn valid_secret_namespace(value: &str) -> bool {
    matches!(value, "sensitive" | "not_sensitive")
}

fn valid_secret_id(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 512
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"_~-".contains(&byte))
}

fn valid_env_var_id(value: &str) -> bool {
    value.starts_with("assec_") && valid_secret_id(value)
}

fn valid_key_name(value: &str) -> bool {
    let mut bytes = value.bytes();
    let Some(first) = bytes.next() else {
        return false;
    };
    value.len() <= 256
        && (first.is_ascii_alphabetic() || first == b'_')
        && bytes.all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
}

fn valid_secret_target(value: &Value) -> bool {
    let Some(obj) = value.as_object() else {
        return false;
    };
    match obj.get("type").and_then(Value::as_str) {
        Some("all_environment_configs") => obj.len() == 1,
        Some("environment_config_ids") => {
            obj.len() == 2
                && obj.get("ids").and_then(Value::as_array).is_some_and(|ids| {
                    !ids.is_empty()
                        && ids.len() <= 100
                        && ids
                            .iter()
                            .all(|id| id.as_str().is_some_and(valid_secret_id))
                })
        }
        _ => false,
    }
}

fn valid_upsert_secret(value: &Value) -> bool {
    let Some(obj) = value.as_object() else {
        return false;
    };
    if obj
        .keys()
        .any(|key| !matches!(key.as_str(), "id" | "name" | "env_var" | "target" | "value"))
    {
        return false;
    }
    if obj.get("target").is_some_and(|target| !valid_secret_target(target)) {
        return false;
    }
    if obj.get("value").is_some_and(|v| {
        v.as_str()
            .is_none_or(|s| s.is_empty() || s.len() > 64 * 1024 || s.contains('\0'))
    }) {
        return false;
    }
    if let Some(id) = obj.get("id") {
        let Some(id_str) = id.as_str() else {
            return false;
        };
        if !valid_secret_id(id_str) {
            return false;
        }
        let has_name = obj.get("name").is_some_and(|n| {
            n.as_str()
                .is_some_and(|s| !s.trim().is_empty() && s.len() <= 256 && !s.chars().any(char::is_control))
        });
        let has_value = obj.get("value").is_some();
        let env_var_ok = obj
            .get("env_var")
            .is_none_or(|v| v.as_str().is_some_and(valid_key_name));
        let target_needs_env = obj.get("target").is_none() || obj.get("env_var").is_some();
        (has_name || has_value) && env_var_ok && target_needs_env
    } else {
        obj.get("name").and_then(Value::as_str).is_some_and(valid_key_name)
            && obj
                .get("env_var")
                .and_then(Value::as_str)
                .is_some_and(valid_key_name)
            && obj.get("value").is_some()
    }
}

fn valid_network_policy_value(value: &Value) -> bool {
    let Some(obj) = value.as_object() else {
        return false;
    };
    match obj.get("type").and_then(Value::as_str) {
        Some("disabled" | "unrestricted") => obj.len() == 1,
        Some("restricted") => {
            obj.keys()
                .all(|key| matches!(key.as_str(), "type" | "presets" | "egress_rules"))
                && obj.get("presets").is_none_or(|presets| {
                    presets.as_array().is_some_and(|items| {
                        items.len() <= 1
                            && items.iter().all(|item| item.as_str() == Some("package_managers"))
                    })
                })
                && obj
                    .get("egress_rules")
                    .and_then(Value::as_array)
                    .is_some_and(|rules| {
                        rules.len() <= 256
                            && rules.iter().all(|rule| {
                                rule.as_object().is_some_and(|entry| {
                                    entry.len() == 1
                                        && entry.get("host").and_then(Value::as_str).is_some_and(
                                            |host| {
                                                !host.trim().is_empty()
                                                    && host.len() <= 253
                                                    && !host.chars().any(char::is_control)
                                            },
                                        )
                                })
                            })
                    })
        }
        _ => false,
    }
}

fn valid_repositories_value(value: &Value) -> bool {
    let Some(items) = value.as_array() else {
        return false;
    };
    let mut ids = std::collections::HashSet::new();
    items.len() <= 16
        && items.iter().all(|item| {
            item.as_object().is_some_and(|obj| {
                obj.keys()
                    .all(|key| matches!(key.as_str(), "repository_id" | "ref" | "depth"))
                    && obj
                        .get("repository_id")
                        .and_then(Value::as_str)
                        .is_some_and(|id| {
                            !id.trim().is_empty()
                                && id.len() <= 2048
                                && !id.chars().any(char::is_control)
                                && ids.insert(id.to_owned())
                        })
                    && obj
                        .get("ref")
                        .and_then(Value::as_str)
                        .is_some_and(|reference| {
                            !reference.trim().is_empty()
                                && reference.len() <= 2048
                                && !reference.chars().any(char::is_control)
                        })
                    && obj.get("depth").is_none_or(|depth| {
                        depth
                            .as_u64()
                            .is_some_and(|d| (1..=i32::MAX as u64).contains(&d))
                    })
            })
        })
}

impl CloudConfigUpdateRequest {
    fn metadata_payload(&self) -> ServiceResult<Option<Value>> {
        if self.name.is_none() && self.description.is_none() && self.share_settings.is_none() {
            return Ok(None);
        }
        let mut map = serde_json::Map::new();
        if let Some(name) = &self.name {
            let trimmed = name.trim();
            if trimmed.is_empty() || trimmed.encode_utf16().count() > 128 || trimmed.contains('\0')
            {
                return Err(failure("invalid_request", "Invalid environment name"));
            }
            map.insert("name".into(), json!(trimmed));
        }
        if let Some(description) = &self.description {
            if description.chars().count() > 512 || description.contains('\0') {
                return Err(failure("invalid_request", "Invalid environment description"));
            }
            map.insert("description".into(), json!(description));
        }
        if let Some(share) = &self.share_settings {
            if !matches!(share.as_str(), "private" | "workspace") {
                return Err(failure("invalid_request", "Invalid share_settings"));
            }
            map.insert("share_settings".into(), json!(share));
        }
        Ok(Some(Value::Object(map)))
    }

    fn config_payload(&self) -> ServiceResult<Option<Value>> {
        if self.cwd.is_none()
            && self.install_script.is_none()
            && self.start_skill.is_none()
            && self.network_policy.is_none()
            && self.repositories.is_none()
        {
            return Ok(None);
        }
        let Some(base_version_id) = self.base_version_id.as_deref() else {
            return Err(failure("invalid_request", "Missing base_version_id"));
        };
        if base_version_id.trim().is_empty()
            || base_version_id.len() > 512
            || base_version_id.chars().any(char::is_control)
        {
            return Err(failure("invalid_request", "Invalid base_version_id"));
        }
        let mut map = serde_json::Map::new();
        map.insert("base_version_id".into(), json!(base_version_id));
        if let Some(rev) = self.expected_revision {
            if rev > 9_007_199_254_740_991 {
                return Err(failure("invalid_request", "Invalid expected_revision"));
            }
            map.insert("expected_revision".into(), json!(rev));
        }
        if let Some(cwd) = &self.cwd {
            if (!cwd.is_empty() && !cwd.starts_with('/'))
                || cwd.len() > 2048
                || cwd.chars().any(char::is_control)
            {
                return Err(failure("invalid_request", "Invalid working directory"));
            }
            map.insert("cwd".into(), if cwd.is_empty() { Value::Null } else { json!(cwd) });
        }
        if let Some(script) = &self.install_script {
            if script.len() > 256 * 1024 || script.contains('\0') {
                return Err(failure("invalid_request", "Invalid install script"));
            }
            map.insert("install_script".into(), json!(script));
        }
        if let Some(skill) = &self.start_skill {
            if skill.len() > 2048 || skill.chars().any(char::is_control) {
                return Err(failure("invalid_request", "Invalid start skill"));
            }
            map.insert("start_skill".into(), json!(skill));
        }
        if let Some(policy) = &self.network_policy {
            if !valid_network_policy_value(policy) {
                return Err(failure("invalid_request", "Invalid network policy"));
            }
            map.insert("network_policy".into(), policy.clone());
        }
        if let Some(repos) = &self.repositories {
            if !valid_repositories_value(repos) {
                return Err(failure("invalid_request", "Invalid repositories"));
            }
            map.insert("repositories".into(), repos.clone());
        }
        Ok(Some(Value::Object(map)))
    }
}

impl ChatgptService {
    pub(crate) async fn cloud_delete_config<F, Fut>(
        &self,
        request: CloudConfigDeleteRequest,
        profile: CloudProfile,
        call: F,
    ) -> ServiceResult<ServiceResponse>
    where
        F: Fn(&'static str, Value) -> Fut,
        Fut: Future<Output = Result<Value, String>>,
    {
        self.cloud_delete_config_with(request, profile, call, &CurlTransport)
            .await
    }

    pub(super) async fn cloud_delete_config_with<F, Fut, T>(
        &self,
        request: CloudConfigDeleteRequest,
        profile: CloudProfile,
        call: F,
        transport: &T,
    ) -> ServiceResult<ServiceResponse>
    where
        F: Fn(&'static str, Value) -> Fut,
        Fut: Future<Output = Result<Value, String>>,
        T: Transport,
    {
        let route = resolve_cloud_route(&CloudOperation::Detail, &json!({"id": request.config_id}))?;
        validate_cloud_profile(&profile)?;
        let registration = self.register(&request.request_id)?;
        let generation = request.expected_identity.generation;
        let result = tokio::select! {
            _ = cancelled(&registration.cancelled) => Err(failure("cancelled", "Service request cancelled")),
            result = async {
                let credentials = self.cloud_credentials(generation, &call).await?;
                if credentials.identity != request.expected_identity {
                    return Err(failure("account_changed", "Authenticated identity changed"));
                }
                let mut outgoing = build_cloud_http_request(&route, &credentials, &profile);
                outgoing.method = HttpMethod::Delete;
                outgoing.headers.remove("Content-Type");
                share_network_allowed(&call, &outgoing.url).await?;
                if registration.cancelled.load(Ordering::SeqCst) || self.generation() != generation {
                    return Err(failure("cancelled", "Service request cancelled"));
                }
                let response = send_bounded(transport, outgoing, registration.cancelled.clone(), Duration::from_secs(30)).await?;
                let after = self.cloud_credentials(generation, &call).await?;
                if after.identity != request.expected_identity {
                    return Err(failure("account_changed", "Authenticated identity changed"));
                }
                if (200..300).contains(&response.status) {
                    if response.body.is_empty() {
                        return decode_response(
                            HttpResponse {
                                status: 200,
                                headers: response.headers,
                                body: br#"{"ok":true}"#.to_vec(),
                            },
                            request.request_id.clone(),
                            request.expected_identity.clone(),
                        );
                    }
                    return decode_response(response, request.request_id.clone(), request.expected_identity.clone())
                        .or_else(|_| decode_response(
                            HttpResponse {
                                status: 200,
                                headers: BTreeMap::new(),
                                body: br#"{"ok":true}"#.to_vec(),
                            },
                            request.request_id.clone(),
                            request.expected_identity.clone(),
                        ));
                }
                decode_response(response, request.request_id.clone(), request.expected_identity.clone())
            } => result,
        };
        if self.generation() != generation {
            return Err(failure("account_changed", "Authenticated identity changed"));
        }
        result
    }

    pub(crate) async fn cloud_update_config<F, Fut>(
        &self,
        request: CloudConfigUpdateRequest,
        profile: CloudProfile,
        call: F,
    ) -> ServiceResult<ServiceResponse>
    where
        F: Fn(&'static str, Value) -> Fut,
        Fut: Future<Output = Result<Value, String>>,
    {
        self.cloud_update_config_with(request, profile, call, &CurlTransport)
            .await
    }

    pub(super) async fn cloud_update_config_with<F, Fut, T>(
        &self,
        request: CloudConfigUpdateRequest,
        profile: CloudProfile,
        call: F,
        transport: &T,
    ) -> ServiceResult<ServiceResponse>
    where
        F: Fn(&'static str, Value) -> Fut,
        Fut: Future<Output = Result<Value, String>>,
        T: Transport,
    {
        let detail_route = resolve_cloud_route(&CloudOperation::Detail, &json!({"id": request.config_id}))?;
        let draft_route = match &request.draft_id {
            Some(draft_id) => resolve_cloud_route(
                &CloudOperation::Draft,
                &json!({"id": request.config_id, "draftId": draft_id}),
            )?,
            None => format!("{detail_route}/draft"),
        };
        let config_payload = request.config_payload()?;
        let metadata_payload = request.metadata_payload()?;
        if config_payload.is_none() && metadata_payload.is_none() {
            return Err(failure("invalid_request", "No cloud environment changes specified"));
        }
        validate_cloud_profile(&profile)?;
        let registration = self.register(&request.request_id)?;
        let generation = request.expected_identity.generation;
        let result = tokio::select! {
            _ = cancelled(&registration.cancelled) => Err(failure("cancelled", "Service request cancelled")),
            result = async {
                let credentials = self.cloud_credentials(generation, &call).await?;
                if credentials.identity != request.expected_identity {
                    return Err(failure("account_changed", "Authenticated identity changed"));
                }
                if let Some(payload) = config_payload {
                    let mut patch = build_cloud_http_request(&draft_route, &credentials, &profile);
                    patch.method = HttpMethod::Patch;
                    patch.body = serde_json::to_vec(&payload)
                        .map_err(|_| failure("invalid_request", "Invalid environment configuration payload"))?;
                    share_network_allowed(&call, &patch.url).await?;
                    let response = send_bounded(transport, patch, registration.cancelled.clone(), Duration::from_secs(30)).await?;
                    let _ = decode_response(response, request.request_id.clone(), request.expected_identity.clone())?;
                }
                if let Some(payload) = metadata_payload {
                    let mut patch = build_cloud_http_request(&detail_route, &credentials, &profile);
                    patch.method = HttpMethod::Patch;
                    patch.body = serde_json::to_vec(&payload)
                        .map_err(|_| failure("invalid_request", "Invalid environment metadata payload"))?;
                    share_network_allowed(&call, &patch.url).await?;
                    let response = send_bounded(transport, patch, registration.cancelled.clone(), Duration::from_secs(30)).await?;
                    let _ = decode_response(response, request.request_id.clone(), request.expected_identity.clone())?;
                }
                let after = self.cloud_credentials(generation, &call).await?;
                if after.identity != request.expected_identity {
                    return Err(failure("account_changed", "Authenticated identity changed"));
                }
                let read = build_cloud_http_request(&detail_route, &after, &profile);
                share_network_allowed(&call, &read.url).await?;
                let response = send_bounded(transport, read, registration.cancelled.clone(), Duration::from_secs(30)).await?;
                let final_creds = self.cloud_credentials(generation, &call).await?;
                if final_creds.identity != request.expected_identity {
                    return Err(failure("account_changed", "Authenticated identity changed"));
                }
                decode_response(response, request.request_id.clone(), request.expected_identity.clone())
            } => result,
        };
        if self.generation() != generation {
            return Err(failure("account_changed", "Authenticated identity changed"));
        }
        result
    }

    pub(crate) async fn cloud_personal_secrets<F, Fut>(
        &self,
        request: CloudPersonalSecretsRequest,
        profile: CloudProfile,
        call: F,
    ) -> ServiceResult<ServiceResponse>
    where
        F: Fn(&'static str, Value) -> Fut,
        Fut: Future<Output = Result<Value, String>>,
    {
        self.cloud_personal_secrets_with(request, profile, call, &CurlTransport)
            .await
    }

    pub(super) async fn cloud_personal_secrets_with<F, Fut, T>(
        &self,
        request: CloudPersonalSecretsRequest,
        profile: CloudProfile,
        call: F,
        transport: &T,
    ) -> ServiceResult<ServiceResponse>
    where
        F: Fn(&'static str, Value) -> Fut,
        Fut: Future<Output = Result<Value, String>>,
        T: Transport,
    {
        validate_cloud_profile(&profile)?;
        if let Some(ns) = request.namespace.as_deref() {
            if !valid_secret_namespace(ns) {
                return Err(failure("invalid_request", "Invalid personal vault namespace"));
            }
        }
        let (method, route, body_bytes): (HttpMethod, String, Vec<u8>) = match request.operation {
            PersonalSecretsOperation::List => {
                if request.id.is_some() || request.secrets.is_some() || request.ids.is_some() {
                    return Err(failure("invalid_request", "Unexpected parameters for list"));
                }
                let mut url = tauri::Url::parse("https://codex-cloud-backend.chatgpt.com/v1/personal-secrets")
                    .map_err(|_| failure("internal", "Invalid fixed personal secrets route"))?;
                if let Some(cursor) = request.cursor.as_deref() {
                    if cursor.is_empty() || cursor.len() > 2048 || cursor.chars().any(char::is_control) {
                        return Err(failure("invalid_request", "Invalid personal vault cursor"));
                    }
                    url.query_pairs_mut().append_pair("cursor", cursor);
                }
                if let Some(ns) = request.namespace.as_deref() {
                    url.query_pairs_mut().append_pair("namespace", ns);
                }
                let route = match url.query() {
                    Some(query) if !query.is_empty() => format!("{}?{}", url.path(), query),
                    _ => url.path().to_owned(),
                };
                (HttpMethod::Get, route, Vec::new())
            }
            PersonalSecretsOperation::ReadValue => {
                if request.cursor.is_some() || request.secrets.is_some() || request.ids.is_some() {
                    return Err(failure("invalid_request", "Unexpected parameters for read_value"));
                }
                let Some(id) = request.id.as_deref() else {
                    return Err(failure("invalid_request", "Missing personal environment variable id"));
                };
                if !valid_env_var_id(id) {
                    return Err(failure("invalid_request", "Invalid personal environment variable id"));
                }
                let encoded = encode_segment(id)?;
                (
                    HttpMethod::Get,
                    format!("/v1/personal-environment-variables/{encoded}/value"),
                    Vec::new(),
                )
            }
            PersonalSecretsOperation::Upsert => {
                if request.cursor.is_some() || request.id.is_some() || request.ids.is_some() {
                    return Err(failure("invalid_request", "Unexpected parameters for upsert"));
                }
                let Some(secrets) = request.secrets.as_ref().filter(|items| !items.is_empty() && items.len() <= 100) else {
                    return Err(failure("invalid_request", "Missing personal vault secrets"));
                };
                if !secrets.iter().all(valid_upsert_secret) {
                    return Err(failure("invalid_request", "Invalid personal vault secret entry"));
                }
                let mut payload = serde_json::Map::new();
                if let Some(ns) = request.namespace.as_deref() {
                    payload.insert("namespace".into(), json!(ns));
                }
                payload.insert("secrets".into(), Value::Array(secrets.clone()));
                let encoded = serde_json::to_vec(&Value::Object(payload))
                    .map_err(|_| failure("invalid_request", "Invalid personal vault payload"))?;
                (HttpMethod::Post, "/v1/personal-secrets".into(), encoded)
            }
            PersonalSecretsOperation::Delete => {
                if request.cursor.is_some() || request.id.is_some() || request.secrets.is_some() {
                    return Err(failure("invalid_request", "Unexpected parameters for delete"));
                }
                let Some(ids) = request.ids.as_ref().filter(|items| !items.is_empty() && items.len() <= 100) else {
                    return Err(failure("invalid_request", "Missing personal vault secret ids"));
                };
                if !ids.iter().all(|id| valid_secret_id(id)) {
                    return Err(failure("invalid_request", "Invalid personal vault secret id"));
                }
                let mut payload = serde_json::Map::new();
                if let Some(ns) = request.namespace.as_deref() {
                    payload.insert("namespace".into(), json!(ns));
                }
                payload.insert("ids".into(), json!(ids));
                let encoded = serde_json::to_vec(&Value::Object(payload))
                    .map_err(|_| failure("invalid_request", "Invalid personal vault delete payload"))?;
                (HttpMethod::Delete, "/v1/personal-secrets".into(), encoded)
            }
        };

        let registration = self.register(&request.request_id)?;
        let generation = request.expected_identity.generation;
        let result = tokio::select! {
            _ = cancelled(&registration.cancelled) => Err(failure("cancelled", "Service request cancelled")),
            result = async {
                let credentials = self.cloud_credentials(generation, &call).await?;
                if credentials.identity != request.expected_identity {
                    return Err(failure("account_changed", "Authenticated identity changed"));
                }
                let mut outgoing = build_cloud_http_request(&route, &credentials, &profile);
                outgoing.method = method;
                outgoing.body = body_bytes;
                if outgoing.body.is_empty() && matches!(method, HttpMethod::Get | HttpMethod::Delete) {
                    outgoing.headers.remove("Content-Type");
                }
                share_network_allowed(&call, &outgoing.url).await?;
                if registration.cancelled.load(Ordering::SeqCst) || self.generation() != generation {
                    return Err(failure("cancelled", "Service request cancelled"));
                }
                let response = send_bounded(transport, outgoing, registration.cancelled.clone(), Duration::from_secs(30)).await?;
                let after = self.cloud_credentials(generation, &call).await?;
                if after.identity != request.expected_identity {
                    return Err(failure("account_changed", "Authenticated identity changed"));
                }
                decode_response(response, request.request_id.clone(), request.expected_identity.clone())
            } => result,
        };
        if self.generation() != generation {
            return Err(failure("account_changed", "Authenticated identity changed"));
        }
        result
    }
}
