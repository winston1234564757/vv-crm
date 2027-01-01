import { AREA_BENTO_THEMES } from './aims';
import { addDaysIso } from './recurrence';
import { RECIPES_CATALOG, type CatalogRecipe, type RecipeIngredient } from './recipes-catalog';

export type AreaKey =
  | 'people'
  | 'car'
  | 'kitchen'
  | 'home'
  | 'health'
  | 'shop'
  | 'growth'
  | 'personal'
  | 'finance';

export type AreaEntityKind = 'person' | 'vehicle' | 'household' | 'recipe' | 'skill';

export type LifeAreaEntityRow = {
  id: string;
  user_id: string;
  area: string;
  kind: string;
  title: string;
  notes: string;
  metadata: Record<string, unknown>;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type LifeAreaEventRow = {
  id: string;
  user_id: string;
  area: string;
  kind: string;
  entity_id: string | null;
  project_id: string | null;
  aim_id: string | null;
  task_id: string | null;
  transaction_id: string | null;
  title: string;
  body: string;
  occurred_on: string;
  due_date: string | null;
  completed_at: string | null;
  metric_value: number | null;
  estimate_minor: number | null;
  reserve_in_budget: boolean;
  facts: Record<string, unknown>;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type LifeMeasurementRow = {
  id: string;
  user_id: string;
  day: string;
  source: 'manual' | 'health_connect';
  weight_grams: number | null;
  steps: number | null;
  sleep_minutes: number | null;
  energy: number | null;
  training_minutes: number | null;
  note: string;
  synced_at: string | null;
  created_at: string;
  updated_at: string;
};

export type LifeMealRow = {
  id: string;
  user_id: string;
  day: string;
  recipe_key: string | null;
  title: string;
  tenths: number;
  kcal: number | null;
  protein_g: number | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type AreaDefinition = {
  key: AreaKey;
  label: string;
  subtitle: string;
  href: string;
  surface: string;
  inkMuted: string;
  accent: string;
  darkGradient: string;
};

const AREA_ORDER: readonly { key: AreaKey; label: string; subtitle: string; href?: string }[] = [
  { key: 'kitchen', label: 'Кухня', subtitle: 'Готові рецепти, порції й покупки' },
  { key: 'health', label: 'Здоров’я', subtitle: 'Mi Fitness, сон, кроки й тренування' },
  { key: 'people', label: 'Люди', subtitle: 'Контакти, обіцянки, дати й подарунки' },
  { key: 'car', label: 'Авто', subtitle: 'Гараж, пальне л/100 км, ТО й дефекти' },
  { key: 'home', label: 'Дім', subtitle: 'Лічильники, ремонт, ритм і покупки' },
  { key: 'shop', label: 'Магазин', subtitle: 'CEO-пульт рішень, змін і делегування' },
  { key: 'growth', label: 'Розвиток', subtitle: 'Навички, книги, курси й практика' },
  { key: 'personal', label: 'Особисте', subtitle: 'Тихий щоденник, перемоги й спогади' },
  { key: 'finance', label: 'Фінанси', subtitle: 'Банкінг, бюджети й борги', href: '/life/finance' },
];

export const AREA_DEFINITIONS: readonly AreaDefinition[] = AREA_ORDER.map((item) => {
  const theme = AREA_BENTO_THEMES[item.key] ?? AREA_BENTO_THEMES.personal;
  return {
    key: item.key,
    label: item.label,
    subtitle: item.subtitle,
    href: item.href ?? `/life/areas?area=${item.key}`,
    surface: theme.surface,
    inkMuted: theme.inkMuted,
    accent: theme.accent,
    darkGradient: theme.gradient,
  };
});

export function normalizeAreaParam(raw: string | undefined): AreaKey | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'money') return 'finance';
  const found = AREA_ORDER.find((a) => a.key === cleaned);
  return found ? found.key : null;
}

// ================= KITCHEN HELPERS =================

function normalizeUnit(name: string, unit: string): { key: string; baseUnit: string; factor: number } {
  const u = unit.trim().toLowerCase().replace(/\.$/, '');
  const baseUnit = u === 'кг' ? 'г' : u === 'л' ? 'мл' : u;
  const factor = baseUnit === u ? 1 : 1000;
  const normName = name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('uk');
  return { key: `${normName}::${baseUnit}`, baseUnit, factor };
}

function roundQty(n: number): number {
  return Math.round(n * 100) / 100;
}

export function scaleRecipeIngredients(
  ingredients: readonly RecipeIngredient[],
  basePortions: number,
  targetPortions: number,
): RecipeIngredient[] {
  const safeBase = Math.max(1, basePortions);
  const ratio = Math.max(0.5, targetPortions) / safeBase;
  return ingredients.map((item) => ({
    name: item.name,
    unit: item.unit,
    qty: roundQty(item.qty * ratio),
  }));
}

export function computeRecipeShoppingDiff(
  needed: readonly RecipeIngredient[],
  pantry: readonly RecipeIngredient[],
): { toBuy: RecipeIngredient[]; coveredCount: number } {
  const stockMap = new Map<string, number>();
  for (const item of pantry) {
    if (!(item.qty > 0)) continue;
    const { key, factor } = normalizeUnit(item.name, item.unit);
    stockMap.set(key, (stockMap.get(key) ?? 0) + item.qty * factor);
  }

  const toBuy: RecipeIngredient[] = [];
  let coveredCount = 0;

  for (const item of needed) {
    if (!(item.qty > 0)) continue;
    const { key, baseUnit, factor } = normalizeUnit(item.name, item.unit);
    const needBase = item.qty * factor;
    const haveBase = stockMap.get(key) ?? 0;
    const usedBase = Math.min(haveBase, needBase);
    stockMap.set(key, Math.max(0, haveBase - usedBase));

    const remainingBase = roundQty(needBase - usedBase);
    if (remainingBase <= 0.01) {
      coveredCount += 1;
    } else if (factor === 1000 && remainingBase / factor < 0.01) {
      toBuy.push({
        name: item.name,
        qty: remainingBase,
        unit: baseUnit,
      });
    } else {
      toBuy.push({
        name: item.name,
        qty: roundQty(remainingBase / factor),
        unit: factor === 1000 ? item.unit.trim().replace(/\.$/, '') : baseUnit,
      });
    }
  }

  return { toBuy, coveredCount };
}

/** Aggregates ingredients across multiple planned menu dishes (combining identical items) and subtracts pantry stock. */
export function computeMenuShoppingDiff(
  entries: readonly { recipe: Pick<CatalogRecipe, 'basePortions' | 'ingredients'>; portions: number }[],
  pantry: readonly RecipeIngredient[],
): { toBuy: RecipeIngredient[]; coveredCount: number } {
  const combined = new Map<string, { name: string; qtyBase: number; baseUnit: string }>();

  for (const entry of entries) {
    const scaled = scaleRecipeIngredients(
      entry.recipe.ingredients,
      entry.recipe.basePortions,
      entry.portions,
    );
    for (const item of scaled) {
      const { key, baseUnit, factor } = normalizeUnit(item.name, item.unit);
      const prev = combined.get(key);
      if (prev) {
        prev.qtyBase = roundQty(prev.qtyBase + item.qty * factor);
      } else {
        combined.set(key, {
          name: item.name,
          qtyBase: roundQty(item.qty * factor),
          baseUnit,
        });
      }
    }
  }

  const mergedNeeded: RecipeIngredient[] = [...combined.values()].map((item) => ({
    name: item.name,
    qty: item.qtyBase,
    unit: item.baseUnit,
  }));

  return computeRecipeShoppingDiff(mergedNeeded, pantry);
}

// ================= CAR HELPERS =================

export type CarSummary = {
  latestOdometerKm: number | null;
  avgLitersPer100Km: number | null;
  costPerKmMinor: number | null;
  totalSpentMinor: number;
  plannedRepairMinor: number;
  openDefectsCount: number;
  fuelCount: number;
};

function readFactNumber(facts: Record<string, unknown>, key: string): number | null {
  const v = facts[key];
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.replace(',', '.'));
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function computeCarSummary(
  events: readonly LifeAreaEventRow[],
  vehicleId: string | null,
  initialOdometerKm: number | null = null,
): CarSummary {
  const scoped = events.filter(
    (e) => !e.deleted_at && !e.archived_at && e.area === 'car' && (!vehicleId || e.entity_id === vehicleId),
  );

  let latestOdometerKm = initialOdometerKm;
  let totalSpentMinor = 0;
  let plannedRepairMinor = 0;
  let openDefectsCount = 0;

  const fuelLogs: { odometerKm: number; liters: number; minor: number; day: string }[] = [];

  for (const e of scoped) {
    const odo = readFactNumber(e.facts, 'odometerKm') ?? (typeof e.metric_value === 'number' ? e.metric_value : null);
    if (odo !== null && (latestOdometerKm === null || odo > latestOdometerKm)) {
      latestOdometerKm = odo;
    }
    if (e.kind === 'fuel') {
      const liters = readFactNumber(e.facts, 'liters') ?? 0;
      const minor = e.estimate_minor ?? 0;
      totalSpentMinor += minor;
      if (odo !== null && liters > 0) {
        fuelLogs.push({ odometerKm: odo, liters, minor, day: e.occurred_on });
      }
    } else if (e.kind === 'service' || e.kind === 'repair') {
      if (e.completed_at) {
        totalSpentMinor += e.estimate_minor ?? 0;
      } else {
        plannedRepairMinor += e.estimate_minor ?? 0;
      }
    } else if (e.kind === 'defect' && !e.completed_at) {
      openDefectsCount += 1;
      plannedRepairMinor += e.estimate_minor ?? 0;
    }
  }

  fuelLogs.sort((a, b) => a.odometerKm - b.odometerKm || a.day.localeCompare(b.day));
  let avgLitersPer100Km: number | null = null;
  let costPerKmMinor: number | null = null;

  if (fuelLogs.length >= 2) {
    const kmSpan = fuelLogs[fuelLogs.length - 1].odometerKm - fuelLogs[0].odometerKm;
    if (kmSpan > 0) {
      let litersAfterFirst = 0;
      let minorAfterFirst = 0;
      for (let i = 1; i < fuelLogs.length; i += 1) {
        litersAfterFirst += fuelLogs[i].liters;
        minorAfterFirst += fuelLogs[i].minor;
      }
      avgLitersPer100Km = Math.round(((litersAfterFirst / kmSpan) * 100) * 10) / 10;
      costPerKmMinor = Math.round(minorAfterFirst / kmSpan);
    }
  }

  return {
    latestOdometerKm,
    avgLitersPer100Km,
    costPerKmMinor,
    totalSpentMinor,
    plannedRepairMinor,
    openDefectsCount,
    fuelCount: fuelLogs.length,
  };
}

// ================= HEALTH HELPERS =================

export type DailyHealthPoint = {
  day: string;
  steps: number | null;
  sleepMinutes: number | null;
  weightKg: number | null;
  energy: number | null;
  trainingMinutes: number | null;
  fromHealthConnect: boolean;
};

export type HealthSummary = {
  healthConnectConnected: boolean;
  lastSyncedAt: string | null;
  todaySteps: number | null;
  todaySleepMinutes: number | null;
  todayEnergy: number | null;
  todayTrainingMinutes: number | null;
  todayManualTrainingMinutes: number;
  latestWeightKg: number | null;
  avgSteps7d: number | null;
  avgSleep7dMinutes: number | null;
  weekTrainingMinutes: number;
  series7d: DailyHealthPoint[];
};

export function formatSleepUk(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return '—';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m > 0 ? `${h} год ${m} хв` : `${h} год`;
}

export function computeHealthSummary(
  measurements: readonly LifeMeasurementRow[],
  today: string,
): HealthSummary {
  const byDay = new Map<string, { manual?: LifeMeasurementRow; hc?: LifeMeasurementRow }>();
  let healthConnectConnected = false;
  let lastSyncedAt: string | null = null;

  for (const row of measurements) {
    const slot = byDay.get(row.day) ?? {};
    if (row.source === 'health_connect') {
      slot.hc = row;
      healthConnectConnected = true;
      const stamp = row.synced_at ?? row.updated_at;
      if (stamp && (!lastSyncedAt || stamp > lastSyncedAt)) {
        lastSyncedAt = stamp;
      }
    } else {
      slot.manual = row;
    }
    byDay.set(row.day, slot);
  }

  const mergeDay = (day: string): DailyHealthPoint => {
    const slot = byDay.get(day);
    const hc = slot?.hc;
    const man = slot?.manual;
    const weightGrams = man?.weight_grams ?? hc?.weight_grams ?? null;
    const hcTrain = hc?.training_minutes ?? null;
    const manTrain = man?.training_minutes ?? null;
    const trainingMinutes =
      hcTrain !== null && manTrain !== null
        ? Math.max(hcTrain, manTrain)
        : (hcTrain ?? manTrain);
    return {
      day,
      steps: hc?.steps ?? man?.steps ?? null,
      sleepMinutes: hc?.sleep_minutes ?? man?.sleep_minutes ?? null,
      weightKg: weightGrams !== null ? Math.round((weightGrams / 1000) * 10) / 10 : null,
      energy: man?.energy ?? hc?.energy ?? null,
      trainingMinutes,
      fromHealthConnect: Boolean(hc),
    };
  };

  const series7d: DailyHealthPoint[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    series7d.push(mergeDay(addDaysIso(today, -i)));
  }

  const todayPoint = series7d[series7d.length - 1];
  const stepsVals = series7d.map((p) => p.steps).filter((v): v is number => v !== null && v > 0);
  const sleepVals = series7d.map((p) => p.sleepMinutes).filter((v): v is number => v !== null && v > 0);
  const weekTrainingMinutes = series7d.reduce((sum, p) => sum + (p.trainingMinutes ?? 0), 0);

  // Latest weight across all loaded measurements
  const sortedDays = [...byDay.keys()].sort((a, b) => b.localeCompare(a));
  let latestWeightKg: number | null = null;
  for (const d of sortedDays) {
    const p = mergeDay(d);
    if (p.weightKg !== null) {
      latestWeightKg = p.weightKg;
      break;
    }
  }

  return {
    healthConnectConnected,
    lastSyncedAt,
    todaySteps: todayPoint.steps,
    todaySleepMinutes: todayPoint.sleepMinutes,
    todayEnergy: todayPoint.energy,
    todayTrainingMinutes: todayPoint.trainingMinutes,
    todayManualTrainingMinutes: byDay.get(today)?.manual?.training_minutes ?? 0,
    latestWeightKg,
    avgSteps7d: stepsVals.length > 0 ? Math.round(stepsVals.reduce((a, b) => a + b, 0) / stepsVals.length) : null,
    avgSleep7dMinutes: sleepVals.length > 0 ? Math.round(sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length) : null,
    weekTrainingMinutes,
    series7d,
  };
}

// ================= PEOPLE HELPERS =================

export type UpcomingBirthday = {
  entityId: string;
  name: string;
  relation: string;
  dateMd: string;
  daysUntil: number;
};

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function parseBirthdayParts(raw: string): { month: number; day: number } | null {
  const cleaned = raw.trim();
  const match = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})$/) ?? cleaned.match(/^(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = match.length === 4 ? Number(match[1]) : 2000;
  const month = Number(match.length === 4 ? match[2] : match[1]);
  const day = Number(match.length === 4 ? match[3] : match[2]);
  if (!(month >= 1 && month <= 12 && day >= 1)) return null;
  const maxDay =
    month === 2
      ? isLeapYear(year)
        ? 29
        : 28
      : [4, 6, 9, 11].includes(month)
        ? 30
        : 31;
  if (day > maxDay) return null;
  return { month, day };
}

/** Validates optional birthday string (empty, YYYY-MM-DD, or MM-DD) against real calendar bounds. */
export function isValidBirthdayInput(raw: string): boolean {
  if (!raw.trim()) return true;
  return parseBirthdayParts(raw) !== null;
}

function birthdayUtcForYear(year: number, month: number, day: number): number {
  const clampedDay = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day;
  return Date.UTC(year, month - 1, clampedDay);
}

export function computePeopleAlerts(
  entities: readonly LifeAreaEntityRow[],
  events: readonly LifeAreaEventRow[],
  today: string,
): {
  upcomingBirthdays: UpcomingBirthday[];
  openPromises: LifeAreaEventRow[];
} {
  const people = entities.filter(
    (e) => !e.deleted_at && !e.archived_at && e.area === 'people' && e.kind === 'person',
  );
  const [tYear, tMonth, tDay] = today.split('-').map(Number);
  const todayUtc = Date.UTC(tYear, tMonth - 1, tDay);

  const upcomingBirthdays: UpcomingBirthday[] = [];
  for (const p of people) {
    const bdayRaw = typeof p.metadata.birthday === 'string' ? p.metadata.birthday.trim() : '';
    const parsed = parseBirthdayParts(bdayRaw);
    if (!parsed) continue;
    const { month, day } = parsed;

    let nextUtc = birthdayUtcForYear(tYear, month, day);
    if (nextUtc < todayUtc) {
      nextUtc = birthdayUtcForYear(tYear + 1, month, day);
    }
    const daysUntil = Math.round((nextUtc - todayUtc) / 86400000);
    if (daysUntil >= 0 && daysUntil <= 30) {
      const displayDay =
        month === 2 && day === 29 && !isLeapYear(nextUtc === birthdayUtcForYear(tYear, month, day) ? tYear : tYear + 1)
          ? 28
          : day;
      upcomingBirthdays.push({
        entityId: p.id,
        name: p.title,
        relation: typeof p.metadata.relation === 'string' ? p.metadata.relation : '',
        dateMd: `${String(displayDay).padStart(2, '0')}.${String(month).padStart(2, '0')}`,
        daysUntil,
      });
    }
  }
  upcomingBirthdays.sort((a, b) => a.daysUntil - b.daysUntil);

  const openPromises = events
    .filter(
      (e) =>
        !e.deleted_at &&
        !e.archived_at &&
        e.area === 'people' &&
        (e.kind === 'promise' || e.kind === 'contact') &&
        !e.completed_at,
    )
    .sort((a, b) => (a.due_date ?? '9999-99-99').localeCompare(b.due_date ?? '9999-99-99'));

  return { upcomingBirthdays, openPromises };
}

// ================= AREA HUB AGGREGATOR =================

export type AreaHubCard = AreaDefinition & {
  badge: string;
  headline: string;
  openCount: number;
  overdueCount: number;
};

export function buildAreaHubCards(input: {
  entities: readonly LifeAreaEntityRow[];
  events: readonly LifeAreaEventRow[];
  measurements: readonly LifeMeasurementRow[];
  meals: readonly LifeMealRow[];
  tasks: readonly { area?: string | null; status: string; due_date?: string | null; deleted_at?: string | null }[];
  today: string;
}): AreaHubCard[] {
  const { entities, events, measurements, meals, tasks, today } = input;
  const activeEntities = entities.filter((e) => !e.deleted_at && !e.archived_at);
  const activeEvents = events.filter((e) => !e.deleted_at && !e.archived_at);
  const openTasks = tasks.filter((t) => !t.deleted_at && t.status === 'todo');

  const health = computeHealthSummary(measurements, today);
  const peopleAlerts = computePeopleAlerts(activeEntities, activeEvents, today);
  const todayMeals = meals.filter((m) => !m.deleted_at && m.day === today);

  return AREA_DEFINITIONS.map((def) => {
    const areaEvents = activeEvents.filter((e) => e.area === def.key);
    const openEvents = areaEvents.filter((e) => !e.completed_at && e.due_date !== null);
    const areaTasks = openTasks.filter(
      (t) => t.area === def.key || (def.key === 'finance' && t.area === 'money'),
    );
    const openCount = openEvents.length + areaTasks.length;
    const overdueCount =
      openEvents.filter((e) => e.due_date && e.due_date < today).length +
      areaTasks.filter((t) => t.due_date && t.due_date < today).length;

    let badge = `${openCount} відкритих`;
    let headline = def.subtitle;

    switch (def.key) {
      case 'kitchen': {
        const toBuy = areaEvents.filter((e) => e.kind === 'buy' && !e.completed_at).length;
        badge = `${RECIPES_CATALOG.length} рецептів`;
        headline = toBuy > 0 ? `У списку покупок: ${toBuy}` : 'Готовий каталог бюджетних страв';
        break;
      }
      case 'health': {
        badge = health.healthConnectConnected ? 'Mi Fitness live' : 'Готово до sync';
        const parts = [
          health.todaySteps !== null ? `${health.todaySteps.toLocaleString('uk-UA')} кроків` : null,
          health.todaySleepMinutes !== null ? `сон ${formatSleepUk(health.todaySleepMinutes)}` : null,
          todayMeals.length > 0 ? `${todayMeals.length} прийомів їжі` : null,
        ].filter(Boolean);
        headline = parts.length > 0 ? parts.join(' · ') : 'Телеметрія сну, кроків, ваги й харчування';
        break;
      }
      case 'people': {
        const count = activeEntities.filter((e) => e.area === 'people' && e.kind === 'person').length;
        badge = `${count} людей`;
        if (peopleAlerts.openPromises.length > 0) {
          headline = `Обіцянок у роботі: ${peopleAlerts.openPromises.length}`;
        } else if (peopleAlerts.upcomingBirthdays.length > 0) {
          const nextB = peopleAlerts.upcomingBirthdays[0];
          headline = `Скоро ДН: ${nextB.name} (${nextB.dateMd})`;
        }
        break;
      }
      case 'car': {
        const cars = activeEntities.filter((e) => e.area === 'car' && e.kind === 'vehicle');
        const carSum = computeCarSummary(areaEvents, cars[0]?.id ?? null);
        badge = cars.length > 0 ? cars[0].title : 'Гараж';
        headline = carSum.avgLitersPer100Km
          ? `${carSum.avgLitersPer100Km} л/100 км · дефектів ${carSum.openDefectsCount}`
          : carSum.openDefectsCount > 0
            ? `Відкритих дефектів: ${carSum.openDefectsCount}`
            : 'Додай авто, заправки й нагадування ТО';
        break;
      }
      case 'home': {
        const buyCount = areaEvents.filter((e) => e.kind === 'buy' && !e.completed_at).length;
        const repairCount = areaEvents.filter((e) => (e.kind === 'repair' || e.kind === 'upkeep') && !e.completed_at).length;
        badge = buyCount + repairCount > 0 ? `${buyCount + repairCount} справ` : 'Спокійно';
        headline = buyCount > 0 ? `Купити: ${buyCount} · обслуговування: ${repairCount}` : def.subtitle;
        break;
      }
      case 'shop': {
        const decisions = areaEvents.filter((e) => e.kind === 'decision' && !e.completed_at).length;
        const delegated = areaEvents.filter((e) => e.kind === 'delegate' && !e.completed_at).length;
        badge = areaTasks.length > 0 ? `${areaTasks.length} задач` : 'CEO-пульт';
        headline = decisions + delegated > 0 ? `Рішень: ${decisions} · делеговано: ${delegated}` : def.subtitle;
        break;
      }
      case 'growth': {
        const skills = activeEntities.filter((e) => e.area === 'growth' && e.kind === 'skill').length;
        badge = skills > 0 ? `${skills} навичок` : 'Полиця';
        headline = def.subtitle;
        break;
      }
      case 'personal': {
        const notesCount = areaEvents.length;
        badge = notesCount > 0 ? `${notesCount} записів` : 'Щоденник';
        headline = def.subtitle;
        break;
      }
      case 'finance': {
        badge = 'Monobank-рівень';
        headline = 'Перейти в повний розділ Фінансів →';
        break;
      }
    }

    return {
      ...def,
      badge,
      headline,
      openCount,
      overdueCount,
    };
  });
}
