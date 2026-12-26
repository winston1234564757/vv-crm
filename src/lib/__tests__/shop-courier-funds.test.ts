import { beforeEach, describe, expect, it, vi } from "vitest";
import { allocateCashIncome, reverseCashIncome } from "@/lib/actions/finance";

const settings = vi.hoisted(() => new Map<string, Record<string, number>>());
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table !== "settings") throw new Error(table);
      return {
        select: () => ({
          eq: (_field: string, key: string) => ({
            maybeSingle: async () => ({ data: { value: settings.get(key) } }),
          }),
        }),
        upsert: async ({ key, value }: { key: string; value: Record<string, number> }) => {
          settings.set(key, value);
          return { error: null };
        },
      };
    },
  }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/utils/rbac", () => ({ requireRole: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const balances = () => [
  settings.get("finance_reinvest_fund")?.amount,
  settings.get("finance_profit_fund")?.amount,
];

describe("Courier POS proceeds with an unchanged distribution and no advance", () => {
  beforeEach(() => {
    settings.clear();
    settings.set("finance_distribution_shares", { reinvest_percent: 40, profit_percent: 60 });
    settings.set("finance_reinvest_fund", { amount: 1400 });
    settings.set("finance_profit_fund", { amount: 800 });
  });

  it.each([
    [10500, 9000, 1500],
    [10400, 8960, 1440],
  ])("allocates and reverses exactly %i gross with the current settings", async (amount, reinvest, profit) => {
    const income = { amount, costPrice: 8000 };
    await allocateCashIncome(income);
    expect(balances()).toEqual([1400 + reinvest, 800 + profit]);
    expect(reinvest + profit).toBe(amount);
    await reverseCashIncome(income);
    expect(balances()).toEqual([1400, 800]);
  });
});
