"use client";

import { IconRepair } from "@/components/icons";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { format, parseISO } from "date-fns";
import { uk } from "date-fns/locale";
import { Meter } from "@/components/charts/Meter";
import { cn } from "@/lib/utils/cn";
import { pluralUk } from "@/lib/utils/plural";
import { uah } from "@/lib/utils/money";
import type {
  SalesDrilldownResult,
  AccessorySaleRow,
  DeviceModelRow,
  RepairModelRow,
  DeviceSaleItem,
  CityModelSummary,
} from "@/lib/data-sales";

// ── Константи ───────────────────────────────────────────────────────────────

const ACCESSORY_TYPE_LABELS: Record<string, string> = {
  case: "Чохол",
  screen_protector: "Захисне скло",
  charger: "Зарядний пристрій",
  powerbank: "Павербанк",
  cable: "Кабель",
  headphones: "Навушники",
  speaker: "Колонка",
  other: "Інше",
};

const TABS: Array<{ value: DrillTab; label: string }> = [
  { value: "city", label: "🗺️ Моделі в місті" },
  { value: "devices", label: "📱 Телефони" },
  { value: "accessories", label: "🛍️ Аксесуари" },
  { value: "purchase", label: "🛒 До закупки" },
];

type DrillTab = "city" | "devices" | "accessories" | "purchase";

// ── Кастомний тултіп для графіка цінових сегментів ──────────────────────────

interface ChartDatum {
  bucket: string;
  count: number;
  revenue: number;
  sortKey: number;
  items: DeviceSaleItem[];
}

function SegmentTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: ChartDatum }[];
}) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-[var(--radius-md)] border border-inverse-border bg-inverse-elevated px-3.5 py-2.5 text-xs shadow-2xl backdrop-blur-md">
      <p className="font-semibold text-inverse-ink">{item.bucket}</p>
      <div className="mt-1.5 space-y-1">
        <p className="flex items-center justify-between gap-4 text-inverse-muted">
          <span>Продано:</span>
          <span className="tabular font-bold text-accent-on-inverse">
            {item.count} {pluralUk(item.count, "телефон", "телефони", "телефонів")}
          </span>
        </p>
        <p className="flex items-center justify-between gap-4 text-inverse-muted">
          <span>Сума:</span>
          <span className="tabular font-medium text-inverse-ink">{uah(item.revenue)}</span>
        </p>
        {item.count > 0 && (
          <p className="flex items-center justify-between gap-4 text-[11px] text-inverse-muted border-t border-inverse-border/50 pt-1">
            <span>Середня ціна:</span>
            <span className="tabular text-inverse-ink">
              {uah(Math.round(item.revenue / item.count))}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}

// ── Допоміжні компоненти списків ─────────────────────────────────────────────

/** Рядок списку аксесуарів з Meter і кількістю */
function AccessoryRow({
  item,
  maxQty,
  rank,
}: {
  item: AccessorySaleRow;
  maxQty: number;
  rank: number;
}) {
  const pct = maxQty > 0 ? Math.round((item.qty / maxQty) * 100) : 0;
  const typeLabel = ACCESSORY_TYPE_LABELS[item.type] ?? item.type;

  return (
    <div className="py-2.5 border-b border-border last:border-0">
      <div className="flex items-start justify-between gap-3 mb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs tabular text-faint w-5 shrink-0">#{rank}</span>
          <div className="min-w-0">
            <p className="text-sm text-ink font-medium truncate leading-tight">{item.name}</p>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              <span className="text-xs text-muted">{typeLabel}</span>
              {item.compatible_model && (
                <>
                  <span className="text-xs text-faint">·</span>
                  <span className="text-xs text-info font-medium">{item.compatible_model}</span>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <p className="text-sm font-semibold text-ink tabular">
            {item.qty} {pluralUk(item.qty, "шт", "шт", "шт")}
          </p>
          <p className="text-xs text-muted tabular">{uah(item.revenue)}</p>
        </div>
      </div>
      <Meter value={pct} tone="accent" size="xs" />
    </div>
  );
}

/** Рядок моделі телефона */
function ModelRow({
  item,
  maxCount,
  rank,
}: {
  item: DeviceModelRow;
  maxCount: number;
  rank: number;
}) {
  const pct = maxCount > 0 ? Math.round((item.count / maxCount) * 100) : 0;
  const fullName = [item.brand, item.model, item.storage].filter(Boolean).join(" ");

  return (
    <div className="py-2.5 border-b border-border last:border-0">
      <div className="flex items-center justify-between gap-3 mb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs tabular text-faint w-5 shrink-0">#{rank}</span>
          <p className="text-sm text-ink font-medium truncate">{fullName || "Невідомий пристрій"}</p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-sm font-semibold text-ink tabular">
            {item.count} {pluralUk(item.count, "шт", "шт", "шт")}
          </p>
          <p className="text-xs text-muted tabular">
            Ø {uah(item.avg_price)}
          </p>
        </div>
      </div>
      <Meter value={pct} tone="info" size="xs" />
    </div>
  );
}

/** Ремонти по моделях */
function RepairRow({ item, maxCount, rank }: { item: RepairModelRow; maxCount: number; rank: number }) {
  const pct = maxCount > 0 ? Math.round((item.count / maxCount) * 100) : 0;
  return (
    <div className="py-2.5 border-b border-border last:border-0">
      <div className="flex items-center justify-between gap-3 mb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs tabular text-faint w-5 shrink-0">#{rank}</span>
          <p className="text-sm text-ink font-medium truncate">{item.device_name}</p>
        </div>
        <p className="text-sm font-semibold text-warning tabular shrink-0">
          {item.count} {pluralUk(item.count, "ремонт", "ремонти", "ремонтів")}
        </p>
      </div>
      <Meter value={pct} tone="warning" size="xs" />
    </div>
  );
}

/** Картка з прокручуваним списком */
function ListCard({
  title,
  subtitle,
  count,
  children,
  empty,
}: {
  title: string;
  subtitle?: string;
  count?: number;
  children: React.ReactNode;
  empty: string;
}) {
  return (
    <div className="card p-5 flex flex-col">
      <div className="flex items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-ink">{title}</h3>
          {subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}
        </div>
        {typeof count === "number" && count > 0 && (
          <span className="shrink-0 text-xs tabular font-medium text-muted bg-hover px-2 py-0.5 rounded-[var(--radius-sm)]">
            {count} поз.
          </span>
        )}
      </div>
      {count === 0 ? (
        <p className="text-sm text-muted py-8 text-center">{empty}</p>
      ) : (
        <div className="overflow-y-auto max-h-[420px] -mr-2 pr-2">{children}</div>
      )}
    </div>
  );
}

// ── Головний компонент ────────────────────────────────────────────────────────

export function SalesDrilldown({ data }: { data: SalesDrilldownResult }) {
  const [tab, setTab] = useState<DrillTab>("city");
  
  // Фільтри та пошук для вкладки "Моделі в місті"
  const [citySearch, setCitySearch] = useState("");
  const [cityBrandFilter, setCityBrandFilter] = useState("all");
  const [citySortKey, setCitySortKey] = useState<"total" | "repairs" | "sales" | "screen" | "cases">("total");

  // Активний обраний сегмент для перегляду конкретних телефонів
  const [selectedBucket, setSelectedBucket] = useState<string | null>(null);

  const totalDevicesCount = data.devicesByPriceBucket.reduce((s, b) => s + b.count, 0);
  const totalDevicesRevenue = data.devicesByPriceBucket.reduce((s, b) => s + b.revenue, 0);
  const maxBucketCount = Math.max(...data.devicesByPriceBucket.map((b) => b.count), 1);
  const maxAccQty = data.accessoriesByQty[0]?.qty ?? 1;
  const maxModelCount = data.deviceModelsSold[0]?.count ?? 1;
  const maxRepairCount = data.repairsByModel[0]?.count ?? 1;

  const activeBucketData = data.devicesByPriceBucket.find((b) => b.bucket === selectedBucket);

  // ── Фільтрація та сортування для "Моделі в місті" ───────────────────────────
  const brandsList = useMemo(() => {
    const brands = new Set<string>();
    for (const m of data.cityModels) {
      if (m.brand) brands.add(m.brand);
    }
    return ["all", ...Array.from(brands)];
  }, [data.cityModels]);

  const filteredCityModels = useMemo(() => {
    let list = data.cityModels;

    if (cityBrandFilter !== "all") {
      list = list.filter((m) => m.brand.toLowerCase() === cityBrandFilter.toLowerCase());
    }

    if (citySearch.trim()) {
      const q = citySearch.toLowerCase().trim();
      list = list.filter((m) => m.model.toLowerCase().includes(q) || m.brand.toLowerCase().includes(q));
    }

    return [...list].sort((a, b) => {
      if (citySortKey === "repairs") return b.repairsCount - a.repairsCount;
      if (citySortKey === "sales") return b.soldDevicesCount - a.soldDevicesCount;
      if (citySortKey === "screen") return b.screenProtectorsCount - a.screenProtectorsCount;
      if (citySortKey === "cases") return b.casesCount - a.casesCount;
      return b.totalCount - a.totalCount;
    });
  }, [data.cityModels, cityBrandFilter, citySearch, citySortKey]);

  const maxCityCount = data.cityModels[0]?.totalCount ?? 1;
  const totalCityInteractions = data.cityModels.reduce((s, m) => s + m.totalCount, 0);

  return (
    <div className="space-y-4">
      {/* Таб-навігація */}
      <div className="flex gap-1 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.value}
            onClick={() => setTab(t.value)}
            className={cn(
              "px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px cursor-pointer",
              tab === t.value
                ? "border-accent text-accent-ink font-semibold"
                : "border-transparent text-muted hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Вкладка "🗺️ Моделі в місті" ────────────────────────────────────── */}
      {tab === "city" && (
        <div className="space-y-5">
          {/* Верхній блок ТОП-3 та загальних метрик */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="card p-5 border-l-4 border-l-accent flex flex-col justify-between">
              <div>
                <span className="text-xs font-medium text-muted uppercase tracking-wider">
                  Парк моделей у базі
                </span>
                <p className="font-display text-3xl font-bold text-ink mt-1">
                  {data.cityModels.length}
                  <span className="text-sm font-normal text-muted ml-1.5">моделей</span>
                </p>
              </div>
              <p className="text-xs text-muted mt-3 pt-2 border-t border-border">
                Всього <span className="font-semibold tabular text-ink">{totalCityInteractions}</span> контактів (продажі + ремонти + скло + чохли)
              </p>
            </div>

            {/* Топ 1 модель */}
            {data.cityModels[0] && (
              <div className="card p-5 bg-accent/[0.03] border-accent/30 flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-xs font-semibold text-accent-ink uppercase tracking-wider flex items-center gap-1">
                      🥇 #1 Найпопулярніший у місті
                    </span>
                    <p className="font-display text-xl font-bold text-ink mt-1 truncate">
                      {data.cityModels[0].model}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-accent-ink bg-accent/10 px-2 py-0.5 rounded-full tabular">
                    {data.cityModels[0].totalCount} поз.
                  </span>
                </div>
                <div className="flex gap-2 text-xs text-muted mt-3 pt-2 border-t border-border/60">
                  <span>📱 {data.cityModels[0].soldDevicesCount}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1"><IconRepair size={14} />{data.cityModels[0].repairsCount}</span>
                  <span>·</span>
                  <span>🛡️ {data.cityModels[0].screenProtectorsCount}</span>
                  <span>·</span>
                  <span>🛍️ {data.cityModels[0].casesCount}</span>
                </div>
              </div>
            )}

            {/* Топ 2 модель */}
            {data.cityModels[1] && (
              <div className="card p-5 flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-xs font-semibold text-muted uppercase tracking-wider flex items-center gap-1">
                      🥈 #2 за популярністю
                    </span>
                    <p className="font-display text-xl font-bold text-ink mt-1 truncate">
                      {data.cityModels[1].model}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-ink bg-hover px-2 py-0.5 rounded-full tabular">
                    {data.cityModels[1].totalCount} поз.
                  </span>
                </div>
                <div className="flex gap-2 text-xs text-muted mt-3 pt-2 border-t border-border">
                  <span>📱 {data.cityModels[1].soldDevicesCount}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1"><IconRepair size={14} />{data.cityModels[1].repairsCount}</span>
                  <span>·</span>
                  <span>🛡️ {data.cityModels[1].screenProtectorsCount}</span>
                  <span>·</span>
                  <span>🛍️ {data.cityModels[1].casesCount}</span>
                </div>
              </div>
            )}
          </div>

          {/* Панель фільтрів і пошуку */}
          <div className="card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <input
                  type="text"
                  placeholder="🔍 Пошук моделі (напр. iPhone 11, Samsung A52, Redmi)..."
                  value={citySearch}
                  onChange={(e) => setCitySearch(e.target.value)}
                  className="w-full rounded-xl border border-border bg-hover/40 px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
                {citySearch && (
                  <button
                    onClick={() => setCitySearch("")}
                    className="absolute right-3 top-2.5 text-xs text-muted hover:text-ink cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Сортування */}
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-muted font-medium">Сортувати:</span>
                <select
                  value={citySortKey}
                  onChange={(e) => setCitySortKey(e.target.value as typeof citySortKey)}
                  className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:outline-none cursor-pointer"
                >
                  <option value="total">🔥 Загальний рейтинг</option>
                  <option value="repairs">Більше ремонтів</option>
                  <option value="sales">📱 Більше продажів</option>
                  <option value="screen">🛡️ Більше скла</option>
                  <option value="cases">🛍️ Більше чохлів</option>
                </select>
              </div>
            </div>

            {/* Бренд-фільтри */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {brandsList.map((brand) => (
                <button
                  key={brand}
                  type="button"
                  onClick={() => setCityBrandFilter(brand)}
                  className={cn(
                    "px-3 py-1 text-xs font-medium rounded-full transition-all cursor-pointer",
                    cityBrandFilter === brand
                      ? "bg-ink text-surface font-semibold"
                      : "bg-hover text-muted hover:text-ink",
                  )}
                >
                  {brand === "all" ? "Всі бренди" : brand}
                </button>
              ))}
            </div>
          </div>

          {/* Таблиця зведеного рейтингу моделей */}
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Зведена статистика телефонів у місті
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  Скільки пристроїв кожної моделі було продано, відремонтовано та оснащено аксесуарами
                </p>
              </div>
              <span className="text-xs tabular font-medium text-muted bg-hover px-2.5 py-1 rounded-[var(--radius-sm)]">
                {filteredCityModels.length} моделей
              </span>
            </div>

            {filteredCityModels.length === 0 ? (
              <p className="text-sm text-muted py-10 text-center">
                За вказаними критеріями моделей не знайдено
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted">
                      <th className="pb-2.5 font-medium w-10">#</th>
                      <th className="pb-2.5 font-medium">Модель смартфона</th>
                      <th className="pb-2.5 font-medium text-center">📱 Продано</th>
                      <th className="pb-2.5 font-medium text-center"><span className="inline-flex items-center gap-1"><IconRepair size={14} />Ремонти</span></th>
                      <th className="pb-2.5 font-medium text-center">🛡️ Скло</th>
                      <th className="pb-2.5 font-medium text-center">🛍️ Чохли</th>
                      <th className="pb-2.5 font-medium text-right">🔥 Разом</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredCityModels.map((m, idx) => {
                      const pct = Math.round((m.totalCount / maxCityCount) * 100);

                      return (
                        <tr key={m.model} className="hover:bg-hover/40 transition-colors">
                          <td className="py-3 text-xs text-faint tabular">{idx + 1}</td>
                          <td className="py-3 pr-3">
                            <div className="flex items-center gap-2">
                              <p className="font-semibold text-ink">{m.model}</p>
                              <span className="text-[10px] font-medium bg-hover text-muted px-1.5 py-0.5 rounded">
                                {m.brand}
                              </span>
                            </div>
                            <div className="w-36 mt-1.5">
                              <Meter value={pct} tone="accent" size="xs" />
                            </div>
                          </td>

                          {/* Продано */}
                          <td className="py-3 text-center">
                            {m.soldDevicesCount > 0 ? (
                              <span className="inline-block rounded-md bg-info/10 text-info font-semibold px-2 py-0.5 text-xs tabular">
                                {m.soldDevicesCount} шт
                              </span>
                            ) : (
                              <span className="text-faint text-xs">—</span>
                            )}
                          </td>

                          {/* Ремонти */}
                          <td className="py-3 text-center">
                            {m.repairsCount > 0 ? (
                              <span className="inline-block rounded-md bg-warning/10 text-warning font-semibold px-2 py-0.5 text-xs tabular">
                                {m.repairsCount}
                              </span>
                            ) : (
                              <span className="text-faint text-xs">—</span>
                            )}
                          </td>

                          {/* Скло */}
                          <td className="py-3 text-center">
                            {m.screenProtectorsCount > 0 ? (
                              <span className="inline-block rounded-md bg-accent/10 text-accent-ink font-semibold px-2 py-0.5 text-xs tabular">
                                {m.screenProtectorsCount} шт
                              </span>
                            ) : (
                              <span className="text-faint text-xs">—</span>
                            )}
                          </td>

                          {/* Чохли */}
                          <td className="py-3 text-center">
                            {m.casesCount > 0 ? (
                              <span className="inline-block rounded-md bg-hover text-ink font-semibold px-2 py-0.5 text-xs tabular">
                                {m.casesCount} шт
                              </span>
                            ) : (
                              <span className="text-faint text-xs">—</span>
                            )}
                          </td>

                          {/* Разом */}
                          <td className="py-3 text-right">
                            <span className="font-display font-bold text-sm text-ink tabular">
                              {m.totalCount}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Вкладка "📱 Телефони" ─────────────────────────────────────────── */}
      {tab === "devices" && (
        <div className="space-y-5">
          {/* Графік по ціновим сегментам у темній темі головного дашборду */}
          <div className="rounded-[var(--radius-xl)] border border-inverse-border bg-inverse-surface p-5 md:p-6 text-inverse-ink shadow-lg">
            {/* Шапка графіка */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base">📱</span>
                  <h3 className="text-sm font-semibold tracking-tight text-white">
                    Продажі по цінових сегментах
                  </h3>
                </div>
                <p className="text-xs text-inverse-muted mt-0.5">
                  Клікніть на картку бюджету нижче, щоб розгорнути кожен телефон окремо
                </p>
              </div>

              {totalDevicesCount > 0 && (
                <div className="flex items-center gap-3 bg-white/5 border border-white/10 px-3 py-1.5 rounded-lg text-xs">
                  <span className="tabular font-semibold text-accent-on-inverse">
                    {totalDevicesCount} {pluralUk(totalDevicesCount, "телефон", "телефони", "телефонів")}
                  </span>
                  <span className="text-white/20">|</span>
                  <span className="tabular text-white/90 font-medium">
                    {uah(totalDevicesRevenue)}
                  </span>
                </div>
              )}
            </div>

            {totalDevicesCount === 0 ? (
              <p className="text-sm text-inverse-muted py-12 text-center">
                Телефонів не продано за цей період
              </p>
            ) : (
              <>
                {/* Графік у стилі ProfitChart */}
                <div className="h-44 w-full mt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={data.devicesByPriceBucket}
                      margin={{ top: 12, right: 16, bottom: 0, left: 16 }}
                      onClick={(state) => {
                        const clickedLabel = state?.activeLabel as string | undefined;
                        if (clickedLabel) {
                          setSelectedBucket((prev) => (prev === clickedLabel ? null : clickedLabel));
                        }
                      }}
                      style={{ cursor: "pointer" }}
                    >
                      <defs>
                        <linearGradient id="segment-fill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--color-accent-on-inverse)" stopOpacity={0.4} />
                          <stop offset="100%" stopColor="var(--color-accent-on-inverse)" stopOpacity={0.02} />
                        </linearGradient>

                        <filter id="segment-neon" x="-10%" y="-25%" width="120%" height="150%">
                          <feGaussianBlur stdDeviation="4" />
                        </filter>
                      </defs>

                      <CartesianGrid
                        vertical={false}
                        stroke="var(--color-inverse-border)"
                        strokeDasharray="2 4"
                      />

                      <XAxis
                        dataKey="bucket"
                        stroke="var(--color-inverse-muted)"
                        tick={{ fill: "var(--color-inverse-muted)", fontSize: 11 }}
                        tickLine={false}
                        axisLine={{ stroke: "var(--color-inverse-border)" }}
                      />

                      <YAxis hide />

                      <Tooltip
                        content={<SegmentTooltip />}
                        cursor={{ stroke: "var(--color-inverse-muted)", strokeWidth: 1 }}
                        animationDuration={120}
                      />

                      <Line
                        type="monotone"
                        dataKey="count"
                        stroke="var(--color-accent-on-inverse)"
                        strokeWidth={3}
                        strokeLinecap="round"
                        dot={false}
                        activeDot={false}
                        isAnimationActive={false}
                        style={{ filter: "url(#segment-neon)" }}
                      />

                      <Area
                        type="monotone"
                        dataKey="count"
                        stroke="var(--color-accent-on-inverse)"
                        strokeWidth={2}
                        fill="url(#segment-fill)"
                        dot={{
                          r: 4,
                          fill: "var(--color-accent-on-inverse)",
                          stroke: "var(--color-inverse-surface)",
                          strokeWidth: 2,
                        }}
                        activeDot={{
                          r: 6,
                          fill: "var(--color-accent-on-inverse)",
                          stroke: "var(--color-inverse-surface)",
                          strokeWidth: 2,
                        }}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                {/* ── Клікабельні блоки цінових сегментів ── */}
                <div className="mt-5 grid grid-cols-2 gap-2.5 md:grid-cols-4">
                  {data.devicesByPriceBucket.map((b) => {
                    const isSelected = selectedBucket === b.bucket;
                    const pct =
                      totalDevicesCount > 0
                        ? Math.round((b.count / totalDevicesCount) * 100)
                        : 0;
                    const barPct = Math.round((b.count / maxBucketCount) * 100);

                    return (
                      <button
                        key={b.bucket}
                        type="button"
                        onClick={() => setSelectedBucket(isSelected ? null : b.bucket)}
                        className={cn(
                          "group relative rounded-[var(--radius-lg)] p-3.5 text-left transition-all duration-200 cursor-pointer border",
                          isSelected
                            ? "bg-inverse-elevated border-[var(--color-accent-on-inverse)] shadow-lg shadow-black/40 ring-2 ring-[var(--color-accent-on-inverse)]/50 scale-[1.02]"
                            : "bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20",
                        )}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-xs font-medium text-inverse-muted leading-tight truncate">
                            {b.bucket}
                          </p>
                          {isSelected && (
                            <span className="inline-block h-2 w-2 rounded-full bg-[var(--color-accent-on-inverse)] animate-pulse" />
                          )}
                        </div>

                        <div className="flex items-baseline justify-between mt-2">
                          <p className="font-display text-2xl font-bold tabular text-white">
                            {b.count}
                            <span className="text-xs font-normal text-inverse-muted ml-1">шт</span>
                          </p>
                          <span className="text-xs tabular text-accent-on-inverse font-semibold">
                            {pct}%
                          </span>
                        </div>

                        <p className="text-xs text-inverse-muted tabular mt-0.5">
                          {uah(b.revenue)}
                        </p>

                        <div className="w-full bg-white/10 h-1 rounded-full overflow-hidden mt-2.5">
                          <div
                            className="bg-[var(--color-accent-on-inverse)] h-full transition-all duration-500 rounded-full"
                            style={{ width: `${Math.max(barPct, 2)}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between mt-2 text-[11px] font-medium">
                          <span
                            className={cn(
                              "transition-colors",
                              isSelected
                                ? "text-accent-on-inverse"
                                : "text-inverse-muted group-hover:text-white",
                            )}
                          >
                            {isSelected ? "▲ Сховати" : "▼ Розгорнути"}
                          </span>
                          <span className="text-white/40 tabular">
                            {b.items.length} поз.
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* ── Детальний список проданих телефонів в обраному сегменті ── */}
          {activeBucketData && (
            <div className="card p-5 border-2 border-accent/40 bg-accent/[0.02] animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3 mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-ink">
                      📱 Телефони в сегменті: <span className="text-accent-ink">{activeBucketData.bucket}</span>
                    </span>
                    <span className="text-xs tabular font-medium text-muted bg-hover px-2 py-0.5 rounded-[var(--radius-sm)]">
                      {activeBucketData.items.length} {pluralUk(activeBucketData.items.length, "шт", "шт", "шт")}
                    </span>
                  </div>
                  <p className="text-xs text-muted mt-0.5">
                    Кожен конкретний проданий телефон з точною вартістю
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold tabular text-ink">
                    Разом: {uah(activeBucketData.revenue)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedBucket(null)}
                    className="text-xs text-muted hover:text-ink px-2.5 py-1 rounded-md bg-hover hover:bg-border transition cursor-pointer"
                  >
                    ✕ Закрити зріз
                  </button>
                </div>
              </div>

              {activeBucketData.items.length === 0 ? (
                <p className="text-sm text-muted py-6 text-center">
                  У цьому сегменті не знайдено проданих телефонів за період
                </p>
              ) : (
                <div className="overflow-y-auto max-h-[380px] divide-y divide-border -mr-2 pr-2">
                  {activeBucketData.items.map((item, idx) => {
                    const formattedDate = item.date
                      ? format(parseISO(item.date), "d MMMM, HH:mm", { locale: uk })
                      : null;

                    return (
                      <div
                        key={`${item.id}-${idx}`}
                        className="py-3 flex items-center justify-between gap-4 hover:bg-hover/50 px-2 rounded-lg transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xs tabular font-medium text-faint w-6 shrink-0">
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ink truncate leading-tight">
                              {item.name}
                            </p>
                            {formattedDate && (
                              <p className="text-xs text-muted mt-0.5">
                                Продано: {formattedDate}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0 flex items-center gap-3">
                          {item.quantity > 1 && (
                            <span className="text-xs text-muted tabular">
                              {item.quantity} шт ×
                            </span>
                          )}
                          <span className="inline-block rounded-md bg-accent/10 text-accent-ink font-bold text-sm px-2.5 py-1 tabular">
                            {uah(item.price)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Таблиця всіх моделей */}
          <ListCard
            title="Зріз по всіх моделях телефонів"
            subtitle="Згруповано за моделлю та пам'яттю за весь обраний період"
            count={data.deviceModelsSold.length}
            empty="За цей період телефонів не продано"
          >
            {data.deviceModelsSold.map((m, i) => (
              <ModelRow
                key={`${m.brand}-${m.model}-${m.storage}`}
                item={m}
                maxCount={maxModelCount}
                rank={i + 1}
              />
            ))}
          </ListCard>
        </div>
      )}

      {/* ── Вкладка "🛍️ Аксесуари" ────────────────────────────────────────── */}
      {tab === "accessories" && (
        <ListCard
          title="Статистика продажів аксесуарів"
          subtitle="Усі позиції, відсортовані по кількості"
          count={data.accessoriesByQty.length}
          empty="Аксесуарів не продано за цей період"
        >
          {data.accessoriesByQty.map((a, i) => (
            <AccessoryRow
              key={a.id}
              item={a}
              maxQty={maxAccQty}
              rank={i + 1}
            />
          ))}
        </ListCard>
      )}

      {/* ── Вкладка "🛒 До закупки" ───────────────────────────────────────── */}
      {tab === "purchase" && (
        <div className="space-y-4">
          <div className="rounded-[var(--radius-md)] bg-info/8 border border-info/20 px-4 py-3 text-sm text-info">
            <span className="font-semibold">Аналіз для закупки чохлів і стікол</span>
            <span className="text-info/80">
              {" "}— що продавалось і які телефони зараз у ремонті (потенційні клієнти під чохли).
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <ListCard
              title="Чохли — продажі"
              subtitle='Аксесуари type="case"'
              count={data.casesSold.length}
              empty="Чохлів не продано за цей період"
            >
              {data.casesSold.map((a, i) => (
                <AccessoryRow
                  key={a.id}
                  item={a}
                  maxQty={data.casesSold[0]?.qty ?? 1}
                  rank={i + 1}
                />
              ))}
            </ListCard>

            <ListCard
              title="Захисні стікла — продажі"
              subtitle='Аксесуари type="screen_protector"'
              count={data.screenProtectorsSold.length}
              empty="Захисних стікол не продано за цей період"
            >
              {data.screenProtectorsSold.map((a, i) => (
                <AccessoryRow
                  key={a.id}
                  item={a}
                  maxQty={data.screenProtectorsSold[0]?.qty ?? 1}
                  rank={i + 1}
                />
              ))}
            </ListCard>
          </div>

          <ListCard
            title="Телефони в активних ремонтах"
            subtitle="Клієнти, яким може знадобитись чохол або стікло після ремонту"
            count={data.repairsByModel.length}
            empty="Активних ремонтів немає"
          >
            {data.repairsByModel.map((r, i) => (
              <RepairRow
                key={r.device_name}
                item={r}
                maxCount={maxRepairCount}
                rank={i + 1}
              />
            ))}
          </ListCard>
        </div>
      )}
    </div>
  );
}
