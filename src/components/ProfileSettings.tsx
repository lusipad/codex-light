import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  filterVisibleTopPlugins,
  type ProfileDisplayOptions,
  type ProfilePhotoShape,
  type ProfilePhotoUploadInput,
  type ProfilePinItem,
  type ProfilePinKind,
} from "../accountProfile";
import { isTauriRuntime, tauriInvoke } from "../bridge";
import { cancelNavigation, deferNavigation, takeNavigation } from "../navigationContinuation";
import {
  buildProfileActivityGrid,
  formatCompactTokens,
  formatProfileActivityTooltipZh,
  formatProfileDaysZh,
  formatProfileDurationZh,
  formatProfileFastModeZh,
  formatReasoningEffortLabelZh,
  todayLocalIso,
  type ProfileActivityView,
} from "../profileActivity";
import { usePublicProfileSettings } from "../publicProfileSettings";
import { PROFILE_PHOTO_SHAPE_META, ProfileAvatar } from "./ProfileAvatar";
import { ProfilePhotoCropModal } from "./ProfilePhotoCropModal";
import { ProfileShareDialog } from "./ProfileShareDialog";
import { ProfileShowcaseEditor } from "./ProfileShowcaseEditor";
import "./ProfileSettings.css";

export interface ProfileSettingsProps {
  accountIdentity?: string;
  connectionIdentity?: string;
  onNavigationGuardChange?: (guard: ((action: () => void) => boolean) | null) => void;
  fullPage?: boolean;
  onBackToSettings?: () => void;
  onOpenPlugins?: () => void;
  onOpenSites?: () => void;
  onOpenSkills?: () => void;
}

type ShowcaseFilter = "all" | ProfilePinKind;

interface ActivityHoverInfo {
  heading: string;
  value: string;
  column: number;
}

const DISPLAY_OPTION_ITEMS: ReadonlyArray<{ key: keyof ProfileDisplayOptions; label: string }> = [
  { key: "showUsageStatistics", label: "显示使用情况统计信息" },
  { key: "showActivityGraph", label: "显示活动图表" },
  { key: "showTopPlugins", label: "显示最常用的插件" },
  { key: "showInsights", label: "显示使用情况分析" },
];

const ACTIVITY_VIEW_TABS: ReadonlyArray<{ id: ProfileActivityView; label: string }> = [
  { id: "daily", label: "每天" },
  { id: "weekly", label: "每周" },
  { id: "cumulative", label: "累计总量" },
];

function remoteUrl(value: string | null | undefined): string | null {
  try {
    const url = new URL(value || "");
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function displayHost(value: string | null | undefined): string | null {
  try {
    const url = new URL(value || "");
    return `${url.host}${url.pathname === "/" ? "" : url.pathname}`;
  } catch {
    return null;
  }
}

/** Official `972521#uteA` (pencil-light-16) 16x16 vector. */
function EditPencilIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M9.41506 2.54535C10.5566 1.516 12.2884 1.57105 13.3399 2.64105C14.4597 3.72222 14.4959 5.5405 13.3467 6.68988L7.75588 12.2797C7.18583 12.8809 6.45561 13.2881 5.6924 13.4653H5.69045L2.59767 14.1762L2.5967 14.1743C2.4644 14.2058 2.19674 14.2328 1.98342 14.02C1.76937 13.8062 1.79632 13.5371 1.82814 13.4047L2.5381 10.3188C2.71723 9.5224 3.12639 8.8269 3.68752 8.26703L9.30568 2.64887L9.41506 2.54535ZM4.4297 9.01019C3.99658 9.44234 3.69398 9.96492 3.56252 10.5512L3.56154 10.5541L2.99513 13.0063L5.45607 12.4418C6.02206 12.3102 6.56957 12.0068 6.99513 11.558L7.00392 11.5483L11.5254 7.02582L8.96877 4.46918L4.4297 9.01019ZM12.5986 3.38422C11.9258 2.69135 10.7787 2.66298 10.0479 3.39203L10.0469 3.39105L9.71193 3.72602L12.2686 6.28266L12.6045 5.94769C13.3406 5.21146 13.3067 4.06829 12.6113 3.39691L12.5986 3.38422Z"
        fillRule="evenodd"
        clipRule="evenodd"
        fill="currentColor"
      />
    </svg>
  );
}

/** Official `972521#NZDB` (person-circle-light-16) 16x16 vector. */
function PersonCircleIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8 4.1416C9.39452 4.1416 10.5254 5.27247 10.5254 6.66699C10.5251 8.06129 9.39436 9.19238 8 9.19238C6.60564 9.19238 5.47487 8.06129 5.47461 6.66699C5.47461 5.27247 6.60548 4.1416 8 4.1416ZM8 5.19238C7.18538 5.19238 6.52539 5.85237 6.52539 6.66699C6.52565 7.48139 7.18554 8.1416 8 8.1416C8.81446 8.1416 9.47435 7.48139 9.47461 6.66699C9.47461 5.85237 8.81462 5.19238 8 5.19238Z"
        fill="currentColor"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8 1.47461C11.6037 1.47461 14.5254 4.39634 14.5254 8C14.5254 11.6037 11.6037 14.5254 8 14.5254C4.39634 14.5254 1.47461 11.6037 1.47461 8C1.47461 4.39634 4.39634 1.47461 8 1.47461ZM8 11.1924C6.82222 11.1925 5.78204 11.7791 5.15332 12.6768C5.98281 13.1827 6.95721 13.4746 8 13.4746C9.04297 13.4746 10.0171 13.1819 10.8467 12.6758C10.2178 11.7786 9.17734 11.1925 8 11.1924ZM8 2.52539C4.97624 2.52539 2.52539 4.97624 2.52539 8C2.52539 9.60307 3.21462 11.0447 4.3125 12.0459C5.13249 10.8944 6.47756 10.1417 8 10.1416C9.52227 10.1417 10.8667 10.8946 11.6865 12.0459C12.7847 11.0447 13.4746 9.60333 13.4746 8C13.4746 4.97624 11.0238 2.52539 8 2.52539Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Official `972521#uri8` (spinner-quarter-graded-light-16) 16x16 vector. */
function SpinnerIcon() {
  return (
    <svg className="public-profile-spinner" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        opacity="0.2"
        d="M13.04 8.00891C13.0398 5.23041 10.7873 2.97766 8.00879 2.97766C5.23044 2.9779 2.97778 5.23056 2.97754 8.00891C2.97754 10.7875 5.23029 13.0399 8.00879 13.0402C10.7875 13.0402 13.04 10.7876 13.04 8.00891ZM14.3242 8.00891C14.3242 11.4968 11.4966 14.3243 8.00879 14.3243C4.52115 14.3241 1.69434 11.4966 1.69434 8.00891C1.69458 4.52142 4.5213 1.6947 8.00879 1.69446C11.4965 1.69446 14.324 4.52127 14.3242 8.00891Z"
        fill="#8F8F8F"
      />
      <path
        d="M13.0403 8.00891C13.0401 5.23041 10.7877 2.97766 8.00909 2.97766C7.65452 2.97766 7.36749 2.69063 7.36749 2.33606C7.36749 1.98149 7.65452 1.69446 8.00909 1.69446C11.4968 1.69446 14.3243 4.52127 14.3245 8.00891C14.3245 8.36348 14.0365 8.65149 13.6819 8.65149C13.3276 8.65125 13.0403 8.36333 13.0403 8.00891Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Official `972521#tUzc` (exclamation-mark-triangle-light-16) 16x16 vector. */
function WarningTriangleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8.08418 10.0542C8.49587 10.0964 8.81746 10.4439 8.81758 10.8667C8.81758 11.3179 8.45132 11.6838 8.0002 11.6841C7.57726 11.684 7.22966 11.3626 7.1877 10.9507L7.18281 10.8667L7.1877 10.7837C7.22943 10.3716 7.57709 10.0494 8.0002 10.0493L8.08418 10.0542Z"
        fill="currentColor"
      />
      <path
        d="M8.0002 5.80713C8.29003 5.80726 8.52559 6.04265 8.52559 6.33252V8.49951C8.52515 8.78901 8.28976 9.0238 8.0002 9.02393C7.71052 9.02393 7.47524 8.78909 7.47481 8.49951V6.33252C7.47481 6.04257 7.71025 5.80713 8.0002 5.80713Z"
        fill="currentColor"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M6.41426 2.92041C7.13894 1.73491 8.86056 1.73481 9.58516 2.92041L14.5412 11.0298C15.2977 12.2681 14.4064 13.8579 12.9553 13.8579H3.04316C1.59251 13.8574 0.702069 12.2678 1.4582 11.0298L6.41426 2.92041ZM8.68965 3.46826C8.37446 2.95249 7.62496 2.95249 7.30977 3.46826L2.35371 11.5776C2.0252 12.116 2.4125 12.8066 3.04316 12.8071H12.9553C13.5864 12.8071 13.9736 12.1162 13.6447 11.5776L8.68965 3.46826Z"
        fill="currentColor"
      />
    </svg>
  );
}

function LockBadgeIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M5 7V5.25C5 3.45507 6.34315 2 8 2C9.65685 2 11 3.45507 11 5.25V7H11.75C12.4404 7 13 7.55964 13 8.25V12.75C13 13.4404 12.4404 14 11.75 14H4.25C3.55964 14 3 13.4404 3 12.75V8.25C3 7.55964 3.55964 7 4.25 7H5ZM6.25 5.25V7H9.75V5.25C9.75 4.14543 8.9665 3.25 8 3.25C7.0335 3.25 6.25 4.14543 6.25 5.25Z"
        fill="currentColor"
      />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M1.75 8C3 5.25 5.25 3.75 8 3.75C10.75 3.75 13 5.25 14.25 8C13 10.75 10.75 12.25 8 12.25C5.25 12.25 3 10.75 1.75 8Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.25" />
    </svg>
  );
}

function ShareArrowIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 2.5V10M8 2.5L5.25 5.25M8 2.5L10.75 5.25M3.5 9.5V12C3.5 12.8284 4.17157 13.5 5 13.5H11C11.8284 13.5 12.5 12.8284 12.5 12V9.5"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BackArrowIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M9.75 3.75L5.5 8L9.75 12.25"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ShapeCheckBadgeIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="7" fill="var(--settings-switch-checked, var(--accent-blue, #0285ff))" />
      <path d="M5 8.2L7 10.2L11 5.8" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ShowcaseEmptyArtworkIcon() {
  return (
    <svg width="80" height="50" viewBox="0 0 80 50" fill="none" aria-hidden="true">
      <rect x="4" y="6" width="44" height="34" rx="8" fill="var(--profile-illustration-surface)" stroke="var(--profile-illustration-border)" />
      <rect x="32" y="10" width="44" height="34" rx="8" fill="var(--profile-illustration-surface)" stroke="var(--profile-illustration-border)" />
      <rect x="12" y="14" width="16" height="5" rx="2.5" fill="var(--profile-illustration-placeholder)" />
      <rect x="12" y="23" width="14" height="4" rx="2" fill="var(--profile-illustration-placeholder)" />
      <path d="M58.6667 31.8485C58.6667 32.8526 57.8526 33.6667 56.8485 33.6667H53.8182C52.814 33.6667 52 32.8526 52 31.8485V27H56.8485C57.8526 27 58.6667 27.814 58.6667 28.8182V31.8485Z" fill="var(--accent-blue, #0285ff)" />
      <path d="M57.3333 20.3359C58.0697 20.3359 58.6667 20.9329 58.6667 21.6693V23.6693C58.6667 24.4057 58.0697 25.0026 57.3333 25.0026H55.3333C54.597 25.0026 54 24.4057 54 23.6693V21.6693C54 20.9329 54.597 20.3359 55.3333 20.3359H57.3333Z" fill="var(--accent-blue, #0285ff)" fillOpacity="0.72" />
      <path d="M48.6667 29C49.4031 29 50 29.597 50 30.3333V32.3333C50 33.0697 49.4031 33.6667 48.6667 33.6667H46.6667C45.9303 33.6667 45.3334 33.0697 45.3334 32.3333V30.3333C45.3334 29.597 45.9303 29 46.6667 29H48.6667Z" fill="var(--accent-blue, #0285ff)" fillOpacity="0.72" />
      <path d="M52 27.0026H47.1516C46.1474 27.0026 45.3334 26.1886 45.3334 25.1844V22.1541C45.3334 21.15 46.1474 20.3359 47.1516 20.3359H50.1819C51.186 20.3359 52 21.15 52 22.1541V27.0026Z" fill="var(--accent-blue, #0285ff)" />
    </svg>
  );
}

function SkillBadgeIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="6" height="6" rx="1.8" fill="currentColor" opacity="0.88" />
      <rect x="11" y="3" width="6" height="6" rx="1.8" fill="currentColor" opacity="0.52" />
      <rect x="3" y="11" width="6" height="6" rx="1.8" fill="currentColor" opacity="0.52" />
      <rect x="11" y="11" width="6" height="6" rx="1.8" fill="currentColor" opacity="0.88" />
    </svg>
  );
}

export function ProfileSettings({
  accountIdentity,
  connectionIdentity,
  onNavigationGuardChange,
  fullPage = false,
  onBackToSettings,
  onOpenPlugins,
  onOpenSites,
  onOpenSkills,
}: ProfileSettingsProps = {}) {
  const state = usePublicProfileSettings({ accountIdentity, connectionIdentity });
  const [confirmation, setConfirmation] = useState<"discard" | "reload" | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  // Inline hero editing state
  const [inlineField, setInlineField] = useState<"displayName" | "bio" | null>(null);
  const [inlineDraft, setInlineDraft] = useState("");
  const inlineInputRef = useRef<HTMLInputElement>(null);
  const inlineBioRef = useRef<HTMLTextAreaElement>(null);

  // Photo crop flow state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [cropMode, setCropMode] = useState<"direct" | "draft">("draft");
  const [pendingPhotoPreview, setPendingPhotoPreview] = useState<string | null>(null);

  // Showcase & preview modals
  const [showcaseFilter, setShowcaseFilter] = useState<ShowcaseFilter>("all");
  const [showcaseExpanded, setShowcaseExpanded] = useState(false);
  const [previewSite, setPreviewSite] = useState<ProfilePinItem | null>(null);
  const [previewSkill, setPreviewSkill] = useState<ProfilePinItem | null>(null);
  const [siteLinkCopied, setSiteLinkCopied] = useState(false);
  const [activityHover, setActivityHover] = useState<ActivityHoverInfo | null>(null);

  const discardDialog = useRef<HTMLDialogElement>(null);
  const usernameDialog = useRef<HTMLDialogElement>(null);
  const sitePreviewDialog = useRef<HTMLDialogElement>(null);
  const skillPreviewDialog = useRef<HTMLDialogElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const previewButton = useRef<HTMLButtonElement>(null);
  const usernameButton = useRef<HTMLButtonElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const usernameInput = useRef<HTMLInputElement>(null);
  const keepEditingButton = useRef<HTMLButtonElement>(null);
  const pendingAction = useRef<(() => void) | null>(null);
  const epoch = useRef(0);

  const editorContext = JSON.stringify([
    accountIdentity,
    connectionIdentity,
    state.data?.identity?.accountId,
    state.data?.identity?.userId,
  ]);
  const previousEditor = useRef({ editing: false, context: editorContext });
  const previousUsernameOpen = useRef(false);
  const previousPreview = useRef(false);
  const latest = useRef(state);
  latest.current = state;

  const restoreFocus = (toEditor = false) => {
    const version = epoch.current;
    requestAnimationFrame(() => {
      if (version === epoch.current) (toEditor ? nameInput.current : editButton.current)?.focus();
    });
  };

  const guard = (action: () => void) => {
    if (!latest.current.canNavigate()) return false;
    if (!latest.current.isDirty()) return true;
    deferNavigation(pendingAction, action);
    setConfirmation("discard");
    return false;
  };

  useEffect(() => {
    epoch.current++;
    setConfirmation(null);
    setLinkError(null);
    setInlineField(null);
    setInlineDraft("");
    setCropFile(null);
    setPendingPhotoPreview(null);
    setShowcaseFilter("all");
    setShowcaseExpanded(false);
    setPreviewSite(null);
    setPreviewSkill(null);
    setActivityHover(null);
    cancelNavigation(pendingAction);
    return () => {
      epoch.current++;
      cancelNavigation(pendingAction);
    };
  }, [editorContext]);

  useEffect(() => {
    onNavigationGuardChange?.(guard);
    return () => onNavigationGuardChange?.(null);
  }, [accountIdentity, connectionIdentity, onNavigationGuardChange]);

  useEffect(() => {
    if (state.editing) {
      setInlineField(null);
      nameInput.current?.focus();
    } else {
      setPendingPhotoPreview(null);
      if (previousEditor.current.editing && previousEditor.current.context === editorContext) {
        restoreFocus();
      }
    }
    previousEditor.current = { editing: state.editing, context: editorContext };
  }, [state.editing, editorContext]);

  useEffect(() => {
    if (!state.draft.pendingPhoto && pendingPhotoPreview) {
      setPendingPhotoPreview(null);
    }
  }, [state.draft.pendingPhoto, pendingPhotoPreview]);

  useEffect(() => {
    if (confirmation) {
      if (!discardDialog.current?.open) discardDialog.current?.showModal();
      keepEditingButton.current?.focus();
    } else {
      discardDialog.current?.close();
    }
    return () => {
      discardDialog.current?.close();
    };
  }, [confirmation]);

  useEffect(() => {
    if (state.usernameDialogOpen) {
      if (!usernameDialog.current?.open) usernameDialog.current?.showModal();
      usernameInput.current?.focus();
    } else {
      usernameDialog.current?.close();
      if (previousUsernameOpen.current) {
        const version = epoch.current;
        requestAnimationFrame(() => {
          if (version === epoch.current) usernameButton.current?.focus();
        });
      }
    }
    previousUsernameOpen.current = state.usernameDialogOpen;
    return () => {
      usernameDialog.current?.close();
    };
  }, [state.usernameDialogOpen]);

  useEffect(() => {
    if (previewSite) {
      setSiteLinkCopied(false);
      if (!sitePreviewDialog.current?.open) sitePreviewDialog.current?.showModal();
    } else {
      sitePreviewDialog.current?.close();
    }
    return () => {
      sitePreviewDialog.current?.close();
    };
  }, [previewSite]);

  useEffect(() => {
    if (previewSkill) {
      if (!skillPreviewDialog.current?.open) skillPreviewDialog.current?.showModal();
    } else {
      skillPreviewDialog.current?.close();
    }
    return () => {
      skillPreviewDialog.current?.close();
    };
  }, [previewSkill]);

  useEffect(() => {
    if (previousPreview.current && !state.previewMode) {
      const version = epoch.current;
      requestAnimationFrame(() => {
        if (version === epoch.current) previewButton.current?.focus();
      });
    }
    previousPreview.current = state.previewMode;
  }, [state.previewMode]);

  useEffect(() => {
    if (inlineField === "displayName") {
      inlineInputRef.current?.focus();
    } else if (inlineField === "bio") {
      inlineBioRef.current?.focus();
    }
  }, [inlineField]);

  // Escape exits visitor preview mode or closes right-side Edit Pane when no modal is open.
  useEffect(() => {
    if (!state.previewMode && !state.editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (event.isComposing || event.keyCode === 229) return;
      if (confirmation || cropFile || state.shareDialogOpen || state.showcaseEditorOpen || state.usernameDialogOpen || previewSite || previewSkill) {
        return;
      }
      if (state.previewMode) {
        event.preventDefault();
        state.exitPreview();
        return;
      }
      if (state.editing) {
        event.preventDefault();
        if (guard(() => { state.discard(); restoreFocus(); })) {
          state.discard();
          restoreFocus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    state.previewMode,
    state.editing,
    confirmation,
    cropFile,
    state.shareDialogOpen,
    state.showcaseEditorOpen,
    state.usernameDialogOpen,
    previewSite,
    previewSkill,
  ]);

  useEffect(() => {
    if (!state.dirty && !state.saving) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [state.dirty, state.saving]);

  const openExternalUrl = (href: string) => {
    const safe = remoteUrl(href);
    if (!safe) return;
    if (isTauriRuntime()) {
      const version = epoch.current;
      setLinkError(null);
      void tauriInvoke("review_link_open", { url: safe }).catch(cause => {
        if (version === epoch.current) setLinkError(`无法打开链接：${String(cause)}`);
      });
      return;
    }
    if (typeof window !== "undefined" && typeof window.open === "function") {
      window.open(safe, "_blank", "noopener,noreferrer");
    }
  };

  const handleRequestEditClose = () => {
    if (guard(() => { state.discard(); restoreFocus(); })) {
      state.discard();
      restoreFocus();
    }
  };

  const handleBackToSettings = () => {
    if (!onBackToSettings) return;
    if (guard(onBackToSettings)) {
      onBackToSettings();
    }
  };

  const triggerPhotoPicker = (mode: "direct" | "draft") => {
    if (!state.canEdit || state.saving || state.pending || state.inlineSavingField === "photo") return;
    setCropMode(mode);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handlePhotoFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    if (selected) setCropFile(selected);
  };

  const handlePhotoCropConfirm = async (upload: ProfilePhotoUploadInput, previewUrl: string) => {
    setCropFile(null);
    if (cropMode === "draft" && state.editing) {
      state.setPendingPhoto(upload);
      setPendingPhotoPreview(previewUrl);
      return;
    }
    await state.uploadAndSavePhotoDirect(upload);
  };

  const beginInlineEdit = (field: "displayName" | "bio") => {
    if (!state.canEdit || state.previewMode || state.editing || state.saving || state.pending || state.inlineSavingField) {
      return;
    }
    state.clearInlineError(field);
    setInlineField(field);
    setInlineDraft((state.profile?.[field] ?? "").trim());
  };

  const commitInlineEdit = async (field: "displayName" | "bio") => {
    const value = inlineDraft;
    setInlineField(null);
    await state.saveInlineField(field, value);
  };

  const cancelInlineEdit = () => {
    setInlineField(null);
    setInlineDraft("");
  };

  const reload = () => {
    if (state.isDirty() && !state.pending) setConfirmation("reload");
    else void state.reload();
  };

  const profile = state.profile;
  const page = state.page;
  const account = state.data?.account.account;
  const url = remoteUrl(profile?.profileUrl);
  const readErrors = state.data ? [state.data.errors.profile, state.data.errors.page].filter(Boolean) : [];
  const invalid = !state.draft.displayName.trim() || state.draft.displayName.length > 64 || state.draft.bio.length > 140;

  const activePhotoShape: ProfilePhotoShape = state.editing
    ? (state.draft.photoShape ?? profile?.photoShape ?? "circle")
    : (profile?.photoShape ?? "circle");
  const activePictureUrl = state.editing && pendingPhotoPreview
    ? pendingPhotoPreview
    : remoteUrl(profile?.pictureUrl);
  const activeDisplayName = state.editing
    ? state.draft.displayName
    : (profile?.displayName ?? "");
  const activeBio = state.editing
    ? state.draft.bio
    : (profile?.bio ?? "");

  const effectiveDisplay = state.effectiveDisplayOptions;
  const enforceDisplay = state.previewMode || state.editing;
  const showUsageStats = enforceDisplay ? effectiveDisplay.showUsageStatistics : true;
  const showActivityGraph = (page?.workspaceActivityEnabled !== false)
    && (enforceDisplay ? effectiveDisplay.showActivityGraph : true);
  const showTopPlugins = enforceDisplay ? effectiveDisplay.showTopPlugins : true;
  const showInsights = enforceDisplay ? effectiveDisplay.showInsights : true;

  const todayIso = useMemo(() => todayLocalIso(), []);
  const activityGrid = useMemo(
    () => buildProfileActivityGrid({ activity: page?.activity, todayIso, view: state.activityView }),
    [page?.activity, todayIso, state.activityView],
  );

  const allPins = page?.pins?.items ?? [];
  const filteredPins = useMemo(
    () => (showcaseFilter === "all" ? allPins : allPins.filter(item => item.kind === showcaseFilter)),
    [allPins, showcaseFilter],
  );
  const visiblePins = showcaseExpanded ? filteredPins : filteredPins.slice(0, 6);
  const topPlugins = useMemo(
    () => filterVisibleTopPlugins(page?.insights?.invocations),
    [page?.insights?.invocations],
  );

  const visibility = state.visibility;
  const isPrivate = visibility?.value === "private";
  const isWorkspaceProfile = Boolean(page?.workspaceId || visibility?.value === "workspace");
  const draftDisplayOptions = state.draft.displayOptions ?? effectiveDisplay;

  const canSubmitUsername = Boolean(
    !state.usernameSaving
    && !state.usernamePending
    && !state.usernameValidationError
    && state.usernameAvailability.status === "available",
  );

  const nonChatGptStatus = account?.type === "apiKey"
    ? { title: "当前使用 API Key", description: "公开个人资料仅适用于 ChatGPT 账户。" }
    : account?.type === "amazonBedrock"
      ? { title: "当前使用 Amazon Bedrock", description: "公开个人资料仅适用于 ChatGPT 账户。" }
      : account
        ? { title: "当前账户不支持个人资料", description: "当前登录方式未提供公开个人资料页。" }
        : { title: "未登录", description: "使用 ChatGPT 账户登录后可查看并编辑个人资料。" };

  const statItems = useMemo(() => {
    const stats = page?.stats;
    if (!stats) return [];
    const items: Array<{ key: string; label: string; value: string }> = [
      { key: "lifetime", label: "累计 Token 数", value: formatCompactTokens(stats.totalTextTokens) },
      { key: "peak", label: "Token 使用峰值", value: formatCompactTokens(stats.peakTokens) },
    ];
    if (stats.longestTaskDurationMs !== null) {
      items.push({
        key: "longestTask",
        label: "最长任务用时",
        value: formatProfileDurationZh(stats.longestTaskDurationMs),
      });
    }
    items.push(
      { key: "longestStreak", label: "最长连续天数", value: formatProfileDaysZh(stats.longestStreakDays) },
      { key: "currentStreak", label: "当前连续天数", value: formatProfileDaysZh(stats.currentStreakDays) },
    );
    return items;
  }, [page?.stats]);

  const reasoningEffortValue = useMemo(() => {
    const insights = page?.insights;
    if (!insights?.reasoningEffort) return "未使用";
    const label = formatReasoningEffortLabelZh(insights.reasoningEffort);
    if (insights.reasoningEffortPercent !== null && Number.isFinite(insights.reasoningEffortPercent)) {
      return `${label} · ${Math.round(insights.reasoningEffortPercent)}%`;
    }
    return label;
  }, [page?.insights]);

  const copySitePreviewLink = async () => {
    if (!previewSite?.openUrl) return;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(previewSite.openUrl);
        setSiteLinkCopied(true);
      } catch {
        setSiteLinkCopied(false);
      }
    }
  };

  return (
    <div
      className={`${fullPage ? "public-profile-fullpage" : "settings-scroll-container"} public-profile-settings ${fullPage ? "is-full-page" : ""} ${state.editing ? "is-editing" : ""} ${state.previewMode ? "is-preview" : ""}`}
      data-profile-mode={state.previewMode ? "preview" : state.editing ? "edit" : "view"}
      aria-busy={state.loading || state.saving}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="profile-hidden-file-input"
        aria-hidden="true"
        tabIndex={-1}
        onChange={handlePhotoFileChange}
      />

      <div className="public-profile-layout">
        <div className="public-profile-main" data-profile-scroll="true">
          <div className="public-profile-content-column">
            {state.loading && !state.data && (
              <div role="status" className="public-profile-status-row">
                <SpinnerIcon />
                <span>正在加载个人资料…</span>
              </div>
            )}

            {(state.error || readErrors.length > 0) && (
              <div role="alert" className="error-banner public-profile-banner">
                <WarningTriangleIcon />
                <span className="public-profile-banner-text">{state.error || readErrors.join("；")}</span>
                <button type="button" className="secondary-btn" disabled={state.saving} onClick={reload}>
                  重试
                </button>
              </div>
            )}

            {linkError && (
              <div role="alert" className="error-banner public-profile-banner">
                <WarningTriangleIcon />
                <span className="public-profile-banner-text">{linkError}</span>
              </div>
            )}

            {state.pending && (
              <div role="status" className="public-profile-status-banner">
                <SpinnerIcon />
                <span className="public-profile-banner-text">已提交，等待个人资料同步。</span>
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={state.loading || state.saving}
                  onClick={() => void state.reload()}
                >
                  重新读取
                </button>
              </div>
            )}

            {state.data && account?.type !== "chatgpt" && (
              <section className="public-profile-empty-card">
                <div className="public-profile-empty-icon">
                  <PersonCircleIcon size={28} />
                </div>
                <div className="public-profile-empty-copy">
                  <h2>{nonChatGptStatus.title}</h2>
                  <p>{nonChatGptStatus.description}</p>
                </div>
                <div className="public-profile-empty-actions">
                  <button
                    type="button"
                    className="secondary-btn"
                    disabled
                    title="使用 ChatGPT 账户登录后可编辑个人资料"
                  >
                    编辑个人资料
                  </button>
                </div>
              </section>
            )}

            {state.data && account?.type === "chatgpt" && profile && (
              <div className="public-profile-surface">
                <header className="public-profile-topbar">
                  <div className="public-profile-topbar-left">
                    {fullPage && onBackToSettings && !state.previewMode && (
                      <button
                        type="button"
                        className="secondary-btn public-profile-back-btn"
                        aria-label="返回设置"
                        disabled={state.saving}
                        onClick={handleBackToSettings}
                      >
                        <BackArrowIcon />
                        <span>返回设置</span>
                      </button>
                    )}
                    {state.previewMode && (
                      <span role="status" className="public-profile-preview-banner">
                        <EyeIcon />
                        <span>
                          {isWorkspaceProfile
                            ? "正在从工作空间成员的视角查看"
                            : "正在以普通访客身份预览"}
                        </span>
                      </span>
                    )}
                  </div>

                  <div className="public-profile-toolbar">
                    {state.previewMode ? (
                      <button
                        type="button"
                        className="primary-btn public-profile-exit-preview-btn"
                        onClick={state.exitPreview}
                      >
                        关闭预览
                      </button>
                    ) : (
                      <>
                        {isPrivate && (
                          <span className="public-profile-private-badge" title="仅对你可见">
                            <LockBadgeIcon />
                            <span>私有</span>
                          </span>
                        )}
                        {state.canPreview && (
                          <button
                            ref={previewButton}
                            type="button"
                            className="secondary-btn public-profile-preview-btn"
                            disabled={state.editing || state.saving}
                            onClick={state.enterPreview}
                          >
                            <EyeIcon />
                            <span>预览</span>
                          </button>
                        )}
                        {page && (
                          <button
                            type="button"
                            className="secondary-btn public-profile-share-btn"
                            disabled={state.saving}
                            onClick={state.openShareDialog}
                          >
                            <ShareArrowIcon />
                            <span>分享</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="secondary-btn public-profile-edit-btn"
                          ref={editButton}
                          aria-label="编辑个人资料"
                          aria-expanded={state.editing}
                          disabled={!state.canEdit || state.saving || state.pending}
                          onClick={state.editing ? handleRequestEditClose : state.openEditor}
                        >
                          <EditPencilIcon />
                          <span>编辑</span>
                        </button>
                        <button
                          type="button"
                          className="secondary-btn public-profile-refresh"
                          disabled={state.saving || state.loading}
                          onClick={reload}
                        >
                          重新读取
                        </button>
                      </>
                    )}
                  </div>
                </header>

                {state.blockedSuffix && !state.previewMode && (
                  <section className="public-profile-blocked-card" role="alert">
                    <div className="public-profile-blocked-copy">
                      <h3>更新用户名</h3>
                      <p>
                        你的用户名不能以“{state.blockedSuffix}”结尾。请修改后再继续前往个人资料。
                      </p>
                    </div>
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={state.openUsernameDialog}
                    >
                      保存并继续
                    </button>
                  </section>
                )}

                <section className="public-profile-hero" aria-label="个人资料概览">
                  <div className="public-profile-avatar-wrap">
                    <ProfileAvatar
                      src={activePictureUrl}
                      displayName={activeDisplayName}
                      username={profile.username}
                      shape={activePhotoShape}
                      size={112}
                      alt="个人资料头像"
                      overlay={
                        state.canEdit && !state.previewMode ? (
                          <button
                            type="button"
                            className="public-profile-avatar-edit-btn"
                            aria-label="更改个人资料图片"
                            disabled={state.saving || state.pending || state.inlineSavingField === "photo"}
                            onClick={() => triggerPhotoPicker(state.editing ? "draft" : "direct")}
                          >
                            <EditPencilIcon />
                          </button>
                        ) : undefined
                      }
                    />
                  </div>
                  {state.inlineSavingField === "photo" && (
                    <p role="status" className="public-profile-inline-status">
                      正在保存…
                    </p>
                  )}
                  {state.inlineErrors.photo && (
                    <p role="alert" className="public-profile-field-error">
                      {state.inlineErrors.photo}
                    </p>
                  )}

                  {inlineField === "displayName" ? (
                    <div className="public-profile-inline-field">
                      <input
                        ref={inlineInputRef}
                        type="text"
                        className="public-profile-inline-input public-profile-inline-name-input"
                        aria-label="编辑显示名称"
                        maxLength={64}
                        value={inlineDraft}
                        onChange={event => setInlineDraft(event.target.value)}
                        onBlur={() => void commitInlineEdit("displayName")}
                        onKeyDown={event => {
                          if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void commitInlineEdit("displayName");
                          } else if (event.key === "Escape") {
                            event.preventDefault();
                            cancelInlineEdit();
                          }
                        }}
                      />
                    </div>
                  ) : state.canEdit && !state.previewMode && !state.editing ? (
                    <h2 className="public-profile-display-name">
                      <button
                        type="button"
                        className="public-profile-inline-trigger public-profile-name-trigger"
                        aria-label="编辑显示名称"
                        disabled={state.saving || state.pending || Boolean(state.inlineSavingField)}
                        onClick={() => beginInlineEdit("displayName")}
                      >
                        {activeDisplayName || "ChatGPT 用户"}
                      </button>
                    </h2>
                  ) : (
                    <h2 className="public-profile-display-name">{activeDisplayName || "ChatGPT 用户"}</h2>
                  )}
                  {state.inlineSavingField === "displayName" && (
                    <p role="status" className="public-profile-inline-status">
                      正在保存…
                    </p>
                  )}
                  {state.inlineErrors.displayName && (
                    <p role="alert" className="public-profile-field-error">
                      {state.inlineErrors.displayName}
                    </p>
                  )}

                  {(state.canEditUsername || state.blockedSuffix) && !state.previewMode ? (
                    <button
                      ref={usernameButton}
                      type="button"
                      className="public-profile-username-btn"
                      aria-label="编辑用户名"
                      disabled={state.saving || state.pending}
                      onClick={state.openUsernameDialog}
                    >
                      {profile.username ? `@${profile.username}` : "设置用户名"}
                    </button>
                  ) : (
                    profile.username && <p className="public-profile-username">@{profile.username}</p>
                  )}

                  {inlineField === "bio" ? (
                    <div className="public-profile-inline-field public-profile-inline-bio-field">
                      <textarea
                        ref={inlineBioRef}
                        className="public-profile-inline-input public-profile-inline-bio-input"
                        aria-label="编辑简介"
                        maxLength={140}
                        rows={2}
                        placeholder="关于你的简短介绍"
                        value={inlineDraft}
                        onChange={event => setInlineDraft(event.target.value.replace(/\r\n|[\r\n\u2028\u2029]/g, " "))}
                        onBlur={() => void commitInlineEdit("bio")}
                        onKeyDown={event => {
                          if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void commitInlineEdit("bio");
                          } else if (event.key === "Escape") {
                            event.preventDefault();
                            cancelInlineEdit();
                          }
                        }}
                      />
                      {inlineDraft.length >= 112 && (
                        <span className="public-profile-inline-counter">{inlineDraft.length}/140 个字符</span>
                      )}
                    </div>
                  ) : state.canEdit && !state.previewMode && !state.editing ? (
                    <button
                      type="button"
                      className={`public-profile-inline-trigger public-profile-bio-trigger ${activeBio ? "" : "is-placeholder"}`}
                      aria-label="编辑简介"
                      disabled={state.saving || state.pending || Boolean(state.inlineSavingField)}
                      onClick={() => beginInlineEdit("bio")}
                    >
                      {activeBio || "添加简短介绍"}
                    </button>
                  ) : (
                    activeBio && <p className="public-profile-bio">{activeBio}</p>
                  )}
                  {state.inlineSavingField === "bio" && (
                    <p role="status" className="public-profile-inline-status">
                      正在保存…
                    </p>
                  )}
                  {state.inlineErrors.bio && (
                    <p role="alert" className="public-profile-field-error">
                      {state.inlineErrors.bio}
                    </p>
                  )}

                  {url && (
                    <a
                      className="public-profile-link"
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={event => {
                        if (!isTauriRuntime()) return;
                        event.preventDefault();
                        openExternalUrl(url);
                      }}
                    >
                      查看个人资料
                    </a>
                  )}
                </section>

                {page && !state.canEdit && !state.previewMode && (
                  <p role="status" className="public-profile-readonly-note">
                    当前个人资料不可编辑。
                  </p>
                )}

                {page && showUsageStats && (
                  <section
                    className="public-profile-stats-section"
                    aria-label="使用情况统计信息"
                    data-hidden-from-visitors={!effectiveDisplay.showUsageStatistics ? "true" : undefined}
                  >
                    {!enforceDisplay && !effectiveDisplay.showUsageStatistics && (
                      <div className="public-profile-section-visibility-hint">使用情况统计信息 · 对他人隐藏</div>
                    )}
                    {page.hasStatsError ? (
                      <div role="status" className="public-profile-stats-fallback">
                        个人资料统计信息不可用
                      </div>
                    ) : statItems.length > 0 ? (
                      <div className="public-profile-stats-bar">
                        {statItems.map(item => (
                          <div key={item.key} className="public-profile-stat-item">
                            <span className="public-profile-stat-value">{item.value}</span>
                            <span className="public-profile-stat-label">{item.label}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div role="status" className="public-profile-stats-fallback">
                        个人资料统计信息不可用
                      </div>
                    )}
                  </section>
                )}

                {page && (
                  <section className="public-profile-section public-profile-showcase-section" aria-labelledby="profile-showcase-heading">
                    <div className="public-profile-section-header">
                      <h3 id="profile-showcase-heading" className="public-profile-section-title">
                        精选作品
                      </h3>
                      <div className="public-profile-section-actions">
                        {allPins.length > 0 && (
                          <div className="profile-segmented-pills" role="group" aria-label="筛选精选作品">
                            {(
                              [
                                { id: "all", label: "全部" },
                                { id: "site", label: "网站" },
                                { id: "skill", label: "技能" },
                              ] as const
                            ).map(tab => (
                              <button
                                key={tab.id}
                                type="button"
                                className={`profile-segmented-pill ${showcaseFilter === tab.id ? "is-active" : ""}`}
                                aria-pressed={showcaseFilter === tab.id}
                                onClick={() => {
                                  setShowcaseFilter(tab.id);
                                  setShowcaseExpanded(false);
                                }}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>
                        )}
                        {state.canEdit && !state.previewMode && (
                          <button
                            type="button"
                            className="secondary-btn public-profile-section-edit-btn"
                            aria-label="编辑展示内容"
                            disabled={state.saving}
                            onClick={state.openShowcaseEditor}
                          >
                            编辑展示内容
                          </button>
                        )}
                      </div>
                    </div>

                    {visiblePins.length > 0 ? (
                      <>
                        <div className="public-profile-showcase-grid">
                          {visiblePins.map(pin => (
                            <button
                              key={pin.pinId}
                              type="button"
                              className={`public-profile-showcase-card is-${pin.kind}`}
                              onClick={() => {
                                if (pin.kind === "site") setPreviewSite(pin);
                                else setPreviewSkill(pin);
                              }}
                            >
                              {pin.kind === "site" ? (
                                <>
                                  {pin.thumbnailUrl ? (
                                    <img
                                      src={pin.thumbnailUrl}
                                      alt={`${pin.title} 网站预览`}
                                      referrerPolicy="no-referrer"
                                      className="public-profile-site-thumb"
                                    />
                                  ) : (
                                    <div className="public-profile-site-thumb-fallback" aria-hidden="true">
                                      <ShowcaseEmptyArtworkIcon />
                                    </div>
                                  )}
                                  <div className="public-profile-site-card-overlay">
                                    <span className="public-profile-showcase-card-title">{pin.title}</span>
                                    {displayHost(pin.openUrl) && (
                                      <span className="public-profile-showcase-card-meta">
                                        {displayHost(pin.openUrl)}
                                      </span>
                                    )}
                                  </div>
                                </>
                              ) : (
                                <div className="public-profile-skill-card-body">
                                  <span className="public-profile-skill-icon-box" aria-hidden="true">
                                    <SkillBadgeIcon />
                                  </span>
                                  <span className="public-profile-showcase-card-title">{pin.title}</span>
                                  {pin.description && (
                                    <span className="public-profile-showcase-card-desc">{pin.description}</span>
                                  )}
                                </div>
                              )}
                            </button>
                          ))}
                        </div>
                        {filteredPins.length > 6 && (
                          <div className="public-profile-showcase-more-row">
                            <button
                              type="button"
                              className="secondary-btn"
                              onClick={() => setShowcaseExpanded(prev => !prev)}
                            >
                              {showcaseExpanded ? "收起" : "显示更多"}
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="public-profile-showcase-empty">
                        <ShowcaseEmptyArtworkIcon />
                        <p className="public-profile-showcase-empty-title">
                          {allPins.length === 0
                            ? "在个人资料中展示你的网站和技能"
                            : showcaseFilter === "site"
                              ? "暂无可展示的网站"
                              : "暂无可展示的技能"}
                        </p>
                        {state.canEdit && !state.previewMode && (
                          <div className="public-profile-showcase-empty-actions">
                            <button
                              type="button"
                              className="secondary-btn"
                              disabled={state.saving}
                              onClick={state.openShowcaseEditor}
                            >
                              编辑展示内容
                            </button>
                            {allPins.length === 0 && onOpenSites && (
                              <button type="button" className="secondary-btn" onClick={onOpenSites}>
                                创建站点
                              </button>
                            )}
                            {allPins.length === 0 && onOpenSkills && (
                              <button type="button" className="secondary-btn" onClick={onOpenSkills}>
                                浏览技能
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                )}

                {page && showActivityGraph && (
                  <section
                    className="public-profile-section public-profile-activity-section"
                    aria-labelledby="profile-activity-heading"
                    data-hidden-from-visitors={!effectiveDisplay.showActivityGraph ? "true" : undefined}
                  >
                    <div className="public-profile-section-header">
                      <div className="public-profile-section-title-group">
                        <h3 id="profile-activity-heading" className="public-profile-section-title">
                          Token 活动
                        </h3>
                        {!enforceDisplay && !effectiveDisplay.showActivityGraph && (
                          <span className="public-profile-section-visibility-hint">对他人隐藏</span>
                        )}
                      </div>
                      <div className="profile-segmented-pills" role="group" aria-label="Token 活动视图">
                        {ACTIVITY_VIEW_TABS.map(tab => (
                          <button
                            key={tab.id}
                            type="button"
                            className={`profile-segmented-pill ${state.activityView === tab.id ? "is-active" : ""}`}
                            aria-pressed={state.activityView === tab.id}
                            onClick={() => {
                              state.setActivityView(tab.id);
                              setActivityHover(null);
                            }}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {activityGrid ? (
                      <div
                        className={`public-profile-activity-card is-${activityGrid.view}`}
                        onMouseLeave={() => setActivityHover(null)}
                      >
                        <div className="public-profile-activity-tooltip-row" aria-live="polite">
                          {activityHover ? (
                            <span className="public-profile-activity-tooltip" role="status">
                              <strong>{activityHover.heading}</strong>
                              <span>{activityHover.value}</span>
                            </span>
                          ) : (
                            <span className="public-profile-activity-tooltip-hint">悬停方格查看 Token 用量明细</span>
                          )}
                        </div>
                        <div
                          className="public-profile-activity-grid"
                          data-view={activityGrid.view}
                          data-columns={activityGrid.columnCount}
                          style={{
                            gridTemplateColumns: `repeat(${activityGrid.columnCount}, minmax(0, 1fr))`,
                          }}
                        >
                          {activityGrid.cells.map(cell => {
                            const col = activityGrid.columns[cell.column];
                            const tooltip = formatProfileActivityTooltipZh({
                              view: activityGrid.view,
                              dateIso: activityGrid.view === "daily" ? cell.dateIso : (col?.dateIso ?? cell.dateIso),
                              tokens: activityGrid.view === "daily" ? cell.tokens : (col?.tokens ?? 0),
                              todayIso,
                            });
                            const colHovered = activityGrid.view !== "daily" && activityHover?.column === cell.column;
                            return (
                              <button
                                key={cell.index}
                                type="button"
                                className="public-profile-activity-cell"
                                data-level={cell.future ? "future" : String(cell.level)}
                                data-date={cell.dateIso}
                                data-col-hovered={colHovered ? "true" : undefined}
                                aria-label={tooltip.text.replace("\n", "，")}
                                title={tooltip.text}
                                disabled={cell.future}
                                onMouseEnter={() => {
                                  if (!cell.future) {
                                    setActivityHover({
                                      heading: tooltip.heading,
                                      value: tooltip.value,
                                      column: cell.column,
                                    });
                                  }
                                }}
                                onFocus={() => {
                                  if (!cell.future) {
                                    setActivityHover({
                                      heading: tooltip.heading,
                                      value: tooltip.value,
                                      column: cell.column,
                                    });
                                  }
                                }}
                              />
                            );
                          })}
                        </div>
                        <div className="public-profile-activity-months" aria-hidden="true">
                          {activityGrid.monthLabels.map(month => (
                            <span key={month.iso} className="public-profile-activity-month">
                              {month.label}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p role="status" className="public-profile-section-fallback">
                        Token 用量不可用
                      </p>
                    )}
                  </section>
                )}

                {page && showTopPlugins && (
                  <section
                    className="public-profile-section public-profile-plugins-section"
                    aria-labelledby="profile-plugins-heading"
                    data-hidden-from-visitors={!effectiveDisplay.showTopPlugins ? "true" : undefined}
                  >
                    <div className="public-profile-section-header">
                      <div className="public-profile-section-title-group">
                        <h3 id="profile-plugins-heading" className="public-profile-section-title">
                          热门插件
                        </h3>
                        {!enforceDisplay && !effectiveDisplay.showTopPlugins && (
                          <span className="public-profile-section-visibility-hint">对他人隐藏</span>
                        )}
                      </div>
                    </div>

                    {page.insights === null ? (
                      <p role="status" className="public-profile-section-fallback">
                        插件活动不可用
                      </p>
                    ) : topPlugins.length > 0 ? (
                      <div className="public-profile-plugins-grid">
                        {topPlugins.map(plugin => (
                          <button
                            key={plugin.pluginId}
                            type="button"
                            className="public-profile-plugin-tile"
                            title={plugin.pluginName}
                            aria-label={plugin.pluginName}
                            onClick={() => onOpenPlugins?.()}
                          >
                            {plugin.logoUrl ? (
                              <img
                                src={plugin.logoUrl}
                                alt={plugin.pluginName}
                                referrerPolicy="no-referrer"
                                className="public-profile-plugin-logo"
                              />
                            ) : (
                              <span className="public-profile-plugin-monogram" aria-hidden="true">
                                {plugin.pluginName.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                            <span className="public-profile-plugin-tooltip">{plugin.pluginName}</span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="public-profile-plugins-empty">
                        <span>尚未使用任何插件 ·</span>
                        {onOpenPlugins ? (
                          <button type="button" className="public-profile-text-link-btn" onClick={onOpenPlugins}>
                            浏览
                          </button>
                        ) : (
                          <span className="public-profile-plugins-empty-muted">浏览</span>
                        )}
                      </div>
                    )}
                  </section>
                )}

                {page && showInsights && (
                  <section
                    className="public-profile-section public-profile-insights-section"
                    aria-labelledby="profile-insights-heading"
                    data-hidden-from-visitors={!effectiveDisplay.showInsights ? "true" : undefined}
                  >
                    <div className="public-profile-section-header">
                      <div className="public-profile-section-title-group">
                        <h3 id="profile-insights-heading" className="public-profile-section-title">
                          洞察
                        </h3>
                        {!enforceDisplay && !effectiveDisplay.showInsights && (
                          <span className="public-profile-section-visibility-hint">对他人隐藏</span>
                        )}
                      </div>
                    </div>

                    {page.insights ? (
                      <dl className="public-profile-insights-list">
                        <div className="public-profile-insight-row">
                          <dt>快速模式</dt>
                          <dd>{formatProfileFastModeZh(page.insights.fastModePercent)}</dd>
                        </div>
                        <div className="public-profile-insight-row">
                          <dt>最常用的推理强度</dt>
                          <dd>{reasoningEffortValue}</dd>
                        </div>
                        <div className="public-profile-insight-row">
                          <dt>已探索技能数</dt>
                          <dd>{page.insights.skillsExplored !== null ? String(page.insights.skillsExplored) : "无"}</dd>
                        </div>
                        <div className="public-profile-insight-row">
                          <dt>使用的技能总数</dt>
                          <dd>{page.insights.totalSkillsUsed !== null ? String(page.insights.totalSkillsUsed) : "无"}</dd>
                        </div>
                      </dl>
                    ) : (
                      <p role="status" className="public-profile-section-fallback">
                        活动数据暂不可用
                      </p>
                    )}
                  </section>
                )}
              </div>
            )}

            {state.data && account?.type === "chatgpt" && !profile && !readErrors.length && (
              <section className="public-profile-card public-profile-empty-card">
                <div className="public-profile-empty-copy">
                  <p role="status">无法加载此个人资料</p>
                </div>
                <button
                  type="button"
                  className="secondary-btn public-profile-refresh"
                  disabled={state.saving || state.loading}
                  onClick={reload}
                >
                  重新读取
                </button>
              </section>
            )}

            {(!state.data || (account?.type === "chatgpt" && !profile && readErrors.length > 0)) && !state.loading && (
              <div className="public-profile-footer-actions">
                <button
                  type="button"
                  className="secondary-btn public-profile-refresh"
                  disabled={state.saving || state.loading}
                  onClick={reload}
                >
                  重新读取
                </button>
              </div>
            )}
          </div>
        </div>

        {state.editing && (
          <aside
            className="public-profile-edit-pane"
            role="region"
            aria-labelledby="public-profile-edit-title"
          >
            <div className="public-profile-edit-pane-header">
              <h3 id="public-profile-edit-title">编辑个人资料</h3>
              <div className="public-profile-edit-pane-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={state.saving}
                  onClick={() => {
                    state.discard();
                    restoreFocus();
                  }}
                >
                  取消
                </button>
                <button
                  type="button"
                  className="primary-btn"
                  disabled={invalid || state.saving || state.pending || state.externalChange || !state.canEdit}
                  onClick={() => void state.save()}
                >
                  保存
                </button>
              </div>
            </div>

            <div className="public-profile-edit-pane-body">
              {state.error && (
                <p role="alert" className="error-banner public-profile-pane-error">
                  {state.error}
                </p>
              )}

              {state.pending && (
                <p role="status" className="public-profile-status-row">
                  <SpinnerIcon />
                  <span>已提交，等待个人资料同步。</span>
                  <button
                    type="button"
                    className="secondary-btn"
                    disabled={state.loading}
                    onClick={() => void state.reload()}
                  >
                    重新读取
                  </button>
                </p>
              )}

              {state.externalChange && (
                <p role="status" className="public-profile-status-row">
                  <span>个人资料已在其他位置更改。你的草稿已保留。</span>
                  <button
                    type="button"
                    className="secondary-btn"
                    disabled={state.saving}
                    onClick={() => setConfirmation("reload")}
                  >
                    重新加载
                  </button>
                </p>
              )}

              <div className="public-profile-edit-group">
                <label htmlFor="public-profile-name">显示名称</label>
                <input
                  id="public-profile-name"
                  ref={nameInput}
                  value={state.draft.displayName}
                  maxLength={64}
                  autoComplete="off"
                  disabled={state.saving || state.pending || !state.canEdit}
                  onChange={event => state.setField("displayName", event.target.value)}
                  onKeyDown={event => {
                    if (event.key === "Enter" && !event.nativeEvent?.isComposing && event.keyCode !== 229) {
                      event.preventDefault();
                      void state.save();
                    }
                  }}
                />
                {!state.draft.displayName.trim() && (
                  <p role="alert" className="public-profile-field-error">
                    请输入显示名称
                  </p>
                )}

                <label htmlFor="public-profile-bio">简介</label>
                <textarea
                  id="public-profile-bio"
                  value={state.draft.bio}
                  maxLength={140}
                  rows={3}
                  placeholder="关于你的简短介绍"
                  disabled={state.saving || state.pending || !state.canEdit}
                  onChange={event => state.setField("bio", event.target.value)}
                  onKeyDown={event => {
                    if (event.key === "Enter" && !event.nativeEvent?.isComposing && event.keyCode !== 229) {
                      event.preventDefault();
                    }
                  }}
                />
                <p className="public-profile-char-count">{state.draft.bio.length}/140 个字符</p>
              </div>

              <div className="public-profile-edit-group">
                <div className="public-profile-edit-group-title">照片</div>
                <div className="public-profile-photo-actions">
                  <button
                    type="button"
                    className="secondary-btn"
                    disabled={state.saving || state.pending || !state.canEdit}
                    onClick={() => triggerPhotoPicker("draft")}
                  >
                    上传照片
                  </button>
                  {state.draft.pendingPhoto && (
                    <button
                      type="button"
                      className="secondary-btn"
                      disabled={state.saving || state.pending}
                      onClick={() => {
                        state.setPendingPhoto(null);
                        setPendingPhotoPreview(null);
                      }}
                    >
                      撤销新照片
                    </button>
                  )}
                </div>
                <div className="public-profile-shape-picker" role="group" aria-label="照片形状">
                  {PROFILE_PHOTO_SHAPE_META.map(meta => {
                    const selected = activePhotoShape === meta.shape;
                    return (
                      <button
                        key={meta.shape}
                        type="button"
                        className={`public-profile-shape-btn ${selected ? "is-selected" : ""}`}
                        aria-label={meta.label}
                        aria-pressed={selected}
                        data-shape={meta.shape}
                        data-api-shape={meta.apiValue}
                        disabled={state.saving || state.pending || !state.canEdit}
                        onClick={() => state.setPhotoShape(meta.shape)}
                      >
                        <ProfileAvatar
                          src={activePictureUrl}
                          displayName={activeDisplayName}
                          username={profile?.username}
                          shape={meta.shape}
                          size={40}
                          alt=""
                        />
                        {selected && (
                          <span className="public-profile-shape-selected-icon" aria-hidden="true">
                            <ShapeCheckBadgeIcon />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="public-profile-edit-group">
                <div className="public-profile-edit-group-title">对他人可见的内容</div>
                <p className="public-profile-edit-group-desc">选择分享个人资料时他人可以看到哪些部分</p>
                <div className="public-profile-display-toggles">
                  {DISPLAY_OPTION_ITEMS.map(item => {
                    const checked = draftDisplayOptions[item.key];
                    const disabled = state.saving
                      || state.pending
                      || !state.canEdit
                      || (item.key === "showActivityGraph" && page?.workspaceActivityEnabled === false);
                    return (
                      <div key={item.key} className="public-profile-display-toggle-row">
                        <span className="public-profile-display-toggle-label">{item.label}</span>
                        <button
                          type="button"
                          role="switch"
                          aria-label={item.label}
                          aria-checked={checked}
                          className={`profile-switch ${checked ? "is-checked" : ""}`}
                          disabled={disabled}
                          onClick={() => state.setDisplayOption(item.key, !checked)}
                        >
                          <span className="profile-switch-thumb" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Edit Username Modal */}
      <dialog
        ref={usernameDialog}
        className="codex-modal-dialog profile-username-dialog"
        aria-labelledby="profile-username-dialog-title"
        onCancel={event => {
          event.preventDefault();
          state.closeUsernameDialog();
        }}
        onKeyDown={event => {
          if (event.key === "Escape" && (event.nativeEvent?.isComposing || event.keyCode === 229)) {
            event.preventDefault();
            event.stopPropagation?.();
          }
        }}
      >
        <div className="profile-modal-header">
          <h3 id="profile-username-dialog-title">{state.blockedSuffix ? "更新用户名" : "编辑用户名"}</h3>
        </div>
        <p className="profile-username-warning">
          你原来的个人资料链接不会跳转到新的个人资料页。你的网站网址也会改为使用新用户名。这些更新可能需要一些时间。
        </p>
        <form
          className="profile-username-form"
          onSubmit={event => {
            event.preventDefault();
            if (canSubmitUsername) void state.saveUsername();
          }}
        >
          <label htmlFor="profile-username-input">用户名</label>
          <input
            id="profile-username-input"
            ref={usernameInput}
            type="text"
            value={state.usernameDraft}
            maxLength={20}
            autoComplete="off"
            spellCheck={false}
            disabled={state.usernameSaving || state.usernamePending}
            onChange={event => state.setUsernameDraft(event.target.value)}
            onKeyDown={event => {
              if (event.key === "Enter" && (event.nativeEvent?.isComposing || event.keyCode === 229)) {
                event.preventDefault();
              }
            }}
          />
          <p className="profile-username-help">请使用 3-20 个小写字母、数字、句点、下划线或连字符</p>

          {state.usernameValidationError && (
            <p role="alert" className="public-profile-field-error">
              {state.usernameValidationError}
            </p>
          )}

          {!state.usernameValidationError && state.usernameAvailability.status === "checking" && (
            <p role="status" className="public-profile-status-row">
              <SpinnerIcon />
              <span>正在检查用户名是否可用…</span>
            </p>
          )}
          {!state.usernameValidationError && state.usernameAvailability.status === "available" && (
            <p role="status" className="profile-username-available">
              用户名可用
            </p>
          )}
          {!state.usernameValidationError && state.usernameAvailability.status === "taken" && (
            <p role="alert" className="public-profile-field-error">
              该用户名已被占用
            </p>
          )}
          {!state.usernameValidationError && state.usernameAvailability.status === "error" && (
            <div role="alert" className="profile-modal-error-row">
              <span>{state.usernameAvailability.error || "无法检查用户名是否可用，请重试。"}</span>
              <button type="button" className="secondary-btn" onClick={state.retryUsernameCheck}>
                重试
              </button>
            </div>
          )}

          {state.usernameError && (
            <p role="alert" className="profile-modal-error">
              {state.usernameError}
            </p>
          )}
          {state.usernamePending && (
            <button
              type="button"
              className="secondary-btn"
              disabled={state.loading}
              onClick={() => void state.reload()}
            >
              重新读取核验
            </button>
          )}

          <div className="public-profile-edit-actions">
            <button
              type="button"
              className="secondary-btn"
              disabled={state.usernameSaving}
              onClick={state.closeUsernameDialog}
            >
              取消
            </button>
            <button type="submit" className="primary-btn" disabled={!canSubmitUsername}>
              {state.usernameSaving ? "正在保存…" : state.blockedSuffix ? "保存并继续" : "更改用户名"}
            </button>
          </div>
        </form>
      </dialog>

      {/* Site Preview Modal */}
      <dialog
        ref={sitePreviewDialog}
        className="codex-modal-dialog profile-site-preview-dialog"
        aria-labelledby="profile-site-preview-title"
        onCancel={event => {
          event.preventDefault();
          setPreviewSite(null);
        }}
      >
        {previewSite && (
          <>
            <div className="profile-modal-header">
              <h3 id="profile-site-preview-title">{previewSite.title}</h3>
              <p className="profile-modal-subtitle">
                {[displayHost(previewSite.openUrl), activeDisplayName || profile?.displayName]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <div className="profile-site-preview-stage">
              {previewSite.thumbnailUrl ? (
                <img
                  src={previewSite.thumbnailUrl}
                  alt={`${previewSite.title} 网站预览`}
                  referrerPolicy="no-referrer"
                  className="profile-site-preview-img"
                />
              ) : (
                <div className="profile-site-preview-fallback">
                  <ShowcaseEmptyArtworkIcon />
                </div>
              )}
            </div>
            {previewSite.description && <p className="profile-site-preview-desc">{previewSite.description}</p>}
            <div className="public-profile-edit-actions">
              <button type="button" className="secondary-btn" onClick={() => setPreviewSite(null)}>
                关闭网站预览
              </button>
              {previewSite.openUrl && (
                <button type="button" className="secondary-btn" onClick={() => void copySitePreviewLink()}>
                  {siteLinkCopied ? "已复制" : "复制链接"}
                </button>
              )}
              {previewSite.openUrl && (
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => openExternalUrl(previewSite.openUrl!)}
                >
                  查看网站
                </button>
              )}
            </div>
          </>
        )}
      </dialog>

      {/* Skill Preview Modal (honest read-only detail; does not fake cloud install) */}
      <dialog
        ref={skillPreviewDialog}
        className="codex-modal-dialog profile-skill-preview-dialog"
        aria-labelledby="profile-skill-preview-title"
        onCancel={event => {
          event.preventDefault();
          setPreviewSkill(null);
        }}
      >
        {previewSkill && (
          <>
            <div className="profile-modal-header">
              <h3 id="profile-skill-preview-title">{previewSkill.title}</h3>
              <p className="profile-modal-subtitle">技能</p>
            </div>
            <p className="profile-site-preview-desc">{previewSkill.description || "暂无技能简介。"}</p>
            <div className="public-profile-edit-actions">
              {onOpenSkills && (
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => {
                    setPreviewSkill(null);
                    onOpenSkills();
                  }}
                >
                  浏览技能
                </button>
              )}
              <button type="button" className="primary-btn" onClick={() => setPreviewSkill(null)}>
                关闭
              </button>
            </div>
          </>
        )}
      </dialog>

      {/* Photo Crop Modal */}
      <ProfilePhotoCropModal
        open={Boolean(cropFile)}
        file={cropFile}
        busy={state.inlineSavingField === "photo" || state.saving}
        onCancel={() => setCropFile(null)}
        onConfirm={handlePhotoCropConfirm}
      />

      {/* Share Dialog */}
      <ProfileShareDialog
        open={state.shareDialogOpen}
        displayName={activeDisplayName || profile?.displayName || "ChatGPT 用户"}
        username={profile?.username ?? null}
        pictureUrl={activePictureUrl}
        photoShape={activePhotoShape}
        profileUrl={url}
        workspaceName={page?.workspaceName ?? null}
        visibility={state.visibility}
        canEditVisibility={state.canEditVisibility}
        enterpriseRestricted={state.enterpriseRestricted}
        saving={state.visibilitySaving}
        error={state.visibilityError}
        notice={state.visibilityNotice}
        onUpdateVisibility={state.updateVisibility}
        onOpenExternalUrl={openExternalUrl}
        onClose={state.closeShareDialog}
      />

      {/* Showcase Editor Modal */}
      <ProfileShowcaseEditor
        open={state.showcaseEditorOpen}
        loading={state.showcaseLoading}
        saving={state.showcaseSaving}
        error={state.showcaseError}
        conflict={state.showcaseConflict}
        pins={state.showcasePins}
        maxPins={state.showcaseMaxPins}
        options={state.showcaseOptions}
        nextCursor={state.showcaseNextCursor}
        loadingMore={state.showcaseLoadingMore}
        onReload={state.reloadShowcaseEditor}
        onLoadMore={state.loadMoreShowcaseOptions}
        onSave={state.saveShowcaseSelection}
        onClose={state.closeShowcaseEditor}
      />

      {/* Unsaved Changes Discard Confirmation Dialog */}
      <dialog
        ref={discardDialog}
        className="codex-modal-dialog public-profile-discard-dialog"
        aria-labelledby="public-profile-discard-title"
        onCancel={event => {
          event.preventDefault();
          setConfirmation(null);
          cancelNavigation(pendingAction);
          restoreFocus(true);
        }}
        onKeyDown={event => {
          if (event.key === "Escape" && (event.nativeEvent?.isComposing || event.keyCode === 229)) {
            event.preventDefault();
            event.stopPropagation?.();
          }
        }}
      >
        <h3 id="public-profile-discard-title">放弃未保存的更改？</h3>
        <p>
          {confirmation === "reload"
            ? "重新加载将放弃当前个人资料草稿。"
            : "离开将放弃当前个人资料草稿。"}
        </p>
        <div className="public-profile-edit-actions">
          <button
            ref={keepEditingButton}
            type="button"
            className="secondary-btn"
            autoFocus
            onClick={() => {
              setConfirmation(null);
              cancelNavigation(pendingAction);
              restoreFocus(true);
            }}
          >
            继续编辑
          </button>
          <button
            type="button"
            className="primary-btn"
            disabled={state.saving}
            onClick={() => {
              if (!state.canNavigate()) return;
              const action = takeNavigation(pendingAction);
              const replace = confirmation === "reload";
              setConfirmation(null);
              if (replace) {
                action?.onCancelled?.();
                void state.reload(true).then(() => restoreFocus(true));
                return;
              }
              state.discard();
              action?.();
            }}
          >
            放弃更改
          </button>
        </div>
      </dialog>
    </div>
  );
}
