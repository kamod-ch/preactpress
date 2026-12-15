import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runAgentCommand, runOptionalPackage } from "../src/node/agentCommands.js";
import { build } from "../src/node/build.js";
import { init } from "../src/node/init.js";

async function site(): Promise<string> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-ai-cli-"));
  await init(root);
  const configPath = path.join(root, ".preactpress", "config.ts");
  const source = await fs.readFile(configPath, "utf8");
  await fs.writeFile(
    configPath,
    source
      .replace(
        'description: "A simple static site built with PreactPress",',
        'description: "A simple static site built with PreactPress",\n    url: "https://example.com",',
      )
      .replace(
        "markdown: {",
        "ai: { llmsTxt: true, llmsFullTxt: true, copyMarkdown: true, contextIndex: true, pageMarkdown: true },\n  markdown: {",
      ),
    "utf8",
  );
  return root;
}

describe("preactpress ai", () => {
  it("prints help for the grouped command", async () => {
    const logs: string[] = [];
    const write = process.stdout.write;
    process.stdout.write = ((chunk: string) => {
      logs.push(String(chunk));
      return true;
    }) as typeof process.stdout.write;
    try {
      expect(await runAgentCommand("ai", { _: ["ai"], help: true })).toBe(0);
    } finally {
      process.stdout.write = write;
    }
    expect(logs.join("")).toContain("generate");
    expect(logs.join("")).toContain("check");
  });

  it("reports a missing export without rebuilding", async () => {
    const root = await site();
    try {
      const errors: string[] = [];
      const write = process.stderr.write;
      process.stderr.write = ((chunk: string) => {
        errors.push(String(chunk));
        return true;
      }) as typeof process.stderr.write;
      try {
        expect(await runAgentCommand("ai", { _: ["ai", "validate", root] })).toBe(1);
      } finally {
        process.stderr.write = write;
      }
      expect(errors.join("")).toContain("Missing AI export");
      await expect(fs.access(path.join(root, "dist", "llms.txt"))).rejects.toThrow();
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("fails on a doubled base, an MDX import leak, and a removed prop anchor", async () => {
    const root = await site();
    try {
      const configPath = path.join(root, ".preactpress", "config.ts");
      const source = await fs.readFile(configPath, "utf8");
      await fs.writeFile(
        configPath,
        source.replace("site: {", 'site: {\n    base: "/docs",'),
        "utf8",
      );
      await fs.mkdir(path.join(root, "dist", "api"), { recursive: true });
      await fs.writeFile(
        path.join(root, "dist", "llms.txt"),
        "https://example.com/docs/docs/guide\n",
        "utf8",
      );
      await fs.writeFile(
        path.join(root, "dist", "api", "context.json"),
        JSON.stringify({
          version: 1,
          pages: [],
          symbols: [],
          components: [],
          catalog: { version: 1, symbols: [], components: [], tokens: [], ambiguousNames: [] },
        }),
        "utf8",
      );
      expect(await runAgentCommand("ai", { _: ["ai", "validate", root] })).toBe(1);

      await fs.writeFile(
        path.join(root, "dist", "llms.txt"),
        "https://example.com/docs/guide\n",
        "utf8",
      );
      await fs.writeFile(
        path.join(root, "examples.mdx"),
        "---\ntitle: Example\n---\n\n# Example\n",
        "utf8",
      );
      await fs.writeFile(
        path.join(root, "dist", "examples.md"),
        "import Secret from './Secret'\n",
        "utf8",
      );
      const context = {
        version: 1,
        pages: [{ route: "/examples", title: "Example" }],
        symbols: [],
        components: [],
        catalog: { version: 1, symbols: [], components: [], tokens: [], ambiguousNames: [] },
      };
      await fs.writeFile(
        path.join(root, "dist", "api", "context.json"),
        JSON.stringify(context),
        "utf8",
      );
      expect(await runAgentCommand("ai", { _: ["ai", "validate", root] })).toBe(1);

      context.catalog.components = [
        {
          id: "ui#Button",
          name: "Button",
          packageName: "ui",
          route: "/examples",
          props: [{ name: "variant" }],
          examples: [],
        },
      ];
      await fs.writeFile(path.join(root, "dist", "examples.md"), "# Example\n", "utf8");
      await fs.writeFile(
        path.join(root, "dist", "api", "context.json"),
        JSON.stringify(context),
        "utf8",
      );
      const logs: string[] = [];
      const write = process.stdout.write;
      process.stdout.write = ((chunk: string) => {
        logs.push(String(chunk));
        return true;
      }) as typeof process.stdout.write;
      let code = 0;
      try {
        code = await runAgentCommand("ai", { _: ["ai", "audit", root], format: "json" });
      } finally {
        process.stdout.write = write;
      }
      expect(code).toBe(1);
      expect(logs.join("")).toContain("ai/components-complete");
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("generate matches a normal build", async () => {
    const root = await site();
    try {
      await build(root);
      const first = await fs.readFile(path.join(root, "dist", "api", "context.json"), "utf8");
      await fs.rm(path.join(root, "dist"), { recursive: true, force: true });
      expect(await runAgentCommand("ai", { _: ["ai", "generate", root] })).toBe(0);
      const second = await fs.readFile(path.join(root, "dist", "api", "context.json"), "utf8");
      expect(second).toBe(first);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  }, 90_000);

  it("reports a missing optional package without failing core", async () => {
    const errors: string[] = [];
    const write = process.stderr.write;
    process.stderr.write = ((chunk: string) => {
      errors.push(String(chunk));
      return true;
    }) as typeof process.stderr.write;
    try {
      expect(await runOptionalPackage("@preactpress/plugin-not-installed", { _: [] })).toBe(1);
    } finally {
      process.stderr.write = write;
    }
    expect(errors.join("")).toContain("not installed");
  });
});
