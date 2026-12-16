import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/browser",
  // This spec needs its dedicated /manual/ build and server (see local-search.config.ts).
  testIgnore: ["local-search.spec.ts", "component-library.spec.ts", "widgets.spec.ts"],
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "on-first-retry",
  },
  webServer: {
    command:
      "pnpm run build:docs && node ./bin/preactpress.mjs preview templates/docs --host 127.0.0.1 --port 4173",
    url: "http://127.0.0.1:4173/guide/getting-started",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: "mobile-chromium",
      use: {
        ...devices["Pixel 7"],
      },
    },
    {
      name: "desktop-chromium",
      use: {
        ...devices["Desktop Chrome"],
      },
    },
    {
      name: "webkit-smoke",
      use: {
        ...devices["Desktop Safari"],
      },
      testMatch: [
        "**/page-ready.spec.ts",
        "**/default-theme-mobile.spec.ts",
        "**/default-theme-a11y.spec.ts",
      ],
    },
  ],
});
