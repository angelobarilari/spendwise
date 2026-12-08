begin;

create table public.wallets (
  account_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9._:-]{1,128}$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  currency text not null check (currency in ('BRL', 'USD', 'EUR', 'GBP')),
  opening_balance_minor bigint not null
    check (opening_balance_minor between -9007199254740991 and 9007199254740991),
  snapshot_local_date date not null,
  snapshot_at_utc timestamptz,
  snapshot_local_date_time text check (
    snapshot_local_date_time is null
    or char_length(snapshot_local_date_time) between 16 and 40
  ),
  snapshot_time_zone text check (
    snapshot_time_zone is null
    or char_length(snapshot_time_zone) between 1 and 64
  ),
  time_zone text not null check (char_length(time_zone) between 1 and 64),
  version bigint not null default 1
    check (version between 1 and 9007199254740991),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (account_id, id),
  unique (account_id),
  unique (account_id, currency),
  unique (account_id, id, currency)
);

create table public.reserves (
  account_id uuid not null,
  wallet_id text not null,
  amount_minor bigint not null
    check (amount_minor between 0 and 9007199254740991),
  label text check (label is null or char_length(btrim(label)) <= 80),
  version bigint not null default 1
    check (version between 1 and 9007199254740991),
  updated_at timestamptz not null default now(),
  primary key (account_id),
  foreign key (account_id, wallet_id)
    references public.wallets (account_id, id) on delete cascade
);

create table public.recurrences (
  account_id uuid not null references auth.users (id) on delete cascade,
  wallet_id text not null,
  id text not null check (id ~ '^[A-Za-z0-9._:-]{1,128}$'),
  type text not null check (type in ('income', 'expense')),
  description text not null check (char_length(btrim(description)) <= 160),
  expected_amount_minor bigint not null
    check (expected_amount_minor between 1 and 9007199254740991),
  currency text not null check (currency in ('BRL', 'USD', 'EUR', 'GBP')),
  frequency text not null
    check (frequency in ('WEEKLY', 'BIWEEKLY', 'TWICE_MONTHLY', 'MONTHLY')),
  start_date date not null,
  anchor_date date not null,
  twice_monthly_days smallint[],
  end_date date,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'CANCELED')),
  note text check (note is null or char_length(btrim(note)) <= 500),
  version bigint not null default 1
    check (version between 1 and 9007199254740991),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (account_id, id),
  unique (account_id, id, currency),
  foreign key (account_id, wallet_id, currency)
    references public.wallets (account_id, id, currency) on delete cascade,
  check (anchor_date >= start_date),
  check (end_date is null or end_date >= start_date),
  check (
    (frequency = 'TWICE_MONTHLY'
      and twice_monthly_days is not null
      and cardinality(twice_monthly_days) = 2
      and array_lower(twice_monthly_days, 1) = 1
      and array_upper(twice_monthly_days, 1) = 2
      and twice_monthly_days[1] between 1 and 28
      and twice_monthly_days[2] between 1 and 28
      and twice_monthly_days[1] < twice_monthly_days[2])
    or
    (frequency <> 'TWICE_MONTHLY' and twice_monthly_days is null)
  )
);
create index recurrences_account_status
  on public.recurrences (account_id, status, anchor_date);
create index recurrences_account_wallet_currency
  on public.recurrences (account_id, currency);

create table public.transactions (
  account_id uuid not null references auth.users (id) on delete cascade,
  wallet_id text not null,
  id text not null check (id ~ '^[A-Za-z0-9._:-]{1,128}$'),
  type text not null check (type in ('income', 'expense')),
  description text not null check (char_length(btrim(description)) <= 160),
  expected_amount_minor bigint not null
    check (expected_amount_minor between 1 and 9007199254740991),
  currency text not null check (currency in ('BRL', 'USD', 'EUR', 'GBP')),
  due_date date not null,
  status text not null check (status in ('PENDING', 'CONFIRMED', 'CANCELED')),
  confirmed_amount_minor bigint
    check (confirmed_amount_minor is null or confirmed_amount_minor between 1 and 9007199254740991),
  effective_date date,
  confirmed_at timestamptz,
  same_day_snapshot_acknowledged_at timestamptz,
  reversed_by_adjustment_id text,
  recurrence_id text,
  occurrence_id text,
  note text check (note is null or char_length(btrim(note)) <= 500),
  version bigint not null default 1
    check (version between 1 and 9007199254740991),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (account_id, id),
  foreign key (account_id, wallet_id, currency)
    references public.wallets (account_id, id, currency) on delete cascade,
  foreign key (account_id, recurrence_id, currency)
    references public.recurrences (account_id, id, currency) on delete restrict,
  check (
    (recurrence_id is null and occurrence_id is null)
    or
    (recurrence_id is not null and occurrence_id is not null
      and char_length(occurrence_id) between 1 and 256
      and left(occurrence_id, char_length(recurrence_id) + 1) = recurrence_id || ':')
  ),
  check (
    (status = 'CONFIRMED'
      and confirmed_amount_minor is not null
      and effective_date is not null)
    or
    (status <> 'CONFIRMED'
      and confirmed_amount_minor is null
      and effective_date is null)
  )
);

create unique index transactions_one_materialized_occurrence
  on public.transactions (account_id, occurrence_id)
  where occurrence_id is not null;
create index transactions_account_wallet_currency
  on public.transactions (account_id, wallet_id, currency);
create index transactions_account_recurrence
  on public.transactions (account_id, recurrence_id)
  where recurrence_id is not null;
create index transactions_account_due_date
  on public.transactions (account_id, due_date, id);
create index transactions_account_effective_date
  on public.transactions (account_id, effective_date, id)
  where status = 'CONFIRMED';

create table public.transaction_adjustments (
  account_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9._:-]{1,128}$'),
  transaction_id text not null,
  action text not null check (action in ('CORRECT', 'REVERSE')),
  prior_version bigint not null
    check (prior_version between 1 and 9007199254740991),
  actor_uid uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  reason text check (reason is null or char_length(reason) <= 500),
  before_confirmed_amount_minor bigint not null
    check (before_confirmed_amount_minor between 1 and 9007199254740991),
  before_effective_date date not null,
  after_confirmed_amount_minor bigint
    check (after_confirmed_amount_minor is null or after_confirmed_amount_minor between 1 and 9007199254740991),
  after_effective_date date,
  idempotency_key_hash text check (
    idempotency_key_hash is null
    or idempotency_key_hash ~ '^[0-9a-f]{64}$'
  ),
  request_id uuid,
  primary key (account_id, id),
  unique (account_id, transaction_id, id),
  foreign key (account_id, transaction_id)
    references public.transactions (account_id, id) on delete cascade,
  check (
    (action = 'CORRECT'
      and after_confirmed_amount_minor is not null
      and after_effective_date is not null)
    or
    (action = 'REVERSE'
      and after_confirmed_amount_minor is null
      and after_effective_date is null)
  )
);

create unique index transaction_adjustments_one_reversal
  on public.transaction_adjustments (account_id, transaction_id)
  where action = 'REVERSE';
create index transaction_adjustments_account_transaction
  on public.transaction_adjustments (account_id, transaction_id, created_at);
create index transaction_adjustments_actor_uid
  on public.transaction_adjustments (actor_uid);

alter table public.transactions
  add constraint transactions_reversal_adjustment_fk
  foreign key (account_id, id, reversed_by_adjustment_id)
  references public.transaction_adjustments (account_id, transaction_id, id)
  deferrable initially deferred;

create table public.idempotency_records (
  account_id uuid not null references auth.users (id) on delete cascade,
  operation text not null check (char_length(operation) between 1 and 100),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  request_hash text not null check (request_hash ~ '^[0-9a-f]{64}$'),
  response_status integer not null check (response_status between 100 and 599),
  response_body jsonb not null,
  created_at timestamptz not null default now(),
  primary key (account_id, operation, key_hash)
);

create table public.audit_log (
  account_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9._:-]{1,128}$'),
  action text not null check (char_length(action) between 1 and 100),
  entity_type text,
  entity_id text,
  actor_uid uuid not null references auth.users (id) on delete cascade,
  request_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (account_id, id)
);
create index audit_log_account_created_at
  on public.audit_log (account_id, created_at desc);
create index audit_log_actor_uid
  on public.audit_log (actor_uid);

create table public.account_deletion_jobs (
  account_id uuid primary key,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'completed', 'failed')),
  requested_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  completed_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);
create index account_deletion_jobs_due
  on public.account_deletion_jobs (next_attempt_at)
  where status in ('pending', 'processing');

create table public.deletion_tombstones (
  account_id uuid primary key,
  deleted_at timestamptz not null default now(),
  retain_until timestamptz not null,
  reason text not null
);

create or replace function public.account_access_is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and not exists (
      select 1
      from public.account_deletion_jobs as jobs
      where jobs.account_id = auth.uid()
        and jobs.status in ('pending', 'processing')
    );
$$;

revoke all on function public.account_access_is_active() from public, anon;
grant execute on function public.account_access_is_active() to authenticated;

alter table public.wallets enable row level security;
alter table public.reserves enable row level security;
alter table public.recurrences enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_adjustments enable row level security;
alter table public.idempotency_records enable row level security;
alter table public.audit_log enable row level security;
alter table public.account_deletion_jobs enable row level security;
alter table public.deletion_tombstones enable row level security;

create policy wallets_select_own_active_account
  on public.wallets for select to authenticated
  using (account_id = (select auth.uid()) and (select public.account_access_is_active()));
create policy reserves_select_own_active_account
  on public.reserves for select to authenticated
  using (account_id = (select auth.uid()) and (select public.account_access_is_active()));
create policy recurrences_select_own_active_account
  on public.recurrences for select to authenticated
  using (account_id = (select auth.uid()) and (select public.account_access_is_active()));
create policy transactions_select_own_active_account
  on public.transactions for select to authenticated
  using (account_id = (select auth.uid()) and (select public.account_access_is_active()));
create policy adjustments_select_own_active_account
  on public.transaction_adjustments for select to authenticated
  using (account_id = (select auth.uid()) and (select public.account_access_is_active()));
create policy audit_log_select_own_active_account
  on public.audit_log for select to authenticated
  using (account_id = (select auth.uid()) and (select public.account_access_is_active()));

revoke all on table
  public.wallets,
  public.reserves,
  public.recurrences,
  public.transactions,
  public.transaction_adjustments,
  public.idempotency_records,
  public.audit_log,
  public.account_deletion_jobs,
  public.deletion_tombstones
from public, anon, authenticated;

grant select on table
  public.wallets,
  public.reserves,
  public.recurrences,
  public.transactions,
  public.transaction_adjustments,
  public.audit_log
to authenticated;

commit;
