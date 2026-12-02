import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithI18n } from "../../../test/render";
import { TransactionForm } from "./TransactionForm";

describe("TransactionForm", () => {
  it("creates an income with a validated expected amount and due date", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue({ status: "saved" });
    vi.spyOn(crypto, "randomUUID").mockReturnValue("00000000-0000-4000-8000-000000000001");
    renderWithI18n(<TransactionForm onSave={onSave} />);

    await user.selectOptions(screen.getByLabelText("Type"), "INCOME");
    await user.clear(screen.getByLabelText("Expected amount in minor units"));
    await user.type(screen.getByLabelText("Expected amount in minor units"), "75000");
    await user.clear(screen.getByLabelText("Due date"));
    await user.type(screen.getByLabelText("Due date"), "2026-12-22");
    await user.click(screen.getByRole("button", { name: "Create transaction" }));

    expect(onSave).toHaveBeenCalledWith({
      idempotencyKey: "00000000-0000-4000-8000-000000000001",
      direction: "INCOME",
      expectedAmountMinor: 75000,
      dueDate: "2026-12-22",
    });
  });

  it("updates a pending transaction with its current version and preserves drafts on conflict", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue({
      status: "conflict",
      message: "Reload and compare the current transaction.",
    });
    vi.spyOn(crypto, "randomUUID").mockReturnValue("00000000-0000-4000-8000-000000000002");
    renderWithI18n(
      <TransactionForm
        transaction={{
          id: "transaction-1",
          version: 3,
          direction: "EXPENSE",
          expectedAmountMinor: 1000,
          dueDate: "2026-12-10",
        }}
        onSave={onSave}
      />,
    );

    const amount = screen.getByLabelText("Expected amount in minor units");
    await user.clear(amount);
    await user.type(amount, "1200");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Reload and compare the current transaction.",
    );
    expect(amount).toHaveValue(1200);
    expect(onSave).toHaveBeenCalledWith({
      idempotencyKey: "00000000-0000-4000-8000-000000000002",
      expectedVersion: 3,
      direction: "EXPENSE",
      expectedAmountMinor: 1200,
      dueDate: "2026-12-10",
    });
  });
});
