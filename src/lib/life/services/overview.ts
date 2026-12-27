import type { LifeSupabase } from '@/lib/life/supabase/server';
import { listAccounts, listCategories, listAllTransactionsRaw } from './finance';
import { listDebts } from './debts';
import { overview } from '../domain/overview';

export async function walletForDay(db:LifeSupabase, userId:string, date:string) {
  const [accounts,categories,txs,debts] = await Promise.all([
    listAccounts(db,userId),listCategories(db,userId),listAllTransactionsRaw(db,userId),listDebts(db,userId,{asOf:date}),
  ]);
  return overview(date,accounts,categories,txs,debts);
}
