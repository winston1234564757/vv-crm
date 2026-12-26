import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  authenticateClientSession,
  resolveRepairForCare,
  issueOrLoadRepairPassport,
  CareAccessError,
} from "@/lib/client-passport";
import { maskRepairOwner, maskRepairSerial } from "@/lib/repair-tracking";
import { kyivContactInput, repairUpdate } from "@/lib/repair-followup";
import { POST as activate } from "@/app/api/client/activate/route";
import { POST as lookup } from "@/app/api/client/repair-lookup/route";
import { createAdminClient } from "@/lib/supabase/admin";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
const token = "rExample01234";
const repair = {
  id: "test",
  public_token: token,
  customers: { phone: "(000) 000 12 34" },
};
const passport = {
  id: "test",
  token_version: 3,
  status: "active",
  activation_count: 3,
  max_activations: 3,
  installation_id: "previous-device",
};
function dbMock(records: unknown = [], account: unknown = null, allow = true) {
  const filter = {
    from: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    is: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    neq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue({ data: records }),
    rpc: vi.fn().mockResolvedValue({ data: allow }),
    maybeSingle: vi.fn().mockResolvedValue({ data: account }),
    update: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({
      data: null,
      error: { message: "internal QA detail" },
    }),
  };
  filter.from.mockImplementation((table: string) =>
    table === "device_passports"
      ? {
          ...filter,
          in: vi
            .fn()
            .mockResolvedValue({
              data:
                account && (account as { status: string }).status === "revoked"
                  ? [{ repair_id: "test" }]
                  : [],
            }),
        }
      : filter,
  );
  const db = filter as unknown as ReturnType<typeof createAdminClient>;
  vi.mocked(createAdminClient).mockReturnValue(db);
  return { db, filter };
}
const request = (body: object) =>
  new NextRequest("https://example.org/api/client/test", {
    method: "POST",
    body: JSON.stringify(body),
  });
const args = { rawInput: "№0146", phoneLast4: "1234" };
describe("Repair receipt access", () => {
  it("requires both factors before reading a row", async () => {
    const { db, filter } = dbMock([repair]);
    for (const rawInput of [
      "0146",
      "№0146",
      "#146",
      "099 123 45 67",
      "https://example.org/track/0146",
    ])
      expect((await resolveRepairForCare(db, { rawInput })).ok).toBe(false);
    expect(filter.from).not.toHaveBeenCalled();
  });
  it("keeps customer data out of the lookup response", async () => {
    const { filter } = dbMock([repair]);
    const response = await lookup(
      request({ repair_number: "#146", phone_last4: "1234" }),
    );
    expect(await response.json()).toEqual({
      ok: true,
      public_token: token,
      path: "/care/repair/" + token,
    });
    expect(filter.rpc).toHaveBeenCalledWith(
      "check_rate_limit",
      expect.objectContaining({ p_key: "care_receipt:146" }),
    );
  });
  it("does not choose a record when the digits mismatch or are ambiguous", async () => {
    for (const rows of [
      [],
      [repair, repair],
      [{ ...repair, customers: null }],
      [{ ...repair, customers: { phone: "0000" } }],
    ]) {
      const { db } = dbMock(rows);
      expect(await resolveRepairForCare(db, args)).toMatchObject({
        ok: false,
        status: 404,
      });
    }
  });
  it("refuses a rate-limited lookup or unavailable receipt limiter", async () => {
    const { db, filter } = dbMock([repair], null, false);
    expect(await resolveRepairForCare(db, args)).toMatchObject({ status: 429 });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      filter.rpc.mockResolvedValue({
        data: null,
        error: { code: "unavailable" },
      });
      expect(await resolveRepairForCare(db, args)).toMatchObject({
        status: 429,
      });
    } finally {
      log.mockRestore();
    }
    expect(filter.from).not.toHaveBeenCalled();
  });
  it("accepts a printed QR without asking for a phone", async () => {
    const { db, filter } = dbMock([], repair);
    expect(
      (
        await resolveRepairForCare(db, {
          rawInput: "https://example.org/track/" + token,
        })
      ).ok,
    ).toBe(true);
    expect(filter.eq).toHaveBeenCalledWith("public_token", token);
    expect(filter.rpc).not.toHaveBeenCalled();
  });
  it("redacts the owner and complete or short serials", () => {
    expect(maskRepairOwner(" Марія Петренко")).toBe("М•••");
    expect(maskRepairSerial("000000012341234")).toBe("•••• 1234");
    expect(maskRepairSerial("1234")).toBe("••••");
  });
});
describe("Care access", () => {
  it("does not return a revoked repair through the short receipt API", async () => {
    const { db } = dbMock([repair], { ...passport, status: "revoked" });
    expect(await resolveRepairForCare(db, args)).toMatchObject({
      ok: false,
      status: 404,
    });
  });
  it("rejects a revoked session even if the hash still matches", async () => {
    dbMock([], { ...passport, status: "revoked" });
    const result = await authenticateClientSession(
      new NextRequest("https://example.org", {
        headers: { authorization: "Bearer example" },
      }),
    );
    expect(result.errorResponse?.status).toBe(401);
    expect(result.passport).toBeNull();
  });
  it.each(["active", "revoked"])(
    "checks the limit and revocation on a %s repair passport",
    async (status) => {
      const { db, filter } = dbMock([], { ...passport, status });
      await expect(
        issueOrLoadRepairPassport(
          db,
          repair as unknown as Parameters<typeof issueOrLoadRepairPassport>[1],
          "different-device",
        ),
      ).rejects.toBeInstanceOf(CareAccessError);
      expect(filter.update).not.toHaveBeenCalled();
    },
  );
  it("protects sale activation against a concurrent revocation", async () => {
    const { filter } = dbMock([], passport);
    const response = await activate(
      request({
        installation_id: passport.installation_id,
        warranty_token: "test-only-passport",
      }),
    );
    expect(response.ok).toBe(false);
    expect(filter.eq).toHaveBeenCalledWith("token_version", 3);
    expect(filter.neq).toHaveBeenCalledWith("status", "revoked");
    expect(await response.text()).not.toContain("internal QA detail");
  });
});
describe("Public follow-up", () => {
  const row = {
    revision: 3,
    approved_at: "2026-12-14T08:00Z",
    approved_price: 1900,
    approval_channel: "phone" as const,
    waiting_part: "Дисплей",
    next_contact_at: "2026-12-15T14:00Z",
    received_at: null,
  };
  it("uses Kyiv wall time in winter and summer", () => {
    expect(kyivContactInput(row.next_contact_at)).toBe("2026-12-15T16:00");
    expect(kyivContactInput("2026-07-15T14:00Z")).toBe("2026-07-15T17:00");
  });
  it("distinguishes a booking from a physical handover", () => {
    const state = { source: "site_booking", status: "received", price: 0 };
    expect(repairUpdate(state, null, 0).booked).toBe(true);
    expect(
      repairUpdate(state, { ...row, received_at: row.approved_at }, 0).booked,
    ).toBe(false);
  });
  it("suppresses outdated approval, contact and part details", () => {
    const now = Date.parse(row.next_contact_at);
    const current = repairUpdate(
      { status: "awaiting_parts", price: 1900 },
      row,
      now,
    );
    expect(current).toMatchObject({ late: true, part: "Дисплей" });
    expect(current.agreement).toContain("телефоном");
    expect(
      repairUpdate({ status: "in_progress", price: 2100 }, row, now).agreement,
    ).not.toContain("телефоном");
    expect(
      repairUpdate({ status: "cancelled", price: 1900 }, row, now),
    ).toMatchObject({ part: null, next: null, agreement: null, late: false });
  });
});
