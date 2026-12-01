# P10 主界面输出区（Thread Output Stream）严格 1:1 对齐规格与缺口审计

> **状态**：调研完成（只读审计完毕，待进入并行实现阶段）
> **对标基准**：官方 Windows Codex App `26.1120.6357.0`（`package 26.1120.50957`，`codexBuildNumber 30866`，`codex.exe 0.171.0-alpha.13.2`）
> **基准环境**：Windows、`zh-CN`、`1280×860`、DPI `1.0`（`deviceScaleFactor: 1`）、Dark (`#181818`) & Light (`#ffffff`)
> **验收范围**：主界面线程输出流全量区域——消息流容器与滚底按钮、用户消息气泡/附件/20行折叠/悬浮操作与行内编辑、助手消息正文/Markdown/代码块/文件链接/色块、助手轮次底栏与 `…` 溢出菜单、思考/活动折叠时间线/命令卡片/文件变更/TurnDiff/计划卡/MCP/联网搜索/图片/多智能体/系统通知，以及底部停靠的审批/多题提问/计划实施确认卡片。
> **排除范围**：输入区 Composer 内部控件、模型/推理档/工作区选择器、顶部标题栏与左侧边栏（由 Unit P09 与其他单元负责；第 6 节严格隔离文件归属）。

---

## 1. 基准来源与实测证据索引

### 1.1 官方静态 Bundle 与语言包锚点（只读取证）

| 区域 | 官方 Chunk / 资源 | 模块 / 符号锚点 | 说明 |
|---|---|---|---|
| Webview 资源根目录 | `D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\assets\` | — | 只读离线包（未修改） |
| 官方 `zh-CN` 词典 | `...\webview\locales\zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip` | `keys.4f006d52a0676d42.json.codex-gzip`（42,876 条） | 所有中文文案逐条核对 |
| 桌面端 `app.asar` | `D:\Repos\codex-desktop-native\.ref\reference-desktop-26.1120\app\resources\app.asar` | `codex.exe` (`0.171.0-alpha.13.2`) | 协议与本地 rollout 还原验证 |
| 样式 Token 与主题 | `07c315b73861.css`、`4ff0598cbb79.css` | `--color-surface`、`--color-background-user-message`、`--thread-content-max-width`、`--radius-3xl-base` | 暗/亮双色板 |
| 消息流容器与滚底 | `632620.3703d3cbed.js`、`114927.862f088bb6.js`、`113287.98023db6ed.js` | `Gjet`、`KkZX`、`vFsk`、`wqAy @15971` | `.thread-scroll-container`、滚底阈值 `responseSpacerHeight + 112px` |
| 轮次垂直间距 | `407859.bb57f12697.js`、`709166.2ad20fa54f.js` | `QTNa @38453`、`mRLe` | `adjacent-user-prompts: 8px` / `same-turn: 16px` / `new-turn: 32px` / `activity: 12px` |
| 用户消息气泡/折叠/编辑 | `407859.bb57f12697.js`、`332160.764a44db5a.js`、`143320.64bcb93400.js` | `M2br @70229`、`vHM0 @20406`、`dKZq @18620`、`GL6x @494257` | `70%` 宽、`22px` 圆角、20 行折叠、行内编辑表单 |
| 用户编辑 / 助手分叉 RPC | `49792.d8d33ace73.js` | `@1362110`（Edit）、`@1423112`（Fork） | `thread/revert` 或 `thread/rollback` + `turn/start`；`thread/fork` + `thread/rollback` |
| 助手正文与 Markdown/代码块 | `407859.bb57f12697.js`、`332160.764a44db5a.js`、`366996.*.js`、`49792.d8d33ace73.js` | `yQHm @223768`、`B3ke @13292`、`X4Bv @965049`、`la9L @975609`、`BWYN @5552720`、`FJP4`、`jxg1` | 无可见 Codex 头像/标题、代码块 `Root-iW7ipz`、色块、文件行号链接 |
| 助手底栏与 `…` 菜单 | `407859.bb57f12697.js`、`761057.*.js`、`895612.*.js` | `yQHm.nb`、`yQHm.nr`、`UUD2`、`@111067` | 末轮常显、5 图标按钮 + 悬浮时间戳 + `…` 溢出菜单 |
| 思考/活动/文件变更/TurnDiff/Plan/MCP/Subagent | `407859.bb57f12697.js`、`835890.*.js`、`895612.*.js` | `toTV`、`zUHW`、`lAsD`、`qGHI`（`ny`/`t8`/`ne`/`nt`/`nn`）、`AoaQ`、`nB1X`、`CQTg`、`BGqp`、`gwq3` | 无边框活动行、TurnDiff 撤销/重新应用、蓝环 Todo 胶囊、计划预览卡 |
| 底部停靠审批/提问/计划确认 | `993845.*.js`、`388269.*.js`、`131169.*.js`、`680316.*.js`、`366996.*.js` | `RoutedPendingRequestItemPanel @197973`、`IpGh`（`td`/`ti`/`ta`）、`Ia2g`、`A3S8`、`@569300` | 挂载于底部 Composer 浮层、Split 按钮、`Enter`/`Escape` 快捷键、`实施此计划？` |

### 1.2 实时官方 `26.1120.6357.0` `zh-CN` 实测截图与 DOM 几何 JSON

通过只读隔离网关（端口 `4182` / CDP `9242` / 隔离临时 `CODEX_HOME`，由真实 `codex.exe` 解析双轮 rollout：`userMessage`、`reasoning`、`commandExecution`、`webSearch`、`fileChange`、`plan`、`agentMessage`）采集：

| 截图 / 测量文件 | 场景与主题 | 关键实测验证点 |
|---|---|---|
| [output-turn1-dark-1280x860.png](file:///D:/Repos/codex-desktop-native/.ref/parity/pixel-26.1120/reference/output/output-turn1-dark-1280x860.png) / [JSON](file:///D:/Repos/codex-desktop-native/.ref/parity/pixel-26.1120/reference/output/output-turn1-dark-1280x860.json) | Dark `#181818` Turn 1 | 右对齐无边框用户气泡 (`rgba(50,50,50,0.85)`, `22px`)、无 Codex 头像、`用时 12s >`、TS 文件图标链接 `src/formatter.ts (lines 1-7)`、行内代码胶囊、`#181818`/`#ffffff` 色块方块、无竖线表格、`TypeScript` 20px 圆角代码块（仅自动换行+复制图标）、底部居中 `32×32` 圆形滚底按钮 `↓` |
| [output-turn2-bottom-dark-1280x860.png](file:///D:/Repos/codex-desktop-native/.ref/parity/pixel-26.1120/reference/output/output-turn2-bottom-dark-1280x860.png) / [JSON](file:///D:/Repos/codex-desktop-native/.ref/parity/pixel-26.1120/reference/output/output-turn2-bottom-dark-1280x860.json) | Dark `#181818` Turn 2 底部 | 25 行用户消息 20 行折叠（`...` + `显示更多 ⌄`）、最终助手回复 + 常显 5 图标底栏（`复制`/`反馈`/`朗读`/`分享`/`更多操作`）、Proposed Plan 预览卡（底部渐变遮罩 + 4 图标工具栏） |
| [output-expanded-activity-dark-1280x860.png](file:///D:/Repos/codex-desktop-native/.ref/parity/pixel-26.1120/reference/output/output-expanded-activity-dark-1280x860.png) / [JSON](file:///D:/Repos/codex-desktop-native/.ref/parity/pixel-26.1120/reference/output/output-expanded-activity-dark-1280x860.json) | Dark `#181818` 活动展开 | `用时 12s ⌄` 展开后的单行无边框聚合活动条目（铅笔图标 + `编辑了文件读取文件运行了命令已搜索网页`） |
| [output-turn1-light-1280x860.png](file:///D:/Repos/codex-desktop-native/.ref/parity/pixel-26.1120/reference/output/output-turn1-light-1280x860.png) / [JSON](file:///D:/Repos/codex-desktop-native/.ref/parity/pixel-26.1120/reference/output/output-turn1-light-1280x860.json) | Light `#ffffff` Turn 1 | 亮色 `#ffffff` 主底面、用户气泡 `rgba(233,233,233,0.5)` + `#0d0d0d` 文字、亮色代码块卡片 `border: 1px solid rgba(26,28,31,0.047)`、亮色色块与滚底按钮 |

---

## 2. 官方 `26.1120` `zh-CN` 精确文案字典

以下全部文案直接核自官方 `zh-CN` 语言包与实测截图，**禁止用英文 `defaultMessage` 自行臆测翻译**：

| 模块 | 官方 Locale Key | 官方 `26.1120` `zh-CN` 文案 | 实测备注 |
|---|---|---|---|
| 滚底按钮 | `localConversation.scrollToBottomButton` | `滚动到底部` | 仅作 `aria-label` / tooltip，按钮内只有 `↓` 图标 |
| 用户消息操作 | `codex.userMessage.copyAriaLabel` / `copiedAriaLabel` | `复制消息` / `已复制` | 复制成功后显示勾选图标 `1500ms` |
| 用户消息编辑 | `codex.userMessage.editAriaLabel` / `cancelEditMessage` / `sendEditedMessage` | `编辑消息` / `取消` / `发送` | 流式运行中或 `"Please implement the plan."` 隐藏编辑按钮 |
| 用户消息折叠 | `codex.userMessage.showMore` / `showLess` | `显示更多` / `收起` | 超过 20 行折叠，省略号 `…` 单独一行 |
| 不可用附件 | `codex.userMessage.unavailableFileAttachment` | `{fileName}（不可用）` | — |
| Hook 阻止用户消息 | `codex.userMessage.hookBlocked` / `hookFeedback` | `Hook 已阻止此消息` / `钩子反馈` | 仅 `not-sent` 态显示 |
| 助手轮次耗时 | `localConversation.workedFor.v2` / `workingFor` / `userStoppedAfter` | `用时 {time}` / `处理中，已用时 {time}` / `你已停止，已用时 {time}` | **实测注意**：`{time}` 紧凑格式化为 `12s`、`1m 15s`（如 `用时 12s`），而非 `12 秒` |
| 思考过程 | `reasoningItem.thinking` / `thought` / `thoughtWithElapsed` | `正在思考` / `已完成思考` / `已思考 {elapsed}` | 流式时若有 `**标题**` 则优先显示标题并带 shimmer |
| 助手底栏主按钮 | `assistantMessageContent.copyResponseTooltip` / 反馈 / `chatgptConversations.readAloud.play` / 分享 / `assistantMessageContent.moreActions` | `复制` / `反馈` / `朗读`（停止：`停止朗读`）/ `分享` / `更多操作` | 实测 5 个 `26×26` 幽灵图标按钮 |
| 助手 `…` 菜单 | `assistantMessageContent.branchInNewChatTooltip` (`forkAriaLabel`) | `分支到新聊天`（`在新聊天中创建分支`） | 触发 `thread/fork` + `thread/rollback` |
| 助手 `…` 菜单统计项 | `assistantMessage.autoReviewStats.title` / `rejectedLabel` / `hookStats.dialogTitle` / `memoryCitations.summary` / `usedSkills.label` | `自动审查统计信息` / `自动审核统计（{count} 条被拒绝）` / `钩子统计信息` / `{count} 条记忆引用` / `技能` | 仅该轮存在对应数据时显示 |
| 目标达成提示 | `assistantMessageContent.goalAchieved` | `已在 {totalTime} 内达成目标` | 跟随在底栏后 |
| 代码块操作 | 代码块自动换行 / 复制 | `启用自动换行` / `禁用自动换行`、`复制代码` / `已复制` | 仅图标，无文字、无行数 badge、无“运行”按钮 |
| 轮次变更汇总卡 | `codex.turn.workspaceChanges.title` / `codex.turn.viewChanges` | `已编辑的文件` / `查看更改` | 另含 `撤销` / `重新应用` 与 `再显示 # 个文件` / `收起文件` |
| 提案计划卡标题 | Proposed Plan Card (`CQTg`) | 官方原包显示 `套餐`（英文 `Plan` 误译） | **说明**：为严格对照记录官方原文为 `套餐`，本客户端建议使用语义正确且简短的 `计划`（或在验收说明中向用户确认） |
| 审批卡标题与提示 | `execApprovalRequest.shellLabel` / `prompt`；`patchApprovalRequest.fileEditsLabel` / `prompt.chatgpt.files`；`execApprovalRequest.permissionLabel`；`execApprovalRequest.networkLabel` / `network.prompt.chatgpt` | `终端` / `允许 ChatGPT 运行此命令？`；`编辑文件` / `是否允许 ChatGPT 编辑以下文件？`；`请求权限`；`互联网访问` / `允许 ChatGPT 与 {destination} 建立连接？` | — |
| 审批卡按钮与下拉 | `approvalRequestCard.deny` / `allowOnce` / `alwaysAllow` / `allowConversation` / `approvalOptions`；`execApprovalRequest.allowSimilarCommands`；`patchApprovalRequest.allowAllEdits` | `拒绝` / `允许一次` / `始终允许` / `允许此对话` / `审批选项`；`允许类似命令`；`允许所有修改` | `拒绝` 带 `Esc` 键帽，`允许一次` 带 `Enter` 键帽 |
| 审批展开与提示 | `pendingRequest.approvalExec.expand` / `collapse`；`execApprovalRequest.allowConversation.commandPrefixInfo`；`patchApprovalRequest.allowAllEdits.info` | `展开` / `折叠`；`允许在此对话中使用以 {command} 开头的命令`；`允许在此对话中进行本次及后续文件编辑，无需再次询问` | 命令超过 3 行折叠 |
| 计划实施确认卡 | `implementPlanRequest.prompt` / `implementPlanRequest.option.implement` | `实施此计划？` / `是，实施此计划` | 附带自由输入“其他”行 |

---

## 3. 官方 `26.1120` 像素布局、Design Token 与实测几何规格

### 3.1 线程主界面输出区布局结构（ASCII）

```text
+---------------------------------------------------------------------------------+
| 顶部线程标题栏 (透明叠层, scrollHost padding-top: 78px 预留避让)                  |
+---------------------------------------------------------------------------------+
|  .thread-scroll-container (w: 100%, overflow-y: auto, bg: #181818 / #ffffff)    |
|  +---------------------------------------------------------------------------+  |
|  | .transcriptContent (max-width: 768px, margin: 0 auto, padding: 0 16px 32px)|  |
|  |   内宽 736px                                                              |  |
|  |                                                                           |  |
|  |                        +-----------------------------------------------+  |  |
|  |                        | 用户消息气泡 (右对齐, max-w: 70%, radius: 22px, |  |  |
|  |                        | padding: 10px 16px, 无边框, >20行自动折叠+显示更多)|  |  |
|  |                        +-----------------------------------------------+  |  |
|  |                                        [hover显] 14:11  [复制消息] [编辑消息]|  |
|  |   (same-turn: 16px)                                                       |  |
|  |   用时 12s >                      <-- 14px tertiary 无边框按钮, 展开显示活动轨 |  |
|  |   (无任何 Codex 头像/标题! 仅 sr-only 语义标题)                             |  |
|  |   助手正文 Markdown (16px/24px fontWeight: 430, #ffffff / #1a1c1f)         |  |
|  |   ### 标题 (15.75px/24.5px weight 600, margin: 14px 0 3.5px)              |  |
|  |   • 带文件类型图标的蓝色路径链接 src/formatter.ts (lines 1-7)               |  |
|  |   • 行内代码胶囊 + #181818 [■] 12×12 色块预览                               |  |
|  |   无竖线全宽表格 (12.25px/22.75px, 仅水平分隔线)                            |  |
|  |   +-------------------------------------------------------------------+   |  |
|  |   | </> TypeScript                                       [换行] [复制] |   |  |
|  |   | 代码内容 (20px圆角, 1px subtle边框, 无表头分割线, 无行数/运行按钮)   |   |  |
|  |   +-------------------------------------------------------------------+   |  |
|  |   +-------------------------------------------------------------------+   |  |
|  |   | 已编辑的文件   +5 -1                              [撤销] [查看更改] |   |  |
|  |   |   src/formatter.ts  +5 -1                                         |   |  |
|  |   +-------------------------------------------------------------------+   |  |
|  |   [复制] [反馈] [朗读] [分享] [···]   14:11(hover)   <-- 末轮常显,旧轮hover显|  |
|  |   (new-turn: 32px)                                                        |  |
|  |   [Turn 2...]                                                             |  |
|  +---------------------------------------------------------------------------+  |
|                                     ( ↓ )   <-- 滚底按钮: 32×32 居中浮于输入框上24px|
+---------------------------------------------------------------------------------+
|  底部浮层停靠区 (composer-dock):                                                 |
|  - 有待处理请求(审批/提问/计划实施确认)时: 渲染 RoutedPendingRequestItemPanel 替代/停靠|
|  - 否则: 渲染 Follow-up Composer                                                 |
+---------------------------------------------------------------------------------+
```

### 3.2 实测 Design Tokens 与像素几何对照表

| 元素 | 属性 | 官方 Dark (`#181818`) 实测值 | 官方 Light (`#ffffff`) 实测值 | 测量来源 |
|---|---|---|---|---|
| 表面底色 | `--color-surface` | `#181818` (`oklab(0.209035 ...)`) | `#ffffff` | JSON `cssTokens` |
| 次级/三级表面 | `--color-surface-secondary` / `-tertiary` | `#141414` / `rgb(40,40,40)` | `#f6f6f6` / `#ffffff` | JSON `cssTokens` |
| 主/次/三级文字 | `--color-text` / `-secondary` / `-tertiary` | `#ffffff` / `rgba(255,255,255,0.65)` / `rgba(255,255,255,0.498)` | `#1a1c1f` / `rgba(26,28,31,0.65)` / `rgba(26,28,31,0.495)` | JSON `cssTokens` |
| 细边框 | `--color-border-subtle` | `rgba(255,255,255,0.042)` | `rgba(26,28,31,0.049)` | JSON `cssTokens` |
| 滚动宿主 | `.thread-scroll-container` | `padding-top: 78px`, `font: 430 16px/24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` | 同左 | JSON `scrollHost` |
| 转录列宽 | `.transcriptContent` | `max-width: 768px`, `padding: 0 16px 32px`, `margin: 0 auto`（内容净宽 `736px`） | 同左 | JSON `transcript` |
| 垂直间距 | `QTNa` / `mRLe` | 相邻用户消息 **`8px`**；同轮项间 **`16px`**；跨轮 **`32px`**；活动组项间 **`12px`** | 同左 | Bundle `407859 :: QTNa` |
| 滚底按钮 | `button[aria-label="滚动到底部"]` | `32×32px`（流式工作中展宽至 `40px` 显示工作点，hover 收回 `32px` 箭头），`rounded-full`，居中悬浮于底部浮层上方 `24px`，触发阈值 `distanceFromBottom > spacer + 112px` | 同左 | JSON `scrollToBottomBtn` + `632620 :: vFsk` |
| 用户消息气泡 | `[data-user-message-bubble]` | `bg: rgba(50,50,50,0.85)`, `color: #ffffff`, **`border: none`**, `border-radius: 22px`, `padding: 10px 16px`, `max-width: 70%`, `16px/24px` | `bg: rgba(233,233,233,0.5)`, `color: #0d0d0d`, 其余同左 | JSON `bubbles[0]` |
| 用户 20 行折叠 | `dKZq.S` | 默认阈值 `20` 行，超出后 `max-height: 19lh` + 独立 `…` 行 + 无边框按钮 `显示更多 ⌄` (`14px/21px`, `margin-top: 6px`, `gap: 4px`) | 同左，文字 `#0d0d0d` | JSON `bubbles[1]` & `showMoreBtn` |
| 用户悬浮操作栏 | `M2br` | 右对齐，默认 `opacity: 0`，`group:hover` / `focus-within` 显示；`h: 26px`, `gap: 2px`, `margin: 0 4px`；顺序：`14:11` 时间戳 + `复制消息` (`26×26`, `radius: 8px`) + `编辑消息` (`26×26`, `radius: 8px`)，无背景无边框 | 同左 | JSON `actionRows[0]` |
| `用时 12s >` 折叠按钮 | `[data-turn-disclosure-button]` | `14px/21px`, `fontWeight: 430`, `color: tertiary`, `bg: transparent`, `border: none`, `padding: 0`, `gap: 4px`, 右侧 `12px` 右箭头（展开旋转 90°） | 同左 | JSON `disclosures[0]` |
| 助手标题/头像 | `B3ke` | **无任何可见头像与标题**（仅 `.sr-only` 的 `ChatGPT 说：` 供无障碍与打印） | 同左 | 截图 + `332160 :: B3ke` |
| Markdown H3 | `Heading-Ro3lZr` | `15.75px/24.5px`, `fontWeight: 600`, `margin: 14px 0 3.5px` | 同左 | JSON `h3` |
| Markdown 表格 | `Table-LqdUhs` | `width: 100%`, `12.25px/22.75px`, 无外边框/无竖线/无斑马底色，仅水平细线 | 同左 | JSON `table` |
| 代码块容器 | `Root-iW7ipz` | `border-radius: 20px`, `border: 1px solid rgba(255,255,255,0.043)`, `margin-top: 17.5px`, `14px/22.75px`；顶栏无底分割线：左侧 `</>` + 语言显示名（如 `TypeScript`），右侧仅 2 个图标按钮（`自动换行` + `复制代码`） | `border: 1px solid rgba(26,28,31,0.047)`, 浅灰代码底面 | JSON `codeBlockRoot` + 截图 |
| 助手底栏 | `.actionRow-nqqZbm.turn-action-controls` | `margin-top: 6px`, `h: 26px`, `gap: 2px`；末轮常显 (`opacity: 1`)，历史轮默认隐藏、hover/focus/菜单打开时显现；5 个 `26×26` (`radius: 8px`) 透明幽灵图标按钮：`复制`、`反馈`、`朗读`、`分享`、`更多操作`，尾随 hover 时间戳 `14:11` | 同左 | JSON `actionRows[1,3]` |
| Proposed Plan 预览卡 | `895612 :: CQTg` | 圆角细框卡片，`max-h: 200px` + 底部渐变淡出遮罩；顶栏左侧灯泡图标 + 标题，右侧 4 个幽灵图标（下载 `PLAN.md`、复制、反馈、侧栏展开） | 同左 | `output-turn2-bottom-dark` 截图 |
| 底部审批/提问/计划卡 | `Ia2g` / `IpGh` / `A3S8` | **停靠在底部浮层容器**（非滚动消息流内）；命令体 `bg-surface-tertiary` `rounded-md` 超 3 行折叠（`展开`/`折叠`）；底栏右对齐 `拒绝 [Esc]` + 主色 Split 按钮 `允许一次 [Enter] ▾`；多题提问采用 `1 / N` 单题分页器 | 同左 | Bundle `993845` / `131169` / `388269` / `680316` |

---

## 4. 当前实现逐元素缺口矩阵（Brutal Forensic Gap Matrix）

### 4.1 UI 与像素级差距

| 编号 | 区域 / 控件 | 官方 `26.1120` 标准 | 当前仓库现状（含源码锚点） | 严重度 |
|---|---|---|---|---|
| **U01** | 助手消息头像与头部 | **无任何可见头像与头部**，紧接活动行直接输出纯正文（`332160 :: B3ke`） | [App.tsx:9800-9819](file:///D:/Repos/codex-desktop-native/src/App.tsx#L9800-L9819)、[styles.css:1368](file:///D:/Repos/codex-desktop-native/src/styles.css#L1368) 渲染可见 `"Codex"` 头像 + `"Codex · 进行中"` 标题栏 | **P0 严重** |
| **U02** | 消息流容器尺寸与间距 | `max-width: 768px`、`padding: 0 16px 32px`；动态垂直节奏 `8px` / `16px` / `32px` / `12px` | [styles.css:891-906](file:///D:/Repos/codex-desktop-native/src/styles.css#L891-L906) 为 `max-width: 800px`、`padding: 24px 20px 140px`、死板 `gap: 24px` | **P0 严重** |
| **U03** | 滚底悬浮按钮 | 距底超过 `spacer + 112px` 时在底部居中悬浮 `32×32` 圆形 `↓` 按钮（流式时展宽 `40px` 显示工作点） | [App.tsx](file:///D:/Repos/codex-desktop-native/src/App.tsx) **完全缺失** | **P0 严重** |
| **U04** | 用户消息气泡样式 | Dark `rgba(50,50,50,0.85)` / Light `rgba(233,233,233,0.5)`，**无边框**，`radius: 22px`，`padding: 10px 16px`，`max-width: 70%`，`16px/24px` | [styles.css:917-931](file:///D:/Repos/codex-desktop-native/src/styles.css#L917-L931) 使用重色 `--bg-tertiary` (`#2f2f2f`) 且带多余 `border: 1px solid var(--border-subtle)` | **P1 高** |
| **U05** | 用户悬浮操作栏样式 | 透明无边框 `26×26` 幽灵图标按钮（`radius: 8px`），前置 `HH:mm` 时间戳 | [App.tsx:9746-9791](file:///D:/Repos/codex-desktop-native/src/App.tsx#L9746-L9791)、`.turn-action-mini-btn` 使用带框卡片按钮、缺少时间戳与复制完成勾选态 | **P1 高** |
| **U06** | 助手底栏样式与可见性 | `26×26` 无边框幽灵图标按钮（5 图标）+ hover 时间戳；**末轮常显、旧轮 hover 显** | [App.tsx:9868-9924](file:///D:/Repos/codex-desktop-native/src/App.tsx#L9868-L9924) 渲染带原始 Emoji 的文字按钮（`📋 复制回答`、`🔄 重新生成`、`🌿 从此分叉`、`⏪ 回滚到此`）及内联 `钩子统计信息 (N)` | **P0 严重** |
| **U07** | Markdown 代码块外观 | `border-radius: 20px`、`1px subtle` 边框、顶栏与代码一体无横线、左侧 `</>` + 人性化语言名、右侧仅 2 个图标按钮 | [MarkdownView.tsx:668-731](file:///D:/Repos/codex-desktop-native/src/components/MarkdownView.tsx#L668-L731)、[styles.css:1248-1326](file:///D:/Repos/codex-desktop-native/src/styles.css#L1248-L1326) 为 `8px` 圆角、顶栏带文字按钮（`换行`/`复制`）、多余 `{N} lines` 与 `运行` 按钮 | **P0 严重** |
| **U08** | Markdown 表格/色块/文件链接 | 全宽无竖线表格 (`12.25px`)；`#181818` 行内色块方块；文件路径带文件类型图标与 `(lines X-Y)` | [MarkdownView.tsx](file:///D:/Repos/codex-desktop-native/src/components/MarkdownView.tsx) 表格带框线、缺少 hex 色块预览、文件链接缺少文件类型图标且剥离 `#L` 行号 | **P1 高** |
| **U09** | 活动/思考/文件变更/工具卡片形态 | 折叠态全部为**无边框单行 muted 活动行**（`用时 12s >`、`已思考 X`、`已编辑 file.ts +X -Y`）；仅展开文件 diff / 命令输出时才呈现内嵌圆角代码框 | [FileChangeCard.tsx](file:///D:/Repos/codex-desktop-native/src/components/FileChangeCard.tsx)（[styles.css:1584](file:///D:/Repos/codex-desktop-native/src/styles.css#L1584)）、[McpCallCard.tsx](file:///D:/Repos/codex-desktop-native/src/components/McpCallCard.tsx)、[ToolCallCards.tsx](file:///D:/Repos/codex-desktop-native/src/components/ToolCallCards.tsx)、[App.tsx:9580-9648](file:///D:/Repos/codex-desktop-native/src/App.tsx#L9580-L9648)（`renderWebSearch`/`renderImage`/`renderSystemEvent`）全部套重边框盒子并混用原始 Emoji (`🔎`/`🖼️`/`🗜️`/`🔍`/`🪝`/`💤`) 及中英夹杂括号 | **P0 严重** |
| **U10** | 思考过程文案与流式高度 | 折叠态 `已思考 {elapsed}` / `已完成思考`，流式预览限高 `max-h-[8.75rem]` (`140px`) 自动滚动 | [App.tsx:9651-9701](file:///D:/Repos/codex-desktop-native/src/App.tsx#L9651-L9701) 错用 `用时 X`，缺少流式限高自动滚动；[ThreadActivityTimeline.tsx:167](file:///D:/Repos/codex-desktop-native/src/components/ThreadActivityTimeline.tsx#L167) 紧凑耗时格式需对齐 `12s` / `1m 15s` | **P1 高** |
| **U11** | 提案计划卡 (`plan`) 与 Todo 进度 (`turn/plan/updated`) | `plan` 为 `max-h: 200px` 渐变底预览卡（Markdown 渲染 + 下载/复制/侧栏展开）；Todo 为紧凑 `第 X / Y 步` 蓝环胶囊 + hover 弹层 | [App.tsx:9559](file:///D:/Repos/codex-desktop-native/src/App.tsx#L9559) 用 `<pre>` 渲染 `plan`；[PlanPanel.tsx](file:///D:/Repos/codex-desktop-native/src/components/PlanPanel.tsx) 在消息流底部渲染巨型带框任务面板 | **P1 高** |
| **U12** | TurnDiff 汇总卡 (`AoaQ`) | 紧凑圆角卡片：`已编辑的文件` + `+X -Y` + 最多 3 行文件（超 3 折叠 `再显示 # 个文件`）+ `撤销`/`重新应用` + `查看更改` | [TurnDiffPanel.tsx](file:///D:/Repos/codex-desktop-native/src/components/TurnDiffPanel.tsx) 在流底部渲染巨型多文件展开 diff 面板且带非官方 `刷新` 按钮 | **P1 高** |
| **U13** | 审批/提问卡挂载位与外观 | **挂载于底部浮层停靠区**；`拒绝 [Esc]` + Split 主按钮 `允许一次 [Enter] ▾`；多题提问 `1 / N` 单题分页器 | [App.tsx:9967](file:///D:/Repos/codex-desktop-native/src/App.tsx#L9967) 挂载于滚动消息流内部；[ApprovalCenter.tsx](file:///D:/Repos/codex-desktop-native/src/components/ApprovalCenter.tsx) 为彩色边框多按钮卡片（含非官方 `记住此规则` 复选框），多题全部纵向堆叠 | **P0 严重** |

### 4.2 交互与动作差距

| 编号 | 交互行为 | 官方 `26.1120` 行为 | 当前仓库现状 |
|---|---|---|---|
| **I01** | 编辑用户消息 | 点击 `编辑消息` 将当前气泡原地切换为行内编辑表单（保留原附件）+ `取消` / `发送` | [App.tsx:9767-9782](file:///D:/Repos/codex-desktop-native/src/App.tsx#L9767-L9782) 仅把文本塞回底部输入框，不原地编辑也不回退该轮 |
| **I02** | 助手 `…` 溢出菜单 | 点击 `更多操作` 打开下拉菜单：`分支到新聊天`、`自动审查统计信息`、`钩子统计信息`、`N 条记忆引用`、`技能` | 不存在 `…` 溢出菜单，按钮平铺且缺失记忆引用/技能/自动审查统计入口 |
| **I03** | 文件路径链接点击 | 点击 Markdown 中的 `path/file.ts#L10-L20` 或 `FileChange` 文件名，在侧栏打开文件并**精准定位到行号** | [MarkdownView.tsx:271,291](file:///D:/Repos/codex-desktop-native/src/components/MarkdownView.tsx#L271) 主动剥离 `#L123` 行号后再调用 `onOpenFile` |
| **I04** | TurnDiff `查看更改` & `撤销/重新应用` | 点击 `查看更改` 或文件行打开右侧 DiffDrawer；`Ctrl/Cmd+Click` 在侧栏打开源文件；`撤销`/`重新应用` 执行 patch 回退/重放（冲突时弹窗提示） | `TurnDiffPanel` 仅有 `打开` 文件和 `刷新` 按钮，既不联动右侧 DiffDrawer 也无撤销/重新应用 |
| **I05** | 审批快捷键与 Split 菜单 | `Enter` 触发主动作（`允许一次`）、`Escape` 触发 `拒绝`；点击 Split 下拉展示次级权限项及中文说明 tooltip | 缺少全局 `Enter`/`Escape` 快捷键绑定与键帽提示，且未做 Split 按钮 |
| **I06** | 多题提问 `request_user_input` | 单题分页 (`1 / N`)，点击单选项自动前进到下一题，最后一题自动提交；按 `Escape` 中断当前轮（非自动解决模式） | 全部问题堆叠在一张卡内，需手动点底部 `提交全部回答`；`跳过` 按钮行为与官方不一致 |
| **I07** | 计划实施确认流 (`implementPlanRequest`) | Plan 模式轮次产出 `plan` 完成后，底部自动停靠 `实施此计划？` 卡片：`是，实施此计划` 或自由输入反馈 | **完全缺失**，用户在 Plan 模式完成后无法一键实施计划 |
| **I08** | 20 行长用户消息折叠 | [UserMessageBubble.tsx](file:///D:/Repos/codex-desktop-native/src/components/UserMessageBubble.tsx) 已有 20 行折叠基础，但需校准 `19lh` 独立 `…` 行、不截断代码块、折叠区内焦点元素加 `inert` | 当前用简单 line-clamp 或高度截取，未做 `inert` 与独立 `…` 行样式对齐 |

### 4.3 触发指令与 RPC 载荷差距

| 编号 | 动作 / 事件 | 官方 `26.1120` 精确 RPC / 协议行为 | 当前仓库缺陷（源码锚点） |
|---|---|---|---|
| **R01** | **分支到新聊天（Fork from turn）** | `49792 @1423112`：先调用 `thread/fork({ threadId })`，再对新线程计算截断轮数调用 `thread/rollback({ threadId: forkedId, numTurns })`（分页历史视情况走 `thread/revert`） | [App.tsx:5100](file:///D:/Repos/codex-desktop-native/src/App.tsx#L5100) (`handleForkThread`) 与 [App.tsx:6789](file:///D:/Repos/codex-desktop-native/src/App.tsx#L6789) (`handleForkChat`) 均传入协议不存在的伪字段 `lastTurnId`！ |
| **R02** | **编辑用户消息重发** | `49792 @1362110`：先 `thread/revert({ threadId, beforeTurnId })`（分页历史）或 `thread/rollback({ threadId, numTurns })`，再以编辑后文本+原附件调用 `turn/start({ ..., turnTrigger: "edit_user_message" })` | 完全未调用 `thread/revert`/`thread/rollback` 与 `turnTrigger: "edit_user_message"` |
| **R03** | **实施此计划（Plan Implementation）** | `388269 :: IpGh.ta`：切换 `collaborationMode` 为 `"default"`，调用 `turn/start` 传入文本 `"Please implement the plan."`（若用户在侧栏编辑过计划则传入 `"PLEASE IMPLEMENT THIS PLAN:\n" + editedPlan`）与 `turnTrigger: "plan_implementation"`；自由输入则以 `turnTrigger: "plan_feedback"` 保持 `plan` 模式；`Esc` 取消仅切回 `"default"` 并清除确认卡 | 完全缺失 |
| **R04** | **审批决策载荷** | 命令审批：`"accept"` / `{ acceptWithExecpolicyAmendment: { execpolicy_amendment } }` / `{ applyNetworkPolicyAmendment: { network_policy_amendment } }` / `"acceptForSession"`（仅网络） / `"decline"`；文件审批：`"accept"` / `"acceptForSession"` / `"decline"` | [ApprovalCenter.tsx](file:///D:/Repos/codex-desktop-native/src/components/ApprovalCenter.tsx) 混杂 `"本会话允许"` 与 `"记住此规则"` 复选框及 `"拒绝并中断"` (`"cancel"`)，与官方选项映射不一致 |
| **R05** | **`thread/compacted` 上下文压缩通知** | 渲染轻量内联 `contextCompaction` 系统项，不伪造对话轮次 | [App.tsx:3779-3795](file:///D:/Repos/codex-desktop-native/src/App.tsx#L3779-L3795) 凭空塞入一个带 `type: "agentMessage"` 的伪造 `TurnData`（`"🗜️ 上下文已压缩（Context compacted）"`），导致底下长出一排复制/分叉/回滚按钮！ |
| **R06** | **丢失的实时通知项** | 处理 `item/commandExecution/terminalInteraction`、`item/fileChange/outputDelta`、`model/rerouted`、`turn/completed(status="interrupted"|"failed")` | [protocol.ts:328,329,365](file:///D:/Repos/codex-desktop-native/src/protocol.ts#L328-L365) 已定义常量但 [App.tsx](file:///D:/Repos/codex-desktop-native/src/App.tsx) **从未消费**；中断轮未展示 `你已停止，已用时 {time}` |

### 4.4 必须拆除的自造轮子（Custom Wheels to Strip）

严格遵循用户指令 **“不要自己造新轮子”**，以下非官方自创控件必须彻底移除：

1. **助手消息上方的 `"Codex"` 头像与 `"Codex · 进行中"` 标题栏**（[App.tsx:9800-9819](file:///D:/Repos/codex-desktop-native/src/App.tsx#L9800-L9819)）→ 彻底删除，仅保留 `.sr-only` 无障碍语义标题。
2. **助手底栏伪造的 `🔄 重新生成` 按钮**（[App.tsx:9889](file:///D:/Repos/codex-desktop-native/src/App.tsx#L9889) 硬编码发送 `"请重新思考当前任务并重新生成一份更完善的解答。"`）→ 彻底删除！官方无此按钮。
3. **助手底栏平铺的 `⏪ 回滚到此` 与原始 Emoji 文本按钮**（[App.tsx:9868-9924](file:///D:/Repos/codex-desktop-native/src/App.tsx#L9868-L9924)）→ 替换为官方 5 图标幽灵底栏 + `…` 菜单；回退由用户消息行内编辑承载（若保留手动回滚确认弹窗，仅作为用户显式命令或二级入口，不污染底栏）。
4. **用户消息悬浮栏的 `收藏`（Bookmark）与 `Fork` 按钮**（[App.tsx:9746-9791](file:///D:/Repos/codex-desktop-native/src/App.tsx#L9746-L9791)）→ 彻底删除！官方用户操作栏只有 `时间戳` + `复制消息` + `编辑消息`。
5. **Markdown 代码块顶栏的 `{N} lines` 徽章与 `运行` 按钮**（[MarkdownView.tsx:672-696](file:///D:/Repos/codex-desktop-native/src/components/MarkdownView.tsx#L672-L696)）→ 彻底删除！仅保留官方 `自动换行` + `复制代码` 双图标按钮。
6. **TurnDiffPanel 的 `刷新` 按钮与巨型展开面板**（[TurnDiffPanel.tsx](file:///D:/Repos/codex-desktop-native/src/components/TurnDiffPanel.tsx)）→ 重构为官方紧凑 `AoaQ` 汇总卡。
7. **所有输出区卡片中的原始 Unicode Emoji（`📋`/`🔄`/`🌿`/`⏪`/`🔎`/`🖼️`/`🗜️`/`🔍`/`🪝`/`💤`）及中英双语括号（`(Context compacted)` / `(Goal achieved)`）** → 全部替换为标准线性 SVG 图标与官方纯中文文案。

### 4.5 宿主/服务端不支持能力的诚实置灰策略（Zero Fake UI）

遵循用户指令 **“做不到的可以置灰，不要自己造新轮子”**，对于官方 5 图标助手底栏中依赖 ChatGPT 云端专有接口或独立语音后端的按钮，**保留官方图标位与几何排布以保证像素一致，同时明确 `disabled` + 诚实中文 Tooltip，严禁弹出伪成功 Toast**：

| 控件 | 官方能力依赖 | 本项目处理策略 |
|---|---|---|
| 助手底栏 `反馈`（`aria-label="反馈"`） | OpenAI 云端 telemetry / 结构化评分接口（本地 `codex app-server` 未暴露反馈提交 RPC） | 保留按钮图标位，`disabled`，tooltip：`当前本地会话暂不支持提交云端反馈` |
| 助手底栏 `朗读`（`aria-label="朗读"`） | ChatGPT TTS 音频流接口（若后续接入 Windows SAPI / `speechSynthesis` 可真实启用） | 第一期未接 TTS 音频前保持 `disabled`，tooltip：`暂不支持语音朗读`（禁止假播放状态） |
| 助手底栏 `分享`（`aria-label="分享"`） | ChatGPT 云端会话分享链接接口（本地私有线程无公开分享链接） | 保留按钮图标位，`disabled`，tooltip：`本地会话暂不支持云端分享链接` |
| Proposed Plan 预览卡内 `反馈` 图标 | 同上云端反馈接口 | 保留图标位并 `disabled`，其余 3 个图标（`下载 PLAN.md`、`复制`、`在侧栏展开`）100% 真实可用 |

---

## 5. 动作与 RPC 合同真值表

| 区域 | 控件 / 触发方式 | 精确触发动作 / JSON-RPC / 宿主调用 | 状态转换与回归不变量 |
|---|---|---|---|
| 滚底按钮 | 点击 `滚动到底部` | `scrollHost.scrollTo({ top: scrollHost.scrollHeight, behavior: "smooth" })` | 贴底后按钮立即隐藏；上滚超过 `spacer + 112px` 再显现 |
| 用户消息 | 点击 `复制消息` | `navigator.clipboard.write`（纯文本 + HTML，包含被 20 行折叠的全文） | 图标切勾选 `1500ms`，不改变折叠展开状态 |
| 用户消息 | 点击 `编辑消息` → 修改 → 点击 `发送` / `Enter` | 1) 分页线程：`thread/revert({ threadId, beforeTurnId: targetTurn.id })`；非分页：`thread/rollback({ threadId, numTurns: turns.length - targetIdx })`<br>2) `turn/start({ threadId, input: [editedText, ...originalAttachments], turnTrigger: "edit_user_message" })` | 点击 `取消` / `Esc` 还原原气泡且不改数据；流式运行中禁用/隐藏编辑按钮 |
| 助手正文 | 点击文件链接 `src/a.ts#L10-L20` | `openPreviewFile(resolvedPath, startLine)`（在右侧预览/编辑器打开并跳转第 `startLine` 行） | 行号不可被剥离；相对路径按当前线程 `cwd` 解析 |
| 助手代码块 | 点击 `自动换行` / `复制代码` | 本地切换 `white-space: pre-wrap` / 写入剪贴板纯代码文本 | 复制后切勾选 `1500ms`；切换换行不丢失滚动位置 |
| 助手底栏 | 点击 `复制` | 复制整条最终回复 Markdown 纯文本 + 渲染 HTML | 图标切勾选 `1500ms` |
| 助手 `…` 菜单 | 点击 `分支到新聊天` | 1) `const forked = await thread/fork({ threadId })`<br>2) 若 `targetTurnIdx < turns.length - 1`：`await thread/rollback({ threadId: forked.id, numTurns: turns.length - 1 - targetTurnIdx })`<br>3) 刷新列表并跳转 `forked.id` | 严禁传 `lastTurnId`；原线程数据零改动 |
| 助手 `…` 菜单 | 点击 `钩子统计信息` / `自动审查统计信息` | 打开对应统计弹窗（复用 [HookStatsDialog.tsx](file:///D:/Repos/codex-desktop-native/src/components/HookStatsDialog.tsx)，新增自动审查统计弹窗） | 无对应数据时菜单项隐藏 |
| TurnDiff 汇总卡 | 点击 `查看更改` / 文件行 / `Ctrl+Click` / `撤销` / `重新应用` | `查看更改` 或普通点击行：打开右侧 DiffDrawer 并定位该文件；`Ctrl/Cmd+Click`：侧栏打开源文件；`撤销`/`重新应用`：调用 Tauri Git 反向/正向应用本轮 patch（冲突时报错弹窗且不伪装成功） | 撤销成功后按钮切换为 `重新应用`，并刷新 Git 状态 |
| 提案计划卡 | 点击 `下载` / `复制` / `展开` | 下载保存 `PLAN.md`（原生保存或导出）；复制计划 Markdown；右侧面板展开完整可读/可编辑计划视图 | — |
| 命令审批卡 | `允许一次` (`Enter`) / `允许类似命令` / `允许此对话` / `始终允许` / `拒绝` (`Esc`) | 响应 `item/commandExecution/requestApproval`：<br>- `允许一次` → `{ decision: "accept" }`<br>- `允许类似命令` → `{ decision: { acceptWithExecpolicyAmendment: { execpolicy_amendment } } }`<br>- `允许此对话`（仅网络审批）→ `{ decision: "acceptForSession" }`<br>- `始终允许`（仅网络审批）→ `{ decision: { applyNetworkPolicyAmendment: { network_policy_amendment } } }`<br>- `拒绝` → `{ decision: "decline" }` | IME 选字期间 (`isComposing` / `keyCode === 229`) 严禁触发 `Enter`/`Esc`；响应在途防双击 |
| 文件审批卡 | `允许一次` (`Enter`) / `允许所有修改` / `拒绝` (`Esc`) | 响应 `item/fileChange/requestApproval`：`{ decision: "accept" }` / `{ decision: "acceptForSession" }` / `{ decision: "decline" }` | 同上 |
| 权限审批卡 | `允许一次` (`Enter`) / `允许此对话` / `拒绝` (`Esc`) | 响应 `item/permissions/requestApproval`：`permissionsApprovalResponse(params, "turn"|"session", true|false)` | 同上 |
| 多题提问卡 | 选择选项 / 填“其他”提交 / `Esc` | 响应 `item/tool/requestUserInput`：`{ answers: { [q.id]: { answers: [val] } } }`；单选自动翻页；`Esc` 触发 `turn/interrupt`（除非 `autoResolutionMs` 模式返回 `{ answers: {} }`） | 分页 `1 / N` 往返保留已选答案 |
| 计划实施确认卡 | 点击 `是，实施此计划` / 填“其他”提交 / `Esc` | - `是，实施此计划`：`thread/settings/update` 切 `collaborationMode: "default"` → `turn/start({ input: [{ type: "text", text: editedPlan ? "PLEASE IMPLEMENT THIS PLAN:\n" + editedPlan : "Please implement the plan." }], turnTrigger: "plan_implementation" })`<br>- “其他”提交：保持 `plan` 模式调用 `turn/start({ ..., turnTrigger: "plan_feedback" })`<br>- `Esc`：切回 `"default"` 并关闭确认卡 | 提交后立即清除待确认态，避免重复触发 |

---

## 6. 并行开发轨道与严格非重叠文件归属

为便于协调者并行派发实现代理，并**与 P09 输入区（Composer / ModelPicker / WorkspacePopover / HomeView）保持零文件冲突**，推荐拆分为 **3 条可并行主轨 + 1 步轻量集成（仅 `App.tsx` 接线）**：

### 文件隔离约束（严禁跨区修改）
- **绝不触碰（属 P09 输入区）**：`src/components/Composer*.{tsx,css}`、`src/components/HomeView*.{tsx,css}`、`src/components/WorkModelPicker*.{tsx,css}`、`src/components/WorkspacePopover*.{tsx,css}`、`src/components/SlashCommand*.{tsx,css}`、`src/components/Mention*.{tsx,css}`。

### Track A：消息流排版、滚底按钮、用户气泡与助手正文/底栏/Markdown
- **目标**：解决 `U01`–`U08`、`I01`–`I03`、`I08`、拆除自造轮子 #1–#5、诚实置灰底栏云端按钮。
- **独占文件**：
  - `src/components/UserMessageBubble.tsx`（增强 20 行 `19lh` 独立 `…` 行 + `inert` + 原地行内编辑表单组件 `UserMessageInlineEditor` + 2 图标幽灵悬浮栏与时间戳）
  - `src/components/AssistantTurnFooter.tsx` + `src/components/AssistantTurnFooter.css`（新建：官方 5 图标底栏、`alwaysVisible` 逻辑、hover 时间戳、`…` Radix/无障碍下拉菜单、诚实置灰态）
  - `src/components/ThreadScrollToBottomButton.tsx` + `src/components/ThreadScrollToBottomButton.css`（新建：`32×32` / 流式 `40px` 工作点、距底 `> spacer + 112px` 显隐）
  - `src/components/MarkdownView.tsx` + `src/components/MarkdownView.css`（新建独立样式覆盖或精修：20px 圆角代码块、去行数/运行按钮、仅自动换行+复制双图标、全宽无竖线表格、hex 色块方块、带文件图标且保留 `#L` 行号的链接）
  - 单元测试：`src/components/__tests__/outputStreamTrackA.test.tsx`（或现有 vitest/node 回归脚本）

### Track B：思考/活动时间线、工具行、文件变更、TurnDiff、计划卡与 Todo 胶囊
- **目标**：解决 `U09`–`U12`、`I04`、拆除自造轮子 #6–#7。
- **独占文件**：
  - `src/components/ThreadActivityTimeline.tsx` + `src/components/ThreadActivityTimeline.css`（对齐 `用时 12s` 紧凑时间格式、`你已停止，已用时 X`、统一无边框单行活动轨）
  - `src/components/CommandExecutionCard.tsx` + `src/components/CommandExecutionCard.css`（核对折叠单行/展开代码框像素与 `terminalInteraction` 呈现）
  - `src/components/FileChangeCard.tsx`（折叠态改无边框单行 `已编辑 file.ts +X -Y`，展开态内嵌 `max-h-60` 统一 diff 框 + 复制 diff）
  - `src/components/TurnDiffPanel.tsx`（重构为官方紧凑 `AoaQ` 卡片：`已编辑的文件` + `+X -Y` + 最多 3 行 + `再显示 # 个文件` + `撤销`/`重新应用` + `查看更改` 回调 DiffDrawer）
  - `src/components/PlanPanel.tsx`（重构为官方 `nB1X` 蓝环 `第 X / Y 步` 紧凑胶囊 + hover 弹层，另导出 `ProposedPlanCard` 承载 `CQTg` `max-h: 200px` 渐变预览卡 + 下载/复制/侧栏展开）
  - `src/components/McpCallCard.tsx`、`src/components/ToolCallCards.tsx`、`src/components/GeneratedImageCard.tsx`（全部去除厚重盒子与原始 Emoji，统一无边框单行活动行风格）
  - `src/components/OutputActivityCards.css`（新建：集中承载上述卡片样式，避免与 Track A/C 争抢 `src/styles.css`）

### Track C：底部停靠审批/多题提问/计划实施确认卡与协议层修复
- **目标**：解决 `U13`、`I05`–`I07`、`R01`–`R06`。
- **独占文件**：
  - `src/components/ApprovalCenter.tsx` + `src/components/ApprovalCenter.css`（新建/重构：官方 `Ia2g` 风格、`拒绝 [Esc]` + Split 主按钮 `允许一次 [Enter] ▾`、`Enter`/`Esc` 快捷键且防 IME 误触发、3 行命令折叠、`A3S8` `1 / N` 单题分页提问卡、新增 `PlanImplementationCard` 承载 `实施此计划？` / `是，实施此计划`）
  - `src/protocol.ts`（校准 `CommandExecutionApprovalDecision` / `FileChangeApprovalDecision`、补齐 `turnTrigger` 类型与 `forkAndRollback` / `editUserMessage` 辅助纯函数）
  - `src/threadOutputActions.ts`（新建无 UI 依赖纯逻辑模块：封装官方 `forkFromTurn`（`thread/fork` + `thread/rollback`）、`editUserMessageTurn`（`thread/revert|rollback` + `turn/start`）、`implementPlanTurn`（切 `default` + `"Please implement the plan."`）及单测）

### Track D（轻量总装集成，A/B/C 完成后单人串行收口）
- **独占文件**：`src/App.tsx`、`src/styles.css`
- **职责**：
  1. 在 `src/styles.css` 中更新 `.chat-messages-inner` (`max-width: 768px`, `padding: 0 16px 32px`, `8/16/32px` 轮次间距)、用户气泡暗/亮双色与无边框，移除废弃的 `.assistant-header`/`.turn-action-mini-btn` 旧样式。
  2. 在 `src/App.tsx` 中：移除 `"Codex"` 头部与假 `重新生成`；接入 `ThreadScrollToBottomButton`、`AssistantTurnFooter`、`UserMessageInlineEditor`、`ProposedPlanCard`、`PlanImplementationCard`；将 `renderApprovals()` 与 `PlanImplementationCard` 从滚动消息流（原 L9967）迁移至 `.floating-composer-dock` 底部浮层；接通 `forkFromTurn`、`editUserMessageTurn`、`implementPlanTurn`、`openPreviewFile(path, line)`、`TurnDiffPanel -> DiffDrawer`；修复 `thread/compacted` 为内联 `contextCompaction` 项并补齐 `terminalInteraction`、`fileChange/outputDelta`、`model/rerouted` 通知消费。

---

## 7. 验收测试与像素验证计划

### 7.1 静态与自动化验证命令
```powershell
npx tsc --noEmit
npm run build
cargo check --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml
pwsh -NoProfile -File scripts/verify-all.ps1 -Fast
git diff --check
```
- 针对 Track C 必须新增隔离协议单测，断言：
  1. `forkFromTurn` 绝不发送 `lastTurnId`，而是按序调用 `thread/fork` → `thread/rollback({ threadId, numTurns })`。
  2. `editUserMessageTurn` 调用 `thread/revert`（分页）或 `thread/rollback` → `turn/start` 且携带 `turnTrigger: "edit_user_message"` 与原附件。
  3. `implementPlanTurn` 切换 `collaborationMode: "default"` 后发送 `"Please implement the plan."` 与 `turnTrigger: "plan_implementation"`。
  4. `thread/compacted` 通知仅追加内联系统项，不生成带底栏按钮的伪 `agentMessage` 轮次。

### 7.2 实时 Tauri WebView2 像素对照（`1280×860`, DPI 1.0, `zh-CN`）
使用与本调研等价的双轮隔离测试 rollout（不碰真实 `~/.codex`），在真实构建的 Tauri EXE 中采集 4 张对比截图并与 `.ref/parity/pixel-26.1120/reference/output/` 逐项核对：

1. **Dark `#181818` Turn 1**：核对消息流净宽 `736px`（容器 `768px`）、用户气泡 `rgba(50,50,50,0.85)` 无边框 `22px` 圆角、零 Codex 头像/标题、`用时 12s >`、文件类型图标链接、色块方块、无竖线表格、`20px` 圆角代码块（无行数/运行按钮）、底部居中 `32×32` 圆形滚底按钮。
2. **Dark `#181818` Turn 2 底部**：核对 20 行折叠用户气泡（`…` + `显示更多 ⌄`）、末轮常显 5 图标幽灵底栏（云端能力诚实置灰 + `…` 菜单正常展开）、Proposed Plan 渐变预览卡。
3. **Dark `#181818` 活动展开 + 底部审批/计划确认**：核对 `用时 12s ⌄` 展开后的无边框活动行、文件变更展开内嵌 diff、以及审批/多题分页/计划实施确认卡**停靠在底部浮层**且 `Enter`/`Esc` 与中文输入法无冲突。
4. **Light `#ffffff` Turn 1**：核对亮色底面 `#ffffff`、用户气泡 `rgba(233,233,233,0.5)` + `#0d0d0d` 文字、亮色代码块与色块对比度。
