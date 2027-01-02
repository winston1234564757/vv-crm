import type { DayFocusMode } from './day-focus';

export type DayRuleTrigger = 'morning' | 'workday' | 'weekend' | 'evening';

export type DayRuleCondition = {
  trigger: DayRuleTrigger;
  sleepUnderMinutes?: number | null;
  overdueTasksGte?: number | null;
  freeMoneyUnderMinor?: number | null;
  heavyShift?: boolean;
};

export type DayRuleAction = {
  recommendMode: DayFocusMode;
  habitTier: 1 | 2 | 3;
  message: string;
};

export type DayRuleRow = {
  id: string;
  user_id: string;
  title: string;
  enabled: boolean;
  priority: number;
  conditions: DayRuleCondition;
  action: DayRuleAction;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type DayRuleSimContext = {
  trigger: DayRuleTrigger;
  sleepMinutes: number;
  overdueTasks: number;
  freeMoneyMinor: number;
  heavyShift: boolean;
};

export const DAY_RULE_TRIGGER_LABELS: Record<DayRuleTrigger, string> = {
  morning: 'Ранок (старт дня)',
  workday: 'Робочий день у магазині',
  weekend: 'Вихідний день',
  evening: 'Вечірній підсумок',
};

export const STARTER_DAY_RULES: readonly {
  title: string;
  priority: number;
  conditions: DayRuleCondition;
  action: DayRuleAction;
}[] = [
  {
    title: 'Недосип (< 6 год) — бережний мінімум',
    priority: 1,
    conditions: { trigger: 'morning', sleepUnderMinutes: 360 },
    action: {
      recommendMode: 'heavy_shift',
      habitTier: 1,
      message: 'Сон менше 6 год — залишаємо тільки критичне та Міні-звички, без самокритики.',
    },
  },
  {
    title: 'Важка зміна — захист енергії',
    priority: 2,
    conditions: { trigger: 'workday', heavyShift: true },
    action: {
      recommendMode: 'heavy_shift',
      habitTier: 1,
      message: 'Сьогодні важка зміна: тихий режим і 1–2 хв на базові звички.',
    },
  },
  {
    title: 'Тихий день на магазині — задачі між клієнтами',
    priority: 3,
    conditions: { trigger: 'workday', heavyShift: false },
    action: {
      recommendMode: 'shop',
      habitTier: 2,
      message: 'Працюємо короткими підходами ≤20 хв і шаблонами між клієнтами.',
    },
  },
  {
    title: 'Завал із 5+ прострочених — розвантаження без паніки',
    priority: 4,
    conditions: { trigger: 'morning', overdueTasksGte: 5 },
    action: {
      recommendMode: 'steady',
      habitTier: 1,
      message: 'Перенеси зайві прострочені в 1 клік і закрий лише 1 головну справу.',
    },
  },
  {
    title: 'Вихідний — ізоляція робочих справ',
    priority: 5,
    conditions: { trigger: 'weekend' },
    action: {
      recommendMode: 'rest',
      habitTier: 1,
      message: 'Робоче приховано, фокус на відновленні та особистих справах.',
    },
  },
];

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

export function normalizeDayRule(raw: Record<string, unknown>): DayRuleRow {
  const condRaw = asObj(raw.conditions);
  const actRaw = asObj(raw.action);

  const trig = condRaw.trigger;
  const trigger: DayRuleTrigger =
    trig === 'morning' || trig === 'workday' || trig === 'weekend' || trig === 'evening'
      ? trig
      : 'morning';

  const modeRaw = actRaw.recommendMode;
  const recommendMode: DayFocusMode =
    modeRaw === 'steady' ||
    modeRaw === 'shop' ||
    modeRaw === 'deep' ||
    modeRaw === 'heavy_shift' ||
    modeRaw === 'rest'
      ? modeRaw
      : 'steady';

  const tierRaw = Number(actRaw.habitTier);
  const habitTier: 1 | 2 | 3 = tierRaw === 1 || tierRaw === 3 ? tierRaw : 2;

  const priority =
    typeof raw.priority === 'number' && Number.isFinite(raw.priority)
      ? Math.max(0, Math.min(999, Math.round(raw.priority)))
      : 10;

  return {
    id: String(raw.id),
    user_id: String(raw.user_id),
    title: String(raw.title ?? ''),
    enabled: Boolean(raw.enabled),
    priority,
    conditions: {
      trigger,
      sleepUnderMinutes:
        typeof condRaw.sleepUnderMinutes === 'number' && Number.isFinite(condRaw.sleepUnderMinutes)
          ? condRaw.sleepUnderMinutes
          : null,
      overdueTasksGte:
        typeof condRaw.overdueTasksGte === 'number' && Number.isFinite(condRaw.overdueTasksGte)
          ? condRaw.overdueTasksGte
          : null,
      freeMoneyUnderMinor:
        typeof condRaw.freeMoneyUnderMinor === 'number' && Number.isFinite(condRaw.freeMoneyUnderMinor)
          ? condRaw.freeMoneyUnderMinor
          : null,
      heavyShift: typeof condRaw.heavyShift === 'boolean' ? condRaw.heavyShift : undefined,
    },
    action: {
      recommendMode,
      habitTier,
      message: typeof actRaw.message === 'string' ? actRaw.message : '',
    },
    created_at: String(raw.created_at ?? ''),
    updated_at: String(raw.updated_at ?? ''),
    deleted_at: typeof raw.deleted_at === 'string' ? raw.deleted_at : null,
  };
}

export function ruleMatchesContext(rule: DayRuleRow, ctx: DayRuleSimContext): boolean {
  if (!rule.enabled || rule.deleted_at) return false;
  const c = rule.conditions;
  if (c.trigger !== ctx.trigger) return false;
  if (c.sleepUnderMinutes != null && !(ctx.sleepMinutes < c.sleepUnderMinutes)) return false;
  if (c.overdueTasksGte != null && !(ctx.overdueTasks >= c.overdueTasksGte)) return false;
  if (c.freeMoneyUnderMinor != null && !(ctx.freeMoneyMinor < c.freeMoneyUnderMinor)) return false;
  if (c.heavyShift !== undefined && c.heavyShift !== ctx.heavyShift) return false;
  return true;
}

/** Evaluates enabled rules sorted by priority ASC and returns the winning rule + all matches. */
export function evaluateDayRules(
  rules: readonly DayRuleRow[],
  ctx: DayRuleSimContext,
): { winner: DayRuleRow | null; matched: DayRuleRow[] } {
  const sorted = [...rules]
    .filter((r) => r.enabled && !r.deleted_at)
    .sort(
      (a, b) =>
        a.priority - b.priority ||
        a.created_at.localeCompare(b.created_at) ||
        a.id.localeCompare(b.id),
    );
  const matched = sorted.filter((r) => ruleMatchesContext(r, ctx));
  return {
    winner: matched[0] ?? null,
    matched,
  };
}
