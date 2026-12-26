"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { MarketIcon } from "@/components/shop/MarketIcon";
import {
  isCareRepairToken,
  parseTrackLookupQuery,
} from "@/lib/repair-tracking";

const field =
  "mt-2 min-h-12 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-base font-medium text-slate-950 outline-offset-2 focus:outline-2 focus:outline-[#1338BE]";

export function TrackLookupForm({
  initialReceipt = "",
}: {
  initialReceipt?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initialReceipt);
  const [digits, setDigits] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const target = parseTrackLookupQuery(value);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (target.kind === "empty") {
      setError(
        "Введіть номер квитанції або персональний код. Пошук за телефоном недоступний.",
      );
      return;
    }
    if (target.kind !== "receipt") {
      router.push("/track/" + target.token);
      return;
    }
    if (digits.length !== 4) {
      setError("Введіть останні 4 цифри телефону з квитанції.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/client/repair-lookup", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repair_number: target.token,
          phone_last4: digits,
        }),
      });
      if (response.status === 429) {
        setError(
          "Забагато спроб. Спробуйте пізніше або відкрийте QR-код із квитанції.",
        );
        return;
      }
      if (response.status >= 500) throw new Error();
      const result = await response.json();
      if (
        !response.ok ||
        !result?.ok ||
        typeof result.public_token !== "string" ||
        !isCareRepairToken(result.public_token)
      ) {
        setError(
          "Не вдалося підтвердити ремонт. Перевірте обидва номери або відкрийте QR-код із квитанції.",
        );
        return;
      }
      setDigits("");
      router.replace("/track/" + result.public_token);
    } catch {
      setError("Не вдалося перевірити дані. Спробуйте ще раз за хвилину.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      autoComplete="off"
      aria-busy={pending}
      className="space-y-4 rounded-3xl bg-[#1338BE] p-5 text-white sm:p-7"
    >
      <label className="block text-sm font-semibold">
        Номер квитанції, код або посилання
        <input
          className={field}
          value={value}
          placeholder="Наприклад, 0146"
          spellCheck={false}
          autoCapitalize="none"
          disabled={pending}
          maxLength={512}
          onChange={(e) => {
            setValue(e.target.value);
            setDigits("");
            setError("");
          }}
        />
      </label>
      {target.kind === "receipt" && (
        <label className="block text-sm font-semibold">
          Останні 4 цифри телефону з квитанції
          <input
            className={field + " tracking-[.22em]"}
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            placeholder="••••"
            value={digits}
            disabled={pending}
            onChange={(e) => {
              setDigits(e.target.value.replace(/\D/g, ""));
              setError("");
            }}
          />
        </label>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-white p-3 text-sm font-medium text-red-800"
        >
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#C5FA37] px-3 font-bold text-[#0B1220] hover:bg-[#D9FF7A] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:opacity-70"
      >
        <MarketIcon name="diag" size={22} />
        {pending ? "Перевіряємо…" : "Перевірити статус"}
      </button>
      <p className="flex gap-2 text-sm leading-snug text-blue-50">
        <MarketIcon name="care" size={20} className="shrink-0" />
        QR-код із квитанції відкриває ремонт одразу. Зберігайте посилання в
        таємниці.
      </p>
    </form>
  );
}
