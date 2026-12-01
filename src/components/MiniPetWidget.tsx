import React, { useState, useRef, useEffect } from "react";
import { PetSpeciesId, InstalledPetItem, PET_SPECIES_LIST } from "../types";
import { SendArrowIcon, XIcon, SparklesIcon } from "./Icons";
import { PetSprite } from "./PetSprite";
import { BuiltInPetAvatar, isBuiltInPetSpecies, type BuiltInPetState } from "./BuiltInPetAvatar";
import "./MiniPetWidget.css";

const MINI_PET_POSITION_KEY = "codex_mini_pet_position_v1";
const DRAG_THRESHOLD_PX = 5;

function MiniVoiceWaveIcon() {
  return (
    <svg width={14} height={14} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <path d="M3 6.5v3M6 4.2v7.6M9.5 3v10M13 6v4" />
    </svg>
  );
}

export interface MiniPetPosition {
  left: number;
  top: number;
}

export function clampMiniPetPosition(
  pos: MiniPetPosition,
  viewportWidth: number,
  viewportHeight: number,
  petWidth: number,
  petHeight: number
): MiniPetPosition {
  const margin = 12;
  const maxLeft = Math.max(margin, viewportWidth - petWidth - margin);
  const maxTop = Math.max(48, viewportHeight - petHeight - margin);
  return {
    left: Math.round(Math.max(margin, Math.min(pos.left, maxLeft))),
    top: Math.round(Math.max(48, Math.min(pos.top, maxTop))),
  };
}

function loadStoredMiniPetPosition(): MiniPetPosition | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(MINI_PET_POSITION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.left === "number" &&
      Number.isFinite(parsed.left) &&
      typeof parsed.top === "number" &&
      Number.isFinite(parsed.top)
    ) {
      return { left: parsed.left, top: parsed.top };
    }
  } catch {
    // ignore malformed storage
  }
  return null;
}

function saveStoredMiniPetPosition(pos: MiniPetPosition): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(MINI_PET_POSITION_KEY, JSON.stringify(pos));
    }
  } catch {
    // ignore storage quota failure
  }
}

export interface MiniPetWidgetProps {
  visible: boolean;
  species: PetSpeciesId;
  size?: number;
  visibility?: "always-visible" | "on-demand";
  isStreaming: boolean;
  status?: BuiltInPetState;
  pendingApprovalCount?: number;
  installedPets?: InstalledPetItem[];
  standalone?: boolean;
  onQuickPrompt: (prompt: string) => Promise<boolean | undefined> | boolean | undefined;
  onNewChat?: () => void;
  onOpenSettings?: (section: string) => void;
  onExpandedChange?: (expanded: boolean) => void;
  onClose: () => void;
}

export const MiniPetWidget: React.FC<MiniPetWidgetProps> = ({
  visible,
  species,
  size = 112,
  visibility = "always-visible",
  isStreaming,
  status,
  pendingApprovalCount = 0,
  installedPets = [],
  standalone = false,
  onQuickPrompt,
  onNewChat,
  onOpenSettings,
  onExpandedChange,
  onClose,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [promptText, setPromptText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [position, setPosition] = useState<MiniPetPosition | null>(
    standalone ? null : loadStoredMiniPetPosition()
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const avatarBtnRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const pending = useRef(false);
  const generation = useRef(0);
  const draftRef = useRef(promptText);
  const suppressNextClickRef = useRef(false);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  draftRef.current = promptText;

  // Effect 0: unmount generation & drag cleanup
  useEffect(() => () => {
    generation.current++;
    dragCleanupRef.current?.();
  }, []);

  // Effect 1: on-demand outside-click hide
  useEffect(() => {
    if (!visible) { setExpanded(false); return; }
    if (visibility !== "on-demand") return;
    const outside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) onClose();
    };
    document.addEventListener("click", outside);
    return () => document.removeEventListener("click", outside);
  }, [visible, visibility, onClose]);

  // Focus input whenever Quick Chat expands
  useEffect(() => {
    if (expanded) {
      const timer = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }
  }, [expanded]);

  // Notify standalone window wrapper when Quick Chat expands/collapses
  useEffect(() => {
    onExpandedChange?.(expanded);
  }, [expanded, onExpandedChange]);

  const baseWidth = Math.round(Math.max(80, Math.min(size, 224)));
  const baseHeight = Math.round(baseWidth * (208 / 192));

  // Keep dragged in-app position inside viewport bounds on window resize or size change
  useEffect(() => {
    if (standalone || !position || typeof window === "undefined") return;
    const reclamp = () => {
      setPosition((current) =>
        current
          ? clampMiniPetPosition(current, window.innerWidth, window.innerHeight, baseWidth, baseHeight)
          : null
      );
    };
    reclamp();
    window.addEventListener("resize", reclamp);
    return () => window.removeEventListener("resize", reclamp);
  }, [standalone, baseWidth, baseHeight, Boolean(position)]);

  if (!visible) return null;

  const currentInstalled = installedPets.find((p) => p.id === species);
  const fallbackMeta = PET_SPECIES_LIST.find((p) => p.id === species);
  const isBuiltIn = isBuiltInPetSpecies(species);
  const hasCustomSprite = Boolean(currentInstalled?.spritesheetDataUrl);
  const petName = currentInstalled?.displayName || fallbackMeta?.name || "宠物不可用";

  const effectiveState: BuiltInPetState =
    status && status !== "idle" ? status : isStreaming ? "running" : "idle";

  const clampedPos =
    !standalone && position && typeof window !== "undefined"
      ? clampMiniPetPosition(position, window.innerWidth, window.innerHeight, baseWidth, baseHeight)
      : null;

  const collapseQuickChat = (restoreFocus: boolean) => {
    setExpanded(false);
    if (restoreFocus) {
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => avatarBtnRef.current?.focus({ preventScroll: true }));
      } else {
        avatarBtnRef.current?.focus({ preventScroll: true });
      }
    }
  };

  const handleSend = async () => {
    const trimmed = promptText.trim();
    if (!trimmed || pending.current) return;
    pending.current = true;
    const version = generation.current;
    setSending(true); setSendError(null);
    try {
      const accepted = await onQuickPrompt(trimmed);
      if (version !== generation.current) return;
      if (accepted === true) {
        if (draftRef.current === promptText) { setPromptText(""); setExpanded(false); }
      } else {
        setSendError("发送结果未确认，输入已保留。请在会话中核对后再重试。");
      }
    } catch (error) {
      if (version === generation.current) setSendError(`发送失败，输入已保留：${String(error)}`);
    } finally {
      if (version === generation.current) { pending.current = false; setSending(false); }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229 || e.keyCode === 229) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!e.repeat) void handleSend();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      collapseQuickChat(true);
    }
  };

  const handleAvatarPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || typeof window === "undefined") return;
    dragCleanupRef.current?.();
    const startX = e.clientX;
    const startY = e.clientY;
    const rect = containerRef.current?.getBoundingClientRect();
    const originLeft = clampedPos?.left ?? (rect ? rect.right - baseWidth : window.innerWidth - baseWidth - 28);
    const originTop = clampedPos?.top ?? (rect ? rect.bottom - baseHeight : window.innerHeight - baseHeight - 22);
    let moved = false;
    let latestPos: MiniPetPosition | null = null;

    const onMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!moved && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
        moved = true;
        if (standalone) {
          suppressNextClickRef.current = true;
          cleanup();
          void import("@tauri-apps/api/window")
            .then(({ getCurrentWindow }) => getCurrentWindow().startDragging())
            .catch(() => {});
          return;
        }
        setDragging(true);
      }
      if (moved && !standalone) {
        latestPos = clampMiniPetPosition(
          { left: originLeft + dx, top: originTop + dy },
          window.innerWidth,
          window.innerHeight,
          baseWidth,
          baseHeight
        );
        setPosition(latestPos);
      }
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      dragCleanupRef.current = null;
    };

    const onUp = () => {
      cleanup();
      if (moved) {
        suppressNextClickRef.current = true;
        setDragging(false);
        if (latestPos && !standalone) {
          saveStoredMiniPetPosition(latestPos);
        }
        setTimeout(() => { suppressNextClickRef.current = false; }, 0);
      }
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const handleAvatarClick = () => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    setExpanded((prev) => !prev);
  };

  // Exact Official 26.1120 zh-CN status labels (avatarOverlay.status*)
  const badgeLabel =
    effectiveState === "waiting"
      ? pendingApprovalCount > 1
        ? `需要输入 (${pendingApprovalCount})`
        : "需要输入"
      : effectiveState === "running"
        ? "正在运行"
        : effectiveState === "waving"
          ? "就绪"
          : effectiveState === "failed"
            ? "已拦截"
            : null;

  const capsuleAlignLeft =
    Boolean(clampedPos) &&
    typeof window !== "undefined" &&
    clampedPos!.left + baseWidth / 2 < window.innerWidth / 2;
  const capsuleBelow = Boolean(clampedPos) && clampedPos!.top < 140;

  const containerStyle: React.CSSProperties | undefined = clampedPos
    ? {
        left: clampedPos.left,
        top: clampedPos.top,
        width: baseWidth,
      }
    : undefined;
  const hasDraft = Boolean(promptText.trim());

  return (
    <div
      ref={containerRef}
      className={`codex-mascot-container${clampedPos ? " is-draggable" : ""}${capsuleAlignLeft ? " capsule-align-left" : ""}${capsuleBelow ? " capsule-below" : ""}${dragging ? " is-dragging" : ""}${standalone ? " is-standalone" : ""}`}
      data-testid="codex-mascot-container"
      data-pet-status={effectiveState}
      data-standalone={standalone ? "true" : "false"}
      style={containerStyle}
    >
      {/* ── Quick Chat Capsule (Official 29bd17e50f11.css 40px / r=20px dual-theme glass) ── */}
      {expanded && (
        <div className="codex-quick-chat-shell">
          <div className="quick-chat-pill-bar" role="toolbar" aria-label="快捷聊天操作">
            {onNewChat && (
              <button
                id="mini-pet-new-chat"
                type="button"
                className="quick-chat-pill-btn"
                onClick={() => {
                  onNewChat();
                  collapseQuickChat(false);
                }}
              >
                新聊天
              </button>
            )}
            {onOpenSettings && (
              <button
                id="mini-pet-open-settings"
                type="button"
                className="quick-chat-pill-btn"
                title="迷你界面和智能伙伴设置"
                aria-label="迷你界面和智能伙伴设置"
                onClick={() => {
                  onOpenSettings("pets");
                  collapseQuickChat(false);
                }}
              >
                设置
              </button>
            )}
            <button
              id="mini-pet-hide"
              type="button"
              className="quick-chat-pill-btn"
              onClick={() => {
                collapseQuickChat(false);
                onClose();
              }}
            >
              收起
            </button>
          </div>

          <div
            className="codex-quick-chat-capsule"
            data-testid="codex-quick-chat-capsule"
            data-avatar-overlay-material-variant="quick-chat"
          >
            <div className="quick-chat-leading-icon" title={petName} aria-hidden="true">
              <SparklesIcon size={15} />
            </div>

            <input
              ref={inputRef}
              type="text"
              className="quick-chat-input"
              aria-label="随心输入"
              placeholder="随心输入"
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              onKeyDown={handleKeyDown}
            />

            <div className="quick-chat-actions">
              {!hasDraft && (
                <button
                  type="button"
                  className="quick-chat-voice-btn"
                  disabled
                  aria-disabled="true"
                  title="实时语音聊天暂不支持"
                  aria-label="开始语音聊天（暂不支持）"
                >
                  <MiniVoiceWaveIcon />
                </button>
              )}

              <button
                type="button"
                className={`quick-chat-send-btn ${hasDraft ? "ready" : "disabled"}`}
                onClick={handleSend}
                disabled={!hasDraft || sending}
                title="发送消息"
                aria-label="发送消息"
              >
                <SendArrowIcon size={14} />
              </button>

              <button
                type="button"
                className="quick-chat-icon-btn"
                onClick={() => collapseQuickChat(true)}
                title="收起快捷聊天 (Esc)"
                aria-label="收起快捷聊天 (Esc)"
              >
                <XIcon size={13} />
              </button>
            </div>
            {sendError && <span role="alert" className="quick-chat-error-alert">{sendError}</span>}
          </div>
        </div>
      )}

      {/* ── Mascot Button & Floating Activity Badge ── */}
      <div className="codex-mascot-wrapper">
        {/* Activity / Notification Badge */}
        {badgeLabel && (
          <button
            type="button"
            className={`mascot-notification-badge ${effectiveState}`}
            data-avatar-overlay-native-surface-id="mascot-badge"
            data-testid="mascot-status-badge"
            aria-label={`${badgeLabel}，打开快捷聊天`}
            onClick={() => setExpanded(true)}
            title={badgeLabel}
          >
            <span className="mascot-badge-dot" />
            <span className="mascot-badge-text">{badgeLabel}</span>
          </button>
        )}

        {/* The Sprite Character Button */}
        <button
          ref={avatarBtnRef}
          type="button"
          className={`codex-avatar-button${!hasCustomSprite && isBuiltIn ? " is-builtin" : ""}`}
          data-testid="avatar-mascot-button"
          aria-label={`${petName}快捷聊天`}
          aria-expanded={expanded}
          onPointerDown={handleAvatarPointerDown}
          onClick={handleAvatarClick}
          title={`${petName} · 点击打开快捷聊天，按住拖动位置`}
          style={{ width: baseWidth }}
        >
          {hasCustomSprite ? (
            <PetSprite
              spritesheetUrl={currentInstalled!.spritesheetDataUrl}
              spriteVersionNumber={currentInstalled!.spriteVersionNumber}
              size={baseWidth}
              state={effectiveState}
              respondToHover={!dragging}
              trackCursor={!dragging}
            />
          ) : isBuiltIn ? (
            <BuiltInPetAvatar
              species={species}
              size={baseWidth}
              state={effectiveState}
              respondToHover={!dragging}
              trackCursor={!dragging}
            />
          ) : (
            <div className="codex-avatar-fallback">
              {fallbackMeta ? <span className="avatar-fallback-emoji">{fallbackMeta.emoji}</span> : <span role="alert">宠物不可用</span>}
            </div>
          )}
          <div className="codex-mascot-ground-shadow" />
        </button>
      </div>
    </div>
  );
};
