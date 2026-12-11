import { expect, test, type Page } from "@playwright/test";
import { z } from "zod";

const supabaseUrl = process.env.E2E_SUPABASE_URL;
const serviceRoleKey = process.env.E2E_SUPABASE_SERVICE_ROLE_KEY;
const syntheticUserIds: string[] = [];

const createUserResponseSchema = z.object({
  id: z.string().optional(),
  user: z.object({ id: z.string() }).optional(),
});

test.afterEach(async ({ request }) => {
  if (!supabaseUrl || !serviceRoleKey) {
    if (syntheticUserIds.length > 0) {
      throw new Error("Local Supabase credentials were not loaded for synthetic user cleanup.");
    }
    return;
  }

  const userIds = syntheticUserIds.splice(0);
  for (const userId of userIds) {
    const cleanup = await request.delete(`${supabaseUrl}/auth/v1/admin/users/${userId}`, {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
    });
    expect(cleanup.ok()).toBe(true);
  }
});

test("logout and account switching do not expose another account's wallet", async ({ page }) => {
  test.setTimeout(60_000);

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Local Supabase credentials were not loaded for the browser test.");
  }

  const firstUser = await createVerifiedUser(page);
  const secondUser = await createVerifiedUser(page);

  await signIn(page, firstUser.email, firstUser.password);
  await expect(page.getByRole("heading", { name: "Start with your current balance" })).toBeVisible({
    timeout: 15_000,
  });
  await createWallet(page, "First account wallet");
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByLabel("Wallet name")).toHaveValue("First account wallet");

  await signOut(page);
  await signIn(page, secondUser.email, secondUser.password);
  await expect(page.getByRole("heading", { name: "Start with your current balance" })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByLabel("Wallet name")).toHaveValue("");
  await expect(page.getByText("First account wallet")).toHaveCount(0);

  await createWallet(page, "Second account wallet");
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByLabel("Wallet name")).toHaveValue("Second account wallet");

  await signOut(page);
  await signIn(page, firstUser.email, firstUser.password);
  await expect(page).toHaveURL(/\/app\/dashboard$/);
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByLabel("Wallet name")).toHaveValue("First account wallet");
  await expect(page.getByText("Second account wallet")).toHaveCount(0);
});

async function createVerifiedUser(page: Page): Promise<{ email: string; password: string }> {
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Local Supabase credentials were not loaded for the browser test.");
  }

  const email = `auth-switch-${crypto.randomUUID()}@example.test`;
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
  const userId = createdBody.user?.id ?? createdBody.id;
  if (!userId) throw new Error("Supabase Auth did not return the synthetic user ID.");
  syntheticUserIds.push(userId);
  return { email, password };
}

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/app\/dashboard$/);
}

async function signOut(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
}

async function createWallet(page: Page, name: string): Promise<void> {
  await page.getByLabel("Wallet name").fill(name);
  await page.getByLabel("Opening balance").fill("1000");
  await page.getByRole("button", { name: "Save wallet" }).click();
  await expect(page.getByRole("heading", { name: "Your plan" })).toBeVisible();
}
