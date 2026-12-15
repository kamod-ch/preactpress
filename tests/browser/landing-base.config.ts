import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "landing-links.spec.ts",
  workers: 1,
  use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:4176/preactpress/" },
  webServer: {
    cwd: fileURLToPath(new URL("../..", import.meta.url)),
    env: {
      NODE_ENV: "production",
      PREACTPRESS_OFFICIAL_SITE: "1",
      VITE_PREACTPRESS_DEMO_VIDEO: "/preactpress-in-30-seconds.mp4",
    },
    command:
      "node ./bin/preactpress.mjs build templates/docs --base /preactpress/ && node ./bin/preactpress.mjs preview templates/docs --base /preactpress/ --host 127.0.0.1 --port 4176",
    url: "http://127.0.0.1:4176/preactpress/",
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
