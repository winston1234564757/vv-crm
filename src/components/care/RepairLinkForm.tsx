"use client";

import { useId, useState, useTransition } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, KeyRound, QrCode, Smartphone, Wrench } from "lucide-react";

interface RepairLinkFormProps {
  onBindStockImei?: (imei: string) => Promise<string | null>;
  onActivateCode?: (code: string) => Promise<string | null>;
}

function isPrivateRepairInput(value: string): boolean {
  const cleaned = value.trim();
  return /^r[A-Za-z0-9_-]{9,}$/.test(cleaned) || cleaned.includes("/");
}

export function RepairLinkForm({ onBindStockImei, onActivateCode }: RepairLinkFormProps) {
  const repairId = useId();
  const phoneId = useId();
  const codeId = useId();
  const imeiId = useId();
  const errorId = useId();
  const router = useRouter();

  const [mode, setMode] = useState<"repair" | "code" | "imei">("repair");
  const [repairNumber, setRepairNumber] = useState("");
  const [phoneLast4, setPhoneLast4] = useState("");
  const [activationCode, setActivationCode] = useState("");
  const [imei, setImei] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isNavigating, startTransition] = useTransition();

  const isBusy = isSubmitting || isNavigating;
  const repairHasPrivateLink = isPrivateRepairInput(repairNumber);

  async function submitRepair(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedRepair = repairNumber.trim();
    const cleanedLast4 = phoneLast4.replace(/\D/g, "");
    if (!cleanedRepair) {
      setErrorMessage("Введіть номер ремонту з квитанції (наприклад, 0146).");
      return;
    }
    if (!isPrivateRepairInput(cleanedRepair) && cleanedLast4.length !== 4) {
      setErrorMessage("Введіть останні 4 цифри номера телефону клієнта.");
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/client/repair-lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repair_number: cleanedRepair,
          phone_last4: cleanedLast4 || undefined,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { path?: string; error?: string };
      if (!response.ok || !data.path) {
        setErrorMessage(data.error ?? "Ремонт не знайдено. Перевірте номер та 4 цифри телефону.");
        return;
      }
      startTransition(() => router.push(data.path!));
    } catch {
      setErrorMessage("Немає з'єднання із сервером. Спробуйте ще раз.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = activationCode.trim();
    if (cleaned.length < 8) {
      setErrorMessage("Вставте посилання або код із QR гарантійного талона.");
      return;
    }
    if (!onActivateCode) return;

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const err = await onActivateCode(cleaned);
      if (err) setErrorMessage(err);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function submitImei(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const digits = imei.replace(/\D/g, "");
    if (digits.length !== 15) {
      setErrorMessage("Введіть 15 цифр IMEI з коробки або налаштувань.");
      return;
    }
    if (!onBindStockImei) return;

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const err = await onBindStockImei(digits);
      if (err) setErrorMessage(err);
    } finally {
      setIsSubmitting(false);
    }
  }

  const showTabs = Boolean(onBindStockImei || onActivateCode);

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-2xl border border-[#1338BE]/20 bg-[#EEF3FF] p-3.5 text-xs text-[#0B1220]">
        <QrCode className="mt-0.5 size-4 shrink-0 text-[#1338BE]" aria-hidden="true" />
        <p className="leading-relaxed">
          <span className="font-semibold">Маєте QR на чеку або квитанції?</span>{" "}
          Просто наведіть стандартну камеру смартфона — гарантійний паспорт або звіт відкриється автоматично.
        </p>
      </div>

      {showTabs && (
        <div
          role="tablist"
          aria-label="Спосіб входу в Care"
          className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#DDE4F0] bg-[#F6F8FC] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "repair"}
            onClick={() => {
              setMode("repair");
              setErrorMessage(null);
            }}
            className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold transition ${
              mode === "repair"
                ? "bg-[#1338BE] text-white shadow-xs"
                : "text-[#475569] hover:text-[#0B1220]"
            }`}
          >
            <Wrench className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Ремонт</span>
          </button>
          {onActivateCode && (
            <button
              type="button"
              role="tab"
              aria-selected={mode === "code"}
              onClick={() => {
                setMode("code");
                setErrorMessage(null);
              }}
              className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold transition ${
                mode === "code"
                  ? "bg-[#1338BE] text-white shadow-xs"
                  : "text-[#475569] hover:text-[#0B1220]"
              }`}
            >
              <KeyRound className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Код чека</span>
            </button>
          )}
          {onBindStockImei && (
            <button
              type="button"
              role="tab"
              aria-selected={mode === "imei"}
              onClick={() => {
                setMode("imei");
                setErrorMessage(null);
              }}
              className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold transition ${
                mode === "imei"
                  ? "bg-[#1338BE] text-white shadow-xs"
                  : "text-[#475569] hover:text-[#0B1220]"
              }`}
            >
              <Smartphone className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">IMEI</span>
            </button>
          )}
        </div>
      )}

      {mode === "repair" ? (
        <form onSubmit={submitRepair} className="space-y-3">
          <div>
            <label htmlFor={repairId} className="mb-1.5 block text-sm font-semibold text-[#0B1220]">
              Номер ремонту або посилання з квитанції
            </label>
            <input
              id={repairId}
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={256}
              value={repairNumber}
              onChange={(event) => {
                setRepairNumber(event.target.value);
                setErrorMessage(null);
              }}
              placeholder="Наприклад, 0146"
              aria-invalid={Boolean(errorMessage) || undefined}
              aria-describedby={errorMessage ? errorId : undefined}
              className="min-h-12 w-full rounded-2xl border border-[#DDE4F0] bg-[#F6F8FC] px-4 text-base text-[#0B1220] outline-none focus:border-[#1338BE] aria-invalid:border-[#DC2626]"
            />
          </div>

          {!repairHasPrivateLink ? (
            <div>
              <label htmlFor={phoneId} className="mb-1.5 block text-sm font-semibold text-[#0B1220]">
                Останні 4 цифри телефону
              </label>
              <input
                id={phoneId}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                value={phoneLast4}
                onChange={(event) => {
                  setPhoneLast4(event.target.value.replace(/\D/g, "").slice(0, 4));
                  setErrorMessage(null);
                }}
                placeholder="4 цифри (напр. 4567)"
                aria-invalid={Boolean(errorMessage) || undefined}
                aria-describedby={errorMessage ? errorId : undefined}
                className="min-h-12 w-full rounded-2xl border border-[#DDE4F0] bg-[#F6F8FC] px-4 font-mono text-base tracking-widest text-[#0B1220] outline-none focus:border-[#1338BE] aria-invalid:border-[#DC2626]"
              />
            </div>
          ) : (
            <p className="rounded-xl bg-[#F0FDF4] px-3 py-2 text-xs font-medium text-[#15803D]">
              Приватне посилання розпізнано — підтвердження телефоном не потрібне.
            </p>
          )}

          {errorMessage && (
            <p id={errorId} role="alert" className="text-sm text-[#B91C1C]">
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={isBusy}
            aria-busy={isBusy}
            className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl bg-[#1338BE] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B1D6B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1338BE] disabled:opacity-65"
          >
            {isBusy ? "Шукаємо…" : "Відкрити звіт ремонту"}
            <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
          </button>
        </form>
      ) : mode === "code" ? (
        <form onSubmit={submitCode} className="space-y-3">
          <div>
            <label htmlFor={codeId} className="mb-1.5 block text-sm font-semibold text-[#0B1220]">
              Посилання або код із QR чека
            </label>
            <input
              id={codeId}
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={512}
              value={activationCode}
              onChange={(event) => {
                setActivationCode(event.target.value);
                setErrorMessage(null);
              }}
              placeholder="Вставте посилання /care?t=... або код"
              aria-invalid={Boolean(errorMessage) || undefined}
              aria-describedby={errorMessage ? errorId : undefined}
              className="min-h-12 w-full rounded-2xl border border-[#DDE4F0] bg-[#F6F8FC] px-4 text-sm text-[#0B1220] outline-none focus:border-[#1338BE] aria-invalid:border-[#DC2626]"
            />
            <p className="mt-1.5 text-xs text-[#64748B]">
              Використовуйте, якщо камера не відкрила QR-код гарантійного паспорта автоматично.
            </p>
          </div>

          {errorMessage && (
            <p id={errorId} role="alert" className="text-sm text-[#B91C1C]">
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={isBusy}
            aria-busy={isBusy}
            className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl bg-[#1338BE] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B1D6B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1338BE] disabled:opacity-65"
          >
            {isBusy ? "Активуємо…" : "Активувати гарантійний паспорт"}
            <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
          </button>
        </form>
      ) : (
        <form onSubmit={submitImei} className="space-y-3">
          <div>
            <label htmlFor={imeiId} className="mb-1.5 block text-sm font-semibold text-[#0B1220]">
              IMEI телефона з коробки
            </label>
            <input
              id={imeiId}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={15}
              value={imei}
              onChange={(event) => {
                setImei(event.target.value.replace(/\D/g, "").slice(0, 15));
                setErrorMessage(null);
              }}
              placeholder="15 цифр IMEI"
              aria-invalid={Boolean(errorMessage) || undefined}
              aria-describedby={errorMessage ? errorId : undefined}
              className="min-h-12 w-full rounded-2xl border border-[#DDE4F0] bg-[#F6F8FC] px-4 font-mono text-base text-[#0B1220] outline-none focus:border-[#1338BE] aria-invalid:border-[#DC2626]"
            />
            <p className="mt-1.5 text-xs text-[#64748B]">
              Для нового або вітринного телефона перед оформленням чека. Після продажу паспорт відкриється автоматично.
            </p>
          </div>

          {errorMessage && (
            <p id={errorId} role="alert" className="text-sm text-[#B91C1C]">
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={isBusy}
            aria-busy={isBusy}
            className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl bg-[#1338BE] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B1D6B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1338BE] disabled:opacity-65"
          >
            {isBusy ? "Перевіряємо…" : "Прив'язати до паспорта"}
            <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
          </button>
        </form>
      )}
    </div>
  );
}
