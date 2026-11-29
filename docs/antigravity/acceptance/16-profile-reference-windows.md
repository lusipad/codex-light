# 设置「个人资料」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`，`codexBuildFlavor` `prod`）。直接只读读取安装目录 `C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\app.asar` 并计算整包 SHA-256，结果为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整来源清单、13 个内部资源哈希与文件大小、6 枚官方 SVG 片段、CSS token 与 268 条 `zh-CN` 词条保存在 [source-manifest.json](../../../.ref/parity/16/profile-26.1120/source-manifest.json)。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 路由与页头 | `163341.a0e14d03d9.js#n74t(profile)`、`886197.c743fd93b0.js#/settings/profile`、`46798.1e9a3da8fd.js#qM6J(ProfileSettings)`、`settings.nav.profile` / `settings.section.profile`（`个人资料`） | [SettingsView.tsx](../../../src/components/SettingsView.tsx) 渲染 `<h1>个人资料</h1>` 与 [ProfileSettings.tsx](../../../src/components/ProfileSettings.tsx)；卡片工具栏提供 `重新读取` 与 `编辑`（`aria-label="编辑个人资料"`，使用 `972521#uteA` 16×16 铅笔矢量） |
| 居中身份头部与卡片结构 | `403035.53018dcbe6.js#bijH(lo -> lc)`、`584510.c1d851429e.js#Ab4H(qw, cP)`、`01ce3847797b.css`（`.identityHeading-Qvr47s` `24px`/`500`、`.bio-i8TTOX` `max-w-105` `420px`）、`size-28`（`112px` 圆形头像）、`profile.nameFallback`（`ChatGPT 用户`） | [ProfileSettings.tsx](../../../src/components/ProfileSettings.tsx) 与 [ProfileSettings.css](../../../src/components/ProfileSettings.css) 渲染 `16px` 圆角卡片（`--bg-secondary` / `--border-default`）、`112px` 圆形头像或 `972521#NZDB` 矢量占位（绝不借用账户头像 `me.picture` 作为公开头像回退）、居中显示名称与 `@username`、居中换行简介与 `https:` 校验外链 `查看个人资料` |
| 加载、错误、非 ChatGPT 与未登录态 | `972521#uri8`（16×16 旋转加载矢量）、`972521#tUzc`（16×16 警告三角矢量）、`profile.fetchError` / `profile.viewFetchError` / `profile.retry` | [ProfileSettings.tsx](../../../src/components/ProfileSettings.tsx) 区分 `正在加载个人资料…`、`role="alert"` 错误横幅 + `重试`、已提交同步等待横幅；非 ChatGPT 态按 `apiKey` / `amazonBedrock` / 未登录展示只读提示卡与 `重新读取`，不保留旧账户资料 |
| 编辑弹窗、字符上限与草稿保护 | `403035#ic`、`profile.editProfileTitle`（`编辑个人资料`）、`profile.nameInputLabel`（`显示名称` `maxLength=64`）、`profile.bioInputLabel`（`简介` `maxLength=140`）、`profile.edit.bioPlaceholder`（`关于你的简短介绍`）、`profile.bioCharacterCount`（`{count}/140 个字符`） | [publicProfileSettings.ts](../../../src/publicProfileSettings.ts) 与 [ProfileSettings.tsx](../../../src/components/ProfileSettings.tsx) 维持最小裁剪 `PATCH`、空白显示名禁用保存并提示、换行归为空格、IME（`isComposing`/`keyCode === 229`）防护、同卡同步等待/未知送达只读核验、跨窗外部变更保留草稿、`beforeunload` / `Escape` / 全局设置切换守卫（PF-B01–PF-B06 全通过） |
| 条件门控与宿主边界（不摆假控件） | `403035#lc` 中的头像上传/裁剪（`profile.edit.uploadPhoto` / `profile.photoCrop.*`）、可见性/预览/分享（`profile.preview`、`profile.private`、`profile.sharing.*`）、贴纸与头像形状（门控 `4236798565` / `3190243836`）、Token 活动图/洞察/热门插件/展示区（`profile.tokenUsage.*`、`profile.showcase.*`） | Rust 宿主 `chatgpt_service.rs` 仅提供 `account_me`、`profile_identity`、`profile_page` 及 `display_name`/`description` 变更（拒绝 `profile_asset_pointer`），无上传/裁剪、公开分享/预览、贴纸、展示区与统计查询消费者；按规则保持门控隐藏，不摆设占位假控件 |

## 检查、自验与证据

- **前端单测、联动回归与静态类型检查（最近一次源码编辑后均退出 `0`）**：
  - `node scripts/verify-profile-settings.mjs`（PF-B01–PF-B06 全通过，含 `编辑` + `aria-label="编辑个人资料"` + `16×16` SVG 与 `4/140 个字符` 计数校验）
  - `node scripts/verify-account-profile-client-b.mjs`（AP-B01–AP-B03 全通过）
  - `node scripts/verify-account-details-b.mjs`（AD-B01–AD-B04 全通过）
  - `node scripts/verify-account-session-b.mjs`（AC08-B01–B07 全通过）
  - `node scripts/verify-account-snapshot.mjs`、`node scripts/verify-profile-menu.mjs`、`node scripts/verify-navigation-continuation.mjs`、`node scripts/verify-settings-ui-correction.mjs`、`node scripts/verify-settings-partitions.mjs`
  - `npx tsc --noEmit`
  - `git diff --check`
- **构建与隔离原生 WebView2 实测（`@verifier` 第 3 轮统一审查与出证，全部退出 `0`）**：
  - 全量验证：`npx tsc --noEmit` -> 0；`npm run build` -> 0；第 3 轮 35 项前端/共享脚本全部退出 0；Rust 过滤回归（`pet` 4 passed、`wham_usage_` 6 passed、`storage_usage` 4 passed、`chatgpt_service` 621 passed、`archive` 53 passed）全部退出 0；`git diff --check` -> 0。
  - 隔离原生 WebView2/CDP（`.ref/native-local-journey/settings-8-units-round3-26.1120`）：8 分区 × 4 档视口（`1280×860` / `960×740` / `760×700` / `640×580`）× 浅/深主题共 64 组实测 `docOverflow=false`、`paneOverflow=false`；未登录态 S04 个人资料真实显示「未登录」（无 `[object Object]`、无上传/裁剪假按钮）；已目视核对代表截图 `r3-02-profile-light-1280x860.png`、`r3-10-profile-dark-640x580.png`。
  - 最终干净无调试端口原生构建（`npx tauri build --debug --no-bundle`）：退出 0，`C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `855970380b9a849346f0216d702a07003937dcd0aa3ba1b73c4c37e669302d37`；`Get-Process codex-tauri` 确认 `0` 残留进程。

## 未验边界与验收状态

- **宿主/服务端边界项**：头像上传裁剪、公开分享/访客预览、头像形状与贴纸放置、Token 活动热力图、统计信息、洞察、热门插件、展示区与创建站点卡片因当前 Tauri 宿主与本地后端无对应消费者保持门控隐藏。
- **账号与运行时边界**：隔离无登录环境仅覆盖未登录提示与前端模拟回放，真实 ChatGPT 账号在线读取/编辑保存、错误审核提示、物理键盘/中文 IME 及同环境官方窗口逐像素配对截图（`score = null`）尚待实测。
- **用户验收状态**：**待用户验收**（未提交推送，未运行托管 CI）。
