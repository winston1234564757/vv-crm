"use client";

import { useCart } from "./CartProvider";
import { computeFreeShippingProgress } from "@/lib/shop-pricing";
import { uah } from "@/lib/utils/money";

export function LocalDelivery({ price }: { price: number }) {
  const { freeShippingThreshold } = useCart();
  const shipping = computeFreeShippingProgress(price, freeShippingThreshold);
  return (
    <span>
      Кур’єр по Березівці — {shipping.unlocked ? "безкоштовно за акцією" : "100 ₴"}
      {shipping.enabled && !shipping.unlocked && ", безкоштовно від " + uah(shipping.threshold)}.
      {" "}Суму доставки уточнюємо після знижок, без вартості Care 365+.
    </span>
  );
}
