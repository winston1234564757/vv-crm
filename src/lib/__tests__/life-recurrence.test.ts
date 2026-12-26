import { describe, expect, it } from 'vitest';
import { nextTaskDueDate } from '@/lib/life/domain/recurrence';

describe('nextTaskDueDate', () => {
  it('adds days and weeks with interval', () => {
    expect(nextTaskDueDate('2026-03-01', '2026-03-01', { freq: 'daily', interval: 1 })).toBe('2026-03-02');
    expect(nextTaskDueDate('2026-12-30', '2026-12-30', { freq: 'daily', interval: 3 })).toBe('2027-01-02');
    expect(nextTaskDueDate('2026-03-01', '2026-03-01', { freq: 'weekly', interval: 2 })).toBe('2026-03-15');
  });

  it('clamps monthly to month end and returns to anchor day afterwards', () => {
    expect(nextTaskDueDate('2026-01-31', '2026-01-31', { freq: 'monthly', interval: 1 })).toBe('2026-02-28');
    expect(nextTaskDueDate('2026-02-28', '2026-01-31', { freq: 'monthly', interval: 1 })).toBe('2026-03-31');
    expect(nextTaskDueDate('2024-01-31', '2024-01-31', { freq: 'monthly', interval: 1 })).toBe('2024-02-29');
    expect(nextTaskDueDate('2024-02-29', '2024-01-31', { freq: 'monthly', interval: 1 })).toBe('2024-03-31');
    expect(nextTaskDueDate('2026-12-31', '2026-12-31', { freq: 'monthly', interval: 2 })).toBe('2027-02-28');
  });

  it('handles yearly anchors including Feb 29', () => {
    expect(nextTaskDueDate('2024-02-29', '2024-02-29', { freq: 'yearly', interval: 1 })).toBe('2025-02-28');
    expect(nextTaskDueDate('2025-02-28', '2024-02-29', { freq: 'yearly', interval: 1 })).toBe('2026-02-28');
    expect(nextTaskDueDate('2028-02-29', '2024-02-29', { freq: 'yearly', interval: 4 })).toBe('2032-02-29');
  });
});
