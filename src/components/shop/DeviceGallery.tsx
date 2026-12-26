"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type TouchEvent } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, X } from "lucide-react";
import { ShopImage } from "./ShopImage";
import { DeviceArtwork } from "./DeviceArtwork";
import { MarketIcon, type MarketSymbol } from "./MarketIcon";
import styles from "./Gallery.module.css";

interface DeviceGalleryProps {
  photoUrls: string[];
  title: string;
  fallbackLabel?: string;
  fallbackKind?: "device" | "accessory";
  symbol?: MarketSymbol;
  aspect?: "4/3" | "square";
  expanded?: boolean;
  initialIndex?: number;
}

export function DeviceGallery({
  photoUrls, title, fallbackLabel, fallbackKind, symbol, expanded, initialIndex = 0,
}: DeviceGalleryProps) {
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const [position, setPosition] = useState(initialIndex);
  const [failed, setFailed] = useState<string[]>([]);
  const [zoom, setZoom] = useState(1);
  const zoomPane = useRef<HTMLDivElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const gesture = useRef<{
    distance: number;
    initial: number;
    centerX: number;
    centerY: number;
    x: number;
    y: number;
  } | null>(null);

  function beginTouch(event: TouchEvent<HTMLDivElement>, large: boolean) {
    const { touches } = event;
    start.current = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : null;
    const pane = zoomPane.current;
    if (!large || !pane || touches.length !== 2) return;
    const [first, second] = [touches[0], touches[1]];
    const rect = pane.getBoundingClientRect();
    const x = (first.clientX + second.clientX) / 2 - rect.left;
    const y = (first.clientY + second.clientY) / 2 - rect.top;
    gesture.current = {
      distance: Math.max(1, Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY)),
      initial: zoom,
      centerX: x,
      centerY: y,
      x: (pane.scrollLeft + x) / pane.scrollWidth,
      y: (pane.scrollTop + y) / pane.scrollHeight,
    };
  }

  function pinch(event: TouchEvent<HTMLDivElement>) {
    const { touches } = event;
    const anchor = gesture.current;
    if (!anchor || touches.length !== 2) return;
    const distance = Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
    setZoom(Math.max(1, Math.min(3, Math.round(100 * anchor.initial * distance / anchor.distance) / 100)));
  }

  const rail = useRef<HTMLDivElement>(null);
  const total = photoUrls.length;
  const index = Math.max(0, Math.min(position, total - 1));
  const url = photoUrls[index];
  const missing = !url || failed.includes(url);
  const alt = title + " · фото " + (index + 1);
  const icon = symbol ?? (fallbackKind === "accessory" ? "accessory" : "phone");

  useEffect(() => {
    const strip = rail.current;
    const active = strip?.children[index] as HTMLElement | undefined;
    if (strip && active) {
      strip.scrollLeft = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
      strip.scrollTop = active.offsetTop - (strip.clientHeight - active.offsetHeight) / 2;
    }
  }, [index]);

  useEffect(() => {
    const pane = zoomPane.current;
    if (!pane) return;
    const target = gesture.current;
    pane.scrollLeft = target ? pane.scrollWidth * target.x - target.centerX : (pane.scrollWidth - pane.clientWidth) / 2;
    pane.scrollTop = target ? pane.scrollHeight * target.y - target.centerY : (pane.scrollHeight - pane.clientHeight) / 2;
  }, [zoom]);

  function change(next: number) {
    if (!total) return;
    setZoom(1);
    setPosition((next + total) % total);
  }

  function keys(event: KeyboardEvent) {
    if (zoom > 1 || total < 2) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    change(index + (event.key === "ArrowLeft" ? -1 : 1));
  }

  function swipe(event: TouchEvent) {
    gesture.current = null;
    const point = start.current;
    start.current = null;
    if (!point || zoom > 1 || total < 2) return;
    const dx = event.changedTouches[0].clientX - point.x;
    const dy = event.changedTouches[0].clientY - point.y;
    if (Math.abs(dx) > Math.max(44, Math.abs(dy) * 1.4)) change(index + (dx < 0 ? 1 : -1));
  }

  function frame(large: boolean) {
    const scale = large ? zoom : 1;
    return (
      <div className={styles.frame} data-large={large} data-empty={!total} data-fit={!large && !missing}
        style={!large && !missing ? {"--ratio": ratios[url] ?? (fallbackKind === "accessory" ? 1 : 0.75)} as CSSProperties : undefined}
        onTouchStart={event => beginTouch(event, large)} onTouchMove={large ? pinch : undefined}
        onTouchEnd={swipe} onTouchCancel={() => { start.current = null; gesture.current = null; }}>
        {!url && fallbackKind !== "accessory" ? (
          <DeviceArtwork symbol={icon} />
        ) : missing ? (
          <div className={styles.empty}>
            <MarketIcon name={icon} size={56} />
            <strong>{fallbackLabel || title}</strong>
            <span>{url ? "Фото не завантажилося" : "Фото ще не додали"}</span>
            {url && <button type="button" onClick={() => setFailed(failed.filter(f => f !== url))}>Спробувати ще</button>}
          </div>
        ) : (
          <div ref={large ? zoomPane : undefined} className={styles.scroll} key={url} tabIndex={scale > 1 ? 0 : undefined}
            onDoubleClick={large ? () => setZoom(scale === 1 ? 2 : 1) : undefined}>
            <div className={styles.photo} style={{ width: scale * 100 + "%", height: scale * 100 + "%" }}>
              <ShopImage src={url} alt={alt} fill loading={large ? "lazy" : "eager"}
                sizes={large ? "100vw" : "(min-width:1024px) 620px, 100vw"}
                onLoad={large ? undefined : e => {
                  const {naturalWidth, naturalHeight} = e.currentTarget;
                  if (naturalWidth && naturalHeight) setRatios(prev => ({...prev, [url]:naturalWidth / naturalHeight}));
                }}
                draggable={false} onError={() => setFailed(prev => [...prev, url])} />
            </div>
            {!large && <button type="button" aria-label="Збільшити фото" className={styles.open}
              onClick={() => modal.current?.showModal()}><MarketIcon name="zoom" /></button>}
          </div>
        )}
        {total > 1 && <>
          <button type="button" aria-label="Попереднє фото" className={styles.prev} onClick={() => change(index - 1)}><ChevronLeft /></button>
          <button type="button" aria-label="Наступне фото" className={styles.next} onClick={() => change(index + 1)}><ChevronRight /></button>
        </>}
        {total > 0 && <span className={styles.count} aria-live="polite">{index + 1} / {total}</span>}
        {large && !missing && <div className={styles.zoom}>
          <button type="button" aria-label="Зменшити" disabled={zoom === 1} onClick={() => setZoom(Math.max(1, zoom - 0.5))}><Minus /></button>
          <output>{Math.round(zoom * 100)}%</output>
          <button type="button" aria-label="Збільшити" disabled={zoom >= 3} onClick={() => setZoom(Math.min(3, zoom + 0.5))}><Plus /></button>
        </div>}
      </div>
    );
  }

  return (
    <section aria-label="Фотографії товару" className={styles.gallery} data-rail={!expanded && total > 1} onKeyDown={keys}>
      {frame(Boolean(expanded))}
      {total > 1 && <div ref={rail} className={styles.thumbs}>
        {photoUrls.map((src, i) => (
          <button type="button" key={src + i} onClick={() => change(i)} aria-current={index === i || undefined}
            aria-label={"Фото " + (i + 1)}>
            {failed.includes(src) ? i + 1 : <ShopImage src={src} alt="" fill sizes="64px" />}
          </button>
        ))}
      </div>}
      {!expanded && total > 0 && <dialog ref={modal} className={styles.modal} aria-label={title} onClose={() => setZoom(1)}>
        <button type="button" className={styles.close} aria-label="Закрити фото" onClick={() => modal.current?.close()}><X /></button>
        {frame(true)}
      </dialog>}
    </section>
  );
}
