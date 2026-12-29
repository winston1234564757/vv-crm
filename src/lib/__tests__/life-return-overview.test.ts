import { describe, expect, it } from 'vitest';
import { returnOverview } from '../life/domain/return-overview';

const tasks = [
  { id: 'a', title: 'Перша', sort_order: 0 },
  { id: 'b', title: 'Друга', sort_order: 1 },
  { id: 'c', title: 'Попередня', sort_order: 2 },
  { id: 'd', title: 'Четверта', sort_order: 3 },
];
const archived = new Set<string>();
const now = new Date('2026-12-31T22:01:00Z');
const zone = 'Europe/Kyiv';
const payment = (id: string, date: string, due: number) => ({ id, title: id, date, due });

describe('return overview', () => {
  it('R02 shows the selected open task and at most two different alternatives', () => {
    const result = returnOverview(tasks, archived, now, zone, 'c', []);
    expect(result.previous?.id).toBe('c');
    expect(result.primary?.id).toBe('c');
    expect(result.alternatives.map(task => task.id)).toEqual(['a', 'b']);
  });

  it('R03 drops a completed or archived previous task', () => {
    expect(returnOverview([...tasks, { ...tasks[2], status: 'done' }], archived, now, zone, 'c', []))
      .toMatchObject({ previous: null, primary: { id: 'a' }, alternatives: [{ id: 'b' }, { id: 'd' }] });
    expect(returnOverview([{ ...tasks[0], project_id: 'old' }], new Set(['old']), now, zone, 'a', []).previous).toBeNull();
  });

  it('R04 reports no data when there are no eligible tasks or confirmed payments', () => {
    expect(returnOverview([], archived, now, zone, null, null)).toEqual({
      date: '2027-01-01', previous: null, primary: null, alternatives: [], payments: null,
    });
  });

  it('R06 keeps a single primary task, two alternatives and the payment with a large backlog', () => {
    const backlog = Object.freeze(Array.from({length: 37}, (_, index) => ({
      id: String(index), title: String(index), sort_order: index, due_date: '2026-12-23',
    })));
    const today = payment('платіж', '2027-01-01', 12550);
    const result = returnOverview([...backlog], archived, now, zone, null, [today]);
    expect(result.primary?.id).toBe('0');
    expect(result.alternatives.map(task => task.id)).toEqual(['1', '2']);
    expect(result.payments).toEqual([today]);
    expect(backlog).toHaveLength(37);
  });

  it('R05 uses the profile date for planned payments and does not mutate inputs', () => {
    const payments = Object.freeze([
      payment('вчора','2026-12-31',123),
      payment('сьогодні','2027-01-01',12550),
      payment('завтра','2027-01-02',789),
    ]);
    const result = returnOverview(tasks, archived, now, zone, null, payments);
    expect(result.payments).toEqual([payments[1]]);
    expect(payments).toHaveLength(3);
    expect(returnOverview(tasks, archived, now, zone, null, payments)).toEqual(result);
  });
});
