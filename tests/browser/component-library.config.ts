import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "component-library.spec.ts",
  workers: 1,
  use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:4177" },
  webServer: {
    cwd: fileURLToPath(new URL("../..", import.meta.url)),
    command:
      "node ./bin/preactpress.mjs build templates/component-library --base /library/ && node ./bin/preactpress.mjs preview templates/component-library --base /library/ --host 127.0.0.1 --port 4177",
    url: "http://127.0.0.1:4177/library/",
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
  },
});
