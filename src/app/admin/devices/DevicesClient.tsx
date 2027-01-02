"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import type { Database } from "@/types/database";

import { ListPageShell } from "@/components/list/ListPageShell";
import { useListQuery } from "@/components/list/useListQuery";
import { Tabs, type TabItem } from "@/components/ui/Tabs";
import { Toolbar, SearchField } from "@/components/ui/Toolbar";
import { ReceiptPaymentFields, useReceiptForm } from "@/components/forms/ReceiptPayment";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import Drawer from "@/components/ui/Drawer";
import Modal from "@/components/ui/Modal";
import { InlineError } from "@/components/ui/InlineError";
import { IconDevice, IconTruck, IconEdit, IconDelete, IconCash, IconRepair, IconCheck } from "@/components/icons";
import { cn } from "@/lib/utils/cn";

import { DeviceForm } from "@/components/forms/device/DeviceForm";
import { DeviceDetailView } from "@/components/DeviceDetailView";
import { SaleForm } from "@/components/forms/SaleForm";
import { AddDeviceButton } from "./AddDeviceButton";
import { DevicesAnalyticsPanel } from "./DevicesAnalyticsPanel";

import {
  deleteDevice,
  updateDeviceStatus,
  updateDevicePrice,
  bulkUpdateDevicesStatus,
  bulkUpdateDevicesTtn,
} from "@/lib/actions/devices";
import { createWarehouseRepair } from "@/lib/actions/repairs";
import { Textarea } from "@/components/ui/Textarea";
import { Input } from "@/components/ui/Input";

import { optionsOf, deviceType, deviceCondition } from "@/lib/domain-labels";
import { STAGE_ORDER, stageLabels, type DeviceStage } from "@/lib/device-stage";
import type { DeviceRepairMap } from "@/lib/data-devices";
import { activeColumns, archiveColumns, deviceCard, stageOf } from "./device-columns";
import {
  type DeviceRow,
  type DeviceWithRepairs,
  totalCostOf,
  profitOf,
  roiOf,
  daysOnShelf,
  agingBucketOf,
  formatDeviceListingText,
} from "./device-types";

type Segment = "all" | DeviceStage | "attention";

const iconBtn =
  "btn-press flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-muted transition-colors hover:bg-hover hover:text-ink";

interface DevicesClientProps {
  devices: DeviceRow[];
  deviceRepairs: DeviceRepairMap;
  customers: Database["public"]["Tables"]["customers"]["Row"][];
  cashRegisters: Database["public"]["Tables"]["cash_registers"]["Row"][];
  accessories: Database["public"]["Tables"]["accessories"]["Row"][];
  services: Database["public"]["Tables"]["services"]["Row"][];
  parts: Database["public"]["Tables"]["parts"]["Row"][];
  safes?: Database["public"]["Tables"]["safes"]["Row"][];
  registers?: Database["public"]["Tables"]["cash_registers"]["Row"][];
}

export function DevicesClient({
  devices,
  deviceRepairs,
  customers,
  cashRegisters,
  accessories,
  services,
  parts,
  safes = [],
  registers = [],
}: DevicesClientProps) {
  const query = useListQuery({
    mode: "client",
    filters: {
      stage: "in_stock",
      type: "all",
      brand: "all",
      cond: "all",
      aging: "all",
      margin: "all",
      period: "all",
      sort: "newest",
    },
  });

  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTtn, setBulkTtn] = useState("");
  const [copiedRowId, setCopiedRowId] = useState<string | null>(null);

  const [selectedDevice, setSelectedDevice] = useState<DeviceWithRepairs | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [sellingDevice, setSellingDevice] = useState<DeviceWithRepairs | null>(null);
  const [receivingDevice, setReceivingDevice] = useState<DeviceWithRepairs | null>(null);
  const [deletingDevice, setDeletingDevice] = useState<DeviceWithRepairs | null>(null);
  const receipt = useReceiptForm();

  // Quick repricing modal state
  const [repricingDevice, setRepricingDevice] = useState<DeviceWithRepairs | null>(null);
  const [newPriceValue, setNewPriceValue] = useState("");

  // Warehouse repair modal state
  const [repairing, setRepairing] = useState<DeviceWithRepairs | null>(null);
  const [repairIssue, setRepairIssue] = useState("");
  const [repairCost, setRepairCost] = useState("0");

  // Attach repair rows once; every stage decision downstream reads from here.
  const rows: DeviceWithRepairs[] = useMemo(
    () => devices.map((d) => ({ ...d, repairs: deviceRepairs[d.id] ?? [] })),
    [devices, deviceRepairs],
  );

  const brands = useMemo(
    () =>
      Array.from(new Set(devices.map((d) => d.brand?.trim()).filter(Boolean)))
        .sort()
        .map((b) => ({ value: b as string, label: b as string })),
    [devices],
  );

  const segment = (query.filters.stage ?? "in_stock") as Segment;
  const isArchiveView = segment === "archived";

  /**
   * Everything except the stage segment. The segment counts are computed from
   * this, so searching for a sold device while standing on "В наявності" shows
   * "Архів (1)" rather than an empty screen that reads as "it does not exist".
   */
  const [nowMs, setNowMs] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const base = useMemo(() => {
    const q = query.search.trim().toLowerCase();

    const filtered = rows.filter((d) => {
      if (q) {
        const haystack = [d.brand, d.model, d.imei, d.sku, d.serial_number, d.storage, d.color]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (query.filters.type !== "all" && d.type !== query.filters.type) return false;
      if (query.filters.brand !== "all" && d.brand?.trim() !== query.filters.brand) return false;
      if (query.filters.cond !== "all" && d.condition_grade !== query.filters.cond) return false;

      if (query.filters.aging !== "all") {
        const bucket = agingBucketOf(daysOnShelf(d, nowMs));
        if (bucket !== query.filters.aging) return false;
      }

      if (query.filters.margin !== "all") {
        const p = profitOf(d);
        const roi = roiOf(d);
        if (query.filters.margin === "high" && !(p >= 3000 || roi >= 80)) return false;
        if (query.filters.margin === "low" && !(p >= 0 && (p < 1500 || roi < 30))) return false;
        if (query.filters.margin === "deficit" && p >= 0) return false;
      }

      if (query.filters.period !== "all") {
        const updated = new Date(d.updated_at).getTime();
        const now = new Date(nowMs);
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const day = 24 * 60 * 60 * 1000;
        if (query.filters.period === "today" && updated < startOfToday) return false;
        if (query.filters.period === "week" && updated < startOfToday - 7 * day) return false;
        if (
          query.filters.period === "month" &&
          updated < new Date(now.getFullYear(), now.getMonth(), 1).getTime()
        )
          return false;
      }
      return true;
    });

    const sortMode = query.filters.sort ?? "newest";
    return [...filtered].sort((a, b) => {
      if (sortMode === "oldest") {
        return daysOnShelf(b, nowMs) - daysOnShelf(a, nowMs);
      }
      if (sortMode === "margin_desc") {
        return profitOf(b) - profitOf(a);
      }
      if (sortMode === "roi_desc") {
        return roiOf(b) - roiOf(a);
      }
      if (sortMode === "price_desc") {
        return b.price - a.price;
      }
      if (sortMode === "price_asc") {
        return a.price - b.price;
      }
      // default "newest"
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [rows, query.search, query.filters, nowMs]);

  const counts = useMemo(() => {
    const c: Record<Segment, number> = {
      all: base.length,
      transit: 0,
      needs_repair: 0,
      in_repair: 0,
      in_stock: 0,
      archived: 0,
      attention: 0,
    };
    for (const d of base) {
      const { stage, discrepancies } = stageOf(d);
      c[stage] += 1;
      if (discrepancies.length > 0) c.attention += 1;
    }
    return c;
  }, [base]);

  const visible = useMemo(() => {
    if (segment === "all") return base;
    if (segment === "attention") return base.filter((d) => stageOf(d).discrepancies.length > 0);
    return base.filter((d) => stageOf(d).stage === segment);
  }, [base, segment]);

  const tabs: TabItem<Segment>[] = [
    { value: "in_stock", label: stageLabels.in_stock, count: counts.in_stock },
    ...STAGE_ORDER.filter((s) => s !== "in_stock").map((s) => ({
      value: s as Segment,
      label: stageLabels[s],
      count: counts[s],
    })),
    { value: "all", label: "Усі", count: counts.all },
    ...(counts.attention > 0
      ? [{ value: "attention" as Segment, label: "Потребує уваги", count: counts.attention }]
      : []),
  ];

  function run(fn: () => Promise<{ success: boolean; error?: string | null }>, onOk?: () => void) {
    setError("");
    startTransition(async () => {
      const res = await fn();
      if (res.success) onOk?.();
      else setError(res.error || "Не вдалося виконати дію");
    });
  }

  const handleOpenReprice = (d: DeviceWithRepairs) => {
    setRepricingDevice(d);
    setNewPriceValue(String(d.price));
  };

  const handleCopyRowListing = async (d: DeviceWithRepairs) => {
    try {
      await navigator.clipboard.writeText(formatDeviceListingText(d));
      setCopiedRowId(d.id);
      setTimeout(() => setCopiedRowId((prev) => (prev === d.id ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const columns = isArchiveView ? archiveColumns() : activeColumns();

  const actionColumn = {
    key: "actions",
    header: "",
    align: "right" as const,
    interactive: true,
    cell: (d: DeviceWithRepairs) => {
      const { stage } = stageOf(d);
      const archived = stage === "archived";
      const isCopied = copiedRowId === d.id;

      return (
        <div className="flex items-center justify-end gap-1">
          {stage === "transit" && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setReceivingDevice(d);
                receipt.reset(d.cost_price);
              }}
            >
              Прийняти
            </Button>
          )}
          {!archived && stage !== "transit" && (
            <Button
              size="sm"
              variant="secondary"
              leadingIcon={<IconCash size={13} />}
              onClick={() => setSellingDevice(d)}
            >
              Продати
            </Button>
          )}
          {!archived && (
            <button
              type="button"
              title="Скопіювати готовий пост для Telegram / OLX"
              onClick={() => handleCopyRowListing(d)}
              className={cn(
                iconBtn,
                isCopied && "bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20",
              )}
            >
              {isCopied ? (
                <IconCheck size={14} />
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
              )}
            </button>
          )}
          {!archived && (
            <button
              type="button"
              title="Швидка зміна ціни (Переоцінка)"
              onClick={() => handleOpenReprice(d)}
              className={cn(iconBtn, "font-bold text-xs")}
            >
              ₴
            </button>
          )}
          {!archived && stage !== "transit" && stage !== "in_repair" && (
            <button
              type="button"
              title="Відправити в ремонт"
              onClick={() => {
                setRepairing(d);
                setRepairIssue("");
                setRepairCost(String(d.repair_cost || 0));
              }}
              className={iconBtn}
            >
              <IconRepair size={15} />
            </button>
          )}
          {!archived && stage !== "transit" && (
            <button
              type="button"
              title="Повернути в дорогу"
              onClick={() => run(() => updateDeviceStatus(d.id, "transit"))}
              className={iconBtn}
            >
              <IconTruck size={15} />
            </button>
          )}
          <button
            type="button"
            title="Редагувати"
            onClick={() => {
              setSelectedDevice(d);
              setIsEditing(true);
            }}
            className={iconBtn}
          >
            <IconEdit size={15} />
          </button>
          <button
            type="button"
            title="Видалити"
            onClick={() => setDeletingDevice(d)}
            className={cn(iconBtn, "hover:bg-danger-subtle hover:text-danger")}
          >
            <IconDelete size={15} />
          </button>
        </div>
      );
    },
  };

  const repricePreviewCost = repricingDevice ? totalCostOf(repricingDevice) : 0;
  const repricePreviewNum = Number(newPriceValue) || 0;
  const repricePreviewMargin = repricePreviewNum - repricePreviewCost;
  const repricePreviewRoi =
    repricePreviewCost > 0 ? Math.round((repricePreviewMargin / repricePreviewCost) * 100) : 0;

  return (
    <>
      <InlineError message={error} onClose={() => setError("")} />

      <DevicesAnalyticsPanel
        devices={rows}
        activeAging={query.filters.aging ?? "all"}
        activeType={query.filters.type ?? "all"}
        activeBrand={query.filters.brand ?? "all"}
        activeStage={segment}
        onSelectAging={(b) => query.setFilter("aging", b)}
        onSelectType={(t) => query.setFilter("type", t)}
        onSelectBrand={(b) => query.setFilter("brand", b)}
        onSelectStage={(s) => query.setFilter("stage", s)}
        onQuickPriceEdit={handleOpenReprice}
        onResetFilters={() => {
          query.setFilter("aging", "all");
          query.setFilter("type", "all");
          query.setFilter("brand", "all");
          query.setFilter("margin", "all");
        }}
      />

      <Tabs
        tabs={tabs}
        value={segment}
        onValueChange={(v) => query.setFilter("stage", v)}
        aria-label="Етап конвеєра"
        className="mb-4"
      />

      <ListPageShell
        query={query}
        rows={visible}
        getRowId={(d) => d.id}
        columns={[...columns, actionColumn]}
        card={deviceCard}
        onRowClick={(d) => {
          setSelectedDevice(d);
          setIsEditing(false);
        }}
        itemLabel="пристроїв"
        selection={{
          selectedIds,
          onChange: setSelectedIds,
          selectableIds: visible.map((d) => d.id),
          bulkBar: (
            <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-accent-subtle bg-accent-subtle p-4 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs font-semibold text-ink">
                Обрано {selectedIds.length} — групові дії
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={isPending}
                  onClick={() =>
                    run(() => bulkUpdateDevicesStatus(selectedIds, "in_stock"), () => setSelectedIds([]))
                  }
                >
                  В наявності
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={isPending}
                  onClick={() =>
                    run(() => bulkUpdateDevicesStatus(selectedIds, "service"), () => setSelectedIds([]))
                  }
                >
                  В сервіс
                </Button>
                <input
                  type="text"
                  value={bulkTtn}
                  onChange={(e) => setBulkTtn(e.target.value)}
                  placeholder="ТТН закупівлі"
                  className="h-8 min-w-[150px] rounded-[var(--radius-md)] border border-border bg-surface px-3 text-xs text-ink outline-none transition-colors placeholder-faint focus:border-accent"
                />
                <Button
                  size="sm"
                  disabled={isPending || !bulkTtn}
                  onClick={() =>
                    run(() => bulkUpdateDevicesTtn(selectedIds, bulkTtn), () => {
                      setSelectedIds([]);
                      setBulkTtn("");
                    })
                  }
                >
                  Задати ТТН
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
                  Скасувати
                </Button>
              </div>
            </div>
          ),
        }}
        toolbar={
          <Toolbar
            search={
              <SearchField
                value={query.draftSearch}
                onChange={(e) => query.setDraftSearch(e.target.value)}
                onClear={query.clearSearch}
                placeholder="Бренд, модель, пам'ять, IMEI..."
              />
            }
          >
            <Select
              value={query.filters.type}
              onChange={(e) => query.setFilter("type", e.target.value)}
              inline
              aria-label="Категорія"
            >
              <option value="all">Усі категорії</option>
              {optionsOf(deviceType).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>

            <Select
              value={query.filters.brand}
              onChange={(e) => query.setFilter("brand", e.target.value)}
              inline
              aria-label="Бренд"
            >
              <option value="all">Усі бренди</option>
              {brands.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </Select>

            <Select
              value={query.filters.aging}
              onChange={(e) => query.setFilter("aging", e.target.value)}
              inline
              aria-label="Вік на складі"
            >
              <option value="all">Будь-який вік</option>
              <option value="fresh">🟢 Свіжі (до 14 днів)</option>
              <option value="normal">🟡 У нормі (15–44 дні)</option>
              <option value="stale">🔴 Залежані (45+ днів)</option>
            </Select>

            <Select
              value={query.filters.margin}
              onChange={(e) => query.setFilter("margin", e.target.value)}
              inline
              aria-label="Прибутковість"
            >
              <option value="all">Будь-яка маржа</option>
              <option value="high">Висока маржа (≥3000 ₴ / ROI ≥80%)</option>
              <option value="low">Низька маржа (&lt;1500 ₴ / ROI &lt;30%)</option>
              <option value="deficit">Збиткові</option>
            </Select>

            <Select
              value={query.filters.cond}
              onChange={(e) => query.setFilter("cond", e.target.value)}
              inline
              aria-label="Стан"
            >
              <option value="all">Будь-який стан</option>
              {optionsOf(deviceCondition).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>

            {isArchiveView && (
              <Select
                value={query.filters.period}
                onChange={(e) => query.setFilter("period", e.target.value)}
                inline
                aria-label="Період"
              >
                <option value="all">За весь час</option>
                <option value="today">Сьогодні</option>
                <option value="week">7 днів</option>
                <option value="month">Цей місяць</option>
              </Select>
            )}

            <Select
              value={query.filters.sort}
              onChange={(e) => query.setFilter("sort", e.target.value)}
              inline
              aria-label="Сортування"
            >
              <option value="newest">Сортування: Спочатку новіші</option>
              <option value="oldest">Сортування: Найдовше на складі</option>
              <option value="margin_desc">Сортування: Найбільша маржа (₴)</option>
              <option value="roi_desc">Сортування: Найвищий ROI (%)</option>
              <option value="price_desc">Сортування: Від найдорожчих</option>
              <option value="price_asc">Сортування: Від найдешевших</option>
            </Select>
          </Toolbar>
        }
        empty={{
          title:
            segment === "attention"
              ? "Розбіжностей немає"
              : segment === "all"
                ? "Техніки ще немає"
                : `На етапі «${stageLabels[segment as DeviceStage] ?? ""}» порожньо`,
          description:
            segment === "attention"
              ? "Дані про ремонти узгоджені з картками пристроїв."
              : "Додайте перший пристрій — він одразу стане на конвеєр.",
          icon: <IconDevice size={20} />,
          action:
            segment === "all" || segment === "in_stock" ? (
              <AddDeviceButton parts={parts} safes={safes} registers={registers} size="half" />
            ) : undefined,
        }}
        noResults={{
          title: "Нічого не знайдено",
          description: "Подивіться на лічильники етапів або скиньте фільтри віку/маржі.",
        }}
      />

      {/* Швидка переоцінка пристрою в 1 клік */}
      <Modal
        isOpen={!!repricingDevice}
        onClose={() => setRepricingDevice(null)}
        title="Швидка переоцінка пристрою"
        description={
          repricingDevice
            ? `${repricingDevice.brand} ${repricingDevice.model} ${repricingDevice.storage ?? ""}`.trim()
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRepricingDevice(null)}>
              Скасувати
            </Button>
            <Button
              isLoading={isPending}
              disabled={!newPriceValue || Number(newPriceValue) < 0}
              onClick={() =>
                repricingDevice &&
                run(
                  () => updateDevicePrice(repricingDevice.id, Number(newPriceValue)),
                  () => setRepricingDevice(null),
                )
              }
            >
              Зберегти нову ціну
            </Button>
          </>
        }
      >
        {repricingDevice && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-surface-subtle/50 p-3 text-xs tabular-nums">
              <div>
                <div className="text-muted">Вкладено</div>
                <div className="mt-0.5 font-bold text-ink">
                  {repricePreviewCost.toLocaleString("uk-UA")} ₴
                </div>
              </div>
              <div>
                <div className="text-muted">Нова маржа</div>
                <div
                  className={cn(
                    "mt-0.5 font-bold",
                    repricePreviewMargin < 0 ? "text-danger" : "text-emerald-700",
                  )}
                >
                  {repricePreviewMargin > 0
                    ? `+${repricePreviewMargin.toLocaleString("uk-UA")} ₴`
                    : `${repricePreviewMargin.toLocaleString("uk-UA")} ₴`}
                </div>
              </div>
              <div>
                <div className="text-muted">Новий ROI</div>
                <div
                  className={cn(
                    "mt-0.5 font-bold",
                    repricePreviewRoi < 0
                      ? "text-danger"
                      : repricePreviewRoi < 25
                        ? "text-amber-700"
                        : "text-emerald-700",
                  )}
                >
                  {repricePreviewRoi > 0 ? `+${repricePreviewRoi}%` : `${repricePreviewRoi}%`}
                </div>
              </div>
            </div>

            <Input
              label="Нова роздрібна ціна, ₴"
              type="number"
              inputMode="numeric"
              min={0}
              value={newPriceValue}
              onChange={(e) => setNewPriceValue(e.target.value)}
            />

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-muted">Швидкі знижки від поточної ціни ({repricingDevice.price.toLocaleString("uk-UA")} ₴):</div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "−5%", val: Math.round((repricingDevice.price * 0.95) / 50) * 50 },
                  { label: "−10%", val: Math.round((repricingDevice.price * 0.9) / 50) * 50 },
                  { label: "−300 ₴", val: Math.max(0, repricingDevice.price - 300) },
                  { label: "−500 ₴", val: Math.max(0, repricingDevice.price - 500) },
                  { label: "У нуль (собівартість)", val: repricePreviewCost },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setNewPriceValue(String(preset.val))}
                    className="rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-ink transition-colors hover:border-accent hover:text-accent cursor-pointer tabular-nums"
                  >
                    {preset.label} ({preset.val.toLocaleString("uk-UA")} ₴)
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Перегляд і редагування */}
      <Drawer
        isOpen={!!selectedDevice}
        onClose={() => {
          setSelectedDevice(null);
          setIsEditing(false);
        }}
        title={isEditing ? "Редагувати пристрій" : "Деталі пристрою"}
        size="half"
      >
        {selectedDevice &&
          (isEditing ? (
            <DeviceForm
              onSuccess={() => {
                setSelectedDevice(null);
                setIsEditing(false);
              }}
              device={selectedDevice}
              parts={parts}
              safes={safes}
              registers={registers}
            />
          ) : (
            <DeviceDetailView
              device={selectedDevice}
              onEdit={() => setIsEditing(true)}
              onSell={() => {
                setSellingDevice(selectedDevice);
                setSelectedDevice(null);
              }}
              onClose={() => setSelectedDevice(null)}
            />
          ))}
      </Drawer>

      {/* Продаж — єдиний шлях до статусу «продано» */}
      <Drawer
        isOpen={!!sellingDevice}
        onClose={() => setSellingDevice(null)}
        title="Швидкий продаж техніки"
        size="default"
      >
        {sellingDevice && (
          <SaleForm
            customers={customers}
            cashRegisters={cashRegisters}
            devices={devices}
            accessories={accessories}
            services={services}
            initialCategory="device"
            initialItemId={sellingDevice.id}
            onSuccess={() => setSellingDevice(null)}
          />
        )}
      </Drawer>

      {/* Прийом із дороги — рухає гроші з сейфа */}
      <Modal
        isOpen={!!receivingDevice}
        onClose={() => { if (!receipt.pending) setReceivingDevice(null); }}
        title="Прийняти пристрій на склад"
        description={
          receivingDevice ? `${receivingDevice.brand} ${receivingDevice.model}` : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" disabled={receipt.pending} onClick={() => setReceivingDevice(null)}>
              Скасувати
            </Button>
            <Button
              isLoading={receipt.pending}
              disabled={!receivingDevice || !!receivingDevice.purchase_id || !receipt.valid(receivingDevice.cost_price)}
              onClick={async () => {
                if (receivingDevice && await receipt.submit("device", receivingDevice.id, receivingDevice.cost_price)) {
                  setReceivingDevice(null);
                }
              }}
            >
              Прийняти
            </Button>
          </>
        }
      >
        {receivingDevice && (receivingDevice.purchase_id ? (
          <p>Цей пристрій належить до поставки. Прийміть її в розділі «Закупівлі».</p>
        ) : (
          <ReceiptPaymentFields form={receipt} kind="device" safes={safes} amount={receivingDevice.cost_price} />
        ))}
      </Modal>

      {/* Складський ремонт — два поля, бо клієнта, гарантії й квитанції тут немає */}
      <Modal
        isOpen={!!repairing}
        onClose={() => setRepairing(null)}
        title="Відправити в ремонт"
        description={repairing ? `${repairing.brand} ${repairing.model}` : undefined}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRepairing(null)}>
              Скасувати
            </Button>
            <Button
              isLoading={isPending}
              disabled={repairIssue.trim().length < 5}
              onClick={() =>
                repairing &&
                run(
                  () =>
                    createWarehouseRepair(repairing.id, repairIssue, Number(repairCost) || 0),
                  () => setRepairing(null),
                )
              }
            >
              Створити ремонт
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Textarea
            label="Що ремонтуємо"
            value={repairIssue}
            onChange={(e) => setRepairIssue(e.target.value)}
            rows={3}
            placeholder="Напр. заміна акумулятора, не тримає заряд"
            hint="Від 5 символів."
          />
          <Input
            label="Кошторис, ₴"
            type="number"
            inputMode="numeric"
            min={0}
            value={repairCost}
            onChange={(e) => setRepairCost(e.target.value)}
            hint="Собівартість робіт і деталей. Уточните пізніше."
          />
        </div>
      </Modal>

      {/* Видалення — раніше це був native confirm() */}
      <Modal
        isOpen={!!deletingDevice}
        onClose={() => setDeletingDevice(null)}
        title="Видалити пристрій?"
        description={
          deletingDevice
            ? `${deletingDevice.brand} ${deletingDevice.model} буде видалено назавжди.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeletingDevice(null)}>
              Скасувати
            </Button>
            <Button
              variant="danger"
              isLoading={isPending}
              onClick={() =>
                deletingDevice &&
                run(() => deleteDevice(deletingDevice.id), () => setDeletingDevice(null))
              }
            >
              Видалити
            </Button>
          </>
        }
      >
        {deletingDevice && stageOf(deletingDevice).discrepancies.length > 0 && (
          <Badge tone="warning">
            По цьому пристрою є незакритий ремонт — видалення його не закриє.
          </Badge>
        )}
      </Modal>
    </>
  );
}
