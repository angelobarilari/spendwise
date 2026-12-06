# Release and Operations Runbook

## Status and release gate

Spendwise is not approved for real financial data or production deployment. Phase 6 plans a migration to Supabase Free; Phase 7 will prepare release operations after that migration. No Supabase project or static frontend host has been selected/provisioned, and the previous Vercel/Firebase attempt is superseded. This runbook records future gates, not evidence that production operations are ready.

Remain on Supabase Free and a verified free static host; do not upgrade, add paid add-ons, or provide billing details as a shortcut. Verify the project region, free quotas, inactivity pause behavior, Auth providers/email limits, static-host terms, privacy/data-processing obligations, access controls, support contact, and incident ownership. A free-tier limit can suspend/restrict service and is not an availability guarantee.

The current deletion tombstones are stored in Firestore with account data and may be absent from an older backup. Phase 6 must design a Supabase-compatible deletion registry/replay process. A restored database must not receive traffic until tombstones are authoritatively replayed or moved outside the restorable backup set and the behavior is verified.

## Release preparation

1. Review the phase pull request and require the repository CI checks, including contract drift, Supabase API/RLS integration tests, and desktop/mobile browser tests.
2. Verify the exact Supabase project, region, selected static host, account access, and free-plan state before configuring deployment. Never use production credentials for local or CI tests.
3. Configure the Supabase URL and publishable client key for the SPA; keep the API base path and Edge Function deployment URL consistent with the reviewed OpenAPI/client configuration.
4. Add only required server-side Supabase secrets to the project/function secret store. The service-role key bypasses RLS; never expose it in the frontend, logs, repository, chat, or untrusted preview builds.
5. Verify the no-cost account-deletion scheduler and throughput against the 7-day deletion requirement; confirm quota exhaustion/pause behavior and the no-cost backup path before any user data.
6. Confirm authenticated pages are not indexed and no private financial response is cached by a shared or service-worker cache.
7. Record the reviewed commit, build, deployment owner, rollback owner, and known free-tier limits before deploying.

If any prerequisite is unresolved, stop before provisioning or deployment. Do not create a production project or enable billing as a substitute for an approved cost and privacy review.

## Deployment and rollback

Deploy only from the reviewed commit using the verified Supabase migrations/Edge Functions and selected static-host configuration. Do not deploy the provisional Vercel/Firebase scaffolding. Keep privileged keys in Supabase server-side secrets only.

Before rollout, verify the public frontend, API health endpoint, authentication, account isolation, and a synthetic end-to-end account flow. Do not use real financial data as a smoke test. Keep the prior frontend deployment and backend artifact identifiable until the release is accepted.

For a frontend/API defect, route users back to the last known-good static deployment and confirm API health and authorization behavior afterward. If rollback has not been rehearsed, stop writes and escalate to the release owner rather than improvising. A code rollback must not restore or overwrite PostgreSQL data or migration state.

For data corruption or suspected exposure, stop affected writes/access, preserve relevant request IDs and provider audit records, notify the incident owner, and follow the approved privacy/legal response process. Do not copy financial payloads, ID tokens, or credentials into tickets or logs.

## Backup and restore

Supabase Free does not include managed daily backups. Backup configuration and a restore drill are not complete. Under the current zero-spend constraint, do not store real financial data until an approved no-cost backup/recovery solution has been verified. Before any future real-data use:

1. Approve backup mechanism, region, schedule, retention, access controls, free-tier quota impact, and deletion interaction.
2. Meet the approved daily backup and 14-day retention target, or document and approve a change before launch.
3. Resolve the tombstone/restore gap described above.
4. Restore synthetic data into an isolated, access-restricted project. Measure and record recovery point (RPO ≤24 hours) and recovery time (RTO ≤1 business day).
5. Verify account deletion state, account ownership, API authorization, indexes, and application compatibility before any restored environment is opened to traffic.
6. Record the operator, timestamps, evidence, data set, measured RPO/RTO, issues, and remediation. Repeat after material changes to backup or deletion behavior.

Never use a production restore as an untested rollback procedure. Do not reopen restored traffic until deletion state has been reconciled and the restore owner has approved the result.

## Support and incident handling

No public support channel, SLA, or on-call rotation is established. Assign a support contact and incident owner before any controlled pilot. For each report, collect the affected feature, approximate time, app version, and request ID where available; do not request passwords, ID tokens, balances, transaction descriptions, or exported financial data.

Triage authentication failures, availability, suspected unauthorized access, incorrect financial calculations, and data-loss reports as separate incident types. Preserve non-sensitive diagnostics, restrict access to incident records, communicate through the approved contact, and document resolution and follow-up. Never promise recovery until a restore has been verified.

## Product and data boundaries

- The MVP is an online financial planning and tracking tool; forecasts are estimates based on user input, not professional advice or guaranteed balances.
- There is no bank integration. Do not collect bank credentials or imply automatic account aggregation.
- Use synthetic data for release verification, support training, and restore drills.
- Account export and deletion are application flows; they do not replace provider-level backups or the restore/deletion reconciliation gate.
