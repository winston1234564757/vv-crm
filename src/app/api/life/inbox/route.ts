import { z } from 'zod';
import { lifeOwner } from '@/lib/life/api/owner';
import { errorResponse, fail, LifeApiError, ok } from '@/lib/life/api/response';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import type { Area, Entry } from '@/lib/life/domain/journal';
import { planSnapshot, savePlan } from '@/lib/life/services/plan';

export const dynamic = 'force-dynamic';

const inboxAreaInputSchema = z.enum([
  'personal',
  'money',
  'finance',
  'shop',
  'health',
  'kitchen',
  'car',
  'home',
  'people',
  'growth',
]);

const capture = z
  .object({
    id: z.string().uuid(),
    day: z.string().refine(isValidIsoDate),
    title: z.string().trim().min(1).max(140),
    text: z.string().trim().max(1000).optional(),
    area: inboxAreaInputSchema.optional(),
    owner: z.string().uuid().optional(),
  })
  .strict();

function normalizeJournalArea(area: z.infer<typeof inboxAreaInputSchema> | undefined): Area {
  if (!area) return 'personal';
  return area === 'finance' ? 'money' : area;
}

export async function POST(request: Request) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const input = capture.parse(await request.json().catch(() => null));
    if (!request.headers.has('authorization') && input.owner !== user.id) {
      return fail('OWNER_CHANGED', 'Змінився обліковий запис.', 403);
    }

    const row: Entry = {
      id: input.id,
      day: input.day,
      kind: 'thought',
      area: normalizeJournalArea(input.area),
      title: input.title,
      archived: false,
      due: '',
      completed: '',
      text: input.text ?? '',
    };

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const { body, revision } = await planSnapshot(supabase, user.id);
      const existing = body.journal ?? [];
      if (existing.some((e) => e.id === input.id)) return ok({ id: input.id });
      if (existing.length >= 300) return fail('FULL', 'У журналі вже 300 записів.', 409);
      try {
        await savePlan(supabase, user.id, { revision, body: { ...body, journal: [row, ...existing] } });
        return ok({ id: row.id });
      } catch (error) {
        if (attempt === 0 && error instanceof LifeApiError && error.status === 409) {
          continue;
        }
        throw error;
      }
    }

    throw new LifeApiError('STALE_PLAN', 'План щойно оновився, спробуй ще раз', 409);
  } catch (e) {
    return errorResponse(e);
  }
}
