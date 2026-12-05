"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BentoCell } from "@/components/ui/BentoCell";
import type { AnalyticsData } from "@/lib/data-analytics";
import { uah } from "@/lib/utils/money";
import { cn } from "@/lib/utils/cn";
import {
  B2BPartnerShareWidget,
  CrossSellWidget,
  RefurbishmentWidget,
  RevenueHeatmapWidget,
  SalesVelocityMatrix,
} from "@/components/dashboard/Widgets";

export function AnalyticsUnitTab({ data }: { data: AnalyticsData }) {
  const router = useRouter();

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12">
      {/* РЯД 1: РЕФЕРБІШМЕНТ (4) + B2B (4) + КРОС-СЕЛ (4) */}
      <div className="md:col-span-3 lg:col-span-4">
        <RefurbishmentWidget
          capital={data.refurbishmentCapital}
          margin={data.refurbishmentMargin}
          onClick={() => router.push("/admin/devices")}
        />
      </div>

      <div className="md:col-span-3 lg:col-span-4">
        <B2BPartnerShareWidget
          share={data.partnerVolumeShare}
          revenue={data.partnerRevenueTotal}
        />
      </div>

      <div className="md:col-span-6 lg:col-span-4">
        <CrossSellWidget
          conversionRate={data.crossSellConversionRate}
          revenue={data.crossSellRevenue}
          dealsCount={data.crossSellDealsCount}
        />
      </div>

      {/* РЯД 2: ДЖЕРЕЛА ТЕХНІКИ (6) + CAPITAL ROI ПО МОДЕЛЯХ (6) */}
      <BentoCell
        span={6}
        title="Джерела техніки (ROI на капітал)"
        action={
          <Link href="/admin/devices" className="text-xs font-medium text-accent-ink hover:underline">
            Техніка →
          </Link>
        }
      >
        {data.deviceSources.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted">
            За обраний період немає проданих пристроїв із зафіксованим джерелом
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="pb-2 font-medium">Джерело</th>
                  <th className="pb-2 text-right font-medium">Шт</th>
                  <th className="pb-2 text-right font-medium">Обіг, дн</th>
                  <th className="pb-2 text-right font-medium">Прибуток</th>
                  <th className="pb-2 text-right font-medium">Маржа</th>
                  <th className="pb-2 text-right font-medium">ROI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 tabular">
                {data.deviceSources.map((s) => (
                  <tr key={s.source} className="transition-colors hover:bg-hover/60">
                    <td className="py-2.5 font-medium text-ink">{s.label}</td>
                    <td className="py-2.5 text-right text-muted">{s.count}</td>
                    <td className="py-2.5 text-right text-muted">{s.avgDaysToSell} д</td>
                    <td
                      className={cn(
                        "py-2.5 text-right font-semibold",
                        s.profit < 0 ? "text-danger" : "text-ink",
                      )}
                    >
                      {uah(s.profit)}
                    </td>
                    <td className="py-2.5 text-right text-muted">{s.marginPct}%</td>
                    <td
                      className={cn(
                        "py-2.5 text-right font-semibold",
                        s.roiPct >= 25 ? "text-success" : s.roiPct < 0 ? "text-danger" : "text-accent-ink",
                      )}
                    >
                      {s.roiPct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </BentoCell>

      <BentoCell span={6} title="Capital ROI по моделях та активний реферб">
        {data.modelCapitalRoi.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted">Немає проданих моделей за період</p>
        ) : (
          <div className="divide-y divide-border/60 text-xs tabular">
            {data.modelCapitalRoi.map((m) => (
              <div key={m.modelName} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{m.modelName}</p>
                  <p className="text-[11px] text-faint">
                    {m.count} шт · обіг {m.avgDaysToSell} дн · собіварт. {uah(m.cost)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <span className="font-semibold text-ink">{uah(m.profit)}</span>
                  <span className="ml-2 rounded-full bg-accent-subtle px-2 py-0.5 text-[11px] font-semibold text-accent-ink">
                    ROI {m.roiPct}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {data.activeRefurbList.length > 0 && (
          <div className="mt-4 border-t border-border pt-3">
            <h3 className="mb-2 text-xs font-semibold text-muted">
              Зараз у сервісі ({data.refurbishmentInServiceCount})
            </h3>
            <div className="space-y-1.5 text-xs tabular">
              {data.activeRefurbList.slice(0, 3).map((d) => (
                <div key={d.id} className="flex items-center justify-between text-muted">
                  <span className="truncate text-ink">
                    {d.brand} {d.model}
                  </span>
                  <span className="shrink-0">
                    {d.daysInService} дн · {uah(d.totalCapital)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </BentoCell>

      {/* РЯД 3: ШВИДКІСТЬ ПРОДАЖІВ (4) + ТЕПЛОВА КАРТА (8) */}
      <div className="md:col-span-6 lg:col-span-4">
        <SalesVelocityMatrix
          velocity={data.salesVelocity}
          peakHours={data.peakHours}
        />
      </div>

      <div className="md:col-span-6 lg:col-span-8">
        <RevenueHeatmapWidget heatmap={data.revenueHeatmap} />
      </div>
    </div>
  );
}
