import type { DayFocusMode } from './day-focus';
import type { ComplexityTier } from './hierarchy';

export type LifeTaskTemplateRow = {
  id: string;
  user_id: string;
  title: string;
  complexity_tier: ComplexityTier;
  estimated_minutes: number;
  interruptible: boolean;
  area: string | null;
  project_id: string | null;
  steps: string[];
  preferred_modes: DayFocusMode[];
  sort_order: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type StarterTaskTemplate = {
  title: string;
  complexity_tier: ComplexityTier;
  estimated_minutes: number;
  interruptible: boolean;
  area: 'shop' | 'finance' | 'personal';
  steps: string[];
  preferred_modes: DayFocusMode[];
};

export const STARTER_TASK_TEMPLATES: readonly StarterTaskTemplate[] = [
  {
    title: 'Перевірити касу й готівковий залишок',
    complexity_tier: 1,
    estimated_minutes: 5,
    interruptible: true,
    area: 'shop',
    steps: [],
    preferred_modes: ['shop', 'steady', 'heavy_shift'],
  },
  {
    title: 'Відповісти на повідомлення та відгуки',
    complexity_tier: 1,
    estimated_minutes: 10,
    interruptible: true,
    area: 'shop',
    steps: [],
    preferred_modes: ['shop', 'steady'],
  },
  {
    title: 'Зробити фото й опис нового товару',
    complexity_tier: 1,
    estimated_minutes: 10,
    interruptible: true,
    area: 'shop',
    steps: [],
    preferred_modes: ['shop', 'steady'],
  },
  {
    title: 'Відкриття зміни',
    complexity_tier: 2,
    estimated_minutes: 15,
    interruptible: false,
    area: 'shop',
    steps: [
      'Перевірити освітлення та порядок на вітрині',
      'Звірити розмін у касі',
      'Переглянути замовлення та повідомлення за вечір',
      'Позначити головну справу дня в Life OS',
    ],
    preferred_modes: ['shop', 'steady', 'heavy_shift'],
  },
  {
    title: 'Закриття зміни',
    complexity_tier: 2,
    estimated_minutes: 15,
    interruptible: false,
    area: 'shop',
    steps: [
      'Звірити готівку й термінал із касою',
      'Внести підсумок витрат і доходів у Фінанси',
      'Підготувати список дозамовлення на завтра',
      'Прибрати робочий стіл і перевірити безпеку',
    ],
    preferred_modes: ['shop', 'steady', 'heavy_shift'],
  },
  {
    title: 'Прийомка та оприбуткування поставки',
    complexity_tier: 2,
    estimated_minutes: 25,
    interruptible: false,
    area: 'shop',
    steps: [
      'Звірити позиції з накладною',
      'Перевірити зовнішній стан і комплектацію',
      'Проставити цінники та занести залишки',
      'Розкласти товар на вітрині',
    ],
    preferred_modes: ['shop', 'steady'],
  },
  {
    title: 'Тижнева звірка фінансів і вітрини',
    complexity_tier: 3,
    estimated_minutes: 45,
    interruptible: false,
    area: 'finance',
    steps: [
      'Звірити фактичні баланси всіх рахунків',
      'Перевірити найближчі обов’язкові платежі на 14 днів',
      'Оновити план погашення боргів або резерв',
      'Визначити 1–2 головні монолітні задачі на наступний тиждень',
    ],
    preferred_modes: ['steady', 'deep'],
  },
] as const;

export function normalizeTemplateSteps(raw: string): string[] {
  if (!raw.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .slice(0, 30)
    .map((line) => line.slice(0, 200));
}

export function filterTemplatesForMode(
  templates: readonly LifeTaskTemplateRow[],
  mode: DayFocusMode,
): LifeTaskTemplateRow[] {
  const active = templates.filter(
    (t) => !t.deleted_at && !t.archived_at && t.preferred_modes.includes(mode),
  );
  return [...active].sort((a, b) => {
    if (mode === 'shop') {
      const tierDiff = a.complexity_tier - b.complexity_tier;
      if (tierDiff !== 0) return tierDiff;
    }
    const orderDiff = a.sort_order - b.sort_order;
    if (orderDiff !== 0) return orderDiff;
    return a.created_at.localeCompare(b.created_at);
  });
}
