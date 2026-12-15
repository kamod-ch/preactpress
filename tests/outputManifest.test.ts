import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { build } from "../src/node/build.js";
import { init } from "../src/node/init.js";
import {
  OUTPUT_MANIFEST_FILE,
  reconcileManagedOutputs,
  sha256,
  type OutputManifest,
} from "../src/node/outputManifest.js";

describe("managed output cleanup", () => {
  it("keeps foreign, edited, and public files and removes only owned stale files", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-manifest-"));
    try {
      const outDir = path.join(root, "dist");
      const publicDir = path.join(root, "public");
      await fs.mkdir(path.join(outDir, "guide"), { recursive: true });
      await fs.mkdir(publicDir, { recursive: true });
      const stale = "stale llms";
      const edited = "edited by hand";
      const foreign = "leave me";
      const published = "from public";
      await fs.writeFile(path.join(outDir, "llms-full-2.txt"), stale, "utf8");
      await fs.writeFile(path.join(outDir, "llms.txt"), edited, "utf8");
      await fs.writeFile(path.join(outDir, "notes.txt"), foreign, "utf8");
      await fs.writeFile(path.join(outDir, "brand.txt"), published, "utf8");
      await fs.writeFile(path.join(publicDir, "brand.txt"), published, "utf8");
      const previous: OutputManifest = {
        version: 1,
        files: {
          "llms-full-2.txt": { sha256: sha256(stale), owner: "ai" },
          "llms.txt": { sha256: sha256("generated"), owner: "ai" },
          "../secret.txt": { sha256: sha256("nope"), owner: "ai" },
          "brand.txt": { sha256: sha256("generated"), owner: "ai" },
        },
      };
      const removed = await reconcileManagedOutputs({
        outDir,
        publicDir,
        previous,
        next: { version: 1, files: {} },
      });
      expect(removed).toEqual(["llms-full-2.txt"]);
      await expect(fs.readFile(path.join(outDir, "llms.txt"), "utf8")).resolves.toBe(edited);
      await expect(fs.readFile(path.join(outDir, "notes.txt"), "utf8")).resolves.toBe(foreign);
      await expect(fs.readFile(path.join(outDir, "brand.txt"), "utf8")).resolves.toBe(published);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("drops stale markdown and search entries on a later build and keeps a foreign file", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-rebuild-"));
    try {
      await init(root, { linkLocal: true });
      await fs.writeFile(
        path.join(root, ".preactpress", "config.ts"),
        `export default {
          site: { title: "Docs", description: "Docs", url: "https://example.com" },
          ai: { llmsTxt: true, llmsFullTxt: true, pageMarkdown: true, contextIndex: true, maxBundleBytes: 800 },
        }`,
        "utf8",
      );
      await fs.writeFile(
        path.join(root, "guide.md"),
        `---\ntitle: Guide\n---\n\n${"Paragraph.\n\n".repeat(40)}`,
        "utf8",
      );
      await build(root);
      const robots = await fs.readFile(path.join(root, "dist", "robots.txt"), "utf8");
      expect(robots).toContain("Sitemap: https://example.com/sitemap.xml\n");
      expect(robots).not.toContain("sitemap.xml/");
      await fs.writeFile(path.join(root, "dist", "notes.txt"), "foreign", "utf8");
      await fs.rm(path.join(root, "guide.md"));
      await fs.rename(path.join(root, "about.md"), path.join(root, "about.mdx"));
      await fs.writeFile(
        path.join(root, ".preactpress", "config.ts"),
        `export default {
          site: { title: "Docs", description: "Docs", url: "https://example.com" },
          ai: false,
          cleanUrls: false,
        }`,
        "utf8",
      );
      await build(root);
      await expect(fs.access(path.join(root, "dist", "guide.md"))).rejects.toThrow();
      await expect(fs.access(path.join(root, "dist", "about.md"))).rejects.toThrow();
      await expect(fs.access(path.join(root, "dist", "guide", "index.html"))).rejects.toThrow();
      await expect(fs.access(path.join(root, "dist", "llms.txt"))).rejects.toThrow();
      await expect(fs.access(path.join(root, "dist", "llms-full.txt"))).rejects.toThrow();
      await expect(fs.access(path.join(root, "dist", "llms-full-2.txt"))).rejects.toThrow();
      await expect(fs.access(path.join(root, "dist", "about.html"))).resolves.toBeUndefined();
      await expect(fs.readFile(path.join(root, "dist", "notes.txt"), "utf8")).resolves.toBe(
        "foreign",
      );
      const search = JSON.parse(
        await fs.readFile(path.join(root, "dist", "preactpress-search.json"), "utf8"),
      ) as Array<{ route: string }>;
      expect(search.some((entry) => entry.route === "/guide")).toBe(false);
      const manifest = JSON.parse(
        await fs.readFile(
          path.join(root, "node_modules", ".preactpress", OUTPUT_MANIFEST_FILE),
          "utf8",
        ),
      );
      expect(manifest.version).toBe(1);
      expect(manifest.files["llms-full-2.txt"]).toBeUndefined();
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  }, 60_000);
});
