import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeviceGallery } from "@/components/shop/DeviceGallery";
import { StorefrontTaskPage } from "@/components/shop/StorefrontTaskPage";
import { getPublicShopAccessoryById } from "@/lib/data-shop";

export const metadata: Metadata = { title: "Фотографії товару", robots: { index: false, follow: true } };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ photo?: string }> }) {
  const [{ id }, { photo }] = await Promise.all([params, searchParams]);
  const item = await getPublicShopAccessoryById(id);
  if (!item) notFound();
  const title = item.name;
  const photos = item.photo_urls;
  const requestedIndex = Number(photo) - 1;
  const initialIndex = Number.isInteger(requestedIndex) ? Math.max(0, Math.min(requestedIndex, photos.length - 1)) : 0;
  return <StorefrontTaskPage title={title} subtitle="Фотографії товару" backHref={`/shop/accessory/${id}`} backLabel="До товару" wide>
    <DeviceGallery photoUrls={photos} title={title} fallbackKind="accessory" expanded initialIndex={initialIndex} />
  </StorefrontTaskPage>;
}
