import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import type { LifeSupabase } from '../supabase/server';
import { LifeApiError } from '../api/response';

const inputSchema = z.object({
  source_id: z.uuid(),
  account_id: z.uuid(),
  category_id: z.uuid(),
}).strict();

function serverClient(): LifeSupabase {
  // The new RPC and columns are applied before regenerating shared DB types.
  return createAdminClient() as unknown as LifeSupabase;
}

export async function pendingPayouts(_db: LifeSupabase, userId: string) {
  const {data,error} = await serverClient().rpc('life_pending_crm_payouts',{beneficiary_id:userId});
  if (error) throw error;
  return (data ?? []) as {id:string;date:string;amount_minor:number;method:string|null}[];
}

export async function confirmPayout(userId: string, input: unknown) {
  const {source_id,account_id,category_id} = inputSchema.parse(input);
  const {data,error} = await serverClient().rpc('life_confirm_crm_payout',{
    source_id, beneficiary_id:userId, destination_id:account_id, income_category_id:category_id,
  });
  if (error?.message.startsWith('PAYOUT_')) {
    throw new LifeApiError('PAYOUT_UNAVAILABLE','Перевір виплату, власний рахунок і категорію доходу.',409);
  }
  if (error) throw error;
  return {id:data as string};
}
