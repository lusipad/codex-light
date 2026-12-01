import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import vm from "node:vm";

const app = fs.readFileSync("src/App.tsx", "utf8");
assert.ok(!app.includes('if (!prev || prev === "codex") return list[0].id'), "PT02 refresh cannot silently select first pet");
const compile = path => ts.transpileModule(fs.readFileSync(path, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
}).outputText;
let slots = [], cursor = 0, effects = [], state, invoke;
const react = {
  createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity) }),
  useState: initial => { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = typeof value === "function" ? value(slots[i]) : value; }]; },
  useRef: initial => { const i = cursor++; return slots[i] ??= { current: initial }; },
  useEffect: fn => effects.push(fn),
};
const production = {};
let decodeFailure = false;
class DecodedImage {
  naturalWidth = 1536; naturalHeight = 2288;
  set src(value) { Promise.resolve().then(() => decodeFailure ? this.onerror() : this.onload()); }
}
vm.runInNewContext(compile("src/petPreferences.ts"), { exports: production,
  Image: DecodedImage,
  require: name => name === "react" ? react : { tauriInvoke: (...args) => invoke(...args) },
});
let stored = { selectedAvatarId: null, petSize: 112, petVisibility: "always-visible" }, pets = [], writes = 0;
invoke = async (command, args) => {
  if (command === "pets_list_installed") return pets;
  if (command === "pet_preferences_update") { writes++; stored = { ...stored, ...args.patch }; }
  return stored;
};
const render = () => { cursor = 0; effects = []; state = production.usePetPreferences(); };
const flush = async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); };
render(); const cleanup = effects[0](); await flush(); render();
assert.equal(state.ready, true); assert.equal(state.preferences.petSize, 112);
assert.equal(await state.save({ petSize: 160 }), true); render();
assert.equal(state.preferences.petSize, 160);
assert.equal(stored.selectedAvatarId, null);
await assert.rejects(async () => production.parsePetPreferences({ ...stored, petSize: 79 }), /格式/);
await assert.rejects(async () => production.parsePetPreferences({ ...stored, petSize: 112.5 }), /格式/);
assert.equal(await state.save({ selectedAvatarId: "missing" }), false);
assert.equal(writes, 1, "unknown asset cannot be saved");
await state.load(); render();
let release;
invoke = async command => {
  if (command === "pet_preferences_update") { writes++; return new Promise(resolve => { release = resolve; }); }
  return command === "pets_list_installed" ? [] : stored;
};
const first = state.save({ petVisibility: "on-demand" });
await state.save({ petVisibility: "on-demand" });
assert.equal(writes, 2);
stored = { ...stored, petVisibility: "on-demand" };
release(stored); assert.equal(await first, true); render();
assert.equal(state.preferences.petVisibility, "on-demand");
invoke = async command => {
  if (command === "pet_preferences_update") return { ...stored, petSize: 200 };
  if (command === "pets_list_installed") return [];
  throw Error("readback unavailable");
};
assert.equal(await state.save({ petSize: 200 }), false); render();
assert.equal(state.preferences.petSize, 160); assert.equal(state.ready, false);
assert.match(state.error, /readback unavailable/);
invoke = async command => command === "pets_list_installed" ? [] : stored;
await state.load(); render(); assert.equal(state.ready, true);
invoke = async command => command === "pet_preferences_update" ? new Promise(resolve => { release = resolve; }) : stored;
const late = state.save({ petSize: 170 }); cleanup(); const before = slots.slice();
release({ ...stored, petSize: 170 }); await late;
assert.deepEqual(slots, before);
console.log("PASS PT01/PT03: production preferences/readback, bounds, no unknown asset, single-flight, failed-readback lock, retry and unmount");

slots = []; pets = [{ id: "one", displayName: "One", spriteVersionNumber: 2, spritesheetDataUrl: "data:image/webp;base64,c2hlZXQ=" }];
invoke = async command => command === "pets_list_installed" ? pets : stored;
render(); let dispose = effects[0](); await flush(); render();
assert.equal(state.pets.length, 1); assert.equal(state.preferences.selectedAvatarId, null, "loading does not select first pet");
pets = []; await state.load(); render();
assert.equal(state.pets.length, 0, "empty refresh clears obsolete assets");
pets = [{ id: "one", displayName: "One", spriteVersionNumber: 2, spritesheetDataUrl: "data:image/webp;base64,bad" }];
decodeFailure = true; await state.load(); render();
assert.equal(state.ready, false); assert.match(state.error, /无法解码/); dispose();
console.log("PASS PT02: empty-refresh clearing and browser-decoder failure gate; mocked decoder does not prove actual WebP service integration");

slots = []; let miniTree, sendCount = 0, sendResult, closed = 0;
const listeners = new Map(), mini = {};
const BuiltInPetAvatar = props => ({ type: "BuiltInPetAvatar", props, children: [] });
const isBuiltInPetSpecies = s => s === "codex" || s === "rocky";
vm.runInNewContext(compile("src/components/MiniPetWidget.tsx"), {
  exports: mini, setTimeout: () => 1, clearTimeout: () => {},
  document: { addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: name => listeners.delete(name) },
  require: name => name === "react" ? react : name === "../types" ? { PET_SPECIES_LIST: [{ id: "codex", name: "Local", emoji: "*" }, { id: "rocky", name: "Rocky", emoji: "R" }] }
    : name === "./PetSprite" ? { PetSprite: "PetSprite" }
    : name === "./BuiltInPetAvatar" ? { BuiltInPetAvatar, isBuiltInPetSpecies } : {},
});
const miniProps = { visible: true, species: "one", size: 160, visibility: "on-demand", isStreaming: false,
  installedPets: [{ id: "one", displayName: "One", spritesheetDataUrl: "data:image/webp;base64,x", spriteVersionNumber: 1 }],
  onQuickPrompt: async () => { sendCount++; return new Promise(resolve => { sendResult = resolve; }); }, onClose: () => closed++ };
const renderMini = () => { cursor = 0; effects = []; miniTree = mini.MiniPetWidget(miniProps); };
const nodes = node => node && typeof node === "object" ? [node, ...node.children.flatMap(nodes)] : [];
const input = () => nodes(miniTree).find(node => node.type === "input");
const avatar = () => nodes(miniTree).find(node => node.props["data-testid"] === "avatar-mascot-button");
renderMini(); const miniCleanup = effects[0](); const outsideCleanup = effects[1]();
miniTree.props.ref.current = { contains: () => false };
listeners.get("click")({ target: {} }); assert.equal(closed, 1);
outsideCleanup(); assert.equal(listeners.has("click"), false);
assert.equal(avatar().props.style.width, 160);
assert.equal(nodes(miniTree).find(node => node.type === "PetSprite").props.spriteVersionNumber, 1);
avatar().props.onClick(); renderMini();
input().props.onChange({ target: { value: "draft" } }); renderMini();
input().props.onKeyDown({ key: "Enter", nativeEvent: { isComposing: true }, preventDefault: () => assert.fail() });
assert.equal(sendCount, 0);
const sendButton = () => nodes(miniTree).find(node => node.props.title === "发送消息" || node.props["aria-label"] === "发送消息");
const request = sendButton().props.onClick(); await sendButton().props.onClick();
assert.equal(sendCount, 1);
sendResult(false); await request; renderMini();
assert.equal(input().props.value, "draft"); assert.match(JSON.stringify(miniTree), /发送结果未确认/);
const accepted = sendButton().props.onClick(); sendResult(true); await accepted; renderMini();
assert.equal(input(), undefined);
avatar().props.onClick(); renderMini();
assert.equal(input().props.value, "");
input().props.onChange({ target: { value: "retry" } }); renderMini();
const final = sendButton().props.onClick(); miniCleanup(); const snapshot = slots.slice();
sendResult(true); await final; assert.deepEqual(slots, snapshot);
// Built-in species renders BuiltInPetAvatar and status badge reflects waiting
miniProps.species = "codex"; miniProps.status = "waiting"; miniProps.pendingApprovalCount = 2; renderMini();
assert.equal(nodes(miniTree).find(node => node.type === BuiltInPetAvatar).props.species, "codex");
assert.equal(nodes(miniTree).find(node => node.type === BuiltInPetAvatar).props.state, "waiting");
assert.match(JSON.stringify(miniTree), /需要输入 \(2\)/);
// Viewport clamping keeps dragged Mini inside bounds
assert.deepEqual({ ...mini.clampMiniPetPosition({ left: -200, top: -50 }, 960, 700, 112, 121) }, { left: 12, top: 48 });
assert.deepEqual({ ...mini.clampMiniPetPosition({ left: 2000, top: 2000 }, 960, 700, 112, 121) }, { left: 836, top: 567 });
miniProps.species = "missing"; miniProps.status = "idle"; renderMini();
assert.match(JSON.stringify(miniTree), /宠物不可用/);
console.log("PASS PT04: production Mini size/version, on-demand cleanup, IME, send single-flight, failed draft retention, acknowledged cleanup, unmount isolation, built-in avatar, waiting badge, drag clamp and missing-resource state");

// BuiltInPetAvatar real 6-state & hover -> jumping verification
slots = []; const avatarMod = {};
vm.runInNewContext(compile("src/components/BuiltInPetAvatar.tsx"), {
  exports: avatarMod,
  require: name => name === "react" ? react : name.endsWith(".css") ? {} : {},
});
const renderBuiltIn = p => { cursor = 0; effects = []; return avatarMod.BuiltInPetAvatar(p); };
let builtInTree = renderBuiltIn({ species: "codex", size: 120, state: "idle", respondToHover: true });
assert.equal(builtInTree.props["data-pet-species"], "codex");
assert.equal(builtInTree.props["data-pet-state"], "idle");
builtInTree.props.onMouseEnter();
builtInTree = renderBuiltIn({ species: "codex", size: 120, state: "idle", respondToHover: true });
assert.equal(builtInTree.props["data-pet-state"], "jumping");
builtInTree.props.onMouseLeave();
for (const st of ["idle", "running", "waiting", "jumping", "failed", "waving"]) {
  const t = renderBuiltIn({ species: "rocky", size: 112, state: st });
  assert.equal(t.props["data-pet-species"], "rocky");
  assert.equal(t.props["data-pet-state"], st);
}
console.log("PASS PT05: BuiltInPetAvatar original codex/rocky SVG 6 states and hover jump transition");

slots = []; let settingsTree, patches = [], loads = 0, toggled = [];
const settings = {};
const GeneralPreferenceSelect = props => ({ type: "GeneralPreferenceSelect", props, children: [] });
const PetSprite = props => ({ type: "PetSprite", props, children: [] });
vm.runInNewContext(compile("src/components/PetsSettings.tsx"), { exports: settings,
  require: name => {
    if (name === "react") return react;
    if (name.endsWith(".css")) return {};
    if (name === "./GeneralPreferenceSelect") return { GeneralPreferenceSelect };
    if (name === "./PetSprite") return { PetSprite };
    if (name === "./BuiltInPetAvatar") return { BuiltInPetAvatar, isBuiltInPetSpecies };
    if (name === "../types") return { PET_SPECIES_LIST: [{ id: "codex", name: "Codex", emoji: "✨", desc: "轻量级 Codex 小伙伴" }, { id: "rocky", name: "Rocky", emoji: "🪨", desc: "像素岩灵伙伴" }] };
    if (name === "../bridge") return {
      isTauriRuntime: () => false,
      tauriInvoke: async () => {
        throw Error("folder failed");
      },
    };
    throw Error(`unexpected import ${name}`);
  },
});
const settingsState = {
  preferences: stored,
  pets: [{ id: "custom:one", displayName: "One", description: "Custom pet", spriteVersionNumber: 2, spritesheetDataUrl: "data:image/webp;base64,x" }],
  ready: true, busy: false, error: null,
  save: async patch => { patches.push(patch); return true; },
  load: async () => { loads++; },
};
let petVisible = false;
const renderSettings = () => {
  cursor = 0; effects = [];
  settingsTree = settings.PetsSettings({ state: settingsState, visible: petVisible, onSetVisible: next => toggled.push(next) });
};
const buttonText = node => node.children.map(c => typeof c === "string" ? c : c && typeof c === "object" && Array.isArray(c.children) ? buttonText(c) : "").join("");
renderSettings();
const serialized = JSON.stringify(settingsTree);
// Duplicate overview moved to SettingsView shared header; custom wheels stripped
assert.doesNotMatch(serialized, /选择一个智能伙伴，在应用中陪伴你/);
assert.doesNotMatch(serialized, /待机|工作中|待审批|挥手/);
assert.doesNotMatch(serialized, /内置矢量伙伴|官方云端宠物创建尚未接入|桌面置顶浮窗/);
assert.equal(nodes(settingsTree).find(node => node.props?.id === "pet-desktop-window-toggle"), undefined);
assert.match(serialized, /选择智能伙伴/);
assert.match(serialized, /智能伙伴可让你快速访问 ChatGPT/);
assert.match(serialized, /选择让 Mini 常驻桌面还是按需显示/);
assert.match(serialized, /自定义智能伙伴/);
assert.match(serialized, /外观/);

// Preview stage keeps only live preview + bottom-right 自定义 button opening Customize Pet dialog
const stage = () => nodes(settingsTree).find(node => node.props?.["data-testid"] === "pets-live-stage");
assert.equal(stage().props["data-preview-size"], 160);
const customizeBtn = nodes(settingsTree).find(node => node.type === "button" && buttonText(node) === "自定义");
assert.ok(customizeBtn, "preview stage renders single bottom-right 自定义 outline button");
customizeBtn.props.onClick();
renderSettings();
const dialogSlider = nodes(settingsTree).find(node => node.props?.id === "pet-size-dialog");
assert.ok(dialogSlider, "自定义 button opens compact 自定义智能伙伴 dialog with size slider");
assert.equal(dialogSlider.props.min, 80);
assert.equal(dialogSlider.props.max, 224);
await dialogSlider.props.onPointerUp({ currentTarget: { value: "196" } });
assert.equal(patches.at(-1).petSize, 196);
nodes(settingsTree).find(node => node.type === "button" && node.props["aria-label"] === "关闭").props.onClick();
renderSettings();
assert.equal(nodes(settingsTree).find(node => node.props?.id === "pet-size-dialog"), undefined);

// Visibility select uses GeneralPreferenceSelect with official options
const visibilitySelect = nodes(settingsTree).find(node => node.props?.id === "pet-visibility");
assert.equal(visibilitySelect.type, GeneralPreferenceSelect);
assert.deepEqual(Array.from(visibilitySelect.props.options, o => o.value), ["always-visible", "on-demand"]);
await visibilitySelect.props.onChange("on-demand");
assert.equal(patches.at(-1).petVisibility, "on-demand");

// Official Show/Hide Mini toggle & refresh button
await nodes(settingsTree).find(node => node.type === "button" && buttonText(node) === "显示迷你界面").props.onClick();
assert.deepEqual(toggled, [true]);
petVisible = true; renderSettings();
await nodes(settingsTree).find(node => node.type === "button" && buttonText(node) === "隐藏 Mini").props.onClick();
assert.deepEqual(toggled, [true, false]);
await nodes(settingsTree).find(node => node.type === "button" && node.props["aria-label"] === "刷新").props.onClick();
assert.equal(loads, 1);

// Select custom pet & already-selected disabled state
const selectButtons = nodes(settingsTree).filter(node => node.type === "button" && ["选择", "已选"].includes(buttonText(node)));
assert.equal(selectButtons.length, 3);
assert.equal(selectButtons[1].props["aria-pressed"], true);
assert.equal(selectButtons[1].props.disabled, true);
await selectButtons[0].props.onClick();
assert.equal(patches.at(-1).selectedAvatarId, "custom:one");

// Slider range, keyboard/pointer commit, reset (including unsaved draft when stored === 112), and folder error
const range = nodes(settingsTree).find(node => node.props?.id === "pet-size");
assert.equal(range.props.min, 80); assert.equal(range.props.max, 224);
await range.props.onKeyUp({ currentTarget: { value: "180" } });
assert.equal(patches.at(-1).petSize, 180);
await range.props.onPointerUp({ currentTarget: { value: "200" } });
assert.equal(patches.at(-1).petSize, 200);
settingsState.preferences = { ...stored, petSize: 112 };
renderSettings();
nodes(settingsTree).find(node => node.props?.id === "pet-size").props.onChange({ target: { value: "201" } });
renderSettings();
assert.equal(nodes(settingsTree).find(node => node.props?.id === "pet-size").props.value, 201);
await nodes(settingsTree).find(node => node.type === "button" && buttonText(node) === "重置").props.onClick();
assert.equal(patches.at(-1).petSize, 112);
renderSettings();
assert.equal(nodes(settingsTree).find(node => node.props?.id === "pet-size").props.value, 112, "reset also clears unsaved draft when persisted size already equals default");
await nodes(settingsTree).find(node => node.type === "button" && buttonText(node) === "打开文件夹").props.onClick();
renderSettings(); assert.match(JSON.stringify(settingsTree), /folder failed/);

// Error state keeps Retry button enabled even when ready=false
settingsState.ready = false;
settingsState.error = "读取失败";
renderSettings();
const retryBtn = nodes(settingsTree).find(node => node.type === "button" && buttonText(node) === "重试");
assert.ok(retryBtn && !retryBtn.props.disabled);
await retryBtn.props.onClick();
assert.equal(loads, 2);

const view = fs.readFileSync("src/components/SettingsView.tsx", "utf8");
assert.match(view, /<PetsSettings\s+state=\{petPreferencesState\}/);
assert.ok(!view.includes("setPetScale") && !view.includes("setPetVisibility"));
assert.ok(app.includes('utility") === "mini-pet"'), "App.tsx exposes lightweight ?utility=mini-pet standalone shell");
assert.ok(app.includes('petVisibility === "always-visible"'), "App.tsx initializes Mini visibility from always-visible preference");
console.log("PASS PT03/PT06 actual settings 26.1120 layout, single 自定义 dialog, stripped custom wheels, selection, visibility, slider keyboard/pointer/reset writes, folder failure, error recovery and shared state wiring");
