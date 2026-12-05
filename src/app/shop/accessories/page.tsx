export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ShopContent } from "@/app/shop/ShopContent";
import { getPublicShopCatalog } from "@/lib/data-shop";

const ACCESSORIES_TITLE =
  "Аксесуари для смартфонів: зарядки GaN, кабелі, чохли та скло";
const ACCESSORIES_DESCRIPTION =
  "Швидкі зарядки GaN, кабелі Type-C та Lightning, павербанки, чохли й захисне скло з підбором за сумісністю під ваш телефон у МобіМаркет.";

export const metadata: Metadata = {
  title: ACCESSORIES_TITLE,
  description: ACCESSORIES_DESCRIPTION,
  alternates: { canonical: "/shop/accessories" },
  openGraph: {
    title: `${ACCESSORIES_TITLE} — МобіМаркет`,
    description: ACCESSORIES_DESCRIPTION,
    url: "/shop/accessories",
    siteName: "МобіМаркет",
    type: "website",
    locale: "uk_UA",
  },
  twitter: {
    card: "summary_large_image",
    title: `${ACCESSORIES_TITLE} — МобіМаркет`,
    description: ACCESSORIES_DESCRIPTION,
  },
};

export default async function ShopAccessoriesPage() {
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
            Аксесуари
          </span>
        </nav>

        <div className="mm-bezel mb-5 sm:mb-6">
          <div className="flex flex-col justify-between gap-4 rounded-[1.125rem] bg-white p-5 sm:flex-row sm:items-end sm:rounded-[1.1875rem] sm:p-7">
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#0B1220] sm:text-3xl lg:text-4xl">
                Аксесуари під вашу модель
              </h1>
              <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[#475569] sm:text-sm">
                Зарядні блоки GaN, кабелі, чохли, павербанки та захисне скло. Обирайте фільтр за моделлю чи роз&apos;ємом, щоб точно підійшло до вашого пристрою.
              </p>
            </div>
            <Link
              href="/shop/catalog"
              className="group inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 self-start rounded-full bg-[#0B1220] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#1338BE] sm:self-auto"
            >
              <span>До каталогу техніки</span>
              <ArrowUpRight className="h-4 w-4 text-[#93C901] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>
        </div>
      </div>

      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-8 text-sm text-[#475569] sm:px-6">
            Завантаження аксесуарів…
          </div>
        }
      >
        <ShopContent
          devices={catalog.devices}
          accessories={catalog.accessories}
          services={catalog.services}
          defaultTab="accessories"
        />
      </Suspense>
    </main>
  );
}
