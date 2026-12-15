import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const core = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const packagesDir = path.join(root, "packages");
const packages = {};

for (const entry of await readdir(packagesDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const manifestPath = path.join(packagesDir, entry.name, "package.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  if (!manifest.name || !manifest.version) continue;
  packages[manifest.name] = {
    version: manifest.version,
    ...(manifest.peerDependencies ? { peerDependencies: manifest.peerDependencies } : {}),
  };
}

const table = {
  coreVersion: core.version,
  packages: Object.fromEntries(Object.entries(packages).sort(([a], [b]) => a.localeCompare(b))),
};
const outDir = path.join(root, "dist");
await mkdir(outDir, { recursive: true });
await writeFile(
  path.join(outDir, "template-package-versions.json"),
  `${JSON.stringify(table, null, 2)}\n`,
);
console.log(`wrote template package versions for ${core.name}@${core.version}`);
