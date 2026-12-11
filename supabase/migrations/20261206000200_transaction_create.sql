begin;

create or replace function public.transaction_create(
  p_id text,
  p_type text,
  p_description text,
  p_expected_amount_minor bigint,
  p_currency text,
  p_due_date date,
  p_status text,
  p_confirmed_amount_minor bigint,
  p_effective_date date,
  p_confirmed_fields_provided boolean,
  p_same_day_snapshot_acknowledged boolean,
  p_recurrence_id text,
  p_occurrence_id text,
  p_recurrence_provided boolean,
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
  v_existing_request_hash text;
  v_response_status integer;
  v_response_body jsonb;
  v_wallet public.wallets%rowtype;
  v_recurrence public.recurrences%rowtype;
  v_transaction_count bigint;
  v_created_at timestamptz := now();
  v_account_local_today date;
  v_same_day_acknowledged_at timestamptz;
  v_response_transaction jsonb;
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

  if p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$'
    or p_request_hash is null or p_request_hash !~ '^[0-9a-f]{64}$'
    or p_id is null or p_id !~ '^[A-Za-z0-9._:-]{1,128}$'
    or p_type is null or p_type not in ('income', 'expense')
    or p_description is null or char_length(btrim(p_description)) > 160
    or p_expected_amount_minor is null
      or p_expected_amount_minor not between 1 and 9007199254740991
    or p_currency is null or p_currency not in ('BRL', 'USD', 'EUR', 'GBP')
    or p_due_date is null
    or p_status is null or p_status not in ('PENDING', 'CONFIRMED')
    or p_confirmed_fields_provided is null
    or p_same_day_snapshot_acknowledged is null
    or p_recurrence_provided is null
    or p_note_provided is null
    or (p_note_provided and (p_note is null or char_length(btrim(p_note)) > 500))
    or (p_recurrence_provided and (
      p_recurrence_id is null
      or p_occurrence_id is null
      or
      p_recurrence_id !~ '^[A-Za-z0-9._:-]{1,128}$'
      or char_length(p_occurrence_id) not between 1 and 256
      or left(p_occurrence_id, char_length(p_recurrence_id) + 1) <> p_recurrence_id || ':'
    ))
    or (
      p_status = 'PENDING'
      and p_confirmed_fields_provided
    )
    or (
      p_status = 'CONFIRMED'
      and (
        not p_confirmed_fields_provided
        or
        p_confirmed_amount_minor is null
        or p_confirmed_amount_minor not between 1 and 9007199254740991
        or p_effective_date is null
      )
    )
  then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_request',
      'message', 'The transaction request is invalid.'
    );
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_account_id::text || ':transaction.create:' || p_key_hash, 0)
  );

  select request_hash, response_status, response_body
    into v_existing_request_hash, v_response_status, v_response_body
    from public.idempotency_records
    where account_id = v_account_id
      and operation = 'transaction.create'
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
      'message', 'The transaction currency must match the wallet currency.'
    );
  end if;

  select count(*)
    into v_transaction_count
    from public.transactions
    where account_id = v_account_id;

  if v_transaction_count >= 400 then
    return jsonb_build_object(
      'status', 409,
      'code', 'account_history_limit_exceeded',
      'message', 'This account reached the current transaction history limit.'
    );
  end if;

  if exists (
    select 1
      from public.transactions
      where account_id = v_account_id and id = p_id
  ) then
    return jsonb_build_object(
      'status', 409,
      'code', 'transaction_already_exists',
      'message', 'This transaction ID already exists.'
    );
  end if;

  if p_recurrence_provided then
    select *
      into v_recurrence
      from public.recurrences
      where account_id = v_account_id
        and id = p_recurrence_id
      for update;

    if not found then
      return jsonb_build_object(
        'status', 404,
        'code', 'recurrence_not_found',
        'message', 'The recurrence was not found.'
      );
    end if;

    if v_recurrence.status <> 'ACTIVE'
      or v_recurrence.type <> p_type
      or v_recurrence.expected_amount_minor <> p_expected_amount_minor
      or v_recurrence.currency <> p_currency
      or v_recurrence.description <> btrim(p_description)
      or p_occurrence_id <> p_recurrence_id || ':' || p_due_date::text
      or p_due_date < v_recurrence.anchor_date
      or (v_recurrence.end_date is not null and p_due_date > v_recurrence.end_date)
      or (
        case v_recurrence.frequency
        when 'WEEKLY' then mod(p_due_date - v_recurrence.anchor_date, 7) = 0
        when 'BIWEEKLY' then mod(p_due_date - v_recurrence.anchor_date, 14) = 0
        when 'MONTHLY' then
          extract(day from p_due_date) = least(
            extract(day from v_recurrence.anchor_date),
            extract(day from (
              pg_catalog.date_trunc('month', p_due_date::timestamp)
              + interval '1 month - 1 day'
            )::date)
          )
        when 'TWICE_MONTHLY' then
          extract(day from p_due_date) in (
            v_recurrence.twice_monthly_days[1],
            v_recurrence.twice_monthly_days[2]
          )
        else false
        end
      ) is not true
    then
      return jsonb_build_object(
        'status', 422,
        'code', 'invalid_recurrence_occurrence',
        'message', 'The transaction does not match an active occurrence in this recurrence.'
      );
    end if;
  end if;

  if p_status = 'CONFIRMED'
    and (
      p_effective_date < v_wallet.snapshot_local_date
      or (
        p_effective_date = v_wallet.snapshot_local_date
        and not p_same_day_snapshot_acknowledged
      )
    )
  then
    return jsonb_build_object(
      'status', 422,
      'code', 'invalid_effective_date',
      'message', 'The effective date must be on or after the wallet snapshot date; same-day entries require acknowledgement.'
    );
  end if;

  v_account_local_today := (v_created_at at time zone v_wallet.time_zone)::date;
  if p_status = 'CONFIRMED'
    and p_same_day_snapshot_acknowledged
    and p_effective_date = v_wallet.snapshot_local_date
  then
    v_same_day_acknowledged_at := v_created_at;
  end if;

  v_response_transaction := jsonb_strip_nulls(jsonb_build_object(
    'id', p_id,
    'type', p_type,
    'description', btrim(p_description),
    'expectedAmountMinor', p_expected_amount_minor,
    'currency', p_currency,
    'dueDate', p_due_date,
    'status', p_status,
    'confirmedAmountMinor', case when p_confirmed_fields_provided then p_confirmed_amount_minor else null end,
    'effectiveDate', case when p_confirmed_fields_provided then p_effective_date else null end,
    'confirmedAt', case when p_status = 'CONFIRMED' then
      pg_catalog.to_char(v_created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      else null end,
    'sameDaySnapshotAcknowledgedAt', case when v_same_day_acknowledged_at is not null then
      pg_catalog.to_char(v_same_day_acknowledged_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      else null end,
    'recurrenceId', case when p_recurrence_provided then p_recurrence_id else null end,
    'occurrenceId', case when p_recurrence_provided then p_occurrence_id else null end,
    'note', case when p_note_provided then btrim(p_note) else null end,
    'version', 1,
    'createdAt', pg_catalog.to_char(v_created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'updatedAt', pg_catalog.to_char(v_created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'accountLocalToday', v_account_local_today,
    'displayStatus', case
      when p_status = 'PENDING' and p_due_date < v_account_local_today then 'OVERDUE'
      else p_status
    end
  ));

  begin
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
      recurrence_id,
      occurrence_id,
      note
    )
    values (
      v_account_id,
      v_wallet.id,
      p_id,
      p_type,
      btrim(p_description),
      p_expected_amount_minor,
      p_currency,
      p_due_date,
      p_status,
      case when p_confirmed_fields_provided then p_confirmed_amount_minor else null end,
      case when p_confirmed_fields_provided then p_effective_date else null end,
      case when p_status = 'CONFIRMED' then v_created_at else null end,
      v_same_day_acknowledged_at,
      case when p_recurrence_provided then p_recurrence_id else null end,
      case when p_recurrence_provided then p_occurrence_id else null end,
      case when p_note_provided then btrim(p_note) else null end
    );
  exception
    when unique_violation then
      return jsonb_build_object(
        'status', 409,
        'code', case when p_occurrence_id is null
          then 'transaction_already_exists'
          else 'occurrence_already_exists'
        end,
        'message', case when p_occurrence_id is null
          then 'This transaction ID already exists.'
          else 'A transaction already exists for this recurrence occurrence.'
        end
      );
  end;

  v_response_body := v_response_transaction;
  insert into public.idempotency_records (
    account_id,
    operation,
    key_hash,
    request_hash,
    response_status,
    response_body
  )
  values (
    v_account_id,
    'transaction.create',
    p_key_hash,
    p_request_hash,
    201,
    v_response_body
  );

  return jsonb_build_object(
    'status', 201,
    'body', v_response_body,
    'replayed', false
  );
end;
$$;

revoke all on function public.transaction_create(text, text, text, bigint, text, date, text, bigint, date, boolean, boolean, text, text, boolean, text, boolean, text, text) from public, anon;
grant execute on function public.transaction_create(text, text, text, bigint, text, date, text, bigint, date, boolean, boolean, text, text, boolean, text, boolean, text, text) to authenticated;

commit;
