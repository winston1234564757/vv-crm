"use client";

import { useEffect, useMemo, useState } from "react";
import Modal from "@/components/ui/Modal";
import { PeriodFilterBar, usePeriodFilter } from "@/components/ui/PeriodFilterBar";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import { cn } from "@/lib/utils/cn";
import type { DrillResult } from "@/lib/data-drilldown";

/**
 * Модалка деталізації фінансових статей («Міст прибуток → гроші» та «Вартість бізнесу»)
 * з перемикачем часового проміжку та кроковим степпером ← [Проміжок] →.
 */
export function DrilldownModal({
  onClose,
  title,
  load,
}: {
  onClose: () => void;
  title: string;
  /** Серверна дія, що повертає рядки. Викликається один раз на монтування. */
  load: () => Promise<DrillResult>;
}) {
  const [data, setData] = useState<DrillResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const periodFilter = usePeriodFilter("month");

  useEffect(() => {
    let alive = true;

    load()
      .then((r) => {
        if (!alive) return;
        if (r.error) setError(r.error);
        else setData(r);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : "Не вдалося завантажити деталі");
      });

    return () => {
      alive = false;
    };
  }, [load]);

  const hasDatedRows = useMemo(
    () => (data?.rows ?? []).some((r) => Boolean(r.date)),
    [data],
  );

  const visibleRows = useMemo(() => {
    if (!data) return [];
    if (!hasDatedRows) return data.rows;
    return data.rows.filter((r) => !r.date || periodFilter.matchesDate(r.date));
  }, [data, hasDatedRows, periodFilter]);

  const visibleTotal = useMemo(() => {
    if (!data) return 0;
    if (!hasDatedRows || periodFilter.state.preset === "all") return data.total;
    return visibleRows.reduce((s, r) => s + r.amount, 0);
  }, [data, hasDatedRows, periodFilter.state.preset, visibleRows]);

  return (
    <Modal isOpen onClose={onClose} title={title} size="lg">
      {error !== null ? (
        <p className="py-10 text-center text-sm text-danger">{error}</p>
      ) : data === null ? (
        <p className="py-10 text-center text-sm text-muted">Завантажую…</p>
      ) : (
        <>
          <p className="mb-3 text-xs leading-relaxed text-muted">{data.hint}</p>

          {hasDatedRows && data.rows.length > 0 && (
            <PeriodFilterBar filter={periodFilter} compact className="mb-3" />
          )}

          {visibleRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">
              Операцій за обраний проміжок ({periodFilter.label}) немає.
            </p>
          ) : (
            <>
              <div className="-mx-1 max-h-[52vh] overflow-y-auto">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-surface">
                    <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-faint">
                      <th scope="col" className="py-1.5 pr-3 font-medium">
                        Дата
                      </th>
                      <th scope="col" className="py-1.5 pr-3 font-medium">
                        Операція
                      </th>
                      <th scope="col" className="py-1.5 text-right font-medium">
                        Сума
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((r) => (
                      <tr key={r.id} className="border-b border-border/60">
                        <td className="whitespace-nowrap py-2 pr-3 tabular text-muted">
                          {r.date ? r.date.slice(0, 10) : "—"}
                        </td>
                        <td className="py-2 pr-3 text-ink">
                          {r.title}
                          {r.subtitle && (
                            <span className="block text-[11px] text-faint">{r.subtitle}</span>
                          )}
                        </td>
                        <td
                          className={cn(
                            "whitespace-nowrap py-2 text-right tabular",
                            r.amount < 0 ? "text-danger" : "text-ink",
                          )}
                        >
                          {uah(r.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="mt-3 flex items-baseline justify-between border-t border-border pt-2 text-sm">
                <span className="text-muted">
                  Разом ({periodFilter.label}) · {visibleRows.length}{" "}
                  {pluralUk(visibleRows.length, "операція", "операції", "операцій")}
                </span>
                <span className="font-semibold tabular text-ink">{uah(visibleTotal)}</span>
              </p>

              {data.reconcile && (
                <p className="mt-2 rounded-[var(--radius-md)] bg-hover px-3 py-2 text-[11px] leading-relaxed text-muted">
                  {data.reconcile}
                </p>
              )}
            </>
          )}
        </>
      )}
    </Modal>
  );
}
