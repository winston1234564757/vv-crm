"use client";

import { useEffect, useRef, useState } from "react";
import { IconBox, IconCheck, IconPurchase, IconTruck } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { MobileStickyBuyBar } from "@/components/shop/MobileStickyBuyBar";
import { Button } from "@/components/ui/Button";
import { uah } from "@/lib/utils/money";
import type { PublicShopDevice } from "@/types/shop";

interface DeviceBuyActionsProps {
  device: PublicShopDevice;
}

export function DeviceBuyActions({ device }: DeviceBuyActionsProps) {
  const { items, hydrated, addDevice, openCart, openCheckout } = useCart();
  const actionsRef = useRef<HTMLDivElement>(null);
  // Show bottom sticky bar ONLY after the user scrolls past the main buy buttons
  const [hasScrolledPastCta, setHasScrolledPastCta] = useState(false);

  useEffect(() => {
    const el = actionsRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        // Show sticky bar only when the inline buttons have scrolled above the top header (top < 64px)
        const scrolledAboveViewport =
          !entry.isIntersecting && entry.boundingClientRect.top < 64;
        setHasScrolledPastCta(scrolledAboveViewport);
      },
      { threshold: 0 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isInCart =
    hydrated &&
    items.some(
      (item) => item.item_type === "device" && item.item_id === device.id,
    );

  function handleBuyNow() {
    addDevice(device);
    openCheckout();
  }

  function handleCartAction() {
    if (!isInCart) {
      addDevice(device);
    }
    openCart();
  }

  const monthlyPayment = Math.ceil(device.price / 6);

  return (
    <>
      <div className="space-y-4">
        <div ref={actionsRef} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={handleBuyNow}
            className="h-11"
          >
            Оформити замовлення
          </Button>

          {isInCart ? (
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              onClick={handleCartAction}
              leadingIcon={<IconCheck size={16} />}
              className="h-11 border-accent/40 bg-accent-subtle text-accent-ink hover:bg-accent-subtle"
            >
              У кошику
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              onClick={handleCartAction}
              leadingIcon={<IconPurchase size={16} />}
              className="h-11"
            >
              Додати в кошик
            </Button>
          )}
        </div>

        <ul className="space-y-1.5 border-t border-[#E6ECF5] pt-3.5 text-xs text-[#475569]">
          <li className="flex items-center gap-2">
            <IconTruck size={14} className="shrink-0 text-[#1338BE]" />
            <span>Нова Пошта: огляд у відділенні без передоплати</span>
          </li>
          <li className="flex items-center gap-2">
            <IconBox size={14} className="shrink-0 text-[#1338BE]" />
            <span>Самовивіз і бронь у магазині — підтвердження в месенджер</span>
          </li>
        </ul>
      </div>

      <MobileStickyBuyBar
        price={device.price}
        subtitle={`mono · ${uah(monthlyPayment)} × 6 міс`}
        isInCart={isInCart}
        hidden={!hasScrolledPastCta}
        onBuyNow={handleBuyNow}
        onCartAction={handleCartAction}
      />
    </>
  );
}
