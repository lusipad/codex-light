import React, { useEffect, useRef, useState } from "react";
import "./BuiltInPetAvatar.css";

export type BuiltInPetState =
  | "idle"
  | "running"
  | "waiting"
  | "jumping"
  | "failed"
  | "waving";

export interface BuiltInPetAvatarProps {
  species: string;
  size?: number;
  state?: BuiltInPetState;
  respondToHover?: boolean;
  trackCursor?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export function isBuiltInPetSpecies(species: string | null | undefined): species is "codex" | "rocky" {
  return species === "codex" || species === "rocky";
}

function renderEyeGlyphs(state: BuiltInPetState, palette: { eye: string; accent: string; alert: string }) {
  if (state === "jumping" || state === "waving") {
    return (
      <g className="builtin-pet-eyes" stroke={palette.eye} strokeWidth="3.2" strokeLinecap="round" fill="none">
        <path d="M36 47 Q40 42 44 47" />
        <path d="M52 47 Q56 42 60 47" />
      </g>
    );
  }
  if (state === "failed") {
    return (
      <g className="builtin-pet-eyes" stroke={palette.alert} strokeWidth="3" strokeLinecap="round">
        <path d="M37 42 L43 48 M43 42 L37 48" />
        <path d="M53 42 L59 48 M59 42 L53 48" />
      </g>
    );
  }
  const color = state === "waiting" ? "#fbbf24" : palette.eye;
  return (
    <g className="builtin-pet-eyes">
      <g className="builtin-pet-blink">
        <rect x="37" y="42" width="6" height="7" rx="2.2" fill={color} />
        <rect x="53" y="42" width="6" height="7" rx="2.2" fill={color} />
        <rect x="38.5" y="43" width="2" height="2" rx="1" fill="#ffffff" opacity="0.85" />
        <rect x="54.5" y="43" width="2" height="2" rx="1" fill="#ffffff" opacity="0.85" />
      </g>
    </g>
  );
}

function CodexSpiritSvg({ state }: { state: BuiltInPetState }) {
  const palette = { eye: "#5eead4", accent: "#60a5fa", alert: "#f87171" };
  return (
    <svg className="builtin-pet-svg" viewBox="0 0 96 104" fill="none" aria-hidden="true">
      {/* Amber waiting halo */}
      <ellipse
        className="builtin-pet-halo"
        cx="48"
        cy="47"
        rx="37"
        ry="31"
        stroke="#f59e0b"
        strokeWidth="2.5"
        strokeDasharray="6 5"
      />

      {/* Running code sparks */}
      <g className="builtin-pet-sparks">
        <rect x="20" y="10" width="5" height="5" rx="1.5" fill="#38bdf8" />
        <rect x="72" y="12" width="4" height="4" rx="1" fill="#818cf8" />
        <path d="M45 8 L48 3 L51 8 L48 13 Z" fill="#67e8f9" />
      </g>

      {/* Waving celebration sparks */}
      <g className="builtin-pet-wave-sparks">
        <path d="M77 20 L80 15 L83 20 L80 25 Z" fill="#4ade80" />
        <rect x="16" y="18" width="4.5" height="4.5" rx="1.5" fill="#38bdf8" />
      </g>

      <g className="builtin-pet-body">
        {/* Left & right little arms */}
        <path
          d="M27 66 C20 68 18 75 22 79 C25 81 30 78 32 74"
          fill="#2563eb"
          stroke="#0f172a"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <g className="builtin-pet-arm-right">
          <path
            d="M69 66 C76 64 81 58 78 53 C75 50 70 54 67 60"
            fill="#2563eb"
            stroke="#0f172a"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>

        {/* Little feet */}
        <rect x="35" y="83" width="9" height="10" rx="4" fill="#1d4ed8" stroke="#0f172a" strokeWidth="3" />
        <rect x="52" y="83" width="9" height="10" rx="4" fill="#1d4ed8" stroke="#0f172a" strokeWidth="3" />

        {/* Torso with prompt emblem */}
        <rect x="30" y="61" width="36" height="26" rx="11" fill="#3b82f6" stroke="#0f172a" strokeWidth="3" />
        <rect x="34" y="64" width="28" height="7" rx="3.5" fill="#60a5fa" opacity="0.55" />
        <path d="M40 73 L44 76 L40 79" stroke="#e0f2fe" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="48" y1="79" x2="55" y2="79" stroke="#e0f2fe" strokeWidth="2.4" strokeLinecap="round" />

        {/* Fluffy cloud-hood head silhouette */}
        <path
          d="M24 44 C17 42 15 32 21 26 C22 18 31 14 39 17 C43 11 54 11 59 17 C67 14 75 19 75 27 C81 32 79 43 72 46 C73 56 66 64 56 64 L40 64 C30 64 23 56 24 44 Z"
          fill="#4f86f7"
          stroke="#0f172a"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        {/* Crisp top highlight puffs */}
        <path
          d="M30 23 C33 19 40 18 45 20 C49 16 57 17 61 21"
          stroke="#93c5fd"
          strokeWidth="3.2"
          strokeLinecap="round"
          opacity="0.85"
        />

        {/* Dark glass visor */}
        <rect x="29" y="31" width="38" height="27" rx="10" fill="#0f172a" stroke="#1e293b" strokeWidth="2" />
        <rect x="32" y="33.5" width="16" height="3.2" rx="1.6" fill="#334155" opacity="0.7" />

        {/* Running scan bar inside visor */}
        {state === "running" && (
          <rect
            className="builtin-pet-visor-scan"
            x="40"
            y="52"
            width="16"
            height="2.6"
            rx="1.3"
            fill="#38bdf8"
          />
        )}

        {/* Cheek highlights in happy states */}
        {(state === "jumping" || state === "waving") && (
          <g fill="#f472b6" opacity="0.55">
            <rect x="32" y="50" width="5" height="2.6" rx="1.3" />
            <rect x="59" y="50" width="5" height="2.6" rx="1.3" />
          </g>
        )}

        {renderEyeGlyphs(state, palette)}
      </g>
    </svg>
  );
}

function RockySpiritSvg({ state }: { state: BuiltInPetState }) {
  const palette = { eye: "#6ee7b7", accent: "#34d399", alert: "#f87171" };
  const crystalColor = state === "waiting" ? "#fbbf24" : state === "failed" ? "#f87171" : state === "running" ? "#38bdf8" : "#34d399";
  return (
    <svg className="builtin-pet-svg" viewBox="0 0 96 104" fill="none" aria-hidden="true">
      {/* Amber waiting halo */}
      <ellipse
        className="builtin-pet-halo"
        cx="48"
        cy="50"
        rx="36"
        ry="30"
        stroke="#f59e0b"
        strokeWidth="2.5"
        strokeDasharray="6 5"
      />

      {/* Running sparks */}
      <g className="builtin-pet-sparks">
        <path d="M48 4 L51 10 L48 15 L45 10 Z" fill="#38bdf8" />
        <rect x="23" y="15" width="4" height="4" rx="1" fill="#34d399" />
        <rect x="69" y="15" width="4" height="4" rx="1" fill="#38bdf8" />
      </g>

      {/* Waving celebration sparks */}
      <g className="builtin-pet-wave-sparks">
        <path d="M75 21 L78 16 L81 21 L78 26 Z" fill="#34d399" />
        <rect x="17" y="21" width="4" height="4" rx="1" fill="#fbbf24" />
      </g>

      <g className="builtin-pet-body">
        {/* Top crystal sprout */}
        <path d="M48 11 L55 24 L48 27 L41 24 Z" fill={crystalColor} stroke="#0f172a" strokeWidth="2.8" strokeLinejoin="round" />
        <path d="M36 18 L42 26 L36 28 L33 23 Z" fill={crystalColor} opacity="0.85" stroke="#0f172a" strokeWidth="2.4" strokeLinejoin="round" />

        {/* Stone feet */}
        <rect x="33" y="81" width="11" height="11" rx="3.5" fill="#475569" stroke="#0f172a" strokeWidth="3" />
        <rect x="52" y="81" width="11" height="11" rx="3.5" fill="#475569" stroke="#0f172a" strokeWidth="3" />

        {/* Left arm */}
        <path
          d="M24 58 L16 67 L22 73 L28 66"
          fill="#64748b"
          stroke="#0f172a"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* Right arm (waves in waiting / waving) */}
        <g className="builtin-pet-arm-right">
          <path
            d="M72 58 L80 50 L76 44 L68 52"
            fill="#64748b"
            stroke="#0f172a"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </g>

        {/* Faceted granite body */}
        <path
          d="M27 32 L38 24 L58 24 L69 32 L74 52 L69 76 L58 84 L38 84 L27 76 L22 52 Z"
          fill="#64748b"
          stroke="#0f172a"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        {/* Facet bevels */}
        <path d="M38 26 L58 26 L66 33 L30 33 Z" fill="#94a3b8" opacity="0.7" />
        <path d="M29 73 L38 81 L58 81 L67 73 L63 67 L33 67 Z" fill="#475569" opacity="0.75" />

        {/* Recessed dark face plate */}
        <rect x="30" y="35" width="36" height="25" rx="7" fill="#0f172a" stroke="#1e293b" strokeWidth="2" />

        {state === "running" && (
          <rect
            className="builtin-pet-visor-scan"
            x="40"
            y="54"
            width="16"
            height="2.5"
            rx="1.25"
            fill="#34d399"
          />
        )}

        {/* Tiny pebble badge on lower torso */}
        <rect x="43" y="68" width="10" height="4" rx="2" fill={crystalColor} opacity="0.85" />

        {renderEyeGlyphs(state, palette)}
      </g>
    </svg>
  );
}

export const BuiltInPetAvatar: React.FC<BuiltInPetAvatarProps> = ({
  species,
  size = 112,
  state = "idle",
  respondToHover = true,
  trackCursor = false,
  className = "",
  style,
}) => {
  const [hovered, setHovered] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const latestPointRef = useRef<{ x: number; y: number } | null>(null);

  const normalizedSpecies = species === "rocky" ? "rocky" : "codex";
  const resolvedState: BuiltInPetState =
    respondToHover && hovered && state === "idle" ? "jumping" : state;
  const width = Math.round(Math.max(32, Math.min(size, 240)));
  const height = Math.round(width * (208 / 192));

  useEffect(() => {
    if (!trackCursor || resolvedState !== "idle" || typeof window === "undefined") {
      if (rootRef.current) {
        rootRef.current.style.setProperty("--pet-look-x", "0px");
        rootRef.current.style.setProperty("--pet-look-y", "0px");
      }
      return;
    }

    const flush = () => {
      rafRef.current = null;
      const point = latestPointRef.current;
      const node = rootRef.current;
      if (!point || !node) return;
      const rect = node.getBoundingClientRect();
      const dx = point.x - (rect.left + rect.width / 2);
      const dy = point.y - (rect.top + rect.height / 2);
      const dist = Math.hypot(dx, dy);
      if (dist > 14 && dist < 420) {
        const scale = Math.min(1, dist / 140);
        const lx = Math.max(-2.8, Math.min(2.8, (dx / dist) * 2.8 * scale));
        const ly = Math.max(-2.0, Math.min(2.0, (dy / dist) * 2.0 * scale));
        node.style.setProperty("--pet-look-x", `${lx.toFixed(2)}px`);
        node.style.setProperty("--pet-look-y", `${ly.toFixed(2)}px`);
      } else {
        node.style.setProperty("--pet-look-x", "0px");
        node.style.setProperty("--pet-look-y", "0px");
      }
    };

    const onMove = (event: MouseEvent) => {
      latestPointRef.current = { x: event.clientX, y: event.clientY };
      if (rafRef.current === null && typeof window.requestAnimationFrame === "function") {
        rafRef.current = window.requestAnimationFrame(flush);
      }
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", onMove);
      if (rafRef.current !== null && typeof window.cancelAnimationFrame === "function") {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [trackCursor, resolvedState]);

  return (
    <div
      ref={rootRef}
      className={`builtin-pet-avatar ${className}`.trim()}
      data-testid="builtin-pet-avatar"
      data-pet-species={normalizedSpecies}
      data-pet-state={resolvedState}
      style={{ width, height, ...style }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {normalizedSpecies === "rocky" ? (
        <RockySpiritSvg state={resolvedState} />
      ) : (
        <CodexSpiritSvg state={resolvedState} />
      )}
    </div>
  );
};
