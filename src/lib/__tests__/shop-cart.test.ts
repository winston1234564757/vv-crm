import { describe, it, expect } from "vitest";
import {
  PROMO_STORAGE_KEY,
  accessoryToCartCandidate,
  addItemToCart,
  deviceToCartCandidate,
  getCartTotals,
  hasAnyActiveOverlay,
  parseStoredCart,
  parseStoredPromo,
  removeCartItem,
  updateCartItemQty,
  type CartItem,
  type CartItemCandidate,
  type ShopOverlayId,
} from "@/lib/shop-cart";
import type {
  PublicShopAccessory,
  PublicShopDevice,
  ValidatedPromoOffer,
} from "@/types/shop";

const deviceCandidate: CartItemCandidate = {
  item_type: "device",
  item_id: "dev-1",
  title: "Apple iPhone 15 Pro",
  subtitle: "256GB · Natural Titanium · Grade A (Ідеальний)",
  price: 38500,
  max_quantity: 1,
  photo_url: "https://example.supabase.co/storage/v1/object/public/shop/iphone.jpg",
};

const accessoryCandidate: CartItemCandidate = {
  item_type: "accessory",
  item_id: "acc-1",
  title: "Кабель USB-C 60W",
  subtitle: "iPhone 15 · 60 Вт",
  price: 450,
  max_quantity: 3,
  photo_url: null,
};

describe("shop-cart pure domain logic", () => {
  it("caps unique device quantity at 1 even when added twice or with qty > 1", () => {
    let items: CartItem[] = [];

    items = addItemToCart(items, deviceCandidate, 5);
    expect(items).toHaveLength(1);
    expect(items[0].quantity).toBe(1);
    expect(items[0].max_quantity).toBe(1);

    items = addItemToCart(items, deviceCandidate, 1);
    expect(items).toHaveLength(1);
    expect(items[0].quantity).toBe(1);
  });

  it("respects accessory max_quantity stock limit and ignores out-of-stock items", () => {
    let items: CartItem[] = [];

    const outOfStock: CartItemCandidate = {
      ...accessoryCandidate,
      item_id: "acc-oos",
      max_quantity: 0,
    };
    items = addItemToCart(items, outOfStock, 1);
    expect(items).toEqual([]);

    items = addItemToCart(items, accessoryCandidate, 2);
    expect(items).toHaveLength(1);
    expect(items[0].quantity).toBe(2);

    // Adding 5 more should cap at max_quantity = 3
    items = addItemToCart(items, accessoryCandidate, 5);
    expect(items).toHaveLength(1);
    expect(items[0].quantity).toBe(3);
  });

  it("updates quantity, removes item at 0 or negative, and caps at max_quantity", () => {
    let items: CartItem[] = [];
    items = addItemToCart(items, deviceCandidate);
    items = addItemToCart(items, accessoryCandidate, 1);

    // Accessory caps at max_quantity = 3
    items = updateCartItemQty(items, "accessory", "acc-1", 10);
    expect(items.find((i) => i.item_id === "acc-1")?.quantity).toBe(3);

    // Device stays capped at 1 even via updateCartItemQty
    items = updateCartItemQty(items, "device", "dev-1", 4);
    expect(items.find((i) => i.item_id === "dev-1")?.quantity).toBe(1);

    // Setting quantity to 0 removes the accessory
    items = updateCartItemQty(items, "accessory", "acc-1", 0);
    expect(items).toHaveLength(1);
    expect(items[0].item_id).toBe("dev-1");

    // Negative quantity removes item too
    items = updateCartItemQty(items, "device", "dev-1", -2);
    expect(items).toEqual([]);
  });

  it("removes matching items cleanly without mutating unrelated ones", () => {
    let items: CartItem[] = [];
    items = addItemToCart(items, deviceCandidate);
    items = addItemToCart(items, accessoryCandidate, 2);

    const next = removeCartItem(items, "device", "dev-1");
    expect(next).toHaveLength(1);
    expect(next[0].item_type).toBe("accessory");
    expect(next[0].item_id).toBe("acc-1");
  });

  it("computes totalItems and subtotal accurately", () => {
    let items: CartItem[] = [];
    items = addItemToCart(items, deviceCandidate); // 38500 * 1
    items = addItemToCart(items, accessoryCandidate, 2); // 450 * 2

    expect(getCartTotals(items)).toEqual({
      totalItems: 3,
      subtotal: 39400,
    });
    expect(getCartTotals([])).toEqual({
      totalItems: 0,
      subtotal: 0,
    });
  });

  it("safely parses localStorage JSON and discards corrupt, non-array, or invalid entries", () => {
    expect(parseStoredCart(null)).toEqual([]);
    expect(parseStoredCart("")).toEqual([]);
    expect(parseStoredCart("{not valid json")).toEqual([]);
    expect(parseStoredCart('{"item_id":"x"}')).toEqual([]);
    expect(parseStoredCart("42")).toEqual([]);

    const mixedPayload = JSON.stringify([
      {
        item_type: "device",
        item_id: "dev-1",
        title: "iPhone 15",
        subtitle: null,
        price: 30000,
        quantity: 5, // should clamp to 1 for device
        max_quantity: 5,
        photo_url: null,
      },
      {
        item_type: "device",
        item_id: "dev-1", // duplicate key should be dropped
        title: "Duplicate iPhone 15",
        subtitle: null,
        price: 30000,
        quantity: 1,
        max_quantity: 1,
        photo_url: null,
      },
      {
        item_type: "accessory",
        item_id: "acc-1",
        title: "Чохол",
        subtitle: "MagSafe",
        price: 600,
        quantity: 4, // should clamp to max_quantity = 2
        max_quantity: 2,
        photo_url: "https://example.supabase.co/storage/v1/object/public/shop/case.jpg",
      },
      {
        item_type: "service", // invalid item_type for cart
        item_id: "svc-1",
        title: "Заміна батареї",
        price: 1500,
        quantity: 1,
        max_quantity: 1,
      },
      {
        item_type: "accessory",
        item_id: "acc-bad-price",
        title: "Broken",
        price: -100,
        quantity: 1,
        max_quantity: 5,
      },
      null,
      "corrupt",
    ]);

    const parsed = parseStoredCart(mixedPayload);
    expect(parsed).toEqual([
      {
        item_type: "device",
        item_id: "dev-1",
        title: "iPhone 15",
        subtitle: null,
        price: 30000,
        quantity: 1,
        max_quantity: 1,
        photo_url: null,
      },
      {
        item_type: "accessory",
        item_id: "acc-1",
        title: "Чохол",
        subtitle: "MagSafe",
        price: 600,
        quantity: 2,
        max_quantity: 2,
        photo_url: "https://example.supabase.co/storage/v1/object/public/shop/case.jpg",
      },
    ]);
  });

  it("maps PublicShopDevice and PublicShopAccessory DTOs to cart candidates", () => {
    const device: PublicShopDevice = {
      id: "d-100",
      type: "phone",
      brand: "Apple",
      model: "iPhone 14",
      storage: "128GB",
      ram: null,
      cpu: null,
      gpu: null,
      screen_size: null,
      charging_port: null,
      max_charging_watts: null,
      color: "Midnight",
      battery_health: 92,
      condition_grade: "perfect",
      condition_description: null,
      original_box: true,
      accessories_included: null,
      warranty_months: 3,
      price: 22500,
      old_price: null,
      promo_badge: null,
      is_featured: false,
      description: null,
      photo_urls: ["https://example.supabase.co/storage/v1/object/public/shop/14.jpg"],
      status: "in_stock",
      created_at: "2026-11-01T10:00:00Z",
    };

    const acc: PublicShopAccessory = {
      id: "a-200",
      type: "charger",
      name: "Блок живлення Anker 30W",
      price: 790,
      old_price: 990,
      promo_badge: null,
      is_featured: false,
      stock: 6,
      description: null,
      photo_urls: [],
      compatible_model: "iPhone / iPad",
      screen_size: null,
      connector_in: "Type-C",
      connector_out: "USB-C",
      ports_count: 1,
      power_watts: 30,
      warranty_months: 6,
      status: "in_stock",
    };

    expect(deviceToCartCandidate(device)).toEqual({
      item_type: "device",
      item_id: "d-100",
      title: "Apple iPhone 14",
      subtitle: "128GB · Midnight · Grade A (Ідеальний)",
      price: 22500,
      max_quantity: 1,
      photo_url: "https://example.supabase.co/storage/v1/object/public/shop/14.jpg",
      category_type: "phone",
      old_price: null,
    });

    expect(accessoryToCartCandidate(acc)).toEqual({
      item_type: "accessory",
      item_id: "a-200",
      title: "Блок живлення Anker 30W",
      subtitle: "iPhone / iPad · 30 Вт",
      price: 790,
      max_quantity: 6,
      photo_url: null,
      category_type: "charger",
      old_price: 990,
    });
  });

  it("preserves valid category_type/old_price and ignores corrupt optional metadata without dropping legacy items", () => {
    const payload = JSON.stringify([
      {
        item_type: "device",
        item_id: "dev-valid",
        title: "iPhone 15",
        subtitle: null,
        price: 30000,
        quantity: 1,
        max_quantity: 1,
        photo_url: null,
        category_type: "phone",
        old_price: 34000,
      },
      {
        item_type: "accessory",
        item_id: "acc-corrupt-meta",
        title: "Чохол",
        subtitle: null,
        price: 500,
        quantity: 2,
        max_quantity: 5,
        photo_url: null,
        category_type: 12345,
        old_price: "bad-price",
      },
    ]);

    expect(parseStoredCart(payload)).toEqual([
      {
        item_type: "device",
        item_id: "dev-valid",
        title: "iPhone 15",
        subtitle: null,
        price: 30000,
        quantity: 1,
        max_quantity: 1,
        photo_url: null,
        category_type: "phone",
        old_price: 34000,
      },
      {
        item_type: "accessory",
        item_id: "acc-corrupt-meta",
        title: "Чохол",
        subtitle: null,
        price: 500,
        quantity: 2,
        max_quantity: 5,
        photo_url: null,
      },
    ]);
  });

  describe("parseStoredPromo", () => {
    const validPromo: ValidatedPromoOffer = {
      code: "SPRING15",
      source: "promotion",
      title: "Весняна знижка",
      discountType: "percent",
      discountValue: 15,
      minOrderAmount: 1000,
      maxDiscountAmount: 2500,
      appliesTo: "all",
      startsAt: "2026-03-01T00:00:00.000Z",
      endsAt: "2026-05-31T23:59:59.000Z",
    };

    it("exports the expected PROMO_STORAGE_KEY and parses valid ValidatedPromoOffer JSON", () => {
      expect(PROMO_STORAGE_KEY).toBe("vv_shop_promo_v1");
      expect(parseStoredPromo(JSON.stringify(validPromo))).toEqual({
        ...validPromo,
      });

      const partnerFixedPromo: ValidatedPromoOffer = {
        code: "vvc-2026",
        source: "partner",
        title: "Партнерська знижка",
        discountType: "fixed",
        discountValue: 500,
        minOrderAmount: 0,
        maxDiscountAmount: null,
        appliesTo: "devices",
        startsAt: null,
        endsAt: null,
      };
      expect(parseStoredPromo(JSON.stringify(partnerFixedPromo))).toEqual({
        ...partnerFixedPromo,
        code: "VVC-2026",
      });
    });

    it("rejects null, empty, corrupt JSON, and non-object values without throwing", () => {
      expect(parseStoredPromo(null)).toBeNull();
      expect(parseStoredPromo("")).toBeNull();
      expect(parseStoredPromo("   ")).toBeNull();
      expect(parseStoredPromo("{bad json")).toBeNull();
      expect(parseStoredPromo("[]")).toBeNull();
      expect(parseStoredPromo('"SPRING15"')).toBeNull();
      expect(parseStoredPromo("123")).toBeNull();
    });

    it("rejects missing fields, invalid discount types, and non-positive discountValue", () => {
      const { code: _omittedCode, ...missingCode } = validPromo;
      void _omittedCode;
      expect(parseStoredPromo(JSON.stringify(missingCode))).toBeNull();

      const { title: _omittedTitle, ...missingTitle } = validPromo;
      void _omittedTitle;
      expect(parseStoredPromo(JSON.stringify(missingTitle))).toBeNull();

      expect(
        parseStoredPromo(JSON.stringify({ ...validPromo, code: "   " })),
      ).toBeNull();
      expect(
        parseStoredPromo(JSON.stringify({ ...validPromo, source: "unknown" })),
      ).toBeNull();
      expect(
        parseStoredPromo(JSON.stringify({ ...validPromo, discountType: "bogo" })),
      ).toBeNull();
      expect(
        parseStoredPromo(JSON.stringify({ ...validPromo, appliesTo: "services" })),
      ).toBeNull();
      expect(
        parseStoredPromo(JSON.stringify({ ...validPromo, discountValue: 0 })),
      ).toBeNull();
      expect(
        parseStoredPromo(JSON.stringify({ ...validPromo, discountValue: -10 })),
      ).toBeNull();
      expect(
        parseStoredPromo(JSON.stringify({ ...validPromo, discountValue: "15" })),
      ).toBeNull();
      expect(
        parseStoredPromo(JSON.stringify({ ...validPromo, minOrderAmount: -1 })),
      ).toBeNull();
      expect(
        parseStoredPromo(JSON.stringify({ ...validPromo, maxDiscountAmount: -50 })),
      ).toBeNull();
      expect(
        parseStoredPromo(JSON.stringify({ ...validPromo, startsAt: "not-a-date" })),
      ).toBeNull();
    });
  });

  describe("hasAnyActiveOverlay", () => {
    const allOverlayIds: ShopOverlayId[] = [
      "search",
      "menu",
      "trade-in",
      "cart",
      "checkout",
      "service",
      "filters",
      "wishlist",
      "lightbox",
    ];

    it("returns false when no overlays are active in Set or Record", () => {
      expect(hasAnyActiveOverlay(new Set<ShopOverlayId>())).toBe(false);
      expect(
        hasAnyActiveOverlay({
          search: false,
          menu: false,
          "trade-in": false,
          cart: false,
          checkout: false,
          service: false,
          filters: false,
          wishlist: false,
          lightbox: false,
        }),
      ).toBe(false);
    });

    it("returns true when any overlay flag is active", () => {
      for (const id of allOverlayIds) {
        expect(hasAnyActiveOverlay(new Set<ShopOverlayId>([id]))).toBe(true);

        const record: Record<ShopOverlayId, boolean> = {
          search: false,
          menu: false,
          "trade-in": false,
          cart: false,
          checkout: false,
          service: false,
          filters: false,
          wishlist: false,
          lightbox: false,
        };
        record[id] = true;
        expect(hasAnyActiveOverlay(record)).toBe(true);
      }
    });
  });
});
