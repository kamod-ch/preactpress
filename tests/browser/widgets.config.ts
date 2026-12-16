import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "widgets.spec.ts",
  workers: 1,
  use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:4188/docs/" },
  webServer: {
    cwd: fileURLToPath(new URL("../..", import.meta.url)),
    command:
      "node ./bin/preactpress.mjs build tests/fixtures/widgets --base /docs/ && node ./bin/preactpress.mjs preview tests/fixtures/widgets --base /docs/ --host 127.0.0.1 --port 4188",
    url: "http://127.0.0.1:4188/docs/",
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
