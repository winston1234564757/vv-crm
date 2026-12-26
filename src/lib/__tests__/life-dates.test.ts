import { describe, expect, it } from 'vitest';
import { dateInTimeZone, isValidIsoDate } from '@/lib/life/domain/dates';

describe('life date helpers', () => {
  it('computes today in Europe/Kyiv across winter/summer boundaries', () => {
    expect(dateInTimeZone('Europe/Kyiv', new Date('2026-12-23T21:59:59Z'))).toBe('2026-12-23');
    expect(dateInTimeZone('Europe/Kyiv', new Date('2026-12-23T22:00:00Z'))).toBe('2026-12-24');
    expect(dateInTimeZone('Europe/Kyiv', new Date('2026-07-01T20:59:59Z'))).toBe('2026-07-01');
    expect(dateInTimeZone('Europe/Kyiv', new Date('2026-07-01T21:00:00Z'))).toBe('2026-07-02');
  });

  it('handles month/year boundary in Europe/Kyiv', () => {
    expect(dateInTimeZone('Europe/Kyiv', new Date('2026-12-31T22:00:00Z'))).toBe('2027-01-01');
  });

  it('validates calendar ISO dates strictly', () => {
    expect(isValidIsoDate('2026-12-23')).toBe(true);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('23.12.2026')).toBe(false);
    expect(isValidIsoDate('2026-12-23T00:00:00Z')).toBe(false);
  });
});
