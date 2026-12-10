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

test("public crawler assets are served without SPA fallback", async ({ request }) => {
  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBeTruthy();
  expect(await robots.text()).toContain("Disallow: /app");

  const headers = await request.get("/_headers");
  expect(headers.ok()).toBeTruthy();
  const rules = await headers.text();
  for (const route of ["/app", "/app/*"]) {
    expect(rules).toContain(
      `${route}\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: private, no-store`,
    );
  }

  const favicon = await request.get("/favicon.svg");
  expect(favicon.ok()).toBeTruthy();
  expect(favicon.headers()["content-type"]).toContain("image/svg+xml");
});

test("mobile landing page retains a usable tools call to action", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/");
  const action = page.getByRole("link", { name: /Try the free tools/i });
  await expect(action).toBeVisible();
  await expect(action).toHaveCSS("min-height", "48px");
  const signIn = page.getByRole("link", { name: "Sign in" });
  await expect(signIn).toBeVisible();
  await expect(signIn).toHaveClass(/bg-emerald-800/);
  await expect(page.getByRole("link", { name: "Create account", exact: true })).toBeHidden();
  const localeBounds = await page.getByLabel("Language").boundingBox();
  const chevronBounds = await page.locator("header select + svg").boundingBox();
  if (localeBounds === null || chevronBounds === null) {
    throw new Error("The mobile locale selector or its chevron is not rendered.");
  }
  const localeRight = localeBounds.x + localeBounds.width;
  const chevronRight = chevronBounds.x + chevronBounds.width;
  expect(localeRight - chevronRight).toBeGreaterThanOrEqual(8);
});

test("landing page does not overflow supported mobile widths", async ({ page }) => {
  await page.goto("/");

  for (const width of [320, 375, 390, 768]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }
});

test("sign-in fields can be reached in order with the keyboard", async ({ page }) => {
  await page.goto("/sign-in");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Email address")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Password")).toBeFocused();
});

test("public calculator produces a result and reflows without horizontal overflow", async ({
  page,
}) => {
  await page.goto("/tools/daily-budget");
  await expect(page.getByRole("heading", { name: "Daily budget" })).toBeVisible();
  await page.setViewportSize({ width: 375, height: 667 });
  const currencyBounds = await page.getByLabel("Currency").boundingBox();
  const balanceBounds = await page.getByLabel("Current balance").boundingBox();
  expect(currencyBounds?.height).toBe(balanceBounds?.height);
  expect(currencyBounds?.width).toBe(balanceBounds?.width);
  await page.getByRole("button", { name: "Calculate" }).click();
  await expect(page.getByRole("heading", { name: "Estimated available per day" })).toBeVisible();

  for (const width of [305, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const { clientWidth, scrollWidth } = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    await expect(page.getByRole("button", { name: "Calculate" })).toBeVisible();
  }
});
