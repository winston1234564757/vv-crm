import { createClient } from "./supabase/server";
import { supabaseCast } from "./utils/supabase";
import { getSettings } from "./data-settings";
import { loadDataset } from "./profit-dataset";
import { revenueSplit, type RevenueSplit } from "./data-dashboard";
import { filterActiveAccounts, splitByKind } from "@/lib/utils/finance";
import { dayKey } from "./utils/day";
import {
  allocateSaleRevenue,
  computeProfit,
  dailySeries,
  dayRange,
  floorAtEpoch,
  resolveRange,
  LEDGER_MAX_DAYS,
  type DayPoint,
  type ProfitResult,
} from "./profit";
import {
  countOperations,
  dayNeighbours,
  hourlyBuckets,
  previousWorkingDay,
  type DayOperation,
} from "./day-report";

/**
 * Дані сторінок «Дні».
 *
 * Прибуток рахує рушій `lib/profit.ts` — той самий виклик, що годує дашборд і
 * Фінанси. Тому денна цифра тут не може розійтися з ними за побудовою, а не за
 * домовленістю. Жодних власних підсумків виторгу в цьому файлі бути не
 * повинно — це стереже `__tests__/no-raw-revenue-sum.test.ts`.
 */

export interface DayRow extends DayPoint {
  /** Чеки плюс видані платні ремонти. Ремонт із ціною 0 не рахується. */
  operations: number;
}

export interface DayItemRow {
  name: string;
  quantity: number;
  price: number;
}

export interface DayOperationRow {
  id: string;
  at: string;
  amount: number;
  kind: "sale" | "repair";
  title: string;
  customer: string;
  payment: string;
  items?: DayItemRow[];
  cashBefore: number;
  cashAfter: number;
  cashlessBefore: number;
  cashlessAfter: number;
}

export interface DayExpenseRow {
  id: string;
  at: string;
  amount: number;
  title: string;
  category: string;
  safe: string;
  cashBefore: number;
  cashAfter: number;
  cashlessBefore: number;
  cashlessAfter: number;
}

export interface DayMoveRow {
  id: string;
  at: string;
  amount: number;
  from: string;
  to: string;
  fromType: string;
  toType: string;
  kind: string;
  description: string;
  /** Хто провів. Порожньо, якщо автор невідомий. */
  by: string;
  href: string | null;
  items?: DayItemRow[];
  cashBefore: number;
  cashAfter: number;
  cashlessBefore: number;
  cashlessAfter: number;
}

export interface DayReport {
  day: string;
  profit: ProfitResult;
  split: RevenueSplit;
  operations: DayOperationRow[];
  /**
   * Операційні витрати — без капітальних закупів і без вилучень із сейфа
   * чистого прибутку. Саме ці два числа йдуть у «Витрати» і «Чистими», так
   * само, як у списку днів і на дашборді.
   */
  expenses: DayExpenseRow[];
  /**
   * Витрати, виключені з операційних: капітальні закупи й вилучення частки
   * власником. Гроші з каси пішли, тож ховати їх зі сторінки не можна, але в
   * «Чистими» вони не входять — рахувати вдруге означало б подвійний рахунок.
   */
  otherExpenses: DayExpenseRow[];
  /** Реальні рухи; автоматичні розподіли по сейфах лежать окремо. */
  moves: DayMoveRow[];
  distributions: { count: number; total: number };
  hourly: { hour: number; revenue: number; count: number }[];
  neighbours: { prev: string | null; next: string | null };
  previousDay: { day: string; profit: number } | null;
}

/** Скільки днів назад тягнемо датасет заради дельти в hero. */
const DELTA_LOOKBACK_DAYS = 30;

/**
 * Id сейфа чистого прибутку. Потрібен `dailySeries`, щоб не порахувати
 * вилучення частки власником як операційну витрату: воно вже є частиною
 * розподіленого прибутку, і другий раз у P&L — подвійний рахунок.
 *
 * Дашборд передає його в ту саму функцію. Передати сюди `null` означало б, що
 * «чистими» за день на цій сторінці і на дашборді рахуються по-різному — рівно
 * та розбіжність, від якої лікували решту системи.
 */
async function netProfitSafe(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<string | null> {
  const { data, error } = await supabase.from("safes").select("id, type");
  if (error) throw error;
  return (data ?? []).find((s) => s.type === "net_profit")?.id ?? null;
}

const MOVE_LABELS: Record<string, string> = {
  sale: "Продаж",
  repair_payment: "Оплата ремонту",
  expense: "Витрата",
  inventory: "Закупівля",
  top_up: "Поповнення",
  client_order: "Замовлення",
  accessory: "Аксесуар",
  distribution: "Розподіл",
};

/**
 * Список днів від епохи, найновіші зверху.
 *
 * Це та сама пачка запитів, яку дашборд і так робить при кожному відкритті —
 * нової вартості не з'являється. Стеля `LEDGER_MAX_DAYS` спрацює раніше, ніж
 * таблиця стане завеликою.
 */
export async function getDayList(): Promise<DayRow[]> {
  const supabase = await createClient();
  const settings = await getSettings();
  const now = new Date();

  const todayRange = resolveRange("today", now);
  const start = new Date(todayRange.start);
  start.setDate(start.getDate() - LEDGER_MAX_DAYS);
  const window = floorAtEpoch(start, todayRange.end, settings.finance_epoch);
  if (window.empty) return [];

  const [loaded, netProfitSafeId] = await Promise.all([
    loadDataset(supabase, window.start, window.end),
    netProfitSafe(supabase),
  ]);
  const series = dailySeries(loaded.dataset, window.start, window.end, {
    capitalCategoryId: settings.capital_category_id,
    netProfitSafeId,
  });

  const salesByDay = new Map<string, { id: string }[]>();
  for (const s of loaded.dataset.sales) {
    const k = dayKey(new Date(s.created_at));
    const arr = salesByDay.get(k);
    if (arr) arr.push({ id: s.id });
    else salesByDay.set(k, [{ id: s.id }]);
  }
  const repairsByDay = new Map<string, { price: number }[]>();
  for (const r of loaded.dataset.repairs) {
    const k = dayKey(new Date(r.settled_at));
    const arr = repairsByDay.get(k);
    if (arr) arr.push({ price: r.price });
    else repairsByDay.set(k, [{ price: r.price }]);
  }

  return series
    .map((p) => ({
      ...p,
      operations: countOperations(salesByDay.get(p.day) ?? [], repairsByDay.get(p.day) ?? []),
    }))
    .reverse();
}

/**
 * Повний зріз одного дня.
 *
 * Вікно — `[день − 30, кінець дня)`. Відступ назад потрібен лише для дельти в
 * hero: порахувати прибуток попереднього робочого дня з одноденного вікна
 * неможливо. Тридцять днів — та сама вага, яку дашборд носить у пресеті
 * «30 днів». Від епохи не вантажимо навмисно: сторінка одного дня не має
 * тягнути весь датасет магазину заради одного числа.
 *
 * `null` — день до епохи або в майбутньому. День у межах, але порожній,
 * повертає звіт із нулями: «нуль» і «немає такого дня» — різні відповіді.
 */
export async function getDayReport(day: string): Promise<DayReport | null> {
  const supabase = await createClient();
  const settings = await getSettings();
  const now = new Date();
  const todayKey = dayKey(now);

  if (day > todayKey) return null;

  const epochDay = settings.finance_epoch ? dayKey(new Date(settings.finance_epoch)) : null;
  if (epochDay && day < epochDay) return null;

  const target = dayRange(day);
  const lookbackStart = new Date(target.start);
  lookbackStart.setDate(lookbackStart.getDate() - DELTA_LOOKBACK_DAYS);
  const window = floorAtEpoch(lookbackStart, target.end, settings.finance_epoch);
  if (window.empty) return null;

  const loaded = await loadDataset(supabase, window.start, window.end);

  const inDay = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= target.start.getTime() && t < target.end.getTime();
  };

  const daySales = loaded.dataset.sales.filter((s) => inDay(s.created_at));
  const dayRepairs = loaded.dataset.repairs.filter((r) => inDay(r.settled_at));

  const profit = computeProfit(daySales, loaded.dataset.devices, dayRepairs);
  const repairRevenue = profit.byCategory.find((c) => c.category === "repair")?.revenue ?? 0;
  const split = await revenueSplit(
    supabase,
    loaded,
    daySales,
    dayRepairs,
    profit.revenue,
    repairRevenue,
  );

  /* Один виклик на всю функцію: те саме значення йде і в dailySeries (для
     дельти проти попереднього дня), і нижче — в розбивку витрат дня на
     операційні й решту. Два окремі запити тут дали б шанс, щоб один з них
     колись мовчки розійшовся з іншим. */
  const netProfitSafeId = await netProfitSafe(supabase);

  const series = dailySeries(loaded.dataset, window.start, window.end, {
    capitalCategoryId: settings.capital_category_id,
    netProfitSafeId,
  });
  const prevKey = previousWorkingDay(day, series);
  const prevPoint = prevKey ? series.find((p) => p.day === prevKey) : undefined;

  /* Погодинний розклад бере ВИЗНАНИЙ виторг, а не збережену суму чека: інакше
     стовпчики склались би в число, відмінне від `profit.revenue` на тій самій
     сторінці. Розбіжність вилазить у крайньому випадку, який `profit.ts`
     описує окремо — підсумок чека більший за суму його позицій: рушій тоді
     фіксує виторг на позиціях і догори не тягне, а сира сума тягнула б.
     Тому продажі проходять через `allocateSaleRevenue`, і сума по всіх
     годинах дорівнює виторгу дня за побудовою.

     Ціна ремонту — уже визнаний виторг: `computeProfit` бере її як є.

     Рядки в списку операцій навмисно лишаються на збереженій сумі — там це
     відповідь на «що пробили», а не на «скільки заробили». */
  const ops: DayOperation[] = [
    ...daySales.map((s) => ({
      at: s.created_at,
      amount: allocateSaleRevenue(s.items, s.total_amount).reduce((a, b) => a + b, 0),
      kind: "sale" as const,
    })),
    ...dayRepairs
      .filter((r) => r.price > 0)
      .map((r) => ({ at: r.settled_at, amount: r.price, kind: "repair" as const })),
  ];

  const startStr = target.start.toISOString();
  const endStr = target.end.toISOString();

  const [saleDetailRes, repairDetailRes, expensesRes, catRes, txRes, safesRes] = await Promise.all([
    daySales.length > 0
      ? supabase
          .from("sales")
          .select("id, notes, customers(name), payment_splits(method), sale_items(id, item_type, item_id, quantity, unit_price, total_price)")
          .in("id", daySales.map((s) => s.id))
      : Promise.resolve({ data: [], error: null }),
    dayRepairs.length > 0
      ? supabase
          .from("repairs")
          .select("id, device_name, issue, payment_status, customers(name)")
          .in("id", dayRepairs.map((r) => r.id))
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("expenses")
      .select("id, amount, description, category_id, paid_from_safe_id, paid_from_register_id, created_at")
      .gte("created_at", startStr)
      .lt("created_at", endStr),
    supabase.from("expense_categories").select("id, name"),
    supabase
      .from("transactions")
      .select(
        "id, amount, from_type, from_id, to_type, to_id, reference_type, reference_id, description, created_at, created_by, payment_method, from_balance_before, from_balance_after, to_balance_before, to_balance_after",
      )
      .gte("created_at", startStr)
      .order("created_at", { ascending: false }),
    supabase.from("safes").select("id, name"),
  ]);

  if (saleDetailRes.error) throw saleDetailRes.error;
  if (repairDetailRes.error) throw repairDetailRes.error;
  if (expensesRes.error) throw expensesRes.error;
  if (catRes.error) throw catRes.error;
  if (txRes.error) throw txRes.error;
  if (safesRes.error) throw safesRes.error;

  // Resolve item names for all sale items
  const rawSales = (saleDetailRes.data ?? []) as Array<{
    id: string;
    notes: string | null;
    customers: { name: string } | null;
    payment_splits: { method: string }[] | null;
    sale_items: Array<{
      id: string;
      item_type: "device" | "accessory" | "part" | "service";
      item_id: string;
      quantity: number;
      unit_price: number;
      total_price: number;
    }> | null;
  }>;

  const devIds: string[] = [];
  const accIds: string[] = [];
  const partIds: string[] = [];
  const srvIds: string[] = [];

  for (const s of rawSales) {
    for (const it of s.sale_items ?? []) {
      if (it.item_type === "device") devIds.push(it.item_id);
      else if (it.item_type === "accessory") accIds.push(it.item_id);
      else if (it.item_type === "part") partIds.push(it.item_id);
      else if (it.item_type === "service") srvIds.push(it.item_id);
    }
  }

  const [devRes, accRes, prtRes, srvRes] = await Promise.all([
    devIds.length > 0 ? supabase.from("devices").select("id, brand, model").in("id", devIds) : Promise.resolve({ data: [] }),
    accIds.length > 0 ? supabase.from("accessories").select("id, name").in("id", accIds) : Promise.resolve({ data: [] }),
    partIds.length > 0 ? supabase.from("parts").select("id, name").in("id", partIds) : Promise.resolve({ data: [] }),
    srvIds.length > 0 ? supabase.from("services").select("id, name").in("id", srvIds) : Promise.resolve({ data: [] }),
  ]);

  const devMap = new Map<string, string>(((devRes.data as Array<{ id: string; brand: string | null; model: string | null }>) || []).map((d) => [d.id, `${d.brand || ""} ${d.model || ""}`.trim() || "Пристрій"]));
  const accMap = new Map<string, string>(((accRes.data as Array<{ id: string; name: string | null }>) || []).map((a) => [a.id, a.name || "Аксесуар"]));
  const prtMap = new Map<string, string>(((prtRes.data as Array<{ id: string; name: string | null }>) || []).map((p) => [p.id, p.name || "Запчастина"]));
  const srvMap = new Map<string, string>(((srvRes.data as Array<{ id: string; name: string | null }>) || []).map((s) => [s.id, s.name || "Послуга"]));

  const getItemName = (type: string, id: string) => {
    if (type === "device") return devMap.get(id) || "Пристрій";
    if (type === "accessory") return accMap.get(id) || "Аксесуар";
    if (type === "part") return prtMap.get(id) || "Запчастина";
    if (type === "service") return srvMap.get(id) || "Послуга";
    return "Товар";
  };

  const saleItemsMap = new Map<string, DayItemRow[]>();
  for (const s of rawSales) {
    const items: DayItemRow[] = (s.sale_items ?? []).map((it) => ({
      name: getItemName(it.item_type, it.item_id),
      quantity: it.quantity,
      price: it.unit_price,
    }));
    saleItemsMap.set(s.id, items);
  }

  const saleMeta = new Map(rawSales.map((s) => [s.id, s]));
  const repairMeta = new Map(
    supabaseCast<
      { id: string; device_name: string; issue: string | null; payment_status: string | null; customers: { name: string } | null }[]
    >(repairDetailRes.data ?? []).map((r) => [r.id, r]),
  );

  const formatSaleTitle = (notes: string | null, items: DayItemRow[] | undefined): string => {
    if (items && items.length > 0) {
      if (items.length === 1) {
        return `${items[0].name} (${items[0].quantity} шт)`;
      }
      if (items.length === 2) {
        return `${items[0].name}, ${items[1].name}`;
      }
      return `${items[0].name} + ще ${items.length - 1} тов.`;
    }
    return notes?.split("\n")[0] || "Продаж";
  };

  const allMovesSinceDayStart = txRes.data ?? [];
  const allMoves = allMovesSinceDayStart.filter((t) => inDay(t.created_at));

  // Model timeline of global cash and cashless balances from active registers
  const activeRegisters = filterActiveAccounts(loaded.cashRegisters);
  const registerKinds = splitByKind(activeRegisters);
  let currentCash = registerKinds.cash;
  let currentCashless = registerKinds.cashless;

  const txGlobalSnapshots = new Map<string, { cashBefore: number; cashAfter: number; cashlessBefore: number; cashlessAfter: number }>();
  const refGlobalSnapshots = new Map<string, { cashBefore: number; cashAfter: number; cashlessBefore: number; cashlessAfter: number }>();

  const cashlessRegisterIds = new Set(
    loaded.cashRegisters.filter((r) => r.type === "cashless").map((r) => r.id)
  );

  // Process transactions in reverse (from newest to oldest) to back-calculate balance evolution
  for (const t of allMovesSinceDayStart) {
    const isFromCashless = (t.from_type === "cash_register" && cashlessRegisterIds.has(t.from_id ?? "")) ||
                           (t.from_type === "safe" && t.payment_method === "cashless");
    const isToCashless = (t.to_type === "cash_register" && cashlessRegisterIds.has(t.to_id ?? "")) ||
                         (t.to_type === "safe" && t.payment_method === "cashless");

    const isFromCash = (t.from_type === "safe" || t.from_type === "cash_register") && !isFromCashless;
    const isToCash = (t.to_type === "safe" || t.to_type === "cash_register") && !isToCashless;

    const isInternal = (t.from_type === "cash_register" || t.from_type === "safe") && 
                       (t.to_type === "cash_register" || t.to_type === "safe");

    let dCash = 0;
    let dCashless = 0;

    if (!isInternal) {
      if (t.from_type === "customer" || t.from_type === "external") {
        if (isToCashless) dCashless += t.amount;
        else if (isToCash) dCash += t.amount;
      } else if (t.to_type === "external" || t.to_type === "supplier" || t.to_type === "customer") {
        if (isFromCashless) dCashless -= t.amount;
        else if (isFromCash) dCash -= t.amount;
      }
    } else {
      // Внутрішні перекази між різними типами коштів (готівка ⟷ безготівка)
      if (isFromCash && isToCashless) {
        dCash -= t.amount;
        dCashless += t.amount;
      } else if (isFromCashless && isToCash) {
        dCashless -= t.amount;
        dCash += t.amount;
      }
    }

    const cashAfter = currentCash;
    const cashBefore = currentCash - dCash;
    const cashlessAfter = currentCashless;
    const cashlessBefore = currentCashless - dCashless;

    const snap = { cashBefore, cashAfter, cashlessBefore, cashlessAfter };
    txGlobalSnapshots.set(t.id, snap);
    if (t.reference_id) {
      refGlobalSnapshots.set(t.reference_id, snap);
    }

    currentCash = cashBefore;
    currentCashless = cashlessBefore;
  }

  const operations: DayOperationRow[] = [
    ...daySales.map((s) => {
      const m = saleMeta.get(s.id);
      const methods = [...new Set((m?.payment_splits ?? []).map((p) => p.method))];
      const items = saleItemsMap.get(s.id) || [];
      const snap = refGlobalSnapshots.get(s.id) || { cashBefore: currentCash, cashAfter: currentCash, cashlessBefore: currentCashless, cashlessAfter: currentCashless };
      return {
        id: s.id,
        at: s.created_at,
        amount: s.total_amount,
        kind: "sale" as const,
        title: formatSaleTitle(m?.notes ?? null, items),
        customer: m?.customers?.name ?? "Роздрібний клієнт",
        payment: methods.length > 0 ? methods.join(" + ") : "—",
        items,
        cashBefore: snap.cashBefore,
        cashAfter: snap.cashAfter,
        cashlessBefore: snap.cashlessBefore,
        cashlessAfter: snap.cashlessAfter,
      };
    }),
    ...dayRepairs
      .filter((r) => r.price > 0)
      .map((r) => {
        const m = repairMeta.get(r.id);
        const repairItemName = m?.device_name ? `${m.device_name}${m.issue ? ` (${m.issue})` : ""}` : "Ремонт";
        const snap = refGlobalSnapshots.get(r.id) || { cashBefore: currentCash, cashAfter: currentCash, cashlessBefore: currentCashless, cashlessAfter: currentCashless };
        return {
          id: r.id,
          at: r.settled_at,
          amount: r.price,
          kind: "repair" as const,
          title: m?.device_name ?? "Ремонт",
          customer: m?.customers?.name ?? "Роздрібний клієнт",
          payment: m?.payment_status === "paid" ? "оплачено" : "борг",
          items: [{ name: repairItemName, quantity: 1, price: r.price }],
          cashBefore: snap.cashBefore,
          cashAfter: snap.cashAfter,
          cashlessBefore: snap.cashlessBefore,
          cashlessAfter: snap.cashlessAfter,
        };
      }),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const catNames = new Map((catRes.data ?? []).map((c) => [c.id, c.name]));
  const safeNames = new Map((safesRes.data ?? []).map((s) => [s.id, s.name]));
  const registerNames = new Map(loaded.cashRegisters.map((c) => [c.id, c.name]));

  const expenses: DayExpenseRow[] = [];
  const otherExpenses: DayExpenseRow[] = [];
  for (const e of expensesRes.data ?? []) {
    const snap = refGlobalSnapshots.get(e.id) || { cashBefore: currentCash, cashAfter: currentCash, cashlessBefore: currentCashless, cashlessAfter: currentCashless };
    const row: DayExpenseRow = {
      id: e.id,
      at: e.created_at,
      amount: e.amount,
      title: e.description || "Витрата",
      category: (e.category_id && catNames.get(e.category_id)) || "Без категорії",
      safe: (e.paid_from_register_id && registerNames.get(e.paid_from_register_id)) ||
        (e.paid_from_safe_id && safeNames.get(e.paid_from_safe_id)) || "—",
      cashBefore: snap.cashBefore,
      cashAfter: snap.cashAfter,
      cashlessBefore: snap.cashlessBefore,
      cashlessAfter: snap.cashlessAfter,
    };
    const isCapital = !!(settings.capital_category_id && e.category_id === settings.capital_category_id);
    const isNetProfitWithdrawal = !!(netProfitSafeId && e.paid_from_safe_id === netProfitSafeId);
    (isCapital || isNetProfitWithdrawal ? otherExpenses : expenses).push(row);
  }

  const sideName = (type: string, id: string | null) => {
    if (type === "cash_register") return (id && registerNames.get(id)) || "Каса";
    if (type === "safe") return (id && safeNames.get(id)) || "Сейф";
    if (type === "customer") return "Клієнт";
    if (type === "supplier") return "Постачальник";
    return "Зовні";
  };

  const authorIds = [
    ...new Set(allMoves.map((t) => t.created_by).filter((v): v is string => !!v)),
  ];
  const authorNames = new Map<string, string>();
  if (authorIds.length > 0) {
    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", authorIds);
    if (error) throw new Error(error.message);
    for (const p of profiles ?? []) authorNames.set(p.id, p.full_name ?? "");
  }

  const getMoveItems = (t: typeof allMoves[number]): DayItemRow[] | undefined => {
    if (t.reference_type === "sale" && t.reference_id) {
      return saleItemsMap.get(t.reference_id);
    }
    if (t.reference_type === "repair_payment" && t.reference_id) {
      const rep = repairMeta.get(t.reference_id);
      if (rep) {
        return [{
          name: `${rep.device_name}${rep.issue ? ` (${rep.issue})` : ""}`,
          quantity: 1,
          price: t.amount,
        }];
      }
    }
    if (t.description && (t.reference_type === "inventory" || t.reference_type === "accessory")) {
      const cleanedDesc = t.description.replace(/^Закупівля\s+(техніки|аксесуарів|деталей):\s*/i, "");
      return [{
        name: cleanedDesc || "Товар",
        quantity: 1,
        price: t.amount,
      }];
    }
    return undefined;
  };

  const distributionRows = allMoves.filter((t) => t.reference_type === "distribution");
  const moves: DayMoveRow[] = allMoves
    .filter((t) => t.reference_type !== "distribution")
    .map((t) => {
      const snap = txGlobalSnapshots.get(t.id) || { cashBefore: currentCash, cashAfter: currentCash, cashlessBefore: currentCashless, cashlessAfter: currentCashless };
      return {
        id: t.id,
        at: t.created_at,
        amount: t.amount,
        from: sideName(t.from_type, t.from_id),
        to: sideName(t.to_type, t.to_id),
        fromType: t.from_type,
        toType: t.to_type,
        kind: MOVE_LABELS[t.reference_type ?? ""] ?? t.reference_type ?? "Рух",
        description: t.description ?? "",
        by: (t.created_by && authorNames.get(t.created_by)) || "",
        href:
          t.reference_id && ["sale", "repair_payment", "inventory"].includes(t.reference_type ?? "")
            ? `/admin/sales?q=${t.reference_id}`
            : null,
        items: getMoveItems(t),
        cashBefore: snap.cashBefore,
        cashAfter: snap.cashAfter,
        cashlessBefore: snap.cashlessBefore,
        cashlessAfter: snap.cashlessAfter,
      };
    });

  return {
    day,
    profit,
    split,
    operations,
    expenses,
    otherExpenses,
    moves,
    distributions: {
      count: distributionRows.length,
      total: distributionRows.reduce((s, t) => s + t.amount, 0),
    },
    hourly: hourlyBuckets(ops),
    neighbours: dayNeighbours(day, epochDay, todayKey),
    previousDay: prevPoint ? { day: prevPoint.day, profit: prevPoint.profit } : null,
  };
}
