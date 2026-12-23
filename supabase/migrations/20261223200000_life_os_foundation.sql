-- Life OS Phase 1 foundation: 14 life_* tables, constraints, indexes,
-- updated_at triggers, RLS (user_id = auth.uid()) and grants.
-- Spec: docs/superpowers/specs/2026-12-23-life-os-design.md §6

create table if not exists public.life_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  timezone text not null default 'Europe/Kyiv',
  week_starts_on smallint not null default 1 check (week_starts_on between 1 and 7),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.life_accounts (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  type text not null check (type in ('cash','card','bank','savings')),
  opening_balance_minor bigint not null default 0,
  color text,
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.life_categories (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  kind text not null check (kind in ('income','expense')),
  color text,
  is_system boolean not null default false,
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index if not exists life_categories_one_system_per_kind
  on public.life_categories (user_id, kind) where is_system = true;

create table if not exists public.life_projects (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  color text,
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.life_tasks (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.life_projects(id),
  parent_task_id uuid references public.life_tasks(id),
  title text not null check (char_length(title) between 1 and 500),
  notes text,
  status text not null default 'todo' check (status in ('todo','done','cancelled')),
  priority smallint not null default 0 check (priority between 0 and 3),
  due_date date,
  remind_at timestamptz,
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  recurrence_rule jsonb,
  recurrence_series_id uuid,
  recurrence_anchor_date date,
  completed_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint life_tasks_no_self_parent check (parent_task_id is null or parent_task_id <> id),
  constraint life_tasks_time_block_check check (
    (scheduled_start is null) = (scheduled_end is null)
    and (scheduled_start is null or scheduled_end > scheduled_start)
  ),
  constraint life_tasks_recurrence_check check (
    (recurrence_rule is null and recurrence_anchor_date is null)
    or (
      recurrence_rule is not null
      and jsonb_typeof(recurrence_rule) = 'object'
      and due_date is not null
      and recurrence_anchor_date is not null
    )
  )
);

create table if not exists public.life_budgets (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references public.life_categories(id),
  month date not null check (date_trunc('month', month)::date = month),
  planned_minor bigint not null check (planned_minor >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category_id, month)
);

create table if not exists public.life_recurring (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('income','expense')),
  amount_minor bigint not null check (amount_minor > 0),
  account_id uuid not null references public.life_accounts(id),
  category_id uuid not null references public.life_categories(id),
  note text,
  freq text not null check (freq in ('weekly','monthly','yearly')),
  "interval" integer not null default 1 check ("interval" between 1 and 99),
  anchor_date date not null,
  next_occurrence date not null,
  end_date date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint life_recurring_end_date_check check (end_date is null or end_date >= anchor_date)
);

create table if not exists public.life_transactions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('income','expense','transfer')),
  amount_minor bigint not null check (amount_minor > 0),
  account_id uuid not null references public.life_accounts(id),
  to_account_id uuid references public.life_accounts(id),
  category_id uuid references public.life_categories(id),
  occurred_on date not null,
  note text,
  recurring_id uuid references public.life_recurring(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint life_transactions_shape_check check (
    (kind = 'transfer' and category_id is null and to_account_id is not null and to_account_id <> account_id)
    or (kind in ('income','expense') and to_account_id is null and category_id is not null)
  )
);

create table if not exists public.life_sinking_funds (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  target_minor bigint not null check (target_minor > 0),
  target_date date,
  color text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.life_fund_contributions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  fund_id uuid not null references public.life_sinking_funds(id),
  amount_minor bigint not null check (amount_minor <> 0),
  occurred_on date not null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.life_assets (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  type text not null check (type in ('property','investment','vehicle','other')),
  acquired_on date not null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.life_asset_valuations (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  asset_id uuid not null references public.life_assets(id),
  valued_on date not null,
  value_minor bigint not null check (value_minor >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.life_debts (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  direction text not null check (direction in ('owe','owed_to_me')),
  counterparty text not null check (char_length(counterparty) between 1 and 200),
  principal_minor bigint not null check (principal_minor > 0),
  interest_rate_bps integer check (interest_rate_bps between 0 and 100000),
  start_date date not null,
  due_date date,
  minimum_payment_minor bigint check (minimum_payment_minor > 0),
  payment_day smallint check (payment_day between 1 and 31),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint life_debts_due_after_start check (due_date is null or due_date >= start_date)
);

create table if not exists public.life_debt_payments (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  debt_id uuid not null references public.life_debts(id),
  amount_minor bigint not null check (amount_minor > 0),
  paid_on date not null,
  account_id uuid references public.life_accounts(id),
  transaction_id uuid references public.life_transactions(id),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Indexes -------------------------------------------------------------------
create index if not exists life_accounts_user_idx on public.life_accounts (user_id) where deleted_at is null;
create index if not exists life_categories_user_idx on public.life_categories (user_id) where deleted_at is null;
create index if not exists life_projects_user_idx on public.life_projects (user_id) where deleted_at is null;
create index if not exists life_tasks_user_due_idx on public.life_tasks (user_id, due_date) where deleted_at is null;
create index if not exists life_tasks_user_parent_idx on public.life_tasks (user_id, parent_task_id) where deleted_at is null;
create index if not exists life_tasks_user_project_idx on public.life_tasks (user_id, project_id) where deleted_at is null;
create index if not exists life_tasks_series_idx on public.life_tasks (user_id, recurrence_series_id) where deleted_at is null and recurrence_series_id is not null;
create index if not exists life_transactions_user_date_idx on public.life_transactions (user_id, occurred_on desc) where deleted_at is null;
create index if not exists life_transactions_user_account_idx on public.life_transactions (user_id, account_id) where deleted_at is null;
create index if not exists life_transactions_user_category_idx on public.life_transactions (user_id, category_id) where deleted_at is null;
create index if not exists life_transactions_user_recurring_idx on public.life_transactions (user_id, recurring_id) where deleted_at is null;
create index if not exists life_recurring_user_due_idx on public.life_recurring (user_id, active, next_occurrence) where deleted_at is null;
create index if not exists life_sinking_funds_user_idx on public.life_sinking_funds (user_id) where deleted_at is null;
create index if not exists life_fund_contributions_user_fund_idx on public.life_fund_contributions (user_id, fund_id) where deleted_at is null;
create index if not exists life_assets_user_idx on public.life_assets (user_id) where deleted_at is null;
create index if not exists life_asset_valuations_user_asset_idx on public.life_asset_valuations (user_id, asset_id, valued_on desc, created_at desc) where deleted_at is null;
create index if not exists life_debts_user_direction_idx on public.life_debts (user_id, direction) where deleted_at is null;
create index if not exists life_debt_payments_user_debt_idx on public.life_debt_payments (user_id, debt_id, paid_on) where deleted_at is null;
create index if not exists life_debt_payments_transaction_idx on public.life_debt_payments (transaction_id);

-- updated_at triggers (reuse public.trigger_set_updated_at from initial schema)
do $$
declare
  t text;
begin
  foreach t in array array[
    'life_settings','life_accounts','life_categories','life_projects','life_tasks',
    'life_budgets','life_recurring','life_transactions','life_sinking_funds',
    'life_fund_contributions','life_assets','life_asset_valuations','life_debts','life_debt_payments'
  ] loop
    execute format('drop trigger if exists set_updated_at_%1$s on public.%1$I', t);
    execute format('create trigger set_updated_at_%1$s before update on public.%1$I for each row execute function public.trigger_set_updated_at()', t);
  end loop;
end;
$$;

-- RLS: authenticated user sees/writes only own rows; anon has no access
do $$
declare
  t text;
begin
  foreach t in array array[
    'life_settings','life_accounts','life_categories','life_projects','life_tasks',
    'life_budgets','life_recurring','life_transactions','life_sinking_funds',
    'life_fund_contributions','life_assets','life_asset_valuations','life_debts','life_debt_payments'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('revoke all on table public.%I from public', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);

    execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = auth.uid())', t || '_select_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = auth.uid())', t || '_insert_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_update_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete_own', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = auth.uid())', t || '_delete_own', t);
  end loop;
end;
$$;
