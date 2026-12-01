# P09 主界面输入区（Composer Input Area — 首页 & 会话输入框、全部弹层菜单、交互动作与触发指令）— 官方 `26.1120.6357.0` 1:1 法医级审计与实施规格

> **基准版本（只读，严禁修改）**：
> - Windows 官方 Codex App **`26.1120.6357.0`**（package `26.1120.50957`，`codexBuildNumber 30866`）
> - 官方只读 Webview 解包目录：`D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\assets\`
> - 官方 `zh-CN` 精确语言包：`webview/assets/locales/keys.4f006d52a0676d42.json.codex-gzip` + `zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`（42,876 词条，100% 原文核验）
> - 官方桌面资源：`D:\Repos\codex-desktop-native\.ref\reference-desktop-26.1120\app\resources\app.asar` 与 `codex.exe`（`codex-cli 0.165.0`）
> - 官方 `zh-CN` 实机基线截图（`1280×860`，1x DPI，Dark `#181818` & Light `#ffffff`，隔离 `CODEX_HOME` + 只读网关端口 `4181` / CDP `9241`）：`.ref/parity/pixel-26.1120/reference/composer/`
> **审计日期**：2026-12-01
> **单元状态**：**Step A 调研与法医级审计完成（只读取证，未改动产品源码；可直接拆轨进入并行实施）**

---

## 0. 用户硬性指令与核心诊断

用户明确指出：
> **「主界面中的输入部分，还有输出部分的差异很大，请逐个对照，确保 UI、动作、触发的指令都一致」**
> **「逐个页面对照，像素级复刻，包括功能、交互；做不到的可以置灰，不要自己造新轮子」**

对照官方 `26.1120.6357.0` 实机渲染、DOM 几何测量与反编译前端源码后，本项目输入区暴露出 **5 类结构性根因差异**：

1. **会话页输入框停留在旧版「套娃双层盒」**：首页（`.codex-two-tier-composer.home`）之前做过半套样式贴近，但**会话页（Thread）输入区仍套在 `padding: 4px 4px 0` + 顶部 `composer-context-topbar` 的双层盒中**，且将「位置 / 项目 / Git 分支」错误堆在输入框**上方**；而官方 `26.1120` 严格区分：**首页**使用贴附在输入框**上方**的圆角顶棚（`UtilityBarSlot` `bottom-full`：`此计算机` + `选择项目`），**会话页**则是干净的**单层输入卡（`rounded-[22px]`）+ 位于输入框下方的无框 `ComposerUtilityBar`（运行位置 / 工作树 / Git 分支）**。
2. **`+` 与 `@` 菜单被割裂且混入自造轮子，完全缺失 `$` 技能弹层**：官方 `26.1120` 中点击 `+` 与键入 `@` 打开的是**同一套全宽统一上下文弹层**（`添加 / 文件 / 插件 / 应用`，宽 `726px`）；键入 `$` 打开独立的**技能/提示词弹层**（右侧标注来源）。本项目不仅把 `+` 与 `@` 做成外观/内容完全不同的两套菜单，还在 `+` 菜单中自造了官方不存在的「操控桌面应用 (`@电脑`)」，且键入 `$` 完全无响应；更严重的是 `@file` / `$skill` 选中后仅拼入纯文本，**未序列化为 `turn/start` / `turn/steer` 的结构化 `input` 项**。
3. **`/` 斜杠命令注册表存在大量「自造轮子 + 假文本插入 + 缺失官方子菜单/真实 RPC」**：
   - `/compact`、`/review`、`/init` 竟写成 `kind: "insert"`，点击后把**自编中文提示词**塞进 `<textarea>`（明明 `App.tsx:5151` 已有 `thread/compact/start`，却从未接到 `/compact`！）；
   - 自造了 9 个官方 `26.1120` 不存在的斜杠命令（`/test`、`/terminal`、`/diff`、`/queue`、`/steer`、`/resume`、`/hotkey-new`、`/cloud`、`/cloud-environment`，另多出一个重复的 `/speed`）；
   - `/` 弹层宽仅 `360px`（官方 `726px`）、展示原始英文 `/goal` + 统一星星图标 + 右对齐描述（官方为 `zh-CN` 标题 + 每项专属图标 + 紧随标题的行内描述 + 右侧子菜单箭头 `>`），且**无上下文门控**（首页也会列出 `/compact`、`/fork`、`/archive`、`/rename`、`/pin`）与**无子菜单**（`MCP >`、`模型 >`、`推理 >`、`在项目中使用 Work >`、`创建聊天分支 >`、`批准 >`），并缺少 `/prompts:<id>` 自定义提示词；
   - `/status` 仅弹 1 行 toast 而非官方状态弹窗，`/ide` 与 `/feedback` 为空操作/假提示。
4. **空态右下角按钮「伪装成实时语音聊天」且模型/推理滑块文案与右上角按钮语义错配**：
   - 空输入框右下角放了两个紧挨着的按钮：左「语音听写」、右「白色圆形波形按钮」——结果点右侧实时语音波形按钮竟**同样触发普通语音听写**（两个相邻按钮干同一件事，违背「做不到的置灰，不造假交互」）；
   - `ModelSelector.tsx` 右上角 `↻` 按钮在官方 `26.1120` 中是**「重置为默认」（`aria-label="重置为默认"`）**，本项目却做成了「最近模型配置」；推理档中文映射把官方 `极低 / 轻度 / Max / Ultra` 误写为 `最少 / 低 / 最高 / 极限`；且顶栏右上角多了一个官方不存在的黄色 `⚡ Fast` 胶囊。
5. **排队消息托盘（`floating-up-next-bar`）与键盘/Escape 状态机不完整**：
   - 排队托盘出现中英混排（`下一步 Up next`、`引导到当前轮 (Steer)`），仅展示首条消息，缺少官方逐条列表、编辑回填、拖拽重排（`thread/queue/reorder`）、暂停态恢复横幅（`由于你中断了当前响应，队列已暂停` + `继续`）和撤销提示；
   - 缺少官方 `993845#eo.WO` 的 **Escape 优先级状态机**（停止听写 → 关弹层 → 停止/二次确认停止活跃轮次 → 失焦）以及空输入首字符 **Backspace 退出计划模式**（`eo.Gk`），也缺少大段粘贴文本自动转为**粘贴文本附件芯片**。

---

## 1. 官方 `26.1120.6357.0` 取证地图与实机截图基线

### 1.1 官方核心 Chunk 与 Module 锚点

| 职责模块 | 官方只读 Chunk 文件 | Module / 符号锚点 | 核心结论摘要 |
|---|---|---|---|
| **主 Composer 引擎、Slash 注册表、Context 环、键盘/IME** | `webview/assets/async/993845.87872ed7a7.js` | `uZSj`（`@36885..534817`，498 KB）、`lz`（`@138835`）、`rO`（`@167000`）、`rN`（`@177466`）、`cY`（`@287937`，完整 Slash 挂载块）、键盘/Escape/IME（`@483000..488500`）、`addContext`（`@490631`）、`skillMention` 序列化（`@592036`） | 22 个 Slash 注册入口、`12px` 上下文用量环 `lz`、`Send/Stop/Resume/Queue/Steer` 按钮提示、完整 Escape 优先级状态机与 `isComposing \|\| composing \|\| keyCode === 229` IME 防护 |
| **Composer 外壳、Body、Footer 与 UtilityBarSlot** | `webview/assets/async/912488.1734b061f2.js` | `lX.r`（`Body` / `Attachments` / `Input` / `Footer` / `FooterInlineControls` / `FooterAction` / `UtilityBarSlot` `@22908`）、`asHD`（CSS Module 映射） | 决定 **Home (`variant="home"`) 顶棚置顶（`bottom-full`）** vs **Thread (`variant !== "home"`) 下置（`inline`）** 的核心分流点 |
| **Composer CSS 精确规则** | `webview/assets/async/ff0cc5cdd853.css`（及 `composer-layout.css` 来源）<br>`webview/assets/async/4ff0598cbb79.css` | `.ComposerLayoutRoot-XCKS7O`、`.ComposerLayoutBody-uBBf1A`、`.ComposerLayoutInput-KwIAr_`、`.ResponsiveHomeUtilityBar-wLIz9N`、`--color-background-composer-surface`、`--elevation-composer` / `--elevation-composer-dark` | 明/暗双主题表面底色、内描边/三层阴影、`22px` 圆角、编辑器行高/占位符透明度、紧凑/舒适密度 token |
| **ComposerUtilityBar（位置 / 项目 / 工作树 / Git 分支）** | `webview/assets/async/122854.7effe349c0.js`<br>`webview/assets/async/729072.ed910c5f57.js`<br>`webview/assets/async/540250.f5cd5dd81e.js`<br>`webview/assets/async/210038.933ebd57ba.js` | `BCNG#oh`（`@107405`）、`uaLq#Y`（项目搜索下拉）、`540250`（分支切换与新建检出）、`210038`（此计算机 / 远程主机选择器） | Home 与 Thread 共用组件，依 `variant`/`placement` 渲染；项目下拉仅在重名时显示路径消歧；同时注册 `/local`、`/worktree` 命令 |
| **`+` 添加上下文按钮与听写/语音** | `webview/assets/async/153694.a617b14e36.js`<br>`webview/assets/async/760301.1c3d366d4c.js` | `UgGw`（`@668`）、`v9gM`（`@3124`，听写与实时语音控制） | `+` 按钮 `data-composer-navigation-target="add-context"`，tooltip 固定「添加文件等内容 + `@` 快捷键角标」，`isUnifiedComposerMenuEnabled: true` |
| **权限下拉菜单与完全访问确认弹窗** | `webview/assets/async/81745.5aa68ee078.js` | `jm8m`（`@12122`）、`eD`/`eI`/`eR`/`eO`（`composer.permissionsDropdown.*`） | 标题「应如何批准 ChatGPT 操作？」+ 右侧下划线「了解更多」；三项 `请求批准` / `帮我批准` / `完全访问权限`（橙色警告，切换前强制弹窗确认） |
| **模型 + 推理强度滑块 + 极速切换弹窗** | `webview/assets/async/79584.e0d24f5cb0.js`<br>`webview/assets/async/629455.472fa245f1.js`<br>`webview/assets/async/338509.4bbee23d73.js` | `79584`（`@25951`，`Select effort` 滑块卡 & 模型切换）、`moNn`（9 档推理强度 `zh-CN` 键） | 宽 `256px`、高 `98px`；左上 ⚡ 速度、居中蓝色档位 + `6.2 Sol >`（`aria-label="选择模型"`）、右上 ↻ **`重置为默认`**、底部 4 档分段滑块 |
| **排队消息托盘（Queued Messages）** | `webview/assets/async/728869.3fb9466725.js`<br>`webview/assets/async/451314.5ca6b86a61.js` | `728869`（`@25196`，`@dnd-kit` 拖拽排序、暂停恢复、单条引导/编辑/侧聊/删除）、`451314#f4ql`（压缩中引导提示与送达未确认状态） | 完整支持多条展示、拖拽重排（`thread/queue/reorder`）、编辑（`thread/queue/update`）、引导（`turn/steer`）、删除（`thread/queue/delete` + 撤销 toast）、中断暂停恢复 |
| **补充全局 Slash 命令** | `webview/assets/async/886197.c743fd93b0.js`<br>`webview/assets/async/779071.5038e9f252.js`<br>`webview/assets/async/977823.8755446051.js` | `886197`（`@240585` `/feedback`）、`779071`（`@110686` `/sketch`、`@118216` `/side`）、`977823`（`@559904..563154` `/pin`/`/archive`/`/rename`/`/delete`） | 完整覆盖主应用与对话级全部 Slash 命令 |
| **App-Server RPC 协议客户端** | `webview/assets/async/49792.d8d33ace73.js` | `iZ`（`@1093230` `turn/start` 完整参数表）、`ak`（`@1117141` `approvalsReviewer: "auto_review"`）、`OoLr`（`@2133592` `localImage`/`image`）、`@1195899`（`turn/start`）、`@995760`（`turn/steer`）、`@2316078..2316392`（全量 RPC 目录） | 实证确认 `turn/start`、`turn/steer`、`turn/interrupt`、`thread/start`、`thread/compact/start`、`thread/fork`、`thread/queue/*`、`thread/goal/*`、`thread/memoryMode/set`、`thread/approveGuardianDeniedAction`、`review/start`、`mcpServerStatus/list` |

### 1.2 官方 `zh-CN` 实机截图基线（`.ref/parity/pixel-26.1120/reference/composer/`）

所有截图均由隔离 `CODEX_HOME` + 只读网关（`127.0.0.1:4181` / CDP `9241`）在 `1280×860 @1x`、`zh-CN` 环境下真实采集，**0 控制台错误**，配套完整 DOM 几何与计算样式 JSON：

| 截图文件 | 主题 / 状态 | 实机验证关键锚点 |
|---|---|---|
| `01-home-composer-dark.png` / `.json` | Dark `#181818` · 首页静息空态 | 顶棚 `💻 此计算机   📁 选择项目` 置顶；卡片 `736×98px`、`r=22px`、`#363636`、`inset 0 0 1px 0 rgba(255,255,255,0.2)`；占位符 `随心输入`；底左 `+` + `帮我批准`；底右 `6.2 Sol 轻度` + `🎙` + `⚪(语音波形)` |
| `10-home-composer-light.png` / `.json` | Light `#ffffff` · 首页静息空态 | 顶棚浅灰 `#f3f3f3`；卡片 `#ffffff` + 三层细腻阴影；右下语音波形实心黑圆白图标 |
| `02-home-add-context-menu-dark.png` / `.json` | Dark · 点击 `+` 统一上下文菜单 | 与 `@` **100% 同一全宽弹层**（`726px`）：分组 `添加`（`文件和文件夹` / `在项目中使用 Work` / `目标` / `计划模式` / `绘图`）、`插件`（`Sites`）、`应用`（`Notion`、`GitHub`…） |
| `03-home-permissions-popover-dark.png` / `.json` | Dark · 权限下拉菜单 | 宽 `278px`、`r=16px`；标题 `应如何批准 ChatGPT 操作？` + 下划线 `了解更多`；3 项 `请求批准` / `帮我批准 ✓` / `完全访问权限`（橙色警告） |
| `04-home-location-popover-dark.png` / `.json` | Dark · 位置下拉菜单 | 宽 `262px`、`r=16px`、向下展开；搜索框 `🔍 工作位置`；选项 `💻 此计算机 ✓`、`远程 >` |
| `05-home-project-popover-dark.png` / `.json` | Dark · 项目下拉菜单（已注册 `demo-repo-p09`） | 宽 `260px`、`r=16px`、向下展开；搜索框 `🔍 搜索项目`；单行项目 `📁 demo-repo-p09`（不显示冗长路径）；底部 `+ 新建项目` |
| `06-home-with-project-dark.png` / `.json` | Dark · 已选项目 `demo-repo-p09` 首页态 | Hero 标题变为「我们应该在<u>demo-repo-p09</u>中做些什么？」；顶棚变为 `💻 此计算机   📁 demo-repo-p09`（含 `aria-label="不在项目中工作"` 悬停清除按钮） |
| `07-home-model-effort-popover-dark.png` / `.json` | Dark · 模型与推理强度滑块卡 | 触发器文案动态变为 `选择推理强度`；弹层 `256×98px`、`r=16px`；左上 ⚡、中上蓝色 `轻度` + `6.2 Sol >`（`aria-label="选择模型"`）、右上 ↻（`aria-label="重置为默认"`）、底部 4 档分段滑块 `○ · · ·` |
| `08-home-slash-popover-dark.png` / `.json` | Dark · 无项目首页 `/` 斜杠弹层 | 全宽 `726×310px`、`r=16px`，位于输入框正上方 `9px`；按本地化标题字母序排列；每项左 16px 专属图标 + 加粗中文标题 + 紧跟的行内灰色描述 + 右端 `>` 子菜单箭头 |
| `09-home-composer-with-text-dark.png` / `.json` | Dark · 输入文本非空态 | 右下圆钮由语音波形切换为白色实心圆 + 黑色向上发送箭头 `↑` |
| `12-thread-slash-popover-dark.png` / `.json` | Dark · 绑定项目后 `/` 弹层 | 动态门控生效：`初始化（创建包含 Codex 指令的 AGENTS.md 文件）` 即时出现 |
| `13-thread-at-mention-dark.png` / `.json` | Dark · 键入 `@` 统一菜单 | 实证与 `02` 点击 `+` 渲染完全一致的统一弹层 |
| `14-thread-dollar-skill-dark.png` / `.json` | Dark · 键入 `$` 技能弹层 | 独立技能/提示词列表，左图标 + 加粗名称 + 行内描述 + 右端对齐来源（如 `From Notion`） |

> **诚实范围边界说明（不夸大实测）**：在离线隔离 `web-gateway` 实机采集中，访问 `/local/<threadId>` 时因离线预写 rollout 未经过 live turn 提交，网关的 `useStateDbOnly` 过滤未将其水合为多轮对话流，因此 `11-thread-composer-dark.png` / `17-thread-composer-light.png` 停留在已绑定 `demo-repo-p09` 项目的首页输入态；**Thread 会话页独有的输入框下方 `ComposerUtilityBar`（`placement="inline"` + Git 分支切换器）及排队消息托盘（`728869`）规格全部由官方 `26.1120.6357.0` 静态源码（`912488#UtilityBarSlot`、`122854#BCNG`、`540250`、`728869`、`993845#lz`）100% 实证锁定**。

---

## 2. 官方 `26.1120.6357.0` 逐像素视觉与几何规格（明/暗双主题）

### 2.1 首页（Home）vs 会话页（Thread）双拓扑结构

```text
【首页 Home Composer — variant="home"】
     ┌──────────────────────────────────────────────────────────┐  ← UtilityBarSlot (bottom-full, 缩进 12-13px)
     │  [💻 此计算机]   [📁 选择项目 / demo-repo-p09 (hover×)]   │     h=40..44px, rounded-t-[16px], bg-primary-soft
┌────┴──────────────────────────────────────────────────────────┴────┐  ← ComposerLayoutBody (w=736px, r=22px)
│  [附件/应用快照/粘贴文本芯片横滚区 — 无附件时 0px 占位]              │
│  随心输入                                                          │  ← Editor: 14px/20px, pt=14px, px=12px, min-h=40px
│                                                                    │
│  [+] [帮我批准] [计划(激活时)]         [6.2 Sol 轻度] [🎙] [⚪/↑]  │  ← Inner Bottom Bar: h=28px 统一控件, px=8px, pb=8px
└────────────────────────────────────────────────────────────────────┘

【会话页 Thread Composer — variant="thread"】
┌────────────────────────────────────────────────────────────────────┐  ← 可选上置托盘（从上到下，紧凑堆叠，与卡片同宽）：
│  [目标横幅 ThreadGoalBanner] / [排队消息托盘 QueuedMessages 728869] │     仅存在数据时出现
├────────────────────────────────────────────────────────────────────┤  ← 单层 ComposerLayoutBody (max-w=736px, r=22px)
│  [附件/应用快照/粘贴文本芯片横滚区 — 无附件时 0px 占位]              │     ⚠️ 严禁再包一层 composer-context-topbar 顶棚盒！
│  提出后续变更要求                                                   │  ← Editor: 14px/20px, pt=14px, px=12px
│                                                                    │
│  [+] [帮我批准] [计划(激活时)]    [○环] [6.2 Sol 轻度] [🎙] [↑/■]  │  ← Inner Bottom Bar: 12px Context 环位于模型左邻！
└────────────────────────────────────────────────────────────────────┘
   [💻 本地 / 🌿 工作树]  [📁 demo-repo-p09]  [⎇ main]                  ← ComposerUtilityBar (placement="inline", 位于卡片下方!)
                                                                           无边框、透明底、ps-2 pe-2、h=28px 极简幽灵按钮
```

> **核心像素纠正**：
> - **首页**：`UtilityBarSlot` 必须位于输入框卡片**正上方**（`bottom-full`），呈浅一层圆角顶棚；当打开 `/`、`+`、`@`、`$` 全宽弹层时，全宽弹层盖住/替代顶棚空间，贴紧卡片上沿 `8-9px`。
> - **会话页**：**严禁把 `.composer-context-topbar` 套在会话输入框上面变成双层重盒！** 会话输入框本身必须是干净的 `22px` 圆角单卡，`ComposerUtilityBar`（运行位置、Git 分支切换 / 创建 Git 仓库）以无框透明行渲染在**输入框正下方**（`912488#UtilityBarSlot`: `if ("home" !== p)` 直接 inline 渲染，且 `122854#BCNG` 用 `ps-2 pe-2 flex flex-wrap items-center gap-2`）。

### 2.2 精确几何尺寸、颜色 Token 与阴影（实测 + `4ff0598cbb79.css`）

| 部位 / 控件 | 尺寸 / 间距 / 圆角 | 浅色模式（Light `#ffffff` 画布） | 深色模式（Dark `#181818` 画布） |
|---|---|---|---|
| **输入框主卡（`ComposerLayoutBody`）** | `max-width: 736px`（`46rem`）、空态静息高 `98px`、`border-radius: 22px`、`border: 0` | `background: #ffffff`<br>`box-shadow: 0 0 0 1px rgba(0,0,0,0.04), 0 2px 8px 0 rgba(0,0,0,0.04), 0 4px 80px 8px rgba(0,0,0,0.024)` | `background: #363636`（`rgb(54,54,54)`）<br>`box-shadow: inset 0 0 1px 0 rgba(255,255,255,0.20)`（聚焦时不加突兀粗边框） |
| **首页上置顶棚（`UtilityBarSlot`）** | 宽 `710px`（左右各内缩 `13px`）、显露高 `34px`（总高 `44px`，`margin-bottom: -10px` 被主卡覆盖）、`border-radius: 16px 16px 0 0`、`padding: 6px 8px` | `background: #f3f3f3`（`--color-background-primary-soft`），无外框线 | `background: #232323`（`rgba(255,255,255,0.05)` 叠在 `#181818` 上），无外框线 |
| **顶棚按钮（`此计算机` / `选择项目`）** | `height: 28px`、`padding: 0 8px`、`gap: 6px`、`border-radius: 9999px`、`font: 13px/18px 430`、`max-width: 224px` | 静息 `rgba(26,28,31,0.50)` / 选中「此计算机」`#1a1c1f`，hover `rgba(0,0,0,0.06)` | 静息 `rgba(255,255,255,0.50)` / 选中「此计算机」`#ffffff`，hover `rgba(255,255,255,0.08)` |
| **文本输入区（Editor）** | `padding: 14px 12px 0`、`min-height: 40px`、`max-height: ~200px`（约 10 行滚动）、`font: 14px/20px 430` | 文字 `#1a1c1f`，placeholder `opacity: 0.50`（`rgba(26,28,31,0.45)`） | 文字 `#ffffff`，placeholder `opacity: 0.50`（`rgba(255,255,255,0.45)`） |
| **卡片内底栏（`Footer`）** | `margin-top: 8px`、`padding: 0 8px 8px`，所有控件严格 **`height: 28px`** | 左：`[+ 28×28]` `0px` `[帮我批准 0 6px]` `[计划(条件)]`<br>右：`[12px Context环]` `[模型+强度 0 8px]` `[听写 28×28]` `8px` `[发送/语音/停止 28×28]` | 图标/文字静息 `rgba(255,255,255,0.50)`，hover 转 `#ffffff` + `rgba(255,255,255,0.08)` 胶囊底 |
| **主动作圆钮（发送 `↑` / 停止 `■` / 实时语音波形）** | **`28×28px`**、`border-radius: 9999px`、`padding: 2px` | `background: #0d0d0d` / 图标 `#ffffff`（禁用态 `opacity: 0.35-0.40`） | `background: #ffffff` / 图标 `#0d0d0d`（禁用态 `opacity: 0.35-0.40`） |
| **通用悬浮弹层表面（权限/位置/项目/滑块）** | `border-radius: 16px`、`backdrop-filter: blur(16px)` | `background: rgba(255,255,255,0.96)`、`box-shadow: 0 0 0 0.5px rgba(0,0,0,0.08), 0 8px 16px -4px rgba(0,0,0,0.10)` | `background: rgba(45,45,45,0.90)`、`box-shadow: 0 0 0 0.5px rgba(255,255,255,0.082), 0 8px 16px -4px rgba(0,0,0,0.12)` |
| **各弹层精确宽度** | — | **权限**：`278px` (`padding: 4px`) · **位置**：`262px` · **项目**：`260px` · **推理滑块**：`256×98px` · **全宽菜单 (`+`/`@`/`/`/`$`)**：`calc(100% - 10px)`（`726px`），`max-height: 310px`，距卡片顶部 `8-9px` | 与浅色同尺寸；选中行高亮 `rgba(255,255,255,0.08)` / `border-radius: 8px` |

### 2.3 官方 `26.1120` 精确 `zh-CN` 文案对照表（禁止自由发挥）

| 场景 | 官方 Message ID | 官方精确 `zh-CN` | 本项目现状（需修正项标 ⚠️） |
|---|---|---|---|
| 首页占位符 | `homePage.composer.placeholder.askAnything.v2` | **`随心输入`** | `随心输入`（✓ 一致） |
| 会话占位符（本地） | `composer.placeholder.localFollowUp.locally` | **`提出后续变更要求`** | ⚠️ `随心输入 (@ 引用文件或技能，/ 快捷命令)`（自造，必须替换） |
| 流式态占位符 | `composer.placeholder.working` | **`处理中…`**（输入引导仍直接输入） | ⚠️ `输入后续引导或排队消息...`（自造，建议对齐） |
| 计划模式占位符 | `composer.placeholder.plan` | 官方原包 `描述你的任务以生成套餐…`（注：官方机翻 bug，建议用 `描述你的任务以制定计划…` 并登记说明） | ⚠️ `计划模式：描述你想实现的目标，Codex 将先分步制定计划再执行...` |
| 位置芯片（默认本机） | `composer.newTask.thisComputer` | **`此计算机`**（`aria-label="位置"`） | ⚠️ `本地`（首页芯片文案错配，应为 `此计算机`） |
| 位置搜索占位符 | `composer.newTask.workIn` | **`工作位置`** | ⚠️ `工作位置…`（多省略号，且多出标题行） |
| 项目芯片（未选） | `composer.localCwdDropdown.chooseProject` | **`选择项目`** | `选择项目`（✓ 一致） |
| 清除项目按钮 | `composer.localCwdDropdown.clearProject` | **`不在项目中工作`** | ⚠️ 缺失（选中项目后无法在芯片上清除） |
| 项目菜单新建项 | `composer.localCwdDropdown.addWorkspaceRoot` / `create` | **`新建项目`** | ⚠️ `添加本地项目文件夹...` |
| `+` 按钮 aria/tooltip | `composer.contextButton.ariaLabel` / `tooltip` | **`添加文件等内容`** + 快捷键 **`@`** | ⚠️ `添加文件、照片或切换模式` / `添加文件与更多` |
| 权限下拉标题 + 链接 | `composer.permissionsDropdown.title.chatgptDesktop` / `learnMore` | **`应如何批准 ChatGPT 操作？`** + **`了解更多`** | ✓ 一致 |
| 权限 3 档 | `default` / `guardianApproval` / `fullAccess` | **`请求批准`** / **`帮我批准`** / **`完全访问权限`**（触发器短名 `完全访问`） | ✓ 文案一致（需校准弹层宽度 `340px→278px` 与橙色 token） |
| 推理强度 9 档 | `composer.mode.local.reasoning.*.label` | **`无` / `极低` / `轻度` / `中` / `高` / `极高` / `Max` / `Ultra` / `持续`** | ⚠️ `minimal:"最少"`, `low:"低"`, `max:"最高"`, `ultra:"极限"`（4 项全错！） |
| 滑块卡打开态触发器 | `composer.modelPicker.selectEffort.label` | **`选择推理强度`** | ✓ 一致 |
| 滑块卡右上角图标 | `aria-label`（实测 `07`） | **`重置为默认`** | ⚠️ 做成了 `最近模型配置` |
| 听写按钮 | `composer.dictation.aria` / `cancel.aria` | **`听写`** / **`停止听写`** | ⚠️ `语音听写` / `停止语音听写` |
| 实时语音圆钮 | `composer.realtime.startNewVoiceChat` | **`开始新的语音聊天`**（原生未实现须诚实置灰） | ⚠️ 伪装成语音听写重复触发 |
| 发送/停止/引导/排队提示 | `composer.submitButtonTooltip.*` | **`发送`** / **`停止`** / **`继续`** / **`排队`** / **`引导`** | ⚠️ `发送消息` / `停止当前任务` / `加入发送队列` / `发送后续引导` |
| 计划模式激活芯片 | `composer.planModeIndicator` | **`计划`** | ✓ 一致 |
| 上下文用量环 | `composer.contextUsageIndicator.ariaLabel` / `contextWindowUsage*` | **`上下文用量：{percent}%`** / **`背景信息窗口：`** / **`{usage}% 已用（剩余 {remaining}%）`** / **`已用 {usedTokens}k 标记，共 {contextWindow}k`** | ✓ `ComposerContextUsage` 已 100% 对齐 |
| 排队消息托盘 | `composer.queuedMessage.*` | **`引导`**（tooltip `提交，但不中断模型运行`）/ **`编辑消息`** / **`删除排队的消息`** / **`在侧边聊天中打开`** / **`由于你中断了当前响应，队列已暂停`** + **`继续`** | ⚠️ 中英混排 `下一步 Up next`、`引导到当前轮 (Steer)`、`立即发送` |

---

## 3. 官方 `26.1120` 完整控件、弹层、指令与 RPC 真值表

### 3.1 `+` Add Context 与 `@` 统一上下文菜单（`153694#UgGw` + `993845 @490631` + 实测 `02` / `13`）

官方 `26.1120` 启用了 `isUnifiedComposerMenuEnabled: true`，**点击 `+` 按钮与在编辑器中输入 `@` 打开完全相同的全宽弹层**（宽 `calc(100% - 10px)` = `726px`，`border-radius: 16px`，`max-height: 310px`），分组与精确项顺序如下：

| 分组标题（`zh-CN`） | 项标题（`zh-CN`） | 行内灰色说明（`zh-CN`） | 图标 | 显示/禁用条件 | 触发动作 / Payload |
|---|---|---|---|---|---|
| **`添加`** | **`文件和文件夹`**（不支持通用文件时为 `添加照片`） | 无（纯标题） | `paperclip`（或 `image`） | 始终显示 | 打开系统文件/图片选择器，将所选路径/图片加入附件区（`turn/start` 发送 `localImage`/`image`/`mention`） |
| **`添加`** | **`附加应用快照`** / **`附加 {appName}`** | 无 | 窗口图标或应用小图标 | 桌面端 Appshot 能力就绪；无可捕获窗口时 `disabled` | 捕获当前窗口快照并添加为 `AppshotAttachment` |
| **`添加`** | **`添加远程文件`** | 无 | `paperclip` | 仅连接远程主机时显示 | 打开远程文件选择弹窗（无远程主机时不显示） |
| **`添加`** | **`在项目中使用 Work`** | `为新聊天选择项目` | `folder` | 首页/新建聊天上下文 | 打开项目选择器（或进入内联项目子菜单） |
| **`添加`** | **`目标`** | `设置要持续追求的目标` | `goal` 靶标图标 | 本地模式启用 | 打开目标编辑弹窗（若计划模式开启则先切回默认模式），提交走 `thread/goal/set` |
| **`添加`** | **`计划模式`** | `开启计划模式` / `关闭计划模式` | `lightbulb` | 本地模式（`collaborationMode` 可用） | 切换 `planMode`（会话内调用 `thread/settings/update` 设置 `collaborationMode.mode = "plan" \| "default"`） |
| **`添加`** | **`绘图`** | `绘制草图` | 绿色波浪线 `sketch` | 官方桌面支持草图画板 | **原生尚未实现画板：保留槽位并诚实 `disabled`（tooltip：`绘图画板暂不支持`），或按功能门控隐藏，严禁假按钮** |
| **`文件`** | `<文件名>` | `<相对目录路径>` | 文件类型图标 | 当前已绑定本地项目/工作区且匹配查询（来自 `fuzzyFileSearch` / 工作区文件索引） | 插入文件引用芯片/标记 `@<relPath>`，提交时同步序列化为 `input` 中的 `{ type: "mention", name, path }` |
| **`插件`** | `<已启用/可用插件名>` | 插件描述 | 插件 Logo | 已安装/可发现插件列表 | 插入插件引用 / 打开插件上下文 |
| **`应用`** | `<连接器/应用名>`（如 Notion、GitHub） | 应用描述 | 应用图标 | 连接器目录（无连接器能力时省略或展示已连接 MCP） | 插入应用引用（`appMention`） |

> **关键自造轮子移除**：`ComposerBox.tsx:1493-1510` 中的 **`操控桌面应用 (@电脑)`**（`通过原生 UIA 操作桌面窗口`）在官方 `26.1120` 中**根本不存在**，必须剥离；`ComposerBox.tsx:1559-1575` 把「最近聊天」塞进 `+` 菜单并点击直接跳转切走当前草稿的行为同样非官方，应移除。

### 3.2 `$` 技能与提示词弹层（实测 `14-thread-dollar-skill-dark.png` + `993845 @592036`）

- **触发规则**：在编辑器行首或空白后键入 `$`（`/(?:^|\s)(\$([^\s$]*))$/`）打开全宽 `726px` 弹层（`border-radius: 16px`，`max-height: 310px`），按名称/描述实时模糊过滤。
- **行布局**：左侧 16px 技能方块图标 + 加粗技能名 + 紧随其后的单行截断描述（`text-tertiary`）+ **右端对齐来源标签**（如 `内置` / `用户` / `插件名` / `From Notion`）。
- **选中与序列化**：插入 `$<skillId> `（或受控芯片）并保留关联的 `{ name, path }` 元数据；在 `turn/start` / `turn/steer` / `thread/queue/add` 提交时，将消息中实际引用的技能解析为结构化 `input` 项（官方 `993845 @592036` 压入 `{ type: "mention", name, path }`；同时确认 `codex app-server` `UserInput` 是否接受 `mention` / `skill` 并在隔离探针实测验证）。

### 3.3 `/` 斜杠命令完整真值表（Official `26.1120.6357.0` 全量 28 项）

官方通过 `By8V.r6` / `dG.um` 动态注册斜杠命令，**弹层按当前语言标题排序**（`zh-CN` 实测 `08` / `12`：`MCP` → `使用情况和计费` → `初始化` → `反馈` → `在项目中使用 Work` → `快速` → `推理` → `智能伙伴` → `模型` → `状态` → `目标` → `绘图` → `计划模式`…），**同时支持按英文命令 ID（如 `/plan`、`/compact`、`/mcp`、`/status`）与中文标题检索**，并严格执行 **`requiresEmptyComposer`、上下文门控（仅会话 / 仅本地 / 仅 Git 仓库）与内联子菜单（右侧 `>`）**。

| # | 官方 ID | 官方 `zh-CN` 标题 | 官方 `zh-CN` 描述 | `requiresEmpty` | 上下文门控（何时可见/可用） | 交互形态 | 官方真实触发动作 / RPC | 本项目现状判定 |
|---|---|---|---|---|---|---|---|---|
| 1 | `plan-mode` | **计划模式** | `开启计划模式` / `关闭计划模式` | `false` | 本地模式（支持 `collaborationMode`） | 直接切换 | 切换 `collaborationMode`（`plan` ↔ `default`）并调 `thread/settings/update` | ⚠️ 标题写成英文 `/plan`，`turn/start` 漏传 `collaborationMode` |
| 2 | `review-mode` | **代码审查** | `使用子智能体审查你的更改` | `true` | 本地已绑定 Git 仓库（`hasGitRepo`） | 子菜单/直接启动 | 调 Git 基准分支 + 启动代码审查子智能体 / `review/start` RPC | ❌ **严重假实现**：插入中文假文本 `"/review 请审阅..."` |
| 3 | `compact` | **压缩** | `压缩此聊天的上下文`（有用量时：`压缩此聊天的上下文（已使用 {usage}%）`） | `true` | 仅**已存在本地会话**（非首页）；流式进行中点击弹危险提示「聊天期间无法使用 Compact」 | 直接执行 | 真实调用 **`thread/compact/start`** (`{ threadId }`) | ❌ **严重假实现**：插入中文假文本，未接 `App.tsx:5151` 已有 RPC！ |
| 4 | `init` | **初始化** | `创建包含 Codex 指令的 AGENTS.md 文件` | `true` | 本地已选项目/CWD（实测 `12`：选项目后立即出现） | 直接执行 | 先检测 `<cwd>/AGENTS.md` 是否存在：存在则提示「此处已存在 AGENTS.md。为避免覆盖，已跳过 /init。」；不存在则提交官方 `Repository Guidelines` `AGENTS.md` 生成提示 | ❌ **假实现**：未检查 `AGENTS.md` 存在性，塞入自编中文文本 |
| 5 | `new` | **新聊天** | `在同一工作空间中开启空白聊天` | `true` | 仅**已存在本地会话**且非流式/非阻塞 | 直接执行 | 在同一工作区/项目中开启新空白聊天 | ⚠️ 首页也错误展示 |
| 6 | `fork` | **创建聊天分支** | `在当前工作空间或新工作树中基于此聊天创建分支`（无项目：`基于此聊天创建分支`） | `true` | 仅**已存在本地会话** | **内联子菜单 `>`**（无 worktree 时直接分叉） | 子项：`创建聊天分支` / `在同一工作树中创建聊天分支` / `在新工作树中创建聊天分支` → **`thread/fork`** | ⚠️ 首页也展示；缺内联子菜单 |
| 7 | `status` | **状态** | `显示聊天 ID、上下文用量和速率限制` | `false` | 非云端模式 | **状态弹窗（`lC`）** | 打开官方状态弹窗：显示当前聊天 ID（可复制）、模型、上下文用量百分比/Token、各速率限制窗口 | ⚠️ 仅弹 1 行 toast，无弹窗/无复制 ID/无速率限制 |
| 8 | `mcp` | **MCP** | `显示 MCP 服务器状态` | `false` | 始终（工作区/主视图） | **内联子菜单 `>`** | 懒加载 **`mcpServerStatus/list`** + 配置，在子菜单直接展示每台 MCP 服务器连接状态/OAuth 状态 | ⚠️ 直接跳离当前页去 `/plugins` |
| 9 | `model` | **模型** | *(无副描述)* | `false` | 模型列表可用 | **内联子菜单 `>`** | 在子菜单直接列出推荐/可用模型并选中切换（含 `thread/settings/update`） | ⚠️ 打开滑块而非子菜单 |
| 10 | `reasoning` | **推理** | `<当前推理档位名，如 轻度>` | `false` | 当前模型支持 >=2 档推理 | **内联子菜单 `>`** | 在子菜单直接列出当前模型支持的所有推理档位并切换 | ⚠️ 描述未动态显示当前档位，未做子菜单 |
| 11 | `fast` / `ultrafast` | **快速**（动态按可用 `serviceTier` 注册） | `1.5 倍速，增加使用量`（已开启时：`关闭 {serviceTier} 并返回标准速度`） | `false` | 账号与当前模型支持该 `serviceTier` | 直接切换 | 切换 `serviceTier`（`fast` ↔ `null`）并同步配置 | ⚠️ 写死 `Fast 2x` 且多出一个重复的 `/speed` |
| 12 | `goal` | **目标** | `设置要持续追求的目标` | `false` | 本地非侧聊模式 | 直接打开 | 若计划模式开启则先切回默认，打开 `ThreadGoalModal` → **`thread/goal/set`** | ⚠️ 英文+中文混写描述 |
| 13 | `project` | **在项目中使用 Work** | `为新聊天选择项目` | `false` | 非云端新建态 | **内联子菜单 `>`** | 子菜单列出本地项目 + `无（不要在项目中工作）`，选中直接切换当前项目 | ⚠️ 直接跳离去 `/projects` 页面 |
| 14 | `chat` | **聊天** | `不要在项目中工作` | `false` | 非云端且已选项目时 | 直接执行 | 清除当前项目选择（进入无项目聊天态） | ⚠️ 标题文案偏差 |
| 15 | `side` | **侧边** | `发起侧边聊天` | `false` | 主对话页（侧聊内不可用） | 直接执行 | 打开/新建当前对话的侧边聊天面板（`SideChatPanel`） | ✓ 动作对齐，需修正标题/门控 |
| 16 | `usage` | **使用情况和计费** | `打开用量和账单设置` | `false` | ChatGPT 登录态且用量页可见 | 直接导航 | 跳转 `/settings/usage` | ✓ 动作对齐，需修正标题 |
| 17 | `memories` | **记忆** | `允许 ChatGPT 将现有记忆带入此聊天的上下文` | `false` | 记忆特性启用 | **记忆管理弹窗** | 弹窗内开关「使用记忆」（**`thread/memoryMode/set`**）及导入记忆 | ⚠️ 直接跳去设置页，未调 `thread/memoryMode/set` |
| 18 | `autoreview` | **批准** | `批准最近一次自动审查驳回` | `false` | 仅当 `agentMode === "guardian-approvals"` 且存在最近被自动审查驳回的记录 | **内联子菜单 `>`** | 列出最近驳回项，点击调用 **`thread/approveGuardianDeniedAction`** | ⚠️ 写成 `/approve` 且只是滚到待审批卡 |
| 19 | `pet` | **智能伙伴** | `唤醒或收起桌面智能伙伴` | `false` | 始终可用 | 直接切换 | 切换桌面智能伙伴浮窗/展示 | ✓ 动作对齐，需修正标题 |
| 20 | `share` | **分享聊天** | `创建此聊天快照的链接` | `true` | 仅当 `shareAvailable` 且在会话内 | 直接打开 | 打开 `ShareThreadDialog` | ✓ 动作对齐，需补会话+权限门控 |
| 21 | `pin` (`star`) | **置顶聊天** | `将此聊天保留在侧边栏` | `true` | 仅**已存在会话** | 直接切换 | 切换当前会话置顶状态 | ⚠️ 首页也展示 |
| 22 | `archive` | **归档** | `归档当前聊天` | `true` | 仅**已存在会话** | 直接执行 | 调用 `thread/archive` 归档当前会话 | ⚠️ 首页也展示 |
| 23 | `rename` | **重命名** | `重命名当前聊天` | `true` | 仅**已存在会话** | 直接打开 | 打开 `RenameThreadDialog` → `thread/name/set` | ⚠️ 首页也展示 |
| 24 | `delete` | **永久删除聊天** | `确认删除此聊天及其关联的聊天` | `true` | 仅**已存在会话** | 确认弹窗 | 弹出删除确认后调用 `thread/delete` | ❌ 当前注册表**缺失** |
| 25 | `local` / `worktree` / `worktree-prompt` | **本地模式** / **工作树** | `在本地运行此聊天` / `在新的工作树中运行此聊天` / `在开始聊天前创建工作树` | `false` | 仅**首页/新建态**且 Git 仓库可用（`122854#BCNG` 注册） | 直接切换 | 切换当前新聊天的运行模式为本地或新工作树 | ⚠️ 会话内也展示且不拦截 |
| 26 | `prompts:<id>` | **`prompts:<id>`** | 自定义提示词 frontmatter `description` | `true` | `~/.codex/prompts/*.md` 存在文件时动态注册（`993845#sE`/`sL`） | 填入命令 | 将 `/prompts:<id> <argumentHint>` 写入编辑器并聚焦 | ❌ 当前注册表**完全缺失** |
| 27 | `ide-context` | **IDE 上下文** | `包含当前选择、打开的文件以及其他来自你的 IDE 的上下文` | `false` | 仅当 IDE 桥 `status === "connected"` 时启用 | 直接切换 | 开关 IDE 自动上下文（无 IDE 连接时不显示或诚实置灰） | ❌ 当前无条件显示且点击是空操作 `focus()` |
| 28 | `sketch` / `feedback` | **绘图** / **反馈** | `绘制草图` / `发送有关此聊天的反馈` | `false` | `sketch` 需画板能力；`feedback` 需反馈提交通道 | 弹窗/画板 | **原生未接入草图画板与 OpenAI 反馈上传接口：诚实置灰（`disabled` + 简明 tooltip）或门控隐藏，严禁用假 toast 冒充！** | ❌ `sketch` 缺失；`feedback` 弹假引导 toast |

#### 必须彻底剥离的自造轮子斜杠命令（9 个，官方 `26.1120` 根本不存在）
`/test`、`/terminal`、`/diff`、`/queue`、`/steer`、`/resume`、`/hotkey-new`、`/cloud`、`/cloud-environment`（以及与 `/fast` 重复的 `/speed`）。
- 终端走 `Ctrl+J` / `Ctrl+\`` 或右侧工作台标签页；Diff 走右侧标签页；引导/排队通过发送快捷键与设置切换；云端通过位置选择器切换（或仅当云端可用）。

### 3.4 核心选择器与 `thread/start` / `turn/start` RPC 契约

1. **权限选择器（`81745#jm8m` + `49792#iZ` / `ak`）**：
   - 位置：输入框内**底左**，紧邻 `+` 按钮（`0px` 间距，高 `28px`，`padding: 0 6px`）。
   - 三项选项 + 对应 RPC 参数（`src/executionPolicy.ts` 已实证与官方一致）：
     - **`请求批准`**（`ask`）：`approvalPolicy: "on-request"`, `approvalsReviewer: "user"`, `sandboxPolicy: { type: "workspaceWrite", writableRoots, networkAccess, ... }`
     - **`帮我批准`**（`auto` / `guardian-approvals`）：`approvalPolicy: "on-request"`, `approvalsReviewer: "auto_review"`, `sandboxPolicy: { type: "workspaceWrite", ... }`
     - **`完全访问权限`**（`full` / `full-access`）：文字与说明均用**警告橙色**；切换前必须弹出**完全访问确认弹窗**（`App.tsx:10377` 已有！），确认后发送 `approvalPolicy: "never"`, `approvalsReviewer: "user"`, `sandboxPolicy: { type: "dangerFullAccess" }`
   - 存在已有会话时，切换权限立即调用 `thread/settings/update` 更新当前会话权限。
2. **模型 + 推理强度 + 速度选择器（`79584` + 实测 `07`）**：
   - 触发器：输入框内**底右**，位于 `12px` Context 用量环右侧、听写按钮左侧；正常显示 `<去前缀短名或显示名> <推理档中文>`（开启快速模式时在左侧显示 ⚡ 图标），打开紧凑滑块视图时文案变为 **`选择推理强度`**。
   - 紧凑弹层（`256×98px`，`r=16px`）：
     - 顶左：`⚡` 极速/Service Tier 开关（当前模型或账号不支持时 `disabled` + 原因 tooltip）
     - 顶中：蓝色加粗当前推理档名（如 **`轻度`**）+ 下方小字 `<模型名> >`（`aria-label="选择模型"`，点击切到模型列表视图：`默认 / 推荐模型集` + 动态 `model/list` 列表，**不写死模型名**）
     - 顶右：`↻` **重置为默认**（`aria-label="重置为默认"`，恢复默认模型与默认推理档位！注：「最近模型配置」仅由快捷键 `Ctrl+Shift+M` / `composer-open-recent-models` 触发，不霸占滑块卡右上角）
     - 底部：分段水平滑块（`height: 32px`、`aria-label="强度"`、白圆蓝环滑块 + 未选中档位小圆点，拖动/松手或键盘左右键提交）
3. **`turn/start` 关键字段对齐（`49792#iZ @1093230`）**：
   ```jsonc
   {
     "threadId": "<id>",
     "cwd": "<resolvedCwd>",
     "runtimeWorkspaceRoots": ["<root>"],
     "input": [
       { "type": "text", "text": "<prompt>", "text_elements": [] },
       { "type": "localImage", "path": "<absPath>" },      // 或 { "type": "image", "url": "data:image/..." }
       { "type": "mention", "name": "<name>", "path": "<path>" } // 附件文件 + 内联 @file + 内联 $skill
     ],
     "model": "<selectedModel>",
     "effort": "<none|minimal|low|medium|high|xhigh|max|ultra|persistent|null>",
     "serviceTier": "<fast|ultrafast|null>",
     "approvalPolicy": "<on-request|never|...>",
     "approvalsReviewer": "<user|auto_review>",
     "sandboxPolicy": { "type": "workspaceWrite|dangerFullAccess|readOnly", ... },
     "collaborationMode": {
       "mode": "plan | default",
       "settings": { "model": "<model>", "reasoning_effort": "<effort|null>", "developer_instructions": null }
     }
   }
   ```
   > **关键 RPC 修复点**：当前 `App.tsx:5766-5778` 在普通本地会话的 `turn/start` 中**漏传 `collaborationMode`**，且 `handleSendMessage`（`5550-5564`）和 `handleEnqueueFollowup`（`6425-6433`）**未将内联 `@file` / `$skill` 解析为 `input` 项**！

### 3.5 听写、实时语音、主动作按钮、排队托盘与键盘/IME 状态机

1. **底右 3 枚动作区（高 `28px`）**：
   - **听写（`🎙`）**：`28×28px`，`aria-label="听写"`（录音中为 `停止听写`）；保留已实装的本地 whisper / OpenAI Audio / WebSpeech 听写。
   - **主动作圆钮（`28×28px`，距听写 `8px`）**：
     - **空闲且无草稿**：官方为 `开始新的语音聊天` 实心波形圆钮。因本机尚未接入实时语音 WebRTC 会话，**严禁伪装触发听写**！应二选一诚实呈现（推荐方案 A）：
       - **方案 A（推荐，像素 1:1 + 诚实置灰）**：显示官方波形圆钮，`disabled={true}`（`opacity: 0.38`），`aria-label="开始新的语音聊天（暂不支持）"`，`data-tooltip="实时语音聊天暂不支持"`；一旦输入任意字符或附件，立即切换为可点击的实心发送按钮 **`↑`（`发送`）**。
     - **空闲且有草稿**：白色实心圆（浅色黑圆）+ **`↑` 发送**（触发 `turn/start`，新建会话时先 `thread/start`）。
     - **流式运行中且无草稿**：**`■` 停止**（触发 `turn/interrupt`）。
     - **流式运行中且有草稿**：显示 **`↑` 引导 / 排队**（按 `followUpMode` 显示 tooltip `引导` 或 `排队`，触发 `turn/steer` 或 `thread/queue/add`）+ **`■` 停止**（触发 `turn/interrupt`）。
2. **排队消息托盘（`728869 @25196`）**：
   - 紧贴在会话输入框卡片正上方，柔和圆角容器（无粗重横幅，**禁止中英混排**）。
   - 逐条展示队列中的全部消息（支持超过 1 条时拖动或上/下调序 → `thread/queue/reorder`）；每条右侧提供简洁图标/按钮：
     - **`引导`**（tooltip：`提交，但不中断模型运行` → `turn/steer` + `thread/queue/delete`）
     - **`编辑消息`**（将消息回填输入框或行内编辑 → `thread/queue/update`）
     - **`删除排队的消息`**（`thread/queue/delete`，删除后支持撤销提示 `已恢复队列中的消息`）
   - 若因用户主动中断而暂停队列，顶部显示一行提示：`由于你中断了当前响应，队列已暂停` + **`继续`**（`thread/queue/start`）。
   - 当队列非空且正在压缩上下文（compacting）时，引导提示 `正在压缩，暂时无法使用“引导”。压缩完成后，你的消息将自动运行。`
3. **键盘与 IME 严格状态机（`993845 @483000..488500`）**：
   - **中文输入法（IME）总闸**：所有 `Enter` / `Escape` / `Backspace` / `Tab` / 方向键处理前必须检查 `e.nativeEvent.isComposing || composingRef.current || e.nativeEvent.keyCode === 229`，命中则直接放行给 IME 选字。
   - **Enter / 组合键**：
     - `composerEnterBehavior === "enter"`：`Enter` 提交（空闲 `turn/start`，流式按 `followUpMode` 走 `steer` 或 `queue`），`Shift+Enter` 换行，**`Ctrl/Cmd+Enter` 反转流式后续模式**（`queue` ↔ `steer`）。
     - `composerEnterBehavior === "cmdIfMultiline"`：单行 `Enter` 提交、多行需 `Ctrl/Cmd+Enter`，流式 `Ctrl/Cmd+Shift+Enter` 反转后续模式。
     - `composerEnterBehavior === "cmdAlways"`：`Enter` 换行、`Ctrl/Cmd+Enter` 提交，流式 `Ctrl/Cmd+Shift+Enter` 反转后续模式。
   - **Escape 优先级链（`eo.WO`）**：
     1. 若正在语音听写 → 中止听写并阻止冒泡；
     2. 若任意弹层/自动补全打开 → 关闭弹层并将焦点归还触发器或编辑器；
     3. 若当前会话流式运行中且焦点在输入框（且无活跃审批卡/终端焦点）→ 触发停止当前轮次（`onInterruptTurn`，忽略长按 `e.repeat`）并保持输入框焦点；
     4. 否则失焦（或关闭浮窗）。
   - **空编辑态 `Backspace`（`eo.Gk`）**：当光标在位置 0 且选区为空、且 `planMode === true` 时，按 `Backspace` 自动退出计划模式回到默认模式。
   - **空编辑态 `ArrowUp`**：当输入框为空且存在排队消息时，按 `↑` 快速编辑队尾排队消息（或在有历史发送草稿时回溯）。
   - **大段粘贴转附件芯片**：粘贴超长纯文本（例如 `>= 4000` 字符或 `>= 80` 行）时转为可展开/恢复/移除的「粘贴的文本」芯片，避免卡死 `<textarea>`。

---

## 4. 本项目现状法医级逐项差距矩阵

### 4.1 UI 与像素差距（Pixel & Visual Gaps）

| 差距 ID | 级别 | 精确源码位置 | 当前缺陷 | 官方 `26.1120.6357.0` 基准 |
|---|---|---|---|---|
| **`P09-UI-01`** | **P0** | [ComposerBox.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.tsx#L1068-L1396)<br>[styles.css](file:///d:/Repos/codex-desktop-native/src/styles.css#L2637-L2657) | **会话页（Thread）误套双层顶棚盒**：`.codex-two-tier-composer`（非 `.home`）在输入卡外部包裹带边框/内边距 `4px 4px 0` 的容器，且把「本地 / 项目 / 分支」堆在输入框**上方**，输入框圆角 `18px`、按钮 `30px` | 会话页为**单层 `22px` 圆角输入卡**（与首页主卡完全同一套 `#363636` / `#ffffff` 表面、阴影和 `28px` 控件），**`ComposerUtilityBar` 无边框透明行位于输入框正下方** |
| **`P09-UI-02`** | **P0** | [styles.css](file:///d:/Repos/codex-desktop-native/src/styles.css#L1979-L2021)<br>[ComposerAutocomplete.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerAutocomplete.tsx#L148-L186) | **`/` 与 `@` 弹层样式严重走样**：宽仅 `360px`、`left: 14px`、`border-radius: 10px`、`max-height: 250px`、描述靠 `margin-left: auto` 挤到右端，且所有斜杠命令共用 1 个 `<SparklesIcon />` | 全宽 **`calc(100% - 10px)`（`726px`）**、`border-radius: 16px`、`max-height: 310px`、`bottom: calc(100% + 8px)`；每项专属 16px 图标 + 加粗中文标题 + **紧跟的行内灰色描述** + 右端 `>` 子菜单箭头或来源标签 |
| **`P09-UI-03`** | **P0** | [styles.css](file:///d:/Repos/codex-desktop-native/src/styles.css#L7439-L7450)<br>[styles.css](file:///d:/Repos/codex-desktop-native/src/styles.css#L2637-L2791) | **暗色/浅色主卡表面色与阴影偏差**：暗色卡片用 `--bg-composer-surface` + 外描边+重外阴影 `0 4px 20px rgba(0,0,0,0.32)`；聚焦时 `border-color` 跳变 | 暗色 `#363636` + **`inset 0 0 1px 0 rgba(255,255,255,0.20)`**（无外粗阴影）；浅色 `#ffffff` + 三层超柔阴影 |
| **`P09-UI-04`** | **P1** | [styles.css](file:///d:/Repos/codex-desktop-native/src/styles.css#L3098-L3158)<br>[ModelSelector.css](file:///d:/Repos/codex-desktop-native/src/components/ModelSelector.css#L28-L38) | **弹层尺寸与方向错配**：权限弹层宽 `340px`（官方 `278px`，宽出 62px）；滑块卡宽 `271px`（官方 `256px`）、滑块轨道高 `28px`（官方 `32px`）；首页顶棚的位置/项目弹层向上弹出遮挡 Hero（官方在空间允许时贴合顶棚向下展开，高 ~105-109px） | 严格校准：权限 `278px`、位置 `262px`、项目 `260px`、推理滑块 `256×98px`（轨道 `32px`）、全部弹层 `border-radius: 16px` + 毛玻璃半透表面 |
| **`P09-UI-05`** | **P1** | [ComposerBox.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.tsx#L1086)<br>[ComposerBox.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.tsx#L1648)<br>[ModelSelector.tsx](file:///d:/Repos/codex-desktop-native/src/components/ModelSelector.tsx#L24-L35) | **多处中文文案与官方 `zh-CN` 错配**：首页位置写 `本地`（官方 `此计算机`）；会话占位符写 `随心输入 (@ 引用文件或技能，/ 快捷命令)`（官方 `提出后续变更要求`）；项目菜单底部写 `添加本地项目文件夹...`（官方 `新建项目`）；推理档把 `极低/轻度/Max/Ultra` 误译为 `最少/低/最高/极限`；听写写 `语音听写`（官方 `听写`） | 全部严格对齐第 2.3 节官方 `zh-CN` 精确词表 |
| **`P09-UI-06`** | **P1** | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L9985-L10025) | **排队托盘视觉陈旧且中英混排**：`下一步 Up next`、`引导到当前轮 (Steer)`、`+N 项排队中`，仅显示首条 | 对齐官方 `728869` 紧凑多行队列托盘：纯中文 `引导` / `编辑消息` / `删除排队的消息` / 中断暂停态 `继续` |
| **`P09-UI-07`** | **P1** | [ComposerBox.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.tsx#L1173-L1217) | **项目芯片缺清除按钮 + 项目下拉堆砌路径**：选定项目后芯片上无法悬停一键清除（`不在项目中工作`）；下拉每行都强制展示冗长 Windows 路径 | 悬停项目图标显现 `×` 清除按钮（`不在项目中工作`）；项目下拉默认单行项目名，仅同名冲突时显示父目录消歧（`uaLq#Y`） |

### 4.2 交互与动作差距（Interaction & Action Gaps）

| 差距 ID | 级别 | 精确源码位置 | 当前缺陷 | 官方 `26.1120.6357.0` 基准 |
|---|---|---|---|---|
| **`P09-ACT-01`** | **P0** | [ComposerBox.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.tsx#L1400-L1579)<br>[ComposerAutocomplete.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerAutocomplete.tsx#L46-L115) | **`+` 与 `@` 分裂为两套互不一致的菜单**：`+` 打开静态硬编码面板，`@` 只搜文件和技能且样式完全不同 | 合并为**一套统一上下文弹层**（`+` 与 `@` 共享组件、数据结构与键盘导航），包含 `添加 / 文件 / 插件 / 应用` |
| **`P09-ACT-02`** | **P0** | [ComposerBox.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.tsx#L793-L818) | **完全缺失 `$` 技能/提示词自动补全弹层**：输入 `$` 毫无反应 | 新增 `$` 触发分支，展示已安装/可用技能与右侧来源，选中插入并记录结构化技能引用 |
| **`P09-ACT-03`** | **P0** | [ComposerBox.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.tsx#L1850-L1865) | **空态右下角实时语音波形按钮假冒触发听写**：点击与左侧麦克风按钮完全重复 | 诚实置灰（`disabled`，tooltip：`实时语音聊天暂不支持`），严禁假触发听写 |
| **`P09-ACT-04`** | **P1** | [ModelSelector.tsx](file:///d:/Repos/codex-desktop-native/src/components/ModelSelector.tsx#L482-L499) | **滑块卡右上角 `↻` 按钮功能做错**：做成了「最近模型配置」 | 改为官方 **`重置为默认`**（`aria-label="重置为默认"`），一键恢复默认模型与默认推理档；`Ctrl+Shift+M` 仍可打开最近配置视图 |
| **`P09-ACT-05`** | **P1** | [ComposerBox.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.tsx#L972-L1033) | **键盘/Escape/Backspace 状态机缺失**：流式态按 `Escape` 不能停止当前轮次；空输入框按 `Backspace` 不能退出计划模式；空输入框按 `ArrowUp` 不能编辑排队消息；大段粘贴不转附件芯片 | 实现官方 `993845 @483000..488500` 完整 `Escape` 优先级链、`Backspace` 退计划模式、`ArrowUp` 编队尾消息、长文本粘贴转可展开/恢复附件芯片 |
| **`P09-ACT-06`** | **P1** | [ComposerBox.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.tsx#L1168) | **0 项目时点击「选择项目」仍展开空下拉菜单** | 官方 `05` 实证：0 项目时点击「选择项目」直接打开新建项目弹窗（`ProjectEditDialog` / `onPickNewFolder`）；>=1 项目时展开搜索下拉 |

### 4.3 触发指令与 RPC Payload 差距（Triggered Command & RPC Gaps）

| 差距 ID | 级别 | 精确源码位置 | 当前缺陷 | 官方 `26.1120.6357.0` 真实协议 |
|---|---|---|---|---|
| **`P09-RPC-01`** | **P0** | [slashCommands.ts](file:///d:/Repos/codex-desktop-native/src/slashCommands.ts#L78-L84)<br>[App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L5151) | **`/compact` 未调用已有 RPC**：塞入假中文文本 `"/compact 请总结当前会话..."` | 调用 **`thread/compact/start`** (`{ threadId }`)；流式态拒绝并弹 toast「聊天期间无法使用 Compact」 |
| **`P09-RPC-02`** | **P0** | [slashCommands.ts](file:///d:/Repos/codex-desktop-native/src/slashCommands.ts#L42-L49)<br>[slashCommands.ts](file:///d:/Repos/codex-desktop-native/src/slashCommands.ts#L69-L76) | **`/review` 与 `/init` 均是假中文文本插入** | `/review` 在 Git 仓库下触发真实代码审查（`review/start` 或打开官方代码审查子菜单/流程）；`/init` 先查 `<cwd>/AGENTS.md` 存在性（存在则弹 `skippedToast`），不存在再提交官方 `AGENTS.md` 生成提示 |
| **`P09-RPC-03`** | **P0** | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L5550-L5564)<br>[App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L6424-L6434) | **内联 `@file` 与 `$skill` 未序列化进 `turn/start` / `turn/steer` / `thread/queue/add` 的 `input[]`** | 解析选中的 `@file` 与 `$skill` 引用，除保留文本外同步写入结构化 `{ type: "mention", name, path }` 项（且与 `attachedFiles` 去重） |
| **`P09-RPC-04`** | **P0** | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L5751-L5778) | **普通本地会话 `turn/start` 漏传 `collaborationMode`**，关闭计划模式时也不下发 `mode: "default"` | 对齐 `49792#iZ`：在 `turn/start` 显式携带 `collaborationMode`（计划开 `mode: "plan"`，关 `mode: "default"`，内含 `settings: { model, reasoning_effort, developer_instructions: null }`），并保持 `thread/settings/update` 一致 |
| **`P09-RPC-05`** | **P1** | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L7394-L7521)<br>[slashCommands.ts](file:///d:/Repos/codex-desktop-native/src/slashCommands.ts#L30-L339) | **多项官方 Slash 动作退化或缺失**：`/status` 只弹 toast；`/mcp`、`/project`、`/memories` 直接跳走页面；`/fork`、`/model`、`/reasoning` 缺内联子菜单；`/approve` 未调 `thread/approveGuardianDeniedAction`；缺 `/delete`（`thread/delete`）与 `/prompts:<id>`；缺全部上下文门控与 `requiresEmptyComposer` | 逐项对齐第 3.3 节真值表：补齐 `/status` 弹窗、`/mcp` 子菜单（`mcpServerStatus/list`）、`/model`/`/reasoning`/`/project`/`/fork` 内联子菜单、`/memories` 弹窗（`thread/memoryMode/set`）、`/autoreview`（`thread/approveGuardianDeniedAction`）、`/delete`、`/prompts:<id>` 与严格门控 |
| **`P09-RPC-06`** | **P1** | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L6315-L6460) | **排队托盘缺失编辑与排序 RPC**：仅接通 `list / add / delete / start`，未接通 `thread/queue/update` 与 `thread/queue/reorder` | 接入 `thread/queue/update`（编辑排队消息）与 `thread/queue/reorder`（上移/下移/拖拽排序），并在中断暂停态提供「继续」恢复入口 |

### 4.4 必须剥离的自造轮子清单（Custom Wheels to Strip）

| 自造轮子项 | 当前所在文件与行号 | 处置方式 |
|---|---|---|
| `+` 菜单中的「操控桌面应用 (`@电脑`)」 | [ComposerBox.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.tsx#L1493-L1510) | **直接删除**（官方 `26.1120` 无此菜单项） |
| `+` 菜单中把「最近聊天」塞入并直接跳转离开 | [ComposerBox.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.tsx#L1559-L1575) | **直接删除**（官方 `+` / `@` 仅添加上下文，不切换对话） |
| 顶栏右上角黄色 `⚡ Fast` 自造胶囊 | [ComposerBox.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.tsx#L1383-L1394) | **直接删除**（官方将 ⚡ 图标内嵌在模型触发器文本前） |
| 9 个非官方斜杠命令（`/test`、`/terminal`、`/diff`、`/queue`、`/steer`、`/resume`、`/hotkey-new`、`/cloud`、`/cloud-environment`）+ 重复的 `/speed` | [slashCommands.ts](file:///d:/Repos/codex-desktop-native/src/slashCommands.ts#L94-L339) | **从斜杠命令注册表移除**（保留各自原生入口/快捷键，不污染官方 `/` 清单；同步更新单测） |
| 空态波形圆钮假冒触发语音听写 | [ComposerBox.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.tsx#L1850-L1865) | **删除假触发**，改为诚实置灰的实时语音槽位 |
| `/ide` 空焦点假动作、`/feedback` 假指引 toast | [App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L7456-L7458)、`#L7519-L7521` | **移除假实现**：`/ide` 仅在 IDE 已连接时可见（当前未连直接隐藏/置灰）；`/feedback` 诚实置灰提示暂未接入 |

### 4.5 暂不支持能力的诚实置灰清单（零假 UI）

| 能力 | 官方位置 | 诚实处理策略 |
|---|---|---|
| **实时语音聊天（Realtime Voice Chat）** | 空输入右下角白色圆形波形按钮 | 保留官方位置与外观，`disabled={true}` + tooltip `实时语音聊天暂不支持`；输入任意草稿或附件后立即变为可点击的实心发送按钮 `↑` |
| **绘图草图（`/sketch` & `+` 菜单 `绘图`）** | `+`/`@` 菜单及 `/` 菜单 | 保留官方条目并 `disabled={true}` + tooltip `绘图画板暂不支持`（或按能力门控隐藏） |
| **远程位置（`远程 >`）** | 位置下拉（`此计算机` 下方） | 当无已连接远程主机时显示 `远程` 并 `disabled={true}` + tooltip `未连接任何远程主机`（与 P07 项目弹窗策略完全一致） |
| **发送反馈（`/feedback`）** | `/` 菜单 | 未接入官方反馈接口时 `disabled={true}` + tooltip `反馈通道暂未接入`，严禁弹假 toast |
| **IDE 上下文（`/ide-context`）** | `/` 菜单 | 仅在 IDE 桥 `connected` 时启用；未连接时隐藏（与官方 `993845#dR` `enabled: "connected"===u` 完全一致） |

### 4.6 已高度对齐、必须复用保护的既有资产

以下模块经核验已与官方 `26.1120` 行为高度一致，实施阶段**直接复用、勿推倒重造**：
- **`ComposerContextUsage`**（[TokenUsageMeter.tsx](file:///d:/Repos/codex-desktop-native/src/components/TokenUsageMeter.tsx#L53-L84)）：`12px` 极简圆环 + 官方 `zh-CN` 3 行悬浮提示已 100% 匹配 `993845#lz`。
- **`src/executionPolicy.ts`**：`ask` / `auto` (`approvalsReviewer: "auto_review"`) / `full` (`dangerFullAccess`) 与 `49792` 完全一致，且 `App.tsx:10377` 已有**完全访问确认弹窗**。
- **`ComposerHookReview`**（[ComposerHookReview.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerHookReview.tsx)）、**`AppshotAttachment`**、**`WorkModelPicker`**、**`useHomeCloudComposer`** 与 **`ThreadGoalBanner` / `ThreadGoalModal`**：保留既有契约与回归脚本通过。

---

## 5. 非重叠并行实施轨道与文件归属（与 P10 输出区完全解耦）

为保证与 P10（主界面输出流）完全并行无冲突，P09 全部实施严格限定于 Composer 输入侧文件，**绝不触碰** `ThreadActivityTimeline.*`、`CommandExecutionCard.*`、`UserMessageBubble.*`、`FileChangeCard.*`、`TurnDiffPanel.*`、`Markdown*`、`ApprovalCenter.*` 等输出区文件：

### Track I1 — Composer 双拓扑外壳、视觉 Token 与弹层像素校准
- **负责内容**：
  1. 拆分 Home（上置 `UtilityBarSlot` 顶棚）与 Thread（干净 `22px` 单卡 + 下置无框透明 `ComposerUtilityBar`）的布局与 CSS（彻底消灭会话页双层套娃盒）。
  2. 校准明/暗主卡底色（Dark `#363636` + `inset 0 0 1px 0 rgba(255,255,255,0.20)`；Light `#ffffff` + 三层阴影）、所有控件统一 `28×28px`、弹层精确宽度（权限 `278px`、位置 `262px`、项目 `260px`、滑块 `256×98px`、全宽菜单 `calc(100% - 10px)` × `max 310px`、`r=16px`）。
  3. 修正首页芯片文案（`此计算机`、项目芯片悬停清除 `×` `不在项目中工作`、0 项目点击直接新建、项目下拉仅重名消歧、底部 `+ 新建项目`、`远程` 无主机诚实置灰）、移除黄色 `⚡ Fast` 自造徽标、空态实时语音圆钮改为诚实置灰、会话占位符改为 `提出后续变更要求`。
- **独占文件**：
  - `src/components/ComposerBox.tsx`（壳结构、顶棚/底栏、位置/项目/权限/主按钮）
  - `src/components/ComposerBox.css`（新增独立样式文件，承接并收敛 `src/styles.css` 中的 Composer 样式，减少与 `App.tsx` / 输出区的 `styles.css` 合并冲突）

### Track I2 — 统一 `+`/`@` 上下文弹层、`$` 技能弹层与结构化引用/粘贴芯片
- **负责内容**：
  1. 合并 `+` 菜单与 `@` 补全为同一套全宽统一上下文弹层组件（`添加 / 文件 / 插件 / 应用`），剥离 `@电脑` 与最近聊天自造项，将 `绘图` 诚实置灰。
  2. 新增 `$` 技能与提示词弹层（含右端来源标签）。
  3. 追踪编辑器中选中的 `@file` 与 `$skill` 结构化引用，抽离纯函数 `buildComposerTurnInput(...)` 供 `App.tsx` 在 `turn/start`、`turn/steer`、`thread/queue/add` 统一序列化为 `{ type: "mention", name, path }` + 去重。
  4. 新增大段粘贴文本（`>= 4000` 字符或 `>= 80` 行）转为可展开/恢复/删除的粘贴文本附件芯片。
- **独占文件**：
  - `src/components/ComposerAutocomplete.tsx`（升级为统一 `+`/`@`/`/`/`$` 全宽弹层，含内联子菜单 `>` 导航）
  - `src/components/ComposerAutocomplete.css`（新增）
  - `src/composerInputSerialization.ts`（新增纯逻辑模块：引用解析、粘贴芯片、结构化 `input[]` 构建）
  - `src/components/ComposerAttachmentChip.tsx`（补充粘贴文本芯片展示与恢复）

### Track I3 — 官方 `/` 斜杠命令真值表、上下文门控、内联子菜单与真实 RPC 接入
- **负责内容**：
  1. 重写 `src/slashCommands.ts` 对齐官方 `26.1120` 全量 28 项（中文标题、官方精确描述、专属图标标识、`requiresEmptyComposer`、上下文门控函数、子菜单声明、支持英文 ID 与中文标题双检索、按中文标题排序），彻底剥离 9 个自造命令 + 重复 `/speed`。
  2. 新增官方状态弹窗 `ComposerStatusDialog.tsx`（聊天 ID + 复制、模型、上下文用量、速率限制）与记忆弹窗 `ComposerMemoriesDialog.tsx`（`thread/memoryMode/set`）。
  3. 接入真实执行路径：`/compact` → `thread/compact/start`（流式提示不可用）；`/init` → 检查 `<cwd>/AGENTS.md` 后提交官方指南提示；`/review` → Git 基准检查 + `review/start` / 代码审查流程；`/mcp` → `mcpServerStatus/list` 子菜单；`/model` & `/reasoning` & `/project` & `/fork` → 内联子菜单；`/autoreview` → `thread/approveGuardianDeniedAction`；`/delete` → 确认后 `thread/delete`；`/prompts:<id>` → 读取 `~/.codex/prompts/*.md`。
  4. 补齐普通本地会话 `turn/start` 的 `collaborationMode` 显式传参。
- **独占文件**：
  - `src/slashCommands.ts`
  - `src/components/ComposerStatusDialog.tsx` / `.css`（新增）
  - `src/components/ComposerMemoriesDialog.tsx` / `.css`（新增）
  - `src/composerSlashController.ts`（新增纯协调/RPC 适配层，最小化 `App.tsx` 改动行数）

### Track I4 — 模型滑块校准、排队消息托盘重构与键盘/IME/Escape 状态机
- **负责内容**：
  1. 校准 `ModelSelector.tsx/.css`：修正 4 个错译推理档文案（`极低 / 轻度 / Max / Ultra`）、将右上角 `↻` 改为官方 `重置为默认`（`Ctrl+Shift+M` 保留打开最近配置）、宽度校准为 `256px`、轨道 `32px`、激活快速模式时在触发器显示 ⚡ 图标。
  2. 新增独立组件 `ComposerQueuedTray.tsx/.css` 替换 `App.tsx:9978-10025` 旧版 `floating-up-next-bar`：消除中英混排、支持多条列表、单条 `引导` / `编辑消息`（`thread/queue/update`） / `删除排队的消息`（`thread/queue/delete` + 撤销） / 上下排序（`thread/queue/reorder`）及中断暂停态 `继续` 横幅。
  3. 抽离 `src/composerKeymap.ts` 实现官方 `993845 @483000..488500` 的 `Escape` 优先级链、空输入 `Backspace` 退计划模式、空输入 `ArrowUp` 编辑队尾排队消息及统一 IME 保护。
- **独占文件**：
  - `src/components/ModelSelector.tsx` / `.css`
  - `src/components/ComposerQueuedTray.tsx` / `.css`（新增）
  - `src/composerKeymap.ts`（新增）

> **最小化 `src/App.tsx` 集成约定**：I1-I4 全部把逻辑封装在各自独立模块，最后由单一集成步（约 80 行薄胶水）在 `src/App.tsx` 接入 `composerSlashController`、`buildComposerTurnInput`、`ComposerQueuedTray`、`collaborationMode` 传参与 `ComposerBox` 新 props，彻底杜绝与 P10 的合并冲突！

---

## 6. 像素与功能验收计划

1. **自动回归门禁（全部必须退出码 0）**：
   - 既有 Composer 相关脚本更新并全绿：`verify-composer-keys.mjs`、`verify-composer-menus.mjs`、`verify-composer-drafts.mjs`、`verify-composer-attachment-drafts.mjs`、`verify-composer-drop.mjs`、`verify-composer-multiline.mjs`、`verify-composer-context-usage.mjs`、`verify-appshot-composer-input.mjs`、`verify-home-cloud-composer.mjs`、`verify-home-project-picker.mjs`、`verify-keyboard-composer.mjs`、`verify-unit-01-home-shell.mjs`。
   - 新增 P09 专项回归脚本 `scripts/verify-p09-composer-parity.mjs`：覆盖（a）官方 28 项 Slash 门控与 9 项自造轮子移除校验；（b）`/compact`、`/init`、`/review`、`/status`、`/mcp`、`/fork`、`/memories`、`/autoreview`、`/delete`、`/prompts:<id>` 触发动作断言；（c）`+`/`@` 统一弹层与 `$` 技能弹层序列化到 `turn/start.input` 断言；（d）`turn/start` 的 `collaborationMode` / `effort` / `serviceTier` / `approvalPolicy` / `approvalsReviewer` / `sandboxPolicy` 断言；（e）`Escape` 优先级链、`Backspace` 退计划模式、IME `isComposing`/`keyCode=229` 防误发断言；（f）排队托盘 `update`/`reorder`/`delete`/`steer` 状态机断言。
   - 构建与类型：`npx tsc --noEmit`、`npm run build`、`pwsh -NoProfile -File scripts/verify-all.ps1 -Fast`、`git diff --check`。
2. **隔离协议实测（隔离 `CODEX_HOME`，严禁污染 `~/.codex`）**：
   - 验证 `thread/compact/start`、`thread/queue/add|list|update|reorder|delete`、`thread/settings/update`（`collaborationMode`）、`mcpServerStatus/list`、`thread/memoryMode/set` 对接 `codex app-server 0.165.0` 的真实响应。
3. **像素级双主题对比（`1280×860 @1x` WebView2 实机 + PIL diff）**：
   - 对照 `.ref/parity/pixel-26.1120/reference/composer/` 下 `01`~`17`（Dark `#181818` & Light `#ffffff`）：
     - Home 静息 / 选项目 / 有文本 / `+` 菜单 / `/` 弹层 / 权限弹层 / 位置弹层 / 项目弹层 / 模型滑块卡；
     - Thread 静息单卡 + 下置无框 UtilityBar / `/` 弹层 / `@` 弹层 / `$` 技能弹层 / Git 分支切换 / Context 用量环 / 排队消息托盘；
     - 关键几何锚点（主卡宽 `736px`、空态高 `98px`、圆角 `22px`、底栏控件 `28px`、弹层宽度与 `r=16px`）目标偏差 `<= 1px`。
4. **原生 Windows Tauri 交互验收**：
   - 中文输入法（微软拼音）选字 `Enter` / `Escape` / `Backspace` 零误触发；
   - 弹层关闭后焦点精确归还触发器或编辑器；
   - 文件/图片拖拽与超长文本粘贴芯片；
   - 终端聚焦时 `Escape` 与快捷键不与 Composer 冲突。
