const DEFAULT_PRODUCTION_URL = "https://mobimarket-ua.vercel.app";

/**
 * Resolves the canonical public origin for Metadata `metadataBase`, OpenGraph, and canonical URLs.
 */
export function getSiteUrl(): URL {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "") ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    DEFAULT_PRODUCTION_URL;

  const normalized = raw.replace(/\/+$/, "");
  return new URL(normalized.startsWith("http") ? normalized : `https://${normalized}`);
}
