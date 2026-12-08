# Spendwise Screen References and Interaction Flow

These PNGs are planning references, not proof that the screens or API exist. Use the written product rules and API/data contracts as the behavioral source of truth.

## Asset roles and overlap

| Asset | Purpose |
| --- | --- |
| [00-complete-reference.png](../spendwise-references/00-complete-reference.png) | Single overview of the eight primary screens, add/edit transaction forms, the income confirmation outcomes, and shared UI states. Use it to understand the full product flow. |
| [01-landing.png](../spendwise-references/01-landing.png), [02-free-tools.png](../spendwise-references/02-free-tools.png), [03-authentication.png](../spendwise-references/03-authentication.png), [04-onboarding.png](../spendwise-references/04-onboarding.png) | Individual references for public entry, authentication, and setup. |
| [05-dashboard.png](../spendwise-references/05-dashboard.png), [06-transactions.png](../spendwise-references/06-transactions.png), [07-financial-planner.png](../spendwise-references/07-financial-planner.png), [08-settings.png](../spendwise-references/08-settings.png) | Individual references for the authenticated product. Use these for detail rather than repeating the contact sheet. |
| [09-add-expense.png](../spendwise-references/09-add-expense.png), [10-add-income.png](../spendwise-references/10-add-income.png), [11-edit-transaction.png](../spendwise-references/11-edit-transaction.png) | Detailed transaction form examples. Implement these as a desktop modal and a suitable mobile sheet/full-screen dialog. |
| [12-expected-income.png](../spendwise-references/12-expected-income.png), [13-confirm-income.png](../spendwise-references/13-confirm-income.png), [14-income-confirmed.png](../spendwise-references/14-income-confirmed.png), [15-income-not-received.png](../spendwise-references/15-income-not-received.png) | Expected-income item, confirmation prompt, confirmed result, and not-received/reschedule outcome. Apply the same confirmation pattern to expenses. |
| [16-ui-states.png](../spendwise-references/16-ui-states.png) | Shared status and budget-state styling. Add a Canceled state in the UI; this asset does not illustrate it. |

The screen overview images share some content by design; use the complete overview for the end-to-end storyboard and the numbered images for detailed layouts. The visual palette is documented in the [product brief](../PROJECT_BRIEF.md), so a redundant style contact sheet was removed. The 17 retained PNGs are each assigned a purpose above; the individual screens provide detail that is not legible in the overview.

Map the visual badges to the domain model: **Expected** (income) / **Upcoming** (expense) = `PENDING`; **Received** (income) / **Paid** (expense) = `CONFIRMED`; **Overdue** = derived from a pending due date; **Recurring** describes recurrence, not transaction status. Show **Canceled** as an additional state not pictured in the reference.

## Planned interaction sequence

1. **Enter the product:** Landing → Free Tools → optional account creation → onboarding → Dashboard.
2. **Add a movement:** The central add action opens Add Transaction. Select Income or Expense, enter expected amount, category, due date, optional description, and recurrence. Choose whether it is still planned (`PENDING`) or already received/paid (`CONFIRMED`). Save through the authenticated API; the Edge Function validates and persists it in PostgreSQL.
3. **Edit a movement:** Open an item and use Edit Transaction. Pending details can be changed through the API. Correcting a confirmed item requires an explicit correction action and version check; voiding an erroneous confirmation appends a linked compensating reversal. Preserve the original record and audit; never silently rewrite its balance effect.
4. **Review due items:** On or after the due date, pending items appear in the Dashboard/Transactions “Needs confirmation” area. On app entry, show a dismissible dialog for each due item at most once per transaction per session; dismissed items remain in the list. Income asks “Did you receive this income?”; expense asks “Did you pay this expense?”
5. **Resolve the prompt:**
   - **Yes:** confirm the actual amount (prefilled with the expected amount) and effective date. Keep the expected amount for comparison; atomically confirm the existing record and recalculate current balance and projections.
   - **Not yet:** leave it `PENDING`; do not change the current balance.
   - **Reschedule:** update the due date of the pending record and recalculate forecasts.
   - **Cancel:** change a pending record to `CANCELED` and exclude it from projections. Confirmed records cannot be canceled through this action.
6. **Show overdue without a daily job:** `OVERDUE` is derived when a pending due date is earlier than the current date in the saved account timezone. Due today is not overdue; due-today income remains unconfirmed and is not current cash. Travel does not change the saved timezone, and changing the account timezone does not rewrite civil dates. Compute overdue on reads; no scheduled status-update job or push/email notification service is part of P1.

The reference flow illustrates income; expense confirmation uses identical state transitions and matching wording (“paid” rather than “received”). Confirmation changes the state and actual amount on the same transaction, so the forecast is replaced rather than double-counted. See [frontend behavior](./FRONTEND.md), [data model](./DATA_MODEL.md), [API contract](./API_CONTRACTS.md), and [roadmap](./ROADMAP.md) for implementation gates and tests.
