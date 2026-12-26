const GROUP_SEPARATORS = /[\s\u00A0\u202F]/g;
const MONEY_INPUT = /^\d+(?:[.,]\d{1,2})?$/;

/** Parses a user money string ("1 234,56", "1234.56") to integer kopecks; invalid/negative -> null. */
export function parseMoneyToMinor(raw: string): number | null {
  const cleaned = raw.trim().replace(GROUP_SEPARATORS, '');
  if (!MONEY_INPUT.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split(/[.,]/);
  const minor = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Formats integer kopecks for UI: 123456 -> "1 234,56 ₴". */
export function formatMinor(minor: number): string {
  if (!Number.isSafeInteger(minor)) {
    throw new Error('formatMinor expects safe integer minor units');
  }
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${grouped},${frac} ₴`;
}
