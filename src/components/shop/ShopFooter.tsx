import Link from "next/link";
import { IconCheck, IconRepair, IconTruck } from "@/components/icons";
import { MobiMarketLogo } from "@/components/shop/MobiMarketLogo";
import type { PublicShopContacts } from "@/types/shop";

function PhoneGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

interface ShopFooterProps {
  contacts: PublicShopContacts;
  compactMobileBottom?: boolean;
}

const FALLBACK_PHONE = "+380 96 795 34 88";

function buildTelHref(phone: string): string {
  const sanitized = phone.replace(/[^\d+]/g, "");
  return sanitized.length >= 6 ? `tel:${sanitized}` : `tel:+380967953488`;
}

export function ShopFooter({
  contacts,
  compactMobileBottom = false,
}: ShopFooterProps) {
  const displayPhone = contacts.phone?.trim() || FALLBACK_PHONE;
  const telHref = buildTelHref(displayPhone);
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-[#0B1D6B] text-white">
      <div
        className={`mx-auto max-w-7xl px-4 pt-12 sm:px-6 md:pb-12 md:pt-16 ${
          compactMobileBottom ? "pb-12" : "pb-24"
        }`}
      >
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Brand Anchor + Live Contacts */}
          <div className="space-y-4 md:col-span-4">
            <Link
              href="/shop"
              className="inline-flex rounded-xl transition-opacity hover:opacity-90"
            >
              <MobiMarketLogo size="lg" tone="dark" showDescriptor />
            </Link>

            <p className="max-w-xs text-sm leading-relaxed text-white/75">
              Перевірена техніка з гарантією 3 місяці, аксесуари під вашу модель,
              ремонт у власній майстерні та чесний Trade-In.
            </p>

            <div className="space-y-1.5 pt-1">
              <a
                href={telHref}
                className="inline-flex items-center gap-2 font-display text-lg font-bold text-[#93C901] transition-colors hover:text-[#A4DC0B] tabular-nums"
              >
                <PhoneGlyph size={16} />
                {displayPhone}
              </a>
              <p className="text-xs text-white/70">
                Пн – Сб: 9:00 – 18:00 · Нд — вихідний
              </p>
              {contacts.address ? (
                <p className="text-xs text-white/80">{contacts.address}</p>
              ) : null}
            </div>
          </div>

          {/* Column 1: Техніка */}
          <div className="space-y-3 md:col-span-2">
            <h2 className="font-display text-xs font-bold uppercase tracking-wider text-white/80">
              Техніка
            </h2>
            <ul className="space-y-1 text-sm text-white/90 sm:space-y-1.5">
              <li>
                <Link href="/shop/catalog" className="inline-flex min-h-[44px] items-center transition-colors hover:text-[#93C901] sm:min-h-[36px]">
                  Уся техніка
                </Link>
              </li>
              <li>
                <Link
                  href="/shop/catalog?deviceType=phone"
                  className="inline-flex min-h-[44px] items-center transition-colors hover:text-[#93C901] sm:min-h-[36px]"
                >
                  Смартфони
                </Link>
              </li>
              <li>
                <Link
                  href="/shop/catalog?deviceType=laptop"
                  className="inline-flex min-h-[44px] items-center transition-colors hover:text-[#93C901] sm:min-h-[36px]"
                >
                  Ноутбуки
                </Link>
              </li>
              <li>
                <Link
                  href="/shop/catalog?deviceType=tablet"
                  className="inline-flex min-h-[44px] items-center transition-colors hover:text-[#93C901] sm:min-h-[36px]"
                >
                  Планшети
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: Аксесуари */}
          <div className="space-y-3 md:col-span-2">
            <h2 className="font-display text-xs font-bold uppercase tracking-wider text-white/80">
              Аксесуари
            </h2>
            <ul className="space-y-1 text-sm text-white/90 sm:space-y-1.5">
              <li>
                <Link href="/shop/accessories" className="inline-flex min-h-[44px] items-center transition-colors hover:text-[#93C901] sm:min-h-[36px]">
                  Усі аксесуари
                </Link>
              </li>
              <li>
                <Link
                  href="/shop/accessories?accType=charger"
                  className="inline-flex min-h-[44px] items-center transition-colors hover:text-[#93C901] sm:min-h-[36px]"
                >
                  Зарядні пристрої
                </Link>
              </li>
              <li>
                <Link
                  href="/shop/accessories?accType=cable"
                  className="inline-flex min-h-[44px] items-center transition-colors hover:text-[#93C901] sm:min-h-[36px]"
                >
                  Кабелі
                </Link>
              </li>
              <li>
                <Link
                  href="/shop/accessories?accType=case"
                  className="inline-flex min-h-[44px] items-center transition-colors hover:text-[#93C901] sm:min-h-[36px]"
                >
                  Чохли та скло
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Сервіс & Викуп */}
          <div className="space-y-3 md:col-span-4">
            <h2 className="font-display text-xs font-bold uppercase tracking-wider text-white/80">
              Сервіс і гарантії
            </h2>
            <ul className="space-y-1 text-sm text-white/90 sm:space-y-1.5">
              <li>
                <Link href="/shop/repair" className="inline-flex min-h-[44px] items-center transition-colors hover:text-[#93C901] sm:min-h-[36px]">
                  Професійний ремонт
                </Link>
              </li>
              <li>
                <Link href="/shop/trade-in" className="inline-flex min-h-[44px] items-center transition-colors hover:text-[#93C901] sm:min-h-[36px]">
                  Викуп та обмін (Trade-In)
                </Link>
              </li>
              <li>
                <Link href="/track" className="inline-flex min-h-[44px] items-center transition-colors hover:text-[#93C901] sm:min-h-[36px]">
                  Перевірити статус замовлення / ремонту
                </Link>
              </li>
            </ul>

            <div className="mt-4 space-y-2 rounded-2xl bg-white/8 p-3.5 text-xs text-white/85">
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-[#93C901]"><IconCheck size={14} /></span>
                <span>Гарантія 3 місяці на перевірену техніку</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-[#93C901]"><IconTruck size={14} /></span>
                <span>Нова Пошта (накладений платіж) або бронь</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-[#93C901]"><IconRepair size={14} /></span>
                <span>Оплата частинами monobank на 6 платежів</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/15 pt-6 text-xs text-white/75 sm:flex-row sm:items-center">
          <p className="font-medium text-white/85">
            Ваша довіра — наша найкраща мотивація!
          </p>
          <p className="tabular-nums">
            © {currentYear} МобіМаркет · Всі права захищено
          </p>
        </div>
      </div>
    </footer>
  );
}
