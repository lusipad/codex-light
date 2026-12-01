import React, { useId, useState } from "react";
import type { TurnItem } from "../types";
import { CheckIcon, ChevronDownIcon, TerminalIcon } from "./Icons";
import "./CommandExecutionCard.css";
import "./OutputActivityCards.css";

export interface TerminalInteractionEntry {
  stdin?: string;
  command?: string;
  processId?: string;
  timestamp?: number;
}

export interface CommandExecutionCardProps {
  item: TurnItem;
  turnStatus?: string;
  onOpenFile?: (path: string) => void;
  /** Detail visibility mode aligned with Official 26.1120 (`STEPS_COMMANDS` default vs `STEPS_PROSE`). */
  detailMode?: "commands" | "prose";
  /** Optional live `item/commandExecution/terminalInteraction` entries for this command. */
  terminalInteractions?: Array<TerminalInteractionEntry | string>;
}

/**
 * Buffers raw `item/commandExecution/terminalInteraction` stdin chunks into submitted command lines,
 * handling `\r`/`\n` commit, `\x03` (Ctrl+C) line clear, and `\b`/`\x7f` backspace — matching Official `49792`.
 */
export function parseTerminalInteractionStdin(
  prevBuffer: string,
  stdin: string
): { commands: string[]; inputBuffer: string } {
  const commands: string[] = [];
  let buffer = prevBuffer || "";
  let segmentStart = 0;
  for (let i = 0; i < stdin.length; i += 1) {
    const ch = stdin[i];
    if (ch === "\r" || ch === "\n" || ch === "\x03" || ch === "\b" || ch === "\x7f") {
      buffer += stdin.slice(segmentStart, i);
      segmentStart = i + 1;
      if (ch === "\r" || ch === "\n") {
        const trimmed = buffer.trim();
        if (trimmed.length > 0) commands.push(trimmed);
        buffer = "";
      } else if (ch === "\x03") {
        buffer = "";
      } else {
        buffer = buffer.slice(0, -1);
      }
    }
  }
  if (segmentStart < stdin.length) {
    buffer += stdin.slice(segmentStart);
  }
  return { commands, inputBuffer: buffer };
}

function collectTerminalInteractions(
  item: TurnItem,
  propInteractions?: Array<TerminalInteractionEntry | string>
): string[] {
  const sources = [
    ...(Array.isArray(item.terminalInteractions) ? item.terminalInteractions : []),
    ...(Array.isArray(propInteractions) ? propInteractions : []),
  ];
  if (sources.length === 0) return [];
  const lines: string[] = [];
  let pendingBuffer = "";
  for (const entry of sources) {
    if (typeof entry === "string") {
      const parsed = parseTerminalInteractionStdin(pendingBuffer, entry);
      lines.push(...parsed.commands);
      pendingBuffer = parsed.inputBuffer;
      continue;
    }
    if (!entry || typeof entry !== "object") continue;
    if (typeof entry.command === "string" && entry.command.trim()) {
      lines.push(entry.command.trim());
    } else if (typeof entry.stdin === "string" && entry.stdin.length > 0) {
      const parsed = parseTerminalInteractionStdin(pendingBuffer, entry.stdin);
      lines.push(...parsed.commands);
      pendingBuffer = parsed.inputBuffer;
    }
  }
  const trailing = pendingBuffer.trim();
  if (trailing) lines.push(trailing);
  return lines;
}

const SHELL_LABEL_MAP: Record<string, string> = {
  pwsh: "PowerShell",
  "pwsh.exe": "PowerShell",
  powershell: "PowerShell",
  "powershell.exe": "PowerShell",
  cmd: "cmd",
  "cmd.exe": "cmd",
  bash: "bash",
  "bash.exe": "bash",
  "git-bash": "bash",
  "git-bash.exe": "bash",
  zsh: "zsh",
  "zsh.exe": "zsh",
  sh: "sh",
  "sh.exe": "sh",
};

const PWSH_WRAP_RE =
  /^(?:["'](?:[^"']*[/\\])?(?:pwsh|powershell)(?:\.exe)?["']|(?:(?:[a-zA-Z]:[/\\]|[/\\])?[^"'\r\n]*?[/\\])?(?:pwsh|powershell)(?:\.exe)?)\s+(?:(?:-(?:NoProfile|NoLogo|NonInteractive|Sta|Mta|ExecutionPolicy\s+\S+|OutputFormat\s+\S+|InputFormat\s+\S+|WindowStyle\s+\S+))\s+)*(?:-Command|-c)\s+([\s\S]+)$/i;

const CMD_WRAP_RE =
  /^(?:["'](?:[^"']*[/\\])?cmd(?:\.exe)?["']|(?:(?:[a-zA-Z]:[/\\]|[/\\])?[^"'\r\n]*?[/\\])?cmd(?:\.exe)?)\s+(?:\/[a-z](?::\S+)?\s+)*\/[ck]\s+([\s\S]+)$/i;

const POSIX_WRAP_RE =
  /^(?:["'](?:[^"']*[/\\])?(?:git-bash|bash|zsh|sh)(?:\.exe)?["']|(?:(?:\/usr\/local\/bin\/|\/usr\/bin\/|\/bin\/)?(?:git-bash|bash|zsh|sh)(?:\.exe)?))\s+(?:-(?:l|i|e|u|o\s+\S+)\s+)*-(?:ilc|lc|cl|ic|c)\s+([\s\S]+)$/i;

function tokenBasenameLower(token: string): string {
  const cleaned = token.trim().replace(/^["']|["']$/g, "");
  const parts = cleaned.split(/[/\\]/);
  return (parts[parts.length - 1] ?? cleaned).toLowerCase();
}

function detectShellLabelInline(raw: string | string[] | undefined): string {
  if (Array.isArray(raw) && raw.length > 0) {
    const first = String(raw[0] ?? "").trim();
    return first ? (SHELL_LABEL_MAP[tokenBasenameLower(first)] ?? "Shell") : "Shell";
  }
  if (typeof raw !== "string") return "Shell";
  const trimmed = raw.trim();
  if (!trimmed) return "Shell";

  const quoted = trimmed.match(/^(['"])(.*?)\1/);
  if (quoted?.[2]) {
    const candidate = quoted[2].trim();
    const label = SHELL_LABEL_MAP[tokenBasenameLower(candidate)];
    if (label) return label;
    if (quoted[0].length < trimmed.length) return "Shell";
    const inner = candidate.match(/^\S+/)?.[0];
    return inner ? (SHELL_LABEL_MAP[tokenBasenameLower(inner)] ?? "Shell") : "Shell";
  }

  const unquoted = trimmed.match(
    /^(?:(?:[a-zA-Z]:[/\\]|[/\\])?[^"'\r\n]*?[/\\])?(pwsh|powershell|cmd|git-bash|bash|zsh|sh)(?:\.exe)?(?=\s|$)/i
  );
  if (unquoted?.[1]) {
    return SHELL_LABEL_MAP[unquoted[1].toLowerCase()] ?? "Shell";
  }

  const first = trimmed.match(/^\S+/)?.[0];
  return first ? (SHELL_LABEL_MAP[tokenBasenameLower(first)] ?? "Shell") : "Shell";
}

function wrapsEntireSingleQuoted(value: string): boolean {
  if (value.length < 2 || !value.startsWith("'") || !value.endsWith("'")) return false;
  let i = 1;
  while (i < value.length - 1) {
    if (value[i] === "'") {
      if (value[i + 1] === "'") {
        i += 2;
        continue;
      }
      if (value.slice(i, i + 5) === `'"'"'`) {
        i += 5;
        continue;
      }
      return false;
    }
    i += 1;
  }
  return true;
}

function wrapsEntireDoubleQuoted(value: string): boolean {
  if (value.length < 2 || !value.startsWith('"') || !value.endsWith('"')) return false;
  let i = 1;
  while (i < value.length - 1) {
    const ch = value[i];
    if (ch === "\\" || ch === "`") {
      i += 2;
      continue;
    }
    if (ch === '"') {
      if (value[i + 1] === '"') {
        i += 2;
        continue;
      }
      return false;
    }
    i += 1;
  }
  return true;
}

function stripOuterQuotesInline(input: string): string {
  let current = input.trim();
  let changed = true;
  while (changed) {
    changed = false;
    if (current.length >= 3 && current.startsWith("$'") && current.endsWith("'")) {
      let valid = true;
      let i = 2;
      while (i < current.length - 1) {
        if (current[i] === "\\") {
          i += 2;
          continue;
        }
        if (current[i] === "'") {
          valid = false;
          break;
        }
        i += 1;
      }
      if (valid) {
        current = current.slice(2, -1).replace(/\\'/g, "'").trim();
        changed = true;
        continue;
      }
    }
    if (wrapsEntireSingleQuoted(current)) {
      current = current.slice(1, -1).replace(/'"'"'/g, "'").replace(/''/g, "'").trim();
      changed = true;
      continue;
    }
    if (wrapsEntireDoubleQuoted(current)) {
      current = current.slice(1, -1).replace(/'"'"'/g, "'").replace(/\\"/g, '"').replace(/`"/g, '"').trim();
      changed = true;
      continue;
    }
  }
  return current.replace(/^\$\s+/, "").trim();
}

function unwrapCommandInline(raw: string | string[] | undefined): {
  displayCommand: string;
  rawCommand: string;
  shellLabel: string;
  wasUnwrapped: boolean;
} {
  const rawCommand = Array.isArray(raw) ? raw.join(" ") : raw || "command";
  let shellLabel = detectShellLabelInline(raw);
  let current = rawCommand.trim();
  let wasUnwrapped = false;

  if (Array.isArray(raw) && raw.length >= 3) {
    if (shellLabel === "PowerShell") {
      let idx = 1;
      while (idx < raw.length) {
        const lower = String(raw[idx] ?? "").trim().toLowerCase();
        if (lower === "-command" || lower === "-c") {
          const inner = stripOuterQuotesInline(raw.slice(idx + 1).join(" "));
          if (inner) {
            current = inner;
            wasUnwrapped = true;
          }
          break;
        }
        if (["-executionpolicy", "-outputformat", "-inputformat", "-windowstyle"].includes(lower)) {
          idx += 2;
          continue;
        }
        if (["-noprofile", "-nologo", "-noninteractive", "-sta", "-mta"].includes(lower)) {
          idx += 1;
          continue;
        }
        break;
      }
    } else if (shellLabel === "cmd") {
      let idx = 1;
      while (idx < raw.length) {
        const lower = String(raw[idx] ?? "").trim().toLowerCase();
        if (lower === "/c" || lower === "/k") {
          const inner = stripOuterQuotesInline(raw.slice(idx + 1).join(" "));
          if (inner) {
            current = inner;
            wasUnwrapped = true;
          }
          break;
        }
        if (/^\/[a-z](?::\S+)?$/i.test(lower)) {
          idx += 1;
          continue;
        }
        break;
      }
    } else if (shellLabel === "bash" || shellLabel === "zsh" || shellLabel === "sh") {
      let idx = 1;
      while (idx < raw.length) {
        const arg = String(raw[idx] ?? "").trim();
        if (/^-(?:ilc|lc|cl|ic|c)$/.test(arg)) {
          const inner = stripOuterQuotesInline(raw.slice(idx + 1).join(" "));
          if (inner) {
            current = inner;
            wasUnwrapped = true;
          }
          break;
        }
        if (arg === "-o") {
          idx += 2;
          continue;
        }
        if (/^-[lieu]+$/.test(arg)) {
          idx += 1;
          continue;
        }
        break;
      }
    }
  }

  for (let pass = 0; pass < 2; pass += 1) {
    const pwsh = current.match(PWSH_WRAP_RE);
    if (pwsh?.[1]) {
      const cleaned = stripOuterQuotesInline(pwsh[1]);
      if (cleaned) {
        current = cleaned;
        shellLabel = "PowerShell";
        wasUnwrapped = true;
        continue;
      }
    }
    const cmd = current.match(CMD_WRAP_RE);
    if (cmd?.[1]) {
      const cleaned = stripOuterQuotesInline(cmd[1]);
      if (cleaned) {
        current = cleaned;
        shellLabel = "cmd";
        wasUnwrapped = true;
        continue;
      }
    }
    const posix = current.match(POSIX_WRAP_RE);
    if (posix?.[1]) {
      const cleaned = stripOuterQuotesInline(posix[1]);
      if (cleaned) {
        shellLabel = detectShellLabelInline(current);
        current = cleaned;
        wasUnwrapped = true;
        continue;
      }
    }
    break;
  }

  return {
    displayCommand: wasUnwrapped ? current : rawCommand,
    rawCommand,
    shellLabel,
    wasUnwrapped,
  };
}

async function copyTextInline(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  if (typeof document === "undefined") return false;
  const textarea = document.createElement("textarea");
  try {
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

function renderCopyIconSvg() {
  return (
    <svg
      width={12}
      height={12}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </svg>
  );
}

export const CommandExecutionCard: React.FC<CommandExecutionCardProps> = ({
  item,
  turnStatus,
  onOpenFile,
  detailMode = "commands",
  terminalInteractions,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [copiedField, setCopiedField] = useState<"command" | "output" | null>(null);
  const bodyId = useId();
  const interrupted =
    item.status === "interrupted" ||
    (item.status === "inProgress" && turnStatus === "interrupted");
  const running = !interrupted && (item.status === "inProgress" || item.status === "running");
  const unwrapped = unwrapCommandInline(item.command);
  const command = unwrapped.displayCommand;
  const rawCommand = unwrapped.rawCommand;
  const output = item.aggregatedOutput ?? item.output ?? "";
  const interactionLines = collectTerminalInteractions(item, terminalInteractions);

  let summary = interrupted ? "已停止命令" : running ? "正在运行命令" : "已运行命令";
  let detail = command;
  const action =
    Array.isArray(item.commandActions) && item.commandActions.length === 1
      ? item.commandActions[0]
      : null;

  if (!interrupted && item.status !== "declined" && action) {
    if (action.type === "read" && !running && action.name) {
      summary = "已读取";
      detail = action.name;
    } else if (action.type === "search") {
      if (action.query && action.path) {
        summary = running ? "正在" : "已在";
        detail = `${action.path} 中搜索“${action.query}”`;
      } else if (action.query) {
        summary = running ? "正在搜索" : "已对";
        detail = running ? `“${action.query}”` : `“${action.query}”进行搜索`;
      } else {
        summary = running ? "正在搜索" : "已搜索";
        detail = "文件";
      }
    } else if (action.type === "listFiles") {
      summary = running ? "正在列出" : action.path ? "已列出" : "已列出的";
      detail = action.path ? `${action.path} 中的文件` : "文件";
    }
  }

  const result = interrupted
    ? "已停止"
    : item.exitCode === 0
      ? "成功"
      : `退出码 ${item.exitCode ?? "未知"}`;
  const activity =
    !interrupted &&
    item.status !== "declined" &&
    action &&
    (action.type === "search" ||
      action.type === "listFiles" ||
      (action.type === "read" && !running && !!action.name));
  const filePath = activity && action?.type === "read" && action.path?.trim() ? action.path : null;

  const handleCopy = (field: "command" | "output", value: string) => {
    void copyTextInline(value).then((ok) => {
      if (!ok) return;
      setCopiedField(field);
      if (typeof setTimeout === "function") {
        setTimeout(() => {
          setCopiedField((prev) => (prev === field ? null : prev));
        }, 1400);
      }
    });
  };

  return (
    <div
      id={item.id ? `command-${item.id}` : undefined}
      className={`command-exec-card${activity ? " command-activity-row" : ""}`}
      data-execution-status={interrupted ? "interrupted" : item.status}
      data-expanded={expanded ? "true" : "false"}
    >
      {activity ? (
        <div className="command-activity-header">
          <span className="command-activity-label">
            <span className="command-exec-summary">{summary}</span>{" "}
            {filePath && onOpenFile ? (
              <button
                type="button"
                className="command-activity-file command-exec-title"
                title={filePath}
                data-agent-activity-file-link
                onClick={() => onOpenFile(filePath)}
              >
                {detail}
              </button>
            ) : (
              <span className="command-exec-title" title={detail}>
                {detail}
              </span>
            )}
          </span>
          <button
            type="button"
            className="command-activity-disclosure"
            aria-label={expanded ? "收起命令详情" : "展开命令详情"}
            aria-expanded={expanded}
            aria-controls={bodyId}
            data-command-expand
            onClick={() => setExpanded((value) => !value)}
          >
            <ChevronDownIcon
              size={12}
              className={expanded ? "command-exec-chevron expanded" : "command-exec-chevron"}
            />
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="command-exec-header"
          aria-expanded={expanded}
          aria-controls={bodyId}
          data-command-expand
          onClick={() => setExpanded((value) => !value)}
        >
          <span className="command-exec-icon" aria-hidden="true">
            <TerminalIcon size={13} />
          </span>
          <span className="command-exec-summary">{summary}</span>
          {detailMode !== "prose" && (
            <span className="command-exec-title" title={rawCommand}>
              {detail}
            </span>
          )}
          <ChevronDownIcon
            size={12}
            className={expanded ? "command-exec-chevron expanded" : "command-exec-chevron"}
          />
        </button>
      )}
      {expanded && (
        <div id={bodyId} className="command-exec-details">
          <div className="command-exec-shell-bar">
            <span className="command-exec-shell-name">{unwrapped.shellLabel}</span>
            {running && interactionLines.length > 0 && (
              <span className="command-exec-live-badge" data-terminal-interaction-active="true">
                终端交互中
              </span>
            )}
            <div className="command-exec-shell-actions">
              <button
                type="button"
                className="command-exec-copy-btn"
                aria-label="复制命令"
                title={copiedField === "command" ? "已复制命令" : "复制命令"}
                data-copy-command
                onClick={() => handleCopy("command", command)}
              >
                {copiedField === "command" ? <CheckIcon size={12} /> : renderCopyIconSvg()}
              </button>
              {output ? (
                <button
                  type="button"
                  className="command-exec-copy-btn"
                  aria-label="复制输出"
                  title={copiedField === "output" ? "已复制输出" : "复制输出"}
                  data-copy-output
                  onClick={() => handleCopy("output", output)}
                >
                  {copiedField === "output" ? <CheckIcon size={12} /> : renderCopyIconSvg()}
                </button>
              ) : null}
            </div>
          </div>
          <div className="command-exec-command-row">
            <span className="command-exec-prompt" aria-hidden="true">
              $
            </span>
            <pre
              className="command-exec-command"
              title={unwrapped.wasUnwrapped ? rawCommand : undefined}
            >
              {command}
            </pre>
          </div>
          {interactionLines.length > 0 && (
            <div
              className="command-exec-interactions"
              data-terminal-interactions="true"
              aria-label="终端交互输入"
            >
              <div className="command-exec-interaction-header">终端输入</div>
              {interactionLines.map((line, idx) => (
                <div key={idx} className="command-exec-interaction-line">
                  <span className="command-exec-interaction-prompt" aria-hidden="true">
                    ›
                  </span>
                  <code className="command-exec-interaction-text">{line}</code>
                </div>
              ))}
            </div>
          )}
          {output ? (
            <pre className="command-exec-body" tabIndex={0} aria-label="命令输出">
              {output}
            </pre>
          ) : !running ? (
            <div className="command-exec-empty">无输出</div>
          ) : null}
          {!running && (
            <div className="command-exec-footer">
              {!interrupted && item.exitCode === 0 && (
                <span aria-hidden="true">
                  <CheckIcon size={12} />
                </span>
              )}
              {result}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
