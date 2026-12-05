import { cn } from "@/lib/utils/cn";

export interface PageHeaderProps {
  title: string;
  /** One line of orientation: counts, scope, period. Not a tagline. */
  subtitle?: React.ReactNode;
  /** Primary page action(s), right-aligned on desktop. */
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({ title, subtitle, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-col gap-2.5 border-b border-border pb-3 2xl:flex-row 2xl:flex-wrap 2xl:items-center 2xl:justify-between",
        className,
      )}
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0 shrink-0">
        <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-ink whitespace-nowrap">
          {title}
        </h1>
        {subtitle && (
          <div className="text-xs text-muted whitespace-nowrap">{subtitle}</div>
        )}
      </div>
      {actions && (
        <div className="flex w-full 2xl:w-auto min-w-0 flex-wrap items-center gap-1.5">
          {actions}
        </div>
      )}
    </header>
  );
}
