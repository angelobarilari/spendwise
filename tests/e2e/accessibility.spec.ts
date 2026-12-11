import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { z } from "zod";

const supabaseUrl = process.env.E2E_SUPABASE_URL;
const serviceRoleKey = process.env.E2E_SUPABASE_SERVICE_ROLE_KEY;
let syntheticUserId: string | undefined;

const createUserResponseSchema = z.object({
  id: z.string().optional(),
  user: z.object({ id: z.string() }).optional(),
});

test.afterEach(async ({ request }) => {
  if (!syntheticUserId || !supabaseUrl || !serviceRoleKey) return;
  const cleanup = await request.delete(`${supabaseUrl}/auth/v1/admin/users/${syntheticUserId}`, {
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
    },
  });
  expect(cleanup.ok()).toBe(true);
  syntheticUserId = undefined;
});

for (const { name, path } of [
  { name: "landing", path: "/" },
  { name: "daily budget calculator", path: "/tools/daily-budget" },
  { name: "sign-in", path: "/sign-in" },
]) {
  test(`${name} page has no WCAG 2.1 A/AA accessibility violations`, async ({ page }) => {
    await page.goto(path);
    await expectNoAccessibilityViolations(page, name);
  });
}

test("authenticated dashboard has no WCAG 2.1 A/AA accessibility violations", async ({ page }) => {
  test.setTimeout(60_000);

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Local Supabase credentials were not loaded for the browser test.");
  }

  const email = `accessibility-${crypto.randomUUID()}@example.test`;
  const password = "Spendwise-e2e-password";
  const createUser = await page.request.post(`${supabaseUrl}/auth/v1/admin/users`, {
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
    },
    data: { email, password, email_confirm: true },
  });
  expect(createUser.ok()).toBe(true);
  const createdBody = createUserResponseSchema.parse(await createUser.json());
  syntheticUserId = createdBody.user?.id ?? createdBody.id;
  if (!syntheticUserId) throw new Error("Supabase Auth did not return the synthetic user ID.");

  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/app\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Start with your current balance" })).toBeVisible({
    timeout: 15_000,
  });
  await page.getByLabel("Wallet name").fill("Accessibility test wallet");
  await page.getByLabel("Opening balance").fill("1000");
  await page.getByRole("button", { name: "Save wallet" }).click();
  await expect(page.getByRole("heading", { name: "Your plan" })).toBeVisible();

  await expectNoAccessibilityViolations(page, "authenticated dashboard");

  for (const screen of [
    { name: "transactions", label: "Transactions", path: "/app/transactions" },
    { name: "calendar", label: "Calendar", path: "/app/calendar" },
    { name: "settings", label: "Settings", path: "/app/settings" },
  ]) {
    await page
      .getByRole("navigation", { name: "Account navigation" })
      .getByRole("link", { name: screen.label })
      .click();
    await expect(page).toHaveURL(new RegExp(`${screen.path}$`));
    await expect(page.getByRole("heading", { name: screen.label, exact: true })).toBeVisible();
    await expectNoAccessibilityViolations(page, `authenticated ${screen.name}`);
  }
});

async function expectNoAccessibilityViolations(page: Page, name: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const violations = results.violations.map(({ id, impact, description, nodes }) => ({
    id,
    impact,
    description,
    nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
  }));
  expect(violations, `${name} accessibility violations`).toEqual([]);
}
