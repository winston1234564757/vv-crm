import { selectReplacement } from "../shop-cross-sell";
import { deviceToCartCandidate } from "@/lib/shop-cart";
import { describe, expect, it } from "vitest";
import {
  scoreAccessoryForDevice,
  selectCrossSellForAccessory,
  selectCartCrossSell,
  selectCompatibleDevicesForAccessory,
  selectRelatedAccessoriesForDevice,
} from "@/lib/shop-cross-sell";
import type { PublicShopAccessory, PublicShopDevice } from "@/types/shop";

function makeDevice(overrides: Partial<PublicShopDevice> = {}): PublicShopDevice {
  return {
    id: "dev-1",
    type: "phone",
    brand: "Redmi",
    model: "7A",
    storage: "32GB",
    ram: "2GB",
    cpu: null,
    gpu: null,
    screen_size: '5.45"',
    charging_port: "Micro-USB",
    max_charging_watts: 10,
    color: "Black",
    battery_health: 90,
    condition_grade: "good",
    condition_description: null,
    original_box: false,
    accessories_included: null,
    warranty_months: 3,
    price: 1500,
    old_price: null,
    promo_badge: null,
    is_featured: false,
    description: null,
    photo_urls: [],
    status: "in_stock",
    created_at: "2026-11-16T00:00:00Z",
    ...overrides,
  };
}

function makeAccessory(
  overrides: Partial<PublicShopAccessory> = {},
): PublicShopAccessory {
  return {
    id: "acc-1",
    type: "screen_protector",
    name: "Скло 5D",
    price: 199,
    old_price: null,
    promo_badge: null,
    is_featured: false,
    stock: 5,
    description: null,
    photo_urls: [],
    compatible_model: null,
    screen_size: null,
    connector_in: null,
    connector_out: null,
    ports_count: null,
    power_watts: null,
    warranty_months: 1,
    status: "active",
    ...overrides,
  };
}

describe("Strict accessory compatibility algorithm", () => {
  it("never recommends Redmi 14C glass or Lightning cable for Redmi 7A", () => {
    const redmi7a = makeDevice();
    const redmi14cGlass = makeAccessory({
      id: "glass-14c",
      name: "Захисне скло SKLO 5D для Xiaomi Redmi 14C / Poco C75",
      compatible_model: "Redmi 14C / Poco C75",
      screen_size: '6.88"',
      stock: 10,
    });
    const lightningCable = makeAccessory({
      id: "cable-lightning",
      type: "cable",
      name: "Кабель USB to Lightning 2.4A",
      connector_in: "USB-A",
      connector_out: "Lightning",
      stock: 20,
    });
    const microUsbCable = makeAccessory({
      id: "cable-micro",
      type: "cable",
      name: "Кабель USB to Micro-USB 2.4A",
      connector_in: "USB-A",
      connector_out: "Micro-USB",
      stock: 2,
    });

    expect(scoreAccessoryForDevice(redmi14cGlass, redmi7a)).toBeLessThanOrEqual(0);
    expect(scoreAccessoryForDevice(lightningCable, redmi7a)).toBeLessThanOrEqual(0);
    expect(scoreAccessoryForDevice(microUsbCable, redmi7a)).toBeGreaterThan(0);

    const results = selectRelatedAccessoriesForDevice(
      redmi7a,
      [redmi14cGlass, lightningCable, microUsbCable],
      4,
    );
    expect(results.map((r) => r.id)).toEqual(["cable-micro"]);
  });

  it("rejects screen protectors for different models even at the same diagonal", () => {
    const device = makeDevice({
      brand: "Apple",
      model: "iPhone 14",
      screen_size: '6.1"',
      charging_port: "Lightning",
      max_charging_watts: 20,
    });
    const matchingGlass = makeAccessory({
      id: "glass-61",
      name: "Захисне скло 5D (6.1\")",
      compatible_model: "iPhone 13",
      screen_size: '6.1"',
    });
    const tooBigGlass = makeAccessory({
      id: "glass-69",
      name: "Захисне скло 5D (6.9\")",
      compatible_model: "iPhone 17 Pro Max",
      screen_size: '6.9"',
    });

    const results = selectRelatedAccessoriesForDevice(
      device,
      [tooBigGlass, matchingGlass],
      4,
    );
    expect(results).toEqual([]);
  });

  it("respects explicit model lists across both detail pages and never promotes a case by name alone", () => {
    const phone = makeDevice();
    const glass = makeAccessory({ id: "glass", compatible_model: "Redmi 7A / Redmi 8A" });
    const good = makeAccessory({ id: "case", type: "case", compatible_model: "Redmi 7A" });
    const bad = makeAccessory({ id: "other", type: "case", name: "Чохол Redmi 7A", compatible_model: "Redmi 7" });
    expect(selectCrossSellForAccessory(glass, [bad, good])).toEqual([good]);
    expect(selectCompatibleDevicesForAccessory(glass, [phone])).toEqual([phone]);
    expect(scoreAccessoryForDevice(bad, phone)).toBeLessThanOrEqual(0);
    expect(scoreAccessoryForDevice({ ...bad, compatible_model: null }, phone)).toBeLessThanOrEqual(0);
  });

  it("checks current device fields in the cart, even if the saved title is stale", () => {
    const phone = makeDevice();
    const cart = [{ ...deviceToCartCandidate(phone), title: "Redmi 7", quantity: 1 }];
    const glass = makeAccessory({ compatible_model: "Redmi 7A" });
    const wrong = makeAccessory({ id: "other", compatible_model: "Redmi 7" });
    expect(selectCartCrossSell(cart, [wrong, glass], 3, [phone])).toEqual([glass]);
    expect(selectCartCrossSell(cart, [wrong, glass], 3, [])).toEqual([]);
    expect(selectCartCrossSell(cart, [wrong, glass], 3, [{ ...phone, status: "sold" }])).toEqual([]);
  });

  it("does not infer laptop power compatibility from wattage alone", () => {
    const laptop = makeDevice({ type: "laptop", charging_port: "DC", max_charging_watts: 65 });
    const charger = makeAccessory({ type: "charger", power_watts: 100, connector_out: "Type-C" });
    expect(scoreAccessoryForDevice(charger, laptop)).toBeLessThanOrEqual(0);
    expect(scoreAccessoryForDevice({ ...charger, power_watts: 20 }, { ...laptop, charging_port: "Type-C" })).toBeLessThanOrEqual(0);
  });

  it("prioritizes chargers meeting device max_charging_watts", () => {
    const onePlus = makeDevice({
      brand: "OnePlus",
      model: "10R",
      screen_size: '6.7"',
      charging_port: "Type-C",
      max_charging_watts: 80,
    });
    const slowCharger = makeAccessory({
      id: "chg-10",
      connector_out: "Type-C",
      type: "charger",
      name: "Блок 10W",
      power_watts: 10,
      stock: 10,
    });
    const fastCharger = makeAccessory({
      id: "chg-100",
      connector_out: "Type-C",
      type: "charger",
      name: "Блок GaN 100W",
      power_watts: 100,
      stock: 2,
    });

    const results = selectRelatedAccessoriesForDevice(
      onePlus,
      [slowCharger, fastCharger],
      4,
    );
    expect(results[0]?.id).toBe("chg-100");
  });
});

describe("recommendation evidence", () => {
  const phone = makeDevice({ charging_port: "Type-C" });
  const usbA = makeAccessory({ id: "c1", type: "cable", connector_in: "USB-A", connector_out: "Type-C" });
  const usbC = makeAccessory({ ...usbA, id: "c2", connector_in: "Type-C" });
  const source = makeAccessory({ id: "charger", type: "charger", name: "PD30W", connector_out: "Type-C", power_watts: 30 });
  const audio = makeAccessory({ id: "audio", type: "headphones", connector_in: "Type-C" });
  const cart = [{ ...deviceToCartCandidate(phone), quantity: 1 }];
  it("does not use the source plug as the phone end or assume a protocol", () => {
    const lightning = { ...usbC, name: "Type-C → Lightning", connector_out: null };
    expect(selectRelatedAccessoriesForDevice(phone, [lightning, audio])).toEqual([]);
    expect(selectRelatedAccessoriesForDevice({ ...phone, type: "laptop" }, [audio, source, usbC])).toEqual([]);
    expect(selectRelatedAccessoriesForDevice({ ...phone, charging_port: null }, [usbC, source])).toEqual([]);
    expect(selectRelatedAccessoriesForDevice(phone, [{ ...source, name: "PD + кабель Lightning" }])).toEqual([]);
  });
  it("keeps a common cable end, one per category, on the product and in cart", () => {
    const pool = [usbC, usbA, source, audio];
    expect(selectRelatedAccessoriesForDevice(phone, pool)).toEqual([usbC, source]);
    expect(selectCartCrossSell(cart, pool, 4, [phone])).toEqual([usbC, source]);
    expect(selectCartCrossSell(cart, [usbA, source], 4, [phone])).toEqual([usbA]);
    expect(selectCartCrossSell([...cart, { ...cart[0], item_type: "accessory", item_id: usbA.id }], pool, 4, [phone])).toEqual([]);
  });
  it("excludes Lightning from the glass page and unrelated substitutes for a transmitter", () => {
    const glass = makeAccessory({ compatible_model: "Redmi 9T" });
    expect(selectCrossSellForAccessory(glass, [{ ...usbA, connector_out: "Lightning" }])).toEqual([]);
    expect(selectReplacement({ ...glass, type: "other", stock: 0 }, [{ ...audio, type: "other" }])).toBeNull();
    expect(selectReplacement({ ...glass, stock: 0 }, [{ ...glass, id: "a", compatible_model: "Redmi 9" }])).toBeNull();
    expect(selectReplacement({ ...glass, stock: 0 }, [{ ...glass, id: "b" }])?.id).toBe("b");
  });
});
