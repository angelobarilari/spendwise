# Financial Rules and Worked Examples — Spendwise

## Status

This is the Phase 0 proposed product rule set, prepared before implementation. Defaults marked in [DECISIONS.md](./DECISIONS.md) still require owner approval. Do not silently change a rule in code; update this specification and its tests first.

## Money, dates, and balance

- Store money as integer minor units with precision taken from ISO currency metadata. Initial currencies are BRL, USD, EUR, and GBP; no conversion between currencies is performed.
- Store due dates and effective dates as account-local civil dates, not timestamps. Store audit/confirmation times separately as UTC timestamps. The account timezone determines “today” and derived overdue status.
- The opening balance is a snapshot of spendable cash at the moment tracking begins. Recommended P1 policy: do not backfill earlier cash movements; include prior activity in the opening balance instead. The exact same-day cutoff and how to prevent a movement already included in the snapshot from being counted again still require approval.
- After the tracking baseline, current balance changes only when an income is confirmed as received or an expense is confirmed as paid. Pending plans never change current cash. A paid expense already reflected in the opening balance must not be deducted again.
- Keep the opening snapshot and later confirmed movements as the source for current balance. Do not trust a client-computed total or store a second independently mutable balance.

## Transaction lifecycle

Persist only `PENDING`, `CONFIRMED`, and `CANCELED`.

| State/action | Rule |
| --- | --- |
| `PENDING` | A planned income or expense. It has an expected amount and due date; it is not actual cash. |
| `OVERDUE` | A derived display state only: a pending item whose due date is earlier than the current date in the account timezone. No scheduled daily job. |
| Due today | Remains pending until the user responds. |
| Confirm income | Keep the expected amount, record the actual amount and effective date, and add the actual amount to current cash once. Replace—not add to—the pending forecast contribution. |
| Confirm expense | Keep the expected amount, record the actual amount and effective date, and subtract the actual amount from current cash once. Replace—not add to—the pending commitment. |
| “Not yet” | Leave the movement pending; do not change current cash. Keep it visible for follow-up. |
| Reschedule | Change the due date of a pending item only; recalculate projections. |
| Cancel | Cancel a pending item only; remove it from forecasts. Confirmed history requires an explicit correction. |
| Correct confirmed record | Use a separate, version-checked action. Preserve before/after values, actor UID, timestamp, and an optional reason in an append-only audit record. |

P1 does not model partial settlements. The user confirms the amount actually received or paid. If the rest is still expected, the user creates a separate pending movement for that remainder; the application must not silently claim the original expected amount was fully settled.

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
- If `freeBalance` is negative, show the full deficit and a zero daily budget; do not mask the deficit.
- If there are no eligible days, do not divide by zero or show a misleading per-day amount. Show “No days left” and ask the user to select a future horizon; continue to show current balance and any deficit.
- Pending expected income may appear as a clearly labeled expected event in the dated forecast. It never increases current balance or safe-to-spend before confirmation.
- Default the target to the earliest future pending income. Overdue expected income is not a future target and is never assumed received. If no future expected income exists, require a user-selected date horizon rather than silently inventing one.
- Show the selected target date, eligible day count, reserve, and included commitments next to the result. It is an estimate, not a guarantee or a separate daily envelope.

All calculations use exact integer arithmetic. Divide in minor units and round down so the displayed daily amounts never exceed the free balance. Preserve any remainder; do not distribute extra cents by rounding up.

## Recurrence

- One-off movements have no recurrence.
- Weekly repeats every 7 account-local civil days from the series anchor; biweekly repeats every 14 days from that anchor.
- Twice-monthly uses two distinct user-selected day numbers in the range 1–28. This avoids duplicate occurrences in short months.
- Monthly repeats on the original anchor day. If the month is shorter, clamp that occurrence to its last day, then return to the original anchor in later months (for example, Jan 31 → Feb 28/29 → Mar 31).
- Use stable occurrence identities so retries do not create duplicates. Confirming one occurrence changes only that occurrence.
- Editing a series changes future pending occurrences only. Past and confirmed occurrences remain unchanged. Canceling a series stops future pending occurrences but preserves history.

## Hand-calculated examples

| Case | Inputs | Expected result |
| --- | --- | --- |
| Positive free balance | Current balance R$ 2,150.00; unpaid commitments R$ 800.00; reserve R$ 0; 7 eligible days | Free balance R$ 1,350.00; daily budget `floor(135000 / 7)` = 19,285 cents = R$ 192.85/day. Five cents remain undistributed. |
| Deficit | Current balance R$ 1,000.00; commitments R$ 650.00; reserve R$ 400.00; 7 eligible days | Free balance −R$ 50.00; deficit R$ 50.00; daily budget R$ 0.00. |
| No eligible days | Today is Dec 15; selected payday is Dec 15 | The interval `[today, payday)` has 0 days. Do not divide or present a per-day amount; prompt for a future horizon. |
| Expected income not received | Current balance R$ 700.00; pending income R$ 500.00 due Dec 15; pending unpaid expense R$ 200.00 | Before confirmation, current balance remains R$ 700.00. The dated forecast may show the expected +R$ 500.00, but safe-to-spend does not use it. If still pending on Dec 16, show derived `OVERDUE`. |
| Income confirmed for a different amount | Same pending R$ 500.00 income; user confirms R$ 480.00 actually received | Preserve expected R$ 500.00; add R$ 480.00 to current cash exactly once; replace the forecast's expected +R$ 500.00 with actual +R$ 480.00. |
| Expense confirmed for a different amount | Current balance R$ 700.00; pending bill R$ 200.00; user confirms R$ 210.00 paid | Current balance becomes R$ 490.00; remove the R$ 200.00 pending commitment; do not deduct both R$ 200.00 and R$ 210.00. |
| Month-end recurrence | Monthly anchor Jan 31 | Feb occurrence is Feb 28 (or Feb 29 in a leap year); March returns to Mar 31. |

Use synthetic fixtures to turn these examples into unit tests with an injected clock and account timezone. Add Emulator Suite authorization, idempotency, version-conflict, and lifecycle tests before exposing saved data. These examples are acceptance targets only; they have not been executed because the application does not exist yet.
