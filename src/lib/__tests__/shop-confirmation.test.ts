import { orderWithCare } from "../care-sale";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkoutKey, parseConfirmation } from "../shop-confirmation";
import { availableAccessory, isHeld } from "../shop-holds";
import { reservationLabel } from "../shop-reservation";
import { reviewCart } from "../shop-cart";
import { submitStorefrontOrder, verifyPromoCodeAction } from "../actions/shop";

vi.mock("@/lib/data-repair-models", () => ({
  workshopModels: async () => (await import("../repair-price-engine")).REPAIR_MODELS,
}));

const mock = vi.hoisted(() => ({
  rpc: vi.fn(),
  notify: vi.fn(),
  invalidate: vi.fn(),
  promo: vi.fn(),
  lines: vi.fn(),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/shop-cache", () => ({ invalidateShopCache: mock.invalidate }));
vi.mock("@/lib/services/telegram", () => ({
  notifyStaffNewStorefrontOrder: mock.notify,
}));
vi.mock("@/lib/repair-intake", () => ({ createSiteRepairFromOrder: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: mock.rpc,
    from: (name: string) => ({
      select() {
        return this;
      },
      eq() {
        if (name === "partners") return { data: [] };
        if (name === "client_order_items") return mock.lines();
        return this;
      },
      maybeSingle: mock.promo,
    }),
  }),
}));

const id = "11111111-1111-4111-8111-111111111111";
const body = {
  customer_name: "QA",
  customer_phone: "+380991234567",
  delivery_method: "pickup" as const,
  preferred_messenger: "call" as const,
  delivery_address: null,
  messenger_contact: null,
  promo_code: null,
  notes: null,
  website: "" as const,
  items: [{ item_id: id, item_type: "device" as const, quantity: 1 }],
};
const check = {
  requestId: id,
  reservation: "extended",
  prices: [12000],
  expected: { subtotal: 12000, promo: 0, bundle: 0, total: 12000 },
};
const receipt = { id, order_no: "test", public_token: "test", total: 12000 };
beforeEach(() => {
  vi.clearAllMocks();
  mock.rpc.mockReset().mockResolvedValueOnce({ data: true });
  mock.lines.mockReturnValue({ data: [{ item_name: "QA", quantity: 1 }] });
});
afterEach(() => vi.unstubAllGlobals());

describe("Care requests", () => {
  const pick = {device_id:id, kind:"battery",tier:"optimal",price:800};

  it("shows both options exactly once on replay", async () => {
    mock.rpc.mockResolvedValueOnce({data:{...receipt,replayed:true}});
    const result = await submitStorefrontOrder(body,{...check,care:[pick,{...pick,kind:"display",price:1500}]});
    expect(result.data?.total).toBe(14300);
    expect(mock.notify).not.toHaveBeenCalled();
  });

  it("replaces pending Care with the actual decision at the till", () => {
    const row = {...pick, kind:"battery" as const, tier:"optimal" as const, model:"Redmi",revision:1};
    const order = {agreed_price:12100, status:"new", shop_care_requests:[row]};
    expect(orderWithCare(order)).toEqual({care:800,total:12900});
    expect(orderWithCare({...order,sale_id:id,agreed_price:12900,shop_care_paid:[row]})).toEqual({care:800,total:12900});
    expect(orderWithCare({...order,sale_id:id})).toEqual({care:0,total:12100});
    expect(orderWithCare({...order,status:"cancelled"})).toEqual({care:0,total:12100});
  });

  it("includes Care in the receipt, preserving the merchandise quote, hold and comment",async () => {
    mock.rpc.mockResolvedValueOnce({data:receipt});
    const result = await submitStorefrontOrder({...body, notes:"Передзвоніть"}, {...check,care:[pick]});
    expect(result.data?.total).toBe(12800);
    expect(mock.rpc).toHaveBeenLastCalledWith("checkout_shop_care",{
      p_request_id:id, p_input:expect.objectContaining({
        care:[pick],expected:check.expected,notes:"Передзвоніть",reservation:"extended",
      }),
    });
  });
  it("rejects duplicate, unrelated, invalid and accessory requests", () => {
    for (const care of [[pick,pick],[{...pick,price:-10}],[{...pick,tier:"missing"}],
      [{...pick,device_id:"22222222-2222-4222-8222-222222222222"}],[{...pick,paid:true}]]) {
      expect(parseConfirmation({...check,care},body)).toBeNull();
    }
    expect(parseConfirmation({...check,care:[pick],reservation:"pickup"},{
      ...body,items:[{...body.items[0],item_type:"accessory"}],
    })).toBeNull();
  });
  it("does not send a notification when Care is withdrawn", async () => {
    mock.rpc.mockResolvedValueOnce({error:{code:"MM005",message:"stale"}});
    const result = await submitStorefrontOrder(body,{...check,care:[pick]});
    expect(result.success).toBe(false);
    expect(result.error).toContain("Care 365+");
    expect(mock.notify).not.toHaveBeenCalled();
  });
  it("keeps normal checkout available without a selection", async () => {
    mock.rpc.mockResolvedValueOnce({data:receipt});
    await submitStorefrontOrder(body,{...check,care:[]});
    expect(mock.rpc).toHaveBeenLastCalledWith("checkout_shop_order",expect.anything());
    expect(mock.rpc.mock.calls[1][1].p_input).not.toHaveProperty("care");
  });
  it("includes the selected coverage in the retry key",async () => {
    const first = await checkoutKey("qa",{...check,care:[pick]});
    expect((await checkoutKey("qa",{...check,care:[pick]},first)).id).toBe(first.id);
    expect((await checkoutKey("qa",{...check,care:[]},first)).id).not.toBe(first.id);
  });
});

describe("checkout confirmation", () => {
  it.each(["manager_link", "courier_cash"] as const)(
    "sends the courier choice %s without marking a payment",
    async (method) => {
      mock.rpc.mockResolvedValueOnce({ data: { ...receipt, total: 12100 } });
      const order = {
        ...body,
        delivery_method: "berezivka" as const,
        delivery_address: "Тестова, 1",
        courier_payment: method,
        preferred_messenger: null,
      };
      const quote = { ...check, reservation: "delivery", shippingFree: false };
      expect((await submitStorefrontOrder(order, quote)).data?.total).toBe(
        12100,
      );
      expect(mock.rpc).toHaveBeenLastCalledWith(
        "checkout_shop_delivery",
        expect.objectContaining({
          p_input: expect.objectContaining({
            shipping_free: false,
            payment_note: method,
            delivery_method: "berezivka",
            delivery_address: "Тестова, 1",
          }),
        }),
      );
      expect(mock.notify).toHaveBeenCalledWith(
        expect.objectContaining({ total: 12100, courierPayment: method }),
      );
    },
  );
  it("rejects a missing address, a missing method or a courier choice for a pickup", async () => {
    const quote = { ...check, reservation: "delivery", shippingFree: true };
    const local = {
      ...body,
      delivery_method: "berezivka",
      delivery_address: "Тестова, 1",
    };
    expect((await submitStorefrontOrder(local, quote)).success).toBe(false);
    expect(
      (
        await submitStorefrontOrder(
          {
            ...local,
            delivery_address: "Тестова",
            courier_payment: "manager_link",
          },
          quote,
        )
      ).success,
    ).toBe(false);
    expect(
      (
        await submitStorefrontOrder(
          { ...body, courier_payment: "courier_cash" },
          check,
        )
      ).success,
    ).toBe(false);
    expect(mock.notify).not.toHaveBeenCalled();
  });
  it.each([true, false])(
    "checks Nova Poshta payer against the actual campaign (%s)",
    async (shippingFree) => {
      mock.rpc.mockResolvedValueOnce({ data: receipt });
      const delivery = {
        ...body,
        delivery_method: "nova_poshta" as const,
        delivery_address: "Березівка, відділення 1",
        preferred_messenger: null,
      };
      const quote = { ...check, reservation: "delivery", shippingFree };
      expect(
        parseConfirmation({ ...quote, shippingFree: undefined }, delivery),
      ).toBeNull();
      expect(parseConfirmation({ ...check, shippingFree }, body)).toBeNull();
      expect((await submitStorefrontOrder(delivery, quote)).success).toBe(true);
      expect(mock.rpc).toHaveBeenLastCalledWith(
        "checkout_shop_delivery",
        expect.objectContaining({
          p_input: expect.objectContaining({
            shipping_free: shippingFree,
            preferred_messenger: null,
            delivery_method: "nova_poshta",
          }),
        }),
      );
      expect(mock.notify).toHaveBeenCalledWith(
        expect.objectContaining({ shippingFree }),
      );
    },
  );
  it("asks to review changed shipping without notifying staff", async () => {
    mock.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "MM003", message: "Перевірте доставку" },
    });
    const result = await submitStorefrontOrder(
      {
        ...body,
        delivery_method: "nova_poshta",
        delivery_address: "Березівка, відділення 1",
      },
      { ...check, reservation: "delivery", shippingFree: true },
    );
    expect(result).toMatchObject({
      success: false,
      error: "Перевірте доставку",
    });
    expect(mock.notify).not.toHaveBeenCalled();
  });
  it("requires the quote on the server even when called directly", async () => {
    expect((await submitStorefrontOrder(body)).success).toBe(false);
    expect(mock.rpc).toHaveBeenCalledTimes(1);
    expect(mock.notify).not.toHaveBeenCalled();
  });
  it("sends the same quote and a clean pickup address, with exactly one notification", async () => {
    mock.rpc.mockResolvedValueOnce({ data: receipt });
    const result = await submitStorefrontOrder(
      { ...body, delivery_address: "old" },
      check,
    );
    expect(result.success).toBe(true);
    expect(mock.rpc).toHaveBeenLastCalledWith("checkout_shop_order", {
      p_request_id: id,
      p_input: expect.objectContaining({
        reservation: "extended",
        delivery_address: null,
        expected: check.expected,
        items: [{ ...body.items[0], price: 12000 }],
      }),
    });
    expect(mock.notify).toHaveBeenCalledTimes(1);
  });
  it("does not notify or read the customer again on a replay", async () => {
    mock.rpc.mockResolvedValueOnce({ data: { ...receipt, replayed: true } });
    expect((await submitStorefrontOrder(body, check)).data?.id).toBe(id);
    expect(mock.lines).not.toHaveBeenCalled();
    expect(mock.notify).not.toHaveBeenCalled();
  });
  it("does not use a legacy order without a hold if migration is missing", async () => {
    mock.rpc.mockResolvedValueOnce({ error: { code: "PGRST202" } });
    expect((await submitStorefrontOrder(body, check)).success).toBe(false);
    expect(mock.rpc).toHaveBeenCalledTimes(2);
    expect(mock.notify).not.toHaveBeenCalled();
  });
  it("refreshes catalog and promotion caches on a changed amount", async () => {
    mock.rpc.mockResolvedValueOnce({
      error: { code: "MM002", message: "Сума змінилась" },
    });
    expect((await submitStorefrontOrder(body, check)).success).toBe(false);
    expect(mock.invalidate).toHaveBeenCalledWith(["catalog", "promo"]);
  });
  it("excludes reserved uses of a limited offer", async () => {
    mock.promo.mockReturnValue({
      data: {
        id,
        usage_limit: 1,
        used_count: 0,
        starts_at: null,
        ends_at: null,
      },
    });
    mock.rpc.mockResolvedValueOnce({ data: { ["promo:" + id]: 1 } });
    expect(
      (await verifyPromoCodeAction({ code: "TEST", items: body.items }))
        .success,
    ).toBe(false);
    expect(mock.rpc).toHaveBeenLastCalledWith("shop_held_quantities");
  });
  it("validates the quoted amount, purchase method and device eligibility", () => {
    expect(parseConfirmation(check, body)).not.toBeNull();
    expect(parseConfirmation({ ...check, prices: [12001] }, body)).toBeNull();
    expect(
      parseConfirmation({ ...check, reservation: "delivery" }, body),
    ).toBeNull();
    expect(
      parseConfirmation(check, {
        ...body,
        items: [{ ...body.items[0], item_type: "accessory" }],
      }),
    ).toBeNull();
    expect(
      parseConfirmation(
        { ...check, expected: { ...check.expected, promo: 15 } },
        body,
      ),
    ).toBeNull();
  });
  it("keeps retry keys per tab without writing contact values to the key", async () => {
    const memory = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => memory.get(key),
      setItem: (key: string, value: string) => memory.set(key, value),
    });
    const original = await checkoutKey("test", body);
    expect((await checkoutKey("test", body)).id).toBe(original.id);
    expect(
      (await checkoutKey("test", { ...body, notes: "edited" })).id,
    ).not.toBe(original.id);
    expect([...memory.values()].join("")).not.toContain(body.customer_phone);
  });
});

describe("reserved inventory", () => {
  it("subtracts held units without changing physical stock", () => {
    const item = { id, stock: 4 };
    expect(availableAccessory(item, { ["accessory:" + id]: 3 }).stock).toBe(1);
    expect(availableAccessory(item, { ["accessory:" + id]: 7 }).stock).toBe(0);
    expect(item.stock).toBe(4);
    expect(isHeld(id, { ["device:" + id]: 1 })).toBe(true);
  });
  it("asks before repricing and never silently drops an unavailable line", () => {
    const cart = [
      {
        ...body.items[0],
        title: "Redmi",
        subtitle: null,
        price: 11000,
        max_quantity: 1,
        photo_url: null,
      },
    ];
    const stock = new Map([["device:" + id, { price: 12000, available: 1 }]]);
    const review = reviewCart(cart, stock);
    expect(review.priceChanges).toHaveLength(1);
    expect(review.revised[0].price).toBe(12000);
    expect(cart[0].price).toBe(11000);
    expect(reviewCart(cart, new Map()).conflicts).toHaveLength(1);
  });
  it("keeps the overdue reservation visible until staff resolve it", () => {
    const order = {
      shop_reservation: "extended" as const,
      shop_hold_until: null,
      status: "confirmed" as const,
      deposit: 0,
    };
    expect(reservationLabel(order, Date.now())).toContain("очікуємо внесок");
    const overdue = {
      ...order,
      deposit: 1000,
      shop_hold_until: "2026-01-01T12:00:00Z",
    };
    expect(
      reservationLabel(overdue, Date.parse("2026-01-09T12:00:00Z")),
    ).toContain("Резерв збережено");
    expect(
      reservationLabel({ ...overdue, status: "cancelled" }, Date.now()),
    ).toBeNull();
  });
});
