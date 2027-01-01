'use client';

import { useActionState, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Landmark,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingDown,
} from 'lucide-react';
import {
  createDebtAction,
  createDebtPaymentAction,
  deleteDebtAction,
  deleteDebtPaymentAction,
  termsAction,
  type DebtActionState,
} from '@/app/life/(app)/debts/actions';
import { DrawerSheet } from '@/components/life/ui/DrawerSheet';
import { EmptyState } from '@/components/life/ui/EmptyState';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import { SegmentedControl } from '@/components/life/ui/SegmentedControl';
import ui from '@/components/life/ui/ui.module.css';
import { DebtPayoffChart, MoneyDisplay } from '@/components/life/finance/FinanceCharts';
import { generateClientUuid } from '../tasks/types';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import {
  computeDebtSavings,
  computeDebtSchedule,
  computeDebtStrategy,
  type DebtScheduleResult,
  type DebtStrategyResult,
  type DebtTermsRevision,
  type DebtWithBalance,
  type LifeDebtPaymentRow,
} from '@/lib/life/domain/debts';
import { interestQuote, splitPayment } from '@/lib/life/domain/settlement';
import { formatMinor, parseMoneyToMinor } from '@/lib/life/domain/money';
import type { DebtMotivatorPreset } from '@/lib/life/domain/finance-view';
import type { LifeAccountRow } from '@/lib/life/domain/finance';

type Props = {
  invalidExtra?: boolean;
  today: string;
  timezone: string;
  terms: DebtTermsRevision[] | null;
  debts: DebtWithBalance[];
  accounts: Array<LifeAccountRow & { balance_minor: number }>;
  paymentsByDebt: Record<string, LifeDebtPaymentRow[]>;
  schedulesByDebt: Record<string, DebtScheduleResult>;
  snowball: DebtStrategyResult;
  avalanche: DebtStrategyResult;
  motivatorPresets?: DebtMotivatorPreset[];
};

type DebtsView = 'active' | 'strategy' | 'closed';
type DrawerState =
  | null
  | { type: 'create' }
  | { type: 'pay'; debtId: string }
  | { type: 'terms'; debtId: string }
  | { type: 'details'; debtId: string };

const INITIAL: DebtActionState = {};

function displayDate(date: string) {
  return date.split('-').reverse().join('.');
}

function DotRail({ percent, onDark = false }: { percent: number; onDark?: boolean }) {
  const filled = Math.round((Math.min(100, Math.max(0, percent)) / 100) * 12);
  return (
    <div className="flex items-center gap-1.5" aria-hidden="true">
      {Array.from({ length: 12 }, (_, idx) => (
        <span
          key={idx}
          className="h-[6px] w-[6px] rounded-full"
          style={{
            backgroundColor:
              idx < filled
                ? onDark
                  ? '#FFFFFF'
                  : '#5B3CC4'
                : onDark
                  ? 'rgba(255,255,255,0.22)'
                  : 'rgba(20,21,24,0.12)',
          }}
        />
      ))}
    </div>
  );
}

/* Explicit-confirmation settlement form with idempotent draftId */
function SettlementForm({
  d,
  accounts,
  payments,
  today,
  onSuccess,
}: {
  d: DebtWithBalance;
  accounts: Props['accounts'];
  payments: LifeDebtPaymentRow[];
  today: string;
  onSuccess: () => void;
}) {
  const [amount, setAmount] = useState(
    d.minimum_payment_minor ? (d.minimum_payment_minor / 100).toFixed(2).replace('.', ',') : '',
  );
  const [fee, setFee] = useState('');
  const [manual, setManual] = useState('');
  const [showAdvancedSplit, setShowAdvancedSplit] = useState(false);
  const [account, setAccount] = useState(accounts[0]?.id ?? '');
  const [date, setDate] = useState(today);
  const draftId = useRef('');
  const draftIdInput = useRef<HTMLInputElement | null>(null);

  const [result, submit, pending] = useActionState(
    async (previous: DebtActionState, fields: FormData) => {
      const postedId = fields.get('id');
      const id = (typeof postedId === 'string' && postedId) || (draftId.current ||= generateClientUuid());
      if (!id) return { error: 'Не вдалося підготувати платіж. Онови сторінку.' };
      fields.set('id', id);
      try {
        const response = await createDebtPaymentAction(previous, fields);
        if (response.ok && draftId.current === id) {
          draftId.current = '';
          if (draftIdInput.current) draftIdInput.current.value = '';
          setAmount('');
          setFee('');
          setManual('');
          emitLifeToast({ message: 'Платіж по боргу проведено', tone: 'ok' });
          onSuccess();
        }
        return response;
      } catch {
        return { error: 'Не вдалося підтвердити платіж. Повтори спробу з цією ж чернеткою.' };
      }
    },
    INITIAL,
  );

  const start = payments[0]?.paid_on && payments[0].paid_on > d.start_date ? payments[0].paid_on : d.start_date;
  if (!accounts.length) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-[var(--life-text-muted)]">
          Щоб провести платіж, потрібен хоча б один активний рахунок у «Фінансах».
        </p>
        <Link
          href="/life/finance"
          className="inline-flex min-h-11 items-center rounded-full bg-[#141518] px-5 text-sm font-medium text-[#FCFCFA]"
        >
          Додати рахунок у Фінансах →
        </Link>
      </div>
    );
  }
  if (today < start) {
    return <p className="text-sm text-[var(--life-text-muted)]">Перший платіж можна провести з {displayDate(start)}.</p>;
  }

  const quote = isValidIsoDate(date) && date >= start && date <= today ? interestQuote(d, payments, date) : null;
  const charge = parseMoneyToMinor(fee || '0');
  const due = manual.trim() ? parseMoneyToMinor(manual) : quote?.interest;
  const total = parseMoneyToMinor(amount);
  const split =
    quote && due != null && charge != null && total != null
      ? splitPayment(total, due, charge, d.remaining_minor)
      : null;
  const acc = accounts.find((a) => a.id === account);
  const out = d.direction === 'owe';
  const fullCloseMinor = d.remaining_minor + (due ?? 0) + (charge ?? 0);

  // Live motivation: estimate days saved by this payment when minimum payment is set
  let liveDaysSaved = 0;
  let liveInterestSavedMinor = 0;
  if (out && split && split.principal > 0 && d.minimum_payment_minor && d.minimum_payment_minor > 0) {
    const before = computeDebtSchedule({
      remaining_minor: d.remaining_minor,
      interest_rate_bps: d.interest_rate_bps,
      minimum_payment_minor: d.minimum_payment_minor,
      payment_day: d.payment_day,
      due_date: d.due_date,
      today,
      mode: 'minimum',
    });
    const afterRemaining = Math.max(0, d.remaining_minor - split.principal);
    if (before.ok) {
      if (afterRemaining === 0) {
        liveDaysSaved = before.months * 30;
        liveInterestSavedMinor = before.total_interest_minor;
      } else {
        const after = computeDebtSchedule({
          remaining_minor: afterRemaining,
          interest_rate_bps: d.interest_rate_bps,
          minimum_payment_minor: d.minimum_payment_minor,
          payment_day: d.payment_day,
          due_date: d.due_date,
          today,
          mode: 'minimum',
        });
        if (after.ok) {
          liveDaysSaved = Math.max(0, (before.months - after.months) * 30);
          liveInterestSavedMinor = Math.max(0, before.total_interest_minor - after.total_interest_minor);
        }
      }
    }
  }

  return (
    <form
      action={submit}
      onSubmit={() => {
        draftId.current ||= generateClientUuid();
        if (draftIdInput.current) draftIdInput.current.value = draftId.current;
      }}
      className="space-y-4 text-sm"
      aria-busy={pending}
    >
      <input type="hidden" ref={draftIdInput} name="id" />
      <input type="hidden" name="debt_id" value={d.id} />
      <input type="hidden" name="quoted_interest_minor" value={due ?? ''} />
      <input type="hidden" name="quoted_balance_minor" value={d.remaining_minor} />

      <div className="rounded-[18px] bg-[var(--life-surface-subtle)] p-4">
        <label className="block text-[12px] font-medium text-[var(--life-text-muted)]">
          Уся сума платежу, ₴
          <input
            inputMode="decimal"
            name="amount"
            required
            autoFocus
            value={amount}
            placeholder="0,00"
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1 block w-full bg-transparent text-[1.875rem] font-bold tracking-[-0.03em] text-[#141518] tabular-nums focus:outline-none"
          />
        </label>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {d.minimum_payment_minor && d.minimum_payment_minor > 0 && (
            <button
              type="button"
              onClick={() => setAmount((d.minimum_payment_minor! / 100).toFixed(2).replace('.', ','))}
              className="min-h-8 rounded-full bg-white px-3 text-[12px] font-medium text-[#141518]"
            >
              Мінімум · {formatMinor(d.minimum_payment_minor)}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              setAmount((fullCloseMinor / 100).toFixed(2).replace('.', ','))
            }
            className="min-h-8 rounded-full bg-[#DFD4FF] px-3 text-[12px] font-semibold text-[#141518]"
          >
            Закрити повністю · {formatMinor(fullCloseMinor)}
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
          <span>Рахунок</span>
          <select
            name="account_id"
            required
            value={account}
            onChange={(e) => setAccount(e.target.value)}
            className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {formatMinor(a.balance_minor)}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
          <span>Дата платежу</span>
          <input
            type="date"
            required
            name="paid_on"
            value={date}
            min={start}
            max={today}
            onChange={(e) => setDate(e.target.value)}
            className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {quote ? (
          <p className="text-[12.5px] text-[var(--life-text-muted)] tabular-nums">
            Нараховано відсотків за {quote.days} дн.:{' '}
            <strong className="text-[#141518]">{formatMinor(quote.interest)}</strong>
          </p>
        ) : <span />}
        <button
          type="button"
          onClick={() => setShowAdvancedSplit((v) => !v)}
          className="min-h-8 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
        >
          {showAdvancedSplit ? 'Сховати уточнення' : 'Уточнити відсотки та комісію'}
        </button>
      </div>

      {showAdvancedSplit ? (
        <div className="grid gap-3 rounded-[16px] bg-[var(--life-surface-subtle)] p-3 sm:grid-cols-2">
          <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
            <span>Комісія в сумі, ₴</span>
            <input
              inputMode="decimal"
              name="fee"
              value={fee}
              placeholder="0,00"
              onChange={(e) => setFee(e.target.value)}
              className="min-h-10 w-full rounded-[10px] bg-white px-3 text-[13.5px] text-[#141518] tabular-nums"
            />
          </label>

          <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
            <span>Відсотки за випискою, ₴</span>
            <input
              inputMode="decimal"
              name="interest"
              placeholder="Розрахунок автоматично"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              className="min-h-10 w-full rounded-[10px] bg-white px-3 text-[13.5px] text-[#141518] tabular-nums"
            />
          </label>
        </div>
      ) : (
        <>
          <input type="hidden" name="fee" value={fee} />
          <input type="hidden" name="interest" value={manual} />
        </>
      )}

      {split && total != null && acc ? (
        <div
          aria-live="polite"
          className="space-y-1.5 rounded-[16px] bg-[#DFD4FF]/65 p-3.5 text-[13px] text-[#141518] tabular-nums"
        >
          <div className="flex justify-between gap-2">
            <span className="text-[#392D5C]">Розподіл</span>
            <span className="font-medium">
              Тіло {formatMinor(split.principal)} · % {formatMinor(split.interest)}
              {charge ? ` · Ком. ${formatMinor(charge)}` : ''}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#392D5C]">Залишок боргу після платежу</span>
            <strong>{formatMinor(d.remaining_minor - split.principal)}</strong>
          </div>
          {liveDaysSaved > 0 && (
            <div className="flex justify-between gap-2 text-[#0A7A53]">
              <span>Наближає до свободи</span>
              <strong>
                −{liveDaysSaved} дн.
                {liveInterestSavedMinor > 0 ? ` · −${formatMinor(liveInterestSavedMinor)} %` : ''}
              </strong>
            </div>
          )}
          {split.carry > 0 && (
            <div className="flex justify-between gap-2 text-[#9A5508]">
              <span>Перенесені відсотки</span>
              <strong>{formatMinor(split.carry)}</strong>
            </div>
          )}
          <div className="flex justify-between gap-2 border-t border-black/[0.08] pt-1.5">
            <span className="text-[#392D5C]">{acc.name} після операції</span>
            <strong className={out && acc.balance_minor < total ? 'text-[#B62539]' : 'text-[#141518]'}>
              {formatMinor(acc.balance_minor + (out ? -total : total))}
            </strong>
          </div>
        </div>
      ) : amount ? (
        <p role="alert" className="rounded-[12px] bg-[var(--life-error-tint)] px-3 py-2 text-[12.5px] text-[var(--life-error)]">
          Перевір дату, комісію й суму: погашення тіла не може перевищувати залишок боргу.
        </p>
      ) : null}

      {result.error && (
        <p role="alert" className="rounded-[12px] bg-[var(--life-error-tint)] px-3 py-2 text-[13px] text-[var(--life-error)]">
          {result.error}
        </p>
      )}

      <div className="sticky bottom-0 -mx-1 bg-white/95 px-1 pt-2 pb-1 backdrop-blur-sm">
        <button
          type="submit"
          disabled={pending || !split || !acc}
          className="min-h-12 w-full rounded-full bg-[#141518] px-5 text-[14.5px] font-semibold text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-45"
        >
          {pending
            ? 'Проводжу платіж…'
            : `${out ? 'Підтвердити погашення' : 'Підтвердити повернення'}${total ? ` · ${formatMinor(total)}` : ''}`}
        </button>
      </div>
    </form>
  );
}

function TermsEditForm({ d, onSuccess }: { d: DebtWithBalance; onSuccess: () => void }) {
  const [result, action, pending] = useActionState(async (prev: DebtActionState, fd: FormData) => {
    const res = await termsAction(prev, fd);
    if (res.ok) onSuccess();
    return res;
  }, INITIAL);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={d.id} />
      <input type="hidden" name="updated_at" value={d.updated_at} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
          <span>Річна ставка, %</span>
          <input
            name="rate"
            inputMode="decimal"
            defaultValue={(d.interest_rate_bps ?? 0) / 100}
            className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] font-semibold text-[#141518] tabular-nums"
          />
        </label>
        <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
          <span>Мінімум, ₴/міс</span>
          <input
            name="minimum"
            inputMode="decimal"
            defaultValue={d.minimum_payment_minor ? d.minimum_payment_minor / 100 : ''}
            className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] font-semibold text-[#141518] tabular-nums"
          />
        </label>
        <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
          <span>День платежу (1–31)</span>
          <input
            name="day"
            type="number"
            min={1}
            max={31}
            defaultValue={d.payment_day ?? ''}
            className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518] tabular-nums"
          />
        </label>
        <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
          <span>Погасити до</span>
          <input
            name="due"
            type="date"
            min={d.start_date}
            defaultValue={d.due_date ?? ''}
            className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]"
          />
        </label>
      </div>
      <p className="text-[12.5px] text-[var(--life-text-muted)]">
        Нова ставка діятиме з останнього платежу або від початку боргу. Історія платежів зберігається.
      </p>
      {result.error && (
        <p role="alert" className="rounded-[12px] bg-[var(--life-error-tint)] px-3 py-2 text-[13px] text-[var(--life-error)]">
          {result.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-full bg-[#141518] text-sm font-medium text-[#FCFCFA]"
      >
        {pending ? 'Зберігаю…' : 'Зберегти умови'}
      </button>
    </form>
  );
}

export function DebtsWorkspace({
  invalidExtra,
  today,
  timezone,
  terms,
  debts,
  accounts,
  paymentsByDebt,
  schedulesByDebt,
  snowball,
  motivatorPresets = [],
}: Props) {
  const [view, setView] = useState<DebtsView>(
    invalidExtra || snowball.extra_minor > 0 ? 'strategy' : 'active',
  );
  const [simExtraMinor, setSimExtraMinor] = useState<number>(snowball.extra_minor);
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [confirmDeleteDebtId, setConfirmDeleteDebtId] = useState<string | null>(null);
  const [confirmCancelPayId, setConfirmCancelPayId] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null);
  const [actionBusy, startDebtAction] = useTransition();

  const debtById = useMemo(() => new Map(debts.map((d) => [d.id, d])), [debts]);
  const activeDrawerDebt =
    drawer && drawer.type !== 'create' ? debtById.get(drawer.debtId) ?? null : null;

  const openDebts = useMemo(() => debts.filter((d) => d.status === 'open'), [debts]);
  const openOweDebts = useMemo(
    () => openDebts.filter((d) => d.direction === 'owe'),
    [openDebts],
  );
  const closedDebts = useMemo(() => debts.filter((d) => d.status === 'closed'), [debts]);

  const simStrategies = useMemo(() => {
    const baseSnow = computeDebtStrategy(openOweDebts, 'snowball', 0);
    const baseAv = computeDebtStrategy(openOweDebts, 'avalanche', 0);
    if (simExtraMinor <= 0) {
      return {
        baseAv,
        snowball: { ...baseSnow, savings: null },
        avalanche: { ...baseAv, savings: null },
      };
    }
    const nextSnow = computeDebtStrategy(openOweDebts, 'snowball', simExtraMinor);
    const nextAv = computeDebtStrategy(openOweDebts, 'avalanche', simExtraMinor);
    return {
      baseAv,
      snowball: { ...nextSnow, savings: computeDebtSavings(baseSnow, nextSnow) },
      avalanche: { ...nextAv, savings: computeDebtSavings(baseAv, nextAv) },
    };
  }, [openOweDebts, simExtraMinor]);

  const [createState, createAction, createPending] = useActionState(
    async (prev: DebtActionState, fd: FormData) => {
      const res = await createDebtAction(prev, fd);
      if (res.ok) {
        setDrawer(null);
        emitLifeToast({ message: 'Позику додано', tone: 'ok' });
      }
      return res;
    },
    INITIAL,
  );

  const totalOweRemaining = openDebts
    .filter((d) => d.direction === 'owe')
    .reduce((s, d) => s + d.remaining_minor, 0);
  const totalOwePrincipal = debts
    .filter((d) => d.direction === 'owe')
    .reduce((s, d) => s + d.principal_minor, 0);
  const totalOwePaid = debts
    .filter((d) => d.direction === 'owe')
    .reduce((s, d) => s + d.paid_minor, 0);
  const overallPaidPct =
    totalOwePrincipal > 0 ? Math.min(100, Math.round((totalOwePaid / totalOwePrincipal) * 100)) : 0;

  const totalOwedToMe = openDebts
    .filter((d) => d.direction === 'owed_to_me')
    .reduce((s, d) => s + d.remaining_minor, 0);

  const nextDebt = openDebts.find((d) => d.direction === 'owe');
  const nextDeadline = nextDebt?.deadline;
  const bestStrategy = simStrategies.avalanche.feasible ? simStrategies.avalanche : simStrategies.snowball;
  const activeSavings = simStrategies.avalanche.savings ?? simStrategies.snowball.savings;

  const formattedDateTime = useMemo(
    () => new Intl.DateTimeFormat('uk-UA', { timeZone: timezone, dateStyle: 'short', timeStyle: 'short' }),
    [timezone],
  );

  return (
    <div data-life-area="debts" className="mx-auto max-w-[1160px] space-y-6 pb-8">
      {/* Clean Craft Header */}
      <header className="flex flex-col gap-3.5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-[1.625rem] font-bold tracking-[-0.03em] leading-tight text-[#141518]">
              Борги
            </h1>
            <Link
              href="/life/finance"
              className="rounded-full bg-[var(--life-surface-subtle)] px-3 py-1 text-[12.5px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
            >
              ← Фінанси
            </Link>
          </div>
          <p className="text-[13.5px] text-[var(--life-text-muted)] tabular-nums">
            {openDebts.length} відкритих · {closedDebts.length} закритих
            {bestStrategy.feasible && bestStrategy.months
              ? ` · До свободи ${bestStrategy.months} міс.`
              : ''}
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-2.5 sm:w-auto">
          <SegmentedControl<DebtsView>
            ariaLabel="Режим боргів"
            value={view}
            onChange={setView}
            options={[
              { value: 'active', label: 'Активні', icon: <Landmark className="h-3.5 w-3.5" aria-hidden="true" /> },
              { value: 'strategy', label: 'Мотиватор', icon: <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" /> },
              { value: 'closed', label: `Закриті (${closedDebts.length})`, icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> },
            ]}
          />

          <button
            type="button"
            onClick={() => setDrawer({ type: 'create' })}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#141518] px-4 text-sm font-medium text-[#FCFCFA] shadow-[0_6px_16px_-8px_rgba(20,21,24,0.45)] hover:bg-[#23252a] sm:px-5"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Позика
          </button>
        </div>
      </header>

      {actionBanner ? (
        <div
          role={actionBanner.tone === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-[16px] px-4 py-2.5 text-[13px] font-medium ${
            actionBanner.tone === 'error'
              ? 'bg-[var(--life-error-tint)] text-[var(--life-error)]'
              : 'bg-[#C9F0C4] text-[#141518]'
          }`}
        >
          <span>{actionBanner.text}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            aria-label="Закрити повідомлення"
            className="text-xs opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      ) : null}

      {/* VIEW 1: ACTIVE DEBTS & PATH TO FREEDOM */}
      {view === 'active' && (
        <div className="space-y-6">
          {/* Top 7/5 Asymmetric Bento: Deep Violet Freedom Slab + Lavender Motivator & Pair */}
          <section className="grid gap-4 lg:grid-cols-12">
            <article
              className={`${ui.dreamCard} lg:col-span-7`}
              style={{
                background: 'linear-gradient(148deg, #161420 0%, #2B214B 55%, #42317A 100%)',
              }}
            >
              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[13px] font-medium text-white/75">
                  <Landmark className="h-4 w-4 text-white/80" aria-hidden="true" />
                  <span>Шлях до свободи · я винен</span>
                </div>
                {bestStrategy.feasible && bestStrategy.months !== null && (
                  <span className="rounded-full bg-white/[0.14] px-3 py-1 text-[12px] font-semibold text-white tabular-nums">
                    ~{bestStrategy.months} міс. до нуля
                  </span>
                )}
              </div>

              <div className="relative z-10 my-4">
                <MoneyDisplay minor={totalOweRemaining} size="hero" className="text-white" />
                {totalOwePrincipal > 0 && (
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center justify-between gap-3 text-[12.5px] text-white/75 tabular-nums">
                      <span>Погашено {formatMinor(totalOwePaid)} із {formatMinor(totalOwePrincipal)}</span>
                      <strong className="text-white">{overallPaidPct}%</strong>
                    </div>
                    <DotRail percent={overallPaidPct} onDark />
                  </div>
                )}
              </div>

              {/* Next due payment embedded cleanly inside hero */}
              <div className="relative z-10 pt-1">
                {nextDebt ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] bg-white/[0.11] p-3.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[12px] text-white/70">
                        <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {!nextDeadline
                            ? 'Уточни дату платежу'
                            : nextDeadline.date < today
                              ? `Прострочено · ${displayDate(nextDeadline.date)}`
                              : `Найближчий платіж · ${displayDate(nextDeadline.date)}`}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[14.5px] font-semibold text-white">
                        {nextDebt.counterparty}
                        {nextDebt.minimum_payment_minor
                          ? ` · мін. ${formatMinor(nextDebt.minimum_payment_minor)}`
                          : ''}
                      </div>
                      {nextDeadline?.coveredDate && (
                        <div className="mt-0.5 text-[12px] text-[#86EFAC]">
                          Мінімум за сьогодні вже покрито
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawer({ type: 'pay', debtId: nextDebt.id })}
                      className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-semibold text-[#141518] hover:bg-white/90"
                    >
                      Погасити
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <p className="text-[13.5px] text-white/80">
                    Відкритих боргів «Я винен» немає — чиста свобода!
                  </p>
                )}
              </div>
            </article>

            {/* Right Column (5/12): Lavender Motivator Plaque + Owed-to-me / Net Balance */}
            <div className="flex flex-col gap-3.5 lg:col-span-5">
              <article
                className={`${ui.entityTile} flex flex-1 flex-col justify-between gap-4`}
                style={{ '--tile-bg': '#DFD4FF' } as React.CSSProperties}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/65 px-2.5 py-0.5 text-[12px] font-medium text-[#141518]">
                    <Sparkles className="h-3.5 w-3.5 text-[#5B3CC4]" aria-hidden="true" />
                    Мотиватор свободи
                  </span>
                  <button
                    type="button"
                    onClick={() => setView('strategy')}
                    className="text-[12.5px] font-semibold text-[#392D5C] hover:text-[#141518]"
                  >
                    Симулятор →
                  </button>
                </div>

                {motivatorPresets.some((p) => p.feasible && (p.monthsSaved > 0 || p.interestSavedMinor > 0)) ? (
                  <div className="space-y-2">
                    <p className="text-[13px] font-medium text-[#392D5C]">
                      Щомісячне прискорення (Лавина · мінімум переплати):
                    </p>
                    <div className="space-y-1.5">
                      {motivatorPresets.map((preset) => (
                        <button
                          key={preset.extraMinor}
                          type="button"
                          onClick={() => {
                            setSimExtraMinor(preset.extraMinor);
                            setView('strategy');
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-[12px] bg-white/65 px-3 py-2 text-left text-[12.5px] text-[#141518] transition-colors hover:bg-white/90 tabular-nums"
                        >
                          <strong className="whitespace-nowrap">+{formatMinor(preset.extraMinor)}/міс</strong>
                          <span className="text-right font-medium text-[#392D5C]">
                            {preset.feasible
                              ? `−${preset.monthsSaved} міс. (~${preset.daysSavedApprox} дн.) · −${formatMinor(preset.interestSavedMinor)}`
                              : 'Потрібно більше'}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-[13px] text-[#392D5C]">
                    Вкажи ставку та мінімальний платіж у договорах — і тут з’явиться точний розрахунок зекономлених днів і відсотків.
                  </p>
                )}
              </article>

              <div className="grid grid-cols-2 gap-3">
                <article
                  className={`${ui.entityTile} flex flex-col justify-between gap-2`}
                  style={{ '--tile-bg': '#C9F0C4' } as React.CSSProperties}
                >
                  <span className="text-[12px] font-medium text-[#2B4A2D]">Мені винні</span>
                  <MoneyDisplay minor={totalOwedToMe} size="card" className="text-[#141518]" />
                </article>
                <article className={`${ui.studioTile} flex flex-col justify-between gap-2`}>
                  <span className="text-[12px] font-medium text-[var(--life-text-muted)]">Сальдо</span>
                  <MoneyDisplay
                    minor={totalOwedToMe - totalOweRemaining}
                    size="card"
                    className={totalOwedToMe - totalOweRemaining >= 0 ? 'text-[#007650]' : 'text-[#141518]'}
                  />
                </article>
              </div>
            </div>
          </section>

          {/* Open Debts Studio Cards */}
          {openDebts.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
              title="Відкритих боргів немає"
              description="Додай позику або кредит, якщо хочеш відстежувати графік погашення і відсотки."
              action={
                <button
                  type="button"
                  onClick={() => setDrawer({ type: 'create' })}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#141518] px-4 text-sm font-medium text-[#FCFCFA]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Додати позику
                </button>
              }
            />
          ) : (
            <section className="grid gap-4 md:grid-cols-2">
              {openDebts.map((d) => {
                const payments = paymentsByDebt[d.id] ?? [];
                const progress = d.principal_minor > 0 ? Math.round((d.paid_minor / d.principal_minor) * 100) : 0;
                const schedule = schedulesByDebt[d.id];
                const isOwe = d.direction === 'owe';

                return (
                  <article key={d.id} id={`debt-${d.id}`} className={`${ui.studioTile} flex flex-col justify-between gap-4`}>
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="truncate text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
                              {d.counterparty}
                            </h2>
                            <span
                              className="rounded-full px-2.5 py-0.5 text-[11.5px] font-medium text-[#141518]"
                              style={{ backgroundColor: isOwe ? '#DFD4FF' : '#C9F0C4' }}
                            >
                              {isOwe ? 'Я винен' : 'Мені винні'}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[12.5px] text-[var(--life-text-muted)] tabular-nums">
                            {d.interest_rate_bps ? `${(d.interest_rate_bps / 100).toFixed(2)}% річних` : 'Без відсотків'}
                            {d.minimum_payment_minor ? ` · мін. ${formatMinor(d.minimum_payment_minor)}/міс` : ''}
                            {d.deadline ? ` · платіж ${displayDate(d.deadline.date)}` : ''}
                          </p>
                        </div>

                        {payments.length === 0 && (
                          confirmDeleteDebtId === d.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => {
                                  startDebtAction(async () => {
                                    const fd = new FormData();
                                    fd.set('id', d.id);
                                    const res = await deleteDebtAction(fd);
                                    setConfirmDeleteDebtId(null);
                                    if (!res.ok) {
                                      setActionBanner({ tone: 'error', text: res.error ?? 'Не вдалося видалити борг' });
                                    } else {
                                      setActionBanner({ tone: 'ok', text: res.message ?? 'Борг видалено' });
                                    }
                                  });
                                }}
                                className="min-h-8 rounded-full bg-[var(--life-error)] px-2.5 text-[11.5px] font-semibold text-white"
                              >
                                Видалити
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDebtId(null)}
                                className="min-h-8 rounded-full bg-[var(--life-surface-subtle)] px-2.5 text-[11.5px] font-medium text-[#141518]"
                              >
                                Ні
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDebtId(d.id)}
                              aria-label={`Видалити борг ${d.counterparty}`}
                              className="grid h-9 w-9 place-items-center rounded-full text-[var(--life-text-subtle)] hover:bg-[var(--life-error-tint)] hover:text-[var(--life-error)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )
                        )}
                      </div>

                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <MoneyDisplay minor={d.remaining_minor} size="card" className="text-[#141518]" />
                        <span className="text-[12.5px] text-[var(--life-text-muted)] tabular-nums">
                          із {formatMinor(d.principal_minor)} · {progress}%
                        </span>
                      </div>

                      <DotRail percent={progress} />

                      {typeof d.interest_today === 'number' && d.interest_today > 0 && (
                        <p className="text-[12px] text-[var(--life-text-muted)] tabular-nums">
                          Нараховані відсотки сьогодні ({d.interest_days ?? 0} дн.):{' '}
                          <strong className="text-[#141518]">{formatMinor(d.interest_today)}</strong>
                        </p>
                      )}
                      {schedule && schedule.ok && (
                        <p className="text-[12px] text-[var(--life-text-muted)] tabular-nums">
                          За графіком залишилось <strong className="text-[#141518]">{schedule.months} міс.</strong> ·
                          очікувані відсотки {formatMinor(schedule.total_interest_minor)}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-[var(--life-separator)]/70 pt-3">
                      <button
                        type="button"
                        onClick={() => setDrawer({ type: 'pay', debtId: d.id })}
                        className="min-h-9 rounded-full bg-[#DFD4FF] px-4 text-[13px] font-semibold text-[#141518] transition-colors hover:bg-[#CDBDFF]"
                      >
                        {isOwe ? 'Погасити' : 'Отримати'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDrawer({ type: 'details', debtId: d.id })}
                        className="min-h-9 rounded-full bg-[var(--life-surface-subtle)] px-3.5 text-[13px] font-medium text-[#141518] hover:bg-[var(--life-surface-muted)]"
                      >
                        Графік і платежі ({payments.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setDrawer({ type: 'terms', debtId: d.id })}
                        aria-label={`Змінити умови ${d.counterparty}`}
                        className="ml-auto grid h-9 w-9 place-items-center rounded-full bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]"
                      >
                        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </div>
      )}

      {/* VIEW 2: STRATEGY COMPARISON & LIVE CLIENT FREEDOM MOTIVATOR */}
      {view === 'strategy' && (
        <div className="space-y-6">
          <section className={`${ui.studioTile} space-y-4`}>
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
                  Симулятор прискореного погашення
                </h2>
                <p className="mt-0.5 text-[13px] text-[var(--life-text-muted)] tabular-nums">
                  Щомісячний бюджет зараз:{' '}
                  <strong className="text-[#141518]">{formatMinor(simStrategies.avalanche.budget_minor)}</strong> ·
                  відсотки за 1-й місяць:{' '}
                  <strong className="text-[#141518]">{formatMinor(simStrategies.avalanche.first_interest_minor)}</strong>
                </p>
              </div>
              <div className="text-left md:text-right">
                <div className="text-[11.5px] font-medium text-[var(--life-text-muted)]">
                  Додатково щомісяця
                </div>
                <div className="text-[1.375rem] font-bold tracking-[-0.03em] text-[#5B3CC4] tabular-nums">
                  +{formatMinor(simExtraMinor)}/міс
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <input
                type="range"
                aria-label="Додаткова сума щомісяця, грн"
                min={0}
                max={20000}
                step={500}
                value={Math.min(20000, Math.round(simExtraMinor / 100))}
                onChange={(e) => setSimExtraMinor(Number(e.target.value) * 100)}
                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[var(--life-surface-muted)] accent-[#141518]"
              />
              <div className="flex justify-between text-[11px] text-[var(--life-text-subtle)] tabular-nums">
                <span>0 ₴</span>
                <span>5 000 ₴</span>
                <span>10 000 ₴</span>
                <span>15 000 ₴</span>
                <span>20 000 ₴</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[0, 1000, 3000, 5000, 10000].map((val) => {
                const isCurrent = simExtraMinor === val * 100;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setSimExtraMinor(val * 100)}
                    className={`inline-flex min-h-8 items-center rounded-full px-3 text-[12.5px] font-medium tabular-nums transition-colors ${
                      isCurrent
                        ? 'bg-[#141518] text-[#FCFCFA]'
                        : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
                    }`}
                  >
                    {val === 0 ? 'Базовий план' : `+${val.toLocaleString('uk-UA')} ₴/міс`}
                  </button>
                );
              })}
            </div>

            {invalidExtra && (
              <p role="alert" className="text-[13px] text-[var(--life-error)]">
                Введи невід’ємну суму до копійок. Показано базовий план.
              </p>
            )}
          </section>

          {activeSavings && simExtraMinor > 0 && (
            <section
              className={ui.entityTile}
              style={{ '--tile-bg': '#C9F0C4' } as React.CSSProperties}
            >
              <div className="space-y-3">
                <div>
                  <span className="inline-flex rounded-full bg-white/65 px-3 py-0.5 text-[12px] font-medium text-[#141518]">
                    Ефект прискорення · +{formatMinor(simExtraMinor)}/міс
                  </span>
                  <h3 className="mt-2 text-[1.375rem] font-bold tracking-[-0.03em] text-[#141518] tabular-nums">
                    −{activeSavings.months_saved ?? 0} міс. (~{activeSavings.days_saved_approx ?? 0} днів) до свободи · економія{' '}
                    {formatMinor(activeSavings.interest_saved_minor ?? 0)}
                  </h3>
                </div>
                {simStrategies.baseAv.feasible &&
                simStrategies.avalanche.feasible &&
                simStrategies.baseAv.months &&
                simStrategies.avalanche.months ? (
                  <svg
                    viewBox="0 0 420 56"
                    className="h-14 w-full max-w-[460px]"
                    role="img"
                    aria-label="Порівняння строку погашення до і після прискорення"
                  >
                    <text x="0" y="13" fontSize="11" fill="#2B4A2D" fontWeight="600">
                      Базовий · {simStrategies.baseAv.months} міс.
                    </text>
                    <rect x="0" y="18" width="420" height="8" rx="4" fill="rgba(20,21,24,0.14)" />
                    <text x="0" y="42" fontSize="11" fill="#141518" fontWeight="700">
                      Із прискоренням · {simStrategies.avalanche.months} міс.
                    </text>
                    <rect
                      x="0"
                      y="47"
                      width={Math.max(
                        24,
                        Math.round(
                          (simStrategies.avalanche.months / Math.max(1, simStrategies.baseAv.months)) * 420,
                        ),
                      )}
                      height="8"
                      rx="4"
                      fill="#141518"
                    />
                  </svg>
                ) : null}
              </div>
            </section>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <StrategyPanel
              title="Лавина · Найвища ставка першою"
              subtitle="Мінімальна переплата на відсотках"
              data={simStrategies.avalanche}
              accentBg="#DFD4FF"
            />
            <StrategyPanel
              title="Снігова куля · Найменший борг першим"
              subtitle="Швидкі перемоги — перший договір закривається раніше"
              data={simStrategies.snowball}
              accentBg="#C8DFFE"
            />
          </div>
        </div>
      )}

      {/* VIEW 3: CLOSED DEBTS */}
      {view === 'closed' && (
        <div className="space-y-4">
          {closedDebts.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
              title="Закритих боргів ще немає"
              description="Коли повністю погасиш перший борг — він залишиться тут як доказ твого прогресу."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {closedDebts.map((d) => (
                <article
                  key={d.id}
                  className={ui.entityTile}
                  style={{ '--tile-bg': '#C9F0C4' } as React.CSSProperties}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-[17px] font-semibold text-[#141518]">{d.counterparty}</h3>
                      <p className="mt-0.5 text-[13px] text-[#2B4A2D] tabular-nums">
                        Повністю закрито · {formatMinor(d.principal_minor)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawer({ type: 'details', debtId: d.id })}
                      className="rounded-full bg-white/65 px-3 py-1 text-[12px] font-semibold text-[#141518]"
                    >
                      Історія
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* DRAWERSHEET: Create / Pay / Terms / Details+Payoff Chart */}
      <DrawerSheet
        open={Boolean(drawer)}
        onClose={() => setDrawer(null)}
        title={
          drawer?.type === 'create'
            ? 'Нова позика'
            : drawer?.type === 'pay' && activeDrawerDebt
              ? `${activeDrawerDebt.direction === 'owe' ? 'Погасити' : 'Отримати'} · ${activeDrawerDebt.counterparty}`
              : drawer?.type === 'terms' && activeDrawerDebt
                ? `Умови · ${activeDrawerDebt.counterparty}`
                : drawer?.type === 'details' && activeDrawerDebt
                  ? `Графік та історія · ${activeDrawerDebt.counterparty}`
                  : ''
        }
        subtitle={
          activeDrawerDebt
            ? `Залишок тіла: ${formatMinor(activeDrawerDebt.remaining_minor)}`
            : undefined
        }
      >
        {drawer?.type === 'create' && (
          <form action={createAction} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
                <span>Напрям</span>
                <select name="direction" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518]">
                  <option value="owe">Я винен</option>
                  <option value="owed_to_me">Мені винні</option>
                </select>
              </label>
              <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
                <span>Початкова сума, ₴</span>
                <input name="principal" required inputMode="decimal" placeholder="25000" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[15px] font-semibold text-[#141518] tabular-nums" />
              </label>
            </div>
            <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <span>Кому / хто винен</span>
              <input name="counterparty" required placeholder="Напр. Монобанк Кредитка" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]" />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
                <span>Річна ставка, %</span>
                <input name="interest_rate_pct" inputMode="decimal" placeholder="0" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518] tabular-nums" />
              </label>
              <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
                <span>Мін. платіж, ₴/міс</span>
                <input name="minimum_payment" inputMode="decimal" placeholder="Необов’язково" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518] tabular-nums" />
              </label>
              <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
                <span>День платежу (1–31)</span>
                <input name="payment_day" type="number" min={1} max={31} placeholder="25" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518]" />
              </label>
              <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
                <span>Дата початку</span>
                <input name="start_date" type="date" required defaultValue={today} className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518]" />
              </label>
            </div>
            <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <span>Строк погашення (необов.)</span>
              <input name="due_date" type="date" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518]" />
            </label>
            {createState.error && (
              <p role="alert" className="rounded-[12px] bg-[var(--life-error-tint)] px-3 py-2 text-[13px] text-[var(--life-error)]">
                {createState.error}
              </p>
            )}
            <button
              type="submit"
              disabled={createPending}
              className="min-h-11 w-full rounded-full bg-[#141518] text-sm font-medium text-[#FCFCFA]"
            >
              {createPending ? 'Додаю…' : 'Додати позику'}
            </button>
          </form>
        )}

        {drawer?.type === 'pay' && activeDrawerDebt && (
          <SettlementForm
            key={activeDrawerDebt.id}
            d={activeDrawerDebt}
            accounts={accounts}
            payments={paymentsByDebt[activeDrawerDebt.id] ?? []}
            today={today}
            onSuccess={() => setDrawer(null)}
          />
        )}

        {drawer?.type === 'terms' && activeDrawerDebt && (
          <TermsEditForm key={activeDrawerDebt.updated_at} d={activeDrawerDebt} onSuccess={() => setDrawer(null)} />
        )}

        {drawer?.type === 'details' && activeDrawerDebt && (() => {
          const d = activeDrawerDebt;
          const payments = paymentsByDebt[d.id] ?? [];
          const schedule = schedulesByDebt[d.id];
          const debtTerms = terms?.filter((row) => row.debt_id === d.id) ?? [];

          return (
            <div className="space-y-6">
              {schedule && schedule.ok && (
                <section className="space-y-3">
                  <h3 className="text-[14px] font-semibold text-[#141518]">
                    Прогнозна крива погашення ({schedule.months} міс.)
                  </h3>
                  <DebtPayoffChart rows={schedule.rows} initialMinor={d.remaining_minor} />
                  <div className="max-h-52 divide-y divide-[var(--life-separator)]/70 overflow-y-auto rounded-[16px] bg-[var(--life-surface-subtle)] px-3.5 py-1 text-[12.5px] tabular-nums">
                    {schedule.rows.slice(0, 12).map((row) => (
                      <div key={row.date} className="flex items-center justify-between gap-2 py-2">
                        <span className="text-[var(--life-text-muted)]">{displayDate(row.date)}</span>
                        <span className="font-semibold text-[#141518]">{formatMinor(row.payment_minor)}</span>
                        <span className="text-[var(--life-text-subtle)]">зал. {formatMinor(row.remaining_minor)}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {schedule && !schedule.ok && (
                <p className="rounded-[14px] bg-[var(--life-warning-tint)] p-3 text-[13px] text-[var(--life-warning)]">
                  {schedule.message}
                </p>
              )}

              <section className="space-y-2">
                <h3 className="text-[14px] font-semibold text-[#141518]">
                  Історія платежів ({payments.length})
                </h3>
                {payments.length === 0 ? (
                  <p className="text-[13px] text-[var(--life-text-muted)]">Платежів поки немає.</p>
                ) : (
                  <div className="divide-y divide-[var(--life-separator)]/70">
                    {payments.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                        <div className="min-w-0">
                          <div className="font-medium text-[#141518]">{displayDate(p.paid_on)}</div>
                          <div className="text-[12px] text-[var(--life-text-muted)] tabular-nums">
                            {p.interest_minor != null
                              ? `Тіло ${formatMinor(p.principal_minor ?? 0)} · % ${formatMinor(p.interest_minor)}${p.fee_minor ? ` · Ком. ${formatMinor(p.fee_minor)}` : ''}`
                              : 'Історичний платіж'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 tabular-nums">
                          <strong className="text-[#141518] whitespace-nowrap">{formatMinor(p.amount_minor)}</strong>
                          {p.id === payments[0].id && (
                            confirmCancelPayId === p.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => {
                                    startDebtAction(async () => {
                                      const fd = new FormData();
                                      fd.set('id', p.id);
                                      const res = await deleteDebtPaymentAction(fd);
                                      setConfirmCancelPayId(null);
                                      if (!res.ok) {
                                        setActionBanner({ tone: 'error', text: res.error ?? 'Не вдалося скасувати платіж' });
                                      } else {
                                        emitLifeToast({ message: 'Платіж скасовано · баланс рахунку відновлено', tone: 'ok' });
                                      }
                                    });
                                  }}
                                  className="min-h-8 rounded-full bg-[var(--life-error)] px-2.5 text-[11.5px] font-semibold text-white"
                                >
                                  Скасувати
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelPayId(null)}
                                  className="min-h-8 rounded-full bg-[var(--life-surface-subtle)] px-2.5 text-[11.5px] font-medium text-[#141518]"
                                >
                                  Ні
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => setConfirmCancelPayId(p.id)}
                                className="min-h-8 rounded-full px-2 text-[12px] font-medium text-[#B62539] hover:bg-[var(--life-error-tint)] disabled:opacity-50"
                              >
                                Скасувати
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {debtTerms.length > 0 && (
                <section className="space-y-2 border-t border-[var(--life-separator)]/70 pt-4">
                  <h3 className="text-[14px] font-semibold text-[#141518]">Історія змін умов</h3>
                  <div className="divide-y divide-[var(--life-separator)]/70 text-[12.5px]">
                    {debtTerms.map((row, idx) => (
                      <div key={row.revision} className="py-2">
                        <div className="font-medium text-[#141518]">
                          {idx === 0 ? 'Поточні умови' : `Ревізія №${row.revision}`} ·{' '}
                          {formattedDateTime.format(new Date(row.recorded_at))}
                        </div>
                        <div className="text-[var(--life-text-muted)]">
                          {row.interest_rate_bps == null ? 'Без %' : `${row.interest_rate_bps / 100}%`} ·{' '}
                          {row.minimum_payment_minor == null ? 'Мін. не задано' : `Мін. ${formatMinor(row.minimum_payment_minor)}`}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          );
        })()}
      </DrawerSheet>
    </div>
  );
}

function StrategyPanel({
  title,
  subtitle,
  data,
  accentBg,
}: {
  title: string;
  subtitle: string;
  data: DebtStrategyResult;
  accentBg: string;
}) {
  return (
    <article className={ui.studioTile}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <span
            className="inline-flex rounded-full px-2.5 py-0.5 text-[11.5px] font-medium text-[#141518]"
            style={{ backgroundColor: accentBg }}
          >
            {subtitle}
          </span>
          <h3 className="mt-2 text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
            {title}
          </h3>
        </div>
      </div>

      {data.debts.length === 0 ? (
        <p className="mt-3 text-[13px] text-[var(--life-text-muted)]">
          Немає відкритих боргів «Я винен».
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {data.feasible && data.total_interest_minor !== null ? (
            <div className="rounded-[16px] bg-[var(--life-surface-subtle)] p-3.5 tabular-nums">
              <div className="text-[1.25rem] font-bold tracking-[-0.025em] text-[#141518]">
                {data.months} міс. до нуля
              </div>
              <div className="mt-0.5 text-[13px] text-[var(--life-text-muted)]">
                Переплата відсотками: <strong className="text-[#141518]">{formatMinor(data.total_interest_minor)}</strong>
              </div>
            </div>
          ) : (
            <p className="rounded-[14px] bg-[var(--life-warning-tint)] p-3 text-[13px] text-[var(--life-warning)]">
              {data.reason === 'shortfall'
                ? `Бракує ${formatMinor(data.shortfall_minor)} на відсотки з урахуванням мінімальних платежів.`
                : data.reason === 'no_progress'
                  ? 'Тіло боргу не зменшується — збільш щомісячний бюджет.'
                  : 'Строк довший за горизонт прогнозу — додай прискорення.'}
            </p>
          )}

          <ol className="divide-y divide-[var(--life-separator)]/70 text-[13.5px]">
            {data.debts.map((d, idx) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="truncate font-medium text-[#141518]">
                  {idx + 1}. {d.counterparty}
                </span>
                <span className="shrink-0 text-[12.5px] text-[var(--life-text-muted)] tabular-nums whitespace-nowrap">
                  {formatMinor(d.remaining_minor)}
                  {d.payoff_month ? ` · міс. ${d.payoff_month}` : ''}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </article>
  );
}
