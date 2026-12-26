"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MarketIcon } from "./MarketIcon";
import { useCart } from "./CartProvider";
import { useWishlist } from "./WishlistProvider";
import styles from "./StorefrontNav.module.css";

const tabs = [
  { href: "/shop", label: "Головна", icon: "home" },
  { href: "/shop/catalog", label: "Каталог", icon: "catalog" },
  { href: "/shop/repair", label: "Ремонт", icon: "repair" },
  { href: "/shop/wishlist", label: "Обране", icon: "heart" },
  { href: "/shop/cart", label: "Кошик", icon: "bag" },
] as const;

export function ShopMobileNav() {
  const pathname = usePathname();
  const cart = useCart();
  const wishlist = useWishlist();
  // Leave the thumb zone to the buy bar and full-page forms.
  if (/^\/shop\/(device\/|accessory\/|checkout|repair\/booking|trade-in\/evaluate)/.test(pathname)) return null;

  const active = pathname === "/shop/accessories" ? "/shop/catalog" : pathname;
  return (
    <div className={`lg:hidden ${styles.spacer}`}>
      {!cart.hasActiveOverlay && (
        <nav aria-label="Основна навігація магазину" className={styles.tabs}>
          {tabs.map(({ href, icon: Icon, label }) => {
            const count = href === "/shop/cart" && cart.hydrated ? cart.totalItems
              : href === "/shop/wishlist" && wishlist.hydrated ? wishlist.items.length : 0;
            return (
              <Link key={href} href={href} aria-current={active === href ? "page" : undefined}>
                <MarketIcon name={Icon} size={23} />
                {label}
                {count > 0 && <b>{count}</b>}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
