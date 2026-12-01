//! Official 26.1120 Profile read routes, mutations, and multipart photo upload.
use super::*;

pub(super) const MAX_PROFILE_PHOTO_BYTES: usize = 5 * 1024 * 1024;
pub(super) const MAX_PROFILE_PHOTO_MULTIPART: usize = MAX_PROFILE_PHOTO_BYTES + 16 * 1024;
const MAX_PROFILE_PINS: usize = 50;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProfilePhotoUploadRequest {
    pub request_id: String,
    pub expected_identity: ServiceIdentity,
    pub profile: ServiceProfile,
    pub filename: String,
    pub mime_type: String,
    pub bytes_base64: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfilePhotoUploadResponse {
    pub request_id: String,
    pub identity: ServiceIdentity,
    pub asset_pointer: String,
}

pub(super) fn profile_page_route(params: &Value) -> ServiceResult<String> {
    let params = params
        .as_object()
        .ok_or_else(|| failure("invalid_request", "Profile page parameters must be an object"))?;
    for key in params.keys() {
        if !matches!(key.as_str(), "include_search_visibility" | "metadata_only") {
            return Err(failure("invalid_request", "Unsupported profile page parameter"));
        }
    }
    let include_search_visibility = match params.get("include_search_visibility") {
        None => true,
        Some(value) => value
            .as_bool()
            .ok_or_else(|| failure("invalid_request", "Invalid include_search_visibility value"))?,
    };
    let metadata_only = match params.get("metadata_only") {
        None => None,
        Some(value) => Some(
            value
                .as_bool()
                .ok_or_else(|| failure("invalid_request", "Invalid metadata_only value"))?,
        ),
    };
    let mut url = tauri::Url::parse("https://chatgpt.com/backend-api/profiles/me/page")
        .map_err(|_| failure("invalid_request", "Invalid profile page route"))?;
    url.query_pairs_mut().append_pair(
        "include_search_visibility",
        if include_search_visibility { "true" } else { "false" },
    );
    if let Some(metadata_only) = metadata_only {
        url.query_pairs_mut().append_pair(
            "metadata_only",
            if metadata_only { "true" } else { "false" },
        );
    }
    Ok(format!("{}?{}", url.path(), url.query().unwrap()))
}

fn parse_pin_kinds(value: Option<&Value>) -> ServiceResult<Vec<&'static str>> {
    let Some(value) = value.filter(|value| !value.is_null()) else {
        return Ok(vec!["site", "skill"]);
    };
    let items = value
        .as_array()
        .filter(|items| !items.is_empty() && items.len() <= 2)
        .ok_or_else(|| failure("invalid_request", "Invalid profile pin_kinds parameter"))?;
    let mut kinds = Vec::with_capacity(items.len());
    for item in items {
        let kind = match item.as_str() {
            Some("site") => "site",
            Some("skill") => "skill",
            _ => return Err(failure("invalid_request", "Unsupported profile pin kind")),
        };
        if kinds.contains(&kind) {
            return Err(failure("invalid_request", "Duplicate profile pin kind"));
        }
        kinds.push(kind);
    }
    Ok(kinds)
}

pub(super) fn profile_pins_v2_route(params: &Value) -> ServiceResult<String> {
    let params = params
        .as_object()
        .ok_or_else(|| failure("invalid_request", "Profile pins parameters must be an object"))?;
    if params.keys().any(|key| key != "pin_kinds") {
        return Err(failure("invalid_request", "Unsupported profile pins parameter"));
    }
    let pin_kinds = parse_pin_kinds(params.get("pin_kinds"))?;
    let mut url = tauri::Url::parse("https://chatgpt.com/backend-api/profiles/v2/me/page/pins")
        .map_err(|_| failure("invalid_request", "Invalid profile pins route"))?;
    for kind in pin_kinds {
        url.query_pairs_mut().append_pair("pin_kinds", kind);
    }
    Ok(format!("{}?{}", url.path(), url.query().unwrap()))
}

pub(super) fn profile_pin_options_v2_route(params: &Value) -> ServiceResult<String> {
    let params = params
        .as_object()
        .ok_or_else(|| failure("invalid_request", "Profile pin options parameters must be an object"))?;
    for key in params.keys() {
        if !matches!(key.as_str(), "kind" | "pin_kinds" | "limit" | "cursor") {
            return Err(failure("invalid_request", "Unsupported profile pin options parameter"));
        }
    }
    let kind = match params.get("kind").and_then(Value::as_str) {
        Some("site") => "site",
        Some("skill") => "skill",
        _ => return Err(failure("invalid_request", "Profile pin options require kind site or skill")),
    };
    let pin_kinds = parse_pin_kinds(params.get("pin_kinds"))?;
    let limit = match params.get("limit") {
        None | Some(Value::Null) => None,
        Some(value) => Some(
            value
                .as_u64()
                .filter(|limit| *limit > 0 && *limit <= 100)
                .ok_or_else(|| failure("invalid_request", "Invalid profile pin options limit"))?,
        ),
    };
    let cursor = match params.get("cursor") {
        None | Some(Value::Null) => None,
        Some(Value::String(value)) if value.is_empty() => None,
        Some(Value::String(value))
            if value.len() <= 2048 && !value.chars().any(char::is_control) =>
        {
            Some(value.as_str())
        }
        _ => return Err(failure("invalid_request", "Invalid profile pin options cursor")),
    };
    let mut url =
        tauri::Url::parse("https://chatgpt.com/backend-api/profiles/v2/me/page/pin_options")
            .map_err(|_| failure("invalid_request", "Invalid profile pin options route"))?;
    url.query_pairs_mut().append_pair("kind", kind);
    for pin_kind in pin_kinds {
        url.query_pairs_mut().append_pair("pin_kinds", pin_kind);
    }
    if let Some(limit) = limit {
        url.query_pairs_mut().append_pair("limit", &limit.to_string());
    }
    if let Some(cursor) = cursor {
        url.query_pairs_mut().append_pair("cursor", cursor);
    }
    Ok(format!("{}?{}", url.path(), url.query().unwrap()))
}

pub(super) fn profile_pins_legacy_route(params: &Value) -> ServiceResult<String> {
    let params = params
        .as_object()
        .ok_or_else(|| failure("invalid_request", "Profile pins parameters must be an object"))?;
    if !params.is_empty() {
        return Err(failure("invalid_request", "Legacy profile pins does not accept parameters"));
    }
    Ok("/backend-api/profiles/me/page/pins".into())
}

fn valid_page_version_value(value: &Value) -> bool {
    value.is_null()
        || value.as_i64().is_some_and(|version| version >= 0)
        || value.as_u64().is_some()
        || value
            .as_str()
            .is_some_and(|version| !version.is_empty() && version.len() <= 256 && !version.chars().any(char::is_control))
}

pub(super) fn validate_profile_pins_response(body: &Value) -> ServiceResult<()> {
    let object = body
        .as_object()
        .ok_or_else(|| failure("invalid_response", "Invalid profile pins response"))?;
    let items = object
        .get("items")
        .and_then(Value::as_array)
        .ok_or_else(|| failure("invalid_response", "Profile pins items are missing or invalid"))?;
    if items.iter().any(|item| !item.is_object()) {
        return Err(failure("invalid_response", "Invalid profile pin entry"));
    }
    if object
        .get("max_pins")
        .is_some_and(|value| !value.is_null() && value.as_u64().is_none())
    {
        return Err(failure("invalid_response", "Invalid profile pins max_pins"));
    }
    if object
        .get("page_version")
        .is_some_and(|value| !valid_page_version_value(value))
    {
        return Err(failure("invalid_response", "Invalid profile pins page_version"));
    }
    Ok(())
}

pub(super) fn validate_profile_pin_options_response(body: &Value) -> ServiceResult<()> {
    let object = body
        .as_object()
        .ok_or_else(|| failure("invalid_response", "Invalid profile pin options response"))?;
    let items = object
        .get("items")
        .and_then(Value::as_array)
        .ok_or_else(|| failure("invalid_response", "Profile pin options items are missing or invalid"))?;
    if items.iter().any(|item| !item.is_object()) {
        return Err(failure("invalid_response", "Invalid profile pin option entry"));
    }
    if object
        .get("next_cursor")
        .is_some_and(|value| !value.is_null() && !value.is_string())
    {
        return Err(failure("invalid_response", "Invalid profile pin options cursor"));
    }
    if object.get("pinned_ids").is_some_and(|value| {
        !value.is_null()
            && !value
                .as_array()
                .is_some_and(|ids| ids.iter().all(Value::is_string))
    }) {
        return Err(failure("invalid_response", "Invalid profile pin options pinned_ids"));
    }
    if object
        .get("max_pins")
        .is_some_and(|value| !value.is_null() && value.as_u64().is_none())
    {
        return Err(failure("invalid_response", "Invalid profile pin options max_pins"));
    }
    if object
        .get("page_version")
        .is_some_and(|value| !valid_page_version_value(value))
    {
        return Err(failure("invalid_response", "Invalid profile pin options page_version"));
    }
    Ok(())
}

pub(super) fn valid_photo_frame_style(value: &str) -> bool {
    matches!(
        value,
        "circle" | "scalloped_circle" | "rounded_square" | "oval" | "scalloped_oval"
    )
}

pub(super) fn valid_profile_asset_pointer(value: &str) -> bool {
    if value.is_empty()
        || value.len() > 512
        || value.chars().any(|ch| ch.is_control() || ch.is_whitespace())
    {
        return false;
    }
    let Some(id) = value
        .strip_prefix("file-service://")
        .or_else(|| value.strip_prefix("sediment://"))
    else {
        return false;
    };
    !id.is_empty()
        && id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"-_.".contains(&byte))
}

pub(super) fn valid_profile_visibility(value: &str) -> bool {
    matches!(value, "private" | "public" | "public_searchable")
}

pub(super) fn profile_visibility_params(params: &Value) -> ServiceResult<Value> {
    let object = params
        .as_object()
        .ok_or_else(|| failure("invalid_request", "Profile visibility parameters must be an object"))?;
    if object.len() != 1 || !object.contains_key("profile_visibility") {
        return Err(failure("invalid_request", "Unsupported profile visibility parameters"));
    }
    let visibility = object["profile_visibility"]
        .as_str()
        .filter(|value| valid_profile_visibility(value))
        .ok_or_else(|| failure("invalid_request", "Unsupported profile visibility value"))?;
    Ok(json!({ "profile_visibility": visibility }))
}

pub(super) fn profile_display_settings_params(params: &Value) -> ServiceResult<Value> {
    let object = params
        .as_object()
        .ok_or_else(|| failure("invalid_request", "Profile display settings parameters must be an object"))?;
    if object.len() != 1 || !object.contains_key("display_settings") {
        return Err(failure("invalid_request", "Unsupported profile display settings parameters"));
    }
    let settings = object["display_settings"]
        .as_object()
        .filter(|settings| !settings.is_empty())
        .ok_or_else(|| failure("invalid_request", "Profile display_settings must be a non-empty object"))?;
    const ALLOWED_KEYS: &[&str] = &[
        "show_usage_stats_section",
        "show_activity_graph_section",
        "show_insights_section",
        "show_top_plugins_section",
        "show_site_artifacts_section",
    ];
    let mut normalized = serde_json::Map::new();
    for (key, value) in settings {
        if !ALLOWED_KEYS.contains(&key.as_str()) {
            return Err(failure("invalid_request", "Unsupported profile display setting key"));
        }
        let flag = value
            .as_bool()
            .ok_or_else(|| failure("invalid_request", "Profile display setting values must be booleans"))?;
        normalized.insert(key.clone(), Value::Bool(flag));
    }
    Ok(json!({ "display_settings": normalized }))
}

fn valid_profile_pin_id(id: &str) -> bool {
    if id.is_empty()
        || id.len() > 1024
        || id.chars().any(|ch| ch.is_control() || ch.is_whitespace())
    {
        return false;
    }
    let Some((kind, encoded)) = id.split_once(':') else {
        return false;
    };
    matches!(kind, "site" | "skill")
        && !encoded.is_empty()
        && encoded
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"+/=_-".contains(&byte))
}

pub(super) fn profile_pins_params(params: &Value) -> ServiceResult<Value> {
    let object = params
        .as_object()
        .ok_or_else(|| failure("invalid_request", "Profile pins parameters must be an object"))?;
    if !object.contains_key("pins")
        || object
            .keys()
            .any(|key| !matches!(key.as_str(), "pins" | "expected_version"))
    {
        return Err(failure("invalid_request", "Unsupported profile pins parameters"));
    }
    let pins = object["pins"]
        .as_array()
        .filter(|pins| pins.len() <= MAX_PROFILE_PINS)
        .ok_or_else(|| failure("invalid_request", "Profile pins list is missing or exceeds limit"))?;
    let mut seen_ids = std::collections::HashSet::new();
    let mut normalized_pins = Vec::with_capacity(pins.len());
    for pin in pins {
        let pin_obj = pin
            .as_object()
            .ok_or_else(|| failure("invalid_request", "Each profile pin must be an object"))?;
        if !pin_obj.contains_key("id")
            || pin_obj
                .keys()
                .any(|key| !matches!(key.as_str(), "id" | "sharing_target"))
        {
            return Err(failure("invalid_request", "Unsupported profile pin fields"));
        }
        let id = pin_obj["id"]
            .as_str()
            .filter(|id| valid_profile_pin_id(id))
            .ok_or_else(|| failure("invalid_request", "Invalid profile pin identifier"))?;
        if !seen_ids.insert(id.to_owned()) {
            return Err(failure("invalid_request", "Duplicate profile pin identifier"));
        }
        let mut entry = serde_json::Map::new();
        entry.insert("id".into(), json!(id));
        match pin_obj.get("sharing_target") {
            None | Some(Value::Null) => {}
            Some(Value::String(target))
                if matches!(
                    target.as_str(),
                    "public" | "workspace" | "workspace_all" | "anyone_with_link"
                ) =>
            {
                entry.insert("sharing_target".into(), json!(target));
            }
            _ => return Err(failure("invalid_request", "Unsupported profile pin sharing_target")),
        }
        normalized_pins.push(Value::Object(entry));
    }
    let expected_version = match object.get("expected_version") {
        None | Some(Value::Null) => Value::Null,
        Some(value) if valid_page_version_value(value) => value.clone(),
        _ => return Err(failure("invalid_request", "Invalid profile expected_version")),
    };
    Ok(json!({
        "pins": normalized_pins,
        "expected_version": expected_version,
    }))
}

/// Official `eU` consumes `{ error }` or `{ detail: { type | error_code } }` without exposing raw messages.
pub(super) fn profile_pin_error(response: &HttpResponse) -> Option<ServiceError> {
    if (200..300).contains(&response.status) {
        return None;
    }
    let body: Value = serde_json::from_slice(&response.body).ok()?;
    let kind = body
        .get("error")
        .and_then(Value::as_str)
        .or_else(|| body.pointer("/detail/type").and_then(Value::as_str))
        .or_else(|| body.pointer("/detail/error_code").and_then(Value::as_str))
        .or_else(|| body.pointer("/error/code").and_then(Value::as_str))?;
    let (code, message) = match kind {
        "profile_pin_limit_reached" => (
            "profile_pin_limit_reached",
            "Selected items exceed the maximum number of profile pins",
        ),
        "profile_pin_sharing_failed" => (
            "profile_pin_sharing_failed",
            "Some selected items could not be shared for the profile showcase",
        ),
        "profile_page_update_conflict" => (
            "profile_page_update_conflict",
            "Profile page was updated elsewhere; reload before saving",
        ),
        _ => return None,
    };
    Some(ServiceError {
        code,
        message,
        status: Some(response.status),
    })
}

pub(super) fn profile_photo_readback_confirmed(
    before: &Value,
    body: &Value,
    readback: &Value,
) -> bool {
    let Some(after_url) = readback
        .pointer("/profile_details/profile_picture_url")
        .and_then(Value::as_str)
        .filter(|url| !url.trim().is_empty())
    else {
        return false;
    };
    if let Some(body_url) = body
        .get("profile_picture_url")
        .or_else(|| body.pointer("/profile_details/profile_picture_url"))
        .and_then(Value::as_str)
        .filter(|url| !url.trim().is_empty())
    {
        return after_url == body_url;
    }
    let before_url = before
        .pointer("/profile_details/profile_picture_url")
        .and_then(Value::as_str)
        .filter(|url| !url.trim().is_empty());
    before_url != Some(after_url)
}

pub(super) fn profile_pins_readback_matches(sent_pins: &[Value], readback: &Value) -> bool {
    if validate_profile_pins_response(readback).is_err() {
        return false;
    }
    let Some(items) = readback.get("items").and_then(Value::as_array) else {
        return false;
    };
    if items.len() != sent_pins.len() {
        return false;
    }
    sent_pins.iter().zip(items.iter()).all(|(sent, actual)| {
        let Some(expected_id) = sent.get("id").and_then(Value::as_str) else {
            return false;
        };
        if actual.get("id").and_then(Value::as_str) == Some(expected_id) {
            return true;
        }
        match (
            actual.get("kind").and_then(Value::as_str),
            actual.get("artifact_id").and_then(Value::as_str),
        ) {
            (Some(kind), Some(artifact_id)) => {
                let encoded =
                    base64::engine::general_purpose::STANDARD.encode(artifact_id.as_bytes());
                format!("{kind}:{encoded}") == expected_id
            }
            _ => false,
        }
    })
}

fn sanitize_photo_filename(filename: &str, mime_type: &str) -> String {
    let fallback = match mime_type {
        "image/png" => "profile-photo.png",
        "image/webp" => "profile-photo.webp",
        _ => "profile-photo.jpg",
    };
    let cleaned: String = filename
        .trim()
        .chars()
        .filter(|ch| !ch.is_control() && !matches!(ch, '"' | '\\' | '/'))
        .take(128)
        .collect();
    let cleaned = cleaned.trim();
    if cleaned.is_empty() {
        fallback.to_owned()
    } else {
        cleaned.to_owned()
    }
}

fn image_magic_matches(mime_type: &str, bytes: &[u8]) -> bool {
    match mime_type {
        "image/png" => bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]),
        "image/jpeg" => bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF,
        "image/webp" => {
            bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP"
        }
        _ => false,
    }
}

fn validate_and_encode_profile_photo(
    filename: &str,
    mime_type: &str,
    bytes_base64: &str,
) -> ServiceResult<(String, Vec<u8>)> {
    if !matches!(mime_type, "image/jpeg" | "image/png" | "image/webp") {
        return Err(failure(
            "invalid_request",
            "Profile photo must be PNG, JPEG, or WebP",
        ));
    }
    let max_b64 = (MAX_PROFILE_PHOTO_BYTES + 2) / 3 * 4;
    if bytes_base64.is_empty()
        || bytes_base64.len() > max_b64
        || bytes_base64
            .chars()
            .any(|ch| ch.is_control() || ch.is_whitespace())
    {
        return Err(failure(
            "invalid_request",
            "Profile photo payload is empty, invalid, or exceeds size limit",
        ));
    }
    let raw = base64::engine::general_purpose::STANDARD
        .decode(bytes_base64)
        .map_err(|_| failure("invalid_request", "Profile photo base64 encoding is invalid"))?;
    if raw.is_empty() || raw.len() > MAX_PROFILE_PHOTO_BYTES {
        return Err(failure(
            "invalid_request",
            "Profile photo exceeds the 5 MiB limit",
        ));
    }
    if !image_magic_matches(mime_type, &raw) {
        return Err(failure(
            "invalid_request",
            "Profile photo bytes do not match the declared image format",
        ));
    }
    let safe_name = sanitize_photo_filename(filename, mime_type);
    let mut boundary = format!("----codex-upload-{}", uuid::Uuid::new_v4().simple());
    while raw
        .windows(boundary.len())
        .any(|window| window == boundary.as_bytes())
    {
        boundary = format!("----codex-upload-{}", uuid::Uuid::new_v4().simple());
    }
    let mut body = Vec::with_capacity(raw.len() + 256);
    body.extend_from_slice(
        format!(
            "--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{safe_name}\"\r\nContent-Type: {mime_type}\r\n\r\n"
        )
        .as_bytes(),
    );
    body.extend_from_slice(&raw);
    body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
    if body.len() > MAX_PROFILE_PHOTO_MULTIPART {
        return Err(failure(
            "invalid_request",
            "Profile photo multipart body exceeded transport limit",
        ));
    }
    Ok((format!("multipart/form-data; boundary={boundary}"), body))
}

impl ChatgptService {
    pub async fn profile_photo_upload<F, Fut>(
        &self,
        request: ProfilePhotoUploadRequest,
        call: F,
    ) -> ServiceResult<ProfilePhotoUploadResponse>
    where
        F: Fn(&'static str, Value) -> Fut,
        Fut: Future<Output = Result<Value, String>>,
    {
        self.profile_photo_upload_with(request, call, &CurlTransport)
            .await
    }

    pub(super) async fn profile_photo_upload_with<F, Fut, T>(
        &self,
        request: ProfilePhotoUploadRequest,
        call: F,
        transport: &T,
    ) -> ServiceResult<ProfilePhotoUploadResponse>
    where
        F: Fn(&'static str, Value) -> Fut,
        Fut: Future<Output = Result<Value, String>>,
        T: Transport,
    {
        let (content_type, multipart_body) = validate_and_encode_profile_photo(
            &request.filename,
            &request.mime_type,
            &request.bytes_base64,
        )?;
        let registration = self.register(&request.request_id)?;
        let identity = &request.expected_identity;
        self.check_share_current(identity, &registration)?;
        let result = tokio::select! {
            _ = cancelled(&registration.cancelled) => Err(failure("cancelled", "Service request cancelled")),
            result = async {
                let mut session = self.session.lock().await;
                self.check_share_current(identity, &registration)?;
                self.prepare(&mut session, identity.generation, &call, false).await?;
                for attempt in 0..2 {
                    self.check_share_current(identity, &registration)?;
                    let credentials = session.credentials.as_ref().unwrap();
                    if &credentials.identity != identity {
                        return Err(failure("account_changed", "Authenticated identity changed"));
                    }
                    let integrity = session.integrity.clone();
                    let mut outgoing = build_http_request(
                        "/backend-api/wham/profiles/me/photo",
                        credentials,
                        integrity.as_deref(),
                        &request.profile,
                    )?;
                    outgoing.method = HttpMethod::Post;
                    outgoing.headers.insert("Content-Type".into(), content_type.clone());
                    outgoing.body = multipart_body.clone();
                    share_network_allowed(&call, &outgoing.url).await?;
                    self.check_share_current(identity, &registration)?;
                    let response = tokio::time::timeout(
                        Duration::from_secs(60),
                        transport.send_profile_photo(outgoing, registration.cancelled.clone()),
                    )
                    .await
                    .unwrap_or_else(|_| Err(failure("timeout", "ChatGPT service request timed out")))?;
                    self.check_share_current(identity, &registration)?;
                    apply_integrity(
                        &mut session.integrity,
                        integrity.as_deref(),
                        response.headers.get("x-oai-is-update"),
                    );
                    if account_instructions_ip_denied(&response) {
                        return Err(ServiceError {
                            code: "ip_not_authorized",
                            message: "Current IP address is not authorized for this workspace",
                            status: Some(401),
                        });
                    }
                    if response.status == 401 && attempt == 0 {
                        self.prepare(&mut session, identity.generation, &call, true).await?;
                        continue;
                    }
                    if let Some(error) = profile_moderation_error(&response) {
                        return Err(error);
                    }
                    return Ok(decode_response(response, registration.id.clone(), identity.clone())?.body);
                }
                unreachable!()
            } => result,
        };
        self.check_share_current(identity, &registration)?;
        let body = result?;
        let asset_pointer = body
            .get("asset_pointer")
            .and_then(Value::as_str)
            .filter(|pointer| valid_profile_asset_pointer(pointer))
            .ok_or_else(|| {
                failure(
                    "invalid_response",
                    "Profile photo upload response did not return a valid asset pointer",
                )
            })?
            .to_owned();
        Ok(ProfilePhotoUploadResponse {
            request_id: request.request_id,
            identity: identity.clone(),
            asset_pointer,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_identity() -> ServiceIdentity {
        ServiceIdentity {
            account_id: "account-fixture".into(),
            user_id: "user-fixture".into(),
            generation: 0,
        }
    }

    fn test_profile() -> ServiceProfile {
        ServiceProfile {
            language: "zh-CN".into(),
            device_id: "device-fixture".into(),
            user_agent: "Mozilla/5.0 Chrome/140.0.0.0".into(),
            user_agent_client_hints: "\"Chromium\";v=\"140\"".into(),
            platform_client_hint: "\"Windows\"".into(),
        }
    }

    fn test_read_request(id: &str, operation: ServiceOperation, params: Value) -> ServiceRequest {
        ServiceRequest {
            request_id: id.into(),
            operation,
            params,
            expected_identity: test_identity(),
            profile: test_profile(),
        }
    }

    fn test_mutation_request(operation: ProfileMutationOperation, params: Value) -> ProfileMutationRequest {
        ProfileMutationRequest {
            request_id: "profile-manage-fixture".into(),
            expected_identity: test_identity(),
            profile: test_profile(),
            operation,
            params,
        }
    }

    fn test_jwt(account_id: &str, user_id: &str) -> String {
        let payload = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(
            serde_json::to_vec(&json!({
                "exp": 4_102_444_800u64,
                "https://api.openai.com/auth": {
                    "chatgpt_account_id": account_id,
                    "user_id": user_id,
                    "chatgpt_account_is_fedramp": false,
                }
            }))
            .unwrap(),
        );
        format!("fixture.{payload}.signature")
    }

    fn test_rpc(method: &'static str, _params: Value) -> std::future::Ready<Result<Value, String>> {
        match method {
            "getAuthStatus" => std::future::ready(Ok(json!({
                "authMethod": "chatgpt",
                "authToken": test_jwt("account-fixture", "user-fixture"),
            }))),
            "account/read" => std::future::ready(Ok(json!({
                "account": { "type": "chatgpt" },
                "workspaceRouting": {
                    "backendOrigin": "https://chatgpt.com",
                    "chatgptAccountId": "account-fixture",
                    "accountRoutingOverride": "NO_CONSTRAINT",
                }
            }))),
            "config/read" => std::future::ready(Ok(json!({ "config": {} }))),
            "configRequirements/read" => std::future::ready(Ok(json!({ "requirements": null }))),
            other => std::future::ready(Err(format!("unexpected rpc {other}"))),
        }
    }

    struct QueuedTransport {
        requests: Mutex<Vec<HttpRequest>>,
        responses: Mutex<VecDeque<ServiceResult<HttpResponse>>>,
        delay_ms: u64,
    }

    impl QueuedTransport {
        fn json_responses(entries: &[(u16, Value)]) -> Self {
            let responses = entries
                .iter()
                .map(|(status, body)| {
                    Ok(HttpResponse {
                        status: *status,
                        headers: BTreeMap::new(),
                        body: serde_json::to_vec(body).unwrap(),
                    })
                })
                .collect();
            Self {
                requests: Mutex::new(Vec::new()),
                responses: Mutex::new(responses),
                delay_ms: 0,
            }
        }
    }

    impl Transport for QueuedTransport {
        fn send(&self, request: HttpRequest, _cancel: Arc<AtomicBool>) -> TransportFuture<'_> {
            self.requests.lock().unwrap().push(request);
            let next = self
                .responses
                .lock()
                .unwrap()
                .pop_front()
                .expect("unexpected extra HTTP request");
            let delay = self.delay_ms;
            Box::pin(async move {
                if delay > 0 {
                    tokio::time::sleep(Duration::from_millis(delay)).await;
                }
                next
            })
        }
    }

    fn minimal_png_bytes() -> Vec<u8> {
        vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0]
    }

    fn minimal_jpeg_bytes() -> Vec<u8> {
        vec![0xFF, 0xD8, 0xFF, 0xE0, 0, 16, b'J', b'F', b'I', b'F', 0, 1]
    }

    fn minimal_webp_bytes() -> Vec<u8> {
        b"RIFF\x10\x00\x00\x00WEBPVP8 \x04\x00\x00\x00".to_vec()
    }

    #[test]
    fn profile_read_routes_default_and_validate_parameters() {
        assert_eq!(
            profile_page_route(&json!({})).unwrap(),
            "/backend-api/profiles/me/page?include_search_visibility=true"
        );
        assert_eq!(
            profile_page_route(&json!({"include_search_visibility": false, "metadata_only": true}))
                .unwrap(),
            "/backend-api/profiles/me/page?include_search_visibility=false&metadata_only=true"
        );
        assert!(profile_page_route(&json!({"include_search_visibility": "true"})).is_err());
        assert!(profile_page_route(&json!({"extra": true})).is_err());

        assert_eq!(
            profile_pins_v2_route(&json!({})).unwrap(),
            "/backend-api/profiles/v2/me/page/pins?pin_kinds=site&pin_kinds=skill"
        );
        assert_eq!(
            profile_pins_v2_route(&json!({"pin_kinds": ["site"]})).unwrap(),
            "/backend-api/profiles/v2/me/page/pins?pin_kinds=site"
        );
        assert!(profile_pins_v2_route(&json!({"pin_kinds": []})).is_err());
        assert!(profile_pins_v2_route(&json!({"pin_kinds": ["site", "site"]})).is_err());
        assert!(profile_pins_v2_route(&json!({"pin_kinds": ["other"]})).is_err());

        assert_eq!(
            profile_pin_options_v2_route(&json!({"kind": "site", "limit": 20, "cursor": null}))
                .unwrap(),
            "/backend-api/profiles/v2/me/page/pin_options?kind=site&pin_kinds=site&pin_kinds=skill&limit=20"
        );
        assert_eq!(
            profile_pin_options_v2_route(&json!({"kind": "skill", "pin_kinds": ["skill"], "limit": 30, "cursor": "next-1"}))
                .unwrap(),
            "/backend-api/profiles/v2/me/page/pin_options?kind=skill&pin_kinds=skill&limit=30&cursor=next-1"
        );
        assert!(profile_pin_options_v2_route(&json!({})).is_err());
        assert!(profile_pin_options_v2_route(&json!({"kind": "site", "limit": 0})).is_err());
        assert!(profile_pin_options_v2_route(&json!({"kind": "site", "limit": 101})).is_err());
        assert!(profile_pin_options_v2_route(&json!({"kind": "site", "cursor": "bad\nline"})).is_err());

        assert_eq!(
            profile_pins_legacy_route(&json!({})).unwrap(),
            "/backend-api/profiles/me/page/pins"
        );
        assert!(profile_pins_legacy_route(&json!({"kind": "site"})).is_err());
    }

    #[tokio::test]
    async fn profile_new_read_operations_send_exact_routes_and_validate_shapes() {
        let cases = [
            (
                ServiceOperation::ProfilePage,
                json!({}),
                "/backend-api/profiles/me/page?include_search_visibility=true",
                json!({"is_self": true, "can_edit": true, "profile_details": {"display_name": "Test", "photo_frame_style": "scalloped_circle"}}),
            ),
            (
                ServiceOperation::ProfilePinsV2,
                json!({}),
                "/backend-api/profiles/v2/me/page/pins?pin_kinds=site&pin_kinds=skill",
                json!({"items": [{"id": "site:YWI=", "artifact_id": "ab", "kind": "site", "title": "My Site"}], "max_pins": 6, "page_version": 3}),
            ),
            (
                ServiceOperation::ProfilePinOptionsV2,
                json!({"kind": "site", "limit": 10}),
                "/backend-api/profiles/v2/me/page/pin_options?kind=site&pin_kinds=site&pin_kinds=skill&limit=10",
                json!({"items": [{"artifact": {"id": "site:YWI="}, "eligibility": "eligible"}], "next_cursor": null, "pinned_ids": ["site:YWI="], "max_pins": 6, "page_version": 3}),
            ),
            (
                ServiceOperation::ProfilePinsLegacy,
                json!({}),
                "/backend-api/profiles/me/page/pins",
                json!({"items": [], "max_pins": 6, "page_version": 1}),
            ),
        ];
        for (operation, params, expected_route, body) in cases {
            let service = ChatgptService::default();
            let transport = QueuedTransport::json_responses(&[(200, body.clone())]);
            let response = service
                .read_with(
                    test_read_request("profile-read-new", operation, params),
                    test_rpc,
                    &transport,
                )
                .await
                .unwrap();
            assert_eq!(response.body, body);
            let calls = transport.requests.lock().unwrap();
            assert_eq!(calls.len(), 1);
            assert_eq!(calls[0].method, HttpMethod::Get);
            assert_eq!(calls[0].url, format!("https://chatgpt.com{expected_route}"));
            assert_eq!(calls[0].headers["ChatGPT-Account-Id"], "account-fixture");
        }

        let service = ChatgptService::default();
        let transport = QueuedTransport::json_responses(&[(200, json!({"not_items": []}))]);
        let err = service
            .read_with(
                test_read_request("bad-pins", ServiceOperation::ProfilePinsV2, json!({})),
                test_rpc,
                &transport,
            )
            .await
            .err()
            .unwrap();
        assert_eq!(err.code, "invalid_response");
    }

    #[tokio::test]
    async fn profile_frame_style_and_asset_pointer_mutations_validate_and_confirm() {
        for style in ["circle", "scalloped_circle", "rounded_square", "oval", "scalloped_oval"] {
            assert!(
                profile_mutation_params(
                    ProfileMutationOperation::Profile,
                    &json!({"photo_frame_style": style})
                )
                .is_ok()
            );
        }
        assert!(
            profile_mutation_params(
                ProfileMutationOperation::Profile,
                &json!({"photo_frame_style": "hexagon"})
            )
            .is_err()
        );
        assert!(
            profile_mutation_params(
                ProfileMutationOperation::Profile,
                &json!({"profile_asset_pointer": "file-service://file-abc123"})
            )
            .is_ok()
        );
        assert!(
            profile_mutation_params(
                ProfileMutationOperation::Profile,
                &json!({"profile_asset_pointer": "sediment://file_0001.png"})
            )
            .is_ok()
        );
        for bad in ["", "fake", "https://evil.test/x.png", "file-service://", "file-service://a/b", "file-service://a b"] {
            assert!(
                profile_mutation_params(
                    ProfileMutationOperation::Profile,
                    &json!({"profile_asset_pointer": bad})
                )
                .is_err(),
                "must reject {bad}"
            );
        }

        let before = json!({
            "can_edit": true,
            "profile_details": {
                "display_name": "Public",
                "photo_frame_style": "circle",
                "profile_picture_url": "https://cdn.example.test/old.jpg"
            }
        });
        let patch_body = json!({
            "display_name": "Public",
            "photo_frame_style": "scalloped_oval",
            "profile_picture_url": "https://cdn.example.test/new.jpg"
        });
        let after = json!({
            "can_edit": true,
            "profile_details": {
                "display_name": "Public",
                "photo_frame_style": "scalloped_oval",
                "profile_picture_url": "https://cdn.example.test/new.jpg"
            }
        });
        let service = ChatgptService::default();
        let transport = QueuedTransport::json_responses(&[
            (200, before),
            (200, patch_body),
            (200, after),
        ]);
        let result = service
            .profile_mutation_with(
                test_mutation_request(
                    ProfileMutationOperation::Profile,
                    json!({
                        "photo_frame_style": "scalloped_oval",
                        "profile_asset_pointer": "file-service://file-new123"
                    }),
                ),
                test_rpc,
                &transport,
            )
            .await
            .unwrap();
        assert_eq!(result.verification, "confirmed");
        let calls = transport.requests.lock().unwrap();
        assert_eq!(calls.len(), 3);
        assert_eq!(
            calls[0].url,
            "https://chatgpt.com/backend-api/profiles/me/page?include_search_visibility=true"
        );
        assert_eq!(calls[1].method, HttpMethod::Patch);
        assert_eq!(calls[1].url, "https://chatgpt.com/backend-api/profiles/me");
        assert_eq!(
            serde_json::from_slice::<Value>(&calls[1].body).unwrap(),
            json!({
                "photo_frame_style": "scalloped_oval",
                "profile_asset_pointer": "file-service://file-new123"
            })
        );
    }

    #[tokio::test]
    async fn profile_visibility_mutation_checks_permissions_and_confirms_readback() {
        let before = json!({
            "can_edit": true,
            "profile_details": {"display_name": "Public"},
            "page": {
                "visibility": {
                    "value": "private",
                    "can_edit": true,
                    "selectable_options": ["private", "public", "public_searchable"]
                }
            }
        });
        let after = json!({
            "can_edit": true,
            "profile_details": {"display_name": "Public"},
            "page": {
                "visibility": {
                    "value": "public_searchable",
                    "can_edit": true,
                    "selectable_options": ["private", "public", "public_searchable"]
                }
            }
        });
        let service = ChatgptService::default();
        let transport = QueuedTransport::json_responses(&[
            (200, before.clone()),
            (200, json!({"ok": true})),
            (200, after),
        ]);
        let result = service
            .profile_mutation_with(
                test_mutation_request(
                    ProfileMutationOperation::ProfileVisibility,
                    json!({"profile_visibility": "public_searchable"}),
                ),
                test_rpc,
                &transport,
            )
            .await
            .unwrap();
        assert_eq!(result.verification, "confirmed");
        let calls = transport.requests.lock().unwrap();
        assert_eq!(calls.len(), 3);
        assert_eq!(calls[1].method, HttpMethod::Patch);
        assert_eq!(calls[1].url, "https://chatgpt.com/backend-api/profiles/me");
        assert_eq!(
            serde_json::from_slice::<Value>(&calls[1].body).unwrap(),
            json!({"profile_visibility": "public_searchable"})
        );

        // Enterprise/restricted account where visibility.can_edit is false must fail forbidden before PATCH.
        let restricted = json!({
            "can_edit": true,
            "profile_details": {"display_name": "Public"},
            "page": {
                "visibility": {
                    "value": "private",
                    "can_edit": false,
                    "selectable_options": ["private"]
                }
            }
        });
        let service = ChatgptService::default();
        let transport = QueuedTransport::json_responses(&[(200, restricted)]);
        let err = service
            .profile_mutation_with(
                test_mutation_request(
                    ProfileMutationOperation::ProfileVisibility,
                    json!({"profile_visibility": "public"}),
                ),
                test_rpc,
                &transport,
            )
            .await
            .err()
            .unwrap();
        assert_eq!(err.code, "forbidden");
        assert_eq!(transport.requests.lock().unwrap().len(), 1);

        // Unchanged visibility rejected before PATCH.
        let service = ChatgptService::default();
        let transport = QueuedTransport::json_responses(&[(200, before)]);
        let err = service
            .profile_mutation_with(
                test_mutation_request(
                    ProfileMutationOperation::ProfileVisibility,
                    json!({"profile_visibility": "private"}),
                ),
                test_rpc,
                &transport,
            )
            .await
            .err()
            .unwrap();
        assert_eq!(err.code, "invalid_request");
        assert_eq!(transport.requests.lock().unwrap().len(), 1);
    }

    #[tokio::test]
    async fn profile_display_settings_mutation_patches_only_changed_booleans_and_maps_conflict() {
        let before = json!({
            "can_edit": true,
            "profile_details": {"display_name": "Public"},
            "page": {
                "display_settings": {
                    "show_usage_stats_section": true,
                    "show_activity_graph_section": true,
                    "show_insights_section": true,
                    "show_top_plugins_section": true
                }
            }
        });
        let after = json!({
            "can_edit": true,
            "profile_details": {"display_name": "Public"},
            "page": {
                "display_settings": {
                    "show_usage_stats_section": true,
                    "show_activity_graph_section": false,
                    "show_insights_section": true,
                    "show_top_plugins_section": true
                }
            }
        });
        let service = ChatgptService::default();
        let transport = QueuedTransport::json_responses(&[
            (200, before.clone()),
            (200, json!({"display_settings": {"show_activity_graph_section": false}, "page_version": 4})),
            (200, after),
        ]);
        let result = service
            .profile_mutation_with(
                test_mutation_request(
                    ProfileMutationOperation::ProfileDisplaySettings,
                    json!({
                        "display_settings": {
                            "show_usage_stats_section": true,
                            "show_activity_graph_section": false
                        }
                    }),
                ),
                test_rpc,
                &transport,
            )
            .await
            .unwrap();
        assert_eq!(result.verification, "confirmed");
        let calls = transport.requests.lock().unwrap();
        assert_eq!(calls.len(), 3);
        assert_eq!(calls[1].method, HttpMethod::Patch);
        assert_eq!(calls[1].url, "https://chatgpt.com/backend-api/profiles/me/page");
        assert_eq!(
            serde_json::from_slice::<Value>(&calls[1].body).unwrap(),
            json!({"display_settings": {"show_activity_graph_section": false}})
        );

        // 409 conflict with profile_page_update_conflict envelope
        let service = ChatgptService::default();
        let transport = QueuedTransport::json_responses(&[
            (200, before),
            (409, json!({"detail": {"type": "profile_page_update_conflict", "message": "private detail"}})),
        ]);
        let err = service
            .profile_mutation_with(
                test_mutation_request(
                    ProfileMutationOperation::ProfileDisplaySettings,
                    json!({"display_settings": {"show_insights_section": false}}),
                ),
                test_rpc,
                &transport,
            )
            .await
            .err()
            .unwrap();
        assert_eq!(err.code, "profile_page_update_conflict");
        assert_eq!(err.status, Some(409));
        assert!(!serde_json::to_string(&err).unwrap().contains("private detail"));
    }

    #[tokio::test]
    async fn profile_pins_mutation_puts_v2_pins_confirms_readback_and_maps_domain_errors() {
        let before = json!({"can_edit": true, "profile_details": {"display_name": "Public"}});
        let site_id = format!("site:{}", base64::engine::general_purpose::STANDARD.encode("site-1"));
        let skill_id = format!("skill:{}", base64::engine::general_purpose::STANDARD.encode("skill-2"));
        let pins_body = json!({
            "items": [
                {"id": site_id, "artifact_id": "site-1", "kind": "site", "title": "Site 1"},
                {"id": skill_id, "artifact_id": "skill-2", "kind": "skill", "title": "Skill 2"}
            ],
            "max_pins": 6,
            "page_version": 8
        });
        let service = ChatgptService::default();
        let transport = QueuedTransport::json_responses(&[
            (200, before.clone()),
            (200, pins_body.clone()),
            (200, pins_body),
        ]);
        let result = service
            .profile_mutation_with(
                test_mutation_request(
                    ProfileMutationOperation::ProfilePins,
                    json!({
                        "pins": [
                            {"id": site_id},
                            {"id": skill_id, "sharing_target": "workspace"}
                        ],
                        "expected_version": 7
                    }),
                ),
                test_rpc,
                &transport,
            )
            .await
            .unwrap();
        assert_eq!(result.verification, "confirmed");
        let calls = transport.requests.lock().unwrap();
        assert_eq!(calls.len(), 3);
        assert_eq!(calls[1].method, HttpMethod::Put);
        assert_eq!(
            calls[1].url,
            "https://chatgpt.com/backend-api/profiles/v2/me/page/pins?pin_kinds=site&pin_kinds=skill"
        );
        assert_eq!(
            serde_json::from_slice::<Value>(&calls[1].body).unwrap(),
            json!({
                "pins": [
                    {"id": site_id},
                    {"id": skill_id, "sharing_target": "workspace"}
                ],
                "expected_version": 7
            })
        );
        assert_eq!(
            calls[2].url,
            "https://chatgpt.com/backend-api/profiles/v2/me/page/pins?pin_kinds=site&pin_kinds=skill"
        );

        // Domain errors across both `{ error }` and `{ detail: { type } }` and 409/422/503
        for (status, body, expected_code) in [
            (422, json!({"error": "profile_pin_limit_reached"}), "profile_pin_limit_reached"),
            (503, json!({"detail": {"type": "profile_pin_sharing_failed"}}), "profile_pin_sharing_failed"),
            (409, json!({"detail": {"type": "profile_page_update_conflict"}}), "profile_page_update_conflict"),
        ] {
            let service = ChatgptService::default();
            let transport = QueuedTransport::json_responses(&[(200, before.clone()), (status, body)]);
            let err = service
                .profile_mutation_with(
                    test_mutation_request(
                        ProfileMutationOperation::ProfilePins,
                        json!({"pins": [], "expected_version": null}),
                    ),
                    test_rpc,
                    &transport,
                )
                .await
                .err()
                .unwrap();
            assert_eq!(err.code, expected_code);
            assert_eq!(err.status, Some(status));
            assert_eq!(transport.requests.lock().unwrap().len(), 2);
        }

        // Reject invalid pin ids and duplicates locally before auth
        assert!(profile_pins_params(&json!({"pins": [{"id": "badformat"}]})).is_err());
        assert!(profile_pins_params(&json!({"pins": [{"id": site_id}, {"id": site_id}]})).is_err());
        assert!(profile_pins_params(&json!({"pins": [{"id": site_id, "sharing_target": "invalid"}]})).is_err());
    }

    #[tokio::test]
    async fn profile_photo_upload_encodes_multipart_validates_magic_and_enforces_limits() {
        for (mime, raw, filename, expected_name) in [
            ("image/png", minimal_png_bytes(), "avatar.png", "avatar.png"),
            ("image/jpeg", minimal_jpeg_bytes(), "bad\"\r\nname/x.jpg", "badnamex.jpg"),
            ("image/webp", minimal_webp_bytes(), "   ", "profile-photo.webp"),
        ] {
            let b64 = base64::engine::general_purpose::STANDARD.encode(&raw);
            let service = ChatgptService::default();
            let transport = QueuedTransport::json_responses(&[(
                200,
                json!({"asset_pointer": "file-service://file-avatar123"}),
            )]);
            let response = service
                .profile_photo_upload_with(
                    ProfilePhotoUploadRequest {
                        request_id: "photo-upload-ok".into(),
                        expected_identity: test_identity(),
                        profile: test_profile(),
                        filename: filename.into(),
                        mime_type: mime.into(),
                        bytes_base64: b64,
                    },
                    test_rpc,
                    &transport,
                )
                .await
                .unwrap();
            assert_eq!(response.asset_pointer, "file-service://file-avatar123");
            assert_eq!(response.identity, test_identity());
            let calls = transport.requests.lock().unwrap();
            assert_eq!(calls.len(), 1);
            assert_eq!(calls[0].method, HttpMethod::Post);
            assert_eq!(
                calls[0].url,
                "https://chatgpt.com/backend-api/wham/profiles/me/photo"
            );
            assert_eq!(calls[0].headers["ChatGPT-Account-Id"], "account-fixture");
            let ct = &calls[0].headers["Content-Type"];
            assert!(ct.starts_with("multipart/form-data; boundary=----codex-upload-"));
            let boundary = ct.strip_prefix("multipart/form-data; boundary=").unwrap();
            let body_str = String::from_utf8_lossy(&calls[0].body);
            assert!(body_str.contains(&format!(
                "--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{expected_name}\"\r\nContent-Type: {mime}\r\n\r\n"
            )));
            assert!(body_str.ends_with(&format!("\r\n--{boundary}--\r\n")));
            assert!(calls[0].body.windows(raw.len()).any(|window| window == raw.as_slice()));
            // Verify curl_config_with_post_limit accepts multipart bodies up to MAX_PROFILE_PHOTO_MULTIPART
            assert!(curl_config_with_post_limit(&calls[0], MAX_PROFILE_PHOTO_MULTIPART).is_ok());
        }

        // Reject unsupported MIME, mismatched magic bytes, and oversized payloads before auth
        let png_b64 = base64::engine::general_purpose::STANDARD.encode(minimal_png_bytes());
        for (mime, b64) in [
            ("image/svg+xml", png_b64.clone()),
            ("image/jpeg", png_b64.clone()),
            ("image/png", "".into()),
            ("image/png", "not!base64".into()),
        ] {
            let service = ChatgptService::default();
            let transport = QueuedTransport::json_responses(&[]);
            let err = service
                .profile_photo_upload_with(
                    ProfilePhotoUploadRequest {
                        request_id: "photo-bad".into(),
                        expected_identity: test_identity(),
                        profile: test_profile(),
                        filename: "bad.png".into(),
                        mime_type: mime.into(),
                        bytes_base64: b64,
                    },
                    |_, _| std::future::ready(Err("must not call auth".into())),
                    &transport,
                )
                .await
                .err()
                .unwrap();
            assert_eq!(err.code, "invalid_request");
            assert!(transport.requests.lock().unwrap().is_empty());
        }

        // Moderation rejection and 401 refresh + invalidation safety
        let service = ChatgptService::default();
        let transport = QueuedTransport::json_responses(&[
            (401, json!({})),
            (
                422,
                json!({"detail": {"type": "profile_update_moderation_failed", "field": "profile_asset_pointer", "message": "private"}}),
            ),
        ]);
        let err = service
            .profile_photo_upload_with(
                ProfilePhotoUploadRequest {
                    request_id: "photo-mod".into(),
                    expected_identity: test_identity(),
                    profile: test_profile(),
                    filename: "avatar.png".into(),
                    mime_type: "image/png".into(),
                    bytes_base64: png_b64.clone(),
                },
                test_rpc,
                &transport,
            )
            .await
            .err()
            .unwrap();
        assert_eq!(err.code, "profile_photo_rejected");
        assert_eq!(transport.requests.lock().unwrap().len(), 2);

        // Generation invalidation and explicit cancellation mid-upload reject stale results
        for invalidate_gen in [false, true] {
            let service = ChatgptService::default();
            let mut transport = QueuedTransport::json_responses(&[(
                200,
                json!({"asset_pointer": "file-service://file-stale"}),
            )]);
            transport.delay_ms = 20;
            let upload = service.profile_photo_upload_with(
                ProfilePhotoUploadRequest {
                    request_id: "photo-gen".into(),
                    expected_identity: test_identity(),
                    profile: test_profile(),
                    filename: "avatar.png".into(),
                    mime_type: "image/png".into(),
                    bytes_base64: png_b64.clone(),
                },
                test_rpc,
                &transport,
            );
            let interrupt = async {
                while transport.requests.lock().unwrap().is_empty() {
                    tokio::task::yield_now().await;
                }
                if invalidate_gen {
                    service.invalidate();
                } else {
                    service.cancel("photo-gen");
                }
            };
            let err = tokio::join!(upload, interrupt).0.err().unwrap();
            assert_eq!(err.code, if invalidate_gen { "account_changed" } else { "cancelled" });
            assert!(service.active.lock().unwrap().is_empty());
        }
    }
}
