"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  PaymentSourcePicker,
  spendableRegisters,
  type ChosenSource,
  type SourceAccount,
} from "@/components/ui/PaymentSourcePicker";
import { createAccessory, updateAccessory } from "@/lib/actions/accessories";
import { Input } from "@/components/ui/Input";
import { MerchandisingFields } from "@/components/forms/MerchandisingFields";
import { accessoryType, optionsOf } from "@/lib/domain-labels";
import {
  CABLE_IN_OPTIONS,
  CABLE_OUT_OPTIONS,
  CABLE_WATTS_OPTIONS,
  CHARGER_IN_OPTIONS,
  CHARGER_OUT_OPTIONS,
  CHARGER_WATTS_OPTIONS,
  POWERBANK_IN_OPTIONS,
  POWERBANK_OUT_OPTIONS,
  POWERBANK_WATTS_OPTIONS,
  PORTS_COUNT_OPTIONS,
  formatMarketingAccessoryName,
  inferAccessorySpecs,
} from "@/lib/accessories-specs";
import {
  CostAdjustmentModal,
  type CostAdjustmentData,
} from "@/components/modals/CostAdjustmentModal";
import { cn } from "@/lib/utils/cn";

const initialState = { success: false, error: "" };

export interface EditableAccessory {
  id: string;
  type: string;
  name: string;
  price: number;
  cost_price: number;
  stock: number;
  min_stock?: number;
  warranty_months?: number;
  description: string | null;
  is_visible: boolean;
  old_price?: number | null;
  promo_badge?: string | null;
  is_featured?: boolean | null;
  source?: string | null;
  barcode?: string | null;
  warehouse_location?: string | null;
  photo_urls?: string[] | null;
  supplier_sku?: string | null;
  compatible_model?: string | null;
  screen_size?: string | null;
  connector_in?: string | null;
  connector_out?: string | null;
  ports_count?: number | null;
  power_watts?: number | null;
}

export function AccessoryForm({
  onSuccess,
  accessory,
  safes = [],
  registers = [],
}: {
  onSuccess: () => void;
  accessory?: EditableAccessory;
  safes?: SourceAccount[];
  /** Каси як джерело оплати. Пікер лишить із них лише безготівкові. */
  registers?: SourceAccount[];
}) {
  const action = accessory ? updateAccessory.bind(null, accessory.id) : createAccessory;
  const [state, formAction, pending] = useActionState(action, initialState);
  const [source, setSource] = useState<ChosenSource | null>(null);
  const [selectedType, setSelectedType] = useState(accessory?.type ?? "case");
  const [nameValue, setNameValue] = useState(accessory?.name ?? "");
  const [priceValue, setPriceValue] = useState<string>(
    accessory?.price !== undefined && accessory?.price !== null
      ? String(accessory.price)
      : "",
  );

  // Структуровані технічні поля для кабелів, зарядних пристроїв та павербанків
  const [connectorIn, setConnectorIn] = useState<string>(accessory?.connector_in ?? "");
  const [connectorOut, setConnectorOut] = useState<string>(accessory?.connector_out ?? "");
  const [portsCount, setPortsCount] = useState<string>(
    accessory?.ports_count ? String(accessory.ports_count) : "",
  );
  const [powerWatts, setPowerWatts] = useState<string>(
    accessory?.power_watts ? String(accessory.power_watts) : "",
  );
  const [manualSpecsTouched, setManualSpecsTouched] = useState<boolean>(
    Boolean(
      accessory?.connector_in ||
        accessory?.connector_out ||
        accessory?.ports_count ||
        accessory?.power_watts,
    ),
  );

  const formRef = useRef<HTMLFormElement>(null);
  const isEdit = !!accessory;
  const [costAdjustmentModalOpen, setCostAdjustmentModalOpen] = useState(false);
  const [pendingAdjustment, setPendingAdjustment] = useState<{
    oldCost: number;
    newCost: number;
  } | null>(null);
  const [adjustmentData, setAdjustmentData] = useState<CostAdjustmentData | null>(null);

  const applyInferredFromName = (type: string, rawName: string) => {
    const inferred = inferAccessorySpecs(type, rawName);
    if (inferred.connector_in) setConnectorIn(inferred.connector_in);
    if (inferred.connector_out) setConnectorOut(inferred.connector_out);
    if (inferred.ports_count !== null) setPortsCount(String(inferred.ports_count));
    if (inferred.power_watts !== null) setPowerWatts(String(inferred.power_watts));
  };

  const handleTypeChange = (newType: string) => {
    setSelectedType(newType);
    if (newType === "cable" || newType === "charger" || newType === "powerbank") {
      const inferred = inferAccessorySpecs(newType, nameValue);
      setConnectorIn(
        inferred.connector_in ??
          (newType === "charger" ? "220V (МЗП)" : newType === "powerbank" ? "Type-C" : ""),
      );
      setConnectorOut(inferred.connector_out ?? "");
      setPortsCount(
        inferred.ports_count !== null
          ? String(inferred.ports_count)
          : newType === "cable"
            ? "1"
            : "",
      );
      setPowerWatts(inferred.power_watts !== null ? String(inferred.power_watts) : "");
      setManualSpecsTouched(false);
    } else {
      setConnectorIn("");
      setConnectorOut("");
      setPortsCount("");
      setPowerWatts("");
    }
  };

  const handleNameChange = (val: string) => {
    setNameValue(val);
    if (
      !manualSpecsTouched &&
      (selectedType === "cable" || selectedType === "charger" || selectedType === "powerbank")
    ) {
      applyInferredFromName(selectedType, val);
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (isEdit && adjustmentData === null) {
      const formData = new FormData(e.currentTarget);
      const newCost = Number(formData.get("cost_price")) || 0;
      const oldCost = Number(accessory?.cost_price) || 0;

      if (newCost !== oldCost) {
        e.preventDefault();
        setPendingAdjustment({ oldCost, newCost });
        setCostAdjustmentModalOpen(true);
        return;
      }
    }
  };

  const handleConfirmAdjustment = (data: CostAdjustmentData) => {
    setAdjustmentData(data);
    setCostAdjustmentModalOpen(false);
    setTimeout(() => {
      formRef.current?.requestSubmit();
    }, 50);
  };

  useEffect(() => {
    if (state.success) onSuccess();
  }, [state.success, onSuccess]);

  const hasTechSpecs =
    selectedType === "cable" || selectedType === "charger" || selectedType === "powerbank";

  return (
    <>
      <form ref={formRef} action={formAction} onSubmit={handleSubmit} className="space-y-4">
        {adjustmentData && pendingAdjustment && (
          <>
            <input type="hidden" name="adjustment_action" value={adjustmentData.action} />
            <input
              type="hidden"
              name="adjustment_source_type"
              value={adjustmentData.sourceType}
            />
            <input
              type="hidden"
              name="adjustment_source_id"
              value={adjustmentData.sourceId}
            />
            <input
              type="hidden"
              name="adjustment_payment_method"
              value={adjustmentData.paymentMethod}
            />
            <input
              type="hidden"
              name="cost_delta"
              value={pendingAdjustment.newCost - pendingAdjustment.oldCost}
            />
          </>
        )}

        {/* Приховані поля технічних характеристик для Server Action */}
        <input type="hidden" name="connector_in" value={hasTechSpecs ? connectorIn : ""} />
        <input type="hidden" name="connector_out" value={hasTechSpecs ? connectorOut : ""} />
        <input type="hidden" name="ports_count" value={hasTechSpecs ? portsCount : ""} />
        <input type="hidden" name="power_watts" value={hasTechSpecs ? powerWatts : ""} />

        {state.error && (
          <div className="fixed bottom-5 right-5 z-[9999] max-w-sm rounded-xl border border-rose/30 bg-warm-surface p-4 shadow-2xl animate-in fade-in slide-in-from-bottom-5 duration-300">
            <div className="flex items-start gap-3">
              <span className="text-rose text-base mt-0.5">⚠️</span>
              <div className="space-y-2">
                <p className="text-sm font-medium text-text-primary">{state.error}</p>
                {state.error.toLowerCase().includes("недостатньо коштів") && (
                  <div className="pt-1">
                    <a
                      href="/admin/finance"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-violet px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-violet-hover cursor-pointer"
                    >
                      Перейти до фінансів ↗
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="w-full">
          <label className="mb-1.5 block text-xs font-medium text-text-secondary">
            Категорія
          </label>
          <select
            name="type"
            required
            value={selectedType}
            onChange={(e) => handleTypeChange(e.target.value)}
            className="w-full rounded-xl border border-warm-border/60 bg-warm-surface px-4 py-3 text-sm text-text-primary outline-none transition-colors focus:border-violet/40"
          >
            {optionsOf(accessoryType).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <Input
          label="Назва аксесуару (складська)"
          name="name"
          required
          placeholder={
            selectedType === "cable"
              ? "Кабель Hoco X128 Type-C to Type-C 60W (1m)"
              : selectedType === "charger"
                ? "МЗП Hoco C149A Charm PD30W+QC3.0 (1USB-A/1C)"
                : selectedType === "powerbank"
                  ? "Портативний ЗП Power Bank Hoco J159 22.5W+PD20W 10000 mAh"
                  : "Чохол Silicone Case iPhone 15"
          }
          value={nameValue}
          onChange={(e) => handleNameChange(e.target.value)}
        />

        {nameValue.trim().length > 2 && (() => {
          const marketingPreview = formatMarketingAccessoryName({
            type: selectedType,
            name: nameValue,
            compatible_model: accessory?.compatible_model,
            connector_in: connectorIn || null,
            connector_out: connectorOut || null,
            ports_count: portsCount ? Number(portsCount) : null,
            power_watts: powerWatts ? Number(powerWatts) : null,
          });
          return (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1338BE]/20 bg-[#EEF3FF] px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <span className="font-medium text-[#475569]">
                  ✨ Маркетингова назва на вітрині /shop:{" "}
                </span>
                <strong className="font-bold text-[#0B1220]">{marketingPreview}</strong>
              </div>
              {marketingPreview !== nameValue.trim() && (
                <button
                  type="button"
                  onClick={() => setNameValue(marketingPreview)}
                  className="shrink-0 rounded-lg bg-[#1338BE] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#0B5FFF] cursor-pointer"
                >
                  Записати як основну
                </button>
              )}
            </div>
          );
        })()}

        {/* Модель телефону та діагональ — для чохлів і захисних стікол */}
        {(selectedType === "case" || selectedType === "screen_protector") && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Модель телефону"
              name="compatible_model"
              placeholder="iPhone 15 Pro, Samsung S24 Ultra..."
              defaultValue={accessory?.compatible_model ?? ""}
            />
            {selectedType === "screen_protector" && (
              <Input
                label="Діагональ екрана"
                name="screen_size"
                required
                placeholder='Напр. 6.1", 6.7", 6.88"'
                defaultValue={accessory?.screen_size ?? ""}
              />
            )}
          </div>
        )}

        {/* ── Структурований блок: Вхід / Вихід / Порти / Потужність для Кабелів, Блоків та Паверів ── */}
        {hasTechSpecs && (
          <div className="rounded-[var(--radius-lg)] border border-border bg-elevated p-3.5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-ink">
                  {selectedType === "cable"
                    ? "Характеристики кабелю (для обліку типів)"
                    : selectedType === "charger"
                      ? "Характеристики зарядного блока (порти й потужність)"
                      : "Характеристики павербанка (порти й потужність)"}
                </p>
                <p className="text-[11px] text-muted">
                  За цими полями склад рахує баланс кожного типу роз&apos;ємів і потужностей
                </p>
              </div>
              {nameValue.trim().length > 3 && (
                <button
                  type="button"
                  onClick={() => {
                    applyInferredFromName(selectedType, nameValue);
                    setManualSpecsTouched(false);
                  }}
                  className="shrink-0 rounded-[var(--radius-sm)] border border-accent/40 bg-accent-subtle px-2.5 py-1 text-[11px] font-semibold text-accent-ink hover:bg-accent hover:text-on-accent transition-colors cursor-pointer"
                >
                  Визначити з назви
                </button>
              )}
            </div>

            {/* 1. ВХІД (connector_in) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-ink">
                {selectedType === "cable"
                  ? "Вхід (у блок живлення):"
                  : selectedType === "charger"
                    ? "Тип живлення (вхід):"
                    : "Вхід для зарядки павербанка:"}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(selectedType === "cable"
                  ? CABLE_IN_OPTIONS
                  : selectedType === "charger"
                    ? CHARGER_IN_OPTIONS
                    : POWERBANK_IN_OPTIONS
                ).map((opt) => {
                  const active = connectorIn === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setConnectorIn(opt);
                        setManualSpecsTouched(true);
                      }}
                      className={cn(
                        "rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                        active
                          ? "border-accent bg-accent text-on-accent shadow-xs"
                          : "border-border bg-surface text-ink hover:border-accent/50 hover:bg-accent-subtle",
                      )}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. ВИХІД (connector_out) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-ink">
                {selectedType === "cable"
                  ? "Вихід (у телефон / пристрій):"
                  : "Вихідні роз'єми:"}
              </label>
              {selectedType === "cable" ? (
                <div className="flex flex-wrap gap-1.5">
                  {CABLE_OUT_OPTIONS.map((opt) => {
                    const active = connectorOut === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setConnectorOut(opt);
                          setPortsCount("1");
                          setManualSpecsTouched(true);
                        }}
                        className={cn(
                          "rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                          active
                            ? "border-accent bg-accent text-on-accent shadow-xs"
                            : "border-border bg-surface text-ink hover:border-accent/50 hover:bg-accent-subtle",
                        )}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {(selectedType === "charger"
                    ? CHARGER_OUT_OPTIONS
                    : POWERBANK_OUT_OPTIONS
                  ).map((opt) => {
                    const active = connectorOut === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setConnectorOut(opt.value);
                          setPortsCount(String(opt.defaultPorts));
                          setManualSpecsTouched(true);
                        }}
                        className={cn(
                          "rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                          active
                            ? "border-accent bg-accent text-on-accent shadow-xs"
                            : "border-border bg-surface text-ink hover:border-accent/50 hover:bg-accent-subtle",
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. КІЛЬКІСТЬ ПОРТІВ (для блоків та павербанків) */}
            {(selectedType === "charger" || selectedType === "powerbank") && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-ink">
                  Кількість вихідних портів:
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {PORTS_COUNT_OPTIONS.map((cnt) => {
                    const active = Number(portsCount) === cnt;
                    return (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => {
                          setPortsCount(String(cnt));
                          setManualSpecsTouched(true);
                        }}
                        className={cn(
                          "rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-semibold tabular transition-colors cursor-pointer",
                          active
                            ? "border-info bg-info text-on-accent shadow-xs"
                            : "border-border bg-surface text-ink hover:border-info/50 hover:bg-info-subtle",
                        )}
                      >
                        {cnt} {cnt === 1 ? "порт" : "порти"}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. ПОТУЖНІСТЬ (power_watts) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-ink">
                Потужність (W):
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {(selectedType === "cable"
                  ? CABLE_WATTS_OPTIONS
                  : selectedType === "charger"
                    ? CHARGER_WATTS_OPTIONS
                    : POWERBANK_WATTS_OPTIONS
                ).map((w) => {
                  const active = Number(powerWatts) === w;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        setPowerWatts(String(w));
                        setManualSpecsTouched(true);
                      }}
                      className={cn(
                        "rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs font-semibold tabular transition-colors cursor-pointer",
                        active
                          ? "border-success bg-success text-on-accent shadow-xs"
                          : "border-border bg-surface text-ink hover:border-success/50 hover:bg-success-subtle",
                      )}
                    >
                      {w}W
                    </button>
                  );
                })}
                <div className="flex items-center gap-1 ml-1">
                  <input
                    type="number"
                    min={1}
                    max={500}
                    placeholder="Своя W"
                    value={powerWatts}
                    onChange={(e) => {
                      setPowerWatts(e.target.value);
                      setManualSpecsTouched(true);
                    }}
                    className="h-8 w-20 rounded-[var(--radius-sm)] border border-border bg-surface px-2 text-right text-xs font-semibold tabular text-ink outline-none focus:border-accent"
                  />
                  <span className="text-xs font-semibold text-muted">W</span>
                </div>
              </div>
            </div>

            {/* Підсумковий прев'ю-бейдж */}
            {(connectorIn || connectorOut || powerWatts) && (
              <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-2.5 text-xs">
                <span className="text-muted">Запишеться в базу:</span>
                {connectorIn && connectorOut && (
                  <span className="rounded-[var(--radius-xs)] bg-accent-subtle px-2 py-0.5 font-semibold text-accent-ink">
                    {connectorIn} → {connectorOut}
                  </span>
                )}
                {portsCount && (selectedType === "charger" || selectedType === "powerbank") && (
                  <span className="rounded-[var(--radius-xs)] bg-info-subtle px-2 py-0.5 font-semibold tabular text-info">
                    {portsCount} {Number(portsCount) === 1 ? "порт" : "порти"}
                  </span>
                )}
                {powerWatts && (
                  <span className="rounded-[var(--radius-xs)] bg-success-subtle px-2 py-0.5 font-semibold tabular text-success">
                    {powerWatts}W
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Собівартість (грн)"
            name="cost_price"
            type="number"
            required
            placeholder="300"
            defaultValue={accessory?.cost_price.toString() ?? ""}
          />
          <Input
            label="Ціна продажу (грн)"
            name="price"
            type="number"
            required
            placeholder="600"
            value={priceValue}
            onChange={(e) => setPriceValue(e.target.value)}
          />
        </div>

        <MerchandisingFields
          currentPrice={priceValue}
          initialOldPrice={accessory?.old_price}
          initialPromoBadge={accessory?.promo_badge}
          initialIsFeatured={accessory?.is_featured}
        />

        <div className="grid grid-cols-2 gap-4">
          {accessory ? (
            <div className="w-full">
              <label className="mb-1.5 block text-xs font-medium text-text-secondary">
                Кількість на складі
              </label>
              <input type="hidden" name="stock" value={accessory.stock} />
              <div className="w-full rounded-xl border border-warm-border/60 bg-iris/[0.03] px-4 py-3">
                <span className="text-sm font-medium text-text-primary">
                  {accessory.stock} шт
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-text-secondary">
                Змінюється закупівлею й списанням — щоб гроші й склад не розходились.
              </p>
            </div>
          ) : (
            <Input
              label="Кількість на складі"
              name="stock"
              type="number"
              required
              placeholder="10"
              defaultValue="1"
            />
          )}
          <Input
            label="Гарантія (міс)"
            name="warranty_months"
            type="number"
            required
            placeholder="6"
            defaultValue={accessory?.warranty_months?.toString() ?? "6"}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Мінімальний залишок (шт)"
            name="min_stock"
            type="number"
            placeholder="3"
            defaultValue={accessory?.min_stock?.toString() ?? "3"}
          />
          <div className="flex items-end pb-0.5">
            <p className="text-xs text-text-secondary leading-relaxed">
              Аксесуар потрапить в список закупівлі коли залишок ≤ цього значення
            </p>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-text-secondary">
            Опис (опціонально)
          </label>
          <textarea
            name="description"
            rows={2}
            defaultValue={accessory?.description ?? ""}
            placeholder="Короткий опис для вітрини..."
            className="w-full resize-none rounded-xl border border-warm-border/60 bg-warm-surface px-4 py-3 text-sm text-text-primary outline-none transition-colors focus:border-violet/40"
          />
        </div>

        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            name="is_visible"
            value="true"
            defaultChecked={accessory?.is_visible ?? true}
            className="h-4.5 w-4.5 rounded border-iris/20 text-violet focus:ring-violet"
          />
          <span className="text-sm font-medium text-text-primary">
            Показувати на вітрині
          </span>
        </label>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-text-secondary">
            Фотографії
          </label>
          <input
            type="file"
            name="photos"
            multiple
            accept="image/*"
            className="w-full text-sm text-text-primary file:mr-3 file:rounded-lg file:border-0 file:bg-violet file:px-3 file:py-2 file:text-xs file:font-medium file:text-white cursor-pointer hover:file:bg-violet-hover"
          />
          {accessory?.photo_urls && accessory.photo_urls.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {accessory.photo_urls.map((url, i) => (
                <img
                  key={i}
                  src={url}
                  alt="Photo"
                  className="h-16 w-16 object-cover rounded-lg border border-warm-border/50"
                />
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-warm-border/50 pt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-text-secondary">
                Джерело
              </label>
              <select
                name="source"
                defaultValue={accessory?.source ?? "supplier"}
                className="w-full rounded-xl border border-warm-border/60 bg-warm-surface px-4 py-3 text-sm text-text-primary outline-none transition-colors focus:border-violet/40"
              >
                <option value="supplier">Постачальник</option>
                <option value="trade_in">Trade-In</option>
                <option value="buyout">Викуп</option>
                <option value="olx">OLX</option>
                <option value="other">Інше</option>
              </select>
            </div>
            <Input
              label="Штрих-код (EAN)"
              name="barcode"
              placeholder="4820000000000"
              defaultValue={accessory?.barcode ?? ""}
            />
            <Input
              label="SKU постачальника"
              name="supplier_sku"
              placeholder="00000070503_1"
              defaultValue={accessory?.supplier_sku ?? ""}
            />
            <Input
              label="Розташування на складі"
              name="warehouse_location"
              placeholder="Стелаж Б, полиця 1"
              defaultValue={accessory?.warehouse_location ?? ""}
            />
          </div>

          {!accessory && (registers.length > 0 || safes.length > 0) && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <PaymentSourcePicker
                label="Списати з"
                safes={safes}
                registers={spendableRegisters(registers)}
                legacyName="safe_id"
                value={source}
                onChange={setSource}
              />
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={pending}
          className="btn-press mt-4 w-full rounded-xl bg-violet px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-violet-hover disabled:opacity-50"
        >
          {pending ? "Збереження..." : accessory ? "Зберегти зміни" : "Додати аксесуар"}
        </button>
      </form>

      {costAdjustmentModalOpen && pendingAdjustment && (
        <CostAdjustmentModal
          isOpen={costAdjustmentModalOpen}
          onClose={() => setCostAdjustmentModalOpen(false)}
          onConfirm={handleConfirmAdjustment}
          itemName={accessory?.name || "Аксесуар"}
          oldCost={pendingAdjustment.oldCost}
          newCost={pendingAdjustment.newCost}
          safes={safes}
          registers={registers}
          isPending={pending}
        />
      )}
    </>
  );
}
