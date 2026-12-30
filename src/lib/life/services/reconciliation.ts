import { z } from 'zod';
import type { LifeSupabase } from '../supabase/server';
import { LifeApiError } from '../api/response';

const reconciliation = z.object({
  id:z.uuid(), account_id:z.uuid(), quoted_minor:z.number().int(),
  actual_minor:z.number().int().nonnegative(), confirmed:z.literal(true),
}).strict();

export async function reconcileCash(db:LifeSupabase, input:unknown) {
  const value=reconciliation.parse(input);
  const {data,error}=await db.rpc('life_reconcile_cash_v1',{
    request_id:value.id, pocket_id:value.account_id, quoted_minor:value.quoted_minor,
    counted_minor:value.actual_minor,
  });
  if(error) {
    if (error.message?.startsWith('RECONCILE_')) {
      throw new LifeApiError('CONFLICT','Перевір готівковий рахунок і онови залишок перед повторною звіркою.',409);
    }
    throw error;
  }
  return {id:data as string|null};
}
