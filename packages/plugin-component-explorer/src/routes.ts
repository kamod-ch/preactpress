import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type {
  ComponentExchangeDocument,
  ComponentExchangeEntry,
} from "@preactpress/plugin-component-reference/exchange";

export interface ComponentSearchRecord {
  route: string;
  version?: string;
  title: string;
  tags: string[];
  sections: Array<{ id: string; text: string; context?: string }>;
}

export interface PlannedComponentPage {
  route: string;
  file: string;
  markdown: string;
  collision: boolean;
  record?: ComponentSearchRecord;
}

function slug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "component"
  );
}

function headingId(name: string, used: Set<string>): string {
  const base = `prop-${slug(name)}`;
  let id = base;
  let count = 2;
  while (used.has(id)) {
    id = `${base}-${count}`;
    count += 1;
  }
  used.add(id);
  return id;
}

export function componentSearchRecords(
  document: ComponentExchangeDocument,
  routes: ReadonlyMap<string, string>,
  version?: string,
): ComponentSearchRecord[] {
  return document.entries.flatMap((entry) => {
    const route = routes.get(entry.id);
    if (!route) return [];
    const used = new Set<string>();
    const tags = new Set<string>([entry.identity.exportName, "component"]);
    const sections: ComponentSearchRecord["sections"] = [];
    for (const prop of entry.props) {
      const tag = `${entry.identity.exportName}.${prop.name}`;
      tags.add(tag);
      const id = headingId(prop.name, used);
      sections.push({ id, text: tag, context: entry.identity.exportName });
    }
    for (const slot of entry.slots) {
      tags.add(`slot:${slot}`);
      if (!entry.props.some((prop) => prop.name === slot)) {
        const id = headingId(slot, used);
        sections.push({
          id,
          text: `${entry.identity.exportName}.${slot}`,
          context: entry.identity.exportName,
        });
      }
    }
    for (const variant of entry.variants) tags.add(`variant:${variant}`);
    return [
      {
        route,
        version,
        title: entry.identity.exportName,
        tags: [...tags].sort(),
        sections,
      },
    ];
  });
}

function pageMarkdown(entry: ComponentExchangeEntry, version?: string): string {
  const used = new Set<string>();
  const headings = [
    ...entry.props.map((prop) => {
      const id = headingId(prop.name, used);
      return `## ${entry.identity.exportName}.${prop.name} {#${id}}\n\n${prop.description ?? prop.type}`;
    }),
    ...entry.slots
      .filter((slot) => !entry.props.some((prop) => prop.name === slot))
      .map((slot) => {
        const id = headingId(slot, used);
        return `## ${entry.identity.exportName}.${slot} {#${id}}\n\nSlot ${slot}.`;
      }),
  ];
  const versionLine = version ? `version: ${JSON.stringify(version)}\n` : "";
  return `---\ntitle: ${entry.identity.exportName}\ndescription: ${entry.identity.exportName} component\n${versionLine}---\n\n# ${entry.identity.exportName}\n\n<ComponentExplorer component="${entry.identity.exportName}" />\n\n${headings.join("\n\n")}\n`;
}

/** Existing routes win. Later duplicates of the same slug get a package suffix. */
export function planComponentPages(
  document: ComponentExchangeDocument,
  existingRoutes: readonly string[],
  directory: string,
  version?: string,
): { pages: PlannedComponentPage[]; collisions: string[] } {
  const existing = new Set(existingRoutes);
  const used = new Set<string>();
  const collisions: string[] = [];
  const pages: PlannedComponentPage[] = [];
  const entries = [...document.entries].sort((a, b) => a.id.localeCompare(b.id));
  const overviewRoute = "/components";
  const links: string[] = [];

  for (const entry of entries) {
    const base = `/components/${slug(entry.identity.exportName)}`;
    let route = base;
    let collision = false;
    if (existing.has(base)) {
      collision = true;
      collisions.push(`${entry.identity.exportName} keeps the existing route ${base}`);
      links.push(`- [${entry.identity.exportName}](${base}) uses the hand-written page`);
      pages.push({ route: base, file: "", markdown: "", collision: true });
      continue;
    }
    if (used.has(base)) {
      route = `${base}--${slug(entry.identity.packageName)}`;
      collisions.push(`${entry.id} uses ${route} because ${base} belongs to another export`);
    }
    used.add(route);
    const file = path.join(directory, `${slug(route.slice("/components/".length))}.md`);
    links.push(`- [${entry.identity.exportName}](${route})`);
    pages.push({
      route,
      file,
      markdown: pageMarkdown(entry, version),
      collision,
      record: componentSearchRecords(
        { version: 1, entries: [entry] },
        new Map([[entry.id, route]]),
        version,
      )[0],
    });
  }

  if (!existing.has(overviewRoute)) {
    const overview = `---\ntitle: Components\ndescription: Component overview\ntags:\n  - component\n---\n\n# Components\n\n${links.join("\n")}\n${collisions.length ? `\n## Route notes\n\n${collisions.map((item) => `- ${item}`).join("\n")}\n` : ""}`;
    pages.unshift({
      route: overviewRoute,
      file: path.join(directory, "index.md"),
      markdown: overview,
      collision: false,
    });
  } else {
    collisions.push(`${overviewRoute} keeps the existing page`);
  }

  return { pages, collisions };
}

export async function writeComponentPages(pages: readonly PlannedComponentPage[]): Promise<void> {
  for (const page of pages) {
    if (page.collision || !page.file) continue;
    await mkdir(path.dirname(page.file), { recursive: true });
    await writeFile(page.file, page.markdown, "utf8");
  }
}
