create extension if not exists pgtap with schema extensions;
begin;
set local search_path = public, extensions;
select plan(13);

select ok(not has_function_privilege('anon', 'public.replay_account_deletions(jsonb)', 'EXECUTE'), 'anonymous clients cannot replay deletions');
select ok(not has_function_privilege('authenticated', 'public.replay_account_deletions(jsonb)', 'EXECUTE'), 'account clients cannot replay deletions');
select ok(has_function_privilege('service_role', 'public.replay_account_deletions(jsonb)', 'EXECUTE'), 'maintenance role can replay deletions');
set local request.jwt.claim.role = 'authenticated';
select throws_ok($$select public.replay_account_deletions('[]')$$, '42501', 'Service role required.', 'the function also verifies the verified role');

insert into auth.users (id, aud, role, email)
values
  ('00000000-0000-4000-8000-000000000011', 'authenticated', 'authenticated', 'restore-a@example.test'),
  ('00000000-0000-4000-8000-000000000012', 'authenticated', 'authenticated', 'restore-b@example.test');
insert into public.wallets (account_id, id, name, currency, opening_balance_minor, snapshot_local_date, time_zone)
values
  ('00000000-0000-4000-8000-000000000011', 'restore-a', 'Synthetic', 'BRL', 12345, '2026-12-01', 'UTC'),
  ('00000000-0000-4000-8000-000000000012', 'restore-b', 'Synthetic', 'BRL', 54321, '2026-12-01', 'UTC');

set local request.jwt.claim.role = 'service_role';
select throws_ok($$select public.replay_account_deletions('{}')$$, '22023', 'The deletion registry must be an array.', 'invalid registry shape is rejected');
select throws_ok($$select public.replay_account_deletions(jsonb_build_array(
  jsonb_build_object('account_id', '00000000-0000-4000-8000-000000000011', 'deleted_at', now(), 'retain_until', now() + interval '14 days'),
  jsonb_build_object('account_id', 'invalid', 'deleted_at', now(), 'retain_until', now() + interval '14 days')
))$$, '22023', 'The deletion registry entry is invalid.', 'an invalid later entry rejects the complete batch');
select is((select count(*)::integer from public.wallets where id in ('restore-a', 'restore-b')), 2, 'invalid batch does not delete any wallet');

set local role service_role;
select is(public.replay_account_deletions(jsonb_build_array(
  jsonb_build_object('account_id', '00000000-0000-4000-8000-000000000011', 'deleted_at', now(), 'retain_until', now() + interval '14 days')
)), 1, 'replay removes the restored Auth identity');
reset role;
select is((select count(*)::integer from public.wallets where id = 'restore-a'), 0, 'account data is cascade-deleted');
select is((select opening_balance_minor from public.wallets where id = 'restore-b'), 54321::bigint, 'the other owner is unchanged');
select ok((select retain_until >= deleted_at + interval '14 days' from public.deletion_tombstones where account_id = '00000000-0000-4000-8000-000000000011'), 'replayed tombstones retain at least fourteen days');
select is(public.replay_account_deletions(jsonb_build_array(
  jsonb_build_object('account_id', '00000000-0000-4000-8000-000000000011', 'deleted_at', now(), 'retain_until', now() + interval '14 days')
)), 0, 'repeated replay is idempotent');
select is((select status from public.account_deletion_jobs where account_id = '00000000-0000-4000-8000-000000000011'), 'completed', 'deletion job remains completed after restore');

select * from finish();
rollback;
