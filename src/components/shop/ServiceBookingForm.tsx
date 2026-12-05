"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import { StorefrontTaskPage } from "./StorefrontTaskPage";
import { useShopDraft, clearShopDraft } from "./useShopDraft";
import { AnimatePresence, motion } from "framer-motion";
import { IconCheck, IconRepair, IconTruck } from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import {
  useCart,
  type RepairBookingPreset,
} from "@/components/shop/CartProvider";
import {
  FormErrorBanner,
  focusFirstShopFormError,
  HoneypotInput,
  MessengerSelector,
  OrderConfirmationView,
  normalizePhoneInput,
} from "@/components/shop/StorefrontFormShared";
import { submitStorefrontOrder } from "@/lib/actions/shop";
import { REPAIR_WORK_TYPES } from "@/lib/repair-price-engine";
import { cn } from "@/lib/utils/cn";
import { parseError } from "@/lib/utils/errors";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import {
  parseShopOrderInput,
  type ShopOrderFieldErrors,
} from "@/lib/validation/shop-order";
import type { CreatedPublicOrder, PreferredMessenger } from "@/types/orders";
import type { PublicShopService } from "@/types/shop";

const VISIT_TIME_OPTIONS = [
  { key: "today", label: "Сьогодні" },
  { key: "tomorrow", label: "Завтра" },
  { key: "this_week", label: "Протягом тижня" },
] as const;

function formatServiceBookingNotes(params: {
  deviceModel: string;
  selectedWorks: string[];
  estimatedPriceLabel?: string;
  handoverMethod: "pickup" | "nova_poshta";
  visitSlot: string;
  issueDetails: string;
}): string | null {
  const parts: string[] = [];
  const cleanModel = params.deviceModel.trim();
  const cleanIssue = params.issueDetails.trim();

  if (cleanModel) {
    parts.push(`Пристрій: ${cleanModel}`);
  }
  if (params.selectedWorks.length > 0) {
    parts.push(`Вид робіт: ${params.selectedWorks.join(", ")}`);
  }
  if (params.estimatedPriceLabel) {
    parts.push(`Орієнтовна вартість: ${params.estimatedPriceLabel}`);
  }
  if (params.handoverMethod === "pickup" && params.visitSlot) {
    parts.push(`Візит у майстерню: ${params.visitSlot}`);
  } else if (params.handoverMethod === "nova_poshta") {
    parts.push(`Передача: Відправка Новою Поштою на ремонт`);
  }
  if (cleanIssue) {
    parts.push(`Коментар: ${cleanIssue}`);
  }

  const combined = parts.join("\n").trim();
  return combined.length > 0 ? combined.slice(0, 500) : null;
}

interface ServiceBookingFieldErrors extends ShopOrderFieldErrors {
  device_model?: string;
}

interface ServiceBookingPageFormProps {
  service: PublicShopService | null;
  preset: RepairBookingPreset | null;
  availableServices: PublicShopService[];
  onClose: () => void;
}

function resolveAnchorService(
  explicitService: PublicShopService | null,
  preset: RepairBookingPreset | null,
  availableServices: PublicShopService[],
): PublicShopService | null {
  if (explicitService) return explicitService;
  if (availableServices.length === 0) return null;

  if (preset?.serviceCategoryKey) {
    const byCat = availableServices.find(
      (s) => s.category === preset.serviceCategoryKey,
    );
    if (byCat) return byCat;
  }

  const firstWork = preset?.workLabels?.[0]?.toLowerCase() ?? "";
  if (firstWork) {
    const byName = availableServices.find((s) =>
      s.name.toLowerCase().includes(firstWork.slice(0, 10)),
    );
    if (byName) return byName;
  }

  return (
    availableServices.find((s) => s.category === "diagnostics") ??
    availableServices[0]
  );
}

function ServiceBookingPageForm({
  service,
  preset,
  availableServices,
  onClose,
}: ServiceBookingPageFormProps) {
  const draftScope = `booking:${service?.id ?? "custom"}:${preset?.deviceModel ?? ""}:${(preset?.workLabels ?? []).join(",")}`;
  const formId = useId();

  const [deviceModel, setDeviceModel] = useShopDraft(draftScope, "deviceModel", 
    () => preset?.deviceModel ?? "",
  );
  const [selectedQuickWorks, setSelectedQuickWorks] = useShopDraft<string[]>(draftScope, "selectedQuickWorks", 
    () => preset?.workLabels ?? (service ? [service.name] : []),
  );
  const [handoverMethod, setHandoverMethod] = useShopDraft<"pickup" | "nova_poshta">(draftScope, "handoverMethod", 
    "pickup",
  );
  const [visitSlot, setVisitSlot] = useShopDraft<string>(draftScope, "visitSlot", "Сьогодні");
  const [npReturnAddress, setNpReturnAddress] = useShopDraft(draftScope, "npReturnAddress", "");
  const [issueDetails, setIssueDetails] = useShopDraft(draftScope, "issueDetails", 
    () => preset?.issueDetails ?? "",
  );
  const [customerName, setCustomerName] = useShopDraft(draftScope, "customerName", "");
  const [customerPhone, setCustomerPhone] = useShopDraft(draftScope, "customerPhone", "");
  const [preferredMessenger, setPreferredMessenger] = useShopDraft<
    PreferredMessenger | ""
  >(draftScope, "preferredMessenger", "telegram");
  const [messengerContact, setMessengerContact] = useShopDraft(draftScope, "messengerContact", "");
  const [website, setWebsite] = useState("");

  const [fieldErrors, setFieldErrors] = useState<ServiceBookingFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedDevice, setSubmittedDevice] = useState("");
  const [createdOrder, setCreatedOrder] = useState<CreatedPublicOrder | null>(
    null,
  );

  const anchorService = useMemo(
    () => resolveAnchorService(service, preset, availableServices),
    [availableServices, preset, service],
  );

  function toggleQuickWork(label: string) {
    setSelectedQuickWorks((prev) =>
      prev.includes(label)
        ? prev.filter((item) => item !== label)
        : [...prev, label],
    );
  }

  function clearFieldError(field: keyof ServiceBookingFieldErrors) {
    setSubmitError(null);
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setSubmitError(null);

    if (!anchorService) {
      setSubmitError(
        "Сервісний каталог тимчасово оновлюється. Зателефонуйте нам для швидкого запису.",
      );
      return;
    }

    const formattedNotes = formatServiceBookingNotes({
      deviceModel,
      selectedWorks: selectedQuickWorks,
      estimatedPriceLabel: preset?.estimatedPriceLabel,
      handoverMethod,
      visitSlot,
      issueDetails,
    });

    const payload = {
      customer_name: customerName,
      customer_phone: normalizePhoneInput(customerPhone),
      delivery_method: handoverMethod,
      delivery_address:
        handoverMethod === "nova_poshta" ? npReturnAddress.trim() : null,
      preferred_messenger: preferredMessenger || null,
      messenger_contact: messengerContact,
      promo_code: null,
      notes: formattedNotes,
      website,
      items: [
        {
          item_type: "service" as const,
          item_id: anchorService.id,
          quantity: 1,
        },
      ],
    };

    const parsed = parseShopOrderInput(payload);
    const nextErrors: ServiceBookingFieldErrors = parsed.success
      ? {}
      : { ...parsed.fieldErrors };

    if (deviceModel.trim().length < 2) {
      nextErrors.device_model = "Вкажіть модель пристрою (напр. Samsung A15, Redmi Note 13)";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      focusFirstShopFormError(formId);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const result = await submitStorefrontOrder(payload);
      if (!result.success || !result.data) {
        setSubmitError(
          result.error ?? "Не вдалося записатися на ремонт. Спробуйте ще раз.",
        );
        return;
      }

      setSubmittedDevice(deviceModel.trim() || displayTitle);
      clearShopDraft(draftScope);
      setCreatedOrder(result.data);
    } catch (error) {
      setSubmitError(parseError(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  const displayTitle = service
    ? service.name
    : preset?.workLabels && preset.workLabels.length > 0
      ? preset.workLabels.join(" + ")
      : "Запис на діагностику та ремонт";

  const displayPriceLabel =
    preset?.estimatedPriceLabel ??
    (service
      ? service.price > 0
        ? `~${uah(service.price)}`
        : "Безкоштовно (0 ₴)"
      : "Діагностика — 0 ₴");

  const warrantyLabel =
    service && service.warranty_days !== null && service.warranty_days > 0
      ? `Гарантія ${service.warranty_days} ${pluralUk(
          service.warranty_days,
          "день",
          "дні",
          "днів",
        )}`
      : "Гарантія до 3 міс";

  const durationLabel =
    preset?.estimatedDurationLabel ??
    (service && service.duration_minutes !== null && service.duration_minutes > 0
      ? `~${service.duration_minutes} хв`
      : "від 40 хв");

  const modalFooter = !createdOrder ? (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="text-xs text-[#475569]">
        Орієнтовна вартість:{" "}
        <span className="font-display text-base font-extrabold text-[#1338BE] tabular-nums">
          {displayPriceLabel}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="lg"
          onClick={onClose}
          disabled={isSubmitting}
          className="px-3.5 text-xs sm:px-5 sm:text-sm"
        >
          Скасувати
        </Button>
        <Button
          type="submit"
          form={formId}
          variant="primary"
          size="lg"
          isLoading={isSubmitting}
          className="flex-1 sm:flex-initial"
        >
          Підтвердити запис
        </Button>
      </div>
    </div>
  ) : undefined;

  return (
    <StorefrontTaskPage
      backHref="/shop/repair"
      backLabel="До послуг ремонту"
      title={createdOrder ? "Заявку на ремонт прийнято" : "Запис на ремонт"}
      subtitle={
        createdOrder
          ? "Відстежуйте статус ремонту за персональним кодом"
          : "Без передоплати — точну ціну назвемо після огляду"
      }
      headerBadge={
        createdOrder ? undefined : <Badge tone="accent">МобіМаркет Сервіс</Badge>
      }
      footer={modalFooter}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {createdOrder ? (
          <motion.div
            key="service-booking-success"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            <OrderConfirmationView
              order={createdOrder}
              title="Заявку на ремонт зареєстровано"
              description={`Майстер отримав вашу заявку (${submittedDevice}). Менеджер зв'яжеться з вами у вибраному месенджері для підтвердження часу прийому.`}
            />
          </motion.div>
        ) : (
          <motion.form
            key="service-booking-form"
            id={formId}
            noValidate
            onSubmit={handleSubmit}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="relative space-y-4"
          >
            <HoneypotInput value={website} onChange={setWebsite} />

            {/* Selected service / calculator summary */}
            <div className="rounded-2xl border border-[#DDE4F0] bg-[#EEF3FF]/65 p-4">
              <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1338BE] text-white">
                    <IconRepair size={17} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold leading-snug text-[#0B1220]">
                      {displayTitle}
                    </h2>
                    {preset?.deviceModel ? (
                      <p className="mt-0.5 text-xs font-semibold text-[#1338BE]">
                        Пристрій: {preset.deviceModel}
                      </p>
                    ) : service?.description ? (
                      <p className="mt-1 line-clamp-2 text-xs text-[#475569]">
                        {service.description}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-xs text-[#475569]">
                        Безкоштовний огляд та чесний підбір деталі під ваш бюджет
                      </p>
                    )}
                  </div>
                </div>
                <span className="shrink-0 rounded-xl bg-white px-2.5 py-1 font-display text-sm font-extrabold text-[#1338BE] ring-1 ring-[#1338BE]/20 tabular-nums">
                  {displayPriceLabel}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-2 border-t border-[#DDE4F0] pt-2.5">
                <Badge tone="neutral" className="tabular-nums">
                  Час: {durationLabel}
                </Badge>
                <Badge tone="success" className="tabular-nums">
                  {warrantyLabel}
                </Badge>
                <Badge tone="info">Діагностика 0 ₴</Badge>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-[#475569]">
                * 40–90 хв — якщо потрібна деталь уже є в майстерні. Якщо
                замовляємо її спеціально для вашого пристрою, ремонт займе від 1
                до 3 днів залежно від моделі.
              </p>
            </div>

            {/* Quick symptom selector when opened without a preselected service */}
            {!service && (!preset?.workLabels || preset.workLabels.length === 0) && (
              <div>
                <p className="mb-1.5 text-xs font-semibold text-[#475569]">
                  Що потрібно відремонтувати? (можна обрати кілька)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {REPAIR_WORK_TYPES.slice(0, 8).map((w) => {
                    const active = selectedQuickWorks.includes(w.shortLabel);
                    return (
                      <button
                        key={w.key}
                        type="button"
                        onClick={() => toggleQuickWork(w.shortLabel)}
                        className={cn(
                          "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                          active
                            ? "border-[#1338BE] bg-[#1338BE] text-white"
                            : "border-[#DDE4F0] bg-white text-[#0B1220] hover:bg-[#EEF3FF]",
                        )}
                      >
                        {w.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <Input
              label="Модель вашого пристрою"
              required
                name="device_model"
              value={deviceModel}
              onChange={(event) => {
                setDeviceModel(event.target.value);
                clearFieldError("device_model");
                clearFieldError("notes");
              }}
              placeholder="Наприклад: Samsung A15, Redmi Note 13, Pixel 8, Asus TUF"
              error={fieldErrors.device_model}
            />

            {/* Handover format: In-store visit vs Nova Poshta */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-[#475569]">
                Як вам зручніше передати пристрій у ремонт?
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setHandoverMethod("pickup");
                    clearFieldError("delivery_address");
                  }}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border p-3 text-left transition-colors cursor-pointer",
                    handoverMethod === "pickup"
                      ? "border-[#1338BE] bg-[#EEF3FF] text-[#0B1220] ring-1 ring-[#1338BE]"
                      : "border-[#DDE4F0] bg-white text-[#475569] hover:border-[#1338BE]/40",
                  )}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#1338BE] shadow-xs">
                    <IconRepair size={15} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0B1220]">
                      Принесу в майстерню
                    </p>
                    <p className="text-[11px] text-[#475569]">
                      Запис на зручний день без черги
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setHandoverMethod("nova_poshta")}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border p-3 text-left transition-colors cursor-pointer",
                    handoverMethod === "nova_poshta"
                      ? "border-[#1338BE] bg-[#EEF3FF] text-[#0B1220] ring-1 ring-[#1338BE]"
                      : "border-[#DDE4F0] bg-white text-[#475569] hover:border-[#1338BE]/40",
                  )}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#1338BE] shadow-xs">
                    <IconTruck size={15} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0B1220]">
                      Відправлю Новою Поштою
                    </p>
                    <p className="text-[11px] text-[#475569]">
                      Ремонт з будь-якого міста України
                    </p>
                  </div>
                </button>
              </div>

              {handoverMethod === "pickup" ? (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-xs font-medium text-[#475569] mr-1">
                    Коли плануєте візит:
                  </span>
                  {VISIT_TIME_OPTIONS.map((slot) => {
                    const active = visitSlot === slot.label;
                    return (
                      <button
                        key={slot.key}
                        type="button"
                        onClick={() => setVisitSlot(slot.label)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer",
                          active
                            ? "border-[#0B1D6B] bg-[#0B1D6B] text-[#93C901]"
                            : "border-[#DDE4F0] bg-white text-[#475569] hover:bg-[#F6F8FC]",
                        )}
                      >
                        {active && <IconCheck size={11} />}
                        <span>{slot.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <Input
                  label="Куди відправити пристрій назад (місто та № Нової Пошти)"
                  required
                name="delivery_address"
                  value={npReturnAddress}
                  onChange={(event) => {
                    setNpReturnAddress(event.target.value);
                    clearFieldError("delivery_address");
                  }}
                  placeholder="Наприклад: м. Львів, відділення №12"
                  error={fieldErrors.delivery_address}
                />
              )}
            </div>

            <Textarea
              label="Опис симптомів або побажання (необов'язково)"
              rows={2}
                name="notes"
              value={issueDetails}
              onChange={(event) => {
                setIssueDetails(event.target.value);
                clearFieldError("notes");
              }}
              placeholder="Опишіть що трапилось з пристроєм або зручну годину візиту…"
              error={fieldErrors.notes}
            />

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
                placeholder="Максим"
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

            <FormErrorBanner
              message={
                submitError ?? fieldErrors.website ?? fieldErrors.items ?? null
              }
            />
          </motion.form>
        )}
      </AnimatePresence>
    </StorefrontTaskPage>
  );
}

export function ServiceBookingForm({ services, serviceId }: { services: PublicShopService[]; serviceId?: string }) {
  const { bookingService, bookingPreset, closeServiceBooking, hydrated } = useCart();
  if (!hydrated) return <StorefrontTaskPage title="Запис на ремонт" backHref="/shop/repair" backLabel="До послуг ремонту"><p role="status">Завантажуємо форму…</p></StorefrontTaskPage>;
  const service = serviceId ? services.find((item) => item.id === serviceId) ?? null : bookingService;
  const preset = !serviceId || bookingService?.id === serviceId ? bookingPreset : null;
  return <ServiceBookingPageForm key={`${service?.id ?? "custom"}:${preset?.deviceModel ?? ""}:${(preset?.workLabels ?? []).join(",")}`} service={service} preset={preset} availableServices={services} onClose={closeServiceBooking} />;
}
