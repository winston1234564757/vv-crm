import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AnnouncementBar } from "@/components/shop/AnnouncementBar";
import { CartProvider } from "@/components/shop/CartProvider";
import { MobileCartBar } from "@/components/shop/MobileCartBar";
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
  "Купити перевірені смартфони, iPhone, ноутбуки й аксесуари з гарантією 3 місяці. Тест 13 вузлів перед продажем, оплата частинами monobank на 6 платежів, ремонт у власній майстерні та обмін Trade-In.";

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
  const [contacts, catalog, banners, bundles, settings] =
    await Promise.all([
      getPublicShopContacts(),
      getPublicShopCatalog(),
      getPublicShopBanners(),
      getPublicShopBundles(),
      getPublicStorefrontSettings(),
    ]);

  const crossSellPool = catalog.accessories
    .filter((a) => a.stock > 0)
    .slice(0, 32);
  const navCategories = getPublicNavigationCategories(catalog);
  const topBarBanner = banners.find((b) => b.slot === "top_bar") ?? null;

  return (
    <CartProvider
      crossSellPool={crossSellPool}
      bundles={bundles}
      freeShippingThreshold={settings.free_shipping_threshold}
    >
      <WishlistProvider>
        <ShopScrollReset />
        <div className="mm-storefront flex min-h-screen flex-col overflow-x-clip bg-[#F6F8FC] text-[#0B1220]">
          <a href="#shop-main" className="mm-skip-link">
            Перейти до вмісту
          </a>
          <AnnouncementBar
            banner={topBarBanner}
            freeShippingThreshold={settings.free_shipping_threshold}
          />
          <ShopHeader
            shopName={contacts.shop_name}
            navCategories={navCategories}
            phone={contacts.phone || undefined}
          />
          <div id="shop-main" tabIndex={-1} className="flex-1 scroll-mt-24">{children}</div>
          <ShopFooter contacts={contacts} />
          <MobileCartBar />
        </div>
      </WishlistProvider>
    </CartProvider>
  );
}
