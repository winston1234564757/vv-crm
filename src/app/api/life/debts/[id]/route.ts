import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { deleteDebt, getDebtDetail, listDebtTerms } from '@/lib/life/services/debts';
import { uuidSchema } from '@/lib/life/validation/finance';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const id = uuidSchema.parse((await params).id);
    const [detail, terms] = await Promise.all([
      getDebtDetail(supabase, user.id, id), listDebtTerms(supabase, user.id, id),
    ]);
    return ok({...detail, terms});
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const id = uuidSchema.parse((await params).id);
    await deleteDebt(supabase, user.id, id);
    return ok({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
