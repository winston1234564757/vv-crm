import { describe, it, expect } from "vitest";
import { parseTradeInInput } from "@/lib/validation/trade-in";

const SAMPLE_DESIRED_DEVICE_ID = "11111111-1111-4111-8111-111111111111";

describe("Trade-In request validation", () => {
  it("accepts valid request with omitted or null battery_health (e.g. Android/laptops) and blank optional fields trimmed to null", () => {
    const omittedBattery = parseTradeInInput({
      customer_name: " Тарас Шевченко ",
      customer_phone: "0991234567",
      device_model: " MacBook Air M2 ",
      storage: "   ",
      condition_note: "",
      desired_device_id: "",
      preferred_messenger: "",
      messenger_contact: "   ",
      website: "",
    });

    expect(omittedBattery.success).toBe(true);
    if (!omittedBattery.success) return;

    expect(omittedBattery.data.customer_name).toBe("Тарас Шевченко");
    expect(omittedBattery.data.device_model).toBe("MacBook Air M2");
    expect(omittedBattery.data.battery_health).toBeNull();
    expect(omittedBattery.data.storage).toBeNull();
    expect(omittedBattery.data.condition_note).toBeNull();
    expect(omittedBattery.data.desired_device_id).toBeNull();
    expect(omittedBattery.data.preferred_messenger).toBeNull();
    expect(omittedBattery.data.messenger_contact).toBeNull();

    const nullBattery = parseTradeInInput({
      customer_name: "Ірина",
      customer_phone: "+380982180430",
      device_model: "Samsung Galaxy S24",
      battery_health: null,
      desired_device_id: null,
    });

    expect(nullBattery.success).toBe(true);
    if (nullBattery.success) {
      expect(nullBattery.data.battery_health).toBeNull();
      expect(nullBattery.data.desired_device_id).toBeNull();
    }
  });

  it("accepts valid request with integer battery_health in 1..100 and desired_device_id UUID", () => {
    const result = parseTradeInInput({
      customer_name: "Олексій",
      customer_phone: "380991234567",
      device_model: "iPhone 14 Pro",
      storage: " 256GB ",
      condition_note: " Без подряпин, оригінал ",
      battery_health: "89",
      desired_device_id: SAMPLE_DESIRED_DEVICE_ID,
      preferred_messenger: "telegram",
      messenger_contact: " @oleksiy ",
      website: "",
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.data.battery_health).toBe(89);
    expect(result.data.storage).toBe("256GB");
    expect(result.data.condition_note).toBe("Без подряпин, оригінал");
    expect(result.data.desired_device_id).toBe(SAMPLE_DESIRED_DEVICE_ID);
    expect(result.data.preferred_messenger).toBe("telegram");
    expect(result.data.messenger_contact).toBe("@oleksiy");
  });

  it("validates Ukrainian phone and desired_device_id UUID", () => {
    const badPhone = parseTradeInInput({
      customer_name: "Олег",
      customer_phone: "12345",
      device_model: "iPhone 13",
    });

    expect(badPhone.success).toBe(false);
    if (!badPhone.success) {
      expect(badPhone.fieldErrors.customer_phone).toContain("Некоректний формат");
    }

    const badUuid = parseTradeInInput({
      customer_name: "Олег",
      customer_phone: "0991234567",
      device_model: "iPhone 13",
      desired_device_id: "not-a-uuid",
    });

    expect(badUuid.success).toBe(false);
    if (!badUuid.success) {
      expect(badUuid.fieldErrors.desired_device_id).toBeDefined();
    }
  });

  it("rejects honeypot when website is non-empty", () => {
    const result = parseTradeInInput({
      customer_name: "Бот",
      customer_phone: "0991234567",
      device_model: "iPhone 15",
      website: "https://spam.example",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors.website).toBeDefined();
    }
  });

  it("rejects battery_health outside 1..100 (0, 105, non-integer)", () => {
    const zeroBattery = parseTradeInInput({
      customer_name: "Олег",
      customer_phone: "0991234567",
      device_model: "iPhone 13",
      battery_health: 0,
    });
    expect(zeroBattery.success).toBe(false);
    if (!zeroBattery.success) {
      expect(zeroBattery.fieldErrors.battery_health).toBeDefined();
    }

    const overHundred = parseTradeInInput({
      customer_name: "Олег",
      customer_phone: "0991234567",
      device_model: "iPhone 13",
      battery_health: 105,
    });
    expect(overHundred.success).toBe(false);
    if (!overHundred.success) {
      expect(overHundred.fieldErrors.battery_health).toBeDefined();
    }

    const decimalBattery = parseTradeInInput({
      customer_name: "Олег",
      customer_phone: "0991234567",
      device_model: "iPhone 13",
      battery_health: 88.5,
    });
    expect(decimalBattery.success).toBe(false);
    if (!decimalBattery.success) {
      expect(decimalBattery.fieldErrors.battery_health).toBeDefined();
    }
  });

  it("defaults omitted photo_urls to [] and validates up to 4 safe http(s) URLs", () => {
    const omitted = parseTradeInInput({
      customer_name: "Олег",
      customer_phone: "0991234567",
      device_model: "iPhone 13",
    });
    expect(omitted.success).toBe(true);
    if (omitted.success) {
      expect(omitted.data.photo_urls).toEqual([]);
    }

    const valid = parseTradeInInput({
      customer_name: "Олег",
      customer_phone: "0991234567",
      device_model: "iPhone 13",
      photo_urls: [
        "https://example.supabase.co/storage/v1/object/public/crm_media/trade-in/1.jpg",
        "https://example.supabase.co/storage/v1/object/public/crm_media/trade-in/2.webp",
      ],
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.photo_urls).toHaveLength(2);
    }

    const tooMany = parseTradeInInput({
      customer_name: "Олег",
      customer_phone: "0991234567",
      device_model: "iPhone 13",
      photo_urls: [
        "https://example.com/1.jpg",
        "https://example.com/2.jpg",
        "https://example.com/3.jpg",
        "https://example.com/4.jpg",
        "https://example.com/5.jpg",
      ],
    });
    expect(tooMany.success).toBe(false);
    if (!tooMany.success) {
      expect(tooMany.fieldErrors.photo_urls).toBeDefined();
    }

    const unsafeUrl = parseTradeInInput({
      customer_name: "Олег",
      customer_phone: "0991234567",
      device_model: "iPhone 13",
      photo_urls: ["javascript:alert(1)"],
    });
    expect(unsafeUrl.success).toBe(false);
    if (!unsafeUrl.success) {
      expect(unsafeUrl.fieldErrors.photo_urls).toBeDefined();
    }
  });
});
