import { expect, test, type Page } from "@playwright/test";

const authEmulatorUrl = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";
const apiKey = "demo-api-key";

test("a verified user can manage due movements and see the authoritative balance", async ({
  page,
}) => {
  test.setTimeout(60_000);

  const email = `phase4-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;
  const password = "Spendwise-e2e-password";
  const createUser = await page.request.post(`${authEmulatorUrl}/accounts:signUp?key=${apiKey}`, {
    data: { email, password, returnSecureToken: true },
  });
  expect(createUser.ok()).toBe(true);
  const { idToken } = (await createUser.json()) as { idToken: string };
  const verificationEmail = await page.request.post(
    `${authEmulatorUrl}/accounts:sendOobCode?key=${apiKey}`,
    {
      data: { requestType: "VERIFY_EMAIL", idToken },
    },
  );
  expect(verificationEmail.ok()).toBe(true);
  const pendingCodes = await page.request.get(
    "http://127.0.0.1:9099/emulator/v1/projects/demo-spendwise/oobCodes",
  );
  const { oobCodes } = (await pendingCodes.json()) as {
    oobCodes: Array<{ email: string; oobLink: string; requestType: string }>;
  };
  const verificationCode = oobCodes.find(
    (code) => code.email === email && code.requestType === "VERIFY_EMAIL",
  );
  if (!verificationCode)
    throw new Error("The Auth Emulator did not create an email verification code.");
  const verifyUser = await page.request.get(verificationCode.oobLink);
  expect(verifyUser.ok()).toBe(true);
  const accountLookup = await page.request.post(
    `${authEmulatorUrl}/accounts:lookup?key=${apiKey}`,
    {
      data: { idToken },
    },
  );
  const { users } = (await accountLookup.json()) as {
    users: Array<{ emailVerified: boolean }>;
  };
  expect(users[0]?.emailVerified).toBe(true);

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
  await page.getByRole("link", { name: "Overview" }).click();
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

  await page.getByRole("link", { name: "Overview" }).click();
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

  await page.getByRole("link", { name: "Overview" }).click();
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
