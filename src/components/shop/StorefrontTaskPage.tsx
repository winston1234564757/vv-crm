import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function StorefrontTaskPage({ title, subtitle, headerBadge, children, footer, backHref = "/shop", backLabel = "До магазину", wide = false, containerSize }: {
  title: string;
  subtitle?: string;
  headerBadge?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  backHref?: string;
  backLabel?: string;
  wide?: boolean;
  containerSize?: "narrow" | "wide" | "xl";
}) {
  const widthClass =
    containerSize === "xl"
      ? "max-w-7xl"
      : containerSize === "wide" || wide
        ? "max-w-6xl"
        : "max-w-3xl";

  return (
    <main className={`mx-auto w-full px-4 pb-20 pt-1 sm:px-6 sm:pt-4 ${widthClass}`}>
      <nav aria-label="Навігація сторінки" className="mb-1 text-sm text-muted">
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#1338BE] hover:underline"
        >
          <ArrowLeft size={18} /> {backLabel}
        </Link>
      </nav>
      <header className="mb-5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display min-w-0 break-words text-balance text-[clamp(21px,6vw,32px)] leading-tight font-bold tracking-tight text-ink">{title}</h1>
          {headerBadge}
        </div>
        {subtitle && <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted sm:text-base">{subtitle}</p>}
      </header>
      <div className="min-w-0">{children}</div>
      {footer && <div className="mt-7 border-t border-border pt-5 pb-[env(safe-area-inset-bottom)]">{footer}</div>}
    </main>
  );
}
