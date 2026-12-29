import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@kamod-ch/preactpress/config";
import { analyticsPlugin } from "@preactpress/plugin-analytics";
import { mermaidPlugin } from "@preactpress/plugin-mermaid";
import { playgroundPlugin } from "@preactpress/plugin-playground";
import { resolveOfficialDeploy } from "./deploy-target.ts";

const officialSite =
  process.env.PREACTPRESS_OFFICIAL_SITE === "1" || process.env.PREACTPRESS_OFFICIAL_SITE === "true";
const demoVideoFile = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../assets/preactpress-in-30-seconds.mp4",
);
const includeDemoVideo = officialSite && fs.existsSync(demoVideoFile);

const includeMatomo = process.env.PREACTPRESS_INCLUDE_MATOMO === "true";
const deploy = resolveOfficialDeploy();

export default defineConfig({
  ...(process.env.PREACTPRESS_OUT_DIR ? { outDir: process.env.PREACTPRESS_OUT_DIR } : {}),
  srcExclude: ["README.md", "partials/**", "parts/**", "dist/**"],
  ignoreDeadLinks: ["/preactpress-example.txt"],
  plugins: [
    mermaidPlugin(),
    playgroundPlugin(),
    ...(includeMatomo
      ? [
          analyticsPlugin({
            provider: "matomo",
            enabled: true,
            consent: true,
            siteId: "6",
            url: "https://matomo.kamod.ch",
          }),
        ]
      : []),
  ],
  site: {
    title: "PreactPress",
    description: "Static documentation for TypeScript and Preact libraries.",
    url: deploy.url,
    ...(deploy.target === "origin" ? { base: deploy.base } : {}),
  },
  redirects: {
    entries: {
      "/preact-documentation-framework": "/guide/preact-documentation",
      "/vitepress-alternative": "/guide/migration/vitepress",
      "/storybook-alternative-preact": "/guide/plugin-component-explorer",
      "/typescript-documentation-generator": "/guide/plugin-typedoc",
      "/mdx-preact": "/guide/markdown-and-mdx",
      "/openapi-documentation": "/guide/plugin-openapi",
      "/ai-ready-documentation": "/guide/ai-coding-tools",
      "/design-system-documentation": "/guide/plugin-design-manifest",
      "/documentation-for-ai-agents": "/guide/plugin-mcp",
    },
  },
  vite: {
    define: {
      "import.meta.env.VITE_PREACTPRESS_DEMO_VIDEO": JSON.stringify(
        includeDemoVideo ? "/preactpress-in-30-seconds.mp4" : "",
      ),
    },
  },
  ai: {
    llmsTxt: true,
    llmsFullTxt: true,
    copyMarkdown: true,
    contextIndex: true,
  },
  pageReady: {
    fallbackMs: 15000,
  },
  markdown: {
    html: false,
    emoji: true,
    math: true,
  },
  async buildEnd({ site }) {
    if (!includeDemoVideo) return;
    const { copyFile } = await import("node:fs/promises");
    await copyFile(demoVideoFile, path.join(site.outDir, "preactpress-in-30-seconds.mp4"));
  },
  themeConfig: {
    outline: true,
    search: true,
    lastUpdated: true,
    footer:
      "Made with [Preactpress](https://kamod-ch.github.io/preactpress/) and powered by [kamod.ch](https://kamod.ch)",
    socialLinks: [
      {
        icon: "github",
        link: "https://github.com/kamod-ch/preactpress",
        ariaLabel: "PreactPress on GitHub",
      },
    ],
  },
  locales: {
    root: {
      label: "English",
      lang: "en",
      themeConfig: {
        nav: [
          { text: "Guide", link: "/guide/getting-started" },
          { text: "Reference", link: "/guide/configuration" },
          { text: "Examples", link: "/markdown-examples" },
        ],
        sidebar: [
          {
            text: "Introduction",
            items: [
              { text: "Overview", link: "/" },
              { text: "What is PreactPress?", link: "/guide/what-is-preactpress" },
              { text: "Getting started", link: "/guide/getting-started" },
              { text: "Starter templates", link: "/guide/templates" },
              { text: "Plugin & theme gallery", link: "/guide/ecosystem" },
              { text: "First five minutes", link: "/guide/first-five-minutes" },
            ],
          },
          {
            text: "Authoring",
            items: [
              { text: "Creating pages", link: "/guide/creating-pages" },
              { text: "Markdown and MDX", link: "/guide/markdown-and-mdx" },
              { text: "Routing and i18n", link: "/guide/routing" },
              { text: "Documentation versioning", link: "/guide/versioning" },
              { text: "Default theme", link: "/guide/default-theme" },
            ],
          },
          {
            text: "Reference",
            items: [
              { text: "Configuration", link: "/guide/configuration" },
              { text: "AI-ready docs", link: "/guide/ai-coding-tools" },
              { text: "Plugins", link: "/guide/plugins" },
              { text: "Plugin API", link: "/guide/plugin-api" },
              { text: "Plugin & theme gallery", link: "/guide/ecosystem" },
              { text: "Mermaid plugin", link: "/guide/plugin-mermaid" },
              { text: "Playground plugin", link: "/guide/plugin-playground" },
              { text: "TypeDoc plugin", link: "/guide/plugin-typedoc" },
              { text: "OpenAPI plugin", link: "/guide/plugin-openapi" },
              { text: "Component reference", link: "/guide/plugin-component-reference" },
              { text: "Changelog plugin", link: "/guide/plugin-changelog" },
              { text: "CLI and validation", link: "/guide/commands" },
              { text: "Comparison", link: "/guide/comparison" },
              { text: "Known limitations", link: "/guide/limitations" },
              { text: "Release notes", link: "/guide/release-notes" },
              { text: "Migrate from VitePress", link: "/guide/migration/vitepress" },
              { text: "Upgrade PreactPress", link: "/guide/migration/upgrading" },
              { text: "Advanced APIs", link: "/guide/advanced" },
              { text: "Content collections", link: "/guide/content-collections" },
              { text: "Custom themes", link: "/guide/custom-themes" },
              { text: "Search intents", link: "/guide/search-intents" },
              { text: "Deploy", link: "/guide/deploy" },
            ],
          },
          {
            text: "Examples",
            items: [
              { text: "Markdown examples", link: "/markdown-examples" },
              { text: "Interactive MDX", link: "/interactive" },
              { text: "Live playground", link: "/examples/playground" },
              { text: "Preact Signals", link: "/examples/preact-signals" },
              { text: "Mermaid diagrams", link: "/examples/mermaid" },
              { text: "RSS / Atom feed", link: "/examples/rss" },
              { text: "Algolia DocSearch", link: "/examples/algolia-docsearch" },
              { text: "Content loader", link: "/examples/content-loader" },
              { text: "Dynamic routes", link: "/examples/dynamic-routes" },
              { text: "Custom theme", link: "/examples/custom-theme" },
              { text: "GitHub Actions", link: "/examples/github-actions" },
              { text: "Cloudflare Pages", link: "/examples/cloudflare-pages" },
              { text: "Netlify", link: "/examples/netlify" },
              { text: "Vercel", link: "/examples/vercel" },
              { text: "S3-compatible hosts", link: "/examples/s3-deploy" },
              { text: "Own server", link: "/examples/own-server" },
              { text: "Static assets", link: "/examples/static-assets" },
            ],
          },
        ],
      },
    },
    de: {
      label: "Deutsch",
      lang: "de",
      link: "/de/",
      description: "Kleine deutschsprachige i18n-Demo für PreactPress",
      themeConfig: {
        footer:
          "Erstellt mit [Preactpress](https://kamod-ch.github.io/preactpress/) und powered by [kamod.ch](https://kamod.ch)",
        nav: [
          { text: "Start", link: "/de" },
          { text: "Einführung", link: "/de/guide/what-is-preactpress" },
          { text: "English docs", link: "/guide/getting-started" },
        ],
        sidebar: [
          {
            text: "i18n-Demo",
            items: [
              { text: "Willkommen", link: "/de" },
              { text: "Was ist PreactPress?", link: "/de/guide/what-is-preactpress" },
              { text: "Erste Schritte", link: "/de/guide/getting-started" },
            ],
          },
        ],
      },
    },
  },
});
