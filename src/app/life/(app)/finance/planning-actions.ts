'use server';

import { revalidatePath } from 'next/cache';
import { ZodError } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import { requireLifePageUser } from '@/lib/life/auth';
import { confirmPayout } from '@/lib/life/services/payouts';
import { saveReserves } from '@/lib/life/services/reserves';

export async function saveBudgetPlanAction(input: unknown): Promise<{ revision?: number; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const saved = await saveReserves(supabase, user.id, input);
    revalidatePath('/life/finance');
    return saved;
  } catch (error) {
    if (error instanceof LifeApiError) return { error: error.message };
    if (error instanceof ZodError) return { error: 'Перевір назви, дати, суми й період плану.' };
    return { error: 'Не вдалося зберегти план бюджету. Спробуй ще раз.' };
  }
}

export async function confirmCrmPayoutAction(
  _state: { error?: string },
  fields: FormData,
): Promise<{ error?: string }> {
  const { user } = await requireLifePageUser();
  try {
    await confirmPayout(user.id, {
      source_id: fields.get('source_id'),
      account_id: fields.get('account_id'),
      category_id: fields.get('category_id'),
    });
    revalidatePath('/life');
    revalidatePath('/life/finance');
    return {};
  } catch (error) {
    if (error instanceof LifeApiError) return { error: error.message };
    return { error: 'Не вдалося підтвердити виплату. Перевір рахунок і категорію та спробуй ще раз.' };
  }
}
