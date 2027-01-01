import type { DayFocusMode } from './day-focus';

export type ComplexityTier = 1 | 2 | 3;

export type HierarchyLayer = 'dream' | 'goal' | 'project' | 'task' | 'template' | 'habit';

export const COMPLEXITY_TIERS: readonly ComplexityTier[] = [1, 2, 3] as const;

export const TASK_TIER_PRESETS: Record<ComplexityTier, readonly number[]> = {
  1: [5, 10, 15, 20],
  2: [30, 45, 60, 90],
  3: [120, 180, 240, 360],
};

export const TIER_LABELS: Record<HierarchyLayer, Record<ComplexityTier, string>> = {
  dream: {
    1: 'Бажання (1 р.)',
    2: 'Велика віха (1–3 р.)',
    3: 'Трансформація (3–10 р.)',
  },
  goal: {
    1: 'Ціль-місяць · 4 тиж.',
    2: 'Спринт · 12 тиж.',
    3: 'Ціль року · 52 тиж.',
  },
  project: {
    1: 'Міні-проєкт',
    2: 'Стандартний',
    3: 'Комплексний',
  },
  task: {
    1: 'Швидка',
    2: 'Фокусна',
    3: 'Монолітна',
  },
  template: {
    1: 'Мікро-тригер',
    2: 'Чекліст-рутина',
    3: 'Плейбук',
  },
  habit: {
    1: 'Проста',
    2: 'Вимірювана',
    3: 'Ритуал / Ліміт',
  },
};

export const TIER_HINTS: Record<HierarchyLayer, Record<ComplexityTier, string>> = {
  dream: {
    1: 'Швидкий апгрейд або бажання без зайвих полів',
    2: 'Велика життєва віха з 1–3 цілями',
    3: 'Довга трансформація з WOOP та орієнтиром бюджету',
  },
  goal: {
    1: 'Прямі задачі або 1 метрика без проєктів',
    2: '12-тижневий спринт із 1–2 проєктами',
    3: 'Річна ціль: проєкти, звички та WOOP-план',
  },
  project: {
    1: 'Компактна група з 3–7 задач без важкого паспорта',
    2: 'Повноцінний проєкт із етапами й строком',
    3: 'Комплексний проєкт із паспортом, бюджетом та історією',
  },
  task: {
    1: '5–20 хв · переривна між клієнтами',
    2: '30–90 хв · 1 чистий слот фокусу',
    3: '2–12+ год · моноліт за 2–3 підходи без дроблення',
  },
  template: {
    1: '2–10 хв · 1 клік «Зроблено зараз»',
    2: '10–30 хв · запускає задачу з чеклістом',
    3: '30–120 хв · процедура з підзадачами й таймером',
  },
  habit: {
    1: 'Так/ні + еластичні підписи Міні / Норма / Макс',
    2: 'Кількість або хвилини з порогами Міні / Норма / Макс',
    3: 'Ланцюжок кроків ритуалу або ліміт із економією',
  },
};

export type OsModeMeta = {
  mode: DayFocusMode;
  label: string;
  shortLabel: string;
  description: string;
  defaultHabitTier: 1 | 2 | 3;
  timerPresets: readonly number[];
  accentBg: string;
  accentText: string;
  accentDot: string;
};

export const OS_MODE_ORDER: readonly DayFocusMode[] = [
  'steady',
  'shop',
  'deep',
  'heavy_shift',
  'rest',
] as const;

export const OS_MODE_META: Record<DayFocusMode, OsModeMeta> = {
  steady: {
    mode: 'steady',
    label: 'Звичайний',
    shortLabel: 'Звичайний',
    description: 'Баланс фокусних, швидких задач і активного моноліту',
    defaultHabitTier: 2,
    timerPresets: [15, 25, 45],
    accentBg: '#F1F2F6',
    accentText: '#141518',
    accentDot: '#2563EB',
  },
  shop: {
    mode: 'shop',
    label: 'Між клієнтами',
    shortLabel: 'Між клієнтами',
    description: 'Лише переривні до 20 хв і 1-клік шаблони зміни',
    defaultHabitTier: 2,
    timerPresets: [5, 10, 15],
    accentBg: '#FEF3C7',
    accentText: '#78350F',
    accentDot: '#D97706',
  },
  deep: {
    mode: 'deep',
    label: 'Глибокий фокус',
    shortLabel: 'Глибокий',
    description: 'Моноліти 2–6+ год і фокус-слоти без дрібного шуму',
    defaultHabitTier: 3,
    timerPresets: [45, 60, 90],
    accentBg: '#E0E7FF',
    accentText: '#1E1B4B',
    accentDot: '#4F46E5',
  },
  heavy_shift: {
    mode: 'heavy_shift',
    label: 'Мінімум',
    shortLabel: 'Мінімум',
    description: 'Лише критичні дедлайни, звички в режимі Міні',
    defaultHabitTier: 1,
    timerPresets: [5, 10],
    accentBg: '#FEE2E2',
    accentText: '#7F1D1D',
    accentDot: '#DC2626',
  },
  rest: {
    mode: 'rest',
    label: 'Вихідний',
    shortLabel: 'Вихідний',
    description: 'Відновлення, особисте; робоче приховане у спойлер',
    defaultHabitTier: 1,
    timerPresets: [15],
    accentBg: '#DCFCE7',
    accentText: '#14532D',
    accentDot: '#16A34A',
  },
};

/**
 * Parses flexible Ukrainian/numeric duration strings into integer minutes (1..1440).
 * Accepts: "4г", "4 год", "1.5г", "1,5 год", "1г 30хв", "2 год 15 хв", "45хв", "240".
 */
export function parseDurationInput(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase().replace(/,/g, '.');
  if (!cleaned || cleaned.startsWith('-')) return null;

  // Mixed hours + minutes: e.g. "1г 30хв", "2 год 15 хв", "1h 30m"
  const mixedMatch = cleaned.match(
    /^(\d+(?:\.\d+)?)\s*(?:год\.?|годин[аи]?|г|h|hr|hrs)\s+(\d+)\s*(?:хв\.?|хвилин[аи]?|м|m|min)?$/,
  );
  if (mixedMatch) {
    const hours = Number(mixedMatch[1]);
    const mins = Number(mixedMatch[2]);
    if (!Number.isFinite(hours) || !Number.isFinite(mins)) return null;
    const total = Math.round(hours * 60 + mins);
    return total >= 1 && total <= 1440 ? total : null;
  }

  // Hours only: e.g. "4г", "1.5 год", "2.5h"
  const hoursMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*(?:год\.?|годин[аи]?|г|h|hr|hrs)$/);
  if (hoursMatch) {
    const hours = Number(hoursMatch[1]);
    if (!Number.isFinite(hours)) return null;
    const total = Math.round(hours * 60);
    return total >= 1 && total <= 1440 ? total : null;
  }

  // Minutes with optional unit: e.g. "45хв", "90 хв", "240", "30m"
  const minsMatch = cleaned.match(/^(\d+)\s*(?:хв\.?|хвилин[аи]?|м|m|min)?$/);
  if (minsMatch) {
    const total = Number(minsMatch[1]);
    if (!Number.isInteger(total)) return null;
    return total >= 1 && total <= 1440 ? total : null;
  }

  return null;
}

export function formatDurationUk(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return `${safe} хв`;
  const hours = Math.floor(safe / 60);
  const rem = safe % 60;
  if (rem === 0) return `${hours} год`;
  if (rem === 30) return `${hours}.5 год`;
  return `${hours}г ${rem}хв`;
}

export function normalizeComplexityTier(value: unknown, fallback: ComplexityTier = 2): ComplexityTier {
  if (value === 1 || value === 2 || value === 3) return value;
  return fallback;
}

export function inferTaskTier(input: {
  complexity_tier?: number | null;
  estimated_minutes?: number | null;
  interruptible?: boolean;
}): ComplexityTier {
  if (input.complexity_tier === 1 || input.complexity_tier === 2 || input.complexity_tier === 3) {
    return input.complexity_tier;
  }
  if (input.interruptible === true) return 1;
  if (typeof input.estimated_minutes === 'number' && input.estimated_minutes > 0) {
    if (input.estimated_minutes <= 20) return 1;
    if (input.estimated_minutes >= 120) return 3;
  }
  return 2;
}

export function defaultTaskDraftForMode(mode: DayFocusMode): {
  complexity_tier: ComplexityTier;
  estimated_minutes: number;
  interruptible: boolean;
} {
  switch (mode) {
    case 'shop':
      return { complexity_tier: 1, estimated_minutes: 10, interruptible: true };
    case 'deep':
      return { complexity_tier: 3, estimated_minutes: 120, interruptible: false };
    case 'heavy_shift':
      return { complexity_tier: 1, estimated_minutes: 10, interruptible: true };
    case 'rest':
      return { complexity_tier: 1, estimated_minutes: 15, interruptible: true };
    case 'steady':
    default:
      return { complexity_tier: 2, estimated_minutes: 45, interruptible: false };
  }
}

export function computeMonolithProgress(
  loggedMinutes: number,
  estimatedMinutes: number | null | undefined,
): {
  logged: number;
  estimated: number;
  pct: number;
  readyToComplete: boolean;
} {
  const logged = Math.max(0, Math.round(loggedMinutes || 0));
  const estimated =
    typeof estimatedMinutes === 'number' && estimatedMinutes > 0
      ? Math.round(estimatedMinutes)
      : 0;
  if (estimated === 0) {
    return { logged, estimated: 0, pct: 0, readyToComplete: false };
  }
  const pct = Math.min(100, Math.round((logged / estimated) * 100));
  return {
    logged,
    estimated,
    pct,
    readyToComplete: logged >= estimated,
  };
}

/**
 * Only explicitly shop-scoped tasks (direct area, project area, or linked aim area)
 * are treated as work for `rest` mode filtering. Untagged (`area === null`) items
 * are never silently hidden.
 */
export function isWorkTask(
  task: { area?: string | null; project_id?: string | null; aim_id?: string | null },
  projectAreaById?: ReadonlyMap<string, string | null>,
  aimAreaById?: ReadonlyMap<string, string | null>,
): boolean {
  if (task.area === 'shop') return true;
  if (task.project_id && projectAreaById?.get(task.project_id) === 'shop') return true;
  if (task.aim_id && aimAreaById?.get(task.aim_id) === 'shop') return true;
  return false;
}
