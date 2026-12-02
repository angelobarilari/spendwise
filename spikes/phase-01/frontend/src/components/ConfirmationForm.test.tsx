import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithI18n } from "../test/render";
import { ConfirmationForm } from "./ConfirmationForm";

describe("ConfirmationForm", () => {
  it("preserves the entered amount when the server returns a conflict", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockResolvedValue({
      status: "conflict",
      message: "Reload and compare the current transaction.",
    });
    renderWithI18n(<ConfirmationForm direction="INCOME" onConfirm={onConfirm} />);

    const amount = screen.getByLabelText("Amount received in minor units");
    await user.clear(amount);
    await user.type(amount, "48000");
    await user.click(screen.getByRole("button", { name: "Confirm transaction" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Reload and compare the current transaction.",
    );
    expect(amount).toHaveValue(48000);
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ actualAmountMinor: 48000 }),
    );
  });

  it("does not submit an invalid amount", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    renderWithI18n(<ConfirmationForm onConfirm={onConfirm} />);

    await user.clear(screen.getByLabelText("Amount paid in minor units"));
    await user.click(screen.getByRole("button", { name: "Confirm transaction" }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
