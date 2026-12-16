import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { build } from "../src/node/build.js";
import { applySiteBaseOverride } from "../src/node/config.js";
import { absoluteFileUrl, absoluteUrl, collectHeadTags } from "../src/node/html.js";
import { init } from "../src/node/init.js";
import type { SiteConfig } from "../src/node/siteConfig.js";
import { resolveSiteConfig } from "../src/node/resolveSiteConfig.js";
import {
  SiteAddressConflictError,
  filePublicPath,
  pagePublicPath,
  resolveSiteAddress,
  withBase,
} from "../src/shared/url.js";

const logger = { info() {}, warn() {}, error() {}, warnOnce() {}, hasWarned: false };

describe("public urls", () => {
  it("prefixes an internal path once for any base", () => {
    expect(withBase("/team-docs", "/guide/getting-started")).toBe(
      "/team-docs/guide/getting-started",
    );
    expect(withBase("/team-docs", "/team-docs/guide/getting-started")).toBe(
      "/team-docs/guide/getting-started",
    );
    expect(withBase("/team-docs", "#interactive-demo")).toBe("#interactive-demo");
    expect(withBase("/team-docs", "?q=1")).toBe("?q=1");
    expect(withBase("/team-docs", "guide/local")).toBe("guide/local");
    expect(withBase("/team-docs", "mailto:docs@example.com")).toBe("mailto:docs@example.com");
    expect(withBase("/team-docs", "//cdn.example.com/app.js")).toBe("//cdn.example.com/app.js");
    expect(withBase("/team-docs", "https://example.com/docs")).toBe("https://example.com/docs");
    expect(withBase("/preactpress/", "/preactpress-in-30-seconds.mp4")).toBe(
      "/preactpress/preactpress-in-30-seconds.mp4",
    );
  });

  it("keeps page routes and files distinct", () => {
    expect(pagePublicPath("/preactpress", "/")).toBe("/preactpress/");
    expect(pagePublicPath("/preactpress", "/guide/v1.2")).toBe("/preactpress/guide/v1.2/");
    expect(pagePublicPath("/", "/guide/start?x=1#y")).toBe("/guide/start/?x=1#y");
    expect(pagePublicPath("/manual/v1", "/guide/start", false)).toBe("/manual/v1/guide/start.html");
    expect(filePublicPath("/preactpress", "/sitemap.xml")).toBe("/preactpress/sitemap.xml");
    expect(filePublicPath("/preactpress", "/api/context.json")).toBe(
      "/preactpress/api/context.json",
    );
    expect(filePublicPath("/", "/assets/main.js")).toBe("/assets/main.js");
  });

  it("uses the project path once and rejects conflicts", () => {
    expect(
      resolveSiteAddress({ url: "https://kamod-ch.github.io", base: "/preactpress/" }),
    ).toEqual({
      url: "https://kamod-ch.github.io",
      base: "/preactpress",
    });
    expect(resolveSiteAddress({ url: "https://example.com/docs/" })).toEqual({
      url: "https://example.com",
      base: "/docs",
    });
    expect(resolveSiteAddress({ url: "https://example.com/docs", base: "/docs" })).toEqual({
      url: "https://example.com",
      base: "/docs",
    });
    expect(() => resolveSiteAddress({ url: "https://example.com/docs", base: "/manual" })).toThrow(
      SiteAddressConflictError,
    );
  });

  it("lets the CLI base override the configured base", () => {
    const config = resolveSiteConfig(
      {
        site: { title: "Docs", url: "https://kamod-ch.github.io", base: "/preactpress" },
      },
      { root: process.cwd(), configDir: process.cwd(), logger: logger as never },
    );
    applySiteBaseOverride(config, "/manual/v1/");
    expect(absoluteUrl(config, "/")).toBe("https://kamod-ch.github.io/manual/v1/");
    expect(absoluteFileUrl(config, "/sitemap.xml")).toBe(
      "https://kamod-ch.github.io/manual/v1/sitemap.xml",
    );
  });

  it("renders the GitHub Pages canonical exactly once", async () => {
    const site = {
      site: {
        title: "PreactPress",
        description: "Docs",
        base: "/preactpress",
        lang: "en",
        url: "https://kamod-ch.github.io",
      },
      cleanUrls: true,
      head: [],
      build: { sitemap: true, robots: true, feed: false, incremental: false },
    } as SiteConfig;
    const head = await collectHeadTags({
      site,
      route: "/",
      title: "PreactPress",
      description: "Docs",
    });
    expect(head).toContain('rel="canonical" href="https://kamod-ch.github.io/preactpress/"');
    expect(head).not.toContain("/preactpress/preactpress/");
  });

  it("writes finished files for /, /preactpress/, and /manual/v1/", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-bases-"));
    try {
      await init(root);
      const configPath = path.join(root, ".preactpress", "config.ts");
      const config = await fs.readFile(configPath, "utf8");
      await fs.writeFile(
        configPath,
        config.replace(
          'description: "A simple static site built with PreactPress",',
          'description: "A simple static site built with PreactPress",\n    url: "https://kamod-ch.github.io",',
        ),
      );
      await fs.writeFile(
        path.join(root, "guide", "v1.2.md"),
        "---\ntitle: Versioned\n---\n\nA route whose name contains a dot.\n",
      );

      const cases = [
        {
          base: "/",
          home: "https://kamod-ch.github.io/",
          pageUrl: "https://kamod-ch.github.io/guide/v1.2/",
          page: "guide/v1.2/index.html",
        },
        {
          base: "/preactpress/",
          home: "https://kamod-ch.github.io/preactpress/",
          pageUrl: "https://kamod-ch.github.io/preactpress/guide/v1.2/",
          page: "guide/v1.2/index.html",
        },
        {
          base: "/manual/v1/",
          home: "https://kamod-ch.github.io/manual/v1/index.html",
          pageUrl: "https://kamod-ch.github.io/manual/v1/guide/v1.2.html",
          page: "guide/v1.2.html",
          cleanUrls: false,
        },
      ];

      for (const item of cases) {
        let source = await fs.readFile(configPath, "utf8");
        source = source.replace(/\n  cleanUrls: false,/, "");
        if (item.cleanUrls === false) {
          source = source.replace(
            "export default defineConfig({\n",
            "export default defineConfig({\n  cleanUrls: false,\n",
          );
        }
        await fs.writeFile(configPath, source);
        await build(root, { base: item.base });
        const index = await fs.readFile(path.join(root, "dist", "index.html"), "utf8");
        const page = await fs.readFile(path.join(root, "dist", item.page), "utf8");
        const robots = await fs.readFile(path.join(root, "dist", "robots.txt"), "utf8");
        const sitemap = await fs.readFile(path.join(root, "dist", "sitemap.xml"), "utf8");
        const prefix = item.base === "/" ? "" : item.base.replace(/\/$/, "");
        expect(index).toContain(`rel="canonical" href="${item.home}"`);
        expect(page).toContain(`rel="canonical" href="${item.pageUrl}"`);
        expect(page).not.toContain("/preactpress/preactpress/");
        expect(robots).toContain(`Sitemap: https://kamod-ch.github.io${prefix}/sitemap.xml\n`);
        expect(robots).not.toContain("sitemap.xml/");
        expect(sitemap).not.toMatch(/\.xml\//);
        expect(index).toContain(`${prefix}/assets/`);
        expect(index).not.toMatch(/assets\/main-[^"]+\.js\//);
      }
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  }, 60_000);
});
