import { expect, test } from "@playwright/test";

test("landing page provides a path to the free financial tools", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Plan your money with confidence." }),
  ).toBeVisible();
  await page.getByRole("link", { name: /Try the free tools/i }).click();
  await expect(page).toHaveURL(/\/tools$/);
  await expect(page.getByRole("heading", { name: "Free financial tools" })).toBeVisible();
});

test("mobile landing page retains a usable tools call to action", async ({ page }) => {
  await page.goto("/");
  const action = page.getByRole("link", { name: /Try the free tools/i });
  await expect(action).toBeVisible();
  await expect(action).toHaveCSS("min-height", "48px");
});

test("sign-in fields can be reached in order with the keyboard", async ({ page }) => {
  await page.goto("/sign-in");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Email address")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Password")).toBeFocused();
});

test("public calculator produces a result at the supported responsive widths", async ({ page }) => {
  await page.goto("/tools/daily-budget");
  await expect(page.getByRole("heading", { name: "Daily budget" })).toBeVisible();
  await page.getByRole("button", { name: "Calculate" }).click();
  await expect(page.getByRole("heading", { name: "Estimated available per day" })).toBeVisible();

  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await expect(page.getByRole("button", { name: "Calculate" })).toBeVisible();
  }
});
