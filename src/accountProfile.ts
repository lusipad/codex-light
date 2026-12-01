import { accountRead, type AccountReadResult } from "./config";
import {
  mutateAccountProfile,
  readChatgptService,
  serviceErrorMessage,
  serviceIdentity,
  uploadProfilePhoto,
  type ProfileMutationResult,
  type ProfilePhotoMimeType,
  type ProfilePhotoUploadInput,
  type ProfilePhotoUploadResult,
  type ServiceIdentity,
} from "./chatgptService";
import type { ProfileActivityBucket, ProfileActivityData, ProfileActivitySeries } from "./profileActivity";

export type {
  ProfileMutationResult,
  ProfilePhotoMimeType,
  ProfilePhotoUploadInput,
  ProfilePhotoUploadResult,
} from "./chatgptService";
export type { ProfileActivityBucket, ProfileActivityData, ProfileActivitySeries } from "./profileActivity";

export type ProfilePhotoShape = "circle" | "blossom" | "square" | "oval" | "scalloped";
export type ProfilePhotoFrameStyleApi = "circle" | "scalloped_circle" | "rounded_square" | "oval" | "scalloped_oval";
export type ProfileVisibilityValue = "private" | "workspace" | "public" | "public_searchable";
export type ProfileEditableVisibilityValue = "private" | "public" | "public_searchable";
export type ProfileVisibilityRestrictionReason = "enterprise_membership" | string;

export interface ProfileVisibilityInfo {
  value: ProfileVisibilityValue;
  canEdit: boolean;
  selectableOptions: ProfileVisibilityValue[];
  restrictionReason: ProfileVisibilityRestrictionReason | null;
}

export interface ProfileDisplayOptions {
  showUsageStatistics: boolean;
  showActivityGraph: boolean;
  showInsights: boolean;
  showTopPlugins: boolean;
  showSiteArtifacts: boolean;
}

export interface ProfileDisplaySettingsApiPatch {
  show_usage_stats_section?: boolean;
  show_activity_graph_section?: boolean;
  show_insights_section?: boolean;
  show_top_plugins_section?: boolean;
  show_site_artifacts_section?: boolean;
}

export interface ProfileSummaryStats {
  currentStreakDays: number | null;
  longestStreakDays: number | null;
  totalTextTokens: number | null;
  peakTokens: number | null;
  longestTaskDurationMs: number | null;
}

export interface ProfilePluginInvocation {
  type: "plugin";
  pluginId: string;
  pluginName: string;
  logoUrl: string | null;
  usageCount: number | null;
}

export interface ProfileInsights {
  fastModePercent: number | null;
  reasoningEffort: string | null;
  reasoningEffortPercent: number | null;
  totalThreads: number | null;
  totalSkillsUsed: number | null;
  skillsExplored: number | null;
  invocations: ProfilePluginInvocation[] | null;
}

export type ProfilePinKind = "site" | "skill";

export interface ProfilePinItem {
  id: string;
  pinId: string;
  artifactId: string;
  kind: ProfilePinKind;
  title: string;
  description: string | null;
  openUrl: string | null;
  thumbnailUrl: string | null;
  icon: string | null;
}

export interface ProfilePinsState {
  items: ProfilePinItem[];
  maxPins: number;
}

export type ProfilePinEligibility = "eligible" | "requires_sharing" | "ineligible" | string;
export type ProfilePinSharingAudience = "private" | "workspace" | "public" | string;

export interface ProfilePinOption {
  pin: ProfilePinItem;
  eligibility: ProfilePinEligibility | null;
  sharingAudience: ProfilePinSharingAudience | null;
  requiredSharingAudience: ProfilePinSharingAudience | null;
}

export interface ProfilePinOptionsPage {
  items: ProfilePinOption[];
  nextCursor: string | null;
}

export interface ProfilePinsV2Response {
  items: ProfilePinItem[];
  maxPins: number;
  pageVersion: string | number | null;
}

export interface ProfilePinSaveEntry {
  kind: ProfilePinKind;
  artifactId: string;
  id?: string;
  sharingTarget?: "workspace" | "public";
}

export interface AccountMe { id: string; name: string | null; email: string | null; picture: string | null }
export interface PublicProfile {
  displayName: string | null; bio: string | null; username: string | null;
  profileUrl: string | null; profilePath: string | null; pictureUrl: string | null;
  photoShape: ProfilePhotoShape;
  canEdit: boolean | null; canEditUsername: boolean | null;
}
export interface PublicProfilePage extends PublicProfile {
  isSelf: boolean | null;
  hasPublicPersonalProfile: boolean | null;
  pageVersion: string | number | null;
  workspaceId: string | null;
  workspaceName: string | null;
  visibility: ProfileVisibilityInfo | null;
  displayOptions: ProfileDisplayOptions;
  workspaceActivityEnabled: boolean;
  stats: ProfileSummaryStats | null;
  hasStatsError: boolean;
  activity: ProfileActivityData | null;
  insights: ProfileInsights | null;
  usesDirectPluginDetails: boolean;
  pins: ProfilePinsState | null;
}
export interface AccountProfileSnapshot {
  account: AccountReadResult; identity: ServiceIdentity | null; me: AccountMe | null;
  profile: PublicProfile | null; page: PublicProfilePage | null;
  errors: { me?: string; profile?: string; page?: string };
}

export interface AccountProfileSummary {
  identity: ServiceIdentity;
  userId: string;
  displayName: string | null;
  username: string | null;
  pictureUrl: string | null;
}

export const PROFILE_PHOTO_SHAPES: readonly ProfilePhotoShape[] = ["circle", "blossom", "square", "oval", "scalloped"];

const CHATGPT_ORIGIN = "https://chatgpt.com";
const VISIBILITY_VALUES = new Set<ProfileVisibilityValue>(["private", "workspace", "public", "public_searchable"]);
const EDITABLE_VISIBILITY_VALUES = new Set<ProfileEditableVisibilityValue>(["private", "public", "public_searchable"]);
const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const record = (value: unknown): Record<string, unknown> | null => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
const string = (value: unknown): string | null => typeof value === "string" ? value : null;
const nonEmptyString = (value: unknown): string | null => typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
const boolean = (value: unknown): boolean | null => typeof value === "boolean" ? value : null;
const finiteNumber = (value: unknown): number | null => typeof value === "number" && Number.isFinite(value) ? value : null;
const pageVersionValue = (value: unknown): string | number | null =>
  typeof value === "string" && value.length > 0 ? value : typeof value === "number" && Number.isFinite(value) ? value : null;
const sameIdentity = (a: ServiceIdentity, b: ServiceIdentity) => a.accountId === b.accountId && a.userId === b.userId && a.generation === b.generation;

function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || /[\u0000-\u0020\u007f]/.test(value)) return null;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url.href : null; }
  catch { return null; }
}

export function resolveProfileUrl(value: unknown): { profileUrl: string | null; profilePath: string | null } {
  if (typeof value !== "string" || /[\u0000-\u0020\u007f]/.test(value)) return { profileUrl: null, profilePath: null };
  if (value.startsWith("/")) {
    if (!/^\/(?:u\/[^/?#\\]+|w\/[^/?#\\]+\/[^/?#\\]+)\/?$/.test(value)) return { profileUrl: null, profilePath: null };
    const segments = value.split("/").filter(Boolean);
    if (segments.some(seg => seg === "." || seg === ".." || /%(?:2e|2f|5c)/i.test(seg))) {
      return { profileUrl: null, profilePath: null };
    }
    try {
      const url = new URL(value, CHATGPT_ORIGIN);
      if (url.origin !== CHATGPT_ORIGIN || url.username || url.password) return { profileUrl: null, profilePath: null };
      return { profileUrl: url.href, profilePath: url.pathname };
    } catch {
      return { profileUrl: null, profilePath: null };
    }
  }
  const absolute = httpsUrl(value);
  if (!absolute) return { profileUrl: null, profilePath: null };
  try {
    return { profileUrl: absolute, profilePath: new URL(absolute).pathname };
  } catch {
    return { profileUrl: null, profilePath: null };
  }
}

export function photoShapeFromApi(value: unknown): ProfilePhotoShape {
  switch (value) {
    case "scalloped_circle": return "blossom";
    case "rounded_square": return "square";
    case "oval": return "oval";
    case "scalloped_oval": return "scalloped";
    default: return "circle";
  }
}

export function photoShapeToApi(shape: ProfilePhotoShape): ProfilePhotoFrameStyleApi {
  switch (shape) {
    case "blossom": return "scalloped_circle";
    case "square": return "rounded_square";
    case "oval": return "oval";
    case "scalloped": return "scalloped_oval";
    case "circle": return "circle";
  }
}

export function defaultProfileDisplayOptions(): ProfileDisplayOptions {
  return {
    showUsageStatistics: true,
    showActivityGraph: true,
    showInsights: true,
    showTopPlugins: true,
    showSiteArtifacts: true,
  };
}

export function decodeProfileDisplayOptions(value: unknown): ProfileDisplayOptions {
  const raw = record(value);
  return {
    showUsageStatistics: typeof raw?.show_usage_stats_section === "boolean" ? raw.show_usage_stats_section : true,
    showActivityGraph: typeof raw?.show_activity_graph_section === "boolean" ? raw.show_activity_graph_section : true,
    showInsights: typeof raw?.show_insights_section === "boolean" ? raw.show_insights_section : true,
    showTopPlugins: typeof raw?.show_top_plugins_section === "boolean" ? raw.show_top_plugins_section : true,
    showSiteArtifacts: typeof raw?.show_site_artifacts_section === "boolean" ? raw.show_site_artifacts_section : true,
  };
}

export function profileDisplayOptionsDiff(
  initial: ProfileDisplayOptions,
  next: ProfileDisplayOptions,
): ProfileDisplaySettingsApiPatch {
  const patch: ProfileDisplaySettingsApiPatch = {};
  if (next.showUsageStatistics !== initial.showUsageStatistics) patch.show_usage_stats_section = next.showUsageStatistics;
  if (next.showActivityGraph !== initial.showActivityGraph) patch.show_activity_graph_section = next.showActivityGraph;
  if (next.showInsights !== initial.showInsights) patch.show_insights_section = next.showInsights;
  if (next.showTopPlugins !== initial.showTopPlugins) patch.show_top_plugins_section = next.showTopPlugins;
  if (next.showSiteArtifacts !== initial.showSiteArtifacts) patch.show_site_artifacts_section = next.showSiteArtifacts;
  return patch;
}

export function isSupportedRemotePluginId(pluginId: unknown): pluginId is string {
  if (typeof pluginId !== "string") return false;
  const trimmed = pluginId.trim();
  return trimmed.length > 0 && !trimmed.endsWith("@created-by-me-remote") && !trimmed.endsWith("@dev-mode");
}

export function filterVisibleTopPlugins(invocations: readonly ProfilePluginInvocation[] | null | undefined): ProfilePluginInvocation[] {
  if (!invocations?.length) return [];
  return invocations
    .filter(item => item.type === "plugin" && item.pluginName.trim().length > 0 && isSupportedRemotePluginId(item.pluginId))
    .slice(0, 10);
}

export function blockedUsernameSuffix(username: string | null | undefined, internal = false): string | null {
  const normalized = normalizeUsername(username ?? "");
  const blocked = internal ? [".data", ".rsc", ".manifest", ".html"] : [".data", ".rsc", ".manifest"];
  return blocked.find(suffix => normalized.endsWith(suffix)) ?? null;
}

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
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else if (code < 0x10000) bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    else bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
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

export function encodeProfilePinId(kind: ProfilePinKind, artifactId: string): string {
  return `${kind}:${base64Encode(utf8Bytes(artifactId))}`;
}

function decodeVisibility(value: unknown): ProfileVisibilityInfo | null {
  const raw = record(value);
  if (!raw || typeof raw.value !== "string" || !VISIBILITY_VALUES.has(raw.value as ProfileVisibilityValue)) return null;
  const options: ProfileVisibilityValue[] = Array.isArray(raw.selectable_options)
    ? raw.selectable_options.filter((item): item is ProfileVisibilityValue =>
      typeof item === "string" && VISIBILITY_VALUES.has(item as ProfileVisibilityValue))
    : [];
  return {
    value: raw.value as ProfileVisibilityValue,
    canEdit: raw.can_edit === true,
    selectableOptions: options,
    restrictionReason: nonEmptyString(raw.restriction_reason),
  };
}

function decodeStats(value: unknown): ProfileSummaryStats | null {
  const raw = record(value);
  if (!raw) return null;
  const agentic = record(raw.agentic);
  const longestSec = finiteNumber(agentic?.longest_running_turn_sec);
  return {
    currentStreakDays: finiteNumber(raw.current_streak_days),
    longestStreakDays: finiteNumber(raw.longest_streak_days),
    totalTextTokens: finiteNumber(agentic?.lifetime_tokens),
    peakTokens: finiteNumber(agentic?.peak_daily_tokens),
    longestTaskDurationMs: longestSec === null ? null : longestSec * 1000,
  };
}

function decodeActivitySeries(value: unknown): ProfileActivitySeries | undefined {
  if (!Array.isArray(value)) return undefined;
  const tokens: ProfileActivityBucket[] = [];
  const chats: ProfileActivityBucket[] = [];
  for (const entry of value) {
    const raw = record(entry);
    if (!raw || typeof raw.start_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw.start_date)) continue;
    const tokenCount = finiteNumber(raw.tokens);
    const chatCount = finiteNumber(raw.chat_turns);
    tokens.push({ date: raw.start_date, credits: tokenCount !== null ? Math.max(0, tokenCount) : 0 });
    chats.push({ date: raw.start_date, credits: chatCount !== null ? Math.max(0, chatCount) : 0 });
  }
  return { tokens, chats };
}

function decodeActivityGraph(value: unknown): ProfileActivityData | null {
  const raw = record(value);
  if (!raw) return null;
  const daily = decodeActivitySeries(raw.daily_usage_buckets);
  const weekly = decodeActivitySeries(raw.weekly_usage_buckets);
  const cumulative = decodeActivitySeries(raw.cumulative_daily_usage_buckets);
  if (!daily && !weekly && !cumulative) return null;
  return { daily, weekly, cumulative };
}

function decodePluginInvocations(pageObj: Record<string, unknown>): { invocations: ProfilePluginInvocation[] | null; usesDirectPluginDetails: boolean } {
  if (Array.isArray(pageObj.top_plugins_by_remote_id)) {
    const invocations: ProfilePluginInvocation[] = [];
    for (const entry of pageObj.top_plugins_by_remote_id) {
      const raw = record(entry);
      const remoteId = raw?.remote_plugin_id;
      if (!raw || !isSupportedRemotePluginId(remoteId)) continue;
      const pluginId = remoteId.trim();
      invocations.push({
        type: "plugin",
        pluginId,
        pluginName: nonEmptyString(raw.plugin_name) ?? pluginId,
        logoUrl: httpsUrl(raw.logo_url),
        usageCount: finiteNumber(raw.usage_count),
      });
    }
    return { invocations: invocations.slice(0, 10), usesDirectPluginDetails: true };
  }
  if (Array.isArray(pageObj.top_plugins)) {
    const invocations: ProfilePluginInvocation[] = [];
    for (const entry of pageObj.top_plugins) {
      const raw = record(entry);
      const pluginId = raw?.plugin_id;
      if (!raw || !isSupportedRemotePluginId(pluginId)) continue;
      const id = pluginId.trim();
      invocations.push({
        type: "plugin",
        pluginId: id,
        pluginName: nonEmptyString(raw.plugin_name) ?? id,
        logoUrl: httpsUrl(raw.logo_url),
        usageCount: finiteNumber(raw.usage_count),
      });
    }
    return { invocations: invocations.slice(0, 10), usesDirectPluginDetails: false };
  }
  return { invocations: null, usesDirectPluginDetails: false };
}

function decodeInsights(pageObj: Record<string, unknown>, invocations: ProfilePluginInvocation[] | null): ProfileInsights | null {
  const raw = record(pageObj.insights);
  if (!raw && invocations === null) return null;
  const agentic = record(raw?.agentic);
  return {
    fastModePercent: finiteNumber(agentic?.fast_mode_usage_percentage),
    reasoningEffort: nonEmptyString(agentic?.most_used_reasoning_effort),
    reasoningEffortPercent: finiteNumber(agentic?.most_used_reasoning_effort_percentage),
    totalThreads: finiteNumber(agentic?.total_threads),
    totalSkillsUsed: finiteNumber(raw?.total_skills_used),
    skillsExplored: finiteNumber(raw?.unique_skills_used),
    invocations,
  };
}

function decodeProfilePinItem(value: unknown): ProfilePinItem | null {
  const raw = record(value);
  if (!raw) return null;
  const kind = raw.kind === "site" || raw.kind === "skill" ? raw.kind : null;
  if (!kind) return null;
  const rawPinId = nonEmptyString(raw.pin_id) ?? nonEmptyString(raw.id);
  const artifactId = nonEmptyString(raw.artifact_id) ?? rawPinId;
  if (!artifactId) return null;
  const pinId = rawPinId ?? encodeProfilePinId(kind, artifactId);
  return {
    id: pinId,
    pinId,
    artifactId,
    kind,
    title: nonEmptyString(raw.title) ?? artifactId,
    description: string(raw.description),
    openUrl: httpsUrl(raw.open_url),
    thumbnailUrl: httpsUrl(raw.thumbnail_url),
    icon: nonEmptyString(raw.icon),
  };
}

function decodePinsState(value: unknown): ProfilePinsState | null {
  const raw = record(value);
  if (!raw || !Array.isArray(raw.items)) return null;
  const items: ProfilePinItem[] = [];
  for (const entry of raw.items) {
    const decoded = decodeProfilePinItem(entry);
    if (decoded) items.push(decoded);
  }
  const maxRaw = finiteNumber(raw.max_pins);
  const maxPins = maxRaw !== null && maxRaw >= 1 ? Math.floor(maxRaw) : 6;
  return { items, maxPins };
}

export function decodeProfilePinsResponse(value: unknown): ProfilePinsV2Response {
  const raw = record(value);
  if (!raw) throw Error("无法识别精选作品数据，请重试。");
  const nestedPins = record(raw.pins);
  const listSource = Array.isArray(raw.items) ? raw.items : Array.isArray(nestedPins?.items) ? nestedPins.items : null;
  if (!listSource) throw Error("无法识别精选作品列表，请重试。");
  const items: ProfilePinItem[] = [];
  for (const entry of listSource) {
    const decoded = decodeProfilePinItem(entry);
    if (decoded) items.push(decoded);
  }
  const maxRaw = finiteNumber(raw.max_pins) ?? finiteNumber(nestedPins?.max_pins);
  const maxPins = maxRaw !== null && maxRaw >= 1 ? Math.floor(maxRaw) : 6;
  return { items, maxPins, pageVersion: pageVersionValue(raw.page_version) };
}

export function decodeProfilePinOptionsResponse(value: unknown): ProfilePinOptionsPage {
  const raw = record(value);
  if (!raw || !Array.isArray(raw.items)) throw Error("无法识别可选展示内容，请重试。");
  const items: ProfilePinOption[] = [];
  const seen = new Set<string>();
  for (const entry of raw.items) {
    const row = record(entry);
    const pin = decodeProfilePinItem(row?.artifact ?? row?.pin);
    if (!row || !pin || seen.has(pin.pinId)) continue;
    seen.add(pin.pinId);
    items.push({
      pin,
      eligibility: nonEmptyString(row.eligibility),
      sharingAudience: nonEmptyString(row.sharing_audience),
      requiredSharingAudience: nonEmptyString(row.required_sharing_audience),
    });
  }
  return { items, nextCursor: nonEmptyString(raw.next_cursor) };
}

export function decodeAccountMe(value: unknown, identity: ServiceIdentity): AccountMe | null {
  if (value === null) return null;
  const raw = record(value);
  if (!raw || raw.id !== identity.userId) throw Error("账户资料与当前登录身份不符，请重新读取。");
  return { id: identity.userId, name: string(raw.name), email: string(raw.email), picture: httpsUrl(raw.picture) };
}

export function decodePublicProfile(value: unknown, page: true): PublicProfilePage | null;
export function decodePublicProfile(value: unknown, page?: false): PublicProfile | null;
export function decodePublicProfile(value: unknown, page = false): PublicProfile | PublicProfilePage | null {
  if (value === null) return null;
  const raw = record(value), details = record(raw?.profile_details);
  if (!raw || !details) throw Error("无法识别公开资料，请重新读取。");
  const access = page ? raw : record(raw.viewer_access);
  const usernamePermission = page ? boolean(access?.can_edit_username) : !access ? null : access.can_edit_username == null || access.can_edit_username === true ? true : access.can_edit_username === false ? false : null;
  const resolvedUrl = resolveProfileUrl(details.profile_url);
  const result: PublicProfile = {
    displayName: string(details.display_name),
    bio: string(details.description),
    username: string(details.username),
    profileUrl: resolvedUrl.profileUrl,
    profilePath: resolvedUrl.profilePath,
    pictureUrl: httpsUrl(details.profile_picture_url),
    photoShape: photoShapeFromApi(details.photo_frame_style),
    canEdit: boolean(access?.can_edit),
    canEditUsername: usernamePermission,
  };
  if (!page) return result;
  const pageObj = record(raw.page);
  const stats = pageObj ? decodeStats(pageObj.stats) : null;
  const hasStatsError = pageObj !== null && stats === null;
  const pluginData = pageObj ? decodePluginInvocations(pageObj) : { invocations: null, usesDirectPluginDetails: false };
  const workspaceDisplay = record(pageObj?.workspace_display_settings);
  return {
    ...result,
    isSelf: boolean(raw.is_self),
    hasPublicPersonalProfile: boolean(raw.has_public_personal_profile),
    pageVersion: pageVersionValue(pageObj?.page_version),
    workspaceId: nonEmptyString(pageObj?.workspace_id),
    workspaceName: nonEmptyString(pageObj?.workspace_name),
    visibility: decodeVisibility(pageObj?.visibility),
    displayOptions: decodeProfileDisplayOptions(pageObj?.display_settings),
    workspaceActivityEnabled: workspaceDisplay?.activity_enabled !== false,
    stats,
    hasStatsError,
    activity: pageObj ? decodeActivityGraph(pageObj.activity_graph) : null,
    insights: pageObj ? decodeInsights(pageObj, pluginData.invocations) : null,
    usesDirectPluginDetails: pluginData.usesDirectPluginDetails,
    pins: pageObj ? decodePinsState(pageObj.pins) : null,
  };
}

export function normalizeUsername(value: string): string { return value.trim().replace(/^@/, "").trim(); }
export function usernameValidationMessage(value: string): string | null {
  const name = normalizeUsername(value);
  if (!name) return "请输入用户名";
  if (name.length < 3) return "用户名须至少包含 3 个字符";
  if (name.length > 20) return "用户名不能超过 20 个字符";
  if (!/^[a-z0-9._-]+$/.test(name)) return "请使用 3-20 个小写字母、数字、句点、下划线或连字符";
  if (/^[._-]|[._-]$/.test(name)) return "用户名不能以句点、下划线或连字符开头或结尾";
  return null;
}

export async function loadAccountProfile(signal: AbortSignal): Promise<AccountProfileSnapshot> {
  const account = await accountRead();
  if (signal.aborted) throw Error("请求已取消");
  const empty: AccountProfileSnapshot = { account, identity: null, me: null, profile: null, page: null, errors: {} };
  if (account.account?.type !== "chatgpt") return empty;
  const identity = await serviceIdentity(signal);
  const id = account.workspaceRouting?.chatgptAccountId;
  if (id && id !== identity.accountId) throw Error("账户资料与当前登录身份不符，请重新读取。");
  const [me, profile, page] = await Promise.allSettled([
    readChatgptService("account_me", {}, identity, signal).then(raw => decodeAccountMe(raw, identity)),
    readChatgptService("profile_identity", {}, identity, signal).then(raw => decodePublicProfile(raw)),
    readChatgptService("profile_page", {}, identity, signal).then(raw => decodePublicProfile(raw, true)),
  ]);
  if (signal.aborted) throw Error("请求已取消");
  const after = await accountRead(), current = await serviceIdentity(signal);
  if (signal.aborted) throw Error("请求已取消");
  if (JSON.stringify(account) !== JSON.stringify(after) || !sameIdentity(identity, current)) throw Error("读取期间账户发生变化，请重新读取。");
  const result = { ...empty, account: after, identity };
  if (me.status === "fulfilled") result.me = me.value; else result.errors.me = serviceErrorMessage(me.reason);
  if (profile.status === "fulfilled") result.profile = profile.value; else result.errors.profile = serviceErrorMessage(profile.reason);
  if (page.status === "fulfilled") result.page = page.value; else result.errors.page = serviceErrorMessage(page.reason);
  return result;
}

/** Lightweight navigation summary (`account_me` + `profile_identity` only, avoiding heavy 52-week `profile_page`). */
export async function loadAccountProfileSummary(signal: AbortSignal): Promise<AccountProfileSummary | null> {
  const account = await accountRead();
  if (signal.aborted) throw Error("请求已取消");
  if (account.account?.type !== "chatgpt") return null;
  const identity = await serviceIdentity(signal);
  const id = account.workspaceRouting?.chatgptAccountId;
  if (id && id !== identity.accountId) throw Error("账户资料与当前登录身份不符，请重新读取。");
  const [me, profile] = await Promise.allSettled([
    readChatgptService("account_me", {}, identity, signal).then(raw => decodeAccountMe(raw, identity)),
    readChatgptService("profile_identity", {}, identity, signal).then(raw => decodePublicProfile(raw)),
  ]);
  if (signal.aborted) throw Error("请求已取消");
  const after = await accountRead(), current = await serviceIdentity(signal);
  if (signal.aborted) throw Error("请求已取消");
  if (JSON.stringify(account) !== JSON.stringify(after) || !sameIdentity(identity, current)) {
    throw Error("读取期间账户发生变化，请重新读取。");
  }
  const meValue = me.status === "fulfilled" ? me.value : null;
  const profileValue = profile.status === "fulfilled" ? profile.value : null;
  return {
    identity,
    userId: identity.userId,
    displayName: profileValue?.displayName?.trim() || meValue?.name?.trim() || null,
    username: profileValue?.username?.trim() || null,
    pictureUrl: profileValue?.pictureUrl || meValue?.picture || null,
  };
}

export function updateAccountName(name: string, identity: ServiceIdentity, signal: AbortSignal): Promise<ProfileMutationResult> {
  return mutateAccountProfile("account_name", { name }, identity, signal);
}

export async function checkProfileUsername(username: string, identity: ServiceIdentity, signal: AbortSignal): Promise<{ available: boolean }> {
  const result = await mutateAccountProfile("username_check", { username }, identity, signal);
  const body = record(result.body);
  if (typeof body?.available !== "boolean") throw Error("无法确认用户名是否可用，请重试。");
  return { available: body.available };
}

export function updateProfileUsername(username: string, identity: ServiceIdentity, signal: AbortSignal): Promise<ProfileMutationResult> {
  return mutateAccountProfile("username", { username }, identity, signal);
}

export function updatePublicProfile(
  fields: { displayName?: string; bio?: string; photoShape?: ProfilePhotoShape; profileAssetPointer?: string },
  identity: ServiceIdentity,
  signal: AbortSignal,
): Promise<ProfileMutationResult> {
  const params: Record<string, unknown> = {};
  if (fields.displayName !== undefined) params.display_name = fields.displayName;
  if (fields.bio !== undefined) params.description = fields.bio;
  if (fields.photoShape !== undefined) params.photo_frame_style = photoShapeToApi(fields.photoShape);
  if (fields.profileAssetPointer !== undefined) params.profile_asset_pointer = fields.profileAssetPointer;
  return mutateAccountProfile("profile", params, identity, signal);
}

export async function uploadAndSaveProfilePhoto(
  input: ProfilePhotoUploadInput,
  identity: ServiceIdentity,
  signal: AbortSignal,
): Promise<{ assetPointer: string; mutation: ProfileMutationResult }> {
  const { assetPointer } = await uploadProfilePhoto(input, identity, signal);
  const mutation = await updatePublicProfile({ profileAssetPointer: assetPointer }, identity, signal);
  return { assetPointer, mutation };
}

export function updateProfileVisibility(
  visibility: ProfileEditableVisibilityValue,
  identity: ServiceIdentity,
  signal: AbortSignal,
): Promise<ProfileMutationResult> {
  if (!EDITABLE_VISIBILITY_VALUES.has(visibility)) {
    return Promise.reject(Object.assign(Error("不支持的个人资料可见性设置。"), { code: "invalid_request" }));
  }
  return mutateAccountProfile("profile_visibility", { profile_visibility: visibility }, identity, signal);
}

export function updateProfileDisplaySettings(
  patch: Partial<ProfileDisplayOptions>,
  identity: ServiceIdentity,
  signal: AbortSignal,
): Promise<ProfileMutationResult> {
  const displaySettings: ProfileDisplaySettingsApiPatch = {};
  if (typeof patch.showUsageStatistics === "boolean") displaySettings.show_usage_stats_section = patch.showUsageStatistics;
  if (typeof patch.showActivityGraph === "boolean") displaySettings.show_activity_graph_section = patch.showActivityGraph;
  if (typeof patch.showInsights === "boolean") displaySettings.show_insights_section = patch.showInsights;
  if (typeof patch.showTopPlugins === "boolean") displaySettings.show_top_plugins_section = patch.showTopPlugins;
  if (typeof patch.showSiteArtifacts === "boolean") displaySettings.show_site_artifacts_section = patch.showSiteArtifacts;
  if (Object.keys(displaySettings).length === 0) {
    return Promise.reject(Object.assign(Error("没有需要更新的显示设置。"), { code: "invalid_request" }));
  }
  return mutateAccountProfile("profile_display_settings", { display_settings: displaySettings }, identity, signal);
}

export async function loadProfilePinsV2(
  identity: ServiceIdentity,
  signal: AbortSignal,
  pinKinds: readonly ProfilePinKind[] = ["site", "skill"],
): Promise<ProfilePinsV2Response> {
  const body = await readChatgptService("profile_pins_v2", { pin_kinds: [...pinKinds] }, identity, signal);
  return decodeProfilePinsResponse(body);
}

export async function loadProfilePinsLegacy(
  identity: ServiceIdentity,
  signal: AbortSignal,
): Promise<ProfilePinsV2Response> {
  const body = await readChatgptService("profile_pins_legacy", {}, identity, signal);
  return decodeProfilePinsResponse(body);
}

export async function loadProfilePinOptions(
  options: { kind: ProfilePinKind; pinKinds?: readonly ProfilePinKind[]; limit?: number; cursor?: string | null },
  identity: ServiceIdentity,
  signal: AbortSignal,
): Promise<ProfilePinOptionsPage> {
  const params: Record<string, unknown> = {
    kind: options.kind,
    pin_kinds: [...(options.pinKinds ?? ["site", "skill"])],
  };
  if (options.limit !== undefined && Number.isInteger(options.limit) && options.limit >= 1 && options.limit <= 100) {
    params.limit = options.limit;
  }
  if (typeof options.cursor === "string" && options.cursor.trim().length > 0) {
    params.cursor = options.cursor.trim();
  }
  const body = await readChatgptService("profile_pin_options_v2", params, identity, signal);
  return decodeProfilePinOptionsResponse(body);
}

export async function saveProfilePins(
  pins: readonly ProfilePinSaveEntry[],
  expectedVersion: string | number | null,
  identity: ServiceIdentity,
  signal: AbortSignal,
): Promise<{ mutation: ProfileMutationResult; saved: ProfilePinsV2Response | null }> {
  const payloadPins = pins.map(entry => {
    const id = entry.id && entry.id.trim().length > 0 ? entry.id.trim() : encodeProfilePinId(entry.kind, entry.artifactId);
    return entry.sharingTarget ? { id, sharing_target: entry.sharingTarget } : { id };
  });
  const mutation = await mutateAccountProfile(
    "profile_pins",
    { pins: payloadPins, expected_version: expectedVersion },
    identity,
    signal,
  );
  let saved: ProfilePinsV2Response | null = null;
  for (const candidate of [mutation.readback, mutation.body]) {
    if (candidate === null || candidate === undefined) continue;
    try {
      saved = decodeProfilePinsResponse(candidate);
      break;
    } catch {
      // Non-pin readback shapes are ignored cleanly.
    }
  }
  return { mutation, saved };
}
