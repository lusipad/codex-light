import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const ROOT = process.cwd();

function loadTsModule(relPath, mocks = {}) {
  const fullPath = path.join(ROOT, relPath);
  const source = fs.readFileSync(fullPath, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
  }).outputText;

  const moduleObj = { exports: {} };
  const dir = path.dirname(fullPath);

  const customRequire = (specifier) => {
    if (specifier in mocks) return mocks[specifier];
    if (specifier.endsWith(".css")) return {};
    if (specifier.startsWith(".")) {
      const base = path.resolve(dir, specifier);
      for (const ext of ["", ".ts", ".tsx", ".js"]) {
        const candidate = base + ext;
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return loadTsModule(path.relative(ROOT, candidate), mocks);
        }
      }
    }
    throw new Error(`Unexpected require("${specifier}") from ${relPath}`);
  };

  vm.runInNewContext(transpiled, {
    exports: moduleObj.exports,
    module: moduleObj,
    require: customRequire,
    console,
    setTimeout,
    clearTimeout,
    document: mocks.__document ?? {
      addEventListener() {},
      removeEventListener() {},
    },
    navigator: mocks.__navigator ?? {},
  });
  return moduleObj.exports;
}

const reactStub = (() => {
  const stateSlots = [];
  let cursor = 0;
  let listeners = [];
  const doc = {
    addEventListener(type, fn) {
      listeners.push({ type, fn });
    },
    removeEventListener(type, fn) {
      listeners = listeners.filter((l) => l.type !== type || l.fn !== fn);
    },
    dispatch(type, event) {
      for (const l of [...listeners]) {
        if (l.type === type) l.fn(event);
      }
    },
    clear() {
      listeners = [];
    },
  };
  const Fragment = Symbol.for("react.fragment");
  const react = {
    Fragment,
    createElement: (type, props, ...children) => ({
      type,
      props: props ?? {},
      children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== true),
    }),
    useState(initial) {
      const idx = cursor++;
      if (!(idx in stateSlots)) {
        stateSlots[idx] = typeof initial === "function" ? initial() : initial;
      }
      return [
        stateSlots[idx],
        (val) => {
          stateSlots[idx] = typeof val === "function" ? val(stateSlots[idx]) : val;
        },
      ];
    },
    useRef(initial) {
      const idx = cursor++;
      if (!(idx in stateSlots)) stateSlots[idx] = { current: initial };
      return stateSlots[idx];
    },
    useEffect(fn) {
      cursor++;
      fn();
    },
    useMemo(fn) {
      cursor++;
      return fn();
    },
    __reset() {
      stateSlots.length = 0;
      cursor = 0;
      doc.clear();
    },
    __beginRender() {
      cursor = 0;
    },
    __doc: doc,
  };
  return react;
})();

const iconProxy = new Proxy(
  {},
  {
    get: (_, key) => (props) => ({ type: `icon:${String(key)}`, props: props ?? {}, children: [] }),
  }
);

const allNodes = (node) => {
  if (!node) return [];
  if (Array.isArray(node)) return node.flatMap(allNodes);
  if (typeof node !== "object") return [];
  return [node, ...(node.children ?? []).flatMap(allNodes)];
};

const nodeText = (node) => {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (typeof node === "object") return (node.children ?? []).map(nodeText).join("");
  return "";
};

const plain = (value) => JSON.parse(JSON.stringify(value));

const baseMocks = {
  react: reactStub,
  "react-dom": { createPortal: (c) => c },
  "lucide-react": iconProxy,
  "./Icons": iconProxy,
  "./ImageLightbox": { ImageLightbox: () => null },
  "@tauri-apps/api/core": { invoke: async () => ({ isImage: false }) },
  __document: reactStub.__doc,
};

const slashMod = loadTsModule("src/slashCommands.ts", baseMocks);
const serialMod = loadTsModule("src/composerInputSerialization.ts", baseMocks);
const controllerMod = loadTsModule("src/composerSlashController.ts", baseMocks);
const autoMod = loadTsModule("src/components/ComposerAutocomplete.tsx", baseMocks);
const chipMod = loadTsModule("src/components/ComposerAttachmentChip.tsx", baseMocks);
const statusDialogMod = loadTsModule("src/components/ComposerStatusDialog.tsx", baseMocks);
const memoriesDialogMod = loadTsModule("src/components/ComposerMemoriesDialog.tsx", baseMocks);

/* ------------------------------------------------------------------ */
/* 1. 28 Official Slash Commands + 9 Stripped Custom Wheels            */
/* ------------------------------------------------------------------ */
{
  const commands = slashMod.SLASH_COMMANDS;
  const byId = new Map(commands.map((c) => [c.id, c]));

  const expectedOfficialIds = [
    "plan-mode",
    "review-mode",
    "compact",
    "init",
    "new",
    "fork",
    "status",
    "mcp",
    "model",
    "reasoning",
    "fast",
    "persistent",
    "goal",
    "project",
    "chat",
    "side",
    "usage",
    "memories",
    "autoreview",
    "pet",
    "share",
    "pin",
    "archive",
    "rename",
    "delete",
    "local",
    "worktree",
    "ide-context",
    "sketch",
    "feedback",
  ];
  for (const id of expectedOfficialIds) {
    assert.ok(byId.has(id), `Official slash command "${id}" must exist in SLASH_COMMANDS`);
  }
  assert.equal(commands.length, expectedOfficialIds.length, "SLASH_COMMANDS must contain ONLY official commands");

  // All 9 non-official custom wheels + duplicate /speed must be completely gone.
  const stripped = [
    "/test",
    "/terminal",
    "/diff",
    "/queue",
    "/steer",
    "/resume",
    "/hotkey-new",
    "/cloud",
    "/cloud-environment",
    "/speed",
  ];
  for (const bad of stripped) {
    assert.equal(
      commands.find((c) => c.command === bad),
      undefined,
      `Non-official custom command ${bad} must be stripped`
    );
  }

  // Zero fake Chinese prompt insertion on /compact, /review, /init!
  for (const id of ["compact", "review-mode", "init"]) {
    const cmd = byId.get(id);
    assert.equal(cmd.kind, "action", `${id} must be real action, never fake insert`);
    assert.equal(cmd.insertText, undefined, `${id} must not carry fake insertText`);
  }

  // Official zh-CN exact titles & inline submenus
  assert.equal(byId.get("mcp").title, "MCP");
  assert.equal(byId.get("mcp").hasSubmenu, true);
  assert.equal(byId.get("model").title, "模型");
  assert.equal(byId.get("model").description, "");
  assert.equal(byId.get("model").hasSubmenu, true);
  assert.equal(byId.get("reasoning").title, "推理");
  assert.equal(byId.get("reasoning").hasSubmenu, true);
  assert.equal(byId.get("project").title, "在项目中使用 Work");
  assert.equal(byId.get("project").hasSubmenu, true);
  assert.equal(byId.get("fork").title, "创建聊天分支");
  assert.equal(byId.get("fork").hasSubmenu, true);
  assert.equal(byId.get("autoreview").title, "批准");
  assert.equal(byId.get("autoreview").hasSubmenu, true);
  assert.equal(byId.get("delete").title, "永久删除聊天");

  // Honest disabled state for unsupported sketch; /feedback enabled via 0.165.0 feedback/save + upload
  assert.equal(byId.get("sketch").disabled, true);
  assert.ok(byId.get("sketch").disabledReason);
  assert.equal(byId.get("feedback").disabled, false);

  // Reasoning effort official zh-CN labels
  assert.equal(slashMod.formatReasoningEffortZh("minimal"), "极低");
  assert.equal(slashMod.formatReasoningEffortZh("low"), "轻度");
  assert.equal(slashMod.formatReasoningEffortZh("max"), "Max");
  assert.equal(slashMod.formatReasoningEffortZh("ultra"), "Ultra");
  assert.equal(slashMod.formatReasoningEffortZh("persistent"), "持续");
}
console.log("PASS 1: All 28 official slash commands present, zero fake inserts, all 9 custom wheels + /speed stripped");

/* ------------------------------------------------------------------ */
/* 2. Context Gating, Official Title Order, Dual Search & /prompts:*   */
/* ------------------------------------------------------------------ */
{
  // Home without project — matches Official `08-home-slash-popover-dark.png` order!
  const homeNoProject = slashMod.getContextualSlashCommands({
    variant: "home",
    hasActiveThread: false,
    hasProject: false,
    hasGitRepo: false,
    composerEmpty: true,
    reasoningEffort: "low",
    memoriesEnabled: false,
  });
  assert.deepEqual(
    plain(homeNoProject.map((c) => c.title)),
    [
      "MCP",
      "使用情况和计费",
      "反馈",
      "在项目中使用 Work",
      "快速",
      "持久模式",
      "推理",
      "智能伙伴",
      "模型",
      "状态",
      "目标",
      "绘图",
      "计划模式",
    ],
    "Home without project slash order must match Official 08 screenshot 1:1"
  );
  assert.equal(homeNoProject.find((c) => c.id === "init"), undefined, "No project -> /init hidden");
  assert.equal(homeNoProject.find((c) => c.id === "compact"), undefined, "Home -> /compact hidden");
  assert.equal(homeNoProject.find((c) => c.id === "delete"), undefined, "Home -> /delete hidden");
  assert.equal(homeNoProject.find((c) => c.id === "ide-context"), undefined, "Disconnected IDE -> /ide hidden");

  // Home with project — matches Official `12-thread-slash-popover-dark.png` (`/init` appears right after 使用情况和计费!)
  const homeWithProject = slashMod.getContextualSlashCommands({
    variant: "home",
    hasActiveThread: false,
    hasProject: true,
    hasGitRepo: true,
    composerEmpty: true,
    reasoningEffort: "low",
    memoriesEnabled: false,
  });
  const initIdx = homeWithProject.findIndex((c) => c.id === "init");
  const usageIdx = homeWithProject.findIndex((c) => c.id === "usage");
  const feedbackIdx = homeWithProject.findIndex((c) => c.id === "feedback");
  assert.ok(initIdx > usageIdx && initIdx < feedbackIdx, "/init must appear between 使用情况和计费 and 反馈");
  assert.ok(homeWithProject.find((c) => c.id === "chat"), "/chat appears when project selected");
  assert.ok(homeWithProject.find((c) => c.id === "review-mode"), "/review appears when git repo bound");
  assert.ok(homeWithProject.find((c) => c.id === "worktree"), "/worktree appears on Home git repo");

  // Active thread gating + dynamic descriptions
  const threadCmds = slashMod.getContextualSlashCommands({
    variant: "thread",
    hasActiveThread: true,
    hasProject: true,
    hasGitRepo: true,
    composerEmpty: true,
    contextUsagePercent: 42,
    planMode: true,
    fastMode: true,
    permissionMode: "auto",
    autoReviewDenials: [{ id: "d1", title: "rm -rf", rationale: "risky", event: { id: "ev1" } }],
    shareAvailable: true,
    ideBridgeConnected: true,
    customPrompts: [{ id: "release", description: "Prepare release notes", argumentHint: "<version>" }],
  });
  assert.equal(
    threadCmds.find((c) => c.id === "compact")?.description,
    "压缩此聊天的上下文（已使用 42%）"
  );
  assert.equal(threadCmds.find((c) => c.id === "plan-mode")?.description, "关闭计划模式");
  assert.equal(threadCmds.find((c) => c.id === "fast")?.description, "关闭 快速 并返回标准速度");
  assert.ok(threadCmds.find((c) => c.id === "autoreview"), "/autoreview appears in auto mode with denials");
  assert.ok(threadCmds.find((c) => c.id === "delete"), "/delete appears on active thread");
  assert.ok(threadCmds.find((c) => c.id === "share"), "/share appears when shareAvailable");
  assert.ok(threadCmds.find((c) => c.id === "ide-context"), "/ide-context appears when IDE connected");
  assert.equal(threadCmds.find((c) => c.id === "project"), undefined, "/project hidden on active thread");
  const customPrompt = threadCmds.find((c) => c.id === "custom-prompt:release");
  assert.ok(customPrompt, "/prompts:<id> dynamically registered");
  assert.equal(customPrompt.insertText, "/prompts:release <version>");

  // requiresEmptyComposer gating
  const nonEmptyCmds = slashMod.getContextualSlashCommands({
    variant: "thread",
    hasActiveThread: true,
    hasProject: true,
    hasGitRepo: true,
    composerEmpty: false,
    customPrompts: [{ id: "release", description: "Prepare release notes" }],
  });
  for (const id of ["compact", "init", "review-mode", "fork", "new", "delete", "archive", "rename", "pin", "custom-prompt:release"]) {
    assert.equal(
      nonEmptyCmds.find((c) => c.id === id),
      undefined,
      `requiresEmptyComposer command ${id} must be hidden when composer is not empty`
    );
  }
  assert.ok(nonEmptyCmds.find((c) => c.id === "status"), "non-empty-tolerant /status remains visible");

  // Dual English + Chinese search
  assert.ok(slashMod.findSlashCommands("/comp").some((c) => c.id === "compact"));
  assert.ok(slashMod.findSlashCommands("压缩").some((c) => c.id === "compact"));
  assert.ok(slashMod.findSlashCommands("/star").some((c) => c.id === "pin"));
  assert.ok(slashMod.findSlashCommands("置顶").some((c) => c.id === "pin"));
  assert.ok(slashMod.findSlashCommands("/approve").some((c) => c.id === "autoreview"));
}
console.log("PASS 2: Context gating, Official zh-CN title ordering, requiresEmptyComposer, /prompts:<id>, and dual search");

/* ------------------------------------------------------------------ */
/* 3. Unified `+`/`@` Context Popover & Independent `$` Skills Popover */
/* ------------------------------------------------------------------ */
{
  const fileHits = [
    { name: "App.tsx", relPath: "src/App.tsx", relDir: "src", absPath: "D:/repo/src/App.tsx", isDirectory: false },
  ];
  const skills = [
    {
      id: "notion-wiki",
      name: "Build my engineering wiki",
      description: "Bring technical docs and projects together",
      path: "D:/home/.codex/skills/plugins/Notion/wiki/SKILL.md",
      dirPath: "D:/home/.codex/skills/plugins/Notion/wiki",
      installed: true,
      content: "",
    },
    {
      id: "local-helper",
      name: "Local Helper",
      description: "Local workflow helper",
      path: "D:/home/.codex/skills/local-helper/SKILL.md",
      dirPath: "D:/home/.codex/skills/local-helper",
      installed: true,
      content: "",
    },
  ];
  const ctx = {
    variant: "home",
    hasActiveThread: false,
    appshotAvailable: false,
    remoteHostConnected: false,
    sketchSupported: false,
    plugins: [{ id: "sites", name: "Sites", description: "Build and deploy websites" }],
    apps: [{ id: "notion", name: "Notion", description: "Create documentation" }],
  };

  const plusItems = autoMod.getAutocompleteItems("plus", "", [], fileHits, skills, ctx);
  const mentionItems = autoMod.getAutocompleteItems("mention", "", [], fileHits, skills, ctx);
  assert.deepEqual(
    plain(plusItems.map((i) => i.id)),
    plain(mentionItems.map((i) => i.id)),
    "`+` and `@` must produce the exact same unified context menu items"
  );
  assert.deepEqual(
    Array.from(new Set(plusItems.map((i) => i.section))),
    ["添加", "文件", "插件", "应用", "技能"],
    "Unified `+`/`@` popover must expose Official sections 添加 / 文件 / 插件 / 应用 / 技能"
  );
  // Zero @电脑 or recentThreads custom wheels!
  assert.equal(plusItems.some((i) => i.title.includes("@电脑") || i.title.includes("操控桌面")), false);
  assert.equal(plusItems.some((i) => i.type === "computer"), false);
  // Honest disabled states for unsupported Sketch & unavailable Appshot
  const sketchItem = plusItems.find((i) => i.id === "ctx:sketch");
  assert.equal(sketchItem.disabled, true);
  assert.equal(sketchItem.disabledReason, "绘图画板暂不支持");
  const appshotItem = plusItems.find((i) => i.id === "ctx:appshot");
  assert.equal(appshotItem.disabled, true);
  assert.equal(plusItems.find((i) => i.id === "ctx:remote-files"), undefined, "Remote files hidden when disconnected");
  // File hit carries structured mentionMeta
  const fileItem = plusItems.find((i) => i.id === "file:src/App.tsx");
  assert.deepEqual(plain(fileItem.mentionMeta), {
    kind: "file",
    name: "App.tsx",
    path: "D:/repo/src/App.tsx",
  });

  // `$` independent Skills & Apps popover (`148321#vATm`)
  const skillItems = autoMod.getAutocompleteItems("skill", "", [], fileHits, skills, ctx);
  assert.equal(skillItems.length, 3);
  assert.equal(skillItems[0].title, "Build my engineering wiki");
  assert.equal(skillItems[0].rightLabel, "来自 notion");
  assert.equal(skillItems[0].insertText, "$notion-wiki ");
  assert.deepEqual(plain(skillItems[0].mentionMeta), {
    kind: "skill",
    name: "Build my engineering wiki",
    path: "D:/home/.codex/skills/plugins/Notion/wiki/SKILL.md",
  });
  assert.equal(skillItems[1].rightLabel, "本地文件");
  assert.equal(skillItems[2].type, "app");
  assert.equal(skillItems[2].title, "Notion");
}
console.log("PASS 3: Unified `+`/`@` popover (zero @电脑/recentThreads) & `$` independent Skills popover");

/* ------------------------------------------------------------------ */
/* 4. Inline Submenus & ComposerAutocomplete Component Rendering       */
/* ------------------------------------------------------------------ */
{
  const subCtx = {
    mcpServers: [
      { name: "github", enabled: true, authStatus: "oAuth", authLabel: "已通过身份验证 (OAuth)", statusLabel: "已启用" },
    ],
    models: [
      { id: "gpt-5.4", displayName: "GPT-5.4", description: "Default", isDefault: true },
      { id: "hidden-m", displayName: "Hidden", hidden: true },
    ],
    selectedModelId: "gpt-5.4",
    supportedReasoningEfforts: ["minimal", "low", "medium", "max", "ultra"],
    reasoningEffort: "low",
    workspaces: [
      { id: "w1", label: "app", path: "D:/a/app", active: true, hasAgentsMd: false },
      { id: "w2", label: "app", path: "D:/b/app", active: false, hasAgentsMd: false },
      { id: "w3", label: "unique", path: "D:/c/unique", active: false, hasAgentsMd: false },
    ],
    activeWorkspacePath: "D:/a/app",
    autoReviewDenials: [{ id: "d1", title: "git push --force", rationale: null, event: { seq: 1 } }],
  };

  assert.equal(autoMod.getSubmenuAutocompleteItems("mcp", "", subCtx)[0].rightLabel, "已启用");
  assert.equal(autoMod.getSubmenuAutocompleteItems("model", "", subCtx).length, 1);
  assert.equal(autoMod.getSubmenuAutocompleteItems("model", "", subCtx)[0].checked, true);

  const reasoningSub = autoMod.getSubmenuAutocompleteItems("reasoning", "", subCtx);
  assert.deepEqual(plain(reasoningSub.map((i) => i.title)), ["极低", "轻度", "中", "Max", "Ultra"]);
  assert.equal(reasoningSub[1].checked, true);

  const projectSub = autoMod.getSubmenuAutocompleteItems("project", "", subCtx);
  assert.equal(projectSub[0].subtitle, "D:/a/app", "duplicate project label disambiguates with path");
  assert.equal(projectSub[2].subtitle, undefined, "unique project label omits verbose path");
  assert.equal(projectSub[3].title, "无项目", "project submenu includes projectless option");

  assert.equal(autoMod.getSubmenuAutocompleteItems("fork", "", subCtx).length, 2);
  assert.equal(autoMod.getSubmenuAutocompleteItems("review", "", subCtx).length, 2);
  assert.equal(
    autoMod.getSubmenuAutocompleteItems("autoreview", "", subCtx)[0].subtitle,
    "自动审查未提供理由"
  );

  // Render ComposerAutocomplete and test disabled / submenu / back interactions
  reactStub.__reset();
  const selected = [];
  const entered = [];
  let backed = 0;
  const items = [
    { id: "mcp", type: "slash", title: "MCP", subtitle: "显示 MCP 服务器状态", insertText: "", hasSubmenu: true, submenuId: "mcp" },
    { id: "sketch", type: "slash", title: "绘图", subtitle: "绘制草图", insertText: "", disabled: true, disabledReason: "绘图画板暂不支持" },
    { id: "status", type: "slash", title: "状态", subtitle: "显示聊天 ID", insertText: "", action: "show_status" },
  ];
  reactStub.__beginRender();
  const tree = autoMod.ComposerAutocomplete({
    items,
    selectedIndex: 0,
    mode: "slash",
    activeSubmenu: { id: "mcp", title: "MCP" },
    onBackSubmenu: () => { backed++; },
    onEnterSubmenu: (item) => entered.push(item.id),
    onSelect: (item) => selected.push(item.id),
    onClose: () => {},
  });
  const nodes = allNodes(tree);
  assert.ok(nodes.some((n) => n.props?.className?.includes("p09-unified-popover")));
  const backBtn = nodes.find((n) => n.props?.className === "p09-submenu-back-btn");
  backBtn.props.onMouseDown({ preventDefault() {} });
  assert.equal(backed, 1);

  const optionBtns = nodes.filter((n) => n.props?.role === "option");
  optionBtns[0].props.onMouseDown({ preventDefault() {} }); // submenu
  optionBtns[1].props.onMouseDown({ preventDefault() {} }); // disabled
  optionBtns[2].props.onMouseDown({ preventDefault() {} }); // normal
  assert.deepEqual(entered, ["mcp"]);
  assert.deepEqual(selected, ["status"], "disabled item must never invoke onSelect");

  // Verify CSS geometry tokens (726px = calc(100% - 10px), r=16px, max-height: 310px)
  const css = fs.readFileSync(path.join(ROOT, "src/components/ComposerAutocomplete.css"), "utf8");
  assert.match(css, /width:\s*calc\(100%\s*-\s*10px\)/);
  assert.match(css, /max-height:\s*310px/);
  assert.match(css, /border-radius:\s*16px/);
}
console.log("PASS 4: All 7 inline submenus, ComposerAutocomplete interaction guards, and 726px/r=16px/310px CSS tokens");

/* ------------------------------------------------------------------ */
/* 5. Mention Serialization, CollaborationMode & Long Paste Chips      */
/* ------------------------------------------------------------------ */
{
  // Trigger detection
  assert.deepEqual(plain(serialMod.detectComposerTrigger("/comp", 5)), {
    mode: "slash",
    query: "/comp",
    start: 0,
    end: 5,
  });
  assert.deepEqual(plain(serialMod.detectComposerTrigger("check @src/App", 14)), {
    mode: "mention",
    query: "src/App",
    start: 6,
    end: 14,
  });
  assert.deepEqual(plain(serialMod.detectComposerTrigger("use $pdf", 8)), {
    mode: "skill",
    query: "pdf",
    start: 4,
    end: 8,
  });
  assert.equal(serialMod.detectComposerTrigger("email user@example.com", 22), null);
  assert.equal(serialMod.detectComposerTrigger("price$100", 9), null);

  // Structured input[] serialization + deduplication + deleted-token pruning
  const longText = "line\n".repeat(1000);
  assert.equal(serialMod.shouldConvertPasteToChip(longText), true);
  assert.equal(serialMod.shouldConvertPasteToChip("a".repeat(5000)), true);
  assert.equal(serialMod.shouldConvertPasteToChip("a".repeat(4999)), false);
  assert.equal(serialMod.shouldConvertPasteToChip("short text"), false);
  const chip = serialMod.createPastedTextChip(longText, { id: "paste-1", createdAt: 1000 });
  assert.equal(chip.label, "已粘贴的文本.txt");
  assert.equal(chip.lineCount, 1001);

  const built = serialMod.buildComposerTurnInput({
    text: "请结合 @src/App.tsx 和 $pdf 修复问题",
    attachedFiles: [
      { id: "1", name: "App.tsx", path: "d:\\repo\\src\\App.tsx", kind: "file" }, // same Windows file, different case!
      { id: "2", name: "shot.png", path: "D:/repo/shot.png", kind: "image" },
    ],
    pastedTextChips: [chip],
    trackedMentions: [
      { kind: "file", token: "@src/App.tsx", name: "App.tsx", path: "D:/repo/src/App.tsx" },
      { kind: "file", token: "@src/Deleted.tsx", name: "Deleted.tsx", path: "D:/repo/src/Deleted.tsx" },
      { kind: "skill", token: "$pdf", name: "PDF Helper", path: "D:/home/.codex/skills/pdf/SKILL.md" },
    ],
    includeTextElements: true,
  });
  assert.equal(built[0].type, "text");
  assert.deepEqual(plain(built[0].text_elements), []);
  assert.ok(
    built[0].text.includes("请结合 @src/App.tsx 和 [$PDF Helper](D:/home/.codex/skills/pdf/SKILL.md) 修复问题")
  );
  assert.ok(built[0].text.includes("line\nline"));
  assert.deepEqual(plain(built.slice(1)), [
    { type: "mention", name: "App.tsx", path: "d:\\repo\\src\\App.tsx" },
    { type: "localImage", path: "D:/repo/shot.png" },
    { type: "skill", name: "PDF Helper", path: "D:/home/.codex/skills/pdf/SKILL.md" },
  ], "Mentions must deduplicate against attachedFiles case-insensitively, omit removed mentions, and emit SkillUserInput for skills");

  // Collaboration mode payload
  assert.deepEqual(
    plain(serialMod.buildCollaborationModePayload({ planMode: true, model: "gpt-5.4", reasoningEffort: "low" })),
    {
      mode: "plan",
      settings: { model: "gpt-5.4", reasoning_effort: "low", developer_instructions: null },
    }
  );
  assert.deepEqual(
    plain(serialMod.buildCollaborationModePayload({ planMode: false, model: "gpt-5.4", reasoningEffort: null })),
    {
      mode: "default",
      settings: { model: "gpt-5.4", reasoning_effort: null, developer_instructions: null },
    }
  );

  // PastedTextChip UI preview + restore + remove
  reactStub.__reset();
  let restoredText = null;
  let removedChip = false;
  const renderChip = () => {
    reactStub.__beginRender();
    return chipMod.PastedTextChip({
      chip,
      onRemove: () => { removedChip = true; },
      onRestoreToEditor: (t) => { restoredText = t; },
    });
  };
  let tree = renderChip();
  const trigger = allNodes(tree).find((n) => n.props?.className === "composer-pasted-text-trigger");
  trigger.props.onClick();
  tree = renderChip();
  const restoreBtn = allNodes(tree).find((n) => n.props?.className === "composer-pasted-text-restore-btn");
  assert.ok(restoreBtn, "expanded pasted text chip shows restore button");
  assert.equal(nodeText(restoreBtn), "在文本框中显示");
  restoreBtn.props.onClick();
  assert.equal(restoredText, longText);
  const removeBtn = allNodes(tree).find((n) => n.props?.className === "attachment-chip-remove");
  removeBtn.props.onClick();
  assert.equal(removedChip, true);
}
console.log("PASS 5: Trigger detection, mention input[] serialization/dedup, collaborationMode, and PastedTextChip");

/* ------------------------------------------------------------------ */
/* 6. Real RPC Slash Controller (compact/init/review/autoreview/delete/mcp/memories) */
/* ------------------------------------------------------------------ */
{
  const rpcCalls = [];
  const toasts = [];
  const submitted = [];
  const callAppServer = async (method, params) => {
    rpcCalls.push({ method, params });
    if (method === "mcpServerStatus/list") {
      return {
        data: [
          { name: "zeta", authStatus: "notLoggedIn", runtimeStatus: "connected" },
          { name: "alpha", authStatus: "oAuth", runtimeStatus: "connected" },
        ],
        nextCursor: null,
      };
    }
    return {};
  };
  const showToast = (msg, kind) => toasts.push({ msg, kind });

  // /compact while streaming -> danger toast, ZERO RPC
  let res = await controllerMod.executeSlashCommand(
    "compact",
    { threadId: "t1", workspaceRoot: "D:/repo", hasGitRepo: true, isStreaming: true, planMode: false },
    { callAppServer, showToast }
  );
  assert.equal(res.ok, false);
  assert.equal(rpcCalls.length, 0);
  assert.equal(toasts.at(-1).msg, "聊天期间无法使用 Compact");
  assert.equal(toasts.at(-1).kind, "error");

  // /compact idle -> real thread/compact/start
  res = await controllerMod.executeSlashCommand(
    "compact",
    { threadId: "t1", workspaceRoot: "D:/repo", hasGitRepo: true, isStreaming: false, planMode: false },
    { callAppServer, showToast }
  );
  assert.equal(res.ok, true);
  assert.deepEqual(plain(rpcCalls.at(-1)), { method: "thread/compact/start", params: { threadId: "t1" } });

  // /init when AGENTS.md already exists -> skipped toast, NO prompt submitted
  res = await controllerMod.executeSlashCommand(
    "init",
    { threadId: null, workspaceRoot: "D:/repo", hasGitRepo: true, isStreaming: false, planMode: false },
    { callAppServer, showToast, fileExists: async () => true, submitPrompt: (p) => submitted.push(p) }
  );
  assert.equal(res.ok, false);
  assert.equal(submitted.length, 0);
  assert.equal(toasts.at(-1).msg, "此处已存在 AGENTS.md。为避免覆盖，已跳过 /init。");

  // /init when AGENTS.md absent -> Official Repository Guidelines prompt
  res = await controllerMod.executeSlashCommand(
    "init",
    { threadId: null, workspaceRoot: "D:/repo", hasGitRepo: true, isStreaming: false, planMode: false },
    { callAppServer, showToast, fileExists: async () => false, submitPrompt: (p) => submitted.push(p) }
  );
  assert.equal(res.ok, true);
  assert.match(submitted[0], /Title the document "Repository Guidelines"/);

  // /review -> real review/start RPC
  res = await controllerMod.executeSlashCommand(
    "review-mode",
    { threadId: "t1", workspaceRoot: "D:/repo", hasGitRepo: true, isStreaming: false, planMode: false },
    { callAppServer, showToast },
    { target: "baseBranch", baseBranch: "main" }
  );
  assert.equal(res.ok, true);
  assert.deepEqual(plain(rpcCalls.at(-1)), {
    method: "review/start",
    params: { threadId: "t1", delivery: "inline", target: { type: "baseBranch", branch: "main" } },
  });

  // /autoreview -> real thread/approveGuardianDeniedAction RPC
  const approvedIds = [];
  res = await controllerMod.executeSlashCommand(
    "autoreview",
    { threadId: "t1", workspaceRoot: "D:/repo", hasGitRepo: true, isStreaming: false, planMode: false },
    { callAppServer, showToast, onDenialApproved: (id) => approvedIds.push(id) },
    { denial: { id: "den-1", title: "cmd", event: { actionId: "a1" } } }
  );
  assert.equal(res.ok, true);
  assert.deepEqual(plain(rpcCalls.at(-1)), {
    method: "thread/approveGuardianDeniedAction",
    params: { threadId: "t1", event: { actionId: "a1" } },
  });
  assert.deepEqual(approvedIds, ["den-1"]);
  assert.equal(toasts.at(-1).msg, "已记录批准");

  // /delete -> cancel skips RPC; confirm calls thread/delete
  const rpcCountBeforeDelete = rpcCalls.length;
  res = await controllerMod.executeSlashCommand(
    "delete",
    { threadId: "t1", workspaceRoot: "D:/repo", hasGitRepo: true, isStreaming: false, planMode: false },
    { callAppServer, showToast, confirmDeleteThread: async () => false }
  );
  assert.equal(res.ok, false);
  assert.equal(rpcCalls.length, rpcCountBeforeDelete);

  res = await controllerMod.executeSlashCommand(
    "delete",
    { threadId: "t1", workspaceRoot: "D:/repo", hasGitRepo: true, isStreaming: false, planMode: false },
    { callAppServer, showToast, confirmDeleteThread: async () => true }
  );
  assert.equal(res.ok, true);
  assert.deepEqual(plain(rpcCalls.at(-1)), { method: "thread/delete", params: { threadId: "t1" } });

  // /mcp -> paginated mcpServerStatus/list sorted + zh-CN auth labels
  const mcpList = await controllerMod.fetchMcpServerStatusList(callAppServer);
  assert.deepEqual(plain(mcpList.map((s) => [s.name, s.statusLabel, s.authLabel])), [
    ["alpha", "已启用", "已通过身份验证 (OAuth)"],
    ["zeta", "已启用", "未经身份验证"],
  ]);

  // /memories -> thread/memoryMode/set
  await controllerMod.setThreadMemoryMode(callAppServer, "t1", false);
  assert.deepEqual(plain(rpcCalls.at(-1)), {
    method: "thread/memoryMode/set",
    params: { threadId: "t1", mode: "disabled" },
  });

  // /prompts:<id> frontmatter parsing
  const parsed = controllerMod.parseCustomPromptMarkdown(
    "release.md",
    "---\ndescription: Cut a release\nargument-hint: <semver>\n---\nBody"
  );
  assert.deepEqual(plain(parsed), {
    id: "release",
    description: "Cut a release",
    argumentHint: "<semver>",
  });

  // Unsupported /sketch & /feedback refuse to emit fake success toasts
  const toastCountBefore = toasts.length;
  const sketchRes = await controllerMod.executeSlashCommand(
    "sketch",
    { threadId: null, workspaceRoot: null, hasGitRepo: false, isStreaming: false, planMode: false, sketchSupported: false },
    { callAppServer, showToast }
  );
  const feedbackRes = await controllerMod.executeSlashCommand(
    "feedback",
    { threadId: null, workspaceRoot: null, hasGitRepo: false, isStreaming: false, planMode: false, feedbackSupported: false },
    { callAppServer, showToast }
  );
  assert.equal(sketchRes.disabled, true);
  assert.equal(feedbackRes.disabled, true);
  assert.equal(toasts.length, toastCountBefore, "Unsupported commands must not emit fake success toasts");
}
console.log("PASS 6: Real RPC slash controller (/compact, /init, /review, /autoreview, /delete, /mcp, /memories, /prompts, honest guards)");

/* ------------------------------------------------------------------ */
/* 7. ComposerStatusDialog & ComposerMemoriesDialog                    */
/* ------------------------------------------------------------------ */
{
  // Status dialog
  reactStub.__reset();
  let closedStatus = 0;
  const copied = [];
  reactStub.__beginRender();
  const statusTree = statusDialogMod.ComposerStatusDialog({
    isOpen: true,
    onClose: () => { closedStatus++; },
    sessionId: "thr_abc123",
    modelName: "GPT-5.4",
    reasoningEffort: "low",
    connected: true,
    contextUsage: { percent: 28, usedTokens: 56000, contextWindow: 200000 },
    rateLimitRows: [
      { key: "5h", windowDurationMins: 300, usedPercent: 15, resetsAt: "2026-12-01T18:00:00Z" },
    ],
    alertMessage: "5 小时限额上剩余 15%",
    onCopyId: async (id) => { copied.push(id); },
  });
  const statusText = nodeText(statusTree);
  assert.match(statusText, /thr_abc123/);
  assert.match(statusText, /剩余 72%/);
  assert.match(statusText, /56,000/);
  assert.match(statusText, /200K/);
  assert.match(statusText, /5 小时限额/);
  assert.match(statusText, /剩余 85%/);
  assert.match(statusText, /轻度/);

  const copyBtn = allNodes(statusTree).find((n) => n.props?.className === "composer-status-copy-btn");
  await copyBtn.props.onClick();
  assert.deepEqual(copied, ["thr_abc123"]);

  // IME Escape ignored; normal Escape closes
  reactStub.__doc.dispatch("keydown", { key: "Escape", isComposing: true, preventDefault() {}, stopPropagation() {} });
  assert.equal(closedStatus, 0);
  reactStub.__doc.dispatch("keydown", { key: "Escape", isComposing: false, preventDefault() {}, stopPropagation() {} });
  assert.equal(closedStatus, 1);

  // Memories dialog (existing thread -> `使用记忆` disabled; `生成记忆` toggles RPC)
  reactStub.__reset();
  const toggledGen = [];
  reactStub.__beginRender();
  const memTree = memoriesDialogMod.ComposerMemoriesDialog({
    isOpen: true,
    onClose: () => {},
    threadId: "thr_existing",
    useMemories: true,
    generateMemories: true,
    onToggleGenerateMemories: async (next) => { toggledGen.push(next); },
    showImportButton: true,
    importSupported: false,
  });
  const memNodes = allNodes(memTree);
  const switches = memNodes.filter((n) => n.props?.role === "switch");
  assert.equal(switches.length, 2);
  assert.equal(switches[0].props.disabled, true, "Use memories switch disabled on started thread");
  assert.equal(switches[1].props.disabled, false, "Generate memories switch enabled on started thread");
  await switches[1].props.onClick();
  assert.deepEqual(toggledGen, [false]);
  const importBtn = memNodes.find((n) => nodeText(n) === "从 ChatGPT 导入");
  assert.equal(importBtn.props.disabled, true, "Unsupported ChatGPT import button honestly disabled");
}
console.log("PASS 7: ComposerStatusDialog & ComposerMemoriesDialog rendering, copy, IME Escape, and honest disabled states");
console.log("ALL P09 COMPOSER COMMANDS & MENUS VERIFICATIONS PASSED!");
