# 设置「连接（MCP 服务器）」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`），直接只读读取安装目录 `app.asar` 并计算整包 SHA-256 为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整来源清单、16 个内部资源 SHA-256、6 枚官方 SVG 片段、样式规格与 65 条 `zh-CN` 词条保存在 [source-manifest.json](../../../.ref/parity/16/connections-26.1120/source-manifest.json)。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 分区路由归属与副标题 | 官方 `213158.82bf454781.js#K1hT`（`mcp-settings` + `settings.section.mcp-settings.subtitle`「连接外部工具和数据来源」）与 `623136.6836bc50cb.js#e8`；官方 `connections` 为远程主机 `RemoteConnectionsSettings` | 本仓库保留既有 [SettingsView.tsx](../../../src/components/SettingsView.tsx) 的 `connections`（「连接」）入口挂载 [McpSettings.tsx](../../../src/components/McpSettings.tsx)（独立页展示官方副标题「连接外部工具和数据来源」，`embedded` 模式供插件管理复用隐藏外层标题与搜索框），未改动共享外壳 |
| 服务器分组列表、排序、内建隐藏与状态徽章 | `623136.6836bc50cb.js#e8,tn,tr`（`I1T` 隐藏 `codex_app`/`codex_apps`、`服务器` / `来自插件` 分组、空态不重复渲染页头「添加服务器」、`RVZl` 16×16 图标重启按钮、`ozCc` 16×16 添加图标、`ZOYk` 16×16 齿轮设置图标、`F0xz` 32×20 启禁开关） | [McpSettings.tsx](../../../src/components/McpSettings.tsx) 与 [McpSettings.css](../../../src/components/McpSettings.css) 嵌入 6 枚官方矢量与 `16px` 圆角列表卡片；界面列表隐藏 `codex_app`/`codex_apps`（客户端数据层 [mcpSettings.ts](../../../src/mcpSettings.ts) 仍保留以保护既有配置）；[mcpStatus.ts](../../../src/mcpStatus.ts) 仅在 `runtimeStatus === "connected"` 且无 `toolsError` 时显示「已连接」，否则据实展示「启动中…」「连接失败」「连接已取消」「需要身份验证」「工具发现失败」「已禁用」「尚未启动」「已读取目录（N 个工具）」或「已配置」 |
| STDIO / 流式 HTTP 编辑、空占位行与重复键校验 | `623136.6836bc50cb.js#e3,e1,eD,eL,eU`（`连接至自定义 MCP` / `更新 {name} MCP`、`cUQ9` 返回、`vjxO` 卸载、`eLt2` 文档外链、`settings.mcp.detail.*` 占位提示、数组/键值空行默认显示 1 行占位、`env` 区分大小写、`http_headers`/`env_http_headers` 忽略大小写重复键拦截） | [mcpSettingsState.ts](../../../src/mcpSettingsState.ts) 实现 `findDuplicateMcpKey` 并在 `save()` 中硬拦截；[McpSettings.tsx](../../../src/components/McpSettings.tsx) 渲染 1 行空占位行且不提前污染 `isDirty`，重复键显示官方报错 `请重命名或移除重复的键“{key}”` 与 `aria-invalid` 并禁用「保存」；编辑现有服务器时展示实时运行状态与「刷新状态」单飞按钮 |
| 真实配置读写、CAS、跨窗同步与脏稿保护 | `49792.d8d33ace73.js#B81s,SOLA`（`config/read`、`config/batchWrite`、`mcpServerStatus/list`、引号转义路径、map 键差分、`settings.unsavedChanges.confirmLeave`） | [mcpSettings.ts](../../../src/mcpSettings.ts) 保留 `codex_app`、未知字段与兄弟项，使用用户层 `expectedVersion`（CAS）和写后重读核验，未知送达/被上层覆盖进入 `pending` 不重放写请求；[McpSettings.tsx](../../../src/components/McpSettings.tsx) 保留「继续编辑」/「放弃更改」弹窗、`Escape` 取消、焦点恢复、工作区/连接上下文切换隔离与离页清理 |
| OAuth 登录、MCP 应用数据与远程连接边界 | `623136.6836bc50cb.js#e2,eB`（`mcpServer/oauth/login`、`mcpServer/oauthLogin/completed`、`appServices?.mcpAppSandbox` 清除应用数据）与 `163341` `GrdY.RemoteConnectionsSettings` | 本仓库未接入宿主浏览器 OAuth 回调与 `mcpAppSandbox` 服务：当 `authStatus === "notLoggedIn"` 时明确展示「需要身份验证」及边界提示而不伪造「进行身份验证」假按钮；按官方 null-gate 隐藏「MCP 应用 / 清除所有应用数据」卡片；远程 SSH/WSL/Devices 不在 S20 本分区范围内 |

## 检查与已知边界

- **脚本与类型检查（最近一次源码编辑后均退出 `0`）**：
  - `node scripts/verify-mcp-settings-b.mjs`（退出码 `0`：引号路径、map 键差分、内建/未知/兄弟保留、同名/来源保护、CAS、写后重读与未知送达不重放）
  - `node scripts/verify-mcp-settings-ui-b.mjs`（退出码 `0`：`MCP-B01`–`MCP-B07`，覆盖列表/详情状态、单飞、脏稿守卫、嵌入模式、`codex_app` 隐藏、真实状态徽章、OAuth 边界、占位行与重复键拦截）
  - `node scripts/verify-mcp-status.mjs`（退出码 `0`：`MCN01`–`MCN04`，分页状态查询、错误态与未连接不误报、单飞/离页保护）
  - `node scripts/verify-mcp-output.mjs`（退出码 `0`：`MC01`–`MC06` 与 `10H01`）
  - `node scripts/verify-navigation-continuation.mjs`、`node scripts/verify-settings-ui-correction.mjs`、`node scripts/verify-settings-partitions.mjs`、`node scripts/verify-plugin-management-ui-b.mjs`、`node scripts/verify-plugin-management-detail.mjs`（均退出码 `0`）
  - `npx tsc --noEmit`、`git diff --check`（退出码 `0`）
- **构建、Rust 回归与隔离原生 WebView2 实测（`@verifier` 第 2 轮统一出证，全部退出 `0`）**：
  - 统一复核 `npx tsc --noEmit`、`npm run build`、含本分区 `verify-mcp-settings-b` / `verify-mcp-settings-ui-b` / `verify-mcp-status` / `verify-mcp-output` 在内的 23 项前端/共享脚本全部退出 `0`；`cargo test --manifest-path src-tauri/Cargo.toml` 过滤回归通过（`agent_configuration` 6 passed、`mcp` 6 passed、`review` 31 passed、`memory` 11 passed、`hooks` 0 个匹配单测）；`git diff --check` 退出 `0`。（历史本地动作实测记录见 [16-settings-native-coverage.md](./16-settings-native-coverage.md) 中的 `SA-04`）。
  - 隔离原生 WebView2/CDP 实测（`.ref/native-local-journey/settings-5-units-round2-26.1120`）：5 区 × 4 档视口（`1280×860`、`960×740`、`760×700`、`640×580`）× 浅/深主题共 40 组 `docOverflow=false`、`paneOverflow=false`（`anyOverflow=false`），目视检查 `r2-04-connections-light-1280x860.png`、`r2-09-connections-dark-640x580.png` 等截图正常；重复键 `DUP_ENV` 阻断并提示 `请重命名或移除重复的键“DUP_ENV”`，保存 `iso_echo_mcp` 落盘 `config.toml`，编辑后返回触发 `mcp-discard-dialog`（继续编辑保留 / 放弃更改恢复），冷重启后列表保留 `iso_echo_mcp` 且无待重启角标，并真实显示 `工具发现失败: MCP startup failed: program not found`。
  - 干净 Debug 构建：不带 `--config` 执行 `npx tauri build --debug --no-bundle` 退出 `0`（无残留 `codex-tauri` 进程），产物 `C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `ed60bae12f37da4194f0ec57d856cc208c4572cef12066150c00485d1b9b8a87`。
- **未验边界与验收状态**：
  - 隔离环境未登录真实 ChatGPT 账号，真实 OAuth 登录式 MCP 连接与工具调用未做真实远端集成实测；缺少同环境同客户区官方 `26.1120.6357.0` 运行时配对截图与像素 diff（`score = null`）；浏览器 OAuth 登录流（`mcpServer/oauth/login`）、`mcpAppSandbox` 清理及远程 SSH/WSL/Devices（官方 `connections` 路由）尚未接入。
  - **用户验收状态**：**待用户验收**（未提交推送，未运行托管 CI）。
