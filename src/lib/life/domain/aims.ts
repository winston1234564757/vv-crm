import { computeHabitStreak } from './habits-elastic';
import type { ComplexityTier } from './hierarchy';
import type { LifeTaskStatus } from './tasks';

export type AimKind = 'dream' | 'goal';

export type LifeAimRow = {
  id: string;
  user_id: string;
  kind: AimKind;
  parent_id: string | null;
  title: string;
  description: string;
  motivation: string;
  area: string;
  horizon_years: number | null;
  complexity_tier?: ComplexityTier;
  sprint_weeks?: 4 | 12 | 52 | null;
  obstacle?: string;
  if_then_plan?: string;
  cover_preset: string;
  cover_url: string | null;
  target_date: string | null;
  target_value: number | null;
  current_value: number;
  unit: string;
  estimated_cost_minor: number | null;
  sinking_fund_id: string | null;
  sort_order: number;
  done_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type DreamGradientPreset = {
  id: string;
  label: string;
  area: string;
  gradient: string;
  accent: string;
  textTone: 'light' | 'dark';
};

export const DREAM_GRADIENT_PRESETS: readonly DreamGradientPreset[] = [
  {
    id: 'cobalt-depth',
    label: 'Кобальтова глибина',
    area: 'finance',
    gradient: 'linear-gradient(135deg, oklch(0.32 0.12 260), oklch(0.50 0.16 245))',
    accent: 'oklch(0.62 0.18 250)',
    textTone: 'light',
  },
  {
    id: 'emerald-pulse',
    label: 'Смарагдовий пульс',
    area: 'health',
    gradient: 'linear-gradient(135deg, oklch(0.34 0.11 165), oklch(0.55 0.15 150))',
    accent: 'oklch(0.64 0.16 155)',
    textTone: 'light',
  },
  {
    id: 'warm-amber',
    label: 'Теплий бурштин',
    area: 'shop',
    gradient: 'linear-gradient(135deg, oklch(0.45 0.13 55), oklch(0.64 0.16 70))',
    accent: 'oklch(0.70 0.16 65)',
    textTone: 'light',
  },
  {
    id: 'terracotta-sunset',
    label: 'Теракотовий захід',
    area: 'home',
    gradient: 'linear-gradient(135deg, oklch(0.42 0.13 32), oklch(0.58 0.15 44))',
    accent: 'oklch(0.66 0.15 38)',
    textTone: 'light',
  },
  {
    id: 'midnight-indigo',
    label: 'Північний індиго',
    area: 'growth',
    gradient: 'linear-gradient(135deg, oklch(0.26 0.09 278), oklch(0.44 0.14 290))',
    accent: 'oklch(0.58 0.16 285)',
    textTone: 'light',
  },
  {
    id: 'ocean-slate',
    label: 'Океанський сланець',
    area: 'car',
    gradient: 'linear-gradient(135deg, oklch(0.30 0.07 225), oklch(0.48 0.11 210))',
    accent: 'oklch(0.60 0.13 215)',
    textTone: 'light',
  },
  {
    id: 'rose-velvet',
    label: 'Трояндовий оксамит',
    area: 'people',
    gradient: 'linear-gradient(135deg, oklch(0.40 0.14 8), oklch(0.56 0.16 20))',
    accent: 'oklch(0.66 0.16 14)',
    textTone: 'light',
  },
  {
    id: 'sage-mist',
    label: 'Шавлієвий туман',
    area: 'kitchen',
    gradient: 'linear-gradient(135deg, oklch(0.40 0.09 135), oklch(0.58 0.11 125))',
    accent: 'oklch(0.66 0.12 130)',
    textTone: 'light',
  },
  {
    id: 'plum-aurora',
    label: 'Сливове сяйво',
    area: 'personal',
    gradient: 'linear-gradient(135deg, oklch(0.33 0.12 315), oklch(0.50 0.16 332))',
    accent: 'oklch(0.62 0.16 324)',
    textTone: 'light',
  },
  {
    id: 'copper-dusk',
    label: 'Мідні сутінки',
    area: 'finance',
    gradient: 'linear-gradient(135deg, oklch(0.36 0.09 48), oklch(0.52 0.12 60))',
    accent: 'oklch(0.64 0.13 54)',
    textTone: 'light',
  },
  {
    id: 'arctic-teal',
    label: 'Арктична бірюза',
    area: 'health',
    gradient: 'linear-gradient(135deg, oklch(0.35 0.09 195), oklch(0.54 0.13 185))',
    accent: 'oklch(0.65 0.13 190)',
    textTone: 'light',
  },
  {
    id: 'obsidian-gold',
    label: 'Обсидіан і золото',
    area: 'shop',
    gradient: 'linear-gradient(135deg, oklch(0.22 0.02 260), oklch(0.42 0.09 80))',
    accent: 'oklch(0.72 0.13 82)',
    textTone: 'light',
  },
] as const;

export type AreaBentoTheme = {
  key: string;
  label: string;
  surface: string;
  surfaceStrong: string;
  border: string;
  ink: string;
  inkMuted: string;
  accent: string;
  badgeBg: string;
  badgeText: string;
  barTrack: string;
  gradient: string;
};

/* Borderless clean vibrant plaques inspired by 01-fitness & 02-calories + Tally obsidian darks */
export const AREA_BENTO_THEMES: Record<string, AreaBentoTheme> = {
  finance: {
    key: 'finance',
    label: 'Фінанси',
    surface: '#C8DFFE',
    surfaceStrong: '#B2D1FD',
    border: 'transparent',
    ink: '#141518',
    inkMuted: '#324259',
    accent: '#1646CB',
    badgeBg: 'rgba(255, 255, 255, 0.62)',
    badgeText: '#141518',
    barTrack: 'rgba(20, 21, 24, 0.14)',
    gradient:
      'linear-gradient(148deg, #141720 0%, #1C2744 55%, #233B73 100%)',
  },
  shop: {
    key: 'shop',
    label: 'Магазин',
    surface: '#FFDF91',
    surfaceStrong: '#FCD16C',
    border: 'transparent',
    ink: '#141518',
    inkMuted: '#53401A',
    accent: '#B45309',
    badgeBg: 'rgba(255, 255, 255, 0.58)',
    badgeText: '#141518',
    barTrack: 'rgba(20, 21, 24, 0.14)',
    gradient:
      'linear-gradient(148deg, #1B1814 0%, #3A2A15 55%, #664218 100%)',
  },
  health: {
    key: 'health',
    label: 'Здоров’я',
    surface: '#C9F0C4',
    surfaceStrong: '#B0E6A9',
    border: 'transparent',
    ink: '#141518',
    inkMuted: '#2B4A2D',
    accent: '#0A7A53',
    badgeBg: 'rgba(255, 255, 255, 0.62)',
    badgeText: '#141518',
    barTrack: 'rgba(20, 21, 24, 0.14)',
    gradient:
      'linear-gradient(148deg, #121C18 0%, #163A2E 55%, #175C46 100%)',
  },
  car: {
    key: 'car',
    label: 'Авто',
    surface: '#BEEBF5',
    surfaceStrong: '#A4E0EE',
    border: 'transparent',
    ink: '#141518',
    inkMuted: '#224752',
    accent: '#0E6B80',
    badgeBg: 'rgba(255, 255, 255, 0.62)',
    badgeText: '#141518',
    barTrack: 'rgba(20, 21, 24, 0.14)',
    gradient:
      'linear-gradient(148deg, #13191D 0%, #1A333D 55%, #1F4E5F 100%)',
  },
  home: {
    key: 'home',
    label: 'Дім',
    surface: '#FFD6C4',
    surfaceStrong: '#FFC1A6',
    border: 'transparent',
    ink: '#141518',
    inkMuted: '#583425',
    accent: '#B5451B',
    badgeBg: 'rgba(255, 255, 255, 0.60)',
    badgeText: '#141518',
    barTrack: 'rgba(20, 21, 24, 0.14)',
    gradient:
      'linear-gradient(148deg, #1C1614 0%, #3F241B 55%, #6A3725 100%)',
  },
  people: {
    key: 'people',
    label: 'Люди',
    surface: '#FAD1DF',
    surfaceStrong: '#F6B8CE',
    border: 'transparent',
    ink: '#141518',
    inkMuted: '#56293B',
    accent: '#B32458',
    badgeBg: 'rgba(255, 255, 255, 0.60)',
    badgeText: '#141518',
    barTrack: 'rgba(20, 21, 24, 0.14)',
    gradient:
      'linear-gradient(148deg, #1B1418 0%, #411B2D 55%, #6C2545 100%)',
  },
  kitchen: {
    key: 'kitchen',
    label: 'Кухня',
    surface: '#DCF0BE',
    surfaceStrong: '#CBE7A2',
    border: 'transparent',
    ink: '#141518',
    inkMuted: '#3B4B22',
    accent: '#4D7C0F',
    badgeBg: 'rgba(255, 255, 255, 0.60)',
    badgeText: '#141518',
    barTrack: 'rgba(20, 21, 24, 0.14)',
    gradient:
      'linear-gradient(148deg, #161B13 0%, #2B3B1B 55%, #425E24 100%)',
  },
  growth: {
    key: 'growth',
    label: 'Розвиток',
    surface: '#DFD4FF',
    surfaceStrong: '#CDBDFF',
    border: 'transparent',
    ink: '#141518',
    inkMuted: '#392D5C',
    accent: '#5B3CC4',
    badgeBg: 'rgba(255, 255, 255, 0.62)',
    badgeText: '#141518',
    barTrack: 'rgba(20, 21, 24, 0.14)',
    gradient:
      'linear-gradient(148deg, #161420 0%, #2B214B 55%, #42317A 100%)',
  },
  personal: {
    key: 'personal',
    label: 'Особисте',
    surface: '#F4D8EC',
    surfaceStrong: '#ECC0DF',
    border: 'transparent',
    ink: '#141518',
    inkMuted: '#502D46',
    accent: '#9B2763',
    badgeBg: 'rgba(255, 255, 255, 0.62)',
    badgeText: '#141518',
    barTrack: 'rgba(20, 21, 24, 0.14)',
    gradient:
      'linear-gradient(148deg, #1A1419 0%, #3C1E35 55%, #652854 100%)',
  },
};

export function getAreaBentoTheme(area: string | null | undefined): AreaBentoTheme {
  if (area === 'money') return AREA_BENTO_THEMES.finance;
  if (area && area in AREA_BENTO_THEMES) {
    return AREA_BENTO_THEMES[area];
  }
  return AREA_BENTO_THEMES.personal;
}

const AREA_KEYWORDS: readonly { area: string; pattern: RegExp }[] = [
  { area: 'finance', pattern: /борг|кредит|uah|грн|дохід|капітал|подушк|бюджет|фінанс|грош|заробіт|\$|₴/i },
  { area: 'car', pattern: /авто|машин|двигун|сто|шини|страховк|гараж|воді/i },
  { area: 'shop', pattern: /магазин|бізнес|товар|клієнт|продаж|сайт|вітрин|постачаль|каса/i },
  { area: 'health', pattern: /спорт|зал|трен|біг|сон|здоров|ваг[уа]|харчуван|тіл[оа]|крок|форм[уа]/i },
  { area: 'kitchen', pattern: /кухн|рецепт|готув|страв|їж/i },
  { area: 'home', pattern: /дім|квартир|житл|мебл|побут|прибиран/i },
  { area: 'people', pattern: /сім|дружин|друз|батьк|подарун|зустріч|відносин/i },
  { area: 'growth', pattern: /книг|курс|англ|навчан|навичк|розвит|код|програм/i },
];

export function inferAreaFromTitle(title: string, fallbackIndex = 0): string {
  for (const rule of AREA_KEYWORDS) {
    if (rule.pattern.test(title)) return rule.area;
  }
  const rotation = ['finance', 'shop', 'health', 'car', 'growth', 'personal', 'home', 'people'];
  return rotation[Math.abs(fallbackIndex) % rotation.length];
}

export function getDreamGradientPreset(presetId: string | null | undefined, area?: string): DreamGradientPreset {
  if (presetId) {
    const exact = DREAM_GRADIENT_PRESETS.find((p) => p.id === presetId);
    if (exact) return exact;
  }
  if (area) {
    const byArea = DREAM_GRADIENT_PRESETS.find((p) => p.area === area);
    if (byArea) return byArea;
  }
  return DREAM_GRADIENT_PRESETS[0];
}

export type AimProjectLink = {
  aim_id: string;
  project_id: string;
};

export type AimTaskSummary = {
  id: string;
  project_id: string | null;
  aim_id?: string | null;
  parent_task_id: string | null;
  status: LifeTaskStatus;
};

export type AimProjectSummary = {
  id: string;
  name: string;
  archived_at: string | null;
  color?: string | null;
  complexity_tier?: ComplexityTier;
  area?: string | null;
};

export type AimHabitBadge = {
  habitId: string;
  title: string;
  streakCount: number;
  streakUnit: 'days' | 'weeks';
  weekDone: number;
  weeklyTarget: number;
};

export type YearTreeGoalNode = {
  aim: LifeAimRow;
  projects: AimProjectSummary[];
};

export type YearTreeDreamNode = {
  aim: LifeAimRow;
  goals: YearTreeGoalNode[];
  directProjects: AimProjectSummary[];
};

export type YearTree = {
  dreams: YearTreeDreamNode[];
  standaloneGoals: YearTreeGoalNode[];
  standaloneProjects: AimProjectSummary[];
};

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

function computeTaskBasedProgress(
  aimId: string,
  projectIds: ReadonlySet<string>,
  tasks: readonly AimTaskSummary[],
): number {
  const seen = new Set<string>();
  let total = 0;
  let done = 0;

  for (const task of tasks) {
    if (task.parent_task_id !== null) continue;
    const matchesDirect = task.aim_id === aimId;
    const matchesProject = Boolean(task.project_id && projectIds.has(task.project_id));
    if (!matchesDirect && !matchesProject) continue;
    if (task.status === 'cancelled') continue;
    if (seen.has(task.id)) continue;
    seen.add(task.id);
    total += 1;
    if (task.status === 'done') done += 1;
  }

  return total === 0 ? 0 : clampPercent((done / total) * 100);
}

/**
 * Display-only consistency badges for habits linked to goals (`linked_aim_id`).
 * Intentionally kept separate from `computeAimProgressMap` so goal `%` remains
 * strictly deterministic from metric or task completion.
 */
export function computeAimHabitBadges(
  habits: readonly {
    id: string;
    title: string;
    linked_aim_id?: string | null;
    weekly_target?: number | null;
    target_value?: number | null;
  }[],
  logs: readonly {
    habit_id: string;
    logged_on: string;
    tier_level?: number | null;
    value?: number | null;
  }[],
  today: string,
): Map<string, AimHabitBadge[]> {
  const logsByHabit = new Map<
    string,
    { logged_on: string; tier_level?: number | null; value?: number | null }[]
  >();
  for (const log of logs) {
    const bucket = logsByHabit.get(log.habit_id) ?? [];
    bucket.push(log);
    logsByHabit.set(log.habit_id, bucket);
  }

  const badgesByAim = new Map<string, AimHabitBadge[]>();
  for (const habit of habits) {
    if (!habit.linked_aim_id) continue;
    const streak = computeHabitStreak(habit, logsByHabit.get(habit.id) ?? [], today);
    const list = badgesByAim.get(habit.linked_aim_id) ?? [];
    list.push({
      habitId: habit.id,
      title: habit.title,
      streakCount: streak.count,
      streakUnit: streak.unit,
      weekDone: streak.currentWeekDone,
      weeklyTarget: streak.weeklyTarget,
    });
    badgesByAim.set(habit.linked_aim_id, list);
  }
  return badgesByAim;
}

/**
 * Computes 0..100 progress for every aim independently.
 * Sharing one project between multiple goals never double-counts tasks.
 */
export function computeAimProgressMap(
  aims: readonly LifeAimRow[],
  links: readonly AimProjectLink[],
  tasks: readonly AimTaskSummary[],
): Record<string, number> {
  const activeAims = aims.filter((a) => !a.deleted_at && !a.archived_at);
  const projectIdsByAim = new Map<string, Set<string>>();

  for (const link of links) {
    const set = projectIdsByAim.get(link.aim_id) ?? new Set<string>();
    set.add(link.project_id);
    projectIdsByAim.set(link.aim_id, set);
  }

  const progressMap: Record<string, number> = {};

  // Pass 1: Goals (own numeric target or linked projects' unique root tasks).
  for (const aim of activeAims) {
    if (aim.kind !== 'goal') continue;
    if (aim.done_at) {
      progressMap[aim.id] = 100;
      continue;
    }
    if (aim.target_value !== null && aim.target_value > 0) {
      progressMap[aim.id] = clampPercent((aim.current_value / aim.target_value) * 100);
      continue;
    }
    const linkedProjects = projectIdsByAim.get(aim.id) ?? new Set<string>();
    progressMap[aim.id] = computeTaskBasedProgress(aim.id, linkedProjects, tasks);
  }

  // Pass 2: Dreams (average of active child goals; fallback to own metric or direct projects/tasks).
  for (const aim of activeAims) {
    if (aim.kind !== 'dream') continue;
    if (aim.done_at) {
      progressMap[aim.id] = 100;
      continue;
    }
    const childGoals = activeAims.filter((g) => g.kind === 'goal' && g.parent_id === aim.id);
    if (childGoals.length > 0) {
      const sum = childGoals.reduce((acc, g) => acc + (progressMap[g.id] ?? 0), 0);
      progressMap[aim.id] = clampPercent(sum / childGoals.length);
      continue;
    }
    if (aim.target_value !== null && aim.target_value > 0) {
      progressMap[aim.id] = clampPercent((aim.current_value / aim.target_value) * 100);
      continue;
    }
    const linkedProjects = projectIdsByAim.get(aim.id) ?? new Set<string>();
    progressMap[aim.id] = computeTaskBasedProgress(aim.id, linkedProjects, tasks);
  }

  return progressMap;
}

export function buildYearTree(
  aims: readonly LifeAimRow[],
  links: readonly AimProjectLink[],
  projects: readonly AimProjectSummary[],
): YearTree {
  const activeAims = aims
    .filter((a) => !a.deleted_at && !a.archived_at)
    .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at));
  const activeProjects = projects.filter((p) => !p.archived_at);
  const projectById = new Map(activeProjects.map((p) => [p.id, p]));

  const linksByAim = new Map<string, AimProjectSummary[]>();
  const attachedProjectIds = new Set<string>();

  for (const link of links) {
    const project = projectById.get(link.project_id);
    if (!project) continue;
    const list = linksByAim.get(link.aim_id) ?? [];
    if (!list.some((p) => p.id === project.id)) {
      list.push(project);
    }
    linksByAim.set(link.aim_id, list);
  }

  const activeDreamIds = new Set(activeAims.filter((a) => a.kind === 'dream').map((a) => a.id));

  const buildGoalNode = (goal: LifeAimRow): YearTreeGoalNode => {
    const goalProjects = linksByAim.get(goal.id) ?? [];
    for (const p of goalProjects) attachedProjectIds.add(p.id);
    return { aim: goal, projects: goalProjects };
  };

  const dreams: YearTreeDreamNode[] = activeAims
    .filter((a) => a.kind === 'dream')
    .map((dream) => {
      const goals = activeAims
        .filter((g) => g.kind === 'goal' && g.parent_id === dream.id)
        .map(buildGoalNode);
      const directProjects = linksByAim.get(dream.id) ?? [];
      for (const p of directProjects) attachedProjectIds.add(p.id);
      return { aim: dream, goals, directProjects };
    });

  const standaloneGoals: YearTreeGoalNode[] = activeAims
    .filter((a) => a.kind === 'goal' && (!a.parent_id || !activeDreamIds.has(a.parent_id)))
    .map(buildGoalNode);

  const standaloneProjects = activeProjects.filter((p) => !attachedProjectIds.has(p.id));

  return { dreams, standaloneGoals, standaloneProjects };
}
