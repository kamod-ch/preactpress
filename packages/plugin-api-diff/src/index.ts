export interface PropShape {
  name: string;
  type?: string;
  required?: boolean;
  deprecated?: boolean;
  defaultValue?: string;
  description?: string;
}

export interface ExportShape {
  name: string;
  kind: "component" | "function" | "type" | "value";
  props?: PropShape[];
  source?: string;
  description?: string;
  reexportOf?: string;
}

export interface ApiManifest {
  version: string;
  exports: ExportShape[];
}

export interface DiffEntry {
  id: string;
  change: "break" | "needs-review" | "addition" | "docs";
  impact: string;
  before?: string;
  after?: string;
  source?: string;
  migration?: string;
}

export interface ApiDiff {
  entries: DiffEntry[];
}

function propMap(props: PropShape[] | undefined): Map<string, PropShape> {
  return new Map((props ?? []).map((prop) => [prop.name, prop]));
}

function isUnion(type: string | undefined): boolean {
  return Boolean(type?.includes("|"));
}

function compareProps(name: string, before: ExportShape, after: ExportShape): DiffEntry[] {
  const entries: DiffEntry[] = [];
  const previous = propMap(before.props);
  const next = propMap(after.props);
  for (const [propName, prop] of previous) {
    const updated = next.get(propName);
    if (!updated) {
      entries.push({
        id: `${name}.${propName}`,
        change: "break",
        impact: "removed prop",
        before: prop.type,
        source: before.source,
        migration: `Remove \`${propName}\` from call sites.`,
      });
      continue;
    }
    if (!prop.required && updated.required) {
      entries.push({
        id: `${name}.${propName}`,
        change: "break",
        impact: "newly required prop",
        before: "optional",
        after: "required",
        source: after.source,
        migration: `Pass \`${propName}\` explicitly.`,
      });
    }
    if (prop.type !== updated.type) {
      const review =
        isUnion(prop.type) ||
        isUnion(updated.type) ||
        prop.type === undefined ||
        updated.type === undefined;
      entries.push({
        id: `${name}.${propName}`,
        change: review ? "needs-review" : "break",
        impact: review ? "union or type compatibility is undecidable" : "prop type changed",
        before: prop.type,
        after: updated.type,
        source: after.source,
      });
    }
    if (!prop.deprecated && updated.deprecated) {
      entries.push({
        id: `${name}.${propName}`,
        change: "addition",
        impact: "deprecated",
        before: prop.type,
        after: updated.type,
        source: after.source,
      });
    }
    if (prop.defaultValue !== updated.defaultValue) {
      entries.push({
        id: `${name}.${propName}.default`,
        change: "needs-review",
        impact: "default changed",
        before: prop.defaultValue,
        after: updated.defaultValue,
        source: after.source,
      });
    }
    if (prop.description !== updated.description) {
      entries.push({
        id: `${name}.${propName}.docs`,
        change: "docs",
        impact: "description changed",
        before: prop.description,
        after: updated.description,
        source: after.source,
      });
    }
  }
  for (const [propName, prop] of next) {
    if (previous.has(propName)) continue;
    entries.push({
      id: `${name}.${propName}`,
      change: prop.required ? "break" : "addition",
      impact: prop.required ? "new required prop" : "new optional field",
      after: prop.type,
      source: after.source,
    });
  }
  return entries;
}

export function compareManifests(before: ApiManifest, after: ApiManifest): ApiDiff {
  const entries: DiffEntry[] = [];
  const previous = new Map<string, ExportShape[]>();
  const next = new Map<string, ExportShape[]>();
  for (const item of before.exports)
    previous.set(item.name, [...(previous.get(item.name) ?? []), item]);
  for (const item of after.exports) next.set(item.name, [...(next.get(item.name) ?? []), item]);
  for (const [name, items] of previous) {
    if (items.length > 1 || (next.get(name)?.length ?? 0) > 1) {
      if (items.length !== (next.get(name)?.length ?? 0)) {
        entries.push({ id: name, change: "needs-review", impact: "name collision" });
      }
      continue;
    }
    const updated = next.get(name)?.[0];
    const item = items[0];
    if (!item) continue;
    if (!updated) {
      entries.push({
        id: name,
        change: "break",
        impact: "removed export",
        before: item.kind,
        source: item.source,
        migration: `Stop importing \`${name}\`.`,
      });
      continue;
    }
    const sameReexport = item.reexportOf && item.reexportOf === updated.reexportOf;
    if (sameReexport) continue;
    entries.push(...compareProps(name, item, updated));
  }
  for (const [name, items] of next) {
    if (previous.has(name)) continue;
    if (items.length > 1) {
      entries.push({ id: name, change: "needs-review", impact: "name collision" });
      continue;
    }
    entries.push({
      id: name,
      change: "addition",
      impact: "new export",
      after: items[0]?.kind,
      source: items[0]?.source,
    });
  }
  const removed = [...previous.keys()].filter((name) => !next.has(name));
  const added = [...next.keys()].filter((name) => !previous.has(name));
  if (removed.length === 1 && added.length === 1) {
    entries.push({
      id: `${removed[0]}->${added[0]}`,
      change: "needs-review",
      impact: "possible rename",
      before: removed[0],
      after: added[0],
    });
  }
  return { entries };
}

export interface OpenApiManifest {
  paths: Record<string, { parameters?: Array<{ name: string; required?: boolean }> }>;
}

export function compareOpenApi(before: OpenApiManifest, after: OpenApiManifest): ApiDiff {
  const entries: DiffEntry[] = [];
  for (const [operation, value] of Object.entries(before.paths)) {
    const updated = after.paths[operation];
    if (!updated) {
      entries.push({
        id: operation,
        change: "break",
        impact: "removed operation",
        before: operation,
      });
      continue;
    }
    const previous = new Set(
      (value.parameters ?? []).filter((item) => item.required).map((item) => item.name),
    );
    for (const parameter of updated.parameters ?? []) {
      if (parameter.required && !previous.has(parameter.name)) {
        entries.push({
          id: `${operation}#${parameter.name}`,
          change: "break",
          impact: "new required parameter",
          after: parameter.name,
        });
      }
    }
  }
  return { entries };
}

export function confirmedBreaks(diff: ApiDiff): DiffEntry[] {
  return diff.entries.filter((entry) => entry.change === "break");
}

export function failOnBreaking(diff: ApiDiff): number {
  return confirmedBreaks(diff).length > 0 ? 1 : 0;
}

export function diffToMarkdown(diff: ApiDiff): string {
  const lines = [
    "| Change | Impact | Before | After | Source | Migration |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  for (const entry of diff.entries) {
    lines.push(
      `| ${entry.change} | ${entry.impact} | ${entry.before ?? ""} | ${entry.after ?? ""} | ${entry.source ?? ""} | ${entry.migration ?? ""} |`,
    );
  }
  return lines.join("\n");
}

export function attachToChangelog(markdown: string, diff: ApiDiff): string {
  return `${markdown.trim()}\n\n## API diff\n\n${diffToMarkdown(diff)}\n`;
}

export function apiDiffPlugin() {
  return { name: "preactpress:api-diff", cacheKey: "api-diff" };
}
