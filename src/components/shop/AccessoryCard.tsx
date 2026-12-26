"use client";

import card from "./AccessoryCard.module.css";
import { MarketIcon } from "./MarketIcon";
import { useId, useState } from "react";
import { ShopImage as Image } from "@/components/shop/ShopImage";
import Link from "next/link";
import { IconCheck } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { HeartGlyph } from "@/components/shop/HeartGlyph";
import { useWishlist } from "@/components/shop/WishlistProvider";
import { accessoryType, labelOf } from "@/lib/domain-labels";
import {
  extractFullAccessorySpecs,
  formatMarketingAccessoryName,
} from "@/lib/accessories-specs";
import { computeDiscountPercent } from "@/lib/shop-pricing";
import { cn } from "@/lib/utils/cn";
import { pluralUk } from "@/lib/utils/plural";
import { uah } from "@/lib/utils/money";
import type { PublicShopAccessory } from "@/types/shop";

interface AccessoryCardProps {
  accessory: PublicShopAccessory;
  recommendation?: string;
}

export function AccessoryCard({ accessory, recommendation }: AccessoryCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const outOfStockHintId = useId();
  const { items, hydrated, addAccessory, openCart } = useCart();
  const { isSaved, toggleItem } = useWishlist();
  const saved = isSaved(accessory.id);

  const href = `/shop/accessory/${accessory.id}`;
  const primaryPhoto = accessory.photo_urls[0] ?? null;
  const typeSpec = labelOf(accessoryType, accessory.type);
  const isInStock = accessory.stock > 0;
  const discountPercent = computeDiscountPercent(
    accessory.price,
    accessory.old_price,
  );
  const hasDiscount =
    accessory.old_price !== null && accessory.old_price > accessory.price;
  const promoBadge = accessory.promo_badge?.trim() || null;

  const cartItem = hydrated
    ? items.find(
        (item) =>
          item.item_type === "accessory" && item.item_id === accessory.id,
      )
    : undefined;

  const marketingName = formatMarketingAccessoryName(accessory);
  const compactName = marketingName.replace(/^(?:Портативна батарея|Портативний ЗП(?: Power Bank)?|Power Bank)\s+/iu, "Павербанк ");
  const fullSpecs = extractFullAccessorySpecs(accessory);
  const shortName = accessory.type === "powerbank" && fullSpecs.capacity_mah
    ? compactName.replace(/\b\d{1,3}\s?\d{3}\s*mAh\b/i, "").replace(/\s+/g, " ").trim()
    : compactName;

  const shouldSplitCompatModel =
    accessory.type === "screen_protector" || accessory.type === "case";
  const forSeparatorIndex = shouldSplitCompatModel
    ? marketingName.indexOf(" для ")
    : -1;
  const titlePrefix =
    forSeparatorIndex > 0 ? marketingName.slice(0, forSeparatorIndex) : null;
  const titleModel =
    forSeparatorIndex > 0
      ? marketingName.slice(forSeparatorIndex + 5).trim()
      : null;

  const techSpecs: string[] = [];
  if (fullSpecs.is_kit) {
    techSpecs.push("Блок + кабель");
  }
  if (fullSpecs.power_watts !== null && fullSpecs.power_watts > 0) {
    techSpecs.push(`${fullSpecs.power_watts} Вт`);
  }
  if (fullSpecs.capacity_mah !== null && fullSpecs.capacity_mah > 0) {
    techSpecs.unshift(`${fullSpecs.capacity_mah.toLocaleString("uk-UA")} мА·год`);
  }
  if (
    fullSpecs.connector_in &&
    fullSpecs.connector_out &&
    accessory.type === "cable"
  ) {
    techSpecs.push(`${fullSpecs.connector_in} → ${fullSpecs.connector_out}`);
  } else if (fullSpecs.connector_out) {
    techSpecs.push(fullSpecs.connector_out);
  }
  if (
    fullSpecs.ports_count !== null &&
    fullSpecs.ports_count > 1 &&
    (accessory.type === "charger" || accessory.type === "powerbank")
  ) {
    techSpecs.push(
      `${fullSpecs.ports_count} ${pluralUk(fullSpecs.ports_count, "порт", "порти", "портів")}`,
    );
  }
  if (fullSpecs.cable_length) {
    techSpecs.push(fullSpecs.cable_length);
  }
  if (fullSpecs.compat_model && !titleModel && accessory.type !== "screen_protector") {
    techSpecs.push(fullSpecs.compat_model);
  }

  const facts = techSpecs.filter(value => !shortName.toLowerCase().replace(/\s/g, "").includes(
    value.toLowerCase().replace(/\s/g, "").replace("вт", "w"),
  )).slice(0, 2);
  return (
    <article className={cn("mm-bezel mm-product-card group flex h-full min-w-0 flex-col", card.tile, recommendation && card.row)}>
      <div className="mm-bezel-core flex h-full flex-col overflow-hidden p-2 sm:p-3">
        <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-white ring-1 ring-[#edf1fa]">
          <Link href={href} className="relative block h-full w-full">
            {primaryPhoto && !imgFailed ? (
              <Image
                src={primaryPhoto}
                showLoadingMark
                alt={marketingName}
                fill
                sizes={recommendation ? "(max-width: 639px) 25vw, (max-width: 1023px) 50vw, 33vw" : "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"}
                className="object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                onError={() => setImgFailed(true)}
              />
            ) : (
              <div className="relative flex h-full w-full flex-col items-center justify-center gap-2.5 overflow-hidden bg-[#F1F3F6] px-3 pb-4 pt-9 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-xl text-[#64748B] sm:h-16 sm:w-16">
                  <MarketIcon name="accessory" size={28} />
                </span>
                <span className="text-xs font-bold text-[#0B1220]">{typeSpec.label}</span>
              </div>
            )}
          </Link>

          {discountPercent > 0 ? (
            <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-[#93C901] px-2.5 py-1 text-[11px] font-extrabold leading-none text-[#0B1220] tabular-nums shadow-xs sm:left-2.5 sm:top-2.5 sm:text-xs">
              -{discountPercent}%
            </span>
          ) : promoBadge ? (
            <span className="pointer-events-none absolute left-2 top-2 max-w-[calc(100%-3.5rem)] truncate rounded-full bg-[#93C901] px-2.5 py-1 text-[11px] font-bold leading-none text-[#0B1220] shadow-xs sm:left-2.5 sm:top-2.5 sm:text-xs">
              {promoBadge}
            </span>
          ) : null}

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleItem({
                id: accessory.id,
                kind: "accessory",
                title: marketingName,
                price: accessory.price,
                photoUrl: primaryPhoto,
                href,
                subtitle: typeSpec.label,
              });
            }}
            aria-label={saved ? `Прибрати ${marketingName} з обраного` : `Додати ${marketingName} в обране`}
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
        </div>

        <div className="flex flex-1 flex-col px-1.5 pb-1.5 pt-2.5 sm:px-1 sm:pb-1 sm:pt-3.5">
          <div className="mm-card-meta flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-medium text-[#475569] sm:gap-2 sm:text-xs">
            {recommendation && <span className="text-[#1338BE] font-semibold">{recommendation}</span>}
            <span
              className={cn(
                "shrink-0",
                isInStock ? "rounded-full bg-[#f1f8dc] px-1.5 py-0.5 font-semibold text-[#35630b]" : "text-[#DC2626]",
              )}
            >
              {isInStock ? "В наявності" : "Немає"}
            </span>
          </div>

          <Link
            href={href}
            className="mt-1 block transition-colors sm:mt-1.5"
          >
            {titlePrefix && titleModel ? (
              <>
                <span className="block text-[11.5px] font-semibold leading-snug text-[#475569] sm:text-xs">
                  {titlePrefix}
                </span>
                <span className="mt-0.5 block font-display text-[13.5px] font-bold leading-snug text-[#0B1220] transition-colors group-hover:text-[#1338BE] sm:text-[16px]">
                  {titleModel}
                </span>
              </>
            ) : (
              <span className="block font-display text-[13.5px] font-bold leading-snug text-[#0B1220] transition-colors group-hover:text-[#1338BE] sm:text-[16px]">
                {shortName}
              </span>
            )}
          </Link>

          {facts.length > 0 ? (
            <ul className="mm-specs">
              {facts.map((value,index) => <li key={index}>{value}</li>)}
            </ul>
          ) : null}

          <div className="mm-card-price mt-auto flex flex-col items-stretch gap-2.5 pt-3 xl:flex-row xl:items-end xl:justify-between xl:gap-2 sm:pt-4">
            <div className="min-w-0">
              {hasDiscount && accessory.old_price !== null ? (
                <div className="text-[11px] font-medium text-[#64748B] line-through tabular-nums sm:text-xs">
                  {uah(accessory.old_price)}
                </div>
              ) : null}
              <div className="font-display text-lg font-bold tracking-tight text-[#0b1d6b] tabular-nums sm:text-xl">
                {uah(accessory.price)}
              </div>
            </div>

            {cartItem ? (
              <button
                type="button"
                onClick={openCart}
                className="inline-flex h-11 min-w-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#F1F8DC] px-3.5 text-[13px] font-bold text-[#0B1220] ring-1 ring-[#93C901]/40 transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#93C901] active:scale-[0.97] cursor-pointer sm:h-11 xl:w-auto sm:px-4"
              >
                <span className="text-[#16A34A]"><IconCheck size={15} /></span>
                <span>У кошику · {cartItem.quantity}</span>
              </button>
            ) : isInStock ? (
              <button
                type="button"
                onClick={() => addAccessory(accessory)}
                aria-label={`У кошик · ${accessory.name}`}
                className="inline-flex h-11 min-w-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#1338BE] px-3.5 text-[13px] font-semibold text-white transition-[transform,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#0B5FFF] hover:shadow-[0_8px_20px_-6px_rgba(19,56,190,0.45)] active:scale-[0.97] cursor-pointer sm:h-11 xl:w-auto sm:px-4"
              >
                <MarketIcon name="bag" size={15} />
                <span>У кошик</span>
              </button>
            ) : (
              <div>
                <button
                  type="button"
                  aria-describedby={outOfStockHintId}
                  disabled
                  className="inline-flex h-11 min-w-[44px] w-full shrink-0 items-center justify-center rounded-full bg-[#EDF1FA] px-3.5 text-[13px] font-semibold text-[#64748B] cursor-not-allowed sm:h-11 xl:w-auto sm:px-4"
                >
                  Немає
                </button>
                <span id={outOfStockHintId} className="sr-only">
                  Товар тимчасово закінчився на складі
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
