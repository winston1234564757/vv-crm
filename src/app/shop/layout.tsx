import {getPublishedReviews} from "@/lib/data-reviews";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AnnouncementBar } from "@/components/shop/AnnouncementBar";
import { CartProvider } from "@/components/shop/CartProvider";
import { ShopMobileNav } from "@/components/shop/ShopMobileNav";
import { ShopFooter } from "@/components/shop/ShopFooter";
import { ShopHeader } from "@/components/shop/ShopHeader";
import { ShopScrollReset } from "@/components/shop/ShopScrollReset";
import { WishlistProvider } from "@/components/shop/WishlistProvider";
import {
  getPublicNavigationCategories,
  getPublicShopBanners,
  getPublicShopBundles,
  getPublicShopCatalog,
  getPublicShopContacts,
  getPublicStorefrontSettings,
} from "@/lib/data-shop";

const SHOP_TITLE = "МобіМаркет: перевірена техніка, аксесуари та ремонт";
const SHOP_DESCRIPTION =
  "Смартфони Android, ноутбуки й планшети з гарантією, аксесуари, ремонт, Trade-In та викуп у Березівці.";

export const metadata: Metadata = {
  title: {
    default: SHOP_TITLE,
    template: "%s — МобіМаркет",
  },
  description: SHOP_DESCRIPTION,
  openGraph: {
    title: SHOP_TITLE,
    description: SHOP_DESCRIPTION,
    siteName: "МобіМаркет",
    type: "website",
    locale: "uk_UA",
  },
  twitter: {
    card: "summary_large_image",
    title: SHOP_TITLE,
    description: SHOP_DESCRIPTION,
  },
};

export default async function ShopLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const [contacts, catalog, banners, bundles, settings, reviews] =
    await Promise.all([
      getPublicShopContacts(),
      getPublicShopCatalog(),
      getPublicShopBanners(),
      getPublicShopBundles(),
      getPublicStorefrontSettings(),
      getPublishedReviews(),
    ]);

  const accessoryTypes = Object.fromEntries(catalog.accessories.map(item => [item.id, item.type]));
  const navCategories = getPublicNavigationCategories(catalog);
  const topBarBanner = banners.find((b) => b.slot === "top_bar") ?? null;

  return (
    <CartProvider
      categoryLookup={accessoryTypes}
      bundles={bundles}
      freeShippingThreshold={settings.free_shipping_threshold}
    >
      <WishlistProvider>
        <ShopScrollReset />
        <div className="mm-storefront flex min-h-screen flex-col overflow-x-clip bg-[#F6F8FC] text-[#0B1220]">
          <a href="#shop-main" className="mm-skip-link">
            Перейти до вмісту
          </a>
          {topBarBanner && <AnnouncementBar
            banner={topBarBanner}
            freeShippingThreshold={settings.free_shipping_threshold}
          />}
          <ShopHeader
            shopName={contacts.shop_name}
            navCategories={navCategories}
            phone={contacts.phone || undefined}
          />
          {catalog.incomplete && (
            <div role="status" className="bg-[#EEF3FF] px-4 py-3 text-center text-sm text-[#0B1D6B]">
              Не всі дані каталогу завантажилися. Спробуйте оновити сторінку за хвилину.
            </div>
          )}
          <div id="shop-main" tabIndex={-1} className="flex-1 scroll-mt-24">{children}</div>
          <ShopFooter hasReviews={reviews.length>0} contacts={contacts} />
          <ShopMobileNav />
        </div>
      </WishlistProvider>
    </CartProvider>
  );
}
