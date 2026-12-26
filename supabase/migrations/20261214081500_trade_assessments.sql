-- Historical rows keep their original note. Only exact generated first lines are classified.
alter table public.trade_in_requests
  add column if not exists intake_hash text unique,
  add column if not exists operation text check (operation in ('buyout','exchange')),
  add column if not exists expected_price integer check (expected_price >= 0),
  add column if not exists assessment jsonb check (jsonb_typeof(assessment) = 'object');
update public.trade_in_requests
set operation = case when split_part(replace(condition_note, chr(13), ''), chr(10), 1) = 'Trade-In'
                     then 'exchange' else 'buyout' end
where operation is null and split_part(replace(condition_note, chr(13), ''), chr(10), 1)
  in ('Trade-In', 'Викуп за гроші');

alter table public.devices add column if not exists trade_in_enabled boolean not null default false;
