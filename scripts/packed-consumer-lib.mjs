import { readFile, realpath } from "node:fs/promises";
import path from "node:path";

export class ConsumerGateError extends Error {
  constructor(message) {
    super(message);
    this.name = "ConsumerGateError";
  }
}

export function assertVersionRanges(manifest, expected) {
  const deps = { ...manifest.dependencies, ...manifest.devDependencies };
  for (const [name, range] of Object.entries(expected)) {
    const actual = deps[name];
    if (actual !== range) {
      throw new ConsumerGateError(
        `${name} resolved to "${actual ?? "missing"}" instead of installable range "${range}"`,
      );
    }
    if (typeof actual === "string" && actual.startsWith("file:")) {
      throw new ConsumerGateError(`${name} still uses a workspace file: dependency (${actual})`);
    }
  }
}

export async function assertInstalledOutsideCheckout(siteRoot, packageName, checkoutRoot) {
  const segments = packageName.startsWith("@") ? packageName.split("/") : [packageName];
  const linked = path.join(siteRoot, "node_modules", ...segments);
  let resolved;
  try {
    resolved = await realpath(linked);
  } catch {
    throw new ConsumerGateError(`${packageName} was not installed in ${siteRoot}`);
  }
  const checkout = await realpath(checkoutRoot);
  if (resolved === checkout || resolved.startsWith(`${checkout}${path.sep}`)) {
    throw new ConsumerGateError(`${packageName} resolved inside the checkout at ${resolved}`);
  }
}

export async function assertExportFiles(distDir, llms, origin, base) {
  const prefix = `${origin}${base === "/" ? "" : base}`;
  const links = [...llms.matchAll(/\((https?:\/\/[^)\s]+)\)/g)].map((match) => match[1]);
  const local = links.filter((link) => link.startsWith(prefix));
  if (local.length === 0)
    throw new ConsumerGateError("llms.txt did not contain local export links");
  for (const link of local) {
    const pathname = new URL(link).pathname;
    if (/\.[a-z0-9]+\/$/i.test(pathname)) {
      throw new ConsumerGateError(`file URL has a trailing slash: ${link}`);
    }
    const relative = pathname.slice(base === "/" ? 0 : base.length).replace(/^\//, "");
    const candidates =
      relative.endsWith("/") || relative === ""
        ? [
            path.join(distDir, relative, "index.html"),
            path.join(distDir, `${relative.replace(/\/$/, "")}.html`),
          ]
        : [path.join(distDir, relative)];
    let found = false;
    for (const candidate of candidates) {
      try {
        await readFile(candidate);
        found = true;
        break;
      } catch {
        /* try the next candidate */
      }
    }
    if (!found) throw new ConsumerGateError(`export link does not match a built file: ${link}`);
  }
}
