import { zonedDayRangeUtc } from '@/lib/life/domain/dates';
import {
  groupTodayTasks,
  TASK_COLUMNS,
  type LifeTaskRow,
} from '@/lib/life/domain/tasks';
import type { LifeSupabase } from '@/lib/life/supabase/server';

export type LifeTodayData = {
  date: string;
  tasks_due: LifeTaskRow[];
  tasks_overdue: LifeTaskRow[];
  tasks_no_date: LifeTaskRow[];
  time_blocks: LifeTaskRow[];
  finance_summary: null;
  recurring_due: [];
  debts_upcoming: [];
  net_worth_summary: null;
};

export async function getTodayData(
  supabase: LifeSupabase,
  userId: string,
  timeZone: string,
  date: string,
): Promise<LifeTodayData> {
  return groupDay(await getOpenTasks(supabase, userId), timeZone, date);
}

export async function getOpenTasks(supabase: LifeSupabase, userId: string): Promise<LifeTaskRow[]> {
  const { data, error } = await supabase
    .from('life_tasks')
    .select(TASK_COLUMNS)
    .eq('user_id', userId)
    .eq('status', 'todo')
    .is('deleted_at', null);
  if (error) throw error;

  return (data ?? []) as LifeTaskRow[];
}

export function groupDay(tasks: LifeTaskRow[], timeZone: string, date: string): LifeTodayData {
  const { startUtc, endUtc } = zonedDayRangeUtc(timeZone, date);
  const { tasks_due, tasks_overdue, tasks_no_date } = groupTodayTasks(tasks, date);

  const startMs = Date.parse(startUtc);
  const endMs = Date.parse(endUtc);
  const time_blocks = tasks
    .filter((task) => {
      if (!task.scheduled_start || !task.scheduled_end) return false;
      return Date.parse(task.scheduled_start) < endMs && Date.parse(task.scheduled_end) > startMs;
    })
    .sort((a, b) => {
      const startDiff = Date.parse(a.scheduled_start as string) - Date.parse(b.scheduled_start as string);
      if (startDiff !== 0) return startDiff;
      const orderDiff = a.sort_order - b.sort_order;
      if (orderDiff !== 0) return orderDiff;
      if (a.created_at === b.created_at) return 0;
      return a.created_at < b.created_at ? -1 : 1;
    });

  return {
    date,
    tasks_due,
    tasks_overdue,
    tasks_no_date,
    time_blocks,
    finance_summary: null,
    recurring_due: [],
    debts_upcoming: [],
    net_worth_summary: null,
  };
}
