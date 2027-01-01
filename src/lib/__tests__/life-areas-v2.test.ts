import { describe, expect, it } from 'vitest';
import {
  buildAreaHubCards,
  computeCarSummary,
  computeHealthSummary,
  computeMenuShoppingDiff,
  computePeopleAlerts,
  computeRecipeShoppingDiff,
  formatSleepUk,
  isValidBirthdayInput,
  scaleRecipeIngredients,
  type LifeAreaEntityRow,
  type LifeAreaEventRow,
  type LifeMeasurementRow,
} from '@/lib/life/domain/areas';
import {
  filterRecipesCatalog,
  RECIPES_CATALOG,
} from '@/lib/life/domain/recipes-catalog';

describe('Life OS V2 Areas domain & 50+ recipes catalog', () => {
  it('ships >= 50 structured budget Ukrainian recipes with unique ids, ingredients, and steps', () => {
    expect(RECIPES_CATALOG.length).toBeGreaterThanOrEqual(50);
    const ids = new Set(RECIPES_CATALOG.map((r) => r.id));
    expect(ids.size).toBe(RECIPES_CATALOG.length);

    for (const r of RECIPES_CATALOG) {
      expect(r.title.trim().length).toBeGreaterThan(2);
      expect(r.minutes).toBeGreaterThanOrEqual(3);
      expect(r.basePortions).toBeGreaterThanOrEqual(1);
      expect(r.estimatedMinor).toBeGreaterThan(0);
      expect(r.ingredients.length).toBeGreaterThanOrEqual(2);
      expect(r.steps.length).toBeGreaterThanOrEqual(2);
    }

    const fastBreakfasts = filterRecipesCatalog(RECIPES_CATALOG, {
      category: 'breakfast',
      maxMinutes: 15,
    });
    expect(fastBreakfasts.length).toBeGreaterThanOrEqual(5);
    expect(fastBreakfasts.every((r) => r.category === 'breakfast' && r.minutes <= 15)).toBe(true);

    const buckwheat = filterRecipesCatalog(RECIPES_CATALOG, { query: 'гречк' });
    expect(buckwheat.length).toBeGreaterThanOrEqual(2);
  });

  it('scales recipe portions and subtracts pantry stock across г/кг and мл/л', () => {
    const sample = RECIPES_CATALOG[0];
    const doubled = scaleRecipeIngredients(sample.ingredients, sample.basePortions, sample.basePortions * 2);
    expect(doubled[0].qty).toBeCloseTo(sample.ingredients[0].qty * 2, 2);

    const diff = computeRecipeShoppingDiff(
      [
        { name: 'Гречка', qty: 300, unit: 'г' },
        { name: 'Молоко', qty: 500, unit: 'мл' },
        { name: 'Яйця', qty: 4, unit: 'шт' },
      ],
      [
        { name: 'гречка', qty: 0.2, unit: 'кг' }, // 200 г -> залишиться купити 100 г
        { name: 'Молоко', qty: 1, unit: 'л' }, // 1000 мл -> повністю покрито
      ],
    );
    expect(diff.toBuy).toEqual([
      { name: 'Гречка', qty: 100, unit: 'г' },
      { name: 'Яйця', qty: 4, unit: 'шт' },
    ]);
    expect(diff.coveredCount).toBe(1);
  });

  it('computes Car fuel consumption (L/100km), cost per km, and open defects from V2 events', () => {
    const events: LifeAreaEventRow[] = [
      {
        id: 'e1',
        user_id: 'u1',
        area: 'car',
        kind: 'fuel',
        entity_id: 'v1',
        project_id: null,
        aim_id: null,
        task_id: null,
        transaction_id: null,
        title: 'Заправка А95',
        body: '',
        occurred_on: '2026-12-10',
        due_date: null,
        completed_at: null,
        metric_value: 200000, // odometer km
        estimate_minor: 220000, // 2200 UAH
        reserve_in_budget: false,
        facts: { liters: 40, odometerKm: 200000 },
        archived_at: null,
        created_at: '2026-12-10T10:00:00Z',
        updated_at: '2026-12-10T10:00:00Z',
        deleted_at: null,
      },
      {
        id: 'e2',
        user_id: 'u1',
        area: 'car',
        kind: 'fuel',
        entity_id: 'v1',
        project_id: null,
        aim_id: null,
        task_id: null,
        transaction_id: null,
        title: 'Заправка А95',
        body: '',
        occurred_on: '2026-12-25',
        due_date: null,
        completed_at: null,
        metric_value: 200500, // +500 km
        estimate_minor: 247500, // 2475 UAH
        reserve_in_budget: false,
        facts: { liters: 45, odometerKm: 200500 },
        archived_at: null,
        created_at: '2026-12-25T10:00:00Z',
        updated_at: '2026-12-25T10:00:00Z',
        deleted_at: null,
      },
      {
        id: 'e3',
        user_id: 'u1',
        area: 'car',
        kind: 'defect',
        entity_id: 'v1',
        project_id: null,
        aim_id: null,
        task_id: null,
        transaction_id: null,
        title: 'Стук передньої підвіски',
        body: '',
        occurred_on: '2026-12-28',
        due_date: '2027-01-10',
        completed_at: null,
        metric_value: null,
        estimate_minor: 350000,
        reserve_in_budget: true,
        facts: {},
        archived_at: null,
        created_at: '2026-12-28T10:00:00Z',
        updated_at: '2026-12-28T10:00:00Z',
        deleted_at: null,
      },
    ];

    const summary = computeCarSummary(events, 'v1', 200000);
    expect(summary.latestOdometerKm).toBe(200500);
    expect(summary.avgLitersPer100Km).toBeCloseTo(9.0, 1); // 45L / 500km * 100
    expect(summary.openDefectsCount).toBe(1);
    expect(summary.totalSpentMinor).toBe(467500);
    expect(summary.plannedRepairMinor).toBe(350000);
  });

  it('merges health_connect telemetry over manual entries per day and computes 7-day averages', () => {
    const measurements: LifeMeasurementRow[] = [
      {
        id: 'm1',
        user_id: 'u1',
        day: '2027-01-01',
        source: 'manual',
        weight_grams: 78500,
        steps: 3000,
        sleep_minutes: null,
        energy: 4,
        training_minutes: 35,
        note: '',
        synced_at: null,
        created_at: '2027-01-01T08:00:00Z',
        updated_at: '2027-01-01T08:00:00Z',
      },
      {
        id: 'm2',
        user_id: 'u1',
        day: '2027-01-01',
        source: 'health_connect',
        weight_grams: null,
        steps: 9200,
        sleep_minutes: 455,
        energy: null,
        training_minutes: 45,
        note: '',
        synced_at: '2027-01-01T21:00:00Z',
        created_at: '2027-01-01T21:00:00Z',
        updated_at: '2027-01-01T21:00:00Z',
      },
    ];

    const summary = computeHealthSummary(measurements, '2027-01-01');
    expect(summary.healthConnectConnected).toBe(true);
    expect(summary.todaySteps).toBe(9200);
    expect(summary.todaySleepMinutes).toBe(455);
    expect(summary.latestWeightKg).toBe(78.5);
    expect(summary.todayEnergy).toBe(4);
    expect(formatSleepUk(455)).toBe('7 год 35 хв');
  });

  it('detects upcoming birthdays across year boundaries and builds 9 Area Hub cards', () => {
    const people: LifeAreaEntityRow[] = [
      {
        id: 'p1',
        user_id: 'u1',
        area: 'people',
        kind: 'person',
        title: 'Олександр',
        notes: 'Друг',
        metadata: { birthday: '1994-01-08', relation: 'Друг' },
        archived_at: null,
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
        deleted_at: null,
      },
    ];
    const alerts = computePeopleAlerts(people, [], '2026-12-28');
    expect(alerts.upcomingBirthdays).toHaveLength(1);
    expect(alerts.upcomingBirthdays[0].daysUntil).toBe(11);

    const cards = buildAreaHubCards({
      entities: people,
      events: [],
      measurements: [],
      meals: [],
      tasks: [],
      today: '2027-01-01',
    });
    expect(cards).toHaveLength(9);
    expect(cards.find((c) => c.key === 'kitchen')?.badge).toContain('5');
  });

  it('aggregates multiple menu recipes and subtracts shared pantry stock in computeMenuShoppingDiff', () => {
    const r1 = RECIPES_CATALOG.find((r) => r.id === 'br-oatmeal-apple')!;
    const r2 = RECIPES_CATALOG.find((r) => r.id === 'br-savory-oats')!;
    // Both recipes use "Вівсяні пластівці" 70g per 1 portion -> 2 + 1 = 210g total
    const result = computeMenuShoppingDiff(
      [
        { recipe: r1, portions: 2 },
        { recipe: r2, portions: 1 },
      ],
      [{ name: 'Вівсяні пластівці', qty: 100, unit: 'г' }],
    );
    const oats = result.toBuy.find((i) => i.name.toLocaleLowerCase('uk').includes('вівсян'));
    expect(oats).toBeDefined();
    expect(oats?.qty).toBe(110);
    expect(oats?.unit).toBe('г');
  });

  it('never rounds tiny кг/л remainders to 0 in computeRecipeShoppingDiff (Review #7)', () => {
    const diff = computeRecipeShoppingDiff(
      [{ name: 'Гречка', qty: 1, unit: 'кг' }],
      [{ name: 'Гречка', qty: 996, unit: 'г' }],
    );
    expect(diff.toBuy).toHaveLength(1);
    expect(diff.toBuy[0].qty).toBeGreaterThan(0);
    expect(diff.toBuy[0]).toEqual({ name: 'Гречка', qty: 4, unit: 'г' });
  });

  it('preserves manual training minutes when Health Connect reports 0 (Review #3)', () => {
    const measurements: LifeMeasurementRow[] = [
      {
        id: 'm-man',
        user_id: 'u1',
        day: '2027-01-01',
        source: 'manual',
        weight_grams: null,
        steps: null,
        sleep_minutes: null,
        energy: 4,
        training_minutes: 35,
        note: '',
        synced_at: null,
        created_at: '2027-01-01T18:00:00Z',
        updated_at: '2027-01-01T18:00:00Z',
      },
      {
        id: 'm-hc',
        user_id: 'u1',
        day: '2027-01-01',
        source: 'health_connect',
        weight_grams: null,
        steps: 8500,
        sleep_minutes: 420,
        energy: null,
        training_minutes: 0,
        note: '',
        synced_at: '2027-01-01T21:00:00Z',
        created_at: '2027-01-01T21:00:00Z',
        updated_at: '2027-01-01T21:00:00Z',
      },
    ];
    const summary = computeHealthSummary(measurements, '2027-01-01');
    expect(summary.todayTrainingMinutes).toBe(35);
    expect(summary.todayManualTrainingMinutes).toBe(35);
  });

  it('validates real calendar birthdays and maps 02-29 safely in non-leap years (Review #8)', () => {
    expect(isValidBirthdayInput('')).toBe(true);
    expect(isValidBirthdayInput('1994-01-08')).toBe(true);
    expect(isValidBirthdayInput('02-29')).toBe(true);
    expect(isValidBirthdayInput('2000-02-31')).toBe(false);
    expect(isValidBirthdayInput('04-31')).toBe(false);
    expect(isValidBirthdayInput('14.05.1995')).toBe(false);

    const people: LifeAreaEntityRow[] = [
      {
        id: 'p-leap',
        user_id: 'u1',
        area: 'people',
        kind: 'person',
        title: 'Високосник',
        notes: '',
        metadata: { birthday: '2000-02-29' },
        archived_at: null,
        created_at: '2027-01-01T00:00:00Z',
        updated_at: '2027-01-01T00:00:00Z',
        deleted_at: null,
      },
      {
        id: 'p-bad',
        user_id: 'u1',
        area: 'people',
        kind: 'person',
        title: 'Некоректна дата',
        notes: '',
        metadata: { birthday: '2000-02-31' },
        archived_at: null,
        created_at: '2027-01-01T00:00:00Z',
        updated_at: '2027-01-01T00:00:00Z',
        deleted_at: null,
      },
    ];
    // 2027 is non-leap: 02-29 maps to 2027-02-28 (8 days from 2027-02-20), invalid 02-31 ignored
    const alerts = computePeopleAlerts(people, [], '2027-02-20');
    expect(alerts.upcomingBirthdays).toHaveLength(1);
    expect(alerts.upcomingBirthdays[0].entityId).toBe('p-leap');
    expect(alerts.upcomingBirthdays[0].daysUntil).toBe(8);
  });
});
