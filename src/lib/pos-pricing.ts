export interface PosTotalsInput {
  subtotal: number;
  percentDiscount?: number;
  fixedDiscount?: number;
}

export interface PosTotalsResult {
  percentDiscountAmount: number;
  fixedDiscountAmount: number;
  totalDiscountAmount: number;
  effectiveDiscountPercent: number;
  finalTotal: number;
}

export interface OrderOnlineDiscountSource {
  bundle_discount_amount?: number | null;
  discount_amount?: number | null;
  promo_code?: string | null;
  partner_id?: string | null;
}

export interface OrderOnlineDiscountResult {
  fixedDiscount: number;
  promoCode: string | null;
  partnerId: string | null;
  hasOnlineDiscount: boolean;
}

function toNonNegativeInt(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

/**
 * Обчислює підсумки POS-чека, поєднуючи відсоткову та фіксовану знижки з клампінгом.
 */
export function computePosTotals({
  subtotal,
  percentDiscount = 0,
  fixedDiscount = 0,
}: PosTotalsInput): PosTotalsResult {
  const safeSubtotal = toNonNegativeInt(subtotal);
  const safePercent =
    typeof percentDiscount === "number" && Number.isFinite(percentDiscount)
      ? Math.max(0, Math.min(100, percentDiscount))
      : 0;

  const percentDiscountAmount = Math.round(safeSubtotal * (safePercent / 100));
  const remainingAfterPercent = Math.max(0, safeSubtotal - percentDiscountAmount);
  const fixedDiscountAmount = Math.min(remainingAfterPercent, toNonNegativeInt(fixedDiscount));
  const totalDiscountAmount = percentDiscountAmount + fixedDiscountAmount;
  const finalTotal = Math.max(0, safeSubtotal - totalDiscountAmount);
  const effectiveDiscountPercent =
    safeSubtotal > 0
      ? Math.min(100, Math.round((totalDiscountAmount / safeSubtotal) * 100))
      : 0;

  return {
    percentDiscountAmount,
    fixedDiscountAmount,
    totalDiscountAmount,
    effectiveDiscountPercent,
    finalTotal,
  };
}

/**
 * Витягує онлайн-знижку (комплект + промокод/партнер) та метадані промокоду із замовлення.
 */
export function extractOrderOnlineDiscount(
  order: OrderOnlineDiscountSource | null | undefined,
): OrderOnlineDiscountResult {
  if (!order) {
    return {
      fixedDiscount: 0,
      promoCode: null,
      partnerId: null,
      hasOnlineDiscount: false,
    };
  }

  const fixedDiscount =
    toNonNegativeInt(order.bundle_discount_amount) + toNonNegativeInt(order.discount_amount);
  const trimmedPromo = typeof order.promo_code === "string" ? order.promo_code.trim() : "";
  const promoCode = trimmedPromo.length > 0 ? trimmedPromo : null;
  const trimmedPartner = typeof order.partner_id === "string" ? order.partner_id.trim() : "";
  const partnerId = trimmedPartner.length > 0 ? trimmedPartner : null;

  return {
    fixedDiscount,
    promoCode,
    partnerId,
    hasOnlineDiscount: fixedDiscount > 0 || promoCode !== null || partnerId !== null,
  };
}
