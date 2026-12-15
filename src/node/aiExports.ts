import fs from "node:fs/promises";
import path from "node:path";
import type { PageView } from "../client/types.js";
import type { Logger } from "vite";
import { shouldIgnoreDeadLink } from "../shared/deadLinks.js";
import { flattenNavLeafItems, flattenSidebarItems, type SidebarConfig } from "../shared/sidebar.js";
import { localeFromRoute } from "../shared/locale.js";
import { versionFromRoute } from "../shared/version.js";
import { isDraftPage } from "../shared/pageMeta.js";
import { isSchemeOrProtocolRelative } from "../shared/url.js";
import { absoluteFileUrl, absoluteUrl } from "./html.js";
import { claimManagedOutput } from "./outputManifest.js";
import {
  type DocumentationBlock,
  renderDocumentation,
  splitDocumentationBlocks,
} from "./aiBundles.js";
import type { BuildResult, PluginContext } from "./pluginTypes.js";
import type { NavItem, ResolvedConfig, ResolvedI18n, ResolvedVersions } from "./siteConfig.js";
import {
  componentCatalogMarkdown,
  mergeCatalog,
  publicSymbolRecord,
  type AiCatalogContribution,
  type CatalogComponent,
  type CatalogSymbol,
} from "./aiCatalog.js";
import { assertRelativeDocsPath, createDocsAiJson, writeProjectAiJson } from "./aiJson.js";
import { createPluginContext } from "./pluginRuntime.js";
import { pageMarkdownForCopy, serializablePageForClient } from "../shared/aiMarkdown.js";

export { pageMarkdownForCopy, serializablePageForClient };

export interface AiPageEntry {
  route: string;
  page: PageView;
}

export interface ContextIndexDocument {
  version: 1;
  project: {
    name: string;
    description: string;
    url?: string;
  };
  pages: Array<{
    route: string;
    title?: string;
    description?: string;
    url?: string;
    markdownUrl?: string;
    locale?: string;
    version?: string;
    headings?: Array<{ id: string; text: string; level: number }>;
  }>;
  symbols: Array<Record<string, unknown>>;
  components: Array<Record<string, unknown>>;
  versions: Array<{ value: string; label: string; link?: string; archived?: boolean }>;
  locales: Array<{ key: string; label: string; lang: string; link?: string }>;
  catalog: ReturnType<typeof mergeCatalog>;
}

export function markdownOutPath(route: string): string {
  if (route === "/") return "index.md";
  const trimmed = route.replace(/^\//, "").replace(/\/$/, "");
  return `${trimmed}.md`;
}

export function isRouteExcluded(route: string, exclude: string[]): boolean {
  return shouldIgnoreDeadLink(route, exclude, { from: route, route });
}

export function collectAiPages(
  pages: Array<{ route: string; page: PageView }>,
  exclude: string[],
): AiPageEntry[] {
  return pages.filter(({ route, page }) => {
    if (route === "/404") return false;
    if (isRouteExcluded(route, exclude)) return false;
    if (isDraftPage(page.meta)) return false;
    if (page.meta.tagIndex === true) return false;
    return true;
  });
}

function orderedRoutes(
  entries: AiPageEntry[],
  themeConfig: { nav?: NavItem[]; sidebar?: SidebarConfig },
  _i18n?: ResolvedI18n,
  _versions?: ResolvedVersions,
): string[] {
  const routeSet = new Set(entries.map((entry) => entry.route));
  const preferred: string[] = [];
  const seen = new Set<string>();

  for (const item of flattenNavLeafItems(themeConfig.nav)) {
    if (routeSet.has(item.link) && !seen.has(item.link)) {
      preferred.push(item.link);
      seen.add(item.link);
    }
  }
  for (const item of flattenSidebarItems(themeConfig.sidebar)) {
    if (routeSet.has(item.link) && !seen.has(item.link)) {
      preferred.push(item.link);
      seen.add(item.link);
    }
  }

  const remaining = entries
    .map((entry) => entry.route)
    .filter((route) => !seen.has(route))
    .sort((a, b) => a.localeCompare(b));

  return [...preferred, ...remaining];
}

function sidebarSections(
  themeConfig: { sidebar?: SidebarConfig },
  _i18n?: ResolvedI18n,
  _versions?: ResolvedVersions,
): Array<{ title: string; routes: string[] }> {
  const sidebar = themeConfig.sidebar;
  if (!sidebar) return [];
  const groups = Array.isArray(sidebar) ? sidebar : Object.values(sidebar).flat();
  return groups
    .map((group) => ({
      title: group.text ?? "Documentation",
      routes: group.items.flatMap((item) => {
        const routes: string[] = [];
        if (item.link) routes.push(item.link);
        if (item.items?.length) {
          for (const nested of item.items) {
            if (nested.link) routes.push(nested.link);
          }
        }
        return routes;
      }),
    }))
    .filter((group) => group.routes.length > 0);
}

function apiReferenceRoutes(entries: AiPageEntry[]): string[] {
  return entries
    .filter(({ route, page }) => {
      if (route.includes("/api/") || route.startsWith("/api")) return true;
      const section = page.meta.apiSection;
      return section === "typedoc" || section === "openapi";
    })
    .map((entry) => entry.route);
}

export interface PlannedAiPage {
  route: string;
  page: PageView;
  pageUrl: string;
  markdownPath?: string;
  markdownUrl?: string;
}

function keepsLiteralLink(link: string): boolean {
  return link.startsWith("#") || link.startsWith("?") || isSchemeOrProtocolRelative(link);
}

export function planAiPages(config: ResolvedConfig, entries: AiPageEntry[]): PlannedAiPage[] {
  const pageMarkdown = config.ai !== false && config.ai.pageMarkdown;
  return entries.map(({ route, page }) => {
    const pageUrl = config.site.url ? absoluteUrl(config, route) : route;
    const producesMarkdown =
      pageMarkdown &&
      (page.kind === "markdown" || page.kind === "mdx") &&
      Boolean(page.markdown?.trim());
    const markdownPath = producesMarkdown ? `/${markdownOutPath(route)}` : undefined;
    const markdownUrl =
      markdownPath && config.site.url ? absoluteFileUrl(config, markdownPath) : markdownPath;
    return { route, page, pageUrl, markdownPath, markdownUrl };
  });
}

function yamlScalar(value: string): string {
  if (/[\n#"'`]|^\s|\s$|: /.test(value)) return JSON.stringify(value);
  return value;
}

function exportedMarkdown(page: PageView): string {
  if ((page.kind === "markdown" || page.kind === "mdx") && page.markdown?.trim())
    return page.markdown.trim();
  return page.description?.trim() ?? "";
}

function formatPageMarkdownBlock(config: ResolvedConfig, route: string, page: PageView): string {
  const url = config.site.url ? absoluteUrl(config, route) : route;
  const title = page.title ?? route;
  const description = page.description ?? "";
  const locale = localeFromRoute(route, config.i18n)?.key;
  const version = versionFromRoute(route, config.versions, config.i18n)?.value;
  const metaLines = [
    `source: ${yamlScalar(url)}`,
    `title: ${yamlScalar(title)}`,
    description ? `description: ${yamlScalar(description)}` : undefined,
    locale ? `locale: ${yamlScalar(locale)}` : undefined,
    version ? `version: ${yamlScalar(version)}` : undefined,
  ].filter(Boolean);

  const body = exportedMarkdown(page);
  const heading = title && !body.startsWith("# ") ? `# ${title}\n\n` : "";
  return `---\n${metaLines.join("\n")}\n---\n\n${heading}${body}`.trim();
}

export function generateLlmsTxt(
  config: ResolvedConfig,
  entries: AiPageEntry[],
  bundleNames: string[] = [],
): string {
  const { site, themeConfig, i18n, versions } = config;
  const lines: string[] = [`# ${site.title}`, "", `> ${site.description}`, ""];

  if (site.url) {
    lines.push(`Site: ${site.url}`, "");
  }

  const ordered = orderedRoutes(entries, themeConfig, i18n, versions);
  const entryByRoute = new Map(entries.map((entry) => [entry.route, entry]));
  const sections = sidebarSections(themeConfig, i18n, versions);

  if (sections.length > 0) {
    lines.push("## Documentation areas", "");
    for (const section of sections) {
      lines.push(`### ${section.title}`, "");
      for (const route of section.routes) {
        const entry = entryByRoute.get(route);
        if (!entry) continue;
        appendLlmsPageLink(lines, config, entry.route, entry.page);
      }
      lines.push("");
    }
  } else {
    lines.push("## Documentation", "");
    for (const route of ordered) {
      const entry = entryByRoute.get(route);
      if (!entry) continue;
      appendLlmsPageLink(lines, config, entry.route, entry.page);
    }
    lines.push("");
  }

  const entryPoints = flattenNavLeafItems(themeConfig.nav).slice(0, 8);
  if (entryPoints.length > 0) {
    lines.push("## Entry points", "");
    for (const item of entryPoints) {
      if (!keepsLiteralLink(item.link) && !entryByRoute.has(item.link)) continue;
      const url = keepsLiteralLink(item.link)
        ? item.link
        : site.url
          ? absoluteUrl(config, item.link)
          : item.link;
      lines.push(`- [${item.text}](${url})`);
    }
    lines.push("");
  }

  const apiRoutes = apiReferenceRoutes(entries);
  if (apiRoutes.length > 0) {
    lines.push("## API reference", "");
    for (const route of apiRoutes) {
      const entry = entryByRoute.get(route);
      if (!entry) continue;
      appendLlmsPageLink(lines, config, entry.route, entry.page);
    }
    lines.push("");
  }

  if (bundleNames.length > 0) {
    lines.push("## Full documentation bundles", "");
    for (const name of bundleNames) {
      const url = site.url ? absoluteFileUrl(config, `/${name}`) : `/${name}`;
      lines.push(`- [${name}](${url})`);
    }
    lines.push("");
  } else if (config.ai !== false && config.ai.llmsFullTxt) {
    const url = site.url ? absoluteFileUrl(config, "/llms-full.txt") : "/llms-full.txt";
    lines.push("## Full documentation", "", `- [llms-full.txt](${url})`, "");
  }

  if (config.ai !== false && config.ai.contextIndex) {
    const url = site.url ? absoluteFileUrl(config, "/api/context.json") : "/api/context.json";
    lines.push("## Machine-readable index", "", `- [context.json](${url})`, "");
  }

  if (versions?.enabled && versions.versions.length > 0) {
    lines.push("## Versions", "");
    for (const version of versions.versions.filter((entry) => !entry.isAlias)) {
      const link = version.link ?? version.prefix ?? version.value;
      const url =
        site.url && link.startsWith("/") && !keepsLiteralLink(link)
          ? absoluteUrl(config, link)
          : link;
      lines.push(`- ${version.label} (${version.value}): ${url}`);
    }
    lines.push("");
  }

  if (i18n && i18n.locales.length > 1) {
    lines.push("## Locales", "");
    for (const locale of i18n.locales) {
      const url =
        site.url && locale.link && !keepsLiteralLink(locale.link)
          ? absoluteUrl(config, locale.link)
          : (locale.link ?? locale.key);
      lines.push(`- ${locale.label} (${locale.lang}): ${url}`);
    }
    lines.push("");
  }

  return `${lines.join("\n").trim()}\n`;
}

function appendLlmsPageLink(
  lines: string[],
  config: ResolvedConfig,
  route: string,
  page: PageView,
): void {
  const title = page.title ?? route;
  const description = page.description ?? "";
  const planned = planAiPages(config, [{ route, page }])[0];
  lines.push(`- [${title}](${planned.pageUrl})${description ? `: ${description}` : ""}`);
  if (planned.markdownUrl) lines.push(`  - Markdown: ${planned.markdownUrl}`);
}

export function fullDocumentationBlocks(
  config: ResolvedConfig,
  entries: AiPageEntry[],
): DocumentationBlock[] {
  const ordered = orderedRoutes(entries, config.themeConfig, config.i18n, config.versions);
  const entryByRoute = new Map(entries.map((entry) => [entry.route, entry]));
  const blocks: DocumentationBlock[] = [];
  for (const route of ordered) {
    const entry = entryByRoute.get(route);
    if (!entry) continue;
    blocks.push({
      route,
      text: formatPageMarkdownBlock(config, entry.route, entry.page),
    });
  }
  return blocks;
}

export function generateLlmsFullTxt(config: ResolvedConfig, entries: AiPageEntry[]): string {
  return renderDocumentation(fullDocumentationBlocks(config, entries));
}

export function generateContextIndex(
  config: ResolvedConfig,
  entries: AiPageEntry[],
  contributions: AiCatalogContribution[] = [],
): ContextIndexDocument {
  const symbols: Array<Record<string, unknown>> = [];
  const components: Array<Record<string, unknown>> = [];
  const fromPages: AiCatalogContribution = { symbols: [], components: [] };
  const visible = new Set(entries.map((entry) => entry.route));

  const pages = entries.map(({ route, page }) => {
    const metaSymbols = page.meta.symbols;
    if (Array.isArray(metaSymbols)) {
      for (const symbol of metaSymbols) {
        if (symbol && typeof symbol === "object") {
          const record = publicSymbolRecord(symbol as Record<string, unknown>, route);
          symbols.push(record);
          const name = typeof record.name === "string" ? record.name : undefined;
          if (name) {
            fromPages.symbols?.push({
              id: typeof record.id === "string" ? record.id : `${route}#${name}`,
              name,
              route,
              kind: typeof record.kind === "string" ? record.kind : undefined,
              packageName: typeof record.packageName === "string" ? record.packageName : undefined,
              signature: typeof record.signature === "string" ? record.signature : undefined,
              deprecated: record.deprecated === true,
            });
          }
        }
      }
    }
    const metaComponents = page.meta.components;
    if (Array.isArray(metaComponents)) {
      for (const component of metaComponents) {
        if (component && typeof component === "object") {
          const record = publicSymbolRecord(component as Record<string, unknown>, route);
          components.push(record);
          const name = typeof record.name === "string" ? record.name : undefined;
          if (name) {
            fromPages.components?.push({
              id: typeof record.id === "string" ? record.id : `${route}#${name}`,
              name,
              route,
              packageName: typeof record.packageName === "string" ? record.packageName : undefined,
              importFrom:
                typeof (component as { importFrom?: unknown }).importFrom === "string"
                  ? String((component as { importFrom?: unknown }).importFrom)
                  : undefined,
              props: Array.isArray((component as { props?: unknown }).props)
                ? (component as { props: CatalogComponent["props"] }).props
                : [],
              examples: [],
            });
          }
        }
      }
    }

    const planned = planAiPages(config, [{ route, page }])[0];
    return {
      route,
      title: page.title,
      description: page.description,
      url: config.site.url ? planned.pageUrl : undefined,
      markdownUrl: config.site.url ? planned.markdownUrl : undefined,
      locale: localeFromRoute(route, config.i18n)?.key,
      version: versionFromRoute(route, config.versions, config.i18n)?.value,
      headings: page.headings?.map(({ id, text, level }) => ({ id, text, level })),
    };
  });

  return {
    version: 1,
    project: {
      name: config.site.title,
      description: config.site.description,
      url: config.site.url,
    },
    pages,
    symbols,
    components,
    versions: config.versions.enabled
      ? config.versions.versions
          .filter((entry) => !entry.isAlias)
          .map(({ value, label, link, status }) => ({
            value,
            label,
            link,
            archived: status === "archived",
          }))
      : [],
    locales: config.i18n
      ? config.i18n.locales.map(({ key, label, lang, link }) => ({ key, label, lang, link }))
      : [],
    catalog: mergeCatalog([fromPages, ...contributions], visible),
  };
}

export async function collectPluginCatalog(
  config: ResolvedConfig,
): Promise<AiCatalogContribution[]> {
  const context: PluginContext = {
    ...createPluginContext(config),
    command: "build",
    mode: "production",
  };
  const contributions: AiCatalogContribution[] = [];
  for (const plugin of config.plugins ?? []) {
    if (!plugin.collectAiCatalog) continue;
    const next = await plugin.collectAiCatalog(context);
    if (next) contributions.push(next);
  }
  return contributions;
}

export async function writeAiExports(
  config: ResolvedConfig,
  result: BuildResult,
  logger: Logger,
): Promise<void> {
  const ai = config.ai;
  if (ai === false || !config.site.url) return;

  const entries = collectAiPages(result.pages, ai.exclude);
  const planned = planAiPages(config, entries);
  const bundleNames: string[] = [];

  if (ai.pageMarkdown) {
    for (const page of planned) {
      if (!page.markdownPath) continue;
      const relative = page.markdownPath.replace(/^\//, "");
      const body = `${formatPageMarkdownBlock(config, page.route, page.page)}\n`;
      const outPath = path.join(result.outDir, relative);
      await fs.mkdir(path.dirname(outPath), { recursive: true });
      await fs.writeFile(outPath, body, "utf8");
      claimManagedOutput(config, relative, body, "ai");
    }
    logger.info(
      `wrote ${planned.filter((page) => page.markdownPath).length} page markdown file(s)`,
      {
        timestamp: true,
      },
    );
  }

  if (ai.llmsFullTxt) {
    const blocks = fullDocumentationBlocks(config, entries);
    const { bundles, warning, errors } = splitDocumentationBlocks(blocks, ai.maxBundleBytes);
    if (errors.length > 0) {
      throw new Error(`preactpress: ${errors.map((entry) => entry.message).join(" ")}`);
    }
    if (warning) logger.warn(`preactpress: ${warning}`, { timestamp: true });

    if (bundles.length === 1) {
      await writeManagedExport(config, result.outDir, "llms-full.txt", bundles[0]);
      logger.info("wrote llms-full.txt", { timestamp: true });
    } else {
      for (let index = 0; index < bundles.length; index += 1) {
        const name = `llms-full-${index + 1}.txt`;
        bundleNames.push(name);
        await writeManagedExport(config, result.outDir, name, bundles[index]);
      }
      logger.info(`wrote ${bundles.length} llms-full bundle(s)`, { timestamp: true });
    }
  }

  if (ai.llmsTxt) {
    const llms = generateLlmsTxt(config, entries, bundleNames);
    await writeManagedExport(config, result.outDir, "llms.txt", llms);
    logger.info("wrote llms.txt", { timestamp: true });
  }

  if (ai.contextIndex) {
    const contributions = await collectPluginCatalog(config);
    const index = generateContextIndex(config, entries, contributions);
    const context = `${JSON.stringify(index, null, 2)}\n`;
    const contextPath = path.join(result.outDir, "api", "context.json");
    await fs.mkdir(path.dirname(contextPath), { recursive: true });
    await fs.writeFile(contextPath, context, "utf8");
    claimManagedOutput(config, "api/context.json", context, "ai");
    for (const symbol of index.catalog.symbols)
      await writeCatalogDetail(config, result.outDir, symbol);
    for (const component of index.catalog.components) {
      await writeCatalogDetail(config, result.outDir, component);
      if (component.detailUrl) {
        const markdownPath = component.detailUrl.replace(/\.json$/, ".md");
        const markdown = componentCatalogMarkdown(component);
        await fs.mkdir(path.dirname(path.join(result.outDir, markdownPath)), { recursive: true });
        await fs.writeFile(path.join(result.outDir, markdownPath), markdown, "utf8");
        claimManagedOutput(config, markdownPath, markdown, "ai");
      }
    }
    logger.info("wrote api/context.json", { timestamp: true });
  }

  if (typeof ai.aiJson === "string") {
    try {
      const docs = assertRelativeDocsPath(ai.aiJson || undefined, config.site.base);
      const written = await writeProjectAiJson(
        config.root,
        createDocsAiJson(config.site.title, docs),
      );
      if (written.status === "conflict" || written.status === "invalid") {
        logger.warn(`preactpress: ${written.message}`, { timestamp: true });
      } else if (written.status === "written") {
        logger.info("wrote ai.json", { timestamp: true });
      }
    } catch (error) {
      logger.warn(`preactpress: ${error instanceof Error ? error.message : String(error)}`, {
        timestamp: true,
      });
    }
  }
}

async function writeCatalogDetail(
  config: ResolvedConfig,
  outDir: string,
  item: CatalogSymbol | CatalogComponent,
): Promise<void> {
  if (!item.detailUrl) return;
  const body = `${JSON.stringify(item, null, 2)}\n`;
  const target = path.join(outDir, item.detailUrl);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, body, "utf8");
  claimManagedOutput(config, item.detailUrl, body, "ai");
}

async function writeManagedExport(
  config: ResolvedConfig,
  outDir: string,
  relativePath: string,
  contents: string,
): Promise<void> {
  await fs.writeFile(path.join(outDir, relativePath), contents, "utf8");
  claimManagedOutput(config, relativePath, contents, "ai");
}
