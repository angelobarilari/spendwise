begin;

create or replace function public.recurrence_create(
  p_id text,
  p_type text,
  p_description text,
  p_expected_amount_minor bigint,
  p_currency text,
  p_frequency text,
  p_start_date date,
  p_anchor_date date,
  p_twice_monthly_days smallint[],
  p_twice_monthly_days_provided boolean,
  p_end_date date,
  p_end_date_provided boolean,
  p_note text,
  p_note_provided boolean,
  p_key_hash text,
  p_request_hash text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_account_id uuid := auth.uid();
  v_wallet public.wallets%rowtype;
  v_recurrence public.recurrences%rowtype;
  v_existing_request_hash text;
  v_response_status integer;
  v_response_body jsonb;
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

  if p_id is null or p_id !~ '^[A-Za-z0-9._:-]{1,128}$'
    or p_type is null or p_type not in ('income', 'expense')
    or p_description is null or char_length(btrim(p_description)) > 160
    or p_expected_amount_minor is null
    or p_expected_amount_minor not between 1 and 9007199254740991
    or p_currency is null or p_currency not in ('BRL', 'USD', 'EUR', 'GBP')
    or p_frequency is null
      or p_frequency not in ('WEEKLY', 'BIWEEKLY', 'TWICE_MONTHLY', 'MONTHLY')
    or p_start_date is null or p_anchor_date is null or p_anchor_date < p_start_date
    or p_twice_monthly_days_provided is null
    or p_end_date_provided is null
    or p_note_provided is null
    or (p_end_date_provided and p_end_date is null)
    or (p_note_provided and p_note is null)
    or (p_note_provided and char_length(btrim(p_note)) > 500)
    or (p_end_date_provided and p_end_date < p_start_date)
    or (p_frequency = 'TWICE_MONTHLY'
      and (
        not p_twice_monthly_days_provided
        or p_twice_monthly_days is null
        or cardinality(p_twice_monthly_days) <> 2
        or p_twice_monthly_days[1] not between 1 and 28
        or p_twice_monthly_days[2] not between 1 and 28
        or p_twice_monthly_days[1] >= p_twice_monthly_days[2]
      ))
    or (p_frequency <> 'TWICE_MONTHLY'
        and p_twice_monthly_days_provided)
    or p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$'
    or p_request_hash is null or p_request_hash !~ '^[0-9a-f]{64}$'
  then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_request',
      'message', 'The recurrence creation request is invalid.'
    );
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_account_id::text || ':recurrence.create:' || p_key_hash, 0)
  );

  select request_hash, response_status, response_body
    into v_existing_request_hash, v_response_status, v_response_body
    from public.idempotency_records
    where account_id = v_account_id
      and operation = 'recurrence.create'
      and key_hash = p_key_hash
    for update;

  if found then
    if v_existing_request_hash <> p_request_hash then
      return jsonb_build_object(
        'status', 409,
        'code', 'idempotency_conflict',
        'message', 'This idempotency key was already used with a different request.'
      );
    end if;
    return jsonb_build_object(
      'status', v_response_status,
      'body', v_response_body,
      'replayed', true
    );
  end if;

  select *
    into v_wallet
    from public.wallets
    where account_id = v_account_id
    for update;

  if not found then
    return jsonb_build_object(
      'status', 404,
      'code', 'wallet_not_found',
      'message', 'No wallet is available for this account.'
    );
  end if;

  if v_wallet.currency <> p_currency then
    return jsonb_build_object(
      'status', 422,
      'code', 'currency_mismatch',
      'message', 'Recurrence currency must match the wallet currency.'
    );
  end if;

  if exists (
    select 1
      from public.recurrences
      where account_id = v_account_id and id = p_id
  ) then
    return jsonb_build_object(
      'status', 409,
      'code', 'recurrence_already_exists',
      'message', 'This recurrence ID already exists.'
    );
  end if;

  if (
    select count(*)
      from public.recurrences
      where account_id = v_account_id
  ) >= 400 then
    return jsonb_build_object(
      'status', 409,
      'code', 'recurrence_limit_exceeded',
      'message', 'This account reached the current recurrence limit.'
    );
  end if;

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
    note,
    status,
    version
  ) values (
    v_account_id,
    v_wallet.id,
    p_id,
    p_type,
    btrim(p_description),
    p_expected_amount_minor,
    p_currency,
    p_frequency,
    p_start_date,
    p_anchor_date,
    case when p_twice_monthly_days_provided then p_twice_monthly_days else null end,
    case when p_end_date_provided then p_end_date else null end,
    case when p_note_provided then btrim(p_note) else null end,
    'ACTIVE',
    1
  )
  returning * into v_recurrence;

  v_response_body := jsonb_build_object(
    'id', v_recurrence.id,
    'type', v_recurrence.type,
    'description', v_recurrence.description,
    'expectedAmountMinor', v_recurrence.expected_amount_minor,
    'currency', v_recurrence.currency,
    'frequency', v_recurrence.frequency,
    'startDate', v_recurrence.start_date,
    'anchorDate', v_recurrence.anchor_date,
    'status', v_recurrence.status,
    'version', v_recurrence.version,
    'createdAt', pg_catalog.to_char(
      v_recurrence.created_at at time zone 'UTC',
      'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
    ),
    'updatedAt', pg_catalog.to_char(
      v_recurrence.updated_at at time zone 'UTC',
      'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
    )
  )
    || case when v_recurrence.twice_monthly_days is null then '{}'::jsonb
       else jsonb_build_object('twiceMonthlyDays', v_recurrence.twice_monthly_days) end
    || case when v_recurrence.end_date is null then '{}'::jsonb
       else jsonb_build_object('endDate', v_recurrence.end_date) end
    || case when v_recurrence.note is null then '{}'::jsonb
       else jsonb_build_object('note', v_recurrence.note) end;

  insert into public.idempotency_records (
    account_id, operation, key_hash, request_hash, response_status, response_body
  ) values (
    v_account_id, 'recurrence.create', p_key_hash, p_request_hash, 201, v_response_body
  );

  return jsonb_build_object('status', 201, 'body', v_response_body);
end;
$$;

revoke all on function public.recurrence_create(
  text, text, text, bigint, text, text, date, date, smallint[], boolean,
  date, boolean, text, boolean, text, text
) from public, anon;
grant execute on function public.recurrence_create(
  text, text, text, bigint, text, text, date, date, smallint[], boolean,
  date, boolean, text, boolean, text, text
) to authenticated;

commit;
