import { recurrenceSchema, walletSchema, type Recurrence } from "@spendwise/contracts";
import { I18nProvider } from "@lingui/react";
import { addCivilDays, civilDateAt, recurrenceOccurrencesBetween } from "@spendwise/domain";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "../../../localization/i18n";
import { RecurrenceForm } from "./RecurrenceForm";

const mocks = vi.hoisted(() => ({
  createRecurrence: vi.fn(),
  updateRecurrence: vi.fn(),
}));

vi.mock("../../api", () => ({
  useCreateRecurrenceMutation: () => ({
    mutateAsync: mocks.createRecurrence,
    isPending: false,
  }),
  useUpdateRecurrenceMutation: () => ({
    mutateAsync: mocks.updateRecurrence,
    isPending: false,
  }),
}));

const today = civilDateAt(new Date(), "UTC");
const anchorDate = addCivilDays(today, -30);
const wallet = walletSchema.parse({
  id: "wallet-1",
  name: "Primary",
  currency: "BRL",
  openingBalanceMinor: 100_000,
  snapshotLocalDate: today,
  timeZone: "UTC",
  version: 1,
});
const recurrence = recurrenceSchema.parse({
  id: "recurrence-1",
  type: "income",
  description: "Salary",
  expectedAmountMinor: 75_000,
  currency: "BRL",
  frequency: "MONTHLY",
  startDate: anchorDate,
  anchorDate,
  status: "ACTIVE",
  version: 2,
});

function renderRecurrenceForm(recurrenceOverride: Partial<Recurrence> = {}) {
  return render(
    <I18nProvider i18n={i18n}>
      <RecurrenceForm
        open
        onOpenChange={vi.fn()}
        uid="user-1"
        wallet={wallet}
        recurrence={recurrenceSchema.parse({ ...recurrence, ...recurrenceOverride })}
      />
    </I18nProvider>,
  );
}

describe("RecurrenceForm", () => {
  beforeEach(() => {
    i18n.activate("en");
    mocks.createRecurrence.mockReset().mockResolvedValue({});
    mocks.updateRecurrence.mockReset().mockResolvedValue({});
  });

  it("allows changing the next date and leaving the description blank", async () => {
    const user = userEvent.setup();
    const currentNextDate = recurrenceOccurrencesBetween({
      seriesId: recurrence.id,
      frequency: recurrence.frequency,
      anchorDate: recurrence.anchorDate,
      fromDate: addCivilDays(today, 1),
      toDate: addCivilDays(today, 3660),
    })[0]?.date;
    if (currentNextDate === undefined) throw new Error("Expected a future recurrence.");
    const nextDate = addCivilDays(currentNextDate, 2);

    renderRecurrenceForm();
    await user.clear(await screen.findByLabelText(/Description/));
    fireEvent.change(screen.getByLabelText("Next occurrence date"), {
      target: { value: nextDate },
    });
    await user.click(screen.getByRole("button", { name: "Save recurring movement" }));

    expect(mocks.updateRecurrence).toHaveBeenCalledWith({
      id: recurrence.id,
      input: expect.objectContaining({
        anchorDate: nextDate,
        description: "",
        expectedAmountMinor: recurrence.expectedAmountMinor,
      }),
    });
  });

  it("rejects moving the next occurrence past the series end date", async () => {
    const user = userEvent.setup();
    const currentNextDate = recurrenceOccurrencesBetween({
      seriesId: recurrence.id,
      frequency: recurrence.frequency,
      anchorDate: recurrence.anchorDate,
      fromDate: addCivilDays(today, 1),
      toDate: addCivilDays(today, 3660),
    })[0]?.date;
    if (currentNextDate === undefined) throw new Error("Expected a future recurrence.");
    const endDate = addCivilDays(currentNextDate, 1);
    const requestedNextDate = addCivilDays(currentNextDate, 2);

    renderRecurrenceForm({ endDate });
    fireEvent.change(screen.getByLabelText("Next occurrence date"), {
      target: { value: requestedNextDate },
    });
    await user.click(screen.getByRole("button", { name: "Save recurring movement" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The next occurrence must be on or before the end date.",
    );
    expect(mocks.updateRecurrence).not.toHaveBeenCalled();
  });
});
