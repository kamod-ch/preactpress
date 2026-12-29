export type FooterPart =
  | { type: "text"; value: string }
  | { type: "link"; text: string; href: string };

const FOOTER_LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

function isSafeFooterHref(href: string): boolean {
  if (
    href.startsWith("/") ||
    href.startsWith("#") ||
    href.startsWith("./") ||
    href.startsWith("../")
  ) {
    return true;
  }
  return /^(https?:\/\/|mailto:)/i.test(href);
}

/** Split footer copy into plain text and markdown links such as `[kamod.ch](https://kamod.ch)`. */
export function parseFooterParts(footer: string): FooterPart[] {
  const parts: FooterPart[] = [];
  let lastIndex = 0;

  for (const match of footer.matchAll(FOOTER_LINK)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      parts.push({ type: "text", value: footer.slice(lastIndex, index) });
    }
    const text = match[1] ?? "";
    const href = match[2] ?? "";
    if (text && isSafeFooterHref(href)) {
      parts.push({ type: "link", text, href });
    } else {
      parts.push({ type: "text", value: match[0] });
    }
    lastIndex = index + match[0].length;
  }

  if (lastIndex < footer.length) {
    parts.push({ type: "text", value: footer.slice(lastIndex) });
  }

  return parts;
}
