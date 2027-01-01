'use server';

import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { ZodError } from 'zod';
import type { ActionResult } from '@/components/life/tasks/types';
import { LifeApiError, zodFieldErrors } from '@/lib/life/api/response';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone, zonedLocalInputToUtcIso } from '@/lib/life/domain/dates';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import type { RecurrenceFreq, RecurrenceRule } from '@/lib/life/domain/recurrence';
import {
  createProject,
  listProjects,
  deleteProject,
  updateProject,
  type ProjectCreateInput,
  type ProjectUpdateInput,
} from '@/lib/life/services/projects';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import {
  createTask,
  deleteTask,
  logTaskMinutes,
  updateTask,
  type TaskCreateInput,
  type TaskUpdateInput,
} from '@/lib/life/services/tasks';
import {
  createTaskCollection,
  deleteTaskCollection,
} from '@/lib/life/services/task-collections';
import {
  createTaskTemplate,
  deleteTaskTemplate,
  runTaskTemplate,
  seedStarterTaskTemplates,
  type TaskTemplateCreateInput,
} from '@/lib/life/services/task-templates';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import type { TaskCollectionFilter } from '@/lib/life/domain/task-collections';
import {
  complexityTierSchema,
  idSchema,
  lifeAreaEnum,
  taskCreateSchema,
  taskStatusSchema,
  taskUpdateSchema,
} from '@/lib/life/validation/tasks';
import { z } from 'zod';
import { projectTemplate, projectPassportSchema } from '@/lib/life/domain/project-passport';

const VALIDATION_ERROR_MESSAGE = 'Перевірте заповнені поля';
const UNEXPECTED_ERROR_MESSAGE = 'Не вдалося виконати дію. Спробуйте ще раз';
const INVALID_ID_MESSAGE = 'Некоректний ідентифікатор';
const INVALID_DATE_TIME_MESSAGE = 'Некоректна дата й час';
const RECURRENCE_FREQS: readonly RecurrenceFreq[] = ['daily', 'weekly', 'monthly', 'yearly'];

function fieldString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

function hasField(formData: FormData, key: string): boolean {
  return formData.has(key);
}

function parseUuid(raw: string): string | null {
  const parsed = idSchema.safeParse(raw.trim());
  return parsed.success ? parsed.data : null;
}

function invalidIdResult(): ActionResult {
  return { ok: false, error: INVALID_ID_MESSAGE, fieldErrors: { id: INVALID_ID_MESSAGE } };
}

/** Maps nested schema paths (e.g. recurrence_rule.freq) to the form input names used by the UI. */
function mapFieldErrors(fieldErrors: Record<string, string>): Record<string, string> {
  const mapped: Record<string, string> = {};
  for (const [key, message] of Object.entries(fieldErrors)) {
    let target = key;
    if (key === 'recurrence_rule.freq' || key === 'recurrence_rule') target = 'recurrence_freq';
    else if (key === 'recurrence_rule.interval') target = 'recurrence_interval';
    if (!mapped[target]) mapped[target] = message;
  }
  return mapped;
}

function toActionResult(error: unknown): ActionResult {
  unstable_rethrow(error);
  if (error instanceof LifeApiError) {
    return {
      ok: false,
      error: error.message,
      ...(error.fieldErrors ? { fieldErrors: mapFieldErrors(error.fieldErrors) } : {}),
    };
  }
  if (error instanceof ZodError) {
    return { ok: false, error: VALIDATION_ERROR_MESSAGE, fieldErrors: mapFieldErrors(zodFieldErrors(error)) };
  }
  console.error('[life-actions] unexpected error', error);
  return { ok: false, error: UNEXPECTED_ERROR_MESSAGE };
}

function revalidateTaskPaths(taskId?: string): void {
  revalidatePath('/life');
  revalidatePath('/life/tasks');
  revalidatePath('/life/plans');
  if (taskId) revalidatePath(`/life/tasks/${taskId}`);
}

function revalidateProjectPaths(): void {
  revalidatePath('/life');
  revalidatePath('/life/tasks');
  revalidatePath('/life/plans');
}

/** Converts an HTML datetime-local value in the profile timezone to UTC ISO; '' -> null, invalid -> error. */
function parseZonedTime(
  formData: FormData,
  key: string,
  timezone: string,
  fieldErrors: Record<string, string>,
): string | null {
  const raw = fieldString(formData, key).trim();
  if (raw === '') return null;
  // Some browsers include seconds in datetime-local values; the domain helper accepts YYYY-MM-DDTHH:mm.
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(raw);
  const normalized = match ? match[1] : raw;
  const iso = zonedLocalInputToUtcIso(normalized, timezone);
  if (iso === null) {
    fieldErrors[key] = INVALID_DATE_TIME_MESSAGE;
    return null;
  }
  return iso;
}

/**
 * Builds recurrence_rule from recurrence_freq + recurrence_interval.
 * Empty freq -> null (no recurrence / stop recurrence).
 */
function parseRecurrence(
  formData: FormData,
  fieldErrors: Record<string, string>,
): RecurrenceRule | null {
  const freqRaw = fieldString(formData, 'recurrence_freq').trim();
  if (freqRaw === '') return null;

  const freq = RECURRENCE_FREQS.find((item) => item === freqRaw);
  if (!freq) {
    fieldErrors.recurrence_freq = 'Некоректна частота повторення';
    return null;
  }

  const intervalRaw = fieldString(formData, 'recurrence_interval').trim();
  const interval = intervalRaw === '' ? Number.NaN : Number(intervalRaw);
  if (!Number.isInteger(interval) || interval < 1 || interval > 99) {
    fieldErrors.recurrence_interval = 'Інтервал від 1 до 99';
    return null;
  }
  return { freq, interval };
}

type ParsedCreateTask = { ok: true; input: TaskCreateInput } | { ok: false; result: ActionResult };
type ParsedUpdateTask = { ok: true; input: TaskUpdateInput } | { ok: false; result: ActionResult };

function parseTaskForm(formData: FormData, timezone: string, mode: 'create'): ParsedCreateTask;
function parseTaskForm(formData: FormData, timezone: string, mode: 'update'): ParsedUpdateTask;
function parseTaskForm(
  formData: FormData,
  timezone: string,
  mode: 'create' | 'update',
): ParsedCreateTask | ParsedUpdateTask {
  const fieldErrors: Record<string, string> = {};

  const id = fieldString(formData, 'id').trim();
  const title = fieldString(formData, 'title');
  const notes = fieldString(formData, 'notes');
  const projectIdRaw = fieldString(formData, 'project_id').trim();
  const parentIdRaw = fieldString(formData, 'parent_task_id').trim();
  const priorityRaw = fieldString(formData, 'priority').trim();
  const dueDateRaw = fieldString(formData, 'due_date').trim();
  const sortRaw = fieldString(formData, 'sort_order').trim();
  const estRaw = fieldString(formData, 'estimated_minutes').trim();
  const interruptibleRaw = fieldString(formData, 'interruptible').trim();
  const areaRaw = fieldString(formData, 'area').trim();
  const energyRaw = fieldString(formData, 'energy_level').trim();
  const waitingRaw = fieldString(formData, 'waiting_on').trim();
  const dependsRaw = fieldString(formData, 'depends_on_task_id').trim();

  const remindAt = parseZonedTime(formData, 'remind_at', timezone, fieldErrors);
  const scheduledStart = parseZonedTime(formData, 'scheduled_start', timezone, fieldErrors);
  const scheduledEnd = parseZonedTime(formData, 'scheduled_end', timezone, fieldErrors);
  const recurrenceRule = parseRecurrence(formData, fieldErrors);

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, result: { ok: false, error: VALIDATION_ERROR_MESSAGE, fieldErrors } };
  }

  if (mode === 'create') {
    const input: TaskCreateInput = {
      id,
      title,
      project_id: projectIdRaw === '' ? null : projectIdRaw,
      parent_task_id: parentIdRaw === '' ? null : parentIdRaw,
      due_date: dueDateRaw === '' ? null : dueDateRaw,
      remind_at: remindAt,
      scheduled_start: scheduledStart,
      scheduled_end: scheduledEnd,
      recurrence_rule: recurrenceRule,
    };
    if (hasField(formData, 'notes') && notes !== '') input.notes = notes;
    if (priorityRaw !== '') input.priority = Number(priorityRaw);
    if (sortRaw !== '') input.sort_order = Number(sortRaw);
    if (estRaw !== '') input.estimated_minutes = Number(estRaw);
    if (hasField(formData, 'interruptible')) {
      input.interruptible = interruptibleRaw === 'true' || interruptibleRaw === 'on' || interruptibleRaw === '1';
    }
    if (areaRaw !== '') {
      const parsedArea = lifeAreaEnum.safeParse(areaRaw);
      if (!parsedArea.success) {
        return { ok: false, result: { ok: false, error: VALIDATION_ERROR_MESSAGE, fieldErrors: { area: 'Некоректна сфера життя' } } };
      }
      input.area = parsedArea.data;
    }
    if (energyRaw !== '') input.energy_level = Number(energyRaw) as 1 | 2 | 3;
    if (waitingRaw !== '') input.waiting_on = waitingRaw;
    if (dependsRaw !== '') input.depends_on_task_id = dependsRaw;
    return { ok: true, input };
  }

  // Always present: an empty recurrence_freq stops the series (clears recurrence_rule + anchor).
  const input: TaskUpdateInput = { recurrence_rule: recurrenceRule };
  if (hasField(formData, 'title')) input.title = title;
  if (hasField(formData, 'notes')) input.notes = notes === '' ? null : notes;
  if (hasField(formData, 'project_id')) input.project_id = projectIdRaw === '' ? null : projectIdRaw;
  if (hasField(formData, 'parent_task_id')) input.parent_task_id = parentIdRaw === '' ? null : parentIdRaw;
  if (hasField(formData, 'priority') && priorityRaw !== '') input.priority = Number(priorityRaw);
  if (hasField(formData, 'status')) {
    const statusRaw = fieldString(formData, 'status').trim();
    if (statusRaw !== '') input.status = statusRaw as TaskUpdateInput['status'];
  }
  if (hasField(formData, 'due_date')) input.due_date = dueDateRaw === '' ? null : dueDateRaw;
  if (hasField(formData, 'remind_at')) input.remind_at = remindAt;
  if (hasField(formData, 'scheduled_start')) input.scheduled_start = scheduledStart;
  if (hasField(formData, 'scheduled_end')) input.scheduled_end = scheduledEnd;
  if (hasField(formData, 'sort_order') && sortRaw !== '') input.sort_order = Number(sortRaw);
  if (hasField(formData, 'estimated_minutes')) {
    input.estimated_minutes = estRaw === '' ? null : Number(estRaw);
  }
  if (hasField(formData, 'interruptible')) {
    input.interruptible = interruptibleRaw === 'true' || interruptibleRaw === 'on' || interruptibleRaw === '1';
  }
  if (hasField(formData, 'area')) {
    if (areaRaw === '') {
      input.area = null;
    } else {
      const parsedArea = lifeAreaEnum.safeParse(areaRaw);
      if (!parsedArea.success) {
        return { ok: false, result: { ok: false, error: VALIDATION_ERROR_MESSAGE, fieldErrors: { area: 'Некоректна сфера життя' } } };
      }
      input.area = parsedArea.data;
    }
  }
  if (hasField(formData, 'energy_level')) {
    input.energy_level = energyRaw === '' ? null : (Number(energyRaw) as 1 | 2 | 3);
  }
  if (hasField(formData, 'waiting_on')) input.waiting_on = waitingRaw === '' ? null : waitingRaw;
  if (hasField(formData, 'depends_on_task_id')) {
    input.depends_on_task_id = dependsRaw === '' ? null : dependsRaw;
  }
  return { ok: true, input };
}

export async function createTaskAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const parsed = parseTaskForm(formData, settings.timezone, 'create');
    if (!parsed.ok) return parsed.result;
    const { task } = await createTask(supabase, user.id, parsed.input);
    revalidateTaskPaths(task.id);
    return { ok: true, taskId: task.id };
  } catch (error) {
    return toActionResult(error);
  }
}

/** Quick add from Today: due_date defaults to the profile's current date so the task lands in «На сьогодні». */
export async function createQuickTaskAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const id = parseUuid(fieldString(formData, 'id'));
    if (!id) return invalidIdResult();
    const title = fieldString(formData, 'title');
    const today = dateInTimeZone(settings.timezone);
    const ref=fieldString(formData,'project_id');
    const project_id=ref?parseUuid(ref):null;
    if(ref&&!project_id) return invalidIdResult();
    const { task } = await createTask(supabase, user.id, { id, title, project_id, due_date: today });
    revalidateTaskPaths(task.id);
    return { ok: true, taskId: task.id };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function updateTaskAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const id = parseUuid(fieldString(formData, 'id'));
    if (!id) return invalidIdResult();
    const parsed = parseTaskForm(formData, settings.timezone, 'update');
    if (!parsed.ok) return parsed.result;
    const { task } = await updateTask(supabase, user.id, id, parsed.input);
    revalidateTaskPaths(id);
    return { ok: true, taskId: task.id };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function setTaskStatusAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = parseUuid(fieldString(formData, 'id'));
    if (!id) return invalidIdResult();
    const status = taskStatusSchema.safeParse(fieldString(formData, 'status'));
    if (!status.success) {
      return { ok: false, error: 'Некоректний статус задачі', fieldErrors: { status: 'Некоректний статус задачі' } };
    }
    const { task } = await updateTask(supabase, user.id, id, { status: status.data });
    revalidateTaskPaths(id);
    return { ok: true, taskId: task.id };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function deleteTaskAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = parseUuid(fieldString(formData, 'id'));
    if (!id) return invalidIdResult();
    await deleteTask(supabase, user.id, id);
    revalidateTaskPaths(id);
    return { ok: true, taskId: id };
  } catch (error) {
    return toActionResult(error);
  }
}

const POSTPONE_REASONS = new Set(['клієнти', 'втома', 'не знаю з чого почати', 'уже не треба']);

/** Reschedules a task quickly and optionally appends a 1-click postpone reason (Q&A 27.4). */
export async function rescheduleTaskAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = parseUuid(fieldString(formData, 'id'));
    if (!id) return invalidIdResult();
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const today = dateInTimeZone(settings.timezone);
    const preset = fieldString(formData, 'preset').trim();
    const nextDue =
      preset === 'today' ? today :
      preset === 'tomorrow' ? addDaysIso(today, 1) :
      preset === 'plus3' ? addDaysIso(today, 3) :
      preset === 'clear' ? null :
      fieldString(formData, 'due_date').trim() || null;

    const reason = fieldString(formData, 'reason').trim().toLowerCase();
    const patch: TaskUpdateInput = { due_date: nextDue };
    if (reason && POSTPONE_REASONS.has(reason)) {
      const { data: current } = await supabase
        .from('life_tasks')
        .select('notes')
        .eq('id', id)
        .eq('user_id', user.id)
        .is('deleted_at', null)
        .maybeSingle();
      const stamp = `[Перенесено ${today}: ${reason}]`;
      const existing = typeof current?.notes === 'string' && current.notes.trim() ? `${current.notes.trim()}\n` : '';
      patch.notes = `${existing}${stamp}`.slice(0, 4000);
    }
    const { task } = await updateTask(supabase, user.id, id, patch);
    revalidateTaskPaths(id);
    return { ok: true, taskId: task.id };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function createProjectAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = parseUuid(fieldString(formData, 'id'));
    if (!id) return invalidIdResult();
    const colorRaw = fieldString(formData, 'color').trim();
    const sortRaw = fieldString(formData, 'sort_order').trim();
    const tierRaw = fieldString(formData, 'complexity_tier').trim();
    const areaRaw = fieldString(formData, 'area').trim();
    const input: ProjectCreateInput = {
      id,
      name: fieldString(formData, 'name'),
      color: colorRaw === '' ? null : colorRaw,
      sort_order: sortRaw === '' ? 0 : Number(sortRaw),
    };
    if (tierRaw !== '') {
      const parsedTier = complexityTierSchema.safeParse(Number(tierRaw));
      if (!parsedTier.success) {
        return {
          ok: false,
          error: 'Рівень проєкту має бути 1, 2 або 3',
          fieldErrors: { complexity_tier: 'Рівень проєкту має бути 1, 2 або 3' },
        };
      }
      input.complexity_tier = parsedTier.data;
    }
    if (hasField(formData, 'area')) {
      if (areaRaw === '') {
        input.area = null;
      } else {
        const parsedArea = lifeAreaEnum.safeParse(areaRaw);
        if (!parsedArea.success) {
          return {
            ok: false,
            error: 'Некоректна сфера життя',
            fieldErrors: { area: 'Некоректна сфера життя' },
          };
        }
        input.area = parsedArea.data;
      }
    }
    const templateId = fieldString(formData, 'template');
    if (templateId) {
      const source = (await listProjects(supabase, user.id)).find(p => p.id === templateId);
      if (!source?.passport) return { error: 'Шаблон недоступний. Онови список проєктів.' };
      input.passport = projectTemplate(projectPassportSchema.parse(source.passport));
    }
    await createProject(supabase, user.id, input);
    revalidateProjectPaths();
    return { ok: true };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function updateProjectAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = parseUuid(fieldString(formData, 'id'));
    if (!id) return invalidIdResult();
    const input: ProjectUpdateInput = {};
    if (hasField(formData, 'name')) input.name = fieldString(formData, 'name');
    if (hasField(formData, 'color')) {
      const colorRaw = fieldString(formData, 'color').trim();
      input.color = colorRaw === '' ? null : colorRaw;
    }
    if (hasField(formData, 'sort_order')) {
      const sortRaw = fieldString(formData, 'sort_order').trim();
      if (sortRaw !== '') input.sort_order = Number(sortRaw);
    }
    if (hasField(formData, 'complexity_tier')) {
      const tierRaw = fieldString(formData, 'complexity_tier').trim();
      if (tierRaw !== '') {
        const parsedTier = complexityTierSchema.safeParse(Number(tierRaw));
        if (!parsedTier.success) {
          return {
            ok: false,
            error: 'Рівень проєкту має бути 1, 2 або 3',
            fieldErrors: { complexity_tier: 'Рівень проєкту має бути 1, 2 або 3' },
          };
        }
        input.complexity_tier = parsedTier.data;
      }
    }
    if (hasField(formData, 'area')) {
      const areaRaw = fieldString(formData, 'area').trim();
      if (areaRaw === '') {
        input.area = null;
      } else {
        const parsedArea = lifeAreaEnum.safeParse(areaRaw);
        if (!parsedArea.success) {
          return {
            ok: false,
            error: 'Некоректна сфера життя',
            fieldErrors: { area: 'Некоректна сфера життя' },
          };
        }
        input.area = parsedArea.data;
      }
    }
    if (hasField(formData, 'archived')) {
      const archivedRaw = fieldString(formData, 'archived').trim();
      if (archivedRaw === 'true') input.archived = true;
      else if (archivedRaw === 'false') input.archived = false;
      else if (archivedRaw !== '') {
        return {
          ok: false,
          error: 'Некоректне значення архіву',
          fieldErrors: { archived: 'Некоректне значення архіву' },
        };
      }
    }
    await updateProject(supabase, user.id, id, input);
    revalidateProjectPaths();
    return { ok: true };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function deleteProjectAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = parseUuid(fieldString(formData, 'id'));
    if (!id) return invalidIdResult();
    await deleteProject(supabase, user.id, id);
    revalidateProjectPaths();
    return { ok: true };
  } catch (error) {
    return toActionResult(error);
  }
}

/** 1-line inline task creation with V2 chips (due date, tier, minutes, interruptible, project, aim, priority, parent). */
export async function quickCreateTaskInlineAction(input: {
  title: string;
  dueDate?: string | null;
  projectId?: string | null;
  aimId?: string | null;
  parentTaskId?: string | null;
  priority?: number;
  complexityTier?: 1 | 2 | 3;
  estimatedMinutes?: number | null;
  interruptible?: boolean;
  area?: string | null;
}): Promise<{ ok: boolean; taskId?: string; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validated = taskCreateSchema.parse({
      id: crypto.randomUUID(),
      title: input.title,
      due_date: input.dueDate ?? null,
      project_id: input.projectId ?? null,
      aim_id: input.aimId ?? null,
      parent_task_id: input.parentTaskId ?? null,
      priority: input.priority ?? 1,
      ...(input.complexityTier !== undefined ? { complexity_tier: complexityTierSchema.parse(input.complexityTier) } : {}),
      estimated_minutes: input.estimatedMinutes ?? null,
      interruptible: Boolean(input.interruptible),
      area: input.area ?? null,
    });
    const { task } = await createTask(supabase, user.id, validated);
    revalidateTaskPaths(task.id);
    return { ok: true, taskId: task.id };
  } catch (error) {
    const res = toActionResult(error);
    return { ok: false, error: res.error };
  }
}

/** Logs worked session minutes (+delta or undo -delta) onto a task without auto-completing it. */
export async function logTaskMinutesAction(
  id: string,
  deltaMinutes: number,
): Promise<{ ok: boolean; loggedMinutes?: number; appliedDelta?: number; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = parseUuid(id);
    if (!validId) return { ok: false, error: INVALID_ID_MESSAGE };
    const validDelta = z.number().int().min(-1440).max(1440).parse(deltaMinutes);
    const { task: updated, appliedDelta } = await logTaskMinutes(supabase, user.id, validId, validDelta);
    revalidateTaskPaths(validId);
    return { ok: true, loggedMinutes: updated.logged_minutes ?? 0, appliedDelta };
  } catch (error) {
    const res = toActionResult(error);
    return { ok: false, error: res.error };
  }
}

/** 1-click inline task patch (status, due_date, priority, minutes, interruptible, waiting_on, etc.). */
export async function patchTaskInlineAction(
  id: string,
  patch: Partial<TaskUpdateInput>,
): Promise<{ ok: boolean; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = parseUuid(id);
    if (!validId) return { ok: false, error: INVALID_ID_MESSAGE };
    const validatedPatch = taskUpdateSchema.parse(patch);
    await updateTask(supabase, user.id, validId, validatedPatch);
    revalidateTaskPaths(validId);
    return { ok: true };
  } catch (error) {
    const res = toActionResult(error);
    return { ok: false, error: res.error };
  }
}

/** Saves a custom smart collection into V2 life_task_collections table. */
export async function saveTaskCollectionAction(input: {
  name: string;
  filters: TaskCollectionFilter;
}): Promise<{ ok: boolean; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    await createTaskCollection(supabase, user.id, {
      name: input.name,
      filters: input.filters,
    });
    revalidateTaskPaths();
    return { ok: true };
  } catch (error) {
    const res = toActionResult(error);
    return { ok: false, error: res.error };
  }
}

export async function deleteTaskCollectionAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = parseUuid(id);
    if (!validId) return { ok: false, error: INVALID_ID_MESSAGE };
    await deleteTaskCollection(supabase, user.id, validId);
    revalidateTaskPaths();
    return { ok: true };
  } catch (error) {
    const res = toActionResult(error);
    return { ok: false, error: res.error };
  }
}

export async function createTaskTemplateAction(
  input: TaskTemplateCreateInput,
): Promise<{ ok: boolean; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    await createTaskTemplate(supabase, user.id, input);
    revalidateTaskPaths();
    return { ok: true };
  } catch (error) {
    const res = toActionResult(error);
    return { ok: false, error: res.error };
  }
}

export async function deleteTaskTemplateAction(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = parseUuid(id);
    if (!validId) return { ok: false, error: INVALID_ID_MESSAGE };
    await deleteTaskTemplate(supabase, user.id, validId);
    revalidateTaskPaths();
    return { ok: true };
  } catch (error) {
    const res = toActionResult(error);
    return { ok: false, error: res.error };
  }
}

export async function seedStarterTemplatesAction(): Promise<{ ok: boolean; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    await seedStarterTaskTemplates(supabase, user.id);
    revalidateTaskPaths();
    return { ok: true };
  } catch (error) {
    const res = toActionResult(error);
    return { ok: false, error: res.error };
  }
}

export async function runTaskTemplateAction(input: {
  templateId: string;
  execution: 'done_now' | 'today_todo';
  today: string;
}): Promise<{ ok: boolean; taskId?: string; subtasksCount?: number; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = parseUuid(input.templateId);
    if (!validId) return { ok: false, error: INVALID_ID_MESSAGE };
    const execution = z.enum(['done_now', 'today_todo']).parse(input.execution);
    if (!isValidIsoDate(input.today)) {
      return { ok: false, error: 'Некоректна дата' };
    }
    const result = await runTaskTemplate(supabase, user.id, validId, {
      execution,
      today: input.today,
    });
    revalidateTaskPaths(result.task.id);
    return { ok: true, taskId: result.task.id, subtasksCount: result.subtasksCount };
  } catch (error) {
    const res = toActionResult(error);
    return { ok: false, error: res.error };
  }
}
