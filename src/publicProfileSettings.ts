import { useEffect, useRef, useState } from "react";
import {
  checkProfileUsername,
  decodePublicProfile,
  loadAccountProfile,
  loadProfilePinOptions,
  loadProfilePinsLegacy,
  loadProfilePinsV2,
  saveProfilePins,
  updateProfileDisplaySettings,
  updateProfileUsername,
  updateProfileVisibility,
  updatePublicProfile,
  uploadAndSaveProfilePhoto,
  type ProfileDisplayOptions,
  type ProfileEditableVisibilityValue,
  type ProfilePhotoShape,
  type ProfilePhotoUploadInput,
  type ProfilePinItem,
  type ProfilePinKind,
  type ProfilePinOption,
  type ProfilePinSaveEntry,
  type ProfileVisibilityInfo,
} from "./accountProfile";
import { tauriListen } from "./bridge";
import { serviceErrorMessage, uploadProfilePhoto, type ServiceIdentity } from "./chatgptService";
import type { ProfileActivityView } from "./profileActivity";

type ProfileSnapshot = Awaited<ReturnType<typeof loadAccountProfile>>;

export interface PublicProfileDraft {
  displayName: string;
  bio: string;
  photoShape?: ProfilePhotoShape;
  pendingPhoto?: ProfilePhotoUploadInput | null;
  displayOptions?: ProfileDisplayOptions;
}

export interface PublicProfileFieldEdits {
  displayName?: string;
  bio?: string;
  photoShape?: ProfilePhotoShape;
}

export type InlineProfileField = "displayName" | "bio" | "photo";

export interface InlineProfileErrors {
  displayName?: string;
  bio?: string;
  photo?: string;
}

export interface UsernameAvailabilityState {
  status: "idle" | "checking" | "available" | "taken" | "error";
  username: string;
  error?: string;
}

interface SubmittedProfileIntent {
  fields?: PublicProfileFieldEdits;
  photoUploaded?: boolean;
  previousPictureUrl?: string | null;
  displayOptions?: Partial<ProfileDisplayOptions>;
}

const DISPLAY_OPTION_KEYS: readonly (keyof ProfileDisplayOptions)[] = [
  "showUsageStatistics",
  "showActivityGraph",
  "showInsights",
  "showTopPlugins",
  "showSiteArtifacts",
];

const fallbackDisplayOptions = (): ProfileDisplayOptions => ({
  showUsageStatistics: true,
  showActivityGraph: true,
  showInsights: true,
  showTopPlugins: true,
  showSiteArtifacts: true,
});

const cloneDisplayOptions = (options?: ProfileDisplayOptions | null): ProfileDisplayOptions =>
  options ? { ...options } : fallbackDisplayOptions();

const displayOptionsEqual = (a?: ProfileDisplayOptions | null, b?: ProfileDisplayOptions | null): boolean => {
  const left = a ?? fallbackDisplayOptions();
  const right = b ?? fallbackDisplayOptions();
  return DISPLAY_OPTION_KEYS.every(key => left[key] === right[key]);
};

const displayOptionsDiff = (
  initial?: ProfileDisplayOptions | null,
  next?: ProfileDisplayOptions | null,
): Partial<ProfileDisplayOptions> => {
  const left = initial ?? fallbackDisplayOptions();
  const right = next ?? fallbackDisplayOptions();
  const patch: Partial<ProfileDisplayOptions> = {};
  for (const key of DISPLAY_OPTION_KEYS) {
    if (right[key] !== left[key]) patch[key] = right[key];
  }
  return patch;
};

const localNormalizeUsername = (value: string): string => value.trim().replace(/^@/, "").trim();

const stripScopedUsernameSuffix = (username: string | null | undefined): string => {
  const normalized = localNormalizeUsername(username ?? "");
  const tildeIndex = normalized.indexOf("~");
  return tildeIndex >= 0 ? normalized.slice(0, tildeIndex) : normalized;
};

const localBlockedUsernameSuffix = (username: string | null | undefined): string | null => {
  const normalized = localNormalizeUsername(username ?? "");
  return [".data", ".rsc", ".manifest"].find(suffix => normalized.endsWith(suffix)) ?? null;
};

const localUsernameValidationMessage = (value: string): string | null => {
  const name = localNormalizeUsername(value);
  if (!name) return "请输入用户名";
  if (name.length < 3) return "用户名须至少包含 3 个字符";
  if (name.length > 20) return "用户名不能超过 20 个字符";
  if (!/^[a-z0-9._-]+$/.test(name)) return "请使用 3-20 个小写字母、数字、句点、下划线或连字符";
  if (/^[._-]|[._-]$/.test(name)) return "用户名不能以句点、下划线或连字符开头或结尾";
  const blocked = localBlockedUsernameSuffix(name);
  if (blocked) return `你的用户名不能以“${blocked}”结尾`;
  return null;
};

const emptyDraft = (): PublicProfileDraft => ({
  displayName: "",
  bio: "",
  photoShape: "circle",
  pendingPhoto: null,
  displayOptions: fallbackDisplayOptions(),
});

const fields = (data: ProfileSnapshot | null): PublicProfileDraft => {
  const profile = data?.page ?? data?.profile;
  return {
    displayName: profile?.displayName ?? "",
    bio: profile?.bio ?? "",
    photoShape: profile?.photoShape ?? "circle",
    pendingPhoto: null,
    displayOptions: cloneDisplayOptions(data?.page?.displayOptions),
  };
};

const sameIdentity = (a: ServiceIdentity | null | undefined, b: ServiceIdentity | null | undefined) =>
  Boolean(a && b && a.accountId === b.accountId && a.userId === b.userId && a.generation === b.generation);

const matchesFields = (actual: PublicProfileDraft, edits: PublicProfileFieldEdits): boolean => {
  if (edits.displayName !== undefined && actual.displayName !== edits.displayName) return false;
  if (edits.bio !== undefined && actual.bio !== edits.bio) return false;
  if (edits.photoShape !== undefined && (actual.photoShape ?? "circle") !== edits.photoShape) return false;
  return true;
};

const matchesSubmitted = (snapshot: ProfileSnapshot, intent: SubmittedProfileIntent): boolean => {
  const actual = fields(snapshot);
  if (intent.fields && !matchesFields(actual, intent.fields)) return false;
  if (intent.photoUploaded) {
    const pictureUrl = (snapshot.page ?? snapshot.profile)?.pictureUrl ?? null;
    if (!pictureUrl || pictureUrl === intent.previousPictureUrl) return false;
  }
  if (intent.displayOptions) {
    const currentDisplay = snapshot.page?.displayOptions;
    if (!currentDisplay) return false;
    for (const key of DISPLAY_OPTION_KEYS) {
      if (intent.displayOptions[key] !== undefined && currentDisplay[key] !== intent.displayOptions[key]) return false;
    }
  }
  return true;
};

const extractDisplayOptionsFromReadback = (readback: unknown): ProfileDisplayOptions | null => {
  if (!readback || typeof readback !== "object" || Array.isArray(readback)) return null;
  const raw = readback as Record<string, unknown>;
  const pageObj = raw.page && typeof raw.page === "object" && !Array.isArray(raw.page)
    ? raw.page as Record<string, unknown>
    : null;
  const settingsObj = (pageObj?.display_settings ?? raw.display_settings) as Record<string, unknown> | undefined;
  if (!settingsObj || typeof settingsObj !== "object" || Array.isArray(settingsObj)) return null;
  return {
    showUsageStatistics: typeof settingsObj.show_usage_stats_section === "boolean" ? settingsObj.show_usage_stats_section : true,
    showActivityGraph: typeof settingsObj.show_activity_graph_section === "boolean" ? settingsObj.show_activity_graph_section : true,
    showInsights: typeof settingsObj.show_insights_section === "boolean" ? settingsObj.show_insights_section : true,
    showTopPlugins: typeof settingsObj.show_top_plugins_section === "boolean" ? settingsObj.show_top_plugins_section : true,
    showSiteArtifacts: typeof settingsObj.show_site_artifacts_section === "boolean" ? settingsObj.show_site_artifacts_section : true,
  };
};

const extractVisibilityFromReadback = (readback: unknown): ProfileVisibilityInfo["value"] | null => {
  if (!readback || typeof readback !== "object" || Array.isArray(readback)) return null;
  const raw = readback as Record<string, unknown>;
  const pageObj = raw.page && typeof raw.page === "object" && !Array.isArray(raw.page)
    ? raw.page as Record<string, unknown>
    : null;
  const visObj = pageObj?.visibility && typeof pageObj.visibility === "object" && !Array.isArray(pageObj.visibility)
    ? pageObj.visibility as Record<string, unknown>
    : null;
  const candidate = visObj?.value ?? raw.profile_visibility;
  return candidate === "private" || candidate === "workspace" || candidate === "public" || candidate === "public_searchable"
    ? candidate
    : null;
};

export function publicProfileEdits(initial: PublicProfileDraft, draft: PublicProfileDraft): PublicProfileFieldEdits {
  const result: PublicProfileFieldEdits = {};
  if (draft.displayName.trim() !== initial.displayName.trim()) result.displayName = draft.displayName.trim();
  if (draft.bio.trim() !== initial.bio.trim()) result.bio = draft.bio.trim();
  if (draft.photoShape !== undefined && initial.photoShape !== undefined && draft.photoShape !== initial.photoShape) {
    result.photoShape = draft.photoShape;
  }
  return result;
}

const emptyShowcaseOptions = (): Record<ProfilePinKind, ProfilePinOption[]> => ({ site: [], skill: [] });
const emptyShowcaseCursors = (): Record<ProfilePinKind, string | null> => ({ site: null, skill: null });
const emptyShowcaseLoadingMore = (): Record<ProfilePinKind, boolean> => ({ site: false, skill: false });

export function usePublicProfileSettings({ accountIdentity, connectionIdentity }: { accountIdentity?: string; connectionIdentity?: string }) {
  const context = JSON.stringify([accountIdentity, connectionIdentity]);
  const [data, setData] = useState<ProfileSnapshot | null>(null);
  const [viewContext, setViewContext] = useState(context);
  const [draft, setDraft] = useState<PublicProfileDraft>(emptyDraft);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [externalChange, setExternalChange] = useState(false);

  // Inline hero edit state
  const [inlineSavingField, setInlineSavingField] = useState<InlineProfileField | null>(null);
  const [inlineErrors, setInlineErrors] = useState<InlineProfileErrors>({});

  // Username dialog state
  const [usernameDialogOpen, setUsernameDialogOpen] = useState(false);
  const [usernameDraft, setUsernameDraftState] = useState("");
  const [usernameAvailability, setUsernameAvailability] = useState<UsernameAvailabilityState>({ status: "idle", username: "" });
  const [usernameSaving, setUsernameSaving] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [usernamePending, setUsernamePending] = useState(false);
  const [usernameCheckNonce, setUsernameCheckNonce] = useState(0);

  // Preview, share & visibility, activity view
  const [previewMode, setPreviewMode] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [visibilitySaving, setVisibilitySaving] = useState(false);
  const [visibilityError, setVisibilityError] = useState<string | null>(null);
  const [visibilityNotice, setVisibilityNotice] = useState<string | null>(null);
  const [activityView, setActivityView] = useState<ProfileActivityView>("daily");

  // Showcase editor state
  const [showcaseEditorOpen, setShowcaseEditorOpen] = useState(false);
  const [showcaseLoading, setShowcaseLoading] = useState(false);
  const [showcaseSaving, setShowcaseSaving] = useState(false);
  const [showcaseError, setShowcaseError] = useState<string | null>(null);
  const [showcaseConflict, setShowcaseConflict] = useState(false);
  const [showcasePins, setShowcasePins] = useState<ProfilePinItem[]>([]);
  const [showcaseMaxPins, setShowcaseMaxPins] = useState(6);
  const [showcasePageVersion, setShowcasePageVersion] = useState<string | number | null>(null);
  const [showcaseOptions, setShowcaseOptions] = useState<Record<ProfilePinKind, ProfilePinOption[]>>(emptyShowcaseOptions);
  const [showcaseNextCursor, setShowcaseNextCursor] = useState<Record<ProfilePinKind, string | null>>(emptyShowcaseCursors);
  const [showcaseLoadingMore, setShowcaseLoadingMore] = useState<Record<ProfilePinKind, boolean>>(emptyShowcaseLoadingMore);

  const currentContext = useRef(context); currentContext.current = context;
  const generation = useRef(0), revision = useRef(0);
  const currentData = useRef<ProfileSnapshot | null>(null);
  const currentDraft = useRef<PublicProfileDraft>(emptyDraft());
  const baseline = useRef<PublicProfileDraft>(emptyDraft());
  const currentEditing = useRef(false), busy = useRef(false), external = useRef(false);
  const submitted = useRef<SubmittedProfileIntent | null>(null);
  const refreshQueued = useRef(false);
  const readController = useRef<AbortController | null>(null), writeController = useRef<AbortController | null>(null);
  const usernameCheckController = useRef<AbortController | null>(null);
  const usernameCheckTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showcaseController = useRef<AbortController | null>(null);
  const showcasePageVersionRef = useRef<string | number | null>(null);
  const showcaseCursorsRef = useRef<Record<ProfilePinKind, string | null>>(emptyShowcaseCursors());
  const showcaseLoadingMoreRef = useRef<Record<ProfilePinKind, boolean>>(emptyShowcaseLoadingMore());
  const refresh = useRef<(replace?: boolean) => Promise<void>>(async () => {});

  const clearUsernameTimer = () => {
    if (usernameCheckTimer.current !== null) {
      if (typeof clearTimeout === "function") clearTimeout(usernameCheckTimer.current);
      usernameCheckTimer.current = null;
    }
  };

  const resetSubFlows = () => {
    clearUsernameTimer();
    usernameCheckController.current?.abort();
    usernameCheckController.current = null;
    showcaseController.current?.abort();
    showcaseController.current = null;
    showcasePageVersionRef.current = null;
    showcaseCursorsRef.current = emptyShowcaseCursors();
    showcaseLoadingMoreRef.current = emptyShowcaseLoadingMore();
    setInlineSavingField(null);
    setInlineErrors({});
    setUsernameDialogOpen(false);
    setUsernameDraftState("");
    setUsernameAvailability({ status: "idle", username: "" });
    setUsernameSaving(false);
    setUsernameError(null);
    setUsernamePending(false);
    setPreviewMode(false);
    setShareDialogOpen(false);
    setVisibilitySaving(false);
    setVisibilityError(null);
    setVisibilityNotice(null);
    setShowcaseEditorOpen(false);
    setShowcaseLoading(false);
    setShowcaseSaving(false);
    setShowcaseError(null);
    setShowcaseConflict(false);
    setShowcasePins([]);
    setShowcaseMaxPins(6);
    setShowcasePageVersion(null);
    setShowcaseOptions(emptyShowcaseOptions());
    setShowcaseNextCursor(emptyShowcaseCursors());
    setShowcaseLoadingMore(emptyShowcaseLoadingMore());
  };

  const dirtyNow = () => {
    if (!currentEditing.current) return false;
    const fieldDiff = publicProfileEdits(baseline.current, currentDraft.current);
    if (Object.keys(fieldDiff).length > 0) return true;
    if (currentDraft.current.pendingPhoto) return true;
    return !displayOptionsEqual(baseline.current.displayOptions, currentDraft.current.displayOptions);
  };

  const valid = (version: number, key: string) => generation.current === version && currentContext.current === key;
  const setDraftValue = (value: PublicProfileDraft) => { currentDraft.current = value; setDraft(value); };
  const receive = (value: ProfileSnapshot) => { currentData.current = value; setData(value); setViewContext(currentContext.current); };
  const canEdit = (value: ProfileSnapshot | null) => value?.account.account?.type === "chatgpt" && value.identity !== null && value.page?.canEdit === true;
  const canEditUsernameOf = (value: ProfileSnapshot | null) => {
    if (value?.account.account?.type !== "chatgpt" || value.identity === null) return false;
    if (value.page?.canEditUsername === true) return true;
    if (value.page?.canEditUsername === false) return false;
    return value.profile?.canEditUsername === true;
  };

  const reload = async (replace = false) => {
    if (busy.current) return;
    const request = ++revision.current, version = generation.current, key = currentContext.current;
    readController.current?.abort(); const controller = new AbortController(); readController.current = controller;
    setLoading(true); if (!submitted.current) setError(null);
    try {
      const result = await loadAccountProfile(controller.signal);
      if (!valid(version, key) || request !== revision.current || controller.signal.aborted) return;
      const actual = fields(result), previous = currentData.current;
      receive(result);
      if (previous?.identity && result.identity && (previous.identity.accountId !== result.identity.accountId || previous.identity.userId !== result.identity.userId)) {
        currentEditing.current = false; setEditing(false); baseline.current = actual; setDraftValue(actual);
        submitted.current = null; setPending(false); external.current = false; setExternalChange(false);
        resetSubFlows();
        setError("账户已更改，请重新读取后编辑。"); return;
      }
      if (result.account.account?.type !== "chatgpt") {
        currentEditing.current = false; setEditing(false); baseline.current = emptyDraft(); setDraftValue(emptyDraft());
        submitted.current = null; setPending(false); external.current = false; setExternalChange(false);
        resetSubFlows();
        return;
      }
      if (result.page?.visibility?.value === "private") setPreviewMode(false);
      if (submitted.current && matchesSubmitted(result, submitted.current)) {
        baseline.current = actual; setDraftValue(actual); submitted.current = null; setPending(false);
        setError(null);
        currentEditing.current = false; setEditing(false); external.current = false; setExternalChange(false);
      } else if (replace || !dirtyNow()) {
        baseline.current = actual; setDraftValue(actual); external.current = false; setExternalChange(false);
      } else if (
        !matchesFields(actual, {
          displayName: baseline.current.displayName,
          bio: baseline.current.bio,
          photoShape: baseline.current.photoShape,
        })
        || !displayOptionsEqual(actual.displayOptions, baseline.current.displayOptions)
        || !sameIdentity(previous?.identity, result.identity)
      ) {
        external.current = true; setExternalChange(true);
      }
    } catch (cause) {
      if (valid(version, key) && request === revision.current && !controller.signal.aborted) setError(`无法加载此个人资料：${serviceErrorMessage(cause)}`);
    } finally { if (valid(version, key) && request === revision.current) setLoading(false); }
  };
  refresh.current = reload;

  const discard = () => {
    if (busy.current) return;
    const actual = fields(currentData.current); baseline.current = actual; setDraftValue(actual);
    currentEditing.current = false; setEditing(false); setError(null); external.current = false; setExternalChange(false);
  };

  const save = async () => {
    const initial = currentData.current;
    if (busy.current || submitted.current || external.current || !currentEditing.current || !canEdit(initial) || !initial?.identity) return;
    const next = currentDraft.current;
    if (!next.displayName.trim() || next.displayName.length > 64 || next.bio.length > 140) return;
    const fieldEdits = publicProfileEdits(baseline.current, next);
    const pendingPhoto = next.pendingPhoto ?? null;
    const displayPatch = displayOptionsDiff(baseline.current.displayOptions, next.displayOptions);
    const hasProfileWrite = Object.keys(fieldEdits).length > 0 || pendingPhoto !== null;
    const hasDisplayWrite = Object.keys(displayPatch).length > 0;
    if (!hasProfileWrite && !hasDisplayWrite) { discard(); return; }

    const key = currentContext.current, version = generation.current;
    const previousPictureUrl = (initial.page ?? initial.profile)?.pictureUrl ?? null;
    const intent: SubmittedProfileIntent = {
      ...(Object.keys(fieldEdits).length > 0 ? { fields: fieldEdits } : {}),
      ...(pendingPhoto ? { photoUploaded: true, previousPictureUrl } : {}),
      ...(hasDisplayWrite ? { displayOptions: displayPatch } : {}),
    };

    busy.current = true; setSaving(true); setError(null);
    readController.current?.abort(); revision.current++; setLoading(false);
    const controller = new AbortController(); writeController.current = controller;
    let latestSnapshot = initial;

    try {
      if (hasProfileWrite) {
        let profileAssetPointer: string | undefined;
        if (pendingPhoto) {
          const uploaded = await uploadProfilePhoto(pendingPhoto, initial.identity, controller.signal);
          if (!valid(version, key) || controller.signal.aborted) return;
          profileAssetPointer = uploaded.assetPointer;
        }
        const mutationPayload = profileAssetPointer
          ? { ...fieldEdits, profileAssetPointer }
          : fieldEdits;
        const result = await updatePublicProfile(mutationPayload, initial.identity, controller.signal);
        if (!valid(version, key) || controller.signal.aborted) return;
        submitted.current = intent; setPending(true);
        const readback = decodePublicProfile(result.readback);
        if (readback) {
          const actualUpdate: Partial<{ displayName: string; bio: string; photoShape: ProfilePhotoShape; pictureUrl: string }> = {};
          if (typeof readback.displayName === "string") actualUpdate.displayName = readback.displayName;
          if (typeof readback.bio === "string") actualUpdate.bio = readback.bio;
          if (fieldEdits.photoShape !== undefined) actualUpdate.photoShape = readback.photoShape;
          if (pendingPhoto && readback.pictureUrl) actualUpdate.pictureUrl = readback.pictureUrl;
          latestSnapshot = {
            ...latestSnapshot,
            profile: latestSnapshot.profile ? { ...latestSnapshot.profile, ...actualUpdate } : latestSnapshot.profile,
            page: latestSnapshot.page ? { ...latestSnapshot.page, ...actualUpdate } : latestSnapshot.page,
          };
          receive(latestSnapshot);
        }
        const readbackFields: PublicProfileDraft = {
          displayName: readback?.displayName ?? "",
          bio: readback?.bio ?? "",
          photoShape: readback?.photoShape ?? "circle",
        };
        const fieldsConfirmed = matchesFields(readbackFields, fieldEdits);
        const photoConfirmed = !pendingPhoto || (Boolean(readback?.pictureUrl) && readback?.pictureUrl !== previousPictureUrl);
        if (result.verification !== "confirmed" || !readback || !fieldsConfirmed || !photoConfirmed) {
          submitted.current = intent; setPending(true);
          return;
        }
        // Profile fields confirmed; update baseline for confirmed profile portion before display settings step.
        submitted.current = null; setPending(false);
        const syncedProfile = fields(latestSnapshot);
        baseline.current = { ...syncedProfile, displayOptions: cloneDisplayOptions(baseline.current.displayOptions) };
        setDraftValue({ ...currentDraft.current, displayName: syncedProfile.displayName, bio: syncedProfile.bio, photoShape: syncedProfile.photoShape, pendingPhoto: null });
      }

      if (hasDisplayWrite) {
        const displayIntent: SubmittedProfileIntent = { displayOptions: displayPatch };
        const result = await updateProfileDisplaySettings(displayPatch, initial.identity, controller.signal);
        if (!valid(version, key) || controller.signal.aborted) return;
        submitted.current = displayIntent; setPending(true);
        const readbackDisplay = extractDisplayOptionsFromReadback(result.readback);
        if (readbackDisplay && latestSnapshot.page) {
          latestSnapshot = {
            ...latestSnapshot,
            page: { ...latestSnapshot.page, displayOptions: readbackDisplay },
          };
          receive(latestSnapshot);
        }
        const confirmedDisplay = result.verification === "confirmed" && readbackDisplay !== null
          && DISPLAY_OPTION_KEYS.every(optionKey => displayPatch[optionKey] === undefined || readbackDisplay[optionKey] === displayPatch[optionKey]);
        if (!confirmedDisplay) {
          submitted.current = displayIntent; setPending(true);
          return;
        }
      }

      const actual = fields(currentData.current);
      baseline.current = actual; setDraftValue(actual);
      submitted.current = null; setPending(false);
      currentEditing.current = false; setEditing(false);
    } catch (cause) {
      if (valid(version, key) && !controller.signal.aborted) {
        if ((cause as { code?: string })?.code === "profile_write_unknown") { submitted.current = intent; setPending(true); }
        setError(`无法更新个人资料：${serviceErrorMessage(cause)}`);
      }
    } finally {
      if (valid(version, key)) {
        busy.current = false; setSaving(false);
        if (refreshQueued.current) { refreshQueued.current = false; void refresh.current(); }
      }
    }
  };

  const saveInlineField = async (field: "displayName" | "bio", rawValue: string): Promise<boolean> => {
    const initial = currentData.current;
    if (busy.current || submitted.current || !canEdit(initial) || !initial?.identity) return false;
    const normalized = field === "bio" ? rawValue.replace(/\r\n|[\r\n\u2028\u2029]/g, " ").trim() : rawValue.trim();
    if (field === "displayName" && (!normalized || normalized.length > 64)) {
      setInlineErrors(prev => ({ ...prev, displayName: !normalized ? "请输入显示名称" : "显示名称不能超过 64 个字符" }));
      return false;
    }
    if (field === "bio" && normalized.length > 140) {
      setInlineErrors(prev => ({ ...prev, bio: "简介不能超过 140 个字符" }));
      return false;
    }
    const currentVal = ((initial.page ?? initial.profile)?.[field] ?? "").trim();
    if (normalized === currentVal) {
      setInlineErrors(prev => ({ ...prev, [field]: undefined }));
      return true;
    }
    const key = currentContext.current, version = generation.current;
    busy.current = true; setInlineSavingField(field);
    setInlineErrors(prev => ({ ...prev, [field]: undefined }));
    readController.current?.abort(); revision.current++; setLoading(false);
    const controller = new AbortController(); writeController.current = controller;
    try {
      const result = await updatePublicProfile({ [field]: normalized }, initial.identity, controller.signal);
      if (!valid(version, key) || controller.signal.aborted) return false;
      const readback = decodePublicProfile(result.readback);
      if (readback && typeof readback[field] === "string") {
        const nextSnapshot: ProfileSnapshot = {
          ...initial,
          profile: initial.profile ? { ...initial.profile, [field]: readback[field] } : initial.profile,
          page: initial.page ? { ...initial.page, [field]: readback[field] } : initial.page,
        };
        receive(nextSnapshot);
        if (!dirtyNow()) {
          const actual = fields(nextSnapshot);
          baseline.current = actual; setDraftValue(actual);
        }
      }
      if (result.verification === "confirmed" && readback && readback[field] === normalized) {
        return true;
      }
      refreshQueued.current = true;
      setInlineErrors(prev => ({ ...prev, [field]: "已提交，等待个人资料同步。" }));
      return false;
    } catch (cause) {
      if (valid(version, key) && !controller.signal.aborted) {
        setInlineErrors(prev => ({ ...prev, [field]: serviceErrorMessage(cause) }));
      }
      return false;
    } finally {
      if (valid(version, key)) {
        busy.current = false; setInlineSavingField(null);
        if (refreshQueued.current) { refreshQueued.current = false; void refresh.current(); }
      }
    }
  };

  const uploadAndSavePhotoDirect = async (photo: ProfilePhotoUploadInput): Promise<boolean> => {
    const initial = currentData.current;
    if (busy.current || !canEdit(initial) || !initial?.identity) return false;
    const key = currentContext.current, version = generation.current;
    const previousPictureUrl = (initial.page ?? initial.profile)?.pictureUrl ?? null;
    busy.current = true; setInlineSavingField("photo");
    setInlineErrors(prev => ({ ...prev, photo: undefined }));
    readController.current?.abort(); revision.current++; setLoading(false);
    const controller = new AbortController(); writeController.current = controller;
    try {
      const { mutation } = await uploadAndSaveProfilePhoto(photo, initial.identity, controller.signal);
      if (!valid(version, key) || controller.signal.aborted) return false;
      const readback = decodePublicProfile(mutation.readback);
      if (readback?.pictureUrl) {
        const nextSnapshot: ProfileSnapshot = {
          ...initial,
          profile: initial.profile ? { ...initial.profile, pictureUrl: readback.pictureUrl } : initial.profile,
          page: initial.page ? { ...initial.page, pictureUrl: readback.pictureUrl } : initial.page,
        };
        receive(nextSnapshot);
      }
      if (mutation.verification === "confirmed" && readback?.pictureUrl && readback.pictureUrl !== previousPictureUrl) {
        return true;
      }
      refreshQueued.current = true;
      setInlineErrors(prev => ({ ...prev, photo: "头像已提交，等待个人资料同步。" }));
      return false;
    } catch (cause) {
      if (valid(version, key) && !controller.signal.aborted) {
        setInlineErrors(prev => ({ ...prev, photo: serviceErrorMessage(cause) }));
      }
      return false;
    } finally {
      if (valid(version, key)) {
        busy.current = false; setInlineSavingField(null);
        if (refreshQueued.current) { refreshQueued.current = false; void refresh.current(); }
      }
    }
  };

  const openUsernameDialog = () => {
    const initial = currentData.current;
    const currentUsername = (initial?.page ?? initial?.profile)?.username;
    if (busy.current || (!canEditUsernameOf(initial) && !localBlockedUsernameSuffix(currentUsername))) return;
    clearUsernameTimer();
    usernameCheckController.current?.abort();
    usernameCheckController.current = null;
    setUsernameDraftState(stripScopedUsernameSuffix(currentUsername));
    setUsernameAvailability({ status: "idle", username: "" });
    setUsernameError(null);
    setUsernamePending(false);
    setUsernameDialogOpen(true);
  };

  const closeUsernameDialog = () => {
    if (usernameSaving) return;
    clearUsernameTimer();
    usernameCheckController.current?.abort();
    usernameCheckController.current = null;
    setUsernameDialogOpen(false);
    setUsernameError(null);
    setUsernamePending(false);
    setUsernameAvailability({ status: "idle", username: "" });
  };

  const setUsernameDraft = (value: string) => {
    if (usernameSaving) return;
    setUsernameDraftState(value);
    setUsernameError(null);
    setUsernamePending(false);
  };

  const retryUsernameCheck = () => {
    if (usernameSaving) return;
    setUsernameCheckNonce(count => count + 1);
  };

  const saveUsername = async (): Promise<boolean> => {
    const initial = currentData.current;
    if (busy.current || usernameSaving || !initial?.identity) return false;
    const candidate = localNormalizeUsername(usernameDraft);
    const validation = localUsernameValidationMessage(candidate);
    if (validation) { setUsernameError(validation); return false; }
    if (usernameAvailability.status !== "available" || usernameAvailability.username !== candidate) return false;
    const key = currentContext.current, version = generation.current;
    busy.current = true; setUsernameSaving(true); setUsernameError(null);
    readController.current?.abort(); revision.current++; setLoading(false);
    const controller = new AbortController(); writeController.current = controller;
    try {
      const result = await updateProfileUsername(candidate, initial.identity, controller.signal);
      if (!valid(version, key) || controller.signal.aborted) return false;
      const readback = decodePublicProfile(result.readback);
      if (readback?.username) {
        const update: Partial<{ username: string; profileUrl: string | null; profilePath: string | null }> = {
          username: readback.username,
          ...(readback.profileUrl ? { profileUrl: readback.profileUrl, profilePath: readback.profilePath } : {}),
        };
        receive({
          ...initial,
          profile: initial.profile ? { ...initial.profile, ...update } : initial.profile,
          page: initial.page ? { ...initial.page, ...update } : initial.page,
        });
      }
      if (result.verification === "confirmed" && readback && stripScopedUsernameSuffix(readback.username) === candidate) {
        setUsernamePending(false);
        setUsernameDialogOpen(false);
        refreshQueued.current = true;
        return true;
      }
      setUsernamePending(true);
      setUsernameError("已提交，等待用户名同步。请稍后重新读取核验。");
      return false;
    } catch (cause) {
      if (valid(version, key) && !controller.signal.aborted) {
        if ((cause as { code?: string })?.code === "profile_write_unknown") setUsernamePending(true);
        setUsernameError(serviceErrorMessage(cause));
      }
      return false;
    } finally {
      if (valid(version, key)) {
        busy.current = false; setUsernameSaving(false);
        if (refreshQueued.current) { refreshQueued.current = false; void refresh.current(); }
      }
    }
  };

  const updateVisibility = async (next: ProfileEditableVisibilityValue): Promise<boolean> => {
    const initial = currentData.current;
    const vis = initial?.page?.visibility;
    if (busy.current || !initial?.identity || !initial.page || !vis?.canEdit) return false;
    if (vis.selectableOptions.length > 0 && !vis.selectableOptions.includes(next)) {
      setVisibilityError("当前账户不支持此可见性选项。");
      return false;
    }
    if (vis.value === next) {
      setVisibilityError(null);
      return true;
    }
    const key = currentContext.current, version = generation.current;
    busy.current = true; setVisibilitySaving(true); setVisibilityError(null); setVisibilityNotice(null);
    readController.current?.abort(); revision.current++; setLoading(false);
    const controller = new AbortController(); writeController.current = controller;
    try {
      const result = await updateProfileVisibility(next, initial.identity, controller.signal);
      if (!valid(version, key) || controller.signal.aborted) return false;
      const confirmedValue = extractVisibilityFromReadback(result.readback);
      if (confirmedValue && initial.page.visibility) {
        receive({
          ...initial,
          page: { ...initial.page, visibility: { ...initial.page.visibility, value: confirmedValue } },
        });
      }
      if (result.verification === "confirmed" && confirmedValue === next) {
        if (next === "private") setPreviewMode(false);
        setVisibilityNotice("可见性已更新");
        return true;
      }
      refreshQueued.current = true;
      setVisibilityNotice("已提交，等待可见性同步。");
      return false;
    } catch (cause) {
      if (valid(version, key) && !controller.signal.aborted) {
        setVisibilityError(serviceErrorMessage(cause));
      }
      return false;
    } finally {
      if (valid(version, key)) {
        busy.current = false; setVisibilitySaving(false);
        if (refreshQueued.current) { refreshQueued.current = false; void refresh.current(); }
      }
    }
  };

  const loadShowcaseData = async () => {
    const initial = currentData.current;
    if (!canEdit(initial) || !initial?.identity) return;
    const key = currentContext.current, version = generation.current;
    showcaseController.current?.abort();
    const controller = new AbortController(); showcaseController.current = controller;
    setShowcaseLoading(true); setShowcaseError(null); setShowcaseConflict(false);
    try {
      const [pinsRes, sitesRes, skillsRes] = await Promise.all([
        loadProfilePinsV2(initial.identity, controller.signal),
        loadProfilePinOptions({ kind: "site", limit: 20 }, initial.identity, controller.signal),
        loadProfilePinOptions({ kind: "skill", limit: 20 }, initial.identity, controller.signal),
      ]);
      if (!valid(version, key) || controller.signal.aborted) return;
      let mergedPins = pinsRes.items;
      const knownIds = new Set([
        ...mergedPins.map(item => item.pinId),
        ...sitesRes.items.map(item => item.pin.pinId),
        ...skillsRes.items.map(item => item.pin.pinId),
      ]);
      const pagePins = initial.page?.pins?.items ?? [];
      if (pagePins.some(item => !knownIds.has(item.pinId))) {
        try {
          const legacy = await loadProfilePinsLegacy(initial.identity, controller.signal);
          if (!valid(version, key) || controller.signal.aborted) return;
          const byId = new Map(mergedPins.map(item => [item.pinId, item]));
          for (const item of legacy.items) if (!byId.has(item.pinId)) byId.set(item.pinId, item);
          mergedPins = [...byId.values()];
        } catch {
          // Legacy pin read is best-effort fallback when v2 response is already available.
        }
      }
      showcasePageVersionRef.current = pinsRes.pageVersion;
      showcaseCursorsRef.current = { site: sitesRes.nextCursor, skill: skillsRes.nextCursor };
      setShowcasePins(mergedPins);
      setShowcaseMaxPins(pinsRes.maxPins);
      setShowcasePageVersion(pinsRes.pageVersion);
      setShowcaseOptions({ site: sitesRes.items, skill: skillsRes.items });
      setShowcaseNextCursor({ site: sitesRes.nextCursor, skill: skillsRes.nextCursor });
    } catch (cause) {
      if (valid(version, key) && !controller.signal.aborted) {
        setShowcaseError(serviceErrorMessage(cause));
      }
    } finally {
      if (valid(version, key) && !controller.signal.aborted) setShowcaseLoading(false);
    }
  };

  const openShowcaseEditor = () => {
    const initial = currentData.current;
    if (busy.current || !canEdit(initial) || !initial?.identity) return;
    setShowcaseEditorOpen(true);
    setShowcasePins(initial.page?.pins?.items ?? []);
    setShowcaseMaxPins(initial.page?.pins?.maxPins ?? 6);
    setShowcasePageVersion(initial.page?.pageVersion ?? null);
    showcasePageVersionRef.current = initial.page?.pageVersion ?? null;
    void loadShowcaseData();
  };

  const closeShowcaseEditor = () => {
    if (showcaseSaving) return;
    showcaseController.current?.abort();
    showcaseController.current = null;
    setShowcaseEditorOpen(false);
    setShowcaseError(null);
    setShowcaseConflict(false);
  };

  const loadMoreShowcaseOptions = async (kind: ProfilePinKind) => {
    const initial = currentData.current;
    const cursor = showcaseCursorsRef.current[kind];
    if (!cursor || showcaseLoadingMoreRef.current[kind] || !initial?.identity) return;
    const key = currentContext.current, version = generation.current;
    showcaseLoadingMoreRef.current = { ...showcaseLoadingMoreRef.current, [kind]: true };
    setShowcaseLoadingMore(prev => ({ ...prev, [kind]: true }));
    const controller = new AbortController();
    try {
      const page = await loadProfilePinOptions({ kind, limit: 20, cursor }, initial.identity, controller.signal);
      if (!valid(version, key) || controller.signal.aborted) return;
      showcaseCursorsRef.current = { ...showcaseCursorsRef.current, [kind]: page.nextCursor };
      setShowcaseNextCursor(prev => ({ ...prev, [kind]: page.nextCursor }));
      setShowcaseOptions(prev => {
        const existing = new Set(prev[kind].map(item => item.pin.pinId));
        const appended = page.items.filter(item => !existing.has(item.pin.pinId));
        return { ...prev, [kind]: [...prev[kind], ...appended] };
      });
    } catch (cause) {
      if (valid(version, key) && !controller.signal.aborted) setShowcaseError(serviceErrorMessage(cause));
    } finally {
      if (valid(version, key)) {
        showcaseLoadingMoreRef.current = { ...showcaseLoadingMoreRef.current, [kind]: false };
        setShowcaseLoadingMore(prev => ({ ...prev, [kind]: false }));
      }
    }
  };

  const saveShowcaseSelection = async (pins: readonly ProfilePinSaveEntry[]): Promise<boolean> => {
    const initial = currentData.current;
    if (busy.current || showcaseSaving || !canEdit(initial) || !initial?.identity) return false;
    const key = currentContext.current, version = generation.current;
    busy.current = true; setShowcaseSaving(true); setShowcaseError(null); setShowcaseConflict(false);
    readController.current?.abort(); revision.current++; setLoading(false);
    const controller = new AbortController(); writeController.current = controller;
    try {
      const { saved } = await saveProfilePins(pins, showcasePageVersionRef.current, initial.identity, controller.signal);
      if (!valid(version, key) || controller.signal.aborted) return false;
      if (saved && initial.page) {
        showcasePageVersionRef.current = saved.pageVersion;
        setShowcasePins(saved.items);
        setShowcaseMaxPins(saved.maxPins);
        setShowcasePageVersion(saved.pageVersion);
        receive({
          ...initial,
          page: {
            ...initial.page,
            pins: { items: saved.items, maxPins: saved.maxPins },
            pageVersion: saved.pageVersion ?? initial.page.pageVersion,
          },
        });
      } else {
        refreshQueued.current = true;
      }
      setShowcaseEditorOpen(false);
      return true;
    } catch (cause) {
      if (valid(version, key) && !controller.signal.aborted) {
        if ((cause as { code?: string })?.code === "profile_page_update_conflict") setShowcaseConflict(true);
        setShowcaseError(serviceErrorMessage(cause));
      }
      return false;
    } finally {
      if (valid(version, key)) {
        busy.current = false; setShowcaseSaving(false);
        if (refreshQueued.current) { refreshQueued.current = false; void refresh.current(); }
      }
    }
  };

  const identityKey = data?.identity ? `${data.identity.accountId}:${data.identity.userId}:${data.identity.generation}` : "";

  useEffect(() => {
    if (!usernameDialogOpen) return;
    clearUsernameTimer();
    usernameCheckController.current?.abort();
    usernameCheckController.current = null;
    const candidate = localNormalizeUsername(usernameDraft);
    const initial = currentData.current;
    const currentBase = stripScopedUsernameSuffix((initial?.page ?? initial?.profile)?.username);
    const validation = localUsernameValidationMessage(candidate);
    if (!initial?.identity || validation || candidate === currentBase) {
      setUsernameAvailability({ status: "idle", username: candidate });
      return;
    }
    const targetIdentity = initial.identity;
    const version = generation.current, key = currentContext.current;
    setUsernameAvailability({ status: "checking", username: candidate });
    const runCheck = async () => {
      const controller = new AbortController();
      usernameCheckController.current = controller;
      try {
        const result = await checkProfileUsername(candidate, targetIdentity, controller.signal);
        if (!valid(version, key) || controller.signal.aborted || !sameIdentity(currentData.current?.identity, targetIdentity)) return;
        setUsernameAvailability({ status: result.available ? "available" : "taken", username: candidate });
      } catch (cause) {
        if (!valid(version, key) || controller.signal.aborted || !sameIdentity(currentData.current?.identity, targetIdentity)) return;
        setUsernameAvailability({ status: "error", username: candidate, error: serviceErrorMessage(cause) });
      }
    };
    if (typeof setTimeout === "function") {
      usernameCheckTimer.current = setTimeout(() => {
        usernameCheckTimer.current = null;
        void runCheck();
      }, 400);
    } else {
      void runCheck();
    }
    return () => {
      clearUsernameTimer();
      usernameCheckController.current?.abort();
      usernameCheckController.current = null;
    };
  }, [usernameDialogOpen, usernameDraft, usernameCheckNonce, identityKey]);

  useEffect(() => {
    generation.current++; revision.current++; busy.current = false;
    currentData.current = null; baseline.current = emptyDraft(); currentDraft.current = emptyDraft(); currentEditing.current = false;
    submitted.current = null; external.current = false; refreshQueued.current = false;
    setData(null); setViewContext(context); setDraft(emptyDraft()); setEditing(false); setLoading(false); setSaving(false);
    setError(null); setPending(false); setExternalChange(false);
    resetSubFlows();
    let disposed = false; const stops: (() => void)[] = [];
    const subscribe = async () => {
      try {
        const stop = await tauriListen<{ identity: ServiceIdentity }>("account-profile-changed", event => {
          if (disposed || currentContext.current !== context) return;
          const identity = currentData.current?.identity;
          if (!identity || identity.accountId !== event.identity?.accountId || identity.userId !== event.identity?.userId) return;
          if (busy.current) refreshQueued.current = true;
          else if (dirtyNow()) { external.current = true; setExternalChange(true); }
          else void refresh.current();
        });
        if (disposed) stop(); else stops.push(stop);
      } catch (cause) { if (!disposed) setError(`无法接收个人资料变更：${serviceErrorMessage(cause)}`); }
    };
    void subscribe(); void reload();
    const focus = () => { if (!disposed) void refresh.current(); };
    window.addEventListener("focus", focus);
    return () => {
      disposed = true; generation.current++; revision.current++; busy.current = false;
      clearUsernameTimer();
      readController.current?.abort(); writeController.current?.abort();
      usernameCheckController.current?.abort(); showcaseController.current?.abort();
      stops.forEach(stop => stop()); window.removeEventListener("focus", focus);
    };
  }, [context]);

  const visible = viewContext === context;
  const visibleData = visible ? data : null;
  const visibleProfile = visibleData ? visibleData.page ?? visibleData.profile : null;
  const visiblePage = visibleData?.page ?? null;
  const blockedSuffix = localBlockedUsernameSuffix(visibleProfile?.username);
  const visibility = visiblePage?.visibility ?? null;
  const canEditVisibility = Boolean(visible && visibility?.canEdit && visibleData?.identity);
  const enterpriseRestricted = visibility?.restrictionReason === "enterprise_membership";
  const canPreview = Boolean(
    visible
    && visiblePage
    && visibility?.value !== "private"
    && !blockedSuffix
    && Boolean(visibleProfile?.username?.trim()),
  );
  const effectiveDisplayOptions = visible && editing
    ? cloneDisplayOptions(draft.displayOptions)
    : cloneDisplayOptions(visiblePage?.displayOptions);

  return {
    // Existing API (100% backward-compatible with ProfileSettings.tsx & verify-profile-settings.mjs)
    data: visibleData,
    profile: visibleProfile,
    page: visiblePage,
    draft: visible ? draft : emptyDraft(),
    editing: visible && editing,
    loading: visible && loading,
    saving: visible && saving,
    error: visible ? error : null,
    pending: visible && pending,
    externalChange: visible && externalChange,
    dirty: visible && dirtyNow(),
    canEdit: visible && canEdit(data),
    isDirty: dirtyNow,
    canNavigate: () => !busy.current,
    openEditor: () => {
      if (canEdit(currentData.current) && !busy.current) {
        baseline.current = fields(currentData.current);
        setDraftValue(baseline.current);
        currentEditing.current = true;
        setEditing(true);
        setPreviewMode(false);
        if (!submitted.current) setError(null);
        external.current = false;
        setExternalChange(false);
      }
    },
    setField: (field: "displayName" | "bio", value: string) => {
      if (busy.current || submitted.current) return;
      setDraftValue({ ...currentDraft.current, [field]: field === "bio" ? value.replace(/\r\n|[\r\n\u2028\u2029]/g, " ") : value });
    },
    discard,
    save,
    reload,

    // Extended edit-pane controls (photo shape, pending upload, display toggles)
    setPhotoShape: (shape: ProfilePhotoShape) => {
      if (busy.current || submitted.current) return;
      setDraftValue({ ...currentDraft.current, photoShape: shape });
    },
    setPendingPhoto: (photo: ProfilePhotoUploadInput | null) => {
      if (busy.current || submitted.current) return;
      setDraftValue({ ...currentDraft.current, pendingPhoto: photo });
    },
    setDisplayOption: (option: keyof ProfileDisplayOptions, value: boolean) => {
      if (busy.current || submitted.current) return;
      const currentOptions = cloneDisplayOptions(currentDraft.current.displayOptions);
      setDraftValue({ ...currentDraft.current, displayOptions: { ...currentOptions, [option]: value } });
    },

    // Inline Hero editing & direct avatar upload
    inlineSavingField: visible ? inlineSavingField : null,
    inlineErrors: visible ? inlineErrors : {},
    clearInlineError: (field?: InlineProfileField) => {
      if (!field) setInlineErrors({});
      else setInlineErrors(prev => ({ ...prev, [field]: undefined }));
    },
    saveInlineField,
    uploadAndSavePhotoDirect,

    // Username editing & blocked suffix recovery
    canEditUsername: visible && canEditUsernameOf(data),
    blockedSuffix,
    usernameDialogOpen: visible && usernameDialogOpen,
    usernameDraft: visible ? usernameDraft : "",
    usernameValidationError: visible ? localUsernameValidationMessage(usernameDraft) : null,
    usernameAvailability: visible ? usernameAvailability : { status: "idle" as const, username: "" },
    usernameSaving: visible && usernameSaving,
    usernameError: visible ? usernameError : null,
    usernamePending: visible && usernamePending,
    openUsernameDialog,
    closeUsernameDialog,
    setUsernameDraft,
    retryUsernameCheck,
    saveUsername,

    // Guest preview mode & effective display options
    previewMode: visible && previewMode,
    canPreview,
    enterPreview: () => { if (canPreview && !busy.current && !currentEditing.current) setPreviewMode(true); },
    exitPreview: () => setPreviewMode(false),
    effectiveDisplayOptions,

    // Share & visibility dialog
    shareDialogOpen: visible && shareDialogOpen,
    openShareDialog: () => {
      if (!visibleData?.page || busy.current) return;
      setVisibilityError(null); setVisibilityNotice(null); setShareDialogOpen(true);
    },
    closeShareDialog: () => {
      if (visibilitySaving) return;
      setShareDialogOpen(false); setVisibilityError(null); setVisibilityNotice(null);
    },
    visibility,
    canEditVisibility,
    enterpriseRestricted,
    visibilitySaving: visible && visibilitySaving,
    visibilityError: visible ? visibilityError : null,
    visibilityNotice: visible ? visibilityNotice : null,
    updateVisibility,

    // Activity view selector
    activityView: visible ? activityView : "daily",
    setActivityView,

    // Showcase pins editor
    showcaseEditorOpen: visible && showcaseEditorOpen,
    showcaseLoading: visible && showcaseLoading,
    showcaseSaving: visible && showcaseSaving,
    showcaseError: visible ? showcaseError : null,
    showcaseConflict: visible && showcaseConflict,
    showcasePins: visible ? showcasePins : [],
    showcaseMaxPins: visible ? showcaseMaxPins : 6,
    showcasePageVersion: visible ? showcasePageVersion : null,
    showcaseOptions: visible ? showcaseOptions : emptyShowcaseOptions(),
    showcaseNextCursor: visible ? showcaseNextCursor : emptyShowcaseCursors(),
    showcaseLoadingMore: visible ? showcaseLoadingMore : emptyShowcaseLoadingMore(),
    openShowcaseEditor,
    closeShowcaseEditor,
    reloadShowcaseEditor: () => { void loadShowcaseData(); },
    loadMoreShowcaseOptions,
    saveShowcaseSelection,
  };
}
