export function getLifeAllowedEmail(): string | null {
  const value = process.env.LIFE_OS_EMAIL?.trim().toLowerCase();
  return value ? value : null;
}

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

/** Fail closed: without LIFE_OS_EMAIL nobody is allowed. */
export function isLifeEmailAllowed(email: string | null | undefined): boolean {
  const allowed = getLifeAllowedEmail();
  if (!allowed) return false;
  return normalizeEmail(email) === allowed;
}
