"use client";

import { careForItems } from "@/lib/care-request";
import { careAmount } from "@/lib/care-sale";
import { useCareRequests } from "./useCareRequests";
import { MarketIcon } from "@/components/shop/MarketIcon";
import { usePathname } from "next/navigation";
import { IconChevron } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";

export function MobileCartBar() {
  const pathname = usePathname();
  const {
    items,
    totalItems,
    pricingBreakdown,
    hydrated,
    hasActiveOverlay,
    openCart,
  } = useCart();

  const {rows} = useCareRequests();
  const total = pricingBreakdown.finalTotal + careAmount(careForItems(rows, items));

  // Detail pages already render MobileStickyBuyBar in the bottom thumb zone.
  const isProductDetailPage =
    pathname?.startsWith("/shop/device/") ||
    pathname?.startsWith("/shop/accessory/");

  const isTaskPage = ["/shop/cart", "/shop/wishlist", "/shop/checkout", "/shop/repair/booking", "/shop/trade-in/evaluate"].includes(pathname);

  if (isTaskPage || !hydrated || items.length === 0 || isProductDetailPage || hasActiveOverlay) {
    return null;
  }

  const itemsLabel = `${totalItems} ${pluralUk(
    totalItems,
    "товар",
    "товари",
    "товарів",
  )}`;

  const hasDiscount = pricingBreakdown.totalDiscount > 0;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[var(--z-sticky)] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
      <button
        type="button"
        onClick={openCart}
        className="pointer-events-auto flex min-h-[58px] w-full cursor-pointer items-center justify-between gap-3 rounded-full bg-[#0B1D6B] p-2 pl-3 text-left text-white shadow-[0_14px_34px_rgba(11,29,107,0.35)] ring-1 ring-white/15 transition-transform active:scale-[0.98]"
        aria-label={`Відкрити кошик: ${itemsLabel} на суму ${uah(total)}`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/12 text-[#93C901]">
            <MarketIcon name="bag" size={18} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-white/80 tabular-nums">
              {itemsLabel} у кошику
            </p>
            <div className="flex items-center gap-1.5">
              <p className="font-display text-base font-extrabold tracking-tight text-white tabular-nums">
                {uah(total)}
              </p>
              {hasDiscount ? (
                <span className="inline-flex items-center rounded-full bg-[#93C901] px-2 py-0.5 text-xs font-bold leading-none text-[#0B1220] tabular-nums">
                  −{uah(pricingBreakdown.totalDiscount)}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <span className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#93C901] px-4 text-xs font-bold text-[#0B1220]">
          <span>Кошик</span>
          <IconChevron size={13} />
        </span>
      </button>
    </div>
  );
}
