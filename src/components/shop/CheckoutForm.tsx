"use client";

import Link from "next/link";
import { useId, useMemo, useState, type FormEvent } from "react";
import { StorefrontTaskPage } from "./StorefrontTaskPage";
import { NovaPoshtaPicker } from "./NovaPoshtaPicker";
import { useShopDraft, clearShopDraft } from "./useShopDraft";
import { AnimatePresence, motion } from "framer-motion";
import { IconBox, IconChevronDown, IconPurchase, IconTruck } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import {
  FormErrorBanner,
  focusFirstShopFormError,
  HoneypotInput,
  MessengerSelector,
  OrderConfirmationView,
  PricingBreakdownRows,
  PromoCodeControl,
  normalizePhoneInput,
} from "@/components/shop/StorefrontFormShared";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { submitStorefrontOrder } from "@/lib/actions/shop";
import {
  formatNovaPoshtaAddress,
  type NovaPoshtaCity,
  type NovaPoshtaWarehouse,
} from "@/lib/services/nova-poshta";
import { cn } from "@/lib/utils/cn";
import { parseError } from "@/lib/utils/errors";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import {
  parseShopOrderInput,
  type ShopOrderFieldErrors,
} from "@/lib/validation/shop-order";
import type {
  CreatedPublicOrder,
  OrderDeliveryMethod,
  PreferredMessenger,
} from "@/types/orders";
import type { CartBundleLineDiscount } from "@/types/shop";

const DELIVERY_MODES: ReadonlyArray<{
  value: OrderDeliveryMethod;
  title: string;
  subtitle: string;
}> = [
  {
    value: "nova_poshta",
    title: "Нова Пошта (накладений платіж)",
    subtitle: "Оплата при отриманні у відділенні",
  },
  {
    value: "pickup",
    title: "Бронь / Самовивіз у магазині",
    subtitle: "Перевірка на місці без передоплати",
  },
] as const;

function CheckoutPageForm({ onClose }: { onClose: () => void }) {
  const draftScope = "checkout";
  const formId = useId();
  const {
    items,
    totalItems,
    appliedPromo,
    promoError,
    isApplyingPromo,
    applyPromoCode,
    clearPromoCode,
    pricingBreakdown,
    clearCart,
  } = useCart();

  const [deliveryMethod, setDeliveryMethod] =
    useShopDraft<OrderDeliveryMethod>(draftScope, "deliveryMethod", "nova_poshta");
  const [deliveryAddress, setDeliveryAddress] = useShopDraft(draftScope, "deliveryAddress", "");
  const [npCityRef, setNpCityRef] = useShopDraft(draftScope, "npCityRef", "");
  const [npCityLabel, setNpCityLabel] = useShopDraft(draftScope, "npCityLabel", "");
  const [npWarehouseRef, setNpWarehouseRef] = useShopDraft(draftScope, "npWarehouseRef", "");
  const [npWarehouseLabel, setNpWarehouseLabel] = useShopDraft(draftScope, "npWarehouseLabel", "");
  const [preferredMessenger, setPreferredMessenger] = useShopDraft<
    PreferredMessenger | ""
  >(draftScope, "preferredMessenger", "telegram");
  const [messengerContact, setMessengerContact] = useShopDraft(draftScope, "messengerContact", "");
  const [customerName, setCustomerName] = useShopDraft(draftScope, "customerName", "");
  const [customerPhone, setCustomerPhone] = useShopDraft(draftScope, "customerPhone", "");
  const [notes, setNotes] = useShopDraft(draftScope, "notes", "");
  const [website, setWebsite] = useState("");

  const [fieldErrors, setFieldErrors] = useState<ShopOrderFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSummaryExpanded, setIsSummaryExpanded] = useState(false);
  const [submittedDelivery, setSubmittedDelivery] = useState<OrderDeliveryMethod>("nova_poshta");
  const [createdOrder, setCreatedOrder] = useState<CreatedPublicOrder | null>(
    null,
  );

  const bundleDiscountByItemId = useMemo(() => {
    const map = new Map<string, CartBundleLineDiscount>();
    for (const lineDiscount of pricingBreakdown.bundleLineDiscounts) {
      map.set(lineDiscount.item_id, lineDiscount);
    }
    return map;
  }, [pricingBreakdown.bundleLineDiscounts]);

  function clearFieldError(field: keyof ShopOrderFieldErrors) {
    setSubmitError(null);
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function handleModeChange(nextMode: OrderDeliveryMethod) {
    setDeliveryMethod(nextMode);
    setSubmitError(null);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.delivery_address;
      delete next.preferred_messenger;
      delete next.messenger_contact;
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || items.length === 0) return;

    setSubmitError(null);

    const payload = {
      customer_name: customerName,
      customer_phone: normalizePhoneInput(customerPhone),
      delivery_method: deliveryMethod,
      delivery_address:
        deliveryMethod === "nova_poshta" ? deliveryAddress : null,
      preferred_messenger:
        deliveryMethod === "pickup" ? preferredMessenger || null : null,
      messenger_contact:
        deliveryMethod === "pickup" ? messengerContact : null,
      promo_code: appliedPromo?.code ?? "",
      notes,
      website,
      items: items.map((item) => ({
        item_type: item.item_type,
        item_id: item.item_id,
        quantity: item.quantity,
      })),
    };

    const parsed = parseShopOrderInput(payload);
    if (!parsed.success) {
      setFieldErrors(parsed.fieldErrors);
      focusFirstShopFormError(formId);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const result = await submitStorefrontOrder(payload);
      if (!result.success || !result.data) {
        setSubmitError(
          result.error ?? "Не вдалося оформити замовлення. Спробуйте ще раз.",
        );
        return;
      }

      setSubmittedDelivery(deliveryMethod);
      clearShopDraft(draftScope);
      setCreatedOrder(result.data);
      clearCart();
    } catch (error) {
      setSubmitError(parseError(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  const itemsCountLabel = `${totalItems} ${pluralUk(
    totalItems,
    "товар",
    "товари",
    "товарів",
  )}`;

  const modalTitle = createdOrder
    ? "Замовлення прийнято"
    : "Оформлення замовлення";

  const modalSubtitle = createdOrder
    ? "Збережіть посилання для відстеження статусу"
    : items.length > 0
      ? `${itemsCountLabel} на суму ${uah(pricingBreakdown.finalTotal)}`
      : undefined;

  const modalFooter =
    !createdOrder && items.length > 0 ? (
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>
            До сплати:{" "}
            <span className="font-display text-base font-bold text-ink tabular-nums">
              {uah(pricingBreakdown.finalTotal)}
            </span>
          </span>
          {pricingBreakdown.totalDiscount > 0 && (
            <Badge
              tone="success"
              className="px-2 py-0.5 text-[11px] font-semibold tabular-nums"
            >
              −{uah(pricingBreakdown.totalDiscount)}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="lg"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-3.5 text-xs sm:px-5 sm:text-sm"
          >
            Назад
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="lg"
            isLoading={isSubmitting}
            className="flex-1 sm:flex-initial"
          >
            Підтвердити замовлення
          </Button>
        </div>
      </div>
    ) : undefined;

  return (
    <StorefrontTaskPage
      backHref="/shop/cart"
      backLabel="До кошика"
      title={modalTitle}
      subtitle={modalSubtitle}
      headerBadge={
        createdOrder ? undefined : <Badge tone="success">Без передоплати</Badge>
      }
      footer={modalFooter}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {createdOrder ? (
          <motion.div
            key="checkout-success"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            <OrderConfirmationView
              order={createdOrder}
              title="Дякуємо! Замовлення створено"
              description={
                submittedDelivery === "nova_poshta"
                  ? "Менеджер перевірить комплектацію, надішле фото за потреби та сформує ТТН Нової Пошти без передоплати."
                  : "Ми забронювали позиції для вас. Менеджер зв'яжеться у вказаному месенджері, щоб підтвердити готовність до видачі."
              }
            />
          </motion.div>
        ) : items.length === 0 ? (
          <motion.div
            key="checkout-empty"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            <EmptyState
              icon={<IconPurchase size={22} />}
              title="Кошик порожній"
              description="Додайте пристрій або аксесуар з каталогу перед оформленням замовлення."
              action={
                <Link href="/shop/catalog" className="mm-btn-pill">Повернутися до каталогу</Link>
              }
            />
          </motion.div>
        ) : (
          <motion.form
            key="checkout-form"
            id={formId}
            noValidate
            onSubmit={handleSubmit}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="relative space-y-5"
          >
            <HoneypotInput value={website} onChange={setWebsite} />

            {/* Order items & pricing breakdown summary (Collapsible on mobile, expanded on >= sm) */}
            <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-3.5">
              <button
                type="button"
                onClick={() => setIsSummaryExpanded((prev) => !prev)}
                aria-expanded={isSummaryExpanded}
                className="flex min-h-[36px] w-full cursor-pointer items-center justify-between gap-3 text-left sm:pointer-events-none"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-muted">
                  <span className="font-semibold text-ink">Ваш кошик</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{itemsCountLabel}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-bold text-ink tabular-nums sm:hidden">
                    {uah(pricingBreakdown.finalTotal)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent-ink sm:hidden">
                    <span>{isSummaryExpanded ? "Згорнути" : "Деталі"}</span>
                    <IconChevronDown
                      size={14}
                      className={cn(
                        "transition-transform duration-200",
                        isSummaryExpanded && "rotate-180",
                      )}
                    />
                  </span>
                </div>
              </button>

              <div
                className={cn(
                  "mt-3 space-y-3 border-t border-border-subtle pt-3",
                  !isSummaryExpanded && "hidden sm:block",
                )}
              >
                <ul className="space-y-1.5">
                  {items.map((item) => {
                    const rawLineTotal = item.price * item.quantity;
                    const lineDiscount =
                      item.item_type === "accessory"
                        ? bundleDiscountByItemId.get(item.item_id)
                        : undefined;
                    const discountAmount =
                      lineDiscount && lineDiscount.totalDiscount > 0
                        ? Math.min(rawLineTotal, lineDiscount.totalDiscount)
                        : 0;
                    const netLineTotal = Math.max(0, rawLineTotal - discountAmount);

                    return (
                      <li
                        key={`${item.item_type}:${item.item_id}`}
                        className="flex items-baseline justify-between gap-3 text-xs"
                      >
                        <span className="line-clamp-1 text-ink">
                          {item.title}
                          {item.quantity > 1 ? ` × ${item.quantity}` : ""}
                        </span>
                        <span className="flex shrink-0 items-baseline gap-1.5 tabular-nums">
                          {discountAmount > 0 && (
                            <span className="text-[11px] text-faint line-through">
                              {uah(rawLineTotal)}
                            </span>
                          )}
                          <span
                            className={cn(
                              "font-medium",
                              discountAmount > 0 ? "text-success" : "text-ink",
                            )}
                          >
                            {uah(netLineTotal)}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ul>

                <div className="border-t border-border-subtle pt-2.5">
                  <PricingBreakdownRows
                    pricingBreakdown={pricingBreakdown}
                    appliedPromo={appliedPromo}
                    totalLabel="До сплати"
                    showTotalRow
                  />
                </div>
              </div>
            </div>

            {/* Delivery mode selector */}
            <fieldset className="space-y-3">
              <legend className="text-xs font-medium text-muted">
                Спосіб отримання та оплати
              </legend>

              <div
                role="radiogroup"
                aria-label="Спосіб отримання"
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
              >
                {DELIVERY_MODES.map((mode) => {
                  const active = deliveryMethod === mode.value;
                  return (
                    <button
                      key={mode.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => handleModeChange(mode.value)}
                      className={cn(
                        "btn-press flex cursor-pointer items-start gap-3 rounded-[var(--radius-lg)] border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2",
                        active
                          ? "border-accent bg-accent-subtle"
                          : "border-border bg-surface hover:border-border-strong",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)]",
                          active
                            ? "bg-accent text-on-accent"
                            : "bg-hover text-muted",
                        )}
                      >
                        {mode.value === "nova_poshta" ? (
                          <IconTruck size={16} />
                        ) : (
                          <IconBox size={16} />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-ink">
                          {mode.title}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-muted">
                          {mode.subtitle}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="popLayout" initial={false}>
                {deliveryMethod === "nova_poshta" ? (
                  <motion.div
                    key="mode-nova-poshta"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-3"
                  >
                    <div className="rounded-[var(--radius-md)] border border-info/25 bg-info-subtle px-3.5 py-2.5 text-xs font-medium leading-relaxed text-ink">
                      Оплата: накладений платіж (післяплата при отриманні на
                      пошті) без передоплати
                    </div>

                    <NovaPoshtaPicker
                      cityRef={npCityRef}
                      cityLabel={npCityLabel}
                      warehouseRef={npWarehouseRef}
                      warehouseLabel={npWarehouseLabel}
                      deliveryAddress={deliveryAddress}
                      onCitySelect={(city: NovaPoshtaCity | null) => {
                        setNpCityRef(city?.ref ?? "");
                        setNpCityLabel(city?.present ?? "");
                        setNpWarehouseRef("");
                        setNpWarehouseLabel("");
                        setDeliveryAddress("");
                        clearFieldError("delivery_address");
                      }}
                      onWarehouseSelect={(warehouse: NovaPoshtaWarehouse | null) => {
                        setNpWarehouseRef(warehouse?.ref ?? "");
                        setNpWarehouseLabel(warehouse?.description ?? "");
                        setDeliveryAddress(
                          warehouse
                            ? formatNovaPoshtaAddress(npCityLabel, warehouse.description)
                            : "",
                        );
                        clearFieldError("delivery_address");
                      }}
                      onManualAddressChange={(address: string) => {
                        setNpCityRef("");
                        setNpCityLabel("");
                        setNpWarehouseRef("");
                        setNpWarehouseLabel("");
                        setDeliveryAddress(address);
                        clearFieldError("delivery_address");
                      }}
                      error={fieldErrors.delivery_address}
                    />

                    <p className="text-[11px] leading-relaxed text-muted">
                      Оплата при отриманні (можлива комісія Нової Пошти за
                      переказ коштів за тарифами перевізника)
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="mode-pickup"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-3"
                  >
                    <div className="rounded-[var(--radius-md)] border border-success/25 bg-success-subtle px-3.5 py-2.5 text-xs font-medium leading-relaxed text-ink">
                      Бронь без передоплати — менеджер підтвердить наявність у
                      зручному для вас месенджері
                    </div>

                    <MessengerSelector
                      value={preferredMessenger}
                      onChange={(nextMessenger) => {
                        setPreferredMessenger(nextMessenger);
                        clearFieldError("preferred_messenger");
                      }}
                      error={fieldErrors.preferred_messenger}
                      required
                    />

                    <Input
                      label="Нік у Telegram (@username) або контакт (необов'язково)"
                name="messenger_contact"
                autoComplete="off" spellCheck={false}
                      value={messengerContact}
                      onChange={(event) => {
                        setMessengerContact(event.target.value);
                        clearFieldError("messenger_contact");
                      }}
                      placeholder="@username або інший контакт"
                      error={fieldErrors.messenger_contact}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </fieldset>

            {/* Common customer details */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Input
                label="Ваше ім'я"
                required
                name="customer_name"
                value={customerName}
                onChange={(event) => {
                  setCustomerName(event.target.value);
                  clearFieldError("customer_name");
                }}
                placeholder="Олена Коваленко"
                error={fieldErrors.customer_name}
                autoComplete="name"
              />

              <Input
                label="Номер телефону"
                type="tel"
                required
                name="customer_phone"
                value={customerPhone}
                onChange={(event) => {
                  setCustomerPhone(event.target.value);
                  clearFieldError("customer_phone");
                }}
                placeholder="+380 99 123 45 67"
                error={fieldErrors.customer_phone}
                autoComplete="tel"
                inputMode="tel"
              />
            </div>

            {/* Synced Promo Code Control */}
            <PromoCodeControl
              label="Промокод (необов'язково)"
              appliedPromo={appliedPromo}
              promoError={promoError ?? fieldErrors.promo_code ?? null}
              isApplyingPromo={isApplyingPromo}
              promoDiscount={pricingBreakdown.promoDiscount}
              promoEligible={pricingBreakdown.promoEligible}
              promoReason={pricingBreakdown.promoReason}
              onApply={async (rawCode) => {
                clearFieldError("promo_code");
                return applyPromoCode(rawCode);
              }}
              onClear={() => {
                clearFieldError("promo_code");
                clearPromoCode();
              }}
            />

            <Textarea
              label="Коментар (необов'язково)"
              rows={2}
                name="notes"
              value={notes}
              onChange={(event) => {
                setNotes(event.target.value);
                clearFieldError("notes");
              }}
              placeholder="Побажання щодо перевірки чи часу зв'язку"
              error={fieldErrors.notes}
            />

            <FormErrorBanner
              message={submitError ?? fieldErrors.website ?? fieldErrors.items ?? null}
            />
          </motion.form>
        )}
      </AnimatePresence>
    </StorefrontTaskPage>
  );
}

export function CheckoutForm() {
  const { closeCheckout } = useCart();
  return <CheckoutPageForm onClose={closeCheckout} />;
}
