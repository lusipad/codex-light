# P03 个人资料 (`Profile` / `/profile` & `/settings/profile`) — 官方 `26.1120.6357.0` 完整取证、差距审计与并行实施规格

> **基准版本（只读，零修改）**：Windows Store Official Codex App **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` `26.1120.50957`，`codexBuildNumber` `30866`，`app.asar` SHA-256 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`）
> **离线解包校验目录**：`D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\assets\`
> **zh-CN 语言包**：`locales/zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`（配对 `locales/keys.4f006d52a0676d42.json.codex-gzip`，共 42,876 词条，命中 303 条个人资料及关联词条）
> **审计日期**：2026-11-30
> **单元状态**：**调研完成（可并行拆分实施）**

---

## 1. 用户反馈与截图根因诊断

用户反馈「**个人资料功能不全**」并附实机截图（`media_1796054809687_41ee84c8.png`）：
- 左侧设置导航栏：`个人资料` 分组下仅显示硬编码绿圆图标 + 静态文案 `个人资料 ↗`（而非官方的**用户真实头像 + 真实显示名称 `ipad lus` + `↗`**）。
- 右侧内容区：仅有 `个人资料` 标题、1px 分割线、`重新读取` 与 `编辑` 两个按钮、蓝色 `IL` 头像圆、`ipad lus`、`@ipa763`，**其下方全部空白**，甚至连原本写的「查看个人资料」链接也没出现。

经逐行对照官方 `26.1120.6357.0` 源码与本项目当前代码，定位出 **3 个直接根因**：

1. **后端其实已经拿回完整数据，前端解码器把绝大部分字段直接丢弃了**：
   - 本项目 Rust 宿主 [chatgpt_service.rs](file:///d:/Repos/codex-desktop-native/src-tauri/src/chatgpt_service.rs#L2829-L2831) 已经调用 `GET /backend-api/profiles/me/page` 并将完整 JSON 响应透传给前端（[validate_profile_read](file:///d:/Repos/codex-desktop-native/src-tauri/src/chatgpt_service.rs#L3785-L3811) 未裁剪 `page` 字段）。
   - 然而前端 [accountProfile.ts](file:///d:/Repos/codex-desktop-native/src/accountProfile.ts#L38-L48) 的 `decodePublicProfile()` **只提取了 `display_name / description / username / profile_url / profile_picture_url / can_edit / can_edit_username / is_self`**，直接丢弃了响应中已经返回的：
     - `profile_details.photo_frame_style`（5 种头像形状）
     - `page.visibility`（公开/私密/工作空间可见性及可选列表）
     - `page.display_settings` 与 `page.workspace_display_settings`（对他人可见的内容开关）
     - `page.stats`（累计 Token 数、Token 使用峰值、最长任务用时、最长连续天数、当前连续天数）
     - `page.activity_graph`（`daily_usage_buckets` / `weekly_usage_buckets` / `cumulative_daily_usage_buckets` Token 活动热力图）
     - `page.insights`（快速模式、最常用的推理强度、已探索技能数、使用的技能总数、聊天总数）
     - `page.top_plugins` / `page.top_plugins_by_remote_id`（热门插件）
     - `page.pins`（精选作品 Showcase：网站与技能）
2. **相对路径 `profile_url` 被错误过滤为 `null`**：
   - 官方 `/backend-api/profiles/me/page` 返回的 `profile_details.profile_url` 是**站内相对路径**（如 `"/u/ipa763"` 或 `"/w/<slug>/ipa763"`；见官方 `127766#YCQ6` 拼接 `` `https://chatgpt.com${v}` `` 与 `49792#vNsB` 正则解析）。
   - 本项目 [accountProfile.ts](file:///d:/Repos/codex-desktop-native/src/accountProfile.ts#L23-L27) 的 `httpsUrl()` 强求绝对 `https://` URL，导致 `"/u/ipa763"` 被静默判为 `null`，连外链入口都消失了。
3. **仅实现了最小 2 字段弹窗，缺失官方 26.1120 绝大多数交互与写接口**：
   - Rust 与 TS 客户端其实已经实现了 `UsernameCheck`（`POST /backend-api/wham/profiles/username/check`）和 `Username`（`PATCH /backend-api/wham/profiles/me`），但只在 `AccountDetails.tsx` 中挂载，**个人资料页中完全未暴露编辑用户名入口**。
   - Rust [profile_mutation_params](file:///d:/Repos/codex-desktop-native/src-tauri/src/chatgpt_service.rs#L3730-L3766) 仅允许 `display_name` 和 `description`，拒绝了 `photo_frame_style`、`profile_asset_pointer`、`profile_visibility`，且尚未接入头像 multipart 上传（`POST /backend-api/wham/profiles/me/photo`）、展示项显隐保存（`PATCH /backend-api/profiles/me/page`）、精选作品管理（`GET/PUT /backend-api/profiles/v2/me/page/pins`、`GET /backend-api/profiles/v2/me/page/pin_options`）等真实接口。

---

## 2. 官方 `26.1120.6357.0` 完整源码锚点与架构真相

### 2.1 关键 Chunk 与模块映射

| Chunk 文件（`webview/assets/async/`） | 模块 ID / 导出符号 | 职责 |
|---|---|---|
| `366996.9782070574.js` | `P5dP#HX`、`kK7d#CodexRequest`、`GDNt`、`oOly` | 设置分区注册表（`{ slug: "profile", appRoute: "/profile" }`）；底层 `Request`/`CodexRequest` HTTP 封装与 `FormData` multipart 序列化 |
| `468418.3491a7e111.js` | `SettingsLayout` (`th`/`ty`)、`ts`（Profile nav item） | 设置左侧栏渲染：当 `slug === "profile"` 时展示用户真实头像 + 显示名称 + `V4iM` (`arrow-up-right-lg-light-16`) 箭头；点击执行 `appRoute` 跳转到 `/profile` |
| `238473.7adc8c1ddd.js` | `V4iM` | `arrow-up-right-lg-light-16`（16×16 `↗` 图标，表示离开设置壳进入主应用路由 `/profile`） |
| `886197.c743fd93b0.js` | 路由表（`a1`、`nQ`）与 Tab 注册（`ProfileTabContent`） | 注册主路由 `/profile`、`/u/:username`、`/w/:slug/:username` -> `ProfilePage`；注册独立回退路由 `/settings/profile` -> `ProfileSettings`（排在 `/settings/*` 两栏外壳之外）；注册 durable tab `kind: "profile"` |
| `8431.f43b86b8af.js` | `WD8r#ProfilePage`、`WD8r#n`、`V`/`$`（People Search） | **全页个人资料壳**：顶部透明/毛玻璃 sticky toolbar、头栏「搜索用户」下拉、滚动容器 `data-profile-scroll`、路由参数 `/u/:username` 与 `/w/:slug/:username`、`?preview=true` 状态同步 |
| `46798.1e9a3da8fd.js` | `qM6J#ProfileSettings`、`f` | `/settings/profile` 嵌入式壳（传 `redirectToUsername: false`，宽窗 `max-w-[732px]`，窄/slate 布局 `max-w-3xl`） |
| `453582.68ef041026.js` | `lhHX#ProfileTabContent` | 标签页内打开他人或自己的个人资料（`presentation: "tab"`） |
| `403035.53018dcbe6.js` | `bijH#lo`、`lc`、`iI`、`ic`、`ir`、`it`、`i9`、`iA`、`eY`、`eV`、`Q`/`J`/`Z`、`iB`/`lE`、`t2`/`t5`/`tV`/`tO`、`la`、`YNa3`、`nVN1`、`wxtw` | **个人资料核心业务视图**：数据编排（`iI`）、主页面（`lc`）、右侧滑出编辑面板（`ic`）、头像裁剪弹窗（`YNa3`）、用户名编辑弹窗（`nVN1`）、禁用后缀恢复页（`la`）、精选作品（`eY`/`eV`）、你创建的站点（`Q`/`J`/`Z`）、热门插件与洞察（`iB`/`lE`）、贴纸系统（`t2`/`t5`/`tV`/`tO`）、个人/工作空间切换器（`iA`） |
| `584510.c1d851429e.js` | `Ab4H`（`qw`、`M`、`w`、`p`/`m`、`L`、`$`、`U`、`v`、`CH`/`d2`/`$T`/`F3`、`e2`/`ts`、`eV`/`eG`、`eX`/`eJ`/`eQ`/`e1`、`e7`） | **共享展示原语与算法组件**：居中 Hero、5 指标统计栏、Token 活动 52 周热力图（每天/每周/累计总量）、精选作品网格/空态插画/卡片、热门插件与洞察、右侧编辑面板表单/形状选择器/开关组、Inline 编辑框、Canvas 220px 裁剪器、分享弹窗基础布局 |
| `49792.d8d33ace73.js` | `nBky`、`KoM4`、`IPsH`、`EdPG`、`LhhH`、`vNsB`、`gqQv`、`Kwur` | **核心 API 与算法模块**：`/profiles/me/page` & `/profiles/{username}/page` 查询与映射（`nBky`）、头像上传 + 资料 PATCH + 用户名 PATCH（`KoM4`）、`/profiles/me` 身份读取（`IPsH`）、95 分位热力图分档/52 周日期网格/用户名校验/首字母提取（`EdPG`）、5 种 SVG `clipPath` 头像形状与默认 5 色首字母头像（`LhhH`） |
| `127766.d0e46f6813.js` | `YCQ6#ProfileShareDialogContent` | **分享你的个人资料弹窗**：公开/私密切换、工作空间可见性说明、企业成员限制提示、复制 `https://chatgpt.com/u/...` 链接、分享到 X / LinkedIn / Reddit |
| `614355.9cbc28d0b1.js` | `MsNP#ProfileShowcaseEditor` | **编辑展示内容弹窗**：搜索、全部/网站/技能筛选、最多 6 项勾选、拖拽及键盘（`↑`/`↓`/`Home`/`End`）排序、分页、发布共享二次确认步骤 |
| `686890.ad142c41cc.js` | `KW5b#ShowcaseSiteDetails` | 网站卡片点击后的大预览弹窗（标题、URL · 创建者、大图预览、复制链接、新标签打开/查看网站） |
| `79096.efe99ad729.js` | `I6zk#PluginShowcaseSkillDetails` | 技能卡片点击后的详情弹窗（读取 `SKILL.md` Markdown + 安装技能 / 已安装） |
| `990763.b9a509abc1.js` | `Or3K#ProfilePluginDetails` | 热门插件图标点击后的插件详情弹窗（复用 `PluginDetailPage` dialog 模式） |
| `419939.ac842e84b0.js` | `OY5W`、`Fk6e`、`gLoR`、`IrSO` | 个人公开用户搜索（`/profiles/`）、工作空间成员搜索（`/spaces/people`）、最近访问记录 |
| `400895.10fb965912.js` | `W`、site share pin toggle | 站点分享弹窗中直接置顶/取消置顶到个人资料（`POST/DELETE /profiles/me/page/pins`） |
| `975700.6f48a29b29.js` | `a7yb#UsernameDialog`、`nVN1` | 账户设置页复用的用户名编辑弹窗 |
| `01ce3847797b.css` | `.page-G4NZp3`、`.content-YkOWpf`、`.identityHeading-Qvr47s`、`.bio-i8TTOX`、`.card-npNRH5`、`.cell-C3RWL2`、`.photoShapes-mUuFRd`、`.crop-RlRVlG` 等 | 个人资料页完整样式令牌与布局规则 |

### 2.2 为什么设置左侧栏「个人资料」带有 `↗` 图标？

- 在官方 `26.1120` 中，`P5dP#HX` 将 `profile` 声明为 `{ slug: "profile", appRoute: "/profile" }`（它是设置侧栏中具备 `appRoute` 的特殊项）。
- 渲染逻辑（`468418.3491a7e111.js#ts`）：
  1. 左侧图标不是普通设置图标，而是用户的真实 `20px` 头像（优先 `profile_details.profile_picture_url` → `me.picture` → `account.profile_picture_url` → `profilePictureUrlAtLogin` → 首字母彩圆 / 人物图标）。
  2. 文字不是固定 `"个人资料"`，而是优先显示用户的 `display_name || me.name || nameAtLogin`，仅在无名称时回退 `"个人资料"`；`aria-label` 为 `"{name}的个人资料"`（`settings.nav.profile.forUser`）。
  3. 右侧固定渲染 `V4iM`（`arrow-up-right-lg-light-16` `↗`，`text-secondary opacity-50`），提示用户**点击将跳出两栏设置壳，进入主应用的独立全页 `/profile` 视图**（带顶部操作栏与返回）。
- 同时官方在 `886197` 仍保留了 `/settings/profile`（`ProfileSettings`）作为无侧栏搜索的嵌入式回退路由，而 `/profile`、`/u/:username`、`/w/:slug/:username` 均渲染同一个核心组件 `403035#bijH(lo)`（仅外层 `Layout`、是否展示头栏用户搜索、是否自动重定向到 `/u/:username` 不同）。

### 2.3 官方 `26.1120` 个人资料页的真实信息架构（彻底证伪猜测）

经全量扫描 `403035` / `584510` / `8431` / `127766` 与 `zh-CN` 42,876 词条，确认官方 `26.1120` 个人资料页是**单列垂直滚动页（非多 Tab 页）**，内容区最大宽度 `calc(48rem - 2rem) = 736px`（`/settings/profile` 为 `732px`），**从上到下**包含以下完整结构：

1. **顶部工具栏 (`HeaderToolbar`)**：
   - 左侧（非预览态）：
     - 工作空间账户且具备个人资料时：**资料范围切换器**（`查看资料`：`个人` / `<工作空间名> [Plan]`）。
     - 全页模式 `/profile`（门控开启时）：**搜索用户**输入框（`搜索用户`）。
   - 右侧（本人、非预览态）：
     - **`预览`**（眼睛图标 `iaIP`；仅非私密且用户名合法时显示）→ 切换访客视角，顶栏变为「`正在以普通访客身份预览` / `正在从工作空间成员的视角查看`」+ **`关闭预览`**。
     - **`私有`** 徽标（锁图标 `JpYk`，仅 `visibility === "private"` 显示，悬浮提示 `仅对你可见`）。
     - **`分享`** 按钮 → 打开 **`分享你的个人资料`** 弹窗（公开/私密切换、可见说明、复制 `chatgpt.com/u/<username>` 链接、分享到 X / LinkedIn / Reddit）。
     - **`编辑`** 按钮（铅笔图标 `uteA`）→ 从右侧滑出 **`320px` 编辑个人资料面板**（`<672px` 窄窗变为全屏编辑抽屉）。
2. **Hero 身份区（居中对齐）**：
   - **`112×112` 头像**：支持 **5 种官方 SVG `clipPath` 形状**（`圆形` / `花朵` / `圆角方形` / `椭圆形` / `扇贝边`）；无头像图时使用官方 **5 色确定性首字母彩圆**（`EdPG.IM` + `LhhH`）；本人可编辑态悬浮出现右上角 `32px` 铅笔圆钮，**直接点击选图 → 打开 220px 圆形裁剪缩放弹窗 → 上传保存**。
   - **贴纸叠加层**（门控 `4236798565`，官方明确标为「仅限内部」）与 **Dot 宠物角标**（门控 `3190243836`）。
   - **显示名称**（`24px` / `500` / `line-height: 1.2`）：**支持页面内直接点击内联编辑**（失焦/Enter 保存，Escape 放弃，实时显示「`正在保存…`」与审核报错）；打开右侧编辑面板（宽窗）时由 Portal 接管为受控输入框。
   - **用户名 `@username`**：可点击触发按钮（`can_edit_username` 为真时），打开 **`编辑用户名`** 弹窗（带旧链接不跳转警示、3–20 字符正则与首尾符号校验、400ms 防抖在线查重、更改提交）。若用户名以禁用后缀（`.data`/`.rsc`/`.manifest`）结尾则先呈现 **`更新用户名`** 恢复页。
   - **简介 Bio**（`14px` / `max-w-[420px]` / `line-height: 20px`）：**支持页面内直接点击内联编辑**（`maxLength=140`，换行自动转空格，达到 `80%` 即 112 字符显示 `{count}/140 个字符`）。
3. **使用情况统计栏 (`Usage Statistics` 条形卡片)**：
   - 圆角 `16px` 边框卡片，宽屏单行（`@2xl:flex-row`）、窄屏自动拆两行，竖线分隔最多 **5 项真实指标**：
     1. **`累计 Token 数`**（`stats.agentic.lifetime_tokens`，紧凑数如 `12.3M`，缺省 `—`）
     2. **`Token 使用峰值`**（`stats.agentic.peak_daily_tokens`，缺省 `—`）
     3. **`最长任务用时`**（`stats.agentic.longest_running_turn_sec`，为 `null` 时省略；自动格式化为 `X 天 Y 小时` / `X 小时 Y 分` / `X 分钟` / `X秒`）
     4. **`最长连续天数`**（`stats.longest_streak_days`，`X 天`）
     5. **`当前连续天数`**（`stats.current_streak_days`，`X 天`）
4. **精选作品 (`Showcase`)**：
   - 标题 **`精选作品`**；右侧悬浮显示 **`编辑`**（打开 `编辑展示内容` 弹窗）+ 筛选胶囊 **`全部` / `网站` / `技能`**。
   - 响应式 1/2/3 列网格（`aspect-ratio: 230/150`，`rounded-3xl`）：网站卡片（缩略图 + 毛玻璃渐变标题，点击打开 `ShowcaseSiteDetails` 预览/复制链接/查看网站）与技能卡片（图标 + 名称 + 2 行描述，点击打开 `PluginShowcaseSkillDetails` 预览 `SKILL.md` / 安装）。超过 6 项提供 **`显示更多` / `收起`**。
   - 空态卡片：带双卡插画 + 「`在个人资料中展示你的网站和技能`」+ 根据实际情况显示 **`编辑展示内容`** / **`添加到个人资料`**（有推荐项时）/ **`创建站点`**（0 网站且 0 技能时）/ **`升级订阅，即可编辑你的展示区`**（Free/Go 且 0 项时）。
5. **Token 活动图表 (`Token 活动`)**：
   - 标题 **`Token 活动`**；右侧周期切换 **`每天` / `每周` / `累计总量`**。
   - 7 行 × 最多 52 周列（起算基准 UTC `2025-07-13` 至今天）网格 + 底部最多 12 个月份短标签：
     - `每天`：基于非零天数的 **95 分位数**划分 0–4 五档色阶；悬浮每格显示 `{date}\n{tokens} 个 Token`。
     - `每周` / `累计总量`：按周最大值归一化为 7 格高柱状叠格；悬浮整列高亮并显示 `{date} 起的一周` / `累计至 {date} 起的一周` + `{tokens} 个 Token`。
6. **你创建的站点 (`Created Sites`)**：仅工作空间个人资料且开启门控 `4159989364` 时展示，按页加载并支持上一页/第 N 页/下一页。
7. **热门插件 (`Top Plugins`) + 洞察 (`Insights`)**：
   - 垂直堆叠布局（`热门插件` 在上，`洞察` 在下）：
     - **`热门插件`**：展示最多 10 个 `56×56` 圆角 `16px` 插件图标磁贴（悬浮上浮 `6px` + 显示名称 Tooltip，点击弹出插件详情弹窗）；无数据时显示「`尚未使用任何插件 · 浏览`」。
     - **`洞察`**：键值对列表，展示 **`快速模式`**（`占运行次数的 X%` / `未使用`）、**`最常用的推理强度`**（`轻度/中/高/极高/Max/Ultra · X%` / `未使用`）、**`已探索技能数`**（数字 / `无`）、**`使用的技能总数`**（数字 / `无`），每行值附带说明 Tooltip。
8. **右侧滑出编辑面板 (`Edit Profile Pane`, `w-80`)**：
   - 顶栏：`编辑个人资料` + `取消` + `保存`；
   - 窄窗 `<672px` 内嵌头像 + `显示名称` / `用户名` / `简介`；宽窗则由 Hero 处 Portal 实时所见即所得编辑；
   - **`照片`** 区：`上传照片` 按钮（触发 `调整您的图片` 裁剪弹窗）+ 5 种头像形状选择器（实时预览动画）；
   - **`贴纸`** 区（门控 `4236798565`，仅限内部）；
   - **`对他人可见的内容`** 区（`显示选项`）：4–5 个即时预览开关（`显示使用情况统计信息`、`显示活动图表`、`显示最常用的插件`、`显示使用情况分析`、`显示你创建的站点`）。

> **明确不存在于官方 `26.1120` 个人资料页的项（勿凭空臆造）**：
> - **无**顶部封面图（Cover banner）上传；
> - **无**「移除/删除头像」按钮（仅支持上传替换与改形状；尽管 `KoM4` 底层支持 `profile_asset_pointer: ""`，UI 未暴露移除钮）；
> - **无**自定义外部链接/社交主页编辑字段、无 GPT Builder 域名验证（`social_links` 与 `builder` 仅属于 `ads_manager` / `businessProfiles` 商业档案）；
> - **无** GPTs / 公开聊天 / 动态 Posts / 项目 Projects 等多 Tab 切换。

---

## 3. 官方 `26.1120.6357.0` 后端 HTTP API 完整契约表

所有官方 `Request.*` 与 `CodexRequest.*` 均通过 `https://chatgpt.com/backend-api` 发起，统一携带 `Authorization: Bearer <token>`、`ChatGPT-Account-ID: <account_id>`（以及浏览器指纹/完整性头）。

| # | 用途 | 方法与路径（基于 `https://chatgpt.com/backend-api`） | Query / Path / Request Body | 响应核心字段与错误码 | 当前 Rust 状态 |
|---|---|---|---|---|---|
| 1 | 读取个人资料身份 | `GET /profiles/me` | 无（Header: `ChatGPT-Account-ID`） | `{ profile_details: { display_name, username, description, profile_picture_url, profile_url, photo_frame_style }, viewer_access: { is_self, can_edit, can_edit_username } }` | **已实现** (`ProfileIdentity`) |
| 2 | 读取个人资料整页 | `GET /profiles/me/page` | Query（可选）: `include_search_visibility=true`, `metadata_only=true` | `{ is_self, can_edit, can_edit_username, has_public_personal_profile, profile_details, page: { page_version, workspace_id, workspace_name, visibility: { value, can_edit, selectable_options, restriction_reason }, display_settings: { show_usage_stats_section, show_activity_graph_section, show_insights_section, show_top_plugins_section, show_site_artifacts_section }, workspace_display_settings: { activity_enabled }, stats, activity_graph, insights, top_plugins, top_plugins_by_remote_id, pins } }` | **部分实现**（`ProfilePage` 未开放 query 参数 `include_search_visibility`） |
| 3 | 读取指定用户资料页 | `GET /profiles/{username}/page` | Query: `personal=<bool>`, `workspace_slug=<slug>`, `metadata_only=<bool>`, `include_search_visibility=<bool>` | 同上；`403`/`404` 展示 `个人资料不存在或已设为私密` | **未实现** |
| 4 | 读取用户活动与统计（分拆接口） | `GET /profiles/{username}/activity` | Query: `personal=<bool>`, `workspace_slug=<slug>` | `{ stats, activity_graph, insights, top_plugins, top_plugins_by_remote_id }`；`403`/`404`/`503` | **未实现**（不传 `metadata_only` 时接口 #2 已一并返回） |
| 5 | 读取用户精选作品（分拆接口） | `GET /profiles/{username}/pins` | Query: `personal=<bool>`, `workspace_slug=<slug>`, `pin_kinds=site&pin_kinds=skill` | `{ items: [{ id, artifact_id, kind, title, description, open_url, thumbnail_url, icon }], max_pins, page_version }` | **未实现**（不传 `metadata_only` 时接口 #2 已一并返回） |
| 6 | 上传裁剪后的头像 | `POST /wham/profiles/me/photo` | `Content-Type: multipart/form-data; boundary=...`；单字段 `name="file"; filename="..."; Content-Type: image/jpeg\|png\|webp`（二进制图片，建议 `<=512×512`） | `{ asset_pointer: "file-service://..." }`（需紧接着调接口 #7 提交 `profile_asset_pointer`） | **未实现** |
| 7 | 更新个人资料主体与可见性 | `PATCH /profiles/me` | JSON（按需稀疏提交）: `{ display_name?, description?, photo_frame_style?, profile_asset_pointer?, profile_visibility? }`；`photo_frame_style` 枚举：`circle` \| `scalloped_circle` \| `rounded_square` \| `oval` \| `scalloped_oval`；`profile_visibility` 枚举：`private` \| `public` \| `public_searchable` \| `workspace` | 更新后的 `profile_details` / 状态；4xx 审核失败体 `{ detail: { type: "profile_update_moderation_failed", field: "display_name"\|"description"\|"profile_asset_pointer", message } }` | **部分实现**（仅放行 `display_name`/`description`，显式拒绝 `photo_frame_style`/`profile_asset_pointer`/`profile_visibility`） |
| 8 | 更新对他人可见的内容开关 | `PATCH /profiles/me/page` | JSON: `{ display_settings: { show_usage_stats_section?, show_activity_graph_section?, show_insights_section?, show_top_plugins_section?, show_site_artifacts_section? } }` | `{ display_settings, page_version }`；`409` 冲突 | **未实现** |
| 9 | 校验用户名是否可用 | `POST /wham/profiles/username/check` | JSON: `{ username }` | `{ available: boolean }` | **已实现**（`UsernameCheck`，未接到个人资料 UI） |
| 10 | 修改用户名 | `PATCH /wham/profiles/me` | JSON: `{ username }` | `{ profile: { username } }`；`400`/`403`/`404`/`409`/`422` | **已实现**（`Username`，未接到个人资料 UI） |
| 11 | 读取精选作品（v2 / v1） | `GET /profiles/v2/me/page/pins?pin_kinds=site&pin_kinds=skill` / `GET /profiles/me/page/pins` | Query: 重复 `pin_kinds` | `{ items, max_pins, page_version }` | **未实现** |
| 12 | 读取可选精选作品列表 | `GET /profiles/v2/me/page/pin_options`（建议流用 `/profiles/me/page/pin_options`） | Query: `kind=site\|skill`, `pin_kinds=...`, `limit=10\|20\|30`, `cursor=<str>` | `{ items: [{ artifact/pin, eligibility: "eligible"\|"requires_sharing", sharing_audience, required_sharing_audience }], next_cursor, pinned_ids, page_version, max_pins }` | **未实现** |
| 13 | 保存精选作品与排序 | `PUT /profiles/v2/me/page/pins?pin_kinds=site&pin_kinds=skill` | JSON: `{ pins: [{ id: "<kind>:<base64(utf8(artifact_id))>", sharing_target? }], expected_version }` | `{ items, max_pins, page_version }`；错误码 `profile_pin_limit_reached` / `profile_pin_sharing_failed` / `profile_page_update_conflict` (`409`/`422`/`503`) | **未实现** |
| 14 | 读取工作空间创建的站点 | `GET /profiles/v2/{username}/artifacts` | Query: `kind=site`, `workspace_slug=<slug>`, `cursor=<str>` | `{ items: [{ id, kind, title, thumbnail_url, open_url, updated_at }], next_cursor }` | **未实现**（门控 `4159989364`） |
| 15 | 读取/保存贴纸布局 | `GET /profiles/me/sticker-layout` / `PUT /profiles/me/sticker-layout` | PUT JSON: `{ placements: [{ instance_id, catalog_id, x, y, scale, rotation_degrees }], expected_version }` | `{ placements, layout_version }`；`409` 布局冲突 | **未实现**（门控 `4236798565`，官方标为「仅限内部」） |
| 16 | 搜索个人/工作空间用户 | `GET /profiles/?query=&limit=&offset=` / `GET /spaces/people?account_id=&include_profile_details=true&profiles_only=true&query=&limit=&offset=` | Query 分页 | `{ items, has_more, offset, limit }` | **未实现**（门控 `1643588614`/`1030612179`） |
| 17 | 解析热门插件详情 | `GET /ps/plugins/search?q=<name>&scope=GLOBAL\|WORKSPACE&limit=50&pageToken=` | Header: `oai-surface: plugin_directory` | `{ plugins, pagination: { next_page_token } }` | 仓库已有 `ps/plugins/home` 基础设施，可按需复用 |
| 18 | 读取连续天数（全局角标缓存） | `GET /profiles/me/stats/streak` | 无 | `{ current_streak_days }` | 非资料页必需（接口 #2 已含） |

---

## 4. 能力分层判定：立即可接真实后端 vs 门控/延后能力

严格遵循 AGENTS.md「不造假数据、不强开内部门控、已具备真实接口能力优先闭环」原则：

### 类别 A：基于真实 ChatGPT/Codex 端点、现在即可在 Rust + TS 干净闭环的完整功能（本轮 P03 必做）

| 分组 | 功能项 | 真实后端依据 |
|---|---|---|
| **A1. 导航与路由** | 设置侧栏 `个人资料 ↗` 显示真实头像 + 显示名称 + `↗`；点击进入全页个人资料视图（保留 `/settings/profile` 兼容及顶部返回）；支持相对 `profile_url`（`/u/...`、`/w/...`）正确组装为 `https://chatgpt.com${profile_url}` | `GET /profiles/me`、`GET /profiles/me/page` |
| **A2. 资料完整展示（零新接口即可立刻消除空白！）** | 解码并完整渲染 `GET /profiles/me/page?include_search_visibility=true` 全部区块：**5 项使用统计栏**、**精选作品（全部/网站/技能筛选、网站预览弹窗、展开/收起、空态）**、**Token 活动 52 周热力图（每天/每周/累计总量 + 95 分位分档 + 悬浮 Tooltip）**、**热门插件（56×56 磁贴 + Tooltip + 空态浏览链接）**、**洞察（快速模式/最常用推理强度/已探索技能数/使用技能总数）** | `GET /profiles/me/page?include_search_visibility=true` |
| **A3. Hero 身份交互** | 5 种官方 SVG `clipPath` 头像形状 + 5 色首字母彩圆回退；**显示名称与简介页面内直接内联编辑**（失焦/Enter 保存，Escape 取消，审核错误提示）；**点击 `@username` 打开编辑用户名弹窗**（复用已有 `UsernameCheck` 400ms 防抖查重 + `Username` 保存 + 旧链接不跳转警示）；禁用后缀 `.data`/`.rsc`/`.manifest` 恢复表单 | `PATCH /profiles/me`、`POST /wham/profiles/username/check`、`PATCH /wham/profiles/me` |
| **A4. 右侧编辑面板 + 头像上传裁剪 + 形状 + 显示开关** | 将简陋 2 字段弹窗升级为官方 **`320px` 右侧滑出编辑面板**（`<672px` 窄窗全屏抽屉）：**上传照片 + 220px 圆形拖拽缩放 Canvas 裁剪弹窗**（`POST /wham/profiles/me/photo` multipart -> `PATCH /profiles/me { profile_asset_pointer }`）；**5 种照片形状选择器**（`photo_frame_style`）；**对他人可见的内容 4 项开关**（`PATCH /profiles/me/page { display_settings }`） | `POST /wham/profiles/me/photo`、`PATCH /profiles/me`、`PATCH /profiles/me/page` |
| **A5. 分享、可见性与访客预览** | 顶部工具栏 **`私有`** 锁徽标、**`预览`** / **`关闭预览`**（按 `display_settings` 切换真实访客视图，支持 Escape 退出与滚动位置记忆）、**`分享`** 弹窗（`公开个人资料` 开关或 `仅你可见`/`任何拥有链接的人`/`公开` 单选、`PATCH /profiles/me { profile_visibility }`、企业成员限制说明、复制 `chatgpt.com/u/...` 链接、X / LinkedIn / Reddit 外链分享） | `GET /profiles/me/page?include_search_visibility=true`、`PATCH /profiles/me` |
| **A6. 精选作品编辑弹窗（网站与云端技能）** | 打开 **`编辑展示内容`** 弹窗：拉取 `GET /profiles/v2/me/page/pins` 与 `GET /profiles/v2/me/page/pin_options`，支持搜索、全部/网站/技能筛选、最多 `max_pins` 勾选、键盘与拖拽排序、私有项发布二次确认，保存至 `PUT /profiles/v2/me/page/pins` | `GET /profiles/v2/me/page/pins`、`GET /profiles/v2/me/page/pin_options`、`PUT /profiles/v2/me/page/pins` |

### 类别 B：服务端门控 / 内部实验 / 跨子系统依赖项（按规则诚实门控，不强开不伪造）

| 功能项 | 官方门控 / 依赖 | 处理策略 |
|---|---|---|
| **贴纸画布 & 27 枚贴纸库** | Statsig `4236798565`，官方 UI 显式挂「`仅限内部`」徽标，含 27 枚图片资源 + Three.js WebGL 撕贴纸着色器 | **不强开**；可在二期按需接入 `/profiles/me/sticker-layout` |
| **头像右下角 Dot 宠物角标** | Statsig `3190243836`（依赖宠物服务端对话 ID） | **不强开** |
| **工作空间「你创建的站点」分页区** | 仅工作空间账户 + Statsig `4159989364`（`GET /profiles/v2/{username}/artifacts?kind=site`） | 仅当 `page.workspace_id != null` 时可选启用；个人账号不展示 |
| **头栏「搜索用户」与他人主页 `/u/:username`** | Statsig Layer `1643588614`（个人）/ `1030612179`（工作空间）及工作空间 `member_profiles_sharing === "workspace"` | 可在 P03 Phase 2 作为独立增量接入（`/profiles/` + `/spaces/people` + `/profiles/{username}/page`） |
| **精选作品中直接打包上传本地 `SKILL.md` ZIP** | 依赖 `uploadSkill`（`/hazelnuts` 云端技能上传器） | Phase 1 精选作品编辑器先支持服务端返回的所有网站与已发布云端技能，不伪造本地技能上传 |
| **热门插件点击打开远端插件详情弹窗 / 技能卡片一键安装** | 依赖 `PluginDetailPage` 远端插件目录与云端技能安装消费端 | 点击技能/插件优先复用已有 `Plugin` / `Skills` 视图跳转或展示已返回的只读详情，不伪造安装成功 |

---

## 5. 逐项差距对照表（Official `26.1120.6357.0` vs 当前实现）

| 差距 ID | 级别 | 区域 / 控件 | 官方 `26.1120.6357.0` 行为与文案 | 当前实现现状 | 类别 |
|---|---|---|---|---|---|
| **`P03-GAP-01`** | S1 | 设置侧栏入口与路由 | `468418#ts`：显示真实 20px 头像 + 显示名称 + `↗`，点击跳转全页 `/profile`（保留 `/settings/profile` 兼容） | `SettingsView.tsx`：硬编码绿图标 + 静态 `个人资料 ↗`，点击仍停留在两栏设置内 | A1 |
| **`P03-GAP-02`** | S1 | `profile_url` 解析与完整页面解码 | `profile_url` 接受站内相对路径 `"/u/<username>"` 并拼 `https://chatgpt.com${v}`；完整解码 `photo_frame_style`、`visibility`、`display_settings`、`stats`、`activity_graph`、`insights`、`top_plugins`、`pins` | `accountProfile.ts`：`httpsUrl()` 静默丢弃相对路径，且 `decodePublicProfile()` 丢弃全部 `page.*` 区块 | A2 |
| **`P03-GAP-03`** | S1 | 使用情况统计栏（5 指标） | 16px 圆角卡片，展示 `累计 Token 数`、`Token 使用峰值`、`最长任务用时`、`最长连续天数`、`当前连续天数`（含骨架屏与不可用态） | **完全缺失**（截图空白原因 #1） | A2 |
| **`P03-GAP-04`** | S1 | 精选作品 (`Showcase`) 展示区 | `精选作品` + `全部`/`网站`/`技能` 筛选 + 1/2/3 列卡片 + 网站预览弹窗 + 展开/收起 + 空态插画与 CTA | **完全缺失**（截图空白原因 #2） | A2 |
| **`P03-GAP-05`** | S1 | `Token 活动` 52 周热力图 | `每天`/`每周`/`累计总量` 切换，95 分位 5 级色阶与周柱状图，12 月份轴，多行 Tooltip | **完全缺失**（截图空白原因 #3） | A2 |
| **`P03-GAP-06`** | S1 | `热门插件` 与 `洞察` | 最多 10 枚 56×56 插件图标磁贴（空态 `尚未使用任何插件 · 浏览`）+ 4 项洞察列表（快速模式、最常用推理强度、已探索技能数、使用技能总数） | **完全缺失**（截图空白原因 #4） | A2 |
| **`P03-GAP-07`** | S1 | 头像上传、220px 裁剪与 5 种形状 | Hero 头像悬浮铅笔钮 & 编辑面板 `上传照片` -> 220px 圆形拖拽缩放裁剪 -> `POST /wham/profiles/me/photo` -> `PATCH /profiles/me`；5 种 `photo_frame_style` + 首字母彩圆回退 | **完全缺失**；Rust 显式拒绝 `profile_asset_pointer` 与 `photo_frame_style`；无头像时仅灰人图标 | A3/A4 |
| **`P03-GAP-08`** | S1 | 编辑用户名（个人资料页内） | 点击 `@username` 弹出 `编辑用户名`（带旧链接警示、400ms 防抖查重、`更改用户名`）；禁用后缀触发 `更新用户名` 恢复页 | 个人资料页中 `@username` 为纯静态 `<p>`，不可编辑（尽管 Rust/TS 接口已存在） | A3 |
| **`P03-GAP-09`** | S1 | 右侧 `320px` 编辑面板与内联编辑 | 点击 `编辑` 滑出右侧 `320px` 面板（窄窗全屏），宽窗在 Hero 处直接内联编辑名称与简介；含 `照片` 与 `对他人可见的内容` 4 项开关（`PATCH /profiles/me/page`） | 简陋居中 `<dialog>` 仅 2 个文本框（名称 + 简介），无内联编辑、无照片/形状、无可见区块开关 | A3/A4 |
| **`P03-GAP-10`** | S1 | 分享弹窗与公开/私密可见性切换 | 顶栏 `私有` 锁徽标 + `分享` 按钮 -> `分享你的个人资料` 弹窗：切换 `private`/`public`/`public_searchable`（`PATCH /profiles/me { profile_visibility }`）、企业限制提示、复制链接、分享到 X/LinkedIn/Reddit | **完全缺失** | A5 |
| **`P03-GAP-11`** | S1 | 访客视角 `预览` 模式 | 顶栏 `预览` 切换访客视图（顶栏变为「正在以普通访客身份预览」+ `关闭预览`），应用 `display_settings` 隐藏关闭区块，Escape 退出还焦 | **完全缺失** | A5 |
| **`P03-GAP-12`** | S2 | 精选作品编辑弹窗 (`编辑展示内容`) | 搜索、类型筛选、最多 6 项勾选、拖拽/键盘排序、私有项发布确认、`PUT /profiles/v2/me/page/pins` | **完全缺失** | A6 |
| **`P03-GAP-13`** | S2 | 工作空间/个人资料范围切换 | 工作空间账号且具个人资料时顶栏提供 `查看资料` 下拉切换 `个人`/`工作空间`（切个人只读提示） | **完全缺失** | Phase 2 |
| **`P03-GAP-14`** | S2 | 顶部「搜索用户」与查看他人资料 `/u/:username` | `/profiles/` 与 `/spaces/people` 搜索下拉、最近记录、打开他人主页 | **完全缺失** | Phase 2（门控） |
| **`P03-GAP-15`** | S3 | 工作空间「你创建的站点」分页区 | 工作空间门控 `4159989364` + `/profiles/v2/{username}/artifacts?kind=site` | **完全缺失** | Phase 2（门控） |
| **`P03-GAP-16`** | S3 | 贴纸画布 (`4236798565`) 与 Dot (`3190243836`) | 内部实验功能（官方标「仅限内部」） | 按规则保持隐藏 | 不强开 |

---

## 6. 核心官方中文词条速查（经 `zh-CN` `.codex-gzip` 原样核对）

- **顶栏与状态**：`个人资料`、`{name}的个人资料`、`编辑`、`编辑个人资料`、`预览`、`关闭预览`、`正在以普通访客身份预览`、`正在从工作空间成员的视角查看`、`私有`、`仅对你可见`、`分享`、`分享个人资料`、`个人资料不存在或已设为私密`、`无法加载你的个人资料。请稍后再试。`、`重试`、`正在保存…`
- **编辑面板与头像**：`照片`、`上传照片`、`更改个人资料图片`、`调整您的图片`、`拖动图片调整位置，并使用滑块调整缩放`、`放大`、`缩小`、`缩放头像图片`、`无法处理头像`、`头像未通过审核。请换一张图片重试。`、`圆形照片`、`花朵形状的头像`、`圆角方形照片形状`、`椭圆形照片`、`扇贝边照片形状`
- **对他人可见的内容**：`对他人可见的内容` / `显示选项`、`选择哪些部分对他人可见`、`选择分享个人资料时他人可以看到哪些部分`、`显示使用情况统计信息`、`显示活动图表`、`显示最常用的插件`、`显示使用情况分析`、`显示你创建的站点`
- **用户名**：`编辑用户名`、`更改用户名`、`用户名`、`请使用 3-20 个小写字母、数字、句点、下划线或连字符`、`用户名不能以句点、下划线或连字符开头或结尾`、`正在检查用户名是否可用…`、`用户名可用`、`该用户名已被占用`、`你原来的个人资料链接不会跳转到新的个人资料页。你的网站网址也会改为使用新用户名。这些更新可能需要一些时间。`、`更新用户名`、`你的用户名不能以“{suffix}”结尾。请修改后再继续前往个人资料。`、`保存并继续`
- **使用统计**：`累计 Token 数`、`Token 使用峰值`、`最长任务用时`、`最长连续天数`、`当前连续天数`、`{days} 天`、`{days} 天 {hours} 小时`、`{hours} 小时 {minutes} 分`、`{minutes} 分钟`、`{seconds}秒`、`个人资料统计信息不可用`
- **Token 活动**：`Token 活动`、`每天`、`每周`、`累计总量`、`{date} 起的一周`、`累计至 {date} 起的一周`、`{tokens} 个 Token`、`Token 用量不可用`
- **精选作品**：`精选作品`、`全部`、`网站`、`技能`、`编辑展示内容`、`最多可选择 {limit} 个站点和技能。拖动可调整顺序。`、`搜索站点和技能`、`展示区暂无内容`、`在个人资料中展示你的网站和技能`、`暂无可展示的网站`、`暂无可展示的技能`、`显示更多`、`收起`、`查看网站`、`复制链接`、`关闭网站预览`、`发布并保存`、`展示内容已保存`
- **热门插件与洞察**：`热门插件`、`尚未使用任何插件 ·`、`浏览`、`插件活动不可用`、`洞察`、`快速模式`、`占运行次数的 {percent}%`、`最常用的推理强度`、`已探索技能数`、`使用的技能总数`、`聊天总数`、`未使用`、`无`、`活动数据暂不可用`；推理强度：`无`/`极低`/`轻度`/`中`/`高`/`极高`/`Max`/`Ultra`/`持续`
- **分享弹窗**：`分享你的个人资料`、`公开个人资料`、`任何人都可以发现你的个人资料。了解详情`、`私密`、`将个人资料设为公开后即可分享。`、`谁可以查看你的个人资料`、`仅你可见`、`任何拥有链接的人`、`公开`、`你的工作空间个人资料仅对此工作空间的成员可见`、`由于你是 Enterprise 工作空间的成员，个人资料共享功能已禁用`、`复制个人资料链接`、`已复制`、`可见性已更新`、`分享到 X`、`分享到 LinkedIn`、`分享到 Reddit`

---

## 7. 并行实施的精确文件归属拆分（零冲突）

推荐拆分为 **4 个并行/流水线 Worker**，严格隔离文件所有权：

### Worker 1：`profile-rust`（Rust 后端协议扩展）
- **独占文件**：`src-tauri/src/chatgpt_service.rs`、`src-tauri/src/lib.rs`
- **改造范围**：
  1. `ServiceOperation::ProfilePage` 允许 query 参数 `["include_search_visibility", "metadata_only"]`。
  2. 新增 `ServiceOperation` 读操作（均走既有身份校验与 `ChatGPT-Account-ID` 头）：
     - `ProfilePinsV2` -> `GET /backend-api/profiles/v2/me/page/pins`（query: `pin_kinds` 支持数组/重复项）
     - `ProfilePinOptionsV2` -> `GET /backend-api/profiles/v2/me/page/pin_options`（query: `kind`, `pin_kinds`, `limit`, `cursor`）
     - `ProfilePinsLegacy` -> `GET /backend-api/profiles/me/page/pins`
  3. 扩展 `ProfileMutationOperation` 与参数校验（复用已有 `HttpMethod::Put`、`Vec<u8>` body 与 `profile_moderation_error`）：
     - `Profile` 除 `display_name`、`description` 外，允许 `photo_frame_style`（严格校验 5 枚官方枚举）与 `profile_asset_pointer`（非空受限字符串，同步验证回读 `profile_details`）。
     - `ProfileVisibility` -> `PATCH /backend-api/profiles/me`（仅允许 `profile_visibility` 枚举：`private` / `public` / `public_searchable`；读回校验 `page.visibility.value`）。
     - `ProfileDisplaySettings` -> `PATCH /backend-api/profiles/me/page`（仅允许 `display_settings` 对象内 5 个布尔键；读回校验 `page.display_settings`）。
     - `ProfilePinsSave` -> `PUT /backend-api/profiles/v2/me/page/pins?pin_kinds=site&pin_kinds=skill`（`{ pins, expected_version }`，透传 `409`/`422` 业务错误码 `profile_pin_limit_reached` / `profile_pin_sharing_failed` / `profile_page_update_conflict`）。
  4. 新增 Tauri 命令 `profile_photo_upload`（或在 `chatgpt_service.rs` 增加专用 multipart 方法）：接收严格校验的 `image/jpeg|image/png|image/webp` 二进制字节（上限例如 `<= 5 MiB`）、构造官方同款 `multipart/form-data; boundary=----codex-upload-<uuid>` 字段 `file` 发送至 `POST /backend-api/wham/profiles/me/photo`，仅返回校验后的 `{ assetPointer }`，凭据永不越过 IPC。
  5. 新增 Rust 单元测试覆盖上述全部读/写/multipart/审核错误/身份代次/409 冲突路径（`cargo test --locked --manifest-path src-tauri/Cargo.toml chatgpt_service`）。

### Worker 2：`profile-client`（前端协议解码、算法与状态机）
- **独占文件**：`src/chatgptService.ts`、`src/accountProfile.ts`、`src/publicProfileSettings.ts`、新建 `src/profileActivity.ts`（纯算法无 DOM 依赖）
- **改造范围**：
  1. `src/chatgptService.ts`：补充新 `ServiceOperation`、`ProfileMutationOperation`、`uploadProfilePhoto()` IPC 封装及新增中文错误码映射（`profile_pin_limit_reached`、`profile_pin_sharing_failed`、`profile_page_update_conflict`）。
  2. `src/accountProfile.ts`：
     - 修复 `profileUrl` 解析：接受站内相对路径 `/u/...`、`/w/...` 并安全解析 `fullProfileUrl = "https://chatgpt.com" + path`（仍拒绝 `javascript:`、`file:`、含凭据 URL）。
     - 完整解码 `PublicProfilePage`：`photoShape`（API ↔ UI 5 形状互转）、`visibility`、`displaySettings`、`workspaceDisplaySettings`、`stats`、`activity`（`daily`/`weekly`/`cumulative`）、`insights`、`topPlugins`、`pins`、`pageVersion`、`workspaceId`/`workspaceName`。
     - 补充 `updateProfileVisibility`、`updateProfileDisplaySettings`、`loadProfilePinOptions`、`saveProfilePins`、`uploadAndSaveProfilePhoto`、以及禁用后缀检测（`blockedUsernameSuffix`）。
  3. 新建 `src/profileActivity.ts`：1:1 复刻 `EdPG` 算法——52 周日期网格（`2025-07-13` 起算）、`daily` 95 分位 0–4 分档、`weekly`/`cumulative` 7 格柱状分档、月份短标签、紧凑数字与时长格式化、首字母提取与 5 色哈希、`reasoningEffort` 本地化标签。
  4. `src/publicProfileSettings.ts`：升级状态机支持完整 `PublicProfileDraft`（`displayName` / `bio` / `photoShape` / `pendingPhoto` / `displayOptions`）、内联单字段保存（`saveInlineField`）、直接头像替换保存、预览模式切换、分享可见性变更、多字段组合保存与既有未保存草稿守卫/外部变更保护/竞态取消全部兼容。

### Worker 3：`profile-ui`（个人资料完整 UI、子弹窗与路由接通）
- **独占文件**：`src/components/ProfileSettings.tsx`、`src/components/ProfileSettings.css`、新建 `src/components/ProfilePhotoCropModal.tsx`、新建 `src/components/ProfileShareDialog.tsx`、新建 `src/components/ProfileShowcaseEditor.tsx`、新建 `src/components/ProfileAvatar.tsx`（含 5 种官方 SVG `clipPath`）、以及小幅改动 `src/components/SettingsView.tsx`、`src/App.tsx`、`src/types.ts`（注：若并行执行，建议 Worker 3 统一负责 `SettingsView.tsx` + `App.tsx` 路由衔接）
- **改造范围**：
  1. **完整单页布局**：顶栏（返回全页入口 + `私有`徽标 + `预览`/`关闭预览` + `分享` + `编辑`）→ 居中 Hero（5 形状 112px 头像 + 悬浮铅笔直接换图 + 内联可编辑显示名称 + 可点击 `@username` 弹窗 + 内联可编辑简介）→ 5 指标统计卡 → `精选作品`（筛选 + 网格 + 网站预览弹窗 + 展开/收起 + 空态）→ `Token 活动`（每天/每周/累计总量热力图 + Tooltip）→ `热门插件`（56×56 磁贴 + 空态跳转）→ `洞察`（4 行指标 + Tooltip）。
  2. **右侧滑出编辑面板 (`320px`, 窄窗 `<672px` 全屏)**：`上传照片` + 5 形状选择 + `对他人可见的内容` 4 项即时预览开关 + 审核报错 + 保留既有放弃更改确认守卫与 IME 保护。
  3. **3 个子弹窗**：`ProfilePhotoCropModal`（220px 圆形 Canvas 拖拽/键盘微调/1–3× 缩放裁剪）、`ProfileShareDialog`（公开开关/受众单选、复制 `chatgpt.com/u/...`、X/LinkedIn/Reddit）、`ProfileShowcaseEditor`（搜索/筛选/6 项限制/拖拽+键盘排序/发布二次确认）+ 复用官方规则的 `编辑用户名` 弹窗。
  4. **设置侧栏与全页跳转**：`SettingsView.tsx` 中 `个人资料 ↗` 渲染真实头像 + 显示名称 + `↗`，点击可跳至全页 `"profile"` 视图（顶部带返回设置/上一页按钮），同时保留 `activeSection === "profile"` 渲染同一组件确保既有回归与快捷跳转零破坏。

### Worker 4：`profile-verify`（回归测试与原生实机验收）
- **独占文件**：`scripts/verify-profile-settings.mjs`、`scripts/verify-account-profile-client-b.mjs`、新建 `scripts/verify-profile-activity.mjs`、新建 `scripts/e2e/parity-P03-profile.mjs`
- **验证清单**：
  1. 更新并保持既有 `PF-B01`–`PF-B06`、`AP-B01`–`AP-B03` 全部通过；新增覆盖：相对 `profile_url` 拼装、5 指标/热力图/精选作品/插件/洞察完整渲染、内联编辑与用户名查重保存、5 形状与 `display_settings` 读写、头像裁剪输出与 multipart 请求、分享可见性切换与复制链接、访客预览模式隐藏关闭区块与 Escape 退出、409 冲突与审核拒稿保稿。
  2. 执行 `npx tsc --noEmit && npm run build`、`cargo test --locked --manifest-path src-tauri/Cargo.toml`、`node scripts/verify-ui-parity-release.mjs`、`git diff --check`。
  3. 编译最新 Debug EXE，在隔离环境下对深色/浅色 × `1280×860` & `960×700` 执行原生 WebView2 实机交互验收并产出截图证据。
