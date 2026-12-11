begin;

create or replace function public.wallet_create(
  p_id text,
  p_name text,
  p_currency text,
  p_opening_balance_minor bigint,
  p_snapshot_at_utc timestamptz,
  p_snapshot_local_date date,
  p_snapshot_local_date_time text,
  p_snapshot_time_zone text,
  p_time_zone text,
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
  v_wallet_body jsonb;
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
    or p_name is null or char_length(btrim(p_name)) not between 1 and 80
    or p_currency is null or p_currency not in ('BRL', 'USD', 'EUR', 'GBP')
    or p_opening_balance_minor is null
      or p_opening_balance_minor not between -9007199254740991 and 9007199254740991
    or p_snapshot_at_utc is null
    or p_snapshot_local_date is null
    or p_snapshot_local_date_time is null
    or char_length(p_snapshot_local_date_time) not between 16 and 40
    or p_snapshot_time_zone is null
    or char_length(p_snapshot_time_zone) not between 1 and 64
    or p_time_zone is null
    or char_length(p_time_zone) not between 1 and 64
    or p_snapshot_time_zone <> p_time_zone
  then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_request',
      'message', 'The wallet snapshot or request data is invalid.'
    );
  end if;

  if not exists (
      select 1 from pg_catalog.pg_timezone_names where name = p_time_zone
    )
    or not exists (
      select 1 from pg_catalog.pg_timezone_names where name = p_snapshot_time_zone
    )
    or (p_snapshot_at_utc at time zone p_time_zone)::date is distinct from p_snapshot_local_date
    or pg_catalog.to_char(
      p_snapshot_at_utc at time zone p_time_zone,
      'YYYY-MM-DD"T"HH24:MI:SS'
    ) is distinct from p_snapshot_local_date_time
  then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_request',
      'message', 'The wallet snapshot or idempotency data is invalid.'
    );
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_account_id::text || ':wallet.create:' || p_key_hash, 0)
  );

  select request_hash, response_status, response_body
    into v_existing_request_hash, v_response_status, v_response_body
    from public.idempotency_records
    where account_id = v_account_id
      and operation = 'wallet.create'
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

  if exists (
    select 1
      from public.wallets
      where account_id = v_account_id
  ) then
    return jsonb_build_object(
      'status', 409,
      'code', 'wallet_already_exists',
      'message', 'This account already has a wallet.'
    );
  end if;

  begin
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
      time_zone
    )
    values (
      v_account_id,
      p_id,
      btrim(p_name),
      p_currency,
      p_opening_balance_minor,
      p_snapshot_local_date,
      p_snapshot_at_utc,
      p_snapshot_local_date_time,
      p_snapshot_time_zone,
      p_time_zone
    );

    insert into public.reserves (account_id, wallet_id, amount_minor)
    values (v_account_id, p_id, 0);
  exception
    when unique_violation then
      return jsonb_build_object(
        'status', 409,
        'code', 'wallet_already_exists',
        'message', 'This account already has a wallet.'
      );
  end;

  v_wallet_body := jsonb_build_object(
    'id', p_id,
    'name', btrim(p_name),
    'currency', p_currency,
    'openingBalanceMinor', p_opening_balance_minor,
    'snapshotLocalDate', p_snapshot_local_date,
    'snapshotAtUtc', pg_catalog.to_char(
      p_snapshot_at_utc at time zone 'UTC',
      'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
    ),
    'snapshotLocalDateTime', p_snapshot_local_date_time,
    'snapshotTimeZone', p_snapshot_time_zone,
    'timeZone', p_time_zone,
    'version', 1
  );
  v_response_body := jsonb_build_object('wallet', v_wallet_body);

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
    'wallet.create',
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

create or replace function public.wallet_update(
  p_expected_version bigint,
  p_name text,
  p_time_zone text,
  p_name_provided boolean,
  p_time_zone_provided boolean,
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

  if not p_name_provided and not p_time_zone_provided then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_request',
      'message', 'At least one wallet field must be updated.'
    );
  end if;

  if p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$'
    or p_request_hash is null or p_request_hash !~ '^[0-9a-f]{64}$'
    or p_name_provided is null
    or p_time_zone_provided is null
    or p_expected_version is null
      or p_expected_version not between 1 and 9007199254740991
    or (p_name_provided and (p_name is null or char_length(btrim(p_name)) not between 1 and 80))
    or (p_time_zone_provided and (p_time_zone is null or char_length(p_time_zone) not between 1 and 64))
  then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_request',
      'message', 'The wallet update request is invalid.'
    );
  end if;

  if p_time_zone_provided and not exists (
    select 1 from pg_catalog.pg_timezone_names where name = p_time_zone
  ) then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_request',
      'message', 'The wallet timezone is invalid.'
    );
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_account_id::text || ':wallet.update:' || p_key_hash, 0)
  );

  select request_hash, response_status, response_body
    into v_existing_request_hash, v_response_status, v_response_body
    from public.idempotency_records
    where account_id = v_account_id
      and operation = 'wallet.update'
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

  if v_wallet.version <> p_expected_version then
    return jsonb_build_object(
      'status', 409,
      'code', 'version_conflict',
      'message', 'The wallet changed; reload before updating.'
    );
  end if;

  if v_wallet.version >= 9007199254740991 then
    return jsonb_build_object(
      'status', 409,
      'code', 'version_exhausted',
      'message', 'The wallet version limit was reached.'
    );
  end if;

  update public.wallets
    set name = case when p_name_provided then btrim(p_name) else name end,
        time_zone = case when p_time_zone_provided then p_time_zone else time_zone end,
        version = version + 1,
        updated_at = now()
    where account_id = v_account_id
    returning * into v_wallet;

  v_response_body := jsonb_strip_nulls(jsonb_build_object(
    'id', v_wallet.id,
    'name', v_wallet.name,
    'currency', v_wallet.currency,
    'openingBalanceMinor', v_wallet.opening_balance_minor,
    'snapshotLocalDate', v_wallet.snapshot_local_date,
    'snapshotAtUtc', pg_catalog.to_char(
      v_wallet.snapshot_at_utc at time zone 'UTC',
      'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
    ),
    'snapshotLocalDateTime', v_wallet.snapshot_local_date_time,
    'snapshotTimeZone', v_wallet.snapshot_time_zone,
    'timeZone', v_wallet.time_zone,
    'version', v_wallet.version,
    'createdAt', pg_catalog.to_char(
      v_wallet.created_at at time zone 'UTC',
      'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
    ),
    'updatedAt', pg_catalog.to_char(
      v_wallet.updated_at at time zone 'UTC',
      'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
    )
  ));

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
    'wallet.update',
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

create or replace function public.reserve_update(
  p_expected_version bigint,
  p_amount_minor bigint,
  p_label text,
  p_label_provided boolean,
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
  v_wallet_id text;
  v_reserve public.reserves%rowtype;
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
    or p_expected_version is null
      or p_expected_version not between 1 and 9007199254740991
    or p_amount_minor is null
      or p_amount_minor not between 0 and 9007199254740991
    or p_label_provided is null
    or (p_label_provided and (p_label is null or char_length(btrim(p_label)) > 80))
  then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_request',
      'message', 'The reserve update request is invalid.'
    );
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_account_id::text || ':reserve.update:' || p_key_hash, 0)
  );

  select request_hash, response_status, response_body
    into v_existing_request_hash, v_response_status, v_response_body
    from public.idempotency_records
    where account_id = v_account_id
      and operation = 'reserve.update'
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

  select id
    into v_wallet_id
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
    into v_reserve
    from public.reserves
    where account_id = v_account_id
    for update;

  if not found then
    v_reserve.account_id := v_account_id;
    v_reserve.wallet_id := v_wallet_id;
    v_reserve.amount_minor := 0;
    v_reserve.version := 1;
  end if;

  if v_reserve.version <> p_expected_version then
    return jsonb_build_object(
      'status', 409,
      'code', 'version_conflict',
      'message', 'The reserve changed; reload before updating.'
    );
  end if;

  if v_reserve.version >= 9007199254740991 then
    return jsonb_build_object(
      'status', 409,
      'code', 'version_exhausted',
      'message', 'The reserve version limit was reached.'
    );
  end if;

  insert into public.reserves (account_id, wallet_id, amount_minor, label, version, updated_at)
  values (
    v_account_id,
    v_wallet_id,
    p_amount_minor,
    case when p_label_provided then btrim(p_label) else null end,
    v_reserve.version + 1,
    now()
  )
  on conflict (account_id)
  do update set
    wallet_id = excluded.wallet_id,
    amount_minor = excluded.amount_minor,
    label = excluded.label,
    version = excluded.version,
    updated_at = excluded.updated_at
  returning * into v_reserve;

  v_response_body := jsonb_strip_nulls(jsonb_build_object(
    'amountMinor', v_reserve.amount_minor,
    'label', v_reserve.label,
    'version', v_reserve.version
  ));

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
    'reserve.update',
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

revoke all on function public.wallet_create(text, text, text, bigint, timestamptz, date, text, text, text, text, text) from public, anon;
revoke all on function public.wallet_update(bigint, text, text, boolean, boolean, text, text) from public, anon;
revoke all on function public.reserve_update(bigint, bigint, text, boolean, text, text) from public, anon;
grant execute on function public.wallet_create(text, text, text, bigint, timestamptz, date, text, text, text, text, text) to authenticated;
grant execute on function public.wallet_update(bigint, text, text, boolean, boolean, text, text) to authenticated;
grant execute on function public.reserve_update(bigint, bigint, text, boolean, text, text) to authenticated;

commit;
