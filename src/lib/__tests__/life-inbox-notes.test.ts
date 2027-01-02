import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildGlobalSearchResults,
  countNotesByKind,
  filterInboxEntries,
  filterNoteEntries,
  findOnThisDayMemories,
  isInboxPending,
  normalizeJournalArea,
  normalizeV2Area,
} from '@/lib/life/domain/inbox-notes';
import type { Entry } from '@/lib/life/domain/journal';

const mockRequireLifePageUser = vi.fn();
const mockGetOrCreateSettings = vi.fn();
const mockPlanSnapshot = vi.fn();
const mockSavePlan = vi.fn();
const mockCreateTask = vi.fn();
const mockCreateAim = vi.fn();
const mockRevalidatePath = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

vi.mock('next/navigation', () => ({
  unstable_rethrow: vi.fn(),
}));

vi.mock('@/lib/life/auth', () => ({
  requireLifePageUser: (...args: unknown[]) => mockRequireLifePageUser(...args),
}));

vi.mock('@/lib/life/services/settings', () => ({
  getOrCreateSettings: (...args: unknown[]) => mockGetOrCreateSettings(...args),
}));

vi.mock('@/lib/life/services/plan', () => ({
  planSnapshot: (...args: unknown[]) => mockPlanSnapshot(...args),
  savePlan: (...args: unknown[]) => mockSavePlan(...args),
}));

vi.mock('@/lib/life/services/tasks', () => ({
  createTask: (...args: unknown[]) => mockCreateTask(...args),
}));

vi.mock('@/lib/life/services/aims', () => ({
  createAim: (...args: unknown[]) => mockCreateAim(...args),
}));

const ID_1 = '11111111-1111-4111-8111-111111111111';
const ID_2 = '22222222-2222-4222-8222-222222222222';
const ID_3 = '33333333-3333-4333-8333-333333333333';
const ID_4 = '44444444-4444-4444-8444-444444444444';
const ID_5 = '55555555-5555-4555-8555-555555555555';

const SAMPLE_ENTRIES: Entry[] = [
  {
    id: ID_1,
    area: 'shop',
    kind: 'thought',
    title: 'Замовити захисне скло на iPhone 15',
    text: 'Постачальник у Києві',
    day: '2027-01-02',
    due: '',
    archived: false,
    completed: '',
  },
  {
    id: ID_2,
    area: 'money',
    kind: 'thought',
    title: 'Перевірити ліміт картки',
    text: '',
    day: '2027-01-01',
    due: '',
    archived: false,
    completed: '2027-01-01',
  },
  {
    id: ID_3,
    area: 'personal',
    kind: 'note',
    title: 'Ідеї для нового року',
    text: 'Більше спорту і спокійного фокусу',
    day: '2027-01-02',
    due: '',
    archived: false,
    completed: '',
  },
  {
    id: ID_4,
    area: 'personal',
    kind: 'diary',
    title: 'Сильний старт року',
    text: 'Запустили віджети',
    day: '2026-01-02',
    due: '',
    archived: false,
    completed: '',
  },
  {
    id: ID_5,
    area: 'growth',
    kind: 'win',
    title: 'Закрив реліз 2.1.1',
    text: '',
    day: '2027-01-02',
    due: '',
    archived: true,
    completed: '',
  },
];

describe('Life OS Inbox / Notes / Search domain', () => {
  it('normalizes finance <-> money areas symmetrically', () => {
    expect(normalizeJournalArea('finance')).toBe('money');
    expect(normalizeJournalArea('shop')).toBe('shop');
    expect(normalizeJournalArea('unknown')).toBe('personal');
    expect(normalizeV2Area('money')).toBe('finance');
    expect(normalizeV2Area('car')).toBe('car');
  });

  it('filters pending inbox thoughts and keeps resolved thoughts visible in notes', () => {
    const linked = new Set<string>();
    expect(isInboxPending(SAMPLE_ENTRIES[0], linked)).toBe(true);
    expect(isInboxPending(SAMPLE_ENTRIES[1], linked)).toBe(false);

    const pending = filterInboxEntries(SAMPLE_ENTRIES, linked);
    expect(pending.map((e) => e.id)).toEqual([ID_1]);

    // Active notes include note, diary, and resolved thought (ID_2), but not pending ID_1 or archived ID_5
    const allNotes = filterNoteEntries(SAMPLE_ENTRIES, linked, { tab: 'all' });
    expect(allNotes.map((e) => e.id)).toEqual([ID_3, ID_2, ID_4]);

    const counts = countNotesByKind(SAMPLE_ENTRIES, linked);
    expect(counts).toEqual({
      all: 3,
      note: 1,
      diary: 1,
      win: 0,
      experiment: 0,
      archived: 1,
    });
  });

  it('finds On This Day memories from previous years only', () => {
    const memories = findOnThisDayMemories(SAMPLE_ENTRIES, '2027-01-02');
    expect(memories.map((m) => m.id)).toEqual([ID_4]);
  });

  it('searches across real V2 tasks, aims, projects, habits, area entities, events, and journal', () => {
    const hits = buildGlobalSearchResults(
      {
        tasks: [
          {
            id: ID_1,
            title: 'Замовити дисплей iPhone',
            status: 'todo',
            area: 'shop',
            due_date: '2027-01-02',
          },
        ],
        aims: [
          {
            id: ID_2,
            kind: 'goal',
            title: 'Відкрити другий iPhone сервіс',
            area: 'shop',
          },
        ],
        projects: [{ id: ID_3, name: 'Магазин MobiMarket', area: 'shop' }],
        habits: [{ id: ID_4, title: 'Ранкова пробіжка', area: 'health' }],
        entities: [
          { id: ID_5, area: 'people', kind: 'person', title: 'Олег iPhone постачальник' },
        ],
        events: [],
        journal: SAMPLE_ENTRIES,
        linkedTaskIds: new Set<string>(),
      },
      'iphone',
      'all',
    );

    expect(hits.map((h) => h.id)).toContain(`task:${ID_1}`);
    expect(hits.map((h) => h.id)).toContain(`aim:${ID_2}`);
    expect(hits.map((h) => h.id)).toContain(`entity:${ID_5}`);
    expect(hits.map((h) => h.id)).toContain(`journal:${ID_1}`);

    const plansOnly = buildGlobalSearchResults(
      {
        tasks: [{ id: ID_1, title: 'iPhone задача', status: 'todo' }],
        aims: [{ id: ID_2, kind: 'goal', title: 'iPhone ціль', area: 'shop' }],
        projects: [],
        habits: [],
        entities: [],
        events: [],
        journal: [],
        linkedTaskIds: new Set<string>(),
      },
      'iphone',
      'plans',
    );
    expect(plansOnly).toHaveLength(1);
    expect(plansOnly[0].kindLabel).toBe('Ціль');
  });
});

describe('Life OS Inbox / Notes server actions', () => {
  const OWNER = { user: { id: ID_1 }, supabase: {} };

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireLifePageUser.mockResolvedValue(OWNER);
    mockGetOrCreateSettings.mockResolvedValue({
      settings: { timezone: 'Europe/Kyiv', week_starts_on: 1 },
    });
  });

  it('saveJournalEntryAction retries once on 409 STALE_PLAN', async () => {
    const { LifeApiError } = await import('@/lib/life/api/response');
    const { emptyPlan } = await import('@/lib/life/domain/plan');
    const { saveJournalEntryAction } = await import('@/app/life/(app)/inbox/actions');

    mockPlanSnapshot
      .mockResolvedValueOnce({ revision: 1, body: emptyPlan })
      .mockResolvedValueOnce({ revision: 2, body: emptyPlan });
    mockSavePlan
      .mockRejectedValueOnce(new LifeApiError('STALE_PLAN', 'Conflict', 409))
      .mockResolvedValueOnce({ revision: 3 });

    const res = await saveJournalEntryAction({
      kind: 'thought',
      area: 'finance',
      title: 'Оплатити інтернет',
      text: 'До 5 числа',
    });

    expect(res.ok).toBe(true);
    expect(mockSavePlan).toHaveBeenCalledTimes(2);
    const savedBody = mockSavePlan.mock.calls[1][2].body;
    expect(savedBody.journal[0]).toMatchObject({
      kind: 'thought',
      area: 'money',
      title: 'Оплатити інтернет',
      text: 'До 5 числа',
    });
  });

  it('convertInboxToTaskAction creates V2 task with normalized area and marks thought completed', async () => {
    const { emptyPlan } = await import('@/lib/life/domain/plan');
    const { convertInboxToTaskAction } = await import('@/app/life/(app)/inbox/actions');
    const thoughtEntry: Entry = {
      id: ID_2,
      area: 'money',
      kind: 'thought',
      title: 'Звірити касу',
      text: 'Перед закриттям',
      day: '2027-01-02',
      due: '',
      archived: false,
      completed: '',
    };

    mockPlanSnapshot.mockResolvedValue({
      revision: 4,
      body: { ...emptyPlan, journal: [thoughtEntry] },
    });
    mockCreateTask.mockResolvedValue({ id: ID_2 });
    mockSavePlan.mockResolvedValue({ revision: 5 });

    const res = await convertInboxToTaskAction({
      entryId: ID_2,
      dueDate: '2027-01-03',
      estimatedMinutes: 15,
    });

    expect(res.ok).toBe(true);
    expect(mockCreateTask).toHaveBeenCalledWith(
      OWNER.supabase,
      OWNER.user.id,
      expect.objectContaining({
        id: ID_2,
        title: 'Звірити касу',
        area: 'finance',
        due_date: '2027-01-03',
        estimated_minutes: 15,
      }),
    );
    expect(mockSavePlan).toHaveBeenCalledTimes(1);
    const savedJournal = mockSavePlan.mock.calls[0][2].body.journal;
    expect(savedJournal[0].completed).toBeTruthy();
  });

  it('promoteInboxToAimAction creates a real V2 life_aims row and turns the thought into a linked note', async () => {
    const { emptyPlan } = await import('@/lib/life/domain/plan');
    const { promoteInboxToAimAction } = await import('@/app/life/(app)/inbox/actions');
    const thoughtEntry: Entry = {
      id: ID_3,
      area: 'shop',
      kind: 'thought',
      title: 'Запустити онлайн-вітрину',
      text: 'Перші 50 товарів',
      day: '2027-01-02',
      due: '',
      archived: false,
      completed: '',
    };

    mockPlanSnapshot.mockResolvedValue({
      revision: 7,
      body: { ...emptyPlan, journal: [thoughtEntry] },
    });
    mockCreateAim.mockResolvedValue({ id: ID_4 });
    mockSavePlan.mockResolvedValue({ revision: 8 });

    const res = await promoteInboxToAimAction({
      entryId: ID_3,
      kind: 'goal',
      sprintWeeks: 12,
    });

    expect(res).toEqual({ ok: true, id: ID_4 });
    expect(mockCreateAim).toHaveBeenCalledWith(
      OWNER.supabase,
      OWNER.user.id,
      expect.objectContaining({
        kind: 'goal',
        title: 'Запустити онлайн-вітрину',
        description: 'Перші 50 товарів',
        area: 'shop',
        sprint_weeks: 12,
      }),
    );
    const savedJournal = mockSavePlan.mock.calls[0][2].body.journal;
    expect(savedJournal[0]).toMatchObject({
      id: ID_3,
      kind: 'note',
      detail: expect.objectContaining({ goal: ID_4 }),
    });
  });
});
