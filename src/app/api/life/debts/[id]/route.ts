import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { deleteDebt, getDebtDetail } from '@/lib/life/services/debts';
import { uuidSchema } from '@/lib/life/validation/finance';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const id = uuidSchema.parse((await params).id);
    const detail = await getDebtDetail(supabase, user.id, id);
    return ok(detail);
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
