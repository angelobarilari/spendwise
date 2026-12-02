# Test Scenarios — Spendwise

Proposed acceptance cases. Standard tests use synthetic data, with no external network/bank.

| ID | Scenario | Expected result |
| --- | --- | --- |
| SL01 | Balance R$ 2,150, bills R$ 800, no reserve, 7 days | Safe-to-spend R$ 1,350; daily budget is R$ 192.85 with five cents undistributed |
| SL02 | Expenses already deducted from balance | Do not deduct them again |
| SL03 | Pending expected income | Include it only in date-based forecast; never in current/available balance |
| SL04 | Negative safe-to-spend | Show deficit and zero daily budget without hiding the negative amount |
| SL05 | Zero eligible days or target income due today | Show no per-day amount and request a future horizon; never divide by zero |
| SL06 | Currency minor units and daily rounding | Sum of daily budgets does not exceed safe-to-spend |
| SL07 | Recurrence and refresh/edit | No duplicate occurrence; confirmation applies only to the selected occurrence |
| SL08 | Delayed income and same-day expenses | Explicit, ordered projection; do not assume payment arrived |
| SL09 | Month-end/leap-year dates | Next occurrence follows the decided policy |
| SL10 | API unavailable, expired session, or invalid import | Explicit error; server records remain intact |
| SL11 | Forecast vs actual in filters/projection | Labels and totals do not mix states |
| SL12 | Keyboard, zoom, screen readers, and mobile | Calculation and input correction remain accessible |
| SL13 | Switch between English and pt-BR | Copy/pluralization/formatting change; financial calculations remain identical |
| SL14 | Offline write replayed twice | Idempotency prevents duplicate transactions or occurrences |
| SL15 | Offline edit based on stale version | Conflict is visible; no silent last-write-wins |
| SL16 | Account A requests Account B record ID | API denies access without exposing the other account's data |
| SL17 | Browser storage erased with pending outbox | UI explains unsynchronized change loss; server-confirmed records remain available after sign-in |
| SL18 | Add income/expense through modal, then edit it | Correct type-specific fields and status are saved through the API; stale edits show a conflict |
| SL19 | Due date is today, then passes in account timezone | Item remains `PENDING` today and displays derived `OVERDUE` after the date changes; no scheduled status job |
| SL20 | Confirm pending income at expected amount | Same record becomes `CONFIRMED`; current balance and projections update once |
| SL21 | Confirm income with a different actual amount | Expected amount is retained, actual amount drives current balance and projections |
| SL22 | Confirm a pending expense as paid | Same record becomes `CONFIRMED`; its commitment is replaced by the actual outflow without double deduction |
| SL23 | Select “Not yet” on due reminder | Item remains pending and visible for follow-up; no balance change |
| SL24 | Reschedule or cancel pending item | New date recalculates forecasts, or canceled item leaves projections; confirmed items cannot use these actions |
| SL25 | Retry confirmation or submit a stale confirmation | Idempotent retry does not duplicate balance effects; stale version returns a visible conflict |
| SL26 | Confirm one recurring occurrence | Only that occurrence changes state; sibling and future occurrences remain pending |
| SL27 | Open the app with due transactions | Show a dismissible confirmation prompt at most once per due item per session; dismissed items remain in “Needs confirmation” |
| SL28 | Sign out of Account A and sign in to Account B while requests are in flight | Account A cache/listeners are cleared; late responses cannot render in Account B |
| SL29 | Account B requests Account A's wallet, transaction, export, or import resource by ID | Server denies access without exposing Account A's data or resource existence |
| SL30 | API returns malformed data, a validation error, or an unexpected server failure | Client validates the contract and shows an explicit safe error; no empty-success fallback or internal details |
| SL31 | Overdue pending expense remains unpaid | It stays in commitments until paid, rescheduled, or canceled; it is not dropped just because its due date passed |
| SL32 | Opening balance contains activity from before tracking began | Pre-baseline transactions are not imported as additional cash movements; no activity is double-counted |
| SL33 | Monthly recurrence anchored on January 31 | February clamps to its last day and March returns to the 31st; the original anchor does not drift |

Start with domain tests using an injected clock and account timezone, Firebase Emulator Suite tests for P1 transitions/authorization, and Playwright for add/edit/reminder/confirmation flows. P0 calculators need no backend. Add Dexie/outbox integration only if offline support is approved. Do not report these scenarios as passed without execution.
