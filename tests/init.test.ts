import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  InitConflictError,
  ensurePreactpressLinked,
  init,
  peerRangeSatisfied,
  rewriteStarterDependencies,
} from "../src/node/init.js";
import { PACKAGE_ROOT } from "../src/node/packageRoot.js";

const PACKAGE_NAME = "@kamod-ch/preactpress";

describe("init", () => {
  it("links a file: devDependency when node_modules is missing", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-link-"));
    try {
      const rel = path.relative(root, PACKAGE_ROOT);
      const spec = rel.startsWith(".") ? `file:${rel}` : `file:./${rel}`;
      await fs.writeFile(
        path.join(root, "package.json"),
        JSON.stringify({
          devDependencies: { [PACKAGE_NAME]: spec },
        }),
      );
      await ensurePreactpressLinked(root);
      const linked = await fs.readlink(path.join(root, "node_modules", "@kamod-ch", "preactpress"));
      expect(path.resolve(path.join(root, "node_modules", "@kamod-ch"), linked)).toBe(PACKAGE_ROOT);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("scaffolds the minimal starter without build artifacts or workspace deps", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-init-"));
    try {
      const result = await init(root, { linkLocal: true });

      await expect(fs.access(path.join(root, "index.md"))).resolves.toBeUndefined();
      await expect(fs.access(path.join(root, "README.md"))).resolves.toBeUndefined();
      await expect(
        fs.access(path.join(root, "guide", "first-five-minutes.md")),
      ).resolves.toBeUndefined();
      await expect(fs.access(path.join(root, "about.md"))).resolves.toBeUndefined();
      await expect(fs.access(path.join(root, "de"))).rejects.toThrow();
      await expect(fs.access(path.join(root, "interactive.mdx"))).rejects.toThrow();
      await expect(
        fs.access(path.join(root, ".preactpress", "config.ts")),
      ).resolves.toBeUndefined();
      await expect(fs.access(path.join(root, "dist"))).rejects.toThrow();
      const linked = await fs.readlink(path.join(root, "node_modules", "@kamod-ch", "preactpress"));
      expect(path.resolve(path.join(root, "node_modules", "@kamod-ch"), linked)).toBe(PACKAGE_ROOT);
      await expect(fs.access(path.join(root, "pnpm-lock.yaml"))).rejects.toThrow();

      const pkg = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8")) as {
        devDependencies: Record<string, string>;
      };
      const toolPkg = JSON.parse(
        await fs.readFile(path.join(PACKAGE_ROOT, "package.json"), "utf8"),
      ) as { version: string };

      expect(pkg.devDependencies[PACKAGE_NAME]).toBe(`^${toolPkg.version}`);
      expect(pkg.devDependencies.preactpress).toBeUndefined();
      expect(result.preactpressVersion).toBe(toolPkg.version);
      expect(result.root).toBe(root);
      expect(result.template).toBe("default");
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("scaffolds the docs template on request", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-init-docs-"));
    try {
      const result = await init(root, { template: "docs", linkLocal: true });

      await expect(fs.access(path.join(root, "de", "index.md"))).resolves.toBeUndefined();
      await expect(fs.access(path.join(root, "interactive.mdx"))).resolves.toBeUndefined();
      await expect(fs.access(path.join(root, "markdown-examples.md"))).resolves.toBeUndefined();

      const pkg = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8")) as {
        devDependencies: Record<string, string>;
      };
      const toolPkg = JSON.parse(
        await fs.readFile(path.join(PACKAGE_ROOT, "package.json"), "utf8"),
      ) as { version: string };

      expect(pkg.devDependencies[PACKAGE_NAME]).toBe(`^${toolPkg.version}`);
      expect(pkg.devDependencies["@preactpress/plugin-mermaid"]).toMatch(/^\^/);
      expect(pkg.devDependencies["@preactpress/plugin-playground"]).toMatch(/^\^/);
      expect(Object.values(pkg.devDependencies).some((spec) => spec.startsWith("file:"))).toBe(
        false,
      );
      await expect(
        fs.access(
          path.join(root, "node_modules", "@preactpress", "plugin-mermaid", "package.json"),
        ),
      ).resolves.toBeUndefined();
      await expect(
        fs.access(
          path.join(root, "node_modules", "@preactpress", "plugin-playground", "package.json"),
        ),
      ).resolves.toBeUndefined();
      expect(result.preactpressVersion).toBe(toolPkg.version);
      expect(result.root).toBe(root);
      expect(result.template).toBe("docs");
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("scaffolds the hono template on request", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-init-hono-"));
    try {
      const result = await init(root, { template: "hono", linkLocal: true });

      await expect(fs.access(path.join(root, "index.mdx"))).resolves.toBeUndefined();
      await expect(fs.access(path.join(root, "de", "index.mdx"))).resolves.toBeUndefined();
      await expect(
        fs.access(path.join(root, ".preactpress", "theme", "Layout.tsx")),
      ).resolves.toBeUndefined();
      await expect(
        fs.access(path.join(root, ".preactpress", "theme", "hono.css")),
      ).resolves.toBeUndefined();
      const linked = await fs.readlink(path.join(root, "node_modules", "@kamod-ch", "preactpress"));
      expect(path.resolve(path.join(root, "node_modules", "@kamod-ch"), linked)).toBe(PACKAGE_ROOT);
      await expect(fs.access(path.join(root, "pnpm-lock.yaml"))).rejects.toThrow();

      const pkg = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8")) as {
        devDependencies: Record<string, string>;
      };
      const toolPkg = JSON.parse(
        await fs.readFile(path.join(PACKAGE_ROOT, "package.json"), "utf8"),
      ) as { version: string };

      expect(pkg.devDependencies[PACKAGE_NAME]).toBe(`^${toolPkg.version}`);
      expect(result.preactpressVersion).toBe(toolPkg.version);
      expect(result.root).toBe(root);
      expect(result.template).toBe("hono");
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("scaffolds the magazine template on request", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-init-magazine-"));
    try {
      const result = await init(root, { template: "magazine", linkLocal: true });

      await expect(fs.access(path.join(root, "index.mdx"))).resolves.toBeUndefined();
      await expect(fs.access(path.join(root, "index.data.ts"))).resolves.toBeUndefined();
      await expect(fs.access(path.join(root, "article-tech.mdx"))).resolves.toBeUndefined();
      await expect(
        fs.access(path.join(root, ".preactpress", "theme", "Layout.tsx")),
      ).resolves.toBeUndefined();
      await expect(
        fs.access(path.join(root, ".preactpress", "theme", "magazine.css")),
      ).resolves.toBeUndefined();
      await expect(fs.access(path.join(root, "README.md"))).resolves.toBeUndefined();
      const linked = await fs.readlink(path.join(root, "node_modules", "@kamod-ch", "preactpress"));
      expect(path.resolve(path.join(root, "node_modules", "@kamod-ch"), linked)).toBe(PACKAGE_ROOT);
      await expect(fs.access(path.join(root, "pnpm-lock.yaml"))).rejects.toThrow();

      const pkg = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8")) as {
        devDependencies: Record<string, string>;
      };
      const toolPkg = JSON.parse(
        await fs.readFile(path.join(PACKAGE_ROOT, "package.json"), "utf8"),
      ) as { version: string };

      expect(pkg.devDependencies[PACKAGE_NAME]).toBe(`^${toolPkg.version}`);
      expect(result.preactpressVersion).toBe(toolPkg.version);
      expect(result.root).toBe(root);
      expect(result.template).toBe("magazine");
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("scaffolds the documentation-focused starters", async () => {
    const cases: Array<{
      template: "blog" | "product-docs" | "api-docs" | "saas-docs" | "knowledge-base";
      marker: string;
    }> = [
      { template: "blog", marker: "posts/introducing-preactpress.md" },
      { template: "product-docs", marker: "getting-started.md" },
      { template: "api-docs", marker: "functions/create-client.mdx" },
      { template: "saas-docs", marker: "docs/welcome.md" },
      { template: "knowledge-base", marker: "getting-started/welcome.md" },
    ];
    for (const { template, marker } of cases) {
      const root = await fs.mkdtemp(path.join(os.tmpdir(), `preactpress-init-${template}-`));
      try {
        const result = await init(root, { template, linkLocal: true });
        expect(result.template).toBe(template);
        await expect(fs.access(path.join(root, marker))).resolves.toBeUndefined();
        await expect(
          fs.access(path.join(root, ".preactpress", "config.ts")),
        ).resolves.toBeUndefined();

        const pkg = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8")) as {
          devDependencies: Record<string, string>;
        };
        expect(Object.values(pkg.devDependencies).some((spec) => spec.startsWith("file:"))).toBe(
          false,
        );
      } finally {
        await fs.rm(root, { recursive: true, force: true });
      }
    }
  });

  it("does not link the checkout unless a test asks for it", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-init-user-"));
    try {
      const dry = await init(root, { dryRun: true });
      expect(dry.dryRun).toBe(true);
      expect(dry.planned).toContain(".preactpress/config.ts");
      await expect(fs.access(path.join(root, "index.md"))).rejects.toThrow();
      await init(root);
      await expect(
        fs.lstat(path.join(root, "node_modules", "@kamod-ch", "preactpress")),
      ).rejects.toThrow();
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("leaves an existing project unchanged until force or merge", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-init-existing-"));
    const packageJson = `${JSON.stringify({ name: "keep-me", private: true }, null, 2)}\n`;
    const index = "# keep this page\n";
    try {
      await fs.writeFile(path.join(root, "package.json"), packageJson);
      await fs.writeFile(path.join(root, "index.md"), index);
      await fs.writeFile(path.join(root, ".secret"), "hidden\n");
      await fs.mkdir(path.join(root, "node_modules", "untouched"), { recursive: true });
      await fs.writeFile(path.join(root, "node_modules", "untouched", "keep.txt"), "stay\n");
      await fs.symlink(path.join(root, "package.json"), path.join(root, "link.json"));

      await expect(init(root, { dryRun: true })).rejects.toBeInstanceOf(InitConflictError);
      await expect(fs.readFile(path.join(root, "package.json"), "utf8")).resolves.toBe(packageJson);

      await expect(init(root)).rejects.toBeInstanceOf(InitConflictError);
      await expect(fs.readFile(path.join(root, "package.json"), "utf8")).resolves.toBe(packageJson);
      await expect(fs.readFile(path.join(root, "index.md"), "utf8")).resolves.toBe(index);
      await expect(fs.readFile(path.join(root, ".secret"), "utf8")).resolves.toBe("hidden\n");
      await expect(fs.access(path.join(root, ".preactpress"))).rejects.toThrow();

      await expect(init(root, { force: true, merge: true })).rejects.toThrow(
        /only one of --force or --merge/,
      );

      await init(root, { merge: true });
      await expect(fs.readFile(path.join(root, "index.md"), "utf8")).resolves.toBe(index);
      const merged = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8")) as {
        name: string;
        devDependencies: Record<string, string>;
      };
      expect(merged.name).toBe("keep-me");
      expect(merged.devDependencies[PACKAGE_NAME]).toMatch(/^\^/);
      await expect(
        fs.readFile(path.join(root, "node_modules", "untouched", "keep.txt"), "utf8"),
      ).resolves.toBe("stay\n");

      const forced = await init(root, { force: true });
      expect(forced.template).toBe("default");
      const replaced = await fs.readFile(path.join(root, "index.md"), "utf8");
      expect(replaced).not.toBe(index);
      await expect(fs.readFile(path.join(root, ".secret"), "utf8")).resolves.toBe("hidden\n");
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("rolls back files created before a partial failure", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-init-rollback-"));
    try {
      await expect(init(root, { failAfterWrites: 0 })).rejects.toThrow(/partial write/);
      const entries = await fs.readdir(root);
      expect(entries).toEqual([]);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("reports an unresolved template dependency before copying", async () => {
    const templateDir = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-init-missing-"));
    try {
      await expect(
        rewriteStarterDependencies(
          { devDependencies: { "@missing/plugin": "file:../nope" } },
          "docs",
          templateDir,
          templateDir,
        ),
      ).rejects.toThrow(/@missing\/plugin/);
      expect(peerRangeSatisfied("3.3.1", ">=3.3.2")).toBe(false);
      expect(peerRangeSatisfied("3.3.2", ">=3.3.2")).toBe(true);
    } finally {
      await fs.rm(templateDir, { recursive: true, force: true });
    }
  });

  it("aborts from the current directory when package.json and index.md already exist", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-init-cwd-"));
    const packageJson = '{"name":"cwd-keep"}\n';
    const index = "# cwd keep\n";
    try {
      await fs.writeFile(path.join(root, "package.json"), packageJson);
      await fs.writeFile(path.join(root, "index.md"), index);
      const result = spawnSync(
        process.execPath,
        [path.join(PACKAGE_ROOT, "bin/preactpress.mjs"), "init"],
        { cwd: root, encoding: "utf8" },
      );
      expect(result.status).not.toBe(0);
      expect(await fs.readFile(path.join(root, "package.json"), "utf8")).toBe(packageJson);
      expect(await fs.readFile(path.join(root, "index.md"), "utf8")).toBe(index);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});
