create extension if not exists pgtap with schema extensions;

begin;
set local search_path = public, extensions;

select plan(16);

insert into auth.users (
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data
)
values
  (
    '00000000-0000-4000-8000-000000000001',
    'authenticated',
    'authenticated',
    'rls-user-a@example.test',
    '',
    now(),
    '{}'::jsonb,
    '{}'::jsonb
  ),
  (
    '00000000-0000-4000-8000-000000000002',
    'authenticated',
    'authenticated',
    'rls-user-b@example.test',
    '',
    now(),
    '{}'::jsonb,
    '{}'::jsonb
  );

insert into public.wallets (
  account_id,
  id,
  name,
  currency,
  opening_balance_minor,
  snapshot_local_date,
  time_zone
)
values
  (
    '00000000-0000-4000-8000-000000000001',
    'wallet-a',
    'User A wallet',
    'BRL',
    10000,
    '2026-12-01',
    'America/Sao_Paulo'
  ),
  (
    '00000000-0000-4000-8000-000000000002',
    'wallet-b',
    'User B wallet',
    'BRL',
    20000,
    '2026-12-01',
    'America/Sao_Paulo'
  );

insert into public.reserves (account_id, wallet_id, amount_minor)
values
  ('00000000-0000-4000-8000-000000000001', 'wallet-a', 0),
  ('00000000-0000-4000-8000-000000000002', 'wallet-b', 2500);

insert into public.recurrences (
  account_id,
  wallet_id,
  id,
  type,
  description,
  expected_amount_minor,
  currency,
  frequency,
  start_date,
  anchor_date
)
values
  (
    '00000000-0000-4000-8000-000000000001',
    'wallet-a',
    'recurrence-a',
    'income',
    'Synthetic salary',
    10000,
    'BRL',
    'MONTHLY',
    '2026-12-01',
    '2026-12-01'
  );

insert into public.transactions (
  account_id,
  wallet_id,
  id,
  type,
  description,
  expected_amount_minor,
  currency,
  due_date,
  status
)
values
  (
    '00000000-0000-4000-8000-000000000001',
    'wallet-a',
    'transaction-a',
    'expense',
    'Synthetic bill',
    1000,
    'BRL',
    '2026-12-10',
    'PENDING'
  );

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';

select is((select count(*)::integer from public.wallets), 1, 'user reads only their wallet');
select is((select count(*)::integer from public.reserves), 1, 'user reads only their reserve');
select is((select count(*)::integer from public.recurrences), 1, 'user reads only their recurrence');
select is((select count(*)::integer from public.transactions), 1, 'user reads only their transactions');
select is(
  (select count(*)::integer from public.wallets where account_id = '00000000-0000-4000-8000-000000000002'),
  0,
  'substituting another account ID returns no wallet'
);
select ok(
  not has_table_privilege('authenticated', 'public.wallets', 'INSERT'),
  'authenticated clients cannot directly create wallets'
);
select ok(
  not has_table_privilege('authenticated', 'public.transactions', 'UPDATE'),
  'authenticated clients cannot directly update transactions'
);
select ok(
  not has_table_privilege('authenticated', 'public.idempotency_records', 'SELECT'),
  'authenticated clients cannot inspect idempotency records'
);
select ok(
  not has_table_privilege('authenticated', 'public.api_rate_limit_buckets', 'SELECT'),
  'authenticated clients cannot inspect rate-limit state'
);
select ok(
  not has_function_privilege('anon', 'public.consume_api_rate_limit(text)', 'EXECUTE'),
  'anonymous clients cannot consume authenticated rate limits'
);
select is(
  (select allowed from public.consume_api_rate_limit('read')),
  true,
  'authenticated API requests can consume their own read quota'
);
select throws_ok(
  $$insert into public.wallets (
      account_id, id, name, currency, opening_balance_minor, snapshot_local_date, time_zone
    ) values (
      '00000000-0000-4000-8000-000000000001',
      'forbidden-wallet',
      'Forbidden',
      'BRL',
      0,
      '2026-12-01',
      'America/Sao_Paulo'
    )$$,
  '42501',
  'permission denied for table wallets',
  'wallet writes are not exposed through direct table access'
);

reset role;
update public.api_rate_limit_buckets
set window_started_at = clock_timestamp(), request_count = 120
where account_id = '00000000-0000-4000-8000-000000000001'
  and bucket = 'read';

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
select is(
  (select allowed from public.consume_api_rate_limit('read')),
  false,
  'requests over the read quota are rejected'
);
select ok(
  (
    select retry_after_seconds between 1 and 60
    from public.consume_api_rate_limit('read')
  ),
  'rate-limit responses include a bounded retry delay'
);

reset role;
insert into public.account_deletion_jobs (account_id, status)
values ('00000000-0000-4000-8000-000000000001', 'pending');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
select is((select count(*)::integer from public.wallets), 0, 'pending deletion blocks data reads');

reset role;
select ok(
  (
    select bool_and(relrowsecurity)
    from pg_class as tables
    join pg_namespace as schemas on schemas.oid = tables.relnamespace
    where schemas.nspname = 'public'
      and tables.relname in (
        'wallets',
        'reserves',
        'recurrences',
        'transactions',
        'transaction_adjustments',
        'idempotency_records',
        'audit_log',
        'account_deletion_jobs',
        'deletion_tombstones',
        'api_rate_limit_buckets'
      )
  ),
  'row-level security is enabled on all account and operational tables'
);

select * from finish();
rollback;
