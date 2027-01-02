import { describe, expect, it, vi } from 'vitest';
import { buildJorvisSystemPrompt } from '@/lib/life/ai/prompts';
import {
  deterministicUuidFromSeed,
  normalizeProposalFromToolArgs,
  sortActionsTopologically,
} from '@/lib/life/ai/proposals';
import { executeProposalActions, type ActionExecutorDeps } from '@/lib/life/ai/action-executor';
import {
  isTransientOverloadError,
  mapGeminiError,
  parseInsightModelOutput,
} from '@/lib/life/ai/gemini-client';

describe('Jorvis AI — prompts & persona guardrails', () => {
  it('applies senior-brother tone by default and forbids fabricating numbers', () => {
    const prompt = buildJorvisSystemPrompt({
      tone: 'brother',
      mode: 'steady',
      today: '2027-01-02',
      timezone: 'Europe/Kyiv',
      contextRoute: '/life',
      customInstructions: 'Не став важкі задачі після 20:00',
      hotContextText: 'Вільні гроші: 12 400,00 ₴',
    });

    expect(prompt).toContain('Джорвіс');
    expect(prompt).toContain('старший брат');
    expect(prompt).toContain('Не вигадуй');
    expect(prompt).toContain('Не став важкі задачі після 20:00');
    expect(prompt).toContain('12 400,00 ₴');
  });

  it('softens roast pressure automatically during heavy_shift mode (Q&A 27.5)', () => {
    const prompt = buildJorvisSystemPrompt({
      tone: 'brother',
      mode: 'heavy_shift',
      today: '2027-01-02',
      timezone: 'Europe/Kyiv',
      contextRoute: '/life',
      customInstructions: '',
      hotContextText: 'Режим: heavy_shift',
    });

    expect(prompt).toContain('heavy_shift');
    expect(prompt).toContain('НЕ тисни');
  });
});

describe('Jorvis AI — proposal validation, topological order & idempotent UUIDs', () => {
  it('generates stable valid RFC-4122 UUIDs from the same seed and distinct ones for different seeds', () => {
    const a1 = deterministicUuidFromSeed('msg-1:act-1');
    const a2 = deterministicUuidFromSeed('msg-1:act-1');
    const b1 = deterministicUuidFromSeed('msg-1:act-2');

    expect(a1).toBe(a2);
    expect(a1).not.toBe(b1);
    expect(a1).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('normalizes money->finance areas, rejects negative transaction amounts, and sorts tree dependencies topologically', () => {
    const proposal = normalizeProposalFromToolArgs(
      {
        title: 'План запуску другої точки',
        summary: 'Мрія + Ціль + Проєкт + Задача + невалідна витрата',
        actions: [
          {
            type: 'create_task',
            title: 'Зробити фото вітрини',
            project_ref_id: 'proj-1',
            aim_ref_id: 'goal-1',
            area: 'shop',
            estimated_minutes: 15,
            complexity_tier: 1,
            interruptible: true,
            subtasks: ['Протерти скло', 'Зняти 5 кадрів'],
          },
          {
            type: 'create_project',
            ref_id: 'proj-1',
            aim_ref_id: 'goal-1',
            name: 'Друга точка восени',
            area: 'money',
            complexity_tier: 3,
          },
          {
            type: 'create_goal',
            ref_id: 'goal-1',
            parent_ref_id: 'dream-1',
            title: 'Накопичити стартовий капітал',
            area: 'money',
            sprint_weeks: 12,
            target_value: 200000,
            unit: '₴',
          },
          {
            type: 'create_dream',
            ref_id: 'dream-1',
            title: 'Мережа з 3 магазинів',
            area: 'shop',
            horizon_years: 3,
            complexity_tier: 3,
          },
          {
            type: 'create_transaction',
            kind: 'expense',
            amount_minor: -500,
            category_name: 'Кава',
            occurred_on: '2027-01-02',
          },
        ],
      },
      '2027-01-02',
    );

    // Negative transaction is rejected by strict validation; 4 valid items remain
    expect(proposal).not.toBeNull();
    expect(proposal?.actions).toHaveLength(4);

    const sorted = sortActionsTopologically(proposal!.actions);
    expect(sorted.map((a) => a.type)).toEqual([
      'create_dream',
      'create_goal',
      'create_project',
      'create_task',
    ]);

    const goal = sorted.find((a) => a.type === 'create_goal');
    expect(goal?.area).toBe('finance');
  });

  it('keeps valid integer-kopiyky money transactions flagged with isMoney=true', () => {
    const proposal = normalizeProposalFromToolArgs(
      {
        title: 'Швидка витрата',
        summary: 'Заправка авто',
        actions: [
          {
            type: 'create_transaction',
            kind: 'expense',
            amount_minor: 85050,
            category_name: 'Авто',
            occurred_on: '2027-01-02',
            note: 'ОККО 95',
          },
        ],
      },
      '2027-01-02',
    );

    expect(proposal?.actions).toHaveLength(1);
    expect(proposal?.actions[0].isMoney).toBe(true);
    if (proposal?.actions[0].type === 'create_transaction') {
      expect(proposal.actions[0].payload.amount_minor).toBe(85050);
    }
  });
});

describe('Jorvis AI — action executor tree linking & selective execution', () => {
  it('resolves ref_ids across Dream -> Goal -> Project -> Task + Subtasks and skips unselected actions', async () => {
    const proposal = normalizeProposalFromToolArgs(
      {
        title: 'Дерево запуску',
        summary: 'Повний ланцюжок',
        actions: [
          {
            type: 'create_dream',
            ref_id: 'd1',
            title: 'Фінансова свобода',
            area: 'finance',
            horizon_years: 3,
          },
          {
            type: 'create_goal',
            ref_id: 'g1',
            parent_ref_id: 'd1',
            title: 'Закрити борги',
            area: 'finance',
            sprint_weeks: 12,
          },
          {
            type: 'create_project',
            ref_id: 'p1',
            aim_ref_id: 'g1',
            name: 'План погашення',
            area: 'finance',
          },
          {
            type: 'create_task',
            project_ref_id: 'p1',
            aim_ref_id: 'g1',
            title: 'Звірити графік платежів',
            area: 'finance',
            estimated_minutes: 20,
            subtasks: ['Перевірити Mono', 'Оновити резерв'],
          },
          {
            type: 'create_journal_entry',
            kind: 'thought',
            title: 'Невибрана думка',
            text: 'Не повинна виконатись',
          },
        ],
      },
      '2027-01-02',
    )!;

    const createdAims: Array<Record<string, unknown>> = [];
    const createdProjects: Array<Record<string, unknown>> = [];
    const linkedPairs: Array<{ aimId: string; projectId: string }> = [];
    const createdTasks: Array<Record<string, unknown>> = [];
    const journalCalls = vi.fn();

    const deps: ActionExecutorDeps = {
      today: '2027-01-02',
      timezone: 'Europe/Kyiv',
      createAim: vi.fn(async (input) => {
        createdAims.push(input as unknown as Record<string, unknown>);
        return { id: String(input.id) };
      }),
      createProject: vi.fn(async (input) => {
        createdProjects.push(input as unknown as Record<string, unknown>);
        return { id: String(input.id) };
      }),
      linkAimProject: vi.fn(async (aimId, projectId) => {
        linkedPairs.push({ aimId, projectId });
      }),
      createTask: vi.fn(async (input) => {
        createdTasks.push(input as unknown as Record<string, unknown>);
        return { id: String(input.id) };
      }),
      updateTask: vi.fn(async (id) => ({ id })),
      logTaskMinutes: vi.fn(async (id) => ({ id })),
      createTaskTemplate: vi.fn(async (input) => ({ id: String(input.id ?? 'tpl-1') })),
      createHabit: vi.fn(async (input) => ({ id: String(input.id ?? 'hab-1') })),
      createAreaEntity: vi.fn(async (input) => ({ id: String(input.id ?? 'ent-1') })),
      createAreaEvent: vi.fn(async (input) => ({ id: String(input.id ?? 'evt-1') })),
      createJournalEntry: journalCalls,
      createDayRule: vi.fn(async () => ({ id: 'rule-1' })),
      createTransaction: vi.fn(async (input) => ({ id: String(input.id) })),
      saveMemory: vi.fn(async () => ({ id: 'mem-1' })),
    };

    // Select only first 4 actions, omit the journal thought
    const selectedIds = proposal.actions.slice(0, 4).map((a) => a.id);
    const result = await executeProposalActions(proposal, selectedIds, deps);

    expect(result.succeeded).toBe(4);
    expect(result.failed).toBe(0);
    expect(journalCalls).not.toHaveBeenCalled();

    // Verify Dream -> Goal -> Project -> Task UUID wiring
    expect(createdAims).toHaveLength(2);
    const dreamId = String(createdAims[0].id);
    const goalId = String(createdAims[1].id);
    expect(createdAims[1].parent_id).toBe(dreamId);

    expect(createdProjects).toHaveLength(1);
    const projectId = String(createdProjects[0].id);
    expect(linkedPairs).toEqual([{ aimId: goalId, projectId }]);

    // 1 parent task + 2 subtasks
    expect(createdTasks).toHaveLength(3);
    expect(createdTasks[0].project_id).toBe(projectId);
    expect(createdTasks[0].aim_id).toBe(goalId);
    expect(createdTasks[1].parent_task_id).toBe(createdTasks[0].id);
    expect(createdTasks[2].parent_task_id).toBe(createdTasks[0].id);
  });
});

describe('Jorvis AI — resilient JSON parser for insights (MAX_TOKENS regression)', () => {
  it('recovers headline and body cleanly from a truncated JSON string without throwing', () => {
    const truncated =
      '```json\n{"headline":"Досить відкладати сайт, брате","body":"**1. Де себе дуриш**\\nТи переносив задачу 4 рази.\\n- Витрати: 2 400 ₴","memories":[{"category":"excuse","fact":"Відкладає';

    const parsed = parseInsightModelOutput(truncated, 'roast', '2027-01-02');
    expect(parsed.headline).toBe('Досить відкладати сайт, брате');
    expect(parsed.body).toContain('Ти переносив задачу 4 рази.');
    expect(parsed.body).toContain('Витрати: 2 400 ₴');
    expect(parsed.proposal).toBeNull();
  });

  it('extracts valid JSON even when surrounded by extra prose', () => {
    const wrapped =
      'Ось твій розбір:\n{"headline":"Нормальний темп","body":"Закрив 5 задач за тиждень.","memories":[],"proposal":null}\nУдачі!';
    const parsed = parseInsightModelOutput(wrapped, 'weekly_audit', '2027-01-02');
    expect(parsed.headline).toBe('Нормальний темп');
    expect(parsed.body).toBe('Закрив 5 задач за тиждень.');
  });

  it('falls back to plain text body when model replies without JSON wrapper', () => {
    const plain = 'Сьогодні у тебе 3 прострочені задачі. Закрий першу за 15 хв.';
    const parsed = parseInsightModelOutput(plain, 'daily_pulse', '2027-01-02');
    expect(parsed.body).toBe(plain);
    expect(parsed.headline.length).toBeGreaterThan(3);
  });

  it('detects 503 UNAVAILABLE overload errors and returns clean Ukrainian message without raw JSON', () => {
    const rawGoogleErr = new Error(
      '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}',
    );
    expect(isTransientOverloadError(rawGoogleErr)).toBe(true);
    const mapped = mapGeminiError(rawGoogleErr);
    expect(mapped.status).toBe(503);
    expect(mapped.code).toBe('AI_OVERLOADED');
    expect(mapped.message).not.toContain('{');
    expect(mapped.message).toContain('перевантажені');
  });
});
