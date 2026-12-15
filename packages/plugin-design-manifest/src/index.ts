import { readFile } from "node:fs/promises";
import path from "node:path";
import type {
  ComponentExchangeDocument,
  ComponentExchangeEntry,
} from "@preactpress/plugin-component-reference/exchange";
import type { PreactPressPlugin } from "@kamod-ch/preactpress/config";

export const DESIGN_MANIFEST_VERSION = 1 as const;

export class DesignManifestVersionError extends Error {
  readonly version: unknown;
  constructor(version: unknown) {
    super(
      `design manifest: version ${String(version)} is not supported (expected ${DESIGN_MANIFEST_VERSION})`,
    );
    this.name = "DesignManifestVersionError";
    this.version = version;
  }
}

export interface DesignToken {
  /** Original token id. Adapters must not rename it. */
  id: string;
  path: string;
  type?: string;
  value: string;
  source: string;
  mode?: string;
  extensions?: Record<string, string | number | boolean>;
}

export interface DesignA11yHint {
  keyboard?: string;
  aria?: string;
  focus?: string;
  slots?: string;
}

export interface DesignComponentHint {
  id: string;
  variants?: string[];
  slots?: string[];
  states?: string[];
  tokens?: string[];
  /** Copied only from an explicit source field. Names are not treated as evidence. */
  a11y?: DesignA11yHint;
}

export interface DesignManifestDocument {
  version: typeof DESIGN_MANIFEST_VERSION;
  synthetic?: boolean;
  themes: Array<{ id: string; mode: string }>;
  cssNames?: Record<string, string>;
  tokens: DesignToken[];
  components: DesignComponentHint[];
}

export interface ResolvedToken {
  id: string;
  mode?: string;
  value?: string;
  cssVariable?: string;
  chain: string[];
  source?: string;
  cycle: boolean;
  missing: boolean;
}

const EXTENSION_KEY = /^[a-z0-9.-]+$/i;

export function validateExtensions(
  value: unknown,
): Record<string, string | number | boolean> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const kept: Record<string, string | number | boolean> = {};
  for (const [key, item] of Object.entries(value)) {
    if (!EXTENSION_KEY.test(key)) continue;
    if (typeof item === "string" || typeof item === "boolean") kept[key] = item;
    else if (typeof item === "number" && Number.isFinite(item)) kept[key] = item;
  }
  return Object.keys(kept).length ? kept : undefined;
}

function tokenKey(id: string, mode?: string): string {
  return `${mode ?? ""}::${id}`;
}

function lookupToken(
  tokens: readonly DesignToken[],
  id: string,
  mode?: string,
): DesignToken | undefined {
  return (
    tokens.find((token) => token.id === id && token.mode === mode) ??
    tokens.find((token) => token.id === id && token.mode === undefined)
  );
}

/** Resolve `{alias}` values for one mode. Cycles stop and stay marked. */
export function resolveToken(
  tokens: readonly DesignToken[],
  id: string,
  mode?: string,
  cssNames: Record<string, string> = {},
): ResolvedToken {
  const chain: string[] = [];
  const seen = new Set<string>();
  let current = id;
  let source: string | undefined;
  while (chain.length < 12) {
    const key = tokenKey(current, mode);
    if (seen.has(key)) {
      return {
        id,
        mode,
        chain,
        source,
        cssVariable: cssNames[id],
        cycle: true,
        missing: false,
      };
    }
    seen.add(key);
    const token = lookupToken(tokens, current, mode);
    if (!token) {
      return {
        id,
        mode,
        chain,
        source,
        cssVariable: cssNames[id],
        cycle: false,
        missing: true,
      };
    }
    source ??= token.source;
    chain.push(token.id);
    const alias = /^\{([^{}]+)\}$/.exec(token.value.trim());
    if (!alias) {
      return {
        id,
        mode,
        value: token.value,
        cssVariable: cssNames[id],
        chain,
        source,
        cycle: false,
        missing: false,
      };
    }
    current = alias[1]!;
  }
  return { id, mode, chain, source, cssVariable: cssNames[id], cycle: true, missing: false };
}

export function parseDesignManifest(raw: unknown): DesignManifestDocument {
  if (!raw || typeof raw !== "object") throw new DesignManifestVersionError(undefined);
  const record = raw as Partial<DesignManifestDocument>;
  if (record.version !== DESIGN_MANIFEST_VERSION) {
    throw new DesignManifestVersionError(record.version);
  }
  const tokens = (record.tokens ?? []).map((token) => ({
    ...token,
    extensions: validateExtensions(token.extensions),
  }));
  return {
    version: DESIGN_MANIFEST_VERSION,
    synthetic: record.synthetic,
    themes: record.themes ?? [],
    cssNames: record.cssNames ?? {},
    tokens,
    components: record.components ?? [],
  };
}

interface DtcgRecord {
  [key: string]: unknown;
  $type?: unknown;
  $value?: unknown;
  $extensions?: unknown;
}

function isDtcgToken(value: unknown): value is DtcgRecord {
  return Boolean(value && typeof value === "object" && "$value" in value);
}

function flattenDtcg(
  node: unknown,
  pathNames: string[],
  source: string,
  mode: string | undefined,
  tokens: DesignToken[],
): void {
  if (!node || typeof node !== "object" || Array.isArray(node)) return;
  if (isDtcgToken(node)) {
    const extensions = validateExtensions(node.$extensions);
    const value = typeof node.$value === "string" ? node.$value : JSON.stringify(node.$value);
    const token: DesignToken = {
      id: pathNames.join("."),
      path: pathNames.join("."),
      type: typeof node.$type === "string" ? node.$type : undefined,
      value,
      source,
      mode,
    };
    if (extensions) token.extensions = extensions;
    tokens.push(token);
    return;
  }
  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith("$")) continue;
    flattenDtcg(child, [...pathNames, key], source, mode, tokens);
  }
}

/** Convert DTCG documents that match the Kamod token file shape. */
export function fromDtcgTokenFiles(input: {
  components?: unknown;
  cssNames?: Record<string, string>;
  modes?: Array<{ mode: string; semantic: unknown; source: string }>;
  componentSource?: string;
}): DesignManifestDocument {
  const tokens: DesignToken[] = [];
  for (const mode of input.modes ?? []) {
    flattenDtcg(mode.semantic, [], mode.source, mode.mode, tokens);
  }
  flattenDtcg(input.components, [], input.componentSource ?? "components", undefined, tokens);
  return {
    version: DESIGN_MANIFEST_VERSION,
    themes: (input.modes ?? []).map((mode) => ({ id: mode.source, mode: mode.mode })),
    cssNames: input.cssNames ?? {},
    tokens,
    components: [],
  };
}

export interface AppliedDesign {
  entry: ComponentExchangeEntry;
  tokens: ResolvedToken[];
  a11y?: DesignA11yHint;
  a11yStatus: "documented" | "missing";
}

/** Attach design hints by original component id. Token values stay references. */
export function applyDesignManifest(
  document: ComponentExchangeDocument,
  design: DesignManifestDocument,
  mode?: string,
): AppliedDesign[] {
  return document.entries.map((entry) => {
    const hint =
      design.components.find((item) => item.id === entry.identity.exportName) ??
      design.components.find((item) => item.id === entry.identity.qualifiedName);
    if (!hint) {
      return { entry, tokens: [], a11yStatus: "missing" as const };
    }
    const tokens = (hint.tokens ?? []).map((id) =>
      resolveToken(design.tokens, id, mode, design.cssNames),
    );
    const incomplete = [...entry.incomplete];
    if (!hint.a11y) incomplete.push("a11y");
    for (const token of tokens) {
      if (token.missing) incomplete.push(`token:${token.id}`);
      if (token.cycle) incomplete.push(`cycle:${token.id}`);
    }
    return {
      entry: {
        ...entry,
        variants: hint.variants ?? entry.variants,
        slots: hint.slots ?? entry.slots,
        incomplete: [...new Set(incomplete)].sort(),
      },
      tokens,
      a11y: hint.a11y,
      a11yStatus: hint.a11y ? "documented" : "missing",
    };
  });
}

export interface DesignManifestPluginOptions {
  /** Path to a design manifest. Missing files are ignored unless `required` is set. */
  manifest?: string;
  required?: boolean;
}

/** Optional adapter. PreactPress core does not load this plugin. */
export function designManifestPlugin(options: DesignManifestPluginOptions = {}): PreactPressPlugin {
  return {
    name: "preactpress:design-manifest",
    async config(_config, env) {
      if (!options.manifest) return;
      const root = env?.root ?? process.cwd();
      const file = path.resolve(root, options.manifest);
      try {
        const parsed = JSON.parse(await readFile(file, "utf8")) as unknown;
        parseDesignManifest(parsed);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT" && !options.required) return;
        throw error;
      }
    },
  };
}
