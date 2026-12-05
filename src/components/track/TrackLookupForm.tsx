"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Loader2, X } from "lucide-react";
import { IconSearch } from "@/components/icons";
import { cn } from "@/lib/utils/cn";

type LookupMode = "receipt" | "phone" | "order";

interface ModeConfig {
  id: LookupMode;
  label: string;
  placeholder: string;
  hint: string;
  inputMode: "text" | "tel";
}

const MODES: readonly ModeConfig[] = [
  {
    id: "receipt",
    label: "Квитанція",
    placeholder: "Номер квитанції або код (напр. 0146)",
    hint: "Введіть номер із паперової квитанції або токен з SMS",
    inputMode: "text",
  },
  {
    id: "phone",
    label: "Телефон",
    placeholder: "+380 96 123 45 67",
    hint: "Пошук ремонтів за номером телефону клієнта",
    inputMode: "tel",
  },
  {
    id: "order",
    label: "Замовлення",
    placeholder: "Код із посилання або SMS (напр. o…)",
    hint: "Секретний код замовлення у вітрині (починається на o…)",
    inputMode: "text",
  },
];

function normalizeQuery(raw: string): string {
  return raw.trim().replace(/^[#№]+/, "").trim();
}

export function TrackLookupForm() {
  const [mode, setMode] = useState<LookupMode>("receipt");
  const [query, setQuery] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();

  const activeMode = MODES.find((m) => m.id === mode) ?? MODES[0];

  function handleModeChange(nextMode: LookupMode) {
    setMode(nextMode);
    setErrorMsg(null);
    inputRef.current?.focus();
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;

    const cleaned = normalizeQuery(query);
    if (!cleaned) {
      setErrorMsg("Введіть номер квитанції, телефон або код замовлення");
      inputRef.current?.focus();
      return;
    }

    if (mode === "phone") {
      const digits = cleaned.replace(/\D/g, "");
      if (digits.length < 9) {
        setErrorMsg("Введіть щонайменше 9 цифр номера телефону");
        inputRef.current?.focus();
        return;
      }
    }

    if (mode === "order" && !cleaned.toLowerCase().startsWith("o")) {
      setErrorMsg("Код замовлення у вітрині починається з латинської літери «o»");
      inputRef.current?.focus();
      return;
    }

    setErrorMsg(null);
    startTransition(() => {
      router.push(`/track/${encodeURIComponent(cleaned)}`);
    });
  }

  return (
    <div className="mm-bezel">
      <div className="mm-bezel-core p-5 sm:p-7">
        {/* Format mode switcher — changes placeholder & hint without prefilling fake values */}
        <div
          role="group"
          aria-label="Тип пошуку"
          className="mb-4 flex flex-wrap items-center gap-1.5"
        >
          {MODES.map((item) => {
            const selected = item.id === mode;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                onClick={() => handleModeChange(item.id)}
                className={cn(
                  "inline-flex h-9 cursor-pointer items-center rounded-full px-3.5 text-xs font-semibold transition-colors sm:text-sm",
                  selected
                    ? "bg-[#1338BE] text-white"
                    : "bg-[#EDF1FA] text-[#475569] hover:bg-[#E2E8F6] hover:text-[#0B1220]",
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          <div className="relative">
            <label htmlFor={inputId} className="sr-only">
              {activeMode.placeholder}
            </label>
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#64748B]">
              <IconSearch size={18} />
            </span>
            <input
              ref={inputRef}
              id={inputId}
              type="text"
              inputMode={activeMode.inputMode}
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder={activeMode.placeholder}
              aria-invalid={errorMsg ? "true" : undefined}
              aria-describedby={errorMsg ? `${errorId} ${hintId}` : hintId}
              className={cn(
                "h-13 w-full rounded-2xl border bg-[#F6F8FC] pl-11 pr-11 text-base font-medium text-[#0B1220] placeholder:text-[#64748B] outline-none transition-colors sm:text-sm",
                errorMsg
                  ? "border-[#DC2626] bg-white focus:border-[#DC2626]"
                  : "border-[#DDE4F0] focus:border-[#1338BE] focus:bg-white",
              )}
            />
            {query.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setErrorMsg(null);
                  inputRef.current?.focus();
                }}
                aria-label="Очистити поле"
                className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#64748B] transition-colors hover:bg-[#EDF1FA] hover:text-[#0B1220]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {errorMsg && (
            <p
              id={errorId}
              role="alert"
              className="text-xs font-medium text-[#DC2626]"
            >
              {errorMsg}
            </p>
          )}

          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
            <p id={hintId} className="text-xs leading-relaxed text-[#475569]">
              {activeMode.hint}
            </p>

            <button
              type="submit"
              disabled={isPending}
              aria-busy={isPending}
              className="mm-btn-pill w-full shrink-0 justify-between py-1.5 pl-5 pr-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-75 sm:w-auto sm:justify-center"
            >
              <span>{isPending ? "Перевіряємо…" : "Перевірити статус"}</span>
              <span className="mm-btn-pill-arrow">
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowUpRight className="h-4 w-4" />
                )}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
