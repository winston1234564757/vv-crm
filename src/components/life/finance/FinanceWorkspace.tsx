'use client';

import { SectionBoard } from '@/components/life/SectionBoard';
import { startTransition, useActionState, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Plus, X, ArrowUpDown, ChevronRight, Settings2 } from 'lucide-react';
import { expenseOptions, incomeOptions, type ExpenseOption } from '@/lib/life/domain/expense-options';
import { ExpensePicker, expenseId } from './ExpensePicker';
import { costKinds, singleExpense } from '@/lib/life/domain/journal';
import { ReconcileCash } from './ReconcileCash';
import { Dictation } from '../Dictation';
import styles from './finance.module.css';
import rhythm from '@/components/life/rhythm.module.css';
import { generateClientUuid } from '@/components/life/tasks/types';
import { BudgetPlan, type BudgetPlanData } from './BudgetPlan';
import { CrmPayouts, type CrmPayoutData } from './CrmPayouts';
import {
  addAssetValuationAction,
  addFundContributionAction,
  archiveAccountAction,
  archiveCategoryAction,
  confirmRecurringAction,
  createAccountAction,
  createAssetAction,
  createCategoryAction,
  createRecurringAction,
  createSinkingFundAction,
  createTransactionAction,
  deleteAssetAction,
  deleteRecurringAction,
  deleteSinkingFundAction,
  deleteTransactionAction,
  upsertBudgetAction,
  type FinanceActionState,
} from '@/app/life/(app)/finance/actions';
import { formatMinor, parseMoneyToMinor } from '@/lib/life/domain/money';
import type {Plan} from '@/lib/life/domain/plan';
import {purchaseKey, repeatPurchases, type Purchase} from '@/lib/life/domain/week';
import {writePlan} from '@/app/life/(app)/plans/actions';
import type {
  AnalyticsCategoryItem,
  AnalyticsMonthItem,
  BudgetLine,
  ForecastOccurrence,
  LifeAccountRow,
  LifeAssetRow,
  LifeAssetValuationRow,
  LifeCategoryRow,
  LifeRecurringRow,
  LifeSinkingFundRow,
  LifeTransactionRow,
  NetWorthPoint,
} from '@/lib/life/domain/finance';

type AccountWithBalance = LifeAccountRow & { balance_minor: number };
type FundWithProgress = LifeSinkingFundRow & { saved_minor: number; percent: number };
type AssetWithValuations = LifeAssetRow & { current_value_minor: number; valuations: LifeAssetValuationRow[] };

type Props = {
  ownerId: string;
  snapshot?: {revision:number;body:Plan}|null;
  today: string;
  month: string;
  summary: {
    month: string;
    liquid_minor: number;
    income_minor: number;
    expense_minor: number;
    net_cashflow_minor: number;
    budget_planned_minor: number;
    budget_spent_minor: number;
    budget_remaining_minor: number;
  };
  accounts: AccountWithBalance[];
  categories: LifeCategoryRow[];
  transactions: LifeTransactionRow[];
  paymentIds: string[];
  budget: {
    month: string;
    lines: BudgetLine[];
    total_planned_minor: number;
    total_spent_minor: number;
    total_remaining_minor: number;
  };
  recurring: LifeRecurringRow[];
  forecast: {
    month: string;
    starting_balance_minor: number;
    planned_income_minor: number;
    planned_expense_minor: number;
    forecast_end_balance_minor: number;
    occurrences: ForecastOccurrence[];
  };
  funds: FundWithProgress[];
  assets: AssetWithValuations[];
  netWorth: { series: NetWorthPoint[]; current: NetWorthPoint };
  analyticsByCategory: AnalyticsCategoryItem[];
  analyticsByMonth: AnalyticsMonthItem[];
  budgetPlan?: BudgetPlanData | null;
  crmPayouts?: CrmPayoutData | null;
};

type Tab = 'budget' | 'overview' | 'transactions' | 'accounts' | 'recurring' | 'funds' | 'assets' | 'analytics';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'overview', label: 'Огляд' },
  { id: 'budget', label: 'Бюджет' },
  { id: 'transactions', label: 'Операції' },
  { id: 'accounts', label: 'Рахунки й категорії' },
  { id: 'recurring', label: 'Регулярні й прогноз' },
  { id: 'funds', label: 'Цілі' },
  { id: 'assets', label: 'Майно й капітал' },
  { id: 'analytics', label: 'Аналітика' },
];

type Slot = Tab | 'debts';
type Layout = {slots: Slot[]; accountsFirst: boolean};
const DEFAULT_LAYOUT: Layout = {slots: ['overview','transactions','budget','debts'], accountsFirst: false};

function readLayout(raw: string | null): Layout {
  try {
    const data = JSON.parse(raw ?? '{}');
    if (Array.isArray(data?.slots) && data.slots.length === 4 &&
        new Set(data.slots).size === 4 &&
        data.slots.every((id: unknown) => id === 'debts' || TABS.some(tab => tab.id === id))) {
      return { slots: data.slots, accountsFirst: data.accountsFirst === true };
    }
  } catch { /* Invalid local settings fall back to the initial layout. */ }
  return DEFAULT_LAYOUT;
}

function subscribeLayout(listener: () => void) {
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

const INITIAL: FinanceActionState = {};
const ACCOUNT_LABELS: Record<string, string> = {
  cash: 'Готівка',
  card: 'Картка',
  bank: 'Банк',
  savings: 'Заощадження',
};
const ASSET_LABELS: Record<string, string> = {
  property: 'Нерухомість',
  investment: 'Інвестиції',
  vehicle: 'Транспорт',
  other: 'Інше',
};
const FREQ_LABELS: Record<string, string> = {
  weekly: 'Щотижня',
  monthly: 'Щомісяця',
  yearly: 'Щороку',
};

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

export function FinanceWorkspace(props: Props) {
  const [tab, setTab] = useState<Tab>('overview');
  const panel = useRef<HTMLDialogElement>(null);
  const newCategory = useRef<{key:string;id:string} | null>(null);
  const layoutKey = 'life.finance.layout.' + props.ownerId;
  const saved = useSyncExternalStore(subscribeLayout, () => {
    try { return localStorage.getItem(layoutKey); } catch { return null; }
  }, () => null);
  const [local, setLocal] = useState<{key:string; layout:Layout}>();
  const {slots, accountsFirst} = local?.key === layoutKey ? local.layout : readLayout(saved);
  function saveLayout(layout: Layout) {
    setLocal({key: layoutKey, layout});
    try { localStorage.setItem(layoutKey, JSON.stringify(layout)); } catch { /* Session only. */ }
  }
  const [configure,setConfigure] = useState(false);
  const [templateState, changeTemplates, savingTemplates] = useActionState(
    async (_previous:string, purchases:Purchase[]) => {
      if (!props.snapshot) return 'Онови сторінку, щоб завантажити шаблони.';
      try {
        return await writePlan(props.snapshot.revision,{...props.snapshot.body,purchases});
      } catch { return 'Не вдалося оновити шаблони. Перевір з’єднання.'; }
    },'');
  const templates = props.snapshot?.body.purchases ?? [];
  const updateTemplates = (next:Purchase[])=>startTransition(()=>changeTemplates(next));
  const [txKind, setTxKind] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [draft, setDraft] = useState({ amount: '', account: '', destination: '', category: '', date: props.today, note: '' });
  const draftId = useRef<string | null>(null);
  const [entryTitle,setEntryTitle] = useState('');
  const draftIdInput = useRef<HTMLInputElement | null>(null);
  const amountInput = useRef<HTMLInputElement | null>(null);

  const suggestions = expenseOptions(props.categories, props.transactions
    .filter(t=>!t.deleted_at && t.occurred_on<=props.today && t.kind==='expense').map(t=>t.category_id));

  function clearDraft() {
    setEntryTitle('');
    draftId.current = null;
    newCategory.current = null;
    if (draftIdInput.current) draftIdInput.current.value = '';
    setDraft((current) => ({ ...current, amount: '', category:'', date: props.today, note: '' }));
  }

  const [txState, txAction, txPending] = useActionState(async (previous: FinanceActionState, fields: FormData | null) => {
    if (!fields) {
      clearDraft();
      return INITIAL;
    }
    const postedId = fields.get('id');
    const id = (typeof postedId === 'string' && postedId) || (draftId.current ||= generateClientUuid());
    if (!id) return { ok: false, error: 'Не вдалося підготувати операцію. Спробуйте оновити сторінку.' };
    fields.set('id', id);
    const selected = fields.get('category_id');
    if (typeof selected === 'string' && selected.startsWith('preset:')) {
      const option = suggestions.find(item => expenseId(item) === selected);
      if (!option || option.id) return {ok:false, error:'Обери категорію повторно.'};
      if (newCategory.current?.key !== selected) newCategory.current = {key:selected,id:generateClientUuid()};
      fields.set('category_id',newCategory.current.id);
      fields.set('new_category',option.name);
    }
    let result: FinanceActionState;
    try {
      result = await createTransactionAction(previous, fields);
    } catch {
      return { ok: false, error: 'Не вдалося підтвердити запис. Повторіть спробу з цією ж чернеткою.' };
    }
    if (result.ok && draftId.current === id) {
      clearDraft();
      panel.current?.close();
    }
    return result;
  }, INITIAL);
  const [accState, accAction, accPending] = useActionState(createAccountAction, INITIAL);
  const [catState, catAction, catPending] = useActionState(createCategoryAction, INITIAL);
  const [budgetState, budgetAction, budgetPending] = useActionState(upsertBudgetAction, INITIAL);
  const [fundState, fundAction, fundPending] = useActionState(createSinkingFundAction, INITIAL);
  const [contribState, contribAction, contribPending] = useActionState(addFundContributionAction, INITIAL);
  const [assetState, assetAction, assetPending] = useActionState(createAssetAction, INITIAL);
  const [valState, valAction, valPending] = useActionState(addAssetValuationAction, INITIAL);

  const activeAccounts = props.accounts.filter((a) => !a.archived_at);
  const activeCategories = props.categories.filter((c) => !c.archived_at);
  const accountMap = new Map(props.accounts.map((a) => [a.id, a]));
  const catMap = new Map(props.categories.map((c) => [c.id, c]));

  const txCategories = activeCategories.filter((c) => !c.is_system && c.kind === (txKind === 'income' ? 'income' : 'expense'));
  const sourceAccount = activeAccounts.find((a) => a.id === draft.account) ?? activeAccounts[0];
  const destinationAccounts = activeAccounts.filter((a) => a.id !== sourceAccount?.id);
  const destinationAccount = destinationAccounts.find((a) => a.id === draft.destination) ?? destinationAccounts[0];
  const selectedCategory = txKind === 'expense' ? suggestions.find(c=>expenseId(c)===draft.category)
    : txCategories.find(c=>c.id===draft.category);
  const missingAccount = !!draft.account && draft.account!==sourceAccount?.id;
  const canSave = Boolean(sourceAccount && !missingAccount && (txKind === 'transfer' ? destinationAccount : selectedCategory));
  const amount = parseMoneyToMinor(draft.amount);
  const candidate = amount && amount>0 && sourceAccount && !missingAccount && selectedCategory?.id ?
    {accountId:sourceAccount.id,categoryId:selectedCategory.id,amount,quick:false} : null;
  const exists = (p:Purchase) => templates.some(t=>purchaseKey(t)===purchaseKey(p));
  const frequent = repeatPurchases(props.transactions.filter(t=>!t.deleted_at && t.occurred_on<=props.today))
    .find(p=>!exists(p) && activeAccounts.some(a=>a.id===p.accountId) && suggestions.some(s=>s.id===p.categoryId));
  const proposed = candidate ?? frequent;
  function applyTemplate(p:Purchase) {
    setDraft(prev=>({...prev, account:p.accountId, category:p.categoryId,
      amount:(p.amount/100).toFixed(2).replace('.',',')}));
    amountInput.current?.focus();
  }
  const plan = props.budgetPlan;
  const available = plan?.freeUntilNextMinor != null ? formatMinor(plan.freeUntilNextMinor)
    : plan?.status === 'unconfigured' ? 'Не налаштовано' : 'Невідомо';
  const navItems = [...TABS, {id:'debts' as const, label:'Борги'}];
  const payments = (plan?.items ?? []).filter(i=>i.date<=plan!.through).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,3);

  function openOperation(kind:'expense'|'income'|'transfer') {
    if (!sourceAccount) { setTab('accounts'); return; }
    if (txPending) return;
    if (kind !== txKind) {
      setDraft(prev=>({...prev,category:''}));
      setTxKind(kind);
    }
    panel.current?.showModal();
    amountInput.current?.focus();
  }

  useEffect(() => {
    const openHash = () => {
      const kind = location.hash.slice(1);
      if (txPending || panel.current?.open) return;
      if (kind.startsWith('entry-')) {
        const entry = props.snapshot?.body.journal?.find(e=>!e.archived && e.id===kind.slice(6));
        window.history.replaceState(window.history.state, '', location.pathname+location.search);
        if (entry && costKinds.includes(entry.kind) && sourceAccount) {
          clearDraft();
          if (singleExpense(entry.kind)) {
            draftId.current = entry.id;
            setEntryTitle(entry.title);
          }
          openOperation('expense');
          setDraft(prev=>({...prev,note:entry.title,amount:entry.estimate?formatMinor(entry.estimate).replace(/\s*₴$/,''):''}));
        } else if (!sourceAccount) {
          setTab('accounts');
        }
        return;
      }
      const purchase = /^purchase-(\d+)-(\d+)$/.exec(kind);
      if (purchase) {
        window.history.replaceState(window.history.state, '', location.pathname+location.search);
        openOperation('expense');
        const template = templates[Number(purchase[2])];
        if (template?.quick && props.snapshot?.revision===Number(purchase[1])) applyTemplate(template);
        return;
      }
      if (kind !== 'expense' && kind !== 'income') return;
      window.history.replaceState(window.history.state, '', location.pathname+location.search);
      openOperation(kind);
    };
    window.addEventListener('hashchange',openHash);
    const frame = requestAnimationFrame(openHash);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('hashchange',openHash); };
  });

  function switchSlot(index:number,next:Tab|'debts') {
    const updated = [...slots];
    const swap = slots.indexOf(next);
    if (swap>=0) updated[swap]=slots[index];
    updated[index]=next;
    saveLayout({slots: updated, accountsFirst});
  }

  return (
    <div data-life-area="finance" className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className={rhythm.screenTitle}>Фінанси</h1>
        </div>
        <nav aria-label="Місяць фінансів" className="flex flex-wrap items-center gap-2">
          <Link
            href={`/life/finance?month=${shiftMonth(props.month, -1)}`}
            className={`${rhythm.action} text-xs`} data-variant="quiet"
          >
            ← Попередній
          </Link>
          <span className="px-1 text-sm font-semibold">
            {props.month}
          </span>
          <Link
            href={`/life/finance?month=${shiftMonth(props.month, 1)}`}
            className={`${rhythm.action} text-xs`} data-variant="quiet"
          >
            Наступний →
          </Link>
        </nav>
      </div>

      <SectionBoard
        lead={{icon:'finance',label:'Вільні гроші до найближчих платежів',value:available,
          hint:plan?.nextPaymentDate?'Найближчий платіж · '+plan.nextPaymentDate.split('-').reverse().join('.'):'Перевір план бюджету й резерви',
          onClick:()=>setTab('budget')}}
        first={{icon:'analytics',label:'Доходи місяця',value:formatMinor(props.summary.income_minor),onClick:()=>setTab('transactions')}}
        second={{icon:'finance',label:'Витрати місяця',value:formatMinor(props.summary.expense_minor),onClick:()=>setTab('transactions')}}/>
      <div className="grid grid-cols-3 gap-2 text-sm [&>button]:px-1 sm:text-base">
        <button type="button" className={rhythm.action} aria-label={sourceAccount?'Додати витрату':'Додати рахунок'} onClick={()=>openOperation('expense')}>
          <Plus className="hidden sm:block" size={18} aria-hidden="true"/><span className="hidden sm:inline">{sourceAccount?'Додати витрату':'Додати рахунок'}</span>
          <span className="sm:hidden">{sourceAccount?'Витрата':'Рахунок'}</span>
        </button>
        <button className={rhythm.action} data-variant="quiet" aria-label="Додати дохід" onClick={()=>openOperation('income')}><span className="hidden sm:inline">Додати дохід</span><span className="sm:hidden">Дохід</span></button>
        <button className={rhythm.action} data-variant="quiet" onClick={()=>openOperation('transfer')}>Переказ</button>
      </div>
      <nav className={styles.tabs} aria-label="Розділи фінансів">
        {slots.map(id=>id==='debts' ? <Link key={id} href="/life/debts">Борги</Link> :
          <button key={id} type="button" aria-pressed={id===tab} onClick={()=>setTab(id)}>{navItems.find(t=>t.id===id)?.label}</button>)}
        <button type="button" aria-label="Налаштувати вкладки" aria-expanded={configure} onClick={()=>setConfigure(!configure)}><Settings2 size={18}/></button>
      </nav>
      {configure && <div className={rhythm.panel+" grid grid-cols-2 gap-3 lg:grid-cols-4"}>
        {slots.map((slot,i)=><label key={i} className="text-sm">Вкладка {i+1}
          <select className={rhythm.field} value={slot} onChange={e=>switchSlot(i,e.target.value as Tab|'debts')}>
            {navItems.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>)}
        <button className={rhythm.action} type="button" onClick={()=>setConfigure(false)}>Готово</button>
      </div>}
      {tab!=='overview' && !slots.includes('overview') && <button className={styles.link} onClick={()=>setTab('overview')}>← До огляду</button>}
      {txState.ok && <ActionFeedback state={txState}/>}
      {tab==='overview' && <>
        <div className={styles.tools}>
          <button className={styles.link} onClick={()=>saveLayout({slots, accountsFirst: !accountsFirst})}><ArrowUpDown size={15}/> Змінити порядок</button>
        </div>
        <div className={styles.sections}>
          <section style={{order:accountsFirst?2:1}}>
            <h2 className={rhythm.sectionTitle}>Найближчі платежі</h2>
            {!payments.length && <p className={rhythm.muted}>{plan?'Немає платежів у плані на цей період.':'План тимчасово недоступний.'}</p>}
            {payments.map(i=><div className={styles.line} key={i.id}><span>{i.title}<small>{i.date.split('-').reverse().join('.')}</small></span><b>{formatMinor(i.due)}</b></div>)}
            <div className={styles.tools}><Link className={styles.link} href="/life/debts">Борги <ChevronRight size={16}/></Link>
            <button className={styles.link} onClick={()=>setTab('budget')}>Бюджет <ChevronRight size={16}/></button></div>
          </section>
          <section style={{order:accountsFirst?1:2}}>
            <h2 className={rhythm.sectionTitle}>Рахунки й операції</h2>
            <div className={styles.line}><span>На рахунках</span><b>{activeAccounts.length?formatMinor(props.summary.liquid_minor):'Немає рахунків'}</b></div>
            {props.transactions.slice(0,3).map(t=><div className={styles.line} key={t.id}><span>{catMap.get(t.category_id??'')?.name ?? (t.kind==='transfer'?'Переказ':'Операція')}<small>{accountMap.get(t.account_id)?.name}</small></span>
              <b>{t.kind==='income'?'+':t.kind==='expense'?'−':''}{formatMinor(t.amount_minor)}</b></div>)}
            <div className={styles.tools}><button className={styles.link} onClick={()=>setTab('accounts')}>Рахунки <ChevronRight size={16}/></button>
            <button className={styles.link} onClick={()=>setTab('transactions')}>Операції <ChevronRight size={16}/></button></div>
          </section>
        </div>
        <dl className={rhythm.panel}>
          <KpiCard label="Чистий капітал" value={formatMinor(props.netWorth.current.net_minor)} />
        </dl>
        <div className={styles.tools}>{TABS.filter(t=>!slots.includes(t.id)&&t.id!=='overview').map(t=>
          <button className={styles.link} key={t.id} onClick={()=>setTab(t.id)}>{t.label} <ChevronRight size={15}/></button>)}</div>
      </>}
      <dialog ref={panel} className={styles.sheet} aria-labelledby="finance-operation"
        onClose={()=>{if(entryTitle)clearDraft();}}
        onCancel={e=>{if(txPending)e.preventDefault();}}>
        <div className="flex items-center justify-between">
          <h2 id="finance-operation" className={rhythm.sectionTitle}>Нова операція</h2>
          <button type="button" className="grid size-12 place-items-center" disabled={txPending} onClick={()=>panel.current?.close()} aria-label="Закрити"><X size={20}/></button>
        </div>
            <div id="finance-operation-feedback">{!txState.ok && <ActionFeedback state={txState} />}</div>
            {txState.code === 'CONFLICT' && (
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className={rhythm.action} data-variant="quiet" onClick={() => { panel.current?.close(); setTab('transactions'); }}>Історія операцій</button>
                <button type="button" className={rhythm.action} data-variant="quiet" disabled={txPending} onClick={() => startTransition(() => txAction(null))}>Нова чернетка</button>
              </div>
            )}
            {entryTitle ? <p className="my-3 text-sm [overflow-wrap:anywhere]">Одна витрата для «{entryTitle}». Вкажи фактичну суму.</p> :
            <div role="group" aria-label="Тип операції" className="mt-3 flex flex-wrap gap-1.5">
              {(['expense', 'income', 'transfer'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={txKind === k}
                  disabled={txPending}
                  onClick={() => {if(txKind!==k){setTxKind(k);setDraft({...draft,category:''});}}}
                  className={`${rhythm.action} flex-1 !px-2 text-xs`}
                  data-variant={txKind === k ? 'secondary' : 'quiet'}
                >
                  {k === 'expense' ? 'Витрата' : k === 'income' ? 'Дохід' : 'Переказ'}
                </button>
              ))}
            </div>}
            {!sourceAccount ? (
              <p className={`${rhythm.notice} mt-3 text-sm`}>Спочатку створіть хоча б один рахунок.</p>
            ) : (
              <form action={txAction} onSubmit={() => {
                draftId.current ||= generateClientUuid();
                if (draftIdInput.current) draftIdInput.current.value = draftId.current;
              }} className="mt-3" aria-busy={txPending} aria-describedby={txState.error ? 'finance-operation-feedback' : undefined}>
                <input type="hidden" ref={draftIdInput} name="id" />
                <input type="hidden" name="kind" value={txKind} />
                <fieldset disabled={txPending} className="min-w-0 space-y-3">
                  <Dictation key={txKind} money fill={amount=>setDraft(current=>({...current,amount}))}/>
                  <label className="block space-y-1">
                    <span className="block text-sm font-medium">Сума, ₴</span>
                    <input
                      ref={amountInput}
                      name="amount"
                      type="text"
                      inputMode="decimal"
                      required
                      placeholder="1250,50"
                      value={draft.amount}
                      onChange={(event) => setDraft({ ...draft, amount: event.target.value })}
                      className={rhythm.field}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="block text-sm font-medium">{txKind === 'transfer' ? 'З рахунку' : 'Рахунок'}</span>
                    <select name="account_id" required className={rhythm.field} value={missingAccount?'':sourceAccount.id} onChange={(event) => setDraft({ ...draft, account: event.target.value })}>
                      {missingAccount && <option value="">Обери доступний рахунок</option>}
                      {activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({formatMinor(a.balance_minor)})</option>)}
                    </select>
                  </label>
                  {txKind === 'transfer' ? (
                    <label className="block space-y-1">
                      <span className="block text-sm font-medium">На рахунок</span>
                      <select name="to_account_id" required className={rhythm.field} value={destinationAccount?.id ?? ''} onChange={(event) => setDraft({ ...draft, destination: event.target.value })}>
                        {destinationAccounts.length === 0 && <option value="">Додайте другий рахунок</option>}
                        {destinationAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                    </label>
                  ) : txKind === 'expense' ? <>
                    <input type="hidden" name="category_id" value={draft.category}/>
                    {templates.length>0 && <div className="flex flex-wrap gap-2">
                      {templates.map(t=><button type="button" key={purchaseKey(t)} className={rhythm.action}
                        data-variant="secondary" onClick={()=>applyTemplate(t)}>
                        {suggestions.find(c=>c.id===t.categoryId)?.name ?? 'Обери категорію'} · {formatMinor(t.amount)}
                        {' · '}{activeAccounts.find(a=>a.id===t.accountId)?.name ?? 'Обери рахунок'}
                      </button>)}
                    </div>}
                    <ExpensePicker owner={props.ownerId} items={suggestions} selected={draft.category} onSelect={category=>setDraft({...draft,category})}/>
                    {props.snapshot && proposed && !exists(proposed) && templates.length<20 &&
                      <button type="button" className={styles.link} disabled={savingTemplates}
                        onClick={()=>updateTemplates([...templates,proposed])}>
                        {candidate?'Зберегти як шаблон':'Часта покупка · зберегти шаблон «'+
                          suggestions.find(c=>c.id===proposed.categoryId)?.name+' · '+formatMinor(proposed.amount)+'»'}
                      </button>}
                    {templates.length>0 && <details><summary className="cursor-pointer py-3 text-sm">Налаштувати шаблони</summary>
                      {templates.map(t=><div key={purchaseKey(t)} className={styles.line}>
                        <span>{suggestions.find(c=>c.id===t.categoryId)?.name ?? 'Категорія недоступна'} · {formatMinor(t.amount)}</span>
                        <button type="button" className={styles.link}
                          disabled={savingTemplates || (!t.quick && templates.filter(i=>i.quick).length>=3)}
                          onClick={()=>updateTemplates(templates.map(i=>i===t?{...i,quick:!i.quick}:i))}>
                          {t.quick?'Прибрати з «+»':'Додати в «+»'}</button>
                        <button type="button" className={styles.link} disabled={savingTemplates}
                          onClick={()=>updateTemplates(templates.filter(i=>i!==t))}>Прибрати шаблон</button>
                      </div>)}
                    </details>}
                    {templateState && <p role="alert">{templateState}</p>}
                  </> : (
                    <label className="block space-y-1">
                      <span className="block text-sm font-medium">Категорія</span>
                      <select name="category_id" required className={rhythm.field} value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })}>
                        <option value="">Обери категорію</option>
                        {txCategories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                      {!txCategories.length && <button type="button" className={styles.link} onClick={()=>{panel.current?.close();setTab('accounts');}}>Створити категорію доходу</button>}
                    </label>
                  )}
                  <label className="block space-y-1">
                    <span className="block text-sm font-medium">Дата</span>
                    <input name="occurred_on" type="date" required value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} className={rhythm.field} />
                  </label>
                  <details>
                    <summary className="cursor-pointer py-3 text-sm font-medium">{draft.note ? 'Змінити нотатку' : 'Додати нотатку'}</summary>
                    <input aria-label="Нотатка" name="note" type="text" maxLength={500} value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} className={rhythm.field} />
                  </details>
                  <button type="submit" disabled={!canSave || txPending} className={`${rhythm.action} w-full`}>
                    {txPending ? 'Зберігаємо…' : 'Записати'}
                  </button>
                </fieldset>
              </form>
            )}
      </dialog>
      {tab==='budget' && (<div>
          <div className="min-w-0 space-y-4">
            <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#0B1220]">План / факт ({props.budget.month})</h2>
                <div className="text-xs text-[#64748B]">
                  План: <strong className="text-[#0B1220]">{formatMinor(props.budget.total_planned_minor)}</strong> · Факт:{' '}
                  <strong className="text-[#0B1220]">{formatMinor(props.budget.total_spent_minor)}</strong>
                </div>
              </div>
              <ActionFeedback state={budgetState} />
              <div className="mt-4 space-y-3">
                {props.budget.lines.length === 0 ? (
                  <p className="text-sm text-[#64748B]">Створіть категорії витрат у вкладці «Рахунки й категорії».</p>
                ) : (
                  props.budget.lines.map((line) => (
                    <div key={line.category_id} className="rounded-xl border border-[#DDE4F0] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-medium text-[#0B1220]">
                          {line.category_name}
                          {line.is_system ? <span className="ml-1.5 text-[10px] text-[#64748B]">(системна)</span> : null}
                        </span>
                        <span className={line.remaining_minor < 0 ? 'font-semibold text-red-600' : 'text-[#475569]'}>
                          {formatMinor(line.spent_minor)} / {formatMinor(line.planned_minor)}
                          {line.percent !== null ? ` (${line.percent}%)` : ''}
                        </span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EDF1FA]">
                        <div
                          className={`h-full rounded-full ${line.remaining_minor < 0 ? 'bg-red-500' : 'bg-[#1338BE]'}`}
                          style={{ width: `${Math.min(100, line.percent ?? 0)}%` }}
                        />
                      </div>
                      <form action={budgetAction} className="mt-2.5 flex items-center gap-2">
                        <input type="hidden" name="category_id" value={line.category_id} />
                        <input type="hidden" name="month" value={props.month} />
                        <input
                          name="planned"
                          type="text"
                          inputMode="decimal"
                          placeholder="План, ₴"
                          defaultValue={(line.planned_minor / 100).toFixed(2)}
                          className="w-32 rounded-lg border border-[#C5D1E5] px-2.5 py-1 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={budgetPending}
                          className="rounded-lg bg-[#0F172A] px-3 py-1 text-xs font-medium text-white hover:bg-[#1E293B] disabled:opacity-60"
                        >
                          Зберегти план
                        </button>
                      </form>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

        </div>
      )}

      {tab === 'budget' && props.budgetPlan && <BudgetPlan plan={props.budgetPlan} today={props.today} />}
      {tab === 'budget' && props.budgetPlan === null && <p className={rhythm.notice}>План бюджету тимчасово недоступний.</p>}
      {tab === 'overview' && props.crmPayouts !== undefined && <CrmPayouts payouts={props.crmPayouts} accounts={activeAccounts} categories={activeCategories.filter((category) => category.kind === 'income' && !category.is_system)} />}

      {/* TRANSACTIONS */}
      {tab === 'transactions' ? (
        <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
          <h2 className="text-base font-semibold text-[#0B1220]">Останні транзакції ({props.transactions.length})</h2>
          {props.transactions.length === 0 ? (
            <p className="mt-3 text-sm text-[#64748B]">Операцій поки немає.</p>
          ) : (
            <div className="mt-4 divide-y divide-[#DDE4F0]">
              {props.transactions.map((tx) => {
                const acc = accountMap.get(tx.account_id);
                const toAcc = tx.to_account_id ? accountMap.get(tx.to_account_id) : undefined;
                const cat = tx.category_id ? catMap.get(tx.category_id) : undefined;
                return (
                  <div key={tx.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div>
                      <div className="font-medium text-[#0B1220]">
                        {tx.kind === 'transfer'
                          ? `Переказ: ${acc?.name ?? '?'} → ${toAcc?.name ?? '?'}`
                          : cat?.name ?? 'Без категорії'}
                      </div>
                      <div className="text-xs text-[#64748B]">
                        {tx.occurred_on} · {acc?.name ?? '?'}
                        {tx.crm_payout_id ? ' · Виплата з CRM' : ''}
                        {tx.note ? ` · ${tx.note}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`font-semibold ${
                          tx.kind === 'income' ? 'text-emerald-600' : tx.kind === 'expense' ? 'text-red-600' : 'text-[#475569]'
                        }`}
                      >
                        {tx.kind === 'income' ? '+' : tx.kind === 'expense' ? '−' : ''}
                        {formatMinor(tx.amount_minor)}
                      </span>
                      {props.paymentIds.includes(tx.id) ? <a href="/life/debts" className="text-xs font-medium text-blue-700">До платежу →</a> : !tx.crm_payout_id && <form action={deleteTransactionAction}>
                        <input type="hidden" name="id" value={tx.id} />
                        <button type="submit" className="text-xs text-red-600 hover:underline">Видалити</button>
                      </form>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* ACCOUNTS & CATEGORIES */}
      {tab === 'accounts' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">Рахунки</h2>
            <ActionFeedback state={accState} />
            <form action={accAction} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input name="name" required placeholder="Назва (напр. Монобанк)" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
              <select name="type" className="rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm">
                <option value="card">Картка</option>
                <option value="cash">Готівка</option>
                <option value="bank">Банк</option>
                <option value="savings">Заощадження</option>
              </select>
              <input name="opening_balance" inputMode="decimal" placeholder="Початковий баланс, ₴" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
              <button type="submit" disabled={accPending} className="rounded-xl bg-[#1338BE] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B5FFF]">
                Додати рахунок
              </button>
            </form>
            <div className="mt-4 divide-y divide-[#DDE4F0]">
              {props.accounts.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <div>
                    <div className="font-medium text-[#0B1220]">
                      {a.name} {a.archived_at ? <span className="text-xs text-[#64748B]">(архів)</span> : null}
                    </div>
                    <div className="text-xs text-[#64748B]">{ACCOUNT_LABELS[a.type] ?? a.type}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold">{formatMinor(a.balance_minor)}</span>
                    <form action={archiveAccountAction}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="archived" value={a.archived_at ? 'false' : 'true'} />
                      <button type="submit" className="text-xs text-[#475569] hover:text-[#1338BE]">
                        {a.archived_at ? 'Відновити' : 'Архів'}
                      </button>
                    </form>
                  </div>
                  {a.type==='cash'&&a.corrections&&!a.archived_at&&<>
                    <ReconcileCash accountId={a.id} balance={a.balance_minor} review={()=>setTab('transactions')}/>
                    {a.corrections?.filter(row=>row.correction_minor>0).map((row,index)=>
                      <p className="basis-full text-xs" key={index}>{row.occurred_on.split('-').reverse().join('.')} · Коригування готівки +{formatMinor(row.correction_minor)}</p>)}
                  </>}
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">Категорії</h2>
            <ActionFeedback state={catState} />
            <form action={catAction} className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input name="name" required placeholder="Назва категорії" className="flex-1 rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
              <select name="kind" className="rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm">
                <option value="expense">Витрата</option>
                <option value="income">Дохід</option>
              </select>
              <button type="submit" disabled={catPending} className="rounded-xl bg-[#1338BE] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B5FFF]">
                Додати
              </button>
            </form>
            <div className="mt-4 divide-y divide-[#DDE4F0]">
              {props.categories.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <div>
                    <span className="font-medium text-[#0B1220]">{c.name}</span>
                    <span className="ml-2 text-xs text-[#64748B]">
                      {c.kind === 'income' ? 'Дохід' : 'Витрата'}
                      {c.is_system ? ' · системна' : ''}
                      {c.archived_at ? ' · архів' : ''}
                    </span>
                  </div>
                  {!c.is_system ? (
                    <form action={archiveCategoryAction}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="archived" value={c.archived_at ? 'false' : 'true'} />
                      <button type="submit" className="text-xs text-[#475569] hover:text-[#1338BE]">
                        {c.archived_at ? 'Відновити' : 'Архів'}
                      </button>
                    </form>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {/* RECURRING & FORECAST */}
      {tab === 'recurring' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">Регулярні платежі</h2>
            {activeAccounts.length ? (
              <RecurringForm accounts={activeAccounts} today={props.today} expenses={suggestions} incomes={incomeOptions(props.categories)} />
            ) : (
              <button className={styles.link} onClick={() => setTab('accounts')}>Додати рахунок для платежів <ChevronRight size={16}/></button>
            )}
            <div className="mt-4 divide-y divide-[#DDE4F0]">
              {props.recurring.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <div className="font-medium text-[#0B1220]">{r.note || catMap.get(r.category_id)?.name || 'Платіж'}</div>
                    <div className="text-xs text-[#64748B]">
                      {FREQ_LABELS[r.freq]} · наступна дата: {r.next_occurrence} · {formatMinor(r.amount_minor)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {r.active ? (
                      <form action={confirmRecurringAction}>
                        <input type="hidden" name="recurring_id" value={r.id} />
                        <input type="hidden" name="occurrence_date" value={r.next_occurrence} />
                        <button type="submit" className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-700">
                          Підтвердити
                        </button>
                      </form>
                    ) : null}
                    <form action={deleteRecurringAction}>
                      <input type="hidden" name="id" value={r.id} />
                      <button type="submit" className="text-xs text-red-600 hover:underline">Видалити</button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">Прогноз потоку ({props.forecast.month})</h2>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-[#F6F8FC] p-3">Старт: <strong>{formatMinor(props.forecast.starting_balance_minor)}</strong></div>
              <div className="rounded-xl bg-[#EEF3FF] p-3">Кінець: <strong className="text-[#1338BE]">{formatMinor(props.forecast.forecast_end_balance_minor)}</strong></div>
              <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700">План доходів: +{formatMinor(props.forecast.planned_income_minor)}</div>
              <div className="rounded-xl bg-red-50 p-3 text-red-700">План витрат: −{formatMinor(props.forecast.planned_expense_minor)}</div>
            </div>
            <div className="mt-4 divide-y divide-[#DDE4F0] text-sm">
              {props.forecast.occurrences.length === 0 ? (
                <p className="text-xs text-[#64748B]">Немає запланованих регулярних операцій у цьому місяці.</p>
              ) : (
                props.forecast.occurrences.map((o, i) => (
                  <div key={`${o.recurring_id}-${o.occurrence_date}-${i}`} className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-medium">{o.note || catMap.get(o.category_id)?.name || 'Платіж'}</span>
                      <span className="ml-2 text-xs text-[#64748B]">
                        {o.occurrence_date} {o.overdue ? '(прострочено)' : ''}
                      </span>
                    </div>
                    <span className={o.kind === 'income' ? 'font-semibold text-emerald-600' : 'font-semibold text-red-600'}>
                      {o.kind === 'income' ? '+' : '−'}{formatMinor(o.amount_minor)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      ) : null}

      {/* SINKING FUNDS */}
      {tab === 'funds' ? (
        <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
          <h2 className="text-base font-semibold text-[#0B1220]">Цілі накопичень</h2>
          <ActionFeedback state={fundState} />
          <ActionFeedback state={contribState} />
          <form action={fundAction} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-4">
            <input name="name" required placeholder="Назва цілі (напр. Подушка)" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
            <input name="target" required inputMode="decimal" placeholder="Ціль, ₴" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
            <input name="target_date" type="date" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
            <button type="submit" disabled={fundPending} className="rounded-xl bg-[#1338BE] px-4 py-2 text-sm font-semibold text-white">
              Створити ціль
            </button>
          </form>
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            {props.funds.map((f) => (
              <div key={f.id} className="rounded-xl border border-[#DDE4F0] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#0B1220]">{f.name}</div>
                    <div className="text-xs text-[#64748B]">
                      {formatMinor(f.saved_minor)} / {formatMinor(f.target_minor)} ({f.percent}%)
                      {f.target_date ? ` · до ${f.target_date}` : ''}
                    </div>
                  </div>
                  <form action={deleteSinkingFundAction}>
                    <input type="hidden" name="id" value={f.id} />
                    <button type="submit" className="text-xs text-red-600 hover:underline">Видалити</button>
                  </form>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EDF1FA]">
                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, Math.max(0, f.percent))}%` }} />
                </div>
                <form action={contribAction} className="mt-3 flex flex-wrap gap-2">
                  <input type="hidden" name="fund_id" value={f.id} />
                  <input type="hidden" name="occurred_on" value={props.today} />
                  <input name="amount" required inputMode="decimal" placeholder="+/- сума, ₴" className="w-32 rounded-lg border border-[#C5D1E5] px-2.5 py-1 text-xs" />
                  <button type="submit" disabled={contribPending} className="rounded-lg bg-[#0F172A] px-3 py-1 text-xs font-medium text-white">
                    Записати внесок
                  </button>
                </form>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* ASSETS & NET WORTH */}
      {tab === 'assets' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">Майно</h2>
            <ActionFeedback state={assetState} />
            <ActionFeedback state={valState} />
            <form action={assetAction} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input name="name" required placeholder="Назва активу" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
              <select name="type" className="rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm">
                <option value="property">Нерухомість</option>
                <option value="investment">Інвестиції</option>
                <option value="vehicle">Транспорт</option>
                <option value="other">Інше</option>
              </select>
              <input name="value" required inputMode="decimal" placeholder="Поточна вартість, ₴" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
              <input name="acquired_on" type="date" required defaultValue={props.today} className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
              <button type="submit" disabled={assetPending} className="rounded-xl bg-[#1338BE] px-4 py-2 text-sm font-semibold text-white sm:col-span-2">
                Додати актив
              </button>
            </form>
            <div className="mt-4 space-y-3">
              {props.assets.map((a) => (
                <div key={a.id} className="rounded-xl border border-[#DDE4F0] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-[#0B1220]">{a.name}</div>
                      <div className="text-xs text-[#64748B]">{ASSET_LABELS[a.type] ?? a.type} · з {a.acquired_on}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold">{formatMinor(a.current_value_minor)}</span>
                      <form action={deleteAssetAction}>
                        <input type="hidden" name="id" value={a.id} />
                        <button type="submit" className="text-xs text-red-600 hover:underline">Видалити</button>
                      </form>
                    </div>
                  </div>
                  <form action={valAction} className="mt-2 flex gap-2">
                    <input type="hidden" name="asset_id" value={a.id} />
                    <input type="hidden" name="valued_on" value={props.today} />
                    <input name="value" required inputMode="decimal" placeholder="Нова оцінка, ₴" className="w-36 rounded-lg border border-[#C5D1E5] px-2.5 py-1 text-xs" />
                    <button type="submit" disabled={valPending} className="rounded-lg bg-[#0F172A] px-3 py-1 text-xs font-medium text-white">
                      Оновити оцінку
                    </button>
                  </form>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">Історія Net Worth (6 місяців)</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#DDE4F0] text-[#64748B]">
                  <tr>
                    <th className="py-2">Місяць</th>
                    <th className="py-2 text-right">Ліквідні</th>
                    <th className="py-2 text-right">Активи</th>
                    <th className="py-2 text-right">Борги</th>
                    <th className="py-2 text-right">Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDE4F0]">
                  {props.netWorth.series.map((pt) => (
                    <tr key={pt.month}>
                      <td className="py-2 font-medium">{pt.month}</td>
                      <td className="py-2 text-right">{formatMinor(pt.liquid_minor)}</td>
                      <td className="py-2 text-right">{formatMinor(pt.assets_minor)}</td>
                      <td className="py-2 text-right text-red-600">{formatMinor(pt.debts_minor)}</td>
                      <td className="py-2 text-right font-semibold text-[#1338BE]">{formatMinor(pt.net_minor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}

      {/* ANALYTICS */}
      {tab === 'analytics' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">За категоріями ({props.month})</h2>
            <div className="mt-3 divide-y divide-[#DDE4F0] text-sm">
              {props.analyticsByCategory.length === 0 ? (
                <p className="text-xs text-[#64748B]">Немає даних за цей місяць.</p>
              ) : (
                props.analyticsByCategory.map((item) => (
                  <div key={item.category_id} className="flex items-center justify-between py-2">
                    <span>{item.category_name} <span className="text-xs text-[#64748B]">({item.kind === 'income' ? 'дохід' : 'витрата'})</span></span>
                    <span className={item.kind === 'income' ? 'font-semibold text-emerald-600' : 'font-semibold text-red-600'}>
                      {formatMinor(item.total_minor)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">Тренд по місяцях (6 міс.)</h2>
            <div className="mt-3 divide-y divide-[#DDE4F0] text-sm">
              {props.analyticsByMonth.length === 0 ? (
                <p className="text-xs text-[#64748B]">Немає даних за період.</p>
              ) : (
                props.analyticsByMonth.map((m) => (
                  <div key={m.month} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="font-medium">{m.month}</span>
                    <span className="text-xs text-emerald-600">+{formatMinor(m.income_minor)}</span>
                    <span className="text-xs text-red-600">−{formatMinor(m.expense_minor)}</span>
                    <span className="font-semibold text-[#1338BE]">{formatMinor(m.net_minor)}</span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function KpiCard({ label, value, tone }: { label: string; value: string; tone?: 'positive' }) {
  return (
    <div className="min-w-0">
      <dt className={`${rhythm.muted} text-xs font-medium`}>{label}</dt>
      <dd className={`mt-1 break-words text-lg font-semibold tracking-tight ${tone === 'positive' ? 'text-[var(--life-positive)]' : ''}`}>{value}</dd>
    </div>
  );
}

function RecurringForm({ accounts, today, expenses, incomes }: {
  accounts: LifeAccountRow[];
  today: string;
  expenses: ExpenseOption[];
  incomes: ExpenseOption[];
}) {
  const [draft, setDraft] = useState({
    kind: 'expense', amount: '', account: accounts[0].id, category: '', custom: '',
    frequency: 'monthly', date: today, note: '',
  });
  const choices = draft.kind === 'expense' ? expenses : incomes;
  const selected = choices.find(item => expenseId(item) === draft.category);
  const custom = draft.category === 'custom';
  const request = useRef<{ key: string; id: string; categoryId: string } | null>(null);
  const [state, submit, pending] = useActionState(async (previous: FinanceActionState, data: FormData) => {
    if (!selected && !custom) return { error: 'Обери категорію платежу.' };
    const name = custom ? draft.custom.trim() : selected?.name;
    if (!name) return { error: 'Введи назву категорії.' };
    const key = JSON.stringify(draft);
    if (request.current?.key !== key) {
      request.current = { key, id: generateClientUuid(), categoryId: selected?.id ?? generateClientUuid() };
    }
    data.set('id', request.current.id);
    data.set('category_id', request.current.categoryId);
    if (!selected?.id) data.set('new_category', name);
    try {
      const result = await createRecurringAction(previous, data);
      if (result.ok) {
        request.current = null;
        setDraft(current => ({ ...current, amount: '', category: '', custom: '', note: '' }));
      }
      return result;
    } catch {
      return { error: 'Немає підтвердження. Перевір список шаблонів або повтори спробу.' };
    }
  }, INITIAL);
  const field = 'min-w-0 w-full rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm';
  return <>
    <ActionFeedback state={state} />
    <form onSubmit={event => {
      event.preventDefault();
      if (pending) return;
      const fields = new FormData(event.currentTarget);
      startTransition(() => submit(fields));
    }}>
      <fieldset disabled={pending} className="mt-3 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
        <select aria-label="Тип платежу" name="kind" value={draft.kind} className={field}
          onChange={e => setDraft({ ...draft, kind: e.target.value, category: '', custom: '' })}>
          <option value="expense">Витрата</option>
          <option value="income">Дохід</option>
        </select>
        <input aria-label="Сума, ₴" name="amount" required inputMode="decimal" placeholder="Сума, ₴" className={field}
          value={draft.amount} onChange={e => setDraft({ ...draft, amount: e.target.value })} />
        <select aria-label="Рахунок" name="account_id" required className={field} value={draft.account}
          onChange={e => setDraft({ ...draft, account: e.target.value })}>
          {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <select aria-label="Категорія платежу" name="category_id" required className={field}
          value={custom || selected ? draft.category : ''} onChange={e => setDraft({ ...draft, category: e.target.value })}>
          <option value="" disabled>Обери категорію</option>
          {choices.map(item => <option key={expenseId(item)} value={expenseId(item)}>{item.name}</option>)}
          <option value="custom">Своя категорія…</option>
        </select>
        {custom && <input aria-label="Назва категорії" placeholder="Назва категорії" required maxLength={120}
          className={field + ' sm:col-span-2'} value={draft.custom} onChange={e => setDraft({ ...draft, custom: e.target.value })} />}
        <select aria-label="Періодичність" name="freq" className={field} value={draft.frequency}
          onChange={e => setDraft({ ...draft, frequency: e.target.value })}>
          <option value="monthly">Щомісяця</option>
          <option value="weekly">Щотижня</option>
          <option value="yearly">Щороку</option>
        </select>
        <input aria-label="Перший платіж" name="anchor_date" type="date" required className={field}
          value={draft.date} onChange={e => setDraft({ ...draft, date: e.target.value })} />
        <input aria-label="Назва або опис" name="note" placeholder="Назва або опис" maxLength={500}
          className={field + ' sm:col-span-2'} value={draft.note} onChange={e => setDraft({ ...draft, note: e.target.value })} />
        <button type="submit" className="rounded-xl bg-[#1338BE] px-4 py-2 text-sm font-semibold text-white sm:col-span-2">
          {pending ? 'Зберігаю…' : 'Додати шаблон'}
        </button>
      </fieldset>
    </form>
  </>;
}

function ActionFeedback({ state }: { state: FinanceActionState }) {
  if (state.error) {
    return <p role="alert" className={`${rhythm.notice} mt-2 text-sm`} data-tone="error">{state.error}</p>;
  }
  if (state.ok && state.message) {
    return <p role="status" className={`${rhythm.notice} mt-2 text-sm`} data-tone="positive">{state.message}</p>;
  }
  return null;
}
