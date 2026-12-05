import { describe, it, expect } from "vitest";
import { parseShopOrderInput, shopOrderSchema } from "@/lib/validation/shop-order";

const SAMPLE_DEVICE_ID = "11111111-1111-4111-8111-111111111111";
const SAMPLE_ACCESSORY_ID = "22222222-2222-4222-8222-222222222222";

describe("Shop storefront order validation", () => {
  it("accepts a valid Nova Poshta COD order", () => {
    const result = parseShopOrderInput({
      customer_name: " Олена Коваленко ",
      customer_phone: "+380991234567",
      delivery_method: "nova_poshta",
      delivery_address: "м. Київ, Відділення №12",
      preferred_messenger: null,
      messenger_contact: null,
      promo_code: "VVC-2026",
      notes: " Передзвоніть перед відправкою ",
      website: "",
      items: [
        {
          item_type: "device",
          item_id: SAMPLE_DEVICE_ID,
          quantity: 1,
        },
        {
          item_type: "accessory",
          item_id: SAMPLE_ACCESSORY_ID,
          quantity: 2,
        },
      ],
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.data.customer_name).toBe("Олена Коваленко");
    expect(result.data.delivery_method).toBe("nova_poshta");
    expect(result.data.delivery_address).toBe("м. Київ, Відділення №12");
    expect(result.data.promo_code).toBe("VVC-2026");
    expect(result.data.notes).toBe("Передзвоніть перед відправкою");
    expect(result.data.items).toHaveLength(2);
  });

  it("accepts a valid Pickup Reservation order with preferred_messenger", () => {
    const result = parseShopOrderInput({
      customer_name: "Максим",
      customer_phone: "0982180430",
      delivery_method: "pickup",
      delivery_address: "",
      preferred_messenger: "telegram",
      messenger_contact: "@maksym_vv",
      promo_code: "",
      notes: "",
      items: [
        {
          item_type: "service",
          item_id: SAMPLE_DEVICE_ID,
          quantity: 1,
        },
      ],
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.data.delivery_method).toBe("pickup");
    expect(result.data.delivery_address).toBeNull();
    expect(result.data.preferred_messenger).toBe("telegram");
    expect(result.data.messenger_contact).toBe("@maksym_vv");
    expect(result.data.promo_code).toBeNull();
    expect(result.data.notes).toBeNull();
  });

  it("rejects Nova Poshta order when delivery_address is missing or too short", () => {
    const missingAddress = parseShopOrderInput({
      customer_name: "Іван Петренко",
      customer_phone: "0991234567",
      delivery_method: "nova_poshta",
      delivery_address: "",
      items: [{ item_type: "device", item_id: SAMPLE_DEVICE_ID, quantity: 1 }],
    });

    expect(missingAddress.success).toBe(false);
    if (!missingAddress.success) {
      expect(missingAddress.fieldErrors.delivery_address).toBeDefined();
    }

    const shortAddress = parseShopOrderInput({
      customer_name: "Іван Петренко",
      customer_phone: "0991234567",
      delivery_method: "nova_poshta",
      delivery_address: "Київ",
      items: [{ item_type: "device", item_id: SAMPLE_DEVICE_ID, quantity: 1 }],
    });

    expect(shortAddress.success).toBe(false);
    if (!shortAddress.success) {
      expect(shortAddress.fieldErrors.delivery_address).toBeDefined();
    }
  });

  it("rejects Pickup order when preferred_messenger is missing", () => {
    const result = parseShopOrderInput({
      customer_name: "Іван Петренко",
      customer_phone: "0991234567",
      delivery_method: "pickup",
      preferred_messenger: "",
      items: [{ item_type: "accessory", item_id: SAMPLE_ACCESSORY_ID, quantity: 1 }],
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors.preferred_messenger).toBeDefined();
    }
  });

  it("rejects honeypot when website field is non-empty", () => {
    const result = parseShopOrderInput({
      customer_name: "Бот",
      customer_phone: "0991234567",
      delivery_method: "pickup",
      preferred_messenger: "call",
      website: "http://spam",
      items: [{ item_type: "device", item_id: SAMPLE_DEVICE_ID, quantity: 1 }],
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors.website).toBeDefined();
    }
  });

  it("rejects invalid phone and invalid promo code, while accepting marketing and partner promo codes", () => {
    const invalidPhone = parseShopOrderInput({
      customer_name: "Олег",
      customer_phone: "12345",
      delivery_method: "pickup",
      preferred_messenger: "viber",
      items: [{ item_type: "device", item_id: SAMPLE_DEVICE_ID, quantity: 1 }],
    });

    expect(invalidPhone.success).toBe(false);
    if (!invalidPhone.success) {
      expect(invalidPhone.fieldErrors.customer_phone).toContain("Некоректний формат");
    }

    const tooShortPromo = parseShopOrderInput({
      customer_name: "Олег",
      customer_phone: "0991234567",
      delivery_method: "pickup",
      preferred_messenger: "whatsapp",
      promo_code: "AB",
      items: [{ item_type: "device", item_id: SAMPLE_DEVICE_ID, quantity: 1 }],
    });

    expect(tooShortPromo.success).toBe(false);
    if (!tooShortPromo.success) {
      expect(tooShortPromo.fieldErrors.promo_code).toBeDefined();
    }

    const unsafePromo = parseShopOrderInput({
      customer_name: "Олег",
      customer_phone: "0991234567",
      delivery_method: "pickup",
      preferred_messenger: "whatsapp",
      promo_code: "BAD PROMO!",
      items: [{ item_type: "device", item_id: SAMPLE_DEVICE_ID, quantity: 1 }],
    });

    expect(unsafePromo.success).toBe(false);
    if (!unsafePromo.success) {
      expect(unsafePromo.fieldErrors.promo_code).toBeDefined();
    }

    const validMarketingPromo = shopOrderSchema.safeParse({
      customer_name: "Олег",
      customer_phone: "380991234567",
      delivery_method: "pickup",
      preferred_messenger: "call",
      promo_code: " spring15 ",
      items: [{ item_type: "device", item_id: SAMPLE_DEVICE_ID, quantity: 1 }],
    });

    expect(validMarketingPromo.success).toBe(true);
    if (validMarketingPromo.success) {
      expect(validMarketingPromo.data.promo_code).toBe("SPRING15");
    }

    const validLowercasePromo = shopOrderSchema.safeParse({
      customer_name: "Олег",
      customer_phone: "380991234567",
      delivery_method: "pickup",
      preferred_messenger: "call",
      promo_code: " vvc-2026 ",
      items: [{ item_type: "device", item_id: SAMPLE_DEVICE_ID, quantity: 1 }],
    });

    expect(validLowercasePromo.success).toBe(true);
    if (validLowercasePromo.success) {
      expect(validLowercasePromo.data.promo_code).toBe("VVC-2026");
    }
  });
});
