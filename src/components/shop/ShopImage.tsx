"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";
import { MobiMarketLogo } from "./MobiMarketLogo";

function isPublicShopMedia(src: string): boolean {
  try {
    const url = new URL(src);
    return (
      url.protocol === "https:" &&
      url.hostname.endsWith(".supabase.co") &&
      url.pathname.startsWith("/storage/v1/object/public/")
    );
  } catch {
    return false;
  }
}

/** Keep public product photos visible when the image optimizer is unavailable. */
export function ShopImage({
  src,
  alt,
  onError,
  onLoad,
  showLoadingMark = false,
  unoptimized,
  ...props
}: ImageProps & { showLoadingMark?: boolean }) {
  const [loaded, setLoaded] = useState<string | null>(null);
  const [directSource, setDirectSource] = useState<string | null>(null);
  const source = typeof src === "string" ? src : "";
  // The local optimizer may reject public storage URLs before the browser
  // can render the first frame. Production still serves responsive sizes.
  const useOriginal = unoptimized || directSource === source ||
    (process.env.NODE_ENV === "development" && isPublicShopMedia(source));

  const photo = (
    <Image
      {...props}
      src={src}
      alt={alt}
      unoptimized={useOriginal}
      onLoad={showLoadingMark ? event => {
        setLoaded(source);
        onLoad?.(event);
      } : onLoad}
      onError={(event) => {
        if (!useOriginal && isPublicShopMedia(source)) {
          setDirectSource(source);
          return;
        }
        if (showLoadingMark) setLoaded(source);
        onError?.(event);
      }}
    />
  );
  if (!showLoadingMark || !source) return photo;
  return (
    <>
      {loaded !== source && (
        <span aria-hidden="true" data-photo-loading
          className="pointer-events-none absolute inset-0 grid place-items-center bg-[#f1f5ff]">
          <MobiMarketLogo showWordmark={false} size="sm" className="opacity-65 motion-safe:animate-pulse" />
        </span>
      )}
      {photo}
    </>
  );
}
