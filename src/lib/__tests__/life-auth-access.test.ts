import { afterEach, describe, expect, it, vi } from 'vitest';
import { isLifeEmailAllowed, normalizeEmail } from '@/lib/life/config';

describe('life email allowlist', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('fails closed when LIFE_OS_EMAIL is missing or blank', () => {
    vi.stubEnv('LIFE_OS_EMAIL', '');
    expect(isLifeEmailAllowed('me@example.com')).toBe(false);
    vi.stubEnv('LIFE_OS_EMAIL', '   ');
    expect(isLifeEmailAllowed('me@example.com')).toBe(false);
  });

  it('allows only the configured email case-insensitively', () => {
    vi.stubEnv('LIFE_OS_EMAIL', '  Owner@Example.com ');
    expect(isLifeEmailAllowed('owner@example.COM')).toBe(true);
    expect(isLifeEmailAllowed('  OWNER@example.com')).toBe(true);
    expect(isLifeEmailAllowed('other@example.com')).toBe(false);
    expect(isLifeEmailAllowed(null)).toBe(false);
    expect(isLifeEmailAllowed(undefined)).toBe(false);
    expect(normalizeEmail(null)).toBe('');
  });
});
