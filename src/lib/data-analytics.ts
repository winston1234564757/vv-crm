import { createClient } from "./supabase/server";
import { repairSettledAt } from "./repair-flow";
import { getSettings } from "./data-settings";
import { getAllRegistersRaw, getAllSafesRaw, getAllTransactions } from "./request-cache";
import { filterActiveAccounts, splitByKind } from "@/lib/utils/finance";
import { loadDataset } from "./profit-dataset";
import { getMoneyPicture } from "./data-bridge";
import type { CashBridge } from "./bridge";
import { supabaseCast } from "./utils/supabase";
import { getClientOrders } from "./data-orders";
import {
  buildAnalyticsInsights,
  type AnalyticsInsight,
} from "./analytics-insights";
import {
  allocateSaleRevenue,
  dailySeries,
  deltaPct,
  floorAtEpoch,
  hourlyProfitSeries,
  itemCost,
  margin,
  previousRange,
  resolveRange,
  sliceExpenses,
  sliceProfit,
  type DayPoint,
  type HourlyPoint,
  type ProfitResult,
  type ProfitSaleItem,
  type RangePreset,
} from "./profit";
import type {
  HeatmapRow,
  ModelAnalyticsItem,
  StockoutItem,
} from "@/components/dashboard/widget-types";

export type AnalyticsTabKey = "overview" | "unit" | "repairs" | "inventory" | "clients";

export interface AnalyticsComparison {
  revenue: number;
  profit: number;
  expenses: number;
  netProfit: number;
  margin: number;
  netMargin: number;
  revenueDeltaPct: number | null;
  netProfitDeltaPct: number | null;
}

export interface AgingBucket {
  key: "0_14" | "15_30" | "31_60" | "60_plus";
  label: string;
  count: number;
  value: number;
}

export interface StaleDeviceItem {
  id: string;
  brand: string;
  model: string;
  imei: string | null;
  daysInStock: number;
  capital: number;
  price: number;
}

export interface InventoryCapitalSummary {
  devicesInStockValue: number;
  devicesInStockCount: number;
  devicesInServiceValue: number;
  devicesInServiceCount: number;
  transitDevicesValue: number;
  transitDevicesCount: number;
  partsValue: number;
  partsUnits: number;
  transitPartsValue: number;
  transitPartsUnits: number;
  accessoriesValue: number;
  accessoriesUnits: number;
  totalCapital: number;
  deferredPartsDebt: number;
  deferredPartsCount: number;
  writeOffsValue: number;
  writeOffsCount: number;
  agingBuckets: AgingBucket[];
  staleDevices: StaleDeviceItem[];
}

export interface TreasurySummary {
  totalCashOnHand: number;
  totalCashless: number;
  totalTreasury: number;
  reinvestFund: number;
  profitFund: number;
  safeHalfDriftCount: number;
  launchPaidTotal: number;
  launchPlannedTotal: number;
  cumulativeNetProfit: number;
  launchPaybackPct: number;
}

export interface RefundsSummary {
  count: number;
  amount: number;
  ratePct: number;
  topReasons: { reason: string; count: number; amount: number }[];
}

export interface OperationsHealthSummary {
  activeRepairsCount: number;
  overdueRepairsCount: number;
  stalledRepairsCount: number;
  unpaidRepairsCount: number;
  unpaidRepairsDebt: number;
  activeOrdersCount: number;
  activeOrdersValue: number;
  activeOrdersDeposits: number;
  readyOrdersCount: number;
}

export interface OpexCategoryRow {
  id: string;
  name: string;
  amount: number;
  pct: number;
}

export interface PaymentMixRow {
  method: string;
  label: string;
  amount: number;
  pct: number;
}

export interface DiscountSummary {
  nominalTotal: number;
  actualTotal: number;
  discountTotal: number;
  avgDiscountPct: number;
  discountedSalesCount: number;
  salesCount: number;
  avgUpt: number;
  promoDiscountTotal: number;
  loyaltyDiscountTotal: number;
  manualDiscountTotal: number;
}

export interface SaleAnomalyItem {
  saleId: string;
  createdAt: string;
  totalAmount: number;
  profit: number;
  marginPct: number;
  discountPct: number;
  reason: string;
}

export interface DeviceSourceRoiRow {
  source: string;
  label: string;
  count: number;
  revenue: number;
  cost: number;
  profit: number;
  marginPct: number;
  avgDaysToSell: number;
  roiPct: number;
}

export interface ModelCapitalRoiRow {
  modelName: string;
  count: number;
  revenue: number;
  cost: number;
  profit: number;
  roiPct: number;
  avgDaysToSell: number;
}

export interface ActiveRefurbItem {
  id: string;
  brand: string;
  model: string;
  costPrice: number;
  repairCost: number;
  totalCapital: number;
  daysInService: number;
}

export interface MasterPerformanceRow {
  id: string;
  name: string;
  count: number;
  revenue: number;
  cost: number;
  profit: number;
  marginPct: number;
  avgCheck: number;
  avgDays: number;
  warrantyCount: number;
}

export interface RepairsAnalyticsSummary {
  intakeCount: number;
  completedCount: number;
  cancelledCount: number;
  warrantyCount: number;
  warrantyRatePct: number;
  avgCycleDays: number | null;
  slaOnTimePct: number | null;
  slaMeasuredCount: number;
  overdueActiveCount: number;
  externalScCount: number;
  externalScCost: number;
  totalRevenue: number;
  totalProfit: number;
  avgCheck: number;
  masters: MasterPerformanceRow[];
}

export interface SupplierPurchaseRow {
  id: string;
  name: string;
  count: number;
  totalAmount: number;
  unpaidAmount: number;
}

export interface InventoryDeepSummary {
  retailPotentialValue: number;
  potentialMargin: number;
  fullAgingDevices: StaleDeviceItem[];
  purchasesCount: number;
  purchasesTotal: number;
  purchasesUnpaid: number;
  avgDeliveryDelayDays: number | null;
  topSuppliers: SupplierPurchaseRow[];
}

export interface CustomerSourceRow {
  source: string;
  label: string;
  count: number;
  totalSpent: number;
  avgSpent: number;
  repeatCount: number;
}

export interface CustomerSegmentRow {
  key: string;
  label: string;
  count: number;
  sharePct: number;
  totalSpent: number;
}

export interface PartnerLeaderboardRow {
  id: string;
  name: string;
  promoCode: string;
  salesRevenue: number;
  repairsRevenue: number;
  totalRevenue: number;
  dealsCount: number;
  balance: number;
  rewardPercent: number;
}

export interface ClientsB2BSummary {
  totalBaseCount: number;
  avgLtv: number;
  sources: CustomerSourceRow[];
  segments: CustomerSegmentRow[];
  partnersLeaderboard: PartnerLeaderboardRow[];
}

export interface AnalyticsData {
  preset: RangePreset;
  tab: AnalyticsTabKey;
  periodStart: string;
  periodEnd: string;
  isEmptyWindow: boolean;

  pnl: {
    profit: ProfitResult;
    expenses: number;
    netProfit: number;
    netMargin: number;
    comparison: AnalyticsComparison | null;
    series: DayPoint[];
    hourlySeries: HourlyPoint[];
  };

  insights: AnalyticsInsight[];
  opexByCategory: OpexCategoryRow[];
  paymentMix: PaymentMixRow[];
  discountSummary: DiscountSummary;
  refundsSummary: RefundsSummary;
  anomalies: SaleAnomalyItem[];
  bridge: CashBridge | null;
  treasury: TreasurySummary | null;
  operationsHealth: OperationsHealthSummary | null;

  inventory: InventoryCapitalSummary;

  salesVelocity: {
    device: number;
    accessory: number;
    part: number;
    service: number;
  };
  peakHours: number[];
  crossSellConversionRate: number;
  crossSellRevenue: number;
  crossSellDealsCount: number;
  crossSellCoreDealsCount: number;
  partnerVolumeShare: number;
  partnerRevenueTotal: number;
  partnerSalesTotal: number;
  partnerRepairsTotal: number;
  refurbishmentCapital: number;
  refurbishmentInServiceCount: number;
  refurbishmentMargin: number;
  refurbishmentSoldCount: number;
  deviceSources: DeviceSourceRoiRow[];
  modelCapitalRoi: ModelCapitalRoiRow[];
  activeRefurbList: ActiveRefurbItem[];

  repairsAnalytics: RepairsAnalyticsSummary | null;
  inventoryDeep: InventoryDeepSummary | null;
  clientsB2B: ClientsB2BSummary | null;

  customerReturnRate: number;
  newCustomers: number;
  repeatCustomers: number;
  totalIdentifiedCustomers: number;

  modelAnalytics: ModelAnalyticsItem[];
  stockoutForecast: StockoutItem[];
  revenueHeatmap: HeatmapRow[];
}

interface SaleItemRow {
  item_id: string | null;
  item_type: string;
  total_price: number;
  unit_cost: number;
  quantity: number | null;
  sales: {
    id: string;
    created_at: string;
    total_amount: number;
    partner_id: string | null;
    customer_id: string | null;
  } | null;
}

interface RepairWindowRow {
  id: string;
  price: number;
  cost: number;
  external_sc_cost: number;
  is_external_sc: boolean;
  is_warranty: boolean | null;
  assigned_to: string | null;
  partner_id: string | null;
  customer_id: string | null;
  status: string;
  created_at: string;
  completed_at: string | null;
  estimated_completion: string | null;
}

interface RefurbDeviceRow {
  id: string;
  brand: string | null;
  model: string | null;
  status: string;
  price: number;
  cost_price: number;
  repair_cost: number | null;
  source: string | null;
  created_at: string;
}

interface InventoryDeviceRow {
  id: string;
  brand: string | null;
  model: string | null;
  imei: string | null;
  status: string;
  cost_price: number;
  repair_cost: number | null;
  price: number;
  created_at: string;
}

interface StockValueRow {
  cost_price: number;
  stock: number;
  status: string;
}

interface PartsCapitalRow {
  cost_price: number;
  stock: number;
  status: string;
  payment_status: string | null;
  debt_amount: number | null;
}

interface SalesWindowExtraRow {
  id: string;
  status: string;
  total_amount: number;
  promo_code_used: string | null;
  return_reason: string | null;
  customer_id: string | null;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Готівка",
  card: "Картка / Термінал",
  transfer: "Переказ",
};

const SOURCE_LABELS: Record<string, string> = {
  trade_in: "Trade-in",
  buyout: "Викуп",
  supplier: "Постачальник",
  olx: "OLX",
  marketplace: "Маркетплейс",
  customer_return: "Повернення",
  unknown: "Не вказано",
};

const CUSTOMER_SOURCE_LABELS: Record<string, string> = {
  instagram: "Instagram",
  telegram: "Telegram",
  google: "Google / Карти",
  olx: "OLX",
  referral: "Рекомендація",
  walk_in: "З вулиці",
  partner: "Партнер",
  unknown: "Не вказано",
};

export async function getAnalyticsData(
  preset: RangePreset = "30d",
  tab: AnalyticsTabKey = "overview",
): Promise<AnalyticsData> {
  const supabase = await createClient();
  const now = new Date();
  const [settings, safes] = await Promise.all([getSettings(), getAllSafesRaw()]);

  const epoch = settings.finance_epoch;
  const capitalCategoryId = settings.capital_category_id;
  const netProfitSafeId = safes.find((s) => s.type === "net_profit")?.id ?? null;

  const rawMain = resolveRange(preset, now);
  const mainWin = floorAtEpoch(rawMain.start, rawMain.end, epoch);

  const rawPrev = previousRange(preset, now);
  const prevWin = preset === "all" ? null : floorAtEpoch(rawPrev.start, rawPrev.end, epoch);

  // Для графіка на «Сьогодні» корисно мати 14-денний тренд як у HeroToday.
  const trendFallbackStart = new Date(mainWin.start);
  trendFallbackStart.setDate(trendFallbackStart.getDate() - 13);
  const trendFloored = floorAtEpoch(trendFallbackStart, mainWin.end, epoch);

  let datasetStart =
    prevWin && !prevWin.empty && prevWin.start < mainWin.start
      ? prevWin.start
      : mainWin.start;
  if (preset === "today" && !trendFloored.empty && trendFloored.start < datasetStart) {
    datasetStart = trendFloored.start;
  }

  const startIso = mainWin.start.toISOString();
  const endIso = mainWin.end.toISOString();
  const windowDays = Math.max(
    7,
    Math.min(90, Math.ceil((mainWin.end.getTime() - mainWin.start.getTime()) / MS_PER_DAY)),
  );

  const isOverview = tab === "overview";
  const isUnit = tab === "unit";
  const isRepairs = tab === "repairs";
  const isInventory = tab === "inventory";
  const isClients = tab === "clients";

  const [
    loaded,
    expenseCatsRes,
    newCustomersRes,
    saleItemsRes,
    salesWindowRes,
    repairsWindowRes,
    activeOverdueRepairsRes,
    activeRefurbRes,
    completedRefurbRes,
    inventoryDevicesRes,
    partsStockRes,
    accessoriesStockRes,
    modelDemandRes,
    stockoutRes,
    heatmapRes,
    moneyPicture,
    profilesRes,
    purchasesRes,
    suppliersRes,
    allCustomersRes,
    partnersRes,
    registersRaw,
    allTransactions,
    salesExtraRes,
    writeOffsRes,
    activeRepairsSnapRes,
    unpaidRepairsRes,
    clientOrdersRes,
    launchExpensesRes,
    allTimeDatasetRes,
  ] = await Promise.all([
    loadDataset(supabase, datasetStart, mainWin.end),
    isOverview
      ? supabase.from("expense_categories").select("id, name")
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    (isOverview || isClients) && !mainWin.empty
      ? supabase
          .from("customers")
          .select("id")
          .gte("created_at", startIso)
          .lt("created_at", endIso)
      : Promise.resolve({ data: [] as { id: string }[] }),
    !mainWin.empty
      ? supabase
          .from("sale_items")
          .select(
            "item_id, item_type, total_price, unit_cost, quantity, sales!inner(id, created_at, total_amount, partner_id, customer_id)",
          )
          .eq("sales.status", "completed")
          .gte("sales.created_at", startIso)
          .lt("sales.created_at", endIso)
      : Promise.resolve({ data: [] as SaleItemRow[] }),
    !mainWin.empty
      ? supabase
          .from("sales")
          .select("total_amount, partner_id, customer_id, created_at")
          .eq("status", "completed")
          .gte("created_at", startIso)
          .lt("created_at", endIso)
      : Promise.resolve({
          data: [] as {
            total_amount: number;
            partner_id: string | null;
            customer_id: string | null;
            created_at: string;
          }[],
        }),
    !mainWin.empty && (isOverview || isUnit || isRepairs || isClients)
      ? supabase
          .from("repairs")
          .select(
            "id, price, cost, external_sc_cost, is_external_sc, is_warranty, assigned_to, partner_id, customer_id, status, created_at, completed_at, estimated_completion",
          )
          .is("inventory_device_id", null)
          .gte("created_at", startIso)
          .lt("created_at", endIso)
      : Promise.resolve({ data: [] as RepairWindowRow[] }),
    isOverview || isRepairs
      ? supabase
          .from("repairs")
          .select("id, estimated_completion")
          .is("inventory_device_id", null)
          .in("status", ["received", "diagnostics", "in_progress", "awaiting_parts", "ready"])
          .not("estimated_completion", "is", null)
          .lt("estimated_completion", now.toISOString())
      : Promise.resolve({ data: [] as { id: string; estimated_completion: string | null }[] }),
    isUnit || isOverview || isInventory
      ? supabase
          .from("devices")
          .select("id, brand, model, status, price, cost_price, repair_cost, source, created_at")
          .eq("status", "service")
      : Promise.resolve({ data: [] as RefurbDeviceRow[] }),
    isUnit && !mainWin.empty
      ? supabase
          .from("devices")
          .select("id, brand, model, status, price, cost_price, repair_cost, source, created_at")
          .in("status", ["in_stock", "sold"])
          .gt("repair_cost", 0)
          .gte("updated_at", startIso)
          .lt("updated_at", endIso)
      : Promise.resolve({ data: [] as RefurbDeviceRow[] }),
    isOverview || isInventory
      ? supabase
          .from("devices")
          .select("id, brand, model, imei, status, cost_price, repair_cost, price, created_at")
          .in("status", ["in_stock", "service", "transit"])
      : Promise.resolve({ data: [] as InventoryDeviceRow[] }),
    isOverview || isInventory
      ? supabase.from("parts").select("cost_price, stock, status, payment_status, debt_amount")
      : Promise.resolve({ data: [] as PartsCapitalRow[] }),
    isOverview || isInventory
      ? supabase.from("accessories").select("cost_price, stock, status").gt("stock", 0)
      : Promise.resolve({ data: [] as StockValueRow[] }),
    isOverview || isRepairs
      ? supabase.rpc("get_model_demand_analytics", { days_back: windowDays })
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    isOverview || isInventory
      ? supabase.rpc("get_inventory_stockout_forecast")
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    isUnit
      ? supabase.rpc("get_revenue_heatmap", { days_back: windowDays })
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    isOverview ? getMoneyPicture() : Promise.resolve(null),
    isRepairs
      ? supabase.from("profiles").select("id, full_name")
      : Promise.resolve({ data: [] as { id: string; full_name: string | null }[] }),
    isInventory && !mainWin.empty
      ? supabase
          .from("purchases")
          .select("id, supplier_id, total_amount, paid_at, expected_delivery, received_at, status")
          .gte("created_at", startIso)
          .lt("created_at", endIso)
      : Promise.resolve({
          data: [] as {
            id: string;
            supplier_id: string | null;
            total_amount: number;
            paid_at: string | null;
            expected_delivery: string | null;
            received_at: string | null;
            status: string;
          }[],
        }),
    isInventory
      ? supabase.from("suppliers").select("id, name")
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    isClients
      ? supabase.from("customers").select("id, source, total_spent, total_visits, last_visit, vip_status")
      : Promise.resolve({
          data: [] as {
            id: string;
            source: string | null;
            total_spent: number;
            total_visits: number;
            last_visit: string | null;
            vip_status: string | null;
          }[],
        }),
    isClients
      ? supabase.from("partners").select("id, name, promo_code, balance, reward_percent, status")
      : Promise.resolve({
          data: [] as {
            id: string;
            name: string;
            promo_code: string;
            balance: number;
            reward_percent: number;
            status: string;
          }[],
        }),
    isOverview ? getAllRegistersRaw() : Promise.resolve([]),
    isOverview ? getAllTransactions() : Promise.resolve([]),
    isOverview && !mainWin.empty
      ? supabase
          .from("sales")
          .select("id, status, total_amount, promo_code_used, return_reason, customer_id")
          .in("status", ["completed", "refunded"])
          .gte("created_at", startIso)
          .lt("created_at", endIso)
      : Promise.resolve({ data: [] as SalesWindowExtraRow[] }),
    isOverview && !mainWin.empty
      ? supabase
          .from("inventory_movements")
          .select("quantity_change, unit_cost, reason")
          .in("reason", ["write_off", "adjustment"])
          .lt("quantity_change", 0)
          .gte("created_at", startIso)
          .lt("created_at", endIso)
      : Promise.resolve({
          data: [] as { quantity_change: number; unit_cost: number | null; reason: string }[],
        }),
    isOverview
      ? supabase
          .from("repairs")
          .select("id, status, created_at")
          .is("inventory_device_id", null)
          .in("status", ["received", "diagnostics", "in_progress", "awaiting_parts", "ready"])
      : Promise.resolve({ data: [] as { id: string; status: string; created_at: string }[] }),
    isOverview
      ? supabase
          .from("repairs")
          .select("id, price, payment_status")
          .is("inventory_device_id", null)
          .eq("status", "handed_over")
          .in("payment_status", ["unpaid", "partial"])
      : Promise.resolve({ data: [] as { id: string; price: number; payment_status: string | null }[] }),
    isOverview ? getClientOrders() : Promise.resolve([]),
    isOverview
      ? supabase.from("store_launch_expenses").select("amount, status")
      : Promise.resolve({ data: [] as { amount: number; status: string }[] }),
    isOverview && preset !== "all"
      ? loadDataset(
          supabase,
          epoch ? new Date(epoch) : new Date("2020-01-01T00:00:00Z"),
          now,
        )
      : Promise.resolve(null),
  ]);

  // 1. P&L на єдиному рушії profit.ts
  const ds = loaded.dataset;
  const mainProfit = mainWin.empty
    ? sliceProfit(ds, mainWin.end, mainWin.end)
    : sliceProfit(ds, mainWin.start, mainWin.end);
  const mainExpenses = mainWin.empty
    ? 0
    : sliceExpenses(ds, mainWin.start, mainWin.end, capitalCategoryId, netProfitSafeId);
  const netProfit = mainProfit.profit - mainExpenses;
  const netMargin = margin(mainProfit.revenue, netProfit);

  let comparison: AnalyticsComparison | null = null;
  if (prevWin && !prevWin.empty && !mainWin.empty) {
    const prevProfit = sliceProfit(ds, prevWin.start, prevWin.end);
    const prevExpenses = sliceExpenses(
      ds,
      prevWin.start,
      prevWin.end,
      capitalCategoryId,
      netProfitSafeId,
    );
    const prevDays =
      preset === "today"
        ? Math.max(1, Math.round((prevWin.end.getTime() - prevWin.start.getTime()) / MS_PER_DAY))
        : 1;
    const baseRevenue = Math.round(prevProfit.revenue / prevDays);
    const baseProfit = Math.round(prevProfit.profit / prevDays);
    const baseExpenses = Math.round(prevExpenses / prevDays);
    const baseNet = baseProfit - baseExpenses;
    if (baseRevenue > 0 || baseNet !== 0) {
      comparison = {
        revenue: baseRevenue,
        profit: baseProfit,
        expenses: baseExpenses,
        netProfit: baseNet,
        margin: prevProfit.margin,
        netMargin: margin(baseRevenue, baseNet),
        revenueDeltaPct: deltaPct(mainProfit.revenue, baseRevenue),
        netProfitDeltaPct: deltaPct(netProfit, baseNet),
      };
    }
  }

  const seriesStart = preset === "today" && !trendFloored.empty ? trendFloored.start : mainWin.start;
  const series = mainWin.empty
    ? []
    : dailySeries(ds, seriesStart, mainWin.end, { capitalCategoryId, netProfitSafeId });

  const hourlySeries =
    preset === "today" && !mainWin.empty
      ? hourlyProfitSeries(ds.sales, ds.repairs, ds.devices, mainWin.start, mainWin.end)
      : [];

  // 2. OPEX по категоріях
  const catNames = new Map<string, string>(
    (expenseCatsRes.data ?? []).map((c) => [c.id, c.name]),
  );
  const opexTotals = new Map<string, number>();
  if (!mainWin.empty) {
    const startMs = mainWin.start.getTime();
    const endMs = mainWin.end.getTime();
    for (const e of ds.expenses) {
      const t = new Date(e.created_at).getTime();
      if (t < startMs || t >= endMs) continue;
      if (capitalCategoryId && e.category_id === capitalCategoryId) continue;
      if (netProfitSafeId && e.paid_from_safe_id === netProfitSafeId) continue;
      const cid = e.category_id ?? "other";
      opexTotals.set(cid, (opexTotals.get(cid) ?? 0) + e.amount);
    }
  }
  const opexByCategory: OpexCategoryRow[] = Array.from(opexTotals.entries())
    .map(([id, amount]) => ({
      id,
      name: catNames.get(id) ?? "Інші витрати",
      amount,
      pct: mainExpenses > 0 ? Math.round((amount / mainExpenses) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // 3. Мікс оплат, витік знижок, атрибуція знижок, повернення, UPT і анти-аномалії
  const salesExtraRows = (salesExtraRes.data ?? []) as SalesWindowExtraRow[];
  const salesExtraMap = new Map(salesExtraRows.map((row) => [row.id, row]));

  const refundedRows = salesExtraRows.filter((r) => r.status === "refunded");
  const refundReasonsMap = new Map<string, { count: number; amount: number }>();
  let refundAmount = 0;
  for (const r of refundedRows) {
    refundAmount += r.total_amount;
    const reason = (r.return_reason ?? "").trim() || "Не вказано";
    const bucket = refundReasonsMap.get(reason) ?? { count: 0, amount: 0 };
    bucket.count += 1;
    bucket.amount += r.total_amount;
    refundReasonsMap.set(reason, bucket);
  }
  const totalCompletedAndRefunded = salesExtraRows.length;
  const refundsSummary: RefundsSummary = {
    count: refundedRows.length,
    amount: refundAmount,
    ratePct:
      totalCompletedAndRefunded > 0
        ? Math.round((refundedRows.length / totalCompletedAndRefunded) * 100)
        : 0,
    topReasons: Array.from(refundReasonsMap.entries())
      .map(([reason, b]) => ({ reason, count: b.count, amount: b.amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 3),
  };

  const paymentTotals = new Map<string, number>();
  let nominalTotal = 0;
  let actualTotal = 0;
  let discountedSalesCount = 0;
  let windowSalesCount = 0;
  let totalItemsUnits = 0;
  let promoDiscountTotal = 0;
  let loyaltyDiscountTotal = 0;
  let manualDiscountTotal = 0;
  const anomalies: SaleAnomalyItem[] = [];

  if (!mainWin.empty) {
    const startMs = mainWin.start.getTime();
    const endMs = mainWin.end.getTime();

    for (const s of ds.sales) {
      const t = new Date(s.created_at).getTime();
      if (t < startMs || t >= endMs) continue;
      windowSalesCount++;

      const splits = loaded.paymentSplitsBySale.get(s.id) ?? [];
      for (const sp of splits) {
        paymentTotals.set(sp.method, (paymentTotals.get(sp.method) ?? 0) + sp.amount);
      }

      const itemsNominal = s.items.reduce((acc, it) => acc + it.total_price, 0);
      totalItemsUnits += s.items.reduce((acc, it) => acc + (it.quantity || 1), 0);
      nominalTotal += itemsNominal;
      actualTotal += s.total_amount;
      const saleDiscount = Math.max(0, itemsNominal - s.total_amount);
      const saleDiscountPct = itemsNominal > 0 ? Math.round((saleDiscount / itemsNominal) * 100) : 0;
      if (saleDiscount > 0) {
        discountedSalesCount++;
        const extra = salesExtraMap.get(s.id);
        if (extra?.promo_code_used) {
          promoDiscountTotal += saleDiscount;
        } else if (extra?.customer_id) {
          loyaltyDiscountTotal += saleDiscount;
        } else {
          manualDiscountTotal += saleDiscount;
        }
      }

      const saleCost = s.items.reduce((acc, it) => acc + itemCost(it, ds.devices), 0);
      const saleProfit = s.total_amount - saleCost;
      const saleMarginPct = margin(s.total_amount, saleProfit);

      let reason: string | null = null;
      if (saleProfit < 0) reason = "Збитковий продаж";
      else if (saleDiscountPct >= 15) reason = `Знижка ${saleDiscountPct}%`;
      else if (s.total_amount >= 500 && saleMarginPct < 5) reason = `Низька маржа (${saleMarginPct}%)`;

      if (reason) {
        anomalies.push({
          saleId: s.id,
          createdAt: s.created_at,
          totalAmount: s.total_amount,
          profit: saleProfit,
          marginPct: saleMarginPct,
          discountPct: saleDiscountPct,
          reason,
        });
      }
    }
  }

  anomalies.sort((a, b) => a.profit - b.profit);

  const totalPayments = Array.from(paymentTotals.values()).reduce((a, b) => a + b, 0);
  const paymentMix: PaymentMixRow[] = Array.from(paymentTotals.entries())
    .map(([method, amount]) => ({
      method,
      label: PAYMENT_METHOD_LABELS[method] ?? method,
      amount,
      pct: totalPayments > 0 ? Math.round((amount / totalPayments) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const discountTotal = Math.max(0, nominalTotal - actualTotal);
  const discountSummary: DiscountSummary = {
    nominalTotal,
    actualTotal,
    discountTotal,
    avgDiscountPct: nominalTotal > 0 ? Math.round((discountTotal / nominalTotal) * 100) : 0,
    discountedSalesCount,
    salesCount: windowSalesCount,
    avgUpt: windowSalesCount > 0 ? totalItemsUnits / windowSalesCount : 0,
    promoDiscountTotal,
    loyaltyDiscountTotal,
    manualDiscountTotal,
  };

  // 4. Швидкість продажів
  const catMap = new Map(mainProfit.byCategory.map((c) => [c.category, c.revenue]));
  const salesVelocity = {
    device: catMap.get("device") ?? 0,
    accessory: catMap.get("accessory") ?? 0,
    part: catMap.get("part") ?? 0,
    service: catMap.get("service") ?? 0,
  };

  // 5. Крос-сел та продані девайси
  const saleItems = (saleItemsRes.data ?? []) as unknown as SaleItemRow[];
  const soldDeviceMeta = new Map<string, { revenue: number; soldAt: string }>();
  const linesBySale = new Map<string, { item_type: string; revenue: number }[]>();

  {
    const raw = new Map<
      string,
      { total_amount: number; created_at: string; items: ProfitSaleItem[]; types: string[]; ids: (string | null)[] }
    >();
    for (const row of saleItems) {
      const sale = row.sales;
      if (!sale?.id) continue;
      const bucket = raw.get(sale.id) ?? {
        total_amount: sale.total_amount ?? 0,
        created_at: sale.created_at,
        items: [],
        types: [],
        ids: [],
      };
      bucket.items.push({
        item_type: row.item_type,
        item_id: row.item_id,
        quantity: row.quantity ?? 1,
        total_price: row.total_price ?? 0,
        unit_cost: row.unit_cost ?? 0,
      });
      bucket.types.push(row.item_type);
      bucket.ids.push(row.item_id);
      raw.set(sale.id, bucket);
    }
    for (const [saleId, b] of raw) {
      const revenues = allocateSaleRevenue(b.items, b.total_amount);
      linesBySale.set(
        saleId,
        b.types.map((item_type, i) => ({ item_type, revenue: revenues[i] })),
      );
      b.types.forEach((t, i) => {
        const id = b.ids[i];
        if (t === "device" && id) {
          soldDeviceMeta.set(id, { revenue: revenues[i], soldAt: b.created_at });
        }
      });
    }
  }

  let totalCoreSales = 0;
  let crossSalesCount = 0;
  let crossSellRevenue = 0;

  for (const lines of linesBySale.values()) {
    const hasCore = lines.some((l) => l.item_type === "device" || l.item_type === "service");
    if (!hasCore) continue;
    totalCoreSales++;
    const hasAccessory = lines.some((l) => l.item_type === "accessory");
    if (!hasAccessory) continue;
    crossSalesCount++;
    for (const l of lines) {
      if (l.item_type === "accessory") crossSellRevenue += l.revenue;
    }
  }

  const crossSellConversionRate =
    totalCoreSales > 0 ? Math.round((crossSalesCount / totalCoreSales) * 100) : 0;

  // 6. Рефербішмент + Джерела техніки та ROI
  const activeRefurbDevices = (activeRefurbRes.data ?? []) as RefurbDeviceRow[];
  const refurbishmentCapital = activeRefurbDevices.reduce(
    (sum, d) => sum + d.cost_price + (d.repair_cost ?? 0),
    0,
  );
  const completedRefurbs = (completedRefurbRes.data ?? []) as RefurbDeviceRow[];
  const soldRefurbs = completedRefurbs.filter(
    (d) => d.status === "sold" && soldDeviceMeta.has(d.id),
  );
  const refurbishmentMargin = soldRefurbs.reduce((sum, d) => {
    const salePrice = soldDeviceMeta.get(d.id)?.revenue ?? d.price ?? 0;
    return sum + (salePrice - d.cost_price - (d.repair_cost ?? 0));
  }, 0);

  const nowMs = now.getTime();
  const activeRefurbList: ActiveRefurbItem[] = isUnit
    ? activeRefurbDevices
        .map((d) => ({
          id: d.id,
          brand: d.brand ?? "",
          model: d.model ?? "Пристрій",
          costPrice: d.cost_price,
          repairCost: d.repair_cost ?? 0,
          totalCapital: d.cost_price + (d.repair_cost ?? 0),
          daysInService: Math.max(0, Math.floor((nowMs - new Date(d.created_at).getTime()) / MS_PER_DAY)),
        }))
        .sort((a, b) => b.totalCapital - a.totalCapital)
        .slice(0, 6)
    : [];

  let deviceSources: DeviceSourceRoiRow[] = [];
  let modelCapitalRoi: ModelCapitalRoiRow[] = [];

  if (isUnit && soldDeviceMeta.size > 0) {
    const { data: soldDevicesRows } = await supabase
      .from("devices")
      .select("id, brand, model, source, cost_price, repair_cost, created_at")
      .in("id", [...soldDeviceMeta.keys()]);

    const srcAgg = new Map<
      string,
      { count: number; revenue: number; cost: number; daysSum: number }
    >();
    const modAgg = new Map<
      string,
      { count: number; revenue: number; cost: number; daysSum: number }
    >();

    for (const d of (soldDevicesRows ?? []) as {
      id: string;
      brand: string | null;
      model: string | null;
      source: string | null;
      cost_price: number;
      repair_cost: number | null;
      created_at: string;
    }[]) {
      const meta = soldDeviceMeta.get(d.id);
      if (!meta) continue;
      const cost = d.cost_price + (d.repair_cost ?? 0);
      const days = Math.max(
        1,
        Math.round((new Date(meta.soldAt).getTime() - new Date(d.created_at).getTime()) / MS_PER_DAY),
      );

      const srcKey = d.source ?? "unknown";
      const sBucket = srcAgg.get(srcKey) ?? { count: 0, revenue: 0, cost: 0, daysSum: 0 };
      sBucket.count += 1;
      sBucket.revenue += meta.revenue;
      sBucket.cost += cost;
      sBucket.daysSum += days;
      srcAgg.set(srcKey, sBucket);

      const modKey = `${d.brand ?? ""} ${d.model ?? "Пристрій"}`.trim();
      const mBucket = modAgg.get(modKey) ?? { count: 0, revenue: 0, cost: 0, daysSum: 0 };
      mBucket.count += 1;
      mBucket.revenue += meta.revenue;
      mBucket.cost += cost;
      mBucket.daysSum += days;
      modAgg.set(modKey, mBucket);
    }

    deviceSources = Array.from(srcAgg.entries())
      .map(([source, b]) => {
        const profit = b.revenue - b.cost;
        return {
          source,
          label: SOURCE_LABELS[source] ?? source,
          count: b.count,
          revenue: b.revenue,
          cost: b.cost,
          profit,
          marginPct: margin(b.revenue, profit),
          avgDaysToSell: Math.round(b.daysSum / b.count),
          roiPct: b.cost > 0 ? Math.round((profit / b.cost) * 100) : 0,
        };
      })
      .sort((a, b) => b.profit - a.profit);

    modelCapitalRoi = Array.from(modAgg.entries())
      .map(([modelName, b]) => {
        const profit = b.revenue - b.cost;
        return {
          modelName,
          count: b.count,
          revenue: b.revenue,
          cost: b.cost,
          profit,
          roiPct: b.cost > 0 ? Math.round((profit / b.cost) * 100) : 0,
          avgDaysToSell: Math.round(b.daysSum / b.count),
        };
      })
      .sort((a, b) => b.profit - a.profit)
      .slice(0, 6);
  }

  // 7. B2B-партнери
  const salesRows = salesWindowRes.data ?? [];
  const repairsRows = (repairsWindowRes.data ?? []) as RepairWindowRow[];
  const settledRepairs = repairsRows.filter((r) => repairSettledAt(r) !== null);

  const partnerSalesTotal = salesRows
    .filter((s) => s.partner_id !== null)
    .reduce((sum, s) => sum + s.total_amount, 0);
  const partnerRepairsTotal = settledRepairs
    .filter((r) => r.partner_id !== null)
    .reduce((sum, r) => sum + r.price, 0);
  const partnerRevenueTotal = partnerSalesTotal + partnerRepairsTotal;

  const totalSalesRev = salesRows.reduce((sum, s) => sum + s.total_amount, 0);
  const totalRepairsRev = settledRepairs.reduce((sum, r) => sum + r.price, 0);
  const totalChannelRev = totalSalesRev + totalRepairsRev;
  const partnerVolumeShare =
    totalChannelRev > 0 ? Math.round((partnerRevenueTotal / totalChannelRev) * 100) : 0;

  // 8. Клієнти за період
  const newCustomers = newCustomersRes.data?.length ?? 0;
  const customerTxCount = new Map<string, number>();
  const countTx = (id: string | null) => {
    if (id) customerTxCount.set(id, (customerTxCount.get(id) ?? 0) + 1);
  };
  salesRows.forEach((s) => countTx(s.customer_id));
  repairsRows.forEach((r) => countTx(r.customer_id));

  let repeatCustomers = 0;
  customerTxCount.forEach((c) => {
    if (c >= 2) repeatCustomers++;
  });
  const totalIdentifiedCustomers = customerTxCount.size;
  const customerReturnRate =
    totalIdentifiedCustomers > 0
      ? Math.round((repeatCustomers / totalIdentifiedCustomers) * 100)
      : 0;

  // 9. Пікові години
  const hourlyCounts = new Array<number>(24).fill(0);
  const addTs = (iso: string) => {
    const h = new Date(iso).getHours();
    if (h >= 0 && h < 24) hourlyCounts[h]++;
  };
  salesRows.forEach((s) => addTs(s.created_at));
  repairsRows.forEach((r) => addTs(r.created_at));
  const peakHours = hourlyCounts
    .map((count, hour) => ({ hour, count }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((x) => x.hour);

  // 10. Заморожений капітал, транзит, борг, списання та Aging
  const invDevices = (inventoryDevicesRes.data ?? []) as InventoryDeviceRow[];
  const inStockDevices = invDevices.filter((d) => d.status === "in_stock");
  const inServiceDevices = invDevices.filter((d) => d.status === "service");
  const transitDevices = invDevices.filter((d) => d.status === "transit");

  const deviceCapital = (d: { cost_price: number; repair_cost: number | null }) =>
    d.cost_price + (d.repair_cost ?? 0);

  const devicesInStockValue = inStockDevices.reduce((sum, d) => sum + deviceCapital(d), 0);
  const devicesInServiceValue = inServiceDevices.reduce((sum, d) => sum + deviceCapital(d), 0);
  const transitDevicesValue = transitDevices.reduce((sum, d) => sum + deviceCapital(d), 0);

  const partsAll = (partsStockRes.data ?? []) as PartsCapitalRow[];
  const partsInStock = partsAll.filter((p) => p.stock > 0 && p.status !== "transit");
  const partsTransit = partsAll.filter((p) => p.stock > 0 && p.status === "transit");
  const partsValue = partsInStock.reduce((sum, p) => sum + p.cost_price * p.stock, 0);
  const partsUnits = partsInStock.reduce((sum, p) => sum + p.stock, 0);
  const transitPartsValue = partsTransit.reduce((sum, p) => sum + p.cost_price * p.stock, 0);
  const transitPartsUnits = partsTransit.reduce((sum, p) => sum + p.stock, 0);

  const deferredParts = partsAll.filter(
    (p) => p.payment_status === "deferred" && (p.debt_amount ?? 0) > 0,
  );
  const deferredPartsDebt = deferredParts.reduce((sum, p) => sum + (p.debt_amount ?? 0), 0);

  const writeOffRows = writeOffsRes.data ?? [];
  const writeOffsValue = writeOffRows.reduce(
    (sum, w) => sum + Math.abs(w.quantity_change) * (w.unit_cost ?? 0),
    0,
  );
  const writeOffsCount = writeOffRows.length;

  const accRows = (accessoriesStockRes.data ?? []) as StockValueRow[];
  const accessoriesValue = accRows.reduce((sum, a) => sum + a.cost_price * a.stock, 0);
  const accessoriesUnits = accRows.reduce((sum, a) => sum + a.stock, 0);

  const agingBuckets: AgingBucket[] = [
    { key: "0_14", label: "0–14 днів", count: 0, value: 0 },
    { key: "15_30", label: "15–30 днів", count: 0, value: 0 },
    { key: "31_60", label: "31–60 днів", count: 0, value: 0 },
    { key: "60_plus", label: "60+ днів", count: 0, value: 0 },
  ];

  const enrichedInStock: StaleDeviceItem[] = inStockDevices.map((d) => {
    const daysInStock = Math.max(
      0,
      Math.floor((nowMs - new Date(d.created_at).getTime()) / MS_PER_DAY),
    );
    const cap = deviceCapital(d);
    const bucketIdx = daysInStock <= 14 ? 0 : daysInStock <= 30 ? 1 : daysInStock <= 60 ? 2 : 3;
    agingBuckets[bucketIdx].count += 1;
    agingBuckets[bucketIdx].value += cap;
    return {
      id: d.id,
      brand: d.brand ?? "",
      model: d.model ?? "Пристрій",
      imei: d.imei,
      daysInStock,
      capital: cap,
      price: d.price,
    };
  });

  const sortedInStock = enrichedInStock.sort(
    (a, b) => b.daysInStock - a.daysInStock || b.capital - a.capital,
  );
  const staleDevices = sortedInStock.slice(0, 6);

  // 11. Smart Intelligence RPCs
  const modelAnalytics: ModelAnalyticsItem[] = (
    (modelDemandRes.data ?? []) as Record<string, unknown>[]
  ).map((row) => ({
    brand: String(row.brand ?? ""),
    model: String(row.model ?? ""),
    repair_count: Number(row.repair_count ?? 0),
    sold_count: Number(row.sold_count ?? 0),
    avg_margin: Number(row.avg_margin ?? 0),
    avg_days_to_sell: Number(row.avg_days_to_sell ?? 0),
    demand_score: Number(row.demand_score ?? 0),
  }));

  const stockoutForecast: StockoutItem[] = (
    (stockoutRes.data ?? []) as Record<string, unknown>[]
  ).map((row) => ({
    item_id: String(row.item_id ?? ""),
    item_name: String(row.item_name ?? ""),
    item_type: String(row.item_type ?? ""),
    current_stock: Number(row.current_stock ?? 0),
    avg_daily_demand: Number(row.avg_daily_demand ?? 0),
    days_until_stockout: Number(row.days_until_stockout ?? 999),
    restock_urgency: String(row.restock_urgency ?? "OK"),
    margin_percent: Number(row.margin_percent ?? 0),
  }));

  const revenueHeatmap: HeatmapRow[] = (
    (heatmapRes.data ?? []) as Record<string, unknown>[]
  ).map((row) => ({
    dow: Number(row.dow ?? 0),
    hour_of_day: Number(row.hour_of_day ?? 0),
    total_revenue: Number(row.total_revenue ?? 0),
    tx_count: Number(row.tx_count ?? 0),
    avg_check: Number(row.avg_check ?? 0),
  }));

  // 12. Вкладка "Сервіс і ремонти"
  let repairsAnalytics: RepairsAnalyticsSummary | null = null;
  if (isRepairs) {
    const profileNames = new Map<string, string>(
      (profilesRes.data ?? []).map((p) => [
        p.id,
        p.full_name ? p.full_name.split("@")[0] : "Без імені",
      ]),
    );
    const cancelledCount = repairsRows.filter((r) => r.status === "cancelled").length;
    const warrantyCount = repairsRows.filter((r) => Boolean(r.is_warranty)).length;
    const externalScRows = settledRepairs.filter((r) => r.is_external_sc);
    const externalScCost = externalScRows.reduce((s, r) => s + (r.external_sc_cost ?? 0), 0);

    let cycleDaysSum = 0;
    let cycleCount = 0;
    let slaOnTime = 0;
    let slaMeasured = 0;

    const masterAgg = new Map<
      string,
      {
        count: number;
        revenue: number;
        cost: number;
        daysSum: number;
        daysCount: number;
        warrantyCount: number;
      }
    >();

    for (const r of settledRepairs) {
      const rev = r.price ?? 0;
      const cst = (r.cost ?? 0) + (r.external_sc_cost ?? 0);
      let days: number | null = null;
      if (r.completed_at) {
        days = Math.max(
          0,
          (new Date(r.completed_at).getTime() - new Date(r.created_at).getTime()) / MS_PER_DAY,
        );
        cycleDaysSum += days;
        cycleCount++;

        if (r.estimated_completion) {
          slaMeasured++;
          if (new Date(r.completed_at).getTime() <= new Date(r.estimated_completion).getTime()) {
            slaOnTime++;
          }
        }
      }

      const mid = r.assigned_to ?? "unassigned";
      const mb = masterAgg.get(mid) ?? {
        count: 0,
        revenue: 0,
        cost: 0,
        daysSum: 0,
        daysCount: 0,
        warrantyCount: 0,
      };
      mb.count++;
      mb.revenue += rev;
      mb.cost += cst;
      if (days !== null) {
        mb.daysSum += days;
        mb.daysCount++;
      }
      if (r.is_warranty) mb.warrantyCount++;
      masterAgg.set(mid, mb);
    }

    const totalRev = settledRepairs.reduce((s, r) => s + (r.price ?? 0), 0);
    const totalCost = settledRepairs.reduce(
      (s, r) => s + (r.cost ?? 0) + (r.external_sc_cost ?? 0),
      0,
    );

    const masters: MasterPerformanceRow[] = Array.from(masterAgg.entries())
      .map(([id, b]) => {
        const prof = b.revenue - b.cost;
        return {
          id,
          name: id === "unassigned" ? "Не призначено" : (profileNames.get(id) ?? "Майстер"),
          count: b.count,
          revenue: b.revenue,
          cost: b.cost,
          profit: prof,
          marginPct: margin(b.revenue, prof),
          avgCheck: b.count > 0 ? Math.round(b.revenue / b.count) : 0,
          avgDays: b.daysCount > 0 ? Math.round((b.daysSum / b.daysCount) * 10) / 10 : 0,
          warrantyCount: b.warrantyCount,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);

    repairsAnalytics = {
      intakeCount: repairsRows.length,
      completedCount: settledRepairs.length,
      cancelledCount,
      warrantyCount,
      warrantyRatePct:
        repairsRows.length > 0 ? Math.round((warrantyCount / repairsRows.length) * 100) : 0,
      avgCycleDays: cycleCount > 0 ? Math.round((cycleDaysSum / cycleCount) * 10) / 10 : null,
      slaOnTimePct: slaMeasured > 0 ? Math.round((slaOnTime / slaMeasured) * 100) : null,
      slaMeasuredCount: slaMeasured,
      overdueActiveCount: activeOverdueRepairsRes.data?.length ?? 0,
      externalScCount: externalScRows.length,
      externalScCost,
      totalRevenue: totalRev,
      totalProfit: totalRev - totalCost,
      avgCheck: settledRepairs.length > 0 ? Math.round(totalRev / settledRepairs.length) : 0,
      masters,
    };
  }

  // 13. Вкладка "Склад і закупівлі"
  let inventoryDeep: InventoryDeepSummary | null = null;
  if (isInventory) {
    const retailPotentialValue = inStockDevices.reduce((s, d) => s + (d.price ?? 0), 0);
    const supNames = new Map<string, string>(
      (suppliersRes.data ?? []).map((s) => [s.id, s.name]),
    );
    const pRows = purchasesRes.data ?? [];
    let delaySum = 0;
    let delayCount = 0;
    let purchasesUnpaid = 0;

    const supAgg = new Map<
      string,
      { count: number; totalAmount: number; unpaidAmount: number }
    >();
    for (const p of pRows) {
      if (p.status === "cancelled") continue;
      if (!p.paid_at) purchasesUnpaid += p.total_amount;
      if (p.received_at && p.expected_delivery) {
        const diff =
          (new Date(p.received_at).getTime() - new Date(p.expected_delivery).getTime()) / MS_PER_DAY;
        delaySum += diff;
        delayCount++;
      }
      const sid = p.supplier_id ?? "unknown";
      const sb = supAgg.get(sid) ?? { count: 0, totalAmount: 0, unpaidAmount: 0 };
      sb.count++;
      sb.totalAmount += p.total_amount;
      if (!p.paid_at) sb.unpaidAmount += p.total_amount;
      supAgg.set(sid, sb);
    }

    const topSuppliers: SupplierPurchaseRow[] = Array.from(supAgg.entries())
      .map(([id, b]) => ({
        id,
        name: id === "unknown" ? "Без постачальника" : (supNames.get(id) ?? "Постачальник"),
        count: b.count,
        totalAmount: b.totalAmount,
        unpaidAmount: b.unpaidAmount,
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount)
      .slice(0, 8);

    inventoryDeep = {
      retailPotentialValue,
      potentialMargin: retailPotentialValue - devicesInStockValue,
      fullAgingDevices: sortedInStock.slice(0, 20),
      purchasesCount: pRows.filter((p) => p.status !== "cancelled").length,
      purchasesTotal: pRows
        .filter((p) => p.status !== "cancelled")
        .reduce((s, p) => s + p.total_amount, 0),
      purchasesUnpaid,
      avgDeliveryDelayDays:
        delayCount > 0 ? Math.round((delaySum / delayCount) * 10) / 10 : null,
      topSuppliers,
    };
  }

  // 14. Вкладка "Клієнти та B2B"
  let clientsB2B: ClientsB2BSummary | null = null;
  if (isClients) {
    const custRows = allCustomersRes.data ?? [];
    const totalBaseCount = custRows.length;
    const totalBaseSpent = custRows.reduce((s, c) => s + (c.total_spent ?? 0), 0);

    const srcAgg = new Map<
      string,
      { count: number; totalSpent: number; repeatCount: number }
    >();
    let segNew = 0;
    let segNewSpent = 0;
    let segLoyal = 0;
    let segLoyalSpent = 0;
    let segVip = 0;
    let segVipSpent = 0;
    let segSleeping = 0;
    let segSleepingSpent = 0;

    for (const c of custRows) {
      const sk = c.source ?? "unknown";
      const sb = srcAgg.get(sk) ?? { count: 0, totalSpent: 0, repeatCount: 0 };
      sb.count++;
      sb.totalSpent += c.total_spent ?? 0;
      if ((c.total_visits ?? 0) >= 2) sb.repeatCount++;
      srcAgg.set(sk, sb);

      const daysSince = c.last_visit
        ? (nowMs - new Date(c.last_visit).getTime()) / MS_PER_DAY
        : 999;

      if (c.vip_status && c.vip_status !== "none" && c.vip_status !== "regular") {
        segVip++;
        segVipSpent += c.total_spent ?? 0;
      } else if (daysSince > 60 && (c.total_visits ?? 0) >= 1) {
        segSleeping++;
        segSleepingSpent += c.total_spent ?? 0;
      } else if ((c.total_visits ?? 0) >= 2) {
        segLoyal++;
        segLoyalSpent += c.total_spent ?? 0;
      } else {
        segNew++;
        segNewSpent += c.total_spent ?? 0;
      }
    }

    const sources: CustomerSourceRow[] = Array.from(srcAgg.entries())
      .map(([source, b]) => ({
        source,
        label: CUSTOMER_SOURCE_LABELS[source] ?? source,
        count: b.count,
        totalSpent: b.totalSpent,
        avgSpent: b.count > 0 ? Math.round(b.totalSpent / b.count) : 0,
        repeatCount: b.repeatCount,
      }))
      .sort((a, b) => b.totalSpent - a.totalSpent);

    const share = (cnt: number) =>
      totalBaseCount > 0 ? Math.round((cnt / totalBaseCount) * 100) : 0;

    const segments: CustomerSegmentRow[] = [
      { key: "loyal", label: "Лояльні (2+ візити)", count: segLoyal, sharePct: share(segLoyal), totalSpent: segLoyalSpent },
      { key: "new", label: "Нові (1 візит)", count: segNew, sharePct: share(segNew), totalSpent: segNewSpent },
      { key: "sleeping", label: "Сплячі (>60 днів)", count: segSleeping, sharePct: share(segSleeping), totalSpent: segSleepingSpent },
      { key: "vip", label: "VIP-клієнти", count: segVip, sharePct: share(segVip), totalSpent: segVipSpent },
    ];

    const partnerSalesMap = new Map<string, { rev: number; count: number }>();
    for (const s of salesRows) {
      if (!s.partner_id) continue;
      const cur = partnerSalesMap.get(s.partner_id) ?? { rev: 0, count: 0 };
      cur.rev += s.total_amount;
      cur.count++;
      partnerSalesMap.set(s.partner_id, cur);
    }
    const partnerRepairsMap = new Map<string, { rev: number; count: number }>();
    for (const r of settledRepairs) {
      if (!r.partner_id) continue;
      const cur = partnerRepairsMap.get(r.partner_id) ?? { rev: 0, count: 0 };
      cur.rev += r.price;
      cur.count++;
      partnerRepairsMap.set(r.partner_id, cur);
    }

    const partnersLeaderboard: PartnerLeaderboardRow[] = (partnersRes.data ?? [])
      .map((p) => {
        const sr = partnerSalesMap.get(p.id) ?? { rev: 0, count: 0 };
        const rr = partnerRepairsMap.get(p.id) ?? { rev: 0, count: 0 };
        return {
          id: p.id,
          name: p.name,
          promoCode: p.promo_code,
          salesRevenue: sr.rev,
          repairsRevenue: rr.rev,
          totalRevenue: sr.rev + rr.rev,
          dealsCount: sr.count + rr.count,
          balance: p.balance,
          rewardPercent: p.reward_percent,
        };
      })
      .sort((a, b) => b.totalRevenue - a.totalRevenue);

    clientsB2B = {
      totalBaseCount,
      avgLtv: totalBaseCount > 0 ? Math.round(totalBaseSpent / totalBaseCount) : 0,
      sources,
      segments,
      partnersLeaderboard,
    };
  }

  // 15. Скарбниця, фонди, окупність запуску та операційне здоров'я (для tab === "overview")
  let treasury: TreasurySummary | null = null;
  let operationsHealth: OperationsHealthSummary | null = null;

  if (isOverview) {
    const activeRegisters = filterActiveAccounts(registersRaw);
    const registerKinds = splitByKind(activeRegisters);
    const totalCashOnHand = registerKinds.cash;
    const totalCashless = registerKinds.cashless;
    const halfDrift: unknown[] = [];

    const launchRows = launchExpensesRes.data ?? [];
    const launchPaidTotal = launchRows
      .filter((e) => e.status === "paid")
      .reduce((sum, e) => sum + e.amount, 0);
    const launchPlannedTotal = launchRows.reduce((sum, e) => sum + e.amount, 0);

    let cumulativeNetProfit = netProfit;
    if (preset !== "all" && allTimeDatasetRes) {
      const allStart = epoch ? new Date(epoch) : new Date("2020-01-01T00:00:00Z");
      const allProfit = sliceProfit(allTimeDatasetRes.dataset, allStart, now);
      const allExpenses = sliceExpenses(
        allTimeDatasetRes.dataset,
        allStart,
        now,
        capitalCategoryId,
        netProfitSafeId,
      );
      cumulativeNetProfit = allProfit.profit - allExpenses;
    }

    const launchPaybackPct =
      launchPaidTotal > 0
        ? Math.max(0, Math.min(999, Math.round((cumulativeNetProfit / launchPaidTotal) * 100)))
        : 0;

    treasury = {
      totalCashOnHand,
      totalCashless,
      totalTreasury: totalCashOnHand + totalCashless,
      reinvestFund: settings.finance_reinvest_fund,
      profitFund: settings.finance_profit_fund,
      safeHalfDriftCount: halfDrift.length,
      launchPaidTotal,
      launchPlannedTotal,
      cumulativeNetProfit,
      launchPaybackPct,
    };

    const activeRepairsList = activeRepairsSnapRes.data ?? [];
    const stalledCutoffMs = now.getTime() - 14 * MS_PER_DAY;
    const stalledRepairsCount = activeRepairsList.filter(
      (r) =>
        r.status === "awaiting_parts" || new Date(r.created_at).getTime() < stalledCutoffMs,
    ).length;

    const unpaidList = unpaidRepairsRes.data ?? [];
    const paidByRepair = new Map<string, number>();
    for (const tx of allTransactions) {
      if (tx.reference_type === "repair" && tx.reference_id) {
        paidByRepair.set(tx.reference_id, (paidByRepair.get(tx.reference_id) ?? 0) + tx.amount);
      }
    }
    const unpaidRepairsDebt = unpaidList.reduce(
      (sum, r) => sum + Math.max(0, r.price - (paidByRepair.get(r.id) ?? 0)),
      0,
    );

    const ordersList = clientOrdersRes.filter(
      (o) => o.status !== "completed" && o.status !== "cancelled",
    );

    operationsHealth = {
      activeRepairsCount: activeRepairsList.length,
      overdueRepairsCount: activeOverdueRepairsRes.data?.length ?? 0,
      stalledRepairsCount,
      unpaidRepairsCount: unpaidList.length,
      unpaidRepairsDebt,
      activeOrdersCount: ordersList.length,
      activeOrdersValue: ordersList.reduce((sum, o) => sum + o.agreed_price, 0),
      activeOrdersDeposits: ordersList.reduce((sum, o) => sum + o.deposit, 0),
      readyOrdersCount: ordersList.filter((o) => o.status === "ready").length,
    };
  }

  // 16. Інсайти (для tab === "overview")
  const staleOver30Count = agingBuckets[2].count + agingBuckets[3].count;
  const staleOver30Capital = agingBuckets[2].value + agingBuckets[3].value;
  const criticalStockoutsCount = stockoutForecast.filter(
    (s) => s.restock_urgency === "CRITICAL",
  ).length;
  const warrantyRepairsCount = repairsRows.filter((r) => Boolean(r.is_warranty)).length;

  const insights = isOverview
    ? buildAnalyticsInsights({
        revenue: mainProfit.revenue,
        grossProfit: mainProfit.profit,
        netProfit,
        netMargin,
        netProfitDeltaPct: comparison?.netProfitDeltaPct ?? null,
        expenses: mainExpenses,
        discountTotal,
        discountedSalesCount,
        salesCount: windowSalesCount,
        avgUpt: discountSummary.avgUpt,
        opexTopCategory: opexByCategory[0] ?? null,
        staleOver30Count,
        staleOver30Capital,
        devicesInStockValue,
        criticalStockoutsCount,
        anomaliesCount: anomalies.length,
        overdueRepairsCount: activeOverdueRepairsRes.data?.length ?? 0,
        warrantyRepairsCount,
        completedRepairsCount: settledRepairs.length,
        refundCount: refundsSummary.count,
        refundAmount: refundsSummary.amount,
        refundRatePct: refundsSummary.ratePct,
        unpaidRepairsCount: operationsHealth?.unpaidRepairsCount ?? 0,
        unpaidRepairsDebt: operationsHealth?.unpaidRepairsDebt ?? 0,
        writeOffsValue,
        writeOffsCount,
        deferredPartsDebt,
        safeHalfDriftCount: treasury?.safeHalfDriftCount ?? 0,
        profitFund: treasury?.profitFund ?? 0,
        launchPaidTotal: treasury?.launchPaidTotal ?? 0,
        launchPaybackPct: treasury?.launchPaybackPct ?? 0,
      })
    : [];

  return {
    preset,
    tab,
    periodStart: startIso,
    periodEnd: endIso,
    isEmptyWindow: mainWin.empty,
    pnl: {
      profit: mainProfit,
      expenses: mainExpenses,
      netProfit,
      netMargin,
      comparison,
      series,
      hourlySeries,
    },
    insights,
    opexByCategory,
    paymentMix,
    discountSummary,
    refundsSummary,
    anomalies: anomalies.slice(0, 6),
    bridge: moneyPicture?.bridge ?? null,
    treasury,
    operationsHealth,
    inventory: {
      devicesInStockValue,
      devicesInStockCount: inStockDevices.length,
      devicesInServiceValue,
      devicesInServiceCount: inServiceDevices.length,
      transitDevicesValue,
      transitDevicesCount: transitDevices.length,
      partsValue,
      partsUnits,
      transitPartsValue,
      transitPartsUnits,
      accessoriesValue,
      accessoriesUnits,
      totalCapital:
        devicesInStockValue +
        devicesInServiceValue +
        transitDevicesValue +
        partsValue +
        transitPartsValue +
        accessoriesValue,
      deferredPartsDebt,
      deferredPartsCount: deferredParts.length,
      writeOffsValue,
      writeOffsCount,
      agingBuckets,
      staleDevices,
    },
    salesVelocity,
    peakHours,
    crossSellConversionRate,
    crossSellRevenue,
    crossSellDealsCount: crossSalesCount,
    crossSellCoreDealsCount: totalCoreSales,
    partnerVolumeShare,
    partnerRevenueTotal,
    partnerSalesTotal,
    partnerRepairsTotal,
    refurbishmentCapital,
    refurbishmentInServiceCount: activeRefurbDevices.length,
    refurbishmentMargin,
    refurbishmentSoldCount: soldRefurbs.length,
    deviceSources,
    modelCapitalRoi,
    activeRefurbList,
    repairsAnalytics,
    inventoryDeep,
    clientsB2B,
    customerReturnRate,
    newCustomers,
    repeatCustomers,
    totalIdentifiedCustomers,
    modelAnalytics,
    stockoutForecast,
    revenueHeatmap,
  };
}
