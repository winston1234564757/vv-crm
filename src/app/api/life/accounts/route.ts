import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { createAccount, listAccountsWithBalances } from '@/lib/life/services/finance';
import { accountCreateSchema } from '@/lib/life/validation/finance';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const accounts = await listAccountsWithBalances(supabase, user.id);
    return ok({ accounts });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const body = await request.json().catch(() => ({}));
    const input = accountCreateSchema.parse(body);
    const { account, created } = await createAccount(supabase, user.id, input);
    return ok({ account }, created ? 201 : 200);
  } catch (error) {
    return errorResponse(error);
  }
}
