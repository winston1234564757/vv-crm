import { describe, expect, it } from 'vitest';
import {
  clampLoggedMinutes,
  computeElapsedTimerMinutes,
} from '@/lib/life/domain/focus-timer';

describe('focus-timer session logging helpers (Review Focus #3)', () => {
  it('computes real elapsed minutes on partial stop and ignores trivial <30s stops', () => {
    expect(computeElapsedTimerMinutes(2700, 1980)).toBe(12);
    expect(computeElapsedTimerMinutes(2700, 0)).toBe(45);
    expect(computeElapsedTimerMinutes(2700, 2690)).toBe(0);
    expect(computeElapsedTimerMinutes(2700, 2665)).toBe(1);
    expect(computeElapsedTimerMinutes(0, 0)).toBe(0);
  });

  it('clamps logged_minutes strictly within 0..10080 on positive or negative deltas', () => {
    expect(clampLoggedMinutes(90, 60)).toBe(150);
    expect(clampLoggedMinutes(10050, 60)).toBe(10080);
    expect(clampLoggedMinutes(15, -30)).toBe(0);
    expect(clampLoggedMinutes(0, 0)).toBe(0);
  });
});
