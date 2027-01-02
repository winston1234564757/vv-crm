import { requireReportData } from "./finance-movements";
import { createClient } from "./supabase/server";
import { supabaseCast } from "./utils/supabase";
import { getSettings } from "./data-settings";
import { computeMarginPct, computeSaleProfit, previousPeriodWindow } from "./sales-kpi";
import {
  DEFAULT_SALES_SCOPE as SCOPE_DEFAULT,
  type SalesDir,
  type SalesScope,
  type SalesSort,
} from "./sales-list-params";

export interface SaleWithDetails {
  id: string;
  customer_id: string | null;
  total_amount: number;
  /**
   * ВІДСОТОК, не гривні: `total_amount = subtotal − round(subtotal × discount/100)`.
   * Годиться показати («Знижка 10%»), але рахувати гроші з нього не можна —
   * знижка в гривнях це `сума позицій + доставка − total_amount`, і лише вона вірна для
   * обох шляхів продажу (POS кладе позиції до знижки, швидкий продаж — після).
   */
  discount: number;
  notes: string | null;
  created_by: string;
  created_at: string;
  sale_type: string | null;
  shop_local_fee?: number | null;
  shop_care_paid?: import("./care-request").RequestedCare[] | null;
  shop_care_issued_on?: string | null;
  delivery_needed: boolean | null;
  delivery_address: string | null;
  delivery_tracking: string | null;
  warranty_start: string | null;
  warranty_end: string | null;
  status: string;
  return_reason: string | null;
  monobank_payment_id: string | null;
  partner_id: string | null;
  promo_code_used: string | null;
  is_warranty?: boolean | null;
  customer_name: string;
  customer_phone: string;
  seller_name: string;
  cost_total: number;
  profit: number;
  items: Array<{
    id: string;
    sale_id: string;
    item_type: "device" | "accessory" | "part" | "service";
    item_id: string;
    quantity: number;
    unit_price: number;
    total_price: number;
    unit_cost: number;
    name: string;
  }>;
  payments: Array<{
    id: string;
    amount: number;
    method: "cash" | "card" | "transfer";
    cash_register_id: string;
    register_name: string;
    cashless_channel: "terminal" | "transfer" | null;
    fee_amount: number;
    is_prepaid?: boolean;
  }>;
}

interface DbSaleItem {
  id: string;
  sale_id: string;
  item_type: "device" | "accessory" | "part" | "service";
  item_id: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  unit_cost?: number | null;
}

interface DbPaymentSplit {
  id: string;
  amount: number;
  method: "cash" | "card" | "transfer";
  cash_register_id: string;
  cashless_channel?: string | null;
  fee_amount?: number | null;
  is_prepaid?: boolean | null;
  cash_registers?: { name: string } | null;
}

interface DbSaleRow {
  id: string;
  customer_id: string | null;
  total_amount: number;
  discount: number;
  notes: string | null;
  created_by: string;
  created_at: string;
  sale_type: string | null;
  shop_local_fee?: number | null;
  shop_care_paid?: import("./care-request").RequestedCare[] | null;
  shop_care_issued_on?: string | null;
  delivery_needed: boolean | null;
  delivery_address: string | null;
  delivery_tracking: string | null;
  warranty_start: string | null;
  warranty_end: string | null;
  status: string;
  return_reason: string | null;
  monobank_payment_id: string | null;
  partner_id: string | null;
  promo_code_used: string | null;
  customers: { name: string; phone: string } | null;
  profiles: { full_name: string | null; role: string | null } | null;
  sale_items: DbSaleItem[] | null;
  payment_splits: DbPaymentSplit[] | null;
}

export async function getSales(limit?: number, ids?: string[]): Promise<SaleWithDetails[]> {
  const supabase = await createClient();

  // Called with an explicit (possibly empty) id list — nothing to fetch.
  if (ids && ids.length === 0) return [];

  // 1. Fetch sales, customers, and seller profile
  let query = supabase
    .from("sales")
    .select(`
      *,
      customers(name, phone),
      profiles:created_by(full_name, role),
      sale_items(*),
      payment_splits(*, cash_registers(name))
    `)
    .order("created_at", { ascending: false });

  if (ids) {
    query = query.in("id", ids);
  }

  if (limit) {
    query = query.limit(limit);
  }

  const { data: salesData, error: salesError } = await query;

  if (salesError) throw salesError;
  if (!salesData) return [];

  const typedSalesData = supabaseCast<DbSaleRow[]>(salesData);

  // 2. Gather all catalog item IDs to fetch names in bulk
  const deviceIds: string[] = [];
  const accessoryIds: string[] = [];
  const partIds: string[] = [];
  const serviceIds: string[] = [];

  typedSalesData.forEach((sale) => {
    (sale.sale_items || []).forEach((item) => {
      if (item.item_type === "device") {
        deviceIds.push(item.item_id);
      } else if (item.item_type === "accessory") {
        accessoryIds.push(item.item_id);
      } else if (item.item_type === "part") {
        partIds.push(item.item_id);
      } else if (item.item_type === "service") {
        serviceIds.push(item.item_id);
      }
    });
  });

  // Fetch names in parallel
  const [devicesRes, accessoriesRes, partsRes, servicesRes] = await Promise.all([
    deviceIds.length > 0
      ? supabase.from("devices").select("id, brand, model").in("id", deviceIds)
      : Promise.resolve({ data: [] }),
    accessoryIds.length > 0
      ? supabase.from("accessories").select("id, name").in("id", accessoryIds)
      : Promise.resolve({ data: [] }),
    partIds.length > 0
      ? supabase.from("parts").select("id, name").in("id", partIds)
      : Promise.resolve({ data: [] }),
    serviceIds.length > 0
      ? supabase.from("services").select("id, name").in("id", serviceIds)
      : Promise.resolve({ data: [] })
  ]);

  const deviceMap = new Map<string, string>(
    ((devicesRes.data as Array<{ id: string; brand: string | null; model: string | null }>) || []).map((d) => [
      d.id,
      `${d.brand || ""} ${d.model || ""}`.trim() || "Пристрій"
    ])
  );

  const accessoryMap = new Map<string, string>(
    ((accessoriesRes.data as Array<{ id: string; name: string | null }>) || []).map((a) => [a.id, a.name || "Аксесуар"])
  );

  const partMap = new Map<string, string>(
    ((partsRes.data as Array<{ id: string; name: string | null }>) || []).map((p) => [p.id, p.name || "Запчастина"])
  );

  const serviceMap = new Map<string, string>(
    ((servicesRes.data as Array<{ id: string; name: string | null }>) || []).map((s) => [s.id, s.name || "Послуга"])
  );

  // 3. Map the polymorphic names to items and construct full data structure
  return typedSalesData.map((sale) => {
    const items = (sale.sale_items || []).map((item) => {
      let name = "Невідомий товар";
      if (item.item_type === "device") name = deviceMap.get(item.item_id) || "Пристрій (видалено)";
      else if (item.item_type === "accessory") name = accessoryMap.get(item.item_id) || "Аксесуар (видалено)";
      else if (item.item_type === "part") name = partMap.get(item.item_id) || "Запчастина (видалено)";
      else if (item.item_type === "service") name = serviceMap.get(item.item_id) || "Послуга (видалено)";

      return {
        ...item,
        unit_cost: Number(item.unit_cost ?? 0),
        name,
      };
    });

    const { costTotal: cost_total, profit } = computeSaleProfit(sale.total_amount, items);

    const payments = (sale.payment_splits || []).map((p) => ({
      id: p.id,
      amount: p.amount,
      method: p.method,
      cash_register_id: p.cash_register_id,
      register_name: p.cash_registers?.name || "Каса",
      cashless_channel:
        p.cashless_channel === "terminal" || p.cashless_channel === "transfer"
          ? (p.cashless_channel as "terminal" | "transfer")
          : null,
      fee_amount: Number(p.fee_amount ?? 0),
      is_prepaid: p.is_prepaid === true,
    }));

    return {
      id: sale.id,
      customer_id: sale.customer_id,
      total_amount: sale.total_amount,
      discount: sale.discount,
      notes: sale.notes,
      created_by: sale.created_by,
      created_at: sale.created_at,
      sale_type: sale.sale_type,
      shop_local_fee: sale.shop_local_fee ?? null,
      shop_care_paid: sale.shop_care_paid ?? null,
      shop_care_issued_on: sale.shop_care_issued_on ?? null,
      delivery_needed: sale.delivery_needed,
      status: sale.status || "completed",
      delivery_address: sale.delivery_address,
      delivery_tracking: sale.delivery_tracking,
      warranty_start: sale.warranty_start,
      warranty_end: sale.warranty_end,
      return_reason: sale.return_reason,
      monobank_payment_id: sale.monobank_payment_id,
      partner_id: sale.partner_id,
      promo_code_used: sale.promo_code_used,
      customer_name: sale.customers?.name ?? "Роздрібний покупець",
      customer_phone: sale.customers?.phone ?? "",
      seller_name: sale.profiles?.full_name ?? "Система",
      cost_total,
      profit,
      items,
      payments,
    };
  });
}

// ---------------------------------------------------------------------------
// Server-side pagination & analytics
//
// Search, filtering and paging happen in Postgres (search_transactions), which
// returns one page of (kind, id) plus the total match count across BOTH sales
// and repairs. The rows themselves are then loaded per kind, so all the
// item-name / payment / seller resolution above stays in one place.
// ---------------------------------------------------------------------------

/* Розбір параметрів списку — у `sales-list-params`: його читає і клієнтська
   таблиця, а цей модуль тягне серверний Supabase. Ре-експорт, щоб виклики
   сторінки не роздвоювались на два імпорти. */
export {
  DEFAULT_SALES_SCOPE,
  parseSalesSort,
  parseSalesDir,
  parseSalesScope,
} from "./sales-list-params";
export type { SalesSort, SalesDir, SalesScope } from "./sales-list-params";

export interface SalesPageParams {
  page?: number;
  pageSize?: number;
  query?: string;
  category?: string;
  payment?: string;
  sort?: SalesSort;
  dir?: SalesDir;
  scope?: SalesScope;
  from?: Date | null;
  to?: Date | null;
}

/**
 * Ремонт у списку продажів.
 *
 * Навмисно вужчий за `RepairWithPayments`: сторінка продажів показує гроші й
 * те, за що вони взяті, а не робочий процес ремонту. Керувати ремонтом далі —
 * на сторінці Ремонтів.
 */
export interface SoldRepair {
  id: string;
  completed_at: string;
  customer_name: string;
  device_name: string;
  issue: string | null;
  price: number;
  cost_total: number;
  profit: number;
  payment_status: string | null;
  warranty_months: number | null;
  is_warranty: boolean | null;
}

/** Рядок спільної хронології: або товарний продаж, або зароблений ремонт. */
export type SalesRow =
  | { kind: "sale"; sale: SaleWithDetails }
  | { kind: "repair"; repair: SoldRepair };

interface TransactionHit {
  kind: "sale" | "repair";
  row_id: string;
  occurred_at: string;
  /** Сума операції: `total_amount` продажу або `price` ремонту. */
  amount: number;
  total_count: number;
}

export async function getSalesPage(params: SalesPageParams = {}): Promise<{
  rows: SalesRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}> {
  const supabase = await createClient();
  const pageSize = Math.min(Math.max(params.pageSize ?? 25, 1), 100);
  const requestedPage = Math.max(params.page ?? 1, 1);
  const sort = params.sort ?? "date";
  const dir = params.dir ?? "desc";
  const scope = params.scope ?? SCOPE_DEFAULT;

  /* Епоха читається тут, а не приходить параметром: сторінці не потрібно знати
     дату, їй достатньо сказати «від відкриття». `finance_epoch` може бути не
     заданий — тоді межі просто немає, і поведінка та сама, що в `all`. */
  const epoch = scope === "since_open" ? (await getSettings()).finance_epoch : null;
  const fromIso = params.from ? params.from.toISOString() : null;
  const effectiveFrom =
    epoch && (!fromIso || epoch > fromIso) ? epoch : fromIso;
  const hasUpperBound =
    !!params.to && params.to.getTime() < Date.now() - 60_000;

  // Порядок і межа — у Postgres, і це принципово: пагінація серверна, тож
  // сортування в React упорядкувало б лише поточну сторінку, а не всі операції.
  // Якщо задана верхня межа в минулому (напр. Минулий місяць або Вчора),
  // вибираємо вікно від effectiveFrom і відсікаємо за params.to до пагінації.
  // @ts-expect-error - search_transactions is missing from database.ts types
  const { data, error } = await supabase.rpc("search_transactions", {
    p_query: params.query?.trim() || undefined,
    p_category: params.category && params.category !== "all" ? params.category : undefined,
    p_payment: params.payment && params.payment !== "all" ? params.payment : undefined,
    p_limit: hasUpperBound ? 1000 : pageSize,
    p_offset: hasUpperBound ? 0 : (requestedPage - 1) * pageSize,
    p_from: effectiveFrom ?? undefined,
    p_sort: sort,
    p_dir: dir,
  });
  if (error) throw new Error(error.message);
  const rawHits = supabaseCast<TransactionHit[]>(data ?? []);
  const toMs = params.to ? params.to.getTime() : null;
  const filteredHits =
    hasUpperBound && toMs !== null
      ? rawHits.filter((h) => new Date(h.occurred_at).getTime() <= toMs)
      : rawHits;

  const total = hasUpperBound
    ? filteredHits.length
    : rawHits.length > 0
      ? Number(rawHits[0].total_count)
      : 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const hits = hasUpperBound
    ? filteredHits.slice((requestedPage - 1) * pageSize, requestedPage * pageSize)
    : filteredHits;

  // Page drifted past the end (e.g. rows deleted) — fall back to the last page.
  if (hits.length === 0 && total > 0 && requestedPage > pageCount) {
    return getSalesPage({ ...params, page: pageCount, pageSize });
  }

  const saleIds = hits.filter((h) => h.kind === "sale").map((h) => h.row_id);
  const repairIds = hits.filter((h) => h.kind === "repair").map((h) => h.row_id);

  const [sales, repairs] = await Promise.all([
    saleIds.length > 0 ? getSales(undefined, saleIds) : Promise.resolve([]),
    getSoldRepairs(repairIds),
  ]);

  /* Порядок задає Postgres — це єдине місце, де обидва джерела впорядковані
     спільним ключем (датою або сумою). Перебираємо hits, а не склеюємо два
     масиви: `getSales` віддає свої рядки за власним `created_at desc`, тож
     склейка зламала б і хронологію на межі сторінки, і сортування за сумою. */
  const byId = new Map<string, SalesRow>();
  for (const s of sales) byId.set(s.id, { kind: "sale", sale: s });
  for (const r of repairs) byId.set(r.id, { kind: "repair", repair: r });
  const rows = hits.map((h) => byId.get(h.row_id)).filter((r): r is SalesRow => !!r);

  return { rows, total, page: Math.min(requestedPage, pageCount), pageSize, pageCount };
}

async function getSoldRepairs(ids: string[]): Promise<SoldRepair[]> {
  if (ids.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("repairs")
    .select("id, completed_at, device_name, issue, price, cost, external_sc_cost, payment_status, warranty_months, is_warranty, customers(name)")
    .in("id", ids);
  if (error) throw error;

  return (data ?? []).map((r) => {
    const cost_total = Number(r.cost ?? 0) + Number(r.external_sc_cost ?? 0);
    const price = r.price ?? 0;
    return {
      id: r.id,
      // Відбір у search_transactions гарантує completed_at; порожній рядок тут —
      // лише щоб не тягнути null у тип, який його не потребує.
      completed_at: r.completed_at ?? "",
      customer_name: (r.customers as { name: string } | null)?.name ?? "Роздрібний клієнт",
      device_name: r.device_name,
      issue: r.issue,
      price,
      cost_total,
      profit: price - cost_total,
      payment_status: r.payment_status,
      warranty_months: r.warranty_months,
      is_warranty: r.is_warranty,
    };
  });
}

export type SalesBucket = "hour" | "day" | "month";

export interface SalesAnalyticsResult {
  revenue: number;
  count: number;
  warrantyCount: number;
  avgCheck: number;
  /**
   * Сума `byCategory` — знаменник для відсотків у розбивці, не окреме число
   * для екрана. Дорівнює `revenue`: RPC розподіляє знижку чека по позиціях,
   * тож категорії сходяться з оборотом. Плитки з цим числом більше немає —
   * вона була сумою позицій ДО знижок і читалась як розбіжність із оборотом.
   */
  itemsTotal: number;
  byCategory: Array<{ key: string; value: number }>;
  byPayment: Array<{ key: string; value: number }>;
  bySeller: Array<{ key: string; value: number }>;
  trend: Array<{ bucket: string; value: number }>;
  /**
   * Фактичний початок вікна після підняття до епохи, або `null` якщо запитане
   * вікно й так починалось після відкриття. UI підписує ним період, щоб
   * «30 днів», які насправді рахують дев'ять, не виглядали як тридцять.
   */
  flooredFrom: string | null;
}

/**
 * Зведення для шапки сторінки Продажів.
 *
 * Нижня межа піднімається до `finance_epoch` — так само, як це вже робив
 * список операцій під цими плитками. Без цього два числа на одному екрані
 * рахували різне: у списку було 33 операції від відкриття, а в плитці 36,
 * бо в «30 днів» потрапляли ще й дотестові продажі «з рук» на 6 350 ₴.
 */
export async function getSalesAnalytics(
  from: Date | null,
  to: Date | null,
  bucket: SalesBucket = "day",
): Promise<SalesAnalyticsResult> {
  const empty: SalesAnalyticsResult = {
    revenue: 0, count: 0, warrantyCount: 0, avgCheck: 0, itemsTotal: 0,
    byCategory: [], byPayment: [], bySeller: [], trend: [], flooredFrom: null,
  };

  const epochIso = (await getSettings()).finance_epoch;
  const epoch = epochIso ? new Date(epochIso) : null;
  const epochValid = epoch && !Number.isNaN(epoch.getTime()) ? epoch : null;

  /* «Увесь час» (`from === null`) теж починається з відкриття: без межі туди
     затікає та сама дотестова торгівля. */
  const start = epochValid && (!from || epochValid > from) ? epochValid : from;
  const flooredFrom = epochValid && (!from || epochValid > from) ? epochValid.toISOString() : null;

  // Вікно цілком до відкриття — наприклад «Минулий місяць» у перший місяць
  // роботи. Нулі чесніші за дотестові числа, і базу смикати нема за чим.
  if (start && to && start >= to) return { ...empty, flooredFrom };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sales_analytics", {
    p_from: start?.toISOString(),
    p_to: to?.toISOString(),
    p_bucket: bucket,
  });
  if (error) throw new Error(error.message);

  // sales_analytics returns jsonb, so its shape is opaque to the generated types.
  return { ...empty, ...((data as Partial<SalesAnalyticsResult> | null) ?? {}), flooredFrom };
}

export interface SalesExtendedAnalytics extends SalesAnalyticsResult {
  cogs: number;
  grossProfit: number;
  marginPct: number;
  totalDiscounts: number;
  terminalFees: number;
  salesRevenue: number;
  repairsRevenue: number;
  salesCount: number;
  repairsCount: number;
  categoryProfits: Record<string, number>;
  sellerProfits: Record<string, number>;
  profitTrend: Array<{ bucket: string; profit: number }>;
  prev: {
    revenue: number;
    count: number;
    avgCheck: number;
    grossProfit: number;
  } | null;
}

function bucketKeyForDate(iso: string, bucket: SalesBucket): string {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const h = String(d.getHours()).padStart(2, "0");
  if (bucket === "hour") return `${y}-${m}-${day} ${h}`;
  if (bucket === "month") return `${y}-${m}`;
  return `${y}-${m}-${day}`;
}

async function computeWindowMetrics(
  start: Date | null,
  end: Date | null,
  bucket: SalesBucket,
) {
  const supabase = await createClient();

  let salesQ = supabase
    .from("sales")
    .select(
      "id, total_amount, created_at, profiles:created_by(full_name), sale_items(item_type, quantity, unit_price, unit_cost)",
    )
    .eq("status", "completed");
  if (start) salesQ = salesQ.gte("created_at", start.toISOString());
  if (end) salesQ = salesQ.lte("created_at", end.toISOString());

  let repairsQ = supabase
    .from("repairs")
    .select("id, price, cost, external_sc_cost, completed_at, profiles:assigned_to(full_name)")
    .eq("status", "handed_over")
    .is("inventory_device_id", null)
    .not("completed_at", "is", null);
  if (start) repairsQ = repairsQ.gte("completed_at", start.toISOString());
  if (end) repairsQ = repairsQ.lte("completed_at", end.toISOString());

  let txFeesQ = supabase
    .from("transactions")
    .select("fee_amount")
    .gt("fee_amount", 0);
  if (start) txFeesQ = txFeesQ.gte("created_at", start.toISOString());
  if (end) txFeesQ = txFeesQ.lte("created_at", end.toISOString());

  const [salesRes, repairsRes, feesRes] = await Promise.all([salesQ, repairsQ, txFeesQ]);

  requireReportData(salesRes, repairsRes, feesRes);
  let cogs = 0;
  let totalDiscounts = 0;
  let salesRevenue = 0;
  let repairsRevenue = 0;
  let salesCount = 0;
  let repairsCount = 0;

  const categoryProfits: Record<string, number> = {};
  const sellerProfits: Record<string, number> = {};
  const profitByBucket = new Map<string, number>();

  for (const s of (salesRes.data ?? []) as Array<{
    total_amount: number;
    created_at: string;
    profiles: { full_name: string | null } | null;
    sale_items: Array<{
      item_type: string;
      quantity: number;
      unit_price: number;
      unit_cost: number | null;
    }> | null;
  }>) {
    salesCount += 1;
    salesRevenue += s.total_amount;
    const items = s.sale_items ?? [];
    const {
      itemsGross,
      discountAmount,
      costTotal: saleCost,
      profit: saleProfit,
    } = computeSaleProfit(s.total_amount, items);
    totalDiscounts += discountAmount;
    cogs += saleCost;
    const sellerKey = s.profiles?.full_name || "Система";
    sellerProfits[sellerKey] = (sellerProfits[sellerKey] ?? 0) + saleProfit;

    const bKey = bucketKeyForDate(s.created_at, bucket);
    profitByBucket.set(bKey, (profitByBucket.get(bKey) ?? 0) + saleProfit);

    const discountRatio = itemsGross > 0 ? s.total_amount / itemsGross : 1;
    for (const it of items) {
      const rev = Math.round(it.unit_price * it.quantity * discountRatio);
      const cost = Number(it.unit_cost ?? 0) * it.quantity;
      categoryProfits[it.item_type] = (categoryProfits[it.item_type] ?? 0) + (rev - cost);
    }
  }

  for (const r of (repairsRes.data ?? []) as Array<{
    price: number | null;
    cost: number | null;
    external_sc_cost: number | null;
    completed_at: string | null;
    profiles: { full_name: string | null } | null;
  }>) {
    const price = r.price ?? 0;
    // Warranty costs reduce profit without increasing paid check count.
    if (price > 0) repairsCount += 1;
    repairsRevenue += price;
    const partsCost = Number(r.cost ?? 0) + Number(r.external_sc_cost ?? 0);
    cogs += partsCost;
    const repProfit = price - partsCost;
    categoryProfits.repair = (categoryProfits.repair ?? 0) + repProfit;
    const sellerKey = r.profiles?.full_name || "Невідомо";
    sellerProfits[sellerKey] = (sellerProfits[sellerKey] ?? 0) + repProfit;
    if (r.completed_at) {
      const bKey = bucketKeyForDate(r.completed_at, bucket);
      profitByBucket.set(bKey, (profitByBucket.get(bKey) ?? 0) + repProfit);
    }
  }

  const terminalFees = (feesRes.data ?? []).reduce((sum, t) => sum + Number(t.fee_amount ?? 0), 0);

  return {
    cogs,
    totalDiscounts,
    terminalFees,
    salesRevenue,
    repairsRevenue,
    salesCount,
    repairsCount,
    categoryProfits,
    sellerProfits,
    profitByBucket,
  };
}

export async function getSalesExtendedAnalytics(
  from: Date | null,
  to: Date | null,
  bucket: SalesBucket = "day",
): Promise<SalesExtendedAnalytics> {
  const base = await getSalesAnalytics(from, to, bucket);
  const epochDate = base.flooredFrom ? new Date(base.flooredFrom) : null;
  const start = epochDate && (!from || epochDate > from) ? epochDate : from;

  if (start && to && start >= to) {
    return {
      ...base,
      cogs: 0,
      grossProfit: 0,
      marginPct: 0,
      totalDiscounts: 0,
      terminalFees: 0,
      salesRevenue: 0,
      repairsRevenue: 0,
      salesCount: 0,
      repairsCount: 0,
      categoryProfits: {},
      sellerProfits: {},
      profitTrend: [],
      prev: null,
    };
  }

  const prevWin = previousPeriodWindow(start, to);

  const [curr, prevBase, prevWinMetrics] = await Promise.all([
    computeWindowMetrics(start, to, bucket),
    prevWin ? getSalesAnalytics(prevWin.prevFrom, prevWin.prevTo, bucket) : Promise.resolve(null),
    prevWin ? computeWindowMetrics(prevWin.prevFrom, prevWin.prevTo, bucket) : Promise.resolve(null),
  ]);

  const grossProfit = base.revenue - curr.cogs;
  const marginPct = computeMarginPct(grossProfit, base.revenue);

  const profitTrend = Array.from(curr.profitByBucket.entries()).map(([b, profit]) => ({
    bucket: b,
    profit,
  }));

  const prev =
    prevBase && prevWinMetrics
      ? {
          revenue: prevBase.revenue,
          count: prevBase.count,
          avgCheck: prevBase.avgCheck,
          grossProfit: prevBase.revenue - prevWinMetrics.cogs,
        }
      : null;

  return {
    ...base,
    cogs: curr.cogs,
    grossProfit,
    marginPct,
    totalDiscounts: curr.totalDiscounts,
    terminalFees: curr.terminalFees,
    salesRevenue: curr.salesRevenue,
    repairsRevenue: curr.repairsRevenue,
    salesCount: curr.salesCount,
    repairsCount: curr.repairsCount,
    categoryProfits: curr.categoryProfits,
    sellerProfits: curr.sellerProfits,
    profitTrend,
    prev,
  };
}

// ---------------------------------------------------------------------------
// Drilldown analytics — детальний зріз для закупки та аналізу асортименту
// ---------------------------------------------------------------------------

export interface DeviceSaleItem {
  id: string;
  name: string;
  brand: string;
  model: string;
  storage: string | null;
  price: number;
  quantity: number;
  date?: string;
}

export interface DevicePriceBucket {
  bucket: string;
  count: number;
  revenue: number;
  /** Нижня межа діапазону для сортування */
  sortKey: number;
  /** Конкретні продані телефони в цьому ціновому сегменті */
  items: DeviceSaleItem[];
}

export interface AccessorySaleRow {
  id: string;
  name: string;
  type: string;
  compatible_model: string | null;
  qty: number;
  revenue: number;
}

export interface DeviceModelRow {
  brand: string;
  model: string;
  storage: string | null;
  count: number;
  revenue: number;
  avg_price: number;
}

export interface RepairModelRow {
  device_name: string;
  count: number;
}

export interface CityModelSummary {
  model: string;
  brand: string;
  soldDevicesCount: number;
  soldDevicesRevenue: number;
  repairsCount: number;
  screenProtectorsCount: number;
  casesCount: number;
  totalCount: number;
}

export interface SalesDrilldownResult {
  /** Розподіл проданих телефонів по ціновим сегментам */
  devicesByPriceBucket: DevicePriceBucket[];
  /** Всі продані аксесуари з кількостями */
  accessoriesByQty: AccessorySaleRow[];
  /** Топ моделей телефонів — всі що продавались */
  deviceModelsSold: DeviceModelRow[];
  /** Тільки чохли (type='case') — для аналізу закупки */
  casesSold: AccessorySaleRow[];
  /** Захисні стікла (type='screen_protector') */
  screenProtectorsSold: AccessorySaleRow[];
  /** Телефони, які зараз у ремонті (не видані) */
  repairsByModel: RepairModelRow[];
  /** Зведений парк моделей у місті: продажі + ремонти + скло + чохли */
  cityModels: CityModelSummary[];
}

const PRICE_BUCKETS: Array<{ label: string; min: number; max: number | null }> = [
  { label: "До 5 000 ₴",        min: 0,     max: 5000 },
  { label: "5 000 – 10 000 ₴",  min: 5000,  max: 10000 },
  { label: "10 000 – 20 000 ₴", min: 10000, max: 20000 },
  { label: "Від 20 000 ₴",      min: 20000, max: null },
];

/**
 * Нормалізація назви моделі телефону до канонічного вигляду для зведення
 * даних з ремонтів, продажів техніки, чохлів та захисного скла.
 */
export function normalizeDeviceModel(rawName: string | null | undefined): { brand: string; model: string } | null {
  if (!rawName) return null;
  let str = rawName.trim();
  if (!str) return null;

  // Видаляємо суфікси пам'яті
  str = str.replace(/\b\d+\s*(?:GB|ГБ|TB|ТБ)\b/gi, "").trim();
  // Видаляємо дужки та тех.пакети
  str = str.replace(/\([^)]*\)/g, "").trim();
  // Видаляємо кольори
  str = str.replace(/\b(Black|White|Blue|Gold|Silver|Space Gray|Midnight|Purple|Green|Red|Yellow|Pink|Graphite|Titanium)\b/gi, "").trim();

  // 1. iPhone
  const ipMatch = str.match(/iPhone\s+(?:SE(?:\s+\d+)?|\d+\s*(?:Pro\s+Max|Pro|Plus|mini)?|\d+|X[SR]?|11|12|13|14|15|16|17)/i);
  if (ipMatch) {
    return { brand: "Apple", model: ipMatch[0].replace(/\s+/g, " ").trim() };
  }
  if (/^iPhone/i.test(str)) {
    return { brand: "Apple", model: str.replace(/\s+/g, " ") };
  }

  // 2. Samsung
  const samMatch = str.match(/(?:Samsung\s+)?(?:Galaxy\s+)?([SAMZ]\d+(?:\s*(?:Ultra|FE|Plus|\+|Lite|5G|4G|s|Core))?)/i);
  if (samMatch && samMatch[1]) {
    return { brand: "Samsung", model: `Samsung ${samMatch[1].trim().replace(/\s+/g, " ")}` };
  }

  // 3. Redmi / Xiaomi / POCO
  const redmiNoteMatch = str.match(/Redmi\s+Note\s+\d+\s*(?:Pro\s*\+?|Pro|Max|Ultra|Lite|S|5G|4G)?/i);
  if (redmiNoteMatch) {
    return { brand: "Xiaomi", model: redmiNoteMatch[0].trim().replace(/\s+/g, " ") };
  }
  const redmiMatch = str.match(/Redmi\s+\d+\s*(?:A|C|Pro|S|5G|4G)?/i);
  if (redmiMatch) {
    return { brand: "Xiaomi", model: redmiMatch[0].trim().replace(/\s+/g, " ") };
  }
  const pocoMatch = str.match(/POCO\s+[XMFC]\d+\s*(?:Pro|GT|NFC)?/i);
  if (pocoMatch) {
    return { brand: "Xiaomi", model: pocoMatch[0].trim().replace(/\s+/g, " ") };
  }
  const miMatch = str.match(/(?:Xiaomi|Mi)\s+\d+\s*(?:T\s+)?(?:Pro|Ultra|Lite)?/i);
  if (miMatch) {
    return { brand: "Xiaomi", model: miMatch[0].trim().replace(/\s+/g, " ") };
  }

  // 4. Realme
  const realmeMatch = str.match(/Realme\s+(?:C\d+|GT\s*\d*T?|\d+\s*(?:Pro|Plus|\+)?)/i);
  if (realmeMatch) {
    return { brand: "Realme", model: realmeMatch[0].trim().replace(/\s+/g, " ") };
  }

  // 5. Google Pixel
  const pixelMatch = str.match(/Pixel\s+\d+\s*(?:a|Pro|XL)?/i);
  if (pixelMatch) {
    return { brand: "Google", model: pixelMatch[0].trim().replace(/\s+/g, " ") };
  }

  // 6. Бренд за замовчуванням
  let brand = "Інші";
  if (/apple|iphone|ipad/i.test(str)) brand = "Apple";
  else if (/samsung|galaxy/i.test(str)) brand = "Samsung";
  else if (/xiaomi|redmi|poco/i.test(str)) brand = "Xiaomi";
  else if (/huawei|honor/i.test(str)) brand = "Huawei";
  else if (/motorola|moto/i.test(str)) brand = "Motorola";
  else if (/realme/i.test(str)) brand = "Realme";
  else if (/nokia/i.test(str)) brand = "Nokia";
  else if (/zte/i.test(str)) brand = "ZTE";
  else if (/oppo/i.test(str)) brand = "Oppo";
  else if (/vivo/i.test(str)) brand = "Vivo";

  const cleanModel = str
    .replace(/^(?:Чохол|Захисне скло|Скло|Чохол-книжка|Броньоване скло|Плівка)\s+(?:для\s+)?/i, "")
    .replace(/\s+/g, " ")
    .trim();

  return { brand, model: cleanModel || str };
}

/**
 * Детальний зріз продажів для аналізу асортименту та підготовки до закупки.
 *
 * Всі запити — чисті SELECT без нових міграцій (крім compatible_model
 * у accessories, яку вже додано окремою міграцією).
 *
 * Нижня межа притискається до finance_epoch — як і в усій системі,
 * щоб дотестові дані не забруднювали аналітику.
 */
export async function getSalesDrilldown(
  from: Date | null,
  to: Date | null,
): Promise<SalesDrilldownResult> {
  const empty: SalesDrilldownResult = {
    devicesByPriceBucket: [],
    accessoriesByQty: [],
    deviceModelsSold: [],
    casesSold: [],
    screenProtectorsSold: [],
    repairsByModel: [],
    cityModels: [],
  };

  const supabase = await createClient();

  /* Притискаємо нижню межу до фінансової епохи — та сама логіка, що в
     getSalesAnalytics. Без неї «30 днів» може включати дотестові продажі. */
  const epochIso = (await getSettings()).finance_epoch;
  const epoch = epochIso ? new Date(epochIso) : null;
  const epochValid = epoch && !Number.isNaN(epoch.getTime()) ? epoch : null;
  const start = epochValid && (!from || epochValid > from) ? epochValid : from;

  if (start && to && start >= to) return empty;

  const fromIso = start?.toISOString();
  const toIso = to?.toISOString();

  // Паралельні запити — жоден не залежить від іншого
  const [saleItemsRes, repairsRes] = await Promise.all([
    // Всі sale_items де статус чека completed + дати
    supabase
      .from("sale_items")
      .select(
        `id, item_type, item_id, quantity, total_price, unit_price,
         sales!inner(id, created_at, status)`
      )
      .eq("sales.status", "completed")
      .order("total_price", { ascending: false }),

    // Всі ремонти сервісу для загального аналізу парку телефонів міста
    supabase
      .from("repairs")
      .select("id, device_name, created_at, status, price, cost")
      .order("created_at", { ascending: false }),
  ]);

  if (saleItemsRes.error) throw saleItemsRes.error;

  const rawItems = (saleItemsRes.data ?? []) as Array<{
    id: string;
    item_type: string;
    item_id: string;
    quantity: number;
    total_price: number;
    unit_price: number;
    sales: { id: string; created_at: string; status: string } | { id: string; created_at: string; status: string }[] | null;
  }>;

  // Фільтруємо товарні операції за датою періоду
  const filtered = rawItems.filter((item) => {
    const saleRaw = item.sales;
    const sale = Array.isArray(saleRaw) ? saleRaw[0] : saleRaw;
    if (!sale?.created_at) return false;
    const at = new Date(sale.created_at);
    if (fromIso && at < new Date(fromIso)) return false;
    if (toIso && at > new Date(toIso)) return false;
    return true;
  });

  // Фільтруємо ремонти за датою періоду
  const allRepairs = (repairsRes.data ?? []) as Array<{
    id: string;
    device_name: string;
    created_at: string;
    status: string;
    price: number;
    cost: number;
  }>;

  const filteredRepairs = allRepairs.filter((r) => {
    if (!r.created_at) return false;
    const at = new Date(r.created_at);
    if (fromIso && at < new Date(fromIso)) return false;
    if (toIso && at > new Date(toIso)) return false;
    return true;
  });

  // Розбиваємо по типах
  const deviceItemIds = [...new Set(
    filtered.filter((i) => i.item_type === "device").map((i) => i.item_id),
  )];
  const accessoryItemIds = [...new Set(
    filtered.filter((i) => i.item_type === "accessory").map((i) => i.item_id),
  )];

  const [devicesRes, accessoriesRes] = await Promise.all([
    deviceItemIds.length > 0
      ? supabase
          .from("devices")
          .select("id, brand, model, storage, price")
          .in("id", deviceItemIds)
      : Promise.resolve({ data: [], error: null }),
    accessoryItemIds.length > 0
      ? supabase
          .from("accessories")
          .select("id, name, type, compatible_model")
          .in("id", accessoryItemIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const deviceMap = new Map<string, { brand: string; model: string; storage: string | null; price: number }>(
    ((devicesRes.data ?? []) as Array<{ id: string; brand: string | null; model: string | null; storage: string | null; price: number }>)
      .map((d) => [d.id, { brand: d.brand ?? "", model: d.model ?? "", storage: d.storage, price: d.price }]),
  );

  const accessoryMap = new Map<string, { name: string; type: string; compatible_model: string | null }>(
    ((accessoriesRes.data ?? []) as Array<{ id: string; name: string; type: string; compatible_model: string | null }>)
      .map((a) => [a.id, { name: a.name, type: a.type, compatible_model: a.compatible_model }]),
  );

  // ── 1. Телефони по ціновим сегментам ─────────────────────────────────────
  const bucketMap = new Map<string, { count: number; revenue: number; sortKey: number; items: DeviceSaleItem[] }>();
  for (const b of PRICE_BUCKETS) {
    bucketMap.set(b.label, { count: 0, revenue: 0, sortKey: b.min, items: [] });
  }

  for (const item of filtered.filter((i) => i.item_type === "device")) {
    const device = deviceMap.get(item.item_id);
    if (!device) continue;
    const price = item.unit_price || (item.quantity > 0 ? Math.round(item.total_price / item.quantity) : device.price);
    const bucket = PRICE_BUCKETS.find(
      (b) => price >= b.min && (b.max === null || price < b.max),
    );
    if (!bucket) continue;
    const cur = bucketMap.get(bucket.label)!;
    const sale = Array.isArray(item.sales) ? item.sales[0] : item.sales;
    cur.count += item.quantity;
    cur.revenue += item.total_price;
    cur.items.push({
      id: item.id,
      name: [device.brand, device.model, device.storage].filter(Boolean).join(" ") || "Телефон",
      brand: device.brand,
      model: device.model,
      storage: device.storage,
      price,
      quantity: item.quantity,
      date: sale?.created_at,
    });
  }

  const devicesByPriceBucket: DevicePriceBucket[] = PRICE_BUCKETS.map((b) => {
    const entry = bucketMap.get(b.label) ?? { count: 0, revenue: 0, sortKey: b.min, items: [] };
    const sortedItems = [...entry.items].sort((a, b) => b.price - a.price);
    return {
      bucket: b.label,
      sortKey: b.min,
      count: entry.count,
      revenue: entry.revenue,
      items: sortedItems,
    };
  });

  // ── 2. Аксесуари по кількостях ────────────────────────────────────────────
  const accSaleMap = new Map<string, AccessorySaleRow>();

  for (const item of filtered.filter((i) => i.item_type === "accessory")) {
    const acc = accessoryMap.get(item.item_id);
    if (!acc) continue;
    const existing = accSaleMap.get(item.item_id);
    if (existing) {
      existing.qty += item.quantity;
      existing.revenue += item.total_price;
    } else {
      accSaleMap.set(item.item_id, {
        id: item.item_id,
        name: acc.name,
        type: acc.type,
        compatible_model: acc.compatible_model,
        qty: item.quantity,
        revenue: item.total_price,
      });
    }
  }

  const accessoriesByQty = [...accSaleMap.values()].sort((a, b) => b.qty - a.qty);
  const casesSold = accessoriesByQty.filter((a) => a.type === "case");
  const screenProtectorsSold = accessoriesByQty.filter((a) => a.type === "screen_protector");

  // ── 3. Моделі телефонів ───────────────────────────────────────────────────
  const modelSaleMap = new Map<string, DeviceModelRow>();

  for (const item of filtered.filter((i) => i.item_type === "device")) {
    const device = deviceMap.get(item.item_id);
    if (!device) continue;
    const key = `${device.brand}__${device.model}__${device.storage ?? ""}`;
    const existing = modelSaleMap.get(key);
    if (existing) {
      existing.count += item.quantity;
      existing.revenue += item.total_price;
      existing.avg_price = Math.round(existing.revenue / existing.count);
    } else {
      modelSaleMap.set(key, {
        brand: device.brand,
        model: device.model,
        storage: device.storage,
        count: item.quantity,
        revenue: item.total_price,
        avg_price: item.unit_price,
      });
    }
  }

  const deviceModelsSold = [...modelSaleMap.values()].sort((a, b) => b.count - a.count);

  // ── 4. Поточні активні ремонти (не видані) ────────────────────────────────
  const repairModelMap = new Map<string, number>();
  for (const r of allRepairs.filter((r) => !["handed_over", "cancelled"].includes(r.status))) {
    const name = (r.device_name ?? "").trim() || "Невідомий пристрій";
    repairModelMap.set(name, (repairModelMap.get(name) ?? 0) + 1);
  }

  const repairsByModel: RepairModelRow[] = [...repairModelMap.entries()]
    .map(([device_name, count]) => ({ device_name, count }))
    .sort((a, b) => b.count - a.count);

  // ── 5. Зведений парк моделей у місті ─────────────────────────────────────
  const citySummaryMap = new Map<string, CityModelSummary>();

  function getOrCreateCityModel(rawName: string): CityModelSummary | null {
    const norm = normalizeDeviceModel(rawName);
    if (!norm || !norm.model) return null;
    const key = norm.model.toLowerCase();
    let entry = citySummaryMap.get(key);
    if (!entry) {
      entry = {
        model: norm.model,
        brand: norm.brand,
        soldDevicesCount: 0,
        soldDevicesRevenue: 0,
        repairsCount: 0,
        screenProtectorsCount: 0,
        casesCount: 0,
        totalCount: 0,
      };
      citySummaryMap.set(key, entry);
    }
    return entry;
  }

  // А) Продажі телефонів
  for (const item of filtered.filter((i) => i.item_type === "device")) {
    const device = deviceMap.get(item.item_id);
    if (!device) continue;
    const fullName = `${device.brand} ${device.model}`;
    const entry = getOrCreateCityModel(fullName);
    if (entry) {
      entry.soldDevicesCount += item.quantity;
      entry.soldDevicesRevenue += item.total_price;
      entry.totalCount += item.quantity;
    }
  }

  // Б) Ремонти
  for (const r of filteredRepairs) {
    if (!r.device_name) continue;
    const entry = getOrCreateCityModel(r.device_name);
    if (entry) {
      entry.repairsCount += 1;
      entry.totalCount += 1;
    }
  }

  // В) Захисні стікла
  for (const item of filtered.filter((i) => i.item_type === "accessory")) {
    const acc = accessoryMap.get(item.item_id);
    if (!acc || acc.type !== "screen_protector") continue;
    const targetModel = acc.compatible_model || acc.name;
    const entry = getOrCreateCityModel(targetModel);
    if (entry) {
      entry.screenProtectorsCount += item.quantity;
      entry.totalCount += item.quantity;
    }
  }

  // Г) Чохли
  for (const item of filtered.filter((i) => i.item_type === "accessory")) {
    const acc = accessoryMap.get(item.item_id);
    if (!acc || acc.type !== "case") continue;
    const targetModel = acc.compatible_model || acc.name;
    const entry = getOrCreateCityModel(targetModel);
    if (entry) {
      entry.casesCount += item.quantity;
      entry.totalCount += item.quantity;
    }
  }

  const cityModels = [...citySummaryMap.values()].sort((a, b) => b.totalCount - a.totalCount);

  return {
    devicesByPriceBucket,
    accessoriesByQty,
    deviceModelsSold,
    casesSold,
    screenProtectorsSold,
    repairsByModel,
    cityModels,
  };
}
