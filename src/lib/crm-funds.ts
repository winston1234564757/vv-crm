import { createAdminClient } from "./supabase/admin";

// Internal helpers for inventory and repairs only. Do not export them as Server Actions.
// The source operation still commits separately until B06 and B09.
export async function deductReinvestFund(amount: number) {
  if (!amount || !Number.isFinite(amount)) return;
  await move(-Math.round(amount), 0);
}

async function move(reinvest: number, profit: number) {
  const { error } = await createAdminClient().rpc("apply_crm_fund_delta", {
    p_reinvest: reinvest,
    p_profit: profit,
  });
  if (error) throw new Error("Первинну операцію записано. Не повторюйте її. Потрібна звірка фондів.");
}

interface Income { amount: number; costPrice?: number }

async function split({amount, costPrice = 0}: Income, direction: 1 | -1) {
  if (!amount || amount < 0) return;
  const {data,error} = await createAdminClient().from("settings")
    .select("value").eq("key","finance_distribution_shares").maybeSingle();
  if (error) throw new Error("Оплату записано. Перевірте розподіл фондів перед іншими діями.");
  const share = (data?.value as {reinvest_percent?: number} | null)?.reinvest_percent ?? 40;
  if (!Number.isFinite(share) || share < 0 || share > 100) throw new Error("Перевірте відсотки фондів");
  const total = Math.round(amount);
  const cost = Math.min(total, Math.max(0, Math.round(costPrice)));
  const reinvest = cost + Math.round((total - cost) * share / 100);
  await move(direction * reinvest, direction * (total - reinvest));
}

export async function allocateCashIncome(income: Income) {
  await split(income, 1);
}

export async function reverseCashIncome(income: Income) {
  await split(income, -1);
}
