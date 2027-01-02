import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import { errorResponse, LifeApiError } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { isLifeEmailAllowed } from '@/lib/life/config';
import { getLifeSupabaseEnv } from '@/lib/life/supabase/server';
import { refreshSchema } from '@/lib/life/validation/auth';

export const dynamic = 'force-dynamic';

type PendingCookie = {
  name: string;
  value: string;
  options?: CookieOptions;
};

/**
 * POST /api/life/auth/web-session
 * Validates the authenticated Android Bearer user AND cryptographically binds & validates
 * the supplied refresh_token via refreshSession(), then issues HttpOnly Supabase SSR cookies
 * so the embedded Life OS Craft Edition V2 WebView opens signed in with zero double login.
 */
export async function POST(request: Request) {
  try {
    const auth = await requireLifeApiUser(request);
    const body = refreshSchema.parse(await request.json().catch(() => ({})));
    const { url, anonKey } = getLifeSupabaseEnv();

    const pendingCookies: PendingCookie[] = [];
    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll: () => [],
        setAll(cookiesToSet) {
          pendingCookies.push(...cookiesToSet);
        },
      },
    });

    const { data, error } = await supabase.auth.refreshSession({
      refresh_token: body.refresh_token,
    });

    if (error || !data.session || !data.user) {
      throw new LifeApiError('UNAUTHENTICATED', 'Сесія недійсна, увійдіть ще раз', 401);
    }

    if (data.user.id !== auth.user.id || !isLifeEmailAllowed(data.user.email)) {
      await supabase.auth.signOut({ scope: 'local' });
      throw new LifeApiError('FORBIDDEN_EMAIL', 'Цей акаунт не має доступу до Life OS', 403);
    }

    const expiresAt =
      data.session.expires_at ?? Math.floor(Date.now() / 1000) + (data.session.expires_in ?? 3600);

    const response = NextResponse.json(
      {
        data: {
          ok: true,
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
          expires_at: expiresAt,
          email: data.user.email ?? auth.user.email ?? '',
        },
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'private, no-store',
        },
      },
    );

    const isSecure = request.url.startsWith('https://') || process.env.NODE_ENV === 'production';
    for (const cookie of pendingCookies) {
      response.cookies.set(cookie.name, cookie.value, {
        ...cookie.options,
        path: cookie.options?.path ?? '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: isSecure,
      });
    }

    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
