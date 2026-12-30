import { monthlyCharge, type DebtDeadline } from './debts';
import { expenseOptions, incomeOptions } from './expense-options';
import { computeAccountBalances, type LifeAccountRow, type LifeCategoryRow, type LifeTransactionRow } from './finance';
import { addDaysIso } from './recurrence';
import { repeatPurchases } from './week';

type Account = Pick<LifeAccountRow, 'id'|'name'|'opening_balance_minor'|'archived_at'|'deleted_at'|'corrections'> & {type?:string};
type Tx = Pick<LifeTransactionRow, 'account_id'|'to_account_id'|'category_id'|'occurred_on'|'deleted_at'|'note'|'amount_minor'|'kind'> & {
  id?: string;
  crm_payout_id?: string | null;
};
type Debt = {id:string;counterparty:string;direction:string;principal_minor:number;remaining_minor:number;
  updated_at?:string; deadline?:DebtDeadline;
  payment_day?:number|null;interest_today?:number;interest_days?:number;last_payment?:string;
  due_date:string|null;minimum_payment_minor:number|null;interest_rate_bps:number|null};

export function overview(
  date:string,
  rows:Account[],
  categories:LifeCategoryRow[],
  transactions:Tx[],
  entries:Debt[],
  linkedPaymentIds: ReadonlySet<string> = new Set(),
) {
  const balances = computeAccountBalances(rows,transactions,date);
  const accounts = rows.filter(a => !a.archived_at && !a.deleted_at)
    .map(a => ({ id:a.id, name:a.name, balance:balances[a.id], ...(a.type==='cash'&&a.corrections?{cash:true}:{}) }));
  const names = new Map(rows.map(a => [a.id,a.name]));
  const labels = new Map(categories.map(c => [c.id,c.name]));
  const days = Array.from({length:7},(_,i) => addDaysIso(date,i-6));
  const week = days.map(() => 0);
  const posted = transactions.filter(t => !t.deleted_at && t.occurred_on <= date);
  let income=0, expense=0;
  for (const t of posted) {
    if (t.occurred_on.slice(0,7)===date.slice(0,7)) {
      if (t.kind==='expense') expense+=t.amount_minor;
      if (t.kind==='income') income+=t.amount_minor;
    }
    const day = days.indexOf(t.occurred_on);
    if (t.kind==='expense' && day>=0) week[day]+=t.amount_minor;
  }
  const debts=entries.map(d=>({id:d.id,name:d.counterparty,direction:d.direction,principal:d.principal_minor,
    deadline:d.deadline,updatedAt:d.updated_at,
    monthly:monthlyCharge(d.remaining_minor,d.interest_rate_bps),paymentDay:d.payment_day,remaining:d.remaining_minor,rate:d.interest_rate_bps,due:d.due_date,minimum:d.minimum_payment_minor,
    interest:d.interest_today,days:d.interest_days,lastPayment:d.last_payment}));
  const own=debts.filter(d=>d.direction==='owe');
  return {
    date,accounts,week,income,expense,debts,
    balance:accounts.reduce((sum,a)=>sum+a.balance,0),
    owed:own.reduce((sum,d)=>sum+d.remaining,0),
    principal:own.reduce((sum,d)=>sum+d.principal,0),
    expenseOptions: expenseOptions(categories, posted.slice(0,100).filter(t=>t.kind==='expense').map(t=>t.category_id)),
    incomeOptions: incomeOptions(categories),
    repeatPurchases: repeatPurchases(posted.slice(0,100)).filter(p =>
      accounts.some(a=>a.id===p.accountId) && categories.some(c=>c.id===p.categoryId && !c.is_system &&
        !c.archived_at && !c.deleted_at && c.kind==='expense')),
    categories:categories.filter(c=>!c.is_system && !c.archived_at && !c.deleted_at)
      .map(({id,name,kind})=>({id,name,kind})),
    recent:posted.slice(0,30).map(t=>{
      const id = t.id ?? '';
      return {
        id,
        day:t.occurred_on,
        account:names.get(t.account_id)??'Рахунок',
        toAccount:t.to_account_id ? (names.get(t.to_account_id) ?? 'Рахунок') : null,
        kind:t.kind,
        amount:t.amount_minor,
        label:t.note || labels.get(t.category_id??'') || (t.kind==='transfer'?'Переказ':'Без категорії'),
        crmPayout: Boolean(t.crm_payout_id),
        linkedPayment: id !== '' && linkedPaymentIds.has(id),
      };
    }),
  };
}
export type Wallet = ReturnType<typeof overview>;
