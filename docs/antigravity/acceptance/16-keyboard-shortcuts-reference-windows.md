# 设置「键盘快捷键」分区的固定版本对照

本机 Microsoft Store 安装包已于实测前由系统更新，本单元固定基线为 Windows Store **`26.1117.4957.0`**（`OpenAI.Codex_26.1117.4957.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1117.41037`，`codexBuildNumber` `29803`），不与此前设置外壳与外观页使用的 `26.1111.2228.0` 快照混写。直接读取安装目录 `app.asar` 并重新计算 SHA-256，结果为 `8a437aad94098770c1bf5fd5385c204e162b62c6d7917f688741d74e05babe90`。完整来源清单、12 个内部资源哈希、4 枚官方 SVG 片段与 97 条 `zh-CN` 词条保存在 `.ref/parity/16/keyboard-shortcuts-26.1117/source-manifest.json`。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 页头与「全部重置为默认值」 | `SettingsView` 在 `keyboard-shortcuts` 分区将标题与重置按钮并排放在同一行，仅当存在自定义绑定或数字目标非 `tabs` 时显示按钮；弹窗标题与说明取自 `settings.keyboardShortcuts.resetAllConfirm.*` | [SettingsView.tsx](../../../src/components/SettingsView.tsx) 将该分区的 `.panel-page-header` 交由 [KeyboardShortcutsSettings.tsx](../../../src/components/KeyboardShortcutsSettings.tsx) 渲染；原生实测 `1280×860` / `640×580` 唯一 `<h1>键盘快捷键</h1>`，未修改时隐藏按钮，定制后点击打开「重置所有键盘快捷键？」确认框并可同时重置 `keybindings.json` 与 `primary-number-shortcut-target` |
| 粘性搜索框与按快捷键搜索 | `webview/assets/async/350206.4b499f0ef1.js`（闪电方块图标 `dhtj`，24×24 viewBox）、`settings.keyboardShortcuts.search.*`、`settings.keyboardShortcuts.keystrokeSearch.*` | 顶部粘性药丸搜索框、清除按钮、Escape 清空与闪电快捷键录入切换；KB01、KB03、KB04 覆盖关键字筛选、`Escape` 逐层清除与快捷键前置捕获过滤 |
| 数字快捷键与冲突提示 | `GeneralPreferenceSelect` 下拉选择、`settings.keyboardShortcuts.numberTarget.*` 与冲突检测提示 `部分数字快捷键已分配给其他操作` | [KeyboardShortcutsSettings.tsx](../../../src/components/KeyboardShortcutsSettings.tsx) 复用 [GeneralPreferenceSelect.tsx](../../../src/components/GeneralPreferenceSelect.tsx)（`Ctrl+ 1‑9 切换标签页` / `Ctrl+ 1-9 选择聊天`），[keyboardPreferences.ts](../../../src/keyboardPreferences.ts) 提供 `hasNumberShortcutConflict`；原生实测切换并重启读回 `config.toml` 后将 `Alt+1` 改配给 `分叉聊天` 时立即显示冲突警告 |
| 分组排序、描述与动作图标 | `sortConfigurableShortcuts`（`thread`→`navigation`→`panels`→`workspace`→`skills`→`configure`→`app` 及优先序与字母序）、`{appName} -> Codex` 插值、`sidebarBoldHintWithShortcut`、官方 SVG `uteA`（编辑）、`vjxO`（清除）、`IDFw`（单行重置） | 使用三枚 16×16 官方矢量（[KeyboardShortcutsSettings.tsx](../../../src/components/KeyboardShortcutsSettings.tsx)）；`切换侧边栏` 含 `Ctrl+B` 时展示加粗提示；Shift 悬停/点击触发追加绑定槽；单行重置先校验 `resolveBindingConflict(..., { customBindingsOnly: true })` 再恢复默认 |
| 冲突重新分配弹层 | 单一可控快捷键可点击进入 `重新分配 {shortcut}` 对话框（含「原命令」「新命令」明细）；固定查找/保留组合键及多条重叠保持原地拦截 | `resolveBindingConflict` 与 `<dialog aria-labelledby="keyboard-reassign-title">`；原生实测 `640×580` 视口边界 `[110..530, 205..375]`，`Escape` 取消零写入 `keybindings.json` 且焦点回到触发按钮，确认后写入并同步原生菜单 |
| 条件隐藏条目 | `settings.keyboardShortcuts.externalBrowserLinkShortcut.*`（依赖应用内浏览器能力开关）与全球语音听写快捷键（依赖系统听写宿主服务） | 本项目无应用内浏览器消费者与系统级全局听写宿主；按官方条件门控与禁止无消费者占位开关约定保持隐藏，留待对应宿主就绪后接入 |

## 检查、原生实测与证据

- **前端、编译与 Rust 单元测试（最近一次源码编辑后均退出 0）**：
  - `node scripts/verify-shortcuts.mjs`
  - `node scripts/verify-keyboard-preferences.mjs`（KB01–KB11 全通过）
  - `node scripts/verify-keyboard-app-routing.mjs`、`node scripts/verify-keyboard-composer.mjs`、`node scripts/verify-keyboard-workbench.mjs`
  - `node scripts/verify-settings-ui-correction.mjs`、`node scripts/verify-settings-nav-icons.mjs`、`node scripts/verify-appearance-mode-preview.mjs`
  - `npx tsc --noEmit`、`npm run build`
  - `cargo test --manifest-path src-tauri/Cargo.toml keybindings`（7/7 通过）
- **隔离原生 WebView2 连续验证（`.ref/native-local-journey/keyboard-shortcuts-reference/`）**：
  - 运行独立 `CODEX_HOME`、`WEBVIEW2_USER_DATA_FOLDER` 与临时隔离 Git 仓库，使用临时调试配置构建的原生 Debug 客户端（SHA-256 `f2f813ccdbbb201eb915680da17a7ed2479242a293cf3058483663a59eb8518a`）完成完整往返与进程重启读回（`native-results.json`）。
  - 视口布局：`1280×860`、`960×740`、`760×700`、`640×580` 四档下文档与右侧设置栏横向溢出均为 `false`（系统默认深色及在「外观」切换显式深色主题四档均为 `false`）。
  - 磁盘往返：`数字快捷键` 切换为 `sidebar` 后 `config.toml` 写入 `[desktop]\nprimary-number-shortcut-target = "sidebar"`；确认将 `Ctrl+K` 重新分配给「分叉聊天」后 `keybindings.json` 写入 `[{"command":"forkThread","key":"Ctrl+K"},{"command":"openCommandMenu","key":"CmdOrCtrl+Shift+P"}]`；改配 `Alt+1` 后 `keybindings.json` 写入 `focusTab1: null` 与 `forkThread: Alt+1`，界面显示数字冲突提示；杀死并重启原生进程后上述状态完整读回；于 `640×580` 下打开 `重置所有键盘快捷键？`（边界 `[110..530, 217.5..362.5]`）并确认「全部重置」后，`keybindings.json` 恢复为 `[]`、`config.toml` 恢复 `primary-number-shortcut-target = "tabs"`、冲突提示与页头重置按钮同时消失。
  - 已目视核对 5 张原生截图：`keyboard-1280x860.png`、`keyboard-640x580.png`、`reassign-dialog-640x580.png`、`reset-dialog-640x580.png`、`keyboard-dark-1280x860.png`。
- **最终无调试端口原生构建与进程清理**：
  - 移除临时调试端口配置后重新执行 `npx tauri build --debug --no-bundle`，生成 `C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe`，SHA-256 为 `2626c4eca36c464db0609a2f247cab5a8ec8bda234cd4c3109453693b4723e98`；`Get-Process codex-tauri` 已确认无残留进程。

## 未验边界与验收状态

- **视觉配对**：缺失同环境同客户区官方窗口运行时配对截图，视觉比较评分 `score = null`，未另行采集显式浅色主题原生截图；目前视觉成立范围为 CSS token、官方矢量、结构对齐及暗色主题四档视口与窄窗弹层无溢出。
- **物理输入**：物理键盘实机手敲与中文输入法组字确认（`isComposing` / `keyCode === 229`）未在实机桌面交互中完成，依赖回归断言与协议测试。
- **平台条件功能**：`externalBrowserLinkShortcut`（应用内浏览器打开外链快捷键）与全局系统语音听写快捷键因缺少对应宿主能力保持隐藏。
- **用户验收状态**：**待用户验收**（未提交推送，未运行托管 CI）。
