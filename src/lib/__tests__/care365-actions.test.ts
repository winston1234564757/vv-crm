import { beforeEach, describe, expect, it, vi } from "vitest";
import { changeCarePrice, estimateCare, loadCareHistory } from "../actions/care365";
import { readCarePrices } from "../data-care365";

const db = vi.hoisted(() => ({ role: vi.fn(), rpc: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/utils/rbac", () => ({ requireRole: db.role }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: db.rpc }) }));
vi.mock("server-only",()=>({}));
vi.mock("next/cache", () => ({ revalidatePath: db.refresh }));

const device = {
  id:"250e8400-e29b-41d4-a716-446655440000", type:"phone", brand:"Xiaomi",
  model:"Redmi Note 13", storage:"128", color:"Black", price:5900,
};
const approval = {
  category:"phone", model:"rn-13", kind:"display", tier:"optimal", price:2800, confirmed:true,
};
const change = {device,kind:"display",revision:3,approval};
const history = {
  device_id:device.id, kind:"display", tier:"optimal", price:2800, revision:3,
  model_id:"rn-13",model_label:"Redmi Note 13",active:true,current:true,changed_at:"2026-12-14T12:00Z",
};

beforeEach(() => {
  vi.resetAllMocks();
  db.role.mockResolvedValue({user:{id:"owner"},role:"owner"});
  db.rpc.mockResolvedValue({data:4,error:null});
});

describe("Care price approval boundary", () => {
  it("limits both publication and withdrawal to the owner", async () => {
    db.role.mockRejectedValue(new Error("Denied"));
    for (const input of [change, {...change,approval:null}]) {
      await expect(changeCarePrice(input)).rejects.toThrow("Denied");
      expect(db.role).toHaveBeenLastCalledWith(["owner"]);
    }
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("lets a manager read history and estimates", async () => {
    db.role.mockResolvedValue({user:{id:"manager"},role:"manager"});
    db.rpc.mockResolvedValue({data:[history],error:null});
    expect(await loadCareHistory(device.id)).toEqual([history]);
    expect(db.rpc).toHaveBeenCalledWith("shop_care_prices",{p_device:device.id,p_history:true});
    expect(await estimateCare(approval)).toEqual({part:2500,work:1200,recommended:2740});
    expect(db.role.mock.calls).toEqual([[["owner","manager"]],[["owner","manager"]]]);
  });

  it.each([{confirmed:false},{price:0},{price:15.7},{price:2147483648},{category:"laptop"},
    {model:"unknown"},{kind:"battery"},{tier:"unlisted"}])("rejects invalid or unconfirmed prices %j", async patch => {
    expect((await changeCarePrice({...change,approval:{...approval,...patch}})).error).toBeTruthy();
    expect(db.rpc).not.toHaveBeenCalled();
    expect(db.refresh).not.toHaveBeenCalled();
  });

  it("records the explicitly approved price and the authenticated owner", async () => {
    expect(await changeCarePrice({...change, actor:"other"})).toEqual({error:null});
    expect(db.rpc).toHaveBeenCalledWith("set_shop_care_price", {
      p_actor:"owner",p_device:device.id,p_kind:"display",p_revision:3,
      p_offer:{device,model_id:"rn-13",model_label:"Redmi Note 13 4G / 5G",category:"phone",tier:"optimal",price:2800},
    });
    expect(db.refresh).toHaveBeenCalledWith("/shop/device/"+device.id);
    expect(db.refresh).toHaveBeenCalledWith("/admin/storefront");
  });

  it("withdraws without overwriting audit history", async () => {
    expect(await changeCarePrice({...change,approval:null})).toEqual({error:null});
    expect(db.rpc).toHaveBeenCalledWith("set_shop_care_price",{
      p_actor:"owner",p_device:device.id,p_kind:"display",p_revision:3,p_offer:null,
    });
  });

  it("surfaces a concurrent reservation without reporting a successful change", async () => {
    db.rpc.mockResolvedValue({error:{code:"MM004"}});
    expect((await changeCarePrice(change)).error).toMatch(/Оновіть дані/);
    expect(db.refresh).not.toHaveBeenCalled();
  });

  it("never leaks a history record to a public product", async () => {
    db.rpc.mockResolvedValue({data:[history,{...history,current:false,revision:2}]});
    expect(await readCarePrices(device.id)).toEqual([{kind:"display",tier:"optimal",price:2800}]);
    expect(db.rpc).toHaveBeenCalledWith("shop_care_prices",{p_device:device.id,p_history:false});
  });

  it("keeps product pages available with no offer on missing or invalid data", async () => {
    db.rpc.mockResolvedValueOnce({error:{code:"unavailable"}})
      .mockResolvedValueOnce({data:[{...history,price:0}]});
    expect(await readCarePrices(device.id)).toEqual([]);
    expect(await readCarePrices(device.id)).toEqual([]);
  });
});
