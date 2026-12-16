import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { build } from "../src/node/build.js";
import { scanAllContentFiles } from "../src/node/content.js";
import { resolveConfigForBuild } from "../src/node/config.js";
import { init } from "../src/node/init.js";
import {
  collectDependencies,
  formatBuildReport,
  planIncrementalBuild,
  writeIncrementalGraph,
  type BuildReport,
} from "../src/node/incrementalGraph.js";

async function enableIncremental(root: string): Promise<void> {
  const configPath = path.join(root, ".preactpress", "config.ts");
  const source = await fs.readFile(configPath, "utf8");
  if (source.includes("incremental:")) return;
  await fs.writeFile(
    configPath,
    source.replace(
      "export default defineConfig({",
      "export default defineConfig({\n  build: { incremental: true },",
    ),
  );
}

describe("incremental dependency graph", () => {
  it("treats dynamic and package MDX imports as unknown and keeps relative includes", () => {
    expect(collectDependencies('import("somewhere")', "mdx").unknown).toBe(true);
    expect(collectDependencies('import Button from "preact"', "mdx").unknown).toBe(true);
    expect(collectDependencies('import Note from "./Note.mdx"', "mdx")).toEqual({
      dependencies: ["./Note.mdx"],
      unknown: false,
    });
    expect(
      collectDependencies("<!--@include: ../partials/note.md -->\n<<< ./sample.ts", "markdown"),
    ).toEqual({
      dependencies: ["../partials/note.md", "./sample.ts"],
      unknown: false,
    });
  });

  it("refuses to describe a partial write skip as a faster build", () => {
    const report: BuildReport = {
      mode: "partial",
      reason: "one or more pages changed",
      cacheHits: 2,
      renderedPages: 1,
      phases: { viteMs: 10, markdownMs: 1, ssrMs: 2, hashingMs: 1, writeMs: 1, exportsMs: 1 },
      peakRssMb: 1,
      skippedVite: false,
    };
    expect(formatBuildReport(report)).toContain(
      "vite ran; do not treat skipped writes as a faster build",
    );
    expect(formatBuildReport({ ...report, skippedVite: true, mode: "reuse" })).toContain(
      "vite was not started",
    );
  });

  it("keeps translation drafts out of the content scan", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-drafts-"));
    try {
      await init(root);
      const draft = path.join(root, ".preactpress", "i18n-drafts", "de", "guide.md");
      await fs.mkdir(path.dirname(draft), { recursive: true });
      await fs.writeFile(draft, "---\ndraft: true\n---\n\n# Entwurf\n");
      const files = await scanAllContentFiles(await resolveConfigForBuild(root));
      expect(files.some((file) => file.file.includes("i18n-drafts"))).toBe(false);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("decides a hit before rendering when outputs already exist", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-plan-"));
    try {
      await init(root);
      await enableIncremental(root);
      await fs.mkdir(path.join(root, "partials"), { recursive: true });
      await fs.writeFile(path.join(root, "partials", "note.md"), "Shared note\n");
      const indexPath = path.join(root, "index.md");
      const index = await fs.readFile(indexPath, "utf8");
      await fs.writeFile(indexPath, `${index}\n<!--@include: ./partials/note.md -->\n`);

      const site = await resolveConfigForBuild(root);
      const first = await planIncrementalBuild(site, undefined);
      expect(first.mode).toBe("full");
      expect(first.reason).toBe("no previous graph");

      first.graph.clientFile = "assets/main.js";
      await fs.mkdir(path.join(root, "dist", "assets"), { recursive: true });
      await fs.writeFile(path.join(root, "dist", "assets", "main.js"), "console.log(1)\n");
      for (const node of Object.values(first.graph.routes)) {
        const file = path.join(root, "dist", node.htmlPath);
        await fs.mkdir(path.dirname(file), { recursive: true });
        await fs.writeFile(file, "<html></html>");
      }
      await writeIncrementalGraph(site.cacheDir, first.graph);

      const reuse = await planIncrementalBuild(await resolveConfigForBuild(root), first.graph);
      expect(reuse.mode).toBe("reuse");
      expect(reuse.reason).toBe("dependency graph and outputs match");

      await fs.writeFile(path.join(root, "partials", "note.md"), "Shared note changed\n");
      const shared = await planIncrementalBuild(await resolveConfigForBuild(root), first.graph);
      expect(shared.mode).toBe("partial");
      expect(shared.dirty).toContain("/");

      const configPath = path.join(root, ".preactpress", "config.ts");
      const config = await fs.readFile(configPath, "utf8");
      await fs.writeFile(configPath, config.replace('text: "About"', 'text: "About us"'));
      const layout = await planIncrementalBuild(await resolveConfigForBuild(root), first.graph);
      expect(layout.mode).toBe("full");
      expect(layout.reason).toContain("layout, navigation, base, or plugin configuration");

      await fs.writeFile(configPath, config);
      await fs.rm(path.join(root, "about.md"));
      const removed = await planIncrementalBuild(await resolveConfigForBuild(root), first.graph);
      expect(removed.mode).toBe("partial");
      expect(removed.reason).toBe("a route was added or removed");
      expect(removed.graph.routes["/about"]).toBeUndefined();

      await fs.writeFile(
        configPath,
        config.replace(
          "export default defineConfig({",
          'export default defineConfig({\n  plugins: [{ name: "test:touch", transformPageData: (page) => page }],',
        ),
      );
      const plugin = await planIncrementalBuild(await resolveConfigForBuild(root), first.graph);
      expect(plugin.mode).toBe("full");
      expect(plugin.reason).toContain("not reproducible");

      await fs.writeFile(configPath, config);
      await fs.writeFile(
        path.join(root, "dynamic.mdx"),
        'export const value = import("left-unknown")\n',
      );
      const unknown = await planIncrementalBuild(await resolveConfigForBuild(root), first.graph);
      expect(unknown.mode).toBe("full");
      expect(unknown.reason).toContain("MDX import");

      await fs.rm(path.join(root, "dynamic.mdx"));
      const based = await resolveConfigForBuild(root);
      based.site.base = "/docs/";
      const basePlan = await planIncrementalBuild(based, first.graph);
      expect(basePlan.mode).toBe("full");
      expect(basePlan.reason).toContain("base");
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  }, 30_000);

  it("reuses an unchanged production build and keeps edited page text", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-incr-"));
    const previousClock = process.env.PREACTPRESS_CLOCK;
    process.env.PREACTPRESS_CLOCK = "2026-12-15T00:00:00.000Z";
    try {
      await init(root);
      await enableIncremental(root);
      await build(root);
      const before = await fs.readFile(path.join(root, "dist", "about", "index.html"));
      const guide = await fs.readFile(
        path.join(root, "dist", "guide", "first-five-minutes", "index.html"),
      );
      await build(root);
      const reportPath = path.join(root, "node_modules", ".preactpress", "build-report.json");
      const report = JSON.parse(await fs.readFile(reportPath, "utf8")) as BuildReport;
      expect(report.mode).toBe("reuse");
      expect(report.skippedVite).toBe(true);
      expect(formatBuildReport(report)).toContain("vite was not started");
      expect(await fs.readFile(path.join(root, "dist", "about", "index.html"))).toEqual(before);

      const aboutPath = path.join(root, "about.md");
      const about = await fs.readFile(aboutPath, "utf8");
      await fs.writeFile(aboutPath, about.replace("About us", "About the team"));
      await build(root);
      const edited = await fs.readFile(path.join(root, "dist", "about", "index.html"), "utf8");
      const guideAfter = await fs.readFile(
        path.join(root, "dist", "guide", "first-five-minutes", "index.html"),
      );
      const partial = JSON.parse(await fs.readFile(reportPath, "utf8")) as BuildReport;
      expect(edited).toContain("About the team");
      expect(guideAfter.equals(guide) || guideAfter.includes("Your first 5 minutes")).toBe(true);
      expect(partial.skippedVite).toBe(false);
      expect(formatBuildReport(partial)).toContain(
        "vite ran; do not treat skipped writes as a faster build",
      );
      expect(partial.renderedPages).toBeGreaterThan(0);
    } finally {
      if (previousClock === undefined) delete process.env.PREACTPRESS_CLOCK;
      else process.env.PREACTPRESS_CLOCK = previousClock;
      await fs.rm(root, { recursive: true, force: true });
    }
  }, 90_000);
});
