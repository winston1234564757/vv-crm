import { errorResponse, LifeApiError, ok } from '@/lib/life/api/response';
import { isLifeEmailAllowed } from '@/lib/life/config';
import { createLifeAnonClient } from '@/lib/life/supabase/server';
import { refreshSchema } from '@/lib/life/validation/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = refreshSchema.parse(await request.json().catch(() => ({})));
    const supabase = createLifeAnonClient();
    const { data, error } = await supabase.auth.refreshSession({ refresh_token: body.refresh_token });
    if (error || !data.session || !data.user) {
      throw new LifeApiError('UNAUTHENTICATED', 'Сесія прострочена, увійдіть ще раз', 401);
    }
    if (!isLifeEmailAllowed(data.user.email)) {
      await supabase.auth.signOut({ scope: 'local' });
      throw new LifeApiError('FORBIDDEN_EMAIL', 'Цей акаунт не має доступу до Life OS', 403);
    }
    const expiresAt = data.session.expires_at ?? Math.floor(Date.now() / 1000) + data.session.expires_in;
    return ok({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: expiresAt,
      email: data.user.email ?? '',
    });
  } catch (error) {
    return errorResponse(error);
  }
}
