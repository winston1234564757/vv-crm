"use client";

import { IconRepair } from "@/components/icons";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  Headphones,
  RefreshCw,
  Smartphone,
} from "lucide-react";
import { useCart } from "@/components/shop/CartProvider";
import type { PublicShopAccessory, PublicShopDevice } from "@/types/shop";

interface BentoEcosystemProps {
  featuredDevice?: PublicShopDevice | null;
  featuredAccessory?: PublicShopAccessory | null;
  devicesCount: number;
  accessoriesCount: number;
}

export function BentoEcosystem({
  featuredDevice,
  featuredAccessory,
  devicesCount,
  accessoriesCount,
}: BentoEcosystemProps) {
  const { openTradeIn } = useCart();

  const deviceTag =
    [featuredDevice?.brand, featuredDevice?.model].filter(Boolean).join(" ") ||
    "Apple · Samsung · Mac";
  const accessoryTag = featuredAccessory?.name || "GaN · MagSafe · Скло";

  return (
    <section
      id="ecosystem"
      aria-labelledby="ecosystem-heading"
      className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12"
    >
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <h2
          id="ecosystem-heading"
          className="font-display text-2xl font-bold tracking-tight text-[#0B1220] sm:text-3xl"
        >
          Усе для вашого ґаджета в одному місці
        </h2>
        <p className="max-w-md text-sm text-[#475569]">
          Купівля перевіреної техніки, підбір аксесуарів, ремонт у нашій майстерні та обмін Trade-In.
        </p>
      </div>

      {/* Asymmetric Staggered Double-Bezel Bento Grid: 7+5 / 5+7 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        {/* 1. ТЕХНІКА — Wide Ice Blue Double-Bezel */}
        <article className="mm-bezel group p-1 sm:p-1.5 lg:col-span-7">
          <div className="relative flex h-full items-center overflow-hidden rounded-[1.125rem] bg-[#EAF0FF] p-5 ring-1 ring-[#1338BE]/10 sm:rounded-[1.1875rem] sm:p-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 top-1/2 h-72 w-72 -translate-y-1/2 rounded-full bg-white/75 blur-3xl"
            />

            <div className="relative z-10 flex w-full flex-col items-center gap-4 sm:gap-6 md:flex-row">
              <div className="flex w-full flex-col items-start gap-3.5 sm:gap-4 md:w-[55%]">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1338BE] px-3 py-1 text-[11px] font-bold text-white">
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  Техніка з гарантією
                </span>

                <h3 className="font-display text-xl font-bold leading-[1.14] tracking-tight text-[#0B1220] sm:text-2xl">
                  Перевірені смартфони, ноутбуки та планшети
                </h3>

                <p className="text-sm leading-relaxed text-[#3D4A66]">
                  Перевірені майстром за 13 пунктами апаратної діагностики, з реальними фото, чесним
                  станом батареї та гарантією від 3 місяців.
                </p>

                <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-[#1E293B]">
                  <span className="rounded-full bg-white/90 px-2.5 py-1 ring-1 ring-[#1338BE]/10">
                    {deviceTag}
                  </span>
                  <span className="rounded-full bg-white/90 px-2.5 py-1 ring-1 ring-[#1338BE]/10">
                    Смартфони
                  </span>
                  <span className="rounded-full bg-white/90 px-2.5 py-1 ring-1 ring-[#1338BE]/10">
                    Ноутбуки
                  </span>
                </div>

                <Link
                  href="/shop/catalog"
                  className="mt-1 inline-flex min-h-[44px] items-center gap-2.5 rounded-full bg-[#1338BE] py-1.5 pl-5 pr-1.5 text-sm font-semibold text-white shadow-sm transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-[#0B1D6B]"
                >
                  <span className="tabular-nums">В каталог техніки ({devicesCount})</span>
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-[#93C901] text-[#0B1220] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </Link>
              </div>

              <div className="relative h-[150px] w-full sm:h-[235px] md:w-[45%]">
                <Image
                  src="/images/shop/bento-devices.png"
                  alt="Перевірений смартфон та ноутбук у наявності"
                  fill
                  sizes="(max-width: 768px) 90vw, 340px"
                  className="object-contain transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.04]"
                />
              </div>
            </div>
          </div>
        </article>

        {/* 2. АКСЕСУАРИ — Compact Soft Lime Double-Bezel */}
        <article className="mm-bezel group p-1 sm:p-1.5 bg-[#93C901]/20 lg:col-span-5">
          <div className="relative flex h-full flex-col justify-between gap-3.5 overflow-hidden rounded-[1.125rem] bg-[#F1F8DC] p-5 ring-1 ring-[#93C901]/30 sm:gap-4 sm:rounded-[1.1875rem] sm:p-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/55 blur-2xl"
            />

            <div className="relative z-10 flex flex-col items-start gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#93C901] px-3 py-1 text-[11px] font-bold text-[#0B1220]">
                <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                Аксесуари
              </span>
              <h3 className="font-display text-xl font-bold leading-[1.15] tracking-tight text-[#0B1220] sm:text-2xl">
                Зарядки GaN, кабелі, чохли та скло
              </h3>
              <p className="text-sm leading-relaxed text-[#374128]">
                Підібрані за сумісністю під ваш iPhone, Samsung чи MacBook.
              </p>
            </div>

            <div className="relative z-10 h-[130px] w-full sm:h-[190px]">
              <Image
                src="/images/shop/bento-accessories.png"
                alt="Зарядка GaN, кабель, навушники та захисний чохол"
                fill
                sizes="(max-width: 768px) 85vw, 320px"
                className="object-contain drop-shadow-[0_14px_24px_rgba(55,65,40,0.16)] transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.04]"
              />
            </div>

            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
              <span className="max-w-[170px] truncate rounded-full bg-white/85 px-3 py-1.5 text-[11px] font-semibold text-[#0B1220] ring-1 ring-[#0B1220]/10">
                {accessoryTag}
              </span>
              <Link
                href="/shop/accessories"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0B1220] px-4 py-2.5 text-sm font-semibold text-white transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-[#1338BE] tabular-nums"
              >
                <span>Дивитись ({accessoriesCount})</span>
                <ArrowUpRight className="h-4 w-4 text-[#93C901]" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </article>

        {/* 3. РЕМОНТ — Compact Deep Navy Double-Bezel */}
        <article className="mm-bezel group p-1 sm:p-1.5 bg-[#0B1D6B]/15 lg:col-span-5">
          <div className="relative flex h-full flex-col justify-between gap-3.5 overflow-hidden rounded-[1.125rem] bg-[#0B1D6B] p-5 text-white shadow-[0_14px_38px_rgba(11,29,107,0.22)] sm:gap-4 sm:rounded-[1.1875rem] sm:p-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#1338BE]/50 blur-3xl"
            />

            <div className="relative z-10 flex flex-col items-start gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-semibold text-white ring-1 ring-white/15">
                <IconRepair className="h-3.5 w-3.5 text-[#93C901]" aria-hidden="true" />
                Власна майстерня
              </span>
              <h3 className="font-display text-xl font-bold leading-[1.15] tracking-tight text-white sm:text-2xl">
                Ремонт у майстерні від 30 хвилин
              </h3>
              <p className="text-sm leading-relaxed text-[#C7D6FA]">
                Заміна дисплея, АКБ, роз&apos;ємів та чистка. Живий статус готовності у трекері.
              </p>
            </div>

            <div className="relative z-10 h-[130px] w-full sm:h-[195px]">
              <Image
                src="/images/shop/bento-repair.png"
                alt="Професійний ремонт смартфонів у власній майстерні"
                fill
                sizes="(max-width: 768px) 85vw, 320px"
                className="object-contain drop-shadow-[0_18px_30px_rgba(0,0,0,0.45)] transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.04]"
              />
            </div>

            <div className="relative z-10 flex flex-wrap items-center gap-2.5">
              <Link
                href="/shop/repair"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#93C901] px-4 py-2.5 text-sm font-bold text-[#0B1220] transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-[#A6DE0A]"
              >
                <span>Записатися</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/track"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-white/12 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 transition-colors hover:bg-white/20"
              >
                <span>Статус /track</span>
              </Link>
            </div>
          </div>
        </article>

        {/* 4. TRADE-IN — Wide Electric Cobalt Double-Bezel with assessment page */}
        <article className="mm-bezel group p-1 sm:p-1.5 bg-[#1338BE]/15 lg:col-span-7">
          <div className="relative flex h-full items-center overflow-hidden rounded-[1.125rem] bg-[#1338BE] p-5 text-white shadow-[0_14px_38px_rgba(19,56,190,0.24)] sm:rounded-[1.1875rem] sm:p-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-6 top-1/2 h-72 w-72 -translate-y-1/2 rounded-full bg-[#93C901]/20 blur-3xl"
            />

            <div className="relative z-10 flex w-full flex-col items-center gap-4 sm:gap-6 md:flex-row">
              <div className="flex w-full flex-col items-start gap-3.5 sm:gap-4 md:w-[56%]">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-white ring-1 ring-white/20">
                  <RefreshCw className="h-3.5 w-3.5 text-[#93C901]" aria-hidden="true" />
                  Викуп та обмін (Trade-In)
                </span>

                <h3 className="font-display text-xl font-bold leading-[1.14] tracking-tight text-white sm:text-2xl">
                  Оцінимо старий ґаджет за 15 хвилин
                </h3>

                <p className="text-sm leading-relaxed text-[#DBE6FF]">
                  Здайте пристрій за чесною ціною одразу або обміняйте його з доплатою на іншу модель із каталогу.
                </p>

                <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-[#EBF1FF]">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#93C901]" aria-hidden="true" />
                    Без зустрічей із незнайомцями
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#93C901]" aria-hidden="true" />
                    Миттєвий розрахунок
                  </span>
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openTradeIn()}
                    className="inline-flex min-h-[44px] items-center gap-2.5 rounded-full bg-white py-1.5 pl-5 pr-1.5 text-sm font-bold text-[#0B1D6B] shadow-sm transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-[#F1F8DC] cursor-pointer"
                  >
                    <span>Швидка оцінка онлайн</span>
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-[#93C901] text-[#0B1220] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </button>
                  <Link
                    href="/shop/trade-in"
                    className="inline-flex min-h-[44px] items-center rounded-full bg-white/12 px-4 py-2 text-xs font-semibold text-white ring-1 ring-white/20 transition-colors hover:bg-white/20 sm:text-sm"
                  >
                    Як це працює →
                  </Link>
                </div>
              </div>

              <div className="relative h-[135px] w-full sm:h-[240px] md:w-[44%]">
                <Image
                  src="/images/shop/bento-tradein.png"
                  alt="Викуп та обмін смартфонів Trade-In"
                  fill
                  sizes="(max-width: 768px) 90vw, 340px"
                  className="object-contain drop-shadow-[0_20px_32px_rgba(7,18,64,0.4)] transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.04]"
                />
              </div>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
