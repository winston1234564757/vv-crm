import type { ReactNode } from 'react';
import ui from './ui.module.css';

type BentoCardProps = {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  tone?: 'surface' | 'subtle' | 'tinted' | 'ink';
  interactive?: boolean;
  className?: string;
  children: ReactNode;
};

export function BentoCard({
  title,
  subtitle,
  action,
  tone = 'surface',
  interactive = false,
  className = '',
  children,
}: BentoCardProps) {
  return (
    <section
      className={`${ui.bentoCard} ${className}`}
      data-tone={tone}
      data-interactive={interactive ? 'true' : undefined}
    >
      {(title || action) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <h2 className="text-[1.0625rem] font-semibold tracking-[-0.02em] leading-snug">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-xs text-[var(--life-text-muted)]">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
