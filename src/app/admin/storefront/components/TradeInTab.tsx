"use client";

import { assessmentSummary, operationOf, operations, type Operation } from "@/lib/trade-assessment";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Image as ImageIcon, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { TradeReviewPanel } from "./TradeReviewPanel";
import type { ExchangeOption } from "@/lib/trade-review";
import { Select } from "@/components/ui/Select";
import { IconRepair } from "@/components/icons";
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

interface TradeInCardProps {
  options: ExchangeOption[];
  request: TradeInRequestRow;
  onUpdated: (updated: TradeInRequestRow) => void;
  onRefresh: () => void;
}

function TradeInCard({ request, options, onUpdated, onRefresh }: TradeInCardProps) {
  const initialStatus: TradeInStatus = TRADE_IN_ALLOWED_STATUSES.includes(
    request.status as TradeInStatus,
  )
    ? (request.status as TradeInStatus)
    : "new";

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const photos = useMemo(
    () => (Array.isArray(request.photo_urls) ? request.photo_urls : []),
    [request.photo_urls],
  );

  useEffect(() => {
    if (lightboxIndex === null) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setLightboxIndex(null);
      } else if (event.key === "ArrowRight" && photos.length > 1) {
        setLightboxIndex((prev) =>
          prev === null ? 0 : (prev + 1) % photos.length,
        );
      } else if (event.key === "ArrowLeft" && photos.length > 1) {
        setLightboxIndex((prev) =>
          prev === null ? 0 : (prev - 1 + photos.length) % photos.length,
        );
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxIndex, photos.length]);

  const meta = TRADE_IN_STATUS_META[initialStatus];
  const telegramHref = buildTelegramHref(
    request.preferred_messenger,
    request.messenger_contact,
  );
  const messengerLabel = request.preferred_messenger
    ? TRADE_IN_MESSENGER_LABELS[request.preferred_messenger] ??
      request.preferred_messenger
    : null;

  return (
    <article id={"trade-request-"+request.id} className="rounded-[var(--radius-xl)] border border-border bg-surface p-4 space-y-4">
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
            {operations[operationOf(request)]} · {request.device_model}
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

      {request.assessment != null && <p className="text-sm leading-relaxed text-muted">{assessmentSummary(request.assessment)}</p>}
      {request.expected_price != null && <p className="text-sm font-semibold">Бажана сума клієнта — {uah(request.expected_price)}</p>}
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

      {/* Attached device photos */}
      {photos.length > 0 && (
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
            <ImageIcon className="h-3.5 w-3.5" />
            <span>Фото пристрою ({photos.length})</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {photos.map((url, idx) => (
              <button
                key={url}
                type="button"
                onClick={() => setLightboxIndex(idx)}
                className="group relative h-20 w-20 cursor-pointer overflow-hidden rounded-[var(--radius-md)] border border-border bg-elevated transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-accent"
                title="Переглянути фото"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={`Фото пристрою ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Lightbox modal */}
      {lightboxIndex !== null && photos[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Перегляд фото Trade-In"
          onClick={() => setLightboxIndex(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90vh] max-w-4xl flex-col items-center gap-3"
          >
            <div className="flex w-full items-center justify-between gap-4 text-xs text-white/90">
              <span className="font-medium tabular-nums">
                {lightboxIndex + 1} / {photos.length}
              </span>
              <div className="flex items-center gap-3">
                <a
                  href={photos[lightboxIndex]}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 hover:bg-white/20"
                >
                  <span>Відкрити оригінал</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  aria-label="Закрити"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative flex items-center justify-center">
              {photos.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex(
                      (lightboxIndex - 1 + photos.length) % photos.length,
                    )
                  }
                  aria-label="Попереднє фото"
                  className="absolute left-2 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photos[lightboxIndex]}
                alt={`Фото пристрою ${lightboxIndex + 1}`}
                className="max-h-[78vh] max-w-full rounded-lg object-contain shadow-2xl"
              />

              {photos.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((lightboxIndex + 1) % photos.length)
                  }
                  aria-label="Наступне фото"
                  className="absolute right-2 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <TradeReviewPanel key={request.review_version} request={request} options={options} onUpdated={onUpdated} onRefresh={onRefresh} />
    </article>
  );
}

export interface TradeInTabProps {
  options: ExchangeOption[];
  requests: TradeInRequestRow[];
  onRequestsChange: (next: TradeInRequestRow[]) => void;
  onRefresh: () => void;
}

export function TradeInTab({
  options,
  requests,
  onRequestsChange,
  onRefresh,
}: TradeInTabProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | TradeInStatus>(
    "all",
  );

  const [operation, setOperation] = useState<Operation | "all">("all");
  const scoped = useMemo(() => requests.filter(row => operation === "all" || operationOf(row) === operation), [requests, operation]);
  const counts = useMemo(() => {
    const map: Record<"all" | TradeInStatus, number> = {
      all: scoped.length,
      new: 0,
      reviewed: 0,
      completed: 0,
      rejected: 0,
    };
    for (const r of scoped) {
      if (r.status === "new") map.new += 1;
      else if (r.status === "reviewed") map.reviewed += 1;
      else if (r.status === "completed") map.completed += 1;
      else if (r.status === "rejected") map.rejected += 1;
    }
    return map;
  }, [scoped]);

  const filteredRequests = useMemo(() => {
    if (statusFilter === "all") return scoped;
    return scoped.filter((r) => r.status === statusFilter);
  }, [scoped, statusFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <Select aria-label="Тип заявки" inline value={operation}
          onChange={e => setOperation(e.target.value as Operation | "all")}
          options={[{ value: "all", label: "Усі операції" }, ...Object.entries(operations).map(([value, label]) => ({ value, label }))]} />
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
              options={options}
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
