"use client";

import { useState } from "react";
import Link from "next/link";
import { BentoCell, CardStat } from "@/components/ui/BentoCell";
import { Badge } from "@/components/ui/Badge";
import type { AnalyticsData } from "@/lib/data-analytics";
import { uah } from "@/lib/utils/money";
import { cn } from "@/lib/utils/cn";
import { URGENCY_CONFIG } from "@/components/dashboard/widget-types";

type UrgencyFilter = "ALL" | "CRITICAL" | "LOW";

export function AnalyticsInventoryTab({ data }: { data: AnalyticsData }) {
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>("ALL");
  const deep = data.inventoryDeep;
  if (!deep) return null;

  const filteredStockouts = data.stockoutForecast.filter((item) => {
    if (urgencyFilter === "ALL") return true;
    return item.restock_urgency === urgencyFilter;
  });

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12">
      {/* РЯД 1: ПОТЕНЦІАЛ ВІТРИНИ (4) + ЗАКУПІВЛІ ЗА ПЕРІОД (4) + БОРГИ ТА ПОСТАВКИ (4) */}
      <BentoCell
        span={4}
        title="Потенціал вітрини (Стан на зараз)"
        action={
          <Link href="/admin/devices" className="text-xs font-medium text-accent-ink hover:underline">
            Техніка →
          </Link>
        }
      >
        <CardStat value={uah(deep.retailPotentialValue)} unit="у цінах продажу">
          <span>собівартість {uah(data.inventory.devicesInStockValue)}</span>
        </CardStat>
        <div className="mt-auto space-y-2 border-t border-border pt-3 text-xs text-muted tabular">
          <div className="flex justify-between">
            <span>Потенційна маржа вітрини</span>
            <span className="font-semibold text-success">+{uah(deep.potentialMargin)}</span>
          </div>
          <div className="flex justify-between">
            <span>Пристроїв у наявності</span>
            <span className="font-medium text-ink">{data.inventory.devicesInStockCount} шт</span>
          </div>
        </div>
      </BentoCell>

      <BentoCell
        span={4}
        title="Закупівлі за період"
        action={
          <Link href="/admin/purchases" className="text-xs font-medium text-accent-ink hover:underline">
            Закупівлі →
          </Link>
        }
      >
        <CardStat value={uah(deep.purchasesTotal)} unit="замовлено">
          <span>{deep.purchasesCount} поставок</span>
        </CardStat>
        <div className="mt-auto space-y-2 border-t border-border pt-3 text-xs text-muted tabular">
          <div className="flex justify-between">
            <span>Неоплачений залишок</span>
            <span className={cn("font-semibold", deep.purchasesUnpaid > 0 ? "text-warning" : "text-ink")}>
              {uah(deep.purchasesUnpaid)}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Середнє відхилення доставки</span>
            <span className="font-medium text-ink">
              {deep.avgDeliveryDelayDays !== null ? `${deep.avgDeliveryDelayDays} дн` : "—"}
            </span>
          </div>
        </div>
      </BentoCell>

      <BentoCell span={4} title="Топ постачальників за період">
        {deep.topSuppliers.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted">За період закупівель не було</p>
        ) : (
          <div className="divide-y divide-border/60 text-xs tabular">
            {deep.topSuppliers.slice(0, 4).map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{s.name}</p>
                  <p className="text-[11px] text-faint">{s.count} поставок</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold text-ink">{uah(s.totalAmount)}</p>
                  {s.unpaidAmount > 0 && (
                    <p className="text-[11px] text-warning">борг {uah(s.unpaidAmount)}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </BentoCell>

      {/* РЯД 2: ПОВНИЙ AGING ТЕХНІКИ (6) + ПРОГНОЗ ВИЧЕРПАННЯ З ФІЛЬТРОМ (6) */}
      <BentoCell span={6} title="Повний Aging вітрини (Топ-20 найстарших)">
        {deep.fullAgingDevices.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted">На вітрині немає пристроїв</p>
        ) : (
          <div className="max-h-[380px] overflow-y-auto pr-1">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="pb-2 font-medium">Пристрій</th>
                  <th className="pb-2 text-right font-medium">Вік</th>
                  <th className="pb-2 text-right font-medium">Собіварт.</th>
                  <th className="pb-2 text-right font-medium">Вітрина</th>
                  <th className="pb-2 text-right font-medium">Потенц. +/-</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 tabular">
                {deep.fullAgingDevices.map((d) => {
                  const pot = d.price - d.capital;
                  return (
                    <tr key={d.id} className="hover:bg-hover/60">
                      <td className="py-2 font-medium text-ink">
                        <span className="block truncate max-w-[180px]">
                          {d.brand} {d.model}
                        </span>
                      </td>
                      <td className="py-2 text-right">
                        <Badge
                          tone={
                            d.daysInStock > 60 ? "danger" : d.daysInStock > 30 ? "warning" : "neutral"
                          }
                        >
                          {d.daysInStock} дн
                        </Badge>
                      </td>
                      <td className="py-2 text-right text-muted">{uah(d.capital)}</td>
                      <td className="py-2 text-right text-ink">{uah(d.price)}</td>
                      <td
                        className={cn(
                          "py-2 text-right font-semibold",
                          pot < 0 ? "text-danger" : "text-success",
                        )}
                      >
                        {pot > 0 ? `+${uah(pot)}` : uah(pot)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </BentoCell>

      <BentoCell
        span={6}
        title="Прогноз вичерпання запасів"
        action={
          <div className="flex items-center gap-1 rounded-[var(--radius-sm)] bg-hover p-0.5 text-[11px]">
            {(
              [
                { key: "ALL", label: "Усі" },
                { key: "CRITICAL", label: "Критичні" },
                { key: "LOW", label: "Низькі" },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setUrgencyFilter(f.key)}
                className={cn(
                  "cursor-pointer rounded px-2 py-0.5 font-medium transition-colors",
                  urgencyFilter === f.key ? "bg-surface text-ink shadow-xs" : "text-muted hover:text-ink",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        }
      >
        {filteredStockouts.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted">
            Позицій за цим фільтром не знайдено
          </p>
        ) : (
          <div className="max-h-[380px] space-y-2 overflow-y-auto pr-1">
            {filteredStockouts.map((item) => {
              const conf = URGENCY_CONFIG[item.restock_urgency] ?? URGENCY_CONFIG.OK;
              return (
                <div
                  key={item.item_id}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-xs"
                  style={{ backgroundColor: conf.bg }}
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{item.item_name}</p>
                    <p className="text-[11px] text-muted tabular">
                      Сток: {item.current_stock} · Попит: {item.avg_daily_demand}/д · ~
                      {item.days_until_stockout} дн · маржа {item.margin_percent}%
                    </p>
                  </div>
                  <span
                    className="shrink-0 text-[10px] font-semibold uppercase tracking-wide"
                    style={{ color: conf.color }}
                  >
                    {conf.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </BentoCell>
    </div>
  );
}

