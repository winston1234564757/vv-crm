"use client";

import { useMemo } from "react";
import Link from "next/link";
import { IconChevron } from "@/components/icons";
import { AccessoryCard } from "@/components/shop/AccessoryCard";
import { DeviceCard } from "@/components/shop/DeviceCard";
import { computeDiscountPercent } from "@/lib/shop-pricing";
import type { PublicShopAccessory, PublicShopDevice } from "@/types/shop";

const MAX_SHELF_ITEMS = 8;

export type MerchandisingItem =
  | { kind: "device"; item: PublicShopDevice }
  | { kind: "accessory"; item: PublicShopAccessory };

export interface MerchandisingShelvesSelection {
  hotDeals: MerchandisingItem[];
  featured: MerchandisingItem[];
}

function getMerchandisingKey(entry: MerchandisingItem): string {
  return `${entry.kind}:${entry.item.id}`;
}

function isDiscountedItem(entry: MerchandisingItem): boolean {
  const { price, old_price } = entry.item;
  return old_price !== null && old_price > price;
}

/**
 * Selects up to 8 Hot Deals (sorted by discount % desc, then price asc)
 * and up to 8 Featured items strictly deduplicated against Hot Deals.
 */
export function selectMerchandisingShelves(
  devices: ReadonlyArray<PublicShopDevice>,
  accessories: ReadonlyArray<PublicShopAccessory>,
): MerchandisingShelvesSelection {
  const allItems: MerchandisingItem[] = [
    ...devices.map((item): MerchandisingItem => ({ kind: "device", item })),
    ...accessories.map((item): MerchandisingItem => ({ kind: "accessory", item })),
  ];

  const hotDeals = allItems
    .filter(isDiscountedItem)
    .sort((a, b) => {
      const discountA = computeDiscountPercent(a.item.price, a.item.old_price);
      const discountB = computeDiscountPercent(b.item.price, b.item.old_price);
      if (discountB !== discountA) {
        return discountB - discountA;
      }
      return a.item.price - b.item.price;
    })
    .slice(0, MAX_SHELF_ITEMS);

  const hotDealKeys = new Set(hotDeals.map(getMerchandisingKey));

  const featured = allItems
    .filter(
      (entry) =>
        entry.item.is_featured === true &&
        !hotDealKeys.has(getMerchandisingKey(entry)),
    )
    .slice(0, MAX_SHELF_ITEMS);

  return { hotDeals, featured };
}

export interface MerchandisingShelfProps {
  title: string;
  subtitle?: string;
  viewAllHref?: string;
  viewAllLabel?: string;
  items: ReadonlyArray<MerchandisingItem>;
  headingId?: string;
}

/**
 * Reusable merchandising shelf: horizontal snap carousel on mobile,
 * 2/4-column grid on desktop. Renders nothing when `items` is empty.
 */
export function MerchandisingShelf({
  title,
  subtitle,
  viewAllHref,
  viewAllLabel = "Дивитись усі",
  items,
  headingId,
}: MerchandisingShelfProps) {
  if (items.length === 0) return null;

  return (
    <section aria-labelledby={headingId} aria-label={headingId ? undefined : title}>
      <div className="mb-3.5 flex items-end justify-between gap-3 sm:mb-4">
        <div className="min-w-0">
          <h2
            id={headingId}
            className="font-display text-lg font-bold tracking-tight text-ink sm:text-xl"
          >
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-muted sm:text-sm">{subtitle}</p>
          ) : null}
        </div>

        {viewAllHref ? (
          <Link
            href={viewAllHref}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-[var(--radius-md)] px-2 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-subtle sm:text-sm"
          >
            <span>{viewAllLabel}</span>
            <IconChevron size={13} />
          </Link>
        ) : null}
      </div>

      <div className="-mx-3.5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3.5 pb-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
        {items.map((entry) => (
          <div
            key={getMerchandisingKey(entry)}
            className="w-[72vw] max-w-[272px] shrink-0 snap-start sm:w-auto sm:max-w-none sm:snap-align-none"
          >
            {entry.kind === "device" ? (
              <DeviceCard device={entry.item} />
            ) : (
              <AccessoryCard accessory={entry.item} />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

interface MerchandisingShelvesProps {
  devices: PublicShopDevice[];
  accessories: PublicShopAccessory[];
}

/**
 * Renders "Гарячі пропозиції" and deduplicated "Рекомендовані" shelves.
 */
export function MerchandisingShelves({
  devices,
  accessories,
}: MerchandisingShelvesProps) {
  const { hotDeals, featured } = useMemo(
    () => selectMerchandisingShelves(devices, accessories),
    [devices, accessories],
  );

  if (hotDeals.length === 0 && featured.length === 0) {
    return null;
  }

  return (
    <div className="space-y-7 sm:space-y-9">
      <MerchandisingShelf
        headingId="shelf-hot-deals"
        title="Гарячі пропозиції"
        subtitle="Найкращі знижки на перевірену техніку та аксесуари"
        viewAllHref="/shop?sale=1"
        items={hotDeals}
      />

      <MerchandisingShelf
        headingId="shelf-featured"
        title="Рекомендовані"
        subtitle="Відібрані позиції за станом, комплектацією та ціною"
        viewAllHref="/shop#catalog"
        items={featured}
      />
    </div>
  );
}
