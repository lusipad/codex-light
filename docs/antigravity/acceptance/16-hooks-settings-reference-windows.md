# 设置「钩子（Hooks）」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`），直接只读读取安装目录 `app.asar` 并计算整包 SHA-256 为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整来源清单、14 个内部资源 SHA-256、13 枚官方 SVG 片段、样式规格与 102 条 `zh-CN` 词条保存在 [source-manifest.json](../../../.ref/parity/16/hooks-settings-26.1120/source-manifest.json)。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 页头说明与图标刷新按钮 | `webview/assets/async/136096.945ae8d7dd.js#VwOf`（`settings.hooks.subtitle` + `https://developers.openai.com/codex/hooks`；`RVZl` 16×16 刷新按钮 `settings.hooks.refresh`，刷新成功后提示 `settings.hooks.refresh.success`） | [SettingsView.tsx](../../../src/components/SettingsView.tsx) 渲染 `<h1>钩子</h1>`，[HooksSettings.tsx](../../../src/components/HooksSettings.tsx) 渲染官方说明链接与 `aria-label="重新加载钩子"` 图标按钮；显式刷新成功后显示「钩子已刷新」，无项目根目录时禁用刷新且不回退到全局会话查询 |
| 来源分组、排序与去重卡片 | `136096.945ae8d7dd.js#vNmV,FetT`（`来自配置`、`来自插件`、`来自项目配置文件`、`其他来源`；`plugin`→`user`→`admin`→`project`→`sessionFlags`→`unknown`；`key` 首项保留去重、诊断隔离与 `mergeHookRoots`） | [hooksSettingsModel.ts](../../../src/hooksSettingsModel.ts) 与 [HooksSettings.tsx](../../../src/components/HooksSettings.tsx) 使用单一 `16px` 圆角分组卡片与内嵌分隔线，按来源嵌入 5 枚官方矢量（`RpBe`、`LKmH`、`s5dU`、`utFO`、`mggv`），仅展示属于当前注册工作区根列表的项目来源 |
| 加载、空态、错误态与需要注意摘要 | `136096.945ae8d7dd.js#VwOf`（`正在加载钩子…`、`未找到钩子` / `已配置的钩子将显示在此处`、`无法加载钩子`；`NhqU` 16×16 注意图标 + `{issueCount} 个问题 · {needsReview} 项待审核`，`<480px` 隐藏文字仅留图标） | [HooksSettings.tsx](../../../src/components/HooksSettings.tsx) 与 [HooksSettings.css](../../../src/components/HooksSettings.css) 对齐卡片空态/错误态与 `30rem` 断点；初始加载失败可见且支持重试并清除旧错误 |
| 来源抽屉、安全横幅与加载问题 | `136096.945ae8d7dd.js#ee,er,el`（`680px` 弹窗、`所有项目` / 项目根路径副标题、`ZYH5` 20×20 警告图标、`Hook 在沙盒外运行，可能存在安全风险` + `全部信任`、可折叠 `此源有 N 个钩子加载问题`） | [HooksSettings.tsx](../../../src/components/HooksSettings.tsx) 使用 `<dialog aria-labelledby="hooks-source-title">`，支持 Escape / 遮罩关闭并恢复焦点到原来源行；仅含警告/错误的诊断来源也可打开检查且不渲染「全部信任」 |
| 事件分组、行内信任按钮、开关与详情 | `136096.945ae8d7dd.js#EABa,l2Mm`（14 种生命周期事件及官方 `zh-CN` 说明；未审阅行直接暴露 `gSn1` + `信任` 按钮与 `新钩子`/`钩子自上次标记为可信后已更改` 提示；`qWpD` 打开配置文件；32×20 开关 `focusableWhenDisabled`） | [HooksSettings.tsx](../../../src/components/HooksSettings.tsx) 对齐 14 种官方事件词条（含 `PreModelRequest` / `PostModelRequest` / `会话结束`），在折叠行操作区直接提供单条 `信任` 按钮并保留受管/未信任开关的键盘焦点可达与禁用态提示；详情区展示 `Hook 类型`、`处理程序`/`命令`/`MCP 服务器`+`工具`、`匹配器`、`超时` 且不泄露原始提示词 |
| 真实协议读取、CAS 写入与失败锁定 | `49792.d8d33ace73.js#oiUH`（`hooks/list` + `config/batchWrite` 写入 `hooks.state.${JSON.stringify(key)}.enabled` / `.trusted_hash`，检测 `okOverridden`） | [hooksClient.ts](../../../src/hooksClient.ts) 与 [hookState.ts](../../../src/hookState.ts) 在写入前校验未受管、哈希/来源/键一致、信任前置与活动非 profile 用户层版本（CAS），写后重读 `hooks/list` 验证生效结果，失败或 `okOverridden` 不显示「已保存」并保留真实开关状态 |
| 条件门控与非本分区表面 | 官方 `VwOf` 在远程主机（`isRemoteHost`）隐藏打开配置文件按钮；`HookStatsDialogContent`（`959760`）与 `HookReviewDialog`（`154206`）归属对话消息与输入框表面 | 本项目仅支持本地 Windows 路径打开（`open_path_external` 对本地绝对路径生效），不伪造远程主机切换器；输入框审核弹窗与消息统计弹窗不在 S19 设置分区范围内 |

## 检查与已知边界

- **脚本与检查（最近一次源码编辑后执行结果）**：
  - `node scripts/verify-hook-state.mjs`（退出码 `0`：HK01–HK04 与 `SettingsView.tsx` 真实挂载回归）
  - `node scripts/verify-hooks-settings-b.mjs`（退出码 `0`：HB01/HB02/HB04/HB06/HB07 来源归属、去重、顺序、CAS 与异步边界隔离）
  - `node scripts/verify-hooks-settings-b-ui.mjs`（退出码 `0`：HB-UI01–HB-UI07 含行内单条信任、`全部信任`、焦点返回、跨上下文隔离、诊断源与失败锁定）
  - `node scripts/verify-settings-ui-correction.mjs`、`node scripts/verify-settings-partitions.mjs`（退出码 `0`）
  - `git diff --check`（无空白/冲突标记错误）
  - `npx tsc --noEmit`、`git diff --check`（`@verifier` 在 5 个分区汇总后统一复核全库均退出 `0`）
- **构建、Rust 回归与隔离原生 WebView2 实测（`@verifier` 第 2 轮统一出证，全部退出 `0`）**：
  - 统一复核 `npx tsc --noEmit`、`npm run build`、含本分区 `verify-hook-state` / `verify-hooks-settings-b` / `verify-hooks-settings-b-ui` 在内的 23 项前端/共享脚本全部退出 `0`；`cargo test --manifest-path src-tauri/Cargo.toml` 过滤回归通过（`agent_configuration` 6 passed、`mcp` 6 passed、`review` 31 passed、`memory` 11 passed，`hooks` 为 0 个匹配单测）；`git diff --check` 退出 `0`。（历史设置动作实测记录见 [16-settings-native-coverage.md](./16-settings-native-coverage.md) 中的 `SA-03`）。
  - 隔离原生 WebView2/CDP 实测（`.ref/native-local-journey/settings-5-units-round2-26.1120`）：5 区 × 4 档视口（`1280×860`、`960×740`、`760×700`、`640×580`）× 浅/深主题共 40 组 `docOverflow=false`、`paneOverflow=false`（`anyOverflow=false`），目视检查 `r2-03-hooks-light-1280x860.png`、`r2-08-hooks-dark-640x580.png` 等截图正常；隔离 `codex-home/hooks.json` 真实检出 `用户配置 1 个钩子 1 项待审核`，抽屉内完成信任与启用并写入 `config.toml` 的 `hooks.state.*.trusted_hash`，`Escape` 关闭抽屉，冷重启后显示 `用户配置 1 个钩子`。
  - 干净 Debug 构建：不带 `--config` 执行 `npx tauri build --debug --no-bundle` 退出 `0`（无残留 `codex-tauri` 进程），产物 `C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `ed60bae12f37da4194f0ec57d856cc208c4572cef12066150c00485d1b9b8a87`。
- **未验边界与验收状态**：
  - 缺少同环境同客户区官方 `26.1120.6357.0` 窗口配对截图与像素 diff（`score = null`）；`cargo test` 中尚无独立 `hooks` 匹配单测；实际 hook 命令在会话运行期的触发执行及 `hookStats` / `HookReviewDialog` 表面不在本分区范围内。
  - **用户验收状态**：**待用户验收**（未提交推送，未运行托管 CI）。
