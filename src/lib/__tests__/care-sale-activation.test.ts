import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as probeStatus } from "@/app/api/client/device-status/route";
import { POST as bindDevice } from "@/app/api/client/auto-bind/route";

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from }) }));
vi.mock("@/lib/client-passport", async (original) => ({
  ...(await original<typeof import("@/lib/client-passport")>()),
  enforceRateLimit: vi.fn().mockResolvedValue(true),
  buildClientPassportPayload: vi.fn().mockResolvedValue({ passport_type: "sale" }),
}));

const installationId = "40000000-0000-4000-8000-000000000001";
const deviceId = "40000000-0000-4000-8000-000000000002";
const imei = "000000000000019";

function query(data: unknown) {
  const result = { data, error: null };
  return {
    ...result,
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    neq: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue(result),
    single: vi.fn().mockResolvedValue(result),
  };
}

function request(fields: object = {}) {
  return new NextRequest("https://example.test/api/client", {
    method: "POST",
    body: JSON.stringify({ installation_id: installationId, care_mode: "sale", ...fields }),
  });
}

beforeEach(() => {
  from.mockReset();
});

describe("Care purchase activation", () => {
  it("does not bind stock by a shared model name", async () => {
    const result = await bindDevice(request({ brand: "Oppo", model: "A17" }));
    expect(await result.json()).toEqual({ state: "verification_required" });
    expect(from).not.toHaveBeenCalled();
  });

  it("binds only an exact confirmed stock IMEI", async () => {
    const find = query([{ id: deviceId }]);
    const update = query({ id: deviceId, status: "in_stock" });
    const clear = query(null);
    from.mockReturnValueOnce(find).mockReturnValueOnce(update).mockReturnValueOnce(clear);
    const result = await bindDevice(request({ imei }));
    expect(await result.json()).toMatchObject({ state: "in_stock" });
    expect(find.eq).toHaveBeenCalledWith("imei", imei);
    expect(update.eq).toHaveBeenCalledWith("status", "in_stock");
    expect(update.update).toHaveBeenCalledWith({ care_installation_id: `imei:${installationId}` });
    expect(clear.neq).toHaveBeenCalledWith("id", deviceId);
  });

  it("looks up only a verified installation when refreshing", async () => {
    const devices = query([]);
    from.mockReturnValue(devices);
    const result = await probeStatus(request());
    expect(devices.eq).toHaveBeenCalledWith("care_installation_id", `imei:${installationId}`);
    expect(await result.json()).toEqual({ state: "verification_required" });
  });

  it("never describes a sold phone without a receipt as stock", async () => {
    from.mockReturnValueOnce(query([{ id: deviceId, status: "sold" }])).mockReturnValueOnce(query([]));
    const result = await probeStatus(request());
    expect(await result.json()).toMatchObject({ state: "sale_not_found" });
  });

  it("activates the passport after the confirmed sale", async () => {
    const items = query([{ id: "item", sale_id: "sale" }]);
    const sales = query({ id: "sale", status: "completed" });
    const update = query({ id: "passport" });
    const clear = query(null);
    from.mockReturnValueOnce(query([{ id: deviceId, status: "sold" }]))
      .mockReturnValueOnce(items)
      .mockReturnValueOnce(sales)
      .mockReturnValueOnce(query({ id: "passport", token_version: 1, status: "active", installation_id: null, activation_count: 0 }))
      .mockReturnValueOnce(update)
      .mockReturnValueOnce(clear);
    const result = await probeStatus(request());
    expect(await result.json()).toMatchObject({ state: "sold", passport: { passport_type: "sale" } });
    expect(sales.eq).toHaveBeenCalledWith("status", "completed");
    expect(clear.eq).toHaveBeenCalledWith("care_installation_id", `imei:${installationId}`);
  });
});
