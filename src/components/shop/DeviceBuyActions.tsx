"use client";

import { useRouter } from "next/navigation";
import { useCareRequests } from "./useCareRequests";
import { careForItems } from "@/lib/care-request";
import { careAmount } from "@/lib/care-sale";
import { computeCartPricingBreakdown } from "@/lib/shop-pricing";
import { uah } from "@/lib/utils/money";
import { quickBuyHref, accessoryToCartCandidate, deviceToCartCandidate } from "@/lib/shop-cart";

import { useEffect, useRef, useState } from "react";
import { MarketIcon } from "./MarketIcon";
import styles from "./Product.module.css";
import { IconCheck } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { MobileStickyBuyBar } from "@/components/shop/MobileStickyBuyBar";
import { Button } from "@/components/ui/Button";
import type { PublicShopDevice, PublicShopAccessory } from "@/types/shop";

interface DeviceBuyActionsProps {
  device: PublicShopDevice;
  related: PublicShopAccessory[];
}

export function DeviceBuyActions({ device, related }: DeviceBuyActionsProps) {
  const router = useRouter();
  const { items, hydrated, addDevice, openCart, bundles } = useCart();
  const actionsRef = useRef<HTMLDivElement>(null);
  const [showSticky, setShowSticky] = useState(false);

  useEffect(() => {
    const el = actionsRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        setShowSticky(entry.intersectionRatio < 0.5);
      },
      { threshold: 0.5, rootMargin: "-68px 0px 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isInCart =
    hydrated &&
    items.some(
      (item) => item.item_type === "device" && item.item_id === device.id,
    );

  const dialog = useRef<HTMLDialogElement>(null);
  const { rows } = useCareRequests();
  const phone = { ...deviceToCartCandidate(device), quantity: 1 };
  const extras = related.flatMap(accessory => {
    const line = items.find(i => i.item_type === "accessory" && i.item_id === accessory.id);
    return line ? [{ ...accessoryToCartCandidate(accessory), quantity: line.quantity }] : [];
  });
  const care = careAmount(careForItems(rows, [phone]));
  const together = computeCartPricingBreakdown({ items: [phone, ...extras], bundles, promo: null });
  function checkout(includeExtras: boolean) {
    dialog.current?.close();
    router.push(quickBuyHref("device", device.id, 1, includeExtras ? extras : []));
  }

  function handleBuyNow() {
    if (extras.length) dialog.current?.showModal();
    else checkout(false);
  }

  function handleCartAction() {
    if (!isInCart) {
      addDevice(device);
    }
    openCart();
  }


  return (
    <>
      <div className="space-y-4">
        <div ref={actionsRef} className={styles.actions}>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={!hydrated}
            onClick={handleBuyNow}
            className="h-11"
          >
            Купити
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
              leadingIcon={<MarketIcon name="bag" size={20} />}
              className="h-11"
            >
              У кошик
            </Button>
          )}
        </div>

      </div>

      <dialog ref={dialog} aria-labelledby="purchase-choice"
        className="fixed inset-0 m-auto mb-0 max-h-[90dvh] w-full max-w-md rounded-t-3xl bg-white p-5 text-[#0B1220] shadow-xl backdrop:bg-[#081642]/55 sm:mb-auto sm:rounded-3xl">
        <div className="flex items-center justify-between gap-3">
          <h2 id="purchase-choice" className="font-display text-lg font-bold">Що оформити?</h2>
          <button type="button" aria-label="Закрити" onClick={() => dialog.current?.close()}
            className="size-11 shrink-0 rounded-full bg-[#EDF1FA] text-2xl">×</button>
        </div>
        <ul className="my-3 divide-y divide-[#DDE4F0] text-sm">
          {[phone, ...extras].map(line => (
            <li key={line.item_type + line.item_id} className="flex justify-between gap-3 py-3">
              <span className="min-w-0 font-bold [overflow-wrap:anywhere]">{line.title}
                <span className="block text-xs font-normal text-[#475569]">{line.subtitle}</span>
              </span>
              <span className="shrink-0 tabular-nums">{line.quantity} × {uah(line.price)}</span>
            </li>
          ))}
          {care > 0 && <li className="flex justify-between py-2">Care 365+<span>{uah(care)}</span></li>}
          {together.bundleDiscount > 0 && <li className="flex justify-between py-2">Знижка за комплект<span>−{uah(together.bundleDiscount)}</span></li>}
        </ul>
        <p className="mb-4 text-sm text-[#475569]">Якщо оберете лише пристрій, аксесуари залишаться в кошику.</p>
        {extras.length > 0 && <button type="button" onClick={() => checkout(true)}
          className="min-h-12 w-full rounded-2xl bg-[#1338BE] px-3 py-3 text-sm font-bold text-white">
          Оформити разом · {uah(together.finalTotal + care)}
        </button>}
        <button type="button" onClick={() => checkout(false)}
          className="mt-2 min-h-12 w-full rounded-2xl bg-[#EDF1FA] px-3 py-3 text-sm font-bold text-[#1338BE]">
          Лише {phone.title} · {uah(phone.price + care)}
        </button>
      </dialog>

      <MobileStickyBuyBar
        disabled={!hydrated}
        subtitle={phone.title}
        price={device.price}
        isInCart={isInCart}
        hidden={!showSticky}
        onBuyNow={handleBuyNow}
        onCartAction={handleCartAction}
      />
    </>
  );
}
