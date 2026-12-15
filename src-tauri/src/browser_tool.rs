//! Dynamic tool bridge allowing Codex (`codex app-server`) to control the isolated
//! built-in WebView2 browser when the user enables **Browser Use** in Settings → 集成 → 浏览器.
use crate::builtin_browser;
use serde_json::{json, Map, Value};
use tauri::{AppHandle, Emitter, Manager};

pub const TOOL_BROWSER_OPEN: &str = "browser_open";
pub const TOOL_BROWSER_SNAPSHOT: &str = "browser_snapshot";
pub const TOOL_BROWSER_CLICK: &str = "browser_click";
pub const TOOL_BROWSER_TYPE: &str = "browser_type";
pub const TOOL_BROWSER_SCROLL: &str = "browser_scroll";
pub const TOOL_BROWSER_PRESS_KEY: &str = "browser_press_key";
pub const TOOL_BROWSER_HISTORY: &str = "browser_history";

const ALL_TOOLS: &[&str] = &[
    TOOL_BROWSER_OPEN,
    TOOL_BROWSER_SNAPSHOT,
    TOOL_BROWSER_CLICK,
    TOOL_BROWSER_TYPE,
    TOOL_BROWSER_SCROLL,
    TOOL_BROWSER_PRESS_KEY,
    TOOL_BROWSER_HISTORY,
];

pub fn specs() -> Vec<Value> {
    vec![
        json!({
            "type": "function",
            "name": TOOL_BROWSER_OPEN,
            "description": "Open or navigate the Codex Light built-in browser to an http/https URL (such as localhost or a web page) and display it to the user.",
            "inputSchema": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                    "url": { "type": "string", "description": "Full http:// or https:// URL to open." },
                    "tabId": { "type": "string", "description": "Optional browser tab ID (defaults to active tab)." }
                },
                "required": ["url"]
            }
        }),
        json!({
            "type": "function",
            "name": TOOL_BROWSER_SNAPSHOT,
            "description": "Inspect the current page in the built-in browser. Returns URL, title, visible text snippet (password inputs redacted), scroll metrics, and numbered interactive elements (elementIndex) for clicking or typing.",
            "inputSchema": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                    "tabId": { "type": "string", "description": "Optional browser tab ID (defaults to active tab)." }
                }
            }
        }),
        json!({
            "type": "function",
            "name": TOOL_BROWSER_CLICK,
            "description": "Click an element in the built-in browser by elementIndex (from browser_snapshot) or CSS selector.",
            "inputSchema": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                    "elementIndex": { "type": "integer", "minimum": 1, "description": "Element index returned by browser_snapshot." },
                    "selector": { "type": "string", "description": "CSS selector fallback if elementIndex is not supplied." },
                    "tabId": { "type": "string" }
                }
            }
        }),
        json!({
            "type": "function",
            "name": TOOL_BROWSER_TYPE,
            "description": "Type or fill text into an input, textarea, or contenteditable element in the built-in browser.",
            "inputSchema": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                    "elementIndex": { "type": "integer", "minimum": 1 },
                    "selector": { "type": "string" },
                    "text": { "type": "string", "description": "Text to enter." },
                    "clear": { "type": "boolean", "description": "Whether to replace existing text (default true)." },
                    "submit": { "type": "boolean", "description": "Whether to press Enter / submit after typing (default false)." },
                    "tabId": { "type": "string" }
                },
                "required": ["text"]
            }
        }),
        json!({
            "type": "function",
            "name": TOOL_BROWSER_SCROLL,
            "description": "Scroll the active page in the built-in browser.",
            "inputSchema": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                    "direction": { "type": "string", "enum": ["up", "down", "top", "bottom"] },
                    "amount": { "type": "integer", "minimum": 50, "maximum": 5000, "description": "Pixels to scroll for up/down (default 600)." },
                    "tabId": { "type": "string" }
                },
                "required": ["direction"]
            }
        }),
        json!({
            "type": "function",
            "name": TOOL_BROWSER_PRESS_KEY,
            "description": "Dispatch a keyboard key event (such as Enter, Escape, Tab, ArrowDown) to the focused element in the built-in browser.",
            "inputSchema": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                    "key": { "type": "string" },
                    "tabId": { "type": "string" }
                },
                "required": ["key"]
            }
        }),
        json!({
            "type": "function",
            "name": TOOL_BROWSER_HISTORY,
            "description": "Navigate backward, forward, or reload the current tab in the built-in browser.",
            "inputSchema": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                    "action": { "type": "string", "enum": ["back", "forward", "reload"] },
                    "tabId": { "type": "string" }
                },
                "required": ["action"]
            }
        }),
    ]
}

pub fn attach_dynamic_tools(params: &mut Map<String, Value>) {
    let existing = params
        .entry("dynamicTools".to_string())
        .or_insert_with(|| Value::Array(Vec::new()));
    if !existing.is_array() {
        *existing = Value::Array(Vec::new());
    }
    let arr = existing.as_array_mut().unwrap();
    for spec in specs() {
        let name = spec["name"].as_str().unwrap_or_default();
        let already = arr
            .iter()
            .any(|item| item.get("name").and_then(Value::as_str) == Some(name));
        if !already {
            arr.push(spec);
        }
    }
}

pub fn matches_tool(method: &str, params: &Value) -> bool {
    if method != "item/tool/call" {
        return false;
    }
    let tool = params.get("tool").and_then(Value::as_str).unwrap_or("");
    let ns = params.get("namespace").and_then(Value::as_str);
    ns.is_none() && ALL_TOOLS.contains(&tool)
}

fn tool_response(success: bool, text: String) -> Value {
    json!({
        "success": success,
        "contentItems": [
            { "type": "inputText", "text": text }
        ]
    })
}

pub async fn execute(app: &AppHandle, params: &Value) -> Value {
    let tool = params.get("tool").and_then(Value::as_str).unwrap_or("");
    let args = params.get("arguments").cloned().unwrap_or(Value::Null);

    // Enforce live Browser Use opt-in preference on every tool call.
    if let Some(app_state) = app.try_state::<crate::AppState>() {
        let prefs = builtin_browser::read_browser_use_preferences(&app_state.desktop_state);
        if !prefs.enabled {
            return tool_response(
                false,
                "内置浏览器控制（Browser Use）当前已在「设置 → 集成 → 浏览器」中关闭。请先开启后再试。".into(),
            );
        }
    }

    let _ = app.emit_to(
        tauri::EventTarget::webview_window("main"),
        "browser:agent-activity",
        json!({ "tool": tool, "status": "running" }),
    );

    let tab_id = args.get("tabId").and_then(Value::as_str);
    let outcome: Result<Value, String> = match tool {
        TOOL_BROWSER_OPEN => match args.get("url").and_then(Value::as_str) {
            Some(url) => builtin_browser::agent_open_url(app, url, tab_id)
                .await
                .and_then(|st| serde_json::to_value(st).map_err(|e| e.to_string())),
            None => Err("browser_open 缺少必填参数 url".into()),
        },
        TOOL_BROWSER_SNAPSHOT => builtin_browser::agent_snapshot(app, tab_id).await,
        TOOL_BROWSER_CLICK => {
            let selector = args.get("selector").and_then(Value::as_str);
            let element_index = args
                .get("elementIndex")
                .and_then(Value::as_u64)
                .and_then(|v| usize::try_from(v).ok());
            builtin_browser::agent_click(app, tab_id, selector, element_index).await
        }
        TOOL_BROWSER_TYPE => {
            let selector = args.get("selector").and_then(Value::as_str);
            let element_index = args
                .get("elementIndex")
                .and_then(Value::as_u64)
                .and_then(|v| usize::try_from(v).ok());
            let clear = args.get("clear").and_then(Value::as_bool).unwrap_or(true);
            let submit = args.get("submit").and_then(Value::as_bool).unwrap_or(false);
            match args.get("text").and_then(Value::as_str) {
                Some(text) => {
                    builtin_browser::agent_type(app, tab_id, selector, element_index, text, clear, submit).await
                }
                None => Err("browser_type 缺少必填参数 text".into()),
            }
        }
        TOOL_BROWSER_SCROLL => {
            let direction = args.get("direction").and_then(Value::as_str).unwrap_or("");
            let amount = args
                .get("amount")
                .and_then(Value::as_i64)
                .and_then(|v| i32::try_from(v).ok());
            builtin_browser::agent_scroll(app, tab_id, direction, amount).await
        }
        TOOL_BROWSER_PRESS_KEY => {
            let key = args.get("key").and_then(Value::as_str).unwrap_or("");
            builtin_browser::agent_press_key(app, tab_id, key).await
        }
        TOOL_BROWSER_HISTORY => {
            let action = args.get("action").and_then(Value::as_str).unwrap_or("");
            builtin_browser::agent_history(app, tab_id, action).await
        }
        other => Err(format!("未知的浏览器控制工具：{other}")),
    };

    let _ = app.emit_to(
        tauri::EventTarget::webview_window("main"),
        "browser:agent-activity",
        json!({ "tool": tool, "status": if outcome.is_ok() { "completed" } else { "failed" } }),
    );

    match outcome {
        Ok(val) => {
            let text = serde_json::to_string_pretty(&val).unwrap_or_else(|_| val.to_string());
            tool_response(true, text)
        }
        Err(err) => tool_response(false, err),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn browser_tool_specs_and_matching_are_consistent() {
        let list = specs();
        assert_eq!(list.len(), ALL_TOOLS.len());
        for spec in &list {
            assert_eq!(spec["type"], "function");
            let name = spec["name"].as_str().unwrap();
            assert!(matches_tool("item/tool/call", &json!({ "tool": name, "namespace": null })));
            assert!(!matches_tool("item/tool/call", &json!({ "tool": name, "namespace": "codex_native" })));
            assert!(!matches_tool("turn/started", &json!({ "tool": name })));
        }
        assert!(!matches_tool("item/tool/call", &json!({ "tool": "unknown_tool", "namespace": null })));
    }

    #[test]
    fn attach_dynamic_tools_merges_without_duplicates_or_clobbering() {
        let mut params = json!({
            "dynamicTools": [{ "type": "function", "name": "existing_tool" }]
        })
        .as_object()
        .unwrap()
        .clone();
        attach_dynamic_tools(&mut params);
        attach_dynamic_tools(&mut params);
        let tools = params["dynamicTools"].as_array().unwrap();
        assert_eq!(tools.len(), 1 + ALL_TOOLS.len());
        assert_eq!(tools[0]["name"], "existing_tool");
    }
}
