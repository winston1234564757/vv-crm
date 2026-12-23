import { describe, expect, it } from 'vitest';
import moneyCases from '../../../tests/fixtures/life-os/money-cases.json';
import { formatMinor, parseMoneyToMinor } from '@/lib/life/domain/money';

describe('life money helpers', () => {
  it.each(moneyCases.parse)('parses "$input" -> $minor', ({ input, minor }) => {
    expect(parseMoneyToMinor(input)).toBe(minor);
  });

  it.each(moneyCases.format)('formats $minor -> "$formatted"', ({ minor, formatted }) => {
    expect(formatMinor(minor)).toBe(formatted);
  });

  it('rejects amounts beyond safe integers', () => {
    expect(parseMoneyToMinor('999999999999999999')).toBeNull();
  });

  it('throws when formatting non-integer minor units', () => {
    expect(() => formatMinor(1.5)).toThrow();
  });
});
