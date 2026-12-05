"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import { IconChevronDown, IconRepair } from "@/components/icons";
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
      "На кожен пристрій і виконаний ремонт ми даємо гарантію магазину, строк завжди вказаний у картці товару та в чеку. Якщо виникне несправність, безкоштовно усунемо її, обміняємо пристрій або повернемо гроші.",
  },
  {
    id: "diagnostics-locks",
    question: "Як ви перевіряєте батарею, екран та відсутність блокувань?",
    answer:
      "Перед продажем кожен смартфон чи ноутбук проходить тест за 13 пунктами у нашій майстерні: перевіряємо екран, тачскрін, реальну ємність АКБ, динаміки, мікрофони, камери, порт зарядки, процесор і зв'язок. Жодних чужих акаунтів, MDM чи операторських блокувань.",
  },
  {
    id: "store-booking",
    question: "Чи можна забронювати пристрій і оглянути його в магазині?",
    answer:
      "Так, оберіть самовивіз при оформленні. Бронь безкоштовна: менеджер підтвердить резерв у месенджері або телефоном, а в магазині ви спокійно протестуєте пристрій перед оплатою.",
  },
  {
    id: "trade-in",
    question: "Як працює обмін (Trade-In) старого пристрою?",
    answer:
      "Натисніть «Оцінити Trade-In» на сайті та вкажіть модель, пам'ять, стан і відсоток батареї. За 15 хвилин ми назвемо суму викупу. Після короткої перевірки в магазині можна одразу доплатити різницю за іншу модель.",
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
      className="border-t border-[#DDE4F0] pt-10"
    >
      <div className="pb-8">
        <div className="mb-5 flex flex-col justify-between gap-3 sm:mb-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-1">
            <h2
              id="shop-faq-heading"
              className="font-display text-3xl font-bold tracking-tight text-[#0B1220] sm:text-4xl"
            >
              Часті запитання перед покупкою
            </h2>
            <p className="text-sm leading-relaxed text-[#475569]">
              Коротко про оплату при отриманні, гарантію, перевірку техніки та Trade-In.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openTradeIn()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#EEF3FF] px-3.5 py-2 text-xs font-bold text-[#1338BE] transition-colors hover:bg-[#1338BE] hover:text-white cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Оцінити Trade-In</span>
            </button>
            <Link
              href="/shop/repair"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#F1F8DC] px-3.5 py-2 text-xs font-bold text-[#0B1220] transition-colors hover:bg-[#93C901]"
            >
              <IconRepair className="h-3.5 w-3.5" />
              <span>Запис у майстерню</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="divide-y divide-[#DDE4F0] border-t border-[#DDE4F0]">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openId === item.id;
            const buttonId = `${baseId}-btn-${item.id}`;
            const panelId = `${baseId}-panel-${item.id}`;

            return (
              <div key={item.id}>
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() =>
                      setOpenId((prev) => (prev === item.id ? null : item.id))
                    }
                    className="group flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-4 py-3.5 text-left text-sm font-semibold text-[#0B1220] transition-colors hover:text-[#1338BE] sm:text-base"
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
                          "transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
                          isOpen && "rotate-180",
                        )}
                      />
                    </span>
                  </button>
                </h3>

                  {isOpen ? (
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={buttonId}
                      className="overflow-hidden"
                    >
                      <p className="max-w-3xl pb-5 pr-8 text-sm leading-relaxed text-[#475569]">
                        {item.answer}
                      </p>
                    </div>
                  ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
