import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./TooltipLayer.css";

interface ActiveTooltip {
  anchor: HTMLElement;
  text: string;
  shortcut?: string;
  placement: "top" | "bottom" | "right";
}

function resolvePlacement(el: HTMLElement): "top" | "bottom" | "right" {
  const explicit = el.getAttribute("data-tooltip-placement");
  if (explicit === "top" || explicit === "bottom" || explicit === "right") return explicit;
  if (el.closest(".codex-nav-rail")) return "right";
  if (el.closest(".codex-two-tier-composer")) return "top";
  return "bottom";
}

function findTooltipHost(target: EventTarget | null): HTMLElement | null {
  if (typeof Element === "undefined" || !(target instanceof Element)) return null;
  const host = target.closest<HTMLElement>("[data-tooltip]");
  if (!host || !host.isConnected) return null;
  const text = host.getAttribute("data-tooltip")?.trim();
  if (!text) return null;
  if (host.getAttribute("aria-expanded") === "true") return null;
  return host;
}

function suppressNativeTitle(el: HTMLElement) {
  const title = el.getAttribute("title");
  if (title !== null) {
    el.setAttribute("data-stashed-title", title);
    el.removeAttribute("title");
  }
}

function restoreNativeTitle(el: HTMLElement | null) {
  if (!el || !el.isConnected) return;
  const stashed = el.getAttribute("data-stashed-title");
  if (stashed !== null) {
    el.setAttribute("title", stashed);
    el.removeAttribute("data-stashed-title");
  }
}

export const TooltipLayer: React.FC = () => {
  const [tooltip, setTooltip] = useState<ActiveTooltip | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number; ready: boolean }>({
    left: -9999,
    top: -9999,
    ready: false,
  });
  const boxRef = useRef<HTMLDivElement>(null);
  const openTimerRef = useRef<number | null>(null);
  const currentHostRef = useRef<HTMLElement | null>(null);
  const lastClosedAtRef = useRef<number>(0);

  useEffect(() => {
    if (typeof document === "undefined") return;

    const clearTimer = () => {
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
    };

    const hide = (recordWarm = true) => {
      clearTimer();
      if (currentHostRef.current) {
        restoreNativeTitle(currentHostRef.current);
        currentHostRef.current = null;
      }
      setTooltip((prev) => {
        if (prev && recordWarm) lastClosedAtRef.current = Date.now();
        return null;
      });
    };

    const scheduleShow = (host: HTMLElement, immediate = false) => {
      const text = host.getAttribute("data-tooltip")?.trim();
      if (!text) return;
      const shortcut = host.getAttribute("data-tooltip-shortcut")?.trim() || undefined;
      const placement = resolvePlacement(host);
      if (currentHostRef.current && currentHostRef.current !== host) {
        restoreNativeTitle(currentHostRef.current);
      }
      currentHostRef.current = host;
      suppressNativeTitle(host);
      clearTimer();
      const warm = Date.now() - lastClosedAtRef.current < 320;
      const delay = immediate || warm ? 30 : 220;
      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null;
        if (!host.isConnected || host.getAttribute("aria-expanded") === "true") {
          restoreNativeTitle(host);
          return;
        }
        setCoords({ left: -9999, top: -9999, ready: false });
        setTooltip({ anchor: host, text, shortcut, placement });
      }, delay);
    };

    const onHoverEvent = (event: MouseEvent | PointerEvent) => {
      if ("pointerType" in event && event.pointerType === "touch") return;
      const host = findTooltipHost(event.target);
      if (!host) {
        if (currentHostRef.current && !currentHostRef.current.contains(event.target as Node)) {
          hide(true);
        }
        return;
      }
      if (host === currentHostRef.current) return;
      scheduleShow(host, false);
    };

    const onLeaveEvent = (event: MouseEvent | PointerEvent) => {
      const host = currentHostRef.current;
      if (!host) return;
      const related = event.relatedTarget as Node | null;
      if (related && host.contains(related)) return;
      hide(true);
    };

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (typeof Element === "undefined" || !(target instanceof Element)) return;
      const host = findTooltipHost(target);
      let isFocusVisible = false;
      try {
        isFocusVisible = target.matches(":focus-visible") || Boolean(host?.matches(":focus-visible"));
      } catch {
        isFocusVisible = false;
      }
      if (!host || !isFocusVisible) {
        if (currentHostRef.current && !currentHostRef.current.contains(target)) {
          hide(false);
        }
        return;
      }
      if (host === currentHostRef.current) return;
      scheduleShow(host, false);
    };

    const onFocusOut = (event: FocusEvent) => {
      const host = currentHostRef.current;
      if (!host) return;
      const related = event.relatedTarget as Node | null;
      if (related && host.contains(related)) return;
      hide(false);
    };

    const onPointerDown = () => hide(false);
    const onKeyDown = () => hide(false);
    const onBlur = () => hide(false);
    const onScroll = () => hide(false);

    document.addEventListener("pointerover", onHoverEvent, true);
    document.addEventListener("mouseover", onHoverEvent, true);
    document.addEventListener("pointerout", onLeaveEvent, true);
    document.addEventListener("mouseout", onLeaveEvent, true);
    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("focusout", onFocusOut, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("blur", onBlur);
    window.addEventListener("scroll", onScroll, true);

    return () => {
      clearTimer();
      restoreNativeTitle(currentHostRef.current);
      document.removeEventListener("pointerover", onHoverEvent, true);
      document.removeEventListener("mouseover", onHoverEvent, true);
      document.removeEventListener("pointerout", onLeaveEvent, true);
      document.removeEventListener("mouseout", onLeaveEvent, true);
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("focusout", onFocusOut, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, []);

  useLayoutEffect(() => {
    if (!tooltip || !boxRef.current || !tooltip.anchor.isConnected) return;
    const anchor = tooltip.anchor.getBoundingClientRect();
    const box = boxRef.current.getBoundingClientRect();
    const margin = 8;
    const gap = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = anchor.left + anchor.width / 2 - box.width / 2;
    let top = anchor.top - box.height - gap;

    if (tooltip.placement === "right") {
      left = anchor.right + gap;
      top = anchor.top + anchor.height / 2 - box.height / 2;
      if (left + box.width > vw - margin) {
        left = Math.max(margin, anchor.left - box.width - gap);
      }
    } else if (tooltip.placement === "bottom") {
      top = anchor.bottom + gap;
      if (top + box.height > vh - margin) {
        top = Math.max(margin, anchor.top - box.height - gap);
      }
    } else {
      top = anchor.top - box.height - gap;
      if (top < margin) {
        top = Math.min(vh - box.height - margin, anchor.bottom + gap);
      }
    }

    left = Math.max(margin, Math.min(left, vw - box.width - margin));
    top = Math.max(margin, Math.min(top, vh - box.height - margin));
    setCoords({ left: Math.round(left), top: Math.round(top), ready: true });
  }, [tooltip]);

  if (!tooltip) return null;

  return (
    <div
      ref={boxRef}
      role="tooltip"
      className={`codex-floating-tooltip${coords.ready ? " ready" : ""}`}
      style={{ left: coords.left, top: coords.top }}
    >
      <span className="codex-floating-tooltip-text">{tooltip.text}</span>
      {tooltip.shortcut && (
        <kbd className="codex-floating-tooltip-kbd">{tooltip.shortcut}</kbd>
      )}
    </div>
  );
};
