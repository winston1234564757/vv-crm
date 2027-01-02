import { LifeApiError } from '@/lib/life/api/response';
import { createAim, listAimsWithLinks, setAimProjects } from '@/lib/life/services/aims';
import { createAreaEntity, createAreaEvent } from '@/lib/life/services/areas';
import {
  createCategory,
  createTransaction,
  listAccounts,
  listCategories,
} from '@/lib/life/services/finance';
import { createHabit } from '@/lib/life/services/habits';
import { planSnapshot, savePlan } from '@/lib/life/services/plan';
import { createDayRule } from '@/lib/life/services/profile-rules';
import { createProject } from '@/lib/life/services/projects';
import { createTaskTemplate } from '@/lib/life/services/task-templates';
import { createTask, logTaskMinutes, updateTask } from '@/lib/life/services/tasks';
import type { LifeSupabase } from '@/lib/life/supabase/server';
import { deterministicUuidFromSeed, sortActionsTopologically } from './proposals';
import { createAiMemory } from './store';
import type {
  CreateAreaEntityPayload,
  CreateAreaEventPayload,
  CreateDayRulePayload,
  CreateDreamPayload,
  CreateGoalPayload,
  CreateHabitPayload,
  CreateJournalEntryPayload,
  CreateProjectPayload,
  CreateTaskPayload,
  CreateTaskTemplatePayload,
  CreateTransactionPayload,
  JorvisActionItem,
  JorvisActionProposal,
  JorvisAppliedItem,
  JorvisAppliedResult,
  SaveMemoryPayload,
  UpdateTaskPayload,
} from './types';

export type ActionExecutorDeps = {
  today: string;
  timezone: string;
  createAim: (
    input: {
      id: string;
      kind: 'dream' | 'goal';
      parent_id?: string | null;
      title: string;
      area: string;
      horizon_years?: 1 | 3 | 5 | 10 | null;
      sprint_weeks?: 4 | 12 | 52 | null;
      complexity_tier?: 1 | 2 | 3;
      description?: string;
      motivation?: string;
      target_date?: string | null;
      target_value?: number | null;
      unit?: string;
      estimated_cost_minor?: number | null;
      obstacle?: string;
      if_then_plan?: string;
    },
  ) => Promise<{ id: string }>;
  createProject: (input: {
    id: string;
    name: string;
    area?: string | null;
    complexity_tier?: 1 | 2 | 3;
    passport?: Record<string, unknown> | null;
  }) => Promise<{ id: string }>;
  linkAimProject: (aimId: string, projectId: string) => Promise<void>;
  createTask: (input: {
    id: string;
    title: string;
    project_id?: string | null;
    aim_id?: string | null;
    parent_task_id?: string | null;
    area?: string | null;
    priority?: 0 | 1 | 2 | 3;
    due_date?: string | null;
    estimated_minutes?: number | null;
    complexity_tier?: 1 | 2 | 3;
    interruptible?: boolean;
    notes?: string;
  }) => Promise<{ id: string }>;
  updateTask: (id: string, patch: Omit<UpdateTaskPayload, 'task_id' | 'add_minutes'>) => Promise<{ id: string }>;
  logTaskMinutes: (id: string, deltaMinutes: number) => Promise<{ id: string }>;
  createTaskTemplate: (input: CreateTaskTemplatePayload & { id: string }) => Promise<{ id: string }>;
  createHabit: (
    input: Omit<CreateHabitPayload, 'linked_aim_ref_id'> & { id: string; linked_aim_id?: string | null },
  ) => Promise<{ id: string }>;
  createAreaEntity: (input: Omit<CreateAreaEntityPayload, 'ref_id'> & { id: string }) => Promise<{ id: string }>;
  createAreaEvent: (
    input: Omit<CreateAreaEventPayload, 'entity_ref_id' | 'project_ref_id'> & { id: string },
  ) => Promise<{ id: string }>;
  createJournalEntry: (input: CreateJournalEntryPayload & { id: string }) => Promise<{ id: string }>;
  createDayRule: (input: CreateDayRulePayload) => Promise<{ id: string }>;
  createTransaction: (input: CreateTransactionPayload & { id: string }) => Promise<{ id: string }>;
  saveMemory: (input: SaveMemoryPayload) => Promise<{ id: string }>;
};

export async function executeProposalActions(
  proposal: JorvisActionProposal,
  selectedActionIds: readonly string[],
  deps: ActionExecutorDeps,
): Promise<JorvisAppliedResult> {
  const selectedSet = new Set(selectedActionIds);
  const chosen = sortActionsTopologically(
    proposal.actions.filter((a) => selectedSet.has(a.id)),
  );

  const refMap = new Map<string, string>();
  const items: JorvisAppliedItem[] = [];

  const resolveRef = (refId?: string, directId?: string): string | null => {
    if (refId && refMap.has(refId)) return refMap.get(refId)!;
    return directId ?? null;
  };

  for (const action of chosen) {
    const stableId = deterministicUuidFromSeed(`${proposal.id}:${action.id}`);
    try {
      const result = await runSingleAction(action, stableId, refMap, resolveRef, deps);
      if (action.ref_id && result.entityId) {
        refMap.set(action.ref_id, result.entityId);
      }
      items.push(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Помилка виконання дії';
      items.push({
        actionId: action.id,
        type: action.type,
        ok: false,
        title: action.label,
        error: message,
      });
    }
  }

  const succeeded = items.filter((i) => i.ok).length;
  const failed = items.length - succeeded;

  return {
    appliedAt: new Date().toISOString(),
    items,
    succeeded,
    failed,
  };
}

async function runSingleAction(
  action: JorvisActionItem,
  stableId: string,
  refMap: Map<string, string>,
  resolveRef: (refId?: string, directId?: string) => string | null,
  deps: ActionExecutorDeps,
): Promise<JorvisAppliedItem> {
  switch (action.type) {
    case 'create_dream': {
      const p: CreateDreamPayload = action.payload;
      const created = await deps.createAim({
        id: stableId,
        kind: 'dream',
        title: p.title,
        area: p.area,
        horizon_years: p.horizon_years,
        complexity_tier: p.complexity_tier,
        description: p.description ?? '',
        motivation: p.motivation ?? '',
        estimated_cost_minor: p.estimated_cost_minor ?? null,
        obstacle: p.obstacle ?? '',
        if_then_plan: p.if_then_plan ?? '',
      });
      if (p.ref_id) refMap.set(p.ref_id, created.id);
      return {
        actionId: action.id,
        type: action.type,
        ok: true,
        entityId: created.id,
        href: '/life/plans',
        title: action.label,
      };
    }
    case 'create_goal': {
      const p: CreateGoalPayload = action.payload;
      const parentId = resolveRef(p.parent_ref_id, p.parent_id);
      const created = await deps.createAim({
        id: stableId,
        kind: 'goal',
        parent_id: parentId,
        title: p.title,
        area: p.area,
        sprint_weeks: p.sprint_weeks,
        complexity_tier: p.complexity_tier,
        target_date: p.target_date ?? null,
        target_value: p.target_value ?? null,
        unit: p.unit ?? '',
        description: p.description ?? '',
        obstacle: p.obstacle ?? '',
        if_then_plan: p.if_then_plan ?? '',
      });
      if (p.ref_id) refMap.set(p.ref_id, created.id);
      return {
        actionId: action.id,
        type: action.type,
        ok: true,
        entityId: created.id,
        href: '/life/plans',
        title: action.label,
      };
    }
    case 'create_project': {
      const p: CreateProjectPayload = action.payload;
      const passport =
        p.description || p.expected_result
          ? {
              description: p.description ?? '',
              outcome: p.expected_result ?? '',
            }
          : null;
      const created = await deps.createProject({
        id: stableId,
        name: p.name,
        area: p.area,
        complexity_tier: p.complexity_tier,
        passport,
      });
      if (p.ref_id) refMap.set(p.ref_id, created.id);
      const aimId = resolveRef(p.aim_ref_id, p.aim_id);
      if (aimId) {
        await deps.linkAimProject(aimId, created.id);
      }
      return {
        actionId: action.id,
        type: action.type,
        ok: true,
        entityId: created.id,
        href: '/life/plans',
        title: action.label,
      };
    }
    case 'create_task': {
      const p: CreateTaskPayload = action.payload;
      const projectId = resolveRef(p.project_ref_id, p.project_id);
      const aimId = resolveRef(p.aim_ref_id, p.aim_id);
      const created = await deps.createTask({
        id: stableId,
        title: p.title,
        project_id: projectId,
        aim_id: aimId,
        area: p.area ?? null,
        priority: p.priority,
        due_date: p.due_date ?? null,
        estimated_minutes: p.estimated_minutes ?? null,
        complexity_tier: p.complexity_tier,
        interruptible: p.interruptible,
        notes: p.notes ?? '',
      });
      if (p.ref_id) refMap.set(p.ref_id, created.id);
      if (p.subtasks && p.subtasks.length > 0) {
        for (let i = 0; i < p.subtasks.length; i += 1) {
          const subId = deterministicUuidFromSeed(`${stableId}:sub:${i}`);
          await deps.createTask({
            id: subId,
            title: p.subtasks[i],
            project_id: projectId,
            parent_task_id: created.id,
            area: p.area ?? null,
            priority: 1,
            complexity_tier: 1,
            interruptible: true,
          });
        }
      }
      return {
        actionId: action.id,
        type: action.type,
        ok: true,
        entityId: created.id,
        href: `/life/tasks/${created.id}`,
        title: action.label,
      };
    }
    case 'update_task': {
      const p = action.payload;
      const { task_id, add_minutes, ...rest } = p;
      const hasFields = Object.values(rest).some((v) => v !== undefined);
      if (hasFields) {
        await deps.updateTask(task_id, rest);
      }
      if (add_minutes && add_minutes > 0) {
        await deps.logTaskMinutes(task_id, add_minutes);
      }
      return {
        actionId: action.id,
        type: action.type,
        ok: true,
        entityId: task_id,
        href: `/life/tasks/${task_id}`,
        title: action.label,
      };
    }
    case 'create_task_template': {
      const created = await deps.createTaskTemplate({ ...action.payload, id: stableId });
      return {
        actionId: action.id,
        type: action.type,
        ok: true,
        entityId: created.id,
        href: '/life/tasks',
        title: action.label,
      };
    }
    case 'create_habit': {
      const { linked_aim_ref_id, ...rest } = action.payload;
      const linkedAimId = resolveRef(linked_aim_ref_id, rest.linked_aim_id);
      const created = await deps.createHabit({
        ...rest,
        id: stableId,
        linked_aim_id: linkedAimId ?? undefined,
      });
      return {
        actionId: action.id,
        type: action.type,
        ok: true,
        entityId: created.id,
        href: '/life/habits',
        title: action.label,
      };
    }
    case 'create_area_entity': {
      const { ref_id, ...rest } = action.payload;
      const created = await deps.createAreaEntity({ ...rest, id: stableId });
      if (ref_id) refMap.set(ref_id, created.id);
      return {
        actionId: action.id,
        type: action.type,
        ok: true,
        entityId: created.id,
        href: `/life/areas?area=${rest.area}`,
        title: action.label,
      };
    }
    case 'create_area_event': {
      const { entity_ref_id, project_ref_id, ...rest } = action.payload;
      const entityId = resolveRef(entity_ref_id, rest.entity_id);
      const projectId = resolveRef(project_ref_id, rest.project_id);
      const created = await deps.createAreaEvent({
        ...rest,
        id: stableId,
        entity_id: entityId ?? undefined,
        project_id: projectId ?? undefined,
      });
      return {
        actionId: action.id,
        type: action.type,
        ok: true,
        entityId: created.id,
        href: `/life/areas?area=${rest.area}`,
        title: action.label,
      };
    }
    case 'create_journal_entry': {
      const created = await deps.createJournalEntry({ ...action.payload, id: stableId });
      return {
        actionId: action.id,
        type: action.type,
        ok: true,
        entityId: created.id,
        href: action.payload.kind === 'thought' ? '/life/inbox' : '/life/notes',
        title: action.label,
      };
    }
    case 'create_day_rule': {
      const created = await deps.createDayRule(action.payload);
      return {
        actionId: action.id,
        type: action.type,
        ok: true,
        entityId: created.id,
        href: '/life/settings',
        title: action.label,
      };
    }
    case 'create_transaction': {
      const created = await deps.createTransaction({ ...action.payload, id: stableId });
      return {
        actionId: action.id,
        type: action.type,
        ok: true,
        entityId: created.id,
        href: '/life/finance',
        title: action.label,
      };
    }
    case 'save_memory': {
      const created = await deps.saveMemory(action.payload);
      return {
        actionId: action.id,
        type: action.type,
        ok: true,
        entityId: created.id,
        href: '/life/jorvis?tab=memory',
        title: action.label,
      };
    }
  }
}

export function createSupabaseActionExecutorDeps(
  supabase: LifeSupabase,
  userId: string,
  today: string,
  timezone: string,
): ActionExecutorDeps {
  return {
    today,
    timezone,
    async createAim(input) {
      const aim = await createAim(supabase, userId, {
        id: input.id,
        kind: input.kind,
        parent_id: input.parent_id ?? null,
        title: input.title,
        area: input.area as
          | 'personal'
          | 'money'
          | 'finance'
          | 'shop'
          | 'health'
          | 'kitchen'
          | 'car'
          | 'home'
          | 'people'
          | 'growth',
        horizon_years: input.horizon_years ?? null,
        sprint_weeks: input.sprint_weeks ?? null,
        complexity_tier: input.complexity_tier ?? 2,
        description: input.description ?? '',
        motivation: input.motivation ?? '',
        target_date: input.target_date ?? null,
        target_value: input.target_value ?? null,
        unit: input.unit ?? '',
        estimated_cost_minor: input.estimated_cost_minor ?? null,
        obstacle: input.obstacle ?? '',
        if_then_plan: input.if_then_plan ?? '',
      });
      return { id: aim.id };
    },
    async createProject(input) {
      const { project } = await createProject(supabase, userId, {
        id: input.id,
        name: input.name,
        area: (input.area ?? null) as
          | 'personal'
          | 'money'
          | 'finance'
          | 'shop'
          | 'health'
          | 'kitchen'
          | 'car'
          | 'home'
          | 'people'
          | 'growth'
          | null,
        complexity_tier: input.complexity_tier ?? 2,
        passport: (input.passport ?? null) as never,
      });
      return { id: project.id };
    },
    async linkAimProject(aimId, projectId) {
      const { links } = await listAimsWithLinks(supabase, userId);
      const current = links.filter((l) => l.aim_id === aimId).map((l) => l.project_id);
      if (!current.includes(projectId)) {
        await setAimProjects(supabase, userId, aimId, [...current, projectId]);
      }
    },
    async createTask(input) {
      const { task } = await createTask(supabase, userId, {
        id: input.id,
        title: input.title,
        project_id: input.project_id ?? null,
        aim_id: input.parent_task_id ? null : (input.aim_id ?? null),
        parent_task_id: input.parent_task_id ?? null,
        area: (input.area ?? null) as
          | 'personal'
          | 'money'
          | 'finance'
          | 'shop'
          | 'health'
          | 'kitchen'
          | 'car'
          | 'home'
          | 'people'
          | 'growth'
          | null,
        priority: input.priority ?? 1,
        due_date: input.due_date ?? null,
        estimated_minutes: input.estimated_minutes ?? null,
        complexity_tier: input.complexity_tier ?? 2,
        interruptible: input.interruptible ?? false,
        notes: input.notes ?? '',
      });
      return { id: task.id };
    },
    async updateTask(id, patch) {
      const { task } = await updateTask(supabase, userId, id, {
        title: patch.title,
        due_date: patch.due_date,
        priority: patch.priority,
        status: patch.status,
        estimated_minutes: patch.estimated_minutes,
      });
      return { id: task.id };
    },
    async logTaskMinutes(id, deltaMinutes) {
      const { task } = await logTaskMinutes(supabase, userId, id, deltaMinutes);
      return { id: task.id };
    },
    async createTaskTemplate(input) {
      const template = await createTaskTemplate(supabase, userId, {
        id: input.id,
        title: input.title,
        area: input.area ?? null,
        estimated_minutes: input.estimated_minutes,
        complexity_tier: input.complexity_tier,
        interruptible: input.interruptible,
        steps: input.steps ?? [],
        preferred_modes: input.preferred_modes ?? ['shop', 'steady'],
      });
      return { id: template.id };
    },
    async createHabit(input) {
      const habit = await createHabit(supabase, userId, {
        id: input.id,
        title: input.title,
        area: input.area,
        kind: input.kind,
        complexity_tier: input.complexity_tier,
        weekly_target: input.weekly_target,
        mini_label: input.mini_label ?? '',
        plus_label: input.plus_label ?? '',
        elite_label: input.elite_label ?? '',
        target_value: input.target_value ?? null,
        unit: input.unit ?? '',
        cost_per_unit_minor: input.cost_per_unit_minor ?? null,
        linked_aim_id: input.linked_aim_id ?? null,
      });
      return { id: habit.id };
    },
    async createAreaEntity(input) {
      const row = await createAreaEntity(supabase, userId, {
        id: input.id,
        area: input.area,
        kind: input.kind,
        title: input.title,
        notes: input.notes ?? '',
        metadata: input.metadata ?? {},
      });
      return { id: row.id };
    },
    async createAreaEvent(input) {
      const row = await createAreaEvent(supabase, userId, {
        id: input.id,
        area: input.area,
        kind: input.kind,
        entity_id: input.entity_id ?? null,
        project_id: input.project_id ?? null,
        title: input.title,
        body: input.body ?? '',
        occurred_on: input.occurred_on,
        due_date: input.due_date ?? null,
        estimate_minor: input.estimate_minor ?? null,
      });
      return { id: row.id };
    },
    async createJournalEntry(input) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const { revision, body } = await planSnapshot(supabase, userId);
        const existing = (body.journal ?? []).find((e) => e.id === input.id);
        if (existing) return { id: existing.id };
        const entryKind =
          input.kind === 'thought'
            ? 'thought'
            : input.kind === 'win'
              ? 'win'
              : input.kind === 'experiment'
                ? 'experiment'
                : input.kind === 'diary'
                  ? 'diary'
                  : 'note';
        const area = input.area === 'finance' ? 'money' : (input.area ?? 'personal');
        const nextEntry = {
          id: input.id,
          kind: entryKind,
          area,
          title: input.title.trim().slice(0, 140),
          text: (input.hypothesis
            ? `${input.text}\nГіпотеза: ${input.hypothesis}`
            : input.text
          )
            .trim()
            .slice(0, 1000),
          day: today,
          due: '' as const,
          archived: false,
          completed: '' as const,
        };
        try {
          await savePlan(supabase, userId, {
            revision,
            body: {
              ...body,
              journal: [nextEntry, ...(body.journal ?? [])],
            },
          });
          return { id: input.id };
        } catch (err) {
          if (attempt === 0 && err instanceof LifeApiError && err.status === 409) continue;
          throw err;
        }
      }
      throw new LifeApiError('STALE_PLAN', 'Журнал щойно оновився, спробуй ще раз', 409);
    },
    async createDayRule(input) {
      const rule = await createDayRule(supabase, userId, {
        title: input.title,
        enabled: true,
        priority: 10,
        conditions: {
          trigger: input.trigger,
          sleepUnderMinutes: input.sleepUnderMinutes ?? null,
          overdueTasksGte: input.overdueTasksGte ?? null,
          freeMoneyUnderMinor: input.freeMoneyUnderMinor ?? null,
          heavyShift: input.heavyShift,
        },
        action: {
          recommendMode: input.recommendMode,
          habitTier: input.habitTier,
          message: input.message,
        },
      });
      return { id: rule.id };
    },
    async createTransaction(input) {
      const accounts = await listAccounts(supabase, userId, false);
      if (accounts.length === 0) {
        throw new LifeApiError('NO_ACCOUNTS', 'Спочатку створи хоча б один рахунок у Фінансах', 400);
      }
      let account = input.account_id
        ? accounts.find((a) => a.id === input.account_id)
        : undefined;
      if (!account && input.account_name) {
        const needle = input.account_name.trim().toLowerCase();
        account = accounts.find((a) => a.name.toLowerCase().includes(needle));
      }
      account = account ?? accounts[0];

      const categories = await listCategories(supabase, userId, true);
      const needleCat = input.category_name.trim().toLowerCase();
      let category = categories.find(
        (c) => !c.archived_at && !c.is_system && c.kind === input.kind && c.name.toLowerCase() === needleCat,
      );
      if (!category) {
        const catId = deterministicUuidFromSeed(`cat:${userId}:${input.kind}:${needleCat}`);
        const createdCat = await createCategory(supabase, userId, {
          id: catId,
          name: input.category_name.trim(),
          kind: input.kind,
        });
        category = createdCat.category;
      }

      const { transaction } = await createTransaction(supabase, userId, {
        id: input.id,
        kind: input.kind,
        amount_minor: input.amount_minor,
        account_id: account.id,
        category_id: category.id,
        occurred_on: input.occurred_on,
        note: input.note ?? null,
      });
      return { id: transaction.id };
    },
    async saveMemory(input) {
      const mem = await createAiMemory(supabase, userId, {
        category: input.category,
        fact: input.fact,
        evidence: input.evidence ?? '',
        importance: input.importance,
        pinned: input.pinned ?? false,
      });
      return { id: mem.id };
    },
  };
}
