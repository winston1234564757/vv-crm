import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { POST, GET } from "@/app/api/shop/intake-photo/route";
import { intakePath, photoCookie, photoEndpoint } from "../intake-photo";
import { ownerFolder } from "../intake-session";
import {
  yearIssue,
  operationOf,
  assessmentSummary,
  assessmentSchema,
} from "../trade-assessment";
import { parseTradeInInput } from "../validation/trade-in";
import {
  calculateBooking,
  kyivMinute,
  parseRepairBooking,
} from "../repair-booking";
import { submitShopRepair, submitTradeInRequest } from "../actions/shop";

vi.mock("@/lib/data-repair-models", () => ({
  workshopModels: async () => (await import("../repair-price-engine")).REPAIR_MODELS,
}));

const mock = vi.hoisted(() => ({
  rpc: vi.fn(),
  notify: vi.fn(),
  role: vi.fn(),
  prior: vi.fn(),
  insert: vi.fn(),
  save: vi.fn(),
  upload: vi.fn(),
  download: vi.fn(),
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => ({ value: "owner" }) }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/shop-cache", () => ({ invalidateShopCache: vi.fn() }));
vi.mock("@/lib/utils/rbac", () => ({ requireRole: mock.role }));
vi.mock("@/lib/services/telegram", () => ({
  notifyStaffNewStorefrontOrder: mock.notify,
  notifyStaffNewTradeInRequest: mock.notify,
}));
vi.mock("@/lib/services/notifications", () => ({
  createStaffNotification: vi.fn(),
}));
vi.mock("@/lib/repair-intake", () => ({ createSiteRepairFromOrder: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: mock.rpc,
    from: () => ({
      select() {
        return this;
      },
      eq() {
        return this;
      },
      insert(row: unknown) {
        mock.insert(row);
        return this;
      },
      single: mock.save,
      maybeSingle: mock.prior,
    }),
    storage: { from: () => mock },
  }),
}));

const key = "11111111-1111-4111-8111-111111111111";
const contact = {
  customer_name: "QA",
  customer_phone: "+380991234567",
  device_model: "Redmi Note 13 4G / 5G",
  preferred_messenger: "call",
  messenger_contact: null,
  website: "",
};
const assessment = {
  category: "phone",
  year: 2020,
  handover: "eligible",
  grade: null,
  screen: "broken",
  functionality: "offline",
  repairs: "unknown",
  kit: "",
  target: "",
};
describe("Анкета ноутбука", () => {
  const laptop = {
    processor: "Core i5",
    ram: "16 ГБ",
    graphics: "UHD 620",
    display: "14″ IPS",
    runtime: "3 год",
    inputs: "не працює Enter",
  };
  const entry = { ...assessment, category: "laptop", year: 2015, laptop };
  it.each(["buyout", "exchange"])("передає анкету %s в CRM і сповіщення менеджера", async operation => {
    mock.prior.mockResolvedValue({ data: null });
    mock.save.mockResolvedValue({ data: { id: key }, error: null });
    const payload = {
      ...contact, operation, assessment: entry, device_model: "Lenovo ThinkPad T480",
      storage: "SSD 512 ГБ", battery_health: null,
    };
    expect((await submitTradeInRequest(payload, key)).success).toBe(true);
    expect(mock.insert.mock.calls[0][0]).toMatchObject({
      operation, assessment: entry, device_model: payload.device_model,
      storage: payload.storage, battery_health: null,
    });
    const summary = assessmentSummary(mock.insert.mock.calls[0][0].assessment);
    expect(mock.notify.mock.calls[0][0].conditionNote).toContain(summary);
  });

  it("передає характеристики та стан у картку менеджера", () => {
    const text = assessmentSummary(entry);
    for (const value of Object.values(laptop)) expect(text).toContain(value);
  });
  it("не переносить ноутбучні поля до смартфона чи планшета", () => {
    for (const category of ["phone", "tablet"])
      expect(
        assessmentSchema.safeParse({ ...assessment, category, laptop }).success,
      ).toBe(false);
  });
  it("приймає попередні анкети та обмежує довжину характеристик", () => {
    expect(assessmentSummary({ ...assessment, category: "laptop" })).toContain(
      "Ноутбук",
    );
    expect(
      assessmentSummary({ ...entry, laptop: { processor: "X".repeat(65) } }),
    ).toBeNull();
  });
});

const buyout = { ...contact, operation: "buyout", assessment };
const photo =
  photoEndpoint + "?path=repair/" + ownerFolder("owner") + "/" + key + ".webp";
const calculator = {
  modelId: "rn-13",
  category: "phone" as const,
  quality: "optimal" as const,
  works: ["display", "battery"],
};
const repair = {
  ...contact,
  delivery_method: "pickup",
  delivery_address: null,
  notes: null,
  items: [],
  calculator,
  service_id: null,
  visit: "Завтра",
  quickWorks: [],
  photos: [photo],
};
beforeEach(() => {
  vi.resetAllMocks();
  mock.rpc.mockResolvedValue({ data: true, error: null });
  mock.role.mockRejectedValue(new Error("no access"));
});
describe("Assessment", () => {
  it("deduplicates retries and concurrent submissions before notifying staff", async () => {
    const saved = { data: { id: key }, error: null };
    mock.prior.mockResolvedValueOnce({ data: null }).mockResolvedValue(saved);
    mock.save.mockResolvedValue(saved);
    expect((await submitTradeInRequest(buyout, key)).success).toBe(true);
    expect((await submitTradeInRequest(buyout, key)).success).toBe(true);
    expect(mock.insert).toHaveBeenCalledTimes(1);
    expect(mock.insert.mock.calls[0][0].intake_hash).toMatch(/^[0-9a-f]{64}$/);
    mock.prior.mockResolvedValueOnce({ data: null });
    mock.save.mockResolvedValueOnce({ data: null, error: { code: "23505" } });
    expect((await submitTradeInRequest(buyout, key)).success).toBe(true);
    expect(mock.notify).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["laptop", 2015],
    ["phone", 2020],
    ["tablet", 2020],
  ] as const)("checks %s model year", (kind, year) => {
    expect(yearIssue(kind, year)).toBeNull();
    expect(yearIssue(kind, year - 1)).toBeTruthy();
    expect(yearIssue(kind, year + 100)).toBeTruthy();
  });
  it("keeps only exact historical labels and prioritizes the new operation", () => {
    expect(operationOf({ condition_note: "Trade-In\r\nQA" })).toBe("exchange");
    expect(operationOf({ condition_note: "QA\nВикуп за гроші" })).toBe(
      "unknown",
    );
    expect(
      operationOf({ operation: "buyout", condition_note: "Trade-In" }),
    ).toBe("buyout");
  });
  it("accepts a broken screen and separates zero from an omitted estimate", () => {
    for (const expected_price of [null, 0, 3500]) {
      expect(parseTradeInInput({ ...buyout, expected_price })).toMatchObject({
        success: true,
        data: { expected_price },
      });
    }
  });
  it.each(["wet", "parts"])(
    "rejects %s before creating a request",
    (handover) => {
      expect(
        parseTradeInInput({
          ...buyout,
          assessment: { ...assessment, handover },
        }).success,
      ).toBe(false);
    },
  );
  it("rejects exchange targets for a cash sale", () => {
    expect(
      parseTradeInInput({ ...buyout, desired_device_id: key }).success,
    ).toBe(false);
    expect(
      parseTradeInInput({
        ...buyout,
        operation: "exchange",
        desired_device_id: key,
      }).success,
    ).toBe(true);
  });
});
describe("Repair visit", () => {
  it("uses Kyiv wall time and rejects past or impossible dates", () => {
    expect(kyivMinute(new Date("2026-01-01T22:05:00Z"))).toBe(
      "2026-01-02T00:05",
    );
    expect(parseRepairBooking(repair).success).toBe(true);
    for (const visit of [
      "2001-02-03T15:00",
      "2099-02-31T12:00",
      "T",
      "unknown",
    ]) {
      expect(parseRepairBooking({ ...repair, visit }).success).toBe(false);
    }
  });
  it("requires a return address for mail", () => {
    expect(
      parseRepairBooking({ ...repair, delivery_method: "nova_poshta" }).success,
    ).toBe(false);
  });
  it("rejects duplicated or incompatible work and mixed service sources", () => {
    for (const change of [
      { calculator: { ...calculator, works: ["battery", "battery"] } },
      { calculator: { ...calculator, category: "printer" } },
      { service_id: key },
      { items: [{}] },
    ]) {
      expect(parseRepairBooking({ ...repair, ...change }).success).toBe(false);
    }
  });
  it("recomputes the range and both lines, skipping duplicate notifications", async () => {
    const quote = calculateBooking(contact.device_model, calculator);
    expect(quote).toMatchObject({
      minimum: 5050,
      maximum: 5650,
      quality: "Оптимальний",
    });
    expect(quote.lines).toHaveLength(2);
    for (const replayed of [false, true]) {
      mock.rpc.mockResolvedValueOnce({ data: true }).mockResolvedValueOnce({
        data: {
          replayed,
          id: key,
          order_no: "12",
          crm_order_no: "19",
          public_token: "private",
          works: ["a", "b"],
        },
      });
      const result = await submitShopRepair(
        { ...repair, quote: { minimum: 1 } },
        key,
      );
      expect(result).toMatchObject({
        success: true,
        data: { public_token: "private", total: 0 },
      });
      expect(mock.rpc).toHaveBeenLastCalledWith(
        "book_shop_repair",
        expect.objectContaining({
          p_input: expect.objectContaining({
            quote,
            works: quote.lines.map((line) => line.workLabel),
          }),
        }),
      );
    }
    expect(mock.notify).toHaveBeenCalledTimes(1);
  });
  it("rejects photos from another browser even when their format is valid", async () => {
    const other = photo.replace(ownerFolder("owner"), ownerFolder("other"));
    expect(
      (await submitShopRepair({ ...repair, photos: [other] }, key)).success,
    ).toBe(false);
    expect(mock.rpc).toHaveBeenCalledTimes(1);
    expect(mock.notify).not.toHaveBeenCalled();
  });
});
describe("Private intake photos", () => {
  function upload(bytes: Uint8Array<ArrayBuffer>) {
    const body = new FormData();
    body.append("file", new Blob([bytes], { type: "image/jpeg" }), "qa.jpg");
    body.append("kind", "repair");
    return POST(
      new NextRequest("https://qa.local" + photoEndpoint, {
        method: "POST",
        body,
      }),
    );
  }
  it("limits attachments and separates namespaces", () => {
    expect(intakePath(photo, "trade")).toBeNull();
    expect(intakePath(photo + "/../qa", "repair")).toBeNull();
    expect(
      parseRepairBooking({ ...repair, photos: Array(5).fill(photo) }).success,
    ).toBe(false);
  });
  it("re-encodes, limits dimensions, drops metadata and uses a private cookie", async () => {
    mock.upload.mockResolvedValue({ error: null });
    const jpeg = await sharp({
      create: { width: 2200, height: 240, channels: 3, background: "blue" },
    })
      .jpeg()
      .withMetadata()
      .toBuffer();
    const response = await upload(new Uint8Array(jpeg));
    expect(response.status).toBe(201);
    const cookie = response.cookies.get(photoCookie)!;
    expect(cookie).toMatchObject({ httpOnly: true, secure: true });
    const { url } = await response.json();
    expect(intakePath(url, "repair")).toContain(ownerFolder(cookie.value));
    const saved = mock.upload.mock.calls[0][1];
    const info = await sharp(saved).metadata();
    expect(info.width).toBe(2048);
    expect(info.format).toBe("webp");
    expect(info.exif).toBeUndefined();
    mock.download.mockResolvedValue({ data: new Blob([saved]) });
    const get = (secret: string) =>
      GET(
        new NextRequest("https://qa.local" + url, {
          headers: { cookie: photoCookie + "=" + secret },
        }),
      );
    expect((await get("other")).status).toBe(404);
    expect(mock.download).not.toHaveBeenCalled();
    expect(mock.role).toHaveBeenCalledWith(["owner", "manager", "technician"]);
    const owner = await get(cookie.value);
    expect(owner.status).toBe(200);
    expect(owner.headers.get("cache-control")).toContain("no-store");
    mock.role.mockResolvedValueOnce({});
    expect((await get("staff")).status).toBe(200);
  });
  it("rejects fake JPEG and applies the upload limit before saving", async () => {
    expect((await upload(new Uint8Array([1, 2]))).status).toBe(400);
    mock.rpc.mockResolvedValue({ data: false });
    expect((await upload(new Uint8Array([1, 2]))).status).toBe(429);
    expect(mock.upload).not.toHaveBeenCalled();
  });
});
