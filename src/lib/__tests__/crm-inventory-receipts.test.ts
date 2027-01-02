import { beforeEach, describe, expect, it, vi } from "vitest";
import { postInventoryReceipt } from "@/lib/actions/inventory-receipts";

const rpc = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));
vi.mock("@/lib/utils/rbac", () => ({ requireRole: auth }));
vi.mock("@/lib/shop-cache", () => ({ invalidateShopCache: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: refresh }));

const actor = crypto.randomUUID();
const input = {
  kind: "device", item: crypto.randomUUID(), request: crypto.randomUUID(), quantity: 1, amount: 100,
  payment: { mode: "safe", safe: crypto.randomUUID(), method: "cashless" },
} as const;

describe("B06 isolated receipts", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    auth.mockResolvedValue({ user: { id: actor } });
    rpc.mockResolvedValue({ data: crypto.randomUUID(), error: null });
  });
  it("binds the authenticated actor and forwards one stable request", async () => {
    expect((await postInventoryReceipt(input)).success).toBe(true);
    expect(auth).toHaveBeenCalledWith(["owner","manager"]);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("post_crm_inventory_receipt", {
      p_actor: actor, p_request: input.request, p_item: input.item, p_kind: "device",
      p_quantity: 1, p_amount: 100, p_mode: "safe", p_safe: input.payment.safe,
      p_method: "cashless", p_due: null, p_note: null,
    });
  });
  it("does not post on role failure", async () => {
    auth.mockRejectedValue(new Error("denied"));
    expect((await postInventoryReceipt(input)).success).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it.each([{ quantity: 1.5 }, { quantity: 0 }, { quantity: 2 }, { amount: -1 },
    { payment: {mode:"outside",note:"  "} }, { payment:{mode:"safe",safe:""} },
    { kind:"part", payment:{mode:"deferred",due:"2027-02-30"} },
    { kind:"debt", payment:{mode:"outside",note:"test"} },
    { payment:{mode:"free"} }, {request:""}])("rejects an invalid receipt %j", async change => {
    expect((await postInventoryReceipt({...input,...change} as typeof input)).success).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("preserves a required external payment explanation without charging", async () => {
    await postInventoryReceipt({...input, payment:{mode:"outside",note:"  prepayment  "}});
    expect(rpc.mock.calls[0][1]).toMatchObject({p_note:"prepayment",p_method:null,p_safe:null});
  });
  it("reports failed posting without invalidation", async () => {
    rpc.mockResolvedValue({error:{message:"insufficient"}});
    expect((await postInventoryReceipt(input)).success).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
  });
  it("does not report an already posted payment as failed when refresh fails", async () => {
    refresh.mockImplementation(() => { throw Error("cache"); });
    expect((await postInventoryReceipt({...input,kind:"debt"})).success).toBe(true);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
