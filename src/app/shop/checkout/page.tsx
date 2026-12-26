import type { Metadata } from "next";
import { CheckoutForm } from "@/components/shop/CheckoutForm";

import { getPublicShopDeviceById, getPublicShopAccessoryById } from "@/lib/data-shop";
import { resolveCheckout } from "@/lib/shop-quick-buy";

export const metadata: Metadata = { title: "Оформлення замовлення", robots: { index: false, follow: true } };

export default async function Page({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const selection = await resolveCheckout(params, {
    device: getPublicShopDeviceById,
    accessory: getPublicShopAccessoryById,
  });
  return <CheckoutForm key={JSON.stringify([params.buy, params.id, params.qty, params.extra])} selection={selection} />;
}
