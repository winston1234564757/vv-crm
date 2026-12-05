"use client";

import { useCallback, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  IconCheck,
  IconChevron,
  IconSale,
  IconSpinner,
} from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { cn } from "@/lib/utils/cn";
import type { BannerTheme, PublicShopBanner } from "@/types/shop";

/**
 * Validates banner navigation URLs to allow relative paths, hash anchors,
 * and http(s) URLs while blocking `javascript:`, `data:`, and protocol-relative links.
 */
export function sanitizeBannerHref(
  rawHref: string | null | undefined,
): string | null {
  if (typeof rawHref !== "string") return null;
  const trimmed = rawHref.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }

  if (trimmed.startsWith("#")) {
    return trimmed;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.toString();
      }
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Validates image URLs for `next/image` (relative paths or http(s) URLs, never `#hash`).
 */
export function sanitizeBannerImageUrl(
  rawUrl: string | null | undefined,
): string | null {
  const safe = sanitizeBannerHref(rawUrl);
  if (!safe || safe.startsWith("#")) return null;
  return safe;
}

/**
 * Detects whether a sanitized banner link should trigger the Trade-In modal instead of navigation.
 */
export function isTradeInActionHref(href: string): boolean {
  const normalized = href.trim().toLowerCase();
  return (
    normalized === "#trade-in" ||
    normalized.endsWith("#trade-in") ||
    /(?:^|[?&])tradein=1(?:&|$)/i.test(normalized)
  );
}

/**
 * Checks if an external URL belongs to a host outside `next.config.ts` `remotePatterns`.
 */
export function shouldBypassImageOptimization(src: string): boolean {
  if (src.startsWith("/")) return false;
  try {
    const parsed = new URL(src);
    return !parsed.hostname.endsWith(".supabase.co");
  } catch {
    return true;
  }
}

interface BannerThemeConfig {
  container: string;
  badge: string;
  title: string;
  subtitle: string;
  primaryCta: string;
  secondaryCta: string;
  promoButton: string;
  promoActive: string;
  promoError: string;
}

export const BANNER_THEME_STYLES: Record<BannerTheme, BannerThemeConfig> = {
  inverse: {
    container:
      "border-inverse-border bg-inverse-surface text-inverse-ink shadow-[0_6px_24px_oklch(0%_0_0/0.12)]",
    badge:
      "border border-inverse-border bg-inverse-elevated text-accent-on-inverse",
    title: "text-inverse-ink",
    subtitle: "text-inverse-muted",
    primaryCta:
      "bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-active",
    secondaryCta:
      "border border-inverse-border bg-inverse-elevated text-inverse-ink hover:border-accent-on-inverse/60",
    promoButton:
      "border border-inverse-border bg-inverse-elevated text-inverse-ink hover:border-accent-on-inverse/60",
    promoActive:
      "border border-success-on-inverse/40 bg-success-on-inverse/15 text-success-on-inverse",
    promoError: "text-danger-on-inverse",
  },
  accent: {
    container:
      "border-accent/25 bg-[oklch(96.5%_0.022_194)] text-ink shadow-[0_2px_10px_oklch(51%_0.11_194/0.08)]",
    badge: "border border-accent/25 bg-surface text-accent-ink",
    title: "text-ink",
    subtitle: "text-muted",
    primaryCta:
      "bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-active",
    secondaryCta:
      "border border-accent/30 bg-surface text-ink hover:border-accent hover:text-accent-ink",
    promoButton:
      "border border-accent/30 bg-surface text-accent-ink hover:border-accent",
    promoActive: "border border-success/35 bg-success-subtle text-success",
    promoError: "text-danger",
  },
  surface: {
    container:
      "border-border bg-surface text-ink shadow-[0_1px_3px_oklch(0%_0_0/0.05)]",
    badge: "border border-border bg-hover text-ink",
    title: "text-ink",
    subtitle: "text-muted",
    primaryCta:
      "bg-inverse-surface text-inverse-ink hover:bg-inverse-elevated",
    secondaryCta:
      "border border-border bg-surface text-ink hover:border-border-strong hover:bg-hover",
    promoButton:
      "border border-border bg-elevated text-ink hover:border-accent/50 hover:text-accent-ink",
    promoActive: "border border-success/35 bg-success-subtle text-success",
    promoError: "text-danger",
  },
  warning: {
    container:
      "border-[oklch(82%_0.085_74)] bg-[oklch(96.8%_0.032_74)] text-ink shadow-[0_2px_10px_oklch(62%_0.14_74/0.08)]",
    badge:
      "border border-[oklch(76%_0.1_74)] bg-surface text-[oklch(39%_0.11_74)]",
    title: "text-ink",
    subtitle: "text-[oklch(38%_0.025_74)]",
    primaryCta:
      "bg-inverse-surface text-inverse-ink hover:bg-inverse-elevated",
    secondaryCta:
      "border border-[oklch(78%_0.09_74)] bg-surface text-ink hover:border-ink/40",
    promoButton:
      "border border-[oklch(78%_0.09_74)] bg-surface text-[oklch(36%_0.11_74)] hover:border-ink/40",
    promoActive: "border border-success/35 bg-success-subtle text-success",
    promoError: "text-danger",
  },
};

export interface BannerActionLinkProps {
  href: string;
  label: string;
  className: string;
  icon?: ReactNode;
  onTradeIn?: () => void;
}

/**
 * Renders a safe banner CTA button or link, dispatching Trade-In actions to `CartProvider`.
 */
export function BannerActionLink({
  href,
  label,
  className,
  icon,
  onTradeIn,
}: BannerActionLinkProps) {
  if (isTradeInActionHref(href)) {
    return (
      <button
        type="button"
        onClick={() => onTradeIn?.()}
        className={className}
      >
        <span>{label}</span>
        {icon}
      </button>
    );
  }

  if (href.startsWith("#")) {
    return (
      <a href={href} className={className}>
        <span>{label}</span>
        {icon}
      </a>
    );
  }

  if (href.startsWith("http://") || href.startsWith("https://")) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
      >
        <span>{label}</span>
        {icon}
      </a>
    );
  }

  return (
    <Link href={href} className={className}>
      <span>{label}</span>
      {icon}
    </Link>
  );
}

interface BannerPromoButtonProps {
  promoCode: string;
  defaultClassName: string;
  activeClassName: string;
  errorClassName: string;
  compact?: boolean;
}

/**
 * 1-click promo code button: copies the code to clipboard and activates it in CartProvider.
 */
export function BannerPromoButton({
  promoCode,
  defaultClassName,
  activeClassName,
  errorClassName,
  compact = false,
}: BannerPromoButtonProps) {
  const { appliedPromo, promoError, isApplyingPromo, applyPromoCode } =
    useCart();
  const [attemptState, setAttemptState] = useState<{
    code: string;
    status: "success" | "error";
  } | null>(null);
  const [isPendingLocal, setIsPendingLocal] = useState(false);

  const normalizedCode = promoCode.trim().toUpperCase();
  const isActivatedInCart =
    appliedPromo?.code.trim().toUpperCase() === normalizedCode;
  const isLocalSuccess =
    attemptState?.code === normalizedCode && attemptState.status === "success";
  const isActivated = isActivatedInCart || isLocalSuccess;
  const hasError =
    !isActivated &&
    attemptState?.code === normalizedCode &&
    attemptState.status === "error";

  const handleActivate = useCallback(async () => {
    if (isApplyingPromo || isPendingLocal) return;
    setIsPendingLocal(true);

    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(promoCode.trim());
      } catch {
        // Clipboard permission can be restricted in embedded/insecure contexts.
      }
    }

    const ok = await applyPromoCode(promoCode);
    setAttemptState({
      code: normalizedCode,
      status: ok ? "success" : "error",
    });
    setIsPendingLocal(false);
  }, [applyPromoCode, isApplyingPromo, isPendingLocal, normalizedCode, promoCode]);

  const busy = isPendingLocal || isApplyingPromo;

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => void handleActivate()}
        disabled={busy}
        aria-live="polite"
        className={cn(
          "btn-press inline-flex items-center gap-1.5 rounded-[var(--radius-md)] font-medium transition-colors disabled:opacity-70",
          compact ? "h-9 px-3 text-xs" : "h-10 px-3.5 text-xs sm:h-11 sm:px-4 sm:text-sm",
          isActivated ? activeClassName : defaultClassName,
        )}
      >
        {busy ? (
          <IconSpinner size={14} className="shrink-0 animate-spin" />
        ) : isActivated ? (
          <span className="shrink-0">
            <IconCheck size={14} />
          </span>
        ) : (
          <IconSale size={14} className="shrink-0" />
        )}
        <span>
          {isActivated
            ? `Промокод ${promoCode} активовано ✓`
            : `Промокод: ${promoCode}`}
        </span>
      </button>

      {hasError && (
        <p role="status" className={cn("text-[11px] font-medium", errorClassName)}>
          {promoError ?? "Не вдалося активувати промокод"}
        </p>
      )}
    </div>
  );
}

export interface PromoBannerCardProps {
  banner: PublicShopBanner;
  variant?: "inline" | "compact";
  className?: string;
}

export function PromoBannerCard({
  banner,
  variant = "inline",
  className,
}: PromoBannerCardProps) {
  const { openTradeIn } = useCart();
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  const isCompact = variant === "compact";
  const imageUrl = !isCompact ? sanitizeBannerImageUrl(banner.image_url) : null;
  const hasVisibleImage = Boolean(imageUrl && !failedUrls[imageUrl]);

  // Any banner with a rendered photo uses inverse light typography over the dark scrim.
  const effectiveTheme: BannerTheme = hasVisibleImage
    ? "inverse"
    : banner.theme;
  const styles = BANNER_THEME_STYLES[effectiveTheme];

  const primaryHref = sanitizeBannerHref(banner.cta_href);
  const secondaryHref = !isCompact
    ? sanitizeBannerHref(banner.secondary_cta_href)
    : null;
  const promoCode = banner.promo_code?.trim() || null;

  return (
    <aside
      aria-label={banner.title}
      className={cn(
        "relative overflow-hidden rounded-[var(--radius-xl)] border transition-colors",
        styles.container,
        isCompact ? "p-3.5 sm:p-4" : "p-5 sm:p-6 lg:p-7",
        className,
      )}
    >
      {hasVisibleImage && imageUrl && (
        <>
          <Image
            src={imageUrl}
            alt={banner.title}
            fill
            sizes="(max-width: 1152px) 100vw, 1152px"
            unoptimized={shouldBypassImageOptimization(imageUrl)}
            className="object-cover"
            onError={() =>
              setFailedUrls((prev) => ({ ...prev, [imageUrl]: true }))
            }
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0e1318]/92 via-[#0e1318]/80 to-[#0e1318]/45"
          />
        </>
      )}

      <div
        className={cn(
          "relative z-10 flex gap-3.5",
          isCompact
            ? "flex-col"
            : "flex-col sm:flex-row sm:items-center sm:justify-between sm:gap-6",
        )}
      >
        <div className="min-w-0 space-y-1.5">
          {banner.badge_text && (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide",
                styles.badge,
              )}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              <span>{banner.badge_text}</span>
            </span>
          )}

          <h2
            className={cn(
              "font-display font-bold tracking-tight text-balance",
              isCompact ? "text-sm sm:text-base" : "text-lg sm:text-xl",
              styles.title,
            )}
          >
            {banner.title}
          </h2>

          {banner.subtitle && (
            <p
              className={cn(
                "max-w-2xl leading-relaxed",
                isCompact ? "text-xs" : "text-xs sm:text-sm",
                styles.subtitle,
              )}
            >
              {banner.subtitle}
            </p>
          )}
        </div>

        {(primaryHref || secondaryHref || promoCode) && (
          <div
            className={cn(
              "flex shrink-0 flex-wrap items-center gap-2",
              isCompact ? "pt-0.5" : "sm:justify-end",
            )}
          >
            {banner.cta_label && primaryHref && (
              <BannerActionLink
                href={primaryHref}
                label={banner.cta_label}
                onTradeIn={() => openTradeIn()}
                icon={<IconChevron size={14} className="shrink-0" />}
                className={cn(
                  "btn-press inline-flex items-center gap-1.5 rounded-[var(--radius-md)] font-medium transition-colors",
                  isCompact
                    ? "h-9 px-3 text-xs"
                    : "h-10 px-4 text-xs sm:h-11 sm:px-5 sm:text-sm",
                  styles.primaryCta,
                )}
              />
            )}

            {banner.secondary_cta_label && secondaryHref && (
              <BannerActionLink
                href={secondaryHref}
                label={banner.secondary_cta_label}
                onTradeIn={() => openTradeIn()}
                className={cn(
                  "btn-press inline-flex items-center gap-1.5 rounded-[var(--radius-md)] font-medium transition-colors",
                  "h-10 px-3.5 text-xs sm:h-11 sm:px-4 sm:text-sm",
                  styles.secondaryCta,
                )}
              />
            )}

            {promoCode && (
              <BannerPromoButton
                promoCode={promoCode}
                compact={isCompact}
                defaultClassName={styles.promoButton}
                activeClassName={styles.promoActive}
                errorClassName={styles.promoError}
              />
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
