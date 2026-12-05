"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { AccessoryCard } from "@/components/shop/AccessoryCard";
import { DeviceCard } from "@/components/shop/DeviceCard";
import { cn } from "@/lib/utils/cn";
import type { PublicShopAccessory, PublicShopDevice } from "@/types/shop";

interface EditorialCuratedShelfProps {
  devices: PublicShopDevice[];
  accessories: PublicShopAccessory[];
}

type ShelfTab = "all" | "phone" | "laptop" | "accessories" | "deals";

const CONDITION_PRIORITY: Record<string, number> = {
  perfect: 4,
  good: 3,
  fair: 2,
  poor: 1,
  damaged: 0,
};

export function EditorialCuratedShelf({
  devices,
  accessories,
}: EditorialCuratedShelfProps) {
  const [tab, setTab] = useState<ShelfTab>("all");

  const inStockAccessories = useMemo(
    () => accessories.filter((a) => a.stock > 0),
    [accessories],
  );

  const discountedDevices = useMemo(
    () =>
      devices.filter(
        (d) =>
          (d.old_price !== null && d.old_price > d.price) ||
          Boolean(d.promo_badge?.trim()),
      ),
    [devices],
  );

  const counts = useMemo(() => {
    const phones = devices.filter((d) => d.type === "phone").length;
    const laptops = devices.filter((d) => d.type === "laptop").length;
    return {
      all: devices.length,
      phone: phones,
      laptop: laptops,
      accessories: inStockAccessories.length,
      deals: discountedDevices.length,
    };
  }, [devices, inStockAccessories.length, discountedDevices.length]);

  const availableTabs = useMemo(() => {
    const base: Array<{ id: ShelfTab; label: string; count: number }> = [
      { id: "all", label: "Усі хіти", count: counts.all },
      { id: "phone", label: "Смартфони", count: counts.phone },
      { id: "laptop", label: "Ноутбуки", count: counts.laptop },
      { id: "accessories", label: "Аксесуари", count: counts.accessories },
    ];
    if (counts.deals > 0) {
      base.push({ id: "deals", label: "Вигода", count: counts.deals });
    }
    return base.filter((item) => item.id === "all" || item.count > 0);
  }, [counts]);

  const picks = useMemo(() => {
    // Prioritize featured, real photos, and healthy condition grades over "damaged"
    const sortDevices = (list: PublicShopDevice[]) =>
      list.slice().sort((a, b) => {
        const aHealthy = a.condition_grade !== "damaged" ? 1 : 0;
        const bHealthy = b.condition_grade !== "damaged" ? 1 : 0;
        if (bHealthy !== aHealthy) return bHealthy - aHealthy;

        const featDiff = Number(b.is_featured) - Number(a.is_featured);
        if (featDiff !== 0) return featDiff;

        const aHasPhoto = a.photo_urls.length > 0 ? 1 : 0;
        const bHasPhoto = b.photo_urls.length > 0 ? 1 : 0;
        if (bHasPhoto !== aHasPhoto) return bHasPhoto - aHasPhoto;

        const aCond = CONDITION_PRIORITY[a.condition_grade ?? "good"] ?? 2;
        const bCond = CONDITION_PRIORITY[b.condition_grade ?? "good"] ?? 2;
        return bCond - aCond;
      });

    if (tab === "accessories") {
      const sorted = inStockAccessories.slice().sort((a, b) => {
        const featDiff = Number(b.is_featured) - Number(a.is_featured);
        if (featDiff !== 0) return featDiff;
        return (
          (b.photo_urls.length > 0 ? 1 : 0) - (a.photo_urls.length > 0 ? 1 : 0)
        );
      });
      return {
        kind: "accessories" as const,
        items: sorted.slice(0, 4),
        total: sorted.length,
        href: "/shop/accessories",
      };
    }

    if (tab === "deals" && discountedDevices.length > 0) {
      const sortedDeals = sortDevices(discountedDevices);
      return {
        kind: "devices" as const,
        items: sortedDeals.slice(0, 4),
        total: sortedDeals.length,
        href: "/shop/catalog?sale=1",
      };
    }

    const filteredDevices =
      tab === "all" || tab === "deals"
        ? sortDevices(devices)
        : sortDevices(devices.filter((d) => d.type === tab));

    return {
      kind: "devices" as const,
      items: filteredDevices.slice(0, 4),
      total: filteredDevices.length,
      href:
        tab === "all" || tab === "deals"
          ? "/shop/catalog"
          : `/shop/catalog?deviceType=${encodeURIComponent(tab)}`,
    };
  }, [tab, devices, inStockAccessories, discountedDevices]);

  return (
    <section
      aria-labelledby="curated-shelf-heading"
      className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16"
    >
      <div className="mb-7 flex items-start justify-between gap-4 sm:items-end">
        <div className="max-w-xl">
          <h2
            id="curated-shelf-heading"
            className="font-display text-3xl font-bold tracking-tight text-[#0B1220] sm:text-4xl"
          >
            Топ-вибір тижня
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            Актуальні позиції в наявності — готові до броні або відправки
            сьогодні.
          </p>
        </div>
        <Link
          href={picks.href}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[#1338BE] transition-colors hover:bg-[#EEF3FF]"
        >
          <span>Усі ({picks.total})</span>
          <ArrowUpRight size={18} aria-hidden="true" />
        </Link>
      </div>
      <div
        role="group"
        aria-label="Фільтр топ-вибору"
        className="mb-6 flex gap-5 overflow-x-auto border-b border-[#DDE4F0] [scrollbar-width:thin] sm:gap-7"
      >
        {availableTabs.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
            className={cn(
              "inline-flex min-h-12 shrink-0 cursor-pointer items-center gap-2 border-b-2 px-1 pb-2 text-sm font-semibold transition-colors",
              tab === item.id
                ? "border-[#1338BE] text-[#1338BE]"
                : "border-transparent text-[#475569] hover:border-[#A5B2C9] hover:text-[#0B1220]",
            )}
          >
            {item.label}
            <span className="text-xs font-normal tabular-nums">
              {item.count}
            </span>
          </button>
        ))}
      </div>
      {picks.items.length > 0 ? (
        <div
          className="grid grid-cols-2 items-stretch gap-3 sm:gap-5 lg:grid-cols-4"
          aria-live="polite"
          aria-atomic="false"
        >
          {picks.kind === "devices"
            ? picks.items.map((device) => (
                <DeviceCard key={device.id} device={device} />
              ))
            : picks.items.map((accessory) => (
                <AccessoryCard key={accessory.id} accessory={accessory} />
              ))}
        </div>
      ) : (
        <div
          className="rounded-xl border border-[#DDE4F0] py-12 text-center text-sm text-[#475569]"
          role="status"
        >
          У цій категорії поки немає товарів. Перегляньте інший розділ.
        </div>
      )}
    </section>
  );
}
