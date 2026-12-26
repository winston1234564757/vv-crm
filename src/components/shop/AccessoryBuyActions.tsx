"use client";

import { useRouter } from "next/navigation";
import { quickBuyHref } from "@/lib/shop-cart";

import { useEffect, useId, useRef, useState } from "react";
import { MarketIcon } from "./MarketIcon";
import styles from "./Product.module.css";
import { IconCheck, IconPlus } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { MobileStickyBuyBar } from "@/components/shop/MobileStickyBuyBar";
import { Button } from "@/components/ui/Button";
import type { PublicShopAccessory } from "@/types/shop";

interface AccessoryBuyActionsProps {
  accessory: PublicShopAccessory;
}

export function AccessoryBuyActions({ accessory }: AccessoryBuyActionsProps) {
  const [qty, setQty] = useState(1);
  const outOfStockHintId = useId();
  const router = useRouter();
  const { items, hydrated, addAccessory, openCart } = useCart();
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

  const isInStock = accessory.stock > 0;
  const maxSelectable = Math.max(1, accessory.stock);
  const safeQty = Math.min(qty, maxSelectable);

  const existingInCart = hydrated
    ? items.find(
        (item) =>
          item.item_type === "accessory" && item.item_id === accessory.id,
      )
    : undefined;
  const isInCart = Boolean(existingInCart);

  const count = existingInCart?.quantity ?? 0;
  const remaining = Math.max(0, accessory.stock - count);
  const lastAdd = useRef(-Infinity);

  function handleBuyNow() {
    if (!isInStock) return;
    router.push(quickBuyHref("accessory", accessory.id, safeQty));
  }

  function handleAddToCart() {
    if (!isInStock) return;
    if (remaining >= safeQty && performance.now() - lastAdd.current > 650) {
      lastAdd.current = performance.now();
      addAccessory(accessory, safeQty, count);
    }
    openCart();
  }

  return (
    <>
      <div className="space-y-4">
        {isInStock && accessory.stock > 1 && (
          <div className="flex items-center justify-between gap-3 px-1">
            <span className="text-xs font-medium text-muted">Кількість</span>
            <div className="inline-flex items-center rounded-[var(--radius-md)] border border-border bg-surface">
              <button
                type="button"
                onClick={() => setQty((prev) => Math.max(1, prev - 1))}
                disabled={safeQty <= 1}
                aria-label="Зменшити кількість"
                className="btn-press flex h-10 w-10 cursor-pointer items-center justify-center text-ink transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span aria-hidden="true" className="text-base leading-none">
                  -
                </span>
              </button>
              <span className="min-w-9 text-center text-sm font-semibold text-ink tabular-nums">
                {safeQty}
              </span>
              <button
                type="button"
                onClick={() =>
                  setQty((prev) => Math.min(maxSelectable, prev + 1))
                }
                disabled={safeQty >= maxSelectable}
                aria-label="Збільшити кількість"
                className="btn-press flex h-10 w-10 cursor-pointer items-center justify-center text-ink transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40"
              >
                <IconPlus size={14} />
              </button>
            </div>
          </div>
        )}

        <div ref={actionsRef} className={styles.actions}>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={!hydrated || !isInStock}
            aria-describedby={!isInStock ? outOfStockHintId : undefined}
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
              disabled={!hydrated || !isInStock}
              onClick={openCart}
              leadingIcon={<IconCheck size={16} />}
              className="h-11 border-accent/40 bg-accent-subtle text-accent-ink hover:bg-accent-subtle"
            >
              У кошику ({count})
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              disabled={!hydrated || !isInStock}
              aria-describedby={!isInStock ? outOfStockHintId : undefined}
              onClick={handleAddToCart}
              leadingIcon={<MarketIcon name="bag" size={20} />}
              className="h-11"
            >
              У кошик
            </Button>
          )}
        </div>

        {isInCart && isInStock && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm text-[#475569]">
            <span>{remaining ? `Можна додати ще ${remaining} шт.` : "Увесь залишок у кошику"}</span>
            {remaining > 0 && (
              <button type="button" onClick={handleAddToCart} disabled={safeQty > remaining}
                className="min-h-11 font-bold text-[#1338BE] disabled:opacity-50">
                Додати ще {safeQty}
              </button>
            )}
          </div>
        )}
        {!isInStock && (
          <p id={outOfStockHintId} className="text-xs text-danger">
            Тимчасово немає в наявності на складі.
          </p>
        )}

      </div>

      <MobileStickyBuyBar
        price={accessory.price * safeQty}
        subtitle={
          isInStock
            ? `${safeQty} шт.`
            : "Немає в наявності"
        }
        disabled={!hydrated || !isInStock}
        isInCart={isInCart}
        hidden={!showSticky}
        onBuyNow={handleBuyNow}
        onCartAction={isInCart ? openCart : handleAddToCart}
      />
    </>
  );
}
