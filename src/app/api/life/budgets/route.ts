import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { deleteBudget, getBudgetsForMonth, upsertBudget } from '@/lib/life/services/finance';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { budgetUpsertSchema, monthSchema, uuidSchema } from '@/lib/life/validation/finance';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const rawMonth = request.nextUrl.searchParams.get('month') ?? dateInTimeZone(settings.timezone).slice(0, 7);
    const month = monthSchema.parse(rawMonth);
    const result = await getBudgetsForMonth(supabase, user.id, month);
    return ok(result);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const body = await request.json().catch(() => ({}));
    const input = budgetUpsertSchema.parse(body);
    const budget = await upsertBudget(supabase, user.id, input);
    return ok({ budget });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const categoryId = uuidSchema.parse(request.nextUrl.searchParams.get('category_id'));
    const month = monthSchema.parse(request.nextUrl.searchParams.get('month'));
    await deleteBudget(supabase, user.id, categoryId, month);
    return ok({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
