import { expect, it } from 'vitest';
import { defaultEveningWindow, inEveningWindow, isEveningWindow } from '../life/domain/evening-review';

it('shows from 18:00 inclusive to 22:00 exclusive in the profile timezone', () => {
  for (const [value, visible] of [
    ['2026-12-29T15:59:00Z', false],
    ['2026-12-29T16:00:00Z', true],
    ['2026-12-29T19:59:00Z', true],
    ['2026-12-29T20:00:00Z', false],
    ['2026-07-29T15:00:00Z', true],
  ] as const) {
    expect(inEveningWindow(new Date(value), 'Europe/Kyiv', defaultEveningWindow)).toBe(visible);
  }
});

it('validates same-day windows and uses the custom boundary', () => {
  expect(isEveningWindow({ start: '20:15', end: '21:00' })).toBe(true);
  expect(isEveningWindow({ start: '22:00', end: '18:00' })).toBe(false);
  expect(isEveningWindow({ start: '18:00', end: '18:00' })).toBe(false);
  expect(isEveningWindow({ start: '18:00', end: '24:00' })).toBe(false);
  expect(inEveningWindow(new Date('2026-12-29T18:15:00Z'), 'Europe/Kyiv', {
    start: '20:15', end: '21:00',
  })).toBe(true);
});
