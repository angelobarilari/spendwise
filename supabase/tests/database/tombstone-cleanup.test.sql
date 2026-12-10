create extension if not exists pgtap with schema extensions;
begin;
set local search_path = public, extensions;
select plan(10);

select ok(
  not has_function_privilege('anon', 'public.cleanup_expired_deletion_tombstones()', 'EXECUTE'),
  'anonymous clients cannot clean deletion tombstones'
);
select ok(
  not has_function_privilege('authenticated', 'public.cleanup_expired_deletion_tombstones()', 'EXECUTE'),
  'account clients cannot clean deletion tombstones'
);
select ok(
  has_function_privilege('service_role', 'public.cleanup_expired_deletion_tombstones()', 'EXECUTE'),
  'the maintenance role can clean deletion tombstones'
);
select is(
  (select count(*)::integer from cron.job where jobname = 'deletion-tombstone-cleanup-daily'),
  1,
  'daily cleanup job is scheduled'
);

set local role authenticated;
select throws_ok(
  $$select public.cleanup_expired_deletion_tombstones()$$,
  '42501',
  'permission denied for function cleanup_expired_deletion_tombstones',
  'authenticated requests cannot invoke cleanup'
);
reset role;

insert into public.deletion_tombstones (account_id, deleted_at, retain_until, reason)
select
  ('00000000-0000-4000-8000-' || lpad(series::text, 12, '0'))::uuid,
  now() - interval '30 days',
  now() - interval '1 day',
  'account_deletion'
from generate_series(1, 501) as series;
insert into public.deletion_tombstones (account_id, deleted_at, retain_until, reason)
values (
  '00000000-0000-4000-8000-000000000999',
  now(),
  now() + interval '14 days',
  'account_deletion'
);

set local request.jwt.claim.role = 'service_role';
set local role service_role;
select is(
  public.cleanup_expired_deletion_tombstones(),
  500,
  'one invocation deletes no more than one bounded batch'
);
select is(
  public.cleanup_expired_deletion_tombstones(),
  1,
  'the next invocation clears the expired remainder'
);
select is(
  (select count(*)::integer from public.deletion_tombstones where retain_until <= now()),
  0,
  'all expired tombstones are removed'
);
select is(
  (select count(*)::integer from public.deletion_tombstones where account_id = '00000000-0000-4000-8000-000000000999'),
  1,
  'tombstones within the retention window are preserved'
);
select is(
  public.cleanup_expired_deletion_tombstones(),
  0,
  'an empty cleanup run is a no-op'
);

select * from finish();
rollback;
