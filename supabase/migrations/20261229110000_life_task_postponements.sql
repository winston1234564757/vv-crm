begin;

alter table public.life_tasks
  add column if not exists postponement_count integer not null default 0 check (postponement_count >= 0),
  add column if not exists postponement_reason text check (
    postponement_reason in ('customers', 'tired', 'unclear', 'not_needed')
  );

create or replace function public.life_count_task_postponement()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.postponement_count := old.postponement_count;
  if old.status = 'todo' and new.status = 'todo'
     and old.deleted_at is null and new.deleted_at is null
     and new.due_date > old.due_date then
    new.postponement_count := old.postponement_count + 1;
    new.postponement_reason := null;
  end if;
  return new;
end;
$$;

drop trigger if exists life_count_task_postponement on public.life_tasks;
create trigger life_count_task_postponement
before update on public.life_tasks
for each row execute function public.life_count_task_postponement();

commit;
