import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile, mkdir, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertExportFiles,
  assertInstalledOutsideCheckout,
  assertVersionRanges,
  ConsumerGateError,
} from "./packed-consumer-lib.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requested = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const smokeOnly = new Set(["docs", "api-docs"]);

function fail(message) {
  throw new ConsumerGateError(message);
}

function run(command, args, cwd, env = process.env) {
  const result = spawnSync(command, args, { cwd, env, encoding: "utf8", stdio: "inherit" });
  if (result.status !== 0) fail(`${command} ${args.join(" ")} failed in ${cwd}`);
}

function jsonFromPack(stdout) {
  const start = stdout.search(/[[{]/);
  return JSON.parse(stdout.slice(start));
}

const work = await mkdtemp(path.join(tmpdir(), "preactpress-consumer-"));
const packDir = path.join(work, "packs");
await mkdir(packDir);
try {
  run("node", ["./scripts/write-template-versions.mjs"], root);
  const corePack = spawnSync(
    "npm",
    ["pack", "--json", "--ignore-scripts", "--pack-destination", packDir],
    { cwd: root, encoding: "utf8" },
  );
  if (corePack.status !== 0) fail(corePack.stderr || "core pack failed");
  const coreInfo = jsonFromPack(corePack.stdout)[0];
  const tarballs = new Map([[coreInfo.name, path.join(packDir, coreInfo.filename)]]);

  for (const entry of await readdir(path.join(root, "packages"), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const pluginDir = path.join(root, "packages", entry.name);
    const packed = spawnSync(
      "npm",
      ["pack", "--json", "--ignore-scripts", "--pack-destination", packDir],
      { cwd: pluginDir, encoding: "utf8" },
    );
    if (packed.status !== 0) fail(`plugin pack failed for ${entry.name}`);
    const info = jsonFromPack(packed.stdout)[0];
    tarballs.set(info.name, path.join(packDir, info.filename));
  }
  await replaceWorkspaceProtocols(tarballs, work);

  const extractDir = path.join(work, "extract");
  await mkdir(extractDir);
  run("tar", ["-xzf", tarballs.get(coreInfo.name), "-C", extractDir], work);
  const packedRoot = path.join(extractDir, "package");
  run("pnpm", ["install", "--ignore-workspace", "--ignore-scripts"], packedRoot);
  const { INIT_TEMPLATES } = await import(path.join(packedRoot, "dist/node/init.js"));
  const templates = requested.length > 0 ? requested : INIT_TEMPLATES;
  const table = JSON.parse(
    await readFile(path.join(packedRoot, "dist/template-package-versions.json"), "utf8"),
  );

  for (const template of templates) {
    if (!INIT_TEMPLATES.includes(template)) fail(`unknown template ${template}`);
    const original = JSON.parse(
      await readFile(path.join(packedRoot, "templates", template, "package.json"), "utf8"),
    );
    const site = await mkdtemp(path.join(work, `${template}-`));
    console.log(`\n# packed consumer: ${template}`);
    run(
      process.execPath,
      [path.join(packedRoot, "bin/preactpress.mjs"), "init", site, "--template", template],
      work,
    );
    const manifest = JSON.parse(await readFile(path.join(site, "package.json"), "utf8"));
    const expected = {};
    for (const field of ["dependencies", "devDependencies"]) {
      for (const [name, spec] of Object.entries(original[field] ?? {})) {
        if (typeof spec === "string" && spec.startsWith("file:")) {
          expected[name] =
            name === coreInfo.name || name === "preactpress"
              ? `^${table.coreVersion}`
              : `^${table.packages[name]?.version}`;
        }
      }
    }
    assertVersionRanges(manifest, expected);

    const overridden = structuredClone(manifest);
    for (const field of ["dependencies", "devDependencies"]) {
      if (!overridden[field]) continue;
      for (const name of Object.keys(overridden[field])) {
        const tarball = tarballs.get(name);
        if (tarball) overridden[field][name] = `file:${tarball}`;
      }
    }
    await writeFile(path.join(site, "package.json"), `${JSON.stringify(overridden, null, 2)}\n`);
    run("pnpm", ["install"], site);
    await assertInstalledOutsideCheckout(site, coreInfo.name, root);
    run("pnpm", ["exec", "preactpress", "check"], site);

    if (!smokeOnly.has(template)) continue;
    const bases = template === "docs" ? ["/", "/preactpress/"] : ["/"];
    for (const base of bases) {
      const args = ["exec", "preactpress", "build"];
      if (base !== "/") args.push("--base", base);
      run("pnpm", args, site);
      const dist = path.join(site, "dist");
      const index = await readFile(path.join(dist, "index.html"), "utf8");
      if (base === "/preactpress/") {
        if (!index.includes("https://kamod-ch.github.io/preactpress/")) {
          throw new ConsumerGateError("docs canonical is missing the single project path");
        }
        if (index.includes("/preactpress/preactpress/")) {
          throw new ConsumerGateError("docs base was applied twice");
        }
      }
      const llmsPath = path.join(dist, "llms.txt");
      try {
        const llms = await readFile(llmsPath, "utf8");
        await assertExportFiles(dist, llms, "https://kamod-ch.github.io", base);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      await smoke(dist, base);
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await rm(work, { recursive: true, force: true });
}

async function replaceWorkspaceProtocols(tarballs, work) {
  for (const [name, tarball] of tarballs) {
    const dir = path.join(work, "normalize", name.replaceAll("/", "__"));
    await mkdir(dir, { recursive: true });
    run("tar", ["-xzf", tarball, "-C", dir], work);
    const pkgPath = path.join(dir, "package", "package.json");
    const pkg = JSON.parse(await readFile(pkgPath, "utf8"));
    let changed = false;
    for (const field of [
      "dependencies",
      "devDependencies",
      "optionalDependencies",
      "peerDependencies",
    ]) {
      const deps = pkg[field];
      if (!deps) continue;
      for (const [dep, spec] of Object.entries(deps)) {
        if (typeof spec !== "string") continue;
        const linked = spec.startsWith("workspace:") || spec.startsWith("file:");
        if (!linked) continue;
        const replacement = tarballs.get(dep);
        if (!replacement) {
          if (spec.startsWith("workspace:")) fail(`${name} depends on unpacked ${dep}@${spec}`);
          continue;
        }
        const rewritten = `file:${replacement}`;
        if (spec === rewritten) continue;
        deps[dep] = rewritten;
        changed = true;
      }
    }
    if (!changed) continue;
    await writeFile(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
    run("tar", ["-czf", tarball, "-C", dir, "package"], work);
  }
}

function smoke(dist, base) {
  return new Promise((resolve, reject) => {
    const server = createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      let pathname = decodeURIComponent(url.pathname);
      const prefix = base === "/" ? "" : base.replace(/\/$/, "");
      if (prefix && pathname.startsWith(prefix)) pathname = pathname.slice(prefix.length) || "/";
      const relative = pathname === "/" ? "index.html" : pathname.replace(/^\//, "");
      const file = path.join(
        dist,
        relative.endsWith("/") ? path.join(relative, "index.html") : relative,
      );
      try {
        const body = await readFile(file);
        res.writeHead(200);
        res.end(body);
      } catch {
        res.writeHead(404);
        res.end("Not Found");
      }
    });
    server.listen(0, "127.0.0.1", async () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      const home = `http://127.0.0.1:${port}${base === "/" ? "/" : base}`;
      try {
        const response = await fetch(home);
        if (!response.ok) throw new ConsumerGateError(`home page returned ${response.status}`);
        const missing = await fetch(
          `http://127.0.0.1:${port}${base === "/" ? "" : base.replace(/\/$/, "")}/missing-page`,
        );
        if (missing.status !== 404) {
          throw new ConsumerGateError("static server fell back instead of returning 404");
        }
        resolve();
      } catch (error) {
        reject(error);
      } finally {
        server.close();
      }
    });
  });
}
