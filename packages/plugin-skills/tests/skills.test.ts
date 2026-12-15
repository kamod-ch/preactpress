import fs from "node:fs/promises";
import fssync from "node:fs";
import os from "node:os";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { generateSkills } from "../src/index.js";

const verified = `import { Button } from "@fixture/ui";

export function Demo() {
  return <Button variant="solid">Save</Button>;
}
`;

const catalog = {
  version: 1,
  catalog: {
    version: 1,
    components: [
      {
        id: "ui#Button",
        name: "Button",
        packageName: "@fixture/ui",
        version: "1.2.3",
        route: "/components/button",
        importFrom: "@fixture/ui",
        props: [{ name: "variant", type: '"solid"', required: false, defaultValue: "solid" }],
        examples: [{ id: "basic", source: verified }],
        variants: ["solid"],
        incomplete: [],
      },
      {
        id: "ui#Badge",
        name: "Badge",
        packageName: "@fixture/ui",
        version: "1.2.3",
        route: "/components/badge",
        importFrom: "@fixture/ui",
        props: [{ name: "tone", type: "string" }],
        examples: [{ id: "fragment", source: '<Badge tone="info" />' }],
        variants: [],
        incomplete: ["example"],
      },
    ],
  },
};

describe("plugin-skills", () => {
  it("writes a mini kit, keeps a missing example as text, and matches a second run", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-skills-"));
    try {
      const indexPath = path.join(root, "context.json");
      const outDir = path.join(root, "skills");
      await fs.writeFile(indexPath, JSON.stringify(catalog), "utf8");
      const first = await generateSkills({ indexPath, outDir });
      const second = await generateSkills({ indexPath, outDir });
      expect(first.conflicts).toEqual([]);
      expect(second.files).toEqual(first.files);
      const skill = await fs.readFile(path.join(outDir, "fixture-ui", "SKILL.md"), "utf8");
      expect(skill).toContain("name: fixture-ui");
      expect(skill).toContain("description:");
      expect(skill).toContain("generated: preactpress");
      expect(skill).toContain("1.2.3");
      expect(skill).toContain("Badge: No verified example is available.");
      const badge = await fs.readFile(
        path.join(outDir, "fixture-ui", "references", "badge.md"),
        "utf8",
      );
      expect(badge).toContain("No verified example is available.");
      expect(badge).toContain("<Badge");
      await expect(
        fs.access(path.join(outDir, "fixture-ui", "examples", "badge.tsx")),
      ).rejects.toThrow();
      const example = await fs.readFile(
        path.join(outDir, "fixture-ui", "examples", "button.tsx"),
        "utf8",
      );
      expect(example).toContain('from "@fixture/ui"');
      const preview = await generateSkills({
        indexPath,
        outDir: path.join(root, "preview"),
        dryRun: true,
      });
      expect(preview.files["fixture-ui/SKILL.md"]).toBe(skill);
      await expect(fs.access(path.join(root, "preview"))).rejects.toThrow();

      const manual = path.join(root, "manual");
      await fs.mkdir(path.join(manual, "fixture-ui"), { recursive: true });
      const handwritten = "---\nname: fixture-ui\ndescription: Hand written.\n---\n\n# Mine\n";
      await fs.writeFile(path.join(manual, "fixture-ui", "SKILL.md"), handwritten, "utf8");
      const conflict = await generateSkills({ indexPath, outDir: manual });
      expect(conflict.conflicts).toEqual(["fixture-ui/SKILL.md"]);
      expect(await fs.readFile(path.join(manual, "fixture-ui", "SKILL.md"), "utf8")).toBe(
        handwritten,
      );
      await expect(
        generateSkills({
          indexPath,
          outDir: path.join(os.homedir(), ".cursor", "skills-preactpress-test"),
        }),
      ).rejects.toThrow(/Refusing/);

      expect(typecheck(example)).toBe(true);
      const again = await fs.readFile(path.join(outDir, "fixture-ui", "SKILL.md"), "utf8");
      expect(Buffer.from(again).equals(Buffer.from(skill))).toBe(true);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});

function typecheck(source: string): boolean {
  const directory = fssync.mkdtempSync(path.join(os.tmpdir(), "preactpress-skill-ts-"));
  try {
    const example = path.join(directory, "button.tsx");
    fssync.writeFileSync(example, source, "utf8");
    fssync.mkdirSync(path.join(directory, "node_modules", "@fixture", "ui"), { recursive: true });
    fssync.writeFileSync(
      path.join(directory, "node_modules", "@fixture", "ui", "index.d.ts"),
      'export function Button(props: { variant?: "solid"; children?: unknown }): null;\n',
      "utf8",
    );
    fssync.writeFileSync(
      path.join(directory, "node_modules", "@fixture", "ui", "package.json"),
      JSON.stringify({ name: "@fixture/ui", version: "1.2.3", types: "index.d.ts" }),
      "utf8",
    );
    const host = ts.createCompilerHost({
      strict: true,
      jsx: ts.JsxEmit.Preserve,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      target: ts.ScriptTarget.ES2022,
    });
    const program = ts.createProgram({
      rootNames: [example],
      options: {
        strict: true,
        jsx: ts.JsxEmit.Preserve,
        noEmit: true,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        target: ts.ScriptTarget.ES2022,
      },
      host,
    });
    return (
      program.getSemanticDiagnostics().length === 0 &&
      program.getSyntacticDiagnostics().length === 0
    );
  } finally {
    fssync.rmSync(directory, { recursive: true, force: true });
  }
}
