# P07 项目 (`Projects` / `/projects`) — 官方 `26.1120.6357.0` 像素级、交互级取证与实施规格

> **基准版本（只读，零修改）**：
> - 本地只读对照包：`D:\Repos\codex-desktop-native\.ref\reference-desktop-26.1120\app\resources\app.asar`（Windows 官方 MSIX `OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0` / `package.json` `26.1120.50957`）
> - 离线解包 webview 目录：`D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\assets\`
> - 官方 zh-CN 语言包：`webview/assets/locales/zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`（配对 `keys.4f006d52a0676d42.json.codex-gzip`，共 42,876 词条）
> - 本机真实工具链：`codex-cli 0.165.0`（完整支持 `project/list`、`project/read`、`project/create`、`project/update`、`project/delete`、`project/move` 与 `project/changed`、`thread/project/updated` 通知）
> **审计日期**：2026-12-01
> **单元状态**：**调研完成（官方页面/弹窗/图标/CSS Token/主进程持久化、现状逐像素差距与非重叠并行实施轨道 100% 实证锁定）**

---

## 1. 用户反馈与根因诊断（「这个很糟糕，不管是UI还是功能交互上」）

用户上传本仓早期 `项目` 页面截图（`C:/Users/lus/.gemini/antigravity/brain/63cf1848-5b14-470e-9515-9cb20acdc8c6/.user_uploaded/media_1796054577177_175aea45.png`）并明确指示：
> **「这个很糟糕，不管是UI还是功能交互上」**
> **「逐个页面对照，像素级复刻，包括功能、交互；做不到的可以置灰，不要自己造新轮子」**

### 1.1 截图暴露的历史结构性顽疾（旧版构建）

1. **错误的重卡片表格壳**：把项目列表塞进深灰圆角外框卡片（`border-radius: 12px; background: var(--bg-card)`），且 `"名称"` 贴死卡片左边缘，与官方全宽扁平无框发丝线列表完全相反。
2. **错误的双行巨型深色搜索框**：标题与 `+ 创建` 在第一行，下方横跨整宽的深灰圆角搜索框（`border-radius: 10px`）把列表整体下压；官方实际将 `toolbar-compact` 胶囊搜索框（`240px × 32px`）与 `+ 创建` 按钮并排置于粘性页头右侧（仅窄窗自动换行展开）。
3. **展开箭头位置彻底颠倒**：把常驻 `>` 放在行最左侧（`> 📁 aicnc`），将所有项目图标向右挤出列对齐线；官方将折叠/展开 `chevron-down` 放在**项目名右侧**，且默认 `opacity: 0`，仅在行悬停/聚焦/展开时显现。
4. **列标题与时间格式错位**：列标题误写为 `"已更新"`（官方 zh-CN 为 **`"更新时间"`**），且超 30 天时间格式化为 `2026/10/25`（宽 ~80px），直接撑破官方 `4rem`（64px）时间列；官方固定输出紧凑相对时间（`刚刚` / `X 分钟前` / `X 小时前` / `X 天前` / `X 周前` / `X 个月前` / `X 年前` / `-`）。

### 1.2 当前工作区（`M ProjectsIndexView.tsx/.css`）仍未解决的严重像素与交互缺口

即使当前未提交工作区已做过一轮局部 CSS 改造，逐行核验官方 `26.1120.6357.0` 源码与样式后，**仍有 18 处严重视觉、CSS、文案与交互缺陷**：

| 严重级别 | 分类 | 当前实现缺陷（精确源码位置） | 官方 `26.1120.6357.0` 真实行为 |
|---|---|---|---|
| **P0** | **CSS 变量失效** | [ProjectsIndexView.css](file:///d:/Repos/codex-desktop-native/src/components/ProjectsIndexView.css#L142) / `#L336` / `#L420` / `#L682` 引用了 `var(--bg-active)` 和 `var(--bg-elevated)`，但 [styles.css](file:///d:/Repos/codex-desktop-native/src/styles.css#L3-L115) **根本未定义这两个变量**！导致行右侧 `...`/置顶/新建聊天按钮、清空搜索按钮、展开箭头在悬停/聚焦/打开菜单时**完全没有背景反馈**。 | 统一使用 `--color-background-secondary-ghost-hover`（浅色 `rgba(0,0,0,0.08)` / 深色 `rgba(255,255,255,0.12)`）与表面抬升色。 |
| **P0** | **页面底色错配** | [ProjectsIndexView.css](file:///d:/Repos/codex-desktop-native/src/components/ProjectsIndexView.css#L11) 使用 `var(--bg-primary)`（深色 `#212121`），与主工作区底色 `#181818` 割裂。 | 官方 `--color-surface` = `light-dark(#ffffff, #181818)`（对应本仓 `var(--bg-main)`）。 |
| **P0** | **新建聊天身份竞态报错** | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L8796-L8806) 点击「新建聊天」或双击项目行时，仅在 `sidebarProjectMembership.localProjects` 查找 `item.serverProjectId === project.id`；刚创建完成或尚未同步 legacy 映射的项目直接报错吐司「项目身份尚未同步，请刷新后重试。」。 | 新建完成后即时完成注册并可立刻新建聊天；匹配 `serverProjectId === project.id || id === project.id`，缺失本地注册记录时自动执行 `workspace_register_created_project(project.id)` 后启动聊天（仍拒绝不存在的未知 ID，严格保留 PI01/PI02 合同）。 |
| **P0** | **缺失项目图标/颜色标记选择器** | [ProjectsIndexView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ProjectsIndexView.tsx#L884-L886) 行首仅为静态单色 `<FolderIcon />`，无法自定义项目图标、颜色或 Emoji。 | 官方 `4948#tT` 行首 `28×28` 槽位是可点击的 `DFKq` 标记选择器，支持 **30 个官方图标 + 8 种主题色 + Emoji + 清除恢复默认**，持久化到 `.codex-global-state.json` 的 `project-appearances` 键，并在项目列表、新建/编辑弹窗和侧栏同步展示。 |
| **P0** | **重复且简陋的新建项目弹窗 + 造轮子手动路径框** | [ProjectsIndexView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ProjectsIndexView.tsx#L1130-L1278) 内联硬编码了一套 150 行旧版 `<dialog>`，不仅与 `ProjectEditDialog.tsx` 视觉不统一，还**自造了一个「或输入本地目录路径后回车 + 添加」的文本框轮子**，缺少标记选择器、缺少整框拖放区、空态样式难看。 | 官方 `876205#i3JJ` / `808476#pki7` 与 `TJs3` / `YYyu` 共用一套现代弹窗：顶部无可见「名称」标签，使用分段式 `h-10 rounded-xl` 输入框（左槽为标记选择器、右槽为名称输入）；「源文件夹」使用统一圆角列表容器（0 目录时为 `h-24` 居中点击/拖放区，>=1 目录时底部为 `h-12` 整行「添加文件夹」按钮；**绝无手动输入路径框**）。 |
| **P0** | **菜单塞入 3 个自造轮子项** | [ProjectsIndexView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ProjectsIndexView.tsx#L920-L929) 在项目 `...` 菜单中塞入官方不存在的 `打开目录`、`在侧边栏中上移`、`在侧边栏中下移`（还额外带两道分割线）。 | 官方 `4948#tK` 本地项目 `...` 菜单**严格只有 5 项且无分割线**：`新建聊天`、`置顶/取消置顶`、`编辑项目`、`归档聊天`、`移除项目`。 |
| **P0** | **空态布局错误 + 文案重复** | [ProjectsIndexView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ProjectsIndexView.tsx#L1064-L1126) / `#L1309-L1324` 在 0 项目时仍保留右上角 `+ 新建项目`、仍渲染空表头 `名称/已更新`，还在表头下渲染 `.projects-empty-state` 重复副标题；搜索 0 命中时自造 `没有匹配的项目 / 尝试更换搜索关键词。`。 | 官方 `4948:1060-1110`：0 项目落地态时，**隐藏页头搜索框与页头按钮、隐藏表头**，页头展示副标题，正文居中显示主按钮 **`+ 新建项目`**；搜索 0 命中时保留表头并在下方显示单行 `py-10 text-center text-sm text-codex-description` **`没有项目`**。 |
| **P0** | **协议失败自造 4 列旧表格** | [ProjectsIndexView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ProjectsIndexView.tsx#L654-L831) 在 `project/list` 失败时切换为一套丑陋的 4 列旧表（`名称/本地路径/聊天数/项目操作` + 黄色横幅 + `AGENTS.md` 胶囊 + 蓝字 `打开聊天 →`）。 | 官方 `4948#eW`（`status="project-error"`）仅在表体中展示居中错误态（`role="alert"`：`无法加载项目` + 次级 **`重试`** 按钮），绝不退回自造 4 列旧表。 |
| **P1** | **标题字号/字重/粘性页头偏差** | [ProjectsIndexView.css](file:///d:/Repos/codex-desktop-native/src/components/ProjectsIndexView.css#L31-L57) 标题 `20px / 600 / 1.4`；页头 `padding: 20px 48px 14px`；窄窗搜索框被死板压成 `180px`。 | 官方 `PkPj` + `DiyT`：标题 `24px / 500 / 1.2`（`min-h: 36px`）；粘性页头 `padding-top: 16px; top: -16px; min-h: 60px; py: 12px`；窄窗换行时搜索框按 `data-expand-search` 自动 `flex-grow: 1` 铺满。 |
| **P1** | **行高、字号、字重与分割线色差** | 行高 `68px`（官方 `70px`）；项目名 `14.5px / 500`（官方 `14px / 400`）；更新时间 `13px`（官方 `14px`）；表头 `12px / 500`（官方 `11px / 400`）；行底线误用 `border-subtle`（官方表头用 `border-subtle`，行用 `border-default`）；缺 `::after` 顶线遮盖导致悬停圆角边缘露 1px 线头。 | 严格对齐 `4948#tf` 逐像素参数（见第 3 节）。 |
| **P1** | **多处官方文案与图标错配** | 表头写 `已更新`（应为 `更新时间`）；排序箭头用 `12px ChevronUpIcon`（应为 `16px arrow-up-md-light-16`）；子聊天打开用 `ArrowRightIcon`（应为 `chevron-right-lg-light-16`）；搜索清空用细叉 + `清除搜索`（应为实心圆叉 `xmark-circle-fill-regular-16` + `清空搜索`）；新建聊天 aria-label 写 `在该项目中新建聊天`（应为 `在项目中开始新聊天`）；菜单项编辑用铅笔、移除用垃圾桶且标红（官方菜单项编辑用 `gear-light-16`、移除用 `xmark-md-light-16` 非红色，确认弹窗主操作才用危险红按钮）。 | 严格对齐官方 `zh-CN` 语言包与 `bVeK` / `238473` / `972521` / `4948` 矢量图标（见第 3.6 & 3.7 节）。 |
| **P1** | **超过 30 天时间格式撑破 `4rem` 列** | [ProjectsIndexView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ProjectsIndexView.tsx#L166-L171) 输出 `2026/10/25`（~80px），溢出 `4rem`（64px）列宽。 | 官方 `148614#xs0e` 始终输出紧凑相对时间：`刚刚` / `N 分钟前` / `N 小时前` / `N 天前` / `N 周前` / `N 个月前` / `N 年前` / `-`。 |
| **P1** | **搜索框首次进入未自动聚焦 & 聚焦误加底色** | [ProjectsIndexView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ProjectsIndexView.tsx#L1091) 无 `autoFocus`；[ProjectsIndexView.css](file:///d:/Repos/codex-desktop-native/src/components/ProjectsIndexView.css#L95-L98) 聚焦加 `var(--bg-hover)` 底色，边框对比度偏低（`border-default`）。 | 官方 `PkPj` 初始无其他焦点元素时自动聚焦搜索框；`okCa variant="toolbar-compact"` 始终 `bg-transparent`，边框用高对比 `border-primary-outline`（浅色 16% / 深色 25%）。 |
| **P1** | **行右侧操作按钮在静息态被错淡化** | [ProjectsIndexView.css](file:///d:/Repos/codex-desktop-native/src/components/ProjectsIndexView.css#L394-L403) 将项目行操作按钮设成 `text-tertiary` + `opacity: 0.72` 且图标尺寸用 `14px/15px`。 | 官方 `4948#eS` 项目行 3 枚按钮均为 `h-8 w-8 rounded-lg text-secondary`（`opacity: 1`）、`16px` 图标；仅展开后的子聊天行操作按钮采用 `opacity-0 group-hover/thread-row:opacity-100`。 |

---

## 2. 官方 `26.1120.6357.0` 源码取证地图

| 来源路径 | 大小 / SHA-256 前缀 | 模块 / 符号锚点 | 职责 |
|---|---|---|---|
| `webview/assets/async/886197.c743fd93b0.js` | 683,621 B | `rg()`（offset `70304`）、`aX`、`boTK#VQ` | `/projects` 路由分发：无 `projectId` 查询串时渲染 `ProjectsIndexPage`（`4948#bAg1`）；带 `?projectId=<id>` 时渲染 `HomeComposerRoute`（ChatGPT 云端项目页）。**官方没有独立的本地项目详情子页 `/projects/:id`**。 |
| `webview/assets/async/4948.dbcd06d409.js` | 82,141 B / `bf53eecf1244...ff1bd2` | `bAg1` (`ts` `ProjectsIndexPage`, `tg`, `tj`, `tf`, `tx`, `tT`, `tk`, `tA`, `tM`, `tN`, `tK`, `eW`, `eF`, `eq`, `eS`, `eT`)、`pIbZ`、`yX0s`、`GEsy` | **项目总览页完整实现**：扁平 3 列网格、表头排序、悬停药丸与相邻发丝线隐藏、展开最近聊天、搜索强制展开、行内/菜单操作、加载骨架屏、空态与错误态。 |
| `webview/assets/async/107421.4f790b3047.js` | 38,492 B / `99b7bde87d67...26eec4` | `PkPj#Ql`、`DiyT#gX`、`DiyT#Tz` | 粘性页头容器：`contentWidth="extraWide"`（`1440px`）、`headerVariant="compact"`（`heading-lg`）、`headerPlacement="sticky"`、`expandSearchWhenWrapped={true}`、滚动底线。 |
| `webview/assets/async/149528.da61eacc10.js` | 72,482 B / `e7c16eb0d61e...719f87` | `okCa#s` | `variant="toolbar-compact"` 胶囊搜索框（`h-8 rounded-full border-primary-outline bg-transparent px-3 text-sm leading-5`）、实心圆叉清空按钮。 |
| `webview/assets/async/148614.0be48ab288.js` | 15,826 B | `xs0e#A` | 紧凑相对时间格式化组件（`<60s` → `刚刚`；否则 `{value} 分钟前/小时前/天前/周前/个月前/年前`）。 |
| `webview/assets/async/808476.483c932b93.js` | 381,077 B / `964d6b150fc0...f886e1` | `DFKq#a`、`C9vL#f`、`pki7#O/#W`、`TJs3#t`、`YYyu#E` | 项目标记选择器（图标/颜色/Emoji）、分段式项目名称输入框、源文件夹统一列表容器（含拖放、`主要` 徽标与 `设为主要`）、编辑本地项目弹窗。 |
| `webview/assets/async/876205.25f6a8ba0d.js` | 41,720 B / `f18472500a26...56b715` | `i3JJ#CreateProjectDialog` | 创建项目弹窗（含设备选择 `此电脑`/远程主机、分段名称+标记输入、源文件夹列表、`创建项目` 主按钮）。 |
| `webview/assets/async/443093.e5b7889515.js` | 27,587 B / `8a69f9a04061...827d6b` | `SLfQ#qt/#vP/#aK` | 批量归档聊天确认弹窗、移除本地/远程项目确认弹窗与撤销吐司合同。 |
| `webview/assets/async/163341.a0e14d03d9.js` | 1,203,154 B / `27e9ccae3768...e3a0e7` | `YswM`、`BVjn#J`、`fLU1#T`、`e7Oy#y`、`UklZ#H` | `+ 创建` 行为路由（`direct-local` / `direct-chatgpt` / `project-type-dialog`）、子聊天列表分页（`maxItems: 10`，`展开显示`）、项目中新建聊天入口。 |
| `webview/assets/async/192656.85ba1da89d.js` | 255,065 B / `b5e8478889ec...afaef1` | `IYxB#SymbolBrowser`、`qlvd` | 标记选择器弹出层内容（图标网格 + 颜色色块 + Emoji 分类与搜索）。 |
| `webview/assets/async/976185.d6427dfaa7.js` | — | `WHqL` (`OS`/`eP`/`K4`) | `project-appearances` 数据 Schema：30 个官方图标 ID + 8 色枚举 + `{ color, marker: { kind: "icon", icon } \| { kind: "emoji", emoji } }`。 |
| `webview/assets/async/03cab96bc3b0.css` | 34,866 B / `1f355abfbcde...0d6914` | `.shell-yWQKe6` / `.headerRow-4OaZM9` / `.toolbar-wpnXAF` / `.search-gLCdCn` | 粘性页头、自适应折行与窄窗搜索展开完整 CSS 规则。 |
| `webview/assets/async/4ff0598cbb79.css` | 1,504,867 B / `0e7eba62b39b...92e875` | `:root`、`@layer theme`、`--text-*`、`--control-*`、`--app-color-*` | 官方明/暗双主题色值、字号、圆角、控件尺寸精确数值。 |
| `webview/assets/async/11e3c10d5807.css` | 105,789 B / `aaa99c36caf6...adff1b` | `.Button-BZrLNX`、`[data-size=lg]`、`[data-pill]` | `+ 创建` 主按钮精确高度、内边距、图标尺寸与交互态。 |
| `app.asar:.vite/build/early-bootstrap-916-47f4a741fd176386.js` | 4,656,889 B | `XH` (`projectPresentation`)、`eA2` (`project/*`)、`setAppearance` | 主进程持久化契约：`pinned-project-ids`、`project-appearances`、`local-projects`、`project/list\|create\|update\|delete\|move`。 |

---

## 3. 官方 `ProjectsIndexPage` 逐像素视觉规格（明/暗双主题）

### 3.1 精确颜色与设计 Token（来自 `4ff0598cbb79.css`）

| 语义用途 | 官方 Token / Class | 浅色模式（Light） | 深色模式（Dark） | 本仓 CSS 映射建议 |
|---|---|---|---|---|
| 页面背景 / 粘性页头底色 | `bg-surface` (`--app-color-background-surface`) | `#ffffff` | `#181818`（`--gray-fixed-900`） | 使用 `var(--bg-main)`（严禁 `var(--bg-primary)` `#212121`！） |
| 主文字（标题、项目名、聊天标题） | `text-default` (`--app-color-text-foreground`) | `#1a1c1f` | `#dfdfdf`（`--gray-fixed-150`） | 浅 `#1a1c1f` / 深 `#dfdfdf`（或 `var(--text-primary)` 校准） |
| 次文字（更新时间、副标题、操作图标静息色） | `text-secondary` (`--app-color-text-foreground-secondary`) | `color-mix(in oklab, #1a1c1f 70%, transparent)`（~`rgba(26,28,31,0.70)`） | `color-mix(in oklab, #ffffff 70%, transparent)`（~`rgba(255,255,255,0.70)`） | 浅 `rgba(26,28,31,0.70)` / 深 `rgba(255,255,255,0.70)` |
| 弱文字（表头列名、搜索占位符、空态说明） | `text-tertiary` / `text-codex-description` | `rgba(26,28,31,0.50)` | `rgba(255,255,255,0.50)` | 浅 `rgba(26,28,31,0.50)` / 深 `rgba(255,255,255,0.50)` |
| 表头底线 & 滚动页头底线 | `border-subtle` (`--app-color-border-light`) | `rgba(26,28,31,0.05)` | `rgba(255,255,255,0.04)` | 浅 `rgba(26,28,31,0.06)` / 深 `rgba(255,255,255,0.05)` |
| 项目行底线 | `border-default` (`--app-color-border`) | `rgba(26,28,31,0.08)` | `rgba(255,255,255,0.08)` | 浅 `rgba(26,28,31,0.08)` / 深 `rgba(255,255,255,0.08)` |
| 搜索框轮廓边框 | `border-primary-outline` | `rgba(26,28,31,0.16)`（hover `0.20`） | `rgba(255,255,255,0.25)`（hover `0.30`） | 必须高于 `border-default`，确保暗色下清晰可见 |
| 行悬停圆角底 & 幽灵图标按钮悬停底 | `bg-secondary-ghost-hover` | `rgba(26,28,31,0.08)` | `rgba(255,255,255,0.12)` | **修复 `--bg-active` 缺失！** 统一定义页面局部 token `--projects-ghost-hover` |
| 幽灵图标按钮按下/菜单展开底 | `bg-secondary-ghost-active` | `rgba(26,28,31,0.12)` | `rgba(255,255,255,0.16)` | 用于 `:active` 与 `[aria-expanded="true"]` / `[data-state="open"]` |
| 主按钮 `+ 创建` / `+ 新建项目` | `NDKF color="primary" variant="solid"` | 背景 `#0d0d0d` / 文字 `#ffffff`（hover `opacity: 0.88`） | 背景 `#ffffff` / 文字 `#0d0d0d`（hover `opacity: 0.88`） | 使用 `var(--composer-action-bg)` / `var(--composer-action-fg)` |
| 弹窗输入框 & 源文件夹容器底色 | `bg-primary-soft` | `#ededed` / `#f3f3f3` | `rgba(255,255,255,0.06)` | 弹窗背景：浅 `#ffffff` / 深 `#212121`（`--bg-primary`），边框 `var(--border-default)` |
| 危险软按钮（`移除本地项目` / 确认删除） | `bg-danger-soft-alpha` + `text-danger-soft-alpha` | 背景 `rgba(224,46,42,0.10)` / hover `0.16` / 文字 `#dc2626` | 背景 `rgba(248,113,113,0.14)` / hover `0.22` / 文字 `#f87171` | 仅用于弹窗底部危险操作按钮，不用于 `...` 菜单项 |

### 3.2 页面骨架与粘性页头（`PkPj#Ql` + `DiyT#gX` + `03cab96bc3b0.css`）

```text
┌─ .projects-page-view (flex-1 min-h-0 overflow-y-auto overflow-x-hidden bg-surface) ────────────────┐
│                                                                                                     │
│ ┌─ .projects-page-header (position:sticky; top:-16px; z-index:30; padding-top:16px;                 │
│ │                         border-bottom:1px solid transparent; [data-scrolled]: border-subtle) ────┐│
│ │ ┌─ .projects-page-header-inner (max-width:1440px; mx-auto; px:24px; >=1024px: px:48px;           ││
│ │ │                               display:flex; flex-wrap:wrap; column-gap:16px) ─────────────────┐││
│ │ │  [.projects-title-col: min-h:60px; py:12px; flex:999 1 max-content]                           │││
│ │ │    <h1 "项目">  (24px / weight 500 / line-height 1.2 / min-h:36px / flex items-center)        │││
│ │ │    (仅0项目空态显示副标题: 14px / leading 24px / text-secondary / gap:4px)                    │││
│ │ │                                                                                               │││
│ │ │  [.projects-actions-col: min-h:60px; py:12px; flex:1 1 max-content; items-center]             │││
│ │ │   (仅非空态显示 .projects-toolbar: flex items-center justify-end gap:12px; width:100%)        │││
│ │ │    ┌──────────────────────────────┐   ┌──────────┐                                            │││
│ │ │    │ 🔍 搜索项目               (×)│   │ +  创建  │                                            │││
│ │ │    └──────────────────────────────┘   └──────────┘                                            │││
│ │ │    basis:240px; flex-grow:1(折行时铺满) h:32px; px:16px; radius:9999px;                        │││
│ │ │    h:32px; radius:9999px; px:12px;     gap:6px; icon:16px; font:14px/400                      │││
│ │ │    border:1px border-primary-outline                                                          │││
│ │ └───────────────────────────────────────────────────────────────────────────────────────────────┘││
│ └──────────────────────────────────────────────────────────────────────────────────────────────────┘│
│                                                                                                     │
│ ┌─ .projects-page-body (max-width:1440px; mx-auto; px:24px; >=1024px: px:48px; pb:56px; flex:1) ───┐│
│ │  ┌─ .projects-table-bleed (-mx-5 px-5 overflow-visible; 防止 -12px 悬停胶囊被裁切) ─────────────┐││
│ │  │  [表头 data-projects-header: min-h:40px; py:8px; border-b:1px border-subtle]                 │││
│ │  │    名称                                                  更新时间 ↓                           │││
│ │  │  ──────────────────────────────────────────────────────────────────────────────────────────  │││
│ │  │  [项目行 wrapper: border-b:1px border-default; 悬停其本身或下一行时 border-b:transparent]    │││
│ │  │  [data-project-row: min-h:70px; py:8px; grid: minmax(0,1fr) 4rem 8rem; col-gap:16px]         │││
│ │  │    [28×28 标记按钮]  项目名称   (悬停/展开才显 16px ∨)      9 天前       [···] [📌] [📝]       │││
│ │  │    [展开子聊天区 pb:12px]                                                                    │││
│ │  │      [h:36px; grid: minmax(0,1fr) 4rem 8rem; col-gap:16px; Hover 显右侧 3 键]                │││
│ │  │      [28×28 状态点]  聊天标题                               1 分钟前     [···] [📌] [ › ]     │││
│ │  │      [展开显示] (ms:40px; mt:4px; h:28px; text-sm 12px/text-secondary)                       │││
│ │  └──────────────────────────────────────────────────────────────────────────────────────────────┘││
│ └──────────────────────────────────────────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 3.3 关键像素测量清单（目标偏差 ≤ 1px）

| 元素 | 官方 Class / Token (`4948` / `107421` / `149528` / `11e3c10d5807`) | 精确计算像素值 |
|---|---|---|
| 内容最大宽 | `contentWidth="extraWide"` → `max-w-[1440px]` | `1440px`（水平居中 `margin: 0 auto`） |
| 页面左右留白 | `px-6 lg:px-12` | `< 1024px`: `24px`；`>= 1024px`: `48px`（窄窗 `<= 680px` 保持 `24px`，不另缩） |
| 粘性页头 top / paddingTop | `padding-top: 16px; position: sticky; top: -16px` | 静止顶部余白 `16px`，滚动吸顶时零缝隙贴顶并亮起 `1px border-subtle` 底线 |
| 页头标题与操作栏行高 | `.title-x3JvHx` / `.actions-hHaS5d`: `min-h-15 py-3` | `min-height: 60px`，`padding-block: 12px` |
| 主标题 `项目` | `heading-lg` + `flex min-h-9 items-center` | `font-size: 24px`、`font-weight: 500`、`line-height: 1.2`、`min-height: 36px` |
| 副标题（仅 0 项目空态） | `text-base leading-6 text-secondary` | `font-size: 14px`、`line-height: 24px`、`font-weight: 400` |
| 搜索框（`okCa toolbar-compact`） | `h-8 rounded-full border border-primary-outline bg-transparent px-3 gap-2` | 高 `32px`、圆角 `9999px`、内边距 `0 12px`、图标 `16px`、输入文字 `12px / 20px`；宽窗 `flex: 0 1 240px`（`width: 240px`），换行后 `flex-grow: 1` 铺满可用宽 |
| `+ 创建` 按钮（`NDKF size="lg" iconSize="sm" pill`） | `--control-size-md: 2rem`、`--control-gutter-md * 1.33`、`--button-gap-lg` | 高 `32px`、左右内边距 `16px`、圆角 `9999px`、间距 `6px`、图标 `16×16px`、字号 `14px`、`font-weight: 400` |
| 列表 3 列网格（宽/中窗） | `grid-cols-[minmax(0,1fr)_4rem_8rem] gap-x-4` | 第 1 列 `minmax(0,1fr)`，第 2 列 `64px`，第 3 列 `128px`，列间距 `16px` |
| 列表 2 列网格（窄窗 `<= 680px`） | `max-[680px]:grid-cols-[minmax(0,1fr)_auto]` | 隐藏 `更新时间` 列、隐藏项目行快捷 `置顶` 与 `新建聊天` 按钮（仅保留 `...` 菜单） |
| 表头行（`data-projects-header`） | `min-h-10 items-center border-b border-subtle px-0 py-2 text-xs leading-[18px] text-tertiary` | 最小高 `40px`、上下内边距 `8px`、字号 `11px`、行高 `18px`、字重 `400`；当前排序列文字升为 `text-default` |
| 项目行（`data-project-row`） | `min-h-[70px] items-center px-0 py-2 text-base` | 最小高 `70px`、上下内边距 `8px`、字号 `14px`、字重 `400` |
| 行首图标容器 | `flex size-7 shrink-0 items-center justify-center` + `gap-3` | `28×28px` 容器（内嵌 `28×28px` 标记按钮，图标 `16×16px`），与项目名间距 `12px` |
| 项目名 + 尾部展开箭头 | `flex min-w-0 items-center gap-3` | 名称 `truncate text-default`（14px/400）；与右侧 `chevron-down` 间距 `12px`；箭头 `16×16px`，未展开 `-rotate-90` + `opacity-0`（行悬停/聚焦显 `opacity-100`），展开 `rotate-0 opacity-100` |
| 行悬停外扩胶囊 + 无缝隐藏发丝线 | `before:-inset-x-3 before:inset-y-0 before:rounded-lg before:bg-secondary-ghost-hover` + `after:-top-px after:-inset-x-3 after:h-px after:bg-surface` | 左右各外扩 `12px`、圆角 `10px`（`--radius-lg-base: 0.625rem`）；悬停某行时：上一行/表头底线变透明、自身未展开时底线变透明、`::after` 盖住顶缘 1px 线头 |
| 项目行右侧 3 枚图标按钮（`eS`） | `h-8 w-8 shrink-0 rounded-lg !p-1`、`gap-1` | 每枚 `32×32px`、圆角 `10px`（`rounded-lg`）、间距 `4px`、图标 `16×16px`、`text-secondary` 静息态、`opacity: 1`；hover/focus/open 时 `bg-secondary-ghost-hover` + `text-default` |
| 展开子聊天区容器 | `pb-3`（`12px`） | 无独立底色卡片、直接贴在项目行下方共用同一个 3 列网格 |
| 展开子聊天行（`tA`） | `h-9 items-center text-base leading-9` + 同款 `before:-inset-x-3 before:inset-y-0 before:rounded-lg` | 固定高 `36px`、字号 `14px`、行高 `36px`；行首 `28×28px` 状态指示器严格垂直对齐父项目 `28×28px` 图标，右侧 3 按钮默认 `opacity-0`、悬停/聚焦/菜单打开时 `opacity-100` |
| 展开子聊天空态 | `py-1 pe-2 ps-10 text-base text-secondary` | 左缩进 `40px`（=`28px + 12px`，精准对齐父项目名称首字！）、字号 `14px`、文案 `暂无聊天` |
| 分页按钮（`展开显示`） | `ms-10 mt-1 h-7 text-sm` | 左缩进 `40px`、上距 `4px`、高 `28px`、字号 `12px`、`text-secondary`、hover `text-default` + `bg-secondary-ghost-hover` |
| 加载骨架屏（`eF` / `eq`） | 4 行，`min-h-[70px] py-2 border-b border-default` | 名称骨架条 `max-w-64`（`256px`，宽 52%~88%），时间骨架条 `max-w-20`（`80px`，宽 64%~92%，`<=680px` 隐藏），`role="status" aria-live="polite"` |

### 3.4 紧凑相对时间格式合同（`148614#xs0e` + `wham.formattedRelativeDateTime.*`）

官方时间列固定 `4rem`（64px），**严禁输出 `2026/10/25` 等绝对日期字符串**。必须严格按官方 `xs0e` 逻辑输出：

| 条件（`diffMs = now - effectiveMs`） | 官方 zh-CN 输出 |
|---|---|
| `modifiedAt == null \|\| <= 0` | `-`（`projectsIndex.modified.never`） |
| `diffMs < 60_000`（含轻度时钟超前 `< 0` 时兜底 `刚刚`） | `刚刚`（`wham.formattedRelativeDateTime.justNow`） |
| `< 60 分钟` | `{m} 分钟前`（`compactMinutesAgo`） |
| `< 24 小时` | `{h} 小时前`（`compactHoursAgo`） |
| `1 ~ 6 天` | `{d} 天前`（`compactDaysAgo`） |
| `7 ~ 29 天`（按周取整 `floor(days / 7)`，1~4 周） | `{w} 周前`（`compactWeeksAgo`） |
| `30 ~ 364 天`（`max(1, floor(days / 30))`，1~11 个月） | `{mo} 个月前`（`compactMonthsAgo`） |
| `>= 365 天`（`floor(days / 365)`） | `{y} 年前`（`compactYearsAgo`） |

> 注：同时保留对秒/毫秒时间戳的自动归一（`value > 1e12 ? value : value * 1000`），有效更新时间取 `max(project.updatedAt, ...projectThreads.map(t => t.updatedAt || t.createdAt))`。

### 3.5 官方 zh-CN 文案对照表（100% 取自官方语言包 `4f006d52a0676d42`）

| 控件 / 场景 | 官方 Key | 官方 `zh-CN` 精确文本 | 本仓现状与修订 |
|---|---|---|---|
| 页面主标题 | `projectsIndex.title` | `项目` | 一致 |
| 粘性页头主按钮 | `projectsIndex.newProject` | `创建` | 一致（按钮配 `+` 图标） |
| 0 项目空态居中按钮 | `projectsIndex.empty.newProject` | `新建项目` | **移至正文居中，空态隐藏页头按钮** |
| 0 项目空态副标题 | `projectsIndex.empty.subtitle` | `创建项目以整理聊天，并授予 Codex 访问权限，以访问你电脑上的文件夹。`（官方 Work 模式主语为 `ChatGPT`，本仓 Codex 模式保持 `Codex`） | 仅放页头副标题，**删去正文重复段落** |
| 搜索占位 & 标签 | `projectsIndex.search.placeholder` | `搜索项目` | 一致 |
| 清空搜索按钮 aria-label | `skills.pageSearchInput.clear` | `清空搜索` | **由 `清除搜索` 改为 `清空搜索`** |
| 表头：名称列 | `projectsIndex.column.name` | `名称` | 一致 |
| 表头：更新时间列 | `projectsIndex.column.modified` | `更新时间` | **由 `已更新` 改为 `更新时间`！** |
| 展开/折叠按钮 aria-label | `projectsIndex.toggleProject` | `展开/折叠项目` | 一致 |
| 行首标记按钮 aria-label | `codex.projectAppearance.trigger.aria_label` | `更改 {projectName} 的标记` | **新增** |
| 项目操作 `...` aria-label | `projectsIndex.projectActions` | `项目操作` | 一致 |
| 项目菜单：新建聊天 | `sidebarElectron.newThread` | `新建聊天` | 保留 |
| 项目菜单：置顶 / 取消置顶 | `sidebarElectron.pinProjectShort` / `unpinProjectShort` | `置顶` / `取消置顶` | 保留 |
| 项目菜单：编辑项目 | `projectsIndex.editProject` | `编辑项目` | 保留 |
| 项目菜单：归档聊天 | `projectsIndex.archiveProjectThreads` | `归档聊天` | 保留 |
| 项目菜单：移除项目 | `projectsIndex.removeProject.menuItem.local` | `移除项目` | 保留（**删除 `打开目录` / `上移` / `下移`**） |
| 行快捷按钮：置顶 / 取消置顶 | `projectsIndex.pinProject` / `unpinProject` | `置顶项目` / `取消置顶项目` | 一致 |
| 行快捷按钮：开始新聊天 | `projectsIndex.startProjectChat` | `在项目中开始新聊天` | **由 `在该项目中新建聊天` 改为 `在项目中开始新聊天`** |
| 展开区 aria-label | `projectsIndex.recentChats.ariaLabel` | `{projectName} 中最近的聊天` | 一致 |
| 展开区无聊天 | `projectsIndex.recentChats.empty` | `暂无聊天` | 一致 |
| 子聊天分页按钮 | `sidebarElectron.showMore` | `展开显示` | 保持 `展开显示`（官方 Codex 侧栏/表分页实证文案） |
| 子聊天打开按钮 aria-label | `projectsIndex.openThread` | `打开聊天` | 一致 |
| 加载态 sr-only | `projectsIndex.loading` | `正在加载项目` | **补充 `sr-only` 文案** |
| 搜索 0 命中 | `projectsIndex.empty` | `没有项目` | **由 `没有匹配的项目 + 副文案` 改为官方单行 `没有项目`** |
| 加载错误态 | `projectsIndex.chatGpt.loadError` / `retry` | `无法加载项目` / `重试` | **替换 4 列旧回退表** |
| 创建项目弹窗标题 / 提交 | `projectSetup.createProject.title` / `submit` | `创建项目` / `创建项目` | **标题由 `新建项目` 改为 `创建项目`** |
| 编辑项目弹窗标题 / 提交 | `projectSetup.editLocalProject.title` / `submit` | `编辑项目` / `保存` | 一致 |
| 弹窗内名称占位 / sr-only | `projectSetup.projectNameInput.namePlaceholder` | `项目名称`（sr-only 标签 `名称`） | **去除可见「名称」标签，改为分段输入** |
| 源文件夹区标题 / 空态 / 添加 | `sourceFoldersLabel` / `sourcesEmptyCodex` / `addSource` | `源文件夹` / `添加 Codex 可读取和编辑的文件夹` / `添加文件夹` | **新增 `h-24` 空态按钮，删除手动路径输入框** |
| 主目录徽标 / 提示 / 设为主要 | `primarySource` / `primarySourceCodexTooltip` / `makeSourcePrimary` | `主要` / `Codex 会在主文件夹中查找 AGENTS.md、config.toml 和技能文件` / `设为主要` | **仅 `roots.length > 1` 时显示 `主要` 徽标与悬停 `设为主要`** |
| 编辑弹窗底部移除 | `projectSetup.editLocalProject.remove.button.label` | `移除本地项目` | 一致 |
| 弹窗右上关闭 aria-label | `codex.dialog.closeButton` | `关闭对话框` | **新增右上角 `×` 关闭按钮** |

### 3.6 官方精确图标映射表（全部 `16×16` 线性图标，除标明外）

| 位置 | 官方模块 & 名称 | 尺寸与旋转/样式 | 替换本仓当前图标 |
|---|---|---|---|
| `+ 创建` / `+ 新建项目` 按钮 | `bVeK.D_h` (`plus-md-light-16`) | `16×16` | 当前 `PlusIcon size={14}` → 改为 `16` |
| 搜索框放大镜 | `bVeK.QmT` (`magnifying-glass-lg-light-16`) | `16×16`，`text-secondary` | 当前 `SearchIcon size={14}` → 改为 `16` |
| 搜索框清空按钮 | `bVeK.YwO` (`xmark-circle-fill-regular-16`) | `16×16`，实心圆叉，`text-secondary hover:text-default` | 当前细叉 `CloseIcon size={12}` → 替换为 `xmark-circle-fill-regular-16` |
| 表头排序指示器 | `bVeK.npO` (`UrER` `arrow-up-md-light-16`) | `16×16`，升序 `0deg`，降序 `rotate(180deg)`，过渡 `150ms cubic-bezier(0.4, 0, 0.2, 1)` | **当前 `ChevronUpIcon size={12}` → 必须替换为 `arrow-up-md-light-16`（`↑`/`↓` 直线箭头）！** |
| 项目默认图标（折/展） | `bVeK.efV` (`folder-light-16`) / `bVeK.ODC` (`folder-open-light-16`) | `16×16`，嵌套在 `28×28` 标记按钮内 | 若已自定义 `project-appearances`，渲染自定义图标+颜色或 Emoji |
| 项目名右侧展开箭头 | `qTvt.K` (`chevron-down-md-light-16`) | `16×16`，折叠 `-rotate-90 opacity-0`，展开 `rotate-0 opacity-100`，行 hover/focus 显 `opacity-100` | 当前 `ChevronDownIcon size={14}` → 改为 `16`，去掉多余灰色按钮背景盒 |
| 项目/聊天 `...` 菜单触发 | `fYjx.P` (`ellipsis-horizontal-light-16`) | `16×16` | 当前 `15` → 改为 `16` |
| 置顶（未置顶 / 已置顶） | `Ojs0.F` (`pin-light-16`) / `Mrgk.E` (`pin-fill-light-16`) | `16×16` | 当前 `14` → 改为 `16` |
| 行快捷「开始新聊天」 | `Y8C6.f` (`square-and-pencil-light-16`) | `16×16` | 当前 `14` → 改为 `16` |
| 菜单项：编辑项目 | `bVeK.dqq` (`ZOYk` `gear-light-16`) | `16×16` | 当前 `PencilIcon` → 改为齿轮 `gear-light-16` |
| 菜单项：归档聊天 | `bVeK.kaj` (`tuXZ` `archive-light-16`) | `16×16` | 保持归档盒图标（`16×16`） |
| 菜单项：移除项目 | `bVeK.Gmf` (`i1uX` `xmark-md-light-16`) | `16×16`（非红色） | 当前红色 `TrashIcon` → 改为中性 `xmark-md-light-16` |
| 展开子聊天「打开聊天」 | `yX0s.q` (`chevron-right-lg-light-16`) | `16×16` | **当前 `ArrowRightIcon size={14}` → 替换为 `chevron-right-lg-light-16`（`›`）！** |

---

## 4. 完整功能与交互合同

### 4.1 项目列表交互状态机

1. **单击项目行**：
   - 前置：`event.detail <= 1` 且点击目标不在交互控件内（`button, a, input, textarea, select, [role="button"]`）且未处于搜索强制展开态（`!searchExpanded`）。
   - 动作：切换该 `project.id` 的展开/折叠状态（`expandedProjects`）。**绝不改变全局 `activeWorkspace` 或导航离开 `/projects`**。
2. **双击项目行**：
   - 前置：点击目标不在交互控件内。
   - 动作：调用 `handleStartChatInProject(project)` 在该项目中开启新聊天（`4948#tT:1468-1470`）。
3. **点击行首 `28×28` 标记按钮 (`DFKq`)**：
   - 必须 `e.stopPropagation()`，绝不触发展开/折叠或双击新建聊天。
   - 弹出 **ProjectAppearancePopover**（见 4.2 节），支持实时切换图标、颜色、Emoji 或清除恢复默认，选择后立即持久化并刷新侧栏与列表。
4. **排序（表头 `名称` / `更新时间`）**：
   - 初始排序：`column: "modified"`, `direction: "descending"`。
   - 切到不同列：`name` 默认 `ascending`，`modified` 默认 `descending`；点击当前列反转方向。
   - 比较器：`modified` 按 `effectiveUpdated` 比较，相等按 `Intl.Collator(undefined, { sensitivity: "base" }).compare(a.name, b.name) || a.id.localeCompare(b.id)`，整体乘以方向符号（与官方 `4948:1004-1010` 完全一致）。
   - 排序为纯视图投影，**绝不写入持久化顺序、绝不因置顶状态改变列表顺序**。
5. **搜索（`#projects-index-search`）**：
   - 首次进入 `/projects`（无其他焦点控件时）`autoFocus`；非空时显示实心圆叉 `清空搜索` 按钮，点击清空并回焦输入框；按 `Escape`（非 IME 组合态）清空搜索。
   - 命中规则（大小写不敏感、`trim()`）：项目名称、任一根目录路径、或该项目下任一非 `projectless` 聊天的 `name || preview`（仅匹配标题/预览，不跨项目污染）。
   - 若某项目有命中的聊天（`matchingThreads.length > 0`），自动强制展开并**仅展示命中的聊天**，同时隐藏该行的手动展开箭头（`searchExpanded ? null : toggleBtn`）；清空搜索后恢复清空前的手动展开集合。
   - 仅命中项目名或根目录路径时，**不**强制展开。
6. **项目 `...` 操作菜单（`4948#tK`）**：
   - 严格 5 项、无分割线、无自造项：
     1. `新建聊天`（无根目录时禁用）
     2. `置顶` / `取消置顶`（复用共享 `pinned-project-ids` 持久化）
     3. `编辑项目`（打开统一 `ProjectEditDialog`，模式为 edit）
     4. `归档聊天`（该项目无可归档聊天时禁用；点击弹出 `ProjectBulkArchiveDialog`，冻结确认瞬间成员列表，复用单聊归档与逆序置顶撤销）
     5. `移除项目`（弹出 `ProjectRemoveDialog`，确认后调用 `project/delete`，自动取消置顶、刷新列表与侧栏）
7. **展开子聊天列表（`tA` / `tk`）**：
   - 默认每页 10 条（`PROJECT_CHAT_PAGE_SIZE = 10`），按最近活跃时间降序排列；若当前活跃会话 `currentThreadId` 在 10 条之后则强制附显；若仅剩 1 条隐藏项直接显示不挂按钮；点击 `展开显示` 每次追加 10 条；最后一批按钮消失且焦点在按钮上时，将焦点归还 `.project-expanded-threads`（满足 PS14）。
   - 子聊天行点击任意非交互区或点击右侧 `›`（`打开聊天`）均进入该聊天；右侧 `...`（`聊天操作`）提供 `置顶聊天/取消置顶聊天`、`重命名聊天`、`复制深层链接`、`复制工作目录`、`归档聊天`（运行中聊天弹出 `ProjectArchiveDialog` 二次确认）。

### 4.2 官方项目标记选择器 (`DFKq` + `WHqL` + `H2L8`) 精确契约

- **持久化键**：`.codex-global-state.json` 顶层键 **`project-appearances`**（与官方 `early-bootstrap.js:93874` 及 `WHqL` 100% 一致），值类型为 `Record<string, ProjectAppearance>`：
  ```ts
  export type ProjectAppearanceColor = "black" | "blue" | "green" | "orange" | "pink" | "purple" | "red" | "yellow";
  export type ProjectAppearanceMarker =
    | { kind: "icon"; icon: ProjectAppearanceIconId }
    | { kind: "emoji"; emoji: string };
  export interface ProjectAppearance {
    color: ProjectAppearanceColor;
    marker: ProjectAppearanceMarker;
  }
  ```
- **8 种官方精确颜色值 (`49792#H2L8`)**：
  | Color Key | zh-CN 标签 | Light 色值 | Dark 色值 |
  |---|---|---|---|
  | `black` | `默认` | `var(--text-secondary)` / `currentColor` | `var(--text-secondary)` / `currentColor` |
  | `orange` | `橙色` | `#fb6a22` | `#ff8549` |
  | `yellow` | `黄色` | `#ffc300` | `#ffd240` |
  | `green` | `绿色` | `#04b84c` | `#40c977` |
  | `blue` | `蓝色` | `#0285ff` | `#339cff` |
  | `purple` | `紫色` | `#924ff7` | `#ad7bf9` |
  | `pink` | `粉色` | `#ff66ad` | `#ff8cc1` |
  | `red` | `红色` | `#fa423e` | `#ff6764` |
- **30 个官方图标 ID (`976185#WHqL.K4`)**：
  `folder`, `currency-dollar`, `book`, `graduation-cap`, `edit`, `writing`, `function`, `terminal`, `music`, `popcorn`, `customize`, `palette`, `stethoscope`, `health`, `lotus`, `suitcase`, `bar-chart`, `kettlebell`, `dumbbell`, `logs`, `scale`, `desk-globe`, `plane`, `globe`, `wrench`, `paw`, `flask`, `brain`, `heart`, `plant`。
- **弹出层交互**：
  - 顶部两分页签：**`图标`** / **`表情符号`**（配轻量搜索框筛选图标名/关键词或常用 Emoji）；
  - `图标` 页签顶部为 **8 色圆点色板**（选色即时更新预览与持久化），下方为 **6 列 × 5 行（30 枚）图标网格**（每格 `32×32px rounded-lg`，选中态带 `bg-secondary-ghost-hover` + 聚焦环）；
  - 存在自定义外观时底部/右上提供 **`重置为默认`**（`onClear` 写入 `null` 删除该 `projectId` 键，恢复默认文件夹图标）；
  - `Escape` 或点击外部关闭弹出层并归还焦点到触发按钮；
  - 后端新增两个轻量 Tauri 命令（读写 `.codex-global-state.json` 中 `project-appearances`）：
    - `project_appearances_get` → `Record<string, ProjectAppearance>`（同步放入启动/元信息下发，供 `ProjectsIndexView` 与 `CodexSidebar` 共享）
    - `project_set_appearance(projectId, legacyProjectId?, appearance: ProjectAppearance | null)` → `Record<string, ProjectAppearance>`。

### 4.3 统一创建 / 编辑本地项目弹窗 (`876205#i3JJ` + `808476#pki7` + `TJs3` + `YYyu`)

**彻底废除 [ProjectsIndexView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ProjectsIndexView.tsx#L1130-L1278) 中的内联新建 `<dialog>` 与手动路径文本框**，由 `ProjectEditDialog.tsx` 统一承载创建（`mode="create"`）与编辑（`mode="edit"`）：

1. **外壳与标题**：
   - 原生 `<dialog>`（居中，宽 `min(480px, calc(100vw - 32px))`，圆角 `16px`，padding `24px`，背景 `var(--bg-primary)` 暗 `#212121` / 亮 `#ffffff`，边框 `1px solid var(--border-default)`，遮罩 `rgba(0,0,0,0.5)`）。
   - 标题行：左侧 `创建项目`（create）或 `编辑项目`（edit）（`18px / 600`），右上角 `32×32` 幽灵圆角 `×` 关闭按钮（`aria-label="关闭对话框"`）。
2. **分段式项目名称输入 (`808476#TJs3` + `zLIa#pd variant="segmented"`)**：
   - 无可见「名称」标签（使用 `sr-only` `<label>`）。
   - 容器：`h-10`（`40px`）、`rounded-xl`（`12px`）、`border border-default bg-primary-soft`、聚焦时 `border-ring`。
   - 左侧集成 `ProjectAppearancePicker` 触发按钮（`40×40px` 右侧无硬线或细分隔，点击选图标/颜色/Emoji；创建模式暂存草稿 `draftAppearance`，创建成功后写入 `project-appearances`；编辑模式可直接保存）。
   - 右侧无边框 `<input placeholder="项目名称" autoFocus />`，中文 IME 组合态安全保护（组合态 Enter/Escape 不误提交/不误关闭）。
3. **源文件夹区 (`808476#YYyu`)**：
   - 标题行：左侧 `源文件夹`（`14px / 500`）；创建模式右侧展示诚实的设备指示器 **`此电脑`**（若未连接任何远程 SSH/WSL 主机，远程选项按官方 `876205` 置灰禁用并标注 `未连接任何远程主机`，**绝不假造远程目录浏览器**）。
   - 统一圆角列表容器：`rounded-lg border border-default bg-primary-soft divide-y divide-border overflow-y-auto max-h-[360px]`；外部拖入文件夹悬停时切换 `border-dashed border-ring`！
   - **0 个文件夹态**：容器内渲染单枚全宽 **`h-24`（96px）居中点击区**，显示文件夹+加号图标与文案 **`添加 Codex 可读取和编辑的文件夹`**，点击调用原生多选目录对话框 `pick_project_source_folders`（自动以首个目录 basename 预填未手写的项目名）；支持直接拖放本地目录进入。
   - **≥ 1 个文件夹态**：
     - 每个目录占一行 `h-12 px-3 flex items-center gap-2 text-sm`：`FolderIcon (16px)` + 目录名（`title={fullPath}`，截断）+
       - 当且仅当 `roots.length > 1` 且 `index === 0`：显示静态描边徽标 **`主要`**（`h-7 rounded-lg border border-default px-2.5 text-sm font-medium text-secondary`，`title="Codex 会在主文件夹中查找 AGENTS.md、config.toml 和技能文件"`）；
       - 当 `index > 0`：行悬停/聚焦显示次级按钮 **`设为主要`**（点击置顶为 `roots[0]`）；
       - 右侧 `×` 移除按钮（`aria-label="移除 {name}"`）。
     - 容器最底行固定为全宽 **`h-12 px-3 flex items-center gap-2 text-sm`** 按钮 **`+ 添加文件夹`**（hover `bg-secondary-ghost-hover`）。
   - **删除手动输入路径文本框**：彻底移除 `draftManualRoot` 与 `"或输入本地目录路径后回车"`。
4. **底部操作栏**：
   - 编辑模式：左侧 `移除本地项目`（红软按钮 `danger`），右侧 `取消`（幽灵按钮）+ `保存`（主色实心胶囊/圆角按钮）。
   - 创建模式：右侧 `取消` + `创建项目`（单飞提交锁 `createPendingRef` 防止双击重复创建，失败保留全部输入允许重试，提交中按 `Escape` 不清空表单）。

### 4.4 诚实的能力边界与置灰策略（严格禁止造轮子）

| 官方 `26.1120.6357.0` 能力 | 本仓当前宿主支持情况 | 严格合规策略 |
|---|---|---|
| 本地项目 CRUD (`project/list\|read\|create\|update\|delete\|move`) | **100% 真实支持**（`codex-cli 0.165.0`） | 完整复刻官方交互与状态机 |
| 项目置顶 (`pinned-project-ids`) | **100% 真实支持**（`state.rs`） | 保持共享持久化，列表排序独立 |
| 项目图标/颜色/Emoji (`project-appearances`) | **本仓可 100% 真实落地**（读写官方同键 `.codex-global-state.json`） | 在本次 P07 完整实现并在列表/弹窗/侧栏同步 |
| 批量归档项目聊天 & 单聊归档/重命名/置顶 | **100% 真实支持** | 保持冻结集合确认、逆序置顶撤销与状态同步 |
| ChatGPT 云端项目（`kind: "cloud"`，`/backend-api/gizmos/*` 搜索/创建/设置） | **不在 Codex Local 模式激活**（官方 `4948:915` 在 Codex 模式默认 `eo = false`，不展示云端项目） | **不渲染假云端项目、不伪造云端搜索或项目类型弹窗**；点击 `+ 创建` 按官方 `direct-local` 直达创建本地项目弹窗 |
| 远程主机 SSH/WSL 项目（`kind: "remote"`，依赖 P06 连接能力） | **P06 尚未落地已连接远程主机** | 创建弹窗中设备切换默认 `此电脑`，若展示设备下拉则远程项按官方 `876205` **置灰禁用**并显示官方文案 `未连接任何远程主机` |
| 已锁定的聊天行（`lockedChats.title`，Statsig `2726095122`） | **服务端门控且仅 ChatGPT 模式** | 不虚构该行 |

---

## 5. 并行实施轨道与非重叠文件归属计划

为避免多代理冲突，P07 实施拆分为 **3 条严格不重叠的代码轨道 + 1 条独立验收轨道**：

### Track A：后端持久化 & App 身份同步修复（Rust + App 胶水层）
- **文件归属**：
  - `src-tauri/src/state.rs`（新增 `PROJECT_APPEARANCES_KEY = "project-appearances"` 读写校验 + 单测）
  - `src-tauri/src/lib.rs`（注册 `project_appearances_get` / `project_set_appearance` 命令，并在启动元数据返回 `projectAppearances`）
  - `src/types.ts`（导出 `ProjectAppearance` / `ProjectAppearanceColor` / `ProjectAppearanceIconId` / `ProjectAppearanceMarker` 类型，或新建独立 `src/projectAppearance.ts`）
  - `src/App.tsx`（管理 `projectAppearances` 状态并透传给 `ProjectsIndexView` 和 `CodexSidebar`；修复 `#L8796-L8806` 新建聊天身份竞态：先匹配 `serverProjectId === project.id || id === project.id`，缺失时自动调用 `workspace_register_created_project(project.id)` 后启动聊天，失败才弹错误吐司，严格守护 PI01/PI02；新建完成 `onProjectsChanged` 同步等待注册结果）
  - `src/components/CodexSidebar.tsx`（可选轻量接入 `projectAppearances` 渲染项目自定义图标+颜色，不改动其他逻辑）
- **交付验证**：`cargo test --manifest-path src-tauri/Cargo.toml` 中 `state` 持久化往返测试通过 + `npx tsc --noEmit`。

### Track B：官方标记选择器 & 统一创建/编辑弹窗 + 图标补全
- **文件归属**：
  - `src/components/ProjectAppearancePicker.tsx`（新建：30 官方图标 + 8 官方色板 + Emoji 选区 + 清除重置 + 弹出层定位/Escape/焦点归还）
  - `src/components/ProjectAppearancePicker.css`（新建）
  - `src/components/ProjectEditDialog.tsx`（重构为统一官方 Create/Edit 弹窗：右上 `×` 关闭、分段式 `ProjectAppearancePicker` + 无可见标签名称输入、统一圆角 `源文件夹` 列表 + `h-24` 空态区 + `h-12` 添加行 + `roots.length > 1` 才显 `主要` 徽标 + 设备指示 `此电脑`/置灰远程提示 + 单飞/IME/Escape 防护）
  - `src/components/Icons.tsx`（仅新增缺失的官方 `16×16` 图标：`ArrowUpSortIcon` `arrow-up-md-light-16`、`CircleXmarkFillIcon` `xmark-circle-fill-regular-16`、`ChevronRightLgIcon` `chevron-right-lg-light-16`、`GearLightIcon` `gear-light-16`、`PinSlashIcon` `pin-slash-light-16` 与 30 枚项目标记图标组件，**不改已有图标签名**）
- **交付验证**：独立组件类型检查 + 键盘/IME/拖放/单飞交互无回归。

### Track C：`ProjectsIndexView` 像素级重构、CSS 修复与回归脚本同步
- **文件归属**：
  - `src/components/ProjectsIndexView.tsx`（移除内联新建 `<dialog>`、移除 180 行 4 列旧回退表改用官方错误态 `无法加载项目` + `重试`、移除 `...` 菜单 3 个自造项、接入 `ProjectAppearancePicker`、接入统一 `ProjectEditDialog` Create 模式、修复 `更新时间` 表头 / `ArrowUpSortIcon` / `ChevronRightLgIcon` / `CircleXmarkFillIcon` / `清空搜索` / `在项目中开始新聊天` / 紧凑相对时间 `周前·个月前·年前` / 0 项目空态居中 `+ 新建项目` 与隐藏表头 / 搜索 0 命中 `没有项目` / 搜索框初始 `autoFocus`）
  - `src/components/ProjectsIndexView.css`（修复未定义 `--bg-active`/`--bg-elevated`；页面底色改 `var(--bg-main)`；标题 `24px/500/1.2`；粘性页头 `padding-top:16px; top:-16px; min-h:60px`；搜索框 `border-primary-outline`、`bg-transparent`、窄窗换行铺满；`+ 创建` `h:32px; px:16px; font:14px/400`；行高 `70px`、`14px/400`；`::after` 顶缘 1px 线遮盖；`-mx-5 px-5` 防裁切；行按钮 `text-secondary` `opacity:1` `16px` 图标）
  - `src/styles.css`（清理或确保旧 `.projects-index-table` 遗留样式不干扰官方扁平样式；补齐 `--bg-active` 若有其他页面依赖则仅在必要时处理，优先在 `ProjectsIndexView.css` 使用确定色值避免误伤别页）
  - `scripts/verify-project-index.mjs`、`scripts/verify-project-index-sort.mjs`、`scripts/verify-organization-ui.mjs`（同步更新为官方 26.1120 合同断言：`更新时间`、`清空搜索`、5 项官方菜单、紧凑相对时间、0 项目空态、错误态 `无法加载项目`、统一创建弹窗单飞/IME/Escape，并新增 `project-appearances` 回归断言）
- **交付验证**：
  - `node scripts/verify-project-index.mjs`
  - `node scripts/verify-project-index-sort.mjs`
  - `node scripts/verify-projects-sections.mjs`
  - `node scripts/verify-organization-ui.mjs`
  - `npx tsc --noEmit && npm run build`

### Track D：端到端原生构建与逐像素对照验收（独立 Verifier）
- 跑完整 `pwsh -NoProfile -File scripts/verify-all.ps1` 与 `cargo test --manifest-path src-tauri/Cargo.toml`。
- 构建最新 Tauri 原生产物（`npm run tauri build` 或 `tauri dev` 对应当前源码），在以下矩阵实机截图并与官方 `26.1120.6357.0` 逐像素核验：

---

## 6. 逐像素与交互验收矩阵（待实施完成后逐项打勾）

### 6.1 视觉像素验收矩阵

| 用例 ID | 视口 & 主题 | 场景 | 必查像素锚点（偏差目标 ≤ 1px） |
|---|---|---|---|
| **VP01** | `1280×800` 深色 | 非空项目列表（静息态） | 背景 `#181818`；`项目` `24px/500`；搜索胶囊 `240×32` + `+ 创建` 胶囊 `32px` 并排右侧；无外框卡片；表头 `40px` `名称`/`更新时间 ↓`（`16px` 直线箭头）；行高 `70px`、`14px/400`、行首 `28×28` 图标与项目名间距 `12px`、右侧无左置箭头、时间在 `4rem` 内绝不溢出、右 3 按钮 `32×32` `text-secondary` 对齐 |
| **VP02** | `1280×800` 浅色 | 非空项目列表（静息态） | 背景 `#ffffff`；文字 `#1a1c1f`；搜索边框 `rgba(26,28,31,0.16)`；`+ 创建` 黑底白字；发丝线 `border-subtle` / `border-default` 清晰柔和 |
| **VP03** | `1280×800` 深/浅 | 行悬停 & 展开子聊天 | 外扩 `-12px` 圆角胶囊高亮；悬停行上下 1px 发丝线完全无缝消失（无角线残留）；名称右侧 `chevron-down` 显现并平滑旋转；子聊天 `36px` 高、状态点精准垂直对齐父图标、悬停显右 3 键（含 `›`） |
| **VP04** | `640×720` 深/浅 | 窄窗断点（`<= 680px`） | 页头换行后搜索框自动 `flex-grow: 1` 铺满；`更新时间` 列与行快捷 `置顶`/`新建聊天` 按钮隐藏，仅保留 `...` 菜单；展开子聊天右侧仍可操作 |
| **VP05** | `1280×800` 深/浅 | 0 项目空态 / 搜索 0 命中 / 加载态 / 错误态 | 0 项目隐藏搜索框、隐藏页头按钮、隐藏表头、页头显副标题、正文居中 `+ 新建项目`；搜索 0 命中显表头 + 居中 `没有项目`；加载态显 4 行 `70px` 骨架；错误态显 `无法加载项目` + `重试` |
| **VP06** | `1280×800` 深/浅 | 标记选择器弹出层 & 统一创建/编辑弹窗 | 标记选择器 8 色圆点 + 30 图标网格 + Emoji + 重置；弹窗分段名称输入（左图标右输入、无可见标签）+ 统一圆角源文件夹列表（`h-24` 空态 / `h-12` 行与添加按钮）+ `主要` 徽标（仅多目录显示） |

### 6.2 功能与交互验收矩阵

| 用例 ID | 操作序列 | 预期真实结果 |
|---|---|---|
| **FP01** | 点击 `+ 创建` → 选自定义图标+颜色 → 输项目名（含中文 IME 组合态按 Enter）→ 点击/拖放添加 2 个本地目录 → 点 `设为主要` 调整主目录 → 提交 | IME 组合态 Enter 不提前提交；提交仅发 1 次 `project/create`；自动完成 `workspace_register_created_project` 与 `project-appearances` 落盘；立刻双击新建项目行可直接新建聊天（**不报「项目身份尚未同步」**） |
| **FP02** | 点击列表行首图标 → 切换为 `terminal` + `blue` → 重启应用 | 列表、编辑弹窗与侧栏均即时显示蓝色终端图标；重启后从 `.codex-global-state.json` 读回一致；点重置恢复默认文件夹 |
| **FP03** | 单击项目行展开/折叠；双击项目行新建聊天；点击 `...` 菜单核验 5 项 | 单击不切换全局 workspace；双击进入新聊天；菜单严格仅 5 项（无 `打开目录`/`上移`/`下移`），0 聊天项目 `归档聊天` 置灰 |
| **FP04** | 表头切换 `名称`/`更新时间` 排序；输入关键词匹配项目名、目录路径、子聊天标题；按 `Escape` / 点实心圆叉清空 | 排序方向与箭头旋转正确且不写盘；子聊天命中自动强制展开仅显命中项并隐藏折叠箭头；清空后恢复原手动展开集合并回焦搜索框 |
| **FP05** | 展开 > 21 条聊天的项目 → 点 `展开显示` 两次 → 置顶/重命名/复制深层链接/归档单聊 → 项目菜单批量 `归档聊天` → `移除项目` | 分页每次 +10 且末页焦点回 `.project-expanded-threads`；所有写操作经真实 `app-server` / Tauri 持久化并可通过读回验证；移除项目后同步清除置顶状态 |
| **FP06** | 断开 `app-server` 或注入 `project/list` 失败 → 点 `重试` | 显示官方错误态 `无法加载项目` + `重试`（绝不渲染 4 列旧回退表）；恢复连接后点 `重试` 正常恢复真实项目列表 |
