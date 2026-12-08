begin;

-- Maintenance-only: reconcile an authoritative, separately retained deletion registry
-- before reopening a restored database. Never expose this operation to account clients.
create function public.replay_account_deletions(p_registry jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry jsonb;
  v_account_id uuid;
  v_deleted_at timestamptz;
  v_retain_until timestamptz;
  v_removed integer;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'Service role required.';
  end if;
  if jsonb_typeof(p_registry) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'The deletion registry must be an array.';
  end if;
  if jsonb_array_length(p_registry) > 1000 then
    raise exception using errcode = '22023', message = 'The deletion registry batch exceeds its limit.';
  end if;

  for v_entry in select value from jsonb_array_elements(p_registry)
  loop
    if jsonb_typeof(v_entry) is distinct from 'object'
      or not (v_entry ?& array['account_id', 'deleted_at', 'retain_until'])
      or v_entry - array['account_id', 'deleted_at', 'retain_until'] <> '{}'::jsonb
      or jsonb_typeof(v_entry->'account_id') is distinct from 'string'
      or jsonb_typeof(v_entry->'deleted_at') is distinct from 'string'
      or jsonb_typeof(v_entry->'retain_until') is distinct from 'string'
    then
      raise exception using errcode = '22023', message = 'The deletion registry entry is invalid.';
    end if;
    begin
      v_account_id := (v_entry->>'account_id')::uuid;
      v_deleted_at := (v_entry->>'deleted_at')::timestamptz;
      v_retain_until := (v_entry->>'retain_until')::timestamptz;
    exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
      raise exception using errcode = '22023', message = 'The deletion registry entry is invalid.';
    end;
    if v_account_id is null or not isfinite(v_deleted_at) or not isfinite(v_retain_until)
      or v_deleted_at > clock_timestamp() + interval '1 minute'
      or v_retain_until < v_deleted_at + interval '14 days'
    then
      raise exception using errcode = '22023', message = 'The deletion registry retention is invalid.';
    end if;
  end loop;

  insert into public.deletion_tombstones as current_tombstone
    (account_id, deleted_at, retain_until, reason)
  select account_id, max(deleted_at), greatest(max(retain_until), now() + interval '14 days'), 'account_deletion'
    from jsonb_to_recordset(p_registry) as entries(account_id uuid, deleted_at timestamptz, retain_until timestamptz)
    group by account_id
  on conflict (account_id) do update
    set deleted_at = greatest(current_tombstone.deleted_at, excluded.deleted_at),
        retain_until = greatest(current_tombstone.retain_until, excluded.retain_until),
        reason = excluded.reason;

  delete from auth.users
    where id in (
      select account_id
        from jsonb_to_recordset(p_registry) as entries(account_id uuid)
    );
  get diagnostics v_removed = row_count;

  insert into public.account_deletion_jobs as current_job
    (account_id, status, requested_at, completed_at, next_attempt_at, updated_at)
  select account_id, 'completed', min(deleted_at), now(), now(), now()
    from jsonb_to_recordset(p_registry) as entries(account_id uuid, deleted_at timestamptz)
    group by account_id
  on conflict (account_id) do update
    set status = 'completed',
        completed_at = coalesce(current_job.completed_at, excluded.completed_at),
        last_error = null,
        updated_at = excluded.updated_at;

  return v_removed;
end;
$$;

revoke all on function public.replay_account_deletions(jsonb) from public, anon, authenticated;
grant execute on function public.replay_account_deletions(jsonb) to service_role;

commit;
