import type { Metadata } from "next";
import { publicRepairModels } from "@/lib/data-repair-models";
import { ServiceBookingForm } from "@/components/shop/ServiceBookingForm";
import { getPublicShopCatalog } from "@/lib/data-shop";

export const metadata: Metadata = { title: "Запис на ремонт", robots: { index: false, follow: true } };

export default async function Page({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const [{ service }, catalog, extraModels] = await Promise.all([searchParams, getPublicShopCatalog(),publicRepairModels()]);
  return <ServiceBookingForm extraModels={extraModels} services={catalog.services} serviceId={typeof service === "string" ? service : undefined} />;
}
