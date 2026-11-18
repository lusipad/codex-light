# Windows 桌面版 Dot / Live 原版组件

从 OpenAI.Codex `26.1111.2228.0` 的 `app/resources/app.asar` 读出本地编译产物。ZIP 保留 ASAR 内的文件名和目录。每个原始文件都与 ASAR 自带的 SHA-256 核对；清单在 `source.json`。

| 内容 | 原包中的位置或模块 |
|---|---|
| Dot 首页和会话页 | `webview/assets/async/` 中的 `658733`（`fH8Y / DotsPage`）、`713606`（`Tnjs / DotConversationRoute`）。包括路由 `907538 / o91h` 为这两页直接加载的资源块与会话组件预取 |
| 通话浮层、挂断和静音控件 | `908313 / MUKo` 和包含 Dot 通话样式的 CSS |
| 建立、接入与结束通话 | `722001 / lfLX`，使用当前账号、用户、目标会话和服务端 Dot 状态 |
| 音频传输与播放 | `722001 / lcBC` 的 WebRTC 逻辑、`realtime-buffered-audio-worklet`、来电与实时语音音效 |
| 角色显示 | 完整的 `webview/assets/orbit-character-*` 目录，含原版 frame、WASM、角色数据和随附声明 |
| 桌面宿主握手 | 渲染端 `98815`、原版 `.vite/build/preload.js` 和包含 `createAppHost` 的主进程块 `early-bootstrap-331-29198f5b57adf59a.js` |

## 运行边界

这些 JS 是原客户端的 Rspack 模块。桌面主窗口处理 `codex://dots` 后导航到 `/dots`，加载 Dot 页面和共享服务。角色页面只有绘制角色的入口。原版 `detached-window.html` 的独立内容注册表只有浏览器。ZIP 用于组件提取和核查，仅包含选定的页面、通话和角色资源。

在临时浏览器配置中，把已安装 ASAR 的**完整**本地 `webview` 目录按原路径提供给 Chromium，打开 `/dots/home`。12 秒后共加载 158 个不同的原始文件，页面发出了 `connect-app-host`，仍显示启动加载器，可操作按钮数为 0。唯一 404 为 favicon。原应用由 preload 把请求发给主进程，后者为该窗口注册应用视图，并挂载账号、网络、应用服务器连接、`realtimeVoiceRuntime` 等服务。测试未绑定桌面宿主或登录账号。独立 Windows 客户端、Android 客户端和真实双向通话均待实现或验证。

## 重新提取

在包含上述版本 Windows 安装包的机器上，通过 PowerShell 和 Python 3.11 或以上版本运行以下命令。

```powershell
$package = Get-AppxPackage OpenAI.Codex
python tools/dot-live/extract.py (Join-Path $package.InstallLocation 'app/resources/app.asar')
```

输出到本目录下的 `dist/dot-live-components-26.1111.2228.0.zip`。脚本只读取安装包内的静态资源。
