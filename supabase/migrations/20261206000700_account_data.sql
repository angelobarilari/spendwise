begin;

alter table public.transaction_adjustments
  drop constraint transaction_adjustments_actor_uid_fkey;
alter table public.transaction_adjustments
  alter column actor_uid type text using actor_uid::text;

create or replace function public.account_export_data()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'wallet', (
      select pg_catalog.to_jsonb(wallets)
        from public.wallets as wallets
        where wallets.account_id = auth.uid()
        limit 1
    ),
    'transactions', coalesce((
      select jsonb_agg(pg_catalog.to_jsonb(items))
        from (
          select *
            from public.transactions
            where account_id = auth.uid()
            order by id
            limit 401
        ) as items
    ), '[]'::jsonb),
    'transactionCount', (
      select count(*)
        from public.transactions
        where account_id = auth.uid()
    ),
    'recurrences', coalesce((
      select jsonb_agg(pg_catalog.to_jsonb(items))
        from (
          select *
            from public.recurrences
            where account_id = auth.uid()
            order by id
            limit 401
        ) as items
    ), '[]'::jsonb),
    'recurrenceCount', (
      select count(*)
        from public.recurrences
        where account_id = auth.uid()
    ),
    'adjustments', coalesce((
      select jsonb_agg(pg_catalog.to_jsonb(items))
        from (
          select
            id,
            transaction_id,
            action,
            prior_version,
            actor_uid,
            created_at,
            reason,
            before_confirmed_amount_minor,
            before_effective_date,
            after_confirmed_amount_minor,
            after_effective_date
          from public.transaction_adjustments
          where account_id = auth.uid()
          order by created_at, id
          limit 401
        ) as items
    ), '[]'::jsonb),
    'adjustmentCount', (
      select count(*)
        from public.transaction_adjustments
        where account_id = auth.uid()
    )
  );
$$;

revoke all on function public.account_export_data() from public, anon;
grant execute on function public.account_export_data() to authenticated;

create or replace function public.account_import(
  p_wallet jsonb,
  p_transactions jsonb,
  p_recurrences jsonb,
  p_adjustments jsonb,
  p_format_version integer,
  p_request_id uuid,
  p_audit_id text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_account_id uuid := auth.uid();
  v_transaction_count integer;
  v_recurrence_count integer;
  v_adjustment_count integer;
  v_now timestamptz := now();
  v_wallet_id text;
begin
  if v_account_id is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  if not public.account_access_is_active() then
    return jsonb_build_object(
      'status', 410,
      'code', 'account_deletion_pending',
      'message', 'Access to this account has been blocked because deletion was requested.'
    );
  end if;

  if p_wallet is null or jsonb_typeof(p_wallet) <> 'object'
    or p_transactions is null or jsonb_typeof(p_transactions) <> 'array'
    or p_recurrences is null or jsonb_typeof(p_recurrences) <> 'array'
    or p_adjustments is null or jsonb_typeof(p_adjustments) <> 'array'
    or p_format_version not in (1, 2)
    or p_request_id is null
    or p_audit_id is null or p_audit_id !~ '^[A-Za-z0-9._:-]{1,128}$'
    or jsonb_array_length(p_transactions) > 400
    or jsonb_array_length(p_recurrences) > 400
    or jsonb_array_length(p_adjustments) > 400
    or jsonb_array_length(p_transactions)
      + jsonb_array_length(p_recurrences)
      + jsonb_array_length(p_adjustments) > 498
    or (
      p_format_version = 1
      and (
        jsonb_array_length(p_recurrences) <> 0
        or jsonb_array_length(p_adjustments) <> 0
      )
    )
  then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_import',
      'message', 'The import file does not match the supported account format.'
    );
  end if;

  v_transaction_count := jsonb_array_length(p_transactions);
  v_recurrence_count := jsonb_array_length(p_recurrences);
  v_adjustment_count := jsonb_array_length(p_adjustments);

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_account_id::text || ':account.import', 0)
  );

  if exists (
    select 1
      from public.wallets
      where account_id = v_account_id
  ) or exists (
    select 1
      from public.transactions
      where account_id = v_account_id
  ) or exists (
    select 1
      from public.recurrences
      where account_id = v_account_id
  ) then
    return jsonb_build_object(
      'status', 409,
      'code', 'account_not_empty',
      'message', 'Import is only available for an account with no saved data.'
    );
  end if;

  insert into public.wallets (
    account_id,
    id,
    name,
    currency,
    opening_balance_minor,
    snapshot_local_date,
    snapshot_at_utc,
    snapshot_local_date_time,
    snapshot_time_zone,
    time_zone,
    version,
    created_at,
    updated_at
  )
  select
    v_account_id,
    imported.id,
    imported.name,
    imported.currency,
    imported.opening_balance_minor,
    imported.snapshot_local_date,
    imported.snapshot_at_utc,
    imported.snapshot_local_date_time,
    imported.snapshot_time_zone,
    imported.time_zone,
    imported.version,
    coalesce(imported.created_at, v_now),
    coalesce(imported.updated_at, v_now)
  from jsonb_to_record(p_wallet) as imported(
    id text,
    name text,
    currency text,
    opening_balance_minor bigint,
    snapshot_local_date date,
    snapshot_at_utc timestamptz,
    snapshot_local_date_time text,
    snapshot_time_zone text,
    time_zone text,
    version bigint,
    created_at timestamptz,
    updated_at timestamptz
  )
  returning id into v_wallet_id;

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
    anchor_date,
    twice_monthly_days,
    end_date,
    status,
    note,
    version,
    created_at,
    updated_at
  )
  select
    v_account_id,
    v_wallet_id,
    imported.id,
    imported.type,
    imported.description,
    imported.expected_amount_minor,
    imported.currency,
    imported.frequency,
    imported.start_date,
    imported.anchor_date,
    imported.twice_monthly_days,
    imported.end_date,
    imported.status,
    imported.note,
    imported.version,
    coalesce(imported.created_at, v_now),
    coalesce(imported.updated_at, v_now)
  from jsonb_to_recordset(p_recurrences) as imported(
    id text,
    type text,
    description text,
    expected_amount_minor bigint,
    currency text,
    frequency text,
    start_date date,
    anchor_date date,
    twice_monthly_days smallint[],
    end_date date,
    status text,
    note text,
    version bigint,
    created_at timestamptz,
    updated_at timestamptz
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
    status,
    confirmed_amount_minor,
    effective_date,
    confirmed_at,
    same_day_snapshot_acknowledged_at,
    reversed_by_adjustment_id,
    recurrence_id,
    occurrence_id,
    note,
    version,
    created_at,
    updated_at
  )
  select
    v_account_id,
    v_wallet_id,
    imported.id,
    imported.type,
    imported.description,
    imported.expected_amount_minor,
    imported.currency,
    imported.due_date,
    imported.status,
    imported.confirmed_amount_minor,
    imported.effective_date,
    imported.confirmed_at,
    imported.same_day_snapshot_acknowledged_at,
    imported.reversed_by_adjustment_id,
    imported.recurrence_id,
    imported.occurrence_id,
    imported.note,
    imported.version,
    coalesce(imported.created_at, v_now),
    coalesce(imported.updated_at, v_now)
  from jsonb_to_recordset(p_transactions) as imported(
    id text,
    type text,
    description text,
    expected_amount_minor bigint,
    currency text,
    due_date date,
    status text,
    confirmed_amount_minor bigint,
    effective_date date,
    confirmed_at timestamptz,
    same_day_snapshot_acknowledged_at timestamptz,
    reversed_by_adjustment_id text,
    recurrence_id text,
    occurrence_id text,
    note text,
    version bigint,
    created_at timestamptz,
    updated_at timestamptz
  );

  insert into public.transaction_adjustments (
    account_id,
    id,
    transaction_id,
    action,
    prior_version,
    actor_uid,
    created_at,
    reason,
    before_confirmed_amount_minor,
    before_effective_date,
    after_confirmed_amount_minor,
    after_effective_date,
    idempotency_key_hash,
    request_id
  )
  select
    v_account_id,
    imported.id,
    imported.transaction_id,
    imported.action,
    imported.prior_version,
    imported.actor_uid,
    imported.created_at,
    imported.reason,
    imported.before_confirmed_amount_minor,
    imported.before_effective_date,
    imported.after_confirmed_amount_minor,
    imported.after_effective_date,
    null,
    null
  from jsonb_to_recordset(p_adjustments) as imported(
    id text,
    transaction_id text,
    action text,
    prior_version bigint,
    actor_uid text,
    created_at timestamptz,
    reason text,
    before_confirmed_amount_minor bigint,
    before_effective_date date,
    after_confirmed_amount_minor bigint,
    after_effective_date date
  );

  insert into public.audit_log (
    account_id, id, action, actor_uid, request_id, details
  ) values (
    v_account_id,
    p_audit_id,
    'ACCOUNT_IMPORT',
    v_account_id,
    p_request_id,
    jsonb_build_object(
      'formatVersion', p_format_version,
      'transactionCount', v_transaction_count,
      'recurrenceCount', v_recurrence_count,
      'adjustmentCount', v_adjustment_count
    )
  );

  return jsonb_build_object(
    'status', 200,
    'body',
    jsonb_strip_nulls(jsonb_build_object(
      'status', 'imported',
      'importedTransactions', v_transaction_count,
      'importedRecurrences', case when p_format_version = 2 then v_recurrence_count else null end,
      'importedAdjustments', case when p_format_version = 2 then v_adjustment_count else null end
    ))
  );
end;
$$;

revoke all on function public.account_import(
  jsonb, jsonb, jsonb, jsonb, integer, uuid, text
) from public, anon;
grant execute on function public.account_import(
  jsonb, jsonb, jsonb, jsonb, integer, uuid, text
) to authenticated;

commit;
