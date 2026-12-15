import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ConsumerGateError,
  assertInstalledOutsideCheckout,
  assertVersionRanges,
} from "../scripts/packed-consumer-lib.mjs";
import { PACKAGE_ROOT } from "../src/node/packageRoot.js";

describe("packed consumer gate", () => {
  it("rejects workspace specs and checkout installs before publish", async () => {
    expect(() =>
      assertVersionRanges(
        { devDependencies: { "@kamod-ch/preactpress": "file:../.." } },
        { "@kamod-ch/preactpress": "^3.3.2" },
      ),
    ).toThrow(ConsumerGateError);

    const site = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-gate-"));
    try {
      const link = path.join(site, "node_modules", "@kamod-ch", "preactpress");
      await fs.mkdir(path.dirname(link), { recursive: true });
      await fs.symlink(PACKAGE_ROOT, link, "dir");
      await expect(
        assertInstalledOutsideCheckout(site, "@kamod-ch/preactpress", PACKAGE_ROOT),
      ).rejects.toThrow(/checkout/);
    } finally {
      await fs.rm(site, { recursive: true, force: true });
    }
  });
});
