begin;

create table public.api_rate_limit_buckets (
  account_id uuid not null references auth.users (id) on delete cascade,
  bucket text not null check (bucket in ('read', 'write')),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0),
  primary key (account_id, bucket)
);

alter table public.api_rate_limit_buckets enable row level security;

revoke all on table public.api_rate_limit_buckets from public, anon, authenticated;
grant all on table public.api_rate_limit_buckets to service_role;

create or replace function public.consume_api_rate_limit(p_bucket text)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account_id uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_limit integer;
  v_window_started_at timestamptz;
  v_request_count integer;
begin
  if v_account_id is null then
    raise exception using errcode = '42501', message = 'Authentication is required.';
  end if;

  if p_bucket = 'read' then
    v_limit := 120;
  elsif p_bucket = 'write' then
    v_limit := 60;
  else
    raise exception using errcode = '22023', message = 'The rate-limit bucket is invalid.';
  end if;

  insert into public.api_rate_limit_buckets as current_bucket (
    account_id,
    bucket,
    window_started_at,
    request_count
  )
  values (v_account_id, p_bucket, v_now, 1)
  on conflict (account_id, bucket) do update
  set
    window_started_at = case
      when current_bucket.window_started_at + interval '1 minute' <= v_now
        then v_now
      else current_bucket.window_started_at
    end,
    request_count = case
      when current_bucket.window_started_at + interval '1 minute' <= v_now
        then 1
      else least(current_bucket.request_count + 1, v_limit + 1)
    end
  returning
    current_bucket.window_started_at,
    current_bucket.request_count
  into v_window_started_at, v_request_count;

  return query
  select
    v_request_count <= v_limit,
    greatest(
      1,
      ceil(extract(epoch from (v_window_started_at + interval '1 minute' - v_now)))::integer
    );
end;
$$;

revoke all on function public.consume_api_rate_limit(text) from public, anon;
grant execute on function public.consume_api_rate_limit(text) to authenticated;

commit;
