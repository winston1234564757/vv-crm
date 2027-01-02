import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

export type LifeSupabase = SupabaseClient;

export function getLifeSupabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY for Life OS');
  }
  return { url, anonKey };
}

/** Cookie-based SSR client for /life pages and server actions. RLS uses the user's JWT. */
export async function createLifeServerClient(): Promise<LifeSupabase> {
  const { url, anonKey } = getLifeSupabaseEnv();
  const cookieStore = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          const isProd = process.env.NODE_ENV === 'production';
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: 'lax',
              secure: isProd,
            }),
          );
        } catch {
          // Server Component call: safe to ignore, proxy refreshes the session cookie.
        }
      },
    },
  });
}

/** User-scoped client for Android Bearer requests; RLS applies with the access token. */
export function createLifeBearerClient(accessToken: string): LifeSupabase {
  const { url, anonKey } = getLifeSupabaseEnv();
  return createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Anonymous client for login/refresh/logout endpoints only. */
export function createLifeAnonClient(): LifeSupabase {
  const { url, anonKey } = getLifeSupabaseEnv();
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
