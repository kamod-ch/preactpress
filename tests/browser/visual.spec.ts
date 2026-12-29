import { expect, test } from "@playwright/test";

async function settle(page: import("@playwright/test").Page) {
  await page.waitForFunction(() => document.documentElement.classList.contains("pp-ready"));
  await page.addStyleTag({
    content:
      'html, body, button, input, a, p, h1, h2, h3 { font-family: "DejaVu Sans", sans-serif !important; }',
  });
}

test("home page has one heading in light and dark", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "webkit-smoke");
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await page.addInitScript((value) => {
      localStorage.setItem("theme", value);
      localStorage.setItem("preactpress-theme", value);
    }, theme);
    await page.goto("/");
    await settle(page);
    await page.waitForFunction(() =>
      [...document.querySelectorAll(".pp-mkt-template img")].every(
        (img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0,
      ),
    );
    await expect(page.locator("h1:visible")).toHaveCount(1);
    await expect(page.locator("main")).toHaveScreenshot(
      `home-${testInfo.project.name}-${theme}.png`,
      {
        mask: [page.locator("video"), page.locator(".pp-doc-meta")],
      },
    );
  }
});

test("guide page keeps a stable frame", async ({ page }, testInfo) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.addInitScript(() => {
    localStorage.setItem("theme", "light");
    localStorage.setItem("preactpress-theme", "light");
  });
  await page.goto("/guide/getting-started");
  await settle(page);
  const skip = page.locator(".pp-skip-link");
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await expect(page.locator("main")).toContainText("Getting Started");
  await expect(page.locator("main")).toHaveScreenshot(`guide-${testInfo.project.name}-light.png`, {
    mask: [page.locator(".pp-doc-meta")],
  });
});

test("dark guide and missing page stay readable", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium");
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.addInitScript(() => {
    localStorage.setItem("theme", "dark");
    localStorage.setItem("preactpress-theme", "dark");
  });
  await page.goto("/guide/getting-started");
  await settle(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("main")).toHaveScreenshot("guide-desktop-dark.png", {
    mask: [page.locator(".pp-doc-meta")],
  });
  await page.goto("/missing-visual-page");
  await expect(page.locator("body")).toContainText(/not found|404/i);
});
