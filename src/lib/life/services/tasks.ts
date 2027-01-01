import type { z } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import { clampLoggedMinutes, computeAppliedMinutesDelta } from '@/lib/life/domain/focus-timer';
import { inferTaskTier } from '@/lib/life/domain/hierarchy';
import type { RecurrenceRule } from '@/lib/life/domain/recurrence';
import {
  sortTasksForList,
  TASK_COLUMNS,
  TASK_V2_COLUMNS,
  type LifeTaskRow,
} from '@/lib/life/domain/tasks';
import { nextTaskDueDate } from '@/lib/life/domain/recurrence';
import type { LifeSupabase } from '@/lib/life/supabase/server';
import {
  taskCreateSchema,
  taskQuerySchema,
  taskUpdateSchema,
} from '@/lib/life/validation/tasks';

export type TaskCreateInput = z.infer<typeof taskCreateSchema>;
export type TaskUpdateInput = z.infer<typeof taskUpdateSchema>;
export type TaskQueryInput = z.infer<typeof taskQuerySchema>;

const TIME_BLOCK_PAIR_MESSAGE = 'Вкажіть і початок, і завершення тайм-блоку';
const TIME_BLOCK_ORDER_MESSAGE = 'Час завершення має бути пізніше за початок';

function isMissingColumnError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === '42703' || error.code === 'PGRST204';
}

async function assertValidDependency(
  supabase: LifeSupabase,
  userId: string,
  dependsOnId: string,
  selfId?: string,
): Promise<void> {
  if (selfId && dependsOnId === selfId) {
    throw new LifeApiError('VALIDATION_ERROR', 'Задача не може залежати сама від себе', 400, {
      depends_on_task_id: 'Задача не може залежати сама від себе',
    });
  }
  const { data, error } = await supabase
    .from('life_tasks')
    .select('id')
    .eq('id', dependsOnId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new LifeApiError('VALIDATION_ERROR', 'Залежну задачу не знайдено', 400, {
      depends_on_task_id: 'Задачу-блокер не знайдено',
    });
  }
}

async function getOwnedTask(supabase: LifeSupabase, userId: string, id: string): Promise<LifeTaskRow> {
  const v2 = await supabase
    .from('life_tasks')
    .select(TASK_V2_COLUMNS)
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (!isMissingColumnError(v2.error)) {
    if (v2.error) throw v2.error;
    if (!v2.data) throw new LifeApiError('NOT_FOUND', 'Задачу не знайдено', 404);
    return v2.data as unknown as LifeTaskRow;
  }
  const legacy = await supabase
    .from('life_tasks')
    .select(TASK_COLUMNS)
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (legacy.error) throw legacy.error;
  if (!legacy.data) throw new LifeApiError('NOT_FOUND', 'Задачу не знайдено', 404);
  return legacy.data as unknown as LifeTaskRow;
}

async function assertActiveProject(supabase: LifeSupabase, userId: string, projectId: string): Promise<void> {
  const { data, error } = await supabase
    .from('life_projects')
    .select('id')
    .eq('id', projectId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .is('archived_at', null)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new LifeApiError('VALIDATION_ERROR', 'Проєкт недоступний', 400, {
      project_id: 'Проєкт не знайдено або архівовано',
    });
  }
}

async function assertValidParent(
  supabase: LifeSupabase,
  userId: string,
  parentId: string,
  selfId?: string,
): Promise<Pick<LifeTaskRow, 'id' | 'project_id' | 'parent_task_id'>> {
  if (selfId && parentId === selfId) {
    throw new LifeApiError('VALIDATION_ERROR', 'Задача не може бути батьком самої себе', 400, {
      parent_task_id: 'Задача не може бути підзадачею самої себе',
    });
  }

  const { data, error } = await supabase
    .from('life_tasks')
    .select('id, project_id, parent_task_id')
    .eq('id', parentId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new LifeApiError('VALIDATION_ERROR', 'Батьківську задачу не знайдено', 400, {
      parent_task_id: 'Батьківську задачу не знайдено',
    });
  }

  const parent = data as Pick<LifeTaskRow, 'id' | 'project_id' | 'parent_task_id'>;
  if (parent.parent_task_id !== null) {
    throw new LifeApiError('VALIDATION_ERROR', 'Підзадачі можуть мати лише один рівень вкладеності', 400, {
      parent_task_id: 'Не можна вкладати підзадачу в іншу підзадачу',
    });
  }
  return parent;
}

function assertTimeBlock(start: string | null, end: string | null): void {
  if ((start === null) !== (end === null)) {
    const field = start === null ? 'scheduled_start' : 'scheduled_end';
    throw new LifeApiError('VALIDATION_ERROR', TIME_BLOCK_PAIR_MESSAGE, 400, {
      [field]: TIME_BLOCK_PAIR_MESSAGE,
    });
  }
  if (start !== null && end !== null && new Date(end).getTime() <= new Date(start).getTime()) {
    throw new LifeApiError('VALIDATION_ERROR', TIME_BLOCK_ORDER_MESSAGE, 400, {
      scheduled_end: TIME_BLOCK_ORDER_MESSAGE,
    });
  }
}

export async function listTasks(
  supabase: LifeSupabase,
  userId: string,
  filters: TaskQueryInput = {},
): Promise<LifeTaskRow[]> {
  let v2Query = supabase
    .from('life_tasks')
    .select(TASK_V2_COLUMNS)
    .eq('user_id', userId)
    .is('deleted_at', null);
  if (filters.project_id) v2Query = v2Query.eq('project_id', filters.project_id);
  if (filters.parent_task_id) v2Query = v2Query.eq('parent_task_id', filters.parent_task_id);
  if (filters.status) v2Query = v2Query.eq('status', filters.status);
  if (filters.from) v2Query = v2Query.gte('due_date', filters.from);
  if (filters.to) v2Query = v2Query.lte('due_date', filters.to);

  const v2 = await v2Query;
  if (!isMissingColumnError(v2.error)) {
    if (v2.error) throw v2.error;
    return sortTasksForList((v2.data ?? []) as unknown as LifeTaskRow[]);
  }

  let legacyQuery = supabase
    .from('life_tasks')
    .select(TASK_COLUMNS)
    .eq('user_id', userId)
    .is('deleted_at', null);
  if (filters.project_id) legacyQuery = legacyQuery.eq('project_id', filters.project_id);
  if (filters.parent_task_id) legacyQuery = legacyQuery.eq('parent_task_id', filters.parent_task_id);
  if (filters.status) legacyQuery = legacyQuery.eq('status', filters.status);
  if (filters.from) legacyQuery = legacyQuery.gte('due_date', filters.from);
  if (filters.to) legacyQuery = legacyQuery.lte('due_date', filters.to);

  const legacy = await legacyQuery;
  if (legacy.error) throw legacy.error;
  return sortTasksForList((legacy.data ?? []) as unknown as LifeTaskRow[]);
}

export async function getTaskDetail(
  supabase: LifeSupabase,
  userId: string,
  id: string,
): Promise<{ task: LifeTaskRow; subtasks: LifeTaskRow[] }> {
  const task = await getOwnedTask(supabase, userId, id);

  const v2 = await supabase
    .from('life_tasks')
    .select(TASK_V2_COLUMNS)
    .eq('user_id', userId)
    .eq('parent_task_id', id)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (!isMissingColumnError(v2.error)) {
    if (v2.error) throw v2.error;
    return { task, subtasks: (v2.data ?? []) as unknown as LifeTaskRow[] };
  }

  const legacy = await supabase
    .from('life_tasks')
    .select(TASK_COLUMNS)
    .eq('user_id', userId)
    .eq('parent_task_id', id)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (legacy.error) throw legacy.error;

  return { task, subtasks: (legacy.data ?? []) as unknown as LifeTaskRow[] };
}

export async function createTask(
  supabase: LifeSupabase,
  userId: string,
  input: TaskCreateInput,
): Promise<{ task: LifeTaskRow; created: boolean }> {
  const { data: existing, error: existingError } = await supabase
    .from('life_tasks')
    .select(TASK_COLUMNS)
    .eq('id', input.id)
    .eq('user_id', userId)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existing) {
    const row = existing as LifeTaskRow;
    if (row.deleted_at === null) return { task: row, created: false };
    throw new LifeApiError('CONFLICT', 'Задачу з таким ідентифікатором уже створено', 409);
  }

  let projectId: string | null = input.project_id ?? null;
  const parentTaskId = input.parent_task_id ?? null;
  if (parentTaskId !== null) {
    const parent = await assertValidParent(supabase, userId, parentTaskId);
    projectId = parent.project_id;
  } else if (projectId !== null) {
    await assertActiveProject(supabase, userId, projectId);
  }

  const rule = (input.recurrence_rule ?? null) as RecurrenceRule | null;
  if (rule && !input.due_date) {
    throw new LifeApiError('VALIDATION_ERROR', 'Для повторення потрібна дата виконання', 400, {
      due_date: 'Вкажіть дату для повторюваної задачі',
    });
  }
  const anchor = rule ? (input.due_date ?? null) : null;
  const seriesId = rule ? input.id : null;

  const scheduledStart = input.scheduled_start ?? null;
  const scheduledEnd = input.scheduled_end ?? null;
  assertTimeBlock(scheduledStart, scheduledEnd);

  if (input.depends_on_task_id) {
    await assertValidDependency(supabase, userId, input.depends_on_task_id, input.id);
  }
  if (parentTaskId === null && input.aim_id) {
    await assertOwnedAim(supabase, userId, input.aim_id);
  }

  const now = new Date().toISOString();
  const baseRow = {
    id: input.id,
    user_id: userId,
    project_id: projectId,
    parent_task_id: parentTaskId,
    title: input.title,
    notes: input.notes ?? null,
    status: 'todo' as const,
    priority: input.priority ?? 0,
    due_date: input.due_date ?? null,
    remind_at: input.remind_at ?? null,
    scheduled_start: scheduledStart,
    scheduled_end: scheduledEnd,
    recurrence_rule: rule,
    recurrence_series_id: seriesId,
    recurrence_anchor_date: anchor,
    completed_at: null,
    sort_order: input.sort_order ?? 0,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  };
  const inferredTier = inferTaskTier({
    complexity_tier: input.complexity_tier,
    estimated_minutes: input.estimated_minutes,
    interruptible: input.interruptible,
  });
  const v2Row = {
    ...baseRow,
    estimated_minutes: input.estimated_minutes ?? null,
    interruptible: input.interruptible ?? inferredTier === 1,
    area: input.area ?? null,
    energy_level: input.energy_level ?? null,
    waiting_on: input.waiting_on?.trim() ? input.waiting_on.trim() : null,
    depends_on_task_id: input.depends_on_task_id ?? null,
    complexity_tier: inferredTier,
    logged_minutes: clampLoggedMinutes(0, input.logged_minutes ?? 0),
    aim_id: parentTaskId === null ? (input.aim_id ?? null) : null,
  };

  const v2Insert = await supabase
    .from('life_tasks')
    .insert(v2Row)
    .select(TASK_V2_COLUMNS)
    .single();
  const insertResult = isMissingColumnError(v2Insert.error)
    ? await supabase
        .from('life_tasks')
        .insert(baseRow)
        .select(TASK_COLUMNS)
        .single()
    : v2Insert;
  const { data, error } = insertResult;

  if (error) {
    if (error.code === '23505') {
      const { data: raced, error: racedError } = await supabase
        .from('life_tasks')
        .select(TASK_COLUMNS)
        .eq('id', input.id)
        .eq('user_id', userId)
        .is('deleted_at', null)
        .maybeSingle();
      if (racedError) throw racedError;
      if (raced) return { task: raced as LifeTaskRow, created: false };
      throw new LifeApiError('CONFLICT', 'Задачу з таким ідентифікатором уже створено', 409);
    }
    throw error;
  }

  return { task: data as LifeTaskRow, created: true };
}

export async function updateTask(
  supabase: LifeSupabase,
  userId: string,
  id: string,
  input: TaskUpdateInput,
): Promise<{ task: LifeTaskRow; next_task: LifeTaskRow | null }> {
  if (input.postponement_review) {
    const { count, reason } = input.postponement_review;
    const { data, error } = await supabase.from('life_tasks')
      .update({ postponement_reason: reason })
      .eq('id', id)
      .eq('user_id', userId)
      .eq('status', 'todo')
      .eq('priority', 3)
      .eq('postponement_count', count)
      .is('deleted_at', null)
      .select(TASK_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new LifeApiError('STALE_POSTPONEMENT', 'Задача змінилася. Онови її та спробуй ще раз.', 409);
    return { task: data as LifeTaskRow, next_task: null };
  }

  const existing = await getOwnedTask(supabase, userId, id);
  const now = new Date().toISOString();
  const prevStatus = existing.status;
  const patch: Record<string, unknown> = {};

  const has = (key: keyof TaskUpdateInput): boolean =>
    Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined;

  if (has('title')) patch.title = input.title;
  if (has('notes')) patch.notes = input.notes ?? null;
  if (has('priority')) patch.priority = input.priority;
  if (has('remind_at')) patch.remind_at = input.remind_at ?? null;
  if (has('due_date')) patch.due_date = input.due_date ?? null;
  if (has('sort_order')) patch.sort_order = input.sort_order;

  const v2Patch: Record<string, unknown> = {};
  if (has('estimated_minutes')) v2Patch.estimated_minutes = input.estimated_minutes ?? null;
  if (has('interruptible')) v2Patch.interruptible = input.interruptible ?? false;
  if (has('area')) v2Patch.area = input.area ?? null;
  if (has('energy_level')) v2Patch.energy_level = input.energy_level ?? null;
  if (has('waiting_on')) v2Patch.waiting_on = input.waiting_on?.trim() ? input.waiting_on.trim() : null;
  if (has('depends_on_task_id')) {
    const depId = input.depends_on_task_id ?? null;
    if (depId) await assertValidDependency(supabase, userId, depId, id);
    v2Patch.depends_on_task_id = depId;
  }
  if (has('complexity_tier')) v2Patch.complexity_tier = input.complexity_tier;
  if (has('logged_minutes')) v2Patch.logged_minutes = clampLoggedMinutes(0, input.logged_minutes ?? 0);
  if (has('aim_id')) v2Patch.aim_id = input.aim_id ?? null;

  const hasParent = has('parent_task_id');
  const hasProject = has('project_id');
  let projectOverriddenByParent = false;

  if (hasParent) {
    const parentInput = input.parent_task_id ?? null;
    if (parentInput === null) {
      patch.parent_task_id = null;
    } else if (parentInput !== existing.parent_task_id) {
      // Only a genuinely new parent is validated and inherited; a supplied parent
      // equal to existing.parent_task_id is treated as unchanged below.
      const parent = await assertValidParent(supabase, userId, parentInput, id);
      const { count: childrenCount, error: childrenError } = await supabase
        .from('life_tasks')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('parent_task_id', id)
        .is('deleted_at', null);
      if (childrenError) throw childrenError;
      if ((childrenCount ?? 0) > 0) {
        throw new LifeApiError('VALIDATION_ERROR', 'Задача з підзадачами не може бути підзадачею', 400, {
          parent_task_id: 'Не можна зробити підзадачею задачу з підзадачами',
        });
      }
      patch.parent_task_id = parent.id;
      patch.project_id = parent.project_id;
      projectOverriddenByParent = true;
    }
  }

  const remainsSubtask =
    patch.parent_task_id !== undefined
      ? patch.parent_task_id !== null
      : existing.parent_task_id !== null;

  if (remainsSubtask) {
    if (has('aim_id') && input.aim_id !== null) {
      throw new LifeApiError('VALIDATION_ERROR', 'Підзадача не може напряму привʼязуватись до цілі', 400, {
        aim_id: 'Привʼяжи до цілі головну задачу, а не підзадачу',
      });
    }
    if (patch.parent_task_id !== undefined && patch.parent_task_id !== null && existing.aim_id) {
      v2Patch.aim_id = null;
    }
  } else if (has('aim_id') && input.aim_id !== null && input.aim_id !== undefined) {
    await assertOwnedAim(supabase, userId, input.aim_id);
  }

  if (hasProject && !projectOverriddenByParent && remainsSubtask) {
    const requestedProject = input.project_id ?? null;
    if (requestedProject !== existing.project_id) {
      throw new LifeApiError('VALIDATION_ERROR', 'Підзадача успадковує проєкт батька', 400, {
        project_id: 'Підзадача успадковує проєкт батька',
      });
    }
  }

  if (hasProject && !projectOverriddenByParent) {
    const requestedProject = input.project_id ?? null;
    if (requestedProject !== existing.project_id) {
      if (requestedProject !== null) await assertActiveProject(supabase, userId, requestedProject);
      patch.project_id = requestedProject;
    }
  }

  const start = has('scheduled_start') ? (input.scheduled_start ?? null) : existing.scheduled_start;
  const end = has('scheduled_end') ? (input.scheduled_end ?? null) : existing.scheduled_end;
  assertTimeBlock(start, end);
  if (has('scheduled_start')) patch.scheduled_start = start;
  if (has('scheduled_end')) patch.scheduled_end = end;

  const due = has('due_date') ? (input.due_date ?? null) : existing.due_date;
  let effectiveRule: RecurrenceRule | null = existing.recurrence_rule;

  if (has('recurrence_rule')) {
    const ruleInput = (input.recurrence_rule ?? null) as RecurrenceRule | null;
    effectiveRule = ruleInput;
    if (ruleInput === null) {
      patch.recurrence_rule = null;
      patch.recurrence_anchor_date = null;
    } else {
      if (!due) {
        throw new LifeApiError('VALIDATION_ERROR', 'Для повторення потрібна дата виконання', 400, {
          due_date: 'Вкажіть дату для повторюваної задачі',
        });
      }
      if (existing.recurrence_rule !== null) {
        patch.recurrence_rule = ruleInput;
        patch.recurrence_anchor_date = existing.recurrence_anchor_date ?? due;
        patch.recurrence_series_id = existing.recurrence_series_id ?? existing.id;
      } else {
        patch.recurrence_rule = ruleInput;
        patch.recurrence_anchor_date = due;
        patch.recurrence_series_id = existing.id;
      }
    }
  } else if (has('due_date') && due === null && existing.recurrence_rule !== null) {
    throw new LifeApiError('VALIDATION_ERROR', 'Приберіть повторення перед очищенням дати', 400, {
      due_date: 'Приберіть повторення перед очищенням дати',
    });
  }

  const requestedStatus = has('status') ? input.status : undefined;
  const nextStatus = requestedStatus ?? existing.status;
  if (requestedStatus !== undefined) {
    if (requestedStatus === 'done') {
      if (existing.status !== 'done' || !existing.completed_at) {
        patch.completed_at = now;
      }
    } else {
      patch.completed_at = null;
    }
    patch.status = requestedStatus;
  }

  patch.updated_at = now;

  const v2Update = await supabase
    .from('life_tasks')
    .update({ ...patch, ...v2Patch })
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .select(TASK_V2_COLUMNS)
    .single();
  const updateResult = isMissingColumnError(v2Update.error)
    ? await supabase
        .from('life_tasks')
        .update(patch)
        .eq('id', id)
        .eq('user_id', userId)
        .is('deleted_at', null)
        .select(TASK_COLUMNS)
        .single()
    : v2Update;
  if (updateResult.error) throw updateResult.error;
  const updated = updateResult.data as unknown as LifeTaskRow;

  let nextTask: LifeTaskRow | null = null;
  // Binding contract: the next occurrence is generated only on the actual
  // todo -> done transition (cancelled -> done and done -> done generate nothing).
  const shouldGenerate = prevStatus === 'todo' && nextStatus === 'done';
  const effectiveDue = updated.due_date;
  const effectiveAnchor = updated.recurrence_anchor_date;
  const effectiveSeries = updated.recurrence_series_id ?? updated.id;

  if (shouldGenerate && effectiveRule && effectiveDue && effectiveAnchor) {
    const nextDue = nextTaskDueDate(effectiveDue, effectiveAnchor, effectiveRule);

    const { data: duplicate, error: duplicateError } = await supabase
      .from('life_tasks')
      .select('id')
      .eq('user_id', userId)
      .eq('recurrence_series_id', effectiveSeries)
      .eq('due_date', nextDue)
      .eq('status', 'todo')
      .is('deleted_at', null)
      .maybeSingle();
    if (duplicateError) throw duplicateError;

    if (!duplicate) {
      const nextPayload = buildNextRecurringTaskRow({
        updated,
        userId,
        nextDue,
        effectiveRule,
        effectiveSeries,
        effectiveAnchor,
        now,
      });
      const v2NextRes = await supabase
        .from('life_tasks')
        .insert(nextPayload.v2Row)
        .select(TASK_V2_COLUMNS)
        .single();
      const { data: nextData, error: nextError } = isMissingColumnError(v2NextRes.error)
        ? await supabase
            .from('life_tasks')
            .insert(nextPayload.baseRow)
            .select(TASK_COLUMNS)
            .single()
        : v2NextRes;

      if (nextError) {
        if (nextError.code !== '23505') throw nextError;
      } else {
        nextTask = nextData as unknown as LifeTaskRow;
      }
    }
  }

  return { task: updated, next_task: nextTask };
}

async function assertOwnedAim(
  supabase: LifeSupabase,
  userId: string,
  aimId: string,
): Promise<void> {
  const { data, error } = await supabase
    .from('life_aims')
    .select('id')
    .eq('id', aimId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error?.code === '42P01' || error?.code === 'PGRST205') return;
  if (error) throw error;
  if (!data) {
    throw new LifeApiError('VALIDATION_ERROR', 'Обрану ціль не знайдено', 400, {
      aim_id: 'Обрану ціль не знайдено',
    });
  }
}

export function buildNextRecurringTaskRow(input: {
  updated: LifeTaskRow;
  userId: string;
  nextDue: string;
  effectiveRule: RecurrenceRule;
  effectiveSeries: string;
  effectiveAnchor: string;
  now: string;
}) {
  const { updated, userId, nextDue, effectiveRule, effectiveSeries, effectiveAnchor, now } = input;
  const baseRow = {
    id: crypto.randomUUID(),
    user_id: userId,
    project_id: updated.project_id,
    parent_task_id: updated.parent_task_id,
    title: updated.title,
    notes: updated.notes,
    status: 'todo' as const,
    priority: updated.priority,
    due_date: nextDue,
    remind_at: null,
    scheduled_start: null,
    scheduled_end: null,
    recurrence_rule: effectiveRule,
    recurrence_series_id: effectiveSeries,
    recurrence_anchor_date: effectiveAnchor,
    completed_at: null,
    sort_order: updated.sort_order,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  };
  const v2Row = {
    ...baseRow,
    estimated_minutes: updated.estimated_minutes ?? null,
    interruptible: updated.interruptible ?? false,
    area: updated.area ?? null,
    energy_level: updated.energy_level ?? null,
    waiting_on: null,
    depends_on_task_id: null,
    complexity_tier: updated.complexity_tier ?? 2,
    logged_minutes: 0,
    aim_id: updated.parent_task_id === null ? (updated.aim_id ?? null) : null,
  };
  return { baseRow, v2Row };
}

export async function logTaskMinutes(
  supabase: LifeSupabase,
  userId: string,
  id: string,
  deltaMinutes: number,
): Promise<{ task: LifeTaskRow; appliedDelta: number }> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const existing = await getOwnedTask(supabase, userId, id);
    const prevLogged = existing.logged_minutes ?? 0;
    const { nextLogged, appliedDelta } = computeAppliedMinutesDelta(prevLogged, deltaMinutes);
    if (appliedDelta === 0) {
      return { task: existing, appliedDelta: 0 };
    }
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('life_tasks')
      .update({ logged_minutes: nextLogged, updated_at: now })
      .eq('id', id)
      .eq('user_id', userId)
      .eq('logged_minutes', prevLogged)
      .is('deleted_at', null)
      .select(TASK_V2_COLUMNS)
      .maybeSingle();
    if (isMissingColumnError(error)) {
      throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію трекінгу часу задач', 503);
    }
    if (error) throw error;
    if (data) {
      return { task: data as unknown as LifeTaskRow, appliedDelta };
    }
  }
  throw new LifeApiError('CONFLICT', 'Час задачі щойно оновився в іншій вкладці. Спробуй ще раз.', 409);
}

export async function deleteTask(supabase: LifeSupabase, userId: string, id: string): Promise<void> {
  await getOwnedTask(supabase, userId, id);
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('life_tasks')
    .update({ deleted_at: now, updated_at: now })
    .eq('user_id', userId)
    .or(`id.eq.${id},parent_task_id.eq.${id}`)
    .is('deleted_at', null);
  if (error) throw error;
}
