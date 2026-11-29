# S23 代码审查设置（Windows 官方对照 26.1120.6357.0）

- 对应分区：`code-review`（S23 代码审查设置）
- 官方基准包：`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`（`packageVersion: 26.1120.50957`，`codexBuildNumber: 30866`）
- `app\resources\app.asar` SHA-256：`c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`
- 取证清单：[source-manifest.json](file:///d:/Repos/codex-desktop-native/.ref/parity/16/code-review-26.1120/source-manifest.json)
- 所属实现：[CodeReviewSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/CodeReviewSettings.tsx)、[ReviewProviderSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/ReviewProviderSettings.tsx)、[CodeReviewSettings.css](file:///d:/Repos/codex-desktop-native/src/components/CodeReviewSettings.css)、[reviewPreferences.ts](file:///d:/Repos/codex-desktop-native/src/reviewPreferences.ts)

## 官方结构、控件映射与条件隐藏边界

| 官方锚点 / 词条 | 官方行为与样式 | 本项目实现与消费者一致性 |
| --- | --- | --- |
| `settings.overview.code-review` / `et = Y.length > 1`（`71320.e95a7b1263.js`） | 标题「代码审查」，副标题「选择 Codex 如何审查你的代码仓库中的变更」；仅单个可见页签时隐藏顶部分段标签，直接呈现 `app` 内容。 | [CodeReviewSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/CodeReviewSettings.tsx) 保持单页直出，不虚构未接通的页签。 |
| `ZEx5.t` / `4ff0598cbb79.css`（`应用偏好设置` 卡片） | `40px` 分区纵向间距、`16px` 圆角列表卡片（`1px solid var(--border-light)`）、`12px 16px` 行内边距、内缩 `16px` 分隔线；`<=440px` 容器宽度下切换窄视口堆叠。 | [CodeReviewSettings.css](file:///d:/Repos/codex-desktop-native/src/components/CodeReviewSettings.css) 复用 `SettingsGeneralRows.css` 容器与行规范，并按 `@container general-settings-card (max-width: 440px)` 响应窄宽。 |
| 审查链接的打开位置（`code-review-tab` / `遵循浏览器设置`） | 枚举选择器控制外部审查链接打开行为；选项为「遵循浏览器设置」与「在 Codex 中打开」。 | 通过 `GeneralPreferenceSelect` 绑定真实持久化偏好（`reviewPreferences.ts` / `openReviewLink`），保留已读取未知值校验与 HTTPS 限制，不制造静态假菜单。 |
| 代码审查服务提供商与 GitHub / GitLab 实例（`ReviewProviderSettings.tsx`） | 「代码审查服务提供商」与动态出现的「GitHub 实例」（`选择 github.com 或已连接的实例`）/「GitLab 实例」（`选择 gitlab.com 或已连接的实例`）共用同一列表卡片；加载中显示 `FyDI` 16×16 旋转矢量，异常时展示「无法加载已连接的 GitHub/GitLab 实例」「所选连接不可用」。 | [ReviewProviderSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/ReviewProviderSettings.tsx) 接入真实能力门控、CAS/单飞读回、未知远端连接保留与账号作用域隔离；未登录或能力未就绪时保留安全边界与清晰错误提示。 |
| 审查说明（`lSOQ.v` / `ClXH` 16×16 勾选矢量） | 副标题「适用于所有代码仓库，会添加到你在“代码审查”中发起的审查中」；右侧状态/按钮「保存」/「已保存」；`rows={10}` 文本框（`min-height: 180px`）配示例占位符「例如：我最关心的是数据模型。告诉我我们可能在哪些地方把事情搞得太复杂了。」；3000ms 防抖自动保存、`CmdOrCtrl+S`、IME 组合态保护、失焦/卸载刷新与 3s 已保存反馈。 | [CodeReviewSettings.tsx](file:///d:/Repos/codex-desktop-native/src/components/CodeReviewSettings.tsx) 与官方结构、文案、SVG 矢量及输入/保存状态机一致，改回已保存值时干净重置脏状态。 |
| 无后端消费者条件隐藏项 | Cloud「审查智能体」页签（`/wham/settings/code_review`）、代码导航页签（`appServices.lsp`）、将审查链接复制为（`code-review-copy-link-target`）、GitHub「代码仓库访问权限」（`app_installation_url`）。 | 核查 `src/` 与 `src-tauri/src/` 后确认当前宿主与协议均无对应真实消费者，严格按官方条件门控保持隐藏，禁止假开关与占位界面。 |

## 检查、原生实测与证据

最近一次代码/脚本编辑后执行的验证命令（全部退出码 `0`）：

- `node scripts/verify-review-preferences.mjs`：通过（`CRS03`、`CRB04`、订阅清理与恢复、`CRB01/02/09`）。
- `node scripts/verify-review-provider-ui.mjs`：通过（门控、未知值保留、真实连接标识、单飞/读回、失败保留、作用域与账号隔离、监听清理）。
- `node scripts/verify-code-review.mjs`：通过（官方 `zh-CN` 文案、`GeneralPreferenceSelect`、`rows=10`、防抖、保存期间可编辑、草稿标识、去重刷新、失败重试、3s 已保存反馈、IME 守卫与卸载刷写）。
- `node scripts/verify-review-actions.mjs`（只读兼容性检查）：通过（`RA01-RA14` 与工作流内联审查门控未退化）。
- `node scripts/verify-settings-ui-correction.mjs`、`node scripts/verify-settings-partitions.mjs`、`node scripts/verify-general-preference-select.mjs`：全部通过。
- `npx tsc --noEmit`：通过（0 个类型错误）。
- `git diff --check`：通过（无空白/冲突标记错误）。
- **统一构建、Rust 回归与隔离原生 WebView2 实测（`@verifier` 第 2 轮统一出证，全部退出 `0`）**：
  - 统一复核 `npx tsc --noEmit`、`npm run build`、含本分区 `verify-review-preferences` / `verify-review-provider-ui` / `verify-code-review` / `verify-review-actions` 在内的 23 项前端/共享脚本全部退出 `0`；`cargo test --manifest-path src-tauri/Cargo.toml` 过滤回归通过（`agent_configuration` 6 passed、`mcp` 6 passed、`review` 31 passed、`memory` 11 passed、`hooks` 0 个匹配单测）；`git diff --check` 退出 `0`。
  - 隔离原生 WebView2/CDP 实测（`.ref/native-local-journey/settings-5-units-round2-26.1120`）：5 区 × 4 档视口（`1280×860`、`960×740`、`760×700`、`640×580`）× 浅/深主题共 40 组 `docOverflow=false`、`paneOverflow=false`（`anyOverflow=false`），目视检查 `r2-05-code-review-light-1280x860.png`、`r2-10-code-review-dark-640x580.png` 等截图正常；切换 `代码审查标签页` 与编辑保存审查说明后，冷重启 DOM 均准确读回。
  - 干净 Debug 构建：不带 `--config` 执行 `npx tauri build --debug --no-bundle` 退出 `0`（无残留 `codex-tauri` 进程），产物 `C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `ed60bae12f37da4194f0ec57d856cc208c4572cef12066150c00485d1b9b8a87`。

## 未验边界与验收状态

- 隔离环境未登录真实 ChatGPT 账号，已登录后的 GitHub / 远端代码审查仓库列表抓取及远端 GitLab / GitHub 多实例切换未做真实远端集成实测；未登录态提示无 `[object Object]` 序列化异常。
- 缺少同环境同客户区官方 `26.1120.6357.0` 窗口配对截图与像素 diff（`score = null`）；物理中文输入法组合态上屏及条件隐藏项（Cloud「审查智能体」、代码导航、将审查链接复制为、GitHub 代码仓库访问权限）仍保留边界，未测项不计为通过。
- 当前验收状态：**待用户验收**（未提交推送）
