import { expect, test } from "@playwright/test";

const targets = [
  { name: "Get started", path: "/guide/getting-started" },
  { name: "Preact components in MDX", path: "/guide/markdown-and-mdx" },
  { name: "Documentation features included", path: "/guide/configuration" },
  { name: "Static deployment anywhere", path: "/guide/deploy" },
  { name: "Compare all templates →", path: "/guide/templates" },
];

test("landing links honor the site base without a SPA fallback", async ({ page, baseURL }) => {
  const prefix = new URL(baseURL ?? "http://127.0.0.1:4173/").pathname.replace(/\/$/, "");
  await page.goto(baseURL ?? "/");
  await expect(page.getByRole("link", { name: "Get started" })).toHaveAttribute(
    "href",
    `${prefix}/guide/getting-started`,
  );
  await expect(page.getByRole("link", { name: "View demo" })).toHaveAttribute(
    "href",
    "#interactive-demo",
  );

  for (const target of targets) {
    const href = `${prefix}${target.path}`;
    const link = page.getByRole("link", { name: target.name }).first();
    await expect(link).toHaveAttribute("href", href);
    const response = await page.request.get(href);
    expect(response.status(), href).toBe(200);
  }

  const missing = await page.request.get(`${prefix}/this-page-is-not-real`);
  expect(missing.status()).toBe(404);

  await page.getByRole("link", { name: "Get started" }).click();
  await expect(page).toHaveURL(new RegExp(`${prefix}/guide/getting-started/?$`));
  await expect(page.getByRole("heading", { name: "Getting Started", exact: true })).toBeVisible();
  const started = await page.locator("h1").first().textContent();

  await page.goto(baseURL ?? "/");
  const desktopGuide = page
    .getByRole("navigation", { name: "Navigation" })
    .getByRole("link", { name: "Guide", exact: true });
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  await expect(desktopGuide.or(menu)).toBeVisible();
  if (await desktopGuide.isVisible()) {
    await desktopGuide.click();
  } else {
    await menu.click();
    await page
      .locator("#pp-mobile-drawer")
      .getByRole("link", { name: "Guide", exact: true })
      .click();
  }
  await expect(page).toHaveURL(new RegExp(`${prefix}/guide/getting-started/?$`));
  await expect(page.locator("h1").first()).toHaveText(started ?? "");

  await page.goto(`${baseURL ?? "/"}#interactive-demo`);
  await page.reload();
  await expect(page).toHaveURL(/#interactive-demo$/);
  await expect(page.locator("#interactive-demo")).toBeVisible();

  const video = page.locator("video.pp-mkt-hero-video");
  if (await video.count()) {
    const src = await video.getAttribute("src");
    expect(src).toBe(`${prefix}/preactpress-in-30-seconds.mp4`);
    if (prefix) expect(src).not.toContain(`${prefix}/preactpress/`);
    const media = await page.request.get(src ?? "");
    expect(media.status()).toBe(200);
  }
});
