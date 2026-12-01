import React, { useEffect, useRef, useState } from "react";
import type { ProfilePhotoFrameStyleApi, ProfilePhotoShape } from "../accountProfile";
import { profileAvatarColor, profileInitials, type ProfileAvatarColor } from "../profileActivity";

export interface ProfilePhotoShapeMeta {
  shape: ProfilePhotoShape;
  apiValue: ProfilePhotoFrameStyleApi;
  label: string;
  path: string;
  transform: string;
}

/**
 * Official 26.1120.6357.0 `49792#LhhH` SVG clipPath definitions for all 5 profile avatar shapes.
 * Each clipPath uses `clipPathUnits="objectBoundingBox"` with its exact official normalized path + transform.
 */
export const PROFILE_PHOTO_SHAPE_META: readonly ProfilePhotoShapeMeta[] = [
  {
    shape: "circle",
    apiValue: "circle",
    label: "圆形照片",
    path: "M.5 0 A.5 .5 0 1 1 .5 1 A.5 .5 0 1 1 .5 0 Z",
    transform: "matrix(1 0 0 1 0 0)",
  },
  {
    shape: "blossom",
    apiValue: "scalloped_circle",
    label: "花朵形状的头像",
    path: "M27.7871 0C32.2803 0 36.3484 1.82053 39.2938 4.76436C40.6384 4.40475 42.0517 4.21282 43.5099 4.21282C52.4996 4.21282 59.7872 11.5004 59.7872 20.4901C59.7872 21.9482 59.5952 23.3615 59.2355 24.7062C62.1794 27.6516 64 31.7196 64 36.2129C64 43.7445 58.8846 50.0812 51.9386 51.9387C50.0811 58.8846 43.7445 64 36.2129 64C31.7197 64 27.6516 62.1793 24.7062 59.2355C23.3616 59.5952 21.9483 59.7872 20.4902 59.7872C11.5005 59.7872 4.2129 52.4995 4.21282 43.5098C4.21282 42.0517 4.40475 40.6383 4.76436 39.2937C1.82062 36.3483 0 32.2803 0 27.7871C0 20.2555 5.11526 13.9188 12.0612 12.0613C13.9187 5.11535 20.2554 0 27.7871 0Z",
    transform: "matrix(0.015625 0 0 0.015625 0 0)",
  },
  {
    shape: "square",
    apiValue: "rounded_square",
    label: "圆角方形照片形状",
    path: "M.3 0 H.7 A.3 .3 0 0 1 1 .3 V.7 A.3 .3 0 0 1 .7 1 H.3 A.3 .3 0 0 1 0 .7 V.3 A.3 .3 0 0 1 .3 0 Z",
    transform: "matrix(1 0 0 1 0 0)",
  },
  {
    shape: "oval",
    apiValue: "oval",
    label: "椭圆形照片",
    path: "M.5 0 A.4 .5 0 1 1 .5 1 A.4 .5 0 1 1 .5 0 Z",
    transform: "matrix(1 0 0 1 0 0)",
  },
  {
    shape: "scalloped",
    apiValue: "scalloped_oval",
    label: "扇贝边照片形状",
    path: "M26.5293 0C28.7234 0.000196771 30.5938 1.39236 31.3213 3.34766C32.2255 2.53648 33.4169 2.04297 34.7227 2.04297C37.5491 2.04301 39.8408 4.35261 39.8408 7.20117C39.8408 7.55849 39.804 7.90729 39.7354 8.24414C40.3321 7.99844 40.9855 7.8623 41.6699 7.8623C44.4962 7.86256 46.7871 10.172 46.7871 13.0205C46.7871 14.4484 46.2106 15.7399 45.2803 16.6738C45.6133 16.6051 45.9583 16.5693 46.3115 16.5693C49.1381 16.5693 51.4297 18.8789 51.4297 21.7275C51.4296 24.1537 49.7667 26.1862 47.5273 26.7363C47.5338 26.777 47.5396 26.8177 47.5459 26.8584C47.6758 26.8484 47.807 26.8418 47.9395 26.8418C50.766 26.8418 53.0576 29.1514 53.0576 32C53.0576 34.8486 50.766 37.1582 47.9395 37.1582C47.807 37.1582 47.6758 37.1506 47.5459 37.1406C47.5397 37.181 47.5337 37.2214 47.5273 37.2617C49.7669 37.8117 51.4297 39.8461 51.4297 42.2725C51.4296 45.121 49.138 47.4307 46.3115 47.4307C45.9583 47.4307 45.6134 47.3939 45.2803 47.3252L45.2881 47.333C46.2141 48.2663 46.787 49.5553 46.7871 50.9795C46.7871 53.828 44.4962 56.1374 41.6699 56.1377C40.9861 56.1377 40.3336 56.0011 39.7373 55.7559C39.8059 56.0927 39.8418 56.4415 39.8418 56.7988C39.8418 59.6473 37.5509 61.9568 34.7246 61.957C33.4179 61.957 32.2257 61.4626 31.3213 60.6504C30.5942 62.6065 28.724 63.9998 26.5293 64C24.335 64 22.4639 62.6077 21.7363 60.6523C20.8323 61.463 19.6422 61.957 18.3369 61.957C15.5104 61.957 13.2188 59.6474 13.2188 56.7988C13.2188 56.4413 13.2535 56.0919 13.3223 55.7549C12.7258 56.0003 12.0737 56.1377 11.3896 56.1377C8.56317 56.1376 6.27148 53.8281 6.27148 50.9795C6.27155 49.5522 6.84678 48.26 7.77637 47.3262C7.44416 47.3945 7.10028 47.4306 6.74805 47.4307C3.92151 47.4307 1.62988 45.1211 1.62988 42.2725C1.63 39.8471 3.29111 37.8136 5.5293 37.2627C5.52285 37.222 5.51607 37.1814 5.50977 37.1406C5.38045 37.1505 5.24998 37.1582 5.11816 37.1582C2.29163 37.1582 0 34.8486 0 32C3.47755e-05 29.1514 2.29165 26.8418 5.11816 26.8418C5.24995 26.8418 5.38048 26.8485 5.50977 26.8584C5.51606 26.8177 5.52188 26.777 5.52832 26.7363C3.29069 26.185 1.62994 24.1525 1.62988 21.7275C1.62988 18.8789 3.92151 16.5693 6.74805 16.5693C7.10093 16.5694 7.44554 16.6053 7.77832 16.6738C6.84803 15.7399 6.27148 14.4474 6.27148 13.0195C6.27173 10.1712 8.56332 7.86237 11.3896 7.8623C12.0735 7.8623 12.7259 7.99788 13.3223 8.24316C13.2538 7.9067 13.2188 7.55804 13.2188 7.20117C13.2188 4.35258 15.5104 2.04297 18.3369 2.04297C19.6419 2.04304 20.8324 2.53629 21.7363 3.34668C22.4641 1.39169 24.3353 0 26.5293 0Z",
    transform: "matrix(0.015625 0 0 0.015625 0.0854875 0)",
  },
];

const SHAPE_BY_KEY = new Map<ProfilePhotoShape, ProfilePhotoShapeMeta>(
  PROFILE_PHOTO_SHAPE_META.map(meta => [meta.shape, meta]),
);

let nextClipUid = 1;

function safeAvatarSrc(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("data:image/") || trimmed.startsWith("blob:")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? parsed.href : null;
  } catch {
    return null;
  }
}

function avatarFontSizePx(size: number): number {
  if (size >= 112) return 40;
  if (size >= 80) return 28;
  if (size >= 48) return 18;
  if (size >= 36) return 14;
  if (size >= 24) return 11;
  return 10;
}

export interface ProfileAvatarProps {
  src?: string | null;
  displayName?: string | null;
  username?: string | null;
  colorKey?: string | null;
  shape?: ProfilePhotoShape;
  size?: number;
  alt?: string;
  className?: string;
  overlay?: React.ReactNode;
}

export function ProfileAvatar({
  src,
  displayName,
  username,
  colorKey,
  shape = "circle",
  size = 112,
  alt = "个人资料头像",
  className = "",
  overlay,
}: ProfileAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const clipIdRef = useRef<string | null>(null);
  if (clipIdRef.current === null) {
    clipIdRef.current = `profile-avatar-clip-${nextClipUid++}`;
  }
  const clipId = clipIdRef.current;

  const resolvedSrc = safeAvatarSrc(src);
  useEffect(() => {
    if (failedSrc && failedSrc !== resolvedSrc) setFailedSrc(null);
    if (loadedSrc && loadedSrc !== resolvedSrc) setLoadedSrc(null);
    if (!resolvedSrc) return;
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoadedSrc(resolvedSrc);
    }
  }, [resolvedSrc, failedSrc, loadedSrc]);

  const meta = SHAPE_BY_KEY.get(shape) ?? PROFILE_PHOTO_SHAPE_META[0];
  const showImage = Boolean(resolvedSrc && resolvedSrc !== failedSrc);
  const imageLoaded = Boolean(showImage && loadedSrc === resolvedSrc);
  const initials = profileInitials(displayName || username);
  const color: ProfileAvatarColor = profileAvatarColor(colorKey || displayName || username);
  const fontSize = avatarFontSizePx(size);

  return (
    <span
      className={`profile-avatar-root ${className}`.trim()}
      data-shape={meta.shape}
      data-avatar-shape={meta.apiValue}
      style={{ width: size, height: size }}
    >
      <svg aria-hidden="true" focusable="false" className="profile-avatar-clip-svg" width="0" height="0">
        <defs>
          <clipPath id={clipId} clipPathUnits="objectBoundingBox">
            <path d={meta.path} transform={meta.transform} />
          </clipPath>
        </defs>
      </svg>
      <span
        className="profile-avatar-clipped"
        style={{ width: size, height: size, clipPath: `url(#${clipId})` }}
      >
        <span
          className={`profile-avatar-initials profile-avatar-color-${color}`}
          data-avatar-color={color}
          style={{ fontSize }}
          aria-hidden={imageLoaded ? "true" : undefined}
          aria-label={imageLoaded ? undefined : alt}
        >
          {initials}
        </span>
        {showImage && (
          <img
            key={resolvedSrc!}
            ref={imgRef}
            src={resolvedSrc!}
            alt={alt}
            referrerPolicy="no-referrer"
            className={`profile-avatar-img ${imageLoaded ? "is-loaded" : ""}`.trim()}
            data-loaded={imageLoaded ? "true" : "false"}
            onLoad={() => setLoadedSrc(resolvedSrc)}
            onError={() => {
              setLoadedSrc(prev => (prev === resolvedSrc ? null : prev));
              setFailedSrc(resolvedSrc);
            }}
          />
        )}
      </span>
      {overlay}
    </span>
  );
}
