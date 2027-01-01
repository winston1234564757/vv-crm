import type { ReactNode } from 'react';

type EmptyStateProps = {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({ icon, title, description, action, className = '' }: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--life-border-strong)] bg-[var(--life-surface-subtle)] px-6 py-10 text-center ${className}`}
    >
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-[var(--life-accent-tint)] text-[var(--life-accent)]">
        {icon}
      </div>
      <h3 className="text-base font-semibold tracking-[-0.015em] text-[var(--life-text)]">
        {title}
      </h3>
      <p className="mt-1 max-w-[44ch] text-sm text-[var(--life-text-muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
