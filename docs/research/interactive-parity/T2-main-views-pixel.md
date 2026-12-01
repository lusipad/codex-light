# Step 2 — Tier 2 全量二级主视图（`M01`–`M12`）只读取证审计与三轨并行像素复刻计划

> **用户硬性指令**：**「逐个页面对照，像素级复刻，包括功能、交互；做不到的可以置灰，不要自己造新轮子」**
> **官方只读基准（零修改）**：
> - Windows 官方 Codex App **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` `26.1120.50957`，`codexBuildNumber` `30866`）
> - 官方只读离线包资源：`D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\assets\`
> - 官方 `zh-CN` 词库：`webview/assets/locales/keys.4f006d52a0676d42.json.codex-gzip` + `zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`（共 `42,876` 词条，本文所有中文文案均直接按 Message ID 从此词库提取核实）
> - 主题与视口基准：Dark 画布 **`#181818`**（`var(--bg-main)`）、Light 画布 **`#ffffff`**（`[data-theme="light"]`），`1280×860 @1x`（宽窗）与 `960×700 @1x`（窄窗）
> **审计范围**：Tier 2 全量二级主视图 `M01`–`M10` 与 `M12` 消费级入口决策（注：**`M11` Profile** 已在 [P03-profile.md](P03-profile.md) 完成完整取证，本文仅列路由/侧栏交叉核对）
> **审计日期**：2026-12-01 · **模式**：严格只读取证（`src/`、`src-tauri/`、`D:\Repos\codex-app-offline` 零修改）

---

## 1. 全局壳层铁证：288px 侧栏显隐矩阵 & Explore 菜单对照（CW-05）

### 1.1 官方 `26.1120.6357.0` 侧栏模式数学规则（`rail-only` vs `rail-with-contextual-sidebar`）

静态追溯官方外壳布局链：
- `webview/assets/async/886197.c743fd93b0.js`（路由根表 `rw` + `tO.vW`）
- `webview/assets/async/308531.055a4ef666.js`（`h6Yf#AppLayoutRoute` → `a4` → `a$` → `nE.L`）
- `webview/assets/async/163341.a0e14d03d9.js`（`dmll#fS`：`P = eO.MF(location); M = !activityOpen && "rail-only" === P`；`dmll#hU` 渲染上下文侧栏）
- `webview/assets/async/49792.d8d33ace73.js`（**`d1ji#O(location, get, isExpanded)`** 与 **`preB#Ke` / `preB#IT`** 区域表）

**关键发现（当前本仓 [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11833) 的系统性结构缺陷）**：
当前 [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11833) 仅在 4 个路由隐藏 288px 聊天列表侧栏：
```tsx
collapsed={activeRoute === "settings" || activeRoute === "worktrees" || activeRoute === "profile" || activeRoute === "projects" || sidebarCollapsed}
```
导致进入 **`library`、`sites`、`images`、`gpts`、`archive`、`cloud-environments`、`cloud-create`、`code-review`/`review`（未连远端时）** 时错误地将 **288px 聊天列表侧栏** 留在左侧；而进入 **`scheduled`、`plugins`/`skills`** 时也错误展示了无关的「聊天历史」而非官方对应的上下文侧栏（在未实现专用上下文侧栏前，绝不能把无关的聊天列表硬塞在左侧压缩画布）。

| 单元 | 官方路由 | 官方 `preB#IT` Area / `preB#Ke.sidebar` | 官方 `d1ji#O` 侧栏模式 | 本仓现状 (`App.tsx:L11833`) | 本轮对齐决策（零造轮子） |
|---|---|---|---|---|---|
| **P07** | `/projects`（无 `?projectId`） | `null`（`routeKind="other"`） | **仅 52px Rail (`rail-only`)** | 已隐藏 288px | 保持 `rail-only` |
| **M01** | `/library`、`/library/*`、`/library/file/:id` | `null`（`routeKind="other"`） | **仅 52px Rail (`rail-only`)** | **错误显示 288px 聊天侧栏** | **隐藏 288px 侧栏（`rail-only`）**；注：官方 `/space`（Spaces Pages）有独立 `sidebar:"space"` 文档树侧栏，但本仓仅承载 `/library` 与清理页，故 `library`/`library-file` 严格 `rail-only` |
| **M02** | `/scheduled`、`/automations`、`/scheduled/:id` | `"scheduled"` (`sidebar:"scheduled"`) | 52px Rail + **288px 定时任务专属侧栏**（`任务列表 + 搜索 + 筛选 + 新建任务`） | **错误显示 288px 聊天侧栏**，且 `AutomationsView` 自身已是列表+详情布局 | **隐藏无关的 288px 聊天侧栏（`rail-only`）**，由 `AutomationsView` 全宽承接官方任务工作面（避免左 288px 聊天列表 + 右任务列表双侧栏碰撞） |
| **M03** | `/plugins`、`/plugins/:id`、`/skills` | `"customize"` (`sidebar:"customize"`) | 52px Rail + 288px Customize 侧栏（类别/管理导航）；`/plugins/:id/app/:tool` 为 `rail-only` | **错误显示 288px 聊天侧栏** | **隐藏无关的 288px 聊天侧栏（`rail-only`）**，让目录网格按 `1440px` 全宽铺开（与 `/projects`、`/sites` 视觉一致） |
| **M04** | `/pull-requests`、`/code-review` | `"code-review"` (`sidebar:"code-review"`) | **未连 GitHub/GitLab（`GhYL.ZP === true`）时强制 `rail-only`**；已连接时显示 Code Review 侧栏 | **错误显示 288px 聊天侧栏** | **隐藏 288px 聊天侧栏（`rail-only`）**，对齐官方未连接态及宽屏 diff 阅读空间 |
| **M05** | `/sites`、`/sites/:projectId` | `null`（`routeKind="other"`） | **仅 52px Rail (`rail-only`)**（仅 `/space/sites/*` 走 Space 侧栏） | **错误显示 288px 聊天侧栏** | **严格隐藏 288px 侧栏（`rail-only`）** |
| **M06** | `/inbox` → 重定向 `/scheduled`；`/activity` → `DesktopActivityRoute` | `/activity` 命中 `r.pathname === PC7y.LE` | `/inbox` **重定向 `/scheduled`**；`/activity` 为 `rail-with-contextual-sidebar`（或活动侧栏+通知主区） | `/inbox` 渲染自定义 `InboxView` 且留聊天侧栏 | 将 `inbox` 路由标为通知/活动工作面（保留 288px 侧栏或与 `/activity` 一致，且从 Explore 弹层移除非官方 `收件箱` 项，见 §1.2） |
| **M07** | `/images` | `null`（`routeKind="other"`） | **仅 52px Rail (`rail-only`)** | **错误显示 288px 聊天侧栏** | **严格隐藏 288px 侧栏（`rail-only`）** |
| **M08** | `/gpts`、`/gpts/editor/:gizmoId?` | `null`（`routeKind="other"`） | **仅 52px Rail (`rail-only`)** | **错误显示 288px 聊天侧栏** | **严格隐藏 288px 侧栏（`rail-only`）** |
| **M09** | `/archive` | `null`（`routeKind="other"`） | **仅 52px Rail (`rail-only`)** | **错误显示 288px 聊天侧栏** | **严格隐藏 288px 侧栏（`rail-only`）** |
| **M10** | `/cloud-environments/new`；`/remote/:taskId` → 重定向 `/` | `null`（`routeKind="other"`） | **仅 52px Rail (`rail-only`)** | **错误显示 288px 聊天侧栏** | **`cloud-environments` / `cloud-create` 严格隐藏 288px 侧栏（`rail-only`）**；`cloud-draft` / `cloud-new-chat` 属会话态保留聊天侧栏 |
| **M11** | `/profile`、`/u/:username`、`/w/:slug/:username` | `null`（`routeKind="other"`） | **仅 52px Rail (`rail-only`)** | 已隐藏 288px | 保持 `rail-only`（详见 [P03-profile.md](P03-profile.md)） |
| **M12** | `/finances`、`/maps`、`/shopping`、`/classes/*`、`/learning` | 见 §12 决策表 | `/shopping`、`/classes/*` 为 `rail-only`；`/maps/:id` 为 `home` | 未实现（合理） | **严禁造假页面**；按 §12 门控隐藏 |

> **关键联动检查**：[App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11689) 顶栏 `onToggleSidebar` 仅在 `settings` / `profile` 置 `undefined`，应同步覆盖全部强制 `rail-only` 的 Tier 2 路由（或在 `rail-only` 路由隐藏侧栏折叠按钮），避免点击「展开侧栏」按钮却无反应的假控件体验。

### 1.2 52px 左侧 Rail 与 Explore 弹层 `zh-CN` 译名及 CW-05 纠偏

官方 `163341.a0e14d03d9.js#dmll` (`eV.push`) 与 `zh-CN` 词库对照 [NavigationRail.tsx](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L446-L541)：

| 位置 | 当前本仓代码 (`NavigationRail.tsx`) | 官方 Message ID → 精确 `zh-CN` | 问题诊断与处置 |
|---|---|---|---|
| Rail #1 | `首页` (`L537`) | `sidebarElectron.homeNavigation` → **`首页`** | 对齐 |
| Rail #2 | **`Space`** (`L538`) | `sidebarElectron.spaceRouteNavLink` → **`资料空间`**；`sidebarElectron.libraryRouteNavLink` → **`资料库`** | **英文未汉化**！因本仓落地页为资料库，应改为 **`资料库`**（或开启 Space 语义时用 **`资料空间`**，严禁裸英文 `"Space"`） |
| Rail #3 | `定时任务` (`L539`) | `sidebar.scheduledTasks.destinationLabel` → **`任务`**（或定时任务页头） | 建议对齐官方 Rail 提示 **`任务`**（页内仍保留官方 `定时任务` 标题） |
| Rail #4 | `插件` (`L540`) | `sidebarElectron.rail.pluginsDestination` → **`插件`** | 对齐 |
| Explore `review` | `代码审查` (`L458`，默认固定) | `sidebarElectron.codeReviewRouteNavLink` → **`代码审查`** | 对齐（保持默认固定） |
| Explore `projects` | `项目` (`L466`) | `sidebarElectron.projectsNavLink` → **`项目`** | 对齐 |
| Explore `sites` | **`Sites 托管`** (`L474`) | `sidebarElectron.sitesRouteNavLink` → **`站点`** | **自造混合中英译名**！校准为 **`站点`** |
| Explore `images` | **`图像中心`** (`L482`) | `sidebarElectron.imagesRouteNavLink` → **`图像`** | **自造译名**！校准为 **`图像`** |
| Explore `gpts` | **`GPTs 探索与迁移`** (`L490`) | `sidebarElectron.gptsRouteNavLink` → **`GPT`** | **自造冗长译名**！校准为 **`GPT`** |
| Explore `cloud-environments` | `云开发环境` (`L496-L502`) | **官方 Explore 菜单无此项**（属 `设置 → 编码 → Codex 云端`） | **CW-05 自造轮子**：从 Explore 弹层移除（保留 `/cloud-environments/new` 深度路由与设置入口） |
| Explore `inbox` | `收件箱` (`L504-L511`) | **官方 Explore 菜单无此项**（`/inbox` 重定向 `/scheduled`；通知入口在顶栏/侧栏活动钮） | **CW-05 自造轮子**：从 Explore 弹层移除 |
| Explore `archive` | `已归档的聊天` (`L513-L519`) | **官方 Explore 菜单无此项**（属 `设置 → 数据与隐私 → 已归档的聊天` + `/archive` 路由） | **CW-05 自造轮子**：从 Explore 弹层移除 |

---

## 2. 跨视图公共像素与 CSS Token 诊断（全 10 页通用铁律）

基于全仓 `src/styles.css`（共 65 个全局 CSS 变量）对 M01–M10 全部 29 个 CSS 文件的静态核查，暴露出以下 **4 类共性像素缺陷**：

1. **未定义 CSS 变量导致背景/悬浮/边框透明失效（无 fallback！）**：
   - [SitesView.css](file:///d:/Repos/codex-desktop-native/src/components/SitesView.css#L575) / `#L579` / `#L585` / `#L592` / `#L599` / `#L604` / `#L606` / `#L635` / `#L638`：裸用未定义的 `var(--bg-surface)` 和 `var(--bg-surface-2)`（**无任何 fallback**，导致整个 Sites 页的卡片底色、行 hover 底色、缩略图占位底色、按钮底色、输入框底色全部退化为透明！）
   - [CloudEnvironmentsView.css](file:///d:/Repos/codex-desktop-native/src/components/CloudEnvironmentsView.css) 与 [CloudDraftView.css](file:///d:/Repos/codex-desktop-native/src/components/CloudDraftView.css#L65) / `#L112`：裸用未定义的 `var(--bg-surface)`、`var(--bg-surface-2)`、`var(--text-muted)`！
   - [LibraryStickyHeader.css](file:///d:/Repos/codex-desktop-native/src/components/LibraryStickyHeader.css#L22) / `#L28`：引用 `--header-collapse-offset` 无 fallback（依赖 JS 首次 ResizeObserver 注入前 `calc(-1 * var(--header-collapse-offset))` 无效）。
2. **缺失 Light 模式（`#ffffff`）样式覆盖**：
   - `SitesView.css`、`SiteSharingDialog.css`、`CloudDraftView.css`、`PluginDirectoryDetail.css`、`PluginDirectoryIncluded.css`、`PluginDirectoryOriginsView.css`、`SkillPreviewDialog.css`、`RemoteReviewView.css`、`LibraryPreviewPane.css`、`LibraryCleanupView.css` 均 **`[data-theme="light"]` 规则数为 0**！
3. **暗色模式底色混用 `--bg-primary` (`#212121`) 与 `--bg-main` (`#181818`)**：
   - 官方 `--color-surface` 在 Dark 下严格为 **`#181818`**（`var(--bg-main)`），Light 下为 **`#ffffff`**；仅浮层/弹窗使用 `#212121` / `#242424`。
   - 当前 `ArchiveView.css:L323,L408,L431`、`PluginDirectoryDetail.css:L6,L14`、`SkillPreviewDialog.css:L12,L53`、`SiteSettingsForm.css:L4,L14`、`SiteSlugSettings.css:L8`、`SiteSharingDialog.css:L1`、`CloudDraftView.css:L79` 混用了 `--bg-primary` 造成暗色断层。
4. **原生 `<dialog>` 与聚焦蓝框/圆角不一致**：
   - 官方页头统一遵循 `PkPj`（`107421.4f790b3047.js`）：`h1` 为 **`24px / 500 / line-height 28.8px`**（`min-h: 36px`），副标题 `14px / 430 / text-secondary`，粘性页头底边仅在滚动后显示 `1px solid var(--border-subtle)`，搜索框为 `32px` 高胶囊（`rounded-full`，`border-primary-outline`，背景透明），主操作按钮为实心高对比胶囊（Dark 白底黑字 / Light 黑底白字）。

---

## 3. M01 — 资料空间 / 资料库 (`Space` / `Library`)

### 3.1 官方 `26.1120.6357.0` 源码锚点与路由
- **官方路由**：`/library`、`/library/*`、`/library/file/:libraryFileId`（`LibraryPage`）；`/space`、`/space/:pageId`、`/spaces/new`、`/spaces/:spaceId`（Spaces Pages 工作区）。在 `886197.c743fd93b0.js@71439` 中，当 Spaces Pages 未启用且 Library 可用时定向 `/library`，否则定向 `/sites`。
- **官方 Chunk & 符号**：
  - `webview/assets/async/866034.cb138caa37.js`（`LibraryPage`：192 KB，网格/列表浏览、筛选、多选底栏、预览与编辑、拖拽上传、收藏夹/回收站）
  - `webview/assets/async/6070.7f515f5e7b.js`（`SpacesLandingRoute`：响应式 `1→6` 列网格 `aspect-7/5 rounded-3xl`）
  - `webview/assets/async/715507.f610c4534a.js`（`SpaceDetailRoute`：`--page-content-max-width: 1440px`、`px-14`、`heading-xl`、`min-h-15` 页头）
  - `webview/assets/async/10219.0cdac49036.js`（`SpacesWorkspaceBrowserRoute`）
- **侧栏模式**：`/library` 为严格 **`rail-only`**（52px Rail，隐藏 288px 侧栏）。

### 3.2 精确官方 `zh-CN` 文案（已从词库核实）
| 语义 | 官方 Message ID | 官方 `zh-CN` |
|---|---|---|
| 导航入口 | `sidebarElectron.libraryRouteNavLink` / `sidebarElectron.spaceRouteNavLink` | `资料库` / `资料空间` |
| 搜索框 | `libraryNext.search.label` | `搜索资料库` |
| 视图切换 | `libraryNext.view.grid` / `gridTooltip` / `list` / `listTooltip` | `网格视图` / `网格` / `列表视图` / `列表` |
| 登录/权限拒绝 | `libraryNext.access.denied` | `登录 ChatGPT 即可打开你的资料库` |
| 重试 / 下载 | `libraryNext.results.retry` / `libraryNext.actions.download` | `重试` / `下载` |
| 预览操作 | `imageSidePanel.share` / `library.favorites.add` / `libraryImagePreview.prompt` | `分享` / `添加到收藏夹` / `描述修改内容` |
| 批量操作 | `libraryNext.selection.chat` / `move` / `delete` / `restore` / `delete.forever` | `开始聊天` / `移动` / `删除` / `恢复` / `永久删除` |
| 拖拽上传提示 | `libraryNext.upload.dragInstructions` / `dropPrompt` | `添加任意内容` / `将任意文件拖放到此处，即可添加到你的资料库` |

### 3.3 Dark (`#181818`) & Light (`#ffffff`) 视觉与布局规格
- 画布背景：`var(--bg-main)`（Dark `#181818` / Light `#ffffff`），内容最大宽度 `1440px`（`max-w-(--page-content-max-width)`），水平内边距宽窗 `48px`（官方 Space 达 `px-14`=`56px`）、窄窗 `24px`。
- 页头：`min-height: 60px`，`h1` **`24px / 500 / 28.8px`**，右侧排列「网格/列表」图标切换（`28×28` 幽灵按钮）+ 胶囊搜索框（`h: 32px; rounded-full; bg: transparent`）+ 主操作/上传按钮槽位。
- 网格视图：响应式 1→6 列瀑布流/卡片网格，卡片 `border-radius: 14px`（官方 Space 缩略图 `rounded-3xl` / Library 文档卡 `rounded-xl`），`1px solid var(--border-subtle)`；列表视图无外框发丝线行（`min-height: 44px`，悬停浅圆角底）。
- 预览分栏（`LibraryPreviewPane`）：右侧滑入/分栏预览，`border-left: 1px solid var(--border-subtle)`，顶部操作条含下载、分享（置灰）、关闭。

### 3.4 本仓 `file:line` 精确差距清单
| 级别 | 文件与行号 | 现状缺陷 | 修复要求 |
|---|---|---|---|
| **P0** | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11833) | 进入 `library` / `library-file` 未收起 288px 聊天侧栏 | 将 `library`、`library-file` 加入 `collapsed` 判定（Track C 统配） |
| **P0** | [NavigationRail.tsx](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L538) | 图标提示写裸英文 `"Space"` | 校准为官方 `zh-CN` **`资料库`**（Track C 统配） |
| **P1** | [LibraryView.tsx](file:///d:/Repos/codex-desktop-native/src/components/LibraryView.tsx#L402) | 未登录/不可用态写 `"当前账号暂不支持资料库。"` | 对齐官方 `libraryNext.access.denied`：**`登录 ChatGPT 即可打开你的资料库`**（未登录时）与账号受限态区分 |
| **P1** | [LibraryView.css](file:///d:/Repos/codex-desktop-native/src/components/LibraryView.css#L105-L340) | 残留约 230 行旧版 `.library-tabs-bar` / `.category-chips` / `.cat-chip` / `.space-badge`（硬编码 `#10a37f`）死样式；L61 写死 `padding: 24px 32px` 与 `max-width` 缺失；引用未定义 `--padding-panel` | 清理未使用的旧轮子样式；统一主内容区 `max-width: 1440px; margin-inline: auto; padding-inline: 24px`（`>=1024px` 为 `48px`）并定义 `--padding-panel` |
| **P1** | [LibraryStickyHeader.css](file:///d:/Repos/codex-desktop-native/src/components/LibraryStickyHeader.css#L10) / `#L22` / `#L28` | `--header-collapse-offset` 无 fallback；`--app-shell-main-surface-top-start-radius` 未定义 | 为 `--header-collapse-offset` 补 `0px` fallback，确保首次渲染不出现粘性定位跳动 |
| **P1** | [LibraryPreviewPane.css](file:///d:/Repos/codex-desktop-native/src/components/LibraryPreviewPane.css#L1-L31) & [LibraryCleanupView.css](file:///d:/Repos/codex-desktop-native/src/components/LibraryCleanupView.css#L1-L59) | **0 条 `[data-theme="light"]` 规则**；`LibraryCleanupView.css:L41` 卡片用 `var(--bg-card)` 在浅色下灰重 | 补齐双主题（Dark `#181818` 表面 + `#242424` 浮层 / Light `#ffffff` 表面 + `rgba(26,28,31,0.08)` 发丝线） |
| **P1** | [LibraryView.tsx](file:///d:/Repos/codex-desktop-native/src/components/LibraryView.tsx#L375-L387) & [LibraryPreviewPane.tsx](file:///d:/Repos/codex-desktop-native/src/components/LibraryPreviewPane.tsx#L194) | 页头工具区缺少官方「上传」槽位、预览页头缺少官方「分享」「添加到收藏夹」槽位（且未实现本地图像编辑指令栏） | 按 §3.5 在官方原槽位补齐 `disabled` 置灰按钮 + 简洁中文提示，不自造假弹窗 |

### 3.5 自造轮子拆除与诚实置灰边界
- **拆除**：清理 [LibraryView.css](file:///d:/Repos/codex-desktop-native/src/components/LibraryView.css#L105-L340) 中旧版绿徽章 `.space-badge`、旧分段器 `.category-chips` 等残留死代码；不自造本地「假云端上传进度条」或「本地假分享链接」。
- **原槽位诚实置灰（`disabled` + 中文 `title`）**：
  - 页头工具栏（搜索框旁）：**`上传`** 按钮（`disabled`，`title="ChatGPT 云端资料库上传服务暂不可用"`）
  - 预览窗页头（下载按钮旁）：**`分享`** 按钮（`disabled`，`title="云端资料库分享链接服务暂不可用"`）与 **`添加到收藏夹`** 按钮（`disabled`，`title="云端收藏夹同步服务暂不可用"`）
  - 文件多选/行菜单中依赖云端写接口的「移动」「创建文件夹」若无远端权限，原位 `disabled` 置灰并注明原因。

---

## 4. M02 — 定时任务 (`Automations` / `Scheduled`)

### 4.1 官方 `26.1120.6357.0` 源码锚点与路由
- **官方路由**：`/scheduled`（主入口）、`/automations`（`886197@21191` `function e4()` 重定向至 `/scheduled`）、`/scheduled/:automationId`（带 `?automationId=...&automationSource=cloud` 重定向 `/scheduled`）。注：`45553.e22a90962f.js`（`AppgenAutomationsPage`）实际服务于 Sites 子路由 `/sites/:projectId/automations`，而主定时任务路由由 `163341#gGux` 的 `tL.Hp` + `tL.Co` 承载。
- **官方 Chunk & 符号**：
  - `webview/assets/async/793495.f66ccb69ea.js`（`VBjo#ScheduledLanding`：定时任务主落地页与任务会话流）
  - `webview/assets/async/637055.e25220c979.js`（`Q676#AutomationsLayoutPage`：管理视图与创建对话框）
  - `webview/assets/async/981868.4a31c09b8a.js`（任务配置表单：名称、说明、模型、运行环境/电脑、时区、RRULE 计划、触发器校验）
  - `webview/assets/async/761091.f1ff129bdf.js`（`ScheduledTaskEditDialog`、删除确认弹窗、紧凑频率摘要 `compactCadenceWithMinutes`）
  - `webview/assets/async/45553.e22a90962f.js`（`AppgenAutomationsPage`：Sites 内嵌定时任务页参考样式）
- **侧栏模式**：官方为 `sidebar:"scheduled"` 专属任务侧栏（非聊天列表）。本仓 `AutomationsView` 自身内置列表+配置工作面，故外层必须**隐藏无关的 288px 聊天侧栏（`rail-only`）**。

### 4.2 精确官方 `zh-CN` 文案（已从词库核实）
| 语义 | 官方 Message ID | 官方 `zh-CN` |
|---|---|---|
| Rail 提示 | `sidebar.scheduledTasks.destinationLabel` | `任务` |
| 搜索 / 筛选 | `scheduled.sidebar.searchTasks` / `scheduled.sidebar.filterTasks` / `scheduled.sidebar.filterBy` | `搜索定时任务` / `筛选任务` / `状态` |
| 状态选项 | `automations.scheduled.table.statusOption` | `已开启` / `已暂停` / `已完成` / `全部` |
| 创建按钮 | `scheduled.sidebar.create` / `createTaskOrGoal` | `新建任务` / `创建` |
| 空态 | `scheduled.sidebar.noScheduledTasks` / `noMatchingTasks` | `暂无任何定时任务` / `没有匹配的任务` |
| 行操作菜单 | `settings.automations.edit` / `runNow` / `delete` / `inbox.automations.pauseTooltip` / `resumeTooltip` / `scheduled.sidebar.share` | `编辑` / `立即运行` / `删除` / `暂停` / `继续` / `分享` |
| 运行记录状态 | `automations.runs.status` / `scheduled.sidebar.runs.empty` / `runs.error` | `正在运行` / `运行失败` / `本次运行无更新` / `运行已完成`；`暂无运行记录`；`无法加载运行记录` |
| 删除确认弹窗 | `inbox.automations.deleteConfirm.title` / `descriptionNoPeriod` / `cancel` / `confirm` | `删除 {name}？` / `这将永久删除定时任务，并停止日后的运行` / `取消` / `删除定时任务` |
| 表单校验提示 | `settings.automations.saveTooltip.requirement.*` | `添加任务名称` / `添加说明` / `选择运行位置` / `选择模型` / `修正计划` |

### 4.3 Dark (`#181818`) & Light (`#ffffff`) 视觉与布局规格
- 画布背景：`var(--bg-main)`（Dark `#181818` / Light `#ffffff`），主内容 `max-width: 960px`（[AutomationsView.css](file:///d:/Repos/codex-desktop-native/src/components/AutomationsView.css#L81) 已较接近），水平居中。
- 顶栏标题：`24px / 500`，右侧高对比主按钮（Dark 白底黑字 / Light 黑底白字），胶囊圆角 `9999px`，高度 `32px`。
- 列表行：`1px solid var(--border-subtle)` 发丝线分隔，无重外框卡片；状态徽标紧凑呈现；点击行展开右侧/内联详情与历史运行记录。
- 删除确认弹窗（`761091`）：圆角 `16px`，标题 `16px / 600`，描述 `14px / text-secondary`，右对齐「取消」+ 危险软红主钮「删除定时任务」。

### 4.4 本仓 `file:line` 精确差距清单
| 级别 | 文件与行号 | 现状缺陷 | 修复要求 |
|---|---|---|---|
| **P0** | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11833) | 进入 `scheduled` 时左侧仍展示无关的 288px 聊天列表侧栏，将本就包含左右双栏的 `AutomationsView` 严重挤压（尤其 `960×700` 窄窗） | 将 `scheduled` 加入聊天侧栏隐藏条件（Track C 统配） |
| **P1** | [AutomationsView.tsx](file:///d:/Repos/codex-desktop-native/src/components/AutomationsView.tsx#L844) | 创建按钮文案写 `添加`，官方 `zh-CN` 为 **`新建任务`**（`scheduled.sidebar.create`） | 校准按钮文案为 **`新建任务`**，搜索占位符核对为 **`搜索定时任务`** |
| **P1** | [AutomationsView.tsx](file:///d:/Repos/codex-desktop-native/src/components/AutomationsView.tsx#L876-L885) | 核对状态筛选选项文案：官方 `zh-CN` 为 **`全部` / `已开启` / `已暂停` / `已完成`**（`automations.scheduled.table.statusOption`），并核对空态文案 `暂无任何定时任务` / `没有匹配的任务` | 统一全部状态标签、空态、删除确认弹窗文案（`这将永久删除定时任务，并停止日后的运行` / `删除定时任务`）至官方 `zh-CN` |
| **P1** | [AutomationsView.css](file:///d:/Repos/codex-desktop-native/src/components/AutomationsView.css#L614) | 删除确认弹窗背景写 `var(--bg-card)`（Dark `#282828`），浅色下需确认表面为 `#ffffff` + `border-default` + 标准阴影；L163/L211 按钮 fallback 为 `#1a1c1f`/`#000000` | 校验双主题 `.automation-delete-dialog` 表面（Dark `#212121` / Light `#ffffff`），确认输入框与按钮 `:focus-visible` 无浏览器原生蓝框残留 |
| **P2** | [AutomationsView.tsx](file:///d:/Repos/codex-desktop-native/src/components/AutomationsView.tsx#L1-L1161) | 窄窗 `960×700` 下双栏（列表+表单/运行详情）须确保无横向溢出且面板可按 `Escape` 平滑关闭还焦 | 核查 `.automation-layout` 在 `960×700` 断点堆叠或全宽抽屉切换，`docOverflowX === false` |

### 4.5 自造轮子拆除与诚实置灰边界
- **拆除**：确保不保留任何自造「假云端同步」提示或模拟触发结果；所有本地任务由真实 `src-tauri/src/automations.rs` 驱动。
- **原槽位诚实置灰（`disabled` + 中文 `title`）**：
  - 任务操作菜单中官方「**分享**」（`scheduled.sidebar.share`）：无 ChatGPT 云端任务分享服务时保留槽位 **`disabled`**，`title="云端任务分享服务暂不可用"`。
  - 创建/编辑表单中「运行位置（`runOn`）」若包含云端环境或事件触发器（Gmail/Slack/GitHub Webhook，需 OpenAI 云端连接器），本地不支持的选项原位 **`disabled`**，`title="仅支持本地定时计划，云端事件触发暂不可用"`。

---

## 5. M03 — 插件目录 & 技能目录 (`Plugins` & `Skills`)

### 5.1 官方 `26.1120.6357.0` 源码锚点与路由
- **官方路由**：`/plugins`、`/plugins/:pluginId`、`/plugins/:pluginId/edit`、`/skills`（与 `/plugins` 同指向 `tL.CP` `SkillsPage`！）；`/plugins/manage`（`350905` `ManagePluginsPage` 直接重定向至 `/settings/plugins-settings`）。
- **官方 Chunk & 符号**：
  - `webview/assets/async/107421.4f790b3047.js`（`no0e#SkillsPage`、`PkPj` 粘性页头壳层、`max-w-[1440px]`）
  - `webview/assets/async/604319.e7b9433c41.js`（技能/插件目录卡片、推荐列表、范围筛选、启用/禁用/卸载）
  - `webview/assets/async/720337.3d93bbc5d7.js`（`RtaV#PluginDetailPage`：详情头、安装/管理按钮、包含的 Apps/MCP/Skills/Hooks、示例提示词）
  - `webview/assets/async/350905.6dd35be46c.js`（`SAWD#ManagePluginsPage`：重定向至 `/settings/plugins-settings`）
  - `webview/assets/async/737004.80bef7e273.js`（`zLjj#PluginEditorPage`：云端插件编辑器）
  - `webview/assets/async/239046.794ce90442.js`（`oVqR#PluginDetailEmptyState`：未找到/加载失败态）
- **侧栏模式**：官方为 `sidebar:"customize"` 专属侧栏（非聊天列表）。本仓进入 `plugins`/`skills` 必须**隐藏无关的 288px 聊天侧栏（`rail-only`）**。

### 5.2 精确官方 `zh-CN` 文案（已从词库核实）
| 语义 | 官方 Message ID | 官方 `zh-CN` |
|---|---|---|
| 目录主标题 / 技能标题 | `settings.nav.plugins-settings` / `skills.page.heading` | `插件` / `技能` |
| 技能副标题 / 搜索 / 新建 | `skills.page.subheading` / `skills.page.search` / `skills.page.createSkill` | `使用技能添加可复用工作流。了解更多` / `搜索技能` / `新技能` |
| 来源页签 | `plugins.directoryTabs.teams` / 公开 / 个人 | `公开` / `团队` / `个人` |
| 卡片动作 | `plugins.card.installTooltip` / `installing` / `manage` / `tryInChat` / `uninstallMenuItem` | `安装插件` / `正在安装` / `设置` / `立即试用` / `卸载` |
| 详情动作 | `plugins.detail.install` / `manage` / `tryInCodex` / `enableInCodex` / `uninstall` / `disabledByAdminButton` | `安装插件` / `设置` / `立即试用` / `启用` / `卸载` / `管理员已禁用` |
| 包含项标题 | `plugins.detail.includes.apps.title` / MCP / 技能 / 钩子 | `应用` / `MCP 服务器` / `技能` / `钩子` |
| 空态与错误 | `plugins.page.loadError.title` / `plugins.detail.missing` / `skills.page.empty` / `skills.page.filteredEmpty` | `插件加载失败` / `未找到插件` / `找不到技能` / `没有符合筛选条件的技能` |

### 5.3 Dark (`#181818`) & Light (`#ffffff`) 视觉与布局规格
- 画布背景：`var(--bg-main)`（Dark `#181818` / Light `#ffffff`）；内容最大宽度 `1440px`（与 `/projects`、`/sites` 共用 `PkPj` 粘性页头），标题 `24px / 500`。
- 卡片列表：无厚重外框，使用 2–3 列响应式网格，卡片悬停呈现轻柔表面高亮（Dark `rgba(255,255,255,0.06)` / Light `rgba(26,28,31,0.045)`），图标 `40×40` 圆角容器 + 标题 `14px / 500` + 单/双行描述 `13px / text-secondary` + 右侧紧凑胶囊按钮。
- 详情页（`PluginDirectoryDetail`）：顶部面包屑 `← 插件`，左图标+标题+开发者副标，右侧「安装插件 / 设置」主钮，下方为 1px 发丝线分隔的「示例提示词」「应用」「MCP 服务器」「技能」「钩子」「信息」区块。

### 5.4 本仓 `file:line` 精确差距清单
| 级别 | 文件与行号 | 现状缺陷 | 修复要求 |
|---|---|---|---|
| **P0** | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11833) | 进入 `plugins` / `skills` 未隐藏 288px 聊天侧栏 | 将 `plugins`、`skills` 加入 `collapsed`（Track C 统配） |
| **P0** | **缺失 `SkillsMcpView.css`** + [SkillsMcpView.tsx](file:///d:/Repos/codex-desktop-native/src/components/SkillsMcpView.tsx#L2454-L2612) | 3,346 行巨型组件同时承担「目录页 (`!manageOnly`)」与「设置页 (`manageOnly`)」，**无独立样式表**，目录页页头依赖 `styles.css` 旧 `.hub-search-input` / `.sub-tabs` / `.secondary-btn`，在 Dark/Light 双主题下高度、圆角、边框与官方 `PkPj` 粘性页头脱节 | 为目录面提取/补齐 scoped CSS（或在 `PluginDirectoryDetail.css` + 新 `PluginDirectory.css` 统一目录页头、网格、标签与双主题 token），不破坏设置页 `manageOnly`（S18） |
| **P0** | [PluginDirectoryDetail.css](file:///d:/Repos/codex-desktop-native/src/components/PluginDirectoryDetail.css#L6) / `#L14`、`PluginDirectoryIncluded.css`、`PluginDirectoryOriginsView.css`、[SkillPreviewDialog.css](file:///d:/Repos/codex-desktop-native/src/components/SkillPreviewDialog.css#L12) / `#L53` | **全部 0 条 `[data-theme="light"]` 规则**；硬编码 `var(--bg-primary)` (`#212121`)；引用未定义 `--pm-*` / `--settings-*` 仅靠 fallback | 在目录容器统一定义 Dark (`#181818`) & Light (`#ffffff`) `--pm-*` token，去除 `#212121` 断层并补齐 Light 模式样式 |
| **P1** | [SkillsMcpView.tsx](file:///d:/Repos/codex-desktop-native/src/components/SkillsMcpView.tsx#L2602-L2608) | 目录页顶部 `.sub-tabs` 写 `aria-label="管理扩展程序"` 且显示 `插件 (N)` / `技能 (N)` 旧式计数器胶囊；详情页按钮文案写 `管理` / `安装` 而非官方 `设置` / `安装插件` | 对齐官方 `zh-CN`：**`插件`** / **`技能`**、详情按钮 **`安装插件`** / **`设置`**、空态 **`找不到技能`** / **`未找到插件`** |
| **P1** | [DurablePluginDirectoryPage.tsx](file:///d:/Repos/codex-desktop-native/src/components/DurablePluginDirectoryPage.tsx#L85-L90) | 错误态写 `无法加载插件`（官方为 **`插件加载失败`** 或详情 **`无法加载插件`**）；安装按钮用 `.primary-btn-sm` | 对齐官方 `PluginDetailPage` 视觉层级与按钮尺寸（`h: 32px; rounded-full`） |

### 5.5 自造轮子拆除与诚实置灰边界
- **拆除**：目录态（`!manageOnly`）严禁出现仅属于设置页（`manageOnly`）的底层「添加市场 / 市场维护 / 权限管理 / MCP 原始配置」杂糅控件（保持仅在 `/settings/plugins-settings` 下管理）；移除目录页冗余的手动「刷新」大按钮（或收敛为紧凑图标按钮对齐 `skills.page.refreshSkills`）。
- **原槽位诚实置灰（`disabled` + 中文 `title`）**：
  - 需要远端 OAuth 授权的应用连接器/插件「**连接** / **授权**」按钮：无 OAuth Client 回调能力时原位 **`disabled`**，`title="远端 OAuth 连接器授权服务暂不可用"`，严禁模拟连接成功。
  - [DurablePluginDirectoryPage.tsx](file:///d:/Repos/codex-desktop-native/src/components/DurablePluginDirectoryPage.tsx#L90) 云端耐用插件「**安装插件**」与云端插件「**编辑**」（`/plugins/:id/edit` `PluginEditorPage`）：无云端安装/打包发布接口时原位 **`disabled`**，`title="云端插件安装与编辑服务暂不可用"`。

---

## 6. M04 — 代码审查 / Pull Requests (`Code Review` / `Pull Requests`)

### 6.1 官方 `26.1120.6357.0` 源码锚点与路由
- **官方路由**：`/pull-requests`（`653928.134b9c6424.js` `PullRequestsRoute` → 重定向至 `KH2l.pD` 代码审查主路由）与代码审查主路由（`154846.5d8ec32dc2.js` `CodeReviewPage`）。
- **官方 Chunk & 符号**：
  - `webview/assets/async/154846.5d8ec32dc2.js`（`rvsf#CodeReviewPage`：未连接引导页、GitHub/GitLab OAuth 设置钮、空选态 `Select a pull request`、PR 摘要与关联聊天）
  - `webview/assets/async/653928.134b9c6424.js`（`u8i5#PullRequestsRoute`：若无资格则返回首页或外链浏览器打开 PR）
  - `webview/assets/async/49792.d8d33ace73.js`（`GhYL`：GitHub/GitLab 连接检测，`ZP` 判断是否需要引导）
- **侧栏模式**：`d1ji#O` 明确规定：当未完成 GitHub/GitLab 远端代码审查设置（`GhYL.ZP === true`）时，强制 **`rail-only`**（52px Rail，隐藏 288px 侧栏）！

### 6.2 精确官方 `zh-CN` 文案（已从词库核实）
| 语义 | 官方 Message ID | 官方 `zh-CN` |
|---|---|---|
| 引导页标题 / 描述 | `codeReview.onboarding.title` / `description` | `代码审查` / `使用 Codex 审查代码，发现问题并修复问题` |
| 设置按钮 | `codeReview.onboarding.setupProvider` / `setupGitlabBeta` / `reconnectInstance` | `设置 GitHub` / `设置 GitLab（测试版）` / `重新连接 {hostname}` |
| 未选中 PR 空态 | `codeReview.empty.selectPullRequest` / `selectRequestDescription` | `选择一个拉取请求` / `从侧边栏选择一个拉取请求，以审查其更改` |
| 不可用 / 加载错误 | `codeReview.connectionError.pullRequestTitle` / `title` / `connectGitHubFailed` / `retry` | `代码审查无法使用` / `无法加载代码审查` / `无法与 GitHub 建立连接` / `重试` |
| 审查摘要 / 关联聊天 | `codeReview.workspace.summary` / `codeReview.linkedChat.title` / `reviewChat.placeholder` | `摘要` / `关联的聊天` / `就此拉取请求提问` |
| 打开浏览器链接 | `pullRequestTab.openProvider` | `在浏览器中打开 Pull Request` |

### 6.3 Dark (`#181818`) & Light (`#ffffff`) 视觉与布局规格
- 未连接引导页（`154846`）：全屏居中极简画布（`bg-surface` Dark `#181818` / Light `#ffffff`），`max-w-md flex-col items-center gap-6 text-center`，上方 `size-16 rounded-2xl` 图标/插图，标题 `text-lg leading-6 font-medium`，副标题 `text-sm text-secondary`，下方居中主胶囊按钮 `设置 GitHub` + 次级按钮 `设置 GitLab（测试版）`。
- 已打开 PR 视图：顶部极简导航条（PR 仓库/编号、状态徽章、`在浏览器中打开` 胶囊按钮），主体为「摘要 + 文件变更 diff + 审查意见」，采用 1px 发丝线分隔，无重卡片嵌套。

### 6.4 本仓 `file:line` 精确差距清单
| 级别 | 文件与行号 | 现状缺陷 | 修复要求 |
|---|---|---|---|
| **P0** | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11833) & `#L12247-L12280` | 进入 `code-review` / `review` 时仍留 288px 聊天侧栏；且本仓拆成了**两套割裂路由** `code-review`（`RemoteReviewView.tsx`）与 `review`（`CodeReviewView.tsx`），而 NavigationRail 点「代码审查」跳 `code-review`（只看到裸 URL 输入框！） | 隐藏 288px 聊天侧栏（`rail-only`）；理顺 `RemoteReviewView` 与 `CodeReviewView` 入口：保持单入口视觉统一（顶部清晰主标题 **`代码审查`**，无两套风格打架的页面） |
| **P0** | [RemoteReviewView.tsx](file:///d:/Repos/codex-desktop-native/src/components/RemoteReviewView.tsx#L82-L98) & [RemoteReviewView.css](file:///d:/Repos/codex-desktop-native/src/components/RemoteReviewView.css#L1-L159) | `RemoteReviewView.css` **0 条 `[data-theme="light"]` 规则**；进入无 URL 时直接暴露生硬的「GitHub Pull Request URL 输入框 + 打开 Pull Request」表单，而非官方居中引导态（`代码审查` / `使用 Codex 审查代码，发现问题并修复问题` + `设置 GitHub` / `设置 GitLab（测试版）` 槽位） | 补齐 `RemoteReviewView.css` 双主题（`#181818` / `#ffffff`）；无 PR URL 且未连远端时对齐官方居中引导态，并将远端 GitHub/GitLab OAuth 设置按钮原位诚实置灰（同时保留输入 PR URL / 本地 Git 审查能力作为可用路径而不冒充云端 OAuth） |
| **P1** | [CodeReviewView.tsx](file:///d:/Repos/codex-desktop-native/src/components/CodeReviewView.tsx#L317) / `#L461-L500` | 标题自造为 **`代码审查与 PR 工作台`**（官方为 **`代码审查`**）；当本地未安装 `gh` CLI 时弹出大段自造 `winget install --id GitHub.cli` 教程卡片（自造轮子） | 标题校准为 **`代码审查`**；精简未安装/未登录 `gh` 的空态，移除冗长安装教程大卡片，改为紧凑居中空态 + 官方置灰槽位 |
| **P1** | [CodeReviewView.tsx](file:///d:/Repos/codex-desktop-native/src/components/CodeReviewView.tsx#L317) & [RemoteReviewView.tsx](file:///d:/Repos/codex-desktop-native/src/components/RemoteReviewView.tsx#L85) | 两者均用 `<h2>` 而非语义 `<h1>`；[RemoteReviewView.tsx](file:///d:/Repos/codex-desktop-native/src/components/RemoteReviewView.tsx#L103-L107) 混出未汉化英文 `Open / Closed / Merged / files` | 升级主标题为 `<h1>`（`24px / 500 / 28.8px`）；状态与统计文案统一规范中文 |
| **P2** | [PrivateReviewPanel.tsx](file:///d:/Repos/codex-desktop-native/src/components/PrivateReviewPanel.tsx#L38-L45) & [RemoteRevisionFiles.css](file:///d:/Repos/codex-desktop-native/src/components/RemoteRevisionFiles.css#L1-L10) | `RemoteRevisionFiles.css` 仅 10 行且无 Light 主题适配；`PrivateReviewPanel` 标题「私人审查」与「检查审查可用性」为自造调试文案 | 对齐双主题 1px 发丝线样式；若远端私人审查前置不满足，直接在审查主操作按钮原位 `disabled` 置灰 |

### 6.5 自造轮子拆除与诚实置灰边界
- **拆除**：拆除 [CodeReviewView.tsx](file:///d:/Repos/codex-desktop-native/src/components/CodeReviewView.tsx#L461-L495) 的大段 `winget install` / 终端命令自造教学卡片；拆除「代码审查与 PR 工作台」非官方自造标题；不自造假 GitHub OAuth 授权流。
- **原槽位诚实置灰（`disabled` + 中文 `title`）**：
  - 引导页 **`设置 GitHub`** / **`设置 GitLab（测试版）`** 按钮（当无 OpenAI 云端连接器授权桥时）：原位 **`disabled`**，`title="远端 GitHub/GitLab 账号 OAuth 授权暂不可用"`。
  - [CodeReviewView.tsx](file:///d:/Repos/codex-desktop-native/src/components/CodeReviewView.tsx#L569-L570) / `#L663-L664` 的 PR 远端审查触发按钮：保持诚实 **`disabled`**，提示精简为 `title="未连接远端代码审查账号，无法审查此拉取请求"`。

---

## 7. M05 — Sites 站点托管 (`Sites`)

### 7.1 官方 `26.1120.6357.0` 源码锚点与路由
- **官方路由**：`/sites`（`AppgenPage`）、`/sites/:projectId`（`AppgenSiteDetailRoute`：含 `overview`/`events` 分析、`settings` 设置、`plugins` 站点插件、`automations` 已安排、`database` 数据库）、`/sites/:projectId/edit`（`SiteEditRoute`）。
- **官方 Chunk & 符号**：
  - `webview/assets/async/426246.b28038d970.js`（`fIbI#AppgenPage`：`max-w-[1440px]`、粘性页头、搜索+创建新站点、列表/网格双视图）
  - `webview/assets/async/832016.8fd5299d8b.js`（列表行与卡片网格组件）
  - `webview/assets/async/689475.11858e6f4b.js`（`AppgenSiteDetailRoute`：站点详情页、5 个子标签、数据库/插件/定时任务头）
  - `webview/assets/async/148907.88a6711909.js`（`LrlP#SiteEditRoute`：进入编辑会话或账号切换提示）
  - `webview/assets/async/45553.e22a90962f.js`（`upXt#AppgenAutomationsPage`）
- **侧栏模式**：独立 `/sites` 与 `/sites/:projectId` 均为严格 **`rail-only`**（52px Rail，隐藏 288px 侧栏）。

### 7.2 精确官方 `zh-CN` 文案（已从词库核实）
| 语义 | 官方 Message ID | 官方 `zh-CN` |
|---|---|---|
| 导航 / 主标题 | `sidebarElectron.sitesRouteNavLink` / `appgenSiteDetail.header.sites` | `站点`（列表页头）/ `网站`（详情返回屑） |
| 创建按钮 / 空态 | `appgenPage.createSite` / `empty.title` / `empty.description` / `pins.empty.title` | `创建新站点` / `暂无站点` / `使用数据库和登录功能构建网站和应用——试试“构建团队仪表板”或“创建活动报名页面”` / `尚未置顶任何站点` |
| 页签 | `appgenPage.ownership.yours` / `owned` / `pins.tab` / `shared` / `all` | `你的网站` / `你拥有的` / `已置顶` / `与你共享` / `全部` |
| 列表表头 | `appgenPage.list.site` / `owner` / `sharedWith` / `visitors` | `站点` / `所有者` / `共享对象` / `访客数（近 30 天）` |
| 详情子标签 | `appgenSiteDetail.navigation.analytics` / `settings` / `database` / `automations` + `appgenPlugins.navigation` | `分析` / `设置` / `数据库` / `已安排` / `插件` |
| 行状态与操作 | `appgenPage.notPublished` / `disabledBadge` / `openSite.label` / `edit.label` / `pins.pin` / `delete.label` | `未发布` / `已禁用` / `打开网站` / `编辑` / `置顶` / `删除` |

### 7.3 Dark (`#181818`) & Light (`#ffffff`) 视觉与布局规格
- 画布背景：`var(--bg-main)`（Dark `#181818` / Light `#ffffff`），最大宽度 `1440px`，宽窗左右内边距 `48px`（窄窗 `24px`）。
- 粘性页头：`h1="站点"`（`24px / 500`）+ 副标题；右侧为 `32px` 高胶囊搜索框（`rounded-full`）+ 高对比胶囊主按钮 **`+ 创建新站点`**（`h: 32px; rounded-full`）。
- 列表态：扁平无外框，表头 `border-bottom: 1px solid var(--border-subtle)`，行高 `82px`，左 `80×50` 圆角 `6px` 截图缩略图，悬停出现柔和圆角高亮底（Dark `rgba(255,255,255,0.06)` / Light `rgba(26,28,31,0.05)`）。
- 网格态：1→4 列卡片网格，`height: 256px`，`border-radius: 16px`，`1px solid var(--border-subtle)`，Dark 底 `#212121` / Light 底 `#ffffff`。
- 详情页：`max-width: 768px` 居中，顶部返回 `← 网站`，站点缩略图 `104×60` + `h1` `24px / 500`，下划线式标签栏 + 1px 发丝线设置行。

### 7.4 本仓 `file:line` 精确差距清单
| 级别 | 文件与行号 | 现状缺陷 | 修复要求 |
|---|---|---|---|
| **P0** | [SitesView.css](file:///d:/Repos/codex-desktop-native/src/components/SitesView.css#L555-L640) | **严重 CSS 变量失效！** `.sites-page` 未定义 `--bg-surface` 与 `--bg-surface-2`，导致 L575/L579/L585/L592/L599/L604/L606/L635/L638 全部回退为透明！且整个 652 行 CSS 文件 **0 条 `[data-theme="light"]` 规则**！ | 在 `.sites-page` 完整定义 Dark（`#181818` 画布 / `#212121` 卡片 / `rgba(255,255,255,0.07)` 次级底）与 `[data-theme="light"] .sites-page`（`#ffffff` 画布 / `rgba(26,28,31,0.055)` 次级底）全套变量 |
| **P0** | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11833) | 进入 `sites` 未隐藏 288px 聊天侧栏 | 将 `sites` 加入 `collapsed`（Track C 统配） |
| **P0** | [SitesView.css](file:///d:/Repos/codex-desktop-native/src/components/SitesView.css#L1-L551) | 文件前 **551 行全是旧版死代码**（`.sites-view-container`、硬编码 `#19191c`、`#333338`、`#fff`、`#71717a`）而 `SitesView.tsx` 实际只用 L553–L652 的 `.sites-page`！ | 清理 L1–L551 遗留死样式（确认零引用后删除），避免误导维护与全局选择器冲突（如 `.modal-actions`！） |
| **P1** | [SitesView.css](file:///d:/Repos/codex-desktop-native/src/components/SitesView.css#L562-L567) | 搜索框与 `+ 创建新站点` 按钮写成 `height: 36px; border-radius: 8px` 方角（且搜索框 `:focus-within` 用 `outline: 2px solid var(--text-secondary)`）；官方为 **`h: 32px; rounded-full`** 胶囊 | 对齐官方 `32px` 胶囊搜索框与胶囊主按钮，去除硬蓝/硬灰外轮廓 |
| **P1** | [SiteSettingsForm.css](file:///d:/Repos/codex-desktop-native/src/components/SiteSettingsForm.css#L4) / `#L14`、[SiteSlugSettings.css](file:///d:/Repos/codex-desktop-native/src/components/SiteSlugSettings.css#L8)、[SiteSharingDialog.css](file:///d:/Repos/codex-desktop-native/src/components/SiteSharingDialog.css#L1) | `SiteSharingDialog.css` **0 条 Light 规则**；混用 `var(--bg-primary)`；[SiteDomainSettings.css](file:///d:/Repos/codex-desktop-native/src/components/SiteDomainSettings.css) 引用未定义 `--decorative-animation-play-state` | 补齐 4 个子样式表的 Dark/Light token 与发丝线一致性，给 `--decorative-animation-play-state` 补 `running` fallback |
| **P1** | [SitesView.tsx](file:///d:/Repos/codex-desktop-native/src/components/SitesView.tsx#L299) | 详情子标签缺官方的 **`分析`** 与 **`插件`** 槽位（仅显示 `设置 / 数据库 / 已安排`） | 按官方 `689475` 顺序补全 5 槽位：**`分析`**（disabled）、**`设置`**（active）、**`数据库`**（disabled）、**`已安排`**（disabled）、**`插件`**（disabled） |

### 7.5 自造轮子拆除与诚实置灰边界
- **拆除**：清理 `SitesView.css` L1–L551 遗留死代码（含冲突类名 `.modal-actions`）；不自造假部署/假域名验证成功。
- **原槽位诚实置灰（`disabled` + 中文 `title`）**：
  - 页头 **`+ 创建新站点`**（`L294`）：保持 `disabled`，`title="需在 ChatGPT 云端工作流中创建站点，暂不可用"`
  - 行菜单 **`发布`** / **`编辑`**（`L327-L328`）：保持 `disabled`，`title="Sites 云端发布/编辑服务暂不可用"`
  - 详情标签 **`分析`** / **`数据库`** / **`已安排`** / **`插件`** 与危险区 **`删除站点`**（`L299, L304`）：原位 `disabled` + 简洁中文说明
  - 自定义域名添加/绑定（当 `capabilities.customDomainsEnabled` 为假或无账号权限时）：按官方槽位只读/置灰，不自造假绑定。

---

## 8. M06 — 收件箱 / 活动通知 (`Inbox` / `Activity`)

### 8.1 官方 `26.1120.6357.0` 源码锚点与路由
- **官方路由铁证**：
  - `886197.c743fd93b0.js@91706`：`/inbox` 路由在官方 `26.1120.6357.0` 中**已废弃并直接重定向至 `/scheduled`**（`path:"/inbox", element: <Navigate to="/scheduled" replace />`）！
  - 官方真正的通知/活动页面是 **`/activity`**（`PC7y.LE = "/activity"`），由 `webview/assets/async/403877.e45bb929ef.js`（`jIDx#DesktopActivityRoute` / `ActivitySidebar` / `ActivityEmptyDetail`）承载。
- **侧栏模式**：`/activity` 在 `d1ji#O` 中显式匹配 `r.pathname === p.LE` → `rail-with-contextual-sidebar`（保持左侧导航与活动流）。

### 8.2 精确官方 `zh-CN` 文案（已从词库核实）
| 语义 | 官方 Message ID | 官方 `zh-CN` |
|---|---|---|
| 页面主标题 | `space.activity.title` / `sidebarElectron.activityTitle` | **`通知`**（页内标题）/ `活动`（侧栏切换按钮） |
| 顶栏工具 | `codex.activity.search` / `filters` / `readAll` / `unreadOnly` | `搜索通知` / `筛选通知` / `全部标为已读` / `仅显示未读` |
| 筛选菜单 | `codex.activity.filters.type` / `type.all` / `type.mentions` / `type.shares` | `通知类型` / `所有类型` / `提及` / `与你共享` |
| 空态 | `codex.activity.caughtUp` / `none` / `empty.description` / `noMatches` / `empty.unreadHint` | `你已查看所有通知` / `暂无通知` / `工作空间的新通知会显示在这里` / `未找到匹配的通知` / `新通知会显示在这里。` |
| 状态与行文案 | `codex.activity.loading` / `loadError` / `retry` / `row.now` / `row.unread` / `more` | `正在加载通知…` / `无法加载通知` / `重试` / `刚刚` / `未读` / `显示更多` |

### 8.3 Dark (`#181818`) & Light (`#ffffff`) 视觉与布局规格
- 画布背景：`var(--bg-main)`（Dark `#181818` / Light `#ffffff`），内容最大宽度 `768px` 居中。
- 顶部单行极简页头：左侧 `h1="通知"`（`24px / 500 / 28.8px`），右侧紧凑图标操作组：搜索图标/折叠胶囊搜索框（`搜索通知`）+ 筛选图标按钮（下拉菜单含 `通知类型` + `仅显示未读` 开关）+ 全部标为已读按钮（`全部标为已读`）。
- 列表行：1px 发丝线分隔（`border-bottom: 1px solid var(--border-subtle)`），未读行用 `6px` 蓝色圆点标识（非粗左蓝边框 `borderLeft: 2px solid`！），右侧相对时间（`刚刚` / 紧凑时间），悬停显示已读切换图标。
- 空态：居中极简图标 + 标题（全部态 `暂无通知` / 未读态 `你已查看所有通知`）+ 柔和副标题。

### 8.4 本仓 `file:line` 精确差距清单
| 级别 | 文件与行号 | 现状缺陷 | 修复要求 |
|---|---|---|---|
| **P0** | [InboxView.tsx](file:///d:/Repos/codex-desktop-native/src/components/InboxView.tsx#L54-L263) + **缺失 `InboxView.css`** | 整页无独立 CSS 文件，充斥 20+ 处内联 `style={{...}}` 硬编码；标题自造 **`动态与收件箱`**（`L66`）+ 自造副标题（`L68-L70`）；顶部塞入自造 4 项分段器 `全部/未读/自动化/审批`（`L74-L115`）、自造 **`已排期任务 (Scheduled)`** 中英混杂按钮（`L116-L127`）与自造 **`清空通知`**（`L140-L151` + `App.tsx:L12368` `window.confirm` 原生弹窗！） | **彻底拆除自造轮子，新建 `InboxView.css`**：1:1 对齐 `403877` `DesktopActivityRoute` 的 **`通知`** 页头（`搜索通知` + `筛选通知` 菜单 + `全部标为已读`），支持 Dark (`#181818`) & Light (`#ffffff`) 双主题与 1px 发丝线列表 |
| **P0** | [NavigationRail.tsx](file:///d:/Repos/codex-desktop-native/src/components/NavigationRail.tsx#L504-L511) | Explore 菜单塞入非官方 `收件箱` 项 | 从 Explore 菜单移除（CW-05，Track C 统配）；保留快捷键/侧栏活动角标直达通知视图 |
| **P1** | [InboxView.tsx](file:///d:/Repos/codex-desktop-native/src/components/InboxView.tsx#L183-L185) & `#L198` | 空态写 `没有未读通知` / `暂无相关通知`；未读行用 `borderLeft: 2px solid var(--accent-blue)` + 文字胶囊 `未读`；错误按钮写 `重试读取通知` | 文案精确对齐官方：`你已查看所有通知` / `暂无通知` / `工作空间的新通知会显示在这里` / `未找到匹配的通知` / `重试`；未读标识改为紧凑 `6px` 圆点 + 悬停图标操作 |
| **P1** | [InboxView.tsx](file:///d:/Repos/codex-desktop-native/src/components/InboxView.tsx#L17-L31) | `formatInboxTime` 输出 `09:30` / `11-28 09:30`，缺少官方 `<60s → 刚刚`（`codex.activity.row.now`） | 对齐官方紧凑相对时间格式化 |

### 8.5 自造轮子拆除与诚实置灰边界
- **拆除**：拆除 `已排期任务 (Scheduled)` 按钮、`清空通知` 按钮及 `window.confirm` 弹窗、4 格 `.effort-segmented-bar` 分段器、全部内联 `style={{...}}`。
- **原槽位诚实置灰**：通知类型筛选菜单中仅云端工作空间支持的 **`提及`**（`codex.activity.type.mentions`）与 **`与你共享`**（`codex.activity.type.shares`）在无 ChatGPT 云端通知流时保留选项槽位并标 **`disabled`**（`title="需登录 ChatGPT 工作空间通知服务"`），本地审批/定时任务通知在「所有类型」+「仅显示未读」下完整真实运行。

---

## 9. M07 — 图像中心 (`Images`)

### 9.1 官方 `26.1120.6357.0` 源码锚点与路由
- **官方路由**：`/images`（`ImagesPage`）。
- **官方 Chunk & 符号**：
  - `webview/assets/async/160086.b21056c33b.js`（`PUfA#ImagesPage`：图像生成画布、悬浮底部生成输入框 `PromptTextarea.imagesAppPlaceholder`、风格/预设提示词）
  - `webview/assets/async/163341.a0e14d03d9.js`（Explore 导航项 `sidebarElectron.imagesRouteNavLink` → `图像`）
- **侧栏模式**：严格 **`rail-only`**（52px Rail，隐藏 288px 侧栏）。

### 9.2 精确官方 `zh-CN` 文案（已从词库核实）
| 语义 | 官方 Message ID | 官方 `zh-CN` |
|---|---|---|
| 页面 / 导航标题 | `images.page.title` / `sidebarElectron.imagesRouteNavLink` | `图像` |
| 创建标题 / 按钮 | `images.nova.create.title` / `images.nova.create.button` | `创建图像` / `创建` |
| 输入框占位符 | `PromptTextarea.imagesAppPlaceholder` / `imagesAppEditPlaceholder` | `描述新图像` / `描述或编辑这张图像` |
| 历史与参考图 | `chatgptConversations.referenceImages.uploadImage` / `edit` | `上传图像` / `编辑` |

### 9.3 Dark (`#181818`) & Light (`#ffffff`) 视觉与布局规格
- 画布背景：`var(--bg-main)`（Dark `#181818` / Light `#ffffff`），宽窗内容 `max-width: 1440px`（`padding-inline: 48px`），常规 `768px`。
- 页头：`h1="图像"`（`24px / 500 / 28.8px`）；下方无边框下划线标签栏 + 5 列（窄窗 3/2 列）`aspect-ratio: 4/5` 圆角 `14px` 风格/提示卡网格 + 「我的图像」瀑布流。
- 底部居中悬浮 Composer（`max-width: 736px; border-radius: 22px`）：Dark 下 `#242424` / `var(--bg-composer-surface)`，Light 下 `#ffffff` + `1px solid rgba(26,28,31,0.12)` + 柔和阴影；输入框聚焦零蓝框，右侧圆形发送按钮（`32×32`，Dark 白底黑箭头 / Light 黑底白箭头）。

### 9.4 本仓 `file:line` 精确差距清单
| 级别 | 文件与行号 | 现状缺陷 | 修复要求 |
|---|---|---|---|
| **P0** | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11833) | 进入 `images` 未隐藏 288px 聊天侧栏 | 将 `images` 加入 `collapsed`（Track C 统配） |
| **P0** | [ImagesView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ImagesView.tsx#L588-L608) | 当账号不可用或离线时（`!access?.available`），整个底部 Composer **直接消失**，用户只看到孤零零一句 `当前账号暂不支持图像。`；而在可用态底部又塞了一句自造技术括号说明 `Enter 生成图像 · Shift+Enter 换行（参考图上传与编辑暂未接入）`（`L604`） | **移除自造括号技术提示**！对齐官方槽位：Composer 保持可见并在不可用态将输入与发送按钮 **`disabled` 置灰**（`title="需登录支持图像生成的 ChatGPT 账号"`）；占位符校准为官方 **`描述新图像`**（`PromptTextarea.imagesAppPlaceholder`），在左侧添加参考图上传按钮原槽位并 **`disabled` 置灰** |
| **P1** | [ImagesView.css](file:///d:/Repos/codex-desktop-native/src/components/ImagesView.css#L39) / `#L86` | 引用未定义的 `--app-color-background-elevated-primary-opaque`、`--images-composer-height`、`--thread-content-max-width`；L45 `button:focus-visible` 仍有硬 `outline: 2px solid var(--accent-blue)` | 清理未定义变量依赖，定义局部精确变量；`ImagesHistoryMasonry.css` 补齐响应式瀑布流间距与双主题悬停过渡 |
| **P1** | [ImagesView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ImagesView.tsx#L510-L512) | 点击需要参考图的预设提示词时，在底部吐出长段自造解释文字 `此模板通常配合参考图使用，当前暂未接入参考图上传…` | 精简为简洁状态提示或不篡改官方文案 |
| **P1** | [ImagesView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ImagesView.tsx#L117-L132) | 图像预览弹窗顶栏按钮是文字按钮 `下载图像 / 关闭 / 上一张 / 下一张`，缺少官方预览页头动作槽位（图标化下载/分享/关闭） | 优化预览弹窗视觉对齐 `LibraryPreviewPane` / 官方 `imagePreview`（补齐置灰的 **`分享`** 按钮槽位） |

### 9.5 自造轮子拆除与诚实置灰边界
- **拆除**：删除 [ImagesView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ImagesView.tsx#L604) 底部括号技术说明 `（参考图上传与编辑暂未接入）` 及 `L510` 冗长技术说明；严禁本地模拟生成占位图。
- **原槽位诚实置灰（`disabled` + 中文 `title`）**：
  - 底部 Composer 左侧「**上传图像**」（参考图附件按钮）：原位 **`disabled`**，`title="参考图上传与图像编辑暂不可用"`
  - 底部 Composer「**创建 / 发送**」按钮（离线或账号无生图权限时）：原位 **`disabled`**，`title="当前账号暂不支持在线图像生成"`
  - 预览弹窗顶栏「**分享**」按钮：原位 **`disabled`**，`title="云端图像分享服务暂不可用"`

---

## 10. M08 — GPT 探索 (`GPTs`)

### 10.1 官方 `26.1120.6357.0` 源码锚点与路由
- **官方路由**：`/gpts`（`GptDiscoveryPage`）、`/gpts/mine`（`MyGptsPage`）、`/gpts/editor/:gizmoId?`（GPT Editor）、`/g/:gizmoId`（`GptChatPage`）。
- **官方 Chunk & 符号**：
  - `webview/assets/async/470649.f06057c197.js`（`QG7U#GptDiscoveryPage`：粘性页头、`我的 GPT` / `+ 创建` 按钮、搜索框、分类导航条、2 列卡片网格、工作空间/公开标签）
  - `webview/assets/async/794867.7311cefb0a.js`（`O9rm#MyGptsPage`：`由我创建` / `与我共享`、迁移插件提示）
  - `webview/assets/async/239234.3b4ae2d196.js`（`q44g#GptChatPage`）
- **侧栏模式**：严格 **`rail-only`**（52px Rail，隐藏 288px 侧栏）。

### 10.2 精确官方 `zh-CN` 文案（已从词库核实）
| 语义 | 官方 Message ID | 官方 `zh-CN` |
|---|---|---|
| 标题 / 副标题 | `chatgptConversations.gpts.discovery.title` / `subtitle` | `GPT` / `发现集说明、额外知识和任意技能组合于一体的自定义版 ChatGPT` |
| 搜索 / 操作 | `chatgptConversations.gpts.discovery.searchLabel` / `myGpts` / `actions` | `搜索 GPT` / `我的 GPT` / `GPT 操作` |
| 目录标签 / 分类 | `chatgptConversations.gpts.catalog.workspace` / `public` / `categories` | `工作空间` / `公开` / `GPT 类别` |
| 列表与空态 | `chatgptConversations.gpts.discovery.emptyCatalog` / `workspace.empty` / `workspace.more` / `workspace.creator` | `暂无可用的 GPT` / `未找到 GPT` / `查看更多` / `由 {creator} 创建` |

### 10.3 Dark (`#181818`) & Light (`#ffffff`) 视觉与布局规格
- 画布背景：`var(--bg-main)`（Dark `#181818` / Light `#ffffff`），常规 `768px` / 宽屏 `1440px`（`padding-inline: 48px`）。
- 页头：`h1="GPT"`（`24px / 500 / 28.8px`）+ 副标题；右侧为 `32px` 胶囊搜索框（`搜索 GPT`）+ **`我的 GPT`** 次级胶囊按钮 + **`+ 创建`** 主胶囊按钮（官方 `470649` 顶栏三件套）。
- 分类栏：单行水平下划线标签，底线 `1px solid var(--border-subtle)`。
- 2 列卡片网格（`>=581px` 两列，`column-gap: 20px; row-gap: 4px`）：透明底卡片，悬停 `var(--bg-hover)` 圆角 `12px`，`38×38` 圆形头像 + 标题 `14px/500` + 描述 `13px/text-secondary` + 底部作者/对话数。

### 10.4 本仓 `file:line` 精确差距清单
| 级别 | 文件与行号 | 现状缺陷 | 修复要求 |
|---|---|---|---|
| **P0** | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11833) | 进入 `gpts` 未隐藏 288px 聊天侧栏 | 将 `gpts` 加入 `collapsed`（Track C 统配） |
| **P0** | [GptsView.tsx](file:///d:/Repos/codex-desktop-native/src/components/GptsView.tsx#L279-L285) | 页头操作区缺失官方 **`我的 GPT`** 与 **`+ 创建`** 按钮槽位（仅放了搜索框） | 在页头右侧（搜索框旁）按官方 `470649` 槽位补齐 **`我的 GPT`** 与 **`+ 创建`** 按钮并按 §10.5 原位诚实置灰 |
| **P1** | [GptsView.tsx](file:///d:/Repos/codex-desktop-native/src/components/GptsView.tsx#L180) | 详情弹窗底部置灰按钮 `开始聊天` 下方写了额外一整行自造说明段落 `<p>GPT 对话服务尚未接入。</p>` | 移除额外段落占行，将提示收进 `开始聊天` 按钮自身的 `title="GPT 在线对话服务暂不可用"`，保持弹窗底部与官方高度像素一致 |
| **P1** | [GptsView.tsx](file:///d:/Repos/codex-desktop-native/src/components/GptsView.tsx#L161) / `#L303` | 作者文案写 `作者：{author}`，官方 `zh-CN` 为 **`由 {creator} 创建`**（`chatgptConversations.gpts.workspace.creator`） | 校准为 **`由 {author} 创建`** |
| **P1** | [GptsView.css](file:///d:/Repos/codex-desktop-native/src/components/GptsView.css#L33) / `#L42` | 引用未定义 `--thread-content-max-width`（仅靠 fallback）；L42 聚焦仍有硬蓝框 `outline: 2px solid var(--accent-blue)` | 统一局部宽度 token 与平滑聚焦环（搜索框聚焦仅边框高亮、无双框） |

### 10.5 自造轮子拆除与诚实置灰边界
- **拆除**：移除详情弹窗底部多余 `<p>GPT 对话服务尚未接入。</p>` 说明文字；严禁自造本地假 GPT 编辑器或假 GPT 对话回复。
- **原槽位诚实置灰（`disabled` + 中文 `title`）**：
  - 页头 **`我的 GPT`** 按钮：原位 **`disabled`**，`title="云端我的 GPT 列表服务暂不可用"`
  - 页头 **`+ 创建`** 按钮：原位 **`disabled`**，`title="GPT 在线编辑器暂不可用"`
  - 详情弹窗主钮 **`开始聊天`**：原位 **`disabled`**，`title="GPT 在线对话服务暂不可用"`

---

## 11. M09 — 归档页 (`Archive`)

### 11.1 官方 `26.1120.6357.0` 源码锚点与路由
- **官方路由铁证**：
  - `886197.c743fd93b0.js@38356` & `@73619`：独立路由 `/archive` 直接渲染 **`821345.f51b230a34.js` (`Kf1O#DataControlsSettings`)** — **与 `/settings/archived-chats` (`147079.e543389c2b.js`) 共享同一套数据表、搜索框、类型/排序下拉菜单、项目筛选器、分组头和行操作！**
- **官方 Chunk & 符号**：
  - `webview/assets/async/821345.f51b230a34.js`（`Kf1O#DataControlsSettings`：搜索、类型/排序筛选菜单、按项目分组、单条/按项目/全部删除确认弹窗、取消归档）
  - `webview/assets/async/163341.a0e14d03d9.js`（`MRlq`：共享删除/取消归档吐司与按钮词条）
- **侧栏模式**：独立 `/archive` 为严格 **`rail-only`**（52px Rail，隐藏 288px 侧栏）。

### 11.2 精确官方 `zh-CN` 文案（已从词库核实）
| 语义 | 官方 Message ID | 官方 `zh-CN` |
|---|---|---|
| 页面标题 / 描述 | `settings.nav.archived-chats` / `settings.overview.archived-chats` | **`已归档的聊天`** / `查找已归档的聊天，并恢复你想继续使用的聊天` |
| 搜索 / 筛选 | `settings.dataControls.archivedChats.search.placeholder` / `filter.all` / `local` / `cloud` | `搜索已归档的聊天` / `全部聊天` / `本地` / `云端` |
| 排序 / 项目筛选 | `sort.updated` / `created` / `alphabetical` / `projectFilter.allProjects` / `noProject` | `更新时间` / `创建时间` / `字母顺序` / `所有项目` / `无项目` |
| 操作按钮 | `MRlq.unarchive` / `delete` / `deleteAll` | `取消归档` / `删除` / `全部删除` |
| 空态与加载 | `empty` / `noMatches` / `loading` | `暂无已归档的聊天` / `未找到匹配的归档聊天` / `正在加载已归档的聊天…` |
| 删除确认弹窗 | `deleteAllConfirm.title` / `deleteConfirm.title` / `deleteConfirm.body` | `删除所有已归档本地聊天？` / `删除已归档的聊天？` / `此操作将永久删除该已归档聊天及其关联的侧边聊天` |

### 11.3 Dark (`#181818`) & Light (`#ffffff`) 视觉与布局规格
- 画布背景：`var(--bg-main)`（Dark `#181818` / Light `#ffffff`），内容最大宽度 `768px`–`960px` 居中。
- 页头：`h1="已归档的聊天"`（`24px / 500 / 28.8px`）+ 副标题 `查找已归档的聊天，并恢复你想继续使用的聊天`；与设置内嵌态共享同一工具栏（`32px` 胶囊搜索框 + 筛选/排序图标钮 + 项目下拉 + `全部删除` 危险软钮）。
- 列表：按项目分组（文件夹图标 + 项目名 + `N 个聊天` + 右侧 `…` 项目操作），扁平 1px 发丝线行，右侧统一顺序 `取消归档` + `删除`。

### 11.4 本仓 `file:line` 精确差距清单
| 级别 | 文件与行号 | 现状缺陷 | 修复要求 |
|---|---|---|---|
| **P0** | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11833) & `#L12234-L12246` | 进入 `archive` 未隐藏 288px 聊天侧栏；且独立 `/archive` 渲染 `<ArchiveView />` 时**未传 `workspaces`、`projectMembership`、`workspaceHints`、`onDeleteProject`**，导致退化为简陋的 `surface="global"` 独立分支！ | 隐藏 288px 聊天侧栏；在 [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L12237-L12244) 向独立 `/archive` 透传完整项目分组与删除能力，与 `/settings/archived-chats` 共享统一表结构 |
| **P0** | [ArchiveView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ArchiveView.tsx#L846-L893) & `#L1105-L1125` | 独立 `/archive` 分支自造了第二套截然不同的界面：标题写 `<h2>归档</h2>` + 自造副标题；隐藏了类型/排序筛选与项目分组；行右侧把 `删除` 放左边、`取消归档` 放右边（与设置态相反！）；且内联 `style={{ flex: "0 1 240px" }}` | 统一 `/archive` 与 `settings` 两态的表头、搜索/筛选工具栏、项目分组及行操作顺序（仅区别顶部是否显示独立页 `<h1>已归档的聊天</h1>`） |
| **P0** | [ArchiveView.css](file:///d:/Repos/codex-desktop-native/src/components/ArchiveView.css#L323) / `#L408` / `#L431` + 15 个 `--settings-*` 变量 | 独立 `/archive` 脱离 `SettingsView` 容器后，15 个 `--settings-*` 变量全部未定义（回落到粗糙样式）；L323/L408/L431 混用 `var(--bg-primary)` (`#212121`)；L22 标题字重写 `650` | 在 `.archive-view` 根作用域定义完整的 Dark (`#181818`) / Light (`#ffffff`) 局部 token，消除 `#212121` 断层与未定义 `--settings-*` 依赖，标题校准 `24px / 500` |
| **P1** | [ArchiveView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ArchiveView.tsx#L962-L991) & `#L1134-L1136` | 当云端源未接入时，在列表上方堆叠 1–4 条长段自造解释横幅（`当前仅列出本地归档，云端归档尚未接入…`）以及底部多余自造 `共 N 个归档会话` 页脚 | **拆除自造说明横幅与底部计数页脚**！当无云端归档源时，筛选菜单中的「云端」选项原位 **`disabled` 置灰** + 简洁 tooltip |
| **P1** | [ArchiveView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ArchiveView.tsx#L146-L155) | 超过 30 天退化为 `toLocaleDateString()` | 统一紧凑日期/相对时间格式与设置态一致 |

### 11.5 自造轮子拆除与诚实置灰边界
- **拆除**：拆除 [ArchiveView.tsx](file:///d:/Repos/codex-desktop-native/src/components/ArchiveView.tsx#L846-L851) 独立简陋分支（`<h2>归档</h2>` + 自造副标题）、L962–L966 & L991 自造数据源解释横幅、L1134–L1136 自造底部总数栏、L860–L865 内联样式。
- **原槽位诚实置灰（`disabled` + 中文 `title`）**：
  - 筛选菜单中 **`云端`** 类型选项（无云端归档登录/资格时）：原位 **`disabled`**，`title="未登录 ChatGPT 云端归档服务"`。
  - 项目筛选下拉中 **`定时任务`**（无云端定时任务归档映射时）：原位 **`disabled`**，`title="云端定时任务归档暂不可用"`。

---

## 12. M10 — 云环境 & 云草稿 (`Cloud Environments` / `Cloud Drafts`)

### 12.1 官方 `26.1120.6357.0` 源码锚点与路由
- **官方路由**：
  - `/cloud-environments/new` → `579232.c4a6f6f736.js` (`loN8#CloudEnvironmentCreateRoute`)：创建云环境引导/不可用弹窗；
  - `/remote/:taskId` → `886197.c743fd93b0.js@96071` 直接重定向至 `/`；
  - 云环境管理列表归属 Settings 下 `Codex 云端`（`codex-cloud` / `984032.468e46293d.js`）。
- **官方 Chunk & 符号**：
  - `webview/assets/async/579232.c4a6f6f736.js`（`loN8#CloudEnvironmentCreateRoute`：不可用弹窗 `云环境不可用` / `此工作空间暂不支持设置云环境` / `关闭`）
  - `webview/assets/async/39295.*.js`（云环境仓库选择器与创建流：`restricted.environmentSetup.*`）
- **侧栏模式**：`/cloud-environments/new`（及独立列表页 `cloud-environments` / `cloud-create`）为严格 **`rail-only`**（52px Rail，隐藏 288px 侧栏）；`cloud-draft` / `cloud-new-chat` 属对话会话保留左侧聊天侧栏。

### 12.2 精确官方 `zh-CN` 文案（已从词库核实）
| 语义 | 官方 Message ID | 官方 `zh-CN` |
|---|---|---|
| 创建标题 / 描述 | `restricted.environmentSetup.create.title` / `reusableSetupDescription` | `创建云端环境` / `Codex 可帮助您设置代码仓库所需的工具。您可以在不同的云端聊天中重复使用这套设置。` |
| 主操作 | `restricted.environmentSetup.create.startSetup` / `starting` / `cancel` | `开始设置` / `正在启动设置…` / `取消` |
| 不可用态 | `cloudEnvironments.createLink.unavailableTitle` / `unavailableDescription` / `close` | `云环境不可用` / `此工作空间暂不支持设置云环境` / `关闭` |
| 仓库选择器 | `restricted.environmentSetup.repositoryPicker.connectAction.provider` / `organization.all` / `connection.manageConnections` | `与 {provider} 建立连接` / `全部` / `管理连接` |

### 12.3 Dark (`#181818`) & Light (`#ffffff`) 视觉与布局规格
- 画布背景：`var(--bg-main)`（Dark `#181818` / Light `#ffffff`），内容居中 `max-width: 768px`–`960px`。
- 列表表头与行：扁平 1px 发丝线列表（无重外框卡片），搜索框为 `32px` 胶囊，主创建钮为高对比胶囊（Dark 白底黑字 / Light 黑底白字）。
- 云草稿双栏（`CloudDraftView`）：左侧对话流（`bg: var(--bg-main)`）+ 右侧 `420px` 环境配置侧栏（`border-left: 1px solid var(--border-subtle)`），均严格遵循双主题，零透明回退。

### 12.4 本仓 `file:line` 精确差距清单
| 级别 | 文件与行号 | 现状缺陷 | 修复要求 |
|---|---|---|---|
| **P0** | [CloudEnvironmentsView.css](file:///d:/Repos/codex-desktop-native/src/components/CloudEnvironmentsView.css#L1-L537) & [CloudDraftView.css](file:///d:/Repos/codex-desktop-native/src/components/CloudDraftView.css#L65) / `#L79` / `#L112` | **严重 CSS 变量失效！** 裸用未定义 `var(--bg-surface)`、`var(--bg-surface-2)`、`var(--text-muted)`（无 fallback）；`CloudDraftView.css` **0 条 `[data-theme="light"]` 规则** 且 L79 混用 `var(--bg-primary)`；`CloudEnvironmentsView.css` 前部同样残留旧版 `.cloud-envs-container`（`#19191c` / `#222226`）死代码 | 清理死样式；在 `.cloud-envs-page` 与 `.cloud-draft-view` 补齐 Dark (`#181818`) & Light (`#ffffff`) 完整局部 token，修复所有未定义变量 |
| **P0** | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11833) | 进入 `cloud-environments` / `cloud-create` 未隐藏 288px 聊天侧栏 | 将 `cloud-environments`、`cloud-create` 加入 `collapsed`（Track C 统配），`cloud-draft` / `cloud-new-chat` 保留聊天侧栏 |
| **P1** | [CloudDraftRepositories.tsx](file:///d:/Repos/codex-desktop-native/src/components/CloudDraftRepositories.tsx#L24-L28) / `#L96` | 混出裸英文 **`Manage`**、**`Manage repositories`**、**`Remove {repo}`**、**`Add git repository`** | 全部汉化对齐官方 `zh-CN`：**`管理`**、**`管理代码仓库`**、**`移除 {repo}`**、**`添加 Git 代码仓库`** |
| **P1** | [CloudEnvironmentsView.tsx](file:///d:/Repos/codex-desktop-native/src/components/CloudEnvironmentsView.tsx#L724) / `#L760` / `#L780` | 独立主视图态页头用 `<h2>Codex 云端</h2>` 而非 `<h1>`；创建按钮在 `disabled` 时缺少简洁 `title` 说明为什么置灰；不可用态文案写 `此工作空间无法设置云环境`（官方为 **`此工作空间暂不支持设置云环境`**） | 独立视图用 `<h1>`（`24px / 500`），内嵌设置态用 `<h2>`；精确对齐官方 `zh-CN` 文案并为置灰按钮补简洁中文 tooltip |
| **P2** | [CloudNewChatView.tsx](file:///d:/Repos/codex-desktop-native/src/components/CloudNewChatView.tsx#L46-L71) & [CloudEnvironmentReply.tsx](file:///d:/Repos/codex-desktop-native/src/components/CloudEnvironmentReply.tsx#L69-L88) | 依赖全局 `.home-hero-center` / `.back-to-app-pill` 样式，需确保 Dark/Light 聚焦无蓝框、中文 IME Enter 不误发送 | 补齐 IME 守卫检查与双主题聚焦边界验证 |

### 12.5 自造轮子拆除与诚实置灰边界
- **拆除**：从 Explore 弹层移除非官方 `云开发环境` 项（CW-05）；清理 `CloudEnvironmentsView.css` 前段遗留旧死样式；严禁本地模拟假云环境创建/假发布。
- **原槽位诚实置灰（`disabled` + 中文 `title`）**：
  - 无 Codex Cloud 账号资格或离线时：**`+ 创建环境`**（`L758`）原位 `disabled`，`title="当前账号或工作空间暂不支持创建云端环境"`；**`个人保险库`** 页签（`L742`）原位 `disabled`，`title="请先登录支持 Codex 云端的账号"`；详情页 **`保存更改`** / **`发布`** / 仓库选择器中 **`与 GitHub 建立连接`** 在无权限或无 OAuth 能力时原位 `disabled` + 简洁中文说明。

---

## 13. M12 — Explore 其余消费级入口架构决策 (`Finances` / `Maps` / `Shopping` / `Learning`)

### 13.1 官方 `26.1120.6357.0` 静态门控取证（`163341.a0e14d03d9.js#dmll`）
从 `163341#dmll` (`eV.push`, offset `251546`–`260984`) 与 `886197.c743fd93b0.js` 核实，官方 `26.1120.6357.0` 中这 4 项均受严格服务端 Statsig Gate + ChatGPT 消费级云端后端控制：
1. **财务 (`Finances`)**：`sidebarElectron.personalFinanceRouteNavLink` → `财务`（`visibleByDefault: false`，强依赖 OpenAI 个人财务云端接口 + Statsig Gate）
2. **地图 (`Maps`)**：`sidebar.maps` → `地图`（`/maps/:entityId?`，强依赖 Mapbox GL + OpenAI 地图云端检索）
3. **购物 (`Shopping`)**：`sidebar.shopping.label` → `购物`（`/shopping`，双 Statsig Gate `1008193688` / `2988543530` + `chatgpt` token 强绑定）
4. **学习 (`Learning` / `Level Up`)**：`sidebar.learning` → `学习`（`791175.b84e8e6e54.js` `LearningHubPage`、`24358#uoxG` `LearningPage`，强依赖工作空间个性化小贴士推荐后端）

### 13.2 明确决策（`DECISION-M12`）
- **决策**：**在 Explore 弹层中按官方能力门控（Capability Gate）直接隐藏 `财务` / `地图` / `购物` / `学习`**，**绝不**为其自造空壳路由或假界面。
- **依据**：
  1. 在官方 `26.1120.6357.0` 自身源码（`163341#dmll`）中，这 4 项本就属于条件门控项（当账号/地区/工作空间不具备对应 `capability` 或 Statsig gate 未开启时，官方客户端本身就不向 `eV` 列表 push 这些条目）。
  2. 符合用户硬性指令「不要自己造新轮子」与 `AGENTS.md` 第 5 节「包内存在不等于当前账号可用，不强开 gate 冒充官方能力」。
- **Explore 弹层最终干净清单（与官方 `26.1120` 对齐且 100% 均有真实本地/远端工作面）**：
  1. **`代码审查`**（默认固定到 Rail，`code-review`）
  2. **`项目`**（`projects`）
  3. **`图像`**（`images`）
  4. **`GPT`**（`gpts`）
  5. **`站点`**（`sites`）

---

## 14. 三轨严格无重叠并行实施计划（Disjoint 3-Track Implementation Plan）

为确保 3 个并行实施代理**零文件冲突**、可同时修改并独立验证，将 `M01`–`M10`（及公共共享件 `LibraryStickyHeader`、壳层路由/Explore 接线）精确划分为 **3 个完全不相交的文件集合**：

> **硬性边界铁律**：任意轨道严禁编辑其他轨道的文件；共享组件 `LibraryStickyHeader.{tsx,css}` 被 M01/M05/M08 共用，因此全部划入 **Track A** 单点维护；壳层 `src/App.tsx` 与 `src/components/NavigationRail.tsx` 划入 **Track C** 单点维护（Track A 与 Track B 严禁触碰 `App.tsx` 与 `NavigationRail.tsx`）。

### Track A — 内容与云端展示簇（`M01 Space/Library` + `M05 Sites` + `M07 Images` + `M08 GPTs`）

- **独占文件清单（19 个文件，零重叠）**：
  - M01：`src/components/LibraryView.{tsx,css}`、`src/components/LibraryBrowseLayout.{tsx,css}`、`src/components/LibraryPreviewPane.{tsx,css}`、`src/components/LibraryCleanupView.{tsx,css}`、`src/components/LibraryStickyHeader.{tsx,css}`、`src/components/LibraryPagination.tsx`
  - M05：`src/components/SitesView.{tsx,css}`、`src/components/SiteSettingsForm.{tsx,css}`、`src/components/SiteDomainSettings.{tsx,css}`、`src/components/SiteSlugSettings.{tsx,css}`、`src/components/SiteSharingDialog.{tsx,css}`
  - M07：`src/components/ImagesView.{tsx,css}`、`src/components/ImagesHistoryMasonry.{tsx,css}`、`src/components/GeneratedImageCard.tsx`
  - M08：`src/components/GptsView.{tsx,css}`
- **核心交付任务**：
  1. **M01**：清理 `LibraryView.css` 遗留旧样式并补 `--padding-panel`、`LibraryStickyHeader.css` 补 `--header-collapse-offset` fallback、`LibraryPreviewPane.css`/`LibraryCleanupView.css` 补全 Light 模式；对齐 `登录 ChatGPT 即可打开你的资料库`；在页头补齐置灰 **`上传`**、预览页头补齐置灰 **`分享`** / **`添加到收藏夹`**。
  2. **M05**：修复 `SitesView.css` 致命未定义 `--bg-surface`/`--bg-surface-2` 与 0 条 Light 规则、清理 L1–L551 遗留死样式、搜索框与 `+ 创建新站点` 对齐 `32px` 胶囊；补齐详情 5 槽位（`分析`/`设置`/`数据库`/`已安排`/`插件`）及 4 个子表单/弹窗双主题；保留创建/发布/编辑/删除原位诚实置灰。
  3. **M07**：删除 `ImagesView.tsx:L604` 括号自造技术文案；占位符改 **`描述新图像`**；不可用态保留底部 Composer 原槽位并诚实置灰；补齐左侧置灰 **`上传图像`** 参考图按钮与预览顶栏置灰 **`分享`** 按钮；清理未定义 CSS 变量。
  4. **M08**：在 `GptsView` 页头补齐置灰 **`我的 GPT`** 与 **`+ 创建`** 按钮槽位；详情弹窗删除额外 `<p>GPT 对话服务尚未接入。</p>` 改用按钮 `title`；作者文案改 **`由 {author} 创建`**；清理硬蓝聚焦框。

### Track B — 定时任务、代码审查与通知簇（`M02 Automations/Scheduled` + `M04 Code Review` + `M06 Inbox/Activity`）

- **独占文件清单（11 个文件，零重叠）**：
  - M02：`src/components/AutomationsView.{tsx,css}`
  - M04：`src/components/CodeReviewView.{tsx,css}`、`src/components/RemoteReviewView.{tsx,css}`、`src/components/RemoteRevisionFiles.{tsx,css}`、`src/components/PrivateReviewPanel.tsx`、`src/components/PinnedReviewChanges.tsx`
  - M06：`src/components/InboxView.tsx`、新增 `src/components/InboxView.css`（及必要时只读对齐 `src/activitySession.ts`）
- **核心交付任务**：
  1. **M02**：对齐官方 `zh-CN` 文案（`新建任务`、`搜索定时任务`、`已开启`/`已暂停`/`已完成`/`全部`、`暂无任何定时任务`、删除弹窗文案）；在任务菜单补齐置灰 **`分享`** 槽位、云端事件触发器原位置灰；核对弹窗双主题底色（`#212121` / `#ffffff`）与 `960×700` 窄窗无横向溢出。
  2. **M04**：升级标题为 `<h1>代码审查</h1>`（拆除 `代码审查与 PR 工作台`）；拆除 `CodeReviewView.tsx` 大段 `winget install` 教程卡；补齐 `RemoteReviewView.css` & `RemoteRevisionFiles.css` 完整 Light 主题；无 PR URL 时呈现官方居中引导态 + 原位诚实置灰的 **`设置 GitHub`** / **`设置 GitLab（测试版）`**；汉化 `Open/Closed/Merged/files`。
  3. **M06**：新建 `InboxView.css` 并移除 `InboxView.tsx` 全部内联 `style={{...}}`；拆除自造 `动态与收件箱`、`已排期任务 (Scheduled)`、`清空通知`（含 `window.confirm`）与 4 格分段器；按官方 `403877` 重构为 **`通知`** 页头（`搜索通知` + `筛选通知` 下拉菜单 + `全部标为已读`）、`6px` 蓝点未读态、`刚刚` 相对时间、官方空态（`你已查看所有通知` / `暂无通知`），并将云端 `提及` / `与你共享` 筛选选项原位置灰。

### Track C — 插件目录、归档、云环境与壳层接线簇（`M03 Plugins/Skills` + `M09 Archive` + `M10 Cloud Environments` + `Shell / M12`）

- **独占文件清单（22 个文件，零重叠）**：
  - M03：`src/components/DurablePluginDirectoryPage.tsx`、`src/components/PluginDirectoryDetail.{tsx,css}`、`src/components/PluginDirectoryIncluded.{tsx,css}`、`src/components/PluginDirectoryOriginsView.{tsx,css}`、`src/components/SkillsMcpView.tsx`、新增 `src/components/PluginDirectory.css`（仅作用于目录面 `!manageOnly`）、`src/components/SkillPreviewDialog.{tsx,css}`、`src/components/GenericPluginManagementPage.{tsx,css}`
  - M09：`src/components/ArchiveView.{tsx,css}`
  - M10：`src/components/CloudEnvironmentsView.{tsx,css}`、`src/components/CloudDraftView.{tsx,css}`、`src/components/CloudDraftNetworkFields.tsx`、`src/components/CloudDraftRepositories.tsx`、`src/components/CloudEnvironmentReply.tsx`、`src/components/CloudNewChatView.tsx`
  - Shell & M12：`src/App.tsx`（仅修改侧栏折叠 `L11833`、顶栏切换钮 `L11689`、`/archive` 透传 props `L12237-L12244`）、`src/components/NavigationRail.tsx`（仅修改 Rail 译名 `L538-L539` 与 Explore 弹层 CW-05 / M12 `L130-L152, L446-L520`）
- **核心交付任务**：
  1. **Shell & M12**：更新 [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11833) `CodexSidebar` `collapsed` 条件覆盖全部 `rail-only` / 非聊天侧栏 Tier 2 路由（`library`、`library-file`、`scheduled`、`plugins`、`skills`、`code-review`、`review`、`sites`、`images`、`gpts`、`archive`、`cloud-environments`、`cloud-create`）；同步 [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L11689) 侧栏切换钮禁用边界；按 CW-05 & `DECISION-M12` 清理 `NavigationRail.tsx` Explore 弹层为官方 5 项（`代码审查`、`项目`、`图像`、`GPT`、`站点`）并修复 `Space` → `资料库`、`定时任务` → `任务`。
  2. **M03**：为 `SkillsMcpView` 目录面（`!manageOnly`）补齐双主题 CSS 与 `PkPj` 风格页头；给 `PluginDirectoryDetail/Included/OriginsView/SkillPreviewDialog` 补齐 Light 模式并消除 `#212121` 断层；校准官方 `zh-CN`（`安装插件`/`设置`/`找不到技能`/`未找到插件`）；远端 OAuth 连接与云端编辑/安装按钮原位置灰。
  3. **M09**：[App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L12237) 向独立 `/archive` 传递完整项目分组与删除能力；统一 `ArchiveView.tsx` 独立态与设置态结构（移除自造 `<h2>归档</h2>` 简陋分支、自造说明横幅与底部总数栏）；在 `ArchiveView.css` 定义完整双主题局部 token 消除未定义 `--settings-*` 与 `#212121` 断层；无云端源时将筛选中「云端」/「定时任务」原位置灰。
  4. **M10**：修复 `CloudEnvironmentsView.css` & `CloudDraftView.css` 全部未定义 `--bg-surface`/`--bg-surface-2`/`--text-muted` 与 0 条 Light 规则、清理旧死代码；汉化 `CloudDraftRepositories.tsx` 裸英文（`Manage`/`Add git repository`/`Remove`）；校准独立页 `<h1>Codex 云端</h1>` 与 `此工作空间暂不支持设置云环境`；离线/无资格时创建/保险库/发布/连接原位置灰。

---

## 15. 全量验证与验收检查清单（Verification Checklist）

三轨代码合入后，按 `AGENTS.md` 与 [MASTER-PIXEL-PARITY-QUEUE.md](MASTER-PIXEL-PARITY-QUEUE.md#L269-L274) 执行以下逐项检查：

### 15.1 静态与自动化不变量（全部必须退出码 `0`）
- [ ] `npx tsc --noEmit`（全仓 0 TypeScript 报错）
- [ ] `npm run build`（Vite 前端产物构建成功）
- [ ] `node scripts/verify-shortcuts.mjs`（快捷键作用域与映射无回归）
- [ ] `node scripts/verify-ui-parity-release.mjs`（若适用）
- [ ] `git diff --check`（无尾随空白与冲突标记）
- [ ] `git -C D:\Repos\codex-app-offline status --short`（官方只读仓库输出为空）
- [ ] 复跑 CSS 未定义变量扫描脚本：确认 M01–M10 全部 CSS 文件 `undef_NO_fallback = []`，且每个视图在 `[data-theme="dark"]` 与 `[data-theme="light"]` 下画布均为 `#181818` / `#ffffff`。

### 15.2 原生 Tauri WebView2 双主题 × 双视口实机采图对比（`@verifier`）
在隔离 `CODEX_HOME` + `1280×860 @1x`（宽窗）与 `960×700 @1x`（窄窗）× Dark & Light 四组条件下逐页核验：
- [ ] **壳层 & Rail / Explore**：左 Rail 宽度精确 `52px`；Rail 提示中文无裸英文 `"Space"`；Explore 弹层严格仅含 `代码审查`/`项目`/`图像`/`GPT`/`站点` 5 项（无 `Worktrees`/`收件箱`/`云开发环境`/`已归档的聊天`，无 M12 假页）。
- [ ] **288px 侧栏折叠验证**：进入 `M01`、`M02`、`M03`、`M04`、`M05`、`M07`、`M08`、`M09`、`M10(列表/创建)` 时，288px 聊天列表侧栏完全隐藏（`mainRect.x === 52`）；切回首页 `/` 或对话 `/local/:id` 时聊天侧栏立即恢复。
- [ ] **双主题像素核查（Dark `#181818` & Light `#ffffff`）**：
  - [ ] M01 `LibraryView`（含空态/预览分栏/清理页 + 置灰上传/分享/收藏按钮）
  - [ ] M02 `AutomationsView`（含空态/新建表单/删除弹窗 + 置灰分享）
  - [ ] M03 `Plugins` & `Skills` 目录及详情弹窗（含 Dark/Light 零 `#212121` 断层 + 置灰 OAuth/云端安装）
  - [ ] M04 `CodeReview` 引导态 & 本地审查态（含置灰 `设置 GitHub`/`设置 GitLab（测试版）`，无 `winget` 教程卡）
  - [ ] M05 `SitesView` 列表/网格/设置详情（零透明失效卡片/输入框，Light 模式清晰可读，置灰创建/发布/编辑/删除）
  - [ ] M06 `InboxView` 通知页（标题 `通知`、搜索+筛选+全部标为已读、无自造按钮/无 `window.confirm`）
  - [ ] M07 `ImagesView`（底部 Composer 始终在位，离线/无权时诚实置灰，无括号技术说明）
  - [ ] M08 `GptsView`（页头含置灰 `我的 GPT`/`+ 创建`，详情无多余底栏说明段）
  - [ ] M09 `ArchiveView` 独立 `/archive`（与设置页同表结构、分组/筛选完备、无自造说明横幅）
  - [ ] M10 `CloudEnvironmentsView` & `CloudDraftView`（零未定义变量、零裸英文、离线诚实置灰）
- [ ] **交互与原生底线（`I1`–`I8`）**：所有页 `docOverflowX === false`、`consoleErrors.length === 0`、`STRAY_PROCS === 0`；全部弹窗与弹层支持 `Escape` 关闭并归还焦点至触发器；中文 IME 选字期间 `Enter`/`Escape` 不误提交或误关闭；无浏览器原生蓝色焦点矩形残留。
