import type { FunctionDeclaration } from '@google/genai';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { computeDebtSavings, computeDebtStrategy } from '@/lib/life/domain/debts';
import { formatMinor } from '@/lib/life/domain/money';
import { RECIPES_CATALOG } from '@/lib/life/domain/recipes-catalog';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import {
  listAreaEntities,
  listAreaEvents,
  listMeals,
  listMeasurements,
} from '@/lib/life/services/areas';
import { listDebts } from '@/lib/life/services/debts';
import {
  getBudgetsForMonth,
  getNetWorth,
  listAllTransactionsRaw,
  listCategories,
  listRecurring,
} from '@/lib/life/services/finance';
import { listHabitsWithLogs } from '@/lib/life/services/habits';
import { planSnapshot } from '@/lib/life/services/plan';
import { getLifeProfile } from '@/lib/life/services/profile-rules';
import { listProjects } from '@/lib/life/services/projects';
import { listTasks } from '@/lib/life/services/tasks';
import type { LifeSupabase } from '@/lib/life/supabase/server';

export const JORVIS_TOOL_LABELS: Record<string, string> = {
  inspect_finance_deep: 'Фінанси, борги й прогнози',
  inspect_tasks_and_stalls: 'Задачі, перенесення й інкубатор',
  inspect_habits_and_health: 'Звички, сон і кроки',
  inspect_areas_deep: '9 сфер життя й рецепти',
  search_journal_and_notes: 'Нотатки, щоденник і Вхідні',
  inspect_priority_mirror: 'Дзеркало пріоритетів vs факту',
  propose_actions: 'План дій у 1 клік',
};

export const JORVIS_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'inspect_finance_deep',
    description:
      'Глибокий аналіз фінансів і боргів: транзакції за 7..365 днів, категорії, ліміти бюджету, регулярні платежі, чистий капітал та симуляція дострокового погашення боргів (екстра-платіж у копійках).',
    parametersJsonSchema: {
      type: 'object',
      properties: {
        days: { type: 'integer', minimum: 7, maximum: 365, description: 'Глибина періоду в днях (дефолт 60)' },
        category_query: { type: 'string', description: 'Опціональний фільтр за назвою категорії' },
        simulate_extra_debt_minor: {
          type: 'integer',
          minimum: 0,
          description: 'Опціональний щомісячний додатковий платіж по боргах у копійках для розрахунку економії днів і відсотків',
        },
      },
    },
  },
  {
    name: 'inspect_tasks_and_stalls',
    description:
      'Глибокий зріз усіх задач (включно з виконаними за останні дні), хронічних перенесень із причинами, застряглих проєктів та ідей в Інкубаторі.',
    parametersJsonSchema: {
      type: 'object',
      properties: {
        days: { type: 'integer', minimum: 7, maximum: 180, description: 'Період виконаних задач у днях (дефолт 30)' },
        area: { type: 'string', description: 'Опціональний фільтр за сферою' },
      },
    },
  },
  {
    name: 'inspect_habits_and_health',
    description:
      'Історія Elastic-звичок, сну, кроків, ваги, енергії, тренувань і харчування за 14..90 днів для пошуку реальних кореляцій.',
    parametersJsonSchema: {
      type: 'object',
      properties: {
        days: { type: 'integer', minimum: 7, maximum: 90, description: 'Глибина історії в днях (дефолт 30)' },
      },
    },
  },
  {
    name: 'inspect_areas_deep',
    description:
      'Детальні картки та події в будь-якій із 9 сфер (people, car, home, kitchen, shop, health, growth, personal, finance) + пошук по каталогу 54 бюджетних українських рецептів Кухні.',
    parametersJsonSchema: {
      type: 'object',
      properties: {
        area: {
          type: 'string',
          enum: ['people', 'car', 'home', 'kitchen', 'shop', 'health', 'growth', 'personal', 'finance'],
          description: 'Конкретна сфера (або пропустити для всіх)',
        },
        recipe_query: { type: 'string', description: 'Пошук страви або інгредієнта в каталозі Кухні' },
      },
    },
  },
  {
    name: 'search_journal_and_notes',
    description:
      'Пошук по Вхідних, нотатках, щоденнику, перемогах і експериментах власника за ключовими словами або типом.',
    parametersJsonSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Слово або фраза для пошуку' },
        kind: {
          type: 'string',
          enum: ['thought', 'note', 'diary', 'win', 'experiment'],
          description: 'Фільтр за типом запису',
        },
      },
    },
  },
  {
    name: 'inspect_priority_mirror',
    description:
      'Порівнює задекларовані пріоритети власника у профілі «Я» з його фактичними діями (закриті задачі, звички, витрати, події) за 14..90 днів.',
    parametersJsonSchema: {
      type: 'object',
      properties: {
        days: { type: 'integer', minimum: 7, maximum: 90, description: 'Період аналізу (дефолт 14)' },
      },
    },
  },
  {
    name: 'propose_actions',
    description:
      'Сформувати структурований 1-тап пакет дій для створення або оновлення контенту в Life OS (мрії, цілі, проєкти, задачі з підзадачами, шаблони ≤20 хв, звички, картки/події 9 сфер, нотатки, правила дня, витрати/доходи в копійках, пам’ять Джорвіса). Використовуй ref_id для зв’язування дерева (dream → goal → project → task).',
    parametersJsonSchema: {
      type: 'object',
      required: ['title', 'summary', 'actions'],
      properties: {
        title: { type: 'string', description: 'Коротка назва пакета (до 120 символів)' },
        summary: { type: 'string', description: 'Суть пакета одним реченням' },
        actions: {
          type: 'array',
          minItems: 1,
          maxItems: 25,
          items: {
            type: 'object',
            required: ['type'],
            properties: {
              type: {
                type: 'string',
                enum: [
                  'create_dream',
                  'create_goal',
                  'create_project',
                  'create_task',
                  'update_task',
                  'create_task_template',
                  'create_habit',
                  'create_area_entity',
                  'create_area_event',
                  'create_journal_entry',
                  'create_day_rule',
                  'create_transaction',
                  'save_memory',
                ],
              },
              ref_id: { type: 'string', description: 'Тимчасовий ID для зв’язку всередині пакета, напр. dream-1, goal-1, proj-1' },
              parent_ref_id: { type: 'string' },
              aim_ref_id: { type: 'string' },
              project_ref_id: { type: 'string' },
              entity_ref_id: { type: 'string' },
              linked_aim_ref_id: { type: 'string' },
              parent_id: { type: 'string' },
              aim_id: { type: 'string' },
              project_id: { type: 'string' },
              entity_id: { type: 'string' },
              task_id: { type: 'string' },
              title: { type: 'string' },
              name: { type: 'string' },
              area: { type: 'string' },
              kind: { type: 'string' },
              description: { type: 'string' },
              motivation: { type: 'string' },
              expected_result: { type: 'string' },
              notes: { type: 'string' },
              text: { type: 'string' },
              body: { type: 'string' },
              hypothesis: { type: 'string' },
              obstacle: { type: 'string' },
              if_then_plan: { type: 'string' },
              horizon_years: { type: 'integer', enum: [1, 3, 5, 10] },
              sprint_weeks: { type: 'integer', enum: [4, 12, 52] },
              complexity_tier: { type: 'integer', enum: [1, 2, 3] },
              priority: { type: 'integer', enum: [0, 1, 2, 3] },
              due_date: { type: 'string', description: 'YYYY-MM-DD' },
              target_date: { type: 'string', description: 'YYYY-MM-DD' },
              occurred_on: { type: 'string', description: 'YYYY-MM-DD' },
              estimated_minutes: { type: 'integer' },
              add_minutes: { type: 'integer' },
              interruptible: { type: 'boolean' },
              status: { type: 'string', enum: ['todo', 'done'] },
              subtasks: { type: 'array', items: { type: 'string' } },
              steps: { type: 'array', items: { type: 'string' } },
              preferred_modes: { type: 'array', items: { type: 'string' } },
              target_value: { type: 'number' },
              unit: { type: 'string' },
              weekly_target: { type: 'integer', minimum: 1, maximum: 7 },
              mini_label: { type: 'string' },
              plus_label: { type: 'string' },
              elite_label: { type: 'string' },
              estimated_cost_minor: { type: 'integer' },
              estimate_minor: { type: 'integer' },
              cost_per_unit_minor: { type: 'integer' },
              amount_minor: { type: 'integer', description: 'Сума в цілих копійках (100 грн = 10000)' },
              account_id: { type: 'string' },
              account_name: { type: 'string' },
              category_name: { type: 'string' },
              note: { type: 'string' },
              trigger: { type: 'string', enum: ['morning', 'workday', 'weekend', 'evening'] },
              sleepUnderMinutes: { type: 'integer' },
              overdueTasksGte: { type: 'integer' },
              freeMoneyUnderMinor: { type: 'integer' },
              heavyShift: { type: 'boolean' },
              recommendMode: { type: 'string', enum: ['steady', 'shop', 'deep', 'heavy_shift', 'rest'] },
              habitTier: { type: 'integer', enum: [1, 2, 3] },
              message: { type: 'string' },
              category: { type: 'string', enum: ['pattern', 'excuse', 'strength', 'commitment', 'preference'] },
              fact: { type: 'string' },
              evidence: { type: 'string' },
              importance: { type: 'integer', minimum: 1, maximum: 5 },
              pinned: { type: 'boolean' },
            },
          },
        },
      },
    },
  },
];

export type ReadToolContext = {
  supabase: LifeSupabase;
  userId: string;
  today: string;
  timezone: string;
};

export async function executeJorvisReadTool(
  name: string,
  rawArgs: Record<string, unknown>,
  ctx: ReadToolContext,
): Promise<{ result: Record<string, unknown>; summary: string }> {
  const { supabase, userId, today, timezone } = ctx;

  switch (name) {
    case 'inspect_finance_deep': {
      const days = Math.min(365, Math.max(7, Number(rawArgs.days) || 60));
      const fromDate = addDaysIso(today, -(days - 1));
      const month = today.slice(0, 7);
      const catQuery = typeof rawArgs.category_query === 'string' ? rawArgs.category_query.trim().toLowerCase() : '';
      const extraMinor = Math.max(0, Math.floor(Number(rawArgs.simulate_extra_debt_minor) || 0));

      const [allTxs, categories, budgetData, recurring, debts, netWorth] = await Promise.all([
        listAllTransactionsRaw(supabase, userId).catch(() => []),
        listCategories(supabase, userId, true).catch(() => []),
        getBudgetsForMonth(supabase, userId, month).catch(() => null),
        listRecurring(supabase, userId).catch(() => []),
        listDebts(supabase, userId, { asOf: today }).catch(() => []),
        getNetWorth(supabase, userId, today, 6).catch(() => null),
      ]);
      const txs = allTxs.filter((t) => t.occurred_on >= fromDate && t.occurred_on <= today);

      const catById = new Map(categories.map((c) => [c.id, c.name]));
      const byCategory = new Map<string, { expense: number; income: number; count: number }>();
      let totalExpense = 0;
      let totalIncome = 0;
      const matchedSamples: Array<{ date: string; kind: string; amount: string; category: string; note: string | null }> = [];

      for (const tx of txs) {
        const cname = (tx.category_id && catById.get(tx.category_id)) || 'Без категорії';
        if (catQuery && !cname.toLowerCase().includes(catQuery)) continue;
        const bucket = byCategory.get(cname) ?? { expense: 0, income: 0, count: 0 };
        if (tx.kind === 'expense') {
          bucket.expense += tx.amount_minor;
          totalExpense += tx.amount_minor;
        } else if (tx.kind === 'income') {
          bucket.income += tx.amount_minor;
          totalIncome += tx.amount_minor;
        }
        bucket.count += 1;
        byCategory.set(cname, bucket);
        if (matchedSamples.length < 25) {
          matchedSamples.push({
            date: tx.occurred_on,
            kind: tx.kind,
            amount: formatMinor(tx.amount_minor),
            category: cname,
            note: tx.note,
          });
        }
      }

      const openOwe = debts
        .filter((d) => d.status === 'open' && d.direction === 'owe')
        .map((d) => ({
          id: d.id,
          counterparty: d.counterparty,
          remaining_minor: d.remaining_minor,
          interest_rate_bps: d.interest_rate_bps,
          minimum_payment_minor: d.minimum_payment_minor,
        }));

      let debtSimulation: Record<string, unknown> | null = null;
      if (openOwe.length > 0 && extraMinor > 0) {
        const base = computeDebtStrategy(openOwe, 'avalanche', 0);
        const scen = computeDebtStrategy(openOwe, 'avalanche', extraMinor);
        const savings = computeDebtSavings(base, scen);
        debtSimulation = {
          extraPerMonth: formatMinor(extraMinor),
          baselineMonths: base.months,
          acceleratedMonths: scen.months,
          daysSavedApprox: savings?.days_saved_approx ?? 0,
          interestSaved:
            savings && savings.interest_saved_minor != null
              ? formatMinor(savings.interest_saved_minor)
              : '0 ₴',
        };
      }

      return {
        summary: `Оброблено ${txs.length} операцій за ${days} дн.`,
        result: {
          period: `${fromDate}..${today}`,
          totalExpense: formatMinor(totalExpense),
          totalIncome: formatMinor(totalIncome),
          netCashflow: formatMinor(totalIncome - totalExpense),
          categories: [...byCategory.entries()]
            .sort((a, b) => b[1].expense - a[1].expense)
            .slice(0, 15)
            .map(([name, s]) => ({
              name,
              expense: formatMinor(s.expense),
              income: formatMinor(s.income),
              count: s.count,
            })),
          budgets: (budgetData?.lines ?? []).map((b) => ({
            category: catById.get(b.category_id) ?? b.category_id,
            planned: formatMinor(b.planned_minor),
            spent: formatMinor(b.spent_minor),
          })),
          recurringActive: recurring
            .filter((r) => r.active)
            .map((r) => ({
              title: r.note || catById.get(r.category_id) || 'Регулярний платіж',
              amount: formatMinor(r.amount_minor),
              nextDue: r.next_occurrence,
            })),
          netWorthCurrent: netWorth ? formatMinor(netWorth.current.net_minor) : null,
          debtSimulation,
          recentSamples: matchedSamples,
        },
      };
    }

    case 'inspect_tasks_and_stalls': {
      const days = Math.min(180, Math.max(7, Number(rawArgs.days) || 30));
      const fromDate = addDaysIso(today, -(days - 1));
      const areaFilter = typeof rawArgs.area === 'string' ? rawArgs.area.trim().toLowerCase() : '';

      const [allTasks, projects, snap] = await Promise.all([
        listTasks(supabase, userId).catch(() => []),
        listProjects(supabase, userId).catch(() => []),
        planSnapshot(supabase, userId).catch(() => null),
      ]);

      const filtered = allTasks.filter((t) => {
        if (t.deleted_at) return false;
        if (!areaFilter) return true;
        const a = t.area === 'money' ? 'finance' : (t.area ?? '');
        return a === areaFilter;
      });

      const completed = filtered.filter(
        (t) => t.status === 'done' && t.completed_at && dateInTimeZone(timezone, new Date(t.completed_at)) >= fromDate,
      );
      const postponed = filtered
        .filter((t) => (t.postponement_count ?? 0) >= 2)
        .sort((a, b) => (b.postponement_count ?? 0) - (a.postponement_count ?? 0))
        .slice(0, 15)
        .map((t) => ({
          id: t.id,
          title: t.title,
          status: t.status,
          due_date: t.due_date,
          postponements: t.postponement_count,
          reason: t.postponement_reason ?? null,
          area: t.area,
        }));

      const incubatorIdeas = (snap?.body.incubator?.ideas ?? []).map((i) => ({
        name: i.name,
        reviewAt: i.reviewAt,
      }));

      return {
        summary: `${completed.length} виконаних за ${days} дн., ${postponed.length} з перенесеннями`,
        result: {
          period: `${fromDate}..${today}`,
          completedCount: completed.length,
          openCount: filtered.filter((t) => t.status === 'todo').length,
          topPostponed: postponed,
          recentCompleted: completed.slice(0, 20).map((t) => ({
            title: t.title,
            area: t.area,
            completedOn: t.completed_at?.slice(0, 10),
            loggedMinutes: t.logged_minutes ?? 0,
          })),
          projects: projects
            .filter((p) => !p.archived_at)
            .map((p) => ({
              id: p.id,
              name: p.name,
              area: p.area,
              updatedAt: p.updated_at.slice(0, 10),
              openTasks: filtered.filter((t) => t.project_id === p.id && t.status === 'todo').length,
            })),
          incubatorIdeas,
        },
      };
    }

    case 'inspect_habits_and_health': {
      const days = Math.min(90, Math.max(7, Number(rawArgs.days) || 30));
      const fromDate = addDaysIso(today, -(days - 1));

      const [habitsData, measurements, meals] = await Promise.all([
        listHabitsWithLogs(supabase, userId, fromDate, today).catch(() => ({ habits: [], logs: [] })),
        listMeasurements(supabase, userId, fromDate, today).catch(() => []),
        listMeals(supabase, userId, addDaysIso(today, -6), today).catch(() => []),
      ]);

      const logCounts = new Map<string, { days: number; elite: number }>();
      for (const l of habitsData.logs) {
        if ((l.tier_level ?? 0) <= 0 && l.value <= 0) continue;
        const cur = logCounts.get(l.habit_id) ?? { days: 0, elite: 0 };
        cur.days += 1;
        if ((l.tier_level ?? 0) >= 3) cur.elite += 1;
        logCounts.set(l.habit_id, cur);
      }

      return {
        summary: `${habitsData.habits.length} звичок і ${measurements.length} дн. здоров’я`,
        result: {
          period: `${fromDate}..${today}`,
          habits: habitsData.habits.map((h) => {
            const st = logCounts.get(h.id) ?? { days: 0, elite: 0 };
            return {
              id: h.id,
              title: h.title,
              area: h.area,
              kind: h.kind,
              weeklyTarget: h.weekly_target,
              loggedDays: st.days,
              eliteDays: st.elite,
            };
          }),
          measurements: measurements.slice(0, 30).map((m) => ({
            day: m.day,
            source: m.source,
            sleepMinutes: m.sleep_minutes,
            steps: m.steps,
            energy: m.energy,
            weightKg: m.weight_grams ? Number((m.weight_grams / 1000).toFixed(1)) : null,
            trainingMinutes: m.training_minutes,
          })),
          recentMealsCount7d: meals.length,
        },
      };
    }

    case 'inspect_areas_deep': {
      const area = typeof rawArgs.area === 'string' ? rawArgs.area : undefined;
      const recipeQuery = typeof rawArgs.recipe_query === 'string' ? rawArgs.recipe_query.trim().toLowerCase() : '';

      const [entities, events] = await Promise.all([
        listAreaEntities(supabase, userId, area).catch(() => []),
        listAreaEvents(supabase, userId, area, 120).catch(() => []),
      ]);

      const matchingRecipes = recipeQuery
        ? RECIPES_CATALOG.filter(
            (r) =>
              r.title.toLowerCase().includes(recipeQuery) ||
              r.ingredients.some((i) => i.name.toLowerCase().includes(recipeQuery)),
          )
            .slice(0, 8)
            .map((r) => ({
              title: r.title,
              category: r.category,
              minutes: r.minutes,
              kcalPerPortion: r.kcalPerPortion,
              proteinPerPortion: r.proteinPerPortion,
              estimatedPrice: formatMinor(r.estimatedMinor),
            }))
        : [];

      return {
        summary: `${entities.length} карток, ${events.length} подій${matchingRecipes.length ? `, ${matchingRecipes.length} рецептів` : ''}`,
        result: {
          area: area ?? 'all',
          entities: entities.slice(0, 40).map((e) => ({
            id: e.id,
            area: e.area,
            kind: e.kind,
            title: e.title,
            notes: e.notes,
            metadata: e.metadata,
          })),
          events: events.slice(0, 50).map((ev) => ({
            id: ev.id,
            area: ev.area,
            kind: ev.kind,
            title: ev.title,
            body: ev.body,
            occurred_on: ev.occurred_on,
            due_date: ev.due_date,
            completed: Boolean(ev.completed_at),
            estimate: ev.estimate_minor ? formatMinor(ev.estimate_minor) : null,
          })),
          recipes: matchingRecipes,
        },
      };
    }

    case 'search_journal_and_notes': {
      const query = typeof rawArgs.query === 'string' ? rawArgs.query.trim().toLowerCase() : '';
      const kind = typeof rawArgs.kind === 'string' ? rawArgs.kind : '';
      const snap = await planSnapshot(supabase, userId).catch(() => null);
      const entries = snap?.body.journal ?? [];
      const matched = entries
        .filter((e) => {
          if (kind && e.kind !== kind) return false;
          if (!query) return true;
          return `${e.title} ${e.text} ${e.area ?? ''}`.toLowerCase().includes(query);
        })
        .slice(0, 25)
        .map((e) => ({
          id: e.id,
          kind: e.kind,
          area: e.area,
          day: e.day,
          title: e.title,
          text: e.text.slice(0, 500),
          archived: Boolean(e.archived),
        }));

      return {
        summary: `Знайдено ${matched.length} записів у журналі`,
        result: { totalJournalEntries: entries.length, matched },
      };
    }

    case 'inspect_priority_mirror': {
      const days = Math.min(90, Math.max(7, Number(rawArgs.days) || 14));
      const fromDate = addDaysIso(today, -(days - 1));
      const [profile, tasks, habitsData, events] = await Promise.all([
        getLifeProfile(supabase, userId).catch(() => null),
        listTasks(supabase, userId).catch(() => []),
        listHabitsWithLogs(supabase, userId, fromDate, today).catch(() => ({ habits: [], logs: [] })),
        listAreaEvents(supabase, userId, undefined, 150).catch(() => []),
      ]);

      const activityByArea = new Map<string, { tasksDone: number; habitLogs: number; events: number }>();
      const bump = (rawArea: string | null | undefined, field: 'tasksDone' | 'habitLogs' | 'events') => {
        const key = rawArea === 'money' ? 'finance' : (rawArea || 'personal');
        const cur = activityByArea.get(key) ?? { tasksDone: 0, habitLogs: 0, events: 0 };
        cur[field] += 1;
        activityByArea.set(key, cur);
      };

      for (const t of tasks) {
        if (t.deleted_at || t.status !== 'done' || !t.completed_at) continue;
        if (dateInTimeZone(timezone, new Date(t.completed_at)) >= fromDate) {
          bump(t.area, 'tasksDone');
        }
      }
      const habitArea = new Map(habitsData.habits.map((h) => [h.id, h.area]));
      for (const l of habitsData.logs) {
        if ((l.tier_level ?? 0) > 0 || l.value > 0) bump(habitArea.get(l.habit_id), 'habitLogs');
      }
      for (const ev of events) {
        if (ev.occurred_on >= fromDate && ev.occurred_on <= today) bump(ev.area, 'events');
      }

      return {
        summary: `Дзеркало пріоритетів за ${days} дн.`,
        result: {
          period: `${fromDate}..${today}`,
          declaredFocusAreas: profile?.priorityAreas ?? [],
          headline: profile?.portrait.tagline ?? '',
          actualByArea: Object.fromEntries(activityByArea.entries()),
        },
      };
    }

    default:
      return {
        summary: `Невідомий інструмент ${name}`,
        result: { error: `Unknown tool ${name}` },
      };
  }
}
