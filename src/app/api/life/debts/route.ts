import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { createDebt, listDebts } from '@/lib/life/services/debts';
import { debtCreateSchema, debtDirectionSchema } from '@/lib/life/validation/debts';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const sp = request.nextUrl.searchParams;
    const dirRaw = sp.get('direction');
    const direction = dirRaw ? debtDirectionSchema.parse(dirRaw) : undefined;
    const statusRaw = sp.get('status');
    const status = statusRaw === 'open' || statusRaw === 'closed' ? statusRaw : undefined;
    const debts = await listDebts(supabase, user.id, { direction, status });
    return ok({ debts });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const body = await request.json().catch(() => ({}));
    const input = debtCreateSchema.parse(body);
    const { debt, created } = await createDebt(supabase, user.id, input);
    return ok({ debt }, created ? 201 : 200);
  } catch (error) {
    return errorResponse(error);
  }
}
