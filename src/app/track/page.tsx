import type { Metadata } from "next";
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  MessageSquare,
  Package,
} from "lucide-react";
import { TrackLookupForm } from "@/components/track/TrackLookupForm";
import { TrackShopCta } from "@/components/track/TrackShopCta";
import { labelOf, repairStatusPublic } from "@/lib/domain-labels";
import { REPAIR_TRACKING_FLOW } from "@/lib/repair-tracking";

const TRACK_TITLE = "Статус ремонту або замовлення — МобіМаркет";
const TRACK_DESCRIPTION =
  "Перевірте актуальний етап ремонту за номером квитанції чи телефоном або відстежте замовлення у вітрині МобіМаркет.";

export const metadata: Metadata = {
  title: TRACK_TITLE,
  description: TRACK_DESCRIPTION,
  alternates: { canonical: "/track" },
  openGraph: {
    title: TRACK_TITLE,
    description: TRACK_DESCRIPTION,
    url: "/track",
    siteName: "МобіМаркет",
    type: "website",
    locale: "uk_UA",
  },
  twitter: {
    card: "summary_large_image",
    title: TRACK_TITLE,
    description: TRACK_DESCRIPTION,
  },
};

const CAPABILITIES = [
  {
    icon: ClipboardCheck,
    text: "Актуальний етап ремонту чи замовлення",
  },
  {
    icon: Camera,
    text: "Фото пристрою при прийманні",
  },
  {
    icon: MessageSquare,
    text: "Коментарі від майстерні",
  },
  {
    icon: Package,
    text: "Статус доставки Новою Поштою",
  },
] as const;

export default function TrackPage() {
  const previewStepIndex = 1; // "Діагностика" — neutral active stage for illustration

  return (
    <main className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6 sm:py-12 lg:space-y-16 lg:py-14">
      {/* Asymmetric Hero: Lookup Console (7 cols) + Telemetry Preview (5 cols) */}
      <section className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-6 lg:col-span-7">
          <div className="space-y-3">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B1220] text-balance sm:text-4xl lg:text-[2.75rem] lg:leading-[1.08]">
              Статус ремонту або замовлення
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-[#475569] sm:text-base">
              Введіть номер квитанції, свій номер телефону або секретний код
              замовлення — одразу побачите поточний етап, вартість, коментарі
              майстра та ТТН.
            </p>
          </div>

          <TrackLookupForm />

          <ul
            aria-label="Що показує трекер"
            className="grid grid-cols-1 gap-2.5 pt-1 text-xs font-medium text-[#475569] sm:grid-cols-2 sm:text-sm"
          >
            {CAPABILITIES.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.text} className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#1338BE] ring-1 ring-[#DDE4F0]">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span>{item.text}</span>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Desktop-only illustrative Telemetry Preview Card aligned with real 6-step REPAIR_TRACKING_FLOW */}
        <div className="hidden lg:col-span-5 lg:block" aria-hidden="true">
          <div className="mm-bezel bg-[#0B1D6B]/15">
            <div className="rounded-[1.1875rem] bg-[#0B1D6B] p-6 text-white shadow-[0_24px_56px_-18px_rgba(11,29,107,0.42)]">
            <div className="flex items-center justify-between gap-3 border-b border-white/14 pb-4">
              <div>
                <p className="text-[11px] font-medium text-[#C7D6FA]">
                  Приклад картки відстеження
                </p>
                <p className="mt-0.5 font-display text-lg font-bold tracking-tight text-white tabular-nums">
                  Заявка #0146
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#93C901]">
                <span className="h-2 w-2 rounded-full bg-[#93C901]" />
                {labelOf(repairStatusPublic, REPAIR_TRACKING_FLOW[previewStepIndex]).label}
              </span>
            </div>

            <ol className="mt-5 space-y-2.5">
              {REPAIR_TRACKING_FLOW.map((statusKey, index) => {
                const isDone = index < previewStepIndex;
                const isCurrent = index === previewStepIndex;
                const label = labelOf(repairStatusPublic, statusKey).label;

                return (
                  <li
                    key={statusKey}
                    className={`flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-medium ${
                      isCurrent
                        ? "bg-[#122B8A] text-white ring-1 ring-[#93C901]/50"
                        : isDone
                          ? "bg-white/6 text-white/90"
                          : "text-white/50"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      {isDone ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#93C901]" />
                      ) : isCurrent ? (
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#93C901] ring-4 ring-[#93C901]/20" />
                      ) : (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-white/25" />
                      )}
                      <span>{label}</span>
                    </span>
                    <span className="text-[11px] tabular-nums">
                      {isDone ? "Виконано" : isCurrent ? "Зараз" : "Далі"}
                    </span>
                  </li>
                );
              })}
            </ol>

            <div className="mt-5 rounded-2xl bg-white/8 px-4 py-3 text-xs text-[#C7D6FA]">
              Після перевірки ви бачитимете реальну історію змін, узгоджену
              вартість та прямий зв&apos;язок із сервісом.
            </div>
            </div>
          </div>
        </div>
      </section>

      {/* High-craft Storefront Conversion CTA */}
      <TrackShopCta variant="showcase" />
    </main>
  );
}
