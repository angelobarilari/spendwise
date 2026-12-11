begin;

create or replace function public.financial_overview_data()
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
    'reserve', (
      select pg_catalog.to_jsonb(reserves)
        from public.reserves as reserves
        where reserves.account_id = auth.uid()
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
    )
  );
$$;

revoke all on function public.financial_overview_data() from public, anon;
grant execute on function public.financial_overview_data() to authenticated;

commit;
