import React, { useEffect, useId, useRef, useState } from "react";
import { copyTextToClipboard } from "../clipboard";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CloseIcon,
  CopyIcon,
  DownloadIcon,
  EllipsisIcon,
  ExternalWindowIcon,
  RefreshIcon,
  SettingsIcon,
  ShieldIcon,
} from "./Icons";
import "./BrowserToolbar.css";

export interface BrowserToolbarProps {
  currentUrl?: string;
  canGoBack: boolean;
  canGoForward: boolean;
  loading?: boolean;
  nativeEngine?: boolean;
  addressPlaceholder?: string;
  onBack: () => void;
  onForward: () => void;
  onReload?: () => void;
  onNavigate: (url: string) => void;
  onClose: () => void;
  onNotify: (message: string) => void;
  onOpenBrowserSettings?: () => void;
  onPopoverOpenChange?: (open: boolean) => void;
}

function normalizeNavigationInput(input: string): string {
  const query = input.trim();
  if (/^about:blank$/i.test(query)) return "about:blank";
  if (/^https?:\/\//i.test(query)) return query;
  if (/^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/.*)?$/i.test(query)) {
    return `http://${query}`;
  }
  if (/^[\w.-]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(query)) {
    return `https://${query}`;
  }
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

function urlParts(url: string) {
  try {
    const parsed = new URL(url);
    return { protocol: parsed.protocol, host: parsed.host || "本地页面" };
  } catch {
    return { protocol: "未知", host: "未知" };
  }
}

export const BrowserToolbar: React.FC<BrowserToolbarProps> = ({
  currentUrl = "",
  canGoBack,
  canGoForward,
  loading = false,
  nativeEngine: _nativeEngine = false,
  addressPlaceholder = "搜索文件或输入 URL",
  onBack,
  onForward,
  onReload,
  onNavigate,
  onClose: _onClose,
  onNotify,
  onOpenBrowserSettings,
  onPopoverOpenChange,
}) => {
  const instanceId = useId().replace(/:/g, "");
  const toolbarRef = useRef<HTMLDivElement>(null);
  const addressInputRef = useRef<HTMLInputElement>(null);
  const siteTriggerRef = useRef<HTMLButtonElement>(null);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);
  const [addressInput, setAddressInput] = useState(currentUrl);
  const [sitePosition, setSitePosition] = useState({ top: 0, left: 0 });
  const [morePosition, setMorePosition] = useState({ top: 0, left: 0 });
  const parts = currentUrl ? urlParts(currentUrl) : null;
  const isHttps = parts?.protocol === "https:";
  const isHttp = parts?.protocol === "http:";

  useEffect(() => {
    setAddressInput(currentUrl);
  }, [currentUrl]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "l"
      ) {
        const target = event.target as Node | null;
        const toolbar = toolbarRef.current;
        const drawer = toolbar?.closest(".diff-drawer");
        if (target && (toolbar?.contains(target) || drawer?.contains(target))) {
          event.preventDefault();
          addressInputRef.current?.focus();
          addressInputRef.current?.select();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  const positionPopover = (
    event: React.MouseEvent<HTMLButtonElement>,
    setter: (position: { top: number; left: number }) => void,
    popoverWidth: number
  ) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const left = Math.max(8, Math.min(rect.right - popoverWidth, vw - popoverWidth - 8));
    setter({ top: rect.bottom + 4, left });
  };

  const handleOpenBrowserSettings = () => {
    (document.getElementById(`${instanceId}-more`) as any)?.hidePopover?.();
    if (onOpenBrowserSettings) {
      onOpenBrowserSettings();
      return;
    }
    if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
      void import("@tauri-apps/api/event")
        .then(({ emitTo }) => emitTo("main", "mini-pet:open-settings", { section: "browser-use" }))
        .catch(() => {
          onNotify("请在「设置 → 浏览器」中调整内置浏览器设置");
        });
      return;
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("codex:open-settings", { detail: { section: "browser-use" } }));
    }
    onNotify("请在「设置 → 浏览器」中调整内置浏览器设置");
  };

  const focusMenuItem = (event: React.SyntheticEvent<HTMLElement>) => {
    const toggle = event.nativeEvent as ToggleEvent;
    const target = event.currentTarget;
    let hasOpenPopover = toggle.newState === "open";
    try {
      hasOpenPopover = Boolean(document.querySelector("[popover]:popover-open"));
    } catch {
      hasOpenPopover = toggle.newState === "open";
    }
    onPopoverOpenChange?.(hasOpenPopover);
    if (toggle.newState === "open" && target) {
      requestAnimationFrame(() => {
        target.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
      });
    }
  };

  return (
    <div ref={toolbarRef} className="browser-nav-bar" data-testid="browser-toolbar" data-loading={String(loading)}>
      <div className="browser-nav-buttons">
        <button
          type="button"
          className="browser-nav-btn"
          data-testid="browser-back-btn"
          onClick={onBack}
          disabled={!canGoBack}
          title={canGoBack ? "返回" : "没有可返回的地址"}
          aria-label="返回"
        >
          <ArrowLeftIcon size={14} />
        </button>
        <button
          type="button"
          className="browser-nav-btn"
          data-testid="browser-forward-btn"
          onClick={onForward}
          disabled={!canGoForward}
          title={canGoForward ? "前进" : "没有可前进的地址"}
          aria-label="前进"
        >
          <ArrowRightIcon size={14} />
        </button>
        <button
          type="button"
          className="browser-nav-btn circle-btn"
          data-testid="browser-reload-btn"
          onClick={onReload}
          disabled={!onReload}
          title={onReload ? (loading ? "停止加载" : "重新加载页面") : "当前没有可刷新的网页"}
          aria-label={loading ? "停止加载" : "重新加载页面"}
        >
          {loading ? <CloseIcon size={13} /> : <RefreshIcon size={13} />}
        </button>
      </div>

      <form
        className="browser-address-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!addressInput.trim()) return;
          onNavigate(normalizeNavigationInput(addressInput));
        }}
      >
        <div className="browser-address-pill">
          <input
            ref={addressInputRef}
            type="text"
            className="browser-address-input"
            data-testid="browser-address-input"
            placeholder={addressPlaceholder}
            aria-label={addressPlaceholder}
            value={addressInput}
            onChange={(event) => setAddressInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return;
              if (event.key === "Escape") {
                event.preventDefault();
                setAddressInput(currentUrl);
                event.currentTarget.blur();
              }
            }}
            spellCheck={false}
          />
          <div className="browser-address-trailing-actions">
            <button
              ref={siteTriggerRef}
              type="button"
              className="browser-address-icon-btn"
              title="查看网站信息"
              aria-label="查看网站信息"
              onClick={(event) => positionPopover(event, setSitePosition, 300)}
              {...({ popovertarget: `${instanceId}-site` } as any)}
            >
              <ShieldIcon size={14} />
            </button>
            <button
              type="button"
              className="browser-address-icon-btn"
              disabled
              aria-disabled="true"
              title="内置浏览器暂不支持下载管理"
              aria-label="下载"
            >
              <DownloadIcon size={14} />
            </button>
            <button
              ref={moreTriggerRef}
              type="button"
              className="browser-address-icon-btn"
              title="浏览器选项"
              aria-label="浏览器选项"
              onClick={(event) => positionPopover(event, setMorePosition, 232)}
              {...({ popovertarget: `${instanceId}-more` } as any)}
            >
              <EllipsisIcon size={14} />
            </button>
          </div>
        </div>
      </form>

      <div
        id={`${instanceId}-site`}
        className="browser-info-popover"
        style={sitePosition}
        onToggle={focusMenuItem}
        {...({ popover: "auto" } as any)}
      >
        <h2 className={isHttp ? "browser-info-status is-insecure" : "browser-info-status"}>
          {!parts ? "新标签页" : isHttps ? "连接安全" : isHttp ? "连接不安全" : "网站信息"}
        </h2>
        {parts ? (
          <>
            <dl>
              <dt>网站</dt>
              <dd>{parts.host}</dd>
              <dt>地址</dt>
              <dd className="browser-info-url">{currentUrl}</dd>
            </dl>
            <p className="browser-info-note">
              {isHttps
                ? "你与此网站之间的连接已通过 HTTPS 加密。"
                : isHttp
                  ? "连接不安全。此网站未使用加密连接，请勿输入敏感信息。"
                  : "当前页面为内置浏览器本地页面。"}
            </p>
          </>
        ) : (
          <p className="browser-info-note">当前尚未打开远程网站。</p>
        )}
      </div>

      <div
        id={`${instanceId}-more`}
        className="browser-more-popover"
        role="menu"
        aria-label="浏览器选项"
        style={morePosition}
        onToggle={focusMenuItem}
        {...({ popover: "auto" } as any)}
      >
        <button
          type="button"
          role="menuitem"
          disabled={!currentUrl}
          aria-disabled={!currentUrl || undefined}
          title={currentUrl ? "复制页面地址" : "当前尚未打开网页"}
          onClick={async () => {
            (document.getElementById(`${instanceId}-more`) as any)?.hidePopover?.();
            const ok = await copyTextToClipboard(currentUrl);
            onNotify(ok ? "已复制页面地址" : "复制页面地址失败");
          }}
        >
          <CopyIcon size={14} />
          <span>复制页面地址</span>
        </button>
        {currentUrl ? (
          <a
            href={currentUrl}
            target="_blank"
            rel="noreferrer"
            role="menuitem"
            onClick={() => {
              (document.getElementById(`${instanceId}-more`) as any)?.hidePopover?.();
            }}
          >
            <ExternalWindowIcon size={14} />
            <span>在外部浏览器中打开</span>
          </a>
        ) : (
          <button
            type="button"
            role="menuitem"
            disabled
            aria-disabled="true"
            title="当前尚未打开网页"
          >
            <ExternalWindowIcon size={14} />
            <span>在外部浏览器中打开</span>
          </button>
        )}

        <div className="browser-more-sep" role="separator" />

        <button
          type="button"
          role="menuitem"
          disabled
          aria-disabled="true"
          title="内置浏览器暂不支持页面内查找"
        >
          <span>在页面中查找</span>
        </button>
        <button
          type="button"
          role="menuitem"
          disabled
          aria-disabled="true"
          title="内置浏览器暂不支持独立页面缩放"
        >
          <span>缩放</span>
        </button>
        <button
          type="button"
          role="menuitem"
          disabled
          aria-disabled="true"
          title="内置浏览器暂不支持打印页面"
        >
          <span>打印</span>
        </button>

        <div className="browser-more-sep" role="separator" />

        <button
          type="button"
          role="menuitem"
          disabled
          aria-disabled="true"
          title="内置浏览器暂不支持管理扩展程序"
        >
          <span>扩展程序</span>
        </button>
        <button
          type="button"
          role="menuitem"
          disabled
          aria-disabled="true"
          title="内置浏览器暂不支持查看历史记录"
        >
          <span>历史记录</span>
        </button>
        <button
          type="button"
          role="menuitem"
          disabled
          aria-disabled="true"
          title="内置浏览器暂不支持清除浏览数据"
        >
          <span>清除浏览数据</span>
        </button>

        <div className="browser-more-sep" role="separator" />

        <button
          type="button"
          role="menuitem"
          onClick={handleOpenBrowserSettings}
        >
          <SettingsIcon size={14} />
          <span>浏览器设置</span>
        </button>
      </div>
    </div>
  );
};
