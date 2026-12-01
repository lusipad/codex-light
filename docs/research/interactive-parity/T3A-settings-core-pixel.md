# Tier 3A：设置壳层 / 侧边栏（CW-07）、常规与配置（CW-06）及核心设置分区（S01–S17）逐像素与交互取证审计

> **审计角色**：`t3a-audit`（只读取证，严格未修改 `src/`、`src-tauri/` 及 `D:\Repos\codex-app-offline`）
> **状态**：`调研完成（待双轨并行实施）`
> **核心用户指令**：**「逐个页面对照，像素级复刻，包括功能、交互；做不到的可以置灰，不要自己造新轮子」**
> **适用范围**：设置壳层与侧边栏（`CW-07`）、`CW-06`（将实验功能迁出 `general-settings` 归入 `agent`）、核心设置分区 `S01`–`S17` 及云端专属分区（`parental-controls`、`data-controls`、`ads-controls`、`passwords`、`cloud-computer`）诚实门控/置灰决策。

---

## 0. 基准环境与取证来源（全只读）

| 项 | 钉死基准值 |
|---|---|
| 官方 Windows Codex App | `26.1120.6357.0`（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` `26.1120.50957`，`codexBuildNumber=30866`） |
| 官方解包 Webview 资源（只读） | `D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\assets\` |
| 官方 `zh-CN` 语言包（42,876 词条） | `locales/keys.4f006d52a0676d42.json.codex-gzip` + `locales/zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip` |
| 官方基准截图与 DOM 测量（`1280×860 @1x`, `zh-CN`） | `.ref/parity/pixel-26.1120/reference/settings-worktrees-fullpage-{dark,light}-1280x860.{png,json}`；`.ref/parity/pixel-26.1120/reference/settings-worktrees-{dark,light}-1280x860.{png,json}`（Dialog 模式） |
| 核心官方 Chunk 锚点 | Shell/Nav：`async/468418.3491a7e111.js`（`eF` / `Y6nA` / `QyE3` / `a4Ud#SettingsLayout`）、`async/259101.a3c6bc9067.js`（`FRRX#ep` 导航可见性矩阵）、`async/163341.a0e14d03d9.js`（懒加载路由表）、`async/464724.d16736f4ef.js`（`z1hD#SettingsDialog`）、`async/4ff0598cbb79.css`（Dialog 样式） |
| 本地对照源码（只读） | `src/components/SettingsView.{tsx,css}`、`SettingsGeneralRows.css`、`GeneralOpenPreferences.tsx`、`GeneralPreferenceSelect.{tsx,css}`、`SettingsNavIcon.tsx`、`src/types.ts`、`src/styles.css`、以及 `S01`–`S17` 对应组件与样式 |

---

## 1. 设置壳层与侧边栏（`SettingsView.{tsx,css}` — CW-07）

### 1.1 官方 7 大侧边栏分组、排序与动态重排规则

取证锚点：`async/468418.3491a7e111.js` `eF=[...]`（偏移 `@31248`）与 `eF.map(...)` 重排逻辑：

| # | 官方分组 `key` | 官方 `zh-CN` 标题（locale key） | 官方 `slugs` 声明顺序 | 本地 `SettingsView.tsx:91-151` 现状与差异 |
|---|---|---|---|---|
| 1 | `profile` | `个人资料`（`settings.nav.heading.profile`） | `["profile"]`（渲染 20px 头像 + 显示名 + 右侧 `↗` 图标，点击跳转 `/profile`） | 分组存在；点击经 `onOpenProfile` 跳转；未登录时需与官方一致显示“个人资料”占位 |
| 2 | `account` | `账户`（`settings.nav.heading.account`） | `["security","account","parental-controls","trusted-contact","safety","usage","billing","analytics","consumer-view","usage-code-review"]`（另在条件满足时附带 `购买礼品卡` 对话框触发项） | 仅列 `account`、`usage`；见 §1.5 云端门控矩阵 |
| 3 | `app` | `应用`（`settings.nav.heading.app`） | `["general-settings","appearance","notifications","voice","agent","personalization","pets","keyboard-shortcuts","debug"]` | **文案错**：`pets` 写为 `虚拟宠物`（L117），官方 `26.1120` 实测与 `Y6nA` 均为 **`迷你界面和智能伙伴`** |
| 4 | `data-privacy` | `数据与隐私`（`settings.nav.heading.dataPrivacy`） | 声明：`["import","data-controls","archived-chats","ads-controls","storage","agreements"]`；**ChatGPT 登录态动态重排**：将 `data-controls` 与 `agreements` 移至组末 → `["import","archived-chats","ads-controls","storage","data-controls","agreements"]`（与 `settings-worktrees-fullpage-dark-1280x860.json` 实测顺序完全吻合） | **文案与架构双漂移**：`storage` 写为 `存储空间`（L126 & L623），详见 §1.2 关键取证发现；缺失动态重排（若未展示 `data-controls`/`agreements` 则当前 3 项顺序一致） |
| 5 | `teams` | `null`（无分组标题） | `["teams"]`（仅工作空间管理员可见） | 保持门控隐藏（与官方个人/未登录态一致） |
| 6 | `integrations` | `集成`（`settings.nav.heading.integrations`） | `["plugins-settings","file-type-handlers","rosalind","passwords","computer-use","chronicle","appshots","codex-micro","mcp-settings","skills-settings","browser-use","cloud-computer","extension"]` | 含 `plugins-settings`、`computer-use`、`appshots`、`browser-use`；云端专属 `passwords` / `cloud-computer` 见 §1.5（详细整合审阅归 T3B） |
| 7 | `coding` | `编码`（`settings.nav.heading.coding`） | `["hooks-settings","gateways","connections","cloud-settings","codex-cloud","cloud-environments","code-review","git-settings","local-environments","environments","worktrees"]` | 含 `hooks-settings`、`connections`、`cloud-settings`、`codex-cloud`、`code-review`、`git-settings`、`local-environments`、`worktrees`（详细审阅归 T3B） |
| 底部 | 外链 | `安全设置`（`settings.nav.securitySettings`） | `securitySettingsEnabled` 为真时在侧栏底部渲染外链按钮（`settings-worktrees-fullpage-dark` `y=876` 可见） | 本地未渲染（仅在 ChatGPT 登录且可用时出现，离线/未登录隐藏即可） |

### 1.2 官方 `zh-CN` 导航与页标题校准表（含 `storage` 关键取证纠偏）

取证锚点：`async/468418.3491a7e111.js#Y6nA`（偏移 `@16084..20400`）中 `function g(e, t=!1, a=!1)`：

```js
// 468418.3491a7e111.js @19780 (原文摘录)
function g(e, t = !1, a = !1) {
  if ("storage" === e) return u.deviceStorage; // 强制返回 settings.nav.deviceStorage ("设备存储")！
  if ("rosalind" === e) return l.title;
  if ("extension" === e) { ... }
  if ("usage" === e && t) return u.enterpriseUsage; // 企业/工作空间返回 "使用情况"；个人返回 "使用情况和计费"
  if ("passwords" === e) return r.N.title;
  if ("cloud-computer" === e) return o.P.title;
  if ("teams" === e) return c.T.title;
  if (a) { ... }
  return "cloud-environments" === e ? u.legacyCodexCloud : u[e];
}
```

> [!IMPORTANT]
> **关于 `S17` (`storage`) 命名与页面的关键取证纠偏**：
> 任务提示与旧队列中提到“`ChatGPT 存储空间` not `存储空间`”。但直接对钉死基准 **`26.1120.6357.0`** 反汇编交叉验证后证实：
> 1. 官方 `zh-CN` 词典虽然保留了历史词条 `settings.nav.storage => "ChatGPT 存储空间"` 与 `settings.overview.storage => "查看你的 ChatGPT 存储空间使用情况，并管理文件"`，但 **`26.1120.6357.0` 全量 Webview JS 中没有任何组件挂载 `settings.overview.storage`**；
> 2. `async/468418.3491a7e111.js#Y6nA#g()` 第一行即无条件短路：`if ("storage" === e) return u.deviceStorage;` → **`"设备存储"`**（`settings.nav.deviceStorage`）；
> 3. `async/163341.a0e14d03d9.js @860668` 将 `storage` 唯一挂载至 **`async/463215.8e90816987.js#tysq#DeviceStorageSettings`**，其副标题固定为 `settings.overview.device-storage` = **`"查看此电脑的存储空间占用情况并管理本地文件"`**，页面内容完全围绕本地设备存储（`此设备` / `管理工作树` / `已归档的聊天` / `清理旧聊天` / 本地目录占用明细）；
> 4. 本地 `SettingsView.tsx:126,623` 当前写着 `"存储空间"`，`StorageSettings.tsx:213-369` 却保留了早期 Web 版“云端存储配额”界面并在未登录时报错红条。
>
> **建议口径（严格对齐 `26.1120.6357.0` 桌面真值）**：侧栏与 H1 统一改为 **`设备存储`**，页面主干按 `463215#DeviceStorageSettings` 重构（详见 §3 `S17`）；如协调者/用户因旧回归脚本 `scripts/verify-storage-settings.mjs` 需保留云端配额能力，须明确决策，不能继续把“存储空间”错名与云端报错条挂在本地设置页顶。

| 分区 Slug | 官方 `zh-CN` 导航/H1 文案 | 官方 Locale Key | 官方页副标题（`settings.overview.*`） | 本地现状（`SettingsView.tsx`） | 差距 ID |
|---|---|---|---|---|---|
| 侧栏标题 | `设置`（`<h1>`, `18px/600/24px`） | `settings.nav.title` | — | `SettingsView.tsx:496` 用 `<h2 className="settings-nav-title">设置</h2>` | `T3A-GAP-01` |
| `profile` | `个人资料`（登录后显示 `{name}` + `↗`） | `settings.nav.profile` | —（独立资料页） | 一致 | — |
| `account` | `账户` | `settings.nav.account` | `查看你的账户详情`（`settings.overview.account`） | `SettingsView.tsx:627-640` 未在 `.panel-page-header` 渲染副标题，被下沉到子组件产生 33px 断层 | `T3A-GAP-02` |
| `usage` | `使用情况和计费`（企业：`使用情况`） | `settings.nav.usage` / `enterpriseUsage` | `跟踪你的使用情况并查看限额`（`256522`） | 同 `T3A-GAP-02`（副标题下沉产生 33px 断层） | `T3A-GAP-02` |
| `general-settings` | `常规` | `settings.nav.general-settings` | `设置应用语言和其他偏好` | 标题/副标题对齐；但页底错挂 `<ExperimentalFeatures />`（CW-06） | `T3A-GAP-06` |
| `appearance` | `外观` | `settings.nav.appearance` | `选择应用中显示的颜色和字体` | 同 `T3A-GAP-02`（副标题下沉） | `T3A-GAP-02` |
| `notifications` | `通知` | `settings.nav.notifications` | `选择要接收的通知及接收方式` | 标题/副标题对齐 | — |
| `voice` | `语音` | `settings.nav.voice` | `设置语音聊天和听写` | 同 `T3A-GAP-02`（副标题下沉） | `T3A-GAP-02` |
| `agent` | `配置` | `settings.nav.agent` | `配置新聊天的权限、网页访问和智能体回复 了解更多` | 标题/副标题对齐；缺少 `实验功能 (Beta)` 分节（CW-06） | `T3A-GAP-06` |
| `personalization` | `个性化` | `settings.nav.personalization` | `选择助手要记住的内容及其回复方式` | 同 `T3A-GAP-02`（副标题下沉） | `T3A-GAP-02` |
| `pets` | **`迷你界面和智能伙伴`** | `settings.nav.miniAndPets` | `选择一个智能伙伴，在应用中陪伴你`（`settings.overview.pets`） | `SettingsView.tsx:117` 错写为 **`虚拟宠物`** + 同 `T3A-GAP-02` | `T3A-GAP-03` |
| `keyboard-shortcuts` | `键盘快捷键` | `settings.nav.keyboard-shortcuts` | `查看并更改键盘快捷键` | 组件自渲染 `.panel-page-header`（含右侧重置按钮），基本对齐 | `T3A-GAP-27` |
| `import` | `导入` | `settings.nav.import.v2` | `从其他编码工具导入设置`（`234284`） | 同 `T3A-GAP-02`（副标题下沉） | `T3A-GAP-02` |
| `archived-chats` | `已归档的聊天` | `settings.nav.archived-chats` | `查找已归档的聊天，并恢复你想继续使用的聊天` | 同 `T3A-GAP-02`（副标题下沉） | `T3A-GAP-02` |
| `storage` | **`设备存储`**（旧版为 `ChatGPT 存储空间`） | `settings.nav.deviceStorage` | `查看此电脑的存储空间占用情况并管理本地文件`（`settings.overview.device-storage`） | `SettingsView.tsx:126,623` 错写为 **`存储空间`** + 架构仍停留在云端配额 + 同 `T3A-GAP-02` | `T3A-GAP-04` |

### 1.3 Dark (`#181818`/`#151515`) 与 Light (`#ffffff`) 逐像素几何与色值规范

基于 `.ref/parity/pixel-26.1120/reference/settings-worktrees-fullpage-{dark,light}-1280x860.{png,json}` 直接采样与 DOM 边界提取：

| 视觉/几何锚点 | 官方 Dark (`1280×860 @1x`) | 官方 Light (`1280×860 @1x`) | 本地现状（`SettingsView.css` / `styles.css`） | 差距 ID |
|---|---|---|---|---|
| 最左 Rail（`x=0..51`, `w=52`） | `#151515` (`rgb(21,21,21)`) | `#ffffff` | 继承 `--bg-primary: #212121`（偏浅 +9 灰阶） | `T3A-GAP-05` |
| 设置左侧导航栏（`x=52..339`, **`asideWidth=288`**, `asideRight=340`） | `#151515` (`rgb(21,21,21)`) | `#ffffff` | `SettingsView.css:4` `--settings-sidebar-bg: var(--bg-primary, #212121)`（未与主画布区分层次且偏浅） | `T3A-GAP-05` |
| 侧栏右边界 1px 分隔线（`x=340`） | `#212121` (`rgb(33,33,33)`) | `#f6f6f6` (`rgba(26,28,31,0.04)`) | `SettingsView.css:5` `rgba(255,255,255,0.08)`（在 `#212121` 上合成为 `#333333`，明显过亮） | `T3A-GAP-05` |
| 右侧主内容画布（`x=341..1279`） | **`#181818`** (`rgb(24,24,24)`), 左上圆角 **`12px 0 0 0`** | **`#ffffff`**, 左上圆角 **`12px 0 0 0`** | `SettingsView.css:3` `#212121`（明显发灰）；`SettingsView.css:334` `border-radius: 10px 0 0 0`（差 2px） | `T3A-GAP-05` |
| 侧栏标题 `设置` | `x=68, y=57, w=264, h=24`, `18px / 600 / 24px` | 同左，`rgb(26,28,31)` | `h2` 而非 `h1`（`SettingsView.tsx:496`） | `T3A-GAP-01` |
| 侧栏搜索框 | `role="searchbox"`, `placeholder="搜索"`, `radius=9999px`, `13px/430/20px` | 同左，`#ffffff` 填充 | 对齐（`SettingsView.css:98-108`） | — |
| 侧栏激活项 | `x=60, w=262, h=30, radius=10px, pad=5px 8px, gap=8px`, **`#272727`** | 同左，**`#f2f3f3`** | `SettingsView.css:10` `rgba(255,255,255,0.09)` 在 `#151515` 上偏亮，应校准为 `rgba(255,255,255,0.075)` / `#272727` | `T3A-GAP-05` |
| 主内容列宽 & `h1` | `max-width=728px`, **`h1: x=441.5, y=74, h=33.6`**, `28px / 500 / 33.6px`, `#ffffff` | 同左，`rgb(26,28,31)` | `max-width: 728px` / `28px / 500 / 33.6px` 已接近；但 9 个分区把副标题放在 `.panel-page-header`（`margin-bottom: 33px`）**下方**，导致 H1 到副标题实测间距变为 ~33px（官方仅 `4px`） | `T3A-GAP-02` |
| 节/行 1px 水平分隔线 | **`#2b2b2b`** (`rgb(43,43,43)` / `rgba(255,255,255,0.08)` over `#181818`) | **`#ededed`** (`rgb(237,237,237)` / `rgba(26,28,31,0.08)`) | `SettingsView.css:6` `rgba(255,255,255,0.1)` 在 `#212121` 上合成为 `#373737`（过亮） | `T3A-GAP-05` |
| 禁止陈旧灰底外框卡片 | 全部平铺透明底 + 1px 水平细线，无外层灰盒 | 同左 | `ExperimentalFeatures.tsx:51`（`.card-section`）、`AppearanceSettings.tsx:358,371`（`.card-section`）、`NotificationSettings.css`（`.notification-settings-card`）、`ProfileSettings.tsx:613`（`.public-profile-empty-card`）仍残留卡片样式 | `T3A-GAP-05` |
| 下拉框控件（Select） | `h=28px, radius=10px, pad=0 12px`, `bg=rgba(255,255,255,0.031)`, `border=1px solid rgba(255,255,255,0.082)` | `bg=#ffffff`, `border=1px solid rgba(26,28,31,0.08)` | `SettingsView.css:15-17` Dark 为 `bg=0.05 / border=0.14`（边框明显偏白偏粗） | `T3A-GAP-05` |
| 开关控件（Switch） | `32×20px`, 开启态 `#0285ff` | 同左 | `SettingsView.css:24-29` 已对齐；但 `AppearanceSettings.tsx:400`、`NotificationSettings.tsx:148` 各自另写样式需统一 | `T3A-GAP-05` |
| **主操作按钮（Primary CTA）** | **单色高对比实心**（`Sm6l#$` `color="primary"`：Dark `#ffffff` 底 `#0d0d0d` 字；Light `#0d0d0d` 底 `#ffffff` 字） | Light `#0d0d0d` 底 `#ffffff` 字 | **严重视觉漂移**：`styles.css:4845-4853`（`#3a83f7`）、`SettingsView.css:665`（`#0285ff`）、`ProfileSettings.css:291-302`（`#0285ff`）、`ImportSettings.css:88`（`#0285ff`）全渲染为刺眼亮蓝！ | `T3A-GAP-05` |

### 1.4 Fullpage vs Dialog 两种呈现模式对照

取证锚点：`async/464724.d16736f4ef.js`（`z1hD#SettingsDialog`）、`async/114243.78de2aa206.js`（`jxU8#SettingsPage`）、`async/4ff0598cbb79.css`、以及官方截图 `settings-worktrees-{dark,light}-1280x860.{png,json}`：

| 维度 | Fullpage 模式（独立路由 `/settings/*`） | Dialog 模式（应用内打开设置模态层） | 本地现状与建议 |
|---|---|---|---|
| 触发入口 | 直接深链/路由 `/settings/*`（官方基准 `?initialRoute=/settings/*`） | 主界面点击“设置”触发模态弹层 | `src/App.tsx:12507` 仅实现 Fullpage 模式 |
| 容器尺寸与圆角 | 占满主内容区（Rail 52 + Sidebar 288 + Main `calc(100%-340px)`），Main 左上 `12px` | `width: min(calc(92vw / zoom), 1200px)`；`height: min(calc(85dvh / zoom), 784px)`；`border-radius: 20px`；`outline: 0.5px solid var(--color-border)`；遮罩 `#0000002e` + `backdrop-filter: blur(3px)` | Fullpage 仍是 Tier 3A 主验形态（与 P08 基准一致）；如需补齐 Dialog 壳层，可作为独立壳层开关在 `SettingsView` 外层封装，避免影响 1280×860 Fullpage 像素回归 |
| 侧栏宽度与配色 | `288px`，Dark `#151515` / Main `#181818`；Light `#ffffff` / `#ffffff` | `min(33.333%, 275px)`，Dark 侧栏 `#2d2d2d` / Main `#282828`；Light 侧栏 `#f9f9f9` / Main `#ffffff`；右上角 `×` 按钮；`Escape` 关闭（快捷键录制态 `[data-codex-shortcut-capture]` 内屏蔽 `Escape`） | **Tier 3A 优先级**：先将 Fullpage 的 Dark（`#151515`/`#181818`/`#2b2b2b`）与 Light（`#ffffff`/`#ededed`）打至 ≤1px 像素闭环，同时预留 `.settings-dialog` token 供主壳接入 |

### 1.5 云端专属设置分区的诚实门控 / 置灰决策矩阵

取证锚点：`async/259101.a3c6bc9067.js#FRRX#ep`（导航项可见性门控）：

| 分区 Slug | 官方 `zh-CN` 名称 | 官方 Chunk 锚点 | 官方自身可见性门控（`259101#ep`） | 缺失的宿主/云端能力 | Tier 3A 诚实处理策略（严禁造假轮子） |
|---|---|---|---|---|---|
| `S03` `parental-controls` | `家长控制`（`settings.nav.parental-controls`） | `990907.83e99e1e1f.js` | `"allowed" === tu.status`（仅个人 ChatGPT 账号且服务端开放） | ChatGPT 家庭绑定 API、青少年安全通知、静默时段/学习时间云端策略 | **保持门控隐藏**（与官方未登录/无资格态完全一致）。若未来要在侧栏显式展示，须设导航项 `disabled` + 悬停说明“需 ChatGPT 云端家庭服务支持”，禁止手写假绑定表单 |
| `S14` `data-controls` | `数据管理`（`settings.nav.chatGptDataControls`） | `673345.a326a9f02a.js` | `"chatgpt" === eF \|\| "chatgptAuthTokens" === eF` | ChatGPT 云端训练开关、共享链接管理、导出全量云端数据、云端归档/删除所有聊天、Sentinel SDK、营销隐私、重置 ChatGPT Work | **保持门控隐藏（未登录）或云端只读置灰**：严禁伪造“导出本地 JSON”冒充“导出 ChatGPT 数据”或“删除所有聊天” |
| `S16` `ads-controls` | `广告设置`（`settings.nav.ads-controls`） | `114243.78de2aa206.js#PTJJ` | `ta`（`adsControls` 资格，仅含广告的 Free/Go 套餐可见） | 服务端广告历史、兴趣主题、广告个性化开关 | **保持门控隐藏**（官方对 Plus/Pro/未登录同样隐藏） |
| `passwords` | `密码`（`452582#N.title`） | `452582.c67171fc5d.js` | `tk \|\| tH`（受功能开关与云端浏览器托管凭证门控） | OpenAI 云端加密密码保险库（Cloud Browser Credentials） | **保持门控隐藏**（绝不自造本地明文/伪密码管理器） |
| `cloud-computer` | `云端计算机`（`237549#P.title`） | `237549.756666d8ea.js` | `ts && allowed`（ChatGPT 云端计算机后端） | OpenAI 托管云端浏览器会话/Cookie/持久化云主机 | **保持门控隐藏**（无宿主云机接口时不冒充） |

---

## 2. CW-06 专项审计：常规（`S05`）与配置（`S09`）

### 2.1 `CW-06` 铁证：`<ExperimentalFeatures />` 必须从 `general-settings` 移至 `agent`

| 证据维度 | 官方 `26.1120.6357.0` 实证 | 本地源码错误位置 |
|---|---|---|
| `S05` 常规（`25051.1c498ad26b.js#deEH`） | `GeneralSettings` 全文 **0 次**引用 `experimental` / `ExperimentalFeatures` | `src/components/SettingsView.tsx:778` 在 `activeSection === "general-settings"` 末尾错误挂载 `<ExperimentalFeatures connected={appServerStatus.connected} />` |
| `S09` 配置（`181649.8480631449.js#uTDl`） | `ConfigurationPanel`（`eR`）内置子组件 **`eA`**（`settings.general.experimentalFeatures` → `实验功能 (Beta)`），位于 `智能体默认设置` 下方、`工作空间工具` 上方 | `src/components/SettingsView.tsx:264,442` 将历史 `initialSection === "experimental"` 错误重定向到 `"general-settings"`，应改为重定向到 **`"agent"`** |
| 受影响的既有回归脚本 | — | `scripts/verify-experimental-features.mjs:93,109,111`、`scripts/verify-settings-partitions.mjs:89` 仍断言 `general-settings` 含 `<ExperimentalFeatures />` 与 `重启 Codex Light`，实施时必须同步更新！ |

### 2.2 `S05` `general-settings`（常规）逐行对照审计

官方锚点：`async/25051.1c498ad26b.js#deEH`（`tu` 权限组、`ap()` 常规组、`composer` 编辑器组）。
本地文件：`src/components/SettingsView.tsx:645-780`、`src/components/GeneralOpenPreferences.tsx:1-391`、`src/components/GeneralPreferenceSelect.{tsx,css}`、`src/components/SettingsGeneralRows.css`。

| 分组 | 官方顺序与 `zh-CN` 标签 / 描述 | 本地 `file:line` 现状 | 差距 ID & 处理动作 |
|---|---|---|---|
| **权限** | 1. `默认权限`（锁定开启开关）<br>2. `完整访问权限`（开关 + 二次确认弹窗） | `GeneralOpenPreferences.tsx:135-278` 结构与文案已对齐；**但**确认弹窗提交按钮 `SettingsView.css:665` 用亮蓝 `#0285ff` | `T3A-GAP-07`：确认按钮改为单色主按钮 token（危险/主按钮一致） |
| **常规** | 1. `项目外聊天的文件夹`（`tQ` `projectlessFolder`） | 缺失 | `T3A-GAP-08`：补齐行或若暂无配置键可诚实保留缺失记录；若已有 workspace/config 能力优先实接 |
| **常规** | 2. `默认文件打开位置`（`a_`） | `GeneralOpenPreferences.tsx:327` 已实现（真实读取宿主应用） | 对齐 |
| **常规** | 3. `智能体环境`（`aT`，Windows 原生 / WSL，含旧版 WSL 迁移横幅 `tV`） | 缺失 | `T3A-GAP-08`：若当前 Windows 宿主仅原生运行未接 WSL bridge，可诚实置灰选项或按能力展示“Windows 原生（WSL 暂不可用）” |
| **常规** | 4. `集成终端 Shell`（`aA`，仅 Windows） | `GeneralOpenPreferences.tsx:339` 已实现 | 对齐 |
| **常规** | 5. `应用语言`（`aN`，副标题仅 `选择菜单和控件的显示语言`，下拉含 `搜索语言` 输入框） | `SettingsView.tsx:656-671` 副标题多出非官方免责声明 `（偏好会持久保存并同步；当前桌面界面文案为简体中文）`，下拉无搜索框 | `T3A-GAP-09`：删去非官方括号后缀，恢复官方 `选择菜单和控件的显示语言`；`GeneralPreferenceSelect` 支持可选搜索框（`searchable`） |
| **常规** | 6. `登录时启动`（`aC`，Windows 显示 `打开“启动应用”` 按钮拉起 `ms-settings:startupapps`） | 缺失 | `T3A-GAP-10`：新增行，按钮调用 Tauri 打开 `ms-settings:startupapps`（若宿主未开放命令则诚实 `disabled` + 提示） |
| **常规** | 7. `关闭窗口前确认`（`tG`） | `SettingsView.tsx:673-695` 已实现，文案与选项（`从不` / `仅在使用“关闭”快捷键时` / `始终`）精确匹配 | 对齐 |
| **常规** | 8. `默认使用完整视图`（`ty`） | `SettingsView.tsx:697-720` 已实现 | 对齐 |
| **常规** | 9. `运行时防止系统休眠`（`aZ`） | 缺失 | `T3A-GAP-10`：若暂无 Rust `SetThreadExecutionState` 宿主命令，展示官方行并诚实置灰 `disabled`（或隐藏并登记宿主缺口） |
| **常规** | 10. `自动归档不活跃的聊天`（`tP`，`0/1/7/14/30/90` 天）<br>11. `压缩本地聊天历史记录`（`t8`）<br>12. `打开源许可证`（`ax`，`查看`） | 均缺失（`ar` 速度、`t3` 推理强度、`tM` 首页建议、`ay`/`av` 更新均受官方 gate 控制） | `T3A-GAP-10`：可本地实现或诚实置灰；**禁止**做假开关 |
| **常规（自造/遗留行）** | **不在 `25051#deEH#ap()` 中！** | `GeneralOpenPreferences.tsx:351-385` 存在 `底部面板` 开关与 `默认终端位置`（`底部`/`右侧`）两行旧版/自定义行 | `T3A-GAP-11`：**剥离或核实**：`26.1120` 官方 `常规` 页已移除这两行，属于自留旧轮子（移除前同步检查 `scripts/verify-settings-ui-correction.mjs`） |
| **编辑器** | 1. `纯文本编辑器`（`ab`）<br>2. `显示上下文使用情况`（`aU`，副标题 `查看当前聊天距离上下文上限还有多少空间`）<br>3. `发送快捷键`（`ta`）<br>4. `后续消息处理方式`（`az`） | `SettingsView.tsx:723-776`：缺少 `纯文本编辑器`；第 2 行文案写为 `显示上下文窗口使用情况` 且缺官方副标题；第 3、4 行与官方高度一致 | `T3A-GAP-12`：校正第 2 行标签为 `显示上下文使用情况` 并补官方副标题；`纯文本编辑器` 未接入时诚实置灰或登记缺口 |
| **页底（CW-06 错位）** | 无 | `SettingsView.tsx:778` `<ExperimentalFeatures />` | `T3A-GAP-06`：**彻底移出 `general-settings`**，归入 `S09` `agent`！ |

### 2.3 `S09` `agent`（配置）逐行对照审计

官方锚点：`async/181649.8480631449.js#uTDl`（`eR` 主容器、`eL` 配置文件与默认项、`eA` 实验功能、`ez` 工作空间工具、`K9wN` 本地/云端切换）。
本地文件：`src/components/AgentSettings.{tsx,css}`（491 行）、`src/components/ExperimentalFeatures.tsx`（68 行）。

| 分节 | 官方 `181649#uTDl` 结构与 `zh-CN` 文案 | 本地 `file:line` 现状 | 差距 ID & 处理动作 |
|---|---|---|---|
| **页头与告警** | `配置` + `配置新聊天的权限、网页访问和智能体回复 了解更多`；有配置层冲突/警告时显示 `caution` 横幅 + `打开文件` | `SettingsView.tsx:630-641` + `AgentSettings.tsx:337-360` 已基本对齐 | 微调：确保横幅使用统一 token（无硬编码灰盒） |
| **智能体配置** | `配置范围`（`项目配置`/`全局配置`/`用户配置`/`管理员配置`）+ `配置文件`（`查看当前所选配置对应的 config.toml 文件` + `打开`） | `AgentSettings.tsx:362-409` 已对齐 | 对齐 |
| **智能体默认设置** | 1. `显示自定义权限选项`（`agent-custom-permissions`）<br>2. `批准策略` / `沙盒设置` / `允许网络访问` / `网页搜索` / `输出详细程度` / `推理摘要` | `AgentSettings.tsx:411-488` 已实现第 2–7 项；缺少 `显示自定义权限选项` | `T3A-GAP-13`：评估配置键后补齐或诚实置灰 |
| **实验功能 (Beta)（CW-06 归位）** | `181649#eA`：节标题 `实验功能 (Beta)`；发生修改后在节头副标题以危险红字提示 `重启 Codex 以应用实验功能更改`；包含 `请求用户输入`（`agent-request-user-input`）及后端返回的所有 Beta 开关；**无 `重新读取` 按钮** | 目前错挂在 `general-settings`；且 `ExperimentalFeatures.tsx:43-44,51,66` 存在三大问题：① 包在陈旧 `.card-section` 灰盒内；② 写死产品名 `重启 Codex Light 以应用实验功能更改`；③ 自造了官方不存在的 `重新读取` 按钮 | `T3A-GAP-06` & `T3A-GAP-14`：<br>1. 移入 `AgentSettings.tsx` 作为平铺 `.settings-flat-section` 分节（1px 水平分隔线，删 `.card-section`）；<br>2. 改文案为 `重启 Codex 以应用实验功能更改` 并按官方移至节头副标题红色提示；<br>3. 移除自造 `重新读取` 按钮；<br>4. 同步更新 `scripts/verify-experimental-features.mjs` 与 `scripts/verify-settings-partitions.mjs` |
| **工作空间工具** | `181649#ez`（`settings.agent.dependencies.sectionTitle`：`工具` / 当前版本 / `检查工具` / `重新安装工具`） | 本地未渲染 | `T3A-GAP-15`：受官方 desktop workspace-deps 门控；无 Tauri 依赖安装宿主时保持门控隐藏或诚实置灰 |

---

## 3. 核心设置分区 `S01`–`S17` 逐页取证审计

> 说明：`S03`（`parental-controls`）、`S14`（`data-controls`）、`S16`（`ads-controls`）已于 §1.5 完整给出云端门控与置灰结论；`S05`（`general-settings`）与 `S09`（`agent`）已于 §2 给出逐行审计。以下逐一核验其余全部核心分区。

### `S01` `profile`（个人资料）— 复核 P03 像素与未登录置灰

- **官方锚点**：`async/46798.1e9a3da8fd.js`、`403035`、`584510`（P03 已做详细取证，见 `docs/research/interactive-parity/P03-profile.md`）。
- **本地文件**：`src/components/ProfileSettings.{tsx,css}`、`src/components/SettingsView.tsx:310-314`。
- **复核结论与剩余差距**：
  - 已完成高还原部分：Hero 5 头像形状、内联资料编辑、5 指标统计卡、Showcase、52 周 Token 活动热力图、Top Plugins、Insights、右侧 320px 编辑抽屉及分享/裁剪弹窗。
  - `T3A-GAP-16`（Dark 画布底色 & 亮蓝主按钮）：`ProfileSettings.css:3` fallback 为 `#212121`（需跟随 `--settings-canvas-bg: #181818`）；`ProfileSettings.css:291-302` 将 `.public-profile-settings .primary-btn` 设为 `var(--profile-accent)`（亮蓝 `#0285ff`），需改为单色主按钮 token。
  - `T3A-GAP-17`（未登录 / API Key 态诚实置灰与去自造按钮）：`ProfileSettings.tsx:613-620,722-740` 在未登录/无个人资料时渲染 `.public-profile-empty-card` 灰框并附带自造 `重新读取` 按钮。官方对应态为简洁空态提示（`个人资料不存在或已设为私密` / 未登录提示），编辑与分享操作应诚实置灰 `disabled` 或隐藏，移除非官方 `重新读取` 按钮与厚重空卡片框。

### `S02` `account`（账户）

- **官方锚点**：`async/856083.eaf316892c.js#HmYV#t_`；locale：`settings.overview.account`（`查看你的账户详情`）、`pricingPlanConstants.free.name`（`免费版`）、`settings.chatGpt.account.deletion.row.label`（`删除账户`）。
- **本地文件**：`src/components/AccountSettings.{tsx,css}`（136 行）、`src/components/AccountDetails.tsx`（95 行）。
- **官方结构**：仅单一分节 `详细信息`，行序为：① `姓名`（点击弹窗编辑）② `用户名`（点击弹窗编辑）③ `电子邮箱`（只读）④ `套餐`（`免费版` / `Plus` / `Go` / `Pro` / `Business` / `Enterprise` / `Edu`）⑤ `GPT 构建者个人资料`（`can_edit` 时显示）⑥ `删除账户`（需 10 分钟内重登 + 邮箱与 `DELETE` 确认 + Sentinel SDK）。
- **差距与去轮子清单**：
  - `T3A-GAP-02`：`AccountSettings.tsx:81` 副标题 `<p className="account-settings-overview">` 在 `.panel-page-header` 之外，造成 33px 断层 → 迁入 `SettingsView` 共享页头。
  - `T3A-GAP-18`（去自造行/按钮 & 套餐文案校正）：
    1. `AccountSettings.tsx:7` 套餐映射写 `"Free"` / `"Team"` → 校正为官方 `zh-CN` **`免费版`** / **`Business`**；
    2. `AccountSettings.tsx:95-100` 自造了官方不存在的 **`账户状态`**（`已通过 ChatGPT 登录`）行 → 移除；
    3. `AccountDetails.tsx:59` 在 `详细信息` 节头自造了 **`重新读取`** 按钮 → 移除；
    4. `AccountSettings.tsx` 未登录态登录按钮沿用亮蓝 `.primary-btn` → 改为单色主按钮。
  - `T3A-GAP-19`（诚实置灰边界）：补齐 **`删除账户`** 官方槽位行，但因其依赖 ChatGPT Sentinel SDK 与 10 分钟 OAuth 重认证，按钮诚实 **`disabled`（置灰）** + tooltip 说明“需在 ChatGPT 网页端完成安全验证后删除账户”，绝不伪造删除弹窗。`GPT 构建者个人资料` 同理按权限门控或置灰外链。

### `S04` `usage`（使用情况和计费）

- **官方锚点**：`async/256522.7ccb9aec06.js#TMLa#sE`；导航名 `settings.nav.usage => "使用情况和计费"`（企业：`使用情况`）。
- **本地文件**：`src/components/UsageSettings.{tsx,css}`（335 行）。
- **官方结构**：页头副标题 `跟踪你的使用情况并查看限额` → 统一用量提示条（`ChatGPT 全部功能共用一个用量统计`）→ `套餐限额`（5h / 周 / 月进度条 + 重置倒计时 + `查看用量历史` / `最近的套餐用量`）→ `额度`（`购买更多额度` / `自动充值` / `升级套餐`）。
- **差距与诚实置灰**：
  - `T3A-GAP-02`：`UsageSettings.tsx:182-187` 副标题在组件内产生 33px 断层 → 迁入共享页头。
  - `T3A-GAP-20`（去自造刷新按钮与卡片）：移除 `UsageSettings.tsx:182-187` 顶右自造 `刷新` 药丸按钮；移除 `UsageSettings.tsx:260-269` 自造的 `当前套餐` 卡片区块（与官方平铺 1px 细线一致）。
  - `T3A-GAP-21`（云端计费动作诚实置灰）：`额度` 分节中的 `购买更多额度` / `自动充值` / `升级套餐` 涉及真实云端计费结账，若无真实结账会话则保持诚实 **`disabled` 置灰**（或明确标外链图标打开官方计费页，禁止模拟充值/假弹窗）。

### `S06` `appearance`（外观）

- **官方锚点**：`async/466880.0b0f88e6e1.js#JXf1` + `async/25051.1c498ad26b.js#deEH#aj`；locale：`settings.overview.appearance`（`选择应用中显示的颜色和字体`）、`settings.general.appearance.sansFontSize`（`无衬线字体大小`）、`settings.general.appearance.codeFontSize`（`代码字体大小`）、`settings.general.appearance.chromeTheme.translucentSidebar.short`（`半透明侧边栏`）、`settings.general.appearance.usePointerCursors.label`（`使用指针光标` / `悬停交互元素时切换为指针光标`）、`settings.general.appearance.diffMarkerStyle.description`（`使用颜色或 +/− 标记显示更改`）。
- **本地文件**：`src/components/AppearanceSettings.{tsx,css}`（412 行）。
- **差距清单**：
  - `T3A-GAP-02`：副标题下沉产生 33px 断层 → 迁入共享页头。
  - `T3A-GAP-22`（样式与控件统一）：移除 `AppearanceSettings.tsx:358,371` 陈旧 `.card-section` 外框；将 `AppearanceSettings.tsx:400` 独立手写 checkbox 开关替换为壳层统一的 32×20 `.switch-control`。
  - `T3A-GAP-23`（文案与缺失高级项）：
    1. `AppearanceSettings.tsx:379` 核对 `无衬线字体大小` / `界面字号` 与 `代码字体大小` 文案及副标题对齐 `466880`；
    2. `高级` 折叠区缺失 3 项官方跨平台设置：`半透明侧边栏`（Windows 无原生 Acrylic/Mica 透传时诚实置灰）、`使用指针光标`（`usePointerCursors`，可真实绑定 root CSS class 生效）、`差异标记样式`（`颜色` / `+/−`，可绑定 diff 视图配置或诚实置灰）；macOS 专属 `Dock 图标` 与 `字体平滑` 在 Windows 正确省略。

### `S07` `notifications`（通知）

- **官方锚点**：`async/484744.cbeecc3d07.js#ZjnI`；locale：`settings.overview.notifications`（`选择要接收的通知及接收方式`）。
- **本地文件**：`src/components/NotificationSettings.{tsx,css}`（166 行）、`src/components/AccountNotificationSettings.tsx`（200 行）。
- **评估与差距**：结构与中文文案（`桌面通知`：权限横幅、`轮次完成通知`、`启用权限通知`、`启用问题通知`、`启用 Dot 通知`、`通知提示音`；`ChatGPT 通知`：响应/任务/项目/推荐/使用情况/安全通知）**已高度贴近官方**。
  - `T3A-GAP-24`（样式收敛与未登录态门控）：
    1. `NotificationSettings.tsx:148` 开关与 `NotificationSettings.css` 的 `.notification-settings-card` / `.notification-settings-alert` 收敛至壳层统一的 1px 细线与 32×20 `.switch-control`；
    2. `AccountNotificationSettings.tsx:148-163` 在未登录/离线态渲染了一块刺眼的错误横幅（`无法加载你的账户信息。` + `重试`），而官方 `259101` 在未登录或 `access === "denied"` 时直接隐藏 `ChatGPT 通知` 分节（或降级为柔和置灰说明，不再在未登录常态下报错）。

### `S08` `voice`（语音）— 重点剥离自造轮子 + 诚实置灰

- **官方锚点**：`async/506449.f811b08263.js#TQRq#ez`；locale：`settings.overview.voice`（`设置语音聊天和听写`）。
- **本地文件**：`src/components/VoiceSettings.{tsx,css}`（519 行）；受影响测试：`scripts/verify-voice-settings.mjs:351-363`。
- **官方真实 3 分节结构**：
  1. **`常规`**：`麦克风`（`用于语音聊天和听写`，无刷新按钮）+ `语言`（`选择你说的语言，或自动检测`）。
  2. **`语音聊天`**：`语音`（`为新语音聊天选择声音` + `[● 声音名]` 按钮）+ `始终显示实时转写文本` 开关。
  3. **`听写`**：`听写提示音` 开关、`语音输入时降低其他应用的音量` 开关、`在其他应用中使用语音输入`（全局快捷键）、`听写词典`、`最近录音` 列表。
- **必须剥离的严重自造轮子（`T3A-GAP-25`）**：
  1. `VoiceSettings.tsx:252-260`：麦克风下拉旁的自造 **`刷新`** 按钮 → 移除（改为打开页自动枚举 + `devicechange` 监听）；
  2. `VoiceSettings.tsx:283-316`：自造 **`实时语音（OpenAI Realtime API）`** 环境变量说明（`OPENAI_API_KEY`）+ **`检测会话`** 按钮 → **彻底剥离**！替换为官方 `语音聊天` 分节：在缺乏 ChatGPT 实时语音宿主时，展示官方 `语音` 行并诚实 **`disabled`（置灰）** 按钮，附简短单行状态说明“语音聊天不可用（当前桌面宿主未接入实时语音服务）”；
  3. `VoiceSettings.tsx:322-455`：自造 **`听写引擎`**（`whisper.cpp` / `OpenAI API` / `Web Speech`）下拉、**`本地 Whisper CLI 与模型（离线）`**、`whisper-cli 可执行文件路径`、`Whisper .bin 模型路径`、`保存路径`、`校验本地模型` → **彻底剥离出设置界面**（后端已有的本地听写能力可作为默认内部降级管线静默工作，但绝不在设置 UI 里自造官方不存在的 Whisper 路径配置面板！），并移除 `最近录音` 条目上的自定义 `whisper.cpp` / `Web Speech` 引擎徽标；
  4. 对于 Windows 宿主尚未实现的 `语音输入时降低其他应用的音量`、`在其他应用中使用语音输入`、`听写词典` 三行，按官方槽位展示并诚实 **`disabled` 置灰**（带单行原因 tooltip），同时迁出副标题至共享页头（`T3A-GAP-02`）并同步更新 `scripts/verify-voice-settings.mjs`。

### `S10` `personalization`（个性化 + 记忆）

- **官方锚点**：`async/574313.6565c5c5ed.js#tO`；locale：`settings.overview.personalization`（`选择助手要记住的内容及其回复方式`）。
- **本地文件**：`src/components/PersonalizationSettings.{tsx,css}`（328 行）、`src/components/MemorySettings.{tsx,css}`（149 行）。
- **官方结构**：
  1. `Codex 记忆`（可选主机下拉 `本地主机` + `启用 Codex 记忆功能` + `允许从使用工具的聊天中生成记忆` + `删除 Codex 记忆` 危险按钮与确认弹窗）→ `MemorySettings.tsx` 已高度对齐；
  2. `自定义指令`（`Codex 指令` / `AGENTS.md` + `编辑` 进入子编辑器 + `AGENTS.override.md` 提醒）→ `PersonalizationSettings.tsx` 已高度对齐；
  3. ChatGPT 云端个性化分区（`基础风格和语气`、`特征`、`关于你`、`ChatGPT 记忆`、`高级`）：均属 ChatGPT 云端配置。
- **差距清单（`T3A-GAP-26`）**：
  - `T3A-GAP-02`：副标题下沉产生 33px 断层 → 迁入共享页头；
  - `PersonalizationSettings.tsx:278` `保存` 按钮为亮蓝 `.primary-btn` → 改为单色主按钮 token；
  - ChatGPT 云端个性化分区：未接入真实 ChatGPT 个性化写接口前**保持门控隐藏或诚实置灰**，严禁本地假持久化冒充云端同步。

### `S11` `pets`（迷你界面和智能伙伴）— CW-07 纠名 + 剥离自造控件

- **官方锚点**：`async/766401.aa81b3a07b.js`（`eP` 主页、`eU` 预览舞台、`eZ` 自定义弹窗）；locale：`settings.nav.miniAndPets`（`迷你界面和智能伙伴`）、`settings.overview.pets`（`选择一个智能伙伴，在应用中陪伴你`）、`settings.pets.preview.customize`（`自定义`）、`settings.mini.descriptionWithoutShortcut`（`智能伙伴可让你快速访问 ChatGPT`）、`settings.pets.visibility.description`（`选择让 Mini 常驻桌面还是按需显示`）。
- **本地文件**：`src/components/PetsSettings.{tsx,css}`（419 行）、`src/components/SettingsView.tsx:117`；受影响测试：`scripts/verify-settings-ui-correction.mjs`、`scripts/verify-pet-settings.mjs`。
- **差距与去轮子清单**：
  - `T3A-GAP-03`（CW-07 纠名）：`SettingsView.tsx:117` `"虚拟宠物"` → **`"迷你界面和智能伙伴"`**；副标题迁入共享页头（`T3A-GAP-02`）。
  - `T3A-GAP-28`（剥离 4 处自造 UI 轮子）：
    1. `PetsSettings.tsx:225-243`：预览舞台内自造了 4 个动画状态切换按钮（`待机`/`工作中`/`待审批`/`挥手`）与 `{selectedLabel} · {sizeDraft} px` 浮动状态栏 → **剥离**！官方 `766401#eU` 预览区右下角仅有一个简洁描边按钮 **`自定义`**，点击打开紧凑的 `自定义智能伙伴` 弹窗（内含大小滑块 `80..224px` + `重置`）；
    2. `PetsSettings.tsx:250`：删除开发者口吻长文案 `支持应用内浮层与可选独立透明桌面浮窗；官方云端宠物创建尚未接入。`，改为官方简洁文案 `智能伙伴可让你快速访问 ChatGPT` / `选择让 Mini 常驻桌面还是按需显示`；
    3. `PetsSettings.tsx:308-313`：移除自造 `内置矢量伙伴` 子标题与 `本地原创内置矢量精灵（本地自定义精灵图优先显示，非官方云端创建资源）。` 解释条；
    4. `PetsSettings.tsx:389-414`：移除官方不存在的 **`桌面置顶浮窗`** 开关行（官方 `766401` 仅保留 `可见性`：`始终可见` / `按需显示`、`智能伙伴大小`、`显示迷你界面` / `隐藏 Mini` 及快捷键提示）。

### `S12` `keyboard-shortcuts`（键盘快捷键）

- **官方锚点**：`async/928366.df3d16b6b2.js#Z`；locale：`settings.overview.keyboard-shortcuts`（`查看并更改键盘快捷键`）。
- **本地文件**：`src/components/KeyboardShortcutsSettings.{tsx,css}`（812 行 / 512 行）。
- **评估与差距（`T3A-GAP-27`）**：功能完成度已非常高（搜索 + `使用快捷键搜索`、`全部重置为默认值` 确认弹窗、`数字快捷键`、Shift 追加、冲突检测与 `重新分配` 弹窗）。
  1. 缺失 1 行官方设置：**`在默认浏览器中打开网页链接`**（`keyboard-shortcut-external-browser-link`：`Ctrl+单击` / `Alt+单击` / `Ctrl+Shift+点击` / `未分配`）→ 补齐该行并持久化或按链路接入；
  2. `KeyboardShortcutsSettings.css:127` 引用了未定义的 CSS 变量 `var(--bg-active)` → 修正为 `var(--settings-nav-active-bg)`；
  3. `KeyboardShortcutsSettings.tsx:803` 冲突 `重新分配` 弹窗按钮为亮蓝 `.primary-btn` → 改为单色主按钮 token；
  4. 核对自渲染 `.panel-page-header` 在 1280×860 下 `h1` 坐标（`x=441.5, y=74`）与其余页面误差 ≤1px。

### `S13` `import`（导入）

- **官方锚点**：`async/234284.8181e77932.js#KQ17`。
- **本地文件**：`src/components/ImportSettings.{tsx,css}`（`ImportSettings.css:88`）。
- **差距清单（`T3A-GAP-29`）**：
  1. `T3A-GAP-02`：副标题 `ImportSettings.tsx:179` 下沉产生 33px 断层 → 迁入共享页头；
  2. `ImportSettings.tsx:198` 自造了手动 `检测可导入内容` 顶部按钮与 `检测工作区` 行（官方打开页面即自动检测显示 spinner，无内容时才展示 `再次检查`）→ 收敛为自动检测 + 空态 `再次检查`；
  3. `ImportSettings.css:88,209` `.primary-btn` 使用亮蓝 `#0285ff` → 改为单色主按钮 token；
  4. 官方 `Claude Cowork` 来源与 `自动同步`（`settings.import.autosync.*`）若暂无后台同步守护，保持门控隐藏或诚实置灰，不伪造自动同步开关。

### `S15` `archived-chats`（已归档的聊天）

- **官方锚点**：`async/147079.e543389c2b.js#Kf1O` + `async/821345.f51b230a34.js`；locale：`settings.overview.archived-chats`（`查找已归档的聊天，并恢复你想继续使用的聊天`）。
- **本地文件**：`src/components/ArchiveView.{tsx,css}`（795 行）。
- **评估与差距（`T3A-GAP-30`）**：
  - 功能与设置态样式（`ArchiveView.css:515-562` 已对 `.archive-settings .archive-list` 做了去边框透明化）整体还原度很高！
  - 剩余 2 处精修：① `ArchiveView.tsx:844` 副标题位于 `.panel-page-header` 下方导致 33px 断层 → 迁入共享页头（`T3A-GAP-02`）；② `ArchiveView.css:336` 搜索框边框 fallback 写死浅色 `rgba(26, 28, 31, 0.118)`，确保随 `--settings-search-border` 在 Dark `#181818` 与 Light `#ffffff` 下精确对齐。

### `S17` `storage`（设备存储）— 架构对齐 `26.1120.6357.0` `DeviceStorageSettings`

- **官方锚点**：`async/468418.3491a7e111.js#Y6nA#g()`（强制返回 `settings.nav.deviceStorage => "设备存储"`）、`async/163341.a0e14d03d9.js @860668`（挂载 `463215#tysq#DeviceStorageSettings`）、`async/463215.8e90816987.js`（`@26226` 副标题 `settings.overview.device-storage => "查看此电脑的存储空间占用情况并管理本地文件"`；`@26767` 分节 `settings.storage.thisDevice => "此设备"`）。
- **本地文件**：`src/components/StorageSettings.{tsx,css}`（502 行）；受影响测试：`scripts/verify-storage-settings.mjs`。
- **官方 `463215#DeviceStorageSettings` 真实结构**：
  - 主分节 **`此设备`**（副标题 `管理存储在此电脑上的聊天和工作树`）：
    1. **`管理工作树`**：`查看工作副本，并选择要保留的旧工作树数量` + 右侧 `管理` 按钮（跳转 `/settings/worktrees`）；
    2. **`已归档的聊天`**：`恢复或删除单个已归档的聊天` + 右侧 `管理` 按钮（跳转 `/settings/archived-chats`）；
    3. **`清理旧聊天`**：`永久删除前，请先查看聊天及其子智能体` + 右侧 `查看` 按钮（打开“查看旧聊天”筛选删除弹窗）；
    4. **本机占用概览与明细**：总占用条 + 分项明细（`聊天`、`子智能体`、`已归档的聊天`、`工作树`、`共享历史记录数据库`、`可视化内容`、`未分类的聊天记录文件`、`其他`）+ `各文件夹的存储用量`（含 `浏览` 打开目录按钮）+ `刷新`。
- **差距与重构方案（`T3A-GAP-04` & `T3A-GAP-31`）**：
  1. `SettingsView.tsx:126,623` 侧栏与 H1 改为 **`设备存储`**，共享页头副标题改为 **`查看此电脑的存储空间占用情况并管理本地文件`**；
  2. `StorageSettings.tsx:213-369` 当前将过时的“云端配额”放在主位，导致未登录时整页顶部挂红条错误，且自造了 `重新读取` 按钮 → **以 `此设备`（`storage_stats_get`）为主体**，重构为官方 3 行操作（`管理工作树 → 管理`、`已归档的聊天 → 管理`、`清理旧聊天 → 查看`）+ 本地存储明细 + `浏览` 文件夹按钮；
  3. 其中 `清理旧聊天` 若当前后端暂无按天批量安全删旧聊天命令，保留官方行并将 `查看` 按钮诚实 **`disabled`（置灰）** + tooltip 说明，绝不写危险的直接删 rollout 逻辑（同时遵守 `verify-storage-settings.mjs:11` `STG02` 安全红线！）；
  4. 同步更新 `scripts/verify-storage-settings.mjs` 的 UI 断言（保留 `src/storageUsage.ts` 解析单测不受破坏）。

---

## 4. 零文件冲突双轨并行实施计划（Disjoint 2-Track Plan）

为使后续实施阶段可以 **2 个 worker 完全并行、0 合并冲突**，严格按文件所有权切分如下：

### 4.1 跨轨接口契约（实施前锁定，双轨严格遵守）

1. **共享 CSS Token（Track A 定义并维护于 `SettingsView.css`，Track B 只消费）**：
   - `--settings-canvas-bg`：Dark `#181818` / Light `#ffffff`
   - `--settings-sidebar-bg`：Dark `#151515` / Light `#ffffff`
   - `--settings-sidebar-border`：Dark `#212121` / Light `#f6f6f6`
   - `--settings-divider`：Dark `#2b2b2b` / Light `#ededed`
   - `--settings-nav-active-bg`：Dark `#272727` / Light `#f2f3f3`
   - `--settings-control-bg`：Dark `rgba(255, 255, 255, 0.031)` / Light `#ffffff`
   - `--settings-control-border`：Dark `rgba(255, 255, 255, 0.082)` / Light `rgba(26, 28, 31, 0.08)`
   - `--settings-primary-btn-bg` / `--settings-primary-btn-fg`：Dark `#ffffff` / `#0d0d0d`；Light `#0d0d0d` / `#ffffff`（彻底取代亮蓝 `#0285ff`/`#3a83f7`！）
   - `--settings-primary-btn-hover-bg`：Dark `rgba(255, 255, 255, 0.88)` / Light `rgba(13, 13, 13, 0.86)`
2. **共享页头副标题契约（解决 `T3A-GAP-02` 33px 断层）**：
   - **Track A** 在 `SettingsView.tsx` 的 `.panel-page-header` 中统一渲染以下全部核心分区的官方副标题：`account`、`usage`、`general-settings`、`appearance`、`notifications`、`voice`、`agent`、`personalization`、`pets`、`import`、`archived-chats`、`storage`、`worktrees`（保留 `keyboard-shortcuts`、`profile`、`plugins-settings`、`appshots`、`connections`、`codex-cloud` 自渲染页头）。
   - **Track A**（针对 `S01`–`S08`）与 **Track B**（针对 `S09`–`S17`）各自删除子组件内部重复的 `<p className="*-overview">` 节点。
3. **CW-06 & S17 组件 Props 契约（Track A 负责 `SettingsView.tsx` 调用点，Track B 负责目标组件定义）**：
   - `AgentSettingsProps` 新增可选属性 `connected?: boolean`（Track A 在 `SettingsView.tsx` 传入 `connected={appServerStatus.connected}` 并删去 `general-settings` 中的 `<ExperimentalFeatures />` 与改写 `experimental → agent` 重定向；Track B 在 `AgentSettings.tsx` 内部接收 `connected` 并渲染 `<ExperimentalFeatures connected={connected ?? false} />`）。
   - `StorageSettingsProps` 新增可选属性 `onOpenArchivedChats?: () => void`（Track A 在 `SettingsView.tsx` 传入 `() => selectSection("archived-chats")`；Track B 在 `StorageSettings.tsx` 中绑定 `已归档的聊天 → 管理` 按钮）。

### 4.2 双轨文件归属与任务边界（零交集）

| 轨道 | 独占修改文件清单 | 覆盖差距 ID 与核心交付 | 配套更新的验证脚本（独占） |
|---|---|---|---|
| **Track A**<br>`t3a-shell-s01-s08`<br>（设置壳层 + `S01`–`S08`） | `src/components/SettingsView.{tsx,css}`<br>`src/components/SettingsGeneralRows.css`<br>`src/components/GeneralOpenPreferences.tsx`<br>`src/components/GeneralPreferenceSelect.{tsx,css}`<br>`src/components/SettingsNavIcon.tsx`<br>`src/components/ProfileSettings.{tsx,css}`<br>`src/components/AccountSettings.{tsx,css}`<br>`src/components/AccountDetails.tsx`<br>`src/components/UsageSettings.{tsx,css}`<br>`src/components/AppearanceSettings.{tsx,css}`<br>`src/components/NotificationSettings.{tsx,css}`<br>`src/components/AccountNotificationSettings.tsx`<br>`src/components/VoiceSettings.{tsx,css}` | • **CW-07 壳层**：Dark `#151515`/`#181818`/`#2b2b2b` & Light `#ffffff`/`#ededed`、`12px 0 0 0` 圆角、单色主按钮 token、侧栏 `<h1>设置</h1>`、`pets` → `迷你界面和智能伙伴`、`storage` → `设备存储`、13 分区副标题统一迁入 `.panel-page-header`<br>• **CW-06 迁出**：移除 `SettingsView.tsx:778` `<ExperimentalFeatures />`、`experimental → agent`、向 `AgentSettings` 透传 `connected`、向 `StorageSettings` 透传 `onOpenArchivedChats`<br>• **S01–S08**：修复 `S01` 未登录置灰与亮蓝按钮；清理 `S02` 自造 `账户状态`/`重新读取` + 补 `删除账户` 置灰槽位 + `免费版`/`Business`；清理 `S04` 自造刷新按钮/当前套餐卡 + 计费 CTA 置灰；修复 `S05` 语言文案、剥离旧版底部面板/终端位置行、校正 `显示上下文使用情况`、补登录时启动等；修复 `S06` 卡片/开关与指针光标/差异样式；收敛 `S07` 样式与未登录静默；**彻底剥离 `S08` Whisper/Realtime 自造轮子并诚实置灰** | `scripts/verify-settings-ui-correction.mjs`<br>`scripts/verify-settings-partitions.mjs`<br>`scripts/verify-voice-settings.mjs` |
| **Track B**<br>`t3a-s09-s17`<br>（`S09`–`S17` 核心分区） | `src/components/AgentSettings.{tsx,css}`<br>`src/components/ExperimentalFeatures.tsx`<br>`src/components/PersonalizationSettings.{tsx,css}`<br>`src/components/MemorySettings.{tsx,css}`<br>`src/components/PetsSettings.{tsx,css}`<br>`src/components/KeyboardShortcutsSettings.{tsx,css}`<br>`src/components/ImportSettings.{tsx,css}`<br>`src/components/ArchiveView.{tsx,css}`<br>`src/components/StorageSettings.{tsx,css}` | • **CW-06 归位（S09）**：在 `AgentSettings` 内渲染平铺 `<ExperimentalFeatures />`；剥离 `.card-section` 与 `重新读取` 按钮；修正 `Codex Light` → `Codex` 红色节头重启提示；按需补 `显示自定义权限选项`<br>• **S10**：去重复副标题；单色保存按钮<br>• **S11**：去重复副标题；**剥离 4 按钮动画槽、开发说明长文案、`内置矢量伙伴` 说明与自造 `桌面置顶浮窗` 行**，对齐官方单 `自定义` 按钮 + 弹窗<br>• **S12**：补 `在默认浏览器中打开网页链接` 行；修 `--bg-active` 未定义变量；单色冲突弹窗主按钮<br>• **S13**：去重复副标题；收敛自动检测 + 空态 `再次检查`；单色主按钮<br>• **S15**：去重复副标题；修正搜索框 Dark 边框 fallback<br>• **S17**：按 `463215#DeviceStorageSettings` 重构为 `此设备` 主视图（`管理工作树 → 管理`、`已归档的聊天 → 管理`、`清理旧聊天 → 查看` 诚实置灰、本地明细 + `浏览` 文件夹），移除顶置云端报错与自造 `重新读取` | `scripts/verify-experimental-features.mjs`<br>`scripts/verify-pet-settings.mjs`<br>`scripts/verify-storage-settings.mjs` |

> **零冲突确认**：Track A 仅动设置壳层与 `S01`–`S08`（19 个前端文件 + 3 个脚本），Track B 仅动 `S09`–`S17`（17 个前端文件 + 3 个脚本）；两轨交集为空（`A ∩ B = ∅`）。`src/styles.css` 不需要修改（所有设置主按钮单色样式限定在 `.settings-center-shell` 作用域内，避免误伤主工作台其他按钮）。

---

## 5. 验收检查清单（Verification Checklist）

### 5.1 静态、类型与单元回归检查

- [ ] `npx tsc --noEmit` 退出码 `0`
- [ ] `npm run build` 退出码 `0`
- [ ] `node scripts/verify-shortcuts.mjs` 退出码 `0`
- [ ] 更新后的全部设置专项脚本通过：`verify-settings-ui-correction.mjs`、`verify-settings-partitions.mjs`、`verify-experimental-features.mjs`、`verify-voice-settings.mjs`、`verify-pet-settings.mjs`、`verify-storage-settings.mjs`、`verify-archived-settings.mjs`、`verify-settings-nav-icons.mjs`
- [ ] `git diff --check` 退出码 `0`；且 `git -C D:\Repos\codex-app-offline status --short` 保持完全干净

### 5.2 双主题 × 双视口像素与 DOM 几何门槛

在真实 Tauri 原生窗口（非仅浏览器预览）下覆盖 **Dark（`#181818`/`#151515`）+ Light（`#ffffff`）× `1280×860 @1x` + `960×700 @1x`**，逐项核验：

- [ ] `asideWidth === 288`（`asideRight === 340`），主画布左上角 `border-radius === 12px 0 0 0`
- [ ] Dark 像素取样：Rail/Sidebar `#151515`、侧栏分隔线 `#212121`、主画布 `#181818`、侧栏激活项 `#272727`、水平分隔线 `#2b2b2b`
- [ ] Light 像素取样：Rail/Sidebar/主画布 `#ffffff`、侧栏分隔线 `#f6f6f6`、侧栏激活项 `#f2f3f3`、水平分隔线 `#ededed`
- [ ] `h1` 为 `28px / 500 / 33.6px`，`1280×860` 下 `h1.x ≈ 441.5`、`h1.y ≈ 74`（`|Δ| ≤ 1px`）；H1 到副标题间距 `4px`（消除原 33px 断层）
- [ ] 所有核心分区 `S01`–`S17` 均 `docOverflowX === false`（零水平溢出）、零陈旧灰底外框卡片（`.card-section`）、零刺眼亮蓝主按钮（`#0285ff`/`#3a83f7`）

### 5.3 交互、去轮子、诚实置灰与原生行为闭环

- [ ] **CW-07 侧栏核验**：`迷你界面和智能伙伴`（不再出现 `虚拟宠物`）、`设备存储`（不再出现 `存储空间`）；`Ctrl+K` / 搜索框过滤与中文输入法组合键（`isComposing`）无冲突
- [ ] **CW-06 归位核验**：`常规` 页底部彻底无 `实验功能`；`配置`（`agent`）页展示平铺 `实验功能 (Beta)` 且无 `重新读取`、重启提示不含 `Codex Light`；遗留跳转 `initialSection="experimental"` 正确落到 `agent`
- [ ] **去轮子与诚实置灰核验**：
  - `S02` 无 `账户状态` 行与 `重新读取`，`删除账户` 置灰且有说明；
  - `S08` 彻底无 Whisper CLI/模型路径、听写引擎选择器、Realtime `OPENAI_API_KEY` 检测行与麦克风 `刷新` 按钮；不可用语音能力均诚实 `disabled`；
  - `S11` 预览区仅右下 `自定义` 按钮，无 4 状态动画栏、无开发说明文案、无 `桌面置顶浮窗` 行；
  - `S17` 以 `此设备` 为主视图，跳转 `管理工作树` / `已归档的聊天` 真实生效，`清理旧聊天` 在无安全后端前诚实置灰，未登录时不再挂云端红条错误；
  - 云端专属分区（`S03`/`S14`/`S16`/`passwords`/`cloud-computer`）未伪造任何假功能
- [ ] **原生交互与重启往返**：Tab 焦点序、`Escape` 关闭弹窗焦点回返、偏好修改后冷重启持久化读取一致；控制台 `0` 未捕获报错，无残留子进程
