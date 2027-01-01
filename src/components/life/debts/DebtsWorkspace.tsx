'use client';

import { useActionState, useMemo, useRef, useState } from 'react';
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
import { SegmentedControl } from '@/components/life/ui/SegmentedControl';
import ui from '@/components/life/ui/ui.module.css';
import { DebtPayoffChart, MoneyDisplay } from '@/components/life/finance/FinanceCharts';
import { generateClientUuid } from '../tasks/types';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import { interestQuote, splitPayment } from '@/lib/life/domain/settlement';
import { formatMinor, parseMoneyToMinor } from '@/lib/life/domain/money';
import type { DebtMotivatorPreset } from '@/lib/life/domain/finance-view';
import type {
  DebtScheduleResult,
  DebtStrategyResult,
  DebtTermsRevision,
  DebtWithBalance,
  LifeDebtPaymentRow,
} from '@/lib/life/domain/debts';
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
  | { type: 'pay'; debt: DebtWithBalance }
  | { type: 'terms'; debt: DebtWithBalance }
  | { type: 'details'; debt: DebtWithBalance };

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

/* Explicit-confirmation settlement form using life_settle_v1 (ACT/365 + idempotent draftId) */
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
              setAmount(((d.remaining_minor + (quote?.interest ?? 0)) / 100).toFixed(2).replace('.', ','))
            }
            className="min-h-8 rounded-full bg-[#DFD4FF] px-3 text-[12px] font-semibold text-[#141518]"
          >
            Закрити повністю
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

        <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
          <span>Комісія в сумі, ₴</span>
          <input
            inputMode="decimal"
            name="fee"
            value={fee}
            placeholder="0,00"
            onChange={(e) => setFee(e.target.value)}
            className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518] tabular-nums"
          />
        </label>

        <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
          <span>Відсотки за випискою, ₴</span>
          <input
            inputMode="decimal"
            name="interest"
            placeholder="Авто ACT/365"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518] tabular-nums"
          />
        </label>
      </div>

      {quote && (
        <p className="text-[12.5px] text-[var(--life-text-muted)]">
          Оцінка ACT/365 за {quote.days} дн. —{' '}
          <strong className="text-[#141518] tabular-nums">{formatMinor(quote.interest)}</strong>.
        </p>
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

      <button
        type="submit"
        disabled={pending || !split || !acc}
        className="min-h-12 w-full rounded-full bg-[#141518] px-5 text-[14.5px] font-semibold text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-45"
      >
        {pending
          ? 'Проводжу платіж…'
          : `${out ? 'Підтвердити погашення' : 'Підтвердити повернення'}${total ? ` · ${formatMinor(total)}` : ''}`}
      </button>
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
  avalanche,
  motivatorPresets = [],
}: Props) {
  const [view, setView] = useState<DebtsView>(
    invalidExtra || snowball.extra_minor > 0 ? 'strategy' : 'active',
  );
  const [drawer, setDrawer] = useState<DrawerState>(null);

  const [createState, createAction, createPending] = useActionState(
    async (prev: DebtActionState, fd: FormData) => {
      const res = await createDebtAction(prev, fd);
      if (res.ok) setDrawer(null);
      return res;
    },
    INITIAL,
  );

  const openDebts = useMemo(() => debts.filter((d) => d.status === 'open'), [debts]);
  const closedDebts = useMemo(() => debts.filter((d) => d.status === 'closed'), [debts]);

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
  const bestStrategy = avalanche.feasible ? avalanche : snowball;
  const activeSavings = avalanche.savings ?? snowball.savings;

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
            className="hidden min-h-[42px] items-center gap-1.5 rounded-full bg-[#141518] px-5 text-sm font-medium text-[#FCFCFA] shadow-[0_6px_16px_-8px_rgba(20,21,24,0.45)] hover:bg-[#23252a] sm:inline-flex"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Позика
          </button>
        </div>
      </header>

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
                      onClick={() => setDrawer({ type: 'pay', debt: nextDebt })}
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
                      Щомісячне прискорення (Avalanche):
                    </p>
                    <div className="space-y-1.5">
                      {motivatorPresets.map((preset) => (
                        <Link
                          key={preset.extraMinor}
                          href={`/life/debts?extra=${preset.extraMinor / 100}`}
                          className="flex items-center justify-between gap-2 rounded-[12px] bg-white/65 px-3 py-2 text-[12.5px] text-[#141518] transition-colors hover:bg-white/90 tabular-nums"
                        >
                          <strong className="whitespace-nowrap">+{formatMinor(preset.extraMinor)}/міс</strong>
                          <span className="text-right font-medium text-[#392D5C]">
                            {preset.feasible
                              ? `−${preset.monthsSaved} міс. (~${preset.daysSavedApprox} дн.) · −${formatMinor(preset.interestSavedMinor)}`
                              : 'Потрібно більше'}
                          </span>
                        </Link>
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
                          <form action={deleteDebtAction}>
                            <input type="hidden" name="id" value={d.id} />
                            <button
                              type="submit"
                              aria-label={`Видалити борг ${d.counterparty}`}
                              className="grid h-8 w-8 place-items-center rounded-full text-[var(--life-text-subtle)] hover:bg-[var(--life-error-tint)] hover:text-[var(--life-error)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </form>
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
                        onClick={() => setDrawer({ type: 'pay', debt: d })}
                        className="min-h-9 rounded-full bg-[#DFD4FF] px-4 text-[13px] font-semibold text-[#141518] transition-colors hover:bg-[#CDBDFF]"
                      >
                        {isOwe ? 'Погасити' : 'Отримати'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDrawer({ type: 'details', debt: d })}
                        className="min-h-9 rounded-full bg-[var(--life-surface-subtle)] px-3.5 text-[13px] font-medium text-[#141518] hover:bg-[var(--life-surface-muted)]"
                      >
                        Графік і платежі ({payments.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setDrawer({ type: 'terms', debt: d })}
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

      {/* VIEW 2: STRATEGY COMPARISON & FREEDOM MOTIVATOR */}
      {view === 'strategy' && (
        <div className="space-y-6">
          <section className={ui.studioTile}>
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
                  Симулятор прискореного погашення
                </h2>
                <p className="mt-0.5 text-[13px] text-[var(--life-text-muted)] tabular-nums">
                  Щомісячний бюджет зараз: <strong className="text-[#141518]">{formatMinor(snowball.budget_minor)}</strong> ·
                  відсотки за 1-й місяць: <strong className="text-[#141518]">{formatMinor(snowball.first_interest_minor)}</strong>
                </p>
              </div>

              <form className="flex flex-wrap items-center gap-2">
                <input
                  name="extra"
                  aria-label="Додатково щомісяця, ₴"
                  inputMode="decimal"
                  defaultValue={snowball.extra_minor > 0 ? snowball.extra_minor / 100 : ''}
                  placeholder="Додатково, ₴/міс"
                  className="min-h-10 w-44 rounded-full bg-[var(--life-surface-subtle)] px-4 text-[14px] font-semibold text-[#141518] tabular-nums"
                />
                <button
                  type="submit"
                  className="min-h-10 rounded-full bg-[#141518] px-5 text-[13.5px] font-medium text-[#FCFCFA]"
                >
                  Перерахувати
                </button>
              </form>
            </div>

            <div className="mt-3.5 flex flex-wrap gap-1.5">
              {[0, 1000, 3000, 5000, 10000].map((val) => {
                const isCurrent = snowball.extra_minor === val * 100;
                return (
                  <Link
                    key={val}
                    href={val === 0 ? '/life/debts' : `/life/debts?extra=${val}`}
                    className={`inline-flex min-h-8 items-center rounded-full px-3 text-[12.5px] font-medium tabular-nums transition-colors ${
                      isCurrent
                        ? 'bg-[#141518] text-[#FCFCFA]'
                        : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
                    }`}
                  >
                    {val === 0 ? 'Базовий план' : `+${val.toLocaleString('uk-UA')} ₴/міс`}
                  </Link>
                );
              })}
            </div>

            {invalidExtra && (
              <p role="alert" className="mt-3 text-[13px] text-[var(--life-error)]">
                Введи невід’ємну суму до копійок. Показано базовий план.
              </p>
            )}
          </section>

          {activeSavings && snowball.extra_minor > 0 && (
            <section
              className={ui.entityTile}
              style={{ '--tile-bg': '#C9F0C4' } as React.CSSProperties}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="inline-flex rounded-full bg-white/65 px-3 py-0.5 text-[12px] font-medium text-[#141518]">
                    Ефект прискорення · +{formatMinor(snowball.extra_minor)}/міс
                  </span>
                  <h3 className="mt-2 text-[1.375rem] font-bold tracking-[-0.03em] text-[#141518] tabular-nums">
                    −{activeSavings.months_saved ?? 0} міс. (~{activeSavings.days_saved_approx ?? 0} днів) до свободи · економія{' '}
                    {formatMinor(activeSavings.interest_saved_minor ?? 0)}
                  </h3>
                </div>
              </div>
            </section>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <StrategyPanel
              title="Avalanche · Найвища ставка першою"
              subtitle="Мінімальна переплата на відсотках"
              data={avalanche}
              accentBg="#DFD4FF"
            />
            <StrategyPanel
              title="Snowball · Найменший борг першим"
              subtitle="Найшвидше закриття першого договору"
              data={snowball}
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
                      onClick={() => setDrawer({ type: 'details', debt: d })}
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
            : drawer?.type === 'pay'
              ? `${drawer.debt.direction === 'owe' ? 'Погасити' : 'Отримати'} · ${drawer.debt.counterparty}`
              : drawer?.type === 'terms'
                ? `Умови · ${drawer.debt.counterparty}`
                : drawer?.type === 'details'
                  ? `Графік та історія · ${drawer.debt.counterparty}`
                  : ''
        }
        subtitle={
          drawer && drawer.type !== 'create'
            ? `Залишок тіла: ${formatMinor(drawer.debt.remaining_minor)}`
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

        {drawer?.type === 'pay' && (
          <SettlementForm
            key={drawer.debt.id}
            d={drawer.debt}
            accounts={accounts}
            payments={paymentsByDebt[drawer.debt.id] ?? []}
            today={today}
            onSuccess={() => setDrawer(null)}
          />
        )}

        {drawer?.type === 'terms' && (
          <TermsEditForm key={drawer.debt.updated_at} d={drawer.debt} onSuccess={() => setDrawer(null)} />
        )}

        {drawer?.type === 'details' && (() => {
          const d = drawer.debt;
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
                            <form
                              action={deleteDebtPaymentAction}
                              onSubmit={(e) => {
                                if (!window.confirm('Скасувати останній платіж і пов’язаний рух на рахунку?')) {
                                  e.preventDefault();
                                }
                              }}
                            >
                              <input type="hidden" name="id" value={p.id} />
                              <button type="submit" className="text-[12px] font-medium text-[#B62539] hover:underline">
                                Скасувати
                              </button>
                            </form>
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
