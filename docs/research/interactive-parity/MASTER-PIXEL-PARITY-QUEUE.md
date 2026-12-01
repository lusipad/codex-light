# 全应用逐页像素与交互复刻总队列（Official `26.1120.6357.0` 严格 1:1 基准）

> **用户硬性指令**：**「逐个页面对照，像素级复刻，包括功能、交互；做不到的可以置灰，不要自己造新轮子」**
> **基准版本（只读，严禁修改）**：Windows 官方 Codex App **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` `26.1120.50957`，`codexBuildNumber` `30866`）
> - 官方只读离线包：`D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\`（`manifest.json` 命中 `sourceAsarSize=416116180`、`sourceAsarMtimeMs=1795954491063`，零写入、零重解压）
> - 官方只读 `app.asar`：`D:\Repos\codex-desktop-native\.ref\reference-desktop-26.1120\app\resources\app.asar`（SHA-256 `4461a8dd060bdfcdc6f533fbe1c882a2d620db473ecb8e974f65ca746bdf7449`）
> - 官方 `zh-CN` 词库：`webview/assets/locales/zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`（配对 `keys.4f006d52a0676d42.json.codex-gzip`，共 `42,876` 词条，由 `async/547807.0e46542b86.js` 加载）
> - 本轮实测真值截图库：`.ref/parity/pixel-26.1120/reference/`（含 `zh-CN` 深色 `#181818` 与浅色 `#ffffff` 双主题 `1280×860 @1x` PNG + DOM/计算样式 JSON）
> **最后更新**：2026-12-01（`v0.2.0-preview.32` Step 2 自验收口）
> **总体进度**：**Tier 0 + Tier 1 + Tier 2（`M01`–`M10` + `M12`）+ Tier 3（`S01`–`S27` + `gateways` + `cloud`）全量完成自造轮子清理、双主题像素复刻与自动化/原生 WebView2 实测自验（`232/232` parity + `9/9` P09–P14 + `1,251` Rust 单测 + `20` 组 `1280×860` Dark/Light WebView2 实测 `0` 报错/`0` 溢出/`0` 残留），现统一进入「待用户验收」**（详见 [T1-shell-workbench-pixel.md](T1-shell-workbench-pixel.md)、[T2-main-views-pixel.md](T2-main-views-pixel.md)、[T3A-settings-core-pixel.md](T3A-settings-core-pixel.md)、[T3B-settings-coding-pixel.md](T3B-settings-coding-pixel.md) 与 [v0.2.0-preview.32.md](../../releases/v0.2.0-preview.32.md)）。

---

## 1. 铁律与「反造轮子」门禁

1. **禁止自造新轮子**：官方 `26.1120.6357.0` 没有的独立页面、弹窗、表单、菜单项、说明横幅一律**拆除或回退到官方槽位**。
2. **做不到的按官方原槽位诚实置灰**：若某控件依赖 OpenAI 私有 TPM 2.0 / OAuth Step-Up / 专有云端后端而本机客户端无法执行，必须在**官方原按钮/原控件位置**保持像素一致的 `disabled` 置灰态 + 简洁提示，**不得**发明自定义说明卡片或替代流程。
3. **双边同语种、双主题、同尺寸**：全部对比必须以 **`zh-CN` + Dark（`#181818`）与 Light（`#ffffff`）+ `1280×860`（1x DPI）+ `960×700`（窄窗）** 同步验收；既有 `.ref/parity/web-ref-26.1120/`（`en-US` 浅色）仅作历史补充，新基准统一使用 `.ref/parity/pixel-26.1120/reference/` 的 **`zh-CN` 双主题真值**。
4. **单页闭环验收**：遵循 [逐界面交互对齐规则](../../INTERACTIVE-PARITY-STANDARD.md)（`I1`–`I8`）与 [AGENTS.md](../../../AGENTS.md)，每页分别记录「功能 / 界面像素 / 原生行为 / 用户验收」四栏状态，未获用户确认前最高标为「待用户验收」。

---

## 2. 官方 `26.1120.6357.0` 只读 `zh-CN` 双主题渲染引擎实证（Harness Status）

已实测验证（2026-12-01，`0` 控制台报错，`0` 残留进程，`git -C D:\Repos\codex-app-offline status` 100% 干净）：

### 2.1 核心启动机制与路由差异（实测结论）

| 能力维度 | 实测 verified 机制 | 关键注意事项 |
|---|---|---|
| **官方网关进程（只读）** | `node D:\Repos\codex-app-offline\web-gateway\gateway\dist\server.js` | 必须传入隔离临时 `CODEX_HOME`（可只读拷贝 `~/.codex/auth.json` 以渲染登录态页面如 `/projects`，**严禁**直指真实 `~/.codex`）；同时设置 `CODEX_WEB_OFFICIAL_BUNDLE_DIR` 与 `CODEX_DESKTOP_APP_PATH` 指向已预解压 `26.1120.6357.0` 目录，命中缓存零写入 |
| **强制 `zh-CN` 中文渲染** | 三重锁定：① 隔离 `CODEX_HOME/.codex-global-state.json` 写入 `"localeOverride": "zh-CN"` 及 `electron-persisted-atom-state.localeOverride="zh-CN"`；② Headless Chrome 启动参数 `--lang=zh-CN --accept-lang=zh-CN,zh`；③ CDP `Emulation.setLocaleOverride({ locale: "zh-CN" })` + `Accept-Language: zh-CN,zh;q=0.9` | 官方 bundle 已含 `codex-offline:i18n-default-enabled`，自动加载 `547807.0e46542b86.js` + `zh-CN.keys.*.codex-gzip` |
| **Dark / Light 双主题** | CDP `Emulation.setEmulatedMedia({ features: [{ name: "prefers-color-scheme", value: "dark" \| "light" }] })` | 实测切换即时生效：Dark 下 `data-theme="dark"`、主画布 `oklab(0.209035 …)`（`#181818`）；Light 下 `data-theme="light"`、主画布 `rgb(255, 255, 255)` |
| **视口与 DPI 锁定** | `--window-size=1280,860 --force-device-scale-factor=1` + CDP `Emulation.setDeviceMetricsOverride({ width, height, deviceScaleFactor: 1, mobile: false })` | 窄窗同理切换 `{ width: 960, height: 700, deviceScaleFactor: 1, mobile: false }` |
| **全屏页面直达路由** | 启动 URL 使用 `http://127.0.0.1:<PORT>/?initialRoute=%2Fsettings%2Fworktrees`（或 `%2Fprojects`、`%2Fautomations` 等） | 直接加载 `/settings/worktrees`（不带 `?initialRoute=`）会被 MemoryRouter 回落到 `/`；使用 `?initialRoute=` 才能渲染**全屏设置布局（`isDialog=false`，`asideWidth=288`，`asideRight=340`，`h1=28px/500`）** |
| **应用内 SPA 跳转** | `window.dispatchEvent(new MessageEvent("message", { data: { type: "navigate-to-route", path }, origin: location.origin, source: window }))` | 触发官方 `886197` 路由器的 `navigate-to-route` 监听器；注意从非设置页跳转 `/settings/*` 会以**官方圆角悬浮设置弹窗（`role="dialog"`）**打开，恰好可用于验证弹窗态！ |
| **`/worktrees` 路由实测** | `navigate-to-route` 到 `/worktrees` 后立即重定向回 `/`（`actualPath: "/"`） | **运行时 + 静态双重实证**：官方 `26.1120.6357.0` **不存在独立 `/worktrees` 页面**，唯一工作树界面为 `/settings/worktrees` |
| **本地项目数据注入** | 在隔离 `CODEX_HOME/.codex-global-state.json` 写入 `local-projects` + `electron-saved-workspace-roots` + `active-workspace-roots` | 实测可在 `/projects` 同时采集**零项目空态**（`projects-{dark,light}`）与**有项目表格态**（`projects-populated-{dark,light}`） |

### 2.2 本轮已落盘的官方 `26.1120.6357.0` `zh-CN` 真值产物

目录：`.ref/parity/pixel-26.1120/reference/`（清单：`capture-manifest.json`）：

| 文件名（PNG + 同名 JSON） | 官方路由 / 模式 | 主题 | 关键实测锚点（`1280×860 @1x`） |
|---|---|---|---|
| `home-dark-1280x860.{png,json}` | `/`（首页 `01H`） | Dark | `data-theme="dark"`, `mainBg=#181818`, `zh-CN`（`我们要构建什么？` / `此计算机` / `选择项目` / `帮我批准`） |
| `home-light-1280x860.{png,json}` | `/`（首页 `01H`） | Light | `data-theme="light"`, `mainBg=#ffffff`, `zh-CN` |
| `projects-dark-1280x860.{png,json}` | `/projects`（空态） | Dark | **仅 52px 左 Rail（隐藏 288px 侧栏）**；左上 `项目`（`24px/500`）+ 副标题；隐藏搜索/表头；居中白色胶囊 `+ 新建项目` |
| `projects-light-1280x860.{png,json}` | `/projects`（空态） | Light | 同上；居中黑色胶囊 `+ 新建项目` |
| `projects-populated-dark-1280x860.{png,json}` | `/projects`（2 项目列表态） | Dark | 仅 52px Rail；页头 `项目`（`x=100, y=62, 24px/500`）+ 右侧胶囊搜索 `搜索项目` + 白色胶囊 `+ 创建`；扁平表头 `名称` / `更新时间 ↓`；无外框 1px 分割线行 + 右侧 `…` / 图钉 / 新聊天 3 图标 |
| `projects-populated-light-1280x860.{png,json}` | `/projects`（2 项目列表态） | Light | 同上；纯白 `#ffffff` 画布 + 黑色 `+ 创建` 胶囊 |
| `settings-worktrees-fullpage-dark-1280x860.{png,json}` | `/?initialRoute=%2Fsettings%2Fworktrees`（全屏） | Dark | `isDialog=false`；`h1="Worktrees"`（`x=441.5, y=74, 28px/500/33.6px`）；`创建与清理` 6 控件 + `托管的工作树` + 刷新钮 |
| `settings-worktrees-fullpage-light-1280x860.{png,json}` | `/?initialRoute=%2Fsettings%2Fworktrees`（全屏） | Light | 同上；纯白画布 + 1px 发丝线 |
| `settings-worktrees-dark-1280x860.{png,json}` | `navigate-to-route` → `/settings/worktrees`（弹窗） | Dark | `role="dialog"` 圆角悬浮设置框 + 右上 `×` 关闭按钮 |
| `settings-worktrees-light-1280x860.{png,json}` | `navigate-to-route` → `/settings/worktrees`（弹窗） | Light | 同上 |

---

## 3. 全仓已识别「自造轮子（Custom Wheels）」拆除清单

以下项均已通过官方 `26.1120.6357.0` 静态 chunk + 实机运行交叉核实，**CW-01 至 CW-07 已全部落地拆除/收口并通过原生 WebView2 自验（待用户验收）**：

| 编号 | 所在单元 / 文件 | 自造轮子现状 | 官方 `26.1120.6357.0` 真实行为 | 处置要求与当前状态 |
|---|---|---|---|---|
| **CW-01** | **P08 Worktrees** · `src/components/WorktreesView.tsx`, `NavigationRail.tsx`, `App.tsx`, `QuickSearchModal.tsx` | 独立 `/worktrees` 全屏页 + 巨大亮蓝 `+ 创建隔离 Worktree` 表单 + Explore 菜单 `Worktrees` 入口 + 非官方暗灰圆角大卡片 + 竖排红字 `移\n除` | **无 `/worktrees` 路由**（实测重定向 `/`）；仅在 `设置 → 编码 → Worktrees`（`430642.989917c37f.js`）管理偏好与托管工作树列表；Explore 菜单无 Worktrees 项 | **已拆除并自验通过（待用户验收）**：独立 `/worktrees` 与 Explore 入口已移除，旧深链统一导向 `/settings/worktrees` |
| **CW-02** | **P07 Projects** · `src/components/ProjectsIndexView.tsx/.css`, `ProjectEditDialog.tsx` | 暗色误用 `#212121` 与未定义 CSS 变量 `--bg-active`/`--bg-elevated`；内联重复简陋新建弹窗并自造「手动输入路径框」；`…` 菜单多塞 `打开目录`/`上移`/`下移` 3 项；空态错留搜索/按钮/表头；协议失败自造 4 列回退表；进入 `/projects` 未收起 288px 侧栏 | `4948.dbcd06d409.js`：全宽 `#181818`/`#ffffff` 扁平表、**隐藏 288px 侧栏（仅 52px Rail）**、行首 `ProjectAppearancePicker`、严格 5 项 `…` 菜单、空态居中 `+ 新建项目`、错误态居中 `无法加载项目` + `重试` | **已拆除并自验通过（待用户验收）**：全面按 [P07-projects-pixel.md](P07-projects-pixel.md) 对齐，远程主机无连接时原位置灰 |
| **CW-03** | **P05 Hooks** · `src/components/HooksSettings.tsx` | 自造「**新建钩子**」按钮与「新建钩子」弹窗表单（本地写 `hooks.json`） | `136096.945ae8d7dd.js` 全部词条核实：**官方无新建钩子按钮及表单**，仅支持查看、信任（`信任` / `全部信任`）、启停、刷新、`打开配置文件` | **已拆除并自验通过（待用户验收）**：已移除「新建钩子」按钮与表单弹窗并完成双主题像素收口 |
| **CW-04** | **P06 Connections** · `src/components/RemoteConnectionsSettings.tsx` | `控制其他设备` 页签内自造大段解释横幅（`当前桌面客户端暂不支持该专有能力...`） | `178725.fe899b0403.js` 渲染官方原版空态/授权卡片与 `设置` / `添加设备` 按钮 | **已拆除并自验通过（待用户验收）**：已移除自造说明横幅，保留官方布局并将 TPM 2.0 依赖项原位 `disabled` 置灰 |
| **CW-05** | **Shell Explore 菜单** · `src/components/NavigationRail.tsx` | Explore 弹层自造塞入 `Worktrees`、`Sites 托管`、`云开发环境`、`收件箱`、`已归档的聊天` 等非官方项 | 实机 `33-view-explore.png` + `886197`：官方 Explore 弹层为 `项目`、`图像`、`财务`、`地图`、`购物`、`GPT`、`学习`、`代码审查`（默认固定）及已装扩展 | **已拆除并自验通过（待用户验收）**：严格对齐官方 8 项顺序，4 个消费级云端项按原槽位诚实 `disabled` 置灰（[T1-shell-workbench-pixel.md](T1-shell-workbench-pixel.md)） |
| **CW-06** | **Settings 常规页** · `src/components/SettingsView.tsx` | 在 `常规`（`general-settings`）底部自造挂载 `<ExperimentalFeatures />` | 静态核实 `25051.1c498ad26b.js`（`GeneralSettings`）**不含**实验功能；实验功能属于 `配置`（`agent` / `181649.8480631449.js`） | **已归位并自验通过（待用户验收）**：`<ExperimentalFeatures />` 已从 `常规` 迁回 `配置`（[T3A-settings-core-pixel.md](T3A-settings-core-pixel.md)） |
| **CW-07** | **Settings 侧栏分组与命名** · `src/components/SettingsView.tsx` | ① `pets` 标为「虚拟宠物」；② `storage` 标为「存储空间」；③ `gateways`（`模型提供商`）缺失独立入口；④ 深色外框与主按钮色值漂移 | 实机 `settings-worktrees-fullpage-dark` 侧栏 + `468418.3491a7e111.js#eF`/`Y6nA`（确认 `storage` 短路返回 `设备存储`、`pets` 为 `迷你界面和智能伙伴`、`gateways` 位于 `钩子` 后） | **已校准并自验通过（待用户验收）**：侧栏 `<h1>设置</h1>`、`#151515`/`#181818`、单色实心主按钮、`迷你界面和智能伙伴`、`设备存储` 与独立 `模型提供商` 全部到位（[T3A-settings-core-pixel.md](T3A-settings-core-pixel.md)、[T3B-settings-coding-pixel.md](T3B-settings-coding-pixel.md)） |

---

## 4. 总推进优先级与主页面全量排期表（Tier 0 → Tier 3）

**执行顺序铁律**：优先清零用户点名差评页面与近期已做页面里的自造轮子，再推进核心壳层与主工作台、全量主视图、最后逐区过关全部 27 个设置分区（含 `模型提供商` 与 `云端`）。**截至 `v0.2.0-preview.32`，Tier 0–Tier 3 全部单元已完成自验（含原生 WebView2 20 组双主题实测），统一处于「待用户验收」状态。**

### Tier 0 — 用户点名最高优先级（自验通过，待用户验收）

| 队列序 | 单元编号 | 页面 / 路由 | 官方 `26.1120` 路由 & Chunk | 本项目源码文件 | 已知自造轮子 / 必须置灰边界 | 当前规格与状态 |
|---|---|---|---|---|---|---|
| **01** | **P07** | **项目 (`Projects`)** | `/projects` · `4948.dbcd06d409.js` (`ProjectsIndexPage`)；`/projects?projectId=...`（云端） | `src/components/ProjectsIndexView.{tsx,css}`, `ProjectEditDialog.tsx`, `src/projects.ts`, `src/App.tsx`, `src/components/CodexSidebar.tsx` | **CW-02**：已移除内联新建弹窗/手动路径框/3 个多余 `…` 菜单项/4 列错误回退表；进入 `/projects` 收起 288px 侧栏；补齐 `ProjectAppearancePicker`；无远程主机时创建框远程项置灰 | 自验通过，**待用户验收**（[P07-projects-pixel.md](P07-projects-pixel.md)） |
| **02** | **P08** | **工作树 (`Worktrees`)** | **无 `/worktrees`**（实测重定向 `/`）；仅 `/settings/worktrees` · `430642.989917c37f.js` (`WorktreesSettingsPage`) | `src/components/WorktreeSettings.{tsx,css}`, `WorktreeInventory.tsx`, `NavigationRail.tsx`, `SettingsView.tsx`, `src-tauri/src/worktree*.rs` | **CW-01**：已拆除独立 `/worktrees` 大蓝表单页及 Explore 入口；严格 1:1 复刻 `/settings/worktrees` 6 个设置行与托管列表；无内置快照恢复点时恢复动作置灰 | 自验通过，**待用户验收**（[P08-worktrees-pixel.md](P08-worktrees-pixel.md)） |
| **03** | **P05-fix** | **钩子 (`Hooks`) 去轮子收口** | `/settings/hooks-settings` · `136096.945ae8d7dd.js` (`HooksSettings`) | `src/components/HooksSettings.{tsx,css}`, `HookStatsDialog.{tsx,css}`, `ComposerHookReview.tsx` | **CW-03**：已拆除自造「新建钩子」按钮及弹窗并完成双主题像素收口 | 自验通过，**待用户验收**（[T3B-settings-coding-pixel.md](T3B-settings-coding-pixel.md)） |
| **04** | **P06-fix** | **连接 (`Connections`) 去轮子收口** | `/settings/connections/:tab?` · `178725.fe899b0403.js` (`RemoteConnectionsSettings`)；独立页 `/remote-connections` · `49517.291d3390a5.js` | `src/components/RemoteConnectionsSettings.{tsx,css}`, `RemoteConnectionDialogs.tsx`, `src-tauri/src/remote_connections.rs` | **CW-04**：已移除 `控制其他设备` 自造解释横幅，保留官方原布局 + TPM 2.0 授权项原位置灰 | 自验通过，**待用户验收**（[T3B-settings-coding-pixel.md](T3B-settings-coding-pixel.md)） |

### Tier 1 — 公共外壳、首页与核心工作台（自验通过，待用户验收）

| 队列序 | 单元编号 | 页面 / 路由 | 官方 `26.1120` 路由 & Chunk | 本项目源码文件 | 已知自造轮子 / 必须置灰边界 | 当前状态 |
|---|---|---|---|---|---|---|
| **05** | **P01** | **公共外壳 + 首页 `01H`**（顶栏、52px Rail、288px Sidebar、Explore 弹层、Profile 菜单、Hero、Composer） | `/` · `886197.c743fd93b0.js` + `49792.d8d33ace73.js` | `AppTitleBar.{tsx,css}`, `NavigationRail.{tsx,css}`, `CodexSidebar.{tsx,css}`, `ComposerBox.{tsx,css}`, `ModelSelector.{tsx,css}`, `TooltipLayer.{tsx,css}`, `App.tsx`, `styles.css`, `Icons.tsx` | **CW-05** 已落地：外框 `#151515` < 主画布 `#181818`、顶栏 `46px`、Rail `资料空间`、Explore 官方 8 项 + 4 消费端置灰、Hero `48px`/字重 `500`、实时语音无后端原位置灰 | 自验通过，**待用户验收**（[P01-shell-and-home.md](P01-shell-and-home.md)、[T1-shell-workbench-pixel.md](T1-shell-workbench-pixel.md)） |
| **06** | **P02** | **对话主视图 & 本地工作台抽屉**（消息流、活动折叠分组、顶栏工具区、审批卡、侧边聊天、DiffDrawer/Files/Git/TerminalDock/PlanPanel/内置浏览器） | `/local/:conversationId`, `/diff`, `/plan-summary` · `808229.99ba78abf5.js` (`LocalConversationPage`), `737356.03f13c33e7.js` (`EditorDiffPage`), `474609.276805d562.js` (`PlanSummaryPage`) | `App.tsx`, `ThreadHeaderToolbar.*`, `ThreadActivityTimeline.*`, `DiffDrawer.{tsx,css}`, `DiffDrawerWorkspace.css`, `TerminalDock.{tsx,css}`, `BrowserToolbar.{tsx,css}`, `NewTabPage.tsx` | 已拆除 `DiffDrawer` 13 钮墙/`复制 Patch`/`.diff-commit-dock`/常驻 `摘要` 标签、`TerminalDock` `A-`/`A+`/`^C` 二层工具条及 `BrowserToolbar` 自造项；无底层宿主能力的浏览器项原位置灰 | 自验通过，**待用户验收**（[P02-thread-workbench.md](P02-thread-workbench.md)、[T1-shell-workbench-pixel.md](T1-shell-workbench-pixel.md)） |
| **07** | **P09 / T1** | **全局搜索 / 命令面板、Quick Chat、迷你宠物悬浮窗** | `/spotlight` · `796914.3ceb0efdf8.js` (`SpotlightPage`)；`/avatar-overlay` · `268134.7ec32865a9.js` (`AvatarOverlayNativePage`) | `QuickSearchModal.{tsx,css}`, `HotkeyWindow.{tsx,css}`, `MiniPetWidget.{tsx,css}`, `AppTitleBar.tsx` | `QuickSearchModal` 已对齐 `520px` + 2 项默认 `快捷操作` + 5 中文标签；拆除文件菜单开发入口并补齐 `HotkeyWindow` 双主题；`MiniPetWidget` 中文化与 `Escape` 还焦 | 自验通过，**待用户验收**（[T1-shell-workbench-pixel.md](T1-shell-workbench-pixel.md)） |

### Tier 2 — 全量二级主视图（覆盖官方 `26.1120.6357.0` 全部主路由，自验通过，待用户验收）

| 队列序 | 单元编号 | 页面名称 | 官方 `26.1120` 路由 & Chunk | 本项目源码文件 | 已知自造轮子 / 置灰边界 | 当前状态 |
|---|---|---|---|---|---|---|
| **08** | **M01** | **资料空间 / 资料库 (`Space` / `Library`)** | `/space/:pageId`, `/spaces/new`, `/spaces/:spaceId`, `/library/*`, `/library/file/:libraryFileId` · `6070.7f515f5e7b.js`, `10219.0cdac49036.js`, `715507.f610c4534a.js`, `866034.cb138caa37.js` | `LibraryView.{tsx,css}`, `LibraryPreviewPane.{tsx,css}`, `LibraryCleanupView.css`, `LibraryStickyHeader.{tsx,css}` | 已纳入 `RAIL_ONLY_MAIN_ROUTES`（`mainX=52`）、清理 230+ 行死样式并补齐双主题；云端上传/分享/收藏原槽位置灰 | 自验通过，**待用户验收**（[T2-main-views-pixel.md](T2-main-views-pixel.md)） |
| **09** | **M02** | **定时任务 (`Scheduled` / `Automations`)** | `/automations`, `/scheduled/:automationId` · `793495.f66ccb69ea.js`, `637055.e25220c979.js`, `45553.e22a90962f.js` | `AutomationsView.{tsx,css}`, `src-tauri/src/automations.rs` | 已纳入 `RAIL_ONLY_MAIN_ROUTES`；对齐 `新建任务`/状态筛选/空态/删除弹窗；云端分享与云端事件触发原位置灰 | 自验通过，**待用户验收**（[T2-main-views-pixel.md](T2-main-views-pixel.md)） |
| **10** | **M03** | **插件目录 & 技能目录 & MCP 视图 (`Plugins` / `Skills`)** | `/plugins`, `/plugins/:pluginId`, `/plugins/:pluginId/edit`, `/skills` · `107421.4f790b3047.js`, `604319.e7b9433c41.js`, `720337.3d93bbc5d7.js` | `DurablePluginDirectoryPage.tsx`, `PluginDirectory.css`, `PluginDirectoryDetail.{tsx,css}`, `PluginDirectoryIncluded.{tsx,css}`, `PluginDirectoryOriginsView.{tsx,css}`, `SkillsMcpView.tsx`, `SkillPreviewDialog.{tsx,css}` | 已纳入 `RAIL_ONLY_MAIN_ROUTES`；新增 `PluginDirectory.css` 并补齐全部 Light `#ffffff` 规则；远端 OAuth 与云端插件编辑/安装原位置灰 | 自验通过，**待用户验收**（[T2-main-views-pixel.md](T2-main-views-pixel.md)） |
| **11** | **M04** | **代码审查 (`Code Review` / `Pull Requests`)** | `/pull-requests` + Code Review 路由 · `154846.5d8ec32dc2.js` (`CodeReviewPage`) | `CodeReviewView.{tsx,css}`, `RemoteReviewView.{tsx,css}`, `RemoteRevisionFiles.css`, `PinnedReviewChanges.tsx` | 已纳入 `RAIL_ONLY_MAIN_ROUTES`；拆除 `winget install` 教程大卡片与自造标题；`设置 GitHub` / `设置 GitLab（测试版）` 与远端审查无账号时原位置灰 | 自验通过，**待用户验收**（[T2-main-views-pixel.md](T2-main-views-pixel.md)） |
| **12** | **M05** | **Sites 站点托管 (`Sites`)** | `/sites`, `/sites/:projectId`, `/space/sites/*` · `426246.b28038d970.js`, `832016.8fd5299d8b.js`, `689475.11858e6f4b.js` | `SitesView.{tsx,css}`, `SiteSettingsForm.css`, `SiteDomainSettings.css`, `SiteSlugSettings.css`, `SiteSharingDialog.css` | 已纳入 `RAIL_ONLY_MAIN_ROUTES`；清零 551 行死代码与未定义 `--bg-surface*` 变量并补齐 Light 模式；云端发布/自定义域名原位置灰 | 自验通过，**待用户验收**（[T2-main-views-pixel.md](T2-main-views-pixel.md)） |
| **13** | **M06** | **收件箱 / 活动 (`Inbox` / `Activity`)** | `/inbox` → `/scheduled`；`/activity` · `403877.e45bb929ef.js` (`DesktopActivityRoute`) | `InboxView.{tsx,css}`, `src/activitySession.ts` | 已纳入 `RAIL_ONLY_MAIN_ROUTES`（`mainX=52`）并从 Explore 移除；重构为官方单行 `通知` 页头 + 1px 发丝线，清零内联样式与自造分段器 | 自验通过，**待用户验收**（[T2-main-views-pixel.md](T2-main-views-pixel.md)） |
| **14** | **M07** | **图像中心 (`Images`)** | Images 路由 · `160086.b21056c33b.js` (`ImagesPage`) | `ImagesView.{tsx,css}` | 已纳入 `RAIL_ONLY_MAIN_ROUTES`；对齐 `图像` 标题与双主题瀑布流；无在线生图能力时生成项原位置灰 | 自验通过，**待用户验收**（[T2-main-views-pixel.md](T2-main-views-pixel.md)） |
| **15** | **M08** | **GPT 探索 (`GPTs`)** | `/gpts`, `/gpts/editor/:gizmoId?` · `470649.f06057c197.js`, `239234.3b4ae2d196.js` | `GptsView.{tsx,css}` | 已纳入 `RAIL_ONLY_MAIN_ROUTES`；对齐 `GPT` 译名与双主题网格；无在线 GPT 编辑器时创建钮原位置灰 | 自验通过，**待用户验收**（[T2-main-views-pixel.md](T2-main-views-pixel.md)） |
| **16** | **M09** | **归档页 (`Archive`)** | `/archive` · `821345.f51b230a34.js` (`DataControlsSettings`) | `ArchiveView.{tsx,css}` | 已纳入 `RAIL_ONLY_MAIN_ROUTES`；统一独立 `/archive` 与设置 `/settings/archived-chats` 的双主题表结构与操作菜单 | 自验通过，**待用户验收**（[T2-main-views-pixel.md](T2-main-views-pixel.md)） |
| **17** | **M10** | **云环境创建 & 云草稿 (`Cloud Environments`)** | `/cloud-environments/new`, `/remote/:taskId` · `579232.c4a6f6f736.js` | `CloudEnvironmentsView.{tsx,css}`, `CloudDraftView.{tsx,css}`, `CloudNewChatView.tsx`, `CloudDraft*.tsx`, `CloudEnvironmentReply.tsx` | 已纳入 `RAIL_ONLY_MAIN_ROUTES`；清除全部未定义 `--bg-surface*`/`--text-muted` 与 Light 暗色块；无 Codex Cloud 资格时远端写操作原位置灰 | 自验通过，**待用户验收**（[T2-main-views-pixel.md](T2-main-views-pixel.md)） |
| **18** | **M11** | **个人资料主页 (`Profile`)** | `/profile`, `/u/:username`, `/w/:slug/:username` · `871445.64a9086df5.js` (`ProfilePage`) | `ProfileSettings.{tsx,css}`, `ProfileAvatar.tsx`, `ProfilePhotoCropModal.tsx`, `ProfileShareDialog.tsx`, `ProfileShowcaseEditor.tsx` | 已完成双主题与未登录写操作原位置灰收口 | 自验通过，**待用户验收**（[P03-profile.md](P03-profile.md)、[T3A-settings-core-pixel.md](T3A-settings-core-pixel.md)） |
| **19** | **M12** | **Explore 消费级入口 (`Finances` / `Maps` / `Shopping` / `Learning`)** | `/maps/:entityId?`, `/shopping`, `/classes/*` · `744480` / `791175.b84e8e6e54.js` | `NavigationRail.{tsx,css}`（CW-05 原槽位 `disabled`） | **严禁造假页面**：已在 Explore 弹层严格按官方顺序保留原槽位并诚实 `disabled` 置灰（不实现假页） | 自验通过，**待用户验收**（[T1-shell-workbench-pixel.md](T1-shell-workbench-pixel.md)、[T2-main-views-pixel.md](T2-main-views-pixel.md)） |

---

## 5. Tier 3 — 全部 Settings 分区逐一对照表（自验通过，待用户验收；严格按官方 `26.1120.6357.0` 侧栏顺序）

来源双重实证：静态 `async/468418.3491a7e111.js#eF`（分组与排序）+ `async/259101.a3c6bc9067.js`（可见性条件）+ `async/163341.a0e14d03d9.js`（组件 chunk 映射）+ `zh-CN.keys.*.codex-gzip` + 实机 `settings-worktrees-fullpage-dark` 侧栏 DOM。**Step 2 落地后，Settings 壳层（CW-07/CW-06）、`S01`–`S27`、新增 `GatewaysSettings`（`模型提供商`）与 `CloudPreferencesSettings` 均已完成双主题像素收口、去轮子、原位诚实置灰与原生 WebView2 自验（详见 [T3A-settings-core-pixel.md](T3A-settings-core-pixel.md) 与 [T3B-settings-coding-pixel.md](T3B-settings-coding-pixel.md)），现进入「待用户验收」。**

> **Settings 公共壳层（先于各分区锁定）**：`468418.3491a7e111.js` (`SettingsLayout`) + `259101.a3c6bc9067.js` + `SettingsView.{tsx,css}`。须同时核验：**① 独立全屏模式（`asideWidth=288`, `asideRight=340`, `h1=28px/500 @ y=74, x=441.5`, 1px 发丝线无旧灰卡片）** 与 **② 弹窗模式（`role="dialog"`, 圆角 16px, 右上 `×`）** 的一致决策。

### 5.1 核心 26 个桌面设置分区（按官方 `26.1120.6357.0` 精确顺序）

| 序 | 官方分组 (`zh-CN`) | 官方 Slug (`/settings/<slug>`) | 官方 `zh-CN` 侧栏名 | 官方组件 & Chunk Hash | 本项目当前组件 | 实机可见性 & 已知偏差 / 自造轮子 / 置灰要求 |
|---|---|---|---|---|---|---|
| **S01** | **个人资料** | `profile` | `个人资料` | `ProfileSettings` · `46798.1e9a3da8fd.js` | `ProfileSettings.{tsx,css}` | 实机可见；按 [P03-profile.md](P03-profile.md) 补齐未登录/远端写操作置灰，双主题像素复核 |
| **S02** | **账户** | `account` | `账户` | `ChatGptAccountSettings` · `856083.eaf316892c.js` | `AccountSettings.tsx` | 实机可见；登录态云端操作无账号时原位置灰；核对暗色分割线与按钮样式 |
| **S03** | **账户** | `parental-controls` | `家长控制` | `ParentalControlsSettings` · `990907.83e99e1e1f.js` | **当前缺失** | **实机可见（`26.1120` 个人账号可见）**；纯 ChatGPT 云端服务能力，若入栏则仅保留官方结构并置灰（或按门控隐藏，不自造假表单） |
| **S04** | **账户** | `usage` | `使用情况和计费` | `UsageSettingsPage` · `256522.7ccb9aec06.js` | `UsageSettings.{tsx,css}` | 实机可见；核对额度进度条、套餐卡与升级外链；无登录数据时按官方空/禁用态 |
| **S05** | **应用** | `general-settings` | `常规` | `GeneralSettings` · `25051.1c498ad26b.js` | `SettingsView.tsx`, `GeneralOpenPreferences.tsx`, `GeneralPreferenceSelect.{tsx,css}`, `SettingsGeneralRows.css` | **已自验（待用户验收）**：CW-06 已移除误挂 `<ExperimentalFeatures />`，对齐 6 组控件明暗像素 |
| **S06** | **应用** | `appearance` | `外观` | `AppearanceSettings` · `466880.0b0f88e6e1.js` | `AppearanceSettings.{tsx,css}`, `AppearanceModePreview.tsx` | **已自验（待用户验收）**：完成主题三卡片、预设选择器、代码主题与字体大小控件双主题像素收口 |
| **S07** | **应用** | `notifications` | `通知` | `NotificationsSettingsPage` · `484744.cbeecc3d07.js` | `NotificationSettings.{tsx,css}`, `AccountNotificationSettings.tsx` | **已自验（待用户验收）**：完成桌面通知 + 账户通知 1px 发丝线布局与试听按钮校准 |
| **S08** | **应用** | `voice` | `语音` | `VoiceSettings` · `506449.f811b08263.js` | `VoiceSettings.{tsx,css}` | **已自验（待用户验收）**：已拆除 `whisper-cli`/`OPENAI_API_KEY` 自造配置，无宿主能力项按官方槽位诚实置灰 |
| **S09** | **应用** | `agent` | `配置` | `ConfigurationPanel` · `181649.8480631449.js` | `AgentSettings.{tsx,css}`, `ExperimentalFeatures.tsx` | **已自验（待用户验收）**：已承接从 `常规` 迁回的平铺 `ExperimentalFeatures`，对齐双主题像素 |
| **S10** | **应用** | `personalization` | `个性化` | `ChatGptPersonalizationSettings` · `574313.6565c5c5ed.js` | `PersonalizationSettings.{tsx,css}`, `MemorySettings.{tsx,css}` | **已自验（待用户验收）**：对齐性格/指令/记忆子项，离线态云端记忆清除原位置灰 |
| **S11** | **应用** | `pets` | `迷你界面和智能伙伴` | `PetsSettingsRoute` · `766401.aa81b3a07b.js` | `PetsSettings.{tsx,css}` | **已自验（待用户验收）**：CW-07 已校准为「迷你界面和智能伙伴」并移除 4-button dock / 开发说明自造轮子 |
| **S12** | **应用** | `keyboard-shortcuts` | `键盘快捷键` | `KeyboardShortcutsSettings` · `928366.df3d16b6b2.js` | `KeyboardShortcutsSettings.{tsx,css}`, `KeyboardShortcutsDialog.{tsx,css}` | **已自验（待用户验收）**：对齐页头「全部重置」、分组快捷键表格与双主题样式 |
| **S13** | **数据与隐私** | `import` | `导入` | `ImportSettings` · `234284.8181e77932.js` | `ImportSettings.{tsx,css}` | **已自验（待用户验收）**：对齐外部工具导入与双主题单色按钮样式 |
| **S14** | **数据与隐私** | `data-controls` | `数据管理` | `ChatGptDataControlsSettings` · `673345.a326a9f02a.js` | 按门控隐藏 | 纯 ChatGPT 云端服务能力，按官方门控策略隐藏（不自造假导出） |
| **S15** | **数据与隐私** | `archived-chats` | `已归档的聊天` | `DataControlsSettings` · `147079.e543389c2b.js` | `ArchiveView.tsx`（`surface="settings"`） | **已自验（待用户验收）**：统一双主题表格与取消归档/删除操作 |
| **S16** | **数据与隐私** | `ads-controls` | `广告设置` | `AdsControlsSettings` · `114243.78de2aa206.js` | 按门控隐藏 | 纯服务端偏好，按账号门控隐藏 |
| **S17** | **数据与隐私** | `storage` | `设备存储` | `DeviceStorageSettings` · `463215.8e90816987.js` | `StorageSettings.{tsx,css}` | **已自验（待用户验收）**：按 `468418#Y6nA` 短路规则校准译名为「设备存储」（`此设备` + `管理工作树` / `已归档的聊天` / `清理旧聊天` 置灰槽位） |
| **S18** | **集成** | `plugins-settings` | `插件` | `PluginsSettings` · `623136.6836bc50cb.js` | `SkillsMcpView.tsx`（`manageOnly`）, `GenericPluginManagementPage.*`, `Plugin*` | **已自验（待用户验收）**：拆除顶栏多余 `权限` 按钮、补齐 `skills-settings` 重定向与双主题扁平列表 |
| **S19** | **集成** | `computer-use` | `电脑操控` | `ComputerUseSettings` · `721731.277e2d7b04.js` | `ControlCapabilitySettings.{tsx,css}` (`ComputerUseSettings`) | **已自验（待用户验收）**：拆除 Win32 HWND/UIA 调试轮子；保留真实白名单，音效/浏览器扩展/Office 加载项原位置灰 |
| **S20** | **集成** | `appshots` | `应用快照` | `AppshotsSettings` · `827401.b3d81abe95.js` | `ControlCapabilitySettings.tsx`, `AppshotsSettings.{tsx,css}` | **已自验（待用户验收）**：对齐 P04 3 控件与离线原位置灰 |
| **S21** | **集成** | `browser-use` | `浏览器` | `DesktopBrowserSettings` · `524289.b5757b9a44.js` | `ControlCapabilitySettings.{tsx,css}` (`BrowserUseSettings`) | **已自验（待用户验收）**：拆除 WebView2 开发说明轮子，按官方 5 大分区重绘并保留真实清除数据，未支持子项原位置灰 |
| **S22** | **编码** | `hooks-settings` | `钩子` | `HooksSettings` · `136096.945ae8d7dd.js` | `HooksSettings.{tsx,css}` | **已自验（待用户验收）**：CW-03 已拆除新建钩子并完成双主题像素收口 |
| **S23** | **编码** | `connections` | `连接` | `RemoteConnectionsSettings` · `178725.fe899b0403.js` | `RemoteConnectionsSettings.{tsx,css}`, `RemoteConnectionDialogs.tsx` | **已自验（待用户验收）**：CW-04 已移除说明横幅并保留 TPM 2.0 原位置灰 |
| **S24** | **编码** | `code-review` | `代码审查` | `CodeReviewAppSettings` · `71320.e95a7b1263.js` | `CodeReviewSettings.{tsx,css}`, `ReviewProviderSettings.tsx` | **已自验（待用户验收）**：完成代码审查设置与双主题收口，无远端账号项原位置灰 |
| **S25** | **编码** | `git-settings` | `Git` | `GitSettings` · `899348.cc0f5abcc1.js` | `GitSettings.{tsx,css}` | **已自验（待用户验收）**：完成分支前缀/force-with-lease/提交说明指令/PR 偏好双主题像素收口 |
| **S26** | **编码** | `local-environments` | `环境` | `LocalEnvironmentsSettings` · `687878.1ba8e6c982.js` | `LocalEnvironmentSettings.{tsx,css}` | **已自验（待用户验收）**：完成项目选择与 `.codex/environments/*.toml` 扁平双主题收口 |
| **S27** | **编码** | `worktrees` | `Worktrees` | `WorktreesSettingsPage` · `430642.989917c37f.js` | `WorktreeSettings.{tsx,css}`, `WorktreeInventory.tsx` | **已自验（待用户验收）**：CW-01 已拆除独立路由并完成全屏双主题微调 |

### 5.2 其余条件门控 / 云端 / 专有 Settings Slugs（来自 `468418#eF` 与 `259101`）

以下 slug 存在于官方 `26.1120.6357.0` 注册表中，按账号/平台/企业门控显隐——**原则：有真实对应项则像素复刻，纯专有/企业门控项按官方条件隐藏或原位置灰，绝不造假界面**：

| 官方分组 | 官方 Slug | 官方 `zh-CN` 名称 | 官方 Chunk Hash | 门控条件 / 本仓处置策略 |
|---|---|---|---|---|
| 账户 | `security` | `账户安全与登录` | `886000.9c821ad6ad.js` | `259101` 硬编码 `visible: false`（由外链 `安全设置` 承载） |
| 账户 | `trusted-contact` / `safety` / `time-management` | `受信任联系人` / `安全与健康` / `时间管理` | `983550.283f4b9aae.js`, `525342.cf067e058d.js`, `671133.94a229eefa.js` | 依赖 `parental-controls` 资格门控；保持门控隐藏 |
| 账户 | `billing` / `analytics` / `consumer-view` / `usage-code-review` | `账单` / `分析` / `消费者使用情况分析（内部）` / `代码审查分析` | `256522` 子路由 / 内部统计 | 企业工作区或员工内部门控；保持门控隐藏 |
| 应用 | `debug` | `调试` | `954476.593f80f0e9.js` | 仅非 `prod` 构建或 GPU tearing debug 开启时可见；保持隐藏 |
| 数据与隐私 | `agreements` | `协议` | `187392.c23088b361.js` | 账号资格门控；保持门控隐藏 |
| 团队 | `teams` | （无分组头） | `329299.daaacdd366.js` | 仅 ChatGPT Workspace 管理员可见；保持门控隐藏 |
| 集成 | `passwords` | `密码` | `452582.c67171fc5d.js` | 实机可见（浏览/填充密码库）；无本机安全密码库服务时按门控隐藏或置灰 |
| 集成 | `cloud-computer` | `云电脑` | `237549.756666d8ea.js` | 实机可见（ChatGPT Cloud Browser）；无 OpenAI 云电脑权限时按门控隐藏或置灰 |
| 集成 | `file-type-handlers` / `rosalind` / `chronicle` / `codex-micro` / `extension` | `查看器` / `GPT-Rosalind` / `电脑历史记录` / `Codex Micro` / `浏览器扩展程序` | `802665.55fe1c9cff.js`, `275204.f7ba1c70f9.js`, `842839.82fcd98f7b.js`, `975992.acd19e1c13.js`, `345855.9193c3ce17.js` | 平台/实验/sidecar 门控（`chronicle` 需专属 sidecar，`extension` 硬编码 `visible: false`）；保持门控隐藏 |
| 集成 | `mcp-settings` / `skills-settings` | `MCP 服务器` / `技能` | `213158.82bf454781.js`, `262777.12e5ef3dc9.js` | 当 `plugins-settings` 可见时隐藏侧栏项并重定向至 `/settings/plugins-settings?tab=mcps|skills`（已对齐） |
| 编码 | `gateways` | `模型提供商` | `433468.39c3decf12.js` | **已自验（待用户验收）**：新增独立 `GatewaysSettings.{tsx,css}`（位于 `钩子` 后，`OpenAI 内置提供商` + `添加`），无云端 CLI/探针项原位置灰 |
| 编码 | `cloud-settings` / `codex-cloud` / `cloud-environments` / `environments` | `云端偏好设置` / `Codex 云端` / `云环境` / `云端环境` | `666047.aff98a886f.js`, `984032.468e46293d.js`, `521872.2183c46a67.js`, `218032.15d10ddc9a.js` | **已自验（待用户验收）**：补齐 `CloudPreferencesSettings.{tsx,css}` 官方 `差异视图`/`分支格式` 与 Light 零暗块双主题，离线态原位置灰 |

---

## 6. `@verifier` 可复现一键双边对比方案（Official `26.1120` `zh-CN` vs 本项目 Tauri EXE）

本方案确保 `@verifier` 每次验收任何单元 `Pxx` 时，可在完全相同的 **`zh-CN` + Dark & Light + `1280×860`（宽窗）& `960×700`（窄窗）+ 1x DPI** 条件下，同时采集官方真值与我方原生 Tauri WebView2 EXE，并输出像素差异指标 + DOM/几何 delta + 并排/叠加/4x 放大差异图。

### 6.1 环境变量与只读前置检查

```powershell
# 确认官方离线仓库保持 100% 零改动（执行前后均须为空）
git -C D:\Repos\codex-app-offline status --short

# 确认本仓最新无脏构建或带 CDP 调试端口的隔离 Debug EXE 已编译
$env:TAURI_EXE = "C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe"
(Get-FileHash $env:TAURI_EXE -Algorithm SHA256).Hash
```

### 6.2 Step 1 — 启动官方 `26.1120.6357.0` 只读 `zh-CN` 网关并采图（Dark + Light × `1280×860` + `960×700`）

> **严禁修改 `D:\Repos\codex-app-offline` 或真实 `~/.codex`**：始终创建独立 `%TEMP%` 临时 `CODEX_HOME`，并在脚本 `finally` 中 `taskkill /T /F` 清理网关与浏览器进程树。

核心网关启动参数（只读缓存命中，零写入）：
```powershell
$env:HOST = "127.0.0.1"
$env:PORT = "13749"
$env:CODEX_HOME = "<temp-isolated-codex-home>"   # 内含 config.toml + .codex-global-state.json (localeOverride="zh-CN") + 只读拷贝的 auth.json（可选）
$env:CODEX_WEB_OFFICIAL_BUNDLE_DIR = "D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle"
$env:CODEX_DESKTOP_APP_PATH = "D:\Repos\codex-app-offline\build\work\stage\codex-offline-26.1120.6357.0\_internal\app"
$env:CODEX_APP_SERVER_CMD = '"D:\Repos\codex-app-offline\build\work\stage\codex-offline-26.1120.6357.0\_internal\app\resources\codex.exe" app-server --listen stdio://'
node D:\Repos\codex-app-offline\web-gateway\gateway\dist\server.js
```

Headless Chrome/Edge 采集要点（原生 Node v25 `WebSocket` 直连 CDP，零额外 npm 依赖）：
1. 启动 `chrome.exe`（或 `msedge.exe`）：`--headless=new --remote-debugging-port=9259 --user-data-dir=<temp> --window-size=1280,860 --force-device-scale-factor=1 --lang=zh-CN --accept-lang=zh-CN,zh "http://127.0.0.1:13749/?initialRoute=<encodeURIComponent(route)>"`。
2. 连上 CDP 后依次执行：
   - `Emulation.setDeviceMetricsOverride({ width, height, deviceScaleFactor: 1, mobile: false })`（分别跑 `1280×860` 与 `960×700`）
   - `Emulation.setLocaleOverride({ locale: "zh-CN" })`
   - `Network.setExtraHTTPHeaders({ headers: { "Accept-Language": "zh-CN,zh;q=0.9" } })`
   - `Emulation.setEmulatedMedia({ features: [{ name: "prefers-color-scheme", value: "dark" }] })` → 等待 800ms → `Page.captureScreenshot` + DOM/computed-style JSON；再切换 `"light"` 重复。
3. 路由切页规则：
   - **全屏设置 / 直达路由**：加载 `http://127.0.0.1:13749/?initialRoute=%2Fsettings%2F<slug>`（可直接在同会话 `Page.navigate` 切换不同 `initialRoute`）。
   - **应用内 SPA 跳转 / 设置弹窗态**：`window.dispatchEvent(new MessageEvent("message", { data: { type: "navigate-to-route", path: "/projects" }, origin: location.origin, source: window }))`。
4. 产物落盘：`.ref/parity/pixel-26.1120/reference/<page>-<theme>-<WxH>.{png,json}`。

### 6.3 Step 2 — 采集我方原生 Tauri EXE（同隔离环境、同视口、同双主题）

复用仓内既有原生 CDP 隔离运行模式（参考 `scripts/e2e/parity-P01.mjs` 与 `scripts/e2e/run-native-e2e.mjs`）：
1. 为目标单元创建/运行 `scripts/e2e/parity-Pxx.mjs`（构建时临时开启 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--remote-debugging-port=9243"`，隔离 `CODEX_HOME`、`WEBVIEW2_USER_DATA_FOLDER` 及 1-commit `iso-repo`）。
2. 通过 CDP `Emulation.setDeviceMetricsOverride` 锁定 `1280×860 @1x` 与 `960×700 @1x`，同步切 `dark` / `light` 主题（通过应用内主题设置或 `localStorage` + 重载验证持久化），对同一页面采集 `<page>-<theme>-<WxH>.{png,json}` 到 `.ref/parity/pixel-26.1120/actual/<Pxx>/`。
3. 采集结束后强制确认 `consoleErrors.length === 0`、`docOverflowX === false`、`STRAY_PROCS === 0`，并**还原无 CDP 调试端口的干净 Debug EXE**（记录最终 SHA-256）。

### 6.4 Step 3 — 一键像素 Diff + DOM 几何 Delta 计算（Python PIL，零额外依赖）

复用现有 `.ref/parity/web-ref-26.1120/diff_wave1.py`（已内置 Python `PIL 11.3.0`，支持 `--ref-dir` / `--act-dir` / `--diff-dir` / `--pages` / `--chrome-top-exclude`）或直接运行以下单命令对任意双边图片集生成并排图、4x 放大差异图、50% 叠图与像素/几何报告：

```powershell
python -c "
import json, sys
from pathlib import Path
from PIL import Image, ImageChops, ImageStat

ref_dir = Path(r'D:\Repos\codex-desktop-native\.ref\parity\pixel-26.1120\reference')
act_dir = Path(r'D:\Repos\codex-desktop-native\.ref\parity\pixel-26.1120\actual\P07')
out_dir = Path(r'D:\Repos\codex-desktop-native\.ref\parity\pixel-26.1120\diff\P07')
out_dir.mkdir(parents=True, exist_ok=True)
report = {}
for act_png in sorted(act_dir.glob('*.png')):
    name = act_png.stem
    ref_png = ref_dir / f'{name}.png'
    if not ref_png.exists(): continue
    ra, aa = Image.open(ref_png).convert('RGB'), Image.open(act_png).convert('RGB')
    w, h = min(ra.width, aa.width), min(ra.height, aa.height)
    ra_c, aa_c = ra.crop((0, 0, w, h)), aa.crop((0, 0, w, h))
    diff = ImageChops.difference(ra_c, aa_c)
    body_diff = ImageChops.difference(ra_c.crop((0, 40, w, h)), aa_c.crop((0, 40, w, h)))
    def stat(d):
        hist = d.convert('L').histogram(); tot = d.width * d.height
        return {'pctDiffGt8': round(sum(hist[9:]) / tot * 100, 3), 'meanAbsDiff': round(sum(ImageStat.Stat(d).mean) / 3, 3)}
    side = Image.new('RGB', (ra.width + aa.width + 8, max(ra.height, aa.height)), (128, 128, 128))
    side.paste(ra, (0, 0)); side.paste(aa, (ra.width + 8, 0)); side.save(out_dir / f'{name}-side-by-side.png')
    Image.eval(diff, lambda v: min(255, v * 4)).save(out_dir / f'{name}-diff4x.png')
    Image.blend(ra_c, aa_c, 0.5).save(out_dir / f'{name}-overlay.png')
    # DOM geometry delta (h1, controls, overflow)
    rj, aj = ref_dir / f'{name}.json', act_dir / f'{name}.json'
    dom_delta = {}
    if rj.exists() and aj.exists():
        rd, ad = json.loads(rj.read_text('utf-8')), json.loads(aj.read_text('utf-8'))
        rh1, ah1 = rd.get('h1') or {}, ad.get('h1') or {}
        if rh1.get('rect') and ah1.get('rect'):
            dom_delta['h1DeltaPx'] = {k: round(ah1['rect'][k] - rh1['rect'][k], 2) for k in ('x','y','w','h')}
        dom_delta['h1FontMatch'] = (rh1.get('style', {}).get('fontSize') == ah1.get('style', {}).get('fontSize') and str(rh1.get('style', {}).get('fontWeight')) == str(ah1.get('style', {}).get('fontWeight')))
        dom_delta['actOverflowX'] = ad.get('docOverflowX')
    report[name] = {'sameSize': ra.size == aa.size, 'full': stat(diff), 'bodyBelow40px': stat(body_diff), 'domDelta': dom_delta}
(out_dir / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(report, ensure_ascii=False, indent=2))
"
```

### 6.5 单页像素验收硬门槛（每页 `Pxx` 必须全部满足）

1. **视觉与几何**：`1280×860`（Dark + Light）与 `960×700`（Dark + Light）四组截图均经目视审查；`docOverflowX === false`；关键锚点（Rail 52px、Sidebar 288px、H1 坐标/字号/字重、输入框/按钮/开关高度与圆角、1px 分割线与背景色 `#181818`/`#ffffff`）偏差目标 **≤ 1 物理像素**（超出则逐项登记 `Pxx-GAP-yy`）。
2. **零自造轮子**：对照组中任何非官方页面/表单/菜单/说明卡已彻底移除；不可实现项严格保留在官方原控件槽位且呈清晰置灰 `disabled` 状态。
3. **功能与交互闭环**：符合 `INTERACTIVE-PARITY-STANDARD.md` `I1`–`I8`（静息/Hover/焦点无蓝框残留/弹层定位与 Escape 还焦/键盘与中文 IME/冷重启读回），`consoleErrors === 0`、`STRAY_PROCS === 0`。
4. **全量不变量**：`npx tsc --noEmit`、`npm run build`、`node scripts/verify-shortcuts.mjs`、`node scripts/verify-ui-parity-release.mjs`、相关 `cargo test --locked` 与 `git diff --check` 全退出 `0`；`git -C D:\Repos\codex-app-offline status` 保持为空。
