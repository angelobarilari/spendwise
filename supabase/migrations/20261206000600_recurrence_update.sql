begin;

create or replace function public.recurrence_update(
  p_id text,
  p_expected_version bigint,
  p_payload jsonb,
  p_expected_transactions jsonb,
  p_occurrence_updates jsonb,
  p_today date,
  p_key_hash text,
  p_request_hash text,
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
  v_recurrence public.recurrences%rowtype;
  v_existing_request_hash text;
  v_response_status integer;
  v_response_body jsonb;
  v_updated_future_occurrences integer := 0;
  v_update jsonb;
  v_transaction public.transactions%rowtype;
  v_date date;
  v_now timestamptz := now();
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
    or p_expected_version is null
      or p_expected_version not between 1 and 9007199254740991
    or p_payload is null or jsonb_typeof(p_payload) <> 'object'
    or not (
      p_payload ? 'expectedAmountMinor'
      or p_payload ? 'description'
      or p_payload ? 'anchorDate'
      or p_payload ? 'twiceMonthlyDays'
      or p_payload ? 'endDate'
      or p_payload ? 'status'
      or p_payload ? 'note'
    )
    or p_expected_transactions is null
      or jsonb_typeof(p_expected_transactions) <> 'array'
    or jsonb_array_length(p_expected_transactions) > 400
    or p_occurrence_updates is null
      or jsonb_typeof(p_occurrence_updates) <> 'array'
    or jsonb_array_length(p_occurrence_updates) > 400
    or p_today is null
    or p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$'
    or p_request_hash is null or p_request_hash !~ '^[0-9a-f]{64}$'
    or p_request_id is null
    or p_audit_id is null or p_audit_id !~ '^[A-Za-z0-9._:-]{1,128}$'
    or (
      p_payload ? 'expectedAmountMinor'
      and (
        jsonb_typeof(p_payload -> 'expectedAmountMinor') <> 'number'
        or p_payload ->> 'expectedAmountMinor' !~ '^[1-9][0-9]*$'
        or char_length(p_payload ->> 'expectedAmountMinor') > 16
      )
    )
    or (
      p_payload ? 'description'
      and (
        jsonb_typeof(p_payload -> 'description') <> 'string'
        or char_length(btrim(p_payload ->> 'description')) > 160
      )
    )
    or (
      p_payload ? 'anchorDate'
      and (
        jsonb_typeof(p_payload -> 'anchorDate') <> 'string'
        or p_payload ->> 'anchorDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      )
    )
    or (
      p_payload ? 'twiceMonthlyDays'
      and (
        jsonb_typeof(p_payload -> 'twiceMonthlyDays') <> 'array'
        or jsonb_array_length(p_payload -> 'twiceMonthlyDays') <> 2
        or (p_payload -> 'twiceMonthlyDays' ->> 0) !~ '^[0-9]+$'
        or (p_payload -> 'twiceMonthlyDays' ->> 1) !~ '^[0-9]+$'
        or (p_payload -> 'twiceMonthlyDays' ->> 0)::integer not between 1 and 28
        or (p_payload -> 'twiceMonthlyDays' ->> 1)::integer not between 1 and 28
        or (p_payload -> 'twiceMonthlyDays' ->> 0)::integer
          >= (p_payload -> 'twiceMonthlyDays' ->> 1)::integer
      )
    )
    or (
      p_payload ? 'endDate'
      and jsonb_typeof(p_payload -> 'endDate') not in ('string', 'null')
    )
    or (
      p_payload ? 'endDate'
      and jsonb_typeof(p_payload -> 'endDate') = 'string'
      and (p_payload ->> 'endDate') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    )
    or (
      p_payload ? 'status'
      and (
        jsonb_typeof(p_payload -> 'status') <> 'string'
        or p_payload ->> 'status' not in ('ACTIVE', 'CANCELED')
      )
    )
    or (
      p_payload ? 'note'
      and jsonb_typeof(p_payload -> 'note') not in ('string', 'null')
    )
    or (
      p_payload ? 'note'
      and jsonb_typeof(p_payload -> 'note') = 'string'
      and char_length(btrim(p_payload ->> 'note')) > 500
    )
  then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_request',
      'message', 'The recurrence update request is invalid.'
    );
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_account_id::text || ':recurrence.update:' || p_key_hash, 0)
  );

  select request_hash, response_status, response_body
    into v_existing_request_hash, v_response_status, v_response_body
    from public.idempotency_records
    where account_id = v_account_id
      and operation = 'recurrence.update'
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

  perform 1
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

  select *
    into v_recurrence
    from public.recurrences
    where account_id = v_account_id and id = p_id
    for update;
  if not found then
    return jsonb_build_object(
      'status', 404,
      'code', 'recurrence_not_found',
      'message', 'The recurrence was not found.'
    );
  end if;

  if v_recurrence.version <> p_expected_version then
    return jsonb_build_object(
      'status', 409,
      'code', 'version_conflict',
      'message', 'The recurrence changed; reload before updating.'
    );
  end if;
  if v_recurrence.version >= 9007199254740991 then
    return jsonb_build_object(
      'status', 409,
      'code', 'version_exhausted',
      'message', 'The recurrence version limit was reached.'
    );
  end if;
  if p_payload ? 'anchorDate'
    and (
      (p_payload ->> 'anchorDate')::date <= p_today
      or (p_payload ->> 'anchorDate')::date < v_recurrence.start_date
    )
  then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_recurrence_anchor',
      'message', 'The next occurrence date must be after today and on or after the series start date.'
    );
  end if;
  if p_payload ? 'twiceMonthlyDays'
    and v_recurrence.frequency <> 'TWICE_MONTHLY'
  then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_recurrence_schedule',
      'message', 'Twice-monthly days can only be changed on twice-monthly recurrences.'
    );
  end if;

  v_date := case
    when p_payload ? 'endDate' and jsonb_typeof(p_payload -> 'endDate') = 'string'
      then (p_payload ->> 'endDate')::date
    when p_payload ? 'endDate' then null
    else v_recurrence.end_date
  end;
  if v_date is not null and v_date < v_recurrence.start_date then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_recurrence_end_date',
      'message', 'The recurrence end date may not precede the series start date.'
    );
  end if;
  if p_payload ? 'anchorDate'
    and v_date is not null
    and (p_payload ->> 'anchorDate')::date > v_date
  then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_recurrence_end_date',
      'message', 'The next occurrence date must be on or before the recurrence end date.'
    );
  end if;

  perform 1
    from public.transactions
    where account_id = v_account_id and recurrence_id = p_id
    order by id
    for update;

  if (
    select count(*)
      from public.transactions
      where account_id = v_account_id and recurrence_id = p_id
  ) <> jsonb_array_length(p_expected_transactions)
    or (
      select count(distinct expected.item ->> 'id')
        from jsonb_array_elements(p_expected_transactions) as expected(item)
    ) <> jsonb_array_length(p_expected_transactions)
    or exists (
      select 1
        from jsonb_array_elements(p_expected_transactions) as expected(item)
        where jsonb_typeof(expected.item) <> 'object'
          or jsonb_typeof(expected.item -> 'id') <> 'string'
          or jsonb_typeof(expected.item -> 'version') <> 'number'
          or (expected.item ->> 'version') !~ '^[1-9][0-9]*$'
          or not exists (
            select 1
              from public.transactions as transaction
              where transaction.account_id = v_account_id
                and transaction.recurrence_id = p_id
                and transaction.id = expected.item ->> 'id'
                and transaction.version = (expected.item ->> 'version')::bigint
          )
    )
  then
    return jsonb_build_object(
      'status', 409,
      'code', 'version_conflict',
      'message', 'A recurrence occurrence changed; reload before updating.'
    );
  end if;

  update public.recurrences
    set expected_amount_minor = case
          when p_payload ? 'expectedAmountMinor'
            then (p_payload ->> 'expectedAmountMinor')::bigint
          else expected_amount_minor
        end,
        description = case
          when p_payload ? 'description' then btrim(p_payload ->> 'description')
          else description
        end,
        anchor_date = case
          when p_payload ? 'anchorDate' then (p_payload ->> 'anchorDate')::date
          else anchor_date
        end,
        twice_monthly_days = case
          when p_payload ? 'twiceMonthlyDays' then array[
            (p_payload -> 'twiceMonthlyDays' ->> 0)::smallint,
            (p_payload -> 'twiceMonthlyDays' ->> 1)::smallint
          ]
          else twice_monthly_days
        end,
        end_date = v_date,
        status = case
          when p_payload ? 'status' then p_payload ->> 'status'
          else status
        end,
        note = case
          when p_payload ? 'note' and jsonb_typeof(p_payload -> 'note') = 'null' then null
          when p_payload ? 'note' then btrim(p_payload ->> 'note')
          else note
        end,
        version = version + 1,
        updated_at = v_now
    where account_id = v_account_id and id = p_id
    returning * into v_recurrence;

  for v_update in select value from jsonb_array_elements(p_occurrence_updates)
  loop
    if jsonb_typeof(v_update) <> 'object'
      or jsonb_typeof(v_update -> 'id') <> 'string'
      or jsonb_typeof(v_update -> 'expectedVersion') <> 'number'
      or (v_update ->> 'expectedVersion') !~ '^[1-9][0-9]*$'
      or jsonb_typeof(v_update -> 'cancel') <> 'boolean'
    then
      return jsonb_build_object(
        'status', 400,
        'code', 'invalid_request',
        'message', 'The recurrence occurrence update request is invalid.'
      );
    end if;

    select *
      into v_transaction
      from public.transactions
      where account_id = v_account_id
        and recurrence_id = p_id
        and id = v_update ->> 'id'
      for update;
    if not found
      or v_transaction.version <> (v_update ->> 'expectedVersion')::bigint
      or v_transaction.status <> 'PENDING'
      or v_transaction.due_date <= p_today
    then
      return jsonb_build_object(
        'status', 409,
        'code', 'version_conflict',
        'message', 'A future occurrence changed; reload before updating.'
      );
    end if;
    if v_transaction.version >= 9007199254740991 then
      return jsonb_build_object(
        'status', 409,
        'code', 'version_exhausted',
        'message', 'A future occurrence version limit was reached.'
      );
    end if;

    if (v_update ->> 'cancel')::boolean then
      update public.transactions
        set status = 'CANCELED',
            version = version + 1,
            updated_at = v_now
        where account_id = v_account_id and id = v_transaction.id;
    else
      if jsonb_typeof(v_update -> 'dueDate') <> 'string'
        or (v_update ->> 'dueDate') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        or jsonb_typeof(v_update -> 'occurrenceId') <> 'string'
        or v_update ->> 'occurrenceId'
          <> p_id || ':' || (v_update ->> 'dueDate')
      then
        return jsonb_build_object(
          'status', 400,
          'code', 'invalid_request',
          'message', 'The recurrence occurrence update request is invalid.'
        );
      end if;
      update public.transactions
        set due_date = (v_update ->> 'dueDate')::date,
            occurrence_id = v_update ->> 'occurrenceId',
            description = case
              when p_payload ? 'description' then v_recurrence.description
              else description
            end,
            expected_amount_minor = case
              when p_payload ? 'expectedAmountMinor' then v_recurrence.expected_amount_minor
              else expected_amount_minor
            end,
            note = case
              when p_payload ? 'note' and jsonb_typeof(p_payload -> 'note') = 'null' then null
              when p_payload ? 'note' then btrim(p_payload ->> 'note')
              else note
            end,
            version = version + 1,
            updated_at = v_now
        where account_id = v_account_id and id = v_transaction.id;
    end if;
    v_updated_future_occurrences := v_updated_future_occurrences + 1;
  end loop;

  insert into public.audit_log (
    account_id, id, action, entity_type, entity_id, actor_uid, request_id, details
  ) values (
    v_account_id,
    p_audit_id,
    'RECURRENCE_UPDATE',
    'recurrence',
    p_id,
    v_account_id,
    p_request_id,
    jsonb_build_object('updatedFutureOccurrences', v_updated_future_occurrences)
  );

  v_response_body := pg_catalog.jsonb_strip_nulls(jsonb_build_object(
    'id', v_recurrence.id,
    'type', v_recurrence.type,
    'description', v_recurrence.description,
    'expectedAmountMinor', v_recurrence.expected_amount_minor,
    'currency', v_recurrence.currency,
    'frequency', v_recurrence.frequency,
    'startDate', v_recurrence.start_date,
    'anchorDate', v_recurrence.anchor_date,
    'twiceMonthlyDays', v_recurrence.twice_monthly_days,
    'endDate', v_recurrence.end_date,
    'status', v_recurrence.status,
    'note', v_recurrence.note,
    'version', v_recurrence.version,
    'createdAt', pg_catalog.to_char(
      v_recurrence.created_at at time zone 'UTC',
      'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
    ),
    'updatedAt', pg_catalog.to_char(
      v_recurrence.updated_at at time zone 'UTC',
      'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
    )
  ));

  insert into public.idempotency_records (
    account_id, operation, key_hash, request_hash, response_status, response_body
  ) values (
    v_account_id, 'recurrence.update', p_key_hash, p_request_hash, 200, v_response_body
  );

  return jsonb_build_object('status', 200, 'body', v_response_body);
end;
$$;

revoke all on function public.recurrence_update(
  text, bigint, jsonb, jsonb, jsonb, date, text, text, uuid, text
) from public, anon;
grant execute on function public.recurrence_update(
  text, bigint, jsonb, jsonb, jsonb, date, text, text, uuid, text
) to authenticated;

commit;
