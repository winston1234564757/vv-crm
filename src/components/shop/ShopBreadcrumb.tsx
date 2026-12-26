import Link from "next/link";
import { IconChevron } from "@/components/icons";
import { cn } from "@/lib/utils/cn";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface ShopBreadcrumbProps {
  items: ReadonlyArray<BreadcrumbItem>;
  className?: string;
}

/**
 * Unified accessible breadcrumb trail across all /shop subpages.
 */
export function ShopBreadcrumb({ items, className }: ShopBreadcrumbProps) {
  return (
    <nav
      aria-label="Хлібні крихти"
      className={cn("relative z-10 mb-2 sm:mb-4", className)}
    >
      <ol className="flex items-center gap-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none] text-xs text-[#475569] sm:text-sm">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="inline-flex shrink-0 items-center gap-1">
              {idx > 0 && (
                <span aria-hidden="true" className="text-[#94A3B8]">
                  <IconChevron size={13} />
                </span>
              )}
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className="inline-flex min-h-[38px] items-center rounded-lg px-2 py-1 font-medium text-[#475569] transition-colors hover:bg-[#EEF3FF] hover:text-[#1338BE] sm:min-h-[34px]"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className="inline-flex min-h-[38px] max-w-[240px] items-center truncate px-2 py-1 font-semibold text-[#0B1220] sm:min-h-[34px] sm:max-w-md"
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
