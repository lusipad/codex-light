import type { AttachedFileItem, SkillInfoItem, WorkspaceFileHit } from "./types";
import {
  serializeSelectedTextPrompt,
  type SelectedTextAttachment,
} from "./selectedTextSerialization";

export type { SelectedTextAttachment };

/**
 * Pure structured input serialization, mention resolution, trigger detection,
 * and long-paste attachment chip utilities aligned with Official Codex App 26.1120.6357.0
 * (`993845 @592036`, `976185::huD/by7x`, `49792#iZ @1093230`).
 *
 * Dependency-free so both UI components and standalone Node verification scripts can import it.
 */

export const LONG_PASTE_CHAR_THRESHOLD = 5000;
export const PASTE_INLINE_RESTORE_MAX_CHARS = 25000;
export const PASTED_TEXT_DEFAULT_LABEL = "已粘贴的文本.txt";

export type ComposerMentionKind = "file" | "skill" | "plugin" | "app";

export interface ComposerMentionRef {
  kind: ComposerMentionKind;
  /** Exact token inserted into the editor (e.g. `@src/App.tsx` or `$pdf`). */
  token: string;
  name: string;
  path: string;
}

export interface ComposerPastedTextChip {
  id: string;
  label: string;
  text: string;
  charCount: number;
  lineCount: number;
  preview: string;
  firstLinePreview?: string;
  createdAt: number;
}

export interface ComposerDiffCommentAttachment {
  id: string;
  filePath: string;
  startLine: number;
  endLine?: number;
  comment: string;
  codeExcerpt?: string;
}

export type ComposerAttachedFileLike = Omit<AttachedFileItem, "kind"> & {
  kind: AttachedFileItem["kind"] | "directory";
};

export type ComposerTurnInputItem =
  | { type: "text"; text: string; text_elements?: unknown[] }
  | { type: "localImage"; path: string }
  | { type: "image"; url: string }
  | { type: "skill"; name: string; path: string }
  | { type: "mention"; name: string; path: string };

/**
 * Format a skill mention link matching Official `49792 @4734061`: `[$<name>](<path>)`.
 */
export function formatSkillMentionLink(name: string, path: string): string {
  const cleanName = name.trim().replace(/^\$/, "");
  return `[$${cleanName}](${path.trim()})`;
}

export interface ComposerCollaborationModePayload {
  mode: "plan" | "default";
  settings: {
    model: string | null;
    reasoning_effort: string | null;
    developer_instructions: string | null;
  };
}

export interface ComposerTriggerMatch {
  mode: "slash" | "mention" | "skill";
  query: string;
  start: number;
  end: number;
}

function normalizePathIdentity(pathValue: string): string {
  const trimmed = pathValue.trim().replace(/\\/g, "/").replace(/\/+$/, "");
  const windowsPath = /^[a-zA-Z]:[\\/]/.test(pathValue) || pathValue.startsWith("\\\\");
  return windowsPath ? trimmed.toLowerCase() : trimmed;
}

function isImagePath(pathOrName: string): boolean {
  return /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(pathOrName);
}

function joinWorkspacePath(root: string | null | undefined, relPath: string): string {
  const cleanedRel = relPath.trim();
  if (!cleanedRel) return cleanedRel;
  if (/^[a-zA-Z]:[\\/]/.test(cleanedRel) || cleanedRel.startsWith("/") || cleanedRel.startsWith("\\\\")) {
    return cleanedRel;
  }
  if (!root || !root.trim()) return cleanedRel;
  const sep = root.includes("\\") && !root.includes("/") ? "\\" : "/";
  const normalizedRoot = root.replace(/[\\/]+$/, "");
  const normalizedRel = cleanedRel.replace(/^[\\/]+/, "").replace(/[\\/]/g, sep);
  return `${normalizedRoot}${sep}${normalizedRel}`;
}

function baseNameOfPath(pathValue: string): string {
  const normalized = pathValue.replace(/\\/g, "/").replace(/\/+$/, "");
  const parts = normalized.split("/");
  return parts[parts.length - 1] || pathValue;
}

export function countTextLines(text: string): number {
  if (!text) return 0;
  return text.split(/\r\n|\r|\n/).length;
}

export function shouldConvertPasteToChip(text: string): boolean {
  if (!text) return false;
  return text.length >= LONG_PASTE_CHAR_THRESHOLD;
}

export function canRestorePasteInline(charCountOrText: number | string): boolean {
  const len = typeof charCountOrText === "string" ? charCountOrText.length : charCountOrText;
  return len > 0 && len <= PASTE_INLINE_RESTORE_MAX_CHARS;
}

export function createPastedTextChip(
  text: string,
  options?: { id?: string; label?: string; createdAt?: number }
): ComposerPastedTextChip {
  const normalized = text.replace(/\r\n/g, "\n");
  const lineCount = countTextLines(normalized);
  const charCount = normalized.length;
  const firstNonEmpty = normalized
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.length > 0) ?? "";
  const firstLinePreview =
    firstNonEmpty.length > 96
      ? `${firstNonEmpty.slice(0, 96)}…`
      : firstNonEmpty;
  const preview = firstLinePreview || `${lineCount} 行文本`;
  const createdAt = options?.createdAt ?? Date.now();
  const id =
    options?.id ??
    `pasted-${createdAt}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    label: options?.label ?? PASTED_TEXT_DEFAULT_LABEL,
    text,
    charCount,
    lineCount,
    preview,
    firstLinePreview,
    createdAt,
  };
}

/**
 * Serialize structured Diff/code line comments into a deterministic Markdown block.
 */
export function formatDiffCommentAttachments(
  comments: readonly ComposerDiffCommentAttachment[]
): string {
  const valid = comments.filter((c) => c.filePath.trim() && c.comment.trim());
  if (valid.length === 0) return "";
  const sections = valid.map((c, idx) => {
    const lineSpan =
      c.endLine != null && c.endLine !== c.startLine
        ? `L${c.startLine}-L${c.endLine}`
        : `L${c.startLine}`;
    const lines = [`## Comment ${idx + 1}: ${c.filePath.trim()} (${lineSpan})`];
    if (c.codeExcerpt && c.codeExcerpt.trim()) {
      lines.push("```", c.codeExcerpt.replace(/\r\n/g, "\n").trimEnd(), "```");
    }
    lines.push(c.comment.trim());
    return lines.join("\n");
  });
  return `# Diff comments:\n\n${sections.join("\n\n")}`;
}

/**
 * Detect active `/`, `@`, or `$` composer autocomplete trigger before the caret.
 * Matches Official 26.1120 editor trigger rules:
 * - `/` only at start of input without whitespace
 * - `@` at start or preceded by whitespace
 * - `$` at start or preceded by whitespace
 */
export function detectComposerTrigger(
  text: string,
  cursor: number = text.length
): ComposerTriggerMatch | null {
  const clampedCursor = Math.max(0, Math.min(cursor, text.length));
  const beforeCursor = text.slice(0, clampedCursor);

  if (beforeCursor.startsWith("/") && !/\s/.test(beforeCursor)) {
    return {
      mode: "slash",
      query: beforeCursor,
      start: 0,
      end: clampedCursor,
    };
  }

  const mentionMatch = beforeCursor.match(/(?:^|\s)(@([^\s@]*))$/);
  if (mentionMatch) {
    const token = mentionMatch[1];
    return {
      mode: "mention",
      query: mentionMatch[2] ?? "",
      start: clampedCursor - token.length,
      end: clampedCursor,
    };
  }

  const skillMatch = beforeCursor.match(/(?:^|\s)(\$([^\s$]*))$/);
  if (skillMatch) {
    const token = skillMatch[1];
    return {
      mode: "skill",
      query: skillMatch[2] ?? "",
      start: clampedCursor - token.length,
      end: clampedCursor,
    };
  }

  return null;
}

/**
 * Extract raw `@file` and `$skill` tokens at word/whitespace boundaries in text.
 */
export function extractMentionTokensFromText(text: string): {
  fileTokens: string[];
  skillTokens: string[];
} {
  const fileTokens: string[] = [];
  const skillTokens: string[] = [];
  if (!text) return { fileTokens, skillTokens };

  const seenFiles = new Set<string>();
  const seenSkills = new Set<string>();

  const fileRegex = /(?:^|[\s([{"'`])@([^\s@,;!?()[\]{}"'`]+)/g;
  let match: RegExpExecArray | null;
  while ((match = fileRegex.exec(text)) !== null) {
    const raw = match[1].replace(/[.:]+$/, "");
    if (!raw) continue;
    if (!seenFiles.has(raw)) {
      seenFiles.add(raw);
      fileTokens.push(raw);
    }
  }

  const skillRegex = /(?:^|[\s([{"'`])\$([^\s$,;!?()[\]{}"'`]+)/g;
  while ((match = skillRegex.exec(text)) !== null) {
    const raw = match[1].replace(/[.:]+$/, "");
    if (!raw) continue;
    if (!seenSkills.has(raw)) {
      seenSkills.add(raw);
      skillTokens.push(raw);
    }
  }

  return { fileTokens, skillTokens };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function textContainsToken(text: string, token: string): boolean {
  if (!text || !token) return false;
  const escaped = escapeRegex(token);
  const pattern = new RegExp(`(?:^|[\\s(\\[{"'\`])${escaped}(?=$|[\\s),;!?\\]}"'\`])`);
  return pattern.test(text);
}

function replaceBareTokenWithSkillLink(
  text: string,
  token: string,
  link: string
): string {
  if (!text || !token || text.includes(link)) return text;
  const escaped = escapeRegex(token);
  const pattern = new RegExp(
    `(^|[\\s({"'\`])${escaped}(?=$|[\\s),;!?}"'\`])`,
    "g"
  );
  return text.replace(pattern, `$1${link}`);
}

export interface ResolveInlineMentionsParams {
  text: string;
  trackedMentions?: readonly ComposerMentionRef[];
  workspaceFileHits?: readonly WorkspaceFileHit[];
  workspaceFiles?: readonly string[];
  workspaceRoot?: string | null;
  skills?: readonly SkillInfoItem[];
}

export type ResolvedInlineMentionItem =
  | { type: "mention"; name: string; path: string }
  | { type: "skill"; name: string; path: string };

/**
 * Resolve inline `@file` and `$skill` mentions that are still present in `text`
 * into deduplicated `{ type: "mention", name, path }` (files/apps/plugins) and
 * Official `0.165.0` `SkillUserInput` `{ type: "skill", name, path }` (skills).
 */
export function resolveInlineMentions(
  params: ResolveInlineMentionsParams
): ResolvedInlineMentionItem[] {
  const {
    text,
    trackedMentions = [],
    workspaceFileHits = [],
    workspaceFiles = [],
    workspaceRoot = null,
    skills = [],
  } = params;

  if (!text || !text.trim()) return [];

  const mentions: ResolvedInlineMentionItem[] = [];
  const seenPaths = new Set<string>();
  const matchedFileTokens = new Set<string>();
  const matchedSkillTokens = new Set<string>();

  const pushItem = (
    type: "mention" | "skill",
    name: string,
    path: string
  ) => {
    const cleanPath = path.trim();
    if (!cleanPath) return;
    const identity = `${type}:${normalizePathIdentity(cleanPath)}`;
    const pathIdentity = normalizePathIdentity(cleanPath);
    if (seenPaths.has(identity) || seenPaths.has(pathIdentity)) return;
    seenPaths.add(identity);
    seenPaths.add(pathIdentity);
    mentions.push({
      type,
      name: name.trim() || baseNameOfPath(cleanPath),
      path: cleanPath,
    });
  };

  // 0. Recognize explicit Official skill markdown links `[$name](path)` already in text.
  const skillLinkRegex = /\[\$([^\]\r\n]+)\]\(([^)\r\n]+)\)/g;
  let linkMatch: RegExpExecArray | null;
  while ((linkMatch = skillLinkRegex.exec(text)) !== null) {
    const linkName = linkMatch[1].trim();
    const linkPath = linkMatch[2].trim();
    if (linkName && linkPath) {
      pushItem("skill", linkName, linkPath);
      matchedSkillTokens.add(linkName.toLowerCase());
    }
  }

  // 1. Honor tracked mentions selected via autocomplete as long as their token remains in text.
  for (const ref of trackedMentions) {
    const trimmedToken = ref.token.trim();
    if (!trimmedToken) continue;
    const isSkill = ref.kind === "skill";
    const skillLink = isSkill ? formatSkillMentionLink(ref.name, ref.path) : "";
    const present =
      textContainsToken(text, trimmedToken) ||
      (isSkill && Boolean(skillLink) && text.includes(skillLink));
    if (!present) continue;
    pushItem(isSkill ? "skill" : "mention", ref.name, ref.path);
    if (trimmedToken.startsWith("@")) {
      matchedFileTokens.add(trimmedToken.slice(1).toLowerCase());
    } else if (trimmedToken.startsWith("$")) {
      matchedSkillTokens.add(trimmedToken.slice(1).toLowerCase());
    }
    if (isSkill) {
      matchedSkillTokens.add(ref.name.trim().toLowerCase());
    }
  }

  // 2. Fallback resolution for manually typed `@file` and `$skill` tokens.
  const { fileTokens, skillTokens } = extractMentionTokensFromText(text);

  for (const token of fileTokens) {
    const lower = token.toLowerCase();
    if (matchedFileTokens.has(lower)) continue;
    const normalizedToken = token.replace(/\\/g, "/");
    const hit = workspaceFileHits.find(
      (entry) =>
        entry.relPath.replace(/\\/g, "/").toLowerCase() === normalizedToken.toLowerCase() ||
        entry.absPath.replace(/\\/g, "/").toLowerCase() === normalizedToken.toLowerCase() ||
        entry.name.toLowerCase() === lower
    );
    if (hit) {
      pushItem("mention", hit.name, hit.absPath || joinWorkspacePath(workspaceRoot, hit.relPath));
      continue;
    }
    const wsFile = workspaceFiles.find(
      (entry) =>
        entry.replace(/\\/g, "/").toLowerCase() === normalizedToken.toLowerCase() ||
        baseNameOfPath(entry).toLowerCase() === lower
    );
    if (wsFile) {
      pushItem("mention", baseNameOfPath(wsFile), joinWorkspacePath(workspaceRoot, wsFile));
    }
  }

  for (const token of skillTokens) {
    const lower = token.toLowerCase();
    if (matchedSkillTokens.has(lower)) continue;
    const skill = skills.find(
      (entry) =>
        entry.enabled !== false &&
        entry.isPublic !== false &&
        (entry.id.toLowerCase() === lower ||
          entry.name.toLowerCase() === lower ||
          (entry.displayName ?? "").toLowerCase() === lower)
    );
    if (skill && skill.path) {
      pushItem("skill", skill.name || skill.id, skill.path);
    }
  }

  return mentions;
}

export interface BuildComposerTurnInputParams {
  text: string;
  attachedFiles?: readonly ComposerAttachedFileLike[];
  pastedTextChips?: readonly ComposerPastedTextChip[];
  diffCommentAttachments?: readonly ComposerDiffCommentAttachment[];
  selectedTextAttachments?: ReadonlyArray<SelectedTextAttachment | string>;
  trackedMentions?: readonly ComposerMentionRef[];
  workspaceFileHits?: readonly WorkspaceFileHit[];
  workspaceFiles?: readonly string[];
  workspaceRoot?: string | null;
  skills?: readonly SkillInfoItem[];
  extraInputs?: readonly ComposerTurnInputItem[];
  includeTextElements?: boolean;
}

/**
 * Build the exact structured `input[]` array for `turn/start`, `turn/steer`,
 * and `thread/queue/add` matching Official Codex App 26.1120.6357.0.
 */
export function buildComposerTurnInput(
  params: BuildComposerTurnInputParams
): ComposerTurnInputItem[] {
  const {
    text,
    attachedFiles = [],
    pastedTextChips = [],
    diffCommentAttachments = [],
    selectedTextAttachments = [],
    trackedMentions = [],
    workspaceFileHits = [],
    workspaceFiles = [],
    workspaceRoot = null,
    skills = [],
    extraInputs = [],
    includeTextElements = false,
  } = params;

  // Preserve intentional leading/trailing newlines emitted by Official `buildAppshotPrompt`.
  const hasAppshotEnvelope =
    text.startsWith("\n# Applications mentioned by the user:\n") &&
    text.includes("\n## My request:\n");
  const trimmedText = hasAppshotEnvelope ? text : text.trim();
  const pastedBlocks = pastedTextChips
    .map((chip) => chip.text)
    .filter((block) => block.length > 0);

  let combinedText = trimmedText;
  if (pastedBlocks.length > 0) {
    const joinedPastes = pastedBlocks.join("\n\n");
    combinedText = combinedText ? `${combinedText}\n\n${joinedPastes}` : joinedPastes;
  }

  const diffCommentsBlock = formatDiffCommentAttachments(diffCommentAttachments);
  if (diffCommentsBlock) {
    combinedText = combinedText ? `${diffCommentsBlock}\n\n${combinedText}` : diffCommentsBlock;
  }

  if (selectedTextAttachments.length > 0) {
    combinedText = serializeSelectedTextPrompt(combinedText, selectedTextAttachments);
  }

  const inlineMentions = resolveInlineMentions({
    text: combinedText,
    trackedMentions,
    workspaceFileHits,
    workspaceFiles,
    workspaceRoot,
    skills,
  });

  // Serialize resolved `$skill` tokens in text as Official `[$<name>](<path>)` (`49792 @4734061`).
  let serializedText = combinedText;
  if (serializedText) {
    for (const ref of trackedMentions) {
      if (ref.kind !== "skill" || !ref.path.trim()) continue;
      const trimmedToken = ref.token.trim();
      if (!trimmedToken) continue;
      const link = formatSkillMentionLink(ref.name, ref.path);
      serializedText = replaceBareTokenWithSkillLink(serializedText, trimmedToken, link);
    }
    for (const item of inlineMentions) {
      if (item.type !== "skill") continue;
      const link = formatSkillMentionLink(item.name, item.path);
      serializedText = replaceBareTokenWithSkillLink(serializedText, `$${item.name}`, link);
      const matchedSkill = skills.find(
        (s) => normalizePathIdentity(s.path) === normalizePathIdentity(item.path)
      );
      if (matchedSkill) {
        if (matchedSkill.id) {
          serializedText = replaceBareTokenWithSkillLink(
            serializedText,
            `$${matchedSkill.id}`,
            link
          );
        }
        if (matchedSkill.displayName) {
          serializedText = replaceBareTokenWithSkillLink(
            serializedText,
            `$${matchedSkill.displayName}`,
            link
          );
        }
      }
    }
  }

  const inputs: ComposerTurnInputItem[] = [];
  if (serializedText) {
    inputs.push(
      includeTextElements
        ? { type: "text", text: serializedText, text_elements: [] }
        : { type: "text", text: serializedText }
    );
  }

  const seenMentionPaths = new Set<string>();
  const seenImagePaths = new Set<string>();

  for (const file of attachedFiles) {
    if (file.imageDataUrl) {
      inputs.push({ type: "image", url: file.imageDataUrl });
      continue;
    }
    const identity = normalizePathIdentity(file.path);
    if (file.kind !== "directory" && (file.kind === "image" || isImagePath(file.name))) {
      if (!seenImagePaths.has(identity)) {
        seenImagePaths.add(identity);
        inputs.push({ type: "localImage", path: file.path });
      }
    } else {
      if (!seenMentionPaths.has(identity)) {
        seenMentionPaths.add(identity);
        inputs.push({ type: "mention", name: file.name, path: file.path });
      }
    }
  }

  for (const mention of inlineMentions) {
    const identity = normalizePathIdentity(mention.path);
    if (seenMentionPaths.has(identity)) continue;
    seenMentionPaths.add(identity);
    inputs.push(mention);
  }

  for (const extra of extraInputs) {
    inputs.push(extra);
  }

  return inputs;
}

/**
 * Build the explicit `collaborationMode` payload for `turn/start`
 * matching Official `49792#iZ` contract.
 */
export function buildCollaborationModePayload(params: {
  planMode: boolean;
  model?: string | null;
  reasoningEffort?: string | null;
  developerInstructions?: string | null;
}): ComposerCollaborationModePayload {
  return {
    mode: params.planMode ? "plan" : "default",
    settings: {
      model: params.model ?? null,
      reasoning_effort: params.reasoningEffort ?? null,
      developer_instructions: params.developerInstructions ?? null,
    },
  };
}
