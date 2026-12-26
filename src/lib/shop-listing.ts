import { parseShopFilterState, serializeShopFilterState } from "./shop-filters";

// Never retain attribution, private keys or a caller-provided redirect URL.
export function publicListing(path: string, search: string) {
  if (path !== "/shop/catalog" && path !== "/shop/accessories") return null;
  const params = new URLSearchParams(search);
  const defaultTab = path === "/shop/catalog" ? "devices" : "accessories";
  const state = parseShopFilterState(params);
  if (!params.has("tab")) state.tab = defaultTab;
  const safe = serializeShopFilterState(state, defaultTab);
  if (params.get("view") === "grid") safe.set("view","grid");
  return path + (safe.size ? "?" + safe.toString() : "");
}

type Visit = { product:string; listing:string; top:number; time:number };
let fallback:Visit|null=null;
const key="mm.shop.last-listing";

export function rememberListing(product:string,listing:string,top:number) {
  fallback={product,listing,top,time:Date.now()};
  try { sessionStorage.setItem(key, JSON.stringify(fallback)); } catch { /* tab memory */ }
}

export function listingVisit():Visit|null {
  let visit=fallback;
  try {
    if(!visit)visit=JSON.parse(sessionStorage.getItem(key)??"null");
  } catch { return null; }
  if(!visit || typeof visit.listing!=="string" || typeof visit.product!=="string" ||
     !/^\/shop\/(device|accessory)\/[\w-]+$/.test(visit.product) ||
     !Number.isFinite(visit.time) || !Number.isFinite(visit.top) ||
     Date.now()-visit.time>30*60_000) return null;
  const [path,query=""]=visit.listing.split("?");
  const listing=publicListing(path,query);
  return listing ? {...visit,listing} : null;
}

export function forgetListing() {
  fallback=null;
  try { sessionStorage.removeItem(key); } catch { /* tab memory */ }
}
