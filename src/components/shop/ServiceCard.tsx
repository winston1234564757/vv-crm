"use client";

import { MarketIcon } from "./MarketIcon";
import { useState } from "react";

import { useCart } from "@/components/shop/CartProvider";
import { Badge } from "@/components/ui/Badge";
import { labelOf, serviceCategory } from "@/lib/domain-labels";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import type { PublicShopService } from "@/types/shop";

interface ServiceCardProps {
  service: PublicShopService;
}

export function ServiceCard({ service }: ServiceCardProps) {
  const [expanded, setExpanded] = useState(false);
  const { openServiceBooking } = useCart();
  const categorySpec = labelOf(serviceCategory, service.category);
  const description = service.description?.trim() ?? "";
  const isLongDescription = description.length > 120;

  return (
    <article className="mm-bezel group flex h-full flex-col">
      <div className="mm-bezel-core flex h-full flex-col p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={categorySpec.tone}>{categorySpec.label}</Badge>
            {service.duration_minutes !== null && service.duration_minutes > 0 && (
              <Badge tone="neutral" className="tabular-nums">
                ~{service.duration_minutes} хв
              </Badge>
            )}
          </div>

          {service.warranty_days !== null && service.warranty_days > 0 && (
            <Badge tone="success" className="tabular-nums">
              Гарантія {service.warranty_days}{" "}
              {pluralUk(service.warranty_days, "день", "дні", "днів")}
            </Badge>
          )}
        </div>

        <h3 className="font-display text-base font-bold leading-snug tracking-tight text-[#0B1220] transition-colors group-hover:text-[#1338BE]">
          {service.name}
        </h3>

        {description !== "" && (
          <div className="mt-2">
            <p
              className={cn(
                "text-xs leading-relaxed text-[#475569]",
                !expanded && "line-clamp-3",
              )}
            >
              {description}
            </p>
            {isLongDescription && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="mt-1 cursor-pointer text-xs font-semibold text-[#1338BE] hover:underline"
              >
                {expanded ? "Згорнути" : "Детальніше"}
              </button>
            )}
          </div>
        )}

        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between gap-3 border-t border-[#E6ECF5] pt-3.5">
            <span className="font-display text-lg font-extrabold tracking-tight text-[#1338BE] tabular-nums">
              {uah(service.price)}
            </span>

            <button
              type="button"
              onClick={() => openServiceBooking(service)}
              className="inline-flex h-10 min-w-[44px] items-center justify-center gap-1.5 rounded-full bg-[#1338BE] px-4 text-xs font-semibold text-white transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] hover:bg-[#0B5FFF] cursor-pointer"
            >
              <MarketIcon name="repair" size={14} />
              <span>Записатися</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
