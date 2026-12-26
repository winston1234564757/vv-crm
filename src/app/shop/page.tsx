import { getPublishedReviews } from "@/lib/data-reviews";
import { ReviewStories } from "@/components/shop/ReviewStories";
export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { upgradeLaunchCampaigns } from "@/lib/shop-legacy-campaigns";
import { resolveShopHeroBanners } from "@/lib/shop-hero-presets";
import styles from "@/components/shop/StorefrontHome.module.css";

const HOME_TITLE = "МобіМаркет: перевірена техніка, аксесуари та ремонт";
const HOME_DESCRIPTION =
  "Смартфони Android, ноутбуки й планшети з гарантією, аксесуари, ремонт, Trade-In та викуп у Березівці.";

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
  getPublicStorefrontSettings,
} from "@/lib/data-shop";

export default async function ShopPage() {
  const [catalog, banners, settings,reviews] = await Promise.all([
    getPublicShopCatalog(),
    getPublicShopBanners(),
    getPublicStorefrontSettings(),
    getPublishedReviews(),
  ]);

  const slides = resolveShopHeroBanners(
    upgradeLaunchCampaigns(banners),
    settings.keep_default_hero_slides,
  );
  const inlineBanner =
    banners.find((banner) => banner.slot === "catalog_inline") ?? null;

  return (
    <main className={styles.home}>
      <h1 className="sr-only">{HOME_TITLE}</h1>
      <HeroBannerCarousel slides={slides} />
      {(!catalog.incomplete || catalog.devices.length > 0 || catalog.accessories.some((item) => item.stock > 0)) && (
        <EditorialCuratedShelf devices={catalog.devices} accessories={catalog.accessories} />
      )}

      <RevealSection>
        <BentoEcosystem
          devicesCount={catalog.devices.length}
          brands={Array.from(new Set(catalog.devices.filter(d => d.status === "in_stock").map(d => d.brand).filter((b): b is string => Boolean(b)))).slice(0, 3)}
          accessoriesTotal={catalog.accessories.length}
          accessoriesCount={catalog.accessories.filter((a) => a.stock > 0).length}
        />
      </RevealSection>

      {inlineBanner && (
        <RevealSection className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          <PromoBannerCard banner={inlineBanner} variant="inline" />
        </RevealSection>
      )}

      <RevealSection>
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <RecentlyViewedShelf
            devices={catalog.devices}
            accessories={catalog.accessories}
          />
        </div>
      </RevealSection>

      {reviews.length>0 && <ReviewStories rows={reviews.slice(0,5)} compact />}
      <RevealSection>
        <TrustStandards />
      </RevealSection>

      <RevealSection className="mx-auto max-w-7xl px-4 sm:px-6">
        <ShopFaq />
      </RevealSection>
    </main>
  );
}
