# 设置「配置（Agent）」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`）。直接只读读取安装目录 `C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\app.asar` 并计算 SHA-256，结果为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整来源清单、15 个内部资源哈希、3 枚官方向量源码片段与对齐后的 `zh-CN` 词条保存在 [source-manifest.json](../../../.ref/parity/16/agent-settings-26.1120/source-manifest.json)。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 页头与双卡片结构 | `181649.8480631449.js#uTDl`（`eR` / `eL`）、`106668.2134a00b1d.js#BSnr.X.Header`、`111385.fd6068268a.js#ZEx5.t`、`111385#AWNZ.ic`、`settings.agent.configuration.scope.sectionTitle`（`智能体配置`）、`settings.agent.agentDefaults.sectionTitle`（`智能体默认设置`），双分区 `mb-8`（32px）间距 | [SettingsView.tsx](../../../src/components/SettingsView.tsx) 渲染 `<h1>配置</h1>` 及副标题「配置新聊天的权限、网页访问和智能体回复 了解更多」；[AgentSettings.tsx](../../../src/components/AgentSettings.tsx) 复用 [SettingsGeneralRows.css](../../../src/components/SettingsGeneralRows.css)（`.settings-general-group` / `.settings-general-card` / `.settings-general-row`）与 [AgentSettings.css](../../../src/components/AgentSettings.css) 渲染「智能体配置」与「智能体默认设置」双卡片结构 |
| 智能体配置卡（配置范围 + 配置文件打开） | `181649#eL`（`scope` 分组菜单：`项目配置` / `全局配置` + 分隔线 + 文件路径 tooltip；`openConfigToml`：`配置文件` + `打开` 次级按钮；`managed` 无文件时显示 `此配置没有可打开的文件`） | [AgentSettings.tsx](../../../src/components/AgentSettings.tsx) 渲染「配置范围」分组菜单（`项目配置` / separator / `全局配置`）与「配置文件」行及「打开」按钮（`id="agent-open-config"`），`managed` 无文件时副文案切换为「此配置没有可打开的文件」并禁用按钮；`agentConfiguration.ts` 通过 `agent_configuration_open` 打开对应层级 `config.toml` |
| 下拉菜单、官方向量与开关样式 | `107421.4f790b3047.js#QyE3.vg`（outline 轮廓触发按钮）、`366996.9782070574.js`（`panelWide` `360px`、`F0xz` `32×20` 开关与蓝轨）、`972521.6cec9fea8c.js`（`ClXH` 16×16 勾选、`JpYk` 16×16 锁图标）、`136096.945ae8d7dd.js`（`ZYH5` 20×20 警示图标） | [AgentSettings.tsx](../../../src/components/AgentSettings.tsx) 复用 [GeneralPreferenceSelect.css](../../../src/components/GeneralPreferenceSelect.css) 与 [GeneralPreferenceSelect.tsx](../../../src/components/GeneralPreferenceSelect.tsx) 的 Portal 定位、边缘翻转、`Resize`/`Scroll` 重定位、失焦关闭、IME（`isComposing` / `keyCode === 229`）防护、`Escape` 回焦与 `Tab` 原生遍历规范；`ConfigurationMenu` 使用 `ClXH` 勾选图标，锁定行使用 `JpYk` 锁图标，`disabledReason` 警告横幅使用 `ZYH5` 图标，网络访问开关按 `F0xz` `32×20` + `--accent-blue` 对齐 |
| 6 个默认配置字段与 `zh-CN` 词条 | `905476.2fc02d3acb.js#xASy`、`181649#AjxG`、`49792.d8d33ace73.js#mdqK` 与 `zh-CN` 词条：`批准策略`（`按请求` / `从不请求审批` 含描述；旧值 `失败时` / `不受信任` 只读展示）、`沙盒设置`（`只读` / `工作空间写入` / `完整访问权限`）、`允许网络访问`（仅 `workspace-write` 显示）、`网页搜索`（`禁用` / `缓存` / `索引`≥`0.142.0-alpha.6` / `实时`）、`输出详细程度`（`模型默认` / `低` / `中` / `高`）、`推理摘要`（`自动` / `简洁` / `详细` / `无`） | [agentConfiguration.ts](../../../src/agentConfiguration.ts) 与 [AgentSettings.tsx](../../../src/components/AgentSettings.tsx) 修正遗留值 `untrusted` 译文为官方「不受信任」、补全 `approval_policy` 选项描述、按字段对齐受限提示（`批准策略受此次安装的限制。` / `沙盒模式受此次安装的限制。` / `此安装已限制网页搜索`），并将 `enterpriseManaged` 与 `approval_policy.approvalPolicy` 纳入策略锁定识别；`sandbox_mode` 选项在官方 `26.1120` `xASy` 中仍为硬编码英文描述，中文界面保持纯中文选项名称避免中英混杂 |
| 作用域继承、只读锁定、CAS 与错误恢复 | `mdqK` 层继承解析、项目配置注释保留与 CAS 冲突保护、失败不乐观切换、跨窗口同步、卸载/切换防护 | [agentConfiguration.ts](../../../src/agentConfiguration.ts) 与 `src-tauri/src/agent_configuration.rs` 构成闭环：提交前校验读写锁与可选项、携带 `expectedVersion` / `expectedContents`、写后回读核验、失败保留原值并在行内 `role="alert"` 展示错误、加载失败支持「重新加载」、`disabledReason` 仅在默认设置卡顶部横幅展示一次（不再每行重复） |
| 条件门控与边界保留 | `181649#eX`（Work/Cloud 模式下才出现模型/推理档/速度标签页）、`181649#eV`（门控 `4226282475` + `zEV5` 自定义权限开关）、`181649#ez`（`primaryRuntime` 工作空间工具）、`181649#eA`（实验性功能） | 本地模式按官方 `!v && !k` 分支不渲染 Work/Cloud 模型与速度页签；本仓库无 `codex-custom-permissions-preference` 与 `primaryRuntime` 宿主消费者，按规则保留门控隐藏（绝不摆假开关）；`ExperimentalFeatures` 在本仓库位于「常规」分区 |

## 检查、自验与证据

- **前端单测与静态检查（最近一次源码编辑后均退出 0）**：
  - `node scripts/verify-agent-settings.mjs`（`AS-B01/B02`、`AS-B03/B04`、`AS-B05`、`AS-B06` 全部通过）
  - `node scripts/verify-agent-configuration-b.mjs`（`AC-B01/B02/B03`、`AS03/AS04`、scope return、`AS05/AS06` 全部通过）
  - `node scripts/verify-agent-execution-b.mjs`（`AG-B06/B07`、`RA01-RA14`、worktree/project/account 隔离全部通过）
  - `node scripts/verify-settings-partitions.mjs`、`node scripts/verify-settings-ui-correction.mjs`
  - `npx tsc --noEmit`、`git diff --check`
- **构建、Rust 回归与隔离原生 WebView2 实测（`@verifier` 第 2 轮统一出证，全部退出 `0`）**：
  - 统一复核 `npx tsc --noEmit`、`npm run build`、含本分区 `verify-agent-settings` / `verify-agent-configuration-b` / `verify-agent-execution-b` 在内的 23 项前端/共享脚本全部退出 `0`；`cargo test --manifest-path src-tauri/Cargo.toml` 过滤回归通过（`agent_configuration` 6 passed、`mcp` 6 passed、`review` 31 passed、`memory` 11 passed、`hooks` 0 个匹配单测）；`git diff --check` 退出 `0`。
  - 隔离原生 WebView2/CDP 实测（`.ref/native-local-journey/settings-5-units-round2-26.1120`）：5 区 × 4 档视口（`1280×860`、`960×740`、`760×700`、`640×580`）× 浅/深主题共 40 组 `docOverflow=false`、`paneOverflow=false`（`anyOverflow=false`），目视检查 `r2-01-agent-light-1280x860.png`、`r2-06-agent-dark-640x580.png` 等截图正常；实机切换 `sandbox_mode="workspace-write"`、显示并开启 `network_access=true`、`model_verbosity="medium"`，真实落盘 `config.toml` 且冷重启读回一致。
  - 干净 Debug 构建：不带 `--config` 执行 `npx tauri build --debug --no-bundle` 退出 `0`（无残留 `codex-tauri` 进程），产物 `C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `ed60bae12f37da4194f0ec57d856cc208c4572cef12066150c00485d1b9b8a87`。

## 未验边界与验收状态

- **未纳入 UI 的官方条件项**：Work/Cloud 切换页签（模型/推理档/速度）、`显示自定义权限选项`（缺少作曲器消费者）、`工作空间工具`（缺少 `primaryRuntime` 捆绑运行时管理器）与独立 `v.U` TOML 诊断卡（由保存/加载错误与 `disabledReason` 承载）。
- **沙盒选项描述差异**：官方 `26.1120.6357.0` `xASy` 中 3 条 `sandbox_mode` 选项描述未进 `zh-CN` 词库（为英文硬编码），本实现保留纯中文选项标签。
- **配置层与远端/视觉未验边界**：隔离沙箱仅预置并实测 `用户配置` 层写入，`项目配置` 层文件覆盖与 `管理员配置` 只读锁定策略仅通过前端回归脚本验证，未在原生窗中构造企业 MDM 或项目 `.codex/config.toml` 实测；同环境官方运行态逐像素配对截图（`score = null`）及物理键盘/中文 IME 实机输入仍待验收。
- **用户验收状态**：**待用户验收**（未提交推送）。
