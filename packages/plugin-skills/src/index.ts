import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const MARKER = "generated: preactpress";

interface CatalogProp {
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
  description?: string;
}

interface CatalogExample {
  id: string;
  title?: string;
  source: string;
  importFrom?: string;
}

interface CatalogComponent {
  id: string;
  name: string;
  packageName?: string;
  version?: string;
  route?: string;
  importFrom?: string;
  props: CatalogProp[];
  examples: CatalogExample[];
  variants?: string[];
  incomplete?: string[];
}

interface ContextDocument {
  version?: number;
  catalog?: { version?: number; components?: CatalogComponent[] };
}

export interface SkillGenerateResult {
  files: Record<string, string>;
  conflicts: string[];
}

export async function runPluginCommand(argv: {
  _: Array<string | number>;
  out?: string;
  index?: string;
  "dry-run"?: boolean;
}): Promise<number> {
  const sub = String(argv._[1] ?? "");
  if (sub !== "generate") {
    process.stderr.write(
      "preactpress skills generate --out <directory> [--index dist/api/context.json] [--dry-run]\n",
    );
    return sub === "help" || argv._.length === 0 ? 0 : 1;
  }
  if (!argv.out) {
    process.stderr.write(
      "skills generate requires --out. It does not install into a personal agent directory.\n",
    );
    return 1;
  }
  const indexPath = path.resolve(
    argv.index ? String(argv.index) : path.join(process.cwd(), "dist", "api", "context.json"),
  );
  const result = await generateSkills({
    indexPath,
    outDir: path.resolve(String(argv.out)),
    dryRun: argv["dry-run"] === true,
  });
  if (result.conflicts.length > 0) {
    process.stderr.write(
      `Skill files already exist and were left unchanged: ${result.conflicts.join(", ")}\n`,
    );
    return 1;
  }
  if (argv["dry-run"])
    process.stdout.write(`${JSON.stringify(Object.keys(result.files).sort(), null, 2)}\n`);
  return 0;
}

export async function generateSkills(options: {
  indexPath: string;
  outDir: string;
  dryRun?: boolean;
}): Promise<SkillGenerateResult> {
  assertSafeOutput(options.outDir);
  const raw = await fs.readFile(options.indexPath, "utf8");
  const document = JSON.parse(raw) as ContextDocument;
  if (document.version !== 1) throw new Error("Documentation index schema is not supported.");
  const components = [...(document.catalog?.components ?? [])].sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  const byPackage = new Map<string, CatalogComponent[]>();
  for (const component of components) {
    const key = component.packageName ?? "local";
    byPackage.set(key, [...(byPackage.get(key) ?? []), component]);
  }
  const files: Record<string, string> = {};
  const conflicts: string[] = [];
  for (const packageName of [...byPackage.keys()].sort((a, b) => a.localeCompare(b))) {
    const entries = byPackage.get(packageName) ?? [];
    const directory = packageSlug(packageName);
    const skillPath = path.join(directory, "SKILL.md");
    files[skillPath] = skillMarkdown(packageName, entries);
    for (const component of entries) {
      const base =
        component.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "component";
      files[path.join(directory, "references", `${base}.md`)] = referenceMarkdown(component);
      const example = verifiedExample(component);
      if (example)
        files[path.join(directory, "examples", `${base}.tsx`)] = `${example.replace(/\n$/, "")}\n`;
    }
  }
  if (options.dryRun) return { files, conflicts };
  await fs.mkdir(options.outDir, { recursive: true });
  for (const relative of Object.keys(files).sort((a, b) => a.localeCompare(b))) {
    const target = path.join(options.outDir, relative);
    if (relative.endsWith(`${path.sep}SKILL.md`) || relative.endsWith("/SKILL.md")) {
      const conflict = await existingManualSkill(target);
      if (conflict) {
        conflicts.push(relative);
        continue;
      }
    }
  }
  if (conflicts.length > 0) return { files, conflicts };
  for (const [relative, contents] of Object.entries(files)) {
    const target = path.join(options.outDir, relative);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, contents, "utf8");
  }
  return { files, conflicts };
}

function skillMarkdown(packageName: string, components: CatalogComponent[]): string {
  const version = components.find((component) => component.version)?.version ?? "unknown";
  const missing = components
    .filter((component) => !verifiedExample(component))
    .map((component) => component.name);
  const lines = [
    "---",
    `name: ${packageSlug(packageName)}`,
    `description: Components, variants, and known limitations for ${packageName} ${version}.`,
    MARKER,
    "---",
    "",
    `# ${packageName}`,
    "",
    `Package version: ${version}`,
    "",
    "Use the reference files for props and the example files only when they were generated from a verified import.",
    "",
    "## Components",
    "",
  ];
  for (const component of components) {
    const variants = component.variants?.length ? component.variants.join(", ") : "none recorded";
    lines.push(
      `- ${component.name}: variants ${variants}. Source: ${component.route ?? "no page"}`,
    );
  }
  lines.push("", "## Limitations", "");
  if (missing.length === 0) lines.push("Every component has a verified example.");
  else lines.push(...missing.map((name) => `- ${name}: No verified example is available.`));
  lines.push("");
  return lines.join("\n");
}

function referenceMarkdown(component: CatalogComponent): string {
  const lines = [`# ${component.name}`, "", `Source: ${component.route ?? "no page"}`, ""];
  if (component.importFrom) lines.push(`Import: \`${component.importFrom}\``, "");
  if (component.props.length === 0) lines.push("No public props are documented.", "");
  else {
    lines.push("| Prop | Type | Required | Default |", "| --- | --- | --- | --- |");
    for (const prop of [...component.props].sort((a, b) => a.name.localeCompare(b.name))) {
      lines.push(
        `| ${prop.name} | ${prop.type ?? ""} | ${prop.required ? "yes" : "no"} | ${prop.defaultValue ?? ""} |`,
      );
    }
    lines.push("");
  }
  const verified = verifiedExample(component);
  if (!verified) lines.push("No verified example is available.", "");
  for (const example of component.examples) {
    lines.push(
      `## ${example.title ?? example.id}`,
      "",
      "```tsx",
      example.source.replace(/\n$/, ""),
      "```",
      "",
    );
  }
  return `${lines.join("\n").trim()}\n`;
}

function verifiedExample(component: CatalogComponent): string | undefined {
  if (!component.importFrom) return undefined;
  for (const example of component.examples) {
    const source = example.source;
    if (!/\bimport\b/.test(source) && !/\bexport\b/.test(source)) continue;
    if (!source.includes(component.importFrom)) continue;
    if (unknownAttributes(source, component).length > 0) continue;
    return source;
  }
  return undefined;
}

function unknownAttributes(source: string, component: CatalogComponent): string[] {
  const names = new Set(component.props.map((prop) => prop.name));
  const unknown: string[] = [];
  for (const tag of source.matchAll(new RegExp(`<${component.name}\\b([^>]*)>`, "g"))) {
    for (const attribute of tag[1]?.matchAll(/\s(\w+)=/g) ?? []) {
      const name = attribute[1] ?? "";
      if (name && name !== "key" && name !== "ref" && !names.has(name)) unknown.push(name);
    }
  }
  return unknown;
}

async function existingManualSkill(target: string): Promise<boolean> {
  try {
    const current = await fs.readFile(target, "utf8");
    return !current.includes(MARKER);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

function packageSlug(packageName: string): string {
  return (
    packageName
      .replace(/^@/, "")
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "local"
  );
}

function assertSafeOutput(outDir: string): void {
  const resolved = path.resolve(outDir);
  const home = os.homedir();
  for (const directory of [".cursor", ".agents", ".codex"]) {
    const forbidden = path.join(home, directory);
    if (resolved === forbidden || resolved.startsWith(`${forbidden}${path.sep}`)) {
      throw new Error(`Refusing to write skills into ${forbidden}`);
    }
  }
}

export { MARKER };
