# Financial Rules and Worked Examples — Spendwise

## Status

These Phase 0 product rules were approved on 2026-12-02. Implement and test them as written; do not silently change them. Domain and Supabase integration tests validate the implemented rules with synthetic data. Production restore and operational checks must pass before real financial data is used.

## Money, dates, timezone, and opening balance

- Store money as integer minor units with precision taken from ISO currency metadata. Initial currencies are BRL, USD, EUR, and GBP; no conversion between currencies is performed.
- Store due dates and effective dates as account-local civil dates, not timestamps. Store audit/confirmation times separately as UTC timestamps.
- The IANA timezone saved on the account determines “today,” due/overdue evaluation, and recurrence dates, even while the user is traveling. Changing the account timezone does not rewrite stored civil dates.
- Save the opening balance amount, exact UTC snapshot instant, local date/time, and IANA timezone used at capture. This amount is the spendable cash at that instant.
- Do not backfill completed cash movements from before the snapshot; prior activity is represented by the opening amount. Reject a confirmed movement whose effective date is before the snapshot's local date.
- A confirmed movement on the snapshot's local date requires an explicit user acknowledgement that it occurred after the snapshot and is not already reflected in the opening amount. Record the acknowledgement with the confirmation for audit.
- An older unpaid bill may be entered as `PENDING`; confirm it only when it is actually paid after the snapshot. Its effective date is the actual post-snapshot payment date, not its old due date.
- After the baseline, current balance is the opening snapshot plus confirmed income, minus confirmed expenses, adjusted by explicit corrections and linked reversal entries. Pending plans never change current cash. Never count an opening-balance expense again.
- Keep the opening snapshot and confirmed movements/corrections as the source for current balance. Do not trust a client-computed total or store a second independently mutable balance.

## Transaction lifecycle and confirmations

Persist transaction lifecycle states `PENDING`, `CONFIRMED`, and `CANCELED`. `OVERDUE` is derived; a voided confirmation is represented by an audited reversal, not by erasing the original transaction or adding a fourth persisted status.

| State/action | Rule |
| --- | --- |
| `PENDING` | A planned income or expense with an expected amount and due date. It is not actual cash. |
| Due today | Remains pending and appears in “Needs confirmation.” It affects cash only after the user confirms receipt/payment. |
| `OVERDUE` | A derived display state only: a pending item whose due date is earlier than the current date in the saved account timezone. No scheduled daily job. |
| Confirm income | Keep the expected amount; record actual amount, effective date, and server confirmation time; add the actual amount to current cash exactly once. Replace—not add to—the pending forecast contribution. |
| Confirm expense | Keep the expected amount; record actual amount, effective date, and server confirmation time; subtract the actual amount from current cash exactly once. Replace—not add to—the pending commitment. |
| Same-day baseline confirmation | If the effective date is the snapshot's local date, require an explicit acknowledgement that the movement happened after the snapshot and is not included in the opening amount. Reject a confirmed effective date before the snapshot's local date. |
| “Not yet” | Leave the movement pending; do not change current cash. Keep it visible for follow-up. |
| Reschedule | Change the due date of a pending item only; recalculate projections. An overdue expected income becomes eligible as the planning target again only after it is moved to a future date. |
| Cancel | Cancel a pending item only; remove it from forecasts. Confirmed history requires an explicit correction or void action. |
| Correct confirmed record | Use an explicit, version-checked, idempotent correction. Preserve the original and append before/after values, actor UID, server timestamp, and optional reason. Recalculate using the corrected values without counting the old and new values twice. The corrected effective date must still satisfy the opening-snapshot boundary; moving it onto the snapshot date requires the same-day acknowledgement. |
| Void mistaken confirmation | Use a separate, version-checked, idempotent action that appends a compensating reversal linked to the original. Preserve the confirmed record and its audit history; do not change it to `CANCELED` or delete it. |

P1 does not model partial settlements. The user confirms the amount actually received or paid. If the rest is still expected, the user creates a separate pending movement for that remainder; the application must not silently claim the original expected amount was fully settled. Use “Amount received” / “Valor recebido” for income and “Amount paid” / “Valor pago” for expenses.

## Safe-to-spend and forecast

For a selected future target income date `targetDate`:

```text
eligibleSpendingDays = account-local dates in [today, targetDate)
commitments = unpaid pending expenses due on or before targetDate
freeBalance = currentBalance - commitments - reserve
deficit = max(0, -freeBalance)
dailyBudgetMinor = floor(max(0, freeBalanceMinor) / eligibleSpendingDays)
```

- Include overdue, unpaid pending expenses in `commitments`; a past due date does not make a bill disappear.
- Include commitments due on the target payday conservatively, even though the payday itself is excluded from eligible spending days.
- A reserve is earmarked cash, not an expense. Subtract it exactly once.
- If `freeBalance` is negative and days remain, show zero per day together with a localized “{amount} short to cover bills and reserve” message. Never mask the deficit.
- If there are no eligible days, do not divide by zero or show a per-day amount. Keep current balance and any deficit visible and ask the user to select a future horizon.
- Pending expected income may appear as a clearly labeled expected event in the dated forecast. It never increases current balance or safe-to-spend before confirmation.
- Default the target to the earliest pending income whose date is strictly after account-local today, including an upcoming occurrence of a recurring income. Overdue expected income is not a future target and is never assumed received. It becomes a target only if rescheduled to a future date. If no future expected income exists, ask the user to select a future date.
- Show the selected target date and eligible day count beside “Estimated available per day” / “Estimativa disponível por dia,” for example “Until Dec 22 · 7 days” / “Até 22 de dezembro · 7 dias.” Also show reserve and included commitments. This is an estimate, not a guarantee or a separate daily envelope.

All calculations use exact integer arithmetic. Divide in minor units and round down so the displayed daily amounts never exceed the free balance. Preserve any remainder; do not distribute extra cents by rounding up.

## Recurrence

- One-off movements have no recurrence.
- Weekly repeats every 7 account-local civil days from the series anchor; biweekly repeats every 14 days from that anchor.
- Twice-monthly uses two distinct user-selected day numbers in the range 1–28. This avoids duplicate occurrences in short months.
- Monthly repeats on the original anchor day. If the month is shorter, clamp that occurrence to its last day, then return to the original anchor in later months (for example, Jan 31 → Feb 28/29 → Mar 31).
- Use stable occurrence identities so retries do not create duplicates. Confirming one occurrence changes only that occurrence.
- Editing a series changes future pending occurrences strictly after account-local today. Today's and overdue occurrences are edited individually. Past and confirmed occurrences remain unchanged. Canceling a series stops future pending occurrences but preserves history.

## Hand-calculated examples

| Case | Inputs | Expected result |
| --- | --- | --- |
| Positive free balance | Current balance R$ 2,150.00; unpaid commitments R$ 800.00; reserve R$ 0; 7 eligible days | Free balance R$ 1,350.00; daily budget `floor(135000 / 7)` = 19,285 cents = R$ 192.85/day. Five cents remain undistributed. |
| Deficit | Current balance R$ 1,000.00; commitments R$ 650.00; reserve R$ 400.00; 7 eligible days | Free balance −R$ 50.00; deficit R$ 50.00; daily budget zero/day and localized “R$ 50 short to cover bills and reserve” message. |
| No eligible days | The user manually selected Dec 15 as the target and today is Dec 15 | `[today, targetDate)` has 0 days. Show no daily amount, preserve balance/deficit, and ask for a future horizon. The automatic target remains strictly in the future. |
| Expected income due today | Current balance R$ 700.00; pending income R$ 500.00 due today | Keep it pending and show “Needs confirmation.” Do not add it to current balance until the user confirms it. |
| Overdue income | Pending income is still unconfirmed on the day after its due date | Show derived `OVERDUE` / “Needs confirmation”; do not use it as the target. If the user reschedules it to a future date, it may become the target. |
| Income confirmed for a different amount | Current balance R$ 700.00; expected income R$ 500.00; actual receipt R$ 480.00 | Current balance becomes R$ 1,180.00. Preserve expected R$ 500.00; replace the expected forecast with actual +R$ 480.00. |
| Expense confirmed for a different amount | Current balance R$ 700.00; pending bill R$ 200.00; actual payment R$ 210.00 | Current balance becomes R$ 490.00; remove the R$ 200.00 pending commitment; do not deduct both R$ 200.00 and R$ 210.00. |
| Snapshot includes earlier activity | At 14:00, opening balance is R$ 1,000.00 and already includes a R$ 50.00 purchase from that morning | Do not import/confirm that purchase as an extra post-snapshot outflow. A R$ 20.00 purchase at 16:00 can be confirmed only after the user acknowledges it is after the snapshot and not included; current balance becomes R$ 980.00. |
| Older unpaid bill | A bill due before the snapshot is still unpaid; it is entered as pending and paid two days after the snapshot | Keep it pending in commitments until paid. Confirm using the actual post-snapshot payment date; subtract its actual paid amount once. |
| Bill due on target date | A pending unpaid bill is due on the selected payday | Include the bill in commitments, even though the target date is excluded from eligible spending days. |
| Lost response and retry | A confirmation commits on the server but the response is lost; the client retries with the same idempotency key and payload | Return the original result and apply the financial effect only once. |
| Void a mistaken confirmation | A confirmed R$ 100 expense was recorded by mistake | Append a linked R$ 100 compensating reversal; preserve the original record and audit. Net effect on current balance is zero. |
| Month-end recurrence | Monthly anchor Jan 31 | Feb occurrence is Feb 28 (or Feb 29 in a leap year); March returns to Mar 31. |

Use synthetic fixtures to verify these examples with an injected clock and saved account timezone. Phase 1 must add Emulator Suite tests for ownership, same-day acknowledgement, confirmation retry after lost response, correction/reversal, account deletion tombstones, version conflicts, and lifecycle transitions. These examples are acceptance targets; do not report them as passed until tests have run.
