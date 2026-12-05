"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  MerchandisingShelf,
  type MerchandisingItem,
} from "@/components/shop/MerchandisingShelf";
import {
  getRecentlyViewedServerSnapshot,
  getRecentlyViewedSnapshot,
  subscribeRecentlyViewed,
} from "@/lib/shop-recent";
import type { PublicShopAccessory, PublicShopDevice } from "@/types/shop";

const MAX_RECENT_DISPLAY = 4;

interface RecentlyViewedShelfProps {
  devices: PublicShopDevice[];
  accessories: PublicShopAccessory[];
}

/**
 * Displays up to 4 live recently viewed devices/accessories from localStorage.
 * Automatically filters out sold or inactive items and renders nothing if 0 match.
 */
export function RecentlyViewedShelf({
  devices,
  accessories,
}: RecentlyViewedShelfProps) {
  const recentEntries = useSyncExternalStore(
    subscribeRecentlyViewed,
    getRecentlyViewedSnapshot,
    getRecentlyViewedServerSnapshot,
  );

  const deviceById = useMemo(
    () => new Map(devices.map((device) => [device.id, device])),
    [devices],
  );
  const accessoryById = useMemo(
    () => new Map(accessories.map((accessory) => [accessory.id, accessory])),
    [accessories],
  );

  const matchedItems = useMemo(() => {
    const resolved: MerchandisingItem[] = [];

    for (const entry of recentEntries) {
      if (resolved.length >= MAX_RECENT_DISPLAY) break;

      if (entry.item_type === "device") {
        const device = deviceById.get(entry.item_id);
        if (device) {
          resolved.push({ kind: "device", item: device });
        }
      } else if (entry.item_type === "accessory") {
        const accessory = accessoryById.get(entry.item_id);
        if (accessory) {
          resolved.push({ kind: "accessory", item: accessory });
        }
      }
    }

    return resolved;
  }, [accessoryById, deviceById, recentEntries]);

  if (matchedItems.length === 0) {
    return null;
  }

  return (
    <MerchandisingShelf
      headingId="shelf-recently-viewed"
      title="Ви нещодавно переглядали"
      subtitle="Актуальні позиції з вашої історії переглядів"
      items={matchedItems}
    />
  );
}
