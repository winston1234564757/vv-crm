import { describe, expect, it } from 'vitest';
import fixture from '../../../tests/fixtures/life-os/day-focus.json';
import {
  fitsShopWindow,
  partitionTasksForMode,
  selectDayFocus,
  type DayFocusMode,
  type DayFocusTask,
} from '@/lib/life/domain/day-focus';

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

  it('shop mode (20m window) surfaces only active blocks and Tier 1 tasks while tucking Tier 2 and Monoliths', () => {
    const result = selectDayFocus({
      tasks: [
        {
          id: 't-mono',
          title: 'Переробити каталог (4 год)',
          status: 'todo',
          priority: 3,
          due_date: '2027-01-01',
          complexity_tier: 3,
          estimated_minutes: 240,
          interruptible: false,
        },
        {
          id: 't-focus',
          title: 'Налаштувати прайс (45 хв)',
          status: 'todo',
          priority: 2,
          due_date: '2027-01-01',
          complexity_tier: 2,
          estimated_minutes: 45,
          interruptible: false,
        },
        {
          id: 't-quick',
          title: 'Відповісти на повідомлення',
          status: 'todo',
          priority: 1,
          due_date: '2027-01-01',
          complexity_tier: 1,
          estimated_minutes: 15,
          interruptible: true,
        },
      ],
      stoppedProjectIds: new Set(),
      archivedProjectIds: new Set(),
      now: new Date(fixture.nowIso),
      timezone: fixture.timezone,
      mode: 'shop',
      availableMinutes: 20,
    });

    expect(result.primary?.task.id).toBe('t-quick');
    expect(result.alternatives).toEqual([]);
    expect(result.hiddenCount).toBe(2);
    expect(result.hiddenLabel).toBe('Поза зміною');
  });

  it('deep mode prioritizes Tier 3 Monolith over overdue non-critical Tier 1 while letting overdue priority=3 fire pierce', () => {
    const baseTasks: DayFocusTask[] = [
      {
        id: 't-overdue-small',
        title: 'Дрібниця 5 хв',
        status: 'todo',
        priority: 1,
        due_date: '2026-12-31',
        complexity_tier: 1,
        estimated_minutes: 5,
        interruptible: true,
      },
      {
        id: 't-monolith',
        title: 'Велика задача 4 год',
        status: 'todo',
        priority: 1,
        due_date: '2027-01-01',
        complexity_tier: 3,
        estimated_minutes: 240,
        interruptible: false,
      },
    ];

    const monolithWins = selectDayFocus({
      tasks: baseTasks,
      stoppedProjectIds: new Set(),
      archivedProjectIds: new Set(),
      now: new Date(fixture.nowIso),
      timezone: fixture.timezone,
      mode: 'deep',
      availableMinutes: 180,
    });
    expect(monolithWins.primary?.task.id).toBe('t-monolith');

    const fireWins = selectDayFocus({
      tasks: [
        ...baseTasks,
        {
          id: 't-overdue-fire',
          title: 'Критична оплата',
          status: 'todo',
          priority: 3,
          due_date: '2026-12-31',
          complexity_tier: 1,
          estimated_minutes: 10,
          interruptible: true,
        },
      ],
      stoppedProjectIds: new Set(),
      archivedProjectIds: new Set(),
      now: new Date(fixture.nowIso),
      timezone: fixture.timezone,
      mode: 'deep',
      availableMinutes: 180,
    });
    expect(fireWins.primary?.task.id).toBe('t-overdue-fire');
  });

  it('heavy_shift surfaces critical priority=3 due/overdue tasks while staying quiet for normal tasks', () => {
    const criticalResult = selectDayFocus({
      tasks: [
        {
          id: 't-normal',
          title: 'Звичайна задача',
          status: 'todo',
          priority: 2,
          due_date: '2027-01-01',
        },
        {
          id: 't-critical',
          title: 'Терміновий дедлайн',
          status: 'todo',
          priority: 3,
          due_date: '2027-01-01',
        },
      ],
      stoppedProjectIds: new Set(),
      archivedProjectIds: new Set(),
      now: new Date(fixture.nowIso),
      timezone: fixture.timezone,
      mode: 'heavy_shift',
      availableMinutes: 10,
    });

    expect(criticalResult.quiet).toBe(true);
    expect(criticalResult.primary?.task.id).toBe('t-critical');
    expect(criticalResult.reason).toBe('TODAY');
  });

  it('partitionTasksForMode tucks shop-scoped work in rest mode without hiding untagged personal tasks (Review Focus #5)', () => {
    const projectAreaById = new Map<string, string | null>([
      ['p-shop', 'shop'],
      ['p-home', 'home'],
    ]);
    const tasks: DayFocusTask[] = [
      { id: 't-shop-area', title: 'Замовити вітрину', area: 'shop' },
      { id: 't-shop-proj', title: 'Перевірити постачання', area: null, project_id: 'p-shop' },
      { id: 't-untagged', title: 'Почитати книгу', area: null, project_id: null },
      { id: 't-home', title: 'Полити квіти', area: null, project_id: 'p-home' },
    ];

    const partitioned = partitionTasksForMode({
      tasks,
      mode: 'rest',
      today: '2027-01-01',
      projectAreaById,
    });

    expect(partitioned.visible.map((t) => t.id)).toEqual(['t-untagged', 't-home']);
    expect(partitioned.tucked.map((t) => t.id)).toEqual(['t-shop-area', 't-shop-proj']);
    expect(partitioned.tuckedLabel).toBe('Робоче · приховано у вихідний');
  });

  it('tucks tasks inheriting shop area via aim_id in rest mode (Review I4)', () => {
    const aimAreaById = new Map<string, string | null>([['aim-shop', 'shop']]);
    const tasks: DayFocusTask[] = [
      { id: 't-aim-shop', title: 'Оновити прайс', area: null, project_id: null, aim_id: 'aim-shop' },
      { id: 't-untagged', title: 'Прогулянка', area: null, project_id: null, aim_id: null },
    ];
    const partitioned = partitionTasksForMode({
      tasks,
      mode: 'rest',
      today: '2027-01-01',
      aimAreaById,
    });
    expect(partitioned.visible.map((t) => t.id)).toEqual(['t-untagged']);
    expect(partitioned.tucked.map((t) => t.id)).toEqual(['t-aim-shop']);
  });

  it('keeps ACTIVE scheduled time-blocks visible in heavy_shift, shop, and deep modes (Review I5)', () => {
    const nowMs = Date.parse('2027-01-01T10:30:00Z');
    const tasks: DayFocusTask[] = [
      {
        id: 't-active',
        title: 'Поточний 90-хв слот',
        complexity_tier: 2,
        estimated_minutes: 90,
        priority: 1,
        due_date: '2027-01-01',
        scheduled_start: '2027-01-01T10:00:00Z',
        scheduled_end: '2027-01-01T11:30:00Z',
      },
      {
        id: 't-normal',
        title: 'Звичайна 60-хв задача',
        complexity_tier: 2,
        estimated_minutes: 60,
        priority: 1,
        due_date: '2027-01-01',
      },
    ];

    expect(
      partitionTasksForMode({ tasks, mode: 'heavy_shift', today: '2027-01-01', nowMs }).visible.map((t) => t.id),
    ).toEqual(['t-active']);
    expect(
      partitionTasksForMode({ tasks, mode: 'shop', today: '2027-01-01', nowMs }).visible.map((t) => t.id),
    ).toEqual(['t-active']);
  });

  it('fitsShopWindow aligns quick tasks strictly to <=20m Tier 1 and excludes 45m interruptible tasks (Review I13)', () => {
    expect(fitsShopWindow({ id: '1', title: 'Швидка 15хв', complexity_tier: 1, estimated_minutes: 15 }, 20)).toBe(true);
    expect(
      fitsShopWindow({ id: '2', title: 'Довга 45хв', complexity_tier: 2, estimated_minutes: 45, interruptible: true }, 20),
    ).toBe(false);
  });
});
