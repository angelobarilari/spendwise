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
