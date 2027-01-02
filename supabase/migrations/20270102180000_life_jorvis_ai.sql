-- Life OS · Jorvis AI Assistant ("Джорвіс")
-- Strictly additive migration: 5 owner-isolated tables with optimized (select auth.uid()) RLS,
-- thread ownership enforcement, updated_at triggers, and partial indexes.
-- Zero changes to CRM tables or existing Life OS tables.

-- 1. User AI settings & tone ---------------------------------------------------
create table if not exists public.life_ai_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tone text not null default 'brother' check (tone in ('brother', 'coach', 'calm')),
  auto_daily_pulse boolean not null default true,
  show_home_card boolean not null default true,
  custom_instructions text not null default '' check (char_length(custom_instructions) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Conversation threads ------------------------------------------------------
create table if not exists public.life_ai_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 140),
  context_route text check (context_route is null or char_length(context_route) <= 120),
  pinned boolean not null default false,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists life_ai_threads_user_recent_idx
  on public.life_ai_threads (user_id, pinned desc, last_message_at desc)
  where deleted_at is null;

-- 3. Conversation messages + structured action proposals -----------------------
create table if not exists public.life_ai_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.life_ai_threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) <= 32000),
  tool_trace jsonb not null default '[]'::jsonb check (jsonb_typeof(tool_trace) = 'array'),
  action_proposal jsonb check (action_proposal is null or jsonb_typeof(action_proposal) = 'object'),
  action_status text not null default 'none' check (action_status in ('none', 'pending', 'applied', 'partial', 'dismissed')),
  applied_result jsonb check (applied_result is null or jsonb_typeof(applied_result) = 'object'),
  model text check (model is null or char_length(model) <= 80),
  usage_tokens jsonb check (usage_tokens is null or jsonb_typeof(usage_tokens) = 'object'),
  created_at timestamptz not null default now()
);

create index if not exists life_ai_messages_thread_idx
  on public.life_ai_messages (thread_id, created_at asc);
create index if not exists life_ai_messages_user_idx
  on public.life_ai_messages (user_id, created_at desc);

-- 4. Transparent user-editable AI memory ---------------------------------------
create table if not exists public.life_ai_memory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('pattern', 'excuse', 'strength', 'commitment', 'preference')),
  fact text not null check (char_length(fact) between 1 and 400),
  evidence text not null default '' check (char_length(evidence) <= 400),
  importance smallint not null default 3 check (importance between 1 and 5),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create index if not exists life_ai_memory_user_active_idx
  on public.life_ai_memory (user_id, pinned desc, importance desc, updated_at desc)
  where archived_at is null;

-- 5. Cached proactive insights (daily pulse, roast, weekly audit) --------------
create table if not exists public.life_ai_insights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('daily_pulse', 'roast', 'weekly_audit')),
  day date not null,
  tone text not null default 'brother' check (tone in ('brother', 'coach', 'calm')),
  headline text not null check (char_length(headline) between 1 and 180),
  body text not null check (char_length(body) between 1 and 16000),
  metrics_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(metrics_snapshot) = 'object'),
  action_proposal jsonb check (action_proposal is null or jsonb_typeof(action_proposal) = 'object'),
  action_status text not null default 'none' check (action_status in ('none', 'pending', 'applied', 'partial', 'dismissed')),
  applied_result jsonb check (applied_result is null or jsonb_typeof(applied_result) = 'object'),
  dismissed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists life_ai_insights_user_kind_day_idx
  on public.life_ai_insights (user_id, kind, day desc, created_at desc);

-- 6. updated_at triggers + strict RLS ------------------------------------------
do $$
declare
  t text;
  with_updated text[] := array[
    'life_ai_settings',
    'life_ai_threads',
    'life_ai_memory'
  ];
  owner_tables text[] := array[
    'life_ai_settings',
    'life_ai_threads',
    'life_ai_memory',
    'life_ai_insights'
  ];
begin
  foreach t in array with_updated loop
    execute format('drop trigger if exists set_updated_at_%1$s on public.%1$I', t);
    execute format(
      'create trigger set_updated_at_%1$s before update on public.%1$I for each row execute function public.trigger_set_updated_at()',
      t
    );
  end loop;

  foreach t in array owner_tables loop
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

-- life_ai_messages also enforces that thread_id belongs to the same authenticated owner
alter table public.life_ai_messages enable row level security;
revoke all on public.life_ai_messages from public, anon, authenticated;
grant select, insert, update, delete on public.life_ai_messages to authenticated;
drop policy if exists life_ai_messages_owner_all on public.life_ai_messages;
create policy life_ai_messages_owner_all
  on public.life_ai_messages
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.life_ai_threads t
      where t.id = thread_id
        and t.user_id = (select auth.uid())
    )
  );
