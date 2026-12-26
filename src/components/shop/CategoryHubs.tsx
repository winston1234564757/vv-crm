"use client";

import { MarketIcon } from "@/components/shop/MarketIcon";
import type { ReactNode } from "react";
import Link from "next/link";
import { IconCheck, IconChevron } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils/cn";
import { pluralUk } from "@/lib/utils/plural";
import type { ShopNavigationCategories } from "@/types/shop";

interface CategoryHubsProps {
  navCategories: ShopNavigationCategories;
}

const DEVICE_HUB_PLURALS: Record<string, string> = {
  phone: "Смартфони",
  tablet: "Планшети",
  laptop: "Ноутбуки",
  watch: "Годинники",
  smartwatch: "Смарт-годинники",
  audio: "Аудіо",
  other: "Інша техніка",
};

interface HubTile {
  key: string;
  label: string;
  countText: string;
  icon: ReactNode;
  iconClass: string;
  tileClass?: string;
  href?: string;
  onClick?: () => void;
}

/**
 * Compact responsive category & scenario jump tiles with live catalog counts
 * plus a slim trust anchor strip directly underneath.
 */
export function CategoryHubs({ navCategories }: CategoryHubsProps) {
  const { openTradeIn } = useCart();
  const { deviceTypes, totals } = navCategories;

  const tiles: HubTile[] = [];

  if (deviceTypes.length > 0) {
    for (const item of deviceTypes.slice(0, 3)) {
      tiles.push({
        key: `device:${item.key}`,
        label: DEVICE_HUB_PLURALS[item.key] ?? item.label,
        countText: `${item.count} ${pluralUk(
          item.count,
          "пристрій",
          "пристрої",
          "пристроїв",
        )}`,
        icon: <MarketIcon name="phone" size={18} />,
        iconClass: "bg-accent-subtle text-accent-ink",
        href: item.href,
      });
    }
  } else if (totals.devices > 0) {
    tiles.push({
      key: "devices:all",
      label: "Техніка",
      countText: `${totals.devices} ${pluralUk(
        totals.devices,
        "пристрій",
        "пристрої",
        "пристроїв",
      )}`,
      icon: <MarketIcon name="phone" size={18} />,
      iconClass: "bg-accent-subtle text-accent-ink",
      href: "/shop?tab=devices",
    });
  }

  tiles.push({
    key: "accessories",
    label: "Аксесуари",
    countText:
      totals.accessories > 0
        ? `${totals.accessories} ${pluralUk(
            totals.accessories,
            "позиція",
            "позиції",
            "позицій",
          )}`
        : "Каталог аксесуарів",
    icon: <MarketIcon name="accessory" size={18} />,
    iconClass: "bg-info-subtle text-info",
    href: "/shop?tab=accessories",
  });

  if (totals.discounted > 0) {
    tiles.push({
      key: "sale",
      label: "Знижки",
      countText: `${totals.discounted} ${pluralUk(
        totals.discounted,
        "пропозиція",
        "пропозиції",
        "пропозицій",
      )}`,
      icon: <MarketIcon name="offer" size={18} />,
      iconClass: "bg-danger-subtle text-danger",
      tileClass: "border-danger/20 hover:border-danger/45",
      href: "/shop?sale=1",
    });
  }

  tiles.push({
    key: "services",
    label: "Сервіс і ремонт",
    countText:
      totals.services > 0
        ? `${totals.services} ${pluralUk(
            totals.services,
            "послуга",
            "послуги",
            "послуг",
          )}`
        : "Діагностика та ремонт",
    icon: <MarketIcon name="repair" size={18} />,
    iconClass: "bg-success-subtle text-success",
    href: "/shop?tab=services",
  });

  tiles.push({
    key: "trade-in",
    label: "Trade-In оцінка",
    countText: "Обмін або викуп",
    icon: <MarketIcon name="trade" size={18} />,
    iconClass: "bg-warning-subtle text-warning",
    onClick: () => openTradeIn(),
  });

  const hasOddMobileCount = tiles.length % 2 === 1;

  return (
    <section aria-label="Швидкий перехід по категоріях" className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5 lg:grid-flow-col lg:auto-cols-fr">
        {tiles.map((tile, index) => {
          const isLastOddMobile = hasOddMobileCount && index === tiles.length - 1;
          const sharedClass = cn(
            "group btn-press flex min-h-[56px] w-full items-center gap-2.5 rounded-[var(--radius-lg)] border border-border bg-surface px-3 py-2.5 text-left transition-colors hover:border-border-strong hover:bg-hover",
            isLastOddMobile && "col-span-2 sm:col-span-1",
            tile.tileClass,
          );

          const inner = (
            <>
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] transition-transform duration-150 group-hover:scale-105",
                  tile.iconClass,
                )}
              >
                {tile.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-xs font-semibold text-ink sm:text-sm">
                  {tile.label}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-muted tabular-nums">
                  {tile.countText}
                </span>
              </span>
            </>
          );

          if (tile.href) {
            return (
              <Link key={tile.key} href={tile.href} className={sharedClass}>
                {inner}
              </Link>
            );
          }

          return (
            <button
              key={tile.key}
              type="button"
              onClick={tile.onClick}
              className={cn(sharedClass, "cursor-pointer")}
            >
              {inner}
            </button>
          );
        })}
      </div>

      <TrustStrip />
    </section>
  );
}

/**
 * Compact pre-catalog trust strip anchoring down to `#trust-standards`.
 */
export function TrustStrip() {
  return (
    <a
      href="/shop#trust-standards"
      className="group flex min-h-[44px] flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-[var(--radius-lg)] border border-border-subtle bg-surface px-3.5 py-2 text-xs text-muted transition-colors hover:border-border-strong hover:text-ink sm:px-4"
    >
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium">
        <span className="inline-flex items-center gap-1.5 text-ink">
          <span className="text-success">
            <IconCheck size={14} />
          </span>
          <span>Діагностика пристрою</span>
        </span>
        <span aria-hidden="true" className="text-border-strong">
          ·
        </span>
        <span>Гарантія магазину</span>
        <span aria-hidden="true" className="text-border-strong">
          ·
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MarketIcon name="delivery" size={14} className="text-accent-ink" />
          <span>Без передоплати</span>
        </span>
      </span>

      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-ink">
        <span>Як ми перевіряємо</span>
        <IconChevron
          size={12}
          className="transition-transform group-hover:translate-x-0.5"
        />
      </span>
    </a>
  );
}

/**
 * Post-catalog conversion strip for service bookings and Trade-In evaluations.
 */
export function ShopConversionStrip() {
  const { openTradeIn } = useCart();

  return (
    <section
      aria-label="Сервіс та Trade-In"
      className="rounded-[var(--radius-xl)] border border-border bg-surface p-4 sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-accent-ink">
            Сервіс і оновлення техніки
          </p>
          <h2 className="font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
            Потрібен ремонт або хочете обміняти свій пристрій?
          </h2>
          <p className="text-xs leading-relaxed text-muted sm:text-sm">
            Записуйтесь на діагностику у майстерню або оцініть поточний гаджет у
            Trade-In онлайн.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
          <Link
            href="/shop?tab=services#catalog"
            className="btn-press inline-flex h-11 items-center gap-2 rounded-[var(--radius-md)] border border-border-strong bg-surface px-4 text-xs font-medium text-ink transition-colors hover:bg-hover sm:text-sm"
          >
            <MarketIcon name="repair" size={16} className="text-accent-ink" />
            <span>Запис на ремонт / сервіс</span>
          </Link>

          <Button
            variant="primary"
            size="lg"
            onClick={() => openTradeIn()}
            leadingIcon={<MarketIcon name="trade" size={16} />}
            className="text-xs sm:text-sm"
          >
            Оцінити Trade-In
          </Button>
        </div>
      </div>
    </section>
  );
}
