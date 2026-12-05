import Link from "next/link";
import { Phone, SearchX, Send } from "lucide-react";
import { getPublicShopContacts } from "@/lib/data-shop";

function buildContactHrefs(rawPhone: string): { telHref: string; tgHref: string } {
  const cleanPhone = rawPhone.trim();
  const sanitized = cleanPhone.replace(/[^\d+]/g, "");
  const telHref = sanitized.length >= 6 ? `tel:${sanitized}` : "tel:+380967953488";

  let tgHref = "";
  if (cleanPhone.startsWith("@")) {
    tgHref = `https://t.me/${cleanPhone.substring(1)}`;
  } else if (cleanPhone.includes("t.me/")) {
    tgHref = cleanPhone.startsWith("http") ? cleanPhone : `https://${cleanPhone}`;
  } else {
    tgHref = `tg://resolve?phone=${cleanPhone.replace(/[^\d]/g, "")}`;
  }

  return { telHref, tgHref };
}

export default async function TrackNotFound() {
  const contacts = await getPublicShopContacts();
  const { telHref, tgHref } = buildContactHrefs(contacts.phone);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-col items-center justify-center px-4 py-12 sm:py-16">
      <div className="w-full space-y-6 rounded-[2rem] border border-[#DDE4F0] bg-white p-7 text-center sm:p-8">
        <div className="flex justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#DC2626]">
            <SearchX className="h-7 w-7" />
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-xl font-bold tracking-tight text-[#0B1220] text-balance sm:text-2xl">
            Заявку не знайдено
          </h1>
          <p className="text-sm leading-relaxed text-[#475569]">
            Ми не знайшли ремонт або замовлення за вказаними даними. Перевірте
            номер квитанції (напр. 0146), номер телефону або секретний код
            замовлення та спробуйте ще раз.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <Link
            href="/track"
            className="btn-press flex h-11 w-full items-center justify-center rounded-full bg-[#1338BE] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0B5FFF]"
          >
            Спробувати інший пошук
          </Link>
          <Link
            href="/shop"
            className="flex h-11 w-full items-center justify-center rounded-full border border-[#DDE4F0] bg-[#F6F8FC] px-5 text-sm font-semibold text-[#0B1220] transition-colors hover:bg-[#EDF1FA]"
          >
            Перейти у вітрину магазину
          </Link>
        </div>

        <div className="border-t border-[#E6ECF5] pt-5">
          <p className="mb-3 text-xs font-medium text-[#475569]">
            Потрібна допомога з пошуком заявки?
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <a
              href={telHref}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#DDE4F0] bg-white px-4 text-xs font-semibold text-[#0B1220] transition-colors hover:bg-[#EDF1FA]"
            >
              <Phone className="h-3.5 w-3.5 text-[#1338BE]" />
              <span>Зателефонувати</span>
            </a>
            <a
              href={tgHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#DDE4F0] bg-white px-4 text-xs font-semibold text-[#0B1220] transition-colors hover:bg-[#EDF1FA]"
            >
              <Send className="h-3.5 w-3.5 text-[#1338BE]" />
              <span>Написати в Telegram</span>
            </a>
          </div>
        </div>
      </div>
    </main>
  );
}
