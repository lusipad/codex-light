# P02 对话工作台（Thread Workbench）— 官方 `26.1120` 深度取证与实施蓝图（Step A）

> **执行规范**：[逐界面交互对齐规则](../../INTERACTIVE-PARITY-STANDARD.md) · [AGENTS.md](../../../AGENTS.md)
> **单元状态**：**Step A 调研与蓝图完成（待进入 Step C 并行实施）**
> **适用范围**：P02 对话主视图两项核心用户反馈缺口——**(A) 命令执行与活动流折叠分组**、**(B) 会话顶栏右上角工具区重构**
> **最后更新**：2026-11-30

---

## 1. 官方取证基线与只读证据锚点

| 维度 | 官方只读基线（严禁修改） |
|---|---|
| 版本 / Build | Windows 官方 Codex App **`26.1120.6357.0`**（package `26.1120.50957`，`codexBuildNumber 30866`） |
| Webview 资源根目录 | `D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\assets\` |
| 中文语言包（精确键值对） | `locales/keys.4f006d52a0676d42.json.codex-gzip`（42,876 键索引）+ `locales/zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip` |
| 桌面资源参照 | `D:\Repos\codex-desktop-native\.ref\reference-desktop-26.1120\app\resources\app.asar` |
| 用户实机反馈截图 | 1. 命令流卡片堆叠：`media_1796054214206_f7ef6b03.jpg`（用户原话：「这种已运行命令之类的，应该不用展示吧；看看 codex app 怎么做的」）<br>2. 顶栏右上角工具区：`media_1796054531159_2fd7395b.png`（用户原话：「这块功能区的表现和 codex app 也存在很大差异，要调整」） |

### 核心官方 Chunk / Module 检索锚点

| 模块职责 | 官方 Chunk 文件 | Module ID / 检索锚点 | 关键行为摘要 |
|---|---|---|---|
| **A1. `commandExecution` → `exec` 拆分与映射** | `async/49792.d8d33ace73.js` | `KnMC`（`@5376250`）、`C4Sc.uw`（`@5365316`）、`G3U9.Q`（`@5398236`） | 按 `commandActions` 逐项拆分生成独立 `exec` 项；仅当为空或 `declined` 时回退 `{type:"unknown", cmd: n.command}` |
| **A2. Shell 识别与包装剥离 / 展开终端盒** | `async/407859.bb57f12697.js`<br>`async/976185.d6427dfaa7.js` | `PuGl`（`@324062`）、`kq2V`（`@532378`）、`EWyk`（`@182553`） | `kq2V.V` 识别 `pwsh.exe`/`powershell.exe`/`cmd.exe`/`bash`/`zsh`/`sh` → 展示名 `PowerShell`/`cmd`/`bash`；`PuGl` 剥离 shell 包装并仅在**展开后**显示带边框的终端盒（`rounded-lg border border-strong bg-secondary-soft-alpha`） |
| **A3. 可分组判定与探索连续合并** | `async/990214.12d3fdf6e7.js`<br>`async/407859.bb57f12697.js` | `NQNw`（`@9140`）、`EeZ9`（`@518095`）、`hNWF`（`@211214`）、`udV3`（`@125365`） | `NQNw.c` 将 `exec`/`patch`/`web-search`/`mcp-tool-call`/`dynamic-tool-call` 标记为 `"groupable"`；`udV3` 合并连续 `groupable` 项为 `agent-activity-group`；`EeZ9.G` 将 `read`/`search`/`list_files` + 夹杂的 `reasoning` 合并为 `exploration` |
| **A4. 活动组单行摘要与流式态** | `async/407859.bb57f12697.js` | `zUHW`（`@138912`）、`toTV`（`@150388`）、`dI55`（`@289687`） | `zUHW.w` 聚合计数并生成紧凑摘要片段（如「已读取文件」「运行了命令」「编辑了一个文件」）；流式进行中展示单行 shimmer（`正在运行 {command}` / `正在读取 ...`），完成后收敛为无边框单行摘要，默认**折叠** |
| **A5. 单条命令无边框行与细节级别** | `async/407859.bb57f12697.js`<br>`async/102734.cdd4b920b9.js`<br>`async/49792.d8d33ace73.js` | `CrhD`（`@297118`）、`MFk9`（`@32742`）、`K5Kt`（`indented-NdDHUk steps-SF26rj`）、`r8WG`（`@7926999`） | 单个命令行也通过 `MFk9.o` 渲染为**无背景、无边框单行披露**（`text-text/40 group-hover/activity-header:text-default`），默认折叠；`r8WG` 定义 `STEPS_COMMANDS`（编码模式默认）与 `STEPS_PROSE`（日常模式默认，隐藏原始命令文本） |
| **A6. 轮次级自动折叠（Worked for）** | `async/407859.bb57f12697.js`<br>`async/143320.64bcb93400.js` | `lAsD`（`@194307`）、`SISf`（`@521668`）、`getw`（`@190134`）、`XSEO`（`@35087`） | 最终回答开始且未取消时（`hasFinalAssistantStarted && !isTurnCancelled`），所有前置探索/命令/工具调用/中间说明自动折叠为单行无边框触发器 `data-turn-disclosure-button`（`用时 {time}` + 旋转 90° 小箭头） |
| **A7. 活动轨与缩进 CSS** | `async/ff0cc5cdd853.css`<br>`async/4ff0598cbb79.css` | `.summary-fnAD_7`、`.indented-NdDHUk.steps-SF26rj`、`.stack-eQ550z` | 展开后的步骤列表通过左缩进 `24px` + 左侧 `1px solid var(--color-border)` 竖线呈现层级，无嵌套卡片盒 |
| **B1. 统一工作区顶栏右槽结构** | `async/544865.fbb3998f02.js`<br>`async/808229.99ba78abf5.js`<br>`async/518418.5a8a6da7e7.js` | `eA`/`PpxR.B`（`544865 @42000..54000`）、`HGlA`（`808229 @98492..99700`）、`CCa2`/`OS8d`（`518418 @92000..94000`） | 顶栏右侧严格由 3 个区域组成：`[eN: 单一「更多 …」菜单]` + `[slot thread / threadSummary: 分享(按权限)、摘要(list-circle)、企业用量表(按门控)]` + `[eb/CCa2: 侧边面板/标签页切换]` |
| **B2. 更多（`…`）溢出菜单项与顺序** | `async/129241.106df42216.js`<br>`async/948973.ab8f9e03bc.js`<br>`async/49792.d8d33ace73.js` | `ddV8`（`@9454`）、`eP5h`（`@8345`）、`kB0c`（`@5502075`） | 单一 `…` 触发器（`aria-label="聊天操作"`，tooltip=`"更多"`），按 `organization / continuation / copy / window / lifecycle` 分组 |
| **B3. 摘要面板与环境操作真实归属** | `async/728869.3fb9466725.js`<br>`async/49871.6aa769a2b4.js` | `fDT1`（`@327413`）、`lY`/`rB`（`@546557`, `@595473`）、`W4GL`（`49871 @17794`） | **关键发现**：`EnvironmentActions`（`rB`）在官方 `26.1120` 中**嵌套在「摘要」面板（`local-thread-summary-panel-toggle`）的环境项子菜单内**，绝不作为独立 `…` 按钮摆在顶栏；摘要触发图标为 `list-circle-light-20` 而非滑块图标 |
| **B4. 上下文占用指示器真实归属** | `async/993845.87872ed7a7.js`<br>`async/129241.106df42216.js` | `lz`（`993845 @139362`）、`Gsol`（`129241 @33173`） | **关键发现**：上下文窗口占用（12px 极简圆环 + 悬浮提示，无百分比文字）**仅位于 Composer 底部**（`composer.contextUsageIndicator`），**绝不**在顶栏显示大号 `59%` 胶囊 |
| **B5. 底部面板迁移与工具栏尺寸 Token** | `async/49792.d8d33ace73.js`<br>`async/972521.6cec9fea8c.js`<br>`async/4ff0598cbb79.css` | `@8281505`（topology 迁移）、`Sm6l`（`size:"toolbar"`）、`.button-toolbar`、`.conversation-header-control` | 官方 `26.1120` 已将旧 `bottom` 面板合并进右侧统一面板标签页（终端通过 `Ctrl+J` / `Ctrl+\`` 或右侧面板打开）；顶栏高 `--height-toolbar: 46px`，工具栏按钮统一 `28×28px`（`calc(var(--spacing) * 7)`）、间距 `6px`（`--spacing-toolbar-action`）、图标 `16px`、圆形/圆角 ghost 悬浮态 |

---

## 2. 官方 `26.1120` 精确简体中文（`zh-CN`）文案表（禁止从英文猜测）

以下全部提取自 `keys.4f006d52a0676d42.json.codex-gzip` → `zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`：

### 2.1 活动流、命令与轮次折叠文案（Track A）

| 官方 Message ID | 官方精确 `zh-CN` 译文 | 适用场景 |
|---|---|---|
| `localConversation.workedFor.v2` | `用时 {time}` | 轮次完成后顶层活动折叠触发器 |
| `localConversation.working` | `处理中` | 轮次进行中（<1s 或无活动明细） |
| `localConversation.workingFor` | `处理中，已用时 {time}` | 轮次进行中（>=1s） |
| `localConversation.paused` | `已暂停` | 轮次暂停态 |
| `localConversation.userStopped` | `你已停止` | 用户中断且无计时 |
| `localConversation.userStoppedAfter` | `你已停止，已用时 {time}` | 用户中断且有计时 |
| `localConversation.workActivity` | `活动` | 未知计时兜底标签 |
| `localConversation.agentActivity.groupWorking` | `处理中` | 活动组在工具间隙的默认标签 |
| `localConversation.agentActivity.runningCommand` | `正在运行 {command}` | 活动组流式态（`STEPS_COMMANDS`） |
| `localConversation.agentActivity.runningCommandGeneric` | `正在运行命令` | 活动组流式态（`STEPS_PROSE`） |
| `localConversation.agentActivity.editingFiles` | `正在编辑文件` | 文件修改流式态 |
| `localConversation.agentActivity.completed` | `已完成` | 组完成兜底 |
| `localConversation.agentActivity.summary.readFiles.leading` | `已读取文件` | 组摘要首项（探索/读/搜/列） |
| `localConversation.agentActivity.summary.readFiles` | `读取文件` | 组摘要后续项 |
| `localConversation.agentActivity.summary.commands.leading` | `{count, plural, one {运行了命令} other {运行了命令}}` | 组摘要首项（命令） |
| `localConversation.agentActivity.summary.commands` | `{count, plural, one {运行了命令} other {运行了命令}}` | 组摘要后续项 |
| `localConversation.agentActivity.summary.editedFiles.leading` | `{count, plural, one {编辑了一个文件} other {编辑了文件}}` | 组摘要首项（改文件） |
| `localConversation.agentActivity.summary.editedFiles` | `{count, plural, one {编辑了一个文件} other {编辑了多个文件}}` | 组摘要后续项 |
| `localConversation.agentActivity.summary.calledTools.leading` | `{count, plural, one {调用了一个工具} other {调用了工具}}` | 组摘要（未命名 MCP / 动态工具） |
| `localConversation.agentActivity.summary.webSearch.leading` | `已搜索网页` | 组摘要（联网搜索） |
| `toolSummaryForCmd.ranSpecificCommandWithoutElapsed` | `已运行 {command}` | 展开步骤内单条已完成命令 |
| `toolSummaryForCmd.ranSpecificCommandWithElapsed` | `已在 {elapsed} 内运行 {command}` | 带耗时的单条已完成命令 |
| `toolSummaryForCmd.ranGenericCommandWithoutElapsed` | `已运行命令` | 通用/隐藏原始命令模式 |
| `toolSummaryForCmd.runningGenericCommandWithoutElapsed` | `正在运行命令` | 通用运行中 |
| `toolSummaryForCmd.stoppedSpecificCommandWithoutElapsed` | `已停止 {command}` | 中断的命令 |
| `toolSummaryForCmd.stoppedGenericCommandWithoutElapsed` | `已停止命令` | 通用中断命令 |
| `toolSummaryForCmd.read` | `<verb>已读取</verb> {path}` | 读文件步骤 |
| `toolSummaryForCmd.searchedFor` | `<verb>已对</verb>“{query}”进行搜索` | 搜索查询（无路径） |
| `toolSummaryForCmd.searchedForInPath` | `<verb>已在</verb> {path} 中搜索“{query}”` | 指定路径搜索 |
| `toolSummaryForCmd.searchedForFiles` | `<verb>已搜索</verb>文件` | 通用搜索 |
| `toolSummaryForCmd.exploredFiles` | `<verb>已列出的</verb>文件` | 列出文件（无路径） |
| `toolSummaryForCmd.exploredFilesInPath` | `<verb>已列出</verb> {path} 中的文件` | 列出指定目录文件 |
| `codex.shell.commandLine` | `$ {command}` | 展开的终端代码盒命令行 |
| `codex.shell.copyCommand` | `复制命令` | 复制命令按钮 tooltip |
| `codex.shell.copyOutput` | `复制输出` | 复制输出按钮 tooltip |
| `codex.shell.noOutput` | `无输出` | 命令输出为空时占位 |
| `thinkingShimmer.default` | `正在思考` | 思考闪烁文案 |

### 2.2 顶栏工具区、菜单与上下文提示文案（Track B）

| 官方 Message ID | 官方精确 `zh-CN` 译文 | 适用场景 |
|---|---|---|
| `threadHeader.moreActions` | `聊天操作` | 单一 `…` 按钮 `aria-label` |
| `threadHeader.moreActions.tooltip` | `更多` | 单一 `…` 按钮悬浮 Tooltip |
| `localConversation.summaryPanel.togglePinned` | `摘要` | 摘要按钮（`list-circle` 图标）Tooltip 与 `aria-label` |
| `codex.sharedSnapshot.shareHeaderButton` | `分享` | 顶栏分享按钮（仅在 `shareAvailable` 为真时展示） |
| `threadWorkspace.layout.showTabs` | `显示标签页` | 右侧面板折叠时的顶栏最右切换按钮 |
| `threadWorkspace.layout.hideTabs` | `隐藏标签页` | 右侧面板展开时的顶栏最右切换按钮 |
| `thread.sidePanel.toggle` | `切换侧边面板`（或使用上述 `显示标签页`/`隐藏标签页`） | 侧边面板开关 |
| `codex.command.toggleTerminal` | `打开终端` | 终端命令/菜单名称 |
| `codex.command.newTab` | `新建标签页` | 工作台标签条新建标签页 |
| `codex.localConversation.changesSummary.title` | `更改` | 摘要弹层内「更改」入口 |
| `codex.localConversation.environmentSummary.environmentMenu` | `环境` | 摘要弹层内环境操作子菜单 |
| `chatgptConversations.summaryPanel.sources.title` | `来源` | 摘要弹层内「来源」分区标题 |
| `chatgptConversations.summaryPanel.sources.add` | `添加来源` | 摘要弹层内添加来源按钮 |
| `sidebarElectron.pinThreadShort` / `unpinThreadShort` | `置顶` / `取消置顶` | `…` 菜单项 |
| `sidebarElectron.renameThreadShort` | `重命名` | `…` 菜单项 |
| `threadHeader.moveToProject` | `移至项目` | `…` 菜单项 |
| `threadHeader.openSideChat` | `新建侧边聊天` | `…` 菜单项 |
| `threadHeader.forkActions` | `创建聊天分支` | `…` 分叉子菜单 |
| `threadHeader.forkIntoLocal` / `forkIntoSameWorktree` / `forkIntoWorktree` | `创建聊天分支` / `在同一工作树中创建聊天分支` / `在新工作树中创建聊天分支` | 分叉子菜单子项 |
| `sidebarElectron.addAutomation` / `editAutomation` | `添加计划任务…` / `编辑已安排的任务…` | `…` 菜单项 |
| `threadHeader.copyActions` | `复制` | `…` 复制子菜单 |
| `threadHeader.copyConversationMarkdown` | `复制为 Markdown` | 复制子项 |
| `threadHeader.copyWorkingDirectory` | `复制工作目录` | 复制子项 |
| `threadHeader.copyAppLink` | `复制深度链接` | 复制子项 |
| `threadHeader.openInNewWindow` | `在新窗口中打开` | `…` 菜单项 |
| `localConversationPage.openPrimaryTarget` | `打开方式` | `…` 打开方式子菜单 |
| `sidebarElectron.archiveThreadShort` | `归档` | `…` 归档项 |
| `composer.contextUsageIndicator.ariaLabel` | `上下文用量：{percent}%` | **Composer 底部** 12px 圆环 `aria-label` |
| `composer.contextWindowUsageLabel` | `背景信息窗口：` | Composer 底部悬浮提示首行 |
| `composer.contextWindowUsageStatusFull` / `StatusLeft` | `{usage}% 已用` / `{usage}% 已用（剩余 {remaining}%）` | Composer 底部悬浮提示次行 |
| `composer.contextWindowUsageTooltip` | `已用 {usedTokens}k 标记，共 {contextWindow}k` | Composer 底部悬浮提示三行 |

---

## 3. 双边逐项差距表（Official `26.1120` vs 本项目当前实现）

### 3.1 Track A — 命令执行与活动流折叠（对照截图 `media_1796054214206_f7ef6b03.jpg`）

| 差距 ID | 分级 | 维度 | 区域 / 控件 | 官方 `26.1120` 表现 | 本项目当前实现与缺陷 |
|---|---|---|---|---|---|
| **`P02-GAP-01`** | **S1** | `I1` `I5` | **连续命令/探索/工具调用分组折叠** | `NQNw`+`udV3`+`zUHW`+`toTV` 将连续 `exec`/`patch`/`web-search`/`mcp-tool-call` 合并为 **1 行无边框 `agent-activity-group` 摘要**（如 `已读取文件、运行了命令` / `运行了命令`），默认折叠；流式期间仅以单行 shimmer 展示当前活跃步骤，绝不铺满 6 个独立卡片 | `src/App.tsx:9577-9593` 直接逐项 `turn.items.map(...)`，每个 `commandExecution` 单独渲染一张大卡片；截图可见 6 条命令占满整屏 |
| **`P02-GAP-02`** | **S1** | `I1` `I5` | **轮次完成后自动折叠前置活动（Worked for）** | `lAsD`+`SISf`+`getw`+`XSEO`：当轮次进入最终回答且未取消时，前置全部思考/探索/命令/工具调用与中间说明自动收拢为 **1 行无边框披露按钮**（`用时 12 秒 ▸`，`data-turn-disclosure-button`），点击平滑展开带左侧竖线的步骤轨 | `src/App.tsx:9577-9659` 轮次结束后所有命令卡永久摊开在消息流中，思考块也独立渲染，无轮次级统一折叠 |
| **`P02-GAP-03`** | **S1** | `I2` | **折叠态命令/活动行视觉样式（无边框化）** | `MFk9`+`CrhD`：即使在展开的活动组内部，单条命令/读/搜行默认也是**透明无边框单行文本**（`text-tertiary`，hover 转 `text-default`，无背景、无 `1px` 框、无 `12px` 胶囊圆角）；**仅在点击展开某条命令详情时**才出现 `PuGl` 带边框终端输出盒 | `src/components/CommandExecutionCard.css:4-70` 对所有非 `read/search/listFiles` 命令强制渲染 `background + 1px solid border + border-radius: 12px + min-height: 34px + header-bg` 巨型圆角框；且点击后残留亮蓝焦点框（截图第一行清晰可见） |
| **`P02-GAP-04`** | **S1** | `I1` `I5` | **Windows PowerShell / Shell 包装剥离与语义识别** | `KnMC` 按 `commandActions` 逐项拆分；`kq2V` 识别 `pwsh.exe`/`powershell.exe`/`cmd.exe`/`bash`/`zsh`/`sh` 为壳类型（显示在展开盒顶部如 `PowerShell`）；`PuGl` 剥离 shell 包装展示真实子命令（`$ git status --short --branch`） | `CommandExecutionCard.tsx:12-17` 仅在 `commandActions.length === 1` 时识别语义，多动作或 `unknown` 直接原样输出 `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'git status --short --branch'`，大量冗余路径挤掉有效命令信息 |
| **`P02-GAP-05`** | **S2** | `I2` `I5` | **展开步骤轨缩进竖线 & 终端盒头部/复制按钮** | `.indented-NdDHUk.steps-SF26rj` 左缩进 `24px` + 左侧 `1px solid var(--color-border)` 竖线；展开的 `PuGl` 终端盒顶部显示壳名称（`PowerShell`/`bash`/`cmd`/`Shell`），命令行带 `$ ` 前缀及悬浮显现的「复制命令」「复制输出」图标按钮 | 当前展开后无壳名头栏、无 `$` 前缀、无快捷复制命令/输出按钮；无活动组垂直引导线 |
| **`P02-GAP-06`** | **S2** | `I1` `I2` | **助手轮次头标与中英混排状态文案** | 官方 `26.1120` 不在每条回答上方堆砌双语 `· 进行中 (Working...)` / `· 已暂停 (Paused)` / `· 异常 (Failed)`，统一用简洁中文状态（`处理中` / `已暂停` / `用时 {time}`） | `src/App.tsx:9531-9574` 显示 `Codex · 进行中 (Working...)`、`· 已暂停 (Paused)`、`· 异常 (Failed)`，与官方中文风格不一致 |
| **`P02-GAP-07`** | **S2** | `I2` `I4` | **鼠标点击焦点环与键盘 `:focus-visible` 隔离** | `MFk9` 仅 `:focus-visible` 呈现柔和焦点环；鼠标点击折叠/展开不残留亮蓝色边框 | 截图中鼠标点击第一张命令卡片后外框残留粗蓝边；展开/收起需确保仅 `:focus-visible` 显示焦点环，并保持 `ThreadFindBar` 的 `[data-command-expand]` 展开定位可用 |

### 3.2 Track B — 会话顶栏右上角工具区（对照截图 `media_1796054531159_2fd7395b.png`）

| 差距 ID | 分级 | 维度 | 区域 / 控件 | 官方 `26.1120` 表现 | 本项目当前实现与缺陷 |
|---|---|---|---|---|---|
| **`P02-GAP-08`** | **S0** | `I1` | **重复的 `…` 按钮（左右各一个）** | `PpxR.B`+`HGlA` 确保顶栏有且仅有 **1 个** `…`（「更多 / 聊天操作」）；`EnvironmentActions`（`rB`）嵌套在**摘要面板**环境行子菜单内，不占顶栏 | `src/App.tsx:8417` 渲染 `<EnvironmentActions />`（自带一个 `…` 按钮）+ `src/App.tsx:8474` 渲染 `<ThreadActionsMenu />`（第二个 `…` 按钮），左右夹着 `59%` 胶囊形成「`…  ○ 59%  …`」严重畸形 |
| **`P02-GAP-09`** | **S1** | `I1` `I6` | **顶栏冗余大号 `59%` 上下文胶囊** | `993845` (`lz`) 证明上下文窗口占用指示器**仅存在于 Composer 底部**（12px 极简圆环 + hover 提示）；顶栏绝不放 `59%` 胶囊（`Gsol` 是企业额度表，常规账号隐藏） | `src/App.tsx:8431-8471` 在顶栏保留旧版 `<TokenUsageMeter variant="compact" />`（20px 蓝环 + `59%` 文字），而 `src/App.tsx:7893` 已在 Composer 底部渲染了官方同款 `<ComposerContextUsage />`，双重重复且抢占顶栏视觉重心 |
| **`P02-GAP-10`** | **S1** | `I1` `I2` | **含义不明的滑块图标（`SlidersIcon`）→ 官方「摘要」按钮** | `728869` (`fDT1`) + `49871` (`W4GL`)：图标为 **`list-circle-light-16/20`**（左侧两圆点+右侧两短线），Tooltip 为 **`摘要`**，弹层内聚合「项目/环境（含本地环境运行操作与设置）」「更改」「来源」 | `src/App.tsx:8485-8517` 使用 `<SlidersIcon />`（音频调节滑块图标，语义模糊），Tooltip 写「项目与来源」，且未承载 `EnvironmentActions` |
| **`P02-GAP-11`** | **S1** | `I1` `I6` | **多余竖线 `\|` 与单窗格顶栏 `[+]` 新建标签页钮** | `544865` (`eA` / `eb` / `ev`) + `518418` (`CCa2`)：无竖线分隔符 `.header-action-divider`；单栏聊天顶栏最右侧是**侧边面板/标签页切换按钮**（`sidebar-light-16` 旋转 180°，`显示标签页` / `隐藏标签页`）；`[+]` 仅出现在已打开的工作区标签条内 | `src/App.tsx:8520-8534` 在顶栏硬塞 `\|` 竖线 + `<SquarePlusIcon />` `[+]`，缺少官方标志性的右侧面板切换图标（对比 `.ref/parity/interactive/P01/official/01-rest.png` 右上角） |
| **`P02-GAP-12`** | **S1** / **`DECISION`** | `I1` `I2` | **右上角超大深灰方块终端/底部面板按钮** | 官方 `26.1120`（`49792 @8281505`）已将旧底部面板合并进右侧统一面板，默认顶栏**无**常驻终端方块钮（终端走 `Ctrl+J`/`Ctrl+\`` 或工作区标签页） | `src/App.tsx:3073` 默认将 `bottomPanelLauncherVisible` 置为 `true`，且 `.window-chrome-icon-btn.active` 使其显示为突出沉重的深灰圆角大方块（见截图最右侧），与左侧按钮尺寸/圆角/重量完全不协调 |
| **`P02-GAP-13`** | **S2** | `I1` `I2` `I3` | **工具栏几何尺寸、间距、悬停态与分享按钮显隐** | `--height-toolbar: 46px`；按钮统一 `28×28px`（`size="toolbar"`, `uniform`）、`border-radius: 9999px`（Electron `.conversation-header-control`）或 `8px`、图标 `16px`、组内 `gap: 6px`（`--spacing-toolbar-action`）；`分享` 按钮仅在 `shareAvailable` 时出现，否则不渲染禁用幽灵钮 | 当前 `.main-top-navbar` 高 `50px`（`styles.css:560`），按钮高 `30px` 且横向 `padding: 0 8px` 宽度不统一（`token-meter-trigger` `28px`、`environment-actions-trigger` `28px`、`window-chrome-icon-btn` `30px`），视觉高低参差不齐 |
| **`P02-GAP-14`** | **S2** | `I1` `I3` | **`…` 溢出菜单项顺序与官方 `zh-CN` 措辞对齐** | `eP5h`（`948973`）固定 5 组顺序与精确中文文案（`创建聊天分支`、`复制为 Markdown`、`复制深度链接`、`打开方式`、`归档` 等） | `src/App.tsx:7550-7642` 中「分叉」子项文案为自造「当前工作区分叉 / 相同工作树分叉 / 新工作树中分叉」，「复制深层链接」「复制 Markdown」与官方「复制深度链接」「复制为 Markdown」有细微偏差；`triggerAriaLabel` 为「会话操作菜单」而非「聊天操作」 |

> **`P02-GAP-12` 取舍建议（向用户/协调者说明，默认采用推荐方案）**：
> - **官方现状**：`26.1120` 顶栏最右只有「切换侧边面板/标签页」钮，无底部面板常驻方块钮；终端可通过快捷键 `Ctrl+J` / `Ctrl+\`` 或打开右侧工作台标签页进入。
> - **推荐方案（完全兼容既有测试 `verify-terminal-command.mjs`）**：
>   1. 将 `bottomPanelLauncherVisible` 未设置时的默认值收敛为 `false`（即干净状态默认隐藏，**100% 匹配官方 `26.1120` 顶栏极简外观**），保留顶栏右键菜单与「设置」随时勾选显示底部终端按钮的能力（`desktop_state_get` 读回 `true` 时显示，且 `verify-terminal-command.mjs` 的全部断言保持 `PASS`）。
>   2. 即使显式开启底部面板按钮，其样式严格统一为 `28×28px` 圆形/柔和 ghost 按钮，彻底消除截图中的「巨型深灰方块」。
>   3. 顶栏最右侧新增官方 `26.1120` 标准 **工作台侧边面板切换按钮**（`sidebar-light-16` 旋转 180°，`显示标签页` / `隐藏标签页`，点击直接切换 `showRightDrawer`），一步直达更改/文件/终端/侧边聊天。

---

## 4. 精确实施规格蓝图

### 4.1 Track A：命令执行与活动流折叠规范

#### A1. `src/commandDisplay.ts`（新建纯工具模块，零 React 依赖）
实现严格对应官方 `kq2V` + `PuGl` + `C4Sc.uw` + `KnMC` 的命令解析与 shell 包装剥离：

1. **Shell 识别（`detectShellLabel(raw: string)`）**：
   - 匹配首 token（支持双引号/单引号路径如 `"C:\Program Files\PowerShell\7\pwsh.exe"`），取文件名小写后映射：
     - `pwsh`, `pwsh.exe`, `powershell`, `powershell.exe` → `"PowerShell"`
     - `cmd`, `cmd.exe` → `"cmd"`
     - `bash`, `bash.exe`, `git-bash.exe` → `"bash"`
     - `zsh`, `zsh.exe` → `"zsh"`
     - `sh`, `sh.exe` → `"sh"`
     - 其他 → `"Shell"`
2. **Shell 包装剥离（`unwrapShellCommand(raw: string)`）**：
   - 返回 `{ displayCommand: string; rawCommand: string; shellLabel: string; wasUnwrapped: boolean }`。
   - 支持规则（按序匹配，保留内层多行脚本与原义引号）：
     - **PowerShell / pwsh**：匹配 `^(?:["']?(?:[^"'\s]*[/\\])?(?:pwsh|powershell)(?:\.exe)?["']?)\s+(?:(?:-(?:NoProfile|NoLogo|NonInteractive|ExecutionPolicy\s+\S+|Sta|Mta|OutputFormat\s+\S+))\s+)*(?:-Command|-c)\s+([\s\S]+)$`（不区分大小写）
     - **cmd.exe**：匹配 `^(?:["']?(?:[^"'\s]*[/\\])?cmd(?:\.exe)?["']?)\s+(?:\/[a-z]\s+)*\/[ck]\s+([\s\S]+)$`（不区分大小写）
     - **POSIX bash/zsh/sh**：匹配 `^(?:["']?(?:\/bin\/|\/usr\/bin\/)?(?:zsh|bash|sh)["']?)\s+-(?:lc|c)\s+([\s\S]+)$`
   - 剥离外层成对引号（单引号 `'...'`、双引号 `"..."`、ANSI `$'...'`），还原 `\"` → `"`、`''` → `'`、`'"'"'` → `'`，去掉首部 `$ ` 提示符。
   - **必须验证的真实截图用例**：
     - `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'git status --short --branch'` → `displayCommand: "git status --short --branch"`, `shellLabel: "PowerShell"`
     - `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command "rg -n -i 'plcopen|validation'"` → `displayCommand: "rg -n -i 'plcopen|validation'"`, `shellLabel: "PowerShell"`
     - `"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'Get-Content -LiteralPath CLAUDE.md -TotalCount 80'` → `displayCommand: "Get-Content -LiteralPath CLAUDE.md -TotalCount 80"`, `shellLabel: "PowerShell"`
     - 无包装命令（如 `"raw command"`, `"npm test"`, `"rg needle src"`）→ **原样返回**，`wasUnwrapped: false`（保障 `verify-command-cards.mjs` 零破坏）。
3. **语义动作展开（`expandCommandItem(item: TurnItem)`）**：
   - 当 `item.status !== "declined" && item.status !== "interrupted"` 且 `Array.isArray(item.commandActions) && item.commandActions.length > 0` 时，按官方 `KnMC` 逻辑展开动作列表（单条保持原 `id`，多条以 `${id}:${idx}` 区分）；若 `commandActions` 为空或全部为 `unknown`，对 `displayCommand` 做只读探索启发式辅助识别（**仅用于活动组归类**，绝不篡改单卡在 `verify-command-cards.mjs` 中的合同）：
     - `Get-Content` / `cat` / `head` / `tail` / `sed -n` 读单文件 → 归类 `read`（若后端已给 `commandActions` 则以协议为准）
     - `rg --files` / `Get-ChildItem` / `ls` / `dir` / `find` → 归类 `listFiles`
     - `rg ` / `grep ` / `Select-String` → 归类 `search`
     - 其他（如 `git status`, `npm test`, `cargo test`）→ 归类 `command`

#### A2. `src/components/CommandExecutionCard.tsx` & `.css`（重构为官方 `CrhD` + `MFk9` + `PuGl`）
1. **折叠态统一无边框化**：
   - **所有** `CommandExecutionCard`（不仅 `read/search/listFiles`，也包括普通 `command`！）在折叠态均渲染为**透明背景、无边框、无圆角盒的单行披露**（`background: transparent; border: 0; border-radius: 0; margin: 2px 0; min-height: 24px; padding: 2px 0;`）。
   - 文字色彩遵循官方 `--agent-activity-summary-color: var(--text-tertiary)`（深色约 `rgba(255,255,255,0.52)`，浅色约 `rgba(26,28,31,0.52)`），Hover 行时升至 `var(--text-primary)`。
   - 左侧小图标 `14px`（`TerminalIcon` / 读文件 / 搜索 / 列表），右侧折叠小箭头 `12px`（默认 `opacity: 0.45` 或行悬浮 `opacity: 1`，展开旋转 `90deg` / `180deg`）。
   - 摘要行展示：
     - `read` / `search` / `listFiles`：保留官方中文（`已读取 {name}`、`已在 {path} 中搜索“{query}”`、`已列出 {path} 中的文件`）与可点击文件链接 `[data-agent-activity-file-link]`。
     - 普通命令：显示剥离 shell 包装后的短命令（如 `已运行命令 git status --short --branch`；保留 `.command-exec-summary` 与 `.command-exec-title` 两个 class 以 100% 兼容 `verify-command-cards.mjs`！当无 shell 包装如 `"raw command"` 时 `.command-exec-title` 仍为 `"raw command"`）。
2. **展开态终端盒（仅 `expanded === true` 时挂载）**：
   - `.command-exec-details` 使用官方 `PuGl` 外观：`margin-top: 6px; border-radius: 10px; border: 1px solid var(--cmd-border); background: var(--cmd-surface); overflow: hidden;`
   - 顶部轻量壳名称条（`.command-exec-shell-bar`，高度 `26px`，字体 `12px`，`text-tertiary`，左侧展示 `PowerShell` / `bash` / `cmd` / `Shell`，右侧放「复制命令」「复制输出」图标按钮，点击复制到剪贴板）。
   - 命令行区 `.command-exec-command`：单行/多行等宽字体，带柔和 `$ ` 提示符，展示剥离后的清晰命令（Hover 或 tooltip 可查看完整原始命令行）。
   - 输出区 `.command-exec-body`：`max-height: 180px`（对齐官方 `max-h-36` ~ `144px–180px`），等宽字体，细滚动条；无输出且已完成时显示 `无输出`。
   - 底栏 `.command-exec-footer`：仅 `!running` 时渲染（`✓ 成功` / `已停止` / `退出码 N`）。
3. **焦点与可访问性硬约束**：
   - `button:focus:not(:focus-visible) { outline: none; }` — 鼠标点击后绝不残留亮蓝色框！
   - 保留 `id={item.id ? "command-" + item.id : undefined}`、`data-command-expand`、`aria-expanded`、`aria-controls`，确保 `ThreadFindBar` 查找隐藏命令输出并自动展开跳转 100% 正常。

#### A3. `src/components/ThreadActivityTimeline.tsx` & `.css`（新建，对应官方 `udV3` + `zUHW` + `toTV` + `lAsD` + `SISf` + `getw`）
核心状态机与分组规则（纯函数导出便于单测）：

1. **项分类（`classifyTurnItem(item)`）**：
   - `groupable`（可并入活动组）：`commandExecution`/`command`/`execCommand`/`toolCall`、`reasoning`/`thought`、`fileChange`/`diff`/`file_change`、`webSearch`/`search`、`mcpToolCall`/`mcpCall`/`mcp`、`dynamicToolCall`/`functionCallOutput`。
   - `standalone`（独立项）：`agentMessage`/`assistantMessage`/`assistant`（区分中间说明与最终回答）、`plan`、`imageView`/`imageGeneration`/`image`、`collabAgentToolCall`/`subAgentActivity`、`contextCompaction`/`enteredReviewMode`/`exitedReviewMode`/`hookPrompt`/`sleep`、以及审批等待中的项（`hasPendingApproval` 项永远保持可见不折叠！）。
   - 忽略：`userMessage`/`user`/`patchAutoReviewDenial`。
2. **连续活动分组（`buildActivityUnits(items)`）**：
   - 将相邻的 `groupable` 项合并为一个 `{ kind: "activity-group", key, items }`；单条 `fileChange` 若带待审批请求则升格为 `standalone` 保证审批卡立即可见。
   - 为每个 `activity-group` 调用 `summarizeActivityGroup(group.items, isRunning)` 生成官方中文单行摘要：
     - **流式运行中（组内有进行中项）**：显示当前活跃单行（含 shimmer 动画）——例如：
       - 正在运行命令 → `正在运行 git status --short --branch`（超 64 字截断）或 `STEPS_PROSE` 模式下 `正在运行命令`
       - 正在搜索 / 读取 / 列出 → `正在搜索“plcopen”` / `正在读取 CLAUDE.md` / `正在列出文件`
       - 正在编辑文件 → `正在编辑文件`
       - 正在思考（无活跃工具）→ `正在思考`
     - **已完成/静息态**：按官方 `zUHW` + `localConversation.agentActivity.summary.*` 组合非零类别，以中文顿号 `、` 连接（最多展示关键类别，简洁克制）：
       - 仅探索/读/搜/列 → `已读取文件`（若仅 1 条 `read` 可直接展示 `已读取 CLAUDE.md`；多条合并为 `已读取文件` 或 `已读取 N 个文件`）
       - 仅命令 → `运行了命令`（多条合并为 1 行，点击展开看到全部剥离包装后的无边框步骤！）
       - 探索 + 命令 → `已读取文件、运行了命令`
       - 文件编辑 → `编辑了一个文件` / `编辑了多个文件`
       - 联网搜索 → `已搜索网页`
       - MCP / 工具调用 → `调用了工具` / `已使用 {server}`
       - 仅思考 → `已思考`（有耗时显示 `用时 {time}`）
   - **默认折叠态**：每个 `activity-group` 默认 `expanded = false`！点击单行摘要后展开，内部步骤列表包裹在 `.activity-steps-rail`（左缩进 `20px` + 左侧 `1px solid var(--border-subtle)` 竖线，对应官方 `.indented-NdDHUk.steps-SF26rj`），每个命令步以无边框 `<CommandExecutionCard />` 渲染！
3. **轮次级自动折叠（对应官方 `lAsD` + `SISf` + `getw`）**：
   - 判定条件：`hasFinalAnswer`（轮次已结束 `turn.status !== "running"` 且存在至少一条最终助手消息 `messages.length > 0`；或者流式状态下最后一个 `agentMessage` 位于全部活动项之后且已有实质文本）且 `!isTurnCancelled` 且 `hasCollapsibleWork`（存在至少 1 个前置活动组或中间说明消息）。
   - 当 `shouldAllowCollapse === true`：
     - **默认 `isCollapsed = true`**（除非用户手动点击展开，状态按 `turn.id` 记忆在 `expandedTurnActivities` 中，切换不闪烁）。
     - 折叠态仅渲染 **1 行无边框顶层披露触发器**（`data-turn-disclosure-button`, `aria-expanded={!isCollapsed}`）：
       - 文案：有耗时显示 `用时 {formatWorkedDuration(durationMs)}`（如 `用时 8 秒` / `用时 1 分 12 秒`），无耗时显示前置活动汇总（如 `已读取文件、运行了命令` 或 `活动`）；右侧带 `12px` 小箭头（收起 `rotate(0deg)` 朝右，展开 `rotate(90deg)` 朝下，transition `150ms ease`）。
     - **前置活动与中间说明全部收拢在触发器内，最终回答正文直接紧跟其后呈现！**（彻底解决截图 1 中 6 条命令卡片把用户提问和最终回答冲散的体验问题！）
     - 用户点击 `用时 X 秒 ▸` 后，平滑展开内部完整时间线（包含中间说明文字 + 各活动组或步骤轨），且若用户此时正在通过 `ThreadFindBar` 搜索命令输出，通过自定义事件或 `data-turn-disclosure-button` 自动展开父层与子命令卡片。
   - **轮次正在进行中（`isTurnInProgress === true`）**：
     - 不提前折叠当前正在执行的最新活动组，但已完成的多个连续命令/探索仍实时合并在**单一紧凑无边框活动行**中（如 shimmer 显示 `正在运行 git status --short --branch`，已跑完的 4 条不会各自变成 4 张大框堆满屏幕！）。
4. **助手轮次头标收敛（`P02-GAP-06`）**：
   - 保留 `Codex` 头像与名称；状态标签去掉中英混排括号，改为官方纯中文：`· 处理中` / `· 已暂停` / `· 未成功`（与 `localConversation.*` 一致）。

---

### 4.2 Track B：会话顶栏右上角工具区重构规范

#### B1. 目标控件清单与严格顺序（`src/components/ThreadHeaderToolbar.tsx` + `.css`）

在**本地对话路由（`activeRoute === "thread"`）**时，顶栏右上角 `.thread-header-toolbar` 从左到右仅渲染以下控件（无多余分割线、无重复 `…`、无 `59%` 胶囊、无 `[+]`）：

| 顺序 | 控件 | 显示条件 | 官方图标（16px） | `aria-label` / Tooltip | 行为 |
|---|---|---|---|---|---|
| **1** | **更多（聊天操作）** | 仅 `activeRoute === "thread" && activeThreadId` | `EllipsisIcon`（`…`） | `aria-label="聊天操作"` / Tooltip=`"更多"` | 打开唯一 `<ThreadActionsMenu />`（含官方 5 组精确中文文案与动态「打开方式」子菜单） |
| **2** | **分享**（可选） | 仅 `activeRoute === "thread" && activeThreadId && shareAvailable` | `ShareIcon`（上传/分享箭头） | `aria-label="分享"` / Tooltip=`"分享"` | 打开 `<ShareThreadDialog />`；`shareAvailable` 为假时**不渲染** |
| **3** | **摘要** | `activeRoute === "thread"` | **`SummaryListCircleIcon`**（官方 `W4GL` `list-circle-light-20` 双圆点+双横线） | `aria-label="摘要"` / Tooltip=`"摘要"` | 切换 `<ProjectSourcesPopover />`（内含项目名 + 嵌入式 `<EnvironmentActions />` + `更改` + `来源`） |
| **4** | **底部面板（可选偏好项）** | 仅当 `bottomPanelLauncherVisible === true && canShowBottomPanelLauncher`（**未配置时默认 `false`**） | `BottomPanelIcon` | `aria-label="显示/隐藏底部面板"` | 切换底部终端面板；严格使用相同 `28×28px` 轻量化按钮样式，绝非巨型深灰方块 |
| **5** | **工作台侧边面板 / 标签页切换** | `activeRoute === "thread"` 或 `activeRoute === "home"`（对应官方 `01-rest.png` 右上角单按钮） | **`WorkspaceSplitToggleIcon`**（官方 `mDpF` `sidebar-light-16` 旋转 180°） | `aria-label={showRightDrawer ? "隐藏标签页" : "显示标签页"}` / Tooltip 同文 | 切换右侧工作台抽屉（`showRightDrawer`），展开时 `aria-pressed="true"` 显示柔和激活态 |

> **首页（`activeRoute === "home"`）回归兼容检查**：
> - 首页保持 P01 已验收的极简外观（隐藏 `…` / 分享 / 摘要，仅保留右上角单枚工作台切换钮或与 P01 `after/01-rest-dark.png` 保持完全一致，且 `.new-tab-trigger` 不存在于首页，`parity-P01.mjs` 15/15 全绿）。

#### B2. 几何尺寸、间距与交互态 Token（严格对齐 `4ff0598cbb79.css` & `Sm6l`）
- 顶栏高度：`height: 46px; min-height: 46px;`（对齐 `--height-toolbar: 46px`；首页透明叠加仍为 `40px`）。
- 工具栏容器 `.thread-header-toolbar`：`display: inline-flex; align-items: center; gap: 6px;`（对齐 `--spacing-toolbar-action: calc(var(--spacing) * 1.5) = 6px`）。
- 每个图标按钮 `.thread-header-tool-btn`：
  - `width: 28px; height: 28px;`（对齐 `--spacing-token-button-composer: 28px`, `uniform: true`）
  - `padding: 0; border: 0; border-radius: 9999px;`（对齐 Electron `.conversation-header-control { border-radius: var(--radius-full); }`；或 `8px` `--radius-button-toolbar` 保持全组统一）
  - `display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;`
  - 静息色：`background: transparent; color: var(--text-secondary);`
  - Hover 态：`background: var(--bg-hover); color: var(--text-primary);`（`transition: background-color 120ms ease, color 120ms ease;`）
  - Active / `aria-pressed="true"` / `[aria-expanded="true"]` 态：`background: rgba(255, 255, 255, 0.09); color: var(--text-primary);`（浅色主题 `rgba(26, 28, 31, 0.08)`）— **绝不使用突兀大号矩形方块底色**。
  - Focus 态：仅 `:focus-visible` 显示 `2px solid var(--accent-blue)`，`button:focus:not(:focus-visible) { outline: none; }`。
  - 所有图标尺寸严格统一为 **`16×16px`**（`strokeWidth` / 视觉重量一致）。

#### B3. `EnvironmentActions` 迁入「摘要」面板（保留快捷键全功能）
- 在官方 `26.1120`（`728869.3fb9466725.js @595473`）中，`rB`（`EnvironmentActions`）挂载于「摘要」面板的项目/环境区块中。
- 为保证用户**未打开摘要弹层时 `Ctrl+Shift+D`（`environment-action-1`）也能直接触发运行**：
  - 方案：在 `<ProjectSourcesPopover />` 内部项目行渲染 `<EnvironmentActions />` 供点击操作（查看/运行/添加操作、切换环境、打开环境设置），同时在 `ThreadHeaderToolbar` 中若弹层关闭，可通过只读/轻量方式或在 `<EnvironmentActions />` 上支持 `headless` / 隐藏触发器（或把 `ProjectSourcesPopover` 保持挂载并用 CSS/条件显隐控制弹层，避免反复重拉 `local_environment_runtime`）——推荐让 `<ProjectSourcesPopover />` 内的 `<EnvironmentActions />` 在弹层打开时呈现其操作菜单，且通过一个无 DOM 占位的 `environmentActionRunner` 保持快捷键注册（或者让 `<EnvironmentActions />` 支持可选 `renderTrigger?: boolean` 默认 `true`，这样 `verify-environment-actions-c-ui.mjs` 100% 无需修改且快捷键永不失效！）。

#### B4. 上下文占用指示器唯一化（`TokenUsageMeter` / `ComposerContextUsage`）
- **从顶栏彻底移除** `.token-meter-trigger` 与顶栏 `showTokenMeterPopover`（`src/App.tsx:8431-8471`）。
- 保留 `src/components/TokenUsageMeter.tsx` 导出的 `ComposerContextUsage` 与 `TokenUsageMeter`（保障 `scripts/verify-composer-context-usage.mjs` 100% 通过）。
- 核查并微调 `ComposerContextUsage`（位于 `src/App.tsx:7893` → `ComposerBox.tsx` 底部工具栏）：12×12px 极简圆环，无冗余百分比文字，Hover/Focus 弹出官方三行提示（`背景信息窗口：` / `{usage}% 已用（剩余 {remaining}%）` / `已用 {used}k 标记，共 {window}k`），Escape 关闭提示。

#### B5. 溢出菜单（`threadMenuItems`）官方文案校准
保持 `scripts/verify-native-thread-actions.mjs` 的全部 ID 合同（`share_thread`, `open_new_window`, `open_with_menu`, `copy_deeplink`, `open_target:*` 等），将可见中文标签校准为官方 `26.1120` 译文：
- `triggerAriaLabel`: `"聊天操作"`（Tooltip: `"更多"`）
- `fork_menu`: `"创建聊天分支"` → 子项：`"创建聊天分支"` / `"在同一工作树中创建聊天分支"` / `"在新工作树中创建聊天分支"`
- `schedule_task`: `"添加计划任务…"`（使用中文省略号）
- `copy_markdown`: `"复制为 Markdown"`；`copy_deeplink`: `"复制深度链接"`

---

## 5. 零冲突并行开发文件归属切分方案（2 名 Author 并行 + 薄接线）

为确保两位 P02 Author Worker 并行工作时**零文件重叠、零合并冲突**，按以下两阶段推进：

### Phase 1：双 Author 完全并行（零文件重叠）

| Worker | 职责 | **独占拥有文件（可新建/修改）** | **严禁触碰文件** |
|---|---|---|---|
| **Author A (`p02-author-timeline`)** | 命令 shell 包装剥离、无边框命令卡、连续活动分组与轮次自动折叠 | - **新建** `src/commandDisplay.ts`<br>- **新建** `src/components/ThreadActivityTimeline.tsx`<br>- **新建** `src/components/ThreadActivityTimeline.css`<br>- **修改** `src/components/CommandExecutionCard.tsx`<br>- **修改** `src/components/CommandExecutionCard.css`<br>- **新建** `scripts/verify-p02-timeline.mjs` | `src/App.tsx`、`src/styles.css`、`src/components/Icons.tsx`、`src/components/ThreadHeaderToolbar.*`、`src/components/ProjectSourcesPopover.*`、`src/components/TokenUsageMeter.*`、`src/components/EnvironmentActions.*` |
| **Author B (`p02-author-header`)** | 顶栏右上角工具区组件、官方摘要/侧边面板图标、摘要弹层集成环境操作、Composer 上下文圆环样式微调 | - **新建** `src/components/ThreadHeaderToolbar.tsx`<br>- **新建** `src/components/ThreadHeaderToolbar.css`<br>- **修改** `src/components/Icons.tsx`（仅新增 `SummaryListCircleIcon`、`WorkspaceSplitToggleIcon`）<br>- **修改** `src/components/ProjectSourcesPopover.tsx`<br>- **修改** `src/components/ProjectSourcesPopover.css`<br>- **修改** `src/components/EnvironmentActions.tsx`（仅加向后兼容可选 prop `headless?: boolean` 或 `embedded?: boolean` 供摘要面板嵌入，绝不破坏 `verify-environment-actions-c-ui.mjs`）<br>- **修改** `src/components/TokenUsageMeter.css`<br>- **新建** `scripts/verify-p02-header.mjs` | `src/App.tsx`、`src/styles.css`、`src/commandDisplay.ts`、`src/components/CommandExecutionCard.*`、`src/components/ThreadActivityTimeline.*` |

### Phase 2：单点薄接线与原生实机复验（Author A & B 均完成后串行执行）

由单一集成者（如 Author B 或 coordinator 指定一名 worker）完成以下极简接线（约 ~90 行替换，逻辑全在 Phase 1 独立组件内）：
1. **`src/App.tsx`**：
   - 顶栏区（`8414-8545`）：替换为 `<ThreadHeaderToolbar ... />`；将 `bottomPanelLauncherVisible` 默认值 `value !== false` 调整为 `value === true`（保持 `saveBottomPanelLauncher` / `showBottomPanelLauncherMenu` 原样以通过 `verify-terminal-command.mjs`）；更新 `threadMenuItems` 的官方中文标签（保持全部 `id` 与 `onOpenChange={workspaceOpenTargets.onMenuOpenChange}` 以通过 `verify-native-thread-actions.mjs`）。
   - 消息时间线区（`9232-9663`）：保留 `const renderCommand = ...` 定义（供 `verify-command-cards.mjs` AST 检验），将轮次内助手项流委托给 `<ThreadActivityTimeline ... />`；去除 `.assistant-header` 中的双语括号文案。
   - 清理 `showTokenMeterPopover` 无用状态（保留 `TokenUsageMeter` 在 `TokenUsageMeter.tsx` 的导出）。
2. **`src/styles.css`**：
   - 清理过时的 `.command-exec-card`（`1496-1575`）、`.header-action-divider`（`3686-3691`）旧规则；将 `.main-top-navbar` 高度对齐为 `46px`（`--height-toolbar`）。
3. **新建原生实机回归脚本**：`scripts/e2e/parity-P02.mjs`（见第 6 节）。

---

## 6. 验收标准与回归测试计划

### 6.1 功能与交互验收门槛（`I1`–`I8`）

1. **Track A（命令与活动流折叠）**：
   - **A-AC1（无边框折叠态）**：历史或刚完成的含 6 条 PowerShell 命令轮次，默认折叠为**单行无边框** `用时 X 秒 ▸`（或 `已读取文件、运行了命令 ▸`），视口内不再出现 6 张带边框的圆角命令大框。
   - **A-AC2（活动组展开与步骤轨）**：点击 `用时 X 秒 ▸` 展开内部步骤轨（左缩进 + `1px` 竖线），内部命令均为无边框单行；再点击单条命令才展开带边框终端盒（含 `PowerShell` 壳头 + `$ git status --short --branch` + 输出 + 复制按钮 + 退出码底栏）。
   - **A-AC3（PowerShell 包装剥离）**：`"C:\\Program Files\\PowerShell\\7\\pwsh.exe" -Command 'git status --short --branch'` 在折叠摘要、展开步骤行和展开 `$` 命令行中均清理为 `git status --short --branch`，不泄漏冗长 `C:\Program Files\PowerShell\7\pwsh.exe -Command`。
   - **A-AC4（流式态合并）**：模型正在连续跑命令时，活动流保持单行 shimmer（`正在运行 ...`），不闪烁跳动、不出现多张已跑完的大框堆叠；若出现需要用户审批的命令/文件改动，审批卡始终立即可见且不被折叠遮挡。
   - **A-AC5（查找与焦点）**：鼠标点击任何披露按钮后无蓝色焦点环残留；键盘 `Tab` + `Enter`/`Space` 完整可用且 `:focus-visible` 焦点环清晰；`Ctrl+F`（`ThreadFindBar`）搜索折叠命令输出时自动展开对应分组与命令卡并滚动定位。
2. **Track B（顶栏右上角工具区）**：
   - **B-AC1（零重复、零冗余）**：对话页顶栏右上角有且仅有 **1 个** `…` 按钮（`aria-label="聊天操作"`）；**彻底移除**顶栏 `59%` 上下文胶囊、`|` 竖线和单窗格 `[+]` 按钮；默认无超大深灰方块终端钮。
   - **B-AC2（官方顺序与图标）**：从左到右严格为 `[…]` → `([分享] 仅可用时)` → `[摘要 list-circle 图标]` → `[工作台侧边面板切换 sidebar-right 图标]`；全部按钮统一 `28×28px`、图标 `16×16px`、间距 `6px`、顶栏高 `46px`。
   - **B-AC3（摘要与环境操作闭环）**：点击「摘要」图标打开弹层，可查看工作区、使用内嵌的本地环境操作（运行/添加操作/切换环境/环境设置）、直达「更改」Diff 抽屉与「来源」中心；`Escape` 关闭弹层并精准还焦到触发钮；`Ctrl+Shift+D` 快捷键在未打开弹层时依然触发默认环境操作。
   - **B-AC4（上下文占用唯一落位）**：打开含 Token 用量的会话后，Composer 底部展示 12px 极简圆环，Hover/Focus 正常弹出官方三行中文提示（`背景信息窗口：` / `{x}% 已用` / `已用 Xk 标记，共 Yk`），顶栏不重复显示。
   - **B-AC5（双主题与窄窗 + P01 无回归）**：深色 `1280×860`、浅色 `1280×860`、窄窗 `960×700` 下顶栏与时间线零横向溢出、零重叠截断；首页 `parity-P01.mjs` 15/15 零回退。

### 6.2 必跑自动化与实机检查清单

```powershell
# 1. 类型检查与生产构建
npx tsc --noEmit
npm run build

# 2. P02 新增聚焦回归
node scripts/verify-p02-timeline.mjs
node scripts/verify-p02-header.mjs

# 3. 既有强关联契约回归（必须 100% PASS）
node scripts/verify-command-cards.mjs
node scripts/verify-native-thread-actions.mjs
node scripts/verify-environment-actions-c-ui.mjs
node scripts/verify-composer-context-usage.mjs
node scripts/verify-terminal-command.mjs
node scripts/verify-shortcuts.mjs

# 4. 全量前端 Parity 回放（232/232）与 Rust 单测
node scripts/verify-ui-parity-release.mjs
cargo test --locked --manifest-path src-tauri/Cargo.toml
git diff --check

# 5. 原生 Tauri WebView2 CDP 实机交互复验（Step D）
#    - 重跑 scripts/e2e/parity-P01.mjs（确认公共外壳/首页无回归）
#    - 运行新建 scripts/e2e/parity-P02.mjs（采集深色/浅色 1280x860 + 窄窗 960x700：
#      顶栏静息/hover/更多菜单/摘要弹层+环境操作/右侧面板切换、
#      命令流默认折叠/展开步骤轨/展开单条 PowerShell 命令盒/复制/Escape 还焦、
#      Composer 底部上下文圆环悬浮提示，零控制台报错）
#    - 目视检查全部 .ref/parity/interactive/P02/{before,after}/ 截图
#    - 还原无 CDP 干净 Debug EXE 并登记 SHA-256
```
