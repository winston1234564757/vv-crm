import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as autoBind } from "@/app/api/client/auto-bind/route";
import { POST as attachRepair } from "@/app/api/client/attach-repair/route";
import { checkDiagnosticsAccess, DIAG_WRITE_ROLES } from "@/lib/diagnostics-auth";

const mocks = vi.hoisted(() => {
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    neq: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn(),
    maybeSingle: vi.fn(),
    upsert: vi.fn(),
  };
  return {
    query,
    admin: { rpc: vi.fn().mockResolvedValue({data:true}), from: vi.fn((table: string) => table==="device_passports" ? {...query,in:vi.fn().mockResolvedValue({data:[]})} : query), auth: { getUser: vi.fn() } },
    passport: { id: "purchase-passport", status: "active", repair_id: null },
  };
});

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => mocks.admin }));
vi.mock("@/lib/client-passport", async (original) => ({
  ...(await original<typeof import("@/lib/client-passport")>()),
  enforceRateLimit: vi.fn().mockResolvedValue(true),
  authenticateClientSession: vi.fn().mockResolvedValue({
    admin: mocks.admin,
    passport: mocks.passport,
  }),
  buildClientPassportPayload: vi.fn().mockResolvedValue({ passport_type: "sale" }),
}));

function request(body: object) {
  return new NextRequest("https://example.test/api/client", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Care repair access", () => {
  it("does not search for repairs using the handset model alone", async () => {
    const response = await autoBind(request({
      brand: "Apple",
      model: "iPhone",
      installation_id: "test-installation",
      care_mode: "repair",
    }));
    expect(await response.json()).toMatchObject({ state: "not_found" });
    expect(mocks.admin.from).not.toHaveBeenCalled();
  });

  it("requires the private link before linking a repair to a sale passport", async () => {
    const response = await attachRepair(request({}));
    expect(response.status).toBe(400);
    expect(mocks.admin.from).not.toHaveBeenCalled();
  });

  it("creates a history entry without rewriting the sale or another passport", async () => {
    mocks.query.maybeSingle.mockResolvedValue({ data: { id: "repair-1" } });
    mocks.query.upsert.mockResolvedValue({});
    const response = await attachRepair(request({ repair_number: "https://example.test/track/rTest-private-token" }));
    expect(response.status).toBe(200);
    expect(mocks.query.eq).toHaveBeenCalledWith("public_token", "rTest-private-token");
    expect(mocks.query.upsert).toHaveBeenCalledWith(
      { passport_id: "purchase-passport", repair_id: "repair-1" },
      { onConflict: "passport_id,repair_id", ignoreDuplicates: true },
    );
    expect(mocks.admin.from.mock.calls.map((call) => call[0])).toEqual(["repairs", "device_passports", "passport_repairs"]);
  });
  it("requires last 4 phone digits for short repair numbers and matches on valid digits", async () => {
    const missingDigits = await attachRepair(request({ repair_number: "0146" }));
    expect(missingDigits.status).toBe(400);
    expect(mocks.admin.from).not.toHaveBeenCalled();

    mocks.query.limit.mockResolvedValue({
      data: [{ id: "repair-1", public_token: "rTest-private-token", customers: { phone: "+380931234567" } }],
      error: null,
    });
    mocks.query.upsert.mockResolvedValue({});

    const wrongDigits = await attachRepair(request({ repair_number: "0146", phone_last4: "0000" }));
    expect(wrongDigits.status).toBe(404);

    const matched = await attachRepair(request({ repair_number: "#0146", phone_last4: "4567" }));
    expect(matched.status).toBe(200);
    expect(mocks.query.upsert).toHaveBeenCalledWith(
      { passport_id: "purchase-passport", repair_id: "repair-1" },
      { onConflict: "passport_id,repair_id", ignoreDuplicates: true },
    );
  });
});

describe("Diag staff access", () => {
  it("requires a verified CRM account for a native session", async () => {
    mocks.admin.auth.getUser.mockResolvedValue({ data: { user: null }, error: {} });
    const request = new Request("https://example.test/api/diagnostics", {
      headers: { Authorization: "Bearer invalid-test-session" },
    });
    expect(await checkDiagnosticsAccess(request, DIAG_WRITE_ROLES)).toMatchObject({ status: 401 });
    expect(mocks.admin.from).not.toHaveBeenCalled();
  });

  it("checks the profile role even when the token is valid", async () => {
    mocks.admin.auth.getUser.mockResolvedValue({ data: { user: { id: "test-staff" } } });
    mocks.query.maybeSingle.mockResolvedValue({ data: { role: "sales" } });
    const request = new Request("https://example.test/api/diagnostics", {
      headers: { Authorization: "Bearer verified-test-session" },
    });
    expect(await checkDiagnosticsAccess(request, DIAG_WRITE_ROLES)).toMatchObject({ status: 403 });
  });
});
