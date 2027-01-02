import { describe, expect, it, vi, beforeEach } from 'vitest';

const mockRequireLifeApiUser = vi.fn();
const mockRefreshSession = vi.fn();
const mockSignOut = vi.fn();
const mockGetEnv = vi.fn(() => ({
  url: 'https://example.supabase.co',
  anonKey: 'anon-key',
}));

vi.mock('@/lib/life/auth', () => ({
  requireLifeApiUser: (...args: unknown[]) => mockRequireLifeApiUser(...args),
}));

vi.mock('@/lib/life/supabase/server', () => ({
  getLifeSupabaseEnv: () => mockGetEnv(),
}));

vi.mock('@/lib/life/config', () => ({
  isLifeEmailAllowed: (email: string | null | undefined) =>
    (email ?? '').toLowerCase() === 'owner@example.com',
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: (
    _url: string,
    _key: string,
    opts: {
      cookies: {
        setAll: (
          c: { name: string; value: string; options?: Record<string, unknown> }[],
        ) => void;
      };
    },
  ) => ({
    auth: {
      refreshSession: async (tokens: { refresh_token: string }) => {
        const res = await mockRefreshSession(tokens);
        if (res?.data?.session) {
          // Match real @supabase/ssr default where httpOnly is explicitly false
          opts.cookies.setAll([
            {
              name: 'sb-test-auth-token',
              value: 'cookie-val',
              options: { path: '/', httpOnly: false, sameSite: 'lax' },
            },
          ]);
        }
        return res;
      },
      signOut: (...args: unknown[]) => mockSignOut(...args),
    },
  }),
}));

describe('POST /api/life/auth/web-session', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const { LifeApiError } = await import('@/lib/life/api/response');
    mockRequireLifeApiUser.mockRejectedValue(
      new LifeApiError('UNAUTHENTICATED', 'Потрібна авторизація', 401),
    );
    const { POST } = await import('@/app/api/life/auth/web-session/route');
    const req = new Request('https://mobimarket-ua.vercel.app/api/life/auth/web-session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refresh_token: 'ref-123' }),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('rejects mismatched refresh_token owner with 403 and signs out local client', async () => {
    mockRequireLifeApiUser.mockResolvedValue({
      user: { id: 'u1', email: 'owner@example.com' },
      accessToken: 'acc-1',
      supabase: {},
    });
    mockRefreshSession.mockResolvedValue({
      data: {
        user: { id: 'u2', email: 'other@example.com' },
        session: { access_token: 'acc-2', refresh_token: 'ref-2', expires_at: 2000000000 },
      },
      error: null,
    });
    const { POST } = await import('@/app/api/life/auth/web-session/route');
    const req = new Request('https://mobimarket-ua.vercel.app/api/life/auth/web-session', {
      method: 'POST',
      headers: {
        authorization: 'Bearer acc-1',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: 'ref-other-user' }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('cryptographically validates refresh_token and enforces HttpOnly, Secure, SameSite=Lax cookies', async () => {
    mockRequireLifeApiUser.mockResolvedValue({
      user: { id: 'u1', email: 'owner@example.com' },
      accessToken: 'acc-1',
      supabase: {},
    });
    mockRefreshSession.mockResolvedValue({
      data: {
        user: { id: 'u1', email: 'owner@example.com' },
        session: {
          access_token: 'acc-fresh',
          refresh_token: 'ref-fresh',
          expires_at: 2000000000,
        },
      },
      error: null,
    });
    const { POST } = await import('@/app/api/life/auth/web-session/route');
    const req = new Request('https://mobimarket-ua.vercel.app/api/life/auth/web-session', {
      method: 'POST',
      headers: {
        authorization: 'Bearer acc-1',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: 'ref-123' }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
    const setCookie = res.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain('sb-test-auth-token=cookie-val');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
    expect(setCookie.toLowerCase()).toContain('samesite=lax');
    const body = await res.json();
    expect(body.data.ok).toBe(true);
    expect(body.data.access_token).toBe('acc-fresh');
    expect(body.data.refresh_token).toBe('ref-fresh');
  });
});
