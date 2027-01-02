-- New owner withdrawals only. Existing balances and source IDs are left intact.
set local lock_timeout = '4s';
alter table public.transactions
  add column payout_request_id uuid unique,
  add column profit_before numeric,
  add column profit_after numeric,
  add constraint crm_owner_payout_balances check (
    (payout_request_id is null and profit_before is null and profit_after is null)
    or (payout_request_id is not null and reference_type is not distinct from 'distribution'
      and from_type='cash_register' and from_id is not null and to_type='external'
      and amount>0 and profit_before is not null and profit_after is not null
      and profit_after>=0 and profit_before-profit_after=amount)
  );

create function public.guard_crm_owner_payout() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op='DELETE' then
    if old.reference_type='distribution' then
      raise exception 'Виплати та розподіли не можна видаляти з журналу';
    end if;
    return old;
  end if;
  if old.payout_request_id is not null or new.payout_request_id is not null then
    raise exception 'Проведену виплату не можна редагувати';
  end if;
  return new;
end $$;
revoke all on function public.guard_crm_owner_payout() from public,anon,authenticated,service_role;
create trigger crm_owner_payout_history before delete or update of
  amount, from_id, from_type, to_type, to_id, reference_type, reference_id, description, created_by,
  payment_method, created_at, from_balance_before, from_balance_after, payout_request_id, profit_before, profit_after
  on public.transactions for each row execute function public.guard_crm_owner_payout();

create function public.post_crm_owner_payout(
  p_actor uuid, p_request uuid, p_register uuid, p_amount integer, p_description text, p_self boolean
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  old_tx public.transactions%rowtype;
  r public.cash_registers%rowtype;
  fund jsonb;
  available numeric;
  tx uuid;
  recipient uuid := case when p_self then p_actor end;
  note text := btrim(coalesce(p_description,''));
begin
  if not exists(select 1 from public.profiles where id=p_actor and role='owner') then
    raise exception 'Виплата доступна лише власнику';
  end if;
  if p_request is null or p_register is null or coalesce(p_amount,0)<=0 or p_self is null then
    raise exception 'Некоректні реквізити виплати';
  end if;
  if note='' then note:='Вилучення чистого прибутку власником';
  elsif not starts_with(note,'Вилучення чистого прибутку') then
    note:='Вилучення чистого прибутку: '||note;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request::text,16));
  select * into old_tx from public.transactions where payout_request_id=p_request;
  if found then
    if old_tx.created_by is distinct from p_actor or old_tx.from_id is distinct from p_register
      or old_tx.amount is distinct from p_amount or old_tx.description is distinct from note
      or old_tx.life_payout_recipient is distinct from recipient then
      raise exception 'Запит виплати вже проведено з іншими даними. Перевірте журнал.';
    end if;
    return old_tx.id;
  end if;
  select * into strict r from public.cash_registers where id=p_register for update;
  if r.balance is null or r.balance<p_amount then raise exception 'Недостатньо коштів у касі'; end if;
  select value into fund from public.settings where key='finance_profit_fund' for update;
  if jsonb_typeof(fund)='number' then fund:=jsonb_build_object('amount',fund); end if;
  if jsonb_typeof(fund->'amount') is distinct from 'number' then
    raise exception 'Потрібна звірка фонду прибутку';
  end if;
  available:=(fund->>'amount')::numeric;
  if available<p_amount then raise exception 'Сума перевищує доступний прибуток'; end if;

  update public.cash_registers set balance=r.balance-p_amount,updated_at=now() where id=r.id;
  update public.settings set value=jsonb_set(fund,'{amount}',to_jsonb(available-p_amount))
    where key='finance_profit_fund';
  insert into public.transactions(amount,from_type,from_id,to_type,reference_type,payment_method,
      description,life_payout_recipient,created_by,from_balance_before,from_balance_after,
      payout_request_id,profit_before,profit_after)
    values(p_amount,'cash_register',r.id,'external','distribution',
      case when r.type='cashless' then 'cashless' else 'cash' end,
      note,recipient,p_actor,r.balance,r.balance-p_amount,p_request,available,available-p_amount)
    returning id into tx;
  return tx;
end $$;
revoke all on function public.post_crm_owner_payout(uuid,uuid,uuid,integer,text,boolean)
  from public,anon,authenticated;
grant execute on function public.post_crm_owner_payout(uuid,uuid,uuid,integer,text,boolean) to service_role;
