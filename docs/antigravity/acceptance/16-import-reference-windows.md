# 设置「导入」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`）。直接只读读取安装目录 `C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\app.asar` 并计算 SHA-256，结果为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整来源清单、14 个内部资源哈希、官方向量源码片段与对齐后的 `zh-CN` 词条保存在 [source-manifest.json](../../../.ref/parity/16/import-26.1120/source-manifest.json)。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 页头与页内概览 | `163341.a0e14d03d9.js`（`import -> KQ17.ImportSettings`）、`234284.8181e77932.js#KQ17#ez`、`settings.section.import.v2`（`导入`）、`settings.import.subtitle.v2`（`将其他 AI 应用的设置、项目和聊天导入 {appName}`） | [SettingsView.tsx](../../../src/components/SettingsView.tsx) 渲染 `<h1>导入</h1>`；[ImportSettings.tsx](../../../src/components/ImportSettings.tsx) 顶部渲染官方中文概览「将其他 AI 应用的设置、项目和聊天导入 Codex」，并复用 [SettingsGeneralRows.css](../../../src/components/SettingsGeneralRows.css) 与 [ImportSettings.css](../../../src/components/ImportSettings.css) 组织卡片与分割行 |
| 来源检测卡、状态行与条件门控 | `234284#KQ17#Z`、`51014.61e80b6e35.js#RIh2,rxTW`、`905476.2fc02d3acb.js#J2FN`：检测中（`正在检查导入项` / `正在查找兼容的设置、项目和最近聊天`）、导入中（`正在导入`）、错误重试（`重试`）、空态（`未找到可导入的设置` / `再次检查`）；`280944#XJZz`（Claude Code 40×40 橙底角标）、`280944#wqb0`（Cursor 40×40）、`979387#FyDI`（加载旋转指示）、`994130#g1IH`（空态导入图标）、`234284#v8Bs` / `ZYH5`（错误与警示图标） | [ImportSettings.tsx](../../../src/components/ImportSettings.tsx) 对齐全部检测/导入/错误/不确定结果/空态卡片与官方矢量，按 `Claude Code` 与 `Cursor` 分组展示来源与「全选 / 取消全选」，保留 `externalAgentConfig/detect` 前置重检、取消确认/取消选择零写入、`uncertain` 防重提保护；`Claude Cowork`（`tfMT`，门控 `3203613120`）与「自动同步」（`234284#eF`，门控 `2108304519` + `jBHQ`）因缺少对应调度/适配消费者保持隐藏 |
| 类别中文译名与导入历史 | `115648.f7207061bc.js#zsK1`（`AGENTS_MD -> 说明`、`CONFIG -> 设置`、`SKILLS -> 技能`、`PLUGINS -> 插件`、`SUBAGENTS -> 智能体`、`HOOKS -> 钩子`、`COMMANDS -> 命令`、`SESSIONS -> 会话`、`MCP_SERVER_CONFIG -> MCP 服务器`、`MEMORY -> 记忆`）、`234284#KQ17#eJ`（`导入历史` / `已从 {provider} 导入` / `已导入 {importedCount} 项` / `ClXH` 勾选图标 / `v8Bs` 失败图标） | [externalImport.ts](../../../src/externalImport.ts) 新增 `IMPORT_ITEM_TYPE_LABELS` 与 `formatImportItemType`；[ImportSettings.tsx](../../../src/components/ImportSettings.tsx) 在勾选条目与「导入历史」卡片中展示对应官方中文类别与真实 `readback` 核验结果（文件字节、目录存在性、会话 `thread/read`）；`需要处理`（`234284#eV`）跨路由向导仍归口对应「插件 / 连接 / 钩子」分区 |

## 检查、自验与证据

- **前端单测、静态检查与格式化（最近一次源码编辑后均退出 `0`）**：
  - `node scripts/verify-external-import.mjs`（IM01–IM07 安全边界 + 26.1120 分组/译名/空态/重试/历史/无假自动同步回归全通过）
  - `node scripts/verify-settings-ui-correction.mjs`、`node scripts/verify-settings-partitions.mjs`
  - `npx tsc --noEmit`、`git diff --check`
- **构建与隔离原生 WebView2 实测（`@verifier` 第 3 轮统一审查与出证，全部退出 `0`）**：
  - 全量验证：`npx tsc --noEmit` -> 0；`npm run build` -> 0；第 3 轮 35 项前端/共享脚本全部退出 0；Rust 过滤回归（`pet` 4 passed、`wham_usage_` 6 passed、`storage_usage` 4 passed、`chatgpt_service` 621 passed、`archive` 53 passed）全部退出 0；`git diff --check` -> 0。
  - 隔离原生 WebView2/CDP（`.ref/native-local-journey/settings-8-units-round3-26.1120`）：8 分区 × 4 档视口（`1280×860` / `960×740` / `760×700` / `640×580`）× 浅/深主题共 64 组实测 `docOverflow=false`、`paneOverflow=false`；在 S03 导入页对隔离 `iso-repo/.claude/CLAUDE.md` 真实检出 5 项候选，勾选后点击「取消选择」清空且零写入，无假「自动同步」；已目视核对代表截图 `r3-01-import-light-1280x860.png`、`r3-09-import-dark-640x580.png`。
  - 最终干净无调试端口原生构建（`npx tauri build --debug --no-bundle`）：退出 0，`C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `855970380b9a849346f0216d702a07003937dcd0aa3ba1b73c4c37e669302d37`；`Get-Process codex-tauri` 确认 `0` 残留进程。

## 未验边界与验收状态

- **未纳入 UI 的官方条件与跨路由项**：`自动同步`（`2108304519` + `jBHQ`）、`Claude Cowork`（`3203613120`）、`需要处理` 跨路由向导（`234284#eV`）及持久化历史查询接口（当前仅展示本次会话 `useExternalImports` 真实产生的 `reports`）。
- **协议与原生交互边界**：本轮隔离原生实测仅验证检测与取消选择零写入，真实 `externalAgentConfig/import` 落盘、导入历史卡片渲染、物理键盘/中文 IME 与同环境官方运行时配对截图（`score = null`）仍待后续实测补齐。
- **用户验收状态**：**待用户验收**（未提交推送，未运行托管 CI）。
