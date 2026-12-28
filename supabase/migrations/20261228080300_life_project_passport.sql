alter table public.life_projects add column passport jsonb
  check (passport is null or (jsonb_typeof(passport)='object' and octet_length(passport::text)<=150000));
