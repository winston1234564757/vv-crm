-- A positive cash correction is separate from income. A shortfall creates one expense.
create table public.life_cash_reconciliations (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.life_accounts(id),
  occurred_on date not null,
  previous_minor bigint not null,
  actual_minor bigint not null check (actual_minor>=0),
  correction_minor bigint not null check (correction_minor=greatest(actual_minor-previous_minor,0)),
  created_at timestamptz not null default now()
);
create index life_cash_reconciliations_owner on public.life_cash_reconciliations(user_id,account_id,occurred_on);
alter table public.life_cash_reconciliations enable row level security;
revoke all on public.life_cash_reconciliations from public, anon, authenticated;
grant select on public.life_cash_reconciliations to authenticated;
create policy read_own_reconciliation on public.life_cash_reconciliations for select to authenticated
  using ((select auth.uid())=user_id);

create function public.life_reconcile_cash_v1(request_id uuid, pocket_id uuid, quoted_minor bigint, counted_minor bigint)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
  owner_id uuid:=auth.uid();
  prior public.life_cash_reconciliations%rowtype;
  actual_day date;
  balance bigint;
  expense_category uuid;
begin
  if owner_id is null or request_id is null or pocket_id is null or quoted_minor is null
    or counted_minor is null or counted_minor not between 0 and 9007199254740991
    or quoted_minor not between -9007199254740991 and 9007199254740991
    or abs(counted_minor-quoted_minor)>9007199254740991 then
    raise exception 'RECONCILE_INVALID';
  end if;
  select (now() at time zone timezone)::date into actual_day from public.life_settings
    where user_id=owner_id for update;
  if not found then raise exception 'RECONCILE_SETTINGS'; end if;
  select * into prior from public.life_cash_reconciliations where id=request_id;
  if found then
    if prior.user_id=owner_id and prior.account_id=pocket_id and prior.actual_minor=counted_minor
       and prior.previous_minor=quoted_minor then return request_id; end if;
    raise exception 'RECONCILE_CONFLICT';
  end if;
  select opening_balance_minor into balance from public.life_accounts where id=pocket_id
    and user_id=owner_id and type='cash' and deleted_at is null and archived_at is null for update;
  if not found then raise exception 'RECONCILE_ACCOUNT'; end if;
  select balance + coalesce(sum(case when kind='income' or to_account_id=pocket_id then amount_minor
    else -amount_minor end),0) into balance
    from (select kind,amount_minor,to_account_id from public.life_transactions
      where user_id=owner_id and (account_id=pocket_id or to_account_id=pocket_id)
        and deleted_at is null and occurred_on<=actual_day for share) as posted;
  select balance+coalesce(sum(correction_minor),0) into balance from public.life_cash_reconciliations
    where user_id=owner_id and account_id=pocket_id and occurred_on<=actual_day;
  if balance<>quoted_minor then raise exception 'RECONCILE_STALE'; end if;
  if counted_minor=balance then return null; end if;
  insert into public.life_cash_reconciliations(id,user_id,account_id,occurred_on,previous_minor,actual_minor,correction_minor)
    values(request_id,owner_id,pocket_id,actual_day,balance,counted_minor,greatest(counted_minor-balance,0));
  if counted_minor<balance then
    select id into expense_category from public.life_categories where user_id=owner_id and kind='expense'
      and not is_system and deleted_at is null and archived_at is null
      and lower(trim(name))=lower('Невраховані витрати') order by created_at,id limit 1 for share;
    if not found then
      insert into public.life_categories(id,user_id,name,kind) values(gen_random_uuid(),owner_id,'Невраховані витрати','expense')
        returning id into expense_category;
    end if;
    insert into public.life_transactions(id,user_id,kind,account_id,category_id,amount_minor,occurred_on,note)
      values(request_id,owner_id,'expense',pocket_id,expense_category,balance-counted_minor,actual_day,'Звірка готівки');
  end if;
  return request_id;
end;
$$;
revoke all on function public.life_reconcile_cash_v1(uuid,uuid,bigint,bigint) from public,anon;
grant execute on function public.life_reconcile_cash_v1(uuid,uuid,bigint,bigint) to authenticated;
