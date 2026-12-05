"use client";

import Link from "next/link";
import { BentoCell, CardStat } from "@/components/ui/BentoCell";
import { Badge } from "@/components/ui/Badge";
import { Meter } from "@/components/charts/Meter";
import type { AnalyticsData } from "@/lib/data-analytics";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import { cn } from "@/lib/utils/cn";

export function AnalyticsRepairsTab({ data }: { data: AnalyticsData }) {
  const rep = data.repairsAnalytics;
  if (!rep) return null;

  const topModels = data.modelAnalytics.slice(0, 6);
  const maxScore = Math.max(...topModels.map((m) => m.demand_score), 1);

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12">
      {/* РЯД 1: ВИРУЧКА ТА ПРИБУТОК СЕРВІСУ (4) + SLA ТА ШВИДКІСТЬ (4) + ГАРАНТІЇ ТА АУТСОРС (4) */}
      <BentoCell
        span={4}
        title="Економіка ремонтів"
        action={
          <Link href="/admin/repairs" className="text-xs font-medium text-accent-ink hover:underline">
            Ремонти →
          </Link>
        }
      >
        <CardStat value={uah(rep.totalProfit)} unit="чистий прибуток">
          <span>виторг {uah(rep.totalRevenue)}</span>
        </CardStat>
        <div className="mt-auto space-y-2 border-t border-border pt-3 text-xs text-muted tabular">
          <div className="flex justify-between">
            <span>Видано (закрито) за період</span>
            <span className="font-semibold text-ink">{rep.completedCount}</span>
          </div>
          <div className="flex justify-between">
            <span>Прийнято нових / Відмов</span>
            <span className="font-medium text-ink">
              {rep.intakeCount} / <span className="text-danger">{rep.cancelledCount}</span>
            </span>
          </div>
          <div className="flex justify-between">
            <span>Середній чек ремонту</span>
            <span className="font-semibold text-ink">{uah(rep.avgCheck)}</span>
          </div>
        </div>
      </BentoCell>

      <BentoCell span={4} title="Швидкість та SLA сервісу">
        <CardStat
          value={rep.avgCycleDays !== null ? `${rep.avgCycleDays} дн` : "—"}
          unit="середній цикл"
        >
          {rep.slaOnTimePct !== null ? (
            <span className={rep.slaOnTimePct >= 80 ? "text-success" : "text-warning"}>
              {rep.slaOnTimePct}% вчасно
            </span>
          ) : (
            <span>без дедлайнів</span>
          )}
        </CardStat>
        <div className="mt-auto space-y-2 border-t border-border pt-3 text-xs text-muted tabular">
          <div className="flex justify-between">
            <span>Прострочено зараз у роботі</span>
            <Badge tone={rep.overdueActiveCount > 0 ? "danger" : "success"}>
              {rep.overdueActiveCount} {pluralUk(rep.overdueActiveCount, "ремонт", "ремонти", "ремонтів")}
            </Badge>
          </div>
          <div className="flex justify-between">
            <span>Ремонтів із плановою датою (SLA)</span>
            <span className="font-medium text-ink">{rep.slaMeasuredCount}</span>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-faint">
          Цикл показує, скільки днів клієнт чекає пристрій від прийому до видачі.
        </p>
      </BentoCell>

      <BentoCell span={4} title="Гарантії та сторонній СЦ">
        <CardStat value={`${rep.warrantyRatePct}%`} unit="гарантійні">
          <span>
            {rep.warrantyCount} {pluralUk(rep.warrantyCount, "звернення", "звернення", "звернень")}
          </span>
        </CardStat>
        <div className="mt-auto space-y-2 border-t border-border pt-3 text-xs text-muted tabular">
          <div className="flex justify-between">
            <span>Передано в сторонній СЦ</span>
            <span className="font-medium text-ink">{rep.externalScCount}</span>
          </div>
          <div className="flex justify-between">
            <span>Витрати на сторонній СЦ</span>
            <span className="font-semibold text-ink">{uah(rep.externalScCost)}</span>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-faint">
          Зростання гарантій &gt;10% сигналізує про брак запчастин або поспіх при видачі.
        </p>
      </BentoCell>

      {/* РЯД 2: ЕФЕКТИВНІСТЬ МАЙСТРІВ (8) + ТОП МОДЕЛЕЙ У СЕРВІСІ (4) */}
      <BentoCell span={8} title="Ефективність майстрів (закриті ремонти)">
        {rep.masters.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted">
            За обраний період немає закритих ремонтів
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="pb-2 font-medium">Майстер</th>
                  <th className="pb-2 text-right font-medium">Закрито</th>
                  <th className="pb-2 text-right font-medium">Виторг</th>
                  <th className="pb-2 text-right font-medium">Прибуток</th>
                  <th className="pb-2 text-right font-medium">Маржа</th>
                  <th className="pb-2 text-right font-medium">Сер. чек</th>
                  <th className="pb-2 text-right font-medium">Цикл</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 tabular">
                {rep.masters.map((m) => (
                  <tr key={m.id} className="transition-colors hover:bg-hover/60">
                    <td className="py-2.5 font-medium text-ink">
                      {m.name}
                      {m.warrantyCount > 0 && (
                        <span className="ml-1.5 text-[11px] text-warning">
                          ({m.warrantyCount} гар.)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-right text-muted">{m.count}</td>
                    <td className="py-2.5 text-right text-ink">{uah(m.revenue)}</td>
                    <td
                      className={cn(
                        "py-2.5 text-right font-semibold",
                        m.profit < 0 ? "text-danger" : "text-ink",
                      )}
                    >
                      {uah(m.profit)}
                    </td>
                    <td className="py-2.5 text-right text-accent-ink">{m.marginPct}%</td>
                    <td className="py-2.5 text-right text-muted">{uah(m.avgCheck)}</td>
                    <td className="py-2.5 text-right text-muted">{m.avgDays} дн</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </BentoCell>

      <BentoCell span={4} title="Топ моделей у ремонті">
        {topModels.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted">Немає даних по моделях</p>
        ) : (
          <div className="space-y-3">
            {topModels.map((m, i) => {
              const pct = Math.round((m.demand_score / maxScore) * 100);
              return (
                <div key={`${m.brand}-${m.model}-${i}`}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="truncate font-medium text-ink">
                      {m.brand} {m.model}
                    </span>
                    <span className="shrink-0 text-muted tabular">{m.repair_count} рем.</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Meter value={pct} className="flex-1" />
                    <span className="w-10 text-right text-xs font-semibold text-accent-ink tabular">
                      {m.avg_margin}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </BentoCell>
    </div>
  );
}

