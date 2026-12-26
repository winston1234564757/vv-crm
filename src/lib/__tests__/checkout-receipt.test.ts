import { describe, it, expect, vi, afterEach } from "vitest";
import { saveReceipt, readReceipt } from "../checkout-receipt";

const key = crypto.randomUUID();
const receipt = { key, time: Date.now(), delivery: "pickup", payment: "courier_cash", free:false,
  extended:true, care:true, order:{order_no:"MM-123", public_token:"otest12345678",total:4250} } as const;

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
describe("checkout receipt", () => {
  it("reloads only this checkout and expires it", async () => {
    let raw = "";
    vi.stubGlobal("sessionStorage",{setItem:(_:string,v:string)=>{raw=v},getItem:()=>raw,removeItem:()=>{raw=""}});
    const order = {...receipt.order, customer_phone:"private"};
    saveReceipt({...receipt,order});
    expect(raw).not.toContain("private");
    vi.resetModules();
    const restored = await import("../checkout-receipt");
    expect(restored.readReceipt(crypto.randomUUID())).toBeNull();
    expect(restored.readReceipt(key)).toEqual(receipt);
    vi.useFakeTimers();
    vi.setSystemTime(receipt.time + 30*60000);
    expect(restored.readReceipt(key)).toBeNull();
    expect(raw).toBe("");
  });
  it("keeps success in memory if storage is denied", () => {
    vi.stubGlobal("sessionStorage",undefined);
    saveReceipt(receipt);
    expect(readReceipt(key)).toEqual(receipt);
  });
});
