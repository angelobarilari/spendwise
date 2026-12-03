import { transactionViewSchema, walletSchema } from "@spendwise/contracts";
import { I18nProvider } from "@lingui/react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { i18n } from "../../../localization/i18n";
import { DueReminderHost } from "./DueReminderHost";

const mocks = vi.hoisted(() => ({ useTransactionsQuery: vi.fn() }));

vi.mock("../../api", () => ({
  useTransactionsQuery: mocks.useTransactionsQuery,
}));

vi.mock("../transaction-action-dialog/TransactionActionDialog", () => ({
  TransactionActionDialog: () => null,
}));

const wallet = walletSchema.parse({
  id: "wallet-1",
  name: "Primary",
  currency: "BRL",
  openingBalanceMinor: 100_000,
  snapshotLocalDate: "2027-01-01",
  timeZone: "America/Sao_Paulo",
  version: 1,
});
const transaction = transactionViewSchema.parse({
  id: "bill-1",
  type: "expense",
  description: "Electricity bill",
  expectedAmountMinor: 4_500,
  currency: "BRL",
  dueDate: "2026-12-31",
  status: "PENDING",
  version: 1,
  displayStatus: "OVERDUE",
  accountLocalToday: "2027-01-01",
});

describe("DueReminderHost", () => {
  it("restores a dismissed due reminder from the current browser session", async () => {
    i18n.activate("en");
    document.documentElement.lang = "en";
    window.sessionStorage.clear();
    mocks.useTransactionsQuery.mockReturnValue({
      data: { accountLocalToday: "2027-01-01", transactions: [transaction] },
    });

    const firstRender = render(
      <I18nProvider i18n={i18n}>
        <DueReminderHost uid="user-1" wallet={wallet} />
      </I18nProvider>,
    );
    expect(await screen.findByRole("dialog")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Not yet" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    firstRender.unmount();
    render(
      <I18nProvider i18n={i18n}>
        <DueReminderHost uid="user-1" wallet={wallet} />
      </I18nProvider>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
