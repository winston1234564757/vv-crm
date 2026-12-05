"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { StorefrontTaskPage } from "./StorefrontTaskPage";
import { useShopDraft, clearShopDraft } from "./useShopDraft";
import { AnimatePresence, motion } from "framer-motion";
import { IconCheck, IconDevice } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import {
  FormErrorBanner,
  focusFirstShopFormError,
  HoneypotInput,
  MessengerSelector,
  normalizePhoneInput,
} from "@/components/shop/StorefrontFormShared";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { submitTradeInRequest } from "@/lib/actions/shop";
import { cn } from "@/lib/utils/cn";
import { parseError } from "@/lib/utils/errors";
import {
  parseTradeInInput,
  type TradeInFieldErrors,
} from "@/lib/validation/trade-in";
import type { PreferredMessenger } from "@/types/orders";

type TradeInConditionGrade = "like_new" | "good" | "fair" | "needs_repair";

const CONDITION_GRADE_OPTIONS: ReadonlyArray<{
  value: TradeInConditionGrade;
  label: string;
  hint: string;
}> = [
  { value: "like_new", label: "Як новий", hint: "Без помітних слідів" },
  { value: "good", label: "Хороший", hint: "Мінімальні сліди" },
  { value: "fair", label: "Є сліди", hint: "Потертості чи подряпини" },
  { value: "needs_repair", label: "Потребує ремонту", hint: "Сколи або несправності" },
] as const;

function formatTradeInConditionNote(
  conditionGrade: TradeInConditionGrade | "",
  conditionNote: string,
  desiredDeviceText: string,
): string | null {
  const parts: string[] = [];

  if (conditionGrade) {
    const gradeSpec = CONDITION_GRADE_OPTIONS.find(
      (option) => option.value === conditionGrade,
    );
    if (gradeSpec) {
      parts.push(`Стан: ${gradeSpec.label} (${gradeSpec.hint.toLowerCase()})`);
    }
  }

  const cleanDesired = desiredDeviceText.trim();
  if (cleanDesired) {
    parts.push(`Бажаний обмін: ${cleanDesired}`);
  }

  const cleanNote = conditionNote.trim();
  if (cleanNote) {
    parts.push(cleanNote);
  }

  const combined = parts.join("\n").trim();
  return combined.length > 0 ? combined : null;
}

interface SubmittedTradeIn {
  id: string;
  deviceModel: string;
  storage: string | null;
  desiredDeviceText: string | null;
}

function TradeInConfirmationView({
  submission,
}: {
  submission: SubmittedTradeIn;
}) {
  const shortRef = submission.id.slice(0, 8).toUpperCase();

  return (
    <div className="flex flex-col items-center py-2 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success-subtle text-success">
        <IconCheck size={24} />
      </div>

      <Badge tone="success" className="mt-3 tabular-nums">
        Заявка #{shortRef}
      </Badge>

      <h3 className="mt-3 font-display text-xl font-semibold tracking-tight text-ink">
        Заявку на Trade-In прийнято
      </h3>

      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">
        Менеджер оцінить ваш пристрій та надішле попередню пропозицію у
        вибраний месенджер протягом 15–30 хв у робочий час.
      </p>

      <div className="mt-5 w-full rounded-[var(--radius-lg)] border border-border bg-surface p-4 text-left">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted">Номер заявки</span>
          <span className="font-display text-sm font-bold text-ink tabular-nums">
            #{shortRef}
          </span>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-border-subtle pt-2.5">
          <span className="text-xs text-muted">Ваш пристрій</span>
          <span className="text-right text-xs font-semibold text-ink">
            {[submission.deviceModel, submission.storage]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>

        {submission.desiredDeviceText && (
          <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-border-subtle pt-2.5">
            <span className="text-xs text-muted">Бажаний обмін</span>
            <span className="text-right text-xs font-medium text-ink">
              {submission.desiredDeviceText}
            </span>
          </div>
        )}

        <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-border-subtle pt-2.5">
          <span className="text-xs text-muted">Код запиту</span>
          <span className="text-[11px] text-muted tabular-nums">
            {submission.id}
          </span>
        </div>
      </div>

      <div className="mt-6 flex w-full justify-center">
        <Link href="/shop" className="mm-btn-pill justify-center">До магазину</Link>
      </div>
    </div>
  );
}

function TradeInPageForm({
  desiredDeviceId,
  onClose,
}: {
  desiredDeviceId: string | null;
  onClose: () => void;
}) {
  const draftScope = `trade-in:${desiredDeviceId ?? "custom"}`;
  const formId = useId();
  const conditionGroupLabelId = useId();

  const [deviceModel, setDeviceModel] = useShopDraft(draftScope, "deviceModel", "");
  const [deviceStorage, setDeviceStorage] = useShopDraft(draftScope, "deviceStorage", "");
  const [conditionGrade, setConditionGrade] = useShopDraft<TradeInConditionGrade | "">(draftScope, "conditionGrade", "");
  const [conditionNote, setConditionNote] = useShopDraft(draftScope, "conditionNote", "");
  const [batteryHealth, setBatteryHealth] = useShopDraft(draftScope, "batteryHealth", "");
  const [desiredDeviceText, setDesiredDeviceText] = useShopDraft(draftScope, "desiredDeviceText", "");
  const [customerName, setCustomerName] = useShopDraft(draftScope, "customerName", "");
  const [customerPhone, setCustomerPhone] = useShopDraft(draftScope, "customerPhone", "");
  const [preferredMessenger, setPreferredMessenger] = useShopDraft<
    PreferredMessenger | ""
  >(draftScope, "preferredMessenger", "telegram");
  const [messengerContact, setMessengerContact] = useShopDraft(draftScope, "messengerContact", "");
  const [website, setWebsite] = useState("");

  const [fieldErrors, setFieldErrors] = useState<TradeInFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<SubmittedTradeIn | null>(null);

  function clearFieldError(field: keyof TradeInFieldErrors) {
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

    const payload = {
      customer_name: customerName,
      customer_phone: normalizePhoneInput(customerPhone),
      device_model: deviceModel,
      storage: deviceStorage,
      condition_note: formatTradeInConditionNote(
        conditionGrade,
        conditionNote,
        desiredDeviceText,
      ),
      battery_health: batteryHealth,
      desired_device_id: desiredDeviceId ?? null,
      preferred_messenger: preferredMessenger || null,
      messenger_contact: messengerContact,
      website,
    };

    const parsed = parseTradeInInput(payload);
    if (!parsed.success) {
      setFieldErrors(parsed.fieldErrors);
      focusFirstShopFormError(formId);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const result = await submitTradeInRequest(payload);
      if (!result.success || !result.data) {
        setSubmitError(
          result.error ?? "Не вдалося надіслати заявку на Trade-In. Спробуйте ще раз.",
        );
        return;
      }

      clearShopDraft(draftScope);
      setSubmitted({
        id: result.data.id,
        deviceModel: parsed.data.device_model,
        storage: parsed.data.storage,
        desiredDeviceText: desiredDeviceText.trim() || null,
      });
    } catch (error) {
      setSubmitError(parseError(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  const modalFooter = !submitted ? (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-muted">
        Попередня оцінка безкоштовна та ні до чого не зобов&apos;язує
      </p>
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
          Надіслати на оцінку
        </Button>
      </div>
    </div>
  ) : undefined;

  return (
    <StorefrontTaskPage
      backHref="/shop/trade-in"
      backLabel="Про Trade-In"
      title={submitted ? "Заявку надіслано" : "Оцінка Trade-In"}
      subtitle={
        submitted
          ? "Ми вже отримали деталі вашого пристрою"
          : "Обміняйте старий гаджет із доплатою на перевірену техніку"
      }
      headerBadge={
        submitted ? undefined : <Badge tone="accent">Trade-In</Badge>
      }
      footer={modalFooter}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {submitted ? (
          <motion.div
            key="trade-in-success"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            <TradeInConfirmationView submission={submitted} />
          </motion.div>
        ) : (
          <motion.form
            key="trade-in-form"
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

            {/* Expectation banner */}
            <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-info/25 bg-info-subtle px-3.5 py-2.5 text-xs font-medium leading-relaxed text-ink">
              <IconDevice
                size={16}
                className="mt-0.5 shrink-0 text-info"
              />
              <span>
                Менеджер оцінить пристрій та надішле попередню пропозицію в
                месенджер протягом 15–30 хв у робочий час
              </span>
            </div>

            {desiredDeviceId && (
              <div className="rounded-[var(--radius-md)] border border-accent/25 bg-accent-subtle px-3.5 py-2 text-xs font-medium text-accent-ink">
                Обраний пристрій із каталогу прив&apos;язано до заявки на обмін
              </div>
            )}

            {/* Device details */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Input
                label="Модель пристрою"
                required
                name="device_model"
                value={deviceModel}
                onChange={(event) => {
                  setDeviceModel(event.target.value);
                  clearFieldError("device_model");
                }}
                placeholder="Наприклад: Samsung Galaxy S23, Redmi Note 13"
                error={fieldErrors.device_model}
              />

              <Input
                label="Пам'ять (необов'язково)"
                name="storage"
                value={deviceStorage}
                onChange={(event) => {
                  setDeviceStorage(event.target.value);
                  clearFieldError("storage");
                }}
                placeholder="Наприклад: 128 ГБ або 256 ГБ"
                error={fieldErrors.storage}
              />
            </div>

            {/* Condition grade selector */}
            <div className="w-full">
              <p
                id={conditionGroupLabelId}
                className="mb-1.5 block text-xs font-medium text-muted"
              >
                Стан пристрою (необов&apos;язково)
              </p>
              <div
                role="radiogroup"
                aria-labelledby={conditionGroupLabelId}
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
              >
                {CONDITION_GRADE_OPTIONS.map((option) => {
                  const selected = conditionGrade === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setConditionGrade(selected ? "" : option.value);
                        clearFieldError("condition_note");
                      }}
                      className={cn(
                        "btn-press flex cursor-pointer flex-col items-start rounded-[var(--radius-md)] border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2",
                        selected
                          ? "border-accent bg-accent-subtle text-ink"
                          : "border-border bg-surface text-muted hover:border-border-strong hover:text-ink",
                      )}
                    >
                      <span className="text-xs font-semibold text-ink">
                        {option.label}
                      </span>
                      <span className="mt-0.5 text-[11px] leading-snug text-muted">
                        {option.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Input
                label="Стан АКБ, % (необов'язково)"
                type="number"
                min={1}
                max={100}
                step={1}
                inputMode="numeric"
                name="battery_health"
                value={batteryHealth}
                onChange={(event) => {
                  setBatteryHealth(event.target.value);
                  clearFieldError("battery_health");
                }}
                placeholder="Наприклад: 89"
                hint="Якщо знаєте — приблизно у %; для Android/ноутбуків можна пропустити"
                error={fieldErrors.battery_health}
              />

              <Input
                label="Бажаний пристрій на обмін (необов'язково)"
                name="desired_device_text"
                value={desiredDeviceText}
                onChange={(event) => {
                  setDesiredDeviceText(event.target.value);
                  clearFieldError("condition_note");
                }}
                placeholder="Наприклад: Samsung S24, ноутбук або просто викуп"
              />
            </div>

            <Textarea
              label="Стан / коментар (необов'язково)"
              rows={2}
                name="condition_note"
              value={conditionNote}
              onChange={(event) => {
                setConditionNote(event.target.value);
                clearFieldError("condition_note");
              }}
              placeholder="Опишіть стан дисплея, корпусу, чи є коробка або сліди ремонту"
              error={fieldErrors.condition_note}
            />

            {/* Customer contact */}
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

            <MessengerSelector
              value={preferredMessenger}
              onChange={(nextMessenger) => {
                setPreferredMessenger(nextMessenger);
                clearFieldError("preferred_messenger");
              }}
              error={fieldErrors.preferred_messenger}
              required={false}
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
                submitError ??
                fieldErrors.website ??
                fieldErrors.desired_device_id ??
                null
              }
            />
          </motion.form>
        )}
      </AnimatePresence>
    </StorefrontTaskPage>
  );
}

export function TradeInForm({ desiredDeviceId = null }: { desiredDeviceId?: string | null }) {
  const { closeTradeIn } = useCart();
  return <TradeInPageForm desiredDeviceId={desiredDeviceId} onClose={closeTradeIn} />;
}
