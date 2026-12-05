"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/ui/Input";
import { uah } from "@/lib/utils/money";
import { cn } from "@/lib/utils/cn";

const PROMO_BADGE_PRESETS = ["Хіт", "Топ АКБ", "Новинка"] as const;

export interface MerchandisingFieldsProps {
  /** Поточна ціна продажу (з контрольованого інпуту форми) для розрахунку знижки */
  currentPrice: string;
  initialOldPrice?: number | null;
  initialPromoBadge?: string | null;
  initialIsFeatured?: boolean | null;
}

/**
 * Спільний блок мерчендайзингу для форм пристрою та аксесуара:
 * стара ціна (з live-перевіркою відсотка знижки), промо-бейдж із швидкими
 * пресетами та прапорець «Рекомендовано на вітрині».
 */
export function MerchandisingFields({
  currentPrice,
  initialOldPrice,
  initialPromoBadge,
  initialIsFeatured,
}: MerchandisingFieldsProps) {
  const [oldPrice, setOldPrice] = useState<string>(
    initialOldPrice !== null && initialOldPrice !== undefined && initialOldPrice > 0
      ? String(initialOldPrice)
      : "",
  );
  const [promoBadge, setPromoBadge] = useState<string>(initialPromoBadge ?? "");
  const [isFeatured, setIsFeatured] = useState<boolean>(Boolean(initialIsFeatured));

  const parsedPrice = Number(currentPrice);
  const parsedOldPrice = Number(oldPrice);
  const hasOldPriceInput = oldPrice.trim() !== "";
  const isValidDiscount =
    hasOldPriceInput &&
    Number.isFinite(parsedOldPrice) &&
    parsedOldPrice > 0 &&
    Number.isFinite(parsedPrice) &&
    parsedPrice >= 0 &&
    parsedOldPrice > parsedPrice;

  const discountPercent = isValidDiscount
    ? Math.round(((parsedOldPrice - parsedPrice) / parsedOldPrice) * 100)
    : 0;
  const discountDiff = isValidDiscount ? Math.round(parsedOldPrice - parsedPrice) : 0;

  return (
    <div className="rounded-[var(--radius-lg)] border border-border bg-elevated p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-ink">
            Вітрина та мерчендайзинг
          </p>
          <p className="text-[11px] text-muted">
            Відображення знижки, акційного бейджа та пріоритету на головній вітрині
          </p>
        </div>
        {isValidDiscount && discountPercent > 0 && (
          <Badge tone="success">
            −{discountPercent}% ({uah(discountDiff)} економії)
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Input
            label="Стара ціна (для знижки), ₴"
            name="old_price"
            type="number"
            min={0}
            step={1}
            placeholder="Наприклад: 18500"
            value={oldPrice}
            onChange={(e) => setOldPrice(e.target.value)}
          />
          {hasOldPriceInput && !isValidDiscount && (
            <p className="text-[11px] leading-snug text-warning">
              Стара ціна має бути більшою за поточну ціну продажу — інакше при
              збереженні вона очиститься автоматично.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Input
            label="Промо-бейдж (до 24 символів)"
            name="promo_badge"
            maxLength={24}
            placeholder="Хіт, Топ АКБ, Новинка..."
            value={promoBadge}
            onChange={(e) => setPromoBadge(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {PROMO_BADGE_PRESETS.map((preset) => {
              const active = promoBadge.trim() === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setPromoBadge(preset)}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer",
                    active
                      ? "border-accent bg-accent text-on-accent"
                      : "border-border bg-surface text-muted hover:border-border-strong hover:text-ink",
                  )}
                >
                  {preset}
                </button>
              );
            })}
            {promoBadge.trim().length > 0 && (
              <button
                type="button"
                onClick={() => setPromoBadge("")}
                className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-danger transition-colors hover:bg-danger-subtle cursor-pointer"
              >
                Очистити
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="pt-1">
        <Checkbox
          name="is_featured"
          value="true"
          checked={isFeatured}
          onChange={(e) => setIsFeatured(e.target.checked)}
          label="Рекомендовано на вітрині"
        />
      </div>
    </div>
  );
}
