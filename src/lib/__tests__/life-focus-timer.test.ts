import { describe, expect, it } from 'vitest';
import {
  clampLoggedMinutes,
  computeAppliedMinutesDelta,
  computeElapsedTimerMinutes,
  resolveFocusTimerTarget,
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

  it('resolves explicit override target over stale activeFocusTask for quick replacement (Review C1)', () => {
    const staleTask = { id: 'old-task', title: 'Складна задача' };
    const quickTask = { id: 'quick-task', title: 'Швидка заміна 10 хв' };
    expect(resolveFocusTimerTarget('Швидка дія · 10 хв', staleTask, quickTask)).toEqual({
      taskId: 'quick-task',
      title: 'Швидка заміна 10 хв',
    });
    expect(resolveFocusTimerTarget('Мікро-крок · 5 хв', staleTask)).toEqual({
      taskId: 'old-task',
      title: 'Складна задача',
    });
    expect(resolveFocusTimerTarget('Свідома пауза · 15 хв', staleTask, null)).toEqual({
      taskId: null,
      title: 'Свідома пауза · 15 хв',
    });
  });

  it('computes exact appliedDelta near 10080 cap so Undo restores previous minutes (Review I12)', () => {
    expect(computeAppliedMinutesDelta(10050, 60)).toEqual({ nextLogged: 10080, appliedDelta: 30 });
    expect(computeAppliedMinutesDelta(10080, 60)).toEqual({ nextLogged: 10080, appliedDelta: 0 });
    expect(computeAppliedMinutesDelta(10, -30)).toEqual({ nextLogged: 0, appliedDelta: -10 });
  });
});
