import { expect, it } from 'vitest';
import { needsPostponementReview } from '../life/domain/postponement';
import { taskUpdateSchema } from '../life/validation/tasks';

it('shows a review only on active high-priority tasks with three unreviewed postponements', () => {
  const task = { status: 'todo', priority: 3, postponement_count: 3 };
  expect(needsPostponementReview(task)).toBe(true);
  expect(needsPostponementReview({ ...task, postponement_count: 2 })).toBe(false);
  expect(needsPostponementReview({ ...task, status: 'done' })).toBe(false);
  expect(needsPostponementReview({ ...task, priority: 2 })).toBe(false);
  expect(needsPostponementReview({ ...task, postponement_reason: 'not_needed' })).toBe(false);
});

it('requires an observed count and saves a reason separately from task changes', () => {
  const postponement_review = { count: 3, reason: 'customers' };
  expect(taskUpdateSchema.safeParse({ postponement_review }).success).toBe(true);
  expect(taskUpdateSchema.safeParse({ postponement_review, due_date: '2027-01-01' }).success).toBe(false);
  expect(taskUpdateSchema.safeParse({ postponement_review: { count: 2, reason: 'customers' } }).success).toBe(false);
  expect(taskUpdateSchema.safeParse({ postponement_review: { count: 3, reason: 'anything' } }).success).toBe(false);
});
