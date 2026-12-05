"use client";

import { Badge } from "@/components/ui/Badge";
import { StatusPill } from "@/components/ui/StatusPill";
import { IconEye, IconWarning } from "@/components/icons";
import { deviceCondition, deviceType, deviceSource } from "@/lib/domain-labels";
import { deviceStage, stageLabels, stageTones, type StageResult } from "@/lib/device-stage";
import type { Column, CardSpec } from "@/components/list/ListPageShell";
import { cn } from "@/lib/utils/cn";
import { pluralUk } from "@/lib/utils/plural";
import {
  type DeviceWithRepairs,
  totalCostOf,
  profitOf,
  roiOf,
  daysOnShelf,
  agingBucketOf,
} from "./device-types";

function money(n: number) {
  return `${n.toLocaleString("uk-UA")} ₴`;
}

export function stageOf(d: DeviceWithRepairs): StageResult {
  return deviceStage(d, d.repairs);
}

function StageBadge({ d }: { d: DeviceWithRepairs }) {
  const { stage } = stageOf(d);
  return <Badge tone={stageTones[stage]}>{stageLabels[stage]}</Badge>;
}

function VisibilityBadge({ d }: { d: Pick<DeviceWithRepairs, "is_visible" | "status"> }) {
  if (!d.is_visible) return null;
  const title =
    d.status === "in_stock"
      ? "Опубліковано на онлайн-вітрині /shop"
      : "Позначено для вітрини (очікує статусу «В наявності»)";
  return (
    <Badge tone="accent" title={title} className="px-2 py-0 text-[11px]">
      <IconEye size={12} />
      Вітрина
    </Badge>
  );
}

function DeviceCell({
  d,
  showVisibility = false,
}: {
  d: DeviceWithRepairs;
  showVisibility?: boolean;
}) {
  const typeInfo = d.type ? deviceType[d.type] : undefined;
  const spec = deviceSpec(d);
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold text-ink">{deviceName(d)}</span>
        {typeInfo && d.type !== "phone" && (
          <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted border border-border/70">
            {typeInfo.label}
          </span>
        )}
        {showVisibility && <VisibilityBadge d={d} />}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        {spec && <span>{spec}</span>}
        {d.imei && (
          <span className="font-mono text-[11px] text-muted/80">IMEI: {d.imei}</span>
        )}
      </div>
    </div>
  );
}

function Discrepancies({ d }: { d: DeviceWithRepairs }) {
  const { discrepancies } = stageOf(d);
  if (discrepancies.length === 0) return null;
  const [first, ...rest] = discrepancies;
  const title = discrepancies.map((x) => `${x.label}: ${x.detail}`).join("\n");
  return (
    <Badge tone="warning" title={title} className="whitespace-nowrap">
      <IconWarning size={11} />
      {first.short}
      {rest.length > 0 && ` +${rest.length}`}
    </Badge>
  );
}

function deviceName(d: DeviceWithRepairs) {
  return [d.brand, d.model].filter(Boolean).join(" ") || "Без назви";
}

function deviceSpec(d: DeviceWithRepairs) {
  const parts: string[] = [];
  if (d.ram && d.storage && !d.storage.includes("/")) {
    parts.push(`${d.ram}/${d.storage}`);
  } else if (d.storage) {
    parts.push(d.storage);
  }
  if (d.color) parts.push(d.color);
  if (d.battery_health) parts.push(`АКБ ${d.battery_health}%`);
  if (d.cpu) parts.push(d.cpu);
  return parts.join(" · ");
}

function AgingPill({ d }: { d: DeviceWithRepairs }) {
  const days = daysOnShelf(d);
  const bucket = agingBucketOf(days);
  const toneCls =
    bucket === "fresh"
      ? "bg-emerald-500/10 text-emerald-800 border-emerald-500/25"
      : bucket === "normal"
        ? "bg-amber-500/10 text-amber-800 border-amber-500/25"
        : "bg-rose-500/10 text-rose-800 border-rose-500/25";
  const dotCls =
    bucket === "fresh"
      ? "bg-emerald-500"
      : bucket === "normal"
        ? "bg-amber-500"
        : "bg-rose-500";

  return (
    <div className="flex flex-col items-start gap-0.5">
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-bold tabular-nums whitespace-nowrap",
          toneCls,
        )}
      >
        <span className={cn("size-1.5 rounded-full", dotCls)} />
        {days} {pluralUk(days, "день", "дні", "днів")}
      </span>
      <span className="text-[11px] text-muted tabular-nums">
        від {new Date(d.created_at).toLocaleDateString("uk-UA")}
      </span>
    </div>
  );
}

/**
 * Columns for the active stages. Money is right-aligned and tabular; the
 * archive adds the realised-profit column instead of the expected one.
 */
export function activeColumns(): Column<DeviceWithRepairs>[] {
  return [
    {
      key: "device",
      header: "Пристрій",
      cell: (d) => <DeviceCell d={d} showVisibility />,
    },
    {
      key: "aging",
      header: "На складі",
      hideBelow: "md",
      cell: (d) => <AgingPill d={d} />,
    },
    {
      key: "condition",
      header: "Стан",
      hideBelow: "md",
      cell: (d) => <StatusPill map={deviceCondition} value={d.condition_grade} />,
    },
    {
      key: "stage",
      header: "Етап",
      cell: (d) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StageBadge d={d} />
          <Discrepancies d={d} />
        </div>
      ),
    },
    {
      key: "cost",
      header: "Вкладено",
      align: "right",
      hideBelow: "lg",
      cell: (d) => (
        <div className="flex flex-col items-end">
          <span className="tabular whitespace-nowrap text-muted">{money(totalCostOf(d))}</span>
          {(d.repair_cost ?? 0) > 0 && (
            <span className="tabular text-[11px] text-amber-700 whitespace-nowrap">
              з них ремонт: {money(d.repair_cost || 0)}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "price",
      header: "Ціна",
      align: "right",
      cell: (d) => (
        <span className="tabular whitespace-nowrap font-bold text-ink">{money(d.price)}</span>
      ),
    },
    {
      key: "margin",
      header: "Маржа · ROI",
      align: "right",
      hideBelow: "md",
      cell: (d) => {
        const p = profitOf(d);
        const roi = roiOf(d);
        return (
          <div className="flex flex-col items-end">
            <span
              className={cn(
                "tabular whitespace-nowrap font-bold",
                p < 0 ? "text-danger" : "text-success",
              )}
            >
              {p > 0 ? `+${money(p)}` : money(p)}
            </span>
            <span
              className={cn(
                "tabular text-[11px] font-semibold",
                roi < 25 ? "text-amber-700" : "text-muted",
              )}
            >
              ROI {roi > 0 ? `+${roi}%` : `${roi}%`}
            </span>
          </div>
        );
      },
    },
  ];
}

export function archiveColumns(): Column<DeviceWithRepairs>[] {
  return [
    {
      key: "device",
      header: "Пристрій",
      cell: (d) => <DeviceCell d={d} />,
    },
    {
      key: "stage",
      header: "Етап",
      cell: (d) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StageBadge d={d} />
          <Discrepancies d={d} />
        </div>
      ),
    },
    {
      key: "cost",
      header: "Вкладено",
      align: "right",
      hideBelow: "md",
      cell: (d) => (
        <div className="flex flex-col items-end">
          <span className="tabular whitespace-nowrap text-muted">{money(totalCostOf(d))}</span>
          {(d.repair_cost ?? 0) > 0 && (
            <span className="tabular text-[11px] text-amber-700 whitespace-nowrap">
              ремонт: {money(d.repair_cost || 0)}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "price",
      header: "Продаж",
      align: "right",
      cell: (d) => <span className="tabular whitespace-nowrap font-bold">{money(d.price)}</span>,
    },
    {
      key: "profit",
      header: "Прибуток · ROI",
      align: "right",
      cell: (d) => {
        const p = profitOf(d);
        const roi = roiOf(d);
        return (
          <div className="flex flex-col items-end">
            <span
              className={cn(
                "tabular whitespace-nowrap font-bold",
                p < 0 ? "text-danger" : "text-success",
              )}
            >
              {p > 0 ? `+${money(p)}` : money(p)}
            </span>
            <span className="tabular text-xs text-muted">ROI {roi > 0 ? `+${roi}%` : `${roi}%`}</span>
          </div>
        );
      },
    },
    {
      key: "date",
      header: "Продано / Цикл",
      align: "right",
      hideBelow: "lg",
      cell: (d) => {
        const days = daysOnShelf(d);
        return (
          <div className="flex flex-col items-end">
            <span className="tabular text-xs font-medium text-ink">
              {new Date(d.updated_at).toLocaleDateString("uk-UA")}
            </span>
            <span className="tabular text-[11px] text-muted">
              за {days} {pluralUk(days, "день", "дні", "днів")}
            </span>
          </div>
        );
      },
    },
  ];
}

/** One card spec for every stage — the mobile projection of the row. */
export function deviceCard(d: DeviceWithRepairs): CardSpec {
  const { discrepancies } = stageOf(d);
  const p = profitOf(d);
  const roi = roiOf(d);
  const days = daysOnShelf(d);
  const isArchived = ["sold", "returned", "archived"].includes(d.status);

  return {
    title: deviceName(d),
    subtitle: deviceSpec(d) || d.imei || undefined,
    state: !isArchived && d.is_visible ? (
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        <VisibilityBadge d={d} />
        <StageBadge d={d} />
      </div>
    ) : (
      <StageBadge d={d} />
    ),
    rows: [
      {
        label: isArchived ? "Цикл продажу" : "На складі",
        value: `${days} ${pluralUk(days, "день", "дні", "днів")}`,
      },
      { label: "Вкладено", value: money(totalCostOf(d)) },
      {
        label: isArchived ? "Продано за" : "Ціна",
        value: money(d.price),
      },
      {
        label: isArchived ? "Прибуток (ROI)" : "Маржа (ROI)",
        value: (
          <span className={p < 0 ? "text-danger font-bold" : "text-success font-bold"}>
            {p > 0 ? `+${money(p)}` : money(p)} ({roi > 0 ? `+${roi}%` : `${roi}%`})
          </span>
        ),
      },
      ...(d.condition_grade
        ? [
            {
              label: "Стан",
              value: <StatusPill map={deviceCondition} value={d.condition_grade} />,
            },
          ]
        : []),
      ...(d.source
        ? [{ label: "Джерело", value: <StatusPill map={deviceSource} value={d.source} /> }]
        : []),
      ...(d.type
        ? [{ label: "Категорія", value: <StatusPill map={deviceType} value={d.type} /> }]
        : []),
    ],
    footer:
      discrepancies.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          {discrepancies.map((x) => (
            <p key={x.code} className="flex items-start gap-1.5 text-xs text-warning">
              <IconWarning size={12} />
              <span>
                <span className="font-medium">{x.label}.</span>{" "}
                <span className="text-muted">{x.detail}</span>
              </span>
            </p>
          ))}
        </div>
      ) : undefined,
  };
}
