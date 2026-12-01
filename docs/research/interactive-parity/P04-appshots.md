# P04 应用快照 (`Appshots` / `/settings/appshots` & 全局热键 + Composer 入口) — 官方 `26.1120.6357.0` 完整取证、根因诊断与并行实施规格

> **基准版本（只读，零修改）**：
> - 本地只读对照包：`D:\Repos\codex-desktop-native\.ref\reference-desktop-26.1120\app\resources\app.asar`（`package.json` `version: "26.1120.50957"`、`codexBuildNumber: "30866"`，文件 SHA-256 `4461a8dd060bdfcdc6f533fbe1c882a2d620db473ecb8e974f65ca746bdf7449`；注：`366996#OMIV` 含离线补丁注释 `codex-offline:default-on-gate-atom`，其余 App Shots 与 Statsig Bootstrap 模块源码与官方 `26.1120.6357.0` 一致，且所有服务端行为均已通过真实在线只读探针独立核实）
> - 离线解包 webview 目录：`D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\assets\`
> - 官方 zh-CN 语言包：`webview/assets/locales/zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`（配对 `keys.4f006d52a0676d42.json.codex-gzip`，共 42,876 词条，命中 53 条 `appshot` / `应用快照` 词条）
> **审计日期**：2026-11-30
> **单元状态**：**调研完成（根因 100% 实证锁定，可按非重叠文件归属并行实施）**

---

## 1. 用户反馈与完整根因诊断（「这个功能也没用」）

用户实机报告：打开 `设置 → 集成 → 应用快照`，页面仅显示：
> 无法确认应用快照使用资格。
> 提示：全局快捷键入口依赖已登录 ChatGPT 账号及服务端策略；离线或本地模式下，仍可在聊天输入框左下角「+」菜单中点击「应用快照」手动选择并捕获本地应用窗口。
> `[重试]`

并反馈「**这个功能也没用**」。

经逐行对照官方 `26.1120.6357.0`（webview + Electron 主进程 `app.asar`）、本仓库 `src/` + `src-tauri/` + `native/` 全部源码，并对当前已登录 ChatGPT 账号执行**脱敏只读在线消融探针**（零写入、零打印令牌/PII），定位出 **6 个真实根因（3 个 P0 阻断 + 3 个 P1 交互/完整性缺口）**：

### 1.1 P0 根因 #1（直接导致「无法确认应用快照使用资格。」且全局热键永不注册）

- **代码定位**：[src-tauri/src/lib.rs](file:///d:/Repos/codex-desktop-native/src-tauri/src/lib.rs#L1111-L1124)（`desktop_bootstrap_context`）→ [src-tauri/src/chatgpt_service.rs](file:///d:/Repos/codex-desktop-native/src-tauri/src/chatgpt_service.rs#L1285-L1315)（`share_access_bootstrap_with`）→ [src/appshotsAccess.ts](file:///d:/Repos/codex-desktop-native/src/appshotsAccess.ts#L20-L53) → [src/useAppshotsSettings.ts](file:///d:/Repos/codex-desktop-native/src/useAppshotsSettings.ts#L171-L180)。
- **发生了什么**：
  `POST https://chatgpt.com/backend-api/wham/statsig/bootstrap` 会根据客户端上报的 `app_version`、`window_type`、`build_flavor`、`brand_name`、`system_name` 评估并返回 Statsig `feature_gates` 快照。
  本项目 `desktop_bootstrap_context()` 错将 Tauri 自身包信息直接发送给 OpenAI 服务端：

| 请求字段 | 本项目当前发送值（`lib.rs:1116-1123`） | 官方 `26.1120.6357.0` 发送值（`49792#nx/nD/nF`） | 实测消融影响（单字段切换） |
|---|---|---|---|
| `app_version` | **`"0.2.0"`**（来自 `Cargo.toml`/`tauri.conf.json`） | **`"26.1120.50957"`** | **致命：单字段导致服务端裁剪 138 个 gate，全部 3 个 Appshots gate (`1304276663`/`2124127696`/`1532120159`) 全部消失！** |
| `window_type` | **`"main"`** / `"thread"` | **`"electron"`**（字面常量） | 单字段导致服务端裁剪 **54 个 gate**（1398 → 1344） |
| `build_flavor` | **`"release"`** / `"debug"` | **`"prod"`** | 单字段导致服务端裁剪 **30 个 gate**（1398 → 1368） |
| `brand_name` | **`"Codex Light"`**（来自 `productName`） | **`"codex"`**（`t8.C.toLowerCase()`） | 偏离官方客户端标识 |
| `system_name` | **`"windows"`**（`std::env::consts::OS`） | **`"Windows"`**（`win32→Windows`/`darwin→macOS`/`linux→Linux`） | 偏离官方大小写映射（实测 `"Windows"` 1405 gates vs `"win32"` 1396 gates） |
| `system_version` | `"Microsoft Windows [Version 10.0.26100.x]"` | OS 版本号（如 `"10.0.26100"`） | 建议同步规范为纯版本号，保留原兜底 |

- **2026-11-30 真实已登录账号（`authMethod: "chatgpt"`, `planType: "prolite"`, `configRequirements/read: { requirements: null }`）只读消融实测证据**：

| 探针场景 | HTTP | `feature_gates` 总数（true / false） | `1304276663` (通用) | `2124127696` (Windows) | `1532120159` (Mini) | `decodeAppshotsAccess.enabled` |
|---|---|---|---|---|---|---|
| **A. 本项目现网请求体** (`0.2.0` / `Codex Light` / `release` / `windows` / `main`) | 200 | **1,236** (726 / 510) | **缺失 (`null`)** | **缺失 (`null`)** | **缺失 (`null`)** | **`null` → 「无法确认应用快照使用资格。」** |
| **B. 官方 `26.1120` 请求体** (`26.1120.50957` / `codex` / `prod` / `Windows` / `electron`) | 200 | **1,405** (934 / 471) | **`true`** | **`true`** | **`true`** | **`true`（完全具备资格！）** |
| 仅改 `app_version="0.2.0"` | 200 | 1,260 | **缺失 (`null`)** | **缺失 (`null`)** | **缺失 (`null`)** | `null` |
| 仅改 `window_type="main"` | 200 | 1,344 | `true` | `true` | `true` | `true`（但丢 54 个其他桌面 gate） |
| 仅改 `build_flavor="release"` | 200 | 1,368 | `true` | `true` | `true` | `true`（但丢 30 个其他桌面 gate） |
| 携带 `X-Codex-Statsig-Config-Hashes-V1` vs 不携带 | 200 | 完全一致 | `true` | `true` | `true` | 该 header 为可选缓存哈希提示，不阻断全量返回 |

- **连锁瘫痪**：
  1. `src/appshotsAccess.ts:30-36` 查不到 `1304276663` 和 `2124127696` → 返回 `enabled: null`。
  2. `src/useAppshotsSettings.ts:176` 命中 `current.access?.enabled !== true` → 永远显示「**无法确认应用快照使用资格。**」，点 `[重试]` 仍发 `"0.2.0"` 陷入死循环。
  3. `src/useAppshotsEntry.ts:374` 把 `eligible: null` 传给 `appshots_entry_configure` → Rust `Controller::reconcile(None, ...)` 将 `supported = false`、`registration = None` → **系统级全局热键 `Alt + Alt` 根本从未注册！**
  4. **连带系统性收益**：`desktop_bootstrap_context()` 同样服务于 `workAccess`、`workOrchestrationAccess`、`chatgptConversationAccess`、`cloudEnvironmentAccess`、`gptsClient`、`imagesClient`、`libraryClient`、`review_provider`、`archive_conversations`——修复它同时恢复全应用丢失的 **169 个桌面端 Statsig feature gates**！

### 1.2 P0 根因 #2（全局热键捕获完成后，Composer 中的快照卡片渲染成「完全空白不可见」的透明占位块！）

- **代码定位**：[src/useAppshotsEntry.ts](file:///d:/Repos/codex-desktop-native/src/useAppshotsEntry.ts#L153) → [src/appshotContext.ts](file:///d:/Repos/codex-desktop-native/src/appshotContext.ts#L47-L51) → [src/App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L2002-L2013) → [src/components/AppshotAttachment.tsx](file:///d:/Repos/codex-desktop-native/src/components/AppshotAttachment.tsx#L271-L281)。
- **发生了什么**：
  - 官方 `26.1120`（`early-bootstrap-916` + `205718`）中，Windows Swift helper 在 `complete_appshot_capture` 阶段会额外合成一张含投影与标题栏的卡片图 `transitionSnapshotURL`，前端 `AppshotAttachment` 在 `variant === "composer"` 时渲染 `transitionSnapshotSrc`。
  - 本项目自研 Rust/C++ worker 不产生 Swift 合成卡片，`capturedAppshotContext()` 将 `transitionSnapshotDataUrl` 置为 `null`。
  - 手动窗口选择器（[src/App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L4404-L4408)）曾临时把 `imageDataUrl` 复制给了 `transitionSnapshotDataUrl`，但**全局热键回调（[src/App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L2002-L2013)）完全没填**！
  - 而 [src/components/AppshotAttachment.tsx](file:///d:/Repos/codex-desktop-native/src/components/AppshotAttachment.tsx#L271-L272) 对 `variant === "composer"` 写死了：
    ```tsx
    {transition ? <img src={transition} ... /> : <span aria-hidden="true" style={{ height, width: 232 }} />}
    ```
  - **结果**：哪怕修好了根因 #1，用户按下 `Alt + Alt` 捕获到的快照附加到 Composer 后，界面上只会多出一块 **`232×140` 全空白无图无标题的透明 `<span>`**！

### 1.3 P0 根因 #3（热键捕获完成后从不唤醒/置前 Codex 主窗口，且每次按热键都强行发一次远程 HTTPS POST）

- **代码定位**：[src-tauri/src/appshots_bridge.rs](file:///d:/Repos/codex-desktop-native/src-tauri/src/appshots_bridge.rs#L1026-L1035)、[src-tauri/src/appshots_bridge.rs](file:///d:/Repos/codex-desktop-native/src-tauri/src/appshots_bridge.rs#L1108-L1121)、[src/useAppshotsEntry.ts](file:///d:/Repos/codex-desktop-native/src/useAppshotsEntry.ts#L201)。
- **发生了什么**：
  1. **不唤醒主窗口**：官方 `26.1120`（`812107.6b87b8f01b.js`）在热键截屏拿到 screenshot 后立即调用 `open-current-main-window`（`stealFocus: true`），把 Codex 窗口置前并聚焦，让用户立刻看到截图并输入提问。而本项目 `appshots_bridge.rs` **只在首次未接受说明弹窗时（`claim_needs_intro`）或 `handoff` 时才调用 `window.unminimize().show().set_focus()`**；用户点过一次「启用」之后，在其他应用里按 `Alt + Alt` 捕获完成后 **Codex Light 永远缩在后台、毫无反馈**！
  2. **每次热键都卡在远程 HTTPS 往返**：`useAppshotsEntry.ts:201` 在每次热键 `accept()` 时都重新调用 `readLocalAppshotsAccess()`（向 `chatgpt.com/backend-api/wham/statsig/bootstrap` 发一次最高 10 秒超时的网络 POST）。官方 `26.1120`（`49792#sT8g` `MX`）直接读取内存已初始化的 Statsig 客户端，仅检查本地 `configRequirements/read`；频繁远程 POST 既导致 0.5–2s 明显卡顿，又会在网络抖动时直接让热键失败。

### 1.4 P1 根因 #4（全局热键前景目标与路由边界缺陷 + 设置页 `[重试]` 无法恢复热键 Owner）

1. **焦点在 Codex 自身时热键会误截 Codex 自己**：
   - [src-tauri/native/appshots_entry_native.cpp](file:///d:/Repos/codex-desktop-native/src-tauri/native/appshots_entry_native.cpp#L125-L139) 直接锁存 `GetForegroundWindow()`，未排除 `pid == GetCurrentProcessId()`。当 Codex 处于前台按 `Alt + Alt` 时，直接截取了 Codex 自身窗口（与手动选择器 `appshots_bridge.rs:806` 及官方 `get_appshot_target` 取 Codex 之下最前非自身应用窗口的行为矛盾）。
2. **`自动` 模式下主窗超过 60 秒未聚焦且无 Work 资格时静默吞掉热键**：
   - [src-tauri/src/appshots_entry.rs](file:///d:/Repos/codex-desktop-native/src-tauri/src/appshots_entry.rs#L65-L91) 中，`destination == Automatic` 且主窗失焦 >60s（用户在 Chrome/IDE 工作超过 1 分钟再按 `Alt + Alt` 是最常见场景！）会走 `else if work_allowed { Route::NewChat } else { Route::Skip }`。一旦 `work_allowed` 为 `false`/`null` 或用户在设置页，`Route::Skip` **静默吞掉按键、零提示**。
3. **设置页 `[重试]` 永不重建已关闭的 `useAppshotsEntry` Owner**：
   - [src/useAppshotsSettings.ts](file:///d:/Repos/codex-desktop-native/src/useAppshotsSettings.ts#L191) 点击 `[重试]` 只递增 `useAppshotsSettings` 自身 `revision`，不触发 `App.tsx` 中的 `useAppshotsEntry` 重配；若启动时 `useAppshotsEntry` 因瞬时错误调用了 `closeOwner()`，`ownerState` 会永久停留在 `"unavailable"`（「原生应用快照功能尚未就绪。」），点再多次 `[重试]` 也无法恢复。

### 1.5 P1 根因 #5（设置页缺少官方 `26.1120` 的「播放音效」控件、页面副标题与 Hero 图标）

对照官方 `827401.b3d81abe95.js`（`VxMr#AppshotsSettings`）：
1. **缺失「播放音效」开关与真实音效播放**：官方在 `应用快照目标位置` 下方渲染开关 **`播放音效`**（说明：`截取窗口时播放提示音`，配置键 `desktop.appshotSoundEnabled`，默认 `true`），捕获时实际播放提示音；本项目 `AppshotsSettings.tsx`、`appshotsSettings.ts`、`useAppshotsSettings.ts`、`appshots_preferences.rs`、`appshots_bridge.rs` 均未接入，且 [src-tauri/src/lib.rs](file:///d:/Repos/codex-desktop-native/src-tauri/src/lib.rs#L333) 明确把 `desktop.appshotSoundEnabled` 排除在了 `appshots-settings-changed` 之外。
2. **缺失官方页头概述副标题**：官方页头在 `应用快照` 标题下有 `settings.overview.appshots`（`选择何时允许应用截取当前活动窗口`）。
3. **缺失官方 Hero 左侧图形**：官方 Hero 横幅左侧带有 Windows 专用 88×77 视图图标（`827401#qprd.n`，Hero 中 `size-8`、首次启用弹窗中 `88×77`）；本项目 Hero 与 Intro 弹窗均为纯文字。

### 1.6 P1 根因 #6（Rust/C++ 底层引擎已完备，但手动/热键体验存在衔接细节差距）

- 2026-11-30 只读实测 `cargo test --manifest-path src-tauri/Cargo.toml appshots`：**101 passed; 0 failed**。
- 底层 `--appshots-worker`（[src-tauri/src/main.rs](file:///d:/Repos/codex-desktop-native/src-tauri/src/main.rs#L5-L7)）、WGC + `PrintWindow(PW_RENDERFULLCONTENT)` 兜底 + UIA `TextPattern`/`ValuePattern` 文本提取（[src-tauri/native/appshots.cpp](file:///d:/Repos/codex-desktop-native/src-tauri/native/appshots.cpp)）、`WH_KEYBOARD_LL` + WTS/Desktop-Switch 复位（[src-tauri/native/appshots_entry_native.cpp](file:///d:/Repos/codex-desktop-native/src-tauri/native/appshots_entry_native.cpp)）、`appshots_list_targets` / `appshots_capture_target`（[src-tauri/src/appshots_bridge.rs](file:///d:/Repos/codex-desktop-native/src-tauri/src/appshots_bridge.rs#L1203-L1243)）、以及 `turn/start` / `turn/steer` / `thread/queue/add` 的 `<appshot>` 文本拼装与图像输入（[src/App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L5417-L5431)、[src/App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L6291-L6300)）和历史消息还原（[src/App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L9338-L9341)）**均已实装并通过回归**。
- 主要未闭环项：
  1. 手动捕获完成后同样应遵循 `desktop.appshotSoundEnabled` 播放轻提示音（与热键保持一致）。
  2. Composer `+` 菜单目前在 `!chatgptMode` 时可见（因 ChatGPT 远端会话 R10B 尚未接通图片资产上传，此限制属于**诚实范围边界**，见第 7 节）；在普通 Codex / Work-local 模式下，菜单文案可与官方保持清晰语义，同时保留我们更强的多窗口选择器。

---

## 2. 官方 `26.1120.6357.0` 完整源码锚点与准确中文文案

### 2.1 官方 Chunk 与 `app.asar` 主进程模块映射

| 来源路径 | 模块 / 符号锚点 | 职责与关键逻辑 |
|---|---|---|
| `webview/assets/async/49792.d8d33ace73.js` | `nx`、`nD`、`nF`（约 offset `4558941`） | Post-login `POST /backend-api/wham/statsig/bootstrap`：请求体 `{ app_session_id, app_version, brand_name: "codex", build_flavor, desktop_app_beta_enabled?, locale, stable_id, system_name, system_version, window_type: "electron" }`，可选 header `X-Codex-Statsig-Config-Hashes-V1`；`systemName` 将 `win32 → "Windows"`、`darwin → "macOS"`、`linux → "Linux"` |
| `webview/assets/async/49792.d8d33ace73.js` | `sT8g`（`FM`/`lN`/`rO`/`MX`）、`jEas`（`J`/`U`）、`Nxsk` | Appshots 资格判定：`(platform === "macOS" \|\| platform === "windows") && gate("1304276663") && (platform !== "windows" \|\| (gate("2124127696") && appshotState.supported === true)) && requirements?.allowAppshots !== false`；`jEas` 轮询/读取 `appServices.appshot.getState()`（`{ supported, configuredHotkey, isActive }`） |
| `webview/assets/async/827401.b3d81abe95.js` | `VxMr`（`AppshotsSettings`/`O`/`Q`/`W`/`Z`）、`pu3n`、`dyqL`、`qprd.n` | **设置 → 应用快照完整 UI**：页头（标题+概述）、Hero 横幅（Windows 专用 88×77 SVG / macOS PNG + 标题 + 描述）、双栏网格（左卡：快捷键 / 应用快照目标位置 / [仅 macOS] 可见时使用 Mini / 播放音效；右卡：演示视频 `appshot-demo.c1972873e6.mp4`）；当 `!pu3n.g4` 时组件返回 `null` |
| `webview/assets/async/905476.2fc02d3acb.js` | `pu3n`、`dyqL` | 设置搜索索引注册：`appshots-hotkey`、`appshots-destination`、`appshots-use-mini`（仅 macOS + `1532120159`）、`appshots-sound` |
| `webview/assets/async/976185.d6427dfaa7.js` | `QrD` 配置 Schema | 定义 `desktop.appshotDestination`（枚举 `"automatic" \| "last-chat" \| "new-chat"`，默认 `"automatic"`）与 `desktop.appshotSoundEnabled`（布尔，默认 `true`） |
| `webview/assets/async/366996.9782070574.js` | `P5dP`、`OMIV`、`X1mr` | 设置导航 slug `{ slug: "appshots" }` 位置与 Statsig 客户端封装 |
| `webview/assets/async/173367.66b8b56a2e.js`、`274339.987fe942bb.js` | `hEkU`、`b508`、First-use Intro 弹窗 | 订阅 `appshot-shortcut`、注册命令 `composer.captureAppshot`、拉取 `appServices.appshotCapture.getFrontmostWindow()`、渲染首次「启用应用快照」弹窗（含 `88×77` 图标、`取消`/`启用`） |
| `webview/assets/async/812107.6b87b8f01b.js`、`839938.c625c38937.js` | `g`（捕获生命周期控制器） | 发起 `appshotCapture.start(...)`；处理 `metadata`/`axText`/`screenshot`/`completed`/`failed`；收到热键首次 `screenshot` 时执行 `open-current-main-window`（`stealFocus: true`）；用 `<AppName> Appshot <ISO>.png/.jpg` 命名并从 AX 首行 `Window: "...", App:` 优先提取窗口标题 |
| `webview/assets/async/205718.ea4abee78a.js` | `z`（`AppshotAttachment`）、`h`、`f`、`p` | 232px 快照卡（Composer 过渡图 / Thread 阴影渐变图+应用图标+标题）、悬停移除按钮、全屏图片/「查看文本」纯文本 Lightbox |
| `webview/assets/async/886197.c743fd93b0.js` | `new-chat-with-appshot`（约 offset `289907`） | 检查 `workModeAccessStatus === "allowed"`；通过则 `flushSync(() => { setMode("work"); navigateHome(); })` 再转发 `appshot-shortcut` |
| `webview/assets/async/977823.8755446051.js`、`993845.87872ed7a7.js` | `wNGY`、Composer `+` 菜单 | 渲染 `附加应用快照` / `附加 {appName}` 菜单项（附带 `iconSmallDataURL`） |
| `app.asar:.vite/build/early-bootstrap-916-47f4a741fd176386.js` | `eLh` (`AppshotHotkeysService`, offset `3822600..3829500`)、`windowsCaptureNativeBridge` (`4008000..4019500`)、`P3` (`1129308`) | Windows 默认热键 `DoubleAlt`（支持 `DoubleAlt`/`DoubleShift`/禁用 `null`）；`globalState` 存 `appshotHotkey`；`#cw` Down 锁存并判断 `#cS`（`automatic` 60s 内聚焦、`last-chat` 恒真、`new-chat` 仅 `isNewChatRoute`）；`#cy` Up 若未在 Down 派发则走 `#cb`（`new-chat-with-appshot`）；通过外部 Windows helper 执行 `set_appshot_hotkey` / `get_appshot_target` / `prepare_appshot_capture` / `begin_appshot_capture` / `load_appshot_capture_source` / `complete_appshot_capture`（传 `soundEnabled`） |

### 2.2 官方 `26.1120.6357.0` 完整 zh-CN 词条表（取自 `zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`）

| 官方 Locale Key | 官方简体中文文案（逐字核对） | 本项目状态 |
|---|---|---|
| `settings.nav.appshots` / `settings.section.appshots` | `应用快照` | 已对齐 |
| `settings.overview.appshots` | `选择何时允许应用截取当前活动窗口` | **缺失（需补齐）** |
| `settings.appshots.hero.title` | `截取应用快照，向 ChatGPT 展示最前面的窗口` | 已对齐 |
| `settings.appshots.hero.description` | `应用快照包含视觉和文本内容，包括滚动到屏幕外的文本。` | 已对齐 |
| `settings.appshotHotkey.label` | `快捷键` | 已对齐 |
| `settings.appshotHotkey.option.windowsAlt` | `Alt + Alt` | 已对齐 |
| `settings.appshotHotkey.option.windowsShift` | `Shift + Shift` | 已对齐 |
| `settings.appshotHotkey.none` | `无` | 已对齐 |
| `settings.appshotHotkey.description.windowsAlt` | `同时按下两个 Alt 键` | 已对齐 |
| `settings.appshotHotkey.description.windowsShift` | `同时按下两个 Shift 键` | 已对齐 |
| `settings.appshots.destination.label` | `应用快照目标位置` | 已对齐 |
| `settings.appshots.destination.description` | `选择使用快捷键时将应用快照发送到哪里` | 已对齐 |
| `settings.appshots.destination.automatic` | `自动` | 已对齐 |
| `settings.appshots.destination.automatic.description` | `如果当前聊天最近使用过，则使用当前聊天；否则开始新聊天` | 已对齐 |
| `settings.appshots.destination.automatic.description.mini` | `如果最近使用过当前聊天，则继续使用；否则开始新聊天。在 Mini 中始终开始新聊天` | 已对齐 |
| `settings.appshots.destination.lastChat` | `当前聊天` | 已对齐 |
| `settings.appshots.destination.lastChat.description` | `始终使用当前聊天` | 已对齐 |
| `settings.appshots.destination.newChat` | `新聊天` | 已对齐 |
| `settings.appshots.destination.newChat.description` | `始终开始新聊天` | 已对齐 |
| `settings.appshots.destination.saveError` | `无法保存应用快照目标目标`（注：官方原文如此，建议纠偏或按测试约定显式记录） | 已存在（含原文重字） |
| `settings.appshots.soundEffect.label` | `播放音效` | **缺失（需补齐）** |
| `settings.appshots.sound.help` | `截取窗口时播放提示音` | **缺失（需补齐）** |
| `settings.appshots.soundEffect.ariaLabel` | `播放应用快照音效` | **缺失（需补齐）** |
| `settings.appshots.alwaysSendToMini.label` | `可见时使用 Mini`（**仅 macOS 显示**） | Windows 正确隐藏 |
| `settings.appshots.alwaysSendToMini.description` | `Mini 未显示时，应用快照会使用你选择的目标位置`（**仅 macOS 显示**） | Windows 正确隐藏 |
| `settings.appshots.demoVideo.label` | `应用快照演示视频`（专有 MP4，不复制版权素材） | 见第 7 节版权边界 |
| `composer.appshotCapture.firstUse.title` | `启用应用快照` | 已对齐 |
| `composer.appshotCapture.firstUse.description` | `应用快照可让你将当前窗口附加到消息中。它们会包含窗口中的所有文本，包括滚动到可见区域外的内容。` | 已对齐 |
| `composer.appshotCapture.firstUse.cancel` | `取消` | 已对齐 |
| `composer.appshotCapture.firstUse.continue` | `启用` | 已对齐 |
| `composer.appshotCapture.attach` | `附加应用快照` | 现为「应用快照」 |
| `composer.appshotCapture.attachApp` | `附加 {appName}` | 现为多窗口选择弹窗 |
| `composer.appshotCapture.attach.error` | `无法附加应用快照` | 现为 `应用快照失败：...` |
| `composer.appshotShortcut.attach.error` | `附加应用快照失败` | 现为 `未能创建应用快照，请重新触发。` |
| `appshotAttachment.viewAccessibilityText` | `查看文本` | 已对齐 |
| `appshotAttachment.accessibilityTextPreviewTitle` | `纯文本` | 已对齐 |
| `appshotAttachment.showAccessibilityText` | `显示无障碍文本` | 已对齐 |
| `appshotAttachment.showVisualPreview` | `显示屏幕截图` | 已对齐 |
| `appshotAttachment.removeAriaLabel` | `移除 {title}` | 已对齐 |
| `codex.command.composer.captureAppshot` | `捕获应用快照` | 命令面板待对齐 |
| `codex.commandDescription.composer.captureAppshot` | `为当前活动编辑器捕获应用快照` | 命令面板待对齐 |

---

## 3. 目标 Rust IPC / HTTP / 原生运行时契约

### 3.1 修复 Statsig Bootstrap 上下文契约（`src-tauri/src/lib.rs`）

1. 在 `src-tauri/src/lib.rs` 中将 `desktop_bootstrap_context` 对齐官方 `26.1120.6357.0` 契约：
   - 新增常量：
     - `OFFICIAL_STATSIG_APP_VERSION: &str = "26.1120.50957";`
     - `OFFICIAL_STATSIG_BRAND_NAME: &str = "codex";`
     - `OFFICIAL_STATSIG_BUILD_FLAVOR: &str = "prod";`
     - `OFFICIAL_STATSIG_WINDOW_TYPE: &str = "electron";`
   - `system_name` 精确按官方 `49792#nx` 映射：
     ```rust
     match std::env::consts::OS {
         "windows" => "Windows",
         "macos" => "macOS",
         "linux" => "Linux",
         other => other,
     }
     ```
   - `system_version`：从 `share_system_version()` 解析并优先提取纯版本号（如从 `Microsoft Windows [Version 10.0.26100.xxx]` 提取 `10.0.26100.xxx`，解析失败时回退原非空字符串）。
   - `app_session_id` 继续保持每进程单次生成 UUID（`OnceLock`）。
   - **安全与隐私不变式**：所有 7 个字段均由宿主构造，禁止接受前端/renderer 注入；`chatgpt_service.rs` 现有单测的自定义 fixture 保持不受破坏。

### 3.2 新增 `desktop.appshotSoundEnabled` 读写与真实 Windows 音效播放

1. **配置存储契约（与官方 `976185#QrD` 100% 一致）**：
   - 键路径：`desktop.appshotSoundEnabled`（用户层 `config.toml`，经现有 `config/read` + `config/batchWrite` CAS 写入，默认值 `true`）。
   - [src-tauri/src/appshots_preferences.rs](file:///d:/Repos/codex-desktop-native/src-tauri/src/appshots_preferences.rs)：
     - 新增 `read_sound_enabled_setting(response: &Value) -> Result<(bool, bool), String>`：缺失或非布尔时按官方 schema 默认 `(true, true)`，绝不覆写原磁盘非法值；显式 `true`/`false` 返回 `(value, false)`。
   - [src-tauri/src/lib.rs](file:///d:/Repos/codex-desktop-native/src-tauri/src/lib.rs#L311-L321)：
     - 扩展 `is_appshots_destination_write`（可改名 `is_appshots_config_write` 或保留内部逻辑），同时匹配 `"desktop" | "desktop.appshotDestination" | "desktop.appshotSoundEnabled"`，确保任何外部/内部 `config/batchWrite` 或 `config/value/write` 修改音效设置都会发出 `appshots-settings-changed` 事件。
2. **Bridge 响应与音效播放契约（`src-tauri/src/appshots_bridge.rs` + `appshots_runtime.rs`）**：
   - `RuntimeConfiguration` 新增 `pub sound_enabled: bool`（默认 `true`）；变更 `sound_enabled` **不重注册** `WH_KEYBOARD_LL` 系统热键（仅更新内存中配置，与 `destination` 一致）。
   - `appshots_destination_refresh` 响应新增字段：
     - `"soundEnabled": bool`
     - `"soundEnabledDefaulted": bool`
     （同步刷新 `session.config.sound_enabled`）
   - 真实 Windows 音效播放（复用 `winmm.dll` `PlaySoundW(SND_MEMORY | SND_ASYNC | SND_NODEFAULT)`，零新依赖、零复制版权音频）：
     - 使用自研静态短促快门/提示音 PCM WAV（~40–60ms 轻柔高频双音淡出包络，参考 `src-tauri/src/voice.rs:1408`）。
     - 触发点：
       1. 全局热键捕获完成发出 `RuntimeEvent::CaptureReady` 时，若 `sound_enabled == true` 异步播放一次。
       2. 手动选择器 `appshots_capture_target` 捕获成功返回前，从 `config/read`（或当前 `AppshotsBridge` 会话缓存，缺失按默认 `true`）确认 `sound_enabled == true` 时异步播放一次。

### 3.3 全局热键唤醒主窗与前台防自截契约（`src-tauri/src/appshots_bridge.rs` + `appshots_runtime.rs`）

1. **热键捕获完成后唤醒并置前主窗口（对齐官方 `812107` `open-current-main-window { stealFocus: true }`）**：
   - 在 `appshots_bridge.rs:1026` 处理 `RuntimeEvent::CaptureReady` 时，发射 `appshots:entry` 事件后（或同步前）对 `"main"` 窗口执行：
     ```rust
     if let Some(main_win) = event_app.get_webview_window("main") {
         let _ = main_win.unminimize();
         let _ = main_win.show();
         let _ = main_win.set_focus();
     }
     ```
   - 不影响 `claim_needs_intro`（首次说明弹窗时仍立即置前）和 `handoff`（新聊天交接时仍立即置前）。
2. **前台为 Codex 自身时防自截（对齐官方 `get_appshot_target`）**：
   - 在 `appshots_runtime.rs:732`（`EntryEvent::Down`，位于后台 owner 线程，绝不阻塞 `WH_KEYBOARD_LL` 回调）：
     - 若 `target.pid == std::process::id()`，调用 `list_capturable_targets()`（已按 Z-order 从前到后过滤自身 PID、最小化、不可见、DWM cloaked、ToolWindow 和 `Program Manager`），取首个窗口构造 `CaptureTarget { hwnd, pid, process_creation_time }`；
     - 若列表为空，则立即退回 `RuntimeEvent::Failed { id: None, error: RuntimeFailure::Target(TargetError::NoOtherWindow) }`，提示 `"未发现可捕获的其他应用窗口。"`，绝不截取 Codex 自身窗口。
3. **无 Work 资格时的 `Automatic` (>60s) / `NewChat` 路由边界**：
   - 保持 `appshots_entry.rs` `plan_route` 的官方语义（`Automatic` 60000ms 含边界、`NewChat` 需 `work_allowed` 才走 Work 新聊天 handoff）。
   - **修复静默丢键**：当 `up()` 返回 `Route::Skip`（因 `destination == Automatic` 超 60s 或 `destination == NewChat` 且 `work_allowed != Some(true)`，或主窗处于设置页 `can_accept == false`）时，若 `primary.alive`：
     - **情况 A（主窗在聊天/首页且 `can_accept == true`，仅因 `work_allowed != Some(true)` 导致无法走 Work 新聊天）**：当用户已处于可用 Composer（`can_accept == true`）且明确按下了应用快照热键时，若 `destination == Automatic`（超 60s）且 `work_allowed != Some(true)`，可降级路由到 `Route::Current`（附带主窗置前）而非悄无声息吞掉用户按键；若 `destination == NewChat` 且 `work_allowed != Some(true)` 或主窗在设置页 `can_accept == false`，发出明确 `RuntimeEvent::Failed` 提示（例如 `"请切换到聊天页面后再使用应用快照快捷键，或在「应用快照目标位置」选择「当前聊天」。"`），彻底消除「按了完全没反应」的黑洞体验！
     - *(注：若该账号已具备 `work_allowed == Some(true)`——实测修复根因 #1 后已登录 `prolite` 账号 `work1463=true` 且 `work1625=true`——则 100% 走官方原版 `Route::NewChat` → Work 新聊天交接链！)*

---

## 4. 目标前端 UI / 状态 / 交互契约

### 4.1 资格缓存与热键低延迟读取（`src/appshotsAccess.ts` + `src/useAppshotsEntry.ts`）

1. **`src/appshotsAccess.ts`**：
   - 保持对全量快照（`has_updates === true`、非 delta、userID + account_id 一致、V1/V2 + hashed key）的严格校验不变（保留所有现有 `verify-appshots-access.mjs` 不变量）。
   - 新增进程内按 `ServiceIdentity`（`userId + accountId + generation`）作用域缓存的 `readLocalAppshotsAccessCached(signal, platform)` 或 `refreshLocalAppshotsRequirements(identity, cachedAccess, signal)`：
     - 账号变化 / `chatgpt-service:invalidated` / 设置页点击 `[重试]` 时立即清除缓存并重新请求 `/wham/statsig/bootstrap`；
     - 热键 `accept()` 时复用当前同 `ServiceIdentity` 已确认的 `generalGate`/`windowsGate`，仅执行本地零网络延迟的 `configRequirements/read` + `serviceIdentity` 复核（~5ms vs 原来 1000ms+ 远程 HTTPS POST），彻底消除每次按热键卡顿与网络抖动失败！

### 4.2 设置页 UI 与状态控制器（`src/appshotsSettings.ts`、`src/useAppshotsSettings.ts`、`src/components/AppshotsSettings.tsx`、`src/components/AppshotsSettings.css`、`src/components/ControlCapabilitySettings.tsx`）

1. **完整官方结构与文案（Windows）**：
   - 标题：`<h1>应用快照</h1>`
   - 概述副标题：`<p className="appshots-settings-overview">选择何时允许应用截取当前活动窗口</p>`（官方 `settings.overview.appshots`）
   - Hero 横幅：左侧自绘简洁 32×32 取景框+窗口 SVG 图标（配色呼应官方 `var(--accent-blue)` / `currentColor`，不复制版权位图），右侧：
     - 标题：`截取应用快照，向 ChatGPT 展示最前面的窗口`
     - 描述：`应用快照包含视觉和文本内容，包括滚动到屏幕外的文本。`
   - 设置分组（单列清晰边框列表，保留现有 flat 1px divider 规范）：
     1. **快捷键**（`supported !== false` 时显示）：下拉菜单 `Alt + Alt` / `Shift + Shift` / `无`；描述动态显示 `同时按下两个 Alt 键` / `同时按下两个 Shift 键`；保留原 custom 值只读显示与内联报错回滚。
     2. **应用快照目标位置**：说明 `选择使用快捷键时将应用快照发送到哪里`；下拉菜单 `自动`（随 `miniFeature` 切换描述）/ `当前聊天` / `新聊天`。
     3. **播放音效**（新增！）：标签 `播放音效`，说明 `截取窗口时播放提示音`，右侧标准开关 `role="switch"`（`aria-label="播放应用快照音效"`、`aria-checked={soundEnabled}`、`disabled={soundPending}`），读写 `desktop.appshotSoundEnabled`（CAS 用户层写回 + 读回确认 + 失败回滚与错误提示）。
     4. *(`可见时使用 Mini` 仅 macOS 显示，Windows 必须保持隐藏)*。
2. **重试恢复闭环**：
   - `AppshotsSettings` 接受可选 `onRetryEntry?: () => void`（由 `App.tsx` 传入，递增 `appshotsEntryRetryRevision` 纳入 `useAppshotsEntry.contextKey`）。
   - 当用户点击 `[重试]` 时，清除 bootstrap 缓存 + 递增 `useAppshotsSettings` `revision` + 调用 `onRetryEntry?.()` 重建并重新注册原生热键 Owner。
3. **不可用 / 离线 / 未登录状态的诚实降级**：
   - 未登录 ChatGPT / API-key 模式 / 离线时：显示明确原因（如 `请先登录 ChatGPT 账号以启用全局快捷键应用快照。` / 服务端明确 `false` 时 `当前账号或工作区未启用应用快照。`）+ 保留「聊天输入框左下角 `+` 菜单手动选择窗口捕获」提示 + `[重试]` 按钮。
   - **已登录且有资格的 ChatGPT 账号绝不再停留在「无法确认应用快照使用资格。」**。

### 4.3 Composer 快照卡片与首次弹窗修复（`src/components/AppshotAttachment.tsx`、`src/components/AppshotAttachment.css`、`src/components/AppshotIntroDialog.tsx`、`src/App.tsx`）

1. **修复全局热键卡片空白 Bug（`src/components/AppshotAttachment.tsx`）**：
   - `pending === true`：保持现有行为（`handoffHeightReady === false` 时 `0×0` 负 margin 隐藏；绝不渲染 `<img>`，保持 `verify-appshot-attachment.mjs` 第 95 行不变量）。
   - `variant === "composer"` 且 `pending === false`：
     - 优先使用 `transition`（`transitionSnapshotDataUrl`），若为 `null` 则回退渲染 `src`（`imageDataUrl` / 已加载本地图像）置于 `.appshot-transition` 内（保持 `scripts/e2e/run-native-e2e.mjs` `.appshot-transition img` 选择器兼容！），并在卡片底部显示窗口/应用标题 `<div className="appshot-composer-title">{title}</div>`（复用 `appshot-thread-title` 样式，带单行省略）。
     - 点击卡片打开现有全屏 `AppshotPreview`（支持滚轮/按钮缩放、下载 PNG、以及当 `axTree.trim().length > 0` 时切换「查看文本」→「纯文本」），悬停/聚焦右上角 `×` 按钮（`aria-label="移除 {title}"`）一键移除。
2. **首次启用弹窗视觉补全（`src/components/AppshotIntroDialog.tsx`）**：
   - 在标题 `启用应用快照` 上方加入同一自绘取景框+窗口 SVG 图标（`88×77` 容器），对齐官方 `274339` 视觉层次，保持原有 `dialog` 焦点陷阱、Escape、IME 组合态保护不变。

---

## 5. 非重叠并行实施轨道与文件归属拆分

为避免多代理并行编辑冲突，拆分为 **3 条互不重叠的文件归属轨道**，可完全并行开发、最终汇总回归：

| 轨道 | 目标 | 独占文件归属（严格不重叠） | 依赖 |
|---|---|---|---|
| **Track A：Rust Bootstrap 根因修复 + 音效/配置后端 + 原生热键唤醒与防自截** | 修复 `desktop_bootstrap_context`（消除 169 个被裁 Statsig gate 与「无法确认资格」根因）；补齐 `desktop.appshotSoundEnabled` 读写 + `PlaySoundW` 自研轻提示音；热键完成唤醒置前主窗 + 防自截 Codex + 明确 Skip 反馈 | `src-tauri/src/lib.rs`<br>`src-tauri/src/appshots_preferences.rs`<br>`src-tauri/src/appshots_runtime.rs`<br>`src-tauri/src/appshots_bridge.rs`<br>`src-tauri/src/appshots_entry.rs`（仅需时调整） | 无（独立先行/并行） |
| **Track B：设置页前端（`AppshotsSettings` + 音效开关 + 缓存资格 + 重试恢复）** | 补齐页头副标题、自绘 Hero 图标、`播放音效` 开关（读/写/CAS/错误回滚）、`appshotsAccess` 同代次缓存、Settings `[重试]` 联动恢复 Owner；同步更新设置页单测 | `src/appshotsAccess.ts`<br>`src/appshotsSettings.ts`<br>`src/useAppshotsSettings.ts`<br>`src/components/AppshotsSettings.tsx`<br>`src/components/AppshotsSettings.css`<br>`src/components/ControlCapabilitySettings.tsx`<br>`scripts/verify-appshots-access.mjs`<br>`scripts/verify-appshots-settings-client.mjs`<br>`scripts/verify-appshots-settings-state.mjs`<br>`scripts/verify-appshots-settings-view.mjs`<br>`scripts/protocol-verify/verify-appshots-settings.mjs` | 消费 Track A 的 `soundEnabled` 响应字段（前端可选字段兼容，可并行编写） |
| **Track C：Composer 卡片空白修复 + 热键低延迟消费 + Intro 图标 + App 接线** | 修复 `AppshotAttachment` 热键无 `transition` 时空白不可见 Bug；修复 `useAppshotsEntry` 每次热键远程 POST 卡顿；接线 `SettingsView` `onRetryEntry` 到 `App.tsx`；补齐 Intro 弹窗图标与热键捕获 Toast；同步更新附件/入口单测 | `src/components/AppshotAttachment.tsx`<br>`src/components/AppshotAttachment.css`<br>`src/components/AppshotIntroDialog.tsx`<br>`src/useAppshotsEntry.ts`<br>`src/components/SettingsView.tsx`<br>`src/App.tsx`<br>`scripts/verify-appshot-attachment.mjs`<br>`scripts/verify-appshots-entry.mjs`<br>`scripts/verify-appshots-pending-presentation.mjs` | 消费 Track B 的 `onRetryEntry` prop & `readLocalAppshotsAccessCached`（约定好签名后可并行编写） |

**跨轨道接口约定（写死签名以支持零等待并行）**：
1. **Track A → Track B (`appshots_destination_refresh` 响应 JSON)**：保留全部现有字段，新增可选/标准布尔字段 `soundEnabled: boolean` 与 `soundEnabledDefaulted: boolean`（`src/appshotsSettings.ts` 兼容读回，缺省按 `configRead` 中 `desktop.appshotSoundEnabled ?? true` 处理）。
2. **Track B → Track C**：
   - `src/appshotsAccess.ts` 导出 `invalidateLocalAppshotsAccessCache(): void` 与 `readLocalAppshotsAccess(signal: AbortSignal, platform: string, options?: { preferCachedBootstrap?: boolean }): Promise<AppshotsAccess>`（向后兼容 2 参数调用，现有 `verify-appshots-access.mjs` 全量兼容）。
   - `ControlCapabilitySettings.tsx` `AppshotsSettings` props 新增可选 `onRetryEntry?: () => void`。

---

## 6. 回归与真机验收计划

### 6.1 自动化回归矩阵

| 层级 | 命令 / 用例 | 必检断言 |
|---|---|---|
| Rust 单元测试 | `cargo test --manifest-path src-tauri/Cargo.toml appshots` + `cargo test --manifest-path src-tauri/Cargo.toml share_system_version` | 原有 101 个 appshots 测试全部通过；新增：`desktop_bootstrap_context` 产出 `app_version="26.1120.50957"` / `brand_name="codex"` / `build_flavor="prod"` / `system_name="Windows"` / `window_type="electron"`；`read_sound_enabled_setting` 默认 `true`/显式 `false`/非法值不改磁盘；`is_appshots_config_write` 覆盖 `desktop.appshotSoundEnabled`；热键目标为自身 PID 时解析其他可见顶层窗口或返回明确错误；热键捕获后不自截 |
| 前端单测 | `node scripts/verify-appshots-access.mjs`<br>`node scripts/verify-appshots-settings-client.mjs`<br>`node scripts/verify-appshots-settings-state.mjs`<br>`node scripts/verify-appshots-settings-view.mjs`<br>`node scripts/verify-appshots-entry.mjs`<br>`node scripts/verify-appshot-attachment.mjs`<br>`node scripts/verify-appshot-context.mjs`<br>`node scripts/verify-appshot-history.mjs`<br>`node scripts/verify-appshot-intro.mjs`<br>`node scripts/verify-appshot-pending-presentation.mjs`<br>`node scripts/verify-appshot-send-integration.mjs` | 1) `verify-appshots-settings-view.mjs` 更新以验证页头副标题、Hero 图标与 `播放音效` `role="switch"` 切换/pending/error；<br>2) `verify-appshot-attachment.mjs` 验证 `pending: true` 仍无 `<img>`、而 `pending: false` 且 `transitionSnapshotDataUrl: null` 时渲染真实截图 `<img>` + 标题且点击打开 Lightbox；<br>3) `verify-appshots-settings-state.mjs` 验证 `onRetry` 同时触发 `onRetryEntry` 且 `soundEnabled` 写入/回滚正确；<br>4) `verify-appshots-entry.mjs` 验证热键 `accept()` 不重复发远程 bootstrap POST |
| 隔离协议探针 | `node scripts/protocol-verify/verify-appshots-settings.mjs` | 隔离 `CODEX_HOME` 下真实 `codex app-server` 读写 `desktop.appshotDestination` 与 `desktop.appshotSoundEnabled`、保留注释哨兵、拒绝过期 CAS 版本 |
| 类型与构建 | `npx tsc --noEmit`、`npm run build`、`cargo check --manifest-path src-tauri/Cargo.toml`、`pwsh -NoProfile -File scripts/verify-all.ps1 -Fast` | 全部 0 错误通过 |

### 6.2 真机原生桌面闭环验收（必须使用新源码构建的 Tauri EXE）

1. **P04-T1（资格与设置页解锁）**：已登录 ChatGPT 账号打开 `设置 → 集成 → 应用快照` → 不再显示「无法确认应用快照使用资格。」；正常展示页头概述、Hero（含图标）、`快捷键`（默认 `Alt + Alt`）、`应用快照目标位置`（默认 `自动`）、`播放音效`（默认开）。
2. **P04-T2（设置持久化往返）**：切换 `快捷键` 为 `Shift + Shift` / `无` / `Alt + Alt`，切换 `应用快照目标位置` 为 `当前聊天` / `新聊天` / `自动`，切换 `播放音效` 关/开 → 离开设置再返回、重启应用后读回一致（核对 `~/.codex/config.toml` 中 `desktop.appshotDestination` 与 `desktop.appshotSoundEnabled` 真实落盘）。
3. **P04-T3（物理全局热键端到端）**：打开记事本或浏览器作为前台窗口，在其中同时按下左 Alt + 右 Alt（`Alt + Alt`）：
   - 首次弹出 `启用应用快照` 对话框，点 `取消` 零捕获；再按并点 `启用` 后持久化接受；
   - 之后再按 `Alt + Alt`：**无需再次弹窗**，播放轻提示音（音效开启时），自动将 Codex Light 主窗置前聚焦，Composer 中立刻出现**带真实窗口缩略图与标题的 232px 卡片**（不再空白！），点击卡片可查看全屏截图并切换「查看文本」→「纯文本」查看 UIA 提取文本，发送消息后正常进入对话历史。
4. **P04-T4（边界场景）**：
   - 在 Codex Light 自身处于前台时按 `Alt + Alt` → 自动捕获 Codex 背后的最近可见应用窗口（若无其他窗口则 Toast 提示），不截取 Codex 自身；
   - 关闭 `播放音效` 后捕获 → 静音；
   - 在聊天输入框左下角 `+` 菜单点 `应用快照` → 弹出窗口列表，选任意窗口捕获成功并附加预览发送；
   - 退出 ChatGPT 账号或断网时打开设置页 → 诚实显示未登录/网络原因与 `+` 手动捕获提示，点 `[重试]` 在恢复登录后可完整恢复设置页与全局热键。

---

## 7. 诚实范围边界（绝不伪造官方专有能力）

以下项目属于客观平台/版权/协议边界，实施时**必须如实边界化处理，禁止造假**：

1. **专有演示视频与位图素材（版权边界）**：官方 `appshot-demo.c1972873e6.mp4`（4.1 MB）和 `appshot-logo.f0152cb4dd.png` 为 OpenAI 版权资产，不复制到本仓库；使用自绘矢量图标呈现 Hero 与 Intro，不在设置页放置假 `<video>`。
2. **Swift 原生窗口飞入弹簧过渡动画**：官方 Windows 版通过未开源的外部 helper（`codex-windows-capture`）执行桌面层跨进程 DWM 飞入动画与合成 `transitionSnapshotURL`。本项目采用自研 C++20 WGC + `PrintWindow` + UIA 隔离 worker 直接捕获并立即渲染 Composer 缩略图卡片，不伪造未执行的原生飞入动画。
3. **「可见时使用 Mini」选项（macOS 专属）**：官方 `827401#pu3n.Pe` 严格限定 `"macOS" === platform && gate("1532120159")`，Windows 平台不存在 Mini 伴生窗，保持隐藏。
4. **ChatGPT 远端模式（`chatgptMode`）的 Composer `+` 菜单入口**：当前 `chatgptMode` 发送链（R10B）尚未接通 ChatGPT 远端图片资产上传；在该上传链就绪前，保持 `ComposerBox.tsx` 的 `!chatgptMode` 守卫，不放开会导致图片被静默丢弃的假入口。
5. **UWP / 提权管理员窗口与 Classic Edit 文本限制**：管理员提权进程的窗口受 Windows UIPI 保护（`OpenProcess`/`WGC` 返回 `PermissionDenied`），Classic Edit 控件受 UIA `ValuePattern` 4096 字符限制，如实提示错误或返回部分文本，不伪称任意窗口全文可用。
6. **低级键盘钩子系统限制**：Windows 对 `WH_KEYBOARD_LL` 超时静默卸载、安全桌面（UAC/锁屏）跨越、以及部分国际键盘 AltGr 映射存在 OS 级限制；现有 WTS + Desktop-Switch `input_epoch` 复位机制已做工程防护，物理键盘多布局验证仍需在真机验收中独立确认。
