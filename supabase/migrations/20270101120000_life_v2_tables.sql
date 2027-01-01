-- Life OS V2 Reset (Phase F0): normalized tables replacing life_plans.body monolith,
-- extended life_tasks columns for smart collections ("Між клієнтами"), RLS with (select auth.uid()),
-- partial indexes, updated_at triggers, and idempotent non-destructive backfill from life_plans.body.
-- Backward-compatible: life_plans remains intact for legacy APK 1.9.3 during transition.

-- 1. Extend life_tasks for smart collections & unified day engine -----------------
alter table public.life_tasks
  add column if not exists estimated_minutes integer,
  add column if not exists interruptible boolean not null default false,
  add column if not exists area text,
  add column if not exists energy_level smallint,
  add column if not exists waiting_on text,
  add column if not exists depends_on_task_id uuid references public.life_tasks(id) on delete set null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'life_tasks_estimated_minutes_check') then
    alter table public.life_tasks
      add constraint life_tasks_estimated_minutes_check
      check (estimated_minutes is null or estimated_minutes between 1 and 1440);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'life_tasks_area_check') then
    alter table public.life_tasks
      add constraint life_tasks_area_check
      check (area is null or area in ('personal','money','finance','shop','health','kitchen','car','home','people','growth'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'life_tasks_energy_level_check') then
    alter table public.life_tasks
      add constraint life_tasks_energy_level_check
      check (energy_level is null or energy_level between 1 and 3);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'life_tasks_waiting_on_check') then
    alter table public.life_tasks
      add constraint life_tasks_waiting_on_check
      check (waiting_on is null or char_length(waiting_on) <= 200);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'life_tasks_no_self_dependency') then
    alter table public.life_tasks
      add constraint life_tasks_no_self_dependency
      check (depends_on_task_id is null or depends_on_task_id <> id);
  end if;
end $$;

create index if not exists life_tasks_user_area_idx
  on public.life_tasks (user_id, area) where deleted_at is null;
create index if not exists life_tasks_user_quick_idx
  on public.life_tasks (user_id, estimated_minutes)
  where deleted_at is null and status = 'todo' and interruptible = true;
create index if not exists life_tasks_depends_on_idx
  on public.life_tasks (user_id, depends_on_task_id)
  where deleted_at is null and depends_on_task_id is not null;

-- 2. Dreams & Goals (Q&A 92.1–92.2, 28.5) ----------------------------------------
create table if not exists public.life_aims (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('dream','goal')),
  parent_id uuid references public.life_aims(id) on delete set null,
  title text not null check (char_length(title) between 1 and 150),
  description text not null default '' check (char_length(description) <= 2000),
  motivation text not null default '' check (char_length(motivation) <= 2000),
  area text not null default 'personal' check (area in ('personal','money','finance','shop','health','kitchen','car','home','people','growth')),
  horizon_years smallint check (horizon_years is null or horizon_years in (1, 3, 5, 10)),
  cover_preset text not null default 'cobalt-depth' check (char_length(cover_preset) between 1 and 40),
  cover_url text check (cover_url is null or char_length(cover_url) <= 800),
  target_date date,
  target_value numeric(16, 2) check (target_value is null or target_value >= 0),
  current_value numeric(16, 2) not null default 0 check (current_value >= 0),
  unit text not null default '' check (char_length(unit) <= 24),
  estimated_cost_minor bigint check (estimated_cost_minor is null or estimated_cost_minor >= 0),
  sinking_fund_id uuid references public.life_sinking_funds(id) on delete set null,
  sort_order integer not null default 0,
  done_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint life_aims_no_self_parent check (parent_id is null or parent_id <> id),
  constraint life_aims_dream_no_parent check (kind <> 'dream' or parent_id is null)
);

create index if not exists life_aims_user_kind_idx
  on public.life_aims (user_id, kind, sort_order) where deleted_at is null;
create index if not exists life_aims_user_parent_idx
  on public.life_aims (user_id, parent_id) where deleted_at is null and parent_id is not null;
create index if not exists life_aims_user_area_idx
  on public.life_aims (user_id, area) where deleted_at is null;

-- Many-to-many links: one project can contribute to multiple goals (Q&A 28.5.4)
create table if not exists public.life_aim_projects (
  user_id uuid not null references auth.users(id) on delete cascade,
  aim_id uuid not null references public.life_aims(id) on delete cascade,
  project_id uuid not null references public.life_projects(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, aim_id, project_id)
);

create index if not exists life_aim_projects_project_idx
  on public.life_aim_projects (user_id, project_id);

-- 3. Project Events / Decisions / Time / Obstacles -------------------------------
create table if not exists public.life_project_events (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.life_projects(id) on delete cascade,
  kind text not null check (kind in ('work','decision','material','link','dependency','blocker','next','pause','resume','finish','note')),
  occurred_on date not null,
  body text not null check (char_length(body) between 1 and 2000),
  minutes integer check (minutes is null or minutes between 1 and 1440),
  link_url text check (link_url is null or char_length(link_url) <= 800),
  dependency_project_id uuid references public.life_projects(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists life_project_events_user_project_idx
  on public.life_project_events (user_id, project_id, occurred_on desc) where deleted_at is null;

-- 4. Smart Task Collections (Q&A 28.6) -------------------------------------------
create table if not exists public.life_task_collections (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  icon text not null default 'filter' check (char_length(icon) between 1 and 32),
  filters jsonb not null default '{}'::jsonb check (jsonb_typeof(filters) = 'object'),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists life_task_collections_user_idx
  on public.life_task_collections (user_id, sort_order) where deleted_at is null;

-- 5. Habits Constructor (Q&A 8.6–8.7, 28.3.2) ------------------------------------
create table if not exists public.life_habits (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 150),
  area text not null default 'personal' check (area in ('personal','money','finance','shop','health','kitchen','car','home','people','growth')),
  kind text not null default 'boolean' check (kind in ('boolean','count','duration','limit')),
  target_value numeric(12, 2) check (target_value is null or target_value >= 0),
  unit text not null default '' check (char_length(unit) <= 24),
  cost_per_unit_minor bigint check (cost_per_unit_minor is null or cost_per_unit_minor >= 0),
  color text,
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists life_habits_user_area_idx
  on public.life_habits (user_id, area, sort_order) where deleted_at is null;

create table if not exists public.life_habit_logs (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid not null references public.life_habits(id) on delete cascade,
  logged_on date not null,
  value numeric(12, 2) not null default 1 check (value >= 0),
  note text check (note is null or char_length(note) <= 400),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, habit_id, logged_on)
);

create index if not exists life_habit_logs_user_date_idx
  on public.life_habit_logs (user_id, logged_on desc);
create index if not exists life_habit_logs_habit_idx
  on public.life_habit_logs (user_id, habit_id, logged_on desc);

-- 6. Nine Life Areas: Entities (People, Cars, Homes, Custom Recipes) & Events ----
create table if not exists public.life_area_entities (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  area text not null check (area in ('personal','money','finance','shop','health','kitchen','car','home','people','growth')),
  kind text not null check (kind in ('person','vehicle','household','recipe','skill')),
  title text not null check (char_length(title) between 1 and 150),
  notes text not null default '' check (char_length(notes) <= 2000),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists life_area_entities_user_area_idx
  on public.life_area_entities (user_id, area, kind) where deleted_at is null;

create table if not exists public.life_area_events (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  area text not null check (area in ('personal','money','finance','shop','health','kitchen','car','home','people','growth')),
  kind text not null check (char_length(kind) between 1 and 32),
  entity_id uuid references public.life_area_entities(id) on delete set null,
  project_id uuid references public.life_projects(id) on delete set null,
  aim_id uuid references public.life_aims(id) on delete set null,
  task_id uuid references public.life_tasks(id) on delete set null,
  transaction_id uuid references public.life_transactions(id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 4000),
  occurred_on date not null,
  due_date date,
  completed_at timestamptz,
  metric_value numeric(14, 3),
  estimate_minor bigint check (estimate_minor is null or estimate_minor >= 0),
  reserve_in_budget boolean not null default false,
  facts jsonb not null default '{}'::jsonb check (jsonb_typeof(facts) = 'object'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists life_area_events_user_area_idx
  on public.life_area_events (user_id, area, occurred_on desc) where deleted_at is null;
create index if not exists life_area_events_user_due_idx
  on public.life_area_events (user_id, due_date) where deleted_at is null and due_date is not null and completed_at is null;
create index if not exists life_area_events_entity_idx
  on public.life_area_events (user_id, entity_id, occurred_on desc) where deleted_at is null and entity_id is not null;
create index if not exists life_area_events_project_idx
  on public.life_area_events (user_id, project_id) where deleted_at is null and project_id is not null;

-- 7. Health Measurements (Mi Fitness -> Health Connect -> Supabase) & Meals ------
create table if not exists public.life_measurements (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  source text not null default 'manual' check (source in ('manual','health_connect')),
  weight_grams integer check (weight_grams is null or weight_grams between 10000 and 500000),
  steps integer check (steps is null or steps between 0 and 500000),
  sleep_minutes integer check (sleep_minutes is null or sleep_minutes between 1 and 1440),
  energy smallint check (energy is null or energy between 1 and 5),
  training_minutes integer check (training_minutes is null or training_minutes between 0 and 1440),
  note text not null default '' check (char_length(note) <= 400),
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, day, source)
);

create index if not exists life_measurements_user_day_idx
  on public.life_measurements (user_id, day desc);

create table if not exists public.life_meals (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  recipe_key text check (recipe_key is null or char_length(recipe_key) <= 100),
  title text not null check (char_length(title) between 1 and 160),
  tenths integer not null default 10 check (tenths between 1 and 1000),
  kcal integer check (kcal is null or kcal between 0 and 50000),
  protein_g integer check (protein_g is null or protein_g between 0 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists life_meals_user_day_idx
  on public.life_meals (user_id, day desc) where deleted_at is null;

-- 8. Personal Day Rules (AUTO-01) & Profile "Я" (Q&A 28.4) -----------------------
create table if not exists public.life_day_rules (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  enabled boolean not null default true,
  priority integer not null default 0,
  conditions jsonb not null default '{}'::jsonb check (jsonb_typeof(conditions) = 'object'),
  action jsonb not null default '{}'::jsonb check (jsonb_typeof(action) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists life_day_rules_user_priority_idx
  on public.life_day_rules (user_id, priority asc) where deleted_at is null;

create table if not exists public.life_profile (
  user_id uuid primary key references auth.users(id) on delete cascade,
  portrait jsonb not null default '{}'::jsonb check (jsonb_typeof(portrait) = 'object'),
  visions jsonb not null default '[]'::jsonb check (jsonb_typeof(visions) = 'array'),
  observations jsonb not null default '[]'::jsonb check (jsonb_typeof(observations) = 'array'),
  principles jsonb not null default '[]'::jsonb check (jsonb_typeof(principles) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 9. updated_at triggers + strict RLS on all new V2 tables -----------------------
do $$
declare
  t text;
  with_updated text[] := array[
    'life_aims','life_project_events','life_task_collections','life_habits',
    'life_habit_logs','life_area_entities','life_area_events','life_measurements',
    'life_meals','life_day_rules','life_profile'
  ];
  all_v2 text[] := array[
    'life_aims','life_aim_projects','life_project_events','life_task_collections',
    'life_habits','life_habit_logs','life_area_entities','life_area_events',
    'life_measurements','life_meals','life_day_rules','life_profile'
  ];
begin
  foreach t in array with_updated loop
    execute format('drop trigger if exists set_updated_at_%1$s on public.%1$I', t);
    execute format('create trigger set_updated_at_%1$s before update on public.%1$I for each row execute function public.trigger_set_updated_at()', t);
  end loop;

  foreach t in array all_v2 loop
    execute format('alter table public.%1$I enable row level security', t);
    execute format('revoke all on public.%1$I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%1$I to authenticated', t);
    execute format('drop policy if exists %1$I on public.%2$I', t || '_owner_all', t);
    execute format(
      'create policy %1$I on public.%2$I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t || '_owner_all', t
    );
  end loop;
end $$;

-- 10. Non-destructive idempotent backfill from life_plans.body -------------------
do $$
declare
  p record;
  elem jsonb;
  day_val text;
  proj_id text;
  aim_uuid uuid;
  parent_uuid uuid;
begin
  if to_regclass('public.life_plans') is null then
    return;
  end if;

  for p in select user_id, body from public.life_plans loop
    -- Backfill dreams first, then goals (respecting parent_id FK)
    if jsonb_typeof(p.body->'items') = 'array' then
      for elem in select value from jsonb_array_elements(p.body->'items') where value->>'kind' = 'dream' loop
        insert into public.life_aims (
          id, user_id, kind, parent_id, title, description, area, target_date,
          target_value, current_value, unit, done_at, archived_at
        ) values (
          (elem->>'id')::uuid,
          p.user_id,
          'dream',
          null,
          left(coalesce(nullif(trim(elem->>'title'), ''), 'Мрія'), 150),
          left(coalesce(elem->>'description', ''), 2000),
          coalesce(
            nullif(elem->>'area', ''),
            case
              when coalesce(elem->>'title','') ~* '(борг|кредит|uah|грн|дохід|капітал|бюджет|фінанс|грош|30k|50k)' then 'finance'
              when coalesce(elem->>'title','') ~* '(honda|accord|авто|машин|сто|гараж)' then 'car'
              when coalesce(elem->>'title','') ~* '(мас[уа]|тонус|спорт|трен|сон|здоров|ваг)' then 'health'
              when coalesce(elem->>'title','') ~* '(мобімаркет|магазин|товар|вітрин)' then 'shop'
              else 'personal'
            end
          ),
          nullif(elem->>'date', '')::date,
          case when coalesce((elem->>'target')::numeric, 0) > 0 then (elem->>'target')::numeric else null end,
          greatest(0, coalesce((elem->>'current')::numeric, 0)),
          left(coalesce(elem->>'unit', ''), 24),
          case when coalesce((elem->>'done')::boolean, false) then now() else null end,
          case when coalesce((elem->>'archived')::boolean, false) then now() else null end
        ) on conflict (id) do nothing;
      end loop;

      for elem in select value from jsonb_array_elements(p.body->'items') where value->>'kind' = 'goal' loop
        aim_uuid := (elem->>'id')::uuid;
        parent_uuid := nullif(elem->>'parent', '')::uuid;
        if parent_uuid is not null and not exists (select 1 from public.life_aims where id = parent_uuid and user_id = p.user_id) then
          parent_uuid := null;
        end if;
        insert into public.life_aims (
          id, user_id, kind, parent_id, title, description, area, target_date,
          target_value, current_value, unit, done_at, archived_at
        ) values (
          aim_uuid,
          p.user_id,
          'goal',
          parent_uuid,
          left(coalesce(nullif(trim(elem->>'title'), ''), 'Ціль'), 150),
          left(coalesce(elem->>'description', ''), 2000),
          coalesce(
            nullif(elem->>'area', ''),
            case
              when coalesce(elem->>'title','') ~* '(борг|кредит|uah|грн|дохід|капітал|бюджет|фінанс|грош|30k|50k)' then 'finance'
              when coalesce(elem->>'title','') ~* '(honda|accord|авто|машин|сто|гараж)' then 'car'
              when coalesce(elem->>'title','') ~* '(мас[уа]|тонус|спорт|трен|сон|здоров|ваг)' then 'health'
              when coalesce(elem->>'title','') ~* '(мобімаркет|магазин|товар|вітрин)' then 'shop'
              else 'personal'
            end
          ),
          nullif(elem->>'date', '')::date,
          case when coalesce((elem->>'target')::numeric, 0) > 0 then (elem->>'target')::numeric else null end,
          greatest(0, coalesce((elem->>'current')::numeric, 0)),
          left(coalesce(elem->>'unit', ''), 24),
          case when coalesce((elem->>'done')::boolean, false) then now() else null end,
          case when coalesce((elem->>'archived')::boolean, false) then now() else null end
        ) on conflict (id) do nothing;

        if jsonb_typeof(elem->'projects') = 'array' then
          for proj_id in select jsonb_array_elements_text(elem->'projects') loop
            if exists (select 1 from public.life_projects where id = proj_id::uuid and user_id = p.user_id) then
              insert into public.life_aim_projects (user_id, aim_id, project_id)
              values (p.user_id, aim_uuid, proj_id::uuid)
              on conflict do nothing;
            end if;
          end loop;
        end if;
      end loop;
    end if;

    -- Backfill habits + habit logs
    if jsonb_typeof(p.body->'habits') = 'array' then
      for elem in select value from jsonb_array_elements(p.body->'habits') loop
        insert into public.life_habits (id, user_id, title, area, kind)
        values (
          (elem->>'id')::uuid,
          p.user_id,
          left(coalesce(nullif(trim(elem->>'title'), ''), 'Звичка'), 150),
          coalesce(nullif(elem->>'area', ''), 'personal'),
          'boolean'
        ) on conflict (id) do nothing;

        if jsonb_typeof(elem->'days') = 'array' then
          for day_val in select jsonb_array_elements_text(elem->'days') loop
            insert into public.life_habit_logs (id, user_id, habit_id, logged_on, value)
            values (gen_random_uuid(), p.user_id, (elem->>'id')::uuid, day_val::date, 1)
            on conflict (user_id, habit_id, logged_on) do nothing;
          end loop;
        end if;
      end loop;
    end if;

    -- Backfill smart collections
    if jsonb_typeof(p.body->'collections') = 'array' then
      for elem in select value from jsonb_array_elements(p.body->'collections') loop
        insert into public.life_task_collections (id, user_id, name, filters)
        values (
          (elem->>'id')::uuid,
          p.user_id,
          left(coalesce(nullif(trim(elem->>'name'), ''), 'Добірка'), 60),
          elem - 'id' - 'name'
        ) on conflict (id) do nothing;
      end loop;
    end if;

    -- Backfill measurements
    if jsonb_typeof(p.body->'measurements') = 'array' then
      for elem in select value from jsonb_array_elements(p.body->'measurements') loop
        insert into public.life_measurements (
          id, user_id, day, source, weight_grams, steps, sleep_minutes, energy, training_minutes, note
        ) values (
          gen_random_uuid(),
          p.user_id,
          (elem->>'day')::date,
          'manual',
          case when (elem->>'grams')::integer between 10000 and 500000 then (elem->>'grams')::integer else null end,
          (elem->>'steps')::integer,
          (elem->>'sleep')::integer,
          (elem->>'energy')::smallint,
          (elem->>'training')::integer,
          left(coalesce(elem->>'note', ''), 400)
        ) on conflict (user_id, day, source) do nothing;
      end loop;
    end if;

    -- Backfill visions into life_profile
    if jsonb_typeof(p.body->'visions') = 'array' and jsonb_array_length(p.body->'visions') > 0 then
      insert into public.life_profile (user_id, visions)
      values (p.user_id, p.body->'visions')
      on conflict (user_id) do nothing;
    end if;
  end loop;
end $$;
