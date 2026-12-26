import Link from "next/link";
import { IconChevron } from "@/components/icons";
import { MobiMarketLogo } from "@/components/shop/MobiMarketLogo";

export function TrackHeader() {
  return (
    <header className="sticky top-0 z-[var(--z-sticky)] border-b border-[#0B1220]/8 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href="/shop"
          className="shrink-0 rounded-xl transition-opacity hover:opacity-90"
        >
          <MobiMarketLogo size="sm" />
        </Link>

        <nav
          aria-label="Навігація"
          className="flex shrink-0 items-center gap-2"
        >
          <Link
            href="/shop/catalog"
            className="hidden h-10 items-center rounded-full px-3.5 text-sm font-medium text-[#475569] transition-colors hover:bg-[#EDF1FA] hover:text-[#0B1220] sm:inline-flex"
          >
            Каталог
          </Link>
          <Link
            href="/shop"
            className="inline-flex h-11 items-center gap-1.5 rounded-full bg-[#EDF1FA] px-2 min-[370px]:px-4 text-sm font-semibold text-[#0B1220] transition-colors hover:bg-[#E2E8F6]"
          >
            <span>
              <span className="hidden min-[370px]:inline">До вітрини</span>
              <span className="min-[370px]:hidden">Магазин</span>
            </span>
            <IconChevron size={14} />
          </Link>
        </nav>
      </div>
    </header>
  );
}
