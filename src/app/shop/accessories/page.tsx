export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { Suspense } from "react";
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
    <main className="pb-10 pt-1 md:pt-6">
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-8 text-sm text-[#475569] sm:px-6">
            Завантаження аксесуарів…
          </div>
        }
      >
        <ShopContent
          incomplete={catalog.incomplete}
          devices={catalog.devices}
          accessories={catalog.accessories}
          services={catalog.services}
          defaultTab="accessories"
        />
      </Suspense>
    </main>
  );
}
