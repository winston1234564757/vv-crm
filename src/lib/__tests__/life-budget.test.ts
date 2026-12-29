import {it,expect} from 'vitest';
import {budgetSchema,forecastBudget,summarizeFreeMoney} from '../life/domain/budget';

const items=['2026-12-01','2027-01-01','2027-01-02'].map(date=>({
  id:crypto.randomUUID(), title:'Платіж', due:10001, date,
}));
it('includes overdue and last-day obligations without changing cash',()=>{
  expect(forecastBudget({days:2,items:[...items].reverse()},15000,'2026-12-31')).toEqual({
    liquid:15000,planned:20002,free:-5002,through:'2027-01-01',deficitDate:'2027-01-01',
  });
  expect(forecastBudget({days:1,items},10001,'2026-12-31').deficitDate).toBeNull();
});
it('summarizes free money until nearest upcoming obligations (Q&A 27.1)',()=>{
  const sameDay = [
    {id:crypto.randomUUID(), title:'Прострочений', due:2000, date:'2026-12-30'},
    {id:crypto.randomUUID(), title:'Платіж A', due:3000, date:'2027-01-02'},
    {id:crypto.randomUUID(), title:'Платіж B', due:1500, date:'2027-01-02'},
    {id:crypto.randomUUID(), title:'Пізніший', due:5000, date:'2027-01-10'},
  ];
  expect(summarizeFreeMoney({days:15,items:sameDay},20000,'2026-12-31')).toEqual({
    status:'ready',
    nextPaymentDate:'2027-01-02',
    freeUntilNextMinor:13500,
    dailySafeMinor:566,
  });
  expect(summarizeFreeMoney({days:30,items:[]},10000,'2026-12-31')).toEqual({
    status:'unconfigured',
    nextPaymentDate:null,
    freeUntilNextMinor:null,
    dailySafeMinor:null,
  });
});
it('rejects duplicate obligations, fractions and invalid dates',()=>{
  for(const rows of [[items[0],items[0]],[{...items[0],due:1.5}],[{...items[0],date:'2027-02-29'}]])
    expect(budgetSchema.safeParse({days:30,items:rows}).success).toBe(false);
});
it('distinguishes missing inputs from confirmed zero and spends each reserve once', () => {
  const fundId = crypto.randomUUID();
  const obligations = [
    {...items[0], due: 2000, fundId},
    {...items[1], due: 3000, fundId},
    {...items[2], due: 5000},
  ];
  const plan = {days: 2, items: obligations};
  const funds = [{id: fundId, saved_minor: 3500}];
  const today = '2026-12-31';
  expect(summarizeFreeMoney(plan, 5000, today, funds).freeUntilNextMinor).toBe(0);
  expect(summarizeFreeMoney(plan, 4999, today, funds).freeUntilNextMinor).toBe(-1);
  expect(summarizeFreeMoney(plan, null, today, funds).freeUntilNextMinor).toBeNull();
  expect(summarizeFreeMoney(plan, 5000, today, null).freeUntilNextMinor).toBeNull();
  expect(summarizeFreeMoney(plan, 6000, today, [{id: fundId, saved_minor: 6000}]).freeUntilNextMinor).toBe(0);
});
