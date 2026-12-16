const ALLOWED_TAGS = new Set([
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "BR",
  "P",
  "DIV",
  "UL",
  "OL",
  "LI",
  "SPAN",
]);

const ALLOWED_ALIGN = new Set(["left", "center", "right", "justify"]);

export function hasRichHtml(value?: string): boolean {
  if (!value) return false;
  return /<(b|strong|i|em|u|br|p|div|ul|ol|li|span)(\s|>)/i.test(value);
}

/**
 * Strips unsafe tags/attributes while keeping basic Word-like formatting
 * (bold, italic, underline, lists, and text alignment).
 */
export function sanitizeRichHtml(rawHtml: string): string {
  if (typeof window === "undefined") {
    return rawHtml.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  }

  const doc = new DOMParser().parseFromString(rawHtml, "text/html");

  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return "";

    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    const childrenHtml = Array.from(el.childNodes).map(walk).join("");

    if (!ALLOWED_TAGS.has(tag)) {
      return childrenHtml;
    }

    if (tag === "BR") return "<br />";

    const lowerTag = tag.toLowerCase();
    const align = el.style?.textAlign?.toLowerCase();
    const styleAttr =
      align && ALLOWED_ALIGN.has(align) ? ` style="text-align:${align}"` : "";

    return `<${lowerTag}${styleAttr}>${childrenHtml}</${lowerTag}>`;
  };

  return Array.from(doc.body.childNodes).map(walk).join("");
}

export function stripHtmlToText(value?: string): string {
  if (!value) return "";
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}
