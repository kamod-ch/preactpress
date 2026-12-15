import type { SiteConfig } from "./siteConfig.js";
import type { PageView } from "../client/types.js";
import { readMarkdownFile } from "./markdown.js";
import { localeFromRoute } from "../shared/locale.js";
import { resolvePageTags } from "../shared/tags.js";
import { pageImageFromMeta, pageTypeFromMeta } from "../shared/pageMeta.js";
import type { ContentFile } from "./content.js";
import { applyTransformPageData } from "./hooks.js";
import { mdxSourceToMarkdown, type AiComponentRenderer } from "./mdxToMarkdown.js";
import fs from "node:fs/promises";

export interface PagePipelineContext {
  command: "serve" | "build";
  mode: string;
}

export const BUILD_PAGE_PIPELINE: PagePipelineContext = {
  command: "build",
  mode: "production",
};

export const DEV_PAGE_PIPELINE: PagePipelineContext = {
  command: "serve",
  mode: "development",
};

/** Copy page data so plugin hooks cannot mutate the shared virtual-module object. */
export function clonePageView(page: PageView): PageView {
  const shared = {
    title: page.title,
    description: page.description,
    tags: page.tags ? [...page.tags] : undefined,
    image: page.image,
    pageType: page.pageType,
    meta: { ...page.meta },
    headings: page.headings.map((heading) => ({ ...heading })),
    relativePath: page.relativePath,
    lastUpdated: page.lastUpdated,
  };
  if (page.kind === "markdown") {
    return { ...shared, kind: "markdown", html: page.html, markdown: page.markdown };
  }
  return { ...shared, kind: "mdx", Component: page.Component, markdown: page.markdown };
}

/** Render markdown body when the virtual pages module only carries metadata. */
export async function hydrateRoutePage(
  site: SiteConfig,
  route: string,
  page: PageView,
  file: ContentFile | undefined,
  routes: string[],
  context: PagePipelineContext = BUILD_PAGE_PIPELINE,
): Promise<PageView> {
  if (page.kind === "mdx") {
    if (!file || page.markdown) return page;
    const source = await fs.readFile(file.file, "utf8");
    const markdown = await mdxSourceToMarkdown(source, await pluginAiRenderer(site));
    return { ...page, markdown };
  }
  if (page.kind !== "markdown" || page.html) return page;
  if (!file) return page;

  const rendered = await readMarkdownFile(file.file, {
    ...site.markdown,
    route,
    routes,
    localePrefix: localeFromRoute(route, site.i18n)?.prefix,
    srcDir: site.srcDir,
    site,
    command: context.command,
    mode: context.mode,
  });

  return {
    kind: "markdown",
    meta: page.meta,
    html: rendered.html,
    markdown: rendered.markdown,
    title: rendered.title ?? page.title,
    description: rendered.description ?? page.description,
    tags: resolvePageTags(rendered.meta),
    image: pageImageFromMeta(rendered.meta),
    pageType: pageTypeFromMeta(rendered.meta),
    headings: rendered.headings,
    relativePath: page.relativePath,
    lastUpdated: page.lastUpdated,
  };
}

/**
 * Resolve order for dev and production: copy the page, fill markdown content,
 * then run transformPageData exactly once.
 */
export async function prepareRoutePage(
  site: SiteConfig,
  route: string,
  page: PageView,
  file: ContentFile | undefined,
  routes: string[],
  context: PagePipelineContext,
): Promise<PageView> {
  const hydrated = await hydrateRoutePage(site, route, clonePageView(page), file, routes, context);
  return applyTransformPageData(site, route, hydrated, context);
}

async function pluginAiRenderer(site: SiteConfig): Promise<AiComponentRenderer> {
  return async (input) => {
    for (const plugin of site.plugins ?? []) {
      if (!plugin.renderAiComponent) continue;
      const replacement = await plugin.renderAiComponent(input);
      if (typeof replacement === "string") return replacement;
    }
    return undefined;
  };
}
