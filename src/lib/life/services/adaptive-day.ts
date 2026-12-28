import type { LifeSupabase } from '../supabase/server';
import { LifeApiError } from '../api/response';
import { adaptiveInput, adaptiveScenarios } from '../domain/adaptive-day';
import { dateInTimeZone, zonedLocalInputToUtcIso } from '../domain/dates';
import { listProjects } from './projects';
import { listTasks } from './tasks';

export async function loadAdaptiveDay(db: LifeSupabase, userId: string, zone: string, input: unknown) {
  const {endTime,busyMinutes,strategicMinutes} = adaptiveInput.parse(input);
  const now = new Date();
  const date = dateInTimeZone(zone,now);
  const end = zonedLocalInputToUtcIso(date+'T'+endTime,zone);
  if (!end) throw new LifeApiError('INVALID_DAY_END','Обери доступний час завершення дня.',400);
  const [tasks,projects] = await Promise.all([listTasks(db,userId),listProjects(db,userId)]);
  const archived = new Set(projects.filter(p => p.archived_at).map(p => p.id));
  const occupied = tasks.filter(task => task.status === 'todo' && !task.deleted_at
    && (!task.project_id || !archived.has(task.project_id)) && task.scheduled_start && task.scheduled_end)
    .map(task => ({from:Date.parse(task.scheduled_start!),to:Date.parse(task.scheduled_end!)}));
  occupied.push({from:+now,to:+now+busyMinutes*60_000});
  return {date,...adaptiveScenarios(+now,Date.parse(end),occupied,strategicMinutes)};
}
