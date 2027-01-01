import { describe, expect, it } from 'vitest';
import fixture from '../../../tests/fixtures/life-os/day-focus.json';
import { selectDayFocus, type DayFocusMode, type DayFocusTask } from '@/lib/life/domain/day-focus';

describe('selectDayFocus (unified day & next-action engine)', () => {
  for (const tc of fixture.cases) {
    it(tc.name, () => {
      const result = selectDayFocus({
        tasks: tc.tasks as DayFocusTask[],
        stoppedProjectIds: new Set<string>(),
        archivedProjectIds: new Set<string>(),
        now: new Date(fixture.nowIso),
        timezone: fixture.timezone,
        mode: tc.mode as DayFocusMode,
        availableMinutes: tc.availableMinutes,
        urgentPayment: tc.urgentPayment ?? null,
      });

      expect(result.primary?.task.id ?? null).toBe(tc.expectedPrimaryId);
      expect(result.quiet).toBe(tc.expectedQuiet);
      expect(result.reason).toBe(tc.expectedReason);
      if (tc.urgentPayment) {
        expect(result.urgentPayment).toEqual(tc.urgentPayment);
      }
    });
  }

  it('excludes tasks belonging to stopped or archived projects and generates 3 stuck options', () => {
    const result = selectDayFocus({
      tasks: [
        { id: 't-stopped', title: 'Зупинений проєкт', status: 'todo', priority: 3, due_date: '2027-01-01', project_id: 'p-stop' },
        { id: 't-main', title: 'Написати комерційну', status: 'todo', priority: 3, due_date: '2027-01-01', estimated_minutes: 45, interruptible: false },
        { id: 't-light', title: 'Протерти вітрину', status: 'todo', priority: 1, due_date: '2027-01-01', estimated_minutes: 5, interruptible: true },
      ],
      stoppedProjectIds: new Set(['p-stop']),
      archivedProjectIds: new Set(),
      now: new Date(fixture.nowIso),
      timezone: fixture.timezone,
      mode: 'steady',
      availableMinutes: 60,
    });

    expect(result.primary?.task.id).toBe('t-main');
    expect(result.alternatives.map((a) => a.task.id)).toEqual(['t-light']);
    expect(result.stuckOptions.map((o) => o.kind)).toEqual([
      'micro_step_5m',
      'quick_alt_10m',
      'conscious_pause_15m',
    ]);
    expect(result.stuckOptions[1]?.taskId).toBe('t-light');
  });
});
