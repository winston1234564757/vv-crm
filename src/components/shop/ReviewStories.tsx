"use client";
import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { storyKinds, storyImage, type PublicStory } from "@/lib/shop-reviews";
import styles from "./ReviewStories.module.css";

export function ReviewStories({
  rows,
  compact = false,
}: {
  rows: PublicStory[];
  compact?: boolean;
}) {
  const [kind, setKind] = useState("all");
  const [index, setIndex] = useState(0);
  const firstTouch = useRef<number | null>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const filtered = rows.filter(
    (row) => kind === "all" || row.category === kind,
  );
  const active = filtered[index];
  if (!rows.length) return null;
  function move(delta: number) {
    setIndex((i) => (i + delta + filtered.length) % filtered.length);
  }
  return (
    <section className={styles.wrap} aria-label="Відгуки клієнтів">
      {compact ? (
        <div className={styles.heading}>
          <h2>Відгуки клієнтів</h2>
          <Link href="/shop/reviews">Усі відгуки →</Link>
        </div>
      ) : (
        <>
          <Link href="/shop">← До магазину</Link>
          <h1>Відгуки клієнтів</h1>
          <div className={styles.tabs}>
            {Object.entries({ all: "Усі", ...storyKinds })
              .filter(
                ([key]) =>
                  key === "all" || rows.some((r) => r.category === key),
              )
              .map(([key, label]) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={kind === key}
                  onClick={() => {
                    setIndex(0);
                    setKind(key);
                  }}
                >
                  {label}
                </button>
              ))}
          </div>
        </>
      )}
      <div className={styles.grid} data-compact={compact}>
        {filtered.slice(0, compact ? 5 : undefined).map((item, i) => (
          <button
            type="button"
            key={item.id}
            onClick={() => {
              setIndex(i);
              modal.current?.showModal();
            }}
            aria-haspopup="dialog"
          >
            <Image
              src={storyImage(item.id)}
              alt={item.alt}
              width={360}
              height={640}
              unoptimized
            />
            <span>{storyKinds[item.category]} ↗</span>
          </button>
        ))}
      </div>
      <dialog
        ref={modal}
        aria-label="Перегляд сторіс"
        className={styles.dialog}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") move(1);
          if (e.key === "ArrowLeft") move(-1);
        }}
        onTouchStart={(e) => {
          firstTouch.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (firstTouch.current == null) return;
          const delta = e.changedTouches[0].clientX - firstTouch.current;
          if (Math.abs(delta) > 55) move(delta < 0 ? 1 : -1);
          firstTouch.current = null;
        }}
      >
        {active && (
          <>
            <div>
              <span aria-live="polite">
                {storyKinds[active.category]} · {index + 1} / {filtered.length}
              </span>
              <button
                type="button"
                aria-label="Закрити"
                onClick={() => modal.current?.close()}
              >
                ×
              </button>
            </div>
            <Image
              unoptimized
              width={540}
              height={960}
              src={storyImage(active.id)}
              key={active.id}
              alt={active.alt}
            />
            <div>
              <button
                type="button"
                aria-label="Попередній відгук"
                disabled={filtered.length === 1}
                onClick={() => move(-1)}
              >
                ←
              </button>
              {active.source && (
                <a
                  href={active.source}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Instagram ↗
                </a>
              )}
              <button
                type="button"
                aria-label="Наступний відгук"
                disabled={filtered.length === 1}
                onClick={() => move(1)}
              >
                →
              </button>
            </div>
          </>
        )}
      </dialog>
    </section>
  );
}
