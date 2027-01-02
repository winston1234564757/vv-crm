import { beforeEach, expect, it, vi } from "vitest";
import { loadDataset } from "@/lib/profit-dataset";
import { getSalesExtendedAnalytics } from "@/lib/data-sales";
import * as money from "@/lib/finance-movements";

const state = vi.hoisted(() => ({ fail: "", device: false }));
vi.mock("@/lib/data-settings", () => ({getSettings: async()=>({finance_epoch:null})}));
vi.mock("@/lib/supabase/server", () => ({createClient:async()=>client}));
const repair = {price:0,cost:250,external_sc_cost:50,completed_at:"2026-12-02T12:00:00Z"};
const client = {
  rpc:async()=>({data:{revenue:0},error:null}),
  from(table:string){
    const sale = {id:"sale",sale_items:[{item_type:"device",item_id:"one"}]};
    return {
      data:state.fail===table ? null : table==="repairs" ? [repair] : table==="sales" && state.device ? [sale] : [],
      error:state.fail===table ? {message:"database failure"} : null,
      select(){return this}, eq(){return this}, is(){return this}, not(){return this},
      gte(){return this}, lt(){return this}, in(){return this},
      gt(field:string){if(field==="price")this.data=[];return this},
    };
  },
};
const load = () => loadDataset(client as unknown as Parameters<typeof loadDataset>[0],
  new Date("2026-12-01"),new Date("2027-01-01"));
beforeEach(()=>{state.fail="";state.device=false});
it.each(["expenses","cash_registers","sales","repairs","devices"])("A8 refuses incomplete totals after a %s query failure", async table=>{
  state.fail=table;
  state.device=table==="devices";
  await expect(load()).rejects.toThrow(/неповні/i);
});
it("allows a successful empty expense result", async()=>{
  expect((await load()).dataset.expenses).toEqual([]);
});
it("A9 charges parts and subcontracting once without adding a paid repair",async()=>{
  const report=await getSalesExtendedAnalytics(null,null);
  expect(report).toMatchObject({grossProfit:-300,cogs:300,repairsCount:0,repairsRevenue:0});
  expect(report.categoryProfits.repair).toBe(-300);
});
it.each(["sales","repairs","transactions"])("rejects incomplete sales analytics on %s errors",async table=>{
  state.fail=table;
  await expect(getSalesExtendedAnalytics(null,null)).rejects.toThrow(/неповні/i);
});
it("uses symmetric thresholds and keeps register expenses with no profit safe",()=>{
  const include = money.isRegularExpense;
  expect(include(100,null,null)).toBe(true);
  expect(include(-100,null,"profit")).toBe(true);
  expect(include(100,"profit","profit")).toBe(false);
  expect(include(50000,null,"profit")).toBe(false);
  expect(include(-50000,null,"profit")).toBe(false);
});
