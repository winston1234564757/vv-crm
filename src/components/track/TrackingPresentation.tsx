import { storeSupportLinks, SHOP_HOURS } from "@/lib/shop-contact";
import Link from "next/link";
import { ArrowLeft, Check, Phone, Send } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { PublicShopContacts } from "@/types/shop";

interface TrackingStepItem {
  status: string;
  label: string;
  state: "done" | "current" | "upcoming" | "cancelled";
}

export function formatDateUk(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("uk-UA", {
    timeZone: "Europe/Kyiv",
    dateStyle: "long",
  });
}

export function formatDateTimeUk(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("uk-UA", {
    timeZone: "Europe/Kyiv",
    dateStyle: "long",
    timeStyle: "short",
  });
}

export function BackToTrackLink({
  label,
  href = "/track",
}: {
  label: string;
  href?: string;
}) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1338BE] transition-colors hover:text-[#0B5FFF] hover:underline sm:text-sm"
    >
      <ArrowLeft className="h-3.5 w-3.5" />
      <span>{label}</span>
    </Link>
  );
}

export function HeroStepper({
  steps,
  ariaLabel,
}: {
  steps: readonly TrackingStepItem[];
  ariaLabel: string;
}) {
  const colsClass = steps.length === 6 ? "sm:grid-cols-6" : "sm:grid-cols-5";

  return (
    <div aria-label={ariaLabel} className="mt-6 border-t border-[#E6ECF5] pt-6">
      {/* Desktop horizontal stepper */}
      <ol className={cn("hidden gap-2 sm:grid", colsClass)}>
        {steps.map((step, index) => {
          const isDone = step.state === "done";
          const isCurrent = step.state === "current";
          const connectorDone =
            index < steps.length - 1 && steps[index + 1].state !== "upcoming";

          return (
            <li
              key={step.status}
              className="relative flex flex-col items-center text-center"
            >
              {index < steps.length - 1 && (
                <div
                  aria-hidden="true"
                  className={cn(
                    "absolute left-1/2 top-4 h-0.5 w-full",
                    connectorDone ? "bg-[#1338BE]" : "bg-[#DDE4F0]",
                  )}
                />
              )}

              <div
                className={cn(
                  "relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-colors tabular-nums",
                  isDone && "bg-[#16A34A] text-white",
                  isCurrent &&
                    "bg-[#1338BE] text-white ring-4 ring-[#1338BE]/15",
                  step.state === "upcoming" &&
                    "border border-[#DDE4F0] bg-[#F6F8FC] text-[#64748B]",
                )}
              >
                {isDone ? (
                  <Check className="h-4 w-4 stroke-[2.75]" />
                ) : (
                  <span>{index + 1}</span>
                )}
              </div>

              <span
                className={cn(
                  "mt-2.5 px-1 text-[11px] leading-snug",
                  isDone && "font-medium text-[#0B1220]",
                  isCurrent && "font-bold text-[#1338BE]",
                  step.state === "upcoming" && "text-[#64748B]",
                )}
              >
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Mobile compact vertical stepper */}
      <ol className="space-y-2 sm:hidden">
        {steps.map((step, index) => {
          const isDone = step.state === "done";
          const isCurrent = step.state === "current";

          return (
            <li
              key={step.status}
              className={cn(
                "flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs",
                isCurrent && "bg-[#EEF3FF] ring-1 ring-[#1338BE]/25",
                isDone && "bg-[#F6F8FC]",
              )}
            >
              <span className="flex items-center gap-2.5">
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums",
                    isDone && "bg-[#16A34A] text-white",
                    isCurrent && "bg-[#1338BE] text-white",
                    step.state === "upcoming" &&
                      "border border-[#DDE4F0] bg-white text-[#64748B]",
                  )}
                >
                  {isDone ? (
                    <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span
                  className={cn(
                    isDone && "font-medium text-[#0B1220]",
                    isCurrent && "font-bold text-[#1338BE]",
                    step.state === "upcoming" && "text-[#64748B]",
                  )}
                >
                  {step.label}
                </span>
              </span>
              {isCurrent && (
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#1338BE]">
                  Зараз
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function SupportCard({
  title,
  subtitle,
  contacts,
  fillHeight = false,
}: {
  title: string;
  subtitle: string;
  contacts: PublicShopContacts;
  fillHeight?: boolean;
}) {
  const { telHref, tgHref } = storeSupportLinks(contacts.phone);

  return (
    <section
      aria-label="Підтримка"
      className={cn(
        "rounded-[1.75rem] border border-[#DDE4F0] bg-white p-5 sm:p-6",
        fillHeight && "flex h-full flex-col justify-between gap-5",
      )}
    >
      <div>
        <h2 className="font-display text-base font-bold tracking-tight text-[#0B1220]">
          {title}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
          {subtitle}
        </p>

        <div className="mt-4 space-y-1 rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] px-3.5 py-3 text-xs text-[#475569]">
          <p className="font-semibold text-[#0B1220]">{SHOP_HOURS}</p>
          {contacts.address && <p>{contacts.address}</p>}
        </div>
      </div>

      <div
        className={cn(
          "grid grid-cols-1 gap-2.5",
          tgHref && "sm:grid-cols-2 lg:grid-cols-1",
        )}
      >
        <a
          href={telHref}
          className="btn-press inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#1338BE] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B5FFF]"
        >
          <Phone className="h-4 w-4" />
          <span>Зателефонувати</span>
        </a>
        {tgHref && (
          <a
            href={tgHref}
            target="_blank"
            rel="noreferrer"
            className="btn-press inline-flex h-11 items-center justify-center gap-2 rounded-full border border-[#DDE4F0] bg-[#F6F8FC] px-4 text-sm font-semibold text-[#0B1220] transition-colors hover:bg-[#EDF1FA]"
          >
            <Send className="h-4 w-4 text-[#1338BE]" />
            <span>Telegram підтримка</span>
          </a>
        )}
      </div>
    </section>
  );
}
