"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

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
  unoptimized,
  ...props
}: ImageProps) {
  const [directSource, setDirectSource] = useState<string | null>(null);
  const source = typeof src === "string" ? src : "";
  const useOriginal = unoptimized || directSource === source;

  return (
    <Image
      {...props}
      src={src}
      alt={alt}
      unoptimized={useOriginal}
      onError={(event) => {
        if (!useOriginal && isPublicShopMedia(source)) {
          setDirectSource(source);
          return;
        }
        onError?.(event);
      }}
    />
  );
}
