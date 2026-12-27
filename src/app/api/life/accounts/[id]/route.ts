import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { deleteAccount, updateAccount } from '@/lib/life/services/finance';
import { accountUpdateSchema, uuidSchema } from '@/lib/life/validation/finance';

export const dynamic = 'force-dynamic';

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const id = uuidSchema.parse((await params).id);
    const body = await request.json().catch(() => ({}));
    const input = accountUpdateSchema.parse(body);
    const account = await updateAccount(supabase, user.id, id, input);
    return ok({ account });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const id = uuidSchema.parse((await params).id);
    await deleteAccount(supabase, user.id, id);
    return ok({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
