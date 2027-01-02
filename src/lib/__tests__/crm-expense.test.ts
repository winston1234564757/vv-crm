import { beforeEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { canDeleteManualMovement } from "@/lib/finance-movements";
import * as finance from "@/lib/actions/finance";
import * as sales from "@/lib/actions/sales";
import { getBridgeLineRows, getCashFlowLineRows } from "@/lib/data-drilldown";
import { getFinanceData } from "@/lib/data-finance";

const f = vi.hoisted(() => ({
  actor: "11111111-1111-4111-8111-111111111111",
  rpc: vi.fn(), role: vi.fn(), refresh: vi.fn(), unsafeWrite: vi.fn(),
}));
vi.mock("@/lib/data-settings", () => ({getSettings: async()=>({finance_epoch: null})}));
vi.mock("@/lib/utils/rbac", () => ({ requireRole: f.role }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: f.rpc }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({
  from: (name: string) => {
    if (name === "expense_categories") return {select: () => ({data:[]})};
    if (name === "repairs" || name === "client_orders") {
      const q = {is:()=>q, not:()=>({data:name === "repairs" ? [{id:"repair"}] : []})};
      return {select:()=>q};
    }
    f.unsafeWrite();
    throw new Error("No direct writes");
  },
}) }));
vi.mock("@/lib/request-cache", () => ({
  getAllSafesRaw: async () => [], getAllRegistersRaw: async () => [],
  getAllTransactions: async () => [
    { reference_type:"repair_payment", reference_id:"repair", from_type:"cash_register", to_type:"customer" },
    { reference_type:"expense", from_type:"external", to_type:"cash_register", expense_reversal_of:"original" },
    { reference_type:"expense", from_type:"cash_register", to_type:"external", id:"original", expense_request_id:"k" },
    { reference_type:"expense", from_type:"cash_register", to_type:"external" },
    { reference_type:"expense", from_type:"cash_register", to_type:"external", expense_request_id:"k2" },
  ].map((r,i)=>({ id:String(i), amount:100, created_at:"2027-01-01T00:00:00Z", ...r })),
}));
vi.mock("next/cache", () => ({ revalidatePath: f.refresh, revalidateTag: vi.fn() }));

const request = "22222222-2222-4222-8222-222222222222";
function form(amount = "100") {
  const fd = new FormData();
  fd.set("request_id",request);
  fd.set("source_id", f.actor);
  fd.set("category_id", f.actor);
  fd.set("amount",amount);
  fd.set("payment_method","cashless");
  return fd;
}
beforeEach(() => {
  vi.resetAllMocks();
  f.role.mockResolvedValue({user:{id:f.actor}});
  f.rpc.mockResolvedValue({data:f.actor,error:null});
});

it("posts one expense with a stable request id, deriving the method in SQL", async () => {
  expect((await finance.createExpenseAction(null,form())).success).toBe(true);
  expect(f.rpc).toHaveBeenCalledExactlyOnceWith("post_crm_expense", {
    p_actor:f.actor, p_request:request, p_register:f.actor,
    p_category:f.actor, p_amount:100, p_description:"",
  });
  expect(f.unsafeWrite).not.toHaveBeenCalled();
});
it("A3 propagates the database failure without a second write", async () => {
  f.rpc.mockResolvedValue({error:{message:"Відмова запису"}});
  expect(await finance.createExpenseAction(null,form())).toMatchObject({success:false,error:"Відмова запису"});
  expect(f.rpc).toHaveBeenCalledTimes(1);
  expect(f.unsafeWrite).not.toHaveBeenCalled();
});
it("losing cache invalidation cannot undo a committed operation", async () => {
  f.refresh.mockImplementation(()=>{throw Error("cache unavailable")});
  expect((await finance.createExpenseAction(null,form())).success).toBe(true);
  expect(f.rpc).toHaveBeenCalledTimes(1);
});
it("rejects an unknown role, fractions, zero, overflow and missing key",async()=>{
  for(const amount of ["1.25","0","2147483648"]){
    expect((await finance.createExpenseAction(null,form(amount))).success).toBe(false);
  }
  const fd=form();
  fd.delete("request_id");
  expect((await finance.createExpenseAction(null,fd)).success).toBe(false);
  f.role.mockRejectedValueOnce(Error("denied"));
  expect((await finance.createExpenseAction(null,form())).success).toBe(false);
  expect(f.rpc).not.toHaveBeenCalled();
  expect(f.unsafeWrite).not.toHaveBeenCalled();
});
it("A7 distinguishes outflow, reversal, reversed, legacy and eligible expenses",async()=>{
  const {transactions}=await getFinanceData();
  expect(transactions.map(t=>t.type)).toEqual(["expense","sale","expense","expense","expense"]);
  expect(transactions.map(t=>"canReverseExpense" in t && t.canReverseExpense)).toEqual([false,false,false,false,true]);
});
it("keeps sale deletion and demo resets off the live UI",()=>{
  expect("deleteSaleAction" in sales).toBe(false);
  expect(readFileSync("src/components/SaleDetailView.tsx","utf8")).not.toContain("handleDeleteSale");
  expect(readFileSync("src/app/admin/store-launch/page.tsx","utf8")).not.toContain("SeedDataButton");
  expect(readFileSync("src/lib/actions/sales.ts","utf8")).not.toContain('rpc("delete_sale"');
});

it("A7 shows an outgoing repair payment as positive outflow but subtracts it from advances",async()=>{
  expect(await getCashFlowLineRows("outflow:repair_payment")).toMatchObject({total:100});
  expect(await getBridgeLineRows("deferred")).toMatchObject({total:-100});
});
it("only sends valid reversal requests with actor and reason",async()=>{
  expect((await finance.reverseExpenseAction(request," ")).success).toBe(false);
  expect((await finance.reverseExpenseAction("broken","помилка")).success).toBe(false);
  expect((await finance.reverseExpenseAction(request,"  помилка  ")).success).toBe(true);
  expect(f.rpc).toHaveBeenCalledExactlyOnceWith("reverse_crm_expense", {
    p_actor:f.actor, p_transaction:request, p_reason:"помилка",
  });
});

it("routes owner payouts through one idempotent RPC",async()=>{
  const fd=form();
  expect((await finance.withdrawOwnerShareAction(null,fd)).success).toBe(true);
  expect(f.role).toHaveBeenCalledWith(["owner"]);
  expect(f.rpc).toHaveBeenCalledExactlyOnceWith("post_crm_owner_payout",{
    p_actor:f.actor,p_request:request,p_register:f.actor,p_amount:100,p_description:"",p_self:false,
  });
  expect(f.unsafeWrite).not.toHaveBeenCalled();
});
it("rejects payouts with no key, a fraction, or no owner access",async()=>{
  const fd=form();
  fd.delete("request_id");
  expect((await finance.withdrawOwnerShareAction(null,fd)).success).toBe(false);
  expect((await finance.withdrawOwnerShareAction(null,form("1.1"))).success).toBe(false);
  f.role.mockRejectedValueOnce(Error("denied"));
  expect((await finance.withdrawOwnerShareAction(null,form())).success).toBe(false);
  expect(f.rpc).not.toHaveBeenCalled();
  expect(f.unsafeWrite).not.toHaveBeenCalled();
});
it("does not delete distributions by parsing their descriptions",()=>{
  expect(canDeleteManualMovement("distribution")).toBe(false);
});
