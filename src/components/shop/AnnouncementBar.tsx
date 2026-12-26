"use client";

import { MarketIcon } from "@/components/shop/MarketIcon";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { IconClose } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import type { BannerTheme, PublicShopBanner } from "@/types/shop";

interface AnnouncementBarProps {
  banner: PublicShopBanner | null;
  freeShippingThreshold: number;
}

const DISMISS_STORAGE_PREFIX = "vv_shop_announcement_dismissed_v1:";

const dismissListeners = new Set<() => void>();
const memoryDismissedKeys = new Set<string>();

function emitDismissChange(): void {
  for (const listener of dismissListeners) {
    listener();
  }
}

function subscribeDismissed(listener: () => void): () => void {
  dismissListeners.add(listener);
  return () => {
    dismissListeners.delete(listener);
  };
}

function readDismissedState(storageKey: string): boolean {
  if (memoryDismissedKeys.has(storageKey)) return true;
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(storageKey) === "1";
  } catch {
    return false;
  }
}

function writeDismissedState(storageKey: string): void {
  memoryDismissedKeys.add(storageKey);
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(storageKey, "1");
    } catch {
      // Ignore sessionStorage errors in restricted browser modes.
    }
  }
  emitDismissChange();
}

/**
 * Validates announcement links so only safe relative, hash, or http(s) URLs are rendered.
 */
function getSafeHref(rawHref: string | null | undefined): string | null {
  if (typeof rawHref !== "string") return null;
  const trimmed = rawHref.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  if (trimmed.startsWith("#")) return trimmed;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  return null;
}

function isExternalHref(href: string): boolean {
  return href.startsWith("http://") || href.startsWith("https://");
}

async function copyTextSafely(text: string): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

interface ThemeClasses {
  bar: string;
  badge: string;
  promoButton: string;
  ctaLink: string;
  dismissButton: string;
  feedbackSuccess: string;
  feedbackError: string;
}

const THEME_STYLES: Record<BannerTheme, ThemeClasses> = {
  inverse: {
    bar: "border-b border-inverse-border bg-inverse-surface text-inverse-ink",
    badge: "bg-inverse-elevated text-accent-on-inverse border border-inverse-border",
    promoButton:
      "border border-inverse-border bg-inverse-elevated text-inverse-ink hover:border-accent-on-inverse/60",
    ctaLink: "text-accent-on-inverse hover:underline",
    dismissButton: "text-inverse-muted hover:bg-inverse-elevated hover:text-inverse-ink",
    feedbackSuccess: "text-success-on-inverse",
    feedbackError: "text-danger-on-inverse",
  },
  accent: {
    bar: "border-b border-accent-hover bg-accent text-on-accent",
    badge: "bg-on-accent/15 text-on-accent border border-on-accent/25",
    promoButton:
      "border border-on-accent/35 bg-on-accent/15 text-on-accent hover:bg-on-accent/25",
    ctaLink: "text-on-accent underline-offset-4 hover:underline",
    dismissButton: "text-on-accent/80 hover:bg-on-accent/15 hover:text-on-accent",
    feedbackSuccess: "text-on-accent",
    feedbackError: "text-on-accent",
  },
  warning: {
    bar: "border-b border-warning/25 bg-warning-subtle text-ink",
    badge: "bg-surface text-ink border border-warning/30",
    promoButton:
      "border border-border-strong bg-surface text-ink hover:border-accent hover:text-accent-ink",
    ctaLink: "text-accent-ink hover:underline",
    dismissButton: "text-muted hover:bg-surface/70 hover:text-ink",
    feedbackSuccess: "text-success",
    feedbackError: "text-danger",
  },
  surface: {
    bar: "border-b border-border bg-surface text-ink",
    badge: "bg-accent-subtle text-accent-ink border border-accent/20",
    promoButton:
      "border border-border-strong bg-bg text-ink hover:border-accent hover:text-accent-ink",
    ctaLink: "text-accent-ink hover:underline",
    dismissButton: "text-muted hover:bg-hover hover:text-ink",
    feedbackSuccess: "text-success",
    feedbackError: "text-danger",
  },
};

export function AnnouncementBar({
  banner,
  freeShippingThreshold,
}: AnnouncementBarProps) {
  const { applyPromoCode, promoError, isApplyingPromo } = useCart();
  const [promoFeedback, setPromoFeedback] = useState<"idle" | "applied" | "error">("idle");
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasAutoShipping = banner === null && freeShippingThreshold > 0;
  const dismissKey = `${DISMISS_STORAGE_PREFIX}${banner?.id ?? freeShippingThreshold}`;

  const isDismissed = useSyncExternalStore(
    subscribeDismissed,
    () => readDismissedState(dismissKey),
    () => false,
  );

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const handleDismiss = useCallback(() => {
    writeDismissedState(dismissKey);
  }, [dismissKey]);

  const handlePromoClick = useCallback(
    async (code: string) => {
      const normalized = code.trim();
      if (!normalized || isApplyingPromo) return;

      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }

      const [, applied] = await Promise.all([
        copyTextSafely(normalized),
        applyPromoCode(normalized),
      ]);

      setPromoFeedback(applied ? "applied" : "error");
      feedbackTimerRef.current = setTimeout(() => {
        setPromoFeedback("idle");
      }, 4000);
    },
    [applyPromoCode, isApplyingPromo],
  );

  if (!banner && !hasAutoShipping) {
    return null;
  }

  if (isDismissed) {
    return null;
  }

  const theme: BannerTheme = banner?.theme ?? "inverse";
  const styles = THEME_STYLES[theme] ?? THEME_STYLES.inverse;

  const messageText = banner
    ? banner.title
    : `Безкоштовно Новою поштою й по Березівці від ${uah(freeShippingThreshold)}`;

  const safeCtaHref = banner
    ? getSafeHref(banner.cta_href)
    : "/shop/catalog";
  const ctaLabel = banner
    ? (banner.cta_label?.trim() || (safeCtaHref ? "Детальніше" : ""))
    : "До каталогу";

  const promoCode = banner?.promo_code?.trim() || null;

  return (
    <div
      role="region"
      aria-label="Оголошення магазину"
      className={cn("relative w-full text-xs sm:text-[13px]", styles.bar)}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3.5 py-1.5 sm:px-4">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
          {banner?.badge_text ? (
            <span
              className={cn(
                "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none",
                styles.badge,
              )}
            >
              {banner.badge_text}
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center opacity-85">
              {banner ? <MarketIcon name="offer" size={14} /> : <MarketIcon name="delivery" size={14} />}
            </span>
          )}

          <p className="min-w-0 font-medium leading-snug">
            <span>{messageText}</span>
            {banner?.subtitle ? (
              <span className="hidden opacity-80 md:inline">
                {" "}
                — {banner.subtitle}
              </span>
            ) : null}
          </p>

          {promoCode ? (
            <div className="inline-flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handlePromoClick(promoCode)}
                disabled={isApplyingPromo}
                aria-label={`Скопіювати та застосувати промокод ${promoCode}`}
                className={cn(
                  "btn-press inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-full px-3 font-mono text-[11px] font-semibold tracking-wide transition-colors disabled:cursor-wait disabled:opacity-60",
                  styles.promoButton,
                )}
              >
                <span>{promoCode}</span>
              </button>

              {promoFeedback === "applied" ? (
                <span
                  role="status"
                  aria-live="polite"
                  className={cn(
                    "inline-flex items-center text-[11px] font-semibold",
                    styles.feedbackSuccess,
                  )}
                >
                  Застосовано ✓
                </span>
              ) : promoFeedback === "error" ? (
                <span
                  role="status"
                  aria-live="polite"
                  className={cn("text-[11px] font-medium", styles.feedbackError)}
                >
                  {promoError ?? "Не вдалося застосувати"}
                </span>
              ) : null}
            </div>
          ) : null}

          {safeCtaHref && ctaLabel ? (
            isExternalHref(safeCtaHref) ? (
              <a
                href={safeCtaHref}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  "inline-flex min-h-[32px] shrink-0 items-center gap-1 font-semibold underline-offset-4 transition-colors",
                  styles.ctaLink,
                )}
              >
                <span>{ctaLabel}</span>
                <span aria-hidden="true">→</span>
              </a>
            ) : (
              <Link
                href={safeCtaHref}
                className={cn(
                  "inline-flex min-h-[32px] shrink-0 items-center gap-1 font-semibold underline-offset-4 transition-colors",
                  styles.ctaLink,
                )}
              >
                <span>{ctaLabel}</span>
                <span aria-hidden="true">→</span>
              </Link>
            )
          ) : null}
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Приховати оголошення"
          className={cn(
            "btn-press -mr-1.5 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors",
            styles.dismissButton,
          )}
        >
          <IconClose size={15} />
        </button>
      </div>
    </div>
  );
}
