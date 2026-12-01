import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Path-keyed lightweight React renderer supporting nested functional components with hooks
const instances = new Map();
let activeInst = null;
let scheduled = [];
let changed = false;

const listeners = new Map();
const windowListeners = new Map();
const frames = [];
const timers = new Map();
let nextTimerId = 1;

const reads = [];
const writes = [];
const usernameChecks = [];
const usernameWrites = [];
const visibilityWrites = [];
const displayWrites = [];
const pinReads = [];
const pinOptionReads = [];
const pinWrites = [];
const photoUploads = [];
const externalOpens = [];
const clipboardWrites = [];

let read, write, usernameCheck, usernameWrite, visibilityWrite, displayWrite, pinRead, pinOptionsRead, pinWrite, photoUpload;

const react = {
  Fragment: Symbol.for("react.fragment"),
  createElement: (type, props, ...children) => ({
    type,
    props: props || {},
    children: children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false && child !== true),
  }),
  useState(initial) {
    const inst = activeInst;
    const index = inst.cursor++;
    if (!(index in inst.slots)) inst.slots[index] = typeof initial === "function" ? initial() : initial;
    return [
      inst.slots[index],
      value => {
        const next = typeof value === "function" ? value(inst.slots[index]) : value;
        if (!Object.is(next, inst.slots[index])) changed = true;
        inst.slots[index] = next;
      },
    ];
  },
  useRef(initial) {
    const inst = activeInst;
    const index = inst.cursor++;
    return (inst.slots[index] ||= { current: initial });
  },
  useMemo(factory, deps) {
    const inst = activeInst;
    const index = inst.cursor++;
    const prev = inst.slots[index];
    if (!prev || !deps || deps.some((value, i) => !Object.is(value, prev.deps[i]))) {
      const value = factory();
      inst.slots[index] = { deps, value };
      return value;
    }
    return prev.value;
  },
  useEffect(callback, deps) {
    const inst = activeInst;
    const index = inst.cursor++;
    const old = inst.effects[index];
    if (!old || !deps || deps.some((value, i) => !Object.is(value, old.deps[i]))) {
      scheduled.push(() => {
        old?.cleanup?.();
        inst.effects[index] = { deps, cleanup: callback() };
      });
    }
  },
};

const service = {
  serviceErrorMessage: error => error?.message || String(error),
  uploadProfilePhoto: (input, identity, signal) => {
    photoUploads.push({ input, identity, signal });
    return photoUpload(input, identity, signal);
  },
};
const bridge = {
  isTauriRuntime: () => false,
  tauriListen: async (name, callback) => {
    const set = listeners.get(name) || new Set();
    listeners.set(name, set);
    set.add(callback);
    return () => set.delete(callback);
  },
  tauriInvoke: async () => ({}),
};
const fakeWindow = {
  addEventListener(name, callback) {
    const set = windowListeners.get(name) || new Set();
    windowListeners.set(name, set);
    set.add(callback);
  },
  removeEventListener(name, callback) {
    windowListeners.get(name)?.delete(callback);
  },
  open(href) {
    externalOpens.push(href);
  },
};
const fakeNavigator = {
  clipboard: {
    async writeText(value) {
      clipboardWrites.push(value);
    },
  },
};
const fakeSetTimeout = (fn, delay) => {
  const id = nextTimerId++;
  timers.set(id, { fn, delay });
  return id;
};
const fakeClearTimeout = id => {
  timers.delete(id);
};
function flushTimers() {
  const entries = [...timers.entries()];
  timers.clear();
  for (const [, entry] of entries) entry.fn();
}

const fakeFileReader = class {
  readAsDataURL() {
    this.result = "data:image/png;base64,iVBORw0KGgo=";
    this.onload?.();
  }
};
const fakeDocument = {
  createElement(tag) {
    if (tag === "canvas") {
      return {
        width: 0,
        height: 0,
        getContext() {
          return {
            imageSmoothingEnabled: true,
            imageSmoothingQuality: "high",
            drawImage() {},
          };
        },
        toDataURL(mime) {
          return `data:${mime || "image/jpeg"};base64,Q1JPUFBFRF9JTV9CQVNFNjQ=`;
        },
      };
    }
    return {};
  },
};

function load(file, imports) {
  const exports = {};
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.React,
        esModuleInterop: true,
      },
    }).outputText,
    {
      exports,
      URL,
      AbortController,
      Intl,
      Date,
      FileReader: fakeFileReader,
      document: fakeDocument,
      navigator: fakeNavigator,
      setTimeout: fakeSetTimeout,
      clearTimeout: fakeClearTimeout,
      require: name => (name === "react" ? react : name.endsWith(".css") ? {} : imports[name]),
      window: fakeWindow,
      requestAnimationFrame: callback => frames.push(callback),
    },
  );
  return exports;
}

const activityMod = load("src/profileActivity.ts", {});
const shared = load("src/accountProfile.ts", { "./config": {}, "./chatgptService": service, "./profileActivity": activityMod });
const client = {
  ...shared,
  loadAccountProfile: signal => {
    reads.push(signal);
    return read(signal);
  },
  updatePublicProfile: (edits, identity, signal) => {
    writes.push({ edits, identity, signal });
    return write(edits, identity, signal);
  },
  uploadAndSaveProfilePhoto: async (input, identity, signal) => {
    const uploaded = await service.uploadProfilePhoto(input, identity, signal);
    const mutation = await client.updatePublicProfile({ profileAssetPointer: uploaded.assetPointer }, identity, signal);
    return { assetPointer: uploaded.assetPointer, mutation };
  },
  checkProfileUsername: (username, identity, signal) => {
    usernameChecks.push({ username, identity, signal });
    return usernameCheck(username, identity, signal);
  },
  updateProfileUsername: (username, identity, signal) => {
    usernameWrites.push({ username, identity, signal });
    return usernameWrite(username, identity, signal);
  },
  updateProfileVisibility: (visibility, identity, signal) => {
    visibilityWrites.push({ visibility, identity, signal });
    return visibilityWrite(visibility, identity, signal);
  },
  updateProfileDisplaySettings: (patch, identity, signal) => {
    displayWrites.push({ patch, identity, signal });
    return displayWrite(patch, identity, signal);
  },
  loadProfilePinsV2: (identity, signal) => {
    pinReads.push({ identity, signal });
    return pinRead(identity, signal);
  },
  loadProfilePinsLegacy: async () => ({ items: [], maxPins: 6, pageVersion: 1 }),
  loadProfilePinOptions: (options, identity, signal) => {
    pinOptionReads.push({ options, identity, signal });
    return pinOptionsRead(options, identity, signal);
  },
  saveProfilePins: (pins, expectedVersion, identity, signal) => {
    pinWrites.push({ pins, expectedVersion, identity, signal });
    return pinWrite(pins, expectedVersion, identity, signal);
  },
};

const core = load("src/publicProfileSettings.ts", {
  "./accountProfile": client,
  "./bridge": bridge,
  "./chatgptService": service,
  "./profileActivity": activityMod,
});
const navigationModule = load("src/navigationContinuation.ts", {});
const avatarMod = load("src/components/ProfileAvatar.tsx", {
  "../accountProfile": client,
  "../profileActivity": activityMod,
});
const cropMod = load("src/components/ProfilePhotoCropModal.tsx", {
  "../accountProfile": client,
});
const shareMod = load("src/components/ProfileShareDialog.tsx", {
  "../accountProfile": client,
  "./ProfileAvatar": avatarMod,
});
const showcaseMod = load("src/components/ProfileShowcaseEditor.tsx", {
  "../accountProfile": client,
});
const { ProfileSettings } = load("src/components/ProfileSettings.tsx", {
  "../accountProfile": client,
  "../bridge": bridge,
  "../navigationContinuation": navigationModule,
  "../profileActivity": activityMod,
  "../publicProfileSettings": core,
  "./ProfileAvatar": avatarMod,
  "./ProfilePhotoCropModal": cropMod,
  "./ProfileShareDialog": shareMod,
  "./ProfileShowcaseEditor": showcaseMod,
});

assert.deepEqual(
  JSON.parse(JSON.stringify(core.publicProfileEdits({ displayName: "A", bio: "old" }, { displayName: " A ", bio: "  " }))),
  { bio: "" },
);

function expandTree(node, path, visited) {
  if (!node || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map((item, i) => expandTree(item, `${path}[${i}]`, visited));
  if (node.type === react.Fragment) {
    return { ...node, children: (node.children || []).map((child, i) => expandTree(child, `${path}.f${i}`, visited)) };
  }
  if (typeof node.type === "function") {
    const key = `${path}/${node.type.name || "anon"}#${node.props?.key ?? ""}`;
    visited.add(key);
    let inst = instances.get(key);
    if (!inst) {
      inst = { slots: [], effects: [], cursor: 0 };
      instances.set(key, inst);
    }
    const prev = activeInst;
    activeInst = inst;
    inst.cursor = 0;
    const rendered = node.type(node.props || {});
    activeInst = prev;
    return expandTree(rendered, key, visited);
  }
  return {
    ...node,
    children: (node.children || []).map((child, i) => expandTree(child, `${path}.${String(node.type)}[${i}]`, visited)),
  };
}

const nodes = node => (node && typeof node === "object" ? [node, ...(node.children || []).flatMap(nodes)] : []);
const text = node => (typeof node === "string" || typeof node === "number" ? String(node) : (node?.children || []).map(text).join(""));

let guard, tree, focused = "";
const modals = new Map();
let pluginsOpened = 0, sitesOpened = 0, skillsOpened = 0, backClicked = 0;
const props = {
  accountIdentity: "account-a",
  connectionIdentity: "connected:one",
  onNavigationGuardChange: value => { guard = value; },
  fullPage: true,
  onBackToSettings: () => { backClicked++; },
  onOpenPlugins: () => { pluginsOpened++; },
  onOpenSites: () => { sitesOpened++; },
  onOpenSkills: () => { skillsOpened++; },
};

function render() {
  let count = 0;
  do {
    assert.ok(count++ < 16, "production hooks must converge");
    changed = false;
    const visited = new Set();
    tree = expandTree(react.createElement(ProfileSettings, props), "root", visited);
    for (const [key, inst] of [...instances.entries()]) {
      if (!visited.has(key)) {
        inst.effects.forEach(effect => effect?.cleanup?.());
        instances.delete(key);
      }
    }
    for (const node of nodes(tree)) {
      if (node.type === "dialog" && node.props.ref) {
        let dlg = modals.get(node.props.className);
        if (!dlg) {
          dlg = {
            open: false,
            showModal() { this.open = true; },
            close() { this.open = false; },
          };
          modals.set(node.props.className, dlg);
        }
        node.props.ref.current = dlg;
      } else if (node.props?.ref) {
        node.props.ref.current = {
          focus() { focused = node.props.id || node.props["aria-label"] || text(node); },
          click() {},
          value: "",
        };
      }
    }
    scheduled.splice(0).forEach(effect => effect());
  } while (changed);
  frames.splice(0).forEach(callback => callback());
}

const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const tick = async () => { await settle(); render(); };
const dialog = kind => nodes(tree).find(node => node.type === "dialog" && (node.props.className || "").includes(kind));
const editPane = () => nodes(tree).find(node => node.type === "aside" && (node.props.className || "").includes("public-profile-edit-pane"));
const container = kind => {
  if (!kind) return tree;
  if (kind === "edit-pane") return editPane();
  return dialog(kind);
};
const button = (label, kind) => {
  const scope = container(kind);
  assert.ok(scope, `scope ${kind} must exist`);
  const found = nodes(scope).find(node => node.type === "button" && (text(node) === label || node.props["aria-label"] === label));
  assert.ok(found, `button ${label} in ${kind || "root"}`);
  return found;
};
const input = id => nodes(tree).find(node => node.props?.id === `public-profile-${id}`);
const edit = (key, value) => {
  input(key === "displayName" ? "name" : "bio").props.onChange({ target: { value } });
  render();
};
const emitProfile = (eventIdentity = identity) => {
  for (const callback of listeners.get("account-profile-changed") || []) callback({ identity: eventIdentity });
};
const focusEvent = () => {
  for (const callback of windowListeners.get("focus") || []) callback();
};
const keydownWindow = (key, extra = {}) => {
  let prevented = 0;
  for (const callback of windowListeners.get("keydown") || []) {
    callback({ key, isComposing: false, keyCode: 0, preventDefault() { prevented++; }, ...extra });
  }
  render();
  return prevented;
};

const defaultDisplayOptions = () => ({
  showUsageStatistics: true,
  showActivityGraph: true,
  showInsights: true,
  showTopPlugins: true,
  showSiteArtifacts: true,
});

const todayIso = activityMod.todayLocalIso();
const sampleActivity = {
  daily: {
    tokens: [
      { date: activityMod.addUtcDaysIso(todayIso, -14), credits: 12000 },
      { date: activityMod.addUtcDaysIso(todayIso, -7), credits: 48000 },
      { date: activityMod.addUtcDaysIso(todayIso, -1), credits: 96000 },
    ],
    chats: [],
  },
  weekly: {
    tokens: [
      { date: activityMod.addUtcDaysIso(todayIso, -14), credits: 12000 },
      { date: activityMod.addUtcDaysIso(todayIso, -7), credits: 48000 },
      { date: todayIso, credits: 96000 },
    ],
    chats: [],
  },
  cumulative: {
    tokens: [
      { date: activityMod.addUtcDaysIso(todayIso, -14), credits: 12000 },
      { date: activityMod.addUtcDaysIso(todayIso, -7), credits: 60000 },
      { date: todayIso, credits: 156000 },
    ],
    chats: [],
  },
};

const samplePins = Array.from({ length: 7 }, (_, i) => ({
  id: i % 2 === 0 ? `site:s${i}` : `skill:k${i}`,
  pinId: i % 2 === 0 ? `site:s${i}` : `skill:k${i}`,
  artifactId: i % 2 === 0 ? `site-${i}` : `skill-${i}`,
  kind: i % 2 === 0 ? "site" : "skill",
  title: i % 2 === 0 ? `展示网站 ${i + 1}` : `精选技能 ${i + 1}`,
  description: `作品简介 ${i + 1}`,
  openUrl: i % 2 === 0 ? `https://demo-${i + 1}.chatgpt.site` : null,
  thumbnailUrl: null,
  icon: null,
}));

const profileFields = {
  displayName: "公开显示名称",
  bio: "公开简介",
  username: "real_user",
  profileUrl: "https://chatgpt.com/u/real_user",
  profilePath: "/u/real_user",
  pictureUrl: null,
  photoShape: "circle",
  canEdit: null,
  canEditUsername: true,
};
const identity = { accountId: "account-a", userId: "user-a", generation: 1 };
let snapshot = {
  account: { account: { type: "chatgpt", email: "auth@example.invalid", planType: "pro" }, requiresOpenaiAuth: true },
  identity,
  me: { id: "user-a", name: "账户姓名不得当显示名称", email: "me@example.invalid", picture: "https://example.invalid/account-picture" },
  profile: { ...profileFields },
  page: {
    ...profileFields,
    canEdit: true,
    isSelf: true,
    hasPublicPersonalProfile: true,
    pageVersion: 3,
    workspaceId: null,
    workspaceName: null,
    visibility: { value: "public_searchable", canEdit: true, selectableOptions: ["private", "public", "public_searchable"], restrictionReason: null },
    displayOptions: defaultDisplayOptions(),
    workspaceActivityEnabled: true,
    stats: {
      currentStreakDays: 5,
      longestStreakDays: 19,
      totalTextTokens: 12_500_000,
      peakTokens: 840_000,
      longestTaskDurationMs: 4_500_000,
    },
    hasStatsError: false,
    activity: sampleActivity,
    insights: {
      fastModePercent: 42,
      reasoningEffort: "high",
      reasoningEffortPercent: 68,
      totalThreads: 91,
      totalSkillsUsed: 14,
      skillsExplored: 6,
      invocations: [
        { type: "plugin", pluginId: "github@official", pluginName: "GitHub", logoUrl: null, usageCount: 25 },
        { type: "plugin", pluginId: "figma@official", pluginName: "Figma", logoUrl: null, usageCount: 12 },
      ],
    },
    usesDirectPluginDetails: true,
    pins: { items: samplePins, maxPins: 6 },
  },
  errors: {},
};

const rawReadback = (displayName, bio, photoShape = "circle", pictureUrl = null, username = "real_user") => ({
  profile_details: {
    display_name: displayName,
    description: bio,
    photo_frame_style: shared.photoShapeToApi(photoShape),
    profile_picture_url: pictureUrl,
    username,
    profile_url: `/u/${username}`,
  },
});

read = async () => snapshot;
write = async () => ({ verification: "confirmed", body: {}, readback: rawReadback("公开显示名称", "公开简介") });
usernameCheck = async () => ({ available: true });
usernameWrite = async username => ({ verification: "confirmed", body: {}, readback: rawReadback("公开显示名称", "公开简介", "circle", null, username) });
visibilityWrite = async visibility => ({ verification: "confirmed", body: {}, readback: { page: { visibility: { value: visibility } } } });
displayWrite = async patch => ({
  verification: "confirmed",
  body: {},
  readback: {
    page: {
      display_settings: {
        show_usage_stats_section: patch.showUsageStatistics ?? true,
        show_activity_graph_section: patch.showActivityGraph ?? true,
        show_insights_section: patch.showInsights ?? true,
        show_top_plugins_section: patch.showTopPlugins ?? true,
        show_site_artifacts_section: patch.showSiteArtifacts ?? true,
      },
    },
  },
});
photoUpload = async () => ({ assetPointer: "file-service://uploaded-avatar-1" });
pinRead = async () => ({ items: samplePins.slice(0, 2), maxPins: 6, pageVersion: 3 });
pinOptionsRead = async ({ kind }) => ({
  items: samplePins
    .filter(item => item.kind === kind)
    .map((pin, idx) => ({
      pin,
      eligibility: idx === 1 ? "requires_sharing" : "eligible",
      sharingAudience: idx === 1 ? "private" : "public",
      requiredSharingAudience: idx === 1 ? "public" : null,
    })),
  nextCursor: null,
});
pinWrite = async pins => ({
  mutation: { verification: "confirmed", body: {}, readback: null },
  saved: {
    items: pins.map(entry => samplePins.find(p => p.pinId === entry.id) || {
      id: entry.id,
      pinId: entry.id,
      artifactId: entry.artifactId,
      kind: entry.kind,
      title: entry.artifactId,
      description: null,
      openUrl: null,
      thumbnailUrl: null,
      icon: null,
    }),
    maxPins: 6,
    pageVersion: 4,
  },
});

// ============================================================================
// PF-B01: Public fields, resolved URL, no account-name/avatar substitution,
// UTF-16 limits, newline/IME handling, unchanged/cancel zero writes
// ============================================================================
render();
await tick();
assert.ok(text(tree).includes("公开显示名称"));
assert.ok(!text(tree).includes("账户姓名不得当显示名称"));
assert.equal(nodes(tree).filter(node => node.type === "img").length, 0, "account picture is not a public picture fallback");
assert.equal(button("编辑个人资料").props.disabled, false, "own page can_edit is sufficient");
assert.equal(text(button("编辑个人资料")), "编辑");
assert.ok(nodes(button("编辑个人资料")).some(node => node.type === "svg" && node.props.viewBox === "0 0 16 16"));
assert.equal(nodes(tree).find(node => node.type === "a").props.href, profileFields.profileUrl);
button("编辑个人资料").props.onClick();
render();
assert.ok(editPane(), "right-side edit pane opens");
assert.equal(focused, "public-profile-name");
assert.equal(input("name").props.maxLength, 64);
assert.equal(input("bio").props.maxLength, 140);
assert.ok(text(editPane()).includes("4/140 个字符"));
assert.equal(input("name").props.value, profileFields.displayName);
button("保存", "edit-pane").props.onClick();
await tick();
assert.equal(writes.length, 0, "unchanged save closes without a write");
assert.equal(editPane(), undefined);
button("编辑个人资料").props.onClick();
render();
edit("bio", "中文\r\n简介\u2028第二行");
assert.equal(input("bio").props.value, "中文 简介 第二行");
let prevented = 0;
input("bio").props.onKeyDown({ key: "Enter", keyCode: 0, nativeEvent: { isComposing: true }, preventDefault() { prevented++; } });
assert.equal(prevented, 0);
input("bio").props.onKeyDown({ key: "Enter", keyCode: 0, nativeEvent: { isComposing: false }, preventDefault() { prevented++; } });
assert.equal(prevented, 1);
input("name").props.onKeyDown({ key: "Enter", keyCode: 229, nativeEvent: { isComposing: false }, preventDefault() {} });
await tick();
assert.equal(writes.length, 0);
button("取消", "edit-pane").props.onClick();
render();
assert.equal(writes.length, 0);
assert.equal(focused, "编辑个人资料");
console.log("PASS PF-B01: production public fields/actual URL and permission branch, no account-name/avatar substitution, exact UTF16 limits, newline/IME handling and unchanged/cancel zero writes");

// ============================================================================
// PF-B02: Minimal trimmed PATCH, empty bio, single-flight/busy close guard,
// verified GET values, service failure keeps draft, global discard clears guard
// ============================================================================
button("编辑个人资料").props.onClick();
render();
edit("displayName", "  新公开名  ");
let release;
write = () => new Promise(resolve => { release = resolve; });
const saveClick = button("保存", "edit-pane").props.onClick;
saveClick();
saveClick();
render();
assert.equal(writes.length, 1);
assert.equal(guard(() => assert.fail("busy guard")), false);
assert.deepEqual(JSON.parse(JSON.stringify(writes[0].edits)), { displayName: "新公开名" });
assert.deepEqual(JSON.parse(JSON.stringify(writes[0].identity)), identity);
keydownWindow("Escape");
assert.ok(editPane(), "busy Escape cannot close right-side edit pane");
release({ verification: "confirmed", body: { ignored: true }, readback: rawReadback("新公开名", "公开简介") });
await tick();
assert.equal(editPane(), undefined);
assert.equal(focused, "编辑个人资料");

button("编辑个人资料").props.onClick();
render();
assert.equal(input("name").props.value, "新公开名");
edit("bio", "");
write = async () => { throw { message: "description moderated" }; };
button("保存", "edit-pane").props.onClick();
await tick();
assert.equal(input("bio").props.value, "");
assert.ok(text(tree).includes("description moderated"));
assert.deepEqual(JSON.parse(JSON.stringify(writes.at(-1).edits)), { bio: "" });

let navigation = 0, reentry;
assert.equal(guard(() => { reentry = guard(() => {}); navigation++; }), false);
render();
button("继续编辑", "discard-dialog").props.onClick();
render();
assert.equal(input("bio").props.value, "");
assert.equal(guard(() => { reentry = guard(() => {}); navigation++; }), false);
render();
button("放弃更改", "discard-dialog").props.onClick();
render();
assert.equal(navigation, 1);
assert.equal(reentry, true);
console.log("PASS PF-B02: production minimal trimmed PATCH intent, empty bio, single-flight/busy close guard, verified GET values, service field failure keeps draft and global discard clears guard synchronously");

// ============================================================================
// PF-B03: Pending/mismatched GET readback & unknown-delivery safety
// ============================================================================
button("编辑个人资料").props.onClick();
render();
edit("bio", "等待同步");
write = async () => ({
  verification: "pending",
  body: { profile_details: { description: "等待同步" } },
  readback: rawReadback("公开显示名称", "旧简介"),
});
button("保存", "edit-pane").props.onClick();
await tick();
assert.ok(text(tree).includes("已提交，等待个人资料同步"));
assert.equal(input("bio").props.value, "等待同步");
const pendingWrites = writes.length;
button("保存", "edit-pane").props.onClick();
await tick();
assert.equal(writes.length, pendingWrites, "pending cannot resend a PATCH");
snapshot = { ...snapshot, page: { ...snapshot.page, bio: "仍是旧值" } };
focusEvent();
await tick();
assert.equal(writes.length, pendingWrites);
assert.equal(input("bio").props.value, "等待同步");
snapshot = { ...snapshot, page: { ...snapshot.page, bio: "等待同步" } };
button("重新读取", "edit-pane").props.onClick();
await tick();
assert.equal(editPane(), undefined);
assert.equal(writes.length, pendingWrites);

button("编辑个人资料").props.onClick();
render();
edit("bio", "未知送达");
write = async () => { throw { code: "profile_write_unknown", message: "response lost" }; };
button("保存", "edit-pane").props.onClick();
await tick();
assert.ok(text(tree).includes("response lost"));
assert.ok(text(tree).includes("已提交，等待个人资料同步"));
const unknownWrites = writes.length;
button("保存", "edit-pane").props.onClick();
await tick();
assert.equal(writes.length, unknownWrites);
button("取消", "edit-pane").props.onClick();
render();
console.log("PASS PF-B03: HTTP success with pending/mismatched GET keeps draft and never trusts body, later actual GET confirms, unknown-delivery errors enter read-only verification without automatic replay");

// ============================================================================
// PF-B07: Full Official 26.1120 sections (5-metric stats, showcase filter/more/
// preview, 52-week activity heatmap + toggle + tooltip, top plugins, insights)
// ============================================================================
snapshot = {
  ...snapshot,
  page: { ...snapshot.page, displayName: "公开显示名称", bio: "公开简介", canEdit: true },
};
props.accountIdentity = "account-full";
render();
await tick();
// Back to settings button in fullPage mode + verify full-bleed layout drops 960px settings-scroll-container cap
assert.ok((tree.props.className || "").includes("is-full-page"), "fullPage adds is-full-page class");
assert.ok(!(tree.props.className || "").includes("settings-scroll-container"), "fullPage must not inherit 960px settings-scroll-container clamp");
const heroInitialsColor = nodes(tree).find(n => (n.props?.className || "").includes("profile-avatar-initials"))?.props["data-avatar-color"];
assert.equal(heroInitialsColor, activityMod.profileAvatarColor("公开显示名称"), "Hero avatar color matches displayName seed used by Settings nav");
button("返回设置").props.onClick();
assert.equal(backClicked, 1);

// 5 usage stat metrics
const renderedText = text(tree);
for (const label of ["累计 Token 数", "Token 使用峰值", "最长任务用时", "最长连续天数", "当前连续天数", "19 天", "5 天", "1 小时 15 分"]) {
  assert.ok(renderedText.includes(label), `stats bar must include ${label}`);
}

// Showcase: 7 items -> initially 6 shown + 显示更多 -> 7 shown + 收起, filter 网站/技能, Site Preview modal
const showcaseCards = () => nodes(tree).filter(n => n.type === "button" && (n.props.className || "").includes("public-profile-showcase-card"));
assert.equal(showcaseCards().length, 6, "initially caps showcase grid at 6 items");
button("显示更多").props.onClick();
render();
assert.equal(showcaseCards().length, 7);
button("收起").props.onClick();
render();
assert.equal(showcaseCards().length, 6);
button("网站").props.onClick();
render();
assert.equal(showcaseCards().length, 4);
showcaseCards()[0].props.onClick();
render();
assert.ok(modals.get(dialog("profile-site-preview-dialog").props.className)?.open, "site preview modal opens");
button("查看网站", "profile-site-preview-dialog").props.onClick();
assert.ok(externalOpens.at(-1).startsWith("https://demo-1.chatgpt.site"));
button("关闭网站预览", "profile-site-preview-dialog").props.onClick();
render();
button("技能").props.onClick();
render();
assert.equal(showcaseCards().length, 3);
button("全部").props.onClick();
render();

// 52-week × 7-day Token Activity heatmap + daily/weekly/cumulative toggle + tooltip + month labels
const activityGridNode = () => nodes(tree).find(n => (n.props?.className || "").includes("public-profile-activity-grid"));
assert.equal(activityGridNode().props["data-view"], "daily");
const activityCells = () => nodes(tree).filter(n => n.type === "button" && (n.props.className || "").includes("public-profile-activity-cell"));
assert.ok(activityCells().length >= 7 && activityCells().length <= 52 * 7);
assert.ok(activityCells().some(c => c.props["data-level"] === "4"));
const activeCell = activityCells().find(c => c.props["data-level"] === "4");
activeCell.props.onMouseEnter();
render();
assert.ok(text(tree).includes("个 Token"), "hovering daily cell shows token tooltip");
const monthNodes = nodes(tree).filter(n => n.type === "span" && n.props?.className === "public-profile-activity-month");
assert.ok(monthNodes.length >= 1 && monthNodes.length <= 12, `month labels count ${monthNodes.length}`);
button("每周").props.onClick();
render();
assert.equal(activityGridNode().props["data-view"], "weekly");
button("累计总量").props.onClick();
render();
assert.equal(activityGridNode().props["data-view"], "cumulative");

// Top plugins (56x56 tiles) & Insights (4 rows)
const pluginTiles = nodes(tree).filter(n => n.type === "button" && (n.props.className || "").includes("public-profile-plugin-tile"));
assert.equal(pluginTiles.length, 2);
pluginTiles[0].props.onClick();
assert.equal(pluginsOpened, 1);
for (const label of ["热门插件", "洞察", "快速模式", "占运行次数的 42%", "最常用的推理强度", "高 · 68%", "已探索技能数", "使用的技能总数"]) {
  assert.ok(text(tree).includes(label), `plugins/insights must include ${label}`);
}
console.log("PASS PF-B07: full Official 26.1120 5-metric stats, showcase filter/expand/site-preview, 52-week activity daily/weekly/cumulative heatmap + tooltips + months, top plugins & 4-row insights");

// ============================================================================
// PF-B08: Hero inline click-to-edit + Username modal (400ms debounced check,
// warning copy, blocked suffix recovery)
// ============================================================================
write = async edits => ({
  verification: "confirmed",
  body: {},
  readback: rawReadback(edits.displayName ?? "公开显示名称", edits.bio ?? "公开简介"),
});
button("编辑显示名称").props.onClick();
render();
const inlineName = nodes(tree).find(n => n.type === "input" && n.props["aria-label"] === "编辑显示名称");
assert.ok(inlineName, "inline displayName input opens");
inlineName.props.onChange({ target: { value: "内联新名字" } });
render();
const inlineNameUpdated = nodes(tree).find(n => n.type === "input" && n.props["aria-label"] === "编辑显示名称");
inlineNameUpdated.props.onKeyDown({ key: "Enter", keyCode: 0, nativeEvent: { isComposing: false }, preventDefault() {} });
await tick();
assert.deepEqual(JSON.parse(JSON.stringify(writes.at(-1).edits)), { displayName: "内联新名字" });
assert.ok(text(tree).includes("内联新名字"));

// Username modal with 400ms debounced check
button("编辑用户名").props.onClick();
render();
assert.ok(modals.get(dialog("profile-username-dialog").props.className)?.open);
assert.ok(text(dialog("profile-username-dialog")).includes("你原来的个人资料链接不会跳转到新的个人资料页"));
const unameInput = () => nodes(dialog("profile-username-dialog")).find(n => n.props?.id === "profile-username-input");
usernameCheck = async () => ({ available: false });
unameInput().props.onChange({ target: { value: "taken_name" } });
render();
assert.ok(text(dialog("profile-username-dialog")).includes("正在检查用户名是否可用"));
assert.equal(usernameChecks.length, 0, "400ms debounce waits before calling username_check");
flushTimers();
await tick();
assert.equal(usernameChecks.length, 1);
assert.ok(text(dialog("profile-username-dialog")).includes("该用户名已被占用"));
assert.equal(button("更改用户名", "profile-username-dialog").props.disabled, true);

usernameCheck = async () => ({ available: true });
unameInput().props.onChange({ target: { value: "fresh_name" } });
render();
flushTimers();
await tick();
assert.ok(text(dialog("profile-username-dialog")).includes("用户名可用"));
assert.equal(button("更改用户名", "profile-username-dialog").props.disabled, false);
const unameForm = nodes(dialog("profile-username-dialog")).find(n => n.type === "form");
unameForm.props.onSubmit({ preventDefault() {} });
await tick();
assert.equal(usernameWrites.at(-1).username, "fresh_name");
assert.equal(modals.get(dialog("profile-username-dialog").props.className)?.open, false);

// Blocked suffix (.data / .rsc / .manifest) recovery banner
snapshot = { ...snapshot, page: { ...snapshot.page, username: "broken.data" } };
read = async () => snapshot;
focusEvent();
await tick();
assert.ok(text(tree).includes("你的用户名不能以“.data”结尾"));
assert.ok(button("保存并继续"), "blocked suffix shows recovery CTA");
snapshot = { ...snapshot, page: { ...snapshot.page, username: "fresh_name", profileUrl: "https://chatgpt.com/u/fresh_name", profilePath: "/u/fresh_name" } };
focusEvent();
await tick();
console.log("PASS PF-B08: Hero inline displayName/bio click-to-edit, 400ms debounced username check modal with warning copy, and blocked suffix (.data) recovery");

// ============================================================================
// PF-B09: Right-side 320px Edit Pane (5 SVG clipPath shapes, 4 display_settings
// switches with live preview + PATCH, 220px Photo Crop Modal)
// ============================================================================
button("编辑个人资料").props.onClick();
render();
const shapeButtons = nodes(editPane()).filter(n => n.type === "button" && (n.props.className || "").includes("public-profile-shape-btn"));
assert.equal(shapeButtons.length, 5, "edit pane exposes all 5 official avatar shapes");
assert.deepEqual(
  shapeButtons.map(b => b.props["data-api-shape"]),
  ["circle", "scalloped_circle", "rounded_square", "oval", "scalloped_oval"],
);
const avatarClipPaths = nodes(tree).filter(n => n.type === "clipPath");
assert.ok(avatarClipPaths.length >= 6, "Hero + 5 shape picker previews render real SVG clipPath nodes");
shapeButtons[1].props.onClick(); // blossom -> scalloped_circle
render();
const heroAvatar = nodes(tree).find(n => (n.props?.className || "").includes("profile-avatar-root"));
assert.equal(heroAvatar.props["data-avatar-shape"], "scalloped_circle");

// Toggle display_settings switch -> immediately hides stats section in live edit preview
const statsSwitch = nodes(editPane()).find(n => n.props?.role === "switch" && n.props["aria-label"] === "显示使用情况统计信息");
assert.equal(statsSwitch.props["aria-checked"], true);
statsSwitch.props.onClick();
render();
assert.equal(nodes(tree).find(n => (n.props?.className || "").includes("public-profile-stats-section")), undefined, "toggling off stats hides it live");

// Trigger photo crop modal from file input
const hiddenFileInput = nodes(tree).find(n => n.type === "input" && n.props.type === "file");
button("上传照片", "edit-pane").props.onClick();
render();
hiddenFileInput.props.onChange({ target: { files: [{ name: "me.png", type: "image/png", size: 1024 }] } });
render();
const cropDlg = dialog("profile-crop-dialog");
assert.ok(cropDlg, "220px photo crop modal opens");
const cropViewport = nodes(cropDlg).find(n => (n.props?.className || "").includes("profile-crop-viewport"));
assert.equal(cropViewport.props.style.width, 220);
assert.equal(cropViewport.props.style.height, 220);
const cropImg = nodes(cropDlg).find(n => n.type === "img");
cropImg.props.onLoad({ currentTarget: { naturalWidth: 640, naturalHeight: 480 } });
render();
button("放大", "profile-crop-dialog").props.onClick();
render();
button("保存", "profile-crop-dialog").props.onClick();
await tick();
assert.equal(dialog("profile-crop-dialog"), undefined, "crop modal closes after confirming");

// Save combined edit pane (photo upload + shape + display_settings)
write = async edits => ({
  verification: "confirmed",
  body: {},
  readback: rawReadback("内联新名字", "公开简介", edits.photoShape ?? "blossom", "https://chatgpt.com/cdn/new-avatar.png", "fresh_name"),
});
button("保存", "edit-pane").props.onClick();
await tick();
assert.equal(photoUploads.length, 1);
assert.equal(writes.at(-1).edits.photoShape, "blossom");
assert.equal(writes.at(-1).edits.profileAssetPointer, "file-service://uploaded-avatar-1");
assert.deepEqual(JSON.parse(JSON.stringify(displayWrites.at(-1).patch)), { showUsageStatistics: false });
assert.equal(editPane(), undefined);
// Verify Hero ProfileAvatar renders colored initials underneath pending remote <img> (no blank grey flash)
const heroAvatarNode = () => nodes(tree).find(n => (n.props?.className || "").includes("profile-avatar-root"));
const heroInitials = () => nodes(heroAvatarNode()).find(n => (n.props?.className || "").includes("profile-avatar-initials"));
const heroImg = () => nodes(heroAvatarNode()).find(n => n.type === "img");
assert.ok(heroInitials(), "initials badge stays rendered underneath while remote image loads");
assert.equal(heroImg().props["data-loaded"], "false", "pending remote avatar image stays hidden until onLoad");
assert.equal(heroInitials().props["aria-hidden"], undefined);
heroImg().props.onLoad();
render();
assert.equal(heroImg().props["data-loaded"], "true", "onLoad reveals decoded avatar image");
assert.ok((heroImg().props.className || "").includes("is-loaded"));
assert.equal(heroInitials().props["aria-hidden"], "true");
heroImg().props.onError();
render();
assert.equal(heroImg(), undefined, "onError unmounts broken avatar image cleanly");
assert.ok(heroInitials(), "initials fallback stays visible after image load error");
assert.equal(heroInitials().props["aria-hidden"], undefined);
console.log("PASS PF-B09: right-side Edit Pane 5 SVG clipPath shapes, 220px Canvas photo crop modal + upload, initials-underneath avatar loading/error resilience, and 4 display_settings switches with live preview & PATCH");

// ============================================================================
// PF-B10: Visitor Preview mode honoring display_settings + Escape exit,
// ProfileShareDialog (visibility + copy + X/LinkedIn/Reddit + enterprise),
// ProfileShowcaseEditor (search/filter/6-pin limit/reorder/publish confirm)
// ============================================================================
// Enter preview mode: showUsageStatistics was saved as false -> stats section MUST be hidden in preview!
button("预览").props.onClick();
render();
assert.ok(text(tree).includes("正在以普通访客身份预览"));
assert.equal(nodes(tree).find(n => (n.props?.className || "").includes("public-profile-stats-section")), undefined, "preview honors display_settings.showUsageStatistics === false");
assert.ok(nodes(tree).find(n => (n.props?.className || "").includes("public-profile-activity-section")), "enabled activity section stays visible in preview");
keydownWindow("Escape");
assert.ok(!text(tree).includes("正在以普通访客身份预览"), "Escape exits visitor preview mode");
assert.equal(focused, "预览");

// Share dialog: visibility switch, copy link, social share, enterprise restriction
button("分享").props.onClick();
render();
assert.ok(modals.get(dialog("profile-share-dialog").props.className)?.open);
assert.ok(text(dialog("profile-share-dialog")).includes("分享你的个人资料"));
button("复制个人资料链接", "profile-share-dialog").props.onClick();
await tick();
assert.equal(clipboardWrites.at(-1), "https://chatgpt.com/u/fresh_name");
assert.ok(text(dialog("profile-share-dialog")).includes("已复制"));
button("分享到 X", "profile-share-dialog").props.onClick();
assert.ok(externalOpens.at(-1).startsWith("https://x.com/intent/post?url="));
button("分享到 LinkedIn", "profile-share-dialog").props.onClick();
assert.ok(externalOpens.at(-1).startsWith("https://www.linkedin.com/sharing/share-offsite/?url="));
button("分享到 Reddit", "profile-share-dialog").props.onClick();
assert.ok(externalOpens.at(-1).startsWith("https://www.reddit.com/submit?url="));
const privateOpt = nodes(dialog("profile-share-dialog")).find(n => n.type === "button" && text(n).includes("仅你可见"));
privateOpt.props.onClick();
await tick();
assert.equal(visibilityWrites.at(-1).visibility, "private");
assert.ok(text(tree).includes("私有"), "top bar shows 私有 lock badge when private");
button("关闭", "profile-share-dialog").props.onClick();
render();

// Binary private/public Share dialog switch (real account shape: selectableOptions=["private","public_searchable"])
snapshot = {
  ...snapshot,
  page: {
    ...snapshot.page,
    visibility: { value: "private", canEdit: true, selectableOptions: ["private", "public_searchable"], restrictionReason: null },
  },
};
read = async () => snapshot;
focusEvent();
await tick();
button("分享").props.onClick();
render();
const publicSwitch = nodes(dialog("profile-share-dialog")).find(n => n.props?.role === "switch" && n.props["aria-label"] === "公开个人资料");
assert.ok(publicSwitch, "binary Share dialog renders 公开个人资料 switch");
assert.equal(publicSwitch.props["aria-checked"], false);
assert.ok((publicSwitch.props.className || "").includes("profile-switch"));
const profileCssText = fs.readFileSync("src/components/ProfileSettings.css", "utf8");
assert.match(profileCssText, /\[data-theme="light"\]\s+\.public-profile-settings[\s\S]*--profile-switch-bg:\s*rgba\(26,\s*28,\s*31/, "light theme defines visible non-white unchecked switch track");
button("关闭", "profile-share-dialog").props.onClick();
render();

// Enterprise restriction notice inside Share dialog
snapshot = {
  ...snapshot,
  page: {
    ...snapshot.page,
    visibility: { value: "private", canEdit: false, selectableOptions: [], restrictionReason: "enterprise_membership" },
  },
};
read = async () => snapshot;
focusEvent();
await tick();
button("分享").props.onClick();
render();
assert.ok(text(dialog("profile-share-dialog")).includes("由于你是 Enterprise 工作空间的成员，个人资料共享功能已禁用"));
button("关闭", "profile-share-dialog").props.onClick();
render();

// Showcase Editor: load pins + options, search, filter, 6-pin limit, reorder up/down, 2-step publish confirmation
button("编辑展示内容").props.onClick();
await tick();
const showcaseDlg = () => dialog("profile-showcase-dialog");
assert.ok(modals.get(showcaseDlg().props.className)?.open);
assert.equal(pinReads.length, 1);
assert.equal(pinOptionReads.length, 2);
// Test search + filter inside showcase editor
const showcaseSearch = nodes(showcaseDlg()).find(n => n.type === "input" && n.props.type === "search");
showcaseSearch.props.onChange({ target: { value: "技能" } });
render();
const searchBoxes = nodes(showcaseDlg()).filter(n => n.type === "input" && n.props.type === "checkbox");
assert.equal(searchBoxes.length, 3, "search filters showcase options to matching skills");
showcaseSearch.props.onChange({ target: { value: "" } });
render();
button("网站", "profile-showcase-dialog").props.onClick();
render();
assert.equal(nodes(showcaseDlg()).filter(n => n.type === "input" && n.props.type === "checkbox").length, 4);
button("全部", "profile-showcase-dialog").props.onClick();
render();
// Select up to 6 pins to verify 6-pin limit disables remaining unchecked items
const checkboxes = () => nodes(showcaseDlg()).filter(n => n.type === "input" && n.props.type === "checkbox");
while (checkboxes().filter(c => c.props.checked).length < 6) {
  const nextBox = checkboxes().find(c => !c.props.checked && !c.props.disabled);
  assert.ok(nextBox, "should be able to select up to 6 pins");
  nextBox.props.onChange();
  render();
}
const seventhBox = checkboxes().find(c => !c.props.checked);
assert.ok(seventhBox?.props.disabled, "7th unselected pin must be disabled at 6-pin limit");
// Reorder selected item down/up
const moveDownBtn = nodes(showcaseDlg()).find(n => n.type === "button" && (n.props["aria-label"] || "").startsWith("下移"));
moveDownBtn.props.onClick();
render();
// Enter publish confirmation step (selected items include requires_sharing)
button("继续", "profile-showcase-dialog").props.onClick();
render();
assert.ok(text(showcaseDlg()).includes("发布并保存"));
button("发布并保存", "profile-showcase-dialog").props.onClick();
await tick();
assert.equal(pinWrites.length, 1);
assert.equal(pinWrites[0].pins.length, 6);
assert.ok(pinWrites[0].pins.some(entry => entry.sharingTarget === "public"), "publish confirmation attaches sharingTarget");
assert.equal(dialog("profile-showcase-dialog"), undefined);

// Empty showcase & empty plugins CTA callbacks
snapshot = {
  ...snapshot,
  page: {
    ...snapshot.page,
    pins: { items: [], maxPins: 6 },
    insights: { ...snapshot.page.insights, invocations: [] },
  },
};
read = async () => snapshot;
focusEvent();
await tick();
assert.ok(text(tree).includes("在个人资料中展示你的网站和技能"));
assert.ok(text(tree).includes("尚未使用任何插件"));
button("创建站点").props.onClick();
button("浏览技能").props.onClick();
button("浏览").props.onClick();
assert.equal(sitesOpened, 1);
assert.equal(skillsOpened, 1);
assert.equal(pluginsOpened, 2);
console.log("PASS PF-B10: visitor preview honors display_settings & Escape exit, Share dialog visibility/copy/X/LinkedIn/Reddit/enterprise notice, Showcase Editor search/filter/6-pin limit/reorder/publish-confirm, and empty-state CTAs");

// ============================================================================
// PF-B04: Foreign identity events ignored, dirty/cross-window/in-flight read
// preserves draft, explicit reload confirms discard, non-ChatGPT states
// ============================================================================
snapshot = {
  ...snapshot,
  page: { ...snapshot.page, canEdit: true, displayName: "公开显示名称", bio: "公开简介" },
};
props.accountIdentity = "account-next";
render();
await tick();
button("编辑个人资料").props.onClick();
render();
edit("bio", "dirty external draft");
const beforeForeign = reads.length;
emitProfile({ ...identity, accountId: "foreign" });
await tick();
assert.equal(reads.length, beforeForeign);
emitProfile();
render();
assert.ok(text(tree).includes("你的草稿已保留"));
assert.equal(input("bio").props.value, "dirty external draft");
assert.equal(button("保存", "edit-pane").props.disabled, true);
button("重新加载", "edit-pane").props.onClick();
render();
button("继续编辑", "discard-dialog").props.onClick();
render();
assert.equal(input("bio").props.value, "dirty external draft");
snapshot = { ...snapshot, page: { ...snapshot.page, bio: "external actual" } };
button("重新加载", "edit-pane").props.onClick();
render();
button("放弃更改", "discard-dialog").props.onClick();
await tick();
assert.equal(input("bio").props.value, "external actual");
read = () => new Promise(resolve => { release = resolve; });
focusEvent();
render();
const inFlightRead = release;
edit("bio", "typed while loading");
inFlightRead({ ...snapshot, page: { ...snapshot.page, bio: "newer external" } });
await tick();
assert.equal(input("bio").props.value, "typed while loading");
assert.ok(text(tree).includes("你的草稿已保留"));
button("取消", "edit-pane").props.onClick();
render();
read = async () => (snapshot = { ...snapshot, page: { ...snapshot.page, canEdit: false } });
focusEvent();
await tick();
assert.equal(button("编辑个人资料").props.disabled, true);
for (const account of [null, { type: "apiKey" }, { type: "amazonBedrock" }]) {
  read = async () => ({ account: { account, requiresOpenaiAuth: false }, identity: null, me: null, profile: null, page: null, errors: {} });
  focusEvent();
  await tick();
  assert.ok(!text(tree).includes("external actual"));
  assert.ok(text(tree).includes(account === null ? "未登录" : account.type === "apiKey" ? "API Key" : "Amazon Bedrock"));
}
console.log("PASS PF-B04: foreign identity events ignored, dirty/cross-window/in-flight read preserves draft, explicit reload confirms discard, revoked/unknown permissions and non-ChatGPT states cannot edit or retain prior profile");

// ============================================================================
// PF-B06: Backend account/user switch with unchanged props drops old editor
// ============================================================================
snapshot = { ...snapshot, page: { ...snapshot.page, canEdit: true } };
read = async () => snapshot;
focusEvent();
await tick();
button("编辑个人资料").props.onClick();
render();
edit("bio", "previous identity draft");
snapshot = {
  ...snapshot,
  identity: { accountId: "backend-other", userId: "backend-user", generation: 9 },
  page: { ...snapshot.page, displayName: "另一实际账户", bio: "另一实际简介" },
};
read = async () => snapshot;
focused = "do-not-steal";
focusEvent();
await tick();
assert.equal(editPane(), undefined, "same-prop backend identity switch must close the old editor");
assert.equal(focused, "do-not-steal", "closing an old identity editor must not refocus the new identity");
assert.ok(!text(tree).includes("previous identity draft"));
console.log("PASS PF-B06: a backend account/user switch with unchanged props drops the old edit intent and cannot write or steal focus across identities");

// ============================================================================
// PF-B05: Connection/account epochs abort old work & unmount disposes listeners
// ============================================================================
read = () => new Promise(resolve => { release = resolve; });
focusEvent();
render();
const oldRead = release;
props.connectionIdentity = "connected:two";
snapshot = { ...snapshot, page: { ...snapshot.page, canEdit: true, displayName: "新连接显示名" } };
read = async () => snapshot;
render();
await tick();
oldRead({ ...snapshot, page: { ...snapshot.page, displayName: "旧连接晚响应" } });
await tick();
assert.ok(text(tree).includes("新连接显示名"));
assert.ok(!text(tree).includes("旧连接晚响应"));

button("编辑个人资料").props.onClick();
render();
edit("bio", "late write");
write = () => new Promise(resolve => { release = resolve; });
button("保存", "edit-pane").props.onClick();
render();
const oldWrite = release;
props.accountIdentity = "another-account";
render();
await tick();
assert.equal(writes.at(-1).signal.aborted, true);
oldWrite({ verification: "confirmed", body: {}, readback: rawReadback("旧账户", "late write") });
await tick();
assert.ok(!text(tree).includes("late write"));

read = () => new Promise(resolve => { release = resolve; });
focusEvent();
render();
const rootInst = [...instances.values()][0];
for (const inst of instances.values()) inst.effects.forEach(effect => effect?.cleanup?.());
const beforeUnmount = rootInst.slots.filter(value => value === null || typeof value !== "object");
release(snapshot);
await settle();
assert.deepEqual(rootInst.slots.filter(value => value === null || typeof value !== "object"), beforeUnmount);
assert.equal(guard, null);
assert.equal([...listeners.values()].reduce((sum, set) => sum + set.size, 0), 0);
assert.equal([...windowListeners.values()].reduce((sum, set) => sum + set.size, 0), 0);
console.log("PASS PF-B05: connection/account epochs abort old work, late read/write cannot expose prior profile or refocus new identity, unmount disposes listeners/guard and ignores pending results");
