import { describe, it, expect } from "vitest";
import { 
  calculateDiscountedPrice, calculateRemainingSplit, validatePrice, validateStock, 
  validatePhotoUrl, validatePart, validateWarehousePart, validateDiscount, validateSplitPayment 
} from "../finance";

describe("Finance Utils", () => {
  describe("calculateDiscountedPrice", () => {
    it("should calculate price with discount correctly", () => {
      expect(calculateDiscountedPrice(1000, 10)).toBe(900);
      expect(calculateDiscountedPrice(150, 15)).toBe(128); // 150 * 0.85 = 127.5 -> rounded to 128
      expect(calculateDiscountedPrice(100, 0)).toBe(100);
      expect(calculateDiscountedPrice(100, 100)).toBe(0);
    });

    it("should handle boundary conditions and invalid inputs", () => {
      expect(calculateDiscountedPrice(-50, 10)).toBe(0);
      expect(calculateDiscountedPrice(100, -10)).toBe(100);
      expect(calculateDiscountedPrice(100, 150)).toBe(0);
    });
  });

  describe("calculateRemainingSplit", () => {
    it("should calculate remaining split sum correctly", () => {
      expect(calculateRemainingSplit(1000, 500, 500)).toBe(0);
      expect(calculateRemainingSplit(1000, 400, 300)).toBe(300);
      expect(calculateRemainingSplit(1000, 700, 400)).toBe(-100);
    });

    it("should handle edge cases with zero and negative numbers", () => {
      expect(calculateRemainingSplit(0, 0, 0)).toBe(0);
      expect(calculateRemainingSplit(100, -50, 0)).toBe(150); // 100 - (-50) = 150
      expect(calculateRemainingSplit(-100, -50, -50)).toBe(0); // -100 - (-50) - (-50) = 0
    });
  });

  describe("validatePrice", () => {
    it("should validate correct price", () => {
      expect(validatePrice(100)).toBe(100);
      expect(validatePrice("100")).toBe(100);
      expect(validatePrice(0)).toBe(0);
    });
    it("should throw on invalid price", () => {
      expect(() => validatePrice(-10)).toThrow();
      expect(() => validatePrice("abc")).toThrow();
    });
  });

  describe("validateStock", () => {
    it("should validate correct stock", () => {
      expect(validateStock(5)).toBe(5);
      expect(validateStock("5")).toBe(5);
      expect(validateStock(0)).toBe(0);
    });
    it("should throw on invalid stock", () => {
      expect(() => validateStock(-1)).toThrow();
      expect(() => validateStock(1.5)).toThrow();
      expect(() => validateStock("abc")).toThrow();
    });
  });

  describe("validatePhotoUrl", () => {
    it("should validate correct url", () => {
      expect(validatePhotoUrl("https://example.com/photo.jpg")).toBe("https://example.com/photo.jpg");
    });
    it("should throw on invalid url", () => {
      expect(() => validatePhotoUrl(123)).toThrow();
      expect(() => validatePhotoUrl("not-a-url")).toThrow();
    });
  });

  describe("validatePart", () => {
    it("should validate correct part", () => {
      expect(validatePart({ name: "Battery", cost: 100, origin: "supplier" })).toEqual({ name: "Battery", cost: 100, origin: "supplier" });
    });
    it("should throw on invalid part", () => {
      expect(() => validatePart(null)).toThrow();
      expect(() => validatePart({ cost: 100, origin: "supplier" })).toThrow();
      expect(() => validatePart({ name: "Battery", cost: -10, origin: "supplier" })).toThrow();
      expect(() => validatePart({ name: "Battery", cost: 100 })).toThrow();
    });
  });

  describe("validateWarehousePart", () => {
    it("should validate correct warehouse part", () => {
      const part = { id: "123", name: "Screen", cost_price: 50, origin_type: "supplier", stock: 10 };
      expect(validateWarehousePart(part)).toEqual(part);
    });
    it("should throw on invalid warehouse part", () => {
      expect(() => validateWarehousePart(null)).toThrow();
      expect(() => validateWarehousePart({ name: "Screen", cost_price: 50, origin_type: "supplier", stock: 10 })).toThrow();
      expect(() => validateWarehousePart({ id: "123", name: "Screen", cost_price: -50, origin_type: "supplier", stock: 10 })).toThrow();
      expect(() => validateWarehousePart({ id: "123", name: "Screen", cost_price: 50, origin_type: "supplier", stock: -10 })).toThrow();
    });
    it("should default origin_type to an empty string when the warehouse row has none", () => {
      // `parts.origin_type` — nullable колонка: не в кожної деталі записане
      // походження, і це не помилка даних. Раніше відсутній origin_type
      // кидав виняток, який форма редагування пристрою ковтала мовчки —
      // вибір такої деталі зі складу нічого не підставляв у форму, і кнопка
      // «Додати до списку» лишалась заблокованою назавжди.
      const part = { id: "123", name: "Дисплей", cost_price: 600, origin_type: null, stock: 1 };
      expect(validateWarehousePart(part)).toEqual({
        id: "123",
        name: "Дисплей",
        cost_price: 600,
        origin_type: "",
        stock: 1,
      });
    });
  });

  describe("validateDiscount", () => {
    it("should validate correct discount", () => {
      expect(validateDiscount(10)).toBe(10);
      expect(validateDiscount(0)).toBe(0);
      expect(validateDiscount(100)).toBe(100);
    });
    it("should throw on invalid discount", () => {
      expect(() => validateDiscount(-10)).toThrow();
      expect(() => validateDiscount(101)).toThrow();
      expect(() => validateDiscount("abc")).toThrow();
    });
  });

  describe("validateSplitPayment", () => {
    it("should validate correct split payment", () => {
      expect(validateSplitPayment(1000, 400, 600)).toEqual({ cash: 400, card: 600 });
      expect(validateSplitPayment(1000, 0, 1000)).toEqual({ cash: 0, card: 1000 });
    });
    it("should throw on invalid split payment", () => {
      expect(() => validateSplitPayment(1000, -100, 1100)).toThrow();
      expect(() => validateSplitPayment(1000, 600, 600)).toThrow(); // exceeds total
      expect(() => validateSplitPayment(1000, "abc", 1000)).toThrow();
    });
  });
});

import {
  CASHLESS_REGISTER_TYPE,
  isCashless,
  paymentMethodLabel,
  splitByKind,
  targetRegisterType,
} from "../finance";

describe("Розділення готівки й безготівки", () => {
  const registers = [
    { type: "tech", balance: 100 },
    { type: "accessories", balance: 250 },
    { type: "repairs", balance: 50 },
    { type: CASHLESS_REGISTER_TYPE, balance: 1300 },
  ];

  it("splitByKind рахує готівку окремо від картки", () => {
    expect(splitByKind(registers)).toEqual({ cash: 400, cashless: 1300, total: 1700 });
  });

  it("splitByKind на порожньому списку дає нулі, а не NaN", () => {
    expect(splitByKind([])).toEqual({ cash: 0, cashless: 0, total: 0 });
  });

  it("splitByKind без рахунку безготівки дає cashless = 0", () => {
    expect(splitByKind([{ type: "tech", balance: 100 }])).toEqual({
      cash: 100,
      cashless: 0,
      total: 100,
    });
  });

  it("isCashless впізнає лише рахунок безготівки", () => {
    expect(isCashless(CASHLESS_REGISTER_TYPE)).toBe(true);
    expect(isCashless("tech")).toBe(false);
    expect(isCashless("")).toBe(false);
  });

  // Головне правило: метод важливіший за категорію. Саме його бракувало,
  // коли 1300 карткою потрапили в касу аксесуарів.
  it("готівка йде в єдину готівкову касу (repairs) незалежно від категорії товару", () => {
    expect(targetRegisterType("cash", "device")).toBe("repairs");
    expect(targetRegisterType("cash", "accessory")).toBe("repairs");
    expect(targetRegisterType("cash", "service")).toBe("repairs");
  });

  it("картка й переказ ідуть на безготівку з будь-якої категорії", () => {
    for (const category of ["device", "accessory", "service"] as const) {
      expect(targetRegisterType("card", category)).toBe(CASHLESS_REGISTER_TYPE);
      expect(targetRegisterType("transfer", category)).toBe(CASHLESS_REGISTER_TYPE);
    }
  });

  // Невідомий метод не має тихо стати готівкою: у шухляді його немає.
  it("невідомий метод вважається безготівковим", () => {
    expect(targetRegisterType("crypto", "device")).toBe(CASHLESS_REGISTER_TYPE);
  });

  // Регресія: до цієї зміни «готівка» дорівнювала сумі всіх кас, тож картка
  // мовчки рахувалась готівкою. Тест фіксує саме поділ, а не суму.
  it("картка не потрапляє в готівку навіть коли вона найбільша", () => {
    const { cash, cashless, total } = splitByKind([
      { type: "tech", balance: 0 },
      { type: CASHLESS_REGISTER_TYPE, balance: 5000 },
    ]);
    expect(cash).toBe(0);
    expect(cashless).toBe(5000);
    expect(total).toBe(5000);
  });

  it("paymentMethodLabel зводить методи чека без повторів", () => {
    expect(paymentMethodLabel([])).toBe("—");
    expect(paymentMethodLabel([{ method: "cash" }])).toBe("Готівка");
    expect(paymentMethodLabel([{ method: "cash" }, { method: "card" }])).toBe("Готівка + Картка");
    expect(paymentMethodLabel([{ method: "card" }, { method: "card" }])).toBe("Картка");
  });

  // Маршрутизація грошей бінарна, підпис — ні. Переказ їде на той самий
  // рахунок, що й картка, але решта застосунку показує його окремим словом,
  // і колонка в таблиці не має бути єдиним місцем, що каже інакше.
  it("paymentMethodLabel розрізняє переказ і картку", () => {
    expect(paymentMethodLabel([{ method: "transfer" }])).toBe("Переказ");
    expect(paymentMethodLabel([{ method: "card" }, { method: "transfer" }])).toBe("Картка + Переказ");
  });

  it("paymentMethodLabel не мовчить про невідомий метод", () => {
    expect(paymentMethodLabel([{ method: "crypto" }])).toBe("Інше");
  });
});

it("uses recorded channels for card payments and preserves the legacy fallback", () => {
  expect(paymentMethodLabel([
    { method: "card", cashless_channel: "transfer" },
    { method: "card", cashless_channel: "terminal" },
    { method: "transfer" },
  ])).toBe("Переказ + Термінал");
});
