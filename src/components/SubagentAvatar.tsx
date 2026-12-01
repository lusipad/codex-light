import React from "react";

/* ==========================================================================
   Deterministic 28-Palette Geometric Subagent Avatar
   Matches Official 26.1120 `yP7T.B` hash formula:
     a = (31 * a + seed.charCodeAt(i)) % 0x7fffffff; index = a % 28
   Original minimal geometric emblems (no proprietary SVG assets copied).
   ========================================================================== */

export type SubagentAvatarSize = 12 | 14 | 16 | 24;

export interface SubagentAvatarProps {
  seed: string;
  size?: SubagentAvatarSize;
  className?: string;
  title?: string;
}

interface AvatarPalette {
  bg: string;
  fg: string;
  accent: string;
  shape: 0 | 1 | 2 | 3;
}

export const SUBAGENT_AVATAR_PALETTE_COUNT = 28;

const AVATAR_PALETTES: readonly AvatarPalette[] = [
  { bg: "#FF9E2C", fg: "#FFF7EB", accent: "#D97706", shape: 0 },
  { bg: "#3B82F6", fg: "#EFF6FF", accent: "#1D4ED8", shape: 1 },
  { bg: "#10B981", fg: "#ECFDF5", accent: "#047857", shape: 2 },
  { bg: "#A855F7", fg: "#FAF5FF", accent: "#7E22CE", shape: 3 },
  { bg: "#EC4899", fg: "#FDF2F8", accent: "#BE185D", shape: 0 },
  { bg: "#06B6D4", fg: "#ECFEFF", accent: "#0E7490", shape: 1 },
  { bg: "#F43F5E", fg: "#FFF1F2", accent: "#BE123C", shape: 2 },
  { bg: "#8B5CF6", fg: "#F5F3FF", accent: "#6D28D9", shape: 3 },
  { bg: "#14B8A6", fg: "#F0FDFA", accent: "#0F766E", shape: 0 },
  { bg: "#F59E0B", fg: "#FFFBEB", accent: "#B45309", shape: 1 },
  { bg: "#6366F1", fg: "#EEF2FF", accent: "#4338CA", shape: 2 },
  { bg: "#22C55E", fg: "#F0FDF4", accent: "#15803D", shape: 3 },
  { bg: "#EF4444", fg: "#FEF2F2", accent: "#B91C1C", shape: 0 },
  { bg: "#0EA5E9", fg: "#F0F9FF", accent: "#0369A1", shape: 1 },
  { bg: "#D946EF", fg: "#FDF4FF", accent: "#A21CAF", shape: 2 },
  { bg: "#84CC16", fg: "#F7FEE7", accent: "#4D7C0F", shape: 3 },
  { bg: "#F97316", fg: "#FFF7ED", accent: "#C2410C", shape: 0 },
  { bg: "#2563EB", fg: "#EFF6FF", accent: "#1E40AF", shape: 1 },
  { bg: "#059669", fg: "#ECFDF5", accent: "#065F46", shape: 2 },
  { bg: "#9333EA", fg: "#FAF5FF", accent: "#6B21A8", shape: 3 },
  { bg: "#DB2777", fg: "#FDF2F8", accent: "#9D174D", shape: 0 },
  { bg: "#0891B2", fg: "#ECFEFF", accent: "#155E75", shape: 1 },
  { bg: "#E11D48", fg: "#FFF1F2", accent: "#9F1239", shape: 2 },
  { bg: "#7C3AED", fg: "#F5F3FF", accent: "#5B21B6", shape: 3 },
  { bg: "#0D9488", fg: "#F0FDFA", accent: "#115E59", shape: 0 },
  { bg: "#EA580C", fg: "#FFF7ED", accent: "#9A3412", shape: 1 },
  { bg: "#4F46E5", fg: "#EEF2FF", accent: "#3730A3", shape: 2 },
  { bg: "#16A34A", fg: "#F0FDF4", accent: "#166534", shape: 3 },
];

export function computeSubagentAvatarIndex(
  seed: string,
  paletteCount = SUBAGENT_AVATAR_PALETTE_COUNT
): number {
  let acc = 0;
  for (let i = 0; i < seed.length; i += 1) {
    acc = (31 * acc + seed.charCodeAt(i)) % 0x7fffffff;
  }
  return acc % paletteCount;
}

export const SubagentAvatar: React.FC<SubagentAvatarProps> = ({
  seed,
  size = 14,
  className,
  title,
}) => {
  const index = computeSubagentAvatarIndex(seed || "agent");
  const palette = AVATAR_PALETTES[index] ?? AVATAR_PALETTES[0];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      aria-label={title}
      data-subagent-avatar-index={index}
      className={className ? `subagent-avatar ${className}` : "subagent-avatar"}
      style={{ flexShrink: 0, display: "inline-block", verticalAlign: "middle" }}
    >
      {title && <title>{title}</title>}
      <rect x="1" y="1" width="14" height="14" rx="4.5" fill={palette.bg} />
      <rect
        x="1.5"
        y="1.5"
        width="13"
        height="13"
        rx="4"
        stroke={palette.accent}
        strokeOpacity="0.35"
        strokeWidth="1"
      />
      {palette.shape === 0 && (
        <path
          d="M8 3.6L9.15 6.85L12.4 8L9.15 9.15L8 12.4L6.85 9.15L3.6 8L6.85 6.85L8 3.6Z"
          fill={palette.fg}
        />
      )}
      {palette.shape === 1 && (
        <>
          <polygon points="8,3.6 12,5.9 12,10.1 8,12.4 4,10.1 4,5.9" fill={palette.fg} fillOpacity="0.92" />
          <circle cx="8" cy="8" r="1.65" fill={palette.accent} />
        </>
      )}
      {palette.shape === 2 && (
        <>
          <circle cx="8" cy="8" r="4.1" stroke={palette.fg} strokeWidth="1.5" />
          <circle cx="8" cy="8" r="1.6" fill={palette.fg} />
        </>
      )}
      {palette.shape === 3 && (
        <>
          <rect x="4.6" y="4.6" width="6.8" height="6.8" rx="1.6" transform="rotate(45 8 8)" fill={palette.fg} />
          <circle cx="8" cy="8" r="1.4" fill={palette.accent} />
        </>
      )}
    </svg>
  );
};
