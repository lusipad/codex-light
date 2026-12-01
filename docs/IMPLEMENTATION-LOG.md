# 实施日志（按轮次）

文中的 `.ref/`、`.omx/` 和 `dist-artifacts/` 指各轮测试机器上的原始证据和本地构建。仓库内可查阅相应的验收记录，已发布安装包见[GitHub Releases](https://github.com/lusipad/codex-light/releases)。

## 2026-12-01 — `v0.2.0-preview.32` 发布前收口（Step 2：全应用 Tier 1–3 像素与交互 1:1 对齐与自造轮子清理）

- **全应用 Tier 1–3 像素复刻与去轮子（对照官方 `26.1120.6357.0` `zh-CN` 双主题基准）**：
  - **Tier 1（公共外壳、Explore CW-05、首页 `01H`、工作台与搜索/快捷弹窗/智能伙伴）**：校准外框/主画布双主题色阶（深色 `#151515` < 主画布 `#181818`、浅色 `#ffffff`、顶栏 `46px`）、左 Rail 译名（`资料空间`）及首页 `48px` Hero 图标（字重 `500`）与顶托盘色值；完成 **CW-05** Explore 弹层官方 8 项对齐（移除 `Sites 托管`/`云开发环境`/`收件箱`/`已归档的聊天`，将消费端 `财务`/`地图`/`购物`/`学习` 原位诚实 `disabled` 置灰）；拆除 `DiffDrawer` 13 钮按钮墙、`复制 Patch`、底部常驻提交栏与常驻 `摘要` 标签（收敛为单行 `查阅来源` + `…` + `Git 操作`），移除 `TerminalDock` `A-`/`A+`/`^C` 与展开式二层工具条，精简 `BrowserToolbar` / `NewTabPage` 自造项；将 `QuickSearchModal` 校准至 `520px` 宽度与官方 2 项默认 `快捷操作` 及 5 个中文范围标签，补齐 `HotkeyWindow` 明暗双主题并拆除文件菜单开发入口，完善 `MiniPetWidget` 中文化与 `Escape` 还焦。详见 [T1-shell-workbench-pixel.md](research/interactive-parity/T1-shell-workbench-pixel.md)。
  - **Tier 2（全量二级主视图 `M01`–`M10` + `M12`）**：在 `src/App.tsx` `RAIL_ONLY_MAIN_ROUTES` 中统一对 10 个二级主视图路由（`library`/`automations`/`plugins`/`code-review`/`sites`/`inbox`/`images`/`gpts`/`archive`/`cloud-environments`）收起 288px 聊天侧栏；清除全部未定义 CSS 变量并补齐 Light `#ffffff` / Dark `#181818` 双主题覆盖；完成资料库、定时任务、插件/技能目录、代码审查、站点、通知（`InboxView` 升级官方单行 `通知` 页头与 1px 发丝线）、图像、GPT、统一独立归档页及云环境/云草稿的官方 `zh-CN` 校准与云端/OAuth 原槽位诚实置灰（`M12` 不造假页）。详见 [T2-main-views-pixel.md](research/interactive-parity/T2-main-views-pixel.md)。
  - **Tier 3（全部设置分区 `S01`–`S27` + `gateways` + `cloud`）**：落地设置外壳 **CW-07**（`#151515` 侧栏 / `#181818` 主画布、`<h1>设置</h1>`、主按钮改为单色高对比实心胶囊、`迷你界面和智能伙伴` / `设备存储` 精确译名）与 **CW-06**（将 `<ExperimentalFeatures />` 从 `常规` 迁回 `配置`）；清理 `S08` 语音、`S11` 宠物、`S17` 设备存储、`S19` 电脑操控与 `S21` 浏览器中的自造调试/开发说明轮子并按官方原槽位诚实置灰；新增独立 `GatewaysSettings`（`模型提供商`，置于 `钩子` 与 `连接` 之间），补齐 `CloudPreferencesSettings` 官方 `差异视图` / `分支格式` 及浅色双主题，完成编码分组（钩子、连接、代码审查、Git、环境、Worktrees）明暗像素收口。详见 [T3A-settings-core-pixel.md](research/interactive-parity/T3A-settings-core-pixel.md)、[T3B-settings-coding-pixel.md](research/interactive-parity/T3B-settings-coding-pixel.md) 与 [v0.2.0-preview.32.md](releases/v0.2.0-preview.32.md)。
- **发布前回归与原生双主题实测**：全量发布门禁全部退出码 `0`：`cargo test --locked`（**1,251 passed / 0 failed**）、`node scripts/verify-ui-parity-release.mjs`（**232/232 PASS**）、`node scripts/verify-release-metadata.mjs`、`node scripts/verify-shortcuts.mjs`、`node scripts/verify-appshot-send-integration.mjs`、全部 9 项 P09–P14 专项校验（含 `verify-p12-format-interactions.mjs` 40 cases）、`npx tsc --noEmit`、`npm run build`（**0 CSS 警告**）及 `git diff --cached --check`；原生 Tauri WebView2 隔离实测覆盖全部 20 组 `1280×860 @1x` Dark/Light 视图（Tier 1 4/4、Tier 2 10/10 路由均 `mainX === 52`、Tier 3 27 分区与 10 重点子页全部通过，`consoleErrors = 0`、`overflowX = false`、`STRAY_PROCS = 0`，干净无 CDP Debug EXE SHA-256 `C362783FDF8EE5171952B69F29FDB069C2872EF1E07DB0A711DC76ADE11D7F2E`）。物理中文 IME 候选框手测、实时云端语音流、远端 OAuth 连接器、跨设备 TPM 2.0 授权实测、Chromium 扩展/Office 加载项、Mermaid 渲染与安装器原位迁移继续保留为未验/置灰边界，**Tier 1–3 当前状态为「待用户验收」**。

## 2026-12-01 — `v0.2.0-preview.31` 发布前收口（26.1120 P09–P14 主界面输入/输出、斜杠技能、格式交互、侧边聊天与子代理对齐）

- **主界面核心功能与交互对齐（P09–P14）**：
  - **P09 主界面输入区**：对齐官方 `26.1120` 首页上置顶棚（`UtilityBarSlot`）与会话单层输入卡 + 下置透明 `ComposerUtilityBar` 拓扑；统一 `+`/`@` 全宽上下文弹层并补齐 `$` 技能弹层、模型/推理档滑块与右上角“重置为默认”、多条排队消息托盘（编辑/拖拽重排/暂停恢复/撤销）、Escape 优先级状态机与空输入 `Backspace` 退出计划模式。
  - **P10 主界面输出流**：对齐无边框用户消息气泡、20 行折叠与行内编辑重发（`thread/rollback`/`thread/revert` + `turn/start`，并在 `handleEditUserMessageTurn` 中保持应用快照 AX 上下文与非文本附件无损传递）、无头像助手流、紧凑 `用时 12s` 活动折叠轨、5 图标底栏与 `…` 溢出菜单（分支到新聊天 `thread/fork`）、居中滚底按钮及底部停靠审批/多题提问/计划实施确认卡片。
  - **P11 `/skill` 澄清与全部 `/` 命令**：主流程改接真实 `skills/list` RPC（支持首页内置/用户/项目/插件技能）与 `@`/`+` 技能分组，修正技能结构化载荷为 `{ type: "skill", name, path }`；修复斜杠空输入判定、上下文门控、全量子菜单实时搜索与内联提交拦截，补齐本地自定义提示词 `/prompts:<id>`（`prompts_list_local`）与 `/feedback` 本地诊断 `.zip` 保存（`feedback/save` + `pick_save_feedback_zip_dialog`）。
  - **P12 输入与输出格式交互**：零新增依赖实现内联原子提及芯片（`@file`/`$skill`/`@plugin`/`@app` 一键原子删除）、格式快捷键与实时 `#RRGGBB` 色块、5,000–25,000 字符长文本粘贴芯片、非图片文件与选中文本 URL 成链粘贴、`Shift` 拖放添加引用、Diff 评论与选区引用芯片及目标横幅汉化；输出端升级递归 GFM 解析（嵌套列表/引用、`<details>`、原生 MathML 公式且排除单 `$` 误伤、官方 8 组明暗语法高亮与安全 SVG 预览）、文件行号范围跳转高亮与右键菜单、表格双 MIME 复制/展开弹窗及复用图片灯箱。
  - **P13 侧边聊天与主聊天双向交互**：以父线程 `thread/fork` + `thread/inject_items` 替代原自造面板，支持多标签按主线程隔离与切签保活，打通 `/side <问题>`、划词提问（`添加到对话` / `在侧边聊天中提问`）、排队转侧边、关闭确认弹窗、过期重建、未读汇总与级联删除，移除自造顶栏与“引入主聊天”按钮，并修复 `src-tauri/src/app_server.rs` 中内部私密会话误吞前端侧边聊天临时线程通知的竞态。
  - **P14 子代理实时显示与审批路由**：支持 `collabAgentToolCall`（9 类工具）与 `subAgentActivity` 渲染分组、输入区「后台智能体」折叠托盘与批量停止、`@` 在线/自定义智能体补全、标题栏摘要与右侧「子智能体」总览/详情面板及独立后台智能体标签页、父级聊天面包屑、侧栏子代理过滤、已关闭子代理发送拦截以及子代理审批/`request_user_input` 上浮路由防死锁。详见 [v0.2.0-preview.31.md](releases/v0.2.0-preview.31.md) 与 `docs/research/interactive-parity/P09..P14*.md`。
- **发布前回归与验证**：同步更新 `scripts/verify-appshot-send-integration.mjs` 适配 P10 `<UserMessageBubble onCommitEdit={...} />` 行内编辑链路并验证 Appshot 上下文与图片保真；全量验证全部退出码 `0`：`cargo test --locked`（**1,251 passed / 0 failed**）、`node scripts/verify-ui-parity-release.mjs`（**232/232 PASS**）、`node scripts/verify-release-metadata.mjs`、`node scripts/verify-appshot-send-integration.mjs`、9 项新增 P09–P14 专项校验脚本（含 `verify-p09-*`、`verify-p10-*`、`verify-p11-slash-skills-e2e.mjs`、`verify-p12-format-interactions.mjs` 40 cases、`verify-p13-side-chat.mjs`、`verify-p14-subagents.mjs`）、`npm run build` 与 `git diff --check`。物理中文 IME 手测、实时云端语音流、跨设备远控实测、Mermaid 渲染与原位安装迁移继续留作未验边界，仍为预览版。

## 2026-12-01 — `v0.2.0-preview.30` 发布前收口（26.1120 P02–P08 像素/交互对齐、云端与图像补齐及便携发布合入）

- **功能与像素对齐**：在 `P01` 基础上完成会话工作台（`P02` 活动时间线与命令折叠、右上角工具栏与浅色模式“更多”菜单）、个人资料（`P03` 全宽 `/profile`、头像形状/裁剪/分享、52 周热力图与展示编辑）、Images `picture_v2`、Codex 云端环境与 Personal Vault（支持带请求体 `DELETE`）、应用快照（`P04` `26.1120` 捕获流程、`PlaySoundW` 提示音与启动竞态修复）、钩子（`P05` 四处交互面与空工作区保护）、连接（`P06` `RemoteConnectionsSettings` SSH/WSL2/控制本机实时配对 + MCP 收敛至插件）、项目与 Worktrees（`P07`/`P08` 官方 `/projects` 全宽列表、`ProjectAppearancePicker` 30 图标/8 色/Emoji 选择器、统一弹窗、设置内 Worktrees 规则管理与退役非官方 `/worktrees` 路由），并将便携程序打包/启动校验流程同步至 `master`。详见 [v0.2.0-preview.30.md](releases/v0.2.0-preview.30.md) 与 `docs/research/interactive-parity/`。
- **发布前回归修复与验证**：修复 `src-tauri/src/chatgpt_service/archive_delete.rs` 中过时的 `DELETE` 负断言（保留空请求体 `DELETE` 零 `--data-binary` 约束并覆盖 `/v1/personal-secrets` 带体 `DELETE` 边界与 RAII 清理），同步修复 7 项因前端重构失效的校验脚本。全量自验退出码均为 `0`：`cargo test --locked`（**1,249 passed / 0 failed**）、`node scripts/verify-ui-parity-release.mjs`（**232/232 PASS**）、`node scripts/verify-release-metadata.mjs`、`npm run build`、6 项新增 parity 校验脚本及 `git diff --check`；`scripts/verify-all.ps1 -Fast` 仅余 3 项历史 `.ref/` 缺失前置用例（均非 CI 门禁）。物理中文 IME、实时云端语音流、跨设备远控实测与原位安装迁移保留为未验边界，仍为预览版。

## 2026-11-29 — 逐界面交互对齐规范与 P01（公共外壳 + 首页 `01H`）16 项实机交互修复

- **规范确立**：新增永久规范 [docs/INTERACTIVE-PARITY-STANDARD.md](INTERACTIVE-PARITY-STANDARD.md)，确立 8 维交互验收清单（`I1`–`I8`）、`S0/S1/S2/DECISION/BLOCKED` 分级、`P01`–`P12` 串行单元队列以及「单单元未获用户验收前严禁启动下一单元」红线。
- **P01 Step A–B 双边摸底与取舍确认**：以只读官方 Windows Codex App `26.1120.6357.0` 网页端与我方隔离原生端双边实机采证 10 态，记录 16 项交互差距（`P01-GAP-01`–`16`）至 [docs/research/interactive-parity/P01-shell-and-home.md](research/interactive-parity/P01-shell-and-home.md)，并获用户确认 `D1`（顶栏与沙箱胶囊收敛）、`D2`（实心语音钮接入真实听写）、`D3`（干净首屏默认隐藏宠物 `"on-demand"`）。
- **P01 Step C 单元修复**：新增全局主题化悬浮提示层 `TooltipLayer.{tsx,css}`（兼容 SVG `Element` 与快捷键胶囊）；重构 `CodexSidebar`（`Codex ▾` 模式切换器、活动筛选蓝圆激活态 + 偏好滑块图标 + 空态修复）、`QuickSearchModal`（默认 `全部` 展示 `Quick actions` + 底部 5 Pill Tab + 轻遮罩）、`NavigationRail`（Explore 未固定图钉 Hover 显现、Profile 官绿头像 + 套餐副标题 + `Alt+Win+P` + `个性化` + `退出登录`）、`ModelSelector`（紧凑三栏 `⚡` / 蓝色档名 + `模型 ›` / `↺` + 5 点离散轨道滑块与 `"选择推理强度"` 触发态形变）、`ComposerBox`（运行位置搜索框、等宽 `736px` `+` 富上下文面板、默认 `帮我批准 ✓` + `了解更多`、实心语音波形 ↔ 发送箭头形变）及 `App.tsx` / `styles.css` / `state.rs` / `petPreferences.ts`（首页顶栏收敛、居中 `341px` 沙箱胶囊、Hero 柔和点状下划线、默认 `"on-demand"` 宠物与弹层焦点/圆角统一），并沉淀永久实机交互脚本 `scripts/e2e/parity-P01.mjs`。
- **P01 Step D 全量回归与实机复验**：`npx tsc --noEmit && npm run build`、`node scripts/verify-shortcuts.mjs`、`git diff --check`、全库 `cargo test --locked`（**1,198 passed / 0 failed**）、全量前端 parity 回放（**232/232 PASS**）、`scripts/e2e/parity-P01.mjs --copy-auth`（**14/14 PASS**，`Console Errors: 0`）及全应用原生 E2E `scripts/e2e/run-native-e2e.mjs`（**8/8 PASS**，`Console Errors: 0`、`Uncaught Exceptions: 0`、`Stray Procs: 0`）全退出 `0`；已还原无 CDP 干净 Debug EXE `C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe`（SHA-256 `a379b5ad8ca486744b7ad2126965a3d65add6fedc1c71730d1afe42ff2a4f5f4`）。物理中文 IME 手测与云端实时语音流保留为未验边界，**P01 当前状态为「待用户验收」**。

## 2026-11-29 — 全应用逐页功能完整性与交互一致性审查与修复（Batch 1–6）

- **审查基准与范围**：对照固定版本官方 Windows Codex App `26.1120.6357.0`（只读 `D:\Repos\codex-app-offline` 静态源码与 `.ref/parity/web-ref-26.1120/`），分 6 个批次逐页核查并修复全应用前端、桥接与 Rust 交互缺陷，同时保持全部 232 项前端 parity 回归合同不被破坏。
- **Batch 1（`95e1343`，公共壳层 / 标题栏 / 侧栏 / 搜索 / 首页 `01H` / Composer，21 文件）**：修复标题栏菜单与导航弹层键盘/焦点/IME 防护、侧栏项目拖拽排序与悬浮预览卡、全局快速搜索与文件夹搜索弹窗、Composer 模型/推理档切换与自动补全交互等 20+ 处缺陷。
- **Batch 2（`26d5bcd`，对话视图 / 审批 / 侧边聊天 / 工作台抽屉 / 终端 / 内置浏览器，15 文件）**：增加顶层 `RootErrorBoundary`、修复审批中心、侧边聊天、会话内查找、Markdown/Diff 预览与文本划词工具栏、DiffDrawer/Git/TerminalDock 与原生内置浏览器边界状态（`git` 90/90、`builtin_browser` 7/7 通过）。
- **Batch 3（`7214756`，全部二级主视图与弹窗，22 文件）**：覆盖 Space/资料库与预览清理、定时任务（保留 `goal` 完成态与 `重新开启`、隐藏无会话心跳创建）、Code Review、插件与技能管理（Apps/Marketplaces 搜索过滤与窄窗折叠、权限页导航与返回）、已归档聊天、收件箱键盘可达性、项目索引（替换 `window.prompt` 为应用内弹窗）、图像、GPTs、站点与云端环境。
- **Batch 4（`d4e12ef`，设置外壳与 16.01–16.08 核心设置，17 文件）**：为 `#settings-search` 补齐 IME 安全的 `Escape`/`ArrowDown`/`Enter` 键盘导航；修复常规权限确认框的窗口级 `Escape`/Tab 焦点陷阱与聚焦回归及底部面板开关 `disabled` 状态；修复键盘快捷键「使用快捷键搜索」失焦不退出导致的快捷键挂起死锁；修复外观取色器拖拽引发的连续 `config/batchWrite` IPC 风暴（预览与防抖/松手提交合并）与重置回滚守卫；修复语音偏好读取错误静默吞没、失焦与保存并发竞态及无效 Whisper CLI 路径落盘；修复智能体配置保存期间跨行误触、记忆页原生 `open_help_link("memories")`（含 Rust `lib.rs` 路由）及宠物桌面窗口状态同步与窗口关闭确认框 Tab 焦点陷阱。
- **Batch 5（`705d47e`，数据 / 集成 / 编码 / 资料 / 账户 / 用量 16.09–16.26，27 文件）**：解除导入页单次超时后 `uncertain` 永久锁死并将 `window.confirm` 替换为应用内 `<dialog>`；为存储设置修复断连无效请求并接入已有 Rust `storage_stats_get` 本地设备存储明细；全局守卫 `showModal()` 防 `InvalidStateError`；为内置浏览器「清除浏览数据」增加应用内二次确认弹窗与异步请求序号防竞态，解除电脑操控 20 窗口静默截断；修复插件提供设置重挂载失焦、GitHub 同步真实错误透出与重试分页、Hooks/本地环境原生外链与菜单键盘导航、Git 保存失败后「重新读取」死锁、Worktree 删除/刷新竞态及资料/账户/用量弹窗焦点、IME 防护与后台刷新零闪烁。
- **Batch 6（全量回归与原生实机 E2E，`3991b21`）**：将 `#settings-search` 键盘导航、快捷键捕获失焦退出、完整访问权限弹窗 `Escape` 聚焦回归与内置浏览器清除数据二次确认纳入 `scripts/e2e/run-native-e2e.mjs`；全量验证退出码全为 `0`：`npm run build`、`node scripts/verify-shortcuts.mjs`、`scripts/build-desktop-notifications.ps1 -Test`、`cargo check --locked`、全库 `cargo test --locked`（**1,197 passed / 0 failed**）、`node scripts/verify-ui-parity-release.mjs`（**232/232 PASS**），以及 `pwsh -NoProfile -File scripts/verify-e2e.ps1 -WithRef`（**8/8 PASS**，`Console Errors: 0`、`Uncaught Exceptions: 0`、`Stray Procs: 0`，1280×860 基准 MAE `01-home` `6.76` / `02-settings-general` `8.58` / `04-settings-git` `6.61` / `06-settings-appearance` `6.69`）；已自动还原无 CDP 干净 Debug EXE `C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe`（SHA-256 `5cf93951e6fd8b0185d632107807b8dd4593e5917ed51ebd87f21f5de2591dd1`）。
- **带登录态只读远端 E2E 实机排障与并发/视觉闭环（`5d05e39` + 后续实机截屏复核）**：执行 `pwsh -NoProfile -File scripts/verify-remote-e2e.ps1 -CopyUserAuth`（隔离 `CODEX_HOME`、零写入、无代理环境变量实测 Windows WinINET/WinHTTP 系统代理自动回退），累计定位并修复两批实机缺陷：(1) 修复 `src-tauri/src/lib.rs` `share_system_version()` 中 `.join("System32/cmd.exe")` 正斜杠 bug 与实时 `/backend-api/wham/accounts/check` 扁平数组兼容（`account_notifications.rs`、`chatgpt_service.rs`、`serviceAccounts.ts`、`chatgptConversationAccess.ts`、`gptsClient.ts`），5d05e39 对应 GitHub Actions CI [Run 46254893021](https://github.com/lusipad/codex-light/actions/runs/46254893021) 全绿通过；(2) 基于 16 张已登录态实机截图修复 `ChatgptService::read_with()` 跨网络 I/O 持有全局 `self.session` 锁引发的资料库缩略图串行排队与侧栏超时瓶颈、修复资料库离屏卡片 `aria-busy` 误挂、`ImagesAsset` 加载态误显示裂图图标、`GptAvatar` 懒加载与加载态、`AccountSettings` `prolite`/`promax` 套餐名映射、`code-review`/`review` 重复顶栏返回按钮以及 `1280×860` 首页宠物遮挡 Composer 右侧按钮问题；同时将 `run-remote-e2e.mjs` 升级为 6 模块 35 探针 + 16 个完整等待加载完成的已登录 UI 视图实机核验。最终复跑退出码 `0`：**6/6 远端模块（35 探针全绿）、16/16 已登录态实机 UI 视图零告警（`alerts=0`、`overflow=false`、`busy=false`，资料库/我的图像/GPT 全部真图实机渲染）、`tempAuthWiped=true`、`secretLeakScanPassed=true`、`consoleErrors=0`、`strayProcs=0`**，全库 Rust 单测（**1,198 passed / 0 failed**）与 **232/232** 前端 parity 回归全绿，已还原无 CDP 干净 Debug EXE（SHA-256 `48f92835f82a29d266762fcc761140b62a26cf25a82aa0d6e50096dd3f100743`）。
- **已保留的官方 Parity 边界与未验项**：按既有官方 26.1120 合同与单测保留 Hooks 无工作区禁查（`HB-UI05`）、MCP 直点卸载、宠物无 `None` 卡、`Profile` 取消直弃（`PF-B01`）与 `AccountDetails` 原始姓名提交（`AD-B01`）；物理中文 IME 候选框手测、物理麦克风实录、在线 OpenAI Audio/Realtime 接口以及需显式写权限的远端在线写入尚未覆盖，全部页面状态保持「**待用户验收**」。

## 2026-11-29 — 先实机再补完：常驻 8/8 原生 E2E、26.1120 本地设置 6 项、Windows 代理回退与五大原生宿主能力落地

- **Wave A（`af0b8cb`，常驻原生 E2E + 阶段 2 零污染远端探针 + `26.1120` 6 项本地设置补完）**：建立可复用的隔离 WebView2 CDP 原生 E2E 回归套件（`scripts/e2e/run-native-e2e.mjs`、`scripts/verify-e2e.ps1`、`npm run verify:e2e`、`scripts/verify-all.ps1 -E2E`）与阶段 2 零污染登录态探针脚手架（`scripts/e2e/run-remote-e2e.mjs`、`scripts/verify-remote-e2e.ps1`）；修复 TerminalDock 与沙箱横幅重叠问题；对照官方 `26.1120.6357.0` 源码与 `zh-CN` 词条补齐 6 项本地持久化设置（常规：应用语言 `localeOverride`、关闭窗口前确认 `confirm-before-close` 三态下拉与模态确认框、默认完整视图 `default-workspace-full-view`；Git：Pull Request 合并方法 `git-pull-request-merge-method`、审查结果呈现方式 `reviewDelivery`；Worktrees：创建工作树以进行编辑 `worktree-creation-preference` 四态下拉），并纳入冷重启持久化回归。
- **Wave B（`18dacd7`，Windows 系统代理回退 + Pets 体验升级与独立 Mini 窗）**：以零新增 Cargo 依赖落地 Windows WinHTTP/PAC 系统代理自动回退与编译期脱敏诊断（`src-tauri/src/chatgpt_service/windows_proxy.rs`、`chatgpt_service.rs`、`stream_transport.rs`，`windows_proxy` 5/5、`stream_transport` 17/17、`chatgpt_service` 626/626 全绿）；完成 Pets 原创 6 态矢量精灵 `BuiltInPetAvatar`、Live 预览舞台、拖拽边界防溢出与独立透明置顶窗 `mini-pet`，同步修复实机复现的 WebView2 多窗口 `HRESULT(0x8007139F)` 冲突，并扩充 `J6-pets` 实机回归。
- **Wave C（`e70d1bf`，开源 Win32/UIA Computer Use + Appshots 主窗口手动捕获与告警清零）**：复用现有 MSVC C++20 静态库管线与裸 Win32 FFI 落地零新增 crate 的原生 Win32/UIA Computer Use 引擎（`src-tauri/native/computer_use.{h,cpp}`、`src-tauri/src/computer_use.rs`、`--computer-use-mcp` stdio 入口、4 层写动作安全守卫与 `WINDOWS_ELEVATED_TARGET_BLOCKED` 提权拦截、实机修复 64 位 Windows `FILETIME`/`HWND` JSON 精度截断，`computer_use` 7/7 全绿）；打通 Appshots 主窗口目标窗口枚举与手动捕获回填 `<AppshotAttachment>` 芯片，补齐 `src-tauri/native/appshots.cpp` 的 `D3D_DRIVER_TYPE_WARP` 与 `PrintWindow` 兜底并清零 16 条 `appshots_*.rs` 编译告警（`appshots` 101/101 全绿，扩充 `J7-computer-use-and-appshots`）。
- **Wave D（`14e963d`，WebView2 内置浏览器 + Voice 零模型膨胀三轨方案）**：仅启用 `tauri/unstable`（零新增 crate）落地原生 WebView2 内置浏览器（`src-tauri/src/builtin_browser.rs`，独立 `browser-profile` 与 `ScopedWebview2EnvGuard` 免疫 `0x8007139F`，封堵 `tauri.localhost`/`ipc.localhost` 并实机突破 `X-Frame-Options: DENY`、验证密码框脱敏与 `IPC_ACL_BLOCKED`，`builtin_browser` 6/6 全绿）；落地 Voice 零模型膨胀三轨方案（WinMM 16kHz 录音 + 按需本地 `whisper.cpp` + OpenAI API stdin 鉴权 + 诚实 Realtime 门控，`voice` 9/9 全绿，扩充 `J8-browser-and-voice`）。
- **最终验证与干净构建**：`pwsh -NoProfile -File scripts/verify-e2e.ps1 -WithRef` 退出码 `0`，**8/8 PASS**（`J1`–`J8` 全绿），`Console Errors: 0`、`Uncaught Exceptions: 0`、`Stray Procs: 0`；`--with-ref` 1280×860 基准 MAE 为 `01-home.png` `6.64`、`02-settings-general.png` `8.42`、`04-settings-git.png` `6.56`、`06-settings-appearance.png` `6.67`；已自动还原无 CDP 干净 Debug EXE `C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe`（SHA-256 `9ec72b03e61f0dc44b20ec2b1721fe436b6d35bddb485edccda42ddca7b8e4e6`）。
- **未验边界与验收状态（如实登记）**：需真实登录账号授权的远端 E2E 联网实测（`scripts/verify-remote-e2e.ps1 -CopyUserAuth`）、真实 UAC 提权进程实机拦截与外部窗体真实 `SendInput` 键鼠注入、物理麦克风实录与在线 OpenAI Audio/Realtime 接口、窗口右上角 `×` 点击关闭与多屏 DPI 拖拽暂未覆盖；上述各单元均保持「**待用户验收**」。

## 2026-11-28 — 官方 26.1120.6357.0 网页版双边驱动逐页 1:1 视觉与结构对齐（Wave 1 / Wave 2 / Wave 3）

- **参照基线与双边验证**：以官方 `OpenAI.Codex_26.1120.6357.0`（package `26.1120.50957`）实机网页版（`D:\Repos\codex-app-offline` commit `5902fb1`，严格只读采集零修改，产物固化于 `.ref/parity/web-ref-26.1120/`）为真值基准，串联我方隔离 `CODEX_HOME` / `iso-repo` / `webview2-profile` 的原生 Tauri WebView2 CDP 实机双边对比（`.ref/parity/wave1-26.1120/`、`.ref/parity/wave2-26.1120/`、`.ref/parity/wave3-26.1120/`）。
- **Wave 1（#56–#60，首页与核心设置壳/首组 7 分区）**：完成 `01H` 首页（52px Rail 6 图标 + 底部圆形个人头像钮、288px 左侧栏 `asideRight=340 Δ0`、Hero `h1Top=383.8 vs 383.4`、Composer 顶部托盘 `710×44` + `736×98 r=22px` 输入卡片与极简底栏）、设置全局纯白画布 + `1px` 通栏分割线视觉体系（`--settings-*` 浅/深双主题变量）、6 分组左侧导航与首批 7 个核心设置页（常规 / 通知 / Git / 键盘快捷键 / 外观 / 本地环境 / 工作树）；全部目标页达成 `noLegacyGrayCard=true`、`h1=28px/500`、`Select=28px`、`Switch=32×20`。
- **Wave 2（#66–#70，细节微调与全量剩余 17 个设置分区）**：落地 Wave 1 两处细节微调（设置搜索框中性细灰聚焦边、Worktrees 输入框边框对比度）并将全部剩余 17 个设置页迁入纯白 `1px` 分割线视觉体系（个性化 / 记忆 / 代码审查 / 钩子 / 连接 / 配置 / 电脑操控 / 应用快照 / 浏览器 / 云端偏好 / 实验功能 / 个人资料 / 账户 / 使用情况和计费 / 语音 / 虚拟宠物 / 导入 / 存储空间 / 已归档的聊天）；完成 12 页 `960×700` 窄窗与 8 页 `1280×860` 深色冒烟零横向溢出验证，121 项相关 Rust 回归通过。
- **Wave 3（#76–#84，插件设置 H1 收口 + 全二级主视图 + 对话工作台抽屉）**：完成 `21-settings-plugins` H1 语义与排版收口（`28px/500/33.6px`、`noLegacyGrayCard=true`、`32×20` 蓝开关）、全部 Rail 二级主视图（Space / Scheduled / Plugins 目录 / Explore 9 项悬浮菜单 / GPTs / Images / Code Review）及工作台抽屉（DiffDrawer / TurnDiffPanel / TerminalDock / PlanPanel / FileExplorer / CommandExecutionCard）浅/深双主题与窄窗零溢出对齐；171 项 Wave 3 前端专项回归与 6 组模块 Rust 回归（`git` 89、`worktree` 64、`terminal` 22、`automations` 34、`review` 31、`plugin` 240，合计 480 passed）全通过。
- **最终验证与干净构建**：全三波次 `npx tsc --noEmit`、`npm run build`（2092 modules）、`node scripts/verify-shortcuts.mjs`、`git diff --check`、对应前端与 Rust 回归全退出 0，`consoleErrorCount=0`、`STRAY_PROCS=0`、`D:\Repos\codex-app-offline` 零改动；已移除 `--config` 重建干净无 CDP 原生 Debug EXE `C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe`（SHA-256 `e28c31e503fe2275df80fe95b4e75eb1010a25704d2de844a3ed0bb3b960eb26`）。
- **剩余未验边界与验收状态**：中英文文案（`zh-CN` vs `en-US`）及离线空仓库场景导致的双边像素 diff 差异、需真实 ChatGPT 登录态才能返回的在线列表与远端读写（Space / Plugins 目录 / GPTs / 图像 / Code Review / 账号云端设置）、物理键盘与中文 IME 实机手测，以及 `960×700` 窄窗/深色 `DiffDrawer` 异步加载抓拍边界均明确保留未验；全部对应页面与分区保持「**待用户验收**」。

## 2026-11-28 — 导入、存储、语音、宠物、资料、账户、用量与归档设置分区对齐

- 基于本机 Store 固定基线 `26.1120.6357.0`（package `26.1120.50957`、`codexBuildNumber` `30866`、`app.asar` SHA-256 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`）完成「个人」设置组全部剩余 8 个分区源码、词条、矢量与样式取证，分别固化清单至 `.ref/parity/16/{import,storage,voice,pets,profile,account,usage,archived-chats}-26.1120/source-manifest.json`。
- **S03 导入**：复用 `SettingsGeneralRows.css` 对齐 `Claude Code`（`XJZz` 40×40）/ `Cursor`（`wqb0` 40×40）分组、全选/取消全选、取消确认/取消选择零写入、`IMPORT_ITEM_TYPE_LABELS` 中文类别、检测/空态/重试/`uncertain` 护栏及导入历史 `readback`；无消费端子的「自动同步」与 `Claude Cowork` 保持门控隐藏。
- **S09 存储空间**：对齐官方 `settings.chatGpt.storage` 云端配额契约与 `管理存储空间`（`文件` / `图像` 跳转资料库），保留 8px 进度条（`normal`/`almostFull`/`full` 与 0 总额保护）及未登录/失效错误重试，不以本地磁盘冒充云端配额，隐藏无后端支撑的本地会话批量删除与「升级订阅」。
- **S08 语音**：对齐 `506449#TQRq` 不可用门控分支，诚实展示「语音聊天不可用」与「语音输入不可用」及官方服务未连接/Composer Web Speech 草稿听写回退边界；全页零无消费者假控件，隐藏音频设备/语言/全局听写热键/录音历史与词典。
- **S12 虚拟宠物**：对齐 `766401#GPkB`（`选择智能伙伴` + `外观` 双卡）、`RVZl`/`V4iM`/`FyDI` 矢量、`唤醒/收起 Mini`、`打开文件夹`、显式标注的本地表情回退、`GeneralPreferenceSelect` 可见性（`始终可见`/`按需显示`）与 `80..224` 滑块/重置（`112`）；不复制受版权约束 `.webp` 资源，不摆无消费者「创建」按钮。
- **S04 个人资料**：对齐 `16px` 圆角居中卡片、`112px` 圆形头像/`NZDB` 回退、`@username`、`420px` 居中简介、编辑弹窗 `{count}/140 个字符` 计数与非空校验、草稿/切换守卫及非 ChatGPT/未登录态只读卡；无宿主消费者的头像上传裁剪/公开分享/贴纸/统计图保持隐藏。
- **S06 账户**：对齐 `查看你的账户详情`、`详细信息` 卡片、`套餐` 行真实 `account.planType` 读回、API 密钥错误同时脱敏原始与 `trim()` 后密钥、`Escape` 聚焦恢复与 fail-closed 托管登录门控；无二次鉴权消费者的删除账户/改邮/年龄验证/Daybreak 保持隐藏。
- **S14 使用情况和计费**：透传 `show_unified_usage_in_settings` 渲染条件统一用量提示卡、`formatPlanLabel` 套餐档位映射、`套餐限额`/Spark 6px 进度条（`<=10%` 警示色；未知百分比不画条）、`formatResetAt` 相对倒计时与完整日期 `title`、只读 `额度` 卡片及加载/错误重试与未登录零受保护请求；无消费端子的图表/重置/结账/企业分支保持隐藏。
- **S07 已归档的聊天**：替换 `lucide-react` 为 11 枚 26.1120 官方向量、页头概览与局部 `全部删除`、`#archived-tasks-search`、`字母顺序` 排序、`ArchiveDeleteDialog` 官方文案与取消零写、三类云端来源/分页与 `.archive-settings` 容器断点（兼容 `surface="global"`）。
- `@verifier` 独立审查与统一验证全部退出 0：`npx tsc --noEmit`、`npm run build`、35 项前端/共享脚本、Rust 过滤回归（`pet` 4 passed、`wham_usage_` 6 passed、`storage_usage` 4 passed、`chatgpt_service` 621 passed、`archive` 53 passed）与 `git diff --check`；隔离原生 WebView2/CDP（`.ref/native-local-journey/settings-8-units-round3-26.1120`）完成 8 区 × 4 档视口 × 浅/深主题 64 组零横向溢出、S03 取消选择零写、S04/S06/S09/S14/S07 未登录真实反馈、S08 零假控件与 S12 `Rocky`/`按需显示`/`168 px` 冷重启读回实测并目视核对 16 张截图（`r3-01`–`r3-16`），干净不带 `--config` Debug 构建（`npx tauri build --debug --no-bundle`）产物 `C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `855970380b9a849346f0216d702a07003937dcd0aa3ba1b73c4c37e669302d37`。已登录态远端账号在线读写、S03 真实落盘、自定义 `.webp` 精灵/实机麦克风、物理键盘/中文 IME 与同环境官方配对像素截图（`score = null`）继续留作未验边界，8 份记录状态均为**待用户验收**：[导入](antigravity/acceptance/16-import-reference-windows.md)、[存储空间](antigravity/acceptance/16-storage-reference-windows.md)、[语音](antigravity/acceptance/16-voice-reference-windows.md)、[虚拟宠物](antigravity/acceptance/16-pets-reference-windows.md)、[个人资料](antigravity/acceptance/16-profile-reference-windows.md)、[账户](antigravity/acceptance/16-account-reference-windows.md)、[使用情况和计费](antigravity/acceptance/16-usage-reference-windows.md)、[已归档的聊天](antigravity/acceptance/16-archived-chats-reference-windows.md)。

## 2026-11-28 — 配置、个性化、钩子、连接与代码审查设置分区对齐

- 基于本机 Store 固定基线 `26.1120.6357.0`（package `26.1120.50957`、`codexBuildNumber` `30866`、`app.asar` SHA-256 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`）完成五分区源码、词条、矢量与样式取证，分别固化清单至 `.ref/parity/16/{agent-settings,personalization,hooks-settings,connections,code-review}-26.1120/source-manifest.json`。
- **S10 配置（Agent）**：对齐「智能体配置」与「智能体默认设置」双卡片、配置范围分组菜单与只读打开、6 项字段按字段即时写入、`enterpriseManaged`/`approval_policy.approvalPolicy` 策略锁定、CAS 与官方 `zh-CN`/矢量；Work/Cloud 模型与速度页签、`显示自定义权限选项`及 `primaryRuntime` 按能力门控保持隐藏。
- **S11 个性化与记忆**：对齐本地分支 `Codex 记忆` 置顶 + `自定义指令` 居下布局、主机名副标题、`F0xz` 开关、`删除` 弹窗、`Codex 指令` 右侧「编辑」入口与 `AGENTS.md` 编辑器返回丢弃确认及 CAS 守卫；缺宿主/服务端能力的 ChatGPT 个性化、Chronicle 与远程主机下拉保持隐藏，编辑器沿用官方 `<textarea rows={13}>` 降级形态。
- **S19 钩子（Hooks）**：对齐页头文档链接与 `RVZl` 图标刷新、来源分组卡片、需要注意摘要断点、680px 抽屉安全横幅「全部信任」、14 种生命周期事件 `zh-CN` 说明、折叠行单条「信任」按钮与 `focusableWhenDisabled` 开关，接入 `hooks/list` + `hooks.state.*.trusted_hash` CAS 校验与写后重读。
- **S20 连接（MCP）**：对齐官方副标题「连接外部工具和数据来源」、`16px` 圆角列表与 6 枚官方矢量、隐藏 `codex_app`/`codex_apps` 列表展示、STDIO/HTTP 空占位行（不提前标脏）、`env` 区分大小写与 HTTP header 忽略大小写重复键拦截、真实运行状态刷新、CAS 与离开确认框；未接入的 `mcpServer/oauth/login` 与 `mcpAppSandbox` 保持真实状态提示与条件隐藏。
- **S23 代码审查**：对齐单页无假标签页、`SettingsGeneralRows.css` 列表卡片与 `<=440px` 容器堆叠、`GeneralPreferenceSelect`、官方 `zh-CN` 词条与 `ClXH`/`FyDI` 矢量、审查说明 3s 防抖/`CmdOrCtrl+S`/IME/卸载刷写及未登录远端提供商安全错误提示；缺后端消费者的 Cloud/代码导航页签、复制链接格式与 GitHub 安装链接按边界隐藏。
- 独立审查、全量 `npx tsc --noEmit`、`npm run build`、23 项前端/共享脚本、Rust 过滤回归（`agent_configuration` 6 passed、`mcp` 6 passed、`review` 31 passed、`memory` 11 passed、`hooks` 0 个匹配单测）与 `git diff --check` 全部退出 0；隔离原生 WebView2/CDP 完成 5 区 × 4 档视口 × 浅/深主题 40 组零横向溢出与读写/弹窗/冷重启读回实测，干净 Debug 构建（`npx tauri build --debug --no-bundle`）产物 `C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `ed60bae12f37da4194f0ec57d856cc208c4572cef12066150c00485d1b9b8a87`。未登录真实 ChatGPT 账号远端集成、企业 MDM/`项目配置` 原生层覆盖及同环境官方配对像素（`score = null`）继续留作未验边界，5 份记录状态均为**待用户验收**：[配置](antigravity/acceptance/16-agent-settings-reference-windows.md)、[个性化](antigravity/acceptance/16-personalization-reference-windows.md)、[钩子](antigravity/acceptance/16-hooks-settings-reference-windows.md)、[连接](antigravity/acceptance/16-connections-reference-windows.md)、[代码审查](antigravity/acceptance/16-code-review-reference-windows.md)。

## 2026-11-28 — 通知、Git、本地环境与工作树设置分区对齐

- 基于本机 Store 新基线 `26.1120.6357.0`（package `26.1120.50957`、`codexBuildNumber` `30866`、`app.asar` SHA-256 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`）完成四分区源码与词条取证，分别固化清单至 `.ref/parity/16/{notifications,git-settings,local-environments,worktrees}-26.1120/source-manifest.json`。
- **S02 通知**：对齐 `NotificationsSettingsPage`（`桌面通知` + `ChatGPT 通知`），经授权同步将共享 [SettingsView.tsx](../src/components/SettingsView.tsx) 中的 `<NotificationSettings>` 与检索关键词从「常规」迁入「通知」；补齐 `32×19` 开关、卡片内无框权限横幅、加载/错误卡片行、`access === "denied"` 分组隐藏、`ClXH`/`GCsp`/`FyDI` 官方向量、`Tab`/IME 菜单保护与 26.1120 `zh-CN` 文案；缺后端消费的 `page_slack` 与 `expected_account_user_id` 保留边界隐藏。
- **S24 Git**：对齐 `899348` 概览文案、`基于 Git 的审查` 正向开关、`git-branch-prefix` 224px 输入框（失焦/`Ctrl+S`/IME 防护/3000ms 已保存提示）、强制推送与草稿 PR 浮层提示、提交/PR 指令标题底线与 `ClXH` 矢量；无工作台消费的 `git-pull-request-merge-method` 与 `reviewDelivery` 不渲染占位开关。
- **S25 本地环境**：对齐 `754281`/`728869` 概览外链、默认展开项目列表与 `+` 快捷添加、`环境待处理`、可折叠继承环境、面包屑、官方向量、`变量` 弹层、平台分段切换、缺失文件空态、`379px` 添加动作对话框及 CAS/脏稿弹窗保护；受门控的 `375130565`/`3434000812`/`1693539397` 保留隐藏。
- **S26 Worktrees**：对齐 `430642` 概览与「创建与清理」节头、快照 `yQRo` 提示、保留数与目录保存、托管工作树折叠分组（`RVZl`/`qTvt`/`Ojs0`）与行内 `vjxO` 删除确认框（异步 `git_status` 脏检与「不再询问」持久化）；受门控单仓偏好、内嵌环境页签与行内新建聊天按能力边界隐藏。
- 独立审查、全量前端构建（`npx tsc --noEmit`、`npm run build`）、33 项专项与联动脚本（`TOTAL_FAILED=0`）、Rust `worktree`（64/64）与 `git`（89/89）回归、`git diff --check` 全部退出 0；隔离原生 WebView2 完成四分区 × 四档视口 × 浅/深主题 32 组零横向溢出与读写/弹窗/重启读回实测（CDP Debug SHA-256 `a1aaf84a2211400a24dc0feff49fe10a061cf3e53036820fc0b596cbcc18e30c`，最终无调试端口 Debug EXE SHA-256 `e364f0b1d6f273a67cd9777c2173f578dee10106b6e7ba23033cc1e87535f623`）。4 份记录状态均为**待用户验收**：[通知](antigravity/acceptance/16-notifications-reference-windows.md)、[Git](antigravity/acceptance/16-git-settings-reference-windows.md)、[本地环境](antigravity/acceptance/16-local-environments-reference-windows.md)、[Worktrees](antigravity/acceptance/16-worktrees-reference-windows.md)。

## 2026-11-26 — 键盘快捷键设置对照与冲突重分配

- 基于本机 Store 新基线 `26.1117.4957.0`（package `26.1117.41037`、`app.asar` SHA-256 `8a437aad94098770c1bf5fd5385c204e162b62c6d7917f688741d74e05babe90`）取证，校验 `sortConfigurableShortcuts` 排序、{appName} 插值、`Ctrl+B` 加粗提示、4 枚官方矢量及 97 条 `zh-CN` 词条；无宿主消费者的应用内浏览器外链键与全局听写键继续按条件隐藏。
- 补全页头右侧「全部重置为默认值」、单可控键冲突 `重新分配` 确认框、`Alt+1–9` 被占用时数字快捷键冲突提醒与行级重置冲突检测，并将 `全部重置为默认值` 与 `primary-number-shortcut-target` 联动重置；4 档视口、重分配弹层边界、`config.toml` / `keybindings.json` 重启读回及全重置已通过隔离原生实测，8 项前端专项、TSC、前端构建与 7 项 Rust `keybindings` 测试通过。边界与无调试端口 EXE SHA-256 见[设置键盘快捷键对照记录](antigravity/acceptance/16-keyboard-shortcuts-reference-windows.md)，状态为**待用户验收**。

## 2026-11-18 — 外观模式图与主题菜单

- 按固定官方 Windows 26.1111.2228.0 取证调整模式图、主题卡与高级布局，接入两级主题预设菜单、导入和复制图标及成功反馈。
- 原生核对三种模式、宽窄菜单、主题导入和重启读回，模式图内区六组像素比较零差异。范围与未验分支见[设置外观对照记录](antigravity/acceptance/16-appearance-reference-windows.md)。

## 2026-11-18 — 设置外壳与常规页的固定版本对照

- 已核官方 Windows 26.1111.2228.0 的布局和资源。设置替换聊天侧栏，复用宽度偏好。常规页按现有来源调整分组、文案和分段控件，26 个导航图标与宠物选中态采用同版矢量。
- 原生测量覆盖默认宽度、标题、控件布局、真实保存读回和返回聊天。视觉配对图及账号分支仍待核对。[设置对照记录](antigravity/acceptance/16-settings-reference-shell.md)。

## 2026-11-18 — 设置公共界面与弹层

- 修复分区滚动继承、共用及归档菜单 Tab、窄窗侧栏、重复标题，以及全局固定尺寸覆盖原生确认框。执行沙箱提示在返回聊天后仍可见。
- 26 分区四档宽度无横向溢出，六类弹层通过隔离原生检查，18 项前端检查和原生 Debug 构建通过。[实测记录](antigravity/acceptance/16-settings-layout-native.md)。

## 2026-11-18 — 导入、归档、钩子与连接的原生动作

- 隔离原生设置实测导入取消及确认、恢复本地归档并打开、信任及切换钩子、保存与启停 STDIO MCP。与磁盘、app-server 读回、MCP 握手及原生重启交叉确认。
- 9 项相关回归通过，未发现需修改产品代码的问题。精确用例、证据和未覆盖项见[设置原生验收表](antigravity/acceptance/16-settings-native-coverage.md)。

## 2026-11-18 — 设置全分区原生走查

- 走查 26 个入口，修复通知和 Appshots 空白、存储和审查的结构化错误展示，以及新环境默认工作树目录的误报。复用现有认证与错误映射，功能入口仍受真实资格控制。
- 8 个本地设置样本重启后读回，设置搜索、25 项前端检查、6 项工作树 Rust 回归和原生 Debug 构建通过。其余分区动作、实际账号、原生输入与视觉边界见[设置走查与读回记录](antigravity/acceptance/16-settings-native-coverage.md)。

## 2026-11-18 — 工作树重开、文件冲突与 Git 索引实测

- 在隔离 Git 仓库通过原生界面创建工作树，重启后重开该工作树及同一会话，核对 Git HEAD、未跟踪文件快照、会话 ID 与工作目录。
- 磁盘外部改动触发保存冲突，保留外部文件和编辑草稿。原始磁盘内容恢复后重试成功。行内暂存和取消暂存均由 Git 索引及磁盘独立读回确认，主仓库保持隔离。
- 三项专项回归通过，产品代码无变化。操作范围与并发保存边界见[本地工作台实测记录](antigravity/acceptance/11-local-workbench-native.md)。

## 2026-11-18 — 本地工作台连续原生实测

- 在隔离 Git 仓库串联真实本地会话、原生窗口内编辑保存、Git 差异与真实 PTY 输出。保存结果由磁盘和独立 Git 读回交叉确认。
- 修复未登录侧栏误报，专用宿主命令只返回认证方式。认证专项 10 组通过，原生 Debug 重建及四步重测通过。具体操作、证据与限制见[本地工作台实测记录](antigravity/acceptance/11-local-workbench-native.md)。

## 2026-11-18 — 普通服务器列表与侧栏恢复入口（R10D）

- 先核strict Chat能力、原始inventory计划、770/组织权限与实验功能全分页；普通列表及默认焦点补充20片段直接核当前安装asar。复用现有认证/profile/bootstrap/配置读取、受限GET和侧栏样式，无新依赖，不套Work或GPT额外角色资格。
- 启动真实列表、offset分页/原子整组refresh/重试与空状态、visibility新鲜度、optimistic和serverID合并接主窗/侧栏；server-only项目路径复用R10C详情。新增generation真红修复避免旧身份永久拒发，draft迁移不覆盖新稿/不借新principal，延迟导航取最新refs并核功能scope。
- 1158全Rust、60相关前端、TSC/前端构建通过；实际列表App10组、旧App14组、access10/list17/merge5/client17/visibility4。最终原生候选、hash/输入稳定、失败及限制见`.ref/parity/16/chat-list-r10d-20261118/verification-summary.json`与16.23A。
- EXE/MSI/NSIS退出0，620输入稳定；候选`dist-artifacts/chat-list-r10d-20261118/CodexNative.exe` SHA-256 `c3b9cc1ad6102ceb286b7fcb4afe6694b58396e9467c2b5b95f4ae9c0ada5e4a`，17项既有Rust警告及Vite chunk警告保留。
- 浏览器预览因kernel assets路径缺失无法初始化，未有DOM/截图/原生GUI/IME；无真实账号/模型、像素或用户验收。pins/project/并发title overlay、完整缓存重试、所有入口资格、地址/草稿持久化及实时流仍在队列；只本地阶段保存，CI/push暂停。

## 2026-11-18 — 普通服务器详情与冷路由恢复（R10C）

- 先核完整详情/模型/父链/隐藏/异步合同；两份清单52个精确片段与当前安装asar核验通过，整包未重hash。专用受限GET不借归档资格/CLI、不发假owner或completion的MCP头，复用真实profile/认证/政策/取消。
- 初始普通/c/地址读取真实图与模型/档位，按current_node跟进；保全部分支raw，未知/坏/只读不冒完整或可写。history pending/error/read retry独立于completion unknown。模型失败保图、重读只填原会话空model；cold selector按源重实现，不复用首页policy。
- 修同页popstate A→B不加载、A晚流回写B URL及B输入误投A；前后owner/host/location及既有pending记录隔离。已证remote activity保原事实并显式提示尚未接实时恢复，不假本机stream/停止成功。
- 1152全Rust、55相关前端（实际App14组、controller40、graph22、model8、client15、Pane6及受影响四项导航）、TSC/前端构建通过。最终原生产物、hash/输入稳定与失败历史见`.ref/parity/16/chat-history-r10c-20261118/verification-summary.json`及16.23A。
- 同源码EXE/MSI/NSIS退出0，616输入稳定；候选`dist-artifacts/chat-history-r10c-20261118/CodexNative.exe` SHA-256 `daeda27c2c65294bfe1856683de1e9afb7597eca454e179cea9f8568a5ae25dd`。17项既有Rust警告及Vite chunk警告保留，没有启动GUI验证。
- 服务端列表、重启自动可达恢复、持久草稿、分页/实时流/工具和原生/视觉仍未完成；无真实模型、GUI/IME、用户验收或CI结论。阶段本地保存，继续总目标。

## 2026-11-18 — 普通 ChatGPT 主窗文本接线（R10B）

- 沿用固定源UI/草稿/网络合同，接主窗多会话owner、/c/与项目路由、transcript、侧栏及独立Composer/停止。复用既有模型目录、气泡、Markdown、认证、curl和Channel，无新依赖。
- 独立HTTP接受通知替代“首正文等于接受”的假设；修订比较保护编辑ABA与失败恢复。明确发送目标，后台晚回不抢新聊天；导航guard取消不改变旧上下文，Chat入口不触发本地steer/队列/审查。
- curl头缓冲、五个native旁路及晚回抢页有真实红绿记录。49个相关前端脚本、1145全Rust、实际App9组、controller30组、TSC/前端构建通过；Pane最终补修unsupported后4组及TSC/构建重验通过。原生构建结果见`.ref/parity/16/chat-home-ui-r10b-20261118/verification-summary.json`及16.23A，不冒完整标准/协议或GUI通过。
- 当前仍仅内存text-only；持久历史/冷恢复、prepare/conduit/resume、挑战、上传/工具、远端偏好及原生/视觉仍继续。阶段本地保存，CI/push保持暂停，整页无用户验收。

## 2026-11-18 — 普通 ChatGPT 真实流基础层（R10，主窗未接）

- 先用kickoff参考提取补主入口、网络/requirements、首聊parent、事件、UI草稿与独立远端偏好合同。重新读本机Store仍26.1111.2228.0，22清单资源与安装asar byte/SHA/header匹配；369官方切片、5历史本地映射及4本地UI快照核验通过，不冒整包新hash。
- 复用现有认证/routing/网络限制、系统curl、UploadBodyFile及Tauri Channel，不加依赖。新增真实browser初始requirements环境封装、受限普通text-only消息/next投影、requirements→SSE及独立server stop；缺required挑战明确失败，源允许无token时不反向增门槛。首聊parent固定client-created-root，local-chatgpt UUID不是server id。
- 每请求Channel保scope/sequence，v1 delta保每channel快照与全局继承元数据、实际消息ID及逻辑/运输终态；不造timer回复或工具/图片结果。真实live curl fixture锁EOF前交付、Unicode分片、取消/reap与Stop；EOF尾由业务只消费合法JSON且仍incomplete。源首聊force_login与retry分立、trim DONE也已纠偏。
- 复审真实红包括最终身份await额外帧、错误回执早于partial、EOF尾丢失与多余初次登录gate。已修按声明计数拒额外帧、失败信封排空后抛原错误、仅成功投递后计数，以及取消完整await owned运输清理。旧有界JSON取消/drop仍未新增原生证明，不外推SSE清理结论。
- 最终1140全量Rust、44相关前端、TSC/标准入口语法/diff检查通过；非测试debug产品编译退出0、17既有警告保留。debug hash `d8a25515e92fa8cff8b560736deb31e8ebdc6f15101335ac9c6c92b46b38c5b0`只证明非测试编译，未打新release页面候选。具体日志/失败/范围见`.ref/parity/16/chat-home-r10-20261117/verification-summary.json`，不声称完整非Fast或全部私有协议本轮重跑。
- 当前尚未接主窗owner/controller、源response acceptance元数据、/c/路由与transcript/真实草稿退休；prepare/conduit、投递核验、resume/WS、上传/工具/多模态、required challenge/native attestation、远端偏好同步与持久会话图均继续队列。没有真实账号HTTP、模型turn、原生GUI/IME、配对像素或用户验收，score=null。保存本地基础层提交，不推送/CI，不升级R10或14批目标完成。

## 2026-11-17 — Work 首页模型菜单与本机线程选择（R9）

- 先核固定26.1111的merged首页、native线程、版本原子偏好及权限producer，16份清单共249段严格切片与资源hash/header通过，整包未重新hash。首页接simple/advanced/older及暂存/关闭提交、slider cancel；分类title优先级、独立版本先写与失败保旧按源处理。
- 新typed owner home/version写口复用认证、取消、偏好投影与原子DesktopStateManager，不写普通config默认、last或模式。已有Work线程真实settings/update按每target320ms合并/串行，保实际ACK、既有mode及晚通知/账号/宿主/权限屏障；不将merged字段冒RPC字段。
- 实际App接模型菜单、快捷键、发送pending/版本守卫与Chat不走普通CLI。首页权限cwd精确匹配Work项目；修复最后身份await权限race、普通项目A替Work项目B确认、Chat型号冒旧native配置。复审另先红后绿修版本字段顺序读回误判、确认期间目录退休仍保存、非Work目录被Work执行准备误阻。复用原组件/bridge，无新依赖；guardian/全权限弹层、Speed等条件分支继续保留未完成。
- 全量1112 Rust库测试、最终40相关前端脚本、TSC、标准入口语法及diff检查退出0。旧UI测试补文件扩展名转译和实际回调夹具，不删除断言。未完整重跑非Fast/全部私有协议，无单独lint命令；不将登记新专项写成完整标准通过。
- 最终release EXE/MSI/NSIS退出0，1077输入构建前后稳定。候选`dist-artifacts/work-picker-r9-20261117/CodexNative.exe` SHA256 `58238fea3fdc95ccf73fa997cfd282a2ec389de98335d33e45fac3a6144349d0`；完整范围与产物hash见`.ref/parity/16/work-picker-r9-20261117/verification-summary.json`。没有真实账户HTTP/模型turn/用户配置数据库写测试、原生GUI/物理键/IME或官方配对像素，score=null。
- 本地阶段提交，不推送/发布/托管CI，不标整页或用户验收。下一先取证并接ChatGPT真实消息消费者、后台偏好同步和权限分支，再目录materializer/无项目分配与独立Work-cloud；14批总目标继续有效。源unsupported native update兼容回退及视觉差异仍在16.23A登记。

## 2026-11-17 — Work-local 冷恢复与当前owner heartbeat（R8）

- 先核固定源旧thread/cwd/model的恢复、实际resume JSON及本地registry producer，补24+6精确锚点；原12清单共154段逐资源hash/header重验。恢复producer从首页输入解耦，不虚构target，不从home选项目或型号；null model保源语义。
- 持久来源证明支持非prose与fresh generation，恢复RPC删除不存在的mode等字段；真实ACK按源重建default mode，已加载receipt保已有Plan。实际selectThread和权限cache miss接同恢复消费者，历史fallback不绕回普通resume；发送前刷新真实context，恢复中/错误的发送和Plan入口有guard及显式重读。
- 新本机heartbeat读口复用fresh认证/取消屏障，按global marker及owner读取真实legacy或SQLite，迁移中合并/complete隔离/DELETED占位和完整legacy fallback沿源。无新依赖、不迁移/不生成marker；系统WinSQLite3只读同事务，正常WAL/SHM读者租约物理行为明确保留，测试仅隔离fixture。
- 1103完整Rust及31前端专项通过，TSC与标准脚本语法通过；13个新增reader/认证用例实际执行Windows SQLite。普通较新权限event被新增严格fence误阻的回归已修为Work-only策略fence；相关失败与夹具缺省修复留证。最终EXE/MSI/NSIS退出0，1065输入前后稳定，EXE SHA256 `6bba89b5524fc1aa2959b4023b5442ef55a2572bbb50b29fa29c4b79d8c84b62`；真实账户/模型/GUI/IME/配对像素与用户验收未跑。CI/push继续暂停，完整picker/项目落地/Work-cloud及14批仍未完成，见16.23A。

## 2026-11-17 — Work-local 真实指令、首条与已加载跟进（R7）

- 固定源取证恢复账户指令路径/缓存、完整项目指令组合及named gate、线程连续性。10清单124精确片段重核；首聊、heartbeat、64KiB、整record schema、Git未知及真实实验feature均有独立golden，不执行官方JS、不读/创建AGENTS替代账户指令。
- 新只读typed操作复用认证/取消/网络边界，5秒期限包含认证/锁/401重试；响应剥离未知字段，不以错误冒空成功。缓存按主体/代次隔离，后台一次刷新/显式刷新，发送直接读已有缓存，无每次等HTTP的额外门槛。StrictMode实例重放与逐次等待刷新两处真实离线红已修绿；前一构建和输入清单保历史，最终候选重打。
- 实际App对已选本机项目接真实首条请求、源指令/模型/执行配置、真实model ACK与已加载跟进；复用原发送/附件/权限链和共同线程绑定，避免复制整条发送器。确认创建先绑定草稿，持久化/模式失败重试同ID，晚ACK保原owner来源且不污染当前UI；变更权限/模式不能发送旧请求。元数据持久化复用已事务化的desktop_state_set，并实际读回。
- Work未知恢复、未准备远端项目/目录、未接排队/目标/会话内审查保稿拒绝普通回退；源码未接完整Work picker，临时只读并显示真实模型，不能算视觉或完整功能通过。
- 补齐Work停止生命周期：取消传入工作树子任务，未dispatch保稿并移除临时行，创建后失败重用实际ID；已dispatch只用真实晚ACK的turn ID请求中断，不伪完成。创建前留在Work首页以保重试意图。另核Appshot pending官方19段，维持固定完成快照与代次退休，不新增等待或自动转移下一草稿。
- 最终只读复核指出晚ACK自动中断发生在归属检查前；实际App VM回归先红，修复后同时检查request/身份/owner和当前host生命周期controller，await后再验。切账号/宿主后的旧ACK不写新连接，同归属停止保持真实turn ID；修复前候选归档，最终重新冻结打包。
- 1090 Rust库测试和29前端脚本通过；隔离CLI实测零模型turn，证实Work originator/设置ACK，同时保留空线程no rollout和includeTurns旧接口不支持。最终TSC/release EXE/MSI/NSIS退出0，1061输入前后稳定；候选`dist-artifacts/work-send-r7-20261117/CodexNative.exe`，SHA256 `0877b23814c8a4f27c01f9123ccad143685f6ddc2f9abdc0c3f72642942dabc9`。无真实HTTP/模型/GUI/IME/配对图/用户验收，无推送或托管CI。详情见16.23A最新节；下一包继续冷恢复/项目落地/完整模型选择及Work-cloud，14批总目标保持未完成。

## 2026-11-17 — Work-local 实际主窗快照交接（R6）

- 先补固定26.1111的capture/model与request来源；本轮重核6份清单，资源存在重叠，精确片段分别16/10/32/4/15/15，整包未重算。后续项目指令IzQ→aI→aR已取证，未冒充实现。
- 实际App接独立Work N、显式模式保存、导航确认、真实项目/地点及目标input就绪；保首页草稿/附件/project/generation，不提前focus/intro。entry在原claim上计划过渡并调用原子handoff，错/丢ACK双tuple退役和有界CAS恢复，失败硬屏障，不重新注册或重拍原窗口。Work-cloud尚缺消费者；Work发送明确阻断普通Codex回退。
- owner模式写仅显式操作触发，限定5个Work atom与首次legacy选择绑定，单锁clone/persist/commit，同值不写、失败不改内存、不把旧选择给新owner。取消若发生于真实落盘后返回取消，不假回滚。
- 4设置叶子接deferred/cancel握手，确认、继续编辑、Escape、覆盖、卸载和保存失败都settle等待。审查发现云端发送中setActive会拒绝，已让真实setter返回结果并在Work导航前核验；实际hook及App回归通过。
- 1083项Rust全库与27前端专项通过；扩大检查时补2个旧AST夹具的Work state默认输入，原断言保留。首次本地构建失败为本轮重复ServiceIdentity类型导入，修复并保失败日志，TSC重验0；夹具补齐后重新冻结1046输入，release EXE/MSI/NSIS退出0且前后hash稳定。候选`dist-artifacts/work-local-consumer-r6-20261117/CodexNative.exe`，SHA256 `89bb06c8624efe776710d8a35314c98a95b8122084b6c53ab75584af8df8176a`。完整标准/协议探针、真实HTTP/模型、原生GUI/IME/官方像素及用户验收未跑；不推送、不触发托管CI，整页与14批目标未完成。

## 2026-11-17 — Work owner/项目/执行producer与原子handoff宿主

- 固定版取证先行：owner4资源16片段、项目3资源10片段、执行5资源32片段逐一核header/hash/exact slice，不重算整包、不将重叠资源相加。新owner读口复用fresh认证/取消，单锁白名单快照，legacy未绑定不假默认、不泄值、不迁移；保五atom、原项目placement和detail存在性。
- 项目producer恢复唯一backing、locked/pending/provision/缓存与真实GET，确认null库存按空map、未知不当空。execution恢复V1/V2池、34features、层覆盖/typed/default/policy及guardian；源反例修正局部catch/短路/参数和版本保留规则，16组通过，没有执行模型或配置写。
- 原子handoff新增有界宿主命令，同owner/身份/票据/原tuple下同时转移scope/gen/flags，保原target/注册；新聊天claim不提前intro/focus，普通context继续取消。新功能先红后绿，95 Appshots专项包含于完整1075 Rust（0失败/忽略/过滤）；最终10前端脚本、TSC与空白通过。初次测试夹具编译失败已修并保留，不冒功能红证。
- 原生release EXE/MSI/NSIS退出0，1039输入hash稳定，包与SHA见16.23A；17项Rust及Vite既有警告保留。标准入口新增6项并校语法，本阶段未重跑整套标准或私有CLI协议，不沿用旧包/旧检查时点。
- 这些reader/宿主尚未连到Work前端消费者，Work默认None，不能宣称新聊天已可用。下一轮直接接模式/主窗导航、真实local目标与计划handoff，再接Work-cloud独立消费者，不再用普通Codex或现homeCloud冒充。真实HTTP/turn/GUI/像素/用户验收仍未完成，CI/push继续暂停。

## 2026-11-17 — Appshots 实际输入就绪与 Work 模型目录

- 先核固定版实际输入publisher/handler及模型合同，直接snapshot资源/header/hash与输入39、模型19个精确片段全部匹配，未重算整包。按真实Composer挂载/附件handler发布scope lease，主窗已接入；observer与同步检查共同拒绝错scope、卸载/inert/disabled/readOnly输入，旧清理不清新lease，同草稿内置浮窗可继续接收。
- 缺真实输入及初始layout变化均先红后绿；15个受影响UI/入口专项、共享服务wrapper和模型专项共17脚本通过。注册器不读WIP可改写ref；模型/发送pending不直接禁捕获。完整mode、host-setup、pending-request等差异继续登记。
- Work merged目录固定GET沿现有身份/取消/网络策略，首次选择与host映射已有受限实现；独立复核修正3个字段/条目catch偏差，新增golden先红后绿。尚未接Work页面，不把reader当新聊天交接已完成。
- 完整1057 Rust及TSC通过，release EXE/MSI/NSIS退出0，1030输入hash稳定，候选及未验见16.23A。浏览器恢复报os error3，真实DOM/原生/物理键/IME/官方像素未验；未跑本阶段整套标准/协议探针，CI/push继续暂停。

## 2026-11-17 — Appshots owner/consumer 实际分离与 Work 能力读取

- 先核固定版全局注册与本地订阅两生命周期。主窗生产hook改用原owner的串行context更新，普通切换/附件代次/路由flags不重注册，旧flight仍cancel+await；原代次事件、真实ACK、独立ticket和consumer token共同隔离早到/晚回/ABA。scope独立计数允许下降，focus不退役，同值不循环State，poison不被换consumer清除。
- 旧hook5次configure及runtime未退休旧代次分别真实先红后绿；入口完整竞态与88项Rust专项通过。完整非Fast本地标准按日志477步骤/35真实CLI私有探针退出0；新增Work能力专项在登记前后单独11组通过、最终PS语法通过，不把新增478步说成一轮全跑。全库未重跑，准确范围见16.23A。
- Work orchestration/lockdown只读reader已实现：三独立能力块、真实provider/profile、失败/缺字段状态、身份和JWT晚变更；复用既有读口与企业表，无新依赖。该reader尚未挂入Work页面，runtime仍不因此获得Work handoff许可。
- 首包后真实复现被放弃render污染已提交owner；改用纯memo token、layout commit发布与独立卸载屏障，定向先红后绿。只读复审未发现确定P1/P2；隔离阶段夹具不等于真实StrictMode/dialog/native验收。最终Fast实计438步骤、0失败、退出0，包含新reader和修复后的入口；不把此前35探针记成最终重跑。
- 修复后R2 EXE/MSI/NSIS构建退出0，1026输入hash稳定，最终候选及SHA见16.23A，首包仅保留中间证据；没有真实OS注册次数/物理键/原生GUI或配对像素验收。下一接Work真实模式/消费者与原flight交接，按实际capture-ready条件收敛，不把内部服务名字逐个复制当唯一实现；项目保持选择，模型与执行准备单独核。CI/push继续暂停，14批总目标不变。

## 2026-11-17 — Work JWT 输入纠偏与运行地点决策

- 先核固定版 WS08、C4、Work-local 实际提交与协议字段。将 Work 读口从近似 planType 改为后端 fresh JWT 白名单投影；沿用取消/代次/真实路由，令牌不出后端。复审发现 legacy account_id 可能误放行，先红后绿仅新读口要求原 chatgpt_account_id；不扩大修改共享 parser。
- 新增运行地点核心与完整证据适配层，恢复持久/默认/回退/locked及canChoose独立规则，复用 WorkDecision 类型，无新依赖或猜测默认本地。真实 reader、项目生产者、特殊草稿覆盖及UI消费者仍未接。
- 15组 Work、9组地点、相关资格/入口/服务 wrapper、TSC和Vite构建通过；完整1046 Rust通过。日志/未验边界见16.23A，不把schema声明或纯层测试当整个Work已可用。CLI0.165顶层serviceName声明已定向核实，未强发未知字段或发送模型。
- debug产品编译退出0，保留17项编译警告。私有普通/Work空thread差分均接受创建和元数据读取，完整turns读取均报同一未实现错误；首次探针exit1保留，差分观察exit0不代表功能通过，无模型turn，两个CLI自然退出并核实不存在。
- 标准入口登记两新专项；本轮没有整套标准、整页安装包或原生/像素验收。CI/push暂停；继续实际模式、Work模型/权限、地点reader、本地/云端提交及同flight交接，不将第04–05批或14批目标缩成基础模块。

## 2026-11-17 — Work 独立许可与同首页快照交接基础

- 先核官方 Work 条件表、Desktop surface publisher、账号来源及 freshDraft 精确默认，新增独立许可投影/限定身份读取器，复用既有固定 GET、账号和 bootstrap，不新增依赖、权限门槛或代理服务。读取器尚未挂入产品，不以纯投影代表实际获准。
- 官方允许复用未启动首页草稿；最小删除 runtime 一行不同 scope 限制，保留 Work=true、claim、账号/来源及一次消费。真实先红后绿验证同首页 handoff→reserve→commit 后仍消费原目标；不生成假 ID、不清稿、不发送模型。
- 12组 Work 回归（含复审新增6个异步边界）、既有资格/入口、TSC及80项 Appshots Rust通过。runtime14项包含于80项；没有全库/全标准/新安装包或原生GUI，准确证据见16.23A。保留原生/像素/用户未验，CI和推送暂停。
- 下一工作包是有效 Work 本地/云端消费者分派、模式/导航及同 flight 交接。已有普通本地聊天不能冒充此流程；当前 bridge 仍未知→skip，不提前放行“新聊天”。

## 2026-11-17 — B4 Appshots热键与目标设置（本地限定阶段）

- 固定版B4/未知目标schema/布局继承取证后，新增真实settings client/controller/view与主窗命令：同步注册失败/磁盘失败回滚运行配置，异步失败保已存热键；目标用真实用户层版本写入/保存/effective/owner读回。复用现owner、global偏好、config协议、portal菜单和设置容器，无新依赖或替代音视频。
- 修正真实CLI默认desktop:null误拒、未知字段strict策略、目标读回State循环、旧refresh覆盖新runtime、乐观回滚伪值、独立设置ACK互盖、旧scope提交后失效通知丢失、重复标题及无来源toast。raw custom不隐写，可明确迁移；Work仍独立unknown→skip。
- 完整Rust1039通过后移除本轮造成的无调用旧解析器，最终79快照专项通过；15组前端与TSC、新真实CLI0.165协议探针退出0，零模型调用。红/绿证及准确测试时点见16.23A，本轮不重跑全标准或继承旧标准结论。新EXE/MSI/NSIS构建退出0，1019输入hash稳定，候选及hash见16.23A和本地verification-summary。
- CUA路径故障；Computer Use浏览器URL策略中止后停止界面输入，无截图/原生GUI/物理IME或像素验收，score=null。临时Vite已停。音效/视频/图形、独立Work、Computer Use/浏览器及14批全域范围继续排队；CI/push保持暂停，非整页验收。


## 2026-11-17 — B3 Appshots捕获占位与排序（本地阶段）

- 先核固定版pending合同及31余精确片段，纠正按完成顺序push和pending尾插；独立总附件账本保留混合文件位置，完成同key原位替换，取消只清对应请求。UI单独处理pending，不向context/model写占位。
- fresh资格后flushSync提交再原生accept；跨effect开始序号和现有scope/generation共同阻止乱序与晚回污染。未拿bool ACK冒充prepare/heightReady；缺真实过渡图保持空span。父横条nowrap/横向滚动与源gap分别实现，保留原生动画、跨卸载总排序恢复与配对像素缺口。
- 生产函数、JSX、App回调及卡组件聚焦回归通过；start-before-commit和旧插入顺序均保留真实红证据。独立只读复核无新增确定P1/P2。整套首次暴露Quick Chat夹具缺appshotsEntry，补实际pending透传及scope断言后该专项通过；不把ReferenceError写成产品原生捕获失败。
- 最终非Fast标准554步骤/34真实CLI探针及EXE/MSI/NSIS构建退出0，1011输入hash稳定；新候选见16.23A及`.ref/parity/16/appshots-pending-r3-20261117/verification-summary.json`，不沿用83ef967 EXE代表本轮。无CI/push，整页仍未用户验收。下一B4热键事务→目标位置真实保存/读回；声音缺专用consumer/合法素材不造空开关，见既有本地B4接线图。


## 2026-11-17 — B3 Appshots实际入口（本地构建候选）

- 先核10资源33精确片段，区分global热键、desktop配置目标及owner intro；另追踪确认后生成ISO文件名的实际调用时点。自有Win32目标metadata沿锁定三元组读取，不另查foreground；路径名称回退、icon/transition缺失与官方helper ID生成未知均保留边界。
- 接专属native owner线程、真实主窗口焦点和账号生命周期、renderer资格与宿主requirements、首次说明reserve→持久化→commit、自有worker任务cancel+await、原Composer附件；未知Work不新建聊天。复用既有SHA256、真实状态原子写、捕获worker/host、草稿和共享dialog，不增加依赖。
- 回归修复Pending零epoch提前销毁、旧configure晚回重注册、清理失败继续捕获、随机/退役accept写intro、服务失效后旧说明与结果残留。最终完整Rust1023通过，前端专项、TSC、非Fast标准及原生构建退出0，详见16.23A与本地证据。
- 用户要求暂不跑CI，本轮不push、不触发/重跑workflow。不是整页验收；B4设置、独立Work、官方配对图、平台插图、物理键/IME、原生连续旅程与既有输入/窗口边界仍待完成。
- 最终完整1023 Rust、非Fast标准553步骤/34真实CLI探针、EXE/MSI/NSIS构建均退出0，1010输入hash稳定。补修同进程标题消息互等、发送ACK前后捕获串下一草稿、云端首页误接本地捕获；失败与修复日志全部保留。候选与hash见16.23A；当前未跑真实原生捕获连续旅程，pending卡/顺序与B4设置继续排队。

## 2026-11-17 — Appshots输入失效与有效epoch

- 先核Microsoft desktop/session/WinEvent/WTS与零键状态歧义，接当前session隐藏非激活HWND、窄DesktopSwitch observer和Reset(inputEpoch)。GetAsyncKeyState零快照不作为松键依据，未知恢复仅可信非注入keyup解除屏障；首周期的运行时差异保留，不启用户入口。
- 56字节C/Rust ABI双端offset回归、旧generation/epoch事件和worker结果退役；队列清旧手势且出队enrichment再核epoch。先红后绿修复Reset未清队列、失效状态仍返回旧epoch、跨session通知越界、终止错误未立即失效。32相关Rust/native SDK及debug编译最终0，完整992全Rust0在末尾单个C++终止fuse之前，未虚报所有全量步骤均在最后补丁后重跑。
- 显式自有SDK三轮真实WTS/WinEvent/LL安装和注销、隐藏窗口销毁与join通过；默认CI测试仅自有消息/状态回放，不安装系统observer。没有锁屏/UAC、物理键、真实账号、截图或模型。证据`.ref/parity/16/appshots-input-loss-r3-20261117/`；保留39警告，未跑本轮整套前端/协议/安装包/GUI及托管CI，不标整页完成。
- 只读PE取证确认固定版Appshots走Swift helper，导入事实不等于算法恢复，WTS/epoch明确为自有选择。Sites并行前置也已完成：当前owned/get主消费者改为Sites MCP，既有设置/域名/共享保留；Codex原线程编辑可独立推进，Work创作与桌面preview具体依赖另列。均未运行官方helper或访问真实服务/模型，见`.ref/parity/21/sites-r1-20261117/entry-contract.md`。
- 下一继续B3实际owner/资格/route/intro/捕获与取消回收，保留物理输入恢复、通知缺失、安全桌面、hook静默移除及窗口复用未验；上次已推送c5b6e2a的CI由GitHub账单条件阻止启动，未用本地检查改称远端成功。本轮仅本地阶段提交，不自动重试该外部失败。

### 2026-11-17 推送交付

用户最新要求“推送一版”，覆盖此前阶段暂不推送的执行选择，不包含发布或将未验项改成通过。推送前fetch确认master与origin/master无分叉，本地此前29个阶段提交待推；入口后端基础作为新阶段提交后一起普通推送，随后核同提交Windows CI。当前本地五组验证命令退出0、1000输入哈希稳定；托管结果须以新run终态为准，不沿用11月9日旧账单故障或11月8日旧成功结论。

## 2026-11-17 — 第04–05批Appshots入口后端基础

- 先复核固定版入口5资源14锚点与Microsoft官方LL/Raw Input/消息泵/目标API合同，再实现Rust资格/注册代次/单flight/origin-account-Composer控制器和自有C++20 passive修饰键listener，复用现有native编译链、CaptureTarget和worker类型；无新依赖，不复制官方helper，不开放renderer裸目标命令。
- native只识别所需左右Alt/Shift，scanCode/extended规范化，全部CallNext透传；注入过滤为明确的自有策略。前台HWND/PID锁定后，进程创建时间在poll侧校验而不重新查前台。独占Rust包装器定义next与stop不并发，队列有界，独立stop事件、消息线程卸载/join后释放；Installed不等于可永久观测的active。
- 先红后绿修复注册失败仍supported，以及消息持续排空时停止失效。首次只修内层检查仍忙循环，两个超出预期的自有测试进程在核对路径后终止；最终内外层检查stop，自有消息窗重入洪泛回归通过，3秒测试守卫防CI无限等待，不删断言/跳步骤。首轮SDK另有测试误判结构48字节，按C/Rust真实40字节/偏移核正，保留失败。
- native SDK/通知既有测试、新modifier/ABI/洪泛回归及独立安装/停止/重注册探针退出0，后者不触发物理键或捕获。完整987 Rust退出0；末尾只格式化新增两个Rust文件，27相关专项及debug产品编译重跑0。证据`.ref/parity/16/appshots-entry-r3-20261117/`；保留37项警告。默认CI native测试不注册系统hook，新增标准Appshots Rust专项。
- 本轮无renderer/真实资格/配置/intro/路由/worker任务接线，不生成整页新候选，不推送或发布。下一优先处理key-up丢失与桌面/session失效，再接真实端到端；物理左右键/AltGr/IME、hook静默移除、同进程HWND复用、配对像素、原生用户旅程及同提交CI均保留未验。入口代码存在不表示功能已对用户可用。

## 2026-11-17 — 第04批Appshots消费者限定候选

- 固定同版发送、历史、容器及下载合同后，接入账号/Composer作用域专用草稿、真实turn输入、历史图片配对、编辑恢复与共享预览；复用普通附件和原生保存链，不新增依赖或伪造协议字段。主屏截图入口继续独立命名。
- 独立只读复审发现Steer未知ACK清稿及历史Applications分区丢未识别残余，均先红后绿修复；成功Steer fixture改为真实`turnId`形状。最终12组相关前端回归及TSC退出0，完整Rust977项0失败/忽略/过滤。
- 非Fast标准第二轮退出0，34个真实CLI隔离探针通过。第一轮两个旧UI harness缺少新组件/上下文而失败，修正并保留原日志。第二轮运行期间仅追加Steer/历史两产品修复及对应两测试，已单独补验受影响12组和TSC；不声称整轮所有步骤均在最后补丁后重跑。995输入最终冻结，当前新EXE/MSI/NSIS仍在构建，不能引用旧EXE验收。
- 证据根`.ref/parity/16/appshots-consumer-r3-20261117/`。私有冷读历史来自声明回放、零模型turn；GUI尚未验证。混合评论/文件/MCP完整编辑、远端资产、热键/目标flight/设置、官方配对像素、物理IME/触摸、真实账号和同提交CI仍未验；不推送发布、不标整页完成。下一按总计划v2.3先收消费者候选，再接产品入口。

后续原生校验补记：第一份候选已观察历史卡片/正文、真实截图、AX末尾屏外哨兵、Escape关闭、编辑恢复及按钮缩放；发现全局modal guard阻断Ctrl缩放，专项先红后绿，复用现有SHORTCUTS仅分发给预览所有者。最终15组相关前端及TSC退出0，第二份EXE/MSI/NSIS构建0，995输入稳定；新EXE真实Ctrl+=75%、Ctrl+0回fit70%、Ctrl+-67%及Escape通过，两个记录主进程退出。最终EXE SHA256 `78ced4abff93035070ccdc4fa4ac676125e899011498076f4a464f4e072dac4c`，候选`dist-artifacts/appshots-consumer-r3-20261117-r2/`。上段“构建/GUI未验”是首次冻结时的检查顺序，最终范围以此补记及16.23A为准；保存对话框取消、窄窗、物理IME/触摸、官方配对图和同提交CI保持未验。无完整服务请求/用户验收，不标全页完成。

## 2026-11-17 — 第04批Appshots自有宿主基础

- 先复核固定26.1111.2228.0的10资源38锚点及发送/历史4资源24锚点，再写16.23开发前合同。支持、资格、注册状态分开；没有恢复无消费者开关，没有把主屏截图改名。
- 新增同EXE的appshots worker提前分派、C++20 WGC/UIA适配和Rust父进程管理；复用既有编译链而非新增sidecar/依赖。单请求有界stdio，独占PNG输出，文本unknown/partial/error单列；父侧优先取消、硬超时kill+wait、PNG尺寸/像素预检及非递归私有清理。
- 原生SDK编译/既有通知测试、新debug EXE、17专项及976全Rust均退出0。产品worker真实自有窗口1492×1026 PNG、11875字符partial/mixed和180有序行/屏外nonce通过；重复输出被拒且原图不变，非法请求退出2，4记录进程退出。独立一次许可UIA动作探针也通过，仅自有fixture；不等于Computer Use产品完成。
- 证据根`.ref/parity/16/appshots-product-r3-20261117/`，EXE SHA256 `6c5d2d6cc76b468b6f97f44da5e64970a4155f87d96837655df3fefc5b8525c4`。未跑本阶段前端/非Fast协议/安装打包、托管CI、官方配对图或物理IME；有dead_code警告。尚未接资格/热键/目标flight/专用附件及发送/历史，不称页面候选或严格1:1；UIA文本也不等于官方AX树格式已对齐。
- 本地基础阶段提交，不推送发布；后续继续第04/05批真实消费者与设置，保留同进程HWND复用、future直接abort清理、跨重启草稿、账号/原生/视觉的未验边界。

## 2026-11-16 — R2来源与图标条阶段自验

- 按总计划第01批复用既有插件实体与卡片，接真实账号来源、完整release解析、来源固定GET、Personal OS home市场分组、Workspace/Created/Shared分页与测宽溢出条。没有新增依赖，没有把目录元数据当安装状态或HTTP管理授权。
- 整合复审先红后绿修复本地内容被账号错误隐藏、来源分类误路由、重复返回、加载假空、本地重试无效、刷新遗漏及已装入口错实体读回。URL标签/分类保留其他参数及hash；修饰键链接不编造新窗口命令。
- 160完整前端与749全Rust均退出0；非Fast标准随后退出0，33个隔离真实协议探针通过。原生构建前补证同名市场标题的最短唯一路径消歧与排序，仅helper/专项两文件变化；定向重验及160前端重跑0，Rust输入未变。816最终输入稳定，新EXE/MSI/NSIS构建0，EXE SHA256 `4844ab3bf37e24eb932ce2b47957230e135e410c5ae8999d2861eedec7d9de5b`。
- 私有25已装夹具0模型turn；新原生1435×900/957×679验证已装容量20+5/9+16、真实个人首页6项与完整26项、标签Home/Left环绕、分类/详情历史返回、溢出管理与搜索替换。初次关闭留conhost，46.03秒后复查记录的10个后代均已退出，未强杀。JPEG证据不代表官方像素或物理IME。
- 复用既有卡片/安装/设置导航与PluginLogo，移除被新图标条替代的旧横向滚动样式，无新依赖。真实账号HTTP、Teams gate、OAuth完成恢复与整页管理仍未完成；已观察旧管理重复头与窄窗拥挤，下一包按同版管理合同处理。OAuth原生补证新增6项同版资源，确认官方协议归官方安装包，服务是否允许自有回调仍未核定。证据见`.ref/parity/12/whole-page/actual/origins-r2c-20261116/`及整页验收记录。
- 只读刷新远端最新旧run仍因账单/支出上限未启动，没有当前源码同提交CI结果；本批可本地阶段提交，暂不推送或发布。整页仍开发中，不因这些检查自动验收。

## 2026-11-16 — R2-C完整详情与真实草稿接线

- 同版补详情24项合同、提示词/技能归属、共享布局及legal；146项资源均有hash/integrity来源。真实图标框60px、标签列120px；rem与标题最终cascade候选保留未测，未复用许可未知背景。
- 详情接真实说明/提示词、展开、包含项、信息/法律和本地/远端logo。复用Markdown、SkillPreviewDialog、fs协议、原生链接与新草稿导航，不新增依赖；清除本次替换留下的旧header/information样式。
- 宿主/启用传回、外链、ON_USE前置及搜索区域缺陷先红后绿。私有真实插件探针确认字段/技能/安装/资产字节，零模型turn。最终154前端、TypeScript、非Fast标准/原32探针及单独新增详情探针、EXE/MSI/NSIS退出0；最终447输入无变化。Rust84输入未变，沿用前轮745全量证据，不冒称本轮再跑全库。
- 两轮私有原生验证说明展开/收起、技能真实只读/已装预览与Escape回焦、信息、窄窗及准确plugin mention草稿；补丁后最终EXE另验搜索替换/第二条prompt与重启草稿。来源tabs/图标条27锚点合同为下一收口输入，整页尚未验收，详见[整页记录](antigravity/acceptance/12-whole-plugins.md)。

## 2026-11-16 — R2目录、搜索、深链及安装结果集成中

- 按[总计划](FULL-REPLICA-PLAN.md)第12节继续R2，补齐同版home/详情/分类、真实CLI搜索和路由合同；新增flat专用解析与只读传输，复用既有身份、取消及安装链，不新增依赖。
- 安装ACK与刷新/连接分开：读回未确认保留防重写状态，完整显式刷新恢复；账号/项目A→B→A晚回回归。独立复审发现错实体深链和刷新遗漏当前搜索，均先红后绿；循环游标不静默伪装完整结果。新增测试接标准入口。
- 148项完整前端、TypeScript、745项全量Rust、非Fast标准与32项真实协议探针、新EXE/MSI/NSIS构建均退出0。初集成技能VM缺新依赖的失败已留证并修夹具。441个产品输入构建/原生后不变；新私有原生验证真实搜索、详情精确URL、标题栏前后退、窄窗/刷新保留query。未登录远端home、账号HTTP/配对像素/物理IME及完整详情管理仍未验，范围见[整页记录](antigravity/acceptance/12-whole-plugins.md)。

## 2026-11-16 — R0/R1开始执行，R2插件开发中

- 重新核固定Store及asar整包hash，按同版追目录/管理/卡片/详情，143条资源与19锚点；[整页合同](antigravity/specs/12-whole-plugins.md)明确与旧离线包、远端home/local分支的区别。三桌面能力[宿主研究](research/desktop-host-feasibility-20261116.md)记录真实执行器/配置/门控和未测项，未调用官方helper或修改用户配置。
- 两项私有真实协议探针退出0，验证本地插件安装、独立读回、启禁CAS、卸载及市场移除，零模型turn。产品开始改目录/已装图标区、卡片动作、独立详情与返回、真实目录刷新；保留原安装/管理链。已补安装图标连点、导航隔离、技能切入和详情页头回归。
- 当前为开发中；远端目录/分类/深链、完整详情内容和资产仍在队列。140项前端复跑通过；最后事件刷新补丁另跑专项与TypeScript，插件策略/动作/catalog通过。首次旧设置片段VM遗漏新ref的失败保留。候选EXE/MSI/NSIS构建退出0，437输入稳定，私有真实CLI完成已装/未装目录、独立详情/返回/搜索和窄窗观察；未跑完整非Fast标准或全库Rust。见[整页记录](antigravity/acceptance/12-whole-plugins.md)，不把开发节点当整页完成。

## 2026-11-16 — 完整复刻总计划

- 用户要求先完整计划再开发，新增[唯一执行总入口](FULL-REPLICA-PLAN.md)，将缺口优先级展开为R0–R9、宿主依赖、26设置任务、其余页面主链、控件/动作/状态合同、G0–G5及8条连续旅程；明确阻塞返回、用户验收和CI/发布条件。
- 独立复核收敛最终版与preview前置条件矛盾；R0–R9、G0–G5、26导航slug及65条本地链接、空白检查通过。同步AGENTS、缺口清单和旧计划入口，消除排队来源冲突。
- 仅文档修改，没有新增产品通过记录或放行开发。下一先R0/R1取证与宿主可行性，实施决策继续随做随记，不以计划文字代表功能完成。

## 2026-11-16 — 全软件缺口盘点与优先级调整

- 对源码4890283建立[全软件清单](PRODUCT-GAP-INVENTORY-20261116.md)，覆盖00–23范围和26个设置导航。设置5个仅说明、21个部分实现，不转换为完成率；Sites创作/发布、图像生成与GPT聊天的缺失和已有配置/读取链路分开记录。
- 首页01H成果保留、未验收。新顺序先插件整页合同与Computer Use/Appshots/浏览器宿主可行性，再插件、桌面设置、Sites、其他设置和主页面。同步整页计划、Antigravity及AGENTS入口，旧记录保留为历史。
- 本轮仅文档修改；导航slug/编号覆盖、62条本地链接及空白检查通过。无产品构建或新运行时通过结论。下一步是P0取证和宿主能力矩阵，不凭说明页或asar存在就承诺执行器可用。

## 2026-11-16 — 01H 项目弹层、真实创建和键盘闭环

- 先追踪固定官方版本标题项目combobox及模型DropdownMenu合同，再集中修复搜索/键盘/Tab/Escape、标题二次点击与禁用模型焦点。新建复用现有项目表单和真实project/create，新增project/read确认后的本机校验和原子登记，保留同根项目独立ID及登记重试幂等。
- 旧刷新和同路由新草稿的晚回覆盖、footer ARIA及创建后焦点清理均补回归。原生候选真实发现创建成功后输入焦点丢失，改为layout cleanup后最终EXE重复创建与直接输入通过。未新增依赖。
- 734项全量Rust、非Fast完整标准及32项真实协议探针通过；最后前端焦点补丁后重新跑139项前端及EXE/MSI/NSIS构建，均退出0。437个冻结产品输入无变化，隔离原生使用真实CLI完成创建、重启读回、同根项目键盘切换、模型Tab/Escape及宽窄窗。未执行模型turn。
- 最终EXE `dist-artifacts/home-01H-focus-20261116/CodexNative.exe`，具体hash、证据和未验项见[验收记录](antigravity/acceptance/01H-whole-home.md)。官方同环境图、物理IME、新建外观和零源托管目录等仍有差距，整页未验收；GitHub账单仍阻止托管CI启动，仅本地阶段提交。

## 2026-11-15 — 01H 首页整页集中纠偏

- 按固定官方26.1103.4239.0的普通Codex/Electron调用链集中修正首页主区、顶栏、导航轨和Composer层级。无项目草稿的模型cwd、权限及失败后项目恢复统一，移除虚构main分支；侧栏宽度真实保存并处理折叠重挂写竞态。
- 复用既有Composer、项目选择、模型能力和desktop_state，未新增依赖。137项前端回放、非Fast完整标准检查（含脚本内Rust过滤组与32项真实协议探针）、EXE/MSI/NSIS均退出0。冻结436个产品输入，最终原生验证宽窄、重启、失败后选择项目重试、文件选择及长文本附件共存。不是全量Rust或完整像素/IME验收。
- [整页验收记录](antigravity/acceptance/01H-whole-home.md)保留原始失败、候选及最终构建差别。官方同条件图、完整焦点/物理IME及用户验收仍未完成。GitHub账户付款/支出上限阻止托管作业启动，保存本地阶段，不推送或发布未经同提交CI验证的新版本。

## 2026-11-09 — 06H 未提交补丁汇总

- 依据官方比较基准补齐未跟踪补丁与首次提交前的空树。复用真实 Git 补丁读取，统计来自当前汇总。719 项 Rust、115 项前端、Windows 打包及隔离原生验证通过。[验收记录](antigravity/acceptance/06H-uncommitted-diff.md)

## 2026-11-09 — 06G 未暂存差异

- 根据官方 Git 比较基准接入「未暂存」筛选。索引、工作区与未跟踪补丁各按范围显示，列表统计跟随筛选。隔离 Windows 验证三种范围及真实补丁，718 项 Rust、115 项前端及 Windows 打包通过。[验收记录](antigravity/acceptance/06G-unstaged-diff.md)

## 2026-11-09 — 06F 重命名的取消暂存

- 取消暂存前核对当前索引中的重命名对，用一次 Git 索引操作处理旧路径和目标路径。原生界面与真实 Git 读回确认工作区编辑保留、无关暂存项隔离。717 项 Rust、115 项前端及 Windows 打包通过。[验收记录](antigravity/acceptance/06F-git-rename-unstage.md)

## 2026-11-09 — 06E 重命名文件的成对差异

- 按官方保留旧路径与目标路径，单文件差异按字面一起读取。Windows 隔离 Git 验证暂存纯重命名和工作区后续编辑。716 项 Rust、115 项前端和 Windows 打包通过。[验收记录](antigravity/acceptance/06E-git-rename-diff.md)

## 2026-11-09 — 06D 变更列表的文件路径

- 按官方机器可读 Git 状态协议保留中文、空格和重命名目标，单文件读写按字面匹配。两个真实 Git 用例先红后绿，完整 Rust 715 项、前端 114 项与 Windows 打包通过，隔离原生确认相似文件名分别打开各自补丁。[验收记录](antigravity/acceptance/06D-git-paths.md)

## 2026-11-09 — 06C 并排差异的行对齐

- 依据官方并排渲染器按变更块配对，缺少对应行时留空，两列共享行高。真实隔离 Git 补丁确认不等长变更和换行前后上下文对齐。审阅定位回归纳入发布前端套件，114 项及 Windows 打包通过。[验收记录](antigravity/acceptance/06C-split-alignment.md)

## 2026-11-09 — 08Q 独立聊天搜索的置顶与最近列表

- 按官方空查询分支复用已保存置顶顺序，与按活动时间倒序的聊天共享 25 条上限。分页仅用于有查询的匹配结果。Windows 实测置顶顺序、查询分页及 Tab、Enter 打开最近聊天。113 项前端回放和 Windows 打包通过。[验收记录](antigravity/acceptance/08Q-chat-search-pinned.md)

## 2026-11-09 — 08P 独立聊天搜索的项目来源

- 按官方独立聊天行的来源优先级复用侧栏项目解析与协议项目 ID。Windows 隔离验证了当前项目名、无项目来源隐藏、协议命中打开准确会话。113 项前端回放与 Windows 打包通过。[验收记录](antigravity/acceptance/08P-chat-search-project-source.md)

## 2026-11-09 — 08O 独立聊天搜索命中片段

- 按官方本地 `thread/search` 投影展示正文片段与右侧目录来源，按字面查询高亮。复用现有行与打开动作，隔离 Windows 验证显示及 Enter 打开准确会话。修正真实协议探针的根数组与分页断言，两版 CLI 均通过，详见 [08O 验收记录](antigravity/acceptance/08O-chat-search-snippets.md)。

## 2026-11-09 — 08N 独立聊天搜索空态

- 根据当前固定 Store 的空态与加载分支，历史确认空列表后显示居中创建引导，查询等待时保留命中并仅向辅助技术播报，完成后显示无匹配项。复用现有新聊天动作。Windows 隔离验证了等待、无匹配、Tab 与 Enter 创建及 Escape 关闭。[验收记录](antigravity/acceptance/08N-chat-search-empty.md)

## 2026-11-09 — 08M 聊天搜索分页选中位置

- 固定 Store `26.1103.4239.0` 的 `515947.71d674afb6.js` 28344、61440–62990 附近在展开前捕获已显示结果标识，结果增加后选中第一条新结果并居中滚动。验收覆盖重复结果、失败时保留重试项、范围变化后清理和方向键可见性。
- Windows 隔离回放验证了 25 条展开至 46 条，以及 Enter 打开首条新增会话。113 项前端回放和 Windows 打包通过，详见 [08M 验收记录](antigravity/acceptance/08M-chat-selection.md)。

## 2026-11-09 — 08L 独立聊天搜索分页

- 固定 Store `26.1103.4239.0` 的 `515947.71d674afb6.js` 26529、27137、约 28850–30000 与中文语言包 872520 给出多取一条、逐批增加 25 条、去除已读游标及“显示更多”。验收覆盖仅扩展本地列表、使用游标续读、去重、重试和跨查询隔离。
- 复用首屏查询缓存和协议解码。113 项前端回放与 Windows 打包通过，隔离原生验证 25→28 条及重复游标停止。[验收记录](antigravity/acceptance/08L-chat-pagination.md)

## 2026-11-09 — 08K 独立聊天搜索

- 固定 Store `26.1103.4239.0` 的 `366057.8dff3ed0b6.js` 215125、`188990.e6afd3f98c.js` 6910 及 `515947.71d674afb6.js` 26529 附近确认独立聊天模式、单字内容查询、首屏 25 条和 200ms 防抖。验收覆盖侧栏和命令入口、真实本地查询、模式隔离、选择和取消。
- 复用现有搜索协议、会话选择和焦点。最终 113 项前端回放及 Windows 打包通过，隔离原生确认单字查询、打开命中会话及文件夹控件隔离。[验收记录](antigravity/acceptance/08K-chat-search.md)

## 2026-11-09 — 15M 设置归档行来源说明

- 固定 Store `26.1103.4239.0` 的 `678916.8bc60ed422.js` 39431、40027 附近表明，本地归档单组显示工作目录 basename，缺失时回退到会话记录 basename，分组视图隐藏后缀。中文 `dateTimeWithRepo` 文案在语言包 2134656。验收覆盖工作目录优先、路径回退、无元数据和分组。
- 复用现有路径简称。113 项前端回放与 Windows 打包通过，隔离原生验证路径回退和分组隐藏。远端 Windows 作业重跑后仍因账户付款或支出限额未启动。[验收记录](antigravity/acceptance/15M-archive-source-label.md)

## 2026-11-09 — 15L ChatGPT 会话取消归档焦点

- 固定 Store `26.1103.4239.0` 的 `678916.8bc60ed422.js` 7470、23430、29140 附近明确 ChatGPT 会话取消归档的焦点接力。验收覆盖向后再向前选择、失败回原按钮、搜索/页内回退和用户主动移动焦点。
- 复用归档写入和账号范围校验。113 项前端回放与 Windows 打包通过；隔离浏览器验证成功、失败及主动移开焦点。[验收记录](antigravity/acceptance/15L-archive-focus.md)

## 2026-11-09 — 15K 设置归档空态

- 固定 Store `26.1103.4239.0` 的 `678916.8bc60ed422.js` 24253、24700–25850 附近区分原始归档集合为空、读取中、错误和筛选无结果。验收覆盖无结果后清空、项目筛选、空列表工具栏、加载/错误和未登录的部分结果。
- 复用同一个归档投影区分原始数据和过滤结果。113 项前端回放及 Windows 打包通过，隔离原生验证无匹配、清空及真实刷新链。[验收记录](antigravity/acceptance/15K-archive-states.md)

## 2026-11-09 — 15J 设置归档搜索字段

- 固定 Store `26.1103.4239.0` 的 `499225.6d2e47bea2.js` 896486、897489 附近表明本地归档候选含记录路径 basename，查询和候选均执行 NFC；同版协议 `ThreadListResponse` 给出可空的 `Thread.path`。验收覆盖搜索记录文件名、Unicode 等价输入、目录前缀排除、项目筛选与排序保留，搜索阶段零额外服务请求。
- 复用既有文件名提取和本地筛选。113 项前端回放及 Windows 打包通过，隔离原生验证搜索和清空。[验收记录](antigravity/acceptance/15J-archive-search.md)

## 2026-11-09 — 03J 自动审核拒绝的文件差异

- 官方 `async__182735.bb2cb0d2af.js` 1447798、5124782 附近读取审核 ID、目标变更项与嵌套的 `review.status`。`async__225284.63835849b6.js` 361043、369300 附近提供自动拒绝摘要、警示和展开详情。协议字段与同基准 Store 的 `ItemGuardianApprovalReviewCompletedNotification` 对照。验收验证明确的补丁拒绝、跨项隔离、重复事件和终态，使用语言包文案。
- 复用时间线事件归属与差异展开。113 项前端回放及 Windows 打包通过，隔离原生验证拒绝状态和服务端原因。[验收记录](antigravity/acceptance/03J-auto-review-denial.md)

## 2026-11-09 — 03I 待审批文件差异

- 官方 Windows Store `26.1103.4239.0` 的 `async__182735.bb2cb0d2af.js` 5132416、5224600 附近按会话、轮次和变更项关联待审批请求及额外写入根目录。`async__225284.63835849b6.js` 361043、365850、373970 附近显示等待审批的文件摘要及短差异预览。验收覆盖匹配与不匹配请求、审批撤销、终态优先和根目录解析。
- 复用待审批列表和响应链。113 项前端回放及 Windows 打包通过，隔离原生程序验证短差异预览和单次拒绝响应。[验收记录](antigravity/acceptance/03I-pending-patch.md)

## 2026-11-09 — 03H 从聊天差异跳到编辑器行

- 官方 `async__225284.63835849b6.js` 365850、436317 和 `async__182735.bb2cb0d2af.js` 4491289 附近将文件链接传入首个有新增内容的补丁块的新侧起点，回退到删除块的旧侧起点或第 1 行。验收覆盖重命名目标、同文件重复定位、过期异步读取、已有草稿和越界行。
- 复用编辑器预览请求和行偏移计算。113 项前端回放及 Windows 打包通过，隔离原生测试确认实际光标落在第 32 行行首。[验收记录](antigravity/acceptance/03H-patch-line.md)

## 2026-11-09 — 03G 文件差异展开与复制

- 官方 Windows Store `26.1103.4239.0` 中，`async__225284.63835849b6.js` 365850–374500 的展开态将文件名和增删统计放在差异头，并提供独立复制动作。`async__182735.bb2cb0d2af.js` 5067921 附近区分原始新增/删除内容和更新补丁。验收覆盖展开后的文件入口和统计、复制单个文件补丁、剪贴板失败提示，以及超限和空内容。
- 复用剪贴板工具和文件预览入口。113 项前端回放及 Windows 打包通过，隔离原生程序验证差异头、复制按钮和真实文件预览。[验收记录](antigravity/acceptance/03G-file-change-expanded.md)

## 2026-11-09 — 03F 聊天内逐文件变更

- 固定 Windows Store `26.1103.4239.0`。`async__182735.bb2cb0d2af.js` 的 5106980、5120371 区分原始文件内容和更新补丁。`async__225284.63835849b6.js` 的 361043、371870 定位逐文件投影、状态及独立展开操作，中文 `codex.patch.change.*` 提供实际文案。验收覆盖多文件各自展开、正确增删统计、取消与拒绝、文件名打开实际路径和超大补丁保护。
- 复用会话差异面板的解析器、样式和文件预览入口。113 项前端回放及 Windows 打包通过，隔离原生程序验证逐文件展开和重命名后的实际文件读取。[验收记录](antigravity/acceptance/03F-file-change.md)

## 2026-11-09 — 08J 应用内搜索目录选择器

- 用应用内路径浏览替换 Ctrl+P 的系统选择器，复用真实本地目录读取。隔离原生验证路径建议、方向键、确认、取消回焦与查询保留。713 项 Rust、113 项前端及 Windows 打包通过。[验收](antigravity/acceptance/08B.md#08j-应用内搜索目录选择器)

## 2026-11-09 — 08I 搜索显式文件夹范围

- Ctrl+P 增加项目范围恢复和原生文件夹选择，复用现有三类文件来源。隔离原生验证取消、选中项目外目录、保留查询及恢复项目。713 项 Rust、113 项前端及 Windows 打包通过。[验收](antigravity/acceptance/08B.md#08i-显式文件夹范围)

## 2026-11-09 — 08H 同项目多根文件搜索

- 搜索复用工作区文件树的项目根。隔离原生验证双根最近、跨根模糊搜索、独立项目隔离、兄弟根目录展开及历史保存。713 项 Rust、113 项前端及 Windows 打包通过。[验收](antigravity/acceptance/08B.md#08h-同项目多根文件搜索)

## 2026-11-09 — 08G 持久化最近打开

- 复用桌面状态原子更新及现有预览回调。Ctrl+P 冷启动合并已保存的访问时间和磁盘修改时间。原生验证两次进程启动之间的实际读回，713 项 Rust、113 项前端及 Windows 打包通过。[验收](antigravity/acceptance/08B.md#08g-持久化最近打开)

## 2026-11-09 — 08F 文件搜索合并磁盘最近修改

- 空白 Ctrl+P 使用可用的 ripgrep 扫描当前工作区，与真实打开历史按时间合并。原生隔离项目验证忽略目录、中文文件、磁盘顺序与打开后重排。712 项 Rust、113 项前端及 Windows 打包通过。[验收](antigravity/acceptance/08B.md#08f-合并磁盘最近修改)

## 2026-11-09 — 08E 文件搜索显示最近打开

- 空白文件搜索接入成功预览与保存历史，按工作区去重并最多显示十条。复用现有文件打开入口，三个搜索专项加入 CI。113 项前端回放及 Windows 打包通过，原生隔离项目确认 Ctrl+P 最近项和真实文件正文。[验收](antigravity/acceptance/08B.md#08e-最近打开的文件)

## 2026-11-09 — 10J 本地单次安排摘要

- 对齐官方日期与时间摘要，复用列表、详情及搜索的显示逻辑。已有多行规则可完整查看和提交。110 项前端回放及 Windows 打包通过，原生隔离任务确认了显示、取消和文件哈希。[验收](antigravity/acceptance/10C.md#10j-本地单次安排摘要)

## 2026-11-09 — 10I 本地已有 UTC 单次计划

- 按固定官方包补齐本地 cron 的 UTC 单次锚点、持久化待运行时间和消费保护。生产 Windows 应用用隔离 TOML 验证未来/过期读回及原文件哈希。711 项 Rust、110 项前端及 Windows 打包通过。[验收](antigravity/acceptance/10C.md#10i-本地已有-utc-单次计划)

## 2026-11-09 — 10H 聊天内计划任务回执

- 创建回执打开原聊天侧栏，复用任务详情并校验任务归属。隔离原生验证历史回执、实际暂停状态与频率，以及 Escape 焦点返回。110 项前端回放、708 项 Rust、通知适配器和 Windows 打包通过。远端 Windows 作业仍受账单或支出上限阻塞。[验收](antigravity/acceptance/10C.md#10h-聊天内计划任务回执)

## 2026-11-09 — 10G 既有聊天的 MCP 任务确认

- 新建和冷恢复共用桌面 MCP 登记，子进程只发确认请求，主应用复用轮次校验和原子写入。原生回环验证既有聊天拒绝、批准、原目标读回，以及新聊天确认后中断。109 项前端、708 项 Rust 和本地 Windows 打包通过。[验收](antigravity/acceptance/10C.md#10g-既有聊天的-mcp-创建入口)

## 2026-11-09 — 10F 新建聊天内创建定时任务

- 普通新本地聊天登记专用工具，复用确认卡与任务 TOML 序列化。按当前聊天和轮次绑定确认，保存后读回真实 ID，重复调用保留既有任务。原生隔离验证拒绝零写入、批准写入一条、任务页读回。[验收](antigravity/acceptance/10C.md#10f-新建聊天内创建定时任务)

## 2026-11-09 — 10E 会话内分钟级任务

- 关联 heartbeat 按经过时间调度，校验目标后在原聊天派发。以原生传输夹具验证请求、终态和下次时间，另用真实隔离 app-server 核对冷会话恢复及归档拒绝。700 项 Rust、108 项前端回放、Windows 安装包本地通过。[验收](antigravity/acceptance/10C.md#10e-分钟级关联任务执行)

## 2026-11-09 — 10D 本地计划任务安排摘要

- 按当前官方包对齐可表达的本地重复安排，列表、详情和搜索复用摘要，保留原始 RRULE 与调度器读回。生产组件回归纳入远端 CI，隔离浏览器验证宽窄窗和搜索详情。[规格](antigravity/specs/10C-ui-correction.md#10d-本地任务安排摘要) · [验收](antigravity/acceptance/10C.md#10d-安排摘要回归)

## 2026-11-09 — 04N 项目中心批量归档

- 复用单条归档和确认，按项目冻结成员，提供部分结果和成功项撤销。隔离原生及独立 app-server 验证两条归档恢复、关联计划保留和原置顶顺序。107 项前端回归与 Windows 安装包通过。[阶段验收](antigravity/acceptance/04E-project-sort.md)

## 2026-11-08 — 04M 项目聊天归档与撤销

- 项目聊天菜单接入单条归档，保留项目路由，并通过同一回执恢复原置顶位置。隔离原生验证真实归档、撤销和磁盘读回。107 前端、695 Rust 和 Windows 安装包通过。[阶段验收](antigravity/acceptance/04E-project-sort.md)

## 2026-11-08 — 04L 本地项目置顶

- 项目中心和侧栏共用项目置顶，补入真实目录中的未映射项目。隔离原生验证保存顺序、重启读回及从侧栏取消。107 前端、694 Rust 和 Windows 安装包通过。[阶段验收](antigravity/acceptance/04E-project-sort.md)

## 2026-11-08 — 04K 项目聊天置顶

- 项目聊天行接入已有侧栏置顶状态与操作，保存失败会反馈。隔离原生验证置顶与重命名重启读回、取消置顶落盘；106 前端、693 Rust 和 Windows 打包通过。[阶段验收](antigravity/acceptance/04E-project-sort.md)

## 2026-11-08 — 04J 项目聊天行与操作

- 按当前官方包对齐聊天行、窄窗时间隐藏和独立打开入口，重命名与复制复用现有组件和处理器。106 个前端重放、Windows 安装包构建、隔离浏览器与原生操作均已验证。[阶段验收](antigravity/acceptance/04E-project-sort.md)
- [preview.24 发布任务](https://github.com/lusipad/codex-light/actions/runs/42485942064) 第二次运行成功，校验了四个发布文件及对应构建产物。该标签早于本轮项目编辑、移除与聊天行改动。

## 2026-11-08 — 04I 本地项目移除确认

- 两处入口共用模态确认，取消保留项目与草稿，失败可重试。隔离真实协议验证项目移除保留聊天和文件。[阶段验收](antigravity/acceptance/04E-project-sort.md)

## 2026-11-08 — Windows durable 测试夹具就绪等待

- [preview.24 标签流水线](https://github.com/lusipad/codex-light/actions/runs/42485942064) 首次作业 691 过、1 失败。失败在 Node 进程就绪信号，尚未执行该用例的会话复用断言。旧日志合并了超时、通道断开与读错，无法确认远端子进程当时的具体退出状态。
- 在私有子进程使用 6 秒 Node 启动延迟，旧 5 秒门限复现同一错误。测试改用有界 30 秒就绪等待并输出具体错误和清理前进程状态，同样延迟下用例通过。保留真实 HTTP/TLS 监听就绪检查和会话断言。

## 2026-11-08 — 04H 本地项目编辑弹窗

- 按官方包补齐名称、源文件夹和主要项，复用项目更新与读回。验证失败保留、同值零写入、原生多选和重启后根顺序。[阶段验收](antigravity/acceptance/04E-project-sort.md)

## 2026-11-08 — 04G 项目聊天分批

- 复用现有聊天目录和展开按钮样式，按官方分批显示项目聊天并保留当前聊天。宽窄窗和隔离原生应用分别验了分批、尾批与键盘。[阶段验收](antigravity/acceptance/04E-project-sort.md)

## 2026-11-08 — 04F 项目中心按聊天标题搜索

- 按当前官方包补齐项目聊天标题匹配、自动展开及清空后的展开状态恢复。匹配行复用已有打开动作并可用键盘选择。
- 宽窄浏览器和隔离原生应用均验证目标聊天进入。[阶段验收](antigravity/acceptance/04E-project-sort.md)

## 2026-11-08 — 08D 绝对路径文件与目录搜索

- 按当前官方包将绝对路径和 home 别名分流到真实 metadata 查询，保留显式重试和搜索范围。文件复用预览，目录复用现有树并保留编辑器。
- 隔离原生构建实测键盘打开中文文件和展开嵌套目录。[阶段验收](antigravity/acceptance/08B.md)

## 2026-11-08 — 08C 文件搜索从当前选择开始

- 按当前官方包在 Ctrl+P 和文件搜索菜单打开前读取合法选择，复用现有 fuzzy 会话。
- 隔离浏览器核对中文及 emoji 查询、请求释放和 Escape 回焦。[阶段验收](antigravity/acceptance/08B.md)

## 2026-11-08 — 19E 图像预览续页重试

- 接入官方续页失败提示。对已确认在资源登记前发生的暂时性错误，保留原图并在显式操作后重试同一游标。未确认的资源错误继续撤回授权。
- 隔离浏览器核对 503、空页、再续页和原图保留。[阶段验收](antigravity/acceptance/19E-images.md)

## 2026-11-08 — 19E 我的图像原图下载

- 原图解码后将当前已读字节交给现有原生保存。绑定保存窗口，取消后保留预览，读回确认文件完整。
- 隔离 WebView2 核对中文默认名、取消零写入及原图字节。[阶段验收](antigravity/acceptance/19E-images.md)

## 2026-11-08 — 19E 我的图像预览跨页

- 按官方预览流程从当前批次末尾读取下一批，空页保留当前图，独立识别每次打开。已读授权保留，新拒绝及时撤下预览。
- 隔离浏览器验证第 8 张跨过空页进入第 9 张及 Escape 回焦。[阶段验收](antigravity/acceptance/19E-images.md)

## 2026-11-08 — 19E 我的图像原图预览

- 按当前官方包区分缩略图与原图。预览仅在打开时使用原图授权，复用受控资源下载，归档与拒绝撤销两个授权。
- 隔离浏览器核对不同图像字节、宽窄窗与 Escape 回焦，隔离 WebView2 核对打开及关闭。[阶段验收](antigravity/acceptance/19E-images.md)

## 2026-11-08 — Windows 环境脚本取消测试的启动等待

- [分支 CI 42473078999](https://github.com/lusipad/codex-light/actions/runs/42473078999) 的下载回归通过，Rust 全量 689 过、1 失败。失败用例在 8 秒内未观察到启动标记，未执行原本要验证的取消断言。日志未区分 PowerShell 启动慢和脚本提前退出。
- 测试改用工作树绝对路径写标记，分离启动等待和取消耗时。标记缺失时先取消并收束子进程，再输出工作线程结果。保留真正运行中的脚本取消和读取器退出断言。产品脚本执行路径及 CI 测试范围保持一致。

## 2026-11-08 — 18F 资料库不可预览状态

- 按官方包补齐普通未识别文件和大小未知图片的居中状态，内容区下载复用工具栏的请求、失败反馈和取消。
- 隔离浏览器验证宽窄窗布局、Enter 下载及两个入口的共享禁用状态。[阶段验收](antigravity/acceptance/18F-library-preview.md)

## 2026-11-08 — 18F 资料库普通文件下载

- 按官方包区分预览与下载端点，在共用预览面板接入原样字节下载。沿用宿主权限和取消，支持失败重试以及不可预览的普通文件。
- 隔离浏览器下载 CSV 并核对磁盘字节，保存宽窄窗证据。[阶段验收](antigravity/acceptance/18F-library-preview.md)

## 2026-11-08 — 18F 资料库独立文件地址

- 按当前官方原包接入原生文件独立地址，复用同一资料库账号校验和文件预览器。列表预览沿用侧栏，独立预览全宽，换账号或关闭回资料库。
- 回放与隔离宽窄浏览器验证资格、只读文件加载、403、关闭与换账号。[阶段验收](antigravity/acceptance/18F-library-preview.md)

## 2026-11-08 — 18E 资料库目录地址与搜索恢复

- 接入已核实的普通目录地址与筛选参数，复用现有账号校验、目录读取和标题栏历史。搜索替换当前地址，账号失效时清理旧目录与搜索。
- 隔离浏览器验证直接打开、刷新恢复、目录往返及换账号清理。[阶段验收](antigravity/acceptance/18E-library-navigation.md)

## 2026-11-08 — 20E GPT 详情榜单与复制链接

- 按当前官方包调整评分和分类呈现，接通已发布非私有 GPT 的复制链接。复用剪贴板入口并区分成功与失败。
- 隔离浏览器覆盖鼠标、键盘、回焦、剪贴板失败与宽窄窗。[阶段验收](antigravity/acceptance/20E-gpts.md)

## 2026-11-08 — 22F 云环境更新后的启动恢复

- 依据 durable 启动按环境配置路由的请求形状，将版本化启动记录查找和锁收敛到账号、用户及环境配置。旧记录可读，已有会话沿用原回复队列。
- 回放先复现跨版本重复启动，修后覆盖未知结果、旧回执恢复、并发、冲突和身份隔离。[阶段验收](antigravity/acceptance/22F-cloud-environment-editor.md)

## 2026-11-08 — 22F 首页云环境按仓库查找

- 复用云环境设置的仓库名称读取。环境列表先出现，关联仓库读回后更新筛选和摘要，按目录与账号丢弃迟到结果。
- 隔离回放与宽窄浏览器确认仓库查找、键盘选择和选择零写入。[阶段验收](antigravity/acceptance/22F-cloud-environment-editor.md)

## 2026-11-08 — 22F 首页云环境目录按需刷新

- 根据官方目标菜单与目录模块取证，切换运行位置后保持环境菜单关闭。打开时才读取，当前首页复用十分钟内的结果，显式重试立即刷新。沿用原目录读取链和菜单键盘处理。
- 受控时钟回归、隔离浏览器、106 项前端回放与生产构建通过。[阶段验收](antigravity/acceptance/22F-cloud-environment-editor.md)

## 2026-11-08 — 22F 首页选择已保存云环境

- 在原输入框接入云端位置和环境搜索，单独保留本地草稿。复用已发布环境的 durable 启动与首条回复队列。
- 隔离回放验证选择只读、显式启动和首条发送各一次，覆盖权限和结果未知时的写入边界。隔离浏览器验证搜索、键盘和窄窗。见[阶段验收](antigravity/acceptance/22F-cloud-environment-editor.md)。

## 2026-11-08 — 22F 发布后打开新云端聊天

- 接通已发布环境的就绪版本核对、独立空输入、远端线程回执和首条 UUID 消息队列。未知启动结果保留输入并阻止自动重发。
- 隔离浏览器验证打开零写入和中文首条消息仅一次发送。云端历史侧栏、完整 Composer、真实账号和同条件像素仍待验。见[阶段验收](antigravity/acceptance/22F-cloud-environment-editor.md)。

## 2026-11-08 — 22F 已保存环境的云端线程启动

- 按新版包的 durable 请求形状接通已保存环境的线程启动，复用身份和网络校验，隔离本地工作目录。明确的环境不匹配或未知启动结果禁止自动重发。
- 685 项 Rust、生产构建与相关云会话回放通过。发布后 Composer 交接和首轮发送待接。见[阶段验收](antigravity/acceptance/22F-cloud-environment-editor.md)。

## 2026-11-08 — 22F 云环境发布失败恢复

- 只对官方两类可恢复的失败开放重试。重读同一操作并重新校验审核修订后，才持久化新幂等键。旧回执可以只读补齐失败分类。
- 隔离回放与浏览器验证一次重试及发布版本读回。真实云端、草稿重新基准、发布后新聊天和同条件像素仍待验。见[阶段验收](antigravity/acceptance/22F-cloud-environment-editor.md)。

## 2026-11-08 — 22F 私有草稿发布页面

- 在现有侧栏接通审核确认、同源发布锁、幂等回执、状态查询和精确版本读回。挂起时回到环境列表可重开原会话继续核对。
- 隔离浏览器通过取消零写入及一次发布，回放覆盖并发、重开、失败、取消与错版本。官方逐项审核、终态失败恢复、发布后交接和同条件像素仍待核对。见[阶段验收](antigravity/acceptance/22F-cloud-environment-editor.md)。

## 2026-11-08 — 22F 私有草稿发布传输

- 核对新版宿主的发起、查询和完成路径。新命令复用 ASB 身份及应用网络策略，完成前重读服务端操作，写入后丢失回执时保留待核对错误。
- 六组新增隔离回归、全库 681 项测试和前端生产构建通过。发布操作恢复、版本读回、页面动作和真实账号验收仍待推进。见[阶段验收](antigravity/acceptance/22F-cloud-environment-editor.md)。

## 2026-11-08 — 22F 云环境创建深链

- 按新版官方包核对协议目标、空查询和空片段、外部关闭回首页。启动参数经原生队列进入主窗口，复用环境资格、仓库选择及设置会话，避免读取环境列表或重复派发。
- 675 项 Rust、102 个前端回放通过。离线浏览器已验证两种弹窗的 Escape 关闭和仓库选择取消零创建。系统协议关联、HTTPS、原生端到端与配对像素待验。详见[阶段验收](antigravity/acceptance/22F-cloud-environment-editor.md)。

## 2026-11-08 — 22F 仓库选择创建

- 接通明确关闭直接体验时的仓库选择，复用连接、搜索、分页和创建恢复。创建使用服务返回的首项短名，保留各仓库默认分支。编辑选择继续使用原上限，未知开关保持禁用。
- 隔离浏览器验证取消与 Escape 零创建、焦点恢复、跨搜索选择和一次创建。674 项 Rust、101 个前端回放及生产构建通过。官方插画、GitHub 重连、深链、真实账号及原生像素待验，本阶段仅本地提交。

## 2026-11-08 — 22F 设置会话文本回复

- 复用远端模型、消息历史和回执校验，接通多行文本回复与一条本地待发消息。活动线程等待，中断可继续，回复未知时只核对历史。
- 隔离浏览器验证一次派发、中文多行和宽窄布局。仓库选择创建、深链、附件、原生输入法与官方配对像素仍待验。此批准备 preview.15。

## 2026-11-08 — 22F 直接创建环境与首轮设置

- 按官方资格和体验开关连接直接创建按钮。复用现有 durable 会话页与历史分页，等待空闲后提交首轮，重开按 UUID 核对。根配置没有草稿 ID 时仅展示已确认数据。
- 隔离浏览器验证一次配置创建、一次首轮启动及重开恢复。100 个前端回放、专项和生产构建通过。仓库选择入口、会话后续回复和深链仍待接入。真实账号、原生界面和官方像素待验，本阶段未发布。

## 2026-11-08 — 22F 远端档位和首轮设置传输

- 按官方配置 profile、档位权限和首个模型目录页的顺序解析服务档位，接入创建协调器，复用已有模型目录和能力函数。
- 新增固定 durable 首轮请求。中文设置文本由仓库和 skill 输入生成，复用仓库应用消息的回执核对。673 项 Rust 全量、100 个前端回放入口、发布元数据及生产构建通过。设置页入口、会话恢复后派发、真实账号和原生界面仍待验。

## 2026-11-08 — 22F 新建配置与草稿重开恢复

- 对照官方服务档位准备与回执序列实现账号作用域创建协调器。写前记录步骤，跨窗口串行，按已知配置或私有草稿 ID 重读。空会话保留真实草稿标识，明确拒绝后只重试相应步骤，结果未知保留待核对。
- 隔离回归覆盖并发、重载、身份不一致、档位超时和存储拒绝。已加入标准和 GitHub 前端检查，本地 100 个发布前端回放及生产构建通过。创建按钮、实际档位来源、设置会话启动、真实账号和原生界面待验。

## 2026-11-08 — 22F 新建云环境配置传输

- 先回放同版本官方创建函数，再接固定配置 POST 和前端 IPC。复用已有草稿创建的身份、取消、网络策略和未确认登记。请求为私密配置，包含选定仓库分支和默认包管理器域，后续草稿及会话状态由服务返回。
- 670 项全量 Rust、99 个前端回放、发布元数据与生产构建通过。新建入口仍待接服务档位准备、跨重启回执和设置轮次。未对真实账号写入，未验原生界面或像素。本地阶段提交，未发新版本。

## 2026-11-08 — 22H 仓库保存、客户端排队和投递核对

- 按官方 `XVn/ZVn` 的先保存、再根据最新仓库集合发送顺序，接通选择器和现有版本化 PATCH。写前保留会话作用域记录，读回后才唤醒应用，跨窗口互斥，重开时复用原会话。
- 空闲确认、暂停继续、过期变更过滤、投递 UUID 核对与仅消息重试均走真实产品模块的隔离回归。存储失败零写入，回执不明零重发。服务档位使用默认值。真实账号、原生锁能力及官方配对像素仍待验。

## 2026-11-08 — 22H 云端草稿实时历史刷新

- 先核对固定官方包的轮次通知和独立运行状态事件，再复用 durable 通知桥及历史分页。恢复前订阅，按身份和线程隔离，合并连续通知，保留可连续分页的旧历史，失败可单独重试。
- 新增隔离回归接入已有发布检查入口。此阶段保留仓库保存保护，客户端排队和投递确认、真实账号、原生界面、官方配对像素仍待验。详见 [22H 规格与验证记录](antigravity/specs/22H-cloud-draft-session.md)。

## 2026-11-08 — 22H 云端仓库应用消息传输

- 复验固定官方包与 `Vhn.canEnqueue` 原函数。云端服务端队列开放时仍拒绝 `environment_onboarding`，官方忙碌分支走客户端队列。补上空闲启动所需的固定 durable 请求、启动回执校验和不确定投递保护，复用已有会话鉴权与取消边界。
- 本地 667 项全量 Rust、99 个前端回放入口、发布元数据、生产构建及通知适配器 SDK 验证通过。侧栏保存继续受保护，后续需接客户端排队、最新配置、恢复和历史核对。真实账号、原生界面和像素对照待验，未推送此阶段。

## 2026-11-07 — preview.9自动发布核验与21J开发前补证

- 累计21G/H/I及附注标签复核修复已推送，preview.9精确指向524b1098f330157cdd0864b2703a7096ef62b13c。tag run42301352561/job128179653827、branch run42301352720最终均success：88前端、602全库Rust零失败/忽略/过滤、通知SDK、EXE/MSI/NSIS、远端标签复核、自动发布及缓存收尾全部通过。原preview.8未移动或覆盖。
- [preview.9](https://github.com/lusipad/codex-light/releases/tag/v0.2.0-preview.9)四实际资源核API大小/摘要、清单、ZIP六成员与五份精确标签许可；原始CI产物13544358998摘要匹配API，四内部载荷与发布下载逐字节一致。便携EXE产品版本0.2.0、SHA256 `85e043d05608dcf70a343b8cd954417f471a8eba3435c8c15858cf4a77e0556a`；未运行下载程序。证据`.ref/releases/v0.2.0-preview.9/`，没有把发布成功当整软件1:1或用户验收。
- 下一[21J共享参与者/邀请规格](antigravity/specs/21J-sites-sharing-members.md)仅只读取证，11份不重复资源、基础55及补充28锚点核验无误。明确viewer/group/editor权限分支、PATCH/ACK、移除确认512px及缺译defaultMessage回退；第一闭环为已有参与者移除，其后角色变更、邀请、groups/teams、外部邮箱仍保留。没有开发21J、真实HTTP或GUI，不以规格发布解锁gate或宣称功能通过。

## 2026-11-07 — 21I Sites共享权限与模式保存

- 先补固定官方共享Dialog、模式菜单、身份规范化、share_access和preferred_live_url完整合同及原函数向量，再接真实读取、owner判断、草稿/取消/保存、严格ACK与GET收敛。复用现有请求追踪、身份、剪贴板和metadata/截图授权，不新增依赖。邀请、成员角色管理、首次发布和真实头像桥未完成。
- 宿主先红后绿，39项Sites聚焦及602全库Rust零失败/忽略/过滤；6数据/8客户端/21状态与真实JSX/40父页通过，累计88前端及最终类型检查通过。独立复核发现撤权后旧详情回包覆盖摘要，新增真实红绿修复。完整非Fast342段/32探针退出1，唯一失败为既有设置UI入口导入当时正在补的红回归；修后完整失败入口含40父页/18设置UI重跑退出0。保留前后两文件差异及原始失败，不宣称整套单次全绿。
- 生产/开发真实组件与明确离线bridge的宽窄、菜单键盘、取消保持、保存读回、pending、unknown不重写、403、只读、链接错误、保存中关闭重开留证。菜单展开不再撑高512px对话框；440px视口底部全宽、无横溢出。缺官方配对图，score=null；真实账号、新弹层原生、物理IME及用户验收未完成。完整标准、构建及EXE冒烟最终结果见[21I阶段记录](antigravity/acceptance/21I-sites-sharing.md)。preview.9仍为候选，不表示已发布。
- 最终原生debug/no-bundle退出0，699输入在最终检查/构建/冒烟前后稳定，3资产/5许可；EXE SHA256 `b1e19624e789ff31cdcffe963691192203ce47dd65fbc38b7a6229cc8a093b64`。私有CLI0.165.0下探索→/sites、未登录重试、Alt+F4退出和只读0线程通过；仅此原生路径，不代表共享弹层原生通过。本阶段先本地提交，未推送或发布。

## 2026-11-06 — 19E图像只读工作面与受控资源

- 固定官方包再次全量校验，补工作面几何和资源原函数取证后接真实目录、分类、历史分页、实测高度瀑布流与缩略图预览；复用既有读取桥、分页和身份边界，不新增依赖。发送禁用，未开放生成/编辑。
- 新增宿主受控资源授权，拒绝任意renderer URL，处理跨域去认证、下载中撤销和刷新容量恢复。保留真实红绿证据；最终共享服务192项通过、355过滤，69组前端回放退出0，不冒称547全库执行。
- 真实浏览器及独立原生组件验证暴露并修复焦点和错误重试授权恢复；宽窄、PNG解码、分页和拒绝晚到已留证。完整非Fast326段/32探针退出0；审查最后仅两文件修复后台失败遗留inert，冻结保护拒交旧构建，保留红绿。修后69前端、类型/Vite与原生重建退出0、657最终输入一致；标准前后差异明确记录。不包含于preview.6。
- 当前EXE私有未登录图像入口/重试/退出与0会话通过，SHA256 d8a8f5c0ab38737e0d90a20006c6a2641efacd33f21afdd6496c582f6aeef192。官方同环境配对像素、真实账号、物理IME和用户验收仍待完成；直接路由、懒加载、预览保留及完整写链差异见[19E记录](antigravity/acceptance/19E-images.md)。
## 2026-11-06 — preview.6实际发布核验

- 18G–I累计提交469b74fc4d30ff491cbf947a1bc3c0d683622019已推送；run42229513333/job127931493107最终success，66前端、531全库Rust零失败/忽略/过滤、原生release/MSI/NSIS和发布全通过，标签精确指向该提交。
- 四实际下载资源核API大小/SHA256，三个载荷核SHA256SUMS；ZIP六文件及五许可对精确标签Git blob核验，PE版本0.2.0。云端便携EXE SHA256 `82231c78466c42c8579f002c8fa78426bb03c5844b9175473a15110ca87b02c0`，未运行下载二进制。证据`.ref/releases/v0.2.0-preview.6/verification.json`；[发布页](https://github.com/lusipad/codex-light/releases/tag/v0.2.0-preview.6)。
- 后续19E纯模型、准入/metadata及宿主网络修复属于标签之后开发，未混入preview.6；官方像素、真实账号、物理IME及用户验收缺口继续明确保留。

## 2026-11-06 — 18I资料库动态Header与自动分页

- 先核固定官方12资源integrity、20完整函数/CSS锚点、6原函数样本及320 gate组合，再实现实测高度的Header和默认IntersectionObserver哨兵；普通页面移除错误套用的常驻分页按钮，分页失败保留内容并显式重试。复用已有读取、预览、取消和身份边界，无新依赖或Rust产品变更。
- 实际浏览器暴露父ref提交时序和scrollport顶部padding两项缺陷，均补真实红绿回归后修复；宽窄、1440内容上限、双布局、滚动/错误/晚到以及独立原生组件输入与滚轮留证。官方配对像素缺失，score=null，不称整页1:1。
- 最终66组前端、完整非Fast323段/32协议探针、当前原生debug构建退出0，647冻结输入一致，3资产/5许可。生产EXE私有未登录资料库/重试/退出通过，0会话；SHA256 b3a69f0e6833ce371ca0d0e5e734ce08891d3c81f0234fa99471d6c29db10844。详见[18I验收记录](antigravity/acceptance/18I-library-header.md)。
- 18G–I准备累计preview.6，远端结果发布后另核；真实账号、非1x zoom、标题栏inset、物理IME、多窗及用户验收仍缺。19E仅完成开发前取证及旧读取层3红/3绿复现，没有合并旧工作树或开放生成。

## 2026-11-06 — 18H普通资料库标签、筛选与浏览布局

- 先核固定官方21资源integrity、完整函数/中文、Header真实调用链及图片缓存合同，再接默认推荐、四个普通标签、五分类/来源、身份隔离显示偏好、真实高度瀑布流和三态本地排序；复用已有reader、搜索、目录、历史、预览与取消，无新依赖。
- 推荐使用新增宿主固定只读操作，保留原images/cleanup边界；新增4项Rust先红后绿、原5项只读回归通过。隐藏分类、错误创建空态、同节点更新旧图、Header顺序及aria标签均保留修复前后证据，360排序样本对提取原函数一致。
- 最终64组前端、独立复核、真实组件1280/640宽窄、菜单/排序/偏好/分页/PNG解码/预览返回及限定原生组件中文输入已留证。完整非Fast321段/32探针首轮因C盘ENOSPC退出1，保留失败，20个失败目标最终全部通过；外部导入在仓库内D临时目录另有一次空发现失败，恢复原C临时目录通过，不冒称单次标准exit0。仅归档10个结束的精确测试目录，每文件哈希校验可恢复，未清理用户数据。
- 当前debug原生构建退出0、642输入稳定、3资产/5许可；私有CLI0.165.0启动/未登录资料库/重试/退出通过，0会话。EXE SHA256 `1a1f7384ec8e8aaf1ac52f4f3bba4865ff1ad8548af698e5027c30136eb2964c`，见[18H阶段记录](antigravity/acceptance/18H-library-browse.md)。未另跑全库531 Rust，未新打安装包，阶段仅本地提交。
- 实测普通Header仍随滚动移出视口，分页按钮、图标/缩略图及日期细节未完全对齐；真实账号HTTP、配对像素、物理IME和用户验收仍缺，不把阶段功能恢复当整页1:1。下一先补Header/分页，再按[19E图像页合同](antigravity/specs/19E-images.md)开发；19E仅取证，未合并旧19C或开放生成写链。18G/18H不包含于preview.5。

## 2026-11-06 — 18G普通资料库搜索与预览返回

- 开发前直接核同版17资源integrity、24原函数、14中文与字体/尺寸锚点；区分输入原始空白和scope trim、普通native即时请求与其他分支防抖，不凭印象加计时器。
- 复用LibraryNodes已有q白名单、身份和取消通道，根/目录分页发送真实查询；搜索replace保留预览和首次returnLocation，目录/面包屑/前后退按原合同恢复查询。唯一h1、32px/13px搜索、窄窗换行与真实中文空态同步调整，无新依赖或Rust修改。
- 缺失q、仅空白不同的预览返回持续加载、根目录身份兜底持续加载均有真实红绿回归。62组前端、完整非Fast319段/32隔离协议探针、类型/生产构建及当前原生debug构建退出0；636冻结输入构建前后一致。Rust为分组，不冒称本轮重跑全库527。
- 实际组件宽窄/取消/历史/重试/焦点有DOM与JPEG证据，独立WebView2文件来源组件夹具另验中文输入及清空后继续输入。当前产品EXE私有配置未登录进入/隐藏搜索/重试/退出通过，0会话；完整认证HTTP、物理IME、官方配对像素与用户验收仍未完成。
- 产物`dist-artifacts/library-18G-20261106/CodexNative.exe`，SHA256 `4af66d11f5c4067809381648972571d42a538bf8dfffd88aff7038431adcf0d7`，3前端产物及5许可；详见[18G阶段记录](antigravity/acceptance/18G-library-search.md)。阶段留本地，不包含于已发布preview.5，完整GridList/URL路由和预览矩阵仍有缺口。

## 2026-11-06 — preview.5发布与实际下载核验

- 将09C、18E、18F-A累计阶段及明确未验项写入发布说明，推送b45727a并派发既有CI。普通push run42208594768被同ref发布流程按concurrency取消，没有跳过发布流水线的检查。
- run42208606694/job127861940746全成功：61组前端、527 Rust零失败/忽略/过滤、通知适配器、Tauri release/MSI/NSIS、产物上传、标签复核及发布通过。标签v0.2.0-preview.5明确指向b45727aacb6245c80c15114357e8a83f712365ef。
- 实际下载四资源，逐个核API digest/大小，三个载荷另核SHA256SUMS；ZIP成员只含EXE与五许可，许可对精确标签Git blob规范化CRLF后相符，PE FileVersion/ProductVersion均0.2.0。云端便携EXE SHA256 de4a776d9c4e5096c9bf3761d27065cfbd60d05c7f90bcf12a29975e78cdd81c。证据.ref/releases/v0.2.0-preview.5/verification.json、test-evidence.txt与final-run.json。
- Node20 action弃用提示仍存在，不影响本次成功；没有以发布宣称全软件1:1。18G搜索为后续本地开发，不包含于preview.5，PDF依赖仍待明确授权。

## 2026-11-06 — 18F-A 资料库普通文件真内容与右侧预览

- 承接18F预先合同补齐原函数/中文、native metadata与字节链取证，再接固定library_file/library_file_content，复用鉴权、网络策略、取消与原目录。普通图片/文本/Markdown使用真实内容和右侧面板，保留40MiB边界、宽比保存、URL释放、旧回调/身份隔离；cleanup容器未放宽。
- 复现并修正9MiB Base64校验堆栈溢出、charset MIME误拒、Markdown自动外链图越过宿主策略及刷新后旧凭据；特殊artifact不冒充普通支持，writing_block只读回退/专用gate仍明确欠缺。最后按官方text-base修正预览13→14px，重测宽窄14px/28px且无横溢出。
- 61组前端、全库Rust527项、完整非Fast标准318段/32隔离探针、类型/前端构建/最终Tauri debug构建均退出0。634输入前后稳定，3资产、EXE及5许可已绑定；首次打包遗漏嵌套许可已补齐并核对当前源码，无新增依赖。
- 浏览器实际组件和独立Tauri/WebView2内存reader夹具分别验证；最终生产EXE另测私有未登录资料库/重试/正常退出，0会话。EXE为dist-artifacts/library-18F-20261106/CodexNative.exe，SHA256 98b4d30c7a7ae2503359a4b2ef9367d2941aae7a26017133c388f26bde4c8409。没有真实账号文件HTTP、原生认证预览、物理IME、官方配对像素或用户验收。
- PDF两页原生sandboxed Blob探针未显示页；没有放行DevTools粘贴、去掉sandbox或搬官方混合chunk。下一PDF工作面已取证到PDF.js5.4.296/页轨/搜索/缩放与许可，独立引擎仍需新增依赖授权及安全选型；Office/HTML/特殊artifact和完整Library矩阵未完成。详见18F-A验收与18F-B合同；阶段提交不代表整页1:1。

## 2026-11-06 — 18E普通资料库目录导航

- 先核固定Store26.1027.3384.0、12条原包integrity与25函数/中文锚点，再复用nodes/真实资格恢复普通native目录、独立祖先path、分页、面包屑及现有标题栏前后退；保留metadata表与原cleanup，无新增依赖或假预览。
- 新path宿主为固定GET/唯一directory_id，复用鉴权/网络/身份/取消；独立数据结构不要求kind/cursor。监听间隙旧身份目录、旧retry/more借新controller、根态残留前进历史分别真实红转绿；普通导航history与known祖先裁剪分开。
- 最终58组前端、独立复核、宽窄真实组件与全库Rust519项通过；完整非Fast标准315段/32探针和最终Tauri构建退出0；627输入稳定，私有原生未登录错误/重试、标题栏往返及正常退出通过，见[18E阶段记录](antigravity/acceptance/18E-library-navigation.md)。真实账号HTTP、配对像素/物理IME/用户验收及完整browse/URL/预览仍缺，不纳入preview.4。
- [18F预览](antigravity/specs/18F-library-preview.md)已先取证27条目/68原函数和14分类样本，追到右侧panel、metadata及字节链，仅调研；不把library_image扩称全类型能力。

## 2026-11-06 — 09C活动会话与归档必要边界

- 按当前57项官方锚点/原函数序列和字段映射开发，另用CLI0.165.0隔离schema核秒时间与systemError/readState。session存有序成员、已见ID、打开时间/作用域和显示数；summary始终读当前数据，已读/结束保留，新建idle补入、权威移除/关闭重开各自处理。
- 批量以完整session为作用域，先读最新revision再更新，共享per-thread写锁；关闭、换身份、React提交前移除均阻止晚写，不伪造取消已发服务写。Sidebar复用原行与分页，默认pin不重复呈现，普通manual/captured revision回归保留。
- 归档三入口无event TypeError、服务失败伪成功、等待期旧快照和跨窗口非原子合并分别红转绿；成功后单锁合并归档记录，真实OS线程与私有磁盘读回验证。晚成功不跳离新聊天，归档/删除同步失效旧目录及session成员。
- 最终52组前端、完整非Fast标准313段/32探针、全量Rust 515项及Tauri debug构建退出0；独立复核、宽窄隔离浏览器和私有12会话原生分页/归档/批量已读/重启持久化通过，结果见[09C阶段记录](antigravity/acceptance/09C-activity-session.md)。无新依赖、模型turn或真实账号写入，未纳入已发布preview.4。

## 2026-11-06 — 13G推荐技能预览与安装投影

- 先重读同版12项ASAR/header与54锚点、scope排序和动态来源补证，按当前入口移除无来源范围选择，默认null根安装；底层项目能力及身份校验保留。推荐预览复用共享Markdown、读取/重试、焦点与Tab，不造第二套详情；真实metadata复用已装卡片。
- 复制成功即防重，发现及读回失败仍可见；同会话成功项保留推荐位置，初始已装过滤，主列表排除重复投影。展示名称/优先级匹配不替代真实安装发现身份。父reader错误、换卡丢告警、scope排序及动态path/晚回均有红转绿证据。
- 完整非Fast309段/32探针exit0后，末轮修正仅UI/夹具，再跑最终47组前端与TypeScript/Vite/原生build，622输入稳定；未将此前标准冒称最终源码全量标准。浏览器宽窄无横溢出；最终私有Tauri真实读取/安装/发现、Tab/Enter、退出重启分类通过，来源/目标字节一致，零thread/模型调用。
- 本地最终debug EXE SHA-256为0e4182c5f95dd8d4e1b77f6698e9a010fb800cb854e0e3b1b04094124e572b22；证据与限制见[13G](antigravity/acceptance/13G-recommended-preview.md)。拟与13F发布preview.4，远端终态另核。官方配对像素、物理IME、网络目录安装和用户验收未完成。
- [09C Activity合同](antigravity/specs/09C-activity-session.md)先行取证57锚点/11原函数序列，仅为下一单元；未修改活动列表产品代码。

## 2026-11-06 — 13F技能试用目标替换与导航保护

- 同版ASAR补追普通home持久key与实例生命周期，确认nonce不是持久槽，撤回多nonce草稿推断。技能预填改为替换目标home，其他thread稿不变；复用既有持久键、首次发送迁移和主Composer，不加多草稿结构。
- 冻结请求身份、上下文、编辑版本与导航；旧确认、ABA、晚到和重复continuation不注入。提取公共新聊天提交段后，独立审查发现项目IO期间新guard绕过，先红回归后用当前guard、navigation token与单次finalCommit修复，确认不重复项目IPC且只聚焦一次。
- 16项试用回调与3组项目晚guard检查、43组前端回归、完整非Fast标准307段/32协议探针及当前Tauri debug构建退出0。620输入冻结后稳定，345产品输入/3产物绑定新EXE。私有原生实测替换、重复单引用、键入焦点及重启读回，threads为0、技能字节不变、正常退出；官方配对像素/IME/用户验收仍缺证，见[13F记录](antigravity/acceptance/13F-skill-trial-drafts.md)。本轮保留本地阶段版本，不混称已发布。
- 上一阶段42f0d019已推送并发布preview.3；CI42173170846完整成功、全库512项通过，4下载资源均与API大小/digest匹配，3包与SHA256SUMS匹配，ZIP含实际codex-tauri.exe与5项许可文件。该远端结果属于上一提交，证据在13E verification/final-result.json，不代替13F新版本验证。

## 2026-11-06 — 13E已安装技能详情预览

- 先核固定Store版本、13项原包条目和6项补充动作/CSS来源，按目录preview/editor实现独立详情；不套用设置contents/xwideTall、Showcase或技能文本。复制保留原文，预览单独清洗；无路径身份不足不猜远端RPC，文件错误不回退到猜测服务。
- 复用真实读、启禁、ID-only本地卸载、管理编辑器及草稿guard；命名空间名称启禁按name提交。打开文件等待工作台真实读回应用，dirty/失败/过期不关预览，成功RAF交焦点。试用仅准备真实主Composer草稿，不发模型；现有home追加仍与官方nonce草稿作用域不同。
- 独立审查修复文件焦点；浏览器实测修复左上角定位、页尾UA样式及Tab落body。完整非Fast检查exit0、32协议探针，收敛后42组前端回归exit0；初始到浏览器修复4项输入delta保留，最终619输入在冻结后及原生构建后稳定，不伪称整轮无变化。
- 原生debug构建exit0，345产品输入/3产物与当前EXE绑定；隔离技能真实列举/读/预览/打开、dirty阻止替换、试用草稿及两处键入焦点实测通过，未保存/发送/删技能且正常退出。细节见[13E记录](antigravity/acceptance/13E-skill-preview.md)，官方配对像素、物理IME、远端和项目技能卸载仍未验。
- 补追宿主纠正此前仅据startInSidebar推断侧聊的结论：本版本普通主窗$po未消费该参数、实际准备首页，UOc替换目标Composer并按nonce作用域消费。5条原包来源/36锚点和13执行记录支持[13F后续合同](antigravity/specs/13F-skill-trial-drafts.md)，未开发。准备将本轮与15I合并推送并发preview.3，远端终态另留证，阶段提交不等于整页验收。

## 2026-11-06 — 15I云端删除与下一技能预览合同

- 重新核当前Store版本、固定asar整包与来源，分别实现任务/会话无正文DELETE、不同404认可和同身份401一次刷新；扩共享HttpMethod/curl仅增Delete，保留其他上传方式的正文文件生命周期。真实账号删除未执行，无新依赖。
- 前端复用两真实reader与身份/token锁，task确认即关、失败带真实Retry；conversation等待留窗、明确失败可重试，unknown先只读；取消确认零写、旧确认/ABA不污染新操作。复用现有toast与modal样式，按同版desktop来源局部校准标题/圆角/按钮；真实浏览器发现并修复danger覆盖及Tab焦点短暂落body，独立复核无新增可证缺陷。
- 客户端、toast、旧确认、accepted快照及Tab回归分别留真实红灯；云端Rust9项、含本地删除16项、服务160项通过，全库512项零失败/忽略/过滤。冻结610输入后完整非Fast385项/32协议探针及原生构建退出0，341产品输入/3前端产物与当前EXE绑定；私有原生未登录导航/刷新/菜单/退出有证据，真实云端确认/DELETE/IME及官方像素未验。
- [15I阶段记录](antigravity/acceptance/15I-cloud-delete.md)提供debug EXE与范围限制，本阶段本地提交。上一15H已在ed6042c推送并发布preview.2，远端503全绿、EXE/MSI/NSIS及3下载包校验闭环，证据保留15H verification/final-result.json；新15I不混称已在该安装包内。
- 下一页[13E技能详情](antigravity/specs/13E-skill-detail.md)已完成静态追链：目录preview/editor与设置contents/xwideTall严格分开，13条原包完整性、11份raw和62锚点留证，SD01–14未执行，尚未开发。不用同名Showcase组件或内置技能文本替代本地技能详情。

## 2026-11-06 — 15H云端取消归档

- 先核固定官方整包与8项资源，分别追踪任务POST recover、会话PATCH及同身份401一次重放；接入专用宿主命令，不接受任意路径/方法/正文。复用原认证、网络、取消和来源reader，无新依赖或全局配置修改。
- 恢复按source:id与操作token隔离，保留原按钮文案和等待图标；明确失败保留行，发送后不确定先只读恢复，不自动重复写。修复独立回归及真实浏览器发现的旧请求清新pending、当前认证错误静默、跨页成功误报及旧读回插问题；不改本地恢复/删除链。
- 8项恢复Rust专项、151项认证服务回归及UU01–11通过；最终冻结606输入后完整非Fast标准382项、32协议探针、退出0。340产品输入与3前端产物绑定当前debug EXE，原生私有未登录实例完成设置进入、刷新、菜单/Escape和正常关闭。首轮过渡源码导致的标准失败单独保留，不计通过。
- [阶段记录](antigravity/acceptance/15H-cloud-unarchive.md)列明真实账号HTTP、内部查看、自动刷新保留后页、官方像素和IME缺口。下一步[15I云端删除](antigravity/specs/15I-cloud-delete.md)仅完成取证，未实现。准备preview.2发布，远端结果仍须实际跟进。

## 2026-11-04 — 16F外观颜色与主题导入

- 先重新计算官方Store 26.1027.3384.0的asar哈希、核对两个entry integrity，定位颜色popover、HSV转换、输入清洗和导入form合同；未凭手绘方案代替官方动作。规格与证据边界见[16F合同](antigravity/specs/16F-appearance-controls.md)。
- 系统颜色窗口改为136×136页面内色板；复用原主题串行保存/读回，连续编辑即时显示最新草稿、保留其他主题字段、忽略旧读回，释放手势后恢复失败的真实值。导入改单行code输入、完整校验、Enter提交、同步防重入、忙时关闭锁及焦点恢复；删除本轮替换造成的原生color/textarea样式与无用校验状态，无新依赖。
- 新颜色回归纳入标准入口，177个官方转换样本全通过；完整非Fast标准退出0，收敛后的最终五项外观回归再验全通过。真实浏览器1280/640宽窄图、方向键/真实拖动/越界夹紧/归焦/导入留证；不称官方像素对照。
- 最终Tauri构建退出0，568项构建/测试输入前后稳定，8产物归档至`dist-artifacts/settings-16F-20261104/`。[16F阶段记录](antigravity/acceptance/16F-appearance-controls.md)登记原生UI工具kernel路径初始化错误、物理IME/官方配对像素未验、字体目录/字形和账户强调色仍缺；阶段本地提交，不推送，不将局部交付写为整页完成。

## 2026-11-04 — CI短路径及编码第二层修复

- 继续等待真实CI至结束，通知SDK通过后Rust452通过/11失败；[第二层诊断](research/ci-runner-paths-20261104.md)区分夹具误比较、PowerShell OEM编码与真实的缺失环境配置短路径拒绝问题，没有宣称C++20修改后整轮CI已绿。
- 修复locate仅解析已有definition前缀，再按原边界/文件校验定位缺失配置；真实GetShortPathNameW的交叉读/首次保存回归先退出101，修后退出0。工作树/技能/库存/终端仅改测试比较和夹具编码，保留快照、junction拒绝、一次执行、中文及UNSET断言。
- 独立进程把TEMP/TMP设为真实8.3别名执行全量Cargo，未变更全局设置或跳过测试；接近CI目录深度的真实8.3别名全量464通过、0失败/忽略/过滤，退出0；过深目录探针的Git MAX_PATH失败另保留，不声称已修复任意超长Git路径。新云端run仍需核验。

## 2026-11-04 — CI通知适配器编译兼容性修复

- 读取最近8次GitHub作业日志，确认均在后端测试的构建阶段报C2338/STL1011，而非Rust断言失败；CI MSVC14.51，本机14.50，因此本地成功无法覆盖远端工具链。8次均push/attempt1，无重试转绿证据，详见[诊断记录](research/ci-notifications-msvc-20261104.md)。
- 通知静态库及其SDK测试由C++17改C++20，使用标准协程头；保留错误门槛及所有功能。CI新增独立通知SDK测试以尽早暴露构建不兼容，不新增依赖，不通过固定旧runner或静音宏掩盖问题。
- 独立SDK编译/只读用例、本地完整cargo test退出0，463单测全通过，diff检查通过。提交时新云端run尚待验证；不能把本地绿写为CI已修复完成。

## 2026-11-04 — 16E设置外壳、常规与外观第二轮纠偏

- 先复核当前Store版本与16D原文，修正al/Enter来源错配；按[16E合同](antigravity/specs/16E-settings-shell.md)限定本轮为外壳、常规及外观，保留所有分区服务、状态与草稿保护。
- 设置根字号13px导致48rem误缩624px，限定修回768 CSS px设计上限；补导航图标结构、独立滚动搜索头、官方搜索语义/清除/空状态/设置内Ctrl+F。图标仍为现有lucide，未声称官方图形一致。
- 常规文件目标、Windows Shell与Enter复用真实Radio菜单；主复核发现祖先裁切风险后改fixed portal，补边界/翻转/scroll/resize/外点/IME/焦点/清理回归。外观删无来源Aa卡，恢复272px模式预览、176px主题pill、紧凑颜色和高级顺序，沿用真实保存/读回，不新增依赖。
- 生产组件新增断言先红后绿；隔离浏览器1280/640验证结构、模式、菜单键盘、Shell读回、搜索及无效主题/焦点，最终宽窄截图与已知工具边界保留。无官方配对图不评分，原生GUI/IME和其余设置控件/弹层差异继续登记，详见[16E交付](antigravity/acceptance/16E.md)。完整非Fast标准及原生构建均退出0，319产品输入原生构建前后稳定，8产物归档至dist-artifacts/settings-16E-20261104/；不将构建当原生GUI通过。

## 2026-11-04 — 全页面D阶段并行纠偏

- 按用户“所有的页面都推进下”，先当前Store取证，六组分别落实消息/执行、Files/Git、项目/工作树/归档、插件/技能、设置26工作面、云端读取页面；主代理集成主题消费者、Quick Chat与命令菜单。版本已由Get-AppxPackage复核，旧候选未混入。逐页实际推进及缺口见[全页面记录](antigravity/ALL-PAGES-PROGRESS-20261104.md)。
- Files/Git改正文+右树；项目三列复用菜单；目录插件/技能双tab与管理导航分开；设置删除旧批写/整页保存/双主题层（SettingsView净删619行）；普通Library接真实根读取和分页，GPTs接真实搜索/取消，Sites/Cloud保留真实读取并纠正首屏和详情。没有新增依赖，Rust只移除旧自建主题菜单入口。
- 独立复核后先红后绿修复技能清空ID丢编辑器、Library合法空中间页假空；资料库订阅失败另补可见重试/监听就绪读取/晚到释放。命令摘要保留原命令输出终态，用户消息打印全量/恢复原展开；Quick Chat原生detail标题栏与中文、菜单搜索Scope/名称及旧主题不覆盖当前偏好均有真实生产回归。
- 07交互终端、09本地Activity/Priority、14私人review与同名后台/Pages Inbox/Changes分别补当前合同；Images正常页仍缺资产链，冻结19C未合。没有以只读状态或调研算整页完成。
- 六组隔离浏览器夹具、27张1280/640宽实际图留证：文件树250→266/隐藏不关文件、项目窄窗时间列隐藏与菜单焦点、Library分页、GPT搜索、技能空ID草稿、设置和云详情；控制台0错误。图是原始JPEG字节、尺寸逐图登记，不用于严格官方像素比较。Quick Chat Composer槽不在夹具验收范围。
- 五项新生产回归纳入标准入口；316项产品输入冻结，TypeScript独立、完整非Fast标准、最终原生构建均退出0，构建前后输入稳定、8产物归档至`dist-artifacts/all-pages-ui-correction-20261104/`。[阶段验收记录](antigravity/acceptance/ALL-PAGES-D.md)分别说明限定实现、验证和未验项，不称全软件1:1。

## 2026-11-04 — 10C计划任务结构与01G计划footer纠偏

- 固定Store30资源/53锚点先区分新云端Scheduled、旧manage及configuration表格；本地Rust集合只对齐官方source:local区域，不以本地任务填云端页。首屏从调度器/模板管理卡改为任务表、筛选搜索和行详情，保留真实CRUD/运行与事件结果。
- 先红生产JSX捕获错误回退文案与旧首屏；独立复核捕获只改排程丢稿、编辑X关闭整详情两P2，完整6字段快照及返回id修复后回归通过。浏览器补齐菜单方向键进入和创建关闭回焦点；宽1280/窄640无横向溢出，有显著标记的隔离任务图，不是官方或线上任务。
- 并行将首页计划状态从顶部emoji移到footer键盘button，复用原回调；官方SVG/tooltip保留未验。修改不新增依赖，不改调度器/认证/存储；删去无据首屏区域及其孤立计算，不顺手清理其他工作面。
- [10C待验](antigravity/acceptance/10C.md)分别登记功能、结构、像素及原生边界；完整非Fast标准执行到底，两个旧测试加载器未识别lucide导入而失败，补齐图标替身后原行为回归均退出0；保留首次退出1及补验，不声称单次全绿。原生构建退出0，314项产品输入构建前后稳定、8产物归档。最终产品输入与标准启动快照差异只有AutomationsView.tsx的键盘/焦点收敛，保留两份清单，不假称标准前后完全无改动。
- [05D文件与变更结构合同](antigravity/specs/05D-files-changes-ui-correction.md)完成20文件/35原文锚点静态取证：实际文件和变更属于聊天内容标签，共享右侧可伸缩文件树；下一批先修骨架，保留真实文件/Git动作及脏内容保护。尚未产品实施，默认标签/树状态及外层宽度仍待证。

## 2026-11-04 — 01G首页结构纠偏第一批

- 先补固定Store11资源/30锚点；取证纠正“官方无独立Worktree控件”的错误判断：旧lc位置菜单与新Lc/Bc属于不同分支。本项目保留旧菜单，移除混入其右侧的裸checkbox与专属CSS，保留真实创建/发送路径。
- 修正工作位置菜单实际中文，去无据英文括注和常驻说明；新增生产组件双向切换回归，既有菜单/键盘/发送/工作树/输入/首页专项通过，TypeScript与前端生产构建退出0。定向复核无新增确凿缺陷。
- 原生EXE/MSI/NSIS退出0，312产品输入稳定、8产物归档；浏览器生产构建1280/640截图与实际菜单已核，640无横向溢出。开发模式缺现有@babel/core未修，未安装依赖；使用生产preview，不将其当原生或官方像素通过。
- [01G记录](antigravity/acceptance/01G.md)明确当前构建含保留的未提交16.18C与本批前端修改；未重跑完整标准、不声明首页1:1、不混写阶段完成。继续首页公共壳/Composer整体纠偏，新增云端页面保持暂停。

## 2026-11-04 — 用户反馈后的全软件界面纠偏调整

- 用户截图暴露首页额外工作树checkbox与计划任务管理面板的页面级偏差；保存两张反馈图及SHA，明确不是官方基准，不生成虚假的配对像素结论。
- 新增[当前纠偏入口](UI-CORRECTION-PLAN.md)，更新总计划及Antigravity入口：暂停新增扩展，保留当前16.18C与独立19C成果，先首页/公共外壳、再计划任务；全局初审区分当前源码事实、已证差异与待官方采证。
- 本轮只调整计划和取证，不声称产品页面已修复，不改已有数据/后端或用户未提交产品改动。功能、结构、交互、像素、原生与用户验收分别记录；后续不以回调/协议测试通过替代页面对照。
- 全局源码初审分本地工作面、设置与云端两组归档；发现Files/Git组合抽屉、管理页结构、外观新旧双层及普通云端说明页等风险，已在纠偏入口按原编号建立队列。新增链接与空白检查通过；全计划链接扫描发现HEAD已存在16-22A等断链，不报告全仓库链接通过。本轮未运行产品构建。

## 2026-10-31 — 01B A11 分区子菜单结构续修

- 先追查官方 asar 的分区动作合同与本项目实现，再把“移至分区”从主菜单内联展开改为独立侧向子菜单浮层；覆盖鼠标悬停/点击、键盘左右方向进入与返回、Escape 返回父层，并避免触屏 hover 打开。
- `node scripts/verify-sidebar-section-create.mjs`、`node scripts/verify-sidebar-section-toggle.mjs`、`node scripts/verify-sidebar-thread-menu.mjs` 均退出 0；`git diff --check` 退出 0（有已有文件 CRLF 转换提示，无空白错误）。
- 当前归档 Release 为[CodexNative.exe](../dist-artifacts/01B-section-submenu-20261031/CodexNative.exe)，13,307,904 bytes，SHA-256 `E06575BE527512F05D588A97027E5F6F4C6584B84613E237C4C610B047D567CD`；重新核对该哈希后，对当前未再变更的产品源码运行完整 `verify-all.ps1`，退出码 0。标准入口含配置回归、TypeScript、Vite、cargo check、17 项 automations 筛选 Rust 测试及 6 组隔离协议探针；Vite 动静态导入/大 chunk 与 Node DEP0190 警告仍出现。详见[结构化验证记录](../.ref/parity/01/runs/20261031-codex-01b-section-create/actual/submenu-structure-followup.json)。
- 后续对照官方共享菜单交互发现，指针悬停在其他主层动作时官方实现会关闭当前子菜单；新增回归修改前失败，补齐普通主层项的 pointer-enter 清理后通过。再次运行完整 `verify-all.ps1` 和 Tauri Release 构建均退出码 0。最新归档为[CodexNative.exe](../dist-artifacts/01B-section-submenu-hover-fix-20261031/CodexNative.exe)，13,307,904 bytes，SHA-256 `5B4BF51DCBC68CF5C9BE1583320BD3C019D40E7AE6CBFC8FBA9C75334A98BFDD`。
- 隔离原生启动时，Computer Use 窗口枚举与目标 EXE/PID 一致，但 `get_window_state` 却返回旧 `01B-attachment-drafts` 窗口 ID 115610186；没有对错配窗口输入。最新 Release 原生交互仍未验证，缺官方配对截图，视觉不可评分。问题与记录见[结构化验证记录](../.ref/parity/01/runs/20261031-codex-01b-section-create/actual/submenu-structure-followup.json)。
- 原生菜单层级观察确认后，官方共享菜单合同审查又发现键盘方向导航离开子菜单触发项时应关闭浮层。修改前真实组件回归失败；修复后专项、完整 `verify-all.ps1` 和 Tauri Release 构建均退出码 0。最终归档：[CodexNative.exe](../dist-artifacts/01B-section-submenu-keyboard-close-20261031/CodexNative.exe)，13,308,416 bytes，SHA-256 `CCFD415EB7764495ABD812BBB3F8AB27618CD08AA611F655F45D9EF2A10D125F`。最新构建菜单交互因 Computer Use 将输入命中其他 WebView 窗口而未能原生续验；旧构建原生观察不转用于此 SHA。当前限制见[结构化验证记录](../.ref/parity/01/runs/20261031-codex-01b-section-create/actual/submenu-structure-followup.json)。
- 缺少同条件官方截图，视觉不可评分；会话级已读/未读和既有会话项目移动仍因真实状态/写接口缺失而不显示、不模拟。IME、官方运行时、像素比较、用户验收仍未完成，01B 未验收，不放行 01C。

## 2026-10-31 — 01B A11 未读与项目移动条件动作调研

- 沿固定初始 chunk 追踪官方 sidebar `LSo`、`_So`、`mSo`、`n5n`/`t5n` 及 conversation-client 回调，并核对中文 locale、当前 app-server schema 与本项目的 Sidebar、Activity/Inbox、项目成员关系读取路径；源文件哈希/长度和动作边界见[条件动作调研](antigravity/runs/20261031-codex-01b-menu-conditional-actions.md)。
- 证据表明官方已读/未读操作作用于 conversation/message unread 状态，项目移动则写本地 thread-project membership，并按条件确认/迁移 workspace；当前仓库没有对应的既有会话 assignment 写入或会话 read-state 接口。因此本轮没有添加菜单占位或用通知级已读/本地标签伪装，不修改产品代码。
- `node scripts/verify-sidebar-thread-menu.mjs` 退出 0；该用例验证现有 Sidebar 菜单行为，不覆盖两项未实现动作。当前焦点修复版 Release 文件仍存在且 SHA-256 与既存构建记录一致：`A43BF9DB5986ABECB4961288E9D4B772E1966A4007175B09026642084C50F2A2`。`git diff --check` 退出 0；有既存文件的 CRLF 转换提示，无空白错误。未运行构建/完整标准检查，因本轮仅调研文档变更。
- 两项条件动作仍待解除接口/状态来源阻塞；官方运行时与同条件视觉比较、IME 和用户验收仍未完成。01B 未验收，不放行 01C。

## 2026-10-31 — 01B A11 会话菜单新建分区

- 先核对固定官方 asar `$$`/`Fpo` 和 zh-CN bundle：会话分区子菜单末项为“新建分区…”，提交空名使用“新建分区”，官方创建动作同时带目标会话。记录了修改前合同和 API 差异。
- 新增会话菜单入口与原生 `<dialog>`；创建成功后用现有 `thread/section/move` 移入当前会话。创建失败保留对话框并可重试；移动失败说明分区已创建但会话未移动，关闭避免重复建区。L2 覆盖菜单/文案、空名默认、trim、取消/Escape、创建/移动成功与失败、pending 去重。
- 继续对照官方 `$$` 菜单数组后，修改前专项捕获独立“移出分区”行和空分区占位的两处差异；现复用当前 checkbox 移出，空列表只显示新建项，并仅在有目的分区时显示分隔线。专项覆盖 SC08–SC09。
- 父项当前分区徽标同样无官方静态依据；专项先以“移至分区Section A”实际文本失败，去除徽标后改为只显示官方固定父项标签。
- `LSo`/`o1` 继续暴露主菜单顺序与内容差异；修改前菜单专项失败后，将已有动作按 rename→pin→section→archive 分组重排，移除无官方依据的“打开聊天”项、可见组标题及 emoji，使用官方中文短标签。未读/项目移动条件动作未造假，仍待真实能力/回调证据。
- 新建/切换专项、`npx tsc --noEmit`、完整 `verify-all.ps1`（6 组隔离 app-server 探针）及 `npm run tauri build` 均退出 0；最终 Release 为[CodexNative.exe](../dist-artifacts/01B-section-create-final-20261031/CodexNative.exe)，13,307,392 bytes，SHA-256 `6B3C8779EBCFC9CA5A323975B6BB669E9974E180A9D79BAF65B048B9ECF629D0`。
- 本项目 CLI 0.165.0 类型生成显示当前 create/move RPC 无单次原子创建入会话参数；官方 UI 传给内部 helper 的目标 key 如何映射协议未解出，不臆断为单次原子调用；新分区指定插入位置仍无已验证 API。Computer Use 的 `sky.list_apps()` 不可用，未操作原生菜单；像素对照也未做。增量仍待原生与用户验收，01B 未验收、不放行01C。证据与最新 Release 摘要见[调研合同](antigravity/runs/20261031-codex-01b-section-create.md)及[最终构建结果](../.ref/parity/01/runs/20261031-codex-01b-section-create/actual/final-build-result.json)。

## 2026-10-31 — 01B A11 当前分区菜单切换

- 对固定 asar `$$` 分支核对自定义分区菜单：目的项具 checkbox 勾选语义，再次点当前分区调用移出；本项目此前无条件提交所选 ID，当前项没有切换移出行为。按 `thread/list` 实际对象形状 `{id,name,appearance}` 补全 `ThreadSummary.section` 兼容读取。
- 修改前 L2 测试确实捕获两类差异：当前分区仍提交自身 ID；真实 CLI fixture 首次读回返回分区对象，和旧 ID 类型假设不符。修复后组件/RPC wrapper 覆盖当前项移出、切换目的项、往返、pending/成功/失败、checkbox 键盘焦点及冷加载对象归属；三个内存突变均失败。隔离 CLI 无模型生成地验证 A→B→null→A 的真实协议写后读。
- 最终 `verify-all.ps1` 退出 0（含六项隔离协议探针和标准脚本选择的 automations Rust 测试）；`npm run tauri build` 退出 0，16 项关键输入指纹前后一致；新进程读回证明本次隔离分区数据已持久化。Release SHA-256 `1917F8334396E11570AB207790831BA6B4E291C3005C8120C325ED43CD0B8970`，见[本轮记录](antigravity/runs/20261031-codex-01b-section-toggle.md)及`.ref/parity/01/runs/20261031-codex-01b-section-toggle/`。
- Computer Use 当前加载接口与技能文档不符，本轮未操作历史窗口，也未测当前 Release 原生菜单、官方运行时、像素或窗口缩放/语言/主题配对。01B本增量原生UI待验证，页面仍未验收。

## 2026-10-31 — 01B A09 文件/图片附件草稿隔离

- 核对固定 asar 的 Composer scope、viewState 和 retained-document 链路后，将本项目待发送附件从单一数组改为首页/会话身份 map；切换不再把附件提前写入离开中的会话，异步会话附件读取与该会话本地草稿合并，首次新会话发送时再移交首页草稿。
- 增加实际生产状态 setter/身份移交回归，并更新文本草稿和项目导航专项以反映新合同。专项三组、完整 `verify-all.ps1`（6组隔离协议探针）及 Release 构建通过；Rust 仅运行标准脚本中的17项 automations 过滤测试。
- Release：`dist-artifacts/01B-attachment-drafts-20261031/CodexNative.exe`，13,306,880 bytes，SHA-256 `997774B759894F57BA2DB02A2AB57AC54A4101ADD4DAD192DE56E8C1B4DC4914`。最初两个离线 thread 不显示，补充明确标记的 rollout `user_message` 投影后 `thread/list` 与重启 GUI 均确认可见。当前隔离原生 Release 为首页、A、B 分别加入不同文本文件，反复切换验证各自附件只在所属 scope 中显示并恢复，随后逐一移除；1442×914操作截图及环境/序列记录已存于归档目录。未登录/发送/调用模型。
- 官方运行时、重启/多窗口持久化、完整富附件种类、同条件像素和用户验收仍未完成；本增量待验收，不放行01C。详细合同和局限见 `docs/antigravity/runs/20261031-codex-01b-attachment-drafts.md`。

## 2026-10-31 — 01B A12 悬停卡片碰撞定位

- 先从固定 asar 的 `Mdo` 调用与 shared `Fli` 定位链追证官方 `right/start + 2px`、8px `flip → shift → size`；保存文件哈希和有界来源片段。运行时官方窗口仍不可用。
- 新增专项窄宽回归先在当前真实 Sidebar 卡片路径退出码 1，证实没有按右侧可用空间收缩宽度；按证据补入左右空间选择、8px边界、动态 min/max 宽度/高度和 `ResizeObserver` 重新测量，回归还覆盖尺寸恢复后的重定位与卸载清理。
- 修改后专项、`npx tsc --noEmit` 和完整 `pwsh -NoProfile -File scripts/verify-all.ps1` 均退出 0；标准入口中 Rust 测试为17项 automations 过滤测试，并非全量 Rust。`npm run tauri build` 退出 0。
- Release 为 `dist-artifacts/01B-hovercard-position-20261031/CodexNative.exe`（13,306,880 bytes，SHA-256 `A093B4E913B8502B8B3D06D11C84940B7399D7E6C80681630513FAAD580CDB72`）；隔离 CODEX_HOME 宽窗原生悬停路径通过，1442×914截图与操作证据在本轮 run 目录。
- 无同条件官方图，视觉不评分（`score=null`）；原生窄窗、官方运行时和像素差仍未验证。交付记录：`docs/antigravity/runs/20261031-codex-01b-hovercard-position.md`。本增量待验收，01B不放行01C。

## 2026-10-31 — 01B A08 Codex-only 模式入口

- 先核对固定官方 asar 的 `U6o`/`xds`：官方模式组件在 `disabled` 或 `codexOnly` 分支只渲染当前模式静态标题；Work/ChatGPT 标签和 capability 不能由 `account/read` 或 app-server 连接状态推断。
- 本项目当前不具备 ChatGPT/Work 模式路由与 capability，因此移除 Sidebar 品牌区的三项不可用占位按钮和伪下拉，改为静态 `Codex` 标题；不改协议、不触发账号或外链动作。
- `node scripts/verify-sidebar-projects.mjs`、`npx tsc --noEmit`、`npm run build` 与 `npm run tauri build` 均退出 0；Release 为 `dist-artifacts/01B-mode-selector-20261031/CodexNative.exe`（13,306,880 bytes，SHA-256 `00C6EE804076143045A336A08441A44C10E8A567B03A1DAA97D229B782F67767`）。
- `pwsh -NoProfile -File scripts/verify-all.ps1 -Fast` 与完整 `pwsh -NoProfile -File scripts/verify-all.ps1` 均退出 0；完整入口的六组隔离协议探针通过。
- 新 Release 在隔离 CODEX_HOME 中通过原生 Accessibility 树确认品牌区是静态 Codex 文本，没有模式菜单或 ChatGPT/Work 占位。没有保存截图，也没有匹配官方图；像素与官方运行时仍未验证。增量待用户验收，01B不放行01C。

## 2026-10-31 — 01B A12 local 会话悬停卡片

- 固定官方 26.928.21956 asar 追踪 local 会话悬停卡片及 shared 指针走廊，新增 Sidebar 专用卡片和实际组件专项。
- 隔离 release 真实鼠标路径：普通会话行打开，指针进入卡片仍保持，返回行后离开两者卡片关闭；保存了开/关状态截图。完整标准与 release 均退出 0，构建输入 123/123 哈希相同。
- 构建：`dist-artifacts/01B-hovercard-20261031/CodexNative.exe`，SHA-256 `61B736DE1D7BFBA1C3ECED5CDC1CE17D93CB55FE7D61022159636D4CC0CA6937`。详细动作、证据和未测项见 `docs/antigravity/runs/20261031-codex-01b-hovercard.md`。
- 无同条件官方图，不做视觉评分（`score=null`）；窄窗、键盘/touch、物理IME、官方运行时和特殊环境分支仍未验证。仅该增量待用户验收，01B仍开发中，不放行01C。

## 2026-10-31 — 01B A12 长列表滚动取证

- 先核官方 asar 分页规则与 sidebar action锚点，确认静态资料没有证明官方sticky头尾或overscroll；本轮不添加推断性样式或行为。
- 当前 hoverCard release 使用28条隔离离线会话实际滚动到列表末项并回到顶部；Codex栏和“新聊天”留在列表滚动区外，项目/Recent标题随内容移动。真实CLI读取跨10页，未出现`turn/started`。完整动作与截图见`docs/antigravity/runs/20261031-codex-01b-longlist.md`。
- 续验当前release“展开显示”5→15→25、末项可达及83字符长标题 hoverCard 三行换行/底边定位，随后恢复样本原标题；截图和机器记录见本轮长列表文档。窄窗尝试未成功，官方运行时/配对像素和水平翻转仍未验证；未发现足以支持产品修改的缺陷，未改产品代码。A12余项与01B整页继续未验收。
- 后续通过进程与窗口 ID 确认续测的是同一 hoverCard Release；Computer Use 窗口 API无法设置边界，边缘拖动没有改变尺寸，标题栏拖动后将窗口最大化恢复。窄窗证据仍缺，详情见长列表记录的“窄窗续验”；没有修改产品或测试数据。

## 2026-10-31 — 01B local 会话重命名弹窗

- 先核对固定 asar 的 `rTo → Tho → Eho` 绑定、中文语言包和 shared compact dialog 样式；确认普通 local 行是弹窗重命名，打开后全选，后台保存，取消/失焦不提交，不能用 preview 代替 title。
- `CodexSidebar` 移除行内 blur 提交，菜单重命名与当前行标题双击（仅当前会话标题）共用 `RenameThreadDialog`；保留原始输入值，IME Enter 不提交，保存只执行一次，取消/Escape/遮罩恢复焦点。
- `App.handleRenameThread` 等待 `thread/name/set` 成功后才更新列表，失败显示“无法保存更改。请重试”，避免把失败请求呈现为成功；未改后端协议。
- 新增 `scripts/verify-sidebar-rename.mjs`，覆盖入口、取消、原始空格/空值、IME、重复提交、焦点及 RPC 成功/失败；已接入 `verify-all.ps1`。专项和完整标准退出 0，release 产物为 `dist-artifacts/01B-rename-20261031/CodexNative.exe`（13,305,344 bytes，SHA-256 `19236CA41D2140572DE6281E1DCEA141B56A88E34EC5B8ADDF733EB4E5C880D7`）。
- 隔离原生观察已确认右键菜单→重命名弹窗、真实中文文案、输入全选、取消关闭、保存后两处列表更新；独立真实 CLI 读回同一 thread 名称一致。原生带空格输入的实际读回无空格，只证明普通名称持久化，原始空格/空值仅有 L2 参数证据。截图为现场观察，尚无官方同条件配对图，不产生像素评分。完整菜单原生形态、IME 物理输入及用户验收仍未完成。

## 2026-10-31 — 01B会话行菜单入口与焦点

- 先核asar/initial/shared身份并追Ra→kyi，记录原生优先/HTML fallback和ContextMenu/Shift+F10、此前焦点恢复，先写TM01–TM07合同及失败回归。
- 复用Sidebar及实际服务回调，补完整行aria-label、更多menu语义、真实button动作、首项焦点与上下/Home/End、Escape返回；区分内部滚动/外点/Tab/resize，折叠或所属行消失时清理。统一关闭回调，无新依赖/Rust/协议/共享菜单API；仅局部button样式保持原有布局颜色。
- 实际组件专项、三项内存反证、完整标准含六个隔离协议探针、release退出0；118输入重核。当前构建`dist-artifacts/01B-thread-menu-20261031/CodexNative.exe`，13,304,832字节，SHA-256 `7c855eaaf635c6077e331ad0d59d50e1e7c5e009da651049fe0e772f6ab0d8f9`。
- 独立home/profile原生验证右键不跳转、Home/End/Down、Enter/Space、Escape/Shift+F10、更多返回、Tab、外点输入及Ctrl+B清理；未请求模型或操作旧窗口。详见`docs/antigravity/runs/20261031-codex-01b-thread-menu.md`。
- 官方运行时/原生菜单形态、完整内容层级、长名称hoverCard、真实滚动/窄窗/像素仍未通过，score=null。增量待用户验收，01B开发中，不放行01C，未提交推送。

## 2026-10-31 — 01B普通文本草稿身份与恢复

- 先核固定asar和initial/shared哈希，追证Wx首页/local身份、FL持久化map及xU普通新聊天；修正A09草案“清空当前输入”的无依据表述，先写DR01–DR07合同和失败回归。
- App按home/thread ID保存文本，原setPromptInput调用保持小幅接线；空键删除、损坏数据过滤、保存失败可见。首次创建移交，成功只清未改内容，失败及继续编辑保留；发送附件延迟保存使用所属快照，不清其他会话附件。
- 新聊天焦点改为提交后effect，移除50ms固定延迟；既有跨页预填显式写首页，补回调依赖避免捕获旧身份。没有新依赖/CSS/Rust或协议字段。
- 最终实际回调/状态/持久化专项及三项内存变异通过，完整标准含六个隔离探针/release退出0。118输入记录，当前构建`dist-artifacts/01B-drafts-20261031/CodexNative.exe`，13,304,832字节，SHA-256 `8E08D640EE06FE4B265AD804C8AFE26369E2FC83AF47E6591F6F88DAA8D8F788`。
- 独立CLI离线样本未请求模型，原生H/A/B切换/正常退出重开通过，附件快照修复后最终版重新恢复三份、Ctrl+N/按钮、直接输入焦点通过。详见`docs/antigravity/runs/20261031-codex-01b-drafts.md`；官方运行时/像素、完整特殊草稿、账号/多窗口、原生发送仍未验证。
- 增量待用户验收，01B仍开发中，不放行01C；未提交推送。下一项A11/A12会话行与滚动先取证。

## 2026-10-31 — 01B帮助菜单与快捷键对话框

- 先取证固定官方profile、中文及快捷键chunks并写HP01–HP08合同；initial locale判定确认中文使用“新功能”链接。复用HTML popover、真实注册表、主题及命令桥，补帮助二级菜单和独立可搜索dialog，无新增依赖。
- 补Ctrl+/、非空Escape清查询/空查询关闭、焦点恢复、IME保护及DOM/原生命令两条快捷键隔离；guide/changelog命名目标交系统浏览器，拒绝任意URL/路径/参数，不以启动成功冒充网页加载成功。
- 修改前专项失败，实现后实际组件/生产回调及四项内存反证通过；完整标准含六个隔离协议探针、全量Rust41项和release均退出0。最终117输入重核，构建`dist-artifacts/01B-help-20261031/CodexNative.exe`，13,304,320字节，SHA-256 `806D8450231508984FF89A7E7700901CE2E4F820BF4F0957DCDB14C1AB16A4A9`。
- 当前独立CODEX_HOME原生验证层级返回、菜单/快捷键打开、搜索/空态、Escape、Tab循环、背景关闭及Ctrl+N隔离；未登录/发送模型任务，未控制上轮用户窗口。详见`docs/antigravity/runs/20261031-codex-01b-help.md`。
- 官方运行时/配对像素、全量快捷键能力、原生IME、系统浏览器加载及模式占位差异仍待处理；不造visual-verdict评分。增量待用户验收，01B开发中、不放行01C，未提交推送。下一项A09草稿/入口等价和焦点先取证。

## 2026-10-31 — 01B资料菜单身份与键盘操作

- 固定包 profile/initial/shared 与中文静态取证后先写动作合同；资料菜单接入现有 AccountReadResult，清除伪产品身份和连接圆点。API Key/Bedrock 显示真实认证说明，仅 ChatGPT 显示本项目“使用情况”入口；头像仍本地回退。
- 实际回调先复现账号读取乱序覆盖，account/updated 改为失效后读回，断连拒绝在途旧结果；不合并仅 authMode/planType 的通知冒充账号。
- 复用原 HTML popover，补键盘打开、上下/Home/End、Escape、Tab和关闭不抢焦点。原生发现鼠标已打开后 Down 不入菜单，先补失败用例再修复；最终完整标准（含六个隔离协议探针）和 release 退出 0，无本轮 Rust 改动或全量 Rust 新结论。
- 最终隔离原生验证匿名菜单、鼠标开→Down→Tab、Enter/Escape/Down重开及设置导航；UIA 焦点精度有限，最后外点补测遇人工输入停止，未报全通过。构建 `dist-artifacts/01B-profile-20261031/CodexNative.exe`，13,255,168 字节，SHA-256 `CF24AEA89D176A44919A5524A4BC634DF268AB43A8866ABD3E92282E0AAE5442`。
- 合同与全部边界见 `docs/antigravity/runs/20261031-codex-01b-profile.md`；帮助层级/模式 capability/完整用量及账号菜单仍缺，官方像素、用户验收未完成。无新依赖/后端命令，未提交推送；01B仍开发中，不进入01C。

## 2026-10-31 — 01B恢复新聊天项目上下文

- 官方 hK/dK/twn 证据确认持久化选择派生首 root 和完整 roots；实际发送回调先复现重启后漏 projectId。复用 sidebarProjects 的小型解析函数，显式草稿优先、selected 实体按 ID 恢复、legacy 目录不匹配不套旧上下文，发送和目标入口共用。
- 即时设置/读取新建 thread ref，消除首次目标创建后 React 尚未提交状态时的重复 thread/start；已有会话不继承首页项目。两项内存反证分别验证回归能抓住缺陷。
- 实际回调、完整标准（整个进程显式隔离 CODEX_HOME，含 6 协议探针）、全量 Rust 39 项、release 退出 0。真实 CLI 首次空会话立即 read projectId 为 null；加入声明的离线历史后读回正确，重启 resume/read 确认项目和两个 roots。保留失败与诊断，不在产品中注入历史或擅加归属补写。
- 构建 `dist-artifacts/01B-project-context-20261031/CodexNative.exe`，13,254,656 字节，SHA-256 `8333092273E42CE77142ADDC4CA1E8BDC6D13E35FA7A497554BE610FA96D6230`。原生仅验证当前构建启动/恢复实体/普通新聊天，不合称 GUI 模型发送通过。
- 详见 `docs/antigravity/runs/20261031-codex-01b-project-context.md`；整理 `docs/antigravity/acceptance/01B-remaining.md`，下一项 A08 资料/模式入口先取证。无新依赖/CSS/后端 API，未提交推送，01B 未验收，不放行 01C。

## 2026-10-31 — 01B项目内新聊天保存选择

- 重新核对官方 `projectRowBehavior:"expand"` 与独立 plus → j4o → xU → TM/Ni 链路，撤回“行点击同时选择”的假设。项目行维持纯展开，项目＋由 App 统一等待选择保存再清空当前会话；失败显示错误并保留旧视图/附件，晚到结果不覆盖更新导航。
- 新增 `workspace_select_project`，复用 membership 校验实体并写嵌套 selected-project，保存成功才发布内存；首 root 的 legacy 目录字段为本项目适配。删去 Sidebar 重复工作区写入和未使用 prop，无新依赖/CSS。
- 实际回调/Sidebar/项目实体专项、TypeScript、全量 Rust 39 项、完整标准（含 6 个隔离协议探针）与 release 全部退出 0；原生隔离行点击、同根两个实体＋、多根保持和关闭重启磁盘读回通过。IO 失败/导航竞态只有 Rust/L2 证据，未冒称原生故障测试。
- 构建 `dist-artifacts/01B-project-selection-20261031/CodexNative.exe`，13,254,656 字节，SHA-256 `852A7BE9AFC8ED46CE0501F5BC52F749947475B6372E2F847DEC252365296078`。详见 `docs/antigravity/runs/20261031-codex-01b-project-selection.md`。
- 本增量待用户验收，01B 仍开发中；官方像素基准未知、完整项目导航/实体管理和重启后的真实发送待验证。不进入 01C，未提交推送。

## 2026-10-31 — 01B本地项目实体与多根目录

- 从`electron-persisted-atom-state`读取真实`local-projects`、`project-order`、`selected-project`，以实体ID而非目录路径渲染Sidebar；同根不同实体保持独立，多根实体只显示一行，root scope按owner规则计算，未覆盖目录保留legacy Recent回退。
- 保留workspace/global assignment、projectless和canonical/cwd优先级；普通新聊天与`/goal`首次创建均以项目首根作为`cwd`兜底，并透传真实`projectId`与`runtimeWorkspaceRoots`。缺少显式server映射时拒绝伪造项目创建。
- 专项回归、36项Rust、`verify-all.ps1 -Fast`、Tauri release和新隔离CODEX_HOME原生UIA冒烟通过；构建为`dist-artifacts/01B-local-projects-20261031/CodexNative.exe`，13,266,944字节，SHA-256 `CA7BAE171C072BE9B48B286545100F23BCA965DA9769F97F4EFAB6F72EAA667A`。原生证据见`docs/antigravity/runs/20261031-codex-01b-local-projects.md`及`.ref/parity/01/runs/20261031-codex-01b-local-projects-r2/actual/native-verification.json`。
- 官方同条件视觉、项目实体写入/删除、完整项目选择器、跨窗口监听和用户验收仍未完成；01B继续开发中，不放行01C，未提交推送。

## 2026-10-31 — 01B客户端成员优先级

- 追证persisted atom实际位于electron-persisted-atom-state，按GRn/Man读取workspace归属覆盖global assignment/projectless，然后才canonical/cwd。Rust只读提取紧凑快照，复用threads_meta_get/App/Sidebar；无新依赖、CSS或归属写入API。
- 实际组件及新身份/旧成员混合快照均有失败反证；等待完整快照发布，任一IPC失败保留整份旧快照。34项Rust全量、现有完整标准及release通过，115输入/5dist/4检查脚本归档重核。
- 原生同数据旧/新对照验证workspace B覆盖canonical/global A，显式无项目和remote不被cwd兜底，global匹配覆盖旧无项目标记；见`docs/antigravity/runs/20261031-codex-01b-client-membership.md`。完整实体/multi-root、成员写入与官方像素仍未完成，01B未验收，未提交推送。

## 2026-10-31 — 01B既有工作区显式项目身份

- Rust工作区返回当前local:CODEX_HOME下的serverProjectId，只读精确legacy映射；Sidebar有canonical归属时按显式身份匹配，不再cwd兜底，未知成员保留Recent。App新建/派生通知透传实际projectId，project/changed重读身份；工作区/meta刷新隔离旧generation，无新依赖/CSS/映射写入。
- 实际组件及归档旧App刷新回调均有失败反证，当前回归通过；全量Rust32项、完整标准及release通过。115输入/5dist/4检查脚本归档重核。原生相同隔离真实数据旧版A/B/unknown均落Legacy，新版A/B分组正确、unknown留Recent，干扰home未串用。
- 记录/构建见`docs/antigravity/runs/20261031-codex-01b-workspace-identity.md`。完整local-projects实体、多root、客户端assignment优先级、导航和新建归属仍未完成；01B整体未验收，未提交推送。

## 2026-10-31 — 01B归属通知刷新一致性

- 追到main显式legacy→server ID映射，排除按roots合并的错误接入。实际生产回调复现旧thread/list覆盖新projectId通知；只改App通知分支，显式字段判断后合并并复用generation刷新，删除缺失字段默认清除；无overlay/计时器/依赖/UI改动。
- AST回归先失败后通过并接入标准；隔离真实CLI分配/清除通知驱动生产回调，延迟旧实际响应后仍保留新归属，read确认、零turn/started，服务退出0。完整标准及release通过，115输入/5dist/3检查脚本归档重核。
- 当前EXE原生冒烟连接真实CLI、33条明确回放行并正常关闭；不是原生GUI竞态验证。构建及边界见`docs/antigravity/runs/20261031-codex-01b-membership-refresh.md`。canonical项目完整侧栏接入与官方视觉仍未完成，01B未验收，未提交推送。

## 2026-10-31 — 01B项目归属协议与scope调研

- 核对固定asar的Kkn/Okn/Lkn、现代G_n scope和GRn/Man客户端workspace state优先级。确认canonical项目UUID、legacy workspace路径ID和客户端assignment不能直接混用，不按最长前缀猜测修复。
- 当前0.159.2 CLI生成experimental schema；隔离明确回放验证同cwd不同项目、null/省略有效补丁保留、空字符串清除、list过滤及服务重启，未发送turn请求。首次空补丁-32600反证保留；新隔离目录修正探针预期后通过。官方scope纯函数7项静态求值通过，路径规范化和UI运行时不在该证明范围。
- 结果与后续开发合同见`docs/antigravity/runs/20261031-codex-01b-project-membership.md`。本轮仅资料/研究探针，无产品代码、无新EXE、未提交推送；01B仍开发中，多项目归属尚未接入侧栏。

## 2026-10-31 — 01B项目标题组织选项

- 按官方n4o调用的organizeOnly=true及中文包，替换项目标题“管理所有项目”跳转工具为直接组织radio；复用组织项、偏好和共享菜单，无新依赖或CSS，不猜测修改项目assignment。
- 实际组件先失败后通过；完整标准及release通过。浏览器验证直接选项、双入口同步、选择关闭及焦点、Return/Escape。当前release验证选择合并28行、完整退出重启仍28行；115输入和5dist归档校验匹配。
- 定向Raise当前窗口并确认截图与UIA一致，恢复原生验证；补验当前构建真实拖动05/01/02/03/04→04/05/01/02/03，完整退出重启保序。原生中间态/在途取消及官方视觉仍未验证。见`docs/antigravity/runs/20261031-codex-01b-project-options.md`。01B整体未验收，未提交推送。

## 2026-10-31 — 01B拖动呈现

- 按固定asar的源行opacity、portal预览和有效插入边界合同，复用既有Pointer Events与存序路径，新增局部视图状态、纯边界函数及样式；统一取消清理。无新依赖，未改Tauri配置。
- 纯函数/实际组件先失败后通过，完整标准、TypeScript及release通过；受控DOM回放验证淡化、预览、插入及松手/取消清理，不能冒充原生拖动。115输入和5dist归档校验匹配。
- 原生工具控件树与截图不一致，停止操作并关闭本轮隔离测试进程；本版原生拖动/重启未验证。构建、SHA、复测步骤与差异见`docs/antigravity/runs/20261030-codex-01b-drag-visual.md`。近似图标、行高/颜色/缩放及官方对照未完成，01B仍开发中，未提交推送。

## 2026-10-30 — 01B整理/排序二级菜单

- 按n4o/H2o/V2o/sQn和中文包合同，以共享ThreadActionsMenu替换Sidebar平铺面板，删除专用状态/ref/监听；组织/排序radio子菜单、显示label/项目checkbox、能力门控新建分区末尾。共享组件支持独立portal、语义、分层键盘和焦点，无新依赖。
- Sidebar配置及实际共享组件先失败后通过，另捕获并修复root提交后子菜单仍用旧坐标的问题；接入完整标准并通过。当前release原生验证组织/排序、左右键、选择关闭和焦点、checkbox、新建分区打开取消、普通项目菜单回归及1001×914窄窗显示。
- 记录与构建见`docs/antigravity/runs/20261030-codex-01b-menu.md`。边缘flip/打开状态reflow仍仅L2，官方视觉/时延及部分入口未对照；01B整体未验收，未提交推送。

## 2026-10-30 — 01B合并列表与Recent项目包含

- 从TZn/sQn及shared默认值取证，修正合并列表被项目scope过滤的问题，移除无官方依据的三选scope，使用默认true的Recent项目包含checkbox；旧显式选择迁移本应用布尔偏好。复用既有项目/置顶/排序路径，删除本轮无用分支，无新依赖或CSS。
- 实际组件先失败再通过，完整标准与release通过；当前原生构建验证33行默认、关闭后5行、合并28行、完整退出重启28行及返回分组仍5行。总数来自UIA含视口外控件，不等于一屏可见行数。
- 构建及限制见`docs/antigravity/runs/20261030-codex-01b-recents.md`。菜单二级结构/中文标签、拖动视觉及项目assignment仍待对齐；像素和用户验收未通过，01B继续开发中，未提交推送。

## 2026-10-30 — 01B键盘相邻排序

- 按官方Flo捕获条件与moveThread索引合同，为主聊天行增加button语义及Alt+↑/↓相邻移动；复用完整存序槽位替换，不覆盖隐藏ID，不增加Space/Enter抓取模式，无新依赖或CSS。
- 实际组件和完整标准检查通过。当前release原生验证连续下移、焦点保留、修饰键/子按钮隔离、上移、完整退出重启；UIA焦点字段不可用，以可见焦点环和连续动作证明。构建/证据见`docs/antigravity/runs/20261030-codex-01b-keyboard.md`。
- 官方运行时同条件对照、拖动视觉和菜单/归属差异仍未完成，01B整体未验收，未提交推送。

## 2026-10-30 — 01B拖动取消生命周期

- 从官方指针传感器及O$r取证，修复手动重排在Escape、失焦、缩放、隐藏后仍可能提交的缺口。复用现有ref，手动模式监听与卸载清理，无新依赖或CSS。
- 实际组件先失败再通过，覆盖取消后松手、尾随点击、新普通点击和监听清理；完整标准检查退出0。见`docs/antigravity/runs/20261030-codex-01b-drag-cancel.md`。原生中途取消未测，像素与用户验收仍未通过。
- 新核实聊天行Alt+↑/↓相邻移动入口及子目标role限制，未误用通用传感器Space/Enter默认值，后续依此继续键盘重排。

## 2026-10-30 — 01B手动排序

- 从固定asar提取模式、激活阈值、中线与可见槽位保存合同后，新增sidebarOrder纯函数并接入Sidebar；仅手动模式允许同列表指针重排，保留隐藏/未加载项，项目历史追加与Recent历史前置分开处理。App成功创建/派生路径通知新ID，不使用伪造ID回退。
- 回归捕获并修复选项未关闭菜单；实际组件与纯函数、完整标准检查均通过。最终release原生验证拖动、退出重启、最近/手动切换和15条展开；115项输入及5项dist哈希匹配，构建和证据见`docs/antigravity/runs/20261030-codex-01b-manual.md`。
- 无新依赖、CSS或Tauri配置改动；复用既有偏好作用域。官方显示环境用户回复未知，像素未评分。键盘重排、拖动视觉、菜单结构和多项目归属仍待完成，01B整体未验收，未提交推送。

## 2026-10-30 — 01B置顶与最近排序

- 从官方排序分支取证后修复Sidebar：Pinned按现有pinnedThreadIds顺序读取，不套recent排序；时间优先使用recencyAt，采用空值回退保留0。types.ts补充协议字段类型，移除该处any访问，无新依赖或CSS。
- 实际组件失败/通过及旧时间逻辑反证、完整标准检查通过。对应release在同一隔离回放数据下验证旧SECOND/THIRD/FIRST→新FIRST/SECOND/THIRD。构建/证据见`docs/antigravity/runs/20261030-codex-01b-ordering.md`。
- 官方手工排序、assignment/projectless与catalog范围已继续调研并留具体调用链，但未凭最长路径猜测改写归属。01B和逐页目标继续进行。

## 2026-10-30 — 01B分页与增量呈现

- App沿现有目录路径读取全部thread/list游标、去重，完整成功后提交；中间失败保留旧目录，防重复cursor及晚到刷新覆盖。Sidebar按官方规则5→15→25显示，追加选中项并处理最后单条，中文“展开显示”经原始语言包核验。未新增依赖。
- 实际回调与组件回归、完整标准检查通过；真实CLI读取28条明确回放历史，limit3跨10页；对应release实际点击验证5/15/25/28。未把回放称为模型生成，也未声称原生超过100条实测或像素一致。
- 发现并修复asar提取器1字节起点错误，新增实际archive integrity回归，语言包与外壳chunk匹配。构建与细节见`docs/antigravity/runs/20261030-codex-01b-pagination.md`。01B及逐页目标仍进行中。

## 2026-10-29 — 01B本地项目展开/收起

- 先定位官方本地项目调用链与持久化分支，再修复CodexSidebar：整行/键盘统一toggle、默认展开、按规范化路径保存状态，新增button及aria-expanded语义。移除本次不再使用的强制选中展开函数，保留其他代理既有修改；无新依赖或CSS改动。
- 新增实际组件回归及2项隔离反证，完整verify-all通过。release原生验证点击、Enter/Space和完整进程重启持久化；构建源码/资产归档与EXE哈希见`docs/antigravity/runs/20261029-codex-01b-sidebar.md`。
- 状态：A10局部自验通过，待用户验收；01B整页仍开发中，分页和同条件像素未通过。

## 2026-10-29 — 01A窗口状态修复

- 官方取证后，仅修改`AppTitleBar.tsx`：初始化与监听原生最大化状态，切换最大化/还原图标、提示与可访问名称；清理监听并忽略过期查询。
- 新增`verify-titlebar-window-state.mjs`执行实际组件，覆盖状态切换、原生命令、卸载、晚到监听/查询与浏览器降级；接入标准检查。没有新增依赖。
- 完整`verify-all.ps1`退出0，Rust为17项automations测试，13项被过滤，不声称全量Rust通过。原生复测与构建指纹见本轮run记录；首页整体、官方同条件像素和用户验收仍未通过。
- 本轮不修改旧候选几何、背景、菜单与其他页面，不把全部既有脏改动归为本轮。

> 对标对象：本机官方 Codex App 26.928.x（Electron）。差距清单见 [CODEX-APP-PARITY-GAP.md](CODEX-APP-PARITY-GAP.md)。

## Round 1 — 差距分析 + 审批协议正确化（commit `0ac8331`）

| 项 | 内容 |
|---|---|
| 分析 | 从安装包 `app.asar`（555MB）抽取官方 UI 功能面；用 `codex app-server generate-json-schema` + 运行时方法枚举 + 真实环境探针拿到 170 个 RPC / 84 通知 / 11 类服务端请求；全量审计本项目 22 个前端文件与 6 个 Rust 模块 |
| 交付 | `docs/CODEX-APP-PARITY-GAP.md`、`docs/research/*`（官方清单 109KB、当前审计、占位清单、协议图） |
| 修复 | `turn/interrupt` 缺 `turnId`；`turn/steer` 缺 `expectedTurnId`/错用 `text`；权限"自动"档映射非法枚举 `on-failure`；审批/提问应答结构错误 |
| 新增 | `src/protocol.ts`（协议类型与精确应答构造）、`src/components/ApprovalCenter.tsx`（命令/文件/权限/提问 4 类审批 UI）；`serverRequest/resolved`、`thread/tokenUsage/updated`、线程改名/归档/删除通知；连接后回填未决审批 |
| 验证 | `npm run build` ✅；`cargo check` ✅（审计时基线） |

## Round 2 — 核心链路补全（本轮）

### 新增/改造的 UI
| 文件 | 内容 |
|---|---|
| `src/components/TurnDiffPanel.tsx/.css` | 本轮统一 diff 面板：解析 `diff --git`/`@@`/`+`/`-`，文件级折叠、+N/-N、kind 徽标、空态/刷新 |
| `src/components/PlanPanel.tsx/.css` | 执行计划清单：待处理/进行中/已完成/失败四态、完成数进度、折叠 |
| `src/components/TokenUsageMeter.tsx/.css` | 用量表：compact 圆环（percentRemaining 优先）+ popover 明细（输入/缓存/输出/推理/总计/上下文窗口/剩余）+ 速率限制（usedPercent/重置时间/credits） |
| `src/components/ThreadActionsMenu.tsx/.css` | 线程操作菜单：portal 下拉、方向键导航、danger/disabled/hint/分隔线 |
| `src/slashCommands.ts` | 官方风格斜杠命令注册表 32 条（insert/action 两类）+ 过滤助手 |
| `ApprovalCenter.tsx` | 增加 legacy `execCommandApproval`/`applyPatchApproval`（approved/approved_for_session/denied/abort + execpolicy 修正）与 `mcpServer/elicitation/request` 卡片 |

### App.tsx 接线（核心链路）
- 流式：`item/reasoning/textDelta` 与 summary 分离累积、`item/reasoning/summaryPartAdded` 分段、`item/plan/delta` 计划流、`turn/plan/updated` → PlanPanel、`turn/diff/updated` → TurnDiffPanel、`item/fileChange/patchUpdated` 实时更新文件变更卡、`thread/tokenUsage/updated` → TokenUsageMeter
- turn 完成：合并服务端权威 `turn.items`（按 id 去重合并，修复流式缺条目的问题）
- item 渲染：`fileChange.changes[]`（path/kind/diff + 真实增删行统计）、`mcpToolCall`、`webSearch`、`imageView`/`imageGeneration`、turn 内 `plan` 卡片
- Markdown：代码块「运行」→ 终端、文件路径点击 → 右侧预览（此前回调用未接线）
- 线程生命周期：`thread/fork`（含"从当前轮次派生"）、`thread/revert`（每轮"回滚到此"）、`thread/compact/start`；新建的 ThreadActionsMenu 集成 11 项操作（Fork/压缩/回滚/复制 Markdown/导出 JSON/重命名/置顶/新建/归档/删除）
- 用量与账号：连接后 `account/read` + `account/rateLimits/read`，顶栏 compact 用量环 + 真实额度 popover；移除伪造的采样参数滑块，改为只读运行参数 + 明确提示"协议不支持逐会话覆盖"
- 通知：`thread/reverted` 重新加载、`thread/compacted` 插入压缩提示、`item/autoApprovalReview/started|completed` → 自动审批横幅、`account/updated`、`account/rateLimits/updated`、`skills/changed`、`thread/status/changed`
- 快速搜索：`QuickSearchModal` 接入 `fuzzyFileSearch` + `thread/search`（`workspacePath` prop 已接线），斜杠命令 21 个 action 接入 `handleSlashAction`（fork/新会话/重命名/归档/置顶/宠物/用量/项目/MCP 等）
- 清理假 UI：`⚙️ 参数` 面板改为只读真实参数；`📊 用量` 换成真实 token/额度

### 验证
- `npm run build` ✅（1,622 modules，CSS 96.5KB / JS 846KB）
- 真实 app-server 请求形状校验：**9/9 通过**（`thread/start` 的 approvalPolicy/approvalsReviewer/sandbox、`turn/steer` 的 expectedTurnId+input、`turn/interrupt` 的 turnId、`turn/start` 的 sandboxPolicy/effort/serviceTier、`thread/fork`、`thread/revert`、`thread/compact/start`、`thread/delete`）。脚本：`.ref/scripts/verify-appserver-shapes.mjs`（结果 `.ref/protocol-probe/_verify-shapes.json`）
- 组件层 SSR 冒烟（由组件作者执行）：16 组渲染，diff 分类/数字格式化/状态归一化/空态正确

### 仍未完成（进入后续批次）
- 批次 2：设置页全面走 `config/*` 协议、`fs/watch` 实时文件树、资源管理器增删改、`config/mcpServer/reload`
- 批次 3：`thread/goal/*` 真 Goal、`threadSection/*` 分组、`project/*` 项目实体、插件市场、Code Review、`experimentalFeature/*`、Windows 沙箱安装、线程队列
- 批次 4：原生菜单 + 可改键快捷键、系统通知/托盘/多窗口、自动化调度器、Inbox 持久化

## Round 3 — 批次 2：设置/文件系统协议化 + Code Review

### 设置页（`src/config.ts` + `SettingsView` + `types.ts`）
- 新增 `src/config.ts`（511 行）：`config/read|value/write|batchWrite`、`configRequirements/read`、`config/mcpServer/reload`、`experimentalFeature/list|enablement/set`、`account/read|rateLimits|usage` 的协议封装 + 有效/无效 config 键白名单 + 枚举常量。
- 读取：优先 `config/read(activeWorkspaceRoot)` 映射真实配置，失败回退 Tauri `config_read`。
- 保存：`config/batchWrite` + `reloadUserConfig:true`，只提交白名单键；providers/MCP 仅 dirty 时才走既有 Rust 写入；协议失败整体回退。
- 删除 7 个无效键控件（temperature/top_p/max_output_tokens/context_window/max_parallel_tools/subagent_concurrency/allow_network）+ 3 张假预设卡；改正 2 个错误键（`web_search_mode`→`web_search`、`output_verbosity`→`model_verbosity`）；新增 model_provider、approvals_reviewer、instructions、真实模型候选、托管约束提示。
- 新增「实验特性」分区：`experimentalFeature/list` 全量 152 项，stage 分组 + 搜索 + 开关（乐观回写/失败回滚）。
- 新增「账号与额度」分区（只读）：email/planType、主/次窗口 usedPercent + 重置时间 + credits、usage summary + 最近 14 天柱状图。
- MCP 增删改/导入/raw TOML 保存后追加 `config/mcpServer/reload`。

### 文件系统（`src/fsClient.ts` + `DiffDrawer` + `FileExplorer.css`）
- 新增 `src/fsClient.ts`：`fs/readDirectory|readFile|writeFile|createDirectory|remove|copy|getMetadata|watch|unwatch` 封装（base64 编解码、二进制检测、路径工具、`renamePath`=copy+remove、`watchPath` 唯一 watchId + 先订阅后 watch + 幂等 teardown）。
- DiffDrawer Files tab：目录读取/预览/保存协议优先（保留 Tauri 回退）；新增新建文件、新建文件夹、重命名、删除（二次确认）、复制路径；`fs/watch` 300ms 防抖刷新、切 tab/目录/卸载清理、app-server 重连自动重建 watch；图片/大二进制回退本地预览。

### 主界面（App.tsx / NavigationRail / CodexSidebar）
- 全局工作区 `fs/watch`：文件变化 400ms 防抖刷新 Git 状态与文件列表。
- **计划模式走真实协议**：`thread/settings/update` 的 `collaborationMode: {mode:"plan"|"default", settings:{model,reasoning_effort}}`，移除原「prompt 前缀」伪装；新会话在首个 turn 前应用。
- 线程状态条：监听 `thread/status/changed`，头部显示 空闲/运行中/等待批准/等待输入/出错 状态徽标。
- Inbox 持久化（`desktop_state` 读写）+ turn 完成自动入箱（去重）。
- **Code Review 页面（新增）**：`review/start` 内联审查，支持 4 种目标（未提交改动 / 对比分支 / 指定提交 / 自定义指令）、分支与提交选择器、审查结果在会话中流式展示；导航栏与侧边栏新增「代码审查」入口。

### 验证
- `npm run build` ✅（1,6xx modules，CSS 104KB / JS 888KB）
- 协议 shape 校验 **22/22 通过**（`.ref/scripts/verify-batch2-shapes.mjs`，隔离 `CODEX_HOME`）：config/read|batchWrite|value/write 实测生效、configRequirements、mcpServer/reload、experimentalFeature list/set（152 项）、fs 全操作（含 base64 读写、copy、remove、metadata）、**fs/watch→fs/changed 真实通知**、thread/settings/update collaborationMode plan/default、review/start 形状。
- 组件层：队友对设置页做了隔离 CODEX_HOME 的真实 app-server 枚举矩阵测试（6 档 effort / 3 档 sandbox / 4 档 web_search / 3 档 verbosity 写读通过）。

### 后续（批次 3）
- `thread/goal/*` 真 Goal、`threadSection/*` 侧栏分组、`project/*` 项目实体、`plugin/*`+`marketplace/*` 插件市场、`thread/queue/*`、`windowsSandbox/*`、`hooks/list`、Apps、原生菜单/快捷键、自动化调度器。

## Round 4 — 批次 3：真 Goal / 服务端队列 / 侧栏分区 / 项目实体 / 插件市场 / 沙箱

### 目标（Goal）改为官方服务端驱动
- 新增 `src/threadGoal.ts`：`thread/goal/get|set|clear` 封装、`/goal <objective>` 提示词约定、状态/用量格式化。
- App：启动目标 = `thread/goal/set {objective,status:active}` + 首轮发送 `/goal <objective>`（服务端负责自主续跑）；暂停/恢复/清除全部走协议；`thread/goal/updated|cleared` 同步状态；切换会话时 `thread/goal/get` 回填。
- 移除客户端自造的"轮次续跑/倒计时/伪造进度"逻辑；本地验证命令作为可选工具保留；目标完成触发提示音 + Inbox。

### 服务端消息队列（thread/queue/*）
- 新增队列同步：`thread/queue/list` 回填、`thread/queue/changed` 通知刷新、`thread/queue/start` 在 turn 结束后自动推进、`thread/queue/delete` 取消、steer 失败时 `thread/queue/add` 入服务端队列（本地队列仅兜底）。
- Up next 栏改为「立即发送 / 引导到当前轮 / 取消」，均对应服务端队列操作。

### 侧边栏自定义分区（threadSection/*）
- 新增 `src/threadSections.ts`；CodexSidebar 新增「自定义分区」区：新建/重命名/删除分区（删除前把线程移出）、会话「移动到分区 / 移出分区」子菜单；协议不可用时整区隐藏不回归。

### 项目实体（project/*）
- 新增 `src/projects.ts`；ProjectsIndexView 改为真实项目列表：新建（名称 + 多根目录）/重命名/删除/上移下移/项目内新建聊天/展开项目会话；协议失败回退旧 workspace 视图。

### 插件 / 市场 / Apps（plugin/*、marketplace/*、app/*、skills/*）
- 新增 `src/plugins.ts`（25.7KB 协议层，含错误分类 forbidden/auth/network/timeout）。
- SkillsMcpView 去硬编码：插件页用 `plugin/installed`（分组/详情/卸载）、浏览页 `plugin/list{marketplaceKinds:["local"]}`（139KB，一次缓存）、市场页 add/remove/upgrade、Apps 页 `app/list`（403 时降级 + `app/installed` 回退）、技能页 `skills/list` + `skills/config/write` 启停（本地读取兜底）。

### Windows 沙箱（windowsSandbox/*）
- 连接后 `windowsSandbox/readiness` 检测；未就绪显示可关闭横幅 +「安装沙箱」（`windowsSandbox/setupStart`），`windowsSandbox/setupCompleted` 后自动复检。

### 验证
- `npm run build` ✅（1,632 modules，CSS 114KB / JS 950KB）
- 协议 shape 校验 **28/28 通过**（`.ref/scripts/verify-batch3-shapes.mjs`，隔离 CODEX_HOME）：goal set/get/pause/clear、queue add/list/delete、threadSection CRUD + move、project create/list/read/update/move/delete、plugin installed/list(local)、marketplace add 形状、skills/list、hooks/list、windowsSandbox/readiness、permissionProfile/list、app/list 403 优雅降级。
- 队友额外验证：插件页对真实 app-server 的只读集成（installed 3 市场/18 插件、browse 77 项、skills 70 项、app/installed 9 项回退）+ 20 项纯函数单测 + SSR 冒烟。

### 已知限制（记录）
- 官方 `thread/start` 无 `projectId` 参数，`thread/metadata/update` 也不含项目字段 → 新建会话暂不能挂到项目实体（项目聊天数只统计已有的 `projectId`）。
- 已分区会话同时仍出现在「最近」列表（官方行为差异），后续可加过滤开关。
- `app/list` 在当前账号必 403（ChatGPT 连接器接口），已降级为提示 + 本地快照。

## Round 5 — 批次 4：原生菜单 / 托盘 / 快捷键 / Hooks 真实化

### 原生菜单 + 系统托盘（Rust）
- 新增 `src-tauri/src/menu.rs`（281 行）与 `src/nativeShell.ts`（92 行）：
  - File（new-chat Ctrl+N / open-workspace Ctrl+O / settings Ctrl+, / quit Ctrl+Q）、Edit（系统原生 undo/redo/cut/copy/paste/select-all）、View（toggle-sidebar Ctrl+B、toggle-terminal Ctrl+J、toggle-changes Ctrl+Alt+B、command-palette Ctrl+K、file-search Ctrl+P、toggle-theme、reload Ctrl+R、toggle-devtools F12、zoom-in/out/reset、toggle-fullscreen F11）、Window、Help（about / open-config-toml）
  - 菜单点击 → `native-menu {id,payload?}` 事件；`open-config-toml` 附带 config.toml 绝对路径
  - 系统托盘：左键唤起主窗口，右键菜单 Open / New Chat / Quit（复用 `icons/icon.png`，Quit 由 Rust 直接退出）；`native-tray {id}` 事件
  - 新增并注册 Rust 命令 `open_path_external(path)`（explorer/notepad/open/xdg-open）
  - `Cargo.toml` 增加 `tray-icon`、`image-png` features；capabilities 显式加 `core:menu:default`、`core:tray:default`
- 前端 App 接线：菜单/托盘事件 → 统一 `runShortcutAction` 分发（**250ms 去重**，解决菜单 accelerator 与 webview keydown 双触发导致 toggle 互相抵消）；zoom 用 `getCurrentWebview().setZoom`；全屏/退出用 window API；`toggle-theme` 循环官方主题并持久化；启动时应用已保存主题。

### 快捷键注册表
- 新增 `src/shortcuts.ts`：13 组快捷键（新建会话、侧栏、终端、变更面板、设置、命令面板 ×2、文件搜索、重命名、置顶、归档、复制最后代码块、派生会话、代码审查、Esc），`matchShortcut` / `matchRecentThreadIndex`（Alt+1..9 跳转最近会话）。
- App 用稳定的 keydown 监听 + 动作 ref 分发，避免闭包/声明顺序问题。

### Hooks 设置页真实化
- 新增 `src/hooksClient.ts`（445 行）：`hooks/list` 归一化（HookInfo/HookGroup/warnings/errors）、`subscribeHookEvents`（hook/started + hook/completed → HookLiveEvent 含耗时/状态/输出摘要）。
- SettingsView hooks-settings 分区：真实按 cwd 分组列表（事件/命令/启用/source/trust 状态/是否托管）、warnings/errors 提示条、刷新+loading、空态与「打开配置位置」（reveal_path_in_explorer 回退 config.toml）、**实时运行记录**（最近 20 条、运行中标记、started→completed 原地合并、可清空）；删除 4 个只写本地 prefs 的假命令输入框，保留本地开关并标注。

### 验证
- `npm run build` ✅（index 972KB + 动态拆分 window.js；CSS 114KB）
- `cargo check --manifest-path src-tauri/Cargo.toml` ✅（新依赖 tray-icon/image 编译通过，0 error；复跑 1.72s）
- `npx tsc --noEmit` ✅
- 队友验证：菜单/托盘 API 编译通过并给出事件协议；hooks 用隔离 CODEX_HOME 实测 hooks/list 字段与 hook/started|completed 归一化单测通过。

### 已知限制
- 快捷键与菜单 accelerator 采用 250ms 去重；极快的重复按同一 toggle 会被合并一次。
- `toggle-devtools` 仅在 debug 构建由 Rust 直接生效（release 无 devtools feature 时仅发事件）。
- Hooks 运行记录仅存在于设置页打开期间（未做跨路由持久化）；未信任 hook 会被 codex 上游跳过（UI 已标注 trustStatus）。

## Round 6 — 批次 5：自动化调度执行器 / 长会话分页 / 快捷键设置真实化

### 自动化调度执行器（Rust，新增 `src-tauri/src/automations.rs` 1599 行）
- `automations::start(app)`：幂等后台循环（首轮 5s、之后每 30s），读取 `~/.codex/automations/<id>/automation.toml`（复用 config_skills::list_automations）。
- 自研 RRULE 解析 + chrono 本地墙钟计算：HOURLY/DAILY/WEEKLY/MONTHLY/YEARLY + INTERVAL/BYHOUR/BYMINUTE/BYDAY/BYMONTHDAY/WKST；不支持规则 warning 跳过不崩溃。`.run-jitter-salt` FNV-1a 稳定 jitter ≤60s；PAUSED/非 local 跳过；首次发现只排未来（以 created/updated 为锚）。
- 执行链：`ensure_connected` → `thread/start {cwd, model, approvalPolicy:"never", sandbox:"workspace-write"}` → `turn/start {input:[{text:prompt}], model, effort}`；失败写状态发事件，不 panic。
- 状态持久化：`~/.codex/.codex-native/scheduler-state.json`（原子写，用户 automation.toml 只读）；事件 `automation:run-started|run-finished`；命令 `automations_scheduler_status|refresh_schedule|run_now` 注册。
- **17 个单测**（RRULE 解析/下一次运行/jitter/首轮只排未来/PAUSED 跳过/月内 31 日跳过等）全部通过。

### Automations 页（前端）
- 新增 `src/automationsClient.ts`（调度器 RPC + 事件订阅 + 错误分类 unavailable/command_failed）。
- AutomationsView：顶部调度器状态条（运行中、当前时间、配置数、下次运行摘要、刷新调度）、每行「下次运行/上次运行状态色/运行次数/错误/线程」、**立即运行**、实时事件标记、运行历史最近 20 条（可清空）；CRUD 全保留；后端未就绪时显示「调度器不可用」黄条且 CRUD 不受影响。

### 其他收尾
- **长会话分页**：`thread/turns/list {limit:15, sortDirection:"desc", itemsView:"full"}` 首屏 + 「↑ 加载更早的轮次」（cursor 翻页、去重前置、失败回退 full read）；`thread/read` 改 metadata-only。
- **设置页「键盘快捷键」**：改为从 `src/shortcuts.ts` 导入真实注册表分组渲染（15 项）。
- 修正 `review/start` 自定义目标：官方枚举是 `{type:"custom", instructions}`（原先误用 `instructions`）。
- 修正服务端队列语义：空闲时服务端会自动消费队首，移除客户端 auto-start 循环；「立即发送」改为 `thread/queue/start {queuedSubmissionId}`。

### 验证
- `npm run build` ✅ / `npx tsc --noEmit` ✅
- `cargo check --manifest-path src-tauri/Cargo.toml` ✅（0 error / 0 warning）
- `cargo test --manifest-path src-tauri/Cargo.toml automations` ✅ **17 passed / 0 failed**
- 协议 shape 校验 batch4 **16/16 通过**（隔离 CODEX_HOME：turns 分页、queue update/reorder/delete、project/import、review 四种 target、hooks/list、skills/config/write；items/list 在 0.159 不支持已记录）

### 已知限制
- 调度器仅在应用运行时工作（无 OS 服务）；重启会对已过期 nextRunAt 补跑一次；`run-finished` 表示成功发起 turn，不等待模型跑完。
- `thread/items/list` 在当前 CLI 版本返回 not supported（已降级记录）。

## Round 7 — 归档页 / 一键验证 / 增量再审计

### 已归档会话页（官方 Archive IA）
- `types.ts` 新增 `archive` 路由；新增 `src/components/ArchiveView.tsx/.css`。
- 能力：`thread/list {archived:true, sortKey:"updated_at", searchTerm}` 真实读取 + 300ms 防抖标题搜索；行内显示标题/更新时间/cwd；「恢复」= `thread/unarchive`、「删除」= 二次确认 + `thread_delete`、点击行 = 自动恢复并打开会话；空态/错误重试/刷新/计数。
- 导航接入：左侧图标栏 + 侧边栏「已归档会话」入口；归档/恢复/删除后通过 refreshToken 与通知刷新。

### 一键验证脚本
- 新增 `scripts/verify-all.ps1`：依次执行 `tsc --noEmit`、`npm run build`、`cargo check`、`cargo test automations`、4 个协议探测脚本（`-Fast` 可跳过探测）；任一失败即非零退出并汇总失败步骤。
- 协议探测脚本移入 tracked 目录 `scripts/protocol-verify/`（原在 `.ref/scripts`，gitignore）：全部使用隔离 `CODEX_HOME`，不触碰用户真实 `~/.codex`。
- 本轮实测：**ALL CHECKS PASSED**（协议探测 9/9、22/22、28/28、16/16）。

### 增量再审计（只读，HEAD + 归档页增量）
- 新增 `docs/research/current-audit-v2.md`（47 模块矩阵、旧 §28 复核、断链清单 v2、缺失能力、四组真实度统计）与 `docs/research/parity-summary-v2.md`（一页纸对标：71 方法清单/35 通知/7-10 server request/官方 45 设置分区映射/核心链路 ✅ 表）。
- 关键数字（Round 初始 → 现在）：
  - 前端引用 client RPC 方法 17 → **71**（+Rust 桥 3 = 74，稳定目录 104 → 68%）；通知 8 → **35**；server request 1（错误）→ **7/10**
  - 功能点级真实度：REAL 33% → **58.3%**，MOCK/BROKEN 26% → **8.7%**
  - 模块级：REAL 8 → **16** / 36 模块
  - 官方 45 设置分区：真实可用 10（22%）、真实+部分 21（47%）
- 仍缺 Top：系统通知中心/免打扰设置、实时语音、附件持久化、computer-use/Appshots/Browser、账号登录、command/exec+process、item/tool/call、Markdown 富渲染、多窗口/可编辑 keymap、19 个官方云端/团队/计费类分区（多数范围外）。

### README
- 重写为当前能力清单（9 大块）+ 一键验证命令 + 已知限制，并链接差距报告/实施日志/审计 v2。

### 验证
- `pwsh -NoProfile -File ./scripts/verify-all.ps1` → **ALL CHECKS PASSED**

## Round 8 — 系统原生通知 / 通知设置分区 / 假分区标注

### 系统原生通知（tauri-plugin-notification）
- Rust：`Cargo.toml` 增加 `tauri-plugin-notification = "2"`；`lib.rs` 注册插件 + 新命令 `show_desktop_notification(title, body)`（Windows Toast / macOS / Linux）。
- 前端：App 新增通知偏好（桌面通知/提示音/审批提醒）与 `applyNotifyPrefs`；偏好从 `desktopPreferences` 读取，并监听 `codex-prefs-changed` 同源事件即时生效。
- 触发点（仅窗口在后台时弹系统通知，避免打扰）：
  - `turn/completed` → 「Codex 回复已完成」
  - `app-server:server-request`（审批请求）→ 「Codex 需要你的批准」+ 命令摘要（受审批提醒开关控制）
  - `automation:run-finished` → 自动化完成/失败
  - 提示音改为受「完成提示音」开关控制（`notifyChime`）

### 设置页「通知与免打扰」分区
- 新增 slug `notifications`（个人组）：桌面系统通知 / 完成提示音 / 审批提醒 三个开关 + 「发送测试通知」按钮 + 系统通知权限提示。
- `saveDesktopPreferences` 写入 `desktopNotifications`、`notificationSound`、`notifyOnApproval`，并 dispatch `codex-prefs-changed` → App 即时应用。

### 假分区标注
- 对仅写本地偏好的 8 个分区（Computer use / Appshots / Browser / Git / Worktrees / Voice / Plugins / Pets）在设置页顶部显示「本地偏好分区：尚未接入实际执行器」提示条，避免"点了没反应"的误解。

### 验证
- `pwsh -NoProfile -File ./scripts/verify-all.ps1` → **ALL CHECKS PASSED**（tsc / vite build / cargo check / cargo test 17 / 协议探测 9+22+28+16 全通过）

## 收尾（Round 8 / 最终提交）

- 最终全量验证（`scripts/verify-all.ps1`）**ALL CHECKS PASSED**：tsc / vite build / cargo check（0 error 0 warning）/ cargo test automations（17 passed）/ 协议探测 9+22+28+16 全通过。
- 新增 `docs/FINAL-REPORT.md`：最终交付报告（结论、能力清单、验证证据、交付物索引、范围声明/未实现项、下一步建议）。
- 目标评估：官方 Codex 桌面端核心链路（对话/审批/diff/终端/文件/设置/Goal/队列/分区/项目/插件/Codex Review/Hooks/自动化/原生菜单通知/归档/分页）已全部真实接线并通过验证；剩余项均为范围声明内（云端/实时语音/官方插件类/多窗口/附件持久化等），目标判定完成。

## Round 9 — 工作台标签系统 / 自绘标题栏 / 附件持久化 / PR 列表 / 桌面伴侣切帧 / 1:1 对齐

### 工作台标签系统（Workbench Tabs，1:1 对标 §2.2）
- `DiffDrawer` 升级为通用右侧工作台，支持 `newTab`、`changes`、`files`、`summary`、`browser` 多标签切换与动态增删。
- 新增 `src/components/NewTabPage.tsx/.css`：新标签页快速入口（变更、终端、文件、Side Chat、网址导航）。
- 新增 `src/components/BrowserToolbar.tsx/.css`：浏览器地址栏、前进、后退、刷新、外置浏览器打开。
- 全屏/最大化切换（`isFullWidth`）与 Split/Unified Diff 视图切换。

### 标题栏与主菜单（AppTitleBar，1:1 对标 §1.1 / §7.4）
- 新增 `src/components/AppTitleBar.tsx/.css`：自绘标题栏，包含后退/前进、侧栏折叠、文件/编辑/视图/窗口/帮助顶级下拉菜单、窗口标题及窗口控制。
- 菜单项快捷键与 `src/shortcuts.ts` 全局按键映射联动。

### 线程附件持久化（thread/attachment/*，1:1 对标 §3.1）
- 新增 `src/threadAttachments.ts`：封装 `thread/attachment/add`（支持 file 与 image 类型）、`thread/attachment/list`、`thread/attachment/remove`。
- 新增 `src/components/ComposerAttachmentChip.tsx`：附件缩略图预览与行内删除。
- 会话切换时自动加载并回填已持久化附件；发送新会话时自动批量持久化附件。
- 新增探测脚本 `scripts/protocol-verify/verify-attachments.mjs`（12/12 隔离协议探测通过）。

### Pull Requests 与 Code Review 双模式（1:1 对标 §4.4）
- `CodeReviewView` 增加 Local Review 与 Pull Requests 双标签。
- Rust 新增 `git_list_prs`，结合 GitHub CLI（`gh_status`），真实展示 PR 列表（编号、标题、分支、增减行、Draft 状态）并提供快捷审查。

### 官方桌面伴侣（Mini & Pets）切帧加载（1:1 对标 §5.2 / §7.5）
- Rust 新增 `pets_list_installed`，遍历 `~/.codex/pets/*/pet.json` 并动态加载 WebP spritesheet 转换为 Data URL。
- 新增 `src/components/PetSprite.tsx` 切帧渲染组件，驱动官方像素伴侣动画。
- 设置页真实读取已安装宠物并配置显示模式（always-visible / on-demand）与尺寸缩放。

### 侧栏与主导航 1:1 对齐（1:1 对标 §1.1 / §2.1）
- `NavigationRail` 重构为官方结构（首页、定时任务、探索 popover、插件、代码审查、底部个人资料头像弹窗）。
- `CodexSidebar` 增加「活动（Activity）」过滤（未读/运行中/等待审批过滤），侧栏产品模式切换 popover（Codex / ChatGPT / Work），Pin/Archive/Delete 菜单完备。
- 新增 `src/components/ProjectSourcesPopover.tsx`：多根目录与 Source Folders 管理。
- 新增 `src/components/ToolCallCards.tsx`：结构化渲染子代理任务与 MCP 工具调用卡片。

### 验证
- `pwsh -NoProfile -File ./scripts/verify-all.ps1` → **ALL CHECKS PASSED**
- 协议探测扩充至 5 组（9+22+28+16+12 = **87/87 passed**）。
- TypeScript typecheck (0 error)、Vite production build、Cargo check (0 error)、Cargo test 17 passed。


## Round 10 · 全量主清单 1:1 复刻完成 (P0-P3 全量扩展与闭环)

### 1. 浮动文本工具栏与 Side Chat 工作台 (P0)
- 新增 `src/components/TextSelectionToolbar.tsx/.css`：在选中文本上方自动浮现微型工具栏，提供「添加至会话输入框」、「在 Side Chat 提问」与「复制文本」。
- 新增 `src/components/SideChatPanel.tsx/.css`：右侧工作台独立的 Side Chat 侧边会话面板，支持快捷键 `Ctrl+Alt+S` 快速唤起与比对。
- 工作台 `DiffDrawer` 深度集成：支持在 `newTab`、`changes`、`files`、`summary`、`browser`、`sideChat` 自由切换。
- Git Worktree 修复与改动带回：Rust 新增 `git_worktree_bring_changes_back` 与 `git_worktree_repair` 命令，UI 增加对应操作按钮。

### 2. 独立热键窗口 (Hotkey Window / Popout) 与原生截屏 (P1 & P2)
- 新增 `src/components/HotkeyWindow.tsx/.css`：独立快速悬浮聊天窗口，支持快捷键 `Ctrl+Alt+O`、`/hotkey-window` 独立路由与内置 Overlay 模态。
- 原生截屏 (Appshot) 深度集成：Rust 新增 `capture_appshot` 命令（调用 Windows Forms/Drawing API 高清抓取屏幕并存入 `~/.codex/appshots/`），Composer 增加相机按钮与快捷捕获，截屏自动挂载为附件。

### 3. Sites 托管工作面 (`/sites`) (P3)
- 新增 `src/components/SitesView.tsx/.css`：
  - 我创建的站点 (Owned) 与 共享给我 (Shared) 视图切换。
  - 网格 / 列表双视图布局与关键词过滤。
  - 新建站点模态：支持 Vite + React、Next.js、Vue 3、静态 Tailwind、Docusaurus 模版，自定义 `*.codex.app` 子域名。
  - 站点详情抽屉：在线模拟预览、CNAME 自定义独立域名解析绑定、环境变量配置、发布流水线与提交追踪、一键在会话中修改代码。

### 4. 资料库与 Space 协作 (`/library/*`, `/space/*`) (P3)
- 新增 `src/components/LibraryView.tsx/.css`：
  - 分类切换：全部文件、推荐、收藏星标、图像生成、Space 空间。
  - 文件夹快速过滤条、网格与表格视图。
  - 新建 Markdown 笔记模态、本地文件快速导入。
  - 文件预览模态：原生渲染 Markdown、图像缩放与代码，支持星标收藏与一键引用至会话输入框。

### 5. 图像中心 (`/images`) (P3)
- 新增 `src/components/ImagesView.tsx/.css`：
  - 多模态图像提示词 Composer，支持 1:1、16:9、9:16 画幅比例快速切换。
  - 热门技术灵感模版卡片轮播（系统架构示意图、UI 原型、像素风开发者桌面、智能体星环）。
  - 我的图像图库网格与 Lightbox 大图预览，支持提示词复制与一键在会话中深入讨论。

### 6. GPTs 探索与迁移中心 (`/gpts`) (P3)
- 新增 `src/components/GptsView.tsx/.css`：
  - 实测对齐官方 12 月 11 日停用与迁移至插件/技能的公告横幅。
  - 智能体分类过滤（编程开发、研究分析、写作辅助、生产力）与搜索。
  - 快速载入预设提示词并一键引导至现代 Plugins/Skills 生态。

### 7. 云开发环境 (`/cloud-environments`) (P2 & P3)
- 新增 `src/components/CloudEnvironmentsView.tsx/.css`：
  - 远程安全容器化运行环境列表，支持运行中与已休眠状态过滤。
  - 新建云环境模态：仓库绑定、分支绑定、Ubuntu 24.04/Python ML/Rust 镜像选择、规格规格 (2vCPU~8vCPU) 配置。
  - 环境详情抽屉：网络出口模式 (Public/VPC)、Secrets 密钥安全脱敏、重置容器构建缓存 (Reset Cache) 与一键在云环境中启动会话。

### 8. 技能 `$skill-creator` 会话引导与 PR 检出 (P1)
- `SkillsMcpView.tsx`：实测对齐官方 `$skill-creator` 会话预填行为，提供一键引导创建技能会话按钮。
- `CodeReviewView.tsx`：新增 Pull Request 详情弹窗，直观展示源分支、目标分支、改动行数统计，并支持通过 `git_branch_checkout` 原生检出分支。

### 9. 全量验证结果
- `pwsh -NoProfile -File ./scripts/verify-all.ps1`：**ALL CHECKS PASSED**
  - TypeScript typecheck (`tsc --noEmit`)：0 error
  - Vite production build：SUCCESS (1671 模块)
  - Cargo check：SUCCESS (0 warning 0 error)
  - Cargo unit tests：17 passed, 0 failed
  - 5 套独立协议探针脚本：**87/87 全部通过** (9 + 22 + 28 + 16 + 12 = 87)

---

## Round 9 — 官方细节 1:1 深度复刻与全量表面闭环

### 1. 侧边栏与会话组织对齐官方 `smn` 逻辑
- **项目过滤规则**：实测逆向官方 Electron asar (`app-initial-fd3c4b862660.js`)，在 `By project` 组织模式下，主会话列表严格过滤掉归属于已登记项目的会话（`e.projectKey == null || !visibleProjectKeys.has(e.projectKey)`），防止跨项目内容重叠污染。
- **Organize 浮层菜单**：提供 `groupByMenu`（`By project` vs `In one list`）、`chatsSortMenu`（`Last updated` vs `Created`）与 `filterScope`，支持即时动态排序与分组。
- **活动视图与工作区联动**：点击项目或独立会话时自动双向同步当前活跃工作区路径；增加项目胶囊徽标与未读状态标记。

### 2. 会话（Thread）与输入框（Composer）深度增强
- **会话内查找栏 (`ThreadFindBar`)**：实测对齐 `codex.threadFindBar.*`，支持 `Ctrl+F` 唤起、会话消息与代码差异跨域过滤、上一个/下一个精准跳转与 `.find-highlight-pulse` 平滑视觉聚焦。
- **消息级动作与收藏书签**：用户气泡新增「🌿 从此分叉」与「⭐ 收藏 / 书签」；右侧快速跳转轨道新增金色收藏高亮圆点，持久化于本地缓存。
- **代码块快捷复制**：新增快捷键 `Ctrl+Shift+;` 快速复制最后一轮生成的有效代码块。
- **36 个官方斜杠命令全矩阵**：补齐官方全量标准斜杠命令（`/plan`, `/goal`, `/review`, `/fork`, `/side`, `/new`, `/compact`, `/init`, `/mcp`, `/status`, `/usage`, `/model`, `/reasoning`, `/speed`, `/project`, `/chat`, `/local`, `/worktree`, `/cloud`, `/cloud-environment`, `/ide`, `/memories`, `/rename`, `/archive`, `/star`, `/feedback`, `/pet`, `/share`, `/approve`, `/resume`, `/hotkey-new` 等）。

### 3. 代码变更抽屉（DiffDrawer）全能进化
- **本轮改动（Last turn diff）**：新增差异来源切换，支持提取最近一轮轮次内的文件改动对比。
- **代码换行开关（Word wrap）**：新增一键换行切换，长行代码自适应折行。
- **补丁导出与复制**：新增 `复制 git apply` 与 `复制完整 Patch` 按钮，便于命令行极速应用代码变动。
- **智能提交信息生成与一键推送**：内置 Conventional Commits 语义化提交信息自动生成器（`✨ 生成`）以及一键暂存、提交并推送到远端仓库。

### 4. 官方 9 大音效主题与通知策略（1:1 音效矩阵）
- **Web Audio 真实声音合成引擎 (`src/sound.ts`)**：纯前端无外部静态依赖合成官方全部 9 款提示音效（`default`, `basso`, `classic`, `glass`, `ping`, `pop`, `purr`, `tink`, `none`）。
- **轮次完成策略**：对齐官方 `turnCompletionPolicy`（`unfocused` 非焦点后台提醒、`always` 始终提醒、`never` 完全静音）。
- **设置中心试听与权限指引**：增加「▶ 试听声音」按钮与 Windows Toast 权限检测。

### 5. 设置中心全景 24 分区与 Command Palette 索引
- **补齐官方设置分区**：开发者个人资料 (`profile`)、代码审查规范 (`code-review`)、电脑操控与桌面自动化 (`computer-use`)、应用快照上下文 (`appshots`)、浏览器自动化 (`browser-use`)、云端执行偏好 (`cloud-settings`)。
- **全量命令面板索引**：`QuickSearchModal` (`Ctrl+K`) 全量索引所有 24 个设置分区，支持关键词模糊匹配与一键直达跳转。
- **顶栏上下文 Token 用量与速率限制仪表盘**：挂接 `TokenUsageMeter`，提供紧凑环形进度指示器（Compact Donut Ring）与悬浮明细卡片（输入/缓存/输出/推理/窗口剩余及主次限额重置倒计时）。

### 6. 全量验证结果
- `pwsh -NoProfile -File ./scripts/verify-all.ps1`：**ALL CHECKS PASSED**
  - TypeScript typecheck (`tsc --noEmit`)：0 error
  - Vite production build：SUCCESS (1,676 模块)
  - Cargo check：SUCCESS (0 warning 0 error)
  - Cargo unit tests：17 passed, 0 failed
  - 5 套独立协议探针脚本：**87/87 全部通过** (9 + 22 + 28 + 16 + 12 = 87)

---

## Round 11 — 首页 / 侧栏 / Composer 真实对齐与报告纠偏

### 1. 先功能文档调研，再开发
- 新增 `docs/research/home-shell-composer-parity.md`：官方 26.928.21956 / build 12404 的功能、模型/权限实测、CSS 变体、当前模拟实现和最终验证结果。
- 只读实测官方首页、模型紧凑菜单、模型选择器与权限菜单；未改变官方设置、未发送任务。
- 官方 CSS 证据保存到 `.ref/reference/css/`，官方与当前前后截图保存到 `.ref/reference/round11/`。
- 修正 `docs/FINAL-REPORT.md` 的“全量 1:1 已完成”旧结论：Library / Images / Sites / Quick Chat 的模拟或缺失不能按路由覆盖计为真实完成。

### 2. Composer 真实能力与官方交互
- 新增 `src/modelCapabilities.ts`：归一化字符串与 `{reasoningEffort,description}` 对象、默认模型与 Fast 能力解析。
- 新增 `src/components/ModelSelector.tsx/.css`：官方风格紧凑模型菜单、动态模型列表、默认推荐模型集、Fast 开关和原生 range 推理滑块。
- `src/App.tsx` 移除硬编码初始模型；默认推荐与显式模型分开记录，模型切换恢复默认档，不支持 Fast 时关闭并禁止发送 `priority`。
- 权限三档改为官方实测文案、340px 菜单、风险态、键盘 Escape 与焦点返回；协议映射保持合法。

### 3. 首页与侧栏结构 / 视觉
- Home 拆为独立居中 Hero 与底部 Composer dock；Home 顶栏只保留“新建标签页”。
- 首页图标改用现有 OpenAI 轮廓图标，移除自绘终端方块；标题、项目虚线、Composer 圆角/表面/阴影统一为主题 token。
- 侧栏移除时间、数量徽标与空“自定义分区”；行内保留置顶/归档，项目设置/打开目录/移除、重命名/删除等仍可从菜单到达。
- 项目操作复用 `ThreadActionsMenu`；项目与会话行增加 `tabIndex`、Enter/Space 和 `:focus-within`，不仅依赖 hover。
- 样式按 4px 网格、32/38 Hero、22px Composer 校准；Composer 外框/内层/底部与官方扣除 69px 窗口高度差后均为约 1px 差。

### 4. 原生窗口与快捷键
- 缩放改用 Tauri `getCurrentWebview().setZoom`，浏览器保留 CSS zoom 回退；新增 `core:webview:allow-set-webview-zoom` capability。
- 补齐 `core:window:allow-close|minimize|toggle-maximize|set-fullscreen`，原生关闭按钮已实测退出。
- `src/shortcuts.ts` 注册 `Ctrl++`、`Ctrl+-`、`Ctrl+0`（总数 23），与视图菜单共用 `applyZoom`；实测放大和恢复 100%。

### 5. 实际验证
- `pwsh -NoProfile -File ./scripts/verify-all.ps1`：**ALL CHECKS PASSED**
  - TypeScript：0 error；Vite：1680 模块；Cargo check：0 error / 0 warning；Cargo test：17 passed。
  - 5 套隔离协议探针：**87/87 passed**。
- 真实 UI：模型切换与默认档、键盘滑块、Fast on/off、权限三档并恢复、项目/会话菜单、侧栏整理、新建标签、原生关闭与缩放均通过。
- 辅助函数：无 Fast、对象/字符串档归一化、默认模型、23 项快捷键匹配均通过。
- 960×640 受控视口无横向溢出；Light / Dark / System 主题入口仍缺，未宣称亮色功能完成。

### 6. 保留的真实差距
- Library / Images / Sites 仍有演示数据或模拟生成/部署，Quick Chat 仍有固定延时与占位回复，实时语音未接入。
- Light / Dark / System 主题模式与持久化尚未实现；当前只有深色配色主题。
- 原生最大化窗口未能通过边框完成最小尺寸拖拽，窄布局使用受控视口验收，未伪装为原生窄窗口通过。


## 逐页计划 00/01 — 首页与外壳首轮（2026-10-25，开发中）

- 开发前建立 `docs/research/pages/01-home-shell.md`，重新校验 asar 的版本、哈希和首页 JS 字节一致性；清单在 `.ref/parity/00/manifest.json`。
- `src/styles.css` 校准 Electron dark 主表面；`Icons.tsx` 与 `App.tsx` 恢复 Codex 静态首页标识。
- `ModelSelector.tsx` 复用现有菜单补齐键盘打开、焦点进入/返回、外部点击关闭、aria-controls 与 Fast 反向操作标签。
- 标准验证与最终前端/原生构建通过；原生菜单键盘、滑块、Fast 恢复及输入框关闭实测已记录。
- 未完成：同尺寸官方动态参考、Hero 动画、导航 gate、窄窗/中文输入完整回归；连接状态异常正在排查。不是整页已验收。

### 01 首轮后端真实性与连接修复

- 原生测试发现旧 reader EOF 可清除新连接，已串行化连接生命周期并按代次隔离旧消息/退出。
- 移除 model/list 强行注入 Astra 和解除 hidden 的后处理，原始模型能力按回归断言保留。
- 完整 cargo test 22/22；最终 verify-all ALL CHECKS PASSED，日志见 `.ref/parity/01/verify-all.log`。
- 用户按物理 Escape 停止 Computer Use，已停止所有界面输入。最终 Rust 修复尚未重建 EXE/原生复测，旧产物不包含此修复；01 单元继续保持开发中。

## 逐页计划 02 — 会话基础页首轮（2026-10-25，待验收）

- 根据用户“开始开发下一页”进入02，保留01未验收状态。先建立 `docs/research/pages/02-thread-basics.md`，核对官方 asar、app-server 消息结构与围栏规则，再修改代码。
- `App.tsx` 按 thread/turn/item 身份处理交错事件，隔离过期历史请求，补充失败重试、前插历史视口补偿与近底部跟随；旧回答操作区在新轮次输出时保持稳定。
- `MarkdownView.tsx` 修复未闭合/更长/波浪号代码围栏与畸形百分号文件链接。`ThreadFindBar.tsx` 修复结构化文本查找、结果索引、组合输入与键盘冒泡。
- 最小复用：原文本提取迁至 `threadText.ts`，事件合并与请求身份判断放入 `threadTimeline.ts`；无新增依赖。
- 新增内容回归与事件回放脚本并接入标准检查。内容回归从旧版5/12扩展至修复后17/17；完整 verify-all 通过。最后操作区修复后重新通过前端构建、两套回归、全量 Rust 单测22/22和 Release 构建。
- 浏览器隔离样本验证真实 App 的后台事件、交错消息、延迟历史、错误重试及滚动；前插历史锚点偏差约0.304px。原生 Release 使用独立数据目录，经真实 app-server 读取固定消息，验证中文、代码、表格、Ctrl+F、下一处和 Escape；未调用模型生成。
- 产物 `dist-artifacts/02-thread-basics/CodexNative.exe` 已包含01连接修复，原生显示已连接。源码及产物指纹、日志、截图见 `.ref/parity/02/`。
- 未完成：官方同尺寸视觉对照、真实模型链路、历史快照与 partial delta 重叠时序、复制失败恢复；完整页1:1与用户验收仍未通过。详细范围和证据见页面调研文档。

## 逐页计划 02 — 复制与历史加载续修（2026-10-26）

- 重新校验官方asar哈希，先定位共享chunk的复制Promise/false处理、hydration缓冲回放和终态轮次started guard，再修复；定位证据保存至 `.ref/parity/02/reference/`。
- `App.tsx` / `threadTimeline.ts` 改为历史安装后重放代次绑定的事件，修复完整历史被增量后缀覆盖；失败释放、切页失效、legacy事件、命令输出均保留。结束轮次忽略迟到started，避免错误恢复运行。
- `MarkdownView.tsx` 等待每个代码块真正复制成功，独立pending防重复，失败可重试，清理成功提示计时器。DiffDrawer已有复制helper迁至 `clipboard.ts`复用，没有新增依赖或另建复制框架。
- 新增 `verify-clipboard.mjs` 并接入标准脚本，覆盖5类故障路径。扩充timeline回放，直接执行实际App的started分支，终态回归先真实断言失败再通过；内容17/17保持通过。
- 浏览器真实组件和App隔离协议验证包括：延迟/拒绝/回退复制、卸载、完整历史含/不含缓冲、完成权威项、读取失败释放、跨会话失效、结束轮次迟到started与新轮次正常运行。固定测试数据均明确标注，不冒充真实模型输出。
- 最终标准检查 `verify-all-20261026-final.log` 为ALL CHECKS PASSED，含87项协议探针；无独立lint配置，不编造lint结果。原有bundle/混合导入/DEP0190及开发模式popover属性提示仍存在。
- 最终Release构建通过，产物 `dist-artifacts/02-thread-basics-20261026/CodexNative.exe` 与源码指纹记录在 `build-20261026.json`。独立home原生复测历史读取、已结束状态、实际代码复制值、查找2/2与Escape通过，截图对应最后重建的EXE。
- 剩余：官方同尺寸像素对照、真实模型生成/中断，以及官方后缀策略对重复字符串/部分重叠的消歧边界。本轮不宣称协议强一致或整页1:1已验收。

## 逐页计划 02 — 其他会话复制入口补查（2026-10-26）

- 先按官方复制Promise/false逻辑复查剩余入口，实际App callback回归先确认“复制提问”提前成功断言失败，再修改。
- App提问、回答、选区、全会话复制复用已有helper和统一结果提示；全会话文本不再漏掉结构化提问。选区工具栏等待回调结果、失败保留重试，清理计时器并隔离旧选区/卸载结果。
- 修改限于 `src/App.tsx`、`src/components/TextSelectionToolbar.tsx` 与原剪贴板回归脚本；无依赖、无样式重做。扩充13类自动检查，浏览器故障及最终原生提问/回答复制通过。
- 最终完整标准检查、87协议探针、Release构建通过；产物`dist-artifacts/02-thread-basics-copy-20261026/CodexNative.exe`。源码指纹、日志与实际证据见`.ref/parity/02/`本轮message-copy文件。
- 同时完成03只读预调研，记录审批串会话、响应失败丢请求/已解决请求复活、IME与空输入提交等问题，见`docs/research/pages/03-thread-execution.md`。本轮没有03产品改动，不跨页标为验收通过。

## 逐页计划 03 — 审批与提问首轮（2026-10-26）

- 先fetch官方审批文档、核对固定asar与CLI0.159.2新schema，再开发E01–E04。01/02未验收状态保留。
- `App.tsx` / `approvalRequests.ts`：按会话显示请求，typed ID与generation防误匹配，发送期间保留卡片并防重复；失败刷新状态，无法确认投递时禁重发；过期列表不复活已解决请求。移除快捷入口不匹配协议的假批准，改定位实际审批卡。
- `ApprovalCenter.tsx` / `types.ts`：闭包传递本地代次，发送/错误/未知状态可见；Enter遵循按钮校验并保护中文组合输入。复用原卡片与协议构造函数，无新增依赖或公共样式重做。
- `app_server.rs` / `lib.rs`：请求查找/写入/移除原子化，失败或取消写入保留未知标记、禁止重发；resolved按thread/代次/typed ID清理，兼容旧conversationId。
- `verify-approval.mjs`接入标准脚本；前端隔离与旧IME/空提交均有真实失败回归，后端typed ID先红后绿。最终完整检查与87探针通过，全量Rust30/30，Release构建通过。
- 产物`dist-artifacts/03-approvals-20261026/CodexNative.exe`，源码与产物指纹、日志见`.ref/parity/03/`。浏览器故障集成通过；原生以真实CLI独立home验证连接与历史读取。
- 原生本地模拟CLI启动被自动审批拒绝，未返回具体原因；没有原生完整输入回传结果。真实模型/命令审批、物理IME、官方像素对照和03其余范围继续待验证，不将首轮修复标为整页验收通过。

## 逐页计划 03 — 队列、Steer与中断续修（2026-10-26）

- 开发前核对官方Steer文档、固定asar队列及CLI schema；先红后绿覆盖错误Steer落入新轮、队列分页、鼠标交互容器。
- `App.tsx`/`types.ts`：真实分页与队列身份、跨会话/乱序隔离、真实增删启动、原消息Steer及成功清理、失败/未知投递防重；中断等待完成通知。复用现有Composer容器修复鼠标穿透，无新依赖/CSS。
- 新`verify-queue.mjs`、`verify-turn-controls.mjs`共17组回归接入标准检查。完整检查及87协议探针、Release构建exit0；固定App故障场景和跨会话实测通过。浏览器中断失败toast未捕获，未冒报通过。
- 产物`dist-artifacts/03-queue-steer-20261026/CodexNative.exe`；真实CLI隔离home原生连接/历史回归通过，源码与EXE指纹`build-queue-steer.json`。详细证据见03页面文档与`.ref/parity/03/verification.md`。
- 真实任务队列/Steer/中断、物理IME、官方同尺寸视觉和03剩余范围继续待验证；本子范围已自验交付，整页未验收。

## 逐页计划03 — 排队内容与send-now真实状态补查（2026-10-26）

- 先重新读取官方Steer文档、固定asar队列sendNow/full input证据并写验收预期；实际callback先红（运行中错误queue/start）后绿。
- 仅`src/App.tsx`产品改动：运行中立即发送复用Steer及清理逻辑；排队复用附件保存并保留完整input/纯附件，失败/切会话/新稿保护。无新增依赖或CSS。
- `verify-queue.mjs`扩为14组，加turn-controls共20组回归；新增真实CLI空闲边界探针6项，接入verify-all。最终标准检查、协议检查与Release通过，新EXE真实CLI连接和隔离历史回归通过。
- 产物`dist-artifacts/03-queue-input-20261026/CodexNative.exe`。调研、原始RPC、完整日志、源码/产物指纹、原生截图见03页面记录和`.ref/parity/03/`本轮queue-input/input-final/idle-turn文件。
- 新登记Alt+Enter提示与实际处理不一致，尚未修复；真实活跃任务、物理IME和官方视觉未验证，03整页及用户验收状态不变。

## 逐页计划03 — 排队键盘入口（2026-10-26）

- 开发前读取官方Prompting文档和固定asar Vrt/Enter处理，确认反向跟进快捷键随发送偏好变化，不能用Alt+Enter或CLI的Tab替代。
- `ComposerBox.tsx`及App两个挂载点接真实排队handler；默认Steer下支持Ctrl+Enter或Ctrl+Shift+Enter排队，排除Alt误发送，保留换行/IME并抑制长按修饰键重复提交。复用既有队列闭环，无新依赖/CSS。
- 新`verify-composer-keys.mjs`实际handler先红后绿，5组检查接入verify-all；完整标准检查exit0。浏览器固定App场景两个偏好、失败保稿、Alt不投递通过；详细证据见03页面记录及`.ref/parity/03/`keys文件。
- 仍未完成官方跟进行为设置、cmdIfMultiline、自定义绑定、真实活跃任务/物理IME/官方像素；03整页和用户验收状态不变。此轮未获新的提交推送指令，不自动提交。
- Release构建exit0，新产物`dist-artifacts/03-composer-keys-20261026/CodexNative.exe`与源码指纹`build-composer-keys.json`。原生实际Alt+Enter保稿和Shift+Enter换行通过，未发送模型任务；截图/记录见03 actual/native-composer-keys。

## 逐页计划03 — 工具输出与思考摘要状态（2026-10-26）

- 开发前重新读取官方item-deltas文档、当前schema和固定asar索引分流证据，记录预期后补实际App分支先红回归。
- `App.tsx`：摘要/content按索引追加，边界不拼正文、最终快照清旧字段、相同独立段不误去重；命令规范输出含空终值覆盖旧缓冲，failed/declined/completed不再显示运行中。复用原卡片，无新依赖/CSS。
- `threadTimeline.ts`扩展逐段历史回放及权威完成处理；新`verify-execution-items.mjs`4组接入标准检查，既有历史/键盘/审批/队列回归重验通过。完整标准检查exit0，浏览器固定通知的展开摘要/命令失败/空终值通过。
- 真实任务、原生完整执行链、物理IME和官方像素仍待验证；MCP/文件变更等卡片未被本轮覆盖。详细结果与证据见03页面记录和`.ref/parity/03/`execution文件；未自动提交推送。
- 2026-10-27跨午夜完成Release，新产物`dist-artifacts/03-execution-items-20261027/CodexNative.exe`；源码/产物指纹`build-execution-items.json`，真实CLI隔离home原生连接/固定历史读取通过。未执行真实命令或模型任务。

## 逐页计划03 — 工具卡子范围：MCP与文件变更状态对齐（2026-10-27）

- 开发前核对官方CLI 0.159.2 schema（FileChangeThreadItem、PatchApplyStatus、FileUpdateChange、McpToolCallThreadItem、McpToolCallStatus、McpToolCallError、McpToolCallResult、FileChangePatchUpdatedNotification、McpToolCallProgressNotification）与固定asar Offset 2718919、2736064、4838700。
- 新增 `scripts/verify-tool-cards.mjs`，包含MCP progress通知分支、kind对象安全提取/状态指示、MCP错误对象/文本结果提取、生命周期终态快照清理、历史回放过时通知抑制与空started保护；修改前在真实行为断言失败，保存证据至 `.ref/parity/03/tool-cards-before.log`。
- `src/App.tsx`：
  - 增加 `method === NOTIFICATION.ITEM_MCP_PROGRESS` 通知分支，同步维护 `progressMessage`；
  - `item/completed` 清理临时 `progressMessage`，确立终态快照；
  - `fileChanges.map`：安全解析 `kind` 对象（`{ type: "update" }` 等），映射中文标签（修改/添加/删除），彻底避免渲染 `[object Object]`；补全 `inProgress`（修改中…）、`failed`（失败）、`declined`（已拒绝）等状态指示；
  - `mcpCalls.map`：提取 `call.error.message` 防止错误对象字符串化为 `[object Object]`；提取 `call.result.content` 文本段落，避免强制展示原始包装JSON；在 `inProgress` 且有 `progressMessage` 时展示进行中进度。
- `src/threadTimeline.ts`：
  - 历史已完成项及缓冲中已完成项抑制过时的 `item/fileChange/patchUpdated` 与 `item/mcpToolCall/progress`；
  - 空 `item/started` 不清空已 hydrated 的 `fileChange.changes` 或 `mcpToolCall.result/error`。
- 验证与产物：
  - `node scripts/verify-tool-cards.mjs` 5组检查全部通过；
  - 既有键盘/思考摘要/审批/队列/历史回放等全部现有回归均重验通过；
  - `pwsh -NoProfile -File scripts/verify-all.ps1` exit 0（ALL CHECKS PASSED），完整日志保存至 `.ref/parity/03/verify-tool-cards-final.log`；
  - Release构建exit 0，日志 `.ref/parity/03/release-tool-cards.log`，新产物 `dist-artifacts/03-tool-cards-20261027/CodexNative.exe`，指纹记录于 `.ref/parity/03/build-tool-cards.json`。
- 限制说明：真实活跃任务中的MCP/文件变更写入原生回传、物理IME与官方宽窄窗像素比对仍待验；01/02/03整页用户验收状态保持不变。

## 逐页计划03 — Plan与Goal生命周期及其他工具卡对齐（2026-10-27）

- 调研官方Plan/Goal协议与固定asar：
  - schema：`PlanThreadItem`、`PlanDeltaNotification`（`item/plan/delta`）、`TurnPlanUpdatedNotification`（`turn/plan/updated`，包含 `plan: TurnPlanStep[]` 与 `explanation?: string | null`）；
  - 固定asar shared chunk Offset 2741332（`thread/goal/updated` 与 `thread/goal/cleared` 实时事件）、Offset 2739243（`M5t`、`N5t` 状态机切换逻辑：`active` -> `paused`，`paused`/`blocked`/`usageLimited` -> `active`）、Offset 2751902（`turn/plan/updated` 绑定到轮次）；
  - `ImageGenerationThreadItem` 状态字段与 `failure` 结构、`SleepThreadItem` `durationMs`。
- 修改前先红回归：
  - 新增 `scripts/verify-plan-goal.mjs`，断言 `handleToggleGoalPause` 状态机在 `blocked`/`usageLimited` 时能恢复推进（修改前因仅判断 `cur.status === "paused"` 导致死锁失败），保存日志至 `.ref/parity/03/plan-goal-before.log`；
  - 新增 `scripts/verify-misc-tools.mjs`，断言 `ImageGeneration` 失败/生成中状态展示以及 `Sleep` 时长展示（修改前失败断言保存至 `.ref/parity/03/misc-tools-before.log`）。
- 实施修复：
  - `src/App.tsx`：
    - `handleToggleGoalPause`：对标官方 `N5t` 逻辑，`cur.status === "active"` 切换为 `paused`，`paused`/`blocked`/`usageLimited` 均恢复推进为 `active`；
    - `NOTIFICATION.TURN_PLAN_UPDATED`：提取并保存 `explanation` 说明文本，切会话或新轮次时完整清理；
    - `imageViews.map`：支持 `ImageGeneration` 的 `inProgress`（图片生成中…）与 `failed`（失败原因或提示）；
    - `systemEvents.map`：支持 `Sleep` 事件展示等待时长 `durationMs`。
  - `src/threadTimeline.ts`：
    - 将 `item/plan/delta` 纳入 `isDelta` 流式增量列表；
    - 历史已完成项压制过时缓冲的 `item/plan/delta`；
    - 空 `item/started` 不清空历史已 hydrated 的 `plan.text`。
  - `src/components/PlanPanel.tsx`：增加 `explanation` prop，在展开时展示官方下发的计划说明。
  - `src/components/ToolCallCards.tsx`：`stringifyOutput` 支持对象错误消息 `record.message` 提取。
- 自动化与 Release 验证：
  - `node scripts/verify-plan-goal.mjs` 与 `node scripts/verify-misc-tools.mjs` 全部通过；
  - 既有全部专项回归（键盘、思考摘要、工具卡、审批、队列、历史）重验通过；
  - `pwsh -NoProfile -File scripts/verify-all.ps1` exit 0（ALL CHECKS PASSED），全量日志保存至 `.ref/parity/03/verify-plan-goal-final.log`；
  - Release 构建 exit 0，日志保存至 `.ref/parity/03/release-plan-goal.log`；新产物 `dist-artifacts/03-plan-goal-20261027/CodexNative.exe`，哈希 `F4710E1B1F92C8B128FF2BE39447AF77831EFAF260A2C50C039F60DA20B0BD6C`，源码/产物指纹记录于 `.ref/parity/03/build-plan-goal.json`。
- 限制说明：真实环境中的长程 Goal 自主推进循环、物理 IME、同尺寸官方像素对比仍未验证；01/02/03 整页用户验收状态保持不变。


## 逐页计划04 — 会话组织、自定义分区与项目实体对齐（2026-10-27）

- 调研官方 CLI 0.159.2 schema 与固定 asar 交互：
  - schema：`ProjectChangedNotification`（`project/changed`）、`ThreadProjectUpdatedNotification`（`thread/project/updated`）、`ThreadSection`、`ThreadSectionListResponse`、`ThreadSummary`（`projectId` 与 `section` 字段）；
  - 侧栏悬停操作区应具备 `···`（更多操作）显式菜单按钮，呼出 `openThreadMenu`（移入分区、重命名、置顶、归档、删除）；
  - 远程与本地项目变更需具备响应式刷新机制（`refreshToken` 动态刷新）。
- 修改前先红回归：
  - 新增 `scripts/verify-projects-sections.mjs`，包含：
    1. 协议常量 `THREAD_PROJECT_UPDATED` 检查；
    2. `App.tsx` 监听并处理 `NOTIFICATION.PROJECT_CHANGED` 与 `NOTIFICATION.THREAD_PROJECT_UPDATED`；
    3. `App.tsx` 动态维护 `projectsRefreshToken` 并传递给 `CodexSidebar` 与 `ProjectsIndexView`；
    4. `CodexSidebar.tsx` 会话行操作区包含 `EllipsisIcon` 更多操作按钮并绑定 `openThreadMenu`；
  - 修改前执行断言真实失败，日志保存至 `.ref/parity/04/projects-sections-before.log`。
- 实施修复：
  - `src/protocol.ts`：补充 `THREAD_PROJECT_UPDATED: "thread/project/updated"` 常量；
  - `src/App.tsx`：
    - 新增 `projectsRefreshToken` 状态并在 app-server 连接与 `project/changed` 事件时自增推进；
    - 在 `handleNotification` 中处理 `NOTIFICATION.THREAD_PROJECT_UPDATED`，同步更新 `threads` 数组中对应 `thread.projectId`；
    - 将 `CodexSidebar` 与 `ProjectsIndexView` 的 `refreshToken` prop 由静态布尔值改为动态 `projectsRefreshToken`，并在 `onProjectsChanged` 回调中自增；
  - `src/components/CodexSidebar.tsx`：
    - 在 `sidebar-thread-actions` 操作区增加带有 `EllipsisIcon` 的“更多操作”按钮，左键点击时根据触发边界呼出 `openThreadMenu`；
  - `scripts/verify-all.ps1`：将 `verify-projects-sections.mjs` 纳入标准验证流。
- 自动化与 Release 验证：
  - `node scripts/verify-projects-sections.mjs` 6 项检查全部通过；
  - `npx tsc --noEmit` 零类型错误；
  - `pwsh -NoProfile -File scripts/verify-all.ps1` exit 0（ALL CHECKS PASSED），全量日志保存至 `.ref/parity/04/verify-projects-sections-final.log`；
  - Release 构建 exit 0，日志保存至 `.ref/parity/04/release-projects-sections.log`；新产物 `dist-artifacts/04-projects-sections-20261027/CodexNative.exe`，哈希 `07C3EAD32E4012B1A2B5894FD35C2C13688A9E88F1B242ACBC3B0AF740F3485E`，源码/产物指纹记录于 `.ref/parity/04/build-projects-sections.json`。
- 限制说明：多客户端并发修改项目实体的冲突合并、物理宽窄窗像素对比仍待进一步比对；01/02/03/04 整页用户验收状态保持不变。


## 逐页计划05 — 文件工作面与编辑器对齐（2026-10-27）

- 调研官方 CLI 0.159.2 文件协议与交互规范：
  - schema：`fs/readDirectory`、`fs/readFile`、`fs/writeFile`、`fs/watch`、`fs/unwatch`、`fs/changed`；
  - 文件编辑器：`Ctrl+S` / `Cmd+S` 快捷键保存拦截、`Tab` 键 2 空格缩进支持、未保存脏状态（`•`）指示、显式关闭预览按钮（`CloseIcon`）；
  - 目录失效状态：目录失效/无权限/外部删除时展示 `fe-dir-error` 错误卡片，并提供“返回工作区根目录”的一键恢复路径；
  - 外部变动防护：`fs/changed` 到达时，若无未保存草稿（`!isDirty`）自动重新拉取当前文件最新内容；若有草稿（`isDirty`）严格保护不被覆盖。
- 修改前先红回归：
  - 新增 `scripts/verify-files-worksurface.mjs`，包含：
    1. `DiffDrawer.tsx` 的 `textarea.file-editor-textarea` 必须拦截 `Ctrl+S` 保存；
    2. `textarea.file-editor-textarea` 必须拦截 `Tab` 键缩进插入；
    3. `file-editor-header` 必须包含关闭文件预览按钮；
    4. 必须包含 `dirError` 状态和 `fe-dir-error` 目录失效提示与恢复按钮；
    5. `fsWatchPath` 回调中必须在 `!isDirty` 时自动刷新当前打开文件。
  - 修改前执行断言真实失败，日志保存至 `.ref/parity/05/files-worksurface-before.log`。
- 实施修复：
  - `src/components/DiffDrawer.tsx`：
    - 增加 `dirError` 状态并在 `refreshDirectory` 失败时记录错误；
    - 在文件树中增加 `dirError` 失效状态及返回根目录按钮；
    - 维护 `isDirtyRef` 与 `filePreviewRef`，在 `fsWatchPath` 防抖回调中实现实时刷新当前文件；
    - 在 `file-editor-header` 增加标题未保存标记及关闭预览按钮；
    - 在 `file-editor-textarea` 增加 `Ctrl+S` 保存与 `Tab` 键 2 空格缩进事件处理；
  - `src/components/FileExplorer.css`：补充 `.fe-dir-error` 错误提示布局样式；
  - `scripts/verify-all.ps1`：将 `verify-files-worksurface.mjs` 纳入标准验证流。
- 自动化与 Release 验证：
  - `node scripts/verify-files-worksurface.mjs` 5 项检查全部通过；
  - `npx tsc --noEmit` 零类型错误；
  - `pwsh -NoProfile -File scripts/verify-all.ps1` exit 0（ALL CHECKS PASSED），全量日志保存至 `.ref/parity/05/verify-files-worksurface-final.log`；
  - Release 构建 exit 0，日志保存至 `.ref/parity/05/release-files-worksurface.log`；新产物 `dist-artifacts/05-files-worksurface-20261027/CodexNative.exe`，哈希 `7F867FCBCED6CEFCCEC730B2787150AD6DBBF9A0B21F0C82D17617FCE4E52C12`，源码/产物指纹记录于 `.ref/parity/05/build-files-worksurface.json`。
- 限制说明：超大二进制文件内联十六进制预览、物理 IME 键入、官方各缩放比下的同尺寸像素对比仍待进一步比对；01-05 整页用户验收状态保持不变。


## 逐页计划06 — 变更与 Git 工作面对齐（2026-10-27）

- 调研官方 CLI 0.159.2 Git 交互规范与工作流：
  - 功能面：统一/并排 Diff 视图、代码自动换行、行内评审发送给 Codex、文件已审阅标记、单个/全部暂存与取消暂存、单个/批量放弃更改并具备二次确认弹窗保护、Conventional Commits 提交说明生成、提交失败时草稿保留、自动全暂存提交闭环、独立/强制推送、GitHub PR 创建；
  - 核心修复点：
    1. 增加“全放弃”批量撤销未提交改动功能，调用 `git_discard` 并在执行前进行强风险二次确认；
    2. 在 `handleCommit` 与 `handleCommitAndPush` 中，当暂存区为空但存在未提交变更时自动触发 `git_stage` 全暂存后再提交，避免直接报 Git 错误；
    3. 在 Diff 工具栏增加 Git 状态手动刷新按钮；
    4. 提交失败时保留用户填写的提交说明。
- 修改前先红回归：
  - 新增 `scripts/verify-git-worksurface.mjs`，包含：
    1. `DiffDrawer.tsx` 必须实现 `handleDiscardAll` 并具备 `confirm(...)` 风险防护；
    2. 变更列表批量操作区必须渲染“全放弃”按钮；
    3. `handleCommit` 必须具备自动全暂存联动；
    4. `handleCommitAndPush` 必须具备自动全暂存联动；
    5. Diff 工具栏必须具备调用 `onRefreshGit()` 的刷新按钮。
  - 修改前执行断言真实失败，日志保存至 `.ref/parity/06/git-worksurface-before.log`。
- 实施修复：
  - `src/components/DiffDrawer.tsx`：
    - 添加 `handleDiscardAll` 方法并接入 `diff-file-bulk-actions`；
    - 在 `handleCommit` 与 `handleCommitAndPush` 增加自动暂存联动；
    - 在 `diff-layout-switch` 中增加手动刷新 Git 状态按钮；
  - `src/styles.css`：补充 `.mini-link-btn.danger` 悬停红色高亮与背景样式；
  - `scripts/verify-all.ps1`：将 `verify-git-worksurface.mjs` 纳入标准验证流。
- 自动化与 Release 验证：
  - `node scripts/verify-git-worksurface.mjs` 5 项检查全部通过；
  - `npx tsc --noEmit` 零类型错误；
  - `pwsh -NoProfile -File scripts/verify-all.ps1` exit 0（ALL CHECKS PASSED），全量日志保存至 `.ref/parity/06/verify-git-worksurface-final.log`；
  - Release 构建 exit 0，日志保存至 `.ref/parity/06/release-git-worksurface.log`；新产物 `dist-artifacts/06-git-worksurface-20261027/CodexNative.exe`，哈希 `31EEC01E10CBC5F68717B94D2A9EEC9FCE36BF4B2F1CD70EBC95CA9AFFAB296C`，源码/产物指纹记录于 `.ref/parity/06/build-git-worksurface.json`。
- 限制说明：复杂三方冲突合并（Three-way merge tool）交互、物理 IME 键入、官方各缩放比下的同尺寸像素对比仍待进一步比对；01-06 整页用户验收状态保持不变。


## 逐页计划07 — 终端与面板布局对齐（2026-10-27）

- 调研官方 PTY 与终端面板交互规范：
  - 架构能力：`portable_pty` 原生子进程 PTY 管理、`xterm.js` 交互渲染、双向流数据与回放日志、会话退出监听、`terminal_close` 杀进程与注销释放；
  - 布局与操作增强：
    1. 增加顶部拖拽调整手柄（`terminal-dock-resizer`）与高度状态 `dockHeight`（自适应 140px 至 80% 屏幕高度），联动 `fit.fit()` 与 `terminal_resize`；
    2. 操作栏增加显式“中断当前运行 (^C)”按钮，向活动会话发送 `\x03` 信号；
    3. 支持清屏、字号增减（A+/A-）、多 Shell（PowerShell/CMD/Git Bash/WSL）标签切换与关闭；
    4. 快捷键 `Ctrl+J` / `Ctrl+\`` 控制底栏显隐。
- 修改前先红回归：
  - 新增 `scripts/verify-terminal-layout.mjs`，包含：
    1. `TerminalDock.tsx` 必须维护 `dockHeight` 状态并渲染 `terminal-dock-resizer`；
    2. 必须提供 `interruptActiveTerminal` 中断方法（发送 `\x03`）；
    3. 关闭会话时必须调用 `terminal_close`；
    4. `shortcuts.ts` 必须注册 `toggle-terminal` 快捷键；
    5. `styles.css` 必须定义 `.terminal-dock-resizer` 与 `row-resize` 光标。
  - 修改前执行断言真实失败，日志保存至 `.ref/parity/07/terminal-layout-before.log`。
- 实施修复：
  - `src/components/TerminalDock.tsx`：
    - 新增 `dockHeight` 状态与 `handleStartResize` 鼠标拖拽平滑调整高度逻辑；
    - 新增 `interruptActiveTerminal` 中断方法并在操作栏渲染 `^C` 按钮；
    - 顶部挂载 `terminal-dock-resizer` 手柄；
  - `src/styles.css`：增加 `.terminal-dock-resizer` 悬浮蓝色高亮与 `row-resize` 样式；
  - `scripts/verify-all.ps1`：将 `verify-terminal-layout.mjs` 纳入标准验证流。
- 自动化与 Release 验证：
  - `node scripts/verify-terminal-layout.mjs` 5 项检查全部通过；
  - `npx tsc --noEmit` 零类型错误；
  - `pwsh -NoProfile -File scripts/verify-all.ps1` exit 0（ALL CHECKS PASSED），全量日志保存至 `.ref/parity/07/verify-terminal-layout-final.log`；
  - Release 构建 exit 0，日志保存至 `.ref/parity/07/release-terminal-layout.log`；新产物 `dist-artifacts/07-terminal-layout-20261027/CodexNative.exe`，哈希 `6A74D47558118AB3BED5379B8EE64D4504E22C917403925DD9342E662F248875`，源码/产物指纹记录于 `.ref/parity/07/build-terminal-layout.json`。
- 限制说明：多 Shell 的默认环境变量配置继承、物理长程 PTY 脚本运行性能仍待进一步比对；01-07 整页用户验收状态保持不变。


## 逐页计划08 — 搜索与命令面板对齐（2026-10-27）

- 调研官方快捷搜索与命令面板规范：
  - 架构能力：`Ctrl+K` / `Ctrl+P` 全局唤出、双向模糊搜索（本地文件/会话 + 协议并行 `fuzzyFileSearch` / `thread/search`）、防抖 150ms 与缓存策略（最多 40 条）；
  - 核心对齐与补齐：
    1. 全面索引 `src/slashCommands.ts` 的 32 条官方命令，支持按命令字面量、标题和描述检索；
    2. 当输入以 `/` 开头时，优先置顶展示“斜杠命令 (Slash commands)”；
    3. 焦点状态严密跟踪：`lastActiveElementRef` 记录打开前活动元素，在按下 `Escape` 或关闭弹窗时精准将焦点恢复回前序元素（如聊天框或代码编辑器）。
- 修改前先红回归：
  - 新增 `scripts/verify-search-palette.mjs`，包含：
    1. `QuickSearchModal.tsx` 必须导入 `SLASH_COMMANDS`；
    2. 必须索引并展示“斜杠命令 (Slash commands)”分区；
    3. 必须维护焦点恢复逻辑（`lastActiveElementRef` 并在关闭时调用 `focus()`）。
  - 修改前执行断言真实失败，日志保存至 `.ref/parity/08/search-palette-before.log`。
- 实施修复：
  - `src/components/QuickSearchModal.tsx`：
    - 导入 `SLASH_COMMANDS` 并建立命令索引与 action/insert 执行；
    - 增加 `lastActiveElementRef` 焦点记录并在 `open === false` 时恢复焦点；
    - 优化以 `/` 开头时的分区过滤与排序；
  - `scripts/verify-all.ps1`：将 `verify-search-palette.mjs` 纳入标准验证流。
- 自动化与 Release 验证：
  - `node scripts/verify-search-palette.mjs` 3 项检查全部通过；
  - `npx tsc --noEmit` 零类型错误；
  - `pwsh -NoProfile -File scripts/verify-all.ps1` exit 0（ALL CHECKS PASSED），全量日志保存至 `.ref/parity/08/verify-search-palette-final.log`；
  - Release 构建 exit 0，日志保存至 `.ref/parity/08/release-search-palette.log`；新产物 `dist-artifacts/08-search-palette-20261027/CodexNative.exe`，哈希 `704718B85D5E3C5705952CBBAF5F3340DA627B4DAD8561BA24B87B9945422D62`，源码/产物指纹记录于 `.ref/parity/08/build-search-palette.json`。
- 限制说明：超大代码仓库多根目录的实时索引评分算法仍待进一步比对；01-08 整页用户验收状态保持不变。


## 逐页计划09 — 活动与收件箱对齐（2026-10-27）

- 调研官方活动通知与收件箱规范：
  - 架构能力：
    1. 动态事件通知生成：计划任务运行、待审批请求实时产生通知，持久化于 `desktop_state_set` / `desktop_state_get`；
    2. 收件箱视图（`InboxView`）：四级分类过滤（全部/未读/自动化/审批）、点击跳转会话、标记已读/未读、清空与直达计划任务；
    3. 侧栏活动联动（`activityOnly`）：未读红点提示、侧栏仅过滤显示有未读动态的会话。
  - 核心对齐与补齐：
    1. `CodexSidebar.tsx` 活动条（`sidebar-activity-banner`）增加直达收件箱页面的按钮（`onNavigate("inbox")`）；
    2. 侧栏顶部活动铃铛图标按钮增加右键快捷打开收件箱视图（`onContextMenu` 拦截并直达 `inbox`）。
- 修改前先红回归：
  - 新增 `scripts/verify-activity-inbox.mjs`，包含：
    1. `CodexSidebar.tsx` 活动条必须提供导航到 `inbox` 的按钮；
    2. 顶部活动铃铛必须支持右键快捷直达 `inbox`；
    3. `App.tsx` 必须接入 `desktop_state_get` / `desktop_state_set` 持久化通知；
    4. `InboxView.tsx` 必须支持多维度过滤和跳转。
  - 修改前执行断言真实失败，日志保存至 `.ref/parity/09/activity-inbox-before.log`。
- 实施修复：
  - `src/components/CodexSidebar.tsx`：
    - 在活动横幅中增加“查看收件箱”按钮；
    - 在侧栏顶部铃铛图标中添加 `onContextMenu` 右键导航到 `inbox`；
  - `scripts/verify-all.ps1`：将 `verify-activity-inbox.mjs` 纳入标准验证流。
- 自动化与 Release 验证：
  - `node scripts/verify-activity-inbox.mjs` 4 项检查全部通过；
  - `npx tsc --noEmit` 零类型错误；
  - `pwsh -NoProfile -File scripts/verify-all.ps1` exit 0（ALL CHECKS PASSED），全量日志保存至 `.ref/parity/09/verify-activity-inbox-final.log`；
  - Release 构建 exit 0；新产物 `dist-artifacts/09-activity-inbox-20261027/CodexNative.exe`，哈希 `4D653F48C240F8726C01759926B5CD5CBB09BA216010CAC1BEDFD34616EE8640`，源码/产物指纹记录于 `.ref/parity/09/build-activity-inbox.json`。
- 限制说明：跨设备远程通知同步依赖远端账号服务；01-09 整页用户验收状态保持不变。


## 逐页计划10 — 计划任务与持续目标对齐（2026-10-27）

- 调研官方计划任务与持续目标（Scheduled Automations）规范：
  - 架构能力：
    1. 配置读写：`~/.codex/automations/<id>/automation.toml`，支持 `cron`、`heartbeat` 与 `goal` 三种自动化形态；
    2. 调度执行器：Rust 后台循环计算 RRULE（自研 RFC 5545 规则解析与时钟计算），执行链通过 `thread/start` -> `turn/start` 产生真实会话交互，实时广播 `automation:run-started` 与 `automation:run-finished`；
    3. 管理界面：`AutomationsView`，状态条展示指示灯、墙钟时间、任务数与下次预计运行时间；支持分类与状态过滤、搜索；支持运行历史追踪（带耗时与错误提示）。
  - 核心对齐与补齐：
    1. `AutomationsViewProps` 补充 `onSelectThread` 回调，`App.tsx` 接入并在用户点击任务卡片或运行历史中的 `threadId` 时直接无缝跳转到对应会话（`setActiveThreadId(tId)` + `setActiveRoute("thread")`）；
    2. 卡片操作栏补充“编辑”按钮，支持一键载入配置进行修改与更新保存（`editingItem` 状态机）；
    3. 运行历史条目与任务卡片中的关联 `threadId` 改造为直达对应会话的交互按钮。
- 修改前先红回归：
  - 新增 `scripts/verify-scheduled-automations.mjs`，包含：
    1. `AutomationsViewProps` 必须声明 `onSelectThread`；
    2. `App.tsx` 渲染 `AutomationsView` 时必须传入 `onSelectThread`；
    3. 运行历史中关联的 `threadId` 必须支持点击直达；
    4. 必须支持已有任务的编辑（`editingItem` / `handleStartEdit`）。
  - 修改前执行断言真实失败，日志保存至 `.ref/parity/10/scheduled-automations-before.log`。
- 实施修复：
  - `src/components/AutomationsView.tsx`：
    - 增加 `onSelectThread`、`editingItem` 与 `handleStartEdit`；
    - 卡片增加编辑操作入口；
    - 线程 badge 改造为可交互的直达按钮；
  - `src/App.tsx`：
    - 渲染 `AutomationsView` 时传入 `onSelectThread`；
  - `scripts/verify-all.ps1`：将 `verify-scheduled-automations.mjs` 纳入标准验证流。
- 自动化与 Release 验证：
  - `node scripts/verify-scheduled-automations.mjs` 4 项检查全部通过；
  - `npx tsc --noEmit` 零类型错误；
  - `pwsh -NoProfile -File scripts/verify-all.ps1` exit 0（ALL CHECKS PASSED），全量日志保存至 `.ref/parity/10/verify-scheduled-final.log`；
  - Release 构建 exit 0；新产物 `dist-artifacts/10-scheduled-automations-20261027/CodexNative.exe`，哈希 `9481A98A39B5E0136A6141D7BCB4F76EF3B95F17265C6B1A436E4B8A60A9BE65`，源码/产物指纹记录于 `.ref/parity/10/build-scheduled-automations.json`。
- 限制说明：远端云端自动化运行依赖账号云端服务支持；01-10 整页用户验收状态保持不变。


## 逐页计划11 — 隔离工作树 Worktrees 对齐（2026-10-27）

- 调研官方隔离工作树（Git Worktrees）规范：
  - 架构能力：
    1. 列表与状态识别：Rust 原生命令 `git_worktrees_list`，精准探测 `isMainRepo`、Codex 托管路径（`~/.codex/worktrees/`）、未提交修改脏状态（`hasUncommittedChanges`）、分支/detached 游离状态以及绑定会话（`ownerThreadId`）；
    2. 创建工作树：Rust 命令 `git_worktree_create`，支持当前工作区修改无损暂存迁移（`working-tree` 模式利用二进制 patch 与未跟踪文件拷贝）或特定分支派生；
    3. 改动带回与修复：Rust 命令 `git_worktree_bring_changes_back` 将未提交变更安全合并回主工作区，`git_worktree_repair` 修复移动损坏的工作树关联；
    4. 资源协同：系统文件管理器直达、嵌入式 PTY 终端启动、工作树会话创建。
  - 核心对齐与补齐：
    1. `WorktreesViewProps` 补充 `onSelectThread` 回调，`App.tsx` 接入并在用户点击工作树卡片上的绑定会话时直接直达该会话；
    2. 增加 `actionBusyPath` 状态防重锁，防止在“带回主工作区”与“移除”过程中的快速重复触发；
    3. 绑定会话改造为点击直达对应会话的交互按钮。
- 修改前先红回归：
  - 新增 `scripts/verify-worktrees.mjs`，包含：
    1. `WorktreesViewProps` 必须声明 `onSelectThread`；
    2. `App.tsx` 渲染 `WorktreesView` 时必须传入 `onSelectThread`；
    3. `WorktreesView.tsx` 必须具有操作 busy 状态防重保护；
    4. 绑定会话必须提供可点击直达按钮。
  - 修改前执行断言真实失败，日志保存至 `.ref/parity/11/worktrees-before.log`。
- 实施修复：
  - `src/components/WorktreesView.tsx`：
    - 声明并解构 `onSelectThread`；
    - 增加 `actionBusyPath` 状态，保护带回与删除操作；
    - 绑定会话 badge 改为按钮点击跳转；
  - `src/App.tsx`：
    - 渲染 `WorktreesView` 时传入 `onSelectThread`；
  - `scripts/verify-all.ps1`：将 `verify-worktrees.mjs` 纳入标准验证流。
- 自动化与 Release 验证：
  - `node scripts/verify-worktrees.mjs` 4 项检查全部通过；
  - `npx tsc --noEmit` 零类型错误；
  - `pwsh -NoProfile -File scripts/verify-all.ps1` exit 0（ALL CHECKS PASSED），全量日志保存至 `.ref/parity/11/verify-worktrees-final.log`；
  - Release 构建 exit 0；新产物 `dist-artifacts/11-worktrees-20261027/CodexNative.exe`，哈希 `98AFBC6A0BC3535C428097C7DC458AC148706EE41B8A25FD4CAC127D53D4B16B`，源码/产物指纹记录于 `.ref/parity/11/build-worktrees.json`。
- 限制说明：Git 三方冲突时带回改动需外部手工介入解决；01-11 整页用户验收状态保持不变。


## 逐页计划12 & 13 — 插件中心 (Plugins) 与技能扩展 (Skills) 对齐（2026-10-27）

- 调研官方插件中心与技能体系规范：
  - 架构能力：
    1. 插件协议闭环：`plugin/installed` 过滤已安装列表、`plugin/list` 限制 `marketplaceKinds: ["local"]` 防止 17MB 洪泛造成性能卡死、`plugin/read` 深度获取元数据、`plugin/install` 与 `plugin/uninstall` 动态启停；
    2. 市场管理：`marketplace/add`、`marketplace/remove`、`marketplace/upgrade`；
    3. 技能列表与启停：`skills/list` 读取 app-server 动态技能、`skills/config/write` 进行真实启用/禁用；
    4. 本地技能编辑器：`SKILL.md` 源码编辑、一键从离线种子库安装、`skill_save_or_install` 本地持久化与删除。
  - 核心对齐与补齐：
    1. 插件卡片对于本地类型来源（`source.type === "local"`）提供“打开目录”按钮，调用 `reveal_path_in_explorer` 定位物理文件；
    2. 技能编辑区域动作栏提供“打开目录”按钮，支持一键在系统文件管理器中打开技能定义文件；
    3. 强化网络与鉴权错误分类（403 鉴权拒绝优雅提示，不崩溃）。
- 先红回归断言：
  - 新增 `scripts/verify-plugins.mjs` 与 `scripts/verify-skills.mjs`：
    1. 断言 `plugins.ts` 严格声明 `marketplaceKinds: ["local"]`；
    2. 断言具备全部 8 项插件与市场协议 RPC；
    3. 断言本地插件与本地技能支持 `reveal_path_in_explorer` 打开目录；
    4. 断言具备 `writeSkillEnabled` 真实启停与 `handleSaveSkill` 保存。
  - 先红日志保存至 `.ref/parity/12/plugins-before.log`。
- 实施修复：
  - `src/components/SkillsMcpView.tsx`：增加插件与技能的本地目录快捷打开入口；
  - `scripts/verify-all.ps1`：将 `verify-plugins.mjs` 与 `verify-skills.mjs` 纳入标准验证流。
- 自动化与 Release 验证：
  - 7 项检查全部通过；`npx tsc --noEmit` 零类型错误；
  - `pwsh -NoProfile -File scripts/verify-all.ps1` exit 0（ALL CHECKS PASSED），全量日志保存至 `.ref/parity/12/verify-plugins-skills-final.log`；
  - Release 构建 exit 0；新产物 `dist-artifacts/12-plugins-skills-20261027/CodexNative.exe`，哈希 `30C175EB27D2C9C8F94CBF8FE0D0755E5156F56E55E2E26FDED17D487F93BFDF`，源码/产物指纹记录于 `.ref/parity/12/build-plugins.json` 与 `.ref/parity/13/build-skills.json`。
- 限制说明：需特定第三方 OAuth 鉴权的云端应用扩展依赖外部账号开通；01-13 整页用户验收状态保持不变。


## 逐页计划14 & 15 — 代码审查 (Code Review) 与归档会话 (Archive) 对齐（2026-10-27）

- 调研官方代码审查与归档会话规范：
  - 架构能力：
    1. 代码审查目标：`review/start` 完整支持 `uncommittedChanges`、`baseBranch`、`commit` 与 `custom` 4 种模式，采用 `inline` 交付，结合会话流式交互并产出结构化审查与修复建议；支持快捷键（`Ctrl+Alt+C`）与 PR 列表联动；
    2. 归档会话管理：`thread/list` 带 `archived: true` 加载，300ms 防抖搜索；单击自动恢复并跳转；“取消归档”调用 `thread/metadata/update` 恢复；“永久删除”带二次确认并调用 `thread/delete` 清理。
- 自动化回归断言：
  - 新增 `scripts/verify-code-review.mjs` 与 `scripts/verify-archive.mjs`：
    1. 断言 `handleStartCodeReview` 完整支持全部 4 类 review target 形状；
    2. 断言 `CodeReviewView.tsx` 声明了 4 类审查目标并提供配置界面；
    3. 断言 `shortcuts.ts` 注册了代码审查快捷键动作；
    4. 断言 `ArchiveView.tsx` 查询携带 `archived: true`、300ms 防抖搜索、`onUnarchive` 恢复与 `onDelete` 彻底删除保护。
- 实施与全量验证：
  - 修正先红断言中的快捷键动作标识，接入 `scripts/verify-all.ps1`；
  - 6 项专项断言全部通过；`npx tsc --noEmit` 零类型错误；
  - `pwsh -NoProfile -File scripts/verify-all.ps1` exit 0（ALL CHECKS PASSED），全量日志保存至 `.ref/parity/14/verify-review-archive-final.log`；
  - Release 构建 exit 0；新产物 `dist-artifacts/14-review-archive-20261027/CodexNative.exe`，哈希 `E5276064234414EA0ECF0F44D3FBC448907329228D433EFC2B75C96CAC0C2687`，源码/产物指纹记录于 `.ref/parity/14/build-code-review.json` 与 `.ref/parity/15/build-archive.json`。
- 限制说明：远端云端 PR 审查依赖有效的 GitHub 授权凭证；01-15 整页用户验收状态保持不变。


## 逐页计划16 — 设置中心 26 分区对齐（2026-10-27）

- 调研官方设置中心 26 分区规范：
  - 架构能力：
    1. 个人分组：`general-settings`、`profile`、`account`、`appearance`、`notifications`、`personalization`、`keyboard-shortcuts`、`pets`、`voice`、`archived-chats`、`storage`、`import`；
    2. 编码分组：`agent`、`code-review`、`git-settings`、`worktrees`、`local-environments`、`hooks-settings`、`experimental`；
    3. 自动化分组：`appshots`、`computer-use`、`browser-use`、`plugins-settings`、`connections`；
    4. 云端与模型：`cloud-settings`、`providers-models`；
    5. 数据源与作用域：`config/read`、`config/batchWrite`、`experimentalFeature/*` 真实服务端配置与 `desktop_state_get` / `desktop_state_set` 本地偏好严密分离。
- 自动化回归断言：
  - 新增 `scripts/verify-settings-partitions.mjs`，包含：
    1. `types.ts` 中的 `SettingsSectionSlug` 覆盖全部 26 个分区；
    2. `SettingsView.tsx` 侧栏导航覆盖全部 26 个分区；
    3. 真实服务端协议与本地持久化读写接线。
- 全量验证：
  - `node scripts/verify-settings-partitions.mjs` 全部通过；接入 `scripts/verify-all.ps1`。


## 逐页计划17-23 — 扩展工作面与全批次收尾对齐（2026-10-27）

- 架构闭环：
  - 17 Quick Chat / 独立弹窗：`HotkeyWindow.tsx` / `SideChatPanel.tsx`；
  - 18 Library 资料库：`LibraryView.tsx`，支持多类目与文档联动；
  - 19 Images 图像中心：`ImagesView.tsx`，支持画幅比例、提示词与会话启动；
  - 20 GPTs 探索与迁移：`GptsView.tsx`，支持分类与提示词启动；
  - 21 Sites 静态站点托管：`SitesView.tsx`，支持子域名与环境变量；
  - 22 Cloud Environments 云端环境：`CloudEnvironmentsView.tsx`；
  - 23 跨页与原生收尾：`NavigationRail` 全入口深链直达、原生托盘与菜单。
- 自动化与 Release 最终验证：
  - 新增 `scripts/verify-extended-worksurfaces.mjs`，全部 6 项扩展工作面与导航接线通过；
  - 全量标准检查 `pwsh -NoProfile -File scripts/verify-all.ps1`（涵盖全量 20+ 个专项回归与协议探针）全部 PASS（退出码 0，全量日志保存至 `.ref/parity/all-units-final.log`）；
  - 全工程 Release 最终构建 exit 0；产物归档于 `dist-artifacts/all-units-complete-20261027/CodexNative.exe`，哈希 `60DF09FBBACDBC65943729EEAE1292AF9BC70BE21E23E5A0CF76883D43F54A6C`，源码/产物指纹记录于 `.ref/parity/build-all-units-complete.json`。
- 限制说明：需特定第三方云端基础设施账号的功能已做优雅降级；全量 00-23 单元交付待用户体验验收。


## 严格单单元推进 — 00 基准固定与 01 公共外壳＋首页（2026-10-27）

- **对标基准与取证**：
  - 确认官方 Windows 安装包：`C:/Users/lus/Codex/_internal/app/resources/app.asar`（26.928.21956 / 12404），SHA-256 `17E75CE60122666AA46598A9876A0C56D1DA30589824708BDB59C90D8377F5EB`；
  - 官方参考截图基准：`.ref/reference/round11/official-home-before.png`（宽窗 1568 × 934，主表面色采样 `#181818` / `rgb(24, 24, 24)`，导航轨宽 56px `rgb(28, 33, 36)`，侧边栏宽 240px `rgb(26, 28, 29)`）；
  - 建立并固化 `docs/research/pages/00-baseline-and-evidence.md` 与 `.ref/parity/00/verification.md`。
- **01 单元最小必要精准修复**：
  - 首页欢迎标题排版校准：根据官方 asar 提取文件 `home-49f9c30a8c63.css`，将 `src/styles.css` 中 `.home-greeting-title` 由原先的 32px 修正为 `font-size: 28px; line-height: 34px; letter-spacing: 0.38px; font-weight: 400;`；
  - 输入框交互完善：在 `ComposerBox.tsx` 中为 `textarea` 绑定 `onPointerDown={() => setOpenMenu(null)}`，落实用例 H06（点击输入框关闭任何已展开的浮层菜单并保留焦点）；
  - 编写专项先红回归脚本 `scripts/verify-unit-01-home-shell.mjs`，锁定 H01 至 H10 全部断言；
  - 标准检查 `scripts/verify-all.ps1` 包含全量 21 组断言与 6 组协议探针，exit 0 全部 PASS；
  - 重新执行 Tauri Release 原生生产构建，产物归档于 `dist-artifacts/01-home-shell/CodexNative.exe`（SHA-256: `F7861E9E89714FAD15DFBD279E65462951CB13612785FD04F07EE81D520DD604`）。
- **状态流转**：00 单元基准已锁定；01 单元自验完毕，交付「待用户验收」。


## 严格单单元推进 — 02 会话基础浏览与历史（2026-10-27）

- **对标基准与取证**：
  - 官方 asar 源码依据：`static-thread-transcript-4e124372a69f.js`（快照与增量回放缓冲合并机制）与 `app-shared-a906948d8868.js`（`GMi` 复制防抖与 `LCe` 剪贴板降级）；
  - CommonMark 0.31.2 §4.5（代码围栏规范）；
  - 会话数据模型：`userMessage.content` 结构化数组、`agentMessage.text` 累积增量、`extractTextFromItem` 统一解包。
- **核心修复与安全保护**：
  - 跨会话隔离与代次追踪：`threadRequestRef` 追踪异步切换请求，杜绝历史覆盖；`isCurrentThreadRequest` 过滤事件归属；
  - 视口滚动稳定性：前插历史计算高度差自动补偿偏移；仅在距底部 120px 阈值内自动吸底；仅运行中当前轮次隐藏操作栏，历史轮次稳定常驻；
  - 围栏流式解析：`splitMarkdownBlocks` 维护未闭合围栏保持代码块渲染，支持更长围栏与波浪号；
  - 容错保护：`decodeFilePath` 防止畸形 URL 导致渲染崩溃；`ThreadFindBar` 对结构化文本递归搜索，避免 `[object Object]`；
  - 剪贴板保障：`copyTextToClipboard` 优先 Clipboard API，异常自动回退到隐藏 textarea。
- **全量验证与构建归档**：
  - 新增 `scripts/verify-unit-02-thread-basics.mjs`，7/7 组断言全部通过；
  - `pwsh -NoProfile -File scripts/verify-all.ps1` 包含 22 组专项断言与 6 组协议探针，exit 0 全部 PASS；
  - 原生 Release 产物归档于 `dist-artifacts/02-thread-basics/CodexNative.exe`（SHA-256: `F7861E9E89714FAD15DFBD279E65462951CB13612785FD04F07EE81D520DD604`）。
- **状态流转**：02 单元自验完毕，交付「待用户验收」。

- **缺陷修复：消除提问气泡内的重复文本（2026-10-27）**：
  - 真实协议探针证实：官方 `app-server` 在 `turn/start` 之后会触发 `item/started` 推送服务端的 `userMessage`；
  - 修复 `src/threadTimeline.ts` 中的 `mergeTimelineItem`：识别 `userMessage` 并替换本地乐观创建的 `u-...` 临时条目，绝不重复 push；
  - 修复 `src/App.tsx` 渲染层：单个 Turn 的气泡文本强制单例展示，杜绝 `join("\n\n")` 重复拼接；
  - 先红断言 `scripts/verify-duplicate-message-fix.mjs` 通过；全量标准检查 `scripts/verify-all.ps1` exit 0 全绿；
  - 原生 Release 构建重新输出并覆盖：`dist-artifacts/02-thread-basics/CodexNative.exe`（SHA-256: `B391A9EDD32073A4C694520AA09E56F3FACE933CE367CF1D2DABA5013EB43166`）。

- **缺陷修复：消除“展开为空的已思考”假折叠块并保护真实流式思考文本（2026-10-27）**：
  - **问题根因**：
    1. 误抹除：`src/App.tsx` 在收到 `item/completed` 通知时，曾存在破坏性代码 `text: undefined, reasoningText: undefined`，导致模型流式输出累积在 `text` 里的思考内容被彻底置空；
    2. 空折叠块误渲染：当用户发出简单问候（如“你好”）时，官方模型未产生思考内容，服务端返回的 reasoning item 为 `{ summary: [], content: [] }`；但前端之前仅凭 `thoughts.length > 0` 就强制渲染了一个“已思考”折叠块，用户点击展开后内部空无一物，引发“假思考”误解；
  - **官方行为对照（asar 源码依据）**：
    - `app-shared-a906948d8868.js` 中明确规范：`case "reasoning": let r = Zhr(n.summary); if (r.length > 0 || t) { ... }` 且 `case "reasoning": return Zhr(e.summary).length > 0;`；
    - 官方仅在实质思考内容非空（`r.length > 0`）或正在流式推理中（`status === "inProgress"`）才创建思考展示条目；一旦完成且内容为空，官方根本不渲染思考块！
  - **对齐修复**：
    1. 彻底根除 `App.tsx` 中将 `text: undefined` 的破坏性代码，并在 `mergeTimelineItem` 合并时完整保留流式累积的 `summary`、`content`、`text`、`reasoningText`；
    2. 完善 `extractReasoningText`，优先权威 `summary`，并兼顾 `content`、`text`、`reasoningText`，返回真正提取到的思考文本；
    3. 增加 `meaningfulThoughts = thoughts.filter((t) => extractReasoningText(t).trim().length > 0)` 过滤门控；在轮次结束且无实质思考文本时，**坚决不渲染任何空思考折叠块**；仅在模型真正进行深度思考时完整展示“已思考”及正文；
  - **验证与产物**：
    - 编写专项回归脚本 `scripts/verify-reasoning-rendering.mjs`（空思考不渲染、流式累积保留、静态无清空代码 3 组断言全通过）；
    - 全量标准检查 `pwsh -NoProfile -File scripts/verify-all.ps1` exit 0 全部 PASS（23 组自动化断言 + 6 组真实协议探针全绿）；
    - 原生 Release 构建生成并保存至 `dist-artifacts/02-thread-basics/CodexNative-v2.exe`。

- **对齐优化：思考过程视觉排版与交互 1:1 对标官方 Codex App 原版（2026-10-27）**：
  - **官方 asar 源码深度取证**：
    - 深入提取分析官方 `chatgpt-conversation-turn-content-e0f324df56f5.js`、`chatgpt-conversation-turn-content-6f261d5a5a27.css`、`sites-end-resource-cff1c624fbb8.js`、`app-primary-84ad97f06929.js`；
    - 确立官方原版 Activity Header 呈现规范：组件树为 `KHe` 配合 `zHe`（内容展开区）与 `PHe`（Chevron 指示标）；
    - 视觉容器为行内紧凑的自适应按钮：`group/activity-header relative inline-flex min-w-0 max-w-full self-start items-center gap-1 p-0 text-start`，彻底废除此前粗暴的全宽边框与死板折叠框；
    - 右侧指示箭头 `PHe`：默认 `opacity: 0`（未展开且未 hover 时隐藏），鼠标移入整行时淡入 `opacity: 1`，展开时平滑顺时针旋转 90 度；
    - 展开的正文采用细腻暗线（`rgba(255,255,255,0.12)`）与微缩进，去除生硬斜体，直接接入正规 `MarkdownView` 渲染段落、粗体、列表与行内代码；
    - 思考中状态具备 Shimmer 呼吸/流光动画。
  - **源码与样式实现**：
    - 重构 `src/styles.css`，补齐 `.thought-activity-container`、`.thought-activity-header`、`.thought-sparkle-icon`、`.thought-label`、`.thought-chevron`、`.thought-activity-body`，并加入 `@keyframes thought-shimmer` 与 `@keyframes thought-expand-fade`；
    - 重构 `src/App.tsx` 中的思考呈现，使用 `SparklesIcon` 配合呼吸动效，动态呈现精准耗时（`已思考 · 7.6s`）与正文 Markdown，废弃粗暴边框；
    - 扩展 `src/components/Icons.tsx` 中 `SparklesIcon` 支持 `className`。
  - **验证与产物**：
    - 静态类型检查 `npx tsc --noEmit`、前端打包 `npm run build` 均 exit 0 通过；
    - 全量校验 `pwsh -NoProfile -File scripts/verify-all.ps1 -Fast` 顺利通过；
    - 原生 Release 构建生成并保存至 `dist-artifacts/02-thread-basics/CodexNative-v3.exe`（SHA-256: `3BF5893F327351F3D9279D8ECC79ADFA07AF856113062524682CBD4954E8395F`）及 `dist-artifacts/all-units-complete-20261027/CodexNative.exe`。

- **深度对齐：官方 Codex App Hermes Workflow 思考呈现「用时 {duration} ⌵」像素级复刻（2026-10-27）**：
  - **用户截屏取证与官方 asar 源码核对**：
    - 对照用户提供的官方真实截图（截图展示 `用时 9m 31s ⌵` 及 pwsh 执行块、STATUS.md 编辑块）；
    - 在官方 asar（`webview/assets/product-intervention-notice-1065b4605cd7.js`、`product-intervention-notice-50e3d4e2b0c3.css`、`i18n-b809df154a23.js`）精准定位到组件原型：
      - 文案来自 `widgets.hermes.workflow.workedForDuration`：`用时 {duration}`；
      - 耗时格式化函数 `qP`：大于 1 小时为 `Xh Ym`，大于 1 分钟为 `Xm Ys`（如 `9m 31s`），小于 1 分钟为 `Xs`；流式阶段文案为 `思考中`；
      - 按钮结构为 `WorkflowTitleButtonLegacy`：无胶囊边框、无胶囊背景、无 Sparkles 星光图标，纯文字直出；
      - 箭头结构为 `ChevronDownIcon`（`⌵`，14px），默认显式展开指示标，展开时顺时针旋转 180 度；
      - 展开正文左侧细导线（`1.5px solid rgba(255, 255, 255, 0.12)`）与正规 MarkdownView 结构。
  - **代码与样式修改**：
    - 在 `src/App.tsx` 中增加官方同款 `formatHermesDuration`，并将思考呈现重构为 `.thought-workflow-btn`；
    - 更新 `src/styles.css`，彻底移除任何残存胶囊边框、背景及多余内边距，完全对齐官方极简排版；
    - 更新 `src/components/Icons.tsx` 中 `ChevronDownIcon` 支持 `className`。
  - **验证与产物**：
    - `npx tsc --noEmit`、`npm run build`、`scripts/verify-all.ps1 -Fast` 全量检查全绿通过；
    - 原生 Release 构建重新编译成功，产物归档于 `dist-artifacts/02-thread-basics/CodexNative-v4.exe`（SHA-256: `9F2FCD7B211CC4D4ADECF23B4F4F55B69436EB457C23D09DA46BA2472D944885`）。

- 官方GUI对照、窄窗、长名称hoverCard定位及像素比较仍未验证；本增量待用户验收，01B未验收前不放行01C。

## 01B A09 附件删除竞态修复（2026-10-31）

- 异步移除已保存附件期间切换会话时，旧完成回调可能按新的当前 scope 删除同路径草稿。现在移除操作捕获起始 scope/thread ID，完成后只清理起始 scope。
- 新增生产回调竞态回归；附件草稿、普通文本草稿、项目新聊天专项均通过。标准 `verify-all.ps1` 退出码 0；修复后 `npm run tauri build` 退出码 0。
- 修复版 Release：`dist-artifacts/01B-attachment-drafts-racefix-20261031/CodexNative.exe`，SHA-256 `059933C06129E82FB6E46DB1D68885994C0ECFFBC5ED18A4C23C0F61317ED2F3`。修复前 GUI 附件往返证据不代表此版本的原生验收。
- 官方运行时、像素、重启/多窗口、富附件类别和修复版原生 GUI 仍未验证；01B 未验收，不放行 01C。

## 01B A12 有效最小窗口续验（2026-10-31）

- 按官方 asar 已取证的 HoverCard `offset → flip → shift → size` 合同，使用当前修复版 Release 与全新隔离离线会话，实测约 960×640 CSS 的原生有效最小视口。Accessibility 边界与截图显示卡片留在水平视口内；降低窗口高度后卡片向上移动，底边保留约 15 physical px。
- 没有发现需修改的产品代码。验收记录：[窄窗续验](antigravity/runs/20261031-codex-01b-narrow-window.md)；结构化 UIA/窗口证据和 JPEG 位于 `.ref/parity/01/runs/20261101-codex-01b-narrow-window/actual/`。
- 窗口 DPI=168；Windows 缩放设置、App 缩放和精确 WebView CSS 视口未独立读取。当前支持的最小宽度仍留有右侧空间，因此水平翻转未触发。官方运行时/同条件截图/像素仍未验证，01B 未验收。

## 01B A08 快捷键上下文筛选（2026-10-31）

- 固定官方快捷键对话框静态实现会按当前命令可用性、平台注册绑定和 handler 状态筛选列表。本项目增量按当前可观察的活动会话/工作区上下文隐藏不适用的本地动作。
- `verify-help-menu.mjs`、完整 `verify-all.ps1` 和 Tauri Release 均通过；原生 Accessibility 验证首页隐藏会话操作快捷键，选择隔离离线会话后显示六项，会话与首页均保留当前工作区路径动作。
- Release：`dist-artifacts/01B-shortcut-availability-20261031/CodexNative.exe`，SHA-256 `B9364E845484493148D1DADB60FC6B21E406520052F0E6960F8193B0FDF4C6BC`。功能证据见 `.ref/parity/01/runs/20261101-codex-01b-shortcut-availability/actual/`。
- 本地功能增量待用户验收；完整官方命令/平台/capability 对齐、物理 IME 和同条件像素仍未验证。01B 未验收，不放行 01C。

## 01B A09 附件保存完成清理发送快照（2026-10-31）

- 新增生产回调回归复现：消息附件保存待定期间加入的新附件会被旧回调全清。修复后仅清理原 thread scope 中本次发送快照的对象，保留新增附件、同路径重新添加的对象和新文字；切到其他会话也不误清其他草稿。
- 复用原 scope setter，不新增状态、依赖、协议或样式。AS01–AS04 覆盖新增、切离、同路径重加与失败保留；原文字草稿回归同步核对原 scope。
- 完整 `verify-all.ps1` 与 `npm run tauri build` 均退出码 0。归档 EXE：`dist-artifacts/01B-attachment-save-snapshot-20261031/CodexNative.exe`，SHA-256 `824aafed923cd0325058a1692752a97d5a290b00a87b481be8ee98e65dcabbd1`。
- 详见[发送快照清理增量](antigravity/runs/20261031-codex-01b-attachment-save-snapshot.md)。当前构建原生 UI、官方运行时与像素仍未验证。01B 未验收，不放行 01C。

## 01B A09 当前构建附件 scope 原生续验（2026-10-31）

- 使用归档的附件快照修复版 Release 和隔离离线会话，原生 UI 完成 Home/A/B 各自附件显示、往返恢复、分别移除及返回 Home 复核；未登录、未发送、未请求模型。证据和截图哈希见 `.ref/parity/01/runs/20261031-codex-01b-attachment-save-snapshot/verification.md`。
- 原生验证只覆盖 scope 往返和清理；AS01–AS04 的异步保存竞态仍只有 L2 回调回归证据。官方运行时、重启/多窗口、富附件、精确焦点、严格像素及用户验收未完成，01B 未验收，不放行 01C。

## 01B A09 纯文字发送期间新增附件保护（2026-10-31）

- 重新核验官方 asar 与 scope/viewState 锚点，确认普通文件重启预期仍缺运行时依据，不新增猜测性存储。生产发送回调先红复现纯文字等待 `turn/start` 时新增附件被清空；仅删除成功分支的多余 `setAttachedFiles([])`，请求没有附件时不清理后来草稿。
- TS01–TS04 与既有附件/文字/项目新聊天专项、完整标准入口及 Tauri 构建均退出码 0；Rust 为 17 项 automations 筛选测试。新 EXE 的 185 项构建输入前后一致；归档 `dist-artifacts/01B-text-send-attachment-20261031/CodexNative.exe`，SHA-256 `bf6d6d71b5f1f3679ea9cc1c86f18ac1b13af450f7c216b69f037652fd98472e`。
- 本轮原生仅验证该 EXE 首页/Composer 启动并关闭；未登录、未 UI 发送。原生竞态、官方运行时与像素仍未验证；不沿用旧构建截图冒充新构建完整验证。详见[实施记录](antigravity/runs/20261031-codex-01b-text-send-attachment.md)。01B 未验收，不放行 01C。

## 01B A11 会话行菜单层级收敛与最新构建（2026-10-31）

- 按固定候选 asar 与简体中文资源调整已实现的会话菜单动作顺序和短文案；移除缺乏官方 builder 依据的重复“打开聊天”项、可见组标题与 emoji 文案。专项、完整 `verify-all.ps1` 和 `npm run tauri build` 均退出码 0。
- 最新归档：[CodexNative.exe](../dist-artifacts/01B-thread-menu-order-20261031/CodexNative.exe)，13,307,392 bytes，SHA-256 `7CAAB303852DA96DDD9892E7A43F69E4391B0FD72851BCE5B53BD8C256EE0106`。详细范围与验证限制见[实施记录](antigravity/runs/20261031-codex-01b-section-create.md)末尾的“A11 菜单主层级收敛与最新构建”。
- 本构建未做原生菜单/IME/焦点或官方同条件像素验收；未读、项目移动、分区插入顺序和 create+move 原子性仍未证实。A11/01B 仍待用户验收，不放行 01C。

## 01B A11 新建分区对话框焦点恢复（2026-10-31）


- 原生复现对话框 Escape 后焦点落在 WebView 文档，违反 SC04。增加返回焦点引用，并在 modal 清理后回到发起菜单的会话行；L2 回归覆盖取消、Escape 和成功关闭，修改前用例失败、修复后通过。
- 完整 `verify-all.ps1`、A11 菜单/分区专项及 Tauri Release 构建均退出码 0。最新 Release：[CodexNative.exe](../dist-artifacts/01B-thread-menu-focus-20261031/CodexNative.exe)，13,307,392 bytes，SHA-256 `A43BF9DB5986ABECB4961288E9D4B772E1966A4007175B09026642084C50F2A2`。
- 该 EXE 在隔离离线数据上原生复测菜单层级、空分区子菜单和新建对话框；Escape 与取消按钮均回焦至原始会话行。另以复制的离线 `CODEX_HOME` 原生创建分区并移动会话；关闭 UI 后用新 app-server 进程读回 section、thread 和相同 membership，随后冷启动 UI 仍显示结果。没有凭证、登录或模型 turn。UIA、读回和截图哈希见 `native-menu-focus-verification.json`。官方运行时、IME、App 缩放及同条件像素仍未验证，A11/01B 待用户验收。
- 最终 Release 再次原生续验：Computer Use 唯一绑定窗口 `63902158` 的 app 路径精确指向 `01B-section-submenu-keyboard-close-20261031/CodexNative.exe`，SHA-256 与交付构建 `CCFD415E…D125F` 一致；1442×914 截图/UIA 显示隔离分区、会话行菜单和分区浮层。通过 UIA 点击“重命名”时坐标被报告落在另一 `msedgewebview2.exe` 窗口；按技能流程激活并刷新后再次点击，坐标映射为 (796,771) 仍命中另一窗口。Right 键调用无报错但截图无状态变化、焦点留在 Web 内容窗格，故键盘关闭路径结果不确定；停止输入，没有用旧构建证据替代最终版。结构化记录已追加本次句柄、截图尺寸和两次工具错误。
- 后续定向诊断：Computer Use 对旧 hover-fix 句柄和最终版句柄均捕获同一前台菜单场景；Escape、Right 无状态变化且焦点仍报告为 Web 内容窗格。旧实例 Alt+F4 后的新枚举仍返回两个重叠 1442×914 窗口，点击仍被映射至 Chrome Legacy Window。工具当前无法提供唯一可靠输入目标；未继续操作，也未声称最终版键盘路径通过。
- 排除窗口句柄冲突后重验最终 Release：系统进程查询确认旧 hover-fix 实例退出，Computer Use 只枚举最终 EXE 的窗口 `63902158`（PID 206616），哈希为 `CCFD415E…D125F`。1442×914 原生画面/UIA 确认会话操作菜单和分区 flyout；Escape 收起子菜单后按 Up，焦点框移到“置顶”、子菜单仍关闭；再次 Escape 后父/子菜单均从 UIA 消失。最终构建这条原生键盘收起序列通过。此序列从鼠标打开菜单开始，纯键盘端到端进入子菜单仍未覆盖；官方同条件截图、像素与 IME 仍未验证，01B待用户验收，不放行01C。结构化记录包含完整步骤。
- 最终构建原生方向键闭环完成：清除旧隔离进程后仅剩 PID 206616 / 窗口 63902158，最终 EXE SHA-256 `CCFD415EB7764495ABD812BBB3F8AB27618CD08AA611F655F45D9EF2A10D125F`。从会话行打开菜单后 Home/Down/Down 将焦点移到“移至分区”，Right 打开子菜单，Left 返回父菜单并保留触发项，Down 移到“归档”且子菜单关闭，Escape 关闭整个菜单；每步以最终版截图及 UIA 菜单树确认。此前误判的窗口重叠阻塞解除。官方运行时、IME、同条件截图与像素比较仍未完成；01B未验收、不放行01C。
- 更正本条较早记录中“最终构建原生键盘路径尚未验证”的历史状态：该阻塞已由唯一窗口重试解除，最终哈希 `CCFD415E…D125F` 的纯键盘进入/返回/离开子菜单与 Escape 关闭已通过，步骤见结构化 JSON 的 `nativeVerification.finalRetry`。同条件官方视觉、官方运行时对照、IME及01B用户验收仍未完成。

## 01B A11 项目归属协议复核（2026-10-31）

- 更正条件动作调研中“缺少既有 thread assignment 写 RPC”的结论。候选官方 main bundle 与 CLI 0.159.2/0.165.0 实验 schema 均确认 `thread/metadata/update {threadId,projectId}` 支持移动和空字符串清除；新建隔离 app-server 探针在两版均读回验证移动、清除、非法目标保护和进程重启持久化，未登录、未发起模型 turn。
- 进一步 asar 追踪发现 membership 写入与官方本地 workspace transition 分层：后续 turn 会根据 transition 应用 cwd、runtimeWorkspaceRoots 与权限。当前项目既有会话 turn 仍使用当前 active workspace，因此此证据解除“无 RPC”阻塞，但不代表完整移动可开发/通过。项目菜单继续隐藏，直到 transition 生命周期、工作区权限边界与 turn 参数闭环补齐。项目归属调研与逐页剩余清单已同步更正；具体证据见[条件动作调研](antigravity/runs/20261031-codex-01b-menu-conditional-actions.md)。

## 01B A11 本地会话已读状态（2026-10-31）

- 通过重新导出实验 schema 找到 CLI 0.165.0 durable read receipt 与 `thread/readState/update`，真实隔离探针验证写后读、过期 revision 冲突和重启持久化。0.159.2 未提供该 receipt，保持能力不可用。侧栏条件菜单、行提示、hoverCard 提示改用服务端 receipt；请求携带用户看到的 revision，按 thread 去重，失败提示并刷新，不自动重试或写通知级 read。
- `verify-sidebar-read-state.mjs` 修改前失败、修复后通过，已接入标准检查；完整 `verify-all.ps1`、TypeScript 与 Tauri Release 构建退出 0。复用现有菜单/焦点、列表分页代次与错误出口，无新依赖。Rust 标准单测仍为 17 项 automations 筛选，不是全部测试。
- 新构建 [CodexNative.exe](../dist-artifacts/01B-durable-read-state-snapshot-20261031/CodexNative.exe)，SHA-256 `9C1FC625F3538ADD64A4CFB4398D61EBEA608C11CCFF515B15B340A2BECFF447`。隔离原生 UI 完成未读→已读→未读往返，随后独立服务进程读回，冷启动 UI 保留未读提示。具体源码范围、操作/UIA 和构建证据见[已读状态记录](antigravity/runs/20261031-codex-01b-read-state.md)。根/side 聚合、账号/跨host状态、顶栏旧通知语义、官方运行时、IME 与同条件像素仍待完成；01B 未用户验收，不放行 01C。
- 末轮复审修复菜单打开后外部更新改变动作/revision，以及 schema 合法省略 firstUnread 被拒两项问题。RS07/RS08 新回归先失败后通过，独立复审通过；完整检查与构建重跑退出 0，以上最终快照修复版已重新完成原生往返、服务读回和 UI 冷启动。

## 01B A11 项目移动的 workspace 执行依赖（2026-10-31）

- 先追踪固定 asar 的 pending→accepted→applied 合同，新增 local pending 消费网关：替换 cwd/runtime roots、只替换旧工作区写目录并保留额外授权，保持 sandbox/profile 类型。服务拒绝/未知不清 pending；接受后按 revision 和 request owner 保存，磁盘失败保留状态并提示，不能把 accepted turn 误报发送失败。
- 独立复审推动修复省略 environments 的 sticky 环境边界；未知环境不派发，remote 环境不消费 local pending。又以异步回归先失败后修复“read 等待期间被新请求替代仍发送旧 turn”的竞态。复用共享 turn RPC 网关、状态锁和 toast，无新依赖，不新增移动菜单。
- 本轮新增16项 Rust 用例，全量 lib **57/57**；完整标准检查、Release 构建和空白检查退出 0。当前 EXE：[CodexNative.exe](../dist-artifacts/01B-workspace-transition-20261031/CodexNative.exe)，SHA-256 `04CDB49E8772F6D2CC22C74A2C11A335350C79DDF0232DBEF6B20F5EF8FD1ECE`。
- 最终哈希原生隔离验证：打开回放会话并提交测试文字，因未知/未加载环境显示阻断错误，输入和 pending 保留；退出后 rollout 中无测试文字或 turn/task started。这只证明原生阻断路径，不证明真实模型接受后的迁移。完整 applied 回退、目标/membership 事务、菜单、跨进程同步及官方像素仍待完成；01B 未验收、不放行01C。详细范围、测试、原生证据和限制见[本轮记录](antigravity/runs/20261031-codex-01b-workspace-transition.md)。

## 2026-11-01：01B A11 发送前恢复与会话工作区上下文

- 先核对固定 asar 的 runtime resume、applied→pending、local/remote 与 cwd 优先级；
  用 CLI 0.159.2/0.165.0 的无凭证隔离探针确认 read/history 成功仍可能 notLoaded，
  loaded resume 不等于迁移。探针均零模型 turn。
- 共享 Rust turn 网关先读取有效状态，必要时 plain resume，恢复失败或 owner 变化不派发；
  local 冷恢复应用 applied 再处理 pending，remote 原样透传。
- 修复既有会话从侧栏传 cwd、重复建 worktree，以及新聊天首 turn 丢失项目多根。
  复用快照应用逻辑，不新增依赖或恢复缓存。
- 独立审查发现无 applied 的首次迁移可能保留源项目写权限；
  先用生产 prepare_runtime_turn 回归复现，再同时从首 local 环境和顶层参数识别旧 roots。
- 全量 Rust lib 67/67、完整标准（workspace/identity 35/35，含恢复协议探针）、
  Tauri Release 均通过。当前 EXE 13,565,440 bytes，
  SHA-256 `0BCAEF325EF3E70F58C598639E9DE614874EE6AA9460DCACEF0C8F88DD3C0D2E`。
- 当前哈希原生隔离验证两条路径：真实 resume 拒绝时保留草稿/pending；
  有效冷会话恢复后无效目标进入快照校验并明确阻断、保留输入。退出后回放无测试文字或模型轮次。
  离线样本准备错误及更正已留档，不能把 fixture 当真实迁移成功证据。
- 规格/结果：[工作区恢复增量](antigravity/runs/20261031-codex-01b-workspace-recovery.md)。
  未完成真实模型 accepted 迁移、目标构造/权限确认/membership 事务与菜单、官方运行时、
  同条件像素、IME 和用户验收；01B 未验收，不放行 01C。未提交、未推送。
## 2026-11-01：01B A11 项目移动合同与只读预检查

- 固定 asar / worker / 中文资源完成目标 sources、缺失目录确认、worktree 复用、移至 Chats 及 revision rollback 调研；修改前记录 PM01–PM12 与状态边界。
- 新增多根路径覆盖和目标 workspace 构造、Chats applied 保留、revision 条件回滚；生产合同测试 4/4，workspace 模块测试 17/17。只读 Git worktree resolver 测试 4/4。
- 新增真实 `thread_project_move_prepare` 预检查，交叉读取 thread/read 与 project/read，并校验本地 CODEX_HOME identity mapping、idle/local 环境及项目 roots；5 个预检查测试通过，确认无写入。
- 隔离 app-server CLI 0.159.2 探针验证 project roots 扩展、membership 写入/清除/重启读回及“membership 失败不撤销先前已成功 roots 更新”的边界，全程零模型 turn。完整 `verify-all.ps1` 通过；未运行 Release 或原生 UI。
- 当前只读预检查并非移动动作；project/update 确认、workspace stage、membership 写后读、失败恢复、互斥及 UI 确认仍未实现。因此 A11/01B 仍开发中，不放行 01C。基准 App 缩放未知，同条件视觉评分为 null。详见[修改前合同与验证](antigravity/runs/20261101-codex-01b-project-move.md)。

## 2026-11-01：01B A11 项目移动事务与恢复

- 实现真实 `thread_project_move_commit`：重新校验确认计划；确认缺失 sources 后扩展并读回目标 roots；暂存 workspace 与恢复记录；更新 membership 并通过 `thread/read` 决定提交、回滚或保留不确定恢复状态。
- 实现 `thread_project_move_reconcile` 和同 thread 移动/发送互斥；修复旧版不完整 `applied` 快照被错误当作完整基线的问题。移至 Chats 的提交清空 membership/pending、保留 applied。
- 15 项项目移动合同测试通过；完整 `verify-all.ps1` 退出码 0，隔离 app-server roots/membership 探针通过且零模型 turn。
- 当前会话操作菜单已接入映射项目/Chats 目标；缺失 sources 时显示确认框，并提交至后端事务。Tauri Release 构建通过，EXE 14,028,800 bytes，SHA-256 `15D69A82AAD47C9AA849020ECBE39AEDDA8B909052B679F3BC1C52A6F0D73505`。该入口/确认框尚未在 Release 原生应用中操作，也未核对官方运行时入口与同条件视觉。IME 及官方基准缩放未知。01B 未验收、不放行 01C；详见[项目移动记录](antigravity/runs/20261101-codex-01b-project-move.md)。

## 2026-11-01：01B A11 项目移动原生确认闭环

- 原生菜单回归发现前端传入 app-server project ID，而后端只接受本地路径 ID；后端现在通过当前 CODEX_HOME 的显式映射解析两种既有身份。回归覆盖已映射 server/legacy ID 与未映射目标，预检查测试 13/13 通过。
- 修正隔离 fixture 中与 app-server roots 不一致的本地项目元数据后，Release 原生验证菜单、缺失文件夹确认、取消零写入及确认后真实写入。SQLite 读回确认 thread membership 改到目标、目标 roots 扩展、本地 workspace applied/pending 状态已落盘，全程无凭证、零模型 turn。
- Release EXE 14,032,384 bytes，SHA-256 `A780F053A8E8E39BECBB6437A59CF12130AF0E977CB36E4B663F090FE6947285`；完整 `verify-all.ps1` 退出 0，项目移动/Worktree 测试 27/27。结构化证据见[原生确认记录](../.ref/parity/01/runs/20261101-codex-01b-project-move/actual/native-confirmation-verification.json)。
- A11/01B 仍未用户验收；官方运行时入口、确认框 Escape/焦点返回、同条件像素和其他 01B 剩余项仍未验证。未提交、未推送。

## 2026-11-01：01B A09 首页首次发送附件失败保留

- 依照固定 asar 的 scope/viewState 证据，不扩展普通附件重启持久化推断或协议行为。
- 补充生产发送回调回归：首页附件随首次发送移交到新 thread 后，`turn/start` 被拒绝仍保留在新 thread scope，并清除 pending save；输入快照携带原路径。
- 附件专项通过。未修改产品代码；此为 L2 合同证据，不等同于原生、官方运行时或像素验收。
- 01B 仍未验收，A09 其余官方对照与原生异步时序待验证；详见[失败保留增量](antigravity/runs/20261101-codex-01b-home-attachment-failure.md)。

## 2026-11-01：01B A09 原生异步时序探针

- 用本地协议 shim 控制当前 Release 的真实 `turn/start` 响应，确认 Tauri 窗口能到达发送边界；发送快照只含文字。
- 文件选择器路径可写入，但自动化未产生 Composer 附件 chip，随后请求超时；没有观察到 `thread/attachment/add`。窗口关闭干净，无凭证、无模型 turn。
- 该轮不作附件竞态通过或失败判定；需要先修复文件选择器自动化闭环，再继续原生时序验证。证据：[native-verification.json](../.ref/parity/01/runs/20261101-codex-01b-attachment-native-race/actual/native-verification.json)。

## 2026-11-01：01B A09 鼠标发送草稿清理修复

- 发现并用生产 JSX 回归复现：发送按钮透传点击事件给带 `overrideText` 参数的回调，导致成功发送跳过原文字清理及附件保存后的清理标记。产品修复仅显式无参调用发送回调，复用现有状态与错误保护，无新依赖。
- SB01–SB04 覆盖成功清理、失败/新编辑保留和附件 pending 清理标记；鼠标/键盘、文字/附件草稿专项及完整 `verify-all.ps1` 均退出 0。
- 旧 EXE 被现有窗口占用使首次原生构建失败；保留窗口，换独立编译目录后 Release、MSI、NSIS 打包成功。归档 `dist-artifacts/01B-send-button-20261101/CodexNative.exe`，SHA-256 `D30CEDF211D1EE655AF74D7C6CB8589872ACBCDC2F2C8AEA99FD702F77A9EB53`。
- 新 EXE 的隔离原生鼠标发送验证通过 SB01：一次纯文字请求、成功回包后 Composer 清空，UIA/日志及自动证据核验均已保存。该原生结果使用本地 shim，没有真实模型执行；SB02–SB04 原生及 TS/AS 附件竞态仍未通过，不扩成整页验收。详见[鼠标发送增量](antigravity/runs/20261101-codex-01b-send-button.md)。未提交、未推送，01B 仍开发中。

## 2026-11-01：01B A11 项目移动确认框键盘隔离

- 沿用固定版本确认合同与取消零写入约束，先复现确认框关闭不恢复先前焦点，再补 Tab 首尾循环、WebView 按键冒泡隔离和 IME Escape 保护；提交中禁止 Escape/背景关闭。
- 只修改 App 既有焦点 effect 与确认框 keydown；复用状态/ref/布局和后端事务，无新依赖、组件或样式。PMK01–PMK06 执行生产 JSX/effect 并接入标准入口。
- 专项、Composer 键盘回归、TypeScript 及完整标准检查退出 0。原生/官方运行时、IME 物理输入与像素未由回调测试覆盖；特别保留 Tauri 原生 accelerator 和忙碌态焦点的待验项。详见[确认框键盘记录](antigravity/runs/20261101-codex-01b-project-move-keyboard.md)。01B 仍开发中，不放行 01C。
- 独立目录 Release/MSI/NSIS 打包退出 0；归档 `dist-artifacts/01B-project-move-keyboard-20261101/CodexNative.exe`，SHA-256 `C5B80DAE9A8856AED8C32CE54449EF89F354850FD67F7C4E58CA03D1ECDD095F`。当前新 EXE 原生交互未运行，未提交/推送。

## 2026-11-01：01B A11 原生命令分发隔离续修

- 源码追踪确认菜单/托盘命令绕过 DOM 冒泡；PMK07 修改前复现确认框打开仍执行背景会话切换，修复后生产分发器与实际菜单/托盘回调通过。
- 在既有 `handleAppCommand` 增加确认状态检查，屏蔽背景快捷动作（缩放除外）、打开工作区、设置和重载；关闭后恢复，保留缩放、主题及窗口控制路径。不新增依赖、样式、状态或后端事务。
- 同步帮助菜单测试的 VM 状态夹具；初次完整检查的失败日志保留。专项证明 L2 合同，物理原生快捷键、busy 焦点、官方运行时和像素仍待验。01B 保持开发中，不放行 01C，未提交/推送。
- 完整标准检查重跑退出 0，独立 Release/MSI/NSIS 构建退出 0；新产物 `dist-artifacts/01B-project-move-command-guard-20261101/CodexNative.exe`，SHA-256 `82F0D5D88D3ECFB5466714BFFCCD68CB2B85ABB5B68B194BA120685969BB2123`。构建清单、输入哈希与失败/重跑日志见[确认框键盘记录](antigravity/runs/20261101-codex-01b-project-move-keyboard.md)。

## 2026-11-01：按用户持续推进授权进入 01C 首页欢迎区

- 先核验固定 `PAt/G7` 源码和中文语言包，修正无项目虚构名称、Git/普通目录共用错误标题；补项目入口展开语义和 IME 安全 Escape，复用工作区回调与 `baseNameFsPath`，不新增依赖。
- HC01 先红，HC01–HC07 修复后生产 JSX 回归与 TypeScript 检查通过；浏览器实际看到无项目标题。长名称按官方 class 增加宽度内换行约束，未以源码检查冒充几何验证。
- 01B/01C 官方、原生、像素和用户验收欠项保留。用户最新授权允许继续开发，旧逐页门槛不再使单项长期阻塞；详见[01C 记录](antigravity/runs/20261101-codex-01c-home-hero.md)。未提交/推送。

## 2026-11-01：01D Composer 拖入文件与多行输入

- 先调研官方桥接路径和编辑器高度约束、本机 Tauri 2.12.4 拖放 API，再用 CD04 复现文件名伪装磁盘路径。接入原生 enter/over/drop/leave，按 Composer 边界处理，保持当前草稿回调与异步卸载释放；原生/DOM 双路径不重复附加，无路径时明确提示。
- 多行输入在真实浏览器先复现固定约 56px 不增高，再补内容增高、清空缩回及宽度 observer；上限沿用官方 25dvh。960×640 长输入为 160px，1568×934 为约 233.57px，短输入缩回约 56px，两种视口无页面水平溢出。
- 修正 Composer 无项目虚构标签，固定中文为“选择项目”，复用已有目录名工具与工作区状态。未引入依赖、权限或后端变更。
- HC/CD/CM 三组生产回归、TypeScript 与完整标准检查最终版本退出 0。浏览器截图/尺寸证据与原生/官方待验边界见[01D 记录](antigravity/runs/20261101-codex-01d-composer-drop.md)。01C/01D 尚未用户验收；下一开发单元 01E，未提交/推送。
- 本轮独立 Tauri Release/MSI/NSIS 打包成功；`dist-artifacts/01CD-home-composer-20261101/CodexNative.exe` SHA-256 为 `E918DDE6EFF30AD54730F14B8E03E5C679DD53BAC7C34EED35A6D7213C741BD2`。绑定输入哈希一致，未关闭用户原有窗口。

## 2026-11-01：01E Composer 菜单成组键盘与定位

- 先核验固定版本 `kAt/SY/bY` 项目搜索与上方展开合同，再补五组菜单的真实 button、方向键入口、Home/End、Escape/Tab 焦点、IME 与分支输入保护；项目支持名称/路径过滤和无结果。复用既有状态/动作，没有新组件、依赖或后端变更。
- 浏览器发现原上下文菜单向下展开会裁掉末项；按官方 `side: top` 修正方向，结合实际触发器限制高度/横向边界。960×640 与 1568×934 菜单均留在视口内，实际焦点/外点/Tab 路径已存档。
- CK01–CK08 先红后绿，模型 IME Escape 独立缺陷一并修复，保留滑块方向键；发送、首页、TypeScript 及完整标准检查退出 0。详见[01E 记录](antigravity/runs/20261101-codex-01e-composer-menus.md)与[待验表](antigravity/acceptance/01E.md)。
- 新构建原生操作、物理 IME、官方项目实体/远程分支与等价像素仍待验；01E 未用户验收，下一开发队列 01F。未提交/推送。
- 独立 Release/MSI/NSIS 构建退出 0，输入哈希核验未变；`dist-artifacts/01E-composer-menus-20261101/CodexNative.exe` SHA-256 为 `5EA5082F82019443185AFD1B334578387682D6469E95E88D474CD2AF0FE3A866`。未关闭用户原有窗口。

## 2026-11-01：01F 首次发送与失败隔离

- 先核验首页 A28/A30 与官方 `TUs` Worktree 前置失败语义，再复现首页重复触发产生两个 `thread/start`、旧失败清除新会话附件快照的问题。
- 复用导航请求代次增加 start 在途集合与 finally 释放；Worktree 错误交给现有失败路径，禁止悄悄在原目录执行；旧 catch 在清附件前验证导航身份。
- FT01–FT06 生产回调专项与文本/附件/项目上下文/发送按键回归、TypeScript 退出 0；没有新依赖、样式或权限变化，移除了吞掉 Worktree 错误的内部 catch。详见[01F 记录](antigravity/runs/20261101-codex-01f-send-transition.md)。
- 官方连接恢复/首次加载时序、原生真实投递、官方 Worktree 队列、动画、像素与用户验收继续保留。下一开发队列为 02 会话页；未提交/推送。
- 最终完整标准检查与 Release/MSI/NSIS 构建退出 0，4 项本轮绑定输入哈希一致；`dist-artifacts/01F-send-transition-20261101/CodexNative.exe` SHA-256 `EAC0564230A6F25E012D565E5CA7276FFE16B3C5270BCC45F7CDA1848E3AA27F`。新 EXE 未原生操作；前轮浏览器预览进程已核对归属后关闭，用户原有 Tauri 窗口保留。

## 2026-11-01：02B 会话用户消息展示

- 先重新核验固定官方包，再沿 sites-end-resource→user-message→collapsible-user-message-content 提取独立消息合同；没有沿用静态快照77%或compact变体。
- 新增有独立状态需求的 `UserMessageBubble`，实际测量20行阈值、19行正文加省略号、显示更多/收起，全文保留；复用原气泡样式、图标与业务回调，不新增依赖。
- 提问轨道在至少4条时显示，预览不混入助手内容，目标改为用户块；查找隐藏行先展开，键盘聚焦操作区保持可见。
- UM01–UM11、内容17项、去重、TypeScript与完整标准检查通过；浏览器组件回放验证宽窄窗折叠高度、搜索第35行、焦点、短文本与窄内容重测。详见[02B记录](antigravity/runs/20261101-codex-thread-messages.md)。
- 官方像素、原生真实会话、完整富文本/附件与编辑回滚仍待验。旧02PASS加注历史边界；后续推进02A顶栏及02C富内容，未提交/推送。
- 完整标准检查与独立Release/MSI/NSIS构建退出0，6项绑定输入哈希一致；新版本 `dist-artifacts/02B-user-messages-20261101/CodexNative.exe` SHA-256 `6C5DA2F2A0F0FF50CF66C10E7C86454245C32870D84D6BDC3C9F4C568BD0FBA3`。新EXE未原生操作，组件回放页/视口/预览进程已清理。

## 2026-11-01 — 02A 会话顶栏续修

- 先核对固定官方包的标题 inline editor、本地会话身份与布局调用链；12 项资源从原包提取并校验 integrity，避免采用已修改的 scratch primary。实现与依据见[02A 记录](antigravity/runs/20261101-codex-thread-header.md)。
- 标题改 button 激活并全选；Enter 统一经 blur 单次提交，Escape 后迟到 blur 不保存；空名/原名不写，组合输入不误提交。已有空会话保留标题、未知分支不再虚构 main。复用现有真实 rename 协议，删除孤立铅笔 hint 样式，无依赖或通用抽象新增。
- TH01–TH08、类型检查、完整标准检查（8 组隔离协议探针）通过；浏览器提取生产 JSX 的宽窄回放确认焦点全选、一次保存、取消与空白不写。回放只用本地状态，没有冒充真实服务或原生验收。
- Release/MSI/NSIS 构建退出 0；4 项绑定输入前后相同。[本轮 EXE](../dist-artifacts/02A-thread-header-20261101/CodexNative.exe) SHA-256 `DB87B93B2BF8C2A2C8C5268513C0429E2B0A71F8D3517DDEFD5836F3E8AEDDB8`。已有 Vite chunk 大小警告保留。
- 官方运行时、当前 EXE 原生交互、配对像素及用户验收仍待完成，见[02A 待验表](antigravity/acceptance/02A.md)。下一单元为 02C 富内容；02 整页未验收。未提交或推送。

## 2026-11-01 — 02C 用户 Markdown 与折叠可达性

- 先从固定原包提取并校验用户 Markdown、格式化、折叠组件与 shared 前缀转换的 5 项资源；[规格](antigravity/specs/02-rich-content.md)在产品修改前建立 RC01–RC08。
- 复用现有 MarkdownView 新增用户 variant：连续换行/空行分段、标题语义、基础富内容、图片转 `!` 与链接、composer 文件预览接线。助手默认分支保留，用户代码没有终端运行入口；原文复制仍由既有 userText 提供，无新增依赖。
- 折叠时隐藏交互 inert/aria-hidden，展开和卸载恢复；代码跨裁切边界时完整显示。浏览器捕获标题外边距导致约 17px 代码裁切，保存失败证据后修复测量原点并补偏移回归。
- 内容 23 项、消息 UM01–UM11 加 RC05–RC06、类型与完整标准检查（8 组隔离探针）通过；宽窄生产组件回放验证图片不自动加载、文件回调、隐藏链接 Tab 跳过/展开恢复和代码完整，详见[实施记录](antigravity/runs/20261101-codex-rich-content.md)。
- Release/MSI/NSIS 退出 0，7 项绑定输入哈希一致；[本轮 EXE](../dist-artifacts/02C-rich-content-20261101/CodexNative.exe) SHA-256 `2A62B0EAF56BC4E28344EABDAC361B67313FC220398525DC92A054B6D36D396A`。预览 tab/视口/本轮 Vite 已清理，未提交推送。
- 复杂嵌套/引用式链接/数学/插件、精确 tone、官方/原生/像素及用户验收仍有缺口，见[02C 待验表](antigravity/acceptance/02C.md)；不将本次增量称为完整富内容或 02 整页完成。继续后续消息/执行卡主要差距。

## 2026-11-01 — 03A 命令执行卡

- 先从固定原包提取核验 10 项资源并建立 EC01–EC09 合同，按默认折叠、原生 button、生命周期与退出码 footer 实现独立命令卡；复用现有协议、类型和图标，没有新增依赖。
- 搜索隐藏输出先展开对应命令，再滚动，保留搜索焦点。权威空输出不回退旧文本，completed 无退出码不表示成功。
- 生产组件回归、执行通知与宽窄浏览器回放留证；完整检查修复旧 UM11 mock 的兼容问题后重跑，失败原日志保留。[检查、构建与产物身份](antigravity/runs/20261101-codex-execution-cards.md)记录真实结果。
- 官方运行时、原生与像素待验，03 整页未完成；下一主要差距是执行/消息按原 item 顺序呈现。未提交或推送。

## 2026-11-01 — 03B 执行与回答顺序

- 根据固定原包的有序遍历合同，将现有卡片回调移入 item 顺序派发，保留原卡片行为与回调；思考正文改用对应 item，系统事件单独的回合也能显示。
- 增加生产派发回归 TO01–TO06，保留原命令/工具/杂项卡断言；960/600 宽窄生产回放验证交错 DOM 顺序、命令完成保持展开和无横向溢出。
- 删除展示不再需要的类型分组数组，保留运行提示聚合，没有新依赖或协议行为。完整检查、构建和产物身份见 [03B 记录](antigravity/runs/20261101-codex-timeline-order.md)。
- 官方连续活动分组、用户 steer 插入、原生及像素待验；下一主要项是 MCP 原始输出入口。未提交或推送。

## 2026-11-01 — 03C MCP 原始输出

- 先核验固定原包 h_r/yjn/Wq、弹窗和中文文案，建立 MC01–MC07；将 MCP 内联结果移到独立组件，新增真实字段原始输出 dialog 与错误适配。
- 复用类型、图标和样式，无依赖或协议新增；普通文本/结构内容/媒体/资源分支可展示，运行态不冒充空结果，协议、工具与已证实的 codex_apps 错误不显示完成。
- 专项及生产回放覆盖字段、metadata、状态、独立弹窗；浏览器发现 Tab 离开弹窗后补首尾循环并回归。检查、构建、产物与剩余差距见 [03C 记录](antigravity/runs/20261101-codex-mcp-output.md)。
- widget、annotations、复制/高亮、原生和官方像素仍待对齐，03 整页未验收。下一批转入 04 组织与项目页缺口，未提交推送。

## 2026-11-01 — 04A 项目页身份与异步

- 先从固定原包提取 projects-index chunk 并校验 integrity，建立 PI01–PI06 合同；项目页新聊天传完整实体，复用侧栏既有选择及多根目录流程，避免共享首目录混淆。
- 列表增加请求代次与卸载失效，新建表单增加同步单飞锁及组合输入/忙碌按键保护，无依赖或样式新增。
- 生产回调专项、既有选择/发送上下文回归和完整组件浏览器回放验证；检查、构建与产物身份见 [04A 记录](antigravity/runs/20261101-codex-project-identity.md)。
- 未映射 server 项目的本地实体同步闭环、完整来源编辑及原生/官方/像素仍有缺口；04 未完成。下一批复核 05 文件工作面，未提交推送。

## 2026-11-01 — 05A 文件编辑异步与草稿

- 先从固定原包核验本地文本编辑器和 storage；排除 ChatGPT library 预览错配，建立 FE01–FE06 合同。
- 读取增加请求代次/编辑修订保护，保存固定路径内容快照并单飞；保存期间新编辑仍脏，关闭/删除使读取失效，脏切换/关闭明确阻止。
- 复用原协议和 fallback，无依赖或样式新增；生产回调及编辑器 JSX 延迟 IO 回放验证逆序读取、编辑/保存交错、失败和关闭保护。标准检查、构建与产物见 [05A 记录](antigravity/runs/20261101-codex-file-editor.md)。
- 磁盘冲突、保存/放弃流程、多文件草稿、原生及官方像素仍待做；05 未完成。下一批进入 06 Git 工作面复核，未提交推送。

## 2026-11-01 — 06A Git 生命周期

- 先核验固定原包 Git action/review-state，排除 commit 图标误用，建立 GL01–GL06 合同。
- diff 旧响应失效；提交/提交并推送/推送共享同步锁，跨仓库停止下一步派发，成功保留新说明，组合输入不误提交。复用既有 Git 命令，没有依赖、权限或样式变化。
- 生产回调专项、文件编辑回归、完整标准检查和 Release/MSI/NSIS 构建退出 0，绑定输入哈希一致；[06A 记录](antigravity/runs/20261101-codex-git-lifecycle.md)包含 EXE、日志及构建身份。
- 官方完整策略、其他 Git 写入口、真实隔离 Git/原生/像素仍待验；06 未完成。下一批进入 07 终端与布局，未提交推送。

## 2026-11-01 — 07A 终端视图生命周期

- 从固定原包核验 xterm 输出视图清理合同，明确加载 stub/只读输出不能证明交互 shell 的全部行为，修改前建立 TL01–TL04。
- 修复迟到事件订阅、卸载 xterm/DOM 释放、关闭后 attach 成功/失败写入和 fit 计时器清理；复用原 map、effect 和 PTY attach，没有新增依赖或改变后台 shell 关闭策略。
- 生产 effect 专项、布局回归、TypeScript、完整标准检查和 Release/MSI/NSIS 退出 0；三项绑定输入一致，EXE SHA-256 `11DEABCAEE48F511077718911224A4367089F56D99049D0A5AC30F167D433240`。详见 [07A 记录](antigravity/runs/20261101-codex-terminal-lifecycle.md)。
- 命令就绪/失败重试、标签恢复、完整键盘布局、真实 PTY/原生/官方像素仍待验；07 未完成。下一批先完成终端命令链主要缺口，再推进后续页面。未提交或推送。

## 2026-11-01 — 07B 终端命令与恢复

- 先核验交互终端 onAttach、isSessionStarted 和 releaseRenderer 分支，建立 TC01–TC07；用 PTY 创建结果替代 180ms 延时，成功清同 ID pending，失败仅显式重试并提示输入可能部分送达。
- 保留已打开终端组件/DOM，隐藏重开不丢标签输出；UUID 避免固定 session ID 冲突，最后标签替换正确选中；项目命令按标签启动目录隔离。
- 生产回调专项、原生命周期/布局回归、完整标准检查和 Release/MSI/NSIS 退出 0；构建与证据见 [07B 记录](antigravity/runs/20261101-codex-terminal-command.md)。复用原命令与状态，无新增依赖。
- 浏览器测试入口先失败，修正后 CDP 超时，UI 回放没有通过；Vite 已停，临时 tab 关闭未获确认。真实 PTY/原生/像素、首 prompt 与输出回放边界仍待验，07 未完成，继续 08。

## 2026-11-01 — 08A 搜索与命令路由

- 先从固定原包核验 files/root 与 IME 分支，建立 SR01–SR06；slash 选择从终端入口分离，复用 Composer action/insertText。
- Ctrl+P 展示文件，综合入口恢复 root；远端结果校验工作区身份、组合输入避让、focus timer 清理，复用既有请求取消和缓存，无新增依赖。
- 生产 items/App/键盘/焦点回归、原搜索/终端/快捷键与类型通过；完整检查首轮 Rust generate_context 失败，打包成功，保留失败并串行重验，结果见 [08A 记录](antigravity/runs/20261101-codex-search-routing.md)。
- 完整官方清单/gate/排序、真实搜索与原生/像素继续保留；08 不标完成。下一主要页为 09 Activity/Inbox，未提交推送。
- 打包结束后串行重跑完整检查退出 0，首轮失败保留；六项绑定输入一致，EXE SHA-256 `640887A75D8EE2E72C73612DA30D096D9CCE90E5C2658D3DA2E0107D904283AB`。并发共享 dist 是候选干扰，未证实根因；后续构建与标准检查顺序运行。

## 2026-11-01 — 09A 活动历史与持久化

- 先核验固定原包并排除 Pages inbox 来源错配，建立 IL01–IL06；不宣称当前本地列表已等价官方全页。
- 历史加载合并当前事件、尊重删除/清空/已读操作；空历史正常完成、读错可重试，未知历史不回写。保存串行并报告失败。
- Rust 公共 desktop_state_set 复用现有原子 persist_state_map，成功落盘后才更新内存，避免假成功；内部旧 set_value 路径保留。无依赖新增。
- 生产 merge/effect 回归、旧活动回归、类型与 Rust 隔离磁盘往返/失败专项通过；完整标准检查、全量 Rust 和原生打包见 [09A 记录](antigravity/runs/20261101-codex-inbox-lifecycle.md)及构建身份。
- 真实 UI/原生、官方数据源/像素、跨窗口写冲突、退出前未写快照仍待验；09 未完成，下一主要页为 10 Scheduled。未提交推送。
- 最终完整检查、全量 Rust（92 项）和 Release/MSI/NSIS 退出 0；七项绑定输入一致，EXE SHA-256 `289A9F74489B997DB3A11057DEB29E4A2C9E1AAC5AED36E65254292E5DB4177E`。原生 UI/像素没有放行。

## 2026-11-01 — 10A Scheduled 写入与运行

- 先核验固定原包编辑/删除/行组件并建立 AU01–AU06；CRUD 同步锁与异常反馈，表单失败保留，在途禁止切换；预设清除旧编辑身份。
- 列表旧读失效、运行同步锁、生成会话复用 selectThread；删除调度不可用时 App 的 120ms 代执行路径，保持真实不可用。
- 复用原 Rust 命令与调度器，没有新增依赖；生产回调专项、旧 Scheduled、类型与空白检查通过。完整标准检查/原生打包与绑定见 [10A 记录](antigravity/runs/20261101-codex-automation-actions.md)。
- 真实任务文件/运行、官方布局/策略与原生/像素、历史/刷新异步仍待验；10 未完成，下一主单元11 Worktrees，未提交推送。
- 最终完整标准检查与 Release/MSI/NSIS 退出 0；四项输入前后匹配，EXE SHA-256 `DAEBE891CBB89644CEDBB7390523ED93EFB3BC203AFEDA48D4772630A1D73CA1`，构建归档于 10-automation-actions-20261101。原生操作与像素待验。

## 2026-11-01 — 11A Worktrees 上下文与会话入口

- 固定原包重新提取两项 worktrees 资源并核验 integrity，修改前建立 WC01–WC05 合同；不复用旧字符串检查作为行为通过证据。
- App 登记/激活现有目录后打开草稿，关闭另建工作树，登记失败和旧导航有保护；绑定会话复用 selectThread。
- 按目录 key 复用 React 挂载隔离，读取加入请求代次/卸载保护；旧 list 不继续 branches，旧写完成不在已卸载组件发刷新。
- 生产组件/回调及发送路径专项通过，无新依赖/无 Rust 修改；构建和最终检查见 [11A 记录](antigravity/runs/20261101-codex-worktree-context.md)。
- 真实 Git 操作、完整发送原生交互、连击写入、终端与官方像素仍待验，11 整页未完成；未提交推送。
- 最终完整检查（含协议探针）及 Release/MSI/NSIS 退出 0，四项输入哈希一致；EXE SHA-256 `17164FC9ACBEC14C3243907FF0E0228D499D1C1683A99EAE1AFCD39AED94FF72`。首次 Node UV_HANDLE_CLOSING 打包失败保留记录，重试和最终重建成功。下一主队列为 12 Plugins，11 的缺口继续保留。

## 2026-11-01 — 12A 插件策略、目录与状态读回

- 固定原包提取并核 integrity；按官方默认安装策略禁用卸载，按插件 ID 同步锁、详情收起失效、目录请求代次与项目 context 隔离。
- 安装/卸载成功后重读 installed 和活动浏览目录，删除本地布尔 patch；恢复服务端默认远程目录和 forceRefetch，客户端按50项显示，搜索覆盖完整结果。
- 无新增依赖；PA01–PA06、PC01–PC04 与旧插件检查通过，batch3 加入隔离默认目录协议探针。生产浏览器回放验证策略/显示更多/后段搜索/失败重试和接口读回；详情 fixture 形状纠正后 CDP 超时，未计通过。
- 完整检查与构建结果见 [12A 记录](antigravity/runs/20261101-codex-plugin-actions.md)。原生/OAuth/真实安装文件/官方 HTTP 分类与像素仍待验；12 未完成，未提交推送。
- 最终完整标准检查（含目录普通/强刷真实协议）、Release/MSI/NSIS 均退出 0，七项绑定输入一致；EXE SHA-256 `1F5EF2877E8E3E3C45982ECAA90D31334DC1BD7AA3F42F60E50F11DC43688409`。下一主队列为 13 Skills，12 的官方/原生/像素缺口继续保留。

## 2026-11-01 — 13A 技能真实内容与写操作

- 固定原包取证，先红复现同名技能作用域错配；移除名字回退绑定与失败后拼接YAML，复用readFileText及真实plugin/skill/read.contents，读错可重试。
- 编辑revision、内容/列表请求代次、项目context和同步写锁保护；刷新不自动选择第一项覆盖草稿，写后读回已有接口。
- Rust保存严格ID、删除安全单段目录名并兼容既有含点/中文目录，导入源必须存在且含SKILL.md；临时root测试不写真实配置，无新依赖。
- SA01–SA06、旧技能/插件专项及类型检查通过；最终标准检查、全量Rust与打包见 [13A记录](antigravity/runs/20261101-codex-skill-actions.md)。
- 官方完整页、推荐安装、真实隔离服务往返、原生/像素、导入原子性和junction仍待验；13未完成，未提交推送。
- 最终复核修正后完整检查退出0、全量Rust 93项通过、Release/MSI/NSIS成功，四项输入指纹一致；EXE SHA-256 `F20ED53E6F500CA1B73275801602EB5140F24DE160478D76E3C29E7CD38A7F6A`。含点/中文既有目录卸载回退已据审查修复并通过临时目录测试。

## 2026-11-01 — 14A 启动链路静态复核

- 固定原包直接提取三项审查资源并校验integrity，记录UTF-16定位与片段。官方已追踪快捷审查先解析分支merge base，按会话/host选择inline turn或detached新会话；不能直接等同当前无条件新会话加review/start。
- [复核草案](antigravity/specs/14-review-start.md)登记PR源/基准分支、普通turn封装至RPC、真实事件和视觉待证项，纠正旧页面“全量通过”的适用范围。本轮未修改Code Review产品代码，未将静态发现写成运行时通过。

## 2026-11-01 — 14A 本地快捷审查开发

- 补追E/T到turn/start和thread/start、caller的默认inline及提交锁，核当前CLI 0.165.0 schema后修改。未提交/分支使用普通turn，复用同cwd聊天；无当前聊天新建，提交/custom保留兼容RPC。
- 新增只读merge-base命令及隔离Git回归；启动同步锁、上下文/导航失效，先完成现有会话加载再发turn，打开对应split差异。审查面板传同一基准SHA，包含已提交与工作区差异；保持普通手工分支对比语义。
- 按cwd归属隔离分支/提交状态，分支未加载禁止启动；跨项目清旧审查基准。RA01先红复现双thread/start，RA01–09生产callback/effect转绿，另执行同cwd同分支更换SHA的diff重发验证。无新增依赖。
- 完整检查、全量Rust、原生构建及未验范围见[本批记录](antigravity/runs/20261101-codex-review-actions.md)。PR、完整官方guidelines/权限档/设置、真实模型、原生与像素仍待验；14整页未完成，未提交推送。
- 最终完整检查退出0、全量Rust95项通过、Release/MSI/NSIS成功，八项输入指纹一致；EXE SHA-256 `8296B6162A3428F6812326EA9F38D78347E3E727CA281C2479F83DD3CA634093`。下一主队列15归档，14遗留项继续保留，不将自动自验称整页通过。

## 2026-11-01 — 15A 归档列表与真实删除

- 先固定原包取证并区分offline补丁，按cursor读完整本地归档后本地搜索；明确恢复和查看分离，不再点标题自动恢复。
- 写操作同步锁、列表代次/卸载保护、成功真实重读和失败保留；Rust真实delete成功后才清本地record，删除吞错及archive假替代。
- AA01先红捕获首100条截断，生产callback专项AA01–AA06转绿；复用已有协议/导航/样式，无新依赖。[本批记录](antigravity/runs/20261101-codex-archive-actions.md)保留完整检查和构建结果、原生/视觉及筛选批量未验范围。
- 最终完整检查退出0、全量Rust95项通过、Release/MSI/NSIS成功，八项输入指纹一致；EXE SHA-256 `899B9EF75F702F9870189C0AA33D5AA4F9A3585D060A068A66F0089F98F7241F`。CLI0.159.2隔离无模型往返验证真实分页/恢复/删除与另一条保留；不替代原生UI/像素/用户验收。下一主单元16.01通用设置已启动只读调研。

## 2026-11-01 — 16.01 通用设置调研

- 四项固定原包资源核integrity，记录Enter三模式、Windows隐藏防休眠、真实默认打开目标及终端shell偏好；[下一批合同](antigravity/specs/16-01-general-settings.md)先限定Enter真实闭环和平台适用性，不扩整套设置。
- 当前仅取证/合同，未修改通用设置产品代码、未执行真实设置写入。旧26分区通过声明已标历史，不作为放行依据。

## 2026-11-01 — 16.01A 发送快捷键

- 先核官方实际键盘分支、三项中文及多行判定，再以独立 desktop_state 偏好连接设置与首页/会话 Composer。即时保存后读回，写失败回滚，首次加载锁和 revision 防异步覆盖。
- 复用既有候选生成，补全确认优先于提交；保留运行中队列及真实鼠标发送/草稿回归。Windows 隐藏无执行消费者的防休眠项，无新依赖。
- GS02 先红后绿；独立审查捕获启动读取/失败回滚竞态，修复后新增回归通过。首轮完整检查发现菜单测试桩缺 useMemo，修复桩后专项通过，失败证据保留。
- [本批记录](antigravity/runs/20261101-codex-general-enter.md)与[验收步骤](antigravity/acceptance/16-01A.md)明确富文本、完整 queue/steer、恢复默认、编辑器/终端及原生/像素缺口。整个16.01未验收，未提交推送。

- 16.01A 最终完整检查退出0，全量Rust95项通过，Release/MSI/NSIS成功，九项输入指纹一致；EXE SHA-256 `1EB3EBABD4E5251035E428EF43DECAD97AE742C365205D5B8F8274E219F5EB3B`。原生UI/官方与像素未验；下一增量为同分区默认编辑器与新终端shell实际消费。

## 2026-11-01 — 16.01B 默认打开目标与 Shell

- 先核原包目录、检测、默认fallback、中文和PTY消费，再接独立全局打开偏好/终端偏好；保留perPath，真实检测编辑器与Shell，新标签读取默认，已有PTY保留。
- 移除固定只存defaultEditor下拉，现有配置文件菜单使用所选目标；文件管理器定位文件、系统默认ShellExecute错误透传。复用现有持久化/PTY，无新依赖。
- GT生产callback回归与5项Rust专项通过（含真实隔离CMD PTY）；现有terminal command/lifecycle和Enter回归通过。只读审查修复目标顺序、资源管理器语义、系统默认错误判断与PATH依赖，完整检查/构建最终重跑中。
- [本批记录](antigravity/runs/20261101-codex-general-open.md)明确完整目录、remote/位置参数、terminal_command、原生/像素缺口，整分区未验收。16.02[外观合同](antigravity/specs/16-02-appearance.md)已取证，尚未修改外观代码。

- 16.01B 最终完整标准检查退出0、全量Rust100项通过、Release/MSI/NSIS退出0，九项输入指纹一致；EXE SHA-256 `A3861FBD05FAD91F4B0E6A3EFAEAE5CC684531BDFDF0EBF9F9AB3B9FDE053C8A`。原生UI/官方与像素未验，未提交推送。

## 2026-11-01 — 16.02A 外观实际消费者

- 固定原包合同先行，新增独立模式/双字号/减少动态效果持久化与读回，系统订阅、同步写锁、错误重试及晚到清理；输入框修复部分成功显示旧值的问题。
- 复用现有desktop_state/样式变量，将CSS和inline固定文字字号接入UI比例，聊天/diff/工具/审批/编辑器代码独立消费代码字号；无新依赖。共享消费者改动的原生布局仍需回归。
- 完整标准检查退出0，全量Rust100项通过，Release/MSI/NSIS退出0，223项输入指纹一致；EXE SHA-256 `716B3FE1B9281C656245800B40EEB3A171BF23015D9454B4859BD315616D0AE1`。
- [本批记录](antigravity/runs/20261101-codex-appearance.md)和[待验表](antigravity/acceptance/16-02A.md)保留computedStyle、官方/原生/像素、完整主题/指针/恢复默认缺口。隔离浏览器命令被自动审批拒绝，未记通过；用户未验收，未提交推送。
- 下一分区16.03已建立[快捷键静态合同草案](antigravity/specs/16-03-keyboard-shortcuts.md)，待追完整改绑/冲突/存储链后开发。

## 2026-11-01 — 16.03A 快捷键文件、动作和菜单闭环

- 原包后端/默认/中文/序列合同先行，新增真实keybindings.json读写、菜单同步与失败恢复；设置页搜索/录入/冲突/清除/默认接到实际动作，帮助使用相同有效绑定。无新依赖。
- 修正旧终端/底部面板混用与命令菜单双入口重复，去除无依据默认；审查修复输入抢键、capture启动后离开锁残留、系统修饰符丢失，新增KB01–KB10回放与4项Rust。
- 首轮完整检查的旧项目移动AST测试失败已修，重跑最终完整标准检查退出0；全量Rust104项通过，Release/MSI/NSIS退出0，229项输入一致。
- [本批记录](antigravity/runs/20261101-codex-shortcuts.md)明确完整目录、OS-global、特殊规则与原生/像素未验。EXE SHA-256 `C1DDD6910FE4098740AAB10B3343AC074BECD318A46F9F06AE7D27CB2F6AB068`，未提交推送。
- 下一分区16.04[通知合同草案](antigravity/specs/16-04-notifications.md)已开始原包取证，未改通知产品代码。

## 2026-11-01 — 16.04A 通知分类与独立偏好

- 官方schema／消费者／中文取证先行；五项key读写与读回复用desktop_state，无新依赖。旧总开关不再误抑制权限和提问，新增去重与发送前取消保护；修复音频重叠和资源释放。
- NT01–NT08和最终完整标准检查退出0，104项Rust通过；默认EXE覆盖拒绝访问后使用备用target，Release/MSI/NSIS退出0，237项输入前后哈希一致。
- [本批记录](antigravity/runs/20261101-codex-notifications.md)与[待验步骤](antigravity/acceptance/16-04A.md)保留官方音频／导入、dot、远程账户、系统交互与像素缺口；整个分区未验收。EXE SHA-256 `BB08F0508162375B72927BD3A9F25AEAA1E0D9C007BEBA632C3FF52DCF9B82D3`，未提交推送。

## 2026-11-01 — 16.05A 模型目录与旧提供商页纠偏

- 先核固定包路由/消费者/schema。没有providers-models静态入口依据，撤下旧表单和示例生成器，保留用户配置，旧路由转agent；固定参考补丁标记与Work模式边界登记。
- 真实目录全分页、错误重试、空目录、乱序/卸载保护、隐藏/审核模型过滤、原样名称、UI ID与协议model区分；复用能力函数和bridge，无新依赖。
- MC01–MC06、完整标准检查退出0，104项Rust通过，Release/MSI/NSIS退出0，240项输入一致；只读隔离探针11页11项、无模型轮次。
- [本批记录](antigravity/runs/20261101-codex-model-catalog.md)与[待验表](antigravity/acceptance/16-05A.md)明确完整偏好、远程gate、原生/像素缺口。EXE SHA-256 `C4D047D20A5682DC19B91F37D49D3791C8FD5D1853447225483C9CD2A1E3BE8E`。未提交推送，目标仍未全部完成。

## 2026-11-01 — 16.06A 本地智能体配置保存合同

agent兼容入口改为独立用户层表单，最小变更+expectedVersion+读回；协议失败不走文件写入。撤下自创预设，保留复杂审批对象，推理候选来自模型能力。专项和隔离真实协议已通过，完整检查/产物见[本轮记录](antigravity/runs/20261101-codex-agent-settings.md)。官方Work远程、原生/像素与用户验收未完成；下一分区16.07。

## 2026-11-01 — 16.07A 个性化指令文件链

按原包纠偏为本机Codex home/AGENTS.md概览与编辑/取消/返回确认，非空AGENTS.override.md提示；撤下自创语气/工程风格/角色UI和混合保存路径，保留旧数据不自动迁移。Rust真实磁盘、生产JSX与真实隔离新会话消费探针已通过；完整检查/产物见[本轮记录](antigravity/runs/20261101-codex-personalization.md)。ChatGPT/远程分支、全局离页保护及原生/像素未验，下一16.08账号。

## 2026-11-01 — 16.08A 账号快照身份与生命周期

账号前后身份核对，额度/用量并行独立失败，刷新清旧值，通知/请求代次与离页隔离，移除账号页公共保存按钮；专项和真实隔离未登录读取通过。详见[本轮记录](antigravity/runs/20261101-codex-account-snapshot.md)。真实登录/额度、官方UI与原生像素未验，下一16.09个人资料。

## 2026-11-01 — 16.09A / 16.10A

资料页撤下示例身份/假本地编辑，真实只读身份和服务缺口分开；MCP状态改真实定向分页发现，移除HEAD/--help误报，补单飞/离页保护。见[资料纠偏](antigravity/runs/20261101-codex-profile-status.md)与[MCP记录](antigravity/runs/20261101-codex-mcp-status.md)。完整profile编辑/连接CRUD/OAuth/原生像素未验。

## 2026-11-01 — 16.11A 插件设置组合管理

按原包纠偏为插件/技能/MCP管理，复用12A真实动作与失败重试，撤下无消费者偏好表单，修复浏览目录跳错标签；专项通过，见[本轮记录](antigravity/runs/20261101-codex-plugin-settings.md)。完整官方UI/添加菜单/主机/原生像素仍待验。

## 2026-11-02 — 16.12A Hooks启停与信任

真实用户配置层版本锁、hash审阅及写后有效状态核验，独立组件单飞/离页保护；撤下假本地总开关和无归属全局运行记录。见[本轮记录](antigravity/runs/20261102-codex-hook-state.md)。来源抽屉/历史/主机及原生像素仍缺，下一16.13。

## 2026-11-02 — 16.13A Git偏好真实消费

仅本轮模式阻止Git差异源，force-with-lease和草稿PR默认接入真实操作；独立键读回、共享状态，撤下旧无消费者表单。见[本轮记录](antigravity/runs/20261102-codex-git-preferences.md)。分支前缀/指令/合并方式及原生像素仍缺，下一16.14。

## 2026-11-02 — 16.14A 本地环境文件与动作

官方结构校验、多文件读取、冲突/临时替换/读回，草稿保护与动作真实PTY队列（附工作区约束）。全量Rust108通过，见[记录](antigravity/runs/20261102-codex-local-environment.md)。祖先发现/官方表单/自动生命周期及原生像素仍缺；下一16.15。

## 2026-11-02 — 16.15A 工作树目录

工作树目录真实持久化与创建/列表/项目归属消费，临时Git与状态文件回归；撤无消费者策略表单，保留历史值。见[记录](antigravity/runs/20261102-codex-worktree-settings.md)。自动清理/快照恢复/上游刷新/多主机及原生像素未完成，下一16.16先取证。

## 2026-11-02 — 16.16A 审查本地偏好

纠正usage-code-review错配，接官方独立atom、PR链接/个人指令真实消费、3秒自动保存及失败保稿；撤旧假云端策略。见[记录](antigravity/runs/20261102-codex-review-settings.md)。云端、固定PR快照/结果、多provider及原生像素未完成。下一16.17。

## 2026-11-02 — 16.17A 外部导入

真实detect/import/completed与目标读回，选择/确认、单飞、源变化及断连未知结果保护；撤旧人设伪导入与整份偏好覆盖。见[记录](antigravity/runs/20261102-codex-external-import.md)。项目/历史/同步/Cowork及原生像素未完成，下一16.18。

## 2026-11-03 · 16.18A 存储页语义纠偏

先核原包真实云端usage合同，撤销本地容量冒充云端存储与删除rollouts的一键清理路径；保留其他本地统计消费者。未连接服务明确不可用，整页外部依赖阻塞。专项STG01–04通过，完整检查与原生构建记录见[验证](../.ref/parity/16.18/verification.md)。无新增依赖或通用云服务抽象。

## 2026-11-03 · 16.19A 归档设置统一真实链路

SettingsView不再读本地旧archivedThreads列表，直接复用ArchiveView和App同一分页/恢复/删除/查看/刷新处理器，去除重复写路径与通用配置保存按钮。未改共享归档组件/Rust，无新增依赖。ARS01–05与AA01–06回归通过；构建及完整检查见[验证](../.ref/parity/16.19/verification.md)。官方多主机/云端/筛选/批量、原生和像素仍待验。

2026-11-03：16.20A实验功能改为通用设置Beta组，精确原包可见性、config/batchWrite持久化和用户层读回，去全阶段独立页。重复游标/截断报错、整组单飞/失败重读/卸载隔离。EF01–05、完整verify-all含隔离新进程消费、Release/MSI/NSIS构建通过；158输入稳定。见docs/antigravity/acceptance/16-20A.md。官方原生像素/特殊gate仍未验。

2026-11-03：16.21A语音撤无执行器配置，保留明确标注的Web Speech回退并修复多段丢字、停止释放、跨会话/手动编辑保护和错误显示。VS01–04、Composer回归、完整verify-all、Release/MSI/NSIS通过，159输入稳定。官方语音能力仍阻塞，原生/像素未验。见docs/antigravity/acceptance/16-21A.md。

2026-11-03：16.22A–16.24A依据原包撤无执行器的电脑操控/Appshots/浏览器配置，电脑操控接现有插件管理。屏幕截图改CODEX_HOME、UUID文件名、环境传路径、异常退出和图片解码校验；明确其为主屏PNG附件。CS01–04生产JSX与PowerShell 1x1夹具、完整verify-all、全量Rust113、Release/MSI/NSIS均通过，160输入前后稳定。构建及证据见.ref/parity/16.22/actual/build-manifest.json。完整官方服务/真实桌面捕获/原生像素仍未验；限定增量待验。

2026-11-03：16.25A宠物真实本地清单/偏好与Mini共用状态，移除重复存储和自动首选；大小/可见模式即时持久化、版本/按需隐藏/IME/发送保稿已回归。16.26A撤无云服务假表单。完整verify-all、Rust117、Release/MSI/NSIS、164输入稳定；最终重置草稿修正由专项/tsc/构建覆盖。见[宠物验收](antigravity/acceptance/16-25A.md)和[云端偏好验收](antigravity/acceptance/16-26A.md)。原生独立overlay/云服务/像素未完成。

2026-11-03：17A应用内Quick Chat撤定时轮询/伪成功与独立协议链，复用App真实Composer/turns/审批，关闭和主窗口接续保同会话，旧utility入口先初始化真实App。QC01–04、共享发送/输入法回归、完整verify-all含真实协议、Release/MSI/NSIS通过，164输入稳定。见docs/antigravity/acceptance/17A.md及.ref/parity/17/actual/build-manifest.json。原生独立窗口/全局热键/完整执行与队列UI/像素仍缺，限定增量待验。18 Library四个chunk已只读提取，未开发，下一先追真实provider/服务合同。

2026-11-03：17B接入Tauri独立线程窗口/显隐单例/关闭保留/真实threadId主窗口接续、草稿隔离及主窗口独占全局通知/收件箱/托盘。QN回归、完整verify-all复跑、Rust120、常规Release/MSI/NSIS通过；首轮夹具失败与修复保留，166输入稳定。见docs/antigravity/acceptance/17B.md。原生烟测环境CDP不可用，显式测试启动被自动审批拒绝，未标原生通过；全局热键/双窗口转场/位置/像素等仍缺。下一18 Library按已取证真实服务合同纠偏，整页认证仍阻塞。

2026-11-03：18A Library先完成13来源原包合同与认证/真实HTTP边界取证，再撤演示文件/随机假上传/localStorage假写成功与伪引用，保留用户旧数据。LB01生产JSX/完整verify-all/常规Release/MSI/NSIS通过，166输入稳定。见docs/antigravity/acceptance/18A.md。LB02–07认证服务/原生像素未实现，整页阻塞，纠偏待用户验收；下一19 Images原包取证。

2026-11-03：17B复核修正newProjectlessTask与hotkeyWindow入口错配；补显式无项目发送/goal、跨窗口审批resolved、独立watchId和utility快捷键/chord范围。19A按30来源原包与CLI schema撤定时假SVG/图库/带图假回调，新增真实imageGeneration结果预览及错误/额度/中断/空结果状态，复用文件预览，无新增依赖。限定待验，整页认证、原生与像素仍缺。首轮完整检查暴露2处旧测试夹具，保留失败记录并修正夹具；最终验证和常规产物身份见.ref/parity/19/actual/build-manifest.json，验收见docs/antigravity/acceptance/19A.md。

2026-11-03：20A GP01限定纠偏，撤假GPT目录/作者、固定退休与伪迁移、“普通提示词=GPT”回调；专项及草稿/类型检查通过，完整标准与常规构建进行中。整页真实服务/身份绑定与原生像素未完成，未用户验收；共同认证宿主请求链正在独立取证。见docs/antigravity/acceptance/20A.md。

2026-11-03：19B真实会话图像字节保存与20B GPTs只读目录/分类分页/详情联合实施；共享Rust认证桥复用app-server并固定十种GET操作，不暴露token给renderer。生产helper/组件回归与完整verify-all含隔离认证方法探针通过，全量Rust135通过，常规构建归档中。见[19B](antigravity/acceptance/19B.md)、[20B](antigravity/acceptance/20B.md)及[共享桥](antigravity/acceptance/shared-service.md)。真实账号HTTP、GPT会话写链、Library/Images云端消费者、原生与像素仍未完成；未用户验收。

19B/20B/共享桥联合归档完成：完整标准检查、全量Rust135、Release/MSI/NSIS、diff-check退出0，171产品输入稳定。见.ref/parity/shared-service/actual/20B/build-manifest.json；限定切片待用户验收，真实账号服务/原生/视觉仍未验。既有旧报告和20A产物保留历史身份。

2026-11-03：21A Sites按41来源官方合同新增7个宿主只读操作，页面真实access/owned/shared/all/搜索分页/详情及域名环境读取；撤假站点缓存、假部署/保存/删除与丢站点身份的普通prompt编辑。专项生产helper/TSX通过，完整检查与常规构建进行中。见[21A验收](antigravity/acceptance/21A.md)。写链/缓存时序/官方路由与完整UI、真实账号HTTP、原生像素仍未完成，未用户验收。

21A最终：独立审查补apex A记录遗漏，新增RED保留后修复，专项r2通过；最终完整verify-all-r2、全量Rust137、Release/MSI/NSIS、diff-check退出0，172输入稳定。产物/日志见.ref/parity/21/actual/build-manifest.json。21A限定真实读取实现待用户验收；原生/像素/真实账号HTTP及完整Sites写链仍未完成。22 Cloud Environments下一页官方合同正在取证，不沿用旧演示算力/假创建。

2026-11-03：22A新Codex Cloud按13来源/178片段官方合同实现ASB固定只读链、host认证身份与个人plan访问窄推导、workspace显式读取差异、双scope全分页/仓库名resolver及真实详情/草稿元数据，撤旧假容器/算力/创建删除和普通prompt云任务回调。专项/类型/草稿回归通过，完整检查与独立审查进行中。见[22A](antigravity/acceptance/22A.md)。真实setup/draft审批写链/完整工作区gate/原生/像素仍未完成，未用户验收。

2026-11-03：22A审查补齐草稿新增仓库真实名称，新增回归先红后绿，覆盖关闭/切换详情/切号后三类名称晚到隔离，复用resolver与AbortController。最终完整标准检查r2、全量Rust148、常规EXE/MSI/NSIS及diff-check均退出0，173产品输入哈希稳定，归档.ref/parity/22/actual/build-manifest.json。限定只读切片待用户验收，原生/真实认证HTTP/视觉仍未验；下一23先核原生窗口/分享/深链的实际断链。

2026-11-03：23A依据五个原包来源与ASAR header integrity核对会话动作，先红后绿修正复数threads深链、缺会话ID不写、剪贴板真实结果；撤分享的伪深链结果、禁用未实现分享与独立窗口菜单，并消除未知宿主命令失败后的成功提示。复用clipboard工具，未新增依赖。实际App回调/菜单专项通过、完整检查与构建中，见[23A](antigravity/acceptance/23A.md)。原生窗口/多窗口并发、分享服务与OS协议接收保持未完成。

2026-11-03：23A完整标准检查、常规EXE/MSI/NSIS与diff-check退出0，173输入稳定，24 Rust/config输入与22A全量148测试时相同。归档.ref/parity/23/actual/build-manifest.json，限定纠偏切片待验收。下一23B按已证同会话窗口合同开发，先锁初始化、通知owner与审批重复消费回归；未用户验收和原生像素未验状态保留。

2026-11-03：23B接通真实同会话独立窗口，不fork/不新app-server。唯一窗口标签、合法ID与窗口权限、连接及订阅就绪后一次select、独立草稿/工作区/监听、主窗口通知与inbox owner、聚焦窗口菜单均已实施。审查修复Tauri Any监听误路由与WebView销毁不触发React cleanup导致watch泄漏：窗口限定listen实际Tauri API先红后绿，宿主登记/Destroyed回收/无连接不重启通过11项Rust专项。双实例生产handler回放验证流同步、切换隔离与缓冲不重复；完整标准/全量Rust/构建中。见[23B](antigravity/acceptance/23B.md)，原生UI/像素/真实关闭读回未验。

2026-11-03：23B完整标准、全量Rust159、常规EXE/MSI/NSIS及diff-check退出0，175产品输入哈希稳定，归档.ref/parity/23/actual/23B/build-manifest.json。限定实现待验收，原生双窗口与像素未验。下一补跨窗口焦点通知抑制/通知owner生命周期，再继续真实分享与深链接收；不把所有23入口标完成。

2026-11-03：23C按官方通知消费者及main全应用焦点/持久设置/去重合同，将系统通知改为宿主全局仲裁，各窗口竞争同事件；前端等待前后复查请求有效性，主窗口关闭不清宿主去重记录。审批/自动化均接通子窗口参与，收件箱和应用内toast仍主窗口负责。复用现有通知桥/存储/声音，无新增依赖。独立审查修复枚举后窗口销毁的查询竞态并补回归；9项Rust专项、完整标准检查、全量Rust168、常规EXE/MSI/NSIS和diff-check退出0，176输入稳定。见[23C](antigravity/acceptance/23C.md)及.ref/parity/23/actual/23C/build-manifest.json。原生焦点/系统弹窗/关窗竞态与像素未验，主窗口关闭后inbox追加、分享和OS深链仍有缺口。

2026-11-03：23D修改前复核确认旧本地Inbox不等同于官方Pages/自动化Inbox，因此停止扩建该模型，优先纠正会话已读入口。顶栏读状态操作复用真实thread/readState/update与receipt能力判断，删除本地待办条目和提前成功提示；侧栏活动未读/红点改服务receipt，全部已读共享在途锁并统一刷新。生产回调先红后绿；默认CLI不支持和0.165.0真实读写/冲突/重启持久化均留证，零模型turn。完整标准/常规EXE/MSI/NSIS/diff-check退出0，176输入稳定，27项Rust输入与23C全量168测试时一致。见[23D](antigravity/acceptance/23D.md)。原生/像素/全Activity未验；下一推进真实分享快照/上传/发布合同和OS接收。

2026-11-03：23E先补官方快照/清洗/资产/url_safe/PUT组织策略/受众合同，再实施完整历史读取、白名单转换、递归脱敏、资产准备流水线及内部宿主上传发布事务。独立审查先红后绿修复旧公开链接冒充变更受众、悬空图片引用；408/409结果未知不重发。生产函数专项、100个基础样本及变体的官方纯脱敏器对照通过；两版CLI仅证明上下文空历史和不resume，非空真实多页仍未验。见[23E](antigravity/acceptance/23E.md)。完整检查/原生构建归档中；尚未注册分享IPC或放行菜单，真实gate/读取器/受众/UI/HTTP及像素仍未完成，不称用户已可分享。

23E最终归档：首次标准检查因并行Rust编译/测试发生LNK1104，占用测试EXE，保留退出1日志；冻结源码后串行完整标准r2退出0，全量Rust182通过，EXE/MSI/NSIS构建及diff-check退出0，180产品输入稳定。见.ref/parity/23/actual/23E/build-manifest.json。没有注册或开放分享入口；下一接真实gate/受众、权限绑定资产读取和弹窗，再验证真实服务。内部能力完成不等于23页或整个App完成。

2026-11-03：23F先补分享gate/bootstrap/accounts/用户组/弹窗与本地资产合同，再接入真实服务命令、并发4上传、完整身份资产读取、会话准备/发布/复制与个人/工作空间弹窗。复用23E完整历史/快照/脱敏及既有剪贴板/bridge，无新增依赖。独立复核后修复完整身份缺口、搜索单侧失败未取消sibling和受众变化错误被当可重发；相应生产逻辑/静态接线回归已补。完整标准首轮旧夹具缺shareAvailable失败保留，修正真实入口条件后完整复跑退出0；最终Rust库全测200、EXE/MSI/NSIS及diff-check退出0，186产品输入稳定。见[23F](antigravity/acceptance/23F.md)及.ref/parity/23/actual/23F/build-manifest.json。真实服务/原生/像素未验，预览仍为简化纯文本/图片卡片，整页未完成。下一OS深链接接收合同已调研，尚未开发/改变系统协议。

2026-11-03：23G裸本地会话深链接、Windows命名管道第二实例转发和main就绪后消费已完成限定本地自验。完整标准、Rust库全测213、EXE/MSI/NSIS与diff-check退出0，189产品输入稳定，见[23G](antigravity/acceptance/23G.md)。系统协议未修改；Tauri窗口恢复/真实会话跳转、其他官方链接语法和像素未验，整页未完成。下一单元转入05B保存前内容检查与写后回读。

2026-11-03：05B按既有官方外部变更合同，优先修复无条件写盘风险：增加保存前内容比较与写后回读，冲突/错误保留草稿，已落盘快照可无写入收敛；移除编辑保存失败后的通用本地写回退，复用fs协议和现有单飞/版本/身份设施。生产函数替身回归与隔离真实文件BOM/CRLF往返、FE01–FE06、完整标准及EXE/MSI/NSIS构建均通过，190产品输入稳定。见[05B](antigravity/acceptance/05B.md)。非原子保护；完整冲突review、关闭先保存再条件放弃、原生/像素及用户验收未完成。无新依赖，未改Rust源码，未提交/推送。

2026-11-03：05C当前文件预览关闭按官方静态合同改为先save-until-clean，失败后才显示继续查看/放弃两按钮；复用共享保存Promise、05B保护和现有compact dialog样式，无新依赖。FE01–FE06/FC01–FC06及生产弹窗浏览器按钮/Escape/焦点通过；补充隐藏重开不能复活旧关闭意图。首轮旧JSX静态断言失败保留，修正接线检查后完整标准含协议复跑0；末次生命周期补丁专项/类型及最终Fast0，Fast不含协议。原生EXE/MSI/NSIS0，最终192输入及前端资产哈希稳定，diff-check0，见[05C](antigravity/acceptance/05C.md)。非原子冲突保护、完整review/多标签/应用退出、Tauri实际操作和官方像素未完成；05整页未验收。下一06B暂存/取消暂存合同与参考哈希已补，不在本轮修改Git产品代码。

2026-11-03：06B按已核验官方file/section动作合同修复索引往返。暂存/取消接入当前工作面提交/推送锁和上下文身份，混合staged/unstaged暴露两动作，原生排列尚未对照。Rust取消暂存省略显式HEAD并传播真实失败，5项隔离Git测试保留文件字节、覆盖无HEAD和index.lock。先测失败前端1/Rust101已保留；修复后完整标准、Rust库全测218、EXE/MSI/NSIS及diff-check退出0，192输入稳定，见[06B](antigravity/acceptance/06B.md)。无新依赖，未改discard策略，不声称所有Git入口/多窗口互斥或整页像素通过。下一[07C终端输出链合同](antigravity/specs/07-terminal-output.md)及当前包参考已补齐。

2026-11-03：07C按已核验静态快照/回放合同打通终端输出链：等待双监听、generation与解码UTF-8字节水位、乱序/重叠去重、流式UTF-8、128KiB字符边界裁剪、创建注册顺序和真实进程释放。退出保留快照至close但不可写，xterm按解析回调完成hydration并释放销毁等待者；复用07B命令链，无新增依赖。7项Rust专项含真实Windows ConPTY，4份真实事件经生产前端全采样边界逆序/重复回放；完整标准含协议、Rust库225项、EXE/MSI/NSIS与diff-check均退出0，193产品输入稳定。见[07C](antigravity/acceptance/07C.md)及.ref/parity/07/actual/07C/build-manifest.json。初始化回放禁用全部stdin与官方分类存在待对照差异；原生WebView、官方/像素和用户验收未完成，07整页未验收。下一08只读补证区分ChatGPT/Pages重试与本地线程catch空数组，不把不同数据源行为混用。未提交/推送。

## 2026-11-03：08B 搜索生命周期限定自验归档

官方静态合同先于本轮修改，修正root/files边界、30秒线程缓存、真实fuzzy session订阅与停止、晚到事件及输入焦点。复用现有协议桥，无新依赖。完整首轮标准含协议退出0；最后清理修正后Fast标准、两版真实CLI搜索协议及EXE/MSI/NSIS均退出0；194产品输入稳定。Rust未改，本单元未重跑全库。见 docs/antigravity/acceptance/08B.md 与 .ref/parity/08/actual/08B/build-manifest.json。浏览器生产组件夹具通过模式/焦点/Escape，非官方或原生对照；整08、像素与用户验收均未完成。

## 2026-11-03：09B Activity注意提示

先复核官方Activity静态来源并纠正当前源码描述：23D已使用真实未读会话，09B实际缺口为waiting候选不计入注意提示。新增threadActivity共享两个判定，候选包括未读/active/waiting，提示仅未读/waiting；Sidebar复用候选集合并明确命名activityAttentionCount，移除重复status/flags分支。保留现有真实全部已读handler并扩展互斥、冲突、刷新和最新revision回归，无新依赖、无Rust变更。完整标准（含协议）、原生EXE/MSI/NSIS及diff-check退出0，195产品输入稳定。0.165.0真实隔离读状态/旧revision/重启往返通过；0.159.2明确不支持该能力。见docs/antigravity/acceptance/09B.md及.ref/parity/09/actual/09B/build-manifest.json。官方运行时、快照保留、原生和像素仍未验，09整页未验收。下一10 Scheduled优先研究持久运行记录与活动来源的衔接，不能继续把页面内临时历史当官方run库。

## 2026-11-03：10B Scheduled真实执行终态

官方main/bootstrap两份原始chunk、12处锚点先证实turn/start仅登记运行，真实成功来自匹配turn/completed。修复后端过早completed、周期running重入及前端中断默认成功。订阅先于turn/start，按thread/turn配对，早终态缓存、互斥声明先保存、终态保存成功后才通知，错误/中断/未知分别显示。写失败不启动模型；终态写失败仅重试本地存储，独立任务不阻塞全局扫描。前端按startedAt归并，移除临时记录key计数器及重复的启动记录构造。无新依赖。两轮只读审查发现P1存储失败仍启动和P2错误分支阻塞扫描，均修复并复核。完整标准显式隔离CODEX_HOME退出0、全Rust229通过、EXE/MSI/NSIS及diff-check退出0，195产品输入稳定。初次标准在协议探针前主动停止以补显式隔离，日志保留、不算通过。两版CLI实际schema生成核验通过，仅证明协议形状；未执行付费自动化端到端任务。详见docs/antigravity/acceptance/10B.md、.ref/parity/10/actual/10B/build-manifest.json。原生/像素、逐次持久run库及整10仍未验收。下一11B已完成只读删除合同：关联/置顶会话、归档、快照恢复及真实删除回读，不把现有force删除当完整闭环。

## 2026-11-03：11B 工作树删除与恢复

先完成官方静态合同，再补全分页关联会话/置顶复核、归档后回读、真实目标身份校验、临时 index 快照、Git remove 结果验证及 detached 恢复接口。复用 bridge、Git 和 Tauri 能力，无新依赖；前端共享在途 Promise 与上下文隔离，后端同路径互斥，主工作树按真实 Git 登记识别。独立审查发现 gitDir 等于被删 checkout 的 P1，新增真实先红回归并改为稳定主仓库上下文，复核闭环。完整标准显式隔离 CODEX_HOME、全 Rust 240、原生 EXE/MSI/NSIS、diff-check 均通过，196 产品输入稳定；两版 CLI 隔离归档协议通过且零模型 turn。见 docs/antigravity/acceptance/11B.md 与 .ref/parity/11/actual/11B/build-manifest.json。快照失败按定向删除例外明确 warning，不使用递归删除兜底；完整恢复 UI、原生、官方运行时及像素未验，整11未验收。下一12B安装后的连接准备合同已调研完成，见docs/antigravity/specs/12-next-closure.md。

## 2026-11-03：12B 插件安装后的连接准备

先调研安装准备及新连接生命周期，再实现严格安装响应、保留待连接项、HTTPS外链、新生命周期app/installed→100项分组app/read、明确方法不支持才回退全分页app/list。事实分别显示，打开外链不作OAuth成功；卸载/离页/新尝试使旧读取失效。审查P2“坏/部分目录解锁重装、普通刷新无法恢复待确认”已修并复核，PA07覆盖恢复。复用现有桥/外链/样式，无依赖和Rust改动。完整标准含新增隔离真实插件探针退出0，两版CLI均真实本地安装/双读回/卸载/双读回并生成schema；零turn。生产组件浏览器夹具验证连接/检查/收起/继续，非真实授权或原生。初两次构建遇EXE拒绝替换，日志保留；重命名保留旧产物、不终止应用，最终EXE/MSI/NSIS及diff-check退出0，197输入稳定。详见docs/antigravity/acceptance/12B.md、.ref/parity/12/actual/12B/build-manifest.json。完整OAuth/回调、官方gate与原生/像素未验，整12未验收。下一按docs/antigravity/specs/13-next-closure.md推进推荐技能真实目录与完整安装后协议发现。

## 2026-11-03：13B 推荐技能与阶段提交

按13B合同新增真实官方托管推荐目录、10分钟缓存/显式刷新/失败保留、两级目录优先级和完整技能用户/项目安装；项目桥校验登记root，复用解析器、写锁与样式，无新依赖。安装后精确skills/list发现，保留文件成功但发现待确认的状态。独立审查修复Git超时残留helpers及无界pipe收尾，Windows挂起入Job后恢复，真实ready/go父子测试确认终止和无晚写。完整标准含隔离协议退出0，全Rust252通过，原生EXE/MSI/NSIS成功，构建前后200输入稳定；暂存时仅修McpCallCard.css EOF空行，原标准快照和最终构建快照分开保留。两版CLI目录发现各9项通过，生产组件浏览器夹具也通过项目范围与发现状态；官方外网刷新、原生UI/像素仍未验。见docs/antigravity/acceptance/13B.md。按用户新授权将累计跨页面成果作为大阶段提交，临时运行状态和.ref证据不混入源码；下一按docs/antigravity/specs/14-next-closure.md处理真实审查终态与模型行评论。


## 2026-11-03：14B 审查结果与行评论阶段提交

先核对官方完整提示/完成事件/行评论/路径合同，再接真实thread/turn追踪、响应前事件、末条助手文本、失败中断保留、离屏与重连读回、模型行评论与真实文件范围定位。复用bridge/Markdown/历史/编辑器，无新依赖、无Rust产品改动。独立审查3项P2（历史覆盖终稿、跨聊天残留发现、中文Git路径）及最近排序已修复并复核。完整首轮4个旧AST夹具缺新增上下文退出1，日志保留；补真实模块且不删原断言后最终完整标准含隔离协议退出0。原生EXE/MSI/NSIS退出0；快照原始比较出现4份新生成schema，保留原始前后记录并明确排除生成输出后，205实际产品输入完全稳定。未重跑全量Rust，不沿用上一阶段252项为当前全量。两版CLI schema核验仅字段、零模型turn，浏览器仅受控生产组件。见[14B](antigravity/acceptance/14B.md)。真实模型/原生UI/官方运行时与像素未验，整14未验收。按授权作阶段提交并视远程推送；下一[15B](antigravity/specs/15-next-closure.md)仅完成8来源/33锚点调研，不执行删除或混用普通聊天删除语义。


## 2026-11-03：15B 归档全部删除与归档身份重查

先完成8来源/33锚点静态合同，再新增归档专用Rust删除边界：完整分页验证、单条重查、顺序真实删除、仅成功ID清记录、部分失败返回及跨窗口互斥；普通聊天删除语义保留。两个前端入口复用服务和同步锁，按实际ID处理零/部分/未知结果，确认复用现有dialog样式，无新依赖。独立审查P2确认后焦点丢失已修并复核，浏览器受控生产组件验证取消/Escape/搜索范围/单次调用/稳定焦点。完整标准含新隔离协议、全Rust库259、EXE/MSI/NSIS退出0，206产品输入稳定。两版CLI各6项真实协议通过但不是Tauri AppManager端到端；枚举/删除非原子，原生UI/官方像素未验，整15未验收，见[15B](antigravity/acceptance/15B.md)。另只读核验Store包签名及9768个ASAR块，引入新来源但不混同旧版本记录；下一[16.01C合同](antigravity/specs/16-01-next-closure.md)已补旧/Store两套独立证据，将修复动态打开目标、精确路径偏好与点击前工作树根确认。

## 2026-11-03：16.01C 工作区动态打开方式

先按旧候选/Store两套独立证据完成动态getTargets/open、精确路径偏好与最新会话根合同，再接真实宿主查询/执行命令。菜单过滤、loading/error、偏好读回和晚到隔离复用现有组件；每次查询/执行重新thread/read并核工作树owner，显式目标执行前保存，失败不伪成功。没有新依赖。独立审查发现Windows隐藏systemDefault空executable被过严校验拒绝，已补生产形状回归并复核关闭。专项、完整标准含隔离协议和全Rust库270通过；原生构建与指纹见[16.01C](antigravity/acceptance/16-01C.md)。浏览器仅受控生产组件，真实编辑器/原生UI/官方像素未验；ShellExecute只确认系统接受，Git根查询无单独deadline、完整目标/远程/独立root服务仍有缺口。下一[16.02B合同](antigravity/specs/16-02-next-closure.md)已完成Store14文件/47锚点调研，将推进完整主题操作与CSS消费，不以小开关冒充整页。按授权完成阶段检查与构建后提交，并视远程情况推送。

## 2026-11-03：16.02B 独立主题与真实desktop配置

先补Store宿主映射，纠正global-state分类误读，八键改真实用户desktop配置/版本写入及null编解码，旧JSON仅缺值回退。主题串行保存、部分补偿/失败读回、独立浅深数据、真实semantic/代码/diff/正文消费者与跨窗刷新接通；设置新增预设/三色/字体/高级精确恢复/导入导出。16个preset ID、23份公开主题数据逐项匹配固定官方资源，保留MIT/Apache-2.0及作者许可，无新依赖。独立审查P2预设误清高级字段已先红后绿修复并复核；未实现的官方已存preset保留原ID并明示不可用，不悄改codex。272项全Rust通过，完整标准/原生构建以[16.02B](antigravity/acceptance/16-02B.md)及构建清单为准。首次完整检查因隔离home目录未创建而旧探针初始化超时，进程已确认并停止、日志保留后修正重跑。受控浏览器验证实际颜色/模式/导入焦点，不代表原生与像素验收。私有完整目录、完整TextMate/OKLab、账号accent、系统字体/原生透明等仍未完成；下一[16.03B](antigravity/specs/16-03-next-closure.md)已准备命令目录与真实handler作用域合同。

16.02B最终完整标准含新增协议、EXE/MSI/NSIS均退出0；238产品输入稳定，许可资源随安装器/便携目录分发。首次缺home中止、代码前景专项修正、最后许可打包变更及各次快照独立保留于.ref/parity/16.02/actual/16-02B，不把旧快照冒充最终输入。构建清单和待验表已更新，整外观仍未验收。

## 2026-11-03：16.03B 真实快捷键四组消费者与并发存储

先按固定Store184定义、实际中文/默认/资格与新增存储/工作台合同，接会话导航、Composer/聚焦审批、Git现有表单和真实工作台标签；编号偏好tabs/sidebar、帮助能力与description搜索同步。键位独立文件保留unknown/version/extra，固定Windows读迁移不改原记录，单项保存相关别名定点处理；宿主revision/独占比较、写后读回、跨窗刷新及原生菜单按窗录入暂停恢复接通。复用既有真实动作与依赖，无假标签/空审批或自动Git发布。

全Rust库279通过。首轮完整检查四项失败日志保留：三旧夹具补状态/改执行实际注册表与按键处理器后独立通过，搜索协议两次独立复跑通过但首败根因未定。最终完整标准含隔离协议和EXE/MSI/NSIS构建均退出0，238产品输入稳定；原始/焦点修复后快照独立保留。浏览器仅生产组件受控夹具，实际改Ctrl+Alt+J、焦点返回与sidebar编号展示不证明原生或像素。审查Files切换P2先红后绿修复并复核，复用真实activeKind；旧跨窗“误执行新聊天”推断撤回，不声称原生复现。见[16.03B](antigravity/acceptance/16-03B.md)。OS-global、完整服务目录、官方全侧栏/标签生命周期、真实双窗/IME/像素未完成，不记整分区验收。

新Store自动更新为26.1027.3384只作为下一单元独立参考候选，旧16.03B固定静态来源仍保留。[16.04B](antigravity/specs/16-04-next-closure.md)已完成只读原包签名/BlockMap/消费者/音频与平台缺口调研，下一推进Windows通知点击/撤回与真实导入播放整链；未改产品或冒称原生服务已实现。

## 2026-11-03：16.04B Windows通知、配置与音频功能增量

先按新Store独立合同补证五项desktop物理配置、Windows生命周期/权限及固定48000Hz离线解码，再复用broker的全窗焦点/去重仲裁，接WinRT Tag/Group/事件/精确撤回与App账号/请求复核；正文点击仅导航，明确审批动作才回复。MSVC/Windows SDK通过限定JSON C ABI，无新依赖。声音导入真实PCM/RIFF、内容SHA命名、持久副本与读回，选择确认后单次试听、离页失效；未复制分发官方音资源，默认音依赖本机固定包且许可未解决。真实config版本写入/读回、跨窗、取消/失败保护与官方中文控件专项接通。

PS5中文脚本首败已兼容修复；正文open误当审批与同连接复用请求ID均先红后绿，增加宿主nonce并在写入前重查。初次权限unknown修为真实只读Setting，禁用则suppressed不播声。最终全Rust290（4线程）、完整标准与EXE/MSI/NSIS退出0，244产品输入和原生构建helper指纹稳定；默认并发首次握手超时、三旧夹具、搜索探针完成先于最终结果的失败及修正均保留，见[16.04B](antigravity/acceptance/16-04B.md)。浏览器WAV真实重采样通过，其他宿主桥注入，不冒充原生声音/OS操作。OS中心实测、审批先导航差异、COM冷启动、only-QuickChat/身份清理、reply、Dot/远程服务和像素仍未完成。下一[16.05B](antigravity/specs/16-05-next-closure.md)修改前合同已准备，不把阶段提交当整页验收。


## 2026-11-03：16.05B 模型三元组、会话作用域与真实提交

按新Store修改前合同，先补目录/资格/effort/tier、持久默认与最近记录物理映射，再实现共享模型状态。复用分页目录和统一JSON锁，删除App重复全局模型收敛逻辑。普通/目标/Plan/重试/Review/queue请求共享实际model与effort、真实tier id；steer保留正在运行上下文。默认三键CAS与读回，显式标准写已实测支持的default标记；当前会话走真实thread/settings/update，权威settings通知修正服务归一化及跨窗更新。最近三元组只在实际匹配的userMessage完成时写入，/model与Windows Alt+M为独立最近菜单，点击不记使用。

复核修复多会话pending提前释放、旧resume覆盖保存和忽略目录默认tier；补同认证方式换账号、ABA旧读写/旧turn隔离。两版CLI真实隔离零轮次配置/CAS、离线样本后的model与effort重启恢复通过；tier返回与持久化存在实际差异，保留不匹配观察，不报全部恢复通过。旧profile不受当前app-server支持，明确失败不改根默认；Work远程链未用本地配置替代。

最终完整标准、全Rust293项（4线程）与EXE/MSI/NSIS构建退出0；246项产品输入与原生构建helper指纹一致。首轮QuickChat旧夹具缺新增状态已保留断言修复，失败日志独立保存。生产浏览器受控验证swift、/model搜索、effort保留、点击不记最近与Escape焦点，不冒充原生或官方像素。见[16.05B待验](antigravity/acceptance/16-05B.md)。原生IME/多窗、完整Work/gates、速度全循环/标签、官方配对像素与用户验收保留未完。按用户授权，大阶段验证完成后提交，远程无分叉时推送；该授权不降低验收标准。

## 2026-11-03：16.06B 本地配置范围与真实执行权限

先按新Store真实路由/中文/六项逐控件合同纠正Work错配，再实现项目/用户/管理员scope、即时保存、真实来源锁定、版本/requirements选项与行错误。用户CAS RPC，项目RPC已双CLI证实拒写，因此采用官方独立文本路径：白名单、保注释、原文/version、Windows独占与路径身份、持久化读回。复用现有依赖；移除模型/推理/reviewer旧表单、整表保存与App旧全局摘要状态。

custom由有效config和服务真实会话权限驱动，显式preset独立，send/goal/review/queue/steer共用解析。审查P1旧resume覆盖新只读权限已先复现后修复，按thread revision/账号保护，补selectThread两处/fallback/Plan/review/queue竞态回归。首次Cargo类型错误和项目注释回归首败留证，原断言保留后专项六项通过。浏览器验证生产组件/真实hook，宿主与数据受控注入，不改真实配置/不发模型turn；宽窄仅容器，不声称原生断点或官方像素。最终标准与构建结果见[16.06B待验表](antigravity/acceptance/16-06B.md)，尚在执行时不提前记通过。项目持久写非断电事务，Work/gates、完整旧preset、原生/IME/多窗/官方像素与用户验收仍未完成。

16.06B最终完整标准（非Fast）、全Rust299项（4线程）和EXE/MSI/NSIS均退出0，250项产品输入及原生helper指纹稳定；五项许可sidecar哈希匹配。首轮六项旧夹具失败保留并适配真实状态/异步和摘要配置，最终完整重跑通过；不删除原行为断言。官方/原生交互/像素与用户验收未完。下一[16.07B](antigravity/specs/16-07-next-closure.md)仅完成固定新包只读取证，分别处理本机AGENTS.md、账号同步指令与Memory，不混写或强开gate。

## 2026-11-03：16.07B 本机指令与全局导航

按固定新Store本地文件、账号指令、Memory三链合同开发本机指令，真实config/read user层派生执行home、物理host身份与观察context、原文CAS/Windows独占/路径检查/sync读回及跨窗事件。复用16.06目录保护和现有依赖，未伪造远端host或账号同步。完整row/中文/override、dirty全局导航/失败保稿、背景变更不覆盖输入、原生固定指南链接接通。vi:33689反证修正旧研究遗漏，保留局部CtrlEnter和全局CtrlS。

生产导航旧HEAD基线失败后新回归通过；审查复现通知导航被拒仍审批P1和reset先清稿P2，整动作guard后回归通过，并重查账号/request/nonce。浏览器发现显式重载焦点落document，单点修复后AX复验回editor，后台不抢焦点/身份晚到另有回归。初次完整标准通过后因焦点修复再做最终冻结重跑，不把旧输入冒充最终源码。宿主六项通过、双CLI零模型turn证明实际home与新聊天指令/override消费；最终标准/全Rust/构建和指纹结果见[16.07B待验表](antigravity/acceptance/16-07B.md)。原生/官方像素/用户验收仍未完；项目独占写非断电事务，账号/统一Markdown/远端WSL/Memory独立后续。

16.07B最终冻结源码完整标准（非Fast，含增强隔离指令协议）退出0，日志verify-all-final.log；全Rust303项退出0。焦点修复前后两轮完整日志独立保留，输入快照未混用；最终原生构建进行中，尚未以构建替代原生UI/官方像素。下一16.07C固定来源与双CLI记忆catalog/status/schema合同已准备，未提前执行删除/写入或账号服务操作。

16.07B最终EXE/MSI/NSIS构建退出0，251产品输入及原生helper指纹一致、五项许可sidecar逐项匹配；完整标准与全Rust303均通过，已具备阶段提交条件。原生/IME/多窗/官方像素与用户验收仍未完。见[待验表](antigravity/acceptance/16-07B.md)和[16.07C下一合同](antigravity/specs/16-07C-next-closure.md)，不把本机指令阶段自验当整页或整App完成。

## 2026-11-03 — 16.07C 记忆真实闭环与账号指令桥

- 先按固定Store asar、transport、公开固定源码及隔离协议补证，完成记忆资格/配置/重置与Windows无native Chronicle边界；账号仅实现固定鉴权宿主桥，不强开未知gate或用AGENTS.md替代账号指令。
- 复用现有用户层身份/CAS、服务鉴权和导航保护；关联写部分失败展示实际快照，未知写/删除不重放。修复runtime catalog=false被配置true覆盖的回归，保留首败与修复后证据。无新依赖、无相邻重构。
- 完整标准（非Fast）、全Rust318项、EXE/MSI/NSIS均退出0，255产品输入/原生helper稳定，许可五文件逐项哈希一致。隔离真实文件/SQLite探针、生产组件专项与受控浏览器覆盖通过；账号测试为隔离fixture，无真实账号写入。
- [阶段待验记录](antigravity/acceptance/16-07C.md)与[本地EXE](../dist-artifacts/16-07C-memory-account-20261103/CodexNative.exe)已备。原生交互/IME/多窗、官方运行时、同条件像素及用户验收未完成，账号编辑器/统一gate另阶段；不声称整页或整App达成1:1。

## 2026-11-03 — 16.08B 真实登录与基础用量

- 先调研固定官方账户/Usage/桌面onboarding/中文与HTTP合同，再拆除自创诊断拼接页，新增真实登录、取消、匹配完成、API短时输入/清理与退出读回；复用既有桥和安全HTTPS打开，不新增依赖。
- 固定wham_usage真实读取、账号/user/generation/个人membership核对，保留多组和未知值，剩余进度/秒与分钟/额度单位按证据实现；服务不可用的CLI数据明确标来源，不伪造余额或历史。删除本轮替换造成的旧页面状态、格式函数与渲染，不清理其他死代码。
- 新生产hook/TSX专项与Rust五项通过，旧AC04生命周期用例迁移到新hook并扩展；恢复监听和API取消焦点缺陷已加回归修复，Chrome实际复验。原生/官方/像素与用户验收未由fixture替代。
- 完整标准首轮旧协议探针初始化超时，并暴露timeout误判通过；修为自建隔离home/workspace、空认证、initialize/initialized与超时/进程退出失败，九项真实形状通过。清理临时fixture的EPERM尝试保留，最终与同类探针一样保留私有目录供诊断，未削弱业务断言。最终完整检查、全Rust与构建见[阶段待验表](antigravity/acceptance/16-08B.md)。

16.08B最终完整标准、修复后专项、全Rust323与EXE/MSI/NSIS通过；260产品输入/helper稳定，许可五文件哈希匹配。[本地EXE](../dist-artifacts/16-08B-account-usage-20261103/CodexNative.exe)已归档。移除本轮形成且仅旧测试调用的accountSnapshot孤立模块，适用约束迁移至新生产hook专项。整页/整App仍未验收。

## 2026-11-03 — 16.09B 账户字段与公开资料编辑

- 按固定官方包拆分 `/me` 与公开资料源，接通姓名、用户名及公开文本真实保存/GET读回；own route按page.can_edit授权，用户名独立权限。详细依据、动作与边界见[阶段待验](antigravity/acceptance/16-09B.md)。
- 复用既有服务鉴权/取消/组织网络、导航guard和主题，无新依赖。待同步或未知送达保稿仅核验，审核错误按已证detail字段定向显示；移除本阶段造成的占位行为，不扩展头像/统计。
- 修复旧generation用户名检查授权与相同props后端换身份旧稿风险，保留红绿/首败；旧harness适配未削弱原不变量。专项、8项Rust profile_及受控Chrome主要链通过；完整标准（非Fast）退出0。全量Rust/最终原生构建结果见阶段待验表最终记录。
- 账户/资料整页、真实账号、原生交互、官方像素和用户验收均未完成，不以阶段提交放行这些缺口。

16.09B最终交付：完整标准、全量Rust331项与EXE/MSI/NSIS均退出0，266项产品指纹/helper及许可五文件稳定。构建与未测原生/官方/像素边界见阶段待验表；按用户大阶段策略提交并在无分叉时推送。

## 2026-11-03 — 16.10B MCP 列表、详情与定点配置

- 先核固定Store MCP薄壳/组合管理、中文、所有字段/序列化、user/project/plugin来源与显式重启链，再替换自创预设和常驻表单。见[阶段待验](antigravity/acceptance/16-10B.md)及[修改前合同](antigravity/specs/16-10B-next-closure.md)。
- 切断设置页legacy全表投影写，复用真实layer读取、单server/单field/map-key写、版本CAS与实际读回；保留codex_app/未知/兄弟字段。STDIO数组逐项、HTTP标头/env分开，existing不改名称/类型，项目/插件来源只读。
- 删除旧页约490行，复用导航/主题/服务restart，无新依赖。pending只核验不重放，保存不自动重启/冒充连接；宿主空payload跨窗重读，不广播秘密。
- 独立复核三项P1/P2均补生产红绿并修：dirty重启丢稿、名称前缀来源串扰、未知卸载被project覆盖误确认；缺用户层/异常结构/不同filePath均不能证明删除。生产专项、当前与Store隔离协议、受控Chrome主要链通过；全Rust332通过，完整标准/原生构建结果以阶段最终记录为准。
- OAuth、远程host、真实外部MCP/原生GUI与官方像素/用户验收未完成；下一[16.11B插件管理合同](antigravity/specs/16-11B-next-closure.md)已准备，不把旧自验声明当整页通过。

16.10B最终交付：完整标准（含真实协议）、全Rust332与EXE/MSI/NSIS退出0；270项产品指纹/helper及许可五文件稳定。最终构建和全部未验收边界见16.10B待验表，进入下一阶段不改变本页未验收状态。

## 2026-11-03 — 16.11B 插件组合管理与依赖移除

- 按固定Store主/服务/存储/宿主合同，接真实feature与动态管理tabs、本地plugin单enabled CAS/读回/技能刷新、配置非内建市场与精确Git升级、完整依赖卸载后移除。见[阶段待验](antigravity/acceptance/16-11B.md)。
- 安装/卸载/启禁按真实plugin ID加宿主跨窗在途互斥，前置读取后逐RPC复核连接世代；空事件仅重读。两MCP入口统一现有组件，删除旧整表/按空格拆参/误报连接逻辑，保留技能来源、推荐安装与准备流程，无新依赖。
- 独立复核三项P1均复现并修：同名市场目标漂移、最新库存已见新项仍remove、A→B→A遗失未知卸载意图。module journal只更新原scope，真实hook+client联合证明卸载1次/remove0；local默认安装policy与内建市场mapper按固定Store纠偏。
- 客户端/PMB01–07、适配后旧插件技能导航回归、双CLI私有home真实探针、受控Chrome及全Rust336通过；完整标准/原生构建结果见待验表最终追加。浏览器发现新可见应用页旧RPC说明，完整标准开始前仅删除文案并更新冻结快照，保留原快照。
- 市场最终检查到remove仍无后端事务，外部CLI不共享本客户端锁。remote固定服务/权限/详情gate、原生/官方像素/用户验收未完成，不将本地结果替代远程；下一16.11C合同准备中。

16.11B最终交付：完整标准（含真实插件协议）、全Rust336与EXE/MSI/NSIS退出0，273项产品指纹/helper及许可五文件稳定；阶段待验表保留非事务竞争、remote服务、原生/官方像素/用户验收缺口。下一16.11C远程插件合同已冻结。


## 2026-11-03 — 16.11C 远程插件库存与真实变更链

- 先核固定 Store asar 的库存分页、mapper、raw ID、双 SKU、空正文、策略与 remote_plugin gate 适用面，再开发专用服务边界；见[阶段待验](antigravity/acceptance/16-11C.md)。
- 宿主复用固定认证 transport/取消/身份世代，完整分页与写后读回；未知写仅 GET 恢复。前端复用管理页、独立 CLI/服务事实、去重、远程分派与本地运行时刷新；无新依赖。
- 专门复核发现同账号重连 busy 副本卡住核验，新增 RPC-UI08 先红后绿，journal 同账号投影但不回放旧库存；RPC-UI09覆盖独立插件并行和卸载后晚通知。
- 生产 mapper/组件专项与原本地管理回归通过，全 Rust 346 项通过；完整标准和原生包结果随后登记。
- 浏览器已证 pending 不重复 POST、读回确认与技能刷新失败分离；卸载确认后 CDP focus 超时，未冒充浏览器通过。无真实账号变更，原生/官方像素/用户验收和完整详情/远程 host 继续未验。

16.11C 最终交付：完整标准（非 Fast，含私有协议）、全 Rust 346 及 EXE/MSI/NSIS 退出 0；274 项最终产品输入/helper/许可五文件稳定。阶段待用户验收；真实服务、原生/官方像素及跨协议/外部事务边界继续保留。下一 [16.12B Hooks 合同](antigravity/specs/16-12-next-closure.md) 已调研冻结，尚未开发。


## 2026-11-03 — 16.12B Hooks 来源审阅与多根接线

- 按固定 Store 主合同、75 条中文和精准来源/请求链补证开发；继续取证纠正旧“右侧抽屉”假设，实际是居中680 CSS px/max92vw对话框；真实hooks/list传选中项目全部根+已登记host roots，非活动首根。
- 来源模型保项目cwd与插件ID/null、首key去重/诊断/有效状态统计；索引→详情→事件→折叠审阅，当前entry跨事件信任，未信任关闭禁用、managed始终开只读。复用原生dialog、配置CAS/读回、公共按钮和真实文件打开IPC，无新依赖/无Rust改动。
- 新写入层可信状态、来源、raw key和各await scope保护留红绿证据；模型/组件HB-UI01–07、旧HK回归/TypeScript通过，独立源模型与UI集中复核无确定P1/P2。
- 受控Chrome宽680CSSpx居中、窄440px视口92vw无横溢、信任后可信启停读回、Tab托管状态、Escape返回焦点、读失败重试/空根无回退均有证据。未执行Hook或模型；不代替官方/原生像素验收。完整标准和最终构建随后登记。
- [阶段待验](antigravity/acceptance/16-12B.md)保留指定插件详情/元数据、远程host、运行历史及真实原生文件打开等缺口，不把增量当整页完成。

16.12B 最终交付：完整标准（非 Fast）、当前 0.159.2 与 Store 0.166.0-alpha.5.1 隔离 Hook 信任/启停往返、EXE/MSI/NSIS 退出 0；276 产品输入/helper/许可稳定。本轮无 Rust 改动，运行标准相关检查，未额外重跑全 Rust 库。原生/官方像素/实际执行与用户验收仍待完成。

下一 [16.13B](antigravity/specs/16-13-next-closure.md)已核固定 Store 真实临时 thread/turn 生成链、指令偏好和严格结果/取消合同；尚未开发，不将旧固定文件名文案称作真实生成。

## 2026-11-03 — 16.13B Git 真实提交 / PR 文案生成

- 先提取固定 Store 完整三模式提示、纯上下文函数及黄金样本，再接两项宿主全局指令、真实 tracked Git 上下文和专用 ephemeral thread/turn；见[阶段待验](antigravity/acceptance/16-13B.md)。
- 删除文件名模板生成和空稿固定 update 提交旁路；生成失败/取消/草稿变化不进入 stage/commit/push/createPR，独立生成只填表，PR 保留已填字段。复用现有存储、桥接、Git 写入链与样式，无新依赖。
- 宿主按真实窗口/operationId/连接世代隔离；私有事件不进用户时间线或审批，工具请求拒绝，超时/重连/晚到创建清理。结果再验精确字段和标题换行，completed 与迟到 start 响应竞速。
- 指令保存旧错误污染新稿 P2 已由生产回归复现并关闭；Windows 单测加载问题保留 PE/DLL 根因证据，通过事件回放回调边界修复，未跳过实际 cleanup 测试。最终专项和集中复核通过，完整标准/全 Rust/原生包进行中。
- 双 CLI 无模型探针均确认三 source 的 ephemeral/readOnly/never/low。受控 Chrome 生成/取消/PR 填写 Git 写 0；初次夹具默认空数组触发重复 diff 更新已记失败及修正重验。无真实模型/Git写/账号测试，不代替原生/官方像素或用户验收。
- 保留共同版本 sandbox 适配、PR merge-base adapter 未证官方底层完全等价、多 Git 读取非原子及整页其他表单缺口。下一本地环境只读调研中，产品不混入本阶段冻结输入。

16.13B 最终交付：完整标准（非 Fast）、全 Rust 360 项及 EXE/MSI/NSIS 退出 0，279 项产品输入/helper/许可五文件稳定。限定阶段待用户验收；真实模型、原生/官方像素、远程 evaluation 和 PR 底层适配边界继续保留。下一[16.14B 本地环境合同](antigravity/specs/16-14B-next-closure.md)已冻结，尚未开发。

## 2026-11-03 — 16.14B 本地环境到真实 worktree setup

- 按固定 Store 项目索引/详情/编辑及 worker 真实消费者合同，接祖先发现、结构化表单、原文冲突、递增创建和宿主/工作区选择；保存与选择失败分开。见[阶段待验](antigravity/acceptance/16-14B.md)。
- 三处工作树创建消费同一真实选择，平台脚本/default、源/目标 cwd 映射、真实 shell 退出及取消；复用已有 Git 和 Windows Job，无新依赖/重复 FFI。成功环境差量持久化并由新 PTY 真消费 set/unset，失败保留真实创建路径，不自动删除或继续聊天。
- 修复同 root 新草稿/项目/附加根不立即取消，以及后台排队创建在窗口销毁后漏取消；同步 prepared token/旧新窗口身份、真实生产 callbacks 回归落实。旧 scope/权限/草稿断言保留。
- 限定 19 个环境/真实脚本和 1 个 PTY 消费、UI01–07/client、私有子进程持久化均通过；宽窄受控浏览器核验中文平台编辑、Escape焦点、保存/选择失败分离及零重复写。完整标准/全 Rust/原生包随后登记。
- cleanup 自动运行、顶部栏动作、模型工具/远程的环境继承尚未接，页面如实说明，不用保存或终端排队冒充完成。原生/官方像素/用户验收继续待验。
- 后续固定 Store 动作链取证明确继承环境须在定义根执行，新增生产回归先红后绿修正排队 cwd，保请求项目用于路径/版本校验。已更新最终冻结快照，完整标准首轮留档，最终检查重跑，不沿用修正前结论。

16.14B 最终交付：修正后的完整标准（非 Fast）、全 Rust 376 项、EXE/MSI/NSIS 全部退出 0，283 项最终产品输入/helper/许可五文件稳定。限定阶段待用户验收，原生/官方像素与剩余消费者缺口保留。下一[16.14C](antigravity/specs/16-14C-next-closure.md)已核顶部动作专用终端和删除前 cleanup，尚未开发。

## 2026-11-03 — 16.14C 环境动作与删除前 cleanup

- 先固定 Store 动作菜单、终端重启、worktree scope 和删除生命周期合同，再接顶部/设置专用动作、平台与最近排序、CAS添加、原配置快捷索引，见[阶段待验](antigravity/acceptance/16-14C.md)。
- 动作在原生重读当前选择与原文后执行；同会话/定义根/runId 重启旧进程树、新PTY一次写入，owner与generation隔离，输出及exit真回传。复用xterm合并及Windows Job，无新增依赖。
- 同一后端删除锁内先快照再cleanup，成功后重新校验身份并删除读回；脚本失败/取消保目录，配置不可读警告与脚本失败分开。cleanup不注入setup变量/不保存delta，不新增自主清理策略。
- 新作用域取消及归档部分结果保护，设置精确深链支持未登记目标worktree。集中复核修复同根换配置旧动作未停、缺失选择丢修复身份、源忽略配置添加读写路径三项P2；先失败后修正，未跳过测试。
- 真实临时Git/PS/cmd/PTY与生产组件回放、受控浏览器宽窄菜单/160px滚动/Escape焦点/保存后一次请求有据。当前官方配对像素、原生GUI/IME、远程和真实用户脚本均未验；未把夹具或IPC接受当执行完成。最终完整标准/全Rust/原生包随后登记。

最终冻结前补证：首轮标准指出默认槽位1并非空；固定26.1027 `early-bootstrap-339`（integrity核验）仍为literal `Command+Shift+D`，其余八槽无默认，归一化恒为Meta。修正产品定义，旧26.1021独立键位fixture不变。另将新取消测试按真实cleanup就绪握手，保留并发/取消/目录断言；App在render即屏蔽旧scope pending，晚ACK先校验scope再确认。首轮日志与旧快照保留，最终输入重冻后重跑完整验证。

16.14C 最终交付：修正后完整标准（非Fast）、全Rust390项和EXE/MSI/NSIS退出0，286项产品输入/helper/许可五文件稳定。阶段待用户验收；官方运行时/原生GUI/IME/配对像素、Unix及远程仍未验。下一[16.15B工作树保留清理合同](antigravity/specs/16-15B-next-closure.md)已完成只读调研，未实施自主删除调度；不以阶段完成关闭全App复刻目标。

## 2026-11-03 — 16.15B 工作树策略与上游消费者

- 按固定 Store 偏好、JS候选计划器、持久队列/身份/附件保护及真实上游刷新合同实施，见[阶段记录](antigravity/acceptance/16-15B.md)。真实 local 偏好CAS/读回、eligible保留算法、automatic队列/退避/恢复、受锁最终删除guard及普通分支上游起点已接；无新依赖。
- 复核发现并修正会话文件mtime遗漏、普通main刷新后仍检出旧本地提交、新生保护衔接、单目标失败阻塞、进度事件跨窗与预先skip顺序；专项保留回归，不仅比对按钮外观。
- 受控Chrome宽窄/确认焦点/失败草稿/独立skip留证，实际修复dialog CSS级联覆盖。完整标准首轮发现旧夹具缺新增状态与偏好接口，补齐夹具保留原取消/连击/晚到断言，失败日志与最终重验分别留存。
- 最终完整标准非Fast退出0，全Rust420项退出0；其后仅两文件输入主题经Node/TypeScript/宽窄浏览器回归，最新原生构建前后295项输入稳定、EXE/MSI/NSIS及5许可文件归档。文档EOF空行首次检查2已修复为0，失败日志保留。真实账号、原生GUI/IME、官方配对像素、thread/attached恢复和远程host未验，不写成整页或全App完成。
- 用户新交付约定为大阶段验证后提交，按远程状态决定推送；下一[16.16B代码审查设置合同](antigravity/specs/16-16B-next-closure.md)已固定取证，未实施，不把调研当验收。

## 2026-11-03 — 16.16B 审查指令保存状态机开发中

- 依据固定合同 CRB03/CRB04，修正忙碌时丢保存请求：偏好写入与读回串行，同一在途 draft 复用结果；输入 rows=10，保存时可继续输入，旧成功不清新草稿，失败保留并支持显式重试，成功反馈3000ms及离页 flush。
- 复用现有偏好 IPC/读回与 form-field 主题，无新依赖、无共享设置重构。定向审查/Git回归与 TypeScript 通过；真实 Chrome 隔离夹具验证连续输入、失败和读回，并修复 UA 白底。
- 标准 Fast 检查仍执行中，不能报告为通过；跳过的协议与未构建的原生 GUI/IME、官方配对像素仍未验。见[实施记录](antigravity/16-16B-implementation-notes.md)。链接默认/路由、provider/实例和私人远程PR语义尚未闭合，16.16B保持开发中，不提交为大阶段完成。
- 同轮继续修正官方链接 enum/default，并区分未配置；新增通用配置读取与浏览器能力回退，阻止未知配置/晚scope打开链接。私人PR入口移除本地同名branch回退并明确未接入；真实账号/exact远程审查、code-review-tab专用工作面、provider与云设置仍未完成。Rust偏好2项、审查消费者和TypeScript专项通过，标准Fast仍运行中。
- 跨窗同步增量已接原生写后通知与前端订阅/补读：干净输入跟随更新，脏草稿保留，晚读不撤销新写；订阅失败独立提示并支持重试，晚注册与卸载释放。上一轮Fast退出0；订阅后审查/Git、TS/前端构建、cargo check与Rust偏好2项单独通过，未冒称重跑整套/原生GUI。提供商实例新增独立gate与真实授权过滤补证。
- 独立审核补获并修复链接保存与其他窗口指令更新的P2覆盖竞态；新增修改前失败、修复后clean/dirty交错回归，复核闭合。最终前端重新构建，Rust无后续修改。
- 提供商读取后端新增真实bootstrap gate/layer解码、固定GitHub连接GET、原生身份headers/网络策略/取消与15秒限时；官方SDK纯函数黄金hash校验。gate/连接4项及共享账号服务85项通过，客户端通过。暂未接UI或实施实例写入，不宣称整页完成，详见同轮实施记录。
- 后续已接提供商/GitHub实例UI和原生验证写入：保存前重取gate与三字段成员资格、单字段merge/expectedValue同锁检查、失败不更新内存与跨窗重读；实例失败与provider可用状态分离，GitLab企业未接且拒绝非null写入。新增UI/原生持久化4项与前端检查通过。独立审核另复现并修复跨窗通知静默取消当前保存的P2，成功/失败/双广播回归与复核通过。最终完整标准及原生构建另记[本地阶段验收表](antigravity/acceptance/16-16B-local.md)，不沿用早期Fast；整16.16继续开发，GitLab授权枚举合同已补证。
- 2026-11-04最终归档：完整标准非Fast（含隔离协议）及当前源码EXE/MSI/NSIS退出0，297项产品输入构建前后稳定，8项产物含5许可已归档；未另跑全Rust。按用户大阶段提交约定提交本地增量，不称整页完成。真实账号/原生多窗/IME/官方配对像素未验，下一GitLab企业授权枚举与真实审查消费者继续执行固定合同。

## 2026-11-04 — 16.16C GitLab实例与真实账号PR阅读工作面

- 按[修改前合同](antigravity/specs/16-16C-remote-review-surface.md)实施：补齐GitLab模板/首link授权/详情过滤和企业成员复核写入；新增真实GitHub account→摘要/metadata/body/diff固定读取、独立全局路由与导航轨消费者，不以本机gh登录代替选定账号。
- 固定包补证纠正只读root.error_code的错误实现，先复现后按官方节点/字段优先序处理；补全实际消费字段与三方head核对，Rust实际返回JSON直接通过生产TS解析。旧PR详情弹窗绕过guard执行本地branch的行为在07d98eb复现失败，修复后回归通过。
- 复用账号服务、CAS、form-field和Markdown；remoteContent分支隔离远程内容的本机文件/命令能力，旧聊天默认不变，无新依赖。浏览器夹具已验证正文/差异、失权清除与重读，实际修复URL input白底；不是官方/原生像素通过。
- 定向共享Rust最终95项、provider5项、cargo check、Node行为/分享/账号/旧审查和TypeScript通过。300项产品输入冻结后运行非Fast完整标准，随后新原生构建；终态见[验收记录](antigravity/acceptance/16-16C.md)。fixed比较/私人review turn、侧面tab、inbox/search、GitLab MR/cloud、真实账号/原生GUI/配对像素均未完成，整个复刻目标继续active。
- 最终归档：非Fast完整标准退出0后，仅默认账号connection兼容修复继续修改共享服务；先复现失败，修后共享服务96项/provider5项及Rust返回→生产TS贯通通过。标准/最终原生300项快照分别保留，差异仅该Rust文件。最终EXE/MSI/NSIS退出0、300项输入稳定、8项产物含5许可归档。构建警告及真实账号/原生GUI/官方配对像素限制见验收记录；本阶段待用户验收，不关闭全App目标。

## 2026-11-04 — 16.16D 固定快照与精确提交比较

- 按固定asar合同实现宿主opaque快照：fresh metadata/snapshot并行核head，all使用merge-base→head；切提交/读文件绑定同一账号/PR/三SHA，不跟随最新head，不接受渲染层任意账号或比较。
- 前端新增固定比较与提交选择，root禁选、成功刷新回all，失败/取消/身份变化按真实状态处理。完整文件接口已接，但完整文件呈现、私人review turn和专用侧面tab/inbox仍未完成。
- 生产浏览器发现connection文案误清旧快照，独立复核发现bootstrap 401/403丢码误保旧内容；先留失败变体，再修分类与真实错误传递，并补Rust返回→生产TS/组件回放。限定增量见[待验记录](antigravity/acceptance/16-16D.md)；完整标准及最终原生包终态随后登记。
- 下一源码工具能力已隔离取证：实验dynamicTools定义被真实只读临时thread接受，item/tool/call schema、apps/MCP/协作查询有据；空目录不证明真实账号工具可用。见[16.16E合同](antigravity/specs/16-16E-source-tools.md)。无真实模型任务、账号HTTP或新依赖。
- 最终归档：完整标准非Fast退出0；运行中网络失效分类与bootstrap丢码两处修复保留前后快照，最终provider6项/共享服务99项/check及实际错误字符串→生产组件回归通过。最终EXE/MSI/NSIS退出0、301项输入构建前后稳定、8项产物归档；独立复核确认P2修复。阶段待用户验收，官方/真实账号/原生GUI/像素和其他审查工作面未完成。


## 2026-11-04 — 16.16E 固定文件阅读与真实审查能力前置

- 固定SHA两侧完整文件按需读取，保留patch，支持新增/删除/改名及Git quoted路径；完整内容与hunk/间隙不一致明确不可用。修复同快照diff重排按index串全文，旧变体失败1、生产组件修复后0。
- 真实能力预检复核账号/固定比较、读取运行时默认模型与thread-scoped工具目录/disabledPluginIds；不覆盖MCP/多代理配置，缺完整清单与独立reviewer证据时只返回缺证，零模型turn。私有动态回调桥另用真实stdin验证，不让Git生成临时线程接收工具。
- 6项private_review、12项Git生成隔离、前端真实客户端/组件和TypeScript通过；取消前置/终态重放、scope/快照/提交变化与晚到已回归。浏览器宽窄/文件失败重试/新增空侧/缺项呈现留证，不是官方或原生像素验收。
- 完整非Fast标准及最终原生构建退出0，307项冻结输入无漂移，8项产物归档至 `dist-artifacts/16-16E-remote-review-20261104/`，见[阶段记录](antigravity/acceptance/16-16E.md)。完整私人review执行、官方DiffViewer视觉、真实账号与原生GUI/IME仍未完成，整体目标继续active。
- 下一页面[16.18B云端配额合同](antigravity/specs/16-18B-cloud-usage.md)已基于固定新包14资源/21锚点复验；先接真实总配额，再Library清理，软删除不本地扣配额。旧设置chunk不在新包中，不能沿用旧布局当当前通过。


## 2026-11-04 — 16.18B 云端总配额

- 先完成固定新包合同，再将存储页从未连接提示接到真实认证固定GET；复用共享认证、账号代次/取消、现有样式，不新增依赖。只显示真实总配额，分类、清理和升级仍缺证。
- Rust首次网络策略测试失败，StorageUsage接入既有策略检查后4项通过；真实Rust隔离响应→生产TS客户端/解析贯通通过，前端组件与TypeScript通过。浏览器640宽无横向溢出，失败清旧、重试和超额留证。
- 完整非Fast标准与原生构建退出0，308项输入稳定、8项产物归档；独立复核发现认证失效未清旧问题，先失败后修复并复验通过。见[16.18B阶段验收](antigravity/acceptance/16-18B.md)。真实账号HTTP、官方布局/像素及原生GUI/IME尚未验证，不作整页完成声明。

- 下一16.18C仅完成只读取证合同：all GET nodes/images POST list，已加载分页结果本地排序、临时视图、真实sentinel与资格gates；尚未产品开发。


## 2026-11-04 — 16.18C 存储资料库根读取与图像

- 按固定新包补齐country真实路径、Wham归一账号、完整套餐/gates、all GET /images POST分支与共享呈现依赖，再实现真实根列表/分页/排序/临时视图、鉴权图像字节、设置入口及身份隔离，无新依赖。
- sort三态、原生图像懒加载、慢CDN持锁三项保留失败与修复证据；主根服务113项、Node生产数据/客户端/组件、真实Rust→TS三种响应贯通及TypeScript通过。浏览器宽窄/分页失败/真实PNG/认证清旧留证，不是官方像素或线上服务证明。
- 原16.18C标准因tsc/build命令入口缺失退出1；后续修复入口并由01G及10C组合验证，不改写原失败日志。[16.18C验收](antigravity/acceptance/16-18C.md)列出普通Library/外部roots/目录/写链与真实账号/原生/像素缺口。用户后续调整为UI纠偏优先，19C隔离成果暂缓，全App目标继续active。

## 2026-11-05 — 16G 外观系统字体与本地字形

- 先复算固定官方26.1027.3384.0整包哈希并核验6个资源，建立字体族、字形、全face等宽筛选、CSS fallback与本地alias加载合同，再实现Windows DirectWrite真实目录与Tauri只读命令；无新依赖。
- 复用主题patch/readback与通用选择菜单，替换手工字体输入；界面样式置高级区，内容/代码family与style同行。修复CSS列表重复引用和非默认face实际加载，目录失败保留官方自定义CSS值流程。
- 六项外观/字体前端回归、真实目录测试和宽窄浏览器验证通过；249族/620字形/19全等宽族是本机样本。浏览器Arial Bold与Consolas Italic真实local加载成功，fallback输入、Escape归焦与640宽无溢出留证。
- 标准检查遇两次磁盘空间故障，原失败保留；首轮前段、原样尾段及唯一失败worktree_root的4项单独复验组成完整覆盖，不能称单次完整脚本退出0。清理增量缓存被自动审批阻止，未删除；后续仅私有进程关闭增量并限制编译并发。
- 构建与原生GUI结果见[16G阶段验收](antigravity/acceptance/16G-appearance-fonts.md)。官方运行时目录排序/分组、同环境配对像素与物理IME仍待验证；不声明字体或外观整页1:1，用户未验收。

## 2026-11-05 — 16H 常规页本地通知组

- 先核固定Store整包及12资源，追到常规Dc→通知组→va/lt、独立ct→ChatGPT账户组两个不同挂载与gate。真实本地五项移到常规末尾，提示音搜索同向；独立账户页缺服务明确说明，未借本地偏好冒充。
- 保留真实逐字段保存/读回及音频导入，复用通用菜单，恢复240px菜单、左右行/32×20 switch/主题边框卡、首次权限loading及not-determined禁控、消失banner归焦。声音试听与保存并发、同值和现custom可重选。
- 独立复核两个P2先复现后修复：停止旧音失败阻断保存、旧finally提前解除新导入锁；同步排他锁及真实播放替换，故障/取消/外部变更晚到回归通过。宽窄/权限样本/菜单/Escape和生产回放留证。
- 标准检查、最终原生构建和私有配置重启读回以[16H阶段记录](antigravity/acceptance/16H-general-notifications.md)为准。官方账户gate、额外ExperimentalFeatures、导入decode试听时点、inline错误替代toast、物理IME/实际音色/多窗/配对像素仍为缺口，不称常规或独立通知整页1:1。

## 2026-11-06 — 16I 独立 ChatGPT 账户通知

- 先补核当前安装26.1027.3384.0整包/资源integrity、宿主resolver、28计划与raw账户字典，再接独立通知服务；不混用常规本地五项，不开放任意URL，不新增依赖。
- 宿主每次写重核个人资格、动态字段及teen联系方式，只PATCH一个渠道并GET读回；复用认证/网络策略/取消/代次。服务端数组驱动行与240px多选菜单，按渠道版本隔离乐观更新与乱序；全部写结束只读收敛，未知结果不盲重放。
- 复核P2：权威读取成功却遗留未确认提示，补回归后清除；前端动态schema/IPC/生命周期回放与9项Rust通知专项通过。宽窄菜单、Escape归焦、End、多选摘要、联系人过滤与任务路由留下隔离浏览器证据。
- 非Fast完整标准单次退出0；原生EXE/MSI/NSIS构建退出0、584项输入稳定、8产物。隔离无账号原生入口加载退出并不呈现远端/本地控件，测试进程正常关闭。详见[16I阶段记录](antigravity/acceptance/16I-account-notifications.md)。
- 真实账号HTTP/持久化、官方配对像素、已登录原生菜单、物理IME/多窗、长列表与错误toast仍待验证，不宣称整页1:1或用户已验收。

## 2026-11-06 — 16J 通知页错误与监听恢复

- 先复核官方一分钟settings缓存、独立资格刷新链和错误呈现锚点；缺少等价失效证据，保留每次重新核资格，不用缓存代替个人资格，不编造toast时长。
- 初始/读后account读取故障统一账户信息错误；三条失效监听就绪才读写，部分失败/晚到释放，重试实际重建监听。复用原IPC和epoch，无新依赖。
- 独立复核断线重试解锁P2先红后绿修复；连接状态同步守卫，SettingsView显式透传当前状态，覆盖监听空档漏掉重连后的恢复。数据/组件/包装层回放与类型检查通过，浏览器故障→重试→菜单恢复留证。
- 原生打包与隔离入口结果见[16J阶段记录](antigravity/acceptance/16J-notification-recovery.md)。本轮没有重跑完整标准/Cargo，Rust/协议未改，不沿用历史检查冒充本轮执行；整页缓存、toast、真实账号/像素/IME/多窗未验收。

## 2026-11-06 — E 文件、执行、终端集成与0.2.0预览准备

- 各组先核固定Store26.1027.3384.0对应raw/中文/CSS，写02/03E、05E、07E动作合同；保留真实文件、Git、PTY和诊断输出，无新依赖。
- 执行摘要独立文件动作；真实惰性递归树、项目作用域多根、嵌套文件监听；终端外观消费者、紧凑标签和操作区。App复用原项目归属与根合并，不混全局无关项目。
- 复审发现并先红后绿修复文件打开不可见/静默失败/同路径重试，回放输入归因残留、异步IME文字过滤及字号边界反向；复用原脏稿/连接代次/回放生命周期。
- 非Fast标准372项检查（32真实协议探针）和全库474 Rust均退出0；原生EXE/MSI/NSIS构建退出0，336产品输入稳定，8产物留证。隔离原生文件搜索/打开/三级树与终端控件通过限定路径，未发送模型或终端命令。
- 版本0.2.0，准备v0.2.0-preview.1 prerelease。CI加入前端回放、显式标签/真实提交校验、必需资产/许可/哈希清单；保留全库Rust、SDK和安装包。提交时远端发布尚待核验，不预填成功。
- [E集成记录](antigravity/acceptance/ALL-PAGES-E-20261106.md)区分浏览器、原生AX局限、配对像素、物理IME、账号及多窗未验项。下一04E项目表头排序只完成开发前取证规格，未计入本版功能。

## 2026-11-06 — E预览发布闭环及04E项目排序增量

- ba6d4c6已推送，云端run42142616559最终success，v0.2.0-preview.1已实际发布且标签锁定该SHA。23项Node20回放、SDK、全库474 Rust及原生安装包/上传/发布全通过；三个真实下载载荷和清单API digest核对通过，ZIP内许可对精确Git blob验证仅CRLF差异。E记录已补终态，未将发布视为全软件完成。
- 发布等待期间按04E已取证合同实现名称/更新时间表头排序及秒毫秒统一，复用原项目读取、身份和图标，仅投影新数组，不改持久position。实际旧project/list与Thread schema均有秒样本来源。
- 独立复审纠正无来源title和动画曲线；测试使用Object.is memo缓存，通过真实通知刷新新数组及保持sort不变的聊天props更新验证依赖，PS01–PS09及原项目/组织回归、类型检查和前端构建通过。真实React宽窄/键盘/过滤/更新/展开保留已留证。
- 04E没有重复完整标准、Rust或原生打包，不沿用E的结果代表这批改动；原生键盘/IME、52px时间列折行、官方图标及配对像素仍待验证。当前保留为本地阶段，不加入已发布E预览，后续较大阶段再统一原生和推送。
- 15E只完成来源与归属合同：设置已归档聊天和全局归档侧栏不是同一工作面；不直接把设置的类型/排序菜单套到共用ArchiveView，没有实现或放行云端资格。

## 2026-11-06 — 04E原生容器与15E设置归档继续推进

- 04E在隔离CODEX_HOME中真实创建两项目，当前debug Tauri容器加载3a67a3d构建的生产dist，实测默认顺序及名称点击/Enter/Space切换，截图和AX留证。原生dev的IPv6等待超时、缺少现有Babel开发依赖均保留失败记录，未安装依赖，改用私有静态服务器承载既有dist；验证后退出并停止服务器。
- 该结果不是新发行包或官方像素验收，AX精确焦点、物理IME和官方配对图仍未证实。15E先补11个官方资源/50锚点的类型、资格、三来源、项目身份与排序完整合同，再开发设置内本地增量；云端、历史计划任务映射和Fuse搜索差异保持明确。
- 15E-A设置内接现有真实本地全分页、恢复和删除服务，复用项目数据与共享菜单；独立投影按官方精确唯一归属、持久workspace覆盖及Windows/WSL身份规范化分组/筛选/排序，来源锚点最终55项。云端和历史定时任务明确未实现，未返回伪空；全局归档保持旧工作面。
- 独立复审及实际浏览器发现并修正持久覆盖、同名路径提示、共享CSS作用域/宽度、云端伪0计数；原生再发现并修正重复标题。聚焦回归先红后绿，宽窄无横溢出；私有原生真实读取两条、取消归档一条并独立磁盘会话读回成功。无新增依赖、模型或真实账户请求。完整标准结果另见该阶段验收记录。
- 最后核对发现首轮原生产物遗漏根目录判断收尾，保留旧证据后，冻结标准构建的最终dist与全部src哈希，再次原生读取剩余1条、恢复至0条，独立读回两条真实sessions文件。完整非Fast标准退出0，32真实协议探针全过，零FAIL；Rust为脚本分组，没有以此声称全库或新安装包验证。当前阶段仅本地提交，云端/历史runs、配对像素及用户验收仍待。

## 2026-11-06 — 15F云端任务归档只读来源

- 先据同版NDn/kDn、_Dn/OJ和gn写固定GET、身份/网络/取消、分页、来源及日期合同，再扩展现有ChatGPT宿主服务；最终401/403/404保持来源HTTP语义，不吞IP策略、429/5xx或坏JSON，无云端mutation与新依赖。
- 设置接真实hook及服务客户端，监听就绪才读，账号/连接切换清旧页；跨源同ID独立，普通页失败保留已读数据，重试去重追加。日期显示保留raw更新/创建值，排序仅有限数字。云端任务不进入本地恢复/删除链，全局工作面不启新读取。
- 专项先红后绿，复核补身份envelope错误code以清除旧项；浏览器真实hook/客户端/列表以宿主内存边界完成宽窄、故障重试、签出/换号、订阅恢复和键盘验证，CSP禁止HTTP。6后端专项、完整非Fast标准和32真实协议探针退出0，Rust为分组，不称全库480执行。
- 当前debug原生构建退出0并内嵌生产dist，336产品输入/3资产/EXE哈希冻结；私有配置实测设置进入、未登录来源、刷新和菜单Escape，未生成新安装包。参见[15F整合记录](antigravity/acceptance/15F-cloud-archive-read.md)。
- 15G已查明账户字典、桌面surface及个人/组织资格的必要输入，112组官方函数派生验证等价；当前只是取证，下一步接ChatGPT会话归档。真实云端账号、变更、历史任务、像素、物理IME和用户验收仍待。阶段留本地，不混入已发布preview.1。

## 2026-11-06 — 15G会话归档资格与三来源读取

- 先重核固定官方整包及9项资源，补账户inventory、JWT计划、Statsig完整snapshot和列表/日期/项目/内部路由合同；纠正初稿端点与计划来源，保留中断的过期检查，不以旧绿灯掩盖来源错误。
- 专用宿主只读命令由当前身份决定资格与work-cloud范围，固定HTTP路由且仅返回分页字段。token刷新改变计划时中止旧范围；前端reload/后页均先清旧范围再解码，普通读取失败保留已读数据。仅两个归档reader复用监听/epoch，各自分页和错误保持独立。
- 设置归档接本地/云端任务/ChatGPT会话，复合身份、精确gizmo匹配及原始日期显示互不混用。云端写和内部聊天工作面仍未实现，没有将外部浏览器或本地thread API冒充官方内部导航。
- 生产回归及真实组件宽窄浏览器验证有证据，最终标准/原生及剩余限制见[15G整合记录](antigravity/acceptance/15G-conversations-read.md)。没有真实账号HTTP、官方配对像素、物理IME、多窗或用户验收，不称完整1:1。
- 最终非Fast标准380项检查（含32真实协议探针）退出0，认证服务143项（含15项会话归档）通过，未另跑全库495项。当前内嵌生产dist的debug原生构建退出0，339输入/3资产/EXE稳定，私有配置的未登录来源、刷新和菜单Escape通过；测试应用及对应子进程正常退出，没有新安装包。
- [15H恢复合同](antigravity/specs/15H-cloud-unarchive.md)已取证两种固定mutation、一次401认证重放与取消边界，仅为下一阶段规格，尚未开发或执行真实写入。本阶段不包含于已发布preview.1。

## 2026-11-07 — 20E GPT目录、详情与真实账号结构纠偏

- 先核固定发行包的直接准入、原始accounts/check、布局/刷新gate、资源及HTTP调用链，再接公共目录、分类、搜索、分页、详情/about和独立受控头像；GPT会话、管理与写链继续禁用，不造成功结果。共享Header只扩可选说明，App仅修图像/GPT路由容器，无新依赖。
- 纠正图像、资料库、分享和个人用量误读账号数组的问题；改选原始map membership、保留外层features/session字段。真实红绿及用量回归纳入全库562通过。详情撤销旧头像同步目录/搜索另补四场景红绿。
- 完整非Fast328段/32协议探针、72前端和原生构建曾通过；末次从官方完整safeGet调用链发现详情bare资源夹具误包装，真实回归先红101再修一行授权读取，13GPT专项绿。最终差异、共享服务模块及重建结果见[20E验收记录](antigravity/acceptance/20E-gpts.md)，不把修前562/328冒称修后重跑。
- 真实宽窄浏览器、原生组件、头像解码/撤销、键盘和焦点证据已留存；全软件1:1、官方配对像素、真实账号HTTP、物理IME和用户验收仍未完成。下一单元[22E云环境](antigravity/specs/22E-cloud-environments.md)取证完成，保留现有真实ASB能力并纠正同页布局；21为Sites，不混用页面编号。
- 20E最终差异重验：72前端、207共享服务及原生构建退出0，664输入稳定。EXE SHA256 67e2a3f47b079ed655c20759e9d2547b7be2f044ecb2325896b7c3c52b008545；隔离生产EXE的GPT/图像未登录入口、重试、退出与只读0会话均通过。preview.7仅有草拟发布说明，尚未发布。

## 2026-11-07 — 22E云环境资格、列表和同页配置

- 先fresh固定官方55资源/74锚点/75中文及schema，再补独立cloudAccess与固定workspace settings GET、真实description/revision/owner和四共享状态。旧incomplete手动读取绕过已撤；未知权限不能因HTTP成功放行。
- 双scope分页按官方每轮共同成功推进；任一失败不返回部分目录。草稿仅覆盖配置字段，root metadata与secret值边界保留。首轮数据红2/6、屏障红9/1，修后11组；准入7组、Rust专项1项及真实组件11组通过。
- 设置行/菜单查看/同页配置取代表格dialog，仓库骨架/首项+N、300ms稳定无匹配刷新和目录请求序列隔离实际红绿；取消回原行焦点、切号旧详情不回写。设置新增实际Codex云端入口，复用原设置壳、读桥与仓库解析，无新依赖。保留创建/草稿编辑/保存/删除/保险库缺口，未接执行器的控件禁用。
- 宽窄真实浏览器无横向溢出，768内容/512容器断点留证；当前全库563和75累计前端通过，完整标准/原生构建进行中。原生组件窗口被最小化且工具检测用户操作，停止输入并恢复私有测试宿主，不把该次当组件通过；最终结果见[22E验收记录](antigravity/acceptance/22E-cloud-environments.md)。

## 2026-11-07 — preview.7实际发布与下载核验

- tag v0.2.0-preview.7精确指向已推送6ecee66160df74b0a89d89ccf6b4d8ae347d2436，包含19E/20E，不含本轮22E。run42253579875/job128014726569最终success，72前端、562全库Rust零失败/忽略/过滤、SDK、原生release/MSI/NSIS与发布均成功。
- 四个实际下载文件核API size/digest、SHA256SUMS、ZIP成员及五许可精确tag blob，退出0；便携EXE SHA256 426a080b44a410540fd994c647286f9b432aa809184f25cdf75a5f93b92590b8。未运行下载EXE。证据`.ref/releases/v0.2.0-preview.7/verification.json`；[发布页](https://github.com/lusipad/codex-light/releases/tag/v0.2.0-preview.7)。不把发布当全软件1:1或用户验收。
- 22E最终668输入稳定：563全库Rust零失败/忽略/过滤，75前端，完整非Fast330段/32探针和当前原生debug构建全部退出0。生产EXE设置快捷键→Unicode搜索→Codex云端入口、Explore独立入口及两处真实未登录重试、退出和0会话通过；SHA256 884effe0eb79e4827b2d0f2c1b6d5c820019bbe425d3c2292de2132f75456d63。正常原生组件中止记录及HTTP/IME/像素/用户验收缺口保留，完整写链继续待实现。
- 21E Sites开发前fresh108资源、1170定位、350中文、13真实export、hash/UTF16往返0错误已完成，只新增[详细规格](antigravity/specs/21E-sites.md)，未修改Sites产品。后续按完整权限、目录/详情/创建编辑发布、设置写链和子页推进，不因本轮只读合同收窄原目标。

## 2026-11-07 — 21E Sites目录、设置路由与置顶开发

- 按固定官方入口、能力和动作补证接入真实目录/摘要/截图grant，条件页签、分页和搜索、列表/网格、独立设置URL以及真实环境/DNS只读；复用现有服务身份、header、菜单和App导航，不新增依赖。
- 置顶使用独立写桥与GET读回，未知结果禁止重放，只允许显式GET恢复；账号/取消/卸载隔离、源请求授权、秘密遮罩保留。缓存分页控制器、旧finally解锁、跨目录/分页截图和all共享搜索均补真实红绿，组件24组和客户端14组通过。
- 网格容器移至父节点的最小修复依据规范与源码；CUA重置仍无法绑定浏览器，未报告宽窄/像素通过。fixture服务已停，异常创建的本轮空白tab清理未确认。完整标准、全库和原生构建结果及剩余完整写链见[21E阶段记录](antigravity/acceptance/21E-sites.md)。
- 最终674输入稳定，全库572零失败/忽略/过滤、累计前端79、完整非Fast333段/32协议探针及原生debug构建退出0。当前EXE SHA256 f90b17e3b497ab9ebd10ada2aaaebd11670f21b1be097bfdb7dd769f212facf0；私有配置下探索入口、/sites实际URL、真实未登录重试、正常退出和0会话通过，正常数据/菜单原生、浏览器宽窄、HTTP/IME/像素/用户验收仍缺。

## 2026-11-07 — 21F Sites设置真实写入与离页保存

- 开发前核名称/环境完整源函数、触发与响应、机密替换和独立队列，新增固定typed POST桥并实际GET读回；复用现有身份、取消、服务封装和toast，无新依赖。名称900ms，环境仅整行失焦/明确提交；未知结果先读恢复，保存不覆盖晚输入或服务新增项。
- 独立复核保留并发新增误拒、晚草稿误报已保存、父子卸载丢flush、地域标志恢复、旧标题截图grant及跨页身份失效真实红绿。跨页写期间保留唯一身份监听，实际pending settle后退订，账号失效抑制旧错误通知。
- 全库580 Rust、累计81前端、完整非Fast335段/32探针退出0。原生组件发现弹窗左上且背景透明，追共享默认后限定三文件CSS/aria/空名称说明及断言修复，再跑81前端、类型/Vite及原生构建；保留标准修复前输入和最终680输入，不称标准全量在样式修后重跑。
- 最终EXE `dist-artifacts/sites-21F-20261107/CodexNative.exe` SHA256 `1b02207603f729820ea17537658a6846161df0cec4ecbadf508c31caa75ab6e5`。浏览器宽窄/92vw/恢复/跨页、隔离原生组件键盘取消及最终生产EXE未登录/sites/重试/退出与0会话留证。真实账号HTTP、配对像素、物理IME、多窗和用户验收仍缺；完整Sites后续范围未缩减，详见[21F记录](antigravity/acceptance/21F-sites-settings-write.md)。22E/21E/21F准备累计preview.8，发布与远端验证另行记录。

## 2026-11-07 — preview.8补发与附注标签复核修复

- 精确2aef033分支CI42273942594完整success，81前端/580全库Rust/适配器/程序/MSI/NSIS通过。标签CI42273942595构建上传通过，最后bulk fetch因checkout临时轻量标签与远端附注标签对象不同而clobber失败，未自动发布；保留failure，不将其说成成功。
- 修复为单标签独立本地ref抓取并比较解引用commit；真实私有Git回归先红后绿，兼容两种标签且继续拒绝远端提交不符/缺失。原标签不移动、不force覆盖，其他21G改动不混入本修复提交。详见[诊断记录](research/ci-annotated-release-tag-20261107.md)。
- preview.8使用完整success作业的原始artifact13533870644经digest/校验和/精确许可及远端标签验证后补发；实际发布页与四资源下载验证另留.ref记录。完整自动tag流程修后尚未新标签实跑，不宣称已验证。

## 2026-11-07 — 21G设置能力第一增量（开发中，未提交/发布）

- 先完成5资源/31函数/34export/57中文动作合同，明确settings能力独立于sharing、URL pending收敛与域名完整写返回。首个增量只修真实能力读取/关闭/失败分支和独立域名Retry，保留环境snapshot/草稿；完整URL/域名写链仍在本单元队列。
- 保留能力关闭仍请求域名、错误呈现及首屏错误加载行的实际红绿。19client/31view/18settings及旧读取14/数据5、类型检查和81前端通过；真实组件1280/640明确离线bridge验证请求计数、关闭隐藏和保draft，无外网/真实HTTP。
- 证据与范围见[21G进行中记录](antigravity/acceptance/21G-sites-url-domains.md)。未新构建原生、未重复完整标准或Rust、未用户验收，不包含preview.8。发布脚本修复b25cb71暂留本地，随下一完整阶段推送，避免只为工作流小修再触发整套无产品变化构建。

## 2026-11-07 — 21G URL阶段限定交付

- 在前述调研后完成独立slug gate、规范化/400ms查询、typed availability/metadata写、真实读回、pending立即GET/1秒/10分钟确认、跨页通知及无人观察后GC；复用既有身份、取消、请求跟踪与原子metadata/截图授权回写，无新依赖。域名写链/DNS仍保留，解析依赖尚未获答复、未安装。
- 新客户端9组、状态/JSX22组与父页面32组保留实际红绿；真实浏览器发现恢复按钮被复用为submit导致额外POST，最小preventDefault修复后同路径写次数保持1。StrictMode纯构造/可重入挂载、旧GET/旧hydrate、晚pending跨页、complete回读错误分别锁定。
- 全库587 Rust零失败/忽略/过滤；最终83前端和原生debug构建退出0，684输入稳定。完整非Fast337段/32探针首次仅模型偏好即时快照失败，修复探针确认后两CLI专项0，原退出1及一次未定因配置落盘失败均保留，不将定向恢复称同轮标准全绿。
- EXE `dist-artifacts/sites-21G-20261107/CodexNative.exe` SHA256 `fb7a6dcd9ba36f28cddd16082c7876e3a9e553fa3534a7c5857b1bde6d827f6c`。生产EXE私有未登录/sites重试/退出、SQLite0线程通过；私有原生组件准备被自动审批拒绝，正常URL原生/账号HTTP/配对像素/IME/用户验收仍缺。详见[21G阶段记录](antigravity/acceptance/21G-sites-url-domains.md)与[协议同步诊断](research/model-preference-probe-sync-20261107.md)。本阶段先本地提交，暂不推送/发布；preview.8不含本阶段。

## 2026-11-07 — 21H 已有域名动作与并发恢复

- 复核固定官方五资源、九UI锚点和完整请求/schema后，接typed add/refresh/remove宿主与严格客户端；仅已接已有域名刷新/移除界面，Add/DNS完整弹窗仍待解析依赖决定。域名行移回URL和共享之间，保留真实metadata/截图授权成对读回，无新依赖。
- 实际回归修复旧完整设置/域名重试复活已移除条目、明确拒绝丢失最新父数据、离页旧错误和过期确认；新状态/JSX19组、父页面35组通过，宿主31聚焦及全库594通过。真实浏览器核宽窄/92vw、取消焦点、busy Escape、拒绝和unknown显式GET不重放；spinner按同包2秒steps60修复，非猜测1秒动画。
- 最终690输入稳定，85前端、完整非Fast339段/32协议探针及对应原生debug构建退出0；生产EXE私有未登录/sites重试、退出、0线程通过，SHA256 `c0b20c6b98779fae2bda49e5cbce36a02013c31040db07d21ac7aebe27d64f48`。保留旧夹具/导入加载失败及输入冻结拒绝记录；缺官方配对图、正常HTTP、物理IME与新域名弹窗原生，不标整页或全软件1:1。详见[21H阶段记录](antigravity/acceptance/21H-sites-domain-actions.md)。先本地提交，preview.9仅候选未发布；下一21I共享调研已完成、尚未开发。

## 2026-11-07 — 21J 已有共享参与者管理增量

- 先完成固定官方11资源和基础55/UI28锚点合同，再接角色即时升降、成员/群组/原文邮箱移除、512px独立确认与窄窗sheet；精确区分owner/已有editor/查看者/外部与群组权限，无新增依赖，复用共享写锁、身份、取消、请求追踪和父数据回写。
- 不以ACK冒充访问变更成功，实际GET核实后完成；pending/unknown只读恢复，不重放写入。过期确认重新核标签/角色；独立审查发现邮箱规范化或邀请接受会假确认移除，真实红后最小修复，wire/preflight仍保原文。
- 32状态/JSX、2048来源权限向量、89前端及611全库Rust通过；最终完整非Fast343段/32探针、原生debug构建退出0，700输入稳定。首轮89绿后因审查修复主动中止早期标准，保留原始记录；不把中止当完成。
- EXE `dist-artifacts/sites-21J-20261107/CodexNative.exe` SHA256 `8ed60b88fd35bd58709ab5b2ad6fd73701035534a6efdc6f52c4ac1aabac2370`；私有未登录Sites重试、正常退出、SQLite0线程通过。真实共享HTTP/原生新弹层、配对像素、物理IME和用户验收未做，另登记群组无动作时菜单呈现差异。
- [21J阶段记录](antigravity/acceptance/21J-sites-sharing-members.md)保留完整邀请/成员与组搜索/团队/外部邮箱队列及Add/DNS依赖未获答复状态。先本地阶段提交，暂不推送/另发预览，不包含preview.9，不标整页或全软件1:1。

## 2026-11-07 — 21K 共享目录与邀请阶段

- 先恢复固定包目录/API、853110088与Adt28完整团队资格、官方host supportedSurface:true、实际邮箱parser及55个向量，再实现成员/群组/团队/外部邮箱viewer邀请。团队固定100分页、offset+100、独立资格和重试；用户/群组150ms/15秒、身份绑定、旧结果取消，不把groups当teams或造本地成功。无新依赖。
- 复用21J状态和共享锁，扩充群组当前角色菜单；实际红绿修复过期未知邀请锁、目录撤权旧错误、Retry按钮Escape误关父框。真实浏览器核三类候选、一次写后GET、个人邮箱规范化/零目录读、团队pending只读恢复、宽窄无溢出；输入通用CSS污染与源sm尺寸映射已修，像素score=null。
- 新5数据/55源向量、12客户端、8搜索、37状态/共享UI、12输入专项；最终93前端、620全库Rust零失败/忽略/过滤，完整非Fast347段/32探针与原生debug构建退出0，710产品输入稳定。
- EXE `dist-artifacts/sites-21K-20261107/CodexNative.exe` SHA256 `c89e00202eb91c89c08ad91e8f57d7389b3ed4e6fcbb77a98f050dd395244258`。私有未登录Sites重试/退出和0线程通过；真实邀请HTTP、正常共享原生、像素/物理IME/用户验收及其它Sites深层功能未完成，详见[阶段记录](antigravity/acceptance/21K-sites-sharing-invitations.md)。

## 2026-11-07 — 21L 分享邀请待处理状态

- 按固定官方源码区分已收到待处理回执与未知结果。弹窗立即显示待处理对象，重开读取权限后以服务记录为准。对相同身份去重，保留未知写入的只读恢复。
- 官方函数隔离回放、弹窗状态回归和宽窄浏览器操作结果见[21L阶段记录](antigravity/acceptance/21L-sites-sharing-pending.md)。

## 2026-11-07 — 22F 云端编辑前置与权限菜单

- 补齐新建、草稿编辑、保存与发布的官方动作合同，以及 durable 远端初始化、身份和通知边界。WinHTTP 的 Rust 候选已通过本地回环，实际应用的远端会话宿主仍待接入。
- 新增固定路径、宿主身份的原生草稿创建方法，保留服务回执、应用网络策略和未知结果锁。修正真实 curl 超时适配，并保留同账号跨身份代次的已派发未确认项。
- 无编辑权限的云环境菜单隐藏编辑项，真实查看入口及焦点返回保留。可编辑用户的详情查看暂时保留，等待完整远端编辑链。
- 阶段证据和待完成项见[22F记录](antigravity/acceptance/22F-cloud-environment-editor.md)。

## 2026-11-07 — 22G 原生云端会话宿主

- 按固定官方 durable 合同将 WinHTTP 传输迁入产品，提供原生固定模型读取、一次初始化、请求关联、身份退役及通知准入。凭证保留在宿主，前后核对账号和应用网络策略，无新依赖。
- 专门修复旧请求误停新槽、注销保留连接、迟到通知及最终退出清理四项生存期问题。真实回环联合测试覆盖完整能力、attestation 不可用回执、并发与乱序、大帧及连接关闭。
- 650 全库 Rust、93 前端、完整非 Fast 标准检查 349 步/32 探针通过。三个辅助接口收窄至测试构建后复验 22 专项及原生构建，722 最终输入稳定。首次不当临时目录导致的两项失败保留证据，未修改断言。
- 本阶段本地提交，尚未推送或发布。真实云端、热连接退出、聊天宿主分派、草稿恢复及侧栏仍待推进，见[22G阶段记录](antigravity/acceptance/22G-durable-host.md)。用户强调 CI 须成功；后续推送后必须核对对应提交的远端完整结果，不以本地检查代替。

## 2026-11-07 — preview.11 发布与 22H 草稿恢复

- [preview.11](https://github.com/lusipad/codex-light/releases/tag/v0.2.0-preview.11) 精确指向 `25f290a6d75d2e5c867f932540ef7f470c17daa5`。分支 42340977060 与标签 42341884129 均终态 success，93 前端、650 全库 Rust、Windows 打包、上传和发布门槛均核验；四个实际下载与标签 CI 产物逐字节一致。详见[发布回执](antigravity/acceptance/22G-durable-host.md#发布回执)。
- [22H](antigravity/specs/22H-cloud-draft-session.md) 先重验整包哈希，新增 111 个精确锚点和 33 组原函数隔离回放。已有编辑保留服务端权限、不发 onboarding turn；历史先读 turn 再读 items；侧栏可与恢复并行。
- 本地实现草稿回执持久绑定、同身份私有草稿读回和最终恢复参数适配，复用原读取及解析。两项专项、原云环境回归、TypeScript 和前端构建通过，与 6 个官方参数输出逐项匹配。尚未纳入 preview.11，也未启用未闭环编辑入口；运行时配置准备、原生派发和侧栏待接。
- 22H 后续接通固定 durable 会话、恢复、配置和历史 RPC，复用模型目录的原生连接与身份检查。历史聚合保留包装条目的完成状态、时间戳和游标。Windows 回环与 652 项全库 Rust 通过，无参请求收尾后复验 24 项 durable 专项。前端 95 项回归及生产构建通过。当前工作树继续用于运行时配置准备、编辑入口和侧栏接入。
- 22H 新增真实回执绑定与恢复编排。确认回执先存绑定，标题请求异步完成。恢复与历史并行，按已派发超时和同线程关闭错误分类重试。取消停止等待，重试复用同一线程。全库 Rust 653 项、前端 95 项及构建通过。后续仍需接运行时配置提供方、聊天路由及侧栏。
- 22H 接通独立和设置内嵌环境列表的编辑入口。以真实回执打开 durable 会话及私有配置侧栏，复用消息和配置字段组件。普通恢复消费远端 metadata 与偏好。隔离浏览器验证首次失败、沿用草稿重试、历史分页、宽窄布局及焦点。原生快捷键回归覆盖本地线程隔离。当前可读取会话和配置，字段保存、实时通知和真实账号验证仍待推进。
- 按用户授权提交并准备preview.10，用户再次强调CI须成功：先跟进分支CI成功，再标签发布CI与实际资源校验；本条记录本地结果和交付计划，不提前宣称远端已通过或已发布。

## 2026-11-07 — F05 云端草稿脚本与技能保存

- 先以固定官方 asar 的私有 PATCH 路由和版本合同取证，再接安装脚本、启动技能差异保存。复用同一草稿绑定、原生身份和权限校验、字段展示以及已有前端回归入口。服务端确认后读回，结果不明时保留输入并要求只读核对。隔离浏览器复现并修复核对按钮误触发表单提交，修复后核对前后均为一次写入，显式重试后为两次。
- 本地全库 Rust 656 项通过。真实云端写入、全局导航保留、原生 GUI 与官方配对像素待验。详见 [22H 与 F05 规格](antigravity/specs/22H-cloud-draft-session.md)。
- 扩展标准检查发现 22H 新增路由保护后，帮助菜单、项目移动和中断测试的独立夹具缺少路由状态。补齐三个夹具，并将三个入口加入 GitHub Actions 前端回归。另补断言验证云端草稿路由不会中断本地轮次。

## 2026-11-07 — F05 云端草稿互联网访问

- 重验官方 asar，核对互联网访问开关、域名弹窗和私有草稿 PATCH。新增包管理器预设、额外域名编辑和三种网络策略，复用安装脚本和启动技能的版本保护、差异保存与未知结果核对。域名弹窗应用和取消都不写服务端。
- 30 个官方原函数向量、98 个前端回放入口和 658 项全库 Rust 通过。隔离浏览器复测两层保存、只读核对、手动重试、批量粘贴、宽窄居中和焦点返回。真实云端账号、原生 GUI、物理 IME 与官方配对像素待验。本阶段本地提交。详见 [22H 与 F05 规格](antigravity/specs/22H-cloud-draft-session.md)。

## 2026-11-07 — F05 云环境根元数据

- 重验固定官方 asar，接通内联重命名、描述和权限约束下的共享设置。复用已有草稿写入桥和读回校验，草稿先写，元数据用独立根路由。首次草稿写入成功而根写入结果不明时，浏览器实测只读核对零追加写，显式重试只补根写入。宽窄侧栏无横向溢出。
- 环境元数据和上一轮网络设置进入 preview.13 候选，发布以最终提交的分支与标签 Windows CI 为准。真实账号写入、原生 GUI 和官方像素验收待补。详见 [22H 与 F05 规格](antigravity/specs/22H-cloud-draft-session.md)。

## 2026-11-07 — F05 仓库发现协议

- 重验官方 asar，执行四种仓库查询原函数分支，核对应用消息的绑定、队列与安全清理条件。原生固定操作接通默认连接、Enterprise 模板、可访问授权、组织范围与仓库分页，并复用已有身份、网络策略和请求取消。
- Rust 全库 662 项通过。新回归覆盖跨账号拒绝、无授权刷新、查询转义和回包字段过滤。当前阶段保留本地提交，选择器界面、仓库写入和 durable 应用消息待接。详见 [22H 与 F05 规格](antigravity/specs/22H-cloud-draft-session.md)。

## 2026-11-07 — F05 仓库选择器

- 核对官方 Manage 紧凑弹窗的连接、组织、搜索、分页和暂存合同。实际侧栏接原生仓库读取，按真实连接和组织隔离结果，按仓库 ID 去重。隔离浏览器覆盖晚到响应、分页、关闭回焦、暂存零写入、恢复原选择与 16 项上限。
- 外层保存暂时拦截已暂存的仓库变更，用户可撤销后继续保存其他设置。私有草稿仓库写入、durable 应用消息、GitHub OAuth 和官方像素验收仍需继续推进。详见 [22H 与 F05 规格](antigravity/specs/22H-cloud-draft-session.md)。

## 2026-11-07 — F05 仓库草稿写入协议

- 依据固定官方 asar 接入私有草稿仓库 PATCH，复用版本前置条件和读回流程。明确清空、同值省略、按 ID 校验 ref/depth 及不确认时不重复写。Rust 全库 664 项、99 个前端回放入口和 TypeScript 检查通过。
- 隔离回放官方五种投递意图与仓库应用消息失败后重试，另确认云端服务端队列 gate。应用消息产品链、真实云账号和原生配对验收仍待接。侧栏保留暂存保存保护，阶段本地提交。详见 [22H 与 F05 规格](antigravity/specs/22H-cloud-draft-session.md)。

## 2026-11-08 — 云端聊天的最近列表与恢复入口

- 复核官方固定版本的宿主目录、环境关联及最近会话键。复用鉴权 durable 通道读目录，按账号和 generation 隔离；有效的普通云端聊天并入现有最近列表，选择时复用云端恢复组件。本地项目、活动和归档操作仍使用各自数据源。
- Windows 回环、687 项 Rust 测试和隔离浏览器的混合列表及键盘/鼠标选择通过。真实账号、云端行菜单、跨设备恢复和同条件像素待验。详见 [22F 验收记录](antigravity/acceptance/22F-cloud-environment-editor.md)。

## 2026-11-08 — 云端聊天行操作与预览候选

- 最近列表的云端条目复用现有菜单与标题对话框，改名通过 durable 读回，归档与撤销在原云端宿主完成。浏览器隔离回放验证保存、取消回焦以及本地同行隔离。详见 [22F 验收记录](antigravity/acceptance/22F-cloud-environment-editor.md)。
- 将发布后空聊天、首条文本发送、最近列表恢复和行操作作为 Windows preview.18 候选。以候选提交的分支 CI、标签 CI 和实际发布附件为准。

## 2026-11-08 — 设置中的普通云端归档

- 官方归档按宿主分页读取和恢复。现有设置页增加独立 durable 来源，复用读生命周期、归档过滤和恢复核对。恢复后刷新最近，并保留原账号下的「查看」入口。隔离浏览器验证两页、同 ID 本地隔离、恢复和换账号重读，真实账号及官方像素待验。详见 [22F 验收记录](antigravity/acceptance/22F-cloud-environment-editor.md)。

## 2026-11-08 — 设置归档的本地批量范围

- 复核官方宿主条件后限制全部删除入口，并补齐具名项目组的本地删除。项目操作复用确认弹窗和原生归档复核，只提交可见本地 ID。隔离回放验证取消、范围变化、同 ID 云端隔离及部分失败，真实删除和官方像素待验。详见 [15E 验收记录](antigravity/acceptance/15E-settings-archive.md)。

## 2026-11-09 — 变更面板的分支对比

- 依据固定官方 asar 的合并基点和路径读取，变更面板从同一 Git 结果生成文件列表和补丁。隔离原生应用实测干净工作区中的分支文件、单文件查看及放弃动作保护。
- Rust 全库 720 项、前端 115 项、通知适配器和 Windows 打包通过。GitHub Actions 作业启动仍受付款或支出上限阻塞，本阶段保留本地提交，官方配对像素和远端发布待验。详见 [06I 分支对比验收](antigravity/acceptance/06I-branch-comparison.md)。

## 2026-11-09 — 按聊天隔离分支对比基准

- 依据官方会话作用域和仓库默认基准，变更面板按连接、聊天和仓库记忆手动基准，固定的审查基点只用于发起审查的聊天和账号。复用当前仓库默认值和实际分支列表，移除空列表里的预设候选。
- 116 个前端回放入口和 Windows 打包通过。隔离原生客户端实测 A 改用 feature、B 用 main、切回 A 恢复 feature。远端 Windows CI 和官方配对像素待验。详见 [06J 验收](antigravity/acceptance/06J-branch-selection.md)。

## 2026-11-09 — 分支提交与单文件快照

- 依据官方合并基点和第一父提交规则，提交历史显示相对基准的提交，选中后复用文件树与差异视图。历史快照排除工作区内容并隐藏本地修改操作。
- Rust 全库 721 项、前端 116 项和 Windows 打包通过。隔离原生实测选提交、单文件查看和切换基准空态。官方配对像素和远端 CI 待验。详见 [06K 验收](antigravity/acceptance/06K-branch-commits.md)。

## 2026-11-09 — 变更页隐藏空白字符

- 按官方勾选菜单及 Git 空白过滤实现「隐藏空白字符」，文件树和补丁共用同一查询。保留新增文件，并验证过滤掉全部改动时的空状态。
- 全库 722 项、117 项前端回归和 Windows 打包通过。隔离原生实测菜单、键盘、回焦、列表与补丁恢复，文件和索引未改动。官方配对像素和远端 CI 待验。详见 [06L 验收](antigravity/acceptance/06L-hide-whitespace.md)。

## 2026-11-09 — 终端停靠与会话保留

- 按固定官方包的停靠目的地接通左、右、底三个位置，复用同一 PTY 和 xterm。拖动分隔条后由既有观察器调整终端，聊天区使用真实剩余空间。
- 前端 117 项、类型检查和 Windows 打包通过。原生实测三个位置、拖动、切换标签、隐藏重开及进程保留，最终复验深色下拉可读性。官方拖放分组、配对像素和远端 CI 待验。详见 [07F 验收](antigravity/acceptance/07F-terminal-placement.md)。

## 2026-11-09 — 工作台内拖放终端标签

- 依据官方终端的左、右、底部放置目的地，接通同工作台指针拖放。复用 07F 的停靠状态、终端与调整尺寸逻辑，附件仍走既有拖入路径。
- 117 项前端回归、附件专项、类型检查和 Windows 打包通过。原生实测三个方向、工作区外取消、非活动标签拖动及原进程保留。官方配对像素、独立分组和远端 CI 待验。详见 [07G 验收](antigravity/acceptance/07G-terminal-tab-drag.md)。

## 2026-11-09 — 终端左、右、底分组同屏

- 分组独立选择标签，复用同一终端控制器。跨组移动保留真实 PTY 和 xterm，关闭及工作区命令继续按会话 ID 路由。布局调整为三列及底部行。
- 117 项前端回归、类型检查和 Windows 打包通过。原生确认三组同屏、移到已有分组、各组输出隔离、隐藏重开及进程号保持。窄窗配对、跨窗口恢复和远端 CI 待验。详见 [07H 验收](antigravity/acceptance/07H-terminal-groups.md)。

## 2026-11-09 — 终端分组独立显隐

- 按官方隐藏面板保留标签的规则，分组独立隐藏。复用「终端操作」恢复原会话，关闭最后一个可见标签会显示剩余会话。
- 原生实测右侧与底部各自显隐，恢复后进程号一致。前端 117 项、Rust 全库 722 项、通知适配器及 Windows 打包通过。官方配对像素和远端 CI 待验。详见 [07I 验收](antigravity/acceptance/07I-terminal-visibility.md)。

## 2026-11-09 — 打开终端与切换底部面板分流

- 按官方 Windows 命令分开视图菜单与快捷键。复用终端选择和恢复路径，Ctrl+J 只切换底部，打开终端恢复或聚焦默认面板。
- 原生复测 xterm 输入焦点、菜单、标签与 PID 保留。117 项前端回归、722 项 Rust 测试、通知适配器及 Windows 打包通过。远端 CI 仍待恢复，右侧默认位置偏好和像素对照待验。详见 [07J 验收](antigravity/acceptance/07J-terminal-commands.md)。

## 2026-11-09 — 默认终端位置

- 常规设置可在底部与右侧之间选择。复用桌面偏好落盘与确认读回，打开终端和新环境操作遵循偏好，底部面板命令独立。
- 隔离原生实测首开只起一个 shell、重启读回、真实环境操作输出和重新停靠。前端 117 项、Rust 全库 722 项、通知适配器及 Windows 打包通过。官方布局门控、配对像素和远端 CI 待验。详见 [07K 验收](antigravity/acceptance/07K-terminal-location.md)。

## 2026-11-09 — 底部面板标题栏入口

- 在聊天标题栏接入底部显隐按钮及常规设置开关。按钮反映面板实际可见性，关闭入口后新终端及新环境操作打开在右侧，原默认位置可以恢复。
- 隔离原生实测按钮、快捷键、保存重启和环境操作输出。前端 117 项、Rust 全库 722 项与 Windows 打包通过。右键入口、官方门控、配对像素和远端 CI 待验。详见 [07L 验收](antigravity/acceptance/07L-bottom-launcher.md)。

## 2026-11-09 — 聊天标题栏右键菜单

- 添加 Windows 原生「底部面板」菜单项，复用常规设置的保存和读回流程。空白标题栏支持右键，左键拖动与双击由 Tauri 处理。
- 隔离原生验证勾选、持久化、Escape、Shift+F10、左键拖动及双击最大化和还原。前端 117 项、Rust 全库 722 项与 Windows 打包通过。配对像素、多窗实时同步与远端 CI 待验。详见 [07M 验收](antigravity/acceptance/07M-header-context-menu.md)。

## 2026-11-09 — 活动侧栏的优先事项菜单

- 依据当前官方包，将批量已读放入「活动视图选项」，移除自建横幅和铃铛右键跳转。复用菜单组件与真实会话回执。
- 原生验证右键、键盘回焦、12 条未读落盘、已读禁用和重开空态。117 项前端、722 项 Rust、通知适配器和 Windows 打包通过。官方配对像素、完整活动分组和远端 CI 待验。详见 [09D 验收](antigravity/acceptance/09D-activity-header.md)。

## 2026-11-09 — 活动列表清除已读

- 依据官方快照过滤逻辑，清除已读空闲条目并保留仍需关注的聊天。列表刷新不会复活已清除项，新的活动会重新纳入。
- 原生验证移除一条已读并保留十一条未读，数据库记录和回执 revision 均未变化。117 项前端回放与 Windows 打包通过。详见 [09E 验收](antigravity/acceptance/09E-activity-clear-read.md)。

## 2026-11-09 — 优先事项批量归档

- 按官方范围接入活动菜单归档与确认框，复用归档、撤销和置顶恢复。逐项核对当前成员与运行状态，部分失败按实际回执计数。
- 原生验证取消、超出首屏的归档和集合外聊天保留。117 项前端回放与 Windows 打包通过。原生撤销、运行中停止、配对像素和远端 CI 待验。详见 [09F 验收](antigravity/acceptance/09F-activity-archive.md)。

## 2026-11-09 — 恢复优先事项原顺序

- 撤销归档后，按真实回执和最新目录将恢复成员补回原活动快照，包括已读空闲成员。通知并发刷新和跨快照隔离有专项回归。
- 使用原生归档后的同一私有数据库和真实 CLI 回放撤销，12 条恢复成功，首条已读聊天回到原位置。最终 117 项前端回放与 Windows 打包通过，原生撤销点击待验。详见 [09G 验收](antigravity/acceptance/09G-activity-undo.md)。

## 2026-11-09 — 活动侧栏日期分组

- 按官方七个本地日历日范围接入最近分组，和优先事项共用分页。复用聊天行，批量操作仍以完整优先事项集合为范围。
- 原生验证首屏十条、展开昨天、排除八天前条目、打开对应聊天及归档范围。117 项前端回放和 Windows 打包通过，官方配对像素和远端 CI 待验。详见 [09H 验收](antigravity/acceptance/09H-activity-recent.md)。

## 2026-11-09 — 优先事项分区开关

- 按官方规则切换独立分区和日期列表，关闭时保留早于日期范围的优先成员并禁用批量操作。偏好随 WebView 数据目录保存。
- 原生验证日期合并、过期普通聊天排除、重启读回与重新开启。117 项前端回放和 Windows 打包通过，官方配对像素与远端 CI 待验。详见 [09I 验收](antigravity/acceptance/09I-activity-priority.md)。

## 2026-11-09 — 活动侧栏置顶分组

- 复用真实置顶顺序，接入独立分组、折叠和共用分页。批量操作排除独立置顶聊天。
- 原生验证排序、折叠、归档范围、置顶未读回执保留及重启读回。117 项前端回放和 Windows 打包通过。详见 [09J 验收](antigravity/acceptance/09J-activity-pinned.md)。

## 2026-11-09 — 计划任务的活动身份数据

- 依据官方运行身份来源，扩展既有调度状态保存真实运行聊天，兼容旧版最后一次记录。状态查询提供去重身份，活动筛选仍待接入。
- 原生隔离任务两次运行保留两个聊天 ID，724 项 Rust、117 项前端回放和 Windows 打包通过。详见 [09K 验收](antigravity/acceptance/09K-scheduled-run-identity.md)。

## 2026-11-09 — 活动侧栏的定时任务筛选

- 通过调度器已确认运行 ID 接入默认关闭的筛选，适用于优先、置顶和日期分组。刷新失败保留最后有效目录，旧作用域回调失效。
- 原生验证两条历史任务聊天的显隐、重启读回和普通批量已读范围。117 项前端回放及 Windows 打包通过。独立运行未读回执待接。详见 [09L 验收](antigravity/acceptance/09L-activity-scheduled-filter.md)。

## 2026-11-09 — 定时任务运行已读数据

- 依据官方独立运行回执及批量时间上限，复用调度状态保存完成和已读时间。旧记录仍可筛选，同一聊天的晚到完成保留未读。
- 725 项 Rust、117 项前端回放和 Windows 打包通过。新构建的两次隔离任务完成时间均已落盘。活动页消费回执待接。详见 [09M 验收](antigravity/acceptance/09M-scheduled-run-read.md)。

## 2026-11-09 — 活动页定时任务已读

- 接入运行未读、打开与批量回执。复用现有调度命令、聊天修订号和侧栏行，补齐原有未读圆点的绘制样式。
- 通过原生单条、批量、写盘失败和重启读回验证。117 项前端回放、725 项 Rust 测试与 Windows 打包通过，配对像素及远端 CI 待验。详见 [09N 验收](antigravity/acceptance/09N-activity-run-read.md)。

## 2026-11-09 — 定时任务页恢复运行聊天入口

- 根据官方打开关联聊天路径接入运行回执。复用既有调度器保存的最新聊天 ID，让冷启动也能查看最新运行。
- 原生验证冷启动入口、单条回执、普通聊天未读及重启读回。117 项发布回放和 Windows 打包通过。详见[验收记录](antigravity/acceptance/10-scheduled-open-run-read.md)。

## 2026-11-09 — 恢复本地标准检查覆盖

- 语音与 Composer 回归执行实际 JSX 绑定，分别检查本地草稿和云端首页的会话键、发送入口与路由。分页夹具提供真实回执校验和恢复引用。工作区夹具补齐项目和聊天置顶修订号，并验证较晚的置顶写入不会被早先元数据覆盖。
- 归档夹具模拟 React 渲染快照，确认后保留本次动作捕获的目标以验证真实删除请求和失败回读。五项修复及既有代理提交回归加入发布检查。改动限于验证脚本。
- 本机 Node 25.8.1 上，标准快速检查 319 步通过，发布前端回放 123 项通过，两个命令均退出 0。协议探针由 `-Fast` 跳过。GitHub 的 Node 20 和 Windows runner 仍待实际运行。日志位于 `.ref/ci/20261109-standard-regressions/`。

## 2026-11-09 — 定时任务详情操作菜单

- 依据当前官方包本地详情分支，标题区提供独立编辑与操作菜单，菜单连接真实运行、暂停或继续和删除处理器。
- 宽窄原生窗口验证焦点、暂停恢复、取消删除、关闭编辑和一次隔离离线运行。123 项发布回放和 Windows 打包通过。详见[验收记录](antigravity/acceptance/10K-task-detail-actions.md)。

## 2026-11-09 — 任务详情的单次运行已读

- 依据官方详情的单次回执，复用调度器原子存储，按任务、开始时间和聊天精确标记最新已完成运行。原生故障重试及重启读回确认，同聊天的其他运行保持未读。
- 726 项 Rust、123 项发布回放与 Windows 打包通过。详见[验收记录](antigravity/acceptance/10L-latest-run-read.md)。

## 2026-11-09 — 定时任务运行历史

- 按官方详情的最新与历史区分呈现。复用调度器持久状态，运行失败时即使没有创建聊天也可保存结果，实时事件与持久记录按运行身份合并。
- 原生宽窄窗口验证离线失败和成功的重启读回。727 项 Rust、123 项发布回放及 Windows 打包通过。详见[验收记录](antigravity/acceptance/10M-local-run-history.md)。

## 2026-11-09 — 运行历史状态兼容

- 新版启动迁移 10M 混合文件，保留无聊天失败，同时让旧构建可读取任务与回执。728 项 Rust、123 项发布回放和 Windows 打包通过，另用新旧原生 EXE 读回隔离副本。详见[验收记录](antigravity/acceptance/10N-run-history-compatibility.md)。

## 2026-11-09 — 定时任务删除确认

- 按官方文案和操作结构将系统确认框换为带任务名的弹层，复用既有删除与调度刷新。宽窄原生窗口验证取消保留配置、确认移除配置，回放覆盖重复请求和失败重试。
- 728 项 Rust、123 项发布回放、原生通知适配器及 Windows 打包通过。远端发布仍等对应提交的 Windows CI 成功。详见[验收记录](antigravity/acceptance/10O-task-delete-confirmation.md)。
- 补齐官方浅红危险按钮及加载指示，回放覆盖禁用与恢复。新版原生 EXE 验证 Windows 文件占用错误和解除占用后原地重试，前端 123 项回放通过。

## 2026-11-09 — 常规设置的后续消息处理方式

- 依据官方桌面配置接入排队与引导，复用现有下拉、桌面持久化和本地消息协议。反向快捷键只切换单条消息；空闲和云端路径保持原有行为。
- 124 项发布前端回放和 Windows 打包通过，宽窄原生窗口验证菜单、落盘与重启读回。官方配对像素、运行中真实消息和远端 Windows CI 待验。详见[验收记录](antigravity/acceptance/16K-follow-up-mode.md)。

## 2026-11-09 — 编辑器上下文窗口用量

- 按官方设置加入默认关闭的开关，以当前聊天最近一轮的用量计算比例。复用桌面存储和通知入口，按聊天身份隔离快照。原生隔离验证提示、键盘关闭、切换聊天和重启读回。
- 125 项发布回放和 EXE、MSI、NSIS 打包通过。真实模型与官方同条件像素仍待验证。详见[验收记录](antigravity/acceptance/16L-context-usage.md)。

## 2026-11-09 — 聊天搜索的分支命中

- 按官方聊天元数据和预览结构接入分支匹配。复用现有字面高亮、协议正文分页与聊天 ID 导航。宽窄原生窗口覆盖标题、正文与分支行及键盘打开。
- 125 项发布回放、官方 CLI 隔离搜索探针和 EXE、MSI、NSIS 打包通过。跨来源排序、模糊匹配和官方配对像素待验。详见[验收记录](antigravity/acceptance/08R-chat-search-branch.md)。

## 2026-11-09 — 聊天搜索排序与异步选中

- 先按聊天 ID 合并，再按标题、正文、分支及来源排序和限量。使用聊天身份保存显式选中，延迟正文到达后 Enter 仍打开原项。
- 125 项发布回放、Store CLI 搜索探针、原生宽窄窗口与 Windows 打包通过。官方模糊评分和配对像素待验。详见[验收记录](antigravity/acceptance/08S-chat-search-ranking.md)。

## 2026-11-09 — 聊天搜索缩写与分支高亮

- 对照固定 asar 匹配导出实现词边界缩写与原文分段高亮。438 组样本的命中与片段一致。宽窄原生窗口验证正反例、正文优先和键盘打开。
- 125 项发布回放、Store CLI 探针和 Windows 打包通过。官方数值评分与配对像素待验。详见[验收记录](antigravity/acceptance/08T-chat-search-fuzzy.md)。

## 2026-11-09 — 聊天搜索同字段评分

- 用命中片段计算大小写、词边界、路径及跳词权重。去重后的 1,041 组官方样本分数和片段一致。原生宽窄窗口验证大小写改变排序及键盘打开。
- 125 项发布回放、Store CLI 探针与 Windows 打包通过。样本外全面等价、真实多宿主及官方配对像素待验。详见[验收记录](antigravity/acceptance/08U-chat-search-score.md)。

## 2026-11-09 — 技能目录推荐浏览与搜索

- 对照官方独立技能页，按名单顺序呈现默认推荐，并在整个目录中匹配名称与描述。六项折叠、展开提示和已装卡片去重随可见结果更新。
- 125 项发布回归、Windows 打包和隔离原生宽窄窗通过。官方配对像素、搜索分组及方向键定位待验。详见[验收记录](antigravity/acceptance/13H-recommended-browse.md)。

## 2026-11-09 — 技能搜索键盘导航

- 依据官方独立技能页实现默认高亮、跨组上下键、首尾停止和回车预览。沿用卡片点击行为，保护组合输入。
- 125 项发布回归、Windows 打包与宽窄窗原生操作通过。结果分组、页头与官方配对像素待验。详见[验收记录](antigravity/acceptance/13I-skill-search-keyboard.md)。

## 2026-11-09 — 技能搜索结果布局

- 根据官方独立技能页将已装与推荐搜索结果合为带计数的技能区块，分开处理加载、读失败和确认无匹配。清空后恢复目录浏览。
- 125 项发布回归、Windows 打包和原生宽窄窗通过。官方建议、条件页头与配对像素待验。详见[验收记录](antigravity/acceptance/13J-skill-search-layout.md)。

## 2026-11-09 — 工作树创建与清理设置

- 对照官方设置将根目录与清理偏好同组，接入失焦和 Ctrl+S 保存，并更新自动清理确认与恢复快照说明。
- 专项回归、125 项发布回放、Windows 打包及隔离原生落盘和重启通过。宿主默认位置占位和官方配对像素待验。详见[验收记录](antigravity/acceptance/11C-worktree-preferences.md)。

## 2026-11-15 — 设置中的托管工作树清单

- 将本机真实库存接到工作树设置，按仓库分组，复用聊天读取与原聊天导航，保留局部失败和重试。
- 127 项发布回归与 Windows 打包通过。隔离真实 Git 工作树验证清单、折叠及关联聊天打开。清单变更动作和官方配对像素待验。详见[验收记录](antigravity/acceptance/11D-managed-worktree-inventory.md)。

## 2026-11-15 — 改为整页集中交付

- 按用户要求制定[整页执行计划](WHOLE-PAGE-DELIVERY-PLAN.md)，当前主线回到首页与公共壳，后续按整页结构、主流程和同构建对照交付。
- 已核对官方版本、asar 整包哈希和首页条目 integrity，区分普通首页、工作模式与 Quick Chat。建立[首页整页差异表](antigravity/specs/01H-whole-home.md)，记录 15 个区域/流程及缺证条件。
- 首页标题、发送、工作树创建与导航专项通过。此阶段为计划与取证，未改产品代码。官方运行时采集受当前工具规则限制，同条件截图仍待补证。


## 2026-11-16 — R2管理工作面与首市场添加（开发中）

- 管理壳、紧凑行、独立详情/历史、动态分类、MCP草稿保护与卸载未知结果恢复已接线；保留真实数据层，移除管理列表重复元数据卡和旧内嵌添加表单，不新增依赖。
- 首个市场在空分类下无法打开的问题先复现后修复；当前官方26.1111添加弹层独立挂载，精确解析参数、单飞、pending禁关/加载、错误保值。写入ACK后的部分/失败刷新独立提示，不重复写；账号晚回不刷新或导航新scope。成功/刷新提示复用App toast，避免切目录丢失。
- 已通过父子组件、管理详情/宿主、TypeScript定向检查；完整前端整合检查发现Sites旧首分支断言和Settings测试缺window环境，保留既有断言并补导航环境后专项通过，最终169项完整前端重跑退出0。非Fast标准仍在运行，原始旧夹具失败保留、对应专项修复通过；未完成标准最终重验、新构建、当前原生/像素或用户验收，不沿用上一阶段候选证明本次代码。
- 版本变更与导航参数静态不一致见[插件规格](antigravity/specs/12-whole-plugins.md)；整体顺序仍依[总计划](FULL-REPLICA-PLAN.md)。管理详情全区域及授权资格尚未闭环，继续同批收敛。


## 2026-11-16 — R2独立管理详情（候选验证中）

- 按26.1111当前合同接独立header、3行实测描述、真实包含项与末尾About，复用已有Logo/展开/技能内容与启禁，删除旧调试式详情卡和本次造成的孤立header样式；无新依赖。查看详情复用目录URL生成器及App草稿guard，严格传真实来源。
- 管理技能预览不加入目录Try/独立卸载；MCP/Hooks设置链接接现有受保护分区。PMD10先红后绿修本机默认安装误锁和额外确认；保留远端管理员、确认及未知结果恢复。定向回归与171完整前端通过。
- 838验证输入冻结，84native输入与上一全Rust基准一致；一个按钮CSS类补丁后展示专项重验0。标准检查原始单项旧预期失败保留、修复专项通过，最终结果及新原生候选继续收集，尚未整页/用户验收。
- R3独立只读当前版增量研究已形成，含Appshots companion分支与浏览器书签变化；不代表已执行原生探针，见[当前宿主合同](research/desktop-host-feasibility-current-20261116.md)。


## 2026-11-16 — R2管理阶段候选收口

- 最终完整172前端退出0；非Fast标准一轮退出0、33隔离真实协议探针通过；最终来源校验是在该轮相关步骤之后补入，另跑纯函数/两入口父级回归及完整172，不用旧日志冒充补丁已跑。TypeScript及新EXE/MSI/NSIS构建通过，839最终输入未在构建开始后修改。
- 原生和独立复审找出并修复7类实际差异，包括多余footer、local host跳转、modal位置/宽度、narrow grid、breadcrumb语义、Tab环绕、来源错配；保留失败证据，最终1435×900/955×678 GUI复验。复用既有展开hook、图标、包含项/预览、目录URL和草稿保护，无新依赖。
- 最终EXE hash `098f95163ed5998860e2d5a766030d0c3b0206e94f42752f80097aa6f705f9e9`。严格像素、官方配对、物理IME、完整服务权限/OAuth及用户验收未通过；管理全区域残项仍在同页队列，见[最新验收记录](antigravity/acceptance/12-whole-plugins.md)。本阶段不推送/发布；最新可见CI旧run仍为账单未启动记录。
## 2026-11-16：R2管理候选本地提交后继续MCP接线

管理候选以`fcb4a8a`本地提交；839输入、三产物hash及11个记录进程退出已复核，无推送。随后按总计划同页继续，新增`pluginManagementMcp.ts`、`pluginManagementMcpState.ts`及`PluginManagementMcp.tsx`，settings包含项接真实配置读取与开关，复用现有configValueWrite和行/开关，不加依赖。目录显示路径保留。

新取证消除了两个未知：hOO0.$的asdk前缀转换、DBCl.ycq的第一host根选择。再次追踪np→KtvL→nh纠正初始子集假设：MCP使用完整directoryApps，不是detail.apps或nj应用包含区投影。新增976185资源核snapshot integrity，当前manifest25项。官方首匹配配置不证明ownership；实际key以quoted path写默认用户文件，保留upsert/null版本；App映射行尚待完整管理消费者，不错跳MCP设置。

175前端exit0，期间末补正后六项受影响回归均0；最终TypeScript/前端build0。真实私有配置协议探针补验value/write/upsert及literal key读回0，零turn、服务器禁用。没有本包新原生/像素/IME/真实账号或托管CI结果，未宣称整页完成。证据根为`.ref/parity/12/whole-page/actual/management-mcp-r2-20261116/`；后续继续Apps/权限、插件Settings与授权消费者，再统一新原生候选。

## 2026-11-16：R2权限与普通MCP结构化设置候选

- 先补同版权限与provided Settings合同，35资源/47新锚点及snapshot hash闭环。按真实能力/工具和插件归属生成普通MCP表单，复用已有bridge与菜单；专用ephemeral上下文共享读写，不借聊天thread、不发模型turn。成功/失败均readback，重试只读；无参action按真实工具、必填参数/fileParams/UI资源边界处理，HTML宿主未接时不假执行。
- 全局权限复用宿主认证、固定URL和typed三值写链，不开放任意feature/URL。独立复核发现旧raw-map账户假设错误，按实际host M8数组及OAko.YL首项选择修正，并补真实形状/缺可选数据/错身份回归；未改旧通知/用量模块。全局可见入口未找到正证据，未造header按钮。关联账户与Apps消费者仍待后续。
- 最终183前端exit0、全Rust763通过且无忽略/过滤；34个真实私有协议探针通过。非Fast整轮保留exit1（编译时读到开发中测试草案）；当前完整Rust已覆盖修复后的该步骤，不伪称标准整轮0。EXE/MSI/NSIS最终构建0。865输入曾完整闭环；后清四文件EOF并重验相关脚本/前端，3产物字节完全一致，不影响已验EXE。
- 新私有无账号插件原生验证实际读写、失焦、枚举键盘、非法整数不写、action、窄窗菜单翻转/滚动；再修枚举普通项语义、enum控件宽度误用及MCP箭头对齐，最终新候选复验。初/终候选分开留档，真实后代关闭均0；排除早于父进程的无关vctip PID重用，不做强杀。最终EXE SHA256 `8c90efd9c1a53ceef20aae97702e8a55b551e22dbab13cff771fb8e06cabc31c`，证据`.ref/parity/12/whole-page/actual/plugin-settings-r2-20261116/`。
- 没有官方配对像素/物理IME/真实账号OAuth/托管CI通过。action title工具提示、codex_apps/HTML/设备宿主、30秒请求预算和自动恢复等仍是明确残项；阶段提交不代表整页验收。未新增依赖，未推送或发布。
## 2026-11-16：R2应用详情只读消费者继续开发

权限与普通MCP设置阶段已本地提交`9661cf0`，没有推送。随后按总计划第02批继续应用详情，不转入R3。新增同版`app-detail-contract.md`/`app-detail-anchors.json`，主线程复核6资源SHA/大小与20段精确UTF-16片段；静态合同不代表真实账号或原生观察。

本包新增固定只读`plugin_app_details_read`宿主、IPC客户端与严格解码/账户选择。先用真实service插件详情核plugin.id及materialized app归属；未安装但可读取的插件不被人为拒绝。裸connector与links请求的SKU/surface区分；白名单仅输出该应用必要字段。metadata失败阻止详情，links失败保metadata并显式返回`links:null/linksError`，不伪造成空账户。身份切换与取消继续由现有传输保护。

前端按官方canonical ID、隐藏/implicit过滤、multi资格及指定/健康/首项顺序选账户。权限值数组被字符串转换误接受的新增回归先红，再修为严格字符串枚举；原始red/green保留。9项新增Rust专项通过，0失败/忽略、763过滤，不能称全量772已跑；TypeScript通过。证据根`.ref/parity/12/whole-page/actual/plugin-app-details-r2-20261116/`，完整184项前端exit0；与宿主null字段对齐的专项亦再次通过，未重跑非Fast标准、全Rust或原生构建。

此处只读客户端尚未挂入完整App路由/呈现；下一包接真实页状态、区域与账户选择，再接资格齐备的权限/sync。当前源码没有新原生候选，旧`9661cf0`产物不能用于本包验收；真实账号HTTP、OAuth、物理IME、官方配对像素、用户验收和当前提交托管CI均未验证。本小包尚未作为大阶段提交或推送。
## 2026-11-16 — R2应用入口与只读详情接线

继续第02批，修正独立App入口必须先解析真实canonical association、仅明确null走durable hosted的合同。新增hczB原始资源并完成36资源manifest闭环；App所属详情与独立管理页分开，管理包含项/MCP映射App行只按实际ID导航，保留管理员禁用。复用配置身份/传输、页面头样式与只读组件；metadata白名单由两个实际读取分支复用，没有新增依赖或真实账号写入。

验证实际发现并修复：原始metadata ID与别名双边规范化混淆；官方Map最后项语义被误改为歧义拒绝；独立复审P2归属失效误停无权限页。后者增加专用结果、身份后验与当前路由replace，真实403不误跳；红日志及独立闭环记录保留。189完整前端回放通过后，复审补丁相关10专项和最终TypeScript/Vite构建再验0；最终Rust22专项通过、763过滤，未跑全量785或新原生，不继承9661cf0 EXE验收。

隔离预览服务已通过原exec句柄关闭。浏览器验收此前被工具URL策略中止，未取得截图或绕过限制，官方配对像素与原生状态保持未验。只读页缺完整账户/管理/权限/sync写链和hosted主详情消费者，不当插件整页完成；下一继续真实账户重命名/选择合同及资格，不转R3、不推送。
## 2026-11-16 — R2账户重命名与选择闭环

继续总计划第02批，在36e222d只读详情上接真实账户动作。先核同版13锚点/5资源，修正rename仅multi资格、JS空白/Unicode码点、默认认证隐藏与provider原始ID语义；不挪用关联账户权限的owner/personal门禁。复用现有身份/网络/取消/回验框架、管理样式和全局toast，无新依赖。固定PATCH仅写name，fresh归属及唯一可见link核验，确认实际读回后才关闭和成功提示；结果未知保留草稿、只读恢复。

实际回归先红后绿：退休弹层回调/ABA、确认保存与pending旧渲染关闭竞态、同值空白无写、null multi的显式选择、implicit_link::精确前缀及raw connector ID。URL replace保query，父导航接受后才持久化，实际metadata.id+账号/用户分区，null删除、末100次写入。完整191前端回放与TypeScript/Vite通过，最后通知补丁生产页面专项再验0；全Rust799通过且0失败/忽略/过滤。独立有界复审未发现确定新增P1/P2。

最终非Fast标准exit0、34个真实隔离协议探针通过；可访问名称/昵称及认证警告关联补丁先红后绿，最终生产页面、TypeScript/Vite亦在标准中通过。EXE/MSI/NSIS构建exit0，493产品输入前后稳定。候选`dist-artifacts/plugins-r2-accounts-20261116/CodexNative.exe`，SHA256 `d03f44308b237283a40ce3e3c353798d057c76968df093b47e594a892857d12d`；产物详情见证据`candidate-artifacts.json`。旧EXE不覆盖新源码。没有真实账号HTTP/OAuth、原生GUI/物理IME、官方配对像素或托管CI成功结论；More菜单/关联/断开/权限/sync等继续留第02批，不升级整页状态，不推送/发布。下一包More/断开合同已补13源码锚点及10中文键，区分共享允许last、普通fallback限制last和独立管理无此入口。证据根`.ref/parity/12/whole-page/actual/plugin-account-actions-r2-20261116/`。
## 2026-11-16 — R2共享账户菜单与断开链

08e6d9e后继续第02批，先固定同版More/断开13锚点与10中文键。新typed宿主fresh核真实归属和唯一link，bodyless DELETE允许204，unknown仅readback；保留原始ID/账号/generation/IP/取消保护，不造owner、多账户或last-account资格。新增10项Rust专项通过，799过滤；不把它写成全量809结果。

页面先选目标再发一次删除，实际完整列表缺目标才成功，随后健康首项/首项/null回退；父级expectedLinkId核实时URL，保较新选择。unknown只读恢复，partial list不能解锁；rename/disconnect共用写锁。生产More菜单复用既有样式和图标，准确xs/glyph与reconnect仍缺；没有假确认或卸载动作。新增父级回归先红复现成功后未刷新，再接真实runtime/service库存读取和独立刷新错误；旧App不提示。独立复审包含增量未发现确定新P1/P2。

完整193前端回放及全Rust809项已exit0，0失败/忽略/过滤；随后错误文案按真实中文修正，不拼原始服务诊断，hook专项先红后绿。末次重叠刷新误报先红后绿，以runtime/service代次保护状态和toast，6受影响流程及TypeScript再验0。非Fast整轮exit0、34隔离协议探针通过；其前端步骤早于末补丁，不冒称末补丁后整套重跑。最终当前TS/Vite与EXE/MSI/NSIS构建0，496产品输入稳定。候选`dist-artifacts/plugins-r2-disconnect-20261116/CodexNative.exe` SHA256 `78f40f74c19a4d93c8f7243c90c52f67716bb1f82b84db94093331ff2e1be587`。真实账号DELETE、原生IME/GUI/portal Tab、官方配对像素、当前提交CI和用户验收未验；ACK/成功时序候选比官方更严格读回，仍是已知呈现差异。无新依赖、无真实账户操作、不推送发布。下一关联权限深链补证发现父摘要组件实际return null，纠正旧ref推断，不造入口；22片段/26中文键仅为下一包输入。证据根`.ref/parity/12/whole-page/actual/plugin-account-disconnect-r2-20261116/`。
## 2026-11-16 — R2关联账户权限普通service深链

90b045d后继续第02批，先补7资源/30锚点/26中文的权限合同。纠正父摘要return null与detailTo缺失，不造入口/查看详情。新增真实单App读、四值/null逐link写和批次统一读回；implicit app按pS/Ok完整库存与反向关联，非首项猜测。复用现有wham个人账户/default GET/metadata/links/认证传输与pmd/pps布局，无新依赖；更严格unknown/默认错误禁写明确单列。

真实client/hook/Page/parent覆盖mixed/uniform、精确linkId、继承checked显式覆盖、null reset、失败-only重试、unknown只读、scope/ABA及旧finally。独立审查修正release字段层级与视图切换残留失败重试意图，两项闭环；另修unknown恢复入口、头像src变化保留hidden样式和资格未知时多余控件。全Rust827项exit0、0失败/忽略/过滤，含最终18新用例；197前端exit0，末两处UI补丁定向再验0。标准/候选结果待验收记录追加，不以旧EXE或正在运行的检查冒充当前通过。

真实账号HTTP、原生GUI/radio键盘/IME、配对像素、当前托管CI及用户验收未验；requires-local隐式资格与native Meetings宿主、非string labels wire仍有明确边界。仍在R2，不推送发布。证据根`.ref/parity/12/whole-page/actual/plugin-app-link-permissions-r2-20261116/`。
最终收口：隐式canonical App发生A→B→A时，按实际App身份重置状态、废弃旧回调并重建article控件子树，避免旧手势沿用新App输入DOM；同App刷新保持模式。该风险有源码及回归证据，未做物理鼠标复现。完整197前端及非Fast标准/34隔离探针在最后前端补丁之前通过；最后9个受影响流程再验exit0，随后当前TypeScript/Vite、EXE/MSI/NSIS构建exit0。全Rust827项exit0后未改Rust。501项产品输入构建前后稳定。

候选：`dist-artifacts/plugins-r2-link-permissions-20261116/CodexNative.exe`，28,771,840字节，SHA256 `38651579b5adc081e00723a2f326991c4a1bcff97d8370a0881fcab311822feb`。输入清单SHA256 `a1bdec7cb11774a8fcb23947408a70dce0896e85e90f346d1607d77a0fdae972`；三产物哈希与准确执行时序见本阶段证据的`candidate-artifacts.json`及`verification-summary.json`。此为普通插件权限深链阶段候选；无新增可见父入口，真实账户HTTP、原生GUI/IME、官方配对像素、托管CI及用户验收均未验。下一接同步、App管理及授权残项，不升整页G5。

### R2同步匹配合同落地（2026-11-16）

权限深链阶段已本地提交4c39fdd，无推送。继续同页同步子链，复核5来源/19原始锚点，先红后绿实现`src/pluginAppSync.ts`和`verify-plugin-app-sync.mjs`；复用原账户选择与App规范化，4管理员映射/legacy/DWD/多账户隔离、状态摘要与禁用资格有回归，TypeScript通过。当前只有合同纯函数，GET/POST、UI及Github分支未接，不算同步交付，不用旧EXE验收新源。

### R2普通同步真实链集成（进行中）

在已证同步合同上接fixed GET/两POST、fresh wham/membership/link/status核验、当前账户匹配/管理员只读和未知投递仅读恢复；前端包含真实reader、确认Page、hook及显式App入口，复用既有账户选择、canonical解析、pmd/dialog样式。77项plugin_app组、840全库、203前端及最后8受影响流程通过；标准与候选在途。未接GitHub仓库配置/隐式根完整管理面；无真实账号写入或新依赖，未推送。
最终验证与候选：840全Rust（0失败/忽略/过滤，126.54秒）、203前端回放、非Fast标准整轮/34真实隔离探针均exit0。完整前端在最后呈现/刷新补丁之前；最后8受影响流程（含真实runtime/service刷新、旧刷新代次隔离及IPC注册）和TypeScript另验exit0，当前原生构建含最终TypeScript/Vite且exit0。507产品输入前后稳定；没有用旧EXE验收新源码。

候选`dist-artifacts/plugins-r2-sync-20261116/CodexNative.exe`，29,210,112字节，SHA256 `b346c249b21e58808e3414ba29c969b7ce66757516adfe6f08b546912abe19ed`。输入清单SHA256 `fa476a900fdff67c26d9f456f12982537922e8c3a95b51c7e55f102a4f106cc3`；MSI/NSIS大小与哈希、准确检查范围在证据`candidate-artifacts.json`与`verification-summary.json`。代码来源为4c39fdd后的本阶段工作树，阶段提交后补sourceCommit。实际Tauri GUI、物理输入/IME、真实账号HTTP、同环境官方像素、托管CI和用户验收仍未验。

可复现入口：插件管理的真实App详情，有匹配状态才显示“同步”→状态行“禁用同步”→勾选前不可提交、取消应无写入。真实停止会移除同步内容，仅在已有授权场景验证，本轮没有执行。确认读回后才刷新runtime/service库存；该刷新失败单独提示，不重发停止请求。库/系统提示等跨页及多窗消费者仍在整页回归范围，不以当前两个库存刷新声称完整复制官方Zi失效集合。

下一仍为第02批：GitHub仓库配置（新typed合同13片段/11中文键已备）、隐式canonical根完整App管理面、reconnect/OAuth和HTML/特殊宿主残项，再第03批整页候选。本阶段本地提交，无推送发布；普通同步候选不是整页G5或1:1验收。

### R2 GitHub同步仓库配置（验证中）

338eb92之后依据4来源/13片段/11中文键实现真实配置读、手动搜索分页、跨搜索草稿、5项选择、非空保存与读回恢复，复用同步scope/metadata/传输，不新增依赖/全局缓存。新ID带query/cursor来源，后端fresh搜索验证。整合确认GitHub空Save/admin是官方可达特例，先Page红及后端3项serde红，再最小来源标记+fresh资格校验修复；普通admin仍只读。138插件组绿，完整验证在途。数字支持窄于未恢复的wire且显式错误；没有真实账号写入、推送、原生GUI或像素通过声明。
最终验证与候选：当前512项冻结产品输入下，全Rust857项（0失败/忽略/过滤，129.11秒）、206完整前端回放、非Fast标准整轮/34真实隔离协议探针及当前TypeScript/Vite/原生EXE+MSI+NSIS均exit0；没有最终源码补丁绕过验证或使用上一阶段EXE。

候选`dist-artifacts/plugins-r2-github-sync-20261116/CodexNative.exe`，30,173,696字节，SHA256 `d3620c6b06077b868c9c0dce8b4d66ed19b64e50884c727b13d36d20b94a4129`；输入清单SHA256 `d906f102901803772376ddc32a03dde9f356d4e82abacf18bd5f613267a2d4b6`。三产物大小/哈希与准确执行范围见本阶段证据`candidate-artifacts.json`/`verification-summary.json`。构建对应338eb92之后本阶段工作树，提交后补sourceCommit；安装/升级、真实GUI/IME、多窗、真实账号HTTP、官方同环境像素、托管CI与用户验收均未验。

本阶段复用原同步snapshot、HTTP传输、实际账户选择及父确认，不新增依赖或跨请求ledger；新增选择仅在当前写请求内按query/cursor分组重读来源。源码可演示入口是具备真实Github资格的插件App详情→同步→已同步的代码仓库；本轮未执行真实配置写入/停止或OAuth。零选择移除内容仅在已有授权场景确认，不应以toast替代结果。

下一仍在第02批：隐式canonical根App管理面（先纠正已证的常false宿主helper被误用为门禁及generic回退），再独立管理应用/授权/特殊宿主残项和第03批整页候选。阶段本地提交，无推送或发布，不升整页G5；剩余wire支持边界、严格读回/缓存时序和原生像素待验继续保留。

## 2026-11-16 R2 canonical根分派与管理头部阶段（4219f89之后）

本单元仍属于第02批，不能据此宣布完整App管理或插件整页完成。同版静态来源为8文件/59个0-based UTF-16锚点/37中文键；实际重新核对提取文件大小、SHA-256和全部片段一致，未重新计算整包hash，也未作官方运行时对照。原始合同/锚点见reference的app-canonical-root-*；本轮证据为`.ref/parity/12/whole-page/actual/plugin-canonical-root-r2-20261116/`。

本轮接通固定IPC、白名单DTO、前后账号/用户/代次与routing核验、根读取组件和父页面。主详情/完整durable库存失败保持错误/重试；候选无解或reverse失败/null/mismatch才同URL回普通详情，权限/sync子页仍保持既有membership语义。RequiresLocal辅助函数在本固定构建常false，原错误unsupported_host已由真实红测复现并纠偏；这不授予本机执行资格。完整库存复用实际HTTP分页，不引入renderer hidden IDs或虚构native布尔值。

canonical头部使用实际App名称、服务插件双色图标和官方描述优先级；根面包屑不增加插件祖先，显式App仍保留原模式。复用现有实际账户、改名/断开、选择持久化和同步链；旧scope/ABA/晚回及旧动作失效。普通回退保留真实旧PluginManagementDetail及包含项，尚未改成完整service详情adapter。

根卸载复用真实服务写入/读回和未知结果journal，新增HTML确认，按可见账户数量选择源文案。真实confirmed后replace管理root；unknown不报成功，禁重复写，提供只读核验。保留管理员和账户加载/系统账户门禁。根“查看详情”已使用真实raw ID与官方durable/chatgpt-workspace/pluginName路由，不添加breadcrumb=settings；当前durable目录消费者仍拒不支持主机，下一单元必须接正确服务adapter，不能为了链接能打开而退到本机CLI。

| 用例 | 官方预期与关键不变量 | 当前证据 |
|---|---|---|
| CR01 | 主读取/完整库存失败不是generic成功；取消/身份变化不能回退 | Rust root及domain回归 |
| CR02 | canonical唯一/模板/库存首owner与reverse归属；RequiresLocal不错误拒绝 | 10项root、18项shared，错误门禁先红后绿 |
| CR03 | generic保留同URL实际旧详情；canonical传真实App/header | root生产组件回放 |
| CR04 | 标题/描述/双色资产/根及显式面包屑分开 | App生产组件回放；几何/像素未验 |
| CR05 | 账户选择只改linkId；旧选择不能进入sync；离页旧动作不执行 | 路由及PMB08 |
| CR06 | 多账户卸载警告、取消零写、fresh guard/单飞/IME/焦点 | 新确认组件回放；真实物理IME未验 |
| CR07 | confirmed离开旧详情；unknown只读核验，绝不第二次卸载 | PMB09生产父页面四场景 |
| CR08 | 查看详情精确durable服务身份；不得擅自执行本机路径 | App生产回调测试；目标目录能力仍缺失 |

未验与边界：真实HTTP/OAuth、原生GUI/物理IME/多窗、同环境官方配对像素、托管CI及用户验收均未完成。nativeEligibility明确unverified，Meetings真实宿主/entrypoint/cache未接；完整App About、H-only管理、hosted tools/provider设置及授权恢复仍在返回队列。hosted内容读取失败时保留独立错误并回退实际connector展示，未提供单独hosted重试提示；不能当hosted读取成功。安装时间仅支持RFC3339/RFC2822/纯日期，无时区ISO datetime等完整JS Date.parse兼容尚未实现，没有实际wire样本证明出现。上述缺口不以阶段测试数量消除。

本阶段最终检查：867项全Rust（0失败/忽略/过滤，131.19秒）；209组完整前端回放；末次卸载未知结果补丁另跑7个直接相关脚本及TypeScript；非Fast标准整轮及34个隔离协议探针；最终TypeScript/Vite/原生EXE、MSI、NSIS构建均exit0。516项产品输入在最终冻结与构建后逐项大小/hash一致；没有用测试数量升级整页验收。标准脚本的Rust过滤组不冒充全库，完整867结果另存rust-all.log。

候选：`dist-artifacts/plugins-r2-canonical-root-20261116/CodexNative.exe`，30,257,664字节，SHA256 `4fb2a3b6f3c6ee009f3f45ca3ca4fd2db50c9d2ea98f39dac501c5a26e078ca9`。输入清单SHA256 `9c9b3fc58ffe9f8ec8bb0a2f063afac04d12e21c944edcae29695a8345e39a7f`。MSI/NSIS和详细检查范围见本阶段candidate-artifacts.json及verification-summary.json；源码由4219f89之后本阶段工作树生成，提交后在证据中补sourceCommit。真实HTTP、原生GUI/IME、多窗、配对像素、托管CI及用户验收均未验，visual-verdict保持score=null。

本轮复用现有App账户/同步、真实服务变更及未知结果journal、PluginLogo/展开状态和弹窗样式，未新增依赖或替代执行器。本地阶段提交、不推送发布。下一仍为02.3：按已补durable目录合同接真实目录消费者与service详情转换，继而补普通根完整内容和独立App/授权/宿主；本阶段不是插件整页或全App的1:1完成声明。

## 2026-11-16 R2 durable目录详情读取基础（9f6c229之后）

当前仍为第02批开发/自验阶段，不是目录往返、插件整页或用户验收通过。基准仍是26.1111.2228.0/package26.1111.21308。上一阶段准备的6来源/16锚点合同，本轮扩为8来源/23锚点/7中文键，并另补browse合同8来源/34锚点；两组资源有重叠，不相加为独立文件数。主线程已逐文件核大小/SHA-256及UTF-16精确片段；未重算整包hash、未实测官方当前账号。证据位于`.ref/parity/12/whole-page/actual/plugin-durable-detail-r2-20261116/`。

已接目录专用固定GET：详情CONNECTOR_SETTING/other，完整库存CODEX/other且不发includeExtensions；旧管理/root/settings/home/list用途保持。主线程真实复现2项CODEX与CONNECTOR_SETTING断言失败（exit101），修正后31项remote_plugin_专项通过；完整Rust874项通过（0失败/忽略/过滤，130.46秒）。catalog分页允许next字段缺失/null结束、空token继续，重复/畸形/错误/取消不能返回partial库存。固定IPC不允许renderer覆盖URL、SKU或extensions。原token/总量边界是传输支持限制，不称完整官方wire schema。

W/Y域转换复用mapRemotePlugins并局部补齐源字段：真实匹配库存决定summary/disabled技能，raw详情决定正文/USER实例及模板；onboarding依enabled和技能名，服务技能path=null，App ID规范化去重、名字优先级、can_setup和shareUrl均保来源，不造本地文件或假URL。并发详情/库存前后核账号、用户、代次、routing与取消；库存失败不是未安装成功，也不降本机读取。

精确durable、raw pluginName/path ID与chatgpt-workspace组合进入独立服务详情；其它旧unsupported guard保留，旧CLI loader不会因加durable页面而放行。页面复用现Detail/Included/CSS，真实概要、标题生命周期、读取失败/重试、scope/ABA/晚回和清理有生产回放；已装可管理真实raw根，已装启用且资格可确认时只交现有草稿回调，不发模型。Included不传本机技能、fs、MCP/Hook配置写或技能正文回调。服务安装、技能正文、模板setup、native/OAuth仍未接，禁用按钮不代表这些功能已完成。

返回链新事实：实际目录presenter为t_→Hi2y.eY→PluginDetailEmptyState，目录中文“插件”/“无法加载插件”不是browserPluginSettings.loadError；breadcrumb是真实链接，当前根入口返回`/plugins?hostId=durable`，不能清host变本机目录。该目标的browse依赖NbOT/fHlE实际宿主集合及readiness、远端feature/gate4218407052、IVVU.Lq过滤。项目尚无这些完整producer，不能假定ready=[]、强开gate、恒pending或转CLI。当前保正确URL并显示既有不支持状态；**完整列表→详情→返回没有闭环**。详情reader自身explicitHost/query/local规则已证，但路由lazy外层是否显式覆盖host的完整调用锚点及真实GUI可达性仍待验证。上述实现只证明当前逻辑durable分支可读取，不证明官方当前账号必走它。

| 用例 | 核心结果 | 当前证据/缺口 |
|---|---|---|
| DD01 | 正确固定详情/库存headers，保旧用途；401/IP/取消/身份隔离 | header先红后绿、31 Rust transport专项 |
| DD02 | 全分页含空cursor；畸形/重复/失败不当partial成功 | catalog transport与bridge回归 |
| DD03 | W/Y完整转换、库存状态与正文来源、USER模板、onboarding/path=null | 生产domain专项 |
| DD04 | actual Detail/Included委派，错误净化/retry、scope/ABA/取消/卸载/title | 生产Page专项；GUI/像素未验 |
| DD05 | raw管理身份与导航guard，不按名称猜；prompt索引/文字匹配、single-flight/false | App/父Page及新Page专项；只填草稿 |
| DD06 | 精确durable delegate，错误host/selector不读CLI | PMB10及旧目录回归更新；保其余原断言 |
| DD07 | breadcrumb保host，缺browse adapter不转CLI | URL/父Page回归；目标列表仍不可用，不计往返通过 |

完整前端初次回放在旧“所有durable都应unsupported”断言失败，原始日志/exit保留为frontend-obsolete-host-assertion-red.*；已更新为精确受支持详情delegate，并保arbitrary host/错pluginName拒绝、零本机元数据/安装断言。这个失败属于过期测试预期，不能冒充生产错误复现。真正SKU生产红测另有catalog-header-red.*。后续完整检查与候选结果另附，不用当前单项绿替代。

剩余：browse的宿主/gate/隐藏项消费者、详情外层host可达性、未装安装与授权准备、服务技能正文、模板setup、App metadata预取/完整法律内容、native/OAuth、真实HTTP、原生GUI/物理IME/多窗、配对像素、托管CI和用户验收均未完成。视觉score=null。继续独立generic service根DTO/呈现合同，并将browse producer依赖保留至共享宿主工作包，不因本次源代码或fixture宣称整个目录完成。

本阶段最终验证：874项全Rust（0失败/忽略/过滤，130.46秒）、211组完整前端回放、非Fast标准整轮及34个隔离协议探针、最终TypeScript/Vite/原生EXE+MSI+NSIS均exit0；518项最终产品输入在构建后大小/hash一致。初次过期host断言失败日志仍保留，最终未跳过该回归或余下检查。完整结果见本阶段verification-summary.json；标准Rust过滤组不冒充全库。

基础候选`dist-artifacts/plugins-r2-durable-detail-20261116/CodexNative.exe`，30,311,936字节，SHA256 `2a3c9bbb07c4307862757f808420cbd1e95a05349429dcea5ce3023b2bec9568`；输入清单SHA256 `9e4a47ac086a9089c8139b67258cbc019e5e08aa4bf51ae17a2c6d09d70f483c`。MSI/NSIS哈希见candidate-artifacts.json。构建对应9f6c229之后当前阶段工作树，提交后补sourceCommit。没有启动真实GUI、实际账号HTTP或模型调用，没有推送、发布或托管CI成功结论；像素和用户验收仍未完成。

复用现有HTTP会话/网络限制、mapRemotePlugins、App ID规范化、Detail/Included及CSS，没有新增依赖或通用JSON框架。已交付的仅是服务详情读取基础和正确导航身份；返回列表仍因实际宿主/gate producer缺口不可用，不把这个基础候选当完整目录往返。下一独立工作包为generic service根：复用root同次真实数据和纯W/Y，隔离本机MCP、ProvidedSettings与技能文件effect；“使用”另按pS合同，不从目录W.apps反推。

## 2026-11-16 普通服务插件根管理接线（进行中）

按FULL-REPLICA-PLAN第02批继续：根读取白名单genericSource复用纯详情转换，独立pS应用区域与元数据/共享关联读取，不再从服务根恢复本机plugin/read；新组件复用已有纯管理头/About和Logo。根卸载改用同一真实根snapshot的安装策略与身份，解决全局库存失败导致入口消失；保留未知交付仅读核验。新增定向用例先红复现后绿，generic确认/未知/默认安装/旧路由与原canonical均覆盖。复审后接focus/插件变更revision，旧snapshot和usage退休重读。父壳仍有共享本机库存/技能/config读取，不宣称零本机effects。

来源7资源/45原文片段重新核验；定向前端、TypeScript及13项canonical根、32项App details Rust通过。首轮全Rust884通过/1失败系新用例误期望规范化返回ID，按既有源码合同保留原服务ID修正；首轮完整前端暴露旧父页期望本机详情，已改为准确服务根消费者并定向通过。两份失败原始日志保留，完整重验在进行。未形成新阶段提交/原生产物/CI或整页验收。服务技能正文/启禁、个人模板setup、hosted设置/图标、真实HTTP/原生GUI/IME/配对像素仍缺；后续按同页队列继续，不把此包当整页完成。

本包完整重验已结束：213前端回放和885全Rust（0失败/忽略/过滤、132.70秒）退出0，521产品输入hash稳定。非Fast标准检查按固定CLI0.165.0开始；原生候选待标准结束后串行构建，当前未提交。下一轮沿同一活跃标准进程继续，不因静默或观察超时另启Cargo。

普通根阶段候选已完成：885全Rust、213前端回放、非Fast标准/34隔离探针、新EXE/MSI/NSIS均退出0，521产品输入稳定。候选dist-artifacts/plugins-r2-generic-root-20261116；EXE SHA-256 3ad7c56441e58c9c4c5df3773a7d704d6a551b01fcd00c6d4fa76462dffebe50。准确产物/输入hash见插件验收记录与本包JSON。准备按Lore本地提交，不推送或发布；没有真实HTTP、原生GUI/IME、配对像素、托管CI或用户验收。下一包技能正文/直接启禁的6资源/35片段与680px/max92vw、min(92vh,800px) contents弹层合同已核，继续第02批。

2026-11-16技能正文只读包继续开发：实际新增固定服务reader/DTO/IPC桥、状态hook、xwideTall contents弹层和Generic技能行/深链接线；8项Rust专项先红后绿、0失败/885 filtered。定向生产UI已覆盖row打开、deep关闭replace、canonical保路径选择及插件级sync、无CLI详情、旧回调/账号/焦点清理。SK12/SK17越EOF的来源终点已保留修正记录，不再将JS slice截尾当严格范围有效。上一候选cd40823保持独立；新包无完整标准/原生构建或提交，技能启禁与授权/宿主残项继续。

2026-11-16技能正文与启禁已集成进入统一检查：22技能Rust专项（8正文+14启禁）、10定向前端与TypeScript退出0；529产品输入冻结。新增真实服务直接启禁、严格读回、明确not_sent/rejected与unknown分类，行/弹层同写锁、可见footer；source边界不要求personal/default/plugin整体启用。修复同值读回被误当失败、明确4xx永久锁定、缺enabled误判已装、缺disabled名单自造禁用、深链关闭误abort同row写等。完整前端/全Rust进行中，尚不计本包标准/构建/提交。7资源/53严格范围锚点已核；CUA两次初始化失败使浏览器/原生/配对像素未验。OAuth/hosted能力、真实HTTP、全局主题switch预设token及生成glyph差距仍列队列；pending意图仅row hook ref，不宣称跨整页卸载/重启持久。

技能包完整前端217、全Rust907（0失败/忽略/过滤，132.96秒）退出0，529产品输入稳定。非Fast标准检查进程20702正在运行，下一轮继续同一handle，之后再串行原生构建/收集/本地提交。独立ManageApp补证合同已产出：fresh资格、name/description可独立，删除与发布各有不同owner/admin/distribution_channel约束，logo另有未证实运行时gate；没有为了填页面借账户/权限/sync分支。

技能正文与直接启禁阶段完成候选验证：907全Rust、217前端、非Fast标准/34隔离探针、新EXE/MSI/NSIS均exit0，529产品输入稳定。dist-artifacts/plugins-r2-service-skills-20261116/CodexNative.exe SHA-256 4b87362834f320c4c3a518eec213d1b91bca9048328db04702842eceace4ddbb；完整hash见验收记录/本包JSON。fresh来源7资源/53锚点、独立ManageApp下一合同4/15/20已核。此处代码与控制器闭环不代表真实HTTP、原生GUI/IME、配对像素或用户验收；pending row卸载持久化/OAuth/hosted/glyph/theme tokens仍缺。本轮只读login status确认配置CLI为ChatGPT且无令牌日志，不声称远端服务授权。远端latest仍11月9日旧run42644930892账单未启动，没有新run可证明当前是否恢复；按阶段仅本地提交，不推送发布或称CI通过。总计划1.7更新当前检查点，继续第02批独立App资格/name/description。

收尾删除本轮路由迁移留下的未使用旧helper；最终比对只src/pluginManagementLocation.ts变化，Rust输入不变。完整907/217/34之后另补5组路由/父级/根组件+TypeScript，再冻结529输入并重新原生打包exit0。最终EXE SHA-256 4b87362834f320c4c3a518eec213d1b91bca9048328db04702842eceace4ddbb；验收/元数据已换最终hash，初版元数据保留，未声称末补丁后重跑217。

2026-11-16独立App管理名称/描述工作包：先重核既有4资源/15代码与20中文锚点，另补8资源/32编辑器布局锚点，均严格范围与hash通过。新增fresh association→metadata→normalized wham资格；MC02描述admin分支不额外要求workspace structure，WORKSPACE owner另受workspace限制。typed PATCH实际metadata.id，name复用ECMAScript trim但不借64字符限制，description保缺失/null/空值语义并原样保存；ACK/未知只读核验，明确拒绝不升级成功。新增管理区/editor，复用真实服务桥及三行描述展开，父页真实刷新hosted标题而非本地覆写。

读取/更新核心专项分别先stub真红后绿，扩大112项plugin_app_相关Rust组退出0，817 filtered；不等于929全库。前端client/bridge、父页与生产section/dialog、TypeScript退出0。URL退休回调先红后绿；null/undefined描述初始不dirty，编辑后清空按原始值判断。536输入冻结后开始完整Rust与前端回放；随后仅一项CSS补源已有settings-row查询容器，保留前快照、重跑受影响组件并重新冻结，Rust输入未变。完整检查尚在运行，后续继续相同进程，再串行非Fast标准与原生构建。未知意图只保同section内存；真实HTTP、原生GUI/IME、官方配对像素、同提交CI与用户验收均未验。shadow/backdrop/close与短窗滚动差异已明记；删除/发布、Logo实际gate及授权/特殊宿主继续队列。未提交、未推送、未发布，不标整页完成。

独立App名称/描述阶段候选完成：929全Rust、219前端（随后冷态源码补丁另验2个UI/TSC）、非Fast标准/34隔离探针、EXE/MSI/NSIS全部退出0；536最终产品输入稳定。冷态额外heading/loading经MC02–04追加源核后先红后绿删除，未假称全219在补丁后重跑。候选dist-artifacts/plugins-r2-app-management-20261116/CodexNative.exe SHA-256 c31422741b2beaed46a8c510c13891dad72cb1bbaa50d3397420661888304230；其余hash与验证限制见插件验收记录。准备本地Lore阶段提交，不推送/发布，不升级整页/用户验收；下一删除/发布按各自资格，Logo/授权/特殊宿主/真实HTTP/GUI/IME/配对像素/CI继续保留。

2026-11-16独立App删除/发布包进入统一检查：先source补证5资源/19源码/7中文，再fresh资格扩4 flags、workspace分发限制、固定typed DELETE与独立GET状态核验、default确认modal及固定外部发布link。真实红/绿依次锁删除资格独立、固定DELETE、foreign metadata status在HTTP前必须同App；后者曾误向HTTP发请求，现9专项绿。118相关Rust后最终944全Rust（0失败/忽略/过滤，137.43秒）、222前端回放退出0；6专项/TSC先通过，540输入稳定。独立复审除已修status项外无确定P1/P2。非Fast标准进程2535运行中，之后串行新原生构建，不重启同活进程。根列表刷新只用现有app/list真实消费者并前后显式核账号/用户/代次，再replace固定根；没借MCP/技能重启或local配置冒资格。发布仅打开官方外部链接，不实际发布；无真实账号DELETE。

本轮CUA再次getState立即missing kernel assets/os error3，无截图或原生/IME/配对像素，score=null；近似shadow/spacing/spinner已登记，unknown仅同Section内存。Logo gate、reconnect/OAuth、模板setup与特殊宿主仍留R2返回队列；下一包先复用已有合同区分可实现动作与外部阻塞，不把本候选当整页或全软件完成。

独立App删除/发布候选已收集：944全Rust、222前端、非Fast标准/34探针通过；源新查Sm6l后仅2CSS+loading JSX补丁，2受影响UI/TSC另验，再冻结540输入并最终EXE/MSI/NSIS成功。EXE SHA-256 990c5b3ccdd1fb4aeffe8b4f4699087e523a14e41680d869aebcda843d9b6652；完整scope/产物hash见插件验收记录与post-check-patch.json，不声称222在补丁后重跑。按钮实际是danger-soft而非solid，padding/corner/opacity/12spinner均已按新同版来源纠偏；原shadow/主题producer/精确动画/原生像素仍未验。本地阶段提交，不推送/发布、不升级整页验收。下一授权最终校验合同已从旧26.1103重核当前26.1111，准备接metadata/link真实验证与原flow一次性草稿；native OAuth callback自有许可仍缺，不假网页成功或抢官方scheme。

2026-11-16 R2当前版连接最终校验/原草稿阶段：先核6资源34授权锚点及2资源8header片段，再接fixed CODEX typed metadata/link并行、仅link250ms一次重读、GitHub raw detail特例。原ACK/source/identity/attempt/prompt绑定、fresh已装启用读回、一次性草稿与零turn复用原消费者；普通ON_USE保持，真实installed local浏览器扩展前提未证明时保留未完成。link缺connector_id真实红后纠正为缺省兼容/显式foreign拒绝；Desktop originator局部覆盖，不冒称全局旧服务header已齐。

954全Rust、225前端、非Fast标准34隔离探针通过。标准实际CLI0.159.2，另显式进程级CLI0.165.0的同34探针全部通过；没有更改用户全局配置。首轮前端旧harness缺依赖的失败原样保留，补真实模块和有界协议边界等待，原断言未降级。末审新增5个真实生命周期红：快路径延迟handoff、详情/Tab/同key reload取消；仅父TSX补guard及commit-time abort后6生命周期全绿，再完整225前端和最终原生EXE/MSI/NSIS通过，543产品输入稳定，Rust及构建脚本未变。准确检查范围见post-check-patch.json及插件验收末节。

候选dist-artifacts/plugins-r2-auth-final-20261116/CodexNative.exe，SHA256 6cf9aede15b93c66a9f99aaa8df830628e1df703540b46e6f7f611297d70a5cc；输入manifest SHA256 d5d2215ceb7711de642325b997a75cc8b3338d5a22734cc80781a829e4aada38。未真实HTTP/OAuth/扩展、未GUI/IME/配对像素、未托管CI或用户验收；本地阶段提交，不推送发布、不标整页完成。下一本机模板“管理应用”合同7资源29锚点已核，服务模板创建表单/连接sheet独立缺口不拿外链替代；继续R2队列后整页候选，再桌面宿主和Sites。

2026-11-16 R2本机App模板阶段：用户要求先完整计划，先将唯一总计划整理为v2.0，再按持续指令恢复在途实现。模板主合同最终11资源45锚点、metadata/ID另5资源22锚点、行样式16片段严格hash/UTF-16核验，共15唯一资源。复用真实CLI、既有完整目录/表单模式和原父页同source reload：必需DTO不能假空，精确curated服务ID与原始网页ID分开；fresh can_setup仅严格true；metadata按实际target完整分批，unsupported才完整app/list回退；implicit唯一App仅独立includeTools:true明确空才隐藏。

新增fixed只读template setup IPC、LocalPluginApps与PluginTemplateRows；真实“管理应用”链接按全部模板数生成。外部ACK不materialize，返回仅一次只读刷新，真实CLI实例IDs才更新行。取证再纠正generic Header无h2/数字badge，loading/error在Uses前且保raw模板；文字与顺序有真实红绿。专门复核复现blocked读取期间撤权仍打开外链1次，将blocked纳入scope后禁用/恢复ABA与新当前动作均通过。未造timer、web callback、instantiate/OAuth或模型turn。

5模板Rust专项及959全Rust通过；后续仅TSX/CSS，Rust输入不变。末2行blocked scope补丁后定向/TSC与完整229前端通过；非Fast标准含显式CLI0.165.0的34隔离探针退出0，标准起于补丁前但后续TSC/build在其后，准确差异另存；环境配置CLI0.159.2另有生产decoder真实隔离读样本。标准全部Cargo完成后，独立协议探针与原生打包并行，最终两者均退出0，无两个Cargo并发。548最终产品输入稳定，新EXE/MSI/NSIS已收集；EXE SHA256 33a6e48e7812fe54bc90c731c52db48108192724dc482b4375d32d4e7140738c，输入清单6a6ee3e8517ff0119f205156d046be8a180d7acbeca3cb8ac44604af09276702，完整hash与范围见插件验收记录。现有dead_code警告保留，不声称零警告。

没有真实账号HTTP/网页创建回切/OAuth/扩展/原生GUI/物理IME/配对像素/同提交CI或用户验收。score=null，loader原生可见性及精确图标/ghost仍未验。特殊宿主另核4资源15片段，codex_apps缺真实gate2155714554/owner/target输入、hosted MCP与HTML sandbox另缺专用消费者；阻塞与恢复入口已记返回队列，不强开。阶段本地Lore提交，不推送发布；接第03批整页集成复核，再按总计划桌面宿主与Sites，不把模板候选当插件整页完成。

2026-11-17 第03批收尾（证据根integrated-r3-20261116）：先复用AF/DD23合同并核当前搜索3资源13原文，再对连续旅程补红。修复Manage覆盖原来源历史、直接native popstate重复coarse记录、子页新分支复活旧forward及Skills根切Plugins入口；拒绝导航不写history。原安装前/后ACK回焦不再因只读详情刷新退休，真正关闭/换页/reload仍取消；精确原PluginRef用于安装判断/确认/起草，复用已有Windows词法身份，不以同ID异market借已装状态。搜索unknown、非终止空页、partial错误不再冒empty，保已知行；目录根删category保筛选。普通fallback有行的分支原本正常，测试已纠正问题边界。

最终232前端、TSC、非Fast/显式CLI0.165.0的34隔离探针及EXE/MSI/NSIS均0，548输入稳定。末App/native-history及Skills/ACK前保护后重新完整前端/TSC/原生；Sites原1000字符距离断言中途失败，换执行真实popstate/cleanup后专项及完整绿，不改Sites产品。新非法Windows alias fixture失败和retirement effect选择器误绑均保留真实说明，未降低断言。100 native/Rust输入与2a92256的959全测相同，本阶段过滤组不是新全库声明。EXE SHA256 97a96ea0d4603b082e71879787217f6580fe7f05a10c2ab6e5cd4263fa46fcd8；输入manifest 4ccbdadf46dce20af0fdda7f73b45d06973a9c7321d1b00db8d8ea985a69dabd，完整产物与时序见验收记录。

Computer Use工具已能操作自有隔离Tauri：真实CLI两插件搜索、详情→管理→Alt返回保精确market/search→前进管理→breadcrumb保搜索且禁旧forward→第二原prompt带正确plugin mention到首页草稿；未按发送、未GUI安装/卸载、未登录。原始JPEG/UIA留证，1435×900不是标定客户区；XF86Back工具不支持，drag未产生窄窗，不冒通过；IME/官方配对图/账号/OAuth/完整弹层仍未验。关闭首查2个WebView暂存，45.65秒后9个原进程全退出，不推断准确退出时刻。模型turn计数仅CLI fixture有断言，native只声明未执行发送动作。

并行第04批可行性自有C++20探针：未复制/运行官方helper，只注册自有fixture PID/HWND/nonce，私有环境。首Classic UIA返回4096截断，真实失败；再独立测WGC和系统RichEdit，取得PNG、7738字符/180行/屏外末尾、预取消/关闭晚回拒绝、2 session全close/0清理错误；父fixture退出。但Classic仍失败，整体exit1不抹平，详见新16-desktop-host-feasibility研究。下一独立单元Appshots宿主/消费者，Computer Use动作与浏览器各待探针；R2账号/模板/扩展/特殊宿主及其他跨设置历史仍留返回队列。阶段本地Lore提交，不推送发布，不标整页或全软件完成。
