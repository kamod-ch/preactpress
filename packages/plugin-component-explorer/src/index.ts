import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PreactPressPlugin, UserConfig } from "@kamod-ch/preactpress/config";
import type { ComponentExchangeDocument } from "@preactpress/plugin-component-reference/exchange";
import {
  applyDesignManifest,
  parseDesignManifest,
  type DesignManifestDocument,
} from "@preactpress/plugin-design-manifest";
import { renderExplorerHtml } from "./render.js";
import { planComponentPages, writeComponentPages } from "./routes.js";
import type { ExplorerDemo } from "./state.js";

export interface ComponentExplorerOptions {
  packageName?: string;
  libraryVersion?: string;
  demos?: ExplorerDemo[];
  exchange?: ComponentExchangeDocument;
  /** JSON exchange document. Used when the object is not passed directly. */
  exchangeFile?: string;
  designManifest?: string;
  /** Set false to keep hand-written pages only. Defaults to true when an exchange or demos exist. */
  generateRoutes?: boolean;
}

const EXPLORER_RE = /<ComponentExplorer\b([^>]*)\/>/g;

function parseAttributes(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const match of source.matchAll(/(\w+)=("([^"]*)"|'([^']*)')/g)) {
    attrs[match[1]!] = match[3] ?? match[4] ?? "";
  }
  return attrs;
}

function sidebar(
  config: UserConfig,
  labels: Array<{ text: string; link: string }>,
): UserConfig["themeConfig"] {
  const themeConfig = { ...config.themeConfig };
  const group = {
    text: "Components",
    items: [{ text: "Overview", link: "/components" }, ...labels],
  };
  const current = themeConfig.sidebar;
  if (current === undefined) return { ...themeConfig, sidebar: [group] };
  if (!Array.isArray(current) || current.some((item) => item.text === "Components"))
    return themeConfig;
  return { ...themeConfig, sidebar: [...current, group] };
}

/** Optional component explorer. Core docs build without this package. */
export function componentExplorerPlugin(options: ComponentExplorerOptions = {}): PreactPressPlugin {
  const demos = new Map((options.demos ?? []).map((demo) => [demo.id, demo]));
  const packageName = options.packageName ?? "local";
  let design: DesignManifestDocument | undefined;
  let exchange = options.exchange;

  return {
    name: "preactpress:component-explorer",
    client: "@preactpress/plugin-component-explorer/client",
    async config(config, env) {
      if (options.exchangeFile) {
        const exchangePath = path.resolve(env?.root ?? process.cwd(), options.exchangeFile);
        exchange = JSON.parse(await readFile(exchangePath, "utf8")) as ComponentExchangeDocument;
        if (exchange.version !== 1) {
          throw new Error(
            `component explorer: exchange version ${String(exchange.version)} is not supported`,
          );
        }
      }
      if (options.designManifest) {
        const file = path.resolve(env?.root ?? process.cwd(), options.designManifest);
        try {
          design = parseDesignManifest(JSON.parse(await readFile(file, "utf8")) as unknown);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        }
      }
      const labels = [...(exchange?.entries ?? [])]
        .map((entry) => ({
          text: entry.identity.exportName,
          link: `/components/${entry.identity.exportName.toLowerCase()}`,
        }))
        .filter((item, index, all) => all.findIndex((other) => other.link === item.link) === index);
      return {
        markdown: { ...config.markdown, html: true },
        themeConfig:
          options.generateRoutes === false ? config.themeConfig : sidebar(config, labels),
      };
    },
    async extendRoutes(routes, context) {
      if (options.generateRoutes === false || !exchange) return routes;
      const directory = path.join(context.root, ".preactpress", "generated", "components");
      const planned = planComponentPages(
        exchange,
        routes.map((route) => route.route),
        directory,
        options.libraryVersion,
      );
      await writeComponentPages(planned.pages);
      return [
        ...routes,
        ...planned.pages
          .filter((page) => !page.collision)
          .map((page) => ({ route: page.route, file: page.file, kind: "markdown" as const })),
      ];
    },
    transformMarkdown(source) {
      if (!source.includes("<ComponentExplorer")) return undefined;
      const usedIds = new Set<string>();
      return source.replace(EXPLORER_RE, (_match, attrSource: string) => {
        const attrs = parseAttributes(attrSource);
        const id = attrs.component ?? attrs.id ?? "";
        if (demos.size === 0) {
          return renderExplorerHtml({ error: "unregistered", requestedId: id });
        }
        const demo = demos.get(id);
        if (!demo) return renderExplorerHtml({ error: "unknown", requestedId: id });
        const entry = exchange?.entries.find(
          (item) => item.identity.exportName === demo.exportName || item.id === id,
        );
        const themeModes = [...new Set(design?.themes.map((theme) => theme.mode) ?? [])];
        const appliedModes: ReturnType<typeof applyDesignManifest> = [];
        if (design) {
          const manifest = design;
          const exchangeDocument = {
            version: 1 as const,
            entries: [
              entry ?? {
                id: `${packageName}#${demo.exportName}`,
                identity: {
                  packageName,
                  exportName: demo.exportName,
                  qualifiedName: demo.exportName,
                },
                props: [],
                examples: [],
                compounds: [],
                incomplete: [],
                variants: [],
                slots: [],
              },
            ],
          };
          for (const mode of themeModes.length > 0 ? themeModes : ["light"]) {
            const appliedMode = applyDesignManifest(exchangeDocument, manifest, mode)[0];
            if (appliedMode) appliedModes.push(appliedMode);
          }
        }
        const applied = appliedModes[0];
        return renderExplorerHtml({
          demo,
          entry: applied?.entry ?? entry,
          tokens: appliedModes.flatMap((item) => item?.tokens ?? []),
          themes: themeModes,
          states: design?.components.find((item) => item.id === demo.exportName)?.states,
          a11yStatus: applied?.a11yStatus,
          a11y: applied?.a11y ?? demo.a11y,
          usedIds,
        });
      });
    },

    collectAiCatalog() {
      if (!exchange) return undefined;
      return {
        components: exchange.entries.map((entry) => ({
          id: entry.id,
          name: entry.identity.exportName,
          packageName: entry.identity.packageName,
          language: "typescript",
          route: `/components/${entry.identity.exportName.toLowerCase()}`,
          props: entry.props.map((prop) => ({
            name: prop.name,
            type: prop.type,
            required: prop.required,
            defaultValue: prop.defaultValue,
            description: prop.description,
            deprecated: Boolean(prop.deprecated),
          })),
          examples: entry.examples.map((example) => ({
            id: example.id,
            source: example.code,
          })),
          variants: entry.variants,
          incomplete: entry.incomplete,
        })),
        tokens: (design?.tokens ?? []).map((token) => ({
          id: token.id,
          mode: token.mode,
          value: token.value,
          cssVariable: design?.cssNames?.[token.id],
          chain: token.path ? [token.path] : [],
          source: token.source,
        })),
      };
    },
  };
}

export { buildExplorerTsx, initialControlState } from "./state.js";
export { describeContrast } from "./contrast.js";
export { planComponentPages, componentSearchRecords } from "./routes.js";
export { renderExplorerHtml } from "./render.js";
export type { ExplorerDemo, ExplorerControl } from "./state.js";
