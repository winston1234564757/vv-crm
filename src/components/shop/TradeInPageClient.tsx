"use client";

import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Clock, RefreshCw, ShieldCheck } from "lucide-react";
import { IconCheck } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";

const STEPS = [
  {
    timing: "Анкета за 1 хвилину",
    title: "Опишіть ваш пристрій",
    text: "Вкажіть бренд, модель, обсяг пам’яті, зовнішній стан корпусу та орієнтовний стан АКБ у короткій онлайн-формі.",
  },
  {
    timing: "Оцінка за 15 хвилин",
    title: "Отримайте чесну пропозицію",
    text: "Менеджер розрахує ринкову суму викупу або розмір доплати за обраний вами смартфон чи ноутбук з каталогу.",
  },
  {
    timing: "У день звернення",
    title: "Перевірка 13 вузлів і виплата",
    text: "Майстер перевіряє пристрій при вас за 15 хвилин, після чого ви одразу отримуєте гроші або забираєте обрану модель із гарантією.",
  },
];

export function TradeInPageClient() {
  const { openTradeIn } = useCart();

  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-4 sm:px-6 sm:pt-6">
      <nav
        aria-label="Навігація"
        className="mb-3 flex flex-wrap items-center gap-1 text-xs font-medium text-[#475569] sm:text-sm"
      >
        <Link
          href="/shop"
          className="inline-flex min-h-[40px] items-center rounded-lg px-2 py-1 text-[#475569] transition-colors hover:bg-[#EEF3FF] hover:text-[#1338BE] sm:min-h-[34px]"
        >
          Вітрина
        </Link>
        <span aria-hidden="true" className="text-[#94A3B8]">
          /
        </span>
        <span className="inline-flex min-h-[40px] items-center px-2 py-1 font-semibold text-[#0B1220] sm:min-h-[34px]">
          Викуп і Trade-In
        </span>
      </nav>

      {/* Hero */}
      <section className="mm-bezel">
        <div className="mm-bezel-core bg-white p-6 sm:p-9 lg:p-11">
          <div className="max-w-3xl">
            <h1 className="font-display text-3xl font-bold leading-tight text-[#0B1220] sm:text-4xl lg:text-5xl">
              Продати чи оновити ґаджет без ризиків барахолок
            </h1>

            <p className="mt-3 text-sm leading-relaxed text-[#475569] sm:text-base">
              Попередня оцінка онлайн за 15 хвилин. Перевірка 13 вузлів при вас, виплата одразу на місці або обмін на іншу модель із каталогу з гарантією 3 місяці.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-7 sm:gap-4">
              <button
                type="button"
                onClick={() => openTradeIn()}
                className="mm-btn-pill min-h-[46px] text-sm sm:text-base cursor-pointer"
              >
                <span>Оцінити мій пристрій</span>
                <span className="mm-btn-pill-arrow" aria-hidden="true">
                  ↗
                </span>
              </button>

              <Link
                href="/shop/catalog"
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#0B1220] ring-1 ring-[#DDE4F0] transition-colors hover:border-[#1338BE] hover:bg-[#EDF1FA] hover:text-[#1338BE]"
              >
                <span>Обрати модель на обмін</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Flow in Double-Bezel */}
      <section className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3 lg:gap-5">
        {STEPS.map((step) => (
          <div key={step.title} className="mm-bezel">
            <div className="mm-bezel-core flex h-full flex-col justify-between p-5 sm:p-6">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF3FF] px-3 py-1 text-xs font-bold text-[#1338BE]">
                  <Clock className="h-3.5 w-3.5" />
                  {step.timing}
                </span>
                <h2 className="mt-4 font-display text-lg font-bold text-[#0B1220]">
                  {step.title}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[#475569] sm:text-sm">
                  {step.text}
                </p>
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* Guarantees in Double-Bezel */}
      <section className="mm-bezel mt-8 bg-[#0B1D6B]/15">
        <div className="rounded-[1.125rem] bg-[#0B1D6B] p-6 text-white sm:rounded-[1.1875rem] sm:p-8">
          <div className="flex flex-col items-start justify-between gap-5 lg:flex-row lg:items-center">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-xs font-semibold text-[#93C901]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Безпечна угода в магазині</span>
              </div>
              <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
                Чому клієнти обирають Trade-In у МобіМаркет
              </h2>
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#C7D6FA] sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-[#93C901]">
                    <IconCheck size={14} />
                  </span>
                  Чесна оцінка за 13 пунктами діагностики
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-[#93C901]">
                    <IconCheck size={14} />
                  </span>
                  Доплата різниці частинами через monobank
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#93C901]" />
                  Повне очищення ваших персональних даних
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openTradeIn()}
              className="inline-flex min-h-[46px] w-full shrink-0 items-center justify-center gap-2 rounded-full bg-[#93C901] px-5 py-2.5 text-sm font-bold text-[#0B1220] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#A4DC0B] active:scale-[0.98] cursor-pointer sm:w-auto"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Заповнити анкету оцінки</span>
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
