-- Life OS V2 · 6-Tier Hierarchy, 3 Complexity Levels, Monolith Session Logging,
-- Elastic Habits & Templates Between Clients.
-- Strictly additive & idempotent — 100% backward-compatible with legacy APK 1.9.3.

-- 1. Extend public.life_tasks --------------------------------------------------
alter table public.life_tasks
  add column if not exists complexity_tier smallint not null default 2,
  add column if not exists logged_minutes integer not null default 0,
  add column if not exists aim_id uuid references public.life_aims(id) on delete set null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'life_tasks_complexity_tier_check') then
    alter table public.life_tasks
      add constraint life_tasks_complexity_tier_check
      check (complexity_tier between 1 and 3);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'life_tasks_logged_minutes_check') then
    alter table public.life_tasks
      add constraint life_tasks_logged_minutes_check
      check (logged_minutes between 0 and 10080);
  end if;
end $$;

create index if not exists life_tasks_user_aim_idx
  on public.life_tasks (user_id, aim_id)
  where deleted_at is null and aim_id is not null;

-- Idempotent backfill of task complexity_tier from existing duration/interruptible flags
update public.life_tasks
set complexity_tier = 1
where complexity_tier = 2
  and (interruptible = true or (estimated_minutes is not null and estimated_minutes <= 20));

update public.life_tasks
set complexity_tier = 3
where complexity_tier = 2
  and estimated_minutes is not null
  and estimated_minutes >= 120;

-- 2. Extend public.life_projects -----------------------------------------------
alter table public.life_projects
  add column if not exists complexity_tier smallint not null default 2,
  add column if not exists area text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'life_projects_complexity_tier_check') then
    alter table public.life_projects
      add constraint life_projects_complexity_tier_check
      check (complexity_tier between 1 and 3);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'life_projects_area_check') then
    alter table public.life_projects
      add constraint life_projects_area_check
      check (area is null or area in ('personal','money','finance','shop','health','kitchen','car','home','people','growth'));
  end if;
end $$;

-- 3. Extend public.life_aims ---------------------------------------------------
alter table public.life_aims
  add column if not exists complexity_tier smallint not null default 2,
  add column if not exists sprint_weeks smallint,
  add column if not exists obstacle text not null default '',
  add column if not exists if_then_plan text not null default '';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'life_aims_complexity_tier_check') then
    alter table public.life_aims
      add constraint life_aims_complexity_tier_check
      check (complexity_tier between 1 and 3);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'life_aims_sprint_weeks_check') then
    alter table public.life_aims
      add constraint life_aims_sprint_weeks_check
      check (sprint_weeks is null or sprint_weeks in (4, 12, 52));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'life_aims_obstacle_check') then
    alter table public.life_aims
      add constraint life_aims_obstacle_check
      check (char_length(obstacle) <= 600);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'life_aims_if_then_plan_check') then
    alter table public.life_aims
      add constraint life_aims_if_then_plan_check
      check (char_length(if_then_plan) <= 600);
  end if;
end $$;

-- 4. Extend public.life_habits & public.life_habit_logs (Elastic Habits) -------
alter table public.life_habits
  add column if not exists complexity_tier smallint not null default 1,
  add column if not exists weekly_target smallint not null default 7,
  add column if not exists mini_label text not null default '',
  add column if not exists plus_label text not null default '',
  add column if not exists elite_label text not null default '',
  add column if not exists mini_value numeric(12, 2),
  add column if not exists plus_value numeric(12, 2),
  add column if not exists elite_value numeric(12, 2),
  add column if not exists steps jsonb not null default '[]'::jsonb,
  add column if not exists linked_aim_id uuid references public.life_aims(id) on delete set null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'life_habits_complexity_tier_check') then
    alter table public.life_habits
      add constraint life_habits_complexity_tier_check
      check (complexity_tier between 1 and 3);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'life_habits_weekly_target_check') then
    alter table public.life_habits
      add constraint life_habits_weekly_target_check
      check (weekly_target between 1 and 7);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'life_habits_mini_label_check') then
    alter table public.life_habits
      add constraint life_habits_mini_label_check
      check (char_length(mini_label) <= 120);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'life_habits_plus_label_check') then
    alter table public.life_habits
      add constraint life_habits_plus_label_check
      check (char_length(plus_label) <= 120);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'life_habits_elite_label_check') then
    alter table public.life_habits
      add constraint life_habits_elite_label_check
      check (char_length(elite_label) <= 120);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'life_habits_steps_check') then
    alter table public.life_habits
      add constraint life_habits_steps_check
      check (jsonb_typeof(steps) = 'array');
  end if;
end $$;

create index if not exists life_habits_user_aim_idx
  on public.life_habits (user_id, linked_aim_id)
  where deleted_at is null and linked_aim_id is not null;

-- Preserve weekly frequency previously stored in legacy target_value (1..7)
update public.life_habits
set weekly_target = round(target_value)::smallint
where weekly_target = 7
  and kind = 'boolean'
  and target_value is not null
  and target_value >= 1
  and target_value <= 7;

alter table public.life_habit_logs
  add column if not exists tier_level smallint not null default 2;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'life_habit_logs_tier_level_check') then
    alter table public.life_habit_logs
      add constraint life_habit_logs_tier_level_check
      check (tier_level between 0 and 3);
  end if;
end $$;

-- 5. Idempotent catch-up backfill from legacy life_plans.body.habits -----------
do $$
declare
  p record;
  elem jsonb;
  day_val text;
  habit_uuid uuid;
  raw_area text;
begin
  if to_regclass('public.life_plans') is null then
    return;
  end if;

  for p in select user_id, body from public.life_plans loop
    if jsonb_typeof(p.body->'habits') = 'array' then
      for elem in select value from jsonb_array_elements(p.body->'habits') loop
        begin
          habit_uuid := (elem->>'id')::uuid;
        exception when others then
          continue;
        end;

        raw_area := coalesce(nullif(elem->>'area', ''), 'personal');
        if raw_area not in ('personal','money','finance','shop','health','kitchen','car','home','people','growth') then
          raw_area := 'personal';
        end if;

        insert into public.life_habits (id, user_id, title, area, kind, complexity_tier, weekly_target)
        values (
          habit_uuid,
          p.user_id,
          left(coalesce(nullif(trim(elem->>'title'), ''), 'Звичка'), 150),
          raw_area,
          'boolean',
          1,
          7
        ) on conflict (id) do nothing;

        if jsonb_typeof(elem->'days') = 'array' then
          for day_val in select jsonb_array_elements_text(elem->'days') loop
            begin
              insert into public.life_habit_logs (id, user_id, habit_id, logged_on, value, tier_level)
              values (gen_random_uuid(), p.user_id, habit_uuid, day_val::date, 1, 2)
              on conflict (user_id, habit_id, logged_on) do nothing;
            exception when others then
              continue;
            end;
          end loop;
        end if;
      end loop;
    end if;
  end loop;
end $$;

-- 6. New table public.life_task_templates (Templates Between Clients) ----------
create table if not exists public.life_task_templates (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 150),
  complexity_tier smallint not null default 1 check (complexity_tier between 1 and 3),
  estimated_minutes integer not null default 10 check (estimated_minutes between 1 and 1440),
  interruptible boolean not null default true,
  area text check (area is null or area in ('personal','money','finance','shop','health','kitchen','car','home','people','growth')),
  project_id uuid references public.life_projects(id) on delete set null,
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  preferred_modes text[] not null default array['shop','steady']::text[],
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists life_task_templates_user_tier_idx
  on public.life_task_templates (user_id, complexity_tier, sort_order)
  where deleted_at is null and archived_at is null;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'set_updated_at_life_task_templates'
      and tgrelid = 'public.life_task_templates'::regclass
  ) then
    create trigger set_updated_at_life_task_templates
      before update on public.life_task_templates
      for each row execute function public.trigger_set_updated_at();
  end if;
end $$;

alter table public.life_task_templates enable row level security;
revoke all on public.life_task_templates from public, anon, authenticated;
grant select, insert, update, delete on public.life_task_templates to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'life_task_templates'
      and policyname = 'life_task_templates_owner_all'
  ) then
    create policy life_task_templates_owner_all
      on public.life_task_templates
      for all
      to authenticated
      using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  end if;
end $$;
