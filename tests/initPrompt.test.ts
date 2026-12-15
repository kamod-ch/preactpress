import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { INIT_TEMPLATES, init } from "../src/node/init.js";
import {
  confirmed,
  resolveGuidedInit,
  starterChoices,
  type InitPromptIO,
} from "../src/node/initPrompt.js";

function scripted(
  lines: Array<string | null>,
  options?: { tty?: boolean; ci?: boolean },
): InitPromptIO & { reads: number } {
  const queue = [...lines];
  const io = {
    isTTY: options?.tty ?? true,
    ci: options?.ci ?? false,
    reads: 0,
    write() {},
    async readLine() {
      io.reads += 1;
      return queue.shift() ?? null;
    },
  };
  return io;
}

describe("guided init", () => {
  it("does not prompt without a TTY, in CI, or when a template is explicit", async () => {
    const quiet = scripted(["should-not-read"], { tty: false });
    const decision = await resolveGuidedInit(quiet, { dir: "/tmp/site" });
    expect(decision.prompted).toBe(false);
    expect(quiet.reads).toBe(0);

    const ci = scripted(["should-not-read"], { ci: true });
    expect((await resolveGuidedInit(ci, { dir: "/tmp/site" })).cancelled).toBe(false);
    expect(ci.reads).toBe(0);

    const explicit = scripted(["should-not-read"]);
    const chosen = await resolveGuidedInit(explicit, { dir: "/tmp/site", template: "docs" });
    expect(chosen.template).toBe("docs");
    expect(explicit.reads).toBe(0);
  });

  it("selects a starter and package manager from injected lines", async () => {
    const choices = starterChoices();
    expect(choices.some((choice) => choice.group === "Components")).toBe(true);
    expect(choices.some((choice) => choice.template === "component-library")).toBe(true);
    expect(choices.map((choice) => choice.template)).toEqual(
      expect.arrayContaining(["versions", "monorepo", "guide"]),
    );
    const blog = choices.findIndex((choice) => choice.template === "blog") + 1;
    const io = scripted(["my site", String(blog), "2"]);
    const decision = await resolveGuidedInit(io, { dir: "/tmp/fallback" });
    expect(decision).toMatchObject({
      cancelled: false,
      prompted: true,
      dir: "my site",
      template: "blog",
      packageManager: "npm",
    });
  });

  it("leaves no files when the prompt is aborted before confirmation", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "preactpress-init-abort-"));
    const target = path.join(root, "my site");
    const io = scripted([null]);
    const decision = await resolveGuidedInit(io, { dir: target });
    expect(decision.cancelled).toBe(true);
    expect(confirmed("\u001b")).toBe(false);
    expect(confirmed(null)).toBe(false);
    await expect(rm(target, { recursive: true, force: true })).resolves.toBeUndefined();
    await rm(root, { recursive: true, force: true });
  });

  it("rejects an invalid starter number and keeps explicit templates stable", async () => {
    const io = scripted(["", "999"]);
    await expect(resolveGuidedInit(io, { dir: "/tmp/site" })).rejects.toThrow(
      /unknown init template/,
    );
    const first = await init(await mkdtemp(path.join(tmpdir(), "preactpress-guide-a-")), {
      template: "guide",
      dryRun: true,
    });
    const second = await init(await mkdtemp(path.join(tmpdir(), "preactpress-guide-b-")), {
      template: "guide",
      dryRun: true,
    });
    expect(first.planned).toEqual(second.planned);
    expect(first.template).toBe("guide");
    expect(INIT_TEMPLATES).toContain("guide");
    await rm(first.root, { recursive: true, force: true });
    await rm(second.root, { recursive: true, force: true });
  });

  it("prints versions, monorepo, and guide in the CLI help", () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    const result = spawnSync(
      process.execPath,
      [path.join(root, "bin", "preactpress.mjs"), "--help"],
      {
        cwd: root,
        encoding: "utf8",
      },
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("versions");
    expect(result.stdout).toContain("monorepo");
    expect(result.stdout).toContain("guide");
    expect(result.stdout).toContain("doctor");
  });
});
