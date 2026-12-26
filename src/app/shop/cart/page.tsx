import { getPublicShopCatalog } from "@/lib/data-shop";
import type { Metadata } from "next";
import { CartPageContent } from "@/components/shop/CartPageContent";

export const metadata: Metadata = { title: "Кошик", robots: { index: false, follow: true } };

export default async function Page() {
  const { accessories, devices, incomplete } = await getPublicShopCatalog();
  const profiles = devices.map(({ id, price, type, brand, model, screen_size, charging_port, max_charging_watts, status }) =>
    ({ id, price, type, brand, model, screen_size, charging_port, max_charging_watts, status }));
  return <CartPageContent incomplete={incomplete} crossSellPool={accessories.filter(item => item.stock > 0)} profiles={profiles} />;
}
