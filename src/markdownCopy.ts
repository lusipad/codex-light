/**
 * Official Codex App 26.1120.6357.0 `49792::xprp` selection copy sanitizer.
 *
 * When the user copies a selection inside a rendered Markdown message:
 * - Excludes UI chrome (`[data-markdown-copy="exclude"]`, `.sr-only`, `[aria-hidden="true"]`)
 * - Restores original LaTeX source from `[data-math-source]` (`\(...\)` / `$$...$$`)
 * - Preserves code block raw text (`data-markdown-copy-text`) and language (`data-language`)
 * - Preserves checkboxes (`[x]` / `[ ]`), links, tables, and list structure
 * - Produces clean dual-MIME `{ plainText, htmlText }`
 */

export interface SanitizedClipboardPayload {
  plainText: string;
  htmlText: string;
}

const ALLOWED_HTML_ATTRS: Record<string, string[]> = {
  A: ["href", "title"],
  BLOCKQUOTE: ["cite"],
  CODE: ["data-language"],
  IMG: ["src", "alt", "title", "width", "height"],
  LI: ["value"],
  OL: ["start", "reversed"],
  TD: ["align", "colspan", "rowspan"],
  TH: ["align", "colspan", "rowspan"],
};

function formatMathPlain(source: string, display: boolean): string {
  return display ? `$$\n${source}\n$$` : `\\(${source}\\)`;
}

function isExcludedElement(el: Element): boolean {
  const copyAttr = el.getAttribute?.("data-markdown-copy");
  if (copyAttr === "exclude") return true;
  if (el.classList?.contains("sr-only")) return true;
  if (el.getAttribute?.("aria-hidden") === "true" && !el.hasAttribute?.("data-math-source")) {
    return true;
  }
  return false;
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtmlAttr(text: string): string {
  return escapeHtmlText(text).replace(/"/g, "&quot;");
}

function serializeNode(node: Node, outPlain: string[], outHtml: string[]): void {
  if (node.nodeType === 3) {
    // TEXT_NODE
    const value = node.nodeValue ?? "";
    outPlain.push(value);
    outHtml.push(escapeHtmlText(value));
    return;
  }
  if (node.nodeType !== 1 && node.nodeType !== 11) {
    return;
  }
  if (node.nodeType === 11) {
    // DocumentFragment
    for (const child of Array.from(node.childNodes)) {
      serializeNode(child, outPlain, outHtml);
    }
    return;
  }

  const el = node as Element;
  if (isExcludedElement(el)) return;

  // Math node -> restore LaTeX source
  const mathSource = el.getAttribute?.("data-math-source");
  if (mathSource != null) {
    const isDisplay = el.getAttribute?.("data-math-display") === "true";
    const latex = formatMathPlain(mathSource, isDisplay);
    if (isDisplay) {
      outPlain.push(`\n${latex}\n`);
      outHtml.push(`<p>${escapeHtmlText(latex)}</p>`);
    } else {
      outPlain.push(latex);
      outHtml.push(`<code>${escapeHtmlText(latex)}</code>`);
    }
    return;
  }

  const copyMode = el.getAttribute?.("data-markdown-copy");
  const copyText = el.getAttribute?.("data-markdown-copy-text");

  if (copyMode === "code-block") {
    const codeEl = el.querySelector?.("code");
    const lang = codeEl?.getAttribute?.("data-language") ?? el.getAttribute?.("data-language") ?? "";
    const text = copyText ?? codeEl?.textContent ?? el.textContent ?? "";
    const fence = lang ? `\`\`\`${lang}\n${text}\n\`\`\`` : `\`\`\`\n${text}\n\`\`\``;
    outPlain.push(`\n${fence}\n`);
    const langAttr = lang ? ` data-language="${escapeHtmlAttr(lang)}"` : "";
    outHtml.push(`<pre dir="ltr"><code${langAttr}>${escapeHtmlText(text)}</code></pre>`);
    return;
  }

  if (copyMode === "contents") {
    for (const child of Array.from(el.childNodes)) {
      serializeNode(child, outPlain, outHtml);
    }
    return;
  }

  const tag = (el.tagName || "").toUpperCase();

  // Checkbox inside task list
  if (tag === "INPUT" && el.getAttribute?.("type") === "checkbox") {
    const checked = Boolean((el as HTMLInputElement).checked || el.hasAttribute?.("checked"));
    outPlain.push(checked ? "[x] " : "[ ] ");
    outHtml.push(`<input type="checkbox" disabled${checked ? " checked" : ""} />`);
    return;
  }

  // Interactive file link button -> copy readable label text
  if (tag === "BUTTON") {
    const label = copyText ?? el.textContent ?? "";
    outPlain.push(label);
    outHtml.push(escapeHtmlText(label));
    return;
  }

  if (tag === "BR") {
    outPlain.push("\n");
    outHtml.push("<br />");
    return;
  }

  if (tag === "HR") {
    outPlain.push("\n---\n");
    outHtml.push("<hr />");
    return;
  }

  if (tag === "IMG") {
    const alt = el.getAttribute?.("alt") ?? "";
    const src = el.getAttribute?.("src") ?? "";
    if (alt) outPlain.push(alt);
    if (src) {
      outHtml.push(`<img src="${escapeHtmlAttr(src)}" alt="${escapeHtmlAttr(alt)}" />`);
    }
    return;
  }

  const lower = tag.toLowerCase();
  const isBlock =
    tag === "P" ||
    tag === "DIV" ||
    tag === "BLOCKQUOTE" ||
    tag === "LI" ||
    tag === "TR" ||
    /^H[1-6]$/.test(tag) ||
    tag === "UL" ||
    tag === "OL" ||
    tag === "TABLE" ||
    tag === "DETAILS" ||
    tag === "SUMMARY";

  const allowedAttrs = ALLOWED_HTML_ATTRS[tag] ?? [];
  const attrHtml = allowedAttrs
    .map((name) => {
      const val = el.getAttribute?.(name);
      return val != null ? ` ${name}="${escapeHtmlAttr(val)}"` : "";
    })
    .join("");

  const childPlain: string[] = [];
  const childHtml: string[] = [];
  for (const child of Array.from(el.childNodes)) {
    serializeNode(child, childPlain, childHtml);
  }

  const plainBody = childPlain.join("");
  const htmlBody = childHtml.join("");

  if (tag === "TD" || tag === "TH") {
    outPlain.push(plainBody.trim());
    outPlain.push("\t");
  } else if (tag === "TR") {
    outPlain.push(plainBody.replace(/\t$/, ""));
    outPlain.push("\n");
  } else if (tag === "LI") {
    outPlain.push(plainBody);
    if (!plainBody.endsWith("\n")) outPlain.push("\n");
  } else if (isBlock) {
    outPlain.push(plainBody);
    if (plainBody && !plainBody.endsWith("\n")) outPlain.push("\n");
  } else {
    outPlain.push(plainBody);
  }

  if (tag === "DIV" || tag === "SPAN") {
    outHtml.push(htmlBody);
  } else {
    outHtml.push(`<${lower}${attrHtml}>${htmlBody}</${lower}>`);
  }
}

/**
 * Sanitize a cloned DOM fragment or element into Official `xprp`-compatible dual MIME.
 */
export function sanitizeCopiedNode(node: Node): SanitizedClipboardPayload | null {
  const plainParts: string[] = [];
  const htmlParts: string[] = [];
  serializeNode(node, plainParts, htmlParts);
  const plainText = plainParts
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+|\n+$/g, "");
  const htmlText = htmlParts.join("").trim();
  if (!plainText && !htmlText) return null;
  return { plainText, htmlText: htmlText || escapeHtmlText(plainText) };
}

/**
 * Intercept native `copy` event on `.markdown-body` to write sanitized `text/plain` + `text/html`.
 * Returns `true` if handled and `event.preventDefault()` was invoked.
 */
export function handleMarkdownCopyEvent(
  event: { clipboardData?: DataTransfer | null; preventDefault(): void },
  container: HTMLElement | null
): boolean {
  if (!container || !event.clipboardData) return false;
  const selection = container.ownerDocument?.getSelection?.();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return false;
  const range = selection.getRangeAt(0);
  if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) {
    return false;
  }

  // If selection is completely inside an excluded control, do not hijack
  const startEl =
    range.startContainer.nodeType === 1
      ? (range.startContainer as Element)
      : range.startContainer.parentElement;
  if (startEl?.closest?.('[data-markdown-copy="exclude"]')) {
    return false;
  }

  // If selection is inside a single math node, expand range to the whole math wrapper
  const expanded = range.cloneRange();
  const startMath = startEl?.closest?.("[data-math-source]");
  if (startMath && container.contains(startMath)) {
    expanded.setStartBefore(startMath);
  }
  const endEl =
    range.endContainer.nodeType === 1
      ? (range.endContainer as Element)
      : range.endContainer.parentElement;
  const endMath = endEl?.closest?.("[data-math-source]");
  if (endMath && container.contains(endMath)) {
    expanded.setEndAfter(endMath);
  }

  const fragment = expanded.cloneContents();
  const payload = sanitizeCopiedNode(fragment);
  if (!payload) return false;

  event.clipboardData.setData("text/plain", payload.plainText);
  event.clipboardData.setData("text/html", payload.htmlText);
  event.preventDefault();
  return true;
}
