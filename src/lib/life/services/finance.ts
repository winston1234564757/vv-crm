import { LifeApiError } from '@/lib/life/api/response';
import { categoryKey } from '@/lib/life/domain/expense-options';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import { occurrenceId } from './occurrence';
import type { LifeSupabase } from '@/lib/life/supabase/server';
import {
  addMonthsToMonthStart,
  computeAccountBalances,
  computeAnalyticsByCategory,
  computeAnalyticsByMonth,
  computeAssetValueAsOf,
  computeBudgetLines,
  computeCashForecast,
  computeFundProgressMinor,
  computeNetWorthSeries,
  monthEndDate,
  nextRecurringDate,
  partitionLedgerByDate,
  toMonthStart,
  withRunningBalances,
  type LifeAccountRow,
  type LifeAssetRow,
  type LifeAssetValuationRow,
  type LifeBudgetRow,
  type LifeCategoryRow,
  type LifeFundContributionRow,
  type LifeRecurringRow,
  type LifeSinkingFundRow,
  type LifeTransactionRow,
  type TransactionWithRunningBalance,
} from '@/lib/life/domain/finance';
import type { LifeDebtPaymentRow, LifeDebtRow } from '@/lib/life/domain/debts';

const ACCOUNT_COLS = 'id, user_id, name, type, opening_balance_minor, color, sort_order, archived_at, created_at, updated_at, deleted_at';
const CATEGORY_COLS = 'id, user_id, name, kind, color, is_system, sort_order, archived_at, created_at, updated_at, deleted_at';
const TX_COLS = 'id, user_id, kind, amount_minor, account_id, to_account_id, category_id, occurred_on, note, recurring_id, created_at, updated_at, deleted_at, crm_payout_id';
const BUDGET_COLS = 'id, user_id, category_id, month, planned_minor, created_at, updated_at';
const RECURRING_COLS = 'id, user_id, kind, amount_minor, account_id, category_id, note, freq, interval, anchor_date, next_occurrence, end_date, active, created_at, updated_at, deleted_at';
const FUND_COLS = 'id, user_id, name, target_minor, target_date, color, archived_at, created_at, updated_at, deleted_at';
const CONTRIB_COLS = 'id, user_id, fund_id, amount_minor, occurred_on, note, created_at, updated_at, deleted_at';
const ASSET_COLS = 'id, user_id, name, type, acquired_on, note, created_at, updated_at, deleted_at';
const VAL_COLS = 'id, user_id, asset_id, valued_on, value_minor, created_at, updated_at, deleted_at';

function toInt<T extends Record<string, unknown>>(row: T, keys: (keyof T)[]): T {
  const copy = { ...row };
  for (const k of keys) {
    if (copy[k] !== null && copy[k] !== undefined) {
      copy[k] = Number(copy[k]) as T[keyof T];
    }
  }
  return copy;
}

// ---------- Accounts ----------
export async function listAccounts(supabase: LifeSupabase, userId: string, includeArchived = true, requireComplete = false) {
  const { data, error, count } = await supabase
    .from('life_accounts')
    .select(ACCOUNT_COLS, requireComplete ? { count: 'exact' } : undefined)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .order('sort_order')
    .order('created_at');
  if (error) throw error;
  if (requireComplete && count !== data?.length) throw new Error('Не вдалося отримати всі рахунки');
  const rows = ((data ?? []) as LifeAccountRow[]).map((r) => toInt(r, ['opening_balance_minor']));
  if(rows.some(row=>row.type==='cash')) {
    const result=await supabase.from('life_cash_reconciliations')
      .select('account_id,occurred_on,correction_minor',{count:'exact'})
      .eq('user_id',userId).gt('correction_minor',0).order('created_at',{ascending:false});
    // A deployment without the additive migration cannot accept adjustments.
    if(result.error && !['PGRST205','42P01'].includes(result.error.code))throw result.error;
    if(!result.error){
      if(result.count!==result.data?.length)throw new Error('Неповна історія коригувань готівки');
      for(const row of rows)if(row.type==='cash'){
        row.corrections=result.data.filter(item=>item.account_id===row.id)
          .map(item=>({occurred_on:String(item.occurred_on),correction_minor:Number(item.correction_minor)}));
      }
    }
  }
  return includeArchived ? rows : rows.filter((r) => !r.archived_at);
}

export async function listAccountsWithBalances(supabase: LifeSupabase, userId: string, asOfDate?: string, requireComplete = false) {
  const [accounts, transactions] = await Promise.all([
    listAccounts(supabase, userId, true, requireComplete),
    listAllTransactionsRaw(supabase, userId, requireComplete),
  ]);
  const balances = computeAccountBalances(accounts, transactions, asOfDate);
  return accounts.map((acc) => ({
    ...acc,
    balance_minor: balances[acc.id] ?? acc.opening_balance_minor,
  }));
}

export async function listAccountsAndTransactionsWithRunning(
  supabase: LifeSupabase,
  userId: string,
  options: { asOfDate?: string; limit?: number; requireComplete?: boolean } = {},
): Promise<{
  accounts: Array<LifeAccountRow & { balance_minor: number }>;
  transactions: TransactionWithRunningBalance<LifeTransactionRow>[];
  futureTransactions: LifeTransactionRow[];
}> {
  const requireComplete = options.requireComplete ?? false;
  const [accounts, allTransactions] = await Promise.all([
    listAccounts(supabase, userId, true, requireComplete),
    listAllTransactionsRaw(supabase, userId, requireComplete),
  ]);
  const balances = computeAccountBalances(accounts, allTransactions, options.asOfDate);
  const accountsWithBalances = accounts.map((acc) => ({
    ...acc,
    balance_minor: balances[acc.id] ?? acc.opening_balance_minor,
  }));
  const { actual, future } = options.asOfDate
    ? partitionLedgerByDate(allTransactions, options.asOfDate)
    : { actual: allTransactions, future: [] as LifeTransactionRow[] };
  const withRunning = withRunningBalances(accounts, actual);
  const transactions =
    options.limit && options.limit > 0 ? withRunning.slice(0, options.limit) : withRunning;
  return { accounts: accountsWithBalances, transactions, futureTransactions: future };
}

export async function createAccount(
  supabase: LifeSupabase,
  userId: string,
  input: { id: string; name: string; type: LifeAccountRow['type']; opening_balance_minor?: number; color?: string | null; sort_order?: number },
) {
  const { data: existing, error: exErr } = await supabase
    .from('life_accounts')
    .select(ACCOUNT_COLS)
    .eq('id', input.id)
    .maybeSingle();
  if (exErr) throw exErr;
  if (existing) {
    if (existing.user_id !== userId || existing.deleted_at) {
      throw new LifeApiError('CONFLICT', 'Рахунок з таким ідентифікатором уже існує', 409);
    }
    return { account: toInt(existing as LifeAccountRow, ['opening_balance_minor']), created: false };
  }
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_accounts')
    .insert({
      id: input.id,
      user_id: userId,
      name: input.name,
      type: input.type,
      opening_balance_minor: input.opening_balance_minor ?? 0,
      color: input.color ?? null,
      sort_order: input.sort_order ?? 0,
      created_at: now,
      updated_at: now,
    })
    .select(ACCOUNT_COLS)
    .single();
  if (error) throw error;
  return { account: toInt(data as LifeAccountRow, ['opening_balance_minor']), created: true };
}

export async function updateAccount(
  supabase: LifeSupabase,
  userId: string,
  id: string,
  input: Partial<{ name: string; type: LifeAccountRow['type']; opening_balance_minor: number; color: string | null; sort_order: number; archived: boolean }>,
) {
  const { data: cur, error: curErr } = await supabase
    .from('life_accounts')
    .select(ACCOUNT_COLS)
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (curErr) throw curErr;
  if (!cur) throw new LifeApiError('NOT_FOUND', 'Рахунок не знайдено', 404);

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if ('name' in input) patch.name = input.name;
  if ('type' in input) patch.type = input.type;
  if ('opening_balance_minor' in input) patch.opening_balance_minor = input.opening_balance_minor;
  if ('color' in input) patch.color = input.color ?? null;
  if ('sort_order' in input) patch.sort_order = input.sort_order;
  if ('archived' in input) patch.archived_at = input.archived ? (cur.archived_at ?? new Date().toISOString()) : null;

  const { data, error } = await supabase
    .from('life_accounts')
    .update(patch)
    .eq('id', id)
    .eq('user_id', userId)
    .select(ACCOUNT_COLS)
    .single();
  if (error) throw error;
  return toInt(data as LifeAccountRow, ['opening_balance_minor']);
}

export async function deleteAccount(supabase: LifeSupabase, userId: string, id: string) {
  const { data: cur, error: curErr } = await supabase
    .from('life_accounts')
    .select('id')
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (curErr) throw curErr;
  if (!cur) throw new LifeApiError('NOT_FOUND', 'Рахунок не знайдено', 404);

  const [{ count: txFrom }, { count: txTo }, { count: recCount }, { count: debtPayCount }] = await Promise.all([
    supabase.from('life_transactions').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('account_id', id).is('deleted_at', null),
    supabase.from('life_transactions').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('to_account_id', id).is('deleted_at', null),
    supabase.from('life_recurring').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('account_id', id).is('deleted_at', null),
    supabase.from('life_debt_payments').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('account_id', id).is('deleted_at', null),
  ]);
  if ((txFrom ?? 0) + (txTo ?? 0) + (recCount ?? 0) + (debtPayCount ?? 0) > 0) {
    throw new LifeApiError('ARCHIVE_REQUIRED', 'Рахунок використовується в операціях — архівуйте його замість видалення', 409);
  }
  const now = new Date().toISOString();
  const { error } = await supabase.from('life_accounts').update({ deleted_at: now, updated_at: now }).eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

// ---------- Categories ----------
export async function listCategories(supabase: LifeSupabase, userId: string, includeArchived = true) {
  const { data, error } = await supabase
    .from('life_categories')
    .select(CATEGORY_COLS)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .order('sort_order')
    .order('created_at');
  if (error) throw error;
  const rows = (data ?? []) as LifeCategoryRow[];
  return includeArchived ? rows : rows.filter((r) => !r.archived_at);
}

export async function createCategory(
  supabase: LifeSupabase,
  userId: string,
  input: { id: string; name: string; kind: LifeCategoryRow['kind']; color?: string | null; sort_order?: number },
) {
  const { data: existing, error: exErr } = await supabase
    .from('life_categories')
    .select(CATEGORY_COLS)
    .eq('id', input.id)
    .maybeSingle();
  if (exErr) throw exErr;
  if (existing) {
    if (existing.user_id !== userId || existing.deleted_at) {
      throw new LifeApiError('CONFLICT', 'Категорія з таким ідентифікатором уже існує', 409);
    }
    return { category: existing as LifeCategoryRow, created: false };
  }

  // Case-insensitive duplicate / archive guard scoped to (userId, kind)
  const targetKey = categoryKey(input.name);
  const existingByKind = (await listCategories(supabase, userId, true)).filter(
    (c) => c.kind === input.kind && categoryKey(c.name) === targetKey,
  );
  const activeMatch = existingByKind.find((c) => !c.archived_at && !c.is_system);
  if (activeMatch) {
    return { category: activeMatch, created: false };
  }
  const archivedMatch = existingByKind.find((c) => Boolean(c.archived_at));
  if (archivedMatch) {
    throw new LifeApiError(
      'CATEGORY_ARCHIVED',
      `Категорія «${archivedMatch.name}» уже є в архіві. Віднови її в «Капітал → Категорії».`,
      409,
      { category_id: archivedMatch.id },
    );
  }
  if (existingByKind.some((c) => c.is_system)) {
    throw new LifeApiError('CONFLICT', 'Така системна категорія вже існує.', 409);
  }

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_categories')
    .insert({
      id: input.id,
      user_id: userId,
      name: input.name,
      kind: input.kind,
      color: input.color ?? null,
      is_system: false,
      sort_order: input.sort_order ?? 0,
      created_at: now,
      updated_at: now,
    })
    .select(CATEGORY_COLS)
    .single();
  if (error) throw error;
  return { category: data as LifeCategoryRow, created: true };
}

export async function updateCategory(
  supabase: LifeSupabase,
  userId: string,
  id: string,
  input: Partial<{ name: string; kind: LifeCategoryRow['kind']; color: string | null; sort_order: number; archived: boolean }>,
) {
  const { data: cur, error: curErr } = await supabase
    .from('life_categories')
    .select(CATEGORY_COLS)
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (curErr) throw curErr;
  if (!cur) throw new LifeApiError('NOT_FOUND', 'Категорію не знайдено', 404);
  if (cur.is_system) {
    if ('name' in input || 'kind' in input || 'archived' in input) {
      throw new LifeApiError('CONFLICT', 'Системну категорію не можна перейменувати, змінити тип чи архівувати', 409);
    }
  }
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if ('name' in input) patch.name = input.name;
  if ('kind' in input) patch.kind = input.kind;
  if ('color' in input) patch.color = input.color ?? null;
  if ('sort_order' in input) patch.sort_order = input.sort_order;
  if ('archived' in input) patch.archived_at = input.archived ? (cur.archived_at ?? new Date().toISOString()) : null;

  const { data, error } = await supabase
    .from('life_categories')
    .update(patch)
    .eq('id', id)
    .eq('user_id', userId)
    .select(CATEGORY_COLS)
    .single();
  if (error) throw error;
  return data as LifeCategoryRow;
}

export async function deleteCategory(supabase: LifeSupabase, userId: string, id: string) {
  const { data: cur, error: curErr } = await supabase
    .from('life_categories')
    .select('id, is_system')
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (curErr) throw curErr;
  if (!cur) throw new LifeApiError('NOT_FOUND', 'Категорію не знайдено', 404);
  if (cur.is_system) {
    throw new LifeApiError('CONFLICT', 'Системну категорію не можна видалити', 409);
  }
  const [{ count: txCount }, { count: recCount }, { count: budgetCount }] = await Promise.all([
    supabase.from('life_transactions').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('category_id', id).is('deleted_at', null),
    supabase.from('life_recurring').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('category_id', id).is('deleted_at', null),
    supabase.from('life_budgets').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('category_id', id),
  ]);
  if ((txCount ?? 0) + (recCount ?? 0) + (budgetCount ?? 0) > 0) {
    throw new LifeApiError('ARCHIVE_REQUIRED', 'Категорія використовується — архівуйте її замість видалення', 409);
  }
  const now = new Date().toISOString();
  const { error } = await supabase.from('life_categories').update({ deleted_at: now, updated_at: now }).eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

// ---------- Transactions ----------
const TX_PAGE_SIZE = 1000;
const MAX_TX_PAGES = 200;

export async function listAllTransactionsRaw(
  supabase: LifeSupabase,
  userId: string,
  requireComplete = false,
): Promise<LifeTransactionRow[]> {
  const all: LifeTransactionRow[] = [];
  let expectedCount: number | null = null;

  for (let page = 0; page < MAX_TX_PAGES; page++) {
    const offset = page * TX_PAGE_SIZE;
    let q = supabase
      .from('life_transactions')
      .select(TX_COLS, requireComplete && page === 0 ? { count: 'exact' } : undefined)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('occurred_on', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    const supportsRange = typeof (q as { range?: unknown }).range === 'function';
    if (supportsRange) {
      q = q.range(offset, offset + TX_PAGE_SIZE - 1);
    }

    const { data, error, count } = await q;
    if (error) throw error;
    if (page === 0 && typeof count === 'number') {
      expectedCount = count;
    }

    const batch = ((data ?? []) as LifeTransactionRow[]).map((r) => toInt(r, ['amount_minor']));
    all.push(...batch);

    if (!supportsRange || batch.length < TX_PAGE_SIZE) break;
    if (expectedCount !== null && all.length >= expectedCount) break;
  }

  if (requireComplete && expectedCount !== null && all.length !== expectedCount) {
    throw new Error('Не вдалося отримати всі операції');
  }
  return all;
}

export async function listTransactions(
  supabase: LifeSupabase,
  userId: string,
  filters: {
    from?: string;
    to?: string;
    account_id?: string;
    category_id?: string;
    kind?: LifeTransactionRow['kind'];
    search?: string;
    limit?: number;
    offset?: number;
  } = {},
) {
  let q = supabase
    .from('life_transactions')
    .select(TX_COLS)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .order('occurred_on', { ascending: false })
    .order('created_at', { ascending: false });
  if (filters.from) q = q.gte('occurred_on', filters.from);
  if (filters.to) q = q.lte('occurred_on', filters.to);
  if (filters.account_id) q = q.or(`account_id.eq.${filters.account_id},to_account_id.eq.${filters.account_id}`);
  if (filters.category_id) q = q.eq('category_id', filters.category_id);
  if (filters.kind) q = q.eq('kind', filters.kind);
  if (filters.search) q = q.ilike('note', `%${filters.search}%`);
  const limit = Math.min(200, Math.max(1, filters.limit ?? 50));
  const offset = Math.max(0, filters.offset ?? 0);
  q = q.range(offset, offset + limit - 1);

  const { data, error } = await q;
  if (error) throw error;
  return ((data ?? []) as LifeTransactionRow[]).map((r) => toInt(r, ['amount_minor']));
}

async function assertActiveAccount(supabase: LifeSupabase, userId: string, id: string, field: string) {
  const { data, error } = await supabase
    .from('life_accounts')
    .select('id, archived_at, deleted_at')
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .is('archived_at', null)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new LifeApiError('VALIDATION_ERROR', 'Рахунок недоступний', 400, { [field]: 'Рахунок не знайдено або архівовано' });
  }
}

async function assertActiveCategoryForKind(
  supabase: LifeSupabase,
  userId: string,
  id: string,
  expectedKind: 'income' | 'expense',
) {
  const { data, error } = await supabase
    .from('life_categories')
    .select('id, kind, archived_at, deleted_at')
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .is('archived_at', null)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.kind !== expectedKind) {
    throw new LifeApiError('VALIDATION_ERROR', 'Некоректна категорія', 400, {
      category_id: 'Категорія не знайдена, архівована або не відповідає типу операції',
    });
  }
}

export async function createTransaction(
  supabase: LifeSupabase,
  userId: string,
  input: {
    id: string;
    kind: LifeTransactionRow['kind'];
    amount_minor: number;
    account_id: string;
    to_account_id?: string | null;
    category_id?: string | null;
    occurred_on: string;
    note?: string | null;
    recurring_id?: string | null;
  },
) {
  const destination = input.kind === 'transfer' ? input.to_account_id ?? null : null;
  const category = input.kind === 'transfer' ? null : input.category_id ?? null;
  async function findRetry() {
    const { data: existing, error } = await supabase
      .from('life_transactions')
      .select(TX_COLS)
      .eq('id', input.id)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    if (!existing) return null;
    const transaction = toInt(existing as LifeTransactionRow, ['amount_minor']);
    if (
      transaction.user_id !== userId || transaction.deleted_at ||
      transaction.kind !== input.kind || transaction.amount_minor !== input.amount_minor ||
      transaction.account_id !== input.account_id || transaction.to_account_id !== destination ||
      transaction.category_id !== category || transaction.occurred_on !== input.occurred_on ||
      transaction.note !== (input.note ?? null) || transaction.recurring_id !== (input.recurring_id ?? null)
    ) {
      throw new LifeApiError('CONFLICT', 'Цей запис уже змінено або видалено. Перевір історію операцій.', 409);
    }
    return { transaction, created: false };
  }
  const previous = await findRetry();
  if (previous) return previous;

  await assertActiveAccount(supabase, userId, input.account_id, 'account_id');
  if (input.kind === 'transfer') {
    if (!input.to_account_id || input.to_account_id === input.account_id) {
      throw new LifeApiError('VALIDATION_ERROR', 'Оберіть інший рахунок призначення', 400, { to_account_id: 'Некоректний рахунок призначення' });
    }
    await assertActiveAccount(supabase, userId, input.to_account_id, 'to_account_id');
  } else {
    if (!input.category_id) {
      throw new LifeApiError('VALIDATION_ERROR', 'Оберіть категорію', 400, { category_id: 'Обовʼязкове поле' });
    }
    await assertActiveCategoryForKind(supabase, userId, input.category_id, input.kind);
  }

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_transactions')
    .insert({
      id: input.id,
      user_id: userId,
      kind: input.kind,
      amount_minor: input.amount_minor,
      account_id: input.account_id,
      to_account_id: destination,
      category_id: category,
      occurred_on: input.occurred_on,
      note: input.note ?? null,
      recurring_id: input.recurring_id ?? null,
      created_at: now,
      updated_at: now,
    })
    .select(TX_COLS)
    .single();
  if (error?.code === '23505') {
    const concurrent = await findRetry();
    if (concurrent) return concurrent;
  }
  if (error) throw error;
  return { transaction: toInt(data as LifeTransactionRow, ['amount_minor']), created: true };
}

export async function updateTransaction(
  supabase: LifeSupabase,
  userId: string,
  id: string,
  input: Partial<{
    kind: LifeTransactionRow['kind'];
    amount_minor: number;
    account_id: string;
    to_account_id: string | null;
    category_id: string | null;
    occurred_on: string;
    note: string | null;
  }>,
) {
  const { data: cur, error: curErr } = await supabase
    .from('life_transactions')
    .select(TX_COLS)
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (curErr) throw curErr;
  if (!cur) throw new LifeApiError('NOT_FOUND', 'Транзакцію не знайдено', 404);

  if (cur.crm_payout_id) {
    throw new LifeApiError('CRM_PAYOUT_READ_ONLY', 'Зміни цю виплату в CRM.',409);
  }
  const nextKind = input.kind ?? cur.kind;
  const nextAccount = input.account_id ?? cur.account_id;
  const nextTo = 'to_account_id' in input ? input.to_account_id : cur.to_account_id;
  const nextCat = 'category_id' in input ? input.category_id : cur.category_id;

  if (nextAccount !== cur.account_id) {
    await assertActiveAccount(supabase, userId, nextAccount, 'account_id');
  }
  if (nextKind === 'transfer') {
    if (!nextTo || nextTo === nextAccount) {
      throw new LifeApiError('VALIDATION_ERROR', 'Оберіть інший рахунок призначення', 400, { to_account_id: 'Некоректний рахунок призначення' });
    }
    if (nextTo !== cur.to_account_id) {
      await assertActiveAccount(supabase, userId, nextTo, 'to_account_id');
    }
  } else {
    if (!nextCat) {
      throw new LifeApiError('VALIDATION_ERROR', 'Оберіть категорію', 400, { category_id: 'Обовʼязкове поле' });
    }
    if (nextCat !== cur.category_id || nextKind !== cur.kind) {
      await assertActiveCategoryForKind(supabase, userId, nextCat, nextKind);
    }
  }

  const patch: Record<string, unknown> = {
    kind: nextKind,
    account_id: nextAccount,
    to_account_id: nextKind === 'transfer' ? nextTo : null,
    category_id: nextKind === 'transfer' ? null : nextCat,
    updated_at: new Date().toISOString(),
  };
  if ('amount_minor' in input) patch.amount_minor = input.amount_minor;
  if ('occurred_on' in input) patch.occurred_on = input.occurred_on;
  if ('note' in input) patch.note = input.note ?? null;

  const { data, error } = await supabase
    .from('life_transactions')
    .update(patch)
    .eq('id', id)
    .eq('user_id', userId)
    .select(TX_COLS)
    .single();
  if (error?.message === 'LINKED_PAYMENT') {
    throw new LifeApiError('LINKED_PAYMENT', 'Змінюй або скасовуй цей платіж у розділі «Борги».', 409);
  }
  if (error) throw error;
  return toInt(data as LifeTransactionRow, ['amount_minor']);
}

export async function deleteTransaction(supabase: LifeSupabase, userId: string, id: string) {
  const { data: cur, error: curErr } = await supabase
    .from('life_transactions')
    .select('id,crm_payout_id')
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (curErr) throw curErr;
  if (!cur) throw new LifeApiError('NOT_FOUND', 'Транзакцію не знайдено', 404);
  if (cur.crm_payout_id) {
    throw new LifeApiError('CRM_PAYOUT_READ_ONLY', 'Скасуй цю виплату в CRM.',409);
  }
  const now = new Date().toISOString();
  const { error } = await supabase.from('life_transactions').update({ deleted_at: now, updated_at: now }).eq('id', id).eq('user_id', userId);
  if (error?.message === 'LINKED_PAYMENT') {
    throw new LifeApiError('LINKED_PAYMENT', 'Скасовуй цей платіж у розділі «Борги».', 409);
  }
  if (error) throw error;
}

// ---------- Budgets ----------
export async function getBudgetsForMonth(
  supabase: LifeSupabase,
  userId: string,
  month: string,
  asOfDate?: string,
) {
  const start = toMonthStart(month);
  const [categories, budgetsRes, txs] = await Promise.all([
    listCategories(supabase, userId, true),
    supabase.from('life_budgets').select(BUDGET_COLS).eq('user_id', userId).eq('month', start),
    listAllTransactionsRaw(supabase, userId),
  ]);
  if (budgetsRes.error) throw budgetsRes.error;
  const budgets = ((budgetsRes.data ?? []) as LifeBudgetRow[]).map((r) => toInt(r, ['planned_minor']));
  return {
    month: start.slice(0, 7),
    ...computeBudgetLines(categories, budgets, txs, start, asOfDate),
  };
}

export async function upsertBudget(
  supabase: LifeSupabase,
  userId: string,
  input: { id?: string; category_id: string; month: string; planned_minor: number },
) {
  const start = toMonthStart(input.month);
  const { data: cat, error: catErr } = await supabase
    .from('life_categories')
    .select('id, kind')
    .eq('id', input.category_id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (catErr) throw catErr;
  if (!cat || cat.kind !== 'expense') {
    throw new LifeApiError('VALIDATION_ERROR', 'Бюджетувати можна лише категорії витрат', 400, { category_id: 'Оберіть категорію витрат' });
  }
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_budgets')
    .upsert(
      {
        id: input.id ?? crypto.randomUUID(),
        user_id: userId,
        category_id: input.category_id,
        month: start,
        planned_minor: input.planned_minor,
        updated_at: now,
      },
      { onConflict: 'user_id,category_id,month' },
    )
    .select(BUDGET_COLS)
    .single();
  if (error) throw error;
  return toInt(data as LifeBudgetRow, ['planned_minor']);
}

export async function deleteBudget(supabase: LifeSupabase, userId: string, categoryId: string, month: string) {
  const start = toMonthStart(month);
  const { error } = await supabase
    .from('life_budgets')
    .delete()
    .eq('user_id', userId)
    .eq('category_id', categoryId)
    .eq('month', start);
  if (error) throw error;
}

// ---------- Recurring ----------
export async function listRecurring(supabase: LifeSupabase, userId: string): Promise<LifeRecurringRow[]> {
  const { data, error } = await supabase
    .from('life_recurring')
    .select(RECURRING_COLS)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .order('active', { ascending: false })
    .order('next_occurrence');
  if (error) throw error;
  return ((data ?? []) as LifeRecurringRow[]).map((r) => toInt(r, ['amount_minor', 'interval']));
}

export async function createRecurring(
  supabase: LifeSupabase,
  userId: string,
  input: {
    id: string;
    kind: 'income' | 'expense';
    amount_minor: number;
    account_id: string;
    category_id: string;
    note?: string | null;
    freq: LifeRecurringRow['freq'];
    interval?: number;
    anchor_date: string;
    next_occurrence?: string;
    end_date?: string | null;
  },
  newCategoryName?: string,
) {
  await assertActiveAccount(supabase, userId, input.account_id, 'account_id');
  const categories = (await listCategories(supabase, userId)).filter(c => c.kind === input.kind);
  const matches = newCategoryName
    ? categories.filter(c => categoryKey(c.name) === categoryKey(newCategoryName))
    : categories.filter(c => c.id === input.category_id);
  let category = matches.find(c => !c.archived_at && !c.is_system);
  if (!category && newCategoryName && !matches.length) {
    const result = await createCategory(supabase, userId, {
      id: input.category_id, kind: input.kind, name: newCategoryName,
    });
    category = result.category;
  }
  if (!category || category.is_system || category.archived_at || category.kind !== input.kind ||
      (newCategoryName && categoryKey(category.name) !== categoryKey(newCategoryName))) {
    const archivedMatch = matches.find((c) => Boolean(c.archived_at));
    throw new LifeApiError(
      'VALIDATION_ERROR',
      archivedMatch
        ? `Категорія «${archivedMatch.name}» в архіві. Обери іншу або віднови її в «Капітал → Категорії».`
        : 'Категорія недоступна. Обери іншу або віднови її в «Капітал → Категорії».',
      400,
      archivedMatch ? { category_id: archivedMatch.id } : undefined,
    );
  }
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_recurring')
    .insert({
      id: input.id,
      user_id: userId,
      kind: input.kind,
      amount_minor: input.amount_minor,
      account_id: input.account_id,
      category_id: category.id,
      note: input.note ?? null,
      freq: input.freq,
      interval: input.interval ?? 1,
      anchor_date: input.anchor_date,
      next_occurrence: input.next_occurrence ?? input.anchor_date,
      end_date: input.end_date ?? null,
      active: true,
      created_at: now,
      updated_at: now,
    })
    .select(RECURRING_COLS)
    .single();
  if (error?.code === '23505') {
    // A response can be lost after the insert. Never overwrite a schedule on retry.
    const { data: saved, error: readError } = await supabase.from('life_recurring')
      .select(RECURRING_COLS).eq('user_id', userId).eq('id', input.id).is('deleted_at', null).maybeSingle();
    if (readError) throw readError;
    const row = saved && toInt(saved as LifeRecurringRow, ['amount_minor', 'interval']);
    if (row && row.kind === input.kind && row.amount_minor === input.amount_minor &&
        row.account_id === input.account_id && row.category_id === category.id &&
        row.note === (input.note ?? null) && row.freq === input.freq && row.interval === (input.interval ?? 1) &&
        row.anchor_date === input.anchor_date && row.end_date === (input.end_date ?? null)) {
      return row;
    }
    throw new LifeApiError('CONFLICT', 'Платіж уже змінено. Перевір список шаблонів.', 409);
  }
  if (error) throw error;
  return toInt(data as LifeRecurringRow, ['amount_minor', 'interval']);
}

export async function confirmRecurringOccurrence(
  supabase: LifeSupabase,
  userId: string,
  recurringId: string,
  input: { occurrence_date: string; paid_on?: string; today?: string },
) {
  if (input.paid_on) {
    if (input.today && input.paid_on > input.today) {
      throw new LifeApiError(
        'VALIDATION_ERROR',
        'Дата проведення не може бути в майбутньому.',
        400,
      );
    }
    if (input.today && input.occurrence_date > addDaysIso(input.today, 7)) {
      throw new LifeApiError(
        'VALIDATION_ERROR',
        'Достроково можна провести платіж не раніше ніж за 7 днів до дати.',
        400,
      );
    }
  }

  const effectiveDate = input.paid_on ?? input.occurrence_date;
  const transactionId = occurrenceId(recurringId, input.occurrence_date);
  const { data: existingTx, error: txError } = await supabase
    .from('life_transactions')
    .select(TX_COLS)
    .eq('id', transactionId)
    .eq('user_id', userId)
    .maybeSingle();
  if (txError) throw txError;

  if (existingTx && existingTx.recurring_id !== recurringId) {
    throw new LifeApiError('CONFLICT', 'Перевір операцію у фінансах.', 409);
  }
  if (
    existingTx &&
    !existingTx.deleted_at &&
    existingTx.occurred_on !== effectiveDate &&
    existingTx.occurred_on !== input.occurrence_date
  ) {
    throw new LifeApiError('CONFLICT', 'Перевір операцію у фінансах.', 409);
  }

  const { data: tpl, error: tplErr } = await supabase
    .from('life_recurring')
    .select(RECURRING_COLS)
    .eq('id', recurringId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (tplErr) throw tplErr;
  if (!tpl) throw new LifeApiError('NOT_FOUND', 'Регулярний платіж не знайдено', 404);
  if (existingTx && !existingTx.deleted_at && tpl.next_occurrence > input.occurrence_date) {
    return { transaction: toInt(existingTx as LifeTransactionRow, ['amount_minor']), already_confirmed: true };
  }
  if (!tpl.active) throw new LifeApiError('CONFLICT', 'Шаблон уже неактивний', 409);
  if (tpl.next_occurrence !== input.occurrence_date) {
    throw new LifeApiError('CONFLICT', `Очікується дата ${tpl.next_occurrence}`, 409);
  }

  let transaction: LifeTransactionRow;
  if (existingTx && existingTx.deleted_at) {
    // Reactivate a previously soft-deleted occurrence belonging to this exact recurring template
    await assertActiveAccount(supabase, userId, tpl.account_id, 'account_id');
    await assertActiveCategoryForKind(supabase, userId, tpl.category_id, tpl.kind);
    const now = new Date().toISOString();
    const { data: restored, error: restoreErr } = await supabase
      .from('life_transactions')
      .update({
        deleted_at: null,
        kind: tpl.kind,
        amount_minor: Number(tpl.amount_minor),
        account_id: tpl.account_id,
        to_account_id: null,
        category_id: tpl.category_id,
        occurred_on: effectiveDate,
        note: tpl.note,
        updated_at: now,
      })
      .eq('id', transactionId)
      .eq('user_id', userId)
      .select(TX_COLS)
      .single();
    if (restoreErr) throw restoreErr;
    transaction = toInt(restored as LifeTransactionRow, ['amount_minor']);
  } else if (existingTx && !existingTx.deleted_at) {
    // Interrupted previous confirmation where transaction succeeded before template updated
    transaction = toInt(existingTx as LifeTransactionRow, ['amount_minor']);
  } else {
    const created = await createTransaction(supabase, userId, {
      id: transactionId,
      kind: tpl.kind,
      amount_minor: Number(tpl.amount_minor),
      account_id: tpl.account_id,
      category_id: tpl.category_id,
      occurred_on: effectiveDate,
      note: tpl.note,
      recurring_id: tpl.id,
    });
    transaction = created.transaction;
  }

  const next = nextRecurringDate(tpl.next_occurrence, tpl.anchor_date, tpl.freq, Number(tpl.interval));
  const active = !tpl.end_date || next <= tpl.end_date;
  const { data: updatedTpl, error: upErr } = await supabase
    .from('life_recurring')
    .update({ next_occurrence: next, active, updated_at: new Date().toISOString() })
    .eq('id', tpl.id)
    .eq('user_id', userId)
    .eq('next_occurrence', input.occurrence_date)
    .eq('active', true)
    .is('deleted_at', null)
    .select(RECURRING_COLS)
    .maybeSingle();
  if (upErr) throw upErr;
  if (!updatedTpl) return { transaction, already_confirmed: true };

  return {
    transaction,
    recurring: toInt(updatedTpl as LifeRecurringRow, ['amount_minor', 'interval']),
    already_confirmed: false,
  };
}

export async function updateRecurring(
  supabase: LifeSupabase,
  userId: string,
  id: string,
  input: Partial<{
    amount_minor: number;
    account_id: string;
    category_id: string;
    note: string | null;
    freq: LifeRecurringRow['freq'];
    interval: number;
    anchor_date: string;
    next_occurrence: string;
    end_date: string | null;
    active: boolean;
  }>,
) {
  const { data: cur, error: curErr } = await supabase
    .from('life_recurring')
    .select(RECURRING_COLS)
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (curErr) throw curErr;
  if (!cur) throw new LifeApiError('NOT_FOUND', 'Регулярний платіж не знайдено', 404);

  if (input.account_id && input.account_id !== cur.account_id) {
    await assertActiveAccount(supabase, userId, input.account_id, 'account_id');
  }
  if (input.category_id && input.category_id !== cur.category_id) {
    const { data: cat, error: catErr } = await supabase
      .from('life_categories')
      .select('id, kind, is_system, archived_at')
      .eq('id', input.category_id)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .is('archived_at', null)
      .maybeSingle();
    if (catErr) throw catErr;
    if (!cat || cat.is_system || cat.kind !== cur.kind) {
      throw new LifeApiError(
        'VALIDATION_ERROR',
        'Категорія недоступна. Обери іншу або віднови її в «Капітал → Категорії».',
        400,
      );
    }
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if ('amount_minor' in input) patch.amount_minor = input.amount_minor;
  if ('account_id' in input) patch.account_id = input.account_id;
  if ('category_id' in input) patch.category_id = input.category_id;
  if ('note' in input) patch.note = input.note ?? null;
  if ('freq' in input) patch.freq = input.freq;
  if ('interval' in input) patch.interval = input.interval;
  if ('anchor_date' in input) patch.anchor_date = input.anchor_date;
  if ('next_occurrence' in input) patch.next_occurrence = input.next_occurrence;
  if ('end_date' in input) patch.end_date = input.end_date ?? null;
  if ('active' in input) patch.active = input.active;

  const { data, error } = await supabase
    .from('life_recurring')
    .update(patch)
    .eq('id', id)
    .eq('user_id', userId)
    .select(RECURRING_COLS)
    .single();
  if (error) throw error;
  return toInt(data as LifeRecurringRow, ['amount_minor', 'interval']);
}

export async function deleteRecurring(supabase: LifeSupabase, userId: string, id: string) {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('life_recurring')
    .update({ deleted_at: now, active: false, updated_at: now })
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

/**
 * Reverts a prematurely posted future transaction (occurred_on > today).
 * Soft-deletes the transaction and rewinds its parent recurring template's next_occurrence
 * back to tx.occurred_on when appropriate so the schedule stays accurate.
 */
export async function revertPrematureRecurringTransaction(
  supabase: LifeSupabase,
  userId: string,
  transactionId: string,
  today: string,
) {
  const { data: tx, error: txErr } = await supabase
    .from('life_transactions')
    .select(TX_COLS)
    .eq('id', transactionId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (txErr) throw txErr;
  if (!tx) throw new LifeApiError('NOT_FOUND', 'Операцію не знайдено', 404);
  if (tx.crm_payout_id) {
    throw new LifeApiError('CRM_PAYOUT_READ_ONLY', 'Скасуй цю виплату в CRM.', 409);
  }
  if (String(tx.occurred_on) <= today) {
    throw new LifeApiError('CONFLICT', 'Повернути в заплановані можна лише майбутню операцію.', 409);
  }

  const now = new Date().toISOString();
  const { error: delErr } = await supabase
    .from('life_transactions')
    .update({ deleted_at: now, updated_at: now })
    .eq('id', transactionId)
    .eq('user_id', userId);
  if (delErr) throw delErr;

  if (tx.recurring_id) {
    const { data: tpl, error: tplErr } = await supabase
      .from('life_recurring')
      .select(RECURRING_COLS)
      .eq('id', tx.recurring_id)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .maybeSingle();
    if (tplErr) throw tplErr;
    if (tpl && String(tpl.next_occurrence) > String(tx.occurred_on)) {
      const { error: rewindErr } = await supabase
        .from('life_recurring')
        .update({ next_occurrence: tx.occurred_on, active: true, updated_at: now })
        .eq('id', tpl.id)
        .eq('user_id', userId);
      if (rewindErr) throw rewindErr;
    }
  }
}

// ---------- Sinking Funds ----------
export async function listSinkingFundsWithProgress(supabase: LifeSupabase, userId: string, asOfDate?: string) {
  const contributions = supabase.from('life_fund_contributions').select(CONTRIB_COLS, { count: 'exact' }).eq('user_id', userId).is('deleted_at', null);
  const [fundsRes, contribsRes] = await Promise.all([
    supabase.from('life_sinking_funds').select(FUND_COLS, { count: 'exact' }).eq('user_id', userId).is('deleted_at', null).order('created_at'),
    asOfDate ? contributions.lte('occurred_on', asOfDate) : contributions,
  ]);
  if (fundsRes.error) throw fundsRes.error;
  if (contribsRes.error) throw contribsRes.error;
  if (asOfDate && (fundsRes.count !== fundsRes.data?.length || contribsRes.count !== contribsRes.data?.length)) {
    throw new Error('Не вдалося отримати всі резерви');
  }
  const funds = ((fundsRes.data ?? []) as LifeSinkingFundRow[]).map((r) => toInt(r, ['target_minor']));
  const contribs = ((contribsRes.data ?? []) as LifeFundContributionRow[]).map((r) => toInt(r, ['amount_minor']));
  return funds.map((f) => {
    const saved = computeFundProgressMinor(f.id, contribs);
    return {
      ...f,
      saved_minor: saved,
      percent: f.target_minor > 0 ? Math.round((saved / f.target_minor) * 1000) / 10 : 0,
    };
  });
}

export async function createSinkingFund(
  supabase: LifeSupabase,
  userId: string,
  input: { id: string; name: string; target_minor: number; target_date?: string | null; color?: string | null },
) {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_sinking_funds')
    .insert({
      id: input.id,
      user_id: userId,
      name: input.name,
      target_minor: input.target_minor,
      target_date: input.target_date ?? null,
      color: input.color ?? null,
      created_at: now,
      updated_at: now,
    })
    .select(FUND_COLS)
    .single();
  if (error) throw error;
  return toInt(data as LifeSinkingFundRow, ['target_minor']);
}

export async function addFundContribution(
  supabase: LifeSupabase,
  userId: string,
  fundId: string,
  input: { id: string; amount_minor: number; occurred_on: string; note?: string | null },
) {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_fund_contributions')
    .insert({
      id: input.id,
      user_id: userId,
      fund_id: fundId,
      amount_minor: input.amount_minor,
      occurred_on: input.occurred_on,
      note: input.note ?? null,
      created_at: now,
      updated_at: now,
    })
    .select(CONTRIB_COLS)
    .single();
  if (error) throw error;
  return toInt(data as LifeFundContributionRow, ['amount_minor']);
}

export async function deleteSinkingFund(supabase: LifeSupabase, userId: string, id: string) {
  const now = new Date().toISOString();
  const { error } = await supabase.from('life_sinking_funds').update({ deleted_at: now, updated_at: now }).eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

// ---------- Assets ----------
export async function listAssetsWithValuations(supabase: LifeSupabase, userId: string, asOfDate: string) {
  const [assetsRes, valsRes] = await Promise.all([
    supabase.from('life_assets').select(ASSET_COLS).eq('user_id', userId).is('deleted_at', null).order('created_at'),
    supabase.from('life_asset_valuations').select(VAL_COLS).eq('user_id', userId).is('deleted_at', null).order('valued_on', { ascending: false }),
  ]);
  if (assetsRes.error) throw assetsRes.error;
  if (valsRes.error) throw valsRes.error;
  const assets = (assetsRes.data ?? []) as LifeAssetRow[];
  const vals = ((valsRes.data ?? []) as LifeAssetValuationRow[]).map((r) => toInt(r, ['value_minor']));
  return assets.map((a) => ({
    ...a,
    current_value_minor: computeAssetValueAsOf(a.id, vals, asOfDate),
    valuations: vals.filter((v) => v.asset_id === a.id),
  }));
}

export async function createAssetWithInitialValuation(
  supabase: LifeSupabase,
  userId: string,
  input: {
    id: string;
    name: string;
    type: LifeAssetRow['type'];
    acquired_on: string;
    note?: string | null;
    valuation_id?: string;
    value_minor: number;
    valued_on?: string;
  },
) {
  const now = new Date().toISOString();
  const { data: asset, error: aErr } = await supabase
    .from('life_assets')
    .insert({
      id: input.id,
      user_id: userId,
      name: input.name,
      type: input.type,
      acquired_on: input.acquired_on,
      note: input.note ?? null,
      created_at: now,
      updated_at: now,
    })
    .select(ASSET_COLS)
    .single();
  if (aErr) throw aErr;

  const { data: val, error: vErr } = await supabase
    .from('life_asset_valuations')
    .insert({
      id: input.valuation_id ?? crypto.randomUUID(),
      user_id: userId,
      asset_id: input.id,
      valued_on: input.valued_on ?? input.acquired_on,
      value_minor: input.value_minor,
      created_at: now,
      updated_at: now,
    })
    .select(VAL_COLS)
    .single();
  if (vErr) throw vErr;

  return {
    asset: asset as LifeAssetRow,
    valuation: toInt(val as LifeAssetValuationRow, ['value_minor']),
  };
}

export async function addAssetValuation(
  supabase: LifeSupabase,
  userId: string,
  assetId: string,
  input: { id: string; valued_on: string; value_minor: number },
) {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_asset_valuations')
    .insert({
      id: input.id,
      user_id: userId,
      asset_id: assetId,
      valued_on: input.valued_on,
      value_minor: input.value_minor,
      created_at: now,
      updated_at: now,
    })
    .select(VAL_COLS)
    .single();
  if (error) throw error;
  return toInt(data as LifeAssetValuationRow, ['value_minor']);
}

export async function deleteAsset(supabase: LifeSupabase, userId: string, id: string) {
  const now = new Date().toISOString();
  const { error } = await supabase.from('life_assets').update({ deleted_at: now, updated_at: now }).eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

// ---------- Summary, Analytics, Forecast, Net Worth ----------
export async function getFinanceSummary(
  supabase: LifeSupabase,
  userId: string,
  month: string,
  asOfDate?: string,
) {
  const start = toMonthStart(month);
  const end = monthEndDate(start);
  const effectiveEnd = asOfDate && asOfDate < end ? asOfDate : end;
  const [accounts, txs, budget] = await Promise.all([
    listAccounts(supabase, userId, true),
    listAllTransactionsRaw(supabase, userId),
    getBudgetsForMonth(supabase, userId, start, asOfDate),
  ]);
  let incomeMinor = 0;
  let expenseMinor = 0;
  for (const tx of txs) {
    if (tx.occurred_on < start || tx.occurred_on > effectiveEnd) continue;
    if (tx.kind === 'income') incomeMinor += tx.amount_minor;
    else if (tx.kind === 'expense') expenseMinor += tx.amount_minor;
  }
  const balances = computeAccountBalances(accounts, txs, asOfDate);
  const liquidMinor = Object.values(balances).reduce((a, b) => a + b, 0);
  return {
    month: start.slice(0, 7),
    liquid_minor: liquidMinor,
    income_minor: incomeMinor,
    expense_minor: expenseMinor,
    net_cashflow_minor: incomeMinor - expenseMinor,
    budget_planned_minor: budget.total_planned_minor,
    budget_spent_minor: budget.total_spent_minor,
    budget_remaining_minor: budget.total_remaining_minor,
  };
}

export async function getFinanceAnalytics(
  supabase: LifeSupabase,
  userId: string,
  from: string,
  to: string,
  groupBy: 'category' | 'month',
  asOfDate?: string,
) {
  const effectiveTo = asOfDate && asOfDate < to ? asOfDate : to;
  const [categories, txs] = await Promise.all([
    listCategories(supabase, userId, true),
    listAllTransactionsRaw(supabase, userId),
  ]);
  if (groupBy === 'month') {
    return { group_by: 'month' as const, items: computeAnalyticsByMonth(txs, from, effectiveTo) };
  }
  return { group_by: 'category' as const, items: computeAnalyticsByCategory(categories, txs, from, effectiveTo) };
}

export async function getFinanceForecast(
  supabase: LifeSupabase,
  userId: string,
  month: string,
  today?: string,
) {
  const [accounts, txs, recurring] = await Promise.all([
    listAccounts(supabase, userId, true),
    listAllTransactionsRaw(supabase, userId),
    listRecurring(supabase, userId),
  ]);
  return computeCashForecast(accounts, txs, recurring, month, today);
}

export async function getNetWorth(supabase: LifeSupabase, userId: string, today: string, months = 12) {
  const [accounts, txs, assetsRes, valsRes, debtsRes, paymentsRes] = await Promise.all([
    listAccounts(supabase, userId, true),
    listAllTransactionsRaw(supabase, userId),
    supabase.from('life_assets').select('id, acquired_on, deleted_at').eq('user_id', userId).is('deleted_at', null),
    supabase.from('life_asset_valuations').select('asset_id, valued_on, value_minor, created_at, deleted_at').eq('user_id', userId).is('deleted_at', null),
    supabase.from('life_debts').select('id, direction, principal_minor, start_date, deleted_at').eq('user_id', userId).is('deleted_at', null),
    supabase.from('life_debt_payments').select('debt_id, amount_minor, principal_minor, paid_on, deleted_at').eq('user_id', userId).is('deleted_at', null),
  ]);
  if (assetsRes.error) throw assetsRes.error;
  if (valsRes.error) throw valsRes.error;
  if (debtsRes.error) throw debtsRes.error;
  if (paymentsRes.error) throw paymentsRes.error;

  return computeNetWorthSeries(
    {
      accounts,
      transactions: txs,
      assets: (assetsRes.data ?? []) as LifeAssetRow[],
      valuations: ((valsRes.data ?? []) as LifeAssetValuationRow[]).map((v) => toInt(v, ['value_minor'])),
      debts: ((debtsRes.data ?? []) as LifeDebtRow[]).map((d) => toInt(d, ['principal_minor'])),
      debtPayments: ((paymentsRes.data ?? []) as LifeDebtPaymentRow[]).map((p) => toInt(p, ['amount_minor'])),
    },
    today,
    months,
  );
}

export async function loadFinancePageData(
  supabase: LifeSupabase,
  userId: string,
  params: { month: string; today: string; txLimit?: number },
) {
  const start = toMonthStart(params.month);
  const end = monthEndDate(start);
  const effectiveEnd = params.today < end ? params.today : end;
  const analyticsFrom = addMonthsToMonthStart(start, -5);

  // Single deduplicated fetch per table (1 transaction read instead of 9x!)
  const [
    accounts,
    allTxs,
    categories,
    budgetsRes,
    recurring,
    fundsRes,
    contribsRes,
    assetsRes,
    valsRes,
    debtsRes,
    debtPaysRes,
  ] = await Promise.all([
    listAccounts(supabase, userId, true, true),
    listAllTransactionsRaw(supabase, userId, true),
    listCategories(supabase, userId, true),
    supabase.from('life_budgets').select(BUDGET_COLS).eq('user_id', userId).eq('month', start),
    listRecurring(supabase, userId),
    supabase.from('life_sinking_funds').select(FUND_COLS).eq('user_id', userId).is('deleted_at', null).order('created_at'),
    supabase.from('life_fund_contributions').select(CONTRIB_COLS).eq('user_id', userId).is('deleted_at', null),
    supabase.from('life_assets').select(ASSET_COLS).eq('user_id', userId).is('deleted_at', null).order('created_at'),
    supabase.from('life_asset_valuations').select(VAL_COLS).eq('user_id', userId).is('deleted_at', null).order('valued_on', { ascending: false }),
    supabase.from('life_debts').select('id, direction, principal_minor, start_date, deleted_at').eq('user_id', userId).is('deleted_at', null),
    supabase.from('life_debt_payments').select('debt_id, amount_minor, principal_minor, paid_on, transaction_id, deleted_at').eq('user_id', userId).is('deleted_at', null),
  ]);

  if (budgetsRes.error) throw budgetsRes.error;
  if (fundsRes.error) throw fundsRes.error;
  if (contribsRes.error) throw contribsRes.error;
  if (assetsRes.error) throw assetsRes.error;
  if (valsRes.error) throw valsRes.error;
  if (debtsRes.error) throw debtsRes.error;
  if (debtPaysRes.error) throw debtPaysRes.error;

  const balances = computeAccountBalances(accounts, allTxs, params.today);
  const accountsWithBalances = accounts.map((acc) => ({
    ...acc,
    balance_minor: balances[acc.id] ?? acc.opening_balance_minor,
  }));

  const { actual, future } = partitionLedgerByDate(allTxs, params.today);
  const withRunning = withRunningBalances(accounts, actual);
  const txLimit = params.txLimit ?? 200;
  const transactions = txLimit > 0 ? withRunning.slice(0, txLimit) : withRunning;

  const budgets = ((budgetsRes.data ?? []) as LifeBudgetRow[]).map((r) => toInt(r, ['planned_minor']));
  const budget = {
    month: start.slice(0, 7),
    ...computeBudgetLines(categories, budgets, allTxs, start, params.today),
  };

  let incomeMinor = 0;
  let expenseMinor = 0;
  for (const tx of allTxs) {
    if (tx.occurred_on < start || tx.occurred_on > effectiveEnd) continue;
    if (tx.kind === 'income') incomeMinor += tx.amount_minor;
    else if (tx.kind === 'expense') expenseMinor += tx.amount_minor;
  }
  const liquidMinor = Object.values(balances).reduce((a, b) => a + b, 0);
  const summary = {
    month: start.slice(0, 7),
    liquid_minor: liquidMinor,
    income_minor: incomeMinor,
    expense_minor: expenseMinor,
    net_cashflow_minor: incomeMinor - expenseMinor,
    budget_planned_minor: budget.total_planned_minor,
    budget_spent_minor: budget.total_spent_minor,
    budget_remaining_minor: budget.total_remaining_minor,
  };

  const forecast = computeCashForecast(accounts, allTxs, recurring, params.month, params.today);
  const analyticsByCategory = computeAnalyticsByCategory(categories, allTxs, start, effectiveEnd);
  const analyticsByMonth = computeAnalyticsByMonth(allTxs, analyticsFrom, effectiveEnd);

  const fundRows = ((fundsRes.data ?? []) as LifeSinkingFundRow[]).map((r) => toInt(r, ['target_minor']));
  const contribRows = ((contribsRes.data ?? []) as LifeFundContributionRow[]).map((r) => toInt(r, ['amount_minor']));
  const funds = fundRows.map((f) => {
    const saved = computeFundProgressMinor(f.id, contribRows);
    return {
      ...f,
      saved_minor: saved,
      percent: f.target_minor > 0 ? Math.round((saved / f.target_minor) * 1000) / 10 : 0,
    };
  });

  const assetRows = (assetsRes.data ?? []) as LifeAssetRow[];
  const valRows = ((valsRes.data ?? []) as LifeAssetValuationRow[]).map((r) => toInt(r, ['value_minor']));
  const assets = assetRows.map((a) => ({
    ...a,
    current_value_minor: computeAssetValueAsOf(a.id, valRows, params.today),
    valuations: valRows.filter((v) => v.asset_id === a.id),
  }));

  const debtRows = ((debtsRes.data ?? []) as LifeDebtRow[]).map((d) => toInt(d, ['principal_minor']));
  const debtPayRows = ((debtPaysRes.data ?? []) as LifeDebtPaymentRow[]).map((p) => toInt(p, ['amount_minor']));

  const netWorth = computeNetWorthSeries(
    {
      accounts,
      transactions: allTxs,
      assets: assetRows,
      valuations: valRows,
      debts: debtRows,
      debtPayments: debtPayRows,
    },
    params.today,
    6,
  );

  const paymentIds = debtPayRows
    .map((row) => row.transaction_id)
    .filter((id): id is string => typeof id === 'string' && id.length > 0);

  return {
    summary,
    accounts: accountsWithBalances,
    categories,
    transactions,
    futureTransactions: future,
    paymentIds,
    budget,
    recurring,
    forecast,
    funds,
    assets,
    netWorth,
    analyticsByCategory,
    analyticsByMonth,
  };
}

export { addMonthsToMonthStart };
