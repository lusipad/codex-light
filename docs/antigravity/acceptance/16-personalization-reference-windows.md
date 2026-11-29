# 设置「个性化与记忆」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`，`codexBuildFlavor` `prod`）。直接只读读取安装目录 `app.asar` 并计算整包 SHA-256，结果为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整来源清单、15 个内部资源哈希与文件大小、3 枚官方 SVG 片段、CSS token 与 154 条 `zh-CN` 词条保存在 [source-manifest.json](../../../.ref/parity/16/personalization-26.1120/source-manifest.json)。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 分区结构与排序（本地模式） | `163341.a0e14d03d9.js`（`personalization` -> `Wxn8.ChatGptPersonalizationSettings`）与 `574313.6565c5c5ed.js`（`tO()` 本地分支 `!eo \|\| accountId == null`）：40px 分区间距（`jxU8.P` `--spacing(10)`），依次渲染 `Codex 记忆`（`ei`）与 `自定义指令`（`W.X` + `er`） | [PersonalizationSettings.tsx](../../../src/components/PersonalizationSettings.tsx) 与 [PersonalizationSettings.css](../../../src/components/PersonalizationSettings.css) 调整为先渲染 `<MemorySettings>` 再渲染「自定义指令」分节，对齐 `40px` 分区间距与 `12px` 分节标题底部分隔线；未登录 ChatGPT 个性化门控时与官方本地模式结构一致 |
| Codex 记忆标题、副标题与状态容器 | `574313.6565c5c5ed.js` `ei` / `eo` / `er`（`settings.personalization.memory.title`、`settings.personalization.memory.subtitle.host` + `https://developers.openai.com/codex/memories`、`RNul` / `FyDI` 加载旋转矢量、`settings.memory.{loadError,retry,unavailable}`）与 `ZEx5.t` `16px` 圆角卡片（`16px` 内缩分隔线） | [MemorySettings.tsx](../../../src/components/MemorySettings.tsx) 与 [MemorySettings.css](../../../src/components/MemorySettings.css) 补齐 `配置 Codex 在 {hostName} 上管理记忆的方式。` 副标题及官方文档链接、官方 `FyDI` 旋转加载态、加载/读取失败重试横幅、不支持提示与 `16px` 圆角卡片/内缩分隔线；未就绪加载期回退为 `配置 Codex 管理记忆的方式。` 避免空主机名断句 |
| Codex 记忆三项控制、CAS 隔离与删除弹层 | `574313.6565c5c5ed.js` `ei` / `RaIQ` / `g2LP`、`F0xz` 开关（`32×20px` 轨道、`16px` 白圆点、`2px` 偏移 / `12px` 位移、`--blue-400` 选中色）、`Sm6l` `danger` 按钮与 `z.lG` 确认框（`settings.memory.resetDialog*`） | [MemorySettings.tsx](../../../src/components/MemorySettings.tsx) 与 [memoryPreferences.ts](../../../src/memoryPreferences.ts) 对齐 `F0xz` 开关尺寸/配色与柔和红色 `删除` 按钮；保持 CAS 版本/主机核对、单飞互斥、部分写入快照采纳、三重读回核验、`enterpriseManaged`/`mdm` 策略锁定、外窗同步、以及无 Chronicle 服务时不伪造清理声明；MC-C01–MC-C05 全通过 |
| 自定义指令与「Codex 指令」入口行 | `574313.6565c5c5ed.js` `W.X`（`ec.dB` `自定义指令`）与 `eV` / `eY` / `eF`（`settings.personalization.agents.{title,fileDescription}`、`settings.personalization.instructions.{edit,openCodex}` + `https://developers.openai.com/codex/guides/agents-md/#create-global-guidance`） | [PersonalizationSettings.tsx](../../../src/components/PersonalizationSettings.tsx) 将旧整行按钮改造为「自定义指令」卡片内的 `Codex 指令` 行 + 右侧 `28px` 工具栏「编辑」按钮（`aria-label="编辑 Codex 自定义指令"`），并同步 `26.1120` 精确 `zh-CN` 描述文与可点击「了解更多」链接（桌面端走 `open_help_link("global-guidance")`） |
| `AGENTS.md` 编辑视图、覆盖提示与脏稿保护 | `574313.6565c5c5ed.js` `ez` / `ek` / `DwdX.L` / `qUPv`、`Q7yV`（`arrow-left-md-light-16`）、`ZYH5`（20×20 警告矢量）、`settings.personalization.agents.overrideNotice`、`settings.unsavedChanges.*`（`放弃更改？`、`你有未保存的更改。如果现在退出，更改将会丢失。`、`继续编辑`、`放弃更改`） | 顶部工具栏使用官方 `Q7yV` 箭头「返回」（带脏稿守卫）、`取消`、`保存`；保留 `AGENTS.override.md` 覆盖警告（官方 `ZYH5` 矢量）、外部修改留稿「重新加载」提示、`CmdOrCtrl+S`/`CmdOrCtrl+Enter` 保存与 IME `isComposing`/`keyCode === 229` 防护、`beforeunload` 与全局路由/分区/通知/新建会话守卫（PI-B01–PI-B06 全通过） |
| 条件门控与未接入宿主边界（不摆假开关） | `574313.6565c5c5ed.js` `tj`（门控 `3466753652` + ChatGPT `/user_system_messages`、`/chatgpt-personality-types`、`/settings/account_user_setting`、`/wham/user-rules` 等）：包含「基础风格和语气」、特性微调、可视化回答、ChatGPT 自定义指令与「关于你」、ChatGPT 记忆摘要/管理、WritingStyle、参考照片、附加 ChatGPT 设置；本地分支的 `IXY8.r` 远程主机下拉、Chronicle 清理与 CodeMirror `AgentsMdEditor`（`T4t9`，官方自带 `<textarea rows={13}>` 降级分支） | 本仓库 Tauri 宿主与本地后端无 ChatGPT 个性化网页接口消费者、无远程 SSH/WSL 记忆读写、无 Chronicle 服务及独立 `AgentsMdEditor` CodeMirror 包。按官方条件门控与禁止占位假控件约定保持隐藏 ChatGPT 个性化与远程主机选择器，编辑器使用官方 `errorFallback` 等价 `<textarea rows={13}>`，并在 `source-manifest.json` 完整登记边界 |

## 检查与证据（最近一次源码编辑后）

- **专项逻辑与静态类型检查（全部退出 0）**：
  - `node scripts/verify-personalization.mjs`（PI-B01–PI-B06 全通过）
  - `node scripts/verify-personalization-action-guards-b.mjs`（通知与重置守卫全通过）
  - `node scripts/verify-personalization-navigation-b.mjs`（路由/历史/分区/新建与切换会话守卫全通过）
  - `node scripts/verify-memory-preferences-c.mjs`（MC-C01–MC-C05 全通过）
  - `node scripts/verify-settings-ui-correction.mjs`（退出 0）
  - `node scripts/verify-settings-partitions.mjs`（退出 0）
  - `npx tsc --noEmit`（退出 0）
  - `git diff --check`（退出 0）
- **统一构建与隔离原生 WebView2 实测（`@verifier` 第 2 轮统一出证，全部退出 `0`）**：
  - 统一复核 `npx tsc --noEmit`、`npm run build`、含本分区 `verify-personalization` / `verify-personalization-action-guards-b` / `verify-personalization-navigation-b` / `verify-memory-preferences-c` 在内的 23 项前端/共享脚本全部退出 `0`；`cargo test --manifest-path src-tauri/Cargo.toml` 过滤回归通过（`agent_configuration` 6 passed、`mcp` 6 passed、`review` 31 passed、`memory` 11 passed、`hooks` 0 个匹配单测）；`git diff --check` 退出 `0`。
  - 隔离原生 WebView2/CDP 实测（`.ref/native-local-journey/settings-5-units-round2-26.1120`）：5 区 × 4 档视口（`1280×860`、`960×740`、`760×700`、`640×580`）× 浅/深主题共 40 组 `docOverflow=false`、`paneOverflow=false`（`anyOverflow=false`），目视检查 `r2-02-personalization-light-1280x860.png`、`r2-07-personalization-dark-640x580.png` 等截图正常；`memory-reset-dialog` 点击 `取消` 正常关闭且不清空，`AGENTS.md` 编辑器返回触发 `personalization-discard-dialog`（`继续编辑` 保留草稿），保存落盘 `AGENTS.md` 且冷重启读回一致。
  - 干净 Debug 构建：不带 `--config` 执行 `npx tauri build --debug --no-bundle` 退出 `0`（无残留 `codex-tauri` 进程），产物 `C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `ed60bae12f37da4194f0ec57d856cc208c4572cef12066150c00485d1b9b8a87`。

## 未验边界与验收状态

- **原生运行时与账号/视觉边界**：隔离环境未登录真实 ChatGPT 账号，S11 真实云端记忆生成与破坏性清除执行未做真实远端集成实测；同环境官方 `26.1120.6357.0` 窗口运行时配对截图（`score = null`）与物理键盘/中文输入法组合确认仍待验证。
- **宿主/服务端边界项**：ChatGPT「基础风格和语气」与特性微调、可视化回答、ChatGPT 自定义指令与「关于你」、ChatGPT 记忆管理、写作风格、参考照片、附加 ChatGPT 设置、Chronicle、远程主机选择器以及 CodeMirror `AgentsMdEditor` 富文本预览模式因缺少对应宿主/服务端能力保持隐藏或沿用 `<textarea rows={13}>` 官方降级形态。
- **用户验收状态**：**待用户验收**（未提交推送，未运行托管 CI）。
