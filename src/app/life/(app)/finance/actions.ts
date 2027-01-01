'use server';

import { revalidatePath } from 'next/cache';
import { ZodError } from 'zod';
import { LifeApiError, zodFieldErrors } from '@/lib/life/api/response';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { parseMoneyToMinor } from '@/lib/life/domain/money';
import { reconcileCash } from '@/lib/life/services/reconciliation';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import {
  addAssetValuation,
  addFundContribution,
  confirmRecurringOccurrence,
  createAccount,
  createAssetWithInitialValuation,
  createCategory,
  createRecurring,
  createSinkingFund,
  createTransaction,
  deleteAccount,
  deleteAsset,
  deleteCategory,
  deleteRecurring,
  deleteSinkingFund,
  deleteTransaction,
  revertPrematureRecurringTransaction,
  updateAccount,
  updateCategory,
  updateTransaction,
  upsertBudget,
} from '@/lib/life/services/finance';
import {
  accountCreateSchema,
  assetCreateSchema,
  assetValuationCreateSchema,
  budgetUpsertSchema,
  categoryCreateSchema,
  fundContributionCreateSchema,
  recurringCreateSchema,
  sinkingFundCreateSchema,
  transactionCreateSchema,
  transactionUpdateSchema,
  uuidSchema,
} from '@/lib/life/validation/finance';

export type FinanceActionState = { ok?: boolean; error?: string; message?: string; code?: string };

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === 'string' ? v.trim() : '';
}

function handleError(error: unknown): FinanceActionState {
  if (error instanceof LifeApiError) {
    return { ok: false, error: error.message, code: error.code };
  }
  if (error instanceof ZodError) {
    const first = Object.values(zodFieldErrors(error))[0];
    return { ok: false, error: first ?? 'Перевірте заповнені поля' };
  }
  console.error('[life-finance-action]', error);
  return { ok: false, error: 'Не вдалося виконати дію' };
}

function revalidateExpenseViews() {
  for (const section of ['areas','inbox','notes','search','plans']) revalidatePath('/life/'+section);
}

function revalidateFinance() {
  revalidatePath('/life');
  revalidatePath('/life/finance');
  revalidatePath('/life/debts');
}

export async function createAccountAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  try {
    const { user, supabase } = await requireLifePageUser();
    const rawOpening = str(fd, 'opening_balance') || '0';
    const isNeg = rawOpening.startsWith('-');
    const parsedAbs = parseMoneyToMinor(isNeg ? rawOpening.slice(1) : rawOpening);
    if (parsedAbs === null) return { ok: false, error: 'Некоректний початковий баланс' };
    const input = accountCreateSchema.parse({
      id: str(fd, 'id') || crypto.randomUUID(),
      name: str(fd, 'name'),
      type: str(fd, 'type') || 'card',
      opening_balance_minor: isNeg ? -parsedAbs : parsedAbs,
    });
    await createAccount(supabase, user.id, input);
    revalidateFinance();
    return { ok: true, message: 'Рахунок додано' };
  } catch (e) {
    return handleError(e);
  }
}

export async function archiveAccountAction(fd: FormData): Promise<void> {
  const { user, supabase } = await requireLifePageUser();
  const id = uuidSchema.parse(str(fd, 'id'));
  const archived = str(fd, 'archived') === 'true';
  await updateAccount(supabase, user.id, id, { archived });
  revalidateFinance();
}

export async function deleteAccountAction(fd: FormData): Promise<FinanceActionState> {
  try {
    const { user, supabase } = await requireLifePageUser();
    await deleteAccount(supabase, user.id, uuidSchema.parse(str(fd, 'id')));
    revalidateFinance();
    return { ok: true };
  } catch (e) {
    return handleError(e);
  }
}

export async function createCategoryAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  try {
    const { user, supabase } = await requireLifePageUser();
    const input = categoryCreateSchema.parse({
      id: str(fd, 'id') || crypto.randomUUID(),
      name: str(fd, 'name'),
      kind: str(fd, 'kind') || 'expense',
    });
    await createCategory(supabase, user.id, input);
    revalidateFinance();
    return { ok: true, message: 'Категорію додано' };
  } catch (e) {
    return handleError(e);
  }
}

export async function archiveCategoryAction(fd: FormData): Promise<void> {
  const { user, supabase } = await requireLifePageUser();
  const id = uuidSchema.parse(str(fd, 'id'));
  const archived = str(fd, 'archived') === 'true';
  await updateCategory(supabase, user.id, id, { archived });
  revalidateFinance();
}

export async function deleteCategoryAction(fd: FormData): Promise<FinanceActionState> {
  try {
    const { user, supabase } = await requireLifePageUser();
    await deleteCategory(supabase, user.id, uuidSchema.parse(str(fd, 'id')));
    revalidateFinance();
    return { ok: true };
  } catch (e) {
    return handleError(e);
  }
}

export async function createTransactionAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  try {
    const { user, supabase } = await requireLifePageUser();
    const amountMinor = parseMoneyToMinor(str(fd, 'amount'));
    if (amountMinor === null || amountMinor <= 0) {
      return { ok: false, error: 'Вкажіть коректну суму (> 0)' };
    }
    const kind = str(fd, 'kind');
    const input = transactionCreateSchema.parse({
      id: str(fd, 'id') || crypto.randomUUID(),
      kind,
      amount_minor: amountMinor,
      account_id: str(fd, 'account_id'),
      to_account_id: kind === 'transfer' ? str(fd, 'to_account_id') || null : null,
      category_id: kind === 'transfer' ? null : str(fd, 'category_id') || null,
      occurred_on: str(fd, 'occurred_on'),
      note: str(fd, 'note') || null,
    });
    const categoryName = str(fd, 'new_category');
    if (categoryName && input.kind !== 'transfer') {
      const category = categoryCreateSchema.parse({ id: input.category_id, name: categoryName, kind: input.kind });
      await createCategory(supabase, user.id, category);
    }
    await createTransaction(supabase, user.id, input);
    if (input.kind === 'expense') revalidateExpenseViews();
    revalidateFinance();
    return { ok: true, message: 'Операцію записано' };
  } catch (e) {
    return handleError(e);
  }
}

export async function deleteTransactionAction(fd: FormData): Promise<void> {
  const { user, supabase } = await requireLifePageUser();
  await deleteTransaction(supabase, user.id, uuidSchema.parse(str(fd, 'id')));
  revalidateExpenseViews();
  revalidateFinance();
}

export async function updateTransactionAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  try {
    const { user, supabase } = await requireLifePageUser();
    const id = uuidSchema.parse(str(fd, 'id'));
    const amountMinor = parseMoneyToMinor(str(fd, 'amount'));
    if (amountMinor === null || amountMinor <= 0) {
      return { ok: false, error: 'Вкажіть коректну суму (> 0)' };
    }
    const kind = str(fd, 'kind');
    const input = transactionUpdateSchema.parse({
      kind,
      amount_minor: amountMinor,
      account_id: str(fd, 'account_id'),
      to_account_id: kind === 'transfer' ? str(fd, 'to_account_id') || null : null,
      category_id: kind === 'transfer' ? null : str(fd, 'category_id') || null,
      occurred_on: str(fd, 'occurred_on'),
      note: str(fd, 'note') || null,
    });
    await updateTransaction(supabase, user.id, id, input);
    revalidateExpenseViews();
    revalidateFinance();
    return { ok: true, message: 'Операцію оновлено' };
  } catch (e) {
    return handleError(e);
  }
}

/** Q&A 19.3 and 28.9.11. Server locks and verifies the quoted balance. */
export async function reconcileAccountBalanceAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  try {
    const {supabase}=await requireLifePageUser();
    const actual=parseMoneyToMinor(str(fd,'actual_balance'));
    const quote=str(fd,'quoted_minor');
    if(actual===null || !/^-?\d+$/.test(quote)) return {error:'Перевір фактичний і обліковий залишки.'};
    const result=await reconcileCash(supabase,{
      id:str(fd,'id'),account_id:str(fd,'account_id'),quoted_minor:Number(quote),
      actual_minor:actual,confirmed:str(fd,'confirmed')==='yes',
    });
    revalidateFinance();
    return {ok:true,message:!result.id?'Баланс збігається':actual>Number(quote)?
      'Готівку скориговано без зміни доходу.':'Нестачу записано як витрату.'};
  } catch(e) { return handleError(e); }
}

export async function upsertBudgetAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  try {
    const { user, supabase } = await requireLifePageUser();
    const plannedMinor = parseMoneyToMinor(str(fd, 'planned') || '0');
    if (plannedMinor === null) return { ok: false, error: 'Некоректна сума плану' };
    const input = budgetUpsertSchema.parse({
      category_id: str(fd, 'category_id'),
      month: str(fd, 'month'),
      planned_minor: plannedMinor,
    });
    await upsertBudget(supabase, user.id, input);
    revalidateFinance();
    return { ok: true, message: 'План збережено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function createRecurringAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  try {
    const { user, supabase } = await requireLifePageUser();
    const amountMinor = parseMoneyToMinor(str(fd, 'amount'));
    if (amountMinor === null || amountMinor <= 0) return { ok: false, error: 'Вкажіть коректну суму' };
    const input = recurringCreateSchema.parse({
      id: str(fd, 'id') || crypto.randomUUID(),
      kind: str(fd, 'kind'),
      amount_minor: amountMinor,
      account_id: str(fd, 'account_id'),
      category_id: str(fd, 'category_id'),
      note: str(fd, 'note') || null,
      freq: str(fd, 'freq') || 'monthly',
      interval: Number(str(fd, 'interval') || '1'),
      anchor_date: str(fd, 'anchor_date'),
      end_date: str(fd, 'end_date') || null,
    });
    const name = str(fd, 'new_category');
    const category = name
      ? categoryCreateSchema.parse({ id: input.category_id, name, kind: input.kind })
      : undefined;
    await createRecurring(supabase, user.id, input, category?.name);
    revalidateFinance();
    return { ok: true, message: 'Регулярний платіж додано' };
  } catch (e) {
    return handleError(e);
  }
}

export async function confirmRecurringAction(fd: FormData): Promise<void> {
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  const today = dateInTimeZone(settings.timezone);
  const recurringId = uuidSchema.parse(str(fd, 'recurring_id'));
  const occurrenceDate = str(fd, 'occurrence_date');
  if (occurrenceDate > today) {
    throw new LifeApiError(
      'FUTURE_OCCURRENCE',
      'Ця дата ще не настала — регулярний платіж проводиться в день оплати або пізніше.',
      400,
    );
  }
  await confirmRecurringOccurrence(supabase, user.id, recurringId, {
    occurrence_date: occurrenceDate,
  });
  revalidateFinance();
}

export async function revertPrematureTxAction(fd: FormData): Promise<void> {
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  const today = dateInTimeZone(settings.timezone);
  const txId = uuidSchema.parse(str(fd, 'id'));
  await revertPrematureRecurringTransaction(supabase, user.id, txId, today);
  revalidateExpenseViews();
  revalidateFinance();
}

export async function deleteRecurringAction(fd: FormData): Promise<void> {
  const { user, supabase } = await requireLifePageUser();
  await deleteRecurring(supabase, user.id, uuidSchema.parse(str(fd, 'id')));
  revalidateFinance();
}

export async function createSinkingFundAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  try {
    const { user, supabase } = await requireLifePageUser();
    const targetMinor = parseMoneyToMinor(str(fd, 'target'));
    if (targetMinor === null || targetMinor <= 0) return { ok: false, error: 'Вкажіть цільову суму' };
    const input = sinkingFundCreateSchema.parse({
      id: str(fd, 'id') || crypto.randomUUID(),
      name: str(fd, 'name'),
      target_minor: targetMinor,
      target_date: str(fd, 'target_date') || null,
    });
    await createSinkingFund(supabase, user.id, input);
    revalidateFinance();
    return { ok: true, message: 'Ціль створено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function addFundContributionAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  try {
    const { user, supabase } = await requireLifePageUser();
    const raw = str(fd, 'amount');
    const isNeg = raw.startsWith('-');
    const abs = parseMoneyToMinor(isNeg ? raw.slice(1) : raw);
    if (abs === null || abs === 0) return { ok: false, error: 'Некоректна сума внеску' };
    const input = fundContributionCreateSchema.parse({
      id: str(fd, 'id') || crypto.randomUUID(),
      amount_minor: isNeg ? -abs : abs,
      occurred_on: str(fd, 'occurred_on'),
      note: str(fd, 'note') || null,
    });
    await addFundContribution(supabase, user.id, uuidSchema.parse(str(fd, 'fund_id')), input);
    revalidateFinance();
    return { ok: true, message: 'Внесок записано' };
  } catch (e) {
    return handleError(e);
  }
}

export async function deleteSinkingFundAction(fd: FormData): Promise<void> {
  const { user, supabase } = await requireLifePageUser();
  await deleteSinkingFund(supabase, user.id, uuidSchema.parse(str(fd, 'id')));
  revalidateFinance();
}

export async function createAssetAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  try {
    const { user, supabase } = await requireLifePageUser();
    const valueMinor = parseMoneyToMinor(str(fd, 'value'));
    if (valueMinor === null) return { ok: false, error: 'Вкажіть початкову оцінку' };
    const input = assetCreateSchema.parse({
      id: str(fd, 'id') || crypto.randomUUID(),
      name: str(fd, 'name'),
      type: str(fd, 'type') || 'other',
      acquired_on: str(fd, 'acquired_on'),
      value_minor: valueMinor,
      note: str(fd, 'note') || null,
    });
    await createAssetWithInitialValuation(supabase, user.id, input);
    revalidateFinance();
    return { ok: true, message: 'Актив додано' };
  } catch (e) {
    return handleError(e);
  }
}

export async function addAssetValuationAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  try {
    const { user, supabase } = await requireLifePageUser();
    const valueMinor = parseMoneyToMinor(str(fd, 'value'));
    if (valueMinor === null) return { ok: false, error: 'Некоректна оцінка' };
    const input = assetValuationCreateSchema.parse({
      id: str(fd, 'id') || crypto.randomUUID(),
      valued_on: str(fd, 'valued_on'),
      value_minor: valueMinor,
    });
    await addAssetValuation(supabase, user.id, uuidSchema.parse(str(fd, 'asset_id')), input);
    revalidateFinance();
    return { ok: true, message: 'Оцінку оновлено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function deleteAssetAction(fd: FormData): Promise<void> {
  const { user, supabase } = await requireLifePageUser();
  await deleteAsset(supabase, user.id, uuidSchema.parse(str(fd, 'id')));
  revalidateFinance();
}
