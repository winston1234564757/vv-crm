'use client';

import { useMemo, useState } from 'react';
import { formatMinor } from '@/lib/life/domain/money';
import { formatUkShortMonth, splitMinorParts } from '@/lib/life/domain/finance-view';
import type {
  AnalyticsCategoryItem,
  AnalyticsMonthItem,
  NetWorthPoint,
} from '@/lib/life/domain/finance';
import type { DebtScheduleRow } from '@/lib/life/domain/debts';

const CHART_PALETTE = [
  '#1646CB',
  '#0A7A53',
  '#D97706',
  '#6C3CCE',
  '#B5451B',
  '#0E6B80',
  '#B32458',
  '#4D7C0F',
] as const;

export function MoneyDisplay({
  minor,
  size = 'hero',
  className = '',
  showPlus = false,
}: {
  minor: number;
  size?: 'hero' | 'card' | 'inline';
  className?: string;
  showPlus?: boolean;
}) {
  const parts = splitMinorParts(minor);
  const prefix = showPlus && minor > 0 ? '+' : parts.sign;
  const wholeClass =
    size === 'hero'
      ? 'text-[2.125rem] sm:text-[2.625rem] font-bold tracking-[-0.035em] leading-none'
      : size === 'card'
        ? 'text-[1.5rem] sm:text-[1.75rem] font-bold tracking-[-0.03em] leading-none'
        : 'text-[1rem] font-semibold tracking-[-0.02em]';
  const fracClass =
    size === 'hero'
      ? 'text-[1.25rem] sm:text-[1.5rem] font-semibold opacity-55'
      : size === 'card'
        ? 'text-[0.9375rem] font-semibold opacity-55'
        : 'text-[0.8125rem] font-medium opacity-60';

  return (
    <span className={`inline-flex items-baseline whitespace-nowrap tabular-nums ${className}`}>
      <span className={wholeClass}>
        {prefix}
        {parts.whole}
      </span>
      <span className={fracClass}>{parts.frac} ₴</span>
    </span>
  );
}

/* 1. Interactive Category Donut — answers "Куди пішли гроші цього місяця?" */
export function CategoryDonutChart({
  items,
  compact = false,
  onSelectCategory,
}: {
  items: AnalyticsCategoryItem[];
  compact?: boolean;
  onSelectCategory?: (categoryId: string | null) => void;
}) {
  const sorted = useMemo(
    () =>
      items
        .filter((item) => item.kind === 'expense' && item.total_minor > 0)
        .sort((a, b) => b.total_minor - a.total_minor),
    [items],
  );
  const total = useMemo(
    () => sorted.reduce((sum, item) => sum + item.total_minor, 0),
    [sorted],
  );
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (sorted.length === 0 || total <= 0) {
    return (
      <div className="rounded-[18px] bg-[var(--life-surface-subtle)] p-5 text-sm text-[var(--life-text-muted)]">
        Витрат за обраний місяць ще немає — графік з’явиться після першої операції.
      </div>
    );
  }

  const maxSlices = compact ? 5 : 7;
  const top = sorted.slice(0, maxSlices);
  const restMinor = sorted.slice(maxSlices).reduce((sum, item) => sum + item.total_minor, 0);
  const slices = [
    ...top.map((item, idx) => ({
      id: item.category_id,
      name: item.category_name,
      minor: item.total_minor,
      color: item.color || CHART_PALETTE[idx % CHART_PALETTE.length],
    })),
    ...(restMinor > 0
      ? [{ id: null, name: 'Інші категорії', minor: restMinor, color: '#9CA3AF' }]
      : []),
  ];

  const radius = 56;
  const stroke = 16;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;

  const focused = activeIndex !== null ? slices[activeIndex] ?? null : null;
  const centerTitle = focused ? focused.name : 'Усі витрати';
  const centerMinor = focused ? focused.minor : total;
  const centerPct = focused ? Math.round((focused.minor / total) * 100) : 100;

  return (
    <div
      className={
        compact
          ? 'flex flex-col gap-4'
          : 'grid items-center gap-5 md:grid-cols-[180px_minmax(0,1fr)]'
      }
    >
      <div
        className="relative mx-auto grid place-items-center"
        style={{ width: compact ? 148 : 176, height: compact ? 148 : 176 }}
      >
        <svg viewBox="0 0 144 144" className="h-full w-full -rotate-90" role="img" aria-label="Розподіл витрат за категоріями">
          <circle
            cx="72"
            cy="72"
            r={radius}
            fill="none"
            stroke="rgba(20,21,24,0.06)"
            strokeWidth={stroke}
          />
          {slices.map((slice, idx) => {
            const fraction = slice.minor / total;
            const dash = Math.max(2, fraction * circumference - 2.5);
            const dashOffset = -offsetAcc;
            offsetAcc += fraction * circumference;
            const isDimmed = activeIndex !== null && activeIndex !== idx;
            return (
              <circle
                key={`${slice.id ?? 'rest'}-${idx}`}
                cx="72"
                cy="72"
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={activeIndex === idx ? stroke + 3 : stroke}
                strokeLinecap="round"
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={dashOffset}
                className="cursor-pointer transition-all duration-200"
                style={{ opacity: isDimmed ? 0.3 : 1 }}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseLeave={() => setActiveIndex(null)}
                onClick={() => {
                  setActiveIndex((cur) => (cur === idx ? null : idx));
                  if (onSelectCategory && slice.id) onSelectCategory(slice.id);
                }}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
          <span className="max-w-[96px] truncate text-[11px] font-medium text-[var(--life-text-muted)]">
            {centerTitle}
          </span>
          <span className="mt-0.5 text-[15px] font-bold tracking-[-0.02em] text-[#141518] whitespace-nowrap tabular-nums">
            {formatMinor(centerMinor).replace(/,\d{2}\s₴$/, ' ₴')}
          </span>
          {focused && (
            <span className="text-[11px] font-semibold text-[var(--life-text-subtle)] tabular-nums">
              {centerPct}%
            </span>
          )}
        </div>
      </div>

      <ul className="space-y-2">
        {slices.map((slice, idx) => {
          const pct = Math.round((slice.minor / total) * 100);
          const isHighlighted = activeIndex === idx;
          return (
            <li key={`${slice.id ?? 'rest'}-${idx}`}>
              <button
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseLeave={() => setActiveIndex(null)}
                onClick={() => {
                  setActiveIndex((cur) => (cur === idx ? null : idx));
                  if (onSelectCategory && slice.id) onSelectCategory(slice.id);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-[12px] px-2.5 py-1.5 text-left transition-colors ${
                  isHighlighted ? 'bg-[var(--life-surface-subtle)]' : 'hover:bg-[var(--life-surface-subtle)]/70'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="truncate text-[13.5px] font-medium text-[#141518]">
                    {slice.name}
                  </span>
                </div>
                <div className="flex shrink-0 items-baseline gap-2 tabular-nums">
                  <span className="text-[13px] font-semibold text-[#141518] whitespace-nowrap">
                    {formatMinor(slice.minor)}
                  </span>
                  <span className="w-8 text-right text-[11.5px] text-[var(--life-text-subtle)]">
                    {pct}%
                  </span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* 2. 6-Month Cashflow Bar Chart — answers "Чи залишається чистий плюс кожного місяця?" */
export function CashflowBarChart({
  items,
  compact = false,
}: {
  items: AnalyticsMonthItem[];
  compact?: boolean;
}) {
  const [selectedIdx, setSelectedIdx] = useState<number>(Math.max(0, items.length - 1));
  const safeIdx = Math.min(selectedIdx, Math.max(0, items.length - 1));
  const active = items[safeIdx] ?? null;

  const maxMinor = useMemo(
    () =>
      items.reduce(
        (m, row) => Math.max(m, row.income_minor, row.expense_minor),
        1,
      ),
    [items],
  );

  if (items.length === 0) {
    return (
      <div className="rounded-[18px] bg-[var(--life-surface-subtle)] p-5 text-sm text-[var(--life-text-muted)]">
        Помісячна динаміка з’явиться після перших доходів чи витрат.
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {active && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] tabular-nums">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#007650]">
              <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
              Дохід {formatMinor(active.income_minor)}
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#141518]">
              <span className="h-2 w-2 rounded-full bg-[#141518]" />
              Витрати {formatMinor(active.expense_minor)}
            </span>
          </div>
          <span
            className={`font-semibold whitespace-nowrap ${
              active.net_minor >= 0 ? 'text-[#007650]' : 'text-[#B62539]'
            }`}
          >
            Сальдо {active.net_minor > 0 ? '+' : ''}
            {formatMinor(active.net_minor)}
          </span>
        </div>
      )}

      <div
        className={`grid items-end gap-2 ${compact ? 'h-28 pt-2' : 'h-44 pt-4'}`}
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((row, idx) => {
          const incPct = row.income_minor > 0 ? Math.max(8, Math.round((row.income_minor / maxMinor) * 100)) : 3;
          const expPct = row.expense_minor > 0 ? Math.max(8, Math.round((row.expense_minor / maxMinor) * 100)) : 3;
          const isSelected = idx === safeIdx;
          return (
            <button
              key={row.month}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`group flex h-full flex-col items-center justify-end gap-2 rounded-[14px] px-1 py-1.5 transition-colors ${
                isSelected ? 'bg-[var(--life-surface-subtle)]' : 'hover:bg-[var(--life-surface-subtle)]/60'
              }`}
            >
              <div className="flex w-full flex-1 items-end justify-center gap-1.5 px-1">
                <div
                  className="w-3 max-w-[14px] rounded-full transition-all duration-300"
                  style={{
                    height: `${incPct}%`,
                    backgroundColor: isSelected ? '#16A34A' : '#86EFAC',
                  }}
                />
                <div
                  className="w-3 max-w-[14px] rounded-full transition-all duration-300"
                  style={{
                    height: `${expPct}%`,
                    backgroundColor: isSelected ? '#141518' : '#C7C9CE',
                  }}
                />
              </div>
              <span
                className={`text-[11.5px] font-medium ${
                  isSelected ? 'text-[#141518] font-semibold' : 'text-[var(--life-text-subtle)]'
                }`}
              >
                {formatUkShortMonth(row.month)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* 3. Net Worth Area Curve — answers "Чи зростає мій чистий капітал за пів року?" */
export function NetWorthAreaChart({ series }: { series: NetWorthPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number>(Math.max(0, series.length - 1));
  const safeIdx = Math.min(hoverIdx, Math.max(0, series.length - 1));
  const active = series[safeIdx] ?? null;

  if (series.length === 0) {
    return (
      <div className="rounded-[18px] bg-[var(--life-surface-subtle)] p-5 text-sm text-[var(--life-text-muted)]">
        Історія чистого капіталу ще формується.
      </div>
    );
  }

  const values = series.map((p) => p.net_minor);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(1, maxVal - minVal);

  const width = 460;
  const height = 156;
  const padX = 18;
  const padY = 18;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const coords = series.map((pt, idx) => {
    const x = series.length === 1 ? width / 2 : padX + (idx / (series.length - 1)) * plotW;
    const y = padY + plotH - ((pt.net_minor - minVal) / span) * plotH;
    return { x, y, pt };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(height - 4).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(height - 4).toFixed(1)} Z`;

  const deltaMinor = series.length >= 2 ? series[series.length - 1].net_minor - series[0].net_minor : 0;

  return (
    <div className="space-y-3">
      {active && (
        <div className="flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
          <div>
            <span className="text-[12px] text-[var(--life-text-muted)]">
              На {formatUkShortMonth(active.month)} · Капітал
            </span>
            <div className="text-[1.375rem] font-bold tracking-[-0.03em] text-[#141518]">
              {formatMinor(active.net_minor)}
            </div>
          </div>
          <div className="flex flex-wrap gap-3 text-[12px] text-[var(--life-text-muted)]">
            <span>Гроші {formatMinor(active.liquid_minor)}</span>
            <span>Майно {formatMinor(active.assets_minor)}</span>
            <span className={active.debts_minor > 0 ? 'text-[#B62539]' : ''}>
              Борги {formatMinor(active.debts_minor)}
            </span>
            {series.length >= 2 && (
              <span className={`font-semibold ${deltaMinor >= 0 ? 'text-[#007650]' : 'text-[#B62539]'}`}>
                {deltaMinor >= 0 ? '+' : ''}
                {formatMinor(deltaMinor)} за період
              </span>
            )}
          </div>
        </div>
      )}

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible" role="img" aria-label="Графік чистого капіталу">
        <defs>
          <linearGradient id="netWorthFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1646CB" stopOpacity="0.20" />
            <stop offset="100%" stopColor="#1646CB" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#netWorthFill)" />
        <path d={linePath} fill="none" stroke="#1646CB" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {coords.map((c, idx) => (
          <g key={c.pt.month} className="cursor-pointer" onMouseEnter={() => setHoverIdx(idx)} onClick={() => setHoverIdx(idx)}>
            <circle cx={c.x} cy={c.y} r="14" fill="transparent" />
            <circle
              cx={c.x}
              cy={c.y}
              r={idx === safeIdx ? 5.5 : 3.5}
              fill={idx === safeIdx ? '#141518' : '#FFFFFF'}
              stroke="#1646CB"
              strokeWidth="2.5"
            />
          </g>
        ))}
      </svg>

      <div className="flex justify-between px-1 text-[11.5px] font-medium text-[var(--life-text-subtle)]">
        {series.map((pt, idx) => (
          <button
            key={pt.month}
            type="button"
            onClick={() => setHoverIdx(idx)}
            className={idx === safeIdx ? 'font-semibold text-[#141518]' : 'hover:text-[#141518]'}
          >
            {formatUkShortMonth(pt.month)}
          </button>
        ))}
      </div>
    </div>
  );
}

/* 4. Debt Payoff Curve — answers "Як швидко зменшиться тіло боргу до нуля?" */
export function DebtPayoffChart({
  rows,
  initialMinor,
}: {
  rows: DebtScheduleRow[];
  initialMinor: number;
}) {
  if (rows.length === 0 || initialMinor <= 0) return null;

  const sampled =
    rows.length <= 24
      ? rows
      : rows.filter((_, idx) => idx === 0 || idx === rows.length - 1 || idx % Math.ceil(rows.length / 20) === 0);

  const points = [{ label: 'Зараз', remaining: initialMinor }, ...sampled.map((r) => ({ label: r.date.slice(0, 7), remaining: r.remaining_minor }))];

  const width = 420;
  const height = 128;
  const padX = 12;
  const padY = 14;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const coords = points.map((p, idx) => {
    const x = points.length === 1 ? padX : padX + (idx / (points.length - 1)) * plotW;
    const y = padY + plotH - (p.remaining / initialMinor) * plotH;
    return { x, y, ...p };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(height - 4).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(height - 4).toFixed(1)} Z`;

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Крива погашення боргу">
        <defs>
          <linearGradient id="debtCurveFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6C3CCE" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#6C3CCE" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#debtCurveFill)" />
        <path d={linePath} fill="none" stroke="#6C3CCE" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={coords[0].x} cy={coords[0].y} r="4" fill="#6C3CCE" />
        <circle cx={coords[coords.length - 1].x} cy={coords[coords.length - 1].y} r="4.5" fill="#007650" />
      </svg>
      <div className="flex items-center justify-between text-[11.5px] text-[var(--life-text-muted)] tabular-nums">
        <span>Старт · {formatMinor(initialMinor)}</span>
        <span className="font-semibold text-[#007650]">0,00 ₴ · {rows[rows.length - 1].date.split('-').reverse().join('.')}</span>
      </div>
    </div>
  );
}
