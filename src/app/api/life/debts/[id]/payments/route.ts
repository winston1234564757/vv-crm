import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { createDebtPayment } from '@/lib/life/services/debts';
import { debtPaymentCreateSchema } from '@/lib/life/validation/debts';
import { uuidSchema } from '@/lib/life/validation/finance';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const debtId = uuidSchema.parse((await params).id);
    const body = await request.json().catch(() => ({}));
    const input = debtPaymentCreateSchema.parse(body);
    const { payment, created } = await createDebtPayment(supabase, user.id, debtId, input);
    return ok({ payment }, created ? 201 : 200);
  } catch (error) {
    return errorResponse(error);
  }
}
