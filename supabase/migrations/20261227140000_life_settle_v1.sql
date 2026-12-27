-- One row denotes the full cash movement. Null interest distinguishes legacy entries.
alter table public.life_debt_payments
  add column interest_minor bigint,
  add column fee_minor bigint not null default 0,
  add column carry_minor bigint not null default 0,
  add column manual_interest_minor bigint,
  add column principal_minor bigint generated always as
    (amount_minor - coalesce(interest_minor,0) - fee_minor) stored,
  add constraint life_payment_breakdown check (
    coalesce(interest_minor,0)>=0 and fee_minor>=0 and carry_minor>=0
    and (manual_interest_minor is null or manual_interest_minor>=0)
    and fee_minor<amount_minor and coalesce(interest_minor,0)<=amount_minor-fee_minor);

create or replace function public.life_settle_v1(op text, debt_key uuid, payload jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  d public.life_debts;
  p public.life_debt_payments;
  last_row public.life_debt_payments;
  pid uuid := (payload->>'id')::uuid;
  aid uuid := (payload->>'account_id')::uuid;
  tid uuid;
  cat uuid;
  flow text;
  total bigint := (payload->>'amount_minor')::bigint;
  fee bigint := coalesce((payload->>'fee_minor')::bigint,0);
  manual bigint := (payload->>'manual_interest_minor')::bigint;
  payment_date date := (payload->>'paid_on')::date;
  due_interest bigint;
  applied bigint;
  remaining bigint;
  tz text;
begin
  if owner_id is null or op is null or op not in ('create','edit','undo','remove_debt') then raise exception 'INVALID_REQUEST'; end if;
  select * into d from public.life_debts where id=debt_key and user_id=owner_id and deleted_at is null for update;
  if not found then raise exception 'DEBT_MISSING'; end if;

  if op='remove_debt' then
    if exists(select 1 from public.life_debt_payments where user_id=owner_id and debt_id=d.id and deleted_at is null)
      then raise exception 'HAS_PAYMENTS'; end if;
    update public.life_debts set deleted_at=now() where id=d.id and user_id=owner_id;
    return '{}'::jsonb;
  end if;
  select * into p from public.life_debt_payments where id=pid and user_id=owner_id for update;
  if op='create' and found then
    if p.debt_id=d.id and p.deleted_at is null and p.amount_minor=total and p.account_id=aid
      and p.paid_on=payment_date and p.fee_minor=fee and p.manual_interest_minor is not distinct from manual
      and p.note is not distinct from (payload->>'note')
    then return jsonb_build_object('payment',to_jsonb(p),'created',false); end if;
    raise exception 'PAYMENT_CONFLICT';
  end if;
  if op in ('undo','edit') then
    if p.id is null or p.debt_id<>d.id or p.deleted_at is not null then raise exception 'PAYMENT_MISSING'; end if;
    select * into last_row from public.life_debt_payments where debt_id=d.id and user_id=owner_id and deleted_at is null
      order by paid_on desc, created_at desc, id desc limit 1;
    if last_row.id<>pid then raise exception 'LATEST_ONLY'; end if;
    if op='undo' then
      update public.life_debt_payments set deleted_at=now() where id=pid and user_id=owner_id;
      update public.life_transactions set deleted_at=now() where id=p.transaction_id and user_id=owner_id and deleted_at is null;
      return '{}'::jsonb;
    end if;
  end if;

  select timezone into tz from public.life_settings where user_id=owner_id;
  select * into last_row from public.life_debt_payments
    where debt_id=d.id and user_id=owner_id and deleted_at is null and id<>pid
    order by paid_on desc,created_at desc,id desc limit 1;
  if payment_date is null or payment_date<greatest(d.start_date,last_row.paid_on)
    or payment_date>(now() at time zone coalesce(tz,'Europe/Kyiv'))::date then raise exception 'INVALID_DAY'; end if;
  if total is null or total<=0 or total>9007199254740991 or fee<0 or fee>=total or manual<0 or manual>9007199254740991
    then raise exception 'INVALID_SPLIT'; end if;
  select d.principal_minor-coalesce(sum(principal_minor),0) into remaining
    from public.life_debt_payments where debt_id=d.id and user_id=owner_id and deleted_at is null and id<>pid;
  due_interest := coalesce(manual,coalesce(last_row.carry_minor,0)+
    round(remaining::numeric*coalesce(d.interest_rate_bps,0)*(payment_date-greatest(d.start_date,last_row.paid_on))/3650000)::bigint);
  if ((payload ? 'quoted_interest_minor') and (payload->>'quoted_interest_minor')::bigint is distinct from due_interest)
    or ((payload ? 'quoted_balance_minor') and (payload->>'quoted_balance_minor')::bigint is distinct from remaining)
    then raise exception 'QUOTE_CHANGED'; end if;
  applied := least(total-fee,due_interest);
  if remaining<=0 or total-fee-applied>remaining then raise exception 'OVERPAYMENT'; end if;
  perform 1 from public.life_accounts where id=aid and user_id=owner_id and deleted_at is null and archived_at is null for update;
  if not found then raise exception 'ACCOUNT_MISSING'; end if;
  flow := case when d.direction='owe' then 'expense' else 'income' end;
  select id into cat from public.life_categories where user_id=owner_id and kind=flow and is_system
    and deleted_at is null and archived_at is null order by created_at limit 1;
  if cat is null then raise exception 'CATEGORY_MISSING'; end if;
  tid := coalesce(p.transaction_id, (payload->>'transaction_id')::uuid, gen_random_uuid());
  if p.transaction_id is null then
    insert into public.life_transactions(id,user_id,kind,amount_minor,account_id,category_id,occurred_on,note)
      values(tid,owner_id,flow,total,aid,cat,payment_date,'Борг · '||d.counterparty);
  end if;
  if op='create' then
    insert into public.life_debt_payments(id,user_id,debt_id,amount_minor,paid_on,account_id,transaction_id,note,
      interest_minor,fee_minor,carry_minor,manual_interest_minor,created_at)
    values(pid,owner_id,d.id,total,payment_date,aid,tid,payload->>'note',applied,fee,due_interest-applied,manual,
      greatest(clock_timestamp(), last_row.created_at + interval '1 microsecond')) returning * into p;
  else
    update public.life_debt_payments set amount_minor=total,paid_on=payment_date,account_id=aid,transaction_id=tid,
      note=payload->>'note',interest_minor=applied,fee_minor=fee,carry_minor=due_interest-applied,manual_interest_minor=manual
      where id=pid and user_id=owner_id returning * into p;
    update public.life_transactions set amount_minor=total,account_id=aid,occurred_on=payment_date,category_id=cat,kind=flow
      where id=tid and user_id=owner_id and deleted_at is null;
    if not found then raise exception 'PAYMENT_CONFLICT'; end if;
  end if;
  return jsonb_build_object('payment',to_jsonb(p),'created',op='create');
end;
$$;
revoke execute on function public.life_settle_v1(text,uuid,jsonb) from public, anon;
grant execute on function public.life_settle_v1(text,uuid,jsonb) to authenticated;

-- A linked movement can only change together with its payment.
create function public.life_verify_payment_tx() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if exists(select 1 from public.life_debt_payments p where p.transaction_id=old.id and p.deleted_at is null
    and (new.deleted_at is not null or new.amount_minor<>p.amount_minor or new.account_id<>p.account_id
      or new.occurred_on<>p.paid_on or new.kind<>old.kind or new.category_id is distinct from old.category_id
      or new.note is distinct from old.note)) then raise exception 'LINKED_PAYMENT'; end if;
  return new;
end;
$$;
create trigger life_guard_payment_tx before update on public.life_transactions
  for each row execute function public.life_verify_payment_tx();
