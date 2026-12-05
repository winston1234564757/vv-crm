export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import { ShopContent } from "@/app/shop/ShopContent";
import { getPublicShopCatalog } from "@/lib/data-shop";

const CATALOG_TITLE = "Каталог техніки: купити перевірені смартфони й ноутбуки";
const CATALOG_DESCRIPTION =
  "Перевірені iPhone, смартфони Android, ноутбуки та планшети з тестом 13 вузлів, реальними фото, чесним станом батареї, гарантією 3 місяці та оплатою частинами monobank.";

export const metadata: Metadata = {
  title: CATALOG_TITLE,
  description: CATALOG_DESCRIPTION,
  alternates: { canonical: "/shop/catalog" },
  openGraph: {
    title: `${CATALOG_TITLE} — МобіМаркет`,
    description: CATALOG_DESCRIPTION,
    url: "/shop/catalog",
    siteName: "МобіМаркет",
    type: "website",
    locale: "uk_UA",
  },
  twitter: {
    card: "summary_large_image",
    title: `${CATALOG_TITLE} — МобіМаркет`,
    description: CATALOG_DESCRIPTION,
  },
};

export default async function ShopCatalogPage() {
  const catalog = await getPublicShopCatalog();

  return (
    <main className="pb-14 pt-4 sm:pt-6">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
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
            Каталог техніки
          </span>
        </nav>

        <div className="mm-bezel mb-5 sm:mb-6">
          <div className="flex flex-col justify-between gap-4 rounded-[1.125rem] bg-white p-5 ring-1 ring-[#1338BE]/10 sm:flex-row sm:items-end sm:rounded-[1.1875rem] sm:p-7">
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#0B1220] sm:text-3xl lg:text-4xl">
                Каталог перевіреної техніки
              </h1>
              <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[#475569] sm:text-sm">
                Кожен пристрій протестований майстром за 13 пунктами апаратної
                діагностики, має реальні фото, перевірену ємність АКБ та гарантію від 3 місяців.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-[#0B1220]">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-[#16A34A]" strokeWidth={2.5} />
                  13 пунктів перевірки
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-[#1338BE]" strokeWidth={2.5} />
                  monobank · 6 платежів
                </span>
              </div>
            </div>

            <Link
              href="/shop/trade-in"
              className="group inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 self-start rounded-full bg-white px-4 py-2.5 text-xs font-bold text-[#1338BE] shadow-xs ring-1 ring-[#DDE4F0] transition-colors hover:bg-[#1338BE] hover:text-white sm:self-auto"
            >
              <span>Обмін у Trade-In</span>
              <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>
        </div>
      </div>

      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-8 text-sm text-[#475569] sm:px-6">
            Завантаження каталогу техніки…
          </div>
        }
      >
        <ShopContent
          devices={catalog.devices}
          accessories={catalog.accessories}
          services={catalog.services}
          defaultTab="devices"
        />
      </Suspense>
    </main>
  );
}
