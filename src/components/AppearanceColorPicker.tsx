import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { clampColor, hexToHsv, hsvToHex, type HSV } from "../appearanceColor";
import "./AppearanceColorPicker.css";

export function AppearanceColorPicker({
  label,
  value,
  disabled,
  pending = false,
  closeOnDisabled = false,
  onChange,
  onPreviewChange,
}: {
  label: string;
  value: string;
  disabled: boolean;
  pending?: boolean;
  closeOnDisabled?: boolean;
  onChange: (value: string) => void;
  onPreviewChange?: (value: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [gesture, setGesture] = useState(false);
  const [hsv, setHsv] = useState(() => hexToHsv(value));
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const trigger = useRef<HTMLButtonElement>(null), popup = useRef<HTMLDivElement>(null);
  const current = useRef(hsv), emitted = useRef(value), previewed = useRef(value);
  const dragging = useRef(false), dirtyDrag = useRef(false);
  const commitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onChangeRef = useRef(onChange), onPreviewChangeRef = useRef(onPreviewChange);
  onChangeRef.current = onChange;
  onPreviewChangeRef.current = onPreviewChange;
  const clearCommitTimer = () => {
    if (commitTimer.current !== null && typeof clearTimeout === "function") clearTimeout(commitTimer.current);
    commitTimer.current = null;
  };
  const flushDrag = () => {
    clearCommitTimer();
    if (!dirtyDrag.current) return;
    dirtyDrag.current = false;
    const color = hsvToHex(current.current);
    previewed.current = color;
    if (color !== emitted.current) {
      emitted.current = color;
      onChangeRef.current(color);
    } else {
      onPreviewChangeRef.current?.(null);
    }
  };
  const scheduleCommit = () => {
    clearCommitTimer();
    if (typeof setTimeout !== "function") return;
    commitTimer.current = setTimeout(() => {
      commitTimer.current = null;
      flushDrag();
    }, 150);
  };
  const update = (patch: Partial<HSV>, commit: boolean) => {
    const next = { ...current.current, ...patch };
    current.current = next; setHsv(next);
    const color = hsvToHex(next);
    if (!commit && onPreviewChangeRef.current) {
      if (color !== previewed.current) {
        previewed.current = color;
        dirtyDrag.current = true;
        onPreviewChangeRef.current(color);
        scheduleCommit();
      }
      return;
    }
    clearCommitTimer();
    dirtyDrag.current = false;
    previewed.current = color;
    if (color !== emitted.current) {
      emitted.current = color;
      onChangeRef.current(color);
    } else if (onPreviewChangeRef.current) {
      onPreviewChangeRef.current(null);
    }
  };
  useEffect(() => {
    // Intermediate readbacks from our serial writes must not reset an active gesture.
    if (pending || dragging.current || value.toLowerCase() === emitted.current.toLowerCase()) return;
    const next = hexToHsv(value); current.current = next; setHsv(next); emitted.current = value; previewed.current = value;
  }, [value, pending, gesture]);
  useEffect(() => {
    if (!disabled) return;
    clearCommitTimer();
    dragging.current = false;
    dirtyDrag.current = false;
    setGesture(false);
    onPreviewChangeRef.current?.(null);
    if (closeOnDisabled) setOpen(false);
  }, [disabled, closeOnDisabled]);
  useEffect(() => () => {
    clearCommitTimer();
    onPreviewChangeRef.current?.(null);
  }, []);
  useEffect(() => {
    if (!open || disabled) return;
    popup.current?.querySelector<HTMLElement>('[role="slider"]')?.focus();
  }, [open]);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = trigger.current?.getBoundingClientRect(), box = popup.current?.getBoundingClientRect();
      if (!rect || !box) return;
      const top = rect.bottom + 4 + box.height > window.innerHeight - 8 ? rect.top - box.height - 4 : rect.bottom + 4;
      setPosition({ left: Math.max(8, Math.min(rect.right - box.width, window.innerWidth - box.width - 8)),
        top: Math.max(8, Math.min(top, window.innerHeight - box.height - 8)) });
    };
    place(); window.addEventListener("resize", place); window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!popup.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) {
        const hadDrag = dragging.current || dirtyDrag.current;
        setOpen(false); dragging.current = false; setGesture(false);
        if (hadDrag) flushDrag();
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || event.keyCode === 229) return;
      event.preventDefault(); event.stopPropagation();
      clearCommitTimer();
      setOpen(false); dragging.current = false; setGesture(false);
      if (dirtyDrag.current) {
        dirtyDrag.current = false;
        const reverted = hexToHsv(emitted.current);
        current.current = reverted; setHsv(reverted); previewed.current = emitted.current;
        onPreviewChangeRef.current?.(null);
      }
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape, true);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape, true); };
  }, [open]);
  const move = (event: React.PointerEvent<HTMLDivElement>, hue: boolean, commit: boolean) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const left = clampColor((event.clientX - rect.left) / rect.width, 1);
    update(hue ? { h: 360 * left } : { s: 100 * left, v: 100 - 100 * clampColor((event.clientY - rect.top) / rect.height, 1) }, commit);
  };
  const slider = (hue: boolean) => <div className={`appearance-color-${hue ? "hue" : "saturation"}`}>
    <div role="slider" tabIndex={0} aria-label={hue ? "Hue" : "Color"} aria-disabled={disabled || undefined}
      aria-valuemin={hue ? 0 : undefined} aria-valuemax={hue ? 360 : undefined} aria-valuenow={hue ? Math.round(hsv.h) : undefined}
      aria-valuetext={hue ? undefined : `Saturation ${Math.round(hsv.s)}%, Brightness ${Math.round(hsv.v)}%`}
      className="appearance-color-interactive" style={hue ? undefined : { backgroundColor: hsvToHex({ h: hsv.h, s: 100, v: 100 }) }}
      onPointerDown={event => {
        if (disabled || event.button !== 0) return;
        event.preventDefault(); event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId);
        dragging.current = true; setGesture(true); move(event, hue, false);
      }} onPointerMove={event => { if (dragging.current && event.currentTarget.hasPointerCapture(event.pointerId)) move(event, hue, false); }}
      onPointerUp={event => {
        if (!dragging.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
        move(event, hue, true); dragging.current = false; setGesture(false); event.currentTarget.releasePointerCapture(event.pointerId);
      }}
      onPointerCancel={event => {
        if (!dragging.current) return;
        dragging.current = false; setGesture(false);
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        flushDrag();
      }}
      onLostPointerCapture={() => {
        if (!dragging.current) return;
        dragging.current = false; setGesture(false);
        flushDrag();
      }}
      onKeyDown={event => {
        if (disabled || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
        event.preventDefault(); event.stopPropagation();
        const horizontal = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
        if (hue) update({ h: clampColor(current.current.h + horizontal * 18, 360) }, true);
        else update({ s: clampColor(current.current.s + horizontal * 5),
          v: clampColor(current.current.v + (event.key === "ArrowUp" ? 5 : event.key === "ArrowDown" ? -5 : 0)) }, true);
      }}>
      <span className="appearance-color-pointer" style={{ left: `${hue ? hsv.h / 3.6 : hsv.s}%`, top: hue ? "50%" : `${100 - hsv.v}%`,
        background: hsvToHex(hue ? { h: hsv.h, s: 100, v: 100 } : hsv) }} />
    </div>
  </div>;
  return <><button ref={trigger} type="button" className="appearance-color-swatch" style={{ background: value }}
    aria-label={label} aria-expanded={open} aria-haspopup="dialog" disabled={disabled} onClick={() => setOpen(current => !current)} />
    {open && createPortal(<div ref={popup} role="dialog" aria-label={label} className="appearance-color-popover"
      style={position}><div className="appearance-color-palette">{slider(false)}{slider(true)}</div></div>, document.body)}</>;
}
