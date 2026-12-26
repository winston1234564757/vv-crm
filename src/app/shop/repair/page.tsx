export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { publicRepairModels } from "@/lib/data-repair-models";
import { RepairPageClient } from "@/components/shop/RepairPageClient";
import { getPublicShopCatalog, getPublicShopContacts } from "@/lib/data-shop";

const REPAIR_TITLE = "Ремонт смартфонів, ноутбуків і планшетів: ціна онлайн";
const REPAIR_DESCRIPTION =
  "Ремонт Samsung, Redmi, iPhone, ноутбуків і планшетів у майстерні МобіМаркет. Калькулятор вартості за моделлю з вибором класу запчастин, онлайн-запис та відстеження статусу в /track.";

export const metadata: Metadata = {
  title: REPAIR_TITLE,
  description: REPAIR_DESCRIPTION,
  alternates: { canonical: "/shop/repair" },
  openGraph: {
    title: `${REPAIR_TITLE} — МобіМаркет`,
    description: REPAIR_DESCRIPTION,
    url: "/shop/repair",
    siteName: "МобіМаркет",
    type: "website",
    locale: "uk_UA",
  },
  twitter: {
    card: "summary_large_image",
    title: `${REPAIR_TITLE} — МобіМаркет`,
    description: REPAIR_DESCRIPTION,
  },
};

export default async function ShopRepairPage() {
  const [catalog, contacts, extraModels] = await Promise.all([
    getPublicShopCatalog(),
    getPublicShopContacts(), publicRepairModels(),
  ]);

  return (
    <RepairPageClient extraModels={extraModels}
      services={catalog.services}
      phone={contacts.phone}
    />
  );
}
