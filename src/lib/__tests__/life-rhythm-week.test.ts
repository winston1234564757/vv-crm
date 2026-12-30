import { expect, it } from 'vitest';
import { emptyPlan, planSchema, preservePlanFields } from '../life/domain/plan';
import { thisWeek, toggleShift, initialRhythm, repeatPurchases } from '../life/domain/week';

it('keeps manual shifts reversible and independent of weekly work', () => {
  const day = '2026-12-29';
  expect(toggleShift(toggleShift(initialRhythm,day),day)).toEqual(initialRhythm);
  expect(toggleShift(initialRhythm,day).sessions).toHaveLength(0);
  expect(thisWeek(['2027-01-03','2027-01-04','2027-01-04','2027-01-05'],'2027-01-04')).toBe(2);
});

it('preserves phone widgets, purchases and shifts on partial updates from older clients', () => {
  const id = 'c84ef797-336c-4415-9531-4532a3eb2f95';
  const item = {categoryId:id,accountId:id,amount:2500,quick:true};
  const collection = {id,name:'Дім',query:'лампа',projectId:'',important:false,readyOnly:true,status:'todo'};
  const previous = planSchema.parse({...emptyPlan,phoneWidgets:['money'],rhythm:initialRhythm,purchases:[item],collections:[collection]});
  expect(planSchema.safeParse({...emptyPlan,collections:[collection,collection]}).success).toBe(false);
  expect(preservePlanFields(emptyPlan,previous)).toEqual(previous);
  expect(preservePlanFields({...emptyPlan,purchases:[]},previous).purchases).toEqual([]);
  expect(planSchema.safeParse({...emptyPlan,purchases:[item,item]}).success).toBe(false);
  expect(planSchema.safeParse({...emptyPlan,rhythm:{...initialRhythm,minutes:0}}).success).toBe(false);
});

it('suggests only matching recorded expenses on the same account', () => {
  const tx = {account_id:'a',category_id:'food',amount_minor:1500,kind:'expense'};
  expect(repeatPurchases([tx,tx,{...tx,account_id:'b'},{...tx,kind:'income'}])).toEqual([]);
  expect(repeatPurchases([tx,tx,tx])).toEqual([{accountId:'a',categoryId:'food',amount:1500,quick:false}]);
});
