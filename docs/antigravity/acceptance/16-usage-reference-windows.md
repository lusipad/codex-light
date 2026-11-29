# 设置「使用情况和计费」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`，`codexBuildFlavor` `prod`）。直接读取安装目录 `app.asar` 并计算整包 SHA-256，结果为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整来源清单、19 个内部资源哈希与文件大小、2 枚官方 SVG 片段、CSS token 与 506 条 `zh-CN` 词条保存在 [source-manifest.json](../../../.ref/parity/16/usage-26.1120/source-manifest.json)。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 分区入口、标题、概览与刷新 | `163341.a0e14d03d9.js`（`usage` 路由 -> `TMLa.UsageSettingsPage`）、`256522.7ccb9aec06.js` `sw` -> `jxU8.P`（`settings.section.usage`「使用情况和计费」、`settings.usage.overview.help`「跟踪你的使用情况并查看限额」、个人单页 `compact` 密度 `gap-5.5` = `22px`） | [SettingsView.tsx](../../../src/components/SettingsView.tsx) 渲染 `<h1>使用情况和计费</h1>` 并挂载 [UsageSettings.tsx](../../../src/components/UsageSettings.tsx)；顶部工具行渲染 `跟踪你的使用情况并查看限额` 与 `28px` / `10px` 圆角「刷新」按钮，容器 `max-width: 768px`、`gap: 22px` |
| 统一用量统计提示卡 | `256522.7ccb9aec06.js` `TMLa` -> `sf`（门控 `rateLimitStatus?.show_unified_usage_in_settings === true`）、`gauge-light-24` SVG（24×24）、`settings.usage.unifiedMeter.notice.*` 与 `Yy67.yC` 帮助链接 | [accountUsage.ts](../../../src/accountUsage.ts) 从 `wham_usage` 透传 `show_unified_usage_in_settings === true` 至 `unifiedMeter`；为 `true` 时在 [UsageSettings.tsx](../../../src/components/UsageSettings.tsx) 顶部渲染官方 `gauge-light-24` 圆角卡片与「了解更多」链接（Tauri 下经 `review_link_open` 打开并捕获错误，不阻塞页面）；为 `false` 或未获取时不展示 |
| 「当前套餐」卡片与档位映射 | `256522.7ccb9aec06.js` `TMLa` -> `G`（`settings.usage.plan.title`「当前套餐」、`ZEx5.t` 圆角卡片、`settings.usage.plan.free/go/plus/pro.numberedTiers`） | [UsageSettings.tsx](../../../src/components/UsageSettings.tsx) `formatPlanLabel` 按官方词条映射 `free`（「ChatGPT 免费版」）、`go`（「ChatGPT Go」）、`plus`（「ChatGPT Plus」）、`prolite`（「ChatGPT Pro 100」）、`pro`（「ChatGPT Pro 200」）、`promax`（「ChatGPT Pro 500」），其它返回原串或「暂不可用」；不含无后台支持的「查看套餐」及订阅取消链路 |
| 「套餐限额」、Spark 与进度条/重置时间 | `256522.7ccb9aec06.js` `TMLa` -> `tv` / `so` / `su` / `tk` / `t_` / `ta`、`hQzs.mO`、`iH1J.m`（按分钟升序排序、`settings.usage.personalLimits.*`、`settings.usage.limits.spark.title`、`h-1.5` 6px 轨道与 `remaining <= 10` 橙色警示填充、`ta` 相对倒计时与 `Intl.DateTimeFormat` `title` 悬浮提示） | [accountUsage.ts](../../../src/accountUsage.ts) 保留全部分组并默认呈现核心与 `GPT-5.3-Codex-Spark`，按分钟升序排序并保持缺失百分比 `remaining = null`；[UsageSettings.tsx](../../../src/components/UsageSettings.tsx) 使用官方分组标题/共享说明、`formatResetAt` 相对重置文案与 `title` 完整时间、6px 圆角进度条及 `<= 10%` `.usage-limit-low` 警示色；未知百分比不绘制进度条并明确显示「暂不可用」 |
| 「额度」卡片与只读余额格式 | `958365.095f4f8bcc.js` `xJwB.CK` -> `e6`（`settings.usage.credit.balance.title`「额度」、`readOnly.description`「你的剩余额度」、`credit.remaining.unlimited`「无限额度」、`credit.remaining.count`「剩余额度：#」、`credit.remaining.unavailable`「剩余额度不可用」、`credit.balance.current`「当前余额」） | [UsageSettings.tsx](../../../src/components/UsageSettings.tsx) 仅在 `data.credits !== null` 时渲染只读「额度」卡片，保留 `wham_usage` 原始精确数字字符串（不除以 `1e6` 或猜测进位，确保如 `0.012345` 与 `0` 的真值可见），区分 `无限额度`、`剩余额度：{balance}`、`无可用额度` 与 `剩余额度不可用` |
| 加载、错误重试、未登录与来源降级 | `256522.7ccb9aec06.js` `sp` / `odCE.j` / `RNul.y`（`FyDI` 24×24 旋转 SVG、`settings.usage.load.loading/error`、`common.retry`）与 `accountUsage.ts` 身份/取消/回退隔离 | 加载态渲染官方旋转 SVG +「正在加载使用情况设置…」；`error` 状态在卡片内呈现 `role="alert"` 与「重试」按钮；未登录仅提示「请先登录以查看使用情况。」且零请求受保护接口；非 ChatGPT 登录明确提示不支持；`wham_usage` 不可用时显式降级至 `account/rateLimits/read` 并保留来源提示；`AC08-U01`–`U06` 覆盖通知失效旧 GET、账号切换/断连/卸载拦截晚到结果 |
| 门控隐藏项（不摆假开关、不自动付费） | 官方 `analytics` / `consumer-view` / `usage-code-review` 标签、`tV/tK` 用量柱状图（`plan_limit_balance_history`）、`e2/eJ/th` 重置额度/助手使用重置开关/「购买即时重置」（`rate-limit-reset-credits`）、`A.zw` 月费报价/升级链接、`xJwB.be` 购买额度与自动充值、`eR` ChatGPT 已连接应用限额（`chatpass`）、`sn` 企业工作空间限额与申请表单 | 宿主 [chatgpt_service.rs](../../../src-tauri/src/chatgpt_service.rs) 仅提供只读 `ServiceOperation::WhamUsage`（`/backend-api/wham/usage`）且无上述消费/写/结账端点；依据禁止无消费者假开关与禁止自动付费原则，上述分支保持门控隐藏，不渲染占位按钮、占位开关或伪造历史图表 |

## 检查与证据（最近一次源码编辑后）

- **前端专项、设置壳联动回归、TypeScript 类型检查与空白检查（均退出 0）**：
  - `node scripts/verify-account-usage-b.mjs` -> 0（`AC08-U01`–`U06` 全通过）
  - `node scripts/verify-account-snapshot.mjs` -> 0
  - `node scripts/verify-settings-ui-correction.mjs` -> 0
  - `node scripts/verify-settings-partitions.mjs` -> 0
  - `npx tsc --noEmit` -> 0
  - `git diff --check` -> 0
- **统一构建、Rust 回归与隔离原生 WebView2 实测（`@verifier` 第 3 轮统一审查与出证，全部退出 0）**：
  - 全量验证：`npx tsc --noEmit` -> 0；`npm run build` -> 0；第 3 轮 35 项前端/共享脚本全部退出 0；Rust 过滤回归（`pet` 4 passed、`wham_usage_` 6 passed、`storage_usage` 4 passed、`chatgpt_service` 621 passed、`archive` 53 passed）全部退出 0；`git diff --check` -> 0。
  - 隔离原生 WebView2/CDP（`.ref/native-local-journey/settings-8-units-round3-26.1120`）：8 分区 × 4 档视口（`1280×860` / `960×740` / `760×700` / `640×580`）× 浅/深主题共 64 组实测 `docOverflow=false`、`paneOverflow=false`；未登录态 S14 显示「请先登录以查看使用情况。」且 `progressCount=0`（无假限额条或报错泄漏）；已目视核对代表截图 `r3-08-usage-light-1280x860.png`、`r3-16-usage-dark-640x580.png`。
  - 最终干净无调试端口原生构建（`npx tauri build --debug --no-bundle`）：退出 0，`C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `855970380b9a849346f0216d702a07003937dcd0aa3ba1b73c4c37e669302d37`；`Get-Process codex-tauri` 确认 `0` 残留进程。

## 未验边界与验收状态

- **运行环境与真实远端未验项**：隔离原生环境未登录真实 ChatGPT 账号，`/backend-api/wham/usage` 真实限额与额度卡仅由 `verify-account-usage-b.mjs` 与 Rust `wham_usage_` 回归覆盖，未在已登录真机中实测；物理键盘与中文输入法实机输入未测。
- **视觉配对**：缺失同环境同客户区官方 `26.1120.6357.0` 窗口运行时配对截图，视觉比较评分 `score = null`。
- **宿主边界项**：`analytics` / `consumer-view` / `usage-code-review` 标签、`plan_limit_balance_history` 历史柱状图、`rate-limit-reset-credits` 重置额度/助手重置开关/购买即时重置、套餐定价/升级、购买额度/自动充值/赠送额度、`chatpass` 应用限额与企业工作空间月度限额因缺少对应宿主 `ServiceOperation` 与结账消费者继续按门控隐藏。
- **用户验收状态**：**待用户验收**（未提交推送，未运行托管 CI）。
