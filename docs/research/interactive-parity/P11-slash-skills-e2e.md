# P11 `/skill` 技能触发与全部 `/` 斜杠命令端到端 1:1 复刻 — 官方 `26.1120.6357.0` 法医级审计与实施规格

> **基准版本（只读，严禁修改）**：
> - Windows 官方 Codex App **`26.1120.6357.0`**（package `26.1120.50957`，`codexBuildNumber 30866`）
> - 官方只读 Webview 解包目录：`D:\Repos\codex-app-offline\build\work\cross-platform-web\codex-offline-26.1120.6357.0\cache\official-bundle\webview\assets\`
> - 官方 `zh-CN` 精确语言包：`webview/assets/locales/keys.4f006d52a0676d42.json.codex-gzip` + `zh-CN.keys.4f006d52a0676d42.1d0a175e24946019.json.codex-gzip`（42,876 词条，100% 原文解码核验）
> - 官方桌面包：`D:\Repos\codex-desktop-native\.ref\reference-desktop-26.1120\app\resources\app.asar` 与随包 `codex.exe`（`0.171.0-alpha.13.2`）
> - 本机运行后端：`codex-cli 0.165.0`（`C:\Users\lus\AppData\Roaming\npm\node_modules\@openai\codex\bin\codex.js`，已导出全部 460 个实验 JSON Schema 并完成隔离 `CODEX_HOME` 实机 JSON-RPC 探针验证）
> **审计日期**：2026-12-01
> **单元状态**：**Step A 调研与法医级全链路审计完成（只读取证，未修改任何产品代码；就绪进入 P11 实施阶段）**

---

## 0. 核心结论：为什么用户会感觉「`/skill` 和各种 `/` 下的功能现在都没有」？

用户明确提出：
> **「比如说我通过 `/skill` 触发，还有各种 `/` 下的功能，现在是不是都没有……我觉得你需要逐个功能验证、对照，做到 1:1 完全的复刻」**
> **「做不到的可以置灰，不要自己造新轮子」**

逐行追踪官方 `26.1120.6357.0` 全部 16 个导入斜杠注册表 `By8V` 的 JS chunk、`$`/`@` 编辑器插件、`codex-cli 0.165.0` 真实协议与本项目当前前端/Rust 实现后，得出**两条铁证结论**：

### 结论 A：关于「`/skill` 触发」的官方真相与本项目 4 重断链
1. **官方 `26.1120.6357.0` 并不存在 `/skill` 或 `/skills` 斜杠命令**：穷举扫描官方全部 `By8V`（`r6` / `KS` / `um`）注册点后，确认 Codex 本地/工作模式下**没有任何 `id: "skill"` 或 `id: "skills"` 的 `/` 命令**。官方触发技能的 3 条真实入口是：
   - **`$` 技能/应用选择器**（`148321.47624a8747.js#vATm`，通过 `skills/list` + `app/list` 加载全部已启用技能与可用应用，支持名称/显示名/路径模糊匹配）；
   - **`@` 与 `+` 统一上下文菜单中的「技能」分组**（`923712.c0c5dc8781.js @45433`、`977823.8755446051.js @54585`，输入 `@` 或点 `+` 即可在 `技能` 分组里直接搜并插入任意技能）；
   - **`/plan` 的 Plan 技能门控分支**（`993845#iR @201844`，当 `plan` 技能激活时，`/plan` 触发 `@Plan` 技能提及并提示 `"/plan 现已改为 @Plan"`）。
   - 此外，自定义 Markdown 提示词（`<CODEX_HOME>/prompts/*.md`）在 `/` 下以 **`/prompts:<id>`** 形式动态注册（`993845#sE/sL @221553` + `app.asar` byte `15578393`）。
2. **为什么本项目连 `$` 和 `@` 里的技能也“看起来完全没有”？我们存在 4 重真实 Bug**：
   - **首页完全没有技能**：`src/App.tsx:2705`（`refreshWorkspaceContext`）在 `!activeWorkspace?.path` 时直接 `return`，导致首页未选项目时 `skills` 永远是 `[]`，输入 `$` 一条技能都搜不到；
   - **用了残缺的本地目录扫描替代真实 `skills/list` RPC**：`src/App.tsx:2722` 调用的是 `tauriInvoke("skills_list_local")`（`src-tauri/src/config_skills.rs:496`），只扫 `<CODEX_HOME>/skills/*` 的一级子目录！**彻底漏掉了 5~6 个 `.system/*` 内置技能（`skill-creator`、`skill-installer`、`imagegen`、`openai-docs`、`review-agent`）、漏掉了 `<cwd>/.agents/skills/*` 项目技能、漏掉了插件技能，且没有 `enabled` / `scope` / `pluginId` / `interface.displayName` / `shortDescription` 字段**——而前端 `src/plugins.ts:867` 明明已经封装好了真实 `skills/list` RPC 却没被主流程接上！
   - **`@` 和 `+` 菜单完全缺失官方「技能」分组**：`src/components/ComposerAutocomplete.tsx:358-587` 的 `@`/`+` 菜单只有 `添加 / 文件 / 插件 / 应用`，**把官方的 `技能` 分组整块漏掉了**；
   - **`$` 插入后的协议载荷类型写错**：`src/composerInputSerialization.ts:258` 把 `$skill` 序列化成了 `{ type: "mention", name, path }`，而 `codex-cli 0.165.0` 的 `UserInput` 明确定义了专用的 **`{ type: "skill", name, path }`（`SkillUserInput`）**，且官方发送显式技能入参时使用 `type: "skill"` + 文本链接 `[$<name>](<path>)`。

### 结论 B：为什么 `/` 下的绝大多数功能“根本看不到或点不动”？发现 **16 个真实断链 Bug**（其中 3 个是灾难级）
- **灾难 Bug #1（直接杀死 11+ 个 `/` 命令）**：`src/components/ComposerBox.tsx:926` 计算 `composerEmpty: !promptInput.trim() && ...`。**只要用户敲下 `/`（或 `/compact`、`/review`、`/init`），`promptInput.trim()` 立即非空，`composerEmpty` 立刻变成 `false`！** 紧接着 `src/slashCommands.ts:589`（`if (base.requiresEmptyComposer && !composerEmpty) continue;`）**当场把全部 11 个 `requiresEmptyComposer: true` 的命令全部隐藏**：`/review`、`/compact`、`/init`、`/new`、`/fork`、`/share`、`/pin`、`/archive`、`/rename`、`/delete` 以及所有 `/prompts:<id>`！
  - 官方 `766401#By8V @51025` 用正则 `D = /^\s*\/[^/\r\n]*\s*$/` 计算 `KJ(e) = e.trim().length !== 0 && !D.test(e)`——单独输入 `/...` 时**视为“无草稿文本”（`composerEmpty === true`）**！
- **灾难 Bug #2（`ComposerBox.tsx:914-943` `autocompleteContext` 至少 6 个字段名/语义错配，导致更多命令永远消失）**：
  - 传的是 `hasWorkspace` 而不是 `hasProject` → `slashCommands.ts:581` 读 `ctx.hasProject` 永远为 `false` → **`/init` 永远隐藏、`/chat` 永远隐藏、`/fork` 工作树选项永远禁用**；
  - 传的是 `agentMode` 而不是 `permissionMode` → `slashCommands.ts:696` 查 `ctx.permissionMode === "auto"` 永远为 `false` → **`/autoreview` 永远隐藏**；
  - 从未传 `useWorktree` → **`/local` 永远隐藏，`/worktree` 描述永远不会变为「关闭工作树模式」**；
  - 传的是 `serviceTier` 而不是 `serviceTierId` / `serviceTierLabel` / `serviceTierAvailable` / `serviceTierDisabledReason` → **`/fast` 永远无法切换为 `/ultrafast` 或在不支持时诚实置灰**；
  - 从未传 `contextUsagePercent` / `isWorktreeThread` → **`/compact` 不显示 `（已使用 X%）`，`/fork` 不显示「在同一工作树中创建聊天分支」**。
- **灾难 Bug #3（所有带子菜单的 `/` 命令完全无法搜索输入）**：`ComposerBox.tsx:984` 的 `handleInputChange` 只要用户输入任意字符就会执行 `setActiveSubmenu(null)`，**直接把子菜单弹关掉**；同时 `ComposerBox.tsx:1173` 把子菜单过滤词硬编码为 `""`，导致 `MCP / 模型 / 推理 / 项目 / 分支 / 审查 / 批准` 全部子菜单过滤逻辑形同虚设。
- **其余 13 项高危断链**：`/prompts:<id>` 磁盘扫描与发送展开全断、`handleForkThread` 忽略 `worktree` 模式、`/review` 子菜单缺少真实分支列表、`/model` 缺两段式「最近使用的模型 `1/2/3` + 匹配的模型」、`/goal` 绕过退出计划模式且 `ThreadGoalModal` 全是英文未汉化、`/memories` 开关不同步后端状态、`/rename <标题>` / `/side <问题>` / `/compact` 直接回车未拦截、`/status` 在 QuickChat 窗口不挂载且不刷新额度、`/feedback` 原本被误标置灰但实测 `codex-cli 0.165.0` 的 `feedback/save` 可真实生成诊断 `.zip`、`QuickSearchModal` 绕过门控直接调 `handleSlashAction`、`/mcp` 漏合并 `config/read` 启停表、`/plan` 经 `executeSlashCommand` 触发双倍 RPC。

---

## 1. 官方 `26.1120.6357.0` 取证地图与 `codex-cli 0.165.0` 协议实测基线

### 1.1 官方 Webview / Desktop `app.asar` 静态取证锚点

| 审计主题 | 官方只读文件 | 精确 Module / 字节偏移锚点 | 取证要点 |
|---|---|---|---|
| **斜杠注册表与空输入框判定** | `webview/assets/async/766401.*.js` | `By8V` (`@50900..54100`)：`r6` / `KS` / `um` / `KJ` / `lQ` / `RE` / `ar` / `uy` | `D = /^\s*\/[^/\r\n]*\s*$/`；`KJ(text) = text.trim().length !== 0 && !D.test(text)`；排序 `sortBy(group??"", title)`；模糊匹配 `[title, id, ...searchAliases]` |
| **Slash 控制器与子菜单搜索** | `webview/assets/async/173367.66b8b56a2e.js` | `SmSR#H` (`@68057`) + 弹窗渲染 `D` | 进入子菜单后切换 `source: { kind: "slash-command", commandId }`，支持子菜单内实时搜索、`showOnlyWhenSearching`、`/model` 空搜索时启用 `1/2/3` 数字快捷键 |
| **编辑器触发器配置（`/` `@` `$`）** | `webview/assets/async/579325.fc8571b195.js` | `wON9#ez` | 映射 `{ "/": "slash-command", "@": "at-mention", "$": "skill-mention" }`（无任何 `/skill` 别名） |
| **`$` 技能/应用选择器** | `webview/assets/async/148321.47624a8747.js` | `vATm#H` (`@21000..28000`)、`uAWm#a` | 汇总 `skills/list` + 云端技能 + `app/list`（`isAccessible && isEnabled`）；过滤 `enabled && isPublic !== false`；前缀 `+100` 权重与 `/skills/<rel>/SKILL.md` 匹配；右侧来源 `内置 / 来自 {plugin} / 项目 / 由管理员安装 / 本地文件` |
| **`@` / `+` 统一上下文中的技能** | `webview/assets/async/923712.c0c5dc8781.js`<br>`webview/assets/async/977823.8755446051.js` | `923712 @45433`、`977823 @54585` | `composer.atMentionList.skills`（`技能` 分组），与 `文件 / 插件 / 应用` 并列，匹配 `name / displayName / @displayName` 并执行 `insertSkillMentionAtSelection` |
| **主 Composer 22 个 Slash 注册 + 提交拦截** | `webview/assets/async/993845.87872ed7a7.js` | `ly` (`status` `@134859`)、`l9` (`worktree-prompt` `@142348`)、`iR` (`plan-mode` `@203367`)、`sE/sL` (`custom-prompt` `@221553`)、`sQ/s2` (`review-mode` `@226423`)、`autoreview` (`@234730`)、`dl` (`pet` `@235290`)、`dw` (`chat` `@237294`)、`dx` (`compact` `@238984`)、`dC` (`fork` `@242005`)、`dM` (`goal` `@245113`)、`ide-context` (`@250296`)、`d_` (`init` `@253213`)、`dO/dF/dH` (`mcp` `@261570`)、`dQ` (`memories` `@265768`)、`cw` (`reasoning` `@270484`)、`model` (`@278571`)、`c_` (`project` `@281373`)、`usage` (`@287832`)、`new` (`@293780`)、`ht` (`@321978` 提示词展开)、`SXKD#M` (`share` `@710214`) | 完整涵盖主 Composer 全部注册条件、zh-CN 键、子菜单结构、RPC 参数与提交拦截（`/rename`、`/goal`、`/side`、`/prompts:<id>`） |
| **`/review` 分支子菜单与提示词构建** | `webview/assets/async/177803.dace085d38.js` | `n6OE#prepareCodeReviewRequest` + `yVD3#ReviewSlashCommandSubmenuRegistration` | Section 1：`审查未提交的更改`；Section 2：`对照基础分支审查`（`[defaultBranch ?? "main", ...recentBranches]` 去除当前分支），提交 `turnTrigger: "code_review"` + 合并基 SHA |
| **会话管理 4 命令（`/pin` `/archive` `/rename` `/delete`）** | `webview/assets/async/131169.0fb82e179a.js`（及 `23561`/`344668`/`428017`/`977823` 同构块） | `@20247` (`pin`)、`@21302` (`archive`)、`@22420` (`rename`, 含 `onSubmit`)、`@23497` (`delete`) | 均设 `requiresEmptyComposer: true`，仅在活跃会话注册 |
| **`/local` 与 `/worktree`** | `webview/assets/async/122854.7effe349c0.js` | `@59228..60400`、`@95977` | Home/Work 模式切换，`/worktree` 启用态描述切为「关闭工作树模式」 |
| **`/sketch`、`/side` 与内联 `/rename` 提交** | `webview/assets/async/779071.5038e9f252.js` | `@110522` (`sketch`, `triggers: ["/","@"]`, `searchAliases: ["draw","drawing"]`)、`@118060` (`side`)、`WXM8` (`/^\/rename(?:\s+([\s\S]+))?$/`) | 内联 `/rename 新标题` 直接执行重命名并清空输入框 |
| **全局 `/feedback` 与诊断打包/上传** | `webview/assets/async/886197.c743fd93b0.js`<br>`webview/assets/async/239394.*.js` | `886197#dH` (`@240869`, `dG.um` 全局注册)、`dW`、`239394` (`feedback/upload` & `feedback/save`) | 支持通过 `feedback/save` 导出本地诊断 `.zip` 及通过 `feedback/upload` 上传云端（账号无权时优雅降级保留本地诊断） |
| **ChatGPT 专属命令（非 Codex 本地范围）** | `webview/assets/async/977823.8755446051.js` | `read-aloud` (`@143364`)、`custom-gpt` (`@146538`)、`dictate` (`@147497`)、`chatgpt-system-hint:*` (`@153350`)、`chatgpt-lockdown` (`@208734`) | 仅 ChatGPT 对话界面使用，不注入 Codex 本地 Composer |
| **Electron 主进程自定义提示词扫描** | `.ref/reference-desktop-26.1120/app/resources/app.asar` | `sendCustomPrompts` → `custom-prompts-updated`（byte `15578393`） | 扫描 `<CODEX_HOME>/prompts/*.md` 解析 YAML frontmatter（`description`、`argument-hint`）推送前端 `s_.L` |
| **App-Server `turn/start` 与 `skillMention` 序列化** | `webview/assets/async/49792.d8d33ace73.js` | `@2316197`（全 RPC 表）、`@4734061`（`[$<name>](<path>)` 文本序列化）、`@8182485`（`skills/list` 调用） | 明确 `skillMention` 文本与结构化 `UserInput` 编码规则 |

### 1.2 `codex-cli 0.165.0` 实验 Schema 与隔离 `CODEX_HOME` 实机 JSON-RPC 探针结果

已使用 `codex app-server generate-json-schema --experimental` 导出 `codex-cli 0.165.0` 全部 **176 个 `ClientRequest` / 820 个 v2 类型定义**，并在**临时隔离 `CODEX_HOME` 与临时工作区**中逐一对 `codex-cli 0.165.0` 执行真实 JSON-RPC 探针（同步对比了官方随包 `codex.exe 0.171.0-alpha.13.2`），实测结果如下：

| RPC 方法 / Schema 类型 | `0.165.0` Schema 状态 | 隔离实机探针入参 | 隔离实机实测结果 | 关键参数 / 坑点 |
|---|---|---|---|---|
| `skills/list` | 存在（`SkillsListParams`） | `{ cwds: [tempWork], forceReload: true }` | **PASS**（返回 7 条：`repo-0165(repo)`、`demo-0165(user)` + 5 个 `system` 内置技能：`imagegen` / `openai-docs` / `review-agent` / `skill-creator` / `skill-installer`） | 首页无项目时传 `{}` 仍返回 `user`/`system`/`admin` 技能！必须取代 `skills_list_local` |
| `UserInput` → `SkillUserInput` | 存在（`type: "skill"`） | `{ type: "skill", name, path }` | **Schema 实证支持**（与 `MentionUserInput` `{ type: "mention", name, path }` 并存） | 技能必须发 `type: "skill"`（不是 `mention`） |
| `mcpServerStatus/list` | 存在（`ListMcpServerStatusParams`） | `{ cursor: null, limit: 100, detail: "toolsAndAuthOnly" }` | **PASS**（`{"data":[],"nextCursor":null}`） | 需与 `config/read` 的 `mcp_servers` 合并才知「已启用/已禁用」 |
| `collaborationMode/list` | 存在 | `{}` | **PASS**（返回 `Plan`、`Default`） | `/plan` 与 `thread/settings/update` 的真实能力源 |
| `thread/settings/update` | 存在 | `{ threadId, collaborationMode: { mode: "plan", settings: ... } }` | **PASS**（`{}`） | 用于 `/plan`、`/model`、`/reasoning` 会话级即时更新 |
| `thread/compact/start` | 存在（`ThreadCompactStartParams`） | `{ threadId }` | **Schema 存在**（需有对话消息的会话） | 入参仅 `{ threadId }`；响应进行中不可用需提示 toast |
| `thread/fork` | 存在（`ThreadForkParams`） | `{ threadId, cwd? }` | **PASS**（返回新 `thread.id`） | 支持传入新 worktree 的 `cwd`！当前 `App.tsx` 未传 |
| `thread/name/set` | 存在 | `{ threadId, name }` | **PASS**（`{}`） | 用于 `/rename` 与内联 `/rename 新标题` |
| `thread/archive` / `unarchive` | 存在 | `{ threadId }` | **Schema 存在**（P02/侧栏已实测） | 用于 `/archive` |
| `thread/delete` | 存在 | `{ threadId }` | **PASS**（叶节点 `{}`；存在子 fork 时返回 `-32600` 真实错误） | 删除父线程被拒时必须如实展示后端错误，不可假成功 |
| `thread/goal/set` / `get` / `clear` | 存在 | `{ threadId, objective, status: "active" }` | **PASS**（返回完整 `goal` 对象） | `/goal` 与 `ThreadGoalModal` 真实持久化 |
| `thread/memoryMode/set` | 存在（`ThreadMemoryModeSetParams`） | `{ threadId, mode: "disabled" \| "enabled" }` | **PASS**（`{}`） | 控制「生成记忆」开关；另需核对 `config/read` / `thread/memory/read` 初始化值 |
| `thread/approveGuardianDeniedAction` | 存在（`event`, `threadId`） | `{ threadId, event }` | **Schema 存在**（需真实 guardian denial event） | 用于 `/autoreview` 子菜单批准最近一次自动审查驳回 |
| `review/start` | 存在（`ReviewStartParams`） | `{ threadId, target: { type: "uncommittedChanges" \| "baseBranch", branch? }, delivery? }` | **Schema 存在**（同时官方 `177803` 也用 `turnTrigger: "code_review"` + `mergeBase`） | 后端原生支持 `uncommittedChanges` 与 `baseBranch` 两种 target |
| `account/rateLimits/read` | 存在 | `{}` | **Schema 存在** | `/status` 打开时需主动刷新，避免只读陈旧缓存 |
| `feedback/save` | **存在**（`FeedbackSaveParams`） | `{ classification, reason, includeLogs: false, savePath, threadId }` | **PASS**（实测成功在磁盘生成真实 `diag0165.zip`！） | **推翻 P09 旧误判**：`/feedback` 的本地诊断导出在 `0.165.0` 完全可用！ |
| `feedback/upload` | **存在**（`FeedbackUploadParams`） | `{ classification, reason, includeLogs, threadId, tags }` | **Schema 存在**（未登录/策略限制返回 `-32602`） | 失败时按官方 `239394` 优雅降级保留本地诊断 `.zip` |
| `app/list` | 存在 | `{}` | **Schema 存在**（受账号连接状态决定） | `$` 与 `@` 的应用列表来源 |

> **关键纠偏（诚实原则）**：旧 P09 文档把 `/feedback` 归类为“后端不支持、应永久置灰”；本次通过 `0.165.0` Schema 导出与隔离实机探针证实 **`feedback/save` 与 `feedback/upload` 均为 `0.165.0` 原生 RPC，且 `feedback/save` 可真实生成诊断 `.zip` 文件**！因此 `/feedback` **不应置灰**，应实现真实的反馈与诊断保存弹窗。相反，`/sketch`（无原生绘图画布）与无 IDE 连接时的 `/ide`、实验门控未开的 `/worktree-prompt` 才是真正应诚实置灰/隐藏的项。

---

## 2. 官方 `26.1120.6357.0` 技能（Skills）触发全链路架构规格

### 2.1 三条官方技能入口（以及为什么不能伪造 `/skill` 命令）

```text
官方 26.1120.6357.0 技能发现与触发总链路
========================================
数据源：codex app-server `skills/list` ({ cwds: cwd ? [cwd] : undefined, forceReload })
        ↳ 返回全量四层 scope：
          1. system  → `<CODEX_HOME>/skills/.system/*/SKILL.md`     → 右侧标签：「内置」
          2. plugin  → `pluginId != null`（插件携带技能）             → 右侧标签：「来自 {plugin}」
          3. repo    → `<cwd>/.agents/skills/*/SKILL.md` 等项目技能  → 右侧标签：「项目」
          4. admin   → 管理员下发技能                                 → 右侧标签：「由管理员安装」
          5. user    → `<CODEX_HOME>/skills/*/SKILL.md`              → 右侧标签：「本地文件」
        ↳ 前端过滤规则：`skill.enabled === true && skill.isPublic !== false`

入口 1（主入口）：键入 `$`（或 `$query`）→ `148321#vATm` SkillMentionList
  - 范围：首页（无项目）和会话页均可用！首页传 `cwds: undefined` 照常列出内置/用户/插件技能。
  - 内容：已启用技能 + 可访问已启用 Apps（`app/list`: `isAccessible && isEnabled`）。
  - 匹配排序：模糊匹配 `name`、`displayName`、路径 `/skills/<rel>/SKILL.md`，`name` 前缀命中额外 `+100` 分；同分按 `displayName`、原序稳定排序。
  - 选中行为：插入技能提及（文本 `[$<name>](<path>)` 或 P12 富文本芯片）并记录结构化入参。

入口 2（统一上下文入口）：键入 `@` 或点击 `+` → `923712 @45433` / `977823 @54585`
  - 在「添加 / 文件 / 插件 / 应用」同级渲染 **`技能`**（`composer.atMentionList.skills`）分组！
  - 支持直接搜索 `name`、`displayName`、`@displayName`；加载中显示 `正在加载技能…`（`composer.atMentionList.skillsLoading`）。
  - 选中行为与 `$` 完全一致，插入技能提及并写入 `UserInput::Skill`。

入口 3（Plan 技能门控）：键入 `/plan`（或 `@Plan`）→ `993845#iR`
  - 常规 Codex 模式下切换 `collaborationMode` 为 `plan` / `default`；
  - 若账号/环境启用了 `plan` 技能且当前不在 plan 模式，`/plan` 改为插入 `@Plan` 技能提及并展示官方提示 `"/plan 现已改为 @Plan"`。

提交序列化（`turn/start` & `turn/steer`）：
  - 文本中对应 `$name` 序列化为 `[$<name>](<path>)`（`49792 @4734061`）；
  - `input[]` 数组中追加 **`{ type: "skill", name: skill.name, path: skill.path }`**（`SkillUserInput`，`codex-cli 0.165.0` Schema 第 157 行），不再错发 `type: "mention"`！
```

### 2.2 针对用户输入 `/skill` / `/skills` / `/技能` 的诚实处理（不造假轮子）
- **未过滤的 `/` 弹层必须 100% 与官方 `26.1120.6357.0` 列表一致**，严禁私自往 `/` 根目录塞入一个官方不存在的 `/skills` 伪命令（违背「不要自己造新轮子」与 1:1 复刻原则）。
- **当用户实际键入 `/skill`、`/skills` 或 `/技能` 导致 `/` 列表过滤为空时**：
  - 官方默认空态文案为 `无命令`（`composer.slashCommands.noResults`）。
  - 我们可以在**空态提示行**内给出不破坏列表结构的诚实引导（例如：`无命令 — 技能请使用 $ 或 @ 触发`，并提供一个快捷按钮直接把当前 `/skill...` 切换为 `$` 触发态），既 **0 伪造官方命令**，又让习惯 CLI 语法的用户零困惑直达真实 `$` 技能选择器。

---

## 3. 逐项 1-by-1 完整真值表（ALL `/` 命令 + `$` / `@` 技能触发 + 非 Codex 边界）

> **状态图例**：
> - `Working`：官方 UI、门控、子菜单、RPC 载荷、结果回读均已端到端闭环（当前仅极少数项达标）
> - `Broken`：命令已注册或有部分代码，但存在门控/隐藏/子菜单/RPC/状态同步断链，用户实际触发失败或行为偏离官方
> - `Missing`：官方存在且 `0.165.0` 支持，但本项目未接入、缺失组件或错误置灰
> - `Must Grey Out`：官方存在但当前宿主/后端能力真实缺失，按「做不到的置灰、不造假」原则诚实置灰或依真实连接状态隐藏

### 3.1 Codex 技能触发与自定义提示词（3 项）

| Command | Official 26.1120 UI & RPC | Current Actual Behavior in Our App | Status | Exact Fix Needed | Live E2E Test Case ID |
|---|---|---|---|---|---|
| **`$` 技能/应用选择器** | `148321#vATm`：首页与会话页均可用；调 `skills/list`（无项目传 `{}`，有项目传 `{ cwds: [cwd] }`）+ `app/list`；过滤 `enabled && isPublic !== false`；模糊匹配 `name`/`displayName`/`/skills/<rel>/SKILL.md`（前缀 `+100`）；右列显示 `内置 / 来自 {plugin} / 项目 / 由管理员安装 / 本地文件`；提交发送 `UserInput` `{ type: "skill", name, path }` + 文本 `[$name](path)` | `App.tsx:2705` 在首页无项目时直接 `return` 导致 `skills=[]`；`App.tsx:2722` 调 Rust `skills_list_local` 只扫 `<CODEX_HOME>/skills/*`，漏 `.system/*` 与项目/插件技能且缺 `enabled`/`scope`/`pluginId`；`ComposerAutocomplete.tsx:589` 未过滤 disabled、用路径正则猜来源、无 `app/list`；`composerInputSerialization.ts:258` 错发 `{ type: "mention" }` | **Broken** | 1) `App.tsx` 改调 `listSkills()`（`skills/list` RPC），首页无项目也加载；2) 扩展 `SkillInfoItem` 携带 `enabled`/`scope`/`pluginId`/`displayName`/`shortDescription`；3) `$` 弹层按官方过滤/评分/来源标签渲染并合入可用 Apps；4) `composerInputSerialization.ts` 改为输出 `{ type: "skill", name, path }`（文本 `[$name](path)`） | `P11-E2E-01`、`P11-E2E-02` |
| **`@` / `+` 菜单「技能」分组** | `923712 @45433`、`977823 @54585`：统一上下文菜单含 `技能`（`composer.atMentionList.skills`）分组，列出 `enabled` 技能，匹配 `name`/`displayName`/`@displayName`，选中插入技能提及 | `ComposerAutocomplete.tsx:358-587` 完全没有 `技能` 分组，只有 `添加 / 文件 / 插件 / 应用` | **Missing** | 在 `@` / `+` 统一上下文菜单中新增官方 `技能` 分组，复用 `skills/list` 真实数据并支持 `@` 搜索匹配与点击/回车插入 | `P11-E2E-03` |
| **`/prompts:<id>` 自定义提示词** | `993845#sE/sL @221553` + `app.asar @15578393` + `ht() @321978`：扫描 `<CODEX_HOME>/prompts/*.md` 解析 YAML frontmatter（`description`、`argument-hint`），在 `/` 注册 `prompts:<id>`（`requiresEmptyComposer: true`）；选中回填 `/prompts:<id> <argumentHint>` 并聚焦；提交时展开为 `<promptBody>\n<args>` 发给模型 | `composerSlashController.ts:224` 虽写了 `parseCustomPromptMarkdown` 却是死代码：Rust 无扫描命令、`App.tsx` 从未加载/传入 `customPrompts`、`ComposerBox` `composerEmpty` Bug 也会把它隐藏、`handleSendMessage` 从未展开 `/prompts:<id>` | **Missing** | 1) 在 `src-tauri/src/config_skills.rs` + `lib.rs` 新增 `prompts_list_local` 读取 `<CODEX_HOME>/prompts/*.md`；2) `App.tsx` 启动/聚焦时加载并传入 `ComposerBox`；3) 修复 `composerEmpty` 后在 `/` 展示并回填；4) `handleSendMessage` 实现官方 `ht()` 展开逻辑 | `P11-E2E-04` |

### 3.2 Codex 本地/工作模式全部 30 个内置 `/` 斜杠命令（穷举 `By8V` 全部注册点）

| Command | Official 26.1120 UI & RPC | Current Actual Behavior in Our App | Status | Exact Fix Needed | Live E2E Test Case ID |
|---|---|---|---|---|---|
| **`/plan`** (`plan-mode`) | `993845#iR @203367`：`triggers: ["/","@"]`，标题 `计划模式`，描述 `开启计划模式` / `关闭计划模式`（若 plan skill 激活则显示 `套餐`/`使用“套餐”技能` 并插 `@Plan`）；调 `collaborationMode/list` + `thread/settings/update` | `/` 与 `@` 可触发，但 `ComposerBox.tsx:1030` 直调 `onTogglePlanMode()` 而 `composerSlashController.ts:352` 又同时调 `togglePlanMode` + `thread/settings/update`（经 QuickSearch 触发会发**双倍 RPC**）；缺少对 `collaborationMode/list` 能力门控与 plan-skill 兼容分支 | **Broken** | 统一走单一 `onTogglePlanMode` 路径消除双 RPC；读取 `collaborationMode/list` 确认 `plan` 可用再启用；保留关闭计划模式文案同步 | `P11-E2E-05` |
| **`/review`** (`review-mode`) | `993845#s2 @226423` + `177803#yVD3`：`requiresEmptyComposer: true`，标题 `代码审查`，描述 `审查未提交的更改，或与某个分支进行比较`；二级子菜单含 Section 1 `审查未提交的更改` + Section 2 `对照基础分支审查`（真实候选分支列表 `[defaultBranch ?? "main", ...recentBranches]` 去除当前分支）；发送 `review/start` 或 `code_review` 轮次 | **1) 因 Bug #1 `composerEmpty` 永远在 `/` 中被隐藏！** 2) 即使打开子菜单，`ComposerAutocomplete.tsx:822-845` 只硬编码 2 个固定项，没有真实分支列表；3) 子菜单内输入任意字符立刻被 `ComposerBox.tsx:984` 关闭 | **Broken** | 1) 修复 Bug #1 `composerEmpty`；2) 修复 Bug #4 子菜单搜索保活；3) 把 `gitBranches` + `defaultBranch` + `currentBranch` 传入 `review` 子菜单渲染官方两段式结构（含逐分支项）；4) 实测 `review/start`（uncommitted 与 baseBranch）端到端返回 | `P11-E2E-06` |
| **`/compact`** (`compact`) | `993845#dx @238984`：`requiresEmptyComposer: true`，标题 `压缩`，描述 `压缩此聊天的上下文` / `压缩此聊天的上下文（已使用 {usage}%）`；仅活跃会话启用；运行中点击弹危险 toast「聊天期间无法使用 Compact」；调用 `thread/compact/start({ threadId })` | **1) 因 Bug #1 `composerEmpty` 永远在 `/` 中被隐藏！** 2) `ComposerBox.tsx` 从未传 `contextUsagePercent`，描述永远无用量百分比；3) 直接敲 `/compact` 回车（弹层关闭时）会作为普通文本发给模型 | **Broken** | 1) 修复 Bug #1；2) `ComposerBox` 透传 `contextUsagePercent`；3) `handleSendMessage` 增加裸 `/compact` 拦截；4) 核对运行中拦截 toast 文案与 `thread/compact/start` 实测 | `P11-E2E-07` |
| **`/init`** (`init`) | `993845#d_ @253213`：`requiresEmptyComposer: true`，标题 `初始化`，描述 `创建包含 Codex 指令的 AGENTS.md 文件`；仅已选项目可用；先检查 `<cwd>/AGENTS.md` 是否已存在，存在则 info toast「此处已存在 AGENTS.md。为避免覆盖，已跳过 /init。」，否则发送官方 `Repository Guidelines` 提示词 | **双重死亡**：1) Bug #1 `composerEmpty` 隐藏；2) Bug #2 `ComposerBox.tsx:921` 传 `hasWorkspace` 而 `slashCommands.ts:581` 读 `hasProject` → 永远隐藏！即使强行调通，文件检测逻辑需在真实工作区验证 | **Broken** | 修复 Bug #1 + Bug #2（统一 `hasProject`）；校验 `<cwd>/AGENTS.md` 存在跳过 toast 与不存在时自动发起 `turn/start` | `P11-E2E-08` |
| **`/new`** (`new`) | `993845 @293780`：`requiresEmptyComposer: true`，标题 `新聊天`，描述 `在同一工作空间中开启空白聊天`；仅活跃会话或已有内容时启用；新建空白会话保留当前工作空间 | **因 Bug #1 `composerEmpty` 永远在 `/` 中被隐藏！** 实际 `App.tsx:7827` handler 可执行 | **Broken** | 修复 Bug #1 `composerEmpty`，补上活跃会话清空并保持当前项目的 E2E 回归 | `P11-E2E-09` |
| **`/fork`** (`fork`) | `993845#dC @242005`：`requiresEmptyComposer: true`，标题 `创建聊天分支`；无项目直接 fork（描述 `基于此聊天创建分支`）；有项目打开子菜单：项 1 `创建聊天分支` / `在同一工作树中创建聊天分支`，项 2 `在新工作树中创建聊天分支`；调用 `thread/fork({ threadId, cwd? })` | **三重断链**：1) Bug #1 隐藏；2) Bug #2 `hasProject` 永远 `false` 导致工作树选项被禁用且未传 `isWorktreeThread`；3) **最致命：`App.tsx:7835-7838` 仅 `setUseWorktree(true)` 后调 `handleForkThread()`，但 `handleForkThread`（`App.tsx:5244`）完全无视 `useWorktree`，永远在当前 `activeWorkspace.path` 上 fork，不会创建新工作树！** | **Broken** | 1) 修复 Bug #1 + Bug #2（透传 `hasProject`、`isWorktreeThread`）；2) `handleForkThread(forkMode)` 在 `forkMode === "worktree"` 时先调用真实 worktree 创建命令生成隔离目录，再以 `{ threadId, cwd: worktreePath }` 调用 `thread/fork` | `P11-E2E-10` |
| **`/status`** (`status`) | `993845#ly/lC @134859`：`requiresEmptyComposer: false`，标题 `状态`，描述 `显示聊天 ID、上下文用量和速率限制`；打开状态弹窗 `lf`（会话 ID 复制、关联子聊天列表、上下文进度条 `████░░░░` + 剩余%、各时间窗口速率限制条 + 重置时间 + 警报）并同步最新额度 | 主窗可弹窗，但存在 3 处缺陷：1) `App.tsx:7760` 在 QuickChat 窗口允许 `/status`，但 `App.tsx:8806-8841` 未挂载 `<ComposerStatusDialog>` 导致点击无反应；2) 打开弹窗时未主动调 `account/rateLimits/read` 刷新；3) `ComposerStatusDialog.tsx` 缺少官方 `████░░░░` 可视化进度条与子线程展开列表 | **Broken** | 1) QuickChat 窗口同步挂载 `<ComposerStatusDialog>`；2) 打开时触发 `account/rateLimits/read` 刷新；3) 对齐官方进度条与 `zh-CN` 文案（子线程列表预留接口与 P14 对齐） | `P11-E2E-11` |
| **`/mcp`** (`mcp`) | `993845#dO/dF/dH @261570`：`requiresEmptyComposer: false`，标题 `MCP`，描述 `显示 MCP 服务器状态`；打开子菜单时才懒加载 `mcpServerStatus/list` 并与 `config/read` 的 `mcp_servers` 合并，展示每台服务器的名称、`已启用/已禁用` 与认证状态（`未经身份验证 / 已通过身份验证 (OAuth) / 已通过身份验证（API 密钥） / 不支持身份验证`），条目为只读展示项（`disabled: true`）；空态显示 `未配置 MCP 服务器` | 1) `App.tsx:7725` 调 `fetchMcpServerStatusList` 时未传 `configuredEnabledMap`（从 `config/read` 解析的 `mcp_servers` 启停表），所有服务器一律硬判为「已启用」；2) 子菜单内输入字符会被 Bug #4 直接关闭 | **Broken** | 1) 修复 Bug #4 子菜单搜索保活；2) 进 `/mcp` 子菜单时并行拉取 `mcpServerStatus/list` + `config/read` 构建 `configuredEnabledMap`，准确区分已启用/已禁用与认证态 | `P11-E2E-12` |
| **`/model`** (`model`) | `993845 @278571`：`requiresEmptyComposer: false`，标题 `模型`（无行内描述）；二级子菜单分两区：Section 1 `最近使用的模型`（最多 3 条，带 `1`/`2`/`3` 数字徽标 + 推理强度 + 速度档，空搜索时支持直接按 `1/2/3` 切换）；Section 2 `匹配的模型`（`showOnlyWhenSearching: true`，输入搜索时展示全部可选模型）；对话中途切模型弹官方警告 toast（`composer.modelChangeDuringConversationWarning.v2.toast`） | 1) `ComposerAutocomplete.tsx:684-708` 只是平铺所有模型，缺失「最近使用的模型 `1/2/3`」分区与数字快捷键；2) Bug #4 导致进子菜单后**完全不能打字搜索模型**；3) 缺少对话中途切换模型的警告 toast | **Broken** | 1) 修复 Bug #4 子菜单搜索；2) 持久化最近 3 组 `(model, reasoningEffort, serviceTier)` 配置，在 `/model` 子菜单按官方两段式渲染并支持空搜索按 `1/2/3` 选择；3) 已有消息的会话切模型时弹出官方警告 toast 并调 `thread/settings/update` | `P11-E2E-13` |
| **`/reasoning`** (`reasoning`) | `993845#cw @270484`：`requiresEmptyComposer: false`，标题 `推理`，行内描述为当前推理档中文名（`无/极低/轻度/中/高/极高/Max/持续/Ultra`）；子菜单列出当前模型实际支持的推理档，右侧 `✓` 标记当前档；选中更新推理档并调 `thread/settings/update` | 选项列表存在且点击可切，但 1) Bug #4 导致子菜单无法打字过滤；2) `slashCommands.ts` 推理档中文标签需逐项对照官方 `zh-CN`（`low`=`轻度`、`minimal`=`极低`、`xhigh`=`极高`、`persistent`=`持续`，避免旧文案「低/最少」） | **Broken** | 1) 修复 Bug #4；2) 核对全部 9 档 `zh-CN` 标签与官方 `moNn` 100% 一致；3) 确认选中后既更新本地 state 又发 `thread/settings/update` | `P11-E2E-13` |
| **`/fast` & `/ultrafast`** (`service-tier:*`) | `993845 @282000+`：动态注册当前账号/模型支持的速度档（`/fast` 快速、`/ultrafast` 超快）；激活态描述切为 `关闭 {serviceTier} 并返回标准速度`（`composer.speedSlashCommand.disableDescription`）；切换 `serviceTier` | Bug #2 `ComposerBox.tsx:928` 传了 `serviceTier` 而不是 `serviceTierId`/`serviceTierLabel`/`serviceTierAvailable`/`serviceTierDisabledReason`，导致永远只显示固定 `/fast`，无法根据运行时能力显示 `/ultrafast` 或在不支持时诚实置灰 | **Broken** | 修复 `ComposerBox.tsx` `autocompleteContext` 传参，读取当前模型/账号真实支持的 `serviceTier` 列表动态渲染 `/fast` / `/ultrafast` 与禁用态 | `P11-E2E-14` |
| **`/goal`** (`goal`) | `993845#dM @245113`：`triggers: ["/","@"]`，标题 `目标`，描述 `设置要持续追求的目标`，支持 `goooal` 正则（`/^go+(?=a?l?$)/i`）；选择时若处于计划模式先退出计划模式再打开目标编辑弹窗；也支持输入 `/goal 目标内容` 直接回车设置（调 `thread/goal/set`） | 1) `ComposerBox.tsx:1036` 拦截 `open_goal_dialog` 直开弹窗，**绕过了 `composerSlashController.ts:365` 的退出计划模式逻辑**；2) **`src/components/ThreadGoalModal.tsx:68-115` 仍是 100% 未汉化英文**（`Edit goal`/`Set goal`/`Cancel`/`Save`）；3) 需核验现有目标替换确认提示 | **Broken** | 1) `open_goal_dialog` 执行前自动退出 `planMode`；2) 按官方 `zh-CN` 语言包 100% 汉化 `ThreadGoalModal.tsx`（`编辑目标`/`目标`/`描述你的目标，并设定可衡量的预期成果，以取得最佳效果`/`取消`/`保存`/`清除目标`）；3) 验证内联 `/goal <text>` 与弹窗两条路径均真实写入 `thread/goal/set` | `P11-E2E-15` |
| **`/project`** (`project`) | `993845#c_ @281373`：`triggers: ["/","@"]`，标题 `在项目中使用 Work`，描述 `为新聊天选择项目`；仅首页（新聊天，非 cloud）可用；子菜单含 `无（不在任何项目中工作）` + 全部项目列表（右侧 `✓` 标记当前项，支持名称/路径搜索） | 子菜单基本可点，但 Bug #4 导致子菜单**无法打字搜索项目**；且在会话页仍需确认严格隐藏（仅首页新聊天启用） | **Broken** | 1) 修复 Bug #4 支持按项目名和路径搜索；2) 严格核对 `enabled: !hasActiveThread && !isCloud` 门控与选中「无」/项目后顶棚同步刷新 | `P11-E2E-16` |
| **`/chat`** (`chat`) | `993845#dw @237294`：`requiresEmptyComposer: false`，标题 `聊天`，描述 `不要在项目中工作`；仅首页已选项目时启用（选中后清除项目进入无项目聊天） | **因 Bug #2 `hasProject` 永远为 `false`，`/chat` 在 `/` 中永远隐藏！** | **Broken** | 修复 Bug #2 传入 `hasProject`，验证首页有项目时可见、点击清除项目且无项目时自动隐藏 | `P11-E2E-16` |
| **`/side`** (`side`) | `779071 @118060` + `993845 @440959`：`requiresEmptyComposer: false`，标题 `侧边`，描述 `发起侧边聊天`；仅主会话可用（首页提示 `/side 在当前聊天开始前不可用`，侧边聊天内提示 `侧边聊天中无法使用 /side。请先返回主聊天`）；支持 `/side` 打开侧聊，也支持内联 `/side 问题内容` 直接发送至侧聊 | `/` 触发目前仅切面板，`handleSendMessage` 未拦截内联 `/side <问题>`（会把 `/side xxx` 当普通文本发给主聊天！），且首页/侧聊内禁用的诚实提示不完整 | **Broken** | P11 负责：1) `/` 门控与禁用提示文案对齐官方；2) `handleSendMessage` 解析 `/side <prompt>` 并通过统一回调交接给 **P13 Side Chat**（侧聊本身 UI/RPC 归 P13，严禁越界实现） | `P11-E2E-17` |
| **`/usage`** (`usage`) | `993845 @287832`：`requiresEmptyComposer: false`，标题 `用量`，描述 `打开用量和账单设置`；跳转 `/settings/usage` | 在 `/` 中可见且调用 `onOpenSettings("usage")` 可打开用量设置页 | **Working** | 保留现有实现，纳入 E2E 回归确认路由与窗口焦点返回 | `P11-E2E-18` |
| **`/memories`** (`memories`) | `993845#dQ @265768`：`requiresEmptyComposer: false`，标题 `记忆`（**无行内描述**）；打开「聊天记忆」弹窗：开关 1 `使用记忆`（对话开始后禁用并提示 `对话开始后无法更改`）、开关 2 `生成记忆`（会话中调 `thread/memoryMode/set({ threadId, mode })`）、按钮 `完成`（可选 `从 ChatGPT 导入` 仅账号支持时出现） | 1) `App.tsx:1809-1810` `threadUseMemories` / `threadGenerateMemories` 写死初始 `true`，未随会话切换从后端状态同步；2) 首页改 `使用记忆` 从未传入 `thread/start`；3) `slashCommands.ts:388` 多写了一段官方没有的行内描述 | **Broken** | 1) 去掉 `/` 行多余描述对齐官方；2) 切换会话时同步记忆开关状态，首页新建会话把 `useMemories` 偏好透传到 `thread/start`（若后端字段支持）；3) 校验 `thread/memoryMode/set` 失败回滚逻辑与弹窗文案 | `P11-E2E-15` |
| **`/autoreview`** (`autoreview`) | `993845 @234730`：`requiresEmptyComposer: false`，标题 `批准`，描述 `批准最近一次自动审查驳回`；仅存在最近被 Guardian 驳回且未批准记录时启用；子菜单显示指引文字 + 最近最多 10 条驳回项，点击调 `thread/approveGuardianDeniedAction({ threadId, event })` 并弹 `已记录批准` toast | **双重断链**：1) Bug #2 `ComposerBox.tsx:927` 传 `agentMode` 而 `slashCommands.ts:696` 查 `permissionMode === "auto"` → **永远隐藏！** 2) Bug #4 导致子菜单无法打字过滤 | **Broken** | 1) 修复 Bug #2（对齐 `agentMode === "guardian-approvals"` 或真实存在未批准 denial 列表即启用，与官方 `T = k.length > 0` 完全一致）；2) 修复 Bug #4；3) 验证 `thread/approveGuardianDeniedAction` 真实载荷与批准成功/失败 toast | `P11-E2E-18` |
| **`/pet`** (`pet`) | `993845#dl @235290`：`requiresEmptyComposer: false`，标题 `智能伙伴`，描述 `唤醒或收起桌面智能伙伴`；切换桌面智能伙伴浮层 | 在 `/` 中可见，点击可切换桌面宠物状态 | **Working** | 保留实现，纳入 E2E 回归核对图标、标题与唤醒/收起状态切换 | `P11-E2E-18` |
| **`/share`** (`share`) | `993845#SXKD @710214`：`requiresEmptyComposer: true`，标题 `分享聊天`，描述 `创建此聊天快照的链接`；受 Statsig 门控 `4157559322` 与云端快照能力控制 | Bug #1 隐藏；`App.tsx:7850` 打开的是本地分享/导出弹窗（需明确区分本地快照导出 vs 官方云端短链能力，若无云端分享接口则遵循门控或标明本地快照边界） | **Broken** | 修复 Bug #1；按当前账号/后端是否具备云端分享能力诚实控制 `shareAvailable`（无云端分享接口时不假装生成公开链接，明确置灰或隐藏） | `P11-E2E-19` |
| **`/pin`** (`pin`) | `131169 @20247`：`requiresEmptyComposer: true`，标题 `置顶聊天`（已置顶为取消置顶），描述 `将此聊天保留在侧边栏`（别名 `star`）；仅活跃会话启用 | **因 Bug #1 `composerEmpty` 永远在 `/` 中被隐藏！** 底层 `togglePinThread` 正常 | **Broken** | 修复 Bug #1；支持 `/pin` 与 `/star` 别名搜索；E2E 实测置顶/取消置顶后侧边栏状态同步 | `P11-E2E-09` |
| **`/archive`** (`archive`) | `131169 @21302`：`requiresEmptyComposer: true`，标题 `归档`，描述 `归档当前聊天`；仅活跃会话启用；调 `thread/archive({ threadId })` | **因 Bug #1 `composerEmpty` 永远在 `/` 中被隐藏！** 底层 `handleArchiveThread` 正常 | **Broken** | 修复 Bug #1；E2E 实测归档后列表移除且刷新回读已归档 | `P11-E2E-09` |
| **`/rename`** (`rename`) | `131169 @22420` + `779071#WXM8`：`requiresEmptyComposer: true`，标题 `重命名`，描述 `重命名当前聊天`；选中打开重命名输入框；**同时支持直接在输入框键入 `/rename 新标题` 按回车直接调用 `thread/name/set({ threadId, name })` 并清空输入框** | **双重断链**：1) Bug #1 导致 `/rename` 在 `/` 中永远被隐藏；2) `handleSendMessage` 未实现 `WXM8` 的 `/rename <标题>` 直接提交拦截，直接回车会把 `/rename xxx` 发给模型！ | **Broken** | 1) 修复 Bug #1；2) 在 `handleSendMessage` 实现官方 `WXM8` 正则 `/^\/rename(?:\s+([\s\S]+))?$/` 拦截：有标题直接调 `thread/name/set`，无标题打开重命名弹窗；失败时按官方逻辑恢复草稿并提示错误 | `P11-E2E-09` |
| **`/delete`** (`delete`) | `131169 @23497`：`requiresEmptyComposer: true`，标题 `永久删除聊天`，描述 `确认删除此聊天及其关联的聊天`；仅活跃会话启用；弹出确认框后调 `thread/delete({ threadId })` | **因 Bug #1 `composerEmpty` 永远在 `/` 中被隐藏！** | **Broken** | 修复 Bug #1；E2E 实测弹确认框、取消不删除、确认后调用 `thread/delete` 并在存在子 fork 报错时诚实提示 | `P11-E2E-09` |
| **`/local`** (`local`) | `122854 @59228`：`requiresEmptyComposer: false`，标题 `在本地处理`，描述 `在本地运行此聊天`；仅首页当前处于工作树/非本地模式时启用，切回本地模式 | **因 Bug #2 `ComposerBox.tsx` 从未传入 `useWorktree`，`/local` 永远隐藏！** | **Broken** | 修复 Bug #2 在 `autocompleteContext` 传入 `useWorktree`，验证首页工作树态可见、点击切回本地模式 | `P11-E2E-16` |
| **`/worktree`** (`worktree`) | `122854 @60325`：`requiresEmptyComposer: false`，标题 `新的 {repoName} 工作树` / `新建工作树`，描述 `在新的工作树中运行此聊天`（已开启时切为 `关闭工作树模式`）；仅首页有 Git 仓库项目时启用，切换工作树模式 | 1) Bug #2 未传 `useWorktree`，描述永远不会变为「关闭工作树模式」；2) 需校验是否仅在 Git 仓库首页项目下启用 | **Broken** | 修复 Bug #2 传入 `useWorktree` 与 `isGitRepo`（及仓库名），对齐开启/关闭态描述与切换效果 | `P11-E2E-16` |
| **`/feedback`** (`feedback`) | `886197#dH @240869`（`dG.um` 全局注册）+ `239394`：`requiresEmptyComposer: false`，标题 `反馈`，描述 `发送有关此聊天的反馈`；打开反馈弹窗，支持分类、描述、是否含日志，调用 **`feedback/save`** 导出本地诊断 `.zip` 与 **`feedback/upload`** 云端上传（无权时优雅降级保留本地诊断） | **被旧 P09 误判为永久置灰！** `slashCommands.ts:448` 硬编码 `disabled: true`，点选无功能。但实测 `codex-cli 0.165.0` 的 `feedback/save` 可直接生成真实诊断 `.zip`！ | **Missing** | 解除硬编码置灰，新建 `ComposerFeedbackDialog.tsx`：提供分类/描述/含日志选项，支持「保存本地诊断包」（系统保存文件对话框 + 真实 `feedback/save` RPC）与「发送反馈」（真实 `feedback/upload` RPC，遇 `-32602`/未登录错误诚实提示并引导本地导出） | `P11-E2E-19` |
| **`/sketch`** (`sketch`) | `779071 @110522`：`triggers: ["/","@"]`，`searchAliases: ["draw","drawing"]`，标题 `绘图`，描述 `绘制草图`；打开官方内置画板保存 `草图.png` 附件 | 当前已按置灰项展示（`disabled: true`），但 `QuickSearchModal` 未尊重 `disabled` 仍可点出无用 toast | **Must Grey Out** | **保持诚实置灰**（本项目暂无原生草图画板，不造假画板）；补齐 `QuickSearchModal` 对 `disabled` 命令的拦截，且在 `/` 与 `@` 中一致标注原因「当前桌面版暂未支持内置绘图画板」 | `P11-E2E-20` |
| **`/ide`** (`ide-context`) | `993845 @250296`：`requiresEmptyComposer: false`，标题 `IDE 上下文`，描述 `包含当前选择、打开的文件以及其他来自你的 IDE 的上下文` / `关闭 IDE 上下文`；**官方门控 `enabled: isIdeBridgeConnected`**（无 IDE 连接时隐藏） | 当前硬编码隐藏或置灰（无真实 IDE 扩展桥接服务） | **Must Grey Out** | **保持诚实隐藏/置灰**：无 IDE 桥接连接时不假装可用；保持 `enabled: false`（或在说明中诚实标注需 IDE 扩展连接） | `P11-E2E-20` |
| **`/worktree-prompt`** (`worktree-prompt`) | `993845#l9 @142348`：`requiresEmptyComposer: false`，`searchAliases: ["worktree"]`，标题 `工作树`，描述 `在开始聊天前创建工作树` / `移除工作树说明`；**受 Statsig 实验门控 `2785238453` 控制** | 未注册（因实验门控在 `26.1120` 常规账号未放量，且后端无对应自动化指令流） | **Must Grey Out** | 标记为实验门控未激活项，不强开 gate 伪造能力（`AGENTS.md` §5 规定：包内存在不等于当前账号可用，不强开 gate 冒充官方能力） | `P11-E2E-20` |

### 3.3 明确核验「不是 Codex 本地 `/` 命令」的官方边界清单（防误造轮子）

| 用户常见疑问命令 | 官方 `26.1120.6357.0` 真实状态（实证锚点） | 本项目合规策略 |
|---|---|---|
| `/skill`、`/skills` | **官方无此 `/` 命令**；技能通过 `$`（`148321#vATm`）与 `@`/`+` `技能` 分组（`923712 @45433`）触发；`/skills` 只是侧栏路由 URL | **严禁在未过滤 `/` 列表造假命令**；修通 `$` 与 `@`/`+` 技能加载；仅在 `/` 搜 `skill`/`skills`/`技能` 无结果空态给出切 `$` 提示 |
| `/personality` | **已废弃**：`993845 @287920` 仅存在旧配置键 `model_personality` → `personality` 迁移代码，`26.1120` 未注册 `/` 命令 | 不在 `/` 注册；个性设置归属设置页 |
| `/permissions` | **不是 `/` 命令**：权限由输入框左下角权限胶囊（`81745#jm8m`）控制 | 不在 `/` 造重复命令 |
| `/apps` | **不是 `/` 命令**：应用位于 `$` 与 `@`/`+` 菜单的「应用」分组（`148321#vATm`、`923712`） | 接入 `$` 与 `@`/`+` 菜单，不在 `/` 造命令 |
| `read-aloud` / `custom-gpt` / `dictate` / `chatgpt-lockdown` / `chatgpt-system-hint:*` | 位于 `977823.8755446051.js`（`@143364..208734`），**仅 ChatGPT 对话模式注册**，Codex 本地模式不加载 | 明确不注入 Codex 本地 `/` 列表 |

---

## 4. 现网代码 16 项断链 Bug 法医级追踪（精确 `文件:行号`）

| Bug ID | 严重级别 | 精确文件与行号 | 实际错误代码根因 | 修复方案 |
|---|---|---|---|---|
| **B01** | **P0 灾难** | `src/components/ComposerBox.tsx:926`<br>`src/slashCommands.ts:589` | `composerEmpty: !promptInput.trim() && ...` 导致输入 `/` 瞬间变 `false`，隐藏全部 11 个 `requiresEmptyComposer: true` 命令（`/review`/`/compact`/`/init`/`/new`/`/fork`/`/share`/`/pin`/`/archive`/`/rename`/`/delete`/`/prompts:*`） | 在 `slashCommands.ts` 导出官方等价函数 `isComposerEmptyForSlash(text, hasAttachments)`：使用官方 `766401#By8V` 正则 `/^\s*\/[^/\r\n]*\s*$/`，当文本仅为单个 `/` 命令词且无附件时判定 `composerEmpty = true` |
| **B02** | **P0 灾难** | `src/components/ComposerBox.tsx:914-943` | `autocompleteContext` 传了 `hasWorkspace`（而非 `hasProject`）、`agentMode`（而非 `permissionMode`）、`serviceTier`（而非 `serviceTierId`/`Label`/`Available`），漏传 `useWorktree`/`isGitRepo`/`contextUsagePercent`/`isWorktreeThread`/`customPrompts` | 在 `ComposerBox.tsx` 按 `SlashCommandContext` 精确类型逐字段传齐，取消 `any`/宽类型漏传，TypeScript 编译期强制锁死 |
| **B03** | **P0 灾难** | `src/App.tsx:2705,2722`<br>`src/components/ComposerAutocomplete.tsx:358-589`<br>`src/composerInputSerialization.ts:258` | 1) 首页无项目时 `refreshWorkspaceContext` 早退导致 `skills=[]`；2) 调本地 Rust `skills_list_local` 漏 `.system/*` / 项目 / 插件技能及 `scope`/`enabled`/`pluginId`；3) `@`/`+` 菜单漏「技能」分组；4) `$skill` 序列化发成 `type: "mention"` 而非 `type: "skill"` | 1) 改调 `listSkills()`（`skills/list` RPC），首页无项目也拉取；2) 扩展 `SkillInfoItem` 字段；3) `$` 按官方过滤/评分/来源标签渲染并整合可用 Apps；4) `@`/`+` 补齐「技能」分组；5) `composerInputSerialization.ts` 输出 `{ type: "skill", name, path }` |
| **B04** | **P0 灾难** | `src/components/ComposerBox.tsx:984,1173` | 进入子菜单后只要打字，`handleInputChange` 立刻 `setActiveSubmenu(null)` 把子菜单弹关；渲染时还把 `query` 硬编码为 `""` | 维护 `activeSubmenu` 的搜索 query 状态（与官方 `173367#SmSR` 一致：输入在 `/` 触发片段或子菜单搜索框内实时过滤子菜单项，仅当触发被删/按 Escape 才关闭子菜单） |
| **B05** | **P1 高危** | `src/composerSlashController.ts:224`<br>`src/App.tsx:5688`<br>`src-tauri/src/config_skills.rs` | `/prompts:<id>` 无 Rust 扫描命令、`App.tsx` 未加载未透传、`handleSendMessage` 未做 `ht()` 参数展开 | 新增 Rust `prompts_list_local` 扫 `<CODEX_HOME>/prompts/*.md`；`App.tsx` 加载传入 `ComposerBox`；选中回填 `/prompts:<id> <argumentHint>`；发送时按官方 `ht()` 展开正文 + 参数 |
| **B06** | **P1 高危** | `src/App.tsx:5244,7835-7838` | `forkThread("worktree")` 仅调 `setUseWorktree(true)` + `handleForkThread()`，但 `handleForkThread` 根本不创建 worktree 也不传新 `cwd` 给 `thread/fork` | `handleForkThread(mode?: "local" \| "worktree")` 支持真实分支：`"worktree"` 时先调用 worktree 创建命令拿到隔离路径，再执行 `thread/fork({ threadId, cwd: wt.path })` |
| **B07** | **P1 高危** | `src/components/ComposerAutocomplete.tsx:822-845` | `/review` 子菜单只写死 2 个按钮（未提交更改 + 单个默认分支），缺官方 `177803` 的真实候选分支列表 | 透传 `gitBranches` + `currentBranch` + `defaultBranch`，构造 Section 1 `审查未提交的更改` + Section 2 `对照基础分支审查`（去重排除当前分支） |
| **B08** | **P1 高危** | `src/components/ComposerAutocomplete.tsx:684-708` | `/model` 子菜单平铺模型列表，缺官方 `最近使用的模型`（top 3 + `1`/`2`/`3` 键位提示与快捷键）和 `匹配的模型` 两段布局，缺对话中途切模型警告 toast | 持久化最近 3 组模型配置，实现官方两段子菜单 + 空搜索 `1/2/3` 快捷键；已有消息会话切模型时弹出官方警告 toast |
| **B09** | **P1 高危** | `src/components/ComposerBox.tsx:1036`<br>`src/components/ThreadGoalModal.tsx:68-115` | 选中 `/goal` 绕过退出计划模式逻辑；`ThreadGoalModal.tsx` 全是英文未汉化 | 触发 `/goal` 前先退出计划模式；将 `ThreadGoalModal.tsx` 文案 100% 对齐官方 `zh-CN` 词条 |
| **B10** | **P1 高危** | `src/App.tsx:1809-1810`<br>`src/slashCommands.ts:388` | `threadUseMemories` / `threadGenerateMemories` 写死初始 `true` 不随会话同步；首页开关未生效；`/` 列表多了非官方描述 | 移除 `/` 项多余描述；按会话同步状态并在开关失败时回滚；新建会话透传偏好 |
| **B11** | **P1 高危** | `src/App.tsx:5688-5708` | 直接键入 `/rename 新标题`、`/side 问题`、`/compact` 回车（弹层关闭时）未拦截，直接把斜杠文本当聊天发给模型 | 在 `handleSendMessage` 按官方 `993845 @321978` + `779071#WXM8` 顺序拦截：`/rename <title>` → `/goal <text>` → `/side <text>` → `/prompts:<id> <args>` → 裸 `/compact` |
| **B12** | **P1 高危** | `src/App.tsx:7760,8806-8841`<br>`src/components/ComposerStatusDialog.tsx` | QuickChat 窗口没挂载 `<ComposerStatusDialog>`；打开 `/status` 不刷新 `account/rateLimits/read`；缺 `████░░░░` 进度条 | QuickChat 同步挂载对话框；打开时异步刷新额度；补齐官方进度条与中文文案 |
| **B13** | **P1 高危** | `src/slashCommands.ts:448` | `/feedback` 被错误永久置灰，实测 `0.165.0` 的 `feedback/save` 可生成真实诊断 `.zip` | 新建 `ComposerFeedbackDialog.tsx`，接入 `feedback/save`（导出 `.zip`）与 `feedback/upload`（带优雅降级提示） |
| **B14** | **P2 中危** | `src/components/QuickSearchModal.tsx:688-709` | 命令面板搜裸 `SLASH_COMMANDS`，绕过上下文门控和 `disabled` 态，且直调 `handleSlashAction` 导致所有子菜单命令与置灰命令出错 | 命令面板改用 `getVisibleSlashCommands(ctx)`，过滤不可用项、阻断 `disabled` 项，并在选中子菜单命令时聚焦输入框打开对应子菜单 |
| **B15** | **P2 中危** | `src/App.tsx:7725` | `fetchMcpServerStatusList` 未传从 `config/read` 读取的 `mcp_servers` 启停表 | 打开 `/mcp` 子菜单时并行读取 `config/read`，合并构建 `configuredEnabledMap` |
| **B16** | **P2 中危** | `src/components/ComposerBox.tsx:1030`<br>`src/composerSlashController.ts:352-361` | `/plan` 经 `executeSlashCommand` 会先调 `togglePlanMode`（已发 `thread/settings/update`）再手动再发一次 `thread/settings/update`（双倍 RPC） | 移除 `composerSlashController.ts` 中重复的 `thread/settings/update` 调用，统一由单一 `togglePlanMode` 负责状态与 RPC |

---

## 5. 分阶段实施计划与严格互斥的文件所有权边界

为保证与并行审计单元 **P12（Format UX）**、**P13（Side Chat）**、**P14（Subagents）** 无缝协作且零文件冲突，明确划分边界：

### 5.1 严格互斥边界约定
- **与 P12（Format UX — 富文本原子芯片、Markdown/KaTeX/Shiki、`#L` 文件跳转、灯箱）的边界**：
  - **P12 独占**：富文本编辑器内联芯片节点渲染、Markdown/代码/公式渲染器、文件链接跳转、图片灯箱。
  - **P11 独占**：`/` 斜杠命令全链路、`$`/`@` 技能数据加载与弹层、自定义提示词 `/prompts:<id>`、子菜单搜索与执行、弹窗（Status/Memories/Goal/Feedback）。
  - **接口解耦点（`src/composerInputSerialization.ts`）**：P11 仅修改 `type: "mention"` → `type: "skill"`（`SkillUserInput`）与 `[$name](path)` 规范化，不改 P12 的粘贴/富文本节点模型；`$skill` 选中回调保持标准 `(skill: SkillInfoItem) => void`，未来 P12 接管芯片插入时零返工。
- **与 P13（Side Chat — 侧边聊天面板、协议、Side ↔ Main 交互）的边界**：
  - **P13 独占**：侧边聊天面板组件、`sideChat` RPC 与主/侧消息流转。
  - **P11 独占**：`/` 菜单中的 `/side` 注册门控、不可用文案，以及 `handleSendMessage` 中解析 `/side <prompt>` 后调用统一 `onOpenSideChat(initialPrompt?: string)` 回调交接给 P13。
- **与 P14（Subagents — 子智能体父子 UI、流式状态、侧栏、审批）的边界**：
  - **P14 独占**：子智能体列表组件、树形流式渲染、子智能体审批流。
  - **P11 独占**：`/status` 弹窗仅消费只读 `threadIds: string[]` 展示关联聊天 ID 列表（折叠/展开），不触碰任何子智能体状态管理文件。

### 5.2 P11 文件归属清单与三阶段落地顺序

| 阶段 | 负责文件（P11 范围内） | 交付内容 |
|---|---|---|
| **Stage 1：核心数据模型与控制器修复（纯逻辑 + 单测锁定）** | - `src/types.ts`（仅扩展 `SkillInfoItem` / `CustomPromptItem` 类型字段）<br>- `src/slashCommands.ts`<br>- `src/composerSlashController.ts`<br>- `src/composerInputSerialization.ts`（仅 `SkillUserInput` 序列化）<br>- `src-tauri/src/config_skills.rs` + `src-tauri/src/lib.rs`（仅新增 `prompts_list_local` 命令）<br>- `scripts/verify-p11-slash-skills.mjs`（NEW：全量单测 + 协议回归脚本） | 修复 B01（`isComposerEmptyForSlash`）、B03（`SkillUserInput`）、B05（Rust `prompts_list_local` + `ht()` 展开）、B13（解除 `/feedback` 置灰）、B16（消除 `/plan` 双 RPC） |
| **Stage 2：弹层与弹窗 UI 1:1 校准** | - `src/components/ComposerAutocomplete.tsx` & `.css`<br>- `src/components/ComposerStatusDialog.tsx`<br>- `src/components/ComposerMemoriesDialog.tsx`<br>- `src/components/ThreadGoalModal.tsx`<br>- `src/components/ComposerFeedbackDialog.tsx` & `.css`（NEW） | 修复 B03（`$` 真实来源标签/评分/Apps、`@`/`+` 补齐「技能」分组、`/` 搜 `skill` 空态引导）、B04（子菜单搜索框与实时过滤）、B07（`/review` 真实分支列表）、B08（`/model` 两段式 + `1/2/3` 快捷键）、B09（`ThreadGoalModal` 全量 `zh-CN` 汉化）、B12（Status 进度条）、B13（Feedback 弹窗） |
| **Stage 3：薄接入层（`ComposerBox` / `QuickSearchModal` / `App.tsx`）** | - `src/components/ComposerBox.tsx`（仅 `autocompleteContext`、子菜单 query 状态、`/goal` 退出计划模式、技能/提示词回调）<br>- `src/components/QuickSearchModal.tsx`（仅 slash 命令过滤与禁用态拦截）<br>- `src/App.tsx`（仅 `listSkills()` 首页+工作区调用、`prompts_list_local` 加载、`handleSendMessage` 内联斜杠拦截、`handleForkThread("worktree")`、`/mcp` `config/read` 合并、`/status` QuickChat 挂载与额度刷新、`/memories` 同步、`/feedback` 弹窗挂接） | 串通全部 B02、B04、B05、B06、B10、B11、B12、B14、B15，确保原生 Tauri 构建零 TypeScript/Rust 错误 |

---

## 6. 自动化回归与实机 WebView2 E2E 验收用例矩阵（`P11-E2E-01` ~ `P11-E2E-20`）

> 所有写操作与 RPC 探针必须在**隔离 `CODEX_HOME` + 临时测试 Git 仓库**中运行，使用真实 `codex-cli 0.165.0` `app-server` 与对应源码重新构建的 Tauri 原生应用（禁止使用旧 EXE、假 toast 或静态模拟数据）。

| 用例 ID | 验收目标 | 前置条件（隔离环境） | 实测步骤 | 通过标准（可观察 UI + 真实协议/存储结果） |
|---|---|---|---|---|
| `P11-E2E-01` | 首页无项目 `$` 技能触发 | 隔离 `CODEX_HOME` 含 1 个用户技能 `demo-user` + 系统 `.system/*` 技能；首页未选项目 | 聚焦输入框键入 `$` → 键入 `skill` → 回车选中 `skill-creator` | `$` 弹层立刻显示 `demo-user`（右标签 `本地文件`）与 5 个内置技能（右标签 `内置`）；筛选准确；发送时 `turn/start` 载荷含 `{ type: "skill", name: "skill-creator", path: "...SKILL.md" }` |
| `P11-E2E-02` | 工作区 `$` 多层 scope 与禁用过滤 | 临时仓库含 `.agents/skills/repo-demo/SKILL.md`；`config.toml` 禁用其中 1 个技能 | 绑定该仓库后键入 `$` | 已启用 `repo-demo` 显示右标签 `项目`；被禁用技能**不出现**；前缀匹配项排第一 |
| `P11-E2E-03` | `@` 与 `+` 统一菜单「技能」分组 | 同上 | 分别点击 `+` 与键入 `@repo` | 两种方式打开同一弹层，均含 `技能` 分组并列出 `repo-demo`；回车插入后发送同样产生 `UserInput::Skill` |
| `P11-E2E-04` | `/prompts:<id>` 自定义提示词全链路 | `<CODEX_HOME>/prompts/fix-lint.md` 含 frontmatter `description`、`argument-hint: "<file>"` | 空输入框键入 `/` → 搜 `fix-lint` → 回车 → 补全参数 `src/a.ts` → 发送 | `/` 弹层出现 `prompts:fix-lint` 及描述；选中回填 `/prompts:fix-lint <file>`；发送后后端收到展开后的正文 + `src/a.ts`，而非原样 `/prompts:...` |
| `P11-E2E-05` | `/plan` 开启/关闭与单 RPC | 活跃会话 | 键入 `/plan` 回车开启，再键入 `/plan` 回车关闭 | 底部出现/消失「计划」胶囊，文案在 `开启计划模式`/`关闭计划模式` 间切换；每次仅发 1 次 `thread/settings/update`（无双发） |
| `P11-E2E-06` | `/review` 子菜单真实分支与搜索 | 绑定含 `main`、`feat-a` 分支且有未提交改动的临时 Git 仓库 | 空输入框键入 `/review` → 回车进子菜单 → 键入 `main` 搜索 → 分别测「审查未提交的更改」与「对照基础分支审查」 | `/` 中可见（Bug #1 已修）；子菜单含两区且列出非当前分支；打字不弹关；触发真实代码审查请求 |
| `P11-E2E-07` | `/compact` 上下文用量与真实压缩 | 含至少 1 轮消息的活跃会话 | 键入 `/` 观察 `/compact` 描述 → 回车执行；另在响应进行中尝试触发 | 描述含 `（已使用 X%）`；空闲态真实调用 `thread/compact/start({ threadId })` 返回成功；运行中弹危险 toast 阻断 |
| `P11-E2E-08` | `/init` 检查 `AGENTS.md` 跳过与生成 | 临时仓库 A（无 `AGENTS.md`）与 B（已有 `AGENTS.md`） | 分别在 A、B 中空输入框键入 `/init` 回车 | B 弹 info toast「此处已存在 AGENTS.md。为避免覆盖，已跳过 /init。」且不发消息；A 自动发送官方 `Repository Guidelines` 提示词 |
| `P11-E2E-09` | `/new` `/pin` `/rename` `/archive` `/delete` 全套会话命令 | 活跃测试会话 | 依次验证 `/pin`（含 `/star` 搜）、`/rename 新名字` 直接回车、`/new`、`/archive`、`/delete`（取消 + 确认） | 5 个命令在空输入框输入 `/` 时全部可见；`/rename 新名字` 直接调 `thread/name/set` 且重启后标题保留；`/archive` 调 `thread/archive`；`/delete` 取消无副作用、确认调 `thread/delete` |
| `P11-E2E-10` | `/fork` 本地与新工作树双路径 | 绑定临时 Git 仓库的活跃会话 | 键入 `/fork` 回车 → 选「在新工作树中创建聊天分支」 | 真实创建隔离 git worktree 目录，并以新 worktree 路径调用 `thread/fork({ threadId, cwd })`，新会话落在独立工作树 |
| `P11-E2E-11` | `/status` 主窗 + QuickChat 与实时额度 | 活跃会话（主窗 + QuickChat 浮窗） | 分别触发 `/status` | 两窗口均弹出状态窗，触发 `account/rateLimits/read` 刷新，显示可复制会话 ID、`████░░░░` 用量条与速率限制重置时间 |
| `P11-E2E-12` | `/mcp` 懒加载状态 + `config/read` 启停合并 | 隔离 `config.toml` 配置 1 个 enabled 和 1 个 disabled MCP 服务 | 键入 `/mcp` 回车进子菜单 → 打字搜索服务名 | 打开子菜单后真实合并 `mcpServerStatus/list` + `config/read`，分别显示 `已启用`/`已禁用` 及认证状态；打字可过滤 |
| `P11-E2E-13` | `/model` 两段式 `1/2/3` 快捷键与 `/reasoning` | 活跃会话（含 1 轮消息） | 键入 `/model` 回车 → 空搜索按 `2`；再进 `/model` 打字搜索模型切换；再测 `/reasoning` 切换档位 | 展示「最近使用的模型 `1/2/3`」；打字显示「匹配的模型」；对话中途切模型弹官方警告 toast；`/reasoning` 中文档名与官方 100% 一致且调 `thread/settings/update` |
| `P11-E2E-14` | `/fast`（及 `/ultrafast`）动态能力门控 | 当前账号模型能力 | 键入 `/fast` 切换开关；在不支持快速档的模型下查看 | 支持时可开关且激活态描述切为「关闭快速并返回标准速度」；不支持时诚实置灰并显示原因 |
| `P11-E2E-15` | `/goal`（含汉化弹窗 + 退出计划）与 `/memories` | 活跃会话处于计划模式 | 键入 `/goal` 回车打开弹窗（核查全中文 + 已退出计划模式）并保存；键入 `/memories` 切换「生成记忆」 | `ThreadGoalModal` 零英文残留且 `thread/goal/set` 真实落盘；`/memories` 行无多余描述，「使用记忆」在已有对话中禁用，「生成记忆」真实调用 `thread/memoryMode/set` |
| `P11-E2E-16` | `/project` `/chat` `/local` `/worktree` 首页模式切换 | 首页（无项目 → 选 Git 项目 → 开工作树 → 回本地 → 选 `/chat`） | 依次执行 4 个命令并检查 `/` 门控显隐变化 | 无项目时 `/chat`/`/local`/`/worktree` 隐藏；选项目后 `/chat` 与 `/worktree` 出现；开工作树后 `/local` 出现且 `/worktree` 描述变「关闭工作树模式」；`/project` 支持打字搜索 |
| `P11-E2E-17` | `/side` 门控与内联 `/side <问题>` 交接 | 首页与主会话 | 首页输 `/side` 查看禁用提示；主会话输 `/side 解释这段代码` 回车 | 首页不误发消息并提示不可用；主会话不把 `/side ...` 发到主线程，而是通过交接回调触发侧边聊天（联调 P13） |
| `P11-E2E-18` | `/usage` `/pet` `/autoreview` | 主窗 + 存在自动审核驳回样本的测试会话 | 分别触发 3 个命令 | `/usage` 跳用量设置页；`/pet` 唤醒/收起智能伙伴；`/autoreview` 在存在未批准驳回时可见，选中调 `thread/approveGuardianDeniedAction` |
| `P11-E2E-19` | `/feedback` 真实诊断导出与 `/share` 诚实门控 | 活跃会话 | 触发 `/feedback` → 填写分类与说明 → 点保存本地诊断包；检查 `/share` | `feedback/save` 在目标路径生成真实非空 `.zip`；`feedback/upload` 无权时诚实提示不假成功；`/share` 无云端快照能力时不伪造短链 |
| `P11-E2E-20` | 诚实置灰项、`/` 搜 `skill` 空态引导与 `QuickSearchModal` 一致性 | 首页 & 主会话 | 1) 查看 `/sketch`、`/ide`、`/worktree-prompt`；2) 输入 `/skill` 与 `/skills`；3) 打开 QuickSearch 搜 `/sketch` 与 `/compact` | `/sketch` 诚实置灰不可触发假动作；`/ide` 与 `/worktree-prompt` 遵循门控不伪造；输入 `/skill` 不造假命令，空态提示引导切 `$` 且一键可转入 `$`；QuickSearch 严格遵循相同门控与置灰状态 |
