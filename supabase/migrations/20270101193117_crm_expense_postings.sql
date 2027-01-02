-- New postings only. Historical transactions are deliberately left untouched.
set local lock_timeout = '4s';

alter table public.transactions
  add column expense_request_id uuid unique,
  add column expense_reversal_of uuid unique references public.transactions(id) on delete restrict,
  add column expense_document_id uuid unique references public.expenses(id) on delete restrict,
  add constraint crm_expense_link check (
    (expense_document_id is null and expense_request_id is null and expense_reversal_of is null)
    or (expense_document_id is not null and reference_type is not distinct from 'expense'
        and reference_id is not distinct from expense_document_id and amount > 0
        and ((expense_request_id is not null and expense_reversal_of is null
              and from_type = 'cash_register' and to_type = 'external')
          or (expense_request_id is null and expense_reversal_of is not null
              and from_type = 'external' and to_type = 'cash_register')))
  );

-- An old client calling delete_transaction must also roll back its balance change.
create function public.guard_crm_expense_history() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.expense_document_id is not null
    or (tg_op='DELETE' and old.reference_type='expense')
    or (tg_op='UPDATE' and new.expense_document_id is not null) then
    raise exception 'Проведену витрату можна лише сторнувати';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke all on function public.guard_crm_expense_history() from public, anon, authenticated;
create trigger crm_expense_history before delete or update of
  amount, from_id, to_id, from_type, to_type, reference_type, reference_id, created_by,
  payment_method, description, created_at, from_balance_before, from_balance_after,
  to_balance_before, to_balance_after, expense_document_id, expense_request_id, expense_reversal_of
  on public.transactions for each row execute function public.guard_crm_expense_history();

-- A reversal must continue to point to the exact signed original.
create function public.guard_crm_expense_document() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.transactions where expense_document_id=old.id) then
    raise exception 'Проведений документ витрати не можна змінити';
  end if;
  return new;
end $$;
revoke all on function public.guard_crm_expense_document() from public, anon, authenticated, service_role;
create trigger crm_expense_document before update on public.expenses
  for each row execute function public.guard_crm_expense_document();

-- A single signed document and a positive, directed cash movement. Both are
-- inside the caller's transaction. Missing/malformed balances must not become 0.
create function public.write_crm_expense_entry(
  p_actor uuid, p_request uuid, p_register uuid, p_category uuid,
  p_amount integer, p_description text, p_reversal uuid
) returns uuid language plpgsql set search_path = '' as $$
declare
  r public.cash_registers%rowtype;
  fund jsonb;
  current_amount numeric;
  doc uuid;
  tx uuid;
  after_balance integer;
  reversal boolean := p_reversal is not null;
begin
  select * into strict r from public.cash_registers where id=p_register for update;
  if r.balance is null or r.balance < p_amount then
    raise exception 'Недостатньо коштів на рахунку або залишок невідомий';
  end if;
  after_balance := r.balance - p_amount;

  select value into fund from public.settings where key='finance_reinvest_fund' for update;
  if jsonb_typeof(fund)='number' then
    fund := jsonb_build_object('amount',fund);
  end if;
  if jsonb_typeof(fund->'amount') is distinct from 'number' then
    raise exception 'Потрібна звірка операційного фонду';
  end if;
  current_amount := (fund->>'amount')::numeric;

  insert into public.expenses(category_id,amount,paid_from_register_id,paid_from_safe_id,description,created_by)
    values(p_category,p_amount,r.id,null,nullif(p_description,''),p_actor) returning id into doc;
  update public.cash_registers set balance=after_balance, updated_at=now() where id=r.id;
  update public.settings set value=jsonb_set(fund,'{amount}',to_jsonb(current_amount-p_amount))
    where key='finance_reinvest_fund';

  insert into public.transactions(
    amount,from_type,from_id,to_type,to_id,reference_type,reference_id,created_by,
    payment_method,description,from_balance_before,from_balance_after,to_balance_before,to_balance_after,
    expense_request_id,expense_reversal_of,expense_document_id
  ) values (
    abs(p_amount),case when reversal then 'external' else 'cash_register' end,
    case when not reversal then r.id end,case when reversal then 'cash_register' else 'external' end,
    case when reversal then r.id end,'expense',doc,p_actor,
    case when r.type='cashless' then 'cashless' else 'cash' end,
    coalesce(nullif(p_description,''),'Операційна витрата'),
    case when not reversal then r.balance end,case when not reversal then after_balance end,
    case when reversal then r.balance end,case when reversal then after_balance end,
    p_request,p_reversal,doc
  ) returning id into tx;
  return tx;
end $$;
revoke all on function public.write_crm_expense_entry(uuid,uuid,uuid,uuid,integer,text,uuid)
  from public, anon, authenticated, service_role;

create function public.post_crm_expense(
  p_actor uuid, p_request uuid, p_register uuid, p_category uuid, p_amount integer, p_description text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  previous record;
  note text := btrim(coalesce(p_description,''));
begin
  if not exists(select 1 from public.profiles where id=p_actor and role in ('owner','manager')) then
    raise exception 'Недостатньо прав';
  end if;
  if p_request is null or p_register is null or p_category is null or coalesce(p_amount,0)<=0 then
    raise exception 'Некоректні реквізити витрати';
  end if;
  -- Serialize even if two retries specify different registers.
  perform pg_advisory_xact_lock(hashtextextended(p_request::text, 15));
  select t.id, t.created_by, t.from_id, t.amount, e.category_id, e.description into previous
    from public.transactions t join public.expenses e on e.id=t.expense_document_id
    where t.expense_request_id=p_request;
  if found then
    if previous.created_by is distinct from p_actor or previous.from_id is distinct from p_register
      or previous.amount is distinct from p_amount or previous.category_id is distinct from p_category
      or coalesce(previous.description,'')<>note then
      raise exception 'Запит уже проведено з іншими даними. Перевірте журнал.';
    end if;
    return previous.id;
  end if;
  return public.write_crm_expense_entry(p_actor,p_request,p_register,p_category,p_amount,note,null);
end $$;
revoke all on function public.post_crm_expense(uuid,uuid,uuid,uuid,integer,text) from public, anon, authenticated;
grant execute on function public.post_crm_expense(uuid,uuid,uuid,uuid,integer,text) to service_role;

create function public.reverse_crm_expense(p_actor uuid,p_transaction uuid,p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  original public.transactions%rowtype;
  category uuid;
  previous uuid;
begin
  if not exists(select 1 from public.profiles where id=p_actor and role in ('owner','manager')) then
    raise exception 'Недостатньо прав';
  end if;
  if length(btrim(coalesce(p_reason,''))) not between 3 and 500 then
    raise exception 'Вкажіть причину сторно від 3 до 500 символів';
  end if;
  select * into original from public.transactions
    where id=p_transaction and expense_request_id is not null for update;
  if not found then raise exception 'Немає підтвердженого зв’язку з витратою. Потрібна ручна звірка.'; end if;
  select id into previous from public.transactions where expense_reversal_of=p_transaction;
  if found then return previous; end if;
  select category_id into category from public.expenses
    where id=original.expense_document_id and amount=original.amount
      and paid_from_register_id=original.from_id for update;
  if not found then raise exception 'Витрата не збігається з журналом. Потрібна ручна звірка.'; end if;
  return public.write_crm_expense_entry(p_actor,null,original.from_id,category,-original.amount,
    'Сторно #'||left(p_transaction::text,8)||' · '||btrim(p_reason),p_transaction);
end $$;
revoke all on function public.reverse_crm_expense(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.reverse_crm_expense(uuid,uuid,text) to service_role;
