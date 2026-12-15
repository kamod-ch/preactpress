import path from "node:path";
import type { PreactPressPlugin } from "@kamod-ch/preactpress/config";
import type { ApiGenerationResult } from "./types/index.js";
import {
  generateApiReference,
  type TypedocGenerateOptions,
  writeGeneratedPages,
  writeStructuredManifest,
} from "./extract/generate.js";
import { mergePathSidebar, navItemFromManifest, sidebarFromManifest } from "./render/sidebar.js";

export interface TypedocPluginOptions extends TypedocGenerateOptions {}

type NavItemLike = { link?: string; items?: NavItemLike[] };

function hasNavLink(nav: NavItemLike[] | undefined, link: string): boolean {
  if (!nav) return false;
  for (const item of nav) {
    if (item.link === link) return true;
    if (item.items && hasNavLink(item.items, link)) return true;
  }
  return false;
}

/** Official PreactPress plugin for TypeDoc API reference pages. */
export function typedocPlugin(options: TypedocPluginOptions): PreactPressPlugin {
  if (!options.entries?.length) {
    throw new Error(
      "typedocPlugin(options): `entries` must include at least one TypeScript entry point.",
    );
  }

  let generation: Promise<ApiGenerationResult> | undefined;

  const runGeneration = (root: string, srcDir: string, cacheDir: string, configDir: string) => {
    if (!generation) {
      generation = (async () => {
        const result = await generateApiReference({ root, srcDir, cacheDir }, options);
        await writeGeneratedPages(srcDir, result);
        await writeStructuredManifest(configDir, result.manifest);
        return result;
      })();
    }
    return generation;
  };

  return {
    name: "preactpress:typedoc",
    enforce: "pre",

    async config(config, env) {
      const root = env?.root ?? process.cwd();
      const srcDir = path.resolve(root, config.srcDir ?? ".");
      const cacheDir = path.resolve(root, config.cacheDir ?? "node_modules/.preactpress");
      const configDir = path.resolve(root, ".preactpress");
      const result = await runGeneration(root, srcDir, cacheDir, configDir);
      const sidebar = sidebarFromManifest(result.manifest);
      const navLink = navItemFromManifest(result.manifest);

      return {
        ...config,
        apiDocs: {
          enabled: true,
          tsconfig: options.tsconfig,
          outDir: options.output ?? "reference/api",
        },
        themeConfig: {
          ...config.themeConfig,
          sidebar: mergePathSidebar(
            config.themeConfig?.sidebar,
            result.manifest.baseRoute,
            sidebar,
          ),
          nav: hasNavLink(config.themeConfig?.nav, navLink.link)
            ? config.themeConfig?.nav
            : [...(config.themeConfig?.nav ?? []), navLink],
        },
      };
    },

    async configResolved(config) {
      await runGeneration(config.root, config.srcDir, config.cacheDir, config.configDir);
      config.logger.info(
        `typedoc: generated ${options.entries.length} entry point(s) under ${options.output ?? "reference/api"}`,
        { timestamp: true },
      );
    },

    async collectAiCatalog(context) {
      const result = await runGeneration(
        context.root,
        context.config.srcDir,
        context.config.cacheDir,
        context.config.configDir,
      );
      return {
        symbols: Object.values(result.manifest.symbols)
          .filter((symbol) => !symbol.flags?.isPrivate && !symbol.flags?.isProtected)
          .map((symbol) => ({
            id: `typedoc#${symbol.qualifiedName}`,
            name: symbol.name,
            kind: symbol.kind,
            packageName: "typedoc",
            language: "typescript",
            signature: symbol.signatures?.[0]
              ? `${symbol.signatures[0].name}(${symbol.signatures[0].parameters.map((parameter) => parameter.name).join(", ")})`
              : symbol.name,
            route: symbol.route,
            anchor: symbol.slug,
            deprecated: Boolean(symbol.deprecated),
          })),
      };
    },
  };
}

export { generateApiReference, writeGeneratedPages } from "./extract/generate.js";
export { renderApiDocs } from "./render/markdown.js";
export { mergePathSidebar, navItemFromManifest, sidebarFromManifest } from "./render/sidebar.js";
export { joinRoute, slugifySegment, symbolId } from "./render/slugs.js";
export { relativeHref } from "./render/links.js";
export type {
  ApiManifest,
  ApiSymbol,
  ApiGenerationResult,
  ApiPage,
  ApiTreeNode,
} from "./types/index.js";
export type { SidebarGroup, SidebarItem } from "./render/sidebar-types.js";
