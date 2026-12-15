import type { PageView } from "../client/types.js";

/** Plain markdown suitable for clipboard export (title + body, no HTML). */
export function pageMarkdownForCopy(page: PageView): string | undefined {
  const body = pageMarkdownBody(page);
  if (!body) return undefined;
  const title = page.title?.trim();
  if (title && !body.startsWith("# ")) {
    return `# ${title}\n\n${body}`;
  }
  return body;
}

function pageMarkdownBody(page: PageView): string | undefined {
  if ((page.kind === "markdown" || page.kind === "mdx") && page.markdown?.trim())
    return page.markdown.trim();
  return undefined;
}

export function serializablePageForClient(page: PageView, includeMarkdown: boolean): unknown {
  if (page.kind === "markdown") {
    if (!includeMarkdown && page.markdown !== undefined) {
      const { markdown: _markdown, ...rest } = page;
      return rest;
    }
    return page;
  }
  const { Component: _Component, markdown, ...rest } = page;
  if (!includeMarkdown) return { ...rest, kind: "mdx" as const };
  return { ...rest, kind: "mdx" as const, markdown };
}
