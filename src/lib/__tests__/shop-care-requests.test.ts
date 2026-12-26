import { describe, it, expect, vi } from "vitest";
import { GET } from "@/app/api/shop/care-prices/route";
import { careForItems, readSelections } from "../care-request";
import { parseStoredCart } from "../shop-cart";
import { isDiagnosticExport } from "../shop-media";

const offers = vi.hoisted(() => vi.fn());
vi.mock("@/lib/data-care365", () => ({readCareOffers:offers}));

const device_id = "3ec55985-4604-4d73-96cd-3cfff8740d54";
const quote = {kind:"battery" as const,tier:"optimal" as const,price:800};
const pick = {...quote, device_id};
const request = (id: string) => new Request("https://example.org/api/shop/care-prices?device="+id);

describe("storefront media and selections", () => {
  it("rejects malformed or duplicate picks in a restored draft", () => {
    expect(readSelections("null")).toEqual([]);
    expect(readSelections("{")).toEqual([]);
    expect(readSelections(JSON.stringify([pick,pick]))).toEqual([]);
  });

  it("keeps quick purchases separate from other items and accessories", () => {
    const other = {...pick,device_id:"d490c5f6-2245-4d9c-bc80-3655e7985cdd"};
    const rows = readSelections(JSON.stringify([pick,other]));
    expect(careForItems(rows, [{item_type:"device",item_id:device_id}])).toEqual([pick]);
    expect(careForItems(rows, [{item_type:"accessory",item_id:device_id}])).toEqual([]);
    expect(careForItems(rows, [])).toEqual([]);
  });

  it("strips stored diagnostic images without losing cart items", () => {
    const entry = {item_type:"device",item_id:device_id,title:"Redmi",price:3000,
      quantity:1,max_quantity:1,photo_url:"https://example.org/mobimarket-diag-x.png"};
    const [restored] = parseStoredCart(JSON.stringify([entry]));
    expect(restored).toMatchObject({item_id:device_id,photo_url:null,price:3000});
  });

  it("filters encoded report links but permits normal media", () => {
    expect(isDiagnosticExport("/img?path=diag%252Dcert%252Dfile.png")).toBe(true);
    expect(isDiagnosticExport("https://example.org/phone.jpg?x=1")).toBe(false);
  });

  it("never calls the price reader with an invalid id",async () => {
    expect((await GET(request("bad"))).status).toBe(400);
    expect(offers).not.toHaveBeenCalled();
  });

  it("sends only public terms for current offers without caching",async () => {
    offers.mockResolvedValueOnce([{...pick,active:true,current:true,revision:42,model_id:"private"},
      {...pick,kind:"display",active:true,current:false},{...pick,active:false,current:true}]);
    const response = await GET(request(device_id));
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(await response.json()).toEqual([quote]);
    expect(offers).toHaveBeenCalledWith(device_id);
  });

  it("never exposes backend errors",async () => {
    offers.mockRejectedValueOnce(new Error("internal"));
    const response = await GET(request(device_id));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual([]);
  });
});
