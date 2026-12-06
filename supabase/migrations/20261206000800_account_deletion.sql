begin;

create or replace function public.request_account_deletion(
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
  v_job public.account_deletion_jobs%rowtype;
  v_now timestamptz := now();
begin
  if v_account_id is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if p_request_id is null
    or p_audit_id is null
    or p_audit_id !~ '^[A-Za-z0-9._:-]{1,128}$'
  then
    return jsonb_build_object(
      'status', 400,
      'code', 'invalid_deletion_confirmation',
      'message', 'Confirm account deletion by sending the required confirmation.'
    );
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_account_id::text || ':account.deletion', 0)
  );

  select *
    into v_job
    from public.account_deletion_jobs
    where account_id = v_account_id
    for update;
  if found and v_job.status in ('pending', 'processing', 'completed') then
    return jsonb_build_object(
      'status', 202,
      'body', jsonb_build_object(
        'status', 'scheduled',
        'requestedAt', pg_catalog.to_char(
          v_job.requested_at at time zone 'UTC',
          'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
        )
      )
    );
  end if;

  insert into public.account_deletion_jobs (
    account_id, status, requested_at, attempts, next_attempt_at, completed_at, last_error, updated_at
  ) values (
    v_account_id, 'pending', v_now, 0, v_now, null, null, v_now
  )
  on conflict (account_id) do update
    set status = 'pending',
        requested_at = excluded.requested_at,
        attempts = 0,
        next_attempt_at = excluded.next_attempt_at,
        completed_at = null,
        last_error = null,
        updated_at = excluded.updated_at;

  insert into public.audit_log (
    account_id, id, action, actor_uid, request_id, details
  ) values (
    v_account_id,
    p_audit_id,
    'ACCOUNT_DELETION_REQUESTED',
    v_account_id,
    p_request_id,
    '{}'::jsonb
  );

  return jsonb_build_object(
    'status', 202,
    'body', jsonb_build_object(
      'status', 'scheduled',
      'requestedAt', pg_catalog.to_char(
        v_now at time zone 'UTC',
        'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
      )
    )
  );
end;
$$;

create or replace function public.claim_account_deletion_jobs(p_batch_size integer)
returns table(account_id uuid, attempts integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_batch_size is null or p_batch_size not between 1 and 20 then
    raise exception 'invalid batch size' using errcode = '22023';
  end if;

  return query
    with due_jobs as (
      select jobs.account_id
        from public.account_deletion_jobs as jobs
        where jobs.status in ('pending', 'processing')
          and jobs.next_attempt_at <= now()
        order by jobs.next_attempt_at, jobs.account_id
        limit p_batch_size
        for update skip locked
    )
    update public.account_deletion_jobs as jobs
      set status = 'processing',
          attempts = jobs.attempts + 1,
          next_attempt_at = now() + interval '5 minutes',
          updated_at = now()
      from due_jobs
      where jobs.account_id = due_jobs.account_id
      returning jobs.account_id, jobs.attempts;
end;
$$;

create or replace function public.prepare_account_deletion(p_account_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_account_id is null or not exists (
    select 1
      from public.account_deletion_jobs
      where account_id = p_account_id and status = 'processing'
  ) then
    return false;
  end if;

  insert into public.deletion_tombstones as existing_tombstone (
    account_id, deleted_at, retain_until, reason
  )
  values (p_account_id, now(), now() + interval '14 days', 'account_deletion')
  on conflict (account_id) do update
    set deleted_at = excluded.deleted_at,
        retain_until = greatest(existing_tombstone.retain_until, excluded.retain_until),
        reason = excluded.reason;

  return true;
end;
$$;

create or replace function public.complete_account_deletion(p_account_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;

  update public.account_deletion_jobs
    set status = 'completed',
        completed_at = now(),
        last_error = null,
        updated_at = now()
    where account_id = p_account_id and status = 'processing';
  if not found then return false; end if;

  insert into public.deletion_tombstones as existing_tombstone (
    account_id, deleted_at, retain_until, reason
  )
  values (p_account_id, now(), now() + interval '14 days', 'account_deletion')
  on conflict (account_id) do update
    set deleted_at = excluded.deleted_at,
        retain_until = greatest(existing_tombstone.retain_until, excluded.retain_until),
        reason = excluded.reason;

  return true;
end;
$$;

create or replace function public.retry_account_deletion(
  p_account_id uuid,
  p_error_code text,
  p_retry_after_seconds integer
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_account_id is null
    or p_error_code is null
    or p_error_code !~ '^[A-Za-z0-9_.-]{1,80}$'
    or p_retry_after_seconds is null
    or p_retry_after_seconds not between 1 and 86400
  then
    raise exception 'invalid retry request' using errcode = '22023';
  end if;

  update public.account_deletion_jobs
    set status = 'pending',
        last_error = p_error_code,
        next_attempt_at = now() + make_interval(secs => p_retry_after_seconds),
        updated_at = now()
    where account_id = p_account_id and status = 'processing';
  return found;
end;
$$;

revoke all on function public.request_account_deletion(uuid, text) from public, anon;
grant execute on function public.request_account_deletion(uuid, text) to authenticated;

revoke all on function public.claim_account_deletion_jobs(integer) from public, anon, authenticated;
revoke all on function public.prepare_account_deletion(uuid) from public, anon, authenticated;
revoke all on function public.complete_account_deletion(uuid) from public, anon, authenticated;
revoke all on function public.retry_account_deletion(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.claim_account_deletion_jobs(integer) to service_role;
grant execute on function public.prepare_account_deletion(uuid) to service_role;
grant execute on function public.complete_account_deletion(uuid) to service_role;
grant execute on function public.retry_account_deletion(uuid, text, integer) to service_role;

commit;
