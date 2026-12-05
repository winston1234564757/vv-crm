export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";

const HOME_TITLE = "МобіМаркет: перевірена техніка, аксесуари та ремонт";
const HOME_DESCRIPTION =
  "Купити перевірені смартфони, iPhone, ноутбуки й аксесуари з гарантією 3 місяці. Тест 13 вузлів, оплата частинами monobank, власна майстерня та обмін Trade-In.";

export const metadata: Metadata = {
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  alternates: { canonical: "/shop" },
  openGraph: {
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    url: "/shop",
    siteName: "МобіМаркет",
    type: "website",
    locale: "uk_UA",
  },
  twitter: {
    card: "summary_large_image",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
  },
};
import { IconCheck, IconTruck } from "@/components/icons";
import { BentoEcosystem } from "@/components/shop/BentoEcosystem";
import { EditorialCuratedShelf } from "@/components/shop/EditorialCuratedShelf";
import { HeroBannerCarousel } from "@/components/shop/HeroBannerCarousel";
import { PromoBannerCard } from "@/components/shop/PromoBannerCard";
import { RecentlyViewedShelf } from "@/components/shop/RecentlyViewedShelf";
import { RevealSection } from "@/components/shop/RevealSection";
import { ShopFaq } from "@/components/shop/ShopFaq";
import { TrustStandards } from "@/components/shop/TrustStandards";
import {
  getPublicShopBanners,
  getPublicShopCatalog,
  getPublicShopContacts,
  getPublicStorefrontSettings,
} from "@/lib/data-shop";
import { uah } from "@/lib/utils/money";

export default async function ShopPage() {
  const [catalog, banners, contacts, settings] = await Promise.all([
    getPublicShopCatalog(),
    getPublicShopBanners(),
    getPublicShopContacts(),
    getPublicStorefrontSettings(),
  ]);

  const inlineBanner =
    banners.find((banner) => banner.slot === "catalog_inline") ?? null;

  const healthyDevices = catalog.devices.filter(
    (d) => d.condition_grade !== "damaged" && d.condition_grade !== "poor",
  );
  const featuredDevice =
    healthyDevices.find((d) => d.is_featured) ??
    healthyDevices[0] ??
    catalog.devices[0] ??
    null;
  const sampleInstallmentPrice =
    featuredDevice && featuredDevice.price >= 6000
      ? featuredDevice.price
      : 18000;
  const sampleMonthlyPayment = Math.ceil(sampleInstallmentPrice / 6);

  return (
    <main className="pb-14">
      {/* 1. Main storefront */}
      <HeroBannerCarousel
        banners={banners}
        shopName={contacts.shop_name}
        inStockCount={
          catalog.devices.length +
          catalog.accessories.filter((a) => a.stock > 0).length
        }
        serviceCount={catalog.services.length}
        keepDefaultSlides={settings.keep_default_hero_slides}
      />

      {/* 2. Featured products */}
      <RevealSection>
        <EditorialCuratedShelf
          devices={catalog.devices}
          accessories={catalog.accessories}
        />
      </RevealSection>

      {/* 3. Shop categories and services */}
      <RevealSection>
        <BentoEcosystem
          devicesCount={catalog.devices.length}
          accessoriesCount={catalog.accessories.filter((a) => a.stock > 0).length}
        />
      </RevealSection>

      {/* 4. Installment and bundle information */}
      <RevealSection>
        <section className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:py-6">
          {inlineBanner ? (
            <PromoBannerCard banner={inlineBanner} variant="inline" />
          ) : (
            <div className="mm-bezel">
              <div className="flex flex-col items-start justify-between gap-5 rounded-[1.125rem] bg-[#EEF3FF] p-6 sm:rounded-[1.1875rem] sm:p-8 lg:flex-row lg:items-center">
                <div className="max-w-2xl">
                  <div className="inline-flex items-center gap-2 rounded-full bg-[#93C901] px-3 py-1 text-xs font-extrabold text-[#0B1220] tabular-nums">
                    <span>0% комісії · 6 платежів</span>
                  </div>
                  <h2 className="mt-3 font-display text-xl font-bold text-[#0B1220] sm:text-2xl">
                    Оплата частинами monobank та вигода на комплекти
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                    Розділіть вартість смартфона чи ноутбука на 6 рівних платежів
                    без переплат (наприклад, {uah(sampleInstallmentPrice)} це{" "}
                    <strong className="font-bold text-[#0B1220] tabular-nums">
                      {uah(sampleMonthlyPayment)}/міс
                    </strong>
                    ). Якщо берете пристрій разом із зарядкою, склом чи чохлом,
                    спрацює автоматична знижка на комплект.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-4 text-xs font-semibold text-[#0B1220]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="text-[#16A34A]">
                        <IconCheck size={14} />
                      </span>
                      Гарантія магазину від 3 місяців
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="text-[#1338BE]">
                        <IconTruck size={14} />
                      </span>
                      Нова Пошта (огляд перед оплатою)
                    </span>
                  </div>
                </div>

                <Link
                  href="/shop/catalog"
                  className="mm-btn-pill shrink-0 text-sm"
                >
                  <span>Обрати пристрій</span>
                  <span className="mm-btn-pill-arrow" aria-hidden="true">
                    ↗
                  </span>
                </Link>
              </div>
            </div>
          )}
        </section>
      </RevealSection>

      {/* 5. Recently Viewed History Shelf (automatically hidden when empty) */}
      <RevealSection>
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <RecentlyViewedShelf
            devices={catalog.devices}
            accessories={catalog.accessories}
          />
        </div>
      </RevealSection>

      {/* 6. Trust Standards & 13-Point Hardware Diagnostic Protocol */}
      <RevealSection>
        <TrustStandards />
      </RevealSection>

      {/* 7. Buyer questions */}
      <RevealSection className="mx-auto max-w-7xl px-4 pt-2 sm:px-6">
        <ShopFaq />
      </RevealSection>
    </main>
  );
}
