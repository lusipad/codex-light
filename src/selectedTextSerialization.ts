/**
 * Official 26.1120.6357.0 `selectedTextAttachments` prompt serialization & parsing.
 * Anchors: `976185.d6427dfaa7.js#NRIv`, `49792.d8d33ace73.js#yJfM`, `49792.d8d33ace73.js#I.tL` / `ub`.
 */

export const SELECTED_TEXT_HEADER = "# Selected text:";
export const MY_REQUEST_HEADER = "## My request:";

export interface SelectedTextAttachmentSource {
  kind: "response" | "file" | "pull-request" | "pull-request-action" | string;
  path?: string;
  startLine?: number;
  endLine?: number;
  [key: string]: unknown;
}

export interface SelectedTextAttachment {
  id: string;
  text: string;
  annotation?: string;
  source?: SelectedTextAttachmentSource;
}

export interface ParsedFileSelection {
  path: string;
  startLine?: number;
  endLine?: number;
  text: string;
  annotation?: string;
}

export type ParsedSelectionEntry = string | ParsedFileSelection;

export interface ParsedSelectedTextPrompt {
  selections: ParsedSelectionEntry[];
  request: string;
}

function normalizeSelectionPayload(
  attachment: SelectedTextAttachment | string
): ParsedSelectionEntry {
  if (typeof attachment === "string") {
    return attachment;
  }
  if (attachment.source?.kind === "file" && typeof attachment.source.path === "string") {
    return {
      path: attachment.source.path,
      ...(typeof attachment.source.startLine === "number"
        ? { startLine: attachment.source.startLine }
        : {}),
      ...(typeof attachment.source.endLine === "number"
        ? { endLine: attachment.source.endLine }
        : {}),
      text: attachment.text,
      ...(typeof attachment.annotation === "string"
        ? { annotation: attachment.annotation }
        : {}),
    };
  }
  return attachment.text;
}

/**
 * Formats a single selection entry matching Official `49792#I.tL`.
 */
export function formatSelectedTextEntry(
  attachment: SelectedTextAttachment | string,
  oneBasedIndex: number
): string {
  const payload = normalizeSelectionPayload(attachment);
  const heading = `## Selection ${oneBasedIndex}`;
  const isPlainText = typeof payload === "string";
  if (
    isPlainText &&
    payload.trim() === payload &&
    !payload.includes("## My request") &&
    !/^#/mu.test(payload)
  ) {
    return `${heading}\n${payload}`;
  }
  const encoded = JSON.stringify(payload).replaceAll("#", "\\u0023");
  return `${heading} (${isPlainText ? "text" : "file"})\n${encoded}`;
}

/**
 * Serializes `selectedTextAttachments` + user request text matching Official `49792#yJfM`.
 * Pull-request action pseudo-attachments are excluded from `# Selected text:` per Official `yJfM`.
 */
export function serializeSelectedTextPrompt(
  prompt: string,
  attachments: ReadonlyArray<SelectedTextAttachment | string>
): string {
  const eligible = attachments.filter((entry) => {
    if (typeof entry === "string") return entry.length > 0;
    return entry.source?.kind !== "pull-request-action" && entry.text.length > 0;
  });
  if (eligible.length === 0) {
    return prompt;
  }
  const blocks = eligible.map((entry, idx) => formatSelectedTextEntry(entry, idx + 1));
  const prefix = `${SELECTED_TEXT_HEADER}\n\n${blocks.join("\n\n")}`;
  return `${prefix}\n\n${MY_REQUEST_HEADER}\n${prompt}`;
}

function parseSingleSelectionBlock(lines: string[]): ParsedSelectionEntry | null {
  if (lines.length === 0) return null;
  const [header, ...rest] = lines;
  const body = rest.join("\n").trim();
  const typedMatch = /^## Selection \d+ \((text|(?:annotated )?file)\)$/.exec(header.trim());
  if (typedMatch) {
    try {
      const parsed = JSON.parse(body);
      if (typedMatch[1] === "text") {
        return typeof parsed === "string" ? parsed : null;
      }
      if (parsed && typeof parsed === "object" && typeof (parsed as any).path === "string") {
        return parsed as ParsedFileSelection;
      }
      return null;
    } catch {
      return null;
    }
  }
  const legacyFileMatch = /^## Selection \d+: (.+) \(lines? (\d+)(?:-(\d+))?\)$/.exec(
    header.trim()
  );
  if (legacyFileMatch) {
    return {
      path: legacyFileMatch[1],
      startLine: Number(legacyFileMatch[2]),
      ...(legacyFileMatch[3] ? { endLine: Number(legacyFileMatch[3]) } : {}),
      text: body,
    };
  }
  return body;
}

/**
 * Parses an Official `# Selected text:` prompt back into structured selections + user request.
 * Returns `null` when `rawText` does not carry an Official selected-text block.
 */
export function parseSelectedTextPrompt(rawText: string): ParsedSelectedTextPrompt | null {
  const normalized = rawText.replace(/\r\n/g, "\n");
  const trimmedLeading = normalized.startsWith("\n") ? normalized.slice(1) : normalized;
  if (!trimmedLeading.startsWith(`${SELECTED_TEXT_HEADER}\n`)) {
    return null;
  }
  const marker = `\n${MY_REQUEST_HEADER}\n`;
  const requestMarkerIdx = trimmedLeading.indexOf(marker, SELECTED_TEXT_HEADER.length);
  if (requestMarkerIdx === -1) {
    // Also handle empty request right after `## My request:` at EOF
    const eofMarker = `\n${MY_REQUEST_HEADER}`;
    if (!trimmedLeading.endsWith(eofMarker)) {
      return null;
    }
    const selectionBody = trimmedLeading
      .slice(SELECTED_TEXT_HEADER.length, trimmedLeading.length - eofMarker.length)
      .trim();
    const selections = extractSelectionEntries(selectionBody);
    return selections.length > 0 ? { selections, request: "" } : null;
  }

  const selectionBody = trimmedLeading
    .slice(SELECTED_TEXT_HEADER.length, requestMarkerIdx)
    .trim();
  const request = trimmedLeading.slice(requestMarkerIdx + marker.length);
  const selections = extractSelectionEntries(selectionBody);
  if (selections.length === 0) {
    return null;
  }
  return { selections, request };
}

function extractSelectionEntries(selectionBody: string): ParsedSelectionEntry[] {
  if (!selectionBody) return [];
  const lines = selectionBody.split("\n");
  const groups: string[][] = [];
  let current: string[] | null = null;
  for (const line of lines) {
    if (/^## Selection \d+(?:\b|$)/.test(line)) {
      if (current) groups.push(current);
      current = [line];
    } else if (current) {
      current.push(line);
    }
  }
  if (current) groups.push(current);

  const out: ParsedSelectionEntry[] = [];
  for (const group of groups) {
    const parsed = parseSingleSelectionBlock(group);
    if (parsed !== null) out.push(parsed);
  }
  return out;
}

export function summarizeSelectedTextPreview(text: string, maxChars = 72): string {
  const collapsed = text.trim().replace(/\s+/g, " ");
  if (collapsed.length <= maxChars) return collapsed;
  return `${collapsed.slice(0, Math.max(1, maxChars - 1))}\u2026`;
}

export function createSelectedTextAttachment(
  text: string,
  source?: SelectedTextAttachmentSource
): SelectedTextAttachment {
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? `sel-${crypto.randomUUID()}`
      : `sel-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    text,
    ...(source ? { source } : {}),
  };
}
