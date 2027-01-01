import { parseMoneyToMinor } from '@/lib/life/domain/money';
import { DebtsWorkspace } from '@/components/life/debts/DebtsWorkspace';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { computeDebtSchedule } from '@/lib/life/domain/debts';
import { computeDebtMotivatorPresets } from '@/lib/life/domain/finance-view';
import {
  getDebtDetail,
  getDebtsStrategyPair,
  listDebts,
  listDebtTerms,
} from '@/lib/life/services/debts';
import { listAccountsWithBalances } from '@/lib/life/services/finance';
import { getOrCreateSettings } from '@/lib/life/services/settings';

const MOTIVATOR_EXTRAS_MINOR = [100_000, 300_000, 500_000] as const;

export default async function LifeDebtsPage({
  searchParams,
}: {
  searchParams: Promise<{ extra?: string }>;
}) {
  const raw = (await searchParams).extra;
  const extra = typeof raw === 'string' ? parseMoneyToMinor(raw) : 0;
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  const today = dateInTimeZone(settings.timezone);

  const [debts, accounts, strategies, terms] = await Promise.all([
    listDebts(supabase, user.id, { asOf: today }),
    listAccountsWithBalances(supabase, user.id),
    getDebtsStrategyPair(supabase, user.id, extra ?? 0),
    listDebtTerms(supabase, user.id),
  ]);
  const { snowball, avalanche } = strategies;

  const details = await Promise.all(debts.map((d) => getDebtDetail(supabase, user.id, d.id)));
  const paymentsByDebt = Object.fromEntries(details.map((d) => [d.debt.id, d.payments]));

  const schedulesByDebt = Object.fromEntries(
    debts
      .filter((d) => d.status === 'open')
      .map((d) => {
        const mode = d.minimum_payment_minor ? 'minimum' : 'annuity';
        const res = computeDebtSchedule({
          remaining_minor: d.remaining_minor,
          interest_rate_bps: d.interest_rate_bps,
          minimum_payment_minor: d.minimum_payment_minor,
          payment_day: d.payment_day,
          due_date: d.due_date,
          today,
          mode,
        });
        return [d.id, res];
      }),
  );

  const openOwe = debts.filter((d) => d.direction === 'owe' && d.status === 'open');
  const motivatorPresets = computeDebtMotivatorPresets(
    openOwe,
    'avalanche',
    MOTIVATOR_EXTRAS_MINOR,
  );

  return (
    <DebtsWorkspace
      invalidExtra={extra === null}
      today={today}
      timezone={settings.timezone}
      terms={terms}
      debts={debts}
      accounts={accounts.filter((a) => !a.archived_at)}
      paymentsByDebt={paymentsByDebt}
      schedulesByDebt={schedulesByDebt}
      snowball={snowball}
      avalanche={avalanche}
      motivatorPresets={motivatorPresets}
    />
  );
}
