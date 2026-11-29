# 设置「Worktrees」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`）。只读读取安装目录 `app.asar` 并重新计算 SHA-256，结果为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整来源清单、18 个内部资源哈希、7 枚官方 16×16 SVG 片段、CSS token 与 76 条 `zh-CN` 词条保存在 `.ref/parity/16/worktrees-26.1120/source-manifest.json`。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 导航与页头概览 | `107421.4f790b3047.js`（`settings.nav.worktrees.v2` = `Worktrees`）、`430642.989917c37f.js`（`settings.overview.worktrees` = `管理项目的独立工作副本`） | [SettingsView.tsx](../../../src/components/SettingsView.tsx) 保留 `Worktrees` 标题与路由；[WorktreeSettings.tsx](../../../src/components/WorktreeSettings.tsx) 顶部渲染官方概览文案与「创建与清理」二级标题（`<h2>`），[WorktreeSettings.css](../../../src/components/WorktreeSettings.css) 对齐设置面板无框分割线、行高与 `40px` 节间距 |
| 工作树根目录 (`git-worktree-root`) | `430642` 组件 `q`、`858935.cfc14e2152.js` atom `git-worktree-root`、`settings.git.worktreeRoot.*` | [WorktreeSettings.tsx](../../../src/components/WorktreeSettings.tsx) `#worktree-root`（288px 桌面 / `<640px` 全宽堆叠）、提示 `留空以使用默认位置`、去空白与失焦/`Ctrl+S`（屏蔽 IME 组字）保存、回读校验、失败保留草稿与单飞隔离；未编造伪默认路径占位 |
| 创建前获取远程更新 (`upstreamRefreshMode`) | `430642` 组件 `ee`、`settings.worktrees.upstreamRefresh.*` 与 `settings.worktrees.fetch.help` | 标签对齐 `创建工作树前获取远程更新`，补充官方说明 `创建工作树前，检查远程仓库是否有更新的提交`，开关绑定 `worktree_preferences_read/write`（`"never"` / `"best-effort"`）并回读校验 |
| 自动删除旧工作树与恢复快照提示 (`autoCleanupEnabled`) | `430642` 组件 `ee`/`et`、`972521.6cec9fea8c.js` (`yQRo` `info-circle-light-16`)、`settings.worktrees.autoCleanup.*` | 使用官方 16×16 `info-circle-light-16` SVG 触发「关于恢复快照」提示；开启直写，关闭弹出 `关闭工作树自动删除功能？` 模态确认框；取消/Escape 不写入且保留保留数草稿并返焦至开关，确认后写入并清理草稿 |
| 保留数量与删除前询问 (`keepCount` / `confirmBeforeDelete`) | `430642` 组件 `ee`/`ev`、`settings.worktrees.keepCount.*`、`settings.worktrees.delete.askBeforeDeleting*` | `#worktree-keep-count`（96px 紧凑输入框，`min=1`、非正数/小数/空串校验、IME Enter 屏蔽、CAS 重试保留草稿）；`删除工作树前询问` 行补充官方说明 `适用于你手动删除的工作树`，并通过 `worktree-preferences-updated` 事件与库存面板双向同步 |
| 托管的工作树清单与关联聊天 (`eq` / `eU` / `e$` / `eH`) | `430642` 组件 `eq`/`e$`/`eH`、`525885.672525b563.js` (`RVZl` 刷新)、`238473.7adc8c1ddd.js` (`qTvt` 下拉)、`972521` (`chevron-right-md-light-16`、`Ojs0` `pin-light-16`) | [WorktreeInventory.tsx](../../../src/components/WorktreeInventory.tsx) 渲染 `托管的工作树`、`RVZl` 刷新按钮、加载/错误/部分读取/空态（`尚无工作树`）、可折叠仓库分组（展开/收起切换 `qTvt`/`chevronRight16`）、主聊天点击打开、`另有 N 个聊天` 下拉菜单（`已置顶` 标记、点击外部与 Escape 关闭）与置顶锁定 `Ojs0` 图标 |
| 工作树删除确认框与真实清理 (`eF` / `ez`) | `430642` 组件 `eF`/`ez`、`238473` (`vjxO` `trash-light-16`)、`settings.worktrees.delete.*` | 行内 `vjxO` 删除按钮在加载中、聊天读取失败或关联聊天置顶时禁用；打开 `要删除此工作树吗？` 模态框时异步调用 `git_status` 检查暂存/未暂存改动以切换「尚未提交的更改」警告文案；提供 `不再询问` 复选框；取消/Escape 零写偏好且零删除并返焦触发按钮；确认后持久化（若勾选）并经 [worktreeRemoval.ts](../../../src/worktreeRemoval.ts) 归档关联聊天与真实删除工作树，再刷新库存 |
| 条件隐藏条目 | `430642` 组件 `H`/`O`（`defaultCreationPreference`、`worktreePreference.repositoryRules` 门控于 `w.ouF`/`y.r2`）、`687878` 顶部标签页、`Gtsj` 行内新建聊天、`worktreeRestoreBanner` | 仓库后端未实现每仓工作树创建偏好存储与工作树设置内嵌环境标签页，[SettingsView.tsx](../../../src/components/SettingsView.tsx) 未传入 `onNewChatInWorktree` 回调，且还原横幅属于对话视图；遵循不摆无消费者假控件与禁止擅改共享路由约定保持门控/可选隐藏 |

## 检查、原生实测与证据

- **本单元专项、全量构建与 Rust 回归（均退出 `0`）**：
  - `node scripts/verify-worktree-settings.mjs`、`node scripts/verify-worktree-preferences-ui.mjs`、`node scripts/verify-worktree-inventory-ui.mjs`、`node scripts/verify-worktree-removal.mjs`、`node scripts/verify-worktree-context.mjs`、`node scripts/verify-worktree-policy.mjs`、`node scripts/verify-worktree-cleanup-runtime.mjs`
  - `@verifier` 联合验收：`npx tsc --noEmit`、`npm run build`、`git diff --check`、33 项专项与联动脚本（`TOTAL_FAILED=0`）、`cargo test --manifest-path src-tauri/Cargo.toml worktree`（64 passed, 0 failed）与 `cargo test --manifest-path src-tauri/Cargo.toml git`（89 passed, 0 failed）全部退出 0。
- **隔离原生 WebView2 实测（`.ref/native-local-journey/settings-4-units-26.1120/native-results.json`）**：
  - CDP 调试构建 SHA-256：`a1aaf84a2211400a24dc0feff49fe10a061cf3e53036820fc0b596cbcc18e30c`（独立 `CODEX_HOME`、`WEBVIEW2_USER_DATA_FOLDER` 与临时 Git 仓库 `iso-repo`）。
  - 视口与主题：四分区 × 四档视口（`1280×860`、`960×740`、`760×700`、`640×580`）× 浅/深主题共 32 组测量均 `docOverflow=false`、`paneOverflow=false`；已目视核对 `04-worktrees-light-1280x860.png`、`08-worktrees-dark-640x580.png`。
  - 真实读写、弹窗与重启读回：`关闭工作树自动删除功能？` 确认框按 Escape 取消零写入且焦点返还开关；设置 `keepCount=7`、自定义根目录与 `upstreamRefresh=true`，杀死并重启原生进程后读回一致。
- **干净无调试端口原生构建**：
  - `npx tauri build --debug --no-bundle` 退出 0，`C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `e364f0b1d6f273a67cd9777c2173f578dee10106b6e7ba23033cc1e87535f623`；`Get-Process codex-tauri` 无残留进程。

## 未验边界与验收状态

- **未覆盖的原生实操与视觉配对**：真实活跃托管工作树行内删除弹窗实操、物理键盘/中文输入法组合确认，以及同环境官方 `26.1120.6357.0` 窗口逐像素配对截图（`score = null`）。
- **平台条件功能**：`defaultCreationPreference` 与单仓规则（`worktreePreference.*`）、顶部「常规 / 环境」切换条、`在此工作树中新建聊天`（需共享 `SettingsView.tsx` / `App.tsx` 传入动作消费端）及对话页「还原工作树」横幅在本分区按真实能力边界保留隐藏。
- **用户验收状态**：**待用户验收**（未提交推送，未运行托管 CI）。
