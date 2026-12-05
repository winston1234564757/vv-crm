"use client";

import { useEffect, useId, useRef, useState } from "react";
import { IconBox, IconCheck, IconPlus, IconPurchase, IconTruck } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { MobileStickyBuyBar } from "@/components/shop/MobileStickyBuyBar";
import { Button } from "@/components/ui/Button";
import { pluralUk } from "@/lib/utils/plural";
import type { PublicShopAccessory } from "@/types/shop";

interface AccessoryBuyActionsProps {
  accessory: PublicShopAccessory;
}

export function AccessoryBuyActions({ accessory }: AccessoryBuyActionsProps) {
  const [qty, setQty] = useState(1);
  const outOfStockHintId = useId();
  const { items, hydrated, addAccessory, openCart, openCheckout } = useCart();
  const actionsRef = useRef<HTMLDivElement>(null);
  const [hasScrolledPastCta, setHasScrolledPastCta] = useState(false);

  useEffect(() => {
    const el = actionsRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        const scrolledAboveViewport =
          !entry.isIntersecting && entry.boundingClientRect.top < 64;
        setHasScrolledPastCta(scrolledAboveViewport);
      },
      { threshold: 0 },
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

  function handleBuyNow() {
    if (!isInStock) return;
    addAccessory(accessory, safeQty);
    openCheckout();
  }

  function handleAddToCart() {
    if (!isInStock) return;
    addAccessory(accessory, safeQty);
    openCart();
  }

  return (
    <>
      <div className="space-y-4">
        {isInStock && accessory.stock > 1 && (
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-border-subtle bg-bg px-3.5 py-2.5">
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

        <div ref={actionsRef} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={!isInStock}
            aria-describedby={!isInStock ? outOfStockHintId : undefined}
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
              disabled={!isInStock}
              onClick={handleAddToCart}
              leadingIcon={<IconCheck size={16} />}
              className="h-11 border-accent/40 bg-accent-subtle text-accent-ink hover:bg-accent-subtle"
            >
              Додати ще ({existingInCart?.quantity ?? 1} у кошику)
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              disabled={!isInStock}
              aria-describedby={!isInStock ? outOfStockHintId : undefined}
              onClick={handleAddToCart}
              leadingIcon={<IconPurchase size={16} />}
              className="h-11"
            >
              Додати в кошик
            </Button>
          )}
        </div>

        {!isInStock && (
          <p id={outOfStockHintId} className="text-xs text-danger">
            Тимчасово немає в наявності на складі.
          </p>
        )}

        <ul className="space-y-1.5 border-t border-[#E6ECF5] pt-3.5 text-xs text-[#475569]">
          <li className="flex items-center gap-2">
            <IconTruck size={14} className="shrink-0 text-[#1338BE]" />
            <span>Нова Пошта: огляд у відділенні без передоплати</span>
          </li>
          <li className="flex items-center gap-2">
            <IconBox size={14} className="shrink-0 text-[#1338BE]" />
            <span>
              Бронь у магазині:{" "}
              {isInStock
                ? `${accessory.stock} ${pluralUk(accessory.stock, "шт", "шт", "шт")} у наявності`
                : "очікується поставка"}
            </span>
          </li>
        </ul>
      </div>

      <MobileStickyBuyBar
        price={accessory.price * safeQty}
        subtitle={
          isInStock
            ? `${safeQty} шт · Без передоплати`
            : "Немає в наявності"
        }
        disabled={!isInStock}
        isInCart={isInCart}
        hidden={!hasScrolledPastCta}
        onBuyNow={handleBuyNow}
        onCartAction={handleAddToCart}
      />
    </>
  );
}
