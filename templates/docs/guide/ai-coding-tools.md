---
title: AI-ready documentation
description: Export llms.txt, consolidated markdown, and context.json for AI coding tools.
---

# AI-ready documentation

PreactPress can emit static artifacts optimized for LLM retrieval and AI coding assistants such as Cursor, Claude Code, and Codex.

Enable exports in `.preactpress/config.ts`:

```ts
import { defineConfig } from "@kamod-ch/preactpress/config";

export default defineConfig({
  site: {
    title: "My docs",
    description: "Product documentation",
    url: "https://docs.example.com",
  },
  ai: {
    llmsTxt: true,
    llmsFullTxt: true,
    copyMarkdown: true,
    contextIndex: true,
  },
});
```

When `ai` is set, PreactPress registers the AI export plugin automatically. You do not need to add `aiExportsPlugin()` manually unless you want explicit control over plugin ordering.

## Build outputs

| Output        | Path                | Purpose                                                             |
| ------------- | ------------------- | ------------------------------------------------------------------- |
| LLM index     | `/llms.txt`         | Project summary, documentation areas, entry points, markdown links  |
| Full docs     | `/llms-full.txt`    | Consolidated markdown for all pages (split into bundles when large) |
| Context index | `/api/context.json` | Structured page, symbol, and locale metadata for tooling            |
| Page markdown | `/{route}.md`       | Plain markdown per page, linked from `llms.txt`                     |

All exports require `site.url` so canonical links resolve correctly.

## llms.txt

`llms.txt` includes:

- Project name and description
- Documentation areas from the sidebar
- Important entry points from the top navigation
- Links to HTML pages. Markdown links are included only when a `.md` file is actually written. MDX pages are converted to markdown without running their components, then linked the same way as markdown pages. File links such as `/llms.txt` and `/api/context.json` have no trailing slash.
- API reference routes (paths under `/api/` or pages tagged by TypeDoc/OpenAPI plugins)
- Version and locale lists when configured
- Links to `llms-full.txt` and `context.json`

## llms-full.txt

The consolidated export contains clean markdown only — no navigation chrome or rendered HTML. Each page block includes:

- Source URL
- Title and description
- Locale and version (when applicable)
- Headings and code examples from the processed markdown source

Pages marked `draft: true`, tag index pages, `/404`, and routes matched by `ai.exclude` are omitted.

### Large sites

When the combined output exceeds `ai.maxBundleBytes` (default `1_500_000`), PreactPress splits structured page blocks into numbered bundles such as `llms-full-1.txt` and `llms-full-2.txt`. Splits prefer headings and paragraphs and keep fenced code, including fences that contain `---`, intact. Sizes are UTF-8 bytes and include headings, separators, and the final newline. A later build that needs fewer bundles removes the old numbered files. A limit below 64 bytes is rejected. Empty documentation writes a single empty bundle. If one unsplittable block is larger than the limit, the build fails and names the route, its byte size, and the configured limit. A warning is logged when a split succeeds, and `llms.txt` links to each bundle.

## context.json

The context index uses this shape:

```json
{
  "version": 1,
  "project": {},
  "pages": [],
  "symbols": [],
  "components": [],
  "versions": [],
  "locales": []
}
```

`pages` lists every exported route with titles, descriptions, canonical URLs, optional markdown URLs, and heading outlines. Plugins can attach `symbols` or `components` arrays to page frontmatter. Only public fields (`name`, `route`, `id`, `kind`, `packageName`, `version`, `language`, `workspace`, `signature`, `deprecated`, `anchor`, `detailUrl`) are copied. Other frontmatter keys stay out of the index.

`catalog` is an additional versioned block. It does not replace `version`, `pages`, `symbols`, or `components`. Optional plugins contribute public symbols, operations, components, and design tokens. Each entry has a stable id such as `typedoc#add` or `package#Button`. The same simple name from two packages is kept twice and listed in `ambiguousNames`. Large records are also written to `api/catalog/<id>.json`, referenced by a relative `detailUrl`.

## MDX pages

MDX is parsed to an abstract syntax tree. Imports and JavaScript expressions are removed, not executed. Headings, paragraphs, lists, tables, links, and fenced code stay. `Playground`, `Mermaid`, and `ComponentReference` become static markdown. A playground without a static `code` string is reported as missing. Other components keep their text and static `http` attributes. The same markdown is used for the page file, `llms-full.txt`, the context index, and **Copy page as Markdown**. It is not inlined into the main JavaScript bundle.

## Commands

`preactpress ai` is separate from `preactpress check` and `preactpress doctor`.

| Command       | What it does                                                                              | What it does not do              |
| ------------- | ----------------------------------------------------------------------------------------- | -------------------------------- |
| `check`       | Validates links, routes, nav, redirects, and i18n                                         | Does not score AI coverage       |
| `doctor`      | Read-only diagnosis of the project environment                                            | Does not read AI export quality  |
| `ai generate` | Runs the normal production build, including plugins and MDX                               | Does not call an external model  |
| `ai validate` | Reads the existing `dist` artifacts                                                       | Does not rebuild                 |
| `ai inspect`  | Shows one route, component, or symbol, including its origin and examples                  | Does not rebuild                 |
| `ai audit`    | Scores valid links, exported pages, documented symbols, complete components, and examples | Does not rebuild or call a model |

```bash
preactpress ai generate
preactpress ai validate
preactpress ai inspect --component Button --format json
preactpress ai audit --format json --min ai/links-valid=1
```

Audit output includes a numerator and a denominator for each rule. A rule with nothing to measure is `not-applicable` and does not fail the command. Stable rule ids are `ai/links-valid`, `ai/pages-exported`, `ai/symbols-documented`, `ai/components-complete`, and `ai/examples-present`. Thresholds can also be set in `ai.audit`.

`--format kamod` maps failed rules into the `llm_context` category of the report shape in `kamod-ai-audit/packages/core/src/types.ts`. It is a mapping of these rules, not an HTML crawl, and it does not call a model.

## ai.json

The [ai.json](https://ai-json.org/schema/v1.json) document is optional. The checked schema is version 1, `$id` `https://ai-json.org/schema/v1.json`, with a local copy at `ai.json.org/ai.json/schema/v1.json`. PreactPress does not write `ai.json` unless `ai.aiJson` is set.

```ts
ai: {
  aiJson: true,
}
```

The written file contains `$schema`, `version`, `project.name`, `project.type` (`docs`), and an empty `commands` object. It does not add permissions, secrets, or a directory listing. `ai.aiJson` may instead be a relative `context.docs` path. An `ai.json` that is already in the project is left unchanged when the bytes differ.

## Local MCP server

`preactpress mcp` is available when the optional `@preactpress/plugin-mcp` package is installed. It speaks MCP revision `2024-11-05` over stdio and reads only `api/context.json` plus the relative catalog files that index points at. It is not part of the core install.

## Agent skills

`preactpress skills generate --out <directory>` is available when the optional `@preactpress/plugin-skills` package is installed. It writes a `SKILL.md` per package from the catalog. The `name` and `description` frontmatter matches the skill files used by Cursor and Codex in this workspace. The command refuses personal agent directories and does not install skills for you.

## Copy page as Markdown

When `ai.copyMarkdown` is enabled, the default theme shows a **Copy page as Markdown** button in the page footer. The button copies the processed markdown body (after includes and snippets), not the rendered HTML.

Custom themes can reuse `pageMarkdownForCopy()` from `@kamod-ch/preactpress/shared` or read `page.markdown` on markdown and MDX pages loaded from content chunks.

## Configuration reference

| Option           | Default when `ai` is set | Description                                                   |
| ---------------- | ------------------------ | ------------------------------------------------------------- |
| `llmsTxt`        | `true`                   | Write `/llms.txt`                                             |
| `llmsFullTxt`    | `true`                   | Write consolidated markdown                                   |
| `copyMarkdown`   | `true`                   | Enable the copy button and include markdown in content chunks |
| `contextIndex`   | `true`                   | Write `/api/context.json`                                     |
| `pageMarkdown`   | `true`                   | Write per-page `*.md` files                                   |
| `exclude`        | `["/404", "/tags/**"]`   | Route globs omitted from exports                              |
| `maxBundleBytes` | `1500000`                | Split threshold for `llms-full`                               |
| `chunks`         | `false`                  | Reserved for JSONL chunk exports                              |
| `aiJson`         | off                      | Write a minimal project `ai.json` only when set               |
| `audit`          | `{}`                     | Minimum ratios for `preactpress ai audit`                     |

Set `ai: false` to disable all AI exports.

## Limits

Exports are static files from the build. They do not call a model. Draft pages are omitted. `chunks` is reserved and does not write JSONL. An MCP client is a separate optional package: [MCP plugin](/guide/plugin-mcp).

## Using exports with AI tools

- Point agents at `https://your-site/llms.txt` as the canonical documentation entry.
- Fetch `llms-full.txt` (or numbered bundles) for offline or RAG ingestion.
- Load `api/context.json` when you need structured routing metadata without parsing markdown.
- Paste a single page quickly with **Copy page as Markdown** during interactive sessions.

## Related

- [Configuration](/guide/configuration) — full `ai` option reference
- [Plugins](/guide/plugins) — `aiExportsPlugin()` hook details
- [Deploy](/guide/deploy) — cache `llms.txt` and `api/context.json` like other JSON artifacts
