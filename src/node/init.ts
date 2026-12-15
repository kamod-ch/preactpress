import fs from "node:fs/promises";
import path from "node:path";
import { PACKAGE_ROOT } from "./packageRoot.js";

export interface InitResult {
  root: string;
  preactpressVersion: string;
  template: InitTemplateName;
  dryRun: boolean;
  planned: string[];
}

export const INIT_TEMPLATES = [
  "default",
  "docs",
  "guide",
  "magazine",
  "hono",
  "blog",
  "product-docs",
  "api-docs",
  "saas-docs",
  "knowledge-base",
  "component-library",
  "versions",
  "monorepo",
] as const;
export type InitTemplateName = (typeof INIT_TEMPLATES)[number];

export interface InitOptions {
  template?: string;
  dryRun?: boolean;
  force?: boolean;
  merge?: boolean;
  /** Link the checkout into node_modules. Used by repo tests, not the published CLI. */
  linkLocal?: boolean;
  /** @internal Throw after this many new files so tests can prove rollback. */
  failAfterWrites?: number;
}

export class InitConflictError extends Error {
  readonly conflicts: string[];
  readonly exitCode = 1;

  constructor(conflicts: string[]) {
    super(
      `preactpress init: refused to change existing files.\n${conflicts.map((line) => `  ${line}`).join("\n")}\nRe-run with --force to overwrite starter files or --merge to add only missing files.`,
    );
    this.name = "InitConflictError";
    this.conflicts = conflicts;
  }
}

const SKIP_TEMPLATE_ENTRIES = new Set(["dist", "node_modules", "pnpm-lock.yaml"]);
const TEMPLATE_DIRS: Record<InitTemplateName, string> = {
  default: path.join("templates", "default"),
  docs: path.join("templates", "docs"),
  guide: path.join("templates", "guide"),
  magazine: path.join("templates", "magazine"),
  hono: path.join("templates", "hono"),
  blog: path.join("templates", "blog"),
  "product-docs": path.join("templates", "product-docs"),
  "api-docs": path.join("templates", "api-docs"),
  "saas-docs": path.join("templates", "saas-docs"),
  "knowledge-base": path.join("templates", "knowledge-base"),
  "component-library": path.join("templates", "component-library"),
  versions: path.join("templates", "versions"),
  monorepo: path.join("templates", "monorepo"),
};

interface PlannedEntry {
  rel: string;
  source: string;
  kind: "file" | "directory" | "symlink";
  linkTarget?: string;
}

interface PackageJson {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  [key: string]: unknown;
}

interface WorkspacePackage {
  version: string;
  dir: string;
  peerDependencies?: Record<string, string>;
}

interface VersionTable {
  coreVersion: string;
  packages: Record<string, { version: string; peerDependencies?: Record<string, string> }>;
}

function shouldCopyTemplateEntry(rel: string): boolean {
  if (!rel) return true;
  const top = rel.split(path.sep)[0];
  if (SKIP_TEMPLATE_ENTRIES.has(top) || SKIP_TEMPLATE_ENTRIES.has(rel)) return false;
  return true;
}

function packageInstallPath(nodeModules: string, packageName: string): string {
  if (packageName.startsWith("@")) {
    const [scope, name] = packageName.split("/");
    return path.join(nodeModules, scope, name);
  }
  return path.join(nodeModules, packageName);
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.lstat(p);
    return true;
  } catch {
    return false;
  }
}

function isInside(root: string, target: string): boolean {
  const rel = path.relative(path.resolve(root), path.resolve(target));
  return rel === "" || (!rel.startsWith(`..${path.sep}`) && rel !== ".." && !path.isAbsolute(rel));
}

function toPosix(rel: string): string {
  return rel.split(path.sep).join("/");
}

async function readPreactpressPackage(): Promise<{ name: string; version: string }> {
  const pkgPath = path.join(PACKAGE_ROOT, "package.json");
  const raw = await fs.readFile(pkgPath, "utf8");
  const pkg = JSON.parse(raw) as { name?: string; version?: string };
  if (!pkg.name) throw new Error("preactpress: missing name in package.json");
  if (!pkg.version) throw new Error("preactpress: missing version in package.json");
  return { name: pkg.name, version: pkg.version };
}

async function readWorkspacePackages(): Promise<Map<string, WorkspacePackage>> {
  const packagesDir = path.join(PACKAGE_ROOT, "packages");
  const packages = new Map<string, WorkspacePackage>();
  let entries: Array<{ name: string; isDirectory(): boolean }>;
  try {
    entries = await fs.readdir(packagesDir, { withFileTypes: true });
  } catch {
    return packages;
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(packagesDir, entry.name);
    const pkgPath = path.join(dir, "package.json");
    if (!(await fileExists(pkgPath))) continue;
    const pkg = JSON.parse(await fs.readFile(pkgPath, "utf8")) as {
      name?: string;
      version?: string;
      peerDependencies?: Record<string, string>;
    };
    if (!pkg.name || !pkg.version) continue;
    packages.set(pkg.name, { version: pkg.version, dir, peerDependencies: pkg.peerDependencies });
  }
  return packages;
}

async function readVersionTable(): Promise<VersionTable | null> {
  try {
    const raw = await fs.readFile(
      path.join(PACKAGE_ROOT, "dist", "template-package-versions.json"),
      "utf8",
    );
    const parsed = JSON.parse(raw) as VersionTable;
    if (!parsed.coreVersion || !parsed.packages) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function peerRangeSatisfied(version: string, range: string): boolean {
  const trimmed = range.trim();
  if (trimmed === "*" || trimmed === "x" || trimmed === "") return true;
  const compare = (left: string, right: string): number => {
    const a = left
      .split("-")[0]
      .split(".")
      .map((part) => Number(part));
    const b = right
      .split("-")[0]
      .split(".")
      .map((part) => Number(part));
    for (let index = 0; index < 3; index += 1) {
      const diff = (a[index] ?? 0) - (b[index] ?? 0);
      if (diff !== 0) return diff;
    }
    return 0;
  };
  if (trimmed.startsWith(">=")) return compare(version, trimmed.slice(2).trim()) >= 0;
  if (trimmed.startsWith("^")) {
    const min = trimmed.slice(1).trim();
    if (compare(version, min) < 0) return false;
    const minParts = min.split("-")[0].split(".").map(Number);
    const versionParts = version.split("-")[0].split(".").map(Number);
    if ((minParts[0] ?? 0) === 0) return versionParts[1] === minParts[1];
    return versionParts[0] === minParts[0];
  }
  return compare(version, trimmed) === 0;
}

function assertPeer(
  packageName: string,
  peer: Record<string, string> | undefined,
  coreName: string,
  coreVersion: string,
  templateName: string,
): void {
  const range = peer?.[coreName];
  if (!range || peerRangeSatisfied(coreVersion, range)) return;
  throw new Error(
    `preactpress init: ${packageName} requires ${coreName}@${range}, which is not compatible with ${coreVersion}, in template ${templateName}`,
  );
}

export async function rewriteStarterDependencies(
  pkg: PackageJson,
  templateName: string,
  templateDir: string,
  packageJsonDir: string,
): Promise<PackageJson> {
  const { name: coreName, version: coreVersion } = await readPreactpressPackage();
  const workspace = await readWorkspacePackages();
  const table = workspace.size > 0 ? null : await readVersionTable();
  const next: PackageJson = {
    ...pkg,
    scripts: pkg.scripts ? { ...pkg.scripts } : undefined,
    dependencies: pkg.dependencies ? { ...pkg.dependencies } : undefined,
    devDependencies: pkg.devDependencies ? { ...pkg.devDependencies } : undefined,
  };
  for (const field of ["dependencies", "devDependencies"] as const) {
    const deps = next[field];
    if (!deps) continue;
    for (const [name, spec] of Object.entries(deps)) {
      if (typeof spec !== "string" || !spec.startsWith("file:")) continue;
      const resolved = path.resolve(packageJsonDir, spec.slice("file:".length));
      if (isInside(templateDir, resolved)) continue;
      if (name === coreName || name === "preactpress") {
        delete deps.preactpress;
        deps[coreName] = `^${coreVersion}`;
        continue;
      }
      const workspacePackage = workspace.get(name);
      if (workspacePackage) {
        assertPeer(name, workspacePackage.peerDependencies, coreName, coreVersion, templateName);
        deps[name] = `^${workspacePackage.version}`;
        continue;
      }
      const packed = table?.packages[name];
      if (packed) {
        assertPeer(name, packed.peerDependencies, coreName, coreVersion, templateName);
        deps[name] = `^${packed.version}`;
        continue;
      }
      throw new Error(
        `preactpress init: cannot resolve ${name} (${spec}) for template ${templateName}`,
      );
    }
  }
  return next;
}

async function resolveWorkspacePackageDir(
  packageName: string,
  siteRoot: string,
  spec: string,
  preactpressPackageName: string,
  workspace: Map<string, WorkspacePackage>,
): Promise<string | undefined> {
  const fromSpec = path.resolve(siteRoot, spec.slice("file:".length));
  if (await fileExists(path.join(fromSpec, "package.json"))) return fromSpec;
  if (packageName === preactpressPackageName) return PACKAGE_ROOT;
  return workspace.get(packageName)?.dir;
}

async function linkPackage(targetRoot: string, packageName: string, target: string): Promise<void> {
  const nodeModules = path.join(targetRoot, "node_modules");
  const linkPath = packageInstallPath(nodeModules, packageName);
  const resolvedTarget = path.resolve(target);
  await fs.mkdir(path.dirname(linkPath), { recursive: true });
  try {
    const existing = await fs.readlink(linkPath);
    if (path.resolve(path.dirname(linkPath), existing) === resolvedTarget) return;
    await fs.rm(linkPath, { recursive: true, force: true });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== "ENOENT" && code !== "EINVAL" && code !== "ELOOP") throw err;
    try {
      await fs.rm(linkPath, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
  await fs.symlink(resolvedTarget, linkPath, "dir");
}

async function linkLocalPreactpress(targetRoot: string, packageName: string): Promise<void> {
  await linkPackage(targetRoot, packageName, PACKAGE_ROOT);
}

/** Link monorepo packages into node_modules when installs are skipped (bundled templates, CI smoke tests). */
export async function ensurePreactpressLinked(siteRoot: string): Promise<void> {
  const pkgPath = path.join(siteRoot, "package.json");
  if (!(await fileExists(pkgPath))) return;

  const { name: preactpressPackageName } = await readPreactpressPackage();
  const workspace = await readWorkspacePackages();
  const raw = await fs.readFile(pkgPath, "utf8");
  const pkg = JSON.parse(raw) as PackageJson;
  const linked = new Set<string>();
  const specs = { ...pkg.dependencies, ...pkg.devDependencies };

  for (const [name, spec] of Object.entries(specs)) {
    if (typeof spec !== "string" || linked.has(name)) continue;
    const linkPath = packageInstallPath(path.join(siteRoot, "node_modules"), name);
    if (await fileExists(path.join(linkPath, "package.json"))) {
      linked.add(name);
      continue;
    }
    let target: string | undefined;
    if (spec.startsWith("file:")) {
      target = await resolveWorkspacePackageDir(
        name,
        siteRoot,
        spec,
        preactpressPackageName,
        workspace,
      );
    } else if (name === preactpressPackageName) {
      target = PACKAGE_ROOT;
    } else if (workspace.has(name)) {
      target = workspace.get(name)?.dir;
    }
    if (!target || !(await fileExists(path.join(target, "package.json")))) continue;
    await linkPackage(siteRoot, name, target);
    linked.add(name);
  }
}

function resolveTemplateName(template: string | undefined): InitTemplateName {
  const name = template ?? "default";
  if (INIT_TEMPLATES.includes(name as InitTemplateName)) return name as InitTemplateName;
  throw new Error(
    `unknown init template "${name}". Available templates: ${INIT_TEMPLATES.join(", ")}`,
  );
}

async function planTemplate(templateDir: string): Promise<PlannedEntry[]> {
  const entries: PlannedEntry[] = [];
  async function walk(dir: string): Promise<void> {
    const list = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of list) {
      const abs = path.join(dir, entry.name);
      const rel = path.relative(templateDir, abs);
      if (!shouldCopyTemplateEntry(rel)) continue;
      if (entry.isSymbolicLink()) {
        entries.push({
          rel: toPosix(rel),
          source: abs,
          kind: "symlink",
          linkTarget: await fs.readlink(abs),
        });
        continue;
      }
      if (entry.isDirectory()) {
        entries.push({ rel: toPosix(rel), source: abs, kind: "directory" });
        await walk(abs);
        continue;
      }
      if (entry.isFile()) entries.push({ rel: toPosix(rel), source: abs, kind: "file" });
    }
  }
  await walk(templateDir);
  return entries;
}

async function packageMergeConflicts(
  existingPath: string,
  patched: PackageJson,
): Promise<string[]> {
  const existing = JSON.parse(await fs.readFile(existingPath, "utf8")) as PackageJson;
  const conflicts: string[] = [];
  for (const field of ["scripts", "dependencies", "devDependencies"] as const) {
    const current = existing[field] ?? {};
    const incoming = patched[field] ?? {};
    for (const [key, value] of Object.entries(incoming)) {
      if (current[key] !== undefined && current[key] !== value) {
        conflicts.push(
          `package.json ${field}.${key} is "${current[key]}" and the starter expects "${value}"`,
        );
      }
    }
  }
  return conflicts;
}

async function findConflicts(
  root: string,
  templateDir: string,
  templateName: string,
  entries: PlannedEntry[],
  mode: "abort" | "force" | "merge",
): Promise<string[]> {
  const conflicts: string[] = [];
  const patchedPackages = new Map<string, PackageJson>();
  for (const entry of entries.filter(
    (item) => item.kind === "file" && item.rel.endsWith("package.json"),
  )) {
    const raw = JSON.parse(await fs.readFile(entry.source, "utf8")) as PackageJson;
    patchedPackages.set(
      entry.rel,
      await rewriteStarterDependencies(raw, templateName, templateDir, path.dirname(entry.source)),
    );
  }

  for (const entry of entries) {
    const dest = path.resolve(root, entry.rel);
    if (!isInside(root, dest)) {
      conflicts.push(`${entry.rel}: target escapes the destination directory`);
      continue;
    }
    let stat: Awaited<ReturnType<typeof fs.lstat>> | undefined;
    try {
      stat = await fs.lstat(dest);
    } catch {
      continue;
    }
    if (stat.isSymbolicLink()) {
      const target = path.resolve(path.dirname(dest), await fs.readlink(dest));
      if (!isInside(root, target)) {
        conflicts.push(`${entry.rel}: existing symlink points outside the destination`);
        continue;
      }
    }
    const destIsDir = stat.isDirectory() && !stat.isSymbolicLink();
    if (entry.kind === "directory") {
      if (!destIsDir)
        conflicts.push(`${entry.rel}: file exists where the starter needs a directory`);
      continue;
    }
    if (destIsDir) {
      conflicts.push(`${entry.rel}: directory exists where the starter needs a file`);
      continue;
    }
    if (mode === "force") continue;
    if (mode === "merge") {
      if (entry.rel.endsWith("package.json")) {
        const patched = patchedPackages.get(entry.rel);
        if (patched) conflicts.push(...(await packageMergeConflicts(dest, patched)));
      }
      continue;
    }
    conflicts.push(`${entry.rel}: file already exists`);
  }
  return conflicts;
}

async function mergePackageJson(dest: string, patched: PackageJson): Promise<void> {
  const existing = JSON.parse(await fs.readFile(dest, "utf8")) as PackageJson;
  for (const field of ["scripts", "dependencies", "devDependencies"] as const) {
    const merged = { ...patched[field], ...existing[field] };
    if (Object.keys(merged).length === 0) delete existing[field];
    else existing[field] = merged;
  }
  await fs.writeFile(dest, `${JSON.stringify(existing, null, 2)}\n`);
}

export async function init(targetRoot: string, options: InitOptions = {}): Promise<InitResult> {
  if (options.force && options.merge) {
    throw new Error("preactpress init: use only one of --force or --merge");
  }
  const template = resolveTemplateName(options.template);
  const resolvedTemplate = path.resolve(PACKAGE_ROOT, TEMPLATE_DIRS[template]);
  const resolvedRoot = path.resolve(targetRoot);
  const mode = options.force ? "force" : options.merge ? "merge" : "abort";
  const entries = await planTemplate(resolvedTemplate);
  const conflicts = await findConflicts(resolvedRoot, resolvedTemplate, template, entries, mode);
  if (conflicts.length > 0) throw new InitConflictError(conflicts);

  const { name: packageName, version: preactpressVersion } = await readPreactpressPackage();
  const planned = entries.map((entry) => entry.rel);
  if (options.dryRun) {
    return { root: resolvedRoot, preactpressVersion, template, dryRun: true, planned };
  }

  const created: string[] = [];
  const mergedPackages = new Set<string>();
  let createdRoot = false;
  let writes = 0;
  try {
    if (!(await fileExists(resolvedRoot))) {
      await fs.mkdir(resolvedRoot, { recursive: true });
      createdRoot = true;
    }
    for (const entry of entries) {
      const dest = path.resolve(resolvedRoot, entry.rel);
      if (!isInside(resolvedRoot, dest)) {
        throw new Error(`preactpress init: refused to write outside ${resolvedRoot}: ${entry.rel}`);
      }
      const existed = await fileExists(dest);
      if (entry.kind === "directory") {
        if (!existed) {
          await fs.mkdir(dest, { recursive: true });
          created.push(dest);
        }
        continue;
      }
      if (existed && mode === "merge" && !entry.rel.endsWith("package.json")) continue;
      if (existed && entry.rel.endsWith("package.json") && mode === "merge") {
        const raw = JSON.parse(await fs.readFile(entry.source, "utf8")) as PackageJson;
        const patched = await rewriteStarterDependencies(
          raw,
          template,
          resolvedTemplate,
          path.dirname(entry.source),
        );
        await mergePackageJson(dest, patched);
        mergedPackages.add(entry.rel);
        continue;
      }
      if (existed && mode === "force") {
        const stat = await fs.lstat(dest);
        if (stat.isSymbolicLink() || stat.isFile()) await fs.unlink(dest);
      }
      if (entry.kind === "symlink" && entry.linkTarget) {
        await fs.symlink(entry.linkTarget, dest);
      } else {
        await fs.mkdir(path.dirname(dest), { recursive: true });
        await fs.copyFile(entry.source, dest);
      }
      if (!existed) created.push(dest);
      writes += 1;
      if (options.failAfterWrites !== undefined && writes > options.failAfterWrites) {
        throw new Error("preactpress init: aborted after a partial write");
      }
    }

    for (const entry of entries.filter(
      (item) => item.kind === "file" && item.rel.endsWith("package.json"),
    )) {
      const dest = path.resolve(resolvedRoot, entry.rel);
      if (mergedPackages.has(entry.rel)) continue;
      const raw = JSON.parse(await fs.readFile(dest, "utf8")) as PackageJson;
      const patched = await rewriteStarterDependencies(
        raw,
        template,
        resolvedTemplate,
        path.dirname(entry.source),
      );
      await fs.writeFile(dest, `${JSON.stringify(patched, null, 2)}\n`);
    }

    if (options.linkLocal) {
      await linkLocalPreactpress(resolvedRoot, packageName);
      await ensurePreactpressLinked(resolvedRoot);
    }
  } catch (error) {
    for (const file of created.reverse()) {
      await fs.rm(file, { recursive: true, force: true });
    }
    if (createdRoot) await fs.rm(resolvedRoot, { recursive: true, force: true });
    throw error;
  }

  return { root: resolvedRoot, preactpressVersion, template, dryRun: false, planned };
}
