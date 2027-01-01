import { z } from 'zod';
import { isoDateSchema, uuidSchema } from '../validation/finance';
import { LifeApiError } from '@/lib/life/api/response';
import {
  computeDebtBalance,
  computeDebtSavings,
  computeDebtSchedule,
  computeDebtStrategy,
  debtDeadlines,
  orderDebtCards,
  type DebtDirection,
  type DebtTermsRevision,
  type DebtStrategyType,
  type DebtWithBalance,
  type LifeDebtPaymentRow,
  type LifeDebtRow,
  type ScheduleMode,
} from '@/lib/life/domain/debts';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { interestQuote } from '@/lib/life/domain/settlement';
import type { LifeSupabase } from '@/lib/life/supabase/server';

const DEBT_COLS = 'id, user_id, direction, counterparty, principal_minor, interest_rate_bps, start_date, due_date, minimum_payment_minor, payment_day, note, created_at, updated_at, deleted_at';
const PAY_COLS = 'id, user_id, debt_id, amount_minor, principal_minor, interest_minor, fee_minor, carry_minor, manual_interest_minor, paid_on, account_id, transaction_id, note, created_at, updated_at, deleted_at';

function normalizeDebt(row: LifeDebtRow): LifeDebtRow {
  return {
    ...row,
    principal_minor: Number(row.principal_minor),
    interest_rate_bps: row.interest_rate_bps !== null ? Number(row.interest_rate_bps) : null,
    minimum_payment_minor: row.minimum_payment_minor !== null ? Number(row.minimum_payment_minor) : null,
    payment_day: row.payment_day !== null ? Number(row.payment_day) : null,
  };
}

function normalizePayment(row: LifeDebtPaymentRow): LifeDebtPaymentRow {
  return {
    ...row,
    amount_minor: Number(row.amount_minor),
  };
}

export async function listDebtsWithPayments(
  supabase: LifeSupabase,
  userId: string,
  filters: { asOf?: string; direction?: DebtDirection; status?: 'open' | 'closed' } = {},
): Promise<{
  debts: DebtWithBalance[];
  paymentsByDebt: Record<string, LifeDebtPaymentRow[]>;
}> {
  let q = supabase
    .from('life_debts')
    .select(DEBT_COLS)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });
  if (filters.direction) q = q.eq('direction', filters.direction);

  const [debtsRes, paysRes] = await Promise.all([
    q,
    supabase
      .from('life_debt_payments')
      .select(PAY_COLS)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('paid_on', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false }),
  ]);
  if (debtsRes.error) throw debtsRes.error;
  if (paysRes.error) throw paysRes.error;

  const payments = ((paysRes.data ?? []) as LifeDebtPaymentRow[]).map(normalizePayment);
  const paymentsByDebt: Record<string, LifeDebtPaymentRow[]> = {};
  for (const p of payments) {
    (paymentsByDebt[p.debt_id] ??= []).push(p);
  }

  const result = ((debtsRes.data ?? []) as LifeDebtRow[]).map((raw) => {
    const debt = normalizeDebt(raw);
    const history = paymentsByDebt[debt.id] ?? [];
    const balance = { ...debt, ...computeDebtBalance(debt, history) };
    const start = history[0]?.paid_on ?? debt.start_date;
    const quote =
      filters.asOf && filters.asOf >= start && filters.asOf >= debt.start_date
        ? interestQuote(balance, history, filters.asOf)
        : null;
    return { ...balance, interest_today: quote?.interest, interest_days: quote?.days, last_payment: history[0]?.id };
  });

  const filtered = filters.status ? result.filter((d) => d.status === filters.status) : result;
  if (!filters.asOf) return { debts: filtered, paymentsByDebt };
  const deadlines = new Map(debtDeadlines(filtered, filters.asOf, payments).map((item) => [item.id, item]));
  return {
    debts: orderDebtCards(filtered.map((row) => ({ ...row, deadline: deadlines.get(row.id) }))),
    paymentsByDebt,
  };
}

export async function listDebts(
  supabase: LifeSupabase,
  userId: string,
  filters: { asOf?: string; direction?: DebtDirection; status?: 'open' | 'closed' } = {},
): Promise<DebtWithBalance[]> {
  const { debts } = await listDebtsWithPayments(supabase, userId, filters);
  return debts;
}

export async function listDebtTerms(db: LifeSupabase, userId: string, debtId?: string) {
  let query = db.from('life_debt_terms')
    .select('debt_id,revision,previous_revision,recorded_at,partial_start,interest_rate_bps,minimum_payment_minor,payment_day,due_date', {count:'exact'})
    .eq('user_id', userId).order('revision', {ascending:false});
  if (debtId) query = query.eq('debt_id', debtId);
  const { data, count, error } = await query;
  // During a rolling release never present missing or truncated history as complete.
  if (error || !data || count !== data.length) return null;
  return (data as DebtTermsRevision[]).map(row => ({
    ...row, minimum_payment_minor: row.minimum_payment_minor === null ? null : Number(row.minimum_payment_minor),
  }));
}

export async function getDebtDetail(supabase: LifeSupabase, userId: string, id: string) {
  const [debtRes, paysRes] = await Promise.all([
    supabase.from('life_debts').select(DEBT_COLS).eq('id', id).eq('user_id', userId).is('deleted_at', null).maybeSingle(),
    supabase
      .from('life_debt_payments')
      .select(PAY_COLS)
      .eq('user_id', userId)
      .eq('debt_id', id)
      .is('deleted_at', null)
      .order('paid_on', { ascending: false })
      .order('created_at', { ascending: false }).order('id',{ascending:false}),
  ]);
  if (debtRes.error) throw debtRes.error;
  if (paysRes.error) throw paysRes.error;
  if (!debtRes.data) throw new LifeApiError('NOT_FOUND', 'Борг не знайдено', 404);

  const debt = normalizeDebt(debtRes.data as LifeDebtRow);
  const payments = ((paysRes.data ?? []) as LifeDebtPaymentRow[]).map(normalizePayment);
  return {
    debt: { ...debt, ...computeDebtBalance(debt, payments) },
    payments,
  };
}

export async function createDebt(
  supabase: LifeSupabase,
  userId: string,
  input: {
    id: string;
    direction: DebtDirection;
    counterparty: string;
    principal_minor: number;
    interest_rate_bps?: number | null;
    start_date: string;
    due_date?: string | null;
    minimum_payment_minor?: number | null;
    payment_day?: number | null;
    note?: string | null;
  },
) {
  const { data: existing } = await supabase.from('life_debts').select(DEBT_COLS).eq('id', input.id).maybeSingle();
  if (existing) {
    if (existing.user_id !== userId || existing.deleted_at) {
      throw new LifeApiError('CONFLICT', 'Борг з таким ідентифікатором уже існує', 409);
    }
    return { debt: normalizeDebt(existing as LifeDebtRow), created: false };
  }
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_debts')
    .insert({
      id: input.id,
      user_id: userId,
      direction: input.direction,
      counterparty: input.counterparty,
      principal_minor: input.principal_minor,
      interest_rate_bps: input.interest_rate_bps ?? null,
      start_date: input.start_date,
      due_date: input.due_date ?? null,
      minimum_payment_minor: input.minimum_payment_minor ?? null,
      payment_day: input.payment_day ?? null,
      note: input.note ?? null,
      created_at: now,
      updated_at: now,
    })
    .select(DEBT_COLS)
    .single();
  if (error) throw error;
  return { debt: normalizeDebt(data as LifeDebtRow), created: true };
}

type PaymentInput = {
  id: string; amount_minor: number; paid_on: string; account_id: string;
  transaction_id?: string; note?: string | null; fee_minor?: number;
  manual_interest_minor?: number | null; quoted_interest_minor?: number; quoted_balance_minor?: number;
};

async function settle(db:LifeSupabase, op:'create'|'edit'|'undo'|'remove_debt', debtId:string, payload:object) {
  const {data,error}=await db.rpc('life_settle_v1',{op,debt_key:debtId,payload});
  if(error) {
    const messages:Record<string,string>={
      ACCOUNT_MISSING:'Вибери активний рахунок.',
      DEBT_MISSING:'Борг не знайдено.',
      LATEST_ONLY:'Спочатку скасуй пізніші платежі.',
      HAS_PAYMENTS:'Спочатку скасуй пов’язані платежі.',
      QUOTE_CHANGED:'Залишок або відсотки змінилися. Онови дані й підтвердь ще раз.',
      INVALID_DAY:'Дата має бути від початку боргу або останнього платежу до сьогодні.',
      INVALID_SPLIT:'Перевір суму, відсотки та комісію.',
      OVERPAYMENT:'Погашення тіла перевищує залишок боргу.',
      PAYMENT_CONFLICT:'Цей платіж уже оброблено з іншими параметрами.',
    };
    if (messages[error.message]) throw new LifeApiError(error.message,messages[error.message],422);
    throw error;
  }
  return data as {payment:LifeDebtPaymentRow;created:boolean};
}

async function findPayment(db:LifeSupabase,userId:string,id:string) {
  const {data,error}=await db.from('life_debt_payments').select(PAY_COLS)
    .eq('id',id).eq('user_id',userId).is('deleted_at',null).maybeSingle();
  if(error) throw error;
  if(!data) throw new LifeApiError('NOT_FOUND','Платіж не знайдено',404);
  return normalizePayment(data as LifeDebtPaymentRow);
}

export async function deleteDebt(supabase:LifeSupabase,_userId:string,id:string) {
  await settle(supabase,'remove_debt',id,{});
}

export async function createDebtPayment(supabase:LifeSupabase,userId:string,debtId:string,input:PaymentInput) {
  await getOrCreateSettings(supabase,userId);
  return settle(supabase,'create',debtId,input);
}

export async function updateDebtPayment(db:LifeSupabase,userId:string,id:string,input:Partial<Omit<PaymentInput,'account_id'>> & {account_id?:string|null}) {
  const old=await findPayment(db,userId,id);
  const result=await settle(db,'edit',old.debt_id,{...old,...input,id});
  return result.payment;
}

export async function deleteDebtPayment(db:LifeSupabase,userId:string,id:string) {
  const old=await findPayment(db,userId,id);
  await settle(db,'undo',old.debt_id,{id});
}

export async function getDebtSchedule(
  supabase: LifeSupabase,
  userId: string,
  debtId: string,
  params: { today: string; mode: ScheduleMode; term_months?: number | null; extra_minor?: number },
) {
  const { debt } = await getDebtDetail(supabase, userId, debtId);
  const result = computeDebtSchedule({
    remaining_minor: debt.remaining_minor,
    interest_rate_bps: debt.interest_rate_bps,
    minimum_payment_minor: debt.minimum_payment_minor,
    payment_day: debt.payment_day,
    due_date: debt.due_date,
    today: params.today,
    mode: params.mode,
    term_months: params.term_months,
    extra_minor: params.extra_minor,
  });
  if (!result.ok) {
    throw new LifeApiError(result.code, result.message, 422);
  }
  return result;
}

export async function getDebtsStrategy(
  supabase: LifeSupabase,
  userId: string,
  strategy: DebtStrategyType,
  extraMinor: number,
) {
  const openOwe = await listDebts(supabase, userId, { direction: 'owe', status: 'open' });
  const scenario = computeDebtStrategy(openOwe, strategy, extraMinor);
  if (extraMinor <= 0) return { ...scenario, savings: null };
  const baseline = computeDebtStrategy(openOwe, strategy, 0);
  return { ...scenario, savings: computeDebtSavings(baseline, scenario) };
}

export async function getDebtsStrategyPair(
  supabase: LifeSupabase,
  userId: string,
  extraMinor: number,
) {
  const openOwe = await listDebts(supabase, userId, { direction: 'owe', status: 'open' });
  const snowball = computeDebtStrategy(openOwe, 'snowball', extraMinor);
  const avalanche = computeDebtStrategy(openOwe, 'avalanche', extraMinor);
  if (extraMinor <= 0) {
    return { snowball: { ...snowball, savings: null }, avalanche: { ...avalanche, savings: null } };
  }
  const snowBase = computeDebtStrategy(openOwe, 'snowball', 0);
  const avalBase = computeDebtStrategy(openOwe, 'avalanche', 0);
  return {
    snowball: { ...snowball, savings: computeDebtSavings(snowBase, snowball) },
    avalanche: { ...avalanche, savings: computeDebtSavings(avalBase, avalanche) },
  };
}

const termsSchema = z.object({
  expected_updated_at:z.string().datetime({offset:true}).optional(),
  id:uuidSchema, interest_rate_bps:z.number().int().min(0).max(100000).nullable(),
  minimum_payment_minor:z.number().int().safe().positive().nullable(),
  payment_day:z.number().int().min(1).max(31).nullable(),due_date:isoDateSchema.nullable()
}).strict();

export async function saveTerms(db:LifeSupabase,userId:string,input:unknown) {
  const {id,expected_updated_at,...terms}=termsSchema.parse(input);
  let query=db.from('life_debts').update(terms).eq('user_id',userId).eq('id',id).is('deleted_at',null);
  if(expected_updated_at) query=query.eq('updated_at',expected_updated_at);
  if(terms.due_date) query=query.lte('start_date',terms.due_date);
  const {data,error}=await query.select('id').maybeSingle();
  if(!error && !data && expected_updated_at) throw new LifeApiError('STALE_TERMS','Онови сторінку й перевір актуальні умови та дату завершення.',409);
  if(error||!data) throw new LifeApiError('INVALID_TERMS','Перевірте борг і дату завершення',400);
  return data;
}
