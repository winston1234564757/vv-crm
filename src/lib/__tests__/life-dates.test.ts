import { describe, expect, it } from 'vitest';
import {
  dateInTimeZone,
  formatDateTimeInTimeZone,
  isValidIsoDate,
  timeZoneOffsetMs,
  utcIsoToZonedLocalInput,
  zonedDateParts,
  zonedDayRangeUtc,
  zonedLocalInputToUtcIso,
} from '@/lib/life/domain/dates';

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

describe('life timezone day ranges and wall time', () => {
  it('computes Europe/Kyiv day bounds in winter and summer', () => {
    expect(zonedDayRangeUtc('Europe/Kyiv', '2026-12-26')).toEqual({
      startUtc: '2026-12-25T22:00:00.000Z',
      endUtc: '2026-12-26T22:00:00.000Z',
    });
    expect(zonedDayRangeUtc('Europe/Kyiv', '2026-07-01')).toEqual({
      startUtc: '2026-06-30T21:00:00.000Z',
      endUtc: '2026-07-01T21:00:00.000Z',
    });
  });

  it('handles DST transition days', () => {
    expect(zonedDayRangeUtc('Europe/Kyiv', '2026-03-29')).toEqual({
      startUtc: '2026-03-28T22:00:00.000Z',
      endUtc: '2026-03-29T21:00:00.000Z',
    });
    expect(zonedDayRangeUtc('Europe/Kyiv', '2026-10-25')).toEqual({
      startUtc: '2026-10-24T21:00:00.000Z',
      endUtc: '2026-10-25T22:00:00.000Z',
    });
  });

  it('converts datetime-local input in profile timezone to UTC and back', () => {
    expect(zonedLocalInputToUtcIso('2026-12-26T10:30', 'Europe/Kyiv')).toBe('2026-12-26T08:30:00.000Z');
    expect(zonedLocalInputToUtcIso('2026-07-01T10:30', 'Europe/Kyiv')).toBe('2026-07-01T07:30:00.000Z');
    expect(zonedLocalInputToUtcIso('bad', 'Europe/Kyiv')).toBeNull();
    expect(utcIsoToZonedLocalInput('2026-12-26T08:30:00.000Z', 'Europe/Kyiv')).toBe('2026-12-26T10:30');
    expect(utcIsoToZonedLocalInput('2026-07-01T07:30:00.000Z', 'Europe/Kyiv')).toBe('2026-07-01T10:30');
  });

  it('formats date-time for UI', () => {
    expect(formatDateTimeInTimeZone('2026-12-26T08:30:00.000Z', 'Europe/Kyiv')).toBe('26.12.2026 10:30');
  });

  it('exposes zoned parts and UTC offsets in winter and summer', () => {
    expect(zonedDateParts(new Date('2026-12-26T22:30:15.000Z'), 'Europe/Kyiv')).toEqual({
      year: 2026,
      month: 12,
      day: 27,
      hour: 0,
      minute: 30,
      second: 15,
    });
    expect(timeZoneOffsetMs(new Date('2026-12-26T08:30:00.000Z'), 'Europe/Kyiv')).toBe(2 * 60 * 60 * 1000);
    expect(timeZoneOffsetMs(new Date('2026-07-01T07:30:00.000Z'), 'Europe/Kyiv')).toBe(3 * 60 * 60 * 1000);
  });

  it('normalizes nonexistent spring-forward wall time and picks winter time on fall-back overlap', () => {
    // 2026-03-29 03:30 does not exist in Europe/Kyiv (clocks jump 03:00 -> 04:00): normalize to 04:30 EEST.
    expect(zonedLocalInputToUtcIso('2026-03-29T03:30', 'Europe/Kyiv')).toBe('2026-03-29T01:30:00.000Z');
    // 2026-10-25 03:30 happens twice; deterministically pick the winter (EET, UTC+2) variant.
    expect(zonedLocalInputToUtcIso('2026-10-25T03:30', 'Europe/Kyiv')).toBe('2026-10-25T01:30:00.000Z');
    expect(utcIsoToZonedLocalInput('2026-10-25T01:30:00.000Z', 'Europe/Kyiv')).toBe('2026-10-25T03:30');
  });

  it('rejects invalid calendar dates/times and returns empty strings for invalid instants', () => {
    expect(zonedLocalInputToUtcIso('2026-02-30T10:00', 'Europe/Kyiv')).toBeNull();
    expect(zonedLocalInputToUtcIso('2026-12-26T24:00', 'Europe/Kyiv')).toBeNull();
    expect(utcIsoToZonedLocalInput('not-a-date', 'Europe/Kyiv')).toBe('');
    expect(formatDateTimeInTimeZone('not-a-date', 'Europe/Kyiv')).toBe('');
  });
});
