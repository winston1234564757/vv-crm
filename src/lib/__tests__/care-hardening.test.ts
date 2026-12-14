import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addMonthsSafe } from "@/lib/client-passport";
import { POST as issuePassport } from "@/app/api/admin/passports/issue/route";
import {
  DELETE as deleteServiceRequest,
  POST as createServiceRequest,
} from "@/app/api/client/service-request/route";

const { from, sendTelegramMock, createRepairMock, revalidatePathMock } = vi.hoisted(() => ({
  from: vi.fn(),
  sendTelegramMock: vi.fn(),
  createRepairMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from }),
}));

vi.mock("@/lib/utils/rbac", () => ({
  checkRole: vi.fn().mockResolvedValue({ ok: true }),
}));

vi.mock("@/lib/services/telegram", () => ({
  escHtml: (s: string) => s,
  sendTelegramMessage: sendTelegramMock,
}));

vi.mock("@/lib/repair-intake", () => ({
  createCareRepairFromRequest: createRepairMock,
}));

vi.mock("@/lib/client-passport", async (original) => ({
  ...(await original<typeof import("@/lib/client-passport")>()),
  enforceRateLimit: vi.fn().mockResolvedValue(true),
  authenticateClientSession: vi.fn().mockResolvedValue({
    admin: { from },
    passport: {
      id: "passport-1",
      sale_id: null,
      repair_id: null,
      device_id: "device-1",
      status: "active",
      warranty_end: "2027-12-31T00:00:00.000Z",
      device_snapshot: { brand: "Apple", model: "iPhone 15", imei: "123456789012345" },
    },
    errorResponse: null,
  }),
}));

function mockQuery(data: unknown, error: unknown = null) {
  const result = { data, error };
  return Object.assign(Promise.resolve(result), {
    select: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    neq: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue(result),
    single: vi.fn().mockResolvedValue(result),
  });
}

beforeEach(() => {
  from.mockReset();
  sendTelegramMock.mockReset();
  createRepairMock.mockReset();
  revalidatePathMock.mockReset();
});

describe("Care hardening regressions", () => {
  it("clamps month-end warranty dates without overflowing into the next month", () => {
    const jan31 = new Date("2026-01-31T10:00:00.000Z");
    expect(addMonthsSafe(jan31, 1).toISOString()).toBe("2026-02-28T10:00:00.000Z");

    const leapJan31 = new Date("2028-01-31T10:00:00.000Z");
    expect(addMonthsSafe(leapJan31, 1).toISOString()).toBe("2028-02-29T10:00:00.000Z");

    const aug31 = new Date("2026-08-31T10:00:00.000Z");
    expect(addMonthsSafe(aug31, 1).toISOString()).toBe("2026-09-30T10:00:00.000Z");
  });

  it("issues universal /care?t= QR URL on initial passport creation", async () => {
    const saleId = "40000000-0000-4000-8000-000000000010";
    const itemId = "40000000-0000-4000-8000-000000000011";
    from
      .mockReturnValueOnce(
        mockQuery({
          id: saleId,
          status: "completed",
          warranty_start: "2026-01-31T00:00:00.000Z",
          warranty_end: null,
          created_at: "2026-01-31T00:00:00.000Z",
        })
      )
      .mockReturnValueOnce(
        mockQuery([{ id: itemId, item_id: "dev-1", item_type: "device", unit_price: 25000, total_price: 25000 }])
      )
      .mockReturnValueOnce(
        mockQuery({ id: "dev-1", brand: "Apple", model: "iPhone 15", warranty_months: 12, imei: "111111111111111" })
      )
      .mockReturnValueOnce(mockQuery(null)) // no existing passport
      .mockReturnValueOnce(mockQuery(null)) // no diagnostic
      .mockReturnValueOnce(mockQuery({ id: "new-passport-id" })); // insert

    const res = await issuePassport(
      new NextRequest("https://example.test/api/admin/passports/issue", {
        method: "POST",
        body: JSON.stringify({ sale_id: saleId }),
      })
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as { passports: Array<{ qr_data: string }> };
    expect(json.passports[0].qr_data).toMatch(/^https?:\/\/.+\/care\?t=[A-Za-z0-9_-]+$/);
    expect(res.headers.get("cache-control")).toContain("no-store");
  });

  it("still creates CRM repair and returns 201 when Telegram notification fails", async () => {
    const prevChatId = process.env.TELEGRAM_STAFF_CHAT_ID;
    process.env.TELEGRAM_STAFF_CHAT_ID = "123456";
    sendTelegramMock.mockRejectedValueOnce(new Error("Telegram timeout"));
    createRepairMock.mockResolvedValueOnce(undefined);

    from.mockReturnValueOnce(
      mockQuery({
        id: "req-1",
        status: "open",
        issue_category: "battery",
        description: "Швидко розряджається батарея",
        contact_phone: "+380991234567",
        created_at: "2026-12-14T10:00:00.000Z",
        updated_at: "2026-12-14T10:00:00.000Z",
      })
    );

    try {
      const res = await createServiceRequest(
        new NextRequest("https://example.test/api/client/service-request", {
          method: "POST",
          body: JSON.stringify({
            issue_category: "battery",
            description: "Швидко розряджається батарея",
            contact_phone: "+380991234567",
          }),
        })
      );

      expect(res.status).toBe(201);
      expect(createRepairMock).toHaveBeenCalledTimes(1);
      expect(createRepairMock).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ isWarranty: true, requestId: "req-1" })
      );
    } finally {
      if (prevChatId === undefined) delete process.env.TELEGRAM_STAFF_CHAT_ID;
      else process.env.TELEGRAM_STAFF_CHAT_ID = prevChatId;
    }
  });

  it("blocks cancelling a service request already in progress", async () => {
    from.mockReturnValueOnce(mockQuery({ id: "req-2", status: "in_progress" }));

    const res = await deleteServiceRequest(
      new NextRequest("https://example.test/api/client/service-request", {
        method: "DELETE",
      })
    );

    expect(res.status).toBe(409);
    const json = (await res.json()) as { error: string };
    expect(json.error).toContain("роботу");
  });
});
