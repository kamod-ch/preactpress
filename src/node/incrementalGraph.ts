import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { scanAllContentFiles, type ContentFile } from "./content.js";
import type { ResolvedConfig } from "./siteConfig.js";

export const INCREMENTAL_GRAPH_VERSION = 1;

const INCLUDE_RE = /<!--@include:\s*(.+?)-->/g;
const SNIPPET_RE = /^ {0,3}<<<\s+(\S+)/gm;
const STATIC_IMPORT_RE = /(?:import|export)\s+(?:[^'"\n]+?\s+from\s+)?["']([^"']+)["']/g;
const DYNAMIC_IMPORT_RE = /\bimport\s*\(/;

export interface PageSnapshot {
  kind: "markdown" | "mdx";
  title?: string;
  description?: string;
  tags?: string[];
  headings: Array<{ id: string; text: string; level: number }>;
  lastUpdated?: string;
  excerpt: string;
  markdown?: string;
}

export interface IncrementalRouteNode {
  kind: "markdown" | "mdx";
  sourceHash: string;
  dependencies: string[];
  htmlPath: string;
  snapshot?: PageSnapshot;
}

export interface IncrementalGraph {
  version: typeof INCREMENTAL_GRAPH_VERSION;
  globalHash: string;
  assetsHash?: string;
  clientFile?: string;
  routes: Record<string, IncrementalRouteNode>;
}

export interface BuildPhaseTimings {
  viteMs: number;
  markdownMs: number;
  ssrMs: number;
  hashingMs: number;
  writeMs: number;
  exportsMs: number;
}

export interface BuildReport {
  mode: "full" | "partial" | "reuse" | "disabled";
  reason: string;
  cacheHits: number;
  renderedPages: number;
  phases: BuildPhaseTimings;
  peakRssMb: number;
  /** Reuse skips Vite. A partial build can still spend time in Vite, so fewer writes are not a speed claim. */
  skippedVite: boolean;
}

export interface IncrementalPlan {
  mode: "full" | "partial" | "reuse";
  reason: string;
  globalHash: string;
  unchanged: string[];
  dirty: string[];
  graph: IncrementalGraph;
}

export function createBuildReport(mode: BuildReport["mode"], reason: string): BuildReport {
  return {
    mode,
    reason,
    cacheHits: 0,
    renderedPages: 0,
    phases: { viteMs: 0, markdownMs: 0, ssrMs: 0, hashingMs: 0, writeMs: 0, exportsMs: 0 },
    peakRssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    skippedVite: false,
  };
}

export function noteMemory(report: BuildReport): void {
  const rss = Math.round(process.memoryUsage().rss / 1024 / 1024);
  if (rss > report.peakRssMb) report.peakRssMb = rss;
}

export function formatBuildReport(report: BuildReport): string {
  return [
    `incremental ${report.mode}: ${report.reason}`,
    `cache hits ${report.cacheHits}, rendered ${report.renderedPages}`,
    `vite ${report.phases.viteMs}ms, markdown ${report.phases.markdownMs}ms, ssr ${report.phases.ssrMs}ms, hashing ${report.phases.hashingMs}ms, write ${report.phases.writeMs}ms, exports ${report.phases.exportsMs}ms`,
    `peak rss ${report.peakRssMb} MiB`,
    report.skippedVite
      ? "vite was not started"
      : "vite ran; do not treat skipped writes as a faster build",
    "phase times can overlap when pages render together",
  ].join("; ");
}

export async function readIncrementalGraph(
  cacheDir: string,
): Promise<IncrementalGraph | undefined> {
  try {
    const parsed = JSON.parse(await fs.readFile(graphPath(cacheDir), "utf8")) as IncrementalGraph;
    if (parsed.version !== INCREMENTAL_GRAPH_VERSION) return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}

export async function writeIncrementalGraph(
  cacheDir: string,
  graph: IncrementalGraph,
): Promise<void> {
  await fs.mkdir(cacheDir, { recursive: true });
  await fs.writeFile(graphPath(cacheDir), `${JSON.stringify(graph, null, 2)}\n`, "utf8");
}

export async function writeBuildReport(cacheDir: string, report: BuildReport): Promise<void> {
  await fs.mkdir(cacheDir, { recursive: true });
  await fs.writeFile(
    path.join(cacheDir, "build-report.json"),
    `${JSON.stringify(report, null, 2)}\n`,
    "utf8",
  );
}

export async function planIncrementalBuild(
  site: ResolvedConfig,
  previous: IncrementalGraph | undefined,
): Promise<IncrementalPlan> {
  const blocked = blockingPlugin(site);
  const globalHash = hashGlobal(site);
  const files = await scanAllContentFiles(site);
  if (blocked) {
    return {
      mode: "full",
      reason: blocked,
      globalHash,
      unchanged: [],
      dirty: files.map((file) => file.route),
      graph: await buildGraph(site, files, globalHash, previous?.assetsHash),
    };
  }
  const graph = await buildGraph(site, files, globalHash, previous?.assetsHash);
  if (graphHasUnknownDependency(graph)) {
    return {
      mode: "full",
      reason: "an MDX import could not be resolved without executing it",
      globalHash,
      unchanged: [],
      dirty: Object.keys(graph.routes),
      graph,
    };
  }
  if (!previous || previous.globalHash !== globalHash) {
    return {
      mode: "full",
      reason: previous
        ? "layout, navigation, base, or plugin configuration changed"
        : "no previous graph",
      globalHash,
      unchanged: [],
      dirty: Object.keys(graph.routes),
      graph,
    };
  }
  const previousRoutes = new Set(Object.keys(previous.routes));
  const nextRoutes = new Set(Object.keys(graph.routes));
  if (
    previousRoutes.size !== nextRoutes.size ||
    [...nextRoutes].some((route) => !previousRoutes.has(route))
  ) {
    return {
      mode: "partial",
      reason: "a route was added or removed",
      globalHash,
      unchanged: [...nextRoutes].filter(
        (route) => previous.routes[route]?.sourceHash === graph.routes[route]?.sourceHash,
      ),
      dirty: [...nextRoutes].filter(
        (route) => previous.routes[route]?.sourceHash !== graph.routes[route]?.sourceHash,
      ),
      graph,
    };
  }
  const unchanged: string[] = [];
  const dirty: string[] = [];
  for (const [route, node] of Object.entries(graph.routes)) {
    if (previous.routes[route]?.sourceHash === node.sourceHash) unchanged.push(route);
    else dirty.push(route);
  }
  if (dirty.length === 0) {
    if (previous.clientFile) graph.clientFile = previous.clientFile;
    graph.assetsHash = previous.assetsHash;
    const outputsReady = await outputsExist(site.outDir, graph);
    if (outputsReady) {
      return {
        mode: "reuse",
        reason: "dependency graph and outputs match",
        globalHash,
        unchanged,
        dirty,
        graph,
      };
    }
    return {
      mode: "full",
      reason: "graph matched but an output file is missing",
      globalHash,
      unchanged: [],
      dirty: unchanged,
      graph,
    };
  }
  return {
    mode: "partial",
    reason: "one or more pages changed",
    globalHash,
    unchanged,
    dirty,
    graph,
  };
}

export function collectDependencies(
  source: string,
  kind: "markdown" | "mdx",
): { dependencies: string[]; unknown: boolean } {
  const dependencies = new Set<string>();
  if (kind === "mdx" && DYNAMIC_IMPORT_RE.test(source)) return { dependencies: [], unknown: true };
  if (kind === "mdx") {
    for (const match of source.matchAll(STATIC_IMPORT_RE)) {
      const specifier = match[1] ?? "";
      if (!specifier.startsWith(".")) return { dependencies: [], unknown: true };
      dependencies.add(specifier);
    }
  }
  for (const match of source.matchAll(INCLUDE_RE)) dependencies.add(match[1]?.trim() ?? "");
  for (const match of source.matchAll(SNIPPET_RE)) dependencies.add(match[1]?.trim() ?? "");
  dependencies.delete("");
  return { dependencies: [...dependencies].sort(), unknown: false };
}

async function buildGraph(
  site: ResolvedConfig,
  files: ContentFile[],
  globalHash: string,
  assetsHash: string | undefined,
): Promise<IncrementalGraph> {
  const routes: Record<string, IncrementalRouteNode> = {};
  for (const file of files) {
    const source = await fs.readFile(file.file, "utf8");
    const collected = collectDependencies(source, file.kind);
    if (collected.unknown) {
      routes[file.route] = {
        kind: file.kind,
        sourceHash: `unknown:${hashText(source)}`,
        dependencies: [],
        htmlPath: htmlPathFor(file.route, site.cleanUrls),
      };
      continue;
    }
    const dependencyHashes: string[] = [];
    for (const dependency of collected.dependencies) {
      const resolved = path.resolve(
        path.dirname(file.file),
        dependency.split("#")[0] ?? dependency,
      );
      try {
        dependencyHashes.push(hashText(await fs.readFile(resolved, "utf8")));
      } catch {
        dependencyHashes.push(`missing:${dependency}`);
      }
    }
    routes[file.route] = {
      kind: file.kind,
      sourceHash: hashText(JSON.stringify({ source, dependencyHashes })),
      dependencies: collected.dependencies,
      htmlPath: htmlPathFor(file.route, site.cleanUrls),
    };
  }
  return { version: INCREMENTAL_GRAPH_VERSION, globalHash, assetsHash, routes };
}

function blockingPlugin(site: ResolvedConfig): string | undefined {
  if (site.transformHtml) return "transformHtml is not reproducible";
  if (site.transformPageData) return "transformPageData is not reproducible";
  if (site.transformHead) return "transformHead is not reproducible";
  if (site.buildEnd) return "buildEnd is not reproducible";
  for (const plugin of site.plugins) {
    const affects = Boolean(
      plugin.transformMarkdown ||
      plugin.transformPageData ||
      plugin.extendHead ||
      plugin.transformFence ||
      plugin.extendRoutes ||
      plugin.buildEnd ||
      plugin.collectAiCatalog ||
      plugin.renderAiComponent,
    );
    if (affects && plugin.reproducible !== true) return `plugin ${plugin.name} is not reproducible`;
  }
  return undefined;
}

function hashGlobal(site: ResolvedConfig): string {
  return hashText(
    JSON.stringify({
      base: site.site.base,
      url: site.site.url,
      title: site.site.title,
      description: site.site.description,
      lang: site.site.lang,
      theme: site.theme,
      nav: site.themeConfig.nav ?? [],
      sidebar: site.themeConfig.sidebar ?? [],
      markdown: site.markdown,
      plugins: site.plugins.map((plugin) => ({
        name: plugin.name,
        cacheKey: plugin.cacheKey ?? "",
      })),
      schema: "markdown-config",
      incremental: site.build.incremental,
    }),
  );
}

function hashText(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function htmlPathFor(route: string, cleanUrls: boolean): string {
  if (route === "/") return "index.html";
  const trimmed = route.replace(/^\//, "").replace(/\/$/, "");
  return cleanUrls ? `${trimmed}/index.html` : `${trimmed}.html`;
}

async function outputsExist(outDir: string, graph: IncrementalGraph): Promise<boolean> {
  for (const node of Object.values(graph.routes)) {
    try {
      await fs.access(path.join(outDir, node.htmlPath));
    } catch {
      return false;
    }
  }
  if (graph.clientFile) {
    try {
      await fs.access(path.join(outDir, graph.clientFile));
    } catch {
      return false;
    }
  }
  return Object.keys(graph.routes).length > 0;
}

function graphPath(cacheDir: string): string {
  return path.join(cacheDir, "incremental-graph.json");
}

export function pageFromSnapshot(snapshot: PageSnapshot): {
  kind: "markdown";
  title?: string;
  description?: string;
  tags?: string[];
  headings: PageSnapshot["headings"];
  lastUpdated?: string;
  html: string;
  markdown?: string;
  meta: Record<string, unknown>;
} {
  return {
    kind: "markdown",
    title: snapshot.title,
    description: snapshot.description,
    tags: snapshot.tags,
    headings: snapshot.headings,
    lastUpdated: snapshot.lastUpdated,
    html: snapshot.excerpt,
    markdown: snapshot.markdown,
    meta: {},
  };
}

export function snapshotFromPage(page: {
  kind: "markdown" | "mdx";
  title?: string;
  description?: string;
  tags?: string[];
  headings?: PageSnapshot["headings"];
  lastUpdated?: string;
  html?: string;
  markdown?: string;
}): PageSnapshot {
  const html = page.html ?? "";
  return {
    kind: page.kind,
    title: page.title,
    description: page.description,
    tags: page.tags,
    headings: page.headings ?? [],
    lastUpdated: page.lastUpdated,
    excerpt: html
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 240),
    markdown: page.markdown,
  };
}

export function graphHasUnknownDependency(graph: IncrementalGraph): boolean {
  return Object.values(graph.routes).some((node) => node.sourceHash.includes("unknown:"));
}
