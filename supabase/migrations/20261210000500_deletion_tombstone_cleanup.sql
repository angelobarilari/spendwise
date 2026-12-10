begin;

create extension if not exists pg_cron;

create index deletion_tombstones_retain_until
  on public.deletion_tombstones (retain_until);

create or replace function public.cleanup_expired_deletion_tombstones()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  if auth.role() is distinct from 'service_role'
    and session_user is distinct from 'postgres'
  then
    raise exception 'service role required' using errcode = '42501';
  end if;

  with expired_tombstones as (
    select tombstones.account_id
      from public.deletion_tombstones as tombstones
      where tombstones.retain_until <= pg_catalog.now()
      order by tombstones.retain_until, tombstones.account_id
      limit 500
      for update skip locked
  )
  delete from public.deletion_tombstones as tombstones
    using expired_tombstones
    where tombstones.account_id = expired_tombstones.account_id;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.cleanup_expired_deletion_tombstones() from public, anon, authenticated;
grant execute on function public.cleanup_expired_deletion_tombstones() to service_role;

select cron.schedule(
  'deletion-tombstone-cleanup-daily',
  '15 3 * * *',
  'select public.cleanup_expired_deletion_tombstones();'
);

commit;
