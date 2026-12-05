"use client";

import { useEffect } from "react";
import { recordRecentlyViewed } from "@/lib/shop-recent";

interface RecentlyViewedTrackerProps {
  itemType: "device" | "accessory";
  itemId: string;
}

/**
 * Records a storefront item view in client-side recently viewed history on mount.
 */
export function RecentlyViewedTracker({
  itemType,
  itemId,
}: RecentlyViewedTrackerProps) {
  useEffect(() => {
    recordRecentlyViewed(itemType, itemId);
  }, [itemType, itemId]);

  return null;
}
