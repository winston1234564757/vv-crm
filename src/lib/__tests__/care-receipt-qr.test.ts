import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as issue } from "@/app/api/admin/passports/issue/route";
import { POST as activate } from "@/app/api/client/activate/route";

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from }) }));
vi.mock("@/lib/utils/rbac", () => ({ checkRole: vi.fn().mockResolvedValue({ ok: true }) }));
vi.mock("@/lib/client-passport", async (original) => ({
  ...(await original<typeof import("@/lib/client-passport")>()),
  enforceRateLimit: vi.fn().mockResolvedValue(true),
}));

const saleId = "40000000-0000-4000-8000-000000000001";
const itemId = "40000000-0000-4000-8000-000000000002";

function query(data: unknown) {
  const result = { data, error: null };
  return Object.assign(Promise.resolve(result), {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    neq: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue(result),
    single: vi.fn().mockResolvedValue(result),
  });
}

function request(body: object) {
  return new NextRequest("https://example.test/api/passports", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

function mockExistingPassport() {
  const items = query([{ id: itemId, item_id: "phone" }]);
  const existing = query({
    id: "passport",
    status: "active",
    activated_at: "2026-12-08T10:00:00Z",
    max_activations: 3,
    activation_count: 3,
    warranty_token_hash: "previous-hash",
  });
  from.mockReturnValueOnce(query({ id: saleId, status: "completed" }))
    .mockReturnValueOnce(items)
    .mockReturnValueOnce(query(null))
    .mockReturnValueOnce(existing);
  return items;
}

beforeEach(() => from.mockReset());

describe("Care codes on sale receipts", () => {
  it("identifies a legacy receipt QR without querying for a warranty token", async () => {
    const response = await activate(request({
      warranty_token: `VV-CRM-SALE-${saleId}`,
      installation_id: "test-installation",
      care_mode: "sale",
    }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain("Гарантійний паспорт Care");
    expect(from).not.toHaveBeenCalled();
  });

  it("opening an existing receipt offers a new QR without changing the passport", async () => {
    mockExistingPassport();
    const response = await issue(request({ sale_id: saleId }));
    expect(response.status).toBe(200);
    expect((await response.json()).passports[0]).toMatchObject({
      qr_data: "",
      already_activated: true,
      can_reissue: true,
    });
    expect(from).toHaveBeenCalledTimes(4);
  });

  it("reissues a QR only for its selected receipt item and preserves the active session", async () => {
    const items = mockExistingPassport();
    const update = query({ id: "passport" });
    from.mockReturnValueOnce(update);
    const response = await issue(request({ sale_id: saleId, sale_item_id: itemId, reissue: true }));
    expect(response.status).toBe(200);
    expect((await response.json()).passports[0].qr_data).toMatch(/\/care\?t=[A-Za-z0-9_-]+$/);
    expect(items.eq).toHaveBeenCalledWith("id", itemId);
    expect(update.update).toHaveBeenCalledWith({
      warranty_token_hash: expect.any(String),
      activation_count: 2,
      updated_at: expect.any(String),
    });
  });
});
