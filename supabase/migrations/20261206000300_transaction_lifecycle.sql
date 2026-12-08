begin;

create or replace function public.transaction_mutate(
  p_operation text,
  p_id text,
  p_payload jsonb,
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
  v_existing_request_hash text;
  v_response_status integer;
  v_response_body jsonb;
  v_wallet public.wallets%rowtype;
  v_transaction public.transactions%rowtype;
  v_original_transaction public.transactions%rowtype;
  v_expected_version bigint;
  v_now timestamptz := now();
  v_today date;
  v_same_day_acknowledged boolean := false;
  v_audit_details jsonb := '{}'::jsonb;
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

  if p_operation is null
    or p_operation not in (
      'transaction.update',
      'transaction.confirm',
      'transaction.reschedule',
      'transaction.cancel',
      'transaction.correct',
      'transaction.reverse'
    )
    or p_id is null or p_id !~ '^[A-Za-z0-9._:-]{1,128}$'
    or p_payload is null or jsonb_typeof(p_payload) <> 'object'
    or p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$'
    or p_request_hash is null or p_request_hash !~ '^[0-9a-f]{64}$'
    or p_request_id is null
    or p_audit_id is null or p_audit_id !~ '^[A-Za-z0-9._:-]{1,128}$'
    or not (p_payload ? 'expectedVersion')
    or jsonb_typeof(p_payload -> 'expectedVersion') <> 'number'
    or (p_payload ->> 'expectedVersion') !~ '^[1-9][0-9]*$'
    or char_length(p_payload ->> 'expectedVersion') > 16
  then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_request',
      'message', 'The transaction update request is invalid.'
    );
  end if;

  v_expected_version := (p_payload ->> 'expectedVersion')::bigint;
  if v_expected_version > 9007199254740991 then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_request',
      'message', 'The transaction update request is invalid.'
    );
  end if;

  if p_operation = 'transaction.update' then
    if not (
      p_payload ? 'type'
      or p_payload ? 'description'
      or p_payload ? 'expectedAmountMinor'
      or p_payload ? 'dueDate'
      or p_payload ? 'note'
    )
      or (
        p_payload ? 'type'
        and (jsonb_typeof(p_payload -> 'type') <> 'string'
          or p_payload ->> 'type' not in ('income', 'expense'))
      )
      or (
        p_payload ? 'description'
        and (jsonb_typeof(p_payload -> 'description') <> 'string'
          or char_length(btrim(p_payload ->> 'description')) > 160)
      )
      or (
        p_payload ? 'expectedAmountMinor'
        and (jsonb_typeof(p_payload -> 'expectedAmountMinor') <> 'number'
          or p_payload ->> 'expectedAmountMinor' !~ '^[1-9][0-9]*$'
          or char_length(p_payload ->> 'expectedAmountMinor') > 16)
      )
      or (
        p_payload ? 'dueDate'
        and (jsonb_typeof(p_payload -> 'dueDate') <> 'string'
          or p_payload ->> 'dueDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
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
        'message', 'The transaction update request is invalid.'
      );
    end if;
  elsif p_operation = 'transaction.reschedule' then
    if jsonb_typeof(p_payload -> 'dueDate') <> 'string'
      or p_payload ->> 'dueDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    then
      return jsonb_build_object(
        'status', 400,
        'code', 'invalid_request',
        'message', 'The transaction reschedule request is invalid.'
      );
    end if;
  elsif p_operation in ('transaction.confirm', 'transaction.correct') then
    if jsonb_typeof(p_payload -> 'actualAmountMinor') <> 'number'
      or p_payload ->> 'actualAmountMinor' !~ '^[1-9][0-9]*$'
      or char_length(p_payload ->> 'actualAmountMinor') > 16
      or jsonb_typeof(p_payload -> 'effectiveDate') <> 'string'
      or p_payload ->> 'effectiveDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or (
        p_payload ? 'sameDaySnapshotAcknowledged'
        and jsonb_typeof(p_payload -> 'sameDaySnapshotAcknowledged') <> 'boolean'
      )
      or (
        p_payload ? 'reason'
        and (
          jsonb_typeof(p_payload -> 'reason') <> 'string'
          or char_length(btrim(p_payload ->> 'reason')) > 500
        )
      )
    then
      return jsonb_build_object(
        'status', 400,
        'code', 'invalid_request',
        'message', 'The transaction confirmation or correction request is invalid.'
      );
    end if;
  elsif p_operation = 'transaction.cancel' then
    if p_payload ? 'reason'
      and (
        jsonb_typeof(p_payload -> 'reason') <> 'string'
        or char_length(btrim(p_payload ->> 'reason')) > 500
      )
    then
      return jsonb_build_object(
        'status', 400,
        'code', 'invalid_request',
        'message', 'The transaction cancellation request is invalid.'
      );
    end if;
  elsif p_operation = 'transaction.reverse' then
    if jsonb_typeof(p_payload -> 'reason') <> 'string'
      or char_length(btrim(p_payload ->> 'reason')) not between 1 and 500
    then
      return jsonb_build_object(
        'status', 400,
        'code', 'invalid_request',
        'message', 'The transaction reversal request is invalid.'
      );
    end if;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_account_id::text || ':' || p_operation || ':' || p_key_hash, 0)
  );

  select request_hash, response_status, response_body
    into v_existing_request_hash, v_response_status, v_response_body
    from public.idempotency_records
    where account_id = v_account_id
      and operation = p_operation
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

  select *
    into v_transaction
    from public.transactions
    where account_id = v_account_id
      and id = p_id
    for update;

  if not found then
    return jsonb_build_object(
      'status', 404,
      'code', 'transaction_not_found',
      'message', 'The transaction was not found.'
    );
  end if;
  v_original_transaction := v_transaction;

  if p_operation in (
      'transaction.update',
      'transaction.confirm',
      'transaction.reschedule',
      'transaction.cancel'
    )
    and v_transaction.status <> 'PENDING'
  then
    return jsonb_build_object(
      'status', 409,
      'code', 'transaction_not_pending',
      'message', case p_operation
        when 'transaction.confirm' then 'Only pending transactions can be confirmed.'
        when 'transaction.reschedule' then 'Only pending transactions can be rescheduled.'
        when 'transaction.cancel' then 'Only pending transactions can be canceled.'
        else 'Only pending transactions can be edited.'
      end
    );
  end if;

  if p_operation = 'transaction.correct' then
    if v_transaction.reversed_by_adjustment_id is not null then
      return jsonb_build_object(
        'status', 409,
        'code', 'transaction_reversed',
        'message', 'A reversed transaction cannot be corrected.'
      );
    end if;
    if v_transaction.status <> 'CONFIRMED' then
      return jsonb_build_object(
        'status', 422,
        'code', 'invalid_correction',
        'message', 'Only confirmed transactions can be corrected.'
      );
    end if;
  end if;

  if p_operation = 'transaction.reverse' then
    if v_transaction.status <> 'CONFIRMED' then
      return jsonb_build_object(
        'status', 409,
        'code', 'invalid_transaction_state',
        'message', 'Only confirmed transactions can be adjusted.'
      );
    end if;
  end if;

  if v_transaction.version <> v_expected_version then
    return jsonb_build_object(
      'status', 409,
      'code', 'version_conflict',
      'message', case p_operation
        when 'transaction.confirm' then 'The transaction changed; reload before confirming.'
        when 'transaction.reschedule' then 'The transaction changed; reload before rescheduling.'
        when 'transaction.cancel' then 'The transaction changed; reload before canceling.'
        when 'transaction.correct' then 'The transaction changed; reload before correcting.'
        when 'transaction.reverse' then 'The transaction changed; reload before reversing.'
        else 'The transaction changed; reload before updating.'
      end
    );
  end if;

  if v_transaction.version >= 9007199254740991 then
    return jsonb_build_object(
      'status', 409,
      'code', 'version_exhausted',
      'message', 'The transaction version limit was reached.'
    );
  end if;

  if p_operation = 'transaction.reverse' and (
    v_transaction.reversed_by_adjustment_id is not null or exists (
      select 1
        from public.transaction_adjustments
        where account_id = v_account_id
          and transaction_id = p_id
          and action = 'REVERSE'
    )
  ) then
    return jsonb_build_object(
      'status', 409,
      'code', 'transaction_not_reversible',
      'message', 'Transaction has already been reversed.'
    );
  end if;

  if p_operation in ('transaction.confirm', 'transaction.correct') then
    v_same_day_acknowledged := coalesce(
      (p_payload ->> 'sameDaySnapshotAcknowledged')::boolean,
      false
    );
    if (
      (p_payload ->> 'effectiveDate')::date < v_wallet.snapshot_local_date
      or (
        (p_payload ->> 'effectiveDate')::date = v_wallet.snapshot_local_date
        and not v_same_day_acknowledged
      )
    ) then
      return jsonb_build_object(
        'status', 422,
        'code', case when p_operation = 'transaction.correct' then 'invalid_correction' else 'invalid_effective_date' end,
        'message', 'The effective date must be on or after the wallet snapshot date; same-day entries require acknowledgement.'
      );
    end if;
  end if;

  if p_operation = 'transaction.cancel' then
    v_audit_details := jsonb_strip_nulls(jsonb_build_object('reason', p_payload -> 'reason'));
  end if;

  update public.transactions
    set type = case
          when p_operation = 'transaction.update' and p_payload ? 'type'
            then p_payload ->> 'type'
          else type
        end,
        description = case
          when p_operation = 'transaction.update' and p_payload ? 'description'
            then btrim(p_payload ->> 'description')
          else description
        end,
        expected_amount_minor = case
          when p_operation = 'transaction.update' and p_payload ? 'expectedAmountMinor'
            then (p_payload ->> 'expectedAmountMinor')::bigint
          else expected_amount_minor
        end,
        due_date = case
          when p_operation in ('transaction.update', 'transaction.reschedule')
            and p_payload ? 'dueDate'
            then (p_payload ->> 'dueDate')::date
          else due_date
        end,
        note = case
          when p_operation = 'transaction.update' and p_payload ? 'note'
            then case
              when jsonb_typeof(p_payload -> 'note') = 'null' then null
              else btrim(p_payload ->> 'note')
            end
          else note
        end,
        status = case
          when p_operation = 'transaction.confirm' then 'CONFIRMED'
          when p_operation = 'transaction.cancel' then 'CANCELED'
          else status
        end,
        confirmed_amount_minor = case
          when p_operation in ('transaction.confirm', 'transaction.correct')
            then (p_payload ->> 'actualAmountMinor')::bigint
          else confirmed_amount_minor
        end,
        effective_date = case
          when p_operation in ('transaction.confirm', 'transaction.correct')
            then (p_payload ->> 'effectiveDate')::date
          else effective_date
        end,
        confirmed_at = case
          when p_operation = 'transaction.confirm' then v_now
          else confirmed_at
        end,
        same_day_snapshot_acknowledged_at = case
          when p_operation in ('transaction.confirm', 'transaction.correct') then
            case
              when v_same_day_acknowledged
                and (p_payload ->> 'effectiveDate')::date = v_wallet.snapshot_local_date
                then v_now
              else null
            end
          else same_day_snapshot_acknowledged_at
        end,
        reversed_by_adjustment_id = case
          when p_operation = 'transaction.reverse' then p_audit_id
          else reversed_by_adjustment_id
        end,
        version = version + 1,
        updated_at = v_now
    where account_id = v_account_id
      and id = p_id
    returning * into v_transaction;

  v_today := (v_now at time zone v_wallet.time_zone)::date;
  v_response_body := jsonb_strip_nulls(jsonb_build_object(
    'id', v_transaction.id,
    'type', v_transaction.type,
    'description', v_transaction.description,
    'expectedAmountMinor', v_transaction.expected_amount_minor,
    'currency', v_transaction.currency,
    'dueDate', v_transaction.due_date,
    'status', v_transaction.status,
    'confirmedAmountMinor', v_transaction.confirmed_amount_minor,
    'effectiveDate', v_transaction.effective_date,
    'confirmedAt', case when v_transaction.confirmed_at is not null then
      pg_catalog.to_char(v_transaction.confirmed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      else null end,
    'sameDaySnapshotAcknowledgedAt', case when v_transaction.same_day_snapshot_acknowledged_at is not null then
      pg_catalog.to_char(v_transaction.same_day_snapshot_acknowledged_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      else null end,
    'reversedByAdjustmentId', v_transaction.reversed_by_adjustment_id,
    'recurrenceId', v_transaction.recurrence_id,
    'occurrenceId', v_transaction.occurrence_id,
    'note', v_transaction.note,
    'version', v_transaction.version,
    'createdAt', pg_catalog.to_char(v_transaction.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'updatedAt', pg_catalog.to_char(v_transaction.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'accountLocalToday', v_today,
    'displayStatus', case
      when v_transaction.status = 'PENDING' and v_transaction.due_date < v_today then 'OVERDUE'
      else v_transaction.status
    end
  ));

  if p_operation = 'transaction.cancel' then
    insert into public.audit_log (
      account_id,
      id,
      action,
      entity_type,
      entity_id,
      actor_uid,
      request_id,
      details
    )
    values (
      v_account_id,
      p_audit_id,
      'TRANSACTION_CANCEL',
      'transaction',
      p_id,
      v_account_id,
      p_request_id,
      v_audit_details
    );
  end if;

  if p_operation in ('transaction.correct', 'transaction.reverse') then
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
    values (
      v_account_id,
      p_audit_id,
      p_id,
      case when p_operation = 'transaction.correct' then 'CORRECT' else 'REVERSE' end,
      v_original_transaction.version,
      v_account_id,
      v_now,
      p_payload ->> 'reason',
      v_original_transaction.confirmed_amount_minor,
      v_original_transaction.effective_date,
      case when p_operation = 'transaction.correct' then v_transaction.confirmed_amount_minor else null end,
      case when p_operation = 'transaction.correct' then v_transaction.effective_date else null end,
      p_key_hash,
      p_request_id
    );
  end if;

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
    p_operation,
    p_key_hash,
    p_request_hash,
    200,
    v_response_body
  );

  return jsonb_build_object(
    'status', 200,
    'body', v_response_body,
    'replayed', false
  );
end;
$$;

revoke all on function public.transaction_mutate(text, text, jsonb, text, text, uuid, text) from public, anon;
grant execute on function public.transaction_mutate(text, text, jsonb, text, text, uuid, text) to authenticated;

commit;
