import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/shop", "/shop/device/", "/shop/accessory/", "/track"],
      disallow: ["/admin", "/api", "/login", "/auth"],
    },
    sitemap: new URL("/sitemap.xml", getSiteUrl()).href,
  };
}
