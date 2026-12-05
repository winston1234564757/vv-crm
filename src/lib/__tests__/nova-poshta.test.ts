import { describe, expect, it } from "vitest";
import {
  POPULAR_NOVA_POSHTA_CITIES,
  formatNovaPoshtaAddress,
  mapNovaPoshtaCities,
  mapNovaPoshtaWarehouses,
  resolveWarehouseKind,
} from "@/lib/services/nova-poshta";

describe("Nova Poshta service helpers", () => {
  it("maps settlements and filters out entries without DeliveryCity or warehouses", () => {
    const mapped = mapNovaPoshtaCities([
      {
        Present: "м. Київ",
        MainDescription: "Київ",
        Area: "Київська",
        Region: "",
        SettlementTypeCode: "м.",
        DeliveryCity: "city-kyiv",
        Warehouses: 1200,
      },
      {
        Present: "с. Без Відділень",
        MainDescription: "Без Відділень",
        DeliveryCity: "city-empty",
        Warehouses: 0,
      },
      {
        Present: "с. Без Ref",
        MainDescription: "Без Ref",
        DeliveryCity: "",
        Warehouses: 2,
      },
      {
        Present: "м. Київ (дубль)",
        MainDescription: "Київ",
        DeliveryCity: "city-kyiv",
        Warehouses: 1200,
      },
    ]);

    expect(mapped).toHaveLength(1);
    expect(mapped[0]).toEqual({
      ref: "city-kyiv",
      name: "Київ",
      present: "м. Київ",
      area: "Київська",
      region: "",
      settlementType: "м.",
      warehousesCount: 1200,
    });
  });

  it("distinguishes branches and postomats and deduplicates warehouses", () => {
    expect(
      resolveWarehouseKind({ CategoryOfWarehouse: "Postomat", Description: "Пункт" }),
    ).toBe("postomat");
    expect(
      resolveWarehouseKind({
        CategoryOfWarehouse: "Branch",
        Description: "Поштомат №1234",
      }),
    ).toBe("postomat");
    expect(
      resolveWarehouseKind({
        CategoryOfWarehouse: "Branch",
        Description: "Відділення №12",
      }),
    ).toBe("branch");

    const warehouses = mapNovaPoshtaWarehouses([
      {
        Ref: "wh-1",
        Number: "12",
        Description: "Відділення №12: вул. Хрещатик, 1",
        ShortAddress: "вул. Хрещатик, 1",
        CategoryOfWarehouse: "Branch",
        PlaceMaxWeightAllowed: "30",
      },
      {
        Ref: "wh-2",
        Number: "5050",
        Description: "Поштомат №5050: ТРЦ",
        ShortAddress: "ТРЦ",
        CategoryOfWarehouse: "Postomat",
        PlaceMaxWeightAllowed: "20",
      },
      {
        Ref: "wh-1",
        Number: "12",
        Description: "Дублікат",
      },
    ]);

    expect(warehouses).toHaveLength(2);
    expect(warehouses[0]).toEqual({
      ref: "wh-1",
      number: "12",
      description: "Відділення №12: вул. Хрещатик, 1",
      shortAddress: "вул. Хрещатик, 1",
      kind: "branch",
      maxWeightKg: 30,
    });
    expect(warehouses[1].kind).toBe("postomat");
  });

  it("formats delivery address within 300 characters", () => {
    expect(
      formatNovaPoshtaAddress("м. Київ", "Відділення №12: вул. Хрещатик, 1"),
    ).toBe("м. Київ, Відділення №12: вул. Хрещатик, 1");

    const veryLongWarehouse = "Відділення ".repeat(40);
    const formatted = formatNovaPoshtaAddress("м. Київ", veryLongWarehouse);
    expect(formatted.length).toBeLessThanOrEqual(300);
    expect(formatted.endsWith("…")).toBe(true);
  });

  it("provides non-empty popular cities list with valid refs", () => {
    expect(POPULAR_NOVA_POSHTA_CITIES.length).toBeGreaterThanOrEqual(5);
    for (const city of POPULAR_NOVA_POSHTA_CITIES) {
      expect(city.ref.length).toBeGreaterThan(10);
      expect(city.present.length).toBeGreaterThan(2);
    }
  });
});
