import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMultiSaleAction, createQuickSale, processRefundAction } from "@/lib/actions/sales";

const mock = vi.hoisted(() => ({
  sale: vi.fn(), careSale:vi.fn(),role:vi.fn(),
  order: vi.fn(),
  allocate: vi.fn(),
}));
vi.mock("@/lib/utils/rbac",()=>({ requireRole:mock.role }));
vi.mock("@/lib/supabase/admin",()=>({ createAdminClient:()=>({rpc:(name:string,payload:unknown)=>name==='checkout_care_sale'?mock.careSale(name,payload):mock.sale(name,payload)}) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "staff" } } }) },
    rpc: mock.sale,
    from: (table: string) => ({
      select() {
        return table === "cash_registers"
          ? {
              data: [
                { id: "cash", type: "repairs" },
                { id: "bank", type: "cashless" },
              ],
            }
          : this;
      },
      eq() {
        return this;
      },
      maybeSingle: mock.order,
    }),
  }),
}));
vi.mock("@/lib/actions/finance", () => ({ allocateCashIncome: mock.allocate }));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));
const id = "11111111-1111-4111-8111-111111111111";
const input = {
  request_id:id, order_id: id,
  fixed_discount: 400,
  items: [
    {
      item_id: id,
      item_type: "device",
      unit_price: 5400,
      quantity: 1,
      unit_cost: 4000,
    },
  ],
  delivery_address: "not from the browser",
  shop_local_fee: 300,
};
const local = {
  id,
  order_no: "0042",
  customer_id: "buyer",
  deposit: 0,
  status: "ready",
  delivery_method: "berezivka",
  delivery_address: "Тестова, 1",
};
beforeEach(() => {
  vi.clearAllMocks();
  mock.sale.mockResolvedValue({ data: id, error: null });
});
describe("Local delivery at point of sale", () => {
  it.each([
    [100, "cash", "cash"],
    [0, "card", "bank"],
  ] as const)(
    "adds %i after discounts using the stored fee",
    async (fee, method, register) => {
      mock.order.mockResolvedValue({ data: { ...local, shop_local_fee: fee } });
      expect(
        (await createMultiSaleAction(null, { ...input, method })).success,
      ).toBe(true);
      expect(mock.sale).toHaveBeenCalledWith(
        "post_crm_sale",
        expect.objectContaining({
          p_kind:"pos",p_actor:"staff",p_request:id,p_input:expect.objectContaining({
          p_order_id: id,
          p_total_amount: 5000 + fee,
          p_delivery_needed: true,
          p_delivery_address: local.delivery_address,
          p_deposit: 0,
          p_payments: [
            expect.objectContaining({
              cash_register_id: register,
              amount: 5000 + fee,
              method,
            }),
          ],
          }),
        }),
      );
      expect(mock.allocate).not.toHaveBeenCalled();
    },
  );
  it("keeps odd cash and card payments exact for equal device and accessory shares", async () => {
    mock.order.mockResolvedValue({ data: { ...local, shop_local_fee: 100 } });
    const result = await createMultiSaleAction(null, {
      ...input,
      items: [...input.items, { ...input.items[0], item_type: "accessory" }],
      is_split: true, cash_amount: 5001, card_amount: 5499,
    });
    expect(result.success).toBe(true);
    const { p_payments: rows, p_total_amount: total } = mock.sale.mock.calls[0][1].p_input;
    expect(total).toBe(10500);
    const sums = { cash: 0, card: 0 };
    for (const row of rows as { amount: number; method: keyof typeof sums; description: string }[]) {
      expect(row.amount).toBeGreaterThan(0);
      expect(row.description).not.toContain("Послуги");
      sums[row.method] += row.amount;
    }
    expect(rows.filter((row:{method:string})=>row.method==="card")).toHaveLength(1);
    expect(sums).toEqual({ cash: 5001, card: 5499 });
    expect(mock.allocate).not.toHaveBeenCalled();
  });
  it.each([5099, 5101, 5099.5])("rejects a mismatched or fractional split of %s", async cash => {
    mock.order.mockResolvedValue({ data: { ...local, shop_local_fee: 100 } });
    const result = await createMultiSaleAction(null, {
      ...input, is_split: true, cash_amount: cash, card_amount: cash === 5099.5 ? 0.5 : 0,
    });
    expect(result.success).toBe(false);
    expect(mock.sale).not.toHaveBeenCalled();
    expect(mock.allocate).not.toHaveBeenCalled();
  });
  it("refuses an unconfirmed delivery fee", async () => {
    mock.order.mockResolvedValue({ data: { ...local, shop_local_fee: null } });
    expect((await createMultiSaleAction(null, input)).success).toBe(false);
    expect(mock.sale).not.toHaveBeenCalled();
  });
  it("does not charge for pickup after a delivery change", async () => {
    mock.order.mockResolvedValue({
      data: { ...local, delivery_method: "pickup", shop_local_fee: 100 },
    });
    expect(
      (await createMultiSaleAction(null, { ...input, delivery_address: null }))
        .success,
    ).toBe(true);
    expect(mock.sale).toHaveBeenCalledWith(
      "post_crm_sale",
      expect.objectContaining({
        p_input:expect.objectContaining({ p_total_amount: 5000, p_delivery_needed: false }),
      }),
    );
  });
});

describe("Care receipts",()=>{
  const care=[{device_id:id,kind:"battery",tier:"optimal",price:800,revision:2,model:"QA"}];
  it("uses approved coverage after the discount and the original delivery fee, once",async()=>{
    mock.order.mockResolvedValue({data:{...local,shop_local_fee:100}});
    mock.careSale.mockResolvedValue({data:id,error:null});
    const result=await createMultiSaleAction(null,{...input,care,care_confirmed:true,is_split:true,cash_amount:1100,card_amount:4800});
    expect(result.success).toBe(true);
    expect(mock.role).toHaveBeenCalledWith(["owner","manager"]);
    expect(mock.careSale).toHaveBeenCalledWith("checkout_care_sale",expect.objectContaining({
      p_actor:"staff",p_care:care,p_sale:expect.objectContaining({p_total_amount:5900,
      p_payments:[expect.objectContaining({amount:1100}),expect.objectContaining({amount:4800})]})
    }));
    expect(mock.sale).not.toHaveBeenCalled();
    expect(mock.allocate).not.toHaveBeenCalled();
  });
  it("requires explicit agreement",async()=>{
    expect((await createMultiSaleAction(null,{...input,care})).success).toBe(false);
    expect(mock.careSale).not.toHaveBeenCalled();
  });
  it("never retries a changed quote as an ordinary sale",async()=>{
    mock.order.mockResolvedValue({data:{...local,shop_local_fee:0}});
    mock.careSale.mockResolvedValue({error:{code:"MM006"}});
    expect((await createMultiSaleAction(null,{...input,care,care_confirmed:true})).success).toBe(false);
    expect(mock.sale).not.toHaveBeenCalled();
    expect(mock.allocate).not.toHaveBeenCalled();
  });
});

it("submits quick sales with a stable request and no secondary allocation",async()=>{
  const form=new FormData();
  form.set("item_category","service");
  form.set("amount","1000");
  form.set("request_id",id);
  expect((await createQuickSale(null,form)).success).toBe(true);
  expect(mock.sale).toHaveBeenCalledExactlyOnceWith("post_crm_sale",expect.objectContaining({
    p_actor:"staff",p_request:id,p_kind:"quick",p_input:expect.objectContaining({p_amount:1000}),
  }));
  expect(mock.allocate).not.toHaveBeenCalled();
});
it("refuses sales without an intent key",async()=>{
  expect((await createMultiSaleAction(null,{...input,order_id:null,request_id:null})).success).toBe(false);
  expect(mock.sale).not.toHaveBeenCalled();
});
it("requests a linked reversal without calculating current shares in the action",async()=>{
  mock.role.mockResolvedValueOnce({user:{id:"staff"}});
  expect((await processRefundAction(id,"помилка")).success).toBe(true);
  expect(mock.sale).toHaveBeenCalledExactlyOnceWith("reverse_crm_sale",{
    p_actor:"staff",p_sale:id,p_reason:"помилка",
  });
});

it.each(["terminal", "transfer"])("keeps the %s channel on the bank portion of quick sales", async channel => {
  for (const split of [false, true]) {
    const form = new FormData();
    for (const [field, value] of Object.entries({
      item_category: "service", amount: "1000", request_id: id, method: "card",
      cashless_channel: channel, is_split: String(split), cash_amount: "300", card_amount: "700",
    })) form.set(field, value);
    expect((await createQuickSale(null,form)).success).toBe(true);
    const payments = mock.sale.mock.calls.at(-1)?.[1].p_input.p_payments;
    expect(payments).toEqual([
      ...(split ? [{amount:300,method:"cash",cash_register_id:"cash"}] : []),
      {amount:split ? 700 : 1000,method:channel === "transfer" ? "transfer" : "card",cash_register_id:"bank",cashless_channel:channel},
    ]);
  }
});

it("records a transfer as one searchable payment across categories", async () => {
  const result = await createMultiSaleAction(null, {
    request_id:id, method:"card", cashless_channel:"transfer",
    items:[{...input.items[0],unit_price:3500,unit_cost:2600},
      {...input.items[0],item_type:"accessory",unit_price:1500,unit_cost:400}],
  });
  expect(result.success).toBe(true);
  expect(mock.sale.mock.calls[0][1].p_input.p_payments).toEqual([
    expect.objectContaining({amount:5000,method:"transfer",cash_register_id:"bank",cashless_channel:"transfer"}),
  ]);
});
