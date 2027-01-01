'use server';

import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { ZodError } from 'zod';
import { LifeApiError, zodFieldErrors } from '@/lib/life/api/response';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { parseMoneyToMinor } from '@/lib/life/domain/money';
import { addDaysIso } from '@/lib/life/domain/recurrence';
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
  updateRecurring,
  updateTransaction,
  upsertBudget,
} from '@/lib/life/services/finance';
import {
  accountCreateSchema,
  accountUpdateSchema,
  assetCreateSchema,
  assetValuationCreateSchema,
  budgetUpsertSchema,
  categoryCreateSchema,
  categoryUpdateSchema,
  fundContributionCreateSchema,
  recurringCreateSchema,
  recurringUpdateSchema,
  sinkingFundCreateSchema,
  transactionCreateSchema,
  transactionUpdateSchema,
  uuidSchema,
} from '@/lib/life/validation/finance';

export type FinanceActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
  code?: string;
  archivedCategoryId?: string;
};

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === 'string' ? v.trim() : '';
}

function handleError(error: unknown): FinanceActionState {
  unstable_rethrow(error);
  if (error instanceof LifeApiError) {
    return {
      ok: false,
      error: error.message,
      code: error.code,
      ...(error.fieldErrors?.category_id
        ? { archivedCategoryId: error.fieldErrors.category_id }
        : {}),
    };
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
  const { user, supabase } = await requireLifePageUser();
  try {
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

export async function archiveAccountAction(fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = uuidSchema.parse(str(fd, 'id'));
    const archived = str(fd, 'archived') === 'true';
    await updateAccount(supabase, user.id, id, { archived });
    revalidateFinance();
    return { ok: true, message: archived ? 'Рахунок перенесено в архів' : 'Рахунок відновлено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function deleteAccountAction(fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    await deleteAccount(supabase, user.id, uuidSchema.parse(str(fd, 'id')));
    revalidateFinance();
    return { ok: true, message: 'Рахунок видалено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function createCategoryAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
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

export async function archiveCategoryAction(fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = uuidSchema.parse(str(fd, 'id'));
    const archived = str(fd, 'archived') === 'true';
    await updateCategory(supabase, user.id, id, { archived });
    revalidateFinance();
    return { ok: true, message: archived ? 'Категорію перенесено в архів' : 'Категорію відновлено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function deleteCategoryAction(fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    await deleteCategory(supabase, user.id, uuidSchema.parse(str(fd, 'id')));
    revalidateFinance();
    return { ok: true, message: 'Категорію видалено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function createTransactionAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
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
      const { category: savedCategory } = await createCategory(supabase, user.id, category);
      input.category_id = savedCategory.id;
    }
    await createTransaction(supabase, user.id, input);
    if (input.kind === 'expense') revalidateExpenseViews();
    revalidateFinance();
    return { ok: true, message: 'Операцію записано' };
  } catch (e) {
    return handleError(e);
  }
}

export async function deleteTransactionAction(fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    await deleteTransaction(supabase, user.id, uuidSchema.parse(str(fd, 'id')));
    revalidateExpenseViews();
    revalidateFinance();
    return { ok: true, message: 'Операцію видалено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function updateTransactionAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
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
  const { supabase } = await requireLifePageUser();
  try {
    const actual=parseMoneyToMinor(str(fd,'actual_balance'));
    const quote=str(fd,'quoted_minor');
    if(actual===null || !/^-?\d+$/.test(quote)) return {ok:false,error:'Перевір фактичний і обліковий залишки.'};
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
  const { user, supabase } = await requireLifePageUser();
  try {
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
  const { user, supabase } = await requireLifePageUser();
  try {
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

export async function confirmRecurringAction(fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const today = dateInTimeZone(settings.timezone);
    const recurringId = uuidSchema.parse(str(fd, 'recurring_id'));
    const occurrenceDate = str(fd, 'occurrence_date');
    const earlyToday = str(fd, 'early_today') === 'true';

    if (occurrenceDate > today) {
      if (!earlyToday || occurrenceDate > addDaysIso(today, 7)) {
        return {
          ok: false,
          code: 'FUTURE_OCCURRENCE',
          error: 'Достроково можна провести платіж не раніше ніж за 7 днів до дати (з датою сьогодні).',
        };
      }
      await confirmRecurringOccurrence(supabase, user.id, recurringId, {
        occurrence_date: occurrenceDate,
        paid_on: today,
        today,
      });
      revalidateFinance();
      return { ok: true, message: 'Платіж проведено сьогодні' };
    }

    await confirmRecurringOccurrence(supabase, user.id, recurringId, {
      occurrence_date: occurrenceDate,
    });
    revalidateFinance();
    return { ok: true, message: 'Регулярний платіж проведено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function revertPrematureTxAction(fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const today = dateInTimeZone(settings.timezone);
    const txId = uuidSchema.parse(str(fd, 'id'));
    await revertPrematureRecurringTransaction(supabase, user.id, txId, today);
    revalidateExpenseViews();
    revalidateFinance();
    return { ok: true, message: 'Операцію повернуто в заплановані' };
  } catch (e) {
    return handleError(e);
  }
}

export async function deleteRecurringAction(fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    await deleteRecurring(supabase, user.id, uuidSchema.parse(str(fd, 'id')));
    revalidateFinance();
    return { ok: true, message: 'Регулярний шаблон видалено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function createSinkingFundAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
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
    return { ok: true, message: 'Скарбничку створено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function addFundContributionAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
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

export async function deleteSinkingFundAction(fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    await deleteSinkingFund(supabase, user.id, uuidSchema.parse(str(fd, 'id')));
    revalidateFinance();
    return { ok: true, message: 'Скарбничку видалено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function createAssetAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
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
  const { user, supabase } = await requireLifePageUser();
  try {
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

export async function updateAccountAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = uuidSchema.parse(str(fd, 'id'));
    const rawOpening = str(fd, 'opening_balance');
    let openingMinor: number | undefined;
    if (rawOpening !== '') {
      const isNeg = rawOpening.startsWith('-');
      const parsedAbs = parseMoneyToMinor(isNeg ? rawOpening.slice(1) : rawOpening);
      if (parsedAbs === null) return { ok: false, error: 'Некоректний початковий баланс' };
      openingMinor = isNeg ? -parsedAbs : parsedAbs;
    }
    const input = accountUpdateSchema.parse({
      name: str(fd, 'name') || undefined,
      type: (str(fd, 'type') || undefined) as 'cash' | 'card' | 'bank' | 'savings' | undefined,
      ...(openingMinor !== undefined ? { opening_balance_minor: openingMinor } : {}),
    });
    await updateAccount(supabase, user.id, id, input);
    revalidateFinance();
    return { ok: true, message: 'Рахунок оновлено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function updateCategoryAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = uuidSchema.parse(str(fd, 'id'));
    const input = categoryUpdateSchema.parse({
      name: str(fd, 'name'),
    });
    await updateCategory(supabase, user.id, id, input);
    revalidateFinance();
    return { ok: true, message: 'Категорію оновлено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function updateRecurringAction(_prev: FinanceActionState, fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = uuidSchema.parse(str(fd, 'id'));
    const amountMinor = parseMoneyToMinor(str(fd, 'amount'));
    if (amountMinor === null || amountMinor <= 0) return { ok: false, error: 'Вкажіть коректну суму' };
    const input = recurringUpdateSchema.parse({
      amount_minor: amountMinor,
      account_id: str(fd, 'account_id'),
      category_id: str(fd, 'category_id'),
      note: str(fd, 'note') || null,
      freq: str(fd, 'freq') as 'weekly' | 'monthly' | 'yearly',
      next_occurrence: str(fd, 'next_occurrence') || undefined,
    });
    await updateRecurring(supabase, user.id, id, input);
    revalidateFinance();
    return { ok: true, message: 'Регулярний платіж оновлено' };
  } catch (e) {
    return handleError(e);
  }
}

export async function deleteAssetAction(fd: FormData): Promise<FinanceActionState> {
  const { user, supabase } = await requireLifePageUser();
  try {
    await deleteAsset(supabase, user.id, uuidSchema.parse(str(fd, 'id')));
    revalidateFinance();
    return { ok: true, message: 'Актив видалено' };
  } catch (e) {
    return handleError(e);
  }
}
