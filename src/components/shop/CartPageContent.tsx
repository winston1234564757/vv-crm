"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  IconAccessory,
  IconCheck,
  IconDelete,
  IconDevice,
  IconPlus,
  IconPurchase,
  IconTruck,
} from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import {
  PricingBreakdownRows,
  PromoCodeControl,
  useIsClient,
} from "@/components/shop/StorefrontFormShared";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { StorefrontTaskPage } from "./StorefrontTaskPage";
import type { CartItem } from "@/lib/shop-cart";
import { selectCartCrossSell } from "@/lib/shop-cross-sell";
import { isWithinScheduleWindow, pickBestBundleRule } from "@/lib/shop-pricing";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import type {
  CartBundleLineDiscount,
  FreeShippingProgress,
  PublicShopAccessory,
  PublicShopBundleRule,
} from "@/types/shop";

function IconMinus({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <line
        x1="3"
        y1="8"
        x2="13"
        y2="8"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function findBestBundleRuleForAccessory(
  accessory: PublicShopAccessory,
  deviceItems: ReadonlyArray<CartItem>,
  activeBundles: ReadonlyArray<PublicShopBundleRule>,
): PublicShopBundleRule | null {
  if (deviceItems.length === 0 || activeBundles.length === 0) return null;

  const matching = activeBundles.filter((rule) => {
    const targetType: string | null = rule.target_accessory_type;
    const matchesAccessory = targetType === null || targetType === accessory.type;
    if (!matchesAccessory) return false;

    if (rule.trigger_device_type === null) return true;
    return deviceItems.some((dev) => dev.category_type === rule.trigger_device_type);
  });

  return pickBestBundleRule(matching);
}

function formatBundleBadgeLabel(rule: PublicShopBundleRule): string {
  const valueLabel =
    rule.discount_type === "percent"
      ? `-${rule.discount_value}%`
      : `-${uah(rule.discount_value)}`;
  return `${valueLabel} у комплекті з пристроєм`;
}

function FreeShippingBanner({
  progress,
}: {
  progress: FreeShippingProgress;
}) {
  const clampedPercent = Math.min(100, Math.max(0, progress.percent));

  if (progress.unlocked) {
    return (
      <div className="rounded-[var(--radius-lg)] border border-success/30 bg-success-subtle p-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-success">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success text-on-accent">
            <IconCheck size={12} />
          </span>
          <span>Безкоштовна доставка Новою Поштою розблокована</span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={100}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Прогрес до безкоштовної доставки Новою Поштою"
          className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-success/20"
        >
          <div className="h-full w-full rounded-full bg-success" />
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-3">
      <div className="flex items-center gap-2 text-xs text-ink">
        <IconTruck size={15} className="shrink-0 text-accent-ink" />
        <span>
          До безкоштовної доставки НП залишилось{" "}
          <strong className="font-semibold tabular-nums">
            {uah(progress.remaining)}
          </strong>
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={clampedPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Прогрес до безкоштовної доставки Новою Поштою"
        className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-hover"
      >
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
          style={{ width: `${clampedPercent}%` }}
        />
      </div>
    </div>
  );
}

function CartItemThumbnail({ item }: { item: CartItem }) {
  const [failed, setFailed] = useState(false);

  if (!item.photo_url || failed) {
    return (
      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-border-subtle bg-bg text-faint sm:h-18 sm:w-18">
        {item.item_type === "device" ? (
          <IconDevice size={22} />
        ) : (
          <IconAccessory size={22} />
        )}
      </div>
    );
  }

  return (
    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[var(--radius-md)] border border-border-subtle bg-bg sm:h-18 sm:w-18">
      <Image
        src={item.photo_url}
        alt={item.title}
        fill
        sizes="72px"
        className="object-cover"
        onError={() => setFailed(true)}
      />
    </div>
  );
}

function CrossSellRow({
  accessory,
  bundleRule,
  onAdd,
  onNavigate,
}: {
  accessory: PublicShopAccessory;
  bundleRule: PublicShopBundleRule | null;
  onAdd: (acc: PublicShopAccessory) => void;
  onNavigate: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const photo = accessory.photo_urls[0] ?? null;

  return (
    <li className="flex items-center gap-3 rounded-[var(--radius-lg)] border border-border-subtle bg-surface p-2.5">
      <Link
        href={`/shop/accessory/${accessory.id}`}
        onClick={onNavigate}
        className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-sm)] border border-border-subtle bg-bg text-faint"
      >
        {photo && !failed ? (
          <Image
            src={photo}
            alt={accessory.name}
            fill
            sizes="48px"
            className="object-cover"
            onError={() => setFailed(true)}
          />
        ) : (
          <IconAccessory size={18} />
        )}
      </Link>

      <div className="min-w-0 flex-1">
        <Link
          href={`/shop/accessory/${accessory.id}`}
          onClick={onNavigate}
          className="line-clamp-1 text-xs font-semibold text-ink transition-colors hover:text-accent-ink"
        >
          {accessory.name}
        </Link>

        {bundleRule && (
          <div className="mt-1">
            <Badge tone="success" className="px-2 py-0.5 text-[11px] font-semibold">
              {formatBundleBadgeLabel(bundleRule)}
            </Badge>
          </div>
        )}

        <p className="mt-1 text-xs font-bold text-ink tabular-nums">
          {uah(accessory.price)}
          {accessory.compatible_model ? (
            <span className="ml-1.5 font-normal text-muted">
              · {accessory.compatible_model}
            </span>
          ) : null}
        </p>
      </div>

      <Button
        variant="secondary"
        size="sm"
        onClick={() => onAdd(accessory)}
        leadingIcon={<IconPlus size={13} />}
        className="h-10 shrink-0 px-3.5"
      >
        Додати
      </Button>
    </li>
  );
}

interface CartItemRowProps {
  item: CartItem;
  bundleLineDiscount: CartBundleLineDiscount | undefined;
  onUpdateQty: (
    itemType: CartItem["item_type"],
    itemId: string,
    nextQty: number,
  ) => void;
  onRemove: (itemType: CartItem["item_type"], itemId: string) => void;
  onNavigate: () => void;
}

function CartItemRow({
  item,
  bundleLineDiscount,
  onUpdateQty,
  onRemove,
  onNavigate,
}: CartItemRowProps) {
  const isAtStockLimit = item.quantity >= item.max_quantity;
  const rawLineTotal = item.price * item.quantity;
  const lineDiscountAmount =
    bundleLineDiscount && bundleLineDiscount.totalDiscount > 0
      ? Math.min(rawLineTotal, bundleLineDiscount.totalDiscount)
      : 0;
  const netLineTotal = Math.max(0, rawLineTotal - lineDiscountAmount);
  const hasBundleDiscount =
    lineDiscountAmount > 0 &&
    bundleLineDiscount !== undefined &&
    bundleLineDiscount.discountedQty > 0;

  let bundleAdjustmentLabel: string | null = null;
  if (hasBundleDiscount && bundleLineDiscount) {
    const discountedQty = Math.min(bundleLineDiscount.discountedQty, item.quantity);
    const unitSavings = Math.round(lineDiscountAmount / discountedQty);
    const effectiveUnitPrice = Math.max(0, item.price - unitSavings);

    bundleAdjustmentLabel =
      discountedQty < item.quantity
        ? `${discountedQty} шт. по ${uah(effectiveUnitPrice)} замість ${uah(item.price)} · Комплект −${uah(lineDiscountAmount)} на аксесуар`
        : `${uah(effectiveUnitPrice)} замість ${uah(item.price)} · Комплект −${uah(unitSavings)} на аксесуар`;
  }

  const itemHref =
    item.item_type === "device"
      ? `/shop/device/${item.item_id}`
      : `/shop/accessory/${item.item_id}`;

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 24 }}
      transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
      className="flex gap-3 rounded-[var(--radius-lg)] border border-border bg-surface p-3 shadow-[0_1px_2px_oklch(0%_0_0/0.03)] sm:gap-3.5 sm:p-3.5"
    >
      <Link href={itemHref} onClick={onNavigate} className="shrink-0">
        <CartItemThumbnail item={item} />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              href={itemHref}
              onClick={onNavigate}
              className="line-clamp-2 text-sm font-semibold leading-snug text-ink transition-colors hover:text-accent-ink"
            >
              {item.title}
            </Link>
            {item.subtitle && (
              <p className="mt-0.5 line-clamp-1 text-xs text-muted">
                {item.subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => onRemove(item.item_type, item.item_id)}
            aria-label={`Видалити ${item.title}`}
            className="btn-press flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-faint transition-colors hover:bg-danger-subtle hover:text-danger sm:h-8 sm:w-8"
          >
            <IconDelete size={15} />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          {item.item_type === "device" ? (
            <Badge tone="accent">1 шт. (унікальний)</Badge>
          ) : (
            <div className="flex items-center gap-2">
              <div
                className="inline-flex items-center rounded-[var(--radius-sm)] border border-border bg-bg p-0.5"
                role="group"
                aria-label={`Кількість: ${item.title}`}
              >
                <button
                  type="button"
                  onClick={() =>
                    onUpdateQty(item.item_type, item.item_id, item.quantity - 1)
                  }
                  aria-label={`Зменшити кількість ${item.title}`}
                  className="btn-press flex h-10 w-10 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-ink transition-colors hover:bg-hover sm:h-8 sm:w-8"
                >
                  <IconMinus size={13} />
                </button>
                <span className="min-w-11 px-1.5 text-center text-xs font-medium text-ink tabular-nums">
                  {item.quantity} {pluralUk(item.quantity, "шт", "шт", "шт")}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateQty(item.item_type, item.item_id, item.quantity + 1)
                  }
                  disabled={isAtStockLimit}
                  aria-label={`Збільшити кількість ${item.title}`}
                  title={
                    isAtStockLimit
                      ? `Максимально доступно: ${item.max_quantity} ${pluralUk(item.max_quantity, "шт", "шт", "шт")}`
                      : undefined
                  }
                  className="btn-press flex h-10 w-10 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-ink transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent sm:h-8 sm:w-8"
                >
                  <IconPlus size={13} />
                </button>
              </div>

              {isAtStockLimit && (
                <span className="text-[11px] text-muted tabular-nums">
                  макс. {item.max_quantity}{" "}
                  {pluralUk(item.max_quantity, "шт", "шт", "шт")}
                </span>
              )}
            </div>
          )}

          <div className="text-right">
            <div className="flex items-baseline justify-end gap-1.5">
              {hasBundleDiscount && (
                <span className="text-xs text-faint line-through tabular-nums">
                  {uah(rawLineTotal)}
                </span>
              )}
              <p
                className={cn(
                  "text-sm font-semibold tabular-nums",
                  hasBundleDiscount ? "text-success" : "text-ink",
                )}
              >
                {uah(netLineTotal)}
              </p>
            </div>
            {item.item_type === "accessory" && item.quantity > 1 && (
              <p className="text-[11px] text-muted tabular-nums">
                {uah(item.price)} / шт.
              </p>
            )}
          </div>
        </div>

        {bundleAdjustmentLabel && (
          <p className="mt-2 rounded-[var(--radius-sm)] bg-success-subtle px-2.5 py-1 text-[11px] font-medium text-success tabular-nums">
            {bundleAdjustmentLabel}
          </p>
        )}
      </div>
    </motion.li>
  );
}

export function CartPageContent() {
  const isClient = useIsClient();
  const {
    items,
    totalItems,
    crossSellPool,
    bundles,
    freeShippingThreshold,
    appliedPromo,
    promoError,
    isApplyingPromo,
    applyPromoCode,
    clearPromoCode,
    pricingBreakdown,
    freeShippingProgress,
    closeCart,
    addAccessory,
    updateQty,
    removeItem,
    clearCart,
    openCheckout,
  } = useCart();


  const bundleDiscountByItemId = useMemo(() => {
    const map = new Map<string, CartBundleLineDiscount>();
    for (const lineDiscount of pricingBreakdown.bundleLineDiscounts) {
      map.set(lineDiscount.item_id, lineDiscount);
    }
    return map;
  }, [pricingBreakdown.bundleLineDiscounts]);

  const crossSellSuggestions = useMemo(() => {
    if (items.length === 0 || crossSellPool.length === 0) return [];

    const deviceItems = items.filter((item) => item.item_type === "device");
    const activeBundles = bundles.filter((rule) =>
      isWithinScheduleWindow(rule.starts_at, rule.ends_at),
    );

    if (deviceItems.length === 0 || activeBundles.length === 0) {
      return selectCartCrossSell(items, crossSellPool, 3).map((accessory) => ({
        accessory,
        bundleRule: null,
      }));
    }

    const cartAccessoryIds = new Set(
      items
        .filter((item) => item.item_type === "accessory")
        .map((item) => item.item_id),
    );

    const bundleEligiblePool = crossSellPool.filter(
      (acc) =>
        acc.stock > 0 &&
        acc.status === "active" &&
        !cartAccessoryIds.has(acc.id) &&
        findBestBundleRuleForAccessory(acc, deviceItems, activeBundles) !== null,
    );

    const prioritizedBundlePicks =
      bundleEligiblePool.length > 0
        ? selectCartCrossSell(items, bundleEligiblePool, 3)
        : [];
    const fallbackPicks = selectCartCrossSell(items, crossSellPool, 6);

    const merged: PublicShopAccessory[] = [];
    const seen = new Set<string>();

    for (const acc of [...prioritizedBundlePicks, ...fallbackPicks]) {
      if (seen.has(acc.id)) continue;
      seen.add(acc.id);
      merged.push(acc);
      if (merged.length >= 3) break;
    }

    return merged.map((accessory) => ({
      accessory,
      bundleRule: findBestBundleRuleForAccessory(
        accessory,
        deviceItems,
        activeBundles,
      ),
    }));
  }, [bundles, crossSellPool, items]);

  if (!isClient) return <StorefrontTaskPage title="Кошик" backHref="/shop/catalog" backLabel="Продовжити покупки" wide><p role="status">Завантажуємо кошик…</p></StorefrontTaskPage>;

  const itemsCountLabel = `${totalItems} ${pluralUk(
    totalItems,
    "товар",
    "товари",
    "товарів",
  )}`;
  const showFreeShippingBar =
    items.length > 0 &&
    freeShippingThreshold > 0 &&
    freeShippingProgress.enabled;

  return (
    <StorefrontTaskPage title="Кошик" backHref="/shop/catalog" backLabel="Продовжити покупки" wide headerBadge={totalItems > 0 ? <Badge tone="neutral">{itemsCountLabel}</Badge> : undefined}>
      {items.length > 0 && <div className="mb-3 flex justify-end"><Button variant="ghost" size="sm" onClick={clearCart}>Очистити кошик</Button></div>}
            {/* Body */}
            <div className="py-2">
              {items.length === 0 ? (
                <div className="flex h-full items-center justify-center">
                  <EmptyState
                    icon={<IconPurchase size={22} />}
                    title="Кошик порожній"
                    description="Додайте перевірений пристрій або аксесуари з каталогу, щоб оформити замовлення без передоплати."
                    action={
                      <Button variant="secondary" size="md" onClick={closeCart}>
                        Повернутися до каталогу
                      </Button>
                    }
                  />
                </div>
              ) : (
                <div className="space-y-5">
                  {showFreeShippingBar && (
                    <FreeShippingBanner progress={freeShippingProgress} />
                  )}

                  <ul className="flex flex-col gap-3">
                    <AnimatePresence mode="popLayout" initial={false}>
                      {items.map((item) => (
                        <CartItemRow
                          key={`${item.item_type}:${item.item_id}`}
                          item={item}
                          bundleLineDiscount={
                            item.item_type === "accessory"
                              ? bundleDiscountByItemId.get(item.item_id)
                              : undefined
                          }
                          onUpdateQty={updateQty}
                          onRemove={removeItem}
                          onNavigate={() => {}}
                        />
                      ))}
                    </AnimatePresence>
                  </ul>

                  {crossSellSuggestions.length > 0 && (
                    <section
                      aria-label="Рекомендовані аксесуари до замовлення"
                      className="border-t border-border-subtle pt-4"
                    >
                      <h3 className="mb-2.5 font-display text-sm font-bold text-[#0B1220]">
                        Доповніть замовлення
                      </h3>
                      <ul className="space-y-2">
                        {crossSellSuggestions.map(({ accessory, bundleRule }) => (
                          <CrossSellRow
                            key={accessory.id}
                            accessory={accessory}
                            bundleRule={bundleRule}
                            onAdd={(picked) => addAccessory(picked, 1)}
                            onNavigate={() => {}}
                          />
                        ))}
                      </ul>
                    </section>
                  )}

                  {/* Promo code & pricing breakdown inside scroll area */}
                  <section
                    aria-label="Промокод та підрахунок вартості"
                    className="space-y-4 border-t border-border-subtle pt-4"
                  >
                    <PromoCodeControl
                      appliedPromo={appliedPromo}
                      promoError={promoError}
                      isApplyingPromo={isApplyingPromo}
                      promoDiscount={pricingBreakdown.promoDiscount}
                      promoEligible={pricingBreakdown.promoEligible}
                      promoReason={pricingBreakdown.promoReason}
                      onApply={applyPromoCode}
                      onClear={clearPromoCode}
                    />

                    <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-3.5">
                      <PricingBreakdownRows
                        pricingBreakdown={pricingBreakdown}
                        appliedPromo={appliedPromo}
                        showTotalRow
                      />
                    </div>
                  </section>
                </div>
              )}
            </div>

            {/* Order total and checkout action in document flow */}
            {items.length > 0 && (
              <div className="shrink-0 border-t border-border bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
                <div className="mb-2.5 flex items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink">Разом</span>
                    {pricingBreakdown.totalDiscount > 0 && (
                      <Badge
                        tone="success"
                        className="px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                      >
                        Ви заощадили {uah(pricingBreakdown.totalDiscount)}
                      </Badge>
                    )}
                  </div>
                  <p className="font-display text-lg font-bold tracking-tight text-ink tabular-nums">
                    {uah(pricingBreakdown.finalTotal)}
                  </p>
                </div>

                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  onClick={openCheckout}
                  className="h-11"
                >
                  Оформити замовлення
                </Button>
              </div>
            )}
    </StorefrontTaskPage>
  );
}
