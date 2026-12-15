import React, { useEffect, useId, useRef, useState } from "react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CloseIcon,
  RightPanelIcon,
  SidebarLeftIcon,
} from "./Icons";
import "./AppTitleBar.css";

export interface AppTitleBarProps {
  canGoBack: boolean;
  canGoForward: boolean;
  sidebarCollapsed: boolean;
  onBack: () => void;
  onForward: () => void;
  onToggleSidebar?: () => void;
  onToggleTabs?: () => void;
  tabsVisible?: boolean;
  onCommand: (command: string) => void;
}

type MenuEntry =
  | { type: "separator" }
  | { type: "item"; id: string; label: string; shortcut?: string; danger?: boolean };

const MENU_SECTIONS: Array<{ id: string; label: string; entries: MenuEntry[] }> = [
  {
    id: "file",
    label: "文件",
    entries: [
      { type: "item", id: "new-chat", label: "新聊天", shortcut: "Ctrl+N" },
      { type: "item", id: "new-standalone-chat", label: "新建独立聊天", shortcut: "Ctrl+Alt+O" },
      { type: "item", id: "open-workspace", label: "打开文件夹…", shortcut: "Ctrl+O" },
      { type: "separator" },
      { type: "item", id: "settings", label: "设置…", shortcut: "Ctrl+," },
      { type: "separator" },
      { type: "item", id: "quit", label: "退出", shortcut: "Ctrl+Q", danger: true },
    ],
  },
  {
    id: "edit",
    label: "编辑",
    entries: [
      { type: "item", id: "edit-undo", label: "撤销", shortcut: "Ctrl+Z" },
      { type: "item", id: "edit-redo", label: "重做", shortcut: "Ctrl+Y" },
      { type: "separator" },
      { type: "item", id: "edit-cut", label: "剪切", shortcut: "Ctrl+X" },
      { type: "item", id: "edit-copy", label: "复制", shortcut: "Ctrl+C" },
      { type: "item", id: "edit-paste", label: "粘贴", shortcut: "Ctrl+V" },
      { type: "item", id: "edit-delete", label: "删除" },
      { type: "item", id: "edit-select-all", label: "全选", shortcut: "Ctrl+A" },
    ],
  },
  {
    id: "view",
    label: "视图",
    entries: [
      { type: "item", id: "toggle-sidebar", label: "显示/隐藏侧边栏", shortcut: "Ctrl+B" },
      { type: "item", id: "toggle-terminal", label: "打开终端", shortcut: "Ctrl+`" },
      { type: "item", id: "toggle-bottom-panel", label: "显示/隐藏底部面板", shortcut: "Ctrl+J" },
      { type: "item", id: "toggle-changes", label: "显示/隐藏“变更”面板", shortcut: "Ctrl+Alt+B" },
      { type: "separator" },
      { type: "item", id: "command-palette", label: "打开命令菜单", shortcut: "Ctrl+K" },
      { type: "item", id: "file-search", label: "搜索文件…", shortcut: "Ctrl+P" },
      { type: "separator" },
      { type: "item", id: "reload", label: "重新加载", shortcut: "Ctrl+R" },
      { type: "item", id: "zoom-in", label: "放大", shortcut: "Ctrl++" },
      { type: "item", id: "zoom-out", label: "缩小", shortcut: "Ctrl+-" },
      { type: "item", id: "zoom-reset", label: "实际大小", shortcut: "Ctrl+0" },
      { type: "item", id: "toggle-fullscreen", label: "全屏", shortcut: "F11" },
    ],
  },
  {
    id: "help",
    label: "帮助",
    entries: [
      { type: "item", id: "documentation", label: "文档" },
      { type: "item", id: "open-config-toml", label: "打开 config.toml" },
      { type: "item", id: "about", label: "关于 Codex" },
    ],
  },
];

function MinimizeIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M2 7h10" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function MaximizeIcon({ maximized }: { maximized: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      {maximized ? (
        <path d="M4.5 4.5V2.5h7v7h-2m-7-5h7v7h-7z" fill="none" stroke="currentColor" strokeWidth="1.1" />
      ) : (
        <rect x="2.5" y="2.5" width="9" height="9" rx="1" fill="none" stroke="currentColor" strokeWidth="1.1" />
      )}
    </svg>
  );
}

export const AppTitleBar: React.FC<AppTitleBarProps> = ({
  canGoBack,
  canGoForward,
  sidebarCollapsed,
  onBack,
  onForward,
  onToggleSidebar,
  onToggleTabs,
  tabsVisible,
  onCommand,
}) => {
  const instanceId = useId().replace(/:/g, "");
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const openSectionIdRef = useRef<string | null>(null);
  const closedByCommandRef = useRef(false);
  const switchingMenuRef = useRef(false);
  const lastEditableRef = useRef<HTMLElement | null>(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const [maximized, setMaximized] = useState(false);

  const isEditableElement = (node: EventTarget | null): node is HTMLElement => {
    if (typeof HTMLElement === "undefined" || !(node instanceof HTMLElement)) return false;
    if (node.closest(".app-titlebar")) return false;
    if (typeof HTMLTextAreaElement !== "undefined" && node instanceof HTMLTextAreaElement) {
      return !node.disabled;
    }
    if (typeof HTMLInputElement !== "undefined" && node instanceof HTMLInputElement) {
      const nonTextTypes = new Set([
        "button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit",
      ]);
      return !node.disabled && !nonTextTypes.has(node.type);
    }
    return node.isContentEditable;
  };

  useEffect(() => {
    if (typeof document === "undefined" || typeof document.addEventListener !== "function") return;
    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (typeof HTMLElement !== "undefined" && target instanceof HTMLElement && target.closest(".app-titlebar")) {
        return;
      }
      lastEditableRef.current = isEditableElement(target) ? target : null;
    };
    document.addEventListener("focusin", handleFocusIn, true);
    return () => {
      document.removeEventListener("focusin", handleFocusIn, true);
    };
  }, []);

  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;
    let disposed = false;
    let revision = 0;
    let unlisten: (() => void) | undefined;
    void import("@tauri-apps/api/window").then(async ({ getCurrentWindow }) => {
      if (disposed) return;
      const appWindow = getCurrentWindow();
      const refresh = async () => {
        const currentRevision = ++revision;
        const next = await appWindow.isMaximized();
        if (!disposed && currentRevision === revision) setMaximized(next);
      };
      const stop = await appWindow.onResized(() => {
        void refresh().catch(console.error);
      });
      if (disposed) { stop(); return; }
      unlisten = stop;
      await refresh();
    }).catch(console.error);
    return () => { disposed = true; unlisten?.(); };
  }, []);

  const openSectionMenu = (sectionId: string) => {
    if (typeof document === "undefined") return;
    const trigger = triggerRefs.current[sectionId];
    const popover = document.getElementById(`${instanceId}-${sectionId}`);
    if (!trigger || !popover) return;
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = typeof window !== "undefined" && Number.isFinite(window.innerWidth) ? window.innerWidth : 1280;
    setMenuPosition({
      top: rect.bottom + 4,
      left: Math.max(8, Math.min(rect.left, viewportWidth - 260)),
    });
    if (!popover.matches?.(":popover-open")) {
      switchingMenuRef.current = true;
      (popover as any).showPopover?.();
    }
  };

  const runCommand = (command: string, popover: HTMLElement) => {
    closedByCommandRef.current = true;
    if (popover.matches?.(":popover-open") ?? true) {
      (popover as any).hidePopover?.();
    }
    if (command.startsWith("edit-")) {
      const action = command.slice("edit-".length).replace("select-all", "selectAll");
      const editable = lastEditableRef.current?.isConnected ? lastEditableRef.current : null;
      const docSelection = typeof window !== "undefined" ? (window.getSelection?.()?.toString() ?? "") : "";
      const editableHasSelection = editable != null && (
        (typeof HTMLTextAreaElement !== "undefined" && editable instanceof HTMLTextAreaElement) ||
        (typeof HTMLInputElement !== "undefined" && editable instanceof HTMLInputElement)
      ) && editable.selectionStart !== editable.selectionEnd;
      const shouldFocusEditable = editable != null && !(command === "edit-copy" && docSelection.length > 0 && !editableHasSelection);
      if (shouldFocusEditable) {
        editable.focus({ preventScroll: true });
      }
      if (command === "edit-paste") {
        let completed = false;
        try {
          completed = document.execCommand("paste");
        } catch {
          completed = false;
        }
        if (completed) return;
        if (editable && typeof navigator !== "undefined" && navigator.clipboard?.readText) {
          void navigator.clipboard.readText().then((text) => {
            if (!editable.isConnected) {
              onCommand("edit-unavailable");
              return;
            }
            editable.focus({ preventScroll: true });
            let inserted = false;
            try {
              inserted = document.execCommand("insertText", false, text);
            } catch {
              inserted = false;
            }
            if (
              !inserted &&
              (editable instanceof HTMLTextAreaElement || editable instanceof HTMLInputElement) &&
              !editable.readOnly &&
              !editable.disabled
            ) {
              const start = editable.selectionStart ?? editable.value.length;
              const end = editable.selectionEnd ?? start;
              const nextValue = editable.value.slice(0, start) + text + editable.value.slice(end);
              const proto = editable instanceof HTMLTextAreaElement
                ? HTMLTextAreaElement.prototype
                : HTMLInputElement.prototype;
              const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
              if (setter) setter.call(editable, nextValue);
              else editable.value = nextValue;
              const caret = start + text.length;
              editable.setSelectionRange?.(caret, caret);
              editable.dispatchEvent(new Event("input", { bubbles: true }));
              inserted = true;
            }
            if (!inserted) onCommand("edit-unavailable");
          }).catch(() => {
            onCommand("edit-unavailable");
          });
          return;
        }
        onCommand("edit-unavailable");
        return;
      }
      let completed = false;
      try {
        completed = document.execCommand(action);
      } catch {
        completed = false;
      }
      if (!completed && command === "edit-select-all" && editable && (
        editable instanceof HTMLTextAreaElement || editable instanceof HTMLInputElement
      )) {
        editable.select();
        completed = true;
      }
      if (!completed) onCommand("edit-unavailable");
      return;
    }
    onCommand(command);
  };

  const handleMenuKeys = (event: React.KeyboardEvent<HTMLElement>, sectionIndex: number) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      event.stopPropagation();
      const nextIndex = (sectionIndex + (event.key === "ArrowRight" ? 1 : -1) + MENU_SECTIONS.length) % MENU_SECTIONS.length;
      openSectionMenu(MENU_SECTIONS[nextIndex].id);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")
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
          : (current - 1 + buttons.length) % buttons.length;
    buttons[next].focus();
  };

  const runWindowCommand = async (command: "minimize" | "maximize" | "close") => {
    if (!("__TAURI_INTERNALS__" in window)) {
      onCommand("window-unavailable");
      return;
    }
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const appWindow = getCurrentWindow();
      if (command === "minimize") await appWindow.minimize();
      else if (command === "maximize") await appWindow.toggleMaximize();
      else await appWindow.close();
    } catch (error) {
      console.error(`[AppTitleBar] window command "${command}" failed:`, error);
      onCommand("window-command-error");
    }
  };

  return (
    <header
      className="app-titlebar"
      data-tauri-drag-region
      onDoubleClick={(event) => {
        if ((event.target as HTMLElement).closest("button, a, [popover]")) return;
        void runWindowCommand("maximize");
      }}
    >
      <div className={`app-titlebar-leading${sidebarCollapsed ? " is-collapsed" : ""}`} data-tauri-drag-region>
        <div className="app-titlebar-rail-slot" data-tauri-drag-region>
          {onToggleSidebar && (
            <button
              type="button"
              className="app-titlebar-icon app-titlebar-sidebar-toggle"
              onClick={onToggleSidebar}
              aria-label={sidebarCollapsed ? "展开侧边栏" : "隐藏侧边栏"}
              data-tooltip={sidebarCollapsed ? "展开侧边栏" : "隐藏侧边栏"}
              data-tooltip-shortcut="Ctrl+B"
            >
              <SidebarLeftIcon size={16} />
            </button>
          )}
        </div>

        <nav className="app-titlebar-menus" aria-label="应用程序菜单">
          {MENU_SECTIONS.map((section, sectionIndex) => {
            const popoverId = `${instanceId}-${section.id}`;
            return (
              <React.Fragment key={section.id}>
                <button
                  ref={(node) => { triggerRefs.current[section.id] = node; }}
                  type="button"
                  className="app-titlebar-menu-trigger"
                  aria-label={section.label}
                  onMouseDown={(event) => {
                    if (typeof document !== "undefined" && isEditableElement(document.activeElement)) {
                      lastEditableRef.current = document.activeElement;
                      event.preventDefault();
                    }
                  }}
                  onMouseEnter={() => {
                    const currentOpen = openSectionIdRef.current;
                    if (currentOpen && currentOpen !== section.id) {
                      openSectionMenu(section.id);
                    }
                  }}
                  onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    const viewportWidth = typeof window !== "undefined" && Number.isFinite(window.innerWidth) ? window.innerWidth : 1280;
                    setMenuPosition({
                      top: rect.bottom + 4,
                      left: Math.max(8, Math.min(rect.left, viewportWidth - 260)),
                    });
                  }}
                  {...({ popovertarget: popoverId } as any)}
                >
                  {section.label}
                </button>
                <div
                  id={popoverId}
                  className="app-titlebar-popover"
                  role="menu"
                  aria-label={section.label}
                  style={{ top: menuPosition.top, left: menuPosition.left }}
                  onKeyDown={(event) => handleMenuKeys(event, sectionIndex)}
                  onToggle={(event: any) => {
                    const popover = event.currentTarget as HTMLElement;
                    if (event.newState === "open") {
                      openSectionIdRef.current = section.id;
                      closedByCommandRef.current = false;
                      switchingMenuRef.current = false;
                      requestAnimationFrame(() => {
                        if (popover.matches?.(":popover-open")) {
                          popover.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
                        }
                      });
                    } else {
                      if (openSectionIdRef.current === section.id) {
                        openSectionIdRef.current = null;
                      }
                      const skipFocus = closedByCommandRef.current || switchingMenuRef.current;
                      closedByCommandRef.current = false;
                      if (!skipFocus) {
                        const anotherOpen = typeof document !== "undefined" && MENU_SECTIONS.some(
                          (other) => other.id !== section.id && document.getElementById(`${instanceId}-${other.id}`)?.matches?.(":popover-open")
                        );
                        if (!anotherOpen) {
                          triggerRefs.current[section.id]?.focus({ preventScroll: true });
                        }
                      }
                    }
                  }}
                  {...({ popover: "auto" } as any)}
                >
                  {section.entries.map((entry, index) => {
                    if (entry.type === "separator") {
                      return <div key={`${section.id}-separator-${index}`} className="app-titlebar-menu-separator" role="separator" />;
                    }
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        role="menuitem"
                        disabled={entry.id === "toggle-sidebar" && !onToggleSidebar}
                        className={`app-titlebar-menu-item ${entry.danger ? "danger" : ""}`}
                        onMouseDown={(event) => {
                          if (entry.id.startsWith("edit-")) {
                            event.preventDefault();
                          }
                        }}
                        onClick={(event) => {
                          const popover = event.currentTarget.closest("[popover]") as HTMLElement;
                          runCommand(entry.id, popover);
                        }}
                      >
                        <span>{entry.label}</span>
                        {entry.shortcut && <kbd>{entry.shortcut}</kbd>}
                      </button>
                    );
                  })}
                </div>
              </React.Fragment>
            );
          })}
        </nav>

        <div className="app-titlebar-nav">
          <button
            type="button"
            className="app-titlebar-icon app-titlebar-history-btn"
            onClick={onBack}
            disabled={!canGoBack}
            aria-label="返回"
            data-tooltip="返回"
          >
            <ArrowLeftIcon size={15} />
          </button>
          <button
            type="button"
            className="app-titlebar-icon app-titlebar-history-btn"
            onClick={onForward}
            disabled={!canGoForward}
            aria-label="前进"
            data-tooltip="前进"
          >
            <ArrowRightIcon size={15} />
          </button>
        </div>
      </div>

      <div className="app-titlebar-drag-space" data-tauri-drag-region />

      <div className="app-titlebar-trailing">
        <button
          type="button"
          className={`app-titlebar-icon app-titlebar-tabs-toggle${tabsVisible ? " active" : ""}`}
          onClick={() => {
            if (onToggleTabs) onToggleTabs();
            else onCommand("toggle-changes");
          }}
          aria-label="显示标签页"
          aria-pressed={tabsVisible}
          data-tooltip="显示标签页"
          data-tooltip-shortcut="Ctrl+Alt+B"
        >
          <RightPanelIcon size={16} />
        </button>
      </div>

      <div className="app-window-controls" onMouseDown={(event) => event.stopPropagation()}>
        <button type="button" className="app-window-control" onClick={() => void runWindowCommand("minimize")} aria-label="最小化" title="最小化">
          <MinimizeIcon />
        </button>
        <button type="button" className="app-window-control" onClick={() => void runWindowCommand("maximize")} aria-label={maximized ? "还原" : "最大化"} title={maximized ? "还原" : "最大化"}>
          <MaximizeIcon maximized={maximized} />
        </button>
        <button type="button" className="app-window-control close" onClick={() => void runWindowCommand("close")} aria-label="关闭" title="关闭">
          <CloseIcon size={14} />
        </button>
      </div>
    </header>
  );
};
