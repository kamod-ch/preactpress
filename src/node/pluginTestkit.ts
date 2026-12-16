import { createLogger } from "vite";
import type { PageView } from "../client/types.js";
import type { ResolvedConfig, UserConfig } from "./siteConfig.js";
import {
  applyPluginsConfig,
  applyPluginsConfigResolved,
  applyPluginsExtendHead,
  applyPluginsExtendRoutes,
  applyPluginsTransformFence,
  applyPluginsTransformMarkdown,
  applyPluginsTransformPageData,
  createPluginContext,
  invokePluginsBuildEnd,
  invokePluginsBuildStart,
  normalizePlugins,
} from "./pluginRuntime.js";
import type {
  BuildResult,
  PluginContext,
  PreactPressPlugin,
  RouteDefinition,
} from "./pluginTypes.js";

export type {
  BuildResult,
  HeadEntry,
  MarkdownTransformContext,
  PageData,
  PluginContext,
  PreactPressPlugin,
  RouteDefinition,
} from "./pluginTypes.js";
export { PluginError } from "./pluginTypes.js";
export {
  PLUGIN_API_VERSION,
  PLUGIN_HOOK_MATRIX,
  assertPluginCompatible,
} from "./pluginLifecycle.js";
export type { PluginHookPhase } from "./pluginLifecycle.js";
export {
  applyPluginsConfig,
  applyPluginsExtendHead,
  applyPluginsExtendRoutes,
  applyPluginsTransformFence,
  applyPluginsTransformMarkdown,
  applyPluginsTransformPageData,
  createPluginContext,
  invokePluginsBuildEnd,
  invokePluginsBuildStart,
  normalizePlugins,
  sortPlugins,
} from "./pluginRuntime.js";

const DEFAULT_SITE: ResolvedConfig["site"] = {
  title: "Plugin test site",
  description: "Test site",
  base: "/",
  lang: "en",
};

export function createTestResolvedConfig(overrides: Partial<ResolvedConfig> = {}): ResolvedConfig {
  const logger = overrides.logger ?? createLogger("warn", { prefix: "[preactpress]" });
  return {
    root: overrides.root ?? "/tmp/preactpress-test",
    srcDir: overrides.srcDir ?? "/tmp/preactpress-test",
    srcExclude: overrides.srcExclude ?? [],
    cleanUrls: overrides.cleanUrls ?? true,
    rewrites: overrides.rewrites ?? {},
    mpa: overrides.mpa ?? false,
    lastUpdatedGit: overrides.lastUpdatedGit ?? false,
    configDir: overrides.configDir ?? "/tmp/preactpress-test/.preactpress",
    outDir: overrides.outDir ?? "/tmp/preactpress-test/dist",
    cacheDir: overrides.cacheDir ?? "/tmp/preactpress-test/.cache",
    theme: overrides.theme ?? "/tmp/preactpress-test/.preactpress/theme/Layout.tsx",
    site: { ...DEFAULT_SITE, ...overrides.site },
    themeConfig: overrides.themeConfig ?? {},
    markdown: overrides.markdown ?? {
      html: false,
      linkify: true,
      typographer: true,
      emoji: false,
      math: false,
    },
    userHead: overrides.userHead ?? [],
    head: overrides.head ?? [],
    pageReady: overrides.pageReady ?? false,
    build: overrides.build ?? { sitemap: true, robots: true, feed: false, incremental: false },
    vite: overrides.vite ?? {},
    logger,
    versions: overrides.versions ?? {
      enabled: false,
      current: "",
      defaultVersionKey: "latest",
      dir: "versions",
      currentDir: "current",
      labels: {
        switcher: "Version",
        current: "Current",
        archived: "Archived",
        archivedBanner: "Archived",
      },
      aliases: {},
      versions: [],
    },
    workspaces: overrides.workspaces ?? {
      enabled: false,
      defaultId: "",
      versionMode: "project",
      labels: { switcher: "Package", version: "Version" },
      workspaces: [],
    },
    plugins: overrides.plugins ?? [],
    apiDocs: overrides.apiDocs ?? false,
    openapi: overrides.openapi ?? false,
    ai: overrides.ai ?? false,
    redirects: overrides.redirects ?? {
      rules: [],
      generateHtmlFallbacks: true,
      generateRedirectsFile: true,
      fromRoutes: new Set<string>(),
    },
    check: overrides.check ?? { failOnWarnings: false, plugins: true },
    ...overrides,
  };
}

export function createTestUserConfig(overrides: Partial<UserConfig> = {}): UserConfig {
  return {
    site: { title: "Plugin test site", description: "Test site" },
    ...overrides,
  };
}

export function createTestPluginContext(
  config?: Partial<ResolvedConfig>,
  overrides?: Partial<PluginContext>,
): PluginContext {
  const resolved = createTestResolvedConfig(config);
  return {
    ...createPluginContext(resolved, overrides),
    ...overrides,
  };
}

export async function runTransformMarkdown(
  plugins: PreactPressPlugin[],
  source: string,
  context: { route: string; file: string; config?: Partial<ResolvedConfig> },
): Promise<string> {
  const config = createTestResolvedConfig({
    plugins: normalizePlugins(plugins),
    ...context.config,
  });
  return applyPluginsTransformMarkdown(config, source, {
    route: context.route,
    file: context.file,
  });
}

export async function runTransformPageData(
  plugins: PreactPressPlugin[],
  page: PageView,
  route: string,
  config?: Partial<ResolvedConfig>,
): Promise<PageView> {
  const resolved = createTestResolvedConfig({ plugins: normalizePlugins(plugins), ...config });
  return applyPluginsTransformPageData(resolved, route, page);
}

export async function runExtendRoutes(
  plugins: PreactPressPlugin[],
  routes: RouteDefinition[],
  config?: Partial<ResolvedConfig>,
): Promise<RouteDefinition[]> {
  const resolved = createTestResolvedConfig({ plugins: normalizePlugins(plugins), ...config });
  return applyPluginsExtendRoutes(resolved, routes);
}

export async function runTransformFence(
  plugins: PreactPressPlugin[],
  lang: string,
  code: string,
  meta: string,
  context: { route: string; file: string; config?: Partial<ResolvedConfig> },
): Promise<string | undefined> {
  const config = createTestResolvedConfig({
    plugins: normalizePlugins(plugins),
    ...context.config,
  });
  return applyPluginsTransformFence(config, lang, code, meta, {
    route: context.route,
    file: context.file,
  });
}

export async function runBuildEnd(
  plugins: PreactPressPlugin[],
  result: BuildResult,
  config?: Partial<ResolvedConfig>,
): Promise<void> {
  const resolved = createTestResolvedConfig({ plugins: normalizePlugins(plugins), ...config });
  await invokePluginsBuildEnd(resolved, result);
}

const CONTRACT_PAGE = {
  kind: "markdown" as const,
  html: "<p>Hi</p>",
  markdown: "Hi",
  title: "Hi",
  description: "",
  meta: {},
  headings: [],
  relativePath: "guide.md",
};

export interface ContractProbe {
  plugin: PreactPressPlugin;
  calls: string[];
  roots: string[];
}

/** Plugin that records every build-time hook. Each hook returns void or the input unchanged. */
export function createContractProbe(name = "contract-probe"): ContractProbe {
  const calls: string[] = [];
  const roots: string[] = [];
  const mark = (hook: string, root?: string) => {
    calls.push(hook);
    if (root) roots.push(root);
  };
  const plugin: PreactPressPlugin = {
    name,
    api: 1,
    config() {
      mark("config");
    },
    configResolved() {
      mark("configResolved");
    },
    extendRoutes(routes) {
      mark("extendRoutes");
      return routes;
    },
    buildStart(context) {
      mark("buildStart", context.root);
    },
    transformMarkdown(source) {
      mark("transformMarkdown");
      return source;
    },
    transformFence() {
      mark("transformFence");
    },
    transformPageData(page) {
      mark("transformPageData");
      return page;
    },
    extendHead() {
      mark("extendHead");
      return [];
    },
    buildEnd() {
      mark("buildEnd");
    },
  };
  return { plugin, calls, roots };
}

/**
 * One production build pipeline for the probe: config through buildEnd.
 * Safe to call again in the same process with another root.
 */
export async function runProductionPluginPipeline(
  plugin: PreactPressPlugin,
  root: string,
): Promise<void> {
  const plugins = normalizePlugins([plugin]);
  await applyPluginsConfig(createTestUserConfig(), plugins, root);
  const config = createTestResolvedConfig({
    root,
    outDir: `${root}/dist`,
    plugins,
  });
  await applyPluginsConfigResolved(config, plugins);
  await applyPluginsExtendRoutes(config, [
    { route: "/guide", file: `${root}/guide.md`, kind: "markdown" },
  ]);
  await invokePluginsBuildStart(config, { command: "build", mode: "production" });
  await applyPluginsTransformMarkdown(config, "# Hi\n", {
    route: "/guide",
    file: `${root}/guide.md`,
  });
  await applyPluginsTransformFence(config, "ts", "export const n = 1;\n", "", {
    route: "/guide",
    file: `${root}/guide.md`,
  });
  await applyPluginsTransformPageData(config, "/guide", CONTRACT_PAGE);
  await applyPluginsExtendHead(config, "/guide", CONTRACT_PAGE, {
    command: "build",
    mode: "production",
  });
  await invokePluginsBuildEnd(
    config,
    {
      routes: ["/guide"],
      pages: [{ route: "/guide", page: CONTRACT_PAGE }],
      outDir: config.outDir,
    },
    { command: "build", mode: "production" },
  );
}

export function assertHookOncePerBuild(calls: string[], builds: number): void {
  const hooks = [
    "config",
    "configResolved",
    "extendRoutes",
    "buildStart",
    "transformMarkdown",
    "transformFence",
    "transformPageData",
    "extendHead",
    "buildEnd",
  ];
  for (const hook of hooks) {
    const seen = calls.filter((name) => name === hook).length;
    if (seen !== builds) {
      throw new Error(`hook ${hook} ran ${seen} times across ${builds} build(s)`);
    }
  }
}
