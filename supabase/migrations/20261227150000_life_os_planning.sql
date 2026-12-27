create table public.life_plans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null check (revision > 0),
  body jsonb not null check (jsonb_typeof(body)='object' and octet_length(body::text)<=500000),
  updated_at timestamptz not null default now()
);
alter table public.life_plans enable row level security;
revoke all on public.life_plans from public,anon,authenticated;
grant select,insert,update on public.life_plans to authenticated;
create policy life_plan_read on public.life_plans for select to authenticated using ((select auth.uid())=user_id);
create policy life_plan_add on public.life_plans for insert to authenticated with check ((select auth.uid())=user_id);
create policy life_plan_edit on public.life_plans for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
