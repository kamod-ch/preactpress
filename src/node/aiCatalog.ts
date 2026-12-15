/** Public catalog attached to context.json. Version 1 of this block, not a replacement for the page index. */
export const AI_CATALOG_VERSION = 1 as const;

const PUBLIC_SYMBOL_KEYS = [
  "id",
  "name",
  "kind",
  "packageName",
  "version",
  "language",
  "workspace",
  "signature",
  "deprecated",
  "route",
  "anchor",
  "detailUrl",
] as const;

export interface CatalogProp {
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
  deprecated?: boolean;
  description?: string;
}

export interface CatalogExample {
  id: string;
  title?: string;
  source: string;
  importFrom?: string;
}

export interface CatalogSymbol {
  id: string;
  name: string;
  kind?: string;
  packageName?: string;
  version?: string;
  language?: string;
  workspace?: string;
  signature?: string;
  deprecated?: boolean;
  route?: string;
  anchor?: string;
  detailUrl?: string;
  private?: boolean;
}

export interface CatalogComponent {
  id: string;
  name: string;
  packageName?: string;
  version?: string;
  language?: string;
  workspace?: string;
  route?: string;
  importFrom?: string;
  props: CatalogProp[];
  examples: CatalogExample[];
  variants?: string[];
  incomplete?: string[];
  detailUrl?: string;
}

export interface CatalogToken {
  id: string;
  componentId?: string;
  mode?: string;
  value?: string;
  cssVariable?: string;
  chain: string[];
  source?: string;
  missing?: boolean;
}

export interface AiCatalog {
  version: typeof AI_CATALOG_VERSION;
  symbols: CatalogSymbol[];
  components: CatalogComponent[];
  tokens: CatalogToken[];
  ambiguousNames: string[];
}

export interface AiCatalogContribution {
  symbols?: CatalogSymbol[];
  components?: CatalogComponent[];
  tokens?: CatalogToken[];
}

const RELATIVE_PATH = /^(?!\/)(?![A-Za-z][A-Za-z0-9+.-]*:)(?!.*(?:^|\/)\.\.(?:\/|$)).+$/;

export function isRelativeCatalogUrl(value: string): boolean {
  return RELATIVE_PATH.test(value);
}

export function catalogDetailPath(id: string): string {
  const slug =
    id
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "item";
  return `api/catalog/${slug}.json`;
}

/** Copy only documented public fields from a legacy meta.symbols entry. */
export function publicSymbolRecord(
  value: Record<string, unknown>,
  route: string,
): Record<string, unknown> {
  const next: Record<string, unknown> = { route };
  for (const key of PUBLIC_SYMBOL_KEYS) {
    if (value[key] !== undefined) next[key] = value[key];
  }
  if (typeof next.name !== "string" && typeof value.name === "string") next.name = value.name;
  return next;
}

export function mergeCatalog(
  contributions: AiCatalogContribution[],
  visibleRoutes: ReadonlySet<string> | undefined,
): AiCatalog {
  const symbols: CatalogSymbol[] = [];
  const components: CatalogComponent[] = [];
  const tokens: CatalogToken[] = [];
  const seenSymbols = new Set<string>();
  const seenComponents = new Set<string>();

  for (const contribution of contributions) {
    for (const symbol of contribution.symbols ?? []) {
      if (symbol.private) continue;
      if (symbol.route && visibleRoutes && !visibleRoutes.has(symbol.route)) continue;
      if (seenSymbols.has(symbol.id)) continue;
      seenSymbols.add(symbol.id);
      const detailUrl = symbol.detailUrl ?? catalogDetailPath(symbol.id);
      symbols.push({
        ...symbol,
        detailUrl: isRelativeCatalogUrl(detailUrl) ? detailUrl : undefined,
      });
    }
    for (const component of contribution.components ?? []) {
      if (component.route && visibleRoutes && !visibleRoutes.has(component.route)) continue;
      if (seenComponents.has(component.id)) continue;
      seenComponents.add(component.id);
      const detailUrl = component.detailUrl ?? catalogDetailPath(component.id);
      components.push({
        ...component,
        props: [...component.props].sort((a, b) => a.name.localeCompare(b.name)),
        examples: [...component.examples].sort((a, b) => a.id.localeCompare(b.id)),
        detailUrl: isRelativeCatalogUrl(detailUrl) ? detailUrl : undefined,
      });
    }
    tokens.push(...(contribution.tokens ?? []));
  }

  symbols.sort((a, b) => a.id.localeCompare(b.id));
  components.sort((a, b) => a.id.localeCompare(b.id));
  tokens.sort((a, b) =>
    `${a.componentId ?? ""}:${a.id}:${a.mode ?? ""}`.localeCompare(
      `${b.componentId ?? ""}:${b.id}:${b.mode ?? ""}`,
    ),
  );

  const names = new Map<string, Set<string>>();
  for (const item of [...symbols, ...components]) {
    const packages = names.get(item.name) ?? new Set<string>();
    packages.add(item.packageName ?? item.id);
    names.set(item.name, packages);
  }
  const ambiguousNames = [...names.entries()]
    .filter(([, packages]) => packages.size > 1)
    .map(([name]) => name)
    .sort((a, b) => a.localeCompare(b));

  return { version: AI_CATALOG_VERSION, symbols, components, tokens, ambiguousNames };
}

/** Markdown used by the detail file and by tests that a prop edit reaches every export. */
export function componentCatalogMarkdown(component: CatalogComponent): string {
  const lines = [`# ${component.name}`, ""];
  if (component.importFrom) lines.push(`Import: \`${component.importFrom}\``, "");
  if (component.props.length === 0) lines.push("No public props are documented.", "");
  else {
    lines.push("| Prop | Type | Required | Default |", "| --- | --- | --- | --- |");
    for (const prop of component.props) {
      lines.push(
        `| ${prop.name} | ${prop.type ?? ""} | ${prop.required ? "yes" : "no"} | ${prop.defaultValue ?? ""} |`,
      );
    }
    lines.push("");
  }
  if (component.examples.length === 0) lines.push("No verified example is available.", "");
  for (const example of component.examples) {
    lines.push(
      `## ${example.title ?? example.id}`,
      "",
      "```tsx",
      example.source.replace(/\n$/, ""),
      "```",
      "",
    );
  }
  return `${lines.join("\n").trim()}\n`;
}
