import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "../src/node/build.js";
import { resolveConfig } from "../src/node/config.js";
import { init } from "../src/node/init.js";
import {
  BUILD_PAGE_PIPELINE,
  DEV_PAGE_PIPELINE,
  prepareRoutePage,
} from "../src/node/pageHydration.js";
import { resolveRegisteredPlugins } from "../src/node/pluginRuntime.js";
import type { SiteConfig } from "../src/node/siteConfig.js";
import type { PageView } from "../src/client/types.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const buttonSource = path.join(
  repoRoot,
  "packages/plugin-component-reference/fixtures/ui-kit/src/Button.tsx",
);
const buttonTsconfig = path.join(
  repoRoot,
  "packages/plugin-component-reference/fixtures/ui-kit/tsconfig.json",
);
const pluginEntry = path.join(repoRoot, "packages/plugin-component-reference/src/index.ts");

const baseSite = {
  site: { title: "Docs", description: "Site", base: "/", lang: "en" },
  head: [],
  build: { sitemap: false, robots: false, feed: false },
} as SiteConfig;

describe("page pipeline", () => {
  it("runs transformPageData once after markdown content is filled", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-pipeline-"));
    try {
      await fs.writeFile(
        path.join(root, "guide.md"),
        "---\ntitle: Guide\ndescription: Start\n---\n\n## Start\n\nHello pipeline.\n",
      );
      const seen: string[] = [];
      const site = {
        ...baseSite,
        root,
        srcDir: root,
        markdown: { html: false },
        plugins: [
          {
            name: "probe",
            transformPageData(page: PageView, ctx: { command: string; mode: string }) {
              seen.push(`${ctx.command}:${ctx.mode}:${page.kind === "markdown" ? page.html : ""}`);
              if (page.kind !== "markdown") return page;
              return { ...page, title: "Prepared", tags: ["prepared"] };
            },
          },
        ],
      } as SiteConfig;
      const original: PageView = {
        kind: "markdown",
        html: "",
        title: "Guide",
        description: "Start",
        meta: { title: "Guide" },
        headings: [],
      };
      const page = await prepareRoutePage(
        site,
        "/guide",
        original,
        { route: "/guide", file: path.join(root, "guide.md"), kind: "markdown" },
        ["/guide"],
        DEV_PAGE_PIPELINE,
      );
      expect(seen).toHaveLength(1);
      expect(seen[0]?.startsWith("serve:development:")).toBe(true);
      expect(seen[0]).toContain("Hello pipeline");
      expect(original.html).toBe("");
      expect(page.title).toBe("Prepared");
      expect(page.tags).toEqual(["prepared"]);
      expect(
        page.kind === "markdown" && page.headings.some((heading) => heading.text === "Start"),
      ).toBe(true);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("names the plugin and route when transformPageData throws", async () => {
    const site = {
      ...baseSite,
      plugins: resolveRegisteredPlugins({
        ...baseSite,
        plugins: [
          {
            name: "boom",
            transformPageData() {
              throw new Error("nope");
            },
          },
        ],
      } as SiteConfig),
    } as SiteConfig;
    const page: PageView = {
      kind: "markdown",
      html: "<p>Ready</p>",
      meta: {},
      headings: [],
    };
    await expect(
      prepareRoutePage(site, "/guide", page, undefined, ["/guide"], BUILD_PAGE_PIPELINE),
    ).rejects.toThrow('preactpress plugin "boom": transformPageData failed for /guide: nope');
  });

  it("renders the Button reference the same way in dev and production", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-button-"));
    try {
      await init(root);
      await fs.writeFile(
        path.join(root, "components.md"),
        '---\ntitle: Components\ndescription: Button props\n---\n\n## Button\n\n<ComponentReference component="Button" />\n',
      );
      await fs.writeFile(
        path.join(root, ".preactpress/config.ts"),
        `import { defineConfig } from "@kamod-ch/preactpress/config";
import { componentReferencePlugin } from ${JSON.stringify(pluginEntry)};

export default defineConfig({
  markdown: { html: true },
  srcExclude: ["README.md"],
  site: { title: "Components", description: "Button props" },
  plugins: [
    componentReferencePlugin({
      tsconfig: ${JSON.stringify(buttonTsconfig)},
      catalog: [
        { component: "Button", source: ${JSON.stringify(buttonSource)}, exportName: "Button" },
      ],
    }),
  ],
});
`,
      );

      const devSite = await resolveConfig(root, "serve", "development");
      const buildSite = await resolveConfig(root, "build", "production");
      const file = {
        route: "/components",
        file: path.join(root, "components.md"),
        kind: "markdown" as const,
      };
      const blank: PageView = {
        kind: "markdown",
        html: "",
        title: "Components",
        meta: {},
        headings: [],
      };
      const devPage = await prepareRoutePage(
        devSite,
        "/components",
        blank,
        file,
        ["/components"],
        DEV_PAGE_PIPELINE,
      );
      const builtPage = await prepareRoutePage(
        buildSite,
        "/components",
        blank,
        file,
        ["/components"],
        BUILD_PAGE_PIPELINE,
      );
      expect(devPage.kind).toBe("markdown");
      expect(builtPage.kind).toBe("markdown");
      if (devPage.kind !== "markdown" || builtPage.kind !== "markdown") return;
      expect(devPage.html).toBe(builtPage.html);
      expect(devPage.html).toContain("pp-component-reference");
      expect(devPage.html).toContain(">variant<");
      expect(devPage.tags).toEqual(builtPage.tags);
      expect(devPage.tags).toContain("variant");
      expect(devPage.headings).toEqual(builtPage.headings);

      await build(root);
      const html = await fs.readFile(path.join(root, "dist/components/index.html"), "utf8");
      const search = JSON.parse(
        await fs.readFile(path.join(root, "dist/preactpress-search.json"), "utf8"),
      ) as Array<{ route: string; tags: string[] }>;
      const entry = search.find((item) => item.route === "/components");
      expect(html).toContain("pp-component-reference");
      expect(html).toContain(">variant<");
      expect(entry?.tags).toEqual(devPage.tags);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  }, 30_000);
});
