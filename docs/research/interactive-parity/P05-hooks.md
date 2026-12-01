# P05 钩子 (`Hooks` / `设置 → 编码 → 钩子` + Composer 审查 + 对话运行统计) — 官方 `26.1120.6357.0` 完整取证、根因诊断与并行实施规格

> **基准版本（只读，零修改）**：
> - 本地只读对照包：`D:\Repos\codex-desktop-native\.ref\reference-desktop-26.1120\app\resources\app.asar`（`package.json` `version: "26.1120.50957"`、`codexBuildNumber: "30866"`；官方原版 MSIX `OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0` 的 `app.asar` 完整取证清单亦留存于 `.ref/parity/16/hooks-settings-26.1120/source-manifest.json`）
> - 离线解包 webview 目录：`D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\assets\`
> - 官方 zh-CN 语言包：`webview/assets/locales/zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`（配对 `keys.4f006d52a0676d42.json.codex-gzip`，共 42,876 词条，命中 154 条含 `hook` / `钩子` 词条，其中生命周期钩子相关 102 条）
> - 本机真实 `codex-cli`：`codex-cli 0.165.0`（已通过 `codex app-server generate-json-schema` 与 9 组隔离临时 `CODEX_HOME` 探针 + 1 组只读现网探针实测）
> **审计日期**：2026-12-01
> **单元状态**：**调研完成（官方基线、协议能力、现网状态与全部缺口 100% 实证锁定，可按非重叠文件归属并行实施）**

---

## 1. 用户反馈与完整根因诊断（「未找到钩子」/「这个功能也没用」）

用户实机报告：打开 `设置 → 编码 → 钩子`，页面仅显示：
> **钩子**
> 通过配置和已启用的插件管理生命周期钩子。了解更多　`[刷新]`
> **未找到钩子**
> 已配置的钩子将显示在此处

并反馈「**这个功能也没用**」。

经逐行对照官方 `26.1120.6357.0`（webview 全量 chunk + Electron 主进程 `app.asar`）、真实 `codex-cli 0.165.0`（JSON Schema + 隔离 `app-server` 实测）以及本仓库全部源码，得出 **4 个相互叠加的真实根因**——既有**必须如实说明的官方基线事实**，也有**本项目真实存在的 P0/P1 功能缺口与 Bug**：

### 1.1 事实基线 #1（为何当前机器上连 `codex app-server` 都返回 0 个钩子）

1. **本机真实磁盘状态（2026-12-01 只读核验，未修改任何用户文件）**：
   - `C:\Users\lus\.codex\hooks.json` 存在但内容为 **2 字节空对象 `{}`**（无任何事件或钩子定义）。
   - `C:\Users\lus\.codex\config.toml` 中无 `[hooks]` 配置段。
   - `D:\Repos\codex-desktop-native\.codex\hooks.json` 不存在。
   - 对真实 `codex app-server` 执行只读 `hooks/list { cwds: ["d:\\Repos\\codex-desktop-native"] }` 返回 `{ hooks: [], warnings: [], errors: [] }`；只读 `plugin/list` 查出当前 19 个已安装且启用的插件（含 `documents`、`pdf`、`browser`、`chrome`、`computer-use`、`github`、`notion` 等）声明的 `hooks` 数量均为 **`0`**。
2. **官方 `26.1120.6357.0` 设置页本身无「新建/编辑/删除」表单（已核查全部 chunk 与 `app.asar`）**：
   - 官方 `136096.945ae8d7dd.js#VwOf` 是一套**只读发现 + 信任审批 + 启停开关 + 加载问题诊断 + 打开源文件**管理面，**不包含**图形化增删改（CRUD）表单。
   - 真实 `codex-cli 0.165.0` `app-server` 协议中，**唯一**的客户端请求是只读 `hooks/list`（外加通过 `config/batchWrite` 写 `hooks.state."<key>".enabled` / `.trusted_hash`），**不存在** `hooks/create`、`hooks/update`、`hooks/delete` 等任何写定义 RPC。
   - 因此在当前用户未配置任何钩子的状态下，**官方 `26.1120.6357.0` 也会直接渲染 `未找到钩子 / 已配置的钩子将显示在此处` 的纯空态卡片**，无任何一步上手入口。

### 1.2 P0 根因 #2（本项目缺少官方 `26.1120` 的另外 3 个核心钩子表面，导致整条钩子闭环断裂！）

在官方 `26.1120.6357.0` 中，「钩子」绝不是孤立的设置页，而是由 **4 个联动表面** 构成完整闭环；本项目目前仅实现了第 1 面的大部分，其余 **3 个核心交互表面几乎全部缺失**：

| 官方 `26.1120` 钩子表面 | 官方实现定位 | 本项目当前状态 | 对用户的实际后果 |
|---|---|---|---|
| **表面 1：设置 → 编码 → 钩子**（来源卡片 + 抽屉 + 信任/启停 + 打开文件） | `136096.945ae8d7dd.js#VwOf,EABa,vNmV,AN2V` | 已实现主体，但存在空 `cwds` 吞用户钩子、Windows 路径大小写/斜杠过滤、缺深链/插件图标跳转/项目显示名/弹窗卡片边框/跨面刷新同步等缺口 | 无工作区时连 `~/.codex/hooks.json` 都不加载；空态无任何可操作引导 |
| **表面 2：Composer 钩子审查入口 + `HookReviewDialog` 弹窗** | `383534.b917b415e1.js#W3Gk` + `154206.4cf5ea3f9d.js#XrsZ` + `993845` | **0% 实现**（完全缺失） | 用户哪怕手动写好了 `hooks.json`，新钩子默认 `untrusted` 不会执行；官方会在输入框底部主动亮起带黄点的钩子审查按钮（`审查钩子 · N 个待批准`），弹窗支持勾选允许/全部允许/跳设置；本项目毫无提示，用户以为钩子失效！ |
| **表面 3：对话实时 `hook/started` + `hook/completed` 状态与助手消息「钩子统计信息」弹窗** | `49792`（通知归并 `turn.hookRuns`）+ `761057`（统计聚合）+ `407859#CohC,nr` + `959760#a2zf` | **几乎 0% 实现**：`src/hooksClient.ts:420` 的 `subscribeHookEvents()` 是**从未被任何文件导入的死代码**；`App.tsx` 的 `app-server:notification` 分发器完全忽略 `hook/started` 与 `hook/completed`！ | 即使配置并信任了钩子，聊天过程中钩子何时触发、运行了几次、有没有失败或被阻止、输出了什么消息，界面上**完全不可见**！ |
| **表面 4：用户消息 `hookBlocked` / `hookFeedback` 标记 + `hookPrompt` 真实渲染 + 导入/插件深链** | `407859`（`codex.userMessage.hookBlocked` / `hookFeedback` 可点击跳转 `hooks-settings`）+ `234284`（导入后「打开钩子设置」）+ `474358`（插件详情深链） | **破损/缺失**：1) `App.tsx:9439` 渲染 `hookPrompt` 时误读不存在的 `evt.hookName`（真实协议字段是 `fragments: [{ hookRunId, text }]`），永远只显示 `🪝 触发钩子提示：Hook`；2) 无 `Hook 已阻止此消息` / `钩子反馈` 徽标与跳转；3) `ImportSettings.tsx` 导入 `HOOKS` 后无「打开钩子设置」入口；4) `PluginDirectoryIncluded.tsx` 点击「在设置中管理」仅切到 `hooks-settings`，无法直接打开该插件抽屉 | 钩子拦截消息时无原因和跳转入口；导入/插件页无法直达对应钩子来源 |

### 1.3 P0 根因 #3（`HooksSettings.tsx` 空工作区截断、Windows 路径严格匹配与 `features.hooks = false` 无提示）

1. **空 `workspaceRoots` 阻断用户/管理员/插件级钩子加载（`src/components/HooksSettings.tsx:43,73-74,119`）**：
   - `App.tsx:8943` 始终传入数组 `workspaceRoots={mergeHookRoots(...)}`。当用户尚未在侧栏添加项目文件夹时，`workspaceRoots` 为 `[]`（非 `undefined`）。
   - `HooksSettings.tsx:43` 写成 `const cwds = workspaceRoots ?? (activeWorkspaceRoot ? [activeWorkspaceRoot] : []);`——空数组 `[]` 不会触发 `??` 回退，导致哪怕 `activeWorkspaceRoot` 有值也会被静默丢弃为 `[]`！
   - 更严重的是 `HooksSettings.tsx:73-74` 与 `119`：一旦 `cwds.length === 0`，直接跳过 `listHooks` 调用、禁用刷新按钮并写死 `{ groups: [], hooks: [], warnings: [], errors: [] }`。
   - **实测反证**：对真实 `codex app-server 0.165.0` 发送 `hooks/list { cwds: [] }` **完全合法**（Schema 明文：`When empty, defaults to the current session working directory.`），且能真实返回全部 `~/.codex/hooks.json`、用户 `config.toml [hooks]`、管理员配置和插件钩子！（注：仅需过滤掉 `source === "project"` 且不在已注册工作区列表中的默认进程 `cwd` 项目钩子，避免泄露非当前工作区项目钩子。）
2. **Windows 路径大小写/斜杠差异可静默过滤项目钩子（`src/components/HooksSettings.tsx:90`）**：
   - `.filter(entry => entry.source !== "project" || cwds.includes(entry.cwd))` 使用大小写与斜杠严格相等；Windows 上若 `workspaceRoots` 与 `app-server` 返回的 `cwd` 出现盘符大小写（`d:\...` vs `D:\...`）、正反斜杠或尾斜杠差异，项目钩子会被静默丢弃。
3. **`[features] hooks = false` 与未信任项目 `.codex/hooks.json` 静默为空**：
   - 隔离实测证实：当 `config.toml` 中显式设置 `[features] hooks = false` 时，`hooks/list` 返回 `hooks: []` 且无任何 warning/error；
   - 当项目目录存在 `.codex/hooks.json` 但尚未在 `config.toml` `[projects."<path>"]` 中标记 `trust_level = "trusted"` 时，`hooks/list` 同样静默返回 `hooks: []` 且无 warning/error！用户在未信任项目中编写 `.codex/hooks.json` 后打开设置页看到「未找到钩子」，完全不知道原因。

### 1.4 P1 根因 #4（设置页空态零操作性 + 抽屉样式与错误文案偏差）

1. **空态零操作性（直接引发「这个功能也没用」体感）**：
   - 当本机 `~/.codex/hooks.json` 为空 `{}` 或不存在时，页面除了外链 `了解更多`（英文开发者文档）和禁用/无效的刷新图标外，**既不能一键打开/初始化 `~/.codex/hooks.json` 或当前项目 `.codex/hooks.json`，也不能通过可视化向导添加一条真实落盘的钩子，也没有跳转到「设置 → 导入」（从 Claude Code 导入钩子）的快捷入口**。
2. **设置页细节偏差（对照官方 `136096.945ae8d7dd.js`）**：
   - 抽屉内 `.hooks-event-groups` 同时挂了 `.hooks-card`（`HooksSettings.css:144-149` 强制 `border: 0; border-radius: 0; background: transparent`），把官方抽屉内本应具有的 `rounded-2xl border border-default`（16px 圆角边框卡片）也抹平了（官方 `111385#ZEx5` 仅在 `[data-settings-panel]` 内去除外框，弹窗抽屉内保留 16px 圆角边框）。
   - `HooksSettings.tsx:65` 直接 `setError(String(cause))` 输出带 `Error: ` 前缀的原始异常文本，未使用官方 `settings.hooks.trust.error`（`无法将 Hook 设为可信`）与 `settings.hooks.trust.overridden`（`另一个配置层覆盖了这些 Hook 设置，必须先修改该层配置，批准才能生效`）分级文案。
   - 插件来源行未读取已安装插件元数据（显示名与图标），抽屉标题无法点击跳转到插件详情页（官方 `136096#ee` `titleHref`）。
   - 项目来源行未使用工作区显示名（官方 `projectRootLabels`）。
   - 显式刷新成功后仅显示行内 `<p>` 文本，未触发全局 Toast（官方 `T.get(u.Id).success("钩子已刷新")`）且未通知 Composer 刷新缓存。

---

## 2. 官方 `26.1120.6357.0` 完整源码锚点、视觉 Token 与准确中文文案

### 2.1 官方 Webview Chunk 与 `app.asar` 主进程模块映射

| 来源路径 | SHA-256（大小） | 模块 / 符号锚点 | 职责与核心行为 |
|---|---|---|---|
| `webview/assets/async/136096.945ae8d7dd.js` | `e61e933f...74c2` (55,994 B) | `VwOf` (`eA`/`eu`/`ee`/`en`/`el`/`er`/`ep`/`ex`/`ej`/`ev`/`ey`)、`EABa`、`vNmV`、`AN2V`、`FetT`、`InQ8`、`l2Mm`、`gSn1`、`LKmH`、`ZYH5`、`uHKT` | **设置 → 编码 → 钩子完整页面**：无门控（`259101` `visible: !0`）；支持 URL 查询参数 `?hostId&source&projectRoot&pluginId` 深链预选抽屉；4 组来源分区（`来自配置`、`来自插件`、`来自项目配置文件`、`其他来源`）；插件展示真实插件名/图标并支持抽屉标题直达插件详情；事件手风琴、折叠行内 `信任` 按钮 + `focusableWhenDisabled` 32×20 开关、本地 `openWorkspaceFile`、折叠式加载问题区、`全部信任` 安全横幅；刷新成功弹 Toast 并广播失效 |
| `webview/assets/async/49792.d8d33ace73.js` | `c54f3a0f...02b8` (8,835,129 B) | `oiUH` (`I4`/`gO`/`Ti`/`vh`, offset `7923988..7926000`)；通知分发 `hook/started` & `hook/completed`（offset `1450690`, `1458930`） | `I4` 查询 `hooks/list { cwds }`（5 分钟 staleTime，mount 时 refetch）；`gO` 变更发 `config/batchWrite` 写 `hooks.state.${JSON.stringify(key)}.enabled` / `.trusted_hash`（`mergeStrategy: "upsert"`, `reloadUserConfig: true`），`status === "okOverridden"` 抛 `HookStateOverriddenError`（`Ti`）；收到 `hook/started`/`hook/completed` 时写入并按 `run.id` 原地更新 `turn.hookRuns` |
| `webview/assets/async/383534.b917b415e1.js` | `02003638...0d1d` (6,712 B) | `W3Gk` (`ComposerHookReview`) | **Composer 钩子审查图标按钮**：查询当前会话/工作区 `cwd` 的 `hooks/list`，筛选 `enabled && !isManaged && (untrusted \|\| modified) && entry.cwd === cwd`，按 `key` 去重；数量 > 0 时渲染 `size="composer"` 透明钩子按钮 + 右上角 `size-1.5 bg-yellow` 黄点 + Tooltip `审查钩子 · N 个待批准`；点击懒加载打开 `HookReviewDialog` |
| `webview/assets/async/154206.4cf5ea3f9d.js` | `a0e253f1...7847` (26,378 B) | `XrsZ` (`HookReviewDialog`) | **Composer 审查钩子弹窗**：列出待审阅钩子复选卡片（含 `新建` / `已修改` 徽标 + 可展开详情 `EABa.c` 含 `来源` 字段）；底部左栏提示 `你可以稍后在<settings>设置</settings>中更改此选项`（点击跳 `hooks-settings`），右栏 `以后再说` / `允许所选项` / `全部允许`；复用 `oiUH.gO` 写入 `trusted_hash` 并处理 `okOverridden` |
| `webview/assets/async/761057.71d417d957.js` | `4b60aa59...8cb` (125,194 B) | `hookRuns` 统计聚合（offset `86867`） | 遍历非 `running` 的 `turn.hookRuns`，产出 `{ count, blockedCount, blockedMessages, blockedSources, errorCount, entries, feedbackMessages, runs }`；收集 `userPromptSubmit` 的 `blocked` 来源/反馈消息与 `stop` 的 `feedback` 消息 |
| `webview/assets/async/407859.bb57f12697.js` | `36527b93...be60` (556,397 B) | `CohC` (`Y`, offset `211399`)、`nr`（offset `254901`）、用户消息渲染（offset `399882..401200`） | 1) 助手消息更多操作菜单项 `钩子统计信息` 与独立 `CohC.Y` 按钮（有 `blockedCount > 0 \|\| errorCount > 0` 时图标标 `text-warning`）；<br>2) 用户消息 `deliveryStatus === "not-sent"` 渲染可点击链接 `Hook 已阻止此消息`（带 `blockedSources` 深链跳 `hooks-settings`）；`hookFeedback === true` 渲染 `钩子反馈` 链接 |
| `webview/assets/async/959760.f479edd2aa.js` | `86256a47...bdd5` (15,179 B) | `a2zf` (`HookStatsDialogContent`) | **钩子统计信息弹窗**：顶部 3 项统计（`运行次数` / `已阻止` / `未成功`），下方 `运行记录` `<details>` 可展开列表（状态 `已完成`/`已阻止`/`未成功`/`已停止`、事件名、来源 `管理员`/`用户`/`项目`/`插件`/`会话`/`未知`、`statusMessage` 与分级输出条目 `消息`/`反馈`/`错误`/`停止原因`/`输出`） |
| `webview/assets/async/234284.8181e77932.js`、`209592.2f558565f3.js` | — | `openHooks` / `reviewHooks` / `manageHooks` | 外部导入（Claude Code / Cursor）历史与完成后引导：导入 `HOOKS` 时显示「管理导入的钩子」+ `[打开钩子设置]` 按钮，点击直达 `/settings/hooks-settings` |
| `webview/assets/async/259101.a3c6bc9067.js`、`468418.3491a7e111.js`、`905476.2fc02d3acb.js` | — | 设置导航与搜索索引 | `hooks-settings` 位于 `编码` 分组首位（`codexLocal`），`visible: true` 无额外 Statsig 门控；搜索索引按实际可见来源动态注册 `hooks-from-config`/`plugins`/`projects`/`other-sources` |
| `app.asar:.vite/build/app-server-host.js`、`early-bootstrap-916-47f4a741fd176386.js` | — | 通知白名单 & 路由映射 | Electron 主进程**无任何私有 hooks 写入/CRUD IPC**；仅透传 `hooks/list`、`hook/started`、`hook/completed`、管理 `open-file` 变更监听，并将外部 `hooks` 路由映射到 `hooks-settings` |

### 2.2 官方视觉与布局样式 Token（对照 `136096` + `111385#ZEx5,AWNZ` + `.ref/parity/16/hooks-settings-26.1120/source-manifest.json`）

| 区域 / 控件 | 官方样式规格 | 本项目现状与校准点 |
|---|---|---|
| 设置页容器与卡片（`ZEx5`） | 在 `[data-settings-panel]` 内为透明扁平列表 + 底部 1px 分隔线；**在 Modal 抽屉内（非 `[data-settings-panel]`）为 `rounded-2xl`（`16px`）+ `1px solid border-default` 卡片** | **需校准**：`HooksSettings.css:144-149` 的 `.hooks-card` 把弹窗抽屉内的 `.hooks-event-groups` 也设成 `border: 0; border-radius: 0`，应仅对设置主面扁平化、保留弹窗内事件组 `16px` 圆角边框 |
| 抽屉弹窗尺寸 | `size="xwide"`（`680px` 宽），`rounded-[24px]`，`max-h-[min(680px, calc(100dvh / var(--codex-window-zoom) - 4rem))]` | 已基本对齐（`HooksSettings.css:316-332`） |
| 开关控件（`32×20`） | 轨道 `32×20px`，圆钮 `16px`，开启态 `var(--accent-blue)`；受管或未信任时 `focusableWhenDisabled: true`（键盘可聚焦并显示 Tooltip） | 已对齐（`HooksSettings.tsx:195-199`） |
| 警示色与窄窗断点 | 浅色 `#923b0f` / 深色 `#e25507`；`max-[30rem]`（480px）隐藏来源行注意文字仅留图标、警告横幅堆叠 | 已对齐（`HooksSettings.css:1-19, 729-764`） |
| Composer 审查按钮（`383534`） | 透明幽灵圆形/方形 `size="composer"` 图标按钮，含 20×20 钩子矢量（`mggv`）+ 右上角 `6px` 黄色圆点（`size-1.5 rounded-full bg-yellow`） | **缺失，需新增** |
| 助手消息统计图标（`407859#CohC`） | 透明小图标按钮，正常态 `text-tertiary`，有阻止或失败时变 `text-warning`；并在消息操作区可直达 `钩子统计信息` 弹窗 | **缺失，需新增** |

### 2.3 官方 `zh-CN` 完整词条对照表（提取自 `zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`）

| 表面 | 官方 Key | 官方 `zh-CN` 准确文案 | 本项目现状 |
|---|---|---|---|
| 设置导航/标题 | `settings.nav.hooks-settings` / `settings.section.hooks-settings` | `钩子` | 已对齐 |
| 设置副标题 | `settings.hooks.subtitle` | `通过配置和已启用的插件管理生命周期钩子。<a>了解更多</a>` | 已对齐 |
| 加载/空/错/刷新 | `settings.hooks.loading.label` / `emptyHooks.label` / `emptyHooks.description` / `loadError.label` / `refresh` / `refresh.success` | `正在加载钩子…` / `未找到钩子` / `已配置的钩子将显示在此处` / `无法加载钩子` / `重新加载钩子` / `钩子已刷新` | 文本已对齐；刷新反馈缺全局 Toast |
| 来源分区与标签 | `settings.hooks.source.{globalConfig,plugins,projects,otherSources,userConfig,adminConfig,projectConfig,plugin,unknownPlugin,sessionFlags,unknown,sharedProjects,hookCount}` | `来自配置` / `来自插件` / `来自项目配置文件` / `其他来源` / `用户配置` / `管理员配置` / `项目配置` / `插件` / `未知插件` / `会话标记` / `未知来源` / `所有项目` / `{count} 个钩子` | 文本已对齐；缺真实插件名与项目名 |
| 注意摘要与问题 | `settings.hooks.summary.{issueCounts,reviewCounts}` / `issues.{summary,error}` | `{issueCount} 个问题` / `{needsReview} 项待审核` / `此源有 {count} 个钩子加载问题` / `{path}：{message}` | 已对齐 |
| 信任横幅与错误 | `settings.hooks.review.summary` / `trustAll` / `trust.error` / `trust.overridden` | `Hook 在沙盒外运行，可能存在安全风险` / `全部信任` / `无法将 Hook 设为可信` / `另一个配置层覆盖了这些 Hook 设置，必须先修改该层配置，批准才能生效` | `trust.error` 未按官方文案渲染（现直接打原始 Error 字符串） |
| 14 个生命周期事件及说明 | `settings.hooks.event.{preModelRequest,postModelRequest,preToolUse,permissionRequest,postToolUse,preCompact,postCompact,sessionStart,sessionEnd,userPromptSubmit,subagentStart,subagentStop,stop,interrupt}` 及 `.description` | 全部 14 项含 `会话结束`、`子智能体启动`、`子智能体停止`、`中断` 及对应中文描述 | 已对齐 |
| 行内动作与详情字段 | `settings.hooks.event.{trust,untrustedReviewReason,changedReviewReason,disabledUntilTrustedTooltip,managedTooltip,openConfigFile,source,hookType,handler,promptHandler,agentHandler,command,server,tool,matcher,timeout,numberedHookTitle,fallbackHookTitle}` | `信任` / `新钩子` / `钩子自上次标记为可信后已更改` / `钩子在标记为可信之前保持禁用` / `受管理的钩子始终处于开启状态` / `打开配置文件` / `来源` / `Hook 类型` / `处理程序` / `提示` / `智能体` / `命令` / `MCP 服务器` / `工具` / `匹配器` / `超时` / `{index} - {statusMessage}` / `钩子 {index}` | 设置抽屉已对齐；`来源` 行需供 `HookReviewDialog` 复用 |
| **Composer 审查弹窗** | `composer.hooks.review.{label,tooltip,title,new,changed,details,project,notNow,allow,allowAll,error,overridden,persistenceLink}` | `审查钩子` / `审查钩子 · {count} 个待批准` / `审查钩子` / `新建` / `已修改` / `详情` / `当前项目` / `以后再说` / `允许所选项` / `全部允许` / `未能允许使用钩子` / `另一个配置层覆盖了这些钩子设置，必须先修改该配置层，批准才能生效` / `你可以稍后在<settings>设置</settings>中更改此选项` | **全部缺失，需新增** |
| **助手消息钩子统计** | `assistantMessage.hookStats.{dialogLabel,dialogTitle,loading,loadFailed,totalRuns,blockedRuns,failedRuns,history,runStatus,source,outputKind,noOutput}` | `钩子统计信息` / `钩子统计信息` / `正在加载钩子统计信息…` / `无法加载钩子统计信息` / `运行次数` / `已阻止` / `未成功` / `运行记录` / `{已完成\|已阻止\|未成功\|已停止\|未知}` / `{管理员\|用户\|项目\|插件\|会话\|未知}` / `{消息\|反馈\|错误\|停止原因\|输出}` / `{钩子未提供原因\|钩子未提供错误详情\|钩子未提供停止原因}` | **全部缺失，需新增** |
| **用户消息拦截/反馈** | `codex.userMessage.hookBlocked` / `codex.userMessage.hookFeedback` | `Hook 已阻止此消息` / `钩子反馈` | **全部缺失，需新增** |
| **外部导入钩子引导** | `settings.import.history.details.{reviewHooks,openHooks}` / `settings.import.history.manageHooks` / `externalAgentImport.setupDialog.hooks.{label,description.v3}` | `管理导入的钩子` / `打开钩子设置` / `在 Hooks 设置中管理已导入的钩子` / `导入的钩子` / `在允许运行前审核导入的钩子` | **全部缺失，需新增** |

---

## 3. 已验证的 `codex-cli 0.165.0` / `app-server` 真实协议与配置规范

以下全部事实均于 2026-12-01 通过 `codex app-server generate-json-schema`、`codex features list` 与 9 组隔离临时 `CODEX_HOME` 真实运行探针验证：

### 3.1 协议方法清单（完整穷举，绝无虚构）

| 类别 | 方法 / 类型 | 实测契约 |
|---|---|---|
| Feature Flag | `features.hooks` | `codex features list`：`hooks` 为 `stable`，默认 **`true`**（不存在 `codex_hooks`；旧 `plugin_hooks` 为 `removed / false`）。若用户在 `config.toml` 中显式设置 `[features] hooks = false`，`hooks/list` 会返回空数组 `[]` 且无警告。 |
| ClientRequest（唯一） | `hooks/list` | 入参：`{ cwds?: string[] }`（为空数组时 `app-server` 回退其当前会话 `cwd`，**仍会返回用户/管理员/插件钩子**）。<br>出参：`{ data: Array<{ cwd: string; hooks: HookMetadata[]; warnings: string[]; errors: Array<{ path: string; message: string }> }> }`。 |
| 状态写入（经 `config/batchWrite`） | `config/batchWrite` | 写入用户层 `config.toml`：`keyPath = "hooks.state." + JSON.stringify(hook.key) + (".enabled" \| ".trusted_hash")`，`mergeStrategy: "upsert"`，`reloadUserConfig: true`。即使 `config.toml` 尚未在磁盘创建，`config/read { includeLayers: true }` 仍返回合法 `user` 层 `file` 与 `version` 哈希，且 `config/batchWrite` 会自动创建并持久化。若被更高优先级配置层覆盖，返回 `status: "okOverridden"`。 |
| ServerNotification #1 | `hook/started` | `{ threadId: string, turnId: string \| null, run: HookRunSummary }` |
| ServerNotification #2 | `hook/completed` | `{ threadId: string, turnId: string \| null, run: HookRunSummary }`（`status` 为 `"running" \| "completed" \| "failed" \| "blocked" \| "stopped"`，`entries` 为 `{ kind: "warning" \| "stop" \| "feedback" \| "context" \| "error", text: string }[]`，`scope` 为 `"thread" \| "turn"`，`executionMode` 为 `"sync" \| "async"`） |
| ThreadItem 变体 | `HookPromptThreadItem` | `{ type: "hookPrompt", id: string, fragments: Array<{ hookRunId: string, text: string }> }`（**无 `hookName` 字段**！） |

### 3.2 `hooks.json` 与 `config.toml` 真实发现规则（实测验证）

1. **支持的定义来源**：
   - 用户 JSON：`$CODEX_HOME/hooks.json`（`source: "user"`）
   - 用户 TOML：`$CODEX_HOME/config.toml` 的 `[hooks]` 表（如 `[[hooks.PreToolUse]]`，`source: "user"`）
   - 项目 JSON：`<cwd>/.codex/hooks.json`（`source: "project"`）——**仅当 `<cwd>` 在 `config.toml` `[projects."<cwd>"]` 中具有 `trust_level = "trusted"` 时才被 `hooks/list` 发现**（与是否存在 `.git` 目录无关；未信任项目静默返回空数组！）
   - 已启用插件内声明的 `hooks.json`（`source: "plugin"`，`pluginId: "<name>@<marketplace>"`）
   - 组织托管层（`system` / `mdm` / `cloudRequirements` / `cloudManagedConfig` / `legacyManagedConfigFile` / `legacyManagedConfigMdm` → 归并到 `admin`，`isManaged: true`，`trustStatus: "managed"`）
2. **`hooks.json` 顶层与处理器 Schema（`codex-cli 0.165.0` 实测）**：
   ```json
   {
     "hooks": {
       "PreToolUse": [
         {
           "matcher": "Bash",
           "hooks": [
             {
               "type": "command",
               "command": "echo check",
               "commandWindows": "powershell -NoProfile -Command \"Write-Output check\"",
               "timeout": 30,
               "async": false,
               "statusMessage": "运行前校验"
             }
           ]
         }
       ],
       "PostToolUse": [],
       "UserPromptSubmit": [],
       "SessionStart": [],
       "SessionEnd": [],
       "Stop": [],
       "PreModelRequest": [],
       "PostModelRequest": [],
       "PermissionRequest": [],
       "PreCompact": [],
       "PostCompact": [],
       "SubagentStart": [],
       "SubagentStop": [],
       "Interrupt": []
     }
   }
   ```
   - 处理器 `type`：
     - `"command"`：完全支持（`command` 必填，可选 `commandWindows`、`timeout` 秒、`async` 布尔、`statusMessage`、`additionalContextLimit`）。
     - `"mcp_tool"`：完全支持（返回 `handlerType: "mcpTool"`，含 `server`、`tool`）。
     - `"prompt"` / `"agent"`：`codex-cli 0.165.0` 解析后会跳过并产生 `warnings`（`"skipping prompt/agent hook ...: not supported yet"`）；UI 仅按官方协议展示元数据（绝不回显原始 `prompt` 内容）。
   - JSON 语法损坏时，`hooks/list` 不抛 RPC 异常，而是把解析错误写入对应组的 `warnings` 数组（交由 `其他来源 → 未知来源` 诊断抽屉展示）。

---

## 4. 差距矩阵（官方 `26.1120.6357.0` vs 本项目现状）

| 编号 | 维度 | 官方 `26.1120.6357.0` 行为 | 本项目当前实现 | 严重度 | 根因定位 |
|---|---|---|---|---|---|
| **G1** | Composer 未信任钩子审查入口与弹窗 | `383534#W3Gk` 在输入框底部亮起带黄点钩子图标按钮（`审查钩子 · N 个待批准`）；`154206#XrsZ` 弹出 `HookReviewDialog`（勾选/全部允许/展开详情/跳设置） | **完全缺失** | **P0** | `ComposerBox.tsx` / `App.tsx` 未接入 |
| **G2** | 实时 `hook/started` / `hook/completed` 与助手消息「钩子统计信息」弹窗 | `49792` 归并 `turn.hookRuns` → `761057` 汇总统计 → `407859#CohC,nr` 消息操作区触发 → `959760#a2zf` 展示运行次数/阻止/失败及可展开运行记录 | **完全缺失**（`hooksClient.ts:420` `subscribeHookEvents` 未被任何地方调用；`App.tsx` 丢弃通知） | **P0** | `src/types.ts`、`src/App.tsx` |
| **G3** | 用户消息 `hookBlocked` / `hookFeedback` 与 `hookPrompt` 渲染 | `407859` 展示可点击跳设置的 `Hook 已阻止此消息`、`钩子反馈`；`HookPromptThreadItem` 展示真实 `fragments[].text` | 无 `hookBlocked`/`hookFeedback`；`App.tsx:9439` 错读不存在的 `evt.hookName` | **P0** | `src/App.tsx:9439` |
| **G4** | 空工作区 / 空 `workspaceRoots` 导致用户和插件钩子无法加载 | 有项目根时传全量 `cwds`；协议本身支持 `cwds: []` 读取用户/管理员/插件层 | `HooksSettings.tsx:43` `[] ?? [activeWorkspaceRoot]` 吞掉 `activeWorkspaceRoot`；`73-74,119` 空 `cwds` 直接跳过 `listHooks` 且禁用刷新 | **P0** | `src/components/HooksSettings.tsx:43,73-74,119` |
| **G5** | Windows 项目 `cwd` 大小写/斜杠过滤风险 | 匹配注册项目根 | `HooksSettings.tsx:90` `cwds.includes(entry.cwd)` 区分大小写与 `/` `\` | **P1** | `src/components/HooksSettings.tsx:90` |
| **G6** | 跨表面深链（插件详情 / 导入历史 / Composer / 阻断消息 → 直接展开对应来源抽屉） | `136096#AN2V` 支持 `?source&projectRoot&pluginId`；`234284` 导入 `HOOKS` 后提供「打开钩子设置」 | `HooksSettings` 无 `initialSelection` 路由；`ImportSettings.tsx` 无「打开钩子设置」入口；`PluginDirectoryIncluded.tsx` 不能携带 `pluginId` | **P1** | `HooksSettings.tsx`、`SettingsView.tsx`、`PluginDirectoryIncluded.tsx`、`ImportSettings.tsx` |
| **G7** | 设置页插件名称/图标/跳转、项目显示名、抽屉卡片边框、错误文案与 Toast 广播 | 插件显示真实名+Logo+抽屉标题直达插件详情；项目用显示名；抽屉事件组有 16px 圆角边框；错误用 `settings.hooks.trust.error`/`overridden`；刷新弹 Toast 并广播同步 | 仅截断 `pluginId`、通用插头图标、无跳转；项目只取路径末段；`.hooks-card` 抹平抽屉事件组边框；错误直出 `Error:` 原文；无 Toast/跨面同步 | **P1** | `HooksSettings.tsx`、`HooksSettings.css`、`hookState.ts` |
| **G8** | 空态零操作体验 & 隐藏失效诊断（`hooks = false` / 项目未信任 / 空 `hooks.json`） | 官方 `26.1120` 仅展示 `未找到钩子 / 已配置的钩子将显示在此处`（依赖手工编辑 `hooks.json` 或从 Claude Code 导入） | 同样为空态死胡同，且不提示 `features.hooks = false` 或当前项目未信任导致 `.codex/hooks.json` 被忽略；无法一键打开/编辑 `~/.codex/hooks.json` 或创建第一条钩子 | **P1（体验增强，须明确区分于官方 26.1120 严格视觉基线）** | 见第 5 节与第 8 节 |

---

## 5. 目标 Rust IPC + 前端 UI / 状态架构契约

> **设计原则**：
> 1. **官方 `26.1120.6357.0` 完整 4 表面 1:1 闭环**（Track B + Track C）全部严格走真实 `codex app-server` 协议（`hooks/list`、`config/batchWrite`、`hook/started`、`hook/completed`、`HookPromptThreadItem`）。
> 2. **真实文件落盘的本地钩子配置能力**（Track A + Track B 可选/轻量入口）：所有对 `hooks.json` 的读取、初始化、新增/删除均直接操作真实磁盘上的 `$CODEX_HOME/hooks.json` 或 `<trusted-project>/.codex/hooks.json`，**绝不伪造内存假数据、绝不绕过 `codex` 信任审批（写入后必须回读 `hooks/list` 并通过真实 `trusted_hash` 审批生效）**。

### 5.1 Rust 宿主 IPC 契约（Track A — 新增 `src-tauri/src/hooks_config.rs` + 注册至 `src-tauri/src/lib.rs`）

为解决「空态无文件可开、无法确认 `hooks.json` 路径/状态、用户想直接在桌面端配置或快速创建钩子」的真实痛点，提供纯本地磁盘 + 真实 `config.toml` 只读诊断的最小命令集：

1. **`hooks_workspace_diagnostics(active_workspace_root: Option<String>) -> Result<HooksConfigDiagnostics, String>`**：
   - 返回结构（camelCase JSON）：
     ```ts
     export interface HooksConfigDiagnostics {
       userHooksPath: string;            // <CODEX_HOME>\hooks.json 真实绝对路径
       userHooksExists: boolean;
       projectHooksPath: string | null;  // <active_workspace_root>\.codex\hooks.json（仅有效目录时）
       projectHooksExists: boolean;
       projectTrusted: boolean | null;   // 解析 <CODEX_HOME>\config.toml [projects."..."].trust_level == "trusted"（Windows 规范化比较）
       hooksFeatureDisabled: boolean;    // 仅当 config.toml 显式写 [features] hooks = false 时为 true
     }
     ```
   - 纯只读、零副作用，不读取任何密钥或凭据字段。
2. **`hooks_open_config_file(scope: "user" | "project", cwd?: string, create_if_missing?: boolean) -> Result<String, String>`**：
   - 路径校验：`scope == "user"` 固定目标 `$CODEX_HOME/hooks.json`；`scope == "project"` 校验 `cwd` 为已存在目录且目标固定为 `<cwd>/.codex/hooks.json`（禁止任意路径穿越）。
   - 若目标文件不存在且 `create_if_missing == true`：创建父目录并原子写入标准模板 `{\n  "hooks": {}\n}\n`（绝不覆盖已有非空文件）。
   - 复用现有 `desktop_open::open_external(&state.desktop_state, &path)` 打开文件，并返回实际打开的绝对路径。
3. **`hooks_add_command_hook(input: AddCommandHookInput) -> Result<HooksConfigWriteResult, String>`**（可选真实文件落盘向导，供用户无需手写 JSON 即可添加第一条真实 `command` 钩子）：
   - 入参：`{ scope: "user" | "project", cwd?: string, eventName: PascalCaseEventName, matcher?: string | null, command: string, statusMessage?: string | null, timeoutSec?: number | null, asyncRun?: boolean }`。
   - 严格校验 `eventName` 属于官方 14 种事件枚举（`PreToolUse`、`PostToolUse`、`UserPromptSubmit`、`SessionStart`、`SessionEnd`、`Stop`、`PreModelRequest`、`PostModelRequest`、`PermissionRequest`、`PreCompact`、`PostCompact`、`SubagentStart`、`SubagentStop`、`Interrupt`）、`command.trim()` 非空、`timeoutSec` 为正整数（可选）。
   - 读取现有 `hooks.json`（不存在则初始化 `{ "hooks": {} }`；若原 JSON 语法损坏或顶层非对象则**明确报错拒绝覆盖**，保护用户原文件！）；仅在 `hooks[eventName]` 数组追加一个匹配器分组 `{ matcher?, hooks: [{ type: "command", command, statusMessage?, timeout?, async? }] }`，原子写回（临时文件 + rename）。
   - **安全不变量**：绝不自动写 `trusted_hash`！写完后前端必须重调 `hooks/list` 读回真实新钩子（此时 `trustStatus === "untrusted"`），由用户在标准抽屉或 Composer 审查弹窗中手动点击「信任」完成审批。
4. **`hooks_remove_hook_by_key(source_path: string, key: string) -> Result<(), String>`**（仅用于用户明确删除自己配置的 `hooks.json` 条目，暂列为可选扩展；若目标文件是 `config.toml` 或插件/托管文件则明确拒绝）：
   - 解析官方 `key` 格式 `<sourcePath>:<snake_event>:<group_index>:<hook_index>`，核验目标路径必须是 `$CODEX_HOME/hooks.json` 或受控项目 `.codex/hooks.json`，安全移除对应索引并清理空分组，原子写回。

### 5.2 前端设置页与跨页面深链契约（Track B）

1. **修复根路径与空 `cwds` 查询（`src/components/HooksSettings.tsx` + `src/hooksSettingsModel.ts`）**：
   - `cwds` 解析改为：
     ```ts
     const registeredRoots = (workspaceRoots && workspaceRoots.length > 0)
       ? workspaceRoots
       : (activeWorkspaceRoot ? [activeWorkspaceRoot] : []);
     ```
   - **关键修复**：即使 `registeredRoots.length === 0`，仍调用 `listHooks([])` 读取用户层（`~/.codex/hooks.json`、`config.toml [hooks]`）、管理员层与已启用插件层钩子；仅对 `source === "project"` 条目采用 **Windows 规范化路径集合比较**（统一 `/`→`\`、去尾斜杠、Windows 下不区分大小写）过滤为属于 `registeredRoots` 的项目，从而既不丢用户/插件钩子，也不泄露无关默认进程目录的项目钩子！
   - 刷新按钮仅在 `busy` 时禁用（不再因无工作区而永久禁用）。
   - 同步更新 `scripts/verify-hooks-settings-b-ui.mjs` 的 `HB-UI05` 断言（保留「拒绝非注册工作区的 `project` 来源」，同时明确验证空工作区仍可读取 `user`/`plugin`/`admin` 来源且刷新按钮可用）。
2. **完整对齐官方 `136096.945ae8d7dd.js` 能力**：
   - **深链预选（`initialSelection`）**：`HooksSettings` 接受可选 `initialSelection?: HookSourceSelection | null`（`{ source: HookSourceId; projectRoot?: string; pluginId?: string | null }`）及 `onConsumeInitialSelection?: () => void`，当列表加载完毕且命中该来源时自动打开对应抽屉！
   - **插件元数据与标题直达**：接受可选 `installedPlugins?: Array<{ id: string; displayName: string; logoPath?: string | null; logoDarkPath?: string | null }>` 与 `onOpenPluginDetail?: (pluginId: string) => void`，在来源行与抽屉头部渲染真实插件名/图标，并使插件抽屉标题成为可点击跳转按钮（对齐官方 `titleHref`）。
   - **项目显示名**：接受可选 `projectRootLabels?: Record<string, string>`（由 `App.tsx` 从 `environmentProjects` / `workspaces` 生成），来源行与抽屉标题优先显示友好名称。
   - **错误文案与 Toast 广播**：
     - `src/hookState.ts` 导出具名错误类 `HookStateOverriddenError`（匹配官方 `oiUH.Ti`），`HooksSettings` 在 `okOverridden` 时精确展示 `另一个配置层覆盖了这些 Hook 设置，必须先修改该层配置，批准才能生效`，常规信任失败展示 `无法将 Hook 设为可信` + 详情。
     - 显式刷新成功后调用 `onNotify?.("钩子已刷新", "success")` 并派发跨表面刷新事件 `window.dispatchEvent(new CustomEvent("codex:hooks-changed"))`（写信任/开关成功后同样派发），让 Composer 审查徽标立即同步更新！
   - **抽屉内事件组边框校准（`HooksSettings.css`）**：给 `.hooks-source-drawer .hooks-event-groups` 恢复 `border: 1px solid var(--border-default); border-radius: 16px; overflow: hidden; background: var(--bg-primary);`，与官方 `136096` 弹窗卡片视觉一致。
3. **解决「空态无从下手」的真实引导与配置入口（兼顾官方基线与可用性）**：
   - 标题行右侧 `[刷新]` 旁提供紧凑次级按钮 **`打开 hooks.json`**（调用 `hooks_open_config_file("user", undefined, true)`）与 **`新建钩子`**（打开轻量级真实落盘弹窗：选择作用域 `用户配置 (~/.codex/hooks.json)` / `当前项目 (.codex/hooks.json)`、生命周期事件、可选匹配器、Shell 命令、状态说明、超时秒数 → 调 `hooks_add_command_hook` 真实写入磁盘 → 立即 `listHooks` 刷新并引导用户点击「信任」）。
   - **空态诊断提示**（仅在检测到真实阻塞条件时诚实展示，绝不造假）：
     - 若 `diagnostics.hooksFeatureDisabled === true`：显示警示条「当前 `config.toml` 已将 `[features] hooks` 设为 `false`，所有钩子处于停用状态。」并提供一键打开 `config.toml` 或启用说明。
     - 若 `diagnostics.projectHooksExists && diagnostics.projectTrusted === false`：显示提示条「检测到当前项目存在 `.codex/hooks.json`，但该项目尚未标记为可信项目，Codex 不会加载其项目钩子。」
     - 空态卡片保留官方标题与副标题（`未找到钩子` / `已配置的钩子将显示在此处`），在其下方提供真实可操作按钮组：`新建钩子`、`打开 hooks.json`、`从 Claude Code 导入`（跳 `import` 分区）。
   - **跨分区入口补齐**：
     - `src/components/ImportSettings.tsx`：新增可选 `onOpenHooksSettings?: () => void`；当导入报告 `successes` 中包含 `itemType === "HOOKS"` 时，在导入历史卡片内渲染官方文案行「管理导入的钩子」+ `[打开钩子设置]` 按钮（对齐 `234284`）。
     - `src/components/PluginDirectoryIncluded.tsx` & `SettingsView.tsx` & `SkillsMcpView.tsx`：将 `onOpenHooksSettings` 升级支持传 `pluginId`（向后兼容无参调用），点击某插件的「在设置中管理」直接跳转 `hooks-settings` 并打开该插件抽屉！

### 5.3 Composer 审查与对话运行统计契约（Track C）

1. **纯状态与归并模块（新增 `src/hooksRuntime.ts`）**：
   - `upsertTurnHookRun(runs: TurnHookRunRecord[], incoming: HookRunSummary): TurnHookRunRecord[]`：严格按官方 `49792`（offset `1458930`）合并规则：
     - 优先查找 `r.run.id === incoming.id && r.run.status === "running"` 原地更新；
     - 其次若 `incoming.completedAt != null`，查找同 `id` 且同 `completedAt` 原地幂等更新；
     - 否则追加，若同 `id` 已存在 N 条则生成展示键 `${incoming.id}:${N}`。
   - `computeTurnHookStats(runs: TurnHookRunRecord[] | undefined): TurnHookStats | null`：严格按官方 `761057`（offset `86867`）计算：
     - 跳过 `status === "running"`；若最终无已完成记录返回 `null`；
     - 提取 `entries`（保留 `error`/`feedback`/`stop`/`warning`）、统计 `count`、`blockedCount`、`errorCount`、`blockedMessages`（`userPromptSubmit` + `blocked` 的非空 `feedback` 文本）、`blockedSources`、`feedbackMessages`（`stop` 事件的 `feedback` 文本与来源）、`runs`。
   - `resolveHookSourceDeepLink(sources: string[], cwd?: string | null)`：严格对齐官方 `407859#n0` + `vNmV.LX`，若来源归并后唯一则生成直达该来源的 `HookSourceSelection`，否则跳总览。
   - `formatHookPromptItemText(item: TurnItem): string`：正确读取 `HookPromptThreadItem.fragments`（`fragments.map(f => f.text.trim()).filter(Boolean).join("\n")`），不再读不存在的 `evt.hookName`！
2. **Composer 未信任钩子审查组件（新增 `src/components/ComposerHookReview.tsx` + `.css`）**：
   - 严格对齐官方 `383534#W3Gk` + `154206#XrsZ`：
     - 挂载在 `ComposerBox.tsx` 底部右侧操作区（位于模型选择器前、非云端/非 ChatGPT 远端模式），监听 `activeWorkspace?.path`、连接代次与 `codex:hooks-changed` 自定义事件调用 `listHooks([cwd])`。
     - 过滤 `hook.enabled && !hook.isManaged && (hook.trustStatus === "untrusted" || hook.trustStatus === "modified")`，按 `hook.id` 去重。
     - 数量为 0 且弹窗未打开时返回 `null`（零视觉噪音）；数量 > 0 时渲染带官方钩子图标 + 黄色小圆点的按钮，Tooltip `审查钩子 · {count} 个待批准`，`aria-label="审查钩子"`。
     - 点击打开 `<dialog>` `HookReviewDialog`：
       - 标题：`审查钩子`
       - 列表：每行含复选框、标题（`{index} - {statusMessage}` 或 `钩子 {index}`）、状态徽标（`已修改` / `新建`）、展开 `详情` 按钮（展示 `来源`、`Hook 类型`、`处理程序`/`命令`/`MCP 服务器`+`工具`、`匹配器`、`超时`）。
       - 错误区：精确区分 `HookStateOverriddenError`（`另一个配置层覆盖了这些钩子设置，必须先修改该配置层，批准才能生效`）与常规错误（`未能允许使用钩子`）。
       - 底栏：左栏 `你可以稍后在设置中更改此选项`（点击调用 `onOpenHooksSettings()` 跳转设置页），右栏 `以后再说`、`允许所选项`（无选中时禁用）、`全部允许`。
       - 提交全部走现有 `writeHookState(cwds, selectedHooks, "trust")` 真实 CAS 写回并派发 `codex:hooks-changed`！
3. **对话消息实时钩子运行与统计弹窗（新增 `src/components/HookStatsDialog.tsx` + `.css`，接线 `src/types.ts` + `src/App.tsx`）**：
   - `src/types.ts`：`TurnData` 新增可选 `hookRuns?: TurnHookRunRecord[]`。
   - `src/App.tsx`：
     - 在 `handleNotification` 中接入 `NOTIFICATION.HOOK_STARTED`（`hook/started`）与 `NOTIFICATION.HOOK_COMPLETED`（`hook/completed`），将规范化后的 `HookRunSummary` 实时归并到对应 `threadId` + `turnId`（若 `turnId == null` 或未找到则绑定当前进行中轮次）的 `turn.hookRuns`！
     - 在 `renderSystemEvent` 中修复 `hookPrompt`：使用 `formatHookPromptItemText(evt)` 展示真实的钩子注入文本摘要（不再硬编码 `evt.hookName || "Hook"`）。
     - 在每轮助手消息底部 `.turn-action-buttons-row`：当 `hookStats = computeTurnHookStats(turn.hookRuns)` 非空时，渲染 `钩子统计信息` 按钮（含钩子图标 + 运行次数；若 `blockedCount > 0 || errorCount > 0` 标警示色），点击打开 `HookStatsDialog`（严格对齐 `959760#a2zf`：3 项统计 `运行次数`/`已阻止`/`未成功` + `运行记录` 可折叠列表 + 状态/来源/输出分级文案 + 无输出兜底文案）。
     - 当 `turn.hookRuns` 存在 `status === "running"` 的活跃钩子时，在运行中指示条展示轻提示（如 `正在运行钩子…`），避免卡住无反馈。
     - 当某轮用户消息关联到 `hookStats?.blockedMessages` 或 `hookStats?.feedbackMessages` 时，展示官方文案标记 `Hook 已阻止此消息`（点击直达 `hooks-settings` 对应来源）或 `钩子反馈`。

---

## 6. 非重叠并行实施轨道与文件归属拆分

拆分为 **3 条严格无重叠文件归属的并行实施轨道**，可零冲突同时开发：

| 轨道 | 职责 | 独占文件归属（严格不重叠） | 跨轨道接口依赖 |
|---|---|---|---|
| **Track A：`hooks-rust`** | 实现真实磁盘 `hooks.json` 诊断/打开初始化/新增命令钩子 IPC 与完整 Rust 单测（含隔离临时 `CODEX_HOME` 与项目目录信任判断测试） | `src-tauri/src/hooks_config.rs`（新建）<br>`src-tauri/src/lib.rs`（仅注册新模块与 3 个 `tauri::command`） | 无（独立先行/并行） |
| **Track B：`hooks-settings-ui`** | 修复 `HooksSettings` 空 `cwds`/Windows 路径/弹窗边框/错误分级/Toast 广播/插件名图标跳链/项目显示名/深链预选；接入真实 `打开 hooks.json` + `新建钩子` 表单 + 诊断提示；补齐 `ImportSettings` 与 `PluginDirectoryIncluded` 深链；更新设置页单测 | `src/hookState.ts`<br>`src/hooksSettingsModel.ts`<br>`src/components/HooksSettings.tsx`<br>`src/components/HooksSettings.css`<br>`src/components/ImportSettings.tsx`<br>`src/components/PluginDirectoryIncluded.tsx`<br>`src/components/SettingsView.tsx`<br>`src/components/SkillsMcpView.tsx`<br>`scripts/verify-hook-state.mjs`<br>`scripts/verify-hooks-settings-b.mjs`<br>`scripts/verify-hooks-settings-b-ui.mjs` | 消费 Track A 的 3 个 Tauri 命令（降级兼容未连接状态）；通过 `window` 事件 `"codex:hooks-changed"` 与 Track C 解耦同步 |
| **Track C：`hooks-runtime-composer`** | 实现 `hooksRuntime.ts`、`ComposerHookReview`（按钮 + `HookReviewDialog`）、`HookStatsDialog`、`App.tsx` 订阅 `hook/started` & `hook/completed`、修复 `hookPrompt` 渲染、用户消息 `hookBlocked`/`hookFeedback` 标记与深链跳转 `SettingsView`；编写完整前端单测 | `src/hooksRuntime.ts`（新建）<br>`src/components/ComposerHookReview.tsx`（新建）<br>`src/components/ComposerHookReview.css`（新建）<br>`src/components/HookStatsDialog.tsx`（新建）<br>`src/components/HookStatsDialog.css`（新建）<br>`src/components/ComposerBox.tsx`<br>`src/types.ts`<br>`src/App.tsx`<br>`scripts/verify-hooks-runtime-ui.mjs`（新建） | 向 `SettingsView` 传入可选 `hooksDeepLink` / `onOpenHooksSettings` / `projectRootLabels` / `installedHookPlugins`（约定好 Props 签名后可并行开发） |

**写死的跨轨道接口约定**：
1. **Track A → Track B（Tauri Command 签名）**：
   - `hooks_workspace_diagnostics(activeWorkspaceRoot: string | null) -> HooksConfigDiagnostics`
   - `hooks_open_config_file(scope: "user" | "project", cwd: string | null, createIfMissing: boolean) -> string`
   - `hooks_add_command_hook(input: { scope: "user" | "project"; cwd?: string | null; eventName: string; matcher?: string | null; command: string; statusMessage?: string | null; timeoutSec?: number | null; asyncRun?: boolean }) -> { path: string }`
2. **Track B ↔ Track C（自定义事件 & `SettingsView` Props）**：
   - 跨面缓存刷新事件：`window.dispatchEvent(new CustomEvent("codex:hooks-changed"))`（任一处写入信任/启停或新增钩子后派发）。
   - `HookSourceSelection`（导出自 `src/hooksSettingsModel.ts`）：
     `export type HookSourceSelection = { source: HookSourceId; projectRoot?: string; pluginId?: string | null };`
   - `SettingsViewProps` 新增全部为可选 Props（向后兼容所有既有测试）：
     - `hooksInitialSelection?: HookSourceSelection | null;`
     - `onClearHooksInitialSelection?: () => void;`
     - `onOpenHooksSettings?: (selection?: HookSourceSelection | null) => void;`（供 `ImportSettings` / `PluginDirectoryIncluded` 复用）
     - `installedPluginsSummary?: Array<{ id: string; displayName: string; logoPath?: string | null; logoDarkPath?: string | null }>;`
   - `HookStateOverriddenError`（导出自 `src/hookState.ts`）：`config/batchWrite` 返回 `okOverridden` 时抛出该类实例，消息保持 `另一个配置层覆盖了这些 Hook 设置，必须先修改该层配置，批准才能生效`（保留现有 `/覆盖/` 断言兼容）。

---

## 7. 回归与真机验收计划

### 7.1 自动化回归矩阵

| 层级 | 命令 / 用例 | 必检断言 |
|---|---|---|
| Rust 单元测试 | `$env:CARGO_TARGET_DIR='C:\Users\lus\.cargo-target\codex-desktop-native-p05'; cargo test --manifest-path src-tauri/Cargo.toml hooks_config` | 1) 隔离 `CODEX_HOME` 下诊断 `hooks.json` 存在/缺失、`features.hooks = false` 检测、Windows 大小写/斜杠不敏感的 `[projects."..."].trust_level = "trusted"` 检测；<br>2) `hooks_open_config_file` 路径越界拒绝、空文件原子模板初始化、绝不覆盖已有内容；<br>3) `hooks_add_command_hook` 合法 14 事件写入/追加保留已有事件与字段、非法事件/空命令/损坏 JSON 拒绝覆写 |
| 前端设置与状态回归 | `node scripts/verify-hook-state.mjs`<br>`node scripts/verify-hooks-settings-b.mjs`<br>`node scripts/verify-hooks-settings-b-ui.mjs`<br>`node scripts/verify-plugin-detail-included.mjs`<br>`node scripts/verify-settings-partitions.mjs` | 1) 空工作区仍能加载用户/插件/管理员钩子，同时拒绝泄露未注册项目目录的 `project` 钩子；<br>2) Windows 盘符大小写/斜杠规范化匹配项目钩子；<br>3) `HookStateOverriddenError` 文案、单条信任、`全部信任`、CAS 冲突回滚、深链自动打开抽屉、插件标题跳链、`ImportSettings` 导入 `HOOKS` 出现「打开钩子设置」 |
| 前端运行期与 Composer 回归 | `node scripts/verify-hooks-runtime-ui.mjs`（新增） | 1) `upsertTurnHookRun` 合并 `started → completed` 与重复 `id` 后缀生成；<br>2) `computeTurnHookStats` 统计运行次数/阻止/失败、`userPromptSubmit` 阻断源、`stop` 反馈消息；<br>3) `formatHookPromptItemText` 正确提取 `fragments[].text`；<br>4) `ComposerHookReview` 过滤 `enabled && !isManaged && needsReview`、0 条隐藏、勾选部分允许/全部允许调用真实 `writeHookState`、跳设置链接与 `okOverridden` 错误展示；<br>5) `HookStatsDialog` 渲染 3 项指标、展开记录与无输出兜底文案 |
| 隔离协议探针 | `node scripts/protocol-verify/verify-hook-state.mjs` | 真实隔离 `codex app-server` 下 `hooks/list` + `config/batchWrite` 启用/禁用/信任/版本冲突拒绝 |
| 类型与构建 | `npx tsc --noEmit`、`npm run build`、`cargo check --manifest-path src-tauri/Cargo.toml`、`pwsh -NoProfile -File scripts/verify-all.ps1 -Fast`、`git diff --check` | 全部退出码 `0` |

### 7.2 真机原生桌面闭环验收（隔离测试 `CODEX_HOME` + 新构 Debug EXE）

1. **P05-T1（空态可操作闭环）**：在全新隔离 `CODEX_HOME` 下打开 `设置 → 编码 → 钩子` → 显示官方空态文案外，可通过「新建钩子」向导新增一条真实 `PreToolUse` 命令钩子（如 `echo codex-hook-smoke`）→ 真实写入 `hooks.json` → 自动刷新出现 `用户配置 · 1 个钩子 · 1 项待审核`；点击「打开 hooks.json」用外部编辑器正常打开真实文件。
2. **P05-T2（Composer 审查闭环）**：切回首页/对话页 → Composer 底部右侧自动亮起带黄点的钩子图标（悬浮提示 `审查钩子 · 1 个待批准`）→ 点击弹出「审查钩子」弹窗 → 展开「详情」核对来源/事件/命令/超时 → 点击「允许所选项」或「全部允许」→ 真实写入 `config.toml` 的 `hooks.state.*.trusted_hash`，黄点徽标消失；切回设置页同步显示已信任且开关开启（冷重启后保持一致）。
3. **P05-T3（诊断与项目信任闭环）**：在未信任项目中放置 `.codex/hooks.json` 或将 `[features] hooks = false` → 设置页清晰显示原因提示而非莫名空屏；信任该项目或恢复 `hooks = true` 刷新后立即展示项目来源分组与抽屉。
4. **P05-T4（实时运行与统计闭环）**：在隔离测试会话中触发一次真实 `UserPromptSubmit` / `PreToolUse` / `Stop` 钩子（或通过确定性通知回放 `hook/started` → `hook/completed`）→ 助手消息操作栏出现 `钩子统计信息` 按钮，点击弹出统计弹窗，准确显示运行次数、已阻止、未成功及可展开运行记录；阻断消息展示 `Hook 已阻止此消息` 并可一键跳回对应钩子来源抽屉。
5. **P05-T5（深浅主题与窄窗布局）**：在浅色/深色主题及 `1280×860` / `640×580` 视口下验收设置页、抽屉（含 16px 事件组边框）、新建钩子弹窗、Composer 审查弹窗与钩子统计弹窗无横向溢出、对比度清晰、Escape/焦点恢复与中文输入法组合态正常。

---

## 8. 诚实范围边界（绝不伪造官方或后端不存在的能力）

1. **`codex-cli 0.165.0` 仅支持 `command` 与 `mcp_tool` 处理器实际执行**：`prompt` 与 `agent` 类型钩子在当前 `codex-cli 0.165.0` 中会被后端跳过并产生 warning；新增钩子向导只提供真实可执行的 `command` 钩子（不提供会立刻被 CLI 跳过报错的假 `prompt`/`agent` 表单）。
2. **`app-server` 无远端 CRUD RPC**：官方 `26.1120.6357.0` 设置页本身无「新建钩子」向导；本项目新增的「打开 `hooks.json` / 新建钩子」属于**基于真实本地 `hooks.json` 磁盘读写 + 真实 `hooks/list` 读回的本地增强**，不适用于远程主机（仅本地模式显示），且绝不自动绕过 Codex 的 `trusted_hash` 审批机制。
3. **项目 `.codex/hooks.json` 必须先信任项目**：这是 `codex-cli` 的安全边界（未在 `config.toml` 标记 `trust_level = "trusted"` 的目录不会被加载），客户端只能诚实提示用户原因，绝不擅自将任意未信任目录写成 `trusted`。
4. **官方当前未内置带钩子的默认插件**：本机已安装的 19 个官方插件均声明 `0` 个钩子；插件钩子来源渲染与深链需在隔离测试插件 fixture 中验证，不伪造内置插件钩子。
5. **`hook/started` / `hook/completed` 历史持久化依赖后端**：实时流式推送的 `turn.hookRuns` 绑定在当前会话轮次内存态中；若 `thread/read` 历史加载不返回 `hookRuns` 数组（当前 `ThreadReadResponse` Schema 仅在 `TurnItem` 中持久化 `hookPrompt`，未在 `Turn` 上持久化完整 `hookRuns` 数组），历史会话仅可靠渲染 `hookPrompt` 条目，不伪造未持久化的历史钩子统计数据。
