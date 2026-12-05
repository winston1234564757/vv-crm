import { IconPlus, IconSearch } from "@/components/icons";
import { accessoryType, optionsOf } from "@/lib/domain-labels";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import { CatalogItem } from "./pos-types";
import type { POSCatalogEntry, POSCategoryFilter } from "./usePOSCatalog";

interface POSCatalogProps {
  activeMobileTab: "catalog" | "cart";
  activeCategory: POSCategoryFilter;
  setActiveCategory: (category: POSCategoryFilter) => void;
  activeAccessoryCategory: string;
  setActiveAccessoryCategory: (cat: string) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  counts: Record<POSCategoryFilter, number>;
  filteredCatalogEntries: POSCatalogEntry[];
  addToCart: (item: CatalogItem, type: "device" | "accessory" | "part" | "service") => void;
}

const CATEGORY_TABS: {
  id: POSCategoryFilter;
  label: string;
  dotClass: string;
  activeClass: string;
  countActiveClass: string;
  countIdleClass: string;
}[] = [
  {
    id: "all",
    label: "Усі",
    dotClass: "bg-ink",
    activeClass: "border-ink bg-ink text-inverse-ink shadow-xs",
    countActiveClass: "bg-inverse-elevated text-inverse-ink",
    countIdleClass: "bg-hover text-muted",
  },
  {
    id: "accessory",
    label: "Аксесуари",
    dotClass: "bg-accent",
    activeClass: "border-accent bg-accent text-on-accent shadow-xs",
    countActiveClass: "bg-on-accent/20 text-on-accent",
    countIdleClass: "bg-accent-subtle text-accent-ink",
  },
  {
    id: "service",
    label: "Послуги",
    dotClass: "bg-success",
    activeClass: "border-success bg-success text-on-accent shadow-xs",
    countActiveClass: "bg-on-accent/20 text-on-accent",
    countIdleClass: "bg-success-subtle text-success",
  },
  {
    id: "device",
    label: "Техніка",
    dotClass: "bg-info",
    activeClass: "border-info bg-info text-on-accent shadow-xs",
    countActiveClass: "bg-on-accent/20 text-on-accent",
    countIdleClass: "bg-info-subtle text-info",
  },
  {
    id: "part",
    label: "Запчастини",
    dotClass: "bg-warning",
    activeClass: "border-warning bg-warning text-on-accent shadow-xs",
    countActiveClass: "bg-on-accent/20 text-on-accent",
    countIdleClass: "bg-warning-subtle text-warning",
  },
];

const TYPE_STYLE: Record<
  POSCatalogEntry["itemType"],
  {
    label: string;
    badgeClass: string;
    hoverBorderClass: string;
    actionIdleClass: string;
    actionHoverClass: string;
  }
> = {
  accessory: {
    label: "Аксесуар",
    badgeClass: "bg-accent-subtle text-accent-ink",
    hoverBorderClass: "hover:border-accent/60",
    actionIdleClass: "bg-accent-subtle text-accent-ink",
    actionHoverClass: "group-hover:bg-accent group-hover:text-on-accent",
  },
  service: {
    label: "Послуга",
    badgeClass: "bg-success-subtle text-success",
    hoverBorderClass: "hover:border-success/60",
    actionIdleClass: "bg-success-subtle text-success",
    actionHoverClass: "group-hover:bg-success group-hover:text-on-accent",
  },
  device: {
    label: "Техніка",
    badgeClass: "bg-info-subtle text-info",
    hoverBorderClass: "hover:border-info/60",
    actionIdleClass: "bg-info-subtle text-info",
    actionHoverClass: "group-hover:bg-info group-hover:text-on-accent",
  },
  part: {
    label: "Деталь",
    badgeClass: "bg-warning-subtle text-warning",
    hoverBorderClass: "hover:border-warning/60",
    actionIdleClass: "bg-warning-subtle text-warning",
    actionHoverClass: "group-hover:bg-warning group-hover:text-on-accent",
  },
};

export function POSCatalog({
  activeMobileTab,
  activeCategory,
  setActiveCategory,
  activeAccessoryCategory,
  setActiveAccessoryCategory,
  searchQuery,
  setSearchQuery,
  counts,
  filteredCatalogEntries,
  addToCart,
}: POSCatalogProps) {
  return (
    <div
      className={cn(
        activeMobileTab === "catalog" ? "flex" : "hidden lg:flex",
        "w-full lg:w-[58%] xl:w-[60%] flex-col gap-3.5",
      )}
    >
      {/* ── Верхня панель керування вітриною: Пошук + Вкладки категорій ── */}
      <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-4 space-y-3.5">
        {/* Наскрізний пошук */}
        <div className="relative flex items-center">
          <span className="pointer-events-none absolute left-3.5 text-muted">
            <IconSearch size={18} />
          </span>
          <input
            type="text"
            placeholder="Пошук за назвою, моделлю, IMEI або SKU по всіх категоріях..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-11 w-full rounded-[var(--radius-md)] border border-border bg-elevated pl-10.5 pr-28 text-sm font-medium text-ink placeholder:font-normal placeholder:text-muted outline-none transition-colors focus:border-accent focus:bg-surface"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 rounded-[var(--radius-sm)] bg-hover px-2.5 py-1 text-xs font-semibold text-muted hover:text-ink transition-colors cursor-pointer"
            >
              Очистити
            </button>
          ) : (
            <span className="pointer-events-none absolute right-3.5 rounded-[var(--radius-xs)] bg-hover px-2 py-0.5 text-xs font-medium tabular text-muted">
              {filteredCatalogEntries.length}{" "}
              {pluralUk(filteredCatalogEntries.length, "позиція", "позиції", "позицій")}
            </span>
          )}
        </div>

        {/* Сегментовані вкладки категорій з кольоровим кодуванням */}
        <div
          role="tablist"
          aria-label="Категорії вітрини POS"
          className="flex flex-wrap items-center gap-2"
        >
          {CATEGORY_TABS.map((tab) => {
            const isSelected = activeCategory === tab.id;
            const count = counts[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveCategory(tab.id)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-[var(--radius-md)] border px-3.5 py-2 text-sm font-semibold transition-all cursor-pointer",
                  isSelected
                    ? tab.activeClass
                    : "border-border bg-elevated text-ink hover:border-border-strong hover:bg-hover",
                )}
              >
                {!isSelected && (
                  <span
                    aria-hidden="true"
                    className={cn("size-2 rounded-full shrink-0", tab.dotClass)}
                  />
                )}
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "rounded-[var(--radius-xs)] px-1.5 py-0.5 text-xs font-semibold tabular",
                    isSelected ? tab.countActiveClass : tab.countIdleClass,
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Підкатегорії для вкладки «Аксесуари» */}
        {activeCategory === "accessory" && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
            {[{ value: "all", label: "Усі типи" }, ...optionsOf(accessoryType)].map((sub) => {
              const active = activeAccessoryCategory === sub.value;
              return (
                <button
                  key={sub.value}
                  type="button"
                  onClick={() => setActiveAccessoryCategory(sub.value)}
                  className={cn(
                    "rounded-[var(--radius-md)] border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                    active
                      ? "border-accent bg-accent text-on-accent shadow-xs"
                      : "border-border bg-elevated text-muted hover:border-accent/40 hover:bg-accent-subtle hover:text-accent-ink",
                  )}
                >
                  {sub.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Сітка великих читабельних карток (2 колонки) ── */}
      {filteredCatalogEntries.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-dashed border-border bg-surface py-16 px-4 text-center">
          <p className="text-base font-semibold text-ink">Нічого не знайдено</p>
          <p className="mt-1 text-sm text-muted">
            Спробуй інший запит або перемкни вкладку категорії вище
          </p>
          {(searchQuery || activeCategory !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setActiveCategory("all");
                setActiveAccessoryCategory("all");
              }}
              className="mt-3.5 rounded-[var(--radius-md)] border border-border bg-elevated px-3.5 py-2 text-xs font-semibold text-ink hover:bg-hover transition-colors cursor-pointer"
            >
              Скинути фільтри
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 max-h-[calc(100vh-14.5rem)] overflow-y-auto pr-1 pb-3">
          {filteredCatalogEntries.map((entry) => {
            const style = TYPE_STYLE[entry.itemType];
            const lowStock =
              entry.stock !== null && entry.stock <= 2 && entry.itemType !== "device";

            return (
              <button
                key={entry.key}
                type="button"
                onClick={() => addToCart(entry.item, entry.itemType)}
                className={cn(
                  "btn-press group flex flex-col justify-between gap-3.5 rounded-[var(--radius-lg)] border p-4 text-left transition-all duration-150 cursor-pointer",
                  entry.inCartQty > 0
                    ? "border-accent bg-accent-subtle/40 shadow-xs"
                    : cn(
                        "border-border bg-surface hover:bg-elevated hover:shadow-xs",
                        style.hoverBorderClass,
                      ),
                )}
              >
                {/* Верхній рядок: Семантичний бейдж категорії + Залишок / У кошику */}
                <div className="flex items-center justify-between gap-2 w-full">
                  <span
                    className={cn(
                      "rounded-[var(--radius-xs)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider",
                      style.badgeClass,
                    )}
                  >
                    {style.label}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {entry.inCartQty > 0 && (
                      <span className="rounded-[var(--radius-xs)] bg-accent px-2 py-0.5 text-xs font-semibold tabular text-on-accent">
                        У кошику ×{entry.inCartQty}
                      </span>
                    )}
                    {entry.stock !== null && entry.itemType !== "device" && (
                      <span
                        className={cn(
                          "rounded-[var(--radius-xs)] px-2 py-0.5 text-xs font-semibold tabular",
                          lowStock
                            ? "bg-warning-subtle text-warning"
                            : "bg-success-subtle text-success",
                        )}
                      >
                        {entry.stock} шт
                      </span>
                    )}
                  </div>
                </div>

                {/* Середній рядок: Фото (56×56, якщо є) + Велика назва + IMEI/SKU */}
                <div className="flex items-start gap-3.5 w-full min-w-0">
                  {entry.photoUrl && (
                    <img
                      src={entry.photoUrl}
                      alt={entry.displayName}
                      className="size-14 shrink-0 rounded-[var(--radius-md)] border border-border object-cover bg-elevated"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p
                      title={entry.displayName}
                      className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink group-hover:text-accent-ink transition-colors"
                    >
                      {entry.displayName}
                    </p>
                    {entry.imei && (
                      <p className="mt-1 truncate font-mono text-xs text-muted">
                        IMEI: {entry.imei}
                      </p>
                    )}
                    {entry.sku && (
                      <p className="mt-1 truncate font-mono text-xs text-muted">
                        SKU: {entry.sku}
                      </p>
                    )}
                  </div>
                </div>

                {/* Нижній рядок: Велика ціна + Кольорова кнопка додавання */}
                <div className="flex items-center justify-between gap-3 border-t border-border-subtle pt-3 w-full">
                  <span className="font-display text-lg font-bold tabular text-ink">
                    {uah(entry.price)}
                  </span>

                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-[var(--radius-md)] px-3.5 py-1.5 text-xs font-semibold transition-colors",
                      style.actionIdleClass,
                      style.actionHoverClass,
                    )}
                  >
                    <IconPlus size={14} />
                    Додати
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
