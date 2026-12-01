# 逐界面交互对齐分析与验收规则（Interactive Parity Standard）

> **适用范围**：`codex-desktop-native`（Codex Light）全部主界面、弹层、工作台抽屉与 26 个设置分区。
> **与现有文档的关系**：本规则是对 [AGENTS.md](../AGENTS.md) 与 [界面、动作与验收标准](antigravity/ACCEPTANCE-STANDARD.md) 在**“交互表现（Interactive Behavior）”**维度的细化与强制执行规程，专门用于消除“仅看己方代码审查”“静态截图通过即误判交互一致”“跨页批量大改漏细节”的问题。

---

## 1. 基准锁定与四条不可突破红线

- **唯一官方基准**：Windows 官方 Codex App **`26.1120.6357.0`**（package `26.1120.50957`，`codexBuildNumber 30866`）。
  - 静态取证来源：`D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\`（只读，严禁修改）。
  - 动态实机来源：通过 `D:\Repos\codex-app-offline\web-gateway\gateway\dist\server.js` 在本地只读环回端口启动官方网页版 + 冻结基线 `.ref/parity/web-ref-26.1120/`（只读，严禁修改 `D:\Repos\codex-app-offline` 或真实 `~/.codex`）。

### 四条硬性红线

1. **红线 1 — 严禁只读己方代码做审查**：任何界面单元都必须执行**官方实机交互采集 + 官方 JS/CSS 源码检索 + 本项目原生 Tauri WebView2 CDP 实机运行**的双边对照，禁止凭记忆或仅阅读己方 React/CSS 文件给出“交互正常”结论。
2. **红线 2 — 严禁跨页批量混改**：严格遵守 **单单元串行推进**。同一时间仅允许 **1 个界面单元（`Pxx`）** 进入差距分析、修改与复验；在当前单元完成双边实机交互复验并获得用户明确验收前，不得跳入下一单元开发（修改共享组件时必须回归受影响的已验收单元）。
3. **红线 3 — 严禁静息态冒充交互态**：每个可见控件都必须覆盖并留证**静息态（rest）+ 指针态（hover/active/tooltip）+ 焦点态（focus/Tab/focus-ring）+ 展开/弹层态（open/anchor/flip/outside-click/Escape/还焦）+ 异步/边界态（loading/empty/disabled/error/retry）**。
4. **红线 4 — 严禁自降门槛或隐瞒取舍**：任何因 Windows 原生窗控、安全策略（如沙箱提示）、账号权限门控或宿主限制而与官方表现不同的项，必须显式标记为 **`DECISION`（需用户拍板）** 或 **`BLOCKED`（外部阻塞）**，不得静默忽略或标为通过。

---

## 2. 交互表现 8 维逐项检查标准（`I1`–`I8`）

每个界面单元的每个核心区域与控件，必须按以下 8 个维度逐一核验，**任何一维不通过即登记为带唯一编号的差距项 `Pxx-GAP-yy`**：

| 维度 | 检查项 | 必查细节与典型反例 |
|---|---|---|
| **I1 入口与控件完整性** | 官方可见控件、Hover 显现动作、角标/未读蓝点、图钉固定、右键/更多菜单、零冗余 chrome | 不漏官方面板/切换器（如 `Codex ▾`、侧栏筛选/搜索、Explore 图钉）；不自造重复按钮、双顶栏、常驻抢镜警告条 |
| **I2 指针与微交互质感** | Hover 底色/文字/图标显现、Active 按压态、Cursor、Tooltip 延迟与内容、CSS transition 时长与缓动 | 鼠标点击按钮后**不得残留醒目蓝色焦点环**（区分 `:focus-visible` 与 `:focus`）；Hover 态 pill 圆角/背景透明度/文字对比度与官方 CSS token 对齐 |
| **I3 弹层 / 下拉 / 对话框 / 抽屉行为** | 触发器二次点击切换、精确锚点偏移与视口边缘自动翻转、z-index、进出场过渡、外部点击关闭、拖拽选区不误关、子菜单交互、Escape 逐层关闭与精准还焦 | 弹层不得溢出视口或遮挡触发器；点开 A 再点 B 应无缝切换；鼠标在输入框内拖选越界松手不误关弹窗；按 Escape 仅关闭最顶层并把焦点还回触发器 |
| **I4 键盘导航、快捷键与中文 IME** | Tab/Shift+Tab 闭环、`ArrowUp/Down/Left/Right/Home/End` 巡航、`Enter/Space` 激活、Composer Enter 偏好与 `Shift+Enter`、快捷键作用域、中文输入法保护 | 菜单打开后方向键可连续巡航并高亮；全局快捷键不抢占终端/编辑器/输入框；中文 IME 组合态（`isComposing` / `keyCode === 229`）回车只上屏不误发送 |
| **I5 状态形变与异步流转体验** | 主按钮状态形变（如 语音波形 ↔ 发送箭头 ↔ 停止）、加载骨架/Spinner、空态极简表达、禁用态对比度、连点幂等、快速切页防晚回串态、错误重试与草稿保留 | 空态不堆多余“暂无聊天”占位块；加载中不得误显示裂图/失败图标；按钮形变色彩与禁用态清晰（如官方空输入时实心黑语音圆钮，非灰白残缺圆钮） |
| **I6 滚动、拖拽调整与响应式断点** | `1280×860` 宽窗、`960×700` 窄窗、浅色/深色双主题、侧栏折叠/展开与宽度拖拽、粘性头部、滚动条表现与位置保持、零横向溢出、悬浮物零遮挡 | 窄窗不截断按钮/弹层；滚动区不触发整页横向滚动；悬浮宠物/提示条不遮挡输入框和主按钮 |
| **I7 真实数据闭环与冷重启一致性** | 所有状态变更（置顶、折叠、排序、筛选、模型/推理档、权限、设置项、草稿）走真实宿主 / `app-server` / 持久化存储并在冷重启后读回 | 禁止以 toast 出现或前端内存态变更代替真实持久化读回；禁止假定时器与模拟结果 |
| **I8 双边实机交互脚本与视觉证据** | 为每个单元沉淀专属可复跑原生 CDP 交互脚本 `scripts/e2e/parity-Pxx.mjs`，采集官方同态 vs 本项目修复前/修复后双态截图及 DOM/样式/焦点/状态 JSON | 每一张截图必须经目视核验；每次 CDP 验证结束后必须恢复无调试端口的干净 Debug EXE 并记录 SHA-256 |

---

## 3. 差距分级与放行门禁

| 分级 | 含义 | 放行规则 |
|---|---|---|
| **`S0`（阻断）** | 交互失效、焦点丢失/卡死、弹层无法关闭或错位不可点、错误数据写入/串态、假成功、崩溃/控制台报错 | **必须清零**，否则严禁交付 |
| **`S1`（核心交互显著差距）** | 缺失官方可见交互入口（如切换器/筛选/菜单/快捷动作）、冗余双顶栏/常驻横幅严重干扰、主按钮形变或视觉态明显背离、Hover/弹层/键盘导航体验与官方差距大 | **必须在当前单元内全部修复**（除非用户显式拍板降级） |
| **`S2`（细节微交互打磨）** | Hover 透明度/圆角/内边距、过渡时长、图标线宽、文案标点、动画细节与官方存在可观察偏差 | 严格 1:1 同样在当前单元修复；确有残余须逐项列明原因 |
| **`DECISION`（需用户拍板）** | 涉及产品策略或平台差异（如 Windows 标题栏是否保留“文件/编辑/视图/帮助”菜单条、沙箱未就绪横幅是否默认折叠为角标、中文文案措辞策略） | **明确列选项与利弊，交由用户确认后再改** |
| **`BLOCKED`（外部依赖阻塞）** | 依赖当前测试环境/账号无法触达的服务端分支、硬件设备或官方私有云能力 | 写明具体边界与解除条件，绝不标为通过 |

---

## 4. 全应用 12 个逐界面验收单元排期表

按用户日常高频路径由外到内串行推进，**严格一页过关再进下一页**：

| 单元 | 范围 | 对应官方核心基准与主要源码 | 当前状态 |
|---|---|---|---|
| **P01** | **公共外壳 + 首页 `01H`**（顶栏/窗控、NavRail + Explore 弹层/图钉、Profile 菜单、Sidebar `Codex ▾`/筛选/搜索/置顶/项目折叠/悬停动作、Hero、Composer 顶托盘/权限/模型+推理/附件/语音↔发送形变） | `01-home.png`, `33-view-explore.png`; `AppTitleBar.tsx`, `NavigationRail.tsx`, `CodexSidebar.tsx`, `ComposerBox.tsx`, `ModelSelector.tsx`, `App.tsx`, `styles.css` | **Step A 双边摸底中** |
| **P02** | **对话主视图**（会话顶栏与标题编辑、消息流与操作条、Markdown/代码/Diff 卡、工具/思考卡、审批/提问卡、侧边聊天、会话内查找、划词工具栏） | `App.tsx`, `UserMessageBubble.tsx`, `MarkdownView.tsx`, `CommandExecutionCard.tsx`, `FileChangeCard.tsx`, `McpCallCard.tsx`, `ApprovalCenter.tsx`, `SideChatPanel.tsx`, `ThreadFindBar.tsx`, `TextSelectionToolbar.tsx` | 待启动 |
| **P03** | **本地工作台抽屉**（DiffDrawer 标签/分栏、文件树/编辑器/冲突、Git 暂存/提交/分支/PR、TerminalDock PTY、内置浏览器工具栏与交互） | `DiffDrawer.tsx`, `TurnDiffPanel.tsx`, `FileExplorer.css`, `TerminalDock.tsx`, `BrowserToolbar.tsx`, `PlanPanel.tsx` | 待启动 |
| **P04** | **全局搜索 / 命令面板 & Composer `@`/`/` 补全 & Quick Chat / 独立宠物小窗** | `QuickSearchModal.tsx`, `ComposerAutocomplete.tsx`, `HotkeyWindow.tsx`, `MiniPetWidget.tsx` | 待启动 |
| **P05** | **插件目录 & 技能目录**（分类/搜索/详情/安装/权限/账号/设置联动） | `32-view-plugins.png`; `DurablePluginDirectoryPage.tsx`, `PluginDirectoryDetail.tsx`, `SkillsMcpView.tsx` | 待启动 |
| **P06** | **资料库（Space / Library）**（网格/列表切换、筛选/排序、面包屑、预览、清理） | `30-view-space.png`; `LibraryView.tsx`, `LibraryBrowseLayout.tsx`, `LibraryPreviewPane.tsx`, `LibraryCleanupView.tsx` | 待启动 |
| **P07** | **定时任务 & 代码审查 & 项目索引 / 收件箱 / 归档** | `31-view-scheduled.png`, `34-view-code-review.png`; `AutomationsView.tsx`, `CodeReviewView.tsx`, `RemoteReviewView.tsx`, `ProjectsIndexView.tsx`, `InboxView.tsx`, `ArchiveView.tsx` | 待启动 |
| **P08** | **探索子视图**（Images / GPTs / Sites / Cloud Environments） | `ImagesView.tsx`, `GptsView.tsx`, `SitesView.tsx`, `CloudEnvironmentsView.tsx`, `CloudDraftView.tsx` | 待启动 |
| **P09** | **设置中心 — 壳层与核心应用**（常规 / 外观 / 通知 / 语音 / 配置 / 个性化与记忆 / 虚拟宠物 / 键盘快捷键） | `02`–`06`, `09`–`10`, `16`–`17`; `SettingsView.tsx` 及对应设置组件 | 待启动 |
| **P10** | **设置中心 — 数据与隐私**（导入 / 已归档的聊天 / 存储空间） | `18`–`20`; `ImportSettings.tsx`, `ArchiveView.tsx`, `StorageSettings.tsx` | 待启动 |
| **P11** | **设置中心 — 集成与编码**（插件设置 / 电脑操控 / 应用快照 / 浏览器 / 钩子 / MCP 连接 / 代码审查 / Git / 本地环境 / Worktrees / 云端） | `07`–`08`, `11`–`13`, `21`–`24`; 对应设置组件 | 待启动 |
| **P12** | **设置中心 — 个人资料 / 账户 / 使用情况和计费 & 跨页全局回归收口** | `14`–`15`; `ProfileSettings.tsx`, `AccountSettings.tsx`, `UsageSettings.tsx` + 全量回归 | 待启动 |

---

## 5. 单单元 5 步执行闭环（`Step A`–`Step E`）

每个单元 `Pxx` 必须按顺序完成以下 5 步，并产出固定记录：
- 调研与差距验收报告：`docs/research/interactive-parity/Pxx-<slug>.md`
- 双边实机截图与测量数据：`.ref/parity/interactive/Pxx/{official,before,after}/`
- 可复跑原生 CDP 交互脚本：`scripts/e2e/parity-Pxx.mjs`

### Step A — 双边实机交互摸底（只读，不改业务代码）
1. 在同视口（`1280×860`）下采集**官方 `26.1120.6357.0` 实机**与**本项目当前构建**的静息态 + 全部核心交互态（hover、下拉、弹层、子菜单、键盘导航、输入形变、折叠/展开）截图与 DOM/computed-style/focus 数据。
2. 必要时检索官方 unpacked JS/CSS（`49792.*.js`、`4ff0598cbb79.css` 等）确认精确交互逻辑、动画参数、条件分支与 CSS token。
3. 生成按 `I1`–`I8` 归类、带唯一 ID（`Pxx-GAP-01`, `Pxx-GAP-02`...）与分级（`S0/S1/S2/DECISION/BLOCKED`）的《逐控件交互差距表》。

### Step B — 差距评审与取舍确认
- 凡涉及 `DECISION` 项（平台/产品取舍），先向用户清晰列明“官方现状 / 当前现状 / 推荐方案 / 备选方案”并取得确认；明确无歧义的 `S0/S1/S2` 差距可直接按官方对齐修复。

### Step C — 单元内最小精准修复
- 仅修改当前单元 `Pxx` 涉及的组件、样式与逻辑，不顺手修改无关页面。
- 严格保持 CI 硬不变量：
  - `npx tsc --noEmit` 退出 `0`
  - `npm run build` 退出 `0`
  - `node scripts/verify-ui-parity-release.mjs`（232/232 前端回放）全通过（若旧回放与已取证的 `26.1120.6357.0` 官方行为冲突，须先核证再同步更新并在提交信息中说明）
  - `cargo test --locked --manifest-path src-tauri/Cargo.toml` 全通过

### Step D — 双边实机交互复验与目视审图
1. 用最新源码构建原生 Debug EXE，运行单元专属交互脚本 `scripts/e2e/parity-Pxx.mjs`（以及适用的 `verify-e2e.ps1` / `verify-remote-e2e.ps1 -CopyUserAuth`），在隔离环境验证每一个 `Pxx-GAP-yy` 的修复效果（含宽/窄窗、浅/深主题、零控制台报错、零残留进程）。
2. **逐张打开并目视检查**修复前/修复后与官方同态截图，确认无遮挡、无错位、无蓝框残留、无视觉回退。
3. 恢复无调试端口的干净 Debug EXE 并记录其路径与 SHA-256。

### Step E — 交付汇报与用户验收门禁
- 向用户交付《`Pxx` 交互验收单》：逐条列明已修复差距 ID、官方 vs 修复后对比要点、自动化验证结果、剩余未验边界（如物理中文 IME 手测）与可运行原生测试路径。
- 本单元先标记为 **“待用户验收”**；仅在用户明确回复确认通过后升级为 **“已验收”**，并按 Lore Commit Protocol 提交阶段版本后进入 `P(xx+1)`。
