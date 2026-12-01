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
    fileName: fullPath,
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
    requestAnimationFrame: (fn) => {
      fn();
      return 1;
    },
    cancelAnimationFrame: () => {},
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    localStorage: mocks.__localStorage,
    window: mocks.__window ?? {
      innerWidth: 1280,
      innerHeight: 860,
      devicePixelRatio: 1,
      addEventListener() {},
      removeEventListener() {},
    },
    document: mocks.__document ?? {
      addEventListener() {},
      removeEventListener() {},
    },
    navigator: mocks.__navigator ?? { language: "zh-CN" },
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
      children: children
        .flat(Infinity)
        .filter((c) => c !== null && c !== undefined && c !== false && c !== true),
    }),
    useState(initial) {
      const idx = cursor++;
      if (!(idx in stateSlots)) {
        stateSlots[idx] = typeof initial === "function" ? initial() : initial;
      }
      return [
        stateSlots[idx],
        (val) => {
          stateSlots[idx] =
            typeof val === "function" ? val(stateSlots[idx]) : val;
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
    useLayoutEffect(fn) {
      cursor++;
      fn();
    },
    useMemo(fn) {
      cursor++;
      return fn();
    },
    useCallback(fn) {
      cursor++;
      return fn;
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
    get: (_, key) => (props) => ({
      type: `icon:${String(key)}`,
      props: props ?? {},
      children: [],
    }),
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
  if (typeof node === "object")
    return (node.children ?? []).map(nodeText).join("");
  return "";
};

const plain = (value) => JSON.parse(JSON.stringify(value));

const baseMocks = {
  react: reactStub,
  "./Icons": iconProxy,
  "lucide-react": iconProxy,
  "@tauri-apps/api/core": { invoke: async () => null },
  "@tauri-apps/api/event": { listen: async () => () => {} },
  "@tauri-apps/api/path": {
    homeDir: async () => "C:/Users/tester",
    normalize: async (p) => p,
  },
  "./bridge": {
    callAppServer: async () => ({}),
    isTauriRuntime: () => false,
    tauriInvoke: async () => null,
  },
  "../bridge": {
    callAppServer: async () => ({}),
    isTauriRuntime: () => false,
    tauriInvoke: async () => null,
  },
  "../fsClient": {
    baseNameFsPath: (p) => String(p).split(/[\\/]/).pop() || p,
    getMetadata: async () => null,
    joinFsPath: (...parts) => parts.join("/"),
  },
  "../fuzzyFileSearch": {
    createFuzzyFileSearch: () => ({
      update: () => {},
      dispose: () => {},
    }),
  },
  "./SearchFolderDialog": {
    SearchFolderDialog: () => null,
  },
  __document: reactStub.__doc,
};

const slashMod = loadTsModule("src/slashCommands.ts", baseMocks);
const serialMod = loadTsModule("src/composerInputSerialization.ts", baseMocks);
const controllerMod = loadTsModule("src/composerSlashController.ts", baseMocks);
const autoMod = loadTsModule("src/components/ComposerAutocomplete.tsx", baseMocks);
const statusDialogMod = loadTsModule("src/components/ComposerStatusDialog.tsx", baseMocks);
const memoriesDialogMod = loadTsModule("src/components/ComposerMemoriesDialog.tsx", baseMocks);
const goalModalMod = loadTsModule("src/components/ThreadGoalModal.tsx", baseMocks);
const feedbackDialogMod = loadTsModule("src/components/ComposerFeedbackDialog.tsx", baseMocks);
const quickSearchMod = loadTsModule("src/components/QuickSearchModal.tsx", baseMocks);

/* ------------------------------------------------------------------ */
/* 1. B01: isComposerEmptyForSlash & all 11 requiresEmptyComposer cmds */
/* ------------------------------------------------------------------ */
{
  assert.equal(slashMod.isComposerEmptyForSlash(""), true);
  assert.equal(slashMod.isComposerEmptyForSlash("   "), true);
  assert.equal(slashMod.isComposerEmptyForSlash("/"), true);
  assert.equal(slashMod.isComposerEmptyForSlash("/compact"), true);
  assert.equal(slashMod.isComposerEmptyForSlash("  /review  "), true);
  assert.equal(slashMod.isComposerEmptyForSlash("/prompts:release"), true);
  assert.equal(slashMod.isComposerEmptyForSlash("hello /compact"), false);
  assert.equal(slashMod.isComposerEmptyForSlash("hello world"), false);
  assert.equal(slashMod.isComposerEmptyForSlash("/a/b"), false);
  assert.equal(slashMod.isComposerEmptyForSlash("/compact\nmore"), false);
  assert.equal(slashMod.isComposerEmptyForSlash("/", true), false, "Attachments make composer non-empty");

  const typingSlashThread = slashMod.getVisibleSlashCommands({
    variant: "thread",
    hasActiveThread: true,
    hasProject: true,
    isGitRepo: true,
    composerText: "/comp",
    hasAttachments: false,
    shareAvailable: true,
    customPrompts: [{ id: "release", description: "Release notes", content: "Write release notes" }],
  });

  for (const id of [
    "review-mode",
    "compact",
    "init",
    "new",
    "fork",
    "share",
    "pin",
    "archive",
    "rename",
    "delete",
    "custom-prompt:release",
  ]) {
    assert.ok(
      typingSlashThread.some((c) => c.id === id),
      `B01: ${id} MUST remain visible when typing a standalone /command query`
    );
  }

  const withDraftText = slashMod.getVisibleSlashCommands({
    variant: "thread",
    hasActiveThread: true,
    hasProject: true,
    isGitRepo: true,
    composerText: "fix this bug /",
    hasAttachments: false,
    customPrompts: [{ id: "release", description: "Release notes" }],
  });
  for (const id of ["compact", "review-mode", "init", "delete", "custom-prompt:release"]) {
    assert.equal(
      withDraftText.some((c) => c.id === id),
      false,
      `${id} must be hidden when real draft text precedes /`
    );
  }
}
console.log("PASS 1 (B01): isComposerEmptyForSlash matches Official By8V regex; all 11 requiresEmptyComposer commands visible");

/* ------------------------------------------------------------------ */
/* 2. B02/B10/B13: Complete Context Gating, Dynamic Labels & Boundaries */
/* ------------------------------------------------------------------ */
{
  // Home with Git repo + worktree active
  const homeWorktree = slashMod.getVisibleSlashCommands({
    variant: "home",
    hasActiveThread: false,
    hasProject: true,
    isGitRepo: true,
    repoName: "codex-native",
    useWorktree: true,
    composerText: "/",
    serviceTierId: "ultrafast",
    serviceTierLabel: "超快",
    fastMode: true,
    guardianDenialCount: 2,
    permissionMode: "auto",
  });
  assert.ok(homeWorktree.some((c) => c.id === "local"), "/local visible when Home useWorktree=true");
  const wt = homeWorktree.find((c) => c.id === "worktree");
  assert.equal(wt?.title, "新的 codex-native 工作树");
  assert.equal(wt?.description, "关闭工作树模式");
  assert.ok(homeWorktree.some((c) => c.id === "chat"), "/chat visible on Home with project");
  assert.ok(homeWorktree.some((c) => c.id === "init"), "/init visible on Home with project");
  assert.ok(homeWorktree.some((c) => c.id === "autoreview"), "/autoreview visible with guardianDenialCount>0");

  const fastCmd = homeWorktree.find((c) => c.id === "fast");
  assert.equal(fastCmd?.command, "/ultrafast");
  assert.equal(fastCmd?.title, "超快");
  assert.equal(fastCmd?.description, "关闭 超快 并返回标准速度");

  // /memories has NO non-official inline description (`993845 @265879`)
  const memCmd = homeWorktree.find((c) => c.id === "memories");
  assert.equal(memCmd?.title, "记忆");
  assert.equal(memCmd?.description, "");

  // /feedback enabled by default; /sketch honestly disabled; NO fake /skill command
  const fbCmd = homeWorktree.find((c) => c.id === "feedback");
  assert.equal(fbCmd?.disabled, false);
  const sketchCmd = homeWorktree.find((c) => c.id === "sketch");
  assert.equal(sketchCmd?.disabled, true);
  assert.equal(sketchCmd?.disabledReason, "当前桌面版暂未支持内置绘图画板");
  assert.equal(
    homeWorktree.some((c) => c.id === "skill" || c.id === "skills" || c.command === "/skill"),
    false,
    "Must NEVER invent a fake /skill slash command"
  );

  // Side chat gating: /side, /goal, /pin, /review hidden inside side chat
  const sideChatCmds = slashMod.getVisibleSlashCommands({
    variant: "thread",
    hasActiveThread: true,
    hasProject: true,
    hasGitRepo: true,
    isSideChat: true,
    composerText: "/",
  });
  for (const blocked of ["side", "goal", "pin", "review-mode"]) {
    assert.equal(sideChatCmds.some((c) => c.id === blocked), false, `${blocked} hidden inside side chat`);
  }

  // /goooal regex search & all 9 Official zh-CN reasoning labels
  assert.ok(slashMod.findSlashCommands("/goooal", { variant: "home", composerText: "/goooal" }).some((c) => c.id === "goal"));
  const expectedEfforts = {
    none: "无",
    minimal: "极低",
    low: "轻度",
    medium: "中",
    high: "高",
    xhigh: "极高",
    max: "Max",
    ultra: "Ultra",
    persistent: "持续",
  };
  for (const [k, v] of Object.entries(expectedEfforts)) {
    assert.equal(slashMod.formatReasoningEffortZh(k), v, `Reasoning effort ${k} must map to ${v}`);
  }
}
console.log("PASS 2 (B02/B10/B13): Complete context gating, /memories empty desc, /feedback enabled, /sketch disabled, /goooal, 9 reasoning labels");

/* ------------------------------------------------------------------ */
/* 3. B03: $ Skills Scoring/Labels/Apps, @ Skills Section, SkillUserInput & /skill Empty Hint */
/* ------------------------------------------------------------------ */
{
  const skills = [
    {
      id: "skill-creator",
      name: "skill-creator",
      displayName: "Skill Creator",
      description: "Create new skills",
      shortDescription: "Create or update a skill",
      path: "C:/Users/tester/.codex/skills/.system/skill-creator/SKILL.md",
      dirPath: "C:/Users/tester/.codex/skills/.system/skill-creator",
      installed: true,
      content: "",
      enabled: true,
      scope: "system",
    },
    {
      id: "notion-docs",
      name: "notion-docs",
      displayName: "Notion Docs",
      description: "Write docs in Notion",
      path: "C:/Users/tester/.codex/plugins/notion/skills/notion-docs/SKILL.md",
      dirPath: "C:/Users/tester/.codex/plugins/notion/skills/notion-docs",
      installed: true,
      content: "",
      enabled: true,
      scope: "plugin",
      pluginId: "notion@marketplace",
    },
    {
      id: "repo-deploy",
      name: "repo-deploy",
      displayName: "Repo Deploy",
      description: "Deploy this repository",
      path: "D:/repo/.agents/skills/ops/repo-deploy/SKILL.md",
      dirPath: "D:/repo/.agents/skills/ops/repo-deploy",
      installed: true,
      content: "",
      enabled: true,
      scope: "repo",
    },
    {
      id: "org-sec",
      name: "org-sec",
      displayName: "Org Security",
      description: "Admin policy checks",
      path: "C:/ProgramData/codex/skills/org-sec/SKILL.md",
      dirPath: "C:/ProgramData/codex/skills/org-sec",
      installed: true,
      content: "",
      enabled: true,
      scope: "admin",
    },
    {
      id: "my-local",
      name: "my-local",
      displayName: "My Local Skill",
      description: "Personal helper",
      path: "C:/Users/tester/.codex/skills/my-local/SKILL.md",
      dirPath: "C:/Users/tester/.codex/skills/my-local",
      installed: true,
      content: "",
      enabled: true,
      scope: "user",
    },
    {
      id: "disabled-skill",
      name: "disabled-skill",
      description: "Should be hidden",
      path: "C:/Users/tester/.codex/skills/disabled-skill/SKILL.md",
      dirPath: "C:/Users/tester/.codex/skills/disabled-skill",
      installed: true,
      content: "",
      enabled: false,
      scope: "user",
    },
    {
      id: "private-skill",
      name: "private-skill",
      description: "Should be hidden",
      path: "C:/Users/tester/.codex/skills/private-skill/SKILL.md",
      dirPath: "C:/Users/tester/.codex/skills/private-skill",
      installed: true,
      content: "",
      enabled: true,
      isPublic: false,
      scope: "user",
    },
  ];

  const apps = [
    { id: "github", name: "GitHub", description: "Pull requests", developer: "GitHub", isAccessible: true, isEnabled: true },
    { id: "blocked-app", name: "Blocked", description: "No access", isAccessible: false, isEnabled: true },
    { id: "off-app", name: "DisabledApp", description: "Turned off", isAccessible: true, isEnabled: false },
  ];

  const dollarAll = autoMod.getAutocompleteItems("skill", "", [], [], skills, { apps });
  assert.equal(dollarAll.some((i) => i.id.includes("disabled-skill")), false, "Disabled skill filtered out");
  assert.equal(dollarAll.some((i) => i.id.includes("private-skill")), false, "Non-public skill filtered out");
  assert.equal(dollarAll.some((i) => i.id.includes("blocked-app")), false, "Inaccessible app filtered out");
  assert.equal(dollarAll.some((i) => i.id.includes("off-app")), false, "Disabled app filtered out");

  const labelMap = new Map(dollarAll.map((i) => [i.id, i.rightLabel]));
  assert.equal(labelMap.get("skill:skill-creator"), "内置");
  assert.equal(labelMap.get("skill:notion-docs"), "来自 notion");
  assert.equal(labelMap.get("skill:repo-deploy"), "项目");
  assert.equal(labelMap.get("skill:org-sec"), "由管理员安装");
  assert.equal(labelMap.get("skill:my-local"), "本地文件");
  assert.equal(labelMap.get("skill-app:github"), "GitHub");

  // Prefix +100 boost & `/skills/<rel>/SKILL.md` path match
  const prefixQuery = autoMod.getAutocompleteItems("skill", "skill", [], [], skills, { apps });
  assert.equal(prefixQuery[0].id, "skill:skill-creator", "Prefix match on name ranks #1");
  const relPathQuery = autoMod.getAutocompleteItems("skill", "ops/repo", [], [], skills, { apps });
  assert.equal(relPathQuery[0].id, "skill:repo-deploy", "Matches /skills/<rel>/SKILL.md relative path");

  // `@` / `+` unified menu includes Official `技能` section + P14 agent extension hooks
  const atItems = autoMod.getAutocompleteItems("mention", "", [], [], skills, {
    apps,
    liveAgents: [{ id: "ag-1", name: "Reviewer", role: "worker", status: "正在运行" }],
    customAgents: [{ id: "ca-1", name: "Planner", description: "Planning specialist" }],
  });
  assert.ok(atItems.some((i) => i.section === "技能" && i.id === "ctx-skill:skill-creator"));
  assert.equal(atItems.some((i) => i.id === "ctx-skill:disabled-skill"), false);
  assert.ok(atItems.some((i) => i.section === "在线智能体" && i.title === "Reviewer"));
  assert.ok(atItems.some((i) => i.section === "自定义智能体" && i.title === "Planner"));

  // Loading state in `@` `技能` section
  const atLoading = autoMod.getAutocompleteItems("mention", "", [], [], [], { skillsLoading: true });
  assert.ok(atLoading.some((i) => i.section === "技能" && i.title === "正在加载技能…"));

  // `/` query `/skill` yields 0 commands and renders non-fake empty-state switch button
  assert.equal(slashMod.findSlashCommands("/skill", { variant: "home", composerText: "/skill" }).length, 0);
  assert.equal(slashMod.isSkillIntentSlashQuery("/skills"), true);
  assert.equal(slashMod.isSkillIntentSlashQuery("/技能"), true);
  reactStub.__reset();
  let switchedToDollar = 0;
  reactStub.__beginRender();
  const emptySlashTree = autoMod.ComposerAutocomplete({
    items: [],
    selectedIndex: 0,
    mode: "slash",
    query: "/skill",
    onSelect: () => {},
    onClose: () => {},
    onSwitchToSkillTrigger: () => {
      switchedToDollar += 1;
    },
  });
  const emptyText = nodeText(emptySlashTree);
  assert.match(emptyText, /无命令/);
  assert.match(emptyText, /技能请使用 \$ 或 @ 触发/);
  const switchBtn = allNodes(emptySlashTree).find((n) => n.props?.className === "p11-skill-switch-btn");
  assert.ok(switchBtn, "Empty state renders one-click switch to $ button");
  switchBtn.props.onMouseDown({ preventDefault() {} });
  assert.equal(switchedToDollar, 1);

  // SkillUserInput `{ type: "skill", name, path }` + `[$name](path)` serialization
  const serialized = serialMod.buildComposerTurnInput({
    text: "请用 $skill-creator 帮我创建技能，不要触发 $disabled-skill",
    skills,
    trackedMentions: [
      {
        kind: "skill",
        token: "$skill-creator",
        name: "skill-creator",
        path: "C:/Users/tester/.codex/skills/.system/skill-creator/SKILL.md",
      },
    ],
  });
  assert.equal(serialized[0].type, "text");
  assert.ok(
    serialized[0].text.includes("[$skill-creator](C:/Users/tester/.codex/skills/.system/skill-creator/SKILL.md)")
  );
  assert.deepEqual(plain(serialized.slice(1)), [
    {
      type: "skill",
      name: "skill-creator",
      path: "C:/Users/tester/.codex/skills/.system/skill-creator/SKILL.md",
    },
  ]);

  // Existing `[$name](path)` is recognized without double-wrapping
  const preFormatted = serialMod.buildComposerTurnInput({
    text: "Run [$repo-deploy](D:/repo/.agents/skills/ops/repo-deploy/SKILL.md) now",
    skills,
  });
  assert.equal(
    preFormatted[0].text,
    "Run [$repo-deploy](D:/repo/.agents/skills/ops/repo-deploy/SKILL.md) now"
  );
  assert.deepEqual(plain(preFormatted.slice(1)), [
    {
      type: "skill",
      name: "repo-deploy",
      path: "D:/repo/.agents/skills/ops/repo-deploy/SKILL.md",
    },
  ]);
}
console.log("PASS 3 (B03): $ scoring/labels/apps, @ Skills section, /skill empty-state hint, and SkillUserInput serialization");

/* ------------------------------------------------------------------ */
/* 4. B04/B07/B08: Submenu Search Filtering, /review Branches & /model 1/2/3 */
/* ------------------------------------------------------------------ */
{
  // B07: /review two-section layout with real non-current branches + filtering
  const reviewCtx = {
    currentBranch: "feat/p11",
    defaultBranch: "main",
    gitBranches: ["feat/p11", "main", "release/26.11", "develop"],
  };
  const reviewAll = autoMod.getSubmenuAutocompleteItems("review", "", reviewCtx);
  assert.equal(reviewAll[0].id, "review:uncommitted");
  assert.equal(reviewAll[0].title, "审查未提交的更改");
  const branchItems = reviewAll.filter((i) => i.section === "对照基础分支审查");
  assert.deepEqual(
    plain(branchItems.map((i) => i.title)),
    ["main", "release/26.11", "develop"],
    "Current branch excluded; default branch listed first without duplicates"
  );
  assert.deepEqual(plain(branchItems[1].payload), {
    target: "baseBranch",
    baseBranch: "release/26.11",
  });
  const reviewFiltered = autoMod.getSubmenuAutocompleteItems("review", "release", reviewCtx);
  assert.deepEqual(plain(reviewFiltered.map((i) => i.title)), ["release/26.11"]);

  // B08: /model two-section layout (Recent 1/2/3 when empty + Matching when searching)
  const modelCtx = {
    models: [
      { id: "gpt-5.4", model: "gpt-5.4", displayName: "GPT-5.4", description: "Flagship", isDefault: true },
      { id: "gpt-5.4-mini", model: "gpt-5.4-mini", displayName: "GPT-5.4 Mini", description: "Fast" },
      { id: "o3", model: "o3", displayName: "o3", description: "Reasoning" },
    ],
    recentModels: [
      { model: "gpt-5.4", reasoningEffort: "low", serviceTier: "fast" },
      { model: "o3", reasoningEffort: "high", serviceTier: null },
    ],
    selectedModelId: "gpt-5.4",
    reasoningEffort: "low",
  };
  const modelEmptyQuery = autoMod.getSubmenuAutocompleteItems("model", "", modelCtx);
  assert.equal(modelEmptyQuery.length, 2);
  assert.equal(modelEmptyQuery[0].section, "最近使用的模型");
  assert.equal(modelEmptyQuery[0].leftBadge, "1");
  assert.equal(modelEmptyQuery[0].subtitle, "轻度");
  assert.equal(modelEmptyQuery[0].rightLabel, "快速");
  assert.equal(modelEmptyQuery[1].leftBadge, "2");
  assert.equal(modelEmptyQuery[1].title, "o3");

  const modelSearchQuery = autoMod.getSubmenuAutocompleteItems("model", "mini", modelCtx);
  assert.equal(modelSearchQuery.length, 1);
  assert.equal(modelSearchQuery[0].section, "匹配的模型");
  assert.equal(modelSearchQuery[0].title, "GPT-5.4 Mini");

  // B04: Submenu search input + `1`/`2`/`3` keyboard shortcut in /model submenu
  reactStub.__reset();
  let chosenModel = null;
  let typedSubQuery = null;
  reactStub.__beginRender();
  const subTree = autoMod.ComposerAutocomplete({
    items: modelEmptyQuery,
    selectedIndex: 0,
    mode: "slash",
    activeSubmenu: { id: "model", title: "模型" },
    submenuQuery: "",
    onSubmenuQueryChange: (q) => {
      typedSubQuery = q;
    },
    onSelect: (item) => {
      chosenModel = item.id;
    },
    onClose: () => {},
  });
  const searchInput = allNodes(subTree).find((n) => n.props?.className === "p09-submenu-search-input");
  assert.ok(searchInput, "Submenu renders inline search input");
  searchInput.props.onChange({ currentTarget: { value: "mini" } });
  assert.equal(typedSubQuery, "mini");
  searchInput.props.onKeyDown({
    key: "2",
    nativeEvent: { isComposing: false, keyCode: 50 },
    preventDefault() {},
  });
  assert.equal(chosenModel, modelEmptyQuery[1].id, "Pressing '2' selects 2nd recent model");

  // Fork & autoreview submenu filtering
  assert.equal(autoMod.getSubmenuAutocompleteItems("fork", "工作树", {}).length, 1);
  assert.equal(
    autoMod.getSubmenuAutocompleteItems("autoreview", "push", {
      autoReviewDenials: [
        { id: "1", title: "git push --force", rationale: "force push", event: {} },
        { id: "2", title: "rm -rf /tmp", rationale: "delete", event: {} },
      ],
    }).length,
    1
  );
}
console.log("PASS 4 (B04/B07/B08): Submenu search filtering, /review real branch list, and /model recent 1/2/3 + search");

/* ------------------------------------------------------------------ */
/* 5. B05/B11/B15/B16: Custom Prompt Expansion, Inline Submit, MCP Config Merge, No Double /plan */
/* ------------------------------------------------------------------ */
{
  const parsedWithBody = controllerMod.parseCustomPromptFile(
    "fix-lint.md",
    "---\ndescription: Fix lint errors\nargument-hint: <file>\n---\nPlease inspect and fix all lint errors in the target file.\n",
    "C:/Users/tester/.codex/prompts/fix-lint.md"
  );
  assert.equal(parsedWithBody.id, "fix-lint");
  assert.equal(parsedWithBody.description, "Fix lint errors");
  assert.equal(parsedWithBody.argumentHint, "<file>");
  assert.equal(
    parsedWithBody.content,
    "Please inspect and fix all lint errors in the target file."
  );

  // Official `ht()` expansion
  const expanded = controllerMod.expandCustomPromptInvocation(
    "/prompts:fix-lint src/App.tsx",
    [parsedWithBody]
  );
  assert.equal(expanded.matched, true);
  assert.equal(
    expanded.expandedText,
    "Please inspect and fix all lint errors in the target file.\nsrc/App.tsx"
  );

  // Official inline submit interception order (B11)
  assert.deepEqual(plain(controllerMod.parseInlineSlashSubmit("/rename 新的会话标题")), {
    kind: "rename",
    title: "新的会话标题",
  });
  assert.deepEqual(plain(controllerMod.parseInlineSlashSubmit("/rename")), {
    kind: "rename",
    title: "",
  });
  assert.deepEqual(plain(controllerMod.parseInlineSlashSubmit("/goooal 完成全部单测")), {
    kind: "goal",
    objective: "完成全部单测",
  });
  assert.deepEqual(plain(controllerMod.parseInlineSlashSubmit("/side 解释一下这段代码")), {
    kind: "side",
    prompt: "解释一下这段代码",
  });
  const promptIntent = controllerMod.parseInlineSlashSubmit("/prompts:fix-lint src/main.ts", [parsedWithBody]);
  assert.equal(promptIntent.kind, "custom-prompt");
  assert.equal(
    promptIntent.expandedText,
    "Please inspect and fix all lint errors in the target file.\nsrc/main.ts"
  );
  assert.deepEqual(plain(controllerMod.parseInlineSlashSubmit("/compact")), { kind: "compact" });
  assert.equal(controllerMod.parseInlineSlashSubmit("normal chat text"), null);

  // B15: fetchMcpServerStatusList auto-merges config/read mcp_servers enabled flags
  const mcpRpcLog = [];
  const mcpMerged = await controllerMod.fetchMcpServerStatusList(async (method) => {
    mcpRpcLog.push(method);
    if (method === "config/read") {
      return {
        config: {
          mcp_servers: {
            github: { enabled: true },
            sentry: { enabled: false },
          },
        },
      };
    }
    if (method === "mcpServerStatus/list") {
      return {
        data: [
          { name: "github", authStatus: "oAuth", runtimeStatus: "connected" },
          { name: "sentry", authStatus: "notLoggedIn", runtimeStatus: "connected" },
        ],
        nextCursor: null,
      };
    }
    return {};
  });
  assert.ok(mcpRpcLog.includes("config/read"), "B15: merges config/read enabled flags");
  assert.deepEqual(
    plain(mcpMerged.map((m) => [m.name, m.enabled, m.statusLabel])),
    [
      ["github", true, "已启用"],
      ["sentry", false, "已禁用"],
    ]
  );

  // B16: /plan & /goal must NOT send duplicate thread/settings/update when togglePlanMode is provided
  const planRpcCalls = [];
  let togglePlanCalls = 0;
  await controllerMod.executeSlashCommand(
    "toggle_plan",
    { threadId: "t1", workspaceRoot: "D:/repo", hasGitRepo: true, isStreaming: false, planMode: false },
    {
      callAppServer: async (method, params) => {
        planRpcCalls.push({ method, params });
        return {};
      },
      showToast: () => {},
      togglePlanMode: async () => {
        togglePlanCalls += 1;
      },
    }
  );
  assert.equal(togglePlanCalls, 1);
  assert.equal(planRpcCalls.length, 0, "B16: zero duplicate thread/settings/update RPC when host togglePlanMode handles it");

  // Fallback when togglePlanMode is omitted still sends exactly 1 RPC
  await controllerMod.executeSlashCommand(
    "toggle_plan",
    { threadId: "t1", workspaceRoot: "D:/repo", hasGitRepo: true, isStreaming: false, planMode: false },
    {
      callAppServer: async (method, params) => {
        planRpcCalls.push({ method, params });
        return {};
      },
      showToast: () => {},
    }
  );
  assert.equal(planRpcCalls.length, 1);
  assert.equal(planRpcCalls[0].method, "thread/settings/update");
}
console.log("PASS 5 (B05/B11/B15/B16): Custom prompt ht() expansion, inline slash submit, MCP config merge, zero double /plan RPC");

/* ------------------------------------------------------------------ */
/* 6. B09/B12/B13/B14: Goal zh-CN, Status Bars/Threads, Feedback Dialog & QuickSearchModal */
/* ------------------------------------------------------------------ */
{
  // B09: ThreadGoalModal 100% Official zh-CN
  reactStub.__reset();
  let savedGoal = null;
  let clearedGoal = 0;
  reactStub.__beginRender();
  const goalTree = goalModalMod.ThreadGoalModal({
    isOpen: true,
    onClose: () => {},
    initialObjective: "已有目标",
    isExistingGoal: true,
    onSaveGoal: (obj) => {
      savedGoal = obj;
    },
    onClearGoal: () => {
      clearedGoal += 1;
    },
  });
  const goalText = nodeText(goalTree);
  assert.match(goalText, /编辑目标/);
  assert.match(goalText, /清除目标/);
  assert.match(goalText, /取消/);
  assert.match(goalText, /保存/);
  assert.equal(/Edit goal|Set goal|Cancel|\bSave\b/.test(goalText), false, "Zero untranslated English strings");
  const goalTextarea = allNodes(goalTree).find((n) => n.type === "textarea");
  assert.equal(
    goalTextarea.props.placeholder,
    "描述你的目标，并设定可衡量的预期成果，以取得最佳效果"
  );
  const clearBtn = allNodes(goalTree).find((n) => nodeText(n) === "清除目标");
  clearBtn.props.onClick();
  assert.equal(clearedGoal, 1);
  const formNode = allNodes(goalTree).find((n) => n.type === "form");
  formNode.props.onSubmit({ preventDefault() {} });
  assert.equal(savedGoal, "已有目标");

  // B12: ComposerStatusDialog `████░░░░` visual bar + collapsible relatedThreadIds
  assert.equal(statusDialogMod.formatStatusProgressBar(80), "████████░░");
  assert.equal(statusDialogMod.formatStatusProgressBar(0), "░░░░░░░░░░");
  reactStub.__reset();
  const renderStatus = () => {
    reactStub.__beginRender();
    return statusDialogMod.ComposerStatusDialog({
      isOpen: true,
      onClose: () => {},
      sessionId: "thr_main",
      relatedThreadIds: ["thr_sub_1", "thr_sub_2", "thr_sub_3"],
      contextUsage: { percent: 30, usedTokens: 60000, contextWindow: 200000 },
      rateLimitRows: [{ key: "5h", windowDurationMins: 300, usedPercent: 20, resetsAt: "2026-12-01T20:00:00Z" }],
    });
  };
  let sTree = renderStatus();
  let sText = nodeText(sTree);
  assert.match(sText, /███████░░░/, "Context bar rendered");
  assert.match(sText, /████████░░/, "Rate-limit bar rendered");
  assert.match(sText, /显示另外 2 个聊天/, "Related threads collapsed initially");
  const expandBtn = allNodes(sTree).find((n) => n.props?.className === "composer-status-thread-toggle");
  expandBtn.props.onClick();
  sTree = renderStatus();
  sText = nodeText(sTree);
  assert.match(sText, /thr_sub_3/);
  assert.match(sText, /折叠聊天列表/);

  // B13: ComposerFeedbackDialog real feedback/save + honest upload degradation
  assert.equal(
    feedbackDialogMod.classifyFeedbackUploadError({ code: -32602, message: "feedback requires an authenticated owner" }),
    "permission_denied"
  );
  assert.equal(
    feedbackDialogMod.classifyFeedbackUploadError({ code: -32601, message: "Method not found" }),
    "unsupported"
  );

  reactStub.__reset();
  const fbRpc = [];
  const renderFeedback = (callAppServer, onChooseSavePath) => {
    reactStub.__beginRender();
    return feedbackDialogMod.ComposerFeedbackDialog({
      isOpen: true,
      onClose: () => {},
      threadId: "thr_fb_1",
      callAppServer,
      onChooseSavePath,
    });
  };
  let fbTree = renderFeedback(
    async (method, params) => {
      fbRpc.push({ method, params });
      if (method === "feedback/upload") {
        throw { code: -32602, message: "account policy does not allow cloud feedback export" };
      }
      return {};
    },
    async () => "C:/Temp/diag.zip"
  );
  const saveBtn = allNodes(fbTree).find((n) => nodeText(n) === "保存本地诊断包");
  saveBtn.props.onClick();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(plain(fbRpc[0]), {
    method: "feedback/save",
    params: {
      classification: "bug",
      reason: null,
      includeLogs: true,
      savePath: "C:/Temp/diag.zip",
      threadId: "thr_fb_1",
    },
  });
  const fbForm = allNodes(fbTree).find((n) => n.type === "form");
  await fbForm.props.onSubmit({ preventDefault() {} });
  await new Promise((resolve) => setTimeout(resolve, 10));
  fbTree = renderFeedback(async () => ({}), async () => null);
  assert.match(
    nodeText(fbTree),
    /当前账号或策略暂不支持云端上传反馈/,
    "Honest degradation alert explains policy denial and guides user to local diagnostic export"
  );

  // Cancel save dialog must NOT invoke feedback/save RPC
  const cancelRpc = [];
  const fbCancelTree = renderFeedback(
    async (method, params) => {
      cancelRpc.push({ method, params });
      return {};
    },
    async () => null
  );
  const cancelSaveBtn = allNodes(fbCancelTree).find((n) => nodeText(n) === "保存本地诊断包");
  cancelSaveBtn.props.onClick();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(cancelRpc.length, 0, "Canceled save dialog must not invoke feedback/save");

  // B14: QuickSearchModal context-gating, disabled blocking, submenu routing
  reactStub.__reset();
  const qsSelected = [];
  const qsSubmenus = [];
  reactStub.__beginRender();
  const qsTree = quickSearchMod.QuickSearchModal({
    open: true,
    mode: "root",
    initialQuery: { value: "/" },
    threads: [],
    chatHistoryReady: true,
    pinnedThreadIds: [],
    skills: [],
    getChatProjectLabel: () => undefined,
    onClose: () => {},
    onSelectThread: () => {},
    onSelectFile: () => {},
    onSearchFiles: () => {},
    onSearchChats: () => {},
    onSelectSkill: () => {},
    onNavigateSettings: () => {},
    onNavigateRoute: () => {},
    onStartNewChat: () => {},
    onTriggerCommand: () => {},
    onSelectSlashCommand: (cmd) => qsSelected.push(cmd.id),
    onOpenSlashSubmenu: (cmd) => qsSubmenus.push(cmd.id),
    slashContext: {
      variant: "home",
      hasActiveThread: false,
      hasProject: false,
      composerText: "/",
    },
  });
  const qsOptions = allNodes(qsTree).filter((n) => n.props?.role === "option");
  assert.equal(
    qsOptions.some((n) => nodeText(n).includes("/compact")),
    false,
    "B14: QuickSearchModal respects Home context gating (/compact hidden on Home)"
  );
  const qsSketch = qsOptions.find((n) => nodeText(n).includes("/sketch"));
  assert.ok(qsSketch, "/sketch listed as disabled item");
  assert.equal(qsSketch.props["aria-disabled"], true);
  qsSketch.props.onClick();
  assert.equal(qsSelected.length, 0, "B14: disabled /sketch cannot execute");

  const qsMcp = qsOptions.find((n) => nodeText(n).includes("/mcp"));
  assert.ok(qsMcp, "/mcp listed");
  qsMcp.props.onClick();
  assert.deepEqual(qsSubmenus, ["mcp"], "B14: submenu commands route to onOpenSlashSubmenu");
}
console.log("PASS 6 (B09/B12/B13/B14): GoalModal zh-CN, StatusDialog bars/threads, FeedbackDialog RPCs, QuickSearchModal guards");

/* ------------------------------------------------------------------ */
/* 7. Phase 1B: ComposerBox.tsx End-to-End Wiring (B01/B02/B04/B07/B08/B09/Side) */
/* ------------------------------------------------------------------ */
{
  const memStorage = new Map();
  const fakeStorage = {
    getItem: (k) => (memStorage.has(k) ? memStorage.get(k) : null),
    setItem: (k, v) => memStorage.set(k, String(v)),
    removeItem: (k) => memStorage.delete(k),
    clear: () => memStorage.clear(),
  };

  const composerBoxMod = loadTsModule("src/components/ComposerBox.tsx", {
    ...baseMocks,
    "react-dom": { createPortal: (c) => c },
    "./ImageLightbox": { ImageLightbox: () => null },
    "./AppshotAttachment": { AppshotAttachment: () => null },
    "./WorkModelPicker": { WorkModelPicker: () => null },
    "./ModelSelector": { ModelSelector: () => null },
    __localStorage: fakeStorage,
  });

  // Helper to mount and re-render ComposerBox with mutable props
  let boxProps;
  const renderBox = () => {
    reactStub.__beginRender();
    return composerBoxMod.ComposerBox(boxProps);
  };

  const findAutocompleteEl = (tree) =>
    allNodes(tree).find((n) => typeof n.type === "function" && n.type.name === "ComposerAutocomplete") ??
    allNodes(tree).find((n) => n.props && "onEnterSubmenu" in n.props && "onBackSubmenu" in n.props);

  // Test 7A: B01 + B02 — typing `/` in Thread shows all 11 requiresEmptyComposer commands + context fields!
  reactStub.__reset();
  const callOrder = [];
  const selectedConfigs = [];
  boxProps = {
    dictationSessionKey: "s1",
    composerEnterBehavior: "enter",
    variant: "thread",
    hasActiveThread: true,
    promptInput: "",
    onPromptInputChange: (val) => {
      boxProps.promptInput = val;
    },
    onSendMessage: () => {},
    onQueueMessage: () => {},
    isStreaming: false,
    workspaces: [{ id: "w1", label: "demo", path: "D:/demo", active: true, hasAgentsMd: false }],
    activeWorkspace: { id: "w1", label: "demo", path: "D:/demo", active: true, hasAgentsMd: false },
    onSelectWorkspace: () => {},
    onPickNewFolder: () => {},
    gitStatus: {
      isGitRepo: true,
      root: "D:/demo",
      branch: "feat/p11",
      defaultBranch: "main",
      upstreamRef: null,
      commitsAhead: 0,
      clean: true,
      additions: 0,
      deletions: 0,
      filesChanged: 0,
      entries: [],
    },
    gitBranches: ["feat/p11", "main", "release/v2"],
    onSwitchBranch: () => {},
    onCreateBranch: () => {},
    useWorktree: false,
    onSetUseWorktree: () => {},
    permissionMode: "auto",
    onSelectPermissionMode: () => {},
    models: [
      { id: "gpt-5.4", model: "gpt-5.4", displayName: "GPT-5.4", description: "Default", isDefault: true },
      { id: "gpt-5.4-mini", model: "gpt-5.4-mini", displayName: "GPT-5.4 Mini", description: "Fast" },
    ],
    selectedModelId: "gpt-5.4",
    defaultModelSelected: true,
    onSelectModel: () => {},
    reasoningEffort: "low",
    onSelectReasoningEffort: () => {},
    fastMode: false,
    onToggleFastMode: () => {},
    onSelectConfiguration: (cfg) => selectedConfigs.push(cfg),
    planMode: true,
    onTogglePlanMode: () => {
      callOrder.push("togglePlan");
      boxProps.planMode = !boxProps.planMode;
    },
    attachedFiles: [],
    onAttachFiles: () => {},
    onRemoveAttachedFile: () => {},
    workspaceFiles: [],
    workspaceFileHits: [],
    skills: [
      {
        id: "skill-creator",
        name: "skill-creator",
        displayName: "Skill Creator",
        description: "Create skills",
        path: "C:/home/.codex/skills/.system/skill-creator/SKILL.md",
        dirPath: "C:/home/.codex/skills/.system/skill-creator",
        installed: true,
        content: "",
        enabled: true,
        scope: "system",
      },
    ],
    contextUsagePercent: 38,
    autoReviewDenials: [{ id: "den-1", title: "rm -rf /tmp", rationale: "unsafe", event: {} }],
    customPrompts: [{ id: "release", description: "Cut release", content: "Prepare release notes" }],
    onOpenGoal: () => {
      callOrder.push("openGoal");
    },
    onSlashAction: () => {},
  };

  let tree = renderBox();
  const textarea = () => allNodes(tree).find((n) => n.type === "textarea");

  // Type "/" -> B01 must NOT hide requiresEmptyComposer commands!
  textarea().props.onChange({ target: { value: "/", selectionStart: 1 } });
  tree = renderBox();
  let ac = findAutocompleteEl(tree);
  assert.ok(ac, "Typing '/' opens ComposerAutocomplete");
  const slashIds = new Set(ac.props.items.map((i) => i.id));
  for (const id of [
    "compact",
    "review-mode",
    "init",
    "new",
    "fork",
    "pin",
    "archive",
    "rename",
    "delete",
    "autoreview",
    "custom-prompt:release",
    "feedback",
  ]) {
    assert.ok(slashIds.has(id), `ComposerBox B01/B02: ${id} MUST be visible after typing '/'`);
  }
  assert.equal(
    ac.props.items.find((i) => i.id === "compact")?.subtitle,
    "压缩此聊天的上下文（已使用 38%）",
    "B02: contextUsagePercent flows to /compact"
  );

  // Test 7B: B04 + B07 — enter /review submenu, keep it open while typing, filter real branches!
  const reviewItem = ac.props.items.find((i) => i.id === "review-mode");
  ac.props.onEnterSubmenu(reviewItem);
  tree = renderBox();
  ac = findAutocompleteEl(tree);
  assert.equal(ac.props.activeSubmenu?.id, "review");
  assert.deepEqual(
    plain(ac.props.items.filter((i) => i.section === "对照基础分支审查").map((i) => i.title)),
    ["main", "release/v2"],
    "B07: /review lists real non-current gitBranches"
  );
  // Typing in textarea inside submenu MUST NOT close submenu (B04)!
  textarea().props.onChange({ target: { value: "/ release", selectionStart: 9 } });
  tree = renderBox();
  ac = findAutocompleteEl(tree);
  assert.equal(ac.props.activeSubmenu?.id, "review", "B04: typing must keep activeSubmenu open");
  assert.equal(ac.props.submenuQuery, "release");
  assert.deepEqual(plain(ac.props.items.map((i) => i.title)), ["release/v2"]);

  // Also test submenu search input callback
  ac.props.onSubmenuQueryChange("main");
  tree = renderBox();
  ac = findAutocompleteEl(tree);
  assert.deepEqual(plain(ac.props.items.map((i) => i.title)), ["main"]);

  // Back out of submenu, test B09: /goal exits planMode BEFORE opening goal dialog!
  ac.props.onBackSubmenu();
  tree = renderBox();
  ac = findAutocompleteEl(tree);
  const goalItem = ac.props.items.find((i) => i.id === "goal");
  ac.props.onSelect(goalItem);
  tree = renderBox();
  assert.deepEqual(callOrder, ["togglePlan", "openGoal"], "B09: /goal exits planMode before opening goal modal");

  // Test 7C: B08 — /model submenu persists recent config to localStorage & handles 1/2/3 shortcut!
  textarea().props.onChange({ target: { value: "/", selectionStart: 1 } });
  tree = renderBox();
  ac = findAutocompleteEl(tree);
  const modelCmd = ac.props.items.find((i) => i.id === "model");
  ac.props.onEnterSubmenu(modelCmd);
  tree = renderBox();
  ac = findAutocompleteEl(tree);
  const miniOption = ac.props.items.find((i) => i.id === "model:gpt-5.4-mini");
  ac.props.onSelect(miniOption);
  tree = renderBox();
  assert.equal(selectedConfigs.length, 1);
  assert.equal(selectedConfigs[0].model, "gpt-5.4-mini");
  assert.ok(fakeStorage.getItem("codex:recent-models:v1")?.includes("gpt-5.4-mini"), "B08: persisted to codex:recent-models:v1");

  // Re-open /model submenu: recent section with badge "1" appears, pressing "1" selects it!
  textarea().props.onChange({ target: { value: "/", selectionStart: 1 } });
  tree = renderBox();
  ac = findAutocompleteEl(tree);
  ac.props.onEnterSubmenu(ac.props.items.find((i) => i.id === "model"));
  tree = renderBox();
  ac = findAutocompleteEl(tree);
  assert.equal(ac.props.items[0].section, "最近使用的模型");
  assert.equal(ac.props.items[0].leftBadge, "1");
  textarea().props.onKeyDown({
    key: "1",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    nativeEvent: { isComposing: false, keyCode: 49 },
    currentTarget: { selectionStart: 1, selectionEnd: 1 },
    preventDefault() {},
    stopPropagation() {},
  });
  tree = renderBox();
  assert.equal(selectedConfigs.length, 2, "B08: pressing '1' in empty-query /model selects 1st recent model");

  // Test 7D: B03 — typing /skill -> onSwitchToSkillTrigger switches input to "$" and opens $ skills!
  textarea().props.onChange({ target: { value: "/skill", selectionStart: 6 } });
  tree = renderBox();
  ac = findAutocompleteEl(tree);
  assert.equal(ac.props.items.length, 0);
  ac.props.onSwitchToSkillTrigger();
  tree = renderBox();
  assert.equal(boxProps.promptInput, "$");
  ac = findAutocompleteEl(tree);
  assert.equal(ac.props.mode, "skill");
  assert.equal(ac.props.items[0].id, "skill:skill-creator");

  // Test 7E: P13 side placement hides utility bar cleanly!
  boxProps.placement = "side";
  tree = renderBox();
  assert.equal(
    allNodes(tree).some((n) => n.props?.["data-testid"] === "composer-utility-bar-inline"),
    false,
    "placement='side' hides Thread utility bar"
  );
}
console.log("PASS 7 (Phase 1B ComposerBox): B01/B02/B03/B04/B07/B08/B09 + side placement all verified end-to-end");

/* ------------------------------------------------------------------ */
/* 8. Phase 2: src/App.tsx End-to-End P11 Integration Verification    */
/* ------------------------------------------------------------------ */
{
  const appSource = fs.readFileSync(path.join(ROOT, "src/App.tsx"), "utf8");
  const appAst = ts.createSourceFile("src/App.tsx", appSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

  const declMap = new Map();
  const visitApp = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      declMap.set(node.name.text, node.initializer.getText(appAst));
    }
    ts.forEachChild(node, visitApp);
  };
  visitApp(appAst);

  // 8A (B03): Authoritative skills/list RPC on Home + workspace + SKILLS_CHANGED
  assert.ok(declMap.has("refreshSkills"), "App.tsx defines refreshSkills");
  const refreshSkillsSrc = declMap.get("refreshSkills");
  assert.match(refreshSkillsSrc, /listSkills\(cwd \? \[cwd\] : undefined, forceReload\)/, "B03: skills/list works on Home (undefined cwds) and workspace");
  assert.match(refreshSkillsSrc, /flattenSkills\(response\)/, "B03: flattens skills/list response");
  assert.match(refreshSkillsSrc, /setSkillsLoading\(true\)/, "B03: exposes skillsLoading state");
  assert.match(appSource, /NOTIFICATION\.SKILLS_CHANGED[\s\S]{0,120}refreshSkills\(true\)/, "B03: SKILLS_CHANGED triggers forceReload");

  // 8B (B05): Custom prompts loaded via prompts_list_local on mount & window focus
  assert.ok(declMap.has("refreshCustomPrompts"), "App.tsx defines refreshCustomPrompts");
  assert.match(declMap.get("refreshCustomPrompts"), /prompts_list_local/, "B05: invokes prompts_list_local");
  assert.match(appSource, /addEventListener\("focus", onFocus\)[\s\S]{0,120}removeEventListener\("focus", onFocus\)/, "B05: refreshes custom prompts on window focus");

  // 8C (B11): Inline slash submit interception in handleSendMessage
  const sendSrc = declMap.get("handleSendMessage") ?? "";
  assert.match(sendSrc, /parseInlineSlashSubmit\(rawText, customPrompts\)/, "B11: intercepts inline slash commands before turn/start");
  assert.match(sendSrc, /inlineSlash\.kind === "rename"[\s\S]*?thread\/name\/set[\s\S]*?prevDraft/, "B11: /rename <title> calls thread/name/set and restores draft on error");
  assert.match(sendSrc, /inlineSlash\.kind === "goal"[\s\S]*?planModeRef\.current[\s\S]*?handleTogglePlanMode/, "B09/B11: /goal exits Plan Mode before saving/opening goal");
  assert.match(sendSrc, /inlineSlash\.kind === "side"[\s\S]*?handleOpenSideChat/, "B11: /side routes to handleOpenSideChat(prompt)");
  assert.match(sendSrc, /inlineSlash\.kind === "compact"[\s\S]*?聊天期间无法使用 Compact[\s\S]*?handleCompactThread/, "B11: bare /compact enforces streaming guard and calls handleCompactThread");
  assert.match(sendSrc, /inlineSlash\.kind === "custom-prompt"[\s\S]*?effectiveRawText = inlineSlash\.expandedText/, "B05/B11: /prompts:<id> expands before turn/start");

  // 8D (B06): handleForkThread creates real worktree when forkMode === "worktree"
  const forkSrc = declMap.get("handleForkThread") ?? "";
  assert.match(forkSrc, /forkMode: "local" \| "worktree" = "local"/, "B06: handleForkThread accepts forkMode");
  assert.match(forkSrc, /forkMode === "worktree"[\s\S]*?createWorktree\(/, "B06: forkMode='worktree' creates real worktree");
  assert.match(forkSrc, /forkParams: forkCwd \? \{ cwd: forkCwd \} : undefined/, "B06: passes newly created worktree cwd to forkFromTurn");
  assert.match(declMap.get("handleSlashAction") ?? "", /forkThread:[\s\S]*?handleForkThread\(undefined, forkMode\)/, "B06: slash fork passes forkMode");

  // 8E (B08): Mid-conversation model switch warning toast
  const modelWarnSrc = declMap.get("notifyMidConversationModelChange") ?? "";
  assert.match(modelWarnSrc, /turnsRef\.current\.length === 0/, "B08: only warns when turns exist");
  assert.match(
    modelWarnSrc,
    /在对话中途更改模型会降低性能。为获得最佳体验，请开始新会话，或切换回 \$\{previousLabel\}。/,
    "B08: exact Official zh-CN mid-conversation model switch toast"
  );

  // 8F (B15): /mcp merges config/read enabled flags
  const mcpOpenSrc = declMap.get("handleOpenMcpSubmenu") ?? "";
  assert.match(mcpOpenSrc, /fetchMcpServerStatusList\(callAppServer, undefined, \{\s*mergeConfigRead: true,\s*cwd: activeCwd,\s*\}\)/, "B15: /mcp merges config/read");

  // 8G (B12): /status refreshes rateLimits & mounts in BOTH QuickChat and Main window
  assert.match(declMap.get("handleSlashAction") ?? "", /openStatusDialog:[\s\S]*?refreshRateLimits\(\)/, "B12: refreshes account/rateLimits/read when opening /status");
  assert.equal((appSource.match(/\{renderStatusDialog\(\)\}/g) ?? []).length, 2, "B12: ComposerStatusDialog mounted in both QuickChat and Main window");
  assert.match(declMap.get("renderStatusDialog") ?? "", /relatedThreadIds=\{threadRelatedIds\}/, "B12: passes relatedThreadIds to ComposerStatusDialog");

  // 8H (B10): /memories thread sync & rollback on RPC error
  assert.match(appSource, /const previous = threadGenerateMemories;[\s\S]*?setThreadMemoryMode\(callAppServer, activeThreadId, next\)[\s\S]*?catch[\s\S]*?setThreadGenerateMemories\(previous\);[\s\S]*?throw error;/, "B10: rolls back generateMemories on RPC error and rethrows");

  // 8I (B13): /feedback enabled and ComposerFeedbackDialog mounted
  assert.equal(/feedbackSupported:\s*false/.test(appSource), false, "B13: no hardcoded feedbackSupported: false remaining in App.tsx");
  assert.match(declMap.get("handleSlashAction") ?? "", /feedbackSupported: true/, "B13: feedbackSupported enabled");
  assert.match(declMap.get("handleSlashAction") ?? "", /openFeedbackDialog:[\s\S]*?setShowFeedbackDialog\(true\)/, "B13: opens real ComposerFeedbackDialog");
  assert.equal((appSource.match(/\{renderFeedbackDialog\(\)\}/g) ?? []).length, 2, "B13: ComposerFeedbackDialog mounted in both QuickChat and Main window");

  // 8J (B14): QuickSearchModal wired with slashContext, onOpenSlashSubmenu & disabled guard
  assert.match(appSource, /slashContext=\{quickSearchSlashContext\}/, "B14: passes slashContext to QuickSearchModal");
  assert.match(appSource, /onOpenSlashSubmenu=\{\(command\) =>/, "B14: wires onOpenSlashSubmenu on QuickSearchModal");
  assert.match(appSource, /onSelectSlashCommand=\{\(command\) => \{\s*if \(command\.disabled\) return;/, "B14: blocks disabled slash commands in QuickSearchModal");

  // 8K (B02/B07): Both renderThreadComposer & Home ComposerBox receive all P11 context props
  const threadComposerSrc = declMap.get("renderThreadComposer") ?? "";
  for (const prop of [
    "isWorktreeThread={threadIsWorktree}",
    "contextUsagePercent={threadContextUsagePercent}",
    "guardianDenialCount={threadGuardianDenialCount}",
    "skillsLoading={skillsLoading}",
    "plugins={composerPlugins}",
    "apps={composerApps}",
    "customPrompts={customPrompts}",
    "onOpenGoalDialog={openGoalModal}",
  ]) {
    assert.ok(threadComposerSrc.includes(prop), `renderThreadComposer passes ${prop}`);
  }
  const homeDockStart = appSource.indexOf('<div className="home-composer-dock">');
  const homeDockEnd = appSource.indexOf("/* ── Active Local Conversation");
  const homeSection = appSource.slice(homeDockStart, homeDockEnd);
  for (const prop of [
    "isWorktreeThread={false}",
    "contextUsagePercent={null}",
    "guardianDenialCount={0}",
    "skillsLoading={skillsLoading}",
    "plugins={composerPlugins}",
    "apps={composerApps}",
    "customPrompts={customPrompts}",
    "onOpenGoalDialog={openGoalModal}",
  ]) {
    assert.ok(homeSection.includes(prop), `Home ComposerBox passes ${prop}`);
  }
}
console.log("PASS 8 (Phase 2 App.tsx Integration): B02/B03/B05/B06/B07/B08/B10/B11/B12/B13/B14/B15 all wired & verified");
console.log("ALL P11 SLASH & SKILLS PHASE 1A + 1B + 2 VERIFICATIONS PASSED!");
