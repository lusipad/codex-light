# P01 公共外壳 + 首页 (`01H`) — 双边实机交互对齐与自验记录（Step A–D）

> **执行规范**：[逐界面交互对齐规则](../../INTERACTIVE-PARITY-STANDARD.md)
> **单元状态**：**待用户验收**（`Step A` 双边摸底 → `Step B` 取舍确认 → `Step C` 单元修复 → `Step D` 实机复验均已完成；等待用户实测确认 P01 后再进入 `P02`）
> **最后更新**：2026-11-29

---

## 1. 双边实机采集与验收基线

| 维度 | 官方参考端（只读，零修改） | 本项目原生端（修复后） |
|---|---|---|
| 版本 / 提交 | Windows Codex App `26.1120.6357.0` (`26.1120.50957`, build `30866`) | 基于 `master` @ `5da1d9c` 的 P01 单元改动（未提交，待 P01 验收） |
| 运行方式 | `D:\Repos\codex-app-offline\web-gateway\gateway\dist\server.js`（隔离临时 `CODEX_HOME`） | Tauri v2 Debug EXE（隔离 `CODEX_HOME` + `WEBVIEW2_USER_DATA_FOLDER` + 临时 1-commit Git 仓库） |
| 干净无 CDP Debug EXE | 只读未改动 | `C:\Users\lus\.cargo-target\codex-desktop-native-p01\debug\codex-tauri.exe`（原默认路径进程运行中未强杀） |
| 干净 EXE SHA-256 | — | `bb6acd1e2db0e424fb615b0cf88f8ece24a7d00d1097b9ca5a5b167955dff258` |
| 视口与主题 | `1280×860`, `deviceScaleFactor=1` | 深色 `1280×860`（12 态实机交互）+ 真实浅色 `1280×860`（`j1-home-light.png`）+ 窄窗 `960×700`（零横向溢出） |
| 实机证据目录 | `.ref/parity/interactive/P01/official/`（10 态 + `probe-report.json`） | `.ref/parity/interactive/P01/before/`（修复前 10 态）→ `.ref/parity/interactive/P01/after/`（修复后 14 态 + `parity-P01-report.json`）+ `.ref/e2e/latest/shots/j1-home-light.png` |

---

## 2. 用户已确认的 3 项产品/平台取舍（Step B）

用户于 2026-11-29 明确批复「**按照推荐来**」：

1. **`D1`（`P01-GAP-07`）顶栏与沙箱横幅收敛**：保留 `AppTitleBar` 窗控与原生菜单，折叠首页冗余第二层 `.main-top-navbar` 及其重复 `[+]` 新标签钮；将首页 Windows 沙箱提示收敛为居中紧凑轻提示胶囊（实测宽 `341px`，保留真实 `安装沙箱` 与关闭按钮）。
2. **`D2`（`P01-GAP-12`）空输入右侧实心语音波形钮**：恢复高对比实心圆形视觉（深色白底黑波形 / 浅色黑底白波形，输入任意字符立即形变为发送 `↑`，清空立即回退），点击时诚实触发真实语音听写 `toggleDictation()`（绝不伪造实时语音对话）。
3. **`D3`（`P01-GAP-15`）首次启动虚拟宠物默认显隐**：干净首屏默认改为 `"on-demand"`（与官方一致保持首页清爽），可通过 Profile 菜单 `显示 Mini (Alt+Win+P)` 或「设置 → 虚拟宠物」随时开启并持久化。

---

## 3. P01 逐控件双边交互修复对照表（16 / 16 项全部落地并复验）

| 差距 ID | 级别 | 维度 | 控件 / 区域 | 官方实机基线 | 修复前问题 | 本次 P01 实现与改动文件 | 修复后实机复验结论 |
|---|---|---|---|---|---|---|---|
| **`P01-GAP-01`** | S1 | `I1` `I3` | 侧栏左上角 `Codex ▾` 模式切换器 | 可点击按钮，展开 `ChatGPT` / `Codex ✓` 浮层，Escape 还焦 | 纯静态 `div` 不可点 | `CodexSidebar.tsx`、`App.tsx`：接入持久化 `productMode` 与可交互浮层（无回调时保留静态 `div` 兼容既有回归） | **PASS**（`after/02-codex-switcher.png`，切换 `ChatGPT ↔ Codex` 并 Escape 还焦） |
| **`P01-GAP-02`** | S1 | `I1` `I2` `I5` | 侧栏活动筛选 (`≡`) 与优先视图 | 激活蓝色圆钮、右侧偏好滑块图标、`Priority` 空态提示 | 灰底激活、缺偏好图标、优先列表黑屏空白 | `CodexSidebar.tsx`、`styles.css`：蓝色激活圆钮、常驻 `SlidersIcon`、修复 `chatgptListState` 压制空态文案 bug | **PASS**（`after/03-sidebar-filter.png`，激活蓝圆 `rgba(37, 99, 235, 0.28)` + `"暂无需要关注的聊天"`） |
| **`P01-GAP-03`** | S1 | `I1` `I3` | 侧栏搜索 (`🔍`) / 全局搜索弹窗 | 轻遮罩、默认 `All` 展示 `Quick actions`（`New chat` / `Open folder`）、**底部** 5 标签 | 强模糊遮罩、落入空 `聊天`、顶部 3 标签 | `QuickSearchModal.tsx`、`App.tsx`、`styles.css`：默认 `root` 展示 `新建聊天会话 Ctrl+N` + `打开文件夹 Ctrl+O` + 底部 5 Pill Tab（`全部/操作/聊天/空间/文件`）并移除强模糊遮罩 | **PASS**（`after/05-sidebar-search.png`） |
| **`P01-GAP-04`** | S1 | `I2` `I3` | 全局主题化悬浮 Tooltip + 快捷键胶囊 | 悬停即时弹出主题化 Radix Tooltip + 快捷键胶囊 | WebView2 原生慢速 `title` | 新建 `TooltipLayer.tsx` / `TooltipLayer.css`，接入 `NavigationRail` / `CodexSidebar` / `ComposerBox`；兼容 SVG 子节点 `Element` 与 `mouseover`/`pointerover`，暂存并还原原生 `title` | **PASS**（`after/04-hover-tooltip.png`，实测悬浮 `"搜索 Ctrl+K"`） |
| **`P01-GAP-05`** | S1 | `I1` `I2` | 导航轨 `探索 (...)` 图钉微交互 | 未固定项静息隐藏，仅 Hover/Focus 显现 | 9 行常驻 9 个灰图钉 | `NavigationRail.tsx` / `NavigationRail.css`：未固定图钉默认 `opacity: 0`，行 Hover/Focus-within 或已固定时显现，统一克制色阶 | **PASS**（`after/06-rail-explore.png`，静息 `opacity=0` → 悬浮 `opacity=1`） |
| **`P01-GAP-06`** | S1 | `I1` | 左下角个人资料菜单 | 绿头像 + 套餐副标题 + `显示宠物 Alt+Win+P` + `个性化` + `设置 Ctrl+,` + `帮助 >` + `退出登录` | 蓝紫头像、无套餐、缺 `个性化` 与 `退出登录` 与快捷键 | `NavigationRail.tsx` / `NavigationRail.css`、`App.tsx`：官绿 `#10a37f` 头像、`formatRailPlanLabel`（`Pro` / `Pro 100` 等）、`<kbd>Alt+Win+P</kbd>`、新增 `个性化` 直达与真实 `退出登录`（`account/logout`） | **PASS**（`after/07-rail-profile.png`，实测显示 `L / lusipad163@gmail.com / Pro 100 / 使用情况 / 显示 Mini Alt+Win+P / 个性化 / 设置 Ctrl+, / 帮助 / 退出登录`） |
| **`P01-GAP-07`** | S1 (`D1`) | `I1` `I6` | 顶部双顶栏与 Windows 沙箱提示收敛 | 单层极简顶部操作区，无霸屏橙色大横幅 | 叠加双顶栏 + 满宽橙色大横幅 | `App.tsx`、`styles.css`：首页折叠多余 `.main-top-navbar` 与重复 `.new-tab-trigger`，Windows 沙箱横幅收敛为居中 `341px` 紧凑胶囊 | **PASS**（`after/01-rest-dark.png`、`j1-home-light.png`，`sandboxWidth=341px`） |
| **`P01-GAP-08`** | S1 | `I1` `I3` | Composer 运行位置 (`本地`) 弹层 | 带 `Work in` 筛选框、极简 `✓`、无重蓝块底 | 无搜索框、重蓝选中背景 | `ComposerBox.tsx`、`styles.css`：新增 `envQuery` 筛选输入、柔和激活触发态与极简 `✓` 行样式 | **PASS**（`after/08-composer-runtime.png`） |
| **`P01-GAP-09`** | S1 | `I1` `I3` | Composer 左下 `+` 富上下文面板 | 与 Composer 等宽（`736px`），紧贴输入框上方，分组展示 `添加`/`技能与插件`/`文件与聊天` | 230px 极简 4 项小菜单 | `ComposerBox.tsx`、`App.tsx`、`styles.css`：升级为等宽 `#composer-plus-menu.composer-plus-rich-panel`，接入文件与文件夹、在项目中工作、目标、计划模式、应用快照、`@电脑`、技能插件与当前仓库文件/最近对话 | **PASS**（`after/09-composer-attach.png`，实测等宽 `736px`） |
| **`P01-GAP-10`** | S2 | `I1` `I2` `I3` | Composer 权限默认态与 `了解更多` | 默认显示 `Approve for me`（`帮我批准 ✓`），右上带 `Learn more` | 初始显示 `自定义`（3 项无勾），缺 `了解更多` | `ComposerBox.tsx`、`App.tsx`：新增 `effectivePermissionMode`（保持内部 `permissionMode` 默认 `"custom"` 合同的同时对外呈现官方 `帮我批准 ✓`）并新增右侧 `了解更多` 外链按钮 | **PASS**（`after/10-composer-permission.png`） |
| **`P01-GAP-11`** | S1 | `I1` `I2` `I3` | Composer 紧凑三栏模型与推理强度弹层 | 打开时触发器变为 `Select effort`；三栏顶部（左 `⚡` / 中 蓝字档名 + `模型 ›` / 右 `↺`）+ 离散圆点滑块（`~97px`） | 150px 高，缺 `⚡` / `↺` / 离散圆点，多两行速度列表 | `ModelSelector.tsx` / `ModelSelector.css`：重构为官方 3 栏紧凑头部 + 5 点离散轨道与蓝边白拇指滑块，打开时触发器形变为 `"选择推理强度"` | **PASS**（`after/11-composer-model.png`，实测高度 `97px`、`dots=5`、`openLabel="选择推理强度"`） |
| **`P01-GAP-12`** | S1 (`D2`) | `I2` `I5` | Composer 语音波形 ↔ 发送箭头形变 | 空输入高对比实心圆钮，打字平滑形变 `↑`，清空回退 | `disabled` 灰暗禁用圆钮 | `ComposerBox.tsx`、`styles.css`：恢复高对比实心可点击语音钮并接入真实 `toggleDictation()`，打字/清空双向形变 | **PASS**（`after/01-rest-dark.png`、`12-composer-typing.png`、`j1-home-light.png`） |
| **`P01-GAP-13`** | S2 | `I2` | 首页 Hero 项目名点状下划线 | `1px dotted` 柔和点状下划线 | 偏粗偏亮、留白略宽 | `styles.css`：调整为 `color-mix 40%` `1px dotted` 紧凑下划线 | **PASS**（`after/01-rest-dark.png`、`j1-home-light.png`） |
| **`P01-GAP-14`** | S2 | `I2` `I5` | 侧栏空态与远程加载反馈 | 离线即刻空态；已登录态如实展示远程列表加载状态 | 无区别或空态残留 | 离线隔离模式即刻收敛至 `暂无聊天`（`j1-home-light.png`）；带真实 `auth.json` 登录态如实显示远端对话拉取状态（不伪造空态） | **PASS（真实语义确认）** |
| **`P01-GAP-15`** | S2 (`D3`) | `I6` | 首次干净启动宠物默认隐藏 | 默认隐藏，由 Profile 或设置随时开启 | 首次启动即弹出宠物 | `src-tauri/src/state.rs`、`src/petPreferences.ts`：默认可见性改为 `"on-demand"`；显式设置 `始终可见` 冷重启仍自动显示（已在 J6 复验） | **PASS**（`after/01-rest-dark.png` `pet=false`，`J6-pets` 冷重启读回 `PASS`） |
| **`P01-GAP-16`** | S2 | `I3` `I4` | 弹层圆角、色阶、焦点与窄窗规范 | 统一 `14px`–`16px` 圆角、鼠标点击无残留焦点框、窄窗零溢出 | 圆角不统一、鼠标点击残留蓝框 | `styles.css`、`NavigationRail.css`、`ModelSelector.css`：统一弹层圆角与 `button:focus:not(:focus-visible) { outline: none; }` | **PASS**（`after/14-narrow-light-960x700.png` 零横向溢出） |

---

## 4. 全量自动化与原生实机验证证据（Step D）

| 验证项 | 命令 | 结果 / 退出码 |
|---|---|---|
| TypeScript + 生产构建 | `npx tsc --noEmit && npm run build` | **PASS**（exit `0`，`2097 modules`） |
| 快捷键回归 | `node scripts/verify-shortcuts.mjs` | **PASS**（exit `0`） |
| 全量 Rust 单元测试 | `cargo test --locked --manifest-path src-tauri/Cargo.toml` | **PASS**（exit `0`，**1,199 passed / 0 failed / 0 ignored**，含新增 `26.1120` 顶层项目与 owner-scoped 根路径单测） |
| 全量前端 Parity 回放 | `node scripts/verify-ui-parity-release.mjs` | **PASS**（exit `0`，**232 / 232 PASS**） |
| **P01 专属实机原生交互套件** | `node scripts/e2e/parity-P01.mjs --exe ... --cdp-port 9236 --copy-auth` | **PASS**（exit `0`，**15 / 15 项全绿**，含第 15 态 `P01-WS-261120` 从 `debug` 目录启动验证零 `debug` 泄漏与切换落盘，`Console Errors: 0`） |
| **全应用原生 E2E 回归（J1–J8）** | `node scripts/e2e/run-native-e2e.mjs --exe ... --cdp-port 9235` | **PASS**（exit `0`，**8 / 8 PASS**，`Console Errors: 0`、`Uncaught Exceptions: 0`、`Stray Procs: 0`；在 `P01-FB-01` 前完成全量 J1–J8，`P01-FB-01` 后由 `parity-P01.mjs` 15 态、全量 Rust 与 232 回放复验） |
| 空白与格式检查 | `git diff --check` | **PASS**（exit `0`） |
| 无 CDP 干净 Debug EXE 还原 | `npx tauri build --debug --no-bundle` | **PASS**（exit `0`，SHA-256 `bb6acd1e2db0e424fb615b0cf88f8ece24a7d00d1097b9ca5a5b167955dff258`） |

---

## 4.1 用户实机反馈定点修复记录（`P01-FB-01`）

- **现象**：用户双击 `...\debug\codex-tauri.exe` 实测时，左侧栏正常显示真实项目（`rocketchatx`、`plcopen` 等），但打开 `plcopen` 下会话后 Composer 仍显示 `debug`（`C:\Users\lus\.cargo-target\codex-desktop-native\debug`），且「切换项目工作区」列表仅含 `debug` 一项。
- **根因**：
  1. 官方 `26.1120` 将 `local-projects` / `project-order` / `selected-project` 置于 `.codex-global-state.json` **顶层**，并将工作区根路径存放在 `electron-owner-value:electron-saved-workspace-roots:<hash>` 与 `electron-owner-value:active-workspace-roots:<hash>`；原 `state.rs` 仅读取旧顶层 `electron-saved-workspace-roots` 与嵌套 `electron-persisted-atom-state`，导致根列表为空并回退到 `std::env::current_dir()`（`...\debug`）。
  2. `App.tsx` 中首页与会话 Composer 均传入原始 `workspaces` 而非合并 `localProjects` / `project/list` 后的统一项目列表；点击会话时 `selectThread` 仅在旧 `workspaces` 中匹配且 `handleSelectWorkspace` 乐观更新在列表缺失该路径时会丢失选中态。
  3. `ComposerBox.tsx` 选中判定使用大小写/斜杠敏感严格相等，且 `.composer-popover-menu` 缺少 `max-height`（17 个项目会撑出视口）。
- **修复与实机复验**：已同步修复 [state.rs](file:///d:/Repos/codex-desktop-native/src-tauri/src/state.rs)、[App.tsx](file:///d:/Repos/codex-desktop-native/src/App.tsx)、[ComposerBox.tsx](file:///d:/Repos/codex-desktop-native/src/components/ComposerBox.tsx)、[styles.css](file:///d:/Repos/codex-desktop-native/src/styles.css)，新增 Rust 回归测试与 `parity-P01.mjs` 第 15 态实机断言（[15-workspace-switcher-261120.png](file:///d:/Repos/codex-desktop-native/.ref/parity/interactive/P01/after/15-workspace-switcher-261120.png)）。

---

## 5. 如实保留的未验边界与已知说明

1. **物理 Windows 中文 IME 组合输入手测**：CDP `Input.insertText` 无法替代真实微软拼音/搜狗输入法候选框；需要用户在原生窗口内亲自敲中文验证 `Enter` 选字不误发送、`Escape` 仅取消组字。
2. **实时语音（Realtime Voice）后端**：空输入实心语音钮按 `D2` 诚实触发本地/API 语音听写 `toggleDictation()`，不伪造官方云端实时语音流。
3. **`parity-P01.mjs` 浅色主题脚本细节**：`parity-P01.mjs` 第 13 步仅切换 `data-theme="light"` 属性以检测 CSS 令牌/窄窗溢出，真实完整浅色外观通过同构建的 `run-native-e2e.mjs`（点击「设置 → 外观 → 浅色」）产出并已目视核验（`.ref/e2e/latest/shots/j1-home-light.png`）。
4. **验收状态**：严格执行 [逐界面交互对齐规则](../../INTERACTIVE-PARITY-STANDARD.md)，**P01 当前标为「待用户验收」**；需由用户实机体验并确认 P01 通过后，方可进行 P01 阶段提交并开启 `P02`（对话工作台与消息流）。
