import React, { useEffect, useLayoutEffect, useRef, useState, useId } from "react";
import { createPortal } from "react-dom";
import "./GeneralPreferenceSelect.css";
import "./AccountNotificationMenu.css";

interface AccountNotificationMenuProps {
  label: string;
  options: { channel: string; name: string; enabled: boolean }[];
  disabled?: boolean;
  onChange: (channel: string, enabled: boolean) => void;
}

const OfficialChevronDown: React.FC = () => (
  <svg width="14" height="14" viewBox="0 0 20 21" fill="none" aria-hidden="true">
    <path
      d="M15.2793 7.71101C15.539 7.45131 15.961 7.45131 16.2207 7.71101C16.4804 7.97071 16.4804 8.39272 16.2207 8.65242L10.4707 14.4024C10.211 14.6621 9.78902 14.6621 9.52932 14.4024L3.77932 8.65242L3.69436 8.54792C3.52385 8.28979 3.55205 7.93828 3.77932 7.71101C4.00659 7.48374 4.3581 7.45554 4.61623 7.62605L4.72073 7.71101L10 12.9903L15.2793 7.71101Z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth={0.6}
    />
  </svg>
);

const OfficialCheckmark16: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M12.7216 2.99666C12.8863 2.75824 13.2125 2.69837 13.4511 2.86287C13.6895 3.0274 13.75 3.35377 13.5858 3.59236L7.20011 12.8472C6.97922 13.1685 6.52057 13.2111 6.24405 12.9361L2.45987 9.18123C2.25451 8.97704 2.25305 8.64475 2.45694 8.43904C2.66115 8.23343 2.99433 8.23205 3.20011 8.43611L6.62296 11.8326L12.7216 2.99666Z"
      fill="currentColor"
    />
  </svg>
);

export const AccountNotificationMenu: React.FC<AccountNotificationMenuProps> = ({
  label, options, disabled = false, onChange,
}) => {
  const id = useId();
  const className = "account-notification-menu";
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0, maxHeight: 320 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const initialFocus = useRef(0);
  const unavailable = disabled || options.length === 0;
  const summary = options.filter(option => option.enabled).map(option => option.name).join(", ") || "关闭";

  useEffect(() => {
    if (open && unavailable) setOpen(false);
    else if (open) menuRef.current?.querySelectorAll<HTMLButtonElement>("[role=menuitemcheckbox]")[initialFocus.current]?.focus();
  }, [open, unavailable]);

  useLayoutEffect(() => {
    if (!open || unavailable) return;
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        setOpen(false);
        return;
      }
      const width = menuRef.current?.offsetWidth || 240;
      const height = Math.min(menuRef.current?.offsetHeight || 320, 320);
      const below = window.innerHeight - rect.bottom - 12;
      const above = rect.top - 12;
      const upward = below < height && above > below;
      const maxHeight = Math.max(32, Math.min(320, upward ? above : below));
      setPosition({
        left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
        top: upward ? Math.max(8, rect.top - Math.min(height, maxHeight) - 4) : rect.bottom + 4,
        maxHeight,
      });
    };
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    updatePosition();
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, unavailable]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };
  const show = (index: number) => {
    if (unavailable) return;
    initialFocus.current = index;
    setOpen(true);
  };
  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key === "Tab") {
      close();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>("[role=menuitemcheckbox]") ?? []);
    if (!items.length) return;
    const index = items.indexOf(event.target as HTMLButtonElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
      : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  };

  const handleBlur = (event: React.FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget) && !triggerRef.current?.contains(event.relatedTarget)
      && !menuRef.current?.contains(event.relatedTarget)) setOpen(false);
  };
  return <div className={`general-preference-select ${className}`} onBlur={handleBlur}>
    <button type="button" id={id} ref={triggerRef} className="general-preference-trigger"
      aria-label={label} aria-haspopup="menu" aria-expanded={open && !unavailable}
      aria-controls={open && !unavailable ? `${id}-menu` : undefined} disabled={unavailable}
      onClick={() => open ? close() : show(0)}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          show(event.key === "ArrowUp" ? options.length - 1 : 0);
        }
      }}>
      <span>{summary}</span><OfficialChevronDown />
    </button>
    {open && !unavailable && createPortal(<div id={`${id}-menu`} ref={menuRef} role="menu" aria-label={label}
      className={`general-preference-menu ${className}`} style={position} onBlur={handleBlur} onKeyDown={handleMenuKeyDown}>
      {options.map(option => <button type="button" key={option.channel} role="menuitemcheckbox" tabIndex={-1}
        aria-checked={option.enabled} onClick={() => {
          if (!unavailable) onChange(option.channel, !option.enabled);
        }}>
        <span>{option.name}</span>{option.enabled && <OfficialCheckmark16 />}
      </button>)}
    </div>, document.body)}
  </div>;
};
