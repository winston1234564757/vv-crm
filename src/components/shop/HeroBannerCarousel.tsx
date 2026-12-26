"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { MarketIcon } from "./MarketIcon";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import type { PublicShopBanner } from "@/types/shop";
import { HeroCampaign } from "./HeroCampaign";
import { ShopImage } from "./ShopImage";
import styles from "./StorefrontHome.module.css";

interface Props {
  slides: PublicShopBanner[];
}

export function HeroBannerCarousel({ slides }: Props) {
  const [index, setIndex] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const active = index < slides.length ? index : 0;
  const banner = slides[active];
  const move = (step: number) => setIndex((active + step + slides.length) % slides.length);

  return (
    <div className={styles.lead}>
      {banner && (
        <section
          aria-label="Пропозиції магазину"
          aria-roledescription="карусель"
          className={styles.slider}
          onKeyDown={event => {
            if (event.key === "ArrowRight") move(1);
            if (event.key === "ArrowLeft") move(-1);
          }}
          onTouchStart={event => {
            const touch = event.touches[0];
            start.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
          }}
          onTouchCancel={() => { start.current = null; }}
          onTouchEnd={event => {
            const initial = start.current;
            start.current = null;
            if (!initial || slides.length < 2) return;
            const dx = event.changedTouches[0].clientX - initial.x;
            const dy = event.changedTouches[0].clientY - initial.y;
            if (Math.abs(dx) > Math.max(36, Math.abs(dy) * 1.4)) move(dx < 0 ? 1 : -1);
          }}
        >
          <div aria-live="polite" aria-atomic="true" className={styles.frame}>
            <HeroCampaign banner={banner} priority heading="h2" />
          </div>
          {slides.length > 1 && (
            <div className={styles.controls}>
              <button type="button" aria-label="Попередня пропозиція" onClick={() => move(-1)}><ChevronLeft size={17} /></button>
              <span>{active + 1} / {slides.length}</span>
              <button type="button" aria-label="Наступна пропозиція" onClick={() => move(1)}><ChevronRight size={17} /></button>
            </div>
          )}
        </section>
      )}
      <Link className={styles.workshop} href="/shop/repair#repair-calculator">
        <ShopImage src="/images/shop/workshop.webp" alt="" fill unoptimized loading="eager" />
        <h2>Ремонт<br />техніки</h2>
        <span>Розрахувати ціну <ArrowRight size={18} /></span>
      </Link>
      <nav className={styles.quick} aria-label="Послуги й аксесуари">
        <Link href="/shop/trade-in"><MarketIcon name="trade" />Trade-In</Link>
        <Link href="/shop/trade-in/evaluate?mode=buyout"><MarketIcon name="cash" />Викуп</Link>
        <Link href="/shop/accessories"><MarketIcon name="accessory" />Аксесуари</Link>
      </nav>
    </div>
  );
}
