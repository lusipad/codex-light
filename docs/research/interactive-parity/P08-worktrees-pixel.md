# P08 Worktrees (`工作树` / `设置 → 编码 → Worktrees`) — 官方 `26.1120.6357.0` 像素、功能与交互全量取证及实施规格

> **基准版本（只读，零修改）**：
> - 本地只读对照包：`D:\Repos\codex-desktop-native\.ref\reference-desktop-26.1120\app\resources\app.asar`（`416,122,440 B`，Windows 官方 MSIX `OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0` / `package.json` `26.1120.50957`）
> - 离线解包 webview 目录：`D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\assets\`
> - 官方 `zh-CN` 语言包：`webview/assets/locales/zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`（配对 `keys.4f006d52a0676d42.json.codex-gzip`，共 42,876 词条；完整提取全部 `settings.worktrees.*` 46 条、`worktreePreference.*` 14 条、`settings.git.worktreeRoot.*` 4 条、`settings.storage.*worktree*` 4 条及导航词条）
> - 用户实机反馈截图：`C:/Users/lus/.gemini/antigravity/brain/63cf1848-5b14-470e-9515-9cb20acdc8c6/.user_uploaded/media_1796054601154_f79dd9d5.png`
> **审计日期**：2026-12-01
> **单元状态**：**调研完成（官方基线、路由归属、逐控件 UI/弹窗/CSS/IPC/持久化合同、本仓根因与非重叠并行实施轨道 100% 实证锁定）**

---

## 1. 用户反馈、截图诊断与核心架构结论

用户上传了本仓库独立 `工作树`（`/worktrees`）页面实机截图，给出两条明确指令：
1. **「这个UI完全不行」**
2. **「逐个页面对照，像素级复刻，包括功能、交互；做不到的可以置灰，不要自己造新轮子」**

经逐字节核验官方 `26.1120.6357.0` 全量 10,211 个 webview 资产、`app.asar` 主进程源码、`zh-CN` 官方语言包及本仓库全套前后端代码，结论 100% 明确：

### 1.1 P0 核心结论：官方 `26.1120.6357.0` **根本没有**独立 `/worktrees` 全页，也没有「探索 → Worktrees」入口！

经全量扫描官方 `26.1120.6357.0` Webview 路由表与侧栏导航注册表：
1. **官方顶层路由表（`async/886197.c743fd93b0.js`）中不存在 `/worktrees` 路由**（全量 10,211 个文件中 `"/worktrees"` / `'/worktrees'` 命中数为 **0**）。
2. **官方侧栏导航轨与「探索（`...`）」菜单（`async/163341.a0e14d03d9.js`）全部 21 个 `eq.Z0.*` 目标中不存在 `worktrees`**：
   - 官方全部 21 个导航目标枚举：`activity`、`agents`、`automations`、`business`、`classroom`、`cme`、`codex`、`debug`、`finance`、`gpts`、`health`、`images`、`learning`、`library`、`maps`、`projects`、`pullRequests`、`security`、`shopping`、`sites`、`skills`。
   - **完全没有 `worktrees`！**
3. **官方 `26.1120.6357.0` 中 Worktrees 仅存在于 4 处标准入口**：
   1. **`设置 → 编码 → Worktrees`（`/settings/worktrees`）** — `WorktreesSettingsPage`（`async/430642.989917c37f.js#YQVA`）：唯一的 Worktrees 管理与偏好页面，极简扁平 1px 分隔线布局，仅包含两大区块：**`创建与清理`** + **`托管的工作树`**（不含任何「手动新建工作树大表单」或「修复工作树」按钮）。
   2. **`设置 → 数据与隐私 → 存储空间`（`/settings/storage`）** — `async/463215.8e90816987.js@759-762`：`管理工作树` 行（副标题「查看工作副本，并选择要保留的旧工作树数量」），右侧按钮直达 `/settings/worktrees?hostId=...`。
   3. **Composer 内联运行位置与斜杠命令**：新建/分叉聊天时在 Composer 底部切换「本地 / 新建本地工作树 / 现有工作树」，或使用 `/worktree`、`/fork`（「在同一工作树中创建聊天分支」/「在新工作树中创建聊天分支」）。官方绝不提供独立的「手动创建隔离 Worktree 表单页」。
   4. **侧栏项目工作树分组提示（`sidebarElectron.worktreeGroupTooltip`）与被自动清理工作树的恢复横幅（`worktreeRestoreBanner.*`）**。

### 1.2 用户实机截图（`media_1796054601154_f79dd9d5.png`）逐项病灶拆解

用户点击的是本仓在 `src/components/NavigationRail.tsx:474-481` 中**自造的**「探索 → Worktrees」入口，跳进了自造的独立全页 `src/components/WorktreesView.tsx`：

| 截图区域 | 实机缺陷现象 | 源码根因 | 官方 `26.1120.6357.0` 正确行为 |
|---|---|---|---|
| 页面入口与路由 | 探索菜单存在 `Worktrees` 项，跳转独立全页 `/worktrees`，左上角带 `← 返回聊天` 胶囊 | `NavigationRail.tsx:474-481`、`App.tsx:8989-9023` 自造路由与独立页 | **无独立 `/worktrees` 页、无探索菜单项**；仅在 `设置 → 编码 → Worktrees` 与 `设置 → 存储空间 → 管理工作树` 进入 |
| 页头操作栏 | 右上角两个厚重圆角灰按钮：`🔧 修复工作树` + `↻ 刷新列表` | `WorktreesView.tsx:211-240` 自造工具栏 | 页头无操作按钮；仅在「托管的工作树」分区标题右侧有 **1 个 `28×28` 极简纯图标刷新按钮**（`color="ghost"` `uniform`） |
| 卡片 1（创建表单） | 巨大深灰圆角卡片「从当前项目创建新 Codex Worktree」，内含 `源项目路径` 显示 `C:\Users\lus\.cargo-target\codex-desktop-nati\` + `初始状态来源` 下拉 + **刺眼高亮蓝大按钮 `+ 创建隔离 Worktree`** | 1) 自造表单轮子；2) 旧构建未合入 `P01-FB-01` 时 `activeWorkspaceRoot` 泄漏 `debug` 目录；3) 全局 `.primary-btn`（`styles.css:5043`）硬编码亮蓝 `#3a83f7` | **官方页面完全没有创建表单**；工作树随 Composer 聊天创建；设置页内主按钮为高对比黑白单色（`bg-primary-solid`），零亮蓝按钮 |
| 卡片 2（工作树列表） | 深灰大卡片套深灰内卡片「已存在的 Worktrees (1)」+ 蓝底 `Codex 托管` 徽章 + **`主仓库: C:\Users\lus\.codex\worktrees\chat-fixes-release\rocketchatx` 指向自身** + `绑定会话: 01a1f454-7... ↗` | 1) `git.rs:1508-1511` 扫描托管目录时把 `git_dir` 硬赋为 `norm_dir` 自身；2) 自造卡片视觉；3) 把原始 UUID 截断暴露给用户而非展示会话标题 | 官方为**透明底扁平 1px 分隔线分组列表**（按主仓库折叠分组），每行主文案直接是可点击的**聊天标题**（或紧凑工作树名）+ `另有 N 个聊天 ▾` + 单行等宽路径（+ 置顶图钉图标） |
| 卡片 2 行操作按钮 | 4 个杂乱大按钮：`📁 目录`、`🖥 终端`、`💬 在此启动会话`，以及最右侧红色 **`移\n除` 竖排折行压住垃圾桶图标** | 自造 4 按钮行 + 窄按钮文字未禁换行导致中文双字竖叠；且使用原生浏览器 `window.confirm()` | 官方每行右侧**仅有 2 个 `28×28` 极简图标按钮**：① `在此工作树中新建聊天`（`ghost`）；② `删除`（`ghostDanger`，点击弹出官方紧凑确认弹窗并实时检查未提交变更 + `不再询问` 复选框） |
| 工作树未提交临时改版 | 当前工作区未提交的 `WorktreesView.tsx` 405 行改动虽然换了暗色样式，但**仍然保留了整套自造的独立页、`新建工作树` 表单、`修复工作树`、`目录/终端/带回主工作区`、`window.confirm()`** | 未核对官方 `26.1120` 路由与 `430642` chunk 即动手改样式 | 必须按用户要求**彻底停止造新轮子**，严格收敛至官方 `26.1120.6357.0` 的 `设置 → 编码 → Worktrees` |

### 1.3 架构取舍建议（强推荐 **方案 A**）

- **方案 A（严格 1:1 官方 — 强推荐）**：
  1. **从 `NavigationRail.tsx` 探索菜单（`exploreItems` / `DEFAULT_PINNED_EXPLORE_IDS`）移除 `worktrees`**，与官方 `async/163341`（21 个目标零 `worktrees`）100% 一致。
  2. **收敛独立路由 `/worktrees`**：`App.tsx` 中所有指向 `"worktrees"` 的入口（历史持久化状态、快捷命令、外部跳转、存储空间按钮）**统一打开 `设置 → 编码 → Worktrees`**（`activeRoute = "settings"` + `initialSection = "worktrees"`），不再渲染自造的 `WorktreesView` 表单大页；清理 `styles.css:7720-8293` 无用自造样式。
  3. **保留全部真实 Rust Worktree 后端命令**（`git_worktree_create`、`git_worktree_bring_changes_back`、`git_worktree_repair` 等仍供 Composer 隔离工作树模式与会话 DiffDrawer/后端回归使用），并修复 `src-tauri/src/git.rs:1508-1511` `git_dir` 指向自身的真实 bug。
  4. **将 `设置 → 编码 → Worktrees`（`WorktreeSettings.tsx` + `WorktreeInventory.tsx` + `WorktreeSettings.css`）及 `设置 → 存储空间 → 管理工作树` 链接打磨到官方 `26.1120.6357.0` 逐像素、逐交互 1:1**（补齐缺失的 `代码仓库规则` 折叠嵌套区、默认根目录 placeholder + 保存即时刷新清单、官方 `Sm6l` 按钮/弹窗色阶、`aria-disabled` 悬停可见置顶提示、`onNewChatInWorktree` 强制 `setUseWorktree(false)`、实时 `worktrees-reload-requested` 监听等）。
- **备选方案 B（仅当用户明确要求保留独立顶栏入口时）**：仍移除探索菜单项或将其直指设置页；若必须保留 `/worktrees` 路由，则直接复用与 `设置 → 编码 → Worktrees` 完全相同的官方两段式扁平组件（零自造创建表单、零修复按钮、零卡片套卡片）。**默认按方案 A 执行**，因为用户明确要求「逐个页面对照，像素级复刻，包括功能、交互；做不到的可以置灰，不要自己造新轮子」。

---

## 2. 官方 `26.1120.6357.0` 全量取证地图

### 2.1 Webview Chunk 与 `app.asar` 主进程模块清单

| 来源路径 | SHA-256（大小） | 模块 / 符号锚点 | 职责与核心行为 |
|---|---|---|---|
| `webview/assets/async/430642.989917c37f.js` | `c9442167ae3453c2...2980eb` (64,440 B) | `YQVA` (`eG` `WorktreesSettingsPage`, `eC` 创建与清理, `H` 默认创建策略, `O` 代码仓库规则, `I` 策略下拉, `q` 工作树根目录, `ee` 远程更新/自动删除/保留数, `et` 关闭自动删除确认弹窗, `ev` 删除前询问, `eq` 托管的工作树, `eU` 仓库分组排序, `e$` 仓库折叠组, `eK` 工作树行, `eH` 关联聊天与更多菜单, `eF` 删除按钮与确认弹窗, `ez` 实时脏状态检查)、`KLK7` 搜索锚点、`Ev8y` 仓库规则派生、`JRQt` 选项枚举、`pAJp` 常规/环境标签栏、`nPtV` `codex-worktrees` 查询、`BSnr` `SettingsSection`、`odCE` 加载态 | **设置 → 编码 → Worktrees 完整页面**（两段式扁平布局 + 全部弹窗、状态机、焦点管理与查询） |
| `webview/assets/async/687878.1ba8e6c982.js` | `d7673c8322e1dbfa...b868c4a` (21,982 B) | `ZU8Z` (`LocalEnvironmentsSettings`)、`pAJp` | 门控 `375130565` 下本地环境与 Worktrees 的路由协同 |
| `webview/assets/async/754281.947020e8a0.js` | `0ff3f59ae123...` (73,539 B) | `V39R` (`LocalEnvironmentsSettingsContent`) | 门控 `375130565` 开启时 `/settings/worktrees?tab=environments` 挂载的「环境」标签页内容 |
| `webview/assets/async/463215.8e90816987.js` | `bd2464027149ea57...ea325e` (37,121 B) | offset `@759-762` | `设置 → 存储空间` 中的 **`管理工作树`** 入口行，点击跳转 `/settings/worktrees?hostId=...` |
| `webview/assets/async/468418.3491a7e111.js` | `20cef005135d8821...5d9c0` (117,503 B) | `eF` 分组表（`编码` 组含 `worktrees`）、`settings.nav.worktrees.v2`、`settings.section.worktrees.v2` | 设置侧栏 6 分组定义与路由映射 |
| `webview/assets/async/259101.a3c6bc9067.js` | `f4504d1946e4...214341` (142,158 B) | `worktrees` 导航图标注册（`16px`/`20px`）、`eB` 过滤（`!t$ \|\| slug !== "local-environments"`） | `worktrees` 导航可见性（`managedWorktrees != null`）与 `375130565` 隐藏独立 `local-environments` 规则 |
| `webview/assets/async/117056.68b05a942b.js` | `7c35fd6d52af...` (327,661 B) | `ZEx5` (`SettingsGroup`)、`AWNZ` (`ic` `SettingsRow`, `kG` `SettingsDisclosureRow`, `jj` `SettingsRowValue`)、`bZug` (`r` 1px 分隔线) | `[data-settings-panel]` 内**强制透明背景、零圆角、零边框、`padding-inline: 0px`、全宽 1px 底部分隔线** |
| `webview/assets/async/114243.78de2aa206.js` | — (68,711 B) | `jxU8#P` (`SettingsPage`) | 右侧内容列宽（`max-w-3xl` / `728px` 居中）、`heading-xl` 标题 + `overview` 副标题、`--settings-section-gap: 40px`、搜索高亮定位 |
| `webview/assets/async/979387.c58778aac3.js` | — (53,019 B) | `Sm6l#$` (`Button`)、`bVeK`（图标集合） | 官方按钮颜色族：`primary`（单色实心）、`secondary`、`danger`（**浅红半透明底 + 红字**）、`ghost`、`ghostDanger`（**灰悬停底 + 悬停红图标**）、`ghostActive`、`ghostMuted`、`ghostTertiary` |
| `webview/assets/async/238473.7adc8c1ddd.js` | — | `qTvt` (`chevron-down-md-light-16`)、`gT86` (`chevron-right-md-light-16`)、`vjxO` (`trash-light-16`)、`Ojs0` (`pin-light-16`) | 逐字节核验的 16×16 矢量图标路径（本仓 `WorktreeInventory.tsx` 与 `SettingsNavIcon.tsx#glyph24` 已逐字对齐） |
| `webview/assets/async/209295.0d5d4181ef.js` | — (98,211 B) | `ihT1#t` | 「在此工作树中新建聊天」动作：清草稿 → `startNewConversation({ activeProject, existingWorkspace: { projectId, sourceConversationTitle, workspaceRoot }, prefillComposerMode: "local" })` |
| `webview/assets/async/72421.8bed3d7256.js` | `b530c0c71fc9...` (19,429 B) | `ZYQR` (`LB`, `Oi`, `Qh`) | 本地读写 atom 状态、远程读写 `config/batchWrite`（`desktop.*`）；写入 `git-worktree-root` 时**立即失效并刷新 `codex-worktrees` 清单缓存** |
| `webview/assets/async/976185.d6427dfaa7.js` | `49fdf37e3a48...` (206,980 B) | `dyp8`（Worktree 偏好 Schema）、`iQlZ`（`git-worktree-root`）、`yJ6f#YH`（默认工作树根目录 `<codexHome>/worktrees`）、`ZIaK`（跨平台绝对路径归一化）、`than`（`ou: "1560085069"`） | 全部配置 Schema、默认值、绝对路径校验与默认占位符计算 |
| `webview/assets/348410.f0081c7d18.js` | `1d4d77d53cb4...` (283,528 B) | `HI9o`（`Q2` 持久化键名枚举） | 确认全部 6 个 `worktree-*` 持久化键精确字符串 |
| `webview/assets/async/163341.a0e14d03d9.js` | `27e9ccae3768...` (1,203,154 B) | `eq.Z0.*`（全部 21 个侧栏/探索项） | 证明官方侧栏与探索菜单中**无 `Worktrees`** |
| `webview/assets/async/886197.c743fd93b0.js` | `cc315cf92584...` (683,621 B) | 应用顶层 Router | 证明官方路由表中**无 `/worktrees`** |
| `app.asar:.vite/build/early-bootstrap-916-47f4a741fd176386.js` | `app.asar` (4,656,889 B) | `eSH`（`@2886697`，仓库工作树偏好服务）、`codex-worktrees` / `delete-worktree` 调度 | 持久化 `worktree-repository-preferences`（`[{ hostId, commonDir, root, preference }]`）与按 `commonDir` 匹配生效规则 |
| `app.asar:.vite/build/worker.js` | `app.asar` (1,387,989 B) | `codex-worktrees` (`@320889`)、`delete-worktree` (`@267672`) | 扫描托管工作树目录（默认与自定义根）、保护主仓库、保存恢复快照并执行 Git worktree 删除 |

### 2.2 官方持久化键与 Schema 合同（100% 实证）

| 配置项 | 官方键名 | 存储容器（本地主机） | 类型 / 枚举 | 默认值 | 本仓现状 |
|---|---|---|---|---|---|
| 工作树根目录 | `git-worktree-root` | `.codex-global-state.json`（本地读写；远端写入 `config.toml` `desktop.git-worktree-root`） | `string`（空串或合法绝对路径） | `""`（占位符 `<codexHome>/worktrees`） | 后端已支持校验；前端**缺 placeholder**、**缺保存后刷新清单** |
| 创建工作树以进行编辑 | `worktree-creation-preference` | `electron-persisted-atom-state` | `"ask" \| "always" \| "dirty" \| "never"` | `"ask"` | 已对齐 |
| **代码仓库规则** | **`worktree-repository-preferences`** | `electron-persisted-atom-state` | `Array<{ hostId: string, commonDir: string, root: string, preference: "ask" \| "always" \| "dirty" \| "never" }>` | `[]` | **完全缺失（前后端均未实现）** |
| 创建工作树前获取远程更新 | `worktree-upstream-refresh-mode` | `electron-persisted-atom-state` | `"never" \| "best-effort"` | `"never"` | 已对齐 |
| 自动删除旧工作树 | `worktree-auto-cleanup-enabled` | `electron-persisted-atom-state` | `boolean` | `true` | 已对齐 |
| 保留的工作树数量 | `worktree-keep-count` | `electron-persisted-atom-state` | `int >= 1` | `15` | 已对齐 |
| 删除工作树前询问 | `worktree-confirm-before-delete` | `electron-persisted-atom-state` | `boolean` | `true` | 已对齐 |

### 2.3 官方 Feature Gates 与平台分支说明

| Gate ID / 名称 | 作用 | 本仓对齐策略 |
|---|---|---|
| `375130565` | 开启时：在设置侧栏隐藏独立 `环境`（`local-environments`），并在 `/settings/worktrees` 顶部展示 `常规` / `环境` 两段工具栏标签（`?tab=environments`）。关闭时：`环境` 与 `Worktrees` 作为 `编码` 组并列两项，`/settings/worktrees` 无顶部标签。 | 本仓当前 `SettingsView.tsx:147-148` 与 `verify-settings-ui-correction.mjs:15` 均维持 `环境` + `Worktrees` 并列两项（即官方 `375130565 = false` 标准分支），**保持不合并**，避免破坏既有「环境」独立验收单元与侧栏回归测试。 |
| `1560085069`（`codex-worktree-creation-preference`） | 控制「创建工作树以进行编辑」及完整仓库规则编辑器的显隐（关闭时仅当已保存仓库规则非空才展示只读重置列表）。 | 本仓已稳定开放「创建工作树以进行编辑」，**同步开放其正下方的 `代码仓库规则` 折叠嵌套区**（与官方开启态完全一致）。 |
| `4059753351` | 控制 `工作树根目录` 输入框 placeholder 基准路径是 `workspacesRoot` 还是 `codexHome`（最终均拼接 `/worktrees`）。 | 本仓实际默认工作树目录为 `codex_home_dir().join("worktrees")`（`git.rs:1384`），placeholder 诚实展示真实 `<codexHome>/worktrees`（Windows 原生路径或统一斜杠）。 |
| 远程主机（`selectedHostId !== "local"`） | 远程 SSH/WSL 主机读写远端 `config/batchWrite`，隐藏「在此工作树中新建聊天」。 | 本仓 `worktree_preferences.rs:79` 当前仅支持本地主机；若处于非本地主机作用域，**诚实置灰控件并提示「仅支持本地主机工作树管理」**，绝不伪造远端写入成功。 |

---

## 3. 官方 `zh-CN` 完整文案字典（逐字核验，禁止意译）

所有文案均直接提取自 `zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`：

### 3.1 导航、页头与存储空间入口
| Key | 官方 `zh-CN` 精确文案 |
|---|---|
| `settings.nav.worktrees.v2` | `Worktrees` |
| `settings.section.worktrees.v2` | `Worktrees` |
| `settings.overview.worktrees` | `管理项目的独立工作副本` |
| `settings.worktrees.tabs` | `工作树设置` |
| `settings.worktrees.general` | `常规` |
| `settings.worktrees.environments` | `环境` |
| `settings.storage.category.worktrees` | `工作树` |
| `settings.storage.worktreeManagement` | `管理工作树` |
| `settings.storage.worktreeDescription` | `查看工作副本，并选择要保留的旧工作树数量` |
| `settings.storage.deviceManagementDescription` | `管理存储在此电脑上的聊天和工作树` |

### 3.2 分区一：`创建与清理`
| Key | 官方 `zh-CN` 精确文案 |
|---|---|
| `settings.worktrees.preferences.title` | `创建与清理` |
| `worktreePreference.creationLabel` | `创建工作树以进行编辑` |
| `worktreePreference.creationDefaultHelp` | `Codex 可根据需要创建工作树，将修改与你的修改分开。` |
| `worktreePreference.inherit` | `使用默认设置` |
| `worktreePreference.ask` | `需要时询问` |
| `worktreePreference.always` | `始终允许` |
| `worktreePreference.dirty` | `检出目录存在未提交的更改或未跟踪文件时允许` |
| `worktreePreference.never` | `从不创建` |
| `worktreePreference.repositoryRules` | `代码仓库规则` |
| `worktreePreference.repositoryRulesWithSavedCount` | `代码仓库规则 · 已保存 {count} 条` |
| `worktreePreference.resetRepository` | `重置` |
| `worktreePreference.resetRepositoryLabel` | `将 {repository} 重置为默认设置` |
| `worktreePreference.saveError` | `无法保存工作树偏好设置` |
| `worktreePreference.repositoryError` | `无法加载或保存此代码仓库的工作树偏好设置` |
| `settings.git.worktreeRoot.label` | `工作树根目录` |
| `settings.git.worktreeRoot.defaultLocationHint` | `留空以使用默认位置` |
| `settings.git.worktreeRoot.save.success` | `已保存工作树根目录` |
| `settings.git.worktreeRoot.save.error` | `未成功保存工作树根目录` |
| `settings.worktrees.upstreamRefresh.label` | `创建工作树前获取远程更新` |
| `settings.worktrees.fetch.help` | `创建工作树前，检查远程仓库是否有更新的提交` |
| `settings.worktrees.upstreamRefresh.save.enabled` | `上游刷新已启用` |
| `settings.worktrees.upstreamRefresh.save.disabled` | `上游刷新已禁用` |
| `settings.worktrees.upstreamRefresh.save.error` | `保存上游刷新设置失败` |
| `settings.worktrees.autoCleanup.label` | `自动删除旧工作树` |
| `settings.worktrees.autoCleanup.snapshot` | `先保存一份恢复快照` |
| `settings.worktrees.autoCleanup.snapshotInfoLabel` | `关于恢复快照` |
| `settings.worktrees.autoCleanup.snapshotDetails` | `将本地提交和当前文件更改（包括未被 Git 忽略的未跟踪文件）保存到原始代码仓库中，以便恢复工作树` |
| `settings.worktrees.autoCleanup.save.enabled` | `自动删除功能已启用` |
| `settings.worktrees.autoCleanup.save.disabled` | `自动删除功能已禁用` |
| `settings.worktrees.autoCleanup.save.error` | `无法保存自动删除设置` |
| `settings.worktrees.autoCleanup.confirm.title` | `关闭工作树自动删除功能？` |
| `settings.worktrees.autoCleanup.confirm.body` | `旧工作树会一直保留在磁盘上，直至你将其删除` |
| `settings.worktrees.autoCleanup.confirm.cancel` | `取消` |
| `settings.worktrees.autoCleanup.confirm.confirm` | `关闭` |
| `settings.worktrees.keepCount.retainLabel` | `保留的工作树数量` |
| `settings.worktrees.keepCount.autoCleanupHint` | `较旧的工作树会自动删除。已置顶或进行中的聊天所用的工作树会保留。` |
| `settings.worktrees.keepCount.save.success` | `已保存自动删除限制` |
| `settings.worktrees.keepCount.save.error` | `无法保存自动删除限制` |
| `settings.worktrees.delete.askBeforeDeleting` | `删除工作树前询问` |
| `settings.worktrees.delete.askBeforeDeleting.help` | `适用于你手动删除的工作树` |
| `settings.worktrees.delete.preferenceError` | `未能保存工作树删除偏好设置` |

### 3.3 分区二：`托管的工作树` 与删除确认弹窗
| Key | 官方 `zh-CN` 精确文案 |
|---|---|
| `settings.worktrees.inventory.title` | `托管的工作树` |
| `settings.worktrees.refresh` | `刷新` |
| `settings.worktrees.loading.body` | `正在获取工作树详细信息…` |
| `settings.worktrees.error.title` | `无法加载工作树` |
| `settings.worktrees.empty.title` | `尚无工作树` |
| `settings.worktrees.repository.unknown` | `未知代码仓库` |
| `settings.worktrees.repository.count` | `{count} 个工作树` |
| `settings.worktrees.conversation.untitled` | `无标题对话` |
| `settings.worktrees.conversation.pinned` | `已置顶` |
| `settings.worktrees.row.openChat` | `打开聊天` |
| `settings.worktrees.row.moreChats` | `另有 {count} 个聊天`（窄容器 `@xs` 以下折叠为 `+{count}`） |
| `settings.worktrees.row.linkedChats` | `{count} 个关联聊天`（窄容器 `@xs` 以下折叠为 `{count}`） |
| `settings.worktrees.row.newChat` | `在此工作树中新建聊天` |
| `settings.worktrees.row.delete` | `删除` |
| `settings.worktrees.row.deleteLoadingChats` | `正在等待关联的聊天加载完成` |
| `settings.worktrees.row.pinned` | `关联的聊天已置顶，因此无法删除此工作树。` |
| `settings.worktrees.delete.confirmTitle` | `要删除此工作树吗？` |
| `settings.worktrees.delete.confirmBody` | `此操作将删除工作树中的文件，并归档以该工作树为工作空间的聊天。未提交的更改可能会丢失。` |
| `settings.worktrees.delete.confirmWithChanges` | `此工作树中有尚未提交的更改，删除后可能会丢失。删除工作树会移除其中的文件，并归档以其作为工作空间的聊天。` |
| `settings.worktrees.delete.dontAskAgain` | `不再询问` |
| `settings.worktrees.delete.cancel` | `取消` |
| `settings.worktrees.delete.confirmAction` | `删除工作树` |
| `settings.worktrees.delete.pinned` | `请先取消置顶此工作树中的聊天，再删除工作树` |
| `settings.worktrees.delete.error` | `无法删除工作树` |

---

## 4. 官方 `WorktreesSettingsPage` 逐像素布局、CSS Token 与交互规格

### 4.1 整体视觉骨架（`SettingsPage` `jxU8` + `SettingsSection` `BSnr` + `SettingsGroup` `ZEx5` + `SettingsRow` `AWNZ`）

```text
[SettingsRightContent]  padding: 38px 20px 48px, canvas: #212121 (dark) / #ffffff (light)
 └─ [SettingsColumn]    max-width: 728px, margin-inline: auto
     ├─ [PageHeader]    margin-bottom: 32px (pb-8), border-bottom: 0
     │   ├─ h1          "Worktrees" (28px / 33.6px, weight 500, --settings-text-primary)
     │   └─ p.overview  "管理项目的独立工作副本" (14px / 24px, weight 430, margin-top: 4px, --settings-subtitle-color)
     │
     ├─ [Section 1: 创建与清理] (gap between sections: 40px / --settings-section-gap)
     │   ├─ Header      h2 "创建与清理" (16px/14px medium, min-height 40-46px, pb 6px, border-bottom: 1px solid var(--settings-divider))
     │   └─ Flat List   (background: transparent, border: 0, border-radius: 0, 1px hairline divider between rows, padding-inline: 0)
     │       ├─ Row 1 (+ Nested Disclosure):
     │       │   ├─ Main Row:  "创建工作树以进行编辑" / "Codex 可根据需要创建工作树，将修改与你的修改分开。" | [outline Select: 需要时询问 ▾]
     │       │   └─ Sub-Row (if local git repos or saved rules > 0):
     │       │       ├─ Trigger: "代码仓库规则" (或 "代码仓库规则 · 已保存 N 条")  [ChevronRight / ChevronDown] (variant="nested", min-h 40px)
     │       │       └─ Expanded (default collapsed):
     │       │           └─ Per-repo nested row (min-h 40px, py 8px, 1px divider):
     │       │               repoName (同名歧义时副文显示完整 root 路径) | [已覆盖时: secondary toolbar "重置"] [ghostSecondary/ghostActive Select: 使用默认设置 ▾]
     │       ├─ Row 2:  "工作树根目录" / "留空以使用默认位置" | [Input w:288px h:36px radius:8px placeholder:"<codexHome>/worktrees"]
     │       ├─ Row 3:  "创建工作树前获取远程更新" / "创建工作树前，检查远程仓库是否有更新的提交" | [Switch 32×20]
     │       ├─ Row 4:  "自动删除旧工作树" / "先保存一份恢复快照 [ⓘ Tooltip]" | [Switch 32×20 (开启→关闭弹确认窗)]
     │       ├─ Row 5:  "保留的工作树数量" / "较旧的工作树会自动删除。已置顶或进行中的聊天所用的工作树会保留。" | [Compact Number Input w:96px h:28px radius:8px min=1]
     │       └─ Row 6:  "删除工作树前询问" / "适用于你手动删除的工作树" | [Switch 32×20]
     │
     └─ [Section 2: 托管的工作树] (id="worktree-inventory", margin-top: 40px)
         ├─ Header      h2 "托管的工作树" (data-worktree-inventory-heading, tabIndex=-1) | [28×28 ghost uniform RefreshIcon btn]
         └─ Content     (flex-col gap: 6px / gap-1.5)
             ├─ Loading: inline 16px Spinner + "正在获取工作树详细信息…" (py-2, text-sm text-secondary)
             ├─ Error:   flat SettingsRow (label: "无法加载工作树", description: error.message)
             ├─ Empty:   flat row "尚无工作树" (align-start, text-sm text-secondary, py-3)
             └─ Repo Groups (按最近活跃时间降序，未知仓库排最后；默认展开):
                 └─ Group (1px dividers, NO rounded card border):
                     ├─ Group Disclosure Button (w-full, py-3, hover: bg-secondary-ghost-hover rounded-lg):
                     │   repoName (truncate, ltr, title=repoRoot) | "{count} 个工作树" (12px text-secondary) + [ChevronDown/Right 16px]
                     └─ Expanded Worktree Rows (ZERO left indent! padding: 8px 0, 1px divider):
                         └─ Row (role="group", data-worktree-row="true", tabIndex=-1):
                             ├─ Left (flex-col gap-0.5, min-w-0 flex-1):
                             │   ├─ Line 1 (@container flex items-center gap-2):
                             │   │   [ghostMuted chat link: primary.title || "无标题对话" (hover:underline, title="打开聊天")]
                             │   │   (无关联聊天时显示紧凑 worktreeLabel span, select-none)
                             │   │   + [若存在更多聊天: ghostMuted 12px "另有 N 个聊天 ▾" / 窄屏 "+N ▾" Dropdown]
                             │   └─ Line 2 (flex items-center gap-1):
                             │       <code class="truncate font-mono text-xs text-secondary select-text" dir="ltr">{dir}</code>
                             │       + [若有关联置顶聊天: 16px PinIcon + sr-only 提示]
                             └─ Right (flex items-center gap-2 shrink-0):
                                 ├─ [本地主机: 28×28 ghost uniform NewChatIcon btn, tooltip="在此工作树中新建聊天"]
                                 └─ [28×28 ghostDanger/ghostActive uniform TrashIcon btn, aria-disabled 保留悬停 tooltip!]
```

### 4.2 关键像素与色彩 Token 对照（Dark / Light 双主题）

| 元素 / 状态 | 官方 `26.1120` Token / 尺寸 | Dark Mode 实值 | Light Mode 实值 |
|---|---|---|---|
| 设置画布背景 | `bg-surface` / `--settings-canvas-bg` | `#212121` | `#ffffff` |
| 主内容最大宽 | `max-w-3xl` / `--settings-content-max-width` | `728px`（居中） | `728px`（居中） |
| 1px 分隔线 | `bg-border` / `--settings-divider` | `rgba(255, 255, 255, 0.10)` | `rgba(26, 28, 31, 0.08)` |
| 分区标题底线 | `[[data-settings-panel]_&]:border-b border-default` | `1px solid rgba(255,255,255,0.10)` | `1px solid rgba(26,28,31,0.08)` |
| 分区垂直间距 | `--settings-section-gap` | `40px` | `40px` |
| 主文字 / 副文字 / 三级文字 | `text-default` / `text-secondary` / `text-tertiary` | `#ffffff` / `rgba(255,255,255,0.65)` / `rgba(255,255,255,0.52)` | `#1a1c1f` / `rgba(26,28,31,0.65)` / `rgba(26,28,31,0.494)` |
| 默认行内边距 | `py-3` (`12px–14px`), `px: 0px`, `gap: 24px` | 无卡片背景、无左右缩进 | 无卡片背景、无左右缩进 |
| 紧凑工作树行 (`size="compact"`) | `py-2` (`8px–10px`), `px: 0px`, `gap: 16px` | **左内边距必须为 `0`（严禁 `padding-left: 16px`）** | 同左 |
| 根目录输入框 (`W.pd` default) | `w-72` (`288px`), `h: 36px`, `radius: 8px`, `max-sm: w-full` | 边框 `var(--settings-control-border)`，`font-size: 13px` | 边框 `rgba(26,28,31,0.12)` |
| 保留数输入框 (`W.pd` `compact`) | `w-24` (`96px`), `h: 28px`, `radius: 8px`, `tabular-nums` | 边框 `var(--settings-control-border)` | 边框 `rgba(26,28,31,0.12)` |
| 开关 Switch (`Y.l`) | `32×20px`, thumb `16×16px`, `radius: 9999px` | 关 `rgba(255,255,255,0.22)` / 开 `#0285ff` | 关 `rgba(26,28,31,0.10)` / 开 `#0285ff` |
| 工具栏纯图标按钮 (`size="toolbar" uniform`) | `28×28px`, `radius: 8px`, `16×16` 图标 | `ghost`: 三级色，悬停 `rgba(255,255,255,0.08)` 主色；`ghostDanger`: 默认色，**悬停灰底 + 红图标 `#f87171`** | `ghost`: 三级色，悬停 `rgba(26,28,31,0.06)`；`ghostDanger`: 默认色，**悬停灰底 + 红图标 `#dc2626`** |
| 确认弹窗主按钮 (`color="primary"`) | `bg-primary-solid text-primary-solid`, `h: 32px`, `radius: 9999px`（或 `8px`），**非亮蓝、无 hover 上跳** | 白底 `#ffffff` + 深色字 `#0d0d0d` | 深色底 `#0d0d0d` + 白字 `#ffffff` |
| 确认弹窗次按钮 (`color="secondary"`) | `bg-secondary-soft`, `h: 32px` | `rgba(255,255,255,0.08)` + 主文字 | `rgba(26,28,31,0.06)` + 主文字 |
| 确认弹窗危险按钮 (`color="danger"`) | `Sm6l`: **`bg-danger-soft-alpha text-danger-soft-alpha`**（浅红半透明底 + 红字，非刺眼实心大红块！） | 底 `rgba(239,68,68,0.16)`（悬停 `0.24`）+ 字 `#f87171` | 底 `rgba(220,38,38,0.10)`（悬停 `0.16`）+ 字 `#dc2626` |
| 紧凑弹窗 (`J.lG size="compact"`) | `width: min(400px, calc(100vw - 32px))`, `padding: 20px–24px`, `radius: 16px`, `showDialogClose: false` | `::backdrop { background: rgba(0,0,0,0.5) }` | `::backdrop { background: rgba(0,0,0,0.35) }` |
| 嵌套仓库规则下拉 (`allowDefault`) | `ghostSecondary`（继承默认态） / `ghostActive`（已覆盖态） | 透明底无硬边框，悬停柔灰底；已覆盖时文字高对比 + 左侧显示 `重置` 钮 | 同左 |

### 4.3 完整交互与状态机要求

1. **「工作树根目录」往返与联动**：
   - 挂载时读取 `git-worktree-root` 与真实默认根目录 `<codexHome>/worktrees`（渲染为 `placeholder`）。
   - 修改后 `onBlur`、`Enter`（非 IME 组字）、`Ctrl/Cmd+S`（非 IME 组字）触发保存；去除首尾空白；空串还原默认位置；相对路径/非法路径拒绝写入并保留草稿与错误提示。
   - **保存成功读回一致后**：派发事件（`worktree-root-updated`）通知 `WorktreeInventory` **立即重新拉取托管工作树清单**，并通过 Toast（`onNotify`）给出 `"已保存工作树根目录"`（无列表跳动）。
2. **「代码仓库规则」折叠区（`worktree-repository-preferences`）**：
   - 数据来源 = `workspaceRoots` 解析出的本地 Git 仓库（`commonDir` + `root`）∪ 已保存的 `worktree-repository-preferences`（按 `hostId === "local"` 过滤，`commonDir` 去重，按 basename + 全路径排序）。
   - 若列表为空，整行隐藏；否则默认折叠，标题动态显示 `代码仓库规则`（0 条已保存）或 `代码仓库规则 · 已保存 N 条`（N ≥ 1）。
   - 展开后每行可切换 `使用默认设置`（传 `null` 清除覆盖）或 4 个枚举值；有覆盖时左侧显示 `重置` 按钮；全部经后端 CAS 持久化并读回确认，失败弹出 `"无法加载或保存此代码仓库的工作树偏好设置"`。
3. **「自动删除旧工作树」与「保留的工作树数量」**：
   - 关闭 → 开启：直接持久化，Toast `"自动删除功能已启用"`。
   - 开启 → 关闭：弹出紧凑确认窗（`关闭工作树自动删除功能？` / `取消` / `关闭`），默认聚焦 `取消`，支持 Escape（非 IME）与遮罩点击关闭并还焦至开关；确认后清除保留数未提交草稿并保存，Toast `"自动删除功能已禁用"`。
   - `保留的工作树数量`：自动删除关闭时禁用输入框；失焦/回车/`Ctrl+S` 规整为 `Math.max(1, Math.trunc(n))`；空值或 NaN 还原已保存值；保存后 Toast `"已保存自动删除限制"`。
   - `ⓘ` 快照说明：悬停 / 键盘焦点 / 点击弹出 `worktree.autoCleanup.snapshotDetails`，支持视口防溢出定位、悬停桥接不闪烁、Escape 关闭。
4. **「托管的工作树」分组清单与操作**：
   - **过滤规则**：自动过滤掉已作为当前工作区根打开的目录（`workspaceRoots` 匹配），其余按 `repoPath` 分组；组内按最近关联聊天时间降序 + 路径字典序，组间按最近时间降序，**未知仓库（`!repoPath`）永远排在最后**。
   - **关联聊天筛选**：排除 ephemeral 与非置顶 subagent；优先取原生地聊天（`nativeConversations`）中最活跃者作为行主链接，点击直接切换并打开该聊天；其余关联聊天收入 `另有 N 个聊天 ▾`（窄容器折叠为 `+N ▾`）菜单，置顶项右侧显示 `已置顶`。
   - **自动同步**：监听 Tauri `"worktrees-reload-requested"` 事件（自动清理完成后后端广播）与 `"worktree-root-updated"` 事件，自动静默刷新列表。
   - **在此工作树中新建聊天**：仅本地主机显示；点击时**必须先关闭 Composer Worktree 模式（`setUseWorktree(false)`）**，将现有工作树路径作为目标目录打开新会话草稿，绝不再次套娃创建新工作树！
   - **删除工作树**：
     - 有关联置顶聊天或聊天加载中时：**保留 `aria-disabled="true"` 而非硬 `disabled`**（阻止 `onClick` 执行），确保鼠标悬停与键盘聚焦时仍能弹出官方提示 `"关联的聊天已置顶，因此无法删除此工作树。"` / `"正在等待关联的聊天加载完成"`！
     - `confirmBeforeDelete === true`：打开紧凑确认窗，异步检查 `git_status`（`staged || unstaged`）动态更新 `aria-live="polite"` 警告文案，展示可选择的等宽路径与 `不再询问` 复选框；初始聚焦 `取消`；确认后若勾选 `不再询问` 同步落盘并广播 `WORKTREE_PREFERENCES_EVENT`，随后顺序归档关联聊天 → 校验归档 → 保存恢复快照 → 删除工作树 → 刷新列表 → 将焦点移至下一行 / 上一行 / `托管的工作树` 标题。
     - `confirmBeforeDelete === false`：点击垃圾桶直接执行上述安全删除与焦点转移。

---

## 5. 本仓库逐项差距对照表（Brutal Gap Table）

| 差距 ID | 级别 | 位置 | 本仓库现状 | 官方 `26.1120.6357.0` 要求 | 处置方案 |
|---|---|---|---|---|---|
| **`P08-GAP-01`** | **S0** | `src/components/NavigationRail.tsx:474-481`、`src/App.tsx:8989-9023`、`src/components/WorktreesView.tsx`、`src/styles.css:7720-8293` | 自造「探索 → Worktrees」入口与独立全页 `/worktrees`（含创建表单、修复工作树、大蓝按钮、4 按钮行、`window.confirm`） | 无探索项、无独立 `/worktrees` 页；仅存在 `设置 → 编码 → Worktrees` | **移除探索 `worktrees` 项；`/worktrees` 统一重定向至 `设置 → 编码 → Worktrees`；清理死样式与退役自造表单** |
| **`P08-GAP-02`** | **S1** | `src/components/SettingsView.tsx:620-642`、`src/components/WorktreeSettings.tsx:291`、`src/components/WorktreeSettings.css:6-12` | 用 `margin: -29px 0 33px` 负边距把副标题硬拉进通用页头，字号缩放即错位 | `SettingsPage` 原生组合 `<h1>Worktrees</h1>` + `<p>管理项目的独立工作副本</p>`，零负边距 | 像 `ProfileSettings`/`AppshotsSettings`/`RemoteConnectionsSettings` 一样在页头正确承接 `Worktrees` 标题与副标题（或在 `SettingsView.tsx:627` 直接渲染 `activeSection === "worktrees"` 的 `.card-subtitle-desc`），删除 `-29px` hack |
| **`P08-GAP-03`** | **S2** | `src/components/SettingsView.tsx:147-148` | `环境` 与 `Worktrees` 并列为 `编码` 下两项，无顶部双 Tab | 官方门控 `375130565 = false` 分支即为两项并列 | **显式记录并保持现状**（避免误删 `环境` 或破坏既有 `16-settings` 回归） |
| **`P08-GAP-04`** | **S1** | `src/components/StorageSettings.tsx:434-442`、`src/components/SettingsView.tsx` | `存储空间` 页的「工作树」行仅展示字节数，无法跳转管理 | 官方 `463215@759-762` 含 **`管理工作树`** 行与右侧次级按钮，直达 `/settings/worktrees` | 在 `StorageSettings.tsx` 补齐 `管理工作树` 跳转按钮并接入 `onOpenWorktreesSettings` 切换 `activeSection = "worktrees"` |
| **`P08-GAP-05`** | **S2** | `src/components/QuickSearchModal.tsx:990-993`、`src/components/SettingsView.tsx:148` | QuickSearch 显示非官方文案 `"工作树策略 (Worktrees Strategy)"`；设置搜索关键词缺 `根目录/快照/远程更新/自动删除/代码仓库规则/托管` | 官方名称统一为 `Worktrees`，并支持按 `KLK7` 子项关键词检索 | 改为官方标题 `Worktrees`（副文案 `管理项目的独立工作副本`），补全搜索关键词与子项跳转 |
| **`P08-GAP-06`** | **S1** | `src/components/WorktreeSettings.tsx`、`src-tauri/src/worktree_preferences.rs`、`src-tauri/src/lib.rs` | **完全缺失 `代码仓库规则` 折叠嵌套区与 `worktree-repository-preferences` 持久化** | 官方 `430642#O` + `app.asar#eSH` 支持按本地 Git 仓库覆写创建策略与单项「重置」 | Rust 新增 `worktree_repository_preferences` 读写 CAS 与本地仓库解析命令；前端补齐官方 `variant="nested"` 折叠行、仓库行、`重置` 钮与 `使用默认设置` 下拉 |
| **`P08-GAP-07`** | **S1** | `src/components/WorktreeSettings.tsx:194-201,367-389` | `工作树根目录` 输入框**无默认路径 `placeholder`**；保存后**不刷新**下方 `托管的工作树` 清单 | 官方 `430642@533` 展示 `<codexHome>/worktrees` 占位符；`ZYQR` 保存后立刻刷新清单 | 后端返回默认 `worktreesRoot` 供 placeholder 展示；保存成功后派发 `worktree-root-updated` 驱动 `WorktreeInventory` 刷新 |
| **`P08-GAP-08`** | **S2** | `src/components/WorktreeSettings.tsx:342`、`src/components/WorktreeSettings.css`、`src/components/GeneralPreferenceSelect.css:59` | 使用行内 `style={{ maxWidth: "min(320px, 55%)" }}`；下拉菜单硬写 `width: 220px` 导致长中文选项挤压；边框硬编码 `rgba(255,255,255,0.18)` | CSS 类控制、菜单自适应长选项优雅换行、统一 `var(--settings-control-border)` | 移除内联样式，统一使用 `var(--settings-control-border)` 与足够宽度的下拉菜单，嵌套仓库下拉采用无边框 `ghost` 触发态 |
| **`P08-GAP-09`** | **S2** | `src/components/WorktreeSettings.tsx:322,332` | 保存成功提示用内联 `<p className="worktree-status-notice">` 顶在列表上方，导致每次点击开关整页抖动 | 官方通过 Toast（`b.Id.success/danger`）反馈，零布局跳动 | 接入 `onNotify` 触发应用 Toast；保留屏幕阅读器可测状态区（`.sr-only` `role="status"`）兼顾无障碍与既有回归 |
| **`P08-GAP-10`** | **S2** | `src/components/WorktreeSettings.css:246-260`、`src/components/WorktreeSettings.tsx:446-487` | 快照 `ⓘ` 浮层固定 `left: 0; top: calc(100% + 8px)`，窄窗右/底易裁切，鼠标移入浮层易消失 | Radix Tooltip `collisionPadding: 8`，防快速点击误关、防越界 | 改用视口安全定位（右/左边界收敛）与悬停桥接，保持 `Escape` / 外部点击关闭 |
| **`P08-GAP-11`** | **S1** | `src/components/WorktreeSettings.css:352-416`、`src/components/WorktreeInventory.tsx:410` | 工作树行错误写死 `padding-left: 16px`；分组标题悬停圆角贴字无内边距；未知仓库未强制排在列表末尾 | 官方 `[data-settings-panel]` 内 `padding-inline: 0`，行与组标题左对齐，未知仓库排最后 | 移除 `16px` 左缩进；修正分组悬停负外边距/内边距对齐与单层 1px 分隔线；排序强制 `!repoPath` 置底 |
| **`P08-GAP-12`** | **S1** | `src/App.tsx:9124` | `onNewChatInWorktree={(p) => { void startNewThread(p); }}` **未调用 `setUseWorktree(false)` 且未校验工作区目标** | 官方 `ihT1` 强制 `prefillComposerMode: "local"` 并在现有工作树内启动新聊天 | 补齐 `setUseWorktree(false)` + 目标工作树注册/切换逻辑，杜绝从工作树再套娃创建工作树 |
| **`P08-GAP-13`** | **S1** | `src/components/WorktreeInventory.tsx:204-238,487-560` | 未监听 Tauri `worktrees-reload-requested` 事件与 `worktree-root-updated` 事件；未做窄容器 `@xs` 折叠为 `+N` | 自动清理与根目录修改后自动刷新；窄容器 `另有 N 个聊天` 折叠为 `+N` | 订阅 Tauri `worktrees-reload-requested` 与 `worktree-root-updated`；引入 `@container` 窄宽折叠显示 `+N` |
| **`P08-GAP-14`** | **S1** | `src/components/WorktreeInventory.tsx:441-443,646-658` | 1) 加载态缺 16px 旋转图标；2) 加载失败用大红 `.error-banner` 而非扁平 `SettingsRow`；3) **删除钮设原生 `disabled={true}` 导致置顶禁删时无法悬停看到原因 Tooltip！** | 1) 16px 旋转 Spinner + 文案；2) 扁平两行错误项；3) **`aria-disabled="true"` 保持可悬停/可聚焦展示原因 Tooltip** | 补齐加载 Spinner、扁平错误行；将置顶/加载中删除钮改为 `aria-disabled` 拦截点击并保留 hover Tooltip + `ghostDanger` 悬停态（灰底红图标） |
| **`P08-GAP-15`** | **S2** | `src/components/WorktreeSettings.tsx:605-618`、`src/components/WorktreeInventory.tsx:728`、`src/components/WorktreeSettings.css:262-350` | 1) 关闭自动删除确认钮用亮蓝 `.primary-btn`；2) 删除工作树确认钮用实心刺眼大红 `.danger-btn`；3) `dialog` 缺显式 `::backdrop` 暗幕 | 1) 单色高对比 `primary`；2) 浅红半透明底 + 红字 `danger`（`bg-danger-soft-alpha`）；3) `dim` 遮罩 + `400px` 紧凑弹窗 | 覆盖 `.worktree-disable-dialog` / `.worktree-delete-dialog` 专属按钮类与 `::backdrop`，100% 对齐 `Sm6l` 配色 |
| **`P08-GAP-16`** | **S1** | `src-tauri/src/git.rs:1508-1511`、`src/components/WorktreeSettings.tsx` | `git.rs:1510` 扫描托管工作树时把 `git_dir` 写成 `norm_dir` 自身（导致主仓库路径显示为自己）；远端主机未显式置灰提示 | 准确解析真实主仓库/管理目录；不支持的远端主机能力诚实置灰 | 修复 `git.rs:1508-1511` 真实解析 `git_dir`；为非本地 hostId 提供诚实置灰态与提示 |

---

## 6. 既有自动化回归测试影响盘点（实施前必读）

以下脚本当前覆盖 Worktrees，实施轨道需同步维护，禁止删减有效安全不变量：

| 测试脚本 | 当前断言依赖 | P08 调整策略 |
|---|---|---|
| `scripts/verify-worktrees.mjs` | 静态源码断言 `WorktreesView.tsx` 含 `onSelectThread`/`actionBusy`/`ownerThreadId` 及 `App.tsx` 含 `<WorktreesView` | **Track D 同步更新**：改为验证官方 `Settings → Worktrees`（`WorktreeSettings` + `WorktreeInventory` + `App.tsx` 跳转与 `onNewChatInWorktree` 关闭 `useWorktree`）以及探索菜单不再暴露自造独立页 |
| `scripts/verify-worktree-context.mjs` | 直接 transpile 运行 `WorktreesView.tsx` 并解析 `App.tsx` 中 `<WorktreesView>` 的 `onStartChatInWorktree` / `onSelectThread` | **Track D 同步更新**：将 WC01–WC04（现有工作树不重走创建、绑定会话跳转、竞态隔离、卸载隔离）迁移验证 `SettingsView` + `WorktreeInventory` + `App.tsx` 的 `onNewChatInWorktree` 真实接线 |
| `scripts/verify-organization-ui.mjs` | 仅模拟 worktree loading 状态机 | 检查确认无破损，按需保持通过 |
| `scripts/verify-worktree-settings.mjs` | 校验 `WorktreeSettings` 内含 `工作树根目录` 输入、`role="status"` / `已保存`、12 条官方中文文案、IME/Ctrl+S/CAS/回读/卸载隔离、`SettingsView.tsx` 含 `<WorktreeSettings />` | **保持 100% 兼容**（注意：`WorktreeSettings` 需保留 `.sr-only` `role="status"` 或测试钩子，并新增 `placeholder` 与 `代码仓库规则` 断言） |
| `scripts/verify-worktree-preferences-ui.mjs` | 完整测 `WorktreeSettings` 的 5 项偏好、确认关闭弹窗、CAS 冲突与广播事件 | **保持 100% 兼容**，并扩充 `worktree-repository-preferences` 折叠/覆盖/重置用例 |
| `scripts/verify-worktree-inventory-ui.mjs` | 完整测 `WorktreeInventory` 的分组、聊天菜单、删除确认弹窗、置顶拦截、焦点回退 | **保持 100% 兼容**（注意测试若检查 `aria-disabled` 替代 `disabled`，同步校验 `aria-disabled === true` 且点击无效） |
| `scripts/verify-settings-partitions.mjs` / `verify-settings-ui-correction.mjs` | 校验 `worktrees` 与 `local-environments` 分区及 `<WorktreeSettings />` | **保持 100% 通过** |

---

## 7. 非重叠并行实施轨道（Disjoint File Ownership）

各轨道文件归属严格互斥，可安全并行推进：

### Track A — `worktrees-backend`（Rust 偏好、仓库规则与默认根修复）
- **专属文件**：
  - `src-tauri/src/worktree_preferences.rs`
  - `src-tauri/src/git.rs`
  - `src-tauri/src/lib.rs`（仅新增 Worktrees 命令注册与 2 个轻量命令函数，不改其他模块）
- **交付内容**：
  1. 在 `worktree_preferences.rs` 扩展 `worktree-repository-preferences`（`RepositoryWorktreePreference { host_id, common_dir, root, preference }`）的读取、规范化、按 `(host_id, common_dir)` 写入/清除（`preference: None` 即重置为默认）及 CAS 版本保护，完整复用官方键名 `worktree-repository-preferences` 与 `electron-persisted-atom-state`。
  2. 新增轻量 Tauri 命令：
     - `worktree_default_root`：返回真实 `codex_home_dir().join("worktrees")` 规范化路径（供前端 `工作树根目录` 输入框 `placeholder` 使用）。
     - `worktree_repository_rules_list(host_id, dirs)` / `worktree_repository_rule_set(host_id, common_dir, root, preference, expected)`：从 `workspaceRoots` 解析真实本地 Git 仓库（`commonDir`、`root`），合并已保存规则并持久化。
  3. 修复 `src-tauri/src/git.rs:1508-1511`：扫描托管目录时通过 `rev-parse --path-format=absolute --git-common-dir` / 主工作树路径填入真实 `git_dir`，不再把 `git_dir` 填成 worktree 自身路径。
  4. 补充 Rust 单元测试（仓库规则读写/重置/CAS/重启读回 + `git.rs` 托管扫描 `git_dir` 准确性）。

### Track B — `worktrees-settings-ui`（`设置 → 编码 → Worktrees` 逐像素复刻与交互补齐）
- **专属文件**：
  - `src/components/WorktreeSettings.tsx`
  - `src/components/WorktreeInventory.tsx`
  - `src/components/WorktreeSettings.css`
- **交付内容**：
  1. **像素级扁平视觉校准**：
     - 删除 `.worktree-page-overview` 的 `margin: -29px 0 33px` 脆弱负边距 hack，在统一页面头（或配合 `SettingsView` 传入）下与官方 `728px` / `40px` 分区间距 / `1px` 全宽分隔线 100% 像素对齐。
     - 删除 `.worktree-inventory-row` 的错误 `padding-left: 16px`；修正分组折叠行 hover 态与单层分隔线；补齐 dark & light 全部 `var(--settings-*)` 令牌。
     - 统一弹窗与按钮色彩至官方 `Sm6l`：`关闭` 按钮为单色高对比 `primary`（非亮蓝）、`删除工作树` 为 `bg-danger-soft-alpha` 浅红底红字、`TrashIcon` 悬停为灰底红图标、`::backdrop` 为标准暗幕。
  2. **补齐官方功能与交互**：
     - 在 `创建工作树以进行编辑` 下方实现官方 **`代码仓库规则`**（`代码仓库规则 · 已保存 N 条`）折叠嵌套区（`variant="nested"`、默认折叠、仓库行、`重置` 钮、`使用默认设置` 下拉、同名仓库显示全路径副文）。
     - `工作树根目录` 接入 `worktree_default_root` 显示真实默认路径 `placeholder`；保存成功后派发 `worktree-root-updated` 事件并触发 `onNotify` Toast（保留无障碍 `.sr-only` `role="status"`）。
     - 快照 `ⓘ` Tooltip 防越界定位与悬停桥接。
     - `WorktreeInventory`：加载态补 16px Spinner；错误态改为官方扁平两行 `SettingsRow`；未知仓库排序置底；窄容器 `@container` 折叠 `另有 N 个聊天` 为 `+N`；删除按钮改用 `aria-disabled` 保留置顶/加载态悬停 Tooltip；订阅 Tauri `worktrees-reload-requested` 与 `worktree-root-updated` 自动刷新。
     - 非本地主机作用域诚实置灰并提示「暂不支持管理远程主机工作树」。

### Track C — `worktrees-routing-entry`（移除自造入口、路由收敛与真实接线）
- **专属文件**：
  - `src/components/NavigationRail.tsx`
  - `src/App.tsx`
  - `src/components/SettingsView.tsx`
  - `src/components/StorageSettings.tsx`
  - `src/components/QuickSearchModal.tsx`
  - `src/components/WorktreesView.tsx`（退役/薄重定向或删除）
  - `src/styles.css`（清理第 7720–8293 行自造 `.worktrees-*` 样式）
- **交付内容**：
  1. 从 `NavigationRail.tsx` 的 `ExploreItemId`、`DEFAULT_PINNED_EXPLORE_IDS`、`exploreItems` 移除 `worktrees`，与官方 `163341` 100% 一致。
  2. `App.tsx` 收敛 `activeRoute === "worktrees"`：自动路由至 `Settings` 并定位 `worktrees` 分区（或直接打开设置中心 `worktrees`），不再渲染自造的「从当前项目创建新 Codex Worktree」表单页。
  3. 修复 `App.tsx:9124` 传给 `SettingsView` 的 `onNewChatInWorktree`：完整执行 `workspace_add({ path, setActive: false })`、竞态号核验、**`setUseWorktree(false)`**、`startNewThread(worktreePath)` 与 Toast 反馈（与官方 `ihT1` `prefillComposerMode: "local"` 语义 100% 一致）。
  4. `SettingsView.tsx`：
     - `activeSection === "worktrees"` 在页头直接渲染官方副标题 `管理项目的独立工作副本`（或交由组件统一渲染），将 `workspaceRoots`、`onNotify` 传入 `WorktreeSettings`，将 `onOpenWorktreesSettings={() => setActiveSection("worktrees")}` 传入 `StorageSettings`。
     - 补全 `worktrees` 导航搜索关键词（`根目录 快照 远程更新 自动删除 代码仓库规则 托管 保留`）。
  5. `StorageSettings.tsx`：在本地设备存储的 `工作树` 区块补齐官方 **`管理工作树`** 行与右侧次级按钮，点击直达 `设置 → 编码 → Worktrees`。
  6. `QuickSearchModal.tsx`：将 `"工作树策略 (Worktrees Strategy)"` 修正为官方 `"Worktrees"`。

### Track D — `worktrees-verify`（单测、脚本回归与双主题原生 CDP 像素验收）
- **专属文件**：
  - `scripts/verify-worktrees.mjs`
  - `scripts/verify-worktree-context.mjs`
  - `scripts/verify-worktree-settings.mjs`
  - `scripts/verify-worktree-preferences-ui.mjs`
  - `scripts/verify-worktree-inventory-ui.mjs`
  - 新增 `scripts/e2e/parity-P08.mjs`（原生 Tauri CDP 实机截图与全交互回归）
- **交付内容**：
  1. 同步更新旧脚本并新增 `代码仓库规则`、`工作树根目录 placeholder + 刷新联动`、`aria-disabled 置顶提示`、`Storage → Worktrees 跳转`、`Explore 无 Worktrees`、`onNewChatInWorktree 关闭 useWorktree` 断言。
  2. 全量门禁执行：`npx tsc --noEmit`、`npm run build`、`cargo test --locked --manifest-path src-tauri/Cargo.toml`、`pwsh -NoProfile -File scripts/verify-all.ps1 -Fast`、`git diff --check`。
  3. **真机 Tauri Debug EXE（隔离 `CODEX_HOME` + 临时双仓库含 1 个干净工作树 + 1 个脏工作树 + 1 个置顶聊天工作树）CDP 实测并截图留证**。

---

## 8. 像素、功能与原生实机验收门槛（Exit Criteria）

交付「待用户验收」前必须 100% 满足以下全部条件：

1. **零自造轮子验收**：
   - 侧栏导航轨与「探索（`...`）」菜单中不再出现自造的 `Worktrees` 独立项；
   - 不再存在「从当前项目创建新 Codex Worktree」深灰大卡片、亮蓝 `+ 创建隔离 Worktree` 按钮、`🔧 修复工作树`、或竖排折行红字 `移\n除`。
2. **双主题 + 窄窗实机像素留证（`.ref/parity/interactive/P08/after/`）**：
   - `01-worktrees-dark-1280x860.png`（深色正常态，含 `创建与清理` + `代码仓库规则` 折叠态 + `托管的工作树` 真实分组列表）
   - `02-worktrees-repo-rules-expanded.png`（`代码仓库规则` 展开态，含至少 1 条已覆盖规则显示 `重置` 按钮 + `代码仓库规则 · 已保存 1 条`）
   - `03-worktrees-delete-dialog-dirty.png`（点击脏工作树删除钮，展示紧凑确认窗 + 实时未提交变更警告文案 + 等宽路径 + `不再询问` + 浅红半透明 `删除工作树` 钮）
   - `04-worktrees-disable-cleanup-dialog.png`（点击关闭自动删除开关，展示紧凑确认窗 + 单色 `关闭` 主钮）
   - `05-worktrees-light-1280x860.png`（真实浅色主题，1px 浅灰分隔线与 `#ffffff` 纯白画布）
   - `06-worktrees-narrow-960x700.png`（窄窗零横向溢出、根目录输入框优雅折行、`另有 N 个聊天` 折叠为 `+N`）
   - `07-storage-manage-worktrees-jump.png`（从 `设置 → 存储空间 → 管理工作树` 一键跳转至 `设置 → 编码 → Worktrees`）
3. **关键交互与持久化不变量**：
   - `git-worktree-root` 显示真实 `<codexHome>/worktrees` 占位符，修改保存读回后立即刷新下方工作树清单，且相对路径拒绝写入并保留草稿；
   - `代码仓库规则` 覆写与 `重置` 经冷重启读回一致；
   - 置顶聊天所属工作树的删除按钮悬停可见 `"关联的聊天已置顶，因此无法删除此工作树。"` 且点击不触发删除；
   - `在此工作树中新建聊天` 进入新会话草稿且 `useWorktree === false`（首次发送绝不二次创建工作树）；
   - Console Errors = `0`、Uncaught Exceptions = `0`、Stray Procs = `0`。
