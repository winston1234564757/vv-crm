'use client';

import { useId, useMemo, useState, useTransition, type KeyboardEvent } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  ChefHat,
  Circle,
  Clock,
  Flame,
  Package,
  Plus,
  Search,
  ShoppingBasket,
  Timer,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  addRecipeToShoppingAction,
  createAreaEventAction,
  deleteAreaEventAction,
  logMealFromKitchenAction,
  toggleAreaEventAction,
} from '@/app/life/(app)/areas/actions';
import { DrawerSheet } from '@/components/life/ui/DrawerSheet';
import { EmptyState } from '@/components/life/ui/EmptyState';
import { emitStartFocusTimer } from '@/components/life/ui/GlobalFocusTimer';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import { SegmentedControl } from '@/components/life/ui/SegmentedControl';
import ui from '@/components/life/ui/ui.module.css';
import {
  computeMenuShoppingDiff,
  computeRecipeShoppingDiff,
  scaleRecipeIngredients,
  type LifeAreaEventRow,
} from '@/lib/life/domain/areas';
import { formatMinor } from '@/lib/life/domain/money';
import {
  filterRecipesCatalog,
  RECIPE_CATEGORY_LABELS,
  RECIPE_EQUIPMENT_LABELS,
  RECIPES_CATALOG,
  type CatalogRecipe,
  type RecipeCategory,
  type RecipeEquipment,
  type RecipeIngredient,
} from '@/lib/life/domain/recipes-catalog';

type KitchenTab = 'recipes' | 'menu' | 'shopping' | 'pantry';

const CATEGORY_OPTIONS: readonly { key: RecipeCategory | 'all'; label: string }[] = [
  { key: 'all', label: 'Усі' },
  { key: 'breakfast', label: 'Сніданки' },
  { key: 'lunch', label: 'Обіди' },
  { key: 'dinner', label: 'Вечері' },
  { key: 'soup', label: 'Супи' },
  { key: 'snack', label: 'Перекуси' },
];

const HEAT_LABELS: Record<'low' | 'medium' | 'high', string> = {
  low: 'Малий вогонь',
  medium: 'Середній вогонь',
  high: 'Сильний вогонь',
};

function formatQty(qty: number): string {
  return String(Math.round(qty * 100) / 100).replace('.', ',');
}

export function KitchenAreaModule({
  events,
  today,
}: {
  events: readonly LifeAreaEventRow[];
  today: string;
}) {
  const [tab, setTab] = useState<KitchenTab>('recipes');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<RecipeCategory | 'all'>('all');
  const [maxMinutes, setMaxMinutes] = useState<number | null>(null);
  const [equipment, setEquipment] = useState<RecipeEquipment | 'all'>('all');
  const [activeRecipe, setActiveRecipe] = useState<CatalogRecipe | null>(null);
  const [portions, setPortions] = useState<number>(2);
  const [menuDay, setMenuDay] = useState<string>(today);
  const [checkedIngredients, setCheckedIngredients] = useState<Record<string, boolean>>({});
  const [shoppingDraft, setShoppingDraft] = useState('');
  const [pantryName, setPantryName] = useState('');
  const [pantryQty, setPantryQty] = useState('');
  const [pantryUnit, setPantryUnit] = useState('г');
  const [pantryError, setPantryError] = useState<string | null>(null);
  const pantryErrorId = useId();
  const [pending, startTransition] = useTransition();

  const shoppingItems = useMemo(
    () =>
      events
        .filter((e) => !e.deleted_at && e.area === 'kitchen' && e.kind === 'buy')
        .sort((a, b) => Number(Boolean(a.completed_at)) - Number(Boolean(b.completed_at))),
    [events],
  );
  const openShoppingCount = shoppingItems.filter((i) => !i.completed_at).length;

  const pantryEvents = useMemo(
    () => events.filter((e) => !e.deleted_at && e.area === 'kitchen' && e.kind === 'stock'),
    [events],
  );

  const menuEvents = useMemo(
    () =>
      events
        .filter((e) => !e.deleted_at && e.area === 'kitchen' && e.kind === 'menu' && !e.completed_at)
        .sort((a, b) => (a.due_date ?? a.occurred_on).localeCompare(b.due_date ?? b.occurred_on)),
    [events],
  );

  const recipeById = useMemo(
    () => new Map(RECIPES_CATALOG.map((r) => [r.id, r])),
    [],
  );

  const pantryIngredients = useMemo<RecipeIngredient[]>(() => {
    return pantryEvents
      .map((e) => ({
        name: typeof e.facts.name === 'string' ? e.facts.name : e.title,
        qty: typeof e.facts.qty === 'number' ? e.facts.qty : (e.metric_value ?? 1),
        unit: typeof e.facts.unit === 'string' ? e.facts.unit : 'шт',
      }))
      .filter((i) => i.name.trim().length > 0 && i.qty > 0);
  }, [pantryEvents]);

  const filteredRecipes = useMemo(
    () =>
      filterRecipesCatalog(RECIPES_CATALOG, {
        query,
        category,
        maxMinutes,
        equipment,
      }),
    [query, category, maxMinutes, equipment],
  );

  function openRecipe(recipe: CatalogRecipe) {
    setActiveRecipe(recipe);
    setPortions(recipe.basePortions);
    setCheckedIngredients({});
  }

  const activeScaled = useMemo(() => {
    if (!activeRecipe) return [];
    return scaleRecipeIngredients(activeRecipe.ingredients, activeRecipe.basePortions, portions);
  }, [activeRecipe, portions]);

  const activeDiff = useMemo(
    () => computeRecipeShoppingDiff(activeScaled, pantryIngredients),
    [activeScaled, pantryIngredients],
  );

  const menuShoppingDiff = useMemo(() => {
    const entries = menuEvents
      .map((ev) => {
        const recipeId = typeof ev.facts.recipeId === 'string' ? ev.facts.recipeId : '';
        const recipe = recipeById.get(recipeId);
        const p = typeof ev.facts.portions === 'number' && ev.facts.portions > 0 ? ev.facts.portions : 2;
        return recipe ? { recipe, portions: p } : null;
      })
      .filter((x): x is { recipe: CatalogRecipe; portions: number } => x !== null);
    return computeMenuShoppingDiff(entries, pantryIngredients);
  }, [menuEvents, recipeById, pantryIngredients]);

  function handleAddToMenu() {
    if (!activeRecipe || pending) return;
    startTransition(async () => {
      const res = await createAreaEventAction({
        area: 'kitchen',
        kind: 'menu',
        title: activeRecipe.title,
        occurred_on: today,
        due_date: menuDay || today,
        facts: { recipeId: activeRecipe.id, portions },
      });
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося додати в меню', tone: 'error' });
        return;
      }
      emitLifeToast({
        message: `У меню на ${menuDay || today}: ${activeRecipe.title} (×${portions})`,
        tone: 'ok',
      });
    });
  }

  function handlePackMenuToShopping() {
    if (pending || menuShoppingDiff.toBuy.length === 0) {
      if (menuShoppingDiff.toBuy.length === 0) {
        emitLifeToast({ message: 'Усі продукти для меню вже є в запасах', tone: 'ok' });
      }
      return;
    }
    startTransition(async () => {
      const res = await addRecipeToShoppingAction({
        recipeTitle: `Меню (${menuEvents.length} страв)`,
        today,
        items: menuShoppingDiff.toBuy,
      });
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося сформувати покупки', tone: 'error' });
        return;
      }
      const added = res.addedCount ?? 0;
      const skipped = res.skippedDuplicates ?? 0;
      emitLifeToast({
        message:
          added === 0
            ? 'Усі продукти для меню вже є в покупках'
            : skipped > 0
              ? `Додано ${added} позицій із меню (${skipped} вже були в списку)`
              : `Додано ${added} позицій із меню в покупки`,
        tone: 'ok',
      });
      setTab('shopping');
    });
  }

  function handleAddToShopping() {
    if (!activeRecipe || pending) return;
    if (activeDiff.toBuy.length === 0) {
      emitLifeToast({ message: 'Усі інгредієнти вже є в твоїх запасах', tone: 'ok' });
      return;
    }
    startTransition(async () => {
      const res = await addRecipeToShoppingAction({
        recipeTitle: activeRecipe.title,
        today,
        items: activeDiff.toBuy,
      });
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося додати до покупок', tone: 'error' });
        return;
      }
      const added = res.addedCount ?? 0;
      const skipped = res.skippedDuplicates ?? 0;
      emitLifeToast({
        message:
          added === 0
            ? 'Усі ці продукти вже є у відкритому списку покупок'
            : skipped > 0
              ? `Додано ${added} нових позицій (пропущено ${skipped} дублікатів)`
              : `Додано ${added} позицій у покупки`,
        tone: 'ok',
      });
    });
  }

  function handleLogEaten() {
    if (!activeRecipe || pending) return;
    startTransition(async () => {
      const res = await logMealFromKitchenAction({
        day: today,
        recipe_key: activeRecipe.id,
        title: activeRecipe.title,
        portions: 1,
        kcal: activeRecipe.kcalPerPortion,
        protein_g: activeRecipe.proteinPerPortion,
      });
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося записати прийом їжі', tone: 'error' });
        return;
      }
      emitLifeToast({
        message: `Записано у Здоров’я: +${activeRecipe.kcalPerPortion} ккал · +${activeRecipe.proteinPerPortion} г білка`,
        tone: 'ok',
      });
    });
  }

  function handleQuickAddShopping() {
    const clean = shoppingDraft.trim();
    if (!clean || pending) return;
    startTransition(async () => {
      const res = await createAreaEventAction({
        area: 'kitchen',
        kind: 'buy',
        title: clean,
        occurred_on: today,
      });
      if (res.ok) {
        setShoppingDraft('');
      } else {
        emitLifeToast({ message: res.error ?? 'Не вдалося додати продукт', tone: 'error' });
      }
    });
  }

  function handleShoppingKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleQuickAddShopping();
    }
  }

  function handleAddPantry(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    const clean = pantryName.trim();
    const qty = Number(pantryQty.replace(',', '.'));
    if (!clean) {
      setPantryError('Вкажи назву продукту');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0 || qty > 1000000) {
      setPantryError('Вкажи додатну кількість числом (напр. 500 або 1.5)');
      return;
    }
    setPantryError(null);
    startTransition(async () => {
      const res = await createAreaEventAction({
        area: 'kitchen',
        kind: 'stock',
        title: clean,
        occurred_on: today,
        metric_value: qty,
        facts: { name: clean, qty, unit: pantryUnit.trim() || 'г' },
      });
      if (res.ok) {
        setPantryName('');
        setPantryQty('');
        emitLifeToast({ message: `У запасах: ${clean}`, tone: 'ok' });
      } else {
        setPantryError(res.error ?? 'Не вдалося зберегти запас');
      }
    });
  }

  return (
    <div className="space-y-5">
      {/* Compact Craft Kitchen Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-bold tracking-[-0.028em] text-[#141518]">
            Кухня й рецепти
          </h2>
          <p className="text-[13.5px] text-[var(--life-text-muted)]">
            {RECIPES_CATALOG.length} готових бюджетних страв під звичайну техніку — обирай, перераховуй порції та готуй із таймером.
          </p>
        </div>

        <SegmentedControl<KitchenTab>
          ariaLabel="Вкладки кухні"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'recipes', label: 'Рецепти', count: RECIPES_CATALOG.length, icon: <ChefHat className="h-3.5 w-3.5" aria-hidden="true" /> },
            { value: 'menu', label: 'Меню', count: menuEvents.length, icon: <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> },
            { value: 'shopping', label: 'Покупки', count: openShoppingCount, icon: <ShoppingBasket className="h-3.5 w-3.5" aria-hidden="true" /> },
            { value: 'pantry', label: 'Запаси', count: pantryEvents.length, icon: <Package className="h-3.5 w-3.5" aria-hidden="true" /> },
          ]}
        />
      </div>

      {/* TAB 1: READY CATALOG OF 54 RECIPES */}
      {tab === 'recipes' && (
        <div className="space-y-4">
          {/* Calm filter bar */}
          <div className={`${ui.studioTile} space-y-3`}>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[210px] flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--life-text-subtle)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Пошук страви або продукту"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Пошук страви або продукту (напр. гречка, сир, тунець)..."
                  className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] pr-3 pl-9 text-[13.5px] text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[#141518]/18"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { val: null, label: 'Будь-який час' },
                  { val: 15, label: '≤15 хв' },
                  { val: 30, label: '≤30 хв' },
                ].map((opt) => (
                  <button
                    key={String(opt.val)}
                    type="button"
                    onClick={() => setMaxMinutes(opt.val)}
                    className={`min-h-9 rounded-full px-3 text-[12.5px] font-medium transition-colors ${
                      maxMinutes === opt.val
                        ? 'bg-[#141518] text-[#FCFCFA]'
                        : 'bg-[var(--life-surface-subtle)] text-[#141518] hover:bg-black/8'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {CATEGORY_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setCategory(opt.key)}
                    className={`min-h-8 rounded-full px-3 text-[12.5px] font-medium transition-colors ${
                      category === opt.key
                        ? 'bg-[#DCF0BE] font-semibold text-[#141518]'
                        : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'stove', 'oven', 'blender', 'no_cook'] as const).map((eq) => (
                  <button
                    key={eq}
                    type="button"
                    onClick={() => setEquipment(eq)}
                    className={`min-h-7 rounded-full px-2.5 text-[11.5px] font-medium transition-colors ${
                      equipment === eq
                        ? 'bg-[#141518]/10 text-[#141518]'
                        : 'text-[var(--life-text-muted)] hover:text-[#141518]'
                    }`}
                  >
                    {eq === 'all' ? 'Уся техніка' : RECIPE_EQUIPMENT_LABELS[eq]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Recipe Grid */}
          {filteredRecipes.length === 0 ? (
            <EmptyState
              icon={<ChefHat className="h-5 w-5" />}
              title="За такими фільтрами страв не знайдено"
              description="Спробуй прибрати обмеження по часу або змінити інгредієнт у пошуку."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setCategory('all');
                    setMaxMinutes(null);
                    setEquipment('all');
                  }}
                  className="min-h-9 rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA]"
                >
                  Показати всі {RECIPES_CATALOG.length} рецептів
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredRecipes.map((recipe) => {
                const perPortionMinor = Math.round(recipe.estimatedMinor / recipe.basePortions);
                return (
                  <button
                    key={recipe.id}
                    type="button"
                    onClick={() => openRecipe(recipe)}
                    className={`${ui.studioTile} group flex flex-col justify-between gap-3 text-left transition-transform duration-150 hover:-translate-y-0.5`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--life-text-muted)]">
                        <span className="rounded-full bg-[#DCF0BE] px-2.5 py-0.5 font-medium text-[#2A3B12]">
                          {RECIPE_CATEGORY_LABELS[recipe.category]}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {recipe.minutes} хв
                        </span>
                      </div>

                      <h3 className="text-[16px] font-semibold tracking-[-0.02em] leading-snug text-[#141518] group-hover:text-[#355A09]">
                        {recipe.title}
                      </h3>

                      <p className="line-clamp-2 text-[12.5px] text-[var(--life-text-muted)]">
                        {recipe.ingredients.map((i) => i.name).join(' · ')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[12px] text-[var(--life-text-muted)] tabular-nums">
                      <span className="font-semibold text-[#141518]">
                        ≈ {formatMinor(perPortionMinor)}/порц.
                      </span>
                      <span>
                        {recipe.kcalPerPortion} ккал · {recipe.proteinPerPortion}г білка
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: WEEKLY MENU */}
      {tab === 'menu' && (
        <div className={`${ui.studioTile} space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-[16px] font-semibold text-[#141518]">План меню</h3>
              <p className="text-[12.5px] text-[var(--life-text-muted)]">
                Додавай страви з каталогу на дні тижня та збирай спільний список покупок у 1 клік (мінус запаси).
              </p>
            </div>
            {menuEvents.length > 0 && (
              <button
                type="button"
                disabled={pending}
                onClick={handlePackMenuToShopping}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#141518] px-4 text-[13px] font-semibold text-[#FCFCFA] disabled:opacity-40"
              >
                <ShoppingBasket className="h-3.5 w-3.5" aria-hidden="true" />
                Покупки для меню ({menuShoppingDiff.toBuy.length})
              </button>
            )}
          </div>

          {menuEvents.length === 0 ? (
            <EmptyState
              icon={<CalendarDays className="h-5 w-5" />}
              title="Меню ще порожнє"
              description="Відкрий будь-який рецепт у каталозі та натисни «+ У меню», щоб спланувати харчування на кілька днів."
              action={
                <button
                  type="button"
                  onClick={() => setTab('recipes')}
                  className="min-h-9 rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA]"
                >
                  Обрати страву
                </button>
              }
            />
          ) : (
            <ul className="divide-y divide-[var(--life-separator)]">
              {menuEvents.map((ev) => {
                const recipeId = typeof ev.facts.recipeId === 'string' ? ev.facts.recipeId : '';
                const recipe = recipeById.get(recipeId);
                const p = typeof ev.facts.portions === 'number' ? ev.facts.portions : 2;
                return (
                  <li key={ev.id} className="flex items-center justify-between gap-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (recipe) {
                          openRecipe(recipe);
                          setPortions(p);
                        }
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-[14px] font-semibold text-[#141518] hover:text-[#355A09]">
                        {ev.title}
                      </p>
                      <p className="text-[12px] text-[var(--life-text-muted)] tabular-nums">
                        {ev.due_date ?? ev.occurred_on} · {p} порц.
                        {recipe ? ` · ${recipe.minutes} хв · ${recipe.kcalPerPortion} ккал/порц.` : ''}
                      </p>
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          const res = await toggleAreaEventAction(ev.id, true);
                          if (!res.ok) {
                            emitLifeToast({ message: res.error ?? 'Не вдалося позначити страву', tone: 'error' });
                            return;
                          }
                          emitLifeToast({ message: `Приготовано: ${ev.title}`, tone: 'ok' });
                        })
                      }
                      className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-full bg-[#DCF0BE] px-2.5 text-[11.5px] font-semibold text-[#141518] hover:bg-[#cfe9a8]"
                    >
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Готово
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          const res = await deleteAreaEventAction(ev.id);
                          if (!res.ok) emitLifeToast({ message: res.error ?? 'Не вдалося прибрати страву', tone: 'error' });
                        })
                      }
                      aria-label={`Прибрати ${ev.title} з меню`}
                      className="p-2 text-[var(--life-text-subtle)] hover:text-[#B62539]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* TAB 3: SHOPPING LIST */}
      {tab === 'shopping' && (
        <div className={`${ui.studioTile} space-y-4`}>
          <div className="flex items-center gap-2 rounded-[14px] bg-[var(--life-surface-subtle)] px-3 py-1.5">
            <Plus className="h-4 w-4 text-[var(--life-text-subtle)]" aria-hidden="true" />
            <input
              type="text"
              value={shoppingDraft}
              onChange={(e) => setShoppingDraft(e.target.value)}
              onKeyDown={handleShoppingKey}
              placeholder="Додати продукт у список покупок… Enter"
              className="min-h-9 w-full bg-transparent text-[14px] text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
            />
            <button
              type="button"
              disabled={pending || !shoppingDraft.trim()}
              onClick={handleQuickAddShopping}
              className="min-h-8 shrink-0 rounded-full bg-[#141518] px-3.5 text-[12.5px] font-medium text-[#FCFCFA] disabled:opacity-40"
            >
              Додати
            </button>
          </div>

          {shoppingItems.length === 0 ? (
            <EmptyState
              icon={<ShoppingBasket className="h-5 w-5" />}
              title="Список покупок порожній"
              description="Відкрий будь-який рецепт і натисни «+ До списку покупок» — інгредієнти додадуться автоматично."
            />
          ) : (
            <ul className="divide-y divide-[var(--life-separator)]">
              {shoppingItems.map((item) => {
                const done = Boolean(item.completed_at);
                return (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          const res = await toggleAreaEventAction(item.id, !done);
                          if (!res.ok) emitLifeToast({ message: res.error ?? 'Не вдалося оновити статус', tone: 'error' });
                        })
                      }
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      {done ? (
                        <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#0A7A53]" aria-hidden="true" />
                      ) : (
                        <Circle className="h-4.5 w-4.5 shrink-0 text-[#c5c5c0]" aria-hidden="true" />
                      )}
                      <div className="min-w-0">
                        <p className={`truncate text-[14px] font-medium ${done ? 'text-[var(--life-text-subtle)] line-through' : 'text-[#141518]'}`}>
                          {item.title}
                        </p>
                        {item.body ? (
                          <p className="truncate text-[11.5px] text-[var(--life-text-muted)]">{item.body}</p>
                        ) : null}
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          const res = await deleteAreaEventAction(item.id);
                          if (!res.ok) emitLifeToast({ message: res.error ?? 'Не вдалося видалити', tone: 'error' });
                        })
                      }
                      aria-label={`Видалити ${item.title}`}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--life-text-subtle)] hover:bg-black/5 hover:text-[#B62539]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* TAB 3: PANTRY STOCK */}
      {tab === 'pantry' && (
        <div className={`${ui.studioTile} space-y-4`}>
          <form onSubmit={handleAddPantry} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <input
              type="text"
              required
              maxLength={80}
              value={pantryName}
              onChange={(e) => setPantryName(e.target.value)}
              placeholder="Що є вдома (напр. Гречка)"
              className="min-h-10 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518] sm:col-span-6"
            />
            <input
              type="text"
              required
              inputMode="decimal"
              value={pantryQty}
              aria-invalid={pantryError ? true : undefined}
              aria-describedby={pantryError ? pantryErrorId : undefined}
              onChange={(e) => {
                setPantryQty(e.target.value);
                if (pantryError) setPantryError(null);
              }}
              placeholder="Кількість"
              className={`min-h-10 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518] tabular-nums sm:col-span-2 ${
                pantryError ? 'ring-2 ring-[var(--life-error)]' : ''
              }`}
            />
            <select
              value={pantryUnit}
              onChange={(e) => setPantryUnit(e.target.value)}
              aria-label="Одиниця виміру"
              className="min-h-10 rounded-[12px] bg-[var(--life-surface-subtle)] px-2.5 text-[13.5px] text-[#141518] sm:col-span-2"
            >
              <option value="г">г</option>
              <option value="кг">кг</option>
              <option value="мл">мл</option>
              <option value="л">л</option>
              <option value="шт">шт</option>
            </select>
            <button
              type="submit"
              disabled={pending}
              className="min-h-10 rounded-[12px] bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA] disabled:opacity-40 sm:col-span-2"
            >
              Додати
            </button>
          </form>
          {pantryError ? (
            <p id={pantryErrorId} role="alert" className="text-[12px] font-medium text-[#B62539]">
              {pantryError}
            </p>
          ) : null}

          {pantryEvents.length === 0 ? (
            <EmptyState
              icon={<Package className="h-5 w-5" />}
              title="Запаси ще не додані"
              description="Запиши базові крупи, яйця чи олію — рецепти автоматично відніматимуть їх зі списку покупок."
            />
          ) : (
            <div className="flex flex-wrap gap-2">
              {pantryEvents.map((p) => {
                const qty = typeof p.facts.qty === 'number' ? p.facts.qty : (p.metric_value ?? 1);
                const unit = typeof p.facts.unit === 'string' ? p.facts.unit : 'шт';
                return (
                  <span
                    key={p.id}
                    className="inline-flex items-center gap-2 rounded-full bg-[var(--life-surface-subtle)] py-1.5 pr-2 pl-3.5 text-[13px] font-medium text-[#141518]"
                  >
                    <span>
                      {p.title} · <strong className="tabular-nums">{formatQty(qty)} {unit}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          const res = await deleteAreaEventAction(p.id);
                          if (!res.ok) emitLifeToast({ message: res.error ?? 'Не вдалося прибрати запас', tone: 'error' });
                        })
                      }
                      aria-label={`Прибрати ${p.title}`}
                      className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--life-text-subtle)] hover:bg-black/8 hover:text-[#B62539]"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* COOKING MODE DRAWER */}
      <DrawerSheet
        open={Boolean(activeRecipe)}
        onClose={() => setActiveRecipe(null)}
        title={activeRecipe?.title ?? 'Рецепт'}
        subtitle={
          activeRecipe
            ? `${RECIPE_CATEGORY_LABELS[activeRecipe.category]} · ${activeRecipe.minutes} хв · ${RECIPE_EQUIPMENT_LABELS[activeRecipe.equipment]}`
            : undefined
        }
      >
        {activeRecipe ? (
          <div className="space-y-5">
            {/* Portion & nutrition bar */}
            <div className="rounded-[18px] bg-[#DCF0BE]/65 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold text-[#2A3B12]">Порції</span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4].map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPortions(p)}
                      className={`min-h-8 min-w-9 rounded-full px-2.5 text-[12.5px] font-semibold tabular-nums transition-colors ${
                        portions === p
                          ? 'bg-[#141518] text-[#FCFCFA]'
                          : 'bg-white/75 text-[#141518] hover:bg-white'
                      }`}
                    >
                      ×{p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-[12px] bg-white/75 p-2">
                  <span className="block text-[11px] text-[#3B4B22]">Орієнтовно</span>
                  <strong className="text-[14px] font-bold text-[#141518] tabular-nums">
                    {formatMinor(Math.round((activeRecipe.estimatedMinor * portions) / activeRecipe.basePortions))}
                  </strong>
                </div>
                <div className="rounded-[12px] bg-white/75 p-2">
                  <span className="block text-[11px] text-[#3B4B22]">На 1 порцію</span>
                  <strong className="text-[14px] font-bold text-[#141518] tabular-nums">
                    {activeRecipe.kcalPerPortion} ккал
                  </strong>
                </div>
                <div className="rounded-[12px] bg-white/75 p-2">
                  <span className="block text-[11px] text-[#3B4B22]">Білок</span>
                  <strong className="text-[14px] font-bold text-[#141518] tabular-nums">
                    {activeRecipe.proteinPerPortion} г
                  </strong>
                </div>
              </div>
            </div>

            {/* Ingredients checklist */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[14px] font-semibold text-[#141518]">Інгредієнти ({portions} порц.)</h3>
                {activeDiff.coveredCount > 0 ? (
                  <span className="text-[12px] font-medium text-[#0A7A53]">
                    Є в запасах: {activeDiff.coveredCount} із {activeScaled.length}
                  </span>
                ) : null}
              </div>
              <ul className="space-y-1.5">
                {activeScaled.map((item) => {
                  const isChecked = Boolean(checkedIngredients[item.name]);
                  return (
                    <li key={item.name}>
                      <button
                        type="button"
                        onClick={() =>
                          setCheckedIngredients((prev) => ({
                            ...prev,
                            [item.name]: !prev[item.name],
                          }))
                        }
                        className="flex w-full items-center justify-between gap-2 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 py-2 text-left text-[13.5px]"
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className={`flex h-4.5 w-4.5 items-center justify-center rounded-full ${
                              isChecked ? 'bg-[#0A7A53] text-white' : 'bg-white text-transparent'
                            }`}
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                          </span>
                          <span className={isChecked ? 'text-[var(--life-text-subtle)] line-through' : 'text-[#141518]'}>
                            {item.name}
                          </span>
                        </span>
                        <span className="font-semibold text-[#141518] tabular-nums">
                          {formatQty(item.qty)} {item.unit}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Cooking steps with integrated timer buttons */}
            <div className="space-y-2.5">
              <h3 className="text-[14px] font-semibold text-[#141518]">Покроково</h3>
              <ol className="space-y-2.5">
                {activeRecipe.steps.map((step, idx) => (
                  <li
                    key={idx}
                    className="rounded-[14px] bg-[var(--life-surface-subtle)] p-3.5 space-y-2"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#141518] text-[12px] font-bold text-[#FCFCFA] tabular-nums">
                        {idx + 1}
                      </span>
                      <p className="text-[13.5px] leading-relaxed text-[#141518]">{step.text}</p>
                    </div>
                    {(step.minutes || step.heat) && (
                      <div className="flex flex-wrap items-center gap-2 pl-8">
                        {step.heat ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11.5px] font-medium text-[#583425]">
                            <Flame className="h-3 w-3 text-[#B5451B]" aria-hidden="true" />
                            {HEAT_LABELS[step.heat]}
                          </span>
                        ) : null}
                        {step.minutes ? (
                          <button
                            type="button"
                            onClick={() => {
                              emitStartFocusTimer({
                                title: `${activeRecipe.title} · крок ${idx + 1}`,
                                minutes: step.minutes!,
                                today,
                                taskId: null,
                              });
                              emitLifeToast({
                                message: `Таймер на ${step.minutes} хв запущено`,
                                tone: 'ok',
                              });
                            }}
                            className="inline-flex min-h-7 items-center gap-1 rounded-full bg-[#141518] px-3 text-[11.5px] font-medium text-[#FCFCFA] hover:bg-[#23252a]"
                          >
                            <Timer className="h-3 w-3" aria-hidden="true" />
                            Таймер {step.minutes} хв
                          </button>
                        ) : null}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </div>

            {/* Plan into Menu + Primary actions */}
            <div className="space-y-2.5 pt-2">
              <div className="flex flex-wrap items-center gap-2 rounded-[14px] bg-[var(--life-surface-subtle)] p-2.5">
                <CalendarDays className="h-4 w-4 shrink-0 text-[var(--life-text-muted)]" aria-hidden="true" />
                <input
                  type="date"
                  value={menuDay}
                  onChange={(e) => setMenuDay(e.target.value)}
                  aria-label="День у меню"
                  className="min-h-8 flex-1 rounded-[10px] bg-white px-2.5 text-[12.5px] text-[#141518]"
                />
                <button
                  type="button"
                  disabled={pending}
                  onClick={handleAddToMenu}
                  className="min-h-8 rounded-full bg-white px-3.5 text-[12.5px] font-semibold text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.08)] hover:bg-black/5 disabled:opacity-40"
                >
                  + У меню
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={pending}
                  onClick={handleAddToShopping}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#141518] px-4 text-[13.5px] font-semibold text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-50"
                >
                  <ShoppingBasket className="h-4 w-4" aria-hidden="true" />
                  У покупки ({activeDiff.toBuy.length})
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={handleLogEaten}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-[#DCF0BE] px-4 text-[13.5px] font-semibold text-[#141518] hover:bg-[#d0e9ab] disabled:opacity-50"
                >
                  <Utensils className="h-4 w-4" aria-hidden="true" />
                  Зʼїв (1 порц.)
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </DrawerSheet>
    </div>
  );
}
