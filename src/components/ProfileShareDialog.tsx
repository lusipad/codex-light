import React, { useEffect, useRef, useState } from "react";
import type {
  ProfileEditableVisibilityValue,
  ProfilePhotoShape,
  ProfileVisibilityInfo,
} from "../accountProfile";
import { ProfileAvatar } from "./ProfileAvatar";

export interface ProfileShareDialogProps {
  open: boolean;
  displayName: string;
  username: string | null;
  colorKey?: string | null;
  pictureUrl: string | null;
  photoShape: ProfilePhotoShape;
  profileUrl: string | null;
  workspaceName: string | null;
  visibility: ProfileVisibilityInfo | null;
  canEditVisibility: boolean;
  enterpriseRestricted: boolean;
  saving: boolean;
  error: string | null;
  notice: string | null;
  onUpdateVisibility: (next: ProfileEditableVisibilityValue) => Promise<boolean>;
  onOpenExternalUrl: (url: string) => void;
  onClose: () => void;
}

const AUDIENCE_LABELS: Record<ProfileEditableVisibilityValue, { label: string; description: string }> = {
  private: {
    label: "仅你可见",
    description: "将个人资料设为公开后即可分享。",
  },
  public: {
    label: "任何拥有链接的人",
    description: "知道此链接的人可以查看你的个人资料。",
  },
  public_searchable: {
    label: "公开",
    description: "任何人都可以发现你的个人资料。",
  },
};

function LockSmallIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M5 7V5.25C5 3.45507 6.34315 2 8 2C9.65685 2 11 3.45507 11 5.25V7H11.75C12.4404 7 13 7.55964 13 8.25V12.75C13 13.4404 12.4404 14 11.75 14H4.25C3.55964 14 3 13.4404 3 12.75V8.25C3 7.55964 3.55964 7 4.25 7H5ZM6.25 5.25V7H9.75V5.25C9.75 4.14543 8.9665 3.25 8 3.25C7.0335 3.25 6.25 4.14543 6.25 5.25Z"
        fill="currentColor"
      />
    </svg>
  );
}

function GlobeSmallIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.25" />
      <ellipse cx="8" cy="8" rx="2.75" ry="6" stroke="currentColor" strokeWidth="1.25" />
      <path d="M2.25 8H13.75" stroke="currentColor" strokeWidth="1.25" />
    </svg>
  );
}

function LinkSmallIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M6.6 9.4a3 3 0 0 0 4.24 0l2-2a3 3 0 0 0-4.24-4.24l-1 1M9.4 6.6a3 3 0 0 0-4.24 0l-2 2a3 3 0 0 0 4.24 4.24l1-1"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CopySmallIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5.5" y="5.5" width="7.5" height="7.5" rx="1.5" stroke="currentColor" strokeWidth="1.25" />
      <path
        d="M3.5 10.5H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h6.5a1 1 0 0 1 1 1v.5"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CheckSmallIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.5 8.5L6.5 11.5L12.5 4.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function XSocialIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M14.6408 2.70825H17.1147L11.7099 8.8856L18.0682 17.2916H13.0897L9.19034 12.1934L4.72859 17.2916H2.25316L8.03414 10.6842L1.93457 2.70825H7.03949L10.5642 7.36819L14.6408 2.70825ZM13.7725 15.8108H15.1433L6.29461 4.11124H4.82357L13.7725 15.8108Z"
        fill="currentColor"
      />
    </svg>
  );
}

function LinkedInSocialIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M16.375 2.5H3.625C3.00368 2.5 2.5 3.00368 2.5 3.625V16.375C2.5 16.9963 3.00368 17.5 3.625 17.5H16.375C16.9963 17.5 17.5 16.9963 17.5 16.375V3.625C17.5 3.00368 16.9963 2.5 16.375 2.5ZM7 15.25H4.75V8.5H7V15.25ZM5.875 7.1875C5.15 7.1875 4.58 6.6 4.58 5.875C4.58 5.15 5.15 4.5625 5.875 4.5625C6.6 4.5625 7.225 5.15 7.225 5.875C7.225 6.6 6.6 7.1875 5.875 7.1875ZM15.25 15.25H13V11.695C13 10.63 12.55 10.2475 11.965 10.2475C11.2 10.2475 10.75 10.8 10.75 11.7475V15.25H8.5V8.5H10.675V9.475C11.1 8.8 11.8 8.425 12.7 8.425C13.8625 8.425 15.22 9.07 15.22 11.17L15.25 15.25Z"
        fill="currentColor"
      />
    </svg>
  );
}

function RedditSocialIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M16.6337 2.90073C16.6337 4.04257 15.708 4.96822 14.5662 4.96822C13.5883 4.96822 12.769 4.28937 12.5539 3.37723C11.3544 3.54198 10.4276 4.57344 10.4276 5.81744V5.82524C12.2767 5.89387 13.9672 6.41475 15.3066 7.24346C15.7984 6.86574 16.4141 6.64121 17.0822 6.64121C18.6936 6.64121 20 7.94757 20 9.55905C20 10.7212 19.3206 11.7247 18.3373 12.1939C18.2458 15.5849 14.5521 18.3126 10.0089 18.3126C5.46956 18.3126 1.77825 15.5894 1.68081 12.2025C0.687757 11.7369 0 10.7283 0 9.55905C0 7.94757 1.30636 6.64121 2.91785 6.64121C3.58954 6.64121 4.20823 6.86817 4.70139 7.24959C6.02803 6.42618 7.70059 5.90522 9.53121 5.82759L9.531 5.8186C9.531 4.084 10.853 2.65175 12.5422 2.47676C12.7378 1.53829 13.5697 0.833252 14.5662 0.833252C15.708 0.833252 16.6337 1.7589 16.6337 2.90073Z"
        fill="currentColor"
      />
    </svg>
  );
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy.
    }
  }
  if (typeof document !== "undefined") {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

export function ProfileShareDialog({
  open,
  displayName,
  username,
  colorKey,
  pictureUrl,
  photoShape,
  profileUrl,
  workspaceName,
  visibility,
  canEditVisibility,
  enterpriseRestricted,
  saving,
  error,
  notice,
  onUpdateVisibility,
  onOpenExternalUrl,
  onClose,
}: ProfileShareDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      setCopyError(null);
      if (copiedTimer.current !== null && typeof clearTimeout === "function") {
        clearTimeout(copiedTimer.current);
        copiedTimer.current = null;
      }
    }
    return () => {
      if (copiedTimer.current !== null && typeof clearTimeout === "function") {
        clearTimeout(copiedTimer.current);
        copiedTimer.current = null;
      }
    };
  }, [open]);

  if (!open) return null;

  const currentVisibility = visibility?.value ?? "private";
  const isWorkspaceOnly = currentVisibility === "workspace" || Boolean(workspaceName && visibility?.value === "workspace");
  const isPrivate = currentVisibility === "private";
  const editableOptions = (visibility?.selectableOptions ?? []).filter(
    (item): item is ProfileEditableVisibilityValue =>
      item === "private" || item === "public" || item === "public_searchable",
  );
  const useMultiAudience = editableOptions.length >= 3
    || (editableOptions.includes("public") && editableOptions.includes("public_searchable"));
  const binaryPublicTarget: ProfileEditableVisibilityValue = editableOptions.includes("public_searchable")
    ? "public_searchable"
    : "public";

  const canShareLink = Boolean(profileUrl && !isPrivate && !enterpriseRestricted);

  const handleCopy = async () => {
    if (!profileUrl || !canShareLink) return;
    setCopyError(null);
    const ok = await copyTextToClipboard(profileUrl);
    if (!ok) {
      setCopyError("无法复制个人资料链接，请手动复制。");
      return;
    }
    setCopied(true);
    if (copiedTimer.current !== null && typeof clearTimeout === "function") {
      clearTimeout(copiedTimer.current);
    }
    if (typeof setTimeout === "function") {
      copiedTimer.current = setTimeout(() => {
        setCopied(false);
        copiedTimer.current = null;
      }, 2000);
    }
  };

  const socialDestinations = profileUrl && !isWorkspaceOnly
    ? [
        { label: "分享到 X", href: `https://x.com/intent/post?url=${encodeURIComponent(profileUrl)}`, icon: <XSocialIcon /> },
        { label: "分享到 LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(profileUrl)}`, icon: <LinkedInSocialIcon /> },
        { label: "分享到 Reddit", href: `https://www.reddit.com/submit?url=${encodeURIComponent(profileUrl)}`, icon: <RedditSocialIcon /> },
      ]
    : [];

  return (
    <dialog
      ref={dialogRef}
      className="codex-modal-dialog profile-share-dialog"
      aria-labelledby="profile-share-title"
      onCancel={event => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      onKeyDown={event => {
        if (event.key === "Escape" && (event.nativeEvent?.isComposing || event.keyCode === 229)) {
          event.preventDefault();
          event.stopPropagation?.();
        }
      }}
    >
      <div className="profile-modal-header">
        <h3 id="profile-share-title">分享你的个人资料</h3>
      </div>

      <div className="profile-share-identity-card">
        <ProfileAvatar
          src={pictureUrl}
          displayName={displayName}
          username={username}
          colorKey={colorKey}
          shape={photoShape}
          size={48}
          alt={displayName || "个人资料头像"}
        />
        <div className="profile-share-identity-copy">
          <div className="profile-share-identity-name">{displayName || "ChatGPT 用户"}</div>
          {username && <div className="profile-share-identity-username">@{username}</div>}
        </div>
        <span className={`profile-share-status-pill ${isPrivate ? "is-private" : "is-public"}`}>
          {isPrivate ? "私密" : isWorkspaceOnly ? "工作空间" : "公开"}
        </span>
      </div>

      {enterpriseRestricted && (
        <p role="status" className="profile-share-notice-banner">
          由于你是 Enterprise 工作空间的成员，个人资料共享功能已禁用
        </p>
      )}

      {isWorkspaceOnly && !enterpriseRestricted && (
        <p role="status" className="profile-share-notice-banner">
          你的工作空间个人资料仅对此工作空间的成员可见
        </p>
      )}

      {!isWorkspaceOnly && !enterpriseRestricted && visibility && (
        useMultiAudience ? (
          <div className="profile-share-audience-group" role="group" aria-label="谁可以查看你的个人资料">
            <div className="profile-share-section-label">谁可以查看你的个人资料</div>
            {editableOptions.map(option => {
              const selected = currentVisibility === option;
              const disabled = saving || !canEditVisibility;
              const info = AUDIENCE_LABELS[option];
              return (
                <button
                  key={option}
                  type="button"
                  className={`profile-share-audience-option ${selected ? "is-selected" : ""}`}
                  aria-pressed={selected}
                  disabled={disabled}
                  onClick={() => void onUpdateVisibility(option)}
                >
                  <span className="profile-share-audience-icon">
                    {option === "private" ? <LockSmallIcon /> : option === "public" ? <LinkSmallIcon /> : <GlobeSmallIcon />}
                  </span>
                  <span className="profile-share-audience-text">
                    <span className="profile-share-audience-title">{info.label}</span>
                    <span className="profile-share-audience-desc">{info.description}</span>
                  </span>
                  {selected && (
                    <span className="profile-share-audience-check" aria-hidden="true">
                      <CheckSmallIcon />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="profile-share-toggle-row">
            <div className="profile-share-toggle-copy">
              <div className="profile-share-toggle-title">公开个人资料</div>
              <div className="profile-share-toggle-desc">
                {isPrivate ? "将个人资料设为公开后即可分享。" : "任何人都可以发现你的个人资料。"}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="公开个人资料"
              aria-checked={!isPrivate}
              className={`profile-switch ${!isPrivate ? "is-checked" : ""}`}
              disabled={saving || !canEditVisibility}
              onClick={() => void onUpdateVisibility(isPrivate ? binaryPublicTarget : "private")}
            >
              <span className="profile-switch-thumb" />
            </button>
          </div>
        )
      )}

      {error && (
        <p role="alert" className="profile-modal-error">
          {error}
        </p>
      )}
      {notice && !error && (
        <p role="status" className="profile-share-feedback">
          {notice}
        </p>
      )}
      {copyError && (
        <p role="alert" className="profile-modal-error">
          {copyError}
        </p>
      )}

      {profileUrl && (
        <div className="profile-share-link-box">
          <div className="profile-share-link-url" title={profileUrl}>
            {profileUrl}
          </div>
          <button
            type="button"
            className="secondary-btn profile-share-copy-btn"
            aria-label="复制个人资料链接"
            disabled={!canShareLink}
            title={isPrivate ? "将个人资料设为公开后即可分享。" : "复制个人资料链接"}
            onClick={() => void handleCopy()}
          >
            {copied ? (
              <>
                <CheckSmallIcon />
                <span role="status">已复制</span>
              </>
            ) : (
              <>
                <CopySmallIcon />
                <span>复制个人资料链接</span>
              </>
            )}
          </button>
        </div>
      )}

      {socialDestinations.length > 0 && (
        <div className="profile-share-socials">
          {socialDestinations.map(item => (
            <button
              key={item.label}
              type="button"
              className="secondary-btn profile-share-social-btn"
              aria-label={item.label}
              disabled={!canShareLink}
              title={isPrivate ? "将个人资料设为公开后即可分享。" : item.label}
              onClick={() => onOpenExternalUrl(item.href)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}

      <div className="public-profile-edit-actions">
        <button type="button" className="secondary-btn" disabled={saving} onClick={onClose}>
          关闭
        </button>
      </div>
    </dialog>
  );
}
