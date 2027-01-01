import { FinanceWorkspace } from '@/components/life/finance/FinanceWorkspace';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { loadFinancePageData } from '@/lib/life/services/finance';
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

  const [data, budgetPlan, crmPayouts, snapshot, openDebts] = await Promise.all([
    loadFinancePageData(supabase, user.id, { month, today, txLimit: 200 }),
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
      summary={data.summary}
      accounts={data.accounts}
      categories={data.categories}
      transactions={data.transactions}
      futureTransactions={data.futureTransactions}
      paymentIds={data.paymentIds}
      budget={data.budget}
      recurring={data.recurring}
      forecast={data.forecast}
      funds={data.funds}
      assets={data.assets}
      netWorth={data.netWorth}
      analyticsByCategory={data.analyticsByCategory}
      analyticsByMonth={data.analyticsByMonth}
      budgetPlan={budgetPlan}
      crmPayouts={crmPayouts}
      totalDebtOweMinor={totalDebtOweMinor}
      openDebtsCount={openDebts.filter((d) => d.direction === 'owe').length}
    />
  );
}
