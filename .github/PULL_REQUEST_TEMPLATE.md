## Roadmap phase and scope

- Phase/issue:
- Summary:

## Implementation

- [ ] Frontend changes reviewed
- [ ] Supabase API/Edge Function changes reviewed
- [ ] Shared Zod contracts and generated OpenAPI updated together (if applicable)
- [ ] Related documentation and decisions updated

## Security and privacy

- [ ] Every private-data operation authorizes the verified Supabase Auth UID server-side
- [ ] Cross-account access/ID substitution is covered by API/RLS tests (if applicable)
- [ ] Logout, account switch, and stale responses cannot expose previous-account data (if applicable)
- [ ] No secrets, tokens, or financial payloads are added to source, URLs, logs, analytics, or shared caches

## Verification

- [ ] Focused unit/API/UI tests run
- [ ] Local Supabase API/Auth/RLS tests run (if applicable)
- [ ] `npm run check` run when the application workspace exists
- [ ] CI passes
- [ ] Unrun checks and known limitations are stated below

Checks/limitations:
