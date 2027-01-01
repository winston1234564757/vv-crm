import { parseMoneyToMinor } from '@/lib/life/domain/money';
import { DebtsWorkspace } from '@/components/life/debts/DebtsWorkspace';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import {
  computeDebtSavings,
  computeDebtSchedule,
  computeDebtStrategy,
} from '@/lib/life/domain/debts';
import { computeDebtMotivatorPresets } from '@/lib/life/domain/finance-view';
import {
  listDebtsWithPayments,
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
  const extraMinor = extra ?? 0;
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  const today = dateInTimeZone(settings.timezone);

  // Single deduplicated batch: 0 N+1 getDebtDetail calls!
  const [{ debts, paymentsByDebt }, accounts, terms] = await Promise.all([
    listDebtsWithPayments(supabase, user.id, { asOf: today }),
    listAccountsWithBalances(supabase, user.id, today),
    listDebtTerms(supabase, user.id),
  ]);

  const openOwe = debts.filter((d) => d.direction === 'owe' && d.status === 'open');
  const snowBase = computeDebtStrategy(openOwe, 'snowball', 0);
  const avBase = computeDebtStrategy(openOwe, 'avalanche', 0);
  const snowScenario = extraMinor > 0 ? computeDebtStrategy(openOwe, 'snowball', extraMinor) : snowBase;
  const avScenario = extraMinor > 0 ? computeDebtStrategy(openOwe, 'avalanche', extraMinor) : avBase;
  const snowball = {
    ...snowScenario,
    savings: extraMinor > 0 ? computeDebtSavings(snowBase, snowScenario) : null,
  };
  const avalanche = {
    ...avScenario,
    savings: extraMinor > 0 ? computeDebtSavings(avBase, avScenario) : null,
  };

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
