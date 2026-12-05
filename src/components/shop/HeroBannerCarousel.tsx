"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type KeyboardEvent,
  type TouchEvent,
} from "react";
import { ChevronRight, Pause, Play } from "lucide-react";
import { HeroCampaign } from "@/components/shop/HeroCampaign";
import { resolveShopHeroBanners } from "@/lib/shop-hero-presets";
import { cn } from "@/lib/utils/cn";
import type { PublicShopBanner } from "@/types/shop";

const AUTO_ROTATE_MS = 6500;
const TOUCH_RESUME_DELAY_MS = 4000;
const SWIPE_THRESHOLD_PX = 36;

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return () => {};
  }
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  if (typeof mq.addEventListener === "function") {
    mq.addEventListener("change", onStoreChange);
    return () => mq.removeEventListener("change", onStoreChange);
  }
  mq.addListener(onStoreChange);
  return () => mq.removeListener(onStoreChange);
}

function getReducedMotionSnapshot(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY)?.matches ?? false;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

export interface HeroBannerCarouselProps {
  banners: PublicShopBanner[];
  shopName: string;
  inStockCount: number;
  serviceCount: number;
  keepDefaultSlides?: boolean;
}

export function HeroBannerCarousel({
  banners,
  keepDefaultSlides = true,
}: HeroBannerCarouselProps) {
  const slides = useMemo(
    () => resolveShopHeroBanners(banners, keepDefaultSlides),
    [banners, keepDefaultSlides],
  );

  const [slideState, setSlideState] = useState<{
    index: number;
    direction: 1 | -1;
    cycle: number;
  }>({
    index: 0,
    direction: 1,
    cycle: 0,
  });
  const [isPaused, setIsPaused] = useState(false);
  const [rotationStopped, setRotationStopped] = useState(false);
  const [isTouchPaused, setIsTouchPaused] = useState(false);
  const [isInView, setIsInView] = useState(true);

  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  const sectionRef = useRef<HTMLElement | null>(null);
  const tabsStripRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const touchResumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const safeIndex = slideState.index >= slides.length ? 0 : slideState.index;
  const hasMultiple = slides.length > 1;
  const isAutoPlaying =
    hasMultiple &&
    isInView &&
    !isPaused &&
    !rotationStopped &&
    !isTouchPaused &&
    !prefersReducedMotion;

  const goNext = useCallback(() => {
    setSlideState((prev) => ({
      index: (prev.index + 1) % slides.length,
      direction: 1,
      cycle: prev.cycle + 1,
    }));
  }, [slides.length]);

  const goPrev = useCallback(() => {
    setSlideState((prev) => ({
      index: (prev.index - 1 + slides.length) % slides.length,
      direction: -1,
      cycle: prev.cycle + 1,
    }));
  }, [slides.length]);

  const goToSlide = useCallback((targetIndex: number) => {
    setSlideState((prev) => {
      if (targetIndex === prev.index) return prev;
      return {
        index: targetIndex,
        direction: targetIndex > prev.index ? 1 : -1,
        cycle: prev.cycle + 1,
      };
    });
  }, []);

  // Stop background loop when Hero is scrolled offscreen (Impeccable animate.md guardrail)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) {
          setIsInView(entry.isIntersecting);
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Smoothly center the active slide pill inside the horizontal strip on mobile
  useEffect(() => {
    const strip = tabsStripRef.current;
    const activeBtn = tabButtonRefs.current[safeIndex];
    if (!strip || !activeBtn) return;

    const stripWidth = strip.clientWidth;
    if (strip.scrollWidth <= stripWidth) return;

    const targetLeft =
      activeBtn.offsetLeft - stripWidth / 2 + activeBtn.offsetWidth / 2;
    strip.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  }, [safeIndex, prefersReducedMotion]);

  useEffect(() => {
    if (!isAutoPlaying) return;
    const timer = setInterval(goNext, AUTO_ROTATE_MS);
    return () => clearInterval(timer);
  }, [isAutoPlaying, goNext, slideState.cycle]);

  useEffect(() => {
    return () => {
      if (touchResumeTimerRef.current) {
        clearTimeout(touchResumeTimerRef.current);
      }
    };
  }, []);

  const handleTouchStart = (e: TouchEvent<HTMLElement>) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
    setIsTouchPaused(true);
    if (touchResumeTimerRef.current) clearTimeout(touchResumeTimerRef.current);
  };

  const handleTouchEnd = (e: TouchEvent<HTMLElement>) => {
    const startX = touchStartXRef.current;
    const startY = touchStartYRef.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    const endY = e.changedTouches[0]?.clientY ?? null;
    touchStartXRef.current = null;
    touchStartYRef.current = null;

    if (startX !== null && endX !== null && hasMultiple) {
      const deltaX = endX - startX;
      const deltaY =
        startY !== null && endY !== null ? Math.abs(endY - startY) : 0;
      // Only trigger horizontal slide switch if horizontal swipe dominates vertical scroll
      if (
        Math.abs(deltaX) >= SWIPE_THRESHOLD_PX &&
        Math.abs(deltaX) > deltaY * 1.2
      ) {
        if (deltaX < 0) goNext();
        else goPrev();
      }
    }
    touchResumeTimerRef.current = setTimeout(() => {
      setIsTouchPaused(false);
    }, TOUCH_RESUME_DELAY_MS);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (
      !hasMultiple ||
      !(e.target instanceof HTMLElement) ||
      !e.target.closest('[role="tablist"]')
    )
      return;
    let target: number;
    if (e.key === "ArrowRight") target = (safeIndex + 1) % slides.length;
    else if (e.key === "ArrowLeft")
      target = (safeIndex - 1 + slides.length) % slides.length;
    else if (e.key === "Home") target = 0;
    else if (e.key === "End") target = slides.length - 1;
    else return;
    e.preventDefault();
    goToSlide(target);
    tabButtonRefs.current[target]?.focus();
  };

  const handleBlur = (e: FocusEvent<HTMLElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setIsPaused(false);
    }
  };

  if (slides.length === 0) return null;

  return (
    <section
      ref={sectionRef}
      aria-label="Головна вітрина МобіМаркет"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={handleBlur}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onKeyDown={handleKeyDown}
      className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 sm:pt-6"
    >
      <div className="overflow-hidden rounded-2xl bg-white">
        <div className="relative">
          <div className="relative grid grid-cols-1">
            {slides.map((slide, idx) => {
              const active = idx === safeIndex;
              return (
                <div
                  key={slide.id}
                  id={`hero-panel-${slide.id}`}
                  role="tabpanel"
                  aria-labelledby={`hero-tab-${slide.id}`}
                  aria-hidden={!active}
                  inert={!active ? true : undefined}
                  className={cn(
                    "col-start-1 row-start-1 min-w-0 transition-opacity duration-300 motion-reduce:transition-none",
                    active
                      ? "relative z-10 opacity-100"
                      : "pointer-events-none z-0 opacity-0",
                  )}
                >
                  <HeroCampaign banner={slide} priority={idx === 0} />
                </div>
              );
            })}
          </div>

          {/* Slide Navigation Strip (if > 1 slide) */}
          {hasMultiple ? (
            <div className="relative flex items-center justify-between gap-2 border-t border-[#DDE4F0] bg-white px-2 py-2 sm:px-5">
              <div
                ref={tabsStripRef}
                role="tablist"
                aria-label="Слайди головної вітрини"
                className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
              >
                {slides.map((slide, idx) => {
                  const active = idx === safeIndex;
                  const showAutoProgress = active && !prefersReducedMotion;
                  return (
                    <button
                      key={slide.id}
                      id={`hero-tab-${slide.id}`}
                      aria-controls={`hero-panel-${slide.id}`}
                      tabIndex={active ? 0 : -1}
                      ref={(el) => {
                        tabButtonRefs.current[idx] = el;
                      }}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => goToSlide(idx)}
                      className={cn(
                        "relative inline-flex min-h-11 shrink-0 items-center overflow-hidden rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors duration-200 active:scale-[0.98] cursor-pointer",
                        active
                          ? "bg-[#1338BE] text-white"
                          : "bg-[#EDF1FA] text-[#475569] hover:bg-[#DDE4F0] hover:text-[#0B1220]",
                      )}
                    >
                      <span className="relative z-10 tabular-nums">
                        {slide.badge_text || `Пропозиція ${idx + 1}`}
                      </span>

                      {showAutoProgress ? (
                        <span
                          key={`progress-${slide.id}-${slideState.cycle}`}
                          aria-hidden="true"
                          style={{
                            animationDuration: `${AUTO_ROTATE_MS}ms`,
                            animationPlayState: isAutoPlaying
                              ? "running"
                              : "paused",
                          }}
                          className="animate-mm-hero-progress absolute inset-x-0 bottom-0 z-10 h-[3px] origin-left bg-[#93C901]"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRotationStopped((stopped) => !stopped)}
                  aria-label={
                    rotationStopped
                      ? "Увімкнути автоперемикання"
                      : "Призупинити автоперемикання"
                  }
                  aria-pressed={rotationStopped}
                  className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-[#475569] transition-colors hover:bg-[#EDF1FA] hover:text-[#1338BE]"
                >
                  {rotationStopped ? (
                    <Play size={16} aria-hidden="true" />
                  ) : (
                    <Pause size={16} aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Попередній слайд"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#EDF1FA] text-[#0B1220] transition-[background-color,color,transform] duration-150 active:scale-95 hover:bg-[#1338BE] hover:text-white cursor-pointer"
                >
                  <ChevronRight
                    className="h-4 w-4 rotate-180"
                    strokeWidth={2.2}
                  />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Наступний слайд"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#EDF1FA] text-[#0B1220] transition-[background-color,color,transform] duration-150 active:scale-95 hover:bg-[#1338BE] hover:text-white cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" strokeWidth={2.2} />
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
