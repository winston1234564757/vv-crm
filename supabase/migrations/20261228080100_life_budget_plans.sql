-- A forecast only. No ledger entries or holds.
create table public.life_budget_plans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null check (revision > 0),
  body jsonb not null check (jsonb_typeof(body)='object' and octet_length(body::text)<=500000)
);
alter table public.life_budget_plans enable row level security;
revoke all on public.life_budget_plans from public,anon,authenticated;
grant select,insert,update on public.life_budget_plans to authenticated;
create policy life_budget_owner on public.life_budget_plans for all to authenticated
using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
