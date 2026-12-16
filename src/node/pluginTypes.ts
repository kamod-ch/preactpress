import type { Logger } from "vite";
import type { PageView } from "../client/types.js";
import type { HeadTag, ResolvedConfig, UserConfig } from "./siteConfig.js";
import type { ContentKind } from "./content.js";

/** Additional head tags contributed by plugins. Same tuple shape as {@link HeadTag}. */
export type HeadEntry = HeadTag;

/** Page payload passed to plugin hooks. Matches the internal {@link PageView} shape. */
export type PageData = PageView;

export interface RouteDefinition {
  route: string;
  file: string;
  kind: ContentKind;
}

export interface PluginContext {
  /** Resolved site configuration. Treat as read-only unless documented otherwise. */
  config: ResolvedConfig;
  root: string;
  outDir: string;
  logger: Logger;
  command: "serve" | "build";
  mode: string;
}

export interface MarkdownTransformContext extends PluginContext {
  route: string;
  file: string;
}

/** Context passed to {@link PreactPressPlugin.transformFence}. */
export type FenceTransformContext = MarkdownTransformContext;

/** Client-side enhancement registered by a plugin (resolved from {@link PreactPressPlugin.client}). */
export interface ClientPlugin {
  /** Called after page content updates (initial load, navigation, hydration). */
  enhanceContent?(): void | Promise<void>;
}

export interface BuildResult {
  routes: string[];
  pages: Array<{ route: string; page: PageData }>;
  outDir: string;
}

export interface PreactPressPlugin {
  name: string;
  enforce?: "pre" | "post";
  /**
   * Set when every output of this plugin is determined by the page graph.
   * Incremental builds refuse to reuse pages while an unmarked plugin can change HTML.
   */
  reproducible?: boolean;
  /**
   * Stable options digest. Incremental builds include it in the global hash.
   * Plugin option changes are invisible unless this key or the plugin name changes.
   */
  cacheKey?: string;
  /**
   * Plugin API this package was written for.
   * Omit it, or set `1`, on PreactPress 3.x. Any other number fails config load.
   */
  api?: number;

  config?(
    config: UserConfig,
    env?: { root: string },
  ): UserConfig | void | Promise<UserConfig | void>;

  configResolved?(config: ResolvedConfig): void | Promise<void>;

  buildStart?(context: PluginContext): void | Promise<void>;

  extendRoutes?(
    routes: RouteDefinition[],
    context: PluginContext,
  ): RouteDefinition[] | void | Promise<RouteDefinition[] | void>;

  transformMarkdown?(
    source: string,
    context: MarkdownTransformContext,
  ): string | void | Promise<string | void>;

  /**
   * Render a fenced code block for a language this plugin handles.
   * Return HTML to replace the default Shiki output; return `undefined` to defer.
   */
  transformFence?(
    lang: string,
    code: string,
    meta: string,
    context: FenceTransformContext,
  ): string | void | Promise<string | void>;

  /** Package subpath or absolute path to the client enhancement module. */
  client?: string;

  transformPageData?(
    page: PageData,
    context: PluginContext & { route: string },
  ): PageData | void | Promise<PageData | void>;

  /**
   * Static markdown for an MDX component. Return text to replace the component.
   * Returning nothing falls back to built-in Playground, Mermaid, and ComponentReference text,
   * then to the component's children. The hook must not evaluate JavaScript.
   */
  renderAiComponent?(
    input: import("./mdxToMarkdown.js").AiComponentTextInput,
  ): string | undefined | void | Promise<string | undefined | void>;

  /** Public symbols and components to merge into `api/context.json`. */
  collectAiCatalog?(
    context: PluginContext,
  ):
    | import("./aiCatalog.js").AiCatalogContribution
    | void
    | Promise<import("./aiCatalog.js").AiCatalogContribution | void>;

  extendHead?(
    page: PageData,
    context: PluginContext & { route: string },
  ): HeadEntry[] | void | Promise<HeadEntry[] | void>;

  buildEnd?(result: BuildResult, context: PluginContext): void | Promise<void>;
}

export class PluginError extends Error {
  readonly pluginName: string;

  constructor(pluginName: string, message: string, options?: { cause?: unknown }) {
    super(`preactpress plugin "${pluginName}": ${message}`, options);
    this.name = "PluginError";
    this.pluginName = pluginName;
  }
}
