import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST as loginPOST } from '@/app/api/life/auth/login/route';
import { GET as bootstrapGET } from '@/app/api/life/bootstrap/route';

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('life api auth guards', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns 401 on protected endpoints without bearer token', async () => {
    const res = await bootstrapGET(new Request('http://localhost/api/life/bootstrap'));
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe('UNAUTHENTICATED');
  });

  it('returns 400 with fieldErrors for invalid login payload', async () => {
    const res = await loginPOST(
      jsonRequest('http://localhost/api/life/auth/login', { email: 'bad', password: '' })
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fieldErrors.email).toBeTruthy();
    expect(body.error.fieldErrors.password).toBeTruthy();
  });

  it('rejects non-allowlisted email and fails closed without LIFE_OS_EMAIL', async () => {
    vi.stubEnv('LIFE_OS_EMAIL', 'owner@example.com');
    const forbidden = await loginPOST(
      jsonRequest('http://localhost/api/life/auth/login', { email: 'other@example.com', password: 'secret' })
    );
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).error.code).toBe('FORBIDDEN_EMAIL');

    vi.stubEnv('LIFE_OS_EMAIL', '');
    const closed = await loginPOST(
      jsonRequest('http://localhost/api/life/auth/login', { email: 'owner@example.com', password: 'secret' })
    );
    expect(closed.status).toBe(403);
    expect((await closed.json()).error.code).toBe('FORBIDDEN_EMAIL');
  });
});
