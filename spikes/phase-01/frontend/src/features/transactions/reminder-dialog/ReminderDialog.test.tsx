import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithI18n } from "../../../test/render";
import { ReminderDialog } from "./ReminderDialog";

describe("ReminderDialog", () => {
  it("supports keyboard dismissal and returns focus to its trigger", async () => {
    const user = userEvent.setup();
    renderWithI18n(<ReminderDialog direction="INCOME" onAction={vi.fn()} />);
    const trigger = screen.getByRole("button", { name: "Review due transaction" });
    await user.click(trigger);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("offers confirmation, not-yet, reschedule, and cancellation outcomes", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    renderWithI18n(<ReminderDialog direction="INCOME" onAction={onAction} />);
    const trigger = screen.getByRole("button", { name: "Review due transaction" });
    await user.click(trigger);

    await user.click(screen.getByRole("button", { name: "Continue to confirm income" }));
    expect(onAction).toHaveBeenLastCalledWith({ type: "confirm" });

    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Not yet" }));
    expect(onAction).toHaveBeenLastCalledWith({ type: "not-yet" });

    await user.click(trigger);
    await user.type(screen.getByLabelText("New due date"), "2026-12-22");
    await user.click(screen.getByRole("button", { name: "Reschedule" }));
    expect(onAction).toHaveBeenLastCalledWith({ type: "reschedule", dueDate: "2026-12-22" });

    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Cancel pending transaction" }));
    expect(onAction).toHaveBeenLastCalledWith({ type: "cancel" });
  });

  it("does not select reschedule when the date is invalid", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    renderWithI18n(<ReminderDialog direction="EXPENSE" onAction={onAction} />);
    await user.click(screen.getByRole("button", { name: "Review due transaction" }));
    await user.type(screen.getByLabelText("New due date"), "2026-02-30");
    await user.click(screen.getByRole("button", { name: "Reschedule" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a valid date.");
    expect(onAction).not.toHaveBeenCalled();
  });
});
