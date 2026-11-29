# 设置「虚拟宠物」分区的固定版本对照

本单元固定基线为 Windows Store **`26.1120.6357.0`**（`OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`，`package.json` 版本 `26.1120.50957`，`codexBuildNumber` `30866`）。直接只读读取安装目录 `C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\app.asar` 并计算 SHA-256，结果为 `c524092e7df40f372081771fe2afe1b2fdf4920c6df014c5432b4517a5330ba0`。完整来源清单、15 个内部资源哈希、3 枚官方向量源码片段、精灵图规格与 `zh-CN` 词条保存在 [source-manifest.json](../../../.ref/parity/16/pets-26.1120/source-manifest.json)。

| 对照对象 | 官方来源与资源锚点 | 本项目实现与验证 |
|---|---|---|
| 页头、双区块结构与动作栏 | `163341.a0e14d03d9.js`（`pets -> GPkB.PetsSettingsRoute`）、`766401.aa81b3a07b.js#GPkB`（`eP` 分支：`settings.overview.pets`「选择一个智能伙伴，在应用中陪伴你」、`settings.pets.pickPet.title`「选择智能伙伴」、`settings.pets.pickPet.miniDescription`、`RVZl` 刷新按钮、`唤醒 Mini` / `收起 Mini`、`settings.pets.appearance.title`「外观」） | [SettingsView.tsx](../../../src/components/SettingsView.tsx) 渲染 `<h1>虚拟宠物</h1>`；[PetsSettings.tsx](../../../src/components/PetsSettings.tsx) 与 [PetsSettings.css](../../../src/components/PetsSettings.css) 复用 [SettingsGeneralRows.css](../../../src/components/SettingsGeneralRows.css) 实现官方双区块卡片结构（`选择智能伙伴` + `外观`），页头动作区使用 `RVZl` 16×16 刷新图标与「唤醒 Mini」/「收起 Mini」开关，诚实说明当前 Mini 显示在应用内、独立桌面窗与云端宠物创建尚未接入 |
| 本地安装宠物、回退项与文件夹入口 | `766401#H`（`AWNZ.ic` 列表行 + `64×64` 缩略图 + `选择` / `已选` 禁用态）、`766401#B`（`自定义智能伙伴` + `打开文件夹` + `V4iM` 16×16 SVG）、`49792#FPUb`（1536×1872 v1 / 1536×2288 v2 精灵图规格）、`49792#SqlE.i0` | [petPreferences.ts](../../../src/petPreferences.ts) 与 `src-tauri/src/pets.rs` 扫描 `<codex_home>/pets/*/pet.json` 与 `avatars/*/avatar.json`，校验 PNG/WebP 帧尺寸后经 [PetSprite.tsx](../../../src/components/PetSprite.tsx) 渲染；不擅自复制官方受版权约束内置 `.webp`，保留 `PET_SPECIES_LIST`（`Codex` / `Rocky`）并显式标注「本地表情回退：以下表情不代表官方内置精灵资源」；「打开文件夹」通过 `pets_open_folder` 打开本地目录并在失败时行内告警 |
| 可见性下拉与实时大小滑块 | `766401#eZ`（`settings.pets.visibility`「可见性」：`始终可见` / `按需显示` 含描述）、`766401#G`（`#pet-size` `80..224` 默认 `112`、`2px` 蓝轨滑块与 `20×20` 圆形滑块头、`重置` 按钮与 `settings.pets.size.saveError`） | 「可见性」复用 [GeneralPreferenceSelect.tsx](../../../src/components/GeneralPreferenceSelect.tsx)（`始终可见` / `按需显示`），即时写入 `pet-visibility` 并驱动 [MiniPetWidget.tsx](../../../src/components/MiniPetWidget.tsx) 点击外部自动收起；「智能伙伴大小」使用 `80..224` `range` 滑块、`--accent-blue` 动态进度轨、`px` 等宽读数与「重置」（`112`），松手/按键/失焦即时写入并经 `pet_preferences_get` 读回核验 |
| 状态、边界校验与错误恢复 | 读回一致校验、单飞互斥、未知资产拦截、解码失败锁定与卸载隔离 | [petPreferences.ts](../../../src/petPreferences.ts) 校验范围整数与有效资产；写后读回不一致或资源解码失败时置 `ready=false` 锁定写入控件，同时保持页头刷新按钮与 `role="alert"` 内联「重试」按钮可用以便恢复；不设无消费者「创建」按钮（缺少 `hatch-pet` / 云端宠物服务） |

## 检查、自验与证据

- **前端单测与静态检查（作者在最近一次源码编辑后运行，均退出 `0`）**：
  - `npx tsc --noEmit`
  - `node scripts/verify-pet-settings.mjs`（`PT01-PT04`：原子读写与回读核验、越界与未知资产拦截、单飞锁、回读失败锁定与重试恢复、空刷新清空与精灵解码失败门控、Mini 尺寸/按需收起/IME/防重复发送，以及 26.1120 新版卡片结构、选择状态、`GeneralPreferenceSelect` 可见性、滑块/重置与文件夹失败告警均通过）
  - `node scripts/verify-settings-ui-correction.mjs`
  - `node scripts/verify-settings-partitions.mjs`
  - `git diff --check`
- **构建、Rust 回归与隔离原生 WebView2 实测（`@verifier` 第 3 轮统一审查与出证，全部退出 `0`）**：
  - 全量验证：`npx tsc --noEmit` -> 0；`npm run build` -> 0；第 3 轮 35 项前端/共享脚本全部退出 0；Rust 过滤回归（`pet` 4 passed、`wham_usage_` 6 passed、`storage_usage` 4 passed、`chatgpt_service` 621 passed、`archive` 53 passed）全部退出 0；`git diff --check` -> 0。
  - 隔离原生 WebView2/CDP（`.ref/native-local-journey/settings-8-units-round3-26.1120`）：8 分区 × 4 档视口（`1280×860` / `960×740` / `760×700` / `640×580`）× 浅/深主题共 64 组实测 `docOverflow=false`、`paneOverflow=false`；在 S12 虚拟宠物选择 `Rocky`（`aria-pressed="true"`）、切换可见性为「按需显示」、拖设 `#pet-size` 至 `168 px`，冷重启进程后 DOM 精确读回 `Rocky` 已选、「按需显示」与 `168 px`；已目视核对代表截图 `r3-07-pets-light-1280x860.png`、`r3-15-pets-dark-640x580.png`。
  - 最终干净无调试端口原生构建（`npx tauri build --debug --no-bundle`）：退出 0，`C:\Users\lus\.cargo-target\codex-desktop-native\debug\codex-tauri.exe` SHA-256 为 `855970380b9a849346f0216d702a07003937dcd0aa3ba1b73c4c37e669302d37`；`Get-Process codex-tauri` 确认 `0` 残留进程。

## 未验边界与验收状态

- **未接入官方能力**：官方 9 只内置 `.webp` 精灵资源（因资源许可边界不直接复制，保留本地表情回退）、`hatch-pet` 本地技能创建与 `/pets/create` 云端宠物创建、旧版 `v1 -> v2` 升级入口、独立 Electron 悬浮桌面窗口以及设置页内联全局唤起快捷键编辑器。
- **原生与视觉边界**：本轮原生实测仅以本地表情回退验证选中、可见性与大小冷重启持久化，自定义本地 `.webp` 精灵包渲染、物理键盘/中文 IME 与同环境官方窗口配对截图（`score = null`）仍待后续实测。
- **导航与文案别名**：官方 `statsig 1532120159` 在侧栏文案上存在「虚拟宠物 / 智能伙伴」切换；本仓库 [SettingsView.tsx](../../../src/components/SettingsView.tsx) 保持既有「虚拟宠物」导航与 `<h1>` 标题，未修改共享文件。
- **用户验收状态**：**待用户验收**（未提交推送，未运行托管 CI）。
