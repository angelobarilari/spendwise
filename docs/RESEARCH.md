# Research and Feasibility — Spendwise

Validation plan, not completed market research. Audience, retention, competition, costs, and metrics in the original proposal are hypotheses.

## Hypotheses and tests

| Hypothesis                      | Experiment                                             | Measure                                           |
| ------------------------------- | ------------------------------------------------------ | ------------------------------------------------- |
| Users understand safe-to-spend  | Tasks with synthetic data and interpretation questions | Explain what was subtracted and what is estimated |
| Next-payment focus is useful    | Interviews/tests with freelancers and irregular income | Complete the calculation without undue guidance   |
| Manual entry is tolerable       | Account-backed prototype with categories/recurrence    | Completion, abandonment, and input errors         |
| Projection improves decisions   | Compare a commitment list with a clearly labeled chart | User distinguishes forecast from actual           |
| Return between cycles has value | Consented longitudinal test, if piloted                | Repeat use and corrections, not likes             |

## Research still needed

Review applicable privacy requirements for financial data, risks of advice/claims, Supabase Auth recovery, offline outbox behavior, and export. Cloudflare Pages Free is selected for static assets; its published build/file limits and static-asset pricing have been checked. The project must not collect payment-card numbers or security codes while using Cloudflare Free Services. Phase 6 must still verify Supabase Free region, quotas, inactivity pausing, Edge Function limits, backup/restore, deletion, and data-processing obligations before launch. Research open banking only in a future phase. Do not assume free analytics terms exclude financial data. Validate with participants and informed consent; do not send real transactions to third parties.

Acquisition metrics and timelines in the proposal are hypotheses; do not project revenue or financial safety without evidence.
