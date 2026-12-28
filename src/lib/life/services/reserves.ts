import { z } from 'zod';
import { LifeApiError } from '../api/response';
import type { LifeSupabase } from '../supabase/server';
import { budgetSchema, forecastBudget } from '../domain/budget';
import { listAccountsWithBalances } from './finance';

export async function loadReserves(db: LifeSupabase, uid: string, today: string) {
  const [{ revision, ...plan }, accounts] = await Promise.all([
    loadBudgetDraft(db,uid),
    listAccountsWithBalances(db,uid,today),
  ]);
  const liquid = accounts.reduce((sum,a) => sum + a.balance_minor, 0);
  return {...plan, revision, ...forecastBudget(plan,liquid,today)};
}

export async function loadBudgetDraft(db: LifeSupabase, uid: string) {
  const row = await db.from('life_budget_plans').select('body,revision').eq('user_id',uid).maybeSingle();
  if (row.error) throw row.error;
  const plan = budgetSchema.parse(row.data?.body ?? {days:30,items:[]});
  return {...plan, revision:Number(row.data?.revision ?? 0)};
}

const inputSchema = budgetSchema.extend({revision:z.number().int().min(0).max(2147483646)});
export async function saveReserves(db: LifeSupabase, uid: string, input: unknown) {
  const {revision,...body} = inputSchema.parse(input);
  const row = {body,revision:revision+1};
  const query = revision === 0
    ? db.from('life_budget_plans').insert({...row,user_id:uid})
    : db.from('life_budget_plans').update(row).eq('user_id',uid).eq('revision',revision);
  const {data,error} = await query.select('revision').maybeSingle();
  if (error && error.code !== '23505') throw error;
  if (!data) throw new LifeApiError('STALE_BUDGET','Бюджет змінився. Онови його й повтори зміни.',409);
  return {revision:row.revision};
}
