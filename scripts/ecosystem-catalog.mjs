#!/usr/bin/env node
/**
 * Build templates/docs/data/ecosystem-catalog.json from workspace manifests
 * and the curated fields in this file. `--check` exits 1 when the file drifts.
 */
import { readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outFile = path.join(root, "templates/docs/data/ecosystem-catalog.json");
const repo = "https://github.com/kamod-ch/preactpress";

/** Human fields. Package name, peer range, and install command come from manifests. */
const pluginCurated = {
  "plugin-mermaid": {
    id: "mermaid",
    documentation: "/guide/plugin-mermaid",
    example: "/examples/mermaid",
    availability: "official",
  },
  "plugin-playground": {
    id: "playground",
    documentation: "/guide/plugin-playground",
    example: "/examples/playground",
    availability: "official",
  },
  "plugin-typedoc": {
    id: "typedoc",
    documentation: "/guide/plugin-typedoc",
    example: "/guide/plugin-typedoc",
    availability: "official",
  },
  "plugin-openapi": {
    id: "openapi",
    documentation: "/guide/plugin-openapi",
    example: "/guide/plugin-openapi",
    availability: "official",
  },
  "plugin-changelog": {
    id: "changelog",
    documentation: "/guide/plugin-changelog",
    example: "/guide/plugin-changelog",
    availability: "official",
  },
  "plugin-component-reference": {
    id: "component-reference",
    documentation: "/guide/plugin-component-reference",
    example: "/guide/plugin-component-reference",
    availability: "official",
  },
  "plugin-design-manifest": {
    id: "design-manifest",
    documentation: "/guide/plugin-design-manifest",
    example: "/guide/plugin-design-manifest",
    availability: "official",
  },
  "plugin-component-explorer": {
    id: "component-explorer",
    documentation: "/guide/plugin-component-explorer",
    example: "/guide/templates",
    availability: "official",
  },
  "plugin-mcp": {
    id: "mcp",
    name: "MCP",
    documentation: "/guide/plugin-mcp",
    example: "/guide/plugin-mcp",
    availability: "official",
  },
  "plugin-skills": {
    id: "skills",
    documentation: `${repo}/tree/main/packages/plugin-skills`,
    example: `${repo}/tree/main/packages/plugin-skills`,
    availability: "official",
  },
  "plugin-search": {
    id: "search",
    documentation: `${repo}/tree/main/packages/plugin-search`,
    example: `${repo}/tree/main/packages/plugin-search`,
    availability: "experimental",
    summary:
      "Local search provider with the same hit contract as an adapter. Semantic ranking stays off.",
  },
  "plugin-api-diff": {
    id: "api-diff",
    name: "API diff",
    documentation: `${repo}/tree/main/packages/plugin-api-diff`,
    example: `${repo}/tree/main/packages/plugin-api-diff`,
    availability: "official",
  },
  "plugin-analytics": {
    id: "analytics",
    documentation: `${repo}/tree/main/packages/plugin-analytics`,
    example: `${repo}/tree/main/packages/plugin-analytics`,
    availability: "official",
    summary:
      "Optional Matomo pageviews. Plausible and Kamod Tracking adapters do not send requests.",
  },
  "plugin-feedback": {
    id: "feedback",
    documentation: `${repo}/tree/main/packages/plugin-feedback`,
    example: `${repo}/tree/main/packages/plugin-feedback`,
    availability: "official",
  },
  "plugin-og-image": {
    id: "og-image",
    name: "OG image",
    documentation: `${repo}/tree/main/packages/plugin-og-image`,
    example: `${repo}/tree/main/packages/plugin-og-image`,
    availability: "official",
  },
  "plugin-pdf": {
    id: "pdf",
    documentation: `${repo}/tree/main/packages/plugin-pdf`,
    example: `${repo}/tree/main/packages/plugin-pdf`,
    availability: "official",
    summary: "Print HTML for one page or a handbook. A PDF file needs local Playwright Chromium.",
  },
  "plugin-github": {
    id: "github",
    documentation: `${repo}/tree/main/packages/plugin-github`,
    example: `${repo}/tree/main/packages/plugin-github`,
    availability: "official",
  },
  "plugin-i18n-ai": {
    id: "i18n-ai",
    name: "i18n drafts",
    documentation: `${repo}/tree/main/packages/plugin-i18n-ai`,
    example: `${repo}/tree/main/packages/plugin-i18n-ai`,
    availability: "experimental",
    summary:
      "Local translation drafts. Suggestions stay out of the build, search, sitemap, and AI exports.",
  },
};

const starters = [
  [
    "docs",
    "Documentation",
    "Guides, examples, search, and the default theme. This site is that starter.",
  ],
  [
    "guide",
    "Guide",
    "Slim project guide with Getting Started, one MDX page, navigation, and local search.",
  ],
  ["blog", "Blog", "Technical blog with RSS, tags, authors, and reading time."],
  [
    "product-docs",
    "Product docs",
    "Library and SDK documentation with guides, concepts, and a changelog.",
  ],
  ["api-docs", "API reference", "REST and TypeScript pages with OpenAPI-oriented MDX sections."],
  [
    "saas-docs",
    "SaaS docs",
    "Product documentation with onboarding, admin hints, and support CTAs.",
  ],
  ["knowledge-base", "Knowledge base", "Help center with a search-first home and category pages."],
  [
    "component-library",
    "Component library",
    "Small Preact UI kit with the component explorer and token preview.",
  ],
  ["default", "Minimal", "Home, about, and one guide on the default theme."],
  ["versions", "Versions", "Multi-version documentation starter."],
  ["monorepo", "Monorepo", "Docs inside a pnpm workspace."],
];

const themes = [
  {
    id: "default-theme",
    name: "Default theme",
    package: "built-in:default-theme",
    kind: "theme",
    availability: "official",
    status: "published",
    installable: false,
    summary:
      "The theme shipped with PreactPress. Every starter uses it unless a template replaces the layout.",
    coreVersions: ">=3.3.3",
    install: null,
    documentation: "/guide/default-theme",
    example: "/guide/default-theme",
    source: `${repo}/tree/main/src/client/theme-default`,
    preview: "/guide/default-theme",
  },
  {
    id: "theme-magazine",
    name: "Magazine",
    package: "template:magazine",
    kind: "theme",
    availability: "official",
    status: "published",
    installable: true,
    summary: "Editorial layout with article teasers and tag hubs.",
    coreVersions: ">=3.3.3",
    install: "pnpm dlx @kamod-ch/preactpress init my-site --template magazine",
    documentation: "/guide/custom-themes",
    example: "/guide/templates",
    source: `${repo}/tree/main/templates/magazine`,
    preview: "/guide/custom-themes",
  },
  {
    id: "theme-hono",
    name: "Product landing",
    package: "template:hono",
    kind: "theme",
    availability: "official",
    status: "published",
    installable: true,
    summary: "Marketing landing page paired with a documentation section.",
    coreVersions: ">=3.3.3",
    install: "pnpm dlx @kamod-ch/preactpress init my-site --template hono",
    documentation: "/guide/custom-themes",
    example: "/guide/templates",
    source: `${repo}/tree/main/templates/hono`,
    preview: "/guide/custom-themes",
  },
];

const planned = [
  {
    id: "gitlab-changelog",
    name: "GitLab changelog",
    package: "planned:gitlab-changelog",
    kind: "plugin",
    availability: "official",
    status: "planned",
    installable: false,
    summary: "Changelog provider for GitLab releases. Specified, not implemented.",
    coreVersions: "unreleased",
    install: null,
    documentation: `${repo}/blob/main/design/changelog-providers.md`,
    example: `${repo}/blob/main/design/changelog-providers.md`,
    source: `${repo}/blob/main/design/changelog-providers.md`,
  },
  {
    id: "gitea-changelog",
    name: "Gitea changelog",
    package: "planned:gitea-changelog",
    kind: "plugin",
    availability: "official",
    status: "planned",
    installable: false,
    summary: "Changelog provider for Gitea releases. Specified, not implemented.",
    coreVersions: "unreleased",
    install: null,
    documentation: `${repo}/blob/main/design/changelog-providers.md`,
    example: `${repo}/blob/main/design/changelog-providers.md`,
    source: `${repo}/blob/main/design/changelog-providers.md`,
  },
];

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function contentExists(route) {
  if (!route.startsWith("/")) return false;
  const rel = route.replace(/^\//, "").replace(/\/$/, "");
  const base = path.join(root, "templates/docs", rel);
  return [".md", ".mdx", "/index.md", "/index.mdx"].some((suffix) =>
    existsSync(suffix.startsWith("/") ? path.join(base, suffix.slice(1)) : base + suffix),
  );
}

function assertLink(entry, field) {
  const value = entry[field];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`${entry.id} ${field} must be a non-empty string`);
  }
  if (value.startsWith("javascript:") || value.includes("<script")) {
    throw new Error(`${entry.id} ${field} must not carry a script`);
  }
  if (value.startsWith("/")) {
    if (!contentExists(value))
      throw new Error(`${entry.id} ${field} has no content file for ${value}`);
    return;
  }
  if (!value.startsWith("https://")) {
    throw new Error(`${entry.id} ${field} must be a site path or https URL`);
  }
}

function pluginEntries() {
  const dir = path.join(root, "packages");
  const entries = [];
  for (const name of readdirSync(dir).sort()) {
    if (!name.startsWith("plugin-")) continue;
    const manifestPath = path.join(dir, name, "package.json");
    if (!existsSync(manifestPath)) continue;
    const manifest = readJson(manifestPath);
    if (manifest.private === true) continue;
    if (manifest.publishConfig?.access !== "public") {
      throw new Error(`${name} is not private but has no public publishConfig`);
    }
    const curated = pluginCurated[name];
    if (!curated) throw new Error(`missing curated catalog fields for ${name}`);
    const peer = manifest.peerDependencies?.["@kamod-ch/preactpress"];
    if (!peer) throw new Error(`${name} is missing a @kamod-ch/preactpress peer`);
    entries.push({
      id: curated.id,
      name:
        curated.name ??
        manifest.name
          .replace("@preactpress/plugin-", "")
          .split("-")
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
          .join(" "),
      package: manifest.name,
      kind: "plugin",
      availability: curated.availability,
      status: "published",
      installable: true,
      summary: curated.summary ?? manifest.description,
      coreVersions: peer,
      install: `pnpm add ${manifest.name}`,
      documentation: curated.documentation,
      example: curated.example,
      source: `${repo}/tree/main/packages/${name}`,
    });
  }
  return entries;
}

function starterEntries() {
  return starters.map(([id, name, summary]) => {
    const templateDir = path.join(root, "templates", id);
    if (!existsSync(templateDir)) throw new Error(`starter template missing: ${id}`);
    const flag = id === "default" ? "" : ` --template ${id}`;
    return {
      id: `starter-${id}`,
      name,
      package: `template:${id}`,
      kind: "starter",
      availability: "official",
      status: "published",
      installable: true,
      summary,
      coreVersions: ">=3.3.3",
      install: `pnpm dlx @kamod-ch/preactpress init my-site${flag}`,
      documentation: "/guide/templates",
      example: "/guide/templates",
      source: `${repo}/tree/main/templates/${id}`,
    };
  });
}

export function buildCatalog() {
  const entries = [...pluginEntries(), ...themes, ...starterEntries(), ...planned];
  const ids = new Set();
  const packages = new Set();
  for (const entry of entries) {
    if (ids.has(entry.id)) throw new Error(`duplicate catalog id ${entry.id}`);
    if (packages.has(entry.package)) throw new Error(`duplicate catalog package ${entry.package}`);
    ids.add(entry.id);
    packages.add(entry.package);
    for (const field of ["documentation", "example", "source"]) assertLink(entry, field);
    if (entry.preview) assertLink(entry, "preview");
    if (entry.status === "planned" && (entry.installable || entry.install)) {
      throw new Error(`${entry.id} is planned and must not be installable`);
    }
    if (entry.installable && !entry.install)
      throw new Error(`${entry.id} is installable without a command`);
    if (!entry.installable && entry.install)
      throw new Error(`${entry.id} has an install command but is not installable`);
    if (entry.kind === "plugin" && entry.status === "published") {
      const dir = entry.package.replace("@preactpress/", "");
      if (!existsSync(path.join(root, "packages", dir, "package.json"))) {
        throw new Error(`${entry.id} does not match a workspace package`);
      }
    }
  }
  const publishedPlugins = new Set(
    entries
      .filter((entry) => entry.kind === "plugin" && entry.status === "published")
      .map((entry) => entry.package),
  );
  for (const name of Object.keys(pluginCurated)) {
    const manifest = readJson(path.join(root, "packages", name, "package.json"));
    if (!publishedPlugins.has(manifest.name)) {
      throw new Error(`publishable package ${manifest.name} is missing from the catalog`);
    }
  }
  return {
    generatedFrom: "scripts/ecosystem-catalog.mjs",
    entries,
  };
}

const catalog = buildCatalog();
const text = `${JSON.stringify(catalog, null, 2)}\n`;
if (process.argv.includes("--check")) {
  const current = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
  if (current !== text) {
    console.error("ecosystem catalog is stale. Run: node ./scripts/ecosystem-catalog.mjs");
    process.exit(1);
  }
  console.log(`ecosystem catalog OK (${catalog.entries.length} entries)`);
} else {
  writeFileSync(outFile, text);
  console.log(`wrote ${path.relative(root, outFile)} (${catalog.entries.length} entries)`);
}
