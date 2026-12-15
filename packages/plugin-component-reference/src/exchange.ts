import type { ApiManifest } from "@preactpress/plugin-typedoc/types";
import { componentsFromApiManifest } from "./extract/from-api-manifest.js";
import type {
  ComponentEntry,
  ComponentManifest,
  ComponentProp,
  ComponentSourceLink,
} from "./types/index.js";

/** Version of the shared component exchange document. */
export const COMPONENT_EXCHANGE_VERSION = 1 as const;

export interface ComponentIdentity {
  packageName: string;
  exportName: string;
  qualifiedName: string;
}

export interface ExchangeSource {
  file: string;
  line: number;
  url?: string;
}

export interface TypeConflict {
  extracted: string;
  override: string;
}

export interface ExchangeProp {
  name: string;
  type: string;
  required: boolean;
  defaultValue?: string;
  description?: string;
  deprecated?: string;
  inheritedFrom?: string;
  source?: ExchangeSource;
  /** Reasons this prop could not be described completely. */
  incomplete?: string[];
  /** Present when a documented override disagrees with the extracted type. */
  typeConflict?: TypeConflict;
}

export interface ExchangeExample {
  id: string;
  code: string;
}

export interface ComponentExchangeEntry {
  id: string;
  identity: ComponentIdentity;
  description?: string;
  props: ExchangeProp[];
  examples: ExchangeExample[];
  source?: ExchangeSource;
  /** Ids of related components. The related entries are not copied. */
  compounds: string[];
  incomplete: string[];
  variants: string[];
  slots: string[];
}

/** Deterministic component metadata shared by reference, design, and explorer tools. */
export interface ComponentExchangeDocument {
  version: typeof COMPONENT_EXCHANGE_VERSION;
  entries: ComponentExchangeEntry[];
}

export interface PropOverride {
  name: string;
  type?: string;
  description?: string;
  defaultValue?: string;
  deprecated?: string;
  required?: boolean;
}

export function exchangeEntryId(identity: ComponentIdentity): string {
  return `${identity.packageName}#${identity.qualifiedName}`;
}

/** Drop absolute machine paths. A `src/` segment is kept when it exists. */
export function relativizeSource(
  source: ComponentSourceLink | ExchangeSource | undefined,
  root?: string,
): ExchangeSource | undefined {
  if (!source) return undefined;
  let file = source.file.replaceAll("\\", "/");
  if (root) {
    const prefix = `${root.replaceAll("\\", "/").replace(/\/$/, "")}/`;
    if (file.startsWith(prefix)) file = file.slice(prefix.length);
  }
  if (file.startsWith("/") || /^[A-Za-z]:\//.test(file)) {
    const src = file.lastIndexOf("/src/");
    file = src >= 0 ? file.slice(src + 1) : file.slice(file.lastIndexOf("/") + 1);
  }
  const next: ExchangeSource = { file, line: source.line };
  if (source.url && !source.url.startsWith("file:")) next.url = source.url;
  return next;
}

function unresolvedReason(type: string): string | undefined {
  if (!type || type === "unknown" || type === "any") return "unresolved-type";
  if (/^T\d*$/.test(type)) return "unresolved-generic";
  return undefined;
}

function propFromExtracted(prop: ComponentProp): ExchangeProp {
  const next: ExchangeProp = {
    name: prop.name,
    type: prop.type,
    required: prop.required,
  };
  if (prop.defaultValue !== undefined) next.defaultValue = prop.defaultValue;
  if (prop.description) next.description = prop.description;
  if (prop.deprecated) next.deprecated = prop.deprecated;
  if (prop.inheritedFrom) next.inheritedFrom = prop.inheritedFrom;
  const reason = unresolvedReason(prop.type);
  if (reason) next.incomplete = [reason];
  return next;
}

export function exchangeFromComponentEntry(
  entry: ComponentEntry,
  identity: ComponentIdentity,
  root?: string,
): ComponentExchangeEntry {
  const props = entry.props.map((prop) => propFromExtracted(prop));
  const incomplete = [
    ...new Set(
      props.flatMap((prop) => (prop.incomplete ?? []).map((reason) => `${prop.name}:${reason}`)),
    ),
  ].sort();
  return {
    id: exchangeEntryId(identity),
    identity,
    description: entry.description,
    props,
    examples: (entry.examples ?? []).map((code, index) => ({ id: `example-${index + 1}`, code })),
    source: relativizeSource(entry.source, root),
    compounds: (entry.subcomponents ?? []).map((name) => `${identity.packageName}#${name}`).sort(),
    incomplete,
    variants: [],
    slots: props.filter((prop) => prop.name === "children").map((prop) => prop.name),
  };
}

export function exchangeFromComponentManifest(
  manifest: ComponentManifest,
  packageName: string,
  root?: string,
): ComponentExchangeDocument {
  return {
    version: COMPONENT_EXCHANGE_VERSION,
    entries: Object.values(manifest.components).map((entry) =>
      exchangeFromComponentEntry(
        entry,
        {
          packageName,
          exportName: entry.exportName,
          qualifiedName: entry.exportName,
        },
        root,
      ),
    ),
  };
}

/** Adapt a TypeDoc API manifest without copying its symbol table. */
export function exchangeFromApiManifest(
  manifest: ApiManifest,
  packageName: string,
): ComponentExchangeDocument {
  const components = componentsFromApiManifest(manifest);
  const document = exchangeFromComponentManifest(
    {
      version: 1,
      generatedAt: manifest.generatedAt,
      sourceHash: manifest.sourceHash,
      components,
    },
    packageName,
  );
  return {
    ...document,
    entries: document.entries.map((entry) => {
      const symbol = Object.values(manifest.symbols).find(
        (item) => item.name === entry.identity.exportName && item.kind !== "interface",
      );
      if (!symbol?.qualifiedName || symbol.qualifiedName === entry.identity.qualifiedName) {
        return entry;
      }
      const identity = { ...entry.identity, qualifiedName: symbol.qualifiedName };
      return { ...entry, identity, id: exchangeEntryId(identity) };
    }),
  };
}

/** Documented overrides win. A different type stays visible as `typeConflict`. */
export function applyPropOverrides(
  entry: ComponentExchangeEntry,
  overrides: readonly PropOverride[],
): ComponentExchangeEntry {
  const props = entry.props.map((prop) => {
    const override = overrides.find((item) => item.name === prop.name);
    if (!override) return prop;
    const next: ExchangeProp = { ...prop };
    if (override.type && override.type !== prop.type) {
      next.typeConflict = { extracted: prop.type, override: override.type };
      next.type = override.type;
    }
    if (override.description) next.description = override.description;
    if (override.defaultValue !== undefined) next.defaultValue = override.defaultValue;
    if (override.deprecated) next.deprecated = override.deprecated;
    if (override.required !== undefined) next.required = override.required;
    return next;
  });
  return { ...entry, props };
}

export function mergeExchangeDocuments(
  documents: readonly ComponentExchangeDocument[],
): ComponentExchangeDocument {
  const byId = new Map<string, ComponentExchangeEntry>();
  for (const document of documents) {
    if (document.version !== COMPONENT_EXCHANGE_VERSION) {
      throw new Error(
        `component exchange: version ${String(document.version)} is not supported (expected ${COMPONENT_EXCHANGE_VERSION})`,
      );
    }
    for (const entry of document.entries) {
      const existing = byId.get(entry.id);
      byId.set(entry.id, existing ? mergeEntry(existing, entry) : entry);
    }
  }
  return { version: COMPONENT_EXCHANGE_VERSION, entries: [...byId.values()] };
}

function mergeEntry(
  base: ComponentExchangeEntry,
  extra: ComponentExchangeEntry,
): ComponentExchangeEntry {
  const overrides: PropOverride[] = extra.props.map((prop) => ({
    name: prop.name,
    type: prop.type,
    description: prop.description,
    defaultValue: prop.defaultValue,
    deprecated: prop.deprecated,
    required: prop.required,
  }));
  const merged = applyPropOverrides(base, overrides);
  const known = new Set(merged.props.map((prop) => prop.name));
  return {
    ...merged,
    description: extra.description ?? merged.description,
    examples: extra.examples.length ? extra.examples : merged.examples,
    props: [...merged.props, ...extra.props.filter((prop) => !known.has(prop.name))],
    compounds: [...new Set([...merged.compounds, ...extra.compounds])].sort(),
    incomplete: [...new Set([...merged.incomplete, ...extra.incomplete])].sort(),
    variants: extra.variants.length ? extra.variants : merged.variants,
    slots: [...new Set([...merged.slots, ...extra.slots])].sort(),
  };
}

function orderedProp(prop: ExchangeProp): ExchangeProp {
  const next: ExchangeProp = { name: prop.name, type: prop.type, required: prop.required };
  if (prop.defaultValue !== undefined) next.defaultValue = prop.defaultValue;
  if (prop.description) next.description = prop.description;
  if (prop.deprecated) next.deprecated = prop.deprecated;
  if (prop.inheritedFrom) next.inheritedFrom = prop.inheritedFrom;
  if (prop.source) next.source = prop.source;
  if (prop.incomplete?.length) next.incomplete = [...prop.incomplete].sort();
  if (prop.typeConflict) next.typeConflict = prop.typeConflict;
  return next;
}

function orderedEntry(entry: ComponentExchangeEntry, root?: string): ComponentExchangeEntry {
  return {
    id: entry.id,
    identity: {
      packageName: entry.identity.packageName,
      exportName: entry.identity.exportName,
      qualifiedName: entry.identity.qualifiedName,
    },
    description: entry.description,
    props: [...entry.props].sort((a, b) => a.name.localeCompare(b.name)).map(orderedProp),
    examples: [...entry.examples].sort((a, b) => a.id.localeCompare(b.id)),
    source: relativizeSource(entry.source, root),
    compounds: [...entry.compounds].sort(),
    incomplete: [...entry.incomplete].sort(),
    variants: [...entry.variants].sort(),
    slots: [...entry.slots].sort(),
  };
}

/** Stable JSON without timestamps or absolute machine paths. */
export function serializeExchange(document: ComponentExchangeDocument, root?: string): string {
  const entries = document.entries
    .map((entry) => orderedEntry(entry, root))
    .sort((a, b) => a.id.localeCompare(b.id));
  return JSON.stringify({ version: COMPONENT_EXCHANGE_VERSION, entries });
}
