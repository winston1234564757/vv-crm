"use client";

import { useRouter } from "next/navigation";
import { createReceipt, saveReceipt, type Receipt } from "@/lib/checkout-receipt";
import { CheckoutSuccess } from "./CheckoutSuccess";
import type { CheckoutSelection } from "@/lib/shop-quick-buy";
import { checkoutKey } from "@/lib/shop-confirmation";
import { MarketIcon } from "./MarketIcon";
import Link from "next/link";
import { useId, useMemo, useRef, useState, type FormEvent } from "react";
import { StorefrontTaskPage } from "./StorefrontTaskPage";
import { NovaPoshtaPicker } from "./NovaPoshtaPicker";
import { extendedTerms } from "@/lib/shop-reservation";
import { careAmount } from "@/lib/care-sale";
import { careForItems } from "@/lib/care-request";
import { useCareRequests } from "./useCareRequests";
import { CheckoutCare } from "./CareOptions";
import { useShopDraft, clearShopDraft } from "./useShopDraft";
import { AnimatePresence, motion } from "framer-motion";
import { IconCheck, IconChevronDown, IconSpinner } from "@/components/icons";
import {
  computeCartPricingBreakdown,
  computeFreeShippingProgress,
} from "@/lib/shop-pricing";
import type { CartItem } from "@/lib/shop-cart";
import type { ValidatedPromoOffer } from "@/types/shop";
import {
  completePurchase,
  useCart,
  usePromoControls,
} from "@/components/shop/CartProvider";
import {
  FormErrorBanner,
  focusFirstShopFormError,
  HoneypotInput,
  MessengerSelector,
  PricingBreakdownRows,
  PromoCodeControl,
  normalizePhoneInput,
} from "@/components/shop/StorefrontFormShared";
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
  OrderDeliveryMethod,
  CourierPayment,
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
    title: "Нова пошта",
    subtitle: "Післяплата при отриманні",
  },
  {
    value: "pickup",
    title: "Самовивіз у Березівці",
    subtitle: "Перевірка й оплата на місці",
  },
  {
    value: "berezivka",
    title: "Кур’єр по Березівці",
    subtitle: "Доставка до дверей",
  },
] as const;

// Keep this boundary mounted across stock revalidation, even if the last unit was reserved.
export function CheckoutForm({ selection }: { selection: CheckoutSelection }) {
  const router = useRouter();
  const [receipt,setReceipt] = useState<Receipt | null>(null);
  const [pending,setPending] = useState<CheckoutSelection | null>(null);
  const active = pending ?? selection;
  if (receipt) return <CheckoutSuccess receipt={receipt} />;
  if (active.mode === "unavailable") {
    return (
      <StorefrontTaskPage title="Перевірте товар" backHref="/shop/catalog" backLabel="До каталогу">
        <p role="status">Не вдалося підтвердити товар або вибрану кількість. Ваш кошик збережено.</p>
        <Link className="mm-btn-pill mt-4" href="/shop/cart">Перейти до кошика</Link>
      </StorefrontTaskPage>
    );
  }
  return <PurchaseForm extras={active.mode === "quick" ? active.extras : undefined} quickItem={active.mode === "quick" ? active.item : undefined}
    onPending={value => setPending(value ? selection : null)} onSuccess={value => {
      setReceipt(value);
      saveReceipt(value);
      router.replace("/shop/checkout/success?receipt=" + value.key);
    }} />;
}

function PurchaseForm({ quickItem, extras, onSuccess, onPending }: {
  quickItem?: CartItem;
  extras?: CartItem[];
  onSuccess: (receipt: Receipt) => void;
  onPending: (pending: boolean) => void;
}) {
  const draftScope = quickItem
    ? [
        "quick",
        quickItem.item_type,
        quickItem.item_id,
        quickItem.quantity,
        ...(extras ?? []).map(line => line.item_id + '-' + line.quantity),
      ].join("-")
    : "checkout";
  const formId = useId();
  const cart = useCart();
  const items = useMemo(
    () => (quickItem ? [quickItem, ...(extras ?? [])] : cart.items),
    [quickItem, extras, cart.items],
  );
  const { hydrated } = cart;
  const {rows, forget} = useCareRequests();
  const care = careForItems(rows, items);
  const totalItems = items.reduce((sum, line) => sum + line.quantity, 0);
  const [quickPromo, setQuickPromo] = useState<ValidatedPromoOffer | null>(
    null,
  );
  const quickControls = usePromoControls(items, setQuickPromo);
  const { promoError, isApplyingPromo, applyPromoCode, clearPromoCode } =
    quickItem ? quickControls : cart;
  const appliedPromo = quickItem ? quickPromo : cart.appliedPromo;
  const pricingBreakdown = quickItem
    ? computeCartPricingBreakdown({
        items,
        bundles: cart.bundles,
        promo: quickPromo,
      })
    : cart.pricingBreakdown;
  const shippingFree = computeFreeShippingProgress(
    pricingBreakdown.finalTotal,
    cart.freeShippingThreshold,
  ).unlocked;
  const backHref = quickItem
    ? "/shop/" + quickItem.item_type + "/" + quickItem.item_id
    : "/shop/cart";
  const backLabel = quickItem ? "До товару" : "До кошика";

  const [deliveryMethod, setDeliveryMethod] = useShopDraft<OrderDeliveryMethod>(
    draftScope,
    "deliveryMethod",
    "nova_poshta",
  );
  const attempt = useRef<{ digest: string; id: string } | undefined>(undefined);
  const submitting = useRef(false);
  const [wantExtended, setWantExtended] = useShopDraft(
    draftScope,
    "extended",
    false,
  );
  const canExtend =
    items.some((item) => item.item_type === "device") &&
    pricingBreakdown.finalTotal >= 1000;
  const local = deliveryMethod === "berezivka";
  const localFee = local && !shippingFree ? 100 : 0;
  const careTotal = careAmount(care);
  const finalAmount = pricingBreakdown.finalTotal + localFee + careTotal;
  const [localAddress, setLocalAddress] = useShopDraft(
    draftScope,
    "courierAddress",
    "",
  );
  const [courierPayment, setCourierPayment] = useShopDraft<CourierPayment>(
    draftScope,
    "courierPayment",
    "courier_cash",
  );

  const extended = deliveryMethod === "pickup" && canExtend && wantExtended;

  const [deliveryAddress, setDeliveryAddress] = useShopDraft(
    draftScope,
    "deliveryAddress",
    "",
  );
  const [npCityRef, setNpCityRef] = useShopDraft(draftScope, "npCityRef", "");
  const [npCityLabel, setNpCityLabel] = useShopDraft(
    draftScope,
    "npCityLabel",
    "",
  );
  const [npWarehouseRef, setNpWarehouseRef] = useShopDraft(
    draftScope,
    "npWarehouseRef",
    "",
  );
  const [npWarehouseLabel, setNpWarehouseLabel] = useShopDraft(
    draftScope,
    "npWarehouseLabel",
    "",
  );
  const [preferredMessenger, setPreferredMessenger] = useShopDraft<
    PreferredMessenger | ""
  >(draftScope, "preferredMessenger", "telegram");
  const [messengerContact, setMessengerContact] = useShopDraft(
    draftScope,
    "messengerContact",
    "",
  );
  const [customerName, setCustomerName] = useShopDraft(
    draftScope,
    "customerName",
    "",
  );
  const [customerPhone, setCustomerPhone] = useShopDraft(
    draftScope,
    "customerPhone",
    "",
  );
  const [notes, setNotes] = useShopDraft(draftScope, "notes", "");
  const [website, setWebsite] = useState("");

  const [fieldErrors, setFieldErrors] = useState<ShopOrderFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSummaryExpanded, setIsSummaryExpanded] = useState(true);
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
    setWantExtended(false);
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
    if (submitting.current || isApplyingPromo || items.length === 0) return;
    if (appliedPromo && !pricingBreakdown.promoEligible) {
      setSubmitError(
        pricingBreakdown.promoReason ??
          "Видаліть недоступний промокод і перевірте підсумок.",
      );
      return;
    }

    setSubmitError(null);

    const payload = {
      customer_name: customerName,
      customer_phone: normalizePhoneInput(customerPhone),
      delivery_method: deliveryMethod,
      delivery_address: local
        ? localAddress
        : deliveryMethod === "nova_poshta"
          ? deliveryAddress
          : null,
      ...(local ? { courier_payment: courierPayment } : {}),
      preferred_messenger:
        deliveryMethod === "pickup" ? preferredMessenger || null : null,
      messenger_contact: deliveryMethod === "pickup" ? messengerContact : null,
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
    submitting.current = true;
    onPending(true);
    setIsSubmitting(true);

    try {
      const quote = {
        ...(care.length ? {care} : {}),
        reservation:
          deliveryMethod !== "pickup"
            ? "delivery"
            : extended
              ? "extended"
              : "pickup",
        ...(deliveryMethod !== "pickup" ? { shippingFree } : {}),
        prices: items.map((item) => item.price),
        expected: {
          subtotal: pricingBreakdown.subtotal,
          bundle: pricingBreakdown.bundleDiscount,
          promo: pricingBreakdown.promoDiscount,
          total: pricingBreakdown.finalTotal,
        },
      };
      attempt.current = await checkoutKey(
        draftScope,
        { payload, quote },
        attempt.current,
      );
      const result = await submitStorefrontOrder(payload, {
        ...quote,
        requestId: attempt.current.id,
      });
      if (!result.success || !result.data) {
        setSubmitError(
          result.error ?? "Не вдалося оформити замовлення. Спробуйте ще раз.",
        );
        return;
      }

      const {order_no, public_token, total} = result.data;
      onSuccess(createReceipt({ order: {order_no, public_token, total},
        delivery: deliveryMethod, payment: courierPayment, free: shippingFree, extended, care: care.length > 0 }));
      forget(items);
      clearShopDraft(draftScope);
      completePurchase(items, quickItem ? null : appliedPromo);
    } catch (error) {
      setSubmitError(parseError(error));
    } finally {
      onPending(false);
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  const itemsCountLabel = `${totalItems} ${pluralUk(
    totalItems,
    "товар",
    "товари",
    "товарів",
  )}`;

  if (!hydrated)
    return (
      <StorefrontTaskPage
        title="Оформлення замовлення"
        backHref={backHref}
        backLabel={backLabel}
      >
        <p role="status">Завантажуємо замовлення…</p>
      </StorefrontTaskPage>
    );

  const pageSubtitle = items.length > 0
      ? `${itemsCountLabel} на суму ${uah(finalAmount)} · ${local && courierPayment === "manager_link" ? "оплата за посиланням" : extended ? "запит на бронь до 7 днів" : "без передоплати"}`
      : undefined;

  return (
    <StorefrontTaskPage
      backHref={backHref}
      backLabel={backLabel}
      title="Оформлення замовлення"
      subtitle={pageSubtitle}
      containerSize={items.length > 0 ? "xl" : "wide"}
    >
      {items.length > 0 && (
        <ul aria-label="Товари до оформлення" className="mb-4 divide-y divide-[#DDE4F0] rounded-2xl bg-white px-4 text-sm ring-1 ring-[#DDE4F0] lg:hidden">
          {items.map(line => (
            <li key={line.item_type + line.item_id} className="flex items-baseline justify-between gap-3 py-3">
              <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{line.title}
                {line.subtitle && <span className="block text-xs font-normal text-[#475569]">{line.subtitle}</span>}
              </span>
              <span className="shrink-0 tabular-nums">{line.quantity} × {uah(line.price)}</span>
            </li>
          ))}
        </ul>
      )}
      <AnimatePresence mode="popLayout" initial={false}>
        {items.length === 0 ? (
          <motion.div
            key="checkout-empty"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            <div className="mm-bezel">
              <div className="mm-bezel-core flex flex-col items-center justify-center p-8 text-center sm:p-14">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEF3FF] text-[#1338BE] ring-1 ring-[#1338BE]/15">
                  <MarketIcon name="bag" size={26} />
                </span>
                <h2 className="mt-4 font-display text-xl font-bold text-[#0B1220]">
                  Кошик порожній
                </h2>
                <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#475569]">
                  Додайте пристрій або аксесуар з каталогу перед оформленням
                  замовлення.
                </p>
                <Link href="/shop/catalog" className="mm-btn-pill mt-6 text-sm">
                  <span>Повернутися до каталогу</span>
                  <span className="mm-btn-pill-arrow" aria-hidden="true">
                    ↗
                  </span>
                </Link>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="checkout-layout"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="grid grid-cols-1 gap-7 lg:grid-cols-12 lg:items-start lg:gap-8"
          >
            {/* LEFT COLUMN: Form Inputs */}
            <form
              id={formId}
              noValidate
              onSubmit={handleSubmit}
              className="space-y-6 lg:col-span-7 xl:col-span-8"
            >
              <HoneypotInput value={website} onChange={setWebsite} />

              {/* Step 1: Customer Details */}
              <section className="mm-bezel">
                <div className="mm-bezel-core space-y-4 p-4 sm:p-6">
                  <div className="flex items-center gap-3 border-b border-[#E6ECF5] pb-3.5">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1338BE] text-xs font-extrabold text-white">
                      1
                    </span>
                    <h2 className="font-display text-base font-bold text-[#0B1220] sm:text-lg">
                      Ваші контакти
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                </div>
              </section>

              {/* Step 2: Delivery Mode & Address / Messenger */}
              <section className="mm-bezel">
                <div className="mm-bezel-core space-y-4 p-4 sm:p-6">
                  <div className="flex items-center gap-3 border-b border-[#E6ECF5] pb-3.5">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1338BE] text-xs font-extrabold text-white">
                      2
                    </span>
                    <h2 className="font-display text-base font-bold text-[#0B1220] sm:text-lg">
                      Доставка й оплата
                    </h2>
                  </div>

                  <div
                    role="radiogroup"
                    aria-label="Спосіб отримання"
                    className="grid grid-cols-1 gap-3 sm:grid-cols-3"
                  >
                    {DELIVERY_MODES.map((mode, index) => {
                      const active = deliveryMethod === mode.value;
                      return (
                        <button
                          key={mode.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          tabIndex={active ? 0 : -1}
                          onKeyDown={(event) => {
                            if (
                              ![
                                "ArrowUp",
                                "ArrowDown",
                                "ArrowLeft",
                                "ArrowRight",
                              ].includes(event.key)
                            )
                              return;
                            event.preventDefault();
                            const delta = ["ArrowUp", "ArrowLeft"].includes(
                              event.key,
                            )
                              ? -1
                              : 1;
                            const next =
                              event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                                'button[role="radio"]',
                              )[
                                (index + delta + DELIVERY_MODES.length) %
                                  DELIVERY_MODES.length
                              ];
                            next?.click();
                            next?.focus();
                          }}
                          onClick={() => handleModeChange(mode.value)}
                          className={cn(
                            "btn-press flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-left sm:flex-col sm:p-3 transition-colors focus-visible:outline-2 focus-visible:outline-[#1338BE] focus-visible:outline-offset-2",
                            active
                              ? "border-[#1338BE] bg-[#EEF3FF] ring-1 ring-[#1338BE]/25"
                              : "border-[#DDE4F0] bg-[#F6F8FC]/65 hover:border-[#1338BE]/40 hover:bg-white",
                          )}
                        >
                          <span
                            className={cn(
                              "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                              active
                                ? "bg-[#1338BE] text-white"
                                : "bg-white text-[#475569] ring-1 ring-[#DDE4F0]",
                            )}
                          >
                            {mode.value !== "pickup" ? (
                              <MarketIcon
                                name={
                                  mode.value === "berezivka"
                                    ? "courier"
                                    : "delivery"
                                }
                                size={19}
                              />
                            ) : (
                              <MarketIcon name="pickup" size={19} />
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[13.5px] font-bold text-[#0B1220]">
                              {mode.title}
                            </span>
                            <span className="mt-0.5 block text-xs leading-snug text-[#475569]">
                              {mode.value === "berezivka"
                                ? shippingFree
                                  ? "Безкоштовно за акцією"
                                  : "До дверей · 100 ₴"
                                : mode.subtitle}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {items.length > 0 && (
        <ul aria-label="Товари до оформлення" className="mb-4 divide-y divide-[#DDE4F0] rounded-2xl bg-white px-4 text-sm ring-1 ring-[#DDE4F0] lg:hidden">
          {items.map(line => (
            <li key={line.item_type + line.item_id} className="flex items-baseline justify-between gap-3 py-3">
              <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{line.title}
                {line.subtitle && <span className="block text-xs font-normal text-[#475569]">{line.subtitle}</span>}
              </span>
              <span className="shrink-0 tabular-nums">{line.quantity} × {uah(line.price)}</span>
            </li>
          ))}
        </ul>
      )}
      <AnimatePresence mode="popLayout" initial={false}>
                    {local ? (
                      <motion.div
                        key="mode-courier"
                        className="space-y-4"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                      >
                        <Input
                          required
                          label="Адреса в Березівці"
                          placeholder="Вулиця, будинок, квартира"
                          name="delivery_address"
                          maxLength={300}
                          autoComplete="street-address"
                          value={localAddress}
                          onChange={(event) => {
                            setLocalAddress(event.target.value);
                            clearFieldError("delivery_address");
                          }}
                          error={fieldErrors.delivery_address}
                        />
                        <fieldset className="space-y-2">
                          <legend className="text-sm font-semibold">
                            Як оплатите замовлення?
                          </legend>
                          {(["courier_cash", "manager_link"] as const).map(
                            (value) => (
                              <label
                                key={value}
                                className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-[#DDE4F0] px-3 py-2.5 text-sm"
                              >
                                <input
                                  name="courier_payment"
                                  type="radio"
                                  value={value}
                                  className="size-5 shrink-0 accent-[#1338BE]"
                                  checked={courierPayment === value}
                                  onChange={() => setCourierPayment(value)}
                                />
                                {value === "courier_cash"
                                  ? "Готівкою кур’єру"
                                  : "За посиланням від менеджера"}
                              </label>
                            ),
                          )}
                          <p className="text-xs leading-relaxed text-[#475569]">
                            {courierPayment === "manager_link"
                              ? "Після підтвердження замовлення менеджер надішле посилання. Зараз кошти не списуємо."
                              : "Час доставки узгодимо телефоном."}
                          </p>
                        </fieldset>
                      </motion.div>
                    ) : deliveryMethod === "nova_poshta" ? (
                      <motion.div
                        key="mode-nova-poshta"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="space-y-3"
                      >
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
                          onWarehouseSelect={(
                            warehouse: NovaPoshtaWarehouse | null,
                          ) => {
                            setNpWarehouseRef(warehouse?.ref ?? "");
                            setNpWarehouseLabel(warehouse?.description ?? "");
                            setDeliveryAddress(
                              warehouse
                                ? formatNovaPoshtaAddress(
                                    npCityLabel,
                                    warehouse.description,
                                  )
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

                        <p className="text-xs leading-relaxed text-[#64748B]">
                          Оплата при отриманні. За переказ коштів можлива окрема
                          комісія.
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
                        <fieldset className="space-y-2">
                          <legend className="mb-2 text-sm font-semibold">
                            Бронювання
                          </legend>
                          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#DFE5F1] p-3 has-checked:border-[#1338BE] has-checked:bg-[#F4F7FF]">
                            <input
                              type="radio"
                              name="reservation"
                              className="mt-1 accent-[#1338BE]"
                              checked={!extended}
                              onChange={() => setWantExtended(false)}
                            />
                            <span className="text-sm font-semibold">
                              24 години без передоплати
                              <span className="mt-1 block text-xs font-normal leading-relaxed text-[#475569]">
                                Відлік почнеться, коли менеджер підтвердить
                                наявність.
                              </span>
                            </span>
                          </label>
                          {canExtend && (
                            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#DFE5F1] p-3 has-checked:border-[#1338BE] has-checked:bg-[#F4F7FF]">
                              <input
                                type="radio"
                                name="reservation"
                                className="mt-1 accent-[#1338BE]"
                                checked={extended}
                                onChange={() => setWantExtended(true)}
                              />
                              <span className="text-sm font-semibold">
                                До 7 днів із внеском 1 000 грн
                                <span className="mt-1 block text-xs font-normal leading-relaxed text-[#475569]">
                                  Бронь почнеться після підтвердження оплати. Внесок повністю зарахуємо в ціну покупки.
                                </span>
                              </span>
                            </label>
                          )}
                          {extended && <p className="mt-2 text-sm leading-relaxed text-[#475569]">{extendedTerms}</p>}
                        </fieldset>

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
                          autoComplete="off"
                          spellCheck={false}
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
                </div>
              </section>

              {items.filter(item => item.item_type === "device").map(item =>
                <CheckoutCare key={item.item_id} id={item.item_id} title={item.title} disabled={isSubmitting} />
              )}
              <FormErrorBanner
                message={fieldErrors.website ?? fieldErrors.items ?? null}
              />
            </form>

            {/* RIGHT COLUMN: Sticky Order Summary & Confirm */}
            <aside
              aria-label="Склад замовлення та підтвердження"
              className="lg:sticky lg:top-6 lg:col-span-5 xl:col-span-4"
            >
              <div className="mm-bezel">
                <div className="mm-bezel-core space-y-4 p-4 sm:p-6">
                  <div className="flex items-center justify-between gap-2 border-b border-[#E6ECF5] pb-3.5">
                    <h2 className="font-display text-lg font-bold text-[#0B1220]">
                      Ваше замовлення
                    </h2>
                    <button
                      type="button"
                      onClick={() => setIsSummaryExpanded((prev) => !prev)}
                      aria-expanded={isSummaryExpanded}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1338BE] lg:hidden"
                    >
                      <span>
                        {isSummaryExpanded ? "Сховати" : itemsCountLabel}
                      </span>
                      <IconChevronDown
                        size={14}
                        className={cn(
                          "transition-transform duration-200",
                          isSummaryExpanded && "rotate-180",
                        )}
                      />
                    </button>
                    <span className="hidden rounded-full bg-[#EDF1FA] px-2.5 py-0.5 text-xs font-bold text-[#0B1220] tabular-nums lg:inline-flex">
                      {itemsCountLabel}
                    </span>
                  </div>

                  <div
                    className={cn(
                      "space-y-3",
                      !isSummaryExpanded && "hidden lg:block",
                    )}
                  >
                    <ul className="max-h-60 space-y-2.5 overflow-y-auto pr-1">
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
                        const netLineTotal = Math.max(
                          0,
                          rawLineTotal - discountAmount,
                        );

                        return (
                          <li
                            key={`${item.item_type}:${item.item_id}`}
                            className="flex items-baseline justify-between gap-3 text-xs sm:text-[13px]"
                          >
                            <span className="min-w-0 [overflow-wrap:anywhere] font-medium text-[#0B1220]">
                              {item.title}{item.subtitle && <span className="block text-[#475569]">{item.subtitle}</span>}
                              {item.quantity > 1 ? ` × ${item.quantity}` : ""}
                            </span>
                            <span className="flex shrink-0 items-baseline gap-1.5 tabular-nums">
                              {discountAmount > 0 && (
                                <span className="text-[11px] text-[#64748B] line-through">
                                  {uah(rawLineTotal)}
                                </span>
                              )}
                              <span
                                className={cn(
                                  "font-bold",
                                  discountAmount > 0
                                    ? "text-[#16A34A]"
                                    : "text-[#0B1220]",
                                )}
                              >
                                {uah(netLineTotal)}
                              </span>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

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

                  <div className="rounded-xl border border-[#E6ECF5] bg-[#F6F8FC] p-3.5">
                    <PricingBreakdownRows
                      pricingBreakdown={pricingBreakdown}
                      appliedPromo={appliedPromo}
                      showTotalRow={false}
                    />
                    {careTotal > 0 && (
                      <p className="mt-2 flex justify-between gap-2 text-sm text-[#1338be]">
                        <span>Care 365+</span><strong>{uah(careTotal)}</strong>
                      </p>
                    )}
                    {local && (
                      <p
                        className="mt-2 flex justify-between gap-2 border-t border-[#DDE4F0] pt-2 text-sm"
                        aria-live="polite"
                      >
                        <span>Доставка по Березівці</span>
                        <strong>{uah(localFee)}</strong>
                      </p>
                    )}
                  </div>

                  <div className="border-t border-[#E6ECF5] pt-4">
                    <div aria-live="polite" className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-bold text-[#0B1220]">
                        До сплати
                      </span>
                      <span className="font-display text-3xl font-extrabold tracking-tight text-[#1338BE] tabular-nums">
                        {uah(finalAmount)}
                      </span>
                    </div>

                    {pricingBreakdown.totalDiscount > 0 && (
                      <div className="mt-2 flex justify-end">
                        <span className="inline-flex items-center rounded-full bg-[#F1F8DC] px-2.5 py-0.5 text-xs font-bold text-[#0B1220] ring-1 ring-[#93C901]/40 tabular-nums">
                          Економія {uah(pricingBreakdown.totalDiscount)}
                        </span>
                      </div>
                    )}
                  </div>

                  {deliveryMethod === "nova_poshta" && (
                    <div
                      className="space-y-1 rounded-xl bg-[#EDF1FA] p-3 text-sm text-[#0B1220]"
                      aria-live="polite"
                    >
                      <p className="flex flex-wrap justify-between gap-1 font-semibold">
                        <span>Доставка Новою поштою</span>
                        <span>
                          {shippingFree ? "0 ₴" : "За тарифом перевізника"}
                        </span>
                      </p>
                      <p className="text-xs leading-relaxed">
                        {shippingFree
                          ? "Доставку оплачує МобіМаркет."
                          : "Доставка оплачується окремо."}{" "}
                        Комісія за післяплату у вартість товарів не входить.
                      </p>
                    </div>
                  )}
                  {extended && (
                    <p className="rounded-xl bg-[#F1F8DC] p-3 text-sm leading-relaxed text-[#0B1220]">
                      Зараз нічого не списуємо. Після внеску 1 000 грн
                      залишиться сплатити{" "}
                      {uah(finalAmount - 1000)}.
                    </p>
                  )}

                  {submitError && (
                    <p role="alert" className="text-sm text-red-700">
                      {submitError}{" "}
                      <Link className="underline" href={backHref}>
                        {backLabel}
                      </Link>
                    </p>
                  )}
                  <button
                    type="submit"
                    form={formId}
                    disabled={isSubmitting || isApplyingPromo}
                    className="mm-btn-pill w-full justify-between px-5 text-sm sm:text-[15px] cursor-pointer disabled:cursor-wait disabled:opacity-75"
                  >
                    <span>
                      {isSubmitting ? "Оформлюємо…" : "Підтвердити замовлення"}
                    </span>
                    <span className="mm-btn-pill-arrow" aria-hidden="true">
                      {isSubmitting ? (
                        <IconSpinner size={14} className="animate-spin" />
                      ) : (
                        "↗"
                      )}
                    </span>
                  </button>

                  <ul className="space-y-2 border-t border-[#E6ECF5] pt-4 text-xs text-[#475569]">
                    <li className="flex items-center gap-2">
                      <span className="shrink-0 text-[#16A34A]">
                        <IconCheck size={14} />
                      </span>
                      <span>
                        {local
                          ? courierPayment === "manager_link"
                            ? "Оплата за посиланням"
                            : "Готівка при отриманні"
                          : extended
                            ? "Внесок зарахуємо в ціну"
                            : "Без передоплати"}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="shrink-0 text-[#1338BE]">
                        <MarketIcon
                          name={local ? "courier" : "delivery"}
                          size={16}
                        />
                      </span>
                      <span>
                        {local
                          ? "Кур’єр по Березівці"
                          : deliveryMethod === "pickup"
                            ? "Самовивіз у Березівці"
                            : "Номер накладної після відправлення"}
                      </span>
                    </li>
                  </ul>
                </div>
              </div>
            </aside>
          </motion.div>
        )}
      </AnimatePresence>
    </StorefrontTaskPage>
  );
}
