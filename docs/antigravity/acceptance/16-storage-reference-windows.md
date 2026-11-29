# 设置「存储空间」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`）。直接只读读取安装目录 `C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\app.asar` 并计算 SHA-256，结果为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整来源清单、12 个内部资源哈希、官方向量源码片段与对齐后的 `zh-CN` 词条保存在 [source-manifest.json](../../../.ref/parity/16/storage-26.1120/source-manifest.json)。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 页头与 26.1120 架构口径说明 | `163341.a0e14d03d9.js`（`storage -> 463215#tysq.DeviceStorageSettings`，`settings.nav.deviceStorage`=`设备存储`）与 `49792#lKJY` / `556779.751f3d7241.js` / `settings.chatGpt.storage.*`（`settings.nav.storage`=`ChatGPT 存储空间`，`settings.overview.storage`=`查看你的 ChatGPT 存储空间使用情况，并管理文件`） | [SettingsView.tsx](../../../src/components/SettingsView.tsx) 渲染 `<h1>存储空间</h1>` 与 `StorageSettings`；按 `STG01`–`STG04` 契约，本单元对齐官方 `settings.chatGpt.storage` 云端配额与资料库管理入口，顶部渲染官方概览「查看你的 ChatGPT 存储空间使用情况，并管理文件」，不以本地 `storage_stats_get` 冒充云端配额 |
| 云端配额卡片、进度条与状态态 | `49792#lKJY`（`GET /files/library/storage/usage`：`used_bytes`、`allowed_bytes`、`remaining_bytes`、`is_over_limit`）、`556779` 阈值判定（`full`: `is_over_limit || remaining_bytes <= 0`；`almostFull`: `allowed_bytes > 0 && remaining_bytes / allowed_bytes <= 0.1`）、`979387#FyDI`（加载旋转指示）、`234284#v8Bs` / `ZYH5`（错误与警示图标） | [storageUsage.ts](../../../src/storageUsage.ts) 与 [StorageSettings.tsx](../../../src/components/StorageSettings.tsx)、[StorageSettings.css](../../../src/components/StorageSettings.css) 复用 [SettingsGeneralRows.css](../../../src/components/SettingsGeneralRows.css) 渲染「云端配额」卡片（含「重新读取」、8px 圆角进度条及 `normal` / `almostFull` / `full` 视觉语义）；`allowed_bytes === 0` 时不渲染除零进度条，加载失败/未登录/`chatgpt-service:invalidated`/同步监听异常均显式清除旧快照并提供「重试」/「重试同步」 |
| 管理存储空间与资料库跳转 | `settings.chatGpt.storage.manageStorage`（`管理存储空间`）、`settings.chatGpt.storage.manageDescription.storage`（`管理已存储的内容，释放空间`）、`settings.chatGpt.storage.files`（`文件`）、`settings.chatGpt.storage.images`（`图像`）、`972521.6cec9fea8c.js`（`text-document-light-16` / `photo-on-square-light-16`） | [StorageSettings.tsx](../../../src/components/StorageSettings.tsx) 渲染「管理存储空间」卡片与「文件」/「图像」两行，点击分别触发 `onOpenLibrary("all")` 与 `onOpenLibrary("images")` 进入资料库清理视图；不展示虚构分类统计或无效「升级订阅」按钮 |

## 检查、自验与证据

- **前端单测、静态检查与格式化（最近一次源码编辑后均退出 `0`）**：
  - `node scripts/verify-storage-settings.mjs`（STG01–STG04 安全约束、schema 校验、10% 边界/超限、请求身份与 `chatgpt-service:invalidated`、晚到取消、重试及 26.1120 官方结构/文案回归全通过）
  - `node scripts/verify-settings-ui-correction.mjs`、`node scripts/verify-settings-partitions.mjs`
  - `npx tsc --noEmit`、`git diff --check`
- **构建、Rust 回归与隔离原生 WebView2 实测（`@verifier` 第 3 轮统一审查与出证，全部退出 `0`）**：
  - 全量验证：`npx tsc --noEmit` -> 0；`npm run build` -> 0；第 3 轮 35 项前端/共享脚本全部退出 0；Rust 过滤回归（`pet` 4 passed、`wham_usage_` 6 passed、`storage_usage` 4 passed、`chatgpt_service` 621 passed、`archive` 53 passed）全部退出 0；`git diff --check` -> 0。
  - 隔离原生 WebView2/CDP（`.ref/native-local-journey/settings-8-units-round3-26.1120`）：8 分区 × 4 档视口（`1280×860` / `960×740` / `760×700` / `640×580`）× 浅/深主题共 64 组实测 `docOverflow=false`、`paneOverflow=false`；未登录态 S09 存储空间真实显示 `无法加载存储空间使用情况` + `重试`（`progressCount=0`，无假配额条）；已目视核对代表截图 `r3-06-storage-light-1280x860.png`、`r3-14-storage-dark-640x580.png`。
  - 最终干净无调试端口原生构建（`npx tauri build --debug --no-bundle`）：退出 0，`C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `855970380b9a849346f0216d702a07003937dcd0aa3ba1b73c4c37e669302d37`；`Get-Process codex-tauri` 确认 `0` 残留进程。

## 未验边界与验收状态

- **26.1120 版本结构差异与未纳入项**：官方 `26.1120.6357.0` 已将设置路由 `storage` 转向 `DeviceStorageSettings`（`463215#tysq`，含本地文件夹统计、Worktrees 跳转与子智能体级批量删除旧聊天），本仓仍保留 `settings.chatGpt.storage` 云端配额契约（`STG01`–`STG04`），不引入无后端支撑的本地会话批量删除或虚构分类统计；`升级订阅`（`settings.chatGpt.storage.upgradeStorage`）因无真实结账流程保持隐藏。
- **远端服务与视觉边界**：真实现网已登录账号的 `storage_usage` 已登录配额条与资料库跳转/删除后配额真实刷新、物理键盘/中文 IME 及同环境官方窗口配对截图（`score = null`）仍待后续实测。
- **用户验收状态**：**待用户验收**（未提交推送，未运行托管 CI）。
