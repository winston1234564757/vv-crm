import { createHash } from 'node:crypto';
import { z } from 'zod';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import { formatMinor } from '@/lib/life/domain/money';
import type {
  JorvisActionItem,
  JorvisActionProposal,
  JorvisArea,
  JorvisMemoryCategory,
} from './types';

const VALID_AREAS: readonly JorvisArea[] = [
  'personal',
  'finance',
  'shop',
  'health',
  'kitchen',
  'car',
  'home',
  'people',
  'growth',
];

const AREA_SET = new Set<string>(VALID_AREAS);

export function normalizeJorvisArea(raw: unknown, fallback: JorvisArea = 'personal'): JorvisArea {
  if (typeof raw !== 'string') return fallback;
  const key = raw.trim().toLowerCase();
  if (key === 'money') return 'finance';
  if (AREA_SET.has(key)) return key as JorvisArea;
  return fallback;
}

/**
 * Generates a deterministic valid RFC-4122 UUID v4 from any seed string so that
 * re-applying the same proposal action hits the idempotent existing row in Supabase.
 */
export function deterministicUuidFromSeed(seed: string): string {
  const bytes = createHash('sha256').update(seed).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant RFC 4122
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

const isoDateOpt = z
  .string()
  .trim()
  .refine(isValidIsoDate, 'Некоректна дата YYYY-MM-DD')
  .nullable()
  .optional();

const tierSchema = z
  .union([z.literal(1), z.literal(2), z.literal(3)])
  .optional()
  .default(2);

const prioritySchema = z
  .union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)])
  .optional()
  .default(1);

const areaOpt = z
  .string()
  .optional()
  .transform((v) => (v ? normalizeJorvisArea(v) : undefined));

const areaReq = z
  .string()
  .optional()
  .transform((v) => normalizeJorvisArea(v, 'personal'));

const memoryCatSchema = z.enum(['pattern', 'excuse', 'strength', 'commitment', 'preference']);

const dayModeSchema = z.enum(['steady', 'shop', 'deep', 'heavy_shift', 'rest']);

const rawCreateDreamSchema = z.object({
  type: z.literal('create_dream'),
  ref_id: z.string().trim().min(1).max(60).optional(),
  title: z.string().trim().min(1).max(150),
  area: areaReq,
  horizon_years: z
    .union([z.literal(1), z.literal(3), z.literal(5), z.literal(10)])
    .optional()
    .default(3),
  complexity_tier: tierSchema,
  description: z.string().trim().max(1500).optional(),
  motivation: z.string().trim().max(1500).optional(),
  estimated_cost_minor: z.number().int().nonnegative().nullable().optional(),
  obstacle: z.string().trim().max(600).optional(),
  if_then_plan: z.string().trim().max(600).optional(),
});

const rawCreateGoalSchema = z.object({
  type: z.literal('create_goal'),
  ref_id: z.string().trim().min(1).max(60).optional(),
  parent_ref_id: z.string().trim().min(1).max(60).optional(),
  parent_id: z.uuid().optional(),
  title: z.string().trim().min(1).max(150),
  area: areaReq,
  sprint_weeks: z
    .union([z.literal(4), z.literal(12), z.literal(52)])
    .optional()
    .default(12),
  complexity_tier: tierSchema,
  target_date: isoDateOpt,
  target_value: z.number().nonnegative().nullable().optional(),
  unit: z.string().trim().max(24).optional(),
  description: z.string().trim().max(1500).optional(),
  obstacle: z.string().trim().max(600).optional(),
  if_then_plan: z.string().trim().max(600).optional(),
});

const rawCreateProjectSchema = z.object({
  type: z.literal('create_project'),
  ref_id: z.string().trim().min(1).max(60).optional(),
  aim_ref_id: z.string().trim().min(1).max(60).optional(),
  aim_id: z.uuid().optional(),
  name: z.string().trim().min(1).max(120),
  area: areaReq,
  complexity_tier: tierSchema,
  description: z.string().trim().max(1500).optional(),
  expected_result: z.string().trim().max(600).optional(),
});

const rawCreateTaskSchema = z.object({
  type: z.literal('create_task'),
  ref_id: z.string().trim().min(1).max(60).optional(),
  project_ref_id: z.string().trim().min(1).max(60).optional(),
  project_id: z.uuid().optional(),
  aim_ref_id: z.string().trim().min(1).max(60).optional(),
  aim_id: z.uuid().optional(),
  title: z.string().trim().min(1).max(200),
  area: areaOpt,
  priority: prioritySchema,
  due_date: isoDateOpt,
  estimated_minutes: z.number().int().min(1).max(1440).nullable().optional(),
  complexity_tier: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  interruptible: z.boolean().optional(),
  notes: z.string().trim().max(2000).optional(),
  subtasks: z.array(z.string().trim().min(1).max(180)).max(12).optional(),
});

const rawUpdateTaskSchema = z.object({
  type: z.literal('update_task'),
  task_id: z.uuid(),
  title: z.string().trim().min(1).max(200).optional(),
  due_date: isoDateOpt,
  priority: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).optional(),
  status: z.enum(['todo', 'done']).optional(),
  estimated_minutes: z.number().int().min(1).max(1440).nullable().optional(),
  add_minutes: z.number().int().min(1).max(480).optional(),
});

const rawCreateTaskTemplateSchema = z.object({
  type: z.literal('create_task_template'),
  title: z.string().trim().min(1).max(150),
  area: areaOpt,
  estimated_minutes: z.number().int().min(1).max(20).optional().default(15),
  complexity_tier: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional().default(1),
  interruptible: z.boolean().optional().default(true),
  steps: z.array(z.string().trim().min(1).max(180)).max(15).optional(),
  preferred_modes: z.array(dayModeSchema).min(1).max(5).optional(),
});

const rawCreateHabitSchema = z.object({
  type: z.literal('create_habit'),
  title: z.string().trim().min(1).max(150),
  area: areaReq,
  kind: z.enum(['boolean', 'count', 'duration', 'limit']).optional().default('boolean'),
  complexity_tier: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional().default(2),
  weekly_target: z.number().int().min(1).max(7).optional().default(5),
  mini_label: z.string().trim().max(120).optional(),
  plus_label: z.string().trim().max(120).optional(),
  elite_label: z.string().trim().max(120).optional(),
  target_value: z.number().nonnegative().nullable().optional(),
  unit: z.string().trim().max(24).optional(),
  cost_per_unit_minor: z.number().int().nonnegative().nullable().optional(),
  linked_aim_ref_id: z.string().trim().min(1).max(60).optional(),
  linked_aim_id: z.uuid().optional(),
});

const rawCreateAreaEntitySchema = z.object({
  type: z.literal('create_area_entity'),
  ref_id: z.string().trim().min(1).max(60).optional(),
  area: areaReq,
  kind: z.enum(['person', 'vehicle', 'household', 'recipe', 'skill']),
  title: z.string().trim().min(1).max(150),
  notes: z.string().trim().max(2000).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const rawCreateAreaEventSchema = z.object({
  type: z.literal('create_area_event'),
  area: areaReq,
  kind: z.string().trim().min(1).max(32),
  entity_ref_id: z.string().trim().min(1).max(60).optional(),
  entity_id: z.uuid().optional(),
  project_ref_id: z.string().trim().min(1).max(60).optional(),
  project_id: z.uuid().optional(),
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().max(3000).optional(),
  occurred_on: isoDateOpt,
  due_date: isoDateOpt,
  estimate_minor: z.number().int().nonnegative().nullable().optional(),
});

const rawCreateJournalEntrySchema = z.object({
  type: z.literal('create_journal_entry'),
  kind: z.enum(['thought', 'note', 'diary', 'win', 'experiment']).optional().default('note'),
  title: z.string().trim().min(1).max(160),
  text: z.string().trim().max(4000).optional().default(''),
  area: areaOpt,
  hypothesis: z.string().trim().max(600).optional(),
});

const rawCreateDayRuleSchema = z.object({
  type: z.literal('create_day_rule'),
  title: z.string().trim().min(1).max(120),
  trigger: z.enum(['morning', 'workday', 'weekend', 'evening']).optional().default('morning'),
  sleepUnderMinutes: z.number().int().min(60).max(900).nullable().optional(),
  overdueTasksGte: z.number().int().min(1).max(200).nullable().optional(),
  freeMoneyUnderMinor: z.number().int().min(0).max(1000000000).nullable().optional(),
  heavyShift: z.boolean().optional(),
  recommendMode: dayModeSchema.optional().default('steady'),
  habitTier: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional().default(2),
  message: z.string().trim().max(240).optional().default(''),
});

const rawCreateTransactionSchema = z.object({
  type: z.literal('create_transaction'),
  kind: z.enum(['expense', 'income']),
  amount_minor: z.number().int().positive('Сума має бути більшою за 0 у копійках').max(1_000_000_000),
  account_id: z.uuid().optional(),
  account_name: z.string().trim().max(80).optional(),
  category_name: z.string().trim().min(1).max(80),
  occurred_on: isoDateOpt,
  note: z.string().trim().max(300).optional(),
});

const rawSaveMemorySchema = z.object({
  type: z.literal('save_memory'),
  category: memoryCatSchema,
  fact: z.string().trim().min(3).max(400),
  evidence: z.string().trim().max(400).optional(),
  importance: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional().default(3),
  pinned: z.boolean().optional().default(false),
});

const ACTION_ORDER: Record<JorvisActionItem['type'], number> = {
  create_dream: 1,
  create_goal: 2,
  create_project: 3,
  create_area_entity: 4,
  create_task: 5,
  update_task: 6,
  create_task_template: 7,
  create_habit: 8,
  create_area_event: 9,
  create_journal_entry: 10,
  create_day_rule: 11,
  create_transaction: 12,
  save_memory: 13,
};

export function sortActionsTopologically(actions: readonly JorvisActionItem[]): JorvisActionItem[] {
  return [...actions].sort((a, b) => ACTION_ORDER[a.type] - ACTION_ORDER[b.type]);
}

function parseSingleAction(
  raw: unknown,
  index: number,
  today: string,
): JorvisActionItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = `act-${index + 1}`;

  switch (obj.type) {
    case 'create_dream': {
      const parsed = rawCreateDreamSchema.safeParse(obj);
      if (!parsed.success) return null;
      const d = parsed.data;
      return {
        id,
        type: 'create_dream',
        label: `Мрія · ${d.title}`,
        summary: `Горизонт ${d.horizon_years} р.${d.estimated_cost_minor ? ` · ${formatMinor(d.estimated_cost_minor)}` : ''}`,
        area: d.area,
        ref_id: d.ref_id,
        payload: {
          ref_id: d.ref_id,
          title: d.title,
          area: d.area,
          horizon_years: d.horizon_years,
          complexity_tier: d.complexity_tier,
          description: d.description,
          motivation: d.motivation,
          estimated_cost_minor: d.estimated_cost_minor ?? null,
          obstacle: d.obstacle,
          if_then_plan: d.if_then_plan,
        },
      };
    }
    case 'create_goal': {
      const parsed = rawCreateGoalSchema.safeParse(obj);
      if (!parsed.success) return null;
      const g = parsed.data;
      return {
        id,
        type: 'create_goal',
        label: `Ціль · ${g.title}`,
        summary: `Спринт ${g.sprint_weeks} тиж.${g.target_value ? ` · ${g.target_value} ${g.unit ?? ''}`.trim() : ''}`,
        area: g.area,
        ref_id: g.ref_id,
        payload: {
          ref_id: g.ref_id,
          parent_ref_id: g.parent_ref_id,
          parent_id: g.parent_id,
          title: g.title,
          area: g.area,
          sprint_weeks: g.sprint_weeks,
          complexity_tier: g.complexity_tier,
          target_date: g.target_date ?? null,
          target_value: g.target_value ?? null,
          unit: g.unit,
          description: g.description,
          obstacle: g.obstacle,
          if_then_plan: g.if_then_plan,
        },
      };
    }
    case 'create_project': {
      const parsed = rawCreateProjectSchema.safeParse(obj);
      if (!parsed.success) return null;
      const p = parsed.data;
      return {
        id,
        type: 'create_project',
        label: `Проєкт · ${p.name}`,
        summary: p.expected_result || p.description || `Рівень ${p.complexity_tier}`,
        area: p.area,
        ref_id: p.ref_id,
        payload: {
          ref_id: p.ref_id,
          aim_ref_id: p.aim_ref_id,
          aim_id: p.aim_id,
          name: p.name,
          area: p.area,
          complexity_tier: p.complexity_tier,
          description: p.description,
          expected_result: p.expected_result,
        },
      };
    }
    case 'create_task': {
      const parsed = rawCreateTaskSchema.safeParse(obj);
      if (!parsed.success) return null;
      const t = parsed.data;
      const inferredTier: 1 | 2 | 3 =
        t.complexity_tier ??
        (t.estimated_minutes != null && t.estimated_minutes >= 120
          ? 3
          : t.estimated_minutes != null && t.estimated_minutes <= 20
            ? 1
            : 2);
      const interruptible = t.interruptible ?? inferredTier === 1;
      const meta: string[] = [];
      if (t.due_date) meta.push(`до ${t.due_date}`);
      if (t.estimated_minutes) meta.push(`${t.estimated_minutes} хв`);
      if (t.subtasks && t.subtasks.length > 0) meta.push(`${t.subtasks.length} підзадач`);
      return {
        id,
        type: 'create_task',
        label: `Задача · ${t.title}`,
        summary: meta.join(' · ') || `Пріоритет P${t.priority}`,
        area: t.area,
        ref_id: t.ref_id,
        payload: {
          ref_id: t.ref_id,
          project_ref_id: t.project_ref_id,
          project_id: t.project_id,
          aim_ref_id: t.aim_ref_id,
          aim_id: t.aim_id,
          title: t.title,
          area: t.area,
          priority: t.priority,
          due_date: t.due_date ?? null,
          estimated_minutes: t.estimated_minutes ?? null,
          complexity_tier: inferredTier,
          interruptible,
          notes: t.notes,
          subtasks: t.subtasks,
        },
      };
    }
    case 'update_task': {
      const parsed = rawUpdateTaskSchema.safeParse(obj);
      if (!parsed.success) return null;
      const u = parsed.data;
      const parts: string[] = [];
      if (u.status === 'done') parts.push('позначити виконаною');
      if (u.due_date !== undefined) parts.push(u.due_date ? `дата → ${u.due_date}` : 'зняти дату');
      if (u.priority !== undefined) parts.push(`P${u.priority}`);
      if (u.add_minutes) parts.push(`+${u.add_minutes} хв`);
      return {
        id,
        type: 'update_task',
        label: `Оновити задачу${u.title ? ` · ${u.title}` : ''}`,
        summary: parts.join(' · ') || 'Оновлення полів задачі',
        payload: {
          task_id: u.task_id,
          title: u.title,
          due_date: u.due_date,
          priority: u.priority,
          status: u.status,
          estimated_minutes: u.estimated_minutes,
          add_minutes: u.add_minutes,
        },
      };
    }
    case 'create_task_template': {
      const parsed = rawCreateTaskTemplateSchema.safeParse(obj);
      if (!parsed.success) return null;
      const tpl = parsed.data;
      return {
        id,
        type: 'create_task_template',
        label: `Шаблон ≤20 хв · ${tpl.title}`,
        summary: `${tpl.estimated_minutes} хв · між клієнтами`,
        area: tpl.area,
        payload: {
          title: tpl.title,
          area: tpl.area,
          estimated_minutes: tpl.estimated_minutes,
          complexity_tier: tpl.complexity_tier,
          interruptible: tpl.interruptible,
          steps: tpl.steps,
          preferred_modes: tpl.preferred_modes,
        },
      };
    }
    case 'create_habit': {
      const parsed = rawCreateHabitSchema.safeParse(obj);
      if (!parsed.success) return null;
      const h = parsed.data;
      const tiers = [h.mini_label, h.plus_label, h.elite_label].filter(Boolean).join(' / ');
      return {
        id,
        type: 'create_habit',
        label: `Звичка · ${h.title}`,
        summary: `${h.weekly_target}×/тиж.${tiers ? ` · ${tiers}` : ''}`,
        area: h.area,
        payload: {
          title: h.title,
          area: h.area,
          kind: h.kind,
          complexity_tier: h.complexity_tier,
          weekly_target: h.weekly_target,
          mini_label: h.mini_label,
          plus_label: h.plus_label,
          elite_label: h.elite_label,
          target_value: h.target_value ?? null,
          unit: h.unit,
          cost_per_unit_minor: h.cost_per_unit_minor ?? null,
          linked_aim_ref_id: h.linked_aim_ref_id,
          linked_aim_id: h.linked_aim_id,
        },
      };
    }
    case 'create_area_entity': {
      const parsed = rawCreateAreaEntitySchema.safeParse(obj);
      if (!parsed.success) return null;
      const e = parsed.data;
      return {
        id,
        type: 'create_area_entity',
        label: `Картка сфери · ${e.title}`,
        summary: `${e.area} · ${e.kind}`,
        area: e.area,
        ref_id: e.ref_id,
        payload: {
          ref_id: e.ref_id,
          area: e.area,
          kind: e.kind,
          title: e.title,
          notes: e.notes,
          metadata: e.metadata,
        },
      };
    }
    case 'create_area_event': {
      const parsed = rawCreateAreaEventSchema.safeParse(obj);
      if (!parsed.success) return null;
      const ev = parsed.data;
      return {
        id,
        type: 'create_area_event',
        label: `Подія сфери · ${ev.title}`,
        summary: `${ev.area} · ${ev.occurred_on ?? today}${ev.estimate_minor ? ` · ${formatMinor(ev.estimate_minor)}` : ''}`,
        area: ev.area,
        payload: {
          area: ev.area,
          kind: ev.kind,
          entity_ref_id: ev.entity_ref_id,
          entity_id: ev.entity_id,
          project_ref_id: ev.project_ref_id,
          project_id: ev.project_id,
          title: ev.title,
          body: ev.body,
          occurred_on: ev.occurred_on ?? today,
          due_date: ev.due_date ?? null,
          estimate_minor: ev.estimate_minor ?? null,
        },
      };
    }
    case 'create_journal_entry': {
      const parsed = rawCreateJournalEntrySchema.safeParse(obj);
      if (!parsed.success) return null;
      const j = parsed.data;
      const kindLabel: Record<typeof j.kind, string> = {
        thought: 'У Вхідні',
        note: 'Нотатка',
        diary: 'Щоденник',
        win: 'Перемога',
        experiment: 'Експеримент',
      };
      return {
        id,
        type: 'create_journal_entry',
        label: `${kindLabel[j.kind]} · ${j.title}`,
        summary: j.text.slice(0, 100) || kindLabel[j.kind],
        area: j.area,
        payload: {
          kind: j.kind,
          title: j.title,
          text: j.text,
          area: j.area,
          hypothesis: j.hypothesis,
        },
      };
    }
    case 'create_day_rule': {
      const parsed = rawCreateDayRuleSchema.safeParse(obj);
      if (!parsed.success) return null;
      const r = parsed.data;
      return {
        id,
        type: 'create_day_rule',
        label: `Правило дня · ${r.title}`,
        summary: `${r.trigger} → режим ${r.recommendMode} · звички T${r.habitTier}`,
        payload: {
          title: r.title,
          trigger: r.trigger,
          sleepUnderMinutes: r.sleepUnderMinutes ?? null,
          overdueTasksGte: r.overdueTasksGte ?? null,
          freeMoneyUnderMinor: r.freeMoneyUnderMinor ?? null,
          heavyShift: r.heavyShift,
          recommendMode: r.recommendMode,
          habitTier: r.habitTier,
          message: r.message,
        },
      };
    }
    case 'create_transaction': {
      const parsed = rawCreateTransactionSchema.safeParse(obj);
      if (!parsed.success) return null;
      const tx = parsed.data;
      const sign = tx.kind === 'expense' ? '−' : '+';
      return {
        id,
        type: 'create_transaction',
        label: `${tx.kind === 'expense' ? 'Витрата' : 'Дохід'} · ${sign}${formatMinor(tx.amount_minor)}`,
        summary: `${tx.category_name}${tx.note ? ` · ${tx.note}` : ''} · ${tx.occurred_on ?? today}`,
        area: 'finance',
        isMoney: true,
        payload: {
          kind: tx.kind,
          amount_minor: tx.amount_minor,
          account_id: tx.account_id,
          account_name: tx.account_name,
          category_name: tx.category_name,
          occurred_on: tx.occurred_on ?? today,
          note: tx.note,
        },
      };
    }
    case 'save_memory': {
      const parsed = rawSaveMemorySchema.safeParse(obj);
      if (!parsed.success) return null;
      const m = parsed.data;
      const catNames: Record<JorvisMemoryCategory, string> = {
        pattern: 'Патерн',
        excuse: 'Відмазка',
        strength: 'Сильна сторона',
        commitment: 'Обіцянка',
        preference: 'Правило',
      };
      return {
        id,
        type: 'save_memory',
        label: `Запам’ятати (${catNames[m.category]})`,
        summary: m.fact,
        payload: {
          category: m.category,
          fact: m.fact,
          evidence: m.evidence,
          importance: m.importance,
          pinned: m.pinned,
        },
      };
    }
    default:
      return null;
  }
}

export function normalizeProposalFromToolArgs(
  rawArgs: unknown,
  today: string,
  proposalId?: string,
): JorvisActionProposal | null {
  if (!rawArgs || typeof rawArgs !== 'object') return null;
  const obj = rawArgs as Record<string, unknown>;
  const rawActions = Array.isArray(obj.actions) ? obj.actions : [];
  if (rawActions.length === 0) return null;

  const parsedActions: JorvisActionItem[] = [];
  for (let i = 0; i < Math.min(rawActions.length, 25); i += 1) {
    const item = parseSingleAction(rawActions[i], i, today);
    if (item) parsedActions.push(item);
  }
  if (parsedActions.length === 0) return null;

  const title =
    typeof obj.title === 'string' && obj.title.trim().length > 0
      ? obj.title.trim().slice(0, 140)
      : 'План дій від Джорвіса';
  const summary =
    typeof obj.summary === 'string' && obj.summary.trim().length > 0
      ? obj.summary.trim().slice(0, 300)
      : `Підготовлено дій: ${parsedActions.length}`;

  const sorted = sortActionsTopologically(parsedActions).map((item, idx) => ({
    ...item,
    id: `act-${idx + 1}`,
  }));

  return {
    id: proposalId ?? crypto.randomUUID(),
    title,
    summary,
    actions: sorted,
  };
}
