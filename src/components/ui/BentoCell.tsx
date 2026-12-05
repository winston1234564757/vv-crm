import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

/**
 * Клітинка бенто-сітки дашборду (DESIGN.md §4.1).
 *
 * Клітинка САМА є карткою — всередині неї картки не буває. Групувати вміст
 * усередині можна лінією `border-t` або панеллю `bg-hover`, але не другою
 * обведеною поверхнею з тінню.
 *
 * Спани — статичні класи з мапи нижче, а не інтерпольований рядок:
 * Tailwind сканує вихідний код і `col-span-${n}` для нього не існує.
 */

export type BentoSpan = 4 | 5 | 6 | 7 | 8 | 12;

const SPAN_CLASS: Record<BentoSpan, string> = {
  4: "md:col-span-3 lg:col-span-4",
  5: "md:col-span-6 lg:col-span-5",
  6: "md:col-span-6 lg:col-span-6",
  7: "md:col-span-6 lg:col-span-7",
  8: "md:col-span-6 lg:col-span-8",
  12: "md:col-span-6 lg:col-span-12",
};

interface BentoCellProps {
  children: ReactNode;
  span?: BentoSpan;
  /** `inverse` — темна плита. Рівно одна на екран (DESIGN.md §2.1). */
  tone?: "surface" | "inverse";
  title?: string;
  /** Дія праворуч від заголовка: посилання «далі» чи кнопка. */
  action?: ReactNode;
  className?: string;
}

export function BentoCell({
  children,
  span = 4,
  tone = "surface",
  title,
  action,
  className,
}: BentoCellProps) {
  const inverse = tone === "inverse";

  return (
    <section
      className={cn(
        "flex flex-col rounded-[var(--radius-lg)] border p-3.5 sm:p-4",
        inverse
          ? "border-inverse-border bg-inverse-surface"
          : "card border-border bg-surface",
        SPAN_CLASS[span],
        className,
      )}
    >
      {(title || action) && (
        <div className="mb-3 sm:mb-4 flex items-baseline justify-between gap-2 sm:gap-3">
          {title && (
            <h2
              className={cn(
                "truncate text-sm font-semibold",
                inverse ? "text-inverse-muted" : "text-ink",
              )}
            >
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * Провідна цифра картки.
 *
 * Одна форма на всі клітинки: число дисплейним шрифтом, одиниця й додаткові
 * факти — дрібним muted поруч, по спільній базовій лінії. Раніше кожна картка
 * набирала це по-своєму, і ряд із трьох карток читався як три різні віджети,
 * зібрані докупи.
 *
 * Це навмисно НЕ «великий показник + підпис + три дрібні стати» — той шаблон
 * і є SaaS-кліше. Тут цифра одна на картку, а решта фактів лежить в одному
 * рядку поруч, як продовження речення.
 */
export function CardStat({
  value,
  unit,
  children,
}: {
  value: ReactNode;
  unit: string;
  /** Додаткові факти в тому ж рядку: борг, сума, кількість прострочених. */
  children?: ReactNode;
}) {
  return (
    <p className="mb-2.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
      <span className="font-display text-2xl font-bold leading-none tabular tracking-tight text-ink whitespace-nowrap">
        {value}
      </span>
      <span className="text-xs text-muted">{unit}</span>
      {children}
    </p>
  );
}

/**
 * Посилання «далі» в шапці клітинки. Окремий компонент, бо в бенто їх багато
 * і кожне має однаково виглядати й однаково реагувати на наведення.
 */
export function BentoLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="shrink-0 text-[11px] font-medium text-accent-ink transition-colors hover:text-accent"
    >
      {children} →
    </Link>
  );
}
