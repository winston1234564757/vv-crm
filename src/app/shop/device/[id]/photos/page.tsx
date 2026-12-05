import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeviceGallery } from "@/components/shop/DeviceGallery";
import { StorefrontTaskPage } from "@/components/shop/StorefrontTaskPage";
import { getPublicShopDeviceById, getPublicShopDeviceDiagnostic } from "@/lib/data-shop";

export const metadata: Metadata = { title: "Фотографії товару", robots: { index: false, follow: true } };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ photo?: string }> }) {
  const [{ id }, { photo }] = await Promise.all([params, searchParams]);
  const item = await getPublicShopDeviceById(id);
  if (!item) notFound();
  const title = [item.brand, item.model].filter(Boolean).join(" ");
  const diagnostic = await getPublicShopDeviceDiagnostic(item.id);
  const photos = [...item.photo_urls];
  if (diagnostic?.certificate_url && !photos.includes(diagnostic.certificate_url)) photos.push(diagnostic.certificate_url);
  const requestedIndex = Number(photo) - 1;
  const initialIndex = Number.isInteger(requestedIndex) ? Math.max(0, Math.min(requestedIndex, photos.length - 1)) : 0;
  return <StorefrontTaskPage title={title} subtitle="Фотографії товару" backHref={`/shop/device/${id}`} backLabel="До товару" wide>
    <DeviceGallery photoUrls={photos} title={title} fallbackKind="device" expanded initialIndex={initialIndex} />
  </StorefrontTaskPage>;
}
