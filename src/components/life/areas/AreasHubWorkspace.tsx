'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Car,
  ChefHat,
  HeartPulse,
  Home,
  LayoutGrid,
  Sparkles,
  Store,
  Users,
  Wallet,
} from 'lucide-react';
import {
  AREA_DEFINITIONS,
  buildAreaHubCards,
  type AreaKey,
  type LifeAreaEntityRow,
  type LifeAreaEventRow,
  type LifeMealRow,
  type LifeMeasurementRow,
} from '@/lib/life/domain/areas';
import type { LifeTaskRow } from '@/lib/life/domain/tasks';
import { CarAreaModule } from './CarAreaModule';
import { HealthAreaModule } from './HealthAreaModule';
import { KitchenAreaModule } from './KitchenAreaModule';
import { PeopleAreaModule } from './PeopleAreaModule';
import { StudioAreaModule } from './StudioAreaModule';

function AreaIcon({ area, className = 'h-4 w-4' }: { area: AreaKey; className?: string }) {
  switch (area) {
    case 'kitchen':
      return <ChefHat className={className} aria-hidden="true" />;
    case 'health':
      return <HeartPulse className={className} aria-hidden="true" />;
    case 'people':
      return <Users className={className} aria-hidden="true" />;
    case 'car':
      return <Car className={className} aria-hidden="true" />;
    case 'home':
      return <Home className={className} aria-hidden="true" />;
    case 'shop':
      return <Store className={className} aria-hidden="true" />;
    case 'growth':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'personal':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'finance':
      return <Wallet className={className} aria-hidden="true" />;
  }
}

export function AreasHubWorkspace({
  activeArea,
  entities,
  events,
  measurements,
  meals,
  tasks,
  today,
}: {
  activeArea: AreaKey | null;
  entities: readonly LifeAreaEntityRow[];
  events: readonly LifeAreaEventRow[];
  measurements: readonly LifeMeasurementRow[];
  meals: readonly LifeMealRow[];
  tasks: readonly LifeTaskRow[];
  today: string;
}) {
  const hubCards = useMemo(
    () =>
      buildAreaHubCards({
        entities,
        events,
        measurements,
        meals,
        tasks,
        today,
      }),
    [entities, events, measurements, meals, tasks, today],
  );

  const navAreas = AREA_DEFINITIONS.filter((a) => a.key !== 'finance');

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-8">
      {/* Top Area Switcher Rail */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {activeArea ? (
              <Link
                href="/life/areas"
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Усі сфери
              </Link>
            ) : (
              <h1 className="text-[26px] font-bold tracking-[-0.03em] leading-tight text-[#141518]">
                Сфери життя
              </h1>
            )}
            {!activeArea && (
              <p className="text-[13.5px] text-[var(--life-text-muted)]">
                Кожна сфера працює як окремий інструмент — рецепти, здоров’я, гараж, близькі, дім і CEO-пульт.
              </p>
            )}
          </div>
        </div>

        <nav
          aria-label="Навігація по сферах"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]"
        >
          <Link
            href="/life/areas"
            className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
              activeArea === null
                ? 'bg-[#141518] text-[#FCFCFA]'
                : 'bg-white text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.05)] hover:bg-black/5'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            Усі сфери
          </Link>
          {navAreas.map((area) => {
            const selected = activeArea === area.key;
            return (
              <Link
                key={area.key}
                href={area.href}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
                  selected
                    ? 'bg-[#141518] text-[#FCFCFA]'
                    : 'bg-white text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.05)] hover:bg-black/5'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: selected ? area.surface : area.accent }}
                  aria-hidden="true"
                />
                {area.label}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* HUB OVERVIEW: Borderless Vibrant Bento of all 9 Areas */}
      {activeArea === null && (
        <section
          aria-label="Картки сфер"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {hubCards.map((card) => (
            <Link
              key={card.key}
              href={card.href}
              className="group flex min-h-[156px] flex-col justify-between gap-4 rounded-[24px] p-5 transition-transform duration-150 hover:-translate-y-0.5"
              style={{ backgroundColor: card.surface }}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/65 px-3 py-1 text-[12px] font-semibold text-[#141518]">
                  <AreaIcon area={card.key} className="h-3.5 w-3.5" />
                  {card.badge}
                </span>
                {card.overdueCount > 0 ? (
                  <span className="rounded-full bg-[#B62539] px-2.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                    Прострочено {card.overdueCount}
                  </span>
                ) : (
                  <ArrowUpRight
                    className="h-4.5 w-4.5 text-[#141518]/50 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#141518]"
                    aria-hidden="true"
                  />
                )}
              </div>

              <div className="space-y-1">
                <h2 className="text-[20px] font-semibold tracking-[-0.028em] text-[#141518]">
                  {card.label}
                </h2>
                <p className="text-[13px] leading-snug" style={{ color: card.inkMuted }}>
                  {card.headline}
                </p>
              </div>
            </Link>
          ))}
        </section>
      )}

      {/* SPECIALIZED AAA AREA MODULES */}
      {activeArea === 'kitchen' && <KitchenAreaModule events={events} today={today} />}
      {activeArea === 'health' && (
        <HealthAreaModule measurements={measurements} meals={meals} today={today} />
      )}
      {activeArea === 'people' && (
        <PeopleAreaModule entities={entities} events={events} today={today} />
      )}
      {activeArea === 'car' && (
        <CarAreaModule entities={entities} events={events} today={today} />
      )}
      {(activeArea === 'home' ||
        activeArea === 'shop' ||
        activeArea === 'growth' ||
        activeArea === 'personal') && (
        <StudioAreaModule
          key={activeArea}
          area={activeArea}
          entities={entities}
          events={events}
          today={today}
        />
      )}
    </div>
  );
}
