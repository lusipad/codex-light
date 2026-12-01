# Tier 3B — Settings 集成与编码分区（`S18`–`S27` + `gateways` + `cloud-settings` / `codex-cloud`）像素与交互逐项取证审计

> **用户硬性指令**：**「逐个页面对照，像素级复刻，包括功能、交互；做不到的可以置灰，不要自己造新轮子」**
> **基准版本（只读，严禁修改）**：
> - Windows 官方 Codex App **`26.1120.6357.0`**（`package.json` `26.1120.50957`，`codexBuildNumber` `30866`）
> - 官方只读 Webview 资源：`D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\assets\`
> - 官方 `zh-CN` 词库：`locales/keys.4f006d52a0676d42.json.codex-gzip` + `locales/zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`（共 `42,876` 词条，本文全部中文标签与说明均**逐字核对**自该词库）
> - 官方双主题全屏真值参照：`.ref/parity/pixel-26.1120/reference/settings-worktrees-fullpage-{dark,light}-1280x860.{png,json}` 与 Tier 0 实测对比 `.ref/parity/pixel-26.1120/diff/Tier0/settings-worktrees-fullpage-{dark,light}-1280x860-side-by-side.png`
> **审计范围**：Settings `集成`（`S18`–`S21`）+ `编码`（`S22`–`S27` + `gateways` + `cloud-settings` / `codex-cloud`），共 12 个设置单元
> **审计模式**：只读取证（零修改 `src/`、`src-tauri/`、`D:\Repos\codex-app-offline`）
> **审计日期**：2026-12-01

---

## 0. 全局基线与跨分区系统性偏差（先修基座，再逐页收口）

### 0.1 官方 `26.1120.6357.0` 侧栏分组、排序与可见性门控（`468418` + `259101`）

通过静态反查 `async/468418.3491a7e111.js`（`sha256:20CEF005135D8821`，`eF` / `eQ`）与 `async/259101.a3c6bc9067.js`（`sha256:F4504D1946E41E92`，`FRRX#ep`），并交叉对照官方全屏实测图 `settings-worktrees-fullpage-dark-1280x860.png` 左侧栏：

| 分组 (`zh-CN`) | 官方精确 Slug 顺序 (`468418#eF`) | 官方 `259101` 桌面端可见性条件 | 本仓当前现状（[SettingsView.tsx](file:///d:/Repos/codex-desktop-native/src/components/SettingsView.tsx#L130-L151)） |
|---|---|---|---|
| **集成** (`settings.nav.heading.integrations`) | `plugins-settings` → (`file-type-handlers` / `rosalind` / `passwords`) → `computer-use` → (`chronicle`) → `appshots` → (`codex-micro` / `mcp-settings` / `skills-settings`) → `browser-use` → (`cloud-computer` / `extension`) | `mcp-settings` 在 `plugins-settings` 可见时强制隐藏并重定向 `?tab=mcps`；`skills-settings` 硬编码 `visible: false`；`appshots` 依赖 Statsig `1304276663`+`2124127696` | 已列 `plugins-settings` / `computer-use` / `appshots` / `browser-use`；但 `types.ts` 与 `SettingsView.tsx:264` **未处理 `skills-settings` 重定向** |
| **编码** (`settings.nav.heading.coding`) | **`hooks-settings`** → **`gateways` (`模型提供商`)** → **`connections`** → (`cloud-settings` → `codex-cloud` → `cloud-environments`) → **`code-review`** → **`git-settings`** → **`local-environments`** → (`environments`) → **`worktrees`** | `gateways` 在实机**默认可见**（官方截图清晰位于 `钩子` 与 `连接` 之间）；`cloud-settings` / `codex-cloud` / `cloud-environments` 依赖 `cloudAccess === true`（离线/无资格时隐藏；当统一云环境开关 `t$` 开启时 `cloud-settings` 重定向 `cloud-environments?tab=preferences`） | ① **缺失 `gateways`（`模型提供商`）侧栏项**（`SettingsView.tsx:264` 将旧 `providers-models` 误导向 `agent`）；② `cloud-settings` 与 `codex-cloud` **未做 `cloudAccess` 门控**，离线态也强行常驻侧栏 |

### 0.2 影响全部 12 个分区的 Dark (`#181818`) / Light (`#ffffff`) 视觉通病

对照 `.ref/parity/pixel-26.1120/reference/settings-worktrees-fullpage-{dark,light}-1280x860.json` 与 `.ref/parity/pixel-26.1120/actual/Tier0/settings-worktrees-fullpage-dark-1280x860.json`：

1. **Dark 画布与主文字色偏离官方真值**：
   - 官方 Dark：主画布 `#181818`（`rgb(24,24,24)`），H1/主文字 **`#ffffff`（`rgb(255,255,255)`）**，1px 发丝分割线 `rgba(255,255,255,0.08)`，无厚重灰色外框卡片。
   - 本仓现状：[SettingsView.css](file:///d:/Repos/codex-desktop-native/src/components/SettingsView.css#L2-L9) 中 `--settings-canvas-bg` 回退旧 `#212121`，`--settings-divider` 为 `0.1`，且实测 Dark 主文字色为 `rgb(223,223,223)`（`#dfdfdf`）明显发暗。
2. **多份子样式表残留硬编码重灰/暗紫卡片，在 Light `#ffffff` 下严重破版**：
   - [CloudEnvironmentsView.css](file:///d:/Repos/codex-desktop-native/src/components/CloudEnvironmentsView.css#L41-L93) / L234 / L275 / L307 / L345 使用**未定义变量** `--bg-surface-2`、`--bg-surface`，回退到硬编码暗色 `#222226` / `#2d2d32` 与旧 ChatGPT 绿 `#10a37f`——在 Light 模式下渲染出黑底块！
   - [PluginsMarket.css](file:///d:/Repos/codex-desktop-native/src/components/PluginsMarket.css#L382)（及 L559 / L690 / L764 / L822）使用 `var(--bg-card, #1c1c1c)`（`styles.css:37` 中 Dark 为厚重 `#282828`），与官方 1px 发丝线无框列表不符。
   - [RemoteConnectionsSettings.css](file:///d:/Repos/codex-desktop-native/src/components/RemoteConnectionsSettings.css#L8) 与 [WorktreeSettings.css](file:///d:/Repos/codex-desktop-native/src/components/WorktreeSettings.css#L555) 残留 `#212121` 回退。
3. **副标题缺失导致子页面普遍采用 `-29px` 负外边距 Hack**：
   - [SettingsView.tsx](file:///d:/Repos/codex-desktop-native/src/components/SettingsView.tsx#L620-L643) 仅为 `general-settings` / `notifications` / `worktrees` / `agent` 渲染 `.card-subtitle-desc`，导致 `HooksSettings.css:26`、`CodeReviewSettings.css:10`、`GitSettings.css:9` 全部用 `margin-top: -29px` 强行把副标题拉回页头下方；`computer-use`、`browser-use`、`local-environments`、`gateways`、`cloud-settings` 则干脆缺少或错位渲染页头副标题。统一在 `SettingsView.tsx` 页头注册官方副标题（或由页面自身完整接管 `SettingsPage` 头）即可彻底消除所有负边距偏差。

### 0.3 本轮 Tier 3B 全部 12 单元官方 Chunk 哈希与总览矩阵

| 单元 | 官方 Slug | 官方 `zh-CN` 名称 | 官方 Chunk & SHA-256 前 16 位 | 本仓核心文件 | 自造轮子等级 | 诚实置灰边界 |
|---|---|---|---|---|---|---|
| **S18** | `plugins-settings` | `插件` | `623136.6836bc50cb.js` (`2C32DD97C6079FF8`) + `213158` (`0AB4E88DAD7546AF`) + `262777` (`3990FA7D68CD2401`) | `SkillsMcpView.tsx`, `PluginsMarket.css`, `PluginManagementToolbar.{tsx,css}`, `McpSettings.{tsx,css}` | **中**（顶栏多余 `权限` 钮 + 重灰卡片） | MCP OAuth 浏览器授权无原生流时原位置灰 |
| **S19** | `computer-use` | `电脑操控` | `721731.277e2d7b04.js` (`42BB9BF329EF4405`) | `ControlCapabilitySettings.tsx:67-388` | **严重（整页自造）**（Win32 HWND/UIA 调试器） | 保留真实白名单；音效/浏览器扩展/Office 加载项槽位原位置灰 |
| **S20** | `appshots` | `应用快照` | `827401.b3d81abe95.js` (`62B718389C41A622`) | `AppshotsSettings.{tsx,css}`, `useAppshotsSettings.ts` | **轻**（离线态自造提示段 + Hero 外框） | 离线/无资格时保留 3 控件原位 `disabled` 置灰；不复制版权 MP4 |
| **S21** | `browser-use` | `浏览器` | `524289.b5757b9a44.js` (`A5808A428A643030`) | `ControlCapabilitySettings.tsx:418-628` | **严重（整页自造）**（WebView2 开发者说明页） | 保留真实 `清除所有浏览数据`；Chromium 扩展/密码/书签/下载/历史/站点权限原位置灰 |
| **S22** | `hooks-settings` | `钩子` | `136096.945ae8d7dd.js` (`E61E933FA900E021`) | `HooksSettings.{tsx,css}`, `HookStatsDialog.{tsx,css}` | **已拆除 CW-03**（复核确认无新建钩子） | 全本地能力可用，仅做 Dark/Light 像素收口 |
| **S23** | `connections` | `连接` | `178725.fe899b0403.js` (`EE729C3E34ED5A84`) | `RemoteConnectionsSettings.{tsx,css}`, `RemoteConnectionDialogs.tsx` | **已拆除 CW-04**（复核确认已改为 `设置` 置灰） | `控制其他设备` `设置` 钮保持 TPM 2.0 `disabled` 置灰 |
| **S24** | `code-review` | `代码审查` | `71320.e95a7b1263.js` (`F54AFD160DDF8FE9`) | `CodeReviewSettings.{tsx,css}`, `ReviewProviderSettings.tsx` | **无自造轮子**（缺 2 块官方区段） | 无 LSP 时 `代码导航` 置灰；未连远端账号时 `代码仓库` 显示官方空态/置灰 |
| **S25** | `git-settings` | `Git` | `899348.cc0f5abcc1.js` (`12D334DA001F4AB1`) | `GitSettings.{tsx,css}` | **无自造轮子**（像素细节微调） | 全本地 `config.toml` / 偏好闭环，无需置灰 |
| **S26** | `local-environments` | `环境` | `687878.1ba8e6c982.js` (`D7673C8322E1DBFA`) + `754281.947020e8a0.js` | `LocalEnvironmentSettings.{tsx,css}` | **轻**（盒式灰卡替代 1px 扁平表） | 全本地 `.codex/environments/*.toml` 闭环 |
| **S27** | `worktrees` | `Worktrees` | `430642.989917c37f.js` (`C9442167AE3453C2`) | `WorktreeSettings.{tsx,css}`, `WorktreeInventory.tsx`, `WorktreesView.tsx` | **已拆除 CW-01**（复核确认无独立页/Explore 入口） | 仅修复侧边对比图暴露的 Dark 字色/输入框尺寸/分割线微差 |
| **GW** | `gateways` | `模型提供商` | `433468.39c3decf12.js` (`AC8A8CA4C6D903DD`) | **缺失独立组件**（`SettingsView.tsx:264` 错跳 `agent`） | **路由错位**（无专属页面） | 本地 `config.toml` 提供商读写可用；GCP CLI/Bedrock/云端推理探针无宿主时原位置灰 |
| **CL** | `cloud-settings` / `codex-cloud` | `云端偏好设置` / `Codex 云端` | `666047.aff98a886f.js` (`D56C0D67767AE60F`) + `984032.468e46293d.js` (`61C5BD5E466EE429`) + `521872.2183c46a67.js` (`3743598C1C15B541`) | `CloudPreferencesSettings.tsx`（9 行占位）, `CloudEnvironmentsView.{tsx,css}` | **中**（9 行占位文本 + 暗紫重盒 CSS） | 离线/无 `cloudAccess` 时按门控隐藏或原位 `disabled` 置灰官方 2 控件 |

---

## 1. 集成组（`S18`–`S21`）逐页取证对照

### 1.1 `S18` `plugins-settings`（`插件`）

- **官方锚点**：
  - `async/623136.6836bc50cb.js`（`t7` `PluginsSettings`、`t1` 顶部管理分段标签、`tQ` 列表宿主）；
  - `async/213158.82bf454781.js`（`McpSettings`：直接渲染 `<PluginsSettings manageOnly={true} />`）；
  - `async/262777.12e5ef3dc9.js`（`SkillsSettings`：渲染 `<SkillsPage />`）；
  - `async/468418.3491a7e111.js#eQ` 与 `async/259101.a3c6bc9067.js#ep`（`mcp-settings` 在 `plugins-settings` 可见时隐藏侧栏项并重定向 `/settings/plugins-settings?tab=mcps`；`skills-settings` 侧栏硬编码 `visible: false`）。
- **官方精确 `zh-CN` 词条与结构**：
  - 页头 H1：`插件`（`settings.nav.plugins-settings`）；副标题：`管理插件、技能和 MCP`（`settings.section.plugins-settings.subtitle`）。
  - 页头右侧**仅 2 个操作控件**（`623136#t7` `div.flex.items-center.gap-2`）：
    1. Outline 按钮：`浏览目录`（`settings.section.plugins-settings.browseDirectory`）——若当前在 `skills` Tab 则携带 `initialTab: "skills"` 跳 `/plugins`，否则 `initialTab: "plugins"`。
    2. 添加菜单按钮（`m.o`）：添加市场 / 添加 MCP 服务器。
  - 顶部工具栏（`623136#t1`）：左为分段标签组（`aria-label="管理扩展程序"`），最多 5 项——`插件`（`plugins`）、`应用`（`apps`）、`MCP`（`mcps`）、`技能`（`skills`）、`市场`（`marketplace`），仅显示 `id === "mcps" || (showNonMcpTabs && count > 0)`，右侧带计数徽标；右为 `w-56` 设置搜索框（`plugins-page-manage-search`）。
  - MCP 空态/分组：`服务器`（`settings.mcp.myServers`）、`未连接 MCP 服务器`（`settings.mcp.empty`）、`未找到 MCP 服务器`（`skills.appsPage.empty.mcps`）、`来自插件`（`settings.mcp.fromPlugins`）。
- **本仓精确差距（`file:line`）**：
  1. **自造顶栏按钮（需拆除）**：[SkillsMcpView.tsx](file:///d:/Repos/codex-desktop-native/src/components/SkillsMcpView.tsx#L2488-L2508) 在页头右侧 `浏览目录` 与 `+` 菜单之间多塞了一个 **`权限`** 按钮（跳转 `/settings/plugins-settings/permissions`）。静态检索官方 `26.1120` 全部 `async/*.js`，`623136` 顶栏中**不存在**独立 `权限` 按钮（设备访问权限属于具体插件/MCP App 详情内部）。
  2. **`skills-settings` 重定向缺失**：[types.ts](file:///d:/Repos/codex-desktop-native/src/types.ts#L445-L446) 仅声明 `"plugins-settings"` 与 `"mcp-settings"`，无 `"skills-settings"`；[SettingsView.tsx](file:///d:/Repos/codex-desktop-native/src/components/SettingsView.tsx#L264) / L437-L443 仅将 `mcp-settings` 重定向至 `plugins-settings?tab=mcps`，未兼容 `skills-settings` → `plugins-settings?tab=skills`；且 [SkillsMcpView.tsx](file:///d:/Repos/codex-desktop-native/src/components/SkillsMcpView.tsx#L2484) 点击 `浏览目录` 固定传 `"plugins"`，未像官方 `623136#t7` 那样在当前位于 `skills` Tab 时传 `"skills"`。
  3. **重灰卡片与 Dark/Light 1px 发丝线偏差**：[PluginsMarket.css](file:///d:/Repos/codex-desktop-native/src/components/PluginsMarket.css#L382)（及 L559/L690/L764/L822）大量写死 `background: var(--bg-card, #1c1c1c)`（Dark 下 `#282828` 厚重块），且管理页 `.pm-management-page` 在 `SkillsMcpView.tsx:2449` 与 `SettingsView.css` 的 728px 居中扁平列表存在嵌套 padding/边框叠加；[McpSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/McpSettings.tsx#L218) / L277 在 OAuth 未登录时显示长段解释文字而非官方原位 `disabled` 按钮 + tooltip。
- **处置与诚实置灰边界**：
  - 拆除 `SkillsMcpView.tsx:2488-2508` 顶栏多余 `权限` 按钮（仅在插件详情内按需保留权限子页）。
  - 补齐 `skills-settings` → `plugins-settings?tab=skills` 重定向与 `浏览目录` 按当前 Tab 传参。
  - 将 `.pm-management-page` 内列表卡片统一转为透明背景 + `1px solid var(--settings-divider)` 扁平行（Dark `#181818` / Light `#ffffff`）。
  - MCP 服务器浏览器 OAuth 认证无本机回调能力时，在原认证按钮位渲染 `disabled` 置灰 + 简短 `title` 提示，去掉冗长内联说明段。

---

### 1.2 `S19` `computer-use`（`电脑操控`）

- **官方锚点**：`async/721731.277e2d7b04.js`（`i6Kb#ComputerUseSettings` = `eJ`、`e0` 浏览器与办公控制列表、`sl` 音效选择器、`so` 始终允许的应用列表、`si` macOS 专属锁屏操作、`PmQt` 搜索索引、`tgIT` 词条表）。
- **官方精确 `zh-CN` 词条与 Windows 版完整结构**：
  - 页头 H1：`电脑操控`（`settings.nav.computer-use`）；副标题：**`管理 ChatGPT 如何使用你电脑上的其他应用`**（`settings.computerUse.subtitle`）。
  - **区段 1 — `始终允许的应用`**（`settings.computerUse.allowedApps.title`）：
    - 空态行：**`暂无`**（`settings.computerUse.allowedApps.emptyTitle`）。
    - 已授权应用行：应用名 + 副文案 `ChatGPT 无需询问即可使用此应用`（`settings.computerUse.allowedApps.permissionHelp`）+ 右侧移除按钮（`aria-label="移除 {displayName}"`）；点击弹出官方确认框：标题 `要将“{displayName}”从始终允许使用的应用中移除吗？`、说明 `ChatGPT 会在下一次电脑操控会话中请求使用“{displayName}”。`、按钮 `取消` / `移除`。
  - **区段 2 — 音效模式行**（`sl`，位于始终允许应用下方，紧接分割线）：下拉选择 3 项——`为前台点击播放音效`（`foregroundClicks`）、`为前台和后台点击播放音效`（`foregroundAndBackgroundClicks`）、`不播放音效`（`off`）。
  - **区段 3 — `控制`**（`settings.computerUse.install.title`）：
    - 浏览器扩展行：`Chrome`（状态 `已安装`/`未安装` + `安装` 或 `管理` 按钮 + `@browser` 开关）、可折叠 **`更多浏览器`**（`settings.computerUse.moreBrowsers.title`，说明 `为更多浏览器设置扩展程序`）。
    - 桌面办公加载项行：**`Microsoft Word`**（`允许 ChatGPT 使用 Microsoft Word 加载项以获得更多控制权限` + 开关）、**`Microsoft PowerPoint`**（`允许 ChatGPT 使用 Microsoft PowerPoint 加载项以获得更多控制权` + 开关）。
  - **区段 4 — `锁屏操作`**（`settings.computerUse.backgroundAuth.label`）：官方 `721731#eJ` 硬编码 `"macOS" === x`，**Windows 端不显示**。
- **本仓精确差距（`file:line`）——严重整页自造轮子**：
  - [ControlCapabilitySettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/ControlCapabilitySettings.tsx#L67-L388) 当前实现与官方 `721731` **结构 0% 重合**，属于彻底的开发者调试台自造轮子：
    1. L196-L240 自造 `原生引擎与安全控制` 卡片（暴露 `Win32 / UIA 桌面操控引擎`、`协议 v1`、`callerIntegrity`、`刷新窗口`、`紧急停止`、`管理插件` 3 个非官方按钮）。
    2. L242-L272 `已授权应用白名单` 标题非官方译名，空态塞入长段技术术语（`WINDOWS_ELEVATED_TARGET_BLOCKED`），移除无官方确认弹窗。
    3. L274-L333 自造 `当前可见窗口实时探测（N）`（实时列出本机所有 Win32 HWND 窗口并附 `预览`/`授权` 钮）。
    4. L335-L385 自造 `窗口状态预览`（内联渲染窗口截图 + 原始 UIA 控件树 `#0 [Button] ...`）。
    5. [SettingsView.tsx](file:///d:/Repos/codex-desktop-native/src/components/SettingsView.tsx#L620-L643) 缺失官方副标题 `管理 ChatGPT 如何使用你电脑上的其他应用`。
- **处置与诚实置灰边界**：
  - **彻底拆除** `原生引擎与安全控制`、`当前可见窗口实时探测`、`窗口状态预览` 三个自造调试块与 `WINDOWS_ELEVATED_TARGET_BLOCKED` 技术文案。
  - **严格按官方 3 区段 1px 发丝线重绘**：
    - 区段 1 **`始终允许的应用`**：直接复用本仓真实 Rust IPC `computer_use_service_info` + `computer_use_revoke_app` 驱动已授权列表；零条目时显示官方 `暂无`；移除按钮弹出官方确认框（`取消` / `移除`）。
    - 区段 2 **点击音效行**：若暂未接入 Windows 音效引擎，在原槽位渲染下拉框 `为前台点击播放音效` 并 **`disabled` 置灰**（tooltip 简洁标注“当前桌面客户端暂不支持点击提示音”）。
    - 区段 3 **`控制`**：在原槽位渲染 `Chrome`、`更多浏览器`、`Microsoft Word`、`Microsoft PowerPoint` 扁平 1px 分割行，因 Tauri 原生端无官方 Chrome 扩展协议及 Office COM 加载项分发，其 `安装` 按钮与右侧开关统一 **`disabled` 置灰** + 简洁 tooltip；不渲染 macOS 专属 `锁屏操作`。

---

### 1.3 `S20` `appshots`（`应用快照` — 复核 P04 布局与置灰态）

- **官方锚点**：`async/827401.b3d81abe95.js`（`VxMr#AppshotsSettings` = `W`、`O` 快捷键行、`Z` 播放音效行、`qprd.n` Windows 专用图标、`dyqL` 词条）。
- **官方精确 `zh-CN` 词条与结构**：
  - H1：`应用快照`；副标题：`选择何时允许应用截取当前活动窗口`（`settings.overview.appshots`）。
  - Hero 横幅：Windows 专用 32×32 SVG 图标 + `截取应用快照，向 ChatGPT 展示最前面的窗口` + `应用快照包含视觉和文本内容，包括滚动到屏幕外的文本。`。
  - 双栏网格（`lg:grid-cols-2`）：左栏为 1px 发丝线分组（`快捷键`：`Alt + Alt` / `Shift + Shift` / `无`，副文案 `同时按下两个 Alt 键` / `同时按下两个 Shift 键`；`应用快照目标位置`：`自动` / `当前聊天` / `新聊天`；[仅 macOS `可见时使用 Mini`]；`播放音效` 开关 `截取窗口时播放提示音`）；右栏为演示视频 `appshot-demo.c1972873e6.mp4`（版权素材，不复制）。
  - 官方当 `!pu3n.g4`（未登录或无资格）时组件返回 `null`（且 `259101` 隐藏侧栏项）。
- **本仓 P04 现状复核与精确差距（`file:line`）**：
  - ✅ **已对齐部分**：[AppshotsSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/AppshotsSettings.tsx#L56-L131) 在 `available === true` 时已完整实现官方页头、副标题、Windows 32×32 Hero SVG、快捷键、目标位置与 `播放音效` 开关，文案与官方 `zh-CN` 100% 逐字一致（含官方原词库重字 `无法保存应用快照目标目标`）。
  - ❌ **仍存差距 / 自造轮子**：
    1. **离线/无资格态自造说明段**：[AppshotsSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/AppshotsSettings.tsx#L34-L42) 在 `!props.available` 时隐藏全部官方控件，改渲染一段自造说明 `appshots-offline-manual-note`（`提示：全局快捷键入口依赖已登录 ChatGPT 账号及服务端策略；离线或本地模式下，仍可在聊天输入框左下角「+」菜单中点击「应用快照」手动选择并捕获本地应用窗口。`）+ 孤立 `重试` 按钮。
    2. **Hero 外框与重复开关样式**：[AppshotsSettings.css](file:///d:/Repos/codex-desktop-native/src/components/AppshotsSettings.css#L57-L66) 给 `.appshots-settings-hero` 加了 `border: 1px solid` + `background: rgba(255,255,255,0.04)` 灰盒；L209-L274 重复手写 `.appshots-settings-switch`，且 Dark 下带额外 `inset 0 0 0 1px rgba(255,255,255,0.16)` 描边，与 `SettingsView.css` 统一开关（无内描边）不一致。
- **处置与诚实置灰边界**：
  - 移除 `appshots-offline-manual-note` 自造段落；当 `!props.available` 且侧栏保留可见时，**仍渲染官方 Hero + 3 个设置行**，将 `快捷键` / `应用快照目标位置` / `播放音效` 原位 **`disabled` 置灰**，仅在页头下方展示一行紧凑状态提示（`unavailableMessage`）+ 行内 `重试` 按钮。
  - 统一复用到 `SettingsView.css` 标准 `.switch-control` 样式；版权演示视频继续不复制（单栏居中 728px 保持视觉干净，并在验收记录中标注版权边界）。

---

### 1.4 `S21` `browser-use`（`浏览器`）

- **官方锚点**：`async/524289.b5757b9a44.js`（`XYP5#DesktopBrowserSettings` = `sP` → `sU` 路由分发 / `sT` 主面板、`su` 遗留回退；7 条子路由：`bookmarks` / `contactInfo` / `downloads` / `extensions` / `history` / `passwordManager` / `siteSettings`）。
- **官方精确 `zh-CN` 词条与结构**：
  - H1：`浏览器`（`settings.nav.browser-use`）；副标题：**`管理你的 Browser Use 偏好设置和网站访问权限。`**（`settings.browserUse.policyAuthoring.subtitle`）。
  - **顶行 — Browser Use 控制**：`让 ChatGPT 控制内置浏览器`（`settings.browserUse.control.description`）开关。
  - **区段 1 — `常规`**（`settings.browserUse.general.title`，右端头操作：`导入…` `settings.browserUse.profileImport.open`）：
    1. `网页 URL 和链接打开位置`（`settings.general.openLinkInTargetPreference.label`）
    2. `本地 URL 打开位置`（`settings.browserUse.localUrlOpenTarget.label` — `本地开发站点默认打开位置`；下拉 `内置浏览器` / `默认浏览器`）
    3. `显示完整网址`（`settings.browserUse.showFullUrl.label` — `在地址栏中显示路径、查询参数和片段`；开关）
    4. `书签栏`（`browser.bookmarks.barSetting`；开关）
    5. **`浏览数据`**（`settings.browserUse.browser.clearBrowsingData.label` — `清除应用内浏览器中的浏览历史记录、网站数据、缓存和下载历史记录`；操作 **`清除所有浏览数据`** + 展开单项 `Cookie` / `网站数据` / `缓存的图片和文件` / `下载历史记录` / `浏览历史`）
    6. `浏览历史`（`查看和管理在内置浏览器中访问过的页面` → 子页）
    7. `书签`（`查看和管理已保存的页面和文件夹` → 子页）
    8. `批注截图`（`截图可帮助 ChatGPT 更好地理解和处理评论，但会增加套餐用量`；下拉 `始终包含` / `仅限拖拽选中区域`）
  - **区段 2 — `自动填充和密码`**（`settings.browserUse.autofillAndPasswords.title`）：
    - `密码管理器`（`添加、删除和编辑已保存的密码`）
    - `联系信息`（`添加、删除和编辑已保存的地址、电话号码和电子邮箱地址`）
  - **区段 3 — `下载`**（`settings.browserUse.downloads.title`）：
    - `位置`（默认 `系统“下载”文件夹` + `更改` / `重置`）
    - `下载前询问保存位置`（`对在内置浏览器中发起的下载显示保存对话框`；开关）
    - `下载历史记录`（`查看和管理从内置浏览器下载的文件` + `管理`）
  - **区段 4 — `扩展程序`**（`settings.browserUse.extensions.title`）：
    - `扩展程序管理器`（`安装、移除和配置浏览器扩展程序`）
  - **区段 5 — `浏览器权限`**（`settings.browserUse.policy.browserPermissions.title`）：
    - `网站设置`（`settings.browserUse.siteSettings.label`）
    - 历史记录访问审批（`始终询问` / `始终允许` / `禁用`）
    - WebMCP / 网站工具开关（`允许 ChatGPT 发现并调用网站提供的工具（包括 WebMCP），除非你为某站点设置了其他权限`）
    - `完成验证码验证`（`settings.browserUse.captcha.label`）
- **本仓精确差距（`file:line`）——严重整页自造轮子**：
  - [ControlCapabilitySettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/ControlCapabilitySettings.tsx#L418-L628) 当前与官方 `524289` **完全无关**：
    1. L513-L548 自造 `内置 WebView2 浏览器` / `隔离浏览器运行时` 工程状态行（暴露 raw `资料目录` 磁盘路径 + `刷新状态` 按钮）。
    2. L617-L625 自造 `安全隔离与能力边界` 两段架构说明文字（“在右侧工作台「新标签页」地址栏输入网址…当前不开放不安全的本地 CDP 端口开关”）。
    3. 缺失官方副标题及全部 5 个官方分区结构。
- **处置与诚实置灰边界**：
  - **彻底拆除** `内置 WebView2 浏览器` 状态描述块、`刷新状态` 钮与 `安全隔离与能力边界` 两段自造说明。
  - **严格按官方 5 分区 1px 发丝线重建**：
    - **`常规 → 浏览数据`**：完整接通本仓真实 Rust IPC `browser_clear_data` 与现有 `<dialog>` 确认框（`清除所有浏览数据` 真实可用！）。
    - **其余 WebView2 原生暂未实现的控件与子路由**（`导入…`、`网页/本地 URL 打开位置`、`显示完整网址`、`书签栏`、`浏览历史`、`书签`、`批注截图`、`密码管理器`、`联系信息`、`下载` 3 行、`扩展程序管理器`、`浏览器权限` 4 行）：全部保留在官方原槽位并以统一 `disabled` 置灰样式呈现 + 简短 tooltip（“当前 WebView2 内置浏览器暂不支持此项”），绝不点击报错或伪造子页。

---

## 2. 编码组（`S22`–`S27` + `gateways` + `cloud-settings` / `codex-cloud`）逐页取证对照

### 2.1 `S22` `hooks-settings`（`钩子` — 复核 P05 CW-03 拆除与双主题像素）

- **官方锚点**：`async/136096.945ae8d7dd.js`（`HooksSettings`：76 条 i18n 词条，4 组来源 `来自配置` / `来自插件` / `来自项目配置文件` / `其他来源`，空态 `未找到钩子` / `已配置的钩子将显示在此处`，副标题 `通过配置和已启用的插件管理生命周期钩子。<a>了解更多</a>`）。
- **CW-03 拆除复核结果**：✅ **已彻底拆除**。检索 [HooksSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/HooksSettings.tsx#L690-L1060) 全文无任何「新建钩子」按钮、创建弹窗或写 `hooks.json` 表单；仅保留官方 `重新加载钩子` 图标钮、来源行抽屉、`信任` / `全部信任`、启用开关与 `打开配置文件`。
- **残余像素/结构微差（`file:line`）**：
  1. [HooksSettings.css](file:///d:/Repos/codex-desktop-native/src/components/HooksSettings.css#L26) 与 L55 使用 `margin-top: -29px` 与 `margin-top: -20px` 硬拉副标题与刷新按钮对齐 H1；改为由 `SettingsView.tsx` 页头支持右端 action slot 或由 `HooksSettings` 自主渲染完整 `panel-page-header` 可消除 1–3px 跨 DPI/字号偏移。
  2. [HooksSettings.css](file:///d:/Repos/codex-desktop-native/src/components/HooksSettings.css#L341) / L546 抽屉与详情弹窗背景用 `var(--bg-primary)`（回退 `#212121`），需统一改为 `var(--settings-canvas-bg, #181818)`；L701 重复手写开关样式应与 `SettingsView.css` 对齐。
  3. 确认 13 个官方事件中文译名（`SessionEnd` → `会话结束`、`SubagentStart` → `子智能体启动`、`SubagentStop` → `子智能体停止`、`Interrupt` → `中断`，其余 `PreToolUse` 等保持官方英文原名）与 `136096` 完全一致。

---

### 2.2 `S23` `connections`（`连接` — 复核 P06 CW-04 拆除与双主题像素）

- **官方锚点**：`async/178725.fe899b0403.js`（`RemoteConnectionsSettings`：4 个分段 Tab——`控制此电脑` Windows / `控制这台 Mac` macOS、`控制其他设备`、`SSH`、`WSL`）。
- **CW-04 拆除复核结果**：✅ **已彻底拆除**。核验 [RemoteConnectionsSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/RemoteConnectionsSettings.tsx#L1507-L1538)：
  - 自造大段解释卡片已移除；
  - 现准确渲染官方标题 `可通过此电脑控制的设备`（`settings.remoteConnections.accessOtherDevices.header.title.windows`）、官方插画、官方说明 `从这台计算机访问和控制其他设备`（`setup.description`）、原位 `disabled aria-disabled="true"` 置灰按钮 **`设置`**（`setup.action`）及官方 TPM 2.0 说明文案。
- **残余像素微差（`file:line`）**：
  1. [RemoteConnectionsSettings.css](file:///d:/Repos/codex-desktop-native/src/components/RemoteConnectionsSettings.css#L8)：`--rc-surface-bg: var(--settings-canvas-bg, var(--bg-primary, #212121));` 残留旧 `#212121` 回退，须改为 `#181818`。
  2. 检查 `.rc-segmented-track` 与 `.rc-list-row` 在 Dark（`#181818`）与 Light（`#ffffff`）下的边框透明度（应严格对齐 `rgba(255,255,255,0.08)` / `rgba(26,28,31,0.08)` 1px 发丝线，无多余卡片阴影）。
  3. 核验 `控制此电脑` Tab 内依赖 OpenAI 远端控制通道的操作在未登录/无服务端响应时保持明确 `disabled` 置灰态而非静默失败。

---

### 2.3 `S24` `code-review`（`代码审查`）

- **官方锚点**：`async/71320.e95a7b1263.js`（`B02U#CodeReviewAppSettings` = `tm` → `eR` 容器，组合 3 大模块：`tv` 应用偏好设置 + 审查说明、`eZ` 代码导航、`Q` 代码仓库自动审查）。
- **官方精确 `zh-CN` 词条与完整结构**：
  - H1：`代码审查`（`settings.nav.codeReview`）；副标题：`选择 Codex 如何审查你的代码仓库中的变更`（`settings.overview.code-review`）。
  - **区段 1 — `应用偏好设置`**（`settings.codeReview.appPreferences.title`）：
    1. `审查链接的打开位置`（`settings.codeReview.githubLinks.label`）：`代码审查标签页` / `遵循浏览器设置`
    2. **`将审查链接复制为`**（`settings.codeReview.copyLinkTarget.label`，由 `c.fs` 门控）：`ChatGPT 链接` / `托管平台链接`
    3. `代码审查服务提供商`（`settings.codeReview.provider.label`）：`GitHub` / `GitLab`
    4. `GitHub 实例` / `GitLab 实例`（按所选提供商条件展示）
  - **区段 2 — `审查说明`**（`settings.codeReview.localInstructions.title`）：副标题 `适用于所有代码仓库，会添加到你在“代码审查”中发起的审查中`，10 行 textarea，占位符 `例如：我最关心的是数据模型。告诉我我们可能在哪些地方把事情搞得太复杂了。`，自动防抖保存 + `已保存` 勾标。
  - **区段 3 — `代码导航`**（`settings.codeNavigation.title`，当 `appServices?.lsp` 可用时展示）：
    - `启用代码导航`（`settings.codeNavigation.enable`）+ 描述 `使用语言服务器查找项目中的定义和引用`（`settings.codeNavigation.description`）+ 8 门语言开关（`Java` / `JavaScript` / `Kotlin` / `LaTeX` / `Python` / `Rust` / `Swift` / `TypeScript`）。
  - **区段 4 — `代码仓库`**（`settings.codeReview.repositories.title`，右端头选择器 `Git 服务提供商` GitHub/GitLab）：
    - 说明：`选择一个代码仓库，为其配置自动审查`；搜索框：`搜索代码仓库`；未关联远端账号空态：`关联 {provider} 账户以配置代码仓库审查`；已关联后展示分页仓库列表及 `AGENTS.md` / `SECURITY.md` 审查策略。
- **本仓精确差距（`file:line`）**：
  1. **已对齐部分**：[CodeReviewSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/CodeReviewSettings.tsx#L149-L219) + [ReviewProviderSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/ReviewProviderSettings.tsx#L168-L256) 已高质量实现 `审查链接的打开位置`、`代码审查服务提供商`、`GitHub/GitLab 实例` 与 `审查说明` 完整自动保存/卸载刷盘闭环。
  2. **缺失官方槽位**：
     - 缺 `将审查链接复制为` 行（`copyLinkTarget`）；
     - 缺 `代码导航`（`settings.codeNavigation.*`）区段；
     - 缺 `代码仓库`（`settings.codeReview.repositories.*`）区段。
  3. **样式与页头 Hack**：[CodeReviewSettings.css](file:///d:/Repos/codex-desktop-native/src/components/CodeReviewSettings.css#L10-L11) 用 `margin-top: -29px; margin-bottom: -7px;` 补偿 `SettingsView.tsx` 未渲染 `code-review` 副标题；L219 textarea 暗色边框硬编码 `rgba(255,255,255,0.18)` 应统一用 `--settings-search-border`。
  4. **未登录错误体验**：[ReviewProviderSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/ReviewProviderSettings.tsx#L153-L162) 在离线/未登录读取失败时把整个 `代码审查服务提供商` 行替换成红字错误行；应保留 `代码审查服务提供商` 行并将其下拉框原位 `disabled` 置灰 + 行内轻量重试。
- **处置与诚实置灰边界**：
  - 将副标题移入 `SettingsView.tsx` 页头并移除 `-29px` Hack。
  - 补齐 `将审查链接复制为`（可接入本地偏好或无后端时原位置灰）。
  - `代码导航`：当前原生端未内置多语言 LSP 宿主服务，按官方原位渲染 `代码导航` 分区标题 + `启用代码导航` 开关 **`disabled` 置灰**（tooltip：“当前桌面客户端未内置语言服务器宿主”），**不**伪造假 LSP 扫描。
  - `代码仓库`：未登录或无远端 GitHub/GitLab 连接器时，按官方 `71320#Q` 渲染 `代码仓库` 分区头 + 禁用态 `Git 服务提供商` 下拉 / `搜索代码仓库` 输入 + 官方空态行 `关联 GitHub 账户以配置代码仓库审查`。

---

### 2.4 `S25` `git-settings`（`Git`）

- **官方锚点**：`async/899348.cc0f5abcc1.js`（`GitSettings` = `D`；完整 6 行配置组 + 2 个指令文本框）。
- **官方精确 `zh-CN` 词条与精确行序**：
  - H1：`Git`；副标题：`选择应用与你的 Git 代码仓库的交互方式`（`settings.overview.git-settings`）。
  - **1px 发丝线设置组（精确 6 行）**：
    1. `基于 Git 的审查`（`关闭时，“更改”面板仅显示“最近一轮”，且不会在后台执行 Git 操作`；开关）
    2. `分支前缀`（`ChatGPT 创建新分支时使用的前缀`；`w-56` 输入框，占位符 `codex/`）
    3. `Pull Request 合并方法`（`选择 ChatGPT 合并 Pull Request 的方式`；分段 `合并` / `压缩合并`）
    4. `始终强制推送`（`从 ChatGPT 推送时使用 --force-with-lease`；开关）
    5. `创建草稿 Pull Request`（`从 ChatGPT 创建 PR 时默认使用草稿 Pull Request`；开关）
    6. `审查结果呈现方式`（`尽可能在当前聊天中启动 /review，或启动单独的审查聊天`；分段 `内联` / `单独`）
  - **2 个多行指令块**：
    7. `提交指令`（`将添加到提交信息生成提示中`；占位符 `添加提交信息指引…`；`Ctrl+S`/防抖保存 + `已保存`）
    8. `Pull Request 指令`（`将添加到 PR 标题/描述生成提示中`；占位符 `添加 Pull Request 指引…`）
- **本仓精确差距（`file:line`）**：
  - ✅ **功能与文案 100% 匹配官方 `899348`**！[GitSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/GitSettings.tsx#L327-L629) 全部 6 行 + 2 指令框的顺序、文案、防抖保存与卸载刷盘均已对齐，**无自造轮子**。
  - ❌ **细粒度像素偏差**：
    1. [GitSettings.css](file:///d:/Repos/codex-desktop-native/src/components/GitSettings.css#L9-L10)：`margin-top: -29px; margin-bottom: -7px;` 负边距 Hack（因 `SettingsView.tsx` 未渲染 `git-settings` 副标题）。
    2. [GitSettings.css](file:///d:/Repos/codex-desktop-native/src/components/GitSettings.css#L78)：`.git-branch-prefix-input` 高度 `36px` / 圆角 `8px`，官方标准输入框为 `32px` 高度 / `10px` 圆角（Dark 下带柔和 `rgba(255,255,255,0.06)` 填充）。
    3. [GitSettings.css](file:///d:/Repos/codex-desktop-native/src/components/GitSettings.css#L105-L153)：重复手写 `.git-switch` 而未统一复用 `SettingsView.css` `.switch-control`；L238 `.git-saved-tooltip` 背景用 `var(--bg-primary)` 须改为 `var(--settings-canvas-bg)`。

---

### 2.5 `S26` `local-environments`（`环境`）

- **官方锚点**：
  - `async/687878.1ba8e6c982.js`（`ZU8Z#LocalEnvironmentsSettings`：在统一工作树环境实验门控 `375130565` 下重定向 `/settings/codex-cloud` 或作为 `/settings/worktrees?tab=environments` 标签页）；
  - `async/754281.947020e8a0.js`（`V39R#LocalEnvironmentsSettingsContent` = `ew`：114 条完整 `zh-CN` 词条，含项目列表、默认/继承环境、脚本编辑、操作动作图标 `工具`/`运行`/`调试`/`测试`、面包屑与未保存放弃确认框）。
- **官方精确 `zh-CN` 词条与结构**：
  - H1：`环境`（`settings.nav.local-environments`）；副标题：**`本地环境用于指导 ChatGPT 如何为项目设置工作树。了解更多`**（`settings.localEnvironments.workspaceSelect.descriptionWithLink`）。
  - 项目组：扁平 1px 发丝线分区，每项目含标题行 + 右侧 `+` 钮（`将环境添加到“{projectName}”`），下方列出 `.codex/environments/*.toml` 环境行（带右箭头进入详情/编辑），有父目录继承时折叠展示 `继承环境`；空项目时引导 `添加项目`（`settings.localEnvironments.workspace.add`）。
  - 详情/编辑页：面包屑 `环境 > {project} > 编辑`；`创建本地环境` / `编辑本地环境`；设置脚本（`创建工作树时在项目根目录下运行`，占位符 `例如：npm install`）、清理脚本、平台切换、操作动作列表（图标选择器 + 名称 + 命令 + 平台 + 删除）；未保存离开确认框（`放弃更改？` / `继续编辑` / `放弃更改`）。
- **本仓精确差距（`file:line`）**：
  - ✅ **功能与状态机完整**：[LocalEnvironmentSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/LocalEnvironmentSettings.tsx#L540-L800) 已完整实现多项目加载、默认/继承环境、TOML 读写、冲突保护、未保存导航拦截与动作运行。
  - ❌ **像素与样式偏差**：
    1. [LocalEnvironmentSettings.css](file:///d:/Repos/codex-desktop-native/src/components/LocalEnvironmentSettings.css#L407-L530)：表单区与脚本块存在 `border: 1px solid var(--border-subtle); background: var(--bg-secondary)` 盒式重背景卡片，在 Dark 下产生 `#171717` 沉降块、在 Light 下产生 `#fafafa` 灰块；须改为官方统一 1px 发丝线扁平布局（仅输入控件自身保留轻量背景/细边框）。
    2. 副标题 `本地环境用于指导 ChatGPT 如何为项目设置工作树。了解更多` 须对齐官方页头间距（避免在子组件里单独拉边距造成 H1 下方间距漂移）。
    3. 列表行内 [LocalEnvironmentSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/LocalEnvironmentSettings.tsx#L610) 使用原生 `<select>` 下拉框选择工作树环境，在 Dark 模式下 Windows 原生 `<select>` 弹层呈刺眼白底；应替换为项目统一的 `<GeneralPreferenceSelect />` 以保持 Dark/Light 双主题像素一致。

---

### 2.6 `S27` `worktrees`（`Worktrees` — 复核 P08 双主题像素）

- **官方锚点**：`async/430642.989917c37f.js`（`WorktreesSettingsPage` = `eG`、`eC` 创建与清理、`Ev8y` `repositoryRules`、`eq` 托管的工作树）+ 官方实测真值 `.ref/parity/pixel-26.1120/reference/settings-worktrees-fullpage-{dark,light}-1280x860.{png,json}`。
- **CW-01 拆除复核结果**：✅ **已彻底拆除**。
  - [WorktreesView.tsx](file:///d:/Repos/codex-desktop-native/src/components/WorktreesView.tsx#L1-L19) 已退化为重定向桥接（`@deprecated`）；[App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L9307-L9308) 与 L12507 将任何旧 `worktrees` 路由导向 `SettingsView` `initialSection="worktrees"`；Explore 菜单已无 Worktrees 项。
  - **关键误判澄清**：Tier 0 实测对比图中我方多出 `代码仓库规则 >` 一行并非自造轮子——核查官方 `430642#Ev8y` 与我方 [WorktreeSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/WorktreeSettings.tsx#L550-L567)，双方均在检测到已注册代码仓库（`repoRules.length > 0`）时显示 `代码仓库规则`，官方截图中未出现仅因隔离基准环境未注册测试仓库。
- **Tier 0 实测并排对比图（`pctDiffGt8`: Dark `12.183%` / Light `17.084%`）暴露的残余像素微差**：
  1. **Dark 主文字偏暗**：官方 H1/标题色 `rgb(255,255,255)`，我方实测 `rgb(223,223,223)`（需随 `SettingsView.css` `--settings-text-primary: #ffffff` 修复）。
  2. **输入框几何与填充偏差**：
     - `工作树根目录` 输入框：官方 Dark 带柔和填充（`rgba(255,255,255,0.06)`）、高 `32px`、圆角 `10px`、宽 ~`256px`；我方偏高且背景近全透明。
     - `保留的工作树数量` 数字框：官方宽 `84px` × 高 `32px`；我方偏宽偏高（`90px` × `36px`）。
  3. **行间距与发丝线**：官方 Dark 分割线为 `rgba(255,255,255,0.08)`，且 `托管的工作树` 标题距上方组间距更紧凑；[WorktreeSettings.css](file:///d:/Repos/codex-desktop-native/src/components/WorktreeSettings.css#L555) 残留 `background: var(--bg-primary, #212121)`，须改为 `var(--settings-canvas-bg, #181818)`。
  4. **基准数据对齐说明**：下次 `@verifier` 跑 P08 像素 diff 时，在官方与我方使用相同的 0 仓库（或相同的 1 仓库 `alpha-app`）隔离数据集，可消除 `代码仓库规则` 行显隐导致的纵向偏移噪声。

---

### 2.7 `gateways`（`模型提供商` — 对应官方 `433468.39c3decf12.js`）

- **官方锚点**：`async/433468.39c3decf12.js`（`sha256:AC8A8CA4C6D903DD`，`vcKR` 配置查询 + `vph7#GatewaysSettings` = `ep` → `ey` + `M` 删除确认弹窗）。官方实测截图 `settings-worktrees-fullpage-dark-1280x860.png` 证实该项位于侧栏 `编码` 分组第 2 位（`钩子` 与 `连接` 之间）。
- **官方精确 `zh-CN` 词条与结构**：
  - 侧栏名 & H1：**`模型提供商`**（`settings.nav.gateways`）。
  - 副标题：**`将 ChatGPT 连接到模型提供商或网关。<a>了解更多</a>`**（`settings.gateways.subtitle`，文档链接 `https://learn.chatgpt.com/docs/config-file/config-advanced#custom-model-providers`）。
  - **列表区 — `提供商与网关`**（`settings.gateways.list.heading`，右侧按钮 **`添加`** `settings.gateways.add.button`）：
    - 内置首行：**`OpenAI`**（副标签 `内置提供商` `settings.gateways.provider.builtIn`，状态徽标 `已连接` / `未成功` / `正在检查…` / `等待重启` / `未测试` `settings.gateways.connectionStatus.v2`）。
    - 自定义提供商/网关行（读取 `config.toml` 的 `model_provider` 与 `[model_providers.*]`）：名称 + 端点/状态 + 行尾操作菜单（`{name} 的操作`）：
      - `测试连接`（`settings.gateways.row.test`）
      - `切换提供商`（`settings.gateways.switch`）
      - `编辑提供商` / `编辑网关`（`settings.gateways.row.edit`）
      - `查看配置`（`settings.gateways.row.view`）
      - `删除提供商` / `删除网关`（`settings.gateways.row.delete` → 弹窗 `删除 {name}？`，若删除当前活动提供商须先选择 `切换到` 替代项）
  - **变更生效横幅**：修改 `model_provider` 后出现 `提供商更改已准备就绪，可以应用` / `现有聊天将停止运行` / `重启 ChatGPT`（`settings.gateways.restart.*`）。
  - **组织托管页脚**：当 `requirements.modelProvider` 存在时显示 `提供商选择由你所在的组织管理`（`settings.gateways.managed`）。
- **本仓精确差距（`file:line`）**：
  1. **整页缺失 & 侧栏缺失**：全仓 `rg "ProvidersModels|gateway"` 命中为 0；[types.ts](file:///d:/Repos/codex-desktop-native/src/types.ts#L452) 仅留废弃 slug `"providers-models"`，[SettingsView.tsx](file:///d:/Repos/codex-desktop-native/src/components/SettingsView.tsx#L264) 与 L442 将其直接重定向到 `agent`（而 `AgentSettings.tsx` 中也没有模型提供商管理表！）。
  2. **侧栏顺序偏离官方**：`SettingsView.tsx:140-149` `编码` 分组缺少 `gateways`（`模型提供商`）。
- **处置与诚实置灰边界**：
  - 在 `types.ts` 新增 `"gateways"`（保留 `"providers-models"` 别名重定向至 `"gateways"`），在 `SettingsView.tsx` `编码` 分组 `hooks-settings` 后插入 `{ slug: "gateways", label: "模型提供商" }`。
  - 新建 1:1 扁平 1px 发丝线组件 `GatewaysSettings.{tsx,css}`：
    - **真实本地闭环**：通过 `config/read` 与 `config/batchWrite` 真实读写 `~/.codex/config.toml` 的 `model_provider` 与 `model_providers.*`；展示 `OpenAI`（`内置提供商`）与已配置的自定义提供商行；支持 `切换提供商`、`查看配置`、`编辑提供商`、`删除提供商`（含替代选择弹窗）及触发 `onRestartAppServer()` 应用变更。
    - **诚实置灰边界**：对于依赖官方专有云端托管向导或外部 CLI 探测的能力（如 `GCP Vertex / gcloud` 凭据探测、AWS Bedrock 自动发现、云端推理探针 `测试连接` 在无对应 RPC 时），在原操作菜单/按钮槽位保持 **`disabled` 置灰** + 简洁提示，绝不伪造“已连接”绿标或假测试通过。

---

### 2.8 `cloud-settings`（`云端偏好设置`）与 `codex-cloud`（`Codex 云端`）

- **官方锚点**：
  - `async/666047.aff98a886f.js`（`sha256:D56C0D67767AE60F`，`Vg34` `CloudPreferencesSettings` + `Jl3I` 词条与选项）；
  - `async/984032.468e46293d.js`（`sha256:61C5BD5E466EE429`，`d8Xt#CodexCloudSettings`：两页签 `环境` / `个人保险库`，顶部 `搜索` + `创建环境`）；
  - `async/259101.a3c6bc9067.js`（`cloud-settings` 与 `codex-cloud` 均严格受 `cloudAccess === true` 门控；无云资格或离线时侧栏隐藏）。
- **官方精确 `zh-CN` 词条与结构**：
  - **`cloud-settings`（`云端偏好设置`）**：
    - H1：`云端偏好设置`（`settings.nav.cloudSettings`）；副标题：`为在云端运行的任务设置默认值`（`settings.overview.cloud-settings`）。
    - 控件 1 — **`差异视图`**（`settings.general.cloudPreferences.diffView.label`）：描述 `选择如何在云端聊天中显示更改`；分段按钮 **`统一`**（`unified`）/ **`分栏`**（`split`）。
    - 控件 2 — **`分支格式`**（`settings.general.cloudPreferences.branchFormat.title`）：输入框（`aria-label="分支格式模式"`，占位符 `codex/{pattern}`）+ `可用占位符` 列表 + 实时预览 `示例：{branchName}` + **`保存`** 按钮（附官方 6 条校验错误提示）。
  - **`codex-cloud`（`Codex 云端`）**：
    - H1（28px/500）：`Codex 云端`；副标题：`设置云端环境，为 Codex 在你的项目中开展工作提供所需的代码仓库、工具和设置`（切到 `个人保险库` Tab 时切换为 `保存你自己的环境变量和网络密钥，以便在云端任务中使用`）。
    - 页签栏：`环境` / `个人保险库` + 右侧搜索框 + `+ 创建环境` 按钮 + 扁平 1px 发丝线环境表（`环境` / `共享` / `…`）。
- **本仓精确差距（`file:line`）**：
  1. **`CloudPreferencesSettings.tsx` 为 9 行自造占位文字**：[CloudPreferencesSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/CloudPreferencesSettings.tsx#L1-L9) 仅渲染 `<h3>云端偏好</h3>` + 2 段开发解释文本，无 `差异视图` 分段按钮、无 `分支格式` 输入框与 `保存` 按钮，且缺页头副标题。
  2. **`CloudEnvironmentsView.tsx` 标题级别与样式破版**：
     - [CloudEnvironmentsView.tsx](file:///d:/Repos/codex-desktop-native/src/components/CloudEnvironmentsView.tsx#L724) 使用 `<h2>Codex 云端</h2>` 而非标准 `<h1>`（28px/500，与其余设置页 H1 不一致）。
     - [CloudEnvironmentsView.css](file:///d:/Repos/codex-desktop-native/src/components/CloudEnvironmentsView.css#L41-L93)（及 L131/L203/L234/L275/L307/L345）使用未定义变量 `--bg-surface-2`/`--bg-surface` 与硬编码 `#222226`/`#2d2d32`/`#10a37f`，在 Light `#ffffff` 下出现大面积暗灰块，在 Dark `#181818` 下亦呈厚重紫灰盒子！
  3. **未按官方门控收敛**：[SettingsView.tsx](file:///d:/Repos/codex-desktop-native/src/components/SettingsView.tsx#L143-L144) 在离线/无云端资格时依然常驻 `云端偏好设置` 与 `Codex 云端`。
- **处置与诚实置灰边界**：
  - **门控策略**：对照官方 `259101`——当检测到已登录账号明确 `cloudAccess === false` 或处于离线模式时，侧栏可选隐藏（与官方截图 1:1）；若因深链或兼容保留入口可见，则：
    - `CloudPreferencesSettings.tsx` 彻底移除 9 行自造占位段落，按官方 `666047` 渲染 **`差异视图`**（`统一` / `分栏`）与 **`分支格式`**（`codex/{pattern}` + `保存`），无云端偏好读写服务时**全部控件原位 `disabled` 置灰** + 一行简洁状态提示，绝不伪造本地假保存！
    - `CloudEnvironmentsView.tsx` 将嵌入模式主标题升级为 `<h1>`（28px/500），**彻底清理 `CloudEnvironmentsView.css` 全部未定义 `--bg-surface*` / `#222226` / `#2d2d32` / `#10a37f`**，改用 `--settings-canvas-bg` + `1px solid var(--settings-divider)` 双主题发丝线规范；无云端访问资格时，保留官方两页签与工具栏框架，将 `个人保险库` Tab、`搜索` 输入与 `+ 创建环境` 按钮原位 `disabled` 置灰（现有 L748/L760 已部分做到，补齐搜索框置灰即可）。

---

## 3. 无文件重叠的双轨并行实施计划（Disjoint 2-Track Parallel Plan）

> **文件归属铁律**：Track A 与 Track B **零文件交集**，可 100% 并行推进；公共 Settings 壳层微调单独归入 **Shared Shell Sync（由 T3A 或 Coordinator 在前后置单点合入）**，严禁两条并行轨道同时编辑 `SettingsView.tsx` / `SettingsView.css` / `types.ts`。

### 前置/协同：Shared Shell Sync（仅 4 个公共文件，建议由 T3A 壳层轨道统一合入）

| 文件 | 改动摘要 |
|---|---|
| `src/types.ts` | `SettingsSectionSlug` 新增 `"gateways"` 与 `"skills-settings"` |
| `src/components/SettingsView.tsx` | ① `编码` 组在 `hooks-settings` 后插入 `gateways`（`模型提供商`）；② `providers-models` → `gateways`、`skills-settings` → `plugins-settings?tab=skills` 重定向；③ `cloud-settings` / `codex-cloud` 门控接入与 `gateways` 渲染挂点；④ 页头 `.panel-page-header` 补齐 `computer-use` / `browser-use` / `code-review` / `git-settings` / `local-environments` / `gateways` / `cloud-settings` 官方 `zh-CN` 副标题 |
| `src/components/SettingsView.css` | 修复 `--settings-canvas-bg: #181818`、`--settings-sidebar-bg: #181818`、`--settings-text-primary: #ffffff`、`--settings-divider: rgba(255,255,255,0.08)`（Dark）与 `#ffffff` / `rgb(26,28,31)` / `rgba(26,28,31,0.08)`（Light） |
| `src/components/SettingsNavIcon.tsx` | 为 `"gateways"` 注册官方模型提供商图标 |

### Track 1 — Integration 集成组轨道（`S18`–`S21`）

**独占文件集（与 Track 2 零重叠）**：
- `src/components/SkillsMcpView.tsx`
- `src/components/PluginsMarket.css`
- `src/components/PluginManagementToolbar.tsx` / `PluginManagementToolbar.css`
- `src/components/McpSettings.tsx` / `McpSettings.css`
- `src/components/ControlCapabilitySettings.tsx` +（新建）`src/components/ControlCapabilitySettings.css`
- `src/components/AppshotsSettings.tsx` / `AppshotsSettings.css`

**逐项交付清单**：
1. **`S18` (`plugins-settings`)**：拆除 `SkillsMcpView.tsx:2488-2508` 顶栏自造 `权限` 按钮；修正 `浏览目录` 按当前 Tab（`skills` vs `plugins`）跳转；将 `PluginsMarket.css` 管理态 `.pm-management-page` 中的 `var(--bg-card, #1c1c1c)` 替换为透明 1px 发丝线行；将 `McpSettings.tsx` OAuth 未登录说明收敛为原位 `disabled` 按钮 + tooltip。
2. **`S19` (`computer-use`)**：彻底拆除 `ControlCapabilitySettings.tsx:67-388` 的 Win32 实时窗口探测、UIA 预览、紧急停止、管理插件等自造调试台；按官方 `721731` 重建 `始终允许的应用`（接真实 `computer_use_service_info`/`computer_use_revoke_app` + 官方移除确认弹窗 + 空态 `暂无`）、`音效模式`（原位 `disabled` 下拉）、`控制`（`Chrome` / `更多浏览器` / `Microsoft Word` / `Microsoft PowerPoint` 原位 `disabled` 置灰行）；Windows 隐藏 macOS `锁屏操作`。
3. **`S20` (`appshots`)**：移除 `AppshotsSettings.tsx:34-42` 的 `appshots-offline-manual-note` 自造段落；离线/无资格态改为保留 Hero + 3 行控件并统一 `disabled` 置灰 + 单行状态与 `重试` 钮；清除 `AppshotsSettings.css` Hero 重框与重复开关样式，统一复用标准发丝线与开关 token。
4. **`S21` (`browser-use`)**：彻底拆除 `ControlCapabilitySettings.tsx:418-628` 的 `内置 WebView2 浏览器` 状态块与 `安全隔离与能力边界` 两段说明；按官方 `524289` 5 分区（`Browser Use` 顶行 / `常规` / `自动填充和密码` / `下载` / `扩展程序` / `浏览器权限`）1px 发丝线重建；`常规 → 浏览数据` 接入真实 `browser_clear_data` + 确认弹窗，其余 WebView2 未支持项全部原位 `disabled` 置灰 + tooltip。

### Track 2 — Coding 编码组轨道（`S22`–`S27` + `gateways` + `cloud-settings` / `codex-cloud`）

**独占文件集（与 Track 1 零重叠）**：
- `src/components/HooksSettings.tsx` / `HooksSettings.css`
- `src/components/RemoteConnectionsSettings.tsx` / `RemoteConnectionsSettings.css`
- `src/components/CodeReviewSettings.tsx` / `CodeReviewSettings.css` / `ReviewProviderSettings.tsx`
- `src/components/GitSettings.tsx` / `GitSettings.css`
- `src/components/LocalEnvironmentSettings.tsx` / `LocalEnvironmentSettings.css`
- `src/components/WorktreeSettings.tsx` / `WorktreeSettings.css`
- （新建）`src/components/GatewaysSettings.tsx` / `GatewaysSettings.css`
- `src/components/CloudPreferencesSettings.tsx` +（新建或复用）`src/components/CloudPreferencesSettings.css`
- `src/components/CloudEnvironmentsView.tsx` / `CloudEnvironmentsView.css`

**逐项交付清单**：
1. **`S22` (`hooks-settings`) & `S23` (`connections`) 像素收口**：移除 `HooksSettings.css:26,55` 负边距 Hack 与 `#212121` 回退；移除 `RemoteConnectionsSettings.css:8` `#212121` 回退；验证 CW-03（无新建钩子）与 CW-04（`控制其他设备` 原位 `设置` 置灰）零回退。
2. **`S24` (`code-review`)**：移除 `CodeReviewSettings.css:10-11` `-29px` Hack；补齐 `将审查链接复制为` 行、`代码导航` 分区（无 LSP 时 `启用代码导航` 开关原位 `disabled` 置灰）、`代码仓库` 分区（未连远端账号时展示官方空态 `关联 GitHub 账户以配置代码仓库审查` 与禁用搜索框）；优化 `ReviewProviderSettings.tsx` 未登录态为原位 `disabled` 下拉而非整行报错替换。
3. **`S25` (`git-settings`)**：移除 `GitSettings.css:9-10` `-29px` Hack；将 `.git-branch-prefix-input` 校准为 `32px` 高 / `10px` 圆角（Dark 带 `rgba(255,255,255,0.06)` 浅填），复用标准开关 token 与 `--settings-canvas-bg`。
4. **`S26` (`local-environments`)**：将 `LocalEnvironmentSettings.css` 中盒式 `--bg-secondary` 背景块平拍为 1px 发丝线行；将原生 `<select>` 替换为 `<GeneralPreferenceSelect />` 消除 Dark 模式白底弹层。
5. **`S27` (`worktrees`)**：修复 `WorktreeSettings.css` 中 `工作树根目录`（`32px` + Dark 浅填充）与 `保留的工作树数量`（`84×32px`）尺寸、清除 L555 `#212121` 回退并对齐 Dark `0.08` 发丝线。
6. **`gateways` (`模型提供商`)**：按官方 `433468` 新建 `GatewaysSettings.{tsx,css}`，接入 `config/read` + `config/batchWrite` 真实读写 `model_provider` / `model_providers.*`（含 `OpenAI` 内置行、添加/编辑/查看/切换/删除弹窗、重启提示条），无云端/CLI 探针时 `测试连接` 等按原槽位 `disabled` 置灰。
7. **`cloud-settings` & `codex-cloud`**：将 `CloudPreferencesSettings.tsx` 从 9 行占位文升级为官方 `666047` `差异视图`（`统一`/`分栏`）+ `分支格式`（`codex/{pattern}` + `保存`）原位 `disabled` 置灰布局；将 `CloudEnvironmentsView.tsx:724` `<h2>` 升级为 `<h1>` 并彻底清除 `CloudEnvironmentsView.css` 全部未定义 `--bg-surface*` / `#222226` / `#2d2d32` / `#10a37f` 硬编码暗盒。

---

## 4. 验收检查清单（Verification Checklist）

### 4.1 静态与构建门禁（全部退出码 `0`）

- [ ] `npx tsc --noEmit` — 0 TypeScript 错误
- [ ] `npm run build` — Vite 生产产物成功
- [ ] `node scripts/verify-shortcuts.mjs` — 快捷键映射无回归
- [ ] `node scripts/verify-ui-parity-release.mjs` — 既有 UI 契约测试全通过（若有新增控件/移除自造轮子，同步更新对应断言，绝不弱化真实行为校验）
- [ ] `git diff --check` — 0 空白/冲突标记错误
- [ ] `git -C D:\Repos\codex-app-offline status --short` — 官方离线基线保持 100% 干净

### 4.2 原生 WebView2 逐页像素与交互验收（Dark `#181818` & Light `#ffffff` × `1280×860` & `960×700` × `zh-CN`）

对以下 **12 个单元**逐一在隔离 `CODEX_HOME` + 隔离 `WEBVIEW2_USER_DATA_FOLDER` 的最新 Debug/Release EXE 中实测并留存双主题截图（`consoleErrors === 0`、`docOverflowX === false`、`STRAY_PROCS === 0`）：

- [ ] **S18 `plugins-settings`**：页头仅 `浏览目录` + `+`（无 `权限` 钮）；`/settings/mcp-settings` 自动切 MCP Tab、`/settings/skills-settings` 自动切技能 Tab；Dark `#181818` / Light `#ffffff` 无厚重 `#282828` 卡片。
- [ ] **S19 `computer-use`**：无任何 Win32 HWND 实时窗口列表或 UIA 树调试面板；`始终允许的应用` 读写真实授权列表与移除确认框生效；音效与 `控制` 组（Chrome/Word/PowerPoint）原位 `disabled` 置灰清晰可读；Windows 不显示 `锁屏操作`。
- [ ] **S20 `appshots`**：无自造 `appshots-offline-manual-note` 段落；登录具备资格时快捷键/目标位置/播放音效全闭环；离线/无资格时保留 3 控件原位 `disabled` 置灰 + 重试钮。
- [ ] **S21 `browser-use`**：无 `隔离浏览器运行时` 工程状态块与 `安全隔离与能力边界` 说明段；5 个官方分组 1px 发丝线清晰；`常规 → 浏览数据 → 清除所有浏览数据` 弹确认框并真实调用 `browser_clear_data`；其余未支持行原位 `disabled` 置灰。
- [ ] **S22 `hooks-settings`**：确认无「新建钩子」按钮/弹窗；H1/副标题/刷新钮无负边距错位；双主题抽屉与分割线像素干净。
- [ ] **S23 `connections`**：4 个 Tab（`控制此电脑` / `控制其他设备` / `SSH` / `WSL`）全检；`控制其他设备` 仅显官方插画 + 置灰 `设置` 钮 + TPM 2.0 说明，无自造横幅；双主题无 `#212121` 残留。
- [ ] **S24 `code-review`**：包含 `应用偏好设置`（含 `将审查链接复制为`）、`审查说明`（自动保存 + 卸载刷盘）、`代码导航`（无 LSP 置灰）、`代码仓库`（未关联空态）；无 `-29px` Hack。
- [ ] **S25 `git-settings`**：全部 6 控件 + 2 指令框读写持久化与冷重启读回通过；`分支前缀` `32px` 输入框与开关双主题像素对齐。
- [ ] **S26 `local-environments`**：项目/默认/继承环境扁平 1px 行无灰盒；`<GeneralPreferenceSelect />` Dark 下拉无白底；新建/编辑/保存/未保存放弃确认框闭环。
- [ ] **S27 `worktrees`**：同数据场景（0 仓库或 1 仓库）与 `.ref/parity/pixel-26.1120/reference/settings-worktrees-fullpage-{dark,light}-1280x860.png` 像素复测，H1 白色 `#ffffff`、输入框高度 `32px`、无独立 `/worktrees` 页。
- [ ] **`gateways` (`模型提供商`)**：侧栏位于 `钩子` 与 `连接` 之间；展示 `OpenAI`（`内置提供商`）与 `config.toml` 提供商列表；增改删切真实落盘并提示重启生效；未支持探测项原位 `disabled` 置灰。
- [ ] **`cloud-settings` & `codex-cloud`**：`cloud-settings` 展示官方 `差异视图`（`统一`/`分栏`）+ `分支格式`（`codex/{pattern}` + `保存`），离线态原位 `disabled` 置灰；`codex-cloud` H1 `28px/500`，Light `#ffffff` 下**零暗紫/暗灰块残留**，无云资格时按门控隐藏或原位 `disabled` 置灰。
