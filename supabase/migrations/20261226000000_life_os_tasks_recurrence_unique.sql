-- M1: один активний екземпляр серії на дату (захист від дублікатів при одночасному done).
create unique index if not exists life_tasks_active_series_due_uniq
  on public.life_tasks (user_id, recurrence_series_id, due_date)
  where deleted_at is null
    and recurrence_series_id is not null
    and status = 'todo';
