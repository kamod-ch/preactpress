import { execFile } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { build } from "../src/node/build.js";
import { demoPublicBase } from "../scripts/gallery-templates.mjs";
import {
  ORIGIN_EXAMPLE,
  PAGES_ORIGIN,
  resolveOfficialDeploy,
} from "../templates/docs/.preactpress/deploy-target.ts";

const execFileAsync = promisify(execFile);
const repo = path.resolve(import.meta.dirname, "..");

describe("official deploy targets", () => {
  it("keeps GitHub Pages as the default and uses the reserved example origin only when asked", () => {
    expect(resolveOfficialDeploy({}).target).toBe("pages");
    expect(resolveOfficialDeploy({}).url).toBe(PAGES_ORIGIN);
    expect(resolveOfficialDeploy({ PREACTPRESS_DEPLOY_TARGET: "origin" })).toMatchObject({
      target: "origin",
      url: ORIGIN_EXAMPLE,
      base: "/",
    });
    expect(() => resolveOfficialDeploy({ PREACTPRESS_DEPLOY_TARGET: "preactpress.dev" })).toThrow(
      /must be "pages" or "origin"/,
    );
    expect(demoPublicBase("/preactpress/", "blog")).toBe("/preactpress/demos/blog/");
    expect(demoPublicBase("/", "blog")).toBe("/demos/blog/");
  });

  it("builds Pages and origin configs with different canonicals", async () => {
    const pages = await buildTarget("pages");
    const origin = await buildTarget("origin");
    expect(pages.canonical).toContain("https://kamod-ch.github.io/preactpress/");
    expect(pages.canonical).not.toContain("preactpress.example");
    expect(origin.canonical).toContain("https://preactpress.example/");
    expect(origin.canonical).not.toContain("github.io");
    expect(pages.html).toContain('src="/preactpress/preactpress-theme.js"');
    expect(origin.html).toContain('src="/preactpress-theme.js"');
    expect(origin.html).not.toContain("/preactpress/preactpress-theme.js");
  });
});

describe("slim starter command", () => {
  it("matches the guide template the getting-started page copies", async () => {
    const guide = await readFile(
      path.join(repo, "templates/docs/guide/getting-started.md"),
      "utf8",
    );
    expect(guide).toContain("pnpm dlx @kamod-ch/preactpress init my-guide --template guide");
    const root = await mkdtemp(path.join(tmpdir(), "pp-guide-init-"));
    try {
      await execFileAsync(
        process.execPath,
        [path.join(repo, "bin/preactpress.mjs"), "init", root, "--template", "guide"],
        { cwd: repo },
      );
      const started = await readFile(path.join(root, "guide/getting-started.md"), "utf8");
      expect(started.length).toBeGreaterThan(0);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

async function buildTarget(target: "pages" | "origin") {
  const deploy = resolveOfficialDeploy({ PREACTPRESS_DEPLOY_TARGET: target });
  const root = await mkdtemp(path.join(tmpdir(), `pp-deploy-${target}-`));
  try {
    await writeFile(
      path.join(root, "index.md"),
      "---\ntitle: Home\ndescription: Deploy check\n---\n\n# Home\n\n[Blog demo](/demos/blog/)\n",
    );
    await mkdir(path.join(root, ".preactpress"), { recursive: true });
    await writeFile(
      path.join(root, ".preactpress/config.ts"),
      `export default { site: { title: "Deploy", description: "Deploy check", url: ${JSON.stringify(deploy.url)} } };\n`,
    );
    await build(root, { base: deploy.base });
    const html = await readFile(path.join(root, "dist/index.html"), "utf8");
    const canonical = html.match(/rel="canonical" href="([^"]+)"/)?.[1] ?? "";
    return { html, canonical };
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
