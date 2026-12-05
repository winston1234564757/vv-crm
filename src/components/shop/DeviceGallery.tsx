"use client";

import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent,
  type TouchEvent,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShopImage as Image } from "@/components/shop/ShopImage";
import { IconAccessory, IconChevron, IconDevice } from "@/components/icons";
import { cn } from "@/lib/utils/cn";


interface DeviceGalleryProps {
  photoUrls: string[];
  title: string;
  fallbackLabel?: string;
  fallbackKind?: "device" | "accessory";
  aspect?: "4/3" | "square";
  expanded?: boolean;
  initialIndex?: number;
}

export function DeviceGallery({
  photoUrls,
  title,
  fallbackLabel,
  fallbackKind = "device",
  aspect = "4/3",
  expanded = false,
  initialIndex = 0,
}: DeviceGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(Math.max(0, initialIndex));
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const pathname = usePathname();
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const total = photoUrls.length;
  const hasMultiple = total > 1;
  const safeIndex = total > 0 ? Math.min(activeIndex, total - 1) : 0;
  const activeUrl = total > 0 ? photoUrls[safeIndex] : null;
  const showActiveImage = Boolean(activeUrl && !failedUrls[activeUrl]);

  const goPrev = useCallback(() => {
    if (total <= 1) return;
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  const goNext = useCallback(() => {
    if (total <= 1) return;
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  function handleContainerKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!hasMultiple) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      goPrev();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      goNext();
    }
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (!hasMultiple || event.touches.length !== 1) return;
    touchStartXRef.current = event.touches[0].clientX;
    touchStartYRef.current = event.touches[0].clientY;
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    if (
      !hasMultiple ||
      touchStartXRef.current === null ||
      touchStartYRef.current === null ||
      event.changedTouches.length === 0
    ) {
      return;
    }

    const deltaX = event.changedTouches[0].clientX - touchStartXRef.current;
    const deltaY = event.changedTouches[0].clientY - touchStartYRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;

    if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
      if (deltaX < 0) goNext();
      else goPrev();
    }
  }

  function markImageFailed(url: string) {
    setFailedUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  }

  const aspectClass = expanded ? "aspect-[4/5] sm:aspect-[4/3]" : aspect === "square" ? "aspect-square" : "aspect-[4/3]";

  return (
    <div
      className="space-y-3 focus-visible:outline-none"
      tabIndex={hasMultiple ? 0 : undefined}
      onKeyDown={handleContainerKeyDown}
      role="region"
      aria-roledescription="carousel"
      aria-label={`Фотографії ${title}`}
    >
      <div className="mm-bezel">
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className={cn(
            "mm-bezel-core relative w-full overflow-hidden ring-1 ring-[#0B1220]/5 touch-pan-y",
            aspectClass,
          )}
        >
          {showActiveImage && activeUrl ? (
            <Link
              href={expanded ? activeUrl : `${pathname}/photos?photo=${safeIndex + 1}`}
              target={expanded ? "_blank" : undefined}
              rel={expanded ? "noopener noreferrer" : undefined}
              aria-label={expanded ? `Відкрити оригінал фото ${title}` : `Збільшити фото ${title}`}
              className="relative block h-full w-full cursor-zoom-in"
            >
              <Image
                src={activeUrl}
                alt={`${title} — фото ${safeIndex + 1}`}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                priority
                className={expanded ? "object-contain" : "object-cover transition-transform duration-300 hover:scale-[1.02]"}
                onError={() => markImageFailed(activeUrl)}
              />
              <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-[#0B1220] shadow-xs">
                {expanded ? "Відкрити оригінал ↗" : "Натисніть для збільшення"}
              </span>
            </Link>
          ) : (
            <div className="relative flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#EEF3FF] via-[#F6F8FC] to-[#E4ECFF] p-6 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-[#1338BE] shadow-sm ring-1 ring-[#DDE4F0]">
                {fallbackKind === "accessory" ? (
                  <IconAccessory size={34} />
                ) : (
                  <IconDevice size={34} />
                )}
              </span>
              {fallbackLabel && (
                <span className="text-sm font-semibold text-[#475569]">
                  {fallbackLabel}
                </span>
              )}
            </div>
          )}

          {hasMultiple && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Попереднє фото"
                className="btn-press absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/95 text-[#0B1220] shadow-md transition-colors hover:bg-[#1338BE] hover:text-white"
              >
                <span className="inline-flex rotate-180"><IconChevron size={16} /></span>
              </button>

              <button
                type="button"
                onClick={goNext}
                aria-label="Наступне фото"
                className="btn-press absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/95 text-[#0B1220] shadow-md transition-colors hover:bg-[#1338BE] hover:text-white"
              >
                <IconChevron size={16} />
              </button>

              <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-[#0B1220]/80 px-3 py-1 text-xs font-semibold text-white tabular-nums">
                {safeIndex + 1} / {total}
              </span>
            </>
          )}
        </div>
      </div>

      {hasMultiple && (
        <div
          className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="Вибір фотографії"
        >
          {photoUrls.map((url, index) => {
            const isSelected = index === safeIndex;
            const isFailed = Boolean(failedUrls[url]);

            return (
              <button
                key={`${url}-${index}`}
                type="button"
                aria-pressed={isSelected}
                aria-label={`Фото ${index + 1} з ${total}`}
                onClick={() => setActiveIndex(index)}
                className={cn(
                  "relative w-20 shrink-0 cursor-pointer overflow-hidden rounded-[var(--radius-md)] border bg-bg transition-all focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2",
                  aspectClass,
                  isSelected
                    ? "border-accent ring-2 ring-accent/25"
                    : "border-border-subtle opacity-75 hover:border-border-strong hover:opacity-100",
                )}
              >
                {!isFailed ? (
                  <Image
                    src={url}
                    alt={`${title} — мініатюра ${index + 1}`}
                    fill
                    sizes="80px"
                    className="object-cover"
                    onError={() => markImageFailed(url)}
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-faint">
                    {fallbackKind === "accessory" ? (
                      <IconAccessory size={20} />
                    ) : (
                      <IconDevice size={20} />
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
