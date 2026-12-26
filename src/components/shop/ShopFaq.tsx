"use client";

import { pickupTerms } from "@/lib/shop-reservation";
import { MarketIcon } from "@/components/shop/MarketIcon";
import { useId, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { IconChevronDown } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { cn } from "@/lib/utils/cn";

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: ReadonlyArray<FaqItem> = [
  {
    id: "cod-shipping",
    question: "Чи можна замовити Новою Поштою без передоплати?",
    answer:
      "Так. Ми відправляємо замовлення накладеним платежем без передоплати. Ви оглядаєте і перевіряєте пристрій чи аксесуар у відділенні Нової Пошти й оплачуєте тільки тоді, коли все підійшло.",
  },
  {
    id: "warranty-returns",
    question: "Яка гарантія на техніку та ремонт?",
    answer:
      "Базова гарантія на вживані пристрої діє від 30 днів до року. Точний строк зазначено в картці й чеку. На ремонт зазвичай даємо від 3 місяців. Умови залежать від деталі та стану пристрою.",
  },
  {
    id: "exchange",
    question: "Що робити, якщо пристрій мені не підійшов?",
    answer:
      "Протягом 14 днів можна обміняти пристрій. Під час обміну зараховуємо повну суму покупки. Зв’яжіться з магазином, щоб підібрати іншу модель.",
  },
  {
    id: "diagnostics-locks",
    question: "Як ви перевіряєте батарею, екран та відсутність блокувань?",
    answer:
      "Перевіряємо екран, сенсор, камери, звук, зв’язок, заряджання та доступ до облікових записів. Якщо є звіт MobiMarket Diag, публікуємо результати в картці конкретного пристрою.",
  },
  {
    id: "store-booking",
    question: "Чи можна забронювати пристрій і оглянути його в магазині?",
    answer:
       "Так. Оберіть самовивіз, щоб оглянути пристрій у магазині. " + pickupTerms,
  },
  {
    id: "trade-in",
    question: "Як працює обмін (Trade-In) старого пристрою?",
    answer:
      "Натисніть «Оцінити Trade-In» на сайті та вкажіть модель, пам'ять, стан і відсоток батареї. За 15–30 хвилин у робочий час ми назвемо орієнтовну суму викупу. Після короткої перевірки в магазині можна одразу доплатити різницю за іншу модель.",
  },
];

/**
 * Accessible buyer FAQ accordion addressing payment, warranty, diagnostics, booking, and Trade-In.
 */
export function ShopFaq() {
  const baseId = useId();
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0]?.id ?? null);
  const { openTradeIn } = useCart();

  return (
    <section
      aria-labelledby="shop-faq-heading"
      className="py-8 sm:py-10 lg:py-12"
    >
      <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <h2
            id="shop-faq-heading"
            className="font-display text-3xl font-bold tracking-tight text-[#0B1220] sm:text-4xl"
          >
            Часті запитання перед покупкою
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#475569] sm:text-base">
            Коротко про оплату при отриманні, гарантію, перевірку техніки та Trade-In.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openTradeIn()}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#1338BE] ring-1 ring-[#DDE4F0] shadow-[0_2px_10px_-4px_rgba(11,29,107,0.08)] transition-[background-color,color,border-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#1338BE] hover:text-white hover:ring-[#1338BE] active:scale-[0.98]"
          >
            <MarketIcon name="trade" className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Оцінити Trade-In</span>
          </button>
          <Link
            href="/shop/repair"
            className="group inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F1F8DC] px-4 py-2 text-xs font-bold text-[#0B1220] ring-1 ring-[#93C901]/40 transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#93C901] active:scale-[0.98]"
          >
            <MarketIcon name="repair" className="h-3.5 w-3.5" />
            <span>Запис у майстерню</span>
            <ArrowUpRight
              className="h-3.5 w-3.5 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>

      <div className="mm-bezel">
        <div className="mm-bezel-core divide-y divide-[#E6ECF5] overflow-hidden">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openId === item.id;
            const buttonId = `${baseId}-btn-${item.id}`;
            const panelId = `${baseId}-panel-${item.id}`;

            return (
              <div
                key={item.id}
                className={cn(
                  "transition-colors duration-200",
                  isOpen ? "bg-[#F6F8FC]/55" : "bg-white",
                )}
              >
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() =>
                      setOpenId((prev) => (prev === item.id ? null : item.id))
                    }
                    className="group flex min-h-[58px] w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[#0B1220] transition-colors hover:text-[#1338BE] sm:px-6 sm:text-base"
                  >
                    <span>{item.question}</span>
                    <span
                      className={cn(
                        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-200",
                        isOpen
                          ? "bg-[#1338BE] text-white"
                          : "bg-[#EDF1FA] text-[#475569] group-hover:bg-[#EEF3FF] group-hover:text-[#1338BE]",
                      )}
                    >
                      <IconChevronDown
                        size={15}
                        className={cn(
                          "transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
                          isOpen && "rotate-180",
                        )}
                      />
                    </span>
                  </button>
                </h3>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  aria-hidden={!isOpen}
                  className={cn(
                    "grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
                    isOpen
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0",
                  )}
                >
                  <div className="overflow-hidden">
                    <p className="max-w-3xl px-5 pb-5 pr-12 text-sm leading-relaxed text-[#475569] sm:px-6">
                      {item.answer}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
