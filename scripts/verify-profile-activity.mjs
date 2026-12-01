import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(file) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(source, { exports, Intl });
  return exports;
}

const mod = load("src/profileActivity.ts");
const plain = value => JSON.parse(JSON.stringify(value));

// PA-01: 52-week clamp, UTC Sunday alignment, and month labels
assert.equal(mod.PROFILE_ACTIVITY_EPOCH_ISO, "2025-07-13");
assert.equal(mod.startOfUtcWeekIso("2025-07-13"), "2025-07-13");
assert.equal(mod.startOfUtcWeekIso("2025-07-19"), "2025-07-13");
assert.equal(mod.startOfUtcWeekIso("2026-11-30"), "2026-11-29");
assert.equal(mod.addUtcDaysIso("2026-02-28", 1), "2026-03-01");
assert.equal(mod.profileActivityColumnCount("2025-07-01"), 1, "dates before epoch clamp to 1 column");
assert.equal(mod.profileActivityColumnCount("2025-07-15"), 1, "first epoch week has 1 column");
assert.equal(mod.profileActivityColumnCount("2025-07-20"), 2, "second week has 2 columns");
assert.equal(mod.profileActivityColumnCount("2026-11-30"), 52, "dates >52 weeks after epoch clamp to 52 columns");
assert.equal(mod.profileActivityStartDateIso("2026-11-30"), "2025-12-07");
assert.equal(mod.profileActivityDateForCell(0, "2026-11-30"), "2025-12-07");
assert.equal(mod.profileActivityDateForCell(51 * 7 + 1, "2026-11-30"), "2026-11-30");
const months52 = mod.profileActivityMonthLabels("2026-11-30");
assert.equal(months52.length, 12);
assert.equal(months52[0], "2025-12-01T00:00:00.000Z");
assert.equal(months52[11], "2026-11-01T00:00:00.000Z");
const monthsEarly = mod.profileActivityMonthLabels("2025-07-22");
assert.deepEqual(plain(monthsEarly), ["2025-07-01T00:00:00.000Z"]);
console.log("PASS PA-01: UTC week alignment, 2025-07-13 epoch clamping [1..52], cell dates, and <=12 month labels");

// PA-02: Daily 95th-percentile 5-level heatmap, future-day exclusion, and chat-level max
const todayEarly = "2025-07-25"; // 2 columns: 2025-07-13..2025-07-26 (14 cells)
const dailyBuckets = [
  { date: "2025-07-13", credits: 10 },
  { date: "2025-07-14", credits: 30 },
  { date: "2025-07-15", credits: 60 },
  { date: "2025-07-16", credits: 80 },
  { date: "2025-07-17", credits: 100 },
  { date: "2025-07-17", credits: 0 },
  { date: "2025-07-26", credits: 999999 }, // future date after todayEarly -> ignored
];
const dailyValues = mod.profileActivityDailyValues(dailyBuckets, todayEarly);
assert.equal(dailyValues.length, 14);
assert.equal(dailyValues[0], 10);
assert.equal(dailyValues[4], 100);
assert.equal(dailyValues[13], 0, "future dates beyond todayIso must be excluded");
const dailyLevels = mod.profileActivityHeatmapLevels({ dailyUsage: dailyBuckets, todayIso: todayEarly, view: "daily" });
// nonZero sorted = [10, 30, 60, 80, 100]; pos = 4 * 0.95 = 3.8 => p95 = 80 + 20 * 0.8 = 96
// ratios: 10/96=0.104 (1), 30/96=0.3125 (2), 60/96=0.625 (3), 80/96=0.833 (4), 100/96=1.04 (4)
assert.deepEqual(plain(dailyLevels.slice(0, 6)), [1, 2, 3, 4, 4, 0]);
assert.equal(dailyLevels[13], 0);
const zeroLevels = mod.profileActivityHeatmapLevels({ dailyUsage: [], todayIso: todayEarly, view: "daily" });
assert.ok(zeroLevels.every(level => level === 0));
const singleLevels = mod.profileActivityHeatmapLevels({ dailyUsage: [{ date: "2025-07-13", credits: 5 }], todayIso: todayEarly, view: "daily" });
assert.equal(singleLevels[0], 4);
const mergedDaily = mod.profileActivityHeatmapLevels({
  dailyUsage: [{ date: "2025-07-13", credits: 10 }],
  dailyChats: [{ date: "2025-07-14", credits: 5 }],
  todayIso: todayEarly,
  view: "daily",
});
assert.equal(mergedDaily[0], 4);
assert.equal(mergedDaily[1], 4);
console.log("PASS PA-02: daily 95th-percentile 5-level scale, future-day masking, empty/single edge cases, and token/chat merge");

// PA-03: Weekly & cumulative bar columns + buildProfileActivityGrid
const weeklyLevels = mod.profileActivityHeatmapLevels({
  dailyUsage: [
    { date: "2025-07-13", credits: 50 },
    { date: "2025-07-20", credits: 100 },
  ],
  todayIso: todayEarly,
  view: "weekly",
  preAggregated: true,
});
// col 0: 50/100 => ceil(3.5)=4 bottom cells filled (rows 3..6), rows 0..2 are 0
// col 1: 100/100 => 7 cells filled (rows 0..6)
assert.deepEqual(plain(weeklyLevels.slice(0, 7)), [0, 0, 0, 4, 4, 4, 4]);
assert.deepEqual(plain(weeklyLevels.slice(7, 14)), [4, 4, 4, 4, 4, 4, 4]);

// Cumulative preAggregated uses "last" bucket per week rather than summing duplicate daily snapshots in same week
const cumulativeLast = mod.profileActivityWeeklyValues([
  { date: "2025-07-15", credits: 200 },
  { date: "2025-07-13", credits: 100 },
  { date: "2025-07-21", credits: 350 },
], todayEarly, "last");
assert.deepEqual(plain(cumulativeLast), [200, 350]);

const gridDaily = mod.buildProfileActivityGrid({
  activity: {
    daily: { tokens: dailyBuckets, chats: [] },
    weekly: { tokens: [{ date: "2025-07-13", credits: 50 }, { date: "2025-07-21", credits: 100 }], chats: [] },
    cumulative: { tokens: [{ date: "2025-07-13", credits: 50 }, { date: "2025-07-25", credits: 150 }], chats: [] },
  },
  todayIso: todayEarly,
  view: "daily",
});
assert.equal(gridDaily.columnCount, 2);
assert.equal(gridDaily.cells.length, 14);
assert.equal(gridDaily.cells[12].future, false);
assert.equal(gridDaily.cells[13].future, true, "2025-07-26 is after todayIso 2025-07-25");
assert.equal(gridDaily.cells[4].tokens, 100);
const gridWeekly = mod.buildProfileActivityGrid({
  activity: { weekly: { tokens: [{ date: "2025-07-13", credits: 50 }, { date: "2025-07-21", credits: 100 }], chats: [] } },
  todayIso: todayEarly,
  view: "weekly",
});
assert.equal(gridWeekly.columns[1].dateIso, "2025-07-21", "weekly column preserves bucket date override");
assert.equal(gridWeekly.columns[1].tokens, 100);
assert.ok(gridWeekly.cells.every(cell => !cell.future), "non-daily views do not hide trailing cells as future");
assert.equal(mod.buildProfileActivityGrid({ activity: null, todayIso: todayEarly, view: "daily" }), null);
console.log("PASS PA-03: weekly/cumulative bottom-aligned bar levels, preAggregated last-snapshot semantics, and full grid builder");

// PA-04: zh-CN stats, duration, fast mode, reasoning effort, and tooltips
assert.equal(mod.formatCompactTokens(null), "—");
assert.equal(mod.formatCompactTokens(0, "en-US"), "0");
assert.equal(mod.formatCompactTokens(1_250_000, "en-US"), "1.3M");
assert.equal(mod.formatProfileDurationZh(null), "—");
assert.equal(mod.formatProfileDurationZh(-5), "—");
assert.equal(mod.formatProfileDurationZh(0), "0秒");
assert.equal(mod.formatProfileDurationZh(45_000), "45秒");
assert.equal(mod.formatProfileDurationZh(60_000), "1 分钟");
assert.equal(mod.formatProfileDurationZh(95_000), "1分 35 秒");
assert.equal(mod.formatProfileDurationZh(3_600_000), "1 小时");
assert.equal(mod.formatProfileDurationZh(3_660_000), "1 小时 1 分");
assert.equal(mod.formatProfileDurationZh(86_400_000), "1 天");
assert.equal(mod.formatProfileDurationZh(90_000_000), "1 天 1 小时");
assert.equal(mod.formatProfileDaysZh(null), "—");
assert.equal(mod.formatProfileDaysZh(14), "14 天");
assert.equal(mod.formatProfileFastModeZh(null), "未使用");
assert.equal(mod.formatProfileFastModeZh(0), "未使用");
assert.equal(mod.formatProfileFastModeZh(42, "zh-CN"), "占运行次数的 42%");
for (const [effort, expected] of [
  ["none", "无"], ["minimal", "极低"], ["low", "轻度"], ["medium", "中"],
  ["high", "高"], ["xhigh", "极高"], ["max", "Max"], ["ultra", "Ultra"], ["persistent", "持续"],
  [null, "未使用"], ["custom_tier", "custom_tier"],
]) {
  assert.equal(mod.formatReasoningEffortLabelZh(effort), expected);
}
const tipDaily = mod.formatProfileActivityTooltipZh({ view: "daily", dateIso: "2026-11-30", tokens: 1200, todayIso: "2026-11-30" });
assert.ok(!tipDaily.heading.includes("2026"));
assert.ok(tipDaily.value.endsWith(" 个 Token"));
const tipPrevYear = mod.formatProfileActivityTooltipZh({ view: "daily", dateIso: "2025-12-15", tokens: 500, todayIso: "2026-11-30" });
assert.ok(tipPrevYear.heading.includes("2025"));
const tipWeekly = mod.formatProfileActivityTooltipZh({ view: "weekly", dateIso: "2026-11-22", tokens: 5000, todayIso: "2026-11-30" });
assert.ok(tipWeekly.heading.endsWith("起的一周"));
const tipCum = mod.formatProfileActivityTooltipZh({ view: "cumulative", dateIso: "2026-11-22", tokens: 5000, todayIso: "2026-11-30" });
assert.ok(tipCum.heading.startsWith("累计至 ") && tipCum.heading.endsWith("起的一周"));
console.log("PASS PA-04: zh-CN compact numbers, duration boundaries, days, fast mode, reasoning effort, and activity tooltips");

// PA-05: Initials, deterministic avatar colors, plan labels, blocked suffixes, and pin ID encoding
assert.equal(mod.profileInitials("ipad lus"), "IL");
assert.equal(mod.profileInitials("Ada Grace Lovelace"), "AL");
assert.equal(mod.profileInitials("Codex"), "C");
assert.equal(mod.profileInitials("   "), "?");
assert.equal(mod.profileAvatarColor(null), "gray");
assert.equal(mod.profileAvatarColor("   "), "gray");
const colorA = mod.profileAvatarColor("user-123");
assert.ok(["blue", "purple", "green", "yellow", "red"].includes(colorA));
assert.equal(mod.profileAvatarColor("user-123__workspace"), colorA, "double-underscore suffix must not change base avatar color");
assert.notEqual(mod.profileAvatarColor("user-123", 1), colorA, "offset rotates palette");
assert.equal(mod.formatProfilePlanLabel("team"), "Business");
assert.equal(mod.formatProfilePlanLabel("promax"), "Pro");
assert.equal(mod.formatProfilePlanLabel("custom_enterprise_tier"), "Custom Enterprise Tier");
assert.equal(mod.blockedUsernameSuffix("alice.data"), ".data");
assert.equal(mod.blockedUsernameSuffix("@alice.rsc"), ".rsc");
assert.equal(mod.blockedUsernameSuffix("alice.manifest"), ".manifest");
assert.equal(mod.blockedUsernameSuffix("alice.html"), null);
assert.equal(mod.blockedUsernameSuffix("alice.html", true), ".html");
assert.equal(mod.blockedUsernameSuffix("alice"), null);
for (const [kind, artifactId] of [
  ["site", "site_abc-123"],
  ["skill", "技能/utf8🚀id"],
  ["site", "a"],
  ["skill", "ab"],
]) {
  assert.equal(mod.encodeProfilePinId(kind, artifactId), `${kind}:${Buffer.from(artifactId, "utf8").toString("base64")}`);
}
console.log("PASS PA-05: initials, deterministic avatar palette hash, plan badges, blocked username suffixes, and UTF-8 pin ID encoding");
