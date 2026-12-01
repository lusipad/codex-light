# P06 连接 (`Connections` / `设置 → 编码 → 连接`) — 官方 `26.1120.6357.0` 完整取证、根因诊断与并行实施规格

> **基准版本（只读，零修改）**：
> - 本地只读对照包：`D:\Repos\codex-desktop-native\.ref\reference-desktop-26.1120\app\resources\app.asar`（`416,122,440 B`，Windows 官方 MSIX `OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0` / `package.json` `26.1120.50957`）
> - 离线解包 webview 目录：`D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\assets\`
> - 官方 zh-CN 语言包：`webview/assets/locales/zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`（配对 `keys.4f006d52a0676d42.json.codex-gzip`，共 42,876 词条；完整提取 `settings.remoteConnections.*` + `settings.remoteControlConnections.*` 229 条、`codexMobile.setupDialog.*` 44 条、`codex.remoteHostColorPicker.*` / `codex.remoteConnectionEditor.*` 11 条）
> - 本机真实工具链（只读实测）：`codex-cli 0.165.0`（支持 `--experimental` 协议 Schema 全部 7 个 `remoteControl/*` RPC + `remoteControl/status/changed` 通知）、`C:\WINDOWS\System32\OpenSSH\ssh.exe`（`OpenSSH_for_Windows_9.5p2`）、`C:\WINDOWS\system32\wsl.exe`（检测到真实 WSL2 发行版 `Ubuntu-24.04`（默认）与 `docker-desktop`）、本机 `%USERPROFILE%\.ssh\config` 存在（含 1 个具体 `Host` 别名，未读取或记录任何私密主机/密钥信息）
> **审计日期**：2026-12-01
> **单元状态**：**调研完成（官方基线、设置导航归属、全套 UI/弹窗/IPC/RPC 合同、本仓根因与非重叠并行实施轨道 100% 实证锁定）**

---

## 1. 用户反馈与完整根因诊断（「连接这个功能的内容不对」）

用户上传 `设置 → 编码 → 连接` 实机截图，当前页面显示：
> **MCP 服务器** / `搜索 MCP 服务器` / `服务器：node_repl、openaiDeveloperDocs` / `来自插件：cua_repl` / `+ 添加服务器`

并明确反馈：**「连接这个功能的内容不对」**。

经逐字节核验官方 `26.1120.6357.0` 全量 webview chunk、`app.asar` 主进程源码、`zh-CN` 官方语言包及本仓库全部源码与提交历史，结论 100% 明确：

### 1.1 P0 根因 #1：设置内容与路由彻底错配（`MCP 服务器` 被误塞进 `编码 → 连接`）

1. **官方 `26.1120.6357.0` 中 `连接` 与 `MCP 服务器` 是完全不同的两个功能**：
   - **`编码 → 连接`（`slug: "connections"`，`settings.nav.connections = "连接"`，图标 `globe-light-16`）**渲染的是 **`RemoteConnectionsSettings`（`178725.fe899b0403.js#GrdY`）**——管理**远程连接与跨设备控制**，包含最多 4 个视图标签页：
     1. **`控制此电脑`**（macOS 为 `控制这台 Mac`，子路由 `/settings/connections/computer`）：允许手机或其他已授权设备远程控制本机、已授权客户端列表与撤销、配对向导、`使此电脑保持唤醒` 开关。
     2. **`控制其他设备`**（子路由 `/settings/connections/devices`）：授权本机控制其他已登录 ChatGPT 的设备、设备列表、在线/离线状态、8 位 PIN 码配对/设备发现添加、重命名、删除、详情。
     3. **`SSH`**（子路由 `/settings/connections/ssh`）：从 `~/.ssh/config`（含 `Include`）发现并导入 SSH 别名、手动添加/编辑 SSH 主机（显示名称 + 连接颜色 + 主机名 + 端口 + 无身份验证/身份文件）、连接开关、CLI 版本/认证/重启状态提示、连接详情与远端认证弹窗。
     4. **`WSL`**（子路由 `/settings/connections/wsl`，Windows 存在 WSL2 发行版时显示）：自动发现 Windows WSL2 发行版、连接开关、WSL 内 Codex CLI 安装/版本提示、发行版详情与重启。
   - **`MCP 服务器`（`slug: "mcp-settings"`，`settings.nav.mcp-settings = "MCP 服务器"`）**在官方属于 **`集成`（`integrations`）分组**，绝不在 `编码` 分组下！
   - 更关键的是，官方 `259101.a3c6bc9067.js#ep`（`eB` 过滤）与 `468418.3491a7e111.js@29978`（`eQ` 路由解析）规定：**只要 `集成 → 插件`（`plugins-settings`，副标题「管理插件、技能和 MCP」）处于可见状态，`mcp-settings` 就会从左侧导航隐藏，所有指向 `mcp-settings` 的跳转均重定向至 `/settings/plugins-settings?tab=mcps`！**
2. **本仓库的错配链路（逐行源码定位）**：
   - `src/components/SettingsView.tsx:142`：在历史对齐 6 分组侧栏（`bdd1057` 及之前）时，把原本的 MCP 入口改名/复用成了 `{ slug: "connections", label: "连接", keywords: "connections mcp servers 连接" }`；甚至 `src/components/SettingsNavIcon.tsx:140` 的 `glyph19` 都已经是对的官方 `globe-light-16` 地球图标。
   - `src/components/SettingsView.tsx:795-799`：渲染分支依然把 `activeSection === "connections"` 指向了 `<McpSettings />`，而非远程连接页面！
   - `src/components/SkillsMcpView.tsx:3021`：本项目在 `集成 → 插件`（`plugins-settings`）内**其实早已完整实现了 `MCP` 标签页（`subTab === "mcp"`，支持 `?tab=mcps`）**；但 `SkillsMcpView.tsx:2181` 在插件详情的 `PluginDirectoryIncluded` 点击 MCP「设置」时却硬编码跳转到 `onOpenPluginSettings("connections")`（`src/App.tsx:8902`、`src/components/SettingsView.tsx:816`）。
   - `src/components/QuickSearchModal.tsx:1026-1029`：命令面板把 `connections` 错误地合并写成了 `title: "连接与 MCP 服务 (Connections & MCP)"` / `subtitle: "管理 MCP 服务器连接、运行状态与作用域配置"`。
   - 既有测试 `scripts/verify-plugin-management-detail-parent.mjs:24`、`scripts/verify-plugin-detail-parent.mjs:213`、`scripts/verify-plugin-prompt-host.mjs:127` 也把 MCP 跳转断言固化成了 `"connections"`。

### 1.2 P0 根因 #2：本仓库对官方「连接」的前后端能力目前为 0% 实现

1. **前端 0% 实现**：仓库中不存在 `RemoteConnectionsSettings`、`remoteConnections` 客户端模块、SSH 发现/添加/编辑/颜色/详情弹窗、WSL 连接列表、远程控制 `remoteControl/*` 协议调用或配对/设备管理界面。
2. **Rust 后端 0% 实现**：`src-tauri/src/` 中没有任何 SSH config 解析、SSH 连接配置持久化、SSH 连通性/远端 `codex app-server` 探针与会话管理、Windows `wsl.exe` 发行版发现与 WSL `codex app-server` 启动管理、或 Windows `SetThreadExecutionState` 防休眠实现。`src-tauri/src/app_server.rs` 当前仅支持单实例本机 `AppServerManager`。
3. **现网真实能力核验（2026-12-01 只读探针）**：
   - 本机 `codex-cli 0.165.0` **已内置全部 7 个 `remoteControl/*` 实验 RPC + `remoteControl/status/changed` 通知**；隔离实测 `remoteControl/status/read` 返回真实结果 `{"status":"disabled","serverName":"LUS-PC","installationId":"...","environmentId":null}`；当前 `config/read` 中 `features.remote_control` 默认 `false`。
   - 本机具备真实 `C:\WINDOWS\System32\OpenSSH\ssh.exe`（OpenSSH 9.5p2）、`%USERPROFILE%\.ssh\config`（1 个具体 Host 别名）与 `C:\WINDOWS\system32\wsl.exe`（WSL2 `Ubuntu-24.04`（默认）与 `docker-desktop`）。
   - **唯一无法由 Tauri 原生伪造的官方专有依赖**：`控制其他设备` 客户端注册依赖官方包内专有原生模块 `resources/native/remote-control-device-key.node`（TPM 2.0 硬件非导出 ECDSA P-256 签名）及 OpenAI OAuth Step-Up PKCE + `/codex/remote/control/*` 中继服务。规格必须对此划清诚实边界（见第 8 节）。

---

## 2. 官方 `26.1120.6357.0` 设置侧栏精确归属表与源码锚点

### 2.1 官方 `468418.3491a7e111.js` + `259101.a3c6bc9067.js` 侧栏分组与可见性

官方 `468418@31289`（`eF`）定义 6 个带标题分组（另加无标题 `teams`），其中 **`集成` 与 `编码`** 的精确顺序、slug、中文文案、图标与可见性规则如下：

| 分组（Official Key） | 顺序 | Slug | 官方 `zh-CN` 文案 | 作用域 (`eh`) | 图标锚点 (`259101`) | 官方可见性与路由规则 (`259101#ep` & `468418@29978`) | 本项目现状 |
|---|---|---|---|---|---|---|---|
| **集成**<br>`settings.nav.heading.integrations` | 1 | `plugins-settings` | `插件`（副标题：`管理插件、技能和 MCP`） | `codexOrWorkLocal` | `ef.A` / `Y.t` | `visible: eJ`；可见时收纳 MCP（`?tab=mcps`） | 已在 `集成` 首位，且 `SkillsMcpView` 已有 `MCP` 标签页 |
| 集成 | 2-8 | `file-type-handlers` / `rosalind` / `passwords` / `computer-use` / `chronicle` / `appshots` / `codex-micro` | `查看器` / `GPT-Rosalind` / 密码 / `电脑操控` / `电脑历史记录` / `应用快照` / `Codex Micro` | 各自 gate | 各自 icon | 按平台/能力/Statsig 门控显隐 | 本仓已呈现 `电脑操控`、`应用快照` |
| **集成** | **9** | **`mcp-settings`** | **`MCP 服务器`**（副标题：`连接外部工具和数据来源`） | `codexOrWorkLocal` | `eZ.A` | **`visible: true`，但侧栏过滤 `!("mcp-settings"===e.slug && eJ)`；当 `plugins-settings` 可见时，跳转 `mcp-settings` 自动重定向到 `/settings/plugins-settings?tab=mcps`** | **缺失路由别名**；被误挂到 `编码 → 连接` |
| 集成 | 10-13 | `skills-settings` / `browser-use` / `cloud-computer` / `extension` | `技能` / `浏览器` / 云电脑 / `浏览器扩展程序` | 各自 gate | 各自 icon | `skills-settings` 恒为 `visible: false`（并入插件）；`browser-use` 可见 | 本仓已呈现 `浏览器` |
| **编码**<br>`settings.nav.heading.coding` | 1 | `hooks-settings` | `钩子` | `codexLocal` | `eo.T7m` / `I.D` | `visible: true` | 已在 `编码` 第 1 位 |
| 编码 | 2 | `gateways` | `模型提供商` | `codexLocal` | 独立 icon | Statsig/配置门控 | 未启用（可选） |
| **编码** | **3** | **`connections`** | **`连接`**（ChatGPT 模式下改名 `远程计算机`） | **`codexLocal`** | **`eM.A` / `Q.b` (`z2XX` `globe-light-16`)** | **`visible: e6 && !e1`（`e6 = features.remote_connections \|\| Statsig gate`；`!e1 = 非受限模式`）；路由 `/settings/connections/{computer\|devices\|ssh\|wsl}`** | **入口与地球图标 `glyph19` 已在 `编码` 第 2 位，但正文错误挂载了 `<McpSettings />`！** |
| 编码 | 4-11 | `cloud-settings` / `codex-cloud` / `cloud-environments` / `code-review` / `git-settings` / `local-environments` / `environments` / `worktrees` | `云端偏好设置` / `Codex 云端` / `Codex 云端（旧版）` / `代码审查` / `Git` / `环境` / `云端环境` / `Worktrees` | `codex` / `codexLocal` | 各自 icon | 按云端资格与 gate 显隐 | 本仓已呈现其余编码分区 |

> **关键核实**：本项目 `src/components/SettingsNavIcon.tsx:140` 的 `"connections": glyph19` 矢量路径与官方 `238473.7adc8c1ddd.js#z2XX`（`globe-light-16`，`viewBox="0 0 16 16"`）**逐字符一致**，无需修改图标！

### 2.2 官方 Webview Chunk 与 `app.asar` 主进程模块清单

| 来源路径 | SHA-256（大小） | 模块 / 符号锚点 | 职责与核心行为 |
|---|---|---|---|
| `webview/assets/async/178725.fe899b0403.js` | `ee729c3e34ed...9a61cf` (190,794 B) | `GrdY` (`t8` `RemoteConnectionsSettings`, `eD`, `eL`, `eO`, `eA`, `eG`, `ta`, `tr`, `tu`, `tp`, `tA`, `tw`, `tE`, `tR`, `tk`, `tT`, `tz`, `tU`, `tX`, `tQ`, `tJ`, `t2`)、`lofq`、`RNqs`、`HAL8`、`FjhA`、`jPTz`、`kTQn`、`PIwo`、`W03G`、`lJwT` | **设置 → 编码 → 连接完整页面**：4 个子路由标签页、15 秒自动静默刷新、SSH 发现与手动增删改弹窗、连接颜色选择器、详情弹窗、行内状态/更新/错误提示、远端认证弹窗、控制此电脑设备列表/防休眠/配对向导、控制其他设备授权/发现/8 位 PIN 配对/重命名/删除 |
| `webview/assets/async/543422.a4eb2f105f.js` | `798dec0ccd88...f9597e` (26,162 B) | 共享 SSH 连接编辑表单（同 `lofq`/`RNqs`） | 供侧栏/远端连接右键「编辑连接…」复用的表单块 |
| `webview/assets/async/433468.39c3decf12.js` | `ac8a8ca4c6d9...523443` (42,210 B) | 远端 CLI 认证弹窗（同 `HAL8`） | `login-required` 时触发 ChatGPT OAuth（经 SSH 本地端口 1455 转发）或 API Key 登录 |
| `webview/assets/async/259101.a3c6bc9067.js` | `f4504d1946e4...214341` (142,158 B) | `FRRX#ep`、`uodG`、`eG` 图标表 | 设置分区可见性、`connections` 图标映射、`mcp-settings` 在 `plugins-settings` 可见时隐藏规则 |
| `webview/assets/async/468418.3491a7e111.js` | `20cef005135d...05d9c0` (117,503 B) | `eF` 分组表、`eQ` 重定向（offset `29978`）、`SettingsLayout` | 6 分组定义；`mcp-settings` → `plugins-settings?tab=mcps` 重定向 |
| `webview/assets/async/905476.2fc02d3acb.js` | `20549b033c4b...85811e` (362,404 B) | 设置搜索索引（集成 `kTQn`） | 为 `connections-ssh`、`connections-wsl`、`connections-access-other-devices`、`connections-control-this-mac`、`connections-keep-computer-awake`、`connections-allow-device-connections` 注册搜索项 |
| `webview/assets/async/49792.d8d33ace73.js` | `c54f3a0f5d33...eb02b8` (8,835,129 B) | `remoteControl/*` RPC 映射（offset `2315766`）；`/wham/remote/control/*` HTTP 客户端（offset `2343169`） | 7 个 `remoteControl/*` app-server RPC 路由表；`/wham/remote/control/{clients,client/pair,mfa_requirement}` REST 封装 |
| `webview/assets/async/886197.c743fd93b0.js` | `cc315cf92584...ca5df5` (683,621 B) | `WbV5`（`remoteControl/enable`/`disable`）、`p4`（`power-save-blocker-set`） | 切换远控开关；同步 `keepRemoteControlAwakeWhilePluggedIn` 至原生防休眠器 |
| `webview/assets/async/996150.8aecaf7d1c.js` | `ba4f0e670081...c9f60b` (148,433 B) | `tniZ`（`codexMobile.setupDialog` 5 步配对向导）、`UIre` | 本机远程控制设置向导：`initial` → `mfa-required` → `allow-host` → `waiting`（手机/电脑指引+QR/PIN）→ `connected` |
| `webview/assets/async/163341.a0e14d03d9.js` | `27e9ccae3768...e3a0e7` (1,203,154 B) | `sidebarElectron.connectionsNavLink`（offset `963454`） | 存在远程连接分组时侧栏可将 `Projects` 分组切换为 `Connections` 分组 |
| `app.asar:.vite/build/early-bootstrap-916-47f4a741fd176386.js` | `app.asar` (4,656,889 B) | `eMQ` (`sshConnections`)、`eDA` (`remoteConnections`)、`JH`/`Jz`/`JY` (SSH config 发现)、`eDX`/`eD0`/`eD1` (WSL/SSH 主机配置)、`eRX`/`eRZ`/`eDj` (远控 REST & TPM 2.0) | 主进程完整连接注册表、持久化键、SSH 发现与 `ssh -G` 解析、WSL 启动命令、远控环境 CRUD、防休眠 `power-save-blocker-set`、重启 `codex-app-server-restart` |
| `app.asar:.vite/build/app-server-host-352-2f5bb39157ce25e1.js` | `app.asar` (335,832 B) | `startRemoteAppServer`（offset `322500`）、`createSshProxyStream`（offset `314467`） | SSH 远端探查 `command -v codex`（exit 86 → `remote-codex-not-found`）、`codex --version`（最低 `0.141.0`）、启动远端 `codex -c features.code_mode_host=true app-server --listen unix://` 并经 SSH 代理 WebSocket |
| `app.asar:.vite/build/early-bootstrap-824-73049028835f2e68.js` | `app.asar` (286,046 B) | `98197` (`E`, `I`, `C`, `B`, `W`, `H`, `U`) | Windows `wsl.exe --status` / `--list --verbose` 执行、UTF-16LE/BOM 解码、筛选 WSL2 发行版并置顶默认发行版、`wsl.exe -d <distro> -- /usr/bin/bash -lc "exit 0"` 可用性探针 |

---

## 3. 官方 `连接` (`RemoteConnectionsSettings`) 逐控件完整规格

### 3.1 页面骨架、子路由与标签栏 (`178725#t8`, `jPTz`, `uodG#HZ`)

1. **主标题**：`<h1>` 显示 `连接`（`settings.section.connections`，28px / 500，无副标题 `subtitle = null`）。
2. **标签栏（`R.T` 分段控件，`size="toolbar"`，`aria-label="连接视图"`）**：
   - 严格顺序（`178725#t8` offset `26400`）：
     1. `control-this-mac` → 路径 `/settings/connections/computer`：Windows 文案 **`控制此电脑`**（macOS `控制这台 Mac`），条件 `showControlThisMacTab`（远控可用且未禁止）。
     2. `access-other-devices` → 路径 `/settings/connections/devices`：文案 **`控制其他设备`**，条件 `showControlOtherDevices`（远控可用且未关 gate `782640499`）。
     3. `ssh` → 路径 `/settings/connections/ssh`：文案 **`SSH`**，**始终可见**。
     4. `wsl` → 路径 `/settings/connections/wsl`：文案 **`WSL`**，条件 `wslConnections.length > 0`（仅 Windows 且存在 WSL2 发行版）。
   - **显隐规则**：仅当可见标签数 `>= 2` 时渲染分段标签栏；仅 1 个标签（如仅 `SSH`）时隐藏标签栏直接渲染 `SSH` 分区。
   - **默认回退（`uodG#HZ`）**：若当前 URL 未指定或目标标签不可见，按可用性依次回落（默认在启用远控时优先 `control-this-mac` / `access-other-devices`，否则 `ssh`；访问 `/settings/connections/wsl` 且加载中保持 `wsl`）。
3. **静默自动刷新**：面板挂载期间每 **15 秒**（`15000ms`）在非变更中状态静默刷新 SSH 与远控状态，卸载或切走时通过 `AbortController` + `clearInterval` 彻底释放。
4. **共享视觉与布局规格（与官方 26.1120 扁平发丝线系统一致）**：
   - 继承 `[data-settings-panel]` 扁平白底/深色底 + `1px` `var(--border-default)` 列表分隔线，**严禁**旧版灰色圆角外卡。
   - 区块标题栏（`F.X.Header`）：左侧 14px/500 标题，右侧工具按钮组（`刷新` 图标按钮 + `添加` 主/次按钮）。
   - 空态（`E.A`, `spacing="compact"`）：居中 24px 高矢量插画（`w` SSH 双机、`et` 手机连电脑、`M` 电脑连电脑，颜色 `text-default`）+ 单行说明 + 居中 `添加` / `设置` 按钮。
   - 开关控件：行内连接开关 `size="sm"`（`32×20px` 轨道 / `16px` 圆钮，开启 `var(--accent-blue)`）；详情与设置行开关标准尺寸。
   - 详情弹窗（`tE`）：标题左带主机色点图标，SSH 右上角带编辑铅笔按钮；键值信息卡片 `rounded-xl border border-default`（12px 圆角、行高 `min-h-9`、`border-t` 分隔，点击任意有值单元格复制到剪贴板并弹 Toast `已复制到剪贴板`）。

---

### 3.2 标签页 A：`SSH` (`/settings/connections/ssh`)

#### UI 结构与交互
1. **区块标题**：Windows **`来自此电脑的 SSH 连接`**（macOS `来自这台 Mac 的 SSH 连接`）；列表非空时右上角显示 **`添加`** 按钮（`size="toolbar"`）。
2. **加载态**：`正在加载 SSH 连接…`。
3. **空态**：插画 `w`（笔记本→服务器双机图标）+ `通过 SSH 连接到远程设备` + **`添加`** 按钮。
4. **添加流程（两步联动）**：
   - 点击 **`添加`** 先执行 `sshConnections.discover()` 扫描 `~/.ssh/config`，再打开 **`SSH 发现弹窗` (`eG`)**：
     - 标题：**`添加 SSH 连接`**。
     - 内容：列出所有**尚未添加**的具体 SSH 别名复选行（按字典序排序）；若全部已添加或无 `~/.ssh/config`，显示 `未发现 SSH 连接`。
     - 底栏：左侧 `[刷新]` 图标按钮 + **`手动添加`** 文字按钮（关闭发现弹窗，打开手动新增弹窗 `lofq`）；右侧 **`添加`** 主按钮（至少勾选 1 项可点击，提交后将选中别名保存为 `source: "discovered"` 并自动开启连接 `autoConnect = true`）。
   - **`添加 SSH 连接` / `编辑连接` 弹窗 (`lofq` + `RNqs` + `FjhA`)**：
     - 标题：新增 `添加 SSH 连接`（`size="default"`）；编辑 `编辑连接`（`size="compact"`）。
     - 表单字段：
       1. **`显示名称`**（`displayName`）+ 输入框前置嵌入式 **连接颜色选择器**（`FjhA`，按钮 `aria-label="更改连接颜色"`，弹出面板标题 `连接颜色`，8 色圆点色板，修改全局同步该 `hostId` 颜色）。
       2. **`主机名`**（`sshHost`，placeholder `host.com 或 user@host.com`）；当编辑 `source === "discovered"` 别名连接时，标签变为 **`别名`** 且输入框禁用不可改。
       3. **`SSH 端口 （可选）`**（`sshPort`，仅非别名模式显示）。
       4. **身份验证分段开关**（`aria-label="SSH 身份验证方法"`，仅非别名模式显示）：**`无身份验证`** (`none`) | **`身份文件`** (`identity`)。
       5. **`身份文件路径`**（`identity`，仅 `authMode === "identity"` 时显示）。
     - **6 条严格前端校验（`RNqs.Sk`）**：
       - `displayName.trim() === ""` → `显示名称为必填项`
       - `sshHost.trim() === ""` → `必须填写主机名`
       - `sshPort` 非空且非纯数字 → `SSH 端口必须是整数`
       - `sshPort` 不在 `1..65535` → `SSH 端口必须在 1 到 65535 之间`
       - `authMode === "identity"` 且 `identity.trim() === ""` → `必须填写身份文件路径`
       - 与其它现有连接 `displayName.trim()` 冲突 → `使用此显示名称的连接已存在`
     - 底栏：`取消` + `保存`。新增保存后默认 `autoConnect = true` 并立即触发连接；保存成功弹 Toast `远程连接已保存`，若保存成功但连接失败弹错误 Toast `已保存 {name}，但未能通过 SSH 连接`。
5. **连接列表行 (`tA`)**：
   - 左侧：主机颜色图标 + `displayName`（加粗）+ 副标题行：
     - 状态文案：`已连接` / `正在连接` / `已断开连接` / `需要登录` / `未安装 Codex CLI` / `需要更新` / `需要重新启动` / `正在重启` / `错误`。
     - 行内动作/提示（`tp`）：
       - 远端已安装新版本且需重启：`重启以更新你的 CLI 版本`（`重启` 可点击触发 `restart` + 悬浮 `有可用更新：{installedVersion}。当前运行版本：{currentVersion}`）。
       - 版本过低：`更新 CLI 版本` + 信息图标悬浮 `最低要求版本：{minRequiredVersion}。当前安装版本：{currentVersion}`。
       - SSH 失败：`SSH 连接失败` + 信息图标悬浮具体 `error.message`（`错误详情`）+ `重新连接` 快捷按钮。
       - 需登录：`需要登录` + `登录 Codex` 快捷按钮（打开远端认证弹窗 `HAL8`）。
   - 右侧控件：
     - （可选）遥控器图标按钮（`通过手机或其他设备控制`，仅当已连接且支持远控时显示）。
     - `autoConnect` 开关（`aria-label="连接 {connectionName}"`）：打开即执行连接，关闭即断开；失败弹 Toast `未能连接到远程设备` / `未能断开与远程设备的连接`。
     - `…` 操作菜单（`aria-label="{connectionName} 操作"`）：
       - `详情`（打开 `tE` 详情弹窗）
       - `编辑连接`（打开 `lofq` 编辑弹窗）
       - `重启连接`（当已连接或出错时）
       - `退出`（当远端已认证登录时，调用远端 logout 并转为 `login-required`）
       - `删除`（危险操作，移除连接并清理 `autoConnect` 与颜色）
6. **SSH 详情弹窗 (`tE` + `tz`)**：
   - 字段行：`别名`（仅 `source === "discovered"` 显示）、`主机`、`端口`（空显示 `—`）、`身份文件`（空显示 `—`）、`版本`（仅 `state === "connected"` 且有版本时显示）。
   - 右上角编辑按钮可直接切到 `编辑连接` 弹窗。

---

### 3.3 标签页 B：`WSL` (`/settings/connections/wsl`)

1. **显示条件**：仅 Windows 平台且检测到至少 1 个 WSL2 发行版时显示该标签页。
2. **区块标题**：**`WSL 连接`**（**无 `添加` 按钮**——完全由本机 `wsl.exe` 自动发现）。
3. **加载态**：`正在加载 WSL 连接…`。
4. **发现规则（`early-bootstrap-824` + `early-bootstrap-916`）**：
   - 执行 `wsl.exe --status` 验证 WSL 可用，再执行 `wsl.exe --list --verbose`（隐藏窗口，带 UTF-16LE BOM / UTF-8 BOM / 零字节启发式解码）。
   - 解析表格跳过首行表头，筛选 **VERSION === `2`** 的发行版；带 `*` 的默认发行版排在首位。
   - 生成固定 ID：`hostId = "remote-wsl:" + distro`，`displayName = "WSL: " + distro`，`source = "wsl"`。
   - 连接探查/启动命令：`wsl.exe -d <distro> --exec /usr/bin/bash -lc '<PATH setup>; if ! command -v codex >/dev/null 2>&1; then ... exit 127; fi; exec codex -c features.code_mode_host=true -c windows.sandbox='\''unelevated'\'' app-server --analytics-default-enabled'`。
   - 对非交互辅助发行版（如本机实测存在的 `docker-desktop`，其无 `/usr/bin/bash`）探测失败时应返回清晰状态/错误而非假成功，且不阻塞默认 `Ubuntu-24.04` 发行版的发现与连接。
5. **行交互与详情**：
   - 复用 `tA` 列表行：**无** `编辑连接` / `删除` 菜单项（自动发现项不可删除）；保留 `详情`、`重启连接`、`退出`（已登录时）与 `连接 WSL: <distro>` 开关。
   - WSL 专属错误与更新文案：`WSL 连接失败`、`打开你的 WSL 发行版，并将 Codex CLI 更新到 {minRequiredVersion} 或更高版本。当前已安装：{currentVersion}`。
   - 详情弹窗（`tz`）：`发行版`（`distro`）、`版本`（已连接时显示 WSL 内 `appServerVersion`）。

---

### 3.4 标签页 C：`控制此电脑` (`/settings/connections/computer`)

1. **分区 1：`可控制此电脑的设备`**（macOS `可控制这台 Mac 的设备`）：
   - **未完成引导 / 未启用态 (`setup`)**：
     - 居中插画 `et`（手机→电脑）+ 文案 `通过手机或其他设备控制此电脑`（或一对一配对态 `添加设备以远程控制此电脑`）+ 按钮 **`设置`** / **`添加`**。
     - 点击触发配对/启用流程：调用本机 `codex app-server` 的 **`remoteControl/enable`** 与 **`remoteControl/pairing/start`**（支持生成 `pairingCode` / `manualPairingCode` 8 位 PIN 与 `expiresAt`，并轮询 **`remoteControl/pairing/status`** 直到 `claimed === true`）。
   - **已启用管理态 (`manage`)**：
     - 标题栏右侧：`[刷新]` 图标按钮 + `[添加]` 按钮（重新发起 `remoteControl/pairing/start` 配对新设备）。
     - 首行开关（`eO`）：**`允许连接`**（一对一配对模式）→ 真实调用 `remoteControl/enable` / `remoteControl/disable`，并监听 `remoteControl/status/changed` 通知实时更新！
     - 设备列表（`eA`）：调用 **`remoteControl/client/list`**（入参 `{ environmentId }`），展示每个已授权客户端的 `displayName` / `deviceModel` / `platform` / `上次连接时间 {date}` 与 **`撤销访问权限`** 按钮（调用 **`remoteControl/client/revoke`**，成功 Toast `已撤销设备访问权限`，失败 Toast `无法撤销设备访问权限`）。
     - 加载/空/错误态：`正在加载设备列表` / `添加设备以远程控制此电脑` / `无法加载设备列表`（`请重新登录 ChatGPT，然后重试` 或 `重试加载可控制此电脑的设备` + `重试` 按钮）。
     - 专属错误处理（`W03G`）：`token_invalidated` → `此设备上的 ChatGPT 会话已过期。请重新登录后重试。`；已在线冲突 → `无法启用远程控制`；通用错误 → `无法更新远程控制状态`。
2. **分区 2：`其他设置` (`eL`)**：
   - （非一对一模式时）开关 **`允许发现并控制此设备`**（副标题 `ChatGPT 账户下的已授权设备可以发现并控制此设备`）→ `remoteControl/enable` / `remoteControl/disable`。
   - 开关 **`使此电脑保持唤醒`**（macOS `让这台 Mac 保持唤醒状态`，副标题 `当电脑接通电源且启用远程访问时，防止其进入睡眠状态`）→ 持久化 `keepRemoteControlAwakeWhilePluggedIn` 并同步至 Windows 原生防休眠（仅当接通交流电源且远程控制启用时调用 `SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED)`）；保存失败弹 Toast `无法保存防休眠设置`。

---

### 3.5 标签页 D：`控制其他设备` (`/settings/connections/devices`)

1. **区块标题**：Windows **`可通过此电脑控制的设备`**（macOS `可通过这台 Mac 控制的设备`）；已授权时标题栏右侧显示 `[刷新]` 与 `[添加]`。
2. **官方完整状态机（`t8` + `ta` + `tU` + `tX` + `tJ` + `tQ`）**：
   - **未授权态**：插画 `M` + `从这台计算机访问和控制其他设备` + `[设置]` → 打开授权弹窗 `tU`（`通过此电脑控制其他设备` / `授权此电脑控制已登录你的 ChatGPT 账户的其他设备` / `[在 chatgpt.com 上授权]`）→ 官方 Electron 走 OAuth PKCE 回调 + TPM 2.0 硬件非导出设备密钥注册（`remote-control-device-key.node`）。
   - **未登录态**：`登录 ChatGPT，然后刷新以加载远程控制环境`。
   - **无权限 / 不可用态**：`你无权在此工作空间中使用浏览器远程控制` / `浏览器远程控制暂时不可用`。
   - **已授权列表态**：
     - 空态：`尚未添加设备` + `[添加]`（打开设备发现弹窗 `tX` 或 8 位 PIN 手动配对弹窗 `tJ`）。
     - 设备行（`ta`）：状态点 + 副标题（`已连接` / `在线` / `忙碌` / `正在连接` / `正在初始化安全连接` / `等待设备响应` / `正在确认连接` / `已断开连接` / `离线` / `连接失败` / `需要授权` / `请将远程设备上的 ChatGPT 更新至最新版本`）、连接开关（离线时禁用并悬浮 `此设备已离线。刷新后再检查`）、行内重命名（`PATCH /codex/remote/control/environments/{envId}`）、详情弹窗（`主机`、`操作系统 / 架构`、`版本`、`上次在线`）、删除（仅离线可用，`tQ` 二次确认弹窗，`DELETE /codex/remote/control/environments/{envId}`）。
3. **本项目诚实约束**：因官方 `控制其他设备` 的客户端注册与 WebSocket 中继硬依赖 OpenAI 专有二进制模块 `remote-control-device-key.node`（TPM 2.0 证书链与服务端签发），本客户端**绝不伪造**设备列表、伪造授权成功或伪造 PIN 配对成功（详见第 8 节）。

---

### 3.6 官方 `zh-CN` 核心词条精确对照表（节选关键 45 组）

| 归属 | 官方 Key | 官方 `zh-CN` 准确文案 |
|---|---|---|
| 侧栏 / 标题 | `settings.nav.connections` / `settings.section.connections` | `连接` |
| 侧栏 / 标题 (MCP) | `settings.nav.mcp-settings` / `settings.section.mcp-settings` / `.subtitle` | `MCP 服务器` / `连接外部工具和数据来源` |
| 标签栏 | `settings.remoteConnections.tabs.{ariaLabel,controlThisMac.windows,accessOtherDevices,ssh,wsl}` | `连接视图` / `控制此电脑` / `控制其他设备` / `SSH` / `WSL` |
| SSH 区块 | `settings.remoteConnections.ssh.{header.title.windows,loading,empty}` / `add.short` | `来自此电脑的 SSH 连接` / `正在加载 SSH 连接…` / `通过 SSH 连接到远程设备` / `添加` |
| SSH 发现弹窗 | `settings.remoteConnections.discoveryDialog.{title,empty,refresh,addManually,save,toggleSelection}` | `添加 SSH 连接` / `未发现 SSH 连接` / `刷新` / `手动添加` / `添加` / `选择 {connectionName}` |
| SSH 增改弹窗 | `settings.remoteConnections.dialog.{addTitle,editTitle,apply,cancel,close}` / `field.{displayName,alias,sshHost,sshHost.placeholder,sshPort,optional,identity}` / `authMode.{ariaLabel,none,identity}` | `添加 SSH 连接` / `编辑连接` / `保存` / `取消` / `关闭`；`显示名称` / `别名` / `主机名` / `host.com 或 user@host.com` / `SSH 端口` / `（可选）` / `身份文件路径`；`SSH 身份验证方法` / `无身份验证` / `身份文件` |
| SSH 校验错误 | `settings.remoteConnections.dialog.field.{displayName.error,displayName.duplicateError,sshHost.error,sshPort.intError,sshPort.rangeError,identity.error}` | `显示名称为必填项` / `使用此显示名称的连接已存在` / `必须填写主机名` / `SSH 端口必须是整数` / `SSH 端口必须在 1 到 65535 之间` / `必须填写身份文件路径` |
| 颜色选择器 | `codex.remoteHostColorPicker.{pickerAriaLabel,title,colors}` | `更改连接颜色` / `连接颜色` / `连接颜色` |
| 连接状态与动作 | `threadPage.remoteConnectionStatusBadge.{connected,connecting,disconnected,error,remoteCodexNotFound,unauthed,updateRequired,restartRequired,restarting,login,reconnect,restartNow}` | `已连接` / `正在连接` / `已断开连接` / `错误` / `未安装 Codex CLI` / `需要登录` / `需要更新` / `需要重新启动` / `正在重启` / `登录 Codex` / `重新连接` / `立即重启` |
| 行菜单与提示 | `settings.remoteConnections.{detailsMenu,editConnection,restartConnection,logout,deleteConnection,save.success,save.error,connect.error,disconnect.error,connectAfterSave.error,refresh.success,refresh.error,genericSshError,genericWslError}` | `详情` / `编辑连接` / `重启连接` / `退出` / `删除` / `远程连接已保存` / `无法保存远程连接` / `未能连接到远程设备` / `未能断开与远程设备的连接` / `已保存 {name}，但未能通过 SSH 连接` / `远程连接已刷新` / `无法刷新远程连接` / `SSH 连接失败` / `WSL 连接失败` |
| 详情弹窗 | `settings.remoteConnections.details.{alias,host,port,identity,wslDistro,version,copySuccess}` | `别名` / `主机` / `端口` / `身份文件` / `发行版` / `版本` / `已复制到剪贴板` |
| WSL 区块 | `settings.remoteConnections.wsl.{header.title,loading}` / `updateRequiredInline.{,details,tooltip,wslTooltip}` | `WSL 连接` / `正在加载 WSL 连接…` / `更新 CLI 版本` / `更新详情` / `最低要求版本：{minRequiredVersion}。当前安装版本：{currentVersion}` / `打开你的 WSL 发行版，并将 Codex CLI 更新到 {minRequiredVersion} 或更高版本。当前已安装：{currentVersion}` |
| 控制此电脑 | `settings.remoteConnections.remoteControlClients.{devices.title.windows,setup.description.windows,setup.action,empty.windows,loading,lastSeen,revoke,revoke.success,revoke.error,loadError.title,loadError.retry}` | `可控制此电脑的设备` / `通过手机或其他设备控制此电脑` / `设置` / `添加设备以远程控制此电脑` / `正在加载设备列表` / `上次连接时间 {date}` / `撤销访问权限` / `已撤销设备访问权限` / `无法撤销设备访问权限` / `无法加载设备列表` / `重试` |
| 本机远控与防休眠 | `settings.remoteConnections.localHost.{remoteControl.label,remoteControl.label.oneToOnePairing,remoteControl.description,remoteControlUpdateError,otherSettings.title,keepLive.label.windows,keepLive.description,keepAwakeUpdateError}` | `允许发现并控制此设备` / `允许连接` / `ChatGPT 账户下的已授权设备可以发现并控制此设备` / `无法更新远程控制状态` / `其他设置` / `使此电脑保持唤醒` / `当电脑接通电源且启用远程访问时，防止其进入睡眠状态` / `无法保存防休眠设置` |
| 控制其他设备 | `settings.remoteConnections.accessOtherDevices.{header.title.windows,setup.description,setup.action,empty,loading,unavailable}` / `settings.remoteControlConnections.{authRequired,authorize.tpmUnavailable,rename,deleteDialog.title,deleteDialog.subtitle,deleteDialog.confirm}` | `可通过此电脑控制的设备` / `从这台计算机访问和控制其他设备` / `设置` / `尚未添加设备` / `正在加载设备…` / `浏览器远程控制暂时不可用`；`登录 ChatGPT，然后刷新以加载远程控制环境` / `远程控制需要可用的 TPM 2.0；请联系管理员检查 TPM 的可用性和访问权限` / `重命名` / `删除 {connectionName}？` / `此操作将从 ChatGPT 中移除该环境及其远程控制聊天，且无法撤销。` / `删除` |

---

## 4. 协议、IPC 与配置文件完整契约对照

### 4.1 `codex app-server 0.165.0` 实测支持的真实 RPC（已由 `--experimental` Schema + 隔离进程实证）

| 方法 / 通知 | 方向 | 精确参数与返回 Schema（实测 `0.165.0`） | 用途 |
|---|---|---|---|
| `remoteControl/status/read` | Client → Server | params: `null`<br>result: `{ status: "disabled" \| "connecting" \| "connected" \| "errored", serverName: string, installationId: string, environmentId: string \| null }` | 读取本机远程控制实时状态与环境 ID（**实测可用**） |
| `remoteControl/enable` | Client → Server | params: `{ ephemeral?: boolean } \| null`<br>result: 同上 `RemoteControlEnableResponse` | 启用本机远程控制（允许连接/发现） |
| `remoteControl/disable` | Client → Server | params: `{ ephemeral?: boolean } \| null`<br>result: 同上 `RemoteControlDisableResponse` | 停用本机远程控制 |
| `remoteControl/pairing/start` | Client → Server | params: `{ manualCode?: boolean }`<br>result: `{ environmentId: string, expiresAt: number, pairingCode: string, manualPairingCode?: string \| null }` | 生成设备配对码 / 8 位手动 PIN 码 |
| `remoteControl/pairing/status` | Client → Server | params: `{ pairingCode?: string \| null, manualPairingCode?: string \| null }`<br>result: `{ claimed: boolean }` | 轮询配对码是否已被目标设备认领 |
| `remoteControl/client/list` | Client → Server | params: `{ environmentId: string, cursor?: string \| null, limit?: number \| null, order?: "asc" \| "desc" \| null }`<br>result: `{ data: RemoteControlClient[], nextCursor?: string \| null }` | 列出可控制本机的已授权客户端设备 |
| `remoteControl/client/revoke` | Client → Server | params: `{ environmentId: string, clientId: string }`<br>result: `{}` | 撤销指定客户端的远程控制权限 |
| `remoteControl/status/changed` | Server → Client 通知 | params: `{ status, serverName, installationId, environmentId }` | 实时推送本机远程控制状态变化 |

### 4.2 官方 Electron IPC → 本项目 Tauri Command 等价映射

| 官方 Electron 服务方法 (`app.asar`) | 官方底层实现 | 本项目 Tauri Command (`src-tauri/src/remote_connections.rs`) |
|---|---|---|
| `sshConnections.discover()` | 读取 `%USERPROFILE%\.ssh\config` + 递归 `Include`，过滤通配符 `[!*?[\]]` 与 `colima`，字典序返回别名数组 | `remote_connections_discover_ssh() -> Result<DiscoverSshResult, String>`（支持隔离测试 `ssh_config_path` 覆盖参数或环境变量仅限单测） |
| `sshConnections.save({ remoteConnections })` + `sshConnections.add({ sshAlias })` | 通过 `ssh -G -F ~/.ssh/config <alias>` 解析 `hostname`/`port`/`identityfile`（排除 `github.com`）；持久化到全局状态 | `remote_connections_list() -> Result<RemoteConnectionsSnapshot, String>`<br>`remote_connections_save_ssh(connections: Vec<ManagedSshInput>) -> Result<RemoteConnectionsSnapshot, String>`<br>`remote_connections_add_ssh_aliases(aliases: Vec<String>) -> Result<RemoteConnectionsSnapshot, String>`<br>`remote_connections_delete_ssh(host_id: String) -> Result<RemoteConnectionsSnapshot, String>` |
| `remoteConnections.setAutoConnect({ hostId, autoConnect })` + `codex-app-server-restart` | 持久化 `autoConnect`；SSH 执行远端 `command -v codex`（86 → `remote-codex-not-found`）+ `codex --version`（最低 `0.141.0` → `update-required`）+ `app-server` 握手；WSL 执行 `wsl.exe -d <distro> --exec /usr/bin/bash -lc ... codex app-server` | `remote_connections_set_auto_connect(host_id: String, auto_connect: bool) -> Result<RemoteConnectionStatusResult, String>`<br>`remote_connections_restart(host_id: String, intent: "restart" \| "reconnect") -> Result<RemoteConnectionStatusResult, String>` |
| `wslConnections` 自动发现 | `wsl.exe --status` + `wsl.exe --list --verbose`（UTF-16LE/BOM 解码）→ 筛选 WSL2 发行版、置顶默认 `*` 发行版 | `remote_connections_refresh() -> Result<RemoteConnectionsSnapshot, String>`（合并刷新 SSH 解析状态 + Windows WSL2 列表 + 各主机真实连接状态） |
| `remoteHostColors` | 持久化每个 `hostId` 对应的 8 色枚举 | `remote_connections_set_color(host_id: String, color: Option<String>) -> Result<RemoteConnectionsSnapshot, String>` |
| `power-save-blocker-set` (`keepRemoteControlAwakeWhilePluggedIn`) | Electron `powerSaveBlocker.start("prevent-app-suspension")`（接通电源且远控启用时） | `remote_connections_set_keep_awake(enabled: bool, remote_control_active: bool) -> Result<KeepAwakeState, String>`（持久化偏好 + Windows `GetSystemPowerStatus` 交流电检测 + `SetThreadExecutionState(ES_CONTINUOUS \| ES_SYSTEM_REQUIRED)`，退出/停用时自动复位 `ES_CONTINUOUS`） |

### 4.3 配置文件落盘与隔离策略

- **存储路径**：沿用当前 `CODEX_HOME` 约定，落盘于 **`<CODEX_HOME>/codex-light-remote-connections.json`**（默认 `%USERPROFILE%\.codex\codex-light-remote-connections.json`，隔离测试时自动随 `CODEX_HOME` 环境变量隔离，**绝不污染用户真实 `~/.codex` 或官方 Electron `global-state.json`**）。
- **原子写入**：临时文件 + rename；写前保留未知字段不破坏结构；支持并发安全互斥锁。
- **JSON Schema（v1）**：
  ```json
  {
    "version": 1,
    "sshConnections": [
      {
        "hostId": "remote-ssh-codex-managed:<uuid> | remote-ssh:<alias>",
        "displayName": "dev-box",
        "source": "discovered | codex-managed",
        "alias": "dev-box | null",
        "hostname": "user@host.example.com | null",
        "sshPort": 22,
        "identity": "C:\\Users\\...\\.ssh\\id_ed25519 | null"
      }
    ],
    "autoConnectByHostId": {
      "remote-ssh:dev-box": true,
      "remote-wsl:Ubuntu-24.04": false
    },
    "colorByHostId": {
      "remote-ssh:dev-box": "blue"
    },
    "keepRemoteControlAwakeWhilePluggedIn": false
  }
  ```

---

## 5. 当前仓库完整差距矩阵

| 维度 | 官方 `26.1120.6357.0` 行为 | 当前本仓库状态 | 差距级别 |
|---|---|---|---|
| **设置 → 编码 → 连接正文** | `RemoteConnectionsSettings`（SSH / WSL / 控制此电脑 / 控制其他设备） | `SettingsView.tsx:795` 错误渲染 `<McpSettings />` | **P0（内容完全不对）** |
| **MCP 服务器入口与重定向** | 属 `集成` 分组；`plugins-settings` 可见时隐藏 `mcp-settings` 侧栏项并将跳链重定向到 `plugins-settings?tab=mcps` | `SkillsMcpView` 已有 `MCP` 标签页，但 `SettingsView`、`SkillsMcpView:2181`、`QuickSearchModal:1026` 错误把 MCP 绑在 `connections` | **P0（错链需纠正）** |
| **SSH `~/.ssh/config` 发现与增删改** | `sshConnections.discover/save/add/remove` + `ssh -G` 解析 + 6 项校验 + 颜色选择器 + 详情弹窗 | 0% 实现 | **P0** |
| **SSH 真实连接探测与 CLI 状态** | `ssh` 连接检查 `command -v codex`、`codex --version`（最低 `0.141.0`）、`app-server` 握手、断开/重启/错误详情 | 0% 实现 | **P0** |
| **Windows WSL2 自动发现与连接** | `wsl.exe --list --verbose`（UTF-16LE）筛选 WSL2 发行版、显示 `WSL` 标签页、启动 WSL `codex app-server` 探查版本与连接状态 | 0% 实现（而本机真实装有 `Ubuntu-24.04` 等 WSL2 发行版！） | **P0** |
| **控制此电脑（本机远程控制 + 防休眠）** | `remoteControl/{status/read,enable,disable,pairing/start,pairing/status,client/list,client/revoke}` + `remoteControl/status/changed` + `使此电脑保持唤醒` | 0% 实现（而本机 `codex-cli 0.165.0` 已原生支持全部 7 个 RPC！） | **P1** |
| **控制其他设备（客户端远控中继）** | TPM 2.0 硬件密钥 (`remote-control-device-key.node`) + OAuth Step-Up + `/codex/remote/control/*` | 0% 实现；受官方专有 TPM 原生模块限制，须诚实呈现可用性边界而非伪造 | **P1（诚实降级展示）** |
| **导航图标与搜索索引** | 地球图标 `globe-light-16`；搜索索引覆盖 SSH / WSL / 保持唤醒 / 允许连接 + MCP 搜到 `插件` | 图标 `glyph19` 已 1:1；搜索词条仍把 `connections` 写成 MCP | **P1** |
| **多主机聊天工作区执行（后续阶段）** | 侧栏 `Connections` 分组 + Composer 远程主机切换 + 远端项目创建 | 单机本地 `AppServerManager`（列为 P06 后续 Phase 2，不在本次「修复设置 → 编码 → 连接」范围伪造） | **Phase 2 后续范围** |

---

## 6. 非重叠并行实施轨道与精确跨轨契约

拆分为 **3 条严格零文件重叠的并行实施轨道**，可同时开发且无合并冲突：

| 轨道 | 职责 | 独占文件归属（严格不重叠） | 跨轨道依赖 |
|---|---|---|---|
| **Track A：`connections-rust`** | 实现真实 SSH config 解析与 `ssh -G` 解析、SSH/WSL 配置持久化（遵循 `CODEX_HOME` 隔离）、真实 `ssh.exe` / `wsl.exe` 发现与 `codex app-server` 探针/连接生命周期管理、Windows `SetThreadExecutionState` 防休眠 + 完整 Rust 单测（含 mock/隔离路径测试） | `src-tauri/src/remote_connections.rs`（新建）<br>`src-tauri/src/lib.rs`（仅注册 `mod remote_connections;` 与 7 个 `tauri::command`） | 无（独立先行/并行） |
| **Track B：`connections-routing-client`** | 实现前端契约层 `src/remoteConnections.ts`（Tauri invoke 桥 + `remoteControl/*` app-server RPC 封装 + 官方 `RNqs` 校验/`uodG` 标签回退纯函数）；纠正所有 `connections` ↔ `mcp-settings` ↔ `plugins-settings?tab=mcps` 路由错配与命令面板词条；更新受影响的插件/分区校验脚本 | `src/remoteConnections.ts`（新建）<br>`src/types.ts`<br>`src/components/SettingsView.tsx`<br>`src/components/SkillsMcpView.tsx`<br>`src/components/QuickSearchModal.tsx`<br>`src/App.tsx`<br>`scripts/verify-settings-partitions.mjs`<br>`scripts/verify-plugin-management-detail-parent.mjs`<br>`scripts/verify-plugin-detail-parent.mjs`<br>`scripts/verify-plugin-prompt-host.mjs`<br>`scripts/verify-remote-connections-model.mjs`（新建） | 消费 Track A 的 7 个 Tauri 命令签名与 Track C 导出的 `RemoteConnectionsSettings` 组件 Props 签名 |
| **Track C：`connections-settings-ui`** | 1:1 复刻官方 `178725.fe899b0403.js` 的 `RemoteConnectionsSettings` UI（4 标签页、空/加载/列表/状态/行内更新与错误详情、SSH 发现弹窗、SSH 增改表单+8 色选择器、详情复制卡片、控制此电脑远控/配对码/客户端撤销/防休眠、控制其他设备诚实边界提示、深浅主题与窄窗适配）+ 完整前端组件回归测试 | `src/components/RemoteConnectionsSettings.tsx`（新建）<br>`src/components/RemoteConnectionsSettings.css`（新建）<br>`src/components/RemoteConnectionDialogs.tsx`（新建）<br>`scripts/verify-remote-connections-ui.mjs`（新建） | 仅从 `src/remoteConnections.ts` 导入约定好的类型与函数（可按锁定接口并行开发） |

### 6.1 写死的跨轨道接口契约

#### 1. Track A → Track B（7 个 Tauri Command 精确签名）

```rust
// 均位于 src-tauri/src/remote_connections.rs，并在 lib.rs generate_handler! 注册
#[tauri::command] async fn remote_connections_list(...) -> Result<RemoteConnectionsSnapshot, String>;
#[tauri::command] async fn remote_connections_refresh(...) -> Result<RemoteConnectionsSnapshot, String>;
#[tauri::command] async fn remote_connections_discover_ssh(...) -> Result<DiscoverSshResult, String>;
#[tauri::command] async fn remote_connections_save_ssh(..., connections: Vec<ManagedSshConnectionInput>) -> Result<RemoteConnectionsSnapshot, String>;
#[tauri::command] async fn remote_connections_add_ssh_aliases(..., aliases: Vec<String>) -> Result<RemoteConnectionsSnapshot, String>;
#[tauri::command] async fn remote_connections_set_auto_connect(..., host_id: String, auto_connect: bool) -> Result<RemoteConnectionToggleResult, String>;
#[tauri::command] async fn remote_connections_restart(..., host_id: String, intent: String) -> Result<RemoteConnectionToggleResult, String>;
#[tauri::command] async fn remote_connections_set_color(..., host_id: String, color: Option<String>) -> Result<RemoteConnectionsSnapshot, String>;
#[tauri::command] async fn remote_connections_set_keep_awake(..., enabled: bool, remote_control_active: bool) -> Result<KeepAwakeResult, String>;
```

**核心数据结构（Rust `#[serde(rename_all = "camelCase")]` ↔ TS `src/remoteConnections.ts`）**：
```ts
export type RemoteConnectionSource = "discovered" | "codex-managed" | "wsl" | "remote-control";
export type RemoteConnectionState = "disconnected" | "connecting" | "connected" | "restarting" | "error";
export type RemoteConnectionErrorCode =
  | "remote-codex-not-found"
  | "update-required"
  | "restart-required"
  | "login-required"
  | "ssh-unreachable"
  | "wsl-unavailable"
  | "connection-failed";

export interface RemoteConnectionError {
  code: RemoteConnectionErrorCode;
  message: string;
  currentVersion?: string | null;
  minRequiredVersion?: string | null;
  installedVersion?: string | null;
}

export interface RemoteHostRuntimeStatus {
  state: RemoteConnectionState;
  appServerVersion: string | null;
  installedCodexVersion: string | null;
  error: RemoteConnectionError | null;
}

export interface SshConnectionItem {
  hostId: string;
  displayName: string;
  source: "discovered" | "codex-managed";
  sshAlias: string | null;
  sshHost: string;
  sshPort: number | null;
  identity: string | null;
  autoConnect: boolean;
  color: string | null;
  runtime: RemoteHostRuntimeStatus;
}

export interface WslConnectionItem {
  hostId: string; // "remote-wsl:<distro>"
  displayName: string; // "WSL: <distro>"
  source: "wsl";
  distro: string;
  isDefault: boolean;
  autoConnect: boolean;
  color: string | null;
  runtime: RemoteHostRuntimeStatus;
}

export interface RemoteConnectionsSnapshot {
  platform: "windows" | "macos" | "linux";
  sshAvailable: boolean;
  wslAvailable: boolean;
  ssh: SshConnectionItem[];
  wsl: WslConnectionItem[];
  keepRemoteControlAwakeWhilePluggedIn: boolean;
  keepAwakeActive: boolean;
  onAcPower: boolean | null;
}

export interface DiscoverSshResult {
  sshAliases: string[];
  configExists: boolean;
}

export interface ManagedSshConnectionInput {
  hostId: string;
  displayName: string;
  source: "discovered" | "codex-managed";
  alias: string | null;
  hostname: string | null;
  sshPort: number | null;
  identity: string | null;
}

export interface RemoteConnectionToggleResult {
  snapshot: RemoteConnectionsSnapshot;
  hostId: string;
  runtime: RemoteHostRuntimeStatus;
}

export interface KeepAwakeResult {
  enabled: boolean;
  active: boolean;
  onAcPower: boolean | null;
}
```

#### 2. Track B → Track C（`RemoteConnectionsSettings` Props 与事件契约）

```ts
export type ConnectionsTabId = "control-this-mac" | "access-other-devices" | "ssh" | "wsl";

export interface RemoteConnectionsSettingsProps {
  connectionIdentity: string;
  accountIdentity?: string;
  connected: boolean;
  initialTab?: ConnectionsTabId | null;
  onNotify?: (message: string, type?: "success" | "error") => void;
}
```
- `App.tsx` 在收到 `remoteControl/status/changed` 服务端通知时派发 `window.dispatchEvent(new CustomEvent("codex:remote-control-status-changed", { detail: params }))`，Track C 直接监听实时刷新「控制此电脑」状态，无需新增耦合 Props。
- `SettingsView.tsx`：
  - `activeSection === "connections"` 挂载 `<RemoteConnectionsSettings connectionIdentity={...} accountIdentity={accountIdentity} connected={appServerStatus.connected} onNotify={onNotify} />`。
  - `initialSection === "mcp-settings"` 或 `onOpenPluginSettings("mcp-settings")` 自动重定向到 `activeSection = "plugins-settings"` 并传 `initialPluginTab="mcp"`（同时更新 URL `?tab=mcps`），确保从插件详情点击 MCP「设置」或从命令面板点击「MCP 服务器」均 1:1 落到 `集成 → 插件 → MCP`，不再错误打开 `编码 → 连接`！

---

## 7. 回归测试与真机 WebView2 验收计划

### 7.1 自动化回归矩阵

| 层级 | 命令 / 脚本 | 必检断言 |
|---|---|---|
| Rust 单元测试 | `$env:CARGO_TARGET_DIR='C:\Users\lus\.cargo-target\codex-desktop-native-p06'; cargo test --manifest-path src-tauri/Cargo.toml remote_connections` | 1) `~/.ssh/config` 解析：单/多别名、递归 `Include`（相对路径与 `~/`）、通配符 `[!*?[\]]` 跳过、`colima` 排除、防循环 `Include`；<br>2) `wsl.exe --list --verbose` UTF-16LE BOM / 无 BOM 零字节解码、仅保留 WSL2、置顶 `*` 默认发行版；<br>3) SSH 连接 CRUD 与 `autoConnect` / `color` / `keepAwake` 原子持久化与隔离 `CODEX_HOME` 往返读回；<br>4) 最低 CLI 版本 `0.141.0` semver 比较（`<0.141.0` → `update-required`，`>=0.141.0` → ok）；<br>5) Windows 防休眠状态切换不 panic 且关闭时归零 |
| 前端纯模型与路由回归 | `node scripts/verify-remote-connections-model.mjs`（新增）<br>`node scripts/verify-settings-partitions.mjs`<br>`node scripts/verify-settings-nav-icons.mjs`<br>`node scripts/verify-plugin-management-detail-parent.mjs`<br>`node scripts/verify-plugin-detail-parent.mjs`<br>`scripts/verify-plugin-prompt-host.mjs` | 1) `RNqs` 全部 6 项 SSH 表单校验（空名/重复名/空主机/非整数端口/越界端口/缺身份文件）；<br>2) 标签可见性与回退规则（`uodG#HZ`）；<br>3) `connections` 挂载 `RemoteConnectionsSettings` 而非 `McpSettings`；<br>4) `mcp-settings` 与插件详情 MCP「设置」正确跳至 `plugins-settings?tab=mcps`；<br>5) 导航图标哈希保持官方 1:1 |
| 前端 UI 交互回归 | `node scripts/verify-remote-connections-ui.mjs`（新增） | 1) 4 标签切换与 Windows 准确中文文案（`控制此电脑` / `控制其他设备` / `SSH` / `WSL`）；<br>2) SSH 空态 → 点击 `添加` → 发现弹窗勾选批量添加 / 切换 `手动添加` → 保存校验与颜色修改 → 详情弹窗复制 → 删除；<br>3) WSL 列表展示（无 `添加`/`编辑`/`删除`）+ 更新提示 Tooltip；<br>4) `控制此电脑` 调用 `remoteControl/status/read` / `enable` / `disable` / `client/list` / `client/revoke` / `pairing/start` + `使此电脑保持唤醒`；<br>5) `控制其他设备` 诚实展示 TPM/授权边界，不伪造设备 |
| 类型、构建与标准门禁 | `npx tsc --noEmit`、`npm run build`、`cargo check --manifest-path src-tauri/Cargo.toml`、`pwsh -NoProfile -File scripts/verify-all.ps1 -Fast`、`git diff --check` | 全部退出码 `0` |

### 7.2 真机 WebView2 原生验收（隔离 `CODEX_HOME` + 新构 Debug EXE）

1. **P06-T1（路由纠偏与视觉基线）**：启动新构原生应用，点击 `设置 → 编码 → 连接`：
   - 页面标题为 `连接`（28px/500），**完全不再出现 MCP 服务器内容**；
   - 在本机（含真实 WSL2 `Ubuntu-24.04`）自动显示分段标签栏（至少含 `控制此电脑` / `控制其他设备` / `SSH` / `WSL`），无横向溢出、无旧版灰卡片；
   - 点击 `集成 → 插件 → MCP`（或通过命令面板搜 `MCP 服务器` / 从插件详情点击 MCP「设置」）正常打开完整 MCP 管理页，原 MCP 功能零退化。
2. **P06-T2（SSH 真实发现、手动增删改与冷重启持久化）**：
   - 在隔离 `CODEX_HOME` 中打开 `SSH` 标签页 → 点击 `添加` → 发现弹窗真实扫描 `~/.ssh/config`（或测试配置），支持勾选导入与点击 `手动添加`；
   - 手动添加一个 SSH 连接（填显示名称、选颜色、填主机/端口/身份文件）→ 核验 6 项表单校验 → 保存后出现于列表；点击 `详情` 核对主机/端口/身份文件并点击复制弹 Toast `已复制到剪贴板`；打开连接开关对不可达测试主机真实返回 `SSH 连接失败` + 具体错误详情（绝不假装已连接）；冷重启应用后配置与颜色完整读回；点击 `删除` 后消失。
3. **P06-T3（Windows WSL2 真实发现与探针）**：
   - 切到 `WSL` 标签页 → 真实列出本机 `WSL: Ubuntu-24.04`（不显示 `添加`/`编辑`/`删除`）；点 `详情` 显示 `发行版: Ubuntu-24.04`；开启开关真实执行 WSL 探针并反馈实际状态（若 WSL 未安装 Codex CLI 则清晰展示 `未安装 Codex CLI`，已安装则返回真实版本与 `已连接`）。
4. **P06-T4（控制此电脑真实 RPC 与防休眠）**：
   - 切到 `控制此电脑` 标签页 → 真实调用 `remoteControl/status/read` 读取本机 `serverName` 与 `status`；若 `features.remote_control` 未启用或未登录 ChatGPT，切换时展示真实服务端错误而非假成功；切换 `使此电脑保持唤醒` 成功落盘并在冷重启后保持一致。
5. **P06-T5（双主题与窄窗验证）**：
   - 在 `1280×860`（浅色/深色）与 `960×700` / `640×580` 窄窗下核验标签栏、列表行、3 个弹窗无裁切、对比度清晰、Escape 关闭与焦点返回正常。

---

## 8. 诚实范围边界（绝不伪造官方专有能力或远端响应）

1. **`控制其他设备` 受限于官方专有 TPM 2.0 原生插件与 OpenAI 远控中继**：
   - 官方 `26.1120.6357.0` 通过 `app.asar` 随附的专有二进制 `resources/native/remote-control-device-key.node`（硬件 TPM 2.0 / Secure Enclave 非导出 ECDSA P-256 密钥）+ ChatGPT OAuth Step-Up PKCE 注册客户端设备，并经 `/codex/remote/control/*` WebSocket 中继控制其他电脑。
   - 本 Tauri 原生客户端**不复刻也不伪造** OpenAI 专有 TPM 硬件注册模块；在 `控制其他设备` 标签页中仅诚实展示官方说明与当前宿主受限状态（`远程控制需要可用的 TPM 2.0` / 当前桌面客户端暂不支持跨设备客户端注册与中继，需使用官方 ChatGPT 桌面端），**严禁**伪造设备列表、假授权成功或假 8 位 PIN 码配对成功。
2. **`控制此电脑` 严格以本机 `codex app-server` 真实返回为准**：
   - `codex-cli 0.165.0` 已完整实现 `remoteControl/*` 7 个 RPC，但实际能否上线至 ChatGPT 远控网关取决于用户是否已登录 ChatGPT 账户、账号/工作空间权限以及 `features.remote_control` 开关。任何来自 `app-server` 的拒绝、未登录、`token_invalidated` 或特性禁用错误都必须原样/按官方中文文案诚实呈现，绝不在本地伪造「已连接」或假客户端列表。
3. **SSH / WSL 连接生命周期与多主机工作区切分（Phase 1 vs Phase 2）**：
   - 本轮 P06（Phase 1）完成 `设置 → 编码 → 连接` 的完整真实配置管理、SSH/WSL 真实发现、真实连通性与 `codex --version` / `app-server` 握手探查、连接状态/重启/断开、详情、颜色、防休眠与本机远控 RPC 闭环。
   - 跨主机的完整聊天工作区路由（侧栏按远程主机分组 `Connections`、Composer 切换远端执行主机、在远端 SSH/WSL 上创建项目与运行对话）涉及重构 `AppServerManager` 为多主机注册表，明确登记为 **P06 Phase 2**，不在本轮界面中以假按钮冒充可用远端项目创建（因此在 Phase 1 的 SSH 行菜单中**不暴露**尚未接通的假「添加远程项目」按钮）。
4. **绝不触碰或修改用户真实 SSH 密钥与 `~/.ssh/config`**：
   - `remote_connections_discover_ssh` 与 `ssh -G` 均严格**只读**读取 `~/.ssh/config`（绝不写入、覆盖或修改用户 `~/.ssh/config` 或私钥文件）；所有新建/编辑的 Codex 托管连接均单独保存在 `<CODEX_HOME>/codex-light-remote-connections.json` 中。
