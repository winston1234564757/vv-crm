import { describe, expect, it } from 'vitest';
import examples from '../../../tests/fixtures/life-os/next-action.json';
import { nextActions, type FocusTask } from '@/lib/life/domain/next-action';

describe('Life OS next action', () => {
  it.each(examples)('$name', ({ tasks, now, ready, reason, next }) => {
    const plan = nextActions(tasks as FocusTask[], new Set(['archived']), new Date(now), 'Europe/Kyiv');
    expect(plan.ready.map(({ task }) => task.id)).toEqual(ready);
    expect(plan.ready[0]?.reason ?? null).toBe(reason);
    expect(plan.upcoming?.id ?? null).toBe(next);
  });
});
