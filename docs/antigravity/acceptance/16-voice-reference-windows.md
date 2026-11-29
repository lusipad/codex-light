# 设置「语音」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`）。直接只读读取安装目录 `C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\app.asar` 并计算 SHA-256，结果为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整来源清单、14 个内部资源哈希、区域树、门控逻辑与 `zh-CN` 词条保存在 [source-manifest.json](../../../.ref/parity/16/voice-26.1120/source-manifest.json)。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 页头与概览副标题 | `163341.a0e14d03d9.js`（`voice -> TQRq.VoiceSettings`）、`506449.f811b08263.js#TQRq`（`jxU8.P`：`settings.section.voice`「语音」、`settings.overview.voice`「设置语音聊天和听写」） | [SettingsView.tsx](../../../src/components/SettingsView.tsx) 渲染唯一 `<h1>语音</h1>`；[VoiceSettings.tsx](../../../src/components/VoiceSettings.tsx) 与 [VoiceSettings.css](../../../src/components/VoiceSettings.css) 复用 [SettingsGeneralRows.css](../../../src/components/SettingsGeneralRows.css) 卡片容器与 `32px` 区块间距渲染「设置语音聊天和听写」概览行 |
| 「语音聊天」不可用门控 | `506449#TQRq`（`q -> Z`、`mZzD.p`、`ChYf` `voice.realtime`、`settings.general.realtimeVoice`「语音聊天」、`unavailable.label`「语音聊天不可用」、`unavailable.description`「你的账户或工作空间无法使用语音聊天」） | 本项目尚未连接官方实时语音对话服务；[VoiceSettings.tsx](../../../src/components/VoiceSettings.tsx) 按官方 `Z()` 不可用分支在卡片中诚实呈现「语音聊天不可用」与「你的账户或工作空间无法使用语音聊天」，不渲染无消费者声音下拉或全局快捷键捕获控件 |
| 「听写」不可用门控与回退说明 | `506449#TQRq`（`eK`、`tFUl.E9`、`settings.general.dictation`「听写」、`settings.voice.dictation.unavailable.label`「语音输入不可用」、`settings.voice.dictation.unavailable.description`「当前配置不支持听写」） | [VoiceSettings.tsx](../../../src/components/VoiceSettings.tsx) 渲染 `<h2>听写</h2>` 卡片：第 1 行对齐官方「语音输入不可用」/「当前配置不支持听写」；第 2 行以 `role="status"` 说明「尚未连接官方语音设置服务」及 [ComposerBox.tsx](../../../src/components/ComposerBox.tsx) 的浏览器 Web Speech 听写回退边界（仅插入草稿、使用浏览器语言、不会自动发送），全页零 `<input>` / `<select>` / `<button>` / `role="switch"` 假控件 |
| 条件门控隐藏项（常规设备/语言、全局热键、最近录音、词典） | `506449#TQRq`（`DbLy.Z` 麦克风/`voice_main_language` 受 `voice.realtime \|\| dictation.enabled` 门控；`eY` 全局应用听写受 `shortcutScope === "os-global"` 门控；`eW -> ej` 受 `dictationHistory` 门控；`ed` / `eX` 受 ChatGPT 账号或 `dictationDictionary` 门控；`e$`/`eQ` 受 `dictationPlayback`/`dictationSounds` 门控） | `src/` 与 `src-tauri/` 无系统级全局听写热键、`microphoneInputDeviceId`、降低其他应用音量、听写提示音、最近录音与词典宿主消费链路；按官方门控规则与禁止无消费者假开关约定保持隐藏 |

## 检查、自验与证据

- **前端单测与静态检查（作者在最近一次源码编辑后运行，均退出 `0`）**：
  - `npx tsc --noEmit`
  - `node scripts/verify-voice-settings.mjs`（`VS01-VS04` 生产听写回调积累、会话/手工编辑隔离、错误处理 + `VoiceSettings` 26.1120 官方不可用/门控渲染无假控件均通过）
  - `node scripts/verify-settings-ui-correction.mjs`
  - `node scripts/verify-settings-partitions.mjs`
  - `git diff --check`
- **构建、Rust 回归与隔离原生 WebView2 实测（`@verifier` 第 3 轮统一审查与出证，全部退出 `0`）**：
  - 全量验证：`npx tsc --noEmit` -> 0；`npm run build` -> 0；第 3 轮 35 项前端/共享脚本全部退出 0；Rust 过滤回归（`pet` 4 passed、`wham_usage_` 6 passed、`storage_usage` 4 passed、`chatgpt_service` 621 passed、`archive` 53 passed）全部退出 0；`git diff --check` -> 0。
  - 隔离原生 WebView2/CDP（`.ref/native-local-journey/settings-8-units-round3-26.1120`）：8 分区 × 4 档视口（`1280×860` / `960×740` / `760×700` / `640×580`）× 浅/深主题共 64 组实测 `docOverflow=false`、`paneOverflow=false`；S08 语音 `.voice-settings` 内交互控件数 `interactiveCount=0`，诚实展示不可用与 Web Speech 回退说明；已目视核对代表截图 `r3-05-voice-light-1280x860.png`、`r3-13-voice-dark-640x580.png`。
  - 最终干净无调试端口原生构建（`npx tauri build --debug --no-bundle`）：退出 0，`C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `855970380b9a849346f0216d702a07003937dcd0aa3ba1b73c4c37e669302d37`；`Get-Process codex-tauri` 确认 `0` 残留进程。

## 未验边界与验收状态

- **未接入宿主能力（按官方门控保持隐藏或不可用）**：官方实时语音对话（声音选择、语音聊天快捷键）、ChatGPT 语音语言（`/settings/account_user_setting`）、音频输入设备选择（`microphoneInputDeviceId`）、Windows/macOS 系统级全局听写热键与权限引导、降低其他应用音量、听写提示音、最近录音历史及个人/本地词典。
- **Web Speech 回退与视觉边界**：仅在 [ComposerBox.tsx](../../../src/components/ComposerBox.tsx) 保留浏览器/WebView `SpeechRecognition` 草稿听写回退，受 WebView2 麦克风权限与设备支持限制，实机麦克风硬件权限采集、物理键盘/中文 IME 及同环境官方窗口配对截图（`score = null`）未在沙箱实测。
- **用户验收状态**：**待用户验收**（未提交推送，未运行托管 CI）。
