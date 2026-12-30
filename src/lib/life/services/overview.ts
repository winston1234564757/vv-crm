import type { LifeSupabase } from '@/lib/life/supabase/server';
import { listAccounts, listCategories, listAllTransactionsRaw } from './finance';
import { listDebts } from './debts';
import { overview } from '../domain/overview';

export async function walletForDay(db:LifeSupabase, userId:string, date:string) {
  const [accounts,categories,txs,debts,linked] = await Promise.all([
    listAccounts(db,userId),
    listCategories(db,userId),
    listAllTransactionsRaw(db,userId),
    listDebts(db,userId,{asOf:date}),
    db.from('life_debt_payments').select('transaction_id').eq('user_id',userId).is('deleted_at',null).not('transaction_id','is',null),
  ]);
  const linkedIds = new Set((linked.data ?? []).map((row) => String(row.transaction_id)));
  return overview(date,accounts,categories,txs,debts,linkedIds);
}
