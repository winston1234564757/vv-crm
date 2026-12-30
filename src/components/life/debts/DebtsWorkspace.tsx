'use client';

import { useActionState, useRef, useState } from 'react';
import rhythm from '@/components/life/rhythm.module.css';
import {
  termsAction,
  createDebtAction,
  createDebtPaymentAction,
  deleteDebtAction,
  deleteDebtPaymentAction,
  type DebtActionState,
} from '@/app/life/(app)/debts/actions';
import { generateClientUuid } from '../tasks/types';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import { interestQuote, splitPayment } from '@/lib/life/domain/settlement';
import { formatMinor, parseMoneyToMinor } from '@/lib/life/domain/money';
import type {
  DebtScheduleResult,
  DebtTermsRevision,
  DebtStrategyResult,
  DebtWithBalance,
  LifeDebtPaymentRow,
} from '@/lib/life/domain/debts';
import type { LifeAccountRow } from '@/lib/life/domain/finance';

type Props = {
  invalidExtra?:boolean;
  today: string;
  timezone: string;
  terms: DebtTermsRevision[] | null;
  debts: DebtWithBalance[];
  accounts: Array<LifeAccountRow & { balance_minor: number }>;
  paymentsByDebt: Record<string, LifeDebtPaymentRow[]>;
  schedulesByDebt: Record<string, DebtScheduleResult>;
  snowball: DebtStrategyResult;
  avalanche: DebtStrategyResult;
};

const INITIAL: DebtActionState = {};

function PaymentForm({d, accounts, payments, today}:{
  d:DebtWithBalance; accounts:Props['accounts'];payments:LifeDebtPaymentRow[];today:string;
}) {
  const [amount,setAmount]=useState('');
  const [fee,setFee]=useState('');
  const [manual,setManual]=useState('');
  const [account,setAccount]=useState(accounts[0]?.id ?? '');
  const [date,setDate]=useState(today);
  const draftId = useRef('');
  const draftIdInput = useRef<HTMLInputElement | null>(null);
  const [result,submit,pending] = useActionState(async (previous: DebtActionState, fields: FormData) => {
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
      }
      return response;
    } catch {
      return { error: 'Не вдалося підтвердити платіж. Повтори спробу з цією ж чернеткою.' };
    }
  }, INITIAL);
  const start=payments[0]?.paid_on && payments[0].paid_on>d.start_date ? payments[0].paid_on : d.start_date;
  if (!accounts.length) return <a href="/life/finance" className="mt-4 block text-sm font-semibold text-blue-700">Додай рахунок для платежів →</a>;
  if (today<start) return <p className="mt-4 text-sm">Перший платіж можна провести з {start}.</p>;
  const quote=isValidIsoDate(date) && date>=start && date<=today ? interestQuote(d,payments,date) : null;
  const charge=parseMoneyToMinor(fee||'0');
  const due=manual.trim()?parseMoneyToMinor(manual):quote?.interest;
  const total=parseMoneyToMinor(amount);
  const split=quote && due!=null && charge!=null && total!=null ? splitPayment(total,due,charge,d.remaining_minor) : null;
  const acc=accounts.find(a=>a.id===account);
  const out=d.direction==='owe';
  const input=`${rhythm.field} mt-1 block`;
  return <details className="mt-4 rounded-[var(--life-radius-summary)] bg-[var(--life-accent-tint)] p-4">
    <summary className="min-h-[var(--life-touch-min)] cursor-pointer py-3 font-semibold text-[var(--life-accent)]">{out?'Погасити з рахунку':'Отримати повернення'}</summary>
    <form action={submit} onSubmit={() => {
      draftId.current ||= generateClientUuid();
      if (draftIdInput.current) draftIdInput.current.value = draftId.current;
    }} className="mt-2 space-y-4 text-sm" aria-busy={pending}>
      <input type="hidden" ref={draftIdInput} name="id" />
      <input type="hidden" name="debt_id" value={d.id}/>
      <input type="hidden" name="quoted_interest_minor" value={due??''}/>
      <input type="hidden" name="quoted_balance_minor" value={d.remaining_minor}/>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="min-w-0">Рахунок
          <select name="account_id" required className={input} value={account} onChange={e=>setAccount(e.target.value)}>
            {accounts.map(a=><option key={a.id} value={a.id}>{a.name} · {formatMinor(a.balance_minor)}</option>)}
          </select>
        </label>
        <label className="min-w-0">Дата платежу<input type="date" required name="paid_on" value={date}
          min={start} max={today} onChange={e=>setDate(e.target.value)} className={input}/></label>
        <label>Уся сума платежу, ₴<input inputMode="decimal" name="amount" required value={amount} placeholder="0,00" onChange={e=>setAmount(e.target.value)} className={input}/></label>
        <label>Комісія в сумі платежу, ₴<input inputMode="decimal" name="fee" value={fee} placeholder="0,00" onChange={e=>setFee(e.target.value)} className={input}/></label>
      </div>
      {quote && <p className="text-slate-600">Оцінка за {quote.days} дн. з урахуванням несплачених відсотків — <strong>{formatMinor(quote.interest)}</strong>. Використано річну ставку й 365 днів.</p>}
      <label className="block">Нараховані відсотки за випискою, ₴
        <input inputMode="decimal" name="interest" className={input} placeholder="Залиш порожнім для автоматичного розрахунку" value={manual} onChange={e=>setManual(e.target.value)}/>
      </label>
      {split && total!=null && acc ? <div aria-live="polite" className={`${rhythm.notice} space-y-1`}>
        <p>Тіло {formatMinor(split.principal)} · Відсотки {formatMinor(split.interest)} · Комісія {formatMinor(charge??0)}</p>
        <p>Залишок тіла після платежу <b>{formatMinor(d.remaining_minor-split.principal)}</b></p>
        {split.carry>0 && <p>Несплачені відсотки {formatMinor(split.carry)}</p>}
        <p>{acc.name} після операції <b>{formatMinor(acc.balance_minor+(out?-total:total))}</b></p>
        {out && acc.balance_minor<total && <p className="text-red-700">Залишок стане від’ємним.</p>}
      </div> : amount && <p role="alert">Перевір дату, комісію й суму. Погашення тіла не може перевищувати залишок.</p>}
      {result.error && <p role="alert" className={rhythm.notice} data-tone="error">{result.error}</p>}
      {result.ok && result.message && <p role="status" className={rhythm.notice} data-tone="positive">{result.message}</p>}
      <button type="submit" disabled={pending||!split||!acc} className={rhythm.action}>
        {pending?'Записую…':(out?'Списати':'Зарахувати')+(total?' '+formatMinor(total):'')}
      </button>
    </form>
  </details>;
}

export function DebtsWorkspace({invalidExtra,
  today,
  timezone,
  terms,
  debts,
  accounts,
  paymentsByDebt,
  schedulesByDebt,
  snowball,
  avalanche,
}: Props) {
  const [createState, createAction, createPending] = useActionState(createDebtAction, INITIAL);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const totalOwe = debts.filter((d) => d.direction === 'owe').reduce((s, d) => s + d.remaining_minor, 0);
  const totalOwedToMe = debts.filter((d) => d.direction === 'owed_to_me').reduce((s, d) => s + d.remaining_minor, 0);
  const next = debts.find(d => d.direction === 'owe' && d.status === 'open');
  const deadline = next?.deadline;
  const displayDate = (date: string) => date.split('-').reverse().join('.');

  return (
    <div data-life-area="debts" className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className={rhythm.screenTitle}>Борги</h1>
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className={rhythm.summary} aria-label="Найближчий платіж">
          {next ? <>
            <p className="text-sm font-medium">
              {!deadline ? 'Уточни дату платежу' : deadline.date < today ? 'Строк погашення минув' :
                deadline.final ? 'Строк погашення' : 'Найближчий платіж за графіком'}
            </p>
            <p className={rhythm.metric}>{deadline ? displayDate(deadline.date) : 'Дата невідома'}</p>
            <p className="break-words text-sm">
              {next.counterparty}
              {deadline?.final ? ' · залишок тіла ' + formatMinor(next.remaining_minor) :
                next.minimum_payment_minor ? ' · мінімум ' + formatMinor(next.minimum_payment_minor) : ' · мінімум не вказано'}
            </p>
            {!!deadline?.paidToday && <p className="mt-1 text-sm">
              Сьогодні внесено {formatMinor(deadline.paidToday)} без комісій.{' '}
              {deadline.coveredDate ? 'Мінімум за сьогодні покрито.' : 'Перевір зарахування перед повторною сплатою.'}
            </p>}
            <a href={'#debt-' + next.id} className="mt-2 inline-block py-2 text-sm font-semibold underline underline-offset-4">
              {deadline ? 'Відкрити борг' : 'Перевірити умови'}
            </a>
          </> : <p>Немає відкритих боргів до сплати.</p>}
        </section>
        <dl className={`${rhythm.panel} grid grid-cols-2 content-center gap-3`}>
          <div className="col-span-2 min-w-0"><dt className={rhythm.muted}>Я винен · залишок тіла</dt>
            <dd className="break-words text-2xl font-semibold">{formatMinor(totalOwe)}</dd></div>
          <div className="min-w-0"><dt className={`${rhythm.muted} text-xs`}>Мені винні · залишок</dt><dd className="mt-1 break-words text-lg font-semibold">{formatMinor(totalOwedToMe)}</dd></div>
          <div className="min-w-0"><dt className={`${rhythm.muted} text-xs`}>Сальдо</dt><dd className="mt-1 break-words text-lg font-semibold">{formatMinor(totalOwedToMe - totalOwe)}</dd></div>
        </dl>
      </div>

      <details className={rhythm.panel} open={invalidExtra || snowball.extra_minor > 0 || undefined}>
      <summary className="cursor-pointer py-2 font-semibold">Порівняти стратегії погашення</summary>
      <form className="my-3 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">Додатково щомісяця, ₴
          <input name="extra" inputMode="decimal" defaultValue={snowball.extra_minor/100} className={rhythm.field}/>
        </label>
        <button className={rhythm.action}>Перерахувати</button>
        <p className="text-sm">Бюджет {formatMinor(snowball.budget_minor)} · відсотки за перший місяць {formatMinor(snowball.first_interest_minor)}. Це сценарій без списань. Без заданого платежу борг отримує кошти з вільного залишку.</p>
        {invalidExtra&&<p role="alert">Введи невід’ємну суму до копійок. Показано базовий план.</p>}
      </form>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <StrategyCard title="Snowball (найменший борг першим)" data={snowball} />
        <StrategyCard title="Avalanche (найвища ставка першою)" data={avalanche} />
      </div>
      </details>

      {/* Create Debt Form */}
      <details className={rhythm.panel} open={!debts.length || !!createState.error || undefined}>
        <summary className="cursor-pointer py-2 font-semibold">Додати нову позику</summary>
        <p className={rhythm.muted}>Це запис боргу. Погашення внось у відповідному договорі нижче.</p>
        {createState.error ? (
          <p role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-700">{createState.error}</p>
        ) : null}
        <form action={createAction} className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <select name="direction" aria-label="Напрям боргу" className={rhythm.field}>
            <option value="owe">Я винен</option>
            <option value="owed_to_me">Мені винні</option>
          </select>
          <input name="counterparty" aria-label="Кому або хто винен" required placeholder="Кому / хто винен" className={rhythm.field} />
          <input name="principal" aria-label="Початкова сума боргу, ₴" required inputMode="decimal" placeholder="Сума, ₴" className={rhythm.field} />
          <input name="interest_rate_pct" aria-label="Річна ставка, відсотків" inputMode="decimal" placeholder="Річна ставка % (необов.)" className={rhythm.field} />
          <input name="minimum_payment" aria-label="Мінімальний платіж, ₴" inputMode="decimal" placeholder="Мін. платіж, ₴ (необов.)" className={rhythm.field} />
          <input name="payment_day" aria-label="День платежу" type="number" min={1} max={31} placeholder="День платежу (1–31)" className={rhythm.field} />
          <input name="start_date" aria-label="Дата початку" type="date" required defaultValue={today} className={rhythm.field} />
          <input name="due_date" aria-label="Строк погашення" type="date" className={rhythm.field} />
          <button
            type="submit"
            disabled={createPending}
            className={rhythm.action}
          >
            {createPending ? 'Додаємо…' : 'Додати борг'}
          </button>
        </form>
      </details>
      {createState.ok && <p role="status" className="text-sm text-emerald-700">{createState.message}</p>}
      {/* Debts List */}
      <div className="space-y-4">
        {debts.length === 0 ? (
          <div className="rounded-2xl border border-[#DDE4F0] bg-white p-6 text-sm text-[#64748B]">
            Боргів поки немає.
          </div>
        ) : (
          debts.map((d) => {
            const payments = paymentsByDebt[d.id] ?? [];
            const date = d.deadline;
            const incomplete = payments.some(p => !p.deleted_at && (p.interest_minor == null || !p.transaction_id));
            const schedule = schedulesByDebt[d.id];
            const progress = d.principal_minor > 0 ? Math.round((d.paid_minor / d.principal_minor) * 100) : 0;
            const isOpen = expandedId === d.id;

            return (
              <section key={d.id} id={'debt-' + d.id} className={rhythm.panel + ' scroll-mt-6'}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="break-words text-base font-semibold text-[#0B1220]">{d.counterparty}</h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          d.direction === 'owe' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {d.direction === 'owe' ? 'Я винен' : 'Мені винні'}
                      </span>
                      <span className="rounded-full bg-[#F6F8FC] px-2.5 py-0.5 text-[11px] font-medium text-[#475569]">
                        {d.status === 'closed' ? 'Закрито' : 'Відкрито'}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-[#64748B]">
                      Залишок: <strong className="text-[#0B1220]">{formatMinor(d.remaining_minor)}</strong> із {formatMinor(d.principal_minor)} ({progress}%)
                      {d.interest_rate_bps ? ` · ${(d.interest_rate_bps / 100).toFixed(2)}% річних` : ''}
                      {d.due_date ? ' · до ' + displayDate(d.due_date) : ''}
                    </div>
                    {d.status === 'open' && d.direction === 'owe' && <p className="mt-1 text-sm">
                      {date ? (date.final ? 'Строк погашення' : 'За графіком') + ' · ' + displayDate(date.date)
                        : 'Дату не вказано. Уточни день платежу або строк погашення.'}
                    </p>}
                    {date?.coveredDate && <p className="mt-1 text-sm text-emerald-700">Мінімум за {displayDate(date.coveredDate)} покрито.</p>}
                    {incomplete && <p className="mt-1 text-xs text-amber-800">Історія неповна. Є платіж без розподілу суми або без пов’язаної операції.</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : d.id)}
                      className="rounded-lg border border-[#DDE4F0] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F6F8FC]"
                    >
                      {isOpen ? 'Сховати деталі' : 'Графік та історія'}
                    </button>
                    {payments.length===0 && <form action={deleteDebtAction}>
                      <input type="hidden" name="id" value={d.id} />
                      <button type="submit" className="text-xs text-red-600 hover:underline">Видалити</button>
                    </form>}
                  </div>
                </div>

                <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#EDF1FA]">
                  <div
                    className={`h-full rounded-full ${d.status === 'closed' ? 'bg-emerald-500' : 'bg-[#1338BE]'}`}
                    style={{ width: `${Math.min(100, progress)}%` }}
                  />
                </div>

                {d.status === 'open' && <div className="mt-3"><Terms key={d.updated_at} d={d}/></div>}
                {d.status === 'open' ? (
                  <PaymentForm key={payments[0]?.id??'start'} d={d} accounts={accounts} payments={payments} today={today}/>
                ) : null}

                {isOpen ? (
                  <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#DDE4F0] pt-4 lg:grid-cols-2">
                    <TermsHistory timezone={timezone} rows={terms?.filter(row => row.debt_id === d.id) ?? []}/>
                    <div>
                      <h4 className="text-xs font-semibold text-[#475569]">Історія платежів ({payments.length})</h4>
                      {payments.length === 0 ? (
                        <p className="mt-1 text-xs text-[#64748B]">Платежів поки немає.</p>
                      ) : (
                        <div className="mt-2 divide-y divide-[#DDE4F0] text-xs">
                          {payments.map((p) => (
                            <div key={p.id} className="flex items-center justify-between py-1.5">
                              <span>{p.paid_on} {p.account_id ? '· з рахунком' : ''}<br/>{p.interest_minor!=null ? <>Тіло {formatMinor(p.principal_minor??0)} · % {formatMinor(p.interest_minor)} · Комісія {formatMinor(p.fee_minor??0)}</> : 'Історичний платіж'}</span>
                              <div className="flex items-center gap-2">
                                <strong>{formatMinor(p.amount_minor)}</strong>
                                {p.id===payments[0].id && <form action={deleteDebtPaymentAction} onSubmit={e=>{if(!window.confirm('Скасувати платіж і пов’язаний рух на рахунку?'))e.preventDefault();}}>
                                  <input type="hidden" name="id" value={p.id} />
                                  <button type="submit" className="text-red-600 hover:underline">Скасувати</button>
                                </form>}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold text-[#475569]">Прогнозний графік погашення</h4>
                      {!schedule ? (
                        <p className="mt-1 text-xs text-[#64748B]">Борг закрито.</p>
                      ) : !schedule.ok ? (
                        <p className="mt-1 text-xs text-amber-700">{schedule.message}</p>
                      ) : (
                        <div className="mt-2 space-y-1 text-xs">
                          <div className="text-[#64748B]">
                            Місяців: <strong>{schedule.months}</strong> · Всього: <strong>{formatMinor(schedule.total_payment_minor)}</strong> · Відсотки: <strong>{formatMinor(schedule.total_interest_minor)}</strong>
                          </div>
                          <div className="max-h-48 overflow-y-auto divide-y divide-[#DDE4F0]">
                            {schedule.rows.slice(0, 12).map((row) => (
                              <div key={row.date} className="flex justify-between py-1">
                                <span>{row.date}</span>
                                <span>{formatMinor(row.payment_minor)}</span>
                                <span className="text-[#64748B]">зал. {formatMinor(row.remaining_minor)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : null}
              </section>
            );
          })
        )}
      </div>
    </div>
  );
}

function StrategyCard({ title, data }: { title: string; data: DebtStrategyResult }) {
  return (
    <div className="rounded-2xl border border-[#DDE4F0] bg-white p-4">
      <div className="text-sm font-semibold text-[#0B1220]">{title}</div>
      {data.debts.length === 0 ? (
        <p className="mt-1 text-xs text-[#64748B]">Немає відкритих боргів «Я винен».</p>
      ) : (
        <div className="mt-2 space-y-1.5 text-xs text-[#475569]">
          {data.total_interest_minor!==null ?
            <p className="text-base font-semibold text-emerald-700">{data.months} міс. · відсотки {formatMinor(data.total_interest_minor)}</p> :
            <p className="text-sm font-medium text-amber-800">{data.reason==='shortfall'?
              'Бракує '+formatMinor(data.shortfall_minor)+' на відсотки з урахуванням мінімальних платежів. Перевір річну ставку або збільш бюджет.':
              data.reason==='no_progress'?'Тіло не зменшується. Задай більший щомісячний внесок.':'Строк довший за межу прогнозу. Збільш внесок.'}</p>}
          <ol className="list-inside list-decimal space-y-0.5 pt-1 text-[#0B1220]">
            {data.debts.map((d) => (
              <li key={d.id}>
                {d.counterparty} — {formatMinor(d.remaining_minor)}
                {d.payoff_month ? ` (міс. ${d.payoff_month})` : ''}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function TermsHistory({ rows, timezone }: { rows: DebtTermsRevision[]; timezone: string }) {
  const date = new Intl.DateTimeFormat('uk-UA', {timeZone: timezone, dateStyle:'short', timeStyle:'short'});
  return <section className="lg:col-span-2">
    <h4 className="text-sm font-semibold">Історія умов</h4>
    {!rows.length && <p className="mt-1 text-sm">Історія умов поки недоступна.</p>}
    {rows.some(row => row.partial_start) && <p className="mt-1 text-sm text-amber-800">
      Збережено умови на момент підключення. Попередні зміни невідомі.
    </p>}
    <ol className="divide-y divide-[#DDE4F0]">
      {rows.map((row, index) => <li key={row.revision} className="py-2 text-sm">
        <div className="font-medium">
          {index === 0 ? 'Поточні умови' : 'Попередні умови'} · №{row.revision} · {date.format(new Date(row.recorded_at))}
        </div>
        <p className={rhythm.muted}>
          {row.interest_rate_bps == null ? 'Ставку не вказано' : (row.interest_rate_bps / 100).toLocaleString('uk-UA') + '% річних'}
          {' · '}{row.minimum_payment_minor == null ? 'Мінімум не вказано' : 'Мінімум ' + formatMinor(row.minimum_payment_minor)}
          {' · '}{row.payment_day ? 'День платежу ' + row.payment_day : 'День не вказано'}
          {' · '}{row.due_date ? 'До ' + row.due_date.split('-').reverse().join('.') : 'Без строку'}
        </p>
      </li>)}
    </ol>
  </section>;
}

function Terms({d}:{d:DebtWithBalance}){
  const [result,action,pending]=useActionState(termsAction,INITIAL);
  const field="block w-full rounded-lg border border-slate-200 bg-white p-2";
  return <details className="mb-3 text-sm">
    <summary className="cursor-pointer font-medium text-blue-700">{d.interest_rate_bps?d.interest_rate_bps/100+'% річних':'Без відсотків'} · {d.minimum_payment_minor?formatMinor(d.minimum_payment_minor)+'/міс.':'Платіж не задано'} · Змінити умови</summary>
    <form action={action} className="mt-3 grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={d.id}/>
      <input type="hidden" name="updated_at" value={d.updated_at}/>
      <label>Річна ставка, %<input className={field} name="rate" inputMode="decimal" defaultValue={(d.interest_rate_bps??0)/100}/></label>
      <label>Мінімум, ₴<input className={field} name="minimum" inputMode="decimal" defaultValue={d.minimum_payment_minor?d.minimum_payment_minor/100:''}/></label>
      <label>День платежу<input className={field} name="day" type="number" min="1" max="31" defaultValue={d.payment_day??''}/></label>
      <label>Погасити до<input className={field} name="due" type="date" min={d.start_date} defaultValue={d.due_date??''}/></label>
      <p>Нова ставка діятиме з останнього платежу або від початку боргу. Записані платежі збережуться.</p>
      <button disabled={pending} className="rounded-xl bg-blue-700 p-3 text-white">Зберегти умови</button>
      <p role="status">{result.error||result.message}</p>
    </form>
  </details>
}
