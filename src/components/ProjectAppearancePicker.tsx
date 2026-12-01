import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type {
  ProjectAppearance,
  ProjectAppearanceColor,
  ProjectAppearanceIconId,
} from "../types";
import { CircleXmarkFillIcon, ProjectMarkerIcon, SearchIcon } from "./Icons";
import "./ProjectAppearancePicker.css";

export interface ProjectAppearanceColorOption {
  id: ProjectAppearanceColor;
  label: string;
  light: string;
  dark: string;
}

export const PROJECT_APPEARANCE_COLORS: readonly ProjectAppearanceColorOption[] = [
  { id: "black", label: "默认", light: "#1a1c1f", dark: "#dfdfdf" },
  { id: "orange", label: "橙色", light: "#fb6a22", dark: "#ff8549" },
  { id: "yellow", label: "黄色", light: "#ffc300", dark: "#ffd240" },
  { id: "green", label: "绿色", light: "#04b84c", dark: "#40c977" },
  { id: "blue", label: "蓝色", light: "#0285ff", dark: "#339cff" },
  { id: "purple", label: "紫色", light: "#924ff7", dark: "#ad7bf9" },
  { id: "pink", label: "粉色", light: "#ff66ad", dark: "#ff8cc1" },
  { id: "red", label: "红色", light: "#fa423e", dark: "#ff6764" },
];

export interface ProjectAppearanceIconOption {
  id: ProjectAppearanceIconId;
  label: string;
  keywords: string[];
}

export const PROJECT_APPEARANCE_ICONS: readonly ProjectAppearanceIconOption[] = [
  { id: "folder", label: "文件夹", keywords: ["folder", "目录", "项目"] },
  { id: "currency-dollar", label: "美元", keywords: ["dollar", "money", "finance", "金融", "财务", "支付"] },
  { id: "book", label: "书", keywords: ["book", "docs", "文档", "阅读", "知识"] },
  { id: "graduation-cap", label: "毕业帽", keywords: ["education", "learn", "学习", "课程", "学校"] },
  { id: "edit", label: "铅笔", keywords: ["edit", "pencil", "编辑", "修改", "笔记"] },
  { id: "writing", label: "写作", keywords: ["writing", "pen", "写作", "文章", "博客"] },
  { id: "function", label: "代码括号", keywords: ["code", "function", "dev", "代码", "函数", "开发"] },
  { id: "terminal", label: "终端", keywords: ["terminal", "cli", "shell", "命令行", "终端"] },
  { id: "music", label: "音乐", keywords: ["music", "audio", "声音", "音乐", "播客"] },
  { id: "popcorn", label: "爆米花", keywords: ["movie", "video", "media", "视频", "电影", "娱乐"] },
  { id: "customize", label: "自定义", keywords: ["customize", "settings", "sliders", "设置", "配置"] },
  { id: "palette", label: "调色板", keywords: ["palette", "design", "art", "设计", "画图", "主题"] },
  { id: "stethoscope", label: "听诊器", keywords: ["medical", "doctor", "医疗", "诊断", "健康"] },
  { id: "health", label: "健康", keywords: ["health", "heart", "pulse", "健康", "监控"] },
  { id: "lotus", label: "莲花", keywords: ["lotus", "zen", "calm", "冥想", "生活"] },
  { id: "suitcase", label: "行李箱", keywords: ["work", "business", "briefcase", "工作", "办公", "商务"] },
  { id: "bar-chart", label: "条形图", keywords: ["chart", "analytics", "data", "图表", "数据", "统计"] },
  { id: "kettlebell", label: "壶铃", keywords: ["fitness", "gym", "运动", "健身"] },
  { id: "dumbbell", label: "哑铃", keywords: ["workout", "sport", "力量", "训练"] },
  { id: "logs", label: "日志", keywords: ["logs", "list", "notes", "日志", "记录", "清单"] },
  { id: "scale", label: "天平", keywords: ["scale", "law", "legal", "法律", "规则", "平衡"] },
  { id: "desk-globe", label: "地球旋转", keywords: ["globe", "world", "earth", "世界", "地理"] },
  { id: "plane", label: "飞机", keywords: ["plane", "travel", "flight", "旅行", "航班", "发布"] },
  { id: "globe", label: "地球仪", keywords: ["web", "network", "internet", "网络", "网站", "全球"] },
  { id: "wrench", label: "扳手", keywords: ["wrench", "tool", "fix", "工具", "维护", "构建"] },
  { id: "paw", label: "爪印", keywords: ["paw", "pet", "animal", "宠物", "动物"] },
  { id: "flask", label: "烧瓶", keywords: ["flask", "science", "lab", "实验", "测试", "研发"] },
  { id: "brain", label: "大脑", keywords: ["brain", "ai", "ml", "智能", "思考", "模型"] },
  { id: "heart", label: "心形", keywords: ["heart", "favorite", "love", "收藏", "喜爱"] },
  { id: "plant", label: "植物", keywords: ["plant", "nature", "grow", "自然", "成长", "绿色"] },
];

interface EmojiChoice {
  emoji: string;
  label: string;
  keywords: string[];
}

const CURATED_EMOJIS: readonly EmojiChoice[] = [
  { emoji: "📁", label: "文件夹", keywords: ["folder", "dir", "项目"] },
  { emoji: "🚀", label: "火箭", keywords: ["rocket", "launch", "ship", "发布", "启动"] },
  { emoji: "⚡", label: "闪电", keywords: ["zap", "fast", "perf", "性能", "快速"] },
  { emoji: "🔥", label: "火焰", keywords: ["fire", "hot", "热门", "冲刺"] },
  { emoji: "✨", label: "闪耀", keywords: ["sparkles", "ai", "magic", "亮点", "智能"] },
  { emoji: "💡", label: "灯泡", keywords: ["idea", "bulb", "灵感", "想法"] },
  { emoji: "🧠", label: "大脑", keywords: ["brain", "ai", "model", "智能", "思考"] },
  { emoji: "🤖", label: "机器人", keywords: ["bot", "robot", "agent", "代理", "自动化"] },
  { emoji: "💻", label: "电脑", keywords: ["laptop", "code", "dev", "代码", "开发"] },
  { emoji: "🖥️", label: "桌面", keywords: ["desktop", "app", "桌面", "客户端"] },
  { emoji: "📱", label: "手机", keywords: ["mobile", "phone", "app", "移动端"] },
  { emoji: "🌐", label: "网络", keywords: ["web", "globe", "网站", "全球"] },
  { emoji: "🛠️", label: "工具", keywords: ["tools", "build", "工具", "构建"] },
  { emoji: "⚙️", label: "齿轮", keywords: ["gear", "config", "设置", "引擎"] },
  { emoji: "🧪", label: "试管", keywords: ["test", "lab", "实验", "测试"] },
  { emoji: "🔬", label: "显微镜", keywords: ["research", "debug", "研究", "调试"] },
  { emoji: "📦", label: "包裹", keywords: ["package", "box", "sdk", "包", "发布"] },
  { emoji: "🗄️", label: "数据库", keywords: ["database", "storage", "存储", "归档"] },
  { emoji: "🔐", label: "安全锁", keywords: ["security", "auth", "安全", "权限"] },
  { emoji: "🧩", label: "拼图", keywords: ["plugin", "module", "插件", "模块"] },
  { emoji: "🎨", label: "调色板", keywords: ["design", "ui", "art", "设计", "界面"] },
  { emoji: "📐", label: "三角尺", keywords: ["pixel", "layout", "spec", "像素", "规格"] },
  { emoji: "📝", label: "备忘录", keywords: ["notes", "docs", "文档", "笔记"] },
  { emoji: "📚", label: "书本", keywords: ["books", "wiki", "知识库", "文档"] },
  { emoji: "📊", label: "图表", keywords: ["chart", "metrics", "数据", "报表"] },
  { emoji: "📈", label: "增长", keywords: ["growth", "trend", "增长", "指标"] },
  { emoji: "💰", label: "资金", keywords: ["money", "billing", "财务", "支付"] },
  { emoji: "🛒", label: "购物", keywords: ["shop", "commerce", "电商", "订单"] },
  { emoji: "🎯", label: "目标", keywords: ["target", "goal", "目标", "计划"] },
  { emoji: "🧭", label: "指南针", keywords: ["compass", "guide", "导航", "探索"] },
  { emoji: "🗂️", label: "索引", keywords: ["index", "organize", "整理", "目录"] },
  { emoji: "🏷️", label: "标签", keywords: ["tag", "label", "版本", "标记"] },
  { emoji: "💬", label: "对话", keywords: ["chat", "message", "聊天", "消息"] },
  { emoji: "🎧", label: "耳机", keywords: ["audio", "music", "voice", "音频", "语音"] },
  { emoji: "🎬", label: "影视", keywords: ["video", "film", "视频", "媒体"] },
  { emoji: "🎮", label: "游戏", keywords: ["game", "play", "游戏", "互动"] },
  { emoji: "🌱", label: "幼苗", keywords: ["seed", "grow", "新项目", "孵化"] },
  { emoji: "🌿", label: "绿叶", keywords: ["leaf", "green", "自然", "生态"] },
  { emoji: "🌟", label: "星星", keywords: ["star", "favorite", "星标", "重点"] },
  { emoji: "❤️", label: "红心", keywords: ["heart", "love", "收藏", "喜爱"] },
];

export function resolveProjectAppearanceColor(color?: ProjectAppearanceColor | null): string | undefined {
  if (!color || color === "black") return undefined;
  return `var(--project-color-${color})`;
}

export const ProjectAppearanceBadge: React.FC<{
  appearance?: ProjectAppearance | null;
  open?: boolean;
  size?: number;
  className?: string;
}> = ({ appearance, open = false, size = 16, className = "" }) => {
  if (appearance?.marker.kind === "emoji" && appearance.marker.emoji.trim()) {
    return (
      <span
        className={`project-appearance-emoji ${className}`.trim()}
        style={{ fontSize: size, lineHeight: 1 }}
        aria-hidden="true"
      >
        {appearance.marker.emoji}
      </span>
    );
  }

  const iconId: ProjectAppearanceIconId =
    appearance?.marker.kind === "icon" ? appearance.marker.icon : "folder";
  const color = resolveProjectAppearanceColor(appearance?.color);

  return (
    <span
      className={`project-appearance-icon ${color ? "has-color" : ""} ${className}`.trim()}
      style={color ? { color } : undefined}
      aria-hidden="true"
    >
      <ProjectMarkerIcon icon={iconId} size={size} open={iconId === "folder" && open} />
    </span>
  );
};

export interface ProjectAppearancePickerProps {
  projectName: string;
  appearance?: ProjectAppearance | null;
  openFolder?: boolean;
  variant?: "row" | "inputSegment";
  disabled?: boolean;
  onChange: (appearance: ProjectAppearance | null) => void | Promise<void>;
}

const POPOVER_WIDTH = 276;
const POPOVER_ESTIMATED_HEIGHT = 336;
const VIEWPORT_MARGIN = 12;

export const ProjectAppearancePicker: React.FC<ProjectAppearancePickerProps> = ({
  projectName,
  appearance,
  openFolder = false,
  variant = "row",
  disabled = false,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"icons" | "emoji">(
    appearance?.marker.kind === "emoji" ? "emoji" : "icons"
  );
  const [query, setQuery] = useState("");
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeColor: ProjectAppearanceColor = appearance?.color ?? "black";
  const activeIconId: ProjectAppearanceIconId | null =
    appearance?.marker.kind === "icon" ? appearance.marker.icon : null;
  const activeEmoji: string | null =
    appearance?.marker.kind === "emoji" ? appearance.marker.emoji : null;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popHeight = popoverRef.current?.offsetHeight || POPOVER_ESTIMATED_HEIGHT;
    const popWidth = popoverRef.current?.offsetWidth || POPOVER_WIDTH;
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - VIEWPORT_MARGIN;
    let top = rect.bottom + 6;
    if (spaceBelow < popHeight && spaceAbove > spaceBelow) {
      top = Math.max(VIEWPORT_MARGIN, rect.top - popHeight - 6);
    } else if (top + popHeight > window.innerHeight - VIEWPORT_MARGIN) {
      top = Math.max(VIEWPORT_MARGIN, window.innerHeight - popHeight - VIEWPORT_MARGIN);
    }
    let left = rect.left;
    if (left + popWidth > window.innerWidth - VIEWPORT_MARGIN) {
      left = Math.max(VIEWPORT_MARGIN, window.innerWidth - popWidth - VIEWPORT_MARGIN);
    }
    setCoords({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    setTab(appearance?.marker.kind === "emoji" ? "emoji" : "icons");
    setQuery("");
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing && event.keyCode !== 229) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
    };
    const onViewportChange = () => updatePosition();

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
  }, [open, updatePosition]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredIcons = useMemo(() => {
    if (!normalizedQuery) return PROJECT_APPEARANCE_ICONS;
    return PROJECT_APPEARANCE_ICONS.filter(
      (item) =>
        item.label.toLowerCase().includes(normalizedQuery) ||
        item.id.toLowerCase().includes(normalizedQuery) ||
        item.keywords.some((kw) => kw.toLowerCase().includes(normalizedQuery))
    );
  }, [normalizedQuery]);

  const filteredEmojis = useMemo(() => {
    if (!normalizedQuery) return CURATED_EMOJIS;
    return CURATED_EMOJIS.filter(
      (item) =>
        item.emoji.includes(normalizedQuery) ||
        item.label.toLowerCase().includes(normalizedQuery) ||
        item.keywords.some((kw) => kw.toLowerCase().includes(normalizedQuery))
    );
  }, [normalizedQuery]);

  const closeAndFocusTrigger = () => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };

  const handleSelectColor = (color: ProjectAppearanceColor) => {
    const icon: ProjectAppearanceIconId =
      appearance?.marker.kind === "icon" ? appearance.marker.icon : "folder";
    void onChange({ color, marker: { kind: "icon", icon } });
  };

  const handleSelectIcon = (icon: ProjectAppearanceIconId) => {
    void onChange({ color: activeColor, marker: { kind: "icon", icon } });
    closeAndFocusTrigger();
  };

  const handleSelectEmoji = (emoji: string) => {
    void onChange({ color: activeColor, marker: { kind: "emoji", emoji } });
    closeAndFocusTrigger();
  };

  const handleClear = () => {
    void onChange(null);
    closeAndFocusTrigger();
  };

  const triggerLabel = `更改 ${projectName || "项目"} 的标记`;

  return (
    <div
      ref={containerRef}
      className={`project-appearance-picker is-${variant}`}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`project-appearance-trigger is-${variant} ${open ? "is-open" : ""}`}
        aria-label={triggerLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={(event) => {
          event.stopPropagation();
          if (disabled) return;
          setOpen((previous) => !previous);
        }}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        <ProjectAppearanceBadge
          appearance={appearance}
          open={openFolder}
          size={16}
        />
      </button>

      {open && (
        <div
          ref={popoverRef}
          className="project-appearance-popover"
          role="dialog"
          aria-label={triggerLabel}
          style={
            coords
              ? { top: `${coords.top}px`, left: `${coords.left}px` }
              : { visibility: "hidden", top: 0, left: 0 }
          }
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "Escape" && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
              event.preventDefault();
              closeAndFocusTrigger();
            }
          }}
        >
          <div className="project-appearance-header">
            <div className="project-appearance-tabs" role="tablist" aria-label="符号类型">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "icons"}
                className={`project-appearance-tab ${tab === "icons" ? "is-active" : ""}`}
                onClick={() => {
                  setTab("icons");
                  setQuery("");
                }}
              >
                图标
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "emoji"}
                className={`project-appearance-tab ${tab === "emoji" ? "is-active" : ""}`}
                onClick={() => {
                  setTab("emoji");
                  setQuery("");
                }}
              >
                表情符号
              </button>
            </div>
            {appearance && (
              <button
                type="button"
                className="project-appearance-clear-btn"
                onClick={handleClear}
              >
                清除
              </button>
            )}
          </div>

          <div className="project-appearance-search">
            <span className="project-appearance-search-icon" aria-hidden="true">
              <SearchIcon size={14} />
            </span>
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              placeholder={tab === "icons" ? "搜索图标" : "搜索表情符号"}
              aria-label={tab === "icons" ? "搜索图标" : "搜索表情符号"}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query.length > 0 && (
              <button
                type="button"
                className="project-appearance-search-clear"
                aria-label="清空搜索"
                onClick={() => {
                  setQuery("");
                  searchInputRef.current?.focus();
                }}
              >
                <CircleXmarkFillIcon size={14} />
              </button>
            )}
          </div>

          {tab === "icons" ? (
            <>
              <div
                className="project-appearance-colors"
                role="radiogroup"
                aria-label="图标颜色"
              >
                {PROJECT_APPEARANCE_COLORS.map((swatch) => {
                  const selected = activeColor === swatch.id;
                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={`使用${swatch.label}`}
                      title={swatch.label}
                      className={`project-appearance-swatch is-color-${swatch.id} ${selected ? "is-selected" : ""}`}
                      onClick={() => handleSelectColor(swatch.id)}
                    >
                      <span className="project-appearance-swatch-dot" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>

              {filteredIcons.length === 0 ? (
                <div className="project-appearance-empty">未找到匹配的图标</div>
              ) : (
                <div
                  className="project-appearance-icon-grid"
                  role="listbox"
                  aria-label="图标"
                >
                  {filteredIcons.map((item) => {
                    const selected = activeIconId === item.id;
                    const color = resolveProjectAppearanceColor(activeColor);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        aria-label={item.label}
                        title={item.label}
                        className={`project-appearance-grid-btn ${selected ? "is-selected" : ""}`}
                        style={color ? { color } : undefined}
                        onClick={() => handleSelectIcon(item.id)}
                      >
                        <ProjectMarkerIcon icon={item.id} size={16} />
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          ) : filteredEmojis.length === 0 ? (
            <div className="project-appearance-empty">没有匹配的表情符号</div>
          ) : (
            <div
              className="project-appearance-emoji-grid"
              role="listbox"
              aria-label="表情符号"
            >
              {filteredEmojis.map((item) => {
                const selected = activeEmoji === item.emoji;
                return (
                  <button
                    key={item.emoji}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    aria-label={item.label}
                    title={item.label}
                    className={`project-appearance-grid-btn is-emoji ${selected ? "is-selected" : ""}`}
                    onClick={() => handleSelectEmoji(item.emoji)}
                  >
                    <span aria-hidden="true">{item.emoji}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
