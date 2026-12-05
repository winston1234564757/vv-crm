import { useState, useMemo } from "react";
import { Device, Accessory, Part, Service, CartItem, CatalogItem } from "./pos-types";

export type POSCategoryFilter = "all" | "accessory" | "service" | "device" | "part";

export interface POSCatalogEntry {
  key: string;
  id: string;
  item: CatalogItem;
  itemType: "device" | "accessory" | "part" | "service";
  displayName: string;
  price: number;
  cost: number;
  stock: number | null;
  inCartQty: number;
  imei: string | null;
  sku: string | null;
  subType: string | null;
  photoUrl: string | null;
}

export interface POSRecommendation {
  item: Accessory | Part | Service;
  type: "accessory" | "part" | "service";
  reason: string;
  priority: number;
}

const MODEL_TOKENS = [
  "iphone 17 pro max",
  "iphone 17 pro",
  "iphone 17",
  "iphone 16 pro max",
  "iphone 16 pro",
  "iphone 16",
  "iphone 15 pro max",
  "iphone 15 pro",
  "iphone 15",
  "iphone 14 pro max",
  "iphone 14 pro",
  "iphone 14 plus",
  "iphone 14",
  "iphone 13 pro max",
  "iphone 13 pro",
  "iphone 13",
  "iphone 12 pro max",
  "iphone 12 pro",
  "iphone 12",
  "iphone 11 pro max",
  "iphone 11 pro",
  "iphone 11",
  "redmi note 13 pro",
  "redmi note 13",
  "redmi note 12",
  "redmi note 11",
  "redmi note 10",
  "redmi note 9",
  "redmi 15c",
  "redmi 15",
  "redmi 14c",
  "redmi 13c",
  "redmi 13",
  "redmi 12c",
  "redmi 12",
  "redmi 10c",
  "redmi 9a",
  "redmi 9",
  "poco m6",
  "poco c65",
  "poco c75",
  "a56",
  "a54",
  "a52",
  "a36",
  "a32",
  "a24",
  "a14",
  "a12",
  "a07",
  "a06",
  "a04",
  "m32",
  "s24 fe",
];

function extractModelToken(text: string): string | null {
  const lower = text.toLowerCase();
  for (const token of MODEL_TOKENS) {
    if (lower.includes(token)) return token;
  }
  return null;
}

export function usePOSCatalog(
  devices: Device[],
  accessories: Accessory[],
  parts: Part[],
  services: Service[],
  cart: CartItem[],
) {
  const [activeCategory, setActiveCategory] = useState<POSCategoryFilter>("all");
  const [activeAccessoryCategory, setActiveAccessoryCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cart) {
      map.set(`${c.item_type}:${c.id}`, c.quantity);
    }
    return map;
  }, [cart]);

  const inStockDevices = useMemo(() => {
    const cartDeviceIds = new Set(
      cart.filter((c) => c.item_type === "device").map((c) => c.id),
    );
    return devices.filter((d) => d.status === "in_stock" && !cartDeviceIds.has(d.id));
  }, [devices, cart]);

  const activeAccessories = useMemo(() => {
    return accessories.filter((a) => a.stock > 0 && a.status === "active");
  }, [accessories]);

  const activeParts = useMemo(() => {
    return parts.filter((p) => p.stock > 0);
  }, [parts]);

  const activeServices = useMemo(() => {
    return services.filter((s) => s.status === "active");
  }, [services]);

  const allEntries = useMemo<POSCatalogEntry[]>(() => {
    const entries: POSCatalogEntry[] = [];

    for (const d of inStockDevices) {
      entries.push({
        key: `device:${d.id}`,
        id: d.id,
        item: d,
        itemType: "device",
        displayName: `${d.brand || ""} ${d.model || ""}`.trim() || "Пристрій",
        price: d.price,
        cost: (d.cost_price || 0) + (d.repair_cost || 0),
        stock: 1,
        inCartQty: cartQtyMap.get(`device:${d.id}`) ?? 0,
        imei: d.imei || null,
        sku: null,
        subType: null,
        photoUrl: d.photo_urls && d.photo_urls.length > 0 ? d.photo_urls[0] : null,
      });
    }

    for (const a of activeAccessories) {
      entries.push({
        key: `accessory:${a.id}`,
        id: a.id,
        item: a,
        itemType: "accessory",
        displayName: a.name,
        price: a.price,
        cost: a.cost_price || 0,
        stock: a.stock,
        inCartQty: cartQtyMap.get(`accessory:${a.id}`) ?? 0,
        imei: null,
        sku: a.sku || null,
        subType: a.type || null,
        photoUrl: a.photo_urls && a.photo_urls.length > 0 ? a.photo_urls[0] : null,
      });
    }

    for (const s of activeServices) {
      entries.push({
        key: `service:${s.id}`,
        id: s.id,
        item: s,
        itemType: "service",
        displayName: s.name,
        price: s.price,
        cost: 0,
        stock: null,
        inCartQty: cartQtyMap.get(`service:${s.id}`) ?? 0,
        imei: null,
        sku: null,
        subType: null,
        photoUrl: s.photo_urls && s.photo_urls.length > 0 ? s.photo_urls[0] : null,
      });
    }

    for (const p of activeParts) {
      entries.push({
        key: `part:${p.id}`,
        id: p.id,
        item: p,
        itemType: "part",
        displayName: p.name,
        price: p.price || 0,
        cost: p.cost_price || 0,
        stock: p.stock,
        inCartQty: cartQtyMap.get(`part:${p.id}`) ?? 0,
        imei: null,
        sku: p.sku || null,
        subType: null,
        photoUrl: p.photo_urls && p.photo_urls.length > 0 ? p.photo_urls[0] : null,
      });
    }

    return entries;
  }, [inStockDevices, activeAccessories, activeServices, activeParts, cartQtyMap]);

  const counts = useMemo(
    () => ({
      all: allEntries.length,
      accessory: activeAccessories.length,
      service: activeServices.length,
      device: inStockDevices.length,
      part: activeParts.length,
    }),
    [
      allEntries.length,
      activeAccessories.length,
      activeServices.length,
      inStockDevices.length,
      activeParts.length,
    ],
  );

  const filteredCatalogEntries = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();

    return allEntries.filter((entry) => {
      if (activeCategory !== "all" && entry.itemType !== activeCategory) {
        return false;
      }
      if (
        activeCategory === "accessory" &&
        activeAccessoryCategory !== "all" &&
        entry.subType !== activeAccessoryCategory
      ) {
        return false;
      }
      if (!query) return true;

      return (
        entry.displayName.toLowerCase().includes(query) ||
        (entry.imei && entry.imei.toLowerCase().includes(query)) ||
        (entry.sku && entry.sku.toLowerCase().includes(query))
      );
    });
  }, [allEntries, activeCategory, activeAccessoryCategory, searchQuery]);

  /**
   * Контекстна матриця крос-сейлів (без випадкового фолбеку на найдорожчі павербанки):
   * 1. Автомобільні товари: Автотримач ↔ АЗП / FM-модулятор ↔ Bluetooth-трансмітер ↔ AUX-кабель
   * 2. Блок живлення (МЗП без кабелю) → Кабель під відповідний роз'єм (USB-C або USB-A)
   * 3. Кабель зарядки → МЗП під відповідний роз'єм або компактний Павербанк
   * 4. Чохол / Захисне скло / Дисплей / Телефон → Скло / Чохол / Скло камери ТОЧНО під цю модель + Чистка динаміків
   * 5. Аудіо (AUX кабель / дротові навушники) ↔ Перехідник 3.5мм (Lightning / Type-C)
   * 6. Смарт-годинник ↔ Ремінець для годинника
   * 7. Термопаста / ПК-периферія → OTG-перехідники USB 3.0 та сервісна послуга Налаштування
   */
  const recommendations = useMemo<POSRecommendation[]>(() => {
    if (cart.length === 0) return [];

    const recs: POSRecommendation[] = [];
    const addedKeys = new Set<string>();

    const isAlreadyInCart = (id: string, type: string) =>
      cart.some((c) => c.id === id && c.item_type === type);

    const pushRec = (
      item: Accessory | Part | Service,
      type: "accessory" | "part" | "service",
      reason: string,
      priority: number,
    ) => {
      const key = `${type}:${item.id}`;
      if (isAlreadyInCart(item.id, type) || addedKeys.has(key)) return;
      addedKeys.add(key);
      recs.push({ item, type, reason, priority });
    };

    const cartLowerNames = cart.map((c) => c.name.toLowerCase());
    const anyMatch = (keywords: string[]) =>
      cartLowerNames.some((name) => keywords.some((kw) => name.includes(kw)));

    // Витягуємо моделі телефонів із позицій у кошику (якщо є)
    const cartModelTokens = new Set<string>();
    for (const name of cartLowerNames) {
      const token = extractModelToken(name);
      if (token) cartModelTokens.add(token);
    }

    // ── 1. АВТОМОБІЛЬНА ЕКОСИСТЕМА (Автотримач ↔ АЗП / FM-модулятор / Трансмітер / AUX) ──
    const hasCarHolder = anyMatch(["автотримач", "air outlet", "тримач"]);
    const hasCarChargerOrFm = anyMatch(["азп", "модулятор", "трансмітер", "ресивер"]);

    if (hasCarHolder) {
      for (const acc of activeAccessories) {
        const n = acc.name.toLowerCase();
        if (n.includes("азп") || n.includes("модулятор")) {
          pushRec(acc, "accessory", "Зарядка в авто", 100);
        } else if (n.includes("трансмітер") || n.includes("ресивер")) {
          pushRec(acc, "accessory", "Bluetooth в авто", 95);
        } else if (n.includes("aux")) {
          pushRec(acc, "accessory", "Аудіо в авто", 85);
        } else if (acc.type === "cable" && (n.includes("1m") || n.includes("1.2m"))) {
          pushRec(acc, "accessory", "Кабель в авто", 75);
        }
      }
    }

    if (hasCarChargerOrFm) {
      for (const acc of activeAccessories) {
        const n = acc.name.toLowerCase();
        if (n.includes("автотримач")) {
          pushRec(acc, "accessory", "Тримач в авто", 100);
        } else if (n.includes("aux") || (acc.type === "cable" && n.includes("type-c"))) {
          pushRec(acc, "accessory", "До автозарядки", 85);
        }
      }
    }

    // ── 2. МОДЕЛЬНИЙ ЗАХИСТ (Скло ↔ Чохол ↔ Скло камери ↔ Телефон + Чистка динаміків) ──
    const hasCase = anyMatch(["чохол", "чехол"]);
    const hasGlass = anyMatch(["захисне скло", "захисне 2.5d", "плівк"]);
    const hasDisplayPart = anyMatch(["дисплей", "екран"]);
    const hasDevice = cart.some((c) => c.item_type === "device");

    if (cartModelTokens.size > 0 && (hasCase || hasGlass || hasDisplayPart || hasDevice)) {
      for (const token of cartModelTokens) {
        for (const acc of activeAccessories) {
          const n = acc.name.toLowerCase();
          if (!n.includes(token)) continue;

          if (hasCase && acc.type === "screen_protector") {
            pushRec(acc, "accessory", `Скло під ${token.toUpperCase()}`, 100);
          } else if (hasGlass && acc.type === "case") {
            pushRec(acc, "accessory", `Чохол під ${token.toUpperCase()}`, 100);
          } else if (hasGlass && n.includes("на камеру")) {
            pushRec(acc, "accessory", "Захист камери", 95);
          } else if ((hasDisplayPart || hasDevice) && (acc.type === "screen_protector" || acc.type === "case")) {
            pushRec(acc, "accessory", `Захист під ${token.toUpperCase()}`, 100);
          }
        }
      }
    }

    if (hasDevice) {
      for (const srv of activeServices) {
        if (srv.name.toLowerCase().includes("налаштування")) {
          pushRec(srv, "service", "До нового пристрою", 92);
        }
      }
      for (const acc of activeAccessories) {
        if (acc.type === "charger" && acc.name.toLowerCase().includes("мзп")) {
          pushRec(acc, "accessory", "Швидка зарядка", 85);
        }
      }
    }

    if (hasGlass || hasCase || hasDisplayPart) {
      for (const srv of activeServices) {
        if (srv.name.toLowerCase().includes("чистка динамік")) {
          pushRec(srv, "service", "Популярна послуга", 88);
        }
      }
    }

    // ── 3. ЗАРЯДНІ БЛОКИ (МЗП) ↔ КАБЕЛІ ПІД ВІДПОВІДНИЙ РОЗ'ЄМ ──
    const hasWallChargerWithoutCable = cartLowerNames.some(
      (n) => n.includes("мзп") && !n.includes("+ кабель") && !n.includes("з кабелем"),
    );
    if (hasWallChargerWithoutCable) {
      const needsTypeC = anyMatch(["usb-c", "1c", "2c", "pd"]);
      for (const acc of activeAccessories) {
        if (acc.type !== "cable") continue;
        const n = acc.name.toLowerCase();
        if (n.includes("aux")) continue;
        if (needsTypeC && n.includes("type-c to")) {
          pushRec(acc, "accessory", "Кабель під USB-C блок", 95);
        } else if (!needsTypeC && n.includes("usb to")) {
          pushRec(acc, "accessory", "Кабель під USB-A блок", 95);
        }
      }
    }

    const hasChargingCable = cartLowerNames.some(
      (n) => (n.includes("кабель") || n.includes("дата кабель")) && !n.includes("aux"),
    );
    if (hasChargingCable) {
      const isTypeCCable = anyMatch(["type-c to"]);
      for (const acc of activeAccessories) {
        const n = acc.name.toLowerCase();
        if (acc.type === "charger" && n.includes("мзп") && !n.includes("+ кабель")) {
          if (isTypeCCable && (n.includes("usb-c") || n.includes("1c") || n.includes("pd"))) {
            pushRec(acc, "accessory", "Блок під цей кабель", 95);
          } else if (!isTypeCCable && n.includes("usb-a")) {
            pushRec(acc, "accessory", "Блок під цей кабель", 95);
          }
        } else if (acc.type === "powerbank") {
          pushRec(acc, "accessory", "Павербанк у дорогу", 80);
        }
      }
    }

    // ── 4. ПАВЕРБАНКИ → КАБЕЛЬ / ШВИДКИЙ БЛОК PD ──
    const hasPowerbank = anyMatch(["power bank", "павербанк", "портативна батарея", "портативний зп"]);
    if (hasPowerbank) {
      for (const acc of activeAccessories) {
        const n = acc.name.toLowerCase();
        if (acc.type === "cable" && n.includes("type-c to")) {
          pushRec(acc, "accessory", "Кабель до павербанка", 92);
        } else if (acc.type === "charger" && (n.includes("30w") || n.includes("45w") || n.includes("65w") || n.includes("67w"))) {
          pushRec(acc, "accessory", "Швидка зарядка павербанка", 88);
        }
      }
    }

    // ── 5. АУДІО / НАВУШНИКИ / AUX ↔ ПЕРЕХІДНИКИ 3.5MM ──
    const hasAuxOrWiredAudio = anyMatch(["aux", "стерео навушники"]);
    const hasAudioAdapter = anyMatch(["на 3.5mm"]);
    const hasWirelessAudio = anyMatch(["tws", "бездротові", "колонка"]);

    if (hasAuxOrWiredAudio) {
      for (const acc of activeAccessories) {
        if (acc.name.toLowerCase().includes("на 3.5mm")) {
          pushRec(acc, "accessory", "Перехідник під 3.5мм", 96);
        }
      }
    }
    if (hasAudioAdapter) {
      for (const acc of activeAccessories) {
        const n = acc.name.toLowerCase();
        if (n.includes("aux") || n.includes("стерео навушники")) {
          pushRec(acc, "accessory", "До аудіо-перехідника", 96);
        }
      }
    }
    if (hasWirelessAudio) {
      for (const acc of activeAccessories) {
        const n = acc.name.toLowerCase();
        if (acc.type === "charger" && n.includes("мзп")) {
          pushRec(acc, "accessory", "Блок зарядки", 85);
        }
      }
    }

    // ── 6. СМАРТ-ГОДИННИК ↔ РЕМІНЕЦЬ ──
    const hasWatch = anyMatch(["watch", "годинник"]);
    const hasStrap = anyMatch(["ремінець"]);
    if (hasWatch) {
      for (const acc of activeAccessories) {
        if (acc.name.toLowerCase().includes("ремінець")) {
          pushRec(acc, "accessory", "Ремінець до годинника", 100);
        }
      }
    }
    if (hasStrap) {
      for (const acc of activeAccessories) {
        if (acc.name.toLowerCase().includes("watch")) {
          pushRec(acc, "accessory", "Смарт-годинник", 95);
        }
      }
    }

    // ── 7. ТЕРМОПАСТА / ПК / СЕРВІС (Arctic MX-4, клавіатура, шлейф, плата) ──
    const hasPcOrServiceItem = anyMatch(["mx-4", "термопаст", "keyboard", "клавіатур", "шлейф", "sub board"]);
    if (hasPcOrServiceItem) {
      for (const srv of activeServices) {
        const n = srv.name.toLowerCase();
        if (n.includes("налаштування") || n.includes("чистка")) {
          pushRec(srv, "service", "Сервісна послуга", 95);
        }
      }
      for (const acc of activeAccessories) {
        const n = acc.name.toLowerCase();
        if (n.includes("перехідник") && n.includes("usb")) {
          pushRec(acc, "accessory", "USB/OTG перехідник", 88);
        }
      }
    }

    return recs
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 3);
  }, [cart, activeAccessories, activeServices]);

  return {
    activeCategory,
    setActiveCategory,
    activeAccessoryCategory,
    setActiveAccessoryCategory,
    searchQuery,
    setSearchQuery,
    counts,
    inStockDevices,
    activeAccessories,
    activeParts,
    activeServices,
    filteredCatalogEntries,
    recommendations,
  };
}
