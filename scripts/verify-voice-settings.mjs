import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import vm from "node:vm";

const settings = fs.readFileSync("src/components/SettingsView.tsx", "utf8");
for (const unused of ["voiceEngine", "voiceAutoSendDelay", "voiceHotkey", "voiceEnabled", "voiceLanguage"]) {
  assert.ok(!settings.includes(unused), `VS01: remove ineffective ${unused}`);
}
assert.ok(settings.includes('activeSection === "voice" && <VoiceSettings />'));
assert.ok(!settings.includes("handleSaveVisual"), "dedicated settings must not expose generic configuration writes");

// 1. Verify ComposerBox production dictation callbacks (both Web Speech fallback & native recording/transcription)
const source = fs.readFileSync("src/components/ComposerBox.tsx", "utf8");
const ast = ts.createSourceFile("ComposerBox.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const functions = {};
function visit(node) {
  if (
    ts.isVariableDeclaration(node)
    && ["stopDictation", "toggleNativeDictation", "toggleDictation"].includes(node.name.getText(ast))
  ) {
    functions[node.name.getText(ast)] = node.initializer.getText(ast);
  }
  ts.forEachChild(node, visit);
}
visit(ast);

let created = [], active = false, transcribing = false, error = null, text = "prefix", starts = 0, stops = 0;
const invokeCalls = [];
const recordedEntries = [];
class Recognition {
  constructor() { created.push(this); }
  start() { starts++; }
  abort() { stops++; }
}
const scope = {
  window: { SpeechRecognition: Recognition },
  navigator: { language: "zh-CN" },
  isTauriRuntime: () => true,
  tauriInvoke: async (cmd, payload) => {
    invokeCalls.push({ cmd, payload });
    if (cmd === "voice_recording_start") return { recording: true };
    if (cmd === "voice_recording_stop_and_transcribe") {
      return {
        text: "原生离线听写内容",
        engine: payload?.request?.engine ?? "whisper-local",
        language: payload?.request?.language ?? "zh-CN",
        durationMs: 1450,
        truncated: false,
      };
    }
    return null;
  },
  recognitionRef: { current: null },
  nativeDictationRef: { current: null },
  nativeDictationSeqRef: { current: 0 },
  activeVoicePrefsRef: {
    current: {
      microphoneId: "system-default",
      language: "auto",
      dictationEngine: "web-speech",
      whisperCliPath: "",
      whisperModelPath: "",
      playSounds: true,
      recentRecordings: [],
    },
  },
  onDictationRecordedRef: { current: (entry) => { recordedEntries.push(entry); } },
  dictationContext: { current: { key: "a", prompt: text } },
  setIsDictating: (value) => { active = value; },
  setIsTranscribing: (value) => { transcribing = value; },
  setDictationError: (value) => { error = value; },
  isTranscribing: false,
  onPromptInputChange: (value) => { text = value; scope.dictationContext.current.prompt = value; },
};
const context = vm.createContext(scope);
for (const name of ["stopDictation", "toggleNativeDictation", "toggleDictation"]) {
  scope[name] = vm.runInContext(
    ts.transpileModule(`(${functions[name]})`, {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
}

// 1a. Preserved VS01–VS04 Web Speech fallback invariants
const result = (value, final) => Object.assign([{ transcript: value }], { isFinal: final });
scope.toggleDictation();
assert.equal(active, true);
assert.equal(starts, 1);
const first = created.at(-1), lateResult = first.onresult;
first.onresult({ results: [result("one ", true), result("tw", false)] });
assert.equal(text, "prefix one tw");
first.onresult({ results: [result("one ", true), result("two", true)] });
assert.equal(text, "prefix one two");
scope.toggleDictation();
assert.equal(active, false); assert.equal(stops, 1); assert.equal(starts, 1);
lateResult({ results: [result("late", true)] }); assert.equal(text, "prefix one two");
scope.toggleDictation(); const second = created.at(-1);
scope.dictationContext.current.key = "b";
second.onresult({ results: [result("wrong thread", true)] }); assert.equal(text, "prefix one two");
scope.stopDictation(); scope.toggleDictation(); const third = created.at(-1);
scope.dictationContext.current.prompt = "manual"; text = "manual";
third.onresult({ results: [result("overwrite", true)] }); assert.equal(text, "manual");
assert.equal(active, false);
scope.toggleDictation(); const fourth = created.at(-1);
fourth.onerror({ error: "not-allowed" });
assert.match(error, /not-allowed/); assert.equal(active, false);
scope.window.SpeechRecognition = class { start() { throw Error("start failed"); } abort() {} };
scope.toggleDictation(); assert.match(error, /start failed/); assert.equal(active, false);
scope.window.SpeechRecognition = undefined;
scope.toggleDictation(); assert.match(error, /不支持/);
scope.window.SpeechRecognition = Recognition;
scope.toggleDictation();
const unmounted = created.at(-1), oldResult = unmounted.onresult;
scope.stopDictation(false);
oldResult({ results: [result("after unmount", true)] });
assert.equal(text, "manual");

// 1b. Native whisper-local dictation invariants (preserve draft prefix, block manual overwrite, isolate session switch)
scope.activeVoicePrefsRef.current = {
  ...scope.activeVoicePrefsRef.current,
  dictationEngine: "whisper-local",
  language: "zh-CN",
  whisperCliPath: "C:\\whisper\\whisper-cli.exe",
  whisperModelPath: "C:\\whisper\\ggml-base.bin",
};
scope.dictationContext.current = { key: "thread-1", prompt: "已有草稿" };
text = "已有草稿";
error = null;
await scope.toggleNativeDictation();
assert.equal(active, true);
assert.equal(invokeCalls.at(-1).cmd, "voice_recording_start");
await scope.toggleNativeDictation();
assert.equal(active, false);
assert.equal(transcribing, false);
assert.equal(invokeCalls.at(-1).cmd, "voice_recording_stop_and_transcribe");
assert.equal(text, "已有草稿 原生离线听写内容");
assert.equal(recordedEntries.length, 1);
assert.equal(recordedEntries[0].engine, "whisper-local");

// Manual edit during native recording must NOT be overwritten
await scope.toggleNativeDictation();
assert.equal(active, true);
scope.dictationContext.current.prompt = "用户手动改过";
text = "用户手动改过";
await scope.toggleNativeDictation();
assert.equal(text, "用户手动改过");
assert.match(error, /手动修改/);

// Session switch during native recording must drop result cleanly
await scope.toggleNativeDictation();
scope.dictationContext.current.key = "thread-2";
await scope.toggleNativeDictation();
assert.equal(text, "用户手动改过");

assert.ok(source.includes("return () => stopDictation(false);"));
assert.ok(source.includes("[dictationSessionKey]"));

const app = fs.readFileSync("src/App.tsx", "utf8");
const appAst = ts.createSourceFile("App.tsx", app, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const sessionKeys = new Map();
function collectSessionKeys(node) {
  if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(appAst) === "ComposerBox") {
    const prop = (name) => node.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(appAst) === name);
    sessionKeys.set(prop("variant").initializer.text, prop("dictationSessionKey").initializer.expression.getText(appAst));
  }
  ts.forEachChild(node, collectSessionKeys);
}
collectSessionKeys(appAst);
assert.equal(sessionKeys.size, 2);
for (const cloudActive of [false, true]) {
  const state = { promptDraftKey: "local-draft", homeCloud: { active: cloudActive } };
  assert.equal(vm.runInNewContext(sessionKeys.get("thread"), state), "local-draft");
  assert.equal(vm.runInNewContext(sessionKeys.get("home"), state), cloudActive ? "home-cloud" : "local-draft");
}
console.log("PASS VS01-VS04: Web Speech & native whisper-local dictation callbacks preserve drafts, isolate sessions/manual edits and surface failures");

// 2. Verify VoiceSettings production JSX + real hooks + desktop_state persistence + honest Realtime gate
const compileCjs = (file) => ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.React,
    esModuleInterop: true,
  },
}).outputText;

const persisted = new Map([
  ["voice-microphone-id", "system-default"],
  ["voice-language", "auto"],
  ["voice-dictation-engine", "whisper-local"],
  ["voice-whisper-cli-path", ""],
  ["voice-whisper-model-path", ""],
  ["voice-play-sounds", true],
  ["voice-recent-recordings", [
    {
      id: "rec-initial",
      timestamp: "2026-11-29T11:00:00.000Z",
      engine: "whisper-local",
      language: "zh-CN",
      text: "历史听写示例",
      durationMs: 1200,
    },
  ]],
]);
const voiceInvokes = [];
const stateSlots = [];
let cursor = 0;
let effectQueue = [];
const listeners = new Map();

const mockReact = {
  createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity) }),
  useState(initial) {
    const idx = cursor++;
    if (!(idx in stateSlots)) {
      stateSlots[idx] = { value: typeof initial === "function" ? initial() : initial };
    }
    return [
      stateSlots[idx].value,
      (next) => {
        stateSlots[idx].value = typeof next === "function" ? next(stateSlots[idx].value) : next;
      },
    ];
  },
  useRef(initial) {
    const idx = cursor++;
    if (!(idx in stateSlots)) stateSlots[idx] = { current: initial };
    return stateSlots[idx];
  },
  useCallback(fn) { return fn; },
  useEffect(fn, deps) {
    const idx = cursor++;
    const prev = stateSlots[idx];
    if (!prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]))) {
      effectQueue.push(() => {
        prev?.cleanup?.();
        stateSlots[idx] = { deps, cleanup: fn() };
      });
    }
  },
};
mockReact.useLayoutEffect = mockReact.useEffect;

const mockBridge = {
  isTauriRuntime: () => true,
  tauriInvoke: async (cmd, args) => {
    voiceInvokes.push({ cmd, args });
    if (cmd === "desktop_state_get") return persisted.has(args.key) ? persisted.get(args.key) : null;
    if (cmd === "desktop_state_set") { persisted.set(args.key, args.value); return null; }
    if (cmd === "voice_capabilities_get") {
      return {
        microphones: [
          { id: "system-default", name: "系统默认", isDefault: true },
          { id: "USB Mic (Realtek)", name: "USB Mic (Realtek)", isDefault: false },
        ],
        whisperReady: false,
        whisperCliPath: null,
        whisperModelPath: null,
        whisperDefaultDir: "C:\\Users\\test\\.codex\\voice\\whisper",
        hasOpenAiApiKey: false,
        realtimeEligible: false,
        recordingActive: false,
      };
    }
    if (cmd === "voice_whisper_verify_model") {
      return {
        cliValid: true,
        cliPath: args.request.cliPath,
        modelValid: true,
        modelPath: args.request.modelPath,
        modelSizeBytes: 1024,
        sha256: "a".repeat(64),
        message: "模型与 Whisper CLI 校验通过。",
      };
    }
    if (cmd === "voice_realtime_session_check") {
      return {
        eligible: false,
        hasApiKey: false,
        sessionReady: false,
        model: null,
        expiresAt: null,
        message: "未检测到宿主环境变量 OPENAI_API_KEY，无法启用 OpenAI Realtime 实时语音。",
      };
    }
    throw Error(`Unexpected invoke: ${cmd}`);
  },
};

const mockWindow = {
  addEventListener: (name, fn) => listeners.set(name, fn),
  removeEventListener: (name, fn) => { if (listeners.get(name) === fn) listeners.delete(name); },
  dispatchEvent: (evt) => { listeners.get(evt.type)?.(evt); },
  localStorage: { getItem: () => null, setItem: () => {} },
};
class MockCustomEvent {
  constructor(type, init) { this.type = type; this.detail = init?.detail; }
}

const loadModule = (file, deps = {}) => {
  const mod = { exports: {} };
  vm.runInNewContext(compileCjs(file), {
    exports: mod.exports,
    module: mod,
    window: mockWindow,
    CustomEvent: MockCustomEvent,
    console,
    require(name) {
      if (name === "react") return mockReact;
      if (name.endsWith(".css")) return {};
      if (deps[name]) return deps[name];
      throw Error(`Unexpected import ${name} from ${file}`);
    },
  });
  return mod.exports;
};

const voicePrefsMod = loadModule("src/voicePreferences.ts", { "./bridge": mockBridge });
const stubSelect = {
  GeneralPreferenceSelect: (props) => ({ type: "select-stub", props, children: [] }),
};
const voiceViewMod = loadModule("src/components/VoiceSettings.tsx", {
  "../voicePreferences": voicePrefsMod,
  "./GeneralPreferenceSelect": stubSelect,
});

const flatten = (node) => !node || typeof node !== "object"
  ? []
  : [node, ...(Array.isArray(node.children) ? node.children.flatMap(flatten) : [])];

const renderAndFlush = async () => {
  cursor = 0;
  const tree = voiceViewMod.VoiceSettings();
  const pending = effectQueue.splice(0);
  pending.forEach((fn) => fn());
  await new Promise((resolve) => setTimeout(resolve, 10));
  cursor = 0;
  return voiceViewMod.VoiceSettings();
};

let tree = await renderAndFlush();
tree = await renderAndFlush();
const allNodes = flatten(tree);
const byId = (id) => allNodes.find((n) => n.props?.id === id);

assert.ok(byId("voice-microphone"), "renders microphone select");
assert.ok(byId("voice-language"), "renders language select");
assert.equal(byId("voice-refresh-capabilities"), undefined, "strips non-official mic refresh button");
assert.equal(byId("voice-dictation-engine"), undefined, "strips custom dictation engine wheel");
assert.equal(byId("voice-whisper-cli-path"), undefined, "strips custom whisper CLI path input");
assert.equal(byId("voice-whisper-model-path"), undefined, "strips custom whisper model path input");
assert.equal(byId("voice-whisper-verify"), undefined, "strips custom whisper verify button");
assert.equal(byId("voice-realtime-check"), undefined, "strips custom OPENAI_API_KEY Realtime probe button");
assert.ok(byId("voice-chat-voice")?.props?.disabled === true, "honestly greys out voice chat voice selector");
assert.ok(byId("voice-live-transcript")?.props?.disabled === true, "honestly greys out live transcript switch");
assert.ok(byId("voice-play-sounds"), "renders play sounds switch");
assert.equal(byId("voice-play-sounds").props.disabled, false, "play sounds switch stays interactive");
assert.ok(byId("voice-duck-other-apps")?.props?.disabled === true, "honestly greys out duck-other-apps switch");
assert.ok(byId("voice-global-dictation")?.props?.disabled === true, "honestly greys out global dictation");
assert.ok(byId("voice-dictation-dictionary")?.props?.disabled === true, "honestly greys out dictation dictionary");
assert.ok(byId("voice-history-clear"), "renders recent recordings clear button");

// Only #voice-play-sounds is an enabled switch; unsupported voice/dictation switches are honestly disabled
const enabledSwitches = allNodes.filter((n) => n.props?.role === "switch" && !n.props?.disabled);
assert.equal(enabledSwitches.length, 1);
assert.equal(enabledSwitches[0].props.id, "voice-play-sounds");
assert.doesNotMatch(JSON.stringify(byId("voice-history-list")), /whisper\.cpp|Web Speech/);

// Verify microphone options include system-default + real WinMM device
assert.equal(byId("voice-microphone").props.options.length, 2);
assert.equal(byId("voice-microphone").props.options[1].value, "USB Mic (Realtek)");

// Verify recent recordings render and clear persists empty array
assert.match(JSON.stringify(byId("voice-history-list")), /历史听写示例/);
await byId("voice-language").props.onChange("zh-CN");
await byId("voice-play-sounds").props.onChange({ target: { checked: false } });
await byId("voice-history-clear").props.onClick();
await new Promise((resolve) => setTimeout(resolve, 10));
assert.equal(persisted.get("voice-language"), "zh-CN");
assert.equal(persisted.get("voice-play-sounds"), false);
assert.deepEqual(Array.from(persisted.get("voice-recent-recordings")), []);

console.log("PASS VS05 VoiceSettings: Official 506449 layout, real microphones, play-sounds switch, recent recordings & honest disabled voice/dictation rows verified");
