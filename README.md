<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/logo-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="./assets/logo-light.svg">
    <img src="./assets/logo-light.svg" alt="PreactPress" width="420" />
  </picture>
</p>

**PreactPress is the documentation framework for Preact libraries, APIs, and AI coding agents.**

<p align="center">
  <a href="https://www.npmjs.com/package/@kamod-ch/preactpress"><img src="https://img.shields.io/npm/v/@kamod-ch/preactpress" alt="npm version" /></a>
  <a href="https://preactjs.com/"><img src="https://img.shields.io/badge/Preact-11-673ab8?logo=preact" alt="Preact 11" /></a>
  <a href="https://github.com/kamod-ch/preactpress/actions/workflows/ci.yml"><img src="https://img.shields.io/npm/v/@kamod-ch/preactpress?label=node%2020%2C22%2C24" alt="Node support" /></a>
  <a href="https://github.com/kamod-ch/preactpress/actions/workflows/ci.yml"><img src="https://github.com/kamod-ch/preactpress/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/kamod-ch/preactpress/stargazers"><img src="https://img.shields.io/github/stars/kamod-ch/preactpress?style=social" alt="GitHub stars" /></a>
  <a href="https://github.com/kamod-ch/preactpress/blob/main/LICENSE"><img src="https://img.shields.io/github/license/kamod-ch/preactpress" alt="license" /></a>
</p>

**[Live demo](https://kamod-ch.github.io/preactpress/)** · **[Docs starter](./templates/docs)** · **[Showcase](./examples/showcase/)** · **[npm](https://www.npmjs.com/package/@kamod-ch/preactpress)** · **[GitHub](https://github.com/kamod-ch/preactpress)**

> **Now powered by Preact 11**, including the latest Preact runtime and APIs out of the box.

> If PreactPress saves you time, **[star the repo](https://github.com/kamod-ch/preactpress)** — it helps others discover the project.

## Key features

| Feature                       | What you get                                                           |
| ----------------------------- | ---------------------------------------------------------------------- |
| **Preact 11 + MDX**           | VitePress-style docs with Preact 11 components, not Vue                |
| **Plugin system**             | Typed hooks for build, config, MDX, and validation                     |
| **`preactpress check`**       | CI-ready validation for links, routes, nav, redirects, and i18n        |
| **Documentation versioning**  | Version switcher, archived snapshots, scoped search                    |
| **Redirect system**           | HTTP redirects with HTML fallbacks and `_redirects` export             |
| **TypeDoc integration**       | `@preactpress/plugin-typedoc` for API reference pages                  |
| **Component props reference** | `@preactpress/plugin-component-reference` for MDX prop tables          |
| **Live Preact playground**    | `@preactpress/plugin-playground` with sandboxed MDX demos              |
| **AI-ready exports**          | `llms.txt`, `llms-full.txt`, per-page Markdown, and `api/context.json` |
| **Static output**             | Deploy `dist/` to any static host — no runtime server                  |

## Quick start

Requirements: **Node.js 20+** (tested on 20, 22, and 24).

```bash
pnpm dlx @kamod-ch/preactpress init my-docs --template docs
cd my-docs
pnpm install
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173).

Validate before release:

```bash
pnpm check
pnpm build
```

## Live demo

The canonical documentation site is built from [`templates/docs`](./templates/docs) and published at **[kamod-ch.github.io/preactpress](https://kamod-ch.github.io/preactpress/)**. A second local build target uses the reserved host `https://preactpress.example` and does not change that deployment. See [design/custom-domain.md](./design/custom-domain.md).

It demonstrates the default theme, local search, Mermaid diagrams, live playgrounds, AI exports, and a small German i18n demo. The [template gallery](https://kamod-ch.github.io/preactpress/#templates-title) links to **live demos** of each init starter under `/demos/<template>/` (the docs starter is this site).

## Code example

Minimal `.preactpress/config.ts`:

```ts
import { defineConfig } from "@kamod-ch/preactpress/config";
import { playgroundPlugin } from "@preactpress/plugin-playground";

export default defineConfig({
  site: {
    title: "My library",
    description: "API and component documentation",
    url: "https://docs.example.com",
  },
  plugins: [playgroundPlugin()],
  ai: {
    llmsTxt: true,
    llmsFullTxt: true,
    copyMarkdown: true,
    contextIndex: true,
  },
  themeConfig: {
    search: true,
    nav: [{ text: "Guide", link: "/guide/getting-started" }],
    sidebar: [
      {
        text: "Guide",
        items: [{ text: "Getting started", link: "/guide/getting-started" }],
      },
    ],
  },
});
```

Interactive MDX page:

```mdx
import Counter from "./components/Counter.tsx";

## Demo

<Counter initial={3} />
```

## Why PreactPress?

Many documentation tools assume Vue or React. PreactPress targets teams who already ship Preact libraries and want a smaller runtime with familiar JSX patterns.

- **Preact 11-first** — the latest Preact runtime is included; MDX components use its tiny, React-like API.
- **VitePress-like DX** — file-based Markdown routes, sidebar, outline, search, and dark mode out of the box.
- **Library docs, not just guides** — TypeDoc, OpenAPI, component prop tables, and changelog plugins ship as first-class extensions.
- **AI agent ready** — static `llms.txt` / `llms-full.txt` exports help Cursor, Claude Code, and similar tools index your docs.
- **Static by default** — build once, deploy anywhere.

Pair with **[Kamod UI](https://ui.kamod.ch/)** for Preact + Tailwind components inside MDX pages.

## Comparison

|                         | PreactPress                             | VitePress              | Docusaurus                         | Starlight               |
| ----------------------- | --------------------------------------- | ---------------------- | ---------------------------------- | ----------------------- |
| UI stack                | Preact 11 + MDX                         | Vue                    | React                              | Astro                   |
| Docs theme              | Built-in                                | Built-in               | Built-in                           | Built-in                |
| Runtime size            | Small Preact bundle                     | Vue hydration          | React + router                     | Varies                  |
| TypeScript API docs     | `@preactpress/plugin-typedoc`           | Manual / plugins       | TypeDoc plugin                     | Manual                  |
| Live code playground    | `@preactpress/plugin-playground`        | Custom                 | `@docusaurus/theme-live-codeblock` | Custom                  |
| AI exports (`llms.txt`) | Built-in                                | Community plugins      | Community plugins                  | Community plugins       |
| Doc validation CLI      | `preactpress check`                     | `vitepress build` only | `docusaurus build` only            | Astro build only        |
| Best for                | Preact libraries, APIs, AI-indexed docs | Vue documentation      | Large React doc portals            | Multi-framework content |

**Choose PreactPress** when you document Preact libraries or APIs and want VitePress-style workflows with MDX, plugins, validation, and AI-ready exports.

**Choose something else** when you need Vue (VitePress), a mature React plugin ecosystem (Docusaurus), or Astro's multi-framework island model (Starlight).

See the full [comparison guide](https://kamod-ch.github.io/preactpress/guide/comparison/) on the docs site.

## Templates

| Template            | Use case                               | Scaffold                                                                 |
| ------------------- | -------------------------------------- | ------------------------------------------------------------------------ |
| `default`           | Minimal quick start                    | `pnpm dlx @kamod-ch/preactpress init my-site`                            |
| `docs`              | Official documentation site            | `pnpm dlx @kamod-ch/preactpress init my-docs --template docs`            |
| `guide`             | Slim project guide                     | `pnpm dlx @kamod-ch/preactpress init my-guide --template guide`          |
| `blog`              | Technical blog with RSS, tags, authors | `pnpm dlx @kamod-ch/preactpress init my-blog --template blog`            |
| `product-docs`      | Product or library documentation       | `pnpm dlx @kamod-ch/preactpress init my-product --template product-docs` |
| `api-docs`          | JavaScript/TypeScript API reference    | `pnpm dlx @kamod-ch/preactpress init my-api --template api-docs`         |
| `saas-docs`         | SaaS onboarding and admin docs         | `pnpm dlx @kamod-ch/preactpress init my-saas --template saas-docs`       |
| `knowledge-base`    | Help center and support articles       | `pnpm dlx @kamod-ch/preactpress init my-help --template knowledge-base`  |
| `component-library` | Preact UI kit with explorer and tokens | `pnpm dlx @kamod-ch/preactpress init my-ui --template component-library` |
| `versions`          | Multi-version documentation            | `pnpm dlx @kamod-ch/preactpress init my-versions --template versions`    |
| `monorepo`          | Docs inside a pnpm workspace           | `pnpm dlx @kamod-ch/preactpress init my-monorepo --template monorepo`    |
| `magazine`          | Custom editorial theme (demo)          | `pnpm dlx @kamod-ch/preactpress init my-mag --template magazine`         |
| `hono`              | Product landing + docs (demo)          | `pnpm dlx @kamod-ch/preactpress init my-site --template hono`            |

Browse the [template gallery](https://kamod-ch.github.io/preactpress/guide/templates/) for screenshots and **Open live demo** links. Published starters (except `docs`) live under `https://kamod-ch.github.io/preactpress/demos/<template>/`.

While contributing from this repository, use the root scripts (`pnpm run dev:docs`, `pnpm run build:docs`) instead of `cd templates/docs && pnpm run dev` unless you have [linked the local package](#working-on-templatesdocs) (see below).

## Plugins

Official plugins live under [`packages/`](./packages/) and are documented on the site:

| Plugin                                    | Purpose                                                   |
| ----------------------------------------- | --------------------------------------------------------- |
| `@preactpress/plugin-mermaid`             | Mermaid diagrams in Markdown                              |
| `@preactpress/plugin-playground`          | Live Preact sandboxes in MDX                              |
| `@preactpress/plugin-typedoc`             | TypeScript API reference from TypeDoc                     |
| `@preactpress/plugin-component-reference` | Component prop tables in MDX                              |
| `@preactpress/plugin-design-manifest`     | Optional design-token adapter for component metadata      |
| `@preactpress/plugin-component-explorer`  | Static component explorer, controls, and generated pages  |
| `@preactpress/plugin-openapi`             | REST API docs from OpenAPI 3.x                            |
| `@preactpress/plugin-changelog`           | Changelog pages from GitHub Releases or local files       |
| `@preactpress/plugin-mcp`                 | Optional local MCP server for the documentation index     |
| `@preactpress/plugin-skills`              | Optional agent-skill directory from the component catalog |
| `@preactpress/plugin-search`              | Optional search providers. Semantic search stays off      |
| `@preactpress/plugin-api-diff`            | Compare two local API manifests                           |
| `@preactpress/plugin-analytics`           | Optional Matomo analytics. Plausible and Kamod stay inert |
| `@preactpress/plugin-feedback`            | Optional “was this page helpful?” widget                  |
| `@preactpress/plugin-og-image`            | Deterministic Open Graph images                           |
| `@preactpress/plugin-pdf`                 | Optional print HTML and local Chromium PDF                |
| `@preactpress/plugin-github`              | Build-time public GitHub releases, issues, and people     |
| `@preactpress/plugin-i18n-ai`             | Translation suggestions kept out of the published site    |

Register plugins in `.preactpress/config.ts`:

```ts
import { defineConfig } from "@kamod-ch/preactpress/config";
import { mermaidPlugin } from "@preactpress/plugin-mermaid";
import { typedocPlugin } from "@preactpress/plugin-typedoc";

export default defineConfig({
  plugins: [mermaidPlugin(), typedocPlugin({ tsconfig: "tsconfig.json", outDir: "api" })],
});
```

See [Plugins](https://kamod-ch.github.io/preactpress/guide/plugins/) and the [ecosystem gallery](https://kamod-ch.github.io/preactpress/guide/ecosystem/).

Set `build.incremental: true` to reuse a production build when the page graph matches. The match is decided before Vite. A later page edit still runs Vite, because Markdown is compiled into the site bundle; the build report says so and does not treat skipped file writes as a faster build. A plugin that can change HTML forces a full rebuild unless it sets `reproducible: true`. There is no separate content-schema file; the Markdown config is the schema input.

## Deployment

PreactPress emits static HTML, assets, search index, and optional AI exports. Deploy the `dist/` folder to any static host.

```bash
preactpress build
# For GitHub Pages project sites:
preactpress build --base /my-repo/
```

Supported patterns are documented for [Netlify](https://kamod-ch.github.io/preactpress/examples/netlify/), [Vercel](https://kamod-ch.github.io/preactpress/examples/vercel/), [Cloudflare Pages](https://kamod-ch.github.io/preactpress/examples/cloudflare-pages/), [GitHub Actions](https://kamod-ch.github.io/preactpress/examples/github-actions/), and [S3-compatible hosts](https://kamod-ch.github.io/preactpress/examples/s3-deploy/).

Official CI support: [`kamod-ch/preactpress/action@v2`](./action/README.md).

## Roadmap

Current priorities:

- Keep `templates/docs` synchronized with every public option and CLI behavior
- Expand real-world deployment and plugin examples
- Performance budgets for generated HTML, CSS, and client JavaScript
- Additional changelog providers (GitLab, Gitea)

Non-goals for core: production Node server runtime, Vue SFC support, full VitePress theme clone.

See [ROADMAP.md](./ROADMAP.md) and [RELEASE-REPORT.md](./RELEASE-REPORT.md) for the full release status.

## Contributing

Clone the repository, install dependencies, and compile the core package before running tests or template sites:

```bash
pnpm install
pnpm run build
pnpm test
```

### CLI from the repository root

The root package **does not** install its own `preactpress` binary into `node_modules/.bin`. From the repo root, use one of:

```bash
pnpm run preactpress -- dev templates/docs
pnpm run preactpress -- build templates/docs
pnpm run preactpress -- preview templates/docs
node ./bin/preactpress.mjs dev templates/docs
```

Convenience scripts wrap the same CLI:

| Script                               | Purpose                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `pnpm run dev:docs`                  | Dev server for the canonical docs site                                                           |
| `pnpm run check:docs`                | `preactpress check` on `templates/docs`                                                          |
| `pnpm run build:docs`                | Production build of `templates/docs`                                                             |
| `pnpm run build:template-demos`      | Build gallery starters into `templates/docs/dist/demos/` (GitHub Pages live demos)               |
| `pnpm run capture:template-previews` | Refresh gallery WebP screenshots under `templates/docs/public/templates/`                        |
| `pnpm run link:templates/docs`       | Symlink the monorepo package into `templates/docs` (see below)                                   |
| `pnpm run verify`                    | Full release gate: fmt, lint, build, coverage, workspace plugins, template checks, browser, pack |

Inside a **scaffolded site** (including `templates/docs` after `pnpm install` there), `pnpm exec preactpress` and the `package.json` scripts (`pnpm run dev`, `pnpm run build`, `pnpm run preview`) work because `@kamod-ch/preactpress` is listed as a dependency.

### Working on `templates/docs`

The docs starter depends on `"@kamod-ch/preactpress": "file:../.."`. On `pnpm install`, pnpm **copies** that package into `node_modules/.pnpm/…`. A copy does **not** pick up new files when you only run `pnpm run build` at the repo root (for example after adding modules under `dist/`).

If `preactpress build` fails with a missing file under `@kamod-ch/preactpress/dist/`, refresh the link:

```bash
pnpm run build
pnpm run link:templates/docs
cd templates/docs
pnpm run build
```

Alternatively run `pnpm install` again inside `templates/docs`. Demo and preview automation uses the same linker (`scripts/link-local-preactpress.mjs`).

Typical docs workflow:

```bash
pnpm run build
pnpm run link:templates/docs   # once per clone, or after dependency layout changes
pnpm run dev:docs              # or: cd templates/docs && pnpm run dev
pnpm run build:docs
pnpm run preactpress -- preview templates/docs
```

User-facing guides live in [`templates/docs`](./templates/docs/). Change them when you alter public CLI or config behavior.

See [CONTRIBUTING.md](./CONTRIBUTING.md) for plugins and CI. Upgrade from a previous release with [UPGRADE.md](./UPGRADE.md).

## Maintainer releases

Normal releases use **`pnpm run release`** on `main` (commit + `v*` tag + push), then GitHub Actions [`.github/workflows/publish.yml`](./.github/workflows/publish.yml) runs **`pnpm release:publish`** (OIDC, no `NPM_TOKEN`). Before tagging, run **`pnpm run release:check`**.

Full steps, npm Trusted Publisher fields, validation limits, migration, and partial-release recovery: **[docs/releasing.md](./docs/releasing.md)**.

## License

Built by Klaus Zahiragic | Kamod GmbH

[Website](https://www.kamod.ch) · [LinkedIn](https://www.linkedin.com/in/klauszahiragic/)
