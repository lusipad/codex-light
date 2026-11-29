# 设置「通知」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`，`codexBuildFlavor` `prod`）。直接读取安装目录 `app.asar` 并计算整包 SHA-256，结果为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整来源清单、15 个内部资源哈希与文件大小、3 枚官方 SVG 片段、CSS token 与 48 条 `zh-CN` 词条保存在 [source-manifest.json](../../../.ref/parity/16/notifications-26.1120/source-manifest.json)。

**版本迁移差异说明（相对 `26.1111` 外壳基线）**：在 `26.1120.6357.0` 中，官方 `GeneralSettings`（`25051.1c498ad26b.js` `deEH`）已不再渲染桌面通知，本地「桌面通知」与远端「ChatGPT 通知」合并于 `NotificationsSettingsPage`（`484744.cbeecc3d07.js` `ZjnI`）。经 `@coordinator` 批准，本轮同步调整了共享文件 [SettingsView.tsx](../../../src/components/SettingsView.tsx) 与 [verify-settings-ui-correction.mjs](../../../scripts/verify-settings-ui-correction.mjs)，将 `<NotificationSettings>` 从「常规」移至「通知」页顶部。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 分区入口、标题与概览 | `163341.a0e14d03d9.js`（`notifications` 路由 -> `ZjnI.NotificationsSettingsPage`）、`settings.section.notifications`（「通知」）、`settings.overview.notifications`（「选择要接收的通知及接收方式」）、`484744.cbeecc3d07.js` 先渲染 `<section id="notifications">` 再渲染 `<section id="chatgpt-notifications">` | [SettingsView.tsx](../../../src/components/SettingsView.tsx) 在 `activeSection === "notifications"` 渲染页面标题「通知」、副标题「选择要接收的通知及接收方式」，并以 `settings-general-content`（40px 间距）顺序渲染 `<NotificationSettings>` 与 `<AccountNotificationSettings>`；搜索关键词已从「常规」迁至「通知」 |
| 本地「桌面通知」分组与权限横幅 | `484744.cbeecc3d07.js` `U -> z`（`settings.notifications.desktopGroupTitle`「桌面通知」）、`jZio.RL` / `jZio.lT`、`AWNZ.iu`（`labelWeight="normal"` 嵌于 `ZEx5.t` 圆角卡片内，无双层边框）与 `notifications.windowsSettings.*`、`Button color="outline" size="toolbar"` | [NotificationSettings.tsx](../../../src/components/NotificationSettings.tsx) 与 [NotificationSettings.css](../../../src/components/NotificationSettings.css) 标题对齐「桌面通知」，权限横幅作为卡片首行渲染（消除嵌套边框并保留 16px inset 分隔线与普通字重标题）；焦点在权限恢复后从「打开 Windows 设置」返回 `notification-turn-mode` 触发按钮 |
| 桌面通知 5 项偏好与 `zh-CN` 文案 | `iV9M` / `976185.d6427dfaa7.js` `qzM` 五键、`F0xz` 开关（`32×19px` 轨道、`13px` 滑块、`3px` 偏移、`#3a83f7` 选中色）、`zh-CN.keys.4f006d52a0676d42` 词条与 `early-bootstrap-916` Windows 音频/导入规则 | [NotificationSettings.tsx](../../../src/components/NotificationSettings.tsx) 补齐 `26.1120` 精确文案（`当对话串需要你批准时显示提醒`、`当对话串中有人提问时显示提醒`、`当 Dot 向你发送消息或需要你提供意见时显示提醒`）；Windows 提示音保持 3 项内置 + 自定义条目 + `选择自定义提示音…`，拒绝 macOS 专属音色选项；[notificationPreferences.ts](../../../src/notificationPreferences.ts) 保持真实读写核验与跨窗刷新 |
| 「ChatGPT 通知」分组、加载/空/错误/权限隐藏态 | `484744.cbeecc3d07.js` `Z -> X -> H`（`settings.notifications.chatGptGroupTitle`「ChatGPT 通知」）、`jZio.g === "denied"` 隐藏分组、`ei` 加载行（`FyDI` 24×24 旋转矢量 +「正在加载 ChatGPT 通知设置」）、`X`/`H` 账户与读取错误行（`重试` toolbar 按钮）、`en`（`teen_safety` 联系人旋转指示、`无法加载你的联系方式` 与 email/sms 过滤） | [AccountNotificationSettings.tsx](../../../src/components/AccountNotificationSettings.tsx) 与 [AccountNotificationSettings.css](../../../src/components/AccountNotificationSettings.css) 标题对齐「ChatGPT 通知」，加载态与初始读取/监听错误态均保留分组标题与卡片容器并接入官方 `FyDI` 旋转 SVG；`access === "denied"` 按 `26.1120` 隐藏该组；`tasks` 行在描述下方保留内联「管理任务」链接跳转 `scheduled`；[accountNotifications.ts](../../../src/accountNotifications.ts) 保持身份 generation、并发隔离、收敛 GET 与隐私过滤 |
| 多选渠道菜单与官方向量 | `bqtn`（`DropdownMenu` `contentWidth="menuWide"` = `w-60` / `240px`、`CheckboxItem`）、`QyE3.vg`（`toolbar` 触发按钮 `10px` 圆角）、`ClXH`（`checkmark-lg-light-16` 16×16）与 `GCsp`（20×21 下拉箭头） | [AccountNotificationMenu.tsx](../../../src/components/AccountNotificationMenu.tsx) 与 [AccountNotificationMenu.css](../../../src/components/AccountNotificationMenu.css) 替换为官方 `ClXH` 勾选与 `GCsp` 箭头 SVG，对齐 `28px` / `10px` 圆角触发器与 `240px` 菜单；补齐 `Tab` 关闭回焦、`Escape`、`Home/End`、`ArrowUp/ArrowDown` 与 `isComposing`/`keyCode === 229` 输入法保护 |
| 宿主/服务端边界项（不摆假开关） | `484744.cbeecc3d07.js` 中的 `page_slack`（「Slack 通知」）读写字段与 `marketing/email` 提交 `expected_account_user_id`；`early-bootstrap-916` 仅提示音导入前同步解码预听字节流 | Rust 后端 [account_notifications.rs](../../../src-tauri/src/chatgpt_service/account_notifications.rs) 仅解码 `settings[]` 且写接口仅接受 `(category, channel, enabled)`，本单元禁改后端且无真实消费者支撑，故不渲染 `page_slack` 占位行；声音导入维持既有落盘后试听流程 |

## 检查、原生实测与证据（最近一次源码编辑后）

- **TypeScript 类型检查、构建、空白检查与专项脚本（全部退出 0）**：
  - `npx tsc --noEmit` -> 0；`npm run build` -> 0；`git diff --check` -> 0
  - 通知专项回归：`verify-notification-audio.mjs`、`verify-notification-delivery.mjs`、`verify-notification-preferences.mjs`、`verify-notification-settings-ui.mjs`、`verify-account-notifications.mjs`、`verify-account-notifications-ui.mjs`、`verify-settings-ui-correction.mjs` 全部退出 0；`@verifier` 跨 4 分区联合运行 33 项专项与联动脚本全部退出 0（`TOTAL_FAILED=0`）
  - Rust 定向测试：`cargo test --manifest-path src-tauri/Cargo.toml worktree`（64 passed, 0 failed）、`cargo test --manifest-path src-tauri/Cargo.toml git`（89 passed, 0 failed）
- **隔离原生 WebView2 实测（`.ref/native-local-journey/settings-4-units-26.1120/native-results.json`）**：
  - CDP 调试构建 SHA-256：`a1aaf84a2211400a24dc0feff49fe10a061cf3e53036820fc0b596cbcc18e30c`（独立 `CODEX_HOME`、`WEBVIEW2_USER_DATA_FOLDER` 与临时 Git 仓库 `iso-repo`）。
  - 视口与主题：四分区 × 四档视口（`1280×860`、`960×740`、`760×700`、`640×580`）× 浅/深主题共 32 组测量均 `docOverflow=false`、`paneOverflow=false`；已目视核对 `01-notifications-light-1280x860.png`、`05-notifications-dark-640x580.png`。
  - 常规回归与磁盘往返：确认「常规」页已无 `NotificationSettings`；在「通知」页切换 `轮次完成通知=始终`、`启用权限通知=false` 后杀死并重启进程读回一致（未登录态 `ChatGPT 通知` 按 `denied` 隐藏）。
- **干净无调试端口原生构建**：
  - `npx tauri build --debug --no-bundle` 退出 0，`C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `e364f0b1d6f273a67cd9777c2173f578dee10106b6e7ba23033cc1e87535f623`；`Get-Process codex-tauri` 已确认无残留进程。

## 未验边界与验收状态

- **运行环境与真实远端未验项**：本轮未执行真实已登录态 ChatGPT 账号通知远端读写、真实 Windows Toast 弹窗/扬声器试听、物理键盘与中文输入法组合确认。
- **视觉配对**：缺失同环境同客户区官方 `26.1120.6357.0` 窗口运行时配对截图，视觉比较评分 `score = null`。
- **宿主边界项**：`page_slack`（「Slack 通知」）行与 `marketing` 邮件的 `expected_account_user_id` 参数因缺少宿主 IPC 与服务端桥接消费者未在前端暴露；`NotificationSettings` / `AccountNotificationSettings` 写错/试听错继续使用内联 `role="alert"` 横幅呈现（而非官方全局定时 toast）。
- **用户验收状态**：**待用户验收**（未提交推送，未运行托管 CI）。
