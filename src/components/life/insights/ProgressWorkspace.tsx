'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Flame,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { EmptyState } from '@/components/life/ui/EmptyState';
import ui from '@/components/life/ui/ui.module.css';
import type {
  ActivityHeatmap,
  ProgressAchievement,
  SphereLevelCard,
} from '@/lib/life/domain/insights';
import { formatMinor } from '@/lib/life/domain/money';

const HEAT_COLORS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'rgba(20,21,24,0.06)',
  1: '#C9F0C4',
  2: '#6EE7B7',
  3: '#10B981',
  4: '#0A7A53',
};

const MONDAY_LABELS = ['Пн', '', 'Ср', '', 'Пт', '', 'Нд'];
const SUNDAY_LABELS = ['Нд', '', 'Вт', '', 'Чт', '', 'Сб'];

function DotRail({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const filled = Math.round((clamped / 100) * 10);
  return (
    <div className="flex items-center gap-1">
      <span className="sr-only">Прогрес до наступного рівня: {clamped}%</span>
      {Array.from({ length: 10 }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="h-[5px] w-[5px] rounded-full"
          style={{ backgroundColor: i < filled ? '#141518' : 'rgba(20,21,24,0.16)' }}
        />
      ))}
    </div>
  );
}

export function ProgressWorkspace({
  heatmap,
  weekStartsOn = 1,
  sphereLevels,
  achievements,
  weekBlocksDone,
  weekBlocksTarget,
  weekBlockMinutes,
  weekTasksDone,
  weekHeavyShifts,
  bestStreakCount,
  bestStreakUnit,
  bestStreakTitle,
  totalSavingsMinor,
}: {
  heatmap: ActivityHeatmap;
  weekStartsOn?: 1 | 7;
  sphereLevels: readonly SphereLevelCard[];
  achievements: readonly ProgressAchievement[];
  weekBlocksDone: number;
  weekBlocksTarget: number;
  weekBlockMinutes: number;
  weekTasksDone: number;
  weekHeavyShifts: number;
  bestStreakCount: number;
  bestStreakUnit: 'days' | 'weeks';
  bestStreakTitle: string;
  totalSavingsMinor: number;
}) {
  const [selectedDay, setSelectedDay] = useState<{ day: string; count: number } | null>(null);
  const weekdayLabels = weekStartsOn === 7 ? SUNDAY_LABELS : MONDAY_LABELS;

  // Organize 112 cells into 16 vertical columns of 7 days
  const weeks: (typeof heatmap.cells)[] = [];
  for (let w = 0; w < heatmap.cells.length; w += 7) {
    weeks.push(heatmap.cells.slice(w, w + 7));
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-[-0.03em] leading-tight text-[#141518]">
            Мій прогрес
          </h1>
          <p className="text-[13.5px] text-[var(--life-text-muted)]">
            Реальний рух без самокритики — твій ритм, активність за 16 тижнів, рівні сфер і досягнення.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/life/analytics"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-medium text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.06)] hover:bg-black/5"
          >
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            Аналітика цифр
          </Link>
          <Link
            href="/life/me"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA]"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Профіль «Я»
          </Link>
        </div>
      </header>

      {/* Obsidian Rhythm Hero */}
      <section
        className="rounded-[26px] p-6 text-[#FCFCFA] shadow-[0_14px_34px_-16px_rgba(20,21,24,0.55)]"
        style={{
          background: 'linear-gradient(148deg, #141518 0%, #242138 56%, #3B2F63 100%)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-[20px] font-semibold tracking-[-0.025em]">Твій живий ритм тижня</h2>
            <p className="text-[13px] text-white/70">
              Кожен фокус-блок, виконана задача і міні-звичка працюють на твою дистанцію.
            </p>
          </div>
          {totalSavingsMinor > 0 && (
            <span className="rounded-full bg-[#C9F0C4]/20 px-3 py-1 text-[12.5px] font-semibold text-[#C9F0C4] tabular-nums">
              Економія звичок: +{formatMinor(totalSavingsMinor)}
            </span>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-[18px] bg-white/10 p-3.5">
            <span className="text-[12px] text-white/70">Стратегічні блоки</span>
            <strong className="mt-1 block text-[22px] font-bold tabular-nums">
              {weekBlocksDone} із {weekBlocksTarget}
            </strong>
            <span className="text-[11.5px] text-white/60 tabular-nums">По {weekBlockMinutes} хв</span>
          </div>

          <div className="rounded-[18px] bg-white/10 p-3.5">
            <span className="text-[12px] text-white/70">Задач за тиждень</span>
            <strong className="mt-1 block text-[22px] font-bold tabular-nums">{weekTasksDone}</strong>
            <span className="text-[11.5px] text-white/60">Важких змін: {weekHeavyShifts}</span>
          </div>

          <div className="rounded-[18px] bg-white/10 p-3.5">
            <span className="text-[12px] text-white/70">Найкраща серія</span>
            <strong className="mt-1 block text-[22px] font-bold tabular-nums">
              {bestStreakCount > 0
                ? `${bestStreakCount} ${bestStreakUnit === 'weeks' ? 'тиж.' : 'дн.'}`
                : 'Старт'}
            </strong>
            <span className="block truncate text-[11.5px] text-white/60">
              {bestStreakTitle || 'Відміть першу звичку'}
            </span>
          </div>

          <div className="rounded-[18px] bg-white/10 p-3.5">
            <span className="text-[12px] text-white/70">Активних днів (16 тиж.)</span>
            <strong className="mt-1 block text-[22px] font-bold tabular-nums">
              {heatmap.activeDays}
            </strong>
            <span className="text-[11.5px] text-white/60 tabular-nums">
              Усього дій: {heatmap.totalActions}
            </span>
          </div>
        </div>
      </section>

      {/* 16-Week Activity Heatmap */}
      <section className={`${ui.studioTile} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
              Теплова карта активності (16 тижнів)
            </h2>
            <p aria-live="polite" className="text-[12.5px] text-[var(--life-text-muted)]">
              {selectedDay
                ? `${selectedDay.day.split('-').reverse().join('.')} · ${selectedDay.count} завершених дій (задачі + звички + тренування)`
                : 'Натисни на будь-який день, щоб побачити кількість завершених дій.'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11.5px] text-[var(--life-text-muted)]">
            <span>Менше</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                className="h-3.5 w-3.5 rounded-[4px]"
                style={{ backgroundColor: HEAT_COLORS[lvl] }}
                aria-hidden="true"
              />
            ))}
            <span>Більше</span>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="inline-flex gap-1.5">
            <div className="grid grid-rows-7 gap-1.5 pr-1 text-[10.5px] text-[var(--life-text-subtle)]">
              {weekdayLabels.map((lbl, idx) => (
                <span key={idx} className="flex h-5 items-center sm:h-4.5">
                  {lbl}
                </span>
              ))}
            </div>
            {weeks.map((week, wi) => (
              <div key={wi} className="grid grid-rows-7 gap-1.5">
                {week.map((cell) => (
                  <button
                    key={cell.day}
                    type="button"
                    disabled={cell.future}
                    onClick={() => setSelectedDay({ day: cell.day, count: cell.count })}
                    title={cell.future ? `${cell.day}: майбутній день` : `${cell.day}: ${cell.count} дій`}
                    aria-label={
                      cell.future ? `${cell.day}: майбутній день` : `${cell.day}: ${cell.count} дій`
                    }
                    className={`h-5 w-5 rounded-[5px] transition-transform hover:scale-110 disabled:opacity-20 sm:h-4.5 sm:w-4.5 ${
                      selectedDay?.day === cell.day ? 'ring-2 ring-[#141518]' : ''
                    }`}
                    style={{ backgroundColor: HEAT_COLORS[cell.level] }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sphere Levels Bento + Real Achievements */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
              Рівні 9 сфер
            </h2>
            <Link
              href="/life/areas"
              className="text-[13px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
            >
              Усі сфери →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1">
            {sphereLevels.map((sphere) => (
              <Link
                key={sphere.key}
                href={sphere.key === 'finance' ? '/life/finance' : `/life/areas?area=${sphere.key}`}
                className="flex flex-col justify-between gap-3 rounded-[20px] p-4 transition-transform duration-150 hover:-translate-y-0.5"
                style={{ backgroundColor: sphere.surface }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14.5px] font-semibold text-[#141518]">{sphere.label}</span>
                  <span className="rounded-full bg-white/70 px-2 py-0.5 text-[11px] font-bold text-[#141518] tabular-nums">
                    Рів. {sphere.level}
                  </span>
                </div>
                <div className="space-y-1.5">
                  <DotRail pct={sphere.progressPct} />
                  <p className="text-[11.5px] tabular-nums" style={{ color: sphere.inkMuted }}>
                    {sphere.tasksDone} задач · {sphere.habitsDone} звичок
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className={`${ui.studioTile} space-y-3 lg:col-span-5`}>
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
              <Trophy className="h-4.5 w-4.5 text-[#9A5508]" aria-hidden="true" />
              Досягнення і віхи
            </h2>
          </div>

          {achievements.length === 0 ? (
            <EmptyState
              icon={<Award className="h-5 w-5" />}
              title="Перші віхи попереду"
              description="Закрий ціль, велику задачу-моноліт або тримай звичку 3+ дні — вони автоматично зафіксуються тут."
            />
          ) : (
            <ul className="divide-y divide-[var(--life-separator)]">
              {achievements.map((item) => (
                <li key={item.id} className="flex items-start gap-2.5 py-2.5">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--life-surface-subtle)] text-[#141518]">
                    {item.kind === 'aim' ? (
                      <Target className="h-3.5 w-3.5 text-[#0A7A53]" aria-hidden="true" />
                    ) : item.kind === 'streak' ? (
                      <Flame className="h-3.5 w-3.5 text-[#B5451B]" aria-hidden="true" />
                    ) : item.kind === 'savings' ? (
                      <TrendingUp className="h-3.5 w-3.5 text-[#1646CB]" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#0A7A53]" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold text-[#141518]">{item.title}</p>
                    <p className="text-[12px] text-[var(--life-text-muted)]">
                      {item.detail} · {item.day.split('-').reverse().join('.')}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
