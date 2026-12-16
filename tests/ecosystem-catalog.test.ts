import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);

describe("ecosystem catalog", () => {
  it("matches the publishable workspace packages", async () => {
    const result = await execFileAsync(
      process.execPath,
      ["./scripts/ecosystem-catalog.mjs", "--check"],
      { cwd: path.resolve(import.meta.dirname, "..") },
    );
    expect(result.stdout).toContain("ecosystem catalog OK");
  });
});
