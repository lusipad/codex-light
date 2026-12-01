import React, { useEffect, useRef, useState } from "react";
import { listHooks, type HookInfo, type HooksListResult } from "../hooksClient";
import {
  HOOK_STATE_OVERRIDDEN_MESSAGE,
  HookStateOverriddenError,
  writeHookState,
} from "../hookState";
import {
  buildHookSourceSections,
  filterRegisteredHookEntries,
  groupHookEvents,
  hookNeedsReview,
  resolveHookSourceEntry,
  resolveProjectRootLabel,
  type HookSourceEntry,
  type HookSourceId,
  type HookSourceSelection,
} from "../hooksSettingsModel";
import { callAppServer, isTauriRuntime, tauriInvoke } from "../bridge";
import "./HooksSettings.css";

const HOOKS_DOCS_URL = "https://developers.openai.com/codex/hooks";
const OVERRIDDEN_ERROR_TEXT =
  HOOK_STATE_OVERRIDDEN_MESSAGE || "另一个配置层覆盖了这些 Hook 设置，必须先修改该层配置，批准才能生效";

const sourceLabels: Record<HookSourceId, string> = {
  plugin: "插件",
  user: "用户配置",
  admin: "管理员配置",
  project: "项目配置",
  sessionFlags: "会话标记",
  unknown: "未知来源",
};

const events: Record<string, [string, string]> = {
  preModelRequest: ["PreModelRequest", "向模型发送请求之前"],
  postModelRequest: ["PostModelRequest", "收到模型响应后"],
  preToolUse: ["PreToolUse", "工具执行前"],
  permissionRequest: ["PermissionRequest", "当请求权限时"],
  postToolUse: ["PostToolUse", "工具执行后"],
  preCompact: ["PreCompact", "在 ChatGPT 压缩对话之前"],
  postCompact: ["PostCompact", "在 ChatGPT 压缩对话之后"],
  sessionStart: ["SessionStart", "当新会话开始时"],
  sessionEnd: ["会话结束", "会话结束时"],
  userPromptSubmit: ["UserPromptSubmit", "当用户提交提示时"],
  subagentStart: ["子智能体启动", "子智能体启动时"],
  subagentStop: ["子智能体停止", "当子智能体停止时"],
  stop: ["Stop", "在 ChatGPT 结束本轮响应之前"],
  interrupt: ["中断", "当某个轮次被中断时"],
};

export interface InstalledHookPluginSummary {
  id: string;
  displayName: string;
  logoPath?: string | null;
  logoDarkPath?: string | null;
}

export interface HooksSettingsProps {
  activeWorkspaceRoot: string;
  workspaceRoots?: string[];
  connectionIdentity?: string;
  isLocalHost?: boolean;
  initialSelection?: HookSourceSelection | null;
  onConsumeInitialSelection?: () => void;
  installedPlugins?: InstalledHookPluginSummary[];
  projectRootLabels?: Record<string, string>;
  onOpenPluginDetail?: (pluginId: string) => void;
  /** Kept optional for caller compatibility; Official 26.1120 136096 does not render an import button. */
  onOpenImportSettings?: () => void;
  onNotify?: (message: string, type?: "success" | "error") => void;
}

const managed = (hook: HookInfo) => hook.isManaged || hook.trustStatus === "managed";
const hookTitle = (hook: HookInfo, index: number) =>
  hook.statusMessage?.trim() ? `${index + 1} - ${hook.statusMessage.trim()}` : `钩子 ${index + 1}`;

function formatErrorReason(cause: unknown): string {
  if (cause instanceof Error) return cause.message || cause.name;
  return String(cause).replace(/^Error:\s*/, "");
}

function isOverriddenError(cause: unknown): boolean {
  if (typeof HookStateOverriddenError === "function" && cause instanceof HookStateOverriddenError) {
    return true;
  }
  return Boolean(
    cause &&
      typeof cause === "object" &&
      (cause as { name?: string }).name === "HookStateOverriddenError",
  );
}

function formatHookActionError(cause: unknown, kind: "read" | "trust" | "toggle"): string {
  if (isOverriddenError(cause)) return OVERRIDDEN_ERROR_TEXT;
  const detail = formatErrorReason(cause);
  if (kind === "trust") {
    return detail ? `无法将 Hook 设为可信：${detail}` : "无法将 Hook 设为可信";
  }
  return detail || (kind === "read" ? "无法加载钩子" : "无法更新 Hook 状态");
}

function isDarkTheme(): boolean {
  if (typeof document === "undefined") return false;
  const theme = document.documentElement?.getAttribute?.("data-theme");
  if (theme === "dark") return true;
  if (theme === "light") return false;
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)").matches
    : false;
}

function inferImageMime(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  return "image/png";
}

function isDirectImageUrl(value: string): boolean {
  return /^(?:https?:|data:|blob:|asset:|\/)/i.test(value);
}

function isLocalAbsolutePath(value: string): boolean {
  return /^(?:[A-Za-z]:[\\/]|\\\\)/.test(value);
}

const Svg = ({
  size,
  viewBox = `0 0 ${size} ${size}`,
  className,
  label,
  children,
}: {
  size: number;
  viewBox?: string;
  className?: string;
  label?: string;
  children: React.ReactNode;
}) => (
  <svg
    width={size}
    height={size}
    viewBox={viewBox}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden={label ? undefined : true}
    aria-label={label}
  >
    {children}
  </svg>
);

// Official 26.1120.6357.0 icons from .ref/parity/16/hooks-settings-26.1120/source-manifest.json
const ReloadIcon = () => (
  <Svg size={16}>
    <path
      d="M14.0219 8.22363C14.3094 8.25975 14.5128 8.52209 14.477 8.80957C14.0729 12.0322 11.311 14.5222 7.96723 14.5225C6.11053 14.5225 4.40157 13.752 3.19184 12.5146V13.9961C3.19184 14.286 2.9564 14.5215 2.66645 14.5215C2.37668 14.5213 2.14106 14.2859 2.14106 13.9961V11.4961C2.14122 10.9303 2.60064 10.4709 3.16645 10.4707H5.66645C5.9563 10.4707 6.19167 10.7063 6.19184 10.9961C6.19184 11.286 5.9564 11.5215 5.66645 11.5215H3.70356C4.72588 12.7119 6.27317 13.4717 7.96723 13.4717C10.7796 13.4715 13.0975 11.3782 13.436 8.67871C13.4724 8.39145 13.7345 8.18763 14.0219 8.22363Z"
      fill="currentColor"
    />
    <path
      d="M13.3334 1.47461C13.6234 1.47461 13.8588 1.71005 13.8588 2V4.5C13.8588 5.06609 13.3995 5.52539 12.8334 5.52539H10.3334C10.0435 5.52534 9.80805 5.28992 9.80805 5C9.80805 4.71008 10.0435 4.47466 10.3334 4.47461H12.2905C11.2691 3.28567 9.72356 2.52743 8.03168 2.52734C5.22176 2.52746 2.90507 4.61922 2.56684 7.31738C2.53053 7.60481 2.26843 7.80851 1.9809 7.77246C1.69351 7.73623 1.48997 7.47397 1.52582 7.18652C1.9297 3.96546 4.69011 1.47668 8.03168 1.47656C9.88918 1.47665 11.5991 2.24798 12.8081 3.4873V2C12.8081 1.71008 13.0435 1.47466 13.3334 1.47461Z"
      fill="currentColor"
    />
  </Svg>
);

const HookEventIcon = () => (
  <Svg size={16}>
    <path
      d="M8 1.59766C9.39452 1.59766 10.5254 2.72853 10.5254 4.12305C10.5254 5.33728 9.66764 6.34981 8.52539 6.5918V11.0342C8.52556 12.2139 9.47942 13.1717 10.6592 13.1758C11.8447 13.1798 12.8084 12.2197 12.8086 11.0342V9.95215L11.8086 10.6797C11.5742 10.8498 11.2457 10.7977 11.0752 10.5635C10.9049 10.329 10.9571 10.0006 11.1914 9.83008L12.7324 8.70898C13.2008 8.36838 13.8581 8.70314 13.8584 9.28223V11.0342C13.8582 12.801 12.4221 14.2316 10.6553 14.2256C9.5416 14.2216 8.56418 13.6464 7.99609 12.7793C7.42476 13.6433 6.44623 14.2148 5.33301 14.2148C3.57068 14.2147 2.14197 12.7857 2.1416 11.0234V9.28223C2.1416 8.70306 2.79918 8.36833 3.26758 8.70898L4.80859 9.83008C5.04289 10.0006 5.09511 10.329 4.9248 10.5635C4.75431 10.7977 4.42581 10.8498 4.19141 10.6797L3.19141 9.95215V11.0234C3.19178 12.2058 4.15058 13.1649 5.33301 13.165C6.51559 13.165 7.47424 12.2059 7.47461 11.0234V6.5918C6.33236 6.34981 5.47461 5.33728 5.47461 4.12305C5.47461 2.72853 6.60548 1.59766 8 1.59766ZM8 2.64844C7.18538 2.64844 6.52539 3.30843 6.52539 4.12305C6.52539 4.93767 7.18538 5.59766 8 5.59766C8.81462 5.59766 9.47461 4.93767 9.47461 4.12305C9.47461 3.30843 8.81462 2.64844 8 2.64844Z"
      fillRule="evenodd"
      clipRule="evenodd"
      fill="currentColor"
    />
  </Svg>
);

const ShieldCheckIcon = () => (
  <Svg size={14} viewBox="0 0 16 16">
    <path
      d="M10.0767 5.80606C10.238 5.56537 10.5644 5.50044 10.8052 5.66152C11.0454 5.823 11.1107 6.14942 10.9497 6.39004L8.23682 10.4359C7.95882 10.8501 7.36738 10.897 7.02686 10.5326L5.604 9.0082C5.40628 8.79627 5.41761 8.46384 5.62939 8.26602C5.84136 8.06826 6.17377 8.07953 6.37158 8.29141L7.55713 9.56289L10.0767 5.80606Z"
      fill="currentColor"
    />
    <path
      d="M7.25635 1.29824C7.73102 1.09073 8.27195 1.09065 8.74658 1.29824L12.7407 3.04531C13.4169 3.34123 13.8538 4.0104 13.854 4.74844V8.54531C13.854 10.3472 13.2194 11.7543 12.2017 12.8324C11.1956 13.8979 9.83539 14.6215 8.40381 15.1205L8.3999 15.1215C8.14437 15.2081 7.86737 15.205 7.61377 15.1137C6.17865 14.6181 4.81377 13.8979 3.8042 12.8334C2.7829 11.7564 2.146 10.349 2.146 8.54531V4.74844C2.14618 4.01019 2.58382 3.34111 3.26025 3.04531L7.25635 1.29824ZM8.32568 2.26016C8.11928 2.16991 7.88366 2.16995 7.67725 2.26016L3.68115 4.0082C3.387 4.13683 3.19696 4.42742 3.19678 4.74844V8.54531C3.19678 10.0747 3.7268 11.2249 4.56689 12.1107C5.31242 12.8967 6.31877 13.4914 7.45947 13.9389L7.95654 14.1215L7.96826 14.1254C7.99869 14.1366 8.03226 14.1378 8.06299 14.1273C9.40268 13.6599 10.5897 13.0092 11.438 12.1107C12.2753 11.2237 12.8042 10.0739 12.8042 8.54531V4.74844C12.804 4.42754 12.6138 4.13593 12.3198 4.00723L8.32568 2.26016Z"
      fillRule="evenodd"
      clipRule="evenodd"
      fill="currentColor"
    />
  </Svg>
);

const OpenLinkIcon = () => (
  <Svg size={12}>
    <path
      d="M5 1.6001C5.22091 1.6001 5.40039 1.77957 5.40039 2.00049C5.40017 2.22122 5.22078 2.40088 5 2.40088H4C3.11634 2.40088 2.40039 3.11683 2.40039 4.00049V8.00049C2.40061 8.88396 3.11648 9.6001 4 9.6001H8C8.88352 9.6001 9.59939 8.88396 9.59961 8.00049V7.00049C9.59961 6.77957 9.77909 6.6001 10 6.6001C10.2209 6.6001 10.4004 6.77957 10.4004 7.00049V8.00049C10.4002 9.32579 9.32535 10.4009 8 10.4009H4C2.67465 10.4009 1.59983 9.32579 1.59961 8.00049V4.00049C1.59961 2.675 2.67452 1.6001 4 1.6001H5Z"
      fill="currentColor"
    />
    <path
      d="M10.2363 1.11279C10.5953 1.1128 10.8867 1.40424 10.8867 1.76318V4.28955C10.8865 4.51031 10.7071 4.68994 10.4863 4.68994C10.2657 4.68975 10.0861 4.51019 10.0859 4.28955V2.48389L7.1582 5.4126C7.00201 5.56879 6.74801 5.56877 6.5918 5.4126C6.43559 5.25639 6.43559 5.0024 6.5918 4.84619L9.52539 1.91357H7.71094C7.49002 1.91357 7.31055 1.7341 7.31055 1.51318C7.3106 1.29231 7.49005 1.11279 7.71094 1.11279H10.2363Z"
      fill="currentColor"
    />
  </Svg>
);

const Info16Icon = ({ className, label }: { className?: string; label?: string }) => (
  <Svg size={14} viewBox="0 0 16 16" className={className} label={label}>
    <path
      d="M8 7.48633C8.28351 7.48633 8.51367 7.71649 8.51367 8V10.667C8.5135 10.9503 8.2834 11.1797 8 11.1797C7.7166 11.1797 7.4865 10.9503 7.48633 10.667V8C7.48633 7.71649 7.71649 7.48633 8 7.48633Z"
      fill="currentColor"
    />
    <path
      d="M8 4.90137C8.37814 4.9015 8.68544 5.20779 8.68555 5.58594C8.68528 5.96395 8.37804 6.27135 8 6.27148C7.62194 6.27138 7.31569 5.96396 7.31543 5.58594C7.31554 5.20778 7.62184 4.90147 8 4.90137Z"
      fill="currentColor"
    />
    <path
      d="M8 1.48633C11.5972 1.48633 14.5137 4.40279 14.5137 8C14.5137 11.5972 11.5972 14.5137 8 14.5137C4.40279 14.5137 1.48633 11.5972 1.48633 8C1.48633 4.40279 4.40279 1.48633 8 1.48633ZM8 2.51367C4.9698 2.51367 2.51367 4.9698 2.51367 8C2.51367 11.0302 4.9698 13.4863 8 13.4863C11.0302 13.4863 13.4863 11.0302 13.4863 8C13.4863 4.9698 11.0302 2.51367 8 2.51367Z"
      fillRule="evenodd"
      clipRule="evenodd"
      fill="currentColor"
    />
  </Svg>
);

const Warning20Icon = ({ className, label }: { className?: string; label?: string }) => (
  <Svg size={18} viewBox="0 0 20 20" className={className} label={label}>
    <path
      d="M9.995 12.315c.489 0 .875.37.875.842 0 .473-.386.843-.875.843-.488 0-.875-.37-.875-.843 0-.472.387-.842.875-.842ZM10.001 6c.478 0 .778.295.778.79 0 .042 0 .107-.006.16l-.08 3.716c-.016.456-.252.725-.698.725-.445 0-.681-.269-.692-.725L9.217 6.95c0-.053-.006-.118-.006-.16 0-.495.307-.79.79-.79Z"
      fill="currentColor"
    />
    <path
      fillRule="evenodd"
      d="M10 2.085a7.915 7.915 0 1 1 0 15.83 7.915 7.915 0 0 1 0-15.83Zm0 1.33a6.585 6.585 0 1 0 0 13.17 6.585 6.585 0 0 0 0-13.17Z"
      clipRule="evenodd"
      fill="currentColor"
    />
  </Svg>
);

const Chevron16Icon = ({ className }: { className?: string }) => (
  <Svg size={14} viewBox="0 0 16 16" className={className}>
    <path
      d="M11.6289 6.29537C11.8339 6.09035 12.166 6.09035 12.3711 6.29537C12.5761 6.5004 12.5761 6.83253 12.3711 7.03756L8.60641 10.8022C8.27129 11.1369 7.72863 11.1369 7.39352 10.8022L3.62887 7.03756C3.42384 6.83253 3.42384 6.5004 3.62887 6.29537C3.83389 6.09035 4.16603 6.09035 4.37105 6.29537L7.99996 9.92428L11.6289 6.29537Z"
      fill="currentColor"
    />
  </Svg>
);

const Chevron20Icon = ({ className }: { className?: string }) => (
  <Svg size={14} viewBox="0 0 20 21" className={className}>
    <path
      d="M15.2793 7.71101C15.539 7.45131 15.961 7.45131 16.2207 7.71101C16.4804 7.97071 16.4804 8.39272 16.2207 8.65242L10.4707 14.4024C10.211 14.6621 9.78902 14.6621 9.52932 14.4024L3.77932 8.65242L3.69436 8.54792C3.52385 8.28979 3.55205 7.93828 3.77932 7.71101C4.00659 7.48374 4.3581 7.45554 4.61623 7.62605L4.72073 7.71101L10 12.9903L15.2793 7.71101Z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth={0.6}
    />
  </Svg>
);

function SourceIcon({ source }: { source: HookSourceId }) {
  if (source === "plugin")
    return (
      <Svg size={18} viewBox="0 0 16 16">
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M8.25031 1.46094C12.2175 1.46116 14.7053 4.56317 14.4573 8.11328C14.3646 9.44154 13.6395 10.4315 12.6556 10.834C11.7842 11.1903 10.7744 11.0568 9.95637 10.3848C9.43406 10.8255 8.8274 11.1141 8.19465 11.167C7.46206 11.2281 6.74478 10.9691 6.16535 10.3672L6.16145 10.3623C6.16145 10.3623 6.15859 10.3586 6.15656 10.3564C6.15204 10.3517 6.14556 10.344 6.13703 10.335C6.11976 10.3167 6.09427 10.29 6.06281 10.2568C5.9996 10.1901 5.90986 10.0966 5.80793 9.98926C5.60368 9.77412 5.34664 9.50307 5.1341 9.28125C4.86457 8.99958 4.87183 8.55158 5.15363 8.28027L5.31672 8.12207L4.72004 7.50195C4.5193 7.29309 4.52604 6.96077 4.73469 6.75977C4.94359 6.55869 5.27678 6.56454 5.47785 6.77344L6.07453 7.39355L7.51789 6.00391L6.92121 5.38379C6.72021 5.17497 6.72621 4.8427 6.93488 4.6416C7.14378 4.44052 7.47697 4.44638 7.67805 4.65527L8.27473 5.27539L8.44465 5.1123C8.72754 4.84001 9.17872 4.85048 9.44953 5.13477L10.4808 6.21777C11.074 6.8285 11.3084 7.55474 11.2132 8.28613C11.1518 8.75707 10.9544 9.20384 10.6683 9.60938C11.1897 10.0141 11.7752 10.0597 12.2581 9.8623C12.8307 9.6281 13.3423 9.01591 13.4105 8.04004C13.6191 5.05211 11.5645 2.51194 8.25031 2.51172C5.3194 2.51172 2.78634 4.7507 2.58918 7.57031C2.36888 10.7251 4.6005 13.3876 7.99836 13.3877C9.02878 13.3877 10.0514 13.1687 10.8314 12.7041C11.0805 12.5558 11.4027 12.6377 11.5511 12.8867C11.6992 13.1357 11.6174 13.4581 11.3685 13.6064C10.3813 14.1943 9.15795 14.4375 7.99836 14.4375C3.956 14.4374 1.28142 11.2234 1.54133 7.49805C1.77976 4.08387 4.81315 1.46094 8.25031 1.46094ZM6.12727 8.80176C6.27942 8.9613 6.43614 9.12597 6.56965 9.2666C6.67197 9.37438 6.76112 9.46823 6.82453 9.53516C6.856 9.56836 6.88138 9.59493 6.89875 9.61328L6.9261 9.6416C7.2937 10.0219 7.7023 10.154 8.10774 10.1201C8.52986 10.0848 8.998 9.86387 9.43293 9.44531C9.87269 9.02201 10.1181 8.56488 10.1722 8.14941C10.2235 7.75361 10.1099 7.34127 9.72492 6.94629L9.72102 6.94238L8.9261 6.10742L6.12727 8.80176Z"
          fill="currentColor"
        />
      </Svg>
    );
  if (source === "project")
    return (
      <Svg size={18} viewBox="0 0 20 20">
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M6.99512 2.7002C7.44919 2.7002 7.89367 2.83504 8.27148 3.08691L9.93164 4.19336C10.1014 4.30652 10.3009 4.36719 10.5049 4.36719H15.2998C16.8645 4.36719 18.1335 5.6356 18.1338 7.2002V14.334C18.1338 15.9723 16.8053 17.3006 15.167 17.3008H4.83301C3.19471 17.3006 1.86621 15.9723 1.86621 14.334V5.66699C1.86639 4.0288 3.19482 2.70037 4.83301 2.7002H6.99512ZM16.8662 9.80078H3.13379V14.334C3.13379 15.2728 3.89427 16.034 4.83301 16.0342H15.167C16.1057 16.034 16.8662 15.2728 16.8662 14.334V9.80078ZM3.13379 8.5332H16.8662V7.2002C16.866 6.33516 16.1649 5.63379 15.2998 5.63379H10.5049C10.0508 5.63379 9.60633 5.49992 9.22852 5.24805L7.56836 4.14062C7.39867 4.02757 7.19902 3.96777 6.99512 3.96777H4.83301C3.89438 3.96795 3.13396 4.72837 3.13379 5.66699V8.5332Z"
          fill="currentColor"
        />
      </Svg>
    );
  if (source === "admin")
    return (
      <Svg size={18} viewBox="0 0 20 20">
        <path
          d="M16.0017 8.33334C16.0017 7.78014 15.553 7.33139 14.9998 7.33139H12.3318V16.0013H16.0017V8.33334ZM11.0017 5.00034C11.0017 4.44713 10.553 3.99838 9.99976 3.99838H4.99976C4.4467 3.99856 3.99878 4.44724 3.99878 5.00034V16.0013H6.83472V14.1664C6.83489 13.7993 7.13274 13.5015 7.49976 13.5013C7.86692 13.5013 8.16462 13.7992 8.16479 14.1664V16.0013H11.0017V5.00034ZM12.3318 6.00131H14.9998C16.2875 6.00131 17.3318 7.0456 17.3318 8.33334V16.0013H18.3337L18.4675 16.015C18.7704 16.077 18.9986 16.3452 18.9988 16.6664C18.9988 16.9876 18.7705 17.2556 18.4675 17.3177L18.3337 17.3314H1.66675C1.29948 17.3314 1.00171 17.0336 1.00171 16.6664C1.00188 16.2992 1.29959 16.0013 1.66675 16.0013H2.6687V5.00034C2.6687 3.7127 3.71216 2.66848 4.99976 2.6683H9.99976C11.2875 2.6683 12.3318 3.71259 12.3318 5.00034V6.00131Z"
          fill="currentColor"
        />
      </Svg>
    );
  if (source === "user")
    return (
      <Svg size={18} viewBox="0 0 20 20">
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M9.99944 7.24939C11.5169 7.2495 12.7473 8.47995 12.7475 9.99744C12.7475 11.5151 11.517 12.7454 9.99944 12.7455C8.48176 12.7455 7.2514 11.5151 7.2514 9.99744C7.25155 8.47988 8.48186 7.24939 9.99944 7.24939ZM9.99944 8.57947C9.2164 8.57947 8.58163 9.21442 8.58148 9.99744C8.58148 10.7806 9.2163 11.4154 9.99944 11.4154C10.7825 11.4153 11.4174 10.7805 11.4174 9.99744C11.4173 9.21449 10.7824 8.57958 9.99944 8.57947Z"
          fill="currentColor"
        />
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M10.6391 1.67517C11.2939 1.67532 11.8991 2.02577 12.226 2.59314L13.2485 4.36755H15.2963C15.9505 4.36758 16.555 4.71709 16.8823 5.28357L17.5219 6.39001C17.8489 6.95668 17.8481 7.65542 17.5209 8.22205L16.4975 9.99451L17.5239 11.7689C17.8519 12.3357 17.8521 13.0347 17.5248 13.6019L16.8862 14.7084C16.559 15.2747 15.9543 15.6243 15.3002 15.6244H13.2514L12.2299 17.3988C11.9029 17.9663 11.297 18.3168 10.642 18.3168L9.3637 18.3158C8.71064 18.3155 8.10718 17.9678 7.77972 17.4027L6.74847 15.6234L4.69964 15.6244C4.04558 15.6242 3.44087 15.2747 3.1137 14.7084L2.47503 13.6019C2.14791 13.0349 2.14836 12.3366 2.47601 11.7699L3.50237 9.99548L2.47894 8.22205C2.15175 7.65533 2.15174 6.95673 2.47894 6.39001L3.11761 5.28259C3.44458 4.71663 4.04894 4.36813 4.70257 4.36755L6.75042 4.36658L7.77581 2.59119C8.10301 2.02476 8.7076 1.67527 9.36175 1.67517H10.6391ZM9.36273 3.00623C9.1835 3.00623 9.01679 3.10199 8.92718 3.2572L7.82659 5.16345C7.63652 5.49253 7.28473 5.69529 6.90472 5.69568L4.70355 5.69763C4.52451 5.69782 4.3585 5.79355 4.26898 5.94861L3.6303 7.05505C3.54091 7.2102 3.54077 7.40192 3.6303 7.55701L4.73089 9.46326C4.92108 9.7929 4.92135 10.1992 4.73089 10.5287L3.62737 12.4359C3.5378 12.591 3.53792 12.7817 3.62737 12.9369L4.26605 14.0433C4.35567 14.1982 4.52067 14.2932 4.69964 14.2933L6.90276 14.2943C7.28242 14.2946 7.63335 14.497 7.82366 14.8256L8.93011 16.7357C9.01984 16.8905 9.18578 16.9857 9.36468 16.9857H10.642C10.8213 16.9857 10.987 16.89 11.0766 16.7347L12.1752 14.8275C12.3653 14.4975 12.7182 14.2943 13.0991 14.2943H15.3002C15.4794 14.2942 15.6452 14.1985 15.7348 14.0433L16.3725 12.9379C16.4621 12.7826 16.4621 12.5911 16.3725 12.4359L15.27 10.5287C15.1032 10.2404 15.0808 9.89331 15.2055 9.59021L15.269 9.46326L16.3696 7.55701C16.4591 7.40189 16.459 7.21022 16.3696 7.05505L15.7309 5.94861C15.6412 5.79363 15.4754 5.69863 15.2963 5.69861L13.0951 5.69763L12.9535 5.68884C12.6751 5.65158 12.4217 5.50519 12.2504 5.28259L12.1723 5.16443L11.0737 3.2572C10.9841 3.10175 10.8175 3.00525 10.6381 3.00525L9.36273 3.00623Z"
          fill="currentColor"
        />
      </Svg>
    );
  return (
    <Svg size={18} viewBox="0 0 20 20">
      <path
        d="M10 1.98828C11.748 1.98828 13.165 3.40534 13.165 5.15332C13.165 6.67309 12.0936 7.94146 10.665 8.24707V13.791C10.665 15.2611 11.8541 16.4549 13.3242 16.46C14.8014 16.465 16.002 15.2683 16.002 13.791V12.4561L14.7666 13.3555C14.4696 13.5714 14.053 13.5059 13.8369 13.209C13.6211 12.912 13.6866 12.4953 13.9834 12.2793L15.9102 10.8779C16.5014 10.4481 17.3315 10.8708 17.332 11.6016V13.791C17.332 16.0046 15.5329 17.7976 13.3193 17.79C11.9296 17.7852 10.7079 17.0715 9.99512 15.9922C9.27848 17.0674 8.05588 17.7763 6.66699 17.7764C4.45877 17.7764 2.66797 15.9856 2.66797 13.7773V11.6016C2.66819 10.9163 3.39736 10.5025 3.97559 10.8076L4.08887 10.8779L6.0166 12.2793C6.31341 12.4953 6.37889 12.912 6.16309 13.209C5.94703 13.5059 5.53036 13.5714 5.2334 13.3555L3.99805 12.4561V13.7773C3.99805 15.251 5.19331 16.4463 6.66699 16.4463C8.14052 16.4461 9.33496 15.2509 9.33496 13.7773V8.24707C7.90642 7.94146 6.83496 6.67309 6.83496 5.15332C6.83496 3.40534 8.25202 1.98828 10 1.98828ZM10 3.31836C8.98656 3.31836 8.16504 4.13988 8.16504 5.15332C8.16504 6.16676 8.98656 6.98828 10 6.98828C11.0134 6.98828 11.835 6.16676 11.835 5.15332C11.835 4.13988 11.0134 3.31836 10 3.31836Z"
        fillRule="evenodd"
        clipRule="evenodd"
        fill="currentColor"
      />
    </Svg>
  );
}

function PluginSourceIcon({ plugin }: { plugin?: InstalledHookPluginSummary }) {
  const [dark, setDark] = useState(isDarkTheme);
  useEffect(() => {
    if (typeof document === "undefined") return;
    const update = () => setDark(isDarkTheme());
    const observer =
      typeof MutationObserver === "function" ? new MutationObserver(update) : null;
    if (observer && document.documentElement) {
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
    }
    const media =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null;
    media?.addEventListener?.("change", update);
    update();
    return () => {
      observer?.disconnect();
      media?.removeEventListener?.("change", update);
    };
  }, []);

  const candidates = (dark
    ? [plugin?.logoDarkPath, plugin?.logoPath]
    : [plugin?.logoPath, plugin?.logoDarkPath]
  ).filter((value, index, list): value is string =>
    typeof value === "string" && value.trim().length > 0 && list.indexOf(value) === index,
  );
  const key = JSON.stringify([plugin?.id ?? null, dark, candidates]);
  const [state, setState] = useState<{ key: string; index: number; resolvedSrc: string | null }>({
    key,
    index: 0,
    resolvedSrc: null,
  });
  const activeIndex = state.key === key ? state.index : 0;
  const candidate = candidates[activeIndex] ?? null;

  useEffect(() => {
    if (!candidate || isDirectImageUrl(candidate)) return;
    if (!isLocalAbsolutePath(candidate) || typeof callAppServer !== "function" || (typeof isTauriRuntime === "function" && !isTauriRuntime())) {
      setState({ key, index: activeIndex + 1, resolvedSrc: null });
      return;
    }
    let live = true;
    void callAppServer<{ dataBase64?: string }>("fs/readFile", { path: candidate })
      .then(result => {
        if (!live) return;
        const encoded = typeof result?.dataBase64 === "string" ? result.dataBase64 : "";
        if (encoded && encoded.length <= 2_800_000) {
          setState({
            key,
            index: activeIndex,
            resolvedSrc: `data:${inferImageMime(candidate)};base64,${encoded}`,
          });
        } else {
          setState({ key, index: activeIndex + 1, resolvedSrc: null });
        }
      })
      .catch(() => {
        if (live) setState({ key, index: activeIndex + 1, resolvedSrc: null });
      });
    return () => {
      live = false;
    };
  }, [key, activeIndex, candidate]);

  const imgSrc =
    candidate && isDirectImageUrl(candidate)
      ? candidate
      : state.key === key && state.index === activeIndex
        ? state.resolvedSrc
        : null;

  if (!imgSrc) return <SourceIcon source="plugin" />;
  return (
    <img
      className="hooks-source-plugin-logo"
      src={imgSrc}
      alt=""
      onError={() => setState({ key, index: activeIndex + 1, resolvedSrc: null })}
    />
  );
}

export function HooksSettings({
  activeWorkspaceRoot,
  workspaceRoots,
  connectionIdentity = "local",
  isLocalHost = true,
  initialSelection = null,
  onConsumeInitialSelection,
  installedPlugins,
  projectRootLabels,
  onOpenPluginDetail,
  onNotify,
}: HooksSettingsProps) {
  const registeredRoots =
    workspaceRoots && workspaceRoots.length > 0
      ? workspaceRoots
      : activeWorkspaceRoot
        ? [activeWorkspaceRoot]
        : [];
  const context = JSON.stringify([activeWorkspaceRoot, registeredRoots, connectionIdentity, isLocalHost]);
  const [data, setData] = useState<HooksListResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [selection, setSelection] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, string | null>>({});
  const [issuesExpanded, setIssuesExpanded] = useState(false);

  const generation = useRef(0);
  const viewGeneration = useRef(0);
  const operation = useRef(false);
  const active = useRef(false);
  const composing = useRef(false);
  const dispatchingSelfChange = useRef(false);
  const consumedSelectionRef = useRef<HookSourceSelection | null>(null);
  const currentContext = useRef(context);
  currentContext.current = context;
  const selectedKey = useRef(selection);
  selectedKey.current = selection;

  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const reloadButton = useRef<HTMLButtonElement>(null);
  const sourceButtons = useRef(new Map<string, HTMLButtonElement>());
  const previous = useRef<{ context: string; key: string } | null>(null);

  const valid = (version: number, key: string) =>
    active.current && generation.current === version && currentContext.current === key;

  const emitHooksChanged = () => {
    if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
    const evt =
      typeof CustomEvent === "function"
        ? new CustomEvent("codex:hooks-changed")
        : typeof Event === "function"
          ? new Event("codex:hooks-changed")
          : null;
    if (!evt) return;
    dispatchingSelfChange.current = true;
    try {
      window.dispatchEvent(evt);
    } finally {
      dispatchingSelfChange.current = false;
    }
  };

  const run = async (
    action: () => Promise<HooksListResult>,
    options: {
      feedback?: string | null;
      view?: number;
      errorKind?: "read" | "trust" | "toggle";
      broadcast?: boolean;
      toastSuccess?: boolean;
    } = {},
  ) => {
    if (operation.current) return false;
    const {
      feedback = null,
      view = viewGeneration.current,
      errorKind = "read",
      broadcast = false,
      toastSuccess = false,
    } = options;
    const version = generation.current;
    const key = context;
    operation.current = true;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await action();
      if (!valid(version, key) || (feedback === "已保存" && viewGeneration.current !== view)) {
        return false;
      }
      setData(updated);
      if (feedback) setMessage(feedback);
      if (toastSuccess && feedback) onNotify?.(feedback, "success");
      if (broadcast) emitHooksChanged();
      return true;
    } catch (cause) {
      if (valid(version, key) && (feedback !== "已保存" || viewGeneration.current === view)) {
        setError(formatHookActionError(cause, errorKind));
      }
      return false;
    } finally {
      if (valid(version, key)) {
        operation.current = false;
        setBusy(false);
      }
    }
  };

  useEffect(() => {
    active.current = true;
    generation.current++;
    viewGeneration.current++;
    operation.current = false;
    composing.current = false;
    selectedKey.current = null;
    previous.current = null;
    setSelection(null);
    setExpanded({});
    setIssuesExpanded(false);
    setData(null);
    setError(null);
    setMessage(null);
    setLinkError(null);
    void run(() => listHooks(registeredRoots), { errorKind: "read" });
    return () => {
      active.current = false;
      generation.current++;
      viewGeneration.current++;
      operation.current = false;
      composing.current = false;
      dialog.current?.close();
    };
  }, [context]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    const onExternalHooksChanged = () => {
      if (dispatchingSelfChange.current || operation.current || !active.current) return;
      void run(() => listHooks(registeredRoots), { errorKind: "read" });
    };
    window.addEventListener("codex:hooks-changed", onExternalHooksChanged);
    return () => window.removeEventListener("codex:hooks-changed", onExternalHooksChanged);
  }, [context]);

  useEffect(() => {
    composing.current = false;
    if (selection && selectedKey.current === selection) {
      previous.current = { context, key: selection };
      if (!dialog.current?.open) dialog.current?.showModal();
      closeButton.current?.focus();
    } else {
      dialog.current?.close();
      const old = previous.current;
      previous.current = null;
      if (old?.context === context) {
        const focusReturn = () => {
          if (active.current && currentContext.current === old.context && !selectedKey.current) {
            (sourceButtons.current.get(old.key) ?? reloadButton.current)?.focus();
          }
        };
        if (typeof requestAnimationFrame === "function") requestAnimationFrame(focusReturn);
        else focusReturn();
      }
    }
  }, [selection, context]);

  const sections = data ? buildHookSourceSections(data) : [];
  const entries = filterRegisteredHookEntries(
    sections.flatMap(section => (section.entries.length ? section.entries : section.entry ? [section.entry] : [])),
    registeredRoots,
  );
  const selected = entries.find(entry => entry.key === selection) ?? null;
  const groups = selected ? groupHookEvents(selected) : [];
  const review = selected?.hooks.filter(hook => !managed(hook) && hookNeedsReview(hook)) ?? [];

  const findPluginMeta = (pluginId: string | null | undefined): InstalledHookPluginSummary | undefined => {
    if (!pluginId || !installedPlugins?.length) return undefined;
    const exact = installedPlugins.find(item => item.id === pluginId);
    if (exact) return exact;
    const prefix = pluginId.split("@")[0];
    const byPrefix = installedPlugins.filter(item => item.id.split("@")[0] === prefix);
    return byPrefix.length === 1 ? byPrefix[0] : undefined;
  };

  const sourceTitle = (entry: HookSourceEntry) => {
    if (entry.source === "plugin") {
      const pluginMeta = findPluginMeta(entry.pluginId);
      return pluginMeta?.displayName?.trim() || entry.pluginId?.split("@")[0] || "未知插件";
    }
    if (entry.source === "project") {
      return resolveProjectRootLabel(entry.cwd, projectRootLabels);
    }
    return sourceLabels[entry.source];
  };

  const renderSourceIcon = (entry: HookSourceEntry) => {
    if (entry.source === "plugin") {
      return <PluginSourceIcon plugin={findPluginMeta(entry.pluginId)} />;
    }
    return <SourceIcon source={entry.source} />;
  };

  const close = () => {
    viewGeneration.current++;
    selectedKey.current = null;
    setSelection(null);
    setExpanded({});
    setIssuesExpanded(false);
    setError(null);
    setMessage(null);
  };

  const open = (entry: HookSourceEntry) => {
    viewGeneration.current++;
    selectedKey.current = entry.key;
    setSelection(entry.key);
    setExpanded({});
    setIssuesExpanded(false);
    setError(null);
    setMessage(null);
  };

  useEffect(() => {
    if (!initialSelection) {
      consumedSelectionRef.current = null;
      return;
    }
    if (!data || consumedSelectionRef.current === initialSelection) return;
    const match = resolveHookSourceEntry(entries, initialSelection);
    consumedSelectionRef.current = initialSelection;
    onConsumeInitialSelection?.();
    if (match) open(match);
  }, [data, initialSelection, context]);

  const write = (hooks: HookInfo[], change: "trust" | boolean) => {
    if (
      !selection ||
      hooks.some(
        hook =>
          managed(hook) ||
          !hook.currentHash ||
          !hook.raw?.key ||
          (change !== "trust" && hook.trustStatus !== "trusted"),
      )
    ) {
      return;
    }
    const view = viewGeneration.current;
    const version = generation.current;
    const key = context;
    const source = selection;
    void run(
      () =>
        writeHookState(registeredRoots, hooks, change, {
          isCurrent: () => valid(version, key) && selectedKey.current === source && viewGeneration.current === view,
        }),
      {
        feedback: "已保存",
        view,
        errorKind: change === "trust" ? "trust" : "toggle",
        broadcast: true,
      },
    );
  };

  const openFile = async (hook: HookInfo) => {
    const version = generation.current;
    const key = context;
    const view = viewGeneration.current;
    try {
      await tauriInvoke("open_path_external", { path: hook.sourcePath });
    } catch (cause) {
      if (valid(version, key) && viewGeneration.current === view) {
        setError(formatErrorReason(cause));
      }
    }
  };

  const handleExplicitRefresh = () => {
    void run(() => listHooks(registeredRoots), {
      feedback: "钩子已刷新",
      errorKind: "read",
      broadcast: true,
      toastSuccess: true,
    });
  };

  const indexGroups: [string, HookSourceId[]][] = [
    ["来自配置", ["user", "admin"]],
    ["来自插件", ["plugin"]],
    ["来自项目配置文件", ["project"]],
    ["其他来源", ["sessionFlags", "unknown"]],
  ];
  const issues = selected ? selected.warnings.length + selected.errors.length : 0;
  const selectedPluginClickable = Boolean(
    selected?.source === "plugin" && selected.pluginId && onOpenPluginDetail,
  );

  return (
    <div className="settings-scroll-container hooks-settings">
      <div className="hooks-settings-header">
        <p className="hooks-settings-subtitle">
          通过配置和已启用的插件管理生命周期钩子。
          <a
            href={HOOKS_DOCS_URL}
            target="_blank"
            rel="noreferrer"
            onClick={event => {
              if (!isTauriRuntime?.()) return;
              event.preventDefault();
              const version = generation.current;
              const key = context;
              setLinkError(null);
              void tauriInvoke("review_link_open", { url: HOOKS_DOCS_URL }).catch(cause => {
                if (valid(version, key)) setLinkError(`无法打开文档链接：${formatErrorReason(cause)}`);
              });
            }}
          >
            了解更多
          </a>
        </p>
        <button
          ref={reloadButton}
          type="button"
          className="hooks-reload-icon-btn"
          aria-label="重新加载钩子"
          title="重新加载钩子"
          disabled={busy}
          onClick={handleExplicitRefresh}
        >
          <ReloadIcon />
        </button>
      </div>

      {linkError && (
        <div role="alert" className="hooks-error-banner">
          <span>{linkError}</span>
        </div>
      )}

      {!selection && message && (
        <p role="status" className="hooks-status-note">
          {message}
        </p>
      )}

      {busy && !data && (
        <div role="status" className="hooks-loading">
          <span className="hooks-spinner" aria-hidden="true" />
          <span>正在加载钩子…</span>
        </div>
      )}

      {!selection && error && (
        <div role="alert" className="hooks-card hooks-error-card">
          <div className="hooks-error-copy">
            <strong>无法加载钩子</strong>
            <p>{error}</p>
          </div>
          <button
            type="button"
            className="hooks-btn-outline hooks-btn-sm"
            disabled={busy}
            onClick={handleExplicitRefresh}
          >
            重新加载钩子
          </button>
        </div>
      )}

      {data && !entries.length && !error && (
        <div className="hooks-card">
          <div className="hooks-empty">
            <strong>未找到钩子</strong>
            <p>已配置的钩子将显示在此处</p>
          </div>
        </div>
      )}

      {indexGroups.map(([label, sources]) => {
        const rows = entries.filter(entry => sources.includes(entry.source));
        return (
          rows.length > 0 && (
            <section className="hooks-source-section" key={label}>
              <h4>{label}</h4>
              <div className="hooks-card hooks-source-list">
                {rows.map(entry => {
                  const issueCount = entry.errors.length + entry.warnings.length;
                  const title = sourceTitle(entry);
                  return (
                    <button
                      ref={node => {
                        if (node) sourceButtons.current.set(entry.key, node);
                        else sourceButtons.current.delete(entry.key);
                      }}
                      key={entry.key}
                      type="button"
                      className="hooks-source-row"
                      data-hook-source={entry.key}
                      aria-label={`查看来源：${title}`}
                      onClick={() => open(entry)}
                    >
                      <span className="hooks-source-icon" aria-hidden="true">
                        {renderSourceIcon(entry)}
                      </span>
                      <span className="hooks-source-main">
                        <strong>{title}</strong>
                        <span>{entry.installed} 个钩子</span>
                      </span>
                      <span className="hooks-source-trailing">
                        {entry.needsReview + issueCount > 0 && (
                          <span className="hooks-source-attention-group">
                            <Info16Icon className="hooks-attention-icon" label="需要注意" />
                            <span className="hooks-source-attention">
                              {issueCount > 0 && `${issueCount} 个问题`}
                              {issueCount > 0 && entry.needsReview > 0 && " · "}
                              {entry.needsReview > 0 && `${entry.needsReview} 项待审核`}
                            </span>
                          </span>
                        )}
                        <Chevron16Icon className="hooks-row-chevron" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )
        );
      })}

      <dialog
        ref={dialog}
        className="hooks-source-drawer"
        aria-labelledby="hooks-source-title"
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={() => {
          composing.current = false;
        }}
        onCancel={event => {
          event.preventDefault();
          const native = event.nativeEvent as { isComposing?: boolean; keyCode?: number } | undefined;
          if (
            busy ||
            operation.current ||
            composing.current ||
            native?.isComposing ||
            native?.keyCode === 229 ||
            (event as unknown as { keyCode?: number }).keyCode === 229
          ) {
            return;
          }
          close();
        }}
        onMouseDown={event => {
          if (event.target !== event.currentTarget || busy || operation.current || composing.current) return;
          const rect = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
          ) {
            close();
          }
        }}
        onKeyDown={event => {
          if (
            (composing.current || event.nativeEvent?.isComposing || event.keyCode === 229) &&
            (event.key === "Escape" || event.key === "Enter")
          ) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        <div className="hooks-drawer-content">
          <header className="hooks-drawer-header">
            <div className="hooks-drawer-title-wrap">
              <h2 id="hooks-source-title">
                {selected && (
                  <span className="hooks-drawer-title-icon" aria-hidden="true">
                    {renderSourceIcon(selected)}
                  </span>
                )}
                {selectedPluginClickable && selected?.pluginId ? (
                  <button
                    type="button"
                    className="hooks-drawer-title-link"
                    data-hook-plugin-link={selected.pluginId}
                    title="打开插件详情"
                    onClick={() => {
                      const pluginId = selected.pluginId!;
                      close();
                      onOpenPluginDetail?.(pluginId);
                    }}
                  >
                    <span>{sourceTitle(selected)}</span>
                    <OpenLinkIcon />
                  </button>
                ) : (
                  <span>{selected ? sourceTitle(selected) : "钩子"}</span>
                )}
              </h2>
              <p>{selected?.source === "project" ? selected.cwd : "所有项目"}</p>
            </div>
            <button ref={closeButton} type="button" className="hooks-btn-outline hooks-btn-sm" onClick={close}>
              关闭
            </button>
          </header>
          <div className="hooks-drawer-body">
            {busy && (
              <p role="status" className="hooks-status-note">
                正在处理…
              </p>
            )}
            {error && (
              <div role="alert" className="hooks-error-banner">
                <span>{error}</span>
                <button
                  type="button"
                  className="hooks-btn-outline hooks-btn-sm"
                  disabled={busy}
                  onClick={handleExplicitRefresh}
                >
                  重新加载钩子
                </button>
              </div>
            )}
            {message && (
              <p role="status" className="hooks-status-note">
                {message}
              </p>
            )}
            {!selected && !busy && <p className="hooks-status-note">此来源已不可用，请重新加载钩子。</p>}
            {review.length > 0 && (
              <div className="hooks-review-summary">
                <div className="hooks-review-copy">
                  <Warning20Icon className="hooks-attention-icon" />
                  <p>Hook 在沙盒外运行，可能存在安全风险</p>
                </div>
                <button
                  type="button"
                  className="hooks-btn-outline"
                  disabled={busy || review.some(hook => !hook.currentHash || !hook.raw?.key)}
                  onClick={() => write(review, "trust")}
                >
                  全部信任
                </button>
              </div>
            )}
            {issues > 0 && (
              <div className="hooks-issues">
                <button
                  type="button"
                  className="hooks-issues-toggle"
                  aria-expanded={issuesExpanded}
                  onClick={() => setIssuesExpanded(value => !value)}
                >
                  <span className="hooks-issues-title">
                    <Warning20Icon className="hooks-attention-icon" />
                    <span>此源有 {issues} 个钩子加载问题</span>
                  </span>
                  <Chevron16Icon className={issuesExpanded ? "hooks-chevron-open" : undefined} />
                </button>
                {issuesExpanded && (
                  <ul>
                    {selected?.warnings.map(item => (
                      <li key={`warning:${item}`}>{item}</li>
                    ))}
                    {selected?.errors.map(item => (
                      <li key={`${item.path}:${item.message}`} role="alert">
                        {item.path}：{item.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {groups.length > 0 && (
              <div className="hooks-card hooks-event-groups">
                {groups.map(group => (
                  <section className="hooks-event-group" key={group.event}>
                    <header className="hooks-event-header">
                      <span className="hooks-event-icon" aria-hidden="true">
                        <HookEventIcon />
                      </span>
                      <div className="hooks-event-meta">
                        <h4>{events[group.event]?.[0] ?? group.event}</h4>
                        {events[group.event] && <p>{events[group.event][1]}</p>}
                      </div>
                      {group.needsReview > 0 && (
                        <span
                          className="hooks-review-count"
                          title={`${group.needsReview} 项待审核`}
                          aria-label={`${group.needsReview} 项待审核`}
                        >
                          <Warning20Icon className="hooks-attention-icon" />
                        </span>
                      )}
                    </header>
                    <div className="hooks-event-rows">
                      {group.hooks.map((hook, index) => {
                        const title = hookTitle(hook, index);
                        const isManaged = managed(hook);
                        const needsReview = hookNeedsReview(hook);
                        const isOpen = expanded[group.event] === hook.id;
                        const disabled =
                          busy ||
                          isManaged ||
                          hook.trustStatus !== "trusted" ||
                          !hook.currentHash ||
                          !hook.raw?.key;
                        const hint = isManaged
                          ? "受管理的钩子始终处于开启状态"
                          : needsReview
                            ? "钩子在标记为可信之前保持禁用"
                            : undefined;
                        const canOpenFile =
                          isLocalHost &&
                          !isManaged &&
                          typeof hook.sourcePath === "string" &&
                          /^(?:[A-Za-z]:[\\/]|\/|\\\\)/.test(hook.sourcePath);
                        const cmd = hook.raw?.command ?? hook.command;
                        const server = hook.raw?.server ?? hook.server;
                        const tool = hook.raw?.tool ?? hook.tool;
                        return (
                          <div className={`hooks-hook-row${isOpen ? " expanded" : ""}`} key={hook.id}>
                            <div className="hooks-hook-controls">
                              <div className="hooks-hook-trigger">
                                <button
                                  type="button"
                                  className="hooks-review-button"
                                  data-hook-row={hook.id}
                                  aria-expanded={isOpen}
                                  onClick={() =>
                                    setExpanded(current => ({
                                      ...current,
                                      [group.event]: isOpen ? null : hook.id,
                                    }))
                                  }
                                >
                                  <span className="hooks-hook-title">{title}</span>
                                  <Chevron20Icon className={`hooks-hook-chevron${isOpen ? " open" : ""}`} />
                                </button>
                                {canOpenFile && (
                                  <button
                                    type="button"
                                    className="hooks-open-file"
                                    aria-label={`打开配置文件：${title}`}
                                    title="打开配置文件"
                                    onClick={() => void openFile(hook)}
                                  >
                                    <OpenLinkIcon />
                                  </button>
                                )}
                              </div>
                              <div className="hooks-hook-actions">
                                {needsReview && !isManaged && (
                                  <button
                                    type="button"
                                    className="hooks-btn-outline hooks-btn-xs hooks-trust-btn"
                                    data-hook-trust={hook.id}
                                    title={
                                      hook.trustStatus === "modified"
                                        ? "钩子自上次标记为可信后已更改"
                                        : "新钩子"
                                    }
                                    disabled={busy || !hook.currentHash || !hook.raw?.key}
                                    onClick={() => write([hook], "trust")}
                                  >
                                    <ShieldCheckIcon />
                                    <span>信任</span>
                                  </button>
                                )}
                                <span
                                  className="hooks-toggle-wrap"
                                  role={disabled ? "switch" : undefined}
                                  tabIndex={disabled ? 0 : undefined}
                                  aria-label={disabled ? title : undefined}
                                  aria-checked={disabled ? isManaged || (hook.enabled && !needsReview) : undefined}
                                  aria-disabled={disabled || undefined}
                                  aria-description={hint}
                                  title={hint}
                                >
                                  <button
                                    type="button"
                                    role={disabled ? undefined : "switch"}
                                    className="hooks-toggle"
                                    data-hook-toggle={hook.id}
                                    aria-label={title}
                                    aria-checked={isManaged || (hook.enabled && !needsReview)}
                                    aria-hidden={disabled || undefined}
                                    tabIndex={disabled ? -1 : undefined}
                                    disabled={disabled}
                                    onClick={() => write([hook], !hook.enabled)}
                                  >
                                    <span />
                                  </button>
                                </span>
                              </div>
                            </div>
                            {isOpen && (
                              <div className="hooks-hook-details">
                                <dl>
                                  <dt>Hook 类型</dt>
                                  <dd>{events[hook.event]?.[0] ?? hook.event}</dd>
                                  {(hook.handlerType === "prompt" || hook.handlerType === "agent") && (
                                    <>
                                      <dt>处理程序</dt>
                                      <dd>{hook.handlerType === "prompt" ? "提示" : "智能体"}</dd>
                                    </>
                                  )}
                                  {hook.handlerType === "command" && typeof cmd === "string" && (
                                    <>
                                      <dt>命令</dt>
                                      <dd>
                                        <code>{String(cmd)}</code>
                                      </dd>
                                    </>
                                  )}
                                  {hook.handlerType === "mcpTool" && (
                                    <>
                                      {typeof server === "string" && (
                                        <>
                                          <dt>MCP 服务器</dt>
                                          <dd>
                                            <code>{String(server)}</code>
                                          </dd>
                                        </>
                                      )}
                                      {typeof tool === "string" && (
                                        <>
                                          <dt>工具</dt>
                                          <dd>
                                            <code>{String(tool)}</code>
                                          </dd>
                                        </>
                                      )}
                                    </>
                                  )}
                                  {hook.matcher != null && (
                                    <>
                                      <dt>匹配器</dt>
                                      <dd>
                                        <code>{hook.matcher}</code>
                                      </dd>
                                    </>
                                  )}
                                  {typeof hook.timeoutSec === "number" && (
                                    <>
                                      <dt>超时</dt>
                                      <dd>{hook.timeoutSec} 秒</dd>
                                    </>
                                  )}
                                </dl>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>
      </dialog>
    </div>
  );
}
