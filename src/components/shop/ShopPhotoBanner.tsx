import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./ShopPhotoBanner.module.css";

interface Props {
  photo: "gear" | "extras" | "exchange" | "redmi" | "workshop";
  title: ReactNode;
  text: string;
  action?: { href: string; label: string };
  promo?: boolean;
}

/** Local campaign artwork has a clear left half for live, scalable type. */
export function ShopPhotoBanner({ photo, title, text, action, promo }: Props) {
  const Heading = promo ? "h2" : "h1";
  return (
    <div className={styles.wrap} data-photo={photo} data-promo={promo}>
      <div className={styles.hero}>
        <Image
          src={`/images/shop/${photo}.webp`}
          alt=""
          fill
          unoptimized
          loading={promo ? "lazy" : "eager"}
        />
        <Heading>{title}</Heading>
        <p>{text}</p>
        {action && (
          <Link href={action.href} prefetch={promo ? false : undefined}>
            {action.label}
            <ArrowRight size={17} aria-hidden />
          </Link>
        )}
      </div>
    </div>
  );
}
