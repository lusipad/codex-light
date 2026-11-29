# 设置「Git」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`）。直接只读读取安装目录 `app.asar` 并计算 SHA-256，结果为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整资源清单、13 个内部文件哈希、官方 16×16 矢量源码片段与对齐后的 `zh-CN` 词条保存在 `.ref/parity/16/git-settings-26.1120/source-manifest.json`。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 页头概览与分区布局 | `899348.cc0f5abcc1.js`（`bf9K/GitSettings`）+ `114243.78de2aa206.js`（`jxU8/SettingsPanel`）+ `settings.overview.git-settings`（`选择应用与你的 Git 代码仓库的交互方式`），40px 分区间距，圆角 16px 卡片包裹行组 | [SettingsView.tsx](../../../src/components/SettingsView.tsx) 渲染 `<h1>Git</h1>`，[GitSettings.tsx](../../../src/components/GitSettings.tsx) 复用 [SettingsGeneralRows.css](../../../src/components/SettingsGeneralRows.css) 与 [GitSettings.css](../../../src/components/GitSettings.css) 渲染概览文案、主设置卡与两个指令区块；正常态无多余「重新读取」按钮，读写错误时在错误横幅内提供「重新读取」恢复入口 |
| 基于 Git 的审查（`git-review-mode`） | `899348`（`C()`）+ `49792`（`DJRx` 门控 `2333235660`）+ `976185`（默认 `"full"`），开关正向语义：`checked === ("full")`；文案 `settings.git.reviewMode.gitBasedReviewLabel` / `gitBasedReviewDescription` | 修正此前反向开关「禁用基于 Git 的差异」，改为官方「基于 Git 的审查」正向开关（默认开启 `"full"`，关闭写入 `"last-turn-only"`）；继续由 [DiffDrawer.tsx](../../../src/components/DiffDrawer.tsx) 真实消费 `lastTurnOnly` |
| 分支前缀（`git-branch-prefix`） | `899348`（`er`，`w-56 max-w-full` 输入框，`onBlur` / `CmdOrCtrl+S` 保存，toast `已保存分支前缀`）+ `976185`（默认 `"codex/"`）+ `settings.git.branchPrefix.*` | [gitPreferences.ts](../../../src/gitPreferences.ts) 新增 `git-branch-prefix` 默认值 `"codex/"` 与读回校验；[GitSettings.tsx](../../../src/components/GitSettings.tsx) 提供 224px 自适应输入框（`placeholder="codex/"`）、失焦/快捷键保存（屏蔽输入法组字 `isComposing` / `keyCode === 229`）、3000ms「已保存」提示与失败保留草稿重试；由 [workDeveloperPreparation.ts](../../../src/workDeveloperPreparation.ts) 与 [workDeveloperInstructions.ts](../../../src/workDeveloperInstructions.ts) 真实消费 |
| 始终强制推送（`git-always-force-push`） | `899348`（`ep`）+ `976185`（默认 `false`）+ `settings.git.forcePush.*`（`从 ChatGPT 推送时使用 --force-with-lease`） | 同步官方 `zh-CN` 文案与 `role="switch"` 开关，由 [DiffDrawer.tsx](../../../src/components/DiffDrawer.tsx) 与 [App.tsx](../../../src/App.tsx) 推送逻辑真实消费 |
| 创建草稿 Pull Request（`git-create-pull-request-as-draft`） | `899348`（`eb` + `L/SavedTooltip` 3000ms「已保存」提示）+ `976185`（默认 `true`）+ `settings.git.createDraftPullRequest.*` | 同步官方 `zh-CN` 文案与 `role="switch"` 开关，保存成功后展示 3000ms 浮层「已保存」（含官方 `ClXH` 16×16 勾选矢量）与无障碍 `role="status"`，由 [DiffDrawer.tsx](../../../src/components/DiffDrawer.tsx) 创建 PR 逻辑真实消费 |
| 提交指令与 PR 指令（`git-commit-instructions` / `git-pr-instructions`） | `899348`（`lSOQ`、`BSnr`、`y.v`、`ClXH` `checkmark-lg-light-16` SVG）+ `976185`（默认 `""`）+ `settings.git.{commitInstructions,prInstructions}.*` | 保留既有 3000ms 防抖自动保存、卸载刷新、`Ctrl/Cmd+S`（IME 防护）、读回核验与单键错误隔离；对齐官方分节标题底部分割线、副标题行高、`rows={6}` 文本框与官方 16×16 勾选图标；由 [gitMessageGeneration.ts](../../../src/gitMessageGeneration.ts) 与 [workDeveloperPreparation.ts](../../../src/workDeveloperPreparation.ts) 真实消费 |
| 无真实消费者条目的边界保留 | `899348` 中还包含 `git-pull-request-merge-method`（`Pull Request 合并方法`：`合并` / `压缩合并`）与 `general-review-delivery`（`审查结果呈现方式`：`内联` / `单独`） | 仓库仅具备 `git_create_pr` 与 `git_list_prs`，尚无 PR 合并能力/命令；`App.tsx` / `CodeReviewView.tsx` 亦尚未从 `desktop_state` 读取 `reviewDelivery`（且上述共享文件不在 S24 修改范围内）。按「不摆无消费者假开关」约定保持不渲染占位控件，并在 `source-manifest.json` 登记缺口 |

## 检查、原生实测与证据

- **前端专项、构建与 Rust 回归（均退出 0）**：
  - `node scripts/verify-git-preferences.mjs`（GT01–GT03）、`node scripts/verify-git-instructions-b.mjs`（GIB01–GIB10）、`node scripts/verify-git-generation-b.mjs`、`node scripts/verify-git-generation-ui-b.mjs`、`node scripts/verify-settings-ui-correction.mjs`
  - `@verifier` 联合验收：`npx tsc --noEmit`、`npm run build`、`git diff --check`、33 项专项与联动脚本（`TOTAL_FAILED=0`）、`cargo test --manifest-path src-tauri/Cargo.toml worktree`（64 passed, 0 failed）与 `cargo test --manifest-path src-tauri/Cargo.toml git`（89 passed, 0 failed）全部退出 0。
- **隔离原生 WebView2 实测（`.ref/native-local-journey/settings-4-units-26.1120/native-results.json`）**：
  - CDP 调试构建 SHA-256：`a1aaf84a2211400a24dc0feff49fe10a061cf3e53036820fc0b596cbcc18e30c`（独立 `CODEX_HOME`、`WEBVIEW2_USER_DATA_FOLDER` 与临时 Git 仓库 `iso-repo`）。
  - 视口与主题：四分区 × 四档视口（`1280×860`、`960×740`、`760×700`、`640×580`）× 浅/深主题共 32 组测量均 `docOverflow=false`、`paneOverflow=false`；已目视核对 `02-git-settings-light-1280x860.png`、`06-git-settings-dark-640x580.png`。
  - 真实读写与重启读回：`git-branch-prefix=feat/`（出现 3000ms `已保存` 提示）、`始终强制推送=true`、`基于 Git 的审查=false` 及提交指令保存后，杀死并重启原生进程读回一致。
- **干净无调试端口原生构建**：
  - `npx tauri build --debug --no-bundle` 退出 0，`C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `e364f0b1d6f273a67cd9777c2173f578dee10106b6e7ba23033cc1e87535f623`；`Get-Process codex-tauri` 无残留进程。

## 未验边界与验收状态

- **未纳入 UI 的官方控件**：`git-pull-request-merge-method`（缺少 PR 合并后端与工作台消费者）与 `reviewDelivery`（需 `App.tsx` / `CodeReviewView.tsx` 接通偏好读取后方可开放）。
- **视觉与物理输入**：同环境官方 `26.1120.6357.0` 窗口运行态逐像素配对截图（`score = null`）、物理键盘手敲与中文输入法组合确认仍待验证。
- **用户验收状态**：**待用户验收**（未提交推送，未运行托管 CI）。
