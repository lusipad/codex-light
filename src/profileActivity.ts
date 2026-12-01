/**
 * Official 26.1120.6357.0 Profile activity heatmap, stats formatting, initials,
 * and deterministic avatar color algorithms (from `49792#EdPG`, `49792#BD7c`,
 * and `584510#Ab4H`). Zero DOM/React/Tauri runtime dependencies.
 */

export const PROFILE_ACTIVITY_EPOCH_ISO = "2025-07-13";
export const PROFILE_ACTIVITY_DAYS_PER_WEEK = 7;
export const PROFILE_ACTIVITY_MAX_WEEKS = 52;

const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;

export interface ProfileActivityBucket {
  date: string;
  credits: number;
}

export interface ProfileActivitySeries {
  tokens: ProfileActivityBucket[];
  chats: ProfileActivityBucket[];
}

export interface ProfileActivityData {
  daily?: ProfileActivitySeries;
  weekly?: ProfileActivitySeries;
  cumulative?: ProfileActivitySeries;
}

export type ProfileActivityView = "daily" | "weekly" | "cumulative";
export type ProfileActivityLevel = 0 | 1 | 2 | 3 | 4;
export type ProfileAvatarColor = "blue" | "purple" | "green" | "yellow" | "red" | "gray";

const AVATAR_COLOR_PALETTE: readonly Exclude<ProfileAvatarColor, "gray">[] = [
  "blue",
  "purple",
  "green",
  "yellow",
  "red",
];

const PLAN_LABELS: Record<string, string> = {
  business: "Enterprise",
  enterprise: "Enterprise",
  enterprise_cbp_automation: "Enterprise",
  enterprise_cbp_usage_based: "Enterprise",
  ent26: "Enterprise",
  free: "Free",
  free_workspace: "Free",
  go: "Go",
  guest: "Free",
  plus: "Plus",
  pro: "Pro",
  promax: "Pro",
  prolite: "Pro",
  self_serve_business_prolite: "Business",
  self_serve_business_usage_based: "Business",
  team: "Business",
};

const REASONING_EFFORT_ZH: Record<string, string> = {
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

function trimmedOrNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return !trimmed ? null : trimmed;
}

function maxNumber(values: readonly number[]): number {
  return values.reduce((best, value) => (value > best ? value : best), 0);
}

function cumulativeSum(values: readonly number[]): number[] {
  const out: number[] = [];
  let running = 0;
  for (const value of values) {
    running += value;
    out.push(running);
  }
  return out;
}

function sumByWeek(dailyValues: readonly number[]): number[] {
  const weeks = Math.ceil(dailyValues.length / PROFILE_ACTIVITY_DAYS_PER_WEEK);
  return Array.from({ length: weeks }, (_, weekIndex) => {
    let total = 0;
    const start = weekIndex * PROFILE_ACTIVITY_DAYS_PER_WEEK;
    const end = Math.min(dailyValues.length, start + PROFILE_ACTIVITY_DAYS_PER_WEEK);
    for (let i = start; i < end; i++) total += dailyValues[i] ?? 0;
    return total;
  });
}

function barLevelsFromWeekly(weeklyValues: readonly number[]): ProfileActivityLevel[] {
  const peak = maxNumber(weeklyValues);
  return Array.from({ length: PROFILE_ACTIVITY_DAYS_PER_WEEK * weeklyValues.length }, (_, index) => {
    const value = weeklyValues[Math.floor(index / PROFILE_ACTIVITY_DAYS_PER_WEEK)] ?? 0;
    const height = value <= 0 || peak <= 0 ? 0 : Math.max(1, Math.ceil((value / peak) * PROFILE_ACTIVITY_DAYS_PER_WEEK));
    return height === 0 || PROFILE_ACTIVITY_DAYS_PER_WEEK - (index % PROFILE_ACTIVITY_DAYS_PER_WEEK) > height ? 0 : 4;
  });
}

/** Local calendar date formatted as YYYY-MM-DD (`EdPG.n7`). */
export function todayLocalIso(date: Date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Sunday-aligned UTC week start YYYY-MM-DD (`EdPG.ej`). */
export function startOfUtcWeekIso(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - date.getUTCDay());
  return date.toISOString().slice(0, 10);
}

/** Adds UTC calendar days to YYYY-MM-DD (`EdPG.g`). */
export function addUtcDaysIso(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Number of week columns [1..52] anchored to `2025-07-13` (`EdPG.pX`). */
export function profileActivityColumnCount(todayIso: string): number {
  const weekStartMs = new Date(`${startOfUtcWeekIso(todayIso)}T00:00:00.000Z`).getTime();
  const epochMs = new Date(`${PROFILE_ACTIVITY_EPOCH_ISO}T00:00:00.000Z`).getTime();
  return Math.min(
    PROFILE_ACTIVITY_MAX_WEEKS,
    Math.max(1, Math.floor((weekStartMs - epochMs) / MS_PER_WEEK) + 1),
  );
}

/** First grid cell date (Sunday of first column) (`EdPG.d`). */
export function profileActivityStartDateIso(todayIso: string): string {
  const columns = profileActivityColumnCount(todayIso);
  return addUtcDaysIso(startOfUtcWeekIso(todayIso), -(PROFILE_ACTIVITY_DAYS_PER_WEEK * (columns - 1)));
}

/** Date ISO for a 0-based grid cell index (`EdPG.bo`). */
export function profileActivityDateForCell(cellIndex: number, todayIso: string): string {
  return addUtcDaysIso(profileActivityStartDateIso(todayIso), cellIndex);
}

/** Month-start ISO timestamps spanning the chart up to 12 months (`EdPG.rB`). */
export function profileActivityMonthLabels(todayIso: string): string[] {
  const startIso = profileActivityDateForCell(0, todayIso);
  const endDate = new Date(`${todayIso}T00:00:00.000Z`);
  const endMonth = endDate.getUTCMonth();
  const endYear = endDate.getUTCFullYear();
  const startDate = new Date(`${startIso}T00:00:00.000Z`);
  const count = Math.min(12, Math.max(1, (endYear - startDate.getUTCFullYear()) * 12 + endMonth - startDate.getUTCMonth() + 1));
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(endYear, endMonth + (index - (count - 1)), 1)).toISOString(),
  );
}

/** Per-day totals aligned to the 7 × columnCount grid (`EdPG.z5`). */
export function profileActivityDailyValues(
  dailyUsage: readonly ProfileActivityBucket[],
  todayIso: string,
): number[] {
  const columns = profileActivityColumnCount(todayIso);
  const startDateIso = profileActivityStartDateIso(todayIso);
  const byDate = new Map<string, number>();
  for (const bucket of dailyUsage) {
    if (bucket.date > todayIso) continue;
    const credits = Number.isFinite(bucket.credits) ? Math.max(0, bucket.credits) : 0;
    byDate.set(bucket.date, (byDate.get(bucket.date) ?? 0) + credits);
  }
  return Array.from({ length: PROFILE_ACTIVITY_DAYS_PER_WEEK * columns }, (_, index) =>
    byDate.get(addUtcDaysIso(startDateIso, index)) ?? 0,
  );
}

/** Per-week aggregated values (`sum` or `last`) aligned to columnCount (`EdPG.YY`). */
export function profileActivityWeeklyValues(
  dailyUsage: readonly ProfileActivityBucket[],
  todayIso: string,
  aggregation: "sum" | "last" = "sum",
): number[] {
  const startDateIso = profileActivityStartDateIso(todayIso);
  const columns = profileActivityColumnCount(todayIso);
  const totals = Array.from({ length: columns }, () => 0);
  const weekToColumn = new Map<string, number>(
    Array.from({ length: columns }, (_, index) => [addUtcDaysIso(startDateIso, PROFILE_ACTIVITY_DAYS_PER_WEEK * index), index]),
  );
  const ordered = aggregation === "last"
    ? [...dailyUsage].sort((a, b) => a.date.localeCompare(b.date))
    : dailyUsage;
  for (const bucket of ordered) {
    if (bucket.date > todayIso) continue;
    const column = weekToColumn.get(startOfUtcWeekIso(bucket.date));
    if (column !== undefined) {
      const credits = Number.isFinite(bucket.credits) ? Math.max(0, bucket.credits) : 0;
      totals[column] = (aggregation === "sum" ? totals[column] ?? 0 : 0) + credits;
    }
  }
  return totals;
}

/** Running cumulative weekly totals (`EdPG.$f`). */
export function profileActivityCumulativeValues(
  dailyUsage: readonly ProfileActivityBucket[],
  todayIso: string,
): number[] {
  return cumulativeSum(profileActivityWeeklyValues(dailyUsage, todayIso, "sum"));
}

/**
 * Computes 0..4 heatmap levels matching Official 26.1120 `EdPG.D2`:
 * - `daily`: linear-interpolated 95th percentile of non-zero daily values -> levels 1..4 (>25%, >50%, >75%)
 * - `weekly` / `cumulative`: bottom-aligned 7-row bar columns using level 4
 */
export function profileActivityHeatmapLevels(params: {
  dailyUsage: readonly ProfileActivityBucket[];
  dailyChats?: readonly ProfileActivityBucket[];
  todayIso: string;
  view: ProfileActivityView;
  preAggregated?: boolean;
}): ProfileActivityLevel[] {
  const { dailyUsage, dailyChats, todayIso, view, preAggregated = false } = params;
  if (view !== "daily" && (preAggregated || dailyChats != null)) {
    const aggregation = preAggregated && view === "cumulative" ? "last" : "sum";
    const tokenWeeks = profileActivityWeeklyValues(dailyUsage, todayIso, aggregation);
    let combined = tokenWeeks;
    if (dailyChats != null) {
      const chatWeeks = profileActivityWeeklyValues(dailyChats, todayIso, aggregation);
      const tokenPeak = maxNumber(tokenWeeks);
      const chatPeak = maxNumber(chatWeeks);
      const scale = tokenPeak > 0 && chatPeak > 0 ? tokenPeak / chatPeak : 1;
      combined = tokenWeeks.map((value, index) => Math.max(value, (chatWeeks[index] ?? 0) * scale));
    }
    return barLevelsFromWeekly(view === "cumulative" && !preAggregated ? cumulativeSum(combined) : combined);
  }
  if (dailyChats != null) {
    const chatLevels = profileActivityHeatmapLevels({ dailyUsage: dailyChats, todayIso, view });
    const tokenLevels = profileActivityHeatmapLevels({ dailyUsage, todayIso, view });
    return tokenLevels.map((level, index) => {
      const chatLevel = chatLevels[index] ?? 0;
      return chatLevel > level ? chatLevel : level;
    });
  }
  const values = profileActivityDailyValues(dailyUsage, todayIso);
  if (view === "cumulative") return barLevelsFromWeekly(cumulativeSum(sumByWeek(values)));
  if (view === "weekly") return barLevelsFromWeekly(sumByWeek(values));

  const nonZero = values.filter(value => value > 0).sort((a, b) => a - b);
  const pos = (nonZero.length - 1) * 0.95;
  const lowIndex = Math.floor(pos);
  const lowValue = nonZero[lowIndex] ?? 0;
  const highValue = nonZero[lowIndex + 1] ?? lowValue;
  const p95 = lowValue + (highValue - lowValue) * (pos - lowIndex);

  return values.map((value): ProfileActivityLevel => {
    if (value <= 0 || p95 <= 0) return 0;
    const ratio = value / p95;
    if (ratio > 0.75) return 4;
    if (ratio > 0.5) return 3;
    if (ratio > 0.25) return 2;
    return 1;
  });
}

export interface ProfileActivityGridCell {
  index: number;
  column: number;
  row: number;
  dateIso: string;
  future: boolean;
  level: ProfileActivityLevel;
  tokens: number;
}

export interface ProfileActivityGridColumn {
  column: number;
  weekStartIso: string;
  dateIso: string;
  tokens: number;
}

export interface ProfileActivityGrid {
  view: ProfileActivityView;
  columnCount: number;
  cells: ProfileActivityGridCell[];
  columns: ProfileActivityGridColumn[];
  monthLabels: Array<{ iso: string; label: string }>;
}

/** Builds complete structured heatmap grid + axis labels ready for rendering (`584510#w`). */
export function buildProfileActivityGrid(params: {
  activity: ProfileActivityData | null | undefined;
  todayIso: string;
  view: ProfileActivityView;
  locale?: string;
}): ProfileActivityGrid | null {
  const { activity, todayIso, view, locale = "zh-CN" } = params;
  const series = activity?.[view];
  if (!series) return null;
  const preAggregated = true;
  const aggregation = preAggregated && view === "cumulative" ? "last" : "sum";
  const columnCount = profileActivityColumnCount(todayIso);
  const levels = profileActivityHeatmapLevels({
    dailyUsage: series.tokens,
    todayIso,
    view,
    preAggregated,
  });
  const dailyTotals = view === "daily" ? profileActivityDailyValues(series.tokens, todayIso) : null;
  const weeklyTotals = view === "daily" ? null : profileActivityWeeklyValues(series.tokens, todayIso, aggregation);
  const weeklyDateOverride = view === "weekly"
    ? new Map(series.tokens.map(bucket => [startOfUtcWeekIso(bucket.date), bucket.date]))
    : null;

  const cells: ProfileActivityGridCell[] = levels.map((level, index) => {
    const dateIso = profileActivityDateForCell(index, todayIso);
    return {
      index,
      column: Math.floor(index / PROFILE_ACTIVITY_DAYS_PER_WEEK),
      row: index % PROFILE_ACTIVITY_DAYS_PER_WEEK,
      dateIso,
      future: view === "daily" && dateIso > todayIso,
      level,
      tokens: dailyTotals ? dailyTotals[index] ?? 0 : 0,
    };
  });

  const columns: ProfileActivityGridColumn[] = Array.from({ length: columnCount }, (_, column) => {
    const weekStartIso = profileActivityDateForCell(column * PROFILE_ACTIVITY_DAYS_PER_WEEK, todayIso);
    const dateIso = weeklyDateOverride?.get(weekStartIso) ?? weekStartIso;
    return {
      column,
      weekStartIso,
      dateIso,
      tokens: weeklyTotals ? weeklyTotals[column] ?? 0 : 0,
    };
  });

  const monthFormatter = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });
  const monthLabels = profileActivityMonthLabels(todayIso).map(iso => ({
    iso,
    label: monthFormatter.format(new Date(iso)),
  }));

  return { view, columnCount, cells, columns, monthLabels };
}

/** Compact number formatting matching Official `maximumFractionDigits: 1` (`584510#M`, `gqQv.eX`). */
export function formatCompactTokens(value: number | null | undefined, locale = "zh-CN"): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(locale, {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Math.max(0, value));
}

/** Exact zh-CN duration formatter matching `584510#M` and `profile.stats.duration*`. */
export function formatProfileDurationZh(durationMs: number | null | undefined): string {
  if (durationMs === null || durationMs === undefined || !Number.isFinite(durationMs) || durationMs < 0) return "—";
  const hoursTotal = Math.floor(durationMs / 3_600_000);
  if (hoursTotal >= 24) {
    const days = Math.floor(hoursTotal / 24);
    const hours = hoursTotal % 24;
    return hours === 0 ? `${days} 天` : `${days} 天 ${hours} 小时`;
  }
  const secondsTotal = Math.max(0, Math.round(durationMs / 1000));
  if (secondsTotal >= 3600) {
    const minutesRounded = Math.round(secondsTotal / 60);
    const hours = Math.floor(minutesRounded / 60);
    const minutes = minutesRounded % 60;
    return minutes === 0 ? `${hours} 小时` : `${hours} 小时 ${minutes} 分`;
  }
  if (secondsTotal >= 60) {
    const minutes = Math.floor(secondsTotal / 60);
    const seconds = secondsTotal % 60;
    return seconds === 0 ? `${minutes} 分钟` : `${minutes}分 ${seconds} 秒`;
  }
  return `${secondsTotal}秒`;
}

/** Exact zh-CN day count (`chatgpt.profile.v2.stats.days.value`). */
export function formatProfileDaysZh(days: number | null | undefined): string {
  if (days === null || days === undefined || !Number.isFinite(days)) return "—";
  return `${Math.max(0, Math.round(days))} 天`;
}

/** Exact zh-CN Fast Mode percentage (`profile.v2.fastMode.value` / `notUsed`). */
export function formatProfileFastModeZh(percent: number | null | undefined, locale = "zh-CN"): string {
  if (percent === null || percent === undefined || !Number.isFinite(percent) || percent === 0) return "未使用";
  const formatted = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(percent / 100);
  return `占运行次数的 ${formatted}`;
}

/** Exact zh-CN reasoning effort label (`584510#ta`). */
export function formatReasoningEffortLabelZh(effort: string | null | undefined): string {
  if (!effort) return "未使用";
  return REASONING_EFFORT_ZH[effort] ?? effort;
}

/** Exact zh-CN stacked activity tooltip (`chatgpt.profile.usage.tooltip.summary_multiline`). */
export function formatProfileActivityTooltipZh(params: {
  view: ProfileActivityView;
  dateIso: string;
  tokens: number;
  todayIso: string;
  locale?: string;
}): { heading: string; value: string; text: string } {
  const { view, dateIso, tokens, todayIso, locale = "zh-CN" } = params;
  const includeYear = view !== "daily" || dateIso.slice(0, 4) !== todayIso.slice(0, 4);
  const dateLabel = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    year: includeYear ? "numeric" : undefined,
  }).format(new Date(`${dateIso}T00:00:00.000Z`));
  const heading = view === "daily"
    ? dateLabel
    : view === "weekly"
      ? `${dateLabel} 起的一周`
      : `累计至 ${dateLabel} 起的一周`;
  const value = `${formatCompactTokens(tokens, locale)} 个 Token`;
  return { heading, value, text: `${heading}\n${value}` };
}

/** Extracts 1–2 uppercase initials from display name (`EdPG.IM`). */
export function profileInitials(name: string | null | undefined): string {
  const parts = trimmedOrNull(name)?.split(/\s+/) ?? [];
  const first = parts[0]?.charAt(0) ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1]?.charAt(0) ?? "" : "";
  const initials = `${first}${last}`.toUpperCase();
  return initials.length > 0 ? initials : "?";
}

/** Deterministic 5-color avatar palette hash matching Official `49792#BD7c`. */
export function profileAvatarColor(seed: string | null | undefined, offset = 0): ProfileAvatarColor {
  const value = trimmedOrNull(seed);
  if (!value) return "gray";
  let hash = 0;
  for (const ch of value.split("__")[0]) {
    hash = (31 * hash + (ch.codePointAt(0) ?? 0)) % AVATAR_COLOR_PALETTE.length;
  }
  return AVATAR_COLOR_PALETTE[(hash + offset) % AVATAR_COLOR_PALETTE.length];
}

/** Formats plan slug to official display badge (`EdPG._R`). */
export function formatProfilePlanLabel(plan: string | null | undefined): string | null {
  const value = trimmedOrNull(plan);
  if (!value) return null;
  const known = PLAN_LABELS[value.toLowerCase()];
  if (known) return known;
  return value
    .split(/[_-]+/)
    .filter(part => part.length > 0)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** Checks for blocked profile URL suffixes (`.data`, `.rsc`, `.manifest`, optional `.html`) (`EdPG.hs`). */
export function blockedUsernameSuffix(username: string | null | undefined, internal = false): string | null {
  const trimmed = (username ?? "").trim();
  const normalized = trimmed.startsWith("@") ? trimmed.slice(1).trim() : trimmed;
  const blocked = internal ? [".data", ".rsc", ".manifest", ".html"] : [".data", ".rsc", ".manifest"];
  return blocked.find(suffix => normalized.endsWith(suffix)) ?? null;
}

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function utf8Bytes(input: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i++) {
    let code = input.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const low = input.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        code = ((code - 0xd800) << 10) + (low - 0xdc00) + 0x10000;
        i++;
      }
    }
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return bytes;
}

function base64Encode(bytes: readonly number[]): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += BASE64_ALPHABET[(triple >> 18) & 63];
    out += BASE64_ALPHABET[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? BASE64_ALPHABET[(triple >> 6) & 63] : "=";
    out += i + 2 < bytes.length ? BASE64_ALPHABET[triple & 63] : "=";
  }
  return out;
}

/** Encodes a pin payload id as `<kind>:<base64(utf8(artifactId))>` (`403035#yvM8.ow`). */
export function encodeProfilePinId(kind: "site" | "skill", artifactId: string): string {
  return `${kind}:${base64Encode(utf8Bytes(artifactId))}`;
}
