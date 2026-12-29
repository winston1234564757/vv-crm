'use server';

import { revalidatePath } from 'next/cache';
import { LifeApiError } from '@/lib/life/api/response';
import { requireLifePageUser } from '@/lib/life/auth';
import { updateTask } from '@/lib/life/services/tasks';
import { idSchema, postponementReviewSchema } from '@/lib/life/validation/tasks';

export async function savePostponementReview(taskId: string, count: number, form: FormData): Promise<{ error?: string }> {
  const id = idSchema.safeParse(taskId);
  const review = postponementReviewSchema.safeParse({ count, reason: form.get('reason') });
  if (!id.success || !review.success) return { error: 'Перевір причину перенесення.' };

  const { supabase, user } = await requireLifePageUser();
  try {
    await updateTask(supabase, user.id, id.data, { postponement_review: review.data });
    revalidatePath('/life/tasks/' + id.data);
    return {};
  } catch (error) {
    return { error: error instanceof LifeApiError ? error.message : 'Не вдалося зберегти причину. Спробуй ще раз.' };
  }
}
