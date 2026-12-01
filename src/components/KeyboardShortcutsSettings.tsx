import React, { useEffect, useId, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { acceleratorFromEvent, commandId, effectiveBindings, normalizeAccelerator, shortcutAllowsAppend, shortcutAllowsSequence, type KeyBinding } from "../shortcuts";
import {
  configurableShortcuts,
  customResetIndex,
  hasNumberShortcutConflict,
  resolveBindingConflict,
  sortConfigurableShortcuts,
  updateKeyBindings,
  type BindingUpdate,
  type KeyboardPreferencesState,
  type NumberShortcutTarget,
} from "../keyboardPreferences";
import { GeneralPreferenceSelect } from "./GeneralPreferenceSelect";
import "./SettingsGeneralRows.css";
import "./KeyboardShortcutsSettings.css";

const KeystrokeSearchIcon: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
    <rect x="3.75" y="3.75" width="16.5" height="16.5" rx="3" stroke="currentColor" strokeWidth="2" />
    <path
      d="M8.5835 12.7043L12.0316 8.0023C12.3544 7.56216 13.0483 7.8838 12.9211 8.41456L12.4211 10.5H15.0133C15.4228 10.5 15.6587 10.9654 15.4165 11.2957L11.9684 15.9977C11.6456 16.4378 10.9517 16.1162 11.0789 15.5854L11.5789 13.5H8.9867C8.57715 13.5 8.34131 13.0346 8.5835 12.7043Z"
      fill="currentColor"
    />
  </svg>
);

const EditShortcutIcon: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
    <path
      d="M9.41506 2.54535C10.5566 1.516 12.2884 1.57105 13.3399 2.64105C14.4597 3.72222 14.4959 5.5405 13.3467 6.68988L7.75588 12.2797C7.18583 12.8809 6.45561 13.2881 5.6924 13.4653H5.69045L2.59767 14.1762L2.5967 14.1743C2.4644 14.2058 2.19674 14.2328 1.98342 14.02C1.76937 13.8062 1.79632 13.5371 1.82814 13.4047L2.5381 10.3188C2.71723 9.5224 3.12639 8.8269 3.68752 8.26703L9.30568 2.64887L9.41506 2.54535ZM4.4297 9.01019C3.99658 9.44234 3.69398 9.96492 3.56252 10.5512L3.56154 10.5541L2.99513 13.0063L5.45607 12.4418C6.02206 12.3102 6.56957 12.0068 6.99513 11.558L7.00392 11.5483L11.5254 7.02582L8.96877 4.46918L4.4297 9.01019ZM12.5986 3.38422C11.9258 2.69135 10.7787 2.66298 10.0479 3.39203L10.0469 3.39105L9.71193 3.72602L12.2686 6.28266L12.6045 5.94769C13.3406 5.21146 13.3067 4.06829 12.6113 3.39691L12.5986 3.38422Z"
      fillRule="evenodd"
      clipRule="evenodd"
      fill="currentColor"
    />
  </svg>
);

const ClearShortcutIcon: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
    <path
      d="M6.66724 6.80762C6.95696 6.80788 7.19263 7.04322 7.19263 7.33301V10.6729C7.19256 10.9626 6.95692 11.197 6.66724 11.1973C6.37733 11.1973 6.14192 10.9627 6.14185 10.6729V7.33301C6.14185 7.04306 6.37729 6.80762 6.66724 6.80762Z"
      fill="currentColor"
    />
    <path
      d="M9.33325 6.80762C9.6232 6.80762 9.85864 7.04306 9.85864 7.33301V10.6729C9.85857 10.9627 9.62316 11.1973 9.33325 11.1973C9.04335 11.1973 8.80793 10.9627 8.80786 10.6729V7.33301C8.80786 7.04306 9.0433 6.80762 9.33325 6.80762Z"
      fill="currentColor"
    />
    <path
      d="M8.00024 1.25391C9.66003 1.25407 11.0236 2.52186 11.177 4.1416H13.6663C13.9562 4.1416 14.1917 4.37704 14.1917 4.66699C14.1914 4.95672 13.956 5.19238 13.6663 5.19238H13.1692L12.6995 12.1787C12.6105 13.5045 11.5096 14.5349 10.1809 14.5352H5.8313C4.50407 14.535 3.40273 13.5068 3.31177 12.1826L2.83228 5.19238H2.33325C2.04347 5.19238 1.80813 4.95672 1.80786 4.66699C1.80786 4.37704 2.0433 4.1416 2.33325 4.1416H4.82251C4.976 2.52175 6.34031 1.25391 8.00024 1.25391ZM4.35962 12.1104C4.41275 12.8838 5.05604 13.4842 5.8313 13.4844H10.1809C10.957 13.4841 11.6006 12.8828 11.6526 12.1084L12.1165 5.19238H3.88403L4.35962 12.1104ZM8.00024 2.30469C6.92101 2.30469 6.03114 3.10331 5.88306 4.1416H10.1174C9.96932 3.10342 9.07933 2.30485 8.00024 2.30469Z"
      fillRule="evenodd"
      clipRule="evenodd"
      fill="currentColor"
    />
  </svg>
);

const ResetShortcutIcon: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
    <path
      d="M4.96785 2.29515C5.17276 2.09034 5.50502 2.0905 5.71003 2.29515C5.91503 2.50014 5.91496 2.8323 5.71003 3.03733L3.88875 4.85862H9.33894C11.82 4.85862 13.8584 6.86166 13.8585 9.35179C13.8585 11.8441 11.8292 13.8655 9.33894 13.8655H6.63875C6.34891 13.8653 6.11338 13.6299 6.11336 13.3401C6.11336 13.0502 6.34889 12.8148 6.63875 12.8147H9.33894C11.2513 12.8147 12.8077 11.2621 12.8077 9.35179C12.8077 7.45057 11.2492 5.9094 9.33894 5.9094H3.99226L5.71003 7.62815C5.91497 7.83309 5.9148 8.1653 5.71003 8.37034C5.50501 8.57537 5.17287 8.57537 4.96785 8.37034L2.47761 5.88108C2.17544 5.57851 2.17542 5.08794 2.47761 4.78538L4.96785 2.29515Z"
      fill="currentColor"
    />
  </svg>
);

const ORDERED_SHORTCUTS = sortConfigurableShortcuts(configurableShortcuts);

const NUMBER_OPTIONS: { value: NumberShortcutTarget; label: string }[] = [
  { value: "tabs", label: "Ctrl+ 1‑9 切换标签页" },
  { value: "sidebar", label: "Ctrl+ 1-9 选择聊天" },
];

export type ExternalBrowserLinkShortcut = "primary" | "alt" | "primaryShift" | "unassigned";

const EXTERNAL_BROWSER_LINK_STORAGE_KEY = "codex.externalBrowserLinkShortcut";

const EXTERNAL_BROWSER_LINK_OPTIONS: { value: ExternalBrowserLinkShortcut; label: string }[] = [
  { value: "primary", label: "Ctrl+单击" },
  { value: "alt", label: "Alt+单击" },
  { value: "primaryShift", label: "Ctrl+Shift+点击" },
  { value: "unassigned", label: "未分配" },
];

function readExternalBrowserLinkShortcut(): ExternalBrowserLinkShortcut {
  try {
    if (typeof localStorage === "undefined") return "primary";
    const raw = localStorage.getItem(EXTERNAL_BROWSER_LINK_STORAGE_KEY);
    if (raw === "primary" || raw === "alt" || raw === "primaryShift" || raw === "unassigned") {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return "primary";
}

function writeExternalBrowserLinkShortcut(value: ExternalBrowserLinkShortcut): boolean {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(EXTERNAL_BROWSER_LINK_STORAGE_KEY, value);
    }
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("codex:external-browser-link-shortcut-changed", { detail: value }));
    }
    return true;
  } catch {
    return false;
  }
}

function formatAccelerator(accelerator: string): string {
  return accelerator
    .replaceAll("CmdOrCtrl", "Ctrl")
    .replaceAll("Control", "Ctrl")
    .replaceAll("Command+", "Win+");
}

function formatDescription(description?: string): string {
  return (description ?? "").replaceAll("{appName}", "Codex");
}

function strokeOverlap(left: string, right: string): boolean {
  const a = normalizeAccelerator(left);
  const b = normalizeAccelerator(right);
  return a === b || a.startsWith(`${b} `) || b.startsWith(`${a} `);
}

interface EditingState {
  id: string;
  previous: string | null;
  append: boolean;
  index: number;
}

interface ReassignRequest {
  shortcut: string;
  owner: string;
  destination: string;
  targetId: string;
  originalIndex: number;
  update: BindingUpdate;
}

type PreferencesProp = KeyboardPreferencesState & {
  resetAll?: () => Promise<boolean>;
  externalBrowserLinkShortcut?: ExternalBrowserLinkShortcut;
  saveExternalBrowserLinkShortcut?: (value: ExternalBrowserLinkShortcut) => Promise<boolean> | boolean;
};

export const KeyboardShortcutsSettings: React.FC<{ state: PreferencesProp }> = ({ state }) => {
  const [query, setQuery] = useState("");
  const [keystrokes, setKeystrokes] = useState(false);
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [numberError, setNumberError] = useState(false);
  const [numberSaving, setNumberSaving] = useState(false);
  const [localExternalLinkShortcut, setLocalExternalLinkShortcut] = useState<ExternalBrowserLinkShortcut>(
    state.externalBrowserLinkShortcut ?? readExternalBrowserLinkShortcut(),
  );
  const [externalLinkError, setExternalLinkError] = useState(false);
  const [externalLinkSaving, setExternalLinkSaving] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [reassign, setReassign] = useState<ReassignRequest | null>(null);
  const [shiftHovered, setShiftHovered] = useState<string | null>(null);
  const [sequence, setSequence] = useState("");
  const captureRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const resetRef = useRef<HTMLDialogElement>(null);
  const resetCancelRef = useRef<HTMLButtonElement>(null);
  const reassignRef = useRef<HTMLDialogElement>(null);
  const reassignCancelRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const editButtons = useRef(new Map<string, HTMLButtonElement>());
  const returnFocus = useRef<{ id: string; index: number } | HTMLElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefix = useRef("");
  const latest = useRef(state);
  const mounted = useRef(true);
  const keystrokesPrev = useRef(false);
  const keystrokesBlurExit = useRef(false);
  const baseId = useId();
  latest.current = state;

  const clearSequence = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    prefix.current = "";
    setSequence("");
  };

  useEffect(() => {
    if (editing) captureRef.current?.focus();
    else if (keystrokes) searchRef.current?.focus();
    else if (keystrokesPrev.current && !keystrokesBlurExit.current) searchRef.current?.focus();
    keystrokesBlurExit.current = false;
    keystrokesPrev.current = keystrokes;
  }, [editing, keystrokes]);

  useEffect(() => {
    if (editing || keystrokes || reassign || state.busy || !returnFocus.current) return;
    const target = returnFocus.current;
    returnFocus.current = null;
    const button = "id" in target && "index" in target
      ? (editButtons.current.get(`${target.id}:${target.index}`) ?? editButtons.current.get(`${target.id}:0`))
      : (target as HTMLElement);
    if (mounted.current && button?.isConnected) button.focus();
  }, [editing, keystrokes, reassign, state.busy]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      returnFocus.current = null;
      if (timer.current) clearTimeout(timer.current);
      void latest.current.setCapturing(false);
    };
  }, []);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    if (resetOpen) {
      resetRef.current?.showModal();
      resetCancelRef.current?.focus();
    }
    return () => {
      resetRef.current?.close();
      if (resetOpen && previous?.isConnected) previous.focus();
    };
  }, [resetOpen]);

  useEffect(() => {
    if (!reassign) {
      reassignRef.current?.close();
      return;
    }
    reassignRef.current?.showModal();
    reassignCancelRef.current?.focus();
    return () => {
      reassignRef.current?.close();
    };
  }, [reassign]);

  const finish = async (restoreFocus = true) => {
    clearSequence();
    if (!(await latest.current.setCapturing(false)) || !mounted.current) {
      keystrokesBlurExit.current = false;
      return;
    }
    returnFocus.current = restoreFocus ? (editing ? { id: editing.id, index: editing.index } : triggerRef.current) : null;
    if (keystrokes) setQuery("");
    setEditing(null);
    setKeystrokes(false);
    setConflict(null);
  };

  const start = async (id: string, previous: string | null, append: boolean, index: number, trigger: HTMLElement) => {
    if (append && !shortcutAllowsAppend(id)) return;
    setRowErrors(prev => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (!(await state.setCapturing(true)) || !mounted.current) return;
    triggerRef.current = trigger;
    clearSequence();
    setConflict(null);
    setEditing({ id, previous, append, index });
  };

  const applyRowUpdate = async (id: string, update: BindingUpdate): Promise<boolean> => {
    setRowErrors(prev => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (update.type === "reset") {
      const command = commandId(id);
      const stripped: KeyBinding[] = state.bindings.filter(binding => binding.command !== command);
      for (const defaultKey of effectiveBindings(id, stripped, state.primaryNumberShortcutTarget)) {
        const occupied = resolveBindingConflict(id, defaultKey, stripped, state.primaryNumberShortcutTarget, { customBindingsOnly: true });
        if (occupied) {
          setRowErrors(prev => ({ ...prev, [id]: `已由 ${occupied.title} 使用` }));
          return false;
        }
      }
    }
    try {
      const ok = await state.save(updateKeyBindings(state.bindings, id, update, state.primaryNumberShortcutTarget));
      if (!ok && mounted.current) {
        setRowErrors(prev => ({ ...prev, [id]: "更新快捷键失败" }));
      }
      return ok;
    } catch (error) {
      if (mounted.current) {
        setRowErrors(prev => ({ ...prev, [id]: error instanceof Error ? error.message : "更新快捷键失败" }));
      }
      return false;
    }
  };

  const commit = async (accelerator: string) => {
    if (!editing) return;
    if (!editing.append && editing.previous && normalizeAccelerator(editing.previous) === normalizeAccelerator(accelerator)) {
      await finish(true);
      return;
    }
    const existingKeys = effectiveBindings(editing.id, state.bindings, state.primaryNumberShortcutTarget);
    const sameCommandOverlap = existingKeys.some(key => key !== editing.previous && strokeOverlap(key, accelerator));
    const currentShortcut = ORDERED_SHORTCUTS.find(item => item.id === editing.id);
    const detail = sameCommandOverlap
      ? { title: currentShortcut?.label ?? editing.id }
      : resolveBindingConflict(editing.id, accelerator, state.bindings, state.primaryNumberShortcutTarget);
    if (detail && !detail.reassignableAccelerator) {
      clearSequence();
      setConflict(`已被 ${detail.title} 使用`);
      return;
    }
    const update: BindingUpdate = editing.append
      ? { type: "append", accelerator }
      : editing.previous
        ? { type: "replace", accelerator, previousAccelerator: editing.previous }
        : { type: "set", accelerator };

    if (detail?.reassignableAccelerator) {
      const targetId = editing.id;
      const originalIndex = editing.index;
      await finish(false);
      if (!mounted.current) return;
      setReassign({
        shortcut: formatAccelerator(detail.reassignableAccelerator),
        owner: detail.title,
        destination: currentShortcut?.label ?? targetId,
        targetId,
        originalIndex,
        update: { ...update, accelerator: detail.reassignableAccelerator } as BindingUpdate,
      });
      return;
    }
    if (await applyRowUpdate(editing.id, update)) {
      await finish();
    } else if (mounted.current && document.activeElement !== captureRef.current) {
      await finish(false);
    }
  };

  const capture = (event: React.KeyboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || state.busy) return;
    if (event.key === "Escape" && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) {
      if (keystrokes) setQuery("");
      void finish();
      return;
    }
    const accelerator = acceleratorFromEvent(event.nativeEvent);
    if (!accelerator) return;
    if (keystrokes) {
      const combined = `${query} ${accelerator}`;
      const match = ORDERED_SHORTCUTS.some(shortcut =>
        effectiveBindings(shortcut.id, state.bindings, state.primaryNumberShortcutTarget)
          .some(key => normalizeAccelerator(key).startsWith(normalizeAccelerator(combined))));
      setQuery(query && match ? combined : accelerator);
      return;
    }
    if (prefix.current) {
      const combined = `${prefix.current} ${accelerator}`;
      clearSequence();
      void commit(combined);
    } else if (accelerator.includes("+") || !editing || !shortcutAllowsSequence(editing.id)) {
      void commit(accelerator);
    } else {
      prefix.current = accelerator;
      setSequence(`${accelerator} …`);
      timer.current = setTimeout(() => {
        clearSequence();
        void commit(accelerator);
      }, 1000);
    }
  };

  const handleNumberTargetChange = async (next: NumberShortcutTarget) => {
    if (next === state.primaryNumberShortcutTarget || state.busy || numberSaving) return;
    setNumberSaving(true);
    setNumberError(false);
    try {
      const ok = await state.saveNumberTarget(next);
      if (!ok && mounted.current) setNumberError(true);
    } catch {
      if (mounted.current) setNumberError(true);
    } finally {
      if (mounted.current) setNumberSaving(false);
    }
  };

  const externalLinkShortcut = state.externalBrowserLinkShortcut ?? localExternalLinkShortcut;

  const handleExternalLinkChange = async (next: ExternalBrowserLinkShortcut) => {
    if (next === externalLinkShortcut || state.busy || externalLinkSaving) return;
    setExternalLinkSaving(true);
    setExternalLinkError(false);
    try {
      const ok = state.saveExternalBrowserLinkShortcut
        ? await state.saveExternalBrowserLinkShortcut(next)
        : writeExternalBrowserLinkShortcut(next);
      if (ok) {
        if (mounted.current) setLocalExternalLinkShortcut(next);
      } else if (mounted.current) {
        setExternalLinkError(true);
      }
    } catch {
      if (mounted.current) setExternalLinkError(true);
    } finally {
      if (mounted.current) setExternalLinkSaving(false);
    }
  };

  const handleResetAll = async () => {
    if (resetting || state.busy) return;
    setResetError(null);
    setResetting(true);
    try {
      let ok = true;
      if (state.resetAll) {
        ok = await state.resetAll();
      } else {
        if (state.primaryNumberShortcutTarget !== "tabs") {
          ok = await state.saveNumberTarget("tabs");
        }
        if (ok) {
          ok = await state.save([]);
        }
      }
      if (ok && externalLinkShortcut !== "primary") {
        const resetLinkOk = state.saveExternalBrowserLinkShortcut
          ? await state.saveExternalBrowserLinkShortcut("primary")
          : writeExternalBrowserLinkShortcut("primary");
        if (resetLinkOk && mounted.current) setLocalExternalLinkShortcut("primary");
        else ok = false;
      }
      if (!ok) {
        if (mounted.current) setResetError("重置键盘快捷键失败");
        return;
      }
      if (mounted.current) {
        setRowErrors({});
        setNumberError(false);
        setExternalLinkError(false);
        setResetOpen(false);
      }
    } catch (error) {
      if (mounted.current) {
        setResetError(error instanceof Error ? error.message : "重置键盘快捷键失败");
      }
    } finally {
      if (mounted.current) setResetting(false);
    }
  };

  const hasCustomizations = state.bindings.length > 0
    || state.primaryNumberShortcutTarget !== "tabs"
    || externalLinkShortcut !== "primary";
  const search = query.trim().toLocaleLowerCase();
  const numberDescription = state.primaryNumberShortcutTarget === "sidebar"
    ? "使用 Ctrl+ 1–9 切换聊天，使用 Alt+ 1–9 切换标签页"
    : "使用 Ctrl+ 1–9 切换标签页，使用 Alt+ 1–9 切换聊天";
  const numberCardSearchCorpus = [
    "数字快捷键",
    "Ctrl+ 1-9 选择聊天",
    "Ctrl+ 1‑9 切换标签页",
    "使用 Ctrl+ 1–9 切换聊天，使用 Alt+ 1–9 切换标签页",
    "使用 Ctrl+ 1–9 切换标签页，使用 Alt+ 1–9 切换聊天",
  ].join(" ").toLocaleLowerCase();
  const externalLinkSearchCorpus = [
    "在默认浏览器中打开网页链接",
    "按住指定按键并点击网页链接，即可在系统默认浏览器中打开该链接",
    "Ctrl+单击",
    "Alt+单击",
    "Ctrl+Shift+点击",
    "未分配",
  ].join(" ").toLocaleLowerCase();
  const showNumberCard = !keystrokes && (!search || numberCardSearchCorpus.includes(search));
  const showExternalLinkRow = !keystrokes && (!search || externalLinkSearchCorpus.includes(search));
  const showTopPreferencesCard = showNumberCard || showExternalLinkRow;
  const numberConflict = hasNumberShortcutConflict(state.bindings, state.primaryNumberShortcutTarget);

  const rows = ORDERED_SHORTCUTS.filter(shortcut =>
    keystrokes
      ? !search || effectiveBindings(shortcut.id, state.bindings, state.primaryNumberShortcutTarget).some(key => {
        const normalized = normalizeAccelerator(key);
        const candidate = normalizeAccelerator(query);
        return normalized === candidate || normalized.startsWith(`${candidate} `);
      })
      : !search || `${commandId(shortcut.id)} ${shortcut.label} ${formatDescription(shortcut.description)}`.toLocaleLowerCase().includes(search));

  return (
    <div
      className="settings-scroll-container keyboard-settings"
      onKeyDown={event => {
        if (editing || keystrokes) event.stopPropagation();
      }}
    >
      <div className="panel-page-header keyboard-settings-page-header">
        <div className="keyboard-settings-header-copy">
          <h1>键盘快捷键</h1>
          <p className="card-subtitle-desc keyboard-settings-overview">查看并更改键盘快捷键</p>
        </div>
        {hasCustomizations && (
          <button
            type="button"
            className="secondary-btn keyboard-reset-all-btn"
            disabled={state.busy || resetting || !!editing || keystrokes}
            onClick={() => {
              setResetError(null);
              setResetOpen(true);
            }}
          >
            全部重置为默认值
          </button>
        )}
      </div>

      <div className="keyboard-settings-sticky">
        <div
          className="keyboard-settings-search-box"
          data-codex-shortcut-capture={keystrokes || undefined}
          onBlur={event => {
            if (!keystrokes || state.busy) return;
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              keystrokesBlurExit.current = true;
              void finish(false);
            }
          }}
        >
          <Search size={14} className="keyboard-settings-search-icon" aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            readOnly={keystrokes}
            aria-label={keystrokes ? "捕获搜索快捷键" : "搜索键盘快捷键"}
            placeholder={keystrokes ? "按下搜索快捷键" : "搜索快捷键"}
            data-shortcut-capture={keystrokes || undefined}
            onKeyDown={keystrokes
              ? capture
              : event => {
                if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
                if (event.key === "Escape" && query !== "") {
                  event.preventDefault();
                  event.stopPropagation();
                  setQuery("");
                }
              }}
            onChange={event => setQuery(event.target.value)}
          />
          {!keystrokes && query && (
            <button
              type="button"
              className="keyboard-settings-search-action"
              aria-label="清除搜索"
              onClick={() => {
                setQuery("");
                searchRef.current?.focus();
              }}
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="keyboard-settings-search-action keyboard-settings-keystroke-toggle"
            aria-label="使用快捷键搜索"
            title="使用快捷键搜索"
            aria-pressed={keystrokes}
            disabled={state.busy || !!editing}
            onMouseDown={event => event.preventDefault()}
            onClick={async event => {
              if (keystrokes) {
                setQuery("");
                await finish(false);
                searchRef.current?.focus();
                return;
              }
              triggerRef.current = event.currentTarget;
              if ((await state.setCapturing(true)) && mounted.current) {
                setQuery("");
                setKeystrokes(true);
              }
            }}
          >
            <KeystrokeSearchIcon />
          </button>
        </div>
      </div>

      {state.error && (
        <div role="alert" className="keyboard-settings-alert">
          <span>{state.error}</span>
          <button type="button" className="secondary-btn compact" disabled={state.busy} onClick={state.reload}>
            重新读取
          </button>
        </div>
      )}

      {showTopPreferencesCard && (
        <div className="settings-general-card keyboard-settings-card">
          {showNumberCard && (
            <div className="settings-general-row keyboard-number-row">
              <div className="settings-general-copy">
                <label htmlFor="keyboard-number-target">数字快捷键</label>
                <p>
                  <span>{numberDescription}</span>
                  {numberConflict && <span className="keyboard-number-conflict">部分数字快捷键已分配给其他操作</span>}
                  {numberError && <span className="keyboard-inline-error" role="alert">无法保存快捷键偏好设置</span>}
                </p>
              </div>
              <div className="settings-general-control keyboard-number-control">
                <GeneralPreferenceSelect
                  id="keyboard-number-target"
                  label="数字快捷键"
                  value={state.primaryNumberShortcutTarget}
                  disabled={state.busy || numberSaving || !!editing || keystrokes}
                  options={NUMBER_OPTIONS}
                  onChange={value => void handleNumberTargetChange(value as NumberShortcutTarget)}
                />
              </div>
            </div>
          )}
          {showExternalLinkRow && (
            <div className="settings-general-row keyboard-number-row" id="keyboard-shortcut-external-browser-link-row">
              <div className="settings-general-copy">
                <label htmlFor="keyboard-shortcut-external-browser-link">在默认浏览器中打开网页链接</label>
                <p>
                  <span>按住指定按键并点击网页链接，即可在系统默认浏览器中打开该链接</span>
                  {externalLinkError && <span className="keyboard-inline-error" role="alert">无法保存快捷键偏好设置</span>}
                </p>
              </div>
              <div className="settings-general-control keyboard-number-control">
                <GeneralPreferenceSelect
                  id="keyboard-shortcut-external-browser-link"
                  label="在默认浏览器中打开网页链接"
                  value={externalLinkShortcut}
                  disabled={state.busy || externalLinkSaving || !!editing || keystrokes}
                  options={EXTERNAL_BROWSER_LINK_OPTIONS}
                  onChange={value => void handleExternalLinkChange(value as ExternalBrowserLinkShortcut)}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {state.busy && !editing && <p role="status" className="keyboard-settings-status">正在读取或保存快捷键…</p>}

      {rows.length > 0 ? (
        <div className="settings-general-card keyboard-settings-card">
          <ul className="keyboard-settings-rows">
            {rows.map(shortcut => {
              const keys = effectiveBindings(shortcut.id, state.bindings, state.primaryNumberShortcutTarget);
              const resetSlot = customResetIndex(shortcut.id, state.bindings, state.primaryNumberShortcutTarget);
              const canAppend = shortcutAllowsAppend(shortcut.id);
              const isAppending = editing?.id === shortcut.id && editing.append;
              const slots: Array<string | null> = !keys.length ? [null] : isAppending ? [...keys, null] : keys;
              const description = formatDescription(shortcut.description);
              const sidebarBoldHint = shortcut.id === "toggle-sidebar" && keys.some(key => normalizeAccelerator(key) === "ctrl+b");
              const labelId = `${baseId}-${shortcut.id}-label`;
              const rowError = rowErrors[shortcut.id];

              return (
                <li className="keyboard-settings-row" key={shortcut.id}>
                  <div className="keyboard-settings-row-main">
                    <div className="keyboard-settings-meta">
                      <span id={labelId} className="keyboard-settings-title" title={description || undefined}>
                        {shortcut.label}
                      </span>
                      {(description || sidebarBoldHint) && (
                        <div className="keyboard-settings-description">
                          {description && <span>{description}</span>}
                          {sidebarBoldHint && (
                            <span className="keyboard-settings-sidebar-hint">
                              Ctrl+B 用于加粗文本；光标位于编辑框开头时，则切换侧边栏的显示状态
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div role="group" aria-labelledby={labelId} className="keyboard-settings-bindings">
                      {slots.map((key, index) => {
                        const isCapturingSlot = editing?.id === shortcut.id && (editing.append ? key === null : editing.index === index);
                        const slotKey = `${shortcut.id}-${key ?? (isAppending ? "append" : "unassigned")}`;
                        if (isCapturingSlot) {
                          return (
                            <div className="keyboard-settings-capture" key={slotKey}>
                              <div className="keyboard-settings-capture-line">
                                <input
                                  ref={captureRef}
                                  readOnly
                                  data-shortcut-capture
                                  data-codex-shortcut-capture
                                  aria-label={`为 ${shortcut.label} 录入快捷键`}
                                  aria-invalid={!!conflict || undefined}
                                  value={sequence || "按下快捷键"}
                                  onKeyDown={capture}
                                  onBlur={() => {
                                    if (!state.busy) void finish(false);
                                  }}
                                />
                                <button
                                  type="button"
                                  className="keyboard-capture-cancel"
                                  onMouseDown={event => event.preventDefault()}
                                  onClick={() => void finish()}
                                >
                                  取消
                                </button>
                              </div>
                              {conflict && <span role="alert" className="keyboard-capture-conflict">{conflict}</span>}
                            </div>
                          );
                        }

                        const appendHover = canAppend && !!key && shiftHovered === `${shortcut.id}:${index}`;
                        const editAriaLabel = !key
                          ? `为“${shortcut.label}”设置快捷键`
                          : appendHover
                            ? `为“${shortcut.label}”创建新快捷键`
                            : `更改“${shortcut.label}”的快捷键`;
                        const clearAriaLabel = `清除“${shortcut.label}”的快捷键`;
                        const resetAriaLabel = `重置“${shortcut.label}”的快捷键`;

                        return (
                          <div className="keyboard-settings-binding" key={slotKey}>
                            <div className="keyboard-settings-binding-left">
                              <span className="keyboard-settings-value">
                                {key ? <kbd>{formatAccelerator(key)}</kbd> : <span className="keyboard-unassigned">未分配</span>}
                              </span>
                              <button
                                type="button"
                                className="keyboard-icon-btn"
                                ref={button => {
                                  const keyId = `${shortcut.id}:${index}`;
                                  if (button) editButtons.current.set(keyId, button);
                                  else editButtons.current.delete(keyId);
                                }}
                                aria-label={editAriaLabel}
                                title={editAriaLabel}
                                disabled={state.busy || !!editing || keystrokes}
                                onMouseEnter={event => {
                                  if (canAppend && key && event.shiftKey) setShiftHovered(`${shortcut.id}:${index}`);
                                }}
                                onMouseMove={event => {
                                  const next = canAppend && key && event.shiftKey ? `${shortcut.id}:${index}` : null;
                                  if (shiftHovered !== next) setShiftHovered(next);
                                }}
                                onMouseLeave={() => {
                                  if (shiftHovered === `${shortcut.id}:${index}`) setShiftHovered(null);
                                }}
                                onClick={event => void start(shortcut.id, key, event.shiftKey && !!key && canAppend, index, event.currentTarget)}
                              >
                                <EditShortcutIcon />
                              </button>
                            </div>
                            {(key || index === resetSlot) && (
                              <div className="keyboard-settings-binding-actions">
                                {key && (
                                  <button
                                    type="button"
                                    className="keyboard-icon-btn"
                                    aria-label={clearAriaLabel}
                                    title={clearAriaLabel}
                                    disabled={state.busy || !!editing || keystrokes}
                                    onClick={() => void applyRowUpdate(shortcut.id, { type: "remove", accelerator: key })}
                                  >
                                    <ClearShortcutIcon />
                                  </button>
                                )}
                                {index === resetSlot && (
                                  <button
                                    type="button"
                                    className="keyboard-icon-btn"
                                    aria-label={resetAriaLabel}
                                    title={resetAriaLabel}
                                    disabled={state.busy || !!editing || keystrokes}
                                    onClick={() => void applyRowUpdate(shortcut.id, { type: "reset" })}
                                  >
                                    <ResetShortcutIcon />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  {rowError && <div role="alert" className="keyboard-row-error">{rowError}</div>}
                </li>
              );
            })}
          </ul>
        </div>
      ) : !showTopPreferencesCard ? (
        <div className="settings-general-card keyboard-settings-card">
          <p role="status" className="keyboard-settings-empty">没有匹配的快捷键</p>
        </div>
      ) : null}

      <dialog
        ref={resetRef}
        className="codex-modal-dialog keyboard-confirm-dialog"
        aria-labelledby="keyboard-reset-title"
        aria-describedby="keyboard-reset-desc"
        onCancel={event => {
          event.preventDefault();
          if (!state.busy && !resetting) {
            setResetError(null);
            setResetOpen(false);
          }
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
            event.preventDefault();
          }
          event.stopPropagation();
        }}
      >
        <form
          onSubmit={event => {
            event.preventDefault();
            void handleResetAll();
          }}
        >
          <h3 id="keyboard-reset-title">重置所有键盘快捷键？</h3>
          <p id="keyboard-reset-desc">这将丢弃所有自定义快捷键并恢复默认设置</p>
          {resetError && <p role="alert" className="keyboard-dialog-error">{resetError}</p>}
          <div className="keyboard-dialog-actions">
            <button
              ref={resetCancelRef}
              type="button"
              className="secondary-btn"
              disabled={state.busy || resetting}
              onClick={() => {
                setResetError(null);
                setResetOpen(false);
              }}
            >
              取消
            </button>
            <button type="submit" className="keyboard-danger-btn" disabled={state.busy || resetting}>
              {resetting ? "重置中…" : "全部重置"}
            </button>
          </div>
        </form>
      </dialog>

      <dialog
        ref={reassignRef}
        className="codex-modal-dialog keyboard-confirm-dialog"
        aria-labelledby="keyboard-reassign-title"
        aria-describedby="keyboard-reassign-desc"
        onCancel={event => {
          event.preventDefault();
          if (!state.busy && reassign) {
            returnFocus.current = { id: reassign.targetId, index: reassign.originalIndex };
            setReassign(null);
          }
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
            event.preventDefault();
          }
          event.stopPropagation();
        }}
      >
        {reassign && (
          <form
            onSubmit={async event => {
              event.preventDefault();
              const pendingReassign = reassign;
              const ok = await applyRowUpdate(pendingReassign.targetId, pendingReassign.update);
              if (!mounted.current) return;
              returnFocus.current = { id: pendingReassign.targetId, index: pendingReassign.originalIndex };
              setReassign(null);
              if (!ok) return;
            }}
          >
            <h3 id="keyboard-reassign-title">
              重新分配 <kbd className="keyboard-dialog-kbd">{reassign.shortcut}</kbd>
            </h3>
            <dl id="keyboard-reassign-desc" className="keyboard-reassign-dl">
              <dt>原命令</dt>
              <dd>{reassign.owner}</dd>
              <dt>新命令</dt>
              <dd>{reassign.destination}</dd>
            </dl>
            <div className="keyboard-dialog-actions">
              <button
                ref={reassignCancelRef}
                type="button"
                className="secondary-btn"
                disabled={state.busy}
                onClick={() => {
                  returnFocus.current = { id: reassign.targetId, index: reassign.originalIndex };
                  setReassign(null);
                }}
              >
                取消
              </button>
              <button type="submit" className="primary-btn" disabled={state.busy}>
                重新分配
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
};
