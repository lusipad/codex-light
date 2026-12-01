import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(file, imports, globals = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText, { exports, URL, AbortController, require: name => imports[name], ...globals });
  return exports;
}
const identity = { accountId: "account", userId: "user", generation: 3 };
let account = { account: { type: "chatgpt", email: "auth@example.invalid", planType: "pro" }, workspaceRouting: { chatgptAccountId: "account" } };
let readAccount = async () => account, readIdentity = async () => identity, read, mutate;
const calls = [];
const api = load("src/accountProfile.ts", {
  "./config": { accountRead: () => readAccount() },
  "./chatgptService": { serviceIdentity: signal => readIdentity(signal),
    readChatgptService: (operation, params, expected, signal) => { calls.push({ operation, params, expected, signal }); return read(operation); },
    mutateAccountProfile: (...args) => mutate(...args), serviceErrorMessage: cause => cause.message || String(cause) },
});
const me = { id: "user", name: "真实账户姓名", email: "me@example.invalid", picture: "https://example.invalid/me" };
const publicBody = { profile_details: { display_name: "不同公开名称", description: "实际简介", username: "actual~123", profile_url: "https://example.invalid/u/actual~123", profile_picture_url: "https://example.invalid/public" }, viewer_access: { can_edit: false } };
read = async operation => operation === "account_me" ? me : operation === "profile_identity" ? publicBody : { ...publicBody, can_edit: true, is_self: false };
let snapshot = await api.loadAccountProfile(new AbortController().signal);
assert.equal(snapshot.me.name, "真实账户姓名"); assert.equal(snapshot.profile.displayName, "不同公开名称");
assert.equal(snapshot.page.canEdit, true); assert.equal(snapshot.page.isSelf, false);
assert.equal(snapshot.profile.canEditUsername, true, "valid viewer access missing username flag follows official non-denial branch");
assert.equal(snapshot.me.picture, "https://example.invalid/me"); assert.equal(snapshot.profile.pictureUrl, "https://example.invalid/public");
assert.equal(snapshot.profile.profileUrl, "https://example.invalid/u/actual~123");
assert.deepEqual(calls.map(call => call.operation), ["account_me", "profile_identity", "profile_page"]);
assert.ok(calls.every(call => Object.keys(call.params).length === 0 && call.expected === identity));
for (const permission of [false, "true", 1, undefined]) {
  const body = { ...publicBody, viewer_access: permission === undefined ? undefined : { can_edit_username: permission } };
  assert.equal(api.decodePublicProfile(body).canEditUsername, permission === false ? false : null);
}
assert.equal(api.decodePublicProfile({ ...publicBody, viewer_access: { can_edit_username: null } }).canEditUsername, true);
assert.equal(api.decodePublicProfile({ profile_details: { profile_url: "javascript:alert(1)", profile_picture_url: "file:///C:/private" } }).profileUrl, null);
assert.throws(() => api.decodeAccountMe({ ...me, id: "other" }, identity), /身份不符/);
assert.throws(() => api.decodePublicProfile([]));
read = async operation => { if (operation === "account_me") throw Error("me unavailable"); return operation === "profile_identity" ? publicBody : null; };
snapshot = await api.loadAccountProfile(new AbortController().signal);
assert.equal(snapshot.me, null); assert.equal(snapshot.profile.displayName, "不同公开名称"); assert.equal(snapshot.page, null); assert.match(snapshot.errors.me, /me unavailable/);
let revisions = 0; readIdentity = async () => ({ ...identity, generation: ++revisions === 1 ? 3 : 4 });
await assert.rejects(() => api.loadAccountProfile(new AbortController().signal), /账户发生变化/);
readIdentity = async () => identity; readAccount = async () => ({ account: null }); calls.length = 0;
snapshot = await api.loadAccountProfile(new AbortController().signal); assert.equal(snapshot.identity, null); assert.equal(calls.length, 0);
console.log("PASS AP-B01: real sources remain distinct; partial/restricted data, URLs and permissions preserve semantics; identity generations and signed-out states cannot borrow profile data");

assert.equal(api.normalizeUsername("  @ real_name "), "real_name");
for (const value of ["abc", "a.b_c-d", "abc.data", "abc.html", "a".repeat(20)]) assert.equal(api.usernameValidationMessage(value), null);
for (const value of ["ab", "a".repeat(21), "Name", "中文名", "a b", ".abc", "abc-", "@@abc", "abc~123"]) assert.ok(api.usernameValidationMessage(value));
const mutations = [];
mutate = async (...args) => { mutations.push(args); return { verification: "confirmed", body: { available: true }, readback: {} }; };
await api.updateAccountName(" 姓名原串 ", identity, new AbortController().signal);
assert.equal(mutations.at(-1)[1].name, " 姓名原串 ");
await api.updatePublicProfile({ bio: "" }, identity, new AbortController().signal);
assert.deepEqual(Object.keys(mutations.at(-1)[1]), ["description"]); assert.equal(mutations.at(-1)[1].description, "");
assert.equal((await api.checkProfileUsername("abc", identity, new AbortController().signal)).available, true);
mutate = async () => ({ body: { available: "true" } });
await assert.rejects(() => api.checkProfileUsername("abc", identity, new AbortController().signal), /无法确认/);
console.log("PASS AP-B02: exact username normalization/format without invented suffix bans; account name raw string and sparse public fields; malformed availability cannot authorize save");

const ipc = [], storage = new Map(); let response;
const bridge = { tauriInvoke: async (command, args) => { ipc.push({ command, args }); return response(command, args); } };
const transport = load("src/chatgptService.ts", { "./bridge": bridge, "./remoteReview": load("src/remoteReview.ts", {}) }, {
  crypto: { randomUUID: () => "fixture-request" }, navigator: { userAgent: "fixture", userAgentData: { platform: "Windows", brands: [{ brand: "Chromium", version: "130" }] } },
  localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
});
response = async (_command, args) => ({ requestId: args.request.requestId, identity, verification: "confirmed", body: {}, readback: me });
await transport.mutateAccountProfile("account_name", { name: "原串" }, identity, new AbortController().signal);
assert.equal(ipc.at(-1).command, "profile_mutation"); assert.equal(ipc.at(-1).args.request.operation, "account_name");
assert.ok(!JSON.stringify(ipc).includes("token")); assert.deepEqual([...storage.keys()], ["codex_service_device_id_v1"]);
response = async (_command, args) => ({ requestId: args.request.requestId, identity: { ...identity, userId: "other" }, verification: "confirmed", body: {}, readback: me });
await assert.rejects(() => transport.mutateAccountProfile("account_name", { name: "raw" }, identity, new AbortController().signal), /账号发生变化/);
const controller = new AbortController(); controller.abort(); const count = ipc.length;
await assert.rejects(() => transport.mutateAccountProfile("profile", { description: "" }, identity, controller.signal), /取消/); assert.equal(ipc.length, count);
assert.match(transport.serviceErrorMessage({ code: "profile_bio_rejected" }), /简介未通过审核/);
console.log("PASS AP-B03: actual mutation IPC binds request/account/user/generation and browser context; cancelled writes never invoke host; profile credentials do not enter storage or renderer parameters");

// AP-B04: Full /profiles/me/page decoding, relative profile_url resolution, photo shapes, stats, activity, insights, plugins & pins
const plain = value => JSON.parse(JSON.stringify(value));
assert.deepEqual(plain(api.resolveProfileUrl("/u/ipa763")), { profileUrl: "https://chatgpt.com/u/ipa763", profilePath: "/u/ipa763" });
assert.deepEqual(plain(api.resolveProfileUrl("/w/acme/ipa763")), { profileUrl: "https://chatgpt.com/w/acme/ipa763", profilePath: "/w/acme/ipa763" });
assert.deepEqual(plain(api.resolveProfileUrl("https://example.invalid/u/actual~123")), { profileUrl: "https://example.invalid/u/actual~123", profilePath: "/u/actual~123" });
for (const bad of ["//evil.test/u/a", "/u/../admin", "/u/foo%2e%2e", "http://chatgpt.com/u/a", "javascript:alert(1)", "https://user:pass@chatgpt.com/u/a"]) {
  assert.deepEqual(plain(api.resolveProfileUrl(bad)), { profileUrl: null, profilePath: null }, `must reject ${bad}`);
}
for (const [uiShape, apiStyle] of [
  ["circle", "circle"], ["blossom", "scalloped_circle"], ["square", "rounded_square"], ["oval", "oval"], ["scalloped", "scalloped_oval"],
]) {
  assert.equal(api.photoShapeFromApi(apiStyle), uiShape);
  assert.equal(api.photoShapeToApi(uiShape), apiStyle);
}
assert.equal(api.photoShapeFromApi("unknown_style"), "circle");

const richPageBody = {
  is_self: true,
  can_edit: true,
  can_edit_username: true,
  has_public_personal_profile: true,
  profile_details: {
    display_name: "ipad lus",
    description: "Building Codex",
    username: "ipa763",
    profile_url: "/u/ipa763",
    profile_picture_url: "https://cdn.example.invalid/avatar.png",
    photo_frame_style: "scalloped_circle",
  },
  page: {
    page_version: "ver-42",
    workspace_id: "ws-1",
    workspace_name: "Acme",
    visibility: {
      value: "private",
      can_edit: true,
      selectable_options: ["private", "public", "public_searchable", "unknown_future_mode"],
      restriction_reason: "enterprise_membership",
    },
    display_settings: {
      show_usage_stats_section: true,
      show_activity_graph_section: false,
      show_insights_section: true,
      show_top_plugins_section: false,
    },
    workspace_display_settings: { activity_enabled: false },
    stats: {
      current_streak_days: 5,
      longest_streak_days: 19,
      agentic: { lifetime_tokens: 1_234_567, peak_daily_tokens: 98_765, longest_running_turn_sec: 125 },
    },
    activity_graph: {
      daily_usage_buckets: [
        { start_date: "2026-11-29", tokens: 1200, chat_turns: 3 },
        { start_date: "bad-date", tokens: 999, chat_turns: 1 },
      ],
      weekly_usage_buckets: [{ start_date: "2026-11-23", tokens: 8000, chat_turns: 12 }],
      cumulative_daily_usage_buckets: [{ start_date: "2026-11-29", tokens: 50000, chat_turns: 40 }],
    },
    insights: {
      total_skills_used: 18,
      unique_skills_used: 6,
      agentic: {
        fast_mode_usage_percentage: 35,
        most_used_reasoning_effort: "high",
        most_used_reasoning_effort_percentage: 68,
        total_threads: 42,
      },
    },
    top_plugins_by_remote_id: [
      { remote_plugin_id: "linear@openai-curated", plugin_name: "Linear", logo_url: "https://cdn.example.invalid/linear.png", usage_count: 14 },
      { remote_plugin_id: "secret@created-by-me-remote", plugin_name: "Private", logo_url: null, usage_count: 99 },
      { remote_plugin_id: "local@dev-mode", plugin_name: "Dev", logo_url: null, usage_count: 50 },
    ],
    pins: {
      max_pins: 6,
      items: [
        { id: "site:c2l0ZS0x", artifact_id: "site-1", kind: "site", title: "Demo Site", description: "Live", open_url: "https://demo.example.invalid", thumbnail_url: "https://cdn.example.invalid/thumb.png" },
        { pin_id: "skill:c2tpbGwtMQ==", artifact_id: "skill-1", kind: "skill", title: "Code Review", description: "Checks diffs", icon: "sparkles" },
        { id: "other:x", artifact_id: "x", kind: "unsupported", title: "Ignored" },
      ],
    },
  },
};
const decodedPage = api.decodePublicProfile(richPageBody, true);
assert.equal(decodedPage.profileUrl, "https://chatgpt.com/u/ipa763");
assert.equal(decodedPage.profilePath, "/u/ipa763");
assert.equal(decodedPage.photoShape, "blossom");
assert.equal(decodedPage.pageVersion, "ver-42");
assert.equal(decodedPage.workspaceId, "ws-1");
assert.equal(decodedPage.workspaceName, "Acme");
assert.equal(decodedPage.hasPublicPersonalProfile, true);
assert.deepEqual(plain(decodedPage.visibility), {
  value: "private",
  canEdit: true,
  selectableOptions: ["private", "public", "public_searchable"],
  restrictionReason: "enterprise_membership",
});
assert.deepEqual(plain(decodedPage.displayOptions), {
  showUsageStatistics: true,
  showActivityGraph: false,
  showInsights: true,
  showTopPlugins: false,
  showSiteArtifacts: true,
});
assert.equal(decodedPage.workspaceActivityEnabled, false);
assert.equal(decodedPage.hasStatsError, false);
assert.deepEqual(plain(decodedPage.stats), {
  currentStreakDays: 5,
  longestStreakDays: 19,
  totalTextTokens: 1_234_567,
  peakTokens: 98_765,
  longestTaskDurationMs: 125_000,
});
assert.deepEqual(plain(decodedPage.activity.daily.tokens), [{ date: "2026-11-29", credits: 1200 }]);
assert.equal(decodedPage.usesDirectPluginDetails, true);
assert.equal(decodedPage.insights.invocations.length, 1, "created-by-me-remote and dev-mode plugins must be filtered");
assert.equal(decodedPage.insights.invocations[0].pluginId, "linear@openai-curated");
assert.equal(decodedPage.insights.fastModePercent, 35);
assert.equal(decodedPage.insights.reasoningEffort, "high");
assert.equal(decodedPage.pins.maxPins, 6);
assert.equal(decodedPage.pins.items.length, 2);
assert.equal(decodedPage.pins.items[0].openUrl, "https://demo.example.invalid/");
assert.equal(decodedPage.pins.items[1].kind, "skill");
const nullStatsPage = api.decodePublicProfile({ profile_details: { display_name: "A" }, page: { stats: null } }, true);
assert.equal(nullStatsPage.hasStatsError, true);
assert.equal(nullStatsPage.stats, null);
assert.deepEqual(
  plain(api.profileDisplayOptionsDiff(api.defaultProfileDisplayOptions(), decodedPage.displayOptions)),
  { show_activity_graph_section: false, show_top_plugins_section: false },
);
assert.equal(api.blockedUsernameSuffix("foo.data"), ".data");
assert.equal(api.blockedUsernameSuffix("foo.html"), null);
assert.equal(api.blockedUsernameSuffix("foo.html", true), ".html");
console.log("PASS AP-B04: full /profiles/me/page decoding, relative /u & /w profile URLs, 5 photo shapes, stats/activity/insights/plugin filter/pins, and display_settings diff");

// AP-B05: Photo upload IPC, visibility/display/pins v2 mutations, pin ID encoding, and new error codes
response = async (_command, args) => ({ requestId: args.request.requestId, identity, assetPointer: "file-service://file-abc" });
const uploaded = await transport.uploadProfilePhoto({ filename: "avatar.png", mimeType: "image/png", bytesBase64: "iVBORw0KGgo=" }, identity, new AbortController().signal);
assert.equal(uploaded.assetPointer, "file-service://file-abc");
assert.equal(ipc.at(-1).command, "profile_photo_upload");
assert.equal(ipc.at(-1).args.request.mimeType, "image/png");
await assert.rejects(
  () => transport.uploadProfilePhoto({ filename: "bad.gif", mimeType: "image/gif", bytesBase64: "R0lGODlh" }, identity, new AbortController().signal),
  /JPEG|PNG|WebP/,
);
await assert.rejects(
  () => transport.uploadProfilePhoto({ filename: "../evil.png", mimeType: "image/png", bytesBase64: "iVBORw0KGgo=" }, identity, new AbortController().signal),
  /文件名无效/,
);
response = async (_command, args) => ({ requestId: args.request.requestId, identity: { ...identity, generation: 99 }, assetPointer: "file-service://x" });
await assert.rejects(
  () => transport.uploadProfilePhoto({ filename: "avatar.png", mimeType: "image/png", bytesBase64: "iVBORw0KGgo=" }, identity, new AbortController().signal),
  /账号发生变化/,
);
assert.match(transport.serviceErrorMessage({ code: "profile_pin_limit_reached" }), /上限/);
assert.match(transport.serviceErrorMessage({ code: "profile_pin_sharing_failed" }), /共享权限/);
assert.match(transport.serviceErrorMessage({ code: "profile_page_update_conflict" }), /其他位置更新/);

const uploadCalls = [];
const apiFull = load("src/accountProfile.ts", {
  "./config": { accountRead: () => readAccount() },
  "./chatgptService": {
    serviceIdentity: signal => readIdentity(signal),
    readChatgptService: (operation, params, expected, signal) => { calls.push({ operation, params, expected, signal }); return read(operation, params); },
    mutateAccountProfile: (...args) => mutate(...args),
    uploadProfilePhoto: (input, expected, signal) => { uploadCalls.push({ input, expected, signal }); return Promise.resolve({ assetPointer: "file-service://uploaded-1" }); },
    serviceErrorMessage: cause => cause.message || String(cause),
  },
});
mutations.length = 0;
mutate = async (...args) => { mutations.push(args); return { verification: "confirmed", body: {}, readback: {} }; };
await apiFull.updatePublicProfile({ photoShape: "scalloped", profileAssetPointer: "sediment://img-1" }, identity, new AbortController().signal);
assert.deepEqual(plain(mutations.at(-1)[1]), { photo_frame_style: "scalloped_oval", profile_asset_pointer: "sediment://img-1" });
const photoSave = await apiFull.uploadAndSaveProfilePhoto({ filename: "a.webp", mimeType: "image/webp", bytesBase64: "UklGRg==" }, identity, new AbortController().signal);
assert.equal(photoSave.assetPointer, "file-service://uploaded-1");
assert.equal(mutations.at(-1)[0], "profile");
assert.deepEqual(plain(mutations.at(-1)[1]), { profile_asset_pointer: "file-service://uploaded-1" });
await apiFull.updateProfileVisibility("public_searchable", identity, new AbortController().signal);
assert.equal(mutations.at(-1)[0], "profile_visibility");
assert.deepEqual(plain(mutations.at(-1)[1]), { profile_visibility: "public_searchable" });
await assert.rejects(() => apiFull.updateProfileVisibility("workspace", identity, new AbortController().signal), /不支持/);
await apiFull.updateProfileDisplaySettings({ showInsights: false, showUsageStatistics: true }, identity, new AbortController().signal);
assert.equal(mutations.at(-1)[0], "profile_display_settings");
assert.deepEqual(plain(mutations.at(-1)[1]), { display_settings: { show_insights_section: false, show_usage_stats_section: true } });
await assert.rejects(() => apiFull.updateProfileDisplaySettings({}, identity, new AbortController().signal), /没有需要更新/);

read = async (operation, params) => {
  if (operation === "profile_pins_v2") {
    return { items: [{ id: "site:c2l0ZS0x", artifact_id: "site-1", kind: "site", title: "My Site", open_url: "https://my.example.invalid" }], max_pins: 6, page_version: 7 };
  }
  if (operation === "profile_pin_options_v2") {
    return {
      items: [
        { artifact: { id: "site:c2l0ZS0x", artifact_id: "site-1", kind: "site", title: "My Site" }, eligibility: "eligible", sharing_audience: "public", required_sharing_audience: null },
        { artifact: { id: "site:c2l0ZS0y", artifact_id: "site-2", kind: "site", title: "Private Site" }, eligibility: "requires_sharing", sharing_audience: "private", required_sharing_audience: "public" },
      ],
      next_cursor: params.cursor ? null : "cursor-2",
    };
  }
  return { pins: { items: [], max_pins: 6 }, page_version: 7 };
};
const pinsV2 = await apiFull.loadProfilePinsV2(identity, new AbortController().signal);
assert.equal(pinsV2.pageVersion, 7);
assert.equal(pinsV2.items[0].artifactId, "site-1");
const optsPage = await apiFull.loadProfilePinOptions({ kind: "site", limit: 20 }, identity, new AbortController().signal);
assert.equal(optsPage.items.length, 2);
assert.equal(optsPage.items[1].requiredSharingAudience, "public");
assert.equal(optsPage.nextCursor, "cursor-2");
mutate = async (...args) => {
  mutations.push(args);
  return { verification: "confirmed", body: { items: [{ id: "site:c2l0ZS0y", artifact_id: "site-2", kind: "site", title: "Private Site" }], max_pins: 6, page_version: 8 }, readback: null };
};
const savedPins = await apiFull.saveProfilePins([{ kind: "site", artifactId: "site-2", sharingTarget: "public" }], 7, identity, new AbortController().signal);
assert.equal(mutations.at(-1)[0], "profile_pins");
assert.deepEqual(plain(mutations.at(-1)[1]), {
  pins: [{ id: `site:${Buffer.from("site-2", "utf8").toString("base64")}`, sharing_target: "public" }],
  expected_version: 7,
});
assert.equal(savedPins.saved.pageVersion, 8);
console.log("PASS AP-B05: photo upload IPC & validation, visibility/display_settings/pins v2 mutations, base64 pin encoding, and new error codes");

// AP-B06: Extended usePublicProfileSettings state machine (inline edit, photo upload+shape+display save, username debounce, preview, visibility, showcase)
let hookSlots = [], hookCursor = 0, hookEffects = [], hookScheduled = [], hookChanged = false, hookTimers = new Map(), hookTime = 0, hookTimerId = 0;
const hookReact = {
  useState(initial) {
    const idx = hookCursor++;
    if (!(idx in hookSlots)) hookSlots[idx] = typeof initial === "function" ? initial() : initial;
    return [hookSlots[idx], val => { const next = typeof val === "function" ? val(hookSlots[idx]) : val; if (!Object.is(next, hookSlots[idx])) hookChanged = true; hookSlots[idx] = next; }];
  },
  useRef(initial) { const idx = hookCursor++; return hookSlots[idx] ||= { current: initial }; },
  useEffect(cb, deps) {
    const idx = hookCursor++, old = hookEffects[idx];
    if (!old || !deps || deps.some((v, i) => !Object.is(v, old.deps[i]))) hookScheduled.push(() => { old?.cleanup?.(); hookEffects[idx] = { deps, cleanup: cb() }; });
  },
};
const hookWindow = { addEventListener() {}, removeEventListener() {} };
let hookSnapshot = {
  account,
  identity,
  me: { id: "user", name: "Me", email: "me@example.invalid", picture: null },
  profile: api.decodePublicProfile(richPageBody),
  page: api.decodePublicProfile({ ...richPageBody, page: { ...richPageBody.page, visibility: { value: "public", can_edit: true, selectable_options: ["private", "public", "public_searchable"], restriction_reason: null } } }, true),
  errors: {},
};
let hookMutateHandler;
const hookCalls = [];
const hookAccountClient = {
  ...apiFull,
  loadAccountProfile: async () => hookSnapshot,
  updatePublicProfile: async (edits, id, sig) => { hookCalls.push(["profile", edits]); return hookMutateHandler("profile", edits, id, sig); },
  updateProfileDisplaySettings: async (patch, id, sig) => { hookCalls.push(["display", patch]); return hookMutateHandler("display", patch, id, sig); },
  updateProfileVisibility: async (vis, id, sig) => { hookCalls.push(["visibility", vis]); return hookMutateHandler("visibility", vis, id, sig); },
  uploadAndSaveProfilePhoto: async (photo, id, sig) => { hookCalls.push(["photoDirect", photo]); return hookMutateHandler("photoDirect", photo, id, sig); },
  checkProfileUsername: async (name, id, sig) => { hookCalls.push(["usernameCheck", name]); return hookMutateHandler("usernameCheck", name, id, sig); },
  updateProfileUsername: async (name, id, sig) => { hookCalls.push(["username", name]); return hookMutateHandler("username", name, id, sig); },
  loadProfilePinsV2: async () => ({ items: hookSnapshot.page.pins.items, maxPins: 6, pageVersion: "ver-42" }),
  loadProfilePinsLegacy: async () => ({ items: [], maxPins: 6, pageVersion: "ver-42" }),
  loadProfilePinOptions: async ({ kind, cursor }) => ({
    items: [{ pin: { id: `${kind}:MQ==`, pinId: `${kind}:MQ==`, artifactId: "1", kind, title: `${kind}-${cursor || "p1"}`, description: null, openUrl: null, thumbnailUrl: null, icon: null }, eligibility: "eligible", sharingAudience: "public", requiredSharingAudience: null }],
    nextCursor: cursor ? null : "next-1",
  }),
  saveProfilePins: async (pins, expectedVersion) => { hookCalls.push(["pins", pins, expectedVersion]); return hookMutateHandler("pins", pins, expectedVersion); },
};
const hookMod = load("src/publicProfileSettings.ts", {
  react: hookReact,
  "./accountProfile": hookAccountClient,
  "./bridge": { tauriListen: async () => () => {} },
  "./chatgptService": {
    serviceErrorMessage: err => err?.message || String(err),
    uploadProfilePhoto: async photo => { hookCalls.push(["uploadPhoto", photo]); return { assetPointer: "file-service://pane-upload" }; },
  },
}, {
  window: hookWindow,
  setTimeout: (cb, ms) => { const id = ++hookTimerId; hookTimers.set(id, { at: hookTime + ms, cb }); return id; },
  clearTimeout: id => hookTimers.delete(id),
});
let state;
function renderHook() {
  let guardCount = 0;
  do {
    assert.ok(guardCount++ < 12, "hook must converge");
    hookCursor = 0; hookChanged = false;
    state = hookMod.usePublicProfileSettings({ accountIdentity: "account", connectionIdentity: "conn:1" });
    hookScheduled.splice(0).forEach(fn => fn());
  } while (hookChanged);
}
const settleHook = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); renderHook(); };
const advanceHook = async ms => {
  hookTime += ms;
  for (const [id, t] of [...hookTimers]) if (t.at <= hookTime) { hookTimers.delete(id); t.cb(); }
  await settleHook();
};
renderHook(); await settleHook();
assert.equal(state.canEdit, true);
assert.equal(state.canPreview, true);
assert.equal(state.canEditUsername, true);
assert.equal(state.blockedSuffix, null);

// Preview toggle
state.enterPreview(); renderHook(); assert.equal(state.previewMode, true);
state.exitPreview(); renderHook(); assert.equal(state.previewMode, false);

// Inline edit + moderation error
hookMutateHandler = async (op, edits) => {
  if (op === "profile" && edits.displayName === "Bad") throw { code: "profile_name_rejected", message: "显示名称未通过审核" };
  return { verification: "confirmed", body: {}, readback: { profile_details: { display_name: edits.displayName ?? "ipad lus", description: edits.bio ?? "Building Codex" } } };
};
assert.equal(await state.saveInlineField("displayName", "Bad"), false); renderHook();
assert.match(state.inlineErrors.displayName, /审核/);
assert.equal(await state.saveInlineField("displayName", "Good Name"), true); renderHook();
assert.equal(state.profile.displayName, "Good Name");

// Combined edit pane save (photo upload + shape + displayOptions)
state.openEditor(); renderHook();
state.setPhotoShape("oval"); renderHook();
state.setPendingPhoto({ filename: "crop.jpg", mimeType: "image/jpeg", bytesBase64: "/9j/4AAQ" }); renderHook();
state.setDisplayOption("showActivityGraph", true); renderHook();
assert.equal(state.effectiveDisplayOptions.showActivityGraph, true, "editing reflects draft display options live");
hookMutateHandler = async (op) => {
  if (op === "profile") {
    return { verification: "confirmed", body: {}, readback: { profile_details: { display_name: "Good Name", description: "Building Codex", photo_frame_style: "oval", profile_picture_url: "https://cdn.example.invalid/new-avatar.jpg" } } };
  }
  return { verification: "confirmed", body: {}, readback: { display_settings: { show_usage_stats_section: true, show_activity_graph_section: true, show_insights_section: true, show_top_plugins_section: false, show_site_artifacts_section: true } } };
};
await state.save(); await settleHook();
assert.equal(state.editing, false);
assert.equal(state.profile.photoShape, "oval");
assert.equal(state.profile.pictureUrl, "https://cdn.example.invalid/new-avatar.jpg");
assert.equal(state.page.displayOptions.showActivityGraph, true);

// Username dialog 400ms debounce + save
hookMutateHandler = async (op, arg) => {
  if (op === "usernameCheck") return { available: arg === "new_handle" };
  return { verification: "confirmed", body: {}, readback: { profile_details: { username: "new_handle", profile_url: "/u/new_handle" } } };
};
state.openUsernameDialog(); renderHook();
assert.equal(state.usernameDialogOpen, true);
state.setUsernameDraft("new_handle"); renderHook();
await advanceHook(399); assert.equal(state.usernameAvailability.status, "checking");
await advanceHook(1); assert.equal(state.usernameAvailability.status, "available");
assert.equal(await state.saveUsername(), true); await settleHook();
assert.equal(state.usernameDialogOpen, false);

// Share visibility toggle to private exits preview
hookMutateHandler = async () => ({ verification: "confirmed", body: {}, readback: { page: { visibility: { value: "private" } } } });
assert.equal(await state.updateVisibility("private"), true); await settleHook();
assert.equal(state.visibility.value, "private");
assert.equal(state.visibilityNotice, "可见性已更新");
assert.equal(state.canPreview, false);

// Showcase editor open + paginate + conflict + save
state.openShowcaseEditor(); await settleHook();
assert.equal(state.showcaseEditorOpen, true);
assert.equal(state.showcaseOptions.site.length, 1);
assert.equal(state.showcaseNextCursor.site, "next-1");
await state.loadMoreShowcaseOptions("site"); await settleHook();
assert.equal(state.showcaseNextCursor.site, null);
hookMutateHandler = async () => { throw { code: "profile_page_update_conflict", message: "conflict" }; };
assert.equal(await state.saveShowcaseSelection([{ kind: "site", artifactId: "site-1" }]), false); renderHook();
assert.equal(state.showcaseConflict, true);
hookMutateHandler = async () => ({ mutation: { verification: "confirmed", body: {}, readback: null }, saved: { items: [{ id: "site:c2l0ZS0x", pinId: "site:c2l0ZS0x", artifactId: "site-1", kind: "site", title: "Demo Site", description: null, openUrl: null, thumbnailUrl: null, icon: null }], maxPins: 6, pageVersion: "ver-43" } });
assert.equal(await state.saveShowcaseSelection([{ kind: "site", artifactId: "site-1" }]), true); await settleHook();
assert.equal(state.showcaseEditorOpen, false);
assert.equal(state.page.pageVersion, "ver-43");

hookEffects.forEach(e => e?.cleanup?.());
assert.equal(hookTimers.size, 0, "unmount clears pending username check timers");
console.log("PASS AP-B06: extended usePublicProfileSettings supports inline edits, photo+shape+displayOptions save, 400ms username check, preview, visibility, and showcase pins");

// AP-B07: Lightweight loadAccountProfileSummary avoids heavy profile_page, falls back cleanly, and enforces identity isolation
readAccount = async () => account;
readIdentity = async () => identity;
calls.length = 0;
read = async operation => {
  if (operation === "profile_page") throw Error("summary loader must not fetch heavy profile_page");
  if (operation === "account_me") return me;
  if (operation === "profile_identity") return publicBody;
  return null;
};
const navSummary = await apiFull.loadAccountProfileSummary(new AbortController().signal);
assert.deepEqual(calls.map(c => c.operation), ["account_me", "profile_identity"]);
assert.equal(navSummary.displayName, "不同公开名称");
assert.equal(navSummary.username, "actual~123");
assert.equal(navSummary.pictureUrl, "https://example.invalid/public");
assert.equal(navSummary.userId, "user");
// Partial failure fallback to account_me when profile_identity fails
read = async operation => {
  if (operation === "profile_identity") throw Error("transient");
  return me;
};
const fallbackSummary = await apiFull.loadAccountProfileSummary(new AbortController().signal);
assert.equal(fallbackSummary.displayName, "真实账户姓名");
assert.equal(fallbackSummary.pictureUrl, "https://example.invalid/me");
// Identity generation change rejects stale summary
let sumRev = 0;
readIdentity = async () => ({ ...identity, generation: ++sumRev === 1 ? 3 : 4 });
await assert.rejects(() => apiFull.loadAccountProfileSummary(new AbortController().signal), /账户发生变化/);
console.log("PASS AP-B07: lightweight loadAccountProfileSummary reads account_me + profile_identity only, preserves partial fallback and identity generation isolation");
