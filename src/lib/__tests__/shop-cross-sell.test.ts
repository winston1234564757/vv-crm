import { describe, expect, it } from "vitest";
import {
  scoreAccessoryForDevice,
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

  it("matches screen protector by exact diagonal fallback when model name differs", () => {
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
    expect(results.map((r) => r.id)).toEqual(["glass-61"]);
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
      type: "charger",
      name: "Блок 10W",
      power_watts: 10,
      stock: 10,
    });
    const fastCharger = makeAccessory({
      id: "chg-100",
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
