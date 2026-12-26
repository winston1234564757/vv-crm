export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { Suspense } from "react";
import { ShopContent } from "@/app/shop/ShopContent";
import { getPublicShopCatalog } from "@/lib/data-shop";

const CATALOG_TITLE = "Каталог техніки: купити перевірені смартфони й ноутбуки";
const CATALOG_DESCRIPTION =
  "Смартфони Android, iPhone, ноутбуки й планшети. Фото, стан, характеристики та гарантія на кожен пристрій.";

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
    <main className="pb-10 pt-1 md:pt-6">
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-8 text-sm text-[#475569] sm:px-6">
            Завантаження каталогу техніки…
          </div>
        }
      >
        <ShopContent
          incomplete={catalog.incomplete}
          devices={catalog.devices}
          accessories={catalog.accessories}
          services={catalog.services}
          defaultTab="devices"
        />
      </Suspense>
    </main>
  );
}
