import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");

  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/shop", "/shop/device/", "/shop/accessory/", "/track"],
      disallow: ["/admin", "/api", "/login", "/auth"],
    },
    ...(appUrl ? { sitemap: `${appUrl}/sitemap.xml` } : {}),
  };
}
