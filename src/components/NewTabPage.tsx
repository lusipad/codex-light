import React from "react";
import {
  DiffIcon,
  FolderIcon,
  GlobeIcon,
  SideChatBubbleIcon,
  TerminalIcon,
} from "./Icons";
import { shortcutById } from "../shortcuts";
import { BrowserToolbar } from "./BrowserToolbar";
import "./NewTabPage.css";

export interface NewTabRecentItem {
  id: string;
  title: string;
  url: string;
}

export interface NewTabPageProps {
  onOpenChanges: () => void;
  onOpenTerminal: () => void;
  onOpenFiles: () => void;
  onOpenSideChat?: () => void;
  canOpenSideChat?: boolean;
  sideChatDisabledReason?: string;
  onNavigateUrl: (url: string) => void;
  onClose: () => void;
  onNotify: (message: string) => void;
  onOpenBrowserSettings?: () => void;
  recentTabs?: NewTabRecentItem[];
  onSelectRecent?: (id: string) => void;
}

export const NewTabPage: React.FC<NewTabPageProps> = ({
  onOpenChanges,
  onOpenTerminal,
  onOpenFiles,
  onOpenSideChat,
  canOpenSideChat = true,
  sideChatDisabledReason,
  onNavigateUrl,
  onClose,
  onNotify,
  onOpenBrowserSettings,
  recentTabs = [],
  onSelectRecent,
}) => {
  const sideChatEnabled = Boolean(onOpenSideChat) && canOpenSideChat;
  const resolvedSideChatDisabledReason = sideChatEnabled
    ? ""
    : sideChatDisabledReason || "此处无法使用侧边聊天";
  const tools = [
    {
      title: "侧边聊天",
      icon: <SideChatBubbleIcon size={16} />,
      onClick: sideChatEnabled ? onOpenSideChat : undefined,
      shortcut: shortcutById("open-side-chat")?.keys || "Ctrl+Alt+S",
      disabledReason: resolvedSideChatDisabledReason,
    },
    {
      title: "变更",
      icon: <DiffIcon size={16} />,
      onClick: onOpenChanges,
      shortcut: shortcutById("open-review-tab")?.keys,
      disabledReason: "",
    },
    {
      title: "终端",
      icon: <TerminalIcon size={16} />,
      onClick: onOpenTerminal,
      shortcut: shortcutById("toggle-terminal")?.keys,
      disabledReason: "",
    },
    {
      title: "文件",
      icon: <FolderIcon size={16} />,
      onClick: onOpenFiles,
      shortcut: shortcutById("file-search")?.keys,
      disabledReason: "",
    },
  ];

  return (
    <div className="new-tab-page-container" data-testid="new-tab-page">
      <BrowserToolbar
        canGoBack={false}
        canGoForward={false}
        addressPlaceholder="搜索文件或输入 URL"
        onBack={() => {}}
        onForward={() => {}}
        onNavigate={onNavigateUrl}
        onClose={onClose}
        onNotify={onNotify}
        onOpenBrowserSettings={onOpenBrowserSettings}
      />

      <div className="new-tab-body">
        <section className="new-tab-section" aria-labelledby="new-tab-tools-heading">
          <h2 id="new-tab-tools-heading" className="new-tab-section-heading">打开</h2>
          <div className="tools-card-grid">
            {tools.map((tool) => (
              <button
                key={tool.title}
                type="button"
                className="tool-card clickable"
                onClick={tool.onClick}
                disabled={!tool.onClick}
                title={tool.disabledReason || tool.title}
                aria-label={tool.disabledReason ? `${tool.title}：${tool.disabledReason}` : tool.title}
              >
                <span className="tool-card-left">
                  <span className="tool-card-icon" aria-hidden="true">{tool.icon}</span>
                  <span className="tool-card-title">{tool.title}</span>
                </span>
                {tool.shortcut && (
                  <span className="tool-card-right">
                    <kbd className="key-shortcut-badge">{tool.shortcut}</kbd>
                  </span>
                )}
              </button>
            ))}
          </div>
        </section>

        {recentTabs.length > 0 && (
          <section className="new-tab-section" aria-labelledby="new-tab-recent-heading">
            <h2 id="new-tab-recent-heading" className="new-tab-section-heading">推荐</h2>
            <div className="tools-card-grid">
              {recentTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className="tool-card clickable"
                  onClick={() => onSelectRecent?.(tab.id)}
                  title={tab.url}
                >
                  <span className="tool-card-left">
                    <span className="tool-card-icon" aria-hidden="true"><GlobeIcon size={16} /></span>
                    <span className="tool-card-title">{tab.title}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
