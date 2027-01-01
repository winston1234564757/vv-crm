import type { ReactNode } from 'react';
import ui from './ui.module.css';

export type HeroStat = {
  label: string;
  value: string;
};

type HeroBannerProps = {
  eyebrow?: string;
  title: string;
  metric?: string;
  subtitle?: string;
  stats?: readonly HeroStat[];
  actions?: ReactNode;
  tone?: 'sphere' | 'fintech';
  gradient?: string;
  className?: string;
};

export function HeroBanner({
  eyebrow,
  title,
  metric,
  subtitle,
  stats = [],
  actions,
  tone = 'sphere',
  gradient,
  className = '',
}: HeroBannerProps) {
  return (
    <section
      className={`${ui.heroBanner} ${className}`}
      data-tone={tone}
      style={gradient ? { background: gradient } : undefined}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          {eyebrow && (
            <div className="text-xs font-semibold uppercase tracking-[0.08em] opacity-80">
              {eyebrow}
            </div>
          )}
          <h1 className="text-[1.625rem] font-bold tracking-[-0.03em] leading-tight">
            {title}
          </h1>
          {metric && (
            <div className="pt-1 text-[2rem] font-bold tracking-[-0.035em] leading-none tabular-nums">
              {metric}
            </div>
          )}
          {subtitle && (
            <p className="max-w-[60ch] pt-1 text-sm opacity-85">{subtitle}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      {stats.length > 0 && (
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-white/15 pt-4 sm:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="min-w-0">
              <dt className="text-xs opacity-75">{stat.label}</dt>
              <dd className="mt-0.5 text-lg font-semibold tracking-[-0.02em] tabular-nums">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
