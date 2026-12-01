export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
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
}

/**
 * Dual-MIME clipboard write (`text/plain` + `text/html`) matching Official 26.1120 `xprp` / `D2CQ`.
 * Safely falls back to `copyTextToClipboard(plainText)` when `ClipboardItem` or `.write()` is unavailable.
 */
export async function copyRichToClipboard(payload: {
  plainText: string;
  htmlText: string;
}): Promise<boolean> {
  const { plainText, htmlText } = payload;
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === "function" &&
      typeof ClipboardItem !== "undefined" &&
      typeof Blob !== "undefined"
    ) {
      const item = new ClipboardItem({
        "text/plain": new Blob([plainText], { type: "text/plain" }),
        "text/html": new Blob([htmlText], { type: "text/html" }),
      });
      await navigator.clipboard.write([item]);
      return true;
    }
  } catch {
    // Fall back to plain-text write when rich ClipboardItem is denied/unsupported.
  }
  return copyTextToClipboard(plainText);
}
