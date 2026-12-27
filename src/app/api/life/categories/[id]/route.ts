import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { deleteCategory, updateCategory } from '@/lib/life/services/finance';
import { categoryUpdateSchema, uuidSchema } from '@/lib/life/validation/finance';

export const dynamic = 'force-dynamic';

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const id = uuidSchema.parse((await params).id);
    const body = await request.json().catch(() => ({}));
    const input = categoryUpdateSchema.parse(body);
    const category = await updateCategory(supabase, user.id, id, input);
    return ok({ category });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const id = uuidSchema.parse((await params).id);
    await deleteCategory(supabase, user.id, id);
    return ok({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
