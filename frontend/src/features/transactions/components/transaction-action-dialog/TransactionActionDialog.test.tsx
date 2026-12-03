import { I18nProvider } from "@lingui/react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TransactionView, Wallet } from "@spendwise/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "../../../localization/i18n";
import type { TransactionAction } from "../../schemas/transaction-action-form-schema";
import { TransactionActionDialog } from "./TransactionActionDialog";

const mocks = vi.hoisted(() => ({
  confirm: vi.fn(),
  reschedule: vi.fn(),
  cancel: vi.fn(),
  correct: vi.fn(),
  reverse: vi.fn(),
}));

vi.mock("../../api", () => ({
  useCancelTransactionMutation: () => ({ mutateAsync: mocks.cancel, isPending: false }),
  useConfirmTransactionMutation: () => ({ mutateAsync: mocks.confirm, isPending: false }),
  useCorrectTransactionMutation: () => ({ mutateAsync: mocks.correct, isPending: false }),
  useRescheduleTransactionMutation: () => ({ mutateAsync: mocks.reschedule, isPending: false }),
  useReverseTransactionMutation: () => ({ mutateAsync: mocks.reverse, isPending: false }),
}));

const wallet: Wallet = {
  id: "wallet_1",
  name: "Primary",
  currency: "USD",
  openingBalanceMinor: 100_000,
  snapshotLocalDate: "2026-03-10",
  timeZone: "America/New_York",
  version: 1,
};

const transaction: TransactionView = {
  id: "transaction_1",
  type: "income",
  description: "Paycheck",
  expectedAmountMinor: 12_500,
  currency: "USD",
  dueDate: "2026-03-10",
  status: "PENDING",
  version: 3,
  displayStatus: "PENDING",
  accountLocalToday: "2026-03-10",
};

const confirmedTransaction: TransactionView = {
  ...transaction,
  status: "CONFIRMED",
  confirmedAmountMinor: 12_500,
  effectiveDate: "2026-03-10",
  displayStatus: "CONFIRMED",
};

function renderAction(action: TransactionAction, selected = transaction) {
  const onOpenChange = vi.fn();
  render(
    <I18nProvider i18n={i18n}>
      <TransactionActionDialog
        open
        onOpenChange={onOpenChange}
        uid="owner_1"
        wallet={wallet}
        transaction={selected}
        action={action}
      />
    </I18nProvider>,
  );
  return onOpenChange;
}

describe("TransactionActionDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    i18n.activate("en");
    mocks.confirm.mockResolvedValue(undefined);
    mocks.reschedule.mockResolvedValue(undefined);
  });

  it("requires the same-day snapshot acknowledgement before confirming actual income", async () => {
    const user = userEvent.setup();
    const onOpenChange = renderAction("confirm");

    await user.click(screen.getByRole("button", { name: "Confirm movement" }));
    expect(
      await screen.findByText("Confirm that this movement happened after the opening snapshot."),
    ).toBeVisible();
    expect(mocks.confirm).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("checkbox", {
        name: "This happened after the opening balance was recorded.",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Confirm movement" }));

    await waitFor(() => expect(mocks.confirm).toHaveBeenCalledOnce());
    expect(mocks.confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "transaction_1",
        input: expect.objectContaining({
          expectedVersion: 3,
          actualAmountMinor: 12_500,
          effectiveDate: "2026-03-10",
          sameDaySnapshotAcknowledged: true,
        }),
      }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("reschedules a pending movement to the selected civil date", async () => {
    const user = userEvent.setup();
    renderAction("reschedule");

    fireEvent.change(screen.getByLabelText("New due date"), {
      target: { value: "2026-03-12" },
    });
    await user.click(screen.getByRole("button", { name: "Reschedule" }));

    await waitFor(() => expect(mocks.reschedule).toHaveBeenCalledOnce());
    expect(mocks.reschedule).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "transaction_1",
        input: expect.objectContaining({ expectedVersion: 3, dueDate: "2026-03-12" }),
      }),
    );
  });

  it("cancels a pending movement without sending an omitted optional reason", async () => {
    const user = userEvent.setup();
    const onOpenChange = renderAction("cancel");

    await user.click(screen.getByRole("button", { name: "Cancel pending movement" }));

    await waitFor(() => expect(mocks.cancel).toHaveBeenCalledOnce());
    expect(mocks.cancel).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "transaction_1",
        input: expect.objectContaining({ expectedVersion: 3 }),
      }),
    );
    expect(mocks.cancel.mock.calls[0]?.[0].input).not.toHaveProperty("reason");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("requires the same-day acknowledgement when correcting confirmed details", async () => {
    const user = userEvent.setup();
    const onOpenChange = renderAction("correct", confirmedTransaction);

    await user.clear(screen.getByLabelText(/Amount received/));
    await user.type(screen.getByLabelText(/Amount received/), "120");
    await user.click(screen.getByRole("button", { name: "Save correction" }));
    expect(
      await screen.findByText("Confirm that this movement happened after the opening snapshot."),
    ).toBeVisible();
    expect(mocks.correct).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("checkbox", {
        name: "This happened after the opening balance was recorded.",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Save correction" }));

    await waitFor(() => expect(mocks.correct).toHaveBeenCalledOnce());
    expect(mocks.correct).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "transaction_1",
        input: expect.objectContaining({
          expectedVersion: 3,
          actualAmountMinor: 12_000,
          effectiveDate: "2026-03-10",
          sameDaySnapshotAcknowledged: true,
        }),
      }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("requires a reason before voiding a confirmed movement", async () => {
    const user = userEvent.setup();
    const onOpenChange = renderAction("reverse", confirmedTransaction);

    await user.click(screen.getByRole("button", { name: "Void confirmation" }));
    expect(await screen.findByText("Explain why this confirmation is being voided.")).toBeVisible();
    expect(mocks.reverse).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Reason for voiding"), "Entered twice");
    await user.click(screen.getByRole("button", { name: "Void confirmation" }));

    await waitFor(() => expect(mocks.reverse).toHaveBeenCalledOnce());
    expect(mocks.reverse).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "transaction_1",
        input: expect.objectContaining({ expectedVersion: 3, reason: "Entered twice" }),
      }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
