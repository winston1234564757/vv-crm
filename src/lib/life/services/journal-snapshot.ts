import type {LifeSupabase} from '../supabase/server';
import {planSchema,emptyPlan} from '../domain/plan';
import {singleExpense,type JournalExpenses} from '../domain/journal';
import {cache} from 'react';
// Only confirmed transactions are facts. Never write amounts or payment flags into plan JSON.
export async function journalExpenses(db:LifeSupabase, uid:string, body:ReturnType<typeof planSchema.parse>):Promise<JournalExpenses|null> {
  const ids = (body.journal ?? []).filter(row=>singleExpense(row.kind)).map(row=>row.id);
  const expenses: JournalExpenses = {};
  try {
    for (let offset=0; offset<ids.length; offset+=50) {
      const {data,error}=await db.from('life_transactions').select('id,amount_minor,occurred_on,kind,deleted_at')
        .eq('user_id',uid).in('id',ids.slice(offset,offset+50));
      if (error || !data) return null;
      for (const row of data) {
        const voided = !!row.deleted_at || row.kind!=='expense';
        expenses[row.id] = {voided, day: row.occurred_on, amount: voided ? 0 : Number(row.amount_minor)};
      }
    }
    return expenses;
  } catch {
    return null;
  }
}

// Request-scoped cache for the authenticated shell and the current page.
export const planSnapshot = cache(async (db:LifeSupabase,uid:string) => {
  const {data,error}=await db.from('life_plans').select('body,revision').eq('user_id',uid).maybeSingle();
  if(error) throw error;
  return {revision:data?.revision ?? 0,body:planSchema.parse(data?.body ?? emptyPlan)};
});
