# 设置「已归档的聊天」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`）。直接只读校验安装目录 `app.asar` 的 SHA-256 为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整模块锚点、15 项内部资源大小与 SHA-256 哈希、11 枚官方向量片段、CSS token 与 41 条 `zh-CN` 词条保存在 [source-manifest.json](../../../.ref/parity/16/archived-chats-26.1120/source-manifest.json)。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 页头概览与「全部删除」 | `163341` 路由至 `821345.f51b230a34.js` (`Kf1O.DataControlsSettings`)；概览取自 `settings.overview.archived-chats`（`查找已归档的聊天，并恢复你想继续使用的聊天`）；仅在存在可删除本地归档且筛选符合条件时展示带 `vjxO` 垃圾桶矢量的 `全部删除` 危险操作 | [ArchiveView.tsx](../../../src/components/ArchiveView.tsx) 在 `surface="settings"` 下保留外层 [SettingsView.tsx](../../../src/components/SettingsView.tsx) 的单一 `<h1>已归档的聊天</h1>`，在页头渲染 `.archive-settings-overview` 与带 `vjxO` 矢量的 `全部删除`、`刷新` 按钮；同步兼容 `surface="global"` 独立归档页 |
| 粘性搜索框与类型/排序/项目筛选 | `okCa`（`149528.da61eacc10.js`，`id="archived-tasks-search"`，含 `YwPh` 放大镜与 `QQsF` 清除按钮、`Escape` 清空）；`cbrP` 筛选触发器（`类型`：`全部聊天`/`本地`/`云端`；`排序方式`：`更新时间`/`创建时间`/`字母顺序`）；`QyE3.vg` + `vfD4` 项目选择器（`所有项目` / 项目列表 / `聊天` / `定时任务`） | [ArchiveView.tsx](../../../src/components/ArchiveView.tsx) 与 [ArchiveView.css](../../../src/components/ArchiveView.css) 还原 `32px` 高度 / `10px` 圆角搜索框（含输入法 `isComposing` / `keyCode === 229` 保护与清除按钮）、官方两段筛选菜单（更新为「字母顺序」）及 [GeneralPreferenceSelect.tsx](../../../src/components/GeneralPreferenceSelect.tsx) 项目下拉筛选 |
| 分组头、行结构与操作按钮序 | `111385.fd6068268a.js`（`ZEx5`/`AWNZ`/`f38C`）与 `821345` `e5`/`e6`：全部项目视图按组展示 `vfD4` 文件夹图标、组名（无项目为 `无项目`）、`{count} 个聊天` 及 `fYjx` 三点菜单（`删除 {count} 个本地聊天`）；本地行标题回退 `无标题聊天`、副标题 `{date}, {time}`（项目筛选时附 `• {repo}`），操作序为 `[取消归档]` + `[删除]` | [ArchiveView.tsx](../../../src/components/ArchiveView.tsx) 在 `surface="settings"` 下对分组与行使用官方 SVG（`vfD4`/`fYjx`/`vjxO`/`h6Iv`），本地行按 `[取消归档]`、`[删除]` 顺序渲染（保留 `aria-label="删除已归档的聊天"` 与 `title="永久删除"`），云端来源行按复合 ID 隔离渲染 `取消归档` 与可用 `删除`，`durable` 来源隐藏不支持的删除按钮 |
| 确认弹窗与取消零写入 | `821345` `EvOc`（`settings.dataControls.archivedChats.deleteAllConfirm.*` / `deleteProjectConfirm.*` / `deleteConfirm.*`）与云端删除确认弹层 | `ArchiveDeleteDialog` 对齐 26.1120 官方 `zh-CN` 标题与正文（全量/按项目/单条），原生 `<dialog>.showModal()` 维持默认聚焦「取消」、组字期 `Enter`/`Escape` 拦截、取消/关闭零写入与卸载恢复焦点；`CloudArchiveDeleteDialog` 维持未知结果仅提供只读刷新 |
| 空态、加载、错误与浅/深自适应 | `I7Ou` + `FyDI` 加载行、`evwP` `64px` 最小高空态行、`4ff0598cbb79.css` token；云端任务（[archiveCloudTasks.ts](../../../src/archiveCloudTasks.ts)）、ChatGPT 会话（[archiveConversations.ts](../../../src/archiveConversations.ts)）、Durable 聊天（[archiveDurableChats.ts](../../../src/archiveDurableChats.ts)）与生命周期守卫（[archiveReadLifecycle.ts](../../../src/archiveReadLifecycle.ts)） | [ArchiveView.css](../../../src/components/ArchiveView.css) 移除硬编码深色背景改用主题变量与 `color-mix(...)`，补充 `.archive-settings` `container-type: inline-size` 与 `@container (max-width: 560px)` 响应断点以适配窄窗，加载行使用 `FyDI` 旋转矢量，三类云端读取、分页、未知结果及恢复「查看」条保持真实状态隔离与门控 |

## 检查、脚本自验与证据

- **最近一次源码编辑后的全量归档与类型检查（全部退出 0）**：
  - `node scripts/verify-archived-settings.mjs`（ARS01–08）
  - `node scripts/verify-archive-settings-projection.mjs`（AS01–AS15，含官方「字母顺序」、概览文案、容器断点与本地行按钮序）
  - `node scripts/verify-archive.mjs`
  - `node scripts/verify-archive-actions.mjs`（AA01–AA06）
  - `node scripts/verify-archive-bulk.mjs`（AB01–AB02/AB04–AB09，含官方 26.1120 确认文案与取消零写）
  - `node scripts/verify-archive-cloud-tasks.mjs`、`node scripts/verify-archive-cloud-transport.mjs`、`node scripts/verify-archive-cloud-ui.mjs`
  - `node scripts/verify-archive-conversations.mjs`、`node scripts/verify-archive-conversations-transport.mjs`、`node scripts/verify-archive-conversations-ui.mjs`
  - `node scripts/verify-archive-delete-transport.mjs`、`node scripts/verify-archive-delete-ui.mjs`
  - `node scripts/verify-archive-service.mjs`
  - `node scripts/verify-archive-unarchive-transport.mjs`、`node scripts/verify-archive-unarchive-ui.mjs`
  - 只读兼容：`node scripts/verify-organization-ui.mjs`、`node scripts/verify-settings-ui-correction.mjs`、`node scripts/verify-settings-partitions.mjs`
  - 静态检查：`npx tsc --noEmit`（退出 0）、`git diff --check`（退出 0）
- **构建、Rust 回归与隔离原生 WebView2 实测（`@verifier` 第 3 轮统一审查与出证，全部退出 0）**：
  - 全量验证：`npx tsc --noEmit` -> 0；`npm run build` -> 0；第 3 轮 35 项前端/共享脚本全部退出 0；Rust 过滤回归（`pet` 4 passed、`wham_usage_` 6 passed、`storage_usage` 4 passed、`chatgpt_service` 621 passed、`archive` 53 passed）全部退出 0；`git diff --check` -> 0。
  - 隔离原生 WebView2/CDP（`.ref/native-local-journey/settings-8-units-round3-26.1120`）：8 分区 × 4 档视口（`1280×860` / `960×740` / `760×700` / `640×580`）× 浅/深主题共 64 组实测 `docOverflow=false`、`paneOverflow=false`；未登录态 S07 点击「刷新」后稳定显示三类云端未登录提示，无崩溃或报错泄漏；已目视核对代表截图 `r3-04-archived-chats-light-1280x860.png`、`r3-12-archived-chats-dark-640x580.png`。
  - 最终干净无调试端口原生构建（`npx tauri build --debug --no-bundle`）：退出 0，`C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `855970380b9a849346f0216d702a07003937dcd0aa3ba1b73c4c37e669302d37`；`Get-Process codex-tauri` 确认 `0` 残留进程。

## 未验边界与验收状态

- **已登录云端与物理交互边界**：隔离环境未登录真实 ChatGPT 账号，云端/本地真实归档会话恢复后页脚「查看」跳转与确认删除持久化（本轮由专项脚本覆盖，另见历史 [settings-native-coverage](16-settings-native-coverage.md) SA-02）、物理键盘/中文 IME 及同环境官方窗口配对截图（`score = null`）仍待后续实测。
- **跨设备/未知远端来源**：官方源码支持远程连接主机（remote host）与已启用全部云端开关的服务侧数据；本项目无对应远端主机能力时按真实连接/账号资格门控提示，不以模拟数据填充。
- **用户验收状态**：**待用户验收**（未提交推送，未运行托管 CI）。
