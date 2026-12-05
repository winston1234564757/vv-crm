"use client";

import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { IconCheck, IconPurchase } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { useIsClient } from "@/components/shop/StorefrontFormShared";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";

interface MobileStickyBuyBarProps {
  price: number;
  subtitle?: string;
  disabled?: boolean;
  isInCart?: boolean;
  hidden?: boolean;
  onBuyNow: () => void;
  onCartAction: () => void;
}

export function MobileStickyBuyBar({
  price,
  subtitle,
  disabled = false,
  isInCart = false,
  hidden = false,
  onBuyNow,
  onCartAction,
}: MobileStickyBuyBarProps) {
  const isClient = useIsClient();
  const { hasActiveOverlay } = useCart();

  if (!isClient) return null;

  const isVisible = !hasActiveOverlay && !hidden;
  const monthlyPayment = Math.ceil(price / 6);

  return createPortal(
    <div className="mm-storefront lg:hidden">
      <AnimatePresence>
        {isVisible && (
          <motion.div
            initial={{ y: 88, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 88, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            className="fixed inset-x-0 bottom-0 z-[var(--z-sticky)] border-t border-[#DDE4F0]/90 bg-white/95 px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-10px_30px_-8px_rgba(11,29,107,0.12)] backdrop-blur-lg"
            role="region"
            aria-label="Швидка покупка"
          >
            <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display text-lg font-extrabold leading-tight tracking-tight text-[#1338BE] tabular-nums">
                  {uah(price)}
                </p>
                <p className="mt-0.5 truncate text-[11px] font-semibold text-[#475569] tabular-nums">
                  {subtitle ?? `mono · ${uah(monthlyPayment)} × 6 міс`}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={onCartAction}
                  aria-label={isInCart ? "Відкрити кошик" : "Додати в кошик"}
                  className={cn(
                    "inline-flex h-11 w-11 items-center justify-center rounded-full transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.96] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                    isInCart
                      ? "bg-[#F1F8DC] text-[#0B1220] ring-1 ring-[#93C901]/50"
                      : "bg-[#EDF1FA] text-[#0B1220] hover:bg-[#DDE4F0]",
                  )}
                >
                  {isInCart ? (
                    <span className="text-[#16A34A]">
                      <IconCheck size={17} />
                    </span>
                  ) : (
                    <IconPurchase size={17} />
                  )}
                </button>

                <button
                  type="button"
                  disabled={disabled}
                  onClick={onBuyNow}
                  className="inline-flex h-11 items-center justify-center rounded-full bg-[#1338BE] px-5 text-sm font-bold text-white shadow-[0_8px_20px_-6px_rgba(19,56,190,0.45)] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#0B5FFF] active:scale-[0.97] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Купити зараз
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
