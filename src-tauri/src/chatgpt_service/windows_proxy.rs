//! Zero-dependency Windows system proxy fallback (WinHTTP manual/bypass + PAC/WPAD)
//! and redacted curl exit-code diagnostics for `ChatgptService` transports.
use super::*;

#[cfg(windows)]
const PAC_TIMEOUT: Duration = Duration::from_secs(2);

/// Returns an optional validated proxy URL for `url` when running on Windows without
/// explicit proxy environment overrides. Never returns a proxy for loopback targets
/// or non-HTTPS URLs.
pub(super) async fn resolve_windows_proxy_for_url(url: &str) -> Option<String> {
    #[cfg(not(windows))]
    {
        let _ = url;
        None
    }
    #[cfg(windows)]
    {
        let host = eligible_https_host(url, |name| std::env::var(name).ok())?;
        let target_url = url.to_owned();
        let lookup = tokio::task::spawn_blocking(move || winhttp_resolve_proxy(&target_url, &host));
        match tokio::time::timeout(PAC_TIMEOUT, lookup).await {
            Ok(Ok(proxy)) => proxy,
            _ => None,
        }
    }
}

/// Appends a validated `proxy = "..."` directive to curl's private stdin `--config -`
/// buffer. Rejects any invalid scheme, path/query/fragment, whitespace or control chars.
pub(super) fn append_curl_proxy_config(config: &mut String, proxy: Option<&str>) -> ServiceResult<()> {
    let Some(raw) = proxy else {
        return Ok(());
    };
    let validated = validate_proxy_url(raw)
        .ok_or_else(|| failure("invalid_request", "Invalid HTTP proxy configuration"))?;
    config.push_str(&format!("proxy = {}\n", curl_quote(&validated)?));
    Ok(())
}

/// Maps curl's integer exit status to a backward-compatible `ServiceError` with fixed
/// `&'static str` redacted diagnostics (compile-time guarantee against secret/URL leaks).
pub(super) fn curl_exit_error(code: Option<i32>, streaming: bool) -> ServiceError {
    match code {
        Some(5) => failure("network_error", "Proxy host could not be resolved (curl exit 5)"),
        Some(6) => failure("network_error", "Host DNS resolution failed (curl exit 6)"),
        Some(7) => failure("network_error", "Failed to connect to host or proxy (curl exit 7)"),
        Some(28) => failure(
            "timeout",
            if streaming {
                "Stream transport timed out (curl exit 28)"
            } else {
                "ChatGPT service request timed out (curl exit 28)"
            },
        ),
        Some(35) => failure("network_error", "TLS handshake failed (curl exit 35)"),
        Some(52) => failure("network_error", "Empty reply from server or proxy (curl exit 52)"),
        Some(56) => failure(
            "network_error",
            "Network connection or proxy tunnel reset (curl exit 56)",
        ),
        Some(60) => failure(
            "network_error",
            "TLS peer certificate verification failed (curl exit 60)",
        ),
        Some(63) => failure(
            "response_too_large",
            "ChatGPT service response exceeded size limit (curl exit 63)",
        ),
        Some(97) => failure("network_error", "Proxy handshake failed (curl exit 97)"),
        _ => failure(
            "network_error",
            if streaming {
                "Stream transport failed (curl non-zero exit)"
            } else {
                "ChatGPT service network request failed (curl non-zero exit)"
            },
        ),
    }
}

/// Checks whether `url` is eligible for Windows system proxy lookup given process env vars.
/// Returns `Some(lowercase_host)` only if:
/// - `url` is valid `https://` with a non-loopback host,
/// - neither `HTTPS_PROXY` nor `ALL_PROXY` (case variants) is explicitly set,
/// - `NO_PROXY` / `no_proxy` does not match the target host.
fn eligible_https_host<F>(url: &str, env: F) -> Option<String>
where
    F: Fn(&str) -> Option<String>,
{
    let parsed = tauri::Url::parse(url).ok()?;
    if parsed.scheme() != "https" {
        return None;
    }
    let raw_host = parsed.host_str()?;
    let host = normalize_host(raw_host);
    if host.is_empty() || is_loopback_host(&host) {
        return None;
    }
    if has_nonempty_env(&env, &["HTTPS_PROXY", "https_proxy", "ALL_PROXY", "all_proxy"]) {
        return None;
    }
    for key in ["NO_PROXY", "no_proxy"] {
        if let Some(no_proxy) = env(key) {
            if no_proxy_matches(&no_proxy, &host) {
                return None;
            }
        }
    }
    Some(host)
}

fn has_nonempty_env<F>(env: &F, keys: &[&str]) -> bool
where
    F: Fn(&str) -> Option<String>,
{
    keys.iter()
        .any(|key| env(key).is_some_and(|value| !value.trim().is_empty()))
}

fn normalize_host(raw: &str) -> String {
    raw.trim()
        .trim_start_matches('[')
        .trim_end_matches(']')
        .trim_end_matches('.')
        .to_ascii_lowercase()
}

fn is_loopback_host(host: &str) -> bool {
    if host == "localhost" || host.ends_with(".localhost") {
        return true;
    }
    host.parse::<std::net::IpAddr>()
        .is_ok_and(|ip| ip.is_loopback())
}

fn strip_entry_port(entry: &str) -> &str {
    if let Some(rest) = entry.strip_prefix('[') {
        if let Some(end) = rest.find(']') {
            return &rest[..end];
        }
    }
    match entry.rsplit_once(':') {
        Some((host, port)) if !host.contains(':') && port.chars().all(|c| c.is_ascii_digit()) => {
            host
        }
        _ => entry,
    }
}

fn no_proxy_matches(no_proxy: &str, host: &str) -> bool {
    for raw_item in no_proxy.split([',', ';', ' ', '\t']) {
        let item = raw_item.trim();
        if item.is_empty() {
            continue;
        }
        if item == "*" {
            return true;
        }
        let pattern = normalize_host(strip_entry_port(item));
        if pattern.is_empty() {
            continue;
        }
        let suffix = pattern.trim_start_matches('.');
        if host == suffix || host.ends_with(&format!(".{suffix}")) {
            return true;
        }
    }
    false
}

/// Evaluates Windows IE/WinINET `ProxyBypass` lists (`;` or whitespace separated,
/// supporting `<local>` and `*` wildcards).
fn wininet_bypass_matches(bypass_list: &str, host: &str) -> bool {
    let host = normalize_host(host);
    if host.is_empty() {
        return false;
    }
    for raw_entry in bypass_list.split(|c: char| c == ';' || c.is_ascii_whitespace()) {
        let mut entry = raw_entry.trim();
        if entry.is_empty() {
            continue;
        }
        if entry.eq_ignore_ascii_case("<local>") {
            if !host.contains('.') && !host.contains(':') {
                return true;
            }
            continue;
        }
        if let Some((_, after_scheme)) = entry.split_once("://") {
            entry = after_scheme;
        }
        entry = strip_entry_port(entry);
        let pattern = normalize_host(entry);
        if pattern.is_empty() {
            continue;
        }
        if wildcard_match_ascii_ci(&pattern, &host) {
            return true;
        }
    }
    false
}

fn wildcard_match_ascii_ci(pattern: &str, text: &str) -> bool {
    let p = pattern.as_bytes();
    let t = text.as_bytes();
    let (mut pi, mut ti) = (0usize, 0usize);
    let mut star_pi: Option<usize> = None;
    let mut star_ti = 0usize;

    while ti < t.len() {
        if pi < p.len() && p[pi] == b'*' {
            star_pi = Some(pi);
            pi += 1;
            star_ti = ti;
        } else if pi < p.len() && p[pi].eq_ignore_ascii_case(&t[ti]) {
            pi += 1;
            ti += 1;
        } else if let Some(sp) = star_pi {
            pi = sp + 1;
            star_ti += 1;
            ti = star_ti;
        } else {
            return false;
        }
    }
    while pi < p.len() && p[pi] == b'*' {
        pi += 1;
    }
    pi == p.len()
}

/// Parses WinINET `ProxyServer` or WinHTTP `WinHttpGetProxyForUrl` proxy lists for an
/// HTTPS target.
///
/// Priority order:
/// 1. Explicit `https=...` (or PAC `HTTPS ...`) entry
/// 2. Bare `host:port` / `PROXY host:port` default entry
/// 3. `socks=...` (or PAC `SOCKS`/`SOCKS5`) entry normalized to `socks5h://`
///
/// An `http=...`-only entry does NOT apply to HTTPS requests.
fn parse_wininet_proxy(raw: &str) -> Option<String> {
    if raw.is_empty() || raw.len() > 8192 || raw.chars().any(char::is_control) {
        return None;
    }
    let mut https_candidate: Option<String> = None;
    let mut default_candidate: Option<String> = None;
    let mut socks_candidate: Option<String> = None;

    for raw_part in raw.split(';') {
        let part = raw_part.trim();
        if part.is_empty() || part.eq_ignore_ascii_case("DIRECT") {
            continue;
        }

        // Handle PAC / WinHttpGetProxyForUrl syntax: "PROXY host:port", "HTTPS host:port", "SOCKS host:port"
        if let Some((directive, rest)) = part.split_once(char::is_whitespace) {
            let directive = directive.trim();
            let target = rest.trim();
            if target.is_empty() {
                continue;
            }
            if directive.eq_ignore_ascii_case("HTTPS") {
                if https_candidate.is_none() {
                    https_candidate = normalize_proxy_endpoint(target, "https://");
                }
                continue;
            }
            if directive.eq_ignore_ascii_case("PROXY") || directive.eq_ignore_ascii_case("HTTP") {
                if default_candidate.is_none() {
                    default_candidate = normalize_proxy_endpoint(target, "http://");
                }
                continue;
            }
            if directive.eq_ignore_ascii_case("SOCKS") || directive.eq_ignore_ascii_case("SOCKS5") {
                if socks_candidate.is_none() {
                    socks_candidate = normalize_proxy_endpoint(target, "socks5h://");
                }
                continue;
            }
        }

        // Handle WinINET registry syntax: "http=...;https=...;socks=..." or bare "host:port"
        if let Some((scheme_key, value)) = part.split_once('=') {
            let key = scheme_key.trim();
            let val = value.trim();
            if val.is_empty() {
                continue;
            }
            if key.eq_ignore_ascii_case("https") {
                if https_candidate.is_none() {
                    // WinINET `https=host:port` means HTTP CONNECT proxy for HTTPS traffic,
                    // unless an explicit scheme (e.g. `https://...`) was written.
                    https_candidate = normalize_proxy_endpoint(val, "http://");
                }
            } else if key.eq_ignore_ascii_case("socks") {
                if socks_candidate.is_none() {
                    socks_candidate = normalize_proxy_endpoint(val, "socks5h://");
                }
            }
            // Intentionally ignore `http=` / `ftp=` when resolving an HTTPS request.
        } else if default_candidate.is_none() {
            default_candidate = normalize_proxy_endpoint(part, "http://");
        }
    }

    https_candidate.or(default_candidate).or(socks_candidate)
}

fn normalize_proxy_endpoint(value: &str, default_scheme: &str) -> Option<String> {
    if value.is_empty()
        || value.len() > 2048
        || value
            .chars()
            .any(|c| c.is_control() || c.is_whitespace() || c == '"' || c == '\\')
    {
        return None;
    }
    let candidate = if value.contains("://") {
        value.to_owned()
    } else {
        format!("{default_scheme}{value}")
    };
    validate_proxy_url(&candidate)
}

/// Validates a proxy URL against a strict protocol/character whitelist so it is safe
/// to write into curl's private stdin `--config -`.
pub(super) fn validate_proxy_url(candidate: &str) -> Option<String> {
    if candidate.is_empty()
        || candidate.len() > 2048
        || candidate
            .chars()
            .any(|c| c.is_control() || c.is_whitespace() || c == '"' || c == '\\')
    {
        return None;
    }
    let parsed = tauri::Url::parse(candidate).ok()?;
    if !matches!(parsed.scheme(), "http" | "https" | "socks5" | "socks5h") {
        return None;
    }
    if parsed.host_str().is_none_or(str::is_empty) {
        return None;
    }
    if (!parsed.path().is_empty() && parsed.path() != "/")
        || parsed.query().is_some()
        || parsed.fragment().is_some()
    {
        return None;
    }
    Some(candidate.to_owned())
}

#[cfg(windows)]
mod win32 {
    use super::*;
    use std::ffi::c_void;
    use std::ptr::{null, null_mut};

    const WINHTTP_ACCESS_TYPE_NO_PROXY: u32 = 1;
    const WINHTTP_ACCESS_TYPE_NAMED_PROXY: u32 = 3;
    const WINHTTP_AUTOPROXY_AUTO_DETECT: u32 = 0x0000_0001;
    const WINHTTP_AUTOPROXY_CONFIG_URL: u32 = 0x0000_0002;
    const WINHTTP_AUTO_DETECT_TYPE_DHCP: u32 = 0x0000_0001;
    const WINHTTP_AUTO_DETECT_TYPE_DNS_A: u32 = 0x0000_0002;

    #[repr(C)]
    struct WinHttpCurrentUserIeProxyConfig {
        auto_detect: i32,
        auto_config_url: *mut u16,
        proxy: *mut u16,
        proxy_bypass: *mut u16,
    }

    #[repr(C)]
    struct WinHttpAutoProxyOptions {
        flags: u32,
        auto_detect_flags: u32,
        auto_config_url: *const u16,
        reserved_ptr: *mut c_void,
        reserved_dw: u32,
        auto_logon_if_challenged: i32,
    }

    #[repr(C)]
    struct WinHttpProxyInfo {
        access_type: u32,
        proxy: *mut u16,
        proxy_bypass: *mut u16,
    }

    #[link(name = "winhttp")]
    extern "system" {
        fn WinHttpGetIEProxyConfigForCurrentUser(
            proxy_config: *mut WinHttpCurrentUserIeProxyConfig,
        ) -> i32;
        fn WinHttpOpen(
            agent: *const u16,
            access: u32,
            proxy: *const u16,
            bypass: *const u16,
            flags: u32,
        ) -> *mut c_void;
        fn WinHttpGetProxyForUrl(
            session: *mut c_void,
            url: *const u16,
            auto_proxy_options: *const WinHttpAutoProxyOptions,
            proxy_info: *mut WinHttpProxyInfo,
        ) -> i32;
        fn WinHttpCloseHandle(handle: *mut c_void) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GlobalFree(mem: *mut c_void) -> *mut c_void;
    }

    struct IeProxyConfigGuard(WinHttpCurrentUserIeProxyConfig);
    impl Drop for IeProxyConfigGuard {
        fn drop(&mut self) {
            unsafe {
                if !self.0.auto_config_url.is_null() {
                    let _ = GlobalFree(self.0.auto_config_url.cast());
                }
                if !self.0.proxy.is_null() {
                    let _ = GlobalFree(self.0.proxy.cast());
                }
                if !self.0.proxy_bypass.is_null() {
                    let _ = GlobalFree(self.0.proxy_bypass.cast());
                }
            }
        }
    }

    struct ProxyInfoGuard(WinHttpProxyInfo);
    impl Drop for ProxyInfoGuard {
        fn drop(&mut self) {
            unsafe {
                if !self.0.proxy.is_null() {
                    let _ = GlobalFree(self.0.proxy.cast());
                }
                if !self.0.proxy_bypass.is_null() {
                    let _ = GlobalFree(self.0.proxy_bypass.cast());
                }
            }
        }
    }

    struct WinHttpSessionGuard(*mut c_void);
    impl Drop for WinHttpSessionGuard {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    let _ = WinHttpCloseHandle(self.0);
                }
            }
        }
    }

    fn to_wide(value: &str) -> Vec<u16> {
        value.encode_utf16().chain(std::iter::once(0)).collect()
    }

    unsafe fn from_wide(ptr: *const u16) -> Option<String> {
        if ptr.is_null() {
            return None;
        }
        let mut len = 0usize;
        while len < 16_384 && *ptr.add(len) != 0 {
            len += 1;
        }
        let text = String::from_utf16_lossy(std::slice::from_raw_parts(ptr, len));
        let trimmed = text.trim();
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed.to_owned())
        }
    }

    pub(super) fn resolve(target_url: &str, host: &str) -> Option<String> {
        let mut ie = IeProxyConfigGuard(WinHttpCurrentUserIeProxyConfig {
            auto_detect: 0,
            auto_config_url: null_mut(),
            proxy: null_mut(),
            proxy_bypass: null_mut(),
        });
        if unsafe { WinHttpGetIEProxyConfigForCurrentUser(&mut ie.0) } == 0 {
            return None;
        }

        let auto_config_url = unsafe { from_wide(ie.0.auto_config_url) };
        let manual_proxy = unsafe { from_wide(ie.0.proxy) };
        let manual_bypass = unsafe { from_wide(ie.0.proxy_bypass) };

        // 1. PAC / WPAD resolution first when enabled; never silently send Windows creds.
        if ie.0.auto_detect != 0 || auto_config_url.is_some() {
            let agent = to_wide("Codex-Light-ProxyLookup");
            let session = WinHttpSessionGuard(unsafe {
                WinHttpOpen(agent.as_ptr(), WINHTTP_ACCESS_TYPE_NO_PROXY, null(), null(), 0)
            });
            if !session.0.is_null() {
                let mut flags = 0u32;
                let mut detect_flags = 0u32;
                if ie.0.auto_detect != 0 {
                    flags |= WINHTTP_AUTOPROXY_AUTO_DETECT;
                    detect_flags |= WINHTTP_AUTO_DETECT_TYPE_DHCP | WINHTTP_AUTO_DETECT_TYPE_DNS_A;
                }
                let pac_wide = auto_config_url.as_deref().map(to_wide);
                if pac_wide.is_some() {
                    flags |= WINHTTP_AUTOPROXY_CONFIG_URL;
                }
                let options = WinHttpAutoProxyOptions {
                    flags,
                    auto_detect_flags: detect_flags,
                    auto_config_url: pac_wide.as_ref().map_or(null(), |w| w.as_ptr()),
                    reserved_ptr: null_mut(),
                    reserved_dw: 0,
                    auto_logon_if_challenged: 0,
                };
                let url_wide = to_wide(target_url);
                let mut info = ProxyInfoGuard(WinHttpProxyInfo {
                    access_type: 0,
                    proxy: null_mut(),
                    proxy_bypass: null_mut(),
                });
                if unsafe { WinHttpGetProxyForUrl(session.0, url_wide.as_ptr(), &options, &mut info.0) } != 0 {
                    if info.0.access_type == WINHTTP_ACCESS_TYPE_NAMED_PROXY {
                        let pac_bypass = unsafe { from_wide(info.0.proxy_bypass) };
                        if !pac_bypass
                            .as_deref()
                            .is_some_and(|list| wininet_bypass_matches(list, host))
                        {
                            if let Some(raw_pac_proxy) = unsafe { from_wide(info.0.proxy) } {
                                if let Some(resolved) = parse_wininet_proxy(&raw_pac_proxy) {
                                    return Some(resolved);
                                }
                            }
                        }
                    } else if info.0.access_type == WINHTTP_ACCESS_TYPE_NO_PROXY {
                        // PAC explicitly chose DIRECT.
                        return None;
                    }
                }
            }
        }

        // 2. Manual WinINET proxy with bypass evaluation.
        if manual_bypass
            .as_deref()
            .is_some_and(|list| wininet_bypass_matches(list, host))
        {
            return None;
        }
        manual_proxy.as_deref().and_then(parse_wininet_proxy)
    }
}

#[cfg(windows)]
fn winhttp_resolve_proxy(target_url: &str, host: &str) -> Option<String> {
    win32::resolve(target_url, host)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn env_proxy_and_no_proxy_take_precedence_over_system_proxy() {
        let empty = |_: &str| None;
        assert_eq!(
            eligible_https_host("https://chatgpt.com/backend-api/me", empty).as_deref(),
            Some("chatgpt.com")
        );

        // Loopback and non-HTTPS must always bypass system proxy lookup
        for direct in [
            "https://127.0.0.1:8443/v1",
            "https://localhost/v1",
            "https://sub.localhost/v1",
            "https://[::1]:8443/v1",
            "http://chatgpt.com/backend-api/me",
        ] {
            assert_eq!(eligible_https_host(direct, empty), None, "{direct}");
        }

        // Explicit HTTPS_PROXY / ALL_PROXY skip system proxy lookup
        for key in ["HTTPS_PROXY", "https_proxy", "ALL_PROXY", "all_proxy"] {
            let env = |name: &str| (name == key).then(|| "http://127.0.0.1:7890".to_owned());
            assert_eq!(
                eligible_https_host("https://chatgpt.com/backend-api/me", env),
                None,
                "expected env {key} to take precedence"
            );
        }

        // NO_PROXY wildcard / domain suffix / exact match skip system proxy lookup
        for rule in ["*", "chatgpt.com", ".chatgpt.com", "foo.test, chatgpt.com:443"] {
            let env = |name: &str| (name == "NO_PROXY").then(|| rule.to_owned());
            assert_eq!(
                eligible_https_host("https://codex-cloud-backend.chatgpt.com/v1", env),
                None,
                "expected NO_PROXY={rule} to match"
            );
        }

        let unrelated_no_proxy = |name: &str| (name == "no_proxy").then(|| "internal.local".to_owned());
        assert_eq!(
            eligible_https_host("https://chatgpt.com/backend-api/me", unrelated_no_proxy).as_deref(),
            Some("chatgpt.com")
        );
    }

    #[test]
    fn wininet_proxy_server_parser() {
        // Bare host:port -> http://
        assert_eq!(
            parse_wininet_proxy("127.0.0.1:7890").as_deref(),
            Some("http://127.0.0.1:7890")
        );
        // Protocol-specific list prefers https= over bare / socks=
        assert_eq!(
            parse_wininet_proxy("http=127.0.0.1:8080;https=127.0.0.1:7890;socks=127.0.0.1:1080")
                .as_deref(),
            Some("http://127.0.0.1:7890")
        );
        // Explicit https:// scheme inside https= is preserved
        assert_eq!(
            parse_wininet_proxy("https=https://secure-proxy.example.test:8443").as_deref(),
            Some("https://secure-proxy.example.test:8443")
        );
        // socks= normalizes to socks5h:// (remote DNS)
        assert_eq!(
            parse_wininet_proxy("http=127.0.0.1:8080;socks=127.0.0.1:1080").as_deref(),
            Some("socks5h://127.0.0.1:1080")
        );
        // http=-only entry must not be hijacked for HTTPS
        assert_eq!(parse_wininet_proxy("http=127.0.0.1:8080"), None);
        // PAC / WinHttpGetProxyForUrl formats
        assert_eq!(
            parse_wininet_proxy("PROXY 127.0.0.1:7897; DIRECT").as_deref(),
            Some("http://127.0.0.1:7897")
        );
        assert_eq!(
            parse_wininet_proxy("SOCKS5 127.0.0.1:10808; DIRECT").as_deref(),
            Some("socks5h://127.0.0.1:10808")
        );
        assert_eq!(parse_wininet_proxy("DIRECT"), None);
        // Control chars, newlines, quotes, disallowed schemes, and path/query injection are rejected
        for bad in [
            "http://127.0.0.1:7890\nheader = \"X-Injected: 1\"",
            "http://127.0.0.1:7890\r\n",
            "http://127.0.0.1:7890\" --url https://evil.test",
            "file:///etc/passwd",
            "ftp://127.0.0.1:21",
            "http://127.0.0.1:7890/path?x=1",
        ] {
            assert_eq!(parse_wininet_proxy(bad), None, "must reject {bad:?}");
        }
    }

    #[test]
    fn wininet_bypass_list_matcher() {
        let bypass = "localhost;127.*;*.corp.local;10.0.*;<local>;https://bypass.example.test:443";
        for matched in [
            "localhost",
            "127.0.0.1",
            "127.255.0.1",
            "api.corp.local",
            "10.0.1.5",
            "intranet",
            "bypass.example.test",
        ] {
            assert!(
                wininet_bypass_matches(bypass, matched),
                "expected bypass match for {matched}"
            );
        }
        for proxied in ["chatgpt.com", "codex-cloud-backend.chatgpt.com", "192.168.1.1", "corp.local"] {
            assert!(
                !wininet_bypass_matches(bypass, proxied),
                "expected no bypass for {proxied}"
            );
        }
    }

    #[test]
    fn curl_stdin_config_places_proxy_in_stdin_not_argv() {
        let request = HttpRequest {
            url: "https://chatgpt.com/backend-api/me".into(),
            headers: BTreeMap::from([("Accept".into(), "application/json".into())]),
            method: HttpMethod::Get,
            body: Vec::new(),
        };
        let mut config = curl_config(&request).unwrap();
        append_curl_proxy_config(&mut config, Some("http://127.0.0.1:7890")).unwrap();
        assert!(config.contains("proxy = \"http://127.0.0.1:7890\"\n"));

        let mut unaffected = curl_config(&request).unwrap();
        append_curl_proxy_config(&mut unaffected, None).unwrap();
        assert!(!unaffected.contains("proxy = "));

        // Reject injected newline / control characters / unsupported scheme
        for malicious in [
            "http://127.0.0.1:7890\nurl = \"https://evil.test\"",
            "http://127.0.0.1:7890\r",
            "http://127.0.0.1:7890\" ",
            "gopher://127.0.0.1:70",
        ] {
            let mut cfg = curl_config(&request).unwrap();
            assert_eq!(
                append_curl_proxy_config(&mut cfg, Some(malicious))
                    .err()
                    .unwrap()
                    .code,
                "invalid_request"
            );
            assert!(!cfg.contains("proxy = "));
        }
    }

    #[test]
    fn curl_exit_code_maps_to_redacted_static_diagnostics() {
        let cases = [
            (Some(5), false, "network_error", "curl exit 5"),
            (Some(6), false, "network_error", "curl exit 6"),
            (Some(7), false, "network_error", "curl exit 7"),
            (Some(28), false, "timeout", "curl exit 28"),
            (Some(28), true, "timeout", "curl exit 28"),
            (Some(35), false, "network_error", "curl exit 35"),
            (Some(56), false, "network_error", "curl exit 56"),
            (Some(60), false, "network_error", "curl exit 60"),
            (Some(63), false, "response_too_large", "curl exit 63"),
            (Some(97), false, "network_error", "curl exit 97"),
            (None, false, "network_error", "non-zero exit"),
            (None, true, "network_error", "Stream transport failed"),
        ];
        for (exit_code, streaming, expected_code, expected_substr) in cases {
            let err = curl_exit_error(exit_code, streaming);
            assert_eq!(err.code, expected_code, "exit_code={exit_code:?}");
            assert!(
                err.message.contains(expected_substr),
                "message={:?} missing {:?}",
                err.message,
                expected_substr
            );
            assert_eq!(err.status, None);
            assert!(!err.message.contains("Bearer") && !err.message.contains("eyJ"));
        }
    }
}
