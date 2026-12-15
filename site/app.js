(function () {
  const REPO = "lusipad/codex-light";
  const FALLBACK_VERSION = "0.2.1";

  const I18N = {
    zh: {
      title: "Codex Light — 面向 Windows 的轻量原生 Codex 客户端",
      "nav.features": "核心特性",
      "nav.download": "下载安装",
      "nav.guide": "快速上手",
      "nav.faq": "常见问题",
      "nav.github": "GitHub",
      "nav.getApp": "下载 Windows 版",
      "hero.stack": "Tauri v2 · React 19 · Rust",
      "hero.title": "轻量原生 Windows<br />Codex 桌面工作台",
      "hero.subtitle":
        "直连本机 <code>codex app-server</code>，在一个窗口内整合多提供商会话、文件编辑、Git 差异审阅、Worktree 隔离与原生 PTY 终端。支持不改 <code>config.toml</code> 的临时切换服务提供商与官方 26.1209 持久模式。",
      "hero.downloadPortable": "下载便携版 (.exe)",
      "hero.allPackages": "查看全部安装包",
      "hero.viewSource": "查看源码",
      "hero.footnote": "需要 Windows x64、Edge WebView2 Runtime 与本机 Codex CLI · 所有制品均附带 SHA-256 校验文件",
      "preview.project": "无项目 / 本地项目",
      "preview.sidebarThreads": "会话",
      "preview.thread1": "新聊天 · 临时提供商",
      "preview.thread2": "Worktree · auth-fix",
      "preview.thread3": "代码审查 · main",
      "preview.sidebarWorkbench": "工作台",
      "preview.diff": "Git 差异 · +142 -18",
      "preview.terminal": "原生 PTY 终端",
      "preview.greeting": "我们要构建什么？",
      "preview.bannerTemp": "已临时切换至 DeepSeek · config.toml 未被修改",
      "preview.bannerDefault": "使用默认提供商 OpenAI · 遵循 config.toml",
      "preview.prompt": "帮我审查当前分支的改动，并在隔离 Worktree 中补齐回归测试…",
      "preview.persistentOff": "持久模式：关",
      "preview.persistentOn": "持久模式：开 (/persistent)",
      "preview.hint": "↑ 可点击上方「提供商」与「持久模式」按钮交互体验核心机制",
      "features.eyebrow": "为什么选择 Codex Light",
      "features.title": "为 Windows 日常开发打磨的原生体验",
      "features.desc": "以官方 Windows Codex App 为参照，用 Rust + Tauri v2 重建壳层与本地能力，同时补齐社区高频刚需工作流。",
      "features.f1.title": "服务提供商切换 + 零配置临时切换",
      "features.f1.desc":
        "支持官方 <code>modelProvider/list</code> 与 <code>config.toml</code> 回退。在输入框或设置页点击即可仅本次会话生效地临时切换提供商，自动刷新模型列表且<strong>绝不改写 <code>config.toml</code></strong>；需要长期切换时再显式点击「设为默认」。",
      "features.f2.title": "Tauri v2 + Rust 轻量原生",
      "features.f2.desc":
        "使用系统原生 WebView2 替代内置 Chromium，由 Rust 后端直连 <code>codex app-server</code>、Git 与 Windows PTY，提供单文件便携版与标准安装程序。",
      "features.f3.title": "同步官方 26.1209 持久模式",
      "features.f3.desc":
        "支持持久模式（<code>/persistent</code>）、<code>Pro</code> 推理档、自定义推理强度集合、持久轮次计时/休眠活动卡片与 Diff 测试文件自动折叠。",
      "features.f4.title": "首页「无项目」与 Git Worktree 隔离",
      "features.f4.desc":
        "既可以在首页直接选择「无项目」发起轻量对话（持久化无项目归属、保留草稿），也能为每个任务一键创建独立 Git Worktree，多分支并行不冲突。",
      "features.f5.title": "一体化本地开发工作台",
      "features.f5.desc":
        "内置项目文件树与代码编辑器（含外部修改冲突保护）、Unified/Split 差异审阅与行内批注、多标签原生终端、多标签侧边聊天与子代理追踪。",
      "features.f6.title": "Windows 原生细节打磨",
      "features.f6.desc":
        "多分辨率 Codex Light 应用图标、浅色/深色主题令牌、27 个完整设置分区，以及右上角关闭默认最小化到系统托盘（设置中可随时切换为最小化到任务栏或退出）。",
      "download.eyebrow": "获取 Codex Light",
      "download.title": "下载 Windows x64 最新版本",
      "download.desc": "当前版本 <strong id=\"release-version-label\">v0.2.1</strong> · 由 GitHub Actions 自动构建并附带 SHA-256 校验和。",
      "download.recommended": "推荐 · 免安装",
      "download.portableExe.title": "单文件便携版 (.exe)",
      "download.portableExe.desc": "下载后双击直接启动，无需安装，适合快速体验或随身 U 盘携带。",
      "download.portableZip.tag": "绿色解压",
      "download.portableZip.title": "便携压缩包 (.zip)",
      "download.portableZip.desc": "解压后运行根目录的 <code>Codex-Light.exe</code>，包内已附带主题与第三方许可证。",
      "download.nsis.tag": "常规安装",
      "download.nsis.title": "NSIS 安装程序 (-setup.exe)",
      "download.nsis.desc": "标准 Windows 安装向导，自动创建桌面与开始菜单快捷方式。",
      "download.msi.tag": "Windows 安装包",
      "download.msi.title": "MSI 安装程序 (.msi)",
      "download.msi.desc": "沿用原升级标识，适合标准化静默部署或从旧版 MSI 原位升级。",
      "download.btnDownload": "立即下载",
      "download.extraLabel": "校验与合规文件：",
      "download.licensesZip": "第三方许可证 (_licenses.zip)",
      "download.allReleases": "全部历史版本",
      "guide.eyebrow": "快速上手",
      "guide.title": "3 分钟完成环境准备与配置",
      "guide.desc": "Codex Light 复用你本机的 Codex CLI 与配置目录，无需重复登录或迁移数据。",
      "guide.s1.title": "确认本机 Codex CLI 可用",
      "guide.s1.desc": "在 PowerShell 中安装并验证 <code>codex app-server</code>（本地文件、Git 与终端也可脱离账号独立使用）。",
      "guide.s2.title": "零配置临时切换服务提供商",
      "guide.s2.desc":
        "在 <code>~/.codex/config.toml</code> 或「设置 → 模型提供商」配置好自定义提供商后，在首页模型选择器点击目标提供商即可临时切换，顶部显示 <code>临时·提供商</code>，全程不改写 <code>config.toml</code>。",
      "guide.s3.title": "从源码本地运行或打包",
      "guide.s3.desc": "准备 Node.js 20+、Rust MSVC 工具链与 Windows SDK 后，可直接启动开发模式或构建安装包。",
      "guide.copy": "复制",
      "guide.copied": "已复制",
      "faq.eyebrow": "常见问题",
      "faq.title": "使用前你可能关心的问题",
      "faq.q1.q": "临时切换服务提供商真的不会修改 config.toml 吗？",
      "faq.q1.a":
        "是的。临时切换仅保存在应用内存中，通过协议参数向 <code>model/list</code> 与新会话的 <code>thread/start</code> 传入 <code>modelProvider</code>，并在临时覆盖生效期间跳过默认模型配置写入；只有你主动点击「设为默认」时才会写入 <code>config.toml</code>。重启应用后会自动恢复默认提供商。",
      "faq.q2.q": "启动后提示找不到 codex CLI 怎么办？",
      "faq.q2.a":
        "请先在 PowerShell 中运行 <code>where.exe codex</code> 确认可执行文件路径，然后将环境变量 <code>CODEX_CLI_PATH</code> 设为该完整路径（或在设置中配置自定义 CLI 路径）并重启应用。",
      "faq.q3.q": "为什么点右上角关闭按钮应用没有直接退出？",
      "faq.q3.a":
        "从 <code>v0.2.1</code> 起，右上角关闭按钮默认最小化到 Windows 系统托盘，避免误关正在运行的持久任务或终端；你可以在「设置 → 常规 → 关闭按钮行为」中改为「最小化到任务栏」或「直接退出应用」，也可以通过托盘菜单右键退出。",
      "faq.q4.q": "旧版 Codex Native 用户如何升级到 Codex Light？",
      "faq.q4.a":
        "MSI 安装包沿用原升级标识、应用数据目录保持不变。如果你之前使用的是旧版 NSIS（<code>-setup.exe</code>），建议先退出并卸载旧版（<strong>切勿勾选「删除应用数据」</strong>），再安装新版 Codex Light。",
      "faq.q5.q": "为什么部分云端或消费级入口显示为置灰不可用？",
      "faq.q5.a":
        "Codex Light 坚持诚实呈现真实能力：依赖 OpenAI 云端服务、远端 OAuth 授权或特定账号权限的入口会按官方原槽位展示实际状态，不会以本地假数据或占位响应冒充执行成功。",
      "footer.note": "非官方社区开源客户端，基于本机 codex app-server 构建",
      "footer.changelog": "更新日志",
      "footer.issues": "问题反馈",
    },
    en: {
      title: "Codex Light — Lightweight Native Windows Codex Client",
      "nav.features": "Features",
      "nav.download": "Download",
      "nav.guide": "Quick Start",
      "nav.faq": "FAQ",
      "nav.github": "GitHub",
      "nav.getApp": "Download for Windows",
      "hero.stack": "Tauri v2 · React 19 · Rust",
      "hero.title": "Lightweight Native Windows<br />Codex Workbench",
      "hero.subtitle":
        "Built on Tauri v2, React 19, and Rust directly over local <code>codex app-server</code>. Combine multi-provider chats, file editing, Git diffs, Worktree isolation, and native PTY terminals — with zero-config temporary provider switching and 26.1209 Persistent mode.",
      "hero.downloadPortable": "Download Portable (.exe)",
      "hero.allPackages": "All Packages",
      "hero.viewSource": "Source Code",
      "hero.footnote": "Requires Windows x64, Edge WebView2 Runtime & local Codex CLI · SHA-256 checksums included",
      "preview.project": "No project / Local repo",
      "preview.sidebarThreads": "Threads",
      "preview.thread1": "New chat · Temp provider",
      "preview.thread2": "Worktree · auth-fix",
      "preview.thread3": "Code Review · main",
      "preview.sidebarWorkbench": "Workbench",
      "preview.diff": "Git Diff · +142 -18",
      "preview.terminal": "Native PTY Terminal",
      "preview.greeting": "What should we build?",
      "preview.bannerTemp": "Temporarily using DeepSeek · config.toml untouched",
      "preview.bannerDefault": "Using default provider OpenAI · from config.toml",
      "preview.prompt": "Review my current branch changes and add regression tests in an isolated worktree…",
      "preview.persistentOff": "Persistent: Off",
      "preview.persistentOn": "Persistent: On (/persistent)",
      "preview.hint": "↑ Click the Provider and Persistent pills above to preview how temporary override works",
      "features.eyebrow": "Why Codex Light",
      "features.title": "A Native Windows Desktop Built for Real Workflows",
      "features.desc": "Modeled after the official Windows Codex App with a lightweight Rust + Tauri v2 shell and high-demand local developer features.",
      "features.f1.title": "Provider Switching + Zero-Config Temporary Override",
      "features.f1.desc":
        "Supports official <code>modelProvider/list</code> with <code>config.toml</code> fallback. Click any provider to switch for this session only — refreshing its models while <strong>never modifying <code>config.toml</code></strong>. Persist only when you explicitly click Set as Default.",
      "features.f2.title": "Lightweight Tauri v2 + Rust Core",
      "features.f2.desc":
        "Uses system WebView2 instead of bundling Chromium, with a native Rust backend driving <code>codex app-server</code>, Git, and Windows PTY.",
      "features.f3.title": "Official 26.1209 Persistent Mode",
      "features.f3.desc":
        "Includes Persistent mode (<code>/persistent</code>), Pro reasoning effort, customizable effort sets, sleep activity cards, and collapsible test-file diffs.",
      "features.f4.title": "Projectless Chats & Git Worktree Isolation",
      "features.f4.desc":
        "Choose \"No project\" right from Home for quick chats with persisted projectless state, or spin up isolated Git worktrees for parallel tasks.",
      "features.f5.title": "Integrated Local Workbench",
      "features.f5.desc":
        "File explorer & code editor with conflict guards, Unified/Split diff reviewer with inline comments, multi-tab PTY terminal, side chats, and subagent tracking.",
      "features.f6.title": "Polished Windows Native Details",
      "features.f6.desc":
        "Multi-resolution Codex Light icons, Light/Dark themes, all 27 settings sections, and close-to-tray default behavior (configurable to minimize or exit).",
      "download.eyebrow": "Get Codex Light",
      "download.title": "Download Latest Windows x64 Build",
      "download.desc": "Current release <strong id=\"release-version-label\">v0.2.1</strong> · Built by GitHub Actions with SHA-256 verification.",
      "download.recommended": "Recommended · No Install",
      "download.portableExe.title": "Single-File Portable (.exe)",
      "download.portableExe.desc": "Run directly with zero installation — ideal for quick trials or portable setups.",
      "download.portableZip.tag": "Portable Archive",
      "download.portableZip.title": "Portable Archive (.zip)",
      "download.portableZip.desc": "Extract and launch <code>Codex-Light.exe</code>. Bundles theme notices and third-party licenses.",
      "download.nsis.tag": "Standard Installer",
      "download.nsis.title": "NSIS Installer (-setup.exe)",
      "download.nsis.desc": "Standard Windows setup wizard with Start Menu and desktop shortcuts.",
      "download.msi.tag": "Windows Installer",
      "download.msi.title": "MSI Package (.msi)",
      "download.msi.desc": "Preserves the existing Windows MSI upgrade code for clean in-place upgrades.",
      "download.btnDownload": "Download",
      "download.extraLabel": "Verification & Notices:",
      "download.licensesZip": "Third-Party Licenses (_licenses.zip)",
      "download.allReleases": "All Releases",
      "guide.eyebrow": "Quick Start",
      "guide.title": "Up and Running in 3 Minutes",
      "guide.desc": "Codex Light reuses your existing local Codex CLI and configuration directory.",
      "guide.s1.title": "Verify Local Codex CLI",
      "guide.s1.desc": "Install and confirm <code>codex app-server</code> in PowerShell. Local file, Git, and terminal tools also work standalone.",
      "guide.s2.title": "Temporary Provider Switching",
      "guide.s2.desc":
        "Define custom providers in <code>~/.codex/config.toml</code> or Settings → Model Providers, then click one in the composer picker to override for this session without touching <code>config.toml</code>.",
      "guide.s3.title": "Build from Source",
      "guide.s3.desc": "With Node.js 20+, Rust MSVC toolchain, and Windows SDK installed, run locally or package installers.",
      "guide.copy": "Copy",
      "guide.copied": "Copied",
      "faq.eyebrow": "FAQ",
      "faq.title": "Frequently Asked Questions",
      "faq.q1.q": "Does temporary provider switching really leave config.toml untouched?",
      "faq.q1.a":
        "Yes. Temporary overrides live purely in memory, forward <code>modelProvider</code> to <code>model/list</code> and new <code>thread/start</code> requests, and skip writing default model preferences while active. <code>config.toml</code> is only modified when you explicitly click Set as Default.",
      "faq.q2.q": "What if Codex Light cannot locate my codex CLI?",
      "faq.q2.a":
        "Run <code>where.exe codex</code> in PowerShell, then set the <code>CODEX_CLI_PATH</code> environment variable (or custom CLI path in Settings) to the full executable path and restart.",
      "faq.q3.q": "Why does clicking the top-right close button minimize to the tray?",
      "faq.q3.a":
        "Starting in <code>v0.2.1</code>, closing minimizes to the Windows system tray by default so long-running persistent turns and terminals stay alive. You can switch this to Minimize to Taskbar or Exit in Settings → General.",
      "faq.q4.q": "How do I upgrade from the older Codex Native build?",
      "faq.q4.a":
        "MSI packages keep the original upgrade code and user data identity. If you installed the older NSIS package, uninstall Codex Native first (<strong>leave \"Delete app data\" unchecked</strong>) before installing Codex Light.",
      "faq.q5.q": "Why are some cloud or consumer entries disabled?",
      "faq.q5.a":
        "Codex Light honestly reflects real host/account capabilities. Entries gated by OpenAI cloud services or remote OAuth stay accurately disabled rather than simulating fake results.",
      "footer.note": "Unofficial open-source community client powered by local codex app-server",
      "footer.changelog": "Changelog",
      "footer.issues": "Issues",
    },
  };

  let currentLang = "zh";
  let activeVersion = FALLBACK_VERSION;
  let previewTemp = true;
  let previewPersistent = false;

  function formatBytes(bytes) {
    if (!bytes || typeof bytes !== "number") return "";
    const mb = bytes / (1024 * 1024);
    return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  function updatePreview() {
    const dict = I18N[currentLang];
    const providerBtn = document.getElementById("preview-provider-btn");
    const providerLabel = document.getElementById("preview-provider-label");
    const banner = document.getElementById("preview-banner");
    const bannerText = document.getElementById("preview-banner-text");
    const persistentBtn = document.getElementById("preview-persistent-btn");
    const persistentLabel = document.getElementById("preview-persistent-label");

    if (providerBtn && providerLabel) {
      providerBtn.classList.toggle("active", previewTemp);
      providerLabel.textContent = previewTemp
        ? currentLang === "zh"
          ? "临时·DeepSeek"
          : "Temp · DeepSeek"
        : currentLang === "zh"
          ? "OpenAI (默认)"
          : "OpenAI (Default)";
    }
    if (banner && bannerText) {
      banner.classList.toggle("is-default", !previewTemp);
      bannerText.textContent = previewTemp ? dict["preview.bannerTemp"] : dict["preview.bannerDefault"];
    }
    if (persistentBtn && persistentLabel) {
      persistentBtn.classList.toggle("active", previewPersistent);
      persistentLabel.textContent = previewPersistent ? dict["preview.persistentOn"] : dict["preview.persistentOff"];
    }
  }

  function applyLang(lang) {
    currentLang = lang === "en" ? "en" : "zh";
    try {
      localStorage.setItem("codex-light-site-lang", currentLang);
    } catch (_) {}

    const dict = I18N[currentLang];
    document.documentElement.lang = currentLang === "en" ? "en" : "zh-CN";
    document.title = dict.title;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (key && dict[key] !== undefined) {
        el.innerHTML = dict[key];
      }
    });

    const versionLabel = document.getElementById("release-version-label");
    if (versionLabel) versionLabel.textContent = `v${activeVersion}`;

    const toggle = document.getElementById("lang-toggle");
    if (toggle) toggle.textContent = currentLang === "zh" ? "EN" : "中文";

    updatePreview();
  }

  function buildFallbackUrls(version) {
    const base = `https://github.com/${REPO}/releases/download/v${version}`;
    return {
      "portable-exe": `${base}/Codex-Light_${version}_x64-portable.exe`,
      "portable-zip": `${base}/Codex-Light_${version}_windows-x64.zip`,
      nsis: `${base}/Codex-Light_${version}_x64-setup.exe`,
      msi: `${base}/Codex-Light_${version}_x64_en-US.msi`,
      licenses: `${base}/Codex-Light_${version}_licenses.zip`,
      sha256: `${base}/SHA256SUMS.txt`,
    };
  }

  function applyReleaseLinks(version, assetsMap, htmlUrl) {
    activeVersion = version;
    const heroText = document.getElementById("hero-version-text");
    const heroPill = document.getElementById("hero-version-pill");
    const versionLabel = document.getElementById("release-version-label");
    const primaryDownload = document.getElementById("hero-primary-download");

    if (heroText) heroText.textContent = `v${version} · Windows x64`;
    if (heroPill && htmlUrl) heroPill.href = htmlUrl;
    if (versionLabel) versionLabel.textContent = `v${version}`;

    const fallback = buildFallbackUrls(version);
    const resolved = {
      "portable-exe": assetsMap["portable-exe"]?.url || fallback["portable-exe"],
      "portable-zip": assetsMap["portable-zip"]?.url || fallback["portable-zip"],
      nsis: assetsMap.nsis?.url || fallback.nsis,
      msi: assetsMap.msi?.url || fallback.msi,
      licenses: assetsMap.licenses?.url || fallback.licenses,
      sha256: assetsMap.sha256?.url || fallback.sha256,
    };

    if (primaryDownload) primaryDownload.href = resolved["portable-exe"];

    document.querySelectorAll("[data-asset-link]").forEach((el) => {
      const key = el.getAttribute("data-asset-link");
      if (key && resolved[key]) el.href = resolved[key];
    });

    document.querySelectorAll("[data-asset-size]").forEach((el) => {
      const key = el.getAttribute("data-asset-size");
      const size = key && assetsMap[key]?.size;
      if (size) el.textContent = formatBytes(size);
    });
  }

  async function loadLatestRelease() {
    try {
      const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
        headers: { Accept: "application/vnd.github+json" },
      });
      if (!res.ok) return;
      const data = await res.json();
      const tag = typeof data?.tag_name === "string" ? data.tag_name.trim() : "";
      const version = tag.replace(/^v/i, "");
      if (!version) return;

      const assetsMap = {};
      if (Array.isArray(data.assets)) {
        for (const asset of data.assets) {
          const name = String(asset?.name || "");
          const url = String(asset?.browser_download_url || "");
          const size = Number(asset?.size || 0);
          if (!name || !url) continue;
          if (name.endsWith("-portable.exe")) assetsMap["portable-exe"] = { url, size };
          else if (name.endsWith("_windows-x64.zip")) assetsMap["portable-zip"] = { url, size };
          else if (name.endsWith("-setup.exe")) assetsMap.nsis = { url, size };
          else if (name.endsWith(".msi")) assetsMap.msi = { url, size };
          else if (name.endsWith("_licenses.zip")) assetsMap.licenses = { url, size };
          else if (name === "SHA256SUMS.txt") assetsMap.sha256 = { url, size };
        }
      }

      applyReleaseLinks(version, assetsMap, data.html_url);
    } catch (_) {
      // Keep clean static fallback links if GitHub API is unreachable or rate-limited.
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    let initialLang = "zh";
    try {
      const saved = localStorage.getItem("codex-light-site-lang");
      if (saved === "zh" || saved === "en") initialLang = saved;
    } catch (_) {}
    applyLang(initialLang);

    const langToggle = document.getElementById("lang-toggle");
    if (langToggle) {
      langToggle.addEventListener("click", () => {
        applyLang(currentLang === "zh" ? "en" : "zh");
      });
    }

    const themeToggle = document.getElementById("theme-toggle");
    if (themeToggle) {
      themeToggle.addEventListener("click", () => {
        const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem("codex-light-site-theme", next);
        } catch (_) {}
      });
    }

    const providerBtn = document.getElementById("preview-provider-btn");
    if (providerBtn) {
      providerBtn.addEventListener("click", () => {
        previewTemp = !previewTemp;
        updatePreview();
      });
    }

    const persistentBtn = document.getElementById("preview-persistent-btn");
    if (persistentBtn) {
      persistentBtn.addEventListener("click", () => {
        previewPersistent = !previewPersistent;
        updatePreview();
      });
    }

    document.querySelectorAll(".copy-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const text = btn.getAttribute("data-copy") || "";
        if (!text) return;
        try {
          await navigator.clipboard.writeText(text);
          const dict = I18N[currentLang];
          btn.textContent = dict["guide.copied"];
          setTimeout(() => {
            btn.textContent = I18N[currentLang]["guide.copy"];
          }, 1600);
        } catch (_) {}
      });
    });

    void loadLatestRelease();
  });
})();
