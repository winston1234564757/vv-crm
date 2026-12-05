import Link from "next/link";
import type { ReactNode } from "react";

export function StorefrontTaskPage({ title, subtitle, headerBadge, children, footer, backHref = "/shop", backLabel = "До магазину", wide = false }: {
  title: string;
  subtitle?: string;
  headerBadge?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  backHref?: string;
  backLabel?: string;
  wide?: boolean;
}) {
  return (
    <main className={`mx-auto w-full px-4 py-6 sm:px-6 sm:py-10 ${wide ? "max-w-5xl" : "max-w-3xl"}`}>
      <nav aria-label="Навігація сторінки" className="mb-5 text-sm text-muted">
        <Link href={backHref} className="inline-flex min-h-11 items-center gap-2 font-medium hover:text-accent-ink">
          <span aria-hidden="true">←</span> {backLabel}
        </Link>
      </nav>
      <header className="mb-7">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display min-w-0 break-words text-balance text-3xl font-bold tracking-tight text-ink sm:text-4xl">{title}</h1>
          {headerBadge}
        </div>
        {subtitle && <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted sm:text-base">{subtitle}</p>}
      </header>
      <div className="min-w-0">{children}</div>
      {footer && <div className="mt-7 border-t border-border pt-5 pb-[env(safe-area-inset-bottom)]">{footer}</div>}
    </main>
  );
}
