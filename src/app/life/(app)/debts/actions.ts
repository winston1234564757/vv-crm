'use server';

import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { ZodError } from 'zod';
import { LifeApiError, zodFieldErrors } from '@/lib/life/api/response';
import { requireLifePageUser } from '@/lib/life/auth';
import { parseMoneyToMinor } from '@/lib/life/domain/money';
import {
  saveTerms,
  createDebt,
  createDebtPayment,
  deleteDebt,
  deleteDebtPayment,
} from '@/lib/life/services/debts';
import { debtCreateSchema, debtPaymentCreateSchema } from '@/lib/life/validation/debts';
import { uuidSchema } from '@/lib/life/validation/finance';

export type DebtActionState = { ok?: boolean; error?: string; message?: string };

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === 'string' ? v.trim() : '';
}

function handleError(error: unknown): DebtActionState {
  unstable_rethrow(error);
  if (error instanceof LifeApiError) {
    return { ok: false, error: error.message };
  }
  if (error instanceof ZodError) {
    const first = Object.values(zodFieldErrors(error))[0];
    return { ok: false, error: first ?? 'Перевірте заповнені поля' };
  }
  console.error('[life-debt-action]', error);
  return { ok: false, error: 'Не вдалося виконати дію' };
}

function revalidateDebts() {
  revalidatePath('/life');
  revalidatePath('/life/debts');
  revalidatePath('/life/finance');
}

export async function createDebtAction(_prev: DebtActionState, fd: FormData): Promise<DebtActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const principalMinor = parseMoneyToMinor(str(fd, 'principal'));
    if (principalMinor === null || principalMinor <= 0) {
      return { ok: false, error: 'Вкажіть коректну суму боргу' };
    }
    const rateRaw = str(fd, 'interest_rate_pct');
    const interestRateBps = rateRaw ? parseMoneyToMinor(rateRaw) : null;
    if (rateRaw && (interestRateBps === null || interestRateBps < 0 || interestRateBps > 100000)) {
      return { ok: false, error: 'Некоректна річна ставка (%)' };
    }
    const minRaw = str(fd, 'minimum_payment');
    const minMinor = minRaw ? parseMoneyToMinor(minRaw) : null;
    if (minRaw && (minMinor === null || minMinor <= 0)) {
      return { ok: false, error: 'Некоректний мінімальний платіж' };
    }
    const dayRaw = str(fd, 'payment_day');
    const paymentDay = dayRaw ? Number(dayRaw) : null;

    const input = debtCreateSchema.parse({
      id: str(fd, 'id') || crypto.randomUUID(),
      direction: str(fd, 'direction') || 'owe',
      counterparty: str(fd, 'counterparty'),
      principal_minor: principalMinor,
      interest_rate_bps: interestRateBps,
      start_date: str(fd, 'start_date'),
      due_date: str(fd, 'due_date') || null,
      minimum_payment_minor: minMinor,
      payment_day: paymentDay,
      note: str(fd, 'note') || null,
    });
    await createDebt(supabase, user.id, input);
    revalidateDebts();
    return { ok: true, message: 'Борг додано' };
  } catch (e) {
    return handleError(e);
  }
}

export async function createDebtPaymentAction(_prev: DebtActionState, fd: FormData): Promise<DebtActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const amountMinor = parseMoneyToMinor(str(fd, 'amount'));
    if (amountMinor === null || amountMinor <= 0) {
      return { ok: false, error: 'Вкажіть коректну суму платежу' };
    }
    const debtId = uuidSchema.parse(str(fd, 'debt_id'));
    const input = debtPaymentCreateSchema.parse({
      manual_interest_minor: str(fd,'interest') ? parseMoneyToMinor(str(fd,'interest')) ?? -1 : null,
      fee_minor: parseMoneyToMinor(str(fd,'fee') || '0') ?? -1,
      quoted_interest_minor: Number(str(fd,'quoted_interest_minor')),
      quoted_balance_minor: Number(str(fd,'quoted_balance_minor')),
      id: str(fd, 'id') || crypto.randomUUID(),
      amount_minor: amountMinor,
      paid_on: str(fd, 'paid_on'),
      account_id: str(fd, 'account_id') || null,
      note: str(fd, 'note') || null,
    });
    await createDebtPayment(supabase, user.id, debtId, input);
    revalidateDebts();
    return { ok: true, message: 'Платіж записано' };
  } catch (e) {
    return handleError(e);
  }
}

export async function deleteDebtAction(fd: FormData): Promise<DebtActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    await deleteDebt(supabase, user.id, uuidSchema.parse(str(fd, 'id')));
    revalidateDebts();
    return { ok: true, message: 'Борг видалено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function deleteDebtPaymentAction(fd: FormData): Promise<DebtActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    await deleteDebtPayment(supabase, user.id, uuidSchema.parse(str(fd, 'id')));
    revalidateDebts();
    return { ok: true, message: 'Платіж скасовано' };
  } catch (e) {
    return handleError(e);
  }
}

export async function termsAction(_:DebtActionState,fd:FormData):Promise<DebtActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const value=(key:string)=>str(fd,key)?parseMoneyToMinor(str(fd,key))??-1:null;
    await saveTerms(supabase,user.id,{id:str(fd,'id'),expected_updated_at:str(fd,'updated_at')||undefined,interest_rate_bps:value('rate'),
      minimum_payment_minor:value('minimum'),payment_day:Number(str(fd,'day'))||null,due_date:str(fd,'due')||null});
    revalidateDebts();
    return {ok:true,message:'Умови збережено'};
  } catch(e){return handleError(e);}
}
