import type { PreactPressPlugin } from "./pluginTypes.js";
import { PluginError } from "./pluginTypes.js";

/**
 * Plugin API accepted by this 3.x core.
 * Omit `api` or set it to this value. Any other number is rejected.
 */
export const PLUGIN_API_VERSION = 1;

export interface PluginHookPhase {
  hook: string;
  /** `preactpress dev` renders pages through this hook. */
  dev: boolean;
  /** `preactpress build` runs this hook. */
  build: boolean;
  /** `preactpress check` runs this hook. */
  check: boolean;
  returns: "void" | "replacement" | "list";
  note: string;
}

/**
 * Hooks that exist today and where they run.
 * `check` loads config, so `config` and `configResolved` run, then `extendRoutes`.
 * It does not render pages.
 * `extendHead` is invoked from `pageHtml`, which currently always passes `command: "build"`.
 */
export const PLUGIN_HOOK_MATRIX: readonly PluginHookPhase[] = [
  {
    hook: "config",
    dev: true,
    build: true,
    check: true,
    returns: "replacement",
    note: "May return a partial user config. Undefined keeps the previous config.",
  },
  {
    hook: "configResolved",
    dev: true,
    build: true,
    check: true,
    returns: "void",
    note: "Return value is ignored.",
  },
  {
    hook: "extendRoutes",
    dev: true,
    build: true,
    check: true,
    returns: "replacement",
    note: "Undefined keeps the previous route list.",
  },
  {
    hook: "buildStart",
    dev: false,
    build: true,
    check: false,
    returns: "void",
    note: "Production build only.",
  },
  {
    hook: "transformMarkdown",
    dev: true,
    build: true,
    check: false,
    returns: "replacement",
    note: "Undefined keeps the previous markdown source.",
  },
  {
    hook: "transformFence",
    dev: true,
    build: true,
    check: false,
    returns: "replacement",
    note: "Undefined defers to the next plugin or Shiki.",
  },
  {
    hook: "transformPageData",
    dev: true,
    build: true,
    check: false,
    returns: "replacement",
    note: "Runs once per page after markdown hydration.",
  },
  {
    hook: "extendHead",
    dev: true,
    build: true,
    check: false,
    returns: "list",
    note: "pageHtml currently labels the context command as build during dev SSR as well.",
  },
  {
    hook: "renderAiComponent",
    dev: false,
    build: true,
    check: false,
    returns: "replacement",
    note: "Only while AI markdown export walks MDX. Undefined falls through.",
  },
  {
    hook: "collectAiCatalog",
    dev: false,
    build: true,
    check: false,
    returns: "replacement",
    note: "Only when api/context.json is written.",
  },
  {
    hook: "buildEnd",
    dev: false,
    build: true,
    check: false,
    returns: "void",
    note: "Production build only. Legacy config buildEnd is wrapped as a post plugin.",
  },
  {
    hook: "client.enhanceContent",
    dev: true,
    build: true,
    check: false,
    returns: "void",
    note: "Browser only, after hydration and client navigation. SSR receives an empty client plugin list.",
  },
];

export function assertPluginCompatible(plugin: PreactPressPlugin): void {
  if (plugin?.api === undefined || plugin.api === PLUGIN_API_VERSION) return;
  const name =
    typeof plugin.name === "string" && plugin.name.trim() ? plugin.name.trim() : "(unnamed)";
  throw new PluginError(
    name,
    `incompatible plugin API ${String(plugin.api)}. This core accepts API ${PLUGIN_API_VERSION} (PreactPress 3.x). Leave api unset or set api: ${PLUGIN_API_VERSION}. A v4 break is not active; the plugin API guide describes the migration that would precede one.`,
  );
}
