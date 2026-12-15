<div align="center">
  <img src="public/icon.png" alt="Codex Light" width="88" height="88" />
  <h1>Codex Light</h1>
  <p>
    <strong>面向 Windows 的轻量化原生 Codex 桌面客户端</strong><br />
    基于 Tauri v2、React 19、TypeScript 与 Rust 构建，直连本机 <code>codex app-server</code>
  </p>
  <p>
    <a href="https://lusipad.github.io/codex-light/"><strong>官方网站 & 使用指南</strong></a> ·
    <a href="https://github.com/lusipad/codex-light/releases/latest"><strong>下载最新版</strong></a> ·
    <a href="CHANGELOG.md"><strong>更新日志</strong></a> ·
    <a href="https://github.com/lusipad/codex-light/issues"><strong>反馈问题</strong></a>
  </p>
  <p>
    <a href="https://github.com/lusipad/codex-light/releases/latest">
      <img src="https://img.shields.io/github/v/release/lusipad/codex-light?display_name=tag&style=flat-square&label=Release" alt="Latest Release" />
    </a>
    <a href="https://github.com/lusipad/codex-light/actions/workflows/ci.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/lusipad/codex-light/ci.yml?branch=master&style=flat-square&label=Windows%20CI" alt="Windows CI" />
    </a>
    <img src="https://img.shields.io/badge/Platform-Windows%20x64-0078D4?style=flat-square" alt="Windows x64" />
    <img src="https://img.shields.io/badge/Stack-Tauri%20v2%20%2B%20React%2019%20%2B%20Rust-111827?style=flat-square" alt="Tauri v2 + React 19 + Rust" />
  </p>
</div>

---

**Codex Light** 将 Codex 会话、服务提供商切换、文件编辑器、Git 差异审阅、Worktree 隔离与原生 PTY 终端整合在同一个轻量级 Windows 桌面窗口中。界面与工作流以官方 Windows Codex App（当前同步至 `26.1209`）为参照，通过系统原生 WebView2 与 Rust 后端承载真实协议能力。

## 核心特性

| 模块 | 能力说明 |
| --- | --- |
| **服务提供商切换 + 内存级临时提供商** | 对齐官方 `modelProvider/list`、`modelProvider/default/set` 协议并兼容 `config.toml` 回退。支持一键**临时切换已有提供商**或**新建内存级临时自定义提供商**（自定义 Base URL / 模型列表 / API Key，绝不写入 `config.toml` 或磁盘），并完整保留跨提供商历史会话；需要持久化时再显式点击「设为默认」。 |
| **内置浏览器控制（Browser Use）** | 在「设置 → 集成 → 浏览器」中开启后，智能体可通过 7 项原生 WebView2 工具在内置右侧浏览器面板中打开网页、抓取快照、点击、输入、滚动与翻页。 |
| **同步官方 `26.1209` 持久模式** | 支持持久模式（Persistent mode）与 `/persistent` 斜杠命令、`Pro` 推理档、可自定义推理强度列表、持久轮次计时/休眠卡片与测试文件 Diff 折叠。 |
| **无项目会话 & 防卡死 Git Worktree** | 首页项目选择器支持直接选择**「无项目」**快速发起轻量对话（草稿不丢失并持久化无项目归属）；异步非阻塞 Git Worktree 盘点与创建（含超时保护与实时取消），告别长耗时卡死。 |
| **侧边聊天、子代理与审批中心** | 支持多标签侧边聊天、子代理实时活动追踪与子审批上浮路由，以及命令/文件变更/权限/提问等结构化审批响应。 |
| **一体化本地工作台** | 内置文件树与代码编辑器（含外部修改冲突保护）、Unified/Split Diff 审阅与行内批注、多标签 Windows 原生 PTY 终端，以及全部 27 个设置分区。 |
| **原生 Windows 体验** | 多分辨率原生应用图标、浅色/深色主题无缝切换、右上角关闭按钮默认最小化到系统托盘（可在「设置 → 常规」中改为最小化到任务栏或退出应用），支持 `Ctrl+Shift+M` 等完整快捷键。 |

## 快速开始

### 1. 准备环境

在 Windows x64 上安装 **Git** 和 **Codex CLI**（以及 Windows 系统自带的 Microsoft Edge WebView2 Runtime）：

```powershell
npm install -g @openai/codex
codex app-server --help
```

> 如果应用启动后未自动定位到 CLI，可将系统环境变量 `CODEX_CLI_PATH` 设置为本机 `codex.exe` 的完整路径，然后重启应用。

### 2. 下载与安装

前往 **[官方网站](https://lusipad.github.io/codex-light/)** 或 **[GitHub Releases](https://github.com/lusipad/codex-light/releases/latest)** 下载 Windows x64 版本：

| 安装包 | 适用场景 |
| --- | --- |
| `Codex-Light_<版本>_x64-portable.exe` | 单文件便携版，下载后双击即可运行（第三方许可证见同版本 `_licenses.zip`）。 |
| `Codex-Light_<版本>_windows-x64.zip` | 便携压缩包，解压后运行根目录中的 `Codex-Light.exe`（内置主题与许可证文件）。 |
| `Codex-Light_<版本>_x64-setup.exe` | NSIS 安装版，支持常规安装与开始菜单快捷方式。 |
| `Codex-Light_<版本>_x64_en-US.msi` | Windows MSI 安装程序，便于企业或标准化部署。 |

所有发布制品的 SHA-256 校验值均随版本附带在 `SHA256SUMS.txt` 中；GitHub 自动生成的 `Source code` 压缩包仅包含源码。

> **旧版 Codex Native 迁移提示**：MSI 沿用原升级标识、应用继续复用原本地数据目录；若此前使用旧版 NSIS（`-setup.exe`），建议先卸载旧版（**不要勾选「删除应用数据」**）再安装 Codex Light。

### 3. 临时切换服务提供商（不改 `config.toml`）

1. 在 `~/.codex/config.toml` 中配置你的自定义 `[model_providers.<id>]`（或在「设置 → 模型提供商」中添加）。
2. 在首页输入框左下角打开**模型选择器 → 服务提供商**，直接点击目标提供商。
3. 触发按钮会显示 **`临时·<提供商>`** 标识，模型列表立即刷新为该提供商的模型；期间切换模型与新建会话**均不会修改 `config.toml`**，重启应用后自动恢复默认。
4. 若需要长期切换默认提供商，可点击该提供商右侧的 **「设为默认」**。

## 从源码构建

前置依赖（Windows x64）：Git、Node.js（20+）与 npm、Rust（MSVC 工具链）、Visual Studio C++ x64 Build Tools、Windows SDK、Microsoft Edge WebView2 Runtime。

```powershell
git clone https://github.com/lusipad/codex-light.git
cd codex-light
npm ci
npm run tauri dev
```

打包 Windows 安装程序（MSI & NSIS）：

```powershell
npm run tauri build
```

## 开发与验证命令

| 命令 | 说明 |
| --- | --- |
| `npm run build` | 运行 TypeScript 类型检查（`tsc`）并构建前端生产产物。 |
| `node scripts/verify-ui-parity-release.mjs` | 运行 CI 同款全量前端协议与交互回归套件（213 项）。 |
| `cargo test --locked --manifest-path src-tauri/Cargo.toml` | 运行全部 Rust 后端 `--locked` 单元测试（1,254 项）。 |
| `pwsh -NoProfile -File ./scripts/verify-all.ps1` | 运行仓库标准综合校验（加 `-Fast` 可跳过隔离协议探针）。 |

## 已知边界与透明说明

- 受 OpenAI 云端或账号权限门控的入口（如部分消费级连接器、云端实时语音、需远端 OAuth 授权的服务）按官方原槽位诚实展示可用性，不以本地占位结果冒充真实成功。
- 本地文件管理、Git 差异与 Worktree、原生 PTY 终端可脱离远端账号独立使用；模型对话依赖本机可用的 `codex app-server` 与对应提供商凭据。
- 已在 Windows 原生环境中完成的实测记录见 [本地工作台实测](docs/antigravity/acceptance/11-local-workbench-native.md) 与 [设置分区实测](docs/antigravity/acceptance/16-settings-native-coverage.md)。

## 项目文档

- [官方网站与使用指南](https://lusipad.github.io/codex-light/)
- [完整复刻计划](docs/FULL-REPLICA-PLAN.md)
- [开发交接文档](handoff.md)
- [完整更新日志](CHANGELOG.md)
