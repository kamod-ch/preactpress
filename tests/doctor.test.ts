import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cli = path.join(packageRoot, "bin", "preactpress.mjs");

function runDoctor(args: string[], cwd = packageRoot) {
  return spawnSync(process.execPath, [cli, "doctor", ...args, "--format", "json"], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, SUPER_SECRET_TOKEN: "doctor-secret-value" },
  });
}

describe("preactpress doctor", () => {
  it("reports a healthy project as JSON without secrets", () => {
    const result = runDoctor([path.join(packageRoot, "templates", "default")]);
    expect(result.stderr ?? "").not.toContain("doctor-secret-value");
    const report = JSON.parse(result.stdout) as {
      ok: boolean;
      runtime: { node: string; preactpress: string };
      environment: Array<{ id: string; severity: string }>;
      content: unknown[];
    };
    expect(report.runtime.node).toBe(process.versions.node);
    expect(report.runtime.preactpress).toMatch(/^\d+\.\d+\.\d+/);
    expect(report.ok).toBe(true);
    expect(result.status).toBe(0);
    expect(report.environment.some((item) => item.severity === "error")).toBe(false);
  });

  it("fails a broken config, a missing plugin path, and a base URL conflict", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "preactpress-doctor-"));
    await mkdir(path.join(root, ".preactpress"), { recursive: true });
    await writeFile(
      path.join(root, "package.json"),
      JSON.stringify({
        name: "broken",
        private: true,
        devDependencies: { "@preactpress/plugin-missing": "file:./missing-plugin" },
      }),
    );
    await writeFile(
      path.join(root, ".preactpress", "config.ts"),
      `export default { site: { title: "Broken", url: "https://example.com/docs", base: "/other" } }\n`,
    );
    const broken = runDoctor([root]);
    expect(broken.stdout.trim().startsWith("{")).toBe(true);
    expect(broken.stdout).not.toContain("doctor-secret-value");
    const report = JSON.parse(broken.stdout) as {
      ok: boolean;
      environment: Array<{ id: string; severity: string; path: string; fix: string }>;
      content: Array<{ id: string }>;
    };
    expect(broken.status).toBe(1);
    expect(report.ok).toBe(false);
    expect(report.environment.map((item) => item.id)).toEqual(
      expect.arrayContaining(["dependency-path", "base-url"]),
    );
    expect(report.content.map((item) => item.id)).toContain("missing-entry");
    for (const item of report.environment) {
      expect(item.fix.length).toBeGreaterThan(0);
      expect(item.path.length).toBeGreaterThan(0);
    }
    await rm(root, { recursive: true, force: true });
  });
});
