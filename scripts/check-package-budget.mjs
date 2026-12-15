import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** Compressed core tarball budget after removing the duplicated demo video. */
export const CORE_PACK_BUDGET_BYTES = 2 * 1024 * 1024;

const result = spawnSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], {
  cwd: root,
  encoding: "utf8",
});
if (result.status !== 0) {
  console.error(result.stderr || result.stdout);
  process.exit(result.status ?? 1);
}

const payload = JSON.parse(result.stdout);
const pack = Array.isArray(payload) ? payload[0] : payload;
const files = pack.files ?? [];
const failures = [];

for (const file of files) {
  const name = String(file.path);
  if (name.endsWith(".mp4")) failures.push(`unexpected video in package: ${name}`);
  if (/(^|\/)templates\/[^/]+\/dist(\/|$)/.test(name)) {
    failures.push(`template dist leaked into package: ${name}`);
  }
  if (/(^|\/)node_modules(\/|$)/.test(name) || /(^|\/)\.cache(\/|$)/.test(name)) {
    failures.push(`cache or install tree leaked into package: ${name}`);
  }
}

const compressed = Number(pack.size ?? 0);
if (compressed > CORE_PACK_BUDGET_BYTES) {
  failures.push(
    `compressed package is ${compressed} bytes, above the ${CORE_PACK_BUDGET_BYTES} byte core budget`,
  );
}

console.log(
  `core package budget: compressed ${compressed} bytes, unpacked ${pack.unpackedSize} bytes, files ${files.length}, limit ${CORE_PACK_BUDGET_BYTES}`,
);
if (failures.length > 0) {
  for (const failure of failures) console.error(failure);
  process.exit(1);
}
