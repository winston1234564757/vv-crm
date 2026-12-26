import { describe, expect, it, vi } from "vitest";
import { resolveCheckout } from "../shop-quick-buy";
import { quickBuyHref, subtractPurchasedItems, type CartItem } from "../shop-cart";
import type { PublicShopAccessory, PublicShopDevice } from "@/types/shop";

const id = "d23f900e-c2f6-431e-85d9-a973b7a1ebf1";
const device = { id, status: "in_stock", price: 12000, brand: "Vivo", model: "X60", photo_urls: [] } as unknown as PublicShopDevice;
const accessory = { id, stock: 3, price: 300, name: "Кабель", photo_urls: [] } as unknown as PublicShopAccessory;
const lookup = { device: async () => device, accessory: async () => accessory };
const purchase = { buy: "device", id, qty: "1" };
const item: CartItem = {
  item_id: id, item_type: "accessory", title: "Кабель", price: 300, photo_url: null,
  quantity: 3, max_quantity: 3, subtitle: null,
};

describe("direct purchase", () => {
  it("keeps standard checkout without product parameters", async () => {
    expect(await resolveCheckout({ utm_source: "story" }, lookup)).toEqual({ mode: "cart" });
  });

  it("uses the catalog for the price and a single device", async () => {
    const params = new URL(quickBuyHref("device", id), "https://shop.test").searchParams;
    expect(await resolveCheckout({ ...Object.fromEntries(params), price: "1" }, lookup))
      .toMatchObject({ mode: "quick", item: { item_id: id, price: 12000, quantity: 1 } });
  });

  it("respects the exact accessory quantity and rejects insufficient stock", async () => {
    const params = { buy: "accessory", id, qty: "2" };
    expect(await resolveCheckout(params, lookup)).toMatchObject({ mode: "quick", item: { quantity: 2, price: 300 } });
    expect(await resolveCheckout({ ...params, qty: "4" }, lookup)).toEqual({ mode: "unavailable" });
  });

  it("cannot order sold or hidden devices", async () => {
    for (const record of [null, { ...device, status: "sold" as const }]) {
      expect(await resolveCheckout(purchase, { ...lookup, device: async () => record })).toEqual({ mode: "unavailable" });
    }
  });

  it("never falls back to the cart on invalid parameters", async () => {
    const db = { device: vi.fn(), accessory: vi.fn() };
    for (const override of [{ id: "invalid" }, { buy: "service" }, { buy: ["device"] }, { qty: ["1"] },
      { qty: "2" }, { qty: "0" }, { qty: "1.5" }, { qty: "1e0" }, { qty: undefined }]) {
      expect(await resolveCheckout({ ...purchase, ...override }, db)).toEqual({ mode: "unavailable" });
    }
    expect(db.device).not.toHaveBeenCalled();
    expect(db.accessory).not.toHaveBeenCalled();
  });

  it("deducts only the confirmed quantity of the same type and id", () => {
    const phone = { ...item, item_type: "device" as const, quantity: 1, max_quantity: 1 };
    const other = { ...item, item_id: "other" };
    const current = [phone, item, other];
    expect(subtractPurchasedItems(current, [{ ...item, quantity: 2 }]))
      .toEqual([phone, { ...item, quantity: 1 }, other]);
    expect(subtractPurchasedItems(current, [phone, item])).toEqual([other]);
    expect(subtractPurchasedItems([other], [item])).toEqual([other]);
    expect(current[1].quantity).toBe(3);
  });
});

describe("explicit device + accessory selection", () => {
  const glass = "adc82315-ad4e-445d-abd2-391daac037fb";
  const products = { ...lookup, accessory: async (key: string) =>
    key === glass ? { ...accessory, id: glass, price: 200 } : null };

  it("uses server prices, preserves the chosen count and leaves other cart lines alone", async () => {
    const picked = { ...item, item_id: glass, quantity: 2, price: 1 };
    const params = new URL(quickBuyHref("device", id, 1, [picked]), "https://shop.test").searchParams;
    const selection = await resolveCheckout(Object.fromEntries(params), products);
    expect(selection).toMatchObject({ mode: "quick", extras: [{ item_id: glass, quantity: 2, price: 200 }] });
    if (selection.mode !== "quick") throw Error("no selection");
    expect(subtractPurchasedItems([item, picked], [selection.item])).toEqual([item, picked]);
    expect(subtractPurchasedItems([item, picked], [selection.item, ...selection.extras!])).toEqual([item]);
  });

  it("rejects a partial, duplicate, invalid, unavailable or understocked bundle", async () => {
    const one = glass + ":1";
    for (const extra of ["", "bad:1", glass, glass + ":4", glass + ":0", glass + ":1.5", id + ":1",
      [one, one.toUpperCase()], Array(5).fill(one)]) {
      expect(await resolveCheckout({ ...purchase, extra }, products)).toEqual({ mode: "unavailable" });
    }
    expect(await resolveCheckout({ extra: one }, products)).toEqual({ mode: "unavailable" });
    expect(await resolveCheckout({ ...purchase, buy: "accessory", extra: one }, products)).toEqual({ mode: "unavailable" });
  });
});
