"use client";

import { useMemo, useRef, useState } from "react";
import { IconDelete, IconPlus, IconSearch, IconSpinner } from "@/components/icons";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import { computePosTotals } from "@/lib/pos-pricing";
import { CashlessChannelPicker } from "@/components/finance/CashlessChannelPicker";
import type { CashlessChannel } from "@/lib/utils/cashless-fee";
import { Customer, CartItem, CatalogItem } from "./pos-types";
import { WARRANTY_TERMS, type WarrantyTerm } from "./pos-warranty";
import type { CheckoutOrder } from "./order-prefill";
import type { POSRecommendation } from "./usePOSCatalog";

interface POSCartSidebarProps {
  activeMobileTab: "catalog" | "cart";
  cart: CartItem[];
  cartSubtotal: number;
  discount: number;
  setDiscount: (val: number) => void;
  fixedDiscount: number;
  setFixedDiscount: (val: number) => void;
  finalTotal: number;
  clearCart: () => void;

  order?: CheckoutOrder | null;
  careOptions?: React.ReactNode;
  careCost?: number;
  orderUnmatched: string[];
  depositApplied: number;
  amountDue: number;
  updateQty: (id: string, type: string, delta: number) => void;
  updatePrice: (id: string, type: string, priceStr: string) => void;
  addToCart: (item: CatalogItem, type: "device" | "accessory" | "part" | "service") => void;
  recommendations: POSRecommendation[];

  showNewCustomer: boolean;
  setShowNewCustomer: (val: boolean) => void;
  newCustName: string;
  setNewCustName: (val: string) => void;
  newCustPhone: string;
  setNewCustPhone: (val: string) => void;
  newCustEmail: string;
  setNewCustEmail: (val: string) => void;
  custError: string;
  handleCreateCustomer: () => void;

  selectedCustomerId: string;
  handleCustomerChange: (id: string) => void;
  localCustomers: Customer[];

  isSplit: boolean;
  setIsSplit: (val: boolean) => void;
  paymentMethod: "cash" | "card" | "transfer";
  setPaymentMethod: (val: "cash" | "card" | "transfer") => void;
  cashlessChannel: CashlessChannel;
  setCashlessChannel: (val: CashlessChannel) => void;
  cashAmount: string;
  setCashAmount: (val: string) => void;
  cardAmount: string;
  setCardAmount: (val: string) => void;

  promoCode: string;
  setPromoCode: (val: string) => void;
  promoMessage: { text: string; type: "success" | "error" } | null;
  handleCheckPromo: () => void;

  actionError: string;
  pending: boolean;
  handleCheckout: (e: React.FormEvent) => void;

  linkDeviceToCustomer: boolean;
  setLinkDeviceToCustomer: (val: boolean) => void;
  notes: string;
  setNotes: (val: string) => void;

  warrantyTerm: WarrantyTerm;
  setWarrantyTerm: (val: WarrantyTerm) => void;
}

function phoneDigits(str: string): string {
  return str.replace(/\D/g, "");
}

export function POSCartSidebar({
  activeMobileTab,
  cart,
  cartSubtotal,
  discount,
  setDiscount,
  fixedDiscount,
  setFixedDiscount,
  finalTotal,
  clearCart,
  order = null,
  careOptions,
  careCost = 0,
  orderUnmatched,
  depositApplied,
  amountDue,
  updateQty,
  updatePrice,
  addToCart,
  recommendations,
  showNewCustomer,
  setShowNewCustomer,
  newCustName,
  setNewCustName,
  newCustPhone,
  setNewCustPhone,
  custError,
  handleCreateCustomer,
  selectedCustomerId,
  handleCustomerChange,
  localCustomers,
  isSplit,
  setIsSplit,
  paymentMethod,
  setPaymentMethod,
  cashlessChannel,
  setCashlessChannel,
  cashAmount,
  setCashAmount,
  cardAmount,
  setCardAmount,
  promoCode,
  setPromoCode,
  promoMessage,
  handleCheckPromo,
  actionError,
  pending,
  handleCheckout,
  linkDeviceToCustomer,
  setLinkDeviceToCustomer,
  notes,
  setNotes,
  warrantyTerm,
  setWarrantyTerm,
}: POSCartSidebarProps) {
  const [custQuery, setCustQuery] = useState("");
  const [custOpen, setCustOpen] = useState(false);
  const [showExtra, setShowExtra] = useState(false);
  const custBoxRef = useRef<HTMLDivElement>(null);

  const selectedCustomer = useMemo(
    () => localCustomers.find((c) => c.id === selectedCustomerId) ?? null,
    [localCustomers, selectedCustomerId],
  );

  const sortedCustomers = useMemo(() => {
    return [...localCustomers].sort((a, b) => a.name.localeCompare(b.name, "uk"));
  }, [localCustomers]);

  const filteredCustomers = useMemo(() => {
    const q = custQuery.trim().toLowerCase();
    if (!q) return sortedCustomers;
    const qDigits = phoneDigits(q);
    return sortedCustomers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (qDigits.length > 0 && phoneDigits(c.phone).includes(qDigits)),
    );
  }, [sortedCustomers, custQuery]);

  const totalCost = useMemo(
    () => cart.reduce((s, item) => s + item.unit_cost * item.quantity, 0),
    [cart],
  );
  const estimatedMargin = finalTotal - totalCost;
  const posTotals = useMemo(
    () => computePosTotals({ subtotal: cartSubtotal, percentDiscount: discount, fixedDiscount }),
    [cartSubtotal, discount, fixedDiscount],
  );

  const warrantyLabel =
    WARRANTY_TERMS.find((t) => t.value === warrantyTerm)?.label ?? "14 днів";

  return (
    <div
      className={cn(
        activeMobileTab === "cart" ? "flex" : "hidden lg:flex",
        "w-full lg:w-[42%] xl:w-[40%] flex-col justify-between rounded-[var(--radius-lg)] border border-border bg-surface p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto",
      )}
    >
      <div className="space-y-3.5">
        {/* ── Шапка кошика ── */}
        <div className="flex items-center justify-between border-b border-border-subtle pb-3">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-lg font-semibold tracking-tight text-ink">
              Кошик чека
            </h2>
            <span className="rounded-[var(--radius-sm)] bg-accent-subtle px-2.5 py-0.5 text-xs font-bold tabular text-accent-ink">
              {cart.length} поз.
            </span>
          </div>

          {cart.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="rounded-[var(--radius-xs)] px-2 py-1 text-xs font-semibold text-muted hover:bg-danger-subtle hover:text-danger transition-colors cursor-pointer"
            >
              Очистити
            </button>
          )}
        </div>

        {/* ── Інфо-блок видачі клієнтського замовлення ── */}
        {order && (
          <div className="rounded-[var(--radius-md)] border border-accent bg-accent-subtle/20 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">
                Видача замовлення #{order.order_no}
              </span>
              {depositApplied > 0 && (
                <span className="rounded bg-success-bg px-2 py-0.5 text-[11px] font-semibold tabular text-success">
                  Аванс: {uah(depositApplied)}
                </span>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-muted">
              {depositApplied > 0
                ? "Аванс уже в касі — чек проводиться на повну суму, а з клієнта береться лише доплата."
                : "Аванс за замовленням не вносили — клієнт платить усю суму."}
            </p>
            {careOptions}
            {order.courier && (
              <div className="space-y-1 text-xs">
                <p className="font-medium">Кур’єр по Березівці · {uah(order.courier.fee)}</p>
                <p className="wrap-anywhere">{order.courier.address}</p>
                <p>{order.courier.payment==="manager_link" ? "Клієнт обрав платіжне посилання. Перевірте надходження та канал оплати перед проведенням чека." : "Клієнт обрав готівку кур’єру. Проведіть чек після отримання коштів."}</p>
              </div>
            )}
            {orderUnmatched.length > 0 && (
              <div className="rounded-[var(--radius-sm)] border border-warning bg-warning-bg p-2">
                <p className="text-[11px] font-semibold text-warning">
                  Не знайдено на складі — додайте з вітрини:
                </p>
                <ul className="mt-1 space-y-0.5 text-[11px] text-ink">
                  {orderUnmatched.map((name) => (
                    <li key={name}>• {name}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* ── Пошуковий комбобокс Клієнта ── */}
        <div className="space-y-1.5" ref={custBoxRef}>
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-muted">Клієнт</label>
            {selectedCustomer && (
              <button
                type="button"
                onClick={() => {
                  handleCustomerChange("");
                  setCustQuery("");
                }}
                className="text-[11px] font-medium text-muted hover:text-ink transition-colors cursor-pointer"
              >
                Скинути до гостя ×
              </button>
            )}
          </div>

          {showNewCustomer ? (
            <div className="rounded-[var(--radius-md)] border border-border bg-surface-elevated p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-ink">Новий клієнт</p>
                <button
                  type="button"
                  onClick={() => setShowNewCustomer(false)}
                  className="text-xs text-muted hover:text-ink cursor-pointer"
                >
                  Скасувати
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Ім'я та прізвище"
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  className="h-9 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2.5 text-xs text-ink outline-none focus:border-ink"
                />
                <input
                  type="tel"
                  placeholder="+380..."
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  className="h-9 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2.5 text-xs text-ink outline-none focus:border-ink"
                />
              </div>
              {custError && <p className="text-xs font-medium text-danger">{custError}</p>}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleCreateCustomer}
                  className="rounded-[var(--radius-sm)] bg-ink px-3 py-1.5 text-xs font-semibold text-inverse-ink hover:opacity-90 transition-opacity cursor-pointer"
                >
                  Зберегти клієнта
                </button>
              </div>
            </div>
          ) : selectedCustomer ? (
            <div className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-border bg-surface-elevated px-3 py-2 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-ink">{selectedCustomer.name}</span>
                <span className="mx-1.5 text-subtle">·</span>
                <span className="tabular text-muted">{selectedCustomer.phone}</span>
              </div>
              {selectedCustomer.discount_percent > 0 && (
                <span className="shrink-0 rounded bg-success-bg px-1.5 py-0.5 text-[11px] font-semibold tabular text-success">
                  −{selectedCustomer.discount_percent}%
                </span>
              )}
            </div>
          ) : (
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
                <IconSearch size={14} />
              </span>
              <input
                type="text"
                role="combobox"
                aria-expanded={custOpen}
                aria-controls="pos-customer-listbox"
                placeholder="Роздрібний покупець (або введи ім'я / телефон)..."
                value={custQuery}
                onFocus={() => setCustOpen(true)}
                onBlur={() => {
                  setTimeout(() => setCustOpen(false), 160);
                }}
                onChange={(e) => {
                  setCustQuery(e.target.value);
                  setCustOpen(true);
                }}
                className="h-9 w-full rounded-[var(--radius-md)] border border-border bg-surface-elevated pl-8.5 pr-3 text-xs text-ink placeholder:text-muted outline-none transition-colors focus:border-ink focus:bg-surface"
              />

              {custOpen && (
                <div
                  id="pos-customer-listbox"
                  role="listbox"
                  className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-[var(--radius-md)] border border-border bg-surface shadow-lg"
                >
                  <ul className="max-h-48 divide-y divide-border-subtle overflow-y-auto">
                    {filteredCustomers.length === 0 ? (
                      <li className="px-3 py-2.5 text-xs text-muted">
                        Клієнта не знайдено
                      </li>
                    ) : (
                      filteredCustomers.map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={selectedCustomerId === c.id}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleCustomerChange(c.id);
                              setCustQuery("");
                              setCustOpen(false);
                            }}
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-hover cursor-pointer"
                          >
                            <span className="truncate font-medium text-ink">{c.name}</span>
                            <span className="flex shrink-0 items-center gap-1.5">
                              <span className="tabular text-muted">{c.phone}</span>
                              {c.discount_percent > 0 && (
                                <span className="rounded bg-success-bg px-1.5 py-0.5 text-[10px] font-semibold text-success">
                                  −{c.discount_percent}%
                                </span>
                              )}
                            </span>
                          </button>
                        </li>
                      ))
                    )}
                  </ul>

                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      if (custQuery.trim()) {
                        const digits = phoneDigits(custQuery);
                        if (digits.length >= 6) setNewCustPhone(custQuery.trim());
                        else setNewCustName(custQuery.trim());
                      }
                      setCustOpen(false);
                      setShowNewCustomer(true);
                    }}
                    className="flex w-full items-center justify-center gap-1.5 border-t border-border bg-surface-elevated px-3 py-2 text-xs font-semibold text-ink hover:bg-hover transition-colors cursor-pointer"
                  >
                    <IconPlus size={13} />
                    Додати нового клієнта
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Список позицій у кошику ── */}
        {cart.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[var(--radius-md)] border border-dashed border-border py-10 px-4 text-center">
            <p className="text-sm font-semibold text-muted">Кошик порожній</p>
            <p className="mt-1 text-xs text-muted">
              Натисни на товар чи послугу ліворуч, щоб додати в чек
            </p>
          </div>
        ) : (
          <ul className="max-h-72 divide-y divide-border-subtle overflow-y-auto border-y border-border-subtle pr-1">
            {cart.map((item) => {
              const itemTotal = item.unit_price * item.quantity;
              const isUnderCost = item.unit_price < item.unit_cost;

              return (
                <li
                  key={`${item.id}-${item.item_type}`}
                  className={cn(
                    "flex items-center justify-between gap-3 py-3",
                    isUnderCost && "bg-warning-subtle px-2 -mx-2 rounded-[var(--radius-sm)]",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-ink">
                        {item.name}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                      <span>собів. {uah(item.unit_cost)}</span>
                      {item.imei && <span className="font-mono">· IMEI: {item.imei}</span>}
                      {item.sku && <span className="font-mono">· {item.sku}</span>}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {/* Ціна за од. */}
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        aria-label={`Ціна ${item.name}`}
                        value={item.unit_price}
                        onChange={(e) =>
                          updatePrice(item.id, item.item_type, e.target.value)
                        }
                        className={cn(
                          "h-8 w-18 rounded-[var(--radius-sm)] border px-2 text-right text-xs font-semibold tabular outline-none",
                          isUnderCost
                            ? "border-warning bg-warning-subtle font-bold text-warning"
                            : "border-border bg-elevated text-ink focus:border-accent",
                        )}
                      />
                      <span className="text-xs text-muted">₴</span>
                    </div>

                    {/* Кількість */}
                    {item.item_type !== "device" ? (
                      <div className="inline-flex h-8 items-center rounded-[var(--radius-sm)] border border-border bg-elevated">
                        <button
                          type="button"
                          onClick={() => updateQty(item.id, item.item_type, -1)}
                          className="px-2.5 text-sm font-semibold text-muted hover:text-ink cursor-pointer"
                        >
                          −
                        </button>
                        <span className="min-w-[1.5rem] text-center text-xs font-bold tabular text-ink">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(item.id, item.item_type, 1)}
                          className="px-2.5 text-sm font-semibold text-muted hover:text-ink cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <span className="px-1.5 text-xs font-semibold tabular text-muted">×1</span>
                    )}

                    {/* Сума рядка */}
                    <span className="min-w-[4.25rem] text-right text-sm font-bold tabular text-ink">
                      {uah(itemTotal)}
                    </span>

                    <button
                      type="button"
                      aria-label={`Видалити ${item.name}`}
                      onClick={() => updateQty(item.id, item.item_type, -item.quantity)}
                      className="rounded p-1 text-muted hover:bg-danger-subtle hover:text-danger transition-colors cursor-pointer"
                    >
                      <IconDelete size={15} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* ── Розумні допродажі (Cross-sell recommendations) ── */}
        {cart.length > 0 && recommendations.length > 0 && (
          <div className="rounded-[var(--radius-md)] border border-accent/25 bg-accent-subtle/40 p-3 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-accent-ink">
              Рекомендовано до чека
            </p>
            <div className="flex flex-col gap-1.5">
              {recommendations.map((rec) => (
                <button
                  key={`${rec.type}:${rec.item.id}`}
                  type="button"
                  onClick={() => addToCart(rec.item, rec.type)}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-2 text-left text-xs transition-colors hover:border-accent hover:bg-elevated cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <IconPlus size={13} className="text-accent shrink-0" />
                    <span className="truncate font-semibold text-ink">
                      {rec.item.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-[var(--radius-xs)] bg-accent-subtle px-1.5 py-0.5 text-[10px] font-semibold text-accent-ink">
                      {rec.reason}
                    </span>
                    <span className="tabular font-bold text-ink">
                      {uah(rec.item.price || 0)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── Нижній блок: Знижка, Спойлер Додатково, Метод оплати та Кнопка продажу ── */}
      <form onSubmit={handleCheckout} className="mt-4 space-y-3 border-t border-border-subtle pt-3.5">
        {/* Швидка знижка (%) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink">Знижка:</span>
          <div className="flex items-center gap-1.5">
            {[0, 5, 10].map((presetPct) => (
              <button
                key={presetPct}
                type="button"
                onClick={() => setDiscount(presetPct)}
                className={cn(
                  "h-9 rounded-[var(--radius-sm)] border px-3 text-xs font-semibold tabular transition-colors cursor-pointer",
                  discount === presetPct
                    ? "border-ink bg-ink text-inverse-ink"
                    : "border-border bg-elevated text-ink hover:bg-hover",
                )}
              >
                {presetPct === 0 ? "Без знижки" : `−${presetPct}%`}
              </button>
            ))}
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={0}
                max={100}
                aria-label="Знижка у відсотках"
                value={discount || ""}
                placeholder="0"
                onChange={(e) =>
                  setDiscount(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                }
                className="h-9 w-14 rounded-[var(--radius-sm)] border border-border bg-elevated px-2 text-right text-xs font-semibold tabular text-ink outline-none focus:border-accent"
              />
              <span className="text-xs font-semibold text-muted">%</span>
            </div>
          </div>
        </div>

        {/* Прив'язка пристрою до клієнта */}
        {selectedCustomerId && cart.some((c) => c.item_type === "device") && (
          <label className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-border-subtle bg-surface-elevated px-3 py-2 text-xs text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={linkDeviceToCustomer}
              onChange={(e) => setLinkDeviceToCustomer(e.target.checked)}
              className="size-4 rounded border-border accent-accent cursor-pointer"
            />
            <span className="font-medium">Прив&apos;язати куплений пристрій до профілю клієнта</span>
          </label>
        )}

        {/* Спойлер: Гарантія, Коментар, Промокод */}
        <div className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-elevated">
          <button
            type="button"
            onClick={() => setShowExtra((v) => !v)}
            aria-expanded={showExtra}
            className="flex w-full items-center justify-between px-3 py-2 text-xs font-medium text-ink cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <span className="text-muted">Додатково (гарантія, нотатка, промокод)</span>
            </span>
            <span className="flex items-center gap-2">
              <span className="rounded bg-surface border border-border-subtle px-1.5 py-0.5 text-[10px] font-semibold text-ink">
                Гарантія: {warrantyLabel}
              </span>
              <span className="text-muted">{showExtra ? "▲" : "▼"}</span>
            </span>
          </button>

          {showExtra && (
            <div className="space-y-2.5 border-t border-border-subtle p-3 text-xs">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-muted">
                  Гарантія на чек
                </label>
                <select
                  value={warrantyTerm}
                  onChange={(e) => setWarrantyTerm(e.target.value as WarrantyTerm)}
                  className="h-8.5 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2.5 text-xs text-ink outline-none focus:border-ink cursor-pointer"
                >
                  {WARRANTY_TERMS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-muted">
                  Коментар до продажу
                </label>
                <input
                  type="text"
                  placeholder="Внутрішня нотатка..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="h-8.5 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2.5 text-xs text-ink outline-none focus:border-ink"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-muted">
                  Промокод партнера
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder="Введіть промокод..."
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    className="h-8.5 flex-1 rounded-[var(--radius-sm)] border border-border bg-surface px-2.5 text-xs text-ink outline-none focus:border-ink"
                  />
                  <button
                    type="button"
                    onClick={handleCheckPromo}
                    className="rounded-[var(--radius-sm)] border border-border bg-surface px-3 text-xs font-medium text-ink hover:bg-hover transition-colors cursor-pointer"
                  >
                    Застосувати
                  </button>
                </div>
                {promoMessage && (
                  <p
                    className={cn(
                      "mt-1 text-[11px] font-medium",
                      promoMessage.type === "success" ? "text-success" : "text-danger",
                    )}
                  >
                    {promoMessage.text}
                  </p>
                )}
              </div>
            </div>
          )}

          {((!isSplit && paymentMethod === "card") || (isSplit && (parseFloat(cardAmount) || 0) > 0)) && (
            <div className="border-t border-border-subtle pt-2.5">
              <CashlessChannelPicker
                value={cashlessChannel}
                onChange={setCashlessChannel}
                amount={isSplit ? parseFloat(cardAmount) || 0 : amountDue}
                compact
              />
            </div>
          )}
        </div>

        {/* Метод оплати: Великі кнопки Готівка / Картка / Split на всю ширину */}
        <div className="rounded-[var(--radius-md)] border border-border bg-elevated p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink">Метод оплати</span>
            <span className="text-[11px] font-medium text-muted">
              {isSplit
                ? "Комбінована (Готівка + Картка)"
                : paymentMethod === "cash"
                  ? "В основну касу готівкою"
                  : "Безготівково на термінал / рахунок"}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setIsSplit(false);
                setPaymentMethod("cash");
              }}
              className={cn(
                "btn-press flex h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border text-sm font-bold transition-all cursor-pointer",
                !isSplit && paymentMethod === "cash"
                  ? "border-success bg-success text-on-accent shadow-xs"
                  : "border-border bg-surface text-ink hover:border-success/50 hover:bg-success-subtle hover:text-success",
              )}
            >
              <span>Готівка</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsSplit(false);
                setPaymentMethod("card");
              }}
              className={cn(
                "btn-press flex h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border text-sm font-bold transition-all cursor-pointer",
                !isSplit && paymentMethod === "card"
                  ? "border-info bg-info text-on-accent shadow-xs"
                  : "border-border bg-surface text-ink hover:border-info/50 hover:bg-info-subtle hover:text-info",
              )}
            >
              <span>Картка</span>
            </button>

            <button
              type="button"
              onClick={() => setIsSplit(true)}
              className={cn(
                "btn-press flex h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border text-sm font-bold transition-all cursor-pointer",
                isSplit
                  ? "border-accent bg-accent text-on-accent shadow-xs"
                  : "border-border bg-surface text-ink hover:border-accent/50 hover:bg-accent-subtle hover:text-accent-ink",
              )}
            >
              <span>Split 50/50</span>
            </button>
          </div>

          {isSplit && (
            <div className="grid grid-cols-2 gap-2.5 border-t border-border-subtle pt-2.5">
              <div>
                <label
                  htmlFor="cash_amount"
                  className="mb-1 block text-[11px] text-muted"
                >
                  Готівкою (₴)
                </label>
                <input
                  id="cash_amount"
                  type="number"
                  value={cashAmount}
                  onChange={(e) => {
                    setCashAmount(e.target.value);
                    const val = parseFloat(e.target.value) || 0;
                    setCardAmount(Math.max(0, amountDue - val).toString());
                  }}
                  className="h-8.5 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2.5 text-right text-xs tabular text-ink outline-none focus:border-ink"
                />
              </div>
              <div>
                <label
                  htmlFor="card_amount"
                  className="mb-1 block text-[11px] text-muted"
                >
                  Карткою (₴)
                </label>
                <input
                  id="card_amount"
                  type="number"
                  value={cardAmount}
                  onChange={(e) => {
                    setCardAmount(e.target.value);
                    const val = parseFloat(e.target.value) || 0;
                    setCashAmount(Math.max(0, amountDue - val).toString());
                  }}
                  className="h-8.5 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2.5 text-right text-xs tabular text-ink outline-none focus:border-ink"
                />
              </div>
            </div>
          )}

          {((!isSplit && paymentMethod === "card") || (isSplit && (parseFloat(cardAmount) || 0) > 0)) && (
            <div className="border-t border-border-subtle pt-2.5">
              <CashlessChannelPicker
                value={cashlessChannel}
                onChange={setCashlessChannel}
                amount={isSplit ? parseFloat(cardAmount) || 0 : amountDue}
                compact
              />
            </div>
          )}
        </div>

        {/* Підсумкова калькуляція */}
        <div className="space-y-1 text-xs">
          {(discount > 0 || fixedDiscount > 0 || depositApplied > 0 || order?.courier || careCost > 0) && (
            <div className="flex justify-between text-muted">
              <span>Сума позицій:</span>
              <span className="tabular font-medium text-ink">{uah(cartSubtotal)}</span>
            </div>
          )}
          {discount > 0 && (
            <div className="flex justify-between text-success">
              <span>Знижка ({discount}%):</span>
              <span className="tabular font-semibold">−{uah(posTotals.percentDiscountAmount)}</span>
            </div>
          )}
          {fixedDiscount > 0 && (
            <div className="flex items-center justify-between gap-2 text-success">
              <span className="flex items-center gap-1.5">
                <span>
                  Знижка з онлайн-замовлення
                  {order?.promo_code ? ` (${order.promo_code})` : ""}:
                </span>
                <button
                  type="button"
                  onClick={() => setFixedDiscount(0)}
                  className="rounded px-1.5 py-0.5 text-[10px] font-medium text-muted underline-offset-2 hover:bg-hover hover:text-ink hover:underline cursor-pointer"
                >
                  Скинути
                </button>
              </span>
              <span className="tabular font-semibold">−{uah(posTotals.fixedDiscountAmount)}</span>
            </div>
          )}
          {careCost > 0 && <div className="flex justify-between gap-2">
            <span>Care 365+ без знижки</span><strong>{uah(careCost)}</strong>
          </div>}
          {order?.courier && <div className="flex justify-between gap-2">
            <span>Доставка по Березівці</span><span>{uah(order.courier.fee)}</span>
          </div>}
          {depositApplied > 0 && (
            <div className="flex justify-between text-success">
              <span>Аванс замовлення:</span>
              <span className="tabular font-semibold">−{uah(depositApplied)}</span>
            </div>
          )}

          <div className="flex items-baseline justify-between border-t border-border-subtle pt-2">
            <div>
              <span className="text-sm font-semibold text-ink">
                {depositApplied > 0 ? "Доплата клієнта:" : "До сплати:"}
              </span>
              {cart.length > 0 && (
                <span className="ml-2 text-[11px] tabular text-muted">
                  (маржа {estimatedMargin >= 0 ? `+${uah(estimatedMargin)}` : uah(estimatedMargin)})
                </span>
              )}
            </div>
            <span
              className={cn(
                "font-display text-2xl font-semibold leading-none tabular",
                amountDue < 0 ? "text-danger" : "text-ink",
              )}
            >
              {uah(depositApplied > 0 ? amountDue : finalTotal)}
            </span>
          </div>

          {amountDue < 0 && (
            <p className="text-[11px] font-medium text-danger">
              Аванс більший за чек. Каса решти з авансу не видає — виправте ціни або поверніть різницю окремо.
            </p>
          )}
        </div>

        {actionError && (
          <div className="rounded-[var(--radius-md)] border border-danger bg-danger-bg px-3 py-2 text-xs font-medium text-danger">
            {actionError}
          </div>
        )}

        <button
          type="submit"
          disabled={pending || cart.length === 0 || amountDue < 0}
          className="btn-press flex h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-md)] bg-accent px-4 text-sm font-semibold text-on-accent shadow-xs transition-colors hover:bg-accent-hover active:bg-accent-active disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
        >
          {pending ? (
            <>
              <IconSpinner className="size-4 animate-spin" />
              <span>Проведення чека...</span>
            </>
          ) : (
            <span>
              {order
                ? `Видати замовлення #${order.order_no} · ${uah(amountDue)}`
                : `Провести продаж · ${uah(finalTotal)}`}
            </span>
          )}
        </button>
      </form>
    </div>
  );
}
