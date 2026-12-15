import { expect, test } from "@playwright/test";

test("local fallback supports keyboard navigation, base paths and empty results", async ({
  page,
}) => {
  const indexRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("preactpress-search.json")) indexRequests.push(request.url());
  });
  await page.goto("/manual/guide/getting-started");
  await page.waitForFunction(() => document.documentElement.classList.contains("pp-ready"));
  expect(indexRequests).toEqual([]);
  const input = page.locator(".pp-sidebar input[type=search]");
  // Reach the field using only Tab from the initial document focus.
  for (let i = 0; i < 30 && !(await input.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(input).toBeFocused();
  await page.keyboard.type("routng");
  const result = page.locator(".pp-sidebar .pp-search-results a").first();
  await expect(result).toContainText("Routing");
  await expect(result).toHaveAttribute("href", "/manual/guide/routing");
  await page.keyboard.press("Tab");
  await expect(result).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/manual\/guide\/routing$/);
  await expect(page.locator("main h1#routing")).toContainText("Routing");
  await input.fill("zzznomatch");
  await expect(page.locator(".pp-sidebar .pp-search-results")).toHaveCount(0);
  await expect(page.locator(".pp-sidebar [role=status]")).toHaveText(/Search results: 0/i);
  expect(indexRequests).toEqual(["http://127.0.0.1:4175/manual/preactpress-search.json"]);
  await input.blur();
  await input.focus();
  await page.keyboard.type("r");
  expect(indexRequests).toHaveLength(1);
});

test("mobile search and a retried network error stay on one index", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let fail = true;
  await page.route("**/preactpress-search.json", (route) => {
    if (fail) {
      fail = false;
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/manual/guide/getting-started");
  await page.waitForFunction(() => document.documentElement.classList.contains("pp-ready"));
  await page.getByRole("button", { name: "Menu" }).click();
  const input = page.locator("#pp-mobile-drawer input[type=search]");
  await input.fill("routing");
  const retry = page.locator("#pp-mobile-drawer").getByRole("button", { name: "Retry" });
  await expect(retry).toBeVisible();
  await retry.click();
  await expect(page.locator("#pp-mobile-drawer .pp-search-results")).toContainText("Routing");
});

test("a late index response does not replace the page after a locale change", async ({ page }) => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/preactpress-search.json", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/manual/guide/getting-started");
  await page.waitForFunction(() => document.documentElement.classList.contains("pp-ready"));
  await page.locator(".pp-sidebar input[type=search]").focus();
  await page.goto("/manual/de/guide/getting-started");
  release?.();
  await page.waitForFunction(() => document.documentElement.classList.contains("pp-ready"));
  await expect(page).toHaveURL(/\/manual\/de\/guide\/getting-started$/);
  const input = page.locator(".pp-sidebar input[type=search]");
  await input.fill("erstellen");
  const result = page.locator(".pp-sidebar .pp-search-results a").first();
  await expect(result).toBeVisible();
  await expect(result).toHaveAttribute("href", /\/manual\/de\/guide\/getting-started/);
});
