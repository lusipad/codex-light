import React, { useId, useLayoutEffect, useRef } from "react";
import "./AddPluginMarketplaceDialog.css";
import "./AppshotIntroDialog.css";

// Fixed 26.1120 Chinese copy with original geometric viewfinder+window SVG icon
// (never copies copyrighted official bitmap artwork).
function AppshotIntroGraphic() {
  return (
    <div style={{ marginBottom: 16, display: "flex", justifyContent: "flex-start" }} aria-hidden="true">
      <svg width={88} height={77} viewBox="0 0 88 77" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="16" y="10" width="56" height="56" rx="12" fill="var(--bg-secondary, rgba(127, 127, 127, 0.12))" stroke="var(--border-subtle, rgba(127, 127, 127, 0.25))" strokeWidth="1" />
        {/* Four viewfinder corners */}
        <path d="M24 28V22C24 19.7909 25.7909 18 28 18H34" stroke="var(--accent-blue, #0285ff)" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M54 18H60C62.2091 18 64 19.7909 64 22V28" stroke="var(--accent-blue, #0285ff)" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M64 48V54C64 56.2091 62.2091 58 60 58H54" stroke="var(--accent-blue, #0285ff)" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M34 58H28C25.7909 58 24 56.2091 24 54V48" stroke="var(--accent-blue, #0285ff)" strokeWidth="3.2" strokeLinecap="round" />
        {/* Inner window frame */}
        <rect x="30" y="25" width="28" height="26" rx="5" fill="var(--bg-primary, #ffffff)" stroke="currentColor" strokeWidth="2.2" />
        <line x1="30" y1="33" x2="58" y2="33" stroke="currentColor" strokeWidth="2" />
        <circle cx="35" cy="29" r="1.4" fill="currentColor" />
        <circle cx="40" cy="29" r="1.4" fill="currentColor" />
        <rect x="35" y="37.5" width="18" height="2.6" rx="1.3" fill="currentColor" opacity="0.55" />
        <rect x="35" y="43" width="12" height="2.6" rx="1.3" fill="currentColor" opacity="0.35" />
      </svg>
    </div>
  );
}

export function AppshotIntroDialog({ isCurrent, onAccept, onClose }: {
  isCurrent: () => boolean;
  onAccept: () => void;
  onClose: () => void;
}) {
  const titleId = useId(), descriptionId = useId();
  const dialog = useRef<HTMLDialogElement>(null), cancel = useRef<HTMLButtonElement>(null);
  const mounted = useRef(false), composing = useRef(false), handled = useRef(false);
  const latest = useRef({ isCurrent, onAccept, onClose }); latest.current = { isCurrent, onAccept, onClose };
  const active = () => mounted.current && !handled.current && latest.current.isCurrent();
  useLayoutEffect(() => {
    mounted.current = true; handled.current = false; composing.current = false;
    const element = dialog.current, previous = document.activeElement;
    element?.showModal(); cancel.current?.focus({ preventScroll: true });
    return () => {
      const restore = mounted.current && latest.current.isCurrent();
      mounted.current = false; element?.close();
      if (restore && previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  const finish = (accept: boolean) => {
    if (!active() || composing.current) return;
    handled.current = true;
    if (accept) latest.current.onAccept(); else latest.current.onClose();
  };
  return <dialog ref={dialog} className="apm-dialog appshot-intro-dialog" aria-labelledby={titleId} aria-describedby={descriptionId}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); finish(false); }}
    onClose={() => { if (active()) finish(false); }}
    onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
    onKeyUp={event => event.stopPropagation()}
    onKeyDown={event => {
      event.stopPropagation();
      if (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
        if (event.key === "Enter" || event.key === "Escape") event.preventDefault();
        return;
      }
      if (event.key === "Escape") { event.preventDefault(); finish(false); }
      if (event.key === "Tab") {
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
        const first = controls[0], last = controls.at(-1), focused = event.currentTarget.ownerDocument.activeElement;
        if (!first) event.preventDefault();
        else if (event.shiftKey && focused === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && focused === last) { event.preventDefault(); first.focus(); }
      }
    }} onClick={event => {
      event.stopPropagation();
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) finish(false);
    }}>
    <form onSubmit={event => { event.preventDefault(); event.stopPropagation(); if (!composing.current) finish(true); }}>
      <div className="apm-header">
        <AppshotIntroGraphic />
        <h2 id={titleId}>启用应用快照</h2>
        <p id={descriptionId}>应用快照可让你将当前窗口附加到消息中。它们会包含窗口中的所有文本，包括滚动到可见区域外的内容。</p>
      </div>
      <footer className="apm-footer">
        <button ref={cancel} type="button" className="secondary-btn" onClick={() => finish(false)}>取消</button>
        <button type="submit" className="primary-btn">启用</button>
      </footer>
    </form>
  </dialog>;
}
