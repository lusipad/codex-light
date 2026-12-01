import React, { useId, useRef, useState } from "react";
import {
  FolderIcon,
  BellIcon,
  SettingsIcon,
  SparklesIcon,
  ArchiveIcon,
  EllipsisIcon,
  ClockIcon,
  GlobeIcon,
  ImageIcon,
  CloudIcon,
  BookOpenIcon,
  GptIcon,
  ChevronRightIcon,
  PinIcon,
} from "./Icons";
import { MainViewRoute } from "../types";
import type { AccountReadResult } from "../config";
import "./NavigationRail.css";

const KNOWN_RAIL_PLAN_LABELS: Record<string, string> = {
  free: "Free",
  plus: "Plus",
  prolite: "Pro 100",
  pro: "Pro",
  promax: "Pro 500",
  go: "Go",
  team: "Team",
  business: "Business",
  enterprise: "Enterprise",
  edu: "Edu",
  education: "Edu",
  edu_plus: "Edu Plus",
  edu_pro: "Edu Pro",
};

function formatRailPlanLabel(planType: string | null | undefined): string | null {
  const normalized = planType?.trim();
  if (!normalized) return null;
  return KNOWN_RAIL_PLAN_LABELS[normalized.toLowerCase()] ?? normalized;
}

function RailPersonalizationIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="8" cy="8" r="5.5" />
      <path d="M8 4.8v1.6M8 9.6v1.6M4.8 8h1.6M9.6 8h1.6" />
    </svg>
  );
}

function RailLogoutIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6.2 2.8H4.2A1.4 1.4 0 0 0 2.8 4.2v7.6a1.4 1.4 0 0 0 1.4 1.4h2" />
      <path d="M10.2 5.2 13 8l-2.8 2.8" />
      <path d="M13 8H6.5" />
    </svg>
  );
}

function RailHomeIcon({ filled }: { filled: boolean }) {
  return filled ? (
    <svg width={20} height={20} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M9.06 2.68a1.5 1.5 0 0 1 1.88 0l5.5 4.46c.35.29.56.72.56 1.17v7.19A1.5 1.5 0 0 1 15.5 17h-3.25a.75.75 0 0 1-.75-.75v-3.5a1.5 1.5 0 0 0-3 0v3.5a.75.75 0 0 1-.75.75H4.5A1.5 1.5 0 0 1 3 15.5V8.31c0-.45.21-.88.56-1.17l5.5-4.46Z" />
    </svg>
  ) : (
    <svg width={20} height={20} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 8.6 10 3.4l6.5 5.2v6.9a1.2 1.2 0 0 1-1.2 1.2h-3.3v-4.2a2 2 0 0 0-4 0v4.2H4.7a1.2 1.2 0 0 1-1.2-1.2V8.6Z" />
    </svg>
  );
}

function RailSpaceIcon() {
  return (
    <svg width={20} height={20} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6.2 6.2V4.8A1.8 1.8 0 0 1 8 3h6.2A1.8 1.8 0 0 1 16 4.8v7.6a1.8 1.8 0 0 1-1.8 1.8H13" />
      <rect x="4" y="6.2" width="9.2" height="10.8" rx="1.8" />
    </svg>
  );
}

function RailScheduledIcon() {
  return (
    <svg width={20} height={20} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.4" y="4.4" width="13.2" height="12.2" rx="2.4" />
      <path d="M7 2.8v2.6M13 2.8v2.6" />
      <path d="m7.6 11 1.7 1.7 3.3-3.5" />
    </svg>
  );
}

function RailPluginsIcon() {
  return (
    <svg width={20} height={20} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8.25031 1.46094C12.2175 1.46116 14.7053 4.56317 14.4573 8.11328C14.3646 9.44154 13.6395 10.4315 12.6556 10.834C11.7842 11.1903 10.7744 11.0568 9.95637 10.3848C9.43406 10.8255 8.8274 11.1141 8.19465 11.167C7.46206 11.2281 6.74478 10.9691 6.16535 10.3672L6.16145 10.3623C6.16145 10.3623 6.15859 10.3586 6.15656 10.3564C6.15204 10.3517 6.14556 10.344 6.13703 10.335C6.11976 10.3167 6.09427 10.29 6.06281 10.2568C5.9996 10.1901 5.90986 10.0966 5.80793 9.98926C5.60368 9.77412 5.34664 9.50307 5.1341 9.28125C4.86457 8.99958 4.87183 8.55158 5.15363 8.28027L5.31672 8.12207L4.72004 7.50195C4.5193 7.29309 4.52604 6.96077 4.73469 6.75977C4.94359 6.55869 5.27678 6.56454 5.47785 6.77344L6.07453 7.39355L7.51789 6.00391L6.92121 5.38379C6.72021 5.17497 6.72621 4.8427 6.93488 4.6416C7.14378 4.44052 7.47697 4.44638 7.67805 4.65527L8.27473 5.27539L8.44465 5.1123C8.72754 4.84001 9.17872 4.85048 9.44953 5.13477L10.4808 6.21777C11.074 6.8285 11.3084 7.55474 11.2132 8.28613C11.1518 8.75707 10.9544 9.20384 10.6683 9.60938C11.1897 10.0141 11.7752 10.0597 12.2581 9.8623C12.8307 9.6281 13.3423 9.01591 13.4105 8.04004C13.6191 5.05211 11.5645 2.51194 8.25031 2.51172C5.3194 2.51172 2.78634 4.7507 2.58918 7.57031C2.36888 10.7251 4.6005 13.3876 7.99836 13.3877C9.02878 13.3877 10.0514 13.1687 10.8314 12.7041C11.0805 12.5558 11.4027 12.6377 11.5511 12.8867C11.6992 13.1357 11.6174 13.4581 11.3685 13.6064C10.3813 14.1943 9.15795 14.4375 7.99836 14.4375C3.956 14.4374 1.28142 11.2234 1.54133 7.49805C1.77976 4.08387 4.81315 1.46094 8.25031 1.46094ZM6.12727 8.80176C6.27942 8.9613 6.43614 9.12597 6.56965 9.2666C6.67197 9.37438 6.76112 9.46823 6.82453 9.53516C6.856 9.56836 6.88138 9.59493 6.89875 9.61328L6.9261 9.6416C7.2937 10.0219 7.7023 10.154 8.10774 10.1201C8.52986 10.0848 8.998 9.86387 9.43293 9.44531C9.87269 9.02201 10.1181 8.56488 10.1722 8.14941C10.2235 7.75361 10.1099 7.34127 9.72492 6.94629L9.72102 6.94238L8.9261 6.10742L6.12727 8.80176Z"
        fill="currentColor"
      />
    </svg>
  );
}

function RailCodeReviewIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M4.3335 1.97461C5.45187 1.97461 6.35889 2.88162 6.35889 4C6.35889 4.93645 5.72235 5.72243 4.85889 5.9541V10.0449C5.72247 10.2765 6.35889 11.0635 6.35889 12C6.35889 13.1184 5.45187 14.0254 4.3335 14.0254C3.21512 14.0254 2.30811 13.1184 2.30811 12C2.30811 11.0635 2.94452 10.2765 3.80811 10.0449V5.9541C2.94465 5.72243 2.30811 4.93645 2.30811 4C2.30811 2.88162 3.21512 1.97461 4.3335 1.97461ZM4.3335 11.0254C3.79502 11.0254 3.35889 11.4615 3.35889 12C3.35889 12.5385 3.79502 12.9746 4.3335 12.9746C4.87197 12.9746 5.30811 12.5385 5.30811 12C5.30811 11.4615 4.87197 11.0254 4.3335 11.0254ZM4.3335 3.02539C3.79502 3.02539 3.35889 3.46152 3.35889 4C3.35889 4.53848 3.79502 4.97461 4.3335 4.97461C4.87197 4.97461 5.30811 4.53848 5.30811 4C5.30811 3.46152 4.87197 3.02539 4.3335 3.02539Z"
        fill="currentColor"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12.0005 9.97461C13.1186 9.97487 14.0259 10.8818 14.0259 12C14.0259 13.1182 13.1186 14.0251 12.0005 14.0254C10.8821 14.0254 9.9751 13.1184 9.9751 12C9.9751 10.8816 10.8821 9.97461 12.0005 9.97461ZM12.0005 11.0254C11.462 11.0254 11.0259 11.4615 11.0259 12C11.0259 12.5385 11.462 12.9746 12.0005 12.9746C12.5387 12.9743 12.9751 12.5383 12.9751 12C12.9751 11.4617 12.5387 11.0257 12.0005 11.0254Z"
        fill="currentColor"
      />
      <path
        d="M8.96143 2.2959C9.16626 2.09106 9.49854 2.09143 9.70361 2.2959C9.90864 2.50092 9.90864 2.83306 9.70361 3.03809L9.26709 3.47461H10.1343C11.4547 3.47494 12.5256 4.54575 12.5259 5.86621V8.25098C12.5258 8.54073 12.2902 8.7761 12.0005 8.77637C11.7107 8.77619 11.4761 8.54079 11.4761 8.25098V5.86621C11.4758 5.12564 10.8748 4.52572 10.1343 4.52539H9.26611L9.70361 4.96289C9.90864 5.16792 9.90864 5.50005 9.70361 5.70508C9.49856 5.90975 9.16633 5.90998 8.96143 5.70508L7.74658 4.48926C7.47688 4.21913 7.47665 3.7817 7.74658 3.51172L8.96143 2.2959Z"
        fill="currentColor"
      />
    </svg>
  );
}

type ExploreItemId =
  | "review"
  | "projects"
  | "sites"
  | "images"
  | "gpts"
  | "cloud-environments"
  | "inbox"
  | "archive";

const EXPLORE_PIN_STORAGE_KEY = "codex_nav_rail_pinned_explore_v1";
const DEFAULT_PINNED_EXPLORE_IDS: ExploreItemId[] = ["review"];
const VALID_EXPLORE_IDS = new Set<ExploreItemId>([
  "review",
  "projects",
  "sites",
  "images",
  "gpts",
  "cloud-environments",
  "inbox",
  "archive",
]);

function readPinnedExploreIds(): ExploreItemId[] {
  try {
    if (typeof localStorage === "undefined") return [...DEFAULT_PINNED_EXPLORE_IDS];
    const raw = localStorage.getItem(EXPLORE_PIN_STORAGE_KEY);
    if (raw === null) return [...DEFAULT_PINNED_EXPLORE_IDS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_PINNED_EXPLORE_IDS];
    const unique: ExploreItemId[] = [];
    for (const entry of parsed) {
      if (typeof entry === "string" && VALID_EXPLORE_IDS.has(entry as ExploreItemId) && !unique.includes(entry as ExploreItemId)) {
        unique.push(entry as ExploreItemId);
      }
    }
    return unique;
  } catch {
    return [...DEFAULT_PINNED_EXPLORE_IDS];
  }
}

export interface NavigationRailProps {
  activeRoute: MainViewRoute;
  sidebarCollapsed: boolean;
  unreadInboxCount: number;
  appServerConnected: boolean;
  accountInfo?: AccountReadResult | null;
  petVisible?: boolean;
  petToggleShortcut?: string;
  onTogglePet?: () => void;
  onToggleSidebar: () => void;
  onNavigate: (route: MainViewRoute) => void;
  onOpenUsage: () => void;
  onOpenPersonalization?: () => void;
  onLogout?: () => void;
  onCommand: (command: string) => void;
}

export const NavigationRail: React.FC<NavigationRailProps> = ({
  activeRoute,
  unreadInboxCount,
  appServerConnected,
  accountInfo,
  petVisible = false,
  petToggleShortcut = "Alt+Win+P",
  onTogglePet,
  onNavigate,
  onOpenUsage,
  onOpenPersonalization,
  onLogout,
  onCommand,
}) => {
  const instanceId = useId().replace(/:/g, "");
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const keyboardOpenRef = useRef(false);
  const helpRef = useRef<HTMLDivElement>(null);
  const helpTriggerRef = useRef<HTMLButtonElement>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpPosition, setHelpPosition] = useState({ left: 0, bottom: 8 });
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const initialPinnedRef = useRef<ExploreItemId[] | null>(null);
  if (initialPinnedRef.current === null) {
    initialPinnedRef.current = readPinnedExploreIds();
  }
  const [pinnedExploreIds, setPinnedExploreIds] = useState<ExploreItemId[]>(initialPinnedRef.current);
  const [menuPosition, setMenuPosition] = useState<{
    left: number;
    top?: number;
    bottom?: number;
  }>({ left: 0 });
  const account = appServerConnected ? accountInfo?.account : null;
  const identity = account?.type === "chatgpt"
    ? account.email?.trim() || "个人资料"
    : account?.type === "apiKey"
      ? "已通过 API 密钥登录"
      : account?.type === "amazonBedrock"
        ? "已使用 Amazon Bedrock 登录"
        : null;
  const hasIdentity = account?.type === "chatgpt" && Boolean(account.email?.trim());
  const avatar = hasIdentity && account?.type === "chatgpt" && account.email?.trim()
    ? account.email.trim()[0].toUpperCase()
    : null;
  const planLabel = account?.type === "chatgpt" ? formatRailPlanLabel(account.planType) : null;

  const togglePinExploreItem = (id: ExploreItemId) => {
    setPinnedExploreIds((previous) => {
      const next = previous.includes(id)
        ? previous.filter((entry) => entry !== id)
        : [...previous, id];
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(EXPLORE_PIN_STORAGE_KEY, JSON.stringify(next));
        }
      } catch {
        // Ignore storage quota / privacy mode errors.
      }
      return next;
    });
  };

  const clampMenuPosition = (trigger: HTMLButtonElement, profile: boolean, popover?: HTMLElement | null) => {
    const rect = trigger.getBoundingClientRect();
    const margin = 8;
    const viewportHeight = typeof window !== "undefined" && Number.isFinite(window.innerHeight) ? window.innerHeight : 900;
    const viewportWidth = typeof window !== "undefined" && Number.isFinite(window.innerWidth) ? window.innerWidth : 1280;
    const measured = typeof popover?.getBoundingClientRect === "function" ? popover.getBoundingClientRect() : null;
    const menuWidth = measured && measured.width > 0 ? measured.width : 242;
    const menuHeight = measured && measured.height > 0 ? measured.height : (profile ? 220 : 340);
    const left = Math.max(margin, Math.min(rect.right + 8, viewportWidth - menuWidth - margin));
    if (profile) {
      const maxBottom = Math.max(margin, viewportHeight - Math.min(menuHeight, viewportHeight - margin * 2) - margin);
      const bottom = Math.max(margin, Math.min(viewportHeight - rect.top + 4, maxBottom));
      return { left, bottom };
    }
    const maxTop = Math.max(margin, viewportHeight - Math.min(menuHeight, viewportHeight - margin * 2) - margin);
    const top = Math.max(margin, Math.min(rect.top, maxTop));
    return { left, top };
  };

  const positionMenu = (event: React.SyntheticEvent<HTMLButtonElement>, profile: boolean) => {
    const target = event.currentTarget.getAttribute?.("popovertarget");
    const popover = target ? document.getElementById(target) : null;
    setMenuPosition(clampMenuPosition(event.currentTarget, profile, popover));
  };

  const handleTriggerKeys = (event: React.KeyboardEvent<HTMLButtonElement>, profile: boolean) => {
    if (["Enter", " "].includes(event.key)) {
      keyboardOpenRef.current = true;
      positionMenu(event, profile);
      return;
    }
    if (event.key !== "ArrowDown") return;
    event.preventDefault();
    keyboardOpenRef.current = true;
    positionMenu(event, profile);
    const target = event.currentTarget.getAttribute("popovertarget");
    const popover = target ? document.getElementById(target) : null;
    if (popover?.matches(":popover-open")) {
      popover.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    } else {
      popover?.showPopover();
    }
  };

  const closePopover = (element: HTMLElement) => {
    const popover = element.closest?.("[popover]") as HTMLElement | null;
    if (popover?.matches?.(":popover-open")) {
      popover.hidePopover?.();
    }
  };

  const openHelp = (trigger: HTMLButtonElement, keyboard: boolean) => {
    const popover = helpRef.current;
    if (!popover) return;
    if (!popover.matches?.(":popover-open")) {
      popover.showPopover?.();
    }
    const rect = trigger.getBoundingClientRect();
    const menu = popover.getBoundingClientRect();
    const left = rect.right + 4 + menu.width <= window.innerWidth - 8
      ? rect.right + 4 : rect.left - menu.width - 4;
    setHelpPosition({
      left: Math.max(8, Math.min(left, window.innerWidth - menu.width - 8)),
      bottom: Math.max(8, Math.min(window.innerHeight - rect.bottom, window.innerHeight - menu.height - 8)),
    });
    setHelpOpen(true);
    if (keyboard) popover.querySelector<HTMLButtonElement>("button")?.focus();
  };

  const closeHelp = (returnFocus: boolean) => {
    if (helpRef.current?.matches?.(":popover-open")) {
      helpRef.current.hidePopover?.();
    }
    setHelpOpen(false);
    if (returnFocus) helpTriggerRef.current?.focus();
  };

  const selectHelp = (command: string) => {
    closeHelp(false);
    const profilePopover = document.getElementById(`${instanceId}-profile`);
    if (profilePopover?.matches?.(":popover-open")) {
      profilePopover.hidePopover?.();
    }
    // Preserve a visible return target before opening a modal or leaving the app.
    triggerRefs.current.profile?.focus({ preventScroll: true });
    onCommand(command);
  };

  const handleHelpKeys = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowLeft" || event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeHelp(true);
      return;
    }
    if (event.key === "Tab") {
      event.stopPropagation();
      closeHelp(false);
      const profilePopover = document.getElementById(`${instanceId}-profile`);
      if (profilePopover?.matches?.(":popover-open")) {
        profilePopover.hidePopover?.();
      }
      return;
    }
    event.stopPropagation();
    handleMenuKeys(event);
  };

  const handleMenuKeys = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowRight" && helpTriggerRef.current && document.activeElement === helpTriggerRef.current) {
      event.preventDefault();
      openHelp(helpTriggerRef.current, true);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (event.currentTarget.matches?.(":popover-open")) {
        event.currentTarget.hidePopover?.();
      }
      triggerRefs.current[event.currentTarget.id === `${instanceId}-profile` ? "profile" : "more"]?.focus({ preventScroll: true });
      return;
    }
    if (event.key === "Tab") {
      if (event.currentTarget.matches?.(":popover-open")) {
        event.currentTarget.hidePopover?.();
      }
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        ':scope > button:not(:disabled), :scope > .nav-rail-explore-row > button[role="menuitem"]:not(:disabled)'
      )
    );
    if (!buttons.length) return;
    event.preventDefault();
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "Home"
      ? 0
      : event.key === "End"
        ? buttons.length - 1
        : event.key === "ArrowDown"
          ? (current + 1 + buttons.length) % buttons.length
          : current < 0 ? buttons.length - 1 : (current - 1 + buttons.length) % buttons.length;
    buttons[next].focus();
  };

  const handleToggle = (event: React.SyntheticEvent<HTMLElement>, key: string) => {
    const nativeEvent = event.nativeEvent as ToggleEvent;
    const popover = event.currentTarget;
    if (nativeEvent.newState === "open") {
      setOpenMenu(key);
      const trigger = triggerRefs.current[key];
      if (trigger && typeof popover.getBoundingClientRect === "function") {
        setMenuPosition(clampMenuPosition(trigger, key === "profile", popover));
      }
      if (keyboardOpenRef.current) {
        requestAnimationFrame(() => {
          if (popover.matches(":popover-open") && (document.activeElement === triggerRefs.current[key] || popover.contains(document.activeElement))) {
            popover.querySelector<HTMLButtonElement>('button[role="menuitem"]:not(:disabled), button:not(:disabled)')?.focus();
          }
        });
      }
    } else {
      setOpenMenu((current) => current === key ? null : current);
      if (key === "profile") closeHelp(false);
    }
    keyboardOpenRef.current = false;
  };

  const routeButton = (
    route: MainViewRoute,
    title: string,
    icon: React.ReactNode,
    active = activeRoute === route,
    badgeDot = false,
    key?: string
  ) => (
    <button
      key={key}
      type="button"
      className={`nav-rail-btn ${active ? "active" : ""}`}
      onClick={() => onNavigate(route)}
      aria-label={title}
      aria-pressed={active}
      title={title}
      data-tooltip={title}
      data-tooltip-placement="right"
    >
      {icon}
      {badgeDot && <span className="nav-rail-badge-dot" aria-hidden="true" />}
    </button>
  );

  const exploreItems: Array<{
    id: ExploreItemId;
    route: MainViewRoute;
    label: string;
    menuIcon: React.ReactNode;
    railIcon: React.ReactNode;
    badge?: number;
    matchesRoute: (route: MainViewRoute) => boolean;
  }> = [
    {
      id: "review",
      route: "code-review",
      label: "代码审查",
      menuIcon: <RailCodeReviewIcon size={16} />,
      railIcon: <RailCodeReviewIcon size={20} />,
      matchesRoute: (route) => route === "code-review" || route === "review",
    },
    {
      id: "projects",
      route: "projects",
      label: "项目",
      menuIcon: <FolderIcon size={16} />,
      railIcon: <FolderIcon size={18} />,
      matchesRoute: (route) => route === "projects",
    },
    {
      id: "sites",
      route: "sites",
      label: "Sites 托管",
      menuIcon: <GlobeIcon size={16} />,
      railIcon: <GlobeIcon size={18} />,
      matchesRoute: (route) => route === "sites",
    },
    {
      id: "images",
      route: "images",
      label: "图像中心",
      menuIcon: <ImageIcon size={16} />,
      railIcon: <ImageIcon size={18} />,
      matchesRoute: (route) => route === "images",
    },
    {
      id: "gpts",
      route: "gpts",
      label: "GPTs 探索与迁移",
      menuIcon: <GptIcon size={16} />,
      railIcon: <GptIcon size={18} />,
      matchesRoute: (route) => route === "gpts",
    },
    {
      id: "cloud-environments",
      route: "cloud-environments",
      label: "云开发环境",
      menuIcon: <CloudIcon size={16} />,
      railIcon: <CloudIcon size={18} />,
      matchesRoute: (route) => route === "cloud-environments" || route === "cloud-create",
    },
    {
      id: "inbox",
      route: "inbox",
      label: "收件箱",
      menuIcon: <BellIcon size={16} />,
      railIcon: <BellIcon size={18} />,
      badge: unreadInboxCount,
      matchesRoute: (route) => route === "inbox",
    },
    {
      id: "archive",
      route: "archive",
      label: "已归档的聊天",
      menuIcon: <ArchiveIcon size={16} />,
      railIcon: <ArchiveIcon size={18} />,
      matchesRoute: (route) => route === "archive",
    },
  ];

  const pinnedExploreItems = pinnedExploreIds
    .map((id) => exploreItems.find((item) => item.id === id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const homeActive = activeRoute === "home"
    || activeRoute === "thread"
    || activeRoute === "chatgpt-thread"
    || activeRoute === "cloud-draft"
    || activeRoute === "cloud-new-chat";
  const exploreActive = exploreItems.some(
    (item) => !pinnedExploreIds.includes(item.id) && item.matchesRoute(activeRoute)
  );

  return (
    <nav className="codex-nav-rail" aria-label="应用导航">
      <div className="nav-rail-top">
        {routeButton("home", "首页", <RailHomeIcon filled={homeActive} />, homeActive, unreadInboxCount > 0)}
        {routeButton("library", "Space", <RailSpaceIcon />, activeRoute === "library" || activeRoute === "library-file")}
        {routeButton("scheduled", "定时任务", <RailScheduledIcon />)}
        {routeButton("plugins", "插件", <RailPluginsIcon />, activeRoute === "plugins" || activeRoute === "skills")}
        <button
          ref={(node) => { triggerRefs.current.more = node; }}
          type="button"
          className={`nav-rail-btn ${exploreActive ? "active" : ""}`}
          aria-label="探索"
          aria-haspopup="menu"
          aria-expanded={openMenu === "more"}
          title="探索"
          data-tooltip="探索"
          data-tooltip-placement="right"
          onClick={(event) => positionMenu(event, false)}
          onPointerDown={() => { keyboardOpenRef.current = false; }}
          onKeyDown={(event) => handleTriggerKeys(event, false)}
          {...({ popovertarget: `${instanceId}-more` } as any)}
        >
          <EllipsisIcon size={18} />
        </button>
        {pinnedExploreItems.length > 0 && (
          <div className="nav-rail-divider" role="separator" aria-hidden="true" />
        )}
        {pinnedExploreItems.map((item) =>
          routeButton(
            item.route,
            item.label,
            item.railIcon,
            item.matchesRoute(activeRoute),
            item.id === "inbox" && unreadInboxCount > 0,
            `pinned-${item.id}`
          )
        )}
      </div>

      <div className="nav-rail-bottom">
        <button
          ref={(node) => { triggerRefs.current.profile = node; }}
          type="button"
          className="nav-rail-profile-button"
          aria-label="打开个人资料菜单"
          aria-haspopup="menu"
          aria-expanded={openMenu === "profile"}
          title="打开个人资料菜单"
          data-tooltip="个人资料与设置"
          data-tooltip-placement="right"
          onClick={(event) => positionMenu(event, true)}
          onPointerDown={() => { keyboardOpenRef.current = false; }}
          onKeyDown={(event) => handleTriggerKeys(event, true)}
          {...({ popovertarget: `${instanceId}-profile` } as any)}
        >
          <span className={`nav-rail-avatar ${hasIdentity ? "has-identity" : "anonymous"}`} aria-hidden="true">{avatar}</span>
        </button>
      </div>

      <div
        id={`${instanceId}-more`}
        className="nav-rail-popover"
        role="menu"
        aria-label="更多功能"
        style={menuPosition}
        onKeyDown={handleMenuKeys}
        onToggle={(event) => handleToggle(event, "more")}
        {...({ popover: "auto" } as any)}
      >
        {exploreItems.map((item) => {
          const itemActive = item.matchesRoute(activeRoute);
          const isPinned = pinnedExploreIds.includes(item.id);
          return (
            <div key={item.id} className="nav-rail-explore-row">
              <button
                type="button"
                role="menuitem"
                className={`nav-rail-menu-item${itemActive ? " active" : ""}`}
                aria-current={itemActive ? "page" : undefined}
                onClick={(event) => {
                  closePopover(event.currentTarget);
                  onNavigate(item.route);
                }}
              >
                {item.menuIcon}
                <span>{item.label}</span>
                {!!item.badge && <span className="nav-rail-menu-badge">{item.badge}</span>}
              </button>
              <button
                type="button"
                className={`nav-rail-pin-btn${isPinned ? " pinned" : ""}`}
                aria-label={isPinned ? `取消固定 ${item.label}` : `固定 ${item.label} 到导航栏`}
                aria-pressed={isPinned}
                title={isPinned ? `取消固定 ${item.label}` : `固定 ${item.label} 到导航栏`}
                onClick={(event) => {
                  event.stopPropagation();
                  togglePinExploreItem(item.id);
                }}
              >
                <PinIcon size={13} />
              </button>
            </div>
          );
        })}
      </div>

      <div
        id={`${instanceId}-profile`}
        className="nav-rail-popover nav-rail-profile-popover"
        role="menu"
        aria-label="个人资料菜单"
        style={menuPosition}
        onKeyDown={handleMenuKeys}
        onToggle={(event) => handleToggle(event, "profile")}
        onMouseMove={(event) => {
          const button = (event.target as HTMLElement).closest("button");
          if (helpOpen && button && button !== helpTriggerRef.current && button.parentElement === event.currentTarget) closeHelp(false);
        }}
        {...({ popover: "auto" } as any)}
      >
        {identity && <div className="nav-rail-profile-summary">
          <span className={`nav-rail-avatar large ${hasIdentity ? "has-identity" : "anonymous"}`} aria-hidden="true">{avatar ?? <SettingsIcon size={16} />}</span>
          <div>
            <strong>{identity}</strong>
            {planLabel && <span>{planLabel}</span>}
          </div>
        </div>}
        {account?.type === "chatgpt" && <button type="button" role="menuitem" className="nav-rail-menu-item" onClick={(event) => { closePopover(event.currentTarget); onOpenUsage(); }}>
          <ClockIcon size={16} />
          <span>使用情况</span>
        </button>}
        {onTogglePet && (
          <button type="button" role="menuitem" className="nav-rail-menu-item" onClick={(event) => { closePopover(event.currentTarget); onTogglePet(); }}>
            <SparklesIcon size={16} />
            <span>{petVisible ? "隐藏 Mini" : "显示 Mini"}</span>
            {petToggleShortcut && <kbd>{petToggleShortcut}</kbd>}
          </button>
        )}
        {onOpenPersonalization && (
          <button type="button" role="menuitem" className="nav-rail-menu-item" onClick={(event) => { closePopover(event.currentTarget); onOpenPersonalization(); }}>
            <RailPersonalizationIcon />
            <span>个性化</span>
          </button>
        )}
        <button type="button" role="menuitem" className="nav-rail-menu-item" onClick={(event) => { closePopover(event.currentTarget); onNavigate("settings"); }}>
          <SettingsIcon size={16} />
          <span>设置</span>
          <kbd>Ctrl+,</kbd>
        </button>
        <div role="separator" className="nav-rail-menu-separator" />
        <button
          ref={helpTriggerRef}
          type="button"
          role="menuitem"
          className="nav-rail-menu-item"
          aria-haspopup="menu"
          aria-expanded={helpOpen}
          aria-controls={`${instanceId}-help`}
          onMouseEnter={(event) => openHelp(event.currentTarget, false)}
          onClick={(event) => openHelp(event.currentTarget, event.detail === 0)}
        >
          <GlobeIcon size={16} />
          <span>帮助</span>
          <ChevronRightIcon size={13} />
        </button>
        {account && onLogout && (
          <button type="button" role="menuitem" className="nav-rail-menu-item danger" onClick={(event) => { closePopover(event.currentTarget); onLogout(); }}>
            <RailLogoutIcon />
            <span>退出登录</span>
          </button>
        )}
        <div
          ref={helpRef}
          id={`${instanceId}-help`}
          className="nav-rail-popover nav-rail-help-popover"
          role="menu"
          aria-label="帮助"
          style={helpPosition}
          onKeyDown={handleHelpKeys}
          onToggle={(event) => {
            event.stopPropagation();
            setHelpOpen((event.nativeEvent as ToggleEvent).newState === "open");
          }}
          {...({ popover: "auto" } as any)}
        >
          <button type="button" role="menuitem" className="nav-rail-menu-item" onClick={() => selectHelp("changelog")}>
            <SparklesIcon size={16} /><span>新功能</span>
          </button>
          <div role="separator" className="nav-rail-menu-separator" />
          <button type="button" role="menuitem" className="nav-rail-menu-item" onClick={() => selectHelp("show-keyboard-shortcuts")}>
            <span>键盘快捷键</span><kbd>Ctrl+/</kbd>
          </button>
          <button type="button" role="menuitem" className="nav-rail-menu-item" onClick={() => selectHelp("user-guide")}>
            <BookOpenIcon size={16} /><span>用户指南</span>
          </button>
        </div>
      </div>
    </nav>
  );
};
