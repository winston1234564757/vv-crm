import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { createLifeAnonClient } from '@/lib/life/supabase/server';
import { logoutSchema } from '@/lib/life/validation/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const { accessToken } = await requireLifeApiUser(request);
    const body = logoutSchema.parse(await request.json().catch(() => ({})));
    if (body.refresh_token) {
      const supabase = createLifeAnonClient();
      const { data } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: body.refresh_token,
      });
      if (data.session) {
        await supabase.auth.signOut({ scope: 'global' }).catch(() => undefined);
      }
    }
    return ok({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
