-- One liability, many revisions. No new balances, cash flows or synthetic payments.
create table public.life_debt_terms (
  debt_id uuid not null references public.life_debts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null check (revision > 0),
  previous_revision integer,
  recorded_at timestamptz not null default clock_timestamp(),
  partial_start boolean not null default false,
  interest_rate_bps integer,
  minimum_payment_minor bigint,
  payment_day smallint,
  due_date date,
  primary key (debt_id, revision),
  foreign key (debt_id, previous_revision) references public.life_debt_terms(debt_id, revision),
  check ((revision = 1 and previous_revision is null) or
    (revision > 1 and previous_revision is not null and previous_revision = revision - 1)),
  check (not partial_start or revision = 1)
);
create index life_debt_terms_owner_idx on public.life_debt_terms(user_id, debt_id, revision desc);
alter table public.life_debt_terms enable row level security;
revoke all on public.life_debt_terms from public, anon, authenticated;
grant select on public.life_debt_terms to authenticated;
create policy life_debt_terms_read on public.life_debt_terms for select to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.life_debts d
    where d.id = debt_id and d.user_id = (select auth.uid()) and d.deleted_at is null
  ));

create function public.life_capture_debt_terms() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  prior integer;
begin
  if tg_op = 'UPDATE' then
    if (old.interest_rate_bps, old.minimum_payment_minor, old.payment_day, old.due_date)
      is not distinct from (new.interest_rate_bps, new.minimum_payment_minor, new.payment_day, new.due_date)
      then return null; end if;
    -- The parent row is already locked by the UPDATE.
    select max(revision) into prior from public.life_debt_terms
      where debt_id = new.id and user_id = new.user_id;
  end if;
  insert into public.life_debt_terms
    (debt_id, user_id, revision, previous_revision, interest_rate_bps, minimum_payment_minor, payment_day, due_date)
    values (new.id, new.user_id, coalesce(prior, 0) + 1, prior, new.interest_rate_bps,
      new.minimum_payment_minor, new.payment_day, new.due_date);
  return null;
end;
$$;
revoke all on function public.life_capture_debt_terms() from public, anon, authenticated;
create trigger life_capture_debt_terms after insert or update of
  interest_rate_bps, minimum_payment_minor, payment_day, due_date on public.life_debts
  for each row execute function public.life_capture_debt_terms();

-- The earliest known terms are those observed at migration time, never retroactive.
insert into public.life_debt_terms
  (debt_id, user_id, revision, partial_start, interest_rate_bps, minimum_payment_minor, payment_day, due_date)
  select id, user_id, 1, true, interest_rate_bps, minimum_payment_minor, payment_day, due_date
  from public.life_debts where deleted_at is null
  on conflict (debt_id, revision) do nothing;
