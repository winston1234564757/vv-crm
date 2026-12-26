"use client";

import { listingVisit } from "@/lib/shop-listing";
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MarketIcon } from "./MarketIcon";
import { useWishlist, type WishlistItem } from "./WishlistProvider";
import styles from "./Product.module.css";

const subscribe=()=>()=>{};

export function ProductTools({ item, available }: { item: WishlistItem; available: boolean }) {
  const { isSaved, toggleItem } = useWishlist();
  const saved = isSaved(item.id);
  const [feedback, setFeedback] = useState("");
  const device = item.kind === "device";

  const listing=useSyncExternalStore(subscribe,()=>{
    const visit=listingVisit();
    return visit?.product===item.href ? visit.listing : null;
  },()=>null);

  async function share() {
    const url = new URL(item.href, location.origin).href;
    setFeedback("");
    if (navigator.share) {
      try {
        await navigator.share({ title: item.title, url });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setFeedback("Посилання скопійовано");
    } catch {
      setFeedback(url);
    }
  }

  return (
    <>
      <div className={styles.tools}>
        <Link href={listing ?? (device ? "/shop/catalog" : "/shop/accessories")}>
          <ArrowLeft size={18} />{listing ? "До результатів" : device ? "Каталог техніки" : "Аксесуари"}
        </Link>
        <button type="button" aria-label="Поділитися товаром" onClick={share}><MarketIcon name="share" size={21} /></button>
        {(available || saved) && (
          <button type="button" aria-label={saved ? "Прибрати з обраного" : "Додати до обраного"}
            aria-pressed={saved} onClick={() => toggleItem(item)}>
            <MarketIcon name="heart" size={22} filled={saved} />
          </button>
        )}
      </div>
      <div role="status" className={styles.feedback}>{feedback}</div>
    </>
  );
}
