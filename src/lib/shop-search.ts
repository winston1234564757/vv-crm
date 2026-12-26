import { formatCapacity } from "./shop-filters";
import {matchesAccessoryVariant,matchesShopQuery,normalizeShopText} from "./shop-query";
import {extractFullAccessorySpecs,formatMarketingAccessoryName} from "./accessories-specs";
import {
  accessoryType,
  deviceType,
  labelOf,
  serviceCategory,
} from "@/lib/domain-labels";
import type {
  PublicShopAccessory,
  PublicShopCatalog,
  PublicShopDevice,
  PublicShopService,
  ShopSearchResultItem,
} from "@/types/shop";

interface SearchCandidate {
  item: ShopSearchResultItem;
  primaryTitle: string;
  secondaryAlias: string;
  searchableFields: string[];
  fittedModels?: string | null;
}

function normalizeText(value: string | null | undefined): string {
  return normalizeShopText(value);
}

function joinNonEmpty(
  parts: ReadonlyArray<string | null | undefined>,
  separator: string,
): string {
  return parts
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean)
    .join(separator);
}

function buildDeviceCandidate(device: PublicShopDevice): SearchCandidate {
  const categoryLabel = labelOf(deviceType, device.type).label;
  const brandModel = joinNonEmpty([device.brand, device.model], " ");
  const title = brandModel || categoryLabel;
  const subtitleText = joinNonEmpty([formatCapacity(device.storage), device.ram && formatCapacity(device.ram) + " RAM", device.color], " • ");

  return {
    item: {
      kind: "device",
      id: device.id,
      title,
      subtitle: subtitleText || null,
      categoryLabel,
      price: device.price,
      old_price: device.old_price,
      promo_badge: device.promo_badge,
      photo_url: device.photo_urls[0] ?? null,
      inStock: device.status === "in_stock",
      href: `/shop/device/${device.id}`,
    },
    primaryTitle: normalizeText(title),
    secondaryAlias: normalizeText(device.model),
    searchableFields: [
      title,
      device.brand ?? "",
      device.model ?? "",
      categoryLabel, device.ram ?? "", device.description ?? "",
      device.storage ?? "",
      device.color ?? "",
    ],
  };
}

function buildAccessoryCandidate(accessory: PublicShopAccessory): SearchCandidate {
  const categoryLabel = labelOf(accessoryType, accessory.type).label;
  const title = accessory.name.trim();
  const specs=extractFullAccessorySpecs(accessory);
  const displayTitle=formatMarketingAccessoryName(accessory);
  const subtitleText = accessory.compatible_model?.trim() ?? "";

  return {
    item: {
      kind: "accessory",
      id: accessory.id,
      title: displayTitle,
      subtitle: subtitleText || null,
      categoryLabel,
      price: accessory.price,
      old_price: accessory.old_price,
      promo_badge: accessory.promo_badge,
      photo_url: accessory.photo_urls[0] ?? null,
      inStock: accessory.stock > 0,
      href: `/shop/accessory/${accessory.id}`,
    },
    primaryTitle: normalizeText(title),
    secondaryAlias: "",
    fittedModels: accessory.type === "screen_protector" || accessory.type === "case" ? accessory.compatible_model || specs.compat_model : null,
    searchableFields: [title, categoryLabel, displayTitle, specs.power_watts ? specs.power_watts + " Вт" : "", accessory.compatible_model ?? "",specs.compat_model??"",specs.brand??"",accessory.connector_in??"",accessory.connector_out??"",specs.connector_in??"",specs.connector_out??"",accessory.description??""],
  };
}

function buildServiceCandidate(service: PublicShopService): SearchCandidate {
  const categoryLabel = labelOf(serviceCategory, service.category).label;
  const title = service.name.trim();
  const params = new URLSearchParams({service: service.id});

  return {
    item: {
      kind: "service",
      id: service.id,
      title,
      subtitle: categoryLabel,
      categoryLabel,
      price: service.price,
      old_price: null,
      promo_badge: null,
      photo_url: service.photo_urls[0] ?? null,
      inStock: true,
      href: `/shop/repair/booking?${params.toString()}`,
    },
    primaryTitle: normalizeText(title),
    secondaryAlias: "",
    searchableFields: [title, service.category, categoryLabel,service.description??"", "ремонт"],
  };
}

function scoreCandidate(
  candidate: SearchCandidate,
  normalizedQuery: string,
  tokens: ReadonlyArray<string>,
): number {
  if (!matchesAccessoryVariant(normalizedQuery, candidate.fittedModels)) return -1;
  if (!matchesShopQuery(normalizedQuery,candidate.searchableFields)) return -1;

  let score = 0;
  const { primaryTitle, secondaryAlias } = candidate;

  if (primaryTitle === normalizedQuery) {
    score += 1200;
  } else if (secondaryAlias && secondaryAlias === normalizedQuery) {
    score += 1050;
  } else if (primaryTitle.startsWith(normalizedQuery)) {
    score += 800;
  } else if (secondaryAlias && secondaryAlias.startsWith(normalizedQuery)) {
    score += 650;
  } else {
    const titleIndex = primaryTitle.indexOf(normalizedQuery);
    if (titleIndex !== -1) {
      score += 400 + Math.max(0, 100 - titleIndex * 2);
    }
  }

  const titleWords = primaryTitle.split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    if (titleWords.some((word) => word.startsWith(token))) {
      score += 60;
    } else if (primaryTitle.includes(token)) {
      score += 30;
    } else {
      score += 10;
    }
  }

  return score;
}

/**
 * Searches visible public catalog items across devices, accessories, and services,
 * ranking in-stock items and exact/prefix title matches highest while projecting
 * strictly safe `ShopSearchResultItem` fields.
 */
export function searchPublicShopCatalog(
  catalog: PublicShopCatalog,
  query: string,
  limit = 8,
): ShopSearchResultItem[] {
  const normalizedQuery = normalizeText(query);
  const safeLimit = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 8;

  if (query.trim().length < 2 || !normalizedQuery || safeLimit === 0) {
    return [];
  }

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return [];
  }

  const candidates: SearchCandidate[] = [
    ...catalog.devices.map(buildDeviceCandidate),
    ...catalog.accessories.map(buildAccessoryCandidate),
    ...catalog.services.map(buildServiceCandidate),
  ];

  const scored = candidates
    .map((candidate) => ({
      item: candidate.item,
      score: scoreCandidate(candidate, normalizedQuery, tokens),
    }))
    .filter((entry) => entry.score >= 0);

  scored.sort((a, b) => {
    if (a.item.inStock !== b.item.inStock) {
      return a.item.inStock ? -1 : 1;
    }
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return a.item.title.localeCompare(b.item.title, "uk");
  });

  // In the autocomplete panel, reserve space for matching sections even when
  // a large accessory category would otherwise displace every other result.
  if (safeLimit === 8 && scored.length > safeLimit) {
    const chosen = new Set<typeof scored[number]>();
    for (const entry of scored) {
      if (![...chosen].some(other=>other.item.kind===entry.item.kind)) chosen.add(entry);
      if(chosen.size===3)break;
    }
    for(const entry of scored) {
      if(chosen.size>=safeLimit)break;
      chosen.add(entry);
    }
    return scored.filter(entry=>chosen.has(entry)).map(entry=>entry.item);
  }
  return scored.slice(0, safeLimit).map((entry) => entry.item);
}
