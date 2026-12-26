"use client";

import { Pagination, usePagination } from "@/components/ui/Pagination";
import { Badge } from "@/components/ui/Badge";
import { Fragment, useMemo, useState } from "react";
import { IconSearch, IconEdit, IconDelete, IconWarning, IconPlus, IconEye } from "@/components/icons";
import { Camera, ImageOff } from "lucide-react";
import { deleteAccessory } from "@/lib/actions/accessories";
import Drawer from "@/components/ui/Drawer";
import { AccessoryForm } from "@/components/forms/AccessoryForm";
import { AccessoryDetailView } from "@/components/AccessoryDetailView";
import { InlineError } from "@/components/ui/InlineError";
import {
  PurchaseStockModal,
  WriteOffStockModal,
  AdjustStockModal,
  type SafeOption,
  type StockMoveTarget,
} from "@/components/accessories/StockMoveModals";
import type { SaleWithDetails } from "@/lib/data-sales";
import { accessoryType, labelOf } from "@/lib/domain-labels";
import { computeAccessorySalesStats, isChargerCableKit } from "@/lib/accessories-specs";
import { pluralUk } from "@/lib/utils/plural";
import { cn } from "@/lib/utils/cn";
import {
  AccessoriesSpecsMatrix,
  matchesSpecMatrixFilter,
  resolveAccessorySpecs,
  type SpecMatrixFilter,
} from "./AccessoriesSpecsMatrix";

type AccessoryRow = {
  id: string;
  type: string;
  name: string;
  price: number;
  cost_price: number;
  stock: number;
  min_stock: number;
  description: string | null;
  is_visible: boolean;
  warranty_months?: number;
  source?: string | null;
  barcode?: string | null;
  warehouse_location?: string | null;
  photo_urls?: string[] | null;
  supplier_sku?: string | null;
  purchase_ordered_at?: string | null;
  created_at?: string | null;
  compatible_model?: string | null;
  connector_in?: string | null;
  connector_out?: string | null;
  ports_count?: number | null;
  power_watts?: number | null;
};

type SortCol = "name" | "type" | "price" | "cost_price" | "stock" | "sold" | "min_stock" | "status" | "date";
type SortDir = "asc" | "desc";
type SortState = { col: SortCol; dir: SortDir };

/**
 * День приходу партії. Групуємо саме за днем, а не за міткою часу: одна
 * поставка заводиться кількома хвилинами, і посекундна точність розсипала б
 * її на десятки «партій».
 */
function intakeDay(a: AccessoryRow): string {
  return a.created_at ? a.created_at.slice(0, 10) : "";
}

function intakeLabel(day: string): string {
  if (!day) return "Дата невідома";
  const [y, m, d] = day.split("-");
  return `${d}.${m}.${y}`;
}

/* «Усі» плюс усі категорії словника — раніше список був набраний руками, і
   «Інше» в нього не потрапило: аксесуари цієї категорії не показувалися в
   жодному фільтрі, крім «Усі». */
const TYPE_FILTERS = ["all", ...Object.keys(accessoryType)];

interface BatchTotals {
  positions: number;
  units: number;
  cost: number;
}

function BatchHeading({ day, totals }: { day: string; totals?: BatchTotals }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="text-sm font-semibold text-text-primary">{intakeLabel(day)}</span>
      {totals && (
        <span className="text-xs text-text-secondary">
          {totals.positions} поз. · {totals.units} шт · {totals.cost.toLocaleString()} грн закупки
        </span>
      )}
    </div>
  );
}

/* Компонент-заголовок колонки з індикатором сортування */
function SortTh({
  col,
  label,
  sort,
  onToggle,
  className = "",
}: {
  col: SortCol;
  label: string;
  sort: SortState;
  onToggle: (col: SortCol) => void;
  className?: string;
}) {
  const active = sort.col === col;
  return (
    <th
      className={`pb-2 pr-4 select-none cursor-pointer group ${className}`}
      onClick={() => onToggle(col)}
    >
      <span className="inline-flex items-center gap-1 transition-colors group-hover:text-text-primary">
        {label}
        <span className={`text-[10px] transition-opacity ${active ? "opacity-100" : "opacity-0 group-hover:opacity-40"}`}>
          {active ? (sort.dir === "asc" ? "↑" : "↓") : "↕"}
        </span>
      </span>
    </th>
  );
}

type PhotoFilter = "all" | "with_photo" | "no_photo";

function getAccessoryPhotoCount(a: AccessoryRow): number {
  if (!Array.isArray(a.photo_urls)) return 0;
  return a.photo_urls.filter((url) => typeof url === "string" && url.trim().length > 0).length;
}

function PhotoStatusBadge({ count }: { count: number }) {
  if (count > 0) {
    return (
      <Badge
        tone="success"
        title={`Завантажено фото: ${count}`}
        className="px-2 py-0 text-[11px]"
      >
        <Camera size={11} />
        Фото ({count})
      </Badge>
    );
  }
  return (
    <Badge
      tone="warning"
      title="Фото відсутнє"
      className="px-2 py-0 text-[11px]"
    >
      <ImageOff size={11} />
      Без фото
    </Badge>
  );
}

export function AccessoriesTable({
  accessories,
  sales = [],
  safes = [],
  registers = [],
}: {
  accessories: AccessoryRow[];
  sales?: SaleWithDetails[];
  safes?: SafeOption[];
  registers?: SafeOption[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [photoFilter, setPhotoFilter] = useState<PhotoFilter>("all");
  const [specFilter, setSpecFilter] = useState<SpecMatrixFilter | null>(null);
  const [sort, setSort] = useState<SortState>({ col: "name", dir: "asc" });
  const [selectedAccessory, setSelectedAccessory] = useState<AccessoryRow | null>(null);
  const [isEditingAccessory, setIsEditingAccessory] = useState(false);
  const [error, setError] = useState("");

  /* Рух складу — одним станом на обидві модалки: відкрити їх одночасно по
     різних позиціях неможливо, тож два окремі стани лише дозволили б
     неможливе. */
  const [move, setMove] = useState<{ kind: "purchase" | "write_off" | "adjust"; item: StockMoveTarget } | null>(
    null,
  );

  function toggleSort(col: SortCol) {
    setSort((prev) =>
      prev.col === col
        ? { col, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { col, dir: "asc" }
    );
  }

  async function handleDelete(id: string) {
    if (!confirm("Видалити цей аксесуар?")) return;
    const res = await deleteAccessory(id);
    if (!res.success) setError(res.error ?? "");
  }

  const { byAccessoryId, glassModelSummaries, totalGlassSoldAllTime } = useMemo(
    () => computeAccessorySalesStats(accessories, sales),
    [accessories, sales],
  );

  const stockByType = useMemo(() => {
    const map = new Map<
      string,
      { units: number; positions: number; lowStock: number; outOfStock: number; costValue: number }
    >();
    for (const key of Object.keys(accessoryType)) {
      map.set(key, { units: 0, positions: 0, lowStock: 0, outOfStock: 0, costValue: 0 });
    }
    let totalUnits = 0;
    let totalPositions = 0;
    for (const a of accessories) {
      const qty = Number(a.stock) || 0;
      const min = Number(a.min_stock) || 0;
      const cost = Number(a.cost_price) || 0;
      totalUnits += qty;
      totalPositions += 1;
      const bucket = map.get(a.type) ?? {
        units: 0,
        positions: 0,
        lowStock: 0,
        outOfStock: 0,
        costValue: 0,
      };
      bucket.units += qty;
      bucket.positions += 1;
      bucket.costValue += qty * cost;
      if (qty === 0) bucket.outOfStock += 1;
      else if (qty <= min) bucket.lowStock += 1;
      map.set(a.type, bucket);
    }
    return { map, totalUnits, totalPositions };
  }, [accessories]);

  const getSoldCount = (a: AccessoryRow) => {
    const stat = byAccessoryId.get(a.id);
    if (!stat) return 0;
    return a.type === "screen_protector" ? stat.modelSold : stat.directSold;
  };

  const photoCounts = useMemo(() => {
    let withPhoto = 0;
    let withoutPhoto = 0;
    for (const a of accessories) {
      if (getAccessoryPhotoCount(a) > 0) withPhoto += 1;
      else withoutPhoto += 1;
    }
    return { withPhoto, withoutPhoto };
  }, [accessories]);

  const filtered = accessories.filter((a) => {
    if (filter !== "all" && a.type !== filter) return false;
    if (photoFilter === "with_photo" && getAccessoryPhotoCount(a) === 0) return false;
    if (photoFilter === "no_photo" && getAccessoryPhotoCount(a) > 0) return false;
    if (!matchesSpecMatrixFilter(a, specFilter, getSoldCount(a))) return false;
    if (!query) return true;
    return a.name.toLowerCase().includes(query.toLowerCase());
  });

  /* Сортування по обраній колонці */
  const sorted = [...filtered].sort((a, b) => {
    const dir = sort.dir === "asc" ? 1 : -1;
    switch (sort.col) {
      case "name":       return dir * a.name.localeCompare(b.name);
      case "type":       return dir * a.type.localeCompare(b.type);
      case "price":      return dir * (a.price - b.price);
      case "cost_price": return dir * (a.cost_price - b.cost_price);
      case "stock":      return dir * (a.stock - b.stock);
      case "sold":       return dir * (getSoldCount(a) - getSoldCount(b));
      case "min_stock":  return dir * (a.min_stock - b.min_stock);
      case "status": {
        // 0=відсутні, 1=мало, 2=є
        const rank = (x: AccessoryRow) => x.stock === 0 ? 0 : x.stock <= x.min_stock ? 1 : 2;
        return dir * (rank(a) - rank(b));
      }
      case "date":
        return dir * (intakeDay(b).localeCompare(intakeDay(a)) || a.name.localeCompare(b.name));
      default: return 0;
    }
  });

  const pager = usePagination(sorted, {
    resetKey: `${query}|${filter}|${photoFilter}|${specFilter?.label ?? ""}|${sort.col}|${sort.dir}`,
  });

  /* Підсумки рахуємо по всьому відфільтрованому набору, а не по сторінці:
     партія майже завжди більша за сторінку, і «12 позицій» замість «41»
     ввело б в оману саме там, де цифра й потрібна. */
  const batchTotals = new Map<string, { positions: number; units: number; cost: number }>();
  for (const a of sorted) {
    const day = intakeDay(a);
    const t = batchTotals.get(day) ?? { positions: 0, units: 0, cost: 0 };
    t.positions += 1;
    t.units += a.stock;
    t.cost += a.stock * a.cost_price;
    batchTotals.set(day, t);
  }

  /* Групування по даті — активне лише коли sort.col === "date" */
  const dayHeadIds = new Set<string>();
  if (sort.col === "date") {
    let prev: string | null = null;
    for (const a of pager.pageItems) {
      const day = intakeDay(a);
      if (day !== prev) dayHeadIds.add(a.id);
      prev = day;
    }
  }

  return (
    <>
      <InlineError message={error} onClose={() => setError("")} />

      {/* Чітка кількість по запасу всіх типів аксесуарів */}
      <div className="mb-5 rounded-[var(--radius-lg)] border border-border bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold tracking-tight text-ink">
              Запас по всіх типах аксесуарів
            </h3>
            <p className="text-xs text-muted">
              Разом на складі:{" "}
              <span className="font-semibold tabular text-ink">
                {stockByType.totalUnits.toLocaleString()} шт
              </span>{" "}
              ({stockByType.totalPositions}{" "}
              {pluralUk(stockByType.totalPositions, "позиція", "позиції", "позицій")})
            </p>
          </div>
          {filter !== "all" && (
            <button
              type="button"
              onClick={() => {
                setFilter("all");
                setSpecFilter(null);
              }}
              className="rounded-[var(--radius-md)] border border-border bg-elevated px-2.5 py-1 text-xs font-medium text-muted hover:text-ink transition-colors cursor-pointer"
            >
              Показати всі типи
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {Object.keys(accessoryType).map((typeKey) => {
            const stat = stockByType.map.get(typeKey) ?? {
              units: 0,
              positions: 0,
              lowStock: 0,
              outOfStock: 0,
              costValue: 0,
            };
            const isActive = filter === typeKey;
            const alertCount = stat.outOfStock + stat.lowStock;
            return (
              <button
                key={typeKey}
                type="button"
                onClick={() => {
                  const next = isActive ? "all" : typeKey;
                  setFilter(next);
                  if (specFilter && next !== "all" && next !== specFilter.category) {
                    setSpecFilter(null);
                  }
                }}
                className={cn(
                  "flex flex-col justify-between rounded-[var(--radius-md)] border p-3 text-left transition-colors cursor-pointer",
                  isActive
                    ? "border-accent bg-accent-subtle"
                    : "border-border bg-elevated hover:border-border-strong",
                )}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span
                    className={cn(
                      "text-xs font-medium leading-tight",
                      isActive ? "text-accent-ink" : "text-muted",
                    )}
                  >
                    {labelOf(accessoryType, typeKey).label}
                  </span>
                  {alertCount > 0 && (
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular",
                        stat.outOfStock > 0
                          ? "bg-danger-subtle text-danger-ink"
                          : "bg-warning-subtle text-warning-ink",
                      )}
                      title={`Нульовий залишок: ${stat.outOfStock}, малий залишок: ${stat.lowStock}`}
                    >
                      {alertCount} мал.
                    </span>
                  )}
                </div>

                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span
                    className={cn(
                      "text-lg font-bold tracking-tight tabular",
                      stat.units === 0 ? "text-muted" : "text-ink",
                    )}
                  >
                    {stat.units.toLocaleString()} шт
                  </span>
                  <span className="text-[11px] tabular text-muted">
                    {stat.positions} поз.
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mb-5">
        <AccessoriesSpecsMatrix
          accessories={accessories}
          glassModelSummaries={glassModelSummaries}
          totalGlassSoldAllTime={totalGlassSoldAllTime}
          activeCategoryFilter={filter}
          specFilter={specFilter}
          onSelectSpecFilter={(next) => {
            setSpecFilter(next);
            if (next) setFilter(next.category);
          }}
        />
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:w-72 shrink-0">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary">
              <IconSearch />
            </span>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Пошук за назвою..."
              className="w-full rounded-xl border border-warm-border bg-warm-surface pl-9 pr-4 py-2.5 text-sm text-text-primary placeholder-iris/50 outline-none transition-colors focus:border-violet/40"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-text-secondary mr-1">Фото:</span>
            {(
              [
                { id: "all", label: "Усі", count: accessories.length },
                { id: "with_photo", label: "З фото", count: photoCounts.withPhoto },
                { id: "no_photo", label: "Без фото", count: photoCounts.withoutPhoto },
              ] as const
            ).map((item) => {
              const active = photoFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPhotoFilter(item.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                    active
                      ? item.id === "no_photo"
                        ? "bg-amber-600 text-white"
                        : "bg-violet text-white"
                      : "bg-violet/5 text-text-secondary hover:bg-violet/10 hover:text-text-primary",
                  )}
                >
                  <span>{item.label}</span>
                  <span className={cn("tabular text-[11px]", active ? "text-white/80" : "text-text-secondary/70")}>
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex gap-1.5 flex-wrap">
          {TYPE_FILTERS.map((f) => {
            const units =
              f === "all"
                ? stockByType.totalUnits
                : (stockByType.map.get(f)?.units ?? 0);
            return (
              <button
                key={f}
                onClick={() => {
                  setFilter(f);
                  if (specFilter && f !== "all" && f !== specFilter.category) {
                    setSpecFilter(null);
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${filter === f ? "bg-violet text-white" : "bg-violet/5 text-text-secondary hover:bg-violet/10 hover:text-text-primary"}`}
              >
                <span>{f === "all" ? "Усі" : labelOf(accessoryType, f).label}</span>
                <span
                  className={`tabular text-[11px] ${filter === f ? "text-white/80" : "text-text-secondary/70"}`}
                >
                  {units.toLocaleString()} шт
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4">
        {/* Мобільні картки аксесуарів */}
        <div className="grid grid-cols-1 gap-3 md:hidden">
          {filtered.length === 0 ? (
            <p className="py-12 text-center text-sm text-text-secondary">Нічого не знайдено</p>
          ) : (
            pager.pageItems.map((a) => {
              const isLow = a.stock <= a.min_stock;
              const isOut = a.stock === 0;
              return (
                <div key={a.id} className="flex flex-col gap-3">
                {dayHeadIds.has(a.id) && (
                  <div className="border-t border-warm-border pt-3 first:border-t-0 first:pt-0">
                    <BatchHeading day={intakeDay(a)} totals={batchTotals.get(intakeDay(a))} />
                  </div>
                )}
                <div
                  onClick={() => { setSelectedAccessory(a); setIsEditingAccessory(false); }}
                  className="rounded-2xl border border-warm-border p-4 bg-surface shadow-sm flex flex-col gap-2.5 transition-colors hover:border-border-strong cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="font-bold text-sm text-text-primary">{a.name}</h4>
                        <PhotoStatusBadge count={getAccessoryPhotoCount(a)} />
                        {a.is_visible && (
                          <Badge tone="accent" title="Опубліковано на онлайн-вітрині /shop" className="px-2 py-0 text-[11px]">
                            <IconEye size={12} />
                            Вітрина
                          </Badge>
                        )}
                      </div>
                      {a.description && (
                        <p className="text-[10px] text-text-secondary mt-0.5 line-clamp-1">{a.description}</p>
                      )}
                    </div>
                    <span className="text-[10px] bg-iris/5 px-2 py-0.5 rounded font-medium text-text-secondary">
                      {labelOf(accessoryType, a.type).label}
                    </span>
                  </div>

                  <div className="text-xs text-text-secondary flex justify-between border-t border-border pt-2.5">
                    <span>Ціна:</span>
                    <span className="text-text-primary font-bold">{a.price.toLocaleString()} грн</span>
                  </div>

                  <div className="text-xs text-text-secondary flex justify-between">
                    <span>Собівартість:</span>
                    <span className="text-text-primary font-medium">{a.cost_price.toLocaleString()} грн</span>
                  </div>

                  <div className="text-xs text-text-secondary flex justify-between">
                    <span>Продано за весь час:</span>
                    <span className="font-bold tabular text-success">{getSoldCount(a)} шт</span>
                  </div>

                  <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs">
                    <div className="flex items-center gap-1">
                      <span>Запас:</span>
                      <span className={`font-bold ${isOut ? "text-rose" : isLow ? "text-warning" : "text-cyan"}`}>
                        {a.stock} шт
                      </span>
                      <span className="text-text-secondary text-[10px]">(мін {a.min_stock})</span>
                      {isLow && <span className="inline-flex items-center text-rose"><IconWarning size={12} /></span>}
                    </div>
                    <div>
                      {isOut ? (
                        <span className="rounded-lg px-2.5 py-0.5 text-[11px] font-medium" style={{ background: "color-mix(in oklch, var(--color-rose) 18%, transparent)", color: "var(--color-rose)" }}>Немає</span>
                      ) : isLow ? (
                        <span className="inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-[11px] font-medium" style={{ background: "color-mix(in oklch, var(--color-amber) 18%, transparent)", color: "var(--color-amber)" }}>Мало</span>
                      ) : (
                        <span className="rounded-lg px-2.5 py-0.5 text-[11px] font-medium" style={{ background: "color-mix(in oklch, var(--color-cyan) 18%, transparent)", color: "var(--color-cyan)" }}>В наявності</span>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 border-t border-border pt-2.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => setMove({ kind: "purchase", item: a })}
                      className="flex h-8 px-2.5 items-center justify-center rounded-xl bg-cyan/5 hover:bg-cyan/10 text-cyan text-xs font-semibold gap-1 transition-colors cursor-pointer"
                    >
                      <IconPlus size={14} />
                      <span>Закупити</span>
                    </button>
                    <button
                      title="Коригування без оплати"
                      onClick={() => setMove({ kind: "adjust", item: a })}
                      className="flex h-8 px-2.5 items-center justify-center rounded-xl bg-amber/5 hover:bg-amber/10 text-amber text-xs font-semibold gap-1 transition-colors cursor-pointer"
                    >
                      <span className="text-sm leading-none">≡</span>
                      <span>Коригувати</span>
                    </button>
                    <button
                      onClick={() => { setSelectedAccessory(a); setIsEditingAccessory(true); }}
                      className="flex h-8 px-2.5 items-center justify-center rounded-xl bg-violet/5 hover:bg-violet/10 text-violet text-xs font-semibold gap-1 transition-colors cursor-pointer"
                    >
                      <IconEdit size={14} />
                      <span>Редагувати</span>
                    </button>
                    <button
                      onClick={() => handleDelete(a.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose/5 hover:bg-rose/10 text-rose transition-colors cursor-pointer"
                    >
                      <IconDelete size={14} />
                    </button>
                  </div>
                </div>
                </div>
              );
            })
          )}
        </div>

        {/* Десктопна таблиця */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-iris/10 text-left text-xs font-medium text-text-secondary">
                <SortTh col="name"       label="Назва"        sort={sort} onToggle={toggleSort} />
                <SortTh col="type"       label="Тип"          sort={sort} onToggle={toggleSort} />
                <SortTh col="price"      label="Ціна"         sort={sort} onToggle={toggleSort} className="text-right" />
                <SortTh col="cost_price" label="Собівартість" sort={sort} onToggle={toggleSort} className="text-right" />
                <SortTh col="stock"      label="Запас"        sort={sort} onToggle={toggleSort} className="text-right" />
                <SortTh col="sold"       label="Продано"      sort={sort} onToggle={toggleSort} className="text-right" />
                <SortTh col="min_stock"  label="Мін."         sort={sort} onToggle={toggleSort} className="text-right" />
                <SortTh col="status"     label="Статус"       sort={sort} onToggle={toggleSort} className="text-right" />
                <SortTh col="date"       label="Дата"         sort={sort} onToggle={toggleSort} className="text-right" />
                <th className="pb-2 text-right">Дії</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-sm text-text-secondary">Нічого не знайдено</td>
                </tr>
              ) : (
                pager.pageItems.map((a) => {
                  const stat = byAccessoryId.get(a.id);
                  const soldAllTime = getSoldCount(a);
                  return (
                  <Fragment key={a.id}>
                  {dayHeadIds.has(a.id) && (
                    <tr>
                      <td colSpan={10} className="pt-5 pb-2">
                        <BatchHeading day={intakeDay(a)} totals={batchTotals.get(intakeDay(a))} />
                      </td>
                    </tr>
                  )}
                  <tr
                    
                    onClick={() => { setSelectedAccessory(a); setIsEditingAccessory(false); }}
                    className="border-b border-iris/5 text-text-primary transition-colors hover:bg-violet/[0.02] cursor-pointer"
                  >
                    <td className="py-3 pr-4 font-medium">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{a.name}</span>
                        <PhotoStatusBadge count={getAccessoryPhotoCount(a)} />
                        {a.is_visible && (
                          <Badge tone="accent" title="Опубліковано на онлайн-вітрині /shop" className="px-2 py-0 text-[11px]">
                            <IconEye size={12} />
                            Вітрина
                          </Badge>
                        )}
                      </div>
                      {a.type === "screen_protector" && stat?.glassInfo && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded bg-elevated border border-border px-1.5 py-0.5 font-semibold text-ink">
                            Модель: {stat.glassInfo.modelLabel}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-semibold tabular ${
                              soldAllTime > 0
                                ? "bg-success-subtle text-success"
                                : "bg-hover text-muted"
                            }`}
                          >
                            Продано за весь час: {soldAllTime} шт
                          </span>
                        </div>
                      )}
                      {(a.type === "cable" || a.type === "charger" || a.type === "powerbank") && (() => {
                        const s = resolveAccessorySpecs(a);
                        const isKit = isChargerCableKit(a.type, a.name);
                        if (!s.connector_in && !s.connector_out && !s.power_watts && !isKit) return null;
                        return (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                            {(s.connector_in || s.connector_out) && (
                              <span className="rounded bg-accent-subtle px-1.5 py-0.5 font-semibold text-accent-ink">
                                {s.connector_in ?? "?"} → {s.connector_out ?? "?"}
                              </span>
                            )}
                            {s.ports_count && (a.type === "charger" || a.type === "powerbank") && (
                              <span className="rounded bg-info-subtle px-1.5 py-0.5 font-semibold tabular text-info">
                                {s.ports_count} {s.ports_count === 1 ? "порт" : "порти"}
                              </span>
                            )}
                            {s.power_watts && (
                              <span className="rounded bg-success-subtle px-1.5 py-0.5 font-semibold tabular text-success">
                                {s.power_watts}W
                              </span>
                            )}
                            {isKit && (
                              <span className="rounded bg-warning-subtle px-1.5 py-0.5 font-semibold text-warning">
                                Комплект
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-3 pr-4 text-text-secondary text-xs">{labelOf(accessoryType, a.type).label}</td>
                    <td className="py-3 pr-4 text-right">{a.price.toLocaleString()} грн</td>
                    <td className="py-3 pr-4 text-right text-text-secondary">{a.cost_price.toLocaleString()} грн</td>
                    <td className="py-3 pr-4 text-right font-medium tabular">{a.stock}</td>
                    <td className="py-3 pr-4 text-right">
                      {soldAllTime > 0 ? (
                        <span className="inline-flex items-center rounded-md bg-success-subtle px-2 py-0.5 text-xs font-bold tabular text-success">
                          {soldAllTime} шт
                        </span>
                      ) : (
                        <span className="text-xs tabular text-muted">0</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-right text-text-secondary text-xs">{a.min_stock}</td>
                    <td className="py-3 pr-4 text-right">
                      {a.stock === 0 ? (
                        <span className="rounded-lg px-2.5 py-0.5 text-[11px] font-medium" style={{ background: "color-mix(in oklch, var(--color-rose) 18%, transparent)", color: "var(--color-rose)" }}>Немає</span>
                      ) : a.stock <= a.min_stock ? (
                        <span className="inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-[11px] font-medium" style={{ background: "color-mix(in oklch, var(--color-amber) 18%, transparent)", color: "var(--color-amber)" }}>
                          <IconWarning size={12} />
                          Мало: {a.stock} шт
                        </span>
                      ) : (
                        <span className="rounded-lg px-2.5 py-0.5 text-[11px] font-medium" style={{ background: "color-mix(in oklch, var(--color-cyan) 18%, transparent)", color: "var(--color-cyan)" }}>{a.stock} шт</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-right text-text-muted text-xs">
                      {a.created_at ? intakeLabel(intakeDay(a)) : "—"}
                    </td>
                    <td className="py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          title="Закупити"
                          aria-label={`Закупити ${a.name}`}
                          onClick={(e) => { e.stopPropagation(); setMove({ kind: "purchase", item: a }); }}
                          className="btn-press flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-cyan/5 hover:text-cyan"
                        >
                          <IconPlus />
                        </button>
                        <button
                          title="Коригування без оплати"
                          aria-label={`Коригувати ${a.name}`}
                          onClick={(e) => { e.stopPropagation(); setMove({ kind: "adjust", item: a }); }}
                          className="btn-press flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-amber/5 hover:text-amber"
                        >
                          <span className="text-base leading-none font-medium">≡</span>
                        </button>
                        <button title="Редагувати" aria-label={`Редагувати ${a.name}`} onClick={(e) => { e.stopPropagation(); setSelectedAccessory(a); setIsEditingAccessory(true); }} className="btn-press flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-violet/5 hover:text-violet">
                          <IconEdit />
                        </button>
                        <button onClick={(e) => { e.stopPropagation(); handleDelete(a.id); }} className="btn-press flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-rose/5 hover:text-rose">
                          <IconDelete />
                        </button>
                      </div>
                    </td>
                  </tr>
                  </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          page={pager.page}
          pageCount={pager.pageCount}
          total={pager.total}
          start={pager.start}
          shown={pager.pageItems.length}
          pageSize={pager.pageSize}
          onPageChange={pager.setPage}
          onPageSizeChange={pager.setPageSize}
          itemLabel="аксесуарів"
        />
      </div>

      <Drawer 
        isOpen={!!selectedAccessory} 
        onClose={() => { setSelectedAccessory(null); setIsEditingAccessory(false); }} 
        title={isEditingAccessory ? "Редагувати аксесуар" : "Деталі аксесуару"}
      >
        {selectedAccessory && (
          isEditingAccessory ? (
            <AccessoryForm 
              onSuccess={() => { setSelectedAccessory(null); setIsEditingAccessory(false); }} 
              accessory={selectedAccessory} 
              safes={safes}
              registers={registers}
            />
          ) : (
            <AccessoryDetailView
              accessory={selectedAccessory}
              onEdit={() => setIsEditingAccessory(true)}
              onClose={() => setSelectedAccessory(null)}
              onPurchase={() => setMove({ kind: "purchase", item: selectedAccessory })}
              onWriteOff={() => setMove({ kind: "write_off", item: selectedAccessory })}
              onAdjust={() => setMove({ kind: "adjust", item: selectedAccessory })}
              sales={sales.filter(s => s.items.some(item => item.item_type === "accessory" && item.item_id === selectedAccessory.id))}
            />
          )
        )}
      </Drawer>

      {/* Модалка стоїть ПОЗА шухлядою навмисно: її відкривають і з рядка
          таблиці, і зсередини деталей. Вкладена в шухляду, вона зникала б
          разом із нею й не працювала б із таблиці зовсім. */}
      {move?.kind === "purchase" && (
        <PurchaseStockModal
          key={`purchase-${move.item.id}`}
          item={move.item}
          safes={safes}
          registers={registers}
          onClose={() => setMove(null)}
        />
      )}
      {move?.kind === "write_off" && (
        <WriteOffStockModal
          key={`write-off-${move.item.id}`}
          item={move.item}
          onClose={() => setMove(null)}
        />
      )}
      {move?.kind === "adjust" && (
        <AdjustStockModal
          key={`adjust-${move.item.id}`}
          item={move.item}
          onClose={() => setMove(null)}
        />
      )}
    </>
  );
}

