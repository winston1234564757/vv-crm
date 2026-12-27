import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { createCategory, listCategories } from '@/lib/life/services/finance';
import { categoryCreateSchema } from '@/lib/life/validation/finance';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const categories = await listCategories(supabase, user.id, true);
    return ok({ categories });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const body = await request.json().catch(() => ({}));
    const input = categoryCreateSchema.parse(body);
    const { category, created } = await createCategory(supabase, user.id, input);
    return ok({ category }, created ? 201 : 200);
  } catch (error) {
    return errorResponse(error);
  }
}
