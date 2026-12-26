import { describe, expect, it } from 'vitest';
import { loginSchema, logoutSchema, refreshSchema, todayQuerySchema } from '@/lib/life/validation/auth';

describe('life validation schemas', () => {
  it('parses login payload and trims email', () => {
    const parsed = loginSchema.parse({ email: '  Me@Example.com ', password: 'secret' });
    expect(parsed.email).toBe('Me@Example.com');
  });

  it('rejects invalid login payloads', () => {
    expect(loginSchema.safeParse({ email: 'not-an-email', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'me@example.com', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({}).success).toBe(false);
  });

  it('validates refresh/logout/today query', () => {
    expect(refreshSchema.safeParse({ refresh_token: 'r' }).success).toBe(true);
    expect(refreshSchema.safeParse({}).success).toBe(false);
    expect(logoutSchema.safeParse({}).success).toBe(true);
    expect(logoutSchema.safeParse({ refresh_token: 'r' }).success).toBe(true);
    expect(todayQuerySchema.safeParse({}).success).toBe(true);
    expect(todayQuerySchema.safeParse({ date: '2026-12-23' }).success).toBe(true);
    expect(todayQuerySchema.safeParse({ date: '2026-02-30' }).success).toBe(false);
  });
});
