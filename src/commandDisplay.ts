import type { TurnItem } from "./types";

export interface UnwrappedCommandResult {
  displayCommand: string;
  rawCommand: string;
  shellLabel: string;
  wasUnwrapped: boolean;
}

export type CommandSemanticKind = "read" | "search" | "listFiles" | "command";

export interface CommandHeuristicInfo {
  kind: CommandSemanticKind;
  target?: string;
  query?: string;
}

export interface ExpandedCommandAction {
  key: string;
  kind: CommandSemanticKind;
  item: TurnItem;
  action: any | null;
  unwrapped: UnwrappedCommandResult;
}

const SHELL_LABELS: Record<string, string> = {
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

const PWSH_WRAPPER_RE =
  /^(?:["'](?:[^"']*[/\\])?(?:pwsh|powershell)(?:\.exe)?["']|(?:(?:[a-zA-Z]:[/\\]|[/\\])?[^"'\r\n]*?[/\\])?(?:pwsh|powershell)(?:\.exe)?)\s+(?:(?:-(?:NoProfile|NoLogo|NonInteractive|Sta|Mta|ExecutionPolicy\s+\S+|OutputFormat\s+\S+|InputFormat\s+\S+|WindowStyle\s+\S+))\s+)*(?:-Command|-c)\s+([\s\S]+)$/i;

const CMD_WRAPPER_RE =
  /^(?:["'](?:[^"']*[/\\])?cmd(?:\.exe)?["']|(?:(?:[a-zA-Z]:[/\\]|[/\\])?[^"'\r\n]*?[/\\])?cmd(?:\.exe)?)\s+(?:\/[a-z](?::\S+)?\s+)*\/[ck]\s+([\s\S]+)$/i;

const POSIX_WRAPPER_RE =
  /^(?:["'](?:[^"']*[/\\])?(?:git-bash|bash|zsh|sh)(?:\.exe)?["']|(?:(?:\/usr\/local\/bin\/|\/usr\/bin\/|\/bin\/)?(?:git-bash|bash|zsh|sh)(?:\.exe)?))\s+(?:-(?:l|i|e|u|o\s+\S+)\s+)*-(?:ilc|lc|cl|ic|c)\s+([\s\S]+)$/i;

const PWSH_FLAGS_WITH_VALUE = new Set([
  "-executionpolicy",
  "-outputformat",
  "-inputformat",
  "-windowstyle",
]);

const PWSH_STANDALONE_FLAGS = new Set([
  "-noprofile",
  "-nologo",
  "-noninteractive",
  "-sta",
  "-mta",
]);

function basenameLower(token: string): string {
  const cleaned = token.trim().replace(/^["']|["']$/g, "");
  const parts = cleaned.split(/[/\\]/);
  return (parts[parts.length - 1] ?? cleaned).toLowerCase();
}

export function normalizeRawCommand(command: string | string[] | undefined | null): string {
  if (Array.isArray(command)) {
    const joined = command.join(" ").trim();
    return joined || "command";
  }
  if (typeof command === "string" && command.trim().length > 0) {
    return command;
  }
  return "command";
}

export function detectShellLabel(raw: string | string[] | undefined | null): string {
  if (Array.isArray(raw) && raw.length > 0) {
    const first = String(raw[0] ?? "").trim();
    if (first) {
      return SHELL_LABELS[basenameLower(first)] ?? "Shell";
    }
    return "Shell";
  }
  if (typeof raw !== "string") return "Shell";
  const trimmed = raw.trim();
  if (!trimmed) return "Shell";

  const quotedMatch = trimmed.match(/^(['"])(.*?)\1/);
  if (quotedMatch?.[2]) {
    const candidate = quotedMatch[2].trim();
    if (candidate) {
      const label = SHELL_LABELS[basenameLower(candidate)];
      if (label) return label;
      if (quotedMatch[0].length < trimmed.length) {
        return "Shell";
      }
      // Entire command was wrapped in quotes — inspect first token inside
      const innerToken = candidate.match(/^\S+/)?.[0];
      return innerToken ? (SHELL_LABELS[basenameLower(innerToken)] ?? "Shell") : "Shell";
    }
  }

  // Handle unquoted Windows paths with spaces like C:\Program Files\PowerShell\7\pwsh.exe ...
  const unquotedShellMatch = trimmed.match(
    /^(?:(?:[a-zA-Z]:[/\\]|[/\\])?[^"'\r\n]*?[/\\])?(pwsh|powershell|cmd|git-bash|bash|zsh|sh)(?:\.exe)?(?=\s|$)/i
  );
  if (unquotedShellMatch?.[1]) {
    return SHELL_LABELS[unquotedShellMatch[1].toLowerCase()] ?? "Shell";
  }

  const firstToken = trimmed.match(/^\S+/)?.[0];
  return firstToken ? (SHELL_LABELS[basenameLower(firstToken)] ?? "Shell") : "Shell";
}

function hasSingleQuoteWrappingWholeString(value: string): boolean {
  if (value.length < 2 || !value.startsWith("'") || !value.endsWith("'")) return false;
  let i = 1;
  while (i < value.length - 1) {
    if (value[i] === "'") {
      // PowerShell escaped single quote ''
      if (value[i + 1] === "'") {
        i += 2;
        continue;
      }
      // POSIX escaped single quote '"'"'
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

function hasDoubleQuoteWrappingWholeString(value: string): boolean {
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

function hasAnsiSingleQuoteWrappingWholeString(value: string): boolean {
  if (value.length < 3 || !value.startsWith("$'") || !value.endsWith("'")) return false;
  let i = 2;
  while (i < value.length - 1) {
    if (value[i] === "\\") {
      i += 2;
      continue;
    }
    if (value[i] === "'") {
      return false;
    }
    i += 1;
  }
  return true;
}

export function stripOuterQuotes(input: string): string {
  let current = input.trim();
  let changed = true;
  while (changed) {
    changed = false;
    if (hasAnsiSingleQuoteWrappingWholeString(current)) {
      current = current.slice(2, -1).replace(/\\'/g, "'").trim();
      changed = true;
      continue;
    }
    if (hasSingleQuoteWrappingWholeString(current)) {
      current = current
        .slice(1, -1)
        .replace(/'"'"'/g, "'")
        .replace(/''/g, "'")
        .trim();
      changed = true;
      continue;
    }
    if (hasDoubleQuoteWrappingWholeString(current)) {
      current = current
        .slice(1, -1)
        .replace(/'"'"'/g, "'")
        .replace(/\\"/g, '"')
        .replace(/`"/g, '"')
        .trim();
      changed = true;
      continue;
    }
  }
  return current.replace(/^\$\s+/, "").trim();
}

function unwrapArgvArray(argv: string[]): { inner: string; shellLabel: string } | null {
  if (argv.length < 3) return null;
  const shellLabel = detectShellLabel(argv);
  if (shellLabel === "PowerShell") {
    let idx = 1;
    while (idx < argv.length) {
      const arg = String(argv[idx] ?? "").trim();
      const lower = arg.toLowerCase();
      if (lower === "-command" || lower === "-c") {
        const rest = argv.slice(idx + 1).join(" ").trim();
        return rest ? { inner: rest, shellLabel } : null;
      }
      if (PWSH_FLAGS_WITH_VALUE.has(lower)) {
        idx += 2;
        continue;
      }
      if (PWSH_STANDALONE_FLAGS.has(lower)) {
        idx += 1;
        continue;
      }
      break;
    }
    return null;
  }

  if (shellLabel === "cmd") {
    let idx = 1;
    while (idx < argv.length) {
      const lower = String(argv[idx] ?? "").trim().toLowerCase();
      if (lower === "/c" || lower === "/k") {
        const rest = argv.slice(idx + 1).join(" ").trim();
        return rest ? { inner: rest, shellLabel } : null;
      }
      if (/^\/[a-z](?::\S+)?$/i.test(lower)) {
        idx += 1;
        continue;
      }
      break;
    }
    return null;
  }

  if (shellLabel === "bash" || shellLabel === "zsh" || shellLabel === "sh") {
    let idx = 1;
    while (idx < argv.length) {
      const arg = String(argv[idx] ?? "").trim();
      if (/^-(?:ilc|lc|cl|ic|c)$/.test(arg)) {
        const rest = argv.slice(idx + 1).join(" ").trim();
        return rest ? { inner: rest, shellLabel } : null;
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
    return null;
  }

  return null;
}

function matchStringWrapper(text: string): { inner: string; shellLabel: string } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const pwshMatch = trimmed.match(PWSH_WRAPPER_RE);
  if (pwshMatch?.[1]) {
    return { inner: pwshMatch[1], shellLabel: "PowerShell" };
  }

  const cmdMatch = trimmed.match(CMD_WRAPPER_RE);
  if (cmdMatch?.[1]) {
    return { inner: cmdMatch[1], shellLabel: "cmd" };
  }

  const posixMatch = trimmed.match(POSIX_WRAPPER_RE);
  if (posixMatch?.[1]) {
    return { inner: posixMatch[1], shellLabel: detectShellLabel(trimmed) };
  }

  return null;
}

export function unwrapShellCommand(raw: string | string[] | undefined | null): UnwrappedCommandResult {
  const rawCommand = normalizeRawCommand(raw);
  let shellLabel = detectShellLabel(raw);
  let current = rawCommand.trim();
  let wasUnwrapped = false;

  if (Array.isArray(raw)) {
    const argvUnwrapped = unwrapArgvArray(raw);
    if (argvUnwrapped) {
      const cleaned = stripOuterQuotes(argvUnwrapped.inner);
      if (cleaned) {
        current = cleaned;
        shellLabel = argvUnwrapped.shellLabel;
        wasUnwrapped = true;
      }
    }
  }

  // Up to 2 passes to unwrap single or nested shell wrappers (e.g. cmd /c "pwsh -Command '...'")
  for (let pass = 0; pass < 2; pass += 1) {
    const matched = matchStringWrapper(current);
    if (!matched) break;
    const cleaned = stripOuterQuotes(matched.inner);
    if (!cleaned) break;
    current = cleaned;
    shellLabel = matched.shellLabel;
    wasUnwrapped = true;
  }

  return {
    displayCommand: wasUnwrapped ? current : rawCommand,
    rawCommand,
    shellLabel,
    wasUnwrapped,
  };
}

export function formatCommandSummary(command: string | string[] | undefined | null, maxLength = 72): string {
  const { displayCommand } = unwrapShellCommand(command);
  const lines = displayCommand
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return "command";

  const firstLine = lines[0].replace(/\s+/g, " ");
  const preview = lines.length > 1 ? `${firstLine} …` : firstLine;
  if (maxLength <= 0 || preview.length <= maxLength) return preview;
  return `${preview.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

function extractBasename(filePath: string): string {
  const cleaned = filePath.trim().replace(/^["']|["']$/g, "");
  if (!cleaned) return "";
  const segments = cleaned.split(/[/\\]/).filter(Boolean);
  return segments[segments.length - 1] ?? cleaned;
}

function extractReadTarget(cmd: string): string | undefined {
  // PowerShell: Get-Content -LiteralPath CLAUDE.md -TotalCount 80 / Get-Content -Path "foo/bar.ts" / Get-Content foo.ts
  const psPathFlag = cmd.match(
    /(?:^|\s)-(?:LiteralPath|Path)\s+(?:"([^"]+)"|'([^']+)'|(\S+))/i
  );
  if (psPathFlag) {
    const raw = psPathFlag[1] ?? psPathFlag[2] ?? psPathFlag[3];
    return raw ? extractBasename(raw) : undefined;
  }

  const tokens = cmd.match(/"[^"]+"|'[^']+'|\S+/g) ?? [];
  if (tokens.length < 2) return undefined;
  const cmdName = (tokens[0] ?? "").toLowerCase();

  let i = 1;
  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok === "|" || tok === "&&" || tok === ";" || tok === "||") break;
    if (tok.startsWith("-")) {
      // Flags that take a following argument
      if (
        /^-(?:n|c|TotalCount|First|Tail|Head|Encoding|Raw|ReadCount|Delimiter|e|f)$/i.test(tok) &&
        i + 1 < tokens.length
      ) {
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }
    // Skip sed expression argument before filename (e.g. sed -n '1,40p' file.ts)
    if (cmdName === "sed" && /^['"]?\d+(?:,\d+)?[pqd]?['"]?$/.test(tok)) {
      i += 1;
      continue;
    }
    return extractBasename(tok);
  }
  return undefined;
}

function extractSearchQuery(cmd: string): string | undefined {
  const tokens = cmd.match(/"[^"]+"|'[^']+'|\S+/g) ?? [];
  let i = 1;
  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok === "|" || tok === "&&" || tok === ";") break;
    if (tok.startsWith("-")) {
      if (/^-(?:g|glob|t|type|A|B|C|m|max-count|e|regexp|Pattern|Path)$/i.test(tok) && i + 1 < tokens.length) {
        if (/^-(?:e|regexp|Pattern)$/i.test(tok)) {
          return stripOuterQuotes(tokens[i + 1]);
        }
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }
    const cleaned = stripOuterQuotes(tok);
    return cleaned || undefined;
  }
  return undefined;
}

/**
 * Read-only exploration heuristic used ONLY for activity-group aggregation & live shimmer summaries
 * when `commandActions` is absent or contains only `unknown`. Never alters single-card contract.
 */
export function classifyCommandHeuristic(displayCommand: string): CommandHeuristicInfo {
  const trimmed = displayCommand.trim();
  if (!trimmed) return { kind: "command" };

  // Strip benign leading env/cd/Set-Location prefixes ONLY when inspecting first segment
  const firstSegment = trimmed.split(/\s*(?:\|\||&&|;|\|)\s*/)[0]?.trim() ?? trimmed;

  if (/^(?:rg|ripgrep)\b/i.test(firstSegment)) {
    if (/(?:^|\s)--files(?:\s|$)/.test(firstSegment)) {
      return { kind: "listFiles" };
    }
    return { kind: "search", query: extractSearchQuery(firstSegment) };
  }

  if (/^(?:grep|egrep|fgrep|Select-String|sls|findstr)\b/i.test(firstSegment)) {
    return { kind: "search", query: extractSearchQuery(firstSegment) };
  }

  if (/^(?:Get-ChildItem|gci|ls|dir|find|fd|tree)\b/i.test(firstSegment)) {
    return { kind: "listFiles" };
  }

  if (/^(?:Get-Content|gc|cat|head|tail|nl|type)\b/i.test(firstSegment)) {
    const target = extractReadTarget(firstSegment);
    return { kind: "read", target };
  }

  if (/^sed\s+-n\b/i.test(firstSegment)) {
    const target = extractReadTarget(firstSegment);
    return { kind: "read", target };
  }

  return { kind: "command" };
}

/**
 * Expands a `commandExecution` TurnItem into semantic entries aligned with Official 26.1120 `KnMC`.
 */
export function expandCommandItem(item: TurnItem): ExpandedCommandAction[] {
  const unwrapped = unwrapShellCommand(item.command);
  const blocked = item.status === "declined" || item.status === "interrupted";
  const actions = Array.isArray(item.commandActions) ? item.commandActions : [];

  if (!blocked && actions.length > 0) {
    return actions.map((action, idx) => {
      let kind: CommandSemanticKind = "command";
      if (action?.type === "read" || action?.type === "search" || action?.type === "listFiles") {
        kind = action.type;
      } else {
        kind = classifyCommandHeuristic(unwrapped.displayCommand).kind;
      }
      return {
        key: actions.length === 1 ? (item.id || "cmd") : `${item.id || "cmd"}:${idx}`,
        kind,
        item: actions.length === 1 ? item : { ...item, commandActions: [action] },
        action,
        unwrapped,
      };
    });
  }

  const kind: CommandSemanticKind = blocked
    ? "command"
    : classifyCommandHeuristic(unwrapped.displayCommand).kind;

  return [
    {
      key: item.id || "cmd",
      kind,
      item,
      action: null,
      unwrapped,
    },
  ];
}
