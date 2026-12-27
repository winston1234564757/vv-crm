import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { createTransaction, listTransactions } from '@/lib/life/services/finance';
import { transactionCreateSchema, transactionKindSchema } from '@/lib/life/validation/finance';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const sp = request.nextUrl.searchParams;
    const kindRaw = sp.get('kind');
    const kind = kindRaw ? transactionKindSchema.parse(kindRaw) : undefined;
    const transactions = await listTransactions(supabase, user.id, {
      from: sp.get('from') ?? undefined,
      to: sp.get('to') ?? undefined,
      account_id: sp.get('account_id') ?? undefined,
      category_id: sp.get('category_id') ?? undefined,
      kind,
      search: sp.get('search') ?? undefined,
      limit: sp.get('limit') ? Number(sp.get('limit')) : undefined,
      offset: sp.get('offset') ? Number(sp.get('offset')) : undefined,
    });
    return ok({ transactions });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const body = await request.json().catch(() => ({}));
    const input = transactionCreateSchema.parse(body);
    const { transaction, created } = await createTransaction(supabase, user.id, input);
    return ok({ transaction }, created ? 201 : 200);
  } catch (error) {
    return errorResponse(error);
  }
}
