'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Flame,
  Lightbulb,
  Trophy,
  Wallet,
} from 'lucide-react';
import { SegmentedControl } from '@/components/life/ui/SegmentedControl';
import ui from '@/components/life/ui/ui.module.css';
import { formatSleepUk } from '@/lib/life/domain/areas';
import { formatDurationUk } from '@/lib/life/domain/hierarchy';
import type { PeriodAnalyticsResult } from '@/lib/life/domain/insights';
import { formatMinor } from '@/lib/life/domain/money';

type PeriodKey = '7' | '30' | '90';

function DeltaBadge({ pct }: { pct: number | null }) {
  if (pct === null) return null;
  if (pct === 0) {
    return (
      <span className="inline-flex items-center rounded-full bg-[#EFEFEC] px-2 py-0.5 text-[11px] font-semibold text-[#5A5F68] tabular-nums">
        0%
      </span>
    );
  }
  const positive = pct > 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
        positive ? 'bg-[#C9F0C4] text-[#0A7A53]' : 'bg-[#FEE2E2] text-[#B62539]'
      }`}
    >
      {positive ? (
        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
      ) : (
        <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
      )}
      {positive ? `+${pct}%` : `${pct}%`}
    </span>
  );
}

export function AnalyticsWorkspace({
  analytics7,
  analytics30,
  analytics90,
}: {
  analytics7: PeriodAnalyticsResult;
  analytics30: PeriodAnalyticsResult;
  analytics90: PeriodAnalyticsResult;
}) {
  const [period, setPeriod] = useState<PeriodKey>('30');
  const data = period === '7' ? analytics7 : period === '30' ? analytics30 : analytics90;

  const maxBar = Math.max(
    1,
    ...data.dailyBars.map((b) => b.tasks + b.habits),
  );
  const maxArea = Math.max(1, ...data.areaBreakdown.map((a) => a.count));

  const healthHeadline = data.avgSleepMinutes
    ? formatSleepUk(data.avgSleepMinutes)
    : data.avgSteps !== null
      ? `${data.avgSteps.toLocaleString('uk-UA')} крок.`
      : data.trainingMinutes > 0
        ? `${data.trainingMinutes} хв`
        : 'Без записів';

  const healthSubline = data.avgSleepMinutes
    ? data.avgSteps !== null
      ? `${data.avgSteps.toLocaleString('uk-UA')} крок./день · ${data.trainingMinutes} хв трен.`
      : `Тренувань: ${data.trainingMinutes} хв`
    : data.avgSteps !== null
      ? `Сон не записано · ${data.trainingMinutes} хв трен.`
      : 'Додай сон або кроки у Здоров’ї';

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-[-0.03em] leading-tight text-[#141518]">
            Аналітика
          </h1>
          <p className="text-[13.5px] text-[var(--life-text-muted)]">
            Порівняння періодів, фінансовий потік, динаміка задач і чесні міжсферні закономірності.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl<PeriodKey>
            ariaLabel="Період аналітики"
            value={period}
            onChange={setPeriod}
            options={[
              { value: '7', label: '7 днів' },
              { value: '30', label: '30 днів' },
              { value: '90', label: '90 днів' },
            ]}
          />
          <Link
            href="/life/progress"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-medium text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.06)] hover:bg-black/5"
          >
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
            Прогрес
          </Link>
        </div>
      </header>

      {/* 5 Focused KPI Cards (per kpi-dashboard-design: 5-7 KPIs max with deltas) */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-[22px] bg-[#141518] p-4.5 text-[#FCFCFA] space-y-1.5 sm:col-span-2 lg:col-span-1">
          <span className="flex items-center gap-1.5 text-[12px] text-white/70">
            <Wallet className="h-3.5 w-3.5 text-[#C8DFFE]" aria-hidden="true" />
            Чистий потік ({data.days} дн.)
          </span>
          <strong className="block text-[21px] font-bold tracking-tight whitespace-nowrap tabular-nums">
            {data.netMinor >= 0 ? `+${formatMinor(data.netMinor)}` : formatMinor(data.netMinor)}
          </strong>
          <span className="block text-[11.5px] text-white/65 tabular-nums">
            {data.savingsRatePct !== null ? `Заощадження: ${data.savingsRatePct}%` : 'Без доходів за період'}
          </span>
        </div>

        <div className={`${ui.studioTile} space-y-1.5`}>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 text-[12px] text-[var(--life-text-muted)]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#1646CB]" aria-hidden="true" />
              Закрито задач
            </span>
            <DeltaBadge pct={data.tasksDeltaPct} />
          </div>
          <strong className="block text-[22px] font-bold text-[#141518] tabular-nums">
            {data.tasksDone}
          </strong>
          <span className="block text-[11.5px] text-[var(--life-text-muted)] tabular-nums">
            {data.loggedMinutes > 0
              ? `Записано: ${formatDurationUk(data.loggedMinutes)}`
              : `Попередній період: ${data.tasksPrevDone}`}
          </span>
        </div>

        <div className="rounded-[22px] bg-[#C9F0C4] p-4.5 space-y-1.5">
          <span className="flex items-center gap-1 text-[12px] font-medium text-[#2B4A2D]">
            <Flame className="h-3.5 w-3.5 text-[#0A7A53]" aria-hidden="true" />
            Стабільність звичок
          </span>
          <strong className="block text-[22px] font-bold text-[#141518] tabular-nums">
            {data.habitConsistencyPct}%
          </strong>
          <span className="block text-[11.5px] text-[#2B4A2D] tabular-nums">
            {data.limitSavingsMinor > 0
              ? `Економія: +${formatMinor(data.limitSavingsMinor)}`
              : `${data.habitCompletions} відміток (раніше ${data.habitPrevCompletions})`}
          </span>
        </div>

        <div className="rounded-[22px] bg-[#BEEBF5] p-4.5 space-y-1.5">
          <span className="flex items-center gap-1 text-[12px] font-medium text-[#224752]">
            <Activity className="h-3.5 w-3.5 text-[#0E6B80]" aria-hidden="true" />
            Сон і рух
          </span>
          <strong className="block text-[20px] font-bold text-[#141518] tabular-nums">
            {healthHeadline}
          </strong>
          <span className="block text-[11.5px] text-[#224752] tabular-nums">
            {healthSubline}
          </span>
        </div>

        <div className="rounded-[22px] bg-[#C8DFFE] p-4.5 space-y-1.5">
          <span className="text-[12px] font-medium text-[#324259]">Дохід / Витрата</span>
          <strong className="block text-[16px] font-bold text-[#007650] whitespace-nowrap tabular-nums">
            +{formatMinor(data.incomeMinor)}
          </strong>
          <span className="block text-[14px] font-semibold text-[#B62539] whitespace-nowrap tabular-nums">
            −{formatMinor(data.expenseMinor)}
          </span>
        </div>
      </section>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Stacked Activity Trend Chart */}
        <section className={`${ui.studioTile} space-y-4 lg:col-span-7`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
                Динаміка задач і звичок ({data.days} дн.)
              </h2>
              <p className="text-[12px] text-[var(--life-text-muted)]">
                Темні — задачі · зелені — виконані звички
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11.5px] text-[var(--life-text-muted)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#141518]" aria-hidden="true" />
                Задачі
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0A7A53]" aria-hidden="true" />
                Звички
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <svg
              viewBox={`0 0 ${Math.max(210, data.dailyBars.length * 36)} 130`}
              className="h-36 w-full"
              role="img"
              aria-labelledby="analytics-chart-title analytics-chart-desc"
            >
              <title id="analytics-chart-title">
                Динаміка задач та звичок за {data.days} днів
              </title>
              <desc id="analytics-chart-desc">
                Усього за період: {data.tasksDone} закритих задач та {data.habitCompletions} виконаних звичок.
              </desc>
              {data.dailyBars.map((b, idx) => {
                const total = b.tasks + b.habits;
                const totalH = total > 0 ? Math.max(6, Math.round((total / maxBar) * 108)) : 3;
                const taskH = total > 0 ? Math.round((b.tasks / total) * totalH) : 0;
                const habitH = totalH - taskH;
                const x = idx * 36 + 8;
                return (
                  <g key={`${b.label}-${idx}`}>
                    <title>{`${b.label}: ${b.tasks} задач, ${b.habits} звичок`}</title>
                    {habitH > 0 && (
                      <rect
                        x={x}
                        y={114 - totalH}
                        width="20"
                        height={habitH}
                        rx="5"
                        fill="#0A7A53"
                        opacity={0.78}
                      />
                    )}
                    {taskH > 0 && (
                      <rect
                        x={x}
                        y={114 - taskH}
                        width="20"
                        height={taskH}
                        rx="5"
                        fill="#141518"
                      />
                    )}
                    {total === 0 && (
                      <rect
                        x={x}
                        y={111}
                        width="20"
                        height={3}
                        rx="1.5"
                        fill="#141518"
                        opacity={0.1}
                      />
                    )}
                  </g>
                );
              })}
            </svg>
            <div
              className="grid text-center text-[10.5px] text-[var(--life-text-subtle)] tabular-nums"
              style={{ gridTemplateColumns: `repeat(${data.dailyBars.length}, minmax(0, 1fr))` }}
            >
              {data.dailyBars.map((b, i) => (
                <span
                  key={`${b.label}-${i}`}
                  className={
                    data.dailyBars.length > 7 && i % 2 === 1 ? 'hidden sm:inline' : ''
                  }
                >
                  {b.label}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Sphere Breakdown */}
        <section className={`${ui.studioTile} space-y-4 lg:col-span-5`}>
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
              Куди йшла енергія ({data.days} дн.)
            </h2>
            <p className="text-[12px] text-[var(--life-text-muted)]">
              Розподіл закритих задач і звичок по сферах
            </p>
          </div>

          {data.areaBreakdown.length === 0 ? (
            <p className="py-6 text-[13px] text-[var(--life-text-muted)]">
              Поки недостатньо завершених дій за цей період.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {data.areaBreakdown.slice(0, 6).map((item) => {
                const widthPct = Math.max(8, Math.round((item.count / maxArea) * 100));
                return (
                  <li key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-medium text-[#141518]">{item.label}</span>
                      <span className="font-semibold text-[var(--life-text-muted)] tabular-nums">
                        {item.count}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--life-surface-subtle)]">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${widthPct}%`, backgroundColor: item.color }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Honest Cross-Sphere Insights */}
      <section className={`${ui.studioTile} space-y-3`}>
        <h2 className="flex items-center gap-2 text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
          <Lightbulb className="h-4.5 w-4.5 text-[#B45309]" aria-hidden="true" />
          Чесні спостереження за {data.days} днів
        </h2>
        {data.correlations.length === 0 ? (
          <p className="text-[13.5px] text-[var(--life-text-muted)]">
            Накопич ще кілька днів із задачами, звичками або сном — тут автоматично з’являться реальні закономірності без вигадок.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {data.correlations.map((text, idx) => (
              <li
                key={idx}
                className="rounded-[16px] bg-[var(--life-surface-subtle)] p-3.5 text-[13px] leading-relaxed text-[#141518]"
              >
                {text}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
