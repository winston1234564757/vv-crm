import type { ReactNode } from "react";
import { ShopFooter } from "@/components/shop/ShopFooter";
import { TrackHeader } from "@/components/track/TrackHeader";
import { getPublicShopContacts } from "@/lib/data-shop";

export default async function TrackLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const contacts = await getPublicShopContacts();

  return (
    <div className="mm-storefront flex min-h-screen flex-col overflow-x-clip bg-[#F6F8FC] text-[#0B1220]">
      <TrackHeader />
      <div className="flex-1">{children}</div>
      <ShopFooter contacts={contacts} compactMobileBottom />
    </div>
  );
}
