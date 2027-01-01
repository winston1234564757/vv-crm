import { describe, expect, it } from 'vitest';
import {
  computeMonolithProgress,
  defaultTaskDraftForMode,
  formatDurationUk,
  inferTaskTier,
  isWorkTask,
  OS_MODE_META,
  parseDurationInput,
  TASK_TIER_PRESETS,
  TIER_LABELS,
} from '@/lib/life/domain/hierarchy';

describe('parseDurationInput (Review Focus #1)', () => {
  it('parses Ukrainian hours, decimal hours, mixed hours+minutes and plain minutes', () => {
    expect(parseDurationInput('4г')).toBe(240);
    expect(parseDurationInput('4 год')).toBe(240);
    expect(parseDurationInput('1.5г')).toBe(90);
    expect(parseDurationInput('1,5 год')).toBe(90);
    expect(parseDurationInput('1г 30хв')).toBe(90);
    expect(parseDurationInput('2 год 15 хв')).toBe(135);
    expect(parseDurationInput('45хв')).toBe(45);
    expect(parseDurationInput('240')).toBe(240);
    expect(parseDurationInput('24г')).toBe(1440);
  });

  it('rejects zero, negative, out-of-range and dirty strings safely returning null', () => {
    expect(parseDurationInput('0')).toBeNull();
    expect(parseDurationInput('-10')).toBeNull();
    expect(parseDurationInput('1500')).toBeNull();
    expect(parseDurationInput('25г')).toBeNull();
    expect(parseDurationInput('abc')).toBeNull();
    expect(parseDurationInput('')).toBeNull();
    expect(parseDurationInput('   ')).toBeNull();
  });
});

describe('formatDurationUk', () => {
  it('formats short minutes, exact/half hours and mixed durations in Ukrainian', () => {
    expect(formatDurationUk(15)).toBe('15 хв');
    expect(formatDurationUk(60)).toBe('1 год');
    expect(formatDurationUk(90)).toBe('1.5 год');
    expect(formatDurationUk(120)).toBe('2 год');
    expect(formatDurationUk(135)).toBe('2г 15хв');
    expect(formatDurationUk(240)).toBe('4 год');
  });
});

describe('inferTaskTier & defaultTaskDraftForMode', () => {
  it('respects explicit complexity_tier and infers tier from interruptible/duration otherwise', () => {
    expect(inferTaskTier({ complexity_tier: 3, estimated_minutes: 15 })).toBe(3);
    expect(inferTaskTier({ interruptible: true, estimated_minutes: 30 })).toBe(1);
    expect(inferTaskTier({ estimated_minutes: 20 })).toBe(1);
    expect(inferTaskTier({ estimated_minutes: 45 })).toBe(2);
    expect(inferTaskTier({ estimated_minutes: 120 })).toBe(3);
    expect(inferTaskTier({})).toBe(2);
  });

  it('returns mode-appropriate default task drafts and tier presets', () => {
    expect(defaultTaskDraftForMode('shop')).toEqual({
      complexity_tier: 1,
      estimated_minutes: 10,
      interruptible: true,
    });
    expect(defaultTaskDraftForMode('deep')).toEqual({
      complexity_tier: 3,
      estimated_minutes: 120,
      interruptible: false,
    });
    expect(defaultTaskDraftForMode('steady')).toEqual({
      complexity_tier: 2,
      estimated_minutes: 45,
      interruptible: false,
    });
    expect(defaultTaskDraftForMode('heavy_shift')).toEqual({
      complexity_tier: 1,
      estimated_minutes: 10,
      interruptible: true,
    });
    expect(defaultTaskDraftForMode('rest')).toEqual({
      complexity_tier: 1,
      estimated_minutes: 15,
      interruptible: true,
    });
    expect(TASK_TIER_PRESETS[1]).toEqual([5, 10, 15, 20]);
    expect(TASK_TIER_PRESETS[2]).toEqual([30, 45, 60, 90]);
    expect(TASK_TIER_PRESETS[3]).toEqual([120, 180, 240, 360]);
  });
});

describe('computeMonolithProgress', () => {
  it('tracks multi-session progress without auto-closing and caps pct at 100', () => {
    expect(computeMonolithProgress(90, 240)).toEqual({
      logged: 90,
      estimated: 240,
      pct: 38,
      readyToComplete: false,
    });
    expect(computeMonolithProgress(240, 240)).toEqual({
      logged: 240,
      estimated: 240,
      pct: 100,
      readyToComplete: true,
    });
    expect(computeMonolithProgress(300, 240)).toEqual({
      logged: 300,
      estimated: 240,
      pct: 100,
      readyToComplete: true,
    });
    expect(computeMonolithProgress(0, null)).toEqual({
      logged: 0,
      estimated: 0,
      pct: 0,
      readyToComplete: false,
    });
  });
});

describe('isWorkTask (Review Focus #5)', () => {
  it('marks only explicit shop-area tasks, projects or aims as work and never hides untagged items', () => {
    const projectAreas = new Map<string, string | null>([
      ['p-shop', 'shop'],
      ['p-home', 'home'],
      ['p-none', null],
    ]);
    const aimAreas = new Map<string, string | null>([
      ['a-shop', 'shop'],
      ['a-health', 'health'],
    ]);

    expect(isWorkTask({ area: 'shop' }, projectAreas, aimAreas)).toBe(true);
    expect(isWorkTask({ area: null, project_id: 'p-shop' }, projectAreas, aimAreas)).toBe(true);
    expect(isWorkTask({ area: null, aim_id: 'a-shop' }, projectAreas, aimAreas)).toBe(true);
    expect(isWorkTask({ area: null, project_id: 'p-none' }, projectAreas, aimAreas)).toBe(false);
    expect(isWorkTask({ area: null, project_id: null, aim_id: null }, projectAreas, aimAreas)).toBe(false);
    expect(isWorkTask({ area: 'personal', project_id: 'p-home' }, projectAreas, aimAreas)).toBe(false);
  });
});

describe('OS_MODE_META and TIER_LABELS', () => {
  it('defines all 5 global OS modes and 6 hierarchy entity layers across 3 tiers', () => {
    expect(Object.keys(OS_MODE_META).sort()).toEqual(['deep', 'heavy_shift', 'rest', 'shop', 'steady']);
    expect(OS_MODE_META.deep.defaultHabitTier).toBe(3);
    expect(OS_MODE_META.heavy_shift.defaultHabitTier).toBe(1);
    expect(OS_MODE_META.rest.defaultHabitTier).toBe(1);
    expect(OS_MODE_META.shop.defaultHabitTier).toBe(2);
    expect(OS_MODE_META.steady.defaultHabitTier).toBe(2);

    for (const layer of ['dream', 'goal', 'project', 'task', 'template', 'habit'] as const) {
      expect(TIER_LABELS[layer][1].length).toBeGreaterThan(0);
      expect(TIER_LABELS[layer][2].length).toBeGreaterThan(0);
      expect(TIER_LABELS[layer][3].length).toBeGreaterThan(0);
    }
  });
});
