import { execFile } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { PluginError } from "../src/node/pluginTypes.js";
import { normalizePlugins } from "../src/node/pluginRuntime.js";
import { runTransformMarkdown } from "../src/node/pluginTestkit.js";
import {
  PLUGIN_API_VERSION,
  PLUGIN_HOOK_MATRIX,
  assertHookOncePerBuild,
  createContractProbe,
  runProductionPluginPipeline,
} from "../src/node/pluginTestkit.js";

const execFileAsync = promisify(execFile);
const root = path.resolve(import.meta.dirname, "..");

const ORIGINAL_PLUGINS = [
  "@preactpress/plugin-mermaid",
  "@preactpress/plugin-playground",
  "@preactpress/plugin-typedoc",
  "@preactpress/plugin-openapi",
  "@preactpress/plugin-changelog",
  "@preactpress/plugin-component-reference",
];

describe("plugin contract", () => {
  it("runs each build hook once per build and isolates project roots", async () => {
    const probe = createContractProbe();
    const first = await mkdtemp(path.join(tmpdir(), "pp-contract-a-"));
    const second = await mkdtemp(path.join(tmpdir(), "pp-contract-b-"));
    await runProductionPluginPipeline(probe.plugin, first);
    await runProductionPluginPipeline(probe.plugin, second);
    assertHookOncePerBuild(probe.calls, 2);
    expect(probe.roots).toEqual([first, second]);
    expect(probe.calls.indexOf("config")).toBeLessThan(probe.calls.indexOf("buildStart"));
    expect(probe.calls.indexOf("buildStart")).toBeLessThan(probe.calls.indexOf("buildEnd"));
  });

  it("keeps markdown when transformMarkdown returns undefined", async () => {
    const source = "# Kept\n";
    const next = await runTransformMarkdown(
      [{ name: "void-markdown", transformMarkdown() {} }],
      source,
      { route: "/guide", file: "guide.md" },
    );
    expect(next).toBe(source);
  });

  it("wraps an async hook failure in PluginError", async () => {
    const probe = createContractProbe("boom");
    probe.plugin.buildStart = () => Promise.reject(new Error("disk full"));
    await expect(
      runProductionPluginPipeline(probe.plugin, "/tmp/pp-contract-boom"),
    ).rejects.toBeInstanceOf(PluginError);
    await expect(
      runProductionPluginPipeline(probe.plugin, "/tmp/pp-contract-boom"),
    ).rejects.toThrow(/plugin "boom": buildStart failed: disk full/);
  });

  it("orders enforce groups and rejects an incompatible API", () => {
    const ordered = normalizePlugins([
      { name: "later", enforce: "post" },
      { name: "middle" },
      { name: "early", enforce: "pre" },
    ]);
    expect(ordered.map((plugin) => plugin.name)).toEqual(["early", "middle", "later"]);
    expect(() => normalizePlugins([{ name: "future", api: 9 }])).toThrow(
      /incompatible plugin API 9/,
    );
    expect(() => normalizePlugins([{ name: "future", api: 9 }])).toThrow(
      new RegExp(`accepts API ${PLUGIN_API_VERSION}`),
    );
  });

  it("documents every matrix hook and the inactive v4 note", async () => {
    const guide = await readFile(path.join(root, "templates/docs/guide/plugin-api.md"), "utf8");
    for (const phase of PLUGIN_HOOK_MATRIX) {
      expect(guide).toContain(`\`${phase.hook}\``);
    }
    expect(guide).toContain("v4 migration (not active)");
    expect(guide).not.toContain("api: 2");
  });

  it("typechecks the minimal plugin against the packed entry and scans plugin sources", async () => {
    const packagesDir = path.join(root, "packages");
    const names: string[] = [];
    for (const entry of await readdir(packagesDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !entry.name.startsWith("plugin-")) continue;
      const manifest = JSON.parse(
        await readFile(path.join(packagesDir, entry.name, "package.json"), "utf8"),
      ) as { name?: string; private?: boolean };
      if (manifest.private) continue;
      names.push(manifest.name ?? "");
      const sourceDir = path.join(packagesDir, entry.name, "src");
      const files = await collectFiles(sourceDir);
      for (const file of files) {
        const text = await readFile(file, "utf8");
        expect(text, file).not.toMatch(/@kamod-ch\/preactpress\/src/);
        expect(text, file).not.toMatch(/preactpress\/src\/node/);
        expect(text, file).not.toMatch(/from ["'](\.\.\/)+src\//);
      }
    }
    for (const name of ORIGINAL_PLUGINS) expect(names).toContain(name);
    expect(names.length).toBeGreaterThan(ORIGINAL_PLUGINS.length);

    const example = await readFile(path.join(root, "examples/minimal-plugin/src/index.ts"), "utf8");
    expect(example).not.toMatch(/src\/node/);
    expect(example).toContain("@kamod-ch/preactpress/config");

    const dir = await mkdtemp(path.join(tmpdir(), "pp-min-plugin-"));
    await mkdir(path.join(dir, "node_modules/@kamod-ch"), { recursive: true });
    await symlink(root, path.join(dir, "node_modules/@kamod-ch/preactpress"));
    await writeFile(path.join(dir, "package.json"), JSON.stringify({ type: "module" }));
    await writeFile(path.join(dir, "index.ts"), example);
    await writeFile(
      path.join(dir, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          module: "nodenext",
          moduleResolution: "nodenext",
          target: "es2022",
          strict: true,
          noEmit: true,
          skipLibCheck: true,
        },
        files: ["index.ts"],
      }),
    );
    await execFileAsync(path.join(root, "node_modules/typescript/bin/tsc"), ["-p", dir], {
      cwd: dir,
    });
  });
});

async function collectFiles(dir: string): Promise<string[]> {
  const found: string[] = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return found;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await collectFiles(full)));
    else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) found.push(full);
  }
  return found;
}
