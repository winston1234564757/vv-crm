import { z } from 'zod';
import { LifeApiError } from '../api/response';
import type { LifeSupabase } from '../supabase/server';
import { budgetSchema, forecastBudget, summarizeFreeMoney } from '../domain/budget';
import { listAccountsWithBalances, listSinkingFundsWithProgress,listRecurring } from './finance';
import {nextRecurringDate,type LifeRecurringRow} from '../domain/finance';
import {planSnapshot,journalExpenses} from './journal-snapshot';
import {addDaysIso} from '../domain/recurrence';
import {cache} from 'react';

async function plannedEntries(db:LifeSupabase,uid:string){
  const {body}=await planSnapshot(db,uid);
  const journal=(body.journal??[]).filter(e=>!e.archived&&e.detail?.reserve&&e.estimate&&e.due);
  if(!journal.length)return [];
  const payments=await journalExpenses(db,uid,{...body,journal});
  if(!payments)throw new LifeApiError('PAYMENTS_UNAVAILABLE','Не вдалося звірити оплату з журналом.',503);
  return journal.filter(e=>!payments[e.id]||payments[e.id].voided)
    .map(e=>({id:e.id,title:e.title,due:e.estimate!,date:e.due})).sort((a,b)=>a.date.localeCompare(b.date));
}

type CalendarRow={id:string;date:string;title:string;amount:number;income:boolean;source:'manual'|'journal'|'recurring'};

export function calendarRows(plan:z.infer<typeof budgetSchema>,journal:CalendarRow[],recurring:LifeRecurringRow[]|null,through:string){
  const rows:CalendarRow[]=plan.items.filter(e=>e.date<=through).map(e=>({
    id:e.id,date:e.date,title:e.title,amount:e.due,income:false,source:'manual',
  }));
  rows.push(...journal.filter(e=>e.date<=through));
  let complete=recurring!==null;
  for(const t of recurring??[]){
    if(!t.active||t.deleted_at)continue;
    let date=t.next_occurrence;
    let count=0;
    while(date<=through&&(!t.end_date||date<=t.end_date)){
      if(++count>1000){complete=false;break}
      rows.push({id:t.id,date,title:t.note?.trim()||(t.kind==='income'?'Регулярний дохід':'Регулярна витрата'),
        amount:t.amount_minor,income:t.kind==='income',source:'recurring'});
      const next=nextRecurringDate(date,t.anchor_date,t.freq,t.interval);
      if(next<=date){complete=false;break}
      date=next;
    }
  }
  rows.sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title,'uk'));
  const selected=new Set(plan.occurrences);
  const commitments=rows.filter(e=>e.source==='recurring'&&!e.income&&selected.has(e.id+'/'+e.date))
    .map(e=>({id:e.id+'/'+e.date,title:e.title,date:e.date,due:e.amount}));
  if(selected.size&&!complete)throw new LifeApiError('PAYMENTS_UNAVAILABLE','Не вдалося звірити регулярні платежі.',503);
  return {events:rows.slice(0,600),complete:complete&&rows.length<=600,commitments};
}

export const loadReserves=cache(async (db: LifeSupabase, uid: string, today: string)=>{
  const [{ revision, ...plan }, accounts, funds, linked,recurring] = await Promise.all([
    loadBudgetDraft(db,uid),
    listAccountsWithBalances(db,uid,today,true),
    listSinkingFundsWithProgress(db, uid, today).catch(() => null),
    plannedEntries(db,uid),
    listRecurring(db,uid).catch(()=>null),
  ]);
  const liquid = accounts.reduce((sum,a) => sum + a.balance_minor, 0);
  const activeFunds = funds?.filter((fund) => !fund.archived_at) ?? null;
  const journalItems=linked.filter(e=>!plan.items.some(item=>item.id===e.id));
  const calendar=calendarRows(plan,journalItems.map(e=>({id:e.id,title:e.title,date:e.date,amount:e.due,
    income:false,source:'journal'})),recurring,addDaysIso(today,plan.days-1));
  const effective={...plan,items:[...plan.items,...journalItems,...calendar.commitments]};
  const forecast = forecastBudget(effective, liquid, today);
  const hasAccounts = accounts.length > 0;
  const hasForecast = hasAccounts && effective.items.length > 0;
  return {
    ...plan,
    revision,
    ...forecast,
    ...summarizeFreeMoney(effective, accounts.length ? liquid : null, today, activeFunds),
    journalItems,
    calendar,
    hasAccounts,
    widgetSnapshot: {
      balanceMinor: hasAccounts ? liquid : null,
      forecastMinor: hasForecast ? forecast.free : null,
      forecastThrough: hasForecast ? forecast.through : null,
      updatedAt: new Date().toISOString(),
    },
    funds: activeFunds?.map(({id, name}) => ({id, name})) ?? [],
  };
});

export async function loadBudgetDraft(db: LifeSupabase, uid: string) {
  const row = await db.from('life_budget_plans').select('body,revision').eq('user_id',uid).maybeSingle();
  if (row.error) throw row.error;
  const plan = budgetSchema.parse(row.data?.body ?? {days:30,items:[]});
  return {...plan, revision:Number(row.data?.revision ?? 0)};
}

const inputSchema = budgetSchema.extend({revision:z.number().int().min(0).max(2147483646)});
export async function saveReserves(db: LifeSupabase, uid: string, input: unknown) {
  const {revision,...body} = inputSchema.parse(input);
  // Older Android clients omit fundId. Preserve links for unchanged item IDs.
  if (revision > 0 && (body.occurrences===undefined||body.items.some((item) => item.fundId === undefined))) {
    const previous = await loadBudgetDraft(db, uid);
    if (previous.revision === revision) {
      body.occurrences??=previous.occurrences;
      const links = new Map(previous.items.map(({id, fundId}) => [id, fundId]));
      body.items = body.items.map((item) => item.fundId === undefined
        ? {...item, fundId: links.get(item.id)} : item);
    }
  }
  const row = {body,revision:revision+1};
  const query = revision === 0
    ? db.from('life_budget_plans').insert({...row,user_id:uid})
    : db.from('life_budget_plans').update(row).eq('user_id',uid).eq('revision',revision);
  const {data,error} = await query.select('revision').maybeSingle();
  if (error && error.code !== '23505') throw error;
  if (!data) throw new LifeApiError('STALE_BUDGET','Бюджет змінився. Онови його й повтори зміни.',409);
  return {revision:row.revision};
}
