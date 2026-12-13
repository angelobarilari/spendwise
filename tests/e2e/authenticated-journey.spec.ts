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

test("a verified user can manage due movements and see the authoritative balance", async ({
  page,
}) => {
  test.setTimeout(60_000);

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Local Supabase credentials were not loaded for the browser test.");
  }
  const email = `phase4-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;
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
  await page.getByLabel("Wallet name").fill("E2E wallet");
  await page.getByLabel("Opening balance").fill("1000");
  await page.getByRole("button", { name: "Save wallet" }).click();
  await expect(page.getByRole("heading", { name: "Your plan" })).toBeVisible();

  const today = await page.evaluate(() => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  });
  await addDueMovement(page, "E2E paycheck", "income", today);

  await expect(
    page.getByRole("heading", { name: "Does this movement still need attention?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirm received" }).click();
  await expect(page.getByRole("heading", { name: "Confirm this movement?" })).toBeVisible();
  await page.getByRole("spinbutton", { name: /Amount received/ }).fill("110");
  const snapshotAcknowledgement = page.getByRole("checkbox", {
    name: "This happened after the opening balance was recorded.",
  });
  if (await snapshotAcknowledgement.isVisible()) await snapshotAcknowledgement.check();
  await page.getByRole("button", { name: "Confirm movement" }).click();

  await expect(
    page.getByRole("heading", { name: "Does this movement still need attention?" }),
  ).toHaveCount(0);

  await page.getByRole("link", { name: "Transactions" }).click();
  const paycheck = page.getByRole("listitem").filter({ hasText: "E2E paycheck" });
  await paycheck.getByRole("button", { name: "Correct" }).click();
  await expect(page.getByRole("heading", { name: "Correct confirmed details" })).toBeVisible();
  await page.getByRole("spinbutton", { name: /Amount received/ }).fill("105");
  const correctionAcknowledgement = page.getByRole("checkbox", {
    name: "This happened after the opening balance was recorded.",
  });
  if (await correctionAcknowledgement.isVisible()) await correctionAcknowledgement.check();
  await page.getByRole("button", { name: "Save correction" }).click();

  await paycheck.getByRole("button", { name: "Void confirmation" }).click();
  await expect(page.getByRole("heading", { name: "Void this confirmation?" })).toBeVisible();
  await page.getByLabel("Reason for voiding").fill("Duplicate entry in the test");
  await page.getByRole("dialog").getByRole("button", { name: "Void confirmation" }).click();
  await page
    .getByRole("navigation", { name: "Account navigation" })
    .getByRole("link", { name: "Overview" })
    .click();
  await expect(page.getByRole("heading", { name: "Current balance" }).locator("..")).toContainText(
    "1,000",
  );

  await addDueMovement(page, "E2E bill kept pending", "expense", today);
  await expect(
    page.getByRole("heading", { name: "Does this movement still need attention?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Not yet" }).click();
  await expect(
    page.getByRole("listitem").filter({ hasText: "E2E bill kept pending" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Transactions" }).click();
  const bill = page.getByRole("listitem").filter({ hasText: "E2E bill kept pending" });
  await bill.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("heading", { name: "Edit planned movement" })).toBeVisible();
  await page.getByLabel("Description").fill("E2E edited bill");
  await page.getByRole("button", { name: "Save movement" }).click();
  await expect(page.getByText("E2E edited bill")).toBeVisible();

  await page
    .getByRole("navigation", { name: "Account navigation" })
    .getByRole("link", { name: "Overview" })
    .click();
  const tomorrow = await page.evaluate(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  });
  await addDueMovement(page, "E2E rescheduled bill", "expense", today);
  await expect(
    page.getByRole("heading", { name: "Does this movement still need attention?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Reschedule" }).click();
  await expect(page.getByRole("heading", { name: "Choose a new due date" })).toBeVisible();
  await page.locator("#action-date").fill(tomorrow);
  await page.getByRole("dialog").getByRole("button", { name: "Reschedule" }).click();
  await expect(
    page.getByRole("heading", { name: "Does this movement still need attention?" }),
  ).toHaveCount(0);

  await addDueMovement(page, "E2E canceled bill", "expense", today);
  await expect(
    page.getByRole("heading", { name: "Does this movement still need attention?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel pending movement" }).click();
  await expect(page.getByRole("heading", { name: "Cancel this pending movement?" })).toBeVisible();
  const cancelDialog = page.getByRole("dialog", { name: "Cancel this pending movement?" });
  await cancelDialog.getByRole("button", { name: "Cancel pending movement" }).click();
  await expect(page.getByRole("heading", { name: "Cancel this pending movement?" })).toHaveCount(0);

  await page.getByRole("link", { name: "Transactions" }).click();
  const canceledBill = page.getByRole("listitem").filter({ hasText: "E2E canceled bill" });
  await expect(canceledBill.getByText("Canceled", { exact: true })).toBeVisible();

  await page
    .getByRole("navigation", { name: "Account navigation" })
    .getByRole("link", { name: "Overview" })
    .click();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your plan" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Does this movement still need attention?" }),
  ).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Current balance" }).locator("..")).toContainText(
    "1,000",
  );
  await expect(page.getByText("E2E edited bill")).toBeVisible();
});

async function addDueMovement(
  page: Page,
  description: string,
  type: "income" | "expense",
  dueDate: string,
): Promise<void> {
  await page.getByRole("button", { name: "Add movement" }).click();
  await page.getByLabel("Movement type").selectOption(type);
  await page.getByLabel("Description").fill(description);
  await page.getByLabel("Expected amount").fill("100");
  await page.getByLabel("Due date").fill(dueDate);
  await page.getByRole("button", { name: "Save movement" }).click();
}
