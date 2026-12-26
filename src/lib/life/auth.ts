import { redirect } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { isLifeEmailAllowed } from '@/lib/life/config';
import { LifeApiError } from '@/lib/life/api/response';
import { createLifeBearerClient, createLifeServerClient, type LifeSupabase } from '@/lib/life/supabase/server';

export type LifePageAuth = { user: User; supabase: LifeSupabase };
export type LifeApiAuth = { user: User; supabase: LifeSupabase; accessToken: string };

export async function getLifePageAuth(): Promise<LifePageAuth | null> {
  const supabase = await createLifeServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  if (!isLifeEmailAllowed(data.user.email)) return null;
  return { user: data.user, supabase };
}

export async function requireLifePageUser(): Promise<LifePageAuth> {
  const auth = await getLifePageAuth();
  if (!auth) redirect('/life/login');
  return auth;
}

export async function requireLifeApiUser(request: Request): Promise<LifeApiAuth> {
  const header = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  const accessToken = match?.[1]?.trim();
  if (!accessToken) {
    throw new LifeApiError('UNAUTHENTICATED', 'Потрібна авторизація', 401);
  }
  const supabase = createLifeBearerClient(accessToken);
  const { data, error } = await supabase.auth.getUser(accessToken);
  if (error || !data.user) {
    throw new LifeApiError('UNAUTHENTICATED', 'Сесія недійсна, увійдіть ще раз', 401);
  }
  if (!isLifeEmailAllowed(data.user.email)) {
    throw new LifeApiError('FORBIDDEN_EMAIL', 'Цей акаунт не має доступу до Life OS', 403);
  }
  return { user: data.user, supabase, accessToken };
}
