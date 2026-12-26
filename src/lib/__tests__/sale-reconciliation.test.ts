import { describe,expect,it } from "vitest";
import { reconcileSale } from "../sale-reconciliation";
const sale={total_amount:12100,shop_local_fee:100,delivery_needed:true,status:"completed",items:[{item_type:"device" as const,unit_price:13000,quantity:1}],payments:[{amount:1000,fee_amount:13,is_prepaid:true},{amount:5001,fee_amount:0},{amount:6099,fee_amount:79}]};
describe("Cash desk reconciliation",()=>{
  it("credits the advance once, excludes completed delivery, preserves the discounted value",()=>{
    expect(reconcileSale(sale)).toMatchObject({balance:0,prepaid:1000,received:11100,commission:79,net:11021,exchange:12000});
  });
  it("never subtracts an imagined delivery fee during a campaign",()=>{
    expect(reconcileSale({...sale,shop_local_fee:0})).toMatchObject({exchange:12100});
  });
  it.each([{status:"refunded"},{total_amount:12099},{total_amount:12101},{shop_local_fee:null},{items:[]},{payments:[]}])("requires manual review %o",patch=>{
    expect(reconcileSale({...sale,...patch})).toMatchObject({exchange:null});
  });
  it("does not credit services or an invalid delivery line",()=>{
    expect(reconcileSale({...sale,items:[...sale.items,{item_type:"service",unit_price:50,quantity:1}]})).toMatchObject({exchange:null});
    expect(reconcileSale({...sale,shop_local_fee:200}).error).toBeTruthy();
  });
});
it("excludes paid Care and completed delivery, while reconciling all tenders",()=>{
  const care={device_id:"phone",tier:"optimal" as const,kind:"display" as const,model:"QA",revision:1,price:2740};
  expect(reconcileSale({...sale,total_amount:14840,shop_care_paid:[care],
    payments:[...sale.payments,{amount:2740,fee_amount:0,is_prepaid:false}]}))
    .toMatchObject({balance:0,care:2740,exchange:12000,fee:100});
});
