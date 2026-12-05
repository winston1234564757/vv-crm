import { IconRepair } from "@/components/icons";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Cable,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from "lucide-react";

interface TrackShopCtaProps {
  variant?: "showcase" | "compact" | "rail";
  deviceName?: string;
  isFinished?: boolean;
}

const SHOP_DESTINATIONS = [
  {
    href: "/shop/catalog",
    title: "Перевірені смартфони та ноутбуки",
    subtitle: "Кожен пристрій пройшов діагностику, гарантія 3 місяці",
    icon: Smartphone,
  },
  {
    href: "/shop/accessories",
    title: "Зарядки, захисне скло та чохли",
    subtitle: "Оригінальні кабелі й аксесуари з підбором під вашу модель",
    icon: Cable,
  },
  {
    href: "/shop/trade-in",
    title: "Вигідний Trade-In",
    subtitle: "Оцінимо ваш старий гаджет в рахунок нового пристрою",
    icon: RefreshCw,
  },
  {
    href: "/shop/repair",
    title: "Записатися на ремонт",
    subtitle: "Оформлення онлайн-заявки на сервіс за 1 хвилину",
    icon: IconRepair,
  },
] as const;

export function TrackShopCta({
  variant = "showcase",
  deviceName,
  isFinished = false,
}: TrackShopCtaProps) {
  if (variant === "rail") {
    const heading = deviceName
      ? isFinished
        ? `Захистіть ${deviceName} після сервісу`
        : `Поки ${deviceName} у роботі`
      : "Зазирніть у вітрину МобіМаркет";

    const subtitle = isFinished
      ? "Підберіть захисне скло, чохол чи оригінальну зарядку, або оновіть гаджет через Trade-In."
      : "Перегляньте аксесуари під вашу модель, перевірені пристрої з гарантією 3 міс або оцініть свій гаджет у Trade-In.";

    return (
      <section
        aria-label="Вітрина МобіМаркет"
        className="rounded-[1.75rem] border border-[#DDE4F0] bg-white p-5 sm:p-6"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-bold tracking-tight text-[#0B1220] text-balance">
              {heading}
            </h2>
            <p className="text-xs leading-relaxed text-[#475569] sm:text-sm">
              {subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-[#F1F8DC] px-3.5 py-2.5 text-xs font-semibold text-[#0B1220]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#16A34A]" />
              Гарантія 3 міс.
            </span>
            <span className="text-[#475569]" aria-hidden="true">
              ·
            </span>
            <span>monobank на 6 платежів</span>
          </div>

          <Link
            href="/shop"
            className="mm-btn-pill w-full justify-between py-1.5 pl-5 pr-1.5 text-sm"
          >
            <span>Відкрити вітрину</span>
            <span className="mm-btn-pill-arrow">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </Link>

          <div className="divide-y divide-[#E6ECF5] rounded-2xl border border-[#DDE4F0] bg-[#F6F8FC]">
            {SHOP_DESTINATIONS.slice(0, 3).map((dest) => {
              const Icon = dest.icon;
              return (
                <Link
                  key={dest.href}
                  href={dest.href}
                  className="group flex items-center justify-between gap-3 px-3.5 py-3 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-white"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#1338BE] ring-1 ring-[#DDE4F0] group-hover:bg-[#EEF3FF]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="truncate text-xs font-semibold text-[#0B1220] group-hover:text-[#1338BE] sm:text-sm">
                      {dest.title}
                    </span>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#64748B] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1338BE]" />
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  if (variant === "compact") {
    return (
      <section
        aria-label="Вітрина МобіМаркет"
        className="rounded-[var(--radius-xl)] border border-[#DDE4F0] bg-white p-5 sm:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold tracking-tight text-[#0B1220] sm:text-lg">
              Потрібен чохол, зарядка або новий гаджет?
            </h2>
            <p className="text-xs leading-relaxed text-[#475569] sm:text-sm">
              У вітрині МобіМаркет — перевірена техніка з гарантією 3 місяці та
              аксесуари в наявності.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href="/shop/accessories"
              className="inline-flex h-10 items-center rounded-full bg-[#EDF1FA] px-4 text-xs font-semibold text-[#0B1220] transition-colors hover:bg-[#E2E8F6] sm:text-sm"
            >
              Аксесуари
            </Link>
            <Link
              href="/shop"
              className="mm-btn-pill py-1 pl-4 pr-1 text-xs sm:text-sm"
            >
              <span>До вітрини</span>
              <span className="mm-btn-pill-arrow h-8 w-8">
                <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Магазин МобіМаркет"
      className="rounded-[2rem] bg-[#1338BE] p-6 text-white shadow-[0_24px_56px_-18px_rgba(19,56,190,0.45)] sm:p-8 lg:p-10"
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center lg:gap-10">
        {/* Left high-contrast Cobalt + Cyber Lime pitch */}
        <div className="space-y-5 lg:col-span-6">
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-white text-balance sm:text-3xl">
            Поки техніка в роботі — зазирніть у вітрину МобіМаркет
          </h2>
          <p className="max-w-lg text-sm leading-relaxed text-[#E0EAFF] sm:text-base">
            Підберіть захисне скло, швидку зарядку чи чохол до свого пристрою,
            або перегляньте перевірені смартфони та ноутбуки з можливістю
            Trade-In.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold sm:text-sm">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/14 px-3.5 py-1.5 text-white">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#93C901]" />
              <span>Гарантія 3 місяці</span>
            </span>
            <span className="inline-flex items-center rounded-full bg-white/14 px-3.5 py-1.5 text-white">
              Оплата частинами monobank на 6 платежів
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/shop"
              className="btn-press group inline-flex items-center gap-3 rounded-full bg-[#93C901] py-1.5 pl-6 pr-1.5 text-sm font-bold text-[#0B1220] transition-colors hover:bg-[#A4DC0B]"
            >
              <span>Відкрити вітрину</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0B1220] text-[#93C901] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </Link>
            <Link
              href="/shop/trade-in"
              className="inline-flex h-12 items-center rounded-full border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
            >
              Оцінити свій пристрій
            </Link>
          </div>
        </div>

        {/* Right crisp white destination rows */}
        <div className="divide-y divide-[#E6ECF5] overflow-hidden rounded-2xl bg-white text-[#0B1220] lg:col-span-6">
          {SHOP_DESTINATIONS.map((dest) => {
            const Icon = dest.icon;
            return (
              <Link
                key={dest.href}
                href={dest.href}
                className="group flex items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-[#EEF3FF] sm:px-5 sm:py-4"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#1338BE] transition-colors group-hover:bg-[#1338BE] group-hover:text-white">
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0B1220] group-hover:text-[#1338BE]">
                      {dest.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-snug text-[#475569]">
                      {dest.subtitle}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#64748B] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1338BE]" />
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
