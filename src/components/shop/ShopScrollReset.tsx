"use client";

import { listingVisit, forgetListing } from "@/lib/shop-listing";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Resets window scroll to the top when navigating between /shop routes
 * without affecting in-page query-param filter updates (`scroll: false`).
 */
export function ShopScrollReset() {
  const pathname = usePathname();
  const prevPathnameRef = useRef<string | null>(null);

  useEffect(() => {
    if (prevPathnameRef.current === null) {
      prevPathnameRef.current = pathname;
      return;
    }

    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      const visit=listingVisit();
      if(visit && pathname!==visit.product && !pathname.startsWith(visit.product+"/") && pathname!==visit.listing.split("?")[0])forgetListing();
      if (!window.location.hash) {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }
    }
  }, [pathname]);

  return null;
}
