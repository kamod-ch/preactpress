import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { mergeCatalog } from "../src/node/aiCatalog.js";
import { componentReferencePlugin } from "../packages/plugin-component-reference/src/index.js";
import { openapiPlugin } from "../packages/plugin-openapi/src/index.js";
import { typedocPlugin } from "../packages/plugin-typedoc/src/index.js";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function context(root: string, srcDir: string) {
  return {
    root,
    outDir: path.join(root, "dist"),
    command: "build" as const,
    mode: "production" as const,
    logger: { info() {}, warn() {} },
    config: {
      root,
      srcDir,
      cacheDir: path.join(srcDir, ".cache"),
      configDir: path.join(srcDir, ".preactpress"),
    },
  };
}

describe("plugin catalog contributions", () => {
  it("merges TypeDoc, OpenAPI, and a UI kit without dropping either Button or add", async () => {
    const scratch = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-catalog-"));
    try {
      const typedocRoot = path.join(repo, "packages/plugin-typedoc/fixtures/sample-lib");
      const openapiRoot = path.join(repo, "packages/plugin-openapi/fixtures/kamod-tasks");
      const uiRoot = path.join(repo, "packages/plugin-component-reference/fixtures/ui-kit");
      const typedoc = typedocPlugin({
        entries: ["src/index.ts", "src/geometry.ts"],
        output: "reference/api",
        tsconfig: "tsconfig.json",
        includePrivate: false,
        cache: false,
      });
      const openapi = openapiPlugin({ input: "openapi.yaml", route: "/api", cache: false });
      const reference = componentReferencePlugin({
        tsconfig: "tsconfig.json",
        catalog: [{ source: "src/Button.tsx", exportName: "Button" }],
      });
      const typedocCatalog = await typedoc.collectAiCatalog?.(
        context(typedocRoot, path.join(scratch, "typedoc")) as never,
      );
      const openapiCatalog = await openapi.collectAiCatalog?.(
        context(openapiRoot, path.join(scratch, "openapi")) as never,
      );
      const componentCatalog = await reference.collectAiCatalog?.(
        context(uiRoot, path.join(scratch, "ui")) as never,
      );
      const merged = mergeCatalog([
        typedocCatalog ?? {},
        openapiCatalog ?? {},
        componentCatalog ?? {},
        {
          components: [
            {
              id: "other#Button",
              name: "Button",
              packageName: "other",
              props: [],
              examples: [],
            },
          ],
        },
      ]);
      expect(merged.version).toBe(1);
      expect(
        merged.symbols.some((symbol) => symbol.name === "add" && symbol.packageName === "typedoc"),
      ).toBe(true);
      expect(merged.symbols.some((symbol) => symbol.name === "listProjects")).toBe(true);
      expect(
        merged.components.some(
          (component) =>
            component.name === "Button" && component.packageName === "component-reference",
        ),
      ).toBe(true);
      expect(merged.ambiguousNames).toContain("Button");
      expect(merged.symbols.some((symbol) => symbol.name.toLowerCase().includes("secret"))).toBe(
        false,
      );
      const again = mergeCatalog([
        typedocCatalog ?? {},
        openapiCatalog ?? {},
        componentCatalog ?? {},
      ]);
      expect(JSON.stringify(again)).toBe(
        JSON.stringify(
          mergeCatalog([typedocCatalog ?? {}, openapiCatalog ?? {}, componentCatalog ?? {}]),
        ),
      );
      const hidden = mergeCatalog(
        [
          {
            components: [
              {
                id: "x#Hidden",
                name: "Hidden",
                packageName: "x",
                route: "/private",
                props: [],
                examples: [],
              },
            ],
          },
        ],
        new Set(["/keep"]),
      );
      expect(hidden.components).toEqual([]);
    } finally {
      await fs.rm(scratch, { recursive: true, force: true });
    }
  }, 60_000);

  it("keeps an empty catalog when no plugin contributes", () => {
    const catalog = mergeCatalog([]);
    expect(catalog).toEqual({
      version: 1,
      symbols: [],
      components: [],
      tokens: [],
      ambiguousNames: [],
    });
  });
});
