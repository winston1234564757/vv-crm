import { FinanceWorkspace } from '@/components/life/finance/FinanceWorkspace';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { addMonthsToMonthStart, monthEndDate, toMonthStart } from '@/lib/life/domain/finance';
import {
  getBudgetsForMonth,
  getFinanceAnalytics,
  getFinanceForecast,
  getFinanceSummary,
  getNetWorth,
  listAccountsAndTransactionsWithRunning,
  listAssetsWithValuations,
  listCategories,
  listRecurring,
  listSinkingFundsWithProgress,
} from '@/lib/life/services/finance';
import { listDebts } from '@/lib/life/services/debts';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { loadReserves } from '@/lib/life/services/reserves';
import { pendingPayouts } from '@/lib/life/services/payouts';
import { planSnapshot } from '@/lib/life/services/plan';

export default async function LifeFinancePage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  const today = dateInTimeZone(settings.timezone);
  const sp = await searchParams;
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month ?? '') ? (sp.month as string) : today.slice(0, 7);
  const monthStart = toMonthStart(month);
  const analyticsFrom = addMonthsToMonthStart(monthStart, -5);
  const analyticsTo = monthEndDate(monthStart);

  const [
    summary,
    ledger,
    categories,
    linkedPayments,
    budget,
    recurring,
    forecast,
    funds,
    assets,
    netWorth,
    analyticsByCategory,
    analyticsByMonth,
    budgetPlan,
    crmPayouts,
    snapshot,
    openDebts,
  ] = await Promise.all([
    getFinanceSummary(supabase, user.id, month, today),
    listAccountsAndTransactionsWithRunning(supabase, user.id, {
      asOfDate: today,
      limit: 200,
      requireComplete: true,
    }),
    listCategories(supabase, user.id, true),
    supabase
      .from('life_debt_payments')
      .select('transaction_id')
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .not('transaction_id', 'is', null),
    getBudgetsForMonth(supabase, user.id, month, today),
    listRecurring(supabase, user.id),
    getFinanceForecast(supabase, user.id, month, today),
    listSinkingFundsWithProgress(supabase, user.id),
    listAssetsWithValuations(supabase, user.id, today),
    getNetWorth(supabase, user.id, today, 6),
    getFinanceAnalytics(supabase, user.id, monthStart, analyticsTo, 'category', today),
    getFinanceAnalytics(supabase, user.id, analyticsFrom, analyticsTo, 'month', today),
    loadReserves(supabase, user.id, today).catch(() => null),
    pendingPayouts(supabase, user.id).catch(() => null),
    planSnapshot(supabase, user.id).catch(() => null),
    listDebts(supabase, user.id, { asOf: today, status: 'open' }).catch(() => []),
  ]);

  const totalDebtOweMinor = openDebts
    .filter((d) => d.direction === 'owe')
    .reduce((sum, d) => sum + d.remaining_minor, 0);

  return (
    <FinanceWorkspace
      ownerId={user.id}
      snapshot={snapshot}
      today={today}
      month={month}
      summary={summary}
      accounts={ledger.accounts}
      categories={categories}
      transactions={ledger.transactions}
      futureTransactions={ledger.futureTransactions}
      paymentIds={(linkedPayments.data ?? []).map((row) => String(row.transaction_id))}
      budget={budget}
      recurring={recurring}
      forecast={forecast}
      funds={funds}
      assets={assets}
      netWorth={netWorth}
      analyticsByCategory={analyticsByCategory.group_by === 'category' ? analyticsByCategory.items : []}
      analyticsByMonth={analyticsByMonth.group_by === 'month' ? analyticsByMonth.items : []}
      budgetPlan={budgetPlan}
      crmPayouts={crmPayouts}
      totalDebtOweMinor={totalDebtOweMinor}
      openDebtsCount={openDebts.filter((d) => d.direction === 'owe').length}
    />
  );
}
