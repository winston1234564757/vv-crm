import { LocalDelivery } from "./LocalDelivery";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import { MarketIcon } from "./MarketIcon";
import styles from "./Product.module.css";

interface SummaryProps {
  price: number;
  oldPrice: number | null;
  discount: number;
  promo: string | null;
  warranty: number;
  phone: string;
  available: boolean;
  alternative: string;
  alternativeLabel?: string;
  requestPhoto?: boolean;
  children: ReactNode;
}

export function ProductSummary({ price, oldPrice, discount, promo, warranty, phone, available, alternative, alternativeLabel, requestPhoto, children }: SummaryProps) {
  const tel = phone.replace(/[^+0-9]/g, "");
  const canCall = tel.length >= 10 && tel !== "+380999999999";
  return (
    <>
      {available ? (
        <>
          <div className={styles.price}>
            <strong>{uah(price)}</strong>
            {oldPrice !== null && <del>{uah(oldPrice)}</del>}
            {discount > 0 && <b>−{discount}%</b>}
            {promo && <b>{promo}</b>}
          </div>
          {children}
          {warranty > 0 && <Link href="/shop/warranty" className={styles.perk}>
            <MarketIcon name="care" size={21} />
            Гарантія {warranty === 12 ? "1 рік" : warranty + " " + pluralUk(warranty, "місяць", "місяці", "місяців")}
          </Link>}
          <details className={styles.delivery}>
            <summary><MarketIcon name="delivery" size={21} />Доставка й самовивіз<ChevronDown size={17} /></summary>
            <p>У Березівці можна забрати покупку в магазині. <LocalDelivery price={price} /> Новою поштою відправимо з післяплатою. У відділенні можна оглянути товар до оплати. <Link className="font-semibold text-[#1338be] underline" href="/shop/delivery">Умови доставки й бронювання</Link></p>
          </details>
        </>
      ) : <Link href={alternative} className={styles.alternative}>{alternativeLabel ?? "Переглянути в наявності →"}</Link>}
      {canCall && <a href={"tel:" + tel} className={styles.contact}>
        <MarketIcon name="call" size={20} />{available ? requestPhoto ? "Запросити фото й уточнити стан" : "Уточнити деталі або забронювати" : "Зателефонувати в магазин"}
      </a>}
    </>
  );
}
