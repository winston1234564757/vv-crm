"use client";

import { useRef, useState, type TouchEvent } from "react";
import { ShopImage as Image } from "@/components/shop/ShopImage";
import Link from "next/link";
import { IconCheck, IconDevice, IconPurchase } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { HeartGlyph } from "@/components/shop/HeartGlyph";
import { useWishlist } from "@/components/shop/WishlistProvider";
import { deviceCondition, deviceType, labelOf } from "@/lib/domain-labels";
import { computeDiscountPercent } from "@/lib/shop-pricing";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import type { PublicShopDevice } from "@/types/shop";

const SHORT_CONDITION_BADGE: Record<string, { short: string; word: string }> = {
  perfect: { short: "Grade A", word: "Ідеальний" },
  good: { short: "Grade B", word: "Хороший" },
  fair: { short: "Grade C", word: "Середній" },
  poor: { short: "Grade D", word: "Зі слідами" },
  damaged: { short: "Під ремонт", word: "Під ремонт" },
};

interface DeviceCardProps {
  device: PublicShopDevice;
}

export function DeviceCard({ device }: DeviceCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [photoIdx, setPhotoIdx] = useState(0);
  const touchStartXRef = useRef<number | null>(null);
  const { items, hydrated, addDevice, openCart } = useCart();
  const { isSaved, toggleItem } = useWishlist();

  const title =
    [device.brand, device.model].filter(Boolean).join(" ").trim() ||
    labelOf(deviceType, device.type).label;
  const href = `/shop/device/${device.id}`;
  const photos = device.photo_urls.slice(0, 4);
  const activePhoto = photos[photoIdx] ?? photos[0] ?? null;
  const saved = isSaved(device.id);

  const isInCart =
    hydrated &&
    items.some(
      (item) => item.item_type === "device" && item.item_id === device.id,
    );

  const conditionSpec = device.condition_grade
    ? labelOf(deviceCondition, device.condition_grade)
    : null;
  const shortCondition = device.condition_grade
    ? SHORT_CONDITION_BADGE[device.condition_grade] ?? {
        short: conditionSpec?.label ?? "",
        word: conditionSpec?.label ?? "",
      }
    : null;
  const typeLabel = labelOf(deviceType, device.type).label;
  const discountPercent = computeDiscountPercent(device.price, device.old_price);
  const hasDiscount =
    device.old_price !== null && device.old_price > device.price;
  const promoBadge = device.promo_badge?.trim() || null;
  const monthlyPayment = Math.ceil(device.price / 6);

  const specChips: string[] = [];
  if (device.storage) specChips.push(device.storage);
  if (device.battery_health !== null) specChips.push(`АКБ ${device.battery_health}%`);
  if (device.warranty_months > 0) {
    specChips.push(
      `${device.warranty_months} ${pluralUk(device.warranty_months, "міс.", "міс.", "міс.")} гар.`,
    );
  }

  const handleToggleWishlist = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    toggleItem({
      id: device.id,
      kind: "device",
      title,
      price: device.price,
      photoUrl: device.photo_urls[0] ?? null,
      href,
      subtitle: specChips.join(" · ") || typeLabel,
    });
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (photos.length <= 1) return;
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (photos.length <= 1 || touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? null;
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (endX === null) return;
    const delta = endX - startX;
    if (Math.abs(delta) >= 36) {
      setPhotoIdx((prev) =>
        delta < 0
          ? (prev + 1) % photos.length
          : (prev - 1 + photos.length) % photos.length,
      );
    }
  };

  return (
    <article className="mm-bezel mm-product-card group flex h-full min-w-0 flex-col">
      <div className="mm-bezel-core flex h-full flex-col overflow-hidden p-2 sm:p-3">
        {/* Large Edge-to-Edge Media Stage: Portrait 4:5 on mobile, Square on desktop */}
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative aspect-[4/5] w-full overflow-hidden rounded-lg bg-[#F1F3F6] sm:aspect-[4/5]"
        >
          <Link href={href} className="relative block h-full w-full">
            {activePhoto && !imgFailed ? (
              <Image
                src={activePhoto}
                alt={title}
                fill
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                onError={() => setImgFailed(true)}
              />
            ) : (
              <div className="relative flex h-full w-full flex-col items-center justify-center gap-2.5 overflow-hidden bg-[#F1F3F6] px-3 pb-4 pt-9 text-center">
                <span className="relative flex h-14 w-14 items-center justify-center rounded-xl text-[#64748B] sm:h-16 sm:w-16">
                  <IconDevice size={28} />
                </span>
                <div className="relative space-y-0.5">
                  <p className="text-xs font-bold text-[#0B1220]">
                    {device.brand || typeLabel}
                  </p>
                  <p className="text-[11px] font-medium text-[#475569]">
                    {device.storage ? `${typeLabel} · ${device.storage}` : typeLabel}
                  </p>
                </div>
              </div>
            )}
          </Link>

          {/* Compact Corner Badge — never collides with the top-right heart */}
          {discountPercent > 0 ? (
            <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-[#93C901] px-2.5 py-1 text-[11px] font-extrabold leading-none text-[#0B1220] tabular-nums shadow-xs sm:left-2.5 sm:top-2.5 sm:text-xs">
              -{discountPercent}%
            </span>
          ) : promoBadge ? (
            <span className="pointer-events-none absolute left-2 top-2 max-w-[calc(100%-3.5rem)] truncate rounded-full bg-[#93C901] px-2.5 py-1 text-[11px] font-bold leading-none text-[#0B1220] shadow-xs sm:left-2.5 sm:top-2.5 sm:text-xs">
              {promoBadge}
            </span>
          ) : shortCondition ? (
            <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold leading-none text-[#0B1220] shadow-xs sm:left-2.5 sm:top-2.5 sm:text-xs">
              <span className="sm:hidden">{shortCondition.short}</span>
              <span className="hidden sm:inline">{conditionSpec?.label}</span>
            </span>
          ) : null}

          {/* Sleek Wishlist Button: 34px visual circle with 48px invisible hit-area expansion */}
          <button
            type="button"
            onClick={handleToggleWishlist}
            aria-label={saved ? `Прибрати ${title} з обраного` : `Додати ${title} в обране`}
            aria-pressed={saved}
            className={cn(
              "absolute right-2 top-2 inline-flex h-8.5 w-8.5 items-center justify-center rounded-full transition-[transform,background-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-95 cursor-pointer after:absolute after:-inset-2 after:content-[''] sm:right-2.5 sm:top-2.5 sm:h-9.5 sm:w-9.5",
              saved
                ? "bg-[#1338BE] text-[#93C901] shadow-md"
                : "bg-white/90 text-[#0B1220] shadow-xs hover:bg-white hover:text-[#1338BE]",
            )}
          >
            <HeartGlyph filled={saved} size={16} />
          </button>

          {/* Multi-photo Indicator (Swipe counter badge on mobile, interactive dots on >= sm) */}
          {photos.length > 1 && !imgFailed ? (
            <>
              <div className="absolute inset-x-0 bottom-1 flex justify-center" role="group" aria-label={`Фото ${title}`}>
                {photos.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setPhotoIdx(idx);
                    }}
                    aria-label={`Фото ${idx + 1}`}
                    aria-pressed={idx === photoIdx}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md"
                  >
                    <span aria-hidden="true" className={cn("h-1.5 rounded-full ring-1 ring-black/15 transition-[width,background-color]", idx === photoIdx ? "w-5 bg-[#1338BE]" : "w-1.5 bg-white")} />
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </div>

        {/* Body */}
        <div className="flex flex-1 flex-col px-1.5 pb-1.5 pt-2.5 sm:px-1 sm:pb-1 sm:pt-3.5">
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-medium text-[#475569] sm:text-xs">
            <span className="truncate">
              {typeLabel}
              {shortCondition ? (
                <span className="text-[#1338BE] sm:hidden">
                  {" "}
                  · {shortCondition.word}
                </span>
              ) : null}
            </span>
            {device.color ? <span className="truncate">{device.color}</span> : null}
          </div>

          <Link
            href={href}
            className="mt-1 line-clamp-2 font-display text-[15px] font-bold leading-snug text-[#0B1220] transition-colors group-hover:text-[#1338BE] sm:mt-1.5 sm:text-[17px]"
          >
            {title}
          </Link>

          {specChips.length > 0 ? (
            <p className="mt-1 min-h-8 text-xs font-medium leading-relaxed text-[#475569] tabular-nums sm:mt-1.5 sm:text-[13px]">
              {specChips.join(" · ")}
            </p>
          ) : null}

          {/* Price + Monobank + Buy Action */}
          <div className="mt-auto flex flex-col items-stretch gap-2.5 pt-3 xl:flex-row xl:items-end xl:justify-between xl:gap-2 sm:pt-4">
            <div className="min-w-0">
              {hasDiscount && device.old_price !== null ? (
                <div className="text-[11px] font-medium text-[#64748B] line-through tabular-nums sm:text-xs">
                  {uah(device.old_price)}
                </div>
              ) : null}
              <div className="font-display text-lg font-bold tracking-tight text-[#0B1220] tabular-nums sm:text-xl">
                {uah(device.price)}
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-[#475569] tabular-nums sm:text-xs">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#93C901]" />
                <span className="truncate">
                  mono · {uah(monthlyPayment)} × 6 міс
                </span>
              </div>
            </div>

            {isInCart ? (
              <button
                type="button"
                onClick={openCart}
                className="inline-flex h-11 min-w-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#F1F8DC] px-3.5 text-[13px] font-bold text-[#0B1220] ring-1 ring-[#93C901]/40 transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#93C901] active:scale-[0.97] cursor-pointer sm:h-11 xl:w-auto sm:px-4"
              >
                <span className="text-[#16A34A]"><IconCheck size={15} /></span>
                <span>У кошику</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => addDevice(device)}
                aria-label={`Купити ${title}`}
                className={cn(
                  "inline-flex h-11 min-w-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#1338BE] px-3.5 text-[13px] font-semibold text-white transition-[transform,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#0B5FFF] hover:shadow-[0_8px_20px_-6px_rgba(19,56,190,0.45)] active:scale-[0.97] cursor-pointer sm:h-11 xl:w-auto sm:px-4",
                )}
              >
                <IconPurchase size={15} />
                <span>Купити</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
