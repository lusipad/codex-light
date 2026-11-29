# 设置「账户」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`，`codexBuildFlavor` `prod`）。直接只读读取安装目录 `C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\app.asar` 并计算整包 SHA-256，结果为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整来源清单、14 个内部资源哈希与文件大小、5 枚官方 SVG 片段、CSS token 与 118 条 `zh-CN` 词条保存在 [source-manifest.json](../../../.ref/parity/16/account-26.1120/source-manifest.json)。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 路由、页头与副标题 | `163341.a0e14d03d9.js#n74t(account)`、`886197.c743fd93b0.js#/settings/account`、`856083.eaf316892c.js#HmYV(t_)`、`settings.nav.account` / `settings.section.account`（`账户`）、`settings.overview.account`（`查看你的账户详情`） | [SettingsView.tsx](../../../src/components/SettingsView.tsx) 渲染 `<h1>账户</h1>` 与 [AccountSettings.tsx](../../../src/components/AccountSettings.tsx)；[AccountSettings.tsx](../../../src/components/AccountSettings.tsx) 展示副标题 `查看你的账户详情`、加载态（`972521#uri8` 旋转矢量 + `正在加载…`）与错误横幅（`972521#tUzc` 警告三角矢量） |
| 详细信息卡片与套餐行 | `856083#t_`、`905476.2fc02d3acb.js#Y1BI(iE)`、`111385.fd6068268a.js#ZEx5.t`（`16px` 圆角卡片）与 `AWNZ.ic`（`12px 16px` 行与底部分隔线）、`settings.chatGpt.account.{detailsHeading,name,username,email,plan}`、`settings.account.plan.help`（`你当前工作空间的套餐`） | [AccountSettings.tsx](../../../src/components/AccountSettings.tsx) 与 [AccountSettings.css](../../../src/components/AccountSettings.css) 渲染 `详细信息` 小节标题与 `16px` 圆角卡片，内含 [AccountDetails.tsx](../../../src/components/AccountDetails.tsx)（`姓名` / `用户名` / `电子邮箱` / `重新读取`）、`套餐` 行（直接读回 `account.planType`，无数据时显示 `未取得`，不伪造套餐名）与 `账户状态` 行；窄卡片容器（`@container <= 360px`）自动纵排 |
| 姓名与用户名编辑、草稿守卫与跨窗隔离 | `856083#ey,em,tm`、`975700.6f48a29b29.js#a7yb(UsernameDialog)`、`profile.usernameHelper` / `profile.usernameAvailability.*` / `profile.usernameUpdateError` | [accountDetails.ts](../../../src/accountDetails.ts) 与 [accountProfile.ts](../../../src/accountProfile.ts) 保持真实身份核验、400ms 防抖用户名查重与旧请求中止、`~` 作用域后缀剥离、提交待核验/未知送达只读锁、IME（`isComposing`/`keyCode === 229`）回车拦截与离开/重载放弃草稿确认（AD-B01–AD-B04、AP-B01–AP-B03 全通过） |
| 托管登录方式门控、登录与退出登录 | `49792.d8d33ace73.js#X5YM(allowedLoginMethods / forced_login_method)`、`178725.fe899b0403.js#K1N8,HAL8`、`electron.onboarding.login.*`、`electron.loginMethods.*`、`codex.command.logOut`（`退出登录`） | [accountSession.ts](../../../src/accountSession.ts) 对 `configRequirements/read` 与 `config/read` 实行 fail-closed 托管门控；未登录卡片对齐 `登录或注册`、`使用 ChatGPT 继续` / `取消登录` / `请继续在浏览器中登录` 与 `输入 API 密钥`（提交立即清空 React state 并在报错时同时脱敏原始与 trim 后密钥）；`退出登录` 经 `detailsGuard` 校验后再调用 `account/logout` 并二次 `account/read` 核验（AC08-B01–B07 全通过） |
| 危险操作安全边界与门控隐藏项 | `856083#J`（`settings.chatGpt.account.deletion.*`，需 `/accounts/deactivate` + SentinelSDK + 10 分钟 `pwd_auth_time` 重认证）、`856083#tu`（改绑邮箱 OTP）、`856083#e5`（限制与 Daybreak，门控 `2438148931` / `3042818307` / `153025793` / `3714588500`）、`856083#ef`（GPT 构建者个人资料）、`193602`（年龄验证，门控 `2444205802` / `408981619`） | 本仓库 Tauri 宿主无账号注销、SentinelSDK 挑战、OTP 改邮、年龄验证、Account Status/Daybreak 及构建者资料写回消费者；严禁摆设假删除按钮或绕过二次鉴权，上述项按官方门控保留隐藏并在 `source-manifest.json` 登记 |

## 检查、自验与证据

- **前端单测、联动回归与静态类型检查（最近一次源码编辑后均退出 `0`）**：
  - `node scripts/verify-account-session-b.mjs`（AC08-B01–B07 全通过，含 `详细信息`、`套餐` 行读回及空白包裹 API Key 错误脱敏）
  - `node scripts/verify-account-details-b.mjs`（AD-B01–AD-B04 全通过）
  - `node scripts/verify-account-profile-client-b.mjs`（AP-B01–AP-B03 全通过）
  - `node scripts/verify-profile-settings.mjs`（PF-B01–PF-B06 全通过）
  - `node scripts/verify-account-snapshot.mjs`、`node scripts/verify-profile-menu.mjs`、`node scripts/verify-navigation-continuation.mjs`、`node scripts/verify-settings-ui-correction.mjs`、`node scripts/verify-settings-partitions.mjs`
  - `npx tsc --noEmit`
  - `git diff --check`
- **构建与隔离原生 WebView2 实测（`@verifier` 第 3 轮统一审查与出证，全部退出 `0`）**：
  - 全量验证：`npx tsc --noEmit` -> 0；`npm run build` -> 0；第 3 轮 35 项前端/共享脚本全部退出 0；Rust 过滤回归（`pet` 4 passed、`wham_usage_` 6 passed、`storage_usage` 4 passed、`chatgpt_service` 621 passed、`archive` 53 passed）全部退出 0；`git diff --check` -> 0。
  - 隔离原生 WebView2/CDP（`.ref/native-local-journey/settings-8-units-round3-26.1120`）：8 分区 × 4 档视口（`1280×860` / `960×740` / `760×700` / `640×580`）× 浅/深主题共 64 组实测 `docOverflow=false`、`paneOverflow=false`；未登录态 S06 账户无假删除账户按钮，点击「输入 API 密钥」后按 `Escape` 正确关闭并还焦至按钮；已目视核对代表截图 `r3-03-account-light-1280x860.png`、`r3-11-account-dark-640x580.png`。
  - 最终干净无调试端口原生构建（`npx tauri build --debug --no-bundle`）：退出 0，`C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `855970380b9a849346f0216d702a07003937dcd0aa3ba1b73c4c37e669302d37`；`Get-Process codex-tauri` 确认 `0` 残留进程。

## 未验边界与验收状态

- **宿主/服务端边界项**：删除账户（`/accounts/deactivate` + SentinelSDK + 10 分钟复验）、邮箱变更、年龄验证、账户限制/Daybreak 状态、GPT 构建者个人资料与 CME 控件因缺少宿主后端与二次认证消费者按门控隐藏。
- **账号与运行时边界**：隔离环境未登录真实 ChatGPT/API 账号或注入企业 `requirements.toml`，真实浏览器 OAuth 回调/API 登录与退出登录闭环、物理键盘/中文 IME 及同环境官方窗口逐像素配对截图（`score = null`）尚待实测。
- **用户验收状态**：**待用户验收**（未提交推送，未运行托管 CI）。
