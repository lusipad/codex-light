# P14 子代理（Subagents）执行、实时显示、导航与审批路由严格 1:1 对齐规格与缺口审计

> **状态**：调研完成（只读取证与本地代码审计完毕，待进入并行实现阶段）
> **对标基准**：官方 Windows Codex App `26.1120.6357.0`（`app.asar` SHA-256: `4461A8DD060BDFCDC6F533FBE1C882A2D620DB473ECB8E974F65CA746BDF7449`，内置 `codex.exe 0.171.0-alpha.13.2`）
> **本地协议基准**：实测已安装 `codex-cli 0.165.0`（`codex app-server generate-json-schema --experimental` 全量导出并与 `0.171.0-alpha.13.2` 逐字段比对）
> **基准环境**：Windows、`zh-CN`、`1280×860`、DPI `1.0`、Dark (`#181818`) & Light (`#ffffff`)
> **验收范围**：子代理（Subagents）全链路——父会话消息流中的 `collabAgentToolCall` / `subAgentActivity` 渲染与分组、输入区上方「后台智能体」托盘与 `@` 在线/自定义智能体补全、标题栏「摘要」弹层子智能体区块、右侧工作台「子智能体」总览/详情面板与独立后台智能体标签页、子会话实时流式订阅与交互/只读/已关闭态、父级聊天面包屑导航、左侧边栏过滤规则，以及子代理审批/`request_user_input` 上浮路由防死锁机制。
> **核心原则**：严格 1:1 复刻官方 `26.1120.6357.0` 外部行为、文案与视觉层次；做不到或属云端专属门控的能力诚实标注/置灰，不自造新轮子、不用假数据冒充真实子代理执行。

---

## 1. 基准来源、Chunk 锚点与协议实测验证

### 1.1 官方 `26.1120.6357.0` 静态 Bundle 与语言包锚点（只读取证）

| 区域 | 官方 Chunk / 资源路径 | 模块 / 符号锚点 | 关键职责 |
|---|---|---|---|
| Webview 资源根目录 | `D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\assets\` | — | 只读离线包（未修改） |
| 官方 `zh-CN` 词典 | `...\webview\assets\locales\keys.4f006d52a0676d42.json.codex-gzip` + `zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip` | 42,876 条映射 | 全部子代理/多智能体/审批主体中文文案逐条核对 |
| 桌面端 `app.asar` | `D:\Repos\codex-desktop-native\.ref\reference-desktop-26.1120\app\resources\app.asar` | `SHA-256: 4461A8DD...6BDF7449` | 内置 `codex.exe 0.171.0-alpha.13.2`（`owl-electron-app.json`） |
| 父会话流 `multi-agent-action` / `subagent-activity` | `async/407859.bb57f12697.js` | `E`/`O`/`ZA` (`@435500..450873`)、`LjwQ` (`@450873..452687`)、`ixMX` (`@518947..521398`) | 9 类 `collabAgentToolCall` 动作渲染、`subAgentActivity` 行、连续条目分组折叠、`data-testid="turn-subagent-calls"` |
| 父级聊天面包屑 (`parent-context`) | `async/407859.bb57f12697.js` | `ELeC.j` (`@331457`)、调用点 (`@404385`) | `kind: "parent-context"` 渲染可点击「父级聊天」芯片跳转 `/local/{parentId}` |
| 子代理状态计算引擎与派生 Atom | `async/42601.62d1caf600.js` | `Xjs7` (`@71`)、`VFEe` (`@1906`)、`I9iv` (`@3315`)、`KaEG` (`@15468`) | `pA`（推导 `active`/`waiting`/`done`/隐藏、`canInteract`、`diffStats`、`objective`）、`JE`（从子线程推理摘要提取 `statusSummary`）、`openLocalConversationBackgroundAgent` |
| 子代理右侧总览/详情面板 | `async/268819.e1e0e46d0e.js`、`async/312348.a88521c0ee.js` | `JNYD.LocalConversationSubagentsPanelTab` (`@10178..16500`)、`bw7M`、`gCm2`/`qImo` | 「子智能体」右栏：`已开启 · {count}`、`完成 · {count}`、1s 实时计时器、详情钻取 + 返回头 + `{model} · {reasoning}` |
| 后台智能体独立 Tab & 子会话视图 | `async/728869.3fb9466725.js`、`async/334265.b2043ff164.js`、`async/981302.a771eb905e.js` | `UVLr.LocalConversationBackgroundAgentTab` (`sS @317629`)、`ahZW`、`ydck`、`dF4T` | 按 `canInteract` 决定是否显示 Composer、自动 `thread/resume`、只读/可交互切换 |
| 标题栏「摘要」弹层子代理区块 & 行内摘要 | `async/728869.3fb9466725.js` | `tQ`/`tB`/`tF`/`tV` (`@508000..516500`)、`rN`/`rL` (`@126000..132000`) | 摘要弹层「子智能体」区（点击打开 Panel 或独立 Tab）、行内 `<first>、<second>和另外{hiddenCount}个子智能体` |
| 输入区「后台智能体」托盘 & 子代理审批上浮 | `async/993845.87872ed7a7.js` | `aV`/`aX` (`@114200..121000`)、`iy` (`@198000..202500`)、`mY`/`mJ` (`@318500..320500`)、`onStopAll` (`@338468`) | `# 个后台智能体` 折叠托盘、`全部停止` 批量 `turn/interrupt`、`firstBackgroundSubagentApproval` 审批上浮 |
| 审批卡片 `{actor}` 主体渲染 | `async/388269.99be25a597.js` | `to`/`td`/`eJ`/`eX` (`@47512..53200`, `@77800..82500`) | 将 `approvalQuestionActor`（子代理名称）注入命令/网络/编辑/权限审批提示文案 |
| 已关闭子代理发送拦截 | `async/49792.d8d33ace73.js`、`async/102734.cdd4b920b9.js`、`async/172479.03fcf5354e.js` | `getFollowUpContext.isClosedSubagent` (`@826197`)、`qle4.bj` (`"closed_agent_send_failed"`) | 末次非 `wait` 协作为 `closeAgent` 时拦截发送并提示 `composer.closedAgentError` |
| `@` 提及在线/自定义智能体 | `async/923712.c0c5dc8781.js` | `@49104..51200` | `@` 补全新增「在线智能体」（`liveAgents`）与「自定义智能体」（`customAgents`）分区 |
| 侧边栏子代理过滤 | `async/923712.c0c5dc8781.js`、`async/49792.d8d33ace73.js` | `O()` (`923712 @8947`, `@82846`)、`shouldAddLiveThreadToRecents` (`49792 @1048257`, `@1059552`) | 严格过滤 `source` 含 `"subAgent"` 的会话，不进入侧栏最近/项目列表 |
| 子代发现、水合、级联中断 | `async/49792.d8d33ace73.js` | `discoverSubagentDescendantSnapshot` (`@1222690..1225500`)、`hydrateBackgroundThreads` (`@1058880`)、`interruptSubagentDescendants` (`@1428766`) | `thread/list` (`ancestorThreadId`/`parentThreadId` + `sourceKinds:["subAgentThreadSpawn"]`) + `thread/read(includeTurns:false)` 补全 |
| 确定性子代理头像 | `async/754498.347e63db83.js` | `yP7T.B` (`@40638..44000`) | 28 组暗/亮色 SVG 图标，按 `hash(seed) % 28`（`seed = conversationId`）确定性分配 |

---

### 1.2 实测 `codex-cli 0.165.0` 协议 Schema 及与 `0.171.0-alpha.13.2` 逐项比对

通过 `codex app-server generate-json-schema --experimental` 对本机 `codex-cli 0.165.0` 与官方 `26.1120` 内置 `codex.exe 0.171.0-alpha.13.2` 进行了全量 Schema 比对，结果如下：

| 协议定义 | `codex-cli 0.165.0` | `0.171.0-alpha.13.2` | 一致性结论 |
|---|---|---|---|
| `CollabAgentTool` | `"spawnAgent" \| "sendInput" \| "resumeAgent" \| "wait" \| "closeAgent" \| "sendMessage" \| "followupTask" \| "interruptAgent" \| "listAgents"`（9 种） | 完全一致 | **100% 一致** |
| `CollabAgentStatus` | `"pendingInit" \| "running" \| "interrupted" \| "completed" \| "errored" \| "shutdown" \| "notFound"`（7 种） | 完全一致 | **100% 一致** |
| `CollabAgentState` | `{ status: CollabAgentStatus; message?: string \| null }` | 完全一致 | **100% 一致** |
| `CollabAgentToolCallStatus` | `"inProgress" \| "completed" \| "failed" \| "interrupted"`（4 种） | 完全一致 | **100% 一致** |
| `ThreadItem.collabAgentToolCall` | `{ type: "collabAgentToolCall", id, tool, status, senderThreadId, receiverThreadIds: string[], prompt?: string \| null, model?: string \| null, reasoningEffort?: ReasoningEffort \| null, agentsStates: Record<string, CollabAgentState> }` | 完全一致 | **100% 一致** |
| `ThreadItem.subAgentActivity` | `{ type: "subAgentActivity", id, agentThreadId, agentPath, kind: "started" \| "interacted" \| "interrupted" \| "completed", model?: string \| null, reasoningEffort?: ReasoningEffort \| null }` | 完全一致 | **100% 一致** |
| `SessionSource` / `SubAgentSource` | `{ subAgent: "review" \| "compact" \| "memory_consolidation" \| { thread_spawn: { parent_thread_id, depth, agent_path?, agent_nickname?, agent_role? } } \| { other: string } }` | 完全一致 | **100% 一致** |
| `Thread` 元数据字段 | 含 `id, name, preview, source, agentNickname, agentRole, forkedFromId, status, ephemeral, cwd, createdAt, updatedAt` | 仅多 `attachedToThreadId`、`daybreakProgramPropagationEnrolled`（云端/附属特性，非子代理核心） | **子代理字段 100% 一致** |
| `ThreadListParams` | 支持 `ancestorThreadId`、`parentThreadId`、`sourceKinds`（含 `"subAgentThreadSpawn"`）、`useStateDbOnly`、`archived`、`sortKey`、`sortDirection`、`limit`、`cursor` | 仅多 `currentAccountOnly`、`includeAttachedThreads`、`includedThreadIds` | **子代理发现参数 100% 一致** |
| `ThreadReadParams` / `ThreadResumeParams` / `ThreadUnsubscribeParams` | `{ threadId, includeTurns? }` / `{ threadId, ... }` / `{ threadId }` | 完全一致 | **100% 一致** |
| 子线程通知（`ServerNotification`） | `thread/started`, `thread/status/changed`, `turn/started`, `turn/completed`, `turn/diff/updated`, `turn/plan/updated`, `item/started`, `item/completed`, `item/agentMessage/delta`, `item/reasoning/summaryTextDelta`, `item/reasoning/summaryPartAdded`, `item/reasoning/textDelta`, `item/commandExecution/outputDelta`, `item/fileChange/outputDelta`, `serverRequest/resolved`（全部携带 `threadId`） | 完全一致 | **100% 一致** |
| 子线程服务端请求（`ServerRequest`） | `item/commandExecution/requestApproval`, `item/fileChange/requestApproval`, `item/permissions/requestApproval`, `item/tool/requestUserInput`（全部携带 `threadId`, `turnId`, `itemId`） | 完全一致 | **100% 一致** |

> **关键结论**：本地 `codex-cli 0.165.0` **已完整支持官方 `26.1120` 本地桌面端所需的全部子代理协议能力**（含 `ancestorThreadId` 递归查询、`sourceKinds: ["subAgentThreadSpawn"]`、`collabAgentToolCall` 全部 9 种工具、`subAgentActivity`、`agentNickname` / `agentRole` 与子线程实时通知/审批）。本地无需因 `0.165.0` 协议缺失而阉割任何核心子代理功能。

---

## 2. 官方 `26.1120` `zh-CN` 精确文案字典

以下全部中文文案直接提取自官方 `zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`，**禁止凭英文 `defaultMessage` 自行臆测翻译**：

### 2.1 父会话流：`multi-agent-action`（`collabAgentToolCall`）

| 场景 | 官方 Locale Key | 官方 `26.1120` `zh-CN` 文案 | 备注 |
|---|---|---|---|
| 折叠头部模板 | `localConversation.multiAgentAction.header` | `{action}{countLabel}` | — |
| 数量标签 | `localConversation.multiAgentAction.header.count` | `{count, plural, one {1 个智能体} other {# 个智能体}}` | `receiverThreadIds ∪ keys(agentsStates)` 去重计数 |
| `spawnAgent` 头部 | `...header.spawn.{inProgress,completed,failed}` | `创建中` / `已创建` / `创建失败` | `interrupted` 统一为 `已中断` |
| `sendInput` / `sendMessage` / `followupTask` 头部 | `...header.sendInput.{inProgress,completed,failed}` | `正在发送消息` / `已发送消息` / `无法发送消息` | 三类发送工具共用该组文案 |
| `resumeAgent` 头部 | `...header.resume.{inProgress,completed,failed}` | `正在恢复` / `已恢复` / `无法恢复` | — |
| `closeAgent` 头部 | `...header.close.{inProgress,completed,failed}` | `正在关闭` / `已关闭` / `无法关闭` | — |
| `wait` 头部/行 | `...wait.{inProgress,completed,failed}` | `正在等待` / `已等待` / `等待未成功` | 无目标时 EN 为 `Waiting`/`Waited`/`Failed to wait`（zh-CN 未单独收录，沿用 `正在等待`/`已等待`/`等待未成功`） |
| `interruptAgent` 头部/行 | `...interrupt.{inProgress,completed,failed}` | `正在中断` / `已中断` / `中断未成功` | — |
| `listAgents` 头部/行 | `...list.{inProgress,completed,failed}` | 官方原包：`房源` / `挂牌` / `列出未成功` | **官方机翻瑕疵登记**：EN 为 `Listing`/`Listed`/`Failed to list`，官方误译为房产词汇；本客户端建议采用语义准确的 `正在列出` / `已列出` / `列出未成功` 并在验收记录注明 |
| 通用中断态 | `...action.interrupted` | `已中断` | 适用于全部 9 种 tool 的 `status === "interrupted"` |
| 创建带指令行 | `...row.spawn.createdWithInstructions` | `<row>已使用以下指令创建 {agent}：{instructions}</row>` | 仅 `spawnAgent` + `completed` + 非空 `prompt` |
| 发送带消息行 | `...row.sendInput.messagedWithPrompt` | `<row>{action} {agent}：{prompt}</row>` | `sendInput`/`sendMessage`/`followupTask` + 非空 `prompt` |
| 普通代理行 | `...row.agent` | `{action} {agent}{stateSuffix}` | `closeAgent`/`resumeAgent` 省略 `stateSuffix`；其余为 ` ({status})` 或 ` ({status}: {message})` |
| 兜底 Prompt 行 | `...meta.prompt` | `输入：{prompt}` | 非上述两类但有非空 `prompt` 时追加 |
| 代理子状态枚举（7 种） | `...agentState.{pendingInit,running,interrupted,shutdown,completed,errored,notFound}` | `待定初始化` / `正在运行` / `已中断` / `关闭` / `已完成` / `出错` / `找不到` | — |

### 2.2 父会话流：`subagent-activity`、分组折叠与行内摘要

| 场景 | 官方 Locale Key | 官方 `26.1120` `zh-CN` 文案 |
|---|---|---|
| 默认代理名 | `localConversation.subagentActivity.defaultName` | `智能体` |
| 打开子代理无障碍标签 | `localConversation.subagentActivity.openSubagent` | `打开子智能体 {displayName}` |
| 状态行文案（7 种） | `localConversation.subagentActivity.summary.{startedWorking,updated,interrupted,completed,failed,stopped,unavailable}` | `{displayName} 开始工作` / `{displayName} 已更新` / `{displayName} 已中断` / `{displayName} 已完成` / `{displayName} 未成功` / `{displayName} 已停止` / `{displayName} 不可用` |
| 子代理发消息行 | `localConversation.subagentActivity.{messageSentToParent,messageSentToAgent}` | `已向父代理发送消息` / `已向 {agent} 发送消息` |
| 连续子代理分组标题 | `localConversation.subagentGroup.{empty,subject}` | `智能体活动` / `{count, plural, =0 {智能体活动} one {# 个智能体} other {# 个智能体}}` |
| 行内聚合摘要句 | `subagents.activity.summary` | `{count, select, 1 {<first>子智能体</first>} 2 {<first>子智能体</first>和<second>子智能体</second>} 3 {<first>子智能体</first>、<second>子智能体</second>和<third>子智能体</third>} other {<first>子智能体</first>、<second>子智能体</second>和<more>另外{hiddenCount}个子智能体</more>}}{status, select, active {开始工作} updated {有了更新} interrupted {被中断} completed {已完成} failed {完成时出现错误} progress {取得了进展} other {开始工作}}` |
| 匿名代理 aria-label | `subagents.activity.unnamed.ariaLabel` | `子智能体` |

### 2.3 输入区「后台智能体」托盘、`@` 补全与已关闭拦截

| 场景 | 官方 Locale Key | 官方 `26.1120` `zh-CN` 文案 |
|---|---|---|
| 托盘折叠标题 | `composer.backgroundSubagents.summary` | `{count, plural, other {# 个后台智能体}}` |
| 托盘展开提示 | `composer.backgroundSubagents.invokeAgents` / `summary.expanded` | `（使用 @ 标记智能体）` / `{summary} {hint}` |
| 展开/收起按钮 aria | `composer.backgroundSubagents.{expand,collapse}` | `展开后台智能体详情` / `收起后台智能体的详情` |
| 全部停止按钮 & 提示 | `composer.backgroundSubagents.{stopAll,stopAllTooltip}` | `全部停止` / `停止此聊天中的所有子智能体` |
| 单行状态标签 | `composer.backgroundSubagents.row.{activeLabel,waitingLabel,doneLabel}` | `正在运行` / `正在等待指示` / `已完成` |
| 模型悬浮提示 | `composer.backgroundSubagents.row.modelTooltip` | `使用 {model}` |
| `@` 补全分组标题 | `composer.atMentionList.{liveAgents,customAgents}` | `在线智能体` / `自定义智能体` |
| 向已关闭子代理发消息 | `composer.closedAgentError` | `请让上级智能体继续运行子智能体，以继续对话` |

### 2.4 标题栏「摘要」弹层、右侧「子智能体」面板与父级聊天导航

| 场景 | 官方 Locale Key | 官方 `26.1120` `zh-CN` 文案 |
|---|---|---|
| 摘要弹层分组标题 | `codex.localConversation.backgroundTasks.title.subagents` | `子智能体` |
| 摘要折叠统计 | `codex.localConversation.backgroundAgents.{collapsedWorkingCount,collapsedDoneCount,activeLabel,openSummary,modelTooltip}` | `{count} 个运行中` / `{count} 完成` / `运行中` / `打开子代理` / `使用 {model}` |
| 右侧面板标签标题 | `localConversation.subagentsPanel.title` | `子智能体` |
| 右侧面板进行中分组 | `localConversation.subagentsPanel.{active,noActive,summary.waiting,working,status.waiting}` | `已开启 · {count}` / `没有已开启的子代理` / `{count} 个等待中` / `处理中` / `等待中` |
| 右侧面板已完成分组 | `localConversation.subagentsPanel.done` | `完成 · {count}` |
| 详情页返回按钮 aria | `localConversation.subagentsPanel.back` | `返回子代理列表` |
| 详情页模型+推理档 | `localConversation.subagentsPanel.modelAndReasoningEffort` | `{model} · {reasoning: 无/最低/轻度/中/高/极高/Max/Ultra/持续}` |
| 无标题后台智能体 Tab | `codex.localConversation.backgroundAgentUntitledTab` | `后台智能体` |
| 子会话返回父会话芯片 | `localConversation.parentThread` | `父级聊天` |
| 删除父会话警告说明 | `sidebarElectron.deleteThreadDialog.description` | `此操作将永久删除该聊天、其子智能体聊天及所有关联的侧边聊天。删除后无法恢复。` |

### 2.5 子代理审批上浮 `{actor}` 归属文案

| 审批类型 | 官方 Locale Key | 官方 `26.1120` `zh-CN` 文案 |
|---|---|---|
| 终端命令审批 | `execApprovalRequest.prompt.actor` | `是否要让 {actor} 运行此命令？` |
| 网络连接审批 | `execApprovalRequest.network.prompt.actor.destination` | `允许 {actor} 与 {destination} 建立连接？` |
| 文件编辑审批 | `patchApprovalRequest.prompt.actor.files` | `允许 {actor} 编辑以下文件吗？` |
| 权限请求（查看/编辑/读写/网络/动作） | `permissionRequest.title.{view,edit,viewAndEdit,network,actor.actions}` | `允许 {actor} 查看 {paths} 的内容吗？` / `允许 {actor} 编辑 {paths} 的内容吗？` / `允许 {actor} 查看和编辑 {paths} 的内容吗？` / `允许 {actor} 连接互联网？` / `允许 {actor} 执行 {actions}？` |

---

## 3. 官方 `26.1120` 完整 UI / 像素布局与交互规格

### 3.1 全局 6 大触点与工作台布局（ASCII）

```text
+---------------+--------------------------------------------------+--------------------------------------+
| 左侧边栏       | 主工作区（父会话 /local/{parentId}）               | 右侧工作台（DiffDrawer 多标签页）      |
| (CodexSidebar)| [标题栏] 会话名 ... [摘要▾] [分享] [···] [分栏]     | [更改] [文件] [子智能体] [🤖 Explorer ×]|
|               |   └─[摘要弹层]: 更改 / 本地环境 / 子智能体区块       +--------------------------------------+
| ★ 严格过滤     |      - 非交互聚合行: [●●] 2 个运行中  1 完成 ->打开 | 模式 A: 子智能体总览 (SubagentsPanel) |
|   source 含   |      - 交互代理行: [●] Explorer  运行中  +18 -4    |  已开启 · 2               1 个等待中  |
|   subAgent 的 |                                                  |   [●] Explorer             0m 24s    |
|   子会话不显示 | [父会话输出流]                                    |       正在检查 ToolCallCards.tsx      |
|   在顶层列表中 |   用时 18s ▾                                      |   [●] Reviewer       等待中 0m 12s    |
|               |   ├─ [●][●] Explorer 和 Reviewer 开始工作 ▸       |       审计审批路由...                 |
| 仅显示父会话行 |   │   (展开 turn-subagent-calls 无边框步骤列表)    |  完成 · 1                            |
| (可选保留父级  |   │   ├─ 已创建 1 个智能体 ▾                      |   [●] Auditor                    2m  |
|  运行/待审圆点)|   │   │   已使用以下指令创建 Explorer (explorer)： |       已提取全部官方 schema 差异      |
|               |   │   │   审计 src/App.tsx... [hover显全部/模型]  |                                      |
|               |   │   ├─ 正在等待 2 个智能体 ▾                    | 模式 B: 详情钻取 / 独立后台智能体 Tab |
|               |   │   │   正在等待 Explorer (正在运行)            |  [←] [●] Explorer     GPT-5.4 · 高   |
|               |   │   │   正在等待 Reviewer (待定初始化)          +--------------------------------------+
|               |   │   └─ [●] Explorer 开始工作 (点击打开 Tab)     |  [子会话实时流式输出]                 |
|               |   └─ 助手正文 Markdown ...                       |   • 思考 / 命令卡片 / 文件变更 / 回复 |
|               +--------------------------------------------------+   • 独立订阅 child threadId 增量事件  |
|               | [底部浮层停靠区 composer-dock]                    |                                      |
|               | 1) 子代理审批上浮 (firstBackgroundSubagentApproval)|  [子代理独立 Composer]               |
|               |    [终端] 是否要让 Explorer 运行此命令？          |   - canInteract && !closed:          |
|               |    $ git status  [拒绝 Esc] [允许一次 Enter ▾]    |     支持发送追问 / steer / 中断       |
|               | 2) 后台智能体托盘 (ComposerBackgroundSubagents)   |   - closed (closeAgent):             |
|               |    [⚡] 2 个后台智能体（使用 @ 标记智能体）+18 -4 [■]|     禁用并提示让上级智能体继续运行     |
|               |    ├─ [●] Explorer  正在运行(shimmer)    +18 -4  |   - !canInteract (仅 activity):      |
|               |    └─ [●] Reviewer  正在等待指示                  |     隐藏 Composer，纯只读查看         |
|               | 3) Follow-up Composer (支持 @在线智能体/@自定义)  |                                      |
+---------------+--------------------------------------------------+--------------------------------------+
```

### 3.2 各触点像素级视觉规范与 Design Tokens

#### A. 确定性子代理头像（`SubagentAvatar`，对标官方 `yP7T.B`）
- **哈希算法**：与官方完全一致：
  ```ts
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (31 * hash + seed.charCodeAt(i)) % 0x7fffffff;
  }
  const index = hash % PALETTE_COUNT;
  ```
- **视觉规范**：严禁直接复制官方专有 SVG 资产文件；在本项目中实现确定性几何多色徽标 SVG（28 套高区分度 Dark/Light 调色板，含星芒/六边形/菱形/轨道等极简几何造型），尺寸严格对齐官方：
  - 输入区托盘行（`aX`）：`12×12px`（`icon-2xs`）
  - 活动流单行 / 行内摘要 / `@` 补全（`LjwQ`/`rL`/`923712`）：`14×14px` ~ `16×16px`（`size-3.5` / `size-4` / `icon-sm`）
  - 右侧面板列表项 & 详情头部（`bw7M`）：`24×24px`（`size-6`）

#### B. 父会话输出流：`multi-agent-action` 与 `subagent-activity`（对标 `407859` `E`/`O`/`LjwQ`/`ZA`）
- **无卡片边框原则（与 P10 保持一致）**：官方 `26.1120` 不再使用厚重方框卡片包裹 `collabAgentToolCall` / `subAgentActivity`！而是与命令/文件/搜索活动完全统一的**无边框轻量活动行**（`text-size-chat`，即 `14px/20px`，次级灰 `text-text-tertiary/90`，悬浮变 `text-default`）。
- **单条 `multi-agent-action` 结构**：
  - 头部：`14px` 协作图标 + `{action}`（`status === "inProgress"` 时带 `loading-shimmer-pure-text` 扫光动画）+ `{countLabel}`（`text-text/40`）。
  - 展开内容（`data-testid="multi-agent-action-rows"`，缩进步骤竖线 `variant="steps"`）：
    - 代理名：去除前导 `@` 的 `agentNickname`（回退顺序：`thread.agentNickname` → `thread.source.subAgent.thread_spawn.agent_nickname` → `agentPath` 末段 → `agent-${id.slice(0,8)}`；**严禁直接把裸 UUID 展示为主要标题**）。
    - 点击代理名：`button`（`font-medium`，可打开该子代理）；悬浮代理名触发 Tooltip 显示 `使用 {model}`（继承自同组 `spawnAgent.model` 或父会话模型）。
    - 角色后缀：`agentRole` 非空且不等于 `"default"` 时紧跟 ` (${agentRole})`。
    - 指令/消息片段：单行截断 `min-w-0 flex-1 truncate text-text/40`，溢出时 Tooltip 显示完整 `prompt`。
    - 状态后缀：非 `closeAgent`/`resumeAgent` 且存在 `agentsStates[id]` 时，追加 ` (${statusZh})` 或 ` (${statusZh}: ${message})`。
- **单条 `subagent-activity` 结构（`LjwQ`）**：
  - 无边框整行按钮（`data-testid="subagent-activity-row"`，可打开时为 `<button>`，不可打开时为 `<div>`）：`16px` 确定性头像 + `{displayName} {状态文案}`（或带发送图标的 `已向父代理发送消息` / `已向 {agent} 发送消息`）。
- **连续子代理分组折叠（`ZA`）**：
  - 同一轮中连续出现 2 个及以上子代理事件（`collabAgentToolCall` / `subAgentActivity`）时，可归组为单行无边框折叠组：最多显示前 3 个子代理头像（`gap: 4px`）+ 按状态聚合后的可读句（≤3 人时 `formatList` 列出全部昵称，>3 人时显示 `{count} 个智能体` + 状态），展开后渲染 `data-testid="turn-subagent-calls"` 逐条明细。
  - **与 `用时 {time} ▸` 折叠轨联动**：当子代理仍在运行（`inProgress` / `running`）或有待处理审批时，**禁止自动折叠隐藏**；待该轮最终回复完成后，随活动轨折叠，并在活动轨外（若需要）保留行内状态摘要。

#### C. 输入区上方「后台智能体」托盘（`ComposerBackgroundSubagentsTray`，对标 `993845 aV`/`aX`）
- **挂载位置**：`floating-composer-inner` 中，紧贴 `ComposerBox` 上方（处于 `ApprovalCenter` 下方、`ComposerBox` 上方，与 `ComposerQueuedTray` 共享 Composer Rail 视觉容器：`border-radius: 14px 14px 0 0` 或独立圆角条，背景 `var(--bg-surface-secondary)`，边框 `1px solid var(--border-subtle)`）。
- **可见条件**：仅当当前父会话存在至少 1 个非关闭/非隐藏的派生后台子代理行（`rows.filter(r => r.displayName.trim().length > 0).length > 0 || canStopAll`）时渲染。
- **折叠态（默认折叠）**：
  - 高度 `32px`，水平内边距 `12px`，左起：子代理小图标（`12px`）+ `{count} 个后台智能体`（`13px`）+ 折叠箭头 `⌄` + 右侧累计变更统计（monochrome `+linesAdded -linesRemoved`，零变更隐藏）+ 当 `canStopAll`（存在至少 1 个 `canInteract && status !== "done"` 的子代理）时显示 `24×24` 停止方块图标按钮（`aria-label="全部停止"`，tooltip `"停止此聊天中的所有子智能体"`）。
- **展开态**：
  - 标题自动变为 `{count} 个后台智能体 （使用 @ 标记智能体）`。
  - 下方列表每行 `28px` 高：左侧可点击幽灵按钮 `[12px 头像] [displayName (truncate)] [status 标签]`（Tooltip 展示两行：`agentRole` + `使用 {model}`），右侧展示该子代理的 `+added -removed` diff 统计。
  - 状态标签精确样式：
    - `active`：`正在运行` + `loading-shimmer-pure-text` 扫光动画
    - `waiting`：`正在等待指示`（次级灰）
    - `done`：`已完成`（次级灰）
  - 点击任意行：调用 `onOpenSubagent(row)`（若 `canInteract` 打开右侧独立后台智能体 Tab；否则打开右侧「子智能体」面板并定位该子代理详情）。

#### D. 标题栏「摘要」弹层子智能体区块（`ProjectSourcesPopover`，对标 `728869 tQ`/`tB`/`tF`）
- 位于现有 `ProjectSourcesPopover`（「更改」和「本地环境」下方），仅当当前会话存在后台子代理时显示分区标题 `子智能体`（附进行中计数 badge）。
- **交互型子代理**（`!showInlineActivity`，来自 `collabAgentToolCall.spawnAgent`）：逐行渲染 `[16px 头像] [displayName] [运行中 shimmer（仅 active）] [+added -removed]`，点击直接打开右侧后台智能体 Tab。
- **聚合/只读型子代理**（`showInlineActivity`，来自 `subAgentActivity`）：渲染一行汇总按钮（最多 4 个重叠头像 + `{n} 个运行中` + `{m} 完成`），点击打开右侧「子智能体」面板总览。

#### E. 右侧工作台：「子智能体」面板 & 独立后台智能体 Tab（`DiffDrawer`，对标 `268819 JNYD` + `728869 UVLr.sS`）
- 在 `DiffDrawer` 现有 Tab 体系（`changes` | `files` | `summary` | `browser` | `sideChat`）中新增两种官方 Tab 类型：
  1. **`subagents`（标题「子智能体」，单实例）**：
     - **总览模式**：滚动容器 `padding: 20px 12px`，两段式布局：
       - 分区 1：`已开启 · {count}`（右对齐 `{n} 个等待中` 若 `n > 0`；空态文案 `没有已开启的子代理`；默认显示 4 条，超出折叠分页）。
       - 分区 2：`完成 · {count}`（`margin-top: 24px`；默认显示 10 条，支持分页加载更多）。
       - 每行卡片（`min-height: 40px`，`padding: 8px`，`border-radius: 8px`，`gap: 12px`，hover 背景 `var(--bg-hover)`）：`24×24` 头像 + 两行文本（首行 `displayName` `14px` + 右侧 `12px tabular-nums` 实时计时器 `0m 24s`（每秒刷新，若 `waiting` 前缀 `等待中`）或相对完成时间 `2m`/`1h`；次行单行截断 `14px/20px text-secondary`：优先显示去除 Markdown 后的前 60 字 `objective` → 实时推理标题 `statusSummary` → 进行中默认 `处理中`）。
     - **详情钻取模式**：点击任一子代理行后，顶部呈现 `40px` 详情栏 `[← 返回子代理列表] [24×24 头像] [displayName (font-weight: 500)] [右侧 {model} · {reasoning}]`，主体直接复用 `BackgroundAgentView` 展示该子代理的实时消息流与受控 Composer。
  2. **`backgroundAgent`（每子代理独立可关闭 Tab，id = `bg-agent:${threadId}`，图标为该 `threadId` 的确定性头像，标题为 `displayName || "后台智能体"`）**：
     - 直接渲染 `BackgroundAgentView`：完整实时消息流（复用 `ThreadActivityTimeline` / `MarkdownView` / `CommandExecutionCard` / `FileChangeCard` / `ToolCallCards`），顶部附精简状态条（状态 + 模型/推理档 + 「在主视图打开」/「关闭」操作），底部在 `canInteract` 时挂载轻量子会话 Composer + 该子代理专属审批卡片。

#### F. 主视图直接打开子会话 & 父级聊天面包屑（对标 `407859 ELeC.j`）
- 当用户通过深链、旧链路或「在主视图打开」切换到某子代理线程（`thread.source?.subAgent?.thread_spawn?.parent_thread_id` 非空）时：
  - 在顶部或首条消息上方渲染**「父级聊天」**可点击面包屑胶囊（`← 父级聊天 · {parentTitle}`，点击调用 `selectThread(parentThreadId)` 立即返回父会话），并展示该子代理的头像、昵称、`agentRole` 与状态。
  - 若 `canInteract === false`：隐藏主 Composer，展示只读提示条；若 `isClosedSubagent === true`：Composer 禁用发送并提示官方文案 `"请让上级智能体继续运行子智能体，以继续对话"`。

#### G. 左侧边栏（`CodexSidebar`，对标 `923712 O()` & `49792 shouldAddLiveThreadToRecents`）
- **严格过滤规则（官方 1:1）**：官方 `26.1120` **不在左侧边栏嵌套或平铺显示 `source.subAgent` 线程**！
  - `thread/list` 常规侧栏拉取不传 `subAgent*` 类别（协议默认仅返回交互式顶层线程）。
  - 前端兜底过滤器 `isSubagentThread(thread)`（检查 `typeof thread.source === "object" && thread.source !== null && "subAgent" in thread.source`）同时应用于 `threads` 渲染与实时 `thread/started` 事件接收——确保子代理线程永远不会污染侧栏「最近」「置顶」「项目」列表。
- **父会话角标联动**：当某父会话下存在运行中子代理或待审批子代理请求时，保留父会话在侧栏的运行中/待注意指示点，且点击父会话即可在底栏直接审批或展开子代理托盘。

---

## 4. 父 ↔ 子代理状态机、实时流式订阅与审批路由合同

### 4.1 子代理发现与实时水合状态机（对标 `49792` + `42601 KaEG/I9iv`）

```text
[父会话打开 / 切换 activeThreadId = P]
   │
   ├──(1) 异步子代发现 discoverSubagentDescendants(P)
   │      RPC: thread/list({
   │        ancestorThreadId: P,
   │        sourceKinds: ["subAgentThreadSpawn"],
   │        archived: false,
   │        sortKey: "created_at",
   │        sortDirection: "desc",
   │        limit: 200,
   │        useStateDbOnly: true
   │      })
   │      (兼容兜底：若服务端拒绝 ancestorThreadId，回退逐层 parentThreadId BFS)
   │
   ├──(2) 合并父会话 Turn Items 中的已知子线程 ID
   │      扫描 P.turns[*].items:
   │      - collabAgentToolCall (spawnAgent/sendInput/wait/closeAgent/resumeAgent/...) -> receiverThreadIds
   │      - subAgentActivity -> agentThreadId
   │      对不在 (1) 结果中的缺漏 childId，并发(≤2)调用 thread/read({ threadId: childId, includeTurns: false })
   │
   ├──(3) 实时通知分流（核心修复！）
   │      全局 app-server:notification 监听器按 threadId 路由：
   │      - thread/started: 若 source.subAgent 归属当前父树 -> 立即 upsert 到 childThreadsStore[childId]，不加入侧栏 threads[]
   │      - thread/status/changed: 更新 childThreadsStore[childId].status
   │      - turn/started, turn/completed, turn/diff/updated,
   │        item/started, item/completed,
   │        item/agentMessage/delta, item/reasoning/*,
   │        item/commandExecution/outputDelta, item/fileChange/outputDelta:
   │        ★ 若 eventThreadId === activeThreadId -> 更新主会话 turns
   │        ★ 若 eventThreadId ∈ watchedChildThreadIds (子代理托盘已关联 或 右侧面板/Tab 正在查看) ->
   │          实时更新 childThreadTurns[childId]（支持增量 delta、diffStats 与最新推理标题 statusSummary）！
   │
   └──(4) 点击打开子代理查看（右侧 Tab / 面板详情）
          a) 若 childThreadTurns[childId] 尚未加载历史：调用 thread/read({ threadId: childId, includeTurns: false }) +
             thread/turns/list({ threadId: childId, limit: 20, sortDirection: "desc", itemsView: "full" })
          b) 若 canInteract && !isClosedSubagent && status.type === "notLoaded"：
             调用 thread/resume({ threadId: childId }) 以挂载实时事件流并允许发送追问/中断
          c) 关闭右侧子代理 Tab 且该子代理已空闲时：释放局部 UI 订阅引用（不误杀正在运行的子代理）
```

### 4.2 子代理状态推导规则（1:1 复刻 `42601 I9iv.pA`）

每个派生 `SubagentRow` 的可见性与状态严格遵循官方 `I9iv.pA` 优先级：

1. **隐藏条件（不展示在托盘与活跃列表，但仍保留在父会话历史活动行中）**：
   - 最后一次非 `wait` 协作工具为 `closeAgent`；或
   - `agentState.status ∈ {"interrupted", "errored", "shutdown", "notFound"}` 且 `runtimeStatus.type !== "active"`；或
   - `runtimeStatus.type === "systemError"`；或
   - 子会话最后一轮状态为 `"failed" | "interrupted"` 且 `runtimeStatus.type !== "active"`。
2. **展示状态 `status: "active" | "waiting" | "done"` 优先级**：
   - 若 `runtimeStatus.type === "active"` → `"active"`
   - 否则若 `runtimeStatus` 已明确为 `"idle"` → `"done"`
   - 否则看子线程末轮是否 `"inProgress"` → `"active"` / `"done"`
   - 否则回退 `agentState.status`：`"pendingInit"` → `"waiting"`，`"completed"` → `"done"`，其余 → `"active"`
   - **审批等待特例**：当子线程存在未解决的 `pendingRequests`（审批或 `request_user_input`）时，面板与托盘将其视为需注意等待态（`"waiting"`，并在父会话底栏立即上浮审批卡）。
3. **可交互性与已关闭判定**：
   - `canInteract = true`：由 `collabAgentToolCall (tool === "spawnAgent")` 创建的子代理；支持在子代理 Tab 中通过 Composer 发送 `turn/start`、`turn/steer`（运行中）、`turn/interrupt`（停止）。
   - `isClosedSubagent = true`：父会话历史中对该 `childId` 的最后一次非 `wait` 协作工具为 `closeAgent`；此时发送拦截并提示 `"请让上级智能体继续运行子智能体，以继续对话"`。
   - `canInteract = false`：仅出现于 `subAgentActivity`（或内部系统子代理如 `review`/`compact`）；只读查看，不显示 Composer。
4. **「全部停止」（`onStopAll`，对标 `993845 @338468`）**：
   - 筛选当前父会话下所有 `canInteract && status !== "done"` 的后代子代理，并发调用 `turn/interrupt({ threadId: childId, turnId })`（若本地暂无 `activeTurnId`，先通过 `thread/turns/list(limit: 1)` 获取当前运行轮次 ID 后中断）；按钮在执行期间进入 loading 态防止重复点击。

### 4.3 子代理审批与 `request_user_input` 上浮路由合同（对标 `993845 mJ/iy` + `388269`）

**防止死锁的黄金规则**：
1. `pendingRequests` 全局池继续按 `request.params.threadId` 存储所有服务端请求（不丢弃非 `activeThreadId` 的请求——当前 `App.tsx:4059` 已做到全局入池！）。
2. 在父会话 `P` 视图下，计算待处理请求集合：
   - **父会话自身请求**：`ownRequests = requestsForThread(pendingRequests, P)`。
   - **子代上浮请求**（`firstBackgroundSubagentApproval`，对齐 `993845 mJ`）：按子代理列表顺序查找属于 `descendantIds(P)` 的第一个未解决 `PendingServerRequest`，构造：
     ```ts
     {
       conversationId: childId,
       mentionLabel: resolveSubagentDisplayName(childId) || "智能体",
       request: pendingReq,
     }
     ```
3. **渲染与归属提示**：
   - 当用户位于父会话 `P` 且子代理存在待审批/待输入请求时，直接在父会话底部 `ApprovalCenter` 渲染该卡片，并传入 `actorName={mentionLabel}`（支持点击 `actorName` 打开该子代理 Tab 查看上下文！）。
   - 审批卡片使用第 2.5 节官方 `{actor}` 精确文案（例如：`是否要让 Explorer 运行此命令？`、`允许 Explorer 编辑以下文件吗？`）。
   - 若同时打开了该子代理的右侧 Tab，两处共享同一份 `pendingRequests` 与 `requestResponses` 状态——在任一侧点击批准/拒绝，立即通过原 `request.id` & `request.generation` 响应 `app-server` 并从双方同步移除（`serverRequest/resolved` 幂等清理）。
   - 若用户对子代理的 `request_user_input` 按 `Escape` 中断，调用 `turn/interrupt` 时**必须传入子代理的 `childId` 而非父会话 `P`**！

---

## 5. 本地现有实现逐项缺口审计（精确到文件与行号）

对比官方 `26.1120.6357.0` 完整能力，对 Codex Light 当前源码进行逐项审计，共发现 **12 项核心缺口（P0 阻断 5 项 + P1 高优 5 项 + P2 体验 2 项）**：

| 编号 | 严重度 | 区域 | 本地现状与精确代码锚点 | 官方 `26.1120` 行为 | 缺口影响 |
|---|---|---|---|---|---|
| **G01** | **P0** | 实时流事件丢弃 | [src/App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L3518-L3525)：`if (scopedEvent && eventThreadId !== activeThreadIdRef.current && method !== "turn/completed") return;` 直接丢弃一切非当前主线程的 `turn/*` 与 `item/*` 事件 | 多会话状态机独立维护每个活跃子线程的增量 turn/item/diff/reasoning | 在父会话观看或打开右侧子代理时，**完全看不到任何实时思考、工具调用、命令输出和流式回复** |
| **G02** | **P0** | 子代理审批死锁 | [src/App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L1296)、[src/App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L8791-L8804)、[src/approvalRequests.ts](file:///d:/Repos/codex-desktop-native/src/approvalRequests.ts#L11-L13)：`activePendingRequests = requestsForThread(pendingRequests, activeThreadId)` 仅过滤当前线程 | `993845 mJ`/`iy` 自动扫描所有后代子代理并上浮首个审批/`request_user_input` 至父会话底栏，带 `{actor}` 名称 | **严重死锁**：子代理请求命令/改文件审批或用户输入时，父会话界面无任何卡片，用户无限卡死 |
| **G03** | **P0** | 审批卡片缺少 `{actor}` 主体 | [src/components/ApprovalCenter.tsx](file:///d:/Repos/codex-desktop-native/src/components/ApprovalCenter.tsx#L42-L57)：props 无 `actor` / 子代理来源标识，文案写死为 ChatGPT/默认主体 | `388269 td/eJ/eX` 按 `{actor}` 渲染「是否要让 {actor} 运行此命令？」等 8 套官方文案 | 即便上浮子代理审批，用户无法区分是父代理还是哪个子代理在请求权限 |
| **G04** | **P0** | 缺少子代理发现、水合与元数据字段 | [src/types.ts](file:///d:/Repos/codex-desktop-native/src/types.ts#L151-L170)：`ThreadSummary` 缺少 `source`、`agentNickname`、`agentRole`、`forkedFromId`；[src/App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L2762-L2784) 未调用 `thread/list(ancestorThreadId, sourceKinds:["subAgentThreadSpawn"])` 且未监听 `NOTIFICATION.THREAD_STARTED` | `49792` `discoverSubagentDescendantSnapshot` + `hydrateBackgroundThreads` + `thread/started` 实时增量维护子代树 | 刷新页面或加载历史父会话后无法恢复子代理列表、昵称、角色与实时状态 |
| **G05** | **P0** | 缺少右侧「子智能体」面板与后台智能体 Tab | [src/components/DiffDrawer.tsx](file:///d:/Repos/codex-desktop-native/src/components/DiffDrawer.tsx#L160)、[src/App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L1547-L1549)：仅支持 `newTab/changes/files/summary/browser/sideChat`，点击子代理只能 `selectThread` 整页跳转覆盖父会话 | `268819 JNYD`（「子智能体」总览+钻取面板）+ `42601 VFEe`/`728869 sS`（独立后台智能体 Tab，可分屏边看父会话边看子代理实时运行并追问/中断） | 无法在不离开父会话的前提下实时监视或引导子代理，体验完全割裂 |
| **G06** | **P1** | 父会话 `collabAgentToolCall` / `subAgentActivity` 视觉与文案严重偏离 | [src/components/ToolCallCards.tsx](file:///d:/Repos/codex-desktop-native/src/components/ToolCallCards.tsx#L188-L259)：带厚边框 `.tool-call-card`；标题直接吐裸英文 `item.tool`（如 `"spawnAgent"`）和 `"子代理协作"`；链接展示裸 8 位 UUID (`id.slice(0,8)…`)；`subAgentActivity` 吐裸 `"子代理活动 · started"` 和 `agentPath` | `407859 E/O/LjwQ/ZA`：无边框轻量活动行、9 种工具完整中文动词、去 `@` 昵称 + `(role)` + 模型 Tooltip + 截断指令 Tooltip + 确定性头像 + 连续多条自动分组 | 满屏英文枚举与截断 UUID，完全不符合官方 1:1 像素和中文体验 |
| **G07** | **P1** | 活动时间线未对子代理条目做官方分组与防折叠保护 | [src/components/ThreadActivityTimeline.tsx](file:///d:/Repos/codex-desktop-native/src/components/ThreadActivityTimeline.tsx#L110-L125)：`collabAgentToolCall` / `subAgentActivity` 简单归入 `STANDALONE_NON_MESSAGE_TYPES`，无连续子代理归组，也未结合子代理运行态/审批态控制折叠 | `407859 ZA` + `728869 rN`：连续子代理条目归组为单行头像+摘要句；运行中不自动折叠 | 多子代理并行 spawn/wait 时在消息流中产生大量碎片化独立卡片 |
| **G08** | **P1** | 缺少输入区「后台智能体」托盘与「全部停止」 | [src/App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L10429-L10449)：`floating-composer-inner` 仅有 `ThreadGoalBanner`、`ApprovalCenter`、`ComposerBox`，无后台智能体托盘 | `993845 aV/aX` + `onStopAll`：`# 个后台智能体` 折叠托盘、展开显示单行状态（`正在运行` shimmer/`正在等待指示`/`已完成`）、累计与单行 diff 统计、一键「全部停止」中断所有活跃子代理 | 父会话无全局子代理状态总览，也无法一键停止失控的子代理群 |
| **G09** | **P1** | 缺少主视图「父级聊天」面包屑与已关闭子代理拦截 | [src/App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L4920-L5135)：`selectThread` 切入子代理线程后没有任何返回父会话入口；未检查 `isClosedSubagent` 或 `canInteract`，用户误发消息会直接报错 | `407859 ELeC.j`（「父级聊天」芯片返回 `/local/{parentId}`）+ `49792 isClosedSubagent`（拦截发送并提示 `请让上级智能体继续运行子智能体，以继续对话`）+ `!canInteract` 隐藏 Composer | 跳进子代理后迷路回不去父会话；对已关闭/只读子代理误操作体验崩溃 |
| **G10** | **P1** | 标题栏「摘要」弹层缺少「子智能体」区块 | [src/components/ProjectSourcesPopover.tsx](file:///d:/Repos/codex-desktop-native/src/components/ProjectSourcesPopover.tsx#L117-L234)：仅有项目头、「更改」、本地环境与「来源」入口，无子智能体区块 | `728869 tQ/tB/tF`：摘要弹层内嵌「子智能体」区块（展示运行中/完成汇总与可点击子代理行） | 缺少官方标准导航入口打开「子智能体」右侧面板 |
| **G11** | **P2** | 侧边栏缺少显式 `source.subAgent` 过滤兜底 | [src/components/CodexSidebar.tsx](file:///d:/Repos/codex-desktop-native/src/components/CodexSidebar.tsx) 与 [src/App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx#L3842-L3860)：虽然常规 `thread/list` 默认排除子代理，但未显式过滤 `source.subAgent`；一旦未来支持 `thread/started` 插入列表，易发生子代理污染侧栏 | `923712 O()` + `49792 shouldAddLiveThreadToRecents`：所有入口双重过滤 `!("subAgent" in source)` | 存在侧栏被子代理会话刷屏的回归风险 |
| **G12** | **P2** | `@` 补全缺少「在线智能体」与「自定义智能体」 | [src/components/ComposerAutocomplete.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerAutocomplete.tsx#L44-L112)：仅支持 `file`/`skill`/`plugin`/`app`/`slash`，无 `liveAgents` / `customAgents` | `923712 @49636..51200`：`@` 补全支持搜索并插入在线子代理（带确定性头像 + `agentRole`）与自定义智能体 | 与后台智能体托盘文案「（使用 @ 标记智能体）」无法闭环 |

---

## 6. 实现方案与严格隔离的文件归属（Disjoint File Ownership）

为便于多代理并行实现且**绝对避免同文件写冲突**，建议按 4 个无交集切片拆分（其中 Core Store 先落地契约，UI 切片可并行，最后由单一集成切片接入 `App.tsx` 与 `DiffDrawer.tsx`）：

### 切片 S1：子代理协议类型、纯逻辑状态引擎与头像组件（零耦合基础层）
- **独占文件**：
  - `src/subagents.ts`（**新建**）：
    - `SubagentThreadRecord`、`SubagentRow`、`SubagentStatus` (`"active" | "waiting" | "done"`)、`RoutedSubagentApproval`
    - `isSubagentThread(thread)`、`extractSubagentParentId(source)`、`resolveSubagentDisplayName(...)`、`resolveSubagentRole(...)`
    - `deriveSubagentRows(...)`（1:1 复刻 `42601 I9iv.pA` + `JE` 推理标题提取 + `diffStats` 解析）
    - `isClosedSubagentThread(parentTurns, childId)`（1:1 复刻 `49792 getFollowUpContext.isClosedSubagent`）
    - `selectFirstBackgroundSubagentApproval(rows, pendingRequests)`（1:1 复刻 `993845 mJ`）
    - `applySubagentNotification(store, notification)`（纯 reducer，处理子线程 `thread/started` / `thread/status/changed` / `turn/*` / `item/*` / delta 合并，便于确定性单测回放！）
  - `src/components/SubagentAvatar.tsx`（**新建**）：28 套确定性 Dark/Light 几何 SVG 徽标组件（与官方 `yP7T` 同哈希公式）。
  - `src/types.ts`（仅补充 `ThreadSummary` 可选字段：`source?`, `agentNickname?`, `agentRole?`, `forkedFromId?`, `ephemeral?`）。
  - `scripts/verify-subagents.mjs`（**新建**）：针对上述全部纯函数、状态机与事件回放的确定性回归脚本。

### 切片 S2：父会话流子代理卡片与时间线分组（输出流层）
- **独占文件**：
  - `src/components/SubagentActivityItems.tsx` + `src/components/SubagentActivityItems.css`（**新建**）：
    - `MultiAgentActionItem`（1:1 复刻 `407859 E/O`：9 种工具官方中文文案、无边框步骤行、点击代理名回调、模型 Tooltip、截断指令 Tooltip、7 种 `CollabAgentStatus` 中文后缀）
    - `SubagentActivityRow`（1:1 复刻 `407859 LjwQ`：`data-testid="subagent-activity-row"` + `SubagentAvatar` + 7 种状态与消息行）
    - `SubagentActivityGroup`（1:1 复刻 `407859 ZA`：连续多条归组折叠、最多 3 头像、`data-testid="turn-subagent-calls"`）
  - `src/components/ToolCallCards.tsx`（移除旧的粗边框 `collabAgentToolCall`/`subAgentActivity` 英文/UUID 分支或委派给 `SubagentActivityItems`）。
  - `src/components/ThreadActivityTimeline.tsx`（将连续 `collabAgentToolCall` + `subAgentActivity` 聚合为 `subagent-group` 单元；子代理运行中或有待审批时阻断自动折叠）。

### 切片 S3：后台智能体托盘、右侧「子智能体」面板 & 详情视图、审批 `{actor}` 与 `@` 补全
- **独占文件**：
  - `src/components/ComposerBackgroundSubagentsTray.tsx` + `src/components/ComposerBackgroundSubagentsTray.css`（**新建**，1:1 复刻 `993845 aV/aX`）。
  - `src/components/SubagentsPanel.tsx` + `src/components/SubagentsPanel.css`（**新建**，1:1 复刻 `268819 JNYD` + `bw7M` 总览与钻取头 + `BackgroundAgentTranscriptView` 实时子会话流与受控 Composer）。
  - `src/components/ApprovalCenter.tsx`（新增可选 `actorName?: string | null`、`actorThreadId?: string | null`、`onOpenActorThread?: (id: string) => void`，接入第 2.5 节 8 套 `{actor}` 官方中文文案；保留向后兼容）。
  - `src/components/ProjectSourcesPopover.tsx` + `src/components/ProjectSourcesPopover.css`（新增可选 `subagents` props，渲染摘要弹层「子智能体」区块）。
  - `src/components/ComposerAutocomplete.tsx`（新增 `liveAgents` / `customAgents` 可选上下文与 `@` 补全分组「在线智能体」「自定义智能体」）。
  - `src/components/CodexSidebar.tsx`（添加 `isSubagentThread` 防御性过滤，不显示 `source.subAgent` 线程）。

### 切片 S4：主应用集成、实时子线程订阅、`DiffDrawer` Tab 注册与父级面包屑
- **独占文件**：
  - `src/components/DiffDrawer.tsx`（扩展 Tab `kind` 支持 `"subagents"` 与 `"backgroundAgent"`，渲染 `SubagentsPanel` 与独立后台智能体 Tab）。
  - `src/components/ThreadHeaderToolbar.tsx`（透传摘要弹层 `subagents` props，支持主视图子会话「父级聊天」面包屑槽位）。
  - `src/App.tsx`（唯一协调层）：
    1. 维护 `childThreadsStore`（`Map<string, SubagentThreadRecord>`）与子代发现 Effect（`thread/list(ancestorThreadId, sourceKinds:["subAgentThreadSpawn"])` + `thread/read` 兜底）。
    2. 改造 `app-server:notification` 分发（L3518-3525）：新增 `NOTIFICATION.THREAD_STARTED` 处理，且不再丢弃归属于当前父树或右侧已打开子代理 Tab 的 `turn/*` / `item/*` / `delta` 事件。
    3. 接入 `firstBackgroundSubagentApproval` 上浮至 `renderApprovals()`，响应审批及 `Escape` 中断时按实际 `requestThreadId` 路由。
    4. 挂载 `ComposerBackgroundSubagentsTray`（支持 `onStopAll` 批量 `turn/interrupt` 与点击打开右侧 Tab/面板）。
    5. 主视图切入子代理时显示「父级聊天」面包屑，并按 `canInteract` / `isClosedSubagent` 门控主 Composer 发送行为。

---

## 7. 诚实边界与未支持/门控项说明（不做假、不造新轮子）

依据用户「做不到的可以置灰，不要自己造新轮子」及 `AGENTS.md` 口径，明确以下边界：

| 能力项 | 状态 | 原因与处理方式 |
|---|---|---|
| 本地 `collabAgentToolCall`（9 种工具）+ `subAgentActivity` + `thread/list(ancestorThreadId)` + `thread/read` + `thread/resume` + `turn/start` + `turn/steer` + `turn/interrupt` + 实时事件流 + 子代理审批上浮 | **完全支持（100% 真实协议）** | 本机 `codex-cli 0.165.0` Schema 与 `0.171.0-alpha.13.2` 完全一致，全部真实联调 |
| `@` 提及「在线智能体」（`liveAgents`） | **完全支持** | 直接由当前父会话派生 `SubagentRow`（`canInteract === true`）驱动，插入 `@displayName` |
| `@` 提及「自定义智能体」（`customAgents`） | **按配置真实加载，无配置时不虚构** | 仅当本地 `.codex` / 工作区存在真实自定义智能体角色配置时展示；若无配置则隐藏该分组，不内置假角色列表 |
| 云端 CCA 被动预览（`boundedCloudHistory` / `hasPassiveSubagentPreview` / `Aeon` 远程宿主子代理） | **仅云端适用（本地不适用）** | 官方 `49792 @930785` 显式门控为云端宿主专用；本地 Windows 桌面端直接走 `thread/turns/list` + `thread/resume` 实时订阅，无需云端分支 |
| `listAgents` 官方中文机翻 `"房源"` / `"挂牌"` | **语义修正并登记** | 官方 `26.1120` 词典将 `Listing`/`Listed` 误译为房产词；建议展示 `正在列出` / `已列出`，并在验收报告显式注明与官方原包词典差异 |
| 官方 28 个专有 SVG 头像资产文件 | **不直接搬运，采用等价几何 SVG** | 遵守许可规范，复刻完全一致的 `31*a + charCode` 确定性 28 色索引与暗/亮适配，使用自研极简几何 SVG |

---

## 8. 确定性回放与原生 WebView2 实测验证计划

### 8.1 自动化与确定性事件回放验证（`scripts/verify-subagents.mjs`）
构造脱敏的 `codex-cli 0.165.0` 协议事件序列，逐条断言以下不变量与状态转换：
1. **父会话渲染与分组回放**：
   - `spawnAgent`（`inProgress` → `completed` 带 `prompt` + `model` + `agentNickname` + `agentRole`）、`sendInput`、`wait`（多目标混合 `pendingInit`/`running`/`completed`/`errored`）、`closeAgent`、`resumeAgent`、`interruptAgent`、`subAgentActivity`（`started`/`interacted`/`completed`/`interrupted`）。
   - 验证连续 2+ 条自动归组、零裸 UUID 泄露、官方中文文案 100% 命中、`default` 角色隐藏。
2. **子代状态机与隐藏规则**：
   - 验证 `closeAgent` 后从托盘隐藏且 `isClosedSubagent === true`；`resumeAgent` 后恢复可交互；`errored`/`shutdown`/`notFound` 在非 `active` 时隐藏；子线程推理 `**Auditing App.tsx**` 正确提取为 `statusSummary`。
3. **实时子线程事件分流（防丢事件回归）**：
   - 模拟 `activeThreadId = parentId` 时依次到达 `childId` 的 `thread/started` → `turn/started` → `item/started(commandExecution)` → `item/commandExecution/outputDelta` → `item/agentMessage/delta` → `turn/diff/updated` → `turn/completed`。
   - 验证主会话 `turns` 零跨会话污染，同时 `childThreadsStore.get(childId)` 完整累积全部增量输出与 `+added -removed` diffStats。
4. **子代理审批上浮防死锁回归**：
   - 模拟 `activeThreadId = parentId` 时到达 `childId` 的 `item/commandExecution/requestApproval` 与 `item/tool/requestUserInput`。
   - 验证 `selectFirstBackgroundSubagentApproval` 精准命中并返回 `mentionLabel`，`serverRequest/resolved` 后立即清除且幂等，且侧栏 `CodexSidebar` 线程列表不包含 `childId`。
5. **标准仓库检查**：
   - `node scripts/verify-subagents.mjs`
   - `npx tsc --noEmit`
   - `npm run build`
   - `pwsh -NoProfile -File scripts/verify-all.ps1 -Fast`

### 8.2 真实 `codex-cli 0.165.0` 与原生 Tauri WebView2 实测验收清单
在隔离 `CODEX_HOME` 与临时测试工作区中启动对应源码构建的原生 Tauri 应用（`1280×860`，`zh-CN`，Dark `#181818` & Light `#ffffff`）：
1. **真实多代理端到端流**：在父会话触发真实子代理任务（或通过隔离 rollout + 真实 `codex app-server` 恢复含 `collabAgentToolCall` + `subAgentActivity` 的父子会话）：
   - 确认左侧边栏**不出现**子代理线程。
   - 确认父会话输出流无边框活动行、头像、昵称、模型 Tooltip 与展开明细与官方 `26.1120` 对齐。
   - 确认 Composer 上方托盘显示 `# 个后台智能体`，展开可见实时状态与 diff 统计；点击「全部停止」真实下发 `turn/interrupt` 到活跃子代理。
2. **右侧分屏实时观察与交互**：
   - 点击托盘行或消息流代理名，右侧 `DiffDrawer` 打开独立后台智能体 Tab，能实时看到子代理的思考/命令/输出流。
   - 点击标题栏「摘要」→「子智能体」汇总项，打开右侧「子智能体」面板，验证 `已开启 · N` / `完成 · M`、1s 实时计时器与详情钻取「← 返回子代理列表」。
   - 在可交互子代理 Tab 中发送追问与中断；对已关闭子代理验证提示 `"请让上级智能体继续运行子智能体，以继续对话"`；对只读 `subAgentActivity` 验证不渲染 Composer。
3. **审批防死锁与父级面包屑**：
   - 触发子代理需要审批的操作时，在父会话底栏直接出现带子代理昵称的审批卡（`是否要让 {actor} 运行此命令？`），点击批准/拒绝后子代理立即继续执行且审批卡消失。
   - 直接打开子代理主视图时，验证顶部显示「父级聊天」可点击返回父会话，且键盘 `Tab` / `Escape` / 中文输入法选字无冲突。
4. **视觉截图留证**：在 Dark & Light 主题下采集父会话子代理流 + Composer 托盘展开 + 右侧「子智能体」面板 + 子代理审批上浮截图，归档至 `.ref/parity/P14/`。
