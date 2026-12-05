"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { IconCheck, IconRepair, IconWarning } from "@/components/icons";
import { updateTradeInStatusAction } from "@/lib/actions/storefront";
import type { TradeInRequestRow } from "@/lib/data-storefront-admin";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import { TRADE_IN_ALLOWED_STATUSES } from "@/lib/validation/storefront-promo";
import {
  TRADE_IN_MESSENGER_LABELS,
  TRADE_IN_STATUS_META,
  type TradeInStatus,
  buildTelHref,
  buildTelegramHref,
  formatUkDateTime,
} from "./storefront-helpers";

const STATUS_FILTER_PILLS: Array<{ key: "all" | TradeInStatus; label: string }> = [
  { key: "all", label: "Усі" },
  { key: "new", label: "Нові" },
  { key: "reviewed", label: "Розглянуто" },
  { key: "completed", label: "Завершено" },
  { key: "rejected", label: "Відхилено" },
];

const STATUS_SELECT_OPTIONS = TRADE_IN_ALLOWED_STATUSES.map((status) => ({
  value: status,
  label: TRADE_IN_STATUS_META[status].label,
}));

interface TradeInCardProps {
  request: TradeInRequestRow;
  onUpdated: (updated: TradeInRequestRow) => void;
  onRefresh: () => void;
}

function TradeInCard({ request, onUpdated, onRefresh }: TradeInCardProps) {
  const initialStatus: TradeInStatus = TRADE_IN_ALLOWED_STATUSES.includes(
    request.status as TradeInStatus,
  )
    ? (request.status as TradeInStatus)
    : "new";

  const [status, setStatus] = useState<TradeInStatus>(initialStatus);
  const [estimatedPrice, setEstimatedPrice] = useState<string>(
    request.estimated_price !== null ? String(request.estimated_price) : "",
  );
  const [managerNote, setManagerNote] = useState<string>(
    request.manager_note ?? "",
  );
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const meta = TRADE_IN_STATUS_META[initialStatus];
  const telegramHref = buildTelegramHref(
    request.preferred_messenger,
    request.messenger_contact,
  );
  const messengerLabel = request.preferred_messenger
    ? TRADE_IN_MESSENGER_LABELS[request.preferred_messenger] ??
      request.preferred_messenger
    : null;

  const isDirty =
    status !== initialStatus ||
    estimatedPrice !==
      (request.estimated_price !== null ? String(request.estimated_price) : "") ||
    managerNote !== (request.manager_note ?? "");

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaveMessage(null);
    setSaveError(null);
    setIsSaving(true);

    const result = await updateTradeInStatusAction({
      id: request.id,
      status,
      estimated_price:
        estimatedPrice.trim() === "" ? null : Number(estimatedPrice),
      manager_note: managerNote.trim() || null,
    });

    setIsSaving(false);

    if (!result.success) {
      setSaveError(result.error ?? "Не вдалося оновити заявку Trade-In.");
      return;
    }

    if (result.data) {
      onUpdated(result.data);
    }
    setSaveMessage("Збережено");
    onRefresh();
  };

  return (
    <article className="rounded-[var(--radius-xl)] border border-border bg-surface p-4 space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={meta.tone} dot>
              {meta.label}
            </Badge>
            <span className="text-xs text-faint">
              {formatUkDateTime(request.created_at)}
            </span>
          </div>
          <h3 className="font-display text-base font-semibold text-ink">
            {request.device_model}
            {request.storage ? ` · ${request.storage}` : ""}
          </h3>
        </div>

        {request.estimated_price !== null && (
          <div className="rounded-[var(--radius-md)] border border-accent/25 bg-accent-subtle px-3 py-1.5 text-right">
            <p className="text-[10px] font-medium uppercase tracking-wider text-accent-ink">
              Попередня оцінка
            </p>
            <p className="font-display text-sm font-bold text-accent-ink tabular-nums">
              {uah(request.estimated_price)}
            </p>
          </div>
        )}
      </div>

      {/* Customer & device specs */}
      <div className="grid grid-cols-1 gap-3 rounded-[var(--radius-lg)] border border-border-subtle bg-elevated p-3.5 sm:grid-cols-2">
        <div className="space-y-1 text-xs">
          <p className="font-semibold text-ink">{request.customer_name}</p>
          <p>
            <a
              href={buildTelHref(request.customer_phone)}
              className="font-medium text-accent-ink hover:underline tabular-nums"
            >
              {request.customer_phone}
            </a>
          </p>
          {(messengerLabel || request.messenger_contact) && (
            <p className="text-muted">
              {messengerLabel ? `${messengerLabel}: ` : ""}
              {telegramHref ? (
                <a
                  href={telegramHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-accent-ink hover:underline"
                >
                  {request.messenger_contact} ↗
                </a>
              ) : (
                <span className="font-medium text-ink">
                  {request.messenger_contact || "—"}
                </span>
              )}
            </p>
          )}
        </div>

        <div className="space-y-1 text-xs">
          <p className="text-muted">
            АКБ:{" "}
            <span className="font-semibold text-ink tabular-nums">
              {request.battery_health !== null
                ? `${request.battery_health}%`
                : "Не вказано"}
            </span>
          </p>
          <p className="text-muted">
            Стан:{" "}
            <span className="text-ink">
              {request.condition_note || "Клієнт не залишив опису"}
            </span>
          </p>
        </div>
      </div>

      {/* Manager edit controls */}
      <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Статус заявки"
            value={status}
            onChange={(e) => {
              setSaveMessage(null);
              setStatus(e.target.value as TradeInStatus);
            }}
            options={STATUS_SELECT_OPTIONS}
          />

          <Input
            label="Попередня оцінка (₴)"
            type="number"
            min={0}
            step={1}
            placeholder="Наприклад: 14500"
            value={estimatedPrice}
            onChange={(e) => {
              setSaveMessage(null);
              setEstimatedPrice(e.target.value);
            }}
          />
        </div>

        <Textarea
          label="Нотатка менеджера"
          rows={2}
          maxLength={1000}
          placeholder="Деталі оцінки, домовленості з клієнтом, причина відмови..."
          value={managerNote}
          onChange={(e) => {
            setSaveMessage(null);
            setManagerNote(e.target.value);
          }}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="min-h-[20px]">
            {saveError && (
              <p className="inline-flex items-center gap-1 text-xs font-medium text-danger">
                <IconWarning size={14} />
                <span>{saveError}</span>
              </p>
            )}
            {saveMessage && !saveError && (
              <p className="inline-flex items-center gap-1 text-xs font-medium text-success">
                <IconCheck size={14} />
                <span>{saveMessage}</span>
              </p>
            )}
          </div>

          <Button
            type="submit"
            variant={isDirty ? "primary" : "secondary"}
            size="sm"
            isLoading={isSaving}
            leadingIcon={<IconCheck size={14} />}
          >
            Зберегти
          </Button>
        </div>
      </form>
    </article>
  );
}

export interface TradeInTabProps {
  requests: TradeInRequestRow[];
  onRequestsChange: (next: TradeInRequestRow[]) => void;
  onRefresh: () => void;
}

export function TradeInTab({
  requests,
  onRequestsChange,
  onRefresh,
}: TradeInTabProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | TradeInStatus>(
    "all",
  );

  const counts = useMemo(() => {
    const map: Record<"all" | TradeInStatus, number> = {
      all: requests.length,
      new: 0,
      reviewed: 0,
      completed: 0,
      rejected: 0,
    };
    for (const r of requests) {
      if (r.status === "new") map.new += 1;
      else if (r.status === "reviewed") map.reviewed += 1;
      else if (r.status === "completed") map.completed += 1;
      else if (r.status === "rejected") map.rejected += 1;
    }
    return map;
  }, [requests]);

  const filteredRequests = useMemo(() => {
    if (statusFilter === "all") return requests;
    return requests.filter((r) => r.status === statusFilter);
  }, [requests, statusFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {STATUS_FILTER_PILLS.map((pill) => (
          <button
            key={pill.key}
            type="button"
            onClick={() => setStatusFilter(pill.key)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer tabular-nums",
              statusFilter === pill.key
                ? "border-accent bg-accent text-on-accent"
                : "border-border bg-surface text-muted hover:text-ink",
            )}
          >
            {pill.label} ({counts[pill.key]})
          </button>
        ))}
      </div>

      {filteredRequests.length === 0 ? (
        <div className="rounded-[var(--radius-xl)] border border-dashed border-border bg-surface">
          <EmptyState
            title={
              requests.length === 0
                ? "Заявок Trade-In ще немає"
                : "У цьому статусі заявок немає"
            }
            description={
              requests.length === 0
                ? "Щойно клієнт надішле заявку з вітрини /shop, вона з'явиться тут для оцінки."
                : "Оберіть інший статус у фільтрі вище."
            }
            icon={<IconRepair size={20} />}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filteredRequests.map((req) => (
            <TradeInCard
              key={req.id}
              request={req}
              onUpdated={(updated) =>
                onRequestsChange(
                  requests.map((item) =>
                    item.id === updated.id ? updated : item,
                  ),
                )
              }
              onRefresh={onRefresh}
            />
          ))}
        </div>
      )}
    </div>
  );
}
