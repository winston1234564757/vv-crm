import type { MetadataRoute } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl().origin;
  const baseEntries: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/shop`,
      changeFrequency: "daily",
      priority: 1,
    },
    ...["catalog", "accessories", "repair", "trade-in", "contacts", "warranty", "delivery", "diagnostics", "care"].map(slug => ({
      url: baseUrl + "/shop/" + slug, changeFrequency: "weekly" as const, priority: 0.7,
    })),
    {
      url: `${baseUrl}/track`,
      changeFrequency: "weekly",
      priority: 0.6,
    },
  ];

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return baseEntries;
  }

  try {
    const supabase = createAdminClient();
    const [devicesRes, accessoriesRes] = await Promise.all([
      supabase
        .from("devices")
        .select("id, updated_at")
        .eq("is_visible", true)
        .eq("status", "in_stock")
        .order("updated_at", { ascending: false }),
      supabase
        .from("accessories")
        .select("id, updated_at")
        .eq("is_visible", true)
        .eq("status", "active")
        .order("updated_at", { ascending: false }),
    ]);

    if (devicesRes.error) {
      console.error("Error in sitemap devices query:", devicesRes.error);
    }
    if (accessoriesRes.error) {
      console.error(
        "Error in sitemap accessories query:",
        accessoriesRes.error,
      );
    }

    const deviceEntries: MetadataRoute.Sitemap = (devicesRes.data ?? []).map(
      (device) => ({
        url: `${baseUrl}/shop/device/${device.id}`,
        lastModified: device.updated_at
          ? new Date(device.updated_at)
          : undefined,
        changeFrequency: "daily",
        priority: 0.8,
      }),
    );

    const accessoryEntries: MetadataRoute.Sitemap = (
      accessoriesRes.data ?? []
    ).map((accessory) => ({
      url: `${baseUrl}/shop/accessory/${accessory.id}`,
      lastModified: accessory.updated_at
        ? new Date(accessory.updated_at)
        : undefined,
      changeFrequency: "daily",
      priority: 0.75,
    }));

    return [...baseEntries, ...deviceEntries, ...accessoryEntries];
  } catch (err) {
    console.error("Error in sitemap generation:", err);
    return baseEntries;
  }
}
