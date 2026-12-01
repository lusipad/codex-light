# Tier 1 公共外壳、Explore (`CW-05`)、首页 (`01H`)、工作台与全局搜索/快捷聊天/智能伙伴 — 官方 `26.1120.6357.0` 像素级与交互级只读取证报告

> **用户硬性指令**：**「逐个页面对照，像素级复刻，包括功能、交互；做不到的可以置灰，不要自己造新轮子」**
> **审计性质**：只读法证审计（未改动 `src/`、`src-tauri/` 或 `D:\Repos\codex-app-offline` 任何文件）
> **官方只读基线**：
> - Windows 官方 Codex App **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，package `26.1120.50957`，`codexBuildNumber 30866`）
> - Webview 离线只读目录：`D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\assets\`
> - 官方 `zh-CN` 词库：`locales/keys.4f006d52a0676d42.json.codex-gzip` + `locales/zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`（42,876 词条，全部译文直接提取，零英文臆测）
> - 双主题真值截图与 DOM 测量：[home-dark-1280x860.png](file:///d:/Repos/codex-desktop-native/.ref/parity/pixel-26.1120/reference/home-dark-1280x860.png)、[home-dark-1280x860.json](file:///d:/Repos/codex-desktop-native/.ref/parity/pixel-26.1120/reference/home-dark-1280x860.json)、[home-light-1280x860.png](file:///d:/Repos/codex-desktop-native/.ref/parity/pixel-26.1120/reference/home-light-1280x860.png)、[home-light-1280x860.json](file:///d:/Repos/codex-desktop-native/.ref/parity/pixel-26.1120/reference/home-light-1280x860.json)、[33-view-explore.png](file:///d:/Repos/codex-desktop-native/.ref/parity/web-ref-26.1120/reference/33-view-explore.png)、[04-sidebar-search.png](file:///d:/Repos/codex-desktop-native/.ref/parity/interactive/P01/official/04-sidebar-search.png)、[06-rail-profile.png](file:///d:/Repos/codex-desktop-native/.ref/parity/interactive/P01/official/06-rail-profile.png)
> **审计日期**：2026-12-01
> **单元状态**：**调研完成（Tier 1 全部 4 大区域官方静态 + 像素真值取证与 4 条零重叠并行实施轨道锁定）**

---

## 1. 官方 `26.1120.6357.0` 取证资产地图与像素真值基准

### 1.1 官方 Webview Chunk 与样式表锚点（均经只读校验大小与 SHA-256 前缀）

| 归属领域 | 官方 Chunk 文件（`webview/assets/async/`） | 大小 | SHA-256 前缀 | 关键符号 / 检索锚点 |
|---|---|---|---|---|
| **路由总表 / Shell** | `886197.c743fd93b0.js` | 683,621 B | `cc315cf92584` | `/`, `/projects`, `/space/:pageId`, `/spotlight`, `/avatar-overlay`, `/diff`, `/plan-summary`（确认无 `/worktrees`、无 `/hotkey-window`） |
| **52px Rail & Explore (`CW-05`)** | `163341.a0e14d03d9.js` | 1,203,154 B | `27e9ccae3768` | `tX`/`tJ`（Rail 容器）、`@248000..278000`（`exploreDestinations` 顺序、图钉显隐 `group-hover/explore-row`、`eq.Bb` 置顶上限）、`@163000..177000`（Profile Footer） |
| **Profile 菜单 & Help 子菜单** | `944055.1e904d022f.js` | 145,510 B | `831362f71afa` | `@78584`（`sidebarHelp.submenu`）、`@91025`（`showPet/hidePet` vs `showMini/hideMini`）、`@91895`（Settings）、`@112570`（Usage）；登出确认弹窗 `164925` / `m9` |
| **Home `01H` Hero & Composer** | `772947.c3efd1849d.js`<br>`49792.d8d33ace73.js` | 185,297 B<br>8,835,129 B | `1d181014ba8f`<br>`c54f3a0f5d33` | `t0`（48px Hero 图标 + hover 动效）、`home.hero.noProjectWhatShouldWeBuild` / `whatShouldWeBuildInSelectedProject`、`.heading-xl`；`49792 @8281505`（底部面板合并拓扑） |
| **右侧 Changes / Diff 视图** | `397404.e544180638.js`<br>`397775.696d6be6e1.js`<br>`809359.42e460e4b3.js`<br>`223148.86d477b067.js`<br>`219816.ac05311c1b.js`<br>`737356.03f13c33e7.js` | 208,082 B<br>48,034 B<br>308,409 B<br>83,553 B<br>44,872 B<br>57,856 B | `fc79f0e6b154`<br>`a01802560144`<br>`cc4c442aa0aa`<br>`5185cde13d8b`<br>`bbccff108d91`<br>`e1cb56f83c0b` | `397775 @26186`（审阅来源下拉：`last-turn` / `branch` / `uncommitted` / `unstaged` / `staged` / `commits` 子菜单）、`397404 @42631`（Git 操作菜单 `Commit/Push/Create branch/Create PR` + 空态 `@88428,@91248`）、`809359`/`219816`（`…` 变更选项菜单） |
| **Terminal 面板与标签页** | `110788.f3ba8fcee7.js`<br>`72421.8bed3d7256.js`<br>`317059.19bd1c26b1.js` | 29,089 B<br>19,429 B<br>24,639 B | `acd73de8f220`<br>`b530c0c71fc9`<br>`349bfcb19751` | `110788 @17638`（终端错误态）、`72421 @9341`（多源目录 `Alt+数字` 提示与非工作区警告）、`317059 @17905`（标签页命名 `终端 {index}` / 目录基名） |
| **内置浏览器工具栏 & 新标签页** | `994130.9462135a5c.js`<br>`252956.11639729df.js` | 326,305 B<br>57,053 B | `a197668e5396`<br>`b91e78109702` | `994130 @175294..202000`（地址栏、外部打开、缩放、下载弹层、`…` 浏览器选项菜单）、`252956 @31809`（`threadWorkspace.newTab.*` 新标签页「打开 / 推荐」） |
| **Spotlight & 全局搜索命令面板** | `796914.3ceb0efdf8.js`<br>`864349.8287cf82a4.js` | 4,352 B<br>167,599 B | `e61fd4572a7b`<br>`e5fc1ba9738e` | `Wi7M#SpotlightPage`、`pUz1#UnifiedSearchDialog`（`@98466` `Quick actions`、`@104641` 占位符、`@130710` 底部 5 标签） |
| **Mini Pet & QuickChatBar** | `268134.7ec32865a9.js`<br>`898589.0e65f8629c.js` | 379,268 B<br>141,310 B | `7d49baa10292`<br>`35c8da5bf27f` | `Quid#AvatarOverlayNativePage`（状态徽标、通知堆栈、首次唤醒）、`898589`（`QuickChatBar` 40px 玻璃胶囊、添加上下文/发送/语音按钮） |
| **公共设计 Token 与组件样式** | `4ff0598cbb79.css`<br>`03cab96bc3b0.css`<br>`29bd17e50f11.css` | 1,504,867 B<br>34,866 B<br>88,535 B | `0e7eba62b39b`<br>`1f355abfbcde`<br>`123f53ee0e94` | `--color-token-*` / `--height-toolbar: 46px` / `.heading-xl`；`.command-menu-dialog`（`width: min(520px, 92vw)`）；`.QuickChatMaterial-fCbz16`（`40px / r=20px`） |

### 1.2 `home-{dark,light}-1280x860.{png,json}` 逐像素实测真值（Python PIL + CDP DOM）

| 视觉/几何锚点 | Dark 真值（`home-dark-1280x860`） | Light 真值（`home-light-1280x860`） | 本项目现状（精确源码位置） | 偏差等级 |
|---|---|---|---|---|
| **顶栏高度 (`--height-toolbar`)** | **`46px`**（`asideRect.y=46`, `mainRect.y=46`） | **`46px`** | [styles.css:23](file:///d:/Repos/codex-desktop-native/src/styles.css#L23) `--app-titlebar-height: 36px` | **P0 (-10px)** |
| **外框底色（Titlebar / Rail / Sidebar）** | **`#151515`**（`--color-token-side-bar-background: #141414` 混色，**暗于主画布**） | **`#ffffff`**（透明 Electron 框） / `--color-token-side-bar-background: #f6f6f6`；Rail 分割线 `#ededed` | [styles.css:29-31](file:///d:/Repos/codex-desktop-native/src/styles.css#L29-L31) Dark 误用蓝灰 `--bg-titlebar: #1a2229`、`--bg-nav-rail: #1b2026`、且 `--bg-sidebar: #1b1b1b` **反亮于主画布 `#181818`** | **P0 (色阶倒置+偏蓝)** |
| **主画布底色 & 左上圆角** | **`#181818`**，`border-radius: 12px 0 0 0`，`x=340..1280`（宽 `940px`） | **`#ffffff`**，`border-radius: 12px 0 0 0`，发丝线 `rgba(26,28,31,0.05)` | [styles.css:32,530-539](file:///d:/Repos/codex-desktop-native/src/styles.css#L530-L539) `#181818`/`#ffffff` 与 `12px` 圆角已对齐，但未在 `y=0..46` 与顶栏融合 | **P1** |
| **左 Rail 宽 & 按钮坐标** | 宽 **`52px`**；6 枚按钮 `36×36px`、`r=8px`、`x=8`、`y=51/95/139/183/227`（间隔 8px）+ 分割线 + 固定项 `y=280`；头像 `y=820` | 同左；分割线 `x=52` 色值 `#ededed` | [styles.css:21,2038-2085](file:///d:/Repos/codex-desktop-native/src/styles.css#L2038-L2085) 宽 `52px`、按钮 `36×36`、`r=8` 对齐，但顶部 `padding-top: 15px` 叠加 36px 顶栏导致 Y 坐标与官方 `51px` 对齐偏移 | **P2** |
| **Sidebar 宽 & 顶部控件** | 宽 **`288px`**（总 `aside=340px`）；`Codex ▾` `x=62,y=53,h=32`；活动筛 `x=270,y=55,28×28`；搜索 `x=304,y=55,28×28`；`新聊天` `x=60,y=92,272×30,r=10` | 同左 | [styles.css:22,150,7249-7285](file:///d:/Repos/codex-desktop-native/src/styles.css#L7249-L7285) 宽 `288px` 对齐；`<1100px` 缩为 `248px`；`新聊天` `30px/r=10` 已对齐 | **P2** |
| **Hero 图标 (`CodexHomeIcon`)** | **`48×48px`**（实测 `y=307..354, x=787..834`） | **`48×48px`**（同坐标） | [Icons.tsx:4](file:///d:/Repos/codex-desktop-native/src/components/Icons.tsx#L4) 默认 **`size = 56`**（偏大 **+8px**！） | **P1 (+8px)** |
| **Hero 主标题 (`.heading-xl`)** | `y=387..413`（距图标底 ~32px），`28px`、**`font-weight: 500`**、`line-height: 1.2` | 同左 | [styles.css:715-723](file:///d:/Repos/codex-desktop-native/src/styles.css#L715-L723) `font-weight: 400`（偏细一档，官方为 `500`） | **P1** |
| **Home Composer 顶托盘 (`UtilityBarSlot`)** | **`#282828`**（`y=706..745`, 高 `44px` 含 `-10px` 叠边），`此计算机` (`x=461.5,y=712,h=28`) + `选择项目` (`x=561.5,y=712,h=28`) | **`#f5f5f5`**（`y=706..745`） | [ComposerBox.css:44,50](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.css#L44-L52) Dark `#232323`（偏暗 5 阶）、Light `#f3f3f3`（略灰 2 阶） | **P2** |
| **Composer 主卡面 (`ComposerLayoutBody`)** | **`#363636`**（`y=747..843`, 高 `98px`, `r=22px`, 顶内描边 `#3a3a3a`） | **`#ffffff`**（`y=746..843`, 高 `98px`, `r=22px`, 柔和扩散阴影 `#e7e7e7`→`#f9f9f9`） | [ComposerBox.css:184-206](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.css#L184-L206) 已 1:1 对齐；但 [styles.css:725-850](file:///d:/Repos/codex-desktop-native/src/styles.css#L725-L850) 残留旧 `.home-composer-box` 与 `.composer-voice-mode-btn:disabled` 冲突规则 | **P1** |

---

## 2. 审核单元 1：CW-05 Explore 弹层、左侧 52px 导航轨与个人资料菜单 (`NavigationRail.{tsx,css}`)

### 2.1 左侧 52px 导航轨（Rail）精确对照

官方来源：`163341.a0e14d03d9.js`（`tX`/`tJ` + `@256000..265000`）+ `home-{dark,light}-1280x860.json`。

| 槽位序 | 官方 Destination ID | 官方 Message ID | 官方精确 `zh-CN` | 官方路由 | 本仓现状（[NavigationRail.tsx](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L536-L590)） | 差距 |
|---|---|---|---|---|---|---|
| 1 | `home` | `sidebarElectron.rail.homeDestination` | **`首页`** | `/` | `routeButton("home", "首页", ...)` | 正常（注意未读蓝点仅应反映有未读活动，不应误挂无关计数） |
| 2 | `space` | `sidebarElectron.spaceRouteNavLink` | **`资料空间`** | `/space`（兼容 `/library`） | [NavigationRail.tsx:538](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L538) 写死英文 **`"Space"`** | **P0 文案错误**：必须改为 **`资料空间`** |
| 3 | `automations` | `sidebarElectron.inboxRouteNavLink` | **`定时任务`** | `/automations` | `routeButton("scheduled", "定时任务", ...)` | 一致 |
| 4 | `skills` / `customize` | `sidebarElectron.rail.pluginsDestination` | **`插件`** | `/plugins`（兼容 `/skills`） | `routeButton("plugins", "插件", ...)` | 一致 |
| 5 | `explore` | `sidebarCustomization.moreMenu` | **`探索`** | 弹层触发器（`...`） | `aria-label="探索"` | 一致；需核对弹层 `aria-label` 由 `"更多功能"`（[L597](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L597)）改为 **`"探索"`** |
| 分割线 | — | — | — | `24px × 1px` | `.nav-rail-divider` | 一致 |
| 6+ | 已固定项 | 默认：`codeReviewRouteNavLink` | **`代码审查`** | `/pull-requests` | 默认固定 `review`（`代码审查`） | 一致；官方固定上限 `eq.Bb` 须在超限时禁用未固定图钉并提示 `最多允许置顶 {limit} 个导航项` |
| 底部 | `profile` | `codex.profileFooter.openProfileMenu` | **`打开个人资料菜单`** | 弹层触发器 | [L578](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L578) `aria-label` 一致；但 `data-tooltip` 写自造 `"个人资料与设置"`（[L582](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L582)） | **P2**：Tooltip 应与 `aria-label` 统一为 **`打开个人资料菜单`** |

### 2.2 CW-05 Explore 弹层逐项对照与「反造轮子 + 诚实置灰」边界

官方来源：`163341.a0e14d03d9.js @252500..277800` + 实机截图 [33-view-explore.png](file:///d:/Repos/codex-desktop-native/.ref/parity/web-ref-26.1120/reference/33-view-explore.png)。

#### 官方 `26.1120` Explore 弹层精确清单与顺序（从上至下）

| 序 | 官方 `eq.Z0` ID | 官方 Message ID | 官方精确 `zh-CN` | 官方路由 | 官方默认固定 / 徽标 | 本仓现状与处置方案 |
|---|---|---|---|---|---|---|
| **1** | `projects` | `sidebarElectron.projectsNavLink` | **`项目`** | `/projects` | 未固定 | 已有（当前排第 2，**调回第 1**） |
| **2** | `images` | `sidebarElectron.imagesRouteNavLink` | **`图像`** | `/images` | 未固定 | 已有，但 [L482](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L482) 误写 **`"图像中心"`** → 改为 **`图像`** |
| **3** | `finance` | `sidebarElectron.personalFinanceRouteNavLink` | **`财务`** | `/finances` | 未固定；纯 ChatGPT 消费级云端能力 | **诚实置灰槽位**：无本地/开放协议后端，**禁止自造假页**；保留官方槽位并设 `disabled` + `aria-disabled="true"` + 简洁提示 `"仅在 ChatGPT 云端可用"`（图钉同步禁用） |
| **4** | `maps` | `sidebar.maps` | **`地图`** | `/maps` | 未固定；纯 ChatGPT 消费级云端能力 | **诚实置灰槽位**（同上） |
| **5** | `shopping` | `sidebar.shopping.label` + `sidebar.shopping.badge.new` | **`购物`**（右侧蓝胶囊 **`新功能`**） | `/shopping` | 未固定；纯 ChatGPT 消费级云端能力 | **诚实置灰槽位**（保留 `新功能` 胶囊视觉锚点，`disabled` 置灰不跳转） |
| **6** | `gpts` | `sidebarElectron.gptsRouteNavLink` | **`GPT`** | `/gpts` | 未固定 | 已有，但 [L490](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L490) 误写 **`"GPTs 探索与迁移"`** → 改为 **`GPT`** |
| **7** | `learning` | `sidebar.learning` | **`学习`** | `/learning` / `/classes` | 未固定；纯 ChatGPT 消费级云端能力 | **诚实置灰槽位**（同上） |
| **8** | `pullRequests` | `sidebarElectron.codeReviewRouteNavLink` | **`代码审查`** | `/pull-requests` | **默认已固定**（常驻图钉图标） | 已有（当前误排第 1，**调回第 8**） |
| *(动态)* | 已安装全球 MCP / 插件应用 | 动态插件名（如 `Notion`） | 动态 | `/plugins/:id/app/:tool` | 安装后由 `163341 @248000` 自动追加 | 仅在真实安装具备全球入口的插件/MCP App 时动态展示，**不硬编码占位** |

#### 必须从 Explore 弹层彻底拆除的「自造轮子」（`CW-05`）

| 拆除项 | 本仓源码位置 | 拆除依据（官方 `26.1120` 实证） | 既有路由去向（不破坏深链） |
|---|---|---|---|
| ~~`Worktrees`~~ | 已从 `NavigationRail.tsx` 移除（仍需清查旧测试/路由） | 官方无独立 `/worktrees` 路由，仅在 `设置 → 编码 → Worktrees` | 统一跳转 `/settings/worktrees` |
| **`Sites 托管`** | [NavigationRail.tsx:133,472-478](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L472-L478) | `163341 @256000`：`sites` 设为 `visibleByDefault: false` 且 Codex 桌面默认不出现在 Explore（[33-view-explore.png](file:///d:/Repos/codex-desktop-native/.ref/parity/web-ref-26.1120/reference/33-view-explore.png) 无此项；且官方译名为 `站点` 而非 `Sites 托管`） | 保留路由供「资料空间」/命令跳转，**从 Explore 拆除** |
| **`云开发环境`** | [NavigationRail.tsx:136,496-502](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L496-L502) | 官方 `163341` Explore 中**不存在** `cloud-environments`；云环境入口位于 Composer 运行位置选择器与 `设置 → 编码 → Codex 云端` | 保留原设置/Composer 入口，**从 Explore 拆除** |
| **`收件箱`** | [NavigationRail.tsx:137,504-511](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L504-L511) | 官方 `sidebarElectron.inboxRouteNavLink` 即主 Rail 第 3 项 **`定时任务`**，Explore 中无重复 `收件箱` | 合并归属主 Rail `定时任务` / 活动筛选，**从 Explore 拆除** |
| **`已归档的聊天`** | [NavigationRail.tsx:138,513-519](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L513-L519) | 官方归档管理位于 `设置 → 数据与隐私 → 已归档的聊天`（`147079`），Explore 中无此项 | 保留 `/settings/archived-chats` 与 `/archive` 深链，**从 Explore 拆除** |

#### Explore 交互与 CSS 细节核对（`163341 @276301..277800`）
- 行结构：`group/explore-row`，圆角 `12px`（`rounded-xl`，当前 [NavigationRail.css:84](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.css#L84) 仅 `6px`！）；悬停/焦点整行高亮 `bg-secondary-ghost-hover`（当前按钮与图钉各自独立高亮，出现裂隙）。
- 键盘导航：`163341 @273800` 支持 `ArrowUp/ArrowDown` 换行、`ArrowLeft/ArrowRight` 在行主体与图钉间切焦、`Home/End`、`Escape` 关闭并还焦。
- 固定/取消固定文案：`固定到侧边栏`（`sidebarCustomization.pinDestination`）/ `从侧边栏取消置顶`（`sidebar.explore.unpinDestination`），替换当前自造 `"固定 {label} 到导航栏"`（[NavigationRail.tsx:625](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L625)）。
- 置灰消费项样式：`.nav-rail-explore-row.is-disabled` 置 `opacity: 0.42; cursor: not-allowed;`、图钉隐藏不可点、禁用行跳过点击导航。

### 2.3 左下角个人资料菜单（Profile Menu & Help 子菜单）

官方来源：`944055.1e904d022f.js @78584..113000` + [06-rail-profile.png](file:///d:/Repos/codex-desktop-native/.ref/parity/interactive/P01/official/06-rail-profile.png)。

| 缺陷编号 | 本仓源码位置 | 本仓现状 | 官方 `26.1120` 精确行为与 `zh-CN` |
|---|---|---|---|
| **T1-PR-01** | [NavigationRail.tsx:668](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L668) | 硬编码 `petVisible ? "隐藏 Mini" : "显示 Mini"` | `944055 @91025`：当启用宠物模式（默认桌面）时显示 **`显示智能伙伴`**（`codex.profileFooter.showPet`）/ **`隐藏智能伙伴`**（`hidePet`）；仅当关闭宠物仅用 Mini 栏时显示 **`显示迷你界面`**（`showMini`）/ **`隐藏 Mini`**（`hideMini`）；已打开时**不显示**右侧快捷键胶囊（`h = o ? null : r`） |
| **T1-PR-02** | [NavigationRail.tsx:719-728](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L719-L728) | 帮助子菜单仅 3 项：`新功能` / `键盘快捷键` / `用户指南` | `944055 @78584` 精确顺序：`新功能`（`sidebarHelp.whatsNew`）、`完整更新日志`（`fullChangelog`）、分割线、`键盘快捷键`（`keyboardShortcuts`）、`用户指南`（`help`）、`隐私中心`（`privacyCenter`）；移动端/Chrome 扩展/远程连接向导按能力门控（无对应能力时省略或原位置灰） |
| **T1-PR-03** | [NavigationRail.tsx:699-704](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L699-L704) + [App.tsx:11804-11814](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11804-L11814) | 点击 `退出登录` 立即无确认调用 `account/logout` | `164925` / `m9` 弹出窄确认框：`退出登录？`（`codex.profileDropdown.logOutConfirmation.title`）+ `你需要重新登录才能继续使用 Codex` + `取消` / 红色危险主按钮 `退出登录` |
| **T1-PR-04** | [NavigationRail.css:44-58,84](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.css#L44-L84) | 弹层底色 `--bg-tertiary`（暗 `#2f2f2f` / 亮 `#f0f0f0` 偏灰）、菜单项圆角 `6px` | 官方菜单弹层在暗色 `#282828`/`rgba(45,45,45,0.96)`、浅色纯白 **`#ffffff`** + 柔和投影 + `border-radius: 16px`，菜单项 `border-radius: 10px` |

---

## 3. 审核单元 2：Shell Chrome、Sidebar 与 Home `01H`

### 3.1 全局双主题色阶体系修复（`styles.css` — P0 视觉根因）

对照 `4ff0598cbb79.css` 与 `home-{dark,light}-1280x860.png` 实测像素，[styles.css:27-115](file:///d:/Repos/codex-desktop-native/src/styles.css#L27-L115) 存在**根源性色阶错误**，直接污染顶栏、Rail、侧栏与全部二级弹层：

| CSS 变量 | 本仓 Dark 现状 | 官方 Dark 真值 | 本仓 Light 现状 | 官方 Light 真值 |
|---|---|---|---|---|
| `--bg-titlebar` | `#1a2229`（蓝灰，**错**） | **`#151515`**（与 Rail/Sidebar 统一，主区上方 `#181818`） | `#ffffff` | **`#ffffff`**（或 `#f6f6f6` 视窗顶条） |
| `--bg-nav-rail` | `#1b2026`（蓝灰，**错**） | **`#151515`**（`--color-token-side-bar-background`） | `#ffffff` | **`#ffffff`**（配 `1px #ededed` 右发丝线） |
| `--bg-sidebar` | `#1b1b1b`（**比主区 `#181818` 更亮，层级倒置！**） | **`#151515`**（**暗于主画布 `#181818`**） | `#ffffff` | **`#ffffff`**（主画布左/上 1px `rgba(26,28,31,0.06)` + `12px` 圆角浮层分隔） |
| `--bg-main` | `#181818`（正确） | **`#181818`** | `#ffffff`（正确） | **`#ffffff`** |
| `--bg-tertiary`（弹层/菜单） | `#2f2f2f` | **`#282828`**（或 `rgba(45,45,45,0.95)`） | `#f0f0f0`（**发灰，错**） | **`#ffffff`**（配 `1px rgba(26,28,31,0.08)` + `--shadow-lg`） |
| `--border-subtle` | `rgba(255,255,255,0.06)` | `rgba(255,255,255,0.08)`（实测 `#282828` on `#151515`） | `rgba(26,28,31,0.08)` | `rgba(26,28,31,0.06)`（实测 `#ededed` on `#ffffff`） |

### 3.2 应用顶栏 (`AppTitleBar.{tsx,css}`)

| 缺陷编号 | 本仓源码位置 | 本仓现状 | 官方 `26.1120` 真值与修正要求 |
|---|---|---|---|
| **T1-TB-01** | [styles.css:23](file:///d:/Repos/codex-desktop-native/src/styles.css#L23) | `--app-titlebar-height: 36px` | 对齐 `--height-toolbar: 46px`（或当采用单层融合顶栏时严格 `46px`，使 `asideRect.y === 46` 与 `home-{dark,light}-1280x860.json` 误差 ≤ 1px） |
| **T1-TB-02** | [AppTitleBar.tsx:31](file:///d:/Repos/codex-desktop-native/src/components/AppTitleBar.tsx#L31) | 文件菜单塞入自造开发入口：**`"快捷聊天窗口（开发入口）"`** | **立即拆除自造轮子**（`CW`）；同步将 [AppTitleBar.tsx:78](file:///d:/Repos/codex-desktop-native/src/components/AppTitleBar.tsx#L78) `"关于 Codex Light"` 校准为 `"关于 Codex"` |
| **T1-TB-03** | [AppTitleBar.tsx:322-338](file:///d:/Repos/codex-desktop-native/src/components/AppTitleBar.tsx#L322-L338) | 按钮顺序为 `← → [|]` 挤在 `left: 12px`；缺少最右侧 `显示标签页` 触发位 | 官方 `home-dark-1280x860.json:607-728`：左侧 `x=8, y=7, 32×32` 为 **`隐藏侧边栏`**（正对 52px Rail）；`x=270, y=9, 28×28` 为 **`返回` (`<`)**、`x=304, y=9, 28×28` 为 **`前进` (`>`)**（精准对齐侧栏右上活动筛与搜索图标！）；主区最右 `x=1240, y=7, 32×32` 为 **`显示标签页`**（Windows 原生窗控紧随其右） |
| **T1-TB-04** | [AppTitleBar.css:28-40,79-90](file:///d:/Repos/codex-desktop-native/src/components/AppTitleBar.css#L28-L90) | 图标按钮 `30×30px`、`r=6px`；菜单弹层 `r=10px` | 图标按钮校准为 `32×32px`（侧栏切换）与 `28×28px`（返回/前进）、`border-radius: 9999px`；菜单弹层统一 `border-radius: 14px` 与白/暗浮层底色 |

### 3.3 侧栏 (`CodexSidebar.tsx` + `styles.css`)

| 缺陷编号 | 本仓源码位置 | 本仓现状 | 官方 `26.1120` 精确真值 |
|---|---|---|---|
| **T1-SB-01** | [CodexSidebar.tsx:1755,1771](file:///d:/Repos/codex-desktop-native/src/components/CodexSidebar.tsx#L1755-L1771) | 模式切换描述写自造文案：`创作、学习与探索` / `构建、调试与交付` | 官方 `zh-CN` 精确文案：`sidebarElectron.productMode.work.description.recommended` = **`创建、学习和探索`**；`sidebarElectron.productMode.codex.description.developer` = **`构建、调试和发布`** |
| **T1-SB-02** | [CodexSidebar.tsx:2104-2108](file:///d:/Repos/codex-desktop-native/src/components/CodexSidebar.tsx#L2104-L2108) | 0 项目时「项目」分组下完全空白，缺失占位文案 | `home-dark-1280x860.png` + `sidebarElectron.flatProjectSidebar.noProjects`：显示单行弱灰文案 **`没有项目`** |
| **T1-SB-03** | [CodexSidebar.tsx:2196](file:///d:/Repos/codex-desktop-native/src/components/CodexSidebar.tsx#L2196) | 0 聊天时「最近」分组下写 **`暂无聊天`** | `home-dark-1280x860.png` + `sidebarElectron.tasksSection.emptyState`：官方精确文案为 **`无聊天`** |
| **T1-SB-04** | [CodexSidebar.tsx:2041,2051](file:///d:/Repos/codex-desktop-native/src/components/CodexSidebar.tsx#L2041-L2051) | 自定义分区行内操作使用彩色 Emoji **`✏️`** / **`🗑️`** | 替换为 14px 单色线性 SVG 图标 `<PencilIcon size={13} />` / `<TrashIcon size={13} />` |
| **T1-SB-05** | [CodexSidebar.tsx:2082-2100,2162-2185](file:///d:/Repos/codex-desktop-native/src/components/CodexSidebar.tsx#L2082-L2185) + [styles.css:2387-2398](file:///d:/Repos/codex-desktop-native/src/styles.css#L2387-L2398) | 分组头工具按钮为 `22×22px`、`r=5px`；「最近」分区头缺少右侧快捷「新聊天」按钮 | `home-dark-1280x860.json:452-605`：分组头工具按钮统一 `24×24px`、`r=6px`；「项目」右侧为 `项目侧边栏选项` + `添加新项目`（`aria-label` 当前误写 `添加本地项目文件夹`）；「最近」右侧为 `聊天侧边栏选项` + `新聊天` |
| **T1-SB-06** | [styles.css:2205](file:///d:/Repos/codex-desktop-native/src/styles.css#L2205) | `Codex ▾` 按钮 `font-size: 17px`，`font-weight: 600`；实测顶部对齐偏下 | 核对 `home-dark-1280x860.json:304-325`：`x=62, y=53, h=32px, padding: 0 6px, gap: 6px, border-radius: 8px`；与右端 `28×28` 图标按钮中心线精确对齐（`y=55..83`） |

### 3.4 Home `01H` Hero 与 Composer 底部工具栏

| 缺陷编号 | 本仓源码位置 | 本仓现状 | 官方 `26.1120` 精确真值 |
|---|---|---|---|
| **T1-HM-01** | [Icons.tsx:4](file:///d:/Repos/codex-desktop-native/src/components/Icons.tsx#L4) + [App.tsx:12655](file:///d:/Repos/codex-desktop-native/src/App.tsx#L12655) | `<CodexHomeIcon />` 默认 `size = 56` | `home-{dark,light}-1280x860.png` 实测 **`48×48px`**（`y=307..354`）→ 默认改为 **`size = 48`** |
| **T1-HM-02** | [styles.css:715-723](file:///d:/Repos/codex-desktop-native/src/styles.css#L715-L723) | `.home-greeting-title` `font-weight: 400` | `4ff0598cbb79.css` `.heading-xl` 为 **`font-size: 28px; font-weight: 500; line-height: 1.2`** |
| **T1-HM-03** | [App.tsx:12660](file:///d:/Repos/codex-desktop-native/src/App.tsx#L12660) | ChatGPT 模式问候语写死 `"有什么可以帮你的？"` | 官方 `772947` + `zh-CN` 词库：`随时可以开始。` / `今天想聊点什么？` / `今天有什么安排？` / `我们从哪里开始？`（无项目 Codex 模式 **`我们要构建什么？`**、有 Git 项目 **`你想让我们在 {project} 中构建什么？`**、非 Git 项目 **`我们应该在{project}中做些什么？`** 均已准确） |
| **T1-HM-04** | [ComposerBox.css:44,50](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.css#L44-L52) | 顶托盘底色 Dark `#232323`、Light `#f3f3f3` | `home-{dark,light}-1280x860.png` 实测 Dark **`#282828`**、Light **`#f5f5f5`** |
| **T1-HM-05** | [styles.css:725-850](file:///d:/Repos/codex-desktop-native/src/styles.css#L725-L850) vs [ComposerBox.css:474-512](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.css#L474-L512) | `styles.css` 残留旧版 `.home-composer-box` 与 `.composer-voice-mode-btn:disabled`（改底色为 `var(--bg-pill)`），与 `ComposerBox.css`（实心圆 + `opacity: 0.38`）规则打架 | 清理 `styles.css:725-850` 废弃旧规则，统一由 `ComposerBox.css` 唯一托管 |
| **T1-HM-06** *(已达标—保持)* | [ComposerBox.tsx:2198,3162-3224](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.tsx#L3162-L3224) | 已使用 **`此计算机`** / **`选择项目`** / **`帮我批准`**；听写麦克风接入真实 `toggleDictation()`；右侧实时语音波形钮在无实时语音流后端时**诚实 `disabled` + `aria-disabled="true"` 置灰**（`开始新的语音聊天（暂不支持）` / `实时语音聊天暂不支持`），键入文字立即切为实心发送 `↑` | **完全符合「做不到的可以置灰，不要自己造新轮子」边界**；仅需清除 `T1-HM-05` 旧 CSS 干扰，确保双主题置灰视觉与官方原槽位像素一致 |

---

## 4. 审核单元 3：工作台其余界面 (`DiffDrawer` / `TerminalDock` / `BrowserToolbar` / `NewTabPage`)

### 4.1 右侧工作台与 Changes / Diff 视图 (`DiffDrawer.{tsx,css}`, `DiffDrawerWorkspace.css`)

官方来源：`397404.e544180638.js`、`397775.696d6be6e1.js`、`809359.42e460e4b3.js`、`223148.86d477b067.js`、`219816.ac05311c1b.js`、`737356.03f13c33e7.js`。

| 缺陷编号 | 级别 | 本仓源码位置 | 本仓现状与自造轮子 | 官方 `26.1120` 精确行为与 `zh-CN` |
|---|---|---|---|---|
| **T1-DF-01** | **P0 / CW** | [DiffDrawer.tsx:3506-3643](file:///d:/Repos/codex-desktop-native/src/components/DiffDrawer.tsx#L3506-L3643) | `.diff-mode-bar` 一口平铺 **13 枚按钮**（`本轮改动`/`未提交`/`未暂存`/`已暂存`/`分支对比`/`提交历史` + `统一`/`并排`/`换行`/`git apply`/`复制 Patch`/`…`/`刷新`），在 520px 宽抽屉内强行折成 2–3 排杂乱按钮墙 | 官方 `397775 @26186` + `223148` + `809359`：顶部严格为**单行紧凑工具栏**——左侧仅放 **1 枚「查阅来源 (`codex.review.header.source`)」下拉器**（内含 `最近一轮` / `分支` / `未提交` / `未暂存` / `已暂存` / `提交 ▸` 飞出子菜单）；右侧仅放 **`刷新`** + **「“变更”选项 (`…`)」菜单**（内含 `自动换行`、`切换统一/并排/自动`、`展开/折叠全部差异`、`隐藏空白字符`、`复制 git apply 命令` 等）+ **`Git 操作` 下拉/按钮** + **`显示/隐藏文件`** |
| **T1-DF-02** | **P0 / CW** | [DiffDrawer.tsx:3588-3595](file:///d:/Repos/codex-desktop-native/src/components/DiffDrawer.tsx#L3588-L3595) | 自造独立按钮 **`复制 Patch`**，且把 `git apply` 摆在一级工具栏 | **拆除 `复制 Patch` 自造轮子**；将 `复制 git apply 命令`（`codex.review.copyGitApplyCommand`）移入 `…`（`“变更”选项`）菜单 |
| **T1-DF-03** | **P0 / CW** | [DiffDrawer.tsx:3982-4123](file:///d:/Repos/codex-desktop-native/src/components/DiffDrawer.tsx#L3982-L4123) | 底部常驻 `.diff-commit-dock`（含输入框、`生成`、`提交`、`提交并推送 ↑`、`推送`、`PR`、`--force-with-lease` 复选框及教学提示语），永久吞掉 95–120px Diff 可视高度 | 官方 `397404 @42631`：无底部常驻提交面板！`提交`（`localConversation.gitActions.commit`）、`推送`（`push`）、`创建分支`（`createBranch`）、`创建 PR`（`localConversationPage.createPrModal.title`）收纳于顶栏紧凑 Git 操作菜单，点击 `提交` / `创建 PR` 弹出标准圆角对话框（内含提交说明输入框、生成按钮、`--force-with-lease` 偏好及草稿开关） |
| **T1-DF-04** | **P1 / CW** | [DiffDrawer.tsx:760-765](file:///d:/Repos/codex-desktop-native/src/components/DiffDrawer.tsx#L760-L765) | 默认固定不可关闭的 4 个标签：`新标签页`、`变更`、`文件`、`摘要` | 官方 `728869#fDT1`：**摘要是顶栏弹层**，绝非右侧工作台常驻 Tab！去除常驻 `摘要` 标签（保留 `变更` / `文件` / 按需打开的新标签页、侧边聊天、子智能体），同时将「变更」计数与空态对齐 |
| **T1-DF-05** | **P1** | [DiffDrawer.tsx:3513,3542,3549,3701-3718](file:///d:/Repos/codex-desktop-native/src/components/DiffDrawer.tsx#L3701-L3718) | 非官方文案：`本轮改动`/`分支对比`/`提交历史`；空态写 `没有已暂存的更改`、`工作树干净，没有未提交更改`、`当前无文件差异` | 严格替换官方 `zh-CN`：`最近一轮` / `分支` / `提交`；空态：`尚无文件更改` + `此项目中的更改将显示在此处。`；已暂存空态：`无暂存更改` + `接受编辑内容并暂存`；未暂存空态：`无未暂存更改` + `代码更改将在此处显示`；非 Git 仓：`创建 Git 代码仓库` + `追踪、审阅和撤销此项目的更改。` |
| **T1-DF-06** | **P2** | [DiffDrawer.css:7,53,702-711](file:///d:/Repos/codex-desktop-native/src/components/DiffDrawer.css#L7-L53) | Dark `--wb-divider: rgba(255,255,255,0.1)` 略亮；`.primary-btn.compact` 始终用蓝色 `#3a83f7` | Dark 分割线对齐 `rgba(255,255,255,0.08)`（与 `home-dark` 一致）；Light 分割线 `rgba(26,28,31,0.08)`；无 Git/未连 GitHub 时 `创建 PR` 在菜单内**原位置灰**（`disabled` + 原因提示）；`…` 菜单内暂未实现的 `加载完整文件` / `词级差异` / `隐藏导入内容` **诚实置灰**（不假勾选） |

### 4.2 终端面板 (`TerminalDock.{tsx,css}`)

官方来源：`49792.d8d33ace73.js @8281505`（底部面板合并拓扑）、`110788.f3ba8fcee7.js`（终端错误态）、`72421.8bed3d7256.js`（源目录提示与工作区警告）、`317059.19bd1c26b1.js`（标签命名）。

| 缺陷编号 | 级别 | 本仓源码位置 | 本仓现状与自造轮子 | 官方 `26.1120` 精确行为与处置 |
|---|---|---|---|---|
| **T1-TM-01** | **P0 / CW** | [TerminalDock.tsx:963-1040](file:///d:/Repos/codex-desktop-native/src/components/TerminalDock.tsx#L963-L1040) | 点击 `···` 后在终端上方展开一条厚重二层工具栏 `.terminal-session-actions`，内塞自造 **`A-`** / **`A+`** 局部字号钮、**`^C`** 文字钮、两个原生 `<select>` 下拉框与 CWD 文本条 | **拆除自造 `A-`/`A+` 与 `^C` 按钮**（字号统一跟随外观设置 `--font-code-size`，中断直接由 xterm 处理真实 `Ctrl+C`）；将 Shell 切换、停靠位置（左侧/右侧/底部）、清空屏幕收敛为标准**浮层菜单（`role="menu"`, `r=14px`）**，不再把终端画布向下顶出一整行工具栏 |
| **T1-TM-02** | **P1** | [TerminalDock.tsx:956](file:///d:/Repos/codex-desktop-native/src/components/TerminalDock.tsx#L956) | 更多按钮写死纯文本 **`···`** | 替换为 `<EllipsisIcon size={14} />` |
| **T1-TM-03** | **P1** | [TerminalDock.tsx:396,656](file:///d:/Repos/codex-desktop-native/src/components/TerminalDock.tsx#L396) | 退出提示中英混排 **`[进程已退出 Process exited]`**；默认标签名 `${shell} 1` | 改为官方 `zh-CN`：**`Shell 已退出`**（`cloudTerminal.shellExited`）；无自定义名且单目录时优先显示工作区目录基名或 **`终端 {index}`**（`terminal.tabs.title` `317059 @17905`）；加载失败显示官方错误态：`终端出错` / `请尝试重新加载终端以继续` / `重新加载`（`terminal.error.*`） |
| **T1-TM-04** | **P2** | [TerminalDock.css:7,132](file:///d:/Repos/codex-desktop-native/src/components/TerminalDock.css#L7-L138) | Dark `--term-divider: rgba(255,255,255,0.1)`；右侧停靠时头栏高 `38px`，与右侧 `DiffDrawer` 顶栏 `46px` 不齐平 | Dark `--term-divider` 对齐 `rgba(255,255,255,0.08)`；右侧/左侧停靠模式头栏对齐 **`46px`**（底部停靠保持紧凑 `38px`） |

### 4.3 内置浏览器工具栏 & 新标签页 (`BrowserToolbar.{tsx,css}`, `NewTabPage.tsx`)

官方来源：`994130.9462135a5c.js`（`@175294..202000`）与 `252956.11639729df.js`（`@31809`）。

| 缺陷编号 | 级别 | 本仓源码位置 | 本仓现状与自造轮子 | 官方 `26.1120` 精确行为、文案与置灰边界 |
|---|---|---|---|---|
| **T1-BR-01** | **P1 / CW** | [BrowserToolbar.tsx:265-275](file:///d:/Repos/codex-desktop-native/src/components/BrowserToolbar.tsx#L265-L275) | `…` 更多菜单塞入 **`关闭当前标签页`**（官方不存在于浏览器选项菜单，关闭在标签页 `×`）；缺少 **`浏览器设置`** 直达入口（`/settings/browser-use`） | **拆除 `关闭当前标签页`**；按 `994130 @193500..202000` 梳理菜单：可用项 `复制页面地址`、`在外部浏览器中打开`、`浏览器设置`（跳转 `/settings/browser-use`）；无底层 Chromium 宿主 API 支撑的官方菜单项（`在页面中查找`、`缩放`、`打印`、`扩展程序`、`历史记录`、`清除浏览数据`）**诚实置灰 (`disabled`) 或按宿主能力隐藏，绝不伪造弹窗** |
| **T1-BR-02** | **P1** | [BrowserToolbar.tsx:133,139,177,184,191](file:///d:/Repos/codex-desktop-native/src/components/BrowserToolbar.tsx#L133-L197) | 非官方文案：`后退`、`重新加载`、`查看站点信息`、`更多选项`；下载按钮 tooltip 写研发口吻 **`"下载历史将在后续阶段提供"`** | 严格对齐官方 `zh-CN`：**`返回`**（`thread.browser.back`）、**`前进`**（`next`）、**`重新加载页面`** / **`停止加载`**（`reload`/`stop`）、**`查看网站信息`**（`viewSiteInformation`）、**`下载`**（`downloads`，置灰 tooltip 改为简洁用户语 **`"内置浏览器暂不支持下载管理"`**）、**`浏览器选项`**（`options`） |
| **T1-BR-03** | **P1 / CW** | [BrowserToolbar.tsx:222-226](file:///d:/Repos/codex-desktop-native/src/components/BrowserToolbar.tsx#L222-L226) | 站点信息弹层底部堆砌技术实现术语（`"独立资料目录，仅允许 http/https/about:blank，无宿主 IPC 权限"`） | 精简为面向用户的安全连接说明（`https:` 显示安全连接信息，`http:` 显示 **`连接不安全`** `thread.browser.notSecure`） |
| **T1-BR-04** | **P2** | [BrowserToolbar.css:1-13,61-96](file:///d:/Repos/codex-desktop-native/src/components/BrowserToolbar.css#L1-L96) | 弹层 `border-radius: 10px`、浅色下用 `--bg-tertiary`（发灰 `#f0f0f0`） | 弹层升级 `border-radius: 14px`，浅色底色 `#ffffff`、暗色 `#282828`，按钮圆角 `8px` |
| **T1-BR-05** | **P2** | [NewTabPage.tsx:95,123](file:///d:/Repos/codex-desktop-native/src/components/NewTabPage.tsx#L95-L123) | 区块标题写自造 `工具` / `最近` | 对齐 `252956 @31809` 官方 `zh-CN`：**`打开`**（`threadWorkspace.newTab.shortcuts.heading`）与 **`推荐`**（`threadWorkspace.newTab.createdInChat.heading`）；地址栏占位 `搜索文件或输入 URL`（`threadWorkspace.newTab.search.placeholder`） |

---

## 5. 审核单元 4：全局搜索 / Spotlight、Quick Chat 与 Mini Pet

### 5.1 全局搜索 / Spotlight (`QuickSearchModal.tsx` + `styles.css:5688-6004`)

官方来源：`796914.3ceb0efdf8.js`（`SpotlightPage`）、`864349.8287cf82a4.js`（`UnifiedSearchDialog`）、`03cab96bc3b0.css`（`.command-menu-dialog`）与实机截图 [04-sidebar-search.png](file:///d:/Repos/codex-desktop-native/.ref/parity/interactive/P01/official/04-sidebar-search.png)。

- **`/worktrees` 残留核查结果**：[QuickSearchModal.tsx:1032-1035](file:///d:/Repos/codex-desktop-native/src/components/QuickSearchModal.tsx#L1032-L1035) 已正确指向 `settingsSections` 中的 `slug: "worktrees"`（即 `/settings/worktrees`），不再指向独立 `/worktrees`；[App.tsx:9307,11787](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11787-L11791) 的遗留重定向已将任何 `worktrees` 路由安全转入 `settings` → `worktrees`。唯一待彻底清理的孤儿文件是已标 `@deprecated` 的 [WorktreesView.tsx](file:///d:/Repos/codex-desktop-native/src/components/WorktreesView.tsx)（可在 Tier 0/P08 收口时移除）。

| 缺陷编号 | 级别 | 本仓源码位置 | 本仓现状与自造轮子 | 官方 `26.1120` 精确真值与处置 |
|---|---|---|---|---|
| **T1-QS-01** | **P0 / CW** | [QuickSearchModal.tsx:741-832](file:///d:/Repos/codex-desktop-native/src/components/QuickSearchModal.tsx#L741-L832) | 空查询 `root/all` 模式默认塞入 **8 项**（多出 `运行启动服务 (npm run dev)`、`运行单元测试`、`运行构建编译`、`打开项目中心`、`打开设置中心`、`复制最后一个代码块`、`切换聊天…`、`搜索文件`），完全淹没官方极简首屏 | 官方 `864349 @98466` + [04-sidebar-search.png](file:///d:/Repos/codex-desktop-native/.ref/parity/interactive/P01/official/04-sidebar-search.png)：空查询 `全部` 标签下 `快捷操作` **严格仅展示 2 项**：① **`新聊天`**（`codex.command.newThread`, `Ctrl+N`）② **`打开文件夹`**（`codex.command.openFolder`, `Ctrl+O`）！其余脚本/命令仅在输入查询词或切到 **`操作`** 标签时出现 |
| **T1-QS-02** | **P0** | [styles.css:5707-5765](file:///d:/Repos/codex-desktop-native/src/styles.css#L5707-L5765) | 对话框宽 **`620px`**（比官方宽 **+100px**！）；输入栏底色 `--bg-secondary` 与列表 `--bg-tertiary` 强对比割裂；结果行图标套蓝色方底盒（`.quick-search-row-icon` `28×28` 蓝图标） | `03cab96bc3b0.css` + [04-sidebar-search.png](file:///d:/Repos/codex-desktop-native/.ref/parity/interactive/P01/official/04-sidebar-search.png)：宽 **`min(520px, 92vw)`**、列表 `max-height: 300px`、整体单一平面底色（Dark `#212121` / Light `#ffffff`）、`border-radius: 16px`、结果行图标无方底盒且为中性 `16px` 单色 `text-secondary` |
| **T1-QS-03** | **P1** | [QuickSearchModal.tsx:1436-1446,1541,1606](file:///d:/Repos/codex-desktop-native/src/components/QuickSearchModal.tsx#L1436-L1608) | 多处非官方文案：根占位写 `"搜索聊天或运行命令"`；第 4 标签写 `"空间"`；清空按钮 `aria-label="清除搜索"`；空态写 `"未找到匹配项"`；`act-new-chat` 写 `"新建聊天会话"` | 严格对齐 `864349` 官方 `zh-CN`：根占位 **`搜索 ChatGPT`**（或操作态 **`搜索操作`** / 聊天态 **`搜索聊天`** / 资料空间态 **`在资料空间中搜索`** / 文件态 **`搜索文件`**）；5 标签严格为 **`全部 / 操作 / 聊天 / 资料空间 / 文件`**；清空 `aria-label` 改为 **`清空搜索`**；空态统一 **`无匹配项`**；新建项标题改为 **`新聊天`** |
| **T1-QS-04** | **P1** | [QuickSearchModal.tsx:989-1151](file:///d:/Repos/codex-desktop-native/src/components/QuickSearchModal.tsx#L989-L1151) | 全部 27 条设置搜索项带有自造双语括号与过期译名（如 `虚拟宠物伴侣 (Mini & Pets)`、`存储空间与数据清理 (Storage & Cleanup)`、`生命周期挂钩 (Lifecycle Hooks)`、`常规设置 (General Settings)`） | 拆除全部括号英文后缀（英文关键词继续留在 `keywords` 供检索），标题 1:1 对齐官方 `zh-CN` 侧栏译名（`常规`、`外观`、`通知`、`语音`、`配置`、`个性化`、`迷你界面和智能伙伴`、`键盘快捷键`、`导入`、`已归档的聊天`、`ChatGPT 存储空间`、`插件`、`电脑操控`、`应用快照`、`浏览器`、`钩子`、`连接`、`代码审查`、`Git`、`环境`、`Worktrees`、`模型提供商`、`使用情况和计费`、`账户`、`个人资料`） |
| **T1-QS-05** | **P1** | [QuickSearchModal.tsx:1295-1346,1417](file:///d:/Repos/codex-desktop-native/src/components/QuickSearchModal.tsx#L1295-L1424) | `Tab` 仅在分组间跳跃而非切换底部 5 个搜索范围；`root` 模式下点击结果后 `onClose()` 清空 `lastActiveElementRef`，而仅 `dismiss()`（Esc / 点击遮罩）恢复焦点——需保证 `Escape` 与关闭遮罩 100% 还焦且带中文 IME `isComposing` 守卫 | 按 `codex.commandMenu.searchKeyboardHint`（`按 Tab 切换搜索范围；按 F6 将焦点移至搜索选项`）：支持 `Tab` / `Shift+Tab` 切换 5 个搜索范围（或在列表内保留清晰键盘约定且无焦点陷阱），`Escape` 关闭必还焦到打开前的触发元素 |

### 5.2 Quick Chat / 快捷提问弹窗 (`HotkeyWindow.{tsx,css}` + `App.tsx:11641-11679,13507-13528`)

官方取证结论：全量核查 `886197.c743fd93b0.js` 全部 76 条路由与 `49792` 命令注册表——**官方 `26.1120.6357.0` 不存在独立的 `/hotkey-window` 模态弹窗，也不存在文件菜单中的「快捷聊天窗口（开发入口）」**。官方的轻量快捷提问由 `/avatar-overlay`（Mini Pet 快捷输入胶囊 `898589`）承载，多窗口聊天则通过「在新窗口中打开」（`openThreadInNewWindow`）承载。

| 缺陷编号 | 级别 | 本仓源码位置 | 本仓现状与自造轮子 | 处置要求 |
|---|---|---|---|---|
| **T1-HK-01** | **P0 / CW** | [AppTitleBar.tsx:31](file:///d:/Repos/codex-desktop-native/src/components/AppTitleBar.tsx#L31) | 文件菜单暴露 `"快捷聊天窗口（开发入口）"` | **彻底拆除该开发菜单项** |
| **T1-HK-02** | **P0** | [HotkeyWindow.css:8-11,30-31,71,114,185-218](file:///d:/Repos/codex-desktop-native/src/components/HotkeyWindow.css#L8-L218) | 硬编码大量纯暗色值（`#1e1e20`、`#252528`、`#fff`、`rgba(255,255,255,0.08)`），**浅色模式下白字配白底 / 黑块错乱完全不可用** | 全部迁移至设计系统双主题 Token（`--bg-main` `#181818`/`#ffffff`、`--bg-tertiary`、`--border-subtle`、`--text-primary`、`--text-secondary`），按钮 `28×28px` 圆角 ghost 态，输入区去多余嵌套黑框 |
| **T1-HK-03** | **P1** | [HotkeyWindow.tsx:25,37,57](file:///d:/Repos/codex-desktop-native/src/components/HotkeyWindow.tsx#L25-L57) | 标题/无障碍标签硬编码 `"Codex Light"` 与 `"Codex Light 快捷提问窗口"` | 统一品牌文案为 **`Codex`**（`aria-label="Codex 快捷聊天窗口"`）；空态文案 `"开始新的聊天"` 对齐 `新聊天`；确认 `Escape` 关闭且非 IME 组字时还焦原元素 |

### 5.3 Mini Pet 迷你界面与智能伙伴 (`MiniPetWidget.tsx` + `styles.css:5436-5683`)

官方来源：`268134.7ec32865a9.js`（`AvatarOverlayNativePage`）、`898589.0e65f8629c.js`（`QuickChatBar`）、`29bd17e50f11.css`（`.QuickChatMaterial-fCbz16` / `.avatar-mascot`）。

| 缺陷编号 | 级别 | 本仓源码位置 | 本仓现状与缺陷 | 官方 `26.1120` 精确真值与处置 |
|---|---|---|---|---|
| **T1-PT-01** | **P0** | [MiniPetWidget.tsx:284-290,372,384,397,407](file:///d:/Repos/codex-desktop-native/src/components/MiniPetWidget.tsx#L280-L410) | **大量残留英文硬编码与非官方文案**：状态徽标写 **`"Working..."`** / `"等待审批"` / `"已完成"` / `"执行失败"`；输入框占位写 **`"Ask Codex anything..."`**；按钮 tooltip 写 **`"Send message (Enter)"`** / **`"Mini & Pets settings"`** / **`"Close Quick Chat (Esc)"`** | 100% 替换官方 `zh-CN`：状态徽标 **`正在运行`**（`avatarOverlay.statusRunning`）/ **`需要输入`**（`statusWaiting`）/ **`就绪`**（`statusReview`）/ **`已拦截`**（`statusFailed`）；占位符 **`随心输入`**（`homePage.composer.placeholder.askAnything.v2`）；按钮提示 **`发送消息`**（`avatarOverlay.quickChatBar.send`）/ **`迷你界面和智能伙伴设置`** / **`收起快捷聊天 (Esc)`** |
| **T1-PT-02** | **P0** | [styles.css:5449-5682](file:///d:/Repos/codex-desktop-native/src/styles.css#L5449-L5682) | 胶囊高 `42px`、`r=21px`；全套硬编码暗色背景与白字（`rgba(30,30,32,0.92)`、`#ffffff`、`rgba(255,255,255,0.14)`），**浅色模式下悬浮胶囊与状态徽标突兀发黑** | 对齐 `29bd17e50f11.css` `.QuickChatMaterial-fCbz16`：**高 `40px`、`r=20px`、`padding: 6px 6px 6px 14px`、`gap: 12px`**；补齐双主题（Light 白玻璃 `rgba(255,255,255,0.92)` + 黑发送钮 `#0d0d0d` + 深灰字 `#1a1c1f`；Dark 深玻璃 `rgba(34,34,34,0.92)` + 白发送钮 `#ffffff`）；状态徽标对齐 `light-dark(#ff8d28bf,#ff9230bf)`（注意）与 `light-dark(#34c759bf,#30d158bf)`（就绪） |
| **T1-PT-03** | **P1** | [MiniPetWidget.tsx:202-206](file:///d:/Repos/codex-desktop-native/src/components/MiniPetWidget.tsx#L202-L206) | 在快捷输入内按 `Escape` 仅调用 `setExpanded(false)`，**焦点丢失到 `document.body`** | 保存 `avatarBtnRef`，按 `Escape` 收起胶囊后调用 `avatarBtnRef.current?.focus({ preventScroll: true })` 严格还焦；同步给 `input`、`button` 补齐 `aria-label` |
| **T1-PT-04** | **P2 / 置灰边界** | [MiniPetWidget.tsx:319-413](file:///d:/Repos/codex-desktop-native/src/components/MiniPetWidget.tsx#L319-L413) | 相比 `898589` `QuickChatBar` 缺少「开始语音聊天」槽位（且上方 `.quick-chat-pill-bar` 与胶囊内设置/关闭按钮存在重复） | 去除胶囊内与上方工具条重复的 `设置` 图标冗余；如需保留官方 `898589` 实时语音图标槽位（`avatarOverlay.quickChatBar.startVoice` = `开始语音聊天`），必须 **`disabled` 诚实置灰**（tooltip `"实时语音聊天暂不支持"`），绝不伪造语音通话 |

---

## 6. Tier 1 自造轮子拆除总表 & 诚实置灰边界总表

### 6.1 必须拆除的自造轮子清单（8 项）

| 编号 | 文件与精确行号 | 自造轮子内容 | 处置动作 |
|---|---|---|---|
| **T1-CW-01** | [NavigationRail.tsx:130-151,472-519](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L472-L519) | Explore 弹层塞入 `Sites 托管`、`云开发环境`、`收件箱`、`已归档的聊天`（原 `CW-05`；`Worktrees` 已移出） | 彻底移除，恢复官方 8 项顺序（`项目 / 图像 / 财务 / 地图 / 购物 / GPT / 学习 / 代码审查`） |
| **T1-CW-02** | [AppTitleBar.tsx:31](file:///d:/Repos/codex-desktop-native/src/components/AppTitleBar.tsx#L31) | 文件菜单项 `"快捷聊天窗口（开发入口）"` | 彻底删除（生产菜单禁止暴露开发入口） |
| **T1-CW-03** | [DiffDrawer.tsx:3506-3643](file:///d:/Repos/codex-desktop-native/src/components/DiffDrawer.tsx#L3506-L3643) | 13 枚平铺按钮墙 + 非官方 **`复制 Patch`** 按钮 | 拆除 `复制 Patch`，收拢为官方单行「查阅来源」下拉 + `…`「“变更”选项」菜单 + 「Git 操作」菜单 |
| **T1-CW-04** | [DiffDrawer.tsx:3982-4123](file:///d:/Repos/codex-desktop-native/src/components/DiffDrawer.tsx#L3982-L4123) | 底部常驻多行 `.diff-commit-dock` 表单与教学提示条 | 拆除底部常驻表单，迁移 `提交` / `创建 PR` 至顶栏触发的标准对话框 |
| **T1-CW-05** | [DiffDrawer.tsx:764](file:///d:/Repos/codex-desktop-native/src/components/DiffDrawer.tsx#L764) | 右侧工作台不可关闭的常驻 `摘要` 标签页 | 拆除常驻 `摘要` Tab（摘要归属顶栏弹层 `728869#fDT1`） |
| **T1-CW-06** | [TerminalDock.tsx:1009-1039](file:///d:/Repos/codex-desktop-native/src/components/TerminalDock.tsx#L1009-L1039) | 终端自造 `A-` / `A+` 局部字号按钮与 `^C` 文字按钮 + 展开占行条 | 拆除 `A-`/`A+`/`^C`，操作收敛至浮层菜单 |
| **T1-CW-07** | [BrowserToolbar.tsx:265-275](file:///d:/Repos/codex-desktop-native/src/components/BrowserToolbar.tsx#L265-L275) | 浏览器 `…` 菜单自造 `关闭当前标签页` 与技术细节免责声明段落 | 移除 `关闭当前标签页` 与开发术语，补齐 `浏览器设置` |
| **T1-CW-08** | [QuickSearchModal.tsx:755-832](file:///d:/Repos/codex-desktop-native/src/components/QuickSearchModal.tsx#L755-L832) | 空查询 `全部` 首屏塞入 6 项自造默认操作（npm scripts 等）+ 27 项双语括号设置名 | 空查询 `快捷操作` 收敛为官方 2 项（`新聊天`、`打开文件夹`），设置检索名去除英文括号 |

### 6.2 诚实置灰边界总表（保留官方原槽位，绝不造假能力）

| 区域 | 官方控件 / 槽位 | 置灰条件 | 表现规范（Dark & Light） |
|---|---|---|---|
| **Explore 弹层 (`CW-05`)** | `财务`、`地图`、`购物`（带 `新功能` 标）、`学习` | 无 ChatGPT 消费级云端页面/服务能力 | 原位渲染行，`disabled` + `aria-disabled="true"`、`opacity: 0.42`、禁止点击与置顶、tooltip `仅在 ChatGPT 云端可用` |
| **Home / Thread Composer** | 右下实时语音波形钮（`开始新的语音聊天`） | 无 OpenAI Realtime Voice WebRTC 宿主 | 原位 `28×28` 实心圆钮 `disabled` + `opacity: 0.38`（`ComposerBox.tsx:3214-3224` 已落地），tooltip `实时语音聊天暂不支持`；左侧听写麦克风保留真实可用 |
| **Changes / Diff 视图** | `…` 菜单内 `加载完整文件` / `词级差异` / `隐藏导入内容`；Git 菜单内 `创建 PR` | 尚未接入对应后端能力或无 GitHub 远端/CLI 认证时 | 原位 `disabled` 置灰 + 简短原因 tooltip，不出现无响应点击或假成功吐司 |
| **BrowserToolbar** | 地址栏尾部 `下载` 图标；`…` 菜单中宿主未暴露 API 的项（`扩展程序` / `设备工具栏` / `打印` / `密码和自动填充` / `历史记录` / `清除浏览数据`） | WebView2 子视图无对应 Chromium 管理接口 | `下载` 原位 `disabled`（tooltip `内置浏览器暂不支持下载管理`）；菜单项按诚实置灰或隐藏，绝不弹出空壳假页 |
| **Mini Pet QuickChatBar** | `开始语音聊天` 图标槽位（若渲染） | 无 Realtime Voice 后端 | 原位 `disabled` 置灰，tooltip `实时语音聊天暂不支持` |

---

## 7. 零文件重叠并行实施计划（4 条互斥 Track）与验收清单

为支持多代理并发执行且**零合并冲突**，严格按文件归属拆分为 **4 条完全互斥的实施轨道**（没有任何文件跨越两条轨道）：

| 轨道 | 独占修改文件（严格互斥） | 核心交付任务 | 依赖关系 |
|---|---|---|---|
| **Track T1-A**<br>Rail / Explore / Profile / Titlebar | `src/components/NavigationRail.tsx`<br>`src/components/NavigationRail.css`<br>`src/components/AppTitleBar.tsx`<br>`src/components/AppTitleBar.css` | ① 完成 `CW-05`：拆除 4 项自造 Explore 项、恢复官方 8 项精确顺序与 `zh-CN`、消费级 4 项诚实置灰、Rail `"Space"` → `"资料空间"`、修复圆角与整行悬停。<br>② Profile 菜单 `显示/隐藏智能伙伴` 文案、Help 完整子菜单、登出确认框。<br>③ `AppTitleBar` 拆除 `"快捷聊天窗口（开发入口）"`、校准按钮顺序/坐标/圆形悬停态及 `Codex` 品牌名。 | 零依赖，可立即并行 |
| **Track T1-B**<br>Shell Token / Sidebar / Home `01H` / `App.tsx` | `src/styles.css`<br>`src/components/CodexSidebar.tsx`<br>`src/components/Icons.tsx`<br>`src/components/ComposerBox.css`<br>`src/App.tsx` | ① 修复全局 Dark/Light 色阶（`--app-titlebar-height: 46px`、`--bg-titlebar/--bg-nav-rail/--bg-sidebar: #151515` Dark / `#ffffff` + `#ededed` 发丝线 Light、`--bg-tertiary` Light `#ffffff`），清除 `styles.css:725-850` 废弃 Composer 规则。<br>② `CodexSidebar` 对齐 `没有项目` / `无聊天` / 模式切换描述 / `24×24` 工具按钮 / 替换 `✏️`/`🗑️` Emoji。<br>③ `Icons.tsx` `CodexHomeIcon` 默认改为 `48px`；`styles.css` `.home-greeting-title` `font-weight: 500`；`ComposerBox.css` 顶托盘 Dark `#282828` / Light `#f5f5f5`；`App.tsx` 移除 `open-hotkey-window` 菜单分发并接入顶栏 `显示标签页` 与登出确认。 | 零依赖，可立即并行 |
| **Track T1-C1**<br>Workbench Diff / Terminal / Browser | `src/components/DiffDrawer.tsx`<br>`src/components/DiffDrawer.css`<br>`src/components/DiffDrawerWorkspace.css`<br>`src/components/TerminalDock.tsx`<br>`src/components/TerminalDock.css`<br>`src/components/BrowserToolbar.tsx`<br>`src/components/BrowserToolbar.css`<br>`src/components/NewTabPage.tsx` | ① `DiffDrawer` 拆除 13 按钮墙、`复制 Patch`、底部常驻 `.diff-commit-dock` 与常驻 `摘要` Tab，重构为单行「查阅来源」下拉 + `…`「“变更”选项」+ 弹窗式 Git 提交/PR + 官方 `zh-CN` 空态。<br>② `TerminalDock` 拆除 `A-`/`A+`/`^C` 与占行展开条，收敛为浮层菜单 + `<EllipsisIcon />` + 纯中文 `Shell 已退出` + 46px 侧停靠头栏对齐。<br>③ `BrowserToolbar` & `NewTabPage` 对齐官方 `zh-CN`、移除 `关闭当前标签页`、补 `浏览器设置` 与诚实置灰提示。 | 零依赖，可立即并行 |
| **Track T1-C2**<br>QuickSearch / HotkeyWindow / MiniPet | `src/components/QuickSearchModal.tsx`<br>`src/components/QuickSearchModal.css` *(新建)*<br>`src/components/HotkeyWindow.tsx`<br>`src/components/HotkeyWindow.css`<br>`src/components/MiniPetWidget.tsx`<br>`src/components/MiniPetWidget.css` *(新建)* | ① `QuickSearchModal` 瘦身至 `520px`（专用 CSS 覆盖，不碰 `styles.css`）、默认空态 `快捷操作` 收敛为 `新聊天`/`打开文件夹` 2 项、修正 `搜索 ChatGPT`/`资料空间`/`清空搜索`/`无匹配项`、去 27 项设置英文括号、支持 Tab 切换范围与 Escape 还焦。<br>② `HotkeyWindow` 补全浅色/深色双主题变量并去 `"Codex Light"`。<br>③ `MiniPetWidget` 清零全部英文文案（`正在运行`/`需要输入`/`就绪`/`已拦截`/`随心输入`）、对齐 `40px/r=20px` 胶囊与双主题玻璃材质、补齐 Escape 还焦到头像按钮。 | 零依赖，可立即并行（专用组件 CSS 避免触碰 `styles.css`） |

### 7.1 Tier 1 验收硬门槛清单（`@verifier` 执行）

1. **静态与单元不变量**：
   - `npx tsc --noEmit`（0 error）
   - `npm run build`（0 error）
   - `node scripts/verify-shortcuts.mjs`（PASS）
   - `node scripts/verify-ui-parity-release.mjs`（PASS；注意同步更新受 `CW-05` / `DiffDrawer` / `QuickSearch` 故意拆除项影响的旧断言，绝不弱化真实回归）
   - `git diff --check`（exit 0）
   - `git -C D:\Repos\codex-app-offline status --short`（必须为空）
2. **双主题像素实机对照（`1280×860 @1x` + `960×700 @1x`，Dark + Light）**：
   - **Home `01H`**：与 `home-{dark,light}-1280x860.{png,json}` 逐像素 diff，验证顶栏 `46px`、Dark 外框 `#151515` < 主区 `#181818`（无蓝灰偏色）、Hero 图标 `48×48px`、`heading-xl` `28px/500`、Composer 顶托盘 `#282828`/`#f5f5f5`、语音钮置灰态。
   - **Explore `CW-05`**：截图验证 8 项精确顺序与 `zh-CN`、4 项消费级清晰置灰不可点、无 `Worktrees`/`Sites 托管`/`云开发环境`/`收件箱`/`已归档的聊天`。
   - **Workbench（Diff / Terminal / Browser）**：Dark + Light 截图验证 Changes 单行头栏无折行按钮墙、无底部常驻提交条、Terminal 浮层菜单无 `A-/A+/^C`、BrowserToolbar 中文与置灰清晰、零横向溢出。
   - **QuickSearch / HotkeyWindow / MiniPet**：Dark + Light 截图验证 `520px` 搜索框仅 2 项默认快捷操作、5 标签为 `全部/操作/聊天/资料空间/文件`、`HotkeyWindow` 浅色可读、MiniPet `40px` 胶囊零英文残留且 `Escape` 正确还焦。
3. **原生交互闭环（`I1`–`I8`）**：
   - `consoleErrors === 0`、`docOverflowX === false`、`STRAY_PROCS === 0`，中文 IME 组字态下 `Enter`/`Escape` 不误提交、不误关闭弹窗；完成后还原干净无 CDP Debug EXE 并登记 SHA-256。
