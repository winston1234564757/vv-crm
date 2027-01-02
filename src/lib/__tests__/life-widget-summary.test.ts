import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LifeSupabase } from '@/lib/life/supabase/server';

const mockListTasks = vi.fn();
const mockListProjects = vi.fn();
const mockLoadPlan = vi.fn();
const mockListAccountsAndTransactionsWithRunning = vi.fn();
const mockListCategories = vi.fn();
const mockLoadReserves = vi.fn();
const mockListDebts = vi.fn();
const mockListHabitsWithLogs = vi.fn();
const mockListAimsWithLinks = vi.fn();
const mockListMeasurements = vi.fn();

vi.mock('@/lib/life/services/tasks', () => ({
  listTasks: (...args: unknown[]) => mockListTasks(...args),
}));

vi.mock('@/lib/life/services/projects', () => ({
  listProjects: (...args: unknown[]) => mockListProjects(...args),
}));

vi.mock('@/lib/life/services/plan', () => ({
  loadPlan: (...args: unknown[]) => mockLoadPlan(...args),
}));

vi.mock('@/lib/life/services/finance', () => ({
  listAccountsAndTransactionsWithRunning: (...args: unknown[]) =>
    mockListAccountsAndTransactionsWithRunning(...args),
  listCategories: (...args: unknown[]) => mockListCategories(...args),
}));

vi.mock('@/lib/life/services/reserves', () => ({
  loadReserves: (...args: unknown[]) => mockLoadReserves(...args),
}));

vi.mock('@/lib/life/services/debts', () => ({
  listDebts: (...args: unknown[]) => mockListDebts(...args),
}));

vi.mock('@/lib/life/services/habits', () => ({
  listHabitsWithLogs: (...args: unknown[]) => mockListHabitsWithLogs(...args),
}));

vi.mock('@/lib/life/services/aims', () => ({
  listAimsWithLinks: (...args: unknown[]) => mockListAimsWithLinks(...args),
}));

vi.mock('@/lib/life/services/areas', () => ({
  listMeasurements: (...args: unknown[]) => mockListMeasurements(...args),
}));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const CAT_FOOD_ID = '22222222-2222-4222-8222-222222222222';
const CAT_ARCHIVED_COFFEE_ID = '33333333-3333-4333-8333-333333333333';
const ACC_CARD_ID = '44444444-4444-4444-8444-444444444444';

describe('buildWidgetSummary (v2.1.1 full catalog + debts)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListTasks.mockResolvedValue([]);
    mockListProjects.mockResolvedValue([]);
    mockLoadPlan.mockResolvedValue({ body: { journal: [] }, histories: {} });
    mockLoadReserves.mockResolvedValue(null);
    mockListHabitsWithLogs.mockResolvedValue({ habits: [], logs: [] });
    mockListAimsWithLinks.mockResolvedValue({ aims: [], links: [], source: 'v2' });
    mockListMeasurements.mockResolvedValue([]);
  });

  it('expands a single DB category with full expense/income presets, excludes archived, and sums total_debt_minor', async () => {
    mockListAccountsAndTransactionsWithRunning.mockResolvedValue({
      accounts: [{ id: ACC_CARD_ID, name: 'Картка', balance_minor: 520000, archived_at: null }],
      transactions: [
        {
          id: '55555555-5555-4555-8555-555555555555',
          kind: 'expense',
          amount_minor: 14500,
          occurred_on: '2027-01-02',
          category_id: CAT_FOOD_ID,
          deleted_at: null,
        },
      ],
      futureTransactions: [],
    });

    mockListCategories.mockResolvedValue([
      {
        id: CAT_FOOD_ID,
        name: 'Продукти',
        kind: 'expense',
        is_system: false,
        archived_at: null,
        deleted_at: null,
      },
      {
        id: CAT_ARCHIVED_COFFEE_ID,
        name: 'Кава',
        kind: 'expense',
        is_system: false,
        archived_at: '2026-12-01T00:00:00.000Z',
        deleted_at: null,
      },
    ]);

    mockListDebts.mockResolvedValue([
      {
        id: '66666666-6666-4666-8666-666666666666',
        title: 'Кредитка',
        status: 'open',
        direction: 'owe',
        principal_minor: 1000000,
        remaining_minor: 650000,
        paid_minor: 350000,
        archived_at: null,
        deleted_at: null,
      },
      {
        id: '77777777-7777-4777-8777-777777777777',
        title: 'Розстрочка',
        status: 'open',
        direction: 'owe',
        principal_minor: 400000,
        remaining_minor: 200000,
        paid_minor: 200000,
        archived_at: null,
        deleted_at: null,
      },
    ]);

    const { buildWidgetSummary } = await import('@/lib/life/services/widget-summary');
    const summary = await buildWidgetSummary(
      {} as LifeSupabase,
      USER_ID,
      'Europe/Kyiv',
      new Date('2027-01-02T11:00:00.000Z'),
    );

    expect(mockListCategories).toHaveBeenCalledWith(expect.anything(), USER_ID, true);

    // 20 catalog presets minus 1 archived ("Кава") = 19, with used "Продукти" first
    expect(summary.quick_capture.expense_categories).toHaveLength(19);
    expect(summary.quick_capture.expense_categories[0]).toEqual({
      id: CAT_FOOD_ID,
      name: 'Продукти',
    });
    expect(summary.quick_capture.expense_categories.some((c) => c.name === 'Кава')).toBe(false);
    expect(summary.quick_capture.expense_categories.some((c) => c.name === 'Пальне' && c.id === null)).toBe(true);

    // All 5 standard income categories present even when DB has 0 income categories
    expect(summary.quick_capture.income_categories).toHaveLength(5);
    expect(summary.quick_capture.income_categories.map((c) => c.name)).toContain('Зарплата');

    // Money + Debts summary
    expect(summary.money.balance_minor).toBe(520000);
    expect(summary.money.spent_today_minor).toBe(14500);
    expect(summary.money.total_debt_minor).toBe(850000);
  });
});
