import { revalidatePath, revalidateTag } from "next/cache";

export const SHOP_CACHE_TAGS = {
  catalog: "shop-catalog",
  promo: "shop-promo",
  settings: "shop-settings",
} as const;

export type ShopCacheTagKey = keyof typeof SHOP_CACHE_TAGS;

/**
 * Invalidates public storefront data caches by tag and revalidates all `/shop` routes.
 * Uses Next.js 16 two-argument `revalidateTag(tag, { expire: 0 })` for immediate expiration.
 */
export function invalidateShopCache(
  tags: ReadonlyArray<ShopCacheTagKey> = ["catalog"],
): void {
  const uniqueTags = Array.from(new Set(tags));
  for (const tagKey of uniqueTags) {
    revalidateTag(SHOP_CACHE_TAGS[tagKey], { expire: 0 });
  }

  revalidatePath("/shop");
  revalidatePath("/shop", "layout");
  revalidatePath("/shop/device/[id]", "page");
  revalidatePath("/shop/accessory/[id]", "page");
}
