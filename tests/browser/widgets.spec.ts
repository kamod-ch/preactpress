import { expect, test } from "@playwright/test";

test.describe("optional analytics and feedback", () => {
  test("counts one pageview per navigation under the docs base", async ({ page, baseURL }) => {
    const requests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("matomo.php")) requests.push(request.url());
    });
    await page.goto(baseURL ?? "/");
    await expect
      .poll(() => requests.filter((url) => url.includes("action_name=pageview")).length)
      .toBe(1);
    expect(requests.some((url) => url.includes("action_name=entry"))).toBe(true);
    expect(requests.join("\n")).not.toContain("q=");
    await page
      .getByRole("navigation", { name: "Navigation" })
      .first()
      .getByRole("link", { name: "Guide" })
      .click();
    await expect
      .poll(() => requests.filter((url) => url.includes("action_name=pageview")).length)
      .toBe(2);
    await page.goBack();
    await expect
      .poll(() => requests.filter((url) => url.includes("action_name=pageview")).length)
      .toBe(3);
    await page.getByRole("button", { name: "Install" }).click();
    await page.getByRole("button", { name: "Open example" }).click();
    await expect
      .poll(() => requests.filter((url) => url.includes("action_name=install")).length)
      .toBe(1);
    await expect
      .poll(() => requests.filter((url) => url.includes("action_name=example")).length)
      .toBe(1);
  });

  test("submits feedback from the keyboard and on a narrow viewport", async ({ page, baseURL }) => {
    await page.goto(baseURL ?? "/");
    const yes = page.getByRole("button", { name: "Yes" });
    await expect(yes).toBeVisible();
    await yes.focus();
    await page.keyboard.press("Enter");
    const send = page.getByRole("button", { name: "Send feedback" });
    await send.focus();
    await page.keyboard.press("Enter");
    const thanks = page.getByText("Thanks for the feedback.");
    await expect(thanks).toBeVisible();
    await expect(thanks).toBeFocused();
    await page.getByRole("button", { name: "Change answer" }).click();
    await expect(thanks).toBeHidden();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${baseURL ?? "/"}guide`);
    await expect(page.getByRole("button", { name: "No" })).toBeVisible();
  });
});
