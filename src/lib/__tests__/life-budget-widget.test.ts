import { afterEach, expect, it, vi } from 'vitest';
import { loadReserves } from '../life/services/reserves';
import { listAccountsWithBalances, listSinkingFundsWithProgress } from '../life/services/finance';

vi.mock('../life/services/finance', () => ({
  listRecurring: vi.fn(async()=>[]),
  listAccountsWithBalances: vi.fn(),
  listSinkingFundsWithProgress: vi.fn(),
}));

afterEach(() => vi.useRealTimers());

function budgetDb(items: unknown[]) {
  return {
    from: (table:string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: table==='life_plans'?null:{ body: { days: 2, items }, revision: 1 }, error: null }),
        }),
      }),
    }),
  } as unknown as Parameters<typeof loadReserves>[0];
}

it('provides separately labeled balance and budget forecast from a confirmed read', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-29T12:00:00Z'));
  vi.mocked(listAccountsWithBalances).mockResolvedValue([{ balance_minor: 0 }] as Awaited<ReturnType<typeof listAccountsWithBalances>>);
  vi.mocked(listSinkingFundsWithProgress).mockResolvedValue([]);
  const snapshot = (await loadReserves(budgetDb([
    { id: crypto.randomUUID(), title: 'Payment', date: '2026-12-29', due: 12551 },
  ]), 'owner', '2026-12-29')).widgetSnapshot;
  expect(snapshot).toEqual({
    balanceMinor: 0,
    forecastMinor: -12551,
    forecastThrough: '2026-12-30',
    updatedAt: '2026-12-29T12:00:00.000Z',
  });
});

it('withholds missing figures without turning them into zero', async () => {
  vi.mocked(listSinkingFundsWithProgress).mockResolvedValue([]);
  vi.mocked(listAccountsWithBalances).mockResolvedValue([]);
  const empty = await loadReserves(budgetDb([]), 'owner', '2026-12-29');
  expect(empty.widgetSnapshot).toMatchObject({ balanceMinor: null, forecastMinor: null, forecastThrough: null });
  vi.mocked(listAccountsWithBalances).mockResolvedValue([{ balance_minor: 42 }] as Awaited<ReturnType<typeof listAccountsWithBalances>>);
  const noPlan = await loadReserves(budgetDb([]), 'owner', '2026-12-29');
  expect(noPlan.widgetSnapshot).toMatchObject({ balanceMinor: 42, forecastMinor: null, forecastThrough: null });
});
