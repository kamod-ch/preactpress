---
title: Search intents
description: Nine public paths and the single page each one redirects to.
---

# Search intents

Each path is a redirect. The target page is the only copy of that topic. Status `published` means the target is in this site. None of these rows are thin duplicates of the homepage.

| Path                                  | Target                                                 | Status    |
| ------------------------------------- | ------------------------------------------------------ | --------- |
| `/preact-documentation-framework`     | [Preact documentation](/guide/preact-documentation)    | published |
| `/mdx-preact`                         | [Markdown and MDX](/guide/markdown-and-mdx)            | published |
| `/typescript-documentation-generator` | [TypeDoc plugin](/guide/plugin-typedoc)                | published |
| `/vitepress-alternative`              | [Migrate from VitePress](/guide/migration/vitepress)   | published |
| `/storybook-alternative-preact`       | [Component explorer](/guide/plugin-component-explorer) | published |
| `/openapi-documentation`              | [OpenAPI plugin](/guide/plugin-openapi)                | published |
| `/ai-ready-documentation`             | [AI-ready documentation](/guide/ai-coding-tools)       | published |
| `/design-system-documentation`        | [Design manifest](/guide/plugin-design-manifest)       | published |
| `/documentation-for-ai-agents`        | [MCP plugin](/guide/plugin-mcp)                        | published |

The same list is in `templates/docs/data/search-intents.json`. After a domain change, canonical URLs follow `site.url` and `site.base`. See [Deploy](/guide/deploy).
