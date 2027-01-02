import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequireLifeApiUser = vi.fn();
const mockLifeOwner = vi.fn();
const mockGetOrCreateSettings = vi.fn();
const mockBuildWidgetSummary = vi.fn();
const mockToggleHabitLog = vi.fn();
const mockLogTaskMinutes = vi.fn();
const mockPlanSnapshot = vi.fn();
const mockSavePlan = vi.fn();
const mockListProjects = vi.fn();

vi.mock('@/lib/life/auth', () => ({
  requireLifeApiUser: (...args: unknown[]) => mockRequireLifeApiUser(...args),
}));

vi.mock('@/lib/life/api/owner', () => ({
  lifeOwner: (...args: unknown[]) => mockLifeOwner(...args),
}));

vi.mock('@/lib/life/services/settings', () => ({
  getOrCreateSettings: (...args: unknown[]) => mockGetOrCreateSettings(...args),
}));

vi.mock('@/lib/life/services/widget-summary', () => ({
  buildWidgetSummary: (...args: unknown[]) => mockBuildWidgetSummary(...args),
}));

vi.mock('@/lib/life/services/habits', () => ({
  toggleHabitLog: (...args: unknown[]) => mockToggleHabitLog(...args),
}));

vi.mock('@/lib/life/services/tasks', () => ({
  logTaskMinutes: (...args: unknown[]) => mockLogTaskMinutes(...args),
}));

vi.mock('@/lib/life/services/plan', () => ({
  planSnapshot: (...args: unknown[]) => mockPlanSnapshot(...args),
  savePlan: (...args: unknown[]) => mockSavePlan(...args),
}));

vi.mock('@/lib/life/services/projects', () => ({
  listProjects: (...args: unknown[]) => mockListProjects(...args),
}));

const OWNER = {
  user: { id: '11111111-1111-4111-8111-111111111111', email: 'owner@example.com' },
  supabase: {},
};

const VALID_ID = '22222222-2222-4222-8222-222222222222';

describe('Life OS Widget APIs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireLifeApiUser.mockResolvedValue(OWNER);
    mockLifeOwner.mockResolvedValue(OWNER);
    mockGetOrCreateSettings.mockResolvedValue({
      settings: { timezone: 'Europe/Kyiv', week_starts_on: 1 },
    });
    mockListProjects.mockResolvedValue([]);
  });

  it('GET /api/life/widget-summary rejects unauthenticated requests with 401', async () => {
    const { LifeApiError } = await import('@/lib/life/api/response');
    mockRequireLifeApiUser.mockRejectedValue(
      new LifeApiError('UNAUTHENTICATED', 'Потрібна авторизація', 401),
    );
    const { GET } = await import('@/app/api/life/widget-summary/route');
    const res = await GET(new Request('https://mobimarket-ua.vercel.app/api/life/widget-summary'));
    expect(res.status).toBe(401);
  });

  it('GET /api/life/widget-summary returns V2 payload with private no-store header', async () => {
    const sample = {
      generated_at: '2027-01-02T09:00:00.000Z',
      today: '2027-01-02',
      timezone: 'Europe/Kyiv',
      mode: 'shop',
      focus: {
        primary: {
          id: VALID_ID,
          title: 'Замовити дисплей',
          priority: 2,
          due_date: '2027-01-02',
          estimated_minutes: 15,
          logged_minutes: 0,
          complexity_tier: 1,
          area: 'shop',
        },
        alternatives: [],
        stuck_easy: null,
        reason: 'SHOP_WINDOW',
        open_today_count: 3,
        done_today_count: 2,
        overdue_count: 0,
      },
      money: {
        balance_minor: 1500000,
        free_until_next_minor: 950000,
        next_payment_date: '2027-01-05',
        spent_today_minor: 42000,
        overdue_payments_count: 0,
        has_accounts: true,
      },
      habits: { done_count: 1, total_count: 3, items: [] },
      goals: [],
      health: { steps_today: 5400, sleep_minutes: 430 },
      inbox_count: 2,
      quick_capture: { accounts: [], expense_categories: [], income_categories: [] },
    };
    mockBuildWidgetSummary.mockResolvedValue(sample);

    const { GET } = await import('@/app/api/life/widget-summary/route');
    const res = await GET(new Request('https://mobimarket-ua.vercel.app/api/life/widget-summary'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
    const json = await res.json();
    expect(json.data).toEqual(sample);
  });

  it('POST /api/life/habits/[id]/log validates UUID and logs tier_level for profile today', async () => {
    mockToggleHabitLog.mockResolvedValue({ logged: true, log: { tier_level: 2 } });
    const { POST } = await import('@/app/api/life/habits/[id]/log/route');

    const badRes = await POST(
      new Request('https://mobimarket-ua.vercel.app/api/life/habits/not-uuid/log', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tier_level: 2 }),
      }),
      { params: Promise.resolve({ id: 'not-uuid' }) },
    );
    expect(badRes.status).toBe(400);

    const okRes = await POST(
      new Request(`https://mobimarket-ua.vercel.app/api/life/habits/${VALID_ID}/log`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ day: '2027-01-02', tier_level: 2 }),
      }),
      { params: Promise.resolve({ id: VALID_ID }) },
    );
    expect(okRes.status).toBe(200);
    expect(mockToggleHabitLog).toHaveBeenCalledWith(OWNER.supabase, OWNER.user.id, {
      habit_id: VALID_ID,
      day: '2027-01-02',
      tier_level: 2,
    });
    const body = await okRes.json();
    expect(body.data).toEqual({ habit_id: VALID_ID, day: '2027-01-02', tier_level: 2 });
  });

  it('POST /api/life/day-mode updates mode and retries once on 409 STALE_PLAN', async () => {
    const { LifeApiError } = await import('@/lib/life/api/response');
    const { emptyPlan } = await import('@/lib/life/domain/plan');
    mockPlanSnapshot
      .mockResolvedValueOnce({ revision: 3, body: emptyPlan })
      .mockResolvedValueOnce({ revision: 4, body: emptyPlan });
    mockSavePlan
      .mockRejectedValueOnce(new LifeApiError('STALE_PLAN', 'Conflict', 409))
      .mockResolvedValueOnce({ revision: 5 });

    const { POST } = await import('@/app/api/life/day-mode/route');
    const res = await POST(
      new Request('https://mobimarket-ua.vercel.app/api/life/day-mode', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: 'deep', day: '2027-01-02' }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mockSavePlan).toHaveBeenCalledTimes(2);
    const body = await res.json();
    expect(body.data).toEqual({ mode: 'deep', day: '2027-01-02' });
  });

  it('POST /api/life/tasks/[id]/log-minutes calls CAS logTaskMinutes and rejects out-of-range delta', async () => {
    mockLogTaskMinutes.mockResolvedValue({
      task: { id: VALID_ID, logged_minutes: 45 },
      appliedDelta: 15,
    });
    const { POST } = await import('@/app/api/life/tasks/[id]/log-minutes/route');

    const invalidRes = await POST(
      new Request(`https://mobimarket-ua.vercel.app/api/life/tasks/${VALID_ID}/log-minutes`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ add_minutes: 0 }),
      }),
      { params: Promise.resolve({ id: VALID_ID }) },
    );
    expect(invalidRes.status).toBe(400);

    const okRes = await POST(
      new Request(`https://mobimarket-ua.vercel.app/api/life/tasks/${VALID_ID}/log-minutes`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ add_minutes: 15 }),
      }),
      { params: Promise.resolve({ id: VALID_ID }) },
    );
    expect(okRes.status).toBe(200);
    expect(mockLogTaskMinutes).toHaveBeenCalledWith(OWNER.supabase, OWNER.user.id, VALID_ID, 15);
    const json = await okRes.json();
    expect(json.data).toEqual({ task_id: VALID_ID, logged_minutes: 45, applied_delta: 15 });
  });

  it('POST /api/life/inbox accepts optional text and area while staying backward compatible', async () => {
    const { emptyPlan } = await import('@/lib/life/domain/plan');
    mockPlanSnapshot.mockResolvedValue({ revision: 1, body: emptyPlan });
    mockSavePlan.mockResolvedValue({ revision: 2 });

    const { POST } = await import('@/app/api/life/inbox/route');
    const res = await POST(
      new Request('https://mobimarket-ua.vercel.app/api/life/inbox', {
        method: 'POST',
        headers: {
          authorization: 'Bearer token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          id: VALID_ID,
          day: '2027-01-02',
          title: 'Замовити захисне скло',
          text: 'На iPhone 15 Pro та Samsung S24',
          area: 'shop',
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mockSavePlan).toHaveBeenCalledTimes(1);
    const savedArg = mockSavePlan.mock.calls[0][2];
    expect(savedArg.body.journal[0]).toMatchObject({
      id: VALID_ID,
      title: 'Замовити захисне скло',
      text: 'На iPhone 15 Pro та Samsung S24',
      area: 'shop',
      kind: 'thought',
    });
  });
});
