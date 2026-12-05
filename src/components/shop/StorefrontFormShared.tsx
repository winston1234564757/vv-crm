"use client";

import { useId, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import Link from "next/link";
import { IconCheck } from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import type { CreatedPublicOrder, PreferredMessenger } from "@/types/orders";
import type { CartPricingBreakdown, ValidatedPromoOffer } from "@/types/shop";

const emptySubscribe = () => () => {};

/** Безпечна перевірка клієнтського рендеру для `createPortal` без ефектів. */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

/** Move keyboard and screen-reader users to the first invalid field after React paints errors. */
export function focusFirstShopFormError(formId: string) {
  requestAnimationFrame(() => {
    document.getElementById(formId)?.querySelector<HTMLElement>(
      'input[aria-invalid="true"], textarea[aria-invalid="true"], button[aria-invalid="true"], [aria-invalid="true"] button',
    )?.focus();
  });
}

/** Прибирає пробіли, дефіси та дужки з телефонного номера перед валідацією. */
export function normalizePhoneInput(raw: string): string {
  return raw.replace(/[\s\-()]/g, "").trim();
}

export interface MessengerOption {
  value: PreferredMessenger;
  label: string;
  hint: string;
}

export const MESSENGER_OPTIONS: readonly MessengerOption[] = [
  { value: "telegram", label: "Telegram", hint: "Швидкий чат" },
  { value: "viber", label: "Viber", hint: "Повідомлення" },
  { value: "whatsapp", label: "WhatsApp", hint: "Чат або фото" },
  { value: "call", label: "Дзвінок", hint: "Голосом" },
] as const;

interface MessengerSelectorProps {
  value: PreferredMessenger | "";
  onChange: (value: PreferredMessenger) => void;
  error?: string;
  required?: boolean;
  label?: string;
}

/** Вибір зручного каналу зв'язку з підтримкою `aria-invalid` та inline-помилки. */
export function MessengerSelector({
  value,
  onChange,
  error,
  required = true,
  label = "Зручний спосіб зв'язку",
}: MessengerSelectorProps) {
  const groupId = useId();
  const labelId = `${groupId}-label`;
  const errorId = `${groupId}-error`;

  return (
    <div className="w-full">
      <p id={labelId} className="mb-1.5 block text-xs font-medium text-muted">
        {label}
        {required && (
          <span aria-hidden="true" className="ml-0.5 text-danger">
            *
          </span>
        )}
      </p>

      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          "grid grid-cols-2 gap-2 rounded-[var(--radius-md)] sm:grid-cols-4",
          error && "ring-1 ring-danger/70 ring-offset-2 ring-offset-bg",
        )}
      >
        {MESSENGER_OPTIONS.map((option) => {
          const selected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.value)}
              className={cn(
                "btn-press flex min-h-[48px] cursor-pointer flex-col items-start justify-center rounded-[var(--radius-md)] border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2",
                selected
                  ? "border-accent bg-accent-subtle text-ink"
                  : "border-border bg-surface text-muted hover:border-border-strong hover:text-ink",
              )}
            >
              <span className="text-xs font-semibold text-ink">{option.label}</span>
              <span className="mt-0.5 text-[11px] text-muted">{option.hint}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <p id={errorId} className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

interface HoneypotInputProps {
  value: string;
  onChange: (value: string) => void;
}

/** Приховане honeypot-поле проти спам-ботів (порожнє для звичайних користувачів). */
export function HoneypotInput({ value, onChange }: HoneypotInputProps) {
  return (
    <input
      type="text"
      name="website"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      tabIndex={-1}
      aria-hidden="true"
      autoComplete="off"
      className="pointer-events-none absolute -left-[9999px] h-0 w-0 opacity-0"
    />
  );
}

export function FormErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="rounded-[var(--radius-md)] border border-danger/30 bg-danger-subtle px-3.5 py-2.5 text-xs font-medium text-danger"
    >
      {message}
    </div>
  );
}

interface OrderConfirmationViewProps {
  order: CreatedPublicOrder;
  title: string;
  description: string;
}

/** Картка успішно створеного замовлення з номером та переходом до трекінгу. */
export function OrderConfirmationView({
  order,
  title,
  description,
}: OrderConfirmationViewProps) {
  return (
    <div className="flex flex-col items-center py-2 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success-subtle text-success">
        <IconCheck size={24} />
      </div>

      <Badge tone="success" className="mt-3 tabular-nums">
        Замовлення #{order.order_no}
      </Badge>

      <h3 className="mt-3 font-display text-xl font-semibold tracking-tight text-ink">
        {title}
      </h3>

      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">
        {description}
      </p>

      <div className="mt-5 w-full rounded-[var(--radius-lg)] border border-border bg-surface p-4 text-left">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted">Номер замовлення</span>
          <span className="font-mono text-sm font-semibold text-ink tabular-nums">
            #{order.order_no}
          </span>
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-border-subtle pt-2.5">
          <span className="text-xs text-muted">Сума до сплати</span>
          <span className="font-display text-base font-bold text-ink tabular-nums">
            {uah(order.total)}
          </span>
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-border-subtle pt-2.5">
          <span className="text-xs text-muted">Код відстеження</span>
          <span className="font-mono text-xs font-medium text-accent-ink">
            {order.public_token}
          </span>
        </div>
      </div>

      <div className="mt-6 flex w-full flex-col gap-2.5 sm:flex-row">
        <Link
          href={`/track/${order.public_token}`}
          className="btn-press inline-flex h-11 flex-1 items-center justify-center rounded-[var(--radius-md)] bg-accent px-5 text-sm font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover active:bg-accent-active focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
        >
          Відстежити замовлення
        </Link>
        <Link href="/shop" className="mm-btn-pill justify-center">До магазину</Link>
      </div>
    </div>
  );
}

interface PromoCodeControlProps {
  appliedPromo: ValidatedPromoOffer | null;
  promoError: string | null;
  isApplyingPromo: boolean;
  promoDiscount: number;
  promoEligible: boolean;
  promoReason: string | null;
  onApply: (rawCode: string) => Promise<boolean>;
  onClear: () => void;
  label?: string;
}

function formatPromoOfferSummary(promo: ValidatedPromoOffer): string {
  const valueLabel =
    promo.discountType === "percent"
      ? `−${promo.discountValue}%`
      : `−${uah(promo.discountValue)}`;
  return promo.title ? `${promo.title} (${valueLabel})` : valueLabel;
}

/**
 * Спільний контрол введення та відображення застосованого промокоду,
 * безпечний як у кошику, так і всередині `<form>` чекауту.
 */
export function PromoCodeControl({
  appliedPromo,
  promoError,
  isApplyingPromo,
  promoDiscount,
  promoEligible,
  promoReason,
  onApply,
  onClear,
  label = "Промокод",
}: PromoCodeControlProps) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [draftCode, setDraftCode] = useState("");

  async function handleApply() {
    if (isApplyingPromo) return;
    const ok = await onApply(draftCode);
    if (ok) {
      setDraftCode("");
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      void handleApply();
    }
  }

  if (appliedPromo) {
    return (
      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-muted">{label}</span>
        <div
          className={cn(
            "flex items-start justify-between gap-3 rounded-[var(--radius-md)] border px-3 py-2.5",
            promoEligible
              ? "border-success/30 bg-success-subtle"
              : "border-warning/35 bg-warning-subtle",
          )}
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                tone={promoEligible ? "success" : "warning"}
                className="font-mono uppercase"
              >
                {appliedPromo.code}
              </Badge>
              <span className="text-xs font-medium text-ink">
                {formatPromoOfferSummary(appliedPromo)}
              </span>
            </div>

            {promoDiscount > 0 ? (
              <p className="mt-1 text-xs font-semibold text-success tabular-nums">
                Знижка: −{uah(promoDiscount)}
              </p>
            ) : promoReason ? (
              <p className="mt-1 text-xs text-muted">{promoReason}</p>
            ) : null}
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onClear();
              setDraftCode("");
            }}
            aria-label={`Видалити промокод ${appliedPromo.code}`}
            className="h-10 shrink-0 px-3 text-muted hover:text-danger"
          >
            Видалити
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <label
        htmlFor={inputId}
        className="mb-1.5 block text-xs font-medium text-muted"
      >
        {label}
      </label>

      <div className="flex items-stretch gap-2">
        <input
          id={inputId}
          type="text"
          value={draftCode}
          onChange={(event) => setDraftCode(event.target.value.toUpperCase())}
          onKeyDown={handleKeyDown}
          placeholder="Ввести промокод"
          autoCapitalize="characters"
          autoComplete="off"
          disabled={isApplyingPromo}
          aria-invalid={promoError ? true : undefined}
          aria-describedby={promoError ? errorId : undefined}
          className={cn(
            "min-w-0 flex-1 rounded-[var(--radius-md)] border bg-surface px-3.5 py-2 text-base uppercase text-ink placeholder:normal-case placeholder-faint outline-none transition-colors hover:border-border-strong focus:border-accent disabled:cursor-not-allowed disabled:opacity-60 md:text-sm",
            promoError ? "border-danger" : "border-border",
          )}
        />
        <Button
          type="button"
          variant="secondary"
          size="md"
          isLoading={isApplyingPromo}
          onClick={() => void handleApply()}
          className="shrink-0"
        >
          Застосувати
        </Button>
      </div>

      {promoError && (
        <p id={errorId} role="alert" className="mt-1.5 text-xs text-danger">
          {promoError}
        </p>
      )}
    </div>
  );
}

interface PricingBreakdownRowsProps {
  pricingBreakdown: CartPricingBreakdown;
  appliedPromo: ValidatedPromoOffer | null;
  totalLabel?: string;
  showTotalRow?: boolean;
}

/** Деталізація вартості замовлення: підсумок, знижка комплекту та промокод. */
export function PricingBreakdownRows({
  pricingBreakdown,
  appliedPromo,
  totalLabel = "Разом",
  showTotalRow = true,
}: PricingBreakdownRowsProps) {
  return (
    <dl className="space-y-1.5 text-xs">
      <div className="flex items-center justify-between gap-3">
        <dt className="text-muted">Товари</dt>
        <dd className="font-medium text-ink tabular-nums">
          {uah(pricingBreakdown.subtotal)}
        </dd>
      </div>

      {pricingBreakdown.bundleDiscount > 0 && (
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">Комплект на аксесуари</dt>
          <dd className="font-semibold text-success tabular-nums">
            −{uah(pricingBreakdown.bundleDiscount)}
          </dd>
        </div>
      )}

      {appliedPromo && (
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">Промокод ({appliedPromo.code})</dt>
          <dd
            className={cn(
              "font-semibold tabular-nums",
              pricingBreakdown.promoDiscount > 0 ? "text-success" : "text-muted",
            )}
          >
            {pricingBreakdown.promoDiscount > 0
              ? `−${uah(pricingBreakdown.promoDiscount)}`
              : "0 ₴"}
          </dd>
        </div>
      )}

      {showTotalRow && (
        <div className="flex items-baseline justify-between gap-3 border-t border-border-subtle pt-2 text-sm">
          <dt className="font-semibold text-ink">{totalLabel}</dt>
          <dd className="font-display text-base font-bold text-ink tabular-nums">
            {uah(pricingBreakdown.finalTotal)}
          </dd>
        </div>
      )}
    </dl>
  );
}
