"use client";

import { careForItems } from "@/lib/care-request";
import { careAmount } from "@/lib/care-sale";
import { useCareRequests } from "./useCareRequests";
import { CartCareNote } from "./CareOptions";

import { MarketIcon } from "./MarketIcon";
import { useMemo, useState } from "react";
import { ShopImage as Image } from "./ShopImage";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import {
  IconCheck,
  IconDelete,
  IconPlus,
} from "@/components/icons";
import { accessoryToCartCandidate, reviewCart, type StockSnapshot } from "@/lib/shop-cart";
import { acceptCatalogPrices, useCart } from "@/components/shop/CartProvider";
import {
  PricingBreakdownRows,
  PromoCodeControl,
  useIsClient,
} from "@/components/shop/StorefrontFormShared";
import { Badge } from "@/components/ui/Badge";
import { StorefrontTaskPage } from "./StorefrontTaskPage";
import type { CartItem } from "@/lib/shop-cart";
import { diversePicks, recommendationLabel, selectCartCrossSell, type CompatibilityProfile } from "@/lib/shop-cross-sell";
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
      ? `−${rule.discount_value}%`
      : `−${uah(rule.discount_value)}`;
  return `${valueLabel} у комплекті`;
}

function FreeShippingBanner({
  progress,
}: {
  progress: FreeShippingProgress;
}) {
  const clampedPercent = Math.min(100, Math.max(0, progress.percent));

  if (progress.unlocked) {
    return (
      <div className="rounded-2xl border border-[#16A34A]/25 bg-[#F1F8DC] px-4 py-3.5">
        <div className="flex items-center gap-2.5 text-[13px] font-bold text-[#0B1220]">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#16A34A] text-white">
            <IconCheck size={12} />
          </span>
          <span>Доставку Новою поштою або по Березівці оплачує магазин</span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={100}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Прогрес до безкоштовної доставки Новою поштою або по Березівці"
          className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#16A34A]/20"
        >
          <div className="h-full w-full rounded-full bg-[#16A34A]" />
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#DDE4F0] bg-white px-4 py-3.5 shadow-[0_2px_10px_-6px_rgba(11,29,107,0.08)]">
      <div className="flex items-center gap-2.5 text-[13px] text-[#0B1220]">
        <span className="text-[#1338BE]">
          <MarketIcon name="delivery" size={16} />
        </span>
        <span>
          До безкоштовної доставки Новою поштою або по Березівці залишилось{" "}
          <strong className="font-bold text-[#1338BE] tabular-nums">
            {uah(progress.remaining)}
          </strong>
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={clampedPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Прогрес до безкоштовної доставки Новою поштою або по Березівці"
        className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EDF1FA]"
      >
        <div
          className="h-full rounded-full bg-[#1338BE] transition-[width] duration-300 ease-out"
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
      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-[#F6F8FC] text-[#64748B] ring-1 ring-[#0B1220]/6 sm:h-24 sm:w-24">
        {item.item_type === "device" ? (
          <MarketIcon name="phone" size={26} />
        ) : (
          <MarketIcon name="accessory" size={26} />
        )}
      </div>
    );
  }

  return (
    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#F6F8FC] ring-1 ring-[#0B1220]/6 sm:h-24 sm:w-24">
      <Image
        src={item.photo_url}
        alt={item.title}
        fill
        sizes="96px"
        className="object-contain"
        onError={() => setFailed(true)}
      />
    </div>
  );
}

function CrossSellCard({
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
  const publicItem = accessoryToCartCandidate(accessory);

  return (
    <li className="flex flex-col justify-between rounded-2xl border border-[#DDE4F0] bg-white p-3.5 shadow-[0_2px_10px_-6px_rgba(11,29,107,0.06)] transition-colors hover:border-[#1338BE]/35">
      <div className="flex items-start gap-3">
        <Link
          href={`/shop/accessory/${accessory.id}`}
          onClick={onNavigate}
          className="relative flex h-20 w-20 sm:h-16 sm:w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#F6F8FC] text-[#64748B] ring-1 ring-[#0B1220]/6"
        >
          {photo && !failed ? (
            <Image
              src={photo}
              alt={accessory.name}
              fill
              sizes="80px"
              className="object-contain"
              onError={() => setFailed(true)}
            />
          ) : (
            <MarketIcon name="accessory" size={20} />
          )}
        </Link>

        <div className="min-w-0 flex-1">
          <Link
            href={`/shop/accessory/${accessory.id}`}
            onClick={onNavigate}
            className="[overflow-wrap:anywhere] text-sm font-bold leading-snug text-[#0B1220] transition-colors hover:text-[#1338BE]"
          >
            {publicItem.title}
          </Link>
          <p className="mt-1 text-xs text-[#475569]">
            {["case", "screen_protector"].includes(accessory.type) ? publicItem.subtitle : recommendationLabel(accessory)}
          </p>
          {bundleRule ? (
            <span className="mt-1 inline-flex rounded-full bg-[#F1F8DC] px-2 py-0.5 text-[11px] font-bold text-[#0B1220] ring-1 ring-[#93C901]/40">
              {formatBundleBadgeLabel(bundleRule)}
            </span>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E6ECF5] pt-2.5">
        <span className="font-display text-[15px] font-extrabold text-[#0B1220] tabular-nums">
          {uah(accessory.price)}
        </span>

        <button
          type="button"
          onClick={() => onAdd(accessory)}
          className="btn-press inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-full bg-[#EEF3FF] px-3 py-1.5 text-[12px] font-bold text-[#1338BE] transition-colors hover:bg-[#1338BE] hover:text-white"
        >
          <IconPlus size={12} />
          <span>Додати</span>
        </button>
      </div>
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
        ? `${discountedQty} шт. по ${uah(effectiveUnitPrice)} замість ${uah(item.price)} · Комплект −${uah(lineDiscountAmount)}`
        : `${uah(effectiveUnitPrice)} замість ${uah(item.price)} · Комплект −${uah(unitSavings)}`;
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
      className="mm-bezel transition-shadow duration-200 hover:shadow-[0_10px_28px_-14px_rgba(11,29,107,0.18)]"
    >
      <div className="mm-bezel-core flex gap-3.5 p-3.5 sm:gap-5 sm:p-5">
        <Link href={itemHref} onClick={onNavigate} className="shrink-0">
          <CartItemThumbnail item={item} />
        </Link>

        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">


              <Link
                href={itemHref}
                onClick={onNavigate}
                className="[overflow-wrap:anywhere] font-display text-[15px] font-bold leading-snug text-[#0B1220] transition-colors hover:text-[#1338BE] sm:text-[17px]"
              >
                {item.title}
              </Link>
              {item.subtitle && (
                <p className="mt-1 [overflow-wrap:anywhere] text-xs font-medium text-[#475569] sm:text-[13px]">
                  {item.subtitle.replace(/Grade [A-D] \(([^)]+)\)/, "$1")}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onRemove(item.item_type, item.item_id)}
              aria-label={`Видалити ${item.title}`}
              className="btn-press flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#64748B] transition-colors hover:bg-[#FEE2E2] hover:text-[#DC2626]"
            >
              <IconDelete size={16} />
            </button>
          </div>

          {item.item_type === "device" && <CartCareNote id={item.item_id} />}
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-[#E6ECF5] pt-3">
            {item.max_quantity <= 0 ? (
              <span className="text-xs font-semibold text-red-700">Недоступно</span>
            ) : item.item_type === "device" ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A]">
                <IconCheck size={14} />
                <span>У наявності</span>
              </span>
            ) : (
              <div className="flex items-center gap-2.5">
                <div
                  className="inline-flex items-center rounded-full border border-[#DDE4F0] bg-[#F6F8FC] p-0.5"
                  role="group"
                  aria-label={`Кількість: ${item.title}`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateQty(item.item_type, item.item_id, item.quantity - 1)
                    }
                    aria-label={`Зменшити кількість ${item.title}`}
                    className="btn-press flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#0B1220] transition-colors hover:bg-white"
                  >
                    <IconMinus size={13} />
                  </button>
                  <span className="min-w-11 px-1.5 text-center text-[13px] font-bold text-[#0B1220] tabular-nums">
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
                    className="btn-press flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#0B1220] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                  >
                    <IconPlus size={13} />
                  </button>
                </div>

                {isAtStockLimit && (
                  <span className="text-[11px] font-medium text-[#64748B] tabular-nums">
                    макс. {item.max_quantity} шт
                  </span>
                )}
              </div>
            )}

            <div className="text-right">
              <div className="flex items-baseline justify-end gap-2">
                {hasBundleDiscount && (
                  <span className="text-xs font-medium text-[#64748B] line-through tabular-nums">
                    {uah(rawLineTotal)}
                  </span>
                )}
                <p
                  className={cn(
                    "font-display text-[19px] font-extrabold tracking-tight tabular-nums sm:text-[21px]",
                    hasBundleDiscount ? "text-[#16A34A]" : "text-[#0B1220]",
                  )}
                >
                  {uah(netLineTotal)}
                </p>
              </div>
              {item.quantity > 1 ? (
                <p className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                  {uah(item.price)} / шт.
                </p>
              ) : null}
            </div>
          </div>

          {bundleAdjustmentLabel && (
            <p className="mt-2.5 rounded-xl bg-[#F1F8DC] px-3 py-1.5 text-xs font-semibold text-[#0B1220] ring-1 ring-[#93C901]/40 tabular-nums">
              {bundleAdjustmentLabel}
            </p>
          )}
        </div>
      </div>
    </motion.li>
  );
}

export function CartPageContent({ crossSellPool, profiles, incomplete }: {
  incomplete?: boolean;
  crossSellPool: PublicShopAccessory[];
  profiles: (CompatibilityProfile & { price: number })[];
}) {
  const isClient = useIsClient();
  const {
    items,
    totalItems,
    bundles,
    freeShippingThreshold,
    appliedPromo,
    promoError,
    isApplyingPromo,
    applyPromoCode,
    clearPromoCode,
    pricingBreakdown,
    freeShippingProgress,
    addAccessory,
    updateQty,
    removeItem,
    clearCart,
    openCheckout,
  } = useCart();

  const {rows} = useCareRequests();
  const careTotal = careAmount(careForItems(rows, items));
  const stock = useMemo(() => {
    const map = new Map<string, StockSnapshot>();
    for (const device of profiles) map.set("device:" + device.id, { price: device.price, available: 1 });
    for (const acc of crossSellPool) map.set("accessory:" + acc.id, { price: acc.price, available: acc.stock });
    return map;
  }, [profiles, crossSellPool]);
  const { conflicts, priceChanges } = reviewCart(items, stock);
  const blocked = incomplete || conflicts.length > 0 || priceChanges.length > 0 || isApplyingPromo;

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
      return selectCartCrossSell(items, crossSellPool, 3, profiles).map((accessory) => ({
        accessory,
        bundleRule: null,
      }));
    }

    // Eligibility for a discount never overrides the compatibility checks.
    const picks = selectCartCrossSell(items, crossSellPool, 6, profiles);
    const eligible = picks.filter(item => findBestBundleRuleForAccessory(item, deviceItems, activeBundles));
    return diversePicks([...eligible, ...picks], 3).map((accessory) => ({
      accessory,
      bundleRule: findBestBundleRuleForAccessory(
        accessory,
        deviceItems,
        activeBundles,
      ),
    }));
  }, [bundles, crossSellPool, items, profiles]);

  if (!isClient) {
    return (
      <StorefrontTaskPage
        title="Кошик"
        backHref="/shop/catalog"
        backLabel="Продовжити покупки"
        containerSize="xl"
      >
        <p role="status" className="text-sm text-[#475569]">
          Завантажуємо кошик…
        </p>
      </StorefrontTaskPage>
    );
  }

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
    <StorefrontTaskPage
      title="Кошик"
      backHref="/shop/catalog"
      backLabel="Продовжити покупки"
      containerSize="xl"
      headerBadge={
        totalItems > 0 ? (
          <Badge tone="info" className="tabular-nums">
            {itemsCountLabel}
          </Badge>
        ) : undefined
      }
    >
      {items.length === 0 ? (
        <div className="mm-bezel">
          <div className="mm-bezel-core flex flex-col items-center justify-center p-8 text-center sm:p-14">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEF3FF] text-[#1338BE] ring-1 ring-[#1338BE]/15">
              <MarketIcon name="bag" size={26} />
            </span>
            <h2 className="mt-4 font-display text-xl font-bold text-[#0B1220]">
              Кошик поки порожній
            </h2>
            <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#475569]">
              Додайте пристрій або аксесуари з каталогу, щоб оформити
              замовлення Новою Поштою без передоплати чи забрати в магазині.
            </p>
            <Link href="/shop/catalog" className="mm-btn-pill mt-6 text-sm">
              <span>Перейти до каталогу</span>
              <span className="mm-btn-pill-arrow" aria-hidden="true">
                ↗
              </span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-8">
          {/* LEFT COLUMN (7/12): Items + Cross-sell */}
          <div className="space-y-3 lg:col-span-7 xl:col-span-8">
            <div className="flex flex-wrap items-center justify-end gap-3 empty:hidden">

              {items.length > 1 && <button
                type="button"
                onClick={() => { if (window.confirm("Видалити всі товари з кошика?")) clearCart(); }}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#64748B] transition-colors hover:bg-[#FEE2E2]/60 hover:text-[#DC2626]"
              >
                <IconDelete size={13} />
                <span>Очистити кошик</span>
              </button>}
            </div>

            {showFreeShippingBar && (
              <FreeShippingBanner progress={freeShippingProgress} />
            )}

            <ul className="flex flex-col gap-3.5">
              <AnimatePresence mode="popLayout" initial={false}>
                {items.map((item) => (
                  <CartItemRow
                    key={`${item.item_type}:${item.item_id}`}
                    item={{ ...item, max_quantity: incomplete ? item.max_quantity : Math.min(
                      item.max_quantity, stock.get(item.item_type + ":" + item.item_id)?.available ?? 0,
                    ) }}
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


          </div>

          {/* RIGHT COLUMN (5/12): Sticky Summary, Promo & Primary Checkout */}
          <aside
            aria-label="Підсумок замовлення"
            className="lg:sticky lg:top-6 lg:row-span-2 lg:col-span-5 xl:col-span-4"
          >
            <div className="mm-bezel">
              <div className="mm-bezel-core space-y-3 p-4 sm:p-6">
                <div className="flex items-center justify-between gap-2 border-b border-[#E6ECF5] pb-3.5">
                  <h2 className="font-display text-lg font-bold text-[#0B1220]">
                    Ваше замовлення
                  </h2>
                  <span className="rounded-full bg-[#EDF1FA] px-2.5 py-0.5 text-xs font-bold text-[#0B1220] tabular-nums">
                    {itemsCountLabel}
                  </span>
                </div>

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

                <div className="rounded-xl border border-[#E6ECF5] bg-[#F6F8FC] p-3.5">
                  <PricingBreakdownRows
                    pricingBreakdown={pricingBreakdown}
                    appliedPromo={appliedPromo}
                    showTotalRow={false}
                  />
                  {careTotal > 0 && (
                    <p className="mt-2 flex justify-between gap-2 text-sm text-[#1338be]">
                      <span>Care 365+</span><strong>{uah(careTotal)}</strong>
                    </p>
                  )}
                </div>

                <div className="border-t border-[#E6ECF5] pt-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-bold text-[#0B1220]">
                      Разом до сплати
                    </span>
                    <span className="font-display text-3xl font-extrabold tracking-tight text-[#1338BE] tabular-nums">
                      {uah(pricingBreakdown.finalTotal + careTotal)}
                    </span>
                  </div>

                  {pricingBreakdown.totalDiscount > 0 && (
                    <div className="mt-2 flex justify-end">
                      <span className="inline-flex items-center rounded-full bg-[#F1F8DC] px-2.5 py-0.5 text-xs font-bold text-[#0B1220] ring-1 ring-[#93C901]/40 tabular-nums">
                        Економія {uah(pricingBreakdown.totalDiscount)}
                      </span>
                    </div>
                  )}

                </div>

                {incomplete ? (
                  <p role="alert">Не вдалося звірити залишки. <a className="underline" href="/shop/cart">Перевірити ще раз</a></p>
                ) : conflicts.length || priceChanges.length ? (
                  <div role="alert" className="space-y-2 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950">
                    <strong>Перевірте зміни у кошику</strong>
                    {[...conflicts, ...priceChanges].map((message, index) => <p key={index}>{message}</p>)}
                    {conflicts.length ? <p>Зменште кількість або приберіть недоступні позиції.</p> :
                      <button type="button" className="min-h-11 font-semibold underline"
                        onClick={() => acceptCatalogPrices(stock)}>Оновити ціни</button>}
                  </div>
                ) : null}
                <button
                  type="button"
                  disabled={blocked}
                  onClick={openCheckout}
                  className="disabled:opacity-50 mm-btn-pill w-full justify-between px-5 text-sm sm:text-[15px] cursor-pointer"
                >
                  <span>Оформити замовлення</span>
                  <span className="mm-btn-pill-arrow" aria-hidden="true">
                    ↗
                  </span>
                </button>

                <ul className="space-y-2 border-t border-[#E6ECF5] pt-4 text-xs text-[#475569]">
                  <li className="flex items-center gap-2">
                    <span className="shrink-0 text-[#16A34A]">
                      <MarketIcon name="delivery" size={14} />
                    </span>
                    <span>Огляд у відділенні Нової пошти перед оплатою</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="shrink-0 text-[#1338BE]">
                      <MarketIcon name="pickup" size={14} />
                    </span>
                    <span>Для самовивозу менеджер підтвердить бронювання</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="shrink-0 text-[#16A34A]">
                      <IconCheck size={14} />
                    </span>
                    <span>Гарантія магазину та чек у комплекті</span>
                  </li>
                </ul>
              </div>
            </div>
          </aside>
            {crossSellSuggestions.length > 0 && (
              <section
                aria-label="Рекомендовані аксесуари до замовлення"
                className="rounded-3xl bg-[#edf2ff] p-3 lg:col-span-7 xl:col-span-8 sm:p-5"
              >
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-[#0B1220] sm:text-lg">
                    До вашого замовлення
                  </h2>
                  <Link
                    href="/shop/accessories"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1338BE] hover:underline"
                  >
                    <span>Усі аксесуари</span>
                    <ArrowUpRight size={13} />
                  </Link>
                </div>
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {crossSellSuggestions.map(({ accessory, bundleRule }) => (
                    <CrossSellCard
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
        </div>
      )}
    </StorefrontTaskPage>
  );
}
