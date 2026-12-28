-- Keep the strict plan body readable by older servers during rollback.
alter table public.life_plans add column sleep_history jsonb not null default '{}'
  check (jsonb_typeof(sleep_history) = 'object' and octet_length(sleep_history::text) <= 500000);
