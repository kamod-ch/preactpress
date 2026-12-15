import { expect, test } from "@playwright/test";

async function ready(page: import("@playwright/test").Page) {
  await page.waitForFunction(() => document.documentElement.classList.contains("pp-ready"));
}

test("static explorer content is present without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/library/components/button");
  await expect(page.locator("main")).toContainText("Save");
  await expect(page.locator("main")).toContainText("variant");
  await expect(page.locator("main")).toContainText('from "./ui/Button"');
  await context.close();
});

test("controls, reset, copy, themes, and focus stay inside the explorer", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("/library/guide/adding-a-component");
  await ready(page);
  expect(requests.some((url) => url.includes("island"))).toBe(false);

  await page.goto("/library/");
  await ready(page);
  await expect.poll(() => requests.some((url) => url.includes("island"))).toBe(true);
  const button = page.locator("[data-pp-explorer='Button']");
  const input = page.locator("[data-pp-explorer='Input']");
  await button.getByLabel("variant").selectOption("outline");
  await expect(button.locator("[data-pp-explorer-tsx]")).toContainText('variant="outline"');
  await expect(input.locator("[data-pp-explorer-tsx]")).not.toContainText('variant="outline"');
  await button.getByLabel("Hide default props").check();
  await button.getByLabel("variant").selectOption("default");
  await expect(button.locator("[data-pp-explorer-tsx]")).not.toContainText("variant=");
  await button.getByRole("button", { name: "Reset" }).click();
  await expect(button.locator("[data-pp-explorer-tsx]")).toContainText('variant="default"');
  await button.getByRole("button", { name: "Copy example" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("Button");
  const themeBefore = await page.locator("html").getAttribute("data-theme");
  await button.getByRole("button", { name: "Dark theme", exact: true }).click();
  await expect(button.locator(".pp-explorer-stage")).toHaveAttribute("data-theme", "dark");
  expect(await page.locator("html").getAttribute("data-theme")).toBe(themeBefore);
  await expect(button.locator("[data-pp-explorer-contrast]")).toContainText(
    /Measured contrast|Not evaluated/,
  );
  await button.locator("[data-pp-explorer-playground]").fill("export const edited = true;");
  await expect(button.getByLabel("variant")).toHaveValue("default");
  await button.getByRole("tab", { name: "Props" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(button.getByRole("tab", { name: "Source" })).toBeFocused();
  const duration = await button
    .locator(".pp-explorer-stage")
    .evaluate((element) => getComputedStyle(element).transitionDuration);
  expect(duration === "0s" || duration === "0s, 0s").toBe(true);
});

test("dialog focus returns, narrow layout holds, and prop links survive reload", async ({
  page,
}) => {
  await page.goto("/library/components/dialog#prop-open");
  await ready(page);
  await expect(page).toHaveURL(/\/library\/components\/dialog#prop-open$/);
  await expect(page.locator("#prop-open")).toBeVisible();
  const dialog = page.locator("[data-pp-explorer='Dialog']");
  const open = dialog.getByRole("button", { name: "Open dialog" });
  await open.click();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(open).toBeFocused();
  await page.setViewportSize({ width: 320, height: 700 });
  const overflow = await page
    .locator("[data-pp-explorer='Dialog']")
    .evaluate((element) => element.scrollWidth <= element.clientWidth + 1);
  expect(overflow).toBe(true);
});

test("search finds Button.variant, keeps the manual Badge page, and ignores unknown props", async ({
  page,
}) => {
  await page.goto("/library/components/badge");
  await ready(page);
  await expect(page.locator("main")).toContainText("Hand-written Badge page");
  await page.goto("/library/guide/unknown");
  await ready(page);
  await expect(page.locator("main")).toContainText('Unknown component id "Nope"');
  const input = page.locator(".pp-sidebar input[type=search]");
  await input.fill("Button.variant");
  const hit = page.locator(".pp-sidebar .pp-search-results a").first();
  await expect(hit).toHaveAttribute("href", /\/library\/components\/button#prop-variant/);
  await input.fill("Button.missing");
  await expect(page.locator(".pp-sidebar .pp-search-results")).toHaveCount(0);
});

test("explorer stage keeps a stable light and dark frame", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("/library/components/button");
  await ready(page);
  await expect(page.locator("[data-pp-explorer='Button']")).toHaveAttribute(
    "data-pp-explorer-ready",
    "true",
  );
  const stage = page.locator("[data-pp-explorer='Button'] .pp-explorer-stage");
  await expect(stage).toHaveScreenshot("explorer-button-light.png");
  await page
    .locator("[data-pp-explorer='Button']")
    .getByRole("button", { name: "Dark theme", exact: true })
    .click();
  await expect(stage).toHaveScreenshot("explorer-button-dark.png");
});
