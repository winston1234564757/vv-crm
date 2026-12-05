"use client";

import Link from "next/link";
import { BentoCell, CardStat } from "@/components/ui/BentoCell";
import { Meter } from "@/components/charts/Meter";
import type { AnalyticsData } from "@/lib/data-analytics";
import { uah } from "@/lib/utils/money";

export function AnalyticsClientsTab({ data }: { data: AnalyticsData }) {
  const cb = data.clientsB2B;
  if (!cb) return null;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12">
      {/* РЯД 1: АКТИВНІСТЬ ЗА ПЕРІОД (4) + ПОРТРЕТ БАЗИ LTV (4) + СЕГМЕНТАЦІЯ (4) */}
      <BentoCell
        span={4}
        title="Утримання за період"
        action={
          <Link href="/admin/customers" className="text-xs font-medium text-accent-ink hover:underline">
            Клієнти →
          </Link>
        }
      >
        <CardStat value={`${data.customerReturnRate}%`} unit="повторних">
          <span>{data.newCustomers} нових</span>
        </CardStat>
        <div className="mt-auto space-y-2 border-t border-border pt-3 text-xs text-muted tabular">
          <div className="flex justify-between">
            <span>Активних клієнтів у періоді</span>
            <span className="font-medium text-ink">{data.totalIdentifiedCustomers}</span>
          </div>
          <div className="flex justify-between">
            <span>Зробили ≥ 2 візитів</span>
            <span className="font-medium text-ink">{data.repeatCustomers}</span>
          </div>
          <div className="flex justify-between">
            <span>Середня глибина чека (UPT)</span>
            <span className="font-semibold text-ink">{data.discountSummary.avgUpt.toFixed(2)} од.</span>
          </div>
        </div>
      </BentoCell>

      <BentoCell span={4} title="Загальна база (Стан на зараз)">
        <CardStat value={cb.totalBaseCount} unit="клієнтів у CRM">
          <span>сер. LTV {uah(cb.avgLtv)}</span>
        </CardStat>
        <p className="mt-auto border-t border-border pt-3 text-[11px] leading-relaxed text-faint">
          LTV (Lifetime Value) показує, скільки грошей у середньому приносить один клієнт за всю
          історію взаємодії з магазином.
        </p>
      </BentoCell>

      <BentoCell span={4} title="Сегментація бази (RFM-зріз)">
        <div className="space-y-3">
          {cb.segments.map((seg) => (
            <div key={seg.key}>
              <div className="mb-1 flex items-baseline justify-between text-xs">
                <span className="font-medium text-ink">
                  {seg.label}
                  <span className="ml-1.5 text-faint">· {seg.count}</span>
                </span>
                <span className="text-ink tabular">
                  {uah(seg.totalSpent)}
                  <span className="ml-1.5 text-muted">{seg.sharePct}%</span>
                </span>
              </div>
              <Meter value={seg.sharePct} />
            </div>
          ))}
        </div>
      </BentoCell>

      {/* РЯД 2: КАНАЛИ ЗАЛУЧЕННЯ (6) + РЕЙТИНГ B2B-ПАРТНЕРІВ (6) */}
      <BentoCell span={6} title="Канали залучення клієнтів (Стан на зараз)">
        {cb.sources.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted">Дані по каналах відсутні</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="pb-2 font-medium">Канал</th>
                  <th className="pb-2 text-right font-medium">Клієнтів</th>
                  <th className="pb-2 text-right font-medium">Повторні</th>
                  <th className="pb-2 text-right font-medium">Сер. LTV</th>
                  <th className="pb-2 text-right font-medium">Загалом</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 tabular">
                {cb.sources.map((s) => (
                  <tr key={s.source} className="hover:bg-hover/60">
                    <td className="py-2.5 font-medium text-ink">{s.label}</td>
                    <td className="py-2.5 text-right text-muted">{s.count}</td>
                    <td className="py-2.5 text-right text-muted">{s.repeatCount}</td>
                    <td className="py-2.5 text-right text-ink">{uah(s.avgSpent)}</td>
                    <td className="py-2.5 text-right font-semibold text-ink">{uah(s.totalSpent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </BentoCell>

      <BentoCell
        span={6}
        title="B2B-партнери за період"
        action={
          <Link href="/admin/partners" className="text-xs font-medium text-accent-ink hover:underline">
            Партнери →
          </Link>
        }
      >
        {cb.partnersLeaderboard.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted">Партнерів ще не додано</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="pb-2 font-medium">Партнер</th>
                  <th className="pb-2 text-right font-medium">Угод</th>
                  <th className="pb-2 text-right font-medium">Продажі</th>
                  <th className="pb-2 text-right font-medium">Ремонти</th>
                  <th className="pb-2 text-right font-medium">Разом</th>
                  <th className="pb-2 text-right font-medium">Баланс</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 tabular">
                {cb.partnersLeaderboard.map((p) => (
                  <tr key={p.id} className="hover:bg-hover/60">
                    <td className="py-2.5 font-medium text-ink">
                      {p.name}
                      <span className="ml-1.5 text-[11px] text-faint">{p.promoCode}</span>
                    </td>
                    <td className="py-2.5 text-right text-muted">{p.dealsCount}</td>
                    <td className="py-2.5 text-right text-muted">{uah(p.salesRevenue)}</td>
                    <td className="py-2.5 text-right text-muted">{uah(p.repairsRevenue)}</td>
                    <td className="py-2.5 text-right font-semibold text-ink">{uah(p.totalRevenue)}</td>
                    <td className="py-2.5 text-right text-accent-ink">{uah(p.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </BentoCell>
    </div>
  );
}

