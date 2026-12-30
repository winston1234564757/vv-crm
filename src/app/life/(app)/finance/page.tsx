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
  listAccountsWithBalances,
  listAssetsWithValuations,
  listCategories,
  listRecurring,
  listSinkingFundsWithProgress,
  listTransactions,
} from '@/lib/life/services/finance';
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
    accounts,
    categories,
    transactions,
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
  ] = await Promise.all([
    getFinanceSummary(supabase, user.id, month),
    listAccountsWithBalances(supabase, user.id,today,true),
    listCategories(supabase, user.id, true),
    listTransactions(supabase, user.id, { limit: 100 }),
    supabase.from('life_debt_payments').select('transaction_id').eq('user_id',user.id).is('deleted_at',null).not('transaction_id','is',null),
    getBudgetsForMonth(supabase, user.id, month),
    listRecurring(supabase, user.id),
    getFinanceForecast(supabase, user.id, month),
    listSinkingFundsWithProgress(supabase, user.id),
    listAssetsWithValuations(supabase, user.id, today),
    getNetWorth(supabase, user.id, today, 6),
    getFinanceAnalytics(supabase, user.id, monthStart, analyticsTo, 'category'),
    getFinanceAnalytics(supabase, user.id, analyticsFrom, analyticsTo, 'month'),
    loadReserves(supabase, user.id, today).catch(() => null),
    pendingPayouts(supabase, user.id).catch(() => null),
    planSnapshot(supabase,user.id).catch(()=>null),
  ]);

  return (
    <FinanceWorkspace
      ownerId={user.id}
      snapshot={snapshot}
      today={today}
      month={month}
      summary={summary}
      accounts={accounts}
      categories={categories}
      transactions={transactions}
      paymentIds={(linkedPayments.data ?? []).map(row=>String(row.transaction_id))}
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
    />
  );
}
