# 设置「本地环境」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`）。只读读取安装目录 `app.asar` 并计算 SHA-256，结果为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整来源清单、20 个内部资源哈希、20 枚官方 SVG 片段、门控锚点与 148 条 `zh-CN` 词条保存在 [source-manifest.json](../../../.ref/parity/16/local-environments-26.1120/source-manifest.json)。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 项目选择器、引导说明与项目卡片 | `webview/assets/async/754281.947020e8a0.js`（`H`/`eh`/`ej`/`eb`/`ey`）、`aTcy.pU`（`https://developers.openai.com/codex/app/local-environments`）、官方 SVG `EIFV`（16×16 文档）、`ozCc`（16×16 添加）、`yX0s`（16×16 右箭头）、`GCsp`（20×21 折叠箭头）、`settings.localEnvironments.workspaceSelect.*` | [LocalEnvironmentSettings.tsx](../../../src/components/LocalEnvironmentSettings.tsx) 与 [LocalEnvironmentSettings.css](../../../src/components/LocalEnvironmentSettings.css) 对齐副标题与「了解更多」外链、「选择项目」卡片容器、空态卡片、项目快速添加图标按钮（`将环境添加到“{projectName}”`）、项目环境默认展开列表、错误行 `环境待处理` 与可折叠「继承环境（N）」（`来自 {sourceFolderName} · {fileName}`）；保留 `工作树环境` 下拉显式选择与失败未知态（ENV-BUI01、ENV-BUI06、ENV-BUI07） |
| 详情页、脚本预览、环境变量与动作执行 | `webview/assets/async/754281.947020e8a0.js`（`K`/`en`/`el`/`BsEo`/`gTr2`/`UtcH`）、`DBCl`（`CODEX_SOURCE_TREE_PATH`、`CODEX_WORKTREE_PATH`）、`uteA`（16×16 编辑笔）、`zXOI`（16×16 / 20×20 图标族） | 面包屑导航（`环境 > 项目 > 编辑/创建本地环境`）、`选择此环境` / `编辑` 与缺失文件 `此项目尚未配置本地环境` + `创建本地环境`（ENV-BUI08）；设置脚本区提供「变量」弹层展示 `CODEX_SOURCE_TREE_PATH` / `CODEX_WORKTREE_PATH`；平台切换采用分组分段胶囊控件（`默认` / `macOS` / `Linux` / `Windows`），缺失覆盖时提示 `无平台覆盖。使用默认脚本`；动作列表支持多行命令展开/收起及基于保存内容 CAS 的运行（ENV-BUI04、SETTINGS-C02） |
| 结构化编辑器、字段校验、CAS 冲突与脏稿确认 | `webview/assets/async/754281.947020e8a0.js`（`O8dD`、`tNgt`、`lXzT`、`qUPv`）、`gMec`（20×20 删除） | [localEnvironments.ts](../../../src/localEnvironments.ts) 与 [LocalEnvironmentSettings.tsx](../../../src/components/LocalEnvironmentSettings.tsx) 对齐平台脚本占位示例、必填项即时校验（`输入环境名称`、`输入操作名称`、`输入操作命令`）、图标选择菜单（`工具`/`运行`/`调试`/`测试`）、平台分段选择（`所有平台` / `macOS` / `Linux` / `Windows`）；保存使用原始快照 `expectedContent` 执行 CAS 并发保护，冲突保留草稿并提供 `放弃编辑` 重新加载与 `重试保存` / `重试选择`，文件保存成功与选中持久化分开汇报；脏稿拦截弹窗保留「继续编辑」「放弃」「保存并继续」（ENV-BUI02、ENV-BUI03、ENV-BUI05、SETTINGS-C01、SETTINGS-C03） |
| 顶部工具栏「操作」菜单与快速添加动作对话框 | `webview/assets/async/728869.3fb9466725.js`（`rB`/`ri`/`rK`/`rx`/`rv`）、`KLz6`（21×21 更多）、`ukmp`（20×20 添加）、`RpBe`（20×20 设置）、`pyqj`（12×12 默认星标） | [EnvironmentActions.tsx](../../../src/components/EnvironmentActions.tsx) 与 [EnvironmentActions.css](../../../src/components/EnvironmentActions.css) 使用官方向量，空环境态提供「设置本地环境」直达创建视图（ECUI07），异常选中态提供「修复本地环境」深链（ECUI06），「更改环境」子菜单标示默认环境星标；「添加操作」对话框对齐 `379px` 宽、名称/图标组合、「要运行的命令」代码框占位与底部「环境设置」跳转，保存执行 CAS 与读回一致校验后再运行（ECUI01–ECUI07） |
| 条件隐藏与宿主边界条目 | `375130565`（将本地环境合并进 Worktrees 标签页）、`3434000812`（`使用 Codex 设置` 侧栏对话）、`1693539397`（首次引导气泡） | 按本项目独立路由结构保留 `local-environments` 独立设置分区（未开启 `375130565` 合并门控）；`3434000812`「使用 Codex 设置」依赖宿主的附加侧聊会话管道与 `local_environment_configuration` 代理轮次，当前未强开无真实宿主支撑的入口 |

## 检查、原生实测与证据

- **本单元专项、全量构建与 Rust 回归（均退出 0）**：
  - `node scripts/verify-local-environment.mjs`（LE02/LE03/LE04）、`node scripts/verify-local-environments-ui-b.mjs`（ENV-BMODEL、ENV-BUI01–ENV-BUI08）、`node scripts/verify-environment-settings-c.mjs`（SETTINGS-C01–SETTINGS-C03）、`node scripts/verify-environment-actions-c-ui.mjs`（ECUI01–ECUI07）、`node scripts/verify-environment-actions-c-removal.mjs`（ECRM01–ECRM03 + `verify-worktree-removal.mjs`）
  - 关联脚本：`verify-environment-app-c.mjs`、`verify-environment-terminal-c.mjs`、`verify-navigation-continuation.mjs`
  - `@verifier` 联合验收：`npx tsc --noEmit`、`npm run build`、`git diff --check`、33 项专项与联动脚本（`TOTAL_FAILED=0`）、`cargo test --manifest-path src-tauri/Cargo.toml worktree`（64 passed, 0 failed）与 `cargo test --manifest-path src-tauri/Cargo.toml git`（89 passed, 0 failed）全部退出 0。
- **隔离原生 WebView2 实测（`.ref/native-local-journey/settings-4-units-26.1120/native-results.json`）**：
  - CDP 调试构建 SHA-256：`a1aaf84a2211400a24dc0feff49fe10a061cf3e53036820fc0b596cbcc18e30c`（独立 `CODEX_HOME`、`WEBVIEW2_USER_DATA_FOLDER` 与临时 Git 仓库 `iso-repo`）。
  - 视口与主题：四分区 × 四档视口（`1280×860`、`960×740`、`760×700`、`640×580`）× 浅/深主题共 32 组测量均 `docOverflow=false`、`paneOverflow=false`；已目视核对 `03-local-environments-light-1280x860.png`、`07-local-environments-dark-640x580.png`。
  - 真实读写、弹窗与重启读回：变量弹层 Escape 关闭、创建 `Dev Env` 写入 `iso-repo/.codex/environments/environment.toml`、脏稿弹窗「继续编辑」保留草稿与「放弃」不落盘，杀死并重启原生进程后读回 `Dev Env` 与 `当前选择` 一致。
- **干净无调试端口原生构建**：
  - `npx tauri build --debug --no-bundle` 退出 0，`C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `e364f0b1d6f273a67cd9777c2173f578dee10106b6e7ba23033cc1e87535f623`；`Get-Process codex-tauri` 无残留进程。

## 未验边界与验收状态

- **未覆盖的原生交互与视觉配对**：工作台顶部工具栏 `EnvironmentActions` 真实 PTY 执行、物理键盘/中文输入法组合确认，以及同环境官方 `26.1120.6357.0` 窗口逐像素配对截图（`score = null`）。
- **条件功能**：`3434000812`（「使用 Codex 设置」侧栏对话）与 `1693539397`（引导浮层）保留条件门控，待对应侧聊宿主与引导存储就绪后接入。
- **用户验收状态**：**待用户验收**（未执行 `git commit` / `git push`，未运行托管 CI）。
