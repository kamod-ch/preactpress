import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export const OUTPUT_MANIFEST_VERSION = 1;
export const OUTPUT_MANIFEST_FILE = "output-manifest.json";

export interface ManagedFileRecord {
  sha256: string;
  owner: string;
}

export interface OutputManifest {
  version: number;
  files: Record<string, ManagedFileRecord>;
}

interface OutputTracker {
  files: Map<string, ManagedFileRecord>;
}

const trackers = new WeakMap<object, OutputTracker>();

export function beginManagedOutputs(site: object): void {
  trackers.set(site, { files: new Map() });
}

export function claimManagedOutput(
  site: object,
  relativePath: string,
  contents: string | Buffer,
  owner: string,
): void {
  const tracker = trackers.get(site);
  if (!tracker) return;
  const rel = normalizeRelative(relativePath);
  if (!rel || rel.startsWith("../") || path.isAbsolute(rel)) return;
  const buffer = Buffer.isBuffer(contents) ? contents : Buffer.from(contents);
  tracker.files.set(rel, { sha256: sha256(buffer), owner });
}

export async function claimManagedFile(
  site: object,
  outDir: string,
  relativePath: string,
  owner: string,
): Promise<void> {
  const rel = normalizeRelative(relativePath);
  const abs = path.join(outDir, rel);
  if (!isInside(outDir, abs)) return;
  try {
    claimManagedOutput(site, rel, await fs.readFile(abs), owner);
  } catch {
    /* missing files are not claimed */
  }
}

export async function readOutputManifest(cacheDir: string): Promise<OutputManifest | null> {
  try {
    const raw = await fs.readFile(path.join(cacheDir, OUTPUT_MANIFEST_FILE), "utf8");
    const parsed = JSON.parse(raw) as OutputManifest;
    if (
      parsed.version !== OUTPUT_MANIFEST_VERSION ||
      !parsed.files ||
      Array.isArray(parsed.files)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function writeOutputManifest(
  cacheDir: string,
  manifest: OutputManifest,
): Promise<void> {
  await fs.mkdir(cacheDir, { recursive: true });
  await fs.writeFile(
    path.join(cacheDir, OUTPUT_MANIFEST_FILE),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );
}

export async function reconcileManagedOutputs(opts: {
  outDir: string;
  publicDir?: string;
  previous: OutputManifest | null;
  next: OutputManifest;
}): Promise<string[]> {
  if (!opts.previous) return [];
  const publicFiles = opts.publicDir ? await listRelativeFiles(opts.publicDir) : new Set<string>();
  const removed: string[] = [];
  for (const [rel, record] of Object.entries(opts.previous.files)) {
    if (opts.next.files[rel]) continue;
    if (publicFiles.has(rel)) continue;
    const abs = path.resolve(opts.outDir, rel);
    if (!isInside(opts.outDir, abs)) continue;
    let current: Buffer;
    try {
      current = await fs.readFile(abs);
    } catch {
      continue;
    }
    if (sha256(current) !== record.sha256) continue;
    await fs.rm(abs, { force: true });
    removed.push(rel);
  }
  return removed;
}

export async function finalizeManagedOutputs(site: {
  outDir: string;
  srcDir: string;
  cacheDir: string;
}): Promise<void> {
  const tracker = trackers.get(site);
  if (!tracker) return;
  const next: OutputManifest = {
    version: OUTPUT_MANIFEST_VERSION,
    files: Object.fromEntries([...tracker.files.entries()].sort(([a], [b]) => a.localeCompare(b))),
  };
  const previous = await readOutputManifest(site.cacheDir);
  await reconcileManagedOutputs({
    outDir: site.outDir,
    publicDir: path.join(site.srcDir, "public"),
    previous,
    next,
  });
  await writeOutputManifest(site.cacheDir, next);
}

export function sha256(contents: string | Buffer): string {
  return createHash("sha256").update(contents).digest("hex");
}

async function listRelativeFiles(dir: string): Promise<Set<string>> {
  const files = new Set<string>();
  async function walk(current: string): Promise<void> {
    let entries;
    try {
      entries = await fs.readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const abs = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(abs);
      else if (entry.isFile()) files.add(normalizeRelative(path.relative(dir, abs)));
    }
  }
  await walk(dir);
  return files;
}

function normalizeRelative(relativePath: string): string {
  return relativePath.split(path.sep).join("/").replace(/^\.\//, "");
}

function isInside(root: string, target: string): boolean {
  const rel = path.relative(path.resolve(root), path.resolve(target));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}
