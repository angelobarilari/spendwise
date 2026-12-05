import { transactionViewSchema, walletSchema } from "@spendwise/contracts";
import { civilDateAt } from "@spendwise/domain";
import { I18nProvider } from "@lingui/react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "../../../localization/i18n";
import { TransactionForm } from "./TransactionForm";

const mocks = vi.hoisted(() => ({
  createTransaction: vi.fn(),
  updateTransaction: vi.fn(),
}));

vi.mock("../../api", () => ({
  useCreateTransactionMutation: () => ({
    mutateAsync: mocks.createTransaction,
    isPending: false,
  }),
  useUpdateTransactionMutation: () => ({
    mutateAsync: mocks.updateTransaction,
    isPending: false,
  }),
}));

const today = civilDateAt(new Date(), "UTC");
const wallet = walletSchema.parse({
  id: "wallet-1",
  name: "Primary",
  currency: "BRL",
  openingBalanceMinor: 100_000,
  snapshotLocalDate: today,
  timeZone: "UTC",
  version: 1,
});
const pendingTransaction = transactionViewSchema.parse({
  id: "bill-1",
  type: "expense",
  description: "Electricity",
  expectedAmountMinor: 4_500,
  currency: "BRL",
  dueDate: today,
  status: "PENDING",
  version: 1,
  displayStatus: "PENDING",
  accountLocalToday: today,
});

function renderTransactionForm(transaction?: typeof pendingTransaction) {
  return render(
    <I18nProvider i18n={i18n}>
      <TransactionForm
        open
        onOpenChange={vi.fn()}
        uid="user-1"
        wallet={wallet}
        {...(transaction ? { transaction } : {})}
      />
    </I18nProvider>,
  );
}

describe("TransactionForm", () => {
  beforeEach(() => {
    i18n.activate("en");
    mocks.createTransaction.mockReset().mockResolvedValue({});
    mocks.updateTransaction.mockReset().mockResolvedValue({});
  });

  it("requires same-day snapshot acknowledgement before saving a completed movement", async () => {
    const user = userEvent.setup();
    renderTransactionForm();

    await user.type(await screen.findByLabelText(/Description/), "Electricity");
    await user.type(screen.getByLabelText(/Expected amount/), "50");
    await user.click(screen.getByRole("checkbox", { name: /This movement already happened/ }));
    await user.type(screen.getByLabelText(/Amount paid/), "45");
    await user.click(screen.getByRole("button", { name: "Save movement" }));

    expect(
      await screen.findByText("Confirm that this movement happened after the opening snapshot."),
    ).toBeVisible();
    expect(mocks.createTransaction).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("checkbox", {
        name: "This happened after the opening balance was recorded.",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Save movement" }));

    expect(mocks.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "CONFIRMED",
        confirmedAmountMinor: 4_500,
        effectiveDate: today,
        sameDaySnapshotAcknowledged: true,
      }),
    );
  });

  it("edits an existing planned movement through the update mutation", async () => {
    const user = userEvent.setup();
    renderTransactionForm(pendingTransaction);

    const description = await screen.findByLabelText(/Description/);
    await user.clear(description);
    await user.type(description, "Updated electricity");
    fireEvent.change(screen.getByLabelText(/Expected amount/), { target: { value: "55" } });
    await user.click(screen.getByRole("button", { name: "Save movement" }));

    expect(mocks.updateTransaction).toHaveBeenCalledWith({
      id: "bill-1",
      input: expect.objectContaining({
        expectedVersion: 1,
        description: "Updated electricity",
        expectedAmountMinor: 5_500,
      }),
    });
  });

  it("allows saving a movement without a description", async () => {
    const user = userEvent.setup();
    renderTransactionForm();

    fireEvent.change(screen.getByLabelText(/Expected amount/), { target: { value: "50" } });
    await user.click(screen.getByRole("button", { name: "Save movement" }));

    expect(mocks.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ description: "", expectedAmountMinor: 5_000 }),
    );
  });
});
